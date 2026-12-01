"""Revision against revision for a vehicle at Gate 2 (made for the Soviet Mammoth Tank, Revision 1 against Revision 2): every
pair at the same camera, light, background and scale. Approved vehicles from their packed sheets or approval renders only.

  python3 tools/blender/preview/revision_sheet.py <repo> <rev A dir> <rev B dir> <out dir> [--names "Revision 1,Revision 2"]
      [--battle <dir>] [--team <txt>]
    each rev dir: hi/ (dir0_e, dir6_n, dir3_sw, dir1_se with shadows, R 12), r4/ (dir0_e, dir6_n, dir3_sw, dir1_se, R 4),
      insp/ (parts_render.py --hi: elev_front/rear/side/top, clay_e, clay_n, turret_e, pods_side, pods_top, pods_front,
      chassis_e, chassis_side, chassis_front, chassis_top)
    --battle: scene_pair.js shots <map>-<zoom>-pc.png / -iphone.png (rows: Light, Medium, Heavy, then A, then B)
    --team: lines of text (team-colour coverage) for the last sheet
  Writes R1_views.png (the six views), R2_parts.png (turret, chassis, clay), R3_scale.png (equal size against the Heavy Tank,
  true world scale with the approved tanks), R4_gameplay.png (battle shots and native-pixel crops).
"""
import math, os, sys, glob
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

a = sys.argv[1:]; repo, A, B, OUT = a[0], a[1], a[2], a[3]
opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
NA, NB = opt('--names', 'Revision 1,Revision 2').split(','); BATTLE = opt('--battle'); TEAM = opt('--team')
os.makedirs(OUT, exist_ok=True)
BG, FG, DIM, GRASS = (22, 23, 26), (236, 236, 236), (165, 165, 170), (96, 108, 58, 255)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
D0 = ImageDraw.Draw(Image.new('RGB', (1, 1)))

def load(path, shadow=None, sh_alpha=0.8):
    v = Image.open(path).convert('RGBA'); o = Image.new('RGBA', v.size, (0, 0, 0, 0))
    if shadow and os.path.exists(shadow): o.putalpha(Image.open(shadow).getchannel('A').point(lambda x: int(x * sh_alpha)))
    o.alpha_composite(v); bb = o.getbbox(); c = o.crop(bb); c.info['centre'] = (v.width // 2 - bb[0], v.height // 2 - bb[1]); return c
def whole(d, sub, n, shadow=True): return load(os.path.join(d, sub, n + '.png'), os.path.join(d, sub, n + '_shadow.png') if shadow else None)
def scaled(im, k, res=Image.LANCZOS):
    o = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), res)
    c = im.info.get('centre', (0, 0)); o.info['centre'] = (round(c[0] * k), round(c[1] * k)); return o
def titled(im, title, sub=None, size=15):
    th = size + 12 + (16 if sub else 0)
    w = max(im.width, int(D0.textlength(title, font=FB(size))) + 14, (int(D0.textlength(sub, font=F(12))) + 14) if sub else 0)
    b = Image.new('RGB', (w, im.height + th), BG); b.paste(im.convert('RGB'), (0, th)); d = ImageDraw.Draw(b)
    d.text((6, 4), title, fill=FG, font=FB(size))
    if sub: d.text((6, size + 9), sub, fill=DIM, font=F(12))
    return b
def row(ims, gap=14):
    H = max(i.height for i in ims); W = sum(i.width for i in ims) + gap * (len(ims) - 1); o = Image.new('RGB', (W, H), BG); x = 0
    for i in ims: o.paste(i.convert('RGB'), (x, 0)); x += i.width + gap
    return o
def stack(rows, title, sub, path, gap=18):
    W = max(max(r.width for r in rows) + 40, int(D0.textlength(sub, font=F(14))) + 40, int(D0.textlength(title, font=FB(24))) + 40); H = sum(r.height for r in rows) + gap * len(rows) + 80
    o = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(o); d.text((20, 14), title, fill=FG, font=FB(24)); d.text((20, 48), sub, fill=DIM, font=F(14)); y = 80
    for r in rows: o.paste(r, (20, y)); y += r.height + gap
    o.save(path); print('wrote', path, o.size)
