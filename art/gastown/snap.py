"""Turn the Gastown banner into true pixel art: one colour per grid square.

The source only looks like pixel art (soft, slightly uneven ~12.5 px blocks, ~10k colours), so no grid fits it.
This snaps it to the best-fitting grid (12.52 px, 160 x 63 squares): each square takes the median colour of its
inner part (skipping the blended edges between blocks).

  art/gastown/gastown-pixel-small.png   the true art, 160 x 63, one pixel per square
  public/photos/gastown-pixel.png       scaled back to 1999 x 787 for the site

Run:  python art/gastown/snap.py
"""

import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
P, OX, OY = 12.52, 8.35 - 12.52, 0.0  # grid fitted to the art; first column is partial

a = np.asarray(Image.open(os.path.join(HERE, "gastown.png")).convert("RGB")).astype(float)
H, W = a.shape[:2]
cols, rows = int(np.ceil((W - OX) / P)), int(np.ceil((H - OY) / P))
xe = np.clip(np.round(OX + np.arange(cols + 1) * P).astype(int), 0, W)
ye = np.clip(np.round(OY + np.arange(rows + 1) * P).astype(int), 0, H)

small = np.zeros((rows, cols, 3), np.uint8)
for r in range(rows):
    for c in range(cols):
        x0, x1, y0, y1 = xe[c], xe[c + 1], ye[r], ye[r + 1]
        ix, iy = (x1 - x0) // 4, (y1 - y0) // 4  # inner part: drop a quarter on each side where blocks blend
        blk = a[y0 + iy : y1 - iy or None, x0 + ix : x1 - ix or None].reshape(-1, 3)
        if not len(blk):
            blk = a[y0:y1, x0:x1].reshape(-1, 3)
        small[r, c] = np.median(blk, 0)

big = np.zeros((H, W, 3), np.uint8)
for r in range(rows):
    for c in range(cols):
        big[ye[r] : ye[r + 1], xe[c] : xe[c + 1]] = small[r, c]

out_small = os.path.join(HERE, "gastown-pixel-small.png")
out_big = os.path.join(HERE, "..", "..", "public", "photos", "gastown-pixel.png")
for img, out in ((small, out_small), (big, out_big)):
    Image.fromarray(img).save(out + ".tmp.png", optimize=True)
    os.replace(out + ".tmp.png", out)

# self-check: every square really is a single colour
chk = np.asarray(Image.open(out_big))
for r in range(rows):
    for c in range(cols):
        blk = chk[ye[r] : ye[r + 1], xe[c] : xe[c + 1]].reshape(-1, 3)
        assert len(blk) == 0 or (blk == blk[0]).all(), (r, c)
print(f"{cols} x {rows} squares, {len(np.unique(small.reshape(-1, 3), axis=0))} colours, mean change {np.abs(big - a).mean():.2f}/255")
print(f"-> {os.path.normpath(out_small)}, {os.path.normpath(out_big)} ({os.path.getsize(out_big) // 1024} KB)")
