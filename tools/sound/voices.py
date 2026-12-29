"""The recording studio for the heroes and the announcer. See tools/sound/README.md.

  node tools/build-sounds.js --cast > script.json
  voices.py record script.json [--takes 3] [--minutes 60] [--seed 1]   a speech model reads every line several times (needs a graphics card with 8 GB)
  voices.py choose script.json                                         listens to all takes and keeps the best of each line
  voices.py again  script.json [--takes 4]                             records only the lines of which no take was good enough

A take is good if a speech recogniser understands every word, if the voice is as high as it should be, if it sounds like the
same person as in the other lines, and if it is neither rushed nor followed by noise.
"""
import argparse
import glob
import json
import os
import re
import sys
import time
import warnings

os.environ.setdefault('OMP_NUM_THREADS', '1')  # many takes at a time are faster than many threads per take
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np
import soundfile as sf

warnings.filterwarnings('ignore')
HOME = os.environ.get('LANCIENTS_SOUND') or os.path.expanduser('~/.cache/lancients-sound')
TAKES, VOICES, MODELS = (os.path.join(HOME, d) for d in ('takes', 'voices', 'models'))
RATE = 24000

# Where the models come from (Hugging Face). They are only tools: nothing of them ends up in the game but the speech
SPEAKER = 'Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign'
LISTENER = 'deepdml/faster-whisper-large-v3-turbo-ct2'
EAR = 'csukuangfj/speaker-embedding-models', '3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx'  # tells people apart


def model_dir(repo):
    """A folder with the model: put there by hand, or fetched once from Hugging Face."""
    here = os.path.join(MODELS, repo.split('/')[1])
    if not os.path.isdir(here):
        from huggingface_hub import snapshot_download
        snapshot_download(repo, local_dir=here)
    return here


def ear_file():
    path = os.path.join(MODELS, 'campplus', EAR[1])
    if not os.path.exists(path):
        from huggingface_hub import hf_hub_download
        hf_hub_download(*EAR, local_dir=os.path.dirname(path))
    return path


def takes_of(part):
    return sorted(glob.glob(glob.escape(os.path.join(TAKES, part['who'], part['id'])) + '.*.wav'))


# --- recording ------------------------------------------------------------------------------------------------------------------


def record(script, o):
    import torch
    from qwen_tts import Qwen3TTSModel

    todo = []
    for p in script:
        have = len(takes_of(p))
        first = have if o.what == 'again' else 0
        todo += [(k, p) for k in range(first, first + o.takes) if not os.path.exists(os.path.join(TAKES, p['who'], f"{p['id']}.{k}.wav"))]
    todo.sort(key=lambda t: (t[0], len(t[1]['say'])))  # one take of everything first; lines of the same length together
    print(len(todo), 'takes to record', flush=True)
    if not todo:
        return
    start = time.time()
    model = Qwen3TTSModel.from_pretrained(model_dir(SPEAKER), device_map='cuda:0', dtype=torch.bfloat16, attn_implementation='sdpa')
    tokenizer = model.model.speech_tokenizer
    whole = tokenizer.decode

    def few(items):
        """Turning codes into sound needs a lot of memory. A few at a time, or it spills over and everything crawls."""
        torch.cuda.empty_cache()
        out, rate = [], None
        for i in range(0, len(items), 4):
            wavs, rate = whole(items[i:i + 4])
            out += list(wavs)
        torch.cuda.empty_cache()
        return out, rate

    tokenizer.decode = few
    for i in range(0, len(todo), o.batch):
        if time.time() - start > o.minutes * 60:
            print('time is up; start me again for the rest')
            return
        part = todo[i:i + o.batch]
        torch.manual_seed(o.seed * 100003 + i * 7919 + part[0][0])
        longest = max(len(p['say']) for _, p in part)
        wavs, rate = model.generate_voice_design(
            text=[p['say'] for _, p in part], language=['English'] * len(part), instruct=[p['how'] for _, p in part],
            max_new_tokens=int(12.5 * (3 + 0.2 * longest)), do_sample=True, temperature=0.9, top_p=0.95, top_k=50)
        for (k, p), w in zip(part, wavs):
            os.makedirs(os.path.join(TAKES, p['who']), exist_ok=True)
            path = os.path.join(TAKES, p['who'], f"{p['id']}.{k}.wav")
            sf.write(path + '.part', np.asarray(w, np.float32), rate, format='WAV', subtype='FLOAT')
            os.replace(path + '.part', path)
        print(f'{i + len(part)}/{len(todo)} after {time.time() - start:.0f} s', flush=True)


# --- listening ------------------------------------------------------------------------------------------------------------------

