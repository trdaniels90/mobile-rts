"""Gate 3 (eight directions) sheets for both Mobile Construction Yards (`mcv`: the Allied Crane Carrier, mcv_hd.py; the Soviet
Gantry Crawler, mcv_sov_hd.py), RA2 build (docs/vehicle-art-template.md, section 5). No turret or gun: one hull layer, so no
layering check. The finished Ore Trucks come from their packed sheets (vehicle_compose.py), never re-rendered.
    python3 tools/blender/preview/mcv_gate3_sheet.py <repo> <out dir> <allied R4 dir> <soviet R4 dir> <before R12 png> <after R12 png>
<R4 dir>: the model script's preview (MT_CANVAS=64): dir<k>_<name>.png with _shadow.png. <before>/<after>: the Allied truck's
dir0_e at R 12, Gate 2 (MC_REV=1) and Gate 3 (the cassettes' finish), the same camera, light and samples.
Writes A_eight.png (both MCVs' eight directions at 8 px a game px and at the masters' own pixels, with the canvas, clipping and
ground-contact numbers), B_cassettes.png (the cassettes' finish before and after: R 12 crop, R 4 and iPhone normal zoom) and
C_lineup.png (four directions beside both finished Ore Trucks, empty and loaded, at PC and iPhone normal zoom, and their
silhouettes). Scales as the Gate 2 sheets: PC 1440 x 900 at 1x, 3 screen px a game px; iPhone 13 the 3 px canvas at 4.5
device px (1.5x)."""
import math, os, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

repo, OUT, AL, SO, BEFORE, AFTER = sys.argv[1:7]
os.makedirs(OUT, exist_ok=True)
BG, FG, DIM = (22, 23, 26), (236, 236, 236), (165, 165, 170)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
DIRS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
WHAT = ['down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right', 'right']
VEH = [('Allied MCV: Crane Carrier', AL), ('Soviet MCV: Gantry Crawler', SO)]


def shot(d, k, R=4, shadow=True):
    p = os.path.join(d, 'dir%d_%s' % (k, DIRS[k]))
    im = Image.open(p + '.png').convert('RGBA'); out = Image.new('RGBA', im.size)
    if shadow:
        al = Image.open(p + '_shadow.png').getchannel('A').point(lambda v: int(v * 0.8)); s = Image.new('RGBA', im.size, (0, 0, 0, 0)); s.putalpha(al)
        out.alpha_composite(s)
    out.alpha_composite(im); bb = out.getbbox(); o = out.crop(bb)
    o.info['centre'] = (im.width // 2 - bb[0], im.height // 2 - bb[1]); o.info['R'] = R; return o


def checks(d, k):
    """Canvas border (clipping), the picture's extent about the ground point, and ground contact: along the vehicle's lowest
    visible edge, the share of columns whose next pixels down are shadow (contact shadow under it: grounded, no gap)."""
    p = os.path.join(d, 'dir%d_%s' % (k, DIRS[k]))
    a = Image.open(p + '.png').getchannel('A'); s = Image.open(p + '_shadow.png').getchannel('A'); W, H = a.size
    edge = max(max(a.crop((0, 0, W, 1)).getdata()), max(a.crop((0, H - 1, W, H)).getdata()), max(a.crop((0, 0, 1, H)).getdata()), max(a.crop((W - 1, 0, W, H)).getdata()),
               max(s.crop((0, 0, W, 1)).getdata()), max(s.crop((0, H - 1, W, H)).getdata()), max(s.crop((0, 0, 1, H)).getdata()), max(s.crop((W - 1, 0, W, H)).getdata()))
    A, S = a.load(), s.load(); cols = touch = 0
    for x in range(W):
        ys = [y for y in range(H) if A[x, y] > 128]
        if not ys: continue
        cols += 1; y = ys[-1]
        if any(S[x, yy] > 60 for yy in range(y + 1, min(H, y + 4))) or any(S[x, yy] > 60 for yy in range(max(0, y - 2), y + 1)): touch += 1
    bb = a.point(lambda v: 255 if v > 4 else 0).getbbox(); cx, cy = W / 2, H / 2
    return edge, (bb[0] - cx) / 4, (bb[2] - cx) / 4, (bb[1] - cy) / 4, (bb[3] - cy) / 4, touch / max(1, cols)


def sc(im, k, flt=Image.LANCZOS):
    o = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), flt); c = im.info['centre']
    o.info['centre'] = (round(c[0] * k), round(c[1] * k)); return o


