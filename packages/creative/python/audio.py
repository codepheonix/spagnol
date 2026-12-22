#!/usr/bin/env python3
"""Music bed and sound effects, synthesised here (no samples, no licences to clear).

stdin:  {"dur": 30.0, "bpm": 100, "mood": "uplift|tension|night", "seed": 1,
         "cues": [{"t": 1.2, "kind": "tap"}], "music": "out/music.wav", "sfx": "out/sfx.wav"}
stdout: {"music": path, "sfx": path, "beat": seconds_per_beat}
"""
import json, sys
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt

SR = 48000


def env(n, a, d, sus=0.0, rel=None):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4))
    e *= np.exp(-np.maximum(0, t - a) / max(d, 1e-4)) * (1 - sus) + sus
    if rel:
        e *= np.clip((n / SR - t) / rel, 0, 1)
    return e


def lp(x, f, o=2):
    return sosfilt(butter(o, min(f, SR / 2 - 100), "low", fs=SR, output="sos"), x)


def hp(x, f, o=2):
    return sosfilt(butter(o, f, "high", fs=SR, output="sos"), x)


def bp(x, lo, hi, o=2):
    return sosfilt(butter(o, [lo, min(hi, SR / 2 - 100)], "band", fs=SR, output="sos"), x)


def place(buf, x, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i >= len(buf) or i + len(x) <= 0:
        return
    if i < 0:
        x, i = x[-i:], 0
    x = x[: len(buf) - i]
    buf[i:i + len(x), 0] += x * gain * (1 - max(0, pan))
    buf[i:i + len(x), 1] += x * gain * (1 + min(0, pan))


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


# ---------- instruments ----------
def kick(rng):
    n = int(0.45 * SR); t = np.arange(n) / SR
    f = 48 + 95 * np.exp(-t / 0.035)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.16)
    x[: int(0.004 * SR)] += rng.standard_normal(int(0.004 * SR)) * 0.4
    return x


def hat(rng, d=0.035):
    n = int(0.12 * SR)
    return hp(rng.standard_normal(n), 7000) * env(n, 0.001, d) * 0.5


def pad(notes, dur, bright=1800):
    n = int(dur * SR); t = np.arange(n) / SR
    x = np.zeros(n)
    for m in notes:
        for det in (-0.08, 0.0, 0.07):
            f = hz(m + det)
            for k in range(1, 7):
                x += np.sin(2 * np.pi * f * k * t + k) / k * 0.08
    x = lp(x, bright)
    return x * env(n, 0.35, 99, 1.0, 0.4)


def pluck(m, d=0.28):
    n = int(0.5 * SR); t = np.arange(n) / SR; f = hz(m)
    x = (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)) * np.exp(-t / d)
    return lp(x, 3500) * 0.5


def bass(m, dur):
    n = int(dur * SR); t = np.arange(n) / SR; f = hz(m)
    x = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)
    return x * env(n, 0.01, 99, 1.0, 0.06) * 0.55


MOODS = {
    # progression as MIDI roots + chord tones, bars of 4 beats
    "uplift": {"chords": [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], "four": True, "arp": True, "bright": 2200},
    "tension": {"chords": [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]], "four": False, "arp": True, "bright": 1400},
    "night": {"chords": [[53, 57, 60, 64], [57, 60, 64, 67], [50, 53, 57, 60], [46, 50, 53, 57]], "four": False, "arp": True, "bright": 1600},
}


def music(dur, bpm, mood, seed):
    rng = np.random.default_rng(seed)
    M = MOODS[mood]
    beat = 60.0 / bpm; bar = beat * 4
    buf = np.zeros((int((dur + 1) * SR), 2))
    k = kick(rng)
    nbars = int(np.ceil(dur / bar)) + 1
    for b in range(nbars):
        ch = M["chords"][b % len(M["chords"])]
        t0 = b * bar
        place(buf, pad([c + 12 for c in ch], bar + 0.4, M["bright"]), t0, 0.55, -0.2)
        place(buf, pad([c + 24 for c in ch[1:]], bar + 0.4, M["bright"]), t0, 0.22, 0.25)
        for q in range(4):
            tb = t0 + q * beat
            intro = tb < bar * (1 if mood != "night" else 2)
            if not intro and (M["four"] or q in (0, 2)):
                place(buf, k, tb, 0.8 if mood != "night" else 0.5)
            if not intro:
                place(buf, hat(rng), tb + beat / 2, 0.22, 0.3)
                if mood == "uplift":
                    place(buf, hat(rng, 0.015), tb + beat * 0.75, 0.1, -0.3)
            place(buf, bass(ch[0] - 12, beat * 0.92), tb, 0.0 if intro else 0.42)
        if M["arp"]:
            seq = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 24]
            for s in range(8):
                place(buf, pluck(seq[s % 4] + (12 if mood == "night" else 0)), t0 + s * beat / 2, 0.16 if mood != "tension" else 0.12, 0.4 if s % 2 else -0.4)
    # gentle sidechain pump on the pads/bass at each beat
    t = np.arange(len(buf)) / SR
    pump = 1 - 0.28 * np.exp(-((t % beat) / 0.09))
    if mood == "night":
        pump = 1 - 0.12 * np.exp(-((t % beat) / 0.09))
    buf *= pump[:, None]
    buf = buf[: int(dur * SR)]
    # fade in/out
    n = len(buf); f = np.ones(n)
    f[: int(0.3 * SR)] = np.linspace(0, 1, int(0.3 * SR))
    f[-int(1.2 * SR):] = np.linspace(1, 0, int(1.2 * SR))
    buf *= f[:, None]
    return buf / (np.max(np.abs(buf)) + 1e-9) * 0.7, beat


