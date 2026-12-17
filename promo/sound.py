# The intro's sound track: a generated music bed plus sound effects placed on the film's timeline.
# Every sound is synthesised here, unless promo/audio/ holds a generated file of the same name (see eleven.py):
# music.mp3 replaces the music bed, and logo/word/whoosh/... replace those effects.
# usage: python3 promo/sound.py <cues.json from render.cjs> <out.wav>
import json, os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR = 48000
TOTAL = 23.0
BPM = 120
BEAT = 60 / BPM
N = int(SR * (TOTAL + 0.5))
rng = np.random.default_rng(7)
music = np.zeros((N, 2))
sfx = np.zeros((N, 2))

AUDIO = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'audio')
def load(name, stereo=False):
    f = os.path.join(AUDIO, name + '.mp3')
    if not os.path.exists(f): return None
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '2' if stereo else '1', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(float)
    return x.reshape(-1, 2) if stereo else x
_cache = {}
def S(name, synth):
    # a generated file when there is one (normalised to the synth's peak), otherwise the synth
    if name not in _cache: _cache[name] = load(name)
    x = _cache[name]
    if x is None: return synth
    return x / (np.max(np.abs(x)) + 1e-9) * (np.max(np.abs(synth)) + 1e-9)

def hz(m): return 440 * 2 ** ((m - 69) / 12)
def tt(d): return np.arange(int(SR * d)) / SR
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x)
def env(n, a, r, curve=4):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-curve * np.maximum(0, t - a) / max(r, 1e-4))
    return e
def put(buf, x, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= N: return
    x = x[: N - i] * gain
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    buf[i:i + len(x), 0] += x * l * 1.414
    buf[i:i + len(x), 1] += x * r * 1.414
def saw(f, d, detune=0):
    t = tt(d); ph = (f * (1 + detune) * t) % 1
    return 2 * ph - 1

# ---------- music ----------
# D minor, one chord per bar (2 s): Dm9, Bbmaj7, Fmaj7, C6
CHORDS = [[50, 53, 57, 60, 64], [46, 50, 53, 57, 62], [41, 45, 48, 52, 57], [48, 52, 55, 57, 62]]
bars = int(np.ceil(TOTAL / (4 * BEAT)))
for b in range(bars):
    at, ch = b * 4 * BEAT, CHORDS[b % 4]
    d = 4 * BEAT + 0.6
    # pad: detuned saws, low-passed, slow swell
    pad = sum(saw(hz(m), d, dt) for m in ch for dt in (-0.004, 0.004)) / (2 * len(ch))
    cut = 900 if at < 6 else 1600
    pad = lp(pad, cut) * env(len(pad), 0.5, 2.0, 1.2)
    put(music, pad, at, 0.20, -0.2); put(music, pad, at + 0.012, 0.20, 0.2)
    # bass from the drop: root on every beat, off-beat pump
    if 6.0 <= at < 22.0:
        for k in range(8):
            bt = at + k * BEAT / 2
            n = tt(BEAT / 2 * 0.9); f = hz(ch[0] - 12)
            x = np.sin(2 * np.pi * f * n) + 0.3 * np.sin(4 * np.pi * f * n)
            put(music, lp(x, 400) * env(len(n), 0.005, 0.18, 3), bt, 0.22 if k % 2 else 0.30)
    # arp: plucked 16ths from the headline on
    if at >= 2.0 and at < 22.0:
        notes = [m + 12 for m in ch] + [ch[2] + 24]
        for k in range(16):
            st = at + k * BEAT / 4
            if st < 2.7: continue
            m = notes[[0, 2, 1, 3, 4, 2, 5, 3][k % 8] % len(notes)]
            n = tt(0.22)
            x = (2 * np.abs(2 * ((hz(m) * n) % 1) - 1) - 1)        # triangle
            x = lp(x, 3500) * env(len(n), 0.002, 0.08, 4)
            put(music, x, st, 0.06, -0.5 if k % 2 else 0.5)

# drums on the grid from 6.0 to 22.0, with a breath from 17.0 to 18.2
def kick():
    n = tt(0.35); f = 45 + 110 * np.exp(-n * 28)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(n), 0.002, 0.25, 5)
def clap():
    n = tt(0.25); x = bp(rng.standard_normal(len(n)), 900, 3500)
    e = env(len(n), 0.001, 0.12, 6); e[: int(0.02 * SR)] *= (1 + 0.5 * np.sin(np.arange(int(0.02 * SR)) / SR * 2 * np.pi * 150))
    return x * e
