"""Soundtrack for the First Call brag video: 120 BPM, A minor, 20.0 s. Music and effects on one beat grid."""
import wave
from pathlib import Path
import numpy as np

SR, DUR, BPM = 44100, 20.0, 120
BEAT = 60 / BPM            # 0.5 s
S16 = BEAT / 4              # 16th note
N = int(SR * DUR)
rng = np.random.default_rng(7)
mix = np.zeros(N)


def midi(m): return 440.0 * 2 ** ((m - 69) / 12)


def add(sig, at, gain=1.0):
    i = int(round(at * SR))
    if i >= N: return
    seg = sig[: N - i]
    mix[i:i + len(seg)] += seg * gain


def env(n, a=0.005, d=0.3):
    t = np.arange(n) / SR
    return np.minimum(t / a, 1) * np.exp(-t / d)


def lowpass(x, cut):
    """One-pole low-pass; cut may be a scalar or an array (Hz)."""
    cut = np.broadcast_to(np.asarray(cut, float), x.shape)
    a = 1 - np.exp(-2 * np.pi * cut / SR)
    y = np.zeros_like(x); acc = 0.0
    for i in range(len(x)):
        acc += a[i] * (x[i] - acc); y[i] = acc
    return y


# --- instruments ---
def kick():
    n = int(0.4 * SR); t = np.arange(n) / SR
    f = 45 + 80 * np.exp(-t / 0.035)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t / 0.18) + 0.15 * np.sin(ph * 2) * np.exp(-t / 0.03)


def hat(open_=False):
    n = int((0.18 if open_ else 0.05) * SR)
    x = np.diff(rng.standard_normal(n + 1))
    return x * env(n, 0.001, 0.06 if open_ else 0.012)


def clap():
    n = int(0.25 * SR)
    x = lowpass(rng.standard_normal(n), 3500) - lowpass(rng.standard_normal(n), 700) * 0.5
    return x * env(n, 0.002, 0.07)


def saw(freq, dur, harm=7):
    t = np.arange(int(dur * SR)) / SR
    return sum(np.sin(2 * np.pi * freq * k * t) / k for k in range(1, harm + 1))


def bass(m, dur):
    x = saw(midi(m), dur, 6)
    return x * env(len(x), 0.004, 0.16) * 0.6


def pluck(m, dur=0.22):
    t = np.arange(int(dur * SR)) / SR
    f = midi(m)
    x = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)
    return x * env(len(t), 0.002, 0.09)


def pad(notes, dur):
    t = np.arange(int(dur * SR)) / SR
    x = sum(np.sin(2 * np.pi * midi(m) * d * t) + 0.25 * np.sin(4 * np.pi * midi(m) * d * t)
            for m in notes for d in (0.997, 1.003))
    a = np.minimum(t / 0.35, 1) * np.minimum((dur - t) / 0.3, 1).clip(0, 1)
    return x * a / (2 * len(notes))


def bell(m, dur=1.6):
    t = np.arange(int(dur * SR)) / SR
    f = midi(m)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.6) + 0.5 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t / 0.3) \
        + 0.25 * np.sin(2 * np.pi * f * 3.02 * t) * np.exp(-t / 0.15)
    return x * np.minimum(t / 0.003, 1)


def pop(m):
    t = np.arange(int(0.12 * SR)) / SR
    return np.sin(2 * np.pi * midi(m) * t * (1 + 0.15 * np.exp(-t / 0.01))) * env(len(t), 0.001, 0.04)


def tick():
    n = int(0.02 * SR)
    return lowpass(np.diff(rng.standard_normal(n + 1)), 6000) * env(n, 0.0005, 0.004)


def whoosh(length=0.45):
    n = int(length * SR); t = np.arange(n) / SR
    cut = 300 + 3500 * (t / length) ** 2
    return lowpass(rng.standard_normal(n), cut) * (t / length) ** 2


