"""Gate 2 (initial model) review sheets for the Soviet Wheeled APC, `btr` (RA2 build), as the owner asked
(docs/vehicle-art-template.md; the brief: concept C "Scalloped Flanks", the locked Allied APC as the scale reference):
  A  model: front and rear three-quarter at the game camera (33.4 degrees, 45-degree world turn; R 12), true elevations,
     clay (untextured) views, the layers apart (hull with the wheels, weapon mount, gun), measured dimensions
  B  comparison with the locked Allied APC (its packed sheets, commit c73b941) and the Soviet Heavy Tank for the faction's
     red: the chassis alone against the APC's (true side elevation and game camera, silhouettes overlaid), one world scale
     enlarged, PC and iPhone 13 normal zoom at 1:1, iPhone device pixels, x3 inspection, battle screenshots
  C  checks: wheel separation at gameplay size, red-panel readability (share of the picture, every facing), the silhouette
     difference from the Allied APC (height, length, picture area at the game camera)
The approved vehicles are never changed: they come from their own packed sheets (vehicles/<type>/, vehicle_compose.py) or
from parts_render.py running their script unchanged (the APC's chassis).

  python3 tools/blender/preview/btr_gate2_sheet.py <repo> <in dir> <out dir>
    <in dir>: hi/ (btr_hd.py concept --hi), r4/ (btr_hd.py preview: 8 directions at R 4 with shadows), insp/ (parts_render.py
      --hi: elev_front, elev_rear, elev_side, elev_top, clay_e, clay_n, clay_side, clay_front, hull_e, turret_e, barrel_e,
      mount_e, chassis_side, chassis_e, chassis_front), apc_chassis/ (parts_render.py tools/blender/apc_hd.py --hi:
      chassis_side, chassis_e, chassis_front, elev_side, elev_front), battle/ (scene_pair.js --as btr --refs apc,htank:
      norm-pc.png, norm-iphone.png), dims.txt
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

a = sys.argv[1:]; repo, IN, OUT = a[0], a[1], a[2]
os.makedirs(OUT, exist_ok=True)
NAME = 'Soviet Wheeled APC (btr)'
BG, FG, DIM, PANEL = (22, 23, 26), (236, 236, 236), (165, 165, 170), (40, 42, 48)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
FM = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', n)
P = lambda *p: os.path.join(IN, *p)
DIRS = [(0, 'dir0_e', 'down-right'), (1, 'dir1_se', 'down'), (2, 'dir2_s', 'down-left'), (3, 'dir3_sw', 'left'),
        (4, 'dir4_w', 'up-left'), (5, 'dir5_nw', 'up'), (6, 'dir6_n', 'up-right'), (7, 'dir7_ne', 'right')]
FACE = {i: i * math.pi / 4 for i in range(8)}
REFS = [('apc', 'Allied APC (locked)'), ('htank', 'Heavy Tank (Soviet red)')]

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
def panel(im, w, h, bg=PANEL, k=None):
    c = Image.new('RGB', (w, h), bg); k = k or min((w - 8) / im.width, (h - 8) / im.height)
    im2 = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    c.paste(im2.convert('RGB'), ((w - im2.width) // 2, (h - im2.height) // 2), im2 if im2.mode == 'RGBA' else None); return c
def rgba_on(im, bg):
    c = Image.new('RGBA', im.size, bg + (255,)); c.alpha_composite(im); return c
def text_block(lines, w, title, size=14, mono=False):
    t = Image.new('RGB', (w, 22 * len(lines) + 12), BG); d = ImageDraw.Draw(t)
    for k, line in enumerate(lines): d.text((6, 6 + 22 * k), line, fill=FG, font=FM(size) if mono else F(size))
    return titled(t, title)
def team_share(im, red=True):
    """Share of the vehicle's opaque pixels that read as team colour (strongly red, or strongly blue)."""
    x = np.asarray(im.convert('RGBA')).astype(int); op = x[..., 3] > 128
    t = op & ((x[..., 0] > x[..., 1] + 60) & (x[..., 0] > x[..., 2] + 50) if red else (x[..., 2] > x[..., 0] + 40) & (x[..., 2] > x[..., 1] + 30))
    return t.sum() / max(1, op.sum())
