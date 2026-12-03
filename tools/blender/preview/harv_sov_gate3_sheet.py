"""Gate 3 (production) review sheets for the Soviet tracked Ore Truck (harv_sov_hd.py), from its packed sheets (one hull sheet and
the ore overlay, packed by pack.py into a review folder, not vehicles/ in the repo) and the production layers.
  A  inventory and validation: files, sizes, memory, frames; clipping and pivots; the overlay check at all 32 facings (hull + ore
     from the sheets against the whole loaded truck rendered in one piece, harv_sov_hd.py loadref: best shift, mean difference
     over the truck and in the hopper, pixels that differ strongly, ore outside the hull's outline); team-colour numbers
  B  all 32 facings from the sheets as the game draws them (vehicle_compose.py, ground shadows), empty and loaded, and the cameo
  C  the Refinery angle (facing 24, world.js unload) and its neighbours: whole render | sheets | difference, enlarged, the rim
     over the ore; the same at PC and iPhone scale; every side's colours through the mask
    python3 tools/blender/preview/harv_sov_gate3_sheet.py <repo> <out dir> <layers dir> <packed root> [<team log>]
<packed root> holds vehicles/harv/ from `pack.py <layers> <packed root> harv --native soviets --cameo <dir>` (and links to the
repo's src/ and grounds/ for the colours and the ground).
"""
import json, math, os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageChops
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

repo, OUT, LAY, PK = sys.argv[1:5]; TEAMLOG = sys.argv[5] if len(sys.argv) > 5 else None
os.makedirs(OUT, exist_ok=True)
TYP, NAME = 'harv', 'Soviet tracked Ore Truck'
D = os.path.join(PK, 'vehicles', TYP); man = json.load(open(os.path.join(D, 'manifest.json'))); R, N = man['R'], man['facings']
BG, FG, DIM, PANEL = (22, 23, 26), (236, 236, 236), (165, 165, 170), (40, 42, 48)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)

def titled(im, title, sub=None, size=15):
    d0 = ImageDraw.Draw(Image.new('RGB', (1, 1))); th = size + 12 + (17 if sub else 0)
    w = max(im.width, int(d0.textlength(title, font=FB(size))) + 14, int(d0.textlength(sub, font=F(12))) + 14 if sub else 0)
    b = Image.new('RGB', (w, im.height + th), BG); b.paste(im.convert('RGB'), (0, th)); d = ImageDraw.Draw(b)
    d.text((6, 4), title, fill=FG, font=FB(size))
    if sub: d.text((6, size + 9), sub, fill=DIM, font=F(12))
    return b
def row(ims, gap=12):
    W = sum(i.width for i in ims) + gap * (len(ims) - 1); H = max(i.height for i in ims); r = Image.new('RGB', (W, H), BG); x = 0
    for i in ims: r.paste(i.convert('RGB'), (x, 0)); x += i.width + gap
    return r
def stack(rows, title, sub, name, gap=16):
    W = max(r.width for r in rows) + 40; H = sum(r.height for r in rows) + gap * len(rows) + 70
    s = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(s); d.text((20, 12), title, fill=FG, font=FB(24)); d.text((20, 44), sub, fill=DIM, font=F(13))
    y = 70
    for r in rows: s.paste(r, (20, y)); y += r.height + gap
    s.save(os.path.join(OUT, name)); print('wrote', name, s.size)
def textbox(lines, w=1400, size=14):
    t = Image.new('RGB', (w, 21 * len(lines) + 12), BG); d = ImageDraw.Draw(t)
    for k, l in enumerate(lines): d.text((6, 6 + 21 * k), l, fill=FG if not l.startswith('  ') else DIM, font=F(size))
    return t
def ground(w, h):
    g = Image.open(os.path.join(repo, 'grounds/lakes/12.webp')).convert('RGBA').crop((760, 380, 1000, 600)); t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t
