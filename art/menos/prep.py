"""Prepare the hidden figure for the banner's hidden blue world: public/sprites/menos.png (128 x 128).

The source (menos-source.png, true 128 x 128 pixel art) is near-black on a near-black night, so in ascii only the mask
showed. This lifts the darks slightly and keeps the eyes red.

Run:  python art/menos/prep.py
"""

import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "sprites", "menos.png")
LIFT, TOP = 8, 90  # darkest pixel -> LIFT, brightest -> TOP (0..255); mask kept below pure white so he sits in the night like the street does
EYES = (255, 36, 36)

a = np.asarray(Image.open(os.path.join(HERE, "menos-source.png")).convert("RGBA")).astype(float)
solid = a[..., 3] > 128
rgb = a[..., :3]
red = (rgb[..., 0] > rgb[..., 2] + 60)  # keep the eyes their own colour
rgb = np.where(red[..., None], EYES, LIFT + (rgb / 255) * (TOP - LIFT))  # linear: body stays dark, mask stays bright

out = np.zeros_like(a)
out[..., :3] = rgb
out[solid, 3] = 255
Image.fromarray(out.astype(np.uint8)).save(OUT + ".tmp.png")
os.replace(OUT + ".tmp.png", OUT)

assert solid.sum() == 6553, solid.sum()  # the true sprite
print(f"{solid.sum()} px -> {os.path.normpath(OUT)}")