def area(im):
    return int((np.asarray(im.getchannel('A')) > 128).sum())
def extent(im):   # (width, height) of the opaque picture, px
    bb = im.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox(); return bb[2] - bb[0], bb[3] - bb[1]

dims = open(P('dims.txt')).read().strip().split('\n') if os.path.exists(P('dims.txt')) else []
hi = {n: load(P('hi', n + '.png')) for n in ('dir0_e', 'dir6_n', 'dir4_w', 'dir3_sw', 'dir1_se', 'dir5_nw') if os.path.exists(P('hi', n + '.png'))}
r4 = {i: load(P('r4', n + '.png')) for i, n, _ in DIRS}
r4v = {i: load(P('r4', n + '.png'), shadow=False) for i, n, _ in DIRS}   # (the vehicle alone: measurements)

# ---- A: model ---------------------------------------------------------------------------------------------------------
rA = [row([titled(on_ground([hi[n]], 12, pad=3), t) for n, t in (('dir0_e', 'Front three-quarter (game camera, facing down-right)'),
                                                                    ('dir6_n', 'Rear three-quarter (facing up-right)'),
                                                                    ('dir4_w', 'Rear three-quarter, other side (facing up-left)'))])]
el = [load(P('insp', n + '.png'), shadow=False) for n in ('elev_front', 'elev_rear', 'elev_side', 'elev_top')]
kel = min(min(340 / i.width, 280 / i.height) for i in el)                    # (one scale for all four)
rA.append(row([titled(panel(rgba_on(i, PANEL), w, 300, k=kel), t) for i, w, t in
               zip(el, (260, 260, 560, 560), ('Front elevation', 'Rear elevation', 'Side elevation (left)', 'Top (front to the right)'))]))
cl = [load(P('insp', n + '.png'), shadow=False) for n in ('clay_e', 'clay_n', 'clay_side', 'clay_front')]
rA.append(row([titled(panel(rgba_on(i, (58, 60, 66)), w, 300, (58, 60, 66)), t) for i, w, t in
               zip(cl, (440, 440, 520, 260), ('Clay: front 3/4', 'Clay: rear 3/4', 'Clay: side', 'Clay: front'))]))
pa = [load(P('insp', n + '.png'), shadow=False) for n in ('hull_e', 'turret_e', 'barrel_e', 'mount_e')]
rA.append(row([titled(panel(rgba_on(i, PANEL), w, 300), t) for i, w, t in zip(pa, (520, 300, 300, 330),
               ('Layer "hull" (body, eight wheels, the mount\'s fixed collar)', 'Layer "turret": the mount (enlarged)', 'Layer "barrel": the gun, recoils (enlarged)', 'Mount + gun together (enlarged)'))]))
if dims: rA.append(text_block(dims, 1500, 'Dimensions (measured from the model)'))
stack(rA, NAME + ' - Gate 2: A. model', 'Original Blender model (tools/blender/btr_hd.py), concept C "Scalloped Flanks"; the standard camera and light (R 12). Elevations turn the camera with its light rig: inspection views, not game views.', os.path.join(OUT, 'A_model.png'))

