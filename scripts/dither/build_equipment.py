"""Equipment markers for the workout card, from the author's own drawings in public/icons/.

The drawings are two inks: red linework over a near-black body. Each becomes two one-bit masks,
so the card paints both inks from colour tokens and a theme recolours them exactly, no filter:
`*-lines.png` is the linework screened with the same mezzotint worms as the home photo
(`dither.worm`), `*-fill.png` the solid silhouette. Cropped to the ink, one height for all.
Regenerate: python3 scripts/dither/build_equipment.py
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from dither import save_mask, worm  # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
SRC = os.path.join(ROOT, "public", "icons")
OUT = os.path.join(ROOT, "src", "assets", "equip")
HEIGHT = 288  # 3x of a ~96 pt marker
os.makedirs(OUT, exist_ok=True)
for old in os.listdir(OUT):
    os.remove(os.path.join(OUT, old))


for name in ("plate", "cable", "dumbbell"):
    im = Image.open(os.path.join(SRC, f"icon_{name}.png")).convert("RGBA")
    im = im.crop(im.getchannel("A").getbbox())
    # Screened at half size and printed at 2x, like the home photo: the grain stays visible.
    h = HEIGHT // 2
    w = round(im.width * h / im.height)
    a = np.asarray(im.resize((w, h), Image.LANCZOS), dtype=np.float32) / 255.0
    alpha = a[..., 3]
    # Red linework sits around 0.6-0.75 in the red channel, the body below 0.1.
    lines = np.clip((a[..., 0] - 0.16) / (0.62 - 0.16), 0, 1) * alpha
    save_mask(worm(lines, sigma=0.85, amount=0.5) & (lines > 0.05), os.path.join(OUT, f"{name}-lines.png"), scale=2)
    save_mask(alpha > 0.5, os.path.join(OUT, f"{name}-fill.png"), scale=2)

for f in sorted(os.listdir(OUT)):
    print(f"{f:20} {os.path.getsize(os.path.join(OUT, f)) / 1024:.1f} KB")
