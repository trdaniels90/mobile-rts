"""Gate 2 (model) sheets for the Soviet tracked Ore Truck (harv for the Soviets; a copy of harv_gate2_sheet.py), RA2 build (docs/vehicle-art-template.md, section 5). The approved
vehicles come from their own packed sheets (vehicle_compose.py), never re-rendered.
    python3 tools/blender/preview/harv_sov_gate2_sheet.py <repo> <in dir> <out dir>
<in dir> holds  hi_e/ hi_l/   harv_sov_hd.py concept --hi, empty and loaded (HV_LOAD=1): dir2_s, dir5_nw, dir3_sw, dir6_n, dir0_e
                                 with their _shadow pictures (R 12)
                r4_e/ r4_l/   the same at R 4 (the masters' scale)
                insp/         parts_render.py --hi: elev_side, elev_top, elev_front, elev_rear, clay_s (empty) and
                              insp_l/: heap_s (the heap alone), elev_side, elev_top (loaded)
Writes A_model.png (close-ups, empty and loaded), B_gameplay.png (beside the locked vehicles: enlarged, PC normal zoom, iPhone
13 normal zoom, PC furthest out, incl. the Refinery unloading pose) and C_geometry.png (elevations, clay, the heap alone, sizes).
Scales as harv_gate1_sheet.py: PC 3 screen px a game px; iPhone a 3 px canvas shown at 4.5 device px; furthest out 2."""
import math, os, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

repo, IN, OUT = sys.argv[1:4]
os.makedirs(OUT, exist_ok=True)
BG, FG, DIM = (22, 23, 26), (236, 236, 236), (165, 165, 170)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
FACE = {'dir0_e': 0.0, 'dir2_s': math.pi / 2, 'dir3_sw': 3 * math.pi / 4, 'dir5_nw': 5 * math.pi / 4, 'dir6_n': 3 * math.pi / 2, 'dir7_ne': 7 * math.pi / 4}


