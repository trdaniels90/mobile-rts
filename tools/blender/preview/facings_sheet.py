"""Every facing of a packed vehicle (vehicles/<type>/), put together from its sheets exactly as the game draws them
(vehicle_compose.py: hull, turret and guns in art.js's order, the ground shadows), on Red Horizon terrain, with its build-menu
picture. Made for the Soviet Mammoth Tank's Gate 4 (production) review.
    python3 tools/blender/preview/facings_sheet.py <repo> <type> <out.png> [--name "Soviet Mammoth Tank"] [--zoom 2] [--cols 8]
"""
import math, os, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose, manifest

a = sys.argv[1:]; repo, typ, out = a[0], a[1], a[2]
opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
NAME = opt('--name', typ); Z = float(opt('--zoom', 2)); COLS = int(opt('--cols', 8))
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
BG, FG, DIM = (22, 23, 26), (236, 236, 236), (165, 165, 170)
man = manifest(repo, typ); N, R = man['facings'], man['R']
ims = [compose(repo, typ, face=i * 2 * math.pi / N, shadow=True) for i in range(N)]
ims = [im.resize((round(im.width * Z), round(im.height * Z)), Image.LANCZOS) if Z != 1 else im for im in ims]
cw = max(i.width for i in ims) + 16; ch = max(i.height for i in ims) + 30
g = Image.open(os.path.join(repo, 'grounds/lakes/12.webp')).convert('RGBA').crop((760, 380, 1000, 600))
g = g.resize((round(g.width * R * Z), round(g.height * R * Z)), Image.LANCZOS)
rows = math.ceil(N / COLS); W = cw * COLS + 40; H = ch * rows + 110
cam = Image.open(os.path.join(repo, 'vehicles', typ, man['sheets']['cameo'])).convert('RGBA') if 'cameo' in man['sheets'] else None
o = Image.new('RGB', (W + (cam.width + 40 if cam else 0), max(H, (cam.height + 140) if cam else 0)), BG); d = ImageDraw.Draw(o)
d.text((20, 14), '%s - all %d production facings, from the packed sheets as the game draws them' % (NAME, N), fill=FG, font=FB(22))
d.text((20, 46), 'Hull, turret and both gun layers put together in art.js\'s order with the ground shadows; the 4x masters shown at %gx (%g px a game px); facing i = i x 360/%d degrees (0 = down-right)' % (Z, R * Z, N), fill=DIM, font=F(13))
for i, im in enumerate(ims):
    x0, y0 = 20 + (i % COLS) * cw, 80 + (i // COLS) * ch
    t = Image.new('RGBA', (cw - 6, ch - 6))
    for yy in range(0, t.height, g.height):
        for xx in range(0, t.width, g.width): t.paste(g, (xx, yy))
    t.alpha_composite(im, ((t.width - im.width) // 2, (t.height - im.height) // 2 + 6)); o.paste(t.convert('RGB'), (x0, y0))
    d.text((x0 + 4, y0 + 2), '%d' % i, fill=FG, font=FB(12))
if cam:
    x0 = W + 10; d.text((x0, 80), 'Build-menu picture (cameo.webp)', fill=FG, font=FB(14)); o.paste(cam.convert('RGB') if cam.mode != 'RGBA' else Image.alpha_composite(Image.new('RGBA', cam.size, BG + (255,)), cam).convert('RGB'), (x0, 104))
o.save(out); print('wrote', out, o.size)
