# Git Rewind opener sound track: a synthesised music bed (F major, 120 BPM) and sound effects on the film's cues.
# usage: python3 sound.py cues.json out.wav
import json, sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR = 48000; TOTAL = 30.0; BPM = 120; BEAT = 60 / BPM
N = int(SR * (TOTAL + 1.0))
rng = np.random.default_rng(11)
music = np.zeros((N, 2)); sfx = np.zeros((N, 2))

def hz(m): return 440 * 2 ** ((m - 69) / 12)
def tt(d): return np.arange(int(SR * d)) / SR
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x)
def env(n, a, r, c=4):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-c * np.maximum(0, t - a) / max(r, 1e-4))
def put(buf, x, at, g=1.0, pan=0.0):
    i = int(at * SR)
    if i >= N or i < 0: return
    x = x[: N - i] * g
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    buf[i:i + len(x), 0] += x * l * 1.414; buf[i:i + len(x), 1] += x * r * 1.414
def saw(f, d, det=0): ph = (f * (1 + det) * tt(d)) % 1; return 2 * ph - 1
def noise(d): return rng.standard_normal(int(SR * d))
def gain_at(t, pts):  # piecewise-linear automation
    xs, ys = zip(*pts); return np.interp(t, xs, ys)

# ---------- music ----------
# Fmaj9, Am7, Dm9, Bbmaj9 — one chord per bar (2 s)
CH = [[53, 57, 60, 64, 67], [57, 60, 64, 67, 72], [50, 53, 57, 60, 64], [46, 50, 53, 57, 60]]
bars = int(np.ceil(TOTAL / (4 * BEAT)))
for b in range(bars):
    at, ch = b * 4 * BEAT, CH[b % 4]
    d = 4 * BEAT + 0.8
    pad = sum(saw(hz(m), d, dt) for m in ch for dt in (-0.005, 0.005)) / (2 * len(ch))
    cut = 700 if at < 8 else (1800 if at < 24 else 900)
    pad = lp(pad, cut) * env(len(pad), 0.6, 2.2, 1.0)
    pg = 0.17 if at < 26 else 0.13
    put(music, pad, at, pg, -0.25); put(music, pad, at + 0.015, pg, 0.25)
    # plucked arp, 8ths before the drop, 16ths after
    if 1.0 <= at < 26:
        notes = [m + 12 for m in ch]
        step = BEAT / 2 if at < 8 else BEAT / 4
        for k in range(int(4 * BEAT / step)):
            st = at + k * step
            if st < 1.2: continue
            m = notes[[0, 2, 4, 1, 3, 2, 4, 3][k % 8] % len(notes)]
            n = tt(0.32); f = hz(m)
            x = (np.sin(2 * np.pi * f * n) + .35 * np.sin(4 * np.pi * f * n + .3)) * env(len(n), .003, .18, 4)
            put(music, x, st, 0.06 if at < 8 else 0.07, 0.35 if k % 2 else -0.35)
    # bass + drums from the drop, out during the fold
    if 8.0 <= at < 25.0:
        for k in range(8):
            bt = at + k * BEAT / 2
            n = tt(BEAT / 2 * .9); f = hz(ch[0] - 24 if ch[0] > 48 else ch[0] - 12)
            x = np.sin(2 * np.pi * f * n) + .25 * np.sin(4 * np.pi * f * n)
            put(music, lp(x, 300) * env(len(n), .004, .2, 3), bt, .26 if k % 2 else .2)
        for k in range(4):  # kick on beats
            bt = at + k * BEAT; n = tt(.35)
            f = 50 + 110 * np.exp(-n * 30)
            x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(n), .001, .25, 5)
            put(music, x, bt, .55)
        for k in (1, 3):  # clap
            x = bp(noise(.2), 900, 3500) * env(int(SR * .2), .002, .1, 5)
            put(music, x, at + k * BEAT, .22, .05)
        for k in range(8):  # hats
            x = hp(noise(.06), 7000) * env(int(SR * .06), .001, .03, 5)
            put(music, x, at + k * BEAT / 2 + BEAT / 4, .07 if k % 2 else .05, .3)
    elif 4.0 <= at < 8.0:
        for k in range(8):
            x = hp(noise(.05), 7500) * env(int(SR * .05), .001, .025, 5)
            put(music, x, at + k * BEAT / 2 + BEAT / 4, .04, .3)

# ---------- effects ----------
def click():
    x = hp(noise(.03), 2000) * env(int(SR * .03), .0005, .01, 6)
    n = tt(.08); x2 = np.sin(2 * np.pi * 1800 * n) * env(len(n), .0005, .02, 6)
    return np.concatenate([x, np.zeros(len(x2) - len(x))]) * .6 + x2 * .5
def whoosh(d=.6, lo=300, hi=3000, rev=False):
    n = int(SR * d); x = noise(d); out = np.zeros(n); seg = 1024
    for i in range(0, n, seg):
        p = i / n; f = lo + (hi - lo) * (p if not rev else 1 - p)
        out[i:i + seg] = bp(x[i:i + seg], max(80, f * .6), min(SR / 2 - 100, f * 1.4), 1)
    e = np.sin(np.pi * np.linspace(0, 1, n)) ** 1.5
    if rev: e = np.linspace(0, 1, n) ** 2.5
    return out * e
