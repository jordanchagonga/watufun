#!/usr/bin/env python3
"""
Builds the game's final sound files from the host's picks (2026-11-23) into client/public/sounds/.

Each cue is a code-made design from generate.py, a Freesound recording (high-quality preview), or both
layered with their hits lined up. Every file is trimmed, levelled with generate.master() and exported as
mono MP3. It also writes tools/sound/sounds.json: the manifest (sources, creators, licences, sizes).

Usage:  python tools/sound/build_final.py
Freesound previews are cached in tools/sound/.cache/ (git-ignored); missing ones are fetched with the
API key from .env (never printed). Dev-only, like generate.py.
"""
from __future__ import annotations

import importlib.util
import json
import subprocess
import urllib.parse
import urllib.request
import zlib
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / 'client' / 'public' / 'sounds'
CACHE = HERE / '.cache'

spec = importlib.util.spec_from_file_location('generate', HERE / 'generate.py')
gen = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gen)
SR = gen.SR

FS = json.loads((HERE / 'freesound-picks.json').read_text(encoding='utf8'))['picks']

# cue: (code design or None, freesound event or None, how to line up a layer, max seconds, target LUFS, where, note)
# Layers line up on the onset (start of the hit) or on the loudest moment ('peak'); code layer sits under at 0.7.
CUES = {
    'intro':       ('intro_b',     'intro',      'peak',  5.5, -12, 'screen', 'First question: synth build, then the title hit (layered).'),
    'question':    ('question_a',  None,         None,    None, -16, 'screen', 'Each later question.'),
    'tick':        (None,          'tick',       None,    0.4,  -20, 'screen', 'Last 5 seconds, at 5, 4, 3, 2.'),
    'tickfinal':   ('tickfinal_c', None,         None,    None, -15, 'screen', 'The tick at 1.'),
    'finalpulse':  (None,          'finalpulse', None,    5.0,  -22, 'screen', 'Heartbeat under the last 5 seconds; stops when answers close.'),
    'lockin':      ('lockin_b',    'lockin',     'onset', 0.3,  -20, 'phone',  'You tap an answer (layered click).'),
    'timeup':      ('timeup_a',    None,         None,    None, -15, 'screen', "Time's up."),
    'allin':       ('allin_a',     None,         None,    None, -16, 'screen', 'Everyone answered early.'),
    'reveal':      ('reveal_b',    'reveal',     'onset', 3.2,  -11, 'screen', 'The right answer turns over (layered impact).'),
    'correct':     (None,          'correct',    None,    None, -14, 'phone',  'You got it right.'),
    'wrong':       ('wrong_a',     None,         None,    None, -17, 'phone',  'Wrong or no answer: soft and dark, never a buzzer.'),
    'overtake':    ('overtake_b',  None,         None,    None, -16, 'phone',  'You moved up the standings.'),
    'transition':  ('whoosh_a',    'transition', 'peak',  2.4,  -19, 'screen', 'Into the standings between questions (layered).'),
    'leaderboard': (None,          'leaderboard', None,   3.7,  -13, 'screen', 'Final standings appear.'),
    'join':        ('join_b',      None,         None,    None, -21, 'screen', 'A player joins the lobby (pitch varied in code).'),
    'roundwin':    ('roundwin_b',  None,         None,    None, -12, 'screen', 'A round ends: the round results appear.'),
    'buildup':     ('drumroll_c',  None,         None,    None, -14, 'screen', 'Under the face-down final cards; ends on the champion.'),
    'flip':        ('flip_c',      None,         None,    None, -13, 'screen', 'Third and second place turn over.'),
    'victory':     ('champion_c',  'victory',    'onset', 6.0,  -10, 'both',   'The champion (layered). Phones: the winner only.'),
    'defeat':      (None,          'defeat',     None,    None, -17, 'phone',  'Final result for players outside the top three.'),
}


def api_key() -> str:
    for line in (ROOT / '.env').read_text(encoding='utf8').splitlines():
        if line.startswith('FREESOUND_API_KEY='):
            return line.split('=', 1)[1].strip().strip('"\'')
    raise SystemExit('No FREESOUND_API_KEY in .env')


