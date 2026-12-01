"""Gate 2 Revision 2 review sheets for the Allied Ranger (RA2 build), deliverables A-G as the owner asked, plus team colours:
  A  Revision 1 against the three Revision 2 armour variants (A olive control, B grey-green, C Allied grey), identical
     camera, light and scale
  B  the machine gun, Revision 1 against Revision 2, close up
  C  the eight directions of the preferred variant (B)
  D  variant B beside the approved Light Tank R2 and Medium Tank R7
  E  gameplay size, PC and iPhone 13, normal zoom and furthest zoom out (from the masters, and battle screenshots)
  F  visibility on grass, a dirt road, concrete and dark battlefield ground (battle screenshots, scene_pair.js)
  G  native 4x pixel crops (the R 4 masters' own pixels) and the PC-size pixels, Revision 1 against Revision 2
  T  team colours: variant B recoloured for every side's colours through its mask exactly as rhveh.js does, blue left
     outside the mask counted
The approved tanks are never changed: enlarged views from parts_render.py (their scripts unchanged), gameplay sizes from
their packed sheets.

  python3 tools/blender/preview/ranger_rev2_sheet.py <repo> <in dir> <rev1 dir> <out dir>
    <in dir>: A/, B/, C/ (each r4/ and hi/ from ranger_hd.py preview [--hi] with RG_MAT), B/r4/*_mask.png (mask mode),
      gun1/, gun2/ (parts_render.py turret+barrel: g, gs, gr), rev1mask/, battle/ (scene_pair.js shots: see F and E below)
    <rev1 dir>: the Revision 1 renders (gate2/renders: r4/, hi/, ref_lt/, ref_mt/)
"""
import os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

a = sys.argv[1:]; repo, IN, R1, OUT = a[0], a[1], a[2], a[3]
os.makedirs(OUT, exist_ok=True)
NAME = 'Allied Ranger'
BG, FG, DIM, PANEL = (22, 23, 26), (236, 236, 236), (165, 165, 170), (40, 42, 48)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
P = lambda *p: os.path.join(IN, *p)
DIRS = [(0, 'dir0_e', 'down-right'), (1, 'dir1_se', 'down'), (2, 'dir2_s', 'down-left'), (3, 'dir3_sw', 'left'),
        (4, 'dir4_w', 'up-left'), (5, 'dir5_nw', 'up'), (6, 'dir6_n', 'up-right'), (7, 'dir7_ne', 'right')]
FACE = {i: i * 3.14159265358979 / 4 for i in range(8)}
VARS = [('Revision 1', R1), ('Rev 2 A: olive (control)', P('A')), ('Rev 2 B: grey-green (preferred)', P('B')), ('Rev 2 C: Allied grey', P('C'))]

def load(path, shadow=True, sh_alpha=0.8):
    v = Image.open(path).convert('RGBA'); o = Image.new('RGBA', v.size, (0, 0, 0, 0))
    sp = path[:-4] + '_shadow.png'
    if shadow and os.path.exists(sp): o.putalpha(Image.open(sp).getchannel('A').point(lambda x: int(x * sh_alpha)))
    o.alpha_composite(v); bb = o.getbbox(); c = o.crop(bb); c.info['centre'] = (v.width // 2 - bb[0], v.height // 2 - bb[1]); return c
def scaled(im, k, res=Image.LANCZOS):
    o = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), res)
    c = im.info.get('centre', (0, 0)); o.info['centre'] = (round(c[0] * k), round(c[1] * k)); return o
def terrain(w, h, R, src=('grounds/lakes/12.webp', (760, 380, 1000, 600))):
    g = Image.open(os.path.join(repo, src[0])).convert('RGBA').crop(src[1])
    g = g.resize((max(1, round(g.width * R / 4)), max(1, round(g.height * R / 4))), Image.LANCZOS); t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t
