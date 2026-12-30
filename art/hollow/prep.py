"""Bring the hollow (hollow-source.webp, 1024 px, alpha) back to his true pixel grid: public/sprites/hollow.png.

The source is pixel art blown up 16x (squares start at x, y = 8), so sampling one value per square gives his
original pixels at full detail. Each square is the median colour of its solid pixels;
a square is solid when more than half of it is covered. Edges facing the street lamp get a little of its light.

Run:  python art/hollow/prep.py
"""

import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "sprites", "hollow.png")
P, O = 16, 8  # source square size and where the first full square starts
LAMP = (255, 214, 150)

a = np.asarray(Image.open(os.path.join(HERE, "hollow-source.webp")).convert("RGBA")).astype(float)
n = (a.shape[0] - O) // P
out = np.zeros((n, n, 4), np.uint8)
for r in range(n):
    for c in range(n):
        b = a[O + r * P : O + (r + 1) * P, O + c * P : O + (c + 1) * P]
        solid = b[..., 3] > 128
        if solid.mean() > 0.5:
            out[r, c, :3] = np.median(b[solid][:, :3], axis=0)
            out[r, c, 3] = 255
ys, xs = np.where(out[..., 3] > 0)
out = out[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
# lamplight: the street lamp stands to his left, so squares with open air on their left (and a little from above) catch it
solid = out[..., 3] > 0
left = solid & ~np.pad(solid, ((0, 0), (1, 0)))[:, :-1]
top = solid & ~np.pad(solid, ((1, 0), (0, 0)))[:-1] & ~left
for edge, k in ((left, 0.15), (top, 0.08)):
    out[edge, :3] = (out[edge, :3] * (1 - k) + np.array(LAMP) * k).astype(np.uint8)
Image.fromarray(out).save(OUT + ".tmp.png")
os.replace(OUT + ".tmp.png", OUT)

assert out[..., 3].max() == 255 and out[0, :, 3].any() and out[-1, :, 3].any()  # touches top and bottom: crop kept him whole
print(f"{out.shape[1]} x {out.shape[0]} px -> {os.path.normpath(OUT)}")