def freesound_file(sid: int) -> Path:
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f'{sid}.mp3'
    if path.exists():
        return path
    key = api_key()
    try:
        q = urllib.parse.urlencode({'fields': 'previews', 'token': key})
        with urllib.request.urlopen(f'https://freesound.org/apiv2/sounds/{sid}/?{q}', timeout=60) as r:
            url = json.load(r)['previews']['preview-hq-mp3']
        with urllib.request.urlopen(url, timeout=120) as r:
            path.write_bytes(r.read())
    except Exception as e:
        raise SystemExit(f'Could not fetch Freesound {sid}: {str(e).replace(key, "***")}')
    return path


def decode(path: Path) -> np.ndarray:
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(path), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def envelope(x):
    w = int(0.01 * SR)
    return np.sqrt(np.convolve(x ** 2, np.ones(w) / w, 'same'))


def onset(x) -> int:
    e = envelope(x)
    return int(np.argmax(e > e.max() * 0.1))


def peak(x) -> int:
    return int(np.argmax(envelope(x)))


def trim_lead(x, db=-40):
    """Drop silence before the sound starts, so it lands with the animation."""
    i = int(np.argmax(np.abs(x) > np.max(np.abs(x)) * 10 ** (db / 20)))
    return x[max(0, i - int(0.002 * SR)):]


def cap(x, seconds):
    """Shorten to `seconds` with a gentle 0.6 s fade."""
    n = int(seconds * SR)
    if len(x) <= n:
        return x
    x = x[:n].copy()
    f = int(0.6 * SR)
    x[-f:] *= np.linspace(1, 0, f) ** 1.5
    return x


def code_sound(name: str) -> np.ndarray:
    gen.RNG = np.random.default_rng(zlib.crc32(name.encode()))  # same seed as generate.py, so identical
    return getattr(gen, name)()


def layer(a, b, mode):
    """Place b (the code layer, at 0.7) so its hit lines up with a's."""
    ia, ib = (onset(a), onset(b)) if mode == 'onset' else (peak(a), peak(b))
    shift = ia - ib
    if shift < 0:  # b's hit comes later: delay a instead
        a = np.pad(a, (-shift, 0))
        shift = 0
    n = max(len(a), shift + len(b))
    out = np.zeros(n)
    out[: len(a)] += a
    out[shift: shift + len(b)] += 0.7 * b
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for cue, (code, fs_ev, mode, max_s, target, where, note) in CUES.items():
        sources = []
        fs = None
        if fs_ev:
            pick = FS[fs_ev]
            fs = trim_lead(decode(freesound_file(pick['id'])))
            sources.append({'type': 'freesound', 'id': pick['id'], 'name': pick['name'], 'creator': pick['by'],
                            'url': pick['url'], 'license': pick['license'], 'credit_required': not pick['cc0']})
        cs = None
        if code:
            cs = code_sound(code)
            sources.append({'type': 'code', 'design': code, 'script': 'tools/sound/generate.py'})
        x = layer(fs, cs, mode) if fs is not None and cs is not None else (fs if fs is not None else cs)
        if fs is not None and cs is None:
            x = trim_lead(x)
        if max_s:
            x = cap(x, max_s)
        x = gen.master(x, target)
        wav = OUT / f'{cue}.wav'
        mp3 = OUT / f'{cue}.mp3'
        from scipy.io import wavfile
        wavfile.write(wav, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '80k', str(mp3)], check=True)
        wav.unlink()
        manifest[cue] = {'file': f'sounds/{cue}.mp3', 'where': where, 'purpose': note, 'seconds': round(len(x) / SR, 2),
                         'kb': round(mp3.stat().st_size / 1024, 1), 'lufs_max': round(gen.loudness_max(x), 1),
                         'layered': bool(code and fs_ev), 'sources': sources}
        print(f"{cue:12s} {manifest[cue]['seconds']:5.2f}s {manifest[cue]['kb']:5.1f}KB {where:6s} {'+'.join(s['type'] for s in sources)}")
    (HERE / 'sounds.json').write_text(json.dumps(manifest, indent=1), encoding='utf8')
    credits = [s for m in manifest.values() for s in m['sources'] if s.get('credit_required')]
    print(f'{len(manifest)} sounds, {sum(m["kb"] for m in manifest.values()):.0f} KB total; {len(credits)} need a credit')


if __name__ == '__main__':
    main()
