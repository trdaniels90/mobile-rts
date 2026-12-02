"""Production previews of a packed vehicle (workflow steps 11-12), everything from its sheets in vehicles/<type>/ as the game
draws them (vehicle_compose.py), beside the approved vehicles' own sheets.
    python3 tools/blender/preview/production_sheet.py <repo> <type> directions <out.png> [--refs mtank,htank] [--name "Allied Light Tank"]
        the eight directions close up (the masters at 2x), then each beside the approved vehicles at iPhone and PC size
    python3 tools/blender/preview/production_sheet.py <repo> <type> team <out.png> [--faces 0,3] [--name ...]
        every side's colours recoloured through the mask exactly as rhveh.js does (team_check.py's recolour), at two
        facings and the build-menu picture; reports any blue left outside the mask (the fixed blue optics excepted)
    python3 tools/blender/preview/production_sheet.py <repo> <type> turret <out.png>
        the hull at 8 facings with the turret at 8 others (independent turning about the turret's own pivot) and its
        shadow, to check the turret's alignment on the hull"""
import math, os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose, manifest

a = sys.argv[1:]; repo, typ, mode, out = a[0], a[1], a[2], a[3]
opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
NAME = opt('--name', typ)
LABELS = ['facing down-right', 'facing down', 'facing down-left', 'facing left', 'facing up-left', 'facing up', 'facing up-right', 'facing right']
REFNAME = {'mtank': 'Medium Tank (approved)', 'htank': 'Heavy Tank (approved)', 'ltank': 'Light Tank'}
BG, FG, DIM, GRASS, PAD = (20, 20, 22), (236, 236, 236), (160, 160, 165), (110, 122, 60, 255), 10
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)

def terrain(w, h, R, ground=('grounds/lakes/12.webp', (760, 380, 1000, 600))):
    g = Image.open(os.path.join(repo, ground[0])).convert('RGBA').crop(ground[1]); g = g.resize((g.width * R, g.height * R), Image.LANCZOS)
    t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t
def flat(im):
    if im.mode == 'RGB': return im
    o = Image.new('RGBA', im.size, BG + (255,)); o.alpha_composite(im); return o.convert('RGB')
def titled(im, title, sub=None, size=13):
    th = size + 10 + (14 if sub else 0); b = Image.new('RGB', (im.width, im.height + th), BG); b.paste(flat(im), (0, th))
    d = ImageDraw.Draw(b); d.text((5, 4), title, fill=FG, font=FB(size))
    if sub: d.text((5, size + 8), sub, fill=DIM, font=F(11))
    return b
def row(ims, gap=PAD):
    o = Image.new('RGB', (sum(i.width for i in ims) + gap * (len(ims) - 1), max(i.height for i in ims)), BG); x = 0
    for i in ims: o.paste(flat(i), (x, 0)); x += i.width + gap
    return o
def stack(rows, title, sub=None):
    W = max(r.width for r in rows) + 2 * PAD; head = 58 if sub else 40
    s = Image.new('RGB', (W, head + sum(r.height + PAD for r in rows) + PAD), BG); d = ImageDraw.Draw(s)
    d.text((PAD, 8), title, fill=FG, font=FB(22))
    if sub: d.text((PAD, 36), sub, fill=DIM, font=F(13))
    y = head
    for r in rows: s.paste(r, (PAD, y)); y += r.height + PAD
    s.save(out); print('wrote', out, s.size)
def lineup(items, R, gap_px=4):
    gap = gap_px * R; up = max(i.info['centre'][1] for i in items); dn = max(i.height - i.info['centre'][1] for i in items)
    s = terrain(sum(i.width for i in items) + gap * (len(items) + 1), up + dn + 2 * gap, R); x = gap
    for i in items: s.alpha_composite(i, (x, gap + up - i.info['centre'][1])); x += i.width + gap
    return s
def on_ground(im, R, pad_px=4):
    s = terrain(im.width + 2 * pad_px * R, im.height + 2 * pad_px * R, R); s.alpha_composite(im, (pad_px * R, pad_px * R)); return s

