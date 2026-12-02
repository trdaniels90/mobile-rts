"""Pack a vehicle's production layers (rh_vehicle.py production mode) into the game's sheets: vehicles/<type>/.
  python3 tools/blender/pack.py <layers dir> <repo> <type> --muzzle <len> <lift> --turret-off <px> [--cameo <dir> [--cameo-w <px>]]
      [--muzzle-side <px> --gun-sides <s,s,...>] [--native <faction>] [--check]
Every frame is trimmed to what it shows, on a grid of R pixels (one game px) about the picture's centre, so its offset from
its pivot is a whole number of game px at every size the game makes of it (no jitter as it turns). Colour, team mask and
lighting map share one layout (color.webp, mask.webp, normal.webp); the ground shadows have their own (shadow.webp, alpha
= darkness). manifest.json: R, facings, frames {hull, turret, barrel: [x, y, w, h, ox, oy] in sheet px and game px},
shadows {hull, barrel}, turret {off, zc}, muzzle {len, lift}, and the hash of the sheets (the game asks for them with it).
More guns (the layers' 'guns': barrel, barrel2...): frames and shadows for each, and guns [{layer, side}] (--gun-sides: world.js's
src.barrel of each, -1 or 1), muzzle.side (--muzzle-side: game px from the turret's middle line to each gun's).
--native: the faction whose colours the masters are rendered in (rhveh.js uses them as they are for it; default the Allies).
layers.json 'overlays' (e.g. the Ore Truck's 'heap'): hull-fixed layers packed beside the hull (frames only); a turret or gun
layer empty at every facing is left out (a vehicle without them).
--check: exit 1 if the sheets in the repo differ from what these layers make (bytes compared through the hash)."""
import sys, os, json, hashlib, io
from PIL import Image
args = sys.argv[1:]
src, repo, typ = args[0], args[1], args[2]
opt = lambda k, n=1: [float(v) for v in args[args.index(k) + 1: args.index(k) + 1 + n]] if k in args else None
CHECK = '--check' in args
meta = json.load(open(os.path.join(src, 'layers.json')))
N, R, S, ZC = meta['n'], meta['R'], meta['S'], meta['zc']
GUNS = meta.get('guns', ['barrel'])
C = S // 2
SHEET = 2048

