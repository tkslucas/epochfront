"""Measures renders: loudness, peak, DC, clicks, spectral balance."""
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from scipy.io import wavfile
from scipy.ndimage import uniform_filter1d as mean


def loudness(path):
    text = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True).stderr.rsplit("Summary:", 1)[-1]
    pick = lambda k: float(re.search(k + r":\s+(-?[\d.]+|-inf|nan)", text).group(1))
    return pick("I"), pick("Peak"), pick("LRA")


def measure(path):
    rate, x = wavfile.read(path)
    x = x.astype(np.float64)
    i, peak, lra = loudness(path)
    mono = x.mean(axis=1)
    # Loudest 400 ms, a fairer figure for short sounds.
    n = min(len(mono), int(rate * 0.4))
    power = mean(mono ** 2, n, mode="constant")
    burst = 10 * np.log10(power.max() + 1e-12)
    spec = np.abs(np.fft.rfft(mono)) ** 2
    f = np.fft.rfftfreq(len(mono), 1 / rate)
    share = lambda a, b: 100 * spec[(f >= a) & (f < b)].sum() / spec.sum()
    # A click is a jump far beyond the local slope.
    d2 = np.abs(np.diff(mono, 2))
    local = np.sqrt(mean(d2 ** 2, 961)) + 1e-5
    jumps = np.nonzero((d2 / local > 16) & (d2 > 0.004))[0]
    # One that starts a note is an attack; count only the others.
    energy = lambda a, b: np.mean(mono[max(0, a):b] ** 2) + 1e-9
    clicks = sum(energy(k + 48, k + 960) < 1.3 * energy(k - 960, k - 48) for k in jumps)
    silent = 100 * np.mean(np.sqrt(mean(mono ** 2, 4800)) < 10 ** (-50 / 20))
    end = np.nonzero(np.abs(mono) > 10 ** (-50 / 20))[0]
    return (path.split("/")[-1][:-4], i, burst, peak, lra, mono.mean(), clicks, silent,
            (end[-1] - end[0]) / rate if len(end) else 0,
            share(20, 120), share(120, 500), share(500, 2000), share(2000, 5000), share(5000, 20000))


with ThreadPoolExecutor(8) as pool:
    rows = list(pool.map(measure, sys.argv[1:]))
print(f"{'name':24}{'LUFS':>7}{'burst':>7}{'peak':>7}{'LRA':>6}{'DC':>10}{'click':>6}{'quiet%':>7}{'len':>6} | <120 -500  -2k  -5k  >5k")
for r in rows:
    print(f"{r[0]:24}{r[1]:7.1f}{r[2]:7.1f}{r[3]:7.1f}{r[4]:6.1f}{r[5]:10.6f}{r[6]:6d}{r[7]:7.0f}{r[8]:6.2f} | " +
          " ".join(f"{v:4.0f}" for v in r[9:13]) + f"{r[13]:6.2f}")
