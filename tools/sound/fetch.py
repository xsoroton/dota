"""Gets the recordings that all sounds are made of, and puts them on the shelf. See tools/sound/README.md.

  fetch.py          everything in sources.json that is not there yet (about 3 GB), then sorts it: may be stopped and started again
  fetch.py shelf    only sorts what is there: after adding a pack by hand

Downloads stay in dl/, the shelf is lib/: every recording as a WAV with 32 bits and 44.1 kHz, and index.json, which knows how long,
loud and bright each is, where the single blows in it are ("cuts") and how high the notes of the instruments are ("f0").
"""
import collections
import html
import io
import json
import os
import re
import shutil
import struct
import sys
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from math import gcd

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

HOME = os.environ.get('LANCIENTS_SOUND') or os.path.expanduser('~/.cache/lancients-sound')
DL, LIB = os.path.join(HOME, 'dl'), os.path.join(HOME, 'lib')
SOURCES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sources.json')))
AUDIO = ('.wav', '.ogg', '.flac', '.mp3', '.aif', '.aiff')
R = 44100
CORES = max(1, (os.cpu_count() or 2) - 2)

# --- downloads ------------------------------------------------------------------------------------------------------------------


def get(url, path=None):
    err = None
    for _ in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60) as r:
                if path is None:
                    return r.read()
                with open(path + '.part', 'wb') as f:
                    shutil.copyfileobj(r, f)
            os.replace(path + '.part', path)
            return path
        except Exception as e:
            err = e
    raise err


def unpack(path, folder):
    """Only the sounds of an archive, with flat names, never outside of the folder."""
    flat = lambda n: re.sub(r'[^A-Za-z0-9._-]+', '_', n.strip('/')).lstrip('.')
    good = lambda n: n.lower().endswith(AUDIO) and '__MACOSX' not in n and not n.startswith('/') and '..' not in n.split('/')
    if path.lower().endswith('.zip'):
        with zipfile.ZipFile(path) as z:
            for i in z.infolist():
                if not i.is_dir() and good(i.filename):
                    with z.open(i) as a, open(os.path.join(folder, flat(i.filename)), 'wb') as b:
                        shutil.copyfileobj(a, b)
    elif path.lower().endswith('.7z'):
        import py7zr
        tmp = path + '.d'
        with py7zr.SevenZipFile(path) as z:
            names = [n for n in z.getnames() if good(n)]
            z.extract(path=tmp, targets=names)
        for n in names:
            p = os.path.join(tmp, n)
            if os.path.isfile(p) and not os.path.islink(p):
                os.replace(p, os.path.join(folder, re.sub(r'[/\\]', '__', n)))
        shutil.rmtree(tmp)


def pack(slug):
    """A pack from OpenGameArt, if its page still says that everybody may use it."""
    d = os.path.join(DL, 'oga', re.sub(r'[^a-z0-9-]+', '_', slug.lower()))
    if os.path.exists(os.path.join(d, 'page.json')):
        return None
    page = get('https://opengameart.org/content/' + urllib.parse.quote(slug, safe='%-')).decode('utf-8', 'replace')
    licences = sorted(set(re.findall(r"license-name'?\"?>([^<]+)<", page)))
    if 'CC0' not in licences:
        return f'{slug}: left out, its licence is now {licences}'
    files = sorted(set(re.findall(r'href="(https?://opengameart\.org/sites/default/files/[^"]+\.(?:zip|7z|ogg|wav|mp3|flac))"', page)))
    os.makedirs(os.path.join(d, 'x'), exist_ok=True)
    for u in files:
        name = re.sub(r'[^A-Za-z0-9._-]+', '_', urllib.parse.unquote(u.rsplit('/', 1)[1]))
        p = get(u, os.path.join(d, name))
        if name.lower().endswith(AUDIO):
            os.replace(p, os.path.join(d, 'x', name))
        else:
            unpack(p, os.path.join(d, 'x'))
    author = re.search(r'Author:.*?(?:username"[^>]*>|<a [^>]*>)([^<]+)<', page, re.S)
    with open(os.path.join(d, 'page.json'), 'w') as f:
        json.dump({'slug': slug, 'title': html.unescape(re.search(r'<title>([^<|]+)', page).group(1)).strip(), 'author': html.unescape(author.group(1)).strip() if author else '?', 'licences': licences, 'files': files}, f, indent=1)
    return f"{slug}: {len(os.listdir(os.path.join(d, 'x')))} sounds"


