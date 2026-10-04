"""Equipment markers for the workout card, from the author's own drawings in public/icons/.

The drawings are two inks: red linework over a near-black body. Each becomes two masks, so the
card paints both inks from colour tokens and a theme recolours them exactly, with no filter:
`*-lines.png` is the linework (how red a pixel is), `*-fill.png` is the whole silhouette.
Both are cropped to the ink, scaled to one height and quantised to a few alpha levels.
Regenerate: python3 scripts/dither/build_equipment.py
"""
import os

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
SRC = os.path.join(ROOT, "public", "icons")
OUT = os.path.join(ROOT, "src", "assets", "equip")
HEIGHT = 288  # 3x of a ~96 pt marker
LEVELS = 6
os.makedirs(OUT, exist_ok=True)
for old in os.listdir(OUT):
    os.remove(os.path.join(OUT, old))


def save(mask, path):
    q = (np.round(mask * (LEVELS - 1)) * (255 / (LEVELS - 1))).astype(np.uint8)
    rgba = np.zeros(q.shape + (4,), dtype=np.uint8)
    rgba[..., :3] = 255
    rgba[..., 3] = q
    Image.fromarray(rgba).quantize(colors=LEVELS, method=Image.FASTOCTREE).save(path, optimize=True)


for name in ("plate", "cable"):
    im = Image.open(os.path.join(SRC, f"icon_{name}.png")).convert("RGBA")
    im = im.crop(im.getchannel("A").getbbox())
    w = round(im.width * HEIGHT / im.height)
    a = np.asarray(im.resize((w, HEIGHT), Image.LANCZOS), dtype=np.float32) / 255.0
    alpha = a[..., 3]
    # Red linework sits around 0.6-0.75 in the red channel, the body below 0.1.
    lines = np.clip((a[..., 0] - 0.16) / (0.62 - 0.16), 0, 1) * alpha
    save(lines, os.path.join(OUT, f"{name}-lines.png"))
    save(alpha, os.path.join(OUT, f"{name}-fill.png"))

for f in sorted(os.listdir(OUT)):
    print(f"{f:20} {os.path.getsize(os.path.join(OUT, f)) / 1024:.1f} KB")
