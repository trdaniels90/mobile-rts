"""Gate 4 (production and integration) review sheets for the Allied Ore Truck, harv, from its packed sheets (vehicles/harv/:
the one hull sheet and the ore overlay) and the in-game checks (harv_check.js).
  A  inventory and validation: files, sheet and frame sizes, decoded memory, manifest; clipping and pivots from the
     production layers; the overlay check (hull + ore from the sheets against Gate 2's whole loaded renders at the same R 4:
     best shift and mean difference); team-colour numbers (team_check32.py's output)
  B  all 32 facings from the sheets as the game draws them (vehicle_compose.py, ground shadows), empty and loaded, with the
     build-menu picture
  C  every side's colours through the mask exactly as rhveh.js recolours (empty and loaded, two facings), and the wreck
     (the sheets charred as rhveh.js BURNT)
  D  in game (harv_check.js): lineups at PC and iPhone 13 normal zoom and furthest out, docked at the Refinery loaded and
     emptied (PC, iPhone, close), wrecks, night
    python3 tools/blender/preview/harv_gate4_sheet.py <repo> <out dir> <layers dir> <gate2 r4_l dir> <ingame dir> [<team log>]
"""
import json, math, os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageChops
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

repo, OUT, LAY, G2, ING = sys.argv[1:6]; TEAMLOG = sys.argv[6] if len(sys.argv) > 6 else None
os.makedirs(OUT, exist_ok=True)
TYP, NAME = 'harv', 'Allied Ore Truck (harv)'
D = os.path.join(repo, 'vehicles', TYP); man = json.load(open(os.path.join(D, 'manifest.json'))); R, N = man['R'], man['facings']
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
def on_ground(im, w, h, k=1.0):
    c = ground(w, h); im2 = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS) if k != 1 else im
    cx, cy = im.info['centre']; c.alpha_composite(im2, (w // 2 - round(cx * k), h // 2 + 8 - round(cy * k))); return c
def burn(im):   # rhveh.js sheetFor '#burnt'
    c = np.asarray(im).astype(float); L = c[..., :3] @ [0.299, 0.587, 0.114]
    o = np.dstack([np.minimum(255, L * 0.32 + 10), np.minimum(255, L * 0.32 * 0.92 + 8), np.minimum(255, L * 0.32 * 0.85 + 6), c[..., 3]])
    return Image.fromarray(o.astype('uint8'), 'RGBA')

# ---- A: inventory and validation ---------------------------------------------------------------------------------------
files = sorted(os.listdir(D)); tot = sum(os.path.getsize(os.path.join(D, f)) for f in files)
L = ['Files in vehicles/harv/ (sheets hash %s; native %s; overlays %s):' % (man['hash'], man.get('native', 'allies'), man.get('overlays'))]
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
# clipping: no visible pixel on any production picture's border; pivots: whole game px
clip = 0
for lay in ('hull', 'heap', 'hull_sh'):
    for i in range(N):
        a = np.asarray(Image.open(os.path.join(LAY, lay, '%02d.png' % i)).getchannel('A'))
        clip += int((a[0] > 0).sum() + (a[-1] > 0).sum() + (a[:, 0] > 0).sum() + (a[:, -1] > 0).sum())
piv = sum(1 for frs in list(man['frames'].values()) + list(man['shadows'].values()) for f in frs if f[0] % R or f[1] % R or f[2] % R or f[3] % R)
L.append('Clipping: %d visible pixels on the borders of the hull, ore and shadow pictures (canvas %d game px)' % (clip, json.load(open(os.path.join(LAY, 'layers.json')))['S'] // R))
L.append('Pivots: %d frames off the one-game-px grid' % piv)
# the overlay against Gate 2's whole loaded renders (the heap rendered with the truck), same R and camera
VIEWS = [('dir0_e', 0), ('dir2_s', 8), ('dir3_sw', 12), ('dir5_nw', 20), ('dir6_n', 24), ('dir7_ne', 28)]
cmp_cells = []
L.append('Overlay check: hull + ore from the sheets against the whole loaded render (Gate 2, harv_hd.py concept, R 4), best shift and mean difference:')
for nm, i in VIEWS:
    ref = Image.open(os.path.join(G2, nm + '.png')).convert('RGBA'); S = ref.width; C = S // 2
    a = i * 2 * math.pi / N
    mine = Image.new('RGBA', (S, S))
    colsheet = Image.open(os.path.join(D, man['sheets']['color'])).convert('RGBA')
    for part in ('hull', 'heap'):
        f = man['frames'][part][i]; mine.alpha_composite(colsheet.crop((f[0], f[1], f[0] + f[2], f[1] + f[3])), (C + f[4] * R, C + f[5] * R))
    A = np.asarray(ref).astype(float); B0 = np.asarray(mine).astype(float); best = None
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            B = np.roll(np.roll(B0, dy, 0), dx, 1); m = (A[..., 3] > 200) | (B[..., 3] > 200)
            d = np.abs(A[..., :3] - B[..., :3]).mean(axis=2)[m].mean()
            if best is None or d < best[0]: best = (d, dx, dy)
    # the hopper region only (where the ore is): the difference there
    fo = man['frames']['heap'][i]; x0, y0 = C + fo[4] * R, C + fo[5] * R; box = (x0, y0, x0 + fo[2], y0 + fo[3])
    ha = A[box[1]:box[3], box[0]:box[2]]; hb = B0[box[1]:box[3], box[0]:box[2]]; mm = (ha[..., 3] > 200) | (hb[..., 3] > 200)
    dh = np.abs(ha[..., :3] - hb[..., :3]).mean(axis=2)[mm].mean()
    L.append('  %-8s facing %2d: shift (%d, %d), mean difference %.1f / 255 over the truck, %.1f in the hopper' % (nm, i, best[1], best[2], best[0], dh))
    diff = Image.fromarray(np.clip(np.abs(A[..., :3] - B0[..., :3]) * 4, 0, 255).astype('uint8')); diff.putalpha(Image.fromarray(np.maximum(A[..., 3], B0[..., 3]).astype('uint8')))
    bb = ImageChops.lighter(ref.getchannel('A'), mine.getchannel('A')).getbbox()
    cells = [x.crop(bb) for x in (ref, mine, diff)]
    cmp_cells.append(titled(row([Image.alpha_composite(Image.new('RGBA', c.size, PANEL + (255,)), c).resize((c.width * 2, c.height * 2), Image.NEAREST) for c in cells], 6), nm + ' (facing %d)' % i, 'whole render | sheets: hull + ore | difference x4', size=12))
if TEAMLOG and os.path.exists(TEAMLOG):
    L.append('Team colours (team_check32.py, every frame of hull and ore, all 32 facings, at the levels the game uses):')
    for l in open(TEAMLOG).read().strip().split('\n'):
        if l.startswith('level'): L.append('  ' + l)
stack([textbox(L), row(cmp_cells[:3]), row(cmp_cells[3:])], NAME + ' - Gate 4: A inventory and validation',
      'vehicles/harv/ from pack.py (one hull sheet + the ore overlay); checks from the production layers and the sheets.', 'A_inventory.png')

# ---- B: 32 facings, empty and loaded -------------------------------------------------------------------------------------
cells = []
for load in (False, True):
    for i in range(N):
        im = compose(repo, TYP, i * 2 * math.pi / N, shadow=True, load=load)
        c = on_ground(im, 150, 118, 1.0)
        d = ImageDraw.Draw(c); d.text((4, 2), '%d' % i, fill=(240, 240, 240), font=F(11))
        cells.append(c)
grid = lambda cs, cols: [row(cs[r:r + cols], 4) for r in range(0, len(cs), cols)]
cam = Image.open(os.path.join(D, 'cameo.webp')).convert('RGBA')
camc = Image.new('RGBA', (cam.width + 20, cam.height + 20), (54, 64, 72, 255)); camc.alpha_composite(cam, (10, 10))
stack([titled(Image.new('RGB', (1, 1), BG), 'Empty (load up to 300 of 1000)')] + grid(cells[:N], 8) + [titled(Image.new('RGB', (1, 1), BG), 'Loaded (over 300): the ore overlay on the same hull frame')] + grid(cells[N:], 8)
      + [titled(camc, 'Build-menu picture (cameo.webp, loaded, as the voxel truck\'s)')],
      NAME + ' - Gate 4: B all 32 facings', 'From vehicles/harv/ exactly as the game puts them together (vehicle_compose.py, ground shadows at 0.8); the masters\' own pixels (4 px a game px); facing i = i x 360/32 degrees (0 = down-right).', 'B_facings32.png')

# ---- C: team colours and wreck -------------------------------------------------------------------------------------------
src = open(os.path.join(repo, 'src', 'data.js')).read(); fac = src[src.index('const FACTIONS'):src.index('};', src.index('const FACTIONS'))]
PALS = []
for side in ('allies', 'soviets'):
    blk = fac[fac.index(side + ':'):]
    for kk in ('pal', 'alt', 'alt2'):
        m = re.search(kk + r": \{ main: '(#\w+)', light: '(#\w+)', dark: '(#\w+)', deep: '(#\w+)' \}", blk)
        PALS.append(('%s %s' % (side.capitalize(), {'pal': 'main', 'alt': 'teammate', 'alt2': 'third'}[kk]), side == 'allies' and kk == 'pal',
                     [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in (m.group(4), m.group(3), m.group(1), m.group(2))]))
col4 = np.asarray(Image.open(os.path.join(D, man['sheets']['color'])).convert('RGBA')).astype(int); mk4 = np.asarray(Image.open(os.path.join(D, man['sheets']['mask'])).convert('L')).astype(int)
Lm = col4[..., 0] * 0.299 + col4[..., 1] * 0.587 + col4[..., 2] * 0.114; tt = (mk4 > 200) & (col4[..., 3] > 200)
hh = np.cumsum(np.bincount(np.round(Lm[tt]).astype(int), minlength=256)); lo, hi = int(np.searchsorted(hh, tt.sum() * 0.04)), int(np.searchsorted(hh, tt.sum() * 0.97))
def recoloured(stops, face, load):
    im = compose(repo, TYP, face, shadow=False, load=load); mk = compose(repo, TYP, face, shadow=False, load=load, sheet='mask')
    c = np.asarray(im).astype(float); m = np.asarray(mk.convert('L')).astype(float)
    Lc = c[..., 0] * 0.299 + c[..., 1] * 0.587 + c[..., 2] * 0.114; t = np.clip((Lc - lo) / max(1, hi - lo), 0, 1); st = [0, 0.35, 0.7, 1]; o = c.copy()
    tgt = np.zeros(Lc.shape + (3,))
    for j in range(3):
        f = np.clip((t - st[j]) / (st[j + 1] - st[j]), 0, 1); sel = (t >= st[j]) & ((t <= st[j + 1]) if j == 2 else (t < st[j + 1]))
        for ch in range(3): tgt[..., ch] = np.where(sel, stops[j][ch] * (1 - f) + stops[j + 1][ch] * f, tgt[..., ch])
    a = (m / 255.0) * (c[..., 3] > 0)
    for ch in range(3): o[..., ch] = c[..., ch] + (tgt[..., ch] - c[..., ch]) * a
    r = Image.fromarray(o.astype('uint8'), 'RGBA'); r.info['centre'] = im.info['centre']; return r
rows = []
for nm, nat, stops in PALS:
    cs = []
    for face, load in ((math.pi / 2, False), (math.pi / 2, True), (-math.pi / 2, True), (math.pi / 4 * 7, False)):
        im = compose(repo, TYP, face, load=load) if nat else recoloured(stops, face, load)
        cs.append(on_ground(im, 190, 140))
    rows.append(titled(row(cs, 6), nm + (' (the masters as they are)' if nat else ' (through the mask, rhveh.js)'), size=13))
wk = []
for face, load in ((0.6, False), (2.4, False), (-math.pi / 2, False)):
    im = compose(repo, TYP, face, shadow=False, load=load); b = burn(im); b.info['centre'] = im.info['centre']; wk.append(on_ground(b, 190, 140))
rows.append(titled(row(wk, 6), 'Wreck: the empty hull charred (rhveh.js BURNT; bakeWreck passes load 0), three facings', size=13))
stack(rows, NAME + ' - Gate 4: C team colours and wreck', 'Front three-quarter empty and loaded, the Refinery unloading pose loaded, the conveyor side empty; the ore and hazard yellow are not in the mask.', 'C_team_wreck.png')

# ---- D: in game -----------------------------------------------------------------------------------------------------------
def shot(n, w):
    p = os.path.join(ING, n)
    if not os.path.exists(p): return None
    im = Image.open(p).convert('RGB'); return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
def crop_mid(n, w, h, k=1.0):
    p = os.path.join(ING, n)
    if not os.path.exists(p): return None
    im = Image.open(p).convert('RGB'); W, H = im.size; c = im.crop(((W - w) // 2, (H - h) // 2, (W + w) // 2, (H + h) // 2))
    return c.resize((round(w * k), round(h * k)), Image.LANCZOS) if k != 1 else c
rows = []
for n, t in (('lineup-pc-normal.png', 'PC 1440 x 900, normal zoom (3 screen px a game px), 1:1 crop'), ('lineup-iphone-normal.png', 'iPhone 13 (emulated), normal zoom, 1:1 crop of the 3x screenshot')):
    im = crop_mid(n, 1300, 520)
    if im: rows.append(titled(im, t, 'Left to right in each row: Ranger, btr (Soviet), Medium Tank, Ore Truck empty, Ore Truck loaded, Soviet Ore Truck loaded (the voxel truck, kept)'))
r2 = [titled(i, t, size=12) for i, t in ((crop_mid('lineup-pc-min.png', 640, 400), 'PC furthest out'), (crop_mid('lineup-iphone-min.png', 640, 400), 'iPhone furthest out'), (crop_mid('night-pc-normal.png', 640, 400), 'PC at midnight: headlights at the model\'s lamps')) if i]
if r2: rows.append(row(r2))
r3 = [titled(i, t, size=12) for i, t in ((crop_mid('dock-pc-loaded.png', 640, 420), 'Docked, loaded (PC normal)'), (crop_mid('dock-pc-emptied.png', 640, 420), 'Docked, at 20% (the ore gone; PC normal)')) if i]
if r3: rows.append(titled(row(r3), 'At the Refinery (world.js unload: facing up-right); the Soviet truck docked at its own Refinery on the right'))
r4 = [titled(i, t, size=12) for i, t in ((crop_mid('dock-iphone-loaded.png', 1100, 600, 0.6), 'Docked, loaded (iPhone normal)'), (crop_mid('dock-iphone-emptied.png', 1100, 600, 0.6), 'Docked, at 20% (iPhone normal)')) if i]
if r4: rows.append(row(r4))
r5 = [titled(i, t, size=12) for i, t in ((crop_mid('dock-close-loaded.png', 640, 420), 'Close (zoom 3.5: the masters\' own pixels), loaded'), (crop_mid('dock-close-emptied.png', 640, 420), 'Close, emptied'), (crop_mid('wreck.png', 640, 420), 'Wrecks: Allied loaded, Allied empty, Soviet (voxel); a live truck below')) if i]
if r5: rows.append(row(r5))
stack(rows, NAME + ' - Gate 4: D in game', 'harv_check.js in the RA2 build (headless Chromium; the iPhone is emulated, not a physical phone). MP4s: dock-pc.mp4, dock-iphone.mp4.', 'D_ingame.png')