def recording(name, src):
    """A single recording released into the public domain by its author."""
    folder = os.path.join(DL, 'public-domain', name, 'x')
    path = os.path.join(folder, name + os.path.splitext(src['file'])[1])
    if not os.path.exists(path):
        os.makedirs(folder, exist_ok=True)
        get(src['file'], path)
        return f"{src['title']}: 1 sound"


def samples(kind, src):
    """The notes of an orchestra from a repository on GitHub."""
    tree = json.loads(get(f"https://api.github.com/repos/{src['repo']}/git/trees/{src['branch']}?recursive=1"))['tree']
    rx, out = re.compile(src['files']), os.path.join(DL, kind)
    os.makedirs(out, exist_ok=True)
    todo = [(x, os.path.join(out, re.sub(r'[^A-Za-z0-9#._-]+', '_', x['path'].replace('/', '__')))) for x in tree if x['type'] == 'blob' and x['path'].lower().endswith('.wav') and rx.search(x['path'])]
    todo = [t for t in todo if not os.path.exists(t[1])]
    with ThreadPoolExecutor(12) as pool:
        list(pool.map(lambda t: get(f"https://raw.githubusercontent.com/{src['repo']}/{src['branch']}/{urllib.parse.quote(t[0]['path'])}", t[1]), todo))
    return f"{src['repo']}: {len(todo)} notes"


NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']


def choir(src):
    """The voices of the choir out of a SoundFont. loops.json: their pitch, and which part of them can be repeated."""
    out = os.path.join(DL, 'choir')
    if os.path.exists(os.path.join(out, 'loops.json')):
        return None
    os.makedirs(out, exist_ok=True)
    d = get(src['url'])
    assert d[:4] == b'RIFF' and d[8:12] == b'sfbk', 'not a SoundFont'

    def chunks(a, b):
        while a + 8 <= b:
            n = struct.unpack_from('<I', d, a + 4)[0]
            yield d[a:a + 4], a + 8, n
            a += 8 + n + (n & 1)
    part = {u: (b, m) for t, a, n in chunks(12, len(d)) if t == b'LIST' for u, b, m in chunks(a + 4, a + n)}
    first, (a, n), loops = part[b'smpl'][0], part[b'shdr'], {}
    for i in range(a, a + n - 46, 46):
        name, s, e, ls, le, _, key, cents, _, kind = struct.unpack_from('<20sIIIIIBbHH', d, i)
        name = name.split(b'\0')[0].decode('latin1')
        if not re.match(src['samples'], name):
            continue
        x, rate = sf.read(io.BytesIO(d[first + s:first + e]), dtype='float32')
        f = re.sub(r'[^A-Za-z0-9#-]+', '_', name).strip('_') + f'_{NAMES[key % 12]}{key // 12 - 1}'
        sf.write(os.path.join(out, f + '.wav'), x, rate, subtype='FLOAT')
        loops[f] = {'loop': [ls / rate, le / rate], 'midi': key, 'cents': cents, 'seconds': round(len(x) / rate, 2), 'type': kind}
    with open(os.path.join(out, 'loops.json'), 'w') as f:
        json.dump(loops, f, indent=0)
    return f'choir: {len(loops)} voices'


# --- the shelf --------------------------------------------------------------------------------------------------------------------

clean = lambda s: re.sub(r'[^a-z0-9#._-]+', '_', s.lower())


