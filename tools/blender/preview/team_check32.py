"""Team colours of a packed vehicle at every facing, in every side's colours, at every frame size the game makes
(Red Horizon vehicle art standard; made for the Allied Ranger's Gate 4).
    python3 tools/blender/preview/team_check32.py <repo> <type> [<out.png>]
For each level the game uses (4: the masters' own pixels; 2 and 1: the packer's color_2 / color_1 with the mask scaled to
them, as rhveh.js maskAt does) and each frame (hull, turret, every gun, all facings), the sheet is recoloured exactly as
rhveh.js sheetFor does (the masters' light and dark mapped onto the side's ramp through the mask) and counted:
  - blue left outside the mask: strongly blue, opaque pixels the mask does not cover (they would stay the native blue
    for every other side);
  - recoloured but not team colour: pixels the mask covers that are not blue in the masters (windows, tyres, guns,
    armour would change colour);
and, with an output path, a contact sheet of all facings (hull, mount and gun put together as the game draws them, at 3 px a
game px) in all six colours, with the totals.
"""
import math, os, re, sys, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

repo, typ = sys.argv[1], sys.argv[2]; outp = sys.argv[3] if len(sys.argv) > 3 else None
D = os.path.join(repo, 'vehicles', typ); man = json.load(open(os.path.join(D, 'manifest.json'))); R, N = man['R'], man['facings']
src = open(os.path.join(repo, 'src', 'data.js')).read(); fac = src[src.index('const FACTIONS'):src.index('};', src.index('const FACTIONS'))]
PALS = []
for side in ('allies', 'soviets'):
    blk = fac[fac.index(side + ':'):]
    for kk in ('pal', 'alt', 'alt2'):
        m = re.search(kk + r": \{ main: '(#\w+)', light: '(#\w+)', dark: '(#\w+)', deep: '(#\w+)' \}", blk)
        PALS.append(('%s %s' % (side.capitalize(), {'pal': 'main', 'alt': 'teammate', 'alt2': 'third'}[kk]), side == man.get('native', 'allies') and kk == 'pal',
                     [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in (m.group(4), m.group(3), m.group(1), m.group(2))]))

def ramp(col, mk):   # rhveh.js rampOf: from the masters (level 4)
    L = col[..., 0] * 0.299 + col[..., 1] * 0.587 + col[..., 2] * 0.114; t = (mk > 200) & (col[..., 3] > 200)
    h = np.bincount(np.round(L[t]).astype(int), minlength=256); c = np.cumsum(h); n = t.sum()
    return int(np.searchsorted(c, n * 0.04)), int(np.searchsorted(c, n * 0.97))
def recolour(col, mk, stops, lo, hi):   # rhveh.js sheetFor
    L = col[..., 0] * 0.299 + col[..., 1] * 0.587 + col[..., 2] * 0.114; t = np.clip((L - lo) / max(1, hi - lo), 0, 1)
    st = [0, 0.35, 0.7, 1]; c = np.zeros(L.shape + (3,))
    for j in range(3):
        f = np.clip((t - st[j]) / (st[j + 1] - st[j]), 0, 1); sel = (t >= st[j]) & ((t <= st[j + 1]) if j == 2 else (t < st[j + 1]))
        for ch in range(3): c[..., ch] = np.where(sel, stops[j][ch] * (1 - f) + stops[j + 1][ch] * f, c[..., ch])
    a = (mk / 255.0) * (col[..., 3] > 0); o = col.astype(float).copy()
    for ch in range(3): o[..., ch] = col[..., ch] + (c[..., ch] - col[..., ch]) * a
    return o
