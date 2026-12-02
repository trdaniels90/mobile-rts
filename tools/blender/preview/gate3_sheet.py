"""Gate 3 (eight directions) sheets for a new vehicle, lightweight: from its R 4 renders (the native 4x masters' scale: the
vehicle script's preview views, dir<k>_<name>.png with _shadow.png), no browser. Made for the Soviet Mammoth Tank.

  python3 tools/blender/preview/gate3_sheet.py <repo> <R4 dir> <out dir> [--ref htank] [--name "Soviet Mammoth Tank"]
      [--battle "<label>=<png>;<label>=<png>..."] [--layers <dir>] [--script <model script>] [--battle-note <text>]
  --ref takes several types, comma-separated (e.g. ranger,ltank,mtank): each direction then shows them all, then the vehicle.
  --script, --battle-note and --layers-note only change the sheets' captions (defaults: the Mammoth's). Layer renders made as
  production makes them (every other part present, unseen, casting): tools/blender/preview/prod_layers_render.py.
  Writes eight_directions.png (the eight close up at 8 px a game px on Red Horizon terrain, then all eight at the masters' own
  pixels) and gameplay_scale.png (each direction beside the approved reference vehicle from its packed sheets, at PC normal zoom
  and iPhone normal zoom as measured at Gate 2: PC 1440 x 900 at 1x, 3 screen px a game px; iPhone 13, a canvas of 3 px a game
  px stretched to 4.5 device px; scaled from the masters with Lanczos, an approximation of the game's own frame; --battle adds
  real in-game screenshots). --layers <dir>: h<k>, t<k>, g<k>, a<k> (hull, turret, guns alone, whole, parts_render.py) are put
  together in art.js's order (guns behind the turret when they point away from the camera, else in front) and compared with
  the whole render: a layering-check row (difference shown in magenta).
"""
import math, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageChops
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose, projection

a = sys.argv[1:]; repo, IN, OUT = a[0], a[1], a[2]
opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
REFS = opt('--ref', 'htank').split(','); NAME = opt('--name', 'Soviet Mammoth Tank')
RN = {'htank': 'Soviet Heavy Tank R2', 'mtank': 'Allied Medium Tank R7', 'ltank': 'Allied Light Tank R2', 'ranger': 'Allied Ranger', 'mammoth': 'Soviet Mammoth Tank', 'apc': 'Allied Tracked APC (locked)', 'btr': 'Soviet Wheeled APC'}
REFN = ', '.join(RN.get(r, r) for r in REFS); REF = REFS[0]
SCRIPT = opt('--script', 'tools/blender/mammoth_hd.py')
BNOTE = opt('--battle-note', 'Real in-game screenshot (Gate 2 Revision 2, the final geometry): Heavy Tank, Mammoth Revision 1, Mammoth Revision 2; device pixels, unscaled')
os.makedirs(OUT, exist_ok=True)
BG, FG, DIM = (22, 23, 26), (236, 236, 236), (165, 165, 170)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
D0 = ImageDraw.Draw(Image.new('RGB', (1, 1)))
NAMES = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
LABELS = ['down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right', 'right']

def whole(k):
    v = Image.open(os.path.join(IN, 'dir%d_%s.png' % (k, NAMES[k]))).convert('RGBA'); o = Image.new('RGBA', v.size, (0, 0, 0, 0))
    sp = os.path.join(IN, 'dir%d_%s_shadow.png' % (k, NAMES[k]))
    if os.path.exists(sp): o.putalpha(Image.open(sp).getchannel('A').point(lambda x: int(x * 0.8)))
    o.alpha_composite(v); bb = o.getbbox(); c = o.crop(bb); c.info['centre'] = (v.width // 2 - bb[0], v.height // 2 - bb[1]); return c
def scaled(im, k, res=Image.LANCZOS):
    o = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), res); c = im.info.get('centre', (0, 0))
    o.info['centre'] = (round(c[0] * k), round(c[1] * k)); return o
def terrain(w, h, R):
    g = Image.open(os.path.join(repo, 'grounds/lakes/12.webp')).convert('RGBA').crop((760, 380, 1000, 600))
    g = g.resize((max(1, round(g.width * R)), max(1, round(g.height * R))), Image.LANCZOS); t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t
def on_ground(ims, R, gap=5, pad=3):
    up = max(i.info['centre'][1] for i in ims); dn = max(i.height - i.info['centre'][1] for i in ims); p = round(pad * R)
    W = sum(i.width for i in ims) + round(gap * R) * (len(ims) - 1) + 2 * p; H = up + dn + 2 * p
    c = terrain(W, H, R); x = p
    for i in ims: c.alpha_composite(i, (x, p + up - i.info['centre'][1])); x += i.width + round(gap * R)
    return c
def titled(im, t, sub=None, size=15):
    th = size + 12 + (16 if sub else 0)
    w = max(im.width, int(D0.textlength(t, font=FB(size))) + 14, (int(D0.textlength(sub, font=F(12))) + 14) if sub else 0)
    b = Image.new('RGB', (w, im.height + th), BG); b.paste(im.convert('RGB'), (0, th)); d = ImageDraw.Draw(b)
    d.text((6, 4), t, fill=FG, font=FB(size))
    if sub: d.text((6, size + 9), sub, fill=DIM, font=F(12))
    return b
def row(ims, gap=12):
    H = max(i.height for i in ims); W = sum(i.width for i in ims) + gap * (len(ims) - 1); o = Image.new('RGB', (W, H), BG); x = 0
    for i in ims: o.paste(i.convert('RGB'), (x, 0)); x += i.width + gap
    return o