def shelve(job):
    """Cut the silence, bring to one level and format, and measure. Stereo is only worth keeping in long recordings."""
    src, name = job
    try:
        x, r = sf.read(src, dtype='float32', always_2d=True)
        stereo = x.shape[1] > 1 and len(x) / r > 8
        x = x[:, :2] if stereo else x.mean(1, keepdims=True)
        if r != R:
            x = resample_poly(x, R // gcd(r, R), r // gcd(r, R), axis=0).astype(np.float32)
        a = np.abs(x).max(1)
        if len(x) < 200 or a.max() < 1e-4:
            return None
        on = np.nonzero(a > a.max() * 0.006)[0]
        x = x[max(0, on[0] - 88):on[-1] + 441] / a.max() * 0.9
        out = os.path.join(LIB, name + '.wav')
        os.makedirs(os.path.dirname(out), exist_ok=True)
        sf.write(out, x, R, subtype='FLOAT')
        return name, {'sec': round(len(x) / R, 2), 'ch': x.shape[1], **measure(x.mean(1))}
    except Exception as e:
        return name, {'error': repr(e)[:120]}


def measure(x):
    n = 2048
    a = np.abs(x)
    if len(x) < n:
        x = np.pad(x, (0, n - len(x)))
    s = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x, n)[::512][:400] * np.hanning(n), axis=1)) ** 2
    f, p = np.fft.rfftfreq(n, 1 / R), s.sum(0) + 1e-12
    flat = np.exp(np.mean(np.log(p[4:600]))) / np.mean(p[4:600])
    env = np.sqrt(np.convolve(a ** 2, np.ones(256) / 256, 'same'))
    return {'rms': round(float(np.sqrt((x ** 2).mean())), 4), 'hz': int((p * f).sum() / p.sum()), 'attack': round(float(env.argmax() - np.argmax(a > a.max() * 0.05)) / R, 3), 'tonal': round(float(1 - flat), 3)}


def cuts(name):
    """Many recordings hold several blows one after the other: [[from, to, loudest 0..1], ...]"""
    x = sf.read(os.path.join(LIB, name + '.wav'), dtype='float32', always_2d=True)[0].mean(1)
    # what matters is above 150 Hz: wind and rumble are no blows
    s, f = np.fft.rfft(x), np.fft.rfftfreq(len(x), 1 / R)
    s[f < 150] *= (f[f < 150] / 150) ** 2
    x = np.fft.irfft(s, len(x))
    h = 220
    m = len(x) // h
    if m < 8:
        return name, None
    e = np.sqrt((x[:m * h].reshape(m, h) ** 2).mean(1))
    e = np.maximum(e, np.roll(e, 1))
    floor = max(np.percentile(e, 12), e.max() * 0.004)
    on, off = max(e.max() * 0.06, floor * 4), max(e.max() * 0.012, floor * 1.8)
    found, i = [], 0
    while i < m:
        if e[i] <= on:
            i += 1
            continue
        a = i
        while a > 0 and e[a - 1] > off and i - a < 60:
            a -= 1
        j = last = i
        quiet = 0
        while j < m and quiet < 24:
            if e[j] > off:
                quiet, last = 0, j
            else:
                quiet += 1
            if j - i > 50 and e[j] > on * 1.5 and e[j] > 5 * e[max(i, j - 6):j - 1].mean() + 1e-9:  # a new blow into the tail of the last one
                last = j - 1
                break
            j += 1
        if (last - a) * h / R > 0.03:
            found.append([round(a * h / R, 3), round((last + 1) * h / R, 3), float(np.abs(x[a * h:(last + 1) * h]).max())])
        i = last + 1
    top = max((c[2] for c in found), default=1)
    found = [[a, b, round(p / top, 2)] for a, b, p in found if p > top * 0.12]
    return name, found if len(found) > 1 else None


STEP = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}
NOTE = r'_([a-g])(#?)(-?\d)(?=_|\.|$)'


def named(name):
    m = re.findall(NOTE, '_' + name.split('/')[1])
    return 440 * 2 ** ((STEP[m[-1][0]] + (m[-1][1] == '#') + (int(m[-1][2]) + 1) * 12 - 69) / 12) if m else None


def spectrum(name):
    x = sf.read(os.path.join(LIB, name + '.wav'), dtype='float32', always_2d=True)[0].mean(1)
    on = int(np.argmax(np.abs(x) > np.abs(x).max() * 0.3))
    x = x[on + int(0.06 * R):on + int(1.3 * R)]
    x = np.pad(x, (0, max(0, 4096 - len(x))))
    s = np.abs(np.fft.rfft(x * np.hanning(len(x)), 1 << 18))
    return s / (s.max() + 1e-9), R / (1 << 18)


