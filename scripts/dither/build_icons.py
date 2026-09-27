"""App icons: the dithered kettlebell printed in red on ink, from the same pipeline as the UI art."""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import render3d as R  # noqa: E402
from dither import stipple  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "public", "icons")
INK = (11, 10, 9)
RED = (212, 42, 30)
os.makedirs(OUT, exist_ok=True)


def icon(size, content_ratio, grain_px, name):
    art = max(16, int(size * content_ratio / grain_px))
    tone = R.render(R.kettlebell, w=art, h=art, cam_z=2.55)
    bits = stipple(np.clip(tone * 1.15, 0, 1), seed=11)
    rgb = np.empty((art, art, 3), dtype=np.uint8)
    rgb[:] = INK
    rgb[bits] = RED
    tile = Image.fromarray(rgb).resize((art * grain_px, art * grain_px), Image.NEAREST)
    canvas = Image.new("RGB", (size, size), INK)
    off = (size - tile.width) // 2
    canvas.paste(tile, (off, off))
    canvas.save(os.path.join(OUT, name), optimize=True)
    print(f"{name:24} {size}px")


icon(192, 0.92, 2, "icon-192.png")
icon(512, 0.92, 3, "icon-512.png")
icon(512, 0.66, 3, "maskable-512.png")  # content inside the 80% safe circle
icon(180, 0.84, 2, "apple-touch-icon.png")