SAME = {'alright': 'all right', 'goodnight': 'good night', 'ok': 'okay', 'grey': 'gray', 'everyone': 'everybody', 'cannot': 'can not', "i'm": 'i am', "don't": 'do not', "it's": 'it is', "that's": 'that is',
        "who's": 'who is', "i'll": 'i will', "you're": 'you are', "there's": 'there is', "let's": 'let us', 'hmm': 'hm', 'hmmm': 'hm', 'hrm': 'hm', 'shh': 'sh', 'shhh': 'sh', 'shhhh': 'sh', 'buuurp': 'burp',
        'bott': 'bot', 'bought': 'bot', 'mitt': 'mid', 'roshin': 'roshan', 'roshon': 'roshan', 'rochonne': 'roshan', 'range': 'ranged', 'malay': 'melee', 'maylay': 'melee', 'maelee': 'melee',
        'blatt': 'blyat', 'blat': 'blyat', 'blyad': 'blyat', 'blight': 'blyat', 'shukir': 'shukher', 'shukar': 'shukher', 'shukur': 'shukher', 'bled': 'blyat', 'blech': 'blyat', 'ladna': 'ladno', 'bazar': 'basar', 'bazaar': 'basar', 'friar': 'fraer', 'frayer': 'fraer', 'warobushki': 'vorobushki', 'gonna': 'going to', 'gotta': 'got', '1': 'one', '2': 'two', '3': 'three', '4': 'four'}


def words(text):
    text = re.sub(r"[^a-z0-9' ]+", ' ', text.lower().replace('’', "'"))
    return ' '.join(SAME.get(w, w) for w in text.split()).replace("'", '').split()


def wrong(said, heard):
    """Share of words that were misheard, left out or added."""
    a, b = words(said), words(heard)
    if ''.join(a) == ''.join(b):
        return 0.0
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return min(1.0, row[-1] / max(1, len(a)))


def at16k(x):
    from scipy.signal import resample_poly
    return resample_poly(x, 2, 3).astype(np.float32)


def pitch(x):
    """Middle of the pitch of a voice in Hz, or None for a whisper."""
    w, out, top = int(0.05 * RATE), [], np.abs(x).max()
    lo, hi = RATE // 600, RATE // 50
    for i in range(0, len(x) - 2 * w, int(0.02 * RATE)):
        a = x[i:i + 2 * w]
        if np.sqrt((a ** 2).mean()) < top * 0.08:
            continue
        ac = np.fft.irfft(np.abs(np.fft.rfft(a - a.mean(), 8192)) ** 2)[:hi + 4]
        ac /= ac[0] + 1e-9
        k = lo + int(np.argmax(ac[lo:hi]))
        if ac[k] > 0.5:
            for d in (4, 3, 2):  # two periods look like one long one
                if k // d >= lo and ac[max(lo, k // d - 2):k // d + 3].max() > 0.88 * ac[k]:
                    k //= d
                    break
            out.append(RATE / k)
    return float(np.median(out)) if len(out) > 3 else None


