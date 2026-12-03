"""Gate 2 (model) sheets for both Mobile Construction Yards (`mcv`: the Allied Crane Carrier, tools/blender/mcv_hd.py, and the
Soviet Gantry Crawler, tools/blender/mcv_sov_hd.py), RA2 build (docs/vehicle-art-template.md, section 5). The finished Ore
Trucks come from their own packed sheets (vehicle_compose.py), never re-rendered; the painted Allied Construction Yard from
pics/cy_allies.webp (claude/ra2-terrain-integration), placed as models.js PIC_STRUCTS draws it (k 4 px a view px, PIC_GROW 1.3).
    python3 tools/blender/preview/mcv_gate2_sheet.py <repo> <in dir> <out dir> <cy_allies.webp>
<in dir> holds, for v in mcv, mcv_sov:
    hi_<v>/     <v>_hd.py concept --hi (MT_CANVAS=64): dir0_e, dir2_s, dir4_w, dir6_n with their _shadow pictures (R 12)
    r4_<v>/     <v>_hd.py preview (R 4, the masters' scale): the 8 directions with shadows
    insp_<v>/   parts_render.py --hi: elev_side, elev_front, elev_rear, elev_top, clay_e
    dims.txt    (optional) measured sizes
Writes A_models.png (close-ups), B_lineup.png (one world scale beside the Ore Trucks and the painted Yard: enlarged, PC normal
zoom, iPhone 13 normal zoom) and C_geometry.png (true elevations, plan, clay, sizes).
Scales as harv_sov_gate2_sheet.py: PC 3 screen px a game px; iPhone the 3 px canvas shown at 4.5 device px (1.5x)."""
import math, os, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

repo, IN, OUT, CYPIC = sys.argv[1:5]
os.makedirs(OUT, exist_ok=True)
BG, FG, DIM = (22, 23, 26), (236, 236, 236), (165, 165, 170)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
FACE = {'dir0_e': 0.0, 'dir2_s': math.pi / 2, 'dir4_w': math.pi, 'dir6_n': 3 * math.pi / 2}
NAME = {'mcv': 'Allied MCV: Crane Carrier', 'mcv_sov': 'Soviet MCV: Gantry Crawler'}


def shot(d, name, R, shadow=True):
    """A render (S x S, the unit's ground point in the middle) with its shadow under it at 0.8, as the game draws it; cropped."""
    im = Image.open(os.path.join(IN, d, name + '.png')).convert('RGBA'); out = Image.new('RGBA', im.size)
    sp = os.path.join(IN, d, name + '_shadow.png')
    if shadow and os.path.exists(sp):
        al = Image.open(sp).getchannel('A').point(lambda v: int(v * 0.8)); s = Image.new('RGBA', im.size, (0, 0, 0, 0)); s.putalpha(al)
        out.alpha_composite(s)
    out.alpha_composite(im); bb = out.getbbox(); o = out.crop(bb)
    o.info['centre'] = (im.width // 2 - bb[0], im.height // 2 - bb[1]); o.info['R'] = R; return o


def yard():
    """The painted Allied Construction Yard at R 4 (4 px a game px), PIC_GROW 1.3 about the plot's front corner; its centre the
    plot's middle (models.js PIC_STRUCTS cy allies: ox -51.915, oy -31.646, k 4)."""
    im = Image.open(CYPIC).convert('RGBA'); k, ox, oy, grow = 4, -51.915, -31.646, 1.3
    F_ = math.sin(math.radians(33.4)); cy_view = 36 * (math.sin(math.pi / 4) + math.cos(math.pi / 4)) * F_
    im = im.resize((round(im.width * grow), round(im.height * grow)), Image.LANCZOS)
    c = ((0 - ox) * k * grow, (cy_view - oy) * k * grow)
    bb = im.getbbox(); o = im.crop(bb); o.info['centre'] = (round(c[0] - bb[0]), round(c[1] - bb[1])); o.info['R'] = 4; return o


def sc(im, k, flt=Image.LANCZOS):
    o = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), flt); c = im.info['centre']
    o.info['centre'] = (round(c[0] * k), round(c[1] * k)); return o


