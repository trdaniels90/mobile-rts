"""The eight directions of a packed vehicle put together from its sheets as the game draws them (vehicle_compose.py, ground
shadows on), at the masters' R 4 on plain grass, 4 x 2 cells of 200 x 150 px: the regression reference's directions.png.
    python3 tools/blender/preview/directions_ref.py <repo> <type> [<out.png>]   (default tools/blender/reference/<type>/directions.png)
"""
import math, os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose
repo, typ = sys.argv[1], sys.argv[2]
out = sys.argv[3] if len(sys.argv) > 3 else os.path.join(repo, 'tools', 'blender', 'reference', typ, 'directions.png')
W, H = 200, 150; s = Image.new('RGBA', (W * 4, H * 2), (96, 108, 58, 255))
for k in range(8):
    im = compose(repo, typ, face=k * math.pi / 4, shadow=True); cx, cy = im.info['centre']
    s.alpha_composite(im, ((k % 4) * W + W // 2 - cx, (k // 4) * H + H // 2 + 10 - cy))
os.makedirs(os.path.dirname(out), exist_ok=True); s.convert('RGB').save(out); print('wrote', out)
