"""Allied APC, Gate 2 Revision 2 (the rear ramp's blue panel): one before-and-after sheet, the Gate 2 model (commit 1ce011b,
APC_REV=1) against Revision 2 at identical camera, light, background and scale. The straight rear (facing up) and both rear
three-quarters (facing up-right, up-left): R 12 at the game camera, then normal gameplay scale (3 px a game px: PC 1440 x 900
and the iPhone 13's canvas; 4.5: the iPhone's device pixels) and a battle screenshot on the iPhone.

  python3 tools/blender/preview/apc_rev2_sheet.py <repo> <rev 1 dir> <rev 2 dir> <out.png> [--battle <iphone screenshot>]
    each rev dir: hi/ (dir5_nw, dir6_n, dir4_w with shadows, R 12), r4/ (the same at R 4)
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

a = sys.argv[1:]; repo, A, B, OUT = a[0], a[1], a[2], a[3]
BATTLE = a[a.index('--battle') + 1] if '--battle' in a else None
BG, FG, DIM = (22, 23, 26), (236, 236, 236), (165, 165, 170)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
VIEWS = [('dir5_nw', 'straight rear (facing up)'), ('dir6_n', 'rear 3/4 (facing up-right)'), ('dir4_w', 'rear 3/4 (facing up-left)')]

def load(path, shadow=True):
    v = Image.open(path).convert('RGBA'); o = Image.new('RGBA', v.size, (0, 0, 0, 0)); sp = path[:-4] + '_shadow.png'
    if shadow and os.path.exists(sp): o.putalpha(Image.open(sp).getchannel('A').point(lambda x: int(x * 0.8)))
    o.alpha_composite(v); bb = o.getbbox(); c = o.crop(bb); c.info['centre'] = (v.width // 2 - bb[0], v.height // 2 - bb[1]); return c
def scaled(im, k, res=Image.LANCZOS):
    o = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), res)
    c = im.info.get('centre', (0, 0)); o.info['centre'] = (round(c[0] * k), round(c[1] * k)); return o
def terrain(w, h, R):
    g = Image.open(os.path.join(repo, 'grounds/lakes/12.webp')).convert('RGBA').crop((760, 380, 1000, 600))
    g = g.resize((max(1, round(g.width * R / 4)), max(1, round(g.height * R / 4))), Image.LANCZOS); t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t
def on_ground(ims, R, gap=6, pad=3):
    up = max(i.info['centre'][1] for i in ims); dn = max(i.height - i.info['centre'][1] for i in ims); p = round(pad * R)
    W = sum(i.width for i in ims) + round(gap * R) * (len(ims) - 1) + 2 * p; H = up + dn + 2 * p
    c = terrain(W, H, R); x = p
    for i in ims: c.alpha_composite(i, (x, p + up - i.info['centre'][1])); x += i.width + round(gap * R)
    return c
def titled(im, title, sub=None, size=15):
    th = size + 12 + (17 if sub else 0); d0 = ImageDraw.Draw(Image.new('RGB', (1, 1)))
    w = max(im.width, int(d0.textlength(title, font=FB(size))) + 14, int(d0.textlength(sub, font=F(12))) + 14 if sub else 0)
    b = Image.new('RGB', (w, im.height + th), BG); b.paste(im.convert('RGB'), (0, th)); d = ImageDraw.Draw(b)
    d.text((6, 4), title, fill=FG, font=FB(size))
    if sub: d.text((6, size + 9), sub, fill=DIM, font=F(12))
    return b
def row(ims, gap=24):
    W = sum(i.width for i in ims) + gap * (len(ims) - 1); H = max(i.height for i in ims); r = Image.new('RGB', (W, H), BG); x = 0
    for i in ims: r.paste(i.convert('RGB'), (x, 0)); x += i.width + gap
    return r
def blue_share(im):
    x = np.asarray(im.convert('RGBA')).astype(int); op = x[..., 3] > 128
    return (op & (x[..., 2] > x[..., 0] + 40) & (x[..., 2] > x[..., 1] + 30)).sum() / max(1, op.sum())

rows = []
for res, R, k, note in (('hi', 12, 0.6, 'R 12 at the game camera (33.4 degrees, 45-degree world turn), shown x0.6'),
                        ('r4', 4, 3 / 4, 'Normal gameplay scale, 1:1: PC 1440 x 900 at normal zoom and the iPhone 13 canvas (3 px a game px)'),
                        ('r4', 4, 4.5 / 4, 'iPhone 13 normal zoom as the screen shows it (4.5 device px a game px)')):
    pair = []
    for d, nm in ((A, 'Before: Gate 2 (1ce011b)'), (B, 'After: Revision 2 (ramp panel)')):
        g = on_ground([scaled(load(os.path.join(d, res, v + '.png')), k) for v, _ in VIEWS], R * k / (R / 4) if res == 'r4' else R * k, gap=6)
        pair.append(titled(g, nm, '   '.join(t for _, t in VIEWS), 13))
    rows.append(titled(row(pair), note))
pair = []
for d, nm in ((A, 'Before'), (B, 'After')):
    g = on_ground([scaled(load(os.path.join(d, 'r4', v + '.png')), 3 / 4) for v, _ in VIEWS], 3, gap=6)
    shares = [blue_share(scaled(load(os.path.join(d, 'r4', v + '.png'), shadow=False), 3 / 4)) for v, _ in VIEWS]
    pair.append(titled(g.resize((g.width * 4, g.height * 4), Image.NEAREST), nm,
                       'Blue share of the picture: ' + ', '.join('%s %.1f%%' % (t.split(' (')[0], 100 * s) for (_, t), s in zip(VIEWS, shares)), 13))
rows.append(titled(row(pair), 'Normal gameplay scale (3 px a game px) enlarged x4, nearest: the pixels the game draws'))
if BATTLE:
    rows.append(titled(Image.open(BATTLE), 'In a battle, iPhone 13 at normal zoom (screenshot, device px)',
                       'Rows: facing up, up-right, up-left; each row: the Medium Tank (game-drawn), Before, After'))
W = max(r.width for r in rows) + 40; H = sum(r.height for r in rows) + 18 * len(rows) + 70
s = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(s)
d.text((20, 12), 'Allied APC - Gate 2 Revision 2: the rear ramp\'s blue panel, before and after', fill=FG, font=FB(24))
d.text((20, 44), 'A 4 x 2 game px panel of the masked Allied blue with a star on the ramp\'s upper part; seam, frame, door, roof height, gun and other markings unchanged.', fill=DIM, font=F(13))
y = 70
for r in rows: s.paste(r, (20, y)); y += r.height + 18
s.save(OUT); print('wrote', OUT, s.size)
