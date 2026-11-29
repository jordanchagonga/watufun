#!/usr/bin/env python3
"""
Freesound curation tool: search, measure and shortlist cinematic sound candidates for WatuFun.

Usage:
  python tools/sound/freesound.py OUT_DIR [--only reveal,correct] [--per-event 6]

For each game event it runs several descriptive sound-design searches, keeps only licences that are
safe for paid events (CC0, or CC-BY with credit; never NonCommercial), downloads the high-quality
preview MP3s, MEASURES each one and ranks them. It writes OUT_DIR/index.html (a listening page with
the shortlist, measurements and why each was ranked) and OUT_DIR/candidates.json (full metadata).

What the measurements can and can't tell: they catch slow starts, hiss, clipping, wrong length and
thin low end. They can't tell whether a sound feels right. That's decided by listening.

Security: the API key is read from the FREESOUND_API_KEY line in the repo's .env (never committed).
It is only sent to freesound.org and is never printed; error messages are scrubbed of it.
Rate limit: Freesound allows 60 API requests a minute; searches are spaced 1.1 s apart.
Limitation: the API serves the original files only with OAuth2 user login. This tool uses the
high-quality previews (MP3, about 128 kbps), which are ample for game cues after trimming.

Dev-only: needs Python 3 with numpy and scipy, and ffmpeg on PATH.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parents[2]
API = 'https://freesound.org/apiv2/search/text/'
FIELDS = 'id,name,duration,license,username,avg_rating,num_ratings,num_downloads,previews,url,tags'
SAFE_LICENCE = '(license:"Creative Commons 0" OR license:"Attribution")'
SR = 48000

# Event -> purpose, length window (s), kind (shapes the scoring), descriptive searches.
EVENTS = {
    'intro': ('Game start', 'Signature opening: builds then lands hard.', (2.0, 8.0), 'sting',
              ['cinematic trailer intro hit', 'epic trailer opening', 'cinematic riser impact', 'dramatic intro sting']),
    'question': ('Question appears', 'Sharp, focused attention grab. Repeats every question, so not too big.', (0.4, 2.0), 'hit',
                 ['short cinematic whoosh hit', 'tension hit short', 'dark notification impact', 'cinematic swish hit', 'impact short', 'hit cinematic', 'stinger short']),
    'lockin': ('Answer selected (phone)', 'Precise, mechanical lock-in. Quiet and tiny.', (0.03, 0.6), 'click',
               ['mechanical lock click', 'metallic ui click', 'interface select click', 'switch click']),
    'tick': ('Countdown tick', 'One per second, last 5 seconds. Precise and tense, never irritating.', (0.03, 0.8), 'click',
             ['clock tick', 'countdown tick', 'tension tick', 'metronome click']),
    'finalpulse': ('Final seconds tension', 'A tense pulse or heartbeat under the last 5 seconds.', (3.0, 8.0), 'bed',
                   ['heartbeat pulse', 'tension pulse', 'suspense pulse cinematic', 'ticking tension']),
    'timeup': ('Time expired', 'Hard stop: answers are closed.', (0.3, 2.5), 'hit',
               ['cinematic stop hit', 'reverse impact', 'time up hit', 'dramatic cut off']),
    'reveal': ('Answer reveal', 'The big dramatic hit as the right answer turns over.', (0.8, 4.0), 'hit',
               ['deep cinematic hit', 'cinematic bass hit', 'dramatic impact boom', 'dark metallic impact']),
    'correct': ('Correct answer (phone)', 'Satisfying reward, cinematic not arcade.', (0.3, 2.5), 'sting',
                ['cinematic success sting', 'positive shimmer hit', 'success', 'correct answer', 'achievement', 'positive chime', 'reward']),
    'wrong': ('Wrong answer (phone)', 'Dark and low but soft. Never a buzzer.', (0.3, 2.0), 'hit',
              ['dark low impact soft', 'negative cinematic hit', 'wrong answer', 'negative', 'error low', 'fail', 'low boom']),
    'transition': ('Round transition', 'Movement between scenes.', (0.4, 2.5), 'whoosh',
                   ['cinematic whoosh transition', 'metallic transition swoosh', 'short tension sweep', 'whoosh pass by']),
    'leaderboard': ('Leaderboard reveal', 'Dramatic reveal of the standings.', (1.0, 4.0), 'sting',
                    ['dramatic reveal', 'hybrid orchestral sting', 'cinematic boom reveal', 'trailer hit reveal']),
    'buildup': ('Final build-up', 'Rises under the face-down final cards (about 4 s).', (2.5, 7.0), 'riser',
                ['suspense riser', 'drum roll build', 'tension riser cinematic', 'trailer riser']),
    'victory': ('Victory', 'The champion moment. Big, triumphant, cinematic.', (2.0, 8.0), 'sting',
                ['cinematic victory sting', 'epic win orchestral', 'triumph orchestral hit', 'heroic fanfare short']),
    'defeat': ('Defeat / round over', 'For everyone who didn\'t win: dignified, not mocking.', (1.0, 5.0), 'sting',
               ['cinematic fail low', 'game over', 'sad sting', 'lose', 'defeat', 'fail sting', 'sad trombone']),
}


def api_key() -> str:
    for line in (ROOT / '.env').read_text(encoding='utf8').splitlines():
        if line.startswith('FREESOUND_API_KEY='):
            return line.split('=', 1)[1].strip().strip('"\'')
    sys.exit('No FREESOUND_API_KEY in .env')


KEY = ''


def scrub(text: str) -> str:
    return text.replace(KEY, '***') if KEY else text


_last_call = 0.0


def search(query: str, lo: float, hi: float) -> list[dict]:
    global _last_call
    wait = 1.1 - (time.time() - _last_call)
    if wait > 0:
        time.sleep(wait)
    _last_call = time.time()
    params = {'query': query, 'filter': f'duration:[{lo} TO {hi}] {SAFE_LICENCE}', 'fields': FIELDS,
              'sort': 'score', 'page_size': '15', 'token': KEY}
    try:
        with urllib.request.urlopen(API + '?' + urllib.parse.urlencode(params), timeout=30) as r:
            return json.load(r)['results']
    except Exception as e:  # never let the key reach a log
        print(f'  search "{query}" failed: {scrub(str(e))}')
        return []


def fetch(url: str, path: Path) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=90) as r:
            data = r.read()
        path.write_bytes(data)  # written only when complete, so a cut-off download never looks finished
        return True
    except Exception as e:
        print(f'  download failed: {scrub(str(e))}')
        return False


def decode(path: Path) -> np.ndarray:
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(path), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


_K = np.array([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1.0, -1.69065929318241, 0.73248077421585],
               [1.0, -2.0, 1.0, 1.0, -1.99004745483398, 0.99007225036621]])


def measure(x: np.ndarray) -> dict:
    """Objective checks: start delay, loudness, peak, punch, noise floor, low-end weight, brightness."""
    if len(x) < SR // 20:
        x = np.pad(x, (0, SR // 20 - len(x)))
    peak = float(np.max(np.abs(x))) or 1e-9
    db = lambda v: 20 * np.log10(v + 1e-12)  # noqa: E731
    start = int(np.argmax(np.abs(x) > peak * 10 ** (-30 / 20)))  # first moment within 30 dB of the peak
    w = SR // 20
    frames = np.sqrt(np.mean(x[: len(x) // w * w].reshape(-1, w) ** 2, axis=1)) if len(x) >= w else np.array([peak])
    active = frames[frames > peak * 1e-4]
    floor = float(np.percentile(active, 10)) if len(active) else 0.0
    y = signal.sosfilt(_K, x)
    win = int(0.4 * SR)
    yy = np.pad(y, (0, max(0, win - len(y))))
    ms = np.convolve(yy ** 2, np.ones(win) / win, 'valid')
    spec = np.abs(np.fft.rfft(x * np.hanning(len(x))))
    freqs = np.fft.rfftfreq(len(x), 1 / SR)
    energy = spec ** 2
    total = energy.sum() or 1
    clipped = int(np.sum(np.abs(x) > 0.995))
    return {
        'start_ms': round(start / SR * 1000),
        'lufs_max': round(float(-0.691 + 10 * np.log10(ms.max() + 1e-12)), 1),
        'peak_db': round(db(peak), 1),
        'crest_db': round(db(peak) - db(float(np.sqrt(np.mean(x ** 2)))), 1),
        'floor_db': round(db(floor) - db(peak), 1),
        'low_pct': round(100 * energy[freqs < 150].sum() / total),
        'centroid_hz': round(float((freqs * energy).sum() / total)),
        'clipped': clipped,
    }


def score(s: dict, m: dict, kind: str, lo: float, hi: float) -> tuple[float, list[str]]:
    """Ranks candidates on measurable fit. Returns the score and the human reasons behind it."""
    pts, why = 0.0, []
    if m['start_ms'] <= 30:
        pts += 2; why.append('starts instantly')
    elif m['start_ms'] > 120 and kind not in ('riser', 'bed', 'sting', 'whoosh'):
        pts -= 3; why.append(f"slow start ({m['start_ms']} ms), would lag the animation")
    if m['floor_db'] > -40 and kind != 'bed':
        pts -= 2; why.append('audible hiss/noise floor')
    if m['clipped'] > 50:
        pts -= 2; why.append('clipped in places')
    if kind in ('hit', 'sting') and m['low_pct'] >= 25:
        pts += 2; why.append(f"strong low end ({m['low_pct']}% below 150 Hz)")
    if kind == 'hit' and m['crest_db'] >= 14:
        pts += 1; why.append('punchy attack')
    if kind == 'click' and m['centroid_hz'] > 1500 and s['duration'] < 0.3:
        pts += 1; why.append('short and crisp')
    if kind in ('click',) and s['duration'] > 0.4:
        pts -= 1; why.append('long for a click')
    if 'Creative Commons 0' in s['license'] or 'publicdomain/zero' in s['license']:
        pts += 1; why.append('CC0, no credit needed')
    else:
        why.append('CC-BY: needs a credit line')
    if s.get('num_ratings', 0) >= 3 and s.get('avg_rating', 0) >= 4:
        pts += 1; why.append(f"rated {s['avg_rating']:.1f} by {s['num_ratings']}")
    pts += min(2.0, np.log10(1 + s.get('num_downloads', 0)) / 2)
    return pts, why


def main():
    global KEY
    ap = argparse.ArgumentParser()
    ap.add_argument('out', type=Path)
    ap.add_argument('--only')
    ap.add_argument('--per-event', type=int, default=6)
    a = ap.parse_args()
    KEY = api_key()
    out: Path = a.out
    (out / 'audio').mkdir(parents=True, exist_ok=True)
    only = set(a.only.split(',')) if a.only else None
    report = {}
    for ev, (label, purpose, (lo, hi), kind, queries) in EVENTS.items():
        if only and ev not in only:
            continue
        print(f'{ev}: searching', flush=True)
        found: dict[int, dict] = {}
        for q in queries:
            for s in search(q, lo, hi):
                if 'noncommercial' in s['license'].lower() or 'sampling' in s['license'].lower():
                    continue
                s['query'] = q
                found.setdefault(s['id'], s)
        # measure the most promising by Freesound relevance + popularity before ranking on the audio itself
        pool = sorted(found.values(), key=lambda s: -s.get('num_downloads', 0))[:18]
        # Freesound's preview server can take 20-30 s to start each file, so fetch 10 at a time.
        paths = {s['id']: out / 'audio' / f'{ev}-{s["id"]}.mp3' for s in pool}
        todo = [s for s in pool if not paths[s['id']].exists()]
        with ThreadPoolExecutor(10) as ex:
            list(ex.map(lambda s: fetch(s['previews']['preview-hq-mp3'], paths[s['id']]), todo))
        ranked = []
        for s in pool:
            path = paths[s['id']]
            if not path.exists():
                continue
            try:
                m = measure(decode(path))
            except Exception as e:
                print(f'  could not analyse {s["id"]}: {e}')
                continue
            pts, why = score(s, m, kind, lo, hi)
            ranked.append({'id': s['id'], 'name': s['name'], 'by': s['username'], 'url': s['url'],
                           'license': s['license'], 'cc0': 'zero' in s['license'] or 'Creative Commons 0' in s['license'],
                           'seconds': round(s['duration'], 2), 'rating': round(s.get('avg_rating', 0), 1),
                           'ratings': s.get('num_ratings', 0), 'downloads': s.get('num_downloads', 0),
                           'query': s['query'], 'file': f'audio/{path.name}', 'measure': m, 'score': round(pts, 2), 'why': why})
        ranked.sort(key=lambda r: -r['score'])
        report[ev] = {'label': label, 'purpose': purpose, 'kind': kind, 'searched': queries,
                      'found': len(found), 'measured': len(ranked), 'shortlist': ranked[: a.per_event]}
        print(f'  {len(found)} found, {len(ranked)} measured, {min(len(ranked), a.per_event)} shortlisted', flush=True)
    old = out / 'candidates.json'
    if only and old.exists():
        report = {**json.loads(old.read_text()), **report}
    report = {k: report[k] for k in EVENTS if k in report}
    old.write_text(json.dumps(report, indent=1))
    write_page(out, report)


def write_page(out: Path, report: dict):
    e = html.escape
    secs = []
    for ev, r in report.items():
        rows = []
        for i, c in enumerate(r['shortlist'], 1):
            m = c['measure']
            rows.append(f'''<div class="row"><button data-src="{c['file']}">Play</button>
<div class="info"><div class="name">{i}. {e(c['name'])}</div>
<div class="meta"><span class="tag {'cc0' if c['cc0'] else 'by'}">{'CC0' if c['cc0'] else 'CC-BY'}</span>{c['seconds']}s · by {e(c['by'])} · <a href="{e(c['url'])}" target="_blank" rel="noopener">freesound #{c['id']}</a></div>
<div class="meas">starts {m['start_ms']} ms · {m['lufs_max']} LUFS · punch {m['crest_db']} dB · noise {m['floor_db']} dB · low end {m['low_pct']}%</div>
<div class="why">{e('; '.join(c['why']))}</div></div>
<label><input type="radio" name="{ev}" value="{c['id']}">Pick</label></div>''')
        body = ''.join(rows) or '<p class="meta">No usable candidates found. I can search with different terms or design this one in code.</p>'
        secs.append(f'<section><h2>{e(r["label"])}</h2><p class="purpose">{e(r["purpose"])} <span class="meta">({r["found"]} found, {r["measured"]} measured)</span></p>{body}</section>')
    evs = json.dumps(list(report))
    page = f'''<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>WatuFun cinematic picks</title>
<style>
:root{{--ground:#0b0b0d;--plate:#151619;--text:#f5f5f6;--muted:#a4a8b0;--signal:#ffd400;--brand:#20cb6b}}
body{{margin:0;background:var(--ground);color:var(--text);font:16px/1.45 system-ui,sans-serif;padding:24px 16px 90px}}
main{{max-width:900px;margin:auto}}h1{{margin:0 0 4px}}h1 span{{color:var(--brand)}}.lead{{color:var(--muted);margin:0 0 20px}}
section{{background:var(--plate);border-radius:10px;padding:16px;margin:0 0 14px}}h2{{font-size:1.15rem;margin:0}}.purpose{{margin:2px 0 8px}}
.row{{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:start;padding:10px 0;border-top:1px solid #ffffff1a}}
.name{{font-weight:600;overflow-wrap:anywhere}}.meta,.meas{{color:var(--muted);font-size:.85rem}}.meas{{font-family:ui-monospace,monospace;font-size:.78rem}}
.why{{font-size:.85rem;color:#d8dbe0}}a{{color:var(--muted)}}
.tag{{font-size:.72rem;padding:1px 6px;border-radius:4px;margin-right:6px;background:#ffffff22}}.tag.cc0{{background:var(--brand);color:#0b0b0d}}
button{{min-width:64px;min-height:44px;border-radius:8px;border:0;background:var(--signal);color:#0b0b0d;font-weight:700;cursor:pointer}}
label{{display:flex;gap:6px;align-items:center;min-height:44px;cursor:pointer}}input{{width:20px;height:20px}}
#out{{position:fixed;left:0;right:0;bottom:0;background:#000d;padding:12px 16px;font:13px monospace;overflow-wrap:anywhere}}
</style><main><h1>Watu<span>Fun</span> cinematic picks</h1>
<p class="lead">Real recordings from Freesound, safe licences only (CC0, or CC-BY with a credit; never non-commercial). Each event was searched with several sound-design terms, then every candidate was measured and ranked. The notes under each one say why. The measurements catch slow starts, hiss and thin low end; whether it <em>feels</em> right is your call. Pick one per event and paste the line at the bottom to Claude.</p>
{''.join(secs)}</main><div id="out">Picks: none yet</div>
<script>
const a=new Audio();document.querySelectorAll('button[data-src]').forEach(b=>b.onclick=()=>{{a.pause();a.src=b.dataset.src;a.currentTime=0;a.play()}});
const evs={evs};
document.addEventListener('change',()=>{{document.getElementById('out').textContent='Picks: '+evs.map(v=>{{const r=document.querySelector('input[name='+v+']:checked');return v+'='+(r?r.value:'-')}}).join(' ')}});
</script>'''
    (out / 'index.html').write_text(page, encoding='utf8')


if __name__ == '__main__':
    main()