def hat(open_=False):
    n = tt(0.18 if open_ else 0.05); return hp(rng.standard_normal(len(n)), 7000) * env(len(n), 0.001, 0.12 if open_ else 0.025, 5)
beat = 0
t = 6.0
while t < 22.0 - 1e-6:
    k = int(round((t - 6.0) / BEAT))
    rest = 17.0 <= t < 18.2
    if not rest:
        put(music, kick(), t, 0.55)
        if k % 2 == 1: put(music, clap(), t, 0.22, 0.1)
        put(music, hat(k % 4 == 3), t + BEAT / 2, 0.10, 0.35)
        put(music, hat(), t + BEAT / 4, 0.04, -0.35); put(music, hat(), t + 3 * BEAT / 4, 0.04, -0.35)
    t += BEAT

# side-chain-ish pump on the pad bed and a gentle fade in / out
gain = np.ones(N)
t = 6.0
while t < 22.0:
    if not (17.0 <= t < 18.2):
        i = int(t * SR); n = min(int(BEAT * SR), N - i)
        gain[i:i + n] *= 1 - 0.35 * np.exp(-np.arange(n) / SR * 12)
    t += BEAT
time = np.arange(N) / SR
gain *= np.clip(time / 0.4, 0, 1) * np.clip((TOTAL - time) / 1.2, 0, 1) ** 1.5
ext = load('music', stereo=True)
if ext is not None:      # generated music: replaces the synth bed, keeps the fades
    music = np.zeros((N, 2)); n = min(N, len(ext)); music[:n] = ext[:n] / (np.max(np.abs(ext)) + 1e-9) * 0.5
    gain = np.clip(time / 0.4, 0, 1) * np.clip((TOTAL - time) / 1.2, 0, 1) ** 1.5
music *= gain[:, None]

# ---------- sound effects ----------
def whoosh(d=0.6, lo=300, hi=4000, rise=True):
    n = tt(d); x = rng.standard_normal(len(n)); out = np.zeros_like(x)
    steps = 24
    for s in range(steps):
        a, b = s * len(n) // steps, (s + 1) * len(n) // steps
        p = s / (steps - 1); p = p if rise else 1 - p
        fc = lo * (hi / lo) ** p
        out[a:b] = bp(x, fc * 0.7, min(fc * 1.4, 20000))[a:b]
    e = np.sin(np.pi * np.clip(n / d, 0, 1)) ** 2
    return out * e
def tick(f=2600):
    n = tt(0.03); return np.sin(2 * np.pi * f * n) * env(len(n), 0.0005, 0.012, 5)
def bell(m, d=1.6):
    n = tt(d); f = hz(m)
    x = sum(a * np.sin(2 * np.pi * f * r * n) * np.exp(-n * dec) for r, a, dec in ((1, 1, 2.5), (2.01, 0.5, 4), (3.0, 0.25, 6), (4.2, 0.15, 9)))
    return x * env(len(n), 0.002, d, 0.1)
def thump():
    n = tt(0.18); f = 70 + 90 * np.exp(-n * 40)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(n), 0.002, 0.1, 5) + 0.25 * hp(rng.standard_normal(len(n)), 3000) * env(len(n), 0.0005, 0.006, 5)
def keyclick():
    n = tt(0.05); f = rng.uniform(2200, 3400)
    return 0.6 * hp(rng.standard_normal(len(n)), f) * env(len(n), 0.0003, 0.008, 5) + 0.5 * np.sin(2 * np.pi * rng.uniform(140, 190) * n) * env(len(n), 0.001, 0.02, 5)
def button():
    n = tt(0.25)
    return (0.7 * hp(rng.standard_normal(len(n)), 2500) * env(len(n), 0.0003, 0.006, 5)
            + np.sin(2 * np.pi * (500 + 400 * np.exp(-n * 30)) * n) * env(len(n), 0.002, 0.08, 5))
def impact():
    n = tt(1.2); f = 40 + 120 * np.exp(-n * 18)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(n), 0.002, 0.6, 4) + 0.3 * lp(rng.standard_normal(len(n)), 2000) * env(len(n), 0.001, 0.25, 5)

# logo: shimmer as the mark slides in, a soft whoosh as the wordmark opens
if load('logo') is not None: put(sfx, S('logo', bell(86, 1.8)), 0.2, 0.3)
else:
    for i, m in enumerate([74, 81, 86, 88]): put(sfx, bell(m, 1.8), 0.2 + i * 0.07, 0.10, -0.4 + i * 0.27)
