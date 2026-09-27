"""Tiny numpy SDF raymarcher: gym objects lit on black, as tone maps for dithering."""
import numpy as np


def rot_y(p, a):
    c, s = np.cos(a), np.sin(a)
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    return np.stack([c * x + s * z, y, -s * x + c * z], -1)


def rot_x(p, a):
    c, s = np.cos(a), np.sin(a)
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    return np.stack([x, c * y - s * z, s * y + c * z], -1)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def kettlebell(p):
    p = rot_y(p, 0.55)
    body = np.linalg.norm(p - np.array([0, -0.25, 0]), axis=-1) - 0.78
    body = np.maximum(body, -(p[..., 1] + 0.92))  # flat base
    q = p - np.array([0, 0.62, 0])
    ring = np.stack([np.linalg.norm(q[..., :2], axis=-1) - 0.5, q[..., 2]], -1)
    handle = np.linalg.norm(ring, axis=-1) - 0.11
    handle = np.maximum(handle, -(q[..., 1] + 0.05))  # only the upper arc
    return smin(body, handle, 0.12)


def plate(p):
    p = rot_x(rot_y(p, 0.9), -0.25)
    r = np.linalg.norm(p[..., :2], axis=-1)
    z = np.abs(p[..., 2])
    disc = np.maximum(r - 1.0, z - 0.10)
    rim = np.maximum(np.maximum(r - 1.0, 0.86 - r), z - 0.16)
    hub = np.maximum(np.maximum(r - 0.30, 0.13 - r), z - 0.19)
    hole = 0.13 - r
    return np.maximum(np.minimum(np.minimum(disc, rim), hub), hole)


def render(sdf, w=320, h=320, fov=1.0, cam_z=3.2, key=(-0.55, 0.75, 0.55), steps=90):
    ys, xs = np.mgrid[0:h, 0:w]
    u = (xs + 0.5) / w * 2 - 1
    v = -((ys + 0.5) / h * 2 - 1) * h / w
    ro = np.array([0, 0, cam_z], dtype=np.float64)
    rd = np.stack([u * fov * 0.5, v * fov * 0.5, -np.ones_like(u)], -1)
    rd /= np.linalg.norm(rd, axis=-1, keepdims=True)
    t = np.zeros((h, w))
    hit = np.zeros((h, w), bool)
    for _ in range(steps):
        p = ro + rd * t[..., None]
        d = sdf(p)
        hit |= d < 1e-3
        t = np.where(hit, t, t + d * 0.9)
        t = np.minimum(t, 8)
    p = ro + rd * t[..., None]
    e = 1e-3
    n = np.stack(
        [
            sdf(p + [e, 0, 0]) - sdf(p - [e, 0, 0]),
            sdf(p + [0, e, 0]) - sdf(p - [0, e, 0]),
            sdf(p + [0, 0, e]) - sdf(p - [0, 0, e]),
        ],
        -1,
    )
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    L = np.array(key) / np.linalg.norm(key)
    diff = np.clip((n * L).sum(-1), 0, 1)
    hv = L - rd
    hv /= np.linalg.norm(hv, axis=-1, keepdims=True)
    spec = np.clip((n * hv).sum(-1), 0, 1) ** 40
    rimL = np.array([0.8, 0.2, -0.6])
    rimL /= np.linalg.norm(rimL)
    rim = np.clip((n * rimL).sum(-1), 0, 1) ** 2 * 0.35
    img = 0.02 + 0.85 * diff ** 1.3 + 0.9 * spec + rim
    return np.where(hit, np.clip(img, 0, 1), 0.0)