def trim(imgs):
    """The box (x0, y0, x1, y1) holding every visible pixel of imgs, widened to the grid of R about the centre."""
    box = None
    for im in imgs:
        b = im.getchannel('A').point(lambda v: 255 if v > 0 else 0).getbbox()
        if b: box = b if not box else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    if not box: box = (C, C, C + R, C + R)
    g = lambda v, up: C + ((v - C + (R - 1 if up else 0)) // R) * R
    return (g(box[0], 0), g(box[1], 0), g(box[2], 1), g(box[3], 1))

class Shelf:
    def __init__(self): self.x = self.y = self.h = 0; self.W = 0; self.H = 0
    def put(self, w, h):   # (every spot on a multiple of R, with R px between: the smaller sheets keep the same layout, halved)
        if self.x + w > SHEET: self.y += self.h + R; self.x = 0; self.h = 0
        at = (self.x, self.y); self.x += w + R; self.h = max(self.h, h); self.W = max(self.W, self.x); self.H = max(self.H, self.y + self.h)
        return at

L = lambda lay, i: Image.open(os.path.join(src, lay, '%02d.png' % i)).convert('RGBA')
frames, shadows, items, sitems = {}, {}, [], []
pk, spk = Shelf(), Shelf()
# A vehicle without a turret or gun (the Ore Truck): those layers come out empty at every facing and are left out of the
# sheets and the manifest (rhveh.js then draws the hull alone). Overlays (layers.json 'overlays', the Ore Truck's ore 'heap'):
# extra hull-fixed layers in the same layout (colour, mask, lighting map; no shadow), centred as the hull.
OVER = meta.get('overlays', [])
blank = lambda lay: lay != 'hull' and all(L(lay, i).getchannel('A').getbbox() is None for i in range(N))
LAYS = [l for l in ['hull', 'turret'] + GUNS if not blank(l)] + OVER
GUNS = [g for g in GUNS if g in LAYS]
for lay in LAYS:
    frames[lay] = []
    for i in range(N):
        col, msk, nrm = L(lay, i), L(lay + '_mask', i), L(lay + '_nrm', i)
        x0, y0, x1, y1 = trim([col])
        w, h = x1 - x0, y1 - y0; at = pk.put(w, h)
        items.append((at, (x0, y0, x1, y1), col, msk, nrm))
        frames[lay].append([at[0], at[1], w, h, (x0 - C) // R, (y0 - C) // R])
for lay in ['hull_sh'] + [g + '_sh' for g in GUNS]:
    shadows[lay[:-3]] = []
    for i in range(N):
        sh = L(lay, i); x0, y0, x1, y1 = trim([sh]); w, h = x1 - x0, y1 - y0; at = spk.put(w, h)
        sitems.append((at, (x0, y0, x1, y1), sh))
        shadows[lay[:-3]].append([at[0], at[1], w, h, (x0 - C) // R, (y0 - C) // R])
W, H = pk.W, pk.H
color, mask, normal = Image.new('RGBA', (W, H)), Image.new('RGB', (W, H)), Image.new('RGBA', (W, H))
for at, box, col, msk, nrm in items:
    color.paste(col.crop(box), at)
    m = msk.crop(box); a = col.crop(box).getchannel('A')
    mv = Image.composite(m.convert('L'), Image.new('L', m.size, 0), m.getchannel('A'))   # (white where team colour shows)
    mask.paste(Image.merge('RGB', (mv, mv, mv)), at)
    n = nrm.crop(box); na = Image.composite(n.getchannel('A').point(lambda v: 255 if v > 0 else 0), Image.new('L', n.size, 0), a.point(lambda v: 255 if v > 0 else 0))
    n.putalpha(na); normal.paste(n, at)
# The colour frames at 2 and 1 px a game px, made here once from the masters: Lanczos down (each frame on its own, so
# nothing bleeds between them) and a light unsharp mask, the template's finishing at that size, instead of the game
# shrinking them as it loads (rhveh.js used a canvas resize there, which softened them).
from PIL import ImageFilter
levels = {}
for k, (rad, pct) in ((2, (0.6, 55)), (1, (0.5, 70))):
    lv = Image.new('RGBA', ((W + R - 1) // R * k, (H + R - 1) // R * k))
    for at, box, col, msk, nrm in items:
        c = col.crop(box); w2, h2 = c.width * k // R, c.height * k // R
        sm = c.resize((w2, h2), Image.LANCZOS); a = sm.getchannel('A')
        rgb = sm.convert('RGB').filter(ImageFilter.UnsharpMask(radius=rad, percent=pct, threshold=0)); rgb.putalpha(a)
        lv.paste(rgb, (at[0] * k // R, at[1] * k // R))
    levels[k] = lv
shadow = Image.new('RGBA', (spk.W, spk.H))
for at, box, sh in sitems:
    c = sh.crop(box); s2 = Image.new('RGBA', c.size, (0, 0, 0, 0)); s2.putalpha(c.getchannel('A')); shadow.paste(s2, at)

def webp(im):
    b = io.BytesIO(); im.save(b, 'WEBP', lossless=True, quality=100, method=6, exact=True); return b.getvalue()
files = {'color.webp': webp(color), 'mask.webp': webp(mask), 'normal.webp': webp(normal), 'shadow.webp': webp(shadow),
         'color_2.webp': webp(levels[2]), 'color_1.webp': webp(levels[1])}
cam = opt('--cameo-w')   # the build-menu picture (rh_vehicle.py cameo mode), its layers dir after --cameo
if '--cameo' in args:
    cd = args[args.index('--cameo') + 1]; ci = Image.open(os.path.join(cd, 'cameo.png')).convert('RGBA'); cmk = Image.open(os.path.join(cd, 'cameo_mask.png')).convert('RGBA')
    bb = ci.getchannel('A').point(lambda v: 255 if v > 4 else 0).getbbox(); ci, cmk = ci.crop(bb), cmk.crop(bb)
    cw = int(cam[0]) if cam else 240; ch = round(ci.height * cw / ci.width)
    sm = ci.resize((cw, ch), Image.LANCZOS); a2 = sm.getchannel('A')
    rgb = sm.convert('RGB').filter(ImageFilter.UnsharpMask(radius=0.6, percent=60, threshold=0)); rgb.putalpha(a2)
    mv = cmk.resize((cw, ch), Image.LANCZOS); mv = Image.composite(mv.convert('L'), Image.new('L', mv.size, 0), mv.getchannel('A'))
    files['cameo.webp'] = webp(rgb); files['cameo_mask.webp'] = webp(Image.merge('RGB', (mv, mv, mv)))
h = hashlib.sha1(b''.join(files[k] for k in sorted(files))).hexdigest()[:12]
mz = opt('--muzzle', 2) or [0, 0]; toff = (opt('--turret-off') or [0])[0]
man = {'type': typ, 'R': R, 'facings': N, 'hash': h, 'style': meta.get('style'), 'sheets': {k.split('.')[0]: k for k in files}, 'levels': [2, 1],
       'size': [W, H], 'shadowSize': [spk.W, spk.H], 'turret': {'off': toff, 'zc': ZC}, 'muzzle': {'len': mz[0], 'lift': mz[1]},
       'frames': frames, 'shadows': shadows}
if OVER: man['overlays'] = OVER
if len(GUNS) > 1:
    sides = [int(v) for v in args[args.index('--gun-sides') + 1].split(',')]
    man['guns'] = [{'layer': g, 'side': sd} for g, sd in zip(GUNS, sides)]
    man['muzzle']['side'] = (opt('--muzzle-side') or [0])[0]
if '--native' in args: man['native'] = args[args.index('--native') + 1]
out = os.path.join(repo, 'vehicles', typ)
if CHECK:
    old = json.load(open(os.path.join(out, 'manifest.json'))) if os.path.exists(os.path.join(out, 'manifest.json')) else {}
    print('sheets', 'current' if old.get('hash') == h else 'STALE'); sys.exit(0 if old.get('hash') == h else 1)
os.makedirs(out, exist_ok=True)
for k, v in files.items(): open(os.path.join(out, k), 'wb').write(v)
json.dump(man, open(os.path.join(out, 'manifest.json'), 'w'), separators=(',', ':'))
tot = sum(len(v) for v in files.values())
print('packed %s: %dx%d colour/mask/normal, %dx%d shadow, %d frames + %d shadows, %.0f KB on disk, hash %s'
      % (typ, W, H, spk.W, spk.H, sum(len(v) for v in frames.values()), sum(len(v) for v in shadows.values()), tot / 1024, h))
