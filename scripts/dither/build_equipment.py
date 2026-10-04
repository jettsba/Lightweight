"""Equipment markers for the workout card, from the author's own drawings in public/icons/.

The drawings are two inks: red linework over a near-black body. Each becomes two one-bit masks,
so the card paints both inks from colour tokens and a theme recolours them exactly, no filter:
`*-lines.png` is the red ink, `*-fill.png` the solid silhouette. The drawings come already
screened as halftone dots, so the dots are kept one for one, not screened again; only
cropped to the ink.
Regenerate: python3 scripts/dither/build_equipment.py
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from dither import save_mask  # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
SRC = os.path.join(ROOT, "public", "icons")
OUT = os.path.join(ROOT, "src", "assets", "equip")
os.makedirs(OUT, exist_ok=True)
for old in os.listdir(OUT):
    os.remove(os.path.join(OUT, old))


for name in ("plate", "cable", "dumbbell"):
    im = Image.open(os.path.join(SRC, f"icon_{name}.png")).convert("RGBA")
    im = im.crop(im.getchannel("A").getbbox())
    a = np.asarray(im, dtype=np.float32) / 255.0
    alpha = a[..., 3]
    # Red ink is bright in the red channel; the dark body and the gaps between dots are not.
    lines = (a[..., 0] > 0.38) & (alpha > 0.5)
    save_mask(lines, os.path.join(OUT, f"{name}-lines.png"), scale=1)
    save_mask(alpha > 0.5, os.path.join(OUT, f"{name}-fill.png"), scale=1)

for f in sorted(os.listdir(OUT)):
    print(f"{f:20} {os.path.getsize(os.path.join(OUT, f)) / 1024:.1f} KB")