put(sfx, S('whoosh', whoosh(0.8, 400, 6000)), 0.35, 0.18)
# into the headline
put(sfx, S('whoosh_down', whoosh(0.6, 2500, 300, rise=False)), 2.55, 0.2)
for k, at in enumerate([2.85, 3.0, 3.45, 3.57, 3.69, 4.35, 4.5, 4.65]): put(sfx, S('word', thump()), at + 0.04, 0.45, (k % 3 - 1) * 0.2)
# into the count
put(sfx, S('whoosh', whoosh(0.7, 300, 5000)), 5.45, 0.22)
put(sfx, S('impact', impact()), 6.0, 0.45)
# count-up ticks: one per change of 12, rising in pitch, then a ding
last = 0
for i in range(int(6.15 * SR), int(7.6 * SR), int(SR / 240)):
    t = i / SR; p = min(1, (t - 6.15) / 1.45); v = round(970 * (1 - 2 ** (-10 * p)))
    if v - last >= 12: put(sfx, S('tick', tick(1800 + 1400 * v / 970)), t, 0.16, 0); last = v
put(sfx, S('ding', bell(86, 1.5)), 7.55, 0.2); put(sfx, bell(93, 1.5), 7.6, 0.1)
for i in range(4): put(sfx, tick(1200 + 200 * i), 7.05 + i * 0.1, 0.15, -0.45 + 0.3 * i)
# phones rise
put(sfx, S('whoosh', whoosh(0.9, 200, 3000)), 8.05, 0.28)
# page swipes, panned to the phone that moved (A left, B centre, C right)
cues = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else []
PAN = {'A': -0.55, 'B': 0.0, 'C': 0.55}
for c in cues:
    if c['kind'] == 'swipe' and c['t'] > 8.2:
        put(sfx, S('swipe', whoosh(0.28, 1500, 7000)), c['t'] - 0.04, 0.16, PAN[c['id']])
        put(sfx, tick(900), c['t'] + 0.02, 0.06, PAN[c['id']])
# captions change
for at in (10.9, 13.2): put(sfx, S('button', button()), at - 0.1, 0.12)
# the stage clears for the personality card
put(sfx, S('whoosh_down', whoosh(0.9, 3000, 250, rise=False)), 14.95, 0.25)
for i, m in enumerate([74, 77, 81]): put(sfx, bell(m, 1.4), 15.75 + i * 0.09, 0.08, 0.3)
# into the end card: riser in the drum break, then the hit
put(sfx, S('riser', whoosh(1.3, 200, 9000)), 17.0, 0.3)
put(sfx, S('impact', impact()), 18.25, 0.55)
for i, m in enumerate([62, 69, 74, 78]): put(sfx, bell(m + 12, 2.0), 18.3 + i * 0.05, 0.07, -0.3 + 0.2 * i)
# typing @octocat, then the button press
for k in range(1, 8): put(sfx, S('key', keyclick()), 19.5 + 0.11 * k - 0.005, 0.55, 0.05 * (k % 3 - 1))
put(sfx, S('button', button()), 20.46, 0.5)
put(sfx, bell(81, 1.6), 20.5, 0.12)
# URL lands
put(sfx, S('whoosh', whoosh(0.5, 800, 5000)), 20.05, 0.12)

# ---------- reverb, mix, master ----------
ir_n = int(1.8 * SR); ir_t = np.arange(ir_n) / SR
ir = rng.standard_normal((ir_n, 2)) * np.exp(-ir_t * 3.2)[:, None]
ir[:, 0] = lp(ir[:, 0], 6000); ir[:, 1] = lp(ir[:, 1], 6000)
ir /= np.sqrt((ir ** 2).sum(0))
def verb(x, wet):
    y = np.stack([fftconvolve(x[:, c], ir[:, c])[:N] for c in range(2)], 1)
    return x + wet * y
mix = verb(music, 0.25) + verb(sfx, 0.18)
mix = hp(mix.T, 25).T
peak = np.max(np.abs(mix)); mix = np.tanh(mix / peak * 1.6) / np.tanh(1.6) * 0.89   # soft limit to about -1 dBFS
mix = mix[: int(TOTAL * SR)]
wavfile.write(sys.argv[2] if len(sys.argv) > 2 else 'intro.wav', SR, (mix * 32767).astype(np.int16))
print('wrote', len(mix) / SR, 's')