if mode == 'directions':
    refs = opt('--refs', 'mtank,htank').split(','); rows = []
    D = [compose(repo, typ, face=k * math.pi / 4, shadow=True) for k in range(8)]; R = D[0].info['R']
    W8 = max(d.width for d in D) + 8 * R; H8 = max(d.height for d in D) + 8 * R
    cells = []
    for k, d in enumerate(D):
        t = terrain(W8, H8, R); t.alpha_composite(d, ((W8 - d.width) // 2, (H8 - d.height) // 2))
        cells.append(titled(t.resize((t.width * 2, t.height * 2), Image.LANCZOS), '%d. %s' % (k + 1, LABELS[k])))
    rows += [titled(row(cells[:4]), 'The eight directions from the production sheets, the 4x masters at 2x (8 px a game px)'), row(cells[4:])]
    for spx, nm in ((2, 'PC normal zoom (2 screen px a game px)'), (3, 'iPhone normal zoom (3 screen px a game px)')):
        ims = []
        for k in range(8):
            s = lineup([compose(repo, t, face=k * math.pi / 4, shadow=True) for t in [typ] + refs], R)
            ims.append(titled(s.resize((round(s.width * spx / R), round(s.height * spx / R)), Image.LANCZOS), '%d. %s' % (k + 1, LABELS[k]), size=11))
        rows += [titled(row(ims[:4]), 'Gameplay size, actual pixels - ' + nm, 'In each: ' + ', '.join([NAME] + [REFNAME.get(r, r) for r in refs]) + '; all from their production sheets'), row(ims[4:])]
    stack(rows, NAME + ' - production: eight directions', 'Put together exactly as the game draws it (hull, turret on its pivot, gun, shadows), at one world scale with the approved tanks.')

if mode == 'team':
    src = open(os.path.join(repo, 'src', 'data.js')).read(); fac = src[src.index('const FACTIONS'):src.index('};', src.index('const FACTIONS'))]
    PALS = []
    for side in ('allies', 'soviets'):
        blk = fac[fac.index(side + ':'):]
        for k in ('pal', 'alt', 'alt2'):
            m = re.search(k + r": \{ main: '(#\w+)', light: '(#\w+)', dark: '(#\w+)', deep: '(#\w+)' \}", blk)
            PALS.append(('%s %s' % (side.capitalize(), {'pal': 'main', 'alt': 'teammate', 'alt2': 'third'}[k]), side, k,
                         [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in (m.group(4), m.group(3), m.group(1), m.group(2))]))
    native = manifest(repo, typ).get('native', 'allies')
    def pair(face):   # colour and mask on one canvas, aligned on the ground point
        c = compose(repo, typ, face=face); m = compose(repo, typ, face=face, sheet='mask'); mk = Image.new('L', c.size, 0)
        mk.paste(m.convert('L'), (c.info['centre'][0] - m.info['centre'][0], c.info['centre'][1] - m.info['centre'][1])); return c, mk
    def cameo():
        d = os.path.join(repo, 'vehicles', typ); man = manifest(repo, typ)
        c = Image.open(os.path.join(d, man['sheets']['cameo'])).convert('RGBA'); m = Image.open(os.path.join(d, man['sheets']['cameo_mask'])).convert('L').resize(c.size)
        return c, m
    def recolour(pic, mk, stops):   # rhveh.js sheetFor, as team_check.py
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
    def stray_blue(pic, mk):   # strongly blue, opaque pixels outside the mask (the cyan-blue optics are told apart by their green)
        im = np.asarray(pic).astype(int); m = np.asarray(mk)
        if native == 'soviets':   # (masters in Soviet red, the btr: red left outside the mask, amber lamps excepted)
            blue = (im[..., 0] > im[..., 1] + 60) & (im[..., 0] > im[..., 2] + 45) & (im[..., 1] < im[..., 2] + 25) & (im[..., 3] > 200) & (m < 60)
        else: blue = (im[..., 2] > im[..., 0] + 60) & (im[..., 2] > im[..., 1] + 45) & (im[..., 3] > 200) & (m < 60)
        return int(blue.sum()), int((im[..., 3] > 200).sum())
    sets = [('%s (%s)' % (LABELS[int(f)], 'hull and turret'), pair(int(f) * math.pi / 4)) for f in opt('--faces', '0,3').split(',')] + [('build-menu picture', cameo())]
    rows = []; report = []
    for title, (pic, mk) in sets:
        n, tot = stray_blue(pic, mk); report.append('%s: %d of %d px %s outside the mask' % (title, n, tot, 'red' if native == 'soviets' else 'blue'))
        k = 3 if title != 'build-menu picture' else 1
        tiles = []
        for name, side, key, stops in PALS:
            im = pic if (side == native and key == 'pal') else recolour(pic, mk, stops)
            g = on_ground(im, 1, 6); tiles.append(titled(g.resize((g.width * k, g.height * k), Image.LANCZOS), name + (' (masters as rendered)' if side == native and key == 'pal' else ''), size=11))
        m3 = mk.convert('RGBA'); g = on_ground(m3, 1, 6); tiles.append(titled(g.resize((g.width * k, g.height * k), Image.NEAREST), 'team-colour mask', size=11))
        rows.append(titled(row(tiles), title))
    print('\n'.join(report))
    stack(rows, NAME + ' - team colours', 'Recoloured through the mask exactly as rhveh.js does. ' + '; '.join(report) + '. The blue optics are fixed (not team colour).')

if mode == 'turret':
    R = manifest(repo, typ)['R']; cells = []
    for h in range(0, 8):
        ts = [(h + d) % 8 for d in (0, 2, 4, 6)]
        ims = [compose(repo, typ, face=h * math.pi / 4, tface=t * math.pi / 4, shadow=True) for t in ts]
        s = lineup(ims, R, 3); cells.append(titled(s.resize((s.width * 2, s.height * 2), Image.LANCZOS), 'hull %d: turret at %s' % (h + 1, ', '.join(str(t + 1) for t in ts)), size=11))
    stack([row(cells[:2]), row(cells[2:4]), row(cells[4:6]), row(cells[6:])], NAME + ' - turret turning on the hull',
          'Each hull facing (1-8 as the eight directions) with the turret ahead, right, behind and left of it, from the production sheets at 8 px a game px.')
