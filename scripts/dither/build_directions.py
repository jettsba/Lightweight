"""Build the 1-bit mask assets used by design/directions/index.html."""
import glob
import os
import sys

import numpy as np
from scipy.ndimage import gaussian_filter

sys.path.insert(0, os.path.dirname(__file__))
from dither import load, save_mask, stipple, worm, xerox  # noqa: E402
import render3d as R  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "design", "directions", "assets")
PHOTOS = os.path.expanduser("~/Personal/Training/gymPhotos/newPhotos")
os.makedirs(OUT, exist_ok=True)


def photo(tag):
    return next(f for f in glob.glob(os.path.join(PHOTOS, "*")) if tag in f)


def fade(a, start=0.62, end=1.0):
    """Dissolve the bottom of a tone map into the ground before dithering."""
    h = a.shape[0]
    y = np.linspace(0, 1, h)[:, None]
    return a * np.clip((end - y) / (end - start), 0, 1)


# Hero: the hammer lever arm from IMG_5109 (no bystanders in this crop).
lever_box = (0, 120, 560, 860)
lever = lambda size: load(photo("IMG_5109"), box=lever_box, size=size, gamma=1.7, pivot=(45, 99.5), local=1.2)

a = fade(lever((260, 300)))
save_mask(xerox(a, amount=0.3), f"{OUT}/lever-xerox.png", scale=3)

a = fade(lever((390, 450)))
save_mask(worm(a, sigma=0.85, amount=0.5) & (a > 0.05), f"{OUT}/lever-worm.png", scale=2)

a = fade(lever((390, 450)))
save_mask(stipple(a), f"{OUT}/lever-stipple.png", scale=2)

a = fade(lever((156, 180)))
save_mask(stipple(a), f"{OUT}/lever-coarse.png", scale=5)

# Kettlebell: procedural, lit on black.
bell = R.render(R.kettlebell, w=360, h=360, cam_z=2.55)
save_mask(stipple(bell), f"{OUT}/bell-stipple.png", scale=2)
save_mask(worm(bell, sigma=0.8, amount=0.45) & (bell > 0.05), f"{OUT}/bell-worm.png", scale=2)

# Feeling tiles: dither density IS the effort.
rng = np.random.default_rng(3)
for d in (18, 50, 86):
    save_mask(rng.random((96, 96)) < d / 100, f"{OUT}/grain-s-{d}.png", scale=2)
    n = gaussian_filter(rng.standard_normal((96, 96)), 0.9, mode="wrap")
    n = (n - n.mean()) / n.std()
    thr = np.quantile(n, 1 - d / 100)
    save_mask(n > thr, f"{OUT}/grain-w-{d}.png", scale=2)

# Photocopy dust, tileable.
dust = rng.random((160, 160)) < 0.006
dust |= gaussian_filter(rng.standard_normal((160, 160)), 1.4, mode="wrap") > 2.6
save_mask(dust, f"{OUT}/speck.png", scale=2)

for f in sorted(os.listdir(OUT)):
    print(f"{f:22} {os.path.getsize(os.path.join(OUT, f)) // 1024:4d} KB")
