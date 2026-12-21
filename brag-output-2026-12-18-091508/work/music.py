"""Soundtrack for the First Call keynote film: 120 BPM, A minor into C, 24.5 s. Music and effects on one beat grid."""
import wave
from pathlib import Path
import numpy as np

SR, DUR, BPM = 44100, 24.5, 120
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


def piano(m, dur=1.8, vel=1.0):
    """Soft felt piano: a few detuned harmonics, quick attack, long decay, darker when softer."""
    t = np.arange(int(dur * SR)) / SR
    f = midi(m)
    x = sum((0.55 ** (k - 1)) * np.sin(2 * np.pi * f * k * t * (1 + 0.0004 * k)) * np.exp(-t * (1.2 + 1.6 * k)) for k in range(1, 6))
    return x * np.minimum(t / 0.004, 1) * vel


# --- arrangement: bars of 2 s ---
CH = {"Am": [57, 60, 64], "F": [53, 57, 60], "C": [55, 60, 64], "G": [55, 59, 62]}
ROOT = {"Am": 45, "F": 41, "C": 48, "G": 43}
PROG = ["Am", "F", "C", "G", "Am", "F", "C", "G", "F", "Am", "G", "C"]
DROP, OUTRO = 9.0, 22.0

for bar, ch in enumerate(PROG):
    t0 = bar * 4 * BEAT
    last = bar == len(PROG) - 1
    add(pad(CH[ch] + [CH[ch][0] + 12], 2.6 if last else 2.15), t0, 0.13 if t0 < DROP else 0.11)
    for i, m in enumerate(CH[ch]):
        add(piano(m, 2.2), t0 + i * 0.012, 0.16)
    add(piano(ROOT[ch] + 12, 2.0), t0, 0.12)
    if t0 + 2 * BEAT < OUTRO:
        add(piano(CH[ch][2] + 12, 1.2), t0 + 2 * BEAT, 0.09)
    for step in range(16):
        t = t0 + step * S16
        if DROP <= t < OUTRO and step % 2 == 0:
            add(bass(ROOT[ch], BEAT / 2 * 0.95), t, 0.3)
            tones = CH[ch] + [CH[ch][0] + 12]
            add(piano(tones[[0, 1, 2, 3, 2, 1, 3, 2][(step // 2) % 8]] + 12, 0.5), t, 0.06)
        if 17.0 <= t < 19.5:                                # brighter arp under the positioning line
            tones = CH[ch] + [CH[ch][0] + 12]
            add(pluck(tones[[0, 1, 2, 3, 2, 1, 3, 2][step % 8]] + 24), t, 0.05)

for b in range(int(DUR / BEAT)):
    t = b * BEAT
    if DROP <= t < OUTRO:
        add(kick(), t, 0.8)
        add(hat(), t + BEAT / 2, 0.045)
        if t >= 11.5 and b % 2 == 1:
            add(clap(), t, 0.11)
        if t >= 17.0:
            add(hat(True), t + BEAT / 2, 0.02)
add(kick(), OUTRO, 0.85)

# --- effects, in key and on the grid ---
for cut in (2.5, 4.5, 11.5, 14.0, 17.0, 19.5, OUTRO):
    w = whoosh(0.4); add(w, cut - len(w) / SR, 0.045)
add(boom(33), 2.5, 0.32)                                   # the question lands
for k in range(8):                                         # counter ticks on 16ths
    add(tick(), 4.5 + k * S16, 0.035 + 0.02 * k / 8)
r = whoosh(1.5); add(r, 6.5 - len(r) / SR, 0.13)           # riser into the reveal
add(boom(33), 6.5, 0.5)
add(bell(81), 6.5, 0.09); add(bell(88), 6.75, 0.05)        # wordmark
r = whoosh(0.9); add(r, DROP - len(r) / SR, 0.1)           # into the drop
add(boom(33), DROP, 0.35)
add(pop(76), 12.0, 0.06)                                   # "6 to 10"
for t, m in zip((14.5, 14.75, 15.0, 15.25), (74, 76, 79, 81)):   # engine steps
    add(pop(m), t, 0.05)
add(bell(86), 15.5, 0.05)                                  # Vote lights
for t, m in zip((19.75, 20.0, 20.25, 20.5), (72, 76, 79, 76)):    # revenue team phrases
    add(pop(m), t, 0.05)
add(bell(81), OUTRO, 0.09); add(bell(76), OUTRO + 0.25, 0.05)
add(pad([48, 55, 60, 64, 67], 2.5), OUTRO, 0.1)            # C major rings under the outro

# --- master: gentle glue, fade the tail ---
mix = np.tanh(mix * 1.25) / np.tanh(1.25)
fade = np.ones(N); tail = int(1.2 * SR); fade[-tail:] = np.linspace(1, 0, tail) ** 1.5
mix *= fade
mix *= 0.89 / np.max(np.abs(mix))
stereo = np.stack([mix, mix], 1)
out = Path(__file__).resolve().parent / "music.wav"
with wave.open(str(out), "wb") as f:
    f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR)
    f.writeframes((stereo * 32767).astype("<i2").tobytes())
print("wrote", out, f"{N / SR:.2f}s")
