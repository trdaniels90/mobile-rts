#!/usr/bin/env python3
"""The V4 cliff face (Red_Horizon_V4_Cliff_Pack: cliff_v4.png, 1960 x 400, seamless left to right) made into the game's
cliff band, tpack/cliff_v4.js (TPACK_CLIFF_V4, RGB bytes as base64, like tpack/cliff.js):
- rows 300 and below are left out (grass and weeds at the foot: the crags' foot has its own);
- columns 900-1060 are left out (a smeared, streaky strip), the cut cross-faded over 40 px each side;
- resized to 588 x 96, the face's 4.9 x height repeat (look.js cliffRock3D), and toned 0.9 as the other bands
  (cliffRock3D lifts it).
    python3 -I tools/tpack/cliff_v4.py <cliff_v4.png> <repo>
"""
import sys, os, base64
import numpy as np
from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)[:300]
L, R, F = a[:, :900], a[:, 1060:], 40
w = np.linspace(0, 1, F)[None, :, None]
mid = L[:, -F:] * (1 - w) + R[:, :F] * w
b = np.concatenate([L[:, :-F], mid, R[:, F:]], axis=1)
im = Image.fromarray(np.clip(b, 0, 255).astype(np.uint8)).resize((588, 96), Image.LANCZOS)
band = np.clip(np.asarray(im).astype(float) * 0.9, 0, 255).astype(np.uint8)
b64 = base64.b64encode(band.tobytes()).decode()
out = os.path.join(sys.argv[2], 'tpack', 'cliff_v4.js')
open(out, 'w').write("'use strict';\n// The V4 cliff face (tools/tpack/cliff_v4.py): 588 x 96 RGB. Copper Bluffs only, for now (MAPS cliffTex).\nconst TPACK_CLIFF_V4 = { w: 588, h: 96, b64: '" + b64 + "' };\n")
Image.fromarray(band).save(os.path.join(sys.argv[2], 'tpack', 'cliff_v4_band.png'))
print(b.shape, '->', band.shape)
