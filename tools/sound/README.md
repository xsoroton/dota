# How the sounds are made

You need none of this to play: the finished sounds are in `client/sound/`. Read on if you want to change one, or give a hero a new line.

Nothing here is an oscillator any more. Effects are mixed from real recordings, music is played on a sampled orchestra, and a speech model speaks the
voices. The ingredients are not part of the project, because they are far too big. They live in `~/.cache/lancients-sound`, or where the environment
variable `LANCIENTS_SOUND` points to. The game itself needs none of them: it still starts with nothing but `node`.

## Once: get the ingredients

About 3 GB for effects and music, and 6 GB more for the voices. You need Node 20, Python 3.12 and, only for new voice lines, an NVIDIA graphics card with 8 GB.

```bash
python3 -m venv ~/.cache/lancients-sound/venv
~/.cache/lancients-sound/venv/bin/pip install numpy scipy soundfile lameenc py7zr
~/.cache/lancients-sound/venv/bin/python -I tools/sound/fetch.py
```

`fetch.py` downloads the recordings in [sources.json](sources.json), all free for any use, and checks the license on each OpenGameArt pack. For the voices, also:

```bash
~/.cache/lancients-sound/venv/bin/pip install qwen-tts faster-whisper onnxruntime torchaudio nvidia-cublas-cu12
```

The models come from Hugging Face when they are needed for the first time.

## Change an effect or the music

| File | Content |
|---|---|
| [effects.js](effects.js), [originals.js](originals.js) | One recipe per sound: layers of recordings, how loud, how much echo, how many variants |
| [parts.js](parts.js) | What the recipes are made of: a clash, a thud, a flame, splashing water, a roar |
| [music.js](music.js) | The pieces, written as notes, and the surroundings of forest, river and night |
| [instruments.js](instruments.js) | The orchestra: which recorded note to take, and how to play it |
| [dsp.js](dsp.js) | Tools for cutting, filtering, echo and levels |
| [library.js](library.js) | Finds recordings by name, such as `iron/metal_hit_*` |

```bash
node tools/build-sounds.js effects           # or: places, music/battle, voices/korgath; without a name everything
```

This writes `client/sound/effects.bank` and brings the [credits](../../client/sound/CREDITS.md) up to date. Every layer is brought to the same loudness before
it is mixed, so the numbers in a recipe say how strong one *hears* a layer.

## Anka's voice

Drow Ranger's voice (Anka) was generated with OpenAI Sound, not by `voices.py`. Her takes are read from `voices/anka/` in the folder for ingredients, one
`<id>.wav` per line and cry (`start0.wav`, `huh0.wav`, ...). Without that folder `build-sounds.js` leaves `voices/sylara.bank` as it is. Do not make her
takes with `voices.py`, which would give her another voice; a new line of hers needs a new take from OpenAI Sound.

## Give a hero a new line

1. Write it into `client/sound/lines.js`. How the hero speaks is in [cast.js](cast.js).
2. Print the script, record what is missing, and let the computer choose the best take of each line. Names after `--cast`, such as `--cast jakiro`, limit
   the script to these heroes:

   ```bash
   node tools/build-sounds.js --cast > ~/.cache/lancients-sound/script.json
   ~/.cache/lancients-sound/venv/bin/python tools/sound/voices.py record ~/.cache/lancients-sound/script.json
   ~/.cache/lancients-sound/venv/bin/python tools/sound/voices.py choose ~/.cache/lancients-sound/script.json
   ```

3. `node tools/build-sounds.js voices/korgath`

Lines are recorded three times. A speech recogniser listens to every take, and the one it understands best wins, if it also has the right pitch and sounds
like the same person as the other lines. `voices.py again` gives those another try of which no take was good. Describe a voice by how it *sounds* ("very deep,
gravelly, restrained"), not by what it does: words like *shouts*, and exclamation marks, make the model squeak.
