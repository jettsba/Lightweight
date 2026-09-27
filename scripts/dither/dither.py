"""1-bit print treatments: stochastic stipple, mezzotint worms, xerox threshold.

Output is an alpha mask (white where ink lands, transparent elsewhere) so any
theme can recolor it with CSS `mask-image` + `background-color`.
"""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


def load(path, box=None, size=(390, 480), gamma=1.0, pivot=(2, 98), local=0.0):
    im = Image.open(path).convert("L")
    if box:
        im = im.crop(box)
    im = im.resize(size, Image.LANCZOS)
    a = np.asarray(im, dtype=np.float32) / 255.0
    lo, hi = np.percentile(a, pivot)
    a = np.clip((a - lo) / max(hi - lo, 1e-6), 0, 1)
    if local:
        a = np.clip(a + local * (a - gaussian_filter(a, 6)), 0, 1)
    return a ** gamma


def stipple(a, seed=7):
    """FM screening: dot density equals tone exactly (ref: fine stipple)."""
    rng = np.random.default_rng(seed)
    return a > rng.random(a.shape)


def worm(a, sigma=0.9, amount=0.55, seed=7):
    """Mezzotint worms: threshold against correlated noise (ref: labyrinth grain)."""
    rng = np.random.default_rng(seed)
    n = gaussian_filter(rng.standard_normal(a.shape), sigma)
    n /= n.std()
    return a + amount * 0.5 * n > 0.5


def xerox(a, sigma=0.6, amount=0.35, blotch=0.004, seed=7):
    """Photocopy: hard threshold, torn edges, toner specks."""
    rng = np.random.default_rng(seed)
    n = gaussian_filter(rng.standard_normal(a.shape), sigma)
    n /= n.std()
    out = a + amount * 0.5 * n > 0.52
    specks = rng.random(a.shape) < blotch
    return out ^ specks


def save_mask(bits, path, scale=2):
    h, w = bits.shape
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[..., :3] = 255
    rgba[..., 3] = bits.astype(np.uint8) * 255
    Image.fromarray(rgba, "RGBA").resize((w * scale, h * scale), Image.NEAREST).save(
        path, optimize=True
    )


def preview(bits, path, ink=(14, 13, 12), bone=(233, 226, 208), scale=2):
    h, w = bits.shape
    rgb = np.empty((h, w, 3), dtype=np.uint8)
    rgb[:] = ink
    rgb[bits] = bone
    Image.fromarray(rgb).resize((w * scale, h * scale), Image.NEAREST).save(path)