def on_ground(im, w, h, k=1.0, resample=Image.LANCZOS):
    c = ground(w, h); im2 = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), resample) if k != 1 else im
    cx, cy = im.info['centre']; c.alpha_composite(im2, (w // 2 - round(cx * k), h // 2 + 8 - round(cy * k))); return c
def panel(im): return Image.alpha_composite(Image.new('RGBA', im.size, PANEL + (255,)), im)

# ---- A: inventory and validation ---------------------------------------------------------------------------------------
files = sorted(os.listdir(D)); tot = sum(os.path.getsize(os.path.join(D, f)) for f in files)
L = ['Files in the packed folder (would be vehicles/harv/ for the Soviets at Gate 4; sheets hash %s; native %s; overlays %s):' % (man['hash'], man.get('native', 'allies'), man.get('overlays'))]
for f in files:
    p = os.path.join(D, f); sz = Image.open(p).size if f.endswith('.webp') else None
    L.append('  %-18s %7.1f KB  %s' % (f, os.path.getsize(p) / 1024, '%d x %d px' % sz if sz else ''))
L.append('  total %.0f KB on disk' % (tot / 1024))
mem = sum(Image.open(os.path.join(D, f)).size[0] * Image.open(os.path.join(D, f)).size[1] * 4 for f in files if f.endswith('.webp'))
L.append('Decoded while frames are made: %.1f MB (closed after)' % (mem / 1048576))
for part, frs in man['frames'].items():
    ws = [f[2] // R for f in frs]; hs = [f[3] // R for f in frs]
    L.append('  frames %-5s %d facings, %d-%d x %d-%d game px' % (part, len(frs), min(ws), max(ws), min(hs), max(hs)))
L.append('  layers in the manifest: %s (no turret or gun: a turretless vehicle)' % ', '.join(man['frames']))
clip = 0
for lay in ('hull', 'heap', 'hull_sh'):
    for i in range(N):
        a = np.asarray(Image.open(os.path.join(LAY, lay, '%02d.png' % i)).getchannel('A'))
        clip += int((a[0] > 0).sum() + (a[-1] > 0).sum() + (a[:, 0] > 0).sum() + (a[:, -1] > 0).sum())
piv = sum(1 for frs in list(man['frames'].values()) + list(man['shadows'].values()) for f in frs if f[0] % R or f[1] % R or f[2] % R or f[3] % R)
L.append('Clipping: %d visible pixels on the borders of the hull, ore and shadow pictures (canvas %d game px)' % (clip, json.load(open(os.path.join(LAY, 'layers.json')))['S'] // R))
L.append('Pivots: %d frames off the one-game-px grid' % piv)

colsheet = Image.open(os.path.join(D, man['sheets']['color'])).convert('RGBA')
def from_sheets(i, S, parts=('hull', 'heap')):
    C = S // 2; im = Image.new('RGBA', (S, S))
    for part in parts:
        f = man['frames'][part][i]; im.alpha_composite(colsheet.crop((f[0], f[1], f[0] + f[2], f[1] + f[3])), (C + f[4] * R, C + f[5] * R))
    return im
res = {}
for i in range(N):
    ref = Image.open(os.path.join(LAY, 'loadref', '%02d.png' % i)).convert('RGBA'); S = ref.width; C = S // 2
    mine = from_sheets(i, S); hull = from_sheets(i, S, ('hull',)); ore = from_sheets(i, S, ('heap',))
    A = np.asarray(ref).astype(float); B0 = np.asarray(mine).astype(float); best = None
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            B = np.roll(np.roll(B0, dy, 0), dx, 1); m = (A[..., 3] > 200) | (B[..., 3] > 200)
            d = np.abs(A[..., :3] - B[..., :3]).mean(axis=2)[m].mean()
            if best is None or d < best[0]: best = (d, dx, dy)
    fo = man['frames']['heap'][i]; x0, y0 = C + fo[4] * R, C + fo[5] * R; box = (x0, y0, x0 + fo[2], y0 + fo[3])
    ha = A[box[1]:box[3], box[0]:box[2]]; hb = B0[box[1]:box[3], box[0]:box[2]]; mm = (ha[..., 3] > 200) | (hb[..., 3] > 200)
    dh = np.abs(ha[..., :3] - hb[..., :3]).mean(axis=2)[mm].mean()
    strong = int((np.abs(A[..., :3] - B0[..., :3]).max(axis=2) > 64).sum())
    oa = np.asarray(ore.getchannel('A')); outside = int(((oa > 0) & (np.asarray(hull.getchannel('A')) == 0)).sum())
    res[i] = (best, dh, strong, outside, int((oa > 0).sum()), ref, mine)
L.append('Overlay check, all 32 facings: hull + ore from the sheets against the whole loaded truck rendered in one piece (loadref, R 4).')
L.append('  Columns: facing, best shift (x, y), mean difference /255 over the truck, in the hopper, pixels differing by over 64, ore pixels outside the hull\'s outline, ore pixels.')
for i0 in range(0, N, 2):
    cells = []
    for i in (i0, i0 + 1):
        b, dh, st, ou, op = res[i][:5]
        cells.append('%2d: (%+d,%+d)  %4.1f  %4.1f  %4d  %d  %5d%s' % (i, b[1], b[2], b[0], dh, st, ou, op, '  Refinery' if i == 24 else ''))
    L.append('  ' + '        '.join(cells))
shifts = sum(1 for i in range(N) if res[i][0][1] or res[i][0][2]); worst = max(range(N), key=lambda i: res[i][0][0])
L.append('Summary: %d facings need a shift (0 = every ore frame sits where the whole render has it); worst mean difference %.1f at facing %d; ore outside the outline %d px in all.'
         % (shifts, res[worst][0][0], worst, sum(res[i][3] for i in range(N))))
if TEAMLOG and os.path.exists(TEAMLOG):
    L.append('Team colours (team_check32.py, every frame of hull and ore, all 32 facings, at the levels the game uses):')
    for l in open(TEAMLOG).read().strip().split('\n'):
        if l.startswith('level'): L.append('  ' + l)
def cmp_cell(i, k=2):
    ref, mine = res[i][5], res[i][6]
    A = np.asarray(ref).astype(float); B0 = np.asarray(mine).astype(float)
    diff = Image.fromarray(np.clip(np.abs(A[..., :3] - B0[..., :3]) * 4, 0, 255).astype('uint8')); diff.putalpha(Image.fromarray(np.maximum(A[..., 3], B0[..., 3]).astype('uint8')))
    bb = ImageChops.lighter(ref.getchannel('A'), mine.getchannel('A')).getbbox()
    cs = [panel(x.crop(bb)).resize((x.crop(bb).width * k, x.crop(bb).height * k), Image.NEAREST) for x in (ref, mine, diff)]
    return row(cs, 6)
cc = [titled(cmp_cell(i), 'facing %d%s' % (i, ' (Refinery)' if i == 24 else ''), 'whole render | sheets: hull + ore | difference x4', size=12) for i in (0, 4, 8, 12, 16, 20, 24, 28)]
stack([textbox(L, 1500), row(cc[:4]), row(cc[4:])], NAME + ' - Gate 3: A inventory and validation',
      'Packed by pack.py (one hull sheet + the ore overlay, native soviets) into a review folder; checks from the production layers and the sheets.', 'A_inventory.png')

# ---- B: 32 facings, empty and loaded -------------------------------------------------------------------------------------
cells = []
for load in (False, True):
    for i in range(N):
        im = compose(PK, TYP, i * 2 * math.pi / N, shadow=True, load=load)
        c = on_ground(im, 150, 118, 1.0)
        d = ImageDraw.Draw(c); d.text((4, 2), '%d%s' % (i, ' Refinery' if i == 24 else ''), fill=(240, 240, 240), font=F(11))
        cells.append(c)
grid = lambda cs, cols: [row(cs[r:r + cols], 4) for r in range(0, len(cs), cols)]
cam = Image.open(os.path.join(D, 'cameo.webp')).convert('RGBA')
camc = Image.new('RGBA', (cam.width + 20, cam.height + 20), (54, 64, 72, 255)); camc.alpha_composite(cam, (10, 10))
stack([titled(Image.new('RGB', (1, 1), BG), 'Empty (load up to 300 of 1000)')] + grid(cells[:N], 8) + [titled(Image.new('RGB', (1, 1), BG), 'Loaded (over 300): the ore overlay on the same hull frame')] + grid(cells[N:], 8)
      + [titled(camc, 'Build-menu picture (cameo.webp, loaded)')],
      NAME + ' - Gate 3: B all 32 facings', 'From the packed sheets exactly as the game puts them together (vehicle_compose.py, ground shadows at 0.8); the masters\' own pixels (4 px a game px); facing i = i x 360/32 degrees (0 = down-right).', 'B_facings32.png')

# ---- C: the Refinery angle, and team colours ---------------------------------------------------------------------------
rows = [titled(row([titled(cmp_cell(i, 3), 'facing %d%s' % (i, ' (world.js unload: up-right)' if i == 24 else ''), size=12) for i in (23, 24, 25)]),
               'The Refinery angle at 12 px a game px (R 4 x3, nearest): whole loaded render | hull + ore from the sheets | difference x4',
               'The hopper\'s lip and walls and the elevator\'s rails stand in front of the ore in the overlay exactly as in the one-piece render.')]
sc = []
for k, lab in ((0.75, 'PC normal zoom (3 px a game px)'), (1.125, 'iPhone 13 normal zoom (4.5 device px)'), (0.5, 'PC furthest out (2 px)')):
    cs = [on_ground(compose(PK, TYP, -math.pi / 2, shadow=True, load=ld), round(150 * k * 1.6), round(118 * k * 1.6), k) for ld in (False, True)]
    sc.append(titled(row(cs, 6), lab, 'empty | loaded, facing up-right', size=12))
rows.append(row(sc))
src = open(os.path.join(repo, 'src', 'data.js')).read(); fac = src[src.index('const FACTIONS'):src.index('};', src.index('const FACTIONS'))]
PALS = []
for side in ('allies', 'soviets'):
    blk = fac[fac.index(side + ':'):]
    for kk in ('pal', 'alt', 'alt2'):
        m = re.search(kk + r": \{ main: '(#\w+)', light: '(#\w+)', dark: '(#\w+)', deep: '(#\w+)' \}", blk)
        PALS.append(('%s %s' % (side.capitalize(), {'pal': 'main', 'alt': 'teammate', 'alt2': 'third'}[kk]), side == 'soviets' and kk == 'pal',
                     [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in (m.group(4), m.group(3), m.group(1), m.group(2))]))
col4 = np.asarray(colsheet).astype(int); mk4 = np.asarray(Image.open(os.path.join(D, man['sheets']['mask'])).convert('L')).astype(int)
Lm = col4[..., 0] * 0.299 + col4[..., 1] * 0.587 + col4[..., 2] * 0.114; tt = (mk4 > 200) & (col4[..., 3] > 200)
hh = np.cumsum(np.bincount(np.round(Lm[tt]).astype(int), minlength=256)); lo, hi = int(np.searchsorted(hh, tt.sum() * 0.04)), int(np.searchsorted(hh, tt.sum() * 0.97))
def recoloured(stops, face, load):
    im = compose(PK, TYP, face, shadow=False, load=load); mk = compose(PK, TYP, face, shadow=False, load=load, sheet='mask')
    c = np.asarray(im).astype(float); m = np.asarray(mk.convert('L')).astype(float)
    Lc = c[..., 0] * 0.299 + c[..., 1] * 0.587 + c[..., 2] * 0.114; t = np.clip((Lc - lo) / max(1, hi - lo), 0, 1); st = [0, 0.35, 0.7, 1]; o = c.copy()
    tgt = np.zeros(Lc.shape + (3,))
    for j in range(3):
        f = np.clip((t - st[j]) / (st[j + 1] - st[j]), 0, 1); sel = (t >= st[j]) & ((t <= st[j + 1]) if j == 2 else (t < st[j + 1]))
        for ch in range(3): tgt[..., ch] = np.where(sel, stops[j][ch] * (1 - f) + stops[j + 1][ch] * f, tgt[..., ch])
    a = (m / 255.0) * (c[..., 3] > 0)
    for ch in range(3): o[..., ch] = c[..., ch] + (tgt[..., ch] - c[..., ch]) * a
    r = Image.fromarray(o.astype('uint8'), 'RGBA'); r.info['centre'] = im.info['centre']; return r
for nm, nat, stops in PALS:
    cs = []
    for face, load in ((math.pi / 2, False), (math.pi / 2, True), (-math.pi / 2, True), (math.pi / 4 * 7, False)):
        im = compose(PK, TYP, face, load=load) if nat else recoloured(stops, face, load)
        cs.append(on_ground(im, 190, 140))
    rows.append(titled(row(cs, 6), nm + (' (the masters as they are)' if nat else ' (through the mask, rhveh.js)'), size=13))
stack(rows, NAME + ' - Gate 3: C the Refinery angle and team colours',
      'Team rows: front three-quarter empty and loaded, the Refinery pose loaded, the elevator side empty; ore, hazard yellow and the gold stars are not in the mask.', 'C_refinery_team.png')