def on_ground(ims, R, gap=6, ground=True, pad=4):
    up = max(i.info['centre'][1] for i in ims); dn = max(i.height - i.info['centre'][1] for i in ims); p = round(pad * R)
    W = sum(i.width for i in ims) + round(gap * R) * (len(ims) - 1) + 2 * p; H = up + dn + 2 * p
    c = terrain(W, H, R) if ground is True else Image.new('RGBA', (W, H), (ground if ground else PANEL) + (255,)); x = p; xs = []
    for i in ims: c.alpha_composite(i, (x, p + up - i.info['centre'][1])); xs.append(x + i.width // 2); x += i.width + round(gap * R)
    c.info['xs'] = xs; return c
def titled(im, title, sub=None, size=15):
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
def stack(rows, title, sub, name, gap=18):
    W = max(r.width for r in rows) + 40; H = sum(r.height for r in rows) + gap * len(rows) + 70
    s = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(s); d.text((20, 12), title, fill=FG, font=FB(24)); d.text((20, 44), sub, fill=DIM, font=F(13))
    y = 70
    for r in rows: s.paste(r, (20, y)); y += r.height + gap
    s.save(os.path.join(OUT, name)); print('wrote', name, s.size)
def rgba_on(im, bg):
    c = Image.new('RGBA', im.size, bg + (255,)); c.alpha_composite(im); return c
def armour_mean(path):   # mean sRGB of the non-team, opaque, mid-tone pixels (the armour's look as rendered)
    im = np.asarray(Image.open(path).convert('RGBA')).astype(float); al = im[..., 3] > 250
    blue = (im[..., 2] > im[..., 0] + 40) & (im[..., 2] > im[..., 1] + 30); L = im[..., :3].mean(-1)
    sel = al & ~blue & (L > 45) & (L < 200)
    return tuple(int(v) for v in im[sel][:, :3].mean(0))

# ---- A: Revision 1 against the three Revision 2 variants -----------------------------------------------------------
rows = []
for view, lab in (('dir0_e', 'front three-quarter'), ('dir6_n', 'rear three-quarter')):
    ims = [scaled(load(os.path.join(d, 'hi', view + '.png')), 0.62) for _, d in VARS]
    g = on_ground(ims, 12 * 0.62, gap=4)
    rows.append(titled(labels(g, g.info['xs'], ['Revision 1', 'Rev 2 A olive', 'Rev 2 B grey-green', 'Rev 2 C grey'], 12), 'R 12, ' + lab + ' (identical camera, light and scale)'))
means = ['%s: armour as rendered ~ #%02X%02X%02X' % ((n,) + armour_mean(os.path.join(d, 'r4', 'dir0_e.png'))) for n, d in VARS]
for spx, nm in ((3, 'Gameplay size, PC and iPhone normal zoom (3 px a game px), 1:1'),):
    ims = []
    for i in (0, 3, 1, 6): ims += [scaled(load(os.path.join(d, 'r4', DIRS[i][1] + '.png')), spx / 4) for _, d in VARS]
    g = on_ground(ims, spx, gap=4)
    rows.append(titled(g, nm, 'In each group of four: Revision 1, Rev 2 A, B, C - facing down-right, left, down, up-right'))
t = Image.new('RGB', (1100, 22 * len(means) + 34), BG); d = ImageDraw.Draw(t)
d.text((6, 4), 'All variants: edge highlights x0.7, flush team colour, the new gun; only the armour differs between A, B and C.', fill=DIM, font=F(13))
for k, line in enumerate(means): d.text((6, 28 + 22 * k), line, fill=FG, font=F(14))
rows.append(titled(t, 'Measured armour colour (mean of the R 4 render, team colour and deep shadow left out)'))
stack(rows, NAME + ' - Gate 2 Revision 2: A. armour variants', 'Same geometry, camera, light and finishing; the materials are local to ranger_hd.py (RG_MAT=A|B|C; RG_REV=1 rebuilds Revision 1).', 'A_variants.png')

# ---- B: the machine gun ---------------------------------------------------------------------------------------------
cells = []
for r, lab in ((1, 'Revision 1'), (2, 'Revision 2')):
    ims = []
    for v, vl in (('g', 'facing down-right'), ('gs', 'facing left (profile)'), ('gr', 'from behind')):
        im = Image.open(P('gun%d' % r, v + '.png')).convert('RGBA'); bb = im.getbbox(); c = rgba_on(im.crop((bb[0] - 12, bb[1] - 12, bb[2] + 12, bb[3] + 12)), (60, 62, 68))
        ims.append(titled(c.resize((c.width * 2, c.height * 2), Image.LANCZOS), vl, size=13))
    cells.append(titled(row(ims), lab + (': a cannon-like barrel, bright steel, cooling rings' if r == 1 else
                        ': rectangular receiver (side plates, charging handle, top cover), perforated jacket, slim dark barrel, defined ammo can and belt')))
rows = cells
g4 = [scaled(load(os.path.join(d, 'r4', 'dir0_e.png'), shadow=False), 1) for _, d in (VARS[0], VARS[2])]
crops = []
for im, lab in zip(g4, ('Revision 1', 'Revision 2')):
    w, h = im.size; c = rgba_on(im.crop((int(w * 0.28), int(h * 0.2), int(w * 0.8), int(h * 0.56))), (96, 108, 58)); crops.append(titled(c.resize((c.width * 5, c.height * 5), Image.NEAREST), lab + ': the R 4 master, own pixels x5', size=13))
rows.append(row(crops))
stack(rows, NAME + ' - Gate 2 Revision 2: B. machine gun', 'Mount and gun layers alone (parts_render.py, R 12). Barrel radius 1.75 -> 1.5 units (-14%); mount footprint, pivot and gun height unchanged; still its own recoiling layer.', 'B_gun.png')

# ---- C: eight directions (variant B) ----------------------------------------------------------------------------------
r4 = {i: load(P('B', 'r4', n + '.png')) for i, n, _ in DIRS}
big = on_ground([scaled(r4[i], 2.0) for i, _, _ in DIRS], 8, gap=4)
rows = [titled(labels(big, big.info['xs'], ['facing ' + t for _, _, t in DIRS], 12), 'Variant B, the eight directions: R 4 masters shown x2'),
        titled(on_ground([r4[i] for i, _, _ in DIRS], 4, gap=4), 'The R 4 masters at their own size (4 px a game px)')]
stack(rows, NAME + ' - Gate 2 Revision 2: C. eight directions (variant B)', 'Every facing lit alike: the light is fixed in view space, the car turns under it.', 'C_directions.png')

# ---- D: variant B beside the approved tanks -----------------------------------------------------------------------------
le, ls_ = load(os.path.join(R1, 'ref_lt', 'e.png')), load(os.path.join(R1, 'ref_lt', 'sw.png'))
me, ms = load(os.path.join(R1, 'ref_mt', 'e.png')), load(os.path.join(R1, 'ref_mt', 'sw.png'))
be, bs = load(P('B', 'hi', 'dir0_e.png')), load(P('B', 'hi', 'dir3_sw.png'))
k = 0.55; n3 = ['Ranger Rev 2 B', 'Light Tank R2 (approved)', 'Medium Tank R7 (approved)']
c1 = on_ground([scaled(x, k) for x in (be, le, me)], 12 * k, gap=6); c2 = on_ground([scaled(x, k) for x in (bs, ls_, ms)], 12 * k, gap=6)
rows = [row([titled(labels(c1, c1.info['xs'], n3), 'R 12, identical camera, light and scale: facing down-right'), titled(labels(c2, c2.info['xs'], n3), 'Facing left (profile)')])]
lt = {i: compose(repo, 'ltank', FACE[i], shadow=True) for i in (0, 3, 1, 6)}; mt = {i: compose(repo, 'mtank', FACE[i], shadow=True) for i in (0, 3, 1, 6)}
items = []
for i in (0, 3, 1, 6): items += [scaled(r4[i], 0.75), scaled(lt[i], 0.75), scaled(mt[i], 0.75)]
rows.append(titled(on_ground(items, 3, gap=5), 'Gameplay size (3 px a game px): each trio Ranger B, Light Tank R2, Medium Tank R7 (their packed sheets)'))
stack(rows, NAME + ' - Gate 2 Revision 2: D. beside the approved Allied tanks', 'The approved tanks are not changed: enlarged from their scripts run unchanged, gameplay size from their packed sheets.', 'D_tanks.png')

# ---- E: gameplay size ------------------------------------------------------------------------------------------------------
rows = []
for spx, nm in ((3, 'PC 1440 x 900 at 1x, normal zoom: 3 screen px a game px'), (2, 'PC, furthest zoom out: 2 screen px a game px'),
                (3, 'iPhone 13, normal zoom: 3 canvas px a game px (shown 4.5 device px)'), (1.5, 'iPhone 13, furthest zoom out: 1.5 canvas px a game px (0.75 CSS px)')):
    ims = []
    for i in (0, 3, 6): ims += [scaled(load(os.path.join(d, 'r4', DIRS[i][1] + '.png')), spx / 4) for _, d in VARS] + [scaled(lt[i], spx / 4)]
    rows.append(titled(on_ground(ims, spx, gap=5), nm + ', 1:1 pixels', 'Each group: Revision 1, Rev 2 A, B, C, then the Light Tank R2 - facing down-right, left, up-right'))
for z in ('norm', 'min'):
    if os.path.exists(P('battle', z + '-pc.png')):
        rows.append(row([titled(Image.open(P('battle', z + '-pc.png')), 'Battle, PC, %s zoom (device pixels)' % ('normal' if z == 'norm' else 'furthest out')),
                         titled(Image.open(P('battle', z + '-iphone.png')), 'Battle, iPhone 13, %s zoom' % ('normal' if z == 'norm' else 'furthest out'))]))
stack(rows, NAME + ' - Gate 2 Revision 2: E. gameplay size', 'Battle rows: Light Tank R2, then Revision 1, Rev 2 A, B, C (renders stand in for the unit; test harness only).', 'E_gameplay.png')

# ---- F: visibility on terrain (battle screenshots) ------------------------------------------------------------------------
rows = []
for key, lab in (('grass', 'Grass (Village, noon)'), ('dirt', 'Dirt road (Village, noon)'), ('concrete', 'Concrete base pad (Village, noon)'), ('dark', 'Dark battlefield (Lakeside)')):
    if os.path.exists(P('battle', key + '-pc.png')):
        rows.append(row([titled(Image.open(P('battle', key + '-pc.png')), lab + ': PC normal zoom'), titled(Image.open(P('battle', key + '-iphone.png')), 'iPhone 13 normal zoom')]))
stack(rows, NAME + ' - Gate 2 Revision 2: F. visibility on terrain', 'Each row: Light Tank R2, then Revision 1, Rev 2 A, B, C; the game\'s own ground, light and drawing (renders stand in for the unit).', 'F_terrain.png')

# ---- G: native pixels ------------------------------------------------------------------------------------------------------
rows = []
for i in (0, 3):
    ims = [load(os.path.join(d, 'r4', DIRS[i][1] + '.png')) for _, d in VARS]
    g = on_ground(ims, 4, gap=3, pad=2); g = g.resize((g.width * 3, g.height * 3), Image.NEAREST); g.info['xs'] = []
    xs = on_ground(ims, 4, gap=3, pad=2).info['xs']
    rows.append(titled(labels(g, [x * 3 for x in xs], [n for n, _ in VARS]), 'Native 4x masters (R 4), own pixels x3 (nearest): facing ' + DIRS[i][2]))
for i in (0,):
    ims = [scaled(load(os.path.join(d, 'r4', DIRS[i][1] + '.png')), 0.75) for _, d in VARS]
    g = on_ground(ims, 3, gap=3, pad=2); xs = g.info['xs']; g = g.resize((g.width * 4, g.height * 4), Image.NEAREST)
    rows.append(titled(labels(g, [x * 4 for x in xs], [n for n, _ in VARS]), 'At normal zoom (3 px a game px), those pixels x4 (nearest)'))
stack(rows, NAME + ' - Gate 2 Revision 2: G. native pixel crops', 'What the in-game HD frame holds: fewer bright edge sparkles, flush team colour, a darker gun line.', 'G_pixels.png')

# ---- T: team colours (variant B) ---------------------------------------------------------------------------------------------
src = open(os.path.join(repo, 'src', 'data.js')).read(); fac = src[src.index('const FACTIONS'):src.index('};', src.index('const FACTIONS'))]
PALS = []
for side in ('allies', 'soviets'):
    blk = fac[fac.index(side + ':'):]
    for kk in ('pal', 'alt', 'alt2'):
        m = re.search(kk + r": \{ main: '(#\w+)', light: '(#\w+)', dark: '(#\w+)', deep: '(#\w+)' \}", blk)
        PALS.append(('%s %s' % (side.capitalize(), {'pal': 'main', 'alt': 'teammate', 'alt2': 'third'}[kk]), side, kk,
                     [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in (m.group(4), m.group(3), m.group(1), m.group(2))]))
def recolour(pic, mk, stops):   # rhveh.js sheetFor (as production_sheet.py and team_check.py)
    im = np.asarray(pic).astype(float); m = np.asarray(mk).astype(float) / 255
    L = im[..., 0] * 0.299 + im[..., 1] * 0.587 + im[..., 2] * 0.114; team = (m > 200 / 255) & (im[..., 3] > 200)
    lo, hi = np.percentile(L[team], 4), np.percentile(L[team], 97); t = np.clip((L - lo) / max(1, hi - lo), 0, 1)
    st = [0, 0.35, 0.7, 1]; c = np.zeros(L.shape + (3,))
    for j in range(3):
        f = np.clip((t - st[j]) / (st[j + 1] - st[j]), 0, 1); sel = (t >= st[j]) & ((t <= st[j + 1]) if j == 2 else (t < st[j + 1]))
        for ch in range(3): c[..., ch] = np.where(sel, stops[j][ch] * (1 - f) + stops[j + 1][ch] * f, c[..., ch])
    o = im.copy()
    for ch in range(3): o[..., ch] = im[..., ch] + (c[..., ch] - im[..., ch]) * m * (im[..., 3] > 0)
    return Image.fromarray(o.clip(0, 255).astype('uint8'))
def stray_blue(pic, mk):
    im = np.asarray(pic).astype(int); m = np.asarray(mk)
    blue = (im[..., 2] > im[..., 0] + 60) & (im[..., 2] > im[..., 1] + 45) & (im[..., 3] > 200) & (m < 60)
    return int(blue.sum()), int((im[..., 3] > 200).sum())
rows = []; report = []
for i in (0, 3, 6):
    nm = DIRS[i][1]; pic = Image.open(P('B', 'r4', nm + '.png')).convert('RGBA'); mk = Image.open(P('B', 'r4', nm + '_mask.png')).convert('L')
    n, tot = stray_blue(pic, mk); report.append('facing %s: %d of %d px blue outside the mask' % (DIRS[i][2], n, tot))
    tiles = []
    for name, side, kk, stops in PALS:
        im = pic if (side == 'allies' and kk == 'pal') else recolour(pic, mk, stops); im.info['centre'] = (im.width // 2, im.height // 2)
        bb = im.getbbox(); c = im.crop(bb); c.info['centre'] = (im.width // 2 - bb[0], im.height // 2 - bb[1])
        g = on_ground([c], 4, pad=3); tiles.append(titled(g.resize((round(g.width * 0.75), round(g.height * 0.75)), Image.LANCZOS), name + (' (as rendered)' if side == 'allies' and kk == 'pal' else ''), size=11))
    bb = mk.getbbox(); mc = mk.crop(pic.getbbox()).convert('RGB'); tiles.append(titled(mc.resize((round(mc.width * 0.75), round(mc.height * 0.75)), Image.LANCZOS), 'team-colour mask', size=11))
    rows.append(titled(row(tiles, 8), 'Facing ' + DIRS[i][2] + ' (R 4 at 3 px a game px)'))
print('\n'.join(report))
stack(rows, NAME + ' - Gate 2 Revision 2: team colours (variant B)', 'Recoloured through the mask exactly as rhveh.js does. ' + '; '.join(report) + '.', 'T_team.png')
