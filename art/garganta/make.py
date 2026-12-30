"""Draw the Garganta: a torn-open rift in the sky over the left of the banner.

Output public/sprites/garganta.png covers the whole banner art at 2 px per art square (320 x 126), transparent except
the rift, so it lines up with art/gastown/gastown-pixel-small.png (160 x 63) at twice its detail. It sits in the sky
between the left building and the clock tower, low enough to clear the banner's cropped top edge; squares much darker
than the sky (treetops, roofs) are left alone so they stay in front of it.

Inside: a black core, a deep-blue ring where the torn edge falls away, a pale lip, and hairline cracks off the lip.

Run:  python art/garganta/make.py
"""

import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, "..", "gastown", "gastown-pixel-small.png")
OUT = os.path.join(HERE, "..", "..", "public", "sprites", "garganta.png")
K = 2  # output pixels per art square
CX, CY, HW, HH = 28 * K, 10.5 * K, 11 * K, 2.8 * K  # rift centre, half-width, half-height (output px)
VOID, DEPTH, LIP, CRACK = (0, 0, 0), (14, 18, 40), (125, 135, 170), (95, 105, 140)

art = np.asarray(Image.open(ART).convert("RGB")).astype(int)
art = art.repeat(K, 0).repeat(K, 1)
H, W = art.shape[:2]
rng = np.random.default_rng(3)

# lens-shaped tear; top and bottom edges cut into irregular teeth, some wide, some thin
yy, xx = np.mgrid[0:H, 0:W]
u = (xx - CX) / HW
teeth = lambda: np.repeat(rng.choice([0, 1, 2, 3, 4, 5], W // 2 + 1, p=[0.25, 0.2, 0.2, 0.15, 0.12, 0.08]), 2)[None, :W]
jag_t, jag_b = teeth(), teeth()
jag_t = np.where(rng.random((1, W)) < 0.15, jag_t + 2, jag_t)  # the odd long fang
open_ = np.clip(1 - u**2, 0, None) ** 0.7
top = CY - HH * open_ - jag_t * open_
bot = CY + HH * open_ * 0.8 + jag_b * open_
void = (np.abs(u) < 1) & (yy >= np.floor(top)) & (yy <= np.ceil(bot)) & (open_ > 0.08)


def grow(m, n=1):
    for _ in range(n):
        g = m.copy()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            g |= np.roll(np.roll(m, dy, 0), dx, 1)
        m = g
    return m


core = ~grow(~void, 2) & void  # two px in from the edge
depth = void & ~core
lip = grow(void) & ~void

# hairline cracks: short random walks out of the lip into the sky
crack = np.zeros_like(void)
edge = np.argwhere(lip)
for y, x in edge[rng.choice(len(edge), 9, replace=False)]:
    dy, dx = int(np.sign(y - CY)) or 1, int(np.sign(x - CX)) or 1
    for _ in range(rng.integers(3, 8)):
        y, x = y + (dy if rng.random() < 0.6 else 0), x + (dx if rng.random() < 0.7 else 0)
        if 0 <= y < H and 0 <= x < W and not (void[y, x] or lip[y, x]):
            crack[y, x] = True

sky = art[0].mean(0).sum()  # top row = open sky
behind = art.sum(2) < sky - 45  # trees and roofs stay in front
out = np.zeros((H, W, 4), np.uint8)
for m, col in ((crack, CRACK), (lip, LIP), (depth, DEPTH), (core, VOID)):
    m = m & ~behind
    out[m, :3] = col
    out[m, 3] = 255
Image.fromarray(out).save(OUT + ".tmp.png")
os.replace(OUT + ".tmp.png", OUT)
Image.fromarray(np.where(out[..., 3:] > 0, out[..., :3], art).astype(np.uint8)).resize((W * 4, H * 4), Image.NEAREST).save(
    os.path.join(os.environ.get("PREVIEW_DIR", HERE), "garganta-preview.png")
)

assert out.shape[:2] == (63 * K, 160 * K)
assert (void & ~behind).sum() > 0.7 * void.sum(), "most of the rift is hidden behind trees"
print(f"{W}x{H}: void {void.sum()} px, lip {lip.sum()}, cracks {crack.sum()} -> {os.path.normpath(OUT)}")
