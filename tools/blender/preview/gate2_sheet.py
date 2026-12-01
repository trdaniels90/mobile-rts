"""Gate 2 (initial model) approval sheets for a new vehicle: made for the Soviet Mammoth Tank. The approved vehicles are
taken from their own packed sheets (vehicles/<type>/) or their approval renders, never re-rendered or changed; the chassis-only
views of an approved vehicle come from tools/blender/preview/parts_render.py, which runs its script unchanged.

  python3 tools/blender/preview/gate2_sheet.py <repo> <in dir> <out dir> [--name "Soviet Mammoth Tank"]
    <in dir> holds:  hi/ (the vehicle script's concept --hi: dir0_e, dir5_nw, dir3_sw, dir1_se with shadows), r4/ (the same at R 4),
      insp/ (parts_render.py --hi: elev_front/rear/side/top, clay_e, clay_nw, hull_e, turret_e, guns_e, pods_side, pods_top,
      pods_front, chassis_e, chassis_front, chassis_top), recoil/ (tg_e, tg_top with one gun back), hchassis/ (the reference
      vehicle's chassis_* at R 12), chr4/ and hchr4/ (chassis at R 4, chassis_e with its shadow), battle/ (scene_pair.js
      shots norm-pc, norm-iphone, min-pc, min-iphone), dims.txt (measured model dimensions, one line each)
  Writes A_model.png, B_chassis.png, C_lineup.png, D_gameplay.png, E_geometry.png into <out dir>.
"""
import math, os, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

a = sys.argv[1:]; repo, IN, OUT = a[0], a[1], a[2]
opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
NAME = opt('--name', 'Soviet Mammoth Tank'); REF = 'htank'; REFNAME = 'Soviet Heavy Tank R2'
os.makedirs(OUT, exist_ok=True)
BG, FG, DIM, GRASS = (22, 23, 26), (236, 236, 236), (165, 165, 170), (96, 108, 58, 255)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
NAMES = {0: 'dir0_e', 1: 'dir1_se', 3: 'dir3_sw', 5: 'dir5_nw', 6: 'dir6_n'}
LABEL = {0: 'facing down-right (front 3/4)', 1: 'facing down', 3: 'facing left (profile)', 5: 'facing up (from behind)', 6: 'facing up-right (rear 3/4)'}
P = lambda *p: os.path.join(IN, *p)

def load(path, shadow=None, sh_alpha=0.8):
    """A render (over its shadow layer when given), cropped; .info['centre'] = the unit's ground point (the picture's middle)."""
    v = Image.open(path).convert('RGBA'); o = Image.new('RGBA', v.size, (0, 0, 0, 0))
    if shadow and os.path.exists(shadow): o.putalpha(Image.open(shadow).getchannel('A').point(lambda x: int(x * sh_alpha)))
    o.alpha_composite(v); bb = o.getbbox(); c = o.crop(bb); c.info['centre'] = (v.width // 2 - bb[0], v.height // 2 - bb[1]); return c
def scaled(im, k, res=Image.LANCZOS):
    o = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), res)
    o.info['centre'] = (round(im.info.get('centre', (0, 0))[0] * k), round(im.info.get('centre', (0, 0))[1] * k)); return o
def terrain(w, h, R):
    g = Image.open(os.path.join(repo, 'grounds/lakes/12.webp')).convert('RGBA').crop((760, 380, 1000, 600))
    g = g.resize((round(g.width * R / 4), round(g.height * R / 4)), Image.LANCZOS); t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t