def boom(m=33):
    n = int(1.2 * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * midi(m) * t) + 0.4 * np.sin(2 * np.pi * midi(m + 12) * t)) * np.exp(-t / 0.45) * np.minimum(t / 0.004, 1)


# --- arrangement ---
CH = {"Am": [57, 60, 64], "F": [53, 57, 60], "C": [55, 60, 64], "G": [55, 59, 62]}
ROOT = {"Am": 45, "F": 41, "C": 48, "G": 43}
PROG = ["Am", "F", "C", "G", "Am", "F", "C", "G", "F", "Am"]   # one chord per 2 s bar
END = 17.5                                                      # groove ends on the outro cut

for bar, ch in enumerate(PROG):
    t0 = bar * 4 * BEAT
    last = bar == len(PROG) - 1
    add(pad(CH[ch] + [CH[ch][0] + 12], 2.6 if last else 2.15), t0, 0.16 if t0 >= 3 else 0.24)
    for step in range(16):                       # 8ths for bass, 16ths for arp
        t = t0 + step * S16
        if 3.0 <= t < END and step % 2 == 0:
            add(bass(ROOT[ch], BEAT / 2 * 0.95), t, 0.36)
        if 6.0 <= t < END:
            tones = CH[ch] + [CH[ch][0] + 12]
            m = tones[[0, 1, 2, 3, 2, 1, 3, 2][step % 8]] + 12
            bright = 0.08 + (0.05 if t >= 14.0 else 0)
            add(pluck(m), t, bright)

# outro: the last chord rings longer, fading out
add(pad([57, 60, 64, 69], 2.5), END, 0.18)

for b in range(int(DUR / BEAT)):
    t = b * BEAT
    if 3.0 <= t < END:
        add(kick(), t, 0.85)
    if 6.0 <= t < END and b % 2 == 1:
        add(clap(), t, 0.13)
    if t < END:
        add(hat(), t + BEAT / 2, 0.05 if t >= 3 else 0.035)     # offbeat 8ths
        if t < 1.5:
            add(hat(), t, 0.06)                                  # ticking under the counter
        if 6.0 <= t:
            add(hat(True), t + BEAT / 2, 0.02)
add(kick(), END, 0.9)

# --- effects, on the same grid and in A minor ---
for cut in (3.0, 6.0, 10.0, 14.0, 17.5):
    w = whoosh(); add(w, cut - len(w) / SR, 0.07)
r = whoosh(1.4); add(r, 1.5 - len(r) / SR, 0.16)
add(boom(33), 1.5, 0.5)                                          # the question lands
add(bell(81), 3.0, 0.10); add(bell(88), 3.25, 0.06)              # logo
add(bell(81), END, 0.10); add(bell(76), END + 0.25, 0.06)        # outro logo
for k in range(11):                                              # typing in Discover, 16th grid
    add(tick(), 6.375 + k * S16, 0.06)
for t, m in [(7.75, 69), (8.0, 76), (8.125, 79), (8.25, 81), (8.375, 72), (8.5, 76), (8.625, 79),   # discover
             (10.25, 76), (10.75, 72), (10.875, 76), (11.0, 79), (11.25, 81), (11.5, 84), (13.25, 69),  # buyers
             (14.25, 69), (14.5, 72), (14.75, 76), (15.0, 79), (15.25, 81)]:                          # stages
    add(pop(m), t, 0.07)

# --- master: gentle glue, fade the tail ---
mix = np.tanh(mix * 1.3) / np.tanh(1.3)
fade = np.ones(N); tail = int(1.0 * SR); fade[-tail:] = np.linspace(1, 0, tail) ** 1.5
mix *= fade
mix *= 0.89 / np.max(np.abs(mix))
stereo = np.stack([mix, mix], 1)
out = Path(__file__).resolve().parent / "music.wav"
with wave.open(str(out), "wb") as f:
    f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR)
    f.writeframes((stereo * 32767).astype("<i2").tobytes())
print("wrote", out, f"{N / SR:.2f}s")
