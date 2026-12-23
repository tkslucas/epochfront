"""Draws the composed notes of every age: /tmp/epoch-audio/roll-<age>.png."""
import json

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

NAMES = "C C# D Eb E F F# G Ab A Bb B".split()
DRUMS = set("frameLow frameHigh shaker krotala tambourine taborLow taborHigh bassDrum snare cymbal kick brush brushSwirl ride heart subKick deepTom static geiger".split())
for i, age in enumerate(json.load(open("/tmp/epoch-audio/roll.json"))):
    phrases = age["phrases"]
    cols = 2
    rows = (len(phrases) + 1) // cols
    fig, axes = plt.subplots(rows, cols, figsize=(24, 4.6 * rows), squeeze=False)
    for ax, p in zip(axes.flat, phrases):
        core = [n for n in p["notes"] if n["layer"] == "core" and n["instrument"] not in DRUMS]
        voices = list(dict.fromkeys(n["instrument"] for n in core))
        for n in core:
            color = plt.cm.tab10(voices.index(n["instrument"]) % 10)
            dur = min(n["dur"], p["beats"] - n["at"])
            ax.barh(n["midi"], dur, left=n["at"], height=0.8, color=color, alpha=0.35 + 0.6 * n["velocity"], edgecolor="k", linewidth=0.3)
            if n["dur"] >= p["beatsPerBar"] / 9:
                ax.text(n["at"] + 0.03, n["midi"], NAMES[n["midi"] % 12], fontsize=7, va="center")
        for b in range(p["bars"] + 1):
            ax.axvline(b * p["beatsPerBar"], color="0.6", lw=0.6)
        for c in p["harmony"]:
            ax.text(c["at"] + 0.05, 31, c["symbol"], fontsize=8, color="b")
        ax.set_ylim(30, 92)
        ax.set_xlim(0, p["beats"])
        ax.set_yticks([m for m in range(31, 92) if m % 12 in (0, 7)])
        ax.set_yticklabels([NAMES[m % 12] + str(m // 12 - 1) for m in range(31, 92) if m % 12 in (0, 7)])
        ax.set_title(f"{age['id']} {p['name']}: " + ", ".join(voices), fontsize=10)
    for ax in list(axes.flat)[len(phrases):]:
        ax.axis("off")
    fig.suptitle(f"{age['id']} ({age['mode']})")
    fig.tight_layout()
    fig.savefig(f"/tmp/epoch-audio/roll-{i}-{age['id']}.png", dpi=62)
    plt.close(fig)