def terrain(w, h, ppg):
    g = Image.open(os.path.join(repo, 'grounds/lakes/12.webp')).convert('RGBA').crop((760, 380, 1000, 600))
    g = g.resize((max(1, round(g.width * ppg / 4)), max(1, round(g.height * ppg / 4))), Image.LANCZOS); t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t


def ground(ims, ppg, labels=None, gap=5, pad=3, bg=None):
    up = max(i.info['centre'][1] for i in ims); dn = max(i.height - i.info['centre'][1] for i in ims); p = round(pad * ppg)
    W = sum(i.width for i in ims) + round(gap * ppg) * (len(ims) - 1) + 2 * p; H = up + dn + 2 * p
    c = terrain(W, H, ppg) if bg is None else Image.new('RGBA', (W, H), bg); x = p; pos = []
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


def text(lines, w=1500):
    t = Image.new('RGB', (w, 20 * len(lines) + 10), BG); d = ImageDraw.Draw(t)
    for j, l in enumerate(lines): d.text((6, 4 + 20 * j), l, fill=FG if not l.startswith('  ') else DIM, font=F(12))
    return t


# ---- A: eight directions ---------------------------------------------------------------------------------------------------
rows = []; report = []
for name, d in VEH:
    ims = [shot(d, k) for k in range(8)]
    rows.append(titled(ground([sc(i, 2) for i in ims[:4]], 8, ['%d %s' % (k, WHAT[k]) for k in range(4)], gap=3), name + ': eight directions at 8 px a game px (R 4 x2), 1-4'))
    rows.append(titled(ground([sc(i, 2) for i in ims[4:]], 8, ['%d %s' % (k, WHAT[k]) for k in range(4, 8)], gap=3), name + ': 5-8'))
    rows.append(titled(ground(ims, 4, ['%d' % k for k in range(8)], gap=2), name + ': all eight at the masters\' own pixels (R 4)'))
    report.append(name + ' (canvas 64 x 64 game px, 256 x 256 at R 4):')
    for k in range(8):
        e, x0, x1, y0, y1, t = checks(d, k)
        report.append('  dir %d %-10s border alpha %3d (%s); extent x %+.1f..%+.1f, y %+.1f..%+.1f game px of 32; contact shadow under %.0f%% of the lowest edge'
                      % (k, WHAT[k], e, 'no clipping' if e == 0 else 'CLIPPED', x0, x1, y0, y1, t * 100))
rows.append(titled(text(report), 'Checks: clipping (alpha on the canvas border, picture and shadow), extent about the ground point, ground contact'))
sheet(rows, 'Mobile Construction Yards - Gate 3: A eight directions', 'mcv_hd.py (Gate 3 cassettes) and mcv_sov_hd.py (Gate 2 model, renders reused) preview at R 4, 96 samples, the shared camera and light; shadows at 0.8.',
      os.path.join(OUT, 'A_eight.png'))

# ---- B: the cassettes' finish, before and after ------------------------------------------------------------------------
b, a = Image.open(BEFORE).convert('RGBA'), Image.open(AFTER).convert('RGBA')
box = (250, 190, 560, 420)
def on(im):
    c = Image.new('RGBA', im.size, (96, 98, 92, 255)); c.alpha_composite(im); return c
