"""Equipment markers for the workout card, from the author's own drawings in public/icons/.

Only the drawings' alpha is kept: the card paints the mask in a colour token, so the red is exactly
the brand's and its strength is one CSS variable. Each drawing is cropped to its ink and scaled to
one height, so both sit the same in the card's corner. Two treatments, for choosing on a phone:
`*-grain.png` keeps the author's own grain, `*-dot.png` re-screens it to one bit like the kettlebell.
Regenerate: python3 scripts/dither/build_equipment.py
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from dither import save_mask, stipple  # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
SRC = os.path.join(ROOT, "public", "icons")
OUT = os.path.join(ROOT, "src", "assets", "equip")
HEIGHT = 336  # 3x of a ~112 pt marker
os.makedirs(OUT, exist_ok=True)

for name in ("plate", "cable"):
    alpha = Image.open(os.path.join(SRC, f"icon_{name}.png")).convert("RGBA").getchannel("A")
    alpha = alpha.crop(alpha.getbbox())
    a = np.asarray(alpha, dtype=np.float32) / 255.0
    a = np.clip(a / max(a.max(), 1e-6), 0, 1)  # the drawings top out at ~83 % alpha
    w = round(alpha.width * HEIGHT / alpha.height)

    grain = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((w, HEIGHT), Image.LANCZOS), dtype=np.float32)
    # Six levels of alpha: the grain survives, the file drops from ~60 KB to ~10 KB.
    levels = 6
    q = (np.round(grain / 255 * (levels - 1)) * (255 / (levels - 1))).astype(np.uint8)
    rgba = np.zeros((HEIGHT, w, 4), dtype=np.uint8)
    rgba[..., :3] = 255
    rgba[..., 3] = q
    Image.fromarray(rgba).quantize(colors=levels, method=Image.FASTOCTREE).save(
        os.path.join(OUT, f"{name}-grain.png"), optimize=True
    )

    half = Image.fromarray((a * 255).astype(np.uint8)).resize((w // 2, HEIGHT // 2), Image.LANCZOS)
    bits = stipple(np.asarray(half, dtype=np.float32) / 255.0, seed=13)
    save_mask(bits, os.path.join(OUT, f"{name}-dot.png"), scale=2)

for f in sorted(os.listdir(OUT)):
    print(f"{f:20} {os.path.getsize(os.path.join(OUT, f)) / 1024:.1f} KB")