def face(session, x):
    """What makes a voice recognisable, as a list of numbers."""
    import torch
    import torchaudio.compliance.kaldi as kaldi
    x = at16k(x)
    if len(x) < 8000:
        x = np.tile(x, 8000 // max(1, len(x)) + 1)[:8000]
    f = kaldi.fbank(torch.tensor(x)[None] * 32768, num_mel_bins=80, sample_frequency=16000, dither=0).numpy()
    e = session.run(None, {session.get_inputs()[0].name: (f - f.mean(0))[None].astype(np.float32)})[0][0]
    return e / np.linalg.norm(e)


def spoken(x):
    """Seconds from the first to the last sound, and the longest silence in between."""
    h = RATE // 100
    e = np.sqrt((x[:len(x) // h * h].reshape(-1, h) ** 2).mean(1))
    on = np.nonzero(e > e.max() * 0.03)[0]
    return ((on[-1] - on[0] + 1) / 100, float(np.diff(on).max()) / 100 if len(on) > 1 else 0) if len(on) else (0, 0)


def listen(script):
    """What there is to know about every take. Kept in takes/heard.json, so that each is heard only once."""
    from concurrent.futures import ThreadPoolExecutor
    book = os.path.join(TAKES, 'heard.json')
    heard = json.load(open(book)) if os.path.exists(book) else {}
    new = [(p, t) for p in script for t in takes_of(p) if os.path.relpath(t, TAKES) not in heard]
    if new:
        import onnxruntime
        import torch
        torch.set_num_threads(1)
        one = onnxruntime.SessionOptions()
        one.intra_op_num_threads = one.inter_op_num_threads = 1
        ear = onnxruntime.InferenceSession(ear_file(), one, providers=['CPUExecutionProvider'])

        def measure(job):
            p, t = job
            x, _ = sf.read(t, dtype='float32')
            secs, gap = spoken(x)
            return {'hz': pitch(x), 'face': [round(float(v), 4) for v in face(ear, x)], 'secs': secs, 'gap': gap}
        with ThreadPoolExecutor(8) as pool:
            for n, ((p, t), m) in enumerate(zip(new, pool.map(measure, new)), 1):
                heard[os.path.relpath(t, TAKES)] = m
                if n % 500 == 0:
                    print(f'{n}/{len(new)} takes measured', flush=True)
        from faster_whisper import WhisperModel
        try:
            model = WhisperModel(model_dir(LISTENER), device='cuda', compute_type='float16', num_workers=2)
        except Exception:
            model = WhisperModel(model_dir(LISTENER), device='cpu', compute_type='int8', cpu_threads=4, num_workers=3)

        def understand(job):
            p, t = job
            if p['cry']:
                return {}
            x = at16k(sf.read(t, dtype='float32')[0])
            x = np.concatenate([np.zeros(4000, np.float32), x / (np.abs(x).max() + 1e-6) * 0.7, np.zeros(8000, np.float32)])
            segments = list(model.transcribe(x, language='en', beam_size=3, condition_on_previous_text=False, without_timestamps=True)[0])
            return {'text': ' '.join(s.text.strip() for s in segments), 'sure': round(float(np.mean([s.avg_logprob for s in segments])), 2) if segments else -5}
        with ThreadPoolExecutor(3) as pool:
            for n, ((p, t), m) in enumerate(zip(new, pool.map(understand, new)), 1):
                heard[os.path.relpath(t, TAKES)].update(m)
                if n % 500 == 0:
                    print(f'{n}/{len(new)} takes heard', flush=True)
        json.dump(heard, open(book, 'w'))
    return heard


def choose(script):
    heard = listen(script)
    chosen, poor = {}, []
    voice = lambda p: p.get('voice', p['who'])  # a hero with two heads has two
    for one in dict.fromkeys(voice(p) for p in script):
        parts = [p for p in script if voice(p) == one]
        who = parts[0]['who']
        lines = [heard[os.path.relpath(t, TAKES)] for p in parts if not p['cry'] for t in takes_of(p)]
        pitches = [m['hz'] for m in lines if m['hz']]
        want = parts[0].get('pitch') or float(np.median(pitches))
        away = lambda m: abs(12 * np.log2(m['hz'] / want)) if m['hz'] else 3  # semitones
        # the person: the middle of all takes that are about as high as they should be
        near = sorted(lines, key=away)[:max(8, len(lines) // 3)]
        middle = np.mean([m['face'] for m in near], 0)
        middle /= np.linalg.norm(middle)
        for p in parts:
            best = None
            for t in takes_of(p):
                m = heard[os.path.relpath(t, TAKES)]
                expected = 0.35 + len(p['say']) * 0.075
                miss = 0 if p['cry'] else wrong(p['text'], m.get('text', ''))
                same = float(np.dot(m['face'], middle))
                off = max(0, away(m) - (5 if p['cry'] else 2))
                slow = max(0, m['secs'] / expected - (2.4 if p['cry'] else 1.9)) + max(0, 0.45 - m['secs'] / expected) * 3 + max(0, m['gap'] - 0.7)
                score = -3 * miss + 1.6 * same - 0.16 * off - 0.7 * slow + 0.25 * max(-2, m.get('sure', 0))
                if best is None or score > best[0]:
                    best = (score, t, miss, same, off, slow)
            if best is None:
                poor.append(p)
                continue
            score, t, miss, same, off, slow = best
            chosen[f"{who}/{p['id']}"] = {'take': os.path.relpath(t, TAKES), 'wrong': round(miss, 2), 'same': round(same, 2), 'off': round(off, 1), 'heard': heard[os.path.relpath(t, TAKES)].get('text')}
            if miss > 0.3 or off > 5 or slow > 1:
                poor.append(p)
            os.makedirs(os.path.join(VOICES, who), exist_ok=True)
            x, r = sf.read(t, dtype='float32')
            sf.write(os.path.join(VOICES, who, p['id'] + '.wav'), x, r, subtype='FLOAT')
    book = os.path.join(VOICES, 'chosen.json')
    before = json.load(open(book)) if os.path.exists(book) else {}  # the script may be about a few heroes only
    json.dump({**before, **chosen}, open(book, 'w'), indent=1)
    said = [c for c in chosen.values() if c['heard'] is not None]
    print(f"{len(chosen)} parts chosen; of the lines {np.mean([c['wrong'] == 0 for c in said]):.0%} are understood word by word; "
          f"{len(poor)} parts deserve another try: {' '.join(p['who'] + '/' + p['id'] for p in poor[:40])}")
    return poor


if __name__ == '__main__':
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('what', choices=['record', 'choose', 'again'])
    a.add_argument('script')
    a.add_argument('--takes', type=int, default=3)
    a.add_argument('--batch', type=int, default=40, help='lines at the same time; less for less memory')
    a.add_argument('--minutes', type=float, default=60)
    a.add_argument('--seed', type=int, default=int(time.time()) % 10000)
    o = a.parse_args()
    script = json.load(open(o.script))
    if o.what == 'record':
        record(script, o)
    elif o.what == 'choose':
        choose(script)
    else:
        record(choose(script), o)
    sys.exit(0)
