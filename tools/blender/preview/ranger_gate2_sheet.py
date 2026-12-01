"""Gate 2 (initial model) review sheets for the Allied Ranger (RA2 build), previews A-D as the owner asked:
  A  model geometry: front and rear three-quarter, true front, rear, side and top elevations, untextured (clay) geometry,
     the body and the weapon mount apart
  B  directional readability: the eight directions (R 4 masters), native HD close-ups, actual PC and iPhone gameplay size,
     battle screenshots
  C  vehicle comparison: beside the approved Allied Light Tank Revision 2 and Medium Tank Revision 7 at identical camera,
     light and scale (enlarged, gameplay size, battle), and silhouettes
  D  preliminary materials: olive-drab armour, team-colour placement, tyres, windows, machine-gun finish, weathering
The approved tanks are never changed: their enlarged pictures come from tools/blender/preview/parts_render.py (their scripts
run unchanged, the standard's camera and light), their gameplay-size pictures from their own packed sheets (vehicles/<type>/).

  python3 tools/blender/preview/ranger_gate2_sheet.py <repo> <in dir> <out dir>
    <in dir>: r4/ (ranger_hd.py preview: 8 directions at R 4 with shadows), hi/ (concept --hi: dir0_e, dir6_n, dir5_nw, dir3_sw,
      dir1_se), insp/ (parts_render.py --hi: elev_front/rear/side/top, clay_e, clay_n, clay_side, clay_front, body_e, mount_e),
      ref_lt/ and ref_mt/ (parts_render.py --hi of ltank_hd.py and mtank.py: e, sw with shadows), battle/ (scene_pair.js
      --as ranger: norm-pc.png, norm-iphone.png), dims.txt (measured dimensions, one line each)
"""
import os, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

a = sys.argv[1:]; repo, IN, OUT = a[0], a[1], a[2]
os.makedirs(OUT, exist_ok=True)
NAME = 'Allied Ranger'
BG, FG, DIM, PANEL = (22, 23, 26), (236, 236, 236), (165, 165, 170), (40, 42, 48)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
P = lambda *p: os.path.join(IN, *p)
DIRS = [(0, 'dir0_e', 'down-right'), (1, 'dir1_se', 'down'), (2, 'dir2_s', 'down-left'), (3, 'dir3_sw', 'left'),
        (4, 'dir4_w', 'up-left'), (5, 'dir5_nw', 'up'), (6, 'dir6_n', 'up-right'), (7, 'dir7_ne', 'right')]