def on_ground(ims, R, gap=6, ground=True, pad=4):
    """Pictures side by side on one baseline (their ground points level), gap game px apart, on Red Horizon terrain."""
    up = max(i.info['centre'][1] for i in ims); dn = max(i.height - i.info['centre'][1] for i in ims); p = round(pad * R)
    W = sum(i.width for i in ims) + round(gap * R) * (len(ims) - 1) + 2 * p; H = up + dn + 2 * p
    c = terrain(W, H, R) if ground else Image.new('RGBA', (W, H), BG + (255,)); x = p; xs = []
    for i in ims: c.alpha_composite(i, (x, p + up - i.info['centre'][1])); xs.append(x + i.width // 2); x += i.width + round(gap * R)
    c.info['xs'] = xs; return c
def titled(im, title, sub=None, size=16):
    th = size + 12 + (16 if sub else 0); d0 = ImageDraw.Draw(Image.new('RGB', (1, 1)))
    w = max(im.width, int(d0.textlength(title, font=FB(size))) + 14, int(d0.textlength(sub, font=F(12))) + 14 if sub else 0)
    b = Image.new('RGB', (w, im.height + th), BG)
    b.paste(im.convert('RGB'), (0, th)); d = ImageDraw.Draw(b); d.text((6, 4), title, fill=FG, font=FB(size))
    if sub: d.text((6, size + 9), sub, fill=DIM, font=F(12))
    return b
def labels(im, xs, texts, size=13):
    b = Image.new('RGB', (im.width, im.height + size + 10), BG); b.paste(im.convert('RGB'), (0, 0)); d = ImageDraw.Draw(b)
    for x, t in zip(xs, texts): w = d.textlength(t, font=F(size)); d.text((x - w / 2, im.height + 3), t, fill=FG, font=F(size))
    return b
def row(ims, gap=14):
    H = max(i.height for i in ims); W = sum(i.width for i in ims) + gap * (len(ims) - 1); o = Image.new('RGB', (W, H), BG); x = 0
    for i in ims: o.paste(i.convert('RGB'), (x, 0)); x += i.width + gap
    return o
def stack(rows, title, sub, path, gap=18):
    W = max(r.width for r in rows) + 40; H = sum(r.height for r in rows) + gap * len(rows) + 80
    o = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(o); d.text((20, 14), title, fill=FG, font=FB(24)); d.text((20, 48), sub, fill=DIM, font=F(14)); y = 80
    for r in rows: o.paste(r, (20, y)); y += r.height + gap
    o.save(path); print('wrote', path, o.size)
def panel(im, w, h, bg=GRASS, k=None):
    """A picture fitted into w x h on a plain background (k: a fixed scale)."""
    if k is None: k = min(w / im.width, h / im.height) * 0.94
    s = scaled(im, k); c = Image.new('RGBA', (w, h), bg); c.alpha_composite(s, ((w - s.width) // 2, (h - s.height) // 2)); return c
mm = lambda k, d='hi': load(P(d, NAMES[k] + '.png'), P(d, NAMES[k] + '_shadow.png'))
ref_hi = lambda k: load(os.path.join(repo, 'tools/blender/reference/htank/rev2/hi', NAMES[k] + '.png'), os.path.join(repo, 'tools/blender/reference/htank/rev2/hi', NAMES[k] + '_shadow.png'))
dims = open(P('dims.txt')).read().strip().splitlines() if os.path.exists(P('dims.txt')) else []

# ---- A: main model previews --------------------------------------------------------------------------------------------
rows = []
big = [mm(0), mm(6)]; k = min(860 / i.width for i in big)
rows.append(row([titled(panel(i, 880, 600, k=k), t, 'The game camera (33.4 degrees, 45-degree turn), the standard light; R 12 (12 px a game px)')
                 for i, t in zip(big, ['Front three-quarter (facing down-right)', 'Rear three-quarter (facing up-right)'])]))
el = [load(P('insp', n + '.png')) for n in ('elev_front', 'elev_rear', 'elev_side', 'elev_top')]
ke = min(min(600 / i.width, 360 / i.height) for i in el)
rows.append(row([titled(panel(i, 430 if n != 'side' and n != 'top' else 620, 380, BG + (255,), k=ke), t, size=14) for i, n, t in
                 zip(el, ('front', 'rear', 'side', 'top'), ('Direct front', 'Direct rear', 'Side (left)', 'Top-down (front to the right)'))]))
rows.append(titled(row([titled(panel(mm(k_), 430, 300, k=k * 0.5), LABEL[k_], size=12) for k_ in (3, 1, 5)]), 'Also: the profile, facing down and from behind (game camera, R 12)'))
stack(rows, NAME + ' - Gate 2 initial model: A. main previews', 'Elevations: true front, rear, side and top views at one scale (camera and light rig turned together; not game views). ' +
      'Model: tools/blender/mammoth_hd.py.', os.path.join(OUT, 'A_model.png'))

# ---- B: chassis only, against the approved Heavy Tank ------------------------------------------------------------------
rows = []
views = [('chassis_e', 'Front three-quarter (game camera)'), ('chassis_front', 'Direct front'), ('chassis_top', 'Top-down')]
cells = []
for n, t in views:
    m = load(P('insp', n + '.png')); h = load(P('hchassis', n + '.png'))
    cells.append((t, m, h))
# 1. identical displayed size (the Heavy Tank scaled so both hulls are the same length on screen)
LEN_M, LEN_H = 125.0, 106.0   # hull lengths in design units, as modelled
kk = LEN_M / LEN_H
for t, m, h in cells:
    hs = scaled(h, kk); kf = min(560 / max(m.width, hs.width), 330 / max(m.height, hs.height))
    rows.append(titled(row([titled(panel(m, 600, 360, k=kf), NAME + ' chassis', size=13), titled(panel(hs, 600, 360, k=kf), REFNAME + ' chassis, scaled x%.2f' % kk, size=13)]),
                       '1. Identical displayed size - ' + t, 'Turret and guns removed for the comparison (parts_render.py; the approved script and sheets unchanged); both hulls the same length on screen'))
# 2. actual world scale (both at R 12: one scale)
kw = min(560 / max(c[1].width for c in cells), 1.0)
rows.append(titled(row([titled(panel(m, 380, 300, k=kw * 0.62), 'Mammoth - ' + t, size=12) for t, m, h in cells] + [titled(panel(h, 380, 300, k=kw * 0.62), 'Heavy - ' + t, size=12) for t, m, h in cells]),
                   '2. Actual world scale (one scale for all six)', 'Mammoth hull 31.2 x 22 game px; Heavy Tank 26.5 x 16'))
# 3. at true gameplay pixels (R 4 renders, on terrain)
m4 = load(P('chr4', 'chassis_e.png'), P('chr4', 'chassis_e_shadow.png')); h4 = load(P('hchr4', 'chassis_e.png'), P('hchr4', 'chassis_e_shadow.png'))
g = on_ground([h4, m4], 4, gap=8); rows.append(titled(labels(scaled(g, 1.5), [x * 1.5 for x in g.info['xs']], ['Heavy Tank chassis', 'Mammoth chassis']),
                                                       '3. Chassis at the masters\' own pixels (R 4), shown x1.5', 'Without turrets: is the Mammoth still recognisable from its hull alone?'))
stack(rows, NAME + ' - Gate 2: B. chassis-only comparison with the approved Soviet Heavy Tank', 'The architecture check the owner asked for: two separate sponsons and channels against one skirted hull.', os.path.join(OUT, 'B_chassis.png'))

# ---- C: complete vehicles, against all approved vehicles ---------------------------------------------------------------
rows = []
refs = [('ltank', 'Allied Light Tank R2'), ('mtank', 'Allied Medium Tank R7'), ('htank', 'Soviet Heavy Tank R2')]
for k in (0, 3, 5, 1):
    its = [compose(repo, r, face=k * math.pi / 4, shadow=True) for r, _ in refs] + [mm(k, 'r4')]
    g = on_ground(its, 4, gap=7); g2 = scaled(g, 2)
    rows.append(titled(labels(g2, [x * 2 for x in g.info['xs']], [n for _, n in refs] + [NAME + ' (Gate 2)']), 'True world scale - ' + LABEL[k],
                       'One camera, light and scale; the approved vehicles from their packed sheets (4x masters), shown at 2x (8 px a game px)'))
for k in (0, 3):
    m = mm(k); h = ref_hi(k); kh = LEN_M / LEN_H; hs = scaled(h, kh); kf = min(700 / max(m.width, hs.width), 430 / max(m.height, hs.height))
    rows.append(titled(row([titled(panel(m, 720, 450, k=kf), NAME, size=13), titled(panel(hs, 720, 450, k=kf), REFNAME + ' (approval render), scaled x%.2f' % kh, size=13)]),
                       'Equal displayed size - ' + LABEL[k], 'Both hulls the same length on screen (R 12 approval renders)'))
stack(rows, NAME + ' - Gate 2: C. complete vehicle comparisons', 'Light, Medium and Heavy Tanks from their approved production sheets; the Mammoth from its Gate 2 renders.', os.path.join(OUT, 'C_lineup.png'))

# ---- D: gameplay readability ---------------------------------------------------------------------------------------------
rows = []
B = lambda n: Image.open(P('battle', n + '.png')).convert('RGB')
notes = {'norm-pc': 'PC normal zoom: 1440 x 900 at 1x, zoom 3 = 3 screen px a game px',
         'norm-iphone': 'iPhone 13 normal zoom: 1.5 CSS px a game px = 4.5 device px (canvas 2 px a CSS px: 3 canvas px a game px)',
         'min-pc': 'PC reduced zoom (furthest out, zoom 2): 2 screen px a game px',
         'min-iphone': 'iPhone reduced zoom (furthest out, 0.75 CSS px): 2.25 device px a game px (1.5 canvas px)'}
for n in ('norm-pc', 'norm-iphone', 'min-pc', 'min-iphone'):
    rows.append(titled(B(n), notes[n], 'Lakes, in a real battle (game build, WebGL): Light, Medium, Heavy (the game\'s own sheets), then the Mammoth; rows: facing down-right, left, up (from behind). Device pixels, unscaled.'))
# native-pixel crops: the right-hand column (Heavy and Mammoth) magnified with hard pixels
crops = []
for n, kz in (('norm-pc', 3), ('norm-iphone', 2)):
    im = B(n); c = im.crop((int(im.width * 0.58), 0, im.width, im.height)); crops.append(titled(c.resize((c.width * kz, c.height * kz), Image.NEAREST), n + ': Heavy and Mammoth, native pixels x%d (nearest)' % kz, size=13))
rows.append(row(crops))
stack(rows, NAME + ' - Gate 2: D. gameplay readability', 'Measured scales (scene_pair.js prints them); the emulated iPhone held at its normal canvas (--steady). The Mammoth\'s pictures stand in for its unit (test harness only).', os.path.join(OUT, 'D_gameplay.png'))

# ---- E: geometry inspection ------------------------------------------------------------------------------------------------
rows = []
cl = [load(P('insp', n + '.png')) for n in ('clay_e', 'clay_n')]; kc = min(620 / i.width for i in cl)
rows.append(titled(row([panel(i, 640, 440, BG + (255,), k=kc) for i in cl]), 'Untextured clay (every material one grey): front and rear three-quarter'))
parts = [load(P('insp', n + '.png')) for n in ('hull_e', 'turret_e', 'guns_e')]; kp = min(560 / max(i.width for i in parts), 1.0) * 0.8
rows.append(titled(row([titled(panel(i, 460, 330, BG + (255,), k=kp), t, size=13) for i, t in zip(parts, ('Hull alone (the hull layer)', 'Turret alone (with the pods: one layer)', 'The two cannons alone (two layers)'))]),
                   'The layers apart, as production renders them (one scale)'))
rc = [load(P('recoil', n + '.png')) for n in ('tg_e', 'tg_top')]; kr = min(min(560 / i.width, 360 / i.height) for i in rc)
rows.append(titled(row([panel(i, 600, 380, BG + (255,), k=kr) for i in rc]), 'Independent cannons: the left gun alone slid back 2.5 game px on its own pivot (check render, MM_RECOIL=1,10)'))
po = [load(P('insp', n + '.png')) for n in ('pods_side', 'pods_top', 'pods_front')]; kq = min(min(420 / i.width, 300 / i.height) for i in po)
rows.append(titled(row([titled(panel(i, 440, 320, BG + (255,), k=kq), t, size=13) for i, t in zip(po, ('Turret and pods, side elevation', 'Turret and pods, top-down', 'Turret, pods and cannons, front elevation'))]),
                   'Missile pods: on the turret\'s flanks, on shelves built into its lower walls; their fronts 23 design units behind the mantlets\' faces'))
if dims:
    t = Image.new('RGB', (1500, 22 * len(dims) + 12), BG); d = ImageDraw.Draw(t)
    for i, ln in enumerate(dims): d.text((8, 6 + 22 * i), ln, fill=FG, font=F(14))
    rows.append(titled(t, 'Actual model dimensions (measured from the geometry at facing 0; game px, 1 = 4 design units)'))
stack(rows, NAME + ' - Gate 2: E. geometry inspection', 'Separate hull, turret and two gun objects, as the layered pipeline needs them.', os.path.join(OUT, 'E_geometry.png'))