def terrain(w, h, ppg):
    g = Image.open(os.path.join(repo, 'grounds/lakes/12.webp')).convert('RGBA').crop((760, 380, 1000, 600))
    g = g.resize((max(1, round(g.width * ppg / 4)), max(1, round(g.height * ppg / 4))), Image.LANCZOS); t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t


def ground(ims, ppg, labels=None, gap=5, pad=3):
    up = max(i.info['centre'][1] for i in ims); dn = max(i.height - i.info['centre'][1] for i in ims); p = round(pad * ppg)
    W = sum(i.width for i in ims) + round(gap * ppg) * (len(ims) - 1) + 2 * p; H = up + dn + 2 * p
    c = terrain(W, H, ppg); x = p; pos = []
    for i in ims: c.alpha_composite(i, (x, p + up - i.info['centre'][1])); pos.append(x + i.width // 2); x += i.width + round(gap * ppg)
    if labels:
        b = Image.new('RGBA', (W, H + 18), BG + (255,)); b.paste(c, (0, 0)); d = ImageDraw.Draw(b)
        for cx, t in zip(pos, labels): f = F(11); tw = d.textlength(t, font=f); d.text((max(0, cx - tw / 2), H + 2), t, fill=DIM, font=f)
        c = b
    return c


def titled(im, t, sub=None, minw=1200):
    th = 27 + (16 if sub else 0); b = Image.new('RGB', (max(im.width, minw), im.height + th), BG); b.paste(im.convert('RGB'), (0, th)); d = ImageDraw.Draw(b)
    d.text((6, 4), t, fill=FG, font=FB(15))
    if sub: d.text((6, 24), sub, fill=DIM, font=F(12))
    return b


def sheet(rows, title, sub, path):
    W = max(r.width for r in rows) + 40; H = sum(r.height for r in rows) + 16 * len(rows) + 70
    s = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(s); d.text((20, 12), title, fill=FG, font=FB(24)); d.text((20, 44), sub, fill=DIM, font=F(13))
    y = 70
    for r in rows: s.paste(r, (20, y)); y += r.height + 16
    s.save(path); print('wrote', path, s.size)


# ---- A: the models, close up (R 12 at 9 px a game px) --------------------------------------------------------------------
rows = []
for v in ('mcv', 'mcv_sov'):
    ims = [sc(shot('hi_' + v, nm, 12), 0.75) for nm in ('dir0_e', 'dir2_s')]
    rows.append(titled(ground(ims, 9, ['front three-quarter, facing down-right (the concepts\' view)', 'front three-quarter, facing down-left'], gap=4), NAME[v] + ': front three-quarter, R 12 shown at 9 px a game px'))
    ims = [sc(shot('hi_' + v, nm, 12), 0.75) for nm in ('dir4_w', 'dir6_n')]
    rows.append(titled(ground(ims, 9, ['rear three-quarter, facing up-left (the Soviet inset\'s view)', 'rear three-quarter, facing up-right'], gap=4), NAME[v] + ': rear three-quarter'))
sheet(rows, 'Mobile Construction Yards - Gate 2 models: A close-ups', 'mcv_hd.py and mcv_sov_hd.py concept --hi (96 samples, the shared camera and light); stowed travel pose; shadows as the game draws them (0.8).',
      os.path.join(OUT, 'A_models.png'))

# ---- B: one world scale beside the finished Ore Trucks and the painted Yard ----------------------------------------------
NAMES = ['Allied MCV', 'Soviet MCV', 'Allied Ore Truck', 'Soviet Ore Truck', 'Soviet Ore Truck, loaded', 'Allied Construction Yard (painted)']
ORDER = 'Left to right: ' + ', '.join(NAMES)
CY = yard()
def lineup(nm):
    a = FACE[nm]
    return [shot('r4_mcv', nm, 4), shot('r4_mcv_sov', nm, 4), compose(repo, 'harv', a, shadow=True), compose(repo, 'harv_sov', a, shadow=True),
            compose(repo, 'harv_sov', a, shadow=True, load=True), CY]
rows = []
for nm, what in (('dir0_e', 'facing down-right (the concepts\' view)'), ('dir2_s', 'facing down-left')):
    rows.append(titled(ground([sc(i, 2) for i in lineup(nm)], 8, NAMES), 'Enlarged, one world scale, 8 px a game px (R 4 x2): ' + what))
for nm, what in (('dir0_e', 'facing down-right'), ('dir6_n', 'facing up-right (rear three-quarter)')):
    pc = ground([sc(i, 3 / 4) for i in lineup(nm)], 3)
    rows.append(titled(pc, 'PC 1440 x 900, normal zoom (3 screen px a game px): ' + what, ORDER))
    ph = pc.resize((round(pc.width * 1.5), round(pc.height * 1.5)), Image.BILINEAR)
    rows.append(titled(ph, 'iPhone 13, normal zoom (the 3 px canvas shown at 4.5 device px, 1.5x bilinear): ' + what, ORDER))
sheet(rows, 'Mobile Construction Yards - Gate 2 models: B same-scale lineup', 'MCVs from R 4 renders (the masters\' scale, no packing); Ore Trucks from their packed sheets (harv c89fd00bfdf5, harv_sov bb683add6ce0); the Yard from pics/cy_allies.webp at its in-game size (x1.3).',
      os.path.join(OUT, 'B_lineup.png'))

# ---- C: geometry ---------------------------------------------------------------------------------------------------------
def pic(d, n, k=0.5):
    p = os.path.join(IN, d, n + '.png')
    if not os.path.exists(p): return None
    im = Image.open(p).convert('RGBA'); bb = im.getbbox(); im = im.crop(bb); return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
def strip(items):
    items = [(i, t) for i, t in items if i is not None]; H_ = max(i.height for i, _ in items) + 40; W = sum(i.width for i, _ in items) + 30 * (len(items) + 1)
    c = Image.new('RGB', (W, H_), (58, 60, 64)); d = ImageDraw.Draw(c); x = 30
    for i, t in items: c.paste(i, (x, H_ - 30 - i.height), i); d.text((x, H_ - 22), t, fill=FG, font=F(12)); x += i.width + 30
    return c
rows = []
for v in ('mcv', 'mcv_sov'):
    d = 'insp_' + v
    rows.append(titled(strip([(pic(d, 'elev_side'), 'side'), (pic(d, 'elev_front'), 'front'), (pic(d, 'elev_rear'), 'rear')]),
                       NAME[v] + ': true elevations at R 12 (shown at 6 px a game px; 64 samples; not game views)'))
    rows.append(titled(strip([(pic(d, 'elev_top'), 'plan (top)'), (pic(d, 'clay_e', 0.75), 'clay, front three-quarter (game camera)')]), NAME[v] + ': plan and clay'))
dims = open(os.path.join(IN, 'dims.txt')).read().rstrip().split('\n') if os.path.exists(os.path.join(IN, 'dims.txt')) else []
if dims:
    t = Image.new('RGB', (1500, 22 * len(dims) + 12), BG); dr = ImageDraw.Draw(t)
    for j, l in enumerate(dims): dr.text((6, 6 + 22 * j), l, fill=FG if not l.startswith('  ') else DIM, font=F(13))
    rows.append(titled(t, 'Measured from the models (game px)'))
sheet(rows, 'Mobile Construction Yards - Gate 2 models: C geometry', 'tools/blender/mcv_hd.py, mcv_sov_hd.py; inspection renders by parts_render.py (the scripts unchanged).', os.path.join(OUT, 'C_geometry.png'))
