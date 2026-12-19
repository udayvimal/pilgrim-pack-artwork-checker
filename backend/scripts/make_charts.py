import csv
import re
from collections import Counter
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parents[2]
CSV = ROOT / "output" / "check_results.csv"
OUT = ROOT / "docs" / "charts"

SECTIONS = [
    ("1", "Mandatory declarations (1.x)", "#257de0"),
    ("2", "Legibility and spelling (2.x)", "#f47230"),
    ("3", "Claims (3.x)", "#00b894"),
]
TEXT, MUTED, GRID = "#18181b", "#71717a", "#e4e4e7"


def load() -> tuple[list[str], dict[str, Counter]]:
    counts: dict[str, Counter] = {}
    with CSV.open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            per = counts.setdefault(row["artwork"], Counter())
            if row["error_type"] != "NONE":
                section = re.match(r"Rule (\d)", row["detail"]).group(1)
                per[section] += 1
    return sorted(counts), counts


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    artworks, counts = load()
    artworks = artworks[::-1]
    plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 11})
    fig, ax = plt.subplots(figsize=(9, 5.6), dpi=200)
    fig.patch.set_facecolor("white")

    left = [0] * len(artworks)
    for key, label, color in SECTIONS:
        values = [counts[a][key] for a in artworks]
        ax.barh(artworks, values, left=left, color=color, label=label, height=0.62,
                edgecolor="white", linewidth=2)
        left = [lo + v for lo, v in zip(left, values)]

    for y, (art, total) in enumerate(zip(artworks, left)):
        text = f"{total}" if total else "No problems"
        ax.text(total + 0.08, y, text, va="center", fontsize=10.5,
                color=TEXT if total else MUTED, fontweight="bold" if total else "normal")

    ax.set_xlim(0, max(left) + 0.6)
    ax.xaxis.set_major_locator(plt.MultipleLocator(1))
    ax.grid(axis="x", color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)
    for side in ("top", "right", "left"):
        ax.spines[side].set_visible(False)
    ax.spines["bottom"].set_color(GRID)
    ax.tick_params(colors=MUTED, length=0)
    ax.tick_params(axis="y", colors=TEXT, labelsize=11)
    ax.set_xlabel("Problems reported", color=MUTED)
    total = sum(left)
    flagged = sum(1 for v in left if v)
    ax.set_title(f"{total} problems across {flagged} of {len(artworks)} artworks, by rule section",
                 loc="left", color=TEXT, fontsize=13, fontweight="bold", pad=28)
    ax.legend(loc="upper left", bbox_to_anchor=(0, 1.065), ncol=3, frameon=False,
              fontsize=10, labelcolor=TEXT, handlelength=1.2, columnspacing=1.4)
    fig.tight_layout()
    fig.savefig(OUT / "problems_by_artwork.png", facecolor="white")
    print("saved", OUT / "problems_by_artwork.png")


if __name__ == "__main__":
    main()
