"""Gate 2 (initial model) review sheets for the Allied APC (RA2 build), as the owner asked (docs/vehicle-art-template.md):
  A  model: front and rear three-quarter at the game camera (33.4 degrees, 45-degree world turn; R 12), true elevations,
     clay (untextured) views, the layers apart (hull, weapon mount, gun), measured dimensions
  B  comparison at one world scale with the approved Ranger, Light Tank and Medium Tank (their packed sheets): enlarged,
     PC normal zoom and iPhone 13 normal zoom at 1:1, silhouettes, battle screenshots on both devices
  C  checks the brief asked for: the blue panels at gameplay size (and their share of the picture), the short gun at
     gameplay size, the rear ramp from the rear three-quarter, the bulk against the Medium Tank at the game camera
The approved vehicles are never changed: they come from their own packed sheets (vehicles/<type>/, vehicle_compose.py).

  python3 tools/blender/preview/apc_gate2_sheet.py <repo> <in dir> <out dir>
    <in dir>: hi/ (apc_hd.py concept --hi), r4/ (apc_hd.py preview: 8 directions at R 4 with shadows), insp/ (parts_render.py
      --hi: elev_front, elev_rear, elev_side, elev_top, clay_e, clay_n, clay_side, clay_front, hull_e, turret_e, barrel_e,
      mount_e), battle/ (scene_pair.js --as apc --refs ranger,ltank,mtank: norm-pc.png, norm-iphone.png), dims.txt
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

a = sys.argv[1:]; repo, IN, OUT = a[0], a[1], a[2]
os.makedirs(OUT, exist_ok=True)
NAME = 'Allied APC'
BG, FG, DIM, PANEL = (22, 23, 26), (236, 236, 236), (165, 165, 170), (40, 42, 48)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
P = lambda *p: os.path.join(IN, *p)
DIRS = [(0, 'dir0_e', 'down-right'), (1, 'dir1_se', 'down'), (2, 'dir2_s', 'down-left'), (3, 'dir3_sw', 'left'),
        (4, 'dir4_w', 'up-left'), (5, 'dir5_nw', 'up'), (6, 'dir6_n', 'up-right'), (7, 'dir7_ne', 'right')]
FACE = {i: i * math.pi / 4 for i in range(8)}
REFS = [('ranger', 'Ranger'), ('ltank', 'Light Tank R2'), ('mtank', 'Medium Tank R7')]

def load(path, shadow=True, sh_alpha=0.8):
    """A render over its shadow layer, cropped; .info['centre'] = the unit's ground point."""
    v = Image.open(path).convert('RGBA'); o = Image.new('RGBA', v.size, (0, 0, 0, 0))
    sp = path[:-4] + '_shadow.png'
    if shadow and os.path.exists(sp): o.putalpha(Image.open(sp).getchannel('A').point(lambda x: int(x * sh_alpha)))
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
def on_ground(ims, R, gap=6, ground=True, pad=4):
    """Pictures side by side, their ground points level, gap game px apart, on Red Horizon terrain (or plain)."""
    up = max(i.info['centre'][1] for i in ims); dn = max(i.height - i.info['centre'][1] for i in ims); p = round(pad * R)
    W = sum(i.width for i in ims) + round(gap * R) * (len(ims) - 1) + 2 * p; H = up + dn + 2 * p
    c = terrain(W, H, R) if ground is True else Image.new('RGBA', (W, H), (ground if ground else PANEL) + (255,)); x = p; xs = []
    for i in ims: c.alpha_composite(i, (x, p + up - i.info['centre'][1])); xs.append(x + i.width // 2); x += i.width + round(gap * R)
    c.info['xs'] = xs; return c
def titled(im, title, sub=None, size=16):
    d0 = ImageDraw.Draw(Image.new('RGB', (1, 1))); th = size + 12 + (17 if sub else 0)
    w = max(im.width, int(d0.textlength(title, font=FB(size))) + 14, int(d0.textlength(sub, font=F(12))) + 14 if sub else 0)
    b = Image.new('RGB', (w, im.height + th), BG); b.paste(im.convert('RGB'), (0, th)); d = ImageDraw.Draw(b)
    d.text((6, 4), title, fill=FG, font=FB(size))
    if sub: d.text((6, size + 9), sub, fill=DIM, font=F(12))
    return b
def labels(im, xs, texts, size=13):
    b = Image.new('RGB', (im.width, im.height + size + 10), BG); b.paste(im.convert('RGB'), (0, 0)); d = ImageDraw.Draw(b)
    for x, t in zip(xs, texts): w = d.textlength(t, font=F(size)); d.text((x - w / 2, im.height + 3), t, fill=FG, font=F(size))
    return b
def row(ims, gap=14):
    W = sum(i.width for i in ims) + gap * (len(ims) - 1); H = max(i.height for i in ims); r = Image.new('RGB', (W, H), BG); x = 0
    for i in ims: r.paste(i.convert('RGB'), (x, 0)); x += i.width + gap
    return r
def stack(rows, title, sub, path, gap=18):
    W = max(r.width for r in rows) + 40; H = sum(r.height for r in rows) + gap * len(rows) + 70
    s = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(s); d.text((20, 12), title, fill=FG, font=FB(24)); d.text((20, 44), sub, fill=DIM, font=F(13))
    y = 70
    for r in rows: s.paste(r, (20, y)); y += r.height + gap
    s.save(path); print('wrote', path, s.size)
def panel(im, w, h, bg=PANEL):
    c = Image.new('RGB', (w, h), bg); k = min((w - 8) / im.width, (h - 8) / im.height)   # (small layers enlarged to fill)
    im2 = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    c.paste(im2.convert('RGB'), ((w - im2.width) // 2, (h - im2.height) // 2), im2 if im2.mode == 'RGBA' else None); return c
def rgba_on(im, bg):
    c = Image.new('RGBA', im.size, bg + (255,)); c.alpha_composite(im); return c
def blue_share(im):
    """Share of the vehicle's opaque pixels that read as team blue (strongly blue over red and green)."""
    x = np.asarray(im.convert('RGBA')).astype(int); op = x[..., 3] > 128
    b = op & (x[..., 2] > x[..., 0] + 40) & (x[..., 2] > x[..., 1] + 30)
    return b.sum() / max(1, op.sum())
def area(im):
    return int((np.asarray(im.getchannel('A')) > 128).sum())

dims = open(P('dims.txt')).read().strip().split('\n') if os.path.exists(P('dims.txt')) else []
hi = {n: load(P('hi', n + '.png')) for n in ('dir0_e', 'dir6_n', 'dir4_w', 'dir3_sw', 'dir1_se', 'dir5_nw') if os.path.exists(P('hi', n + '.png'))}
r4 = {i: load(P('r4', n + '.png')) for i, n, _ in DIRS}
r4v = {i: load(P('r4', n + '.png'), shadow=False) for i, n, _ in DIRS}   # (the vehicle alone: measurements)

# ---- A: model ---------------------------------------------------------------------------------------------------------
rA = [row([titled(on_ground([hi[n]], 12, pad=3), t) for n, t in (('dir0_e', 'Front three-quarter (game camera, facing down-right)'),
                                                                    ('dir6_n', 'Rear three-quarter (facing up-right)'),
                                                                    ('dir4_w', 'Rear three-quarter, other side (facing up-left)'))])]
el = [load(P('insp', n + '.png'), shadow=False) for n in ('elev_front', 'elev_rear', 'elev_side', 'elev_top')]
rA.append(row([titled(panel(rgba_on(i, PANEL), 360, 300), t) for i, t in zip(el, ('Front elevation', 'Rear elevation', 'Side elevation (left)', 'Top (front to the right)'))]))
cl = [load(P('insp', n + '.png'), shadow=False) for n in ('clay_e', 'clay_n', 'clay_side', 'clay_front')]
rA.append(row([titled(panel(rgba_on(i, (58, 60, 66)), 360, 300, (58, 60, 66)), t) for i, t in zip(cl, ('Clay: front 3/4', 'Clay: rear 3/4', 'Clay: side', 'Clay: front'))]))
pa = [load(P('insp', n + '.png'), shadow=False) for n in ('hull_e', 'turret_e', 'barrel_e', 'mount_e')]
rA.append(row([titled(panel(rgba_on(i, PANEL), w, 300), t) for i, w, t in zip(pa, (470, 300, 300, 330),
               ('Layer "hull" (chassis, tracks, roof, the mount\'s fixed collar)', 'Layer "turret": the weapon mount (enlarged)', 'Layer "barrel": the gun, recoils (enlarged)', 'Mount + gun together (enlarged)'))]))
if dims:
    t = Image.new('RGB', (1300, 22 * len(dims) + 12), BG); d = ImageDraw.Draw(t)
    for k, line in enumerate(dims): d.text((6, 6 + 22 * k), line, fill=FG, font=F(14))
    rA.append(titled(t, 'Dimensions (measured from the model)'))
stack(rA, NAME + ' - Gate 2: A. model', 'Original Blender model (tools/blender/apc_hd.py), the standard camera and light (R 12). Elevations turn the camera with its light rig: inspection views, not game views.', os.path.join(OUT, 'A_model.png'))

# ---- B: comparison at one world scale ----------------------------------------------------------------------------------
ref = {t: {i: compose(repo, t, FACE[i], shadow=True) for i in range(8)} for t, _ in REFS}
refv = {t: {i: compose(repo, t, FACE[i]) for i in range(8)} for t, _ in REFS}
SET = (0, 3, 1, 6)
def trio(i, k):   # Ranger, Light Tank, APC, Medium Tank at facing i, scaled k from R 4
    return [scaled(ref['ranger'][i], k), scaled(ref['ltank'][i], k), scaled(r4[i], k), scaled(ref['mtank'][i], k)]
NM = ['Ranger', 'Light Tank', 'APC (Gate 2)', 'Medium Tank']
items = sum((trio(i, 2.0) for i in SET), [])
g = on_ground(items, 8, gap=5)
rB = [titled(labels(g, g.info['xs'], NM * len(SET), 12), 'One world scale, the R 4 masters x2: facing down-right, left, down, up-right',
             'Ranger, Light Tank R2, Medium Tank R7 from their packed sheets; the APC from its R 4 preview (same camera, light and finishing).')]
for spx, nm in ((3, 'Actual PC gameplay size: 1440 x 900 at 1x, normal zoom (3 screen px a game px), 1:1 pixels'),
                (3, 'Actual iPhone 13 gameplay size: normal zoom (3 canvas px a game px), 1:1 canvas pixels'),
                (4.5, 'iPhone 13 normal zoom as the screen shows it (4.5 device px a game px)')):
    g = on_ground(sum((trio(i, spx / 4) for i in SET), []), spx, gap=6)
    rB.append(titled(g, nm, 'Each group: Ranger, Light Tank, APC, Medium Tank'))
g3 = on_ground(sum((trio(i, 3 / 4) for i in SET), []), 3, gap=6)
rB.append(titled(scaled(g3, 3, Image.NEAREST), 'Normal zoom (3 px a game px) enlarged x3, nearest: to inspect the pixels'))
def sil(im, col=(12, 12, 14)):
    a_ = im.getchannel('A').point(lambda v: 255 if v > 100 else 0); o = Image.new('RGBA', im.size, col + (0,)); o.putalpha(a_); o.info['centre'] = im.info['centre']; return o
sl = sum(([sil(refv['ranger'][i]), sil(refv['ltank'][i]), sil(r4v[i]), sil(refv['mtank'][i])] for i in SET), [])
rB.append(titled(on_ground(sl, 4, gap=4, ground=(214, 214, 210)), 'Silhouettes at one scale (R 4): Ranger, Light Tank, APC, Medium Tank'))
if os.path.exists(P('battle', 'norm-pc.png')):
    rB.append(row([titled(Image.open(P('battle', 'norm-pc.png')), 'In a battle, PC 1440 x 900, normal zoom (screenshot)', 'Each row: Ranger, Light Tank, Medium Tank (game-drawn), then the APC'),
                   titled(Image.open(P('battle', 'norm-iphone.png')), 'In a battle, iPhone 13, normal zoom (screenshot, device px)')]))
stack(rB, NAME + ' - Gate 2: B. comparison', 'The approved vehicles are not changed: drawn from their packed sheets (vehicle_compose.py) or by the game itself (battle).', os.path.join(OUT, 'B_compare.png'))

# ---- C: the brief's checks --------------------------------------------------------------------------------------------
rC = []
k3 = [scaled(r4[i], 3 / 4) for i, _, _ in DIRS]
g = on_ground(k3, 3, gap=5)
shares = [blue_share(scaled(r4v[i], 3 / 4)) for i, _, _ in DIRS]
rC.append(titled(scaled(g, 4, Image.NEAREST), 'Blue panels at normal zoom (3 px a game px), shown x4 nearest: all eight directions',
                 'Blue share of the vehicle\'s pixels at 3 px a game px: ' + ', '.join('%s %.0f%%' % (t, 100 * s) for (_, _, t), s in zip(DIRS, shares))
                 + '  (Ranger %.0f%%, Light Tank %.0f%%, Medium Tank %.0f%%, facing down-right)'
                 % tuple(100 * blue_share(scaled(refv[t][0], 3 / 4)) for t, _ in REFS)))
# the gun: the mount's corner of the picture at 3 px a game px (x6) for four facings, and the R 12 close-up
gun = []
for i in (0, 1, 3, 7):
    im = scaled(r4[i], 3 / 4); c = im.info['centre']; box = (max(0, c[0] - 30), max(0, c[1] - 52), min(im.width, c[0] + 30), max(1, c[1] - 6))
    cc = rgba_on(im.crop(box), (96, 108, 58)); gun.append(titled(cc.resize((cc.width * 6, cc.height * 6), Image.NEAREST), 'facing ' + DIRS[i][2], size=13))
raw = Image.open(P('hi', 'dir0_e.png')).convert('RGBA'); bb = raw.getbbox(); cx = (bb[0] + bb[2]) // 2
mount_hi = rgba_on(raw.crop((cx - 150, bb[1] - 10, cx + 170, bb[1] + 170)), (96, 108, 58))
rC.append(row([titled(row(gun, 8), 'The short machine gun at normal zoom (3 px a game px), x6 nearest', 'Barrel 0.7 game px across (2 px at normal zoom) with a lit top edge.'),
               titled(mount_hi, 'R 12 close-up: mount, shield, gun')]))
# the rear ramp
ramp = [titled(on_ground([hi[n]], 12, pad=2), t, size=13) for n, t in (('dir6_n', 'R 12, facing up-right'), ('dir5_nw', 'R 12, facing up'), ('dir4_w', 'R 12, facing up-left'))]
g = on_ground([scaled(r4[i], 3 / 4) for i in (6, 5, 4)], 3, gap=5)
rC.append(row(ramp + [titled(scaled(g, 4, Image.NEAREST), 'Rear facings at normal zoom (3 px), x4 nearest', size=13)]))
# bulk at the game camera: the APC's picture area against the Medium Tank's and the Light Tank's at each facing
rows_ = ['Picture area at the game camera (R 4 masters, opaque px, vehicle only):']
for i, _, t in DIRS:
    ap, mt, lt = area(r4v[i]), area(refv['mtank'][i]), area(refv['ltank'][i])
    rows_.append('  facing %-10s APC %6d   Medium Tank %6d (APC %3.0f%%)   Light Tank %6d (APC %3.0f%%)' % (t, ap, mt, 100 * ap / mt, lt, 100 * ap / lt))
tb = Image.new('RGB', (1100, 22 * len(rows_) + 12), BG); d = ImageDraw.Draw(tb)
for k, line in enumerate(rows_): d.text((6, 6 + 22 * k), line, fill=FG, font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', 14))
g = on_ground([scaled(r4[i], 1.5) for i in (0, 2)] + [scaled(ref['mtank'][i], 1.5) for i in (0, 2)], 6, gap=6)
rC.append(row([titled(tb, 'Bulk beside the Medium Tank (the 8.9 game px troop roof kept)'), titled(g, 'APC and Medium Tank, facing down-right and down-left (R 4 x1.5)')]))
stack(rC, NAME + ' - Gate 2: C. checks (blue, gun, ramp, bulk)', 'Measured on the R 4 masters as the game draws them; the comparison vehicles from their packed sheets.', os.path.join(OUT, 'C_checks.png'))
print('blue share by facing:', ['%.3f' % s for s in shares])
for i, _, t in DIRS: print('area', t, area(r4v[i]), 'mtank', area(refv['mtank'][i]), 'ltank', area(refv['ltank'][i]))
