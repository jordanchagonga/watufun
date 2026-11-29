# WatuFun sound generator

Every game sound is designed in code here, so it can be rebuilt or tweaked. The sound identity is in [GAME_UX.md section 18](../../GAME_UX.md): cinematic, like an anime or movie soundtrack. Big drum hits, sub drops, risers, snare rolls, metal, brass and strings, with bells and synth plucks for melody and sparkle. Everything is in D.

## Run

Dev-only. You need Python 3 with `numpy`, `scipy` and `Pillow`, and `ffmpeg` on your PATH.

```bash
python tools/sound/generate.py OUT_DIR --page              # every cue, every version, plus a listening page
python tools/sound/generate.py OUT_DIR --only reveal,flip  # rebuild a few cues (the rest are kept)
```

Each cue has a few versions (`reveal_a`, `reveal_b`, …). For each one the script writes:
- an MP3 (mono, 48 kHz, 80 kbps);
- a picture (waveform on top, spectrogram below);
- its measurements in `manifest.json`.

Open `OUT_DIR/index.html` to listen and pick. The chosen files are copied into `client/public/sounds/` under the cue name, for example `reveal.mp3`.

## How it works

- **Instruments** are functions: `bell`, `pluck`, `strings`, `snare`, `clock_tick`, `digital_tick`, `woodblock`, `taiko`, `sub_drop`, `metal`, `whoosh`, `riser`, `brass`, `pad`, `crash`, plus `reverb` and `sat` (saturation).
- **Designs** (`reveal_a()`, `champion_b()`, …) layer them on a `Mix` timeline.
- **Mastering** sets each cue to a loudness target (`CUES`), with a 3 dB limit on how much any attack is squashed and a -1 dBFS ceiling. Sounds shorter than 0.45 s are set by peak instead.
- **Reproducible:** noise is seeded from the cue name, so the same code always gives the same file.
- `DRUMROLL_S` must match `PODIUM_FLIP_AT[1] + 0.2` in `client/src/components/common.tsx`.
