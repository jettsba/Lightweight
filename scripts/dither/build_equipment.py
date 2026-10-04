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


# One canvas for all three, the shape of the marker on the card (108 x 84). Each drawing is scaled
# so its red ink covers the same area as the others': a wide dumbbell and a round plate then
# weigh the same on the card instead of the plate shouting and the dumbbell whispering.
CANVAS = (643, 500)
drawings = {}
for name in ("plate", "cable", "dumbbell"):
    im = Image.open(os.path.join(SRC, f"icon_{name}.png")).convert("RGBA")
    im = im.crop(im.getchannel("A").getbbox())
    a = np.asarray(im, dtype=np.float32) / 255.0
    alpha = a[..., 3] > 0.5
    # Red ink is bright in the red channel; the dark body and the gaps between dots are not.
    lines = (a[..., 0] > 0.38) & alpha
    fit = min(CANVAS[0] / im.width, CANVAS[1] / im.height)
    drawings[name] = (lines, alpha, fit, lines.sum() * fit * fit)

# The common ink area is the smallest any drawing reaches at full size, so nothing outgrows the canvas.
target = min(d[3] for d in drawings.values())


def place(mask, scale):
    h, w = mask.shape
    sw, sh = max(1, round(w * scale)), max(1, round(h * scale))
    # Nearest keeps the dots as dots; a smooth filter would melt them into blobs.
    small = np.asarray(Image.fromarray(mask.astype(np.uint8) * 255).resize((sw, sh), Image.NEAREST)) > 127
    out = np.zeros((CANVAS[1], CANVAS[0]), dtype=bool)
    x, y = (CANVAS[0] - sw) // 2, (CANVAS[1] - sh) // 2
    out[y : y + sh, x : x + sw] = small
    return out


# Equal ink is the start, not the rule: a round plate at equal ink still reads a touch light next
# to the hard edges of the stack, so it gets a little more (the owner's eye, not arithmetic).
WEIGHT = {"plate": 1.16}

for name, (lines, alpha, fit, area) in drawings.items():
    scale = min(fit, fit * (target * WEIGHT.get(name, 1.0) / area) ** 0.5)
    save_mask(place(lines, scale), os.path.join(OUT, f"{name}-lines.png"), scale=1)
    save_mask(place(alpha, scale), os.path.join(OUT, f"{name}-fill.png"), scale=1)
    print(f"{name:9} scale {scale:.2f} of the drawing, ink {target / (CANVAS[0] * CANVAS[1]) * 100:.1f}% of the canvas")

for f in sorted(os.listdir(OUT)):
    print(f"{f:20} {os.path.getsize(os.path.join(OUT, f)) / 1024:.1f} KB")
