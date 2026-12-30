"""Extract every pixel of the Gastown banner into pixels.json, for future effects
(weather, lighting, interaction, pixel animation).

Format (compact, instead of one {x,y,r,g,b,a} object per pixel, which would be ~100 MB):
  { "width": W, "height": H,
    "palette": ["#rrggbb", ...],          # every distinct colour
    "pixels": [i, i, ...] }               # palette index per pixel, row by row: (x, y) -> pixels[y*W + x]

The art is drawn on a grid of roughly 12.5 screen pixels per art pixel (~159 x 63 art pixels).

Run:  python art/gastown/extract.py
"""

import json
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
img = Image.open(os.path.join(HERE, "gastown.png")).convert("RGB")
W, H = img.size
data = list(zip(*[iter(img.tobytes())] * 3))  # (r, g, b) per pixel, row by row

palette, index, pixels = [], {}, []
for rgb in data:
    if rgb not in index:
        index[rgb] = len(palette)
        palette.append("#%02x%02x%02x" % rgb)
    pixels.append(index[rgb])

out = os.path.join(HERE, "pixels.json")
with open(out + ".tmp", "w") as f:
    json.dump({"width": W, "height": H, "palette": palette, "pixels": pixels}, f, separators=(",", ":"))
os.replace(out + ".tmp", out)

# self-check: rebuilding from the json gives back the exact image
back = json.load(open(out))
assert back["width"] * back["height"] == len(back["pixels"]) == W * H
rgb = [tuple(int(back["palette"][i][k : k + 2], 16) for k in (1, 3, 5)) for i in back["pixels"]]
assert rgb == data, "round trip mismatch"
print(f"Extracted {W * H:,} pixels ({W}x{H}), {len(palette):,} colours -> {out} ({os.path.getsize(out) / 1e6:.1f} MB)")