def tape(d, f0, f1):  # rewind warble: fast falling chirps over hiss, pitch from f0 to f1
    n = int(SR * d); t = np.arange(n) / SR
    base = f0 + (f1 - f0) * (t / d) ** 1.6
    chirp_rate = 9 + 10 * (t / d)
    ph = np.cumsum(chirp_rate) / SR
    wob = base * (1.6 - .9 * (ph % 1))
    x = np.sin(2 * np.pi * np.cumsum(wob) / SR) * .35 + bp(noise(d), 1500, 6000) * .25
    return x * np.minimum(1, t / .15) * np.minimum(1, (d - t) / .1)
def impact(d=1.4, sub=40):
    n = tt(d); f = sub + 80 * np.exp(-n * 18)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(n), .001, .7, 3)
    return x + lp(noise(d), 1200) * env(len(n), .001, .15, 5) * .5
def ping(f=1760, d=.9):
    n = tt(d); return (np.sin(2 * np.pi * f * n) + .4 * np.sin(2 * np.pi * f * 2.01 * n)) * env(len(n), .002, .5, 4)
def riser(d):
    n = int(SR * d); t = np.arange(n) / SR
    f = 200 * 2 ** (3 * t / d)
    return (bp(noise(d), 500, 8000) * .4 + .2 * saw(1, d) * 0 + .25 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * (t / d) ** 2
def shimmer(d=1.4):
    x = np.zeros(int(SR * d))
    for i, m in enumerate([84, 88, 91, 96, 100]):
        p = ping(hz(m), d - i * .08); x[int(i * .08 * SR):int(i * .08 * SR) + len(p)] += p * .5
    return x
def word():
    n = tt(.25); f = 900 - 500 * n / .25
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * .3 + whoosh(.25, 2500, 600)) * env(len(n), .002, .15, 3)

cues = json.load(open(sys.argv[1]))
for c in cues:
    k, at = c[0], c[1]; end = c[2] if len(c) > 2 else None
    if k == 'press': put(sfx, click(), at, .8)
    elif k == 'rewind': put(sfx, tape(end - at, 700, 1100), at, .22, -.1)
    elif k == 'ff': put(sfx, tape(end - at, 1100, 2600), at, .26); put(sfx, whoosh(end - at, 300, 5000), at, .35)
    elif k == 'word': put(sfx, word(), at - .02, .5, .3)
    elif k == 'drop': put(sfx, impact(1.6, 38), at - .1, .75)
    elif k == 'count':
        tk = at
        while tk < end:  # ticks slowing down like the count
            p = (tk - at) / (end - at); put(sfx, click() * .5, tk, .35 * (1 - .5 * p), .2)
            tk += .04 + .16 * p ** 2
        put(sfx, ping(1320, .7), end, .25)
    elif k == 'whoosh': put(sfx, whoosh(.6, 400, 3500), at - .1, .4, -.2)
    elif k == 'bars':
        for i in range(24):
            put(sfx, ping(hz(72 + [0, 2, 4, 7, 9][i % 5] + 12 * (i // 12)), .25), at + i * (end - at) / 24, .07, -.5 + i / 24)
    elif k == 'ping': put(sfx, ping(2093, 1.0), at, .2, .4)
    elif k == 'riser': put(sfx, riser(end - at), at, .45)
    elif k == 'dive': put(sfx, impact(1.8, 34), at - .03, .85); put(sfx, whoosh(.7, 4000, 300), at - .05, .35)
    elif k == 'card': put(sfx, whoosh(.5, 600, 4500), at - .05, .4, .4)
    elif k == 'shimmer': put(sfx, shimmer(), at, .25, .3)
    elif k == 'shrink': put(sfx, whoosh(1.0, 300, 4000, rev=True), at, .45)
    elif k == 'fold': put(sfx, tape(end - at, 2000, 500), at, .2); put(sfx, riser(end - at), at, .3)
    elif k == 'logo':
        put(sfx, impact(2.2, 44), at - .02, .8)
        ch = [53, 60, 64, 67, 72, 76]
        x = sum(saw(hz(m), 3.4, dt) for m in ch for dt in (-.004, .004)) / 12
        put(music, lp(x, 2400) * env(len(x), .02, 2.6, 1.6), at, .3)
        put(sfx, shimmer(1.8), at + .05, .2)
    elif k == 'tick': put(sfx, ping(2637, .5), at, .12)

# room
ir = noise(1.6) * np.exp(-np.linspace(0, 6, int(SR * 1.6))); ir = lp(ir, 5000); ir /= np.sqrt(np.sum(ir ** 2))
wet = np.stack([fftconvolve(sfx[:, i] + music[:, i] * .5, ir)[:N] for i in range(2)], 1)
mix = music + sfx + wet * .18
t = np.arange(N) / SR
mix *= gain_at(t, [(0, 0), (.15, 1), (29.3, 1), (30.0, 0), (31, 0)])[:, None]
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
mix = mix[: int(SR * TOTAL)]
mix /= np.max(np.abs(mix)) + 1e-9
wavfile.write(sys.argv[2], SR, (mix * .89 * 32767).astype(np.int16))
print('wrote', sys.argv[2])