# ---------- sound effects ----------
def sweep_noise(rng, dur, f0, f1, q=1.6):
    n = int(dur * SR); x = rng.standard_normal(n); out = np.zeros(n); blk = 512
    for i in range(0, n, blk):
        p = i / n; fc = f0 * (f1 / f0) ** p
        out[i:i + blk] = bp(x[max(0, i - 2048):i + blk], fc / q, fc * q)[-len(x[i:i + blk]):]
    return out


def sfx_kind(kind, rng, dur=None):
    if kind in ("whoosh", "whoosh-soft"):
        d = 0.55 if kind == "whoosh" else 0.4
        x = sweep_noise(rng, d, 300, 4200)
        n = len(x); t = np.arange(n) / n
        x *= np.sin(np.pi * t) ** 1.5
        return x * (1.4 if kind == "whoosh" else 0.8), -0.12
    if kind == "riser":
        d = 0.6; n = int(d * SR); t = np.arange(n) / SR
        x = hp(rng.standard_normal(n), 2000) * (t / d) ** 2 * 0.5
        x += np.sin(2 * np.pi * np.cumsum(220 + 900 * (t / d) ** 2) / SR) * (t / d) ** 2 * 0.25
        return x, -d
    if kind == "impact":
        n = int(0.9 * SR); t = np.arange(n) / SR
        f = 40 + 70 * np.exp(-t / 0.05)
        x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.35)
        nz = lp(rng.standard_normal(n), 1800) * np.exp(-t / 0.08) * 0.6
        return (x + nz) * 0.9, 0.0
    if kind == "tap":
        n = int(0.06 * SR); t = np.arange(n) / SR
        x = np.sin(2 * np.pi * 2300 * t) * np.exp(-t / 0.012) * 0.35
        x[:150] += rng.standard_normal(150) * 0.3
        return lp(x, 6000), 0.0
    if kind == "click":
        n = int(0.09 * SR); x = np.zeros(n)
        for off in (0, int(0.055 * SR)):
            b = bp(rng.standard_normal(200), 1500, 6000) * np.exp(-np.arange(200) / 40)
            x[off:off + 200] += b * 0.6
        return x, 0.0
    if kind in ("pop", "send"):
        n = int(0.12 * SR); t = np.arange(n) / SR
        f0, f1 = (520, 980) if kind == "pop" else (700, 1500)
        x = np.sin(2 * np.pi * np.cumsum(f0 + (f1 - f0) * (t / 0.06).clip(0, 1)) / SR) * np.exp(-t / 0.035)
        return x * 0.35, 0.0
    if kind == "tick":
        n = int(0.02 * SR); t = np.arange(n) / SR
        return np.sin(2 * np.pi * 3800 * t) * np.exp(-t / 0.004) * 0.18, 0.0
    if kind in ("ding", "success"):
        notes = [(988, 0.0), (1318, 0.13)] if kind == "ding" else [(1047, 0.0), (1319, 0.08), (1568, 0.16)]
        n = int(1.2 * SR); x = np.zeros(n)
        for f, off in notes:
            m = n - int(off * SR); t = np.arange(m) / SR
            x[int(off * SR):] += (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * f * 2.01 * t)) * np.exp(-t / 0.35) * 0.28
        return x, 0.0
    if kind == "typing":
        d = dur or 1.0; n = int(d * SR); x = np.zeros(n); t = 0.0
        while t < d - 0.03:
            i = int(t * SR); b = bp(rng.standard_normal(240), 1800, 7000) * np.exp(-np.arange(240) / 45)
            x[i:i + 240] += b[: len(x[i:i + 240])] * (0.25 + 0.15 * rng.random())
            t += 0.06 + 0.06 * rng.random()
        return x, 0.0
    return None, 0.0


def sfx(dur, cues, seed):
    rng = np.random.default_rng(seed + 99)
    buf = np.zeros((int(dur * SR), 2))
    for c in cues:
        x, off = sfx_kind(c["kind"], rng, c.get("dur"))
        if x is not None:
            place(buf, x, c["t"] + off, c.get("gain", 1.0), c.get("pan", 0.0))
    return buf.clip(-1, 1)


def main():
    job = json.load(sys.stdin)
    m, beat = music(job["dur"], job["bpm"], job["mood"], job.get("seed", 1))
    sf.write(job["music"], m, SR)
    sf.write(job["sfx"], sfx(job["dur"], job["cues"], job.get("seed", 1)), SR)
    json.dump({"music": job["music"], "sfx": job["sfx"], "beat": beat}, sys.stdout)


if __name__ == "__main__":
    main()
