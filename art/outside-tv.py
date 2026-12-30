"""Give an Outside strip the broken-TV look the others have: greyscale, contrast, a wavy horizontal smear, red/blue pulled apart.

Run:  python art/outside-tv.py <source image> <out.webp> [target mean brightness, default 0.25]
"""

import os
import sys

import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
target = float(sys.argv[3]) if len(sys.argv) > 3 else 0.25
rng = np.random.default_rng(5)

g = np.asarray(Image.open(src).convert("L")).astype(float) / 255
g = np.clip((g * 0.85 - 0.5) * 1.15 + 0.5, 0, 1)
H, W = g.shape
# smooth noise per row -> each row slides sideways a little
n = np.interp(np.arange(H), np.linspace(0, H, H // 24 + 2), rng.normal(0, 1, H // 24 + 2))
shift = np.round(n * 2.5).astype(int)
g = np.stack([np.roll(row, s) for row, s in zip(g, shift)])
g *= target / g.mean()  # sit at the same brightness as the other strips
rgb = np.stack([np.roll(g, -2, axis=1), g, np.roll(g, 2, axis=1)], axis=2)  # red left, blue right
img = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8))
img.save(out + ".tmp.webp", quality=84)
os.replace(out + ".tmp.webp", out)

assert abs(np.clip(rgb, 0, 1).mean() - target) < 0.03
print(f"{W}x{H}, mean {rgb.mean():.3f} -> {out}")