SOV = man.get('native', 'allies') == 'soviets'   # (masters in Soviet red, the btr: the team colour looked for is red, amber lamps excepted)
TC = 'red' if SOV else 'blue'
if SOV: blue = lambda c: (c[..., 0] > c[..., 1] + 60) & (c[..., 0] > c[..., 2] + 45) & (c[..., 1] < c[..., 2] + 25) & (c[..., 3] > 200)
else: blue = lambda c: (c[..., 2] > c[..., 0] + 60) & (c[..., 2] > c[..., 1] + 45) & (c[..., 3] > 200)
loose = (lambda c: (c[..., 0] > c[..., 1] + 20) & (c[..., 0] > c[..., 2] + 12)) if SOV else (lambda c: (c[..., 2] > c[..., 0] + 20) & (c[..., 2] > c[..., 1] + 12))
col4 = np.asarray(Image.open(os.path.join(D, man['sheets']['color'])).convert('RGBA')).astype(int)
mk4i = Image.open(os.path.join(D, man['sheets']['mask'])).convert('L'); mk4 = np.asarray(mk4i).astype(int)
lo, hi = ramp(col4, mk4)
report = {}
for k in [R] + list(man.get('levels', [])):
    if k == R: col, mk = col4, mk4
    else:
        ci = Image.open(os.path.join(D, man['sheets']['color_%d' % k])).convert('RGBA'); col = np.asarray(ci).astype(int)
        mk = np.asarray(mk4i.resize((round(mk4i.width * k / R), round(mk4i.height * k / R)), Image.BILINEAR).crop((0, 0, ci.width, ci.height))).astype(int)
    stray = wrong = 0; worst = (0, None)
    for part, frs in man['frames'].items():
        for i, f in enumerate(frs):
            x, y, w, h = [round(v * k / R) for v in f[:4]]
            if w <= 0 or h <= 0: continue
            c = col[y:y + h, x:x + w]; m = mk[y:y + h, x:x + w]
            s = int((blue(c) & (m < 60)).sum()); stray += s
            if s > worst[0]: worst = (s, '%s %d' % (part, i))
            # recoloured but not team colour: mask over 128 on clearly non-blue pixels (grey, black, white stars excluded by the mask)
            nb = (c[..., 3] > 200) & ~loose(c) & (m > 128)
            wrong += int(nb.sum())
    report[k] = (stray, wrong, worst)
    print('level %d (%d px a game px): %s outside the mask %d px (worst %s: %d); masked but not %s %d px' % (k, k, TC, stray, worst[1], worst[0], TC, wrong))
if outp:
    F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
    FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
    K = 0.75; cells = []
    for i in range(N):
        c = compose(repo, typ, face=i * 2 * math.pi / N); m = compose(repo, typ, face=i * 2 * math.pi / N, sheet='mask')
        mk = Image.new('L', c.size, 0); mk.paste(m.convert('L'), (c.info['centre'][0] - m.info['centre'][0], c.info['centre'][1] - m.info['centre'][1]))
        ca, ma = np.asarray(c).astype(int), np.asarray(mk).astype(int)
        cells.append([Image.fromarray((ca if nat else np.dstack([recolour(ca, ma, st, lo, hi)[..., :3], ca[..., 3]])).clip(0, 255).astype('uint8'), 'RGBA') for _, nat, st in PALS])
    cw = max(x.width for r in cells for x in r); ch = max(x.height for r in cells for x in r); cw, ch = round(cw * K) + 6, round(ch * K) + 6
    W = 150 + N * cw; H = 70 + len(PALS) * ch + 90
    s = Image.new('RGB', (W, H), (22, 23, 26)); d = ImageDraw.Draw(s)
    d.text((10, 8), '%s: every facing in every side\'s colours (recoloured through the mask as rhveh.js does; 3 px a game px)' % typ, fill=(236, 236, 236), font=FB(18))
    for j, (nm, nat, _) in enumerate(PALS):
        d.text((10, 70 + j * ch + ch // 2 - 7), nm + (' (as rendered)' if nat else ''), fill=(236, 236, 236), font=F(12))
        for i in range(N):
            im = cells[i][j]; im = im.resize((round(im.width * K), round(im.height * K)), Image.LANCZOS)
            bg = Image.new('RGBA', (cw, ch), (96, 108, 58, 255)); bg.alpha_composite(im, ((cw - im.width) // 2, (ch - im.height) // 2)); s.paste(bg.convert('RGB'), (150 + i * cw, 70 + j * ch))
    for i in range(N): d.text((150 + i * cw + cw // 2 - 6, 50), str(i), fill=(165, 165, 170), font=F(11))
    y = 70 + len(PALS) * ch + 12
    for k, (st, wr, wo) in report.items():
        d.text((10, y), 'Frames at %d px a game px: %s outside the mask %d px%s; masked but not %s %d px' % (k, TC, st, ' (worst %s: %d)' % (wo[1], wo[0]) if wo[0] else '', TC, wr), fill=(236, 236, 236), font=F(13)); y += 22
    s.save(outp); print('wrote', outp, s.size)