# ---- B: comparison with the locked Allied APC --------------------------------------------------------------------------
ref = {t: {i: compose(repo, t, FACE[i], shadow=True) for i in range(8)} for t, _ in REFS}
refv = {t: {i: compose(repo, t, FACE[i]) for i in range(8)} for t, _ in REFS}
def sil(im, col=(12, 12, 14), alpha=255):
    a_ = im.getchannel('A').point(lambda v: alpha if v > 100 else 0); o = Image.new('RGBA', im.size, col + (0,)); o.putalpha(a_)
    o.info['centre'] = im.info.get('centre', (im.width // 2, im.height // 2)); return o
def overlay(a_, b_, ca=(225, 70, 60), cb=(70, 140, 235)):
    """Two silhouettes on one ground point (bottom centre of each), a red, b blue, both translucent."""
    W = max(a_.width, b_.width) + 20; H = max(a_.height, b_.height) + 20; c = Image.new('RGBA', (W, H), (235, 235, 232, 255))
    for im, col in ((b_, cb), (a_, ca)): c.alpha_composite(sil(im, col, 150), ((W - im.width) // 2, H - 10 - im.height))
    return c
# the chassis alone: true side elevation and game camera, at one scale (both R 12, parts_render.py)
bt_cs, ap_cs = load(P('insp', 'chassis_side.png'), shadow=False), load(P('apc_chassis', 'chassis_side.png'), shadow=False)
bt_ce, ap_ce = load(P('insp', 'chassis_e.png'), shadow=False), load(P('apc_chassis', 'chassis_e.png'), shadow=False)
bt_cf, ap_cf = load(P('insp', 'chassis_front.png'), shadow=False), load(P('apc_chassis', 'chassis_front.png'), shadow=False)
k = 0.62
ch = on_ground([scaled(ap_cs, k), scaled(bt_cs, k)], 12 * k, gap=4, ground=(58, 60, 66))
rB = [row([titled(labels(ch, ch.info['xs'], ['Allied APC chassis (locked; turret and gun off)', 'Soviet btr chassis (Gate 2)']), 'Chassis alone, true side elevation, one scale',
                  'Both from parts_render.py (the APC\'s script run unchanged). Hull layer only: the mounts and guns left off.'),
           titled(overlay(scaled(bt_cs, k), scaled(ap_cs, k)), 'Side silhouettes overlaid', 'red btr, blue Allied APC, on one ground point'),
           titled(overlay(scaled(bt_cf, k), scaled(ap_cf, k)), 'Front silhouettes', 'red btr, blue APC')])]
ch2 = on_ground([scaled(ap_ce, k), scaled(bt_ce, k)], 12 * k, gap=4, ground=(58, 60, 66))
rB.append(row([titled(labels(ch2, ch2.info['xs'], ['Allied APC chassis', 'btr chassis']), 'Chassis alone at the game camera (facing down-right), one scale'),
               titled(overlay(scaled(r4v[0], 1.6), scaled(refv['apc'][0], 1.6)), 'Whole vehicles at the game camera, overlaid', 'facing down-right; red btr, blue APC'),
               titled(overlay(scaled(r4v[3], 1.6), scaled(refv['apc'][3], 1.6)), 'Facing left', 'red btr, blue APC')]))
SET = (0, 3, 1, 6)
def trio(i, k):   # Allied APC, btr, Heavy Tank at facing i, scaled k from R 4
    return [scaled(ref['apc'][i], k), scaled(r4[i], k), scaled(ref['htank'][i], k)]
NM = ['Allied APC', 'btr (Gate 2)', 'Heavy Tank']
g = on_ground(sum((trio(i, 2.0) for i in SET), []), 8, gap=5)
rB.append(titled(labels(g, g.info['xs'], NM * len(SET), 12), 'One world scale, the R 4 masters x2: facing down-right, left, down, up-right',
                 'Allied APC (locked, c73b941) and Heavy Tank from their packed sheets; the btr from its R 4 preview (same camera, light and finishing).'))
for spx, nm in ((3, 'Actual PC gameplay size: 1440 x 900 at 1x, normal zoom (3 screen px a game px), 1:1 pixels'),
                (3, 'Actual iPhone 13 gameplay size: normal zoom (3 canvas px a game px), 1:1 canvas pixels'),
                (4.5, 'iPhone 13 normal zoom as the screen shows it (4.5 device px a game px)')):
    g = on_ground(sum((trio(i, spx / 4) for i in SET), []), spx, gap=6)
    rB.append(titled(g, nm, 'Each group: Allied APC, btr, Heavy Tank'))
g3 = on_ground(sum((trio(i, 3 / 4) for i in SET), []), 3, gap=6)
rB.append(titled(scaled(g3, 3, Image.NEAREST), 'Normal zoom (3 px a game px) enlarged x3, nearest: to inspect the pixels'))
if os.path.exists(P('battle', 'norm-pc.png')):
    rB.append(row([titled(Image.open(P('battle', 'norm-pc.png')), 'In a battle, PC 1440 x 900, normal zoom (screenshot)', 'Each row: Allied APC, Heavy Tank (game-drawn), then the btr'),
                   titled(Image.open(P('battle', 'norm-iphone.png')), 'In a battle, iPhone 13, normal zoom (screenshot, device px)')]))
stack(rB, NAME + ' - Gate 2: B. comparison with the locked Allied APC', 'The approved vehicles are not changed: drawn from their packed sheets (vehicle_compose.py), by the game itself (battle), or by their unchanged script (chassis).', os.path.join(OUT, 'B_compare.png'))

# ---- C: the brief's checks --------------------------------------------------------------------------------------------
rC = []
# wheel separation: the profile and the three-quarters at normal zoom (3 px a game px) x6 nearest, the R 12 profile
wh = []
for i in (3, 0, 2, 7):
    im = scaled(r4[i], 3 / 4); cc = rgba_on(im, (96, 108, 58))
    wh.append(titled(cc.resize((cc.width * 5, cc.height * 5), Image.NEAREST), 'facing ' + DIRS[i][2], size=13))
rC.append(titled(row(wh, 8), 'Wheel separation at normal zoom (3 px a game px), x5 nearest',
                 'Four tyres a side, 1.85 game px radius; edge to edge 1.8 / 2.05 / 1.8 game px; armour bridges between the arches 1.6 / 1.85 / 1.6 game px at the top.'))
rC.append(row([titled(on_ground([hi['dir3_sw']], 12, pad=2), 'R 12 profile (facing left): four open arches, a bridge between each pair', size=13),
               titled(on_ground([hi['dir1_se']], 12, pad=2), 'R 12, facing down: the bow', size=13)]))
# red panels: every facing at normal zoom, shares
k3 = [scaled(r4[i], 3 / 4) for i, _, _ in DIRS]
g = on_ground(k3, 3, gap=5)
shares = [team_share(scaled(r4v[i], 3 / 4)) for i, _, _ in DIRS]
rs = ['%s %.0f%%' % (t, 100 * s) for (_, _, t), s in zip(DIRS, shares)]
rC.append(titled(scaled(g, 4, Image.NEAREST), 'Red shoulder panels at normal zoom (3 px a game px), shown x4 nearest: all eight directions',
                 'Red share of the btr\'s pixels at 3 px a game px: ' + ', '.join(rs)
                 + '  (Heavy Tank %.0f%% red, Allied APC %.0f%% blue, facing down-right)' % (100 * team_share(scaled(refv['htank'][0], 3 / 4)), 100 * team_share(scaled(refv['apc'][0], 3 / 4), red=False))))
gi = on_ground([scaled(r4[i], 1.5 / 4) for i, _, _ in DIRS], 1.5, gap=5)
rC.append(titled(scaled(gi, 6, Image.NEAREST), 'At the iPhone\'s CSS size (1.5 px a game px), x6 nearest: the smallest the red must still read'))
# silhouette difference from the Allied APC at the game camera
rows_ = ['Picture at the game camera (R 4 masters, vehicle only, px at 4 a game px):']
for i, _, t in DIRS:
    bw, bh = extent(r4v[i]); aw, ah = extent(refv['apc'][i]); ba, aa = area(r4v[i]), area(refv['apc'][i])
    rows_.append('  facing %-10s btr %3d x %3d   APC %3d x %3d   width %+4.0f%%  height %+4.0f%%  area %+4.0f%%'
                 % (t, bw, bh, aw, ah, 100 * (bw / aw - 1), 100 * (bh / ah - 1), 100 * (ba / aa - 1)))
rC.append(row([text_block(rows_, 980, 'Silhouette against the Allied APC', mono=True),
               titled(overlay(scaled(r4v[0], 2), scaled(refv['apc'][0], 2)), 'Facing down-right (x2)', 'red btr, blue APC'),
               titled(overlay(scaled(r4v[2], 2), scaled(refv['apc'][2], 2)), 'Facing down-left (x2)', 'red btr, blue APC')]))
stack(rC, NAME + ' - Gate 2: C. checks (wheels, red panels, silhouette)', 'Measured on the R 4 masters as the game draws them; the comparison vehicles from their packed sheets.', os.path.join(OUT, 'C_checks.png'))
print('red share by facing:', ['%.3f' % s for s in shares])
for line in rows_: print(line)