FACE = {i: i * 3.14159265358979 / 4 for i in range(8)}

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
    c = Image.new('RGB', (w, h), bg); im2 = im.copy(); im2.thumbnail((w - 8, h - 8), Image.LANCZOS)
    c.paste(im2.convert('RGB'), ((w - im2.width) // 2, (h - im2.height) // 2), im2 if im2.mode == 'RGBA' else None); return c
def rgba_on(im, bg):
    c = Image.new('RGBA', im.size, bg + (255,)); c.alpha_composite(im); return c

dims = open(P('dims.txt')).read().strip().split('\n') if os.path.exists(P('dims.txt')) else []

# ---- A: model geometry ----------------------------------------------------------------------------------------------
hi_e, hi_n = load(P('hi', 'dir0_e.png')), load(P('hi', 'dir6_n.png'))
top = on_ground([hi_e, hi_n], 12, gap=8)
rA = [labels(top, top.info['xs'], ['front three-quarter (game camera, facing down-right)', 'rear three-quarter (game camera, facing up-right)'])]
el = [load(P('insp', n + '.png'), shadow=False) for n in ('elev_front', 'elev_rear', 'elev_side', 'elev_top')]
rA.append(row([titled(panel(rgba_on(i, PANEL), 330, 300), t) for i, t in zip(el, ('Front', 'Rear', 'Side (left)', 'Top (front to the right)'))]))
cl = [load(P('insp', n + '.png'), shadow=False) for n in ('clay_e', 'clay_n', 'clay_side', 'clay_front')]
rA.append(row([titled(panel(rgba_on(i, (58, 60, 66)), 330, 300, (58, 60, 66)), t) for i, t in zip(cl, ('Untextured: front 3/4', 'Untextured: rear 3/4', 'Untextured: side', 'Untextured: front'))]))
pa = [load(P('insp', n + '.png'), shadow=False) for n in ('body_e', 'mount_e')]
rA.append(row([titled(panel(rgba_on(pa[0], PANEL), 500, 300), 'Body layer alone (hull: chassis, cab, wheels, ring collar)'),
               titled(panel(rgba_on(pa[1], PANEL), 500, 300), 'Weapon mount + machine gun alone (separate layers, own pivots)')]))
if dims:
    t = Image.new('RGB', (1000, 22 * len(dims) + 12), BG); d = ImageDraw.Draw(t)
    for k, line in enumerate(dims): d.text((6, 6 + 22 * k), line, fill=FG, font=F(14))
    rA.append(titled(t, 'Dimensions (measured from the model)'))
stack(rA, NAME + ' - Gate 2: A. model geometry', 'Original Blender model (tools/blender/ranger_hd.py), standard camera and light (R 12 close-ups). Elevations turn the camera with its light rig: inspection views, not game views.', os.path.join(OUT, 'A_model.png'))

# ---- B: directional readability ----------------------------------------------------------------------------------------
r4 = {i: load(P('r4', n + '.png')) for i, n, _ in DIRS}
big = on_ground([scaled(r4[i], 2.0) for i, _, _ in DIRS], 8, gap=4)
rB = [titled(labels(big, big.info['xs'], ['facing ' + t for _, _, t in DIRS], 12), 'Eight directions (32-facing ready: game radians i x 2pi/8), R 4 masters shown x2',
             'Every facing lit alike: the light is fixed in view space, the car turns under it.')]
# native HD close-ups: the R 4 masters at their own pixels x3 (nearest) and the R 12 render
nat = [scaled(r4[0], 3, Image.NEAREST), scaled(r4[3], 3, Image.NEAREST)]
nr = on_ground(nat, 12, gap=2, ground=PANEL)
rB.append(row([titled(nr, 'Native HD (R 4 = the in-game 4x masters), own pixels x3', 'No smoothing: what the HD frame holds at 4 px a game px.'),
               titled(on_ground([scaled(hi_e, 0.75)], 9, ground=True), 'R 12 close-up (approval render)')]))
# gameplay size: PC 1440 x 900 at 1x, normal zoom 3 screen px a game px; iPhone 13 normal zoom 3 canvas px a game px
lt = {i: compose(repo, 'ltank', FACE[i], shadow=True) for i in (0, 3, 1, 6)}
mt = {i: compose(repo, 'mtank', FACE[i], shadow=True) for i in (0, 3, 1, 6)}
def gp(spx, items):
    ims = [scaled(im, spx / 4) for im in items]; return on_ground(ims, spx, gap=7)
ga = [r4[i] for i, _, _ in DIRS]
for spx, nm in ((3, 'Actual PC gameplay size: 1440 x 900 at 1x, normal zoom (3 screen px a game px), 1:1 pixels'),
                (3, 'Actual iPhone 13 gameplay size: normal zoom (3 canvas px a game px; the screen shows 4.5 device px), 1:1 canvas pixels'),
                (2, 'Furthest zoom out (PC 2 px a game px)')):
    rB.append(titled(gp(spx, ga), nm))
if os.path.exists(P('battle', 'norm-pc.png')):
    bp, bi = Image.open(P('battle', 'norm-pc.png')), Image.open(P('battle', 'norm-iphone.png'))
    rB.append(row([titled(bp, 'In a battle, PC (screenshot, device pixels)'), titled(bi, 'In a battle, iPhone 13 (screenshot, device pixels)')]))
stack(rB, NAME + ' - Gate 2: B. directional readability', 'Renders at the standard camera (33.4 degrees, 45-degree world turn), light and finishing; gameplay sizes measured with scene_pair.js.', os.path.join(OUT, 'B_directions.png'))

# ---- C: vehicle comparison ------------------------------------------------------------------------------------------
le, ls_ = load(P('ref_lt', 'e.png')), load(P('ref_lt', 'sw.png')); me, ms = load(P('ref_mt', 'e.png')), load(P('ref_mt', 'sw.png'))
hi_sw = load(P('hi', 'dir3_sw.png'))
k = 0.55
c1 = on_ground([scaled(x, k) for x in (hi_e, le, me)], 12 * k, gap=6); c2 = on_ground([scaled(x, k) for x in (hi_sw, ls_, ms)], 12 * k, gap=6)
names3 = ['Ranger (Gate 2)', 'Light Tank R2 (approved)', 'Medium Tank R7 (approved)']
rC = [row([titled(labels(c1, c1.info['xs'], names3), 'Identical camera, light and scale (R 12): facing down-right'),
           titled(labels(c2, c2.info['xs'], names3), 'Facing left (profile)')])]
for spx, nm in ((3, 'Side by side at gameplay size: PC normal zoom (3 px a game px)'), (3, 'iPhone 13 normal zoom (3 canvas px a game px)')):
    items = []
    for i in (0, 3, 1, 6): items += [scaled(r4[i], spx / 4), scaled(lt[i], spx / 4), scaled(mt[i], spx / 4)]
    g = on_ground(items, spx, gap=5)
    rC.append(titled(g, nm, 'Each trio: Ranger, Light Tank R2, Medium Tank R7 (from their packed sheets) - facing down-right, left, down, up-right'))
def sil(im, col=(12, 12, 14)):
    a_ = im.getchannel('A').point(lambda v: 255 if v > 100 else 0); o = Image.new('RGBA', im.size, col + (0,)); o.putalpha(a_); o.info['centre'] = im.info['centre']; return o
sl = []
for i in (0, 3, 1, 6):
    sl += [sil(load(P('r4', DIRS[i][1] + '.png'), shadow=False)), sil(compose(repo, 'ltank', FACE[i])), sil(compose(repo, 'mtank', FACE[i]))]
s4 = on_ground(sl, 4, gap=4, ground=(214, 214, 210))
rC.append(titled(s4, 'Silhouettes at identical scale (R 4): Ranger, Light Tank, Medium Tank - facing down-right, left, down, up-right',
                 'The Ranger: four separate wheels, a stepped cab-and-bed outline, the gun and antenna standing clear; no track run, no turret mass.'))
if os.path.exists(P('battle', 'norm-pc.png')):
    rC.append(row([titled(Image.open(P('battle', 'norm-pc.png')), 'Battle, PC: Light Tank, Medium Tank, then Ranger in each row'),
                   titled(Image.open(P('battle', 'norm-iphone.png')), 'Battle, iPhone 13')]))
stack(rC, NAME + ' - Gate 2: C. vehicle comparison', 'The approved tanks are not changed: enlarged views from their scripts run unchanged (parts_render.py), gameplay sizes from their packed sheets.', os.path.join(OUT, 'C_compare.png'))

# ---- D: preliminary materials -------------------------------------------------------------------------------------
raw_e = Image.open(P('hi', 'dir0_e.png')).convert('RGBA'); raw_n = Image.open(P('hi', 'dir6_n.png')).convert('RGBA')
raw_mount = Image.open(P('insp', 'mount_e.png')).convert('RGBA'); W = raw_e.width
def crop(im, box, k=2.0):
    x0, y0, x1, y1 = [round(v * im.width) for v in box]; c = rgba_on(im.crop((x0, y0, x1, y1)), (96, 108, 58))
    return c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS)
bb = raw_e.getbbox(); bw, bh = (bb[2] - bb[0]) / W, (bb[3] - bb[1]) / W; bx, by = bb[0] / W, bb[1] / W
def rel(u0, v0, u1, v1): return (bx + u0 * bw, by + v0 * bh, bx + u1 * bw, by + v1 * bh)
mats = [(crop(raw_e, rel(0.48, 0.25, 0.98, 0.62)), 'Olive-drab armour, hood team plate, star', 'metallic paint 0.48, roughness 0.48; plate variation, grit, mottling, edge wear'),
        (crop(raw_e, rel(0.0, 0.42, 0.42, 1.0)), 'Door team plate, tyres, flares', 'royal blue (team colour, index 2); matte rubber 0.78 with chunky tread'),
        (crop(raw_e, rel(0.12, 0.08, 0.62, 0.48)), 'Recessed windows, cab, gun ring', 'dark tinted glass 0.16 roughness set 0.9 units behind proud frames'),
        (crop(raw_mount, (0.35, 0.3, 0.75, 0.62), 2.2), 'Machine gun and mount', 'parkerized receiver and mount, steel barrel, olive shield and ammo box'),
        (crop(raw_n, (0.3, 0.38, 0.7, 0.74), 2.0), 'Rear: spare wheel, tail lights, bed', 'amber tail lights (red is reserved for team colour), canvas roll'),
        (crop(raw_e, rel(0.55, 0.55, 0.85, 0.85), 3.2), 'Weathering (close)', 'the tanks\' industrial finish: grit, blotching, bare-steel chips on upper edges')]
cells = [titled(panel(m, 420, 330, (96, 108, 58)), t, s, 14) for m, t, s in mats]
rD = [row(cells[:3]), row(cells[3:])]
sw = [('Olive drab (armour)', (0.135, 0.142, 0.062)), ('Team blue', (0.03, 0.042, 0.52)), ('Tyre rubber', (0.032, 0.032, 0.034)),
      ('Glass', (0.012, 0.018, 0.026)), ('Parkerized', (0.055, 0.058, 0.062)), ('Gun steel', (0.5, 0.51, 0.54)), ('Canvas', (0.095, 0.085, 0.05))]
tg = lambda c: round(255 * (12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055))
sws = Image.new('RGB', (len(sw) * 150, 90), BG); d = ImageDraw.Draw(sws)
for n_, (nm, c) in enumerate(sw):
    d.rectangle((n_ * 150 + 6, 6, n_ * 150 + 140, 56), fill=tuple(tg(v) for v in c)); d.text((n_ * 150 + 6, 62), nm, fill=FG, font=F(12))
rD.append(titled(sws, 'Base colours (sRGB of the linear values; the rendered look adds metal, light and finishing)'))
stack(rD, NAME + ' - Gate 2: D. preliminary materials', 'Close-ups of the R 12 renders. Materials are local to ranger_hd.py (the shared module and the approved tanks unchanged).', os.path.join(OUT, 'D_materials.png'))
