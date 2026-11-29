#!/usr/bin/env python3
"""
WatuFun sound generator: every game sound is designed here in code, so it can be rebuilt or tweaked.

Identity (GAME_UX.md section 18): cinematic, like an anime or movie soundtrack. Big drum hits, sub drops,
risers, struck metal, brass and strings carry the big moments; bells (celesta-like FM) and modern synth
plucks carry the melody and the sparkle. Everything tonal is in D (D major pentatonic for rewards,
darker D minor colours for tension).

Usage:
  python tools/sound/generate.py OUT_DIR [--only reveal,correct] [--page]
Writes OUT_DIR/<cue>_<variant>.mp3 (mono, 48 kHz, 80 kbps), a picture of each sound (.png),
manifest.json with measurements, and with --page an index.html listening page.

Dev-only: needs Python 3 with numpy, scipy and Pillow, and ffmpeg on PATH. Nothing here ships to players;
only the chosen MP3s are copied into client/public/sounds/.
Every sound is reproducible: noise is seeded from the cue name.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import zlib
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile
from scipy.ndimage import minimum_filter1d, uniform_filter1d

SR = 48000
RNG = np.random.default_rng(0)

# Notes used by the palette (Hz). D is home.
N = {
    'D1': 36.71, 'D2': 73.42, 'A2': 110.0, 'D3': 146.83, 'Eb3': 155.56, 'F3': 174.61, 'G3': 196.0,
    'A3': 220.0, 'B3': 246.94, 'C4': 261.63, 'D4': 293.66, 'E4': 329.63, 'F4': 349.23, 'F#4': 369.99,
    'G4': 392.0, 'A4': 440.0, 'B4': 493.88, 'D5': 587.33, 'E5': 659.26, 'F#5': 739.99, 'G5': 783.99,
    'A5': 880.0, 'B5': 987.77, 'D6': 1174.66, 'E6': 1318.51, 'F#6': 1479.98, 'A6': 1760.0,
}


# ---------------------------------------------------------------- basics

def t_axis(dur: float) -> np.ndarray:
    return np.arange(int(dur * SR)) / SR


def noise(dur: float) -> np.ndarray:
    return RNG.standard_normal(int(dur * SR))


def env(dur: float, attack: float = 0.002, tau: float = 0.3) -> np.ndarray:
    """Exponential decay with a short linear attack. tau = time to fall to 37%."""
    t = t_axis(dur)
    a = np.clip(t / attack, 0, 1) if attack > 0 else 1.0
    return a * np.exp(-t / tau)


def glide_sine(f0: float, f1: float, dur: float, glide: float = 0.05) -> np.ndarray:
    """Sine whose pitch falls (or rises) exponentially from f0 to f1."""
    t = t_axis(dur)
    f = f1 + (f0 - f1) * np.exp(-t / glide)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def sos(kind: str, f, order: int = 2):
    nyq = SR / 2 * 0.95
    if isinstance(f, (list, tuple)):
        f = [min(max(x, 20), nyq) for x in f]
    else:
        f = min(max(f, 20), nyq)
    return signal.butter(order, f, btype=kind, fs=SR, output='sos')


def lp(x, f, order=2):
    return signal.sosfilt(sos('lowpass', f, order), x)


def hp(x, f, order=2):
    return signal.sosfilt(sos('highpass', f, order), x)


def bp(x, lo, hi, order=2):
    return signal.sosfilt(sos('bandpass', [lo, hi], order), x)


def sweep(x, freq_of, kind='lowpass', block=256):
    """Time-varying filter: freq_of(fraction 0..1) gives the cutoff (or band centre) for each block."""
    out = np.empty_like(x)
    zi = None
    n = len(x)
    for s in range(0, n, block):
        e = min(n, s + block)
        f = freq_of(s / n)
        coeffs = sos('bandpass', [f / 1.5, f * 1.5]) if kind == 'bandpass' else sos(kind, f)
        if zi is None:
            zi = np.zeros((coeffs.shape[0], 2))
        out[s:e], zi = signal.sosfilt(coeffs, x[s:e], zi=zi)
    return out


def sat(x, drive=1.5):
    """Soft saturation (adds weight and glue to hits)."""
    peak = np.max(np.abs(x)) or 1.0
    return np.tanh(drive * x / peak) / np.tanh(drive) * peak


class Mix:
    def __init__(self, dur: float = 0.0):
        self.buf = np.zeros(int(dur * SR))

    def add(self, x, at: float = 0.0, gain: float = 1.0) -> 'Mix':
        i = int(round(at * SR))
        end = i + len(x)
        if end > len(self.buf):
            self.buf = np.pad(self.buf, (0, end - len(self.buf)))
        self.buf[i:end] += x * gain
        return self

    @property
    def x(self):
        return self.buf


def reverb(x, rt60=1.8, wet=0.25, predelay=0.012, damp=6000.0):
    """Synthetic hall: decaying filtered noise impulse plus a few early reflections."""
    n = int(rt60 * SR)
    t = np.arange(n) / SR
    ir = RNG.standard_normal(n) * np.exp(-6.91 * t / rt60)
    ir = lp(ir, damp)
    for d, g in ((0.011, 0.5), (0.019, 0.35), (0.027, 0.25), (0.041, 0.18)):
        ir[int(d * SR)] += g * 3
    ir = np.concatenate([np.zeros(int(predelay * SR)), ir])
    ir /= np.sqrt(np.sum(ir ** 2))
    tail = signal.fftconvolve(x, ir)
    dry = np.pad(x, (0, len(tail) - len(x)))
    return dry + wet * tail


# ---------------------------------------------------------------- instruments

def bell(f, dur=1.6, bright=0.6):
    """FM bell / celesta: a glassy strike whose bright overtones melt into a pure tone (the anime sparkle)."""
    t = t_axis(dur)
    index = (1.2 + 3.0 * bright) * np.exp(-t / 0.12)
    x = np.sin(2 * np.pi * f * t + index * np.sin(2 * np.pi * f * 3.5 * t)) * np.exp(-t / 0.6)
    x += 0.25 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t / 0.22)
    return x * np.clip(t / 0.0008, 0, 1)


def saw(f, dur, cents=(-7, 0, 6)):
    """Band-limited detuned saw stack (no aliasing)."""
    t = t_axis(dur)
    x = np.zeros_like(t)
    for c in cents:
        fd = f * 2 ** (c / 1200)
        h = np.arange(1, int(min(9000, SR / 2.2) / fd) + 1)
        x += np.sum(np.sin(2 * np.pi * fd * np.outer(h, t) + c) / h[:, None], axis=0)
    return x / len(cents)


def pluck(f, dur=0.9, bright=0.6):
    """Modern synth pluck: a saw through a filter that snaps shut."""
    x = sweep(saw(f, dur, (-5, 5)), lambda q: 250 + 5200 * bright * np.exp(-q * dur / 0.07))
    return x * env(dur, 0.002, 0.25)


def strings(freqs, dur=2.0, attack=0.25, release=0.8, bright=0.5):
    """String section: detuned saws, soft filter, slow bow-in and release."""
    t = t_axis(dur)
    x = np.zeros_like(t)
    for f in freqs:
        x += saw(f, dur)
    x = lp(x / len(freqs), 900 + 2600 * bright, 2)
    return x * np.clip(t / attack, 0, 1) * np.clip((dur - t) / release, 0, 1)


def snare(dur=0.35, tau=0.09):
    """Orchestral snare: short tonal body plus bright rattling noise."""
    body = glide_sine(260, 190, dur, 0.02) * env(dur, 0.0005, 0.04) * 0.6
    rattle = bp(noise(dur), 1500, 9000) * env(dur, 0.0005, tau)
    return body + rattle


def clock_tick(f=3000, dur=0.08):
    """Mechanical clock tick: a dry, bright click."""
    t = t_axis(dur)
    return bp(noise(dur), 2000, 9000) * np.exp(-t / 0.004) + 0.5 * np.sin(2 * np.pi * f * t) * np.exp(-t / 0.006)


def digital_tick(f=1800, dur=0.12):
    """Clean electronic tick, like a TV studio countdown."""
    t = t_axis(dur)
    return np.sin(2 * np.pi * f * t) * env(dur, 0.0008, 0.025) + 0.4 * hp(noise(dur), 4000) * np.exp(-t / 0.002)


def woodblock(f=1000, dur=0.18):
    t = t_axis(dur)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.028) + 0.35 * np.sin(2 * np.pi * f * 2.71 * t) * np.exp(-t / 0.01)
    click = bp(noise(dur), f * 0.8, min(f * 4, 16000)) * np.exp(-t / 0.003) * 0.5
    return x + click


def taiko(f=60, dur=1.6, size=1.0):
    """Big drum: pitched body that drops into place, skin noise, a hard front edge, saturated."""
    body = glide_sine(f * 2.3, f, dur, 0.035) * env(dur, 0.001, 0.55 * size)
    skin = lp(noise(dur), 1100) * env(dur, 0.0005, 0.07 * size) * 0.7
    edge = hp(noise(dur), 3000) * env(dur, 0.0002, 0.003) * 0.4
    return sat(body + skin + edge, 1.8)


def sub_drop(f0=110, f1=36, dur=1.4, glide=0.22):
    return glide_sine(f0, f1, dur, glide) * env(dur, 0.002, 0.5)


def metal(f=400, dur=1.6):
    """Inharmonic struck metal (bell plate), with slow beating for shimmer."""
    t = t_axis(dur)
    x = np.zeros_like(t)
    for ratio, amp, tau in ((1, 1, 0.9), (2.76, 0.6, 0.55), (5.40, 0.4, 0.3), (8.93, 0.25, 0.16), (13.34, 0.15, 0.08)):
        if f * ratio < SR / 2.2:
            x += amp * (np.sin(2 * np.pi * f * ratio * t) + np.sin(2 * np.pi * f * ratio * 1.0035 * t)) / 2 * np.exp(-t / tau)
    return x * np.clip(t / 0.0008, 0, 1)


def burst(dur=0.3, tau=0.06, cutoff=7000):
    return lp(noise(dur), cutoff) * env(dur, 0.0005, tau)


def whoosh(dur=0.6, lo=250, hi=5000, peak=0.6):
    """Air moving past: band of noise that sweeps up and back, swelling to `peak` then fading."""
    x = noise(dur)
    x = sweep(x, lambda q: lo * (hi / lo) ** np.sin(np.pi * min(q / peak, 1) / 2) if q < peak
              else hi * (lo / hi) ** ((q - peak) / (1 - peak)) ** 0.7, 'bandpass')
    t = t_axis(dur) / dur
    shape = np.where(t < peak, (t / peak) ** 2, ((1 - t) / (1 - peak)) ** 1.5)
    return x * shape


def riser(dur=2.0, lo=150, hi=9000, tonal=True):
    """Noise sweeping open plus (optionally) a rising tonal stack, crescendo to the end."""
    x = sweep(noise(dur), lambda q: lo * (hi / lo) ** (q ** 1.6), 'lowpass') * 0.6
    t = t_axis(dur)
    q = t / dur
    if tonal:
        for base, g in ((N['D3'], 0.5), (N['A3'], 0.35), (N['D4'], 0.3)):
            f = base * 2 ** (q ** 1.8)  # one octave up, accelerating
            ph = 2 * np.pi * np.cumsum(f) / SR
            trem = 0.6 + 0.4 * np.sin(2 * np.pi * (4 + 14 * q ** 2) * t)  # tremolo speeds up
            x += g * np.sin(ph) * trem
    return x * q ** 2.2


def brass(freqs, dur=1.5, attack=0.02, tau=0.6, bright=1.0):
    """Anime-style brass stab: detuned band-limited saws through a filter that opens then closes."""
    t = t_axis(dur)
    x = np.zeros_like(t)
    for f in freqs:
        for cents in (-8, 0, 7):
            fd = f * 2 ** (cents / 1200)
            h = np.arange(1, int(min(9000, SR / 2.2) / fd) + 1)
            x += np.sum(np.sin(2 * np.pi * fd * np.outer(h, t)) / h[:, None], axis=0) / 3
    x /= max(1, len(freqs))
    cutoff = lambda q: 400 + 3200 * bright * np.exp(-q * dur / 0.25)  # noqa: E731
    x = sweep(x, cutoff, 'lowpass')
    return x * env(dur, attack, tau)


def pad(freqs, dur=3.0, attack=0.4, release=1.2):
    """Soft choir-like pad: sine stacks with slow vibrato."""
    t = t_axis(dur)
    x = np.zeros_like(t)
    for f in freqs:
        vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t + f)
        ph = 2 * np.pi * np.cumsum(f * vib) / SR
        x += np.sin(ph) + 0.25 * np.sin(2 * ph) + 0.1 * np.sin(3 * ph)
    shape = np.clip(t / attack, 0, 1) * np.clip((dur - t) / release, 0, 1)
    return x / len(freqs) * shape


def crash(dur=2.2):
    return hp(noise(dur), 4500) * env(dur, 0.001, 0.6) * 0.5


# ---------------------------------------------------------------- sound designs
# Each cue: (label, where, purpose, target loudness in LUFS (short peak), {variant: builder}).

def reveal_a():
    m = Mix()
    m.add(taiko(62), 0, 1.0).add(sub_drop(110, 40), 0, 0.8).add(burst(0.3), 0, 0.3)
    m.add(strings([N['D3'], N['A3'], N['D4'], N['F#4']], 1.4, 0.005, 1.2, 0.8), 0, 0.6)
    for f in ('D5', 'F#5', 'A5'):
        m.add(bell(N[f], 1.8, 0.7), 0.01, 0.22)
    return reverb(m.x, 2.0, 0.3)


def reveal_b():
    m = Mix()
    m.add(taiko(55, 1.8, 1.1), 0, 1.0).add(sub_drop(100, 37), 0, 0.7)
    m.add(metal(N['D4'], 2.0), 0, 0.3).add(burst(0.25, 0.05), 0, 0.3)
    for i, f in enumerate(('D6', 'A5', 'F#6')):
        m.add(bell(N[f], 1.4, 0.8), 0.06 + i * 0.06, 0.18)
    return reverb(m.x, 2.6, 0.35)


def reveal_c():
    m = Mix()
    m.add(taiko(58), 0, 0.9).add(brass([N['D3'], N['A3'], N['D4'], N['F#4']], 1.6, 0.008, 0.5), 0, 0.9)
    m.add(burst(0.3), 0, 0.35).add(sub_drop(95, 37), 0, 0.6)
    return reverb(m.x, 2.2, 0.3)


def correct_a():
    m = Mix()
    for i, f in enumerate(('D5', 'F#5', 'A5')):
        m.add(bell(N[f], 1.0, 0.5), i * 0.07, 0.6)
    m.add(bell(N['D6'], 0.9, 0.3), 0.2, 0.25)
    return reverb(m.x, 0.8, 0.2)


def correct_b():
    m = Mix().add(pluck(N['A4'], 0.7, 0.7), 0, 0.7).add(pluck(N['D5'], 0.9, 0.8), 0.09, 0.8)
    m.add(bell(N['A5'], 0.8, 0.3), 0.1, 0.2)
    return reverb(m.x, 0.7, 0.18)


def correct_c():
    m = Mix().add(riser(0.25, 3000, 12000, tonal=False), 0, 0.15)
    for i, f in enumerate(('D5', 'F#5', 'A5', 'D6')):
        m.add(bell(N[f], 1.1, 0.5), 0.02 + i * 0.025, 0.4)
    return reverb(m.x, 1.0, 0.25)


def wrong_a():
    m = Mix().add(pluck(N['A3'], 0.7, 0.2), 0, 0.8).add(pluck(N['F3'], 0.9, 0.2), 0.13, 0.9)
    return reverb(lp(m.x, 1800), 0.6, 0.15)


def wrong_b():
    m = Mix().add(sub_drop(90, 45, 0.6, 0.06), 0, 0.6)
    m.add(strings([N['D3'], N['F3']], 0.9, 0.04, 0.5, 0.2), 0, 0.7)
    return reverb(lp(m.x, 1300), 0.6, 0.12)


def wrong_c():
    m = Mix().add(bell(N['F4'], 0.7, 0.1), 0, 0.6).add(bell(N['D4'], 0.9, 0.1), 0.11, 0.7)
    m.add(glide_sine(110, 82, 0.5, 0.15) * env(0.5, 0.005, 0.15), 0.1, 0.35)
    return reverb(lp(m.x, 1800), 0.6, 0.15)


def tick_a():
    return woodblock(1150, 0.15)


def tick_b():
    return clock_tick(3000, 0.08)


def tick_c():
    return digital_tick(1800, 0.12)


def tickfinal_a():
    return Mix().add(woodblock(820, 0.2)).add(glide_sine(90, 50, 0.4, 0.05) * env(0.4, 0.002, 0.12), 0, 0.7).x


def tickfinal_b():
    return Mix().add(clock_tick(2400, 0.1)).add(sub_drop(90, 45, 0.5, 0.06), 0, 0.7).x


def tickfinal_c():
    return Mix().add(digital_tick(1200, 0.25)).add(taiko(80, 0.7, 0.4), 0, 0.5).x


def flip_a():
    return reverb(Mix().add(taiko(70, 1.0, 0.7)).add(burst(0.2), 0, 0.25).x, 1.4, 0.22)


def flip_b():
    m = Mix().add(snare(0.4, 0.1), 0, 0.7).add(sub_drop(100, 45, 0.6, 0.05), 0, 0.8)
    m.add(whoosh(0.4, 400, 3000, 0.15), 0, 0.2)
    return reverb(m.x, 1.2, 0.2)


def flip_c():
    m = Mix().add(taiko(75, 0.9, 0.6), 0, 0.8).add(metal(N['A4'], 1.2), 0, 0.25)
    return reverb(m.x, 1.6, 0.25)


DRUMROLL_S = 3.8  # = PODIUM_FLIP_AT[1] + 0.2 in the client


def on_time(x):
    """Cut the build-up so it ends with the champion hit (a 60 ms release, not a click)."""
    x = x[: int(DRUMROLL_S * SR)].copy()
    f = int(0.06 * SR)
    x[-f:] *= np.linspace(1, 0, f) ** 2
    return x


def drumroll_a():
    m = Mix(DRUMROLL_S)
    t = 0.0
    while t < DRUMROLL_S - 0.03:  # orchestral snare roll, accelerating and swelling
        q = t / DRUMROLL_S
        m.add(snare(0.2, 0.05), t, 0.12 + 0.88 * q ** 1.5)
        t += 0.15 * (1 - q) + 0.04
    m.add(riser(DRUMROLL_S, 300, 6000, tonal=False), 0, 0.5)
    return on_time(reverb(m.x[: int(DRUMROLL_S * SR)], 1.1, 0.18))


def drumroll_b():
    m = Mix(DRUMROLL_S)
    t = 0.0
    while t < DRUMROLL_S - 0.05:
        q = t / DRUMROLL_S
        m.add(taiko(64 + 8 * q, 0.5, 0.35), t, 0.2 + 0.8 * q ** 1.4)
        t += 0.3 * (1 - q) + 0.07
    swell = brass([N['D2'], N['A2'], N['D3']], DRUMROLL_S, DRUMROLL_S * 0.9, 9.0, 0.5)
    m.add(swell * (t_axis(DRUMROLL_S) / DRUMROLL_S) ** 1.5, 0, 0.7)
    return on_time(reverb(m.x[: int(DRUMROLL_S * SR)], 1.4, 0.2))


def drumroll_c():
    m = Mix(DRUMROLL_S).add(riser(DRUMROLL_S, 150, 9000, tonal=True), 0, 0.8)
    t = 0.0
    while t < DRUMROLL_S - 0.1:  # heartbeat that speeds up
        q = t / DRUMROLL_S
        m.add(sub_drop(80, 45, 0.3, 0.04) * env(0.3, 0.002, 0.09), t, 0.3 + 0.5 * q)
        m.add(sub_drop(80, 45, 0.3, 0.04) * env(0.3, 0.002, 0.09), t + 0.16 * (1 - q) + 0.06, 0.2 + 0.4 * q)
        t += 0.8 * (1 - q) + 0.25
    return on_time(reverb(m.x[: int(DRUMROLL_S * SR)], 1.2, 0.2))


def champion_a():
    m = Mix()
    m.add(taiko(58, 2.0, 1.2), 0, 1.0).add(sub_drop(100, 37, 1.8), 0, 0.7).add(crash(2.5), 0, 0.3)
    for i, f in enumerate(('D5', 'F#5', 'A5')):
        m.add(bell(N[f], 0.9, 0.7), i * 0.12, 0.4)
    m.add(taiko(70, 1.6, 0.9), 0.4, 0.7)
    m.add(strings([N['D3'], N['A3'], N['D4'], N['F#4'], N['A4']], 2.8, 0.08, 1.4, 0.7), 0.38, 0.8)
    m.add(bell(N['D6'], 1.8, 0.8), 0.4, 0.35)
    for i, f in enumerate(('F#6', 'A6')):
        m.add(bell(N[f], 1.5, 0.6), 0.55 + i * 0.1, 0.2)
    return reverb(m.x, 2.4, 0.3)


def champion_b():
    m = Mix()
    hits = ((0.0, ['D3', 'A3', 'D4', 'F#4', 'A4'], 0.45), (0.33, ['G3', 'B3', 'D4', 'G4'], 0.45), (0.66, ['D3', 'A3', 'D4', 'F#4', 'A4', 'D5'], 2.6))
    for at, chord, dur in hits:
        m.add(brass([N[n] for n in chord], dur, 0.008, 0.18 if dur < 1 else 1.0), at, 0.9)
        m.add(taiko(60, 1.4, 0.8 if dur < 1 else 1.2), at, 0.8)
    m.add(riser(0.66, 2000, 9000, tonal=False), 0, 0.25).add(crash(2.6), 0.66, 0.4).add(sub_drop(100, 37, 2.0), 0.66, 0.7)
    return reverb(m.x, 2.2, 0.3)


def champion_c():
    m = Mix()
    m.add(taiko(58, 2.0, 1.2), 0, 1.0).add(sub_drop(100, 37, 1.8), 0, 0.6)
    m.add(pad([N['D3'], N['A3'], N['D4'], N['F#4'], N['A4']], 4.0, 0.25, 1.6), 0.05, 0.5)
    for i, f in enumerate(('D5', 'E5', 'F#5', 'A5', 'B5', 'D6', 'E6', 'F#6', 'A6')):
        m.add(bell(N[f], 1.2, 0.6), 0.1 + i * 0.05, 0.3)
    return reverb(m.x, 3.0, 0.4)


def intro_a():
    m = Mix().add(riser(1.2, 200, 8000, tonal=True), 0, 0.6)
    m.add(taiko(58, 1.8, 1.1), 1.2, 1.0).add(sub_drop(100, 37, 1.6), 1.2, 0.7).add(crash(2.0), 1.2, 0.25)
    m.add(strings([N['D3'], N['A3'], N['D4'], N['F#4']], 2.0, 0.01, 1.2, 0.8), 1.2, 0.6)
    for i, f in enumerate(('D5', 'A5', 'D6', 'F#6')):
        m.add(bell(N[f], 1.2, 0.7), 1.2 + i * 0.12, 0.3)
    return reverb(m.x, 2.2, 0.3)


def intro_b():
    m = Mix()
    step = 0.125  # a driving synth ostinato with a snare build, then the hit
    notes = ['D4', 'D4', 'A4', 'D4', 'D5', 'D4', 'A4', 'D4'] * 2
    for i, f in enumerate(notes):
        q = i / len(notes)
        m.add(pluck(N[f], 0.3, 0.3 + 0.6 * q), i * step, 0.35 + 0.3 * q)
    for i in range(8):
        m.add(snare(0.2, 0.05), 1.0 + i * 0.125, 0.2 + 0.1 * i)
    m.add(taiko(58, 1.8, 1.1), 2.0, 1.0).add(brass([N['D3'], N['A3'], N['D4'], N['F#4']], 1.6, 0.01, 0.5), 2.0, 0.8)
    m.add(sub_drop(100, 37), 2.0, 0.6).add(crash(2.0), 2.0, 0.25)
    return reverb(m.x, 2.0, 0.25)


def intro_c():
    m = Mix().add(whoosh(0.8, 200, 6000, 0.85), 0, 0.6)
    m.add(brass([N['D3'], N['A3'], N['D4'], N['F#4'], N['A4']], 1.8, 0.01, 0.6), 0.8, 0.9)
    m.add(taiko(58, 1.8, 1.1), 0.8, 0.9).add(sub_drop(100, 37), 0.8, 0.6)
    for i, f in enumerate(('D5', 'E5', 'F#5', 'A5', 'B5', 'D6')):
        m.add(bell(N[f], 1.2, 0.6), 0.9 + i * 0.06, 0.3)
    m.add(pad([N['D4'], N['F#4'], N['A4']], 2.4, 0.2, 1.4), 0.85, 0.3)
    return reverb(m.x, 2.4, 0.3)


def question_a():
    m = Mix().add(taiko(80, 0.8, 0.45), 0, 0.5).add(bell(N['D5'], 1.0, 0.6), 0, 0.4).add(bell(N['A5'], 1.0, 0.6), 0.1, 0.35)
    return reverb(m.x, 1.4, 0.25)


def question_b():
    m = Mix().add(sub_drop(110, 50, 0.5, 0.05), 0, 0.4).add(pluck(N['D5'], 0.8, 0.6), 0, 0.45).add(pluck(N['A5'], 0.8, 0.6), 0, 0.35)
    m.add(burst(0.15, 0.03, 5000), 0, 0.15)
    return reverb(m.x, 1.5, 0.25)


def timeup_a():
    m = Mix().add(taiko(65, 0.7, 0.35), 0, 0.8).add(strings([N['D3'], N['A3']], 0.6, 0.005, 0.4, 0.6), 0, 0.5).add(burst(0.1, 0.015), 0, 0.3)
    return reverb(m.x, 1.0, 0.2)


def timeup_b():
    m = Mix().add(woodblock(900, 0.2), 0, 0.8).add(woodblock(700, 0.2), 0.09, 0.8).add(sub_drop(90, 45, 0.5, 0.05), 0.09, 0.6)
    return reverb(m.x, 0.9, 0.18)


def allin_a():
    m = Mix()
    for i, f in enumerate(('D5', 'E5', 'F#5', 'A5')):
        m.add(bell(N[f], 0.9, 0.5), i * 0.04, 0.45)
    return reverb(m.x, 1.0, 0.22)


def allin_b():
    m = Mix().add(pluck(N['A4'], 0.7, 0.6), 0, 0.5).add(pluck(N['D5'], 0.7, 0.6), 0, 0.5).add(bell(N['D6'], 0.9, 0.4), 0.02, 0.25)
    return reverb(m.x, 1.0, 0.2)


def overtake_a():
    m = Mix()
    for i, f in enumerate(('D4', 'E4', 'F#4', 'A4', 'D5')):
        m.add(pluck(N[f], 0.5, 0.7), i * 0.035, 0.45 + i * 0.08)
    return reverb(m.x, 0.9, 0.2)


def overtake_b():
    m = Mix().add(whoosh(0.35, 500, 7000, 0.85), 0, 0.5).add(bell(N['D6'], 1.0, 0.7), 0.3, 0.5).add(bell(N['A5'], 1.0, 0.5), 0.3, 0.3)
    return reverb(m.x, 1.0, 0.22)


def whoosh_a():
    return reverb(whoosh(0.55, 250, 4500, 0.55), 0.8, 0.15)


def join_a():
    return reverb(bell(N['A5'], 0.8, 0.4), 0.8, 0.2)


def join_b():
    return reverb(pluck(N['A5'], 0.35, 0.5), 0.7, 0.15)


def lockin_a():
    return Mix().add(woodblock(1500, 0.08), 0, 0.8).add(glide_sine(140, 70, 0.12, 0.02) * env(0.12, 0.001, 0.03), 0, 0.5).x


def lockin_b():
    return digital_tick(2200, 0.06)


def roundwin_a():
    m = Mix().add(taiko(60, 1.6, 1.0), 0, 1.0).add(sub_drop(100, 40, 1.2), 0, 0.5)
    m.add(strings([N['D3'], N['A3'], N['D4'], N['F#4']], 2.2, 0.05, 1.2, 0.7), 0.02, 0.6)
    for i, f in enumerate(('D5', 'F#5', 'A5', 'D6')):
        m.add(bell(N[f], 1.0, 0.7), 0.05 + i * 0.1, 0.35)
    return reverb(m.x, 2.0, 0.28)


def roundwin_b():
    m = Mix()
    for at, chord, dur in ((0.0, ['D3', 'A3', 'D4', 'F#4'], 0.3), (0.22, ['A2', 'E4', 'A3', 'E4'], 0.3), (0.44, ['D3', 'A3', 'D4', 'F#4', 'A4'], 1.6)):
        m.add(brass([N[n] for n in chord], dur, 0.008, 0.15 if dur < 1 else 0.7), at, 0.9)
    m.add(taiko(60, 1.4), 0.44, 0.8)
    return reverb(m.x, 2.0, 0.28)


CUES = {
    # name: (label, where, purpose, target LUFS, variants)
    'intro': ('Game begins', 'Big screen', 'Signature opening sting, plays with the first question.', -12, [intro_a, intro_b, intro_c]),
    'question': ('Question appears', 'Big screen', 'A light lift as each question lands.', -16, [question_a, question_b]),
    'tick': ('Last 5 seconds: tick', 'Big screen (phones when remote)', 'One per second at 5, 4, 3, 2.', -20, [tick_a, tick_b, tick_c]),
    'tickfinal': ('Last 5 seconds: final tick', 'Big screen (phones when remote)', 'The tick at 1. Pick the same letter as the tick.', -15, [tickfinal_a, tickfinal_b, tickfinal_c]),
    'lockin': ('You tap an answer', 'Phone', 'Lock-in click. Quiet and quick.', -20, [lockin_a, lockin_b]),
    'timeup': ("Time's up", 'Big screen', 'Answers close.', -15, [timeup_a, timeup_b]),
    'allin': ('Everyone answered', 'Big screen', 'All in early, instead of the cut-off.', -16, [allin_a, allin_b]),
    'reveal': ('Reveal', 'Big screen', 'The dramatic hit as the right answer turns over.', -11, [reveal_a, reveal_b, reveal_c]),
    'correct': ('You got it right', 'Phone', 'Your personal reward. Warm, not arcade.', -14, [correct_a, correct_b, correct_c]),
    'wrong': ('Wrong or no answer', 'Phone', 'Soft and dark, never a buzzer.', -17, [wrong_a, wrong_b, wrong_c]),
    'overtake': ('You move up / overtake', 'Both', 'One accent per reveal.', -16, [overtake_a, overtake_b]),
    'whoosh': ('Standings appear', 'Big screen', 'Transition into the leaderboard.', -19, [whoosh_a]),
    'join': ('Player joins', 'Big screen (lobby)', 'Pitch is varied in code so a crowd of joins sounds alive.', -21, [join_a, join_b]),
    'roundwin': ('Round winner', 'Big screen', 'Mini victory sting.', -12, [roundwin_a, roundwin_b]),
    'drumroll': ('Final: build-up', 'Big screen', f'Plays under the face-down cards, exactly {DRUMROLL_S}s to the champion.', -14, [drumroll_a, drumroll_b, drumroll_c]),
    'flip': ('Final: a card turns', 'Big screen', 'Third and second place turning over.', -13, [flip_a, flip_b, flip_c]),
    'champion': ('Final: champion', 'Big screen', 'The biggest moment of the night.', -10, [champion_a, champion_b, champion_c]),
}


# ---------------------------------------------------------------- mastering and measurement

_K1 = np.array([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1.0, -1.69065929318241, 0.73248077421585],
                [1.0, -2.0, 1.0, 1.0, -1.99004745483398, 0.99007225036621]])


def loudness_max(x) -> float:
    """Highest momentary loudness (ITU BS.1770 K-weighting, 400 ms windows), in LUFS."""
    y = signal.sosfilt(_K1, x)
    w = int(0.4 * SR)
    if len(y) < w:
        y = np.pad(y, (0, w - len(y)))
    ms = uniform_filter1d(y ** 2, w, mode='constant')[w // 2: len(y) - w // 2 + 1: int(0.05 * SR)]
    return float(-0.691 + 10 * np.log10(np.max(ms) + 1e-12))


def limit(x, ceiling_db=-1.0):
    thr = 10 ** (ceiling_db / 20)
    need = np.minimum(1.0, thr / (np.abs(x) + 1e-12))
    g = minimum_filter1d(need, int(0.004 * SR))
    g = np.minimum(uniform_filter1d(g, int(0.002 * SR)), need)
    return x * g


def master(x, target_lufs):
    x = hp(x, 28)  # clear rumble below what any speaker plays
    # trim the tail once it is 60 dB below the peak, with a short fade
    peak = np.max(np.abs(x)) or 1.0
    above = np.nonzero(np.abs(x) > peak * 10 ** (-60 / 20))[0]
    end = min(len(x), (above[-1] if len(above) else len(x)) + int(0.02 * SR))
    x = x[:end].copy()
    fade = int(0.015 * SR)
    x[-fade:] *= np.linspace(1, 0, fade)
    if len(x) < 0.45 * SR:
        # a loudness meter needs 400 ms; very short sounds are set by peak instead (target + 14 dB),
        # so their attack isn't flattened by the limiter
        return x * 10 ** (min(-1.0, target_lufs + 14) / 20) / (np.max(np.abs(x)) or 1)
    # Normalise to the target, but never squash the attack by more than 3 dB: a punchy hit beats a
    # loud flat one, and the venue's volume knob does the rest.
    x *= 10 ** ((target_lufs - loudness_max(x)) / 20)
    over = 20 * np.log10(np.max(np.abs(x)) + 1e-12) - (-1.0)
    if over > 3.0:
        x *= 10 ** (-(over - 3.0) / 20)
    return limit(x, -1.0)


def picture(x, path: Path, w=520, h=120):
    """Waveform (top) and spectrogram (bottom), so the shape of each sound can be checked by eye."""
    from PIL import Image, ImageDraw
    img = Image.new('RGB', (w, h), (11, 11, 13))
    d = ImageDraw.Draw(img)
    half = h // 2
    cols = np.array_split(x, w)
    peak = np.max(np.abs(x)) or 1
    for i, c in enumerate(cols):
        if len(c):
            a = int(np.max(np.abs(c)) / peak * (half / 2 - 2))
            d.line([(i, half // 2 - a), (i, half // 2 + a)], fill=(32, 203, 107))
    f, _, S = signal.spectrogram(x, SR, nperseg=1024, noverlap=768)
    S = 10 * np.log10(S + 1e-12)
    S = np.clip((S - (S.max() - 70)) / 70, 0, 1)
    bands = np.geomspace(40, 16000, half)
    idx = np.clip(np.searchsorted(f, bands), 0, len(f) - 1)
    spec = S[idx][::-1]
    spec = np.array(Image.fromarray((spec * 255).astype(np.uint8)).resize((w, half)))
    rgb = np.stack([spec, (spec * 0.83).astype(np.uint8), np.zeros_like(spec)], -1)
    img.paste(Image.fromarray(rgb), (0, half))
    img.save(path)


def export(x, out: Path, name: str):
    wav = out / f'{name}.wav'
    mp3 = out / f'{name}.mp3'
    wavfile.write(wav, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '80k', str(mp3)], check=True)
    wav.unlink()
    picture(x, out / f'{name}.png')
    return mp3


def build(out: Path, only: set[str] | None):
    global RNG
    out.mkdir(parents=True, exist_ok=True)
    old = out / 'manifest.json'
    # keep earlier results when rebuilding only some cues, in the order the cues are defined
    manifest = json.loads(old.read_text()) if only and old.exists() else {}
    for cue, (label, where, purpose, target, variants) in CUES.items():
        if only and cue not in only:
            continue
        manifest[cue] = {'label': label, 'where': where, 'purpose': purpose, 'variants': []}
        for fn in variants:
            letter = fn.__name__.rsplit('_', 1)[1]
            name = f'{cue}_{letter}'
            RNG = np.random.default_rng(zlib.crc32(name.encode()))
            x = master(fn(), target)
            mp3 = export(x, out, name)
            info = {
                'name': name, 'file': mp3.name, 'picture': f'{name}.png',
                'seconds': round(len(x) / SR, 2), 'kb': round(mp3.stat().st_size / 1024, 1),
                'lufs': round(loudness_max(x), 1), 'peak_db': round(20 * np.log10(np.max(np.abs(x)) + 1e-12), 1),
            }
            manifest[cue]['variants'].append(info)
            print(f"{name:14s} {info['seconds']:5.2f}s {info['kb']:6.1f}KB {info['lufs']:6.1f} LUFS peak {info['peak_db']:5.1f} dB")
    manifest = {k: manifest[k] for k in CUES if k in manifest}
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=1))
    return manifest


def page(out: Path, manifest: dict):
    esc = lambda s: str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')  # noqa: E731
    sections = []
    for cue, c in manifest.items():
        rows = ''.join(
            f'''<div class="row"><button data-src="{v['file']}">Play {v['name'][-1].upper()}</button>
<img src="{v['picture']}" alt="">
<label><input type="radio" name="{cue}" value="{v['name'][-1]}">Pick {v['name'][-1].upper()}</label>
<div class="meta">{v['seconds']}s · {v['kb']} KB · {v['lufs']} LUFS</div></div>''' for v in c['variants'])
        sections.append(f'<section><h2>{esc(c["label"])}</h2><p class="where">{esc(c["where"])}. {esc(c["purpose"])}</p>{rows}</section>')
    cues = json.dumps(list(manifest))
    html = f'''<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>WatuFun sounds</title>
<style>
:root{{--ground:#0b0b0d;--plate:#151619;--text:#f5f5f6;--muted:#a4a8b0;--signal:#ffd400;--brand:#20cb6b}}
body{{margin:0;background:var(--ground);color:var(--text);font:16px/1.45 system-ui,sans-serif;padding:24px 16px 90px}}
main{{max-width:900px;margin:auto}}h1{{margin:0 0 4px}}h1 span{{color:var(--brand)}}.lead{{color:var(--muted);margin:0 0 24px}}
section{{background:var(--plate);border-radius:10px;padding:16px;margin:0 0 14px}}h2{{font-size:1.15rem;margin:0}}
.where{{color:var(--muted);font-size:.9rem;margin:2px 0 10px}}
.row{{display:grid;grid-template-columns:auto 1fr auto;gap:6px 12px;align-items:center;padding:8px 0;border-top:1px solid #ffffff1a}}
.row img{{width:100%;max-width:520px;height:auto;border-radius:4px;display:block}}.meta{{grid-column:2;color:var(--muted);font-size:.8rem}}
button{{min-width:72px;min-height:44px;border-radius:8px;border:0;background:var(--signal);color:#0b0b0d;font-weight:700;cursor:pointer}}
label{{display:flex;gap:6px;align-items:center;min-height:44px;cursor:pointer;white-space:nowrap}}input{{width:20px;height:20px}}
#seq{{background:none;border:1px solid var(--signal);color:var(--signal);margin:0 0 16px}}
#out{{position:fixed;left:0;right:0;bottom:0;background:#000d;padding:12px 16px;font:13px monospace;overflow-wrap:anywhere}}
@media (max-width:560px){{.row{{grid-template-columns:auto 1fr}}.row label{{grid-column:1/3}}}}
</style><main><h1>Watu<span>Fun</span> sounds</h1>
<p class="lead">Every sound here was designed in code: cinematic drums, bass, brass and strings with bells and synth plucks, all in D. Play each one, pick your favourite, then copy the line at the bottom to Claude. Listen on the speakers you'll use at events if you can.</p>
{''.join(sections)}</main><div id="out">Picks: none yet</div>
<script>
const a=new Audio();document.querySelectorAll('button[data-src]').forEach(b=>b.onclick=()=>{{a.pause();a.src=b.dataset.src;a.currentTime=0;a.play()}});
const cues={cues};
document.addEventListener('change',()=>{{document.getElementById('out').textContent='Picks: '+cues.map(c=>{{const r=document.querySelector('input[name='+c+']:checked');return c+'='+(r?r.value:'-')}}).join(' ')}});
</script>'''
    (out / 'index.html').write_text(html, encoding='utf8')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[1])
    ap.add_argument('out', type=Path)
    ap.add_argument('--only', help='comma-separated cue names')
    ap.add_argument('--page', action='store_true', help='also write a listening page')
    a = ap.parse_args()
    m = build(a.out, set(a.only.split(',')) if a.only else None)
    if a.page:
        page(a.out, m)
    sys.exit(0)