def pitch(name):
    """How well each octave would fit, and the exact pitch there: names are an octave off in some sets, and nobody plays exactly in tune."""
    f, best = named(name), {}
    s, df = spectrum(name)
    peak = lambda q, w=2: s[max(0, int(q / df) - w):int(q / df) + w + 1].max() if q / df + 3 < len(s) else 0.0
    for k in (-1, 0, 1, 2):
        near = [f * 2 ** (k + d / 1200) for d in range(-70, 71, 2)]
        fits = [sum(np.log(s[int(x * h / df) - 1:int(x * h / df) + 3].max() + 1e-9) / h ** 0.5 for h in range(1, 9) if x * h / df + 3 < len(s)) for x in near]
        i = int(np.argmax(fits))
        odd, even = np.mean([peak(near[i] * h) for h in (1, 3)]), np.mean([peak(near[i] * h) for h in (2, 4)])
        best[k] = (fits[i] + (2 * np.log(odd / (even + 1e-9) + 1e-3) if odd < even * 0.08 else 0), near[i])  # an octave too low has empty odd overtones
    return name, best


def shelf():
    book = os.path.join(LIB, 'index.json')
    index = json.load(open(book)) if os.path.exists(book) else {}
    jobs = []
    for kind in ('vsco', 'vcsl', 'choir', 'oga', 'public-domain'):
        base = os.path.join(DL, kind)
        if kind == 'public-domain' and not os.path.isdir(base):  # fetched before there were any
            continue
        for d in sorted(os.listdir(base)) if kind in ('oga', 'public-domain') else ['']:
            folder = os.path.join(base, d, 'x') if d else base
            jobs += [(os.path.join(folder, f), f'{d or kind}/{clean(os.path.splitext(f)[0])}') for f in sorted(os.listdir(folder)) if f.lower().endswith(AUDIO)]
    jobs = [j for j in jobs if j[1] not in index]
    music = lambda n: n.startswith(('vsco/', 'vcsl/', 'choir/'))
    with ProcessPoolExecutor(CORES) as pool:
        new = {r[0]: r[1] for r in pool.map(shelve, jobs, chunksize=4) if r}
        for n in [n for n, v in new.items() if 'error' in v]:
            print('cannot read', n, new.pop(n)['error'])
        index.update(new)
        for n, c in pool.map(cuts, [n for n, v in new.items() if 1.1 < v['sec'] < 60 and not music(n)], chunksize=4):
            if c:
                index[n]['cuts'] = c
        if any(music(n) for n in new):
            fits = dict(pool.map(pitch, [n for n in index if music(n) and named(n)], chunksize=8))
            votes = collections.defaultdict(collections.Counter)
            group = lambda n: re.split(NOTE, n)[0]
            for n, b in fits.items():
                votes[group(n)][max(b, key=lambda k: b[k][0])] += 1
            for n, b in fits.items():
                index[n]['f0'] = round(b[votes[group(n)].most_common(1)[0][0]][1], 2)
                if 'tb_hit' in n:
                    index[n]['f0'] = round(named(n), 2)
                elif 'tubular_bells' in n:  # bells have no true lowest tone: one hears half of the fourth overtone
                    s, df = spectrum(n)
                    a, z = int(named(n) * 3.8 / df), int(named(n) * 4.25 / df)
                    index[n]['f0'] = round((a + int(np.argmax(s[a:z]))) * df / 2, 2)
            for k, v in json.load(open(os.path.join(DL, 'choir', 'loops.json'))).items():
                if (n := f'choir/{clean(k)}') in index:
                    index[n]['f0'] = round(440 * 2 ** ((v['midi'] - v['cents'] / 100 - 69) / 12), 2)
    with open(book, 'w') as f:
        json.dump(dict(sorted(index.items())), f, indent=0)
    print(f'{len(new)} new recordings on the shelf, {len(index)} in all')


if __name__ == '__main__':
    os.makedirs(LIB, exist_ok=True)
    if sys.argv[1:] != ['shelf']:
        with ThreadPoolExecutor(6) as many:
            jobs = [many.submit(pack, s) for s in SOURCES['opengameart']]
            jobs += [many.submit(recording, k, s) for k, s in SOURCES['public_domain'].items()]
            jobs += [many.submit(samples, k, s) for k, s in SOURCES['github'].items()]
            jobs.append(many.submit(choir, SOURCES['soundfont']))
            for j in jobs:
                if j.result():
                    print(j.result(), flush=True)
    shelf()