def panel(im, w, h, bg=GRASS, k=1.0):
    s = scaled(im, k); c = Image.new('RGBA', (w, h), bg); c.alpha_composite(s, ((w - s.width) // 2, (h - s.height) // 2)); return c
def pair(ia, ib, title, sub=None, maxw=760, maxh=470, bg=GRASS, la=None, lb=None):
    """A and B at one scale (the larger fitted), same background, labelled."""
    k = min(maxw / max(ia.width, ib.width), maxh / max(ia.height, ib.height), 1.0)
    w = round(max(ia.width, ib.width) * k) + 30; h = round(max(ia.height, ib.height) * k) + 30
    return titled(row([titled(panel(ia, w, h, bg, k), la or NA, size=13), titled(panel(ib, w, h, bg, k), lb or NB, size=13)]), title, sub)
def terrain(w, h, R):
    g = Image.open(os.path.join(repo, 'grounds/lakes/12.webp')).convert('RGBA').crop((760, 380, 1000, 600))
    g = g.resize((round(g.width * R / 4), round(g.height * R / 4)), Image.LANCZOS); t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t
def on_ground(ims, R, gap=6, pad=4):
    up = max(i.info['centre'][1] for i in ims); dn = max(i.height - i.info['centre'][1] for i in ims); p = round(pad * R)
    W = sum(i.width for i in ims) + round(gap * R) * (len(ims) - 1) + 2 * p; H = up + dn + 2 * p
    c = terrain(W, H, R); x = p; xs = []
    for i in ims: c.alpha_composite(i, (x, p + up - i.info['centre'][1])); xs.append(x + i.width // 2); x += i.width + round(gap * R)
    c.info['xs'] = xs; return c
def labels(im, xs, texts, size=13):
    b = Image.new('RGB', (im.width, im.height + size + 10), BG); b.paste(im.convert('RGB'), (0, 0)); d = ImageDraw.Draw(b)
    for x, t in zip(xs, texts): w = d.textlength(t, font=F(size)); d.text((x - w / 2, im.height + 3), t, fill=FG, font=F(size))
    return b
GREY = (30, 31, 35, 255)

# ---- R1: the six views ------------------------------------------------------------------------------------------------------
rows = []
for n, t in (('dir0_e', 'Front three-quarter (facing down-right; game camera, R 12)'), ('dir6_n', 'Rear three-quarter (facing up-right; game camera, R 12)')):
    rows.append(pair(whole(A, 'hi', n), whole(B, 'hi', n), t))
for n, t in (('elev_side', 'Side profile (true elevation)'), ('elev_front', 'Direct front'), ('elev_rear', 'Direct rear'), ('elev_top', 'Top-down (front to the right)')):
    rows.append(pair(load(os.path.join(A, 'insp', n + '.png')), load(os.path.join(B, 'insp', n + '.png')), t, bg=GREY, maxw=700, maxh=380))
stack(rows, 'Soviet Mammoth Tank - %s against %s: the six views' % (NA, NB), 'Identical camera, light, background and scale in each pair (R 12 renders).', os.path.join(OUT, 'R1_views.png'))

# ---- R2: turret, chassis, clay ----------------------------------------------------------------------------------------------
rows = []
for n, t in (('turret_e', 'Turret alone (with its pods), front three-quarter'), ('pods_top', 'Turret alone, top-down'), ('pods_side', 'Turret alone, side'), ('pods_front', 'Turret and cannons, front')):
    rows.append(pair(load(os.path.join(A, 'insp', n + '.png')), load(os.path.join(B, 'insp', n + '.png')), t, bg=GREY, maxw=600, maxh=330))
for n, t in (('chassis_e', 'Chassis alone, front three-quarter'), ('chassis_side', 'Chassis alone, side profile'), ('chassis_top', 'Chassis alone, top-down')):
    rows.append(pair(load(os.path.join(A, 'insp', n + '.png')), load(os.path.join(B, 'insp', n + '.png')), t, bg=GREY, maxw=640, maxh=360))
for n, t in (('clay_e', 'Untextured clay, front three-quarter'), ('clay_n', 'Untextured clay, rear three-quarter')):
    rows.append(pair(load(os.path.join(A, 'insp', n + '.png')), load(os.path.join(B, 'insp', n + '.png')), t, bg=GREY, maxw=640, maxh=420))
stack(rows, 'Soviet Mammoth Tank - %s against %s: turret, chassis and clay' % (NA, NB), 'parts_render.py: the layers apart as production renders them; clay: every material one grey.', os.path.join(OUT, 'R2_parts.png'))

# ---- R3: against the approved tanks --------------------------------------------------------------------------------------------
rows = []
HT = os.path.join(repo, 'tools/blender/reference/htank/rev2/hi'); kh = 125.0 / 106.0   # (hull lengths as modelled: both hulls the same on screen)
for n, t in (('dir0_e', 'facing down-right'), ('dir3_sw', 'facing left (profile)')):
    ims = [whole(A, 'hi', n), whole(B, 'hi', n), scaled(load(os.path.join(HT, n + '.png'), os.path.join(HT, n + '_shadow.png')), kh)]
    k = min(600 / max(i.width for i in ims), 380 / max(i.height for i in ims)); w = round(max(i.width for i in ims) * k) + 24; h = round(max(i.height for i in ims) * k) + 24
    rows.append(titled(row([titled(panel(i, w, h, GRASS, k), l, size=13) for i, l in zip(ims, [NA, NB, 'Soviet Heavy Tank R2 (approval render), scaled x%.2f' % kh])]),
                       'Equal displayed size against the approved Soviet Heavy Tank R2 - ' + t, 'All three hulls the same length on screen'))
refs = [('ltank', 'Allied Light Tank R2'), ('mtank', 'Allied Medium Tank R7'), ('htank', 'Soviet Heavy Tank R2')]
for k_, n, t in ((0, 'dir0_e', 'facing down-right'), (3, 'dir3_sw', 'facing left (profile)'), (6, 'dir6_n', 'facing up-right (rear 3/4)'), (1, 'dir1_se', 'facing down')):
    its = [compose(repo, r, face=k_ * math.pi / 4, shadow=True) for r, _ in refs] + [whole(A, 'r4', n), whole(B, 'r4', n)]
    g = on_ground(its, 4, gap=7); g2 = scaled(g, 2)
    rows.append(titled(labels(g2, [x * 2 for x in g.info['xs']], [l for _, l in refs] + ['Mammoth ' + NA, 'Mammoth ' + NB]), 'True world scale - ' + t,
                       'One camera, light and scale; the approved tanks from their packed sheets (4x masters), shown at 2x (8 px a game px)'))
stack(rows, 'Soviet Mammoth Tank - %s and %s beside the approved tanks' % (NA, NB), 'Light, Medium and Heavy Tanks: approved production sheets and approval renders, unchanged.', os.path.join(OUT, 'R3_scale.png'))

# ---- R4: gameplay -----------------------------------------------------------------------------------------------------------
if BATTLE:
    rows = []
    MAPN = {'lakes': 'Lakeside (darker ground, no day and night)', 'village': 'Village at noon (bright daytime)'}
    ZN = {'norm-pc': 'PC normal zoom (1440 x 900 at 1x: 3 screen px a game px)', 'norm-iphone': 'iPhone 13 normal zoom (1.5 CSS px a game px = 4.5 device px; canvas 3 px a game px)',
          'min-pc': 'PC reduced zoom (furthest out: 2 screen px a game px)', 'min-iphone': 'iPhone reduced zoom (furthest out: 0.75 CSS px = 2.25 device px a game px)'}
    for m in ('village', 'lakes'):
        for z in ('norm-pc', 'norm-iphone', 'min-pc', 'min-iphone'):
            f = os.path.join(BATTLE, '%s-%s.png' % (m, z))
            if os.path.exists(f): rows.append(titled(Image.open(f).convert('RGB'), MAPN[m] + ' - ' + ZN[z], 'In a real battle (game build, WebGL). Each row: Light, Medium, Heavy (the game\'s own sheets), Mammoth %s, Mammoth %s; rows: facing down-right, left, up-right. Device pixels, unscaled.' % (NA, NB)))
    crops = []
    for m in ('village', 'lakes'):
        for z, kz in (('norm-pc', 3), ('norm-iphone', 2)):
            f = os.path.join(BATTLE, '%s-%s.png' % (m, z))
            if not os.path.exists(f): continue
            im = Image.open(f).convert('RGB'); c = im.crop((int(im.width * 0.52), 0, im.width, im.height))
            crops.append(titled(c.resize((c.width * kz, c.height * kz), Image.NEAREST), '%s, %s: Heavy, %s, %s - native pixels x%d (nearest)' % (m, z, NA, NB, kz), size=13))
    for i in range(0, len(crops), 2): rows.append(row(crops[i:i + 2]))
    if TEAM:
        lines = open(TEAM).read().strip().splitlines(); t = Image.new('RGB', (1400, 22 * len(lines) + 12), BG); d = ImageDraw.Draw(t)
        for i, ln in enumerate(lines): d.text((8, 6 + 22 * i), ln, fill=FG, font=F(14))
        rows.append(titled(t, 'Team-colour coverage (share of the picture that is Soviet red, R 4 renders)'))
    stack(rows, 'Soviet Mammoth Tank - %s against %s at gameplay scale' % (NA, NB), 'scene_pair.js --steady (the emulated iPhone at its normal canvas); both revisions in the same frame, so camera, light and scale are identical.', os.path.join(OUT, 'R4_gameplay.png'))