def stack(rows, title, sub, path, gap=18):
    W = max(max(r.width for r in rows), int(D0.textlength(title, font=FB(24))), int(D0.textlength(sub, font=F(14)))) + 40
    H = sum(r.height for r in rows) + gap * len(rows) + 80; o = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(o)
    d.text((20, 14), title, fill=FG, font=FB(24)); d.text((20, 48), sub, fill=DIM, font=F(14)); y = 80
    for r in rows: o.paste(r, (20, y)); y += r.height + gap
    o.save(path); print('wrote', path, o.size)
def cell(im, w, h, R):   # one picture centred on terrain in a fixed cell (ground point at a fixed place)
    c = terrain(w, h, R); cx, cy = im.info['centre']; c.alpha_composite(im, (w // 2 - cx, int(h * 0.58) - cy)); return c

# ---- 1. the eight directions -------------------------------------------------------------------------------------------------
ims = [whole(k) for k in range(8)]; R = 4
big = [scaled(i, 2) for i in ims]
W = max(i.width for i in big) + 24; H = max(i.height for i in big) + 24
cells = [titled(cell(b, W, H, R * 2), '%d. facing %s' % (k + 1, LABELS[k]), size=13) for k, b in enumerate(big)]
rows = [titled(row(cells[:4]), 'The eight game directions, close up: the 4x masters shown at 2x (8 px a game px), one scale'), row(cells[4:])]
Wn = max(i.width for i in ims) + 12; Hn = max(i.height for i in ims) + 12
rows.append(titled(row([cell(i, Wn, Hn, R) for i in ims], 6), 'At the masters\' own pixels (native 4x: 4 px a game px), left to right as above'))
LD = opt('--layers')
if LD:
    chk = []; worst = []
    for k in range(8):
        h = Image.open(os.path.join(LD, 'h%d.png' % k)).convert('RGBA'); t = Image.open(os.path.join(LD, 't%d.png' % k)).convert('RGBA')
        g = Image.open(os.path.join(LD, 'g%d.png' % k)).convert('RGBA'); w = Image.open(os.path.join(LD, 'a%d.png' % k)).convert('RGBA')
        f = k * math.pi / 4; front = projection(math.cos(f), math.sin(f))[1] > 0   # (art.js: toView(cos, sin)[1] > 0: guns drawn in front)
        c = h.copy()
        for L in ((t, g) if front else (g, t)): c.alpha_composite(L)
        bg = Image.new('RGBA', w.size, (60, 64, 70, 255)); A = bg.copy(); A.alpha_composite(w); B = bg.copy(); B.alpha_composite(c)
        dif = ImageChops.difference(A.convert('RGB'), B.convert('RGB')).convert('L'); m = dif.point(lambda v: 255 if v > 48 else 0)
        n = sum(1 for v in m.get_flattened_data() if v)
        worst.append((n, k))
        o = B.copy(); mag = Image.new('RGBA', w.size, (255, 0, 255, 255)); o.paste(mag, (0, 0), m)
        bb = w.getbbox(); o = o.crop(bb); chk.append(titled(o.resize((o.width * 2, o.height * 2), Image.NEAREST), '%s: guns %s the turret; %d px differ' % (LABELS[k], 'in front of' if front else 'behind', n), size=12))
    rows.append(titled(row(chk[:4]), 'Layering check: hull, turret and gun layers rendered alone and stacked in art.js\'s order, against the whole render',
                       opt('--layers-note', 'Magenta: pixels differing by more than 48 of 255 (lower-sample check renders; a stacked layer has no other part\'s shadow or occlusion on it)')))
    rows.append(row(chk[4:]))
    print('layer check (px differing, direction):', worst)
stack(rows, NAME + ' - Gate 3: eight directions' + opt('--title-note', ' (Revision 2)'), 'The approved camera (33.4 degrees, 45-degree turn), light and finishing; R 4 renders with shadows (%s).' % SCRIPT,
      os.path.join(OUT, 'eight_directions.png'))

# ---- 2. gameplay scale against the reference -------------------------------------------------------------------------------------
rows = []
for spx, name, up in ((3, 'PC normal zoom: 1440 x 900 at 1x, 3 screen px a game px', 1.0), (3, 'iPhone 13 normal zoom: canvas 3 px a game px, shown at the device\'s 4.5 px', 1.5)):
    cs = []
    for k in range(8):
        m = ims[k]
        pair = [scaled(compose(repo, r_, face=k * math.pi / 4, shadow=True), spx / 4) for r_ in REFS] + [scaled(m, spx / 4)]; g = on_ground(pair, spx)
        if up != 1: g = g.resize((round(g.width * up), round(g.height * up)), Image.BILINEAR)
        cs.append(titled(g, '%d. %s' % (k + 1, LABELS[k]), size=12))
    rows.append(titled(row(cs[:4], 10), name, 'In each: %s (approved sheets), then the %s. Scaled from the 4x masters (Lanczos): an approximation of the game\'s frame, actual size' % (REFN, NAME)))
    rows.append(row(cs[4:], 10))
bt = opt('--battle')
if bt:
    for p_ in bt.split(';'):
        lab, f = p_.split('=', 1); im = Image.open(f).convert('RGB')
        rows.append(titled(im, lab, BNOTE))
stack(rows, NAME + ' - Gate 3: gameplay scale against the approved ' + REFN, 'PC and iPhone normal zoom at the scales measured at Gate 2.', os.path.join(OUT, 'gameplay_scale.png'))
