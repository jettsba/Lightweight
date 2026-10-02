"""The sign-in email's header: a dithered plate with registration marks and the wordmark under it,
the same composition as the home screen (plate, then display type).

The wordmark is baked here, in Tektur 900 at 75% width, because mail clients will not load the
face: Gmail strips @font-face, and a system font standing in for the display voice is exactly
what the brand refuses. The `alt` on the image is the same word, so with images off the mail
still opens on the name. Everything that must stay text — the code — stays text.

Rendered at 2x and declared at half that size, because every mail client on a phone is on a
retina screen. Also copies the font itself next to the image, for the clients that do load it
(Apple Mail, iOS Mail): there it sets the code.

Regenerate: `python3 scripts/dither/build_email.py`
"""
import os
import shutil
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, maximum_filter

sys.path.insert(0, os.path.dirname(__file__))
import render3d as R  # noqa: E402
from dither import stipple  # noqa: E402

HERE = os.path.dirname(__file__)
ROOT = os.path.join(HERE, "..", "..")
OUT = os.path.join(ROOT, "public", "email")
FONT = os.path.join(ROOT, "node_modules", "@fontsource-variable", "tektur", "files", "tektur-latin-standard-normal.woff2")

INK = (11, 10, 9)
BONE = (233, 225, 205)
RED = (212, 42, 30)  # Press Red: imagery and its hairline frames
RED_T = (239, 74, 60)  # Signal Red: anything line-sized, like the registration marks

S = 2  # the file is twice the declared size
W = 440  # declared width; the email column
PAD = 10  # room around the plate for the registration marks to overhang
PLATE_H = 168
GAP = 20  # plate to wordmark
FOOT = 4

GRAIN = 4  # dither pixel at 2x = 2 CSS px, the app's chunk
CAM_Z = 3.0
HALO = 0.07


def plate(w, h):
    """The kettlebell in a halo of its own dissolve, screened once so the specks and the mark are
    the same print rather than dirt scattered over it."""
    gw, gh = w // GRAIN, h // GRAIN
    bell = R.render(R.kettlebell, w=gh, h=gh, cam_z=CAM_Z)
    ox = (gw - gh) // 2
    tone = np.zeros((gh, gw), dtype=np.float32)
    tone[:, ox : ox + gh] = bell

    ys, xs = np.mgrid[0:gh, 0:gw]
    d = np.hypot((xs - gw / 2) / (gw * 0.34), (ys - gh / 2) / (gh * 0.62))
    halo = HALO * np.exp(-d * 1.9) + 0.006
    near = np.zeros((gh, gw), dtype=np.float32)
    near[:, ox : ox + gh] = bell
    halo *= 1 - np.clip(gaussian_filter(maximum_filter(near, 5), 3) * 3, 0, 1)

    bits = stipple(np.clip(np.maximum(tone, halo) * 1.15, 0, 1), seed=11)
    rgb = np.empty((gh, gw, 3), dtype=np.uint8)
    rgb[:] = INK
    rgb[bits] = RED
    return Image.fromarray(rgb).resize((gw * GRAIN, gh * GRAIN), Image.NEAREST)


def reg(draw, cx, cy):
    """The app's registration mark (`Home.tsx` REG): an 18px cross through a 5px-radius ring,
    1px stroke, centred on a corner of the plate."""
    half, r, sw = 9 * S, 5 * S, 1 * S
    draw.line([(cx - half, cy), (cx + half, cy)], fill=RED_T, width=sw)
    draw.line([(cx, cy - half), (cx, cy + half)], fill=RED_T, width=sw)
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=RED_T, width=sw)


def tektur(size):
    """Tektur at weight 900, width 75 — the app's display setting."""
    font = ImageFont.truetype(FONT, size)
    font.set_variation_by_axes([75, 900])  # axes are (Width, Weight)
    return font


def wordmark(text, width):
    """Sized so the word spans the plate edge to edge, like a title run across a poster."""
    probe = tektur(100)
    l, _, r, _ = probe.getbbox(text)
    return tektur(int(100 * width / (r - l)))


def build():
    os.makedirs(OUT, exist_ok=True)
    px0, py0 = PAD * S, PAD * S
    pw, ph = (W - 2 * PAD) * S, PLATE_H * S

    font = wordmark("LIGHTWEIGHT", pw)
    l, t, r, b = font.getbbox("LIGHTWEIGHT")
    H = PAD + PLATE_H + GAP + -(-(b - t) // S) + FOOT
    img = Image.new("RGB", (W * S, H * S), INK)
    draw = ImageDraw.Draw(img)

    # The plate and its 1.5px Press Red hairline (3px at 2x), inset so the marks can overhang.
    img.paste(plate(pw, ph), (px0, py0))
    draw.rectangle([px0, py0, px0 + pw - 1, py0 + ph - 1], outline=RED, width=3)
    reg(draw, px0, py0)
    reg(draw, px0 + pw - 1, py0 + ph - 1)

    # The wordmark, centred under the plate, in bone. Zero tracking, per the One Face Rule.
    tw = r - l
    x = (W * S - tw) // 2 - l
    y = (PAD + PLATE_H + GAP) * S - t
    draw.text((x, y), "LIGHTWEIGHT", font=font, fill=BONE)

    # Few colours, so the PNG stays a few kilobytes despite the antialiased type.
    out = img.quantize(colors=24, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    path = os.path.join(OUT, "header.png")
    out.save(path, optimize=True)
    print(f"header.png   {W * S}x{H * S} (shown {W}x{H})  {os.path.getsize(path):,} bytes  · wordmark {tw // S}x{(b - t) // S}px")

    # The face itself, at a stable URL, for the clients that honour @font-face.
    shutil.copyfile(FONT, os.path.join(OUT, "tektur.woff2"))
    print(f"tektur.woff2 {os.path.getsize(os.path.join(OUT, 'tektur.woff2')):,} bytes")


if __name__ == "__main__":
    build()