def shot(d, name, R, shadow=True):
    """A render (S x S, the unit's ground point in the middle) with its shadow under it at 0.8, as the game draws it; cropped."""
    im = Image.open(os.path.join(IN, d, name + '.png')).convert('RGBA'); out = Image.new('RGBA', im.size)
    sp = os.path.join(IN, d, name + '_shadow.png')
    if shadow and os.path.exists(sp):
        al = Image.open(sp).getchannel('A').point(lambda v: int(v * 0.8)); s = Image.new('RGBA', im.size, (0, 0, 0, 0)); s.putalpha(al)
        out.alpha_composite(s)
    out.alpha_composite(im); bb = out.getbbox(); o = out.crop(bb)
    o.info['centre'] = (im.width // 2 - bb[0], im.height // 2 - bb[1]); o.info['R'] = R; return o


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


# ---- A: the model, close up (R 12 shown at 8 px a game px... no: at the render's own pixels, halved) -------------------
rows = []
for nm, what in (('dir2_s', 'front three-quarter (as the concept)'), ('dir5_nw', 'rear three-quarter'), ('dir7_ne', 'the right side: intake trough and elevator'), ('dir3_sw', 'the left side'),
                 ('dir6_n', 'the Refinery unloading pose (faces up-right, world.js unload)')):
    ims = [sc(shot('hi_e', nm, 12), 0.75), sc(shot('hi_l', nm, 12), 0.75)]
    rows.append(titled(ground(ims, 9, ['empty (load 0-300)', 'loaded (over 300)'], gap=4), 'R 12 close-up, shown at 9 px a game px: ' + what))
sheet(rows, 'Soviet tracked Ore Truck - Gate 2 model: A close-ups', 'harv_sov_hd.py concept --hi (96 samples), empty and HV_LOAD=1; shadows as the game draws them (0.8).',
      os.path.join(OUT, 'A_model.png'))

# ---- B: gameplay scale beside the locked vehicles ---------------------------------------------------------------------
NAMES = ['btr (locked)', 'Allied Ore Truck: empty', 'Allied Ore Truck: loaded', 'Soviet Ore Truck: empty', 'Soviet Ore Truck: loaded']
ORDER = 'Left to right: ' + ', '.join(NAMES)
def lineup(nm):
    a = FACE[nm]
    return [compose(repo, 'btr', a, shadow=True), compose(repo, 'harv', a, shadow=True), compose(repo, 'harv', a, shadow=True, load=True),
            shot('r4_e', nm, 4), shot('r4_l', nm, 4)]
rows = []
for nm, what in (('dir2_s', 'front toward the lower left'), ('dir6_n', 'the Refinery unloading pose (up-right)'), ('dir7_ne', 'the right side: the intake trough and elevator')):
    rows.append(titled(ground([sc(i, 2) for i in lineup(nm)], 8, NAMES), 'Enlarged, one world scale, 8 px a game px (R 4 masters x2): ' + what))
for nm, what in (('dir2_s', 'front toward the lower left'), ('dir6_n', 'Refinery unloading pose'), ('dir0_e', 'facing down-right')):
    pc = ground([sc(i, 3 / 4) for i in lineup(nm)], 3)
    rows.append(titled(pc, 'PC 1440 x 900, normal zoom (3 screen px a game px): ' + what, ORDER))
    ph = pc.resize((round(pc.width * 1.5), round(pc.height * 1.5)), Image.BILINEAR)
    rows.append(titled(ph, 'iPhone 13, normal zoom (the 3 px canvas shown at 4.5 device px, 1.5x bilinear): ' + what, ORDER))
rows.append(titled(ground([sc(i, 2 / 4) for i in lineup('dir2_s')], 2), 'PC furthest out (2 px a game px): front toward the lower left', ORDER))
sheet(rows, 'Soviet tracked Ore Truck - Gate 2 model: B gameplay scale', 'The finished Allied Ore Truck (sheets c89fd00bfdf5, hull + ore overlay) and the btr (8c34b55ec4a9) from their packed sheets; the Soviet truck from R 4 renders (the masters\' scale), no packing.',
      os.path.join(OUT, 'B_gameplay.png'))

# ---- C: geometry -------------------------------------------------------------------------------------------------------
def pic(d, n, k=0.5):
    p = os.path.join(IN, d, n + '.png')
    if not os.path.exists(p): return None
    im = Image.open(p).convert('RGBA'); bb = im.getbbox(); im = im.crop(bb); return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
def strip(items, h=None):
    items = [(i, t) for i, t in items if i is not None]; H_ = max(i.height for i, _ in items) + 40; W = sum(i.width for i, _ in items) + 30 * (len(items) + 1)
    c = Image.new('RGB', (W, H_), (58, 60, 64)); d = ImageDraw.Draw(c); x = 30
    for i, t in items: c.paste(i, (x, 10), i); d.text((x, H_ - 22), t, fill=FG, font=F(12)); x += i.width + 30
    return c
rows = [titled(strip([(pic('insp', 'elev_side'), 'side'), (pic('insp_l', 'elev_side'), 'side, loaded'), (pic('insp', 'elev_front'), 'front'), (pic('insp', 'elev_rear'), 'rear')]),
               'True elevations at R 12 (shown at 6 px a game px; 64 samples; not game views)'),
        titled(strip([(pic('insp', 'elev_top'), 'top, empty'), (pic('insp_l', 'elev_top'), 'top, loaded'), (pic('insp', 'clay_s'), 'clay, front 3/4'), (pic('insp_l', 'heap_s'), 'the heap alone (its own layer later)')]),
               'Plan, clay and the heap alone')]
dims = open(os.path.join(IN, 'dims.txt')).read().strip().split('\n') if os.path.exists(os.path.join(IN, 'dims.txt')) else []
if dims:
    t = Image.new('RGB', (1500, 22 * len(dims) + 12), BG); d = ImageDraw.Draw(t)
    for j, l in enumerate(dims): d.text((6, 6 + 22 * j), l, fill=FG if not l.startswith('  ') else DIM, font=F(13))
    rows.append(titled(t, 'Measured from the model (game px)'))
sheet(rows, 'Soviet tracked Ore Truck - Gate 2 model: C geometry', 'tools/blender/harv_sov_hd.py; inspection renders by parts_render.py (the script unchanged).', os.path.join(OUT, 'C_geometry.png'))