crop = [on(i.crop(box)).resize(((box[2] - box[0]) * 2, (box[3] - box[1]) * 2), Image.LANCZOS) for i in (b, a)]
row = Image.new('RGB', (crop[0].width * 2 + 30, crop[0].height + 22), BG); d = ImageDraw.Draw(row)
for j, (c, t) in enumerate(zip(crop, ('before: Gate 2 (approved, MC_REV=1)', 'after: Gate 3 (cassettes darker, rougher)'))):
    row.paste(c.convert('RGB'), (j * (c.width + 30), 0)); d.text((j * (c.width + 30) + 4, c.height + 4), t, fill=FG, font=F(13))
rows = [titled(row, 'R 12 crop (x2), the same camera, light and samples: the panel cassettes and the jib')]
pair = []
for im in (b, a):
    o = im.crop(im.getbbox()); bb = im.getbbox(); o.info['centre'] = (im.width // 2 - bb[0], im.height // 2 - bb[1]); pair.append(o)
r4 = [sc(i, 1 / 3) for i in pair]
pc = ground([sc(i, 3 / 4) for i in r4], 3, gap=3)
rows.append(titled(pc.resize((pc.width * 3 // 2, pc.height * 3 // 2), Image.BILINEAR), 'iPhone 13 normal zoom (4.5 device px a game px): before | after (the jib against the cassettes)'))
sheet(rows, 'Allied Crane Carrier - Gate 3: B cassette finish', 'Local material cassette_mcv on the cassettes\' bodies and ribs only (base 0.315/0.307/0.293 against 0.40/0.392/0.378; rougher, more mottle, grain and wear). No geometry change.',
      os.path.join(OUT, 'B_cassettes.png'))

# ---- C: lineup beside the finished Ore Trucks --------------------------------------------------------------------------
NAMES = ['Allied MCV', 'Soviet MCV', 'Allied Ore Truck', 'Soviet Ore Truck', 'Soviet Ore Truck, loaded']
ORDER = 'Left to right: ' + ', '.join(NAMES)
def lineup(k):
    a = k * math.pi / 4
    return [shot(AL, k), shot(SO, k), compose(repo, 'harv', a, shadow=True), compose(repo, 'harv_sov', a, shadow=True), compose(repo, 'harv_sov', a, shadow=True, load=True)]
rows = []
for k in (0, 2, 4, 6):
    pc = ground([sc(i, 3 / 4) for i in lineup(k)], 3)
    ph = pc.resize((round(pc.width * 1.5), round(pc.height * 1.5)), Image.BILINEAR)
    both = Image.new('RGB', (pc.width + ph.width + 20, ph.height), BG); both.paste(pc.convert('RGB'), (0, ph.height - pc.height)); both.paste(ph.convert('RGB'), (pc.width + 20, 0))
    rows.append(titled(both, 'Facing %s: PC 1440 x 900 normal zoom (3 px a game px, left) | iPhone 13 normal zoom (4.5 device px, right)' % WHAT[k], ORDER))
def sil(im):
    al = im.getchannel('A').point(lambda v: 255 if v > 100 else 0); o = Image.new('RGBA', im.size, (20, 20, 22, 0)); o.putalpha(al); o.info['centre'] = im.info['centre']; return o
for k in (0, 6):
    sl = [sil(shot(AL, k, shadow=False)), sil(shot(SO, k, shadow=False)), sil(compose(repo, 'harv', k * math.pi / 4)), sil(compose(repo, 'harv_sov', k * math.pi / 4)), sil(compose(repo, 'harv_sov', k * math.pi / 4, load=True))]
    rows.append(titled(ground([sc(i, 3 / 4 * 1.5) for i in sl], 4.5, NAMES, bg=(205, 205, 200, 255)), 'Silhouettes at iPhone normal zoom, facing %s (alpha only, no shadow)' % WHAT[k]))
sheet(rows, 'Mobile Construction Yards - Gate 3: C lineup beside the finished Ore Trucks', 'MCVs from their R 4 renders (no packing); Ore Trucks from their packed sheets (harv c89fd00bfdf5, harv_sov bb683add6ce0, loaded = the ore overlay as over 30%).',
      os.path.join(OUT, 'C_lineup.png'))
