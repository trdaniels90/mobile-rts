"""Gate 4 (production and integration) review sheets for the Soviet Wheeled APC, btr, from its packed sheets (vehicles/btr/).
A copy of apc_gate4_sheet.py (the Allied APC's tool is kept as it was accepted):
  A  asset inventory: files and sizes, sheet sizes, frame sizes, decoded texture memory, dimensions, manifest
  C  the layers apart at the eight directions: body, weapon mount, machine gun, the body's ground shadow, the gun's shadow,
     and all of them put together as the game draws them (vehicle_compose.py)
  E  the build-menu picture (the game's backdrop, every side's colours) and the wreck (the sheets charred exactly as rhveh.js
     BURNT does, enlarged and at gameplay size, beside the approved Heavy Tank's), with in-game shots when given
  I  technical validation: the numbers from the checks (a JSON file written by the caller)
    python3 tools/blender/preview/btr_gate4_sheet.py <repo> <out dir> [--wreck-shot <png>] [--validation <json>]
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

a = sys.argv[1:]; repo, OUT = a[0], a[1]; opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
os.makedirs(OUT, exist_ok=True)
TYP, NAME = 'btr', 'Soviet Wheeled APC (btr)'
D = os.path.join(repo, 'vehicles', TYP); man = json.load(open(os.path.join(D, 'manifest.json'))); R, N = man['R'], man['facings']
BG, FG, DIM, PANEL, GRASS = (22, 23, 26), (236, 236, 236), (165, 165, 170), (40, 42, 48), (96, 108, 58)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
LAB = ['down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right', 'right']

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
def textbox(lines, w=1300, size=14):
    t = Image.new('RGB', (w, 22 * len(lines) + 12), BG); d = ImageDraw.Draw(t)
    for k, l in enumerate(lines): d.text((6, 6 + 22 * k), l, fill=FG if not l.startswith('  ') else DIM, font=F(size))
    return t
def cell(im, w, h, bg=PANEL, k=1.0):
    c = Image.new('RGBA', (w, h), bg + (255,)); im2 = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.NEAREST if k >= 1 else Image.LANCZOS)
    c.alpha_composite(im2, ((w - im2.width) // 2, (h - im2.height) // 2)); return c
def burn(im):   # rhveh.js sheetFor '#burnt': soot, dark, with a little warmth left in the lights
    c = np.asarray(im).astype(float); L = c[..., :3] @ [0.299, 0.587, 0.114]
    o = np.dstack([np.minimum(255, L * 0.32 + 10), np.minimum(255, L * 0.32 * 0.92 + 8), np.minimum(255, L * 0.32 * 0.85 + 6), c[..., 3]])
    return Image.fromarray(o.astype('uint8'), 'RGBA')

# ---- A: inventory -------------------------------------------------------------------------------------------------------
files = sorted(os.listdir(D)); tot = sum(os.path.getsize(os.path.join(D, f)) for f in files)
lines = ['Files in vehicles/btr/ (all of them; sheets hash %s):' % man['hash']]
for f in files:
    p = os.path.join(D, f); sz = Image.open(p).size if f.endswith('.webp') else None
    lines.append('  %-18s %7.1f KB  %s' % (f, os.path.getsize(p) / 1024, '%d x %d px' % sz if sz else ''))
lines.append('Total on disk %.0f KB (the Allied APC 736 KB, Ranger 526 KB, Light Tank 816 KB, Medium 1.1 MB, Heavy 1.2 MB, Mammoth 1.9 MB)' % (tot / 1024))
cw, ch = man['size']; sw, sh = man['shadowSize']
dec = (cw * ch * 4 * 3 + sw * sh * 4) / 1048576
lines.append('Decoded while frames are made (then closed): colour, mask, lighting map %d x %d and shadow %d x %d = %.1f MB' % (cw, ch, sw, sh, dec))
fr = man['frames']
for part in ('hull', 'turret', 'barrel'):
    ws = [f[2] // R for f in fr[part]]; hs = [f[3] // R for f in fr[part]]
    lines.append('  %-7s 32 frames, %d-%d x %d-%d game px (at R 4: %d-%d x %d-%d px), offsets whole game px' % ({'hull': 'body', 'turret': 'mount', 'barrel': 'gun'}[part], min(ws), max(ws), min(hs), max(hs), min(ws) * R, max(ws) * R, min(hs) * R, max(hs) * R))
lines += ['Levels: 4 px a game px (the masters\' own pixels), 2 and 1 (the packer\'s, made once from the masters); one picture set for PC and phones',
          'Registration: mount picture centred zc %.1f game px above the ground at its pivot; pivot %.2f game px along the hull (ahead of the middle); gun on its trunnion, recoils along itself' % (man['turret']['zc'], man['turret']['off']),
          'Muzzle: %.2f game px out from the mount\'s pivot, %.2f above its picture centre (the gun tip %.2f ahead of the unit\'s centre)' % (man['muzzle']['len'], man['muzzle']['lift'], man['muzzle']['len'] + man['turret']['off']),
          'Model: hull 24.9 x 12.8 game px (25.5 x 13.2 overall), main roof 7.5, mount top 9.53; data.js unchanged (size len 25 x wid 13, tz 10, collision r 9, speed, armour, weapon, carry 5, cost)',
          'Source: tools/blender/btr_hd.py, concept C Scalloped Flanks (Gate 2 approved dc653b1, Gate 3 approved aac49c9); masters in Soviet red (manifest native soviets)']
rows = [titled(textbox(lines), 'Asset inventory')]
sheets = [(Image.open(os.path.join(D, n)).convert('RGBA'), n) for n in ('color.webp', 'mask.webp', 'normal.webp', 'shadow.webp')]
for im, n in sheets:
    bg = Image.new('RGBA', im.size, (60, 62, 68, 255)); bg.alpha_composite(im) if n != 'mask.webp' else bg.paste(im.convert('RGB'))
    rows.append(titled(bg.resize((im.width // 2, im.height // 2), Image.LANCZOS), n + ' (shown at half size)', size=13))
stack(rows, NAME + ' - Gate 4: A. asset inventory', 'vehicles/btr/ as packed by tools/blender/pack.py from the 32-facing production layers.', 'A_inventory.png')

# ---- C: layers apart --------------------------------------------------------------------------------------------------------
col = Image.open(os.path.join(D, 'color.webp')).convert('RGBA'); shd = Image.open(os.path.join(D, 'shadow.webp')).convert('RGBA')
def frm(sheet, f, shadow=False):
    c = sheet.crop((f[0], f[1], f[0] + f[2], f[1] + f[3]))
    if shadow: s = Image.new('RGBA', c.size, (0, 0, 0, 0)); s.putalpha(c.getchannel('A')); return s
    return c
rows = []
hdr = ['body (hull)', 'weapon mount', 'machine gun', 'body shadow', 'gun shadow', 'put together']
cells = [titled(row([titled(Image.new('RGB', (150, 1), BG), h, size=12) for h in hdr], 8), 'Each row a direction (facing index of 32); layers at R 4 x1.5 (mount, gun and gun shadow x4)', size=13)]
for k in range(8):
    i = k * 4; parts = [frm(col, man['frames']['hull'][i]), frm(col, man['frames']['turret'][i]), frm(col, man['frames']['barrel'][i]),
                        frm(shd, man['shadows']['hull'][i], True), frm(shd, man['shadows']['barrel'][i], True), compose(repo, TYP, face=i * 2 * math.pi / N, shadow=True)]
    cs = [cell(p, 150, 150, (200, 200, 196) if j in (3, 4) else GRASS if j == 5 else PANEL, 4.0 if j in (1, 2, 4) else 1.5) for j, p in enumerate(parts)]   # (the small mount, gun and gun shadow at x4)
    cells.append(titled(row(cs, 8), 'facing %d (%s)' % (i, LAB[k]), size=12))
rows.append(row([cells[0]]))
for c in cells[1:]: rows.append(c)
stack(rows, NAME + ' - Gate 4: C. layers', 'Body, the turning mount, the recoiling gun and their ground shadows: separate frames, each on a whole game-px offset about its pivot.', 'C_layers.png', gap=6)

# ---- E: build-menu picture and wreck -----------------------------------------------------------------------------------------
cam = Image.open(os.path.join(D, 'cameo.webp')).convert('RGBA'); cmk = Image.open(os.path.join(D, 'cameo_mask.webp')).convert('L').resize(cam.size)
def backdrop(im):   # rhveh.js cameoPic: makeCameo's backdrop at 4 x 64 x 48, the vehicle on it
    W, H = 256, 192; g = Image.new('RGBA', (W, H)); px = g.load()
    stops = [(0, (0x26, 0x31, 0x3b)), (0.5, (0x46, 0x52, 0x5c)), (0.52, (0x4c, 0x55, 0x30)), (1, (0x26, 0x2c, 0x16))]
    for y in range(H):
        t = y / (H - 1); j = max(i for i in range(3) if stops[i][0] <= t); (t0, c0), (t1, c1) = stops[j], stops[j + 1]; f = (t - t0) / (t1 - t0)
        c = tuple(round(c0[q] * (1 - f) + c1[q] * f) for q in range(3))
        for x in range(W): px[x, y] = c + (255,)
    bb = im.getbbox(); v = im.crop(bb); k = min(W * 0.92 / v.width, H * 0.86 / v.height); v = v.resize((round(v.width * k), round(v.height * k)), Image.LANCZOS)
    g.alpha_composite(v, ((W - v.width) // 2, (H - v.height) // 2 + 6)); return g
cameo_shot = opt('--cameo-shot')
rows = [row([titled(backdrop(cam), 'Build-menu picture (from the model, R 12, makeCameo\'s view)', size=13)] +
            ([titled(Image.open(cameo_shot), 'The game\'s build menu (overlap.js): Soviet main and teammate from the model; the Allies\' colours (they cannot build it) keep the voxel picture', size=13)] if cameo_shot and os.path.exists(cameo_shot) else []))]
wr = []
for t in (TYP, 'htank'):
    for f in (0.6, 2.4):
        im = compose(repo, t, face=f); b = burn(im); b.info['centre'] = im.info['centre']; wr.append((t, f, b))
big = [cell(b, 300, 220, GRASS, 2.0 if t == TYP else 1.5) for t, f, b in wr]
rows.append(titled(row(big), 'Wreck: the sheets charred exactly as rhveh.js BURNT does (btr x2, Heavy Tank x1.5 - R 4 masters)',
                   'The established pipeline: the same pictures, soot-dark with a little warmth left in the lights; in play it is then painted into the ground under the smoke.'))
small = [cell(b, 120, 90, GRASS, 0.75) for t, f, b in wr]
rows.append(titled(row(small), 'The same at gameplay size (3 px a game px): btr, btr, Heavy Tank, Heavy Tank'))
ws = opt('--wreck-shot')
if ws and os.path.exists(ws): rows.append(titled(Image.open(ws), 'In play (PC, close zoom): two btr wrecks and a Heavy Tank wreck after the fires, a live btr for comparison'))
stack(rows, NAME + ' - Gate 4: E. build-menu picture and wreck', 'Both from the approved model\'s production renders; nothing drawn by hand.', 'E_cameo_wreck.png')

# ---- F, G, H: in-game screenshots (btr_check.js lineup / fire, battle.js) ----------------------------------------------
def crop(path, box=None, k=1.0):
    im = Image.open(path).convert('RGB')
    if box: im = im.crop(box)
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS) if k != 1 else im
ld, bd = opt('--lineup-dir'), opt('--battle-dir')
if ld:
    rows = [titled(crop(os.path.join(ld, 'lineup-pc-normal.png'), (520, 290, 1080, 520)), 'PC 1440 x 900 at 1x, normal zoom (3 px a game px): device pixels',
                   'Columns: Allied APC (locked), Heavy Tank, Medium Tank R7, btr (Soviet side, its own red); rows facing down-right, left, up-right. Village at noon; every vehicle drawn by the game.'),
            titled(crop(os.path.join(ld, 'lineup-iphone-normal.png'), (820, 290, 1680, 650), 0.8), 'Emulated iPhone 13 landscape, normal zoom (4.5 device px a game px), shown at 0.8')]
    stack(rows, NAME + ' - Gate 4: F. in play, beside the locked APC', 'In the RA2 build: the btr from its packed sheets, the approved vehicles from theirs. Emulated iPhone, not a physical one.', 'F_gameplay.png')
    rows = [row([titled(crop(os.path.join(ld, 'lineup-pc-normal.png'), (0, 0, 1265, 900), 0.5), 'PC normal zoom (3 px a game px), shown at half size'),
                 titled(crop(os.path.join(ld, 'lineup-pc-min.png'), (0, 0, 1265, 900), 0.5), 'PC furthest out (2 px a game px), shown at half size')]),
            row([titled(crop(os.path.join(ld, 'lineup-iphone-normal.png'), None, 0.3), 'Emulated iPhone 13, normal zoom, shown at 0.3'),
                 titled(crop(os.path.join(ld, 'lineup-iphone-min.png'), None, 0.3), 'Emulated iPhone 13, furthest out (0.75 CSS px a game px), shown at 0.3')]),
            row([titled(crop(os.path.join(ld, 'lineup-pc-min.png'), (580, 340, 960, 510), 2.0), 'PC furthest out, enlarged x2 (nearest pixels kept by Lanczos)'),
                 titled(crop(os.path.join(ld, 'lineup-iphone-min.png'), (960, 410, 1400, 620), 2.0), 'iPhone furthest out, enlarged x2')])]
    stack(rows, NAME + ' - Gate 4: G. normal and furthest zoom', 'The same line-up as F at both zoom limits.', 'G_zoom.png')
if bd:
    rows = [row([titled(crop(os.path.join(bd, 'r-pc-1.png'), None, 0.6), 'PC: four Allied APCs and four btrs drive in and fight (shown at 0.6)'),
                 titled(crop(os.path.join(bd, 'r-pc-close.png'), None, 0.6), 'PC close: guns turning on the targets, tracers from the gun tips')]),
            row([titled(crop(os.path.join(bd, 'r-iphone-1.png'), None, 0.4), 'Emulated iPhone 13 (shown at 0.4)'), titled(crop(os.path.join(bd, 'r-iphone-close.png'), None, 0.4), 'Emulated iPhone 13, close')])]
    fs = os.path.join(ld or '', 'fire-1.png')
    if ld and os.path.exists(fs): rows.append(titled(crop(fs, (420, 260, 1260, 800)), 'Eight btrs each firing in its own direction (btr_check.js fire): each tracer leaves its drawn gun tip'))
    stack(rows, NAME + ' - Gate 4: H. btrs moving and engaging', 'MP4s of the battle on PC and iPhone beside this sheet. Emulated devices (software WebGL).', 'H_battle.png')

# ---- I: validation -------------------------------------------------------------------------------------------------------------
vj = opt('--validation')
if vj and os.path.exists(vj):
    V = json.load(open(vj))
    stack([titled(textbox(V['lines'], 1500), 'Technical validation')], NAME + ' - Gate 4: I. technical validation',
          'Emulated devices (Playwright, software WebGL): no physical iPhone was used.', 'I_validation.png')
