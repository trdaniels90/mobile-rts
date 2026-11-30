"""Workflow step 7 of the vehicle standard (docs/vehicle-art-template.md): the eight-direction sheet for approval.
    python3 tools/blender/preview/eight_sheet.py <repo> <out.png> --hi <dir> --game <dir> [--ref mtank] [--name "Heavy Tank"] [--extra <png>:<title> ...]
--hi: the vehicle script's `preview --hi` output (8 directions, R 12); --game: `preview` at R 4 (the masters' scale).
Rows: the eight directions close up (one scale for all); then each direction beside the approved Medium Tank (its sheets) on
Red Horizon terrain at iPhone (3 screen px a game px) and PC (2) gameplay size, actual pixels; then any --extra pictures."""
import sys, os, math
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
from vehicle_compose import compose

a = sys.argv[1:]; repo, out = a[0], a[1]
opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
hi, game, ref = opt('--hi'), opt('--game'), opt('--ref', 'mtank')
extras = [a[i + 1].split(':', 1) for i, v in enumerate(a) if v == '--extra']

NAMES = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
BG, FG, GRASS, PAD, TH = (20, 20, 22), (236, 236, 236), (110, 122, 60, 255), 8, 20
def whole(d, k):   # a render over its shadow layer (alpha x 0.8, as the game draws it); .info['centre'] the ground point
    v = Image.open(os.path.join(d, 'dir%d_%s.png' % (k, NAMES[k]))).convert('RGBA')
    o = Image.new('RGBA', v.size, (0, 0, 0, 0)); sp = os.path.join(d, 'dir%d_%s_shadow.png' % (k, NAMES[k]))
    if os.path.exists(sp): o.putalpha(Image.open(sp).getchannel('A').point(lambda x: int(x * 0.8)))
    o.alpha_composite(v); bb = o.getbbox(); c = o.crop(bb); c.info['centre'] = (v.width // 2 - bb[0], v.height // 2 - bb[1]); return c
def terrain(w, h, R, ground=('grounds/lakes/12.webp', (760, 380, 1000, 600))):   # a baked ground sheet (1 px a game px) at R
    g = Image.open(os.path.join(repo, ground[0])).convert('RGBA').crop(ground[1]); g = g.resize((g.width * R, g.height * R), Image.LANCZOS)
    t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t
def panel(im, w, h, title, bg=GRASS, scale=None):
    k = scale or min(w / im.width, h / im.height)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    p = Image.new('RGBA', (w, h), bg); p.alpha_composite(im, ((w - im.width) // 2, (h - im.height) // 2))
    b = Image.new('RGB', (w, h + TH), BG); b.paste(p.convert('RGB'), (0, TH)); ImageDraw.Draw(b).text((5, 4), title, fill=FG); return b
def row(ims):
    W = sum(i.width for i in ims) + PAD * (len(ims) - 1); o = Image.new('RGB', (W, max(i.height for i in ims)), BG); x = 0
    for i in ims: o.paste(i, (x, 0)); x += i.width + PAD
    return o
LABELS = ['facing down-right', 'facing down', 'facing down-left', 'facing left', 'facing up-left', 'facing up', 'facing up-right', 'facing right']
rows = []
# 1. The eight directions close up, all at one scale (the game's order, as the concept sheet).
H8 = [whole(hi, k) for k in range(8)]
PW = 420; PH = 300; kk = min(min(PW / t.width, PH / t.height) for t in H8) * 0.92
for r in (0, 1):
    rows.append(row([panel(H8[k], PW, PH, '%d. %s (12 px a game px)' % (k + 1, LABELS[k]), scale=kk) for k in range(r * 4, r * 4 + 4)]))
W = rows[0].width
# 2. Beside the Medium Tank at gameplay size: each direction a pair on terrain (Medium Tank left), actual screen pixels.
def pair(k):
    m = compose(repo, ref, face=k * math.pi / 4, shadow=True); R = m.info['R']; v = whole(game, k)
    gap = 5 * R; up = max(m.info['centre'][1], v.info['centre'][1]); dn = max(m.height - m.info['centre'][1], v.height - v.info['centre'][1])
    s = terrain(gap * 3 + m.width + v.width, up + dn + 2 * gap, R)
    s.alpha_composite(m, (gap, gap + up - m.info['centre'][1])); s.alpha_composite(v, (2 * gap + m.width, gap + up - v.info['centre'][1]))
    return s, R
pairs = [pair(k) for k in range(8)]
for spx, name in ((3, 'iPhone, normal zoom: 3 screen px a game px'), (2, 'PC 1x, zoom 2: 2 screen px a game px')):
    ims = [s.resize((round(s.width * spx / R), round(s.height * spx / R)), Image.LANCZOS) for s, R in pairs]
    rows.append(row([panel(x, x.width, x.height, '%d' % (k + 1), scale=1) for k, x in enumerate(ims)]))
    lab = Image.new('RGB', (W, 16), BG); ImageDraw.Draw(lab).text((5, 2), 'Gameplay size, actual pixels, ' + name + ' - each pair: Medium Tank (approved), ' + opt('--name', 'Heavy Tank'), fill=FG)
    rows.insert(len(rows) - 1, lab)
# 3. Extras (checks).
for f, t in extras:
    im = Image.open(f).convert('RGBA'); k = min(1.0, W / im.width); rows.append(panel(im, round(im.width * k), round(im.height * k), t, scale=k))
Wt = max(r.width for r in rows); sheet = Image.new('RGB', (Wt, sum(r.height + PAD for r in rows)), BG); y = 0
for r in rows: sheet.paste(r, (0, y)); y += r.height + PAD
sheet.save(out); print('wrote', out, sheet.size)
