"""Sheets and numbers for a res_audit.js run (V13 HD quality investigation, 2026-12-04).
    python3 tools/blender/preview/res_audit_sheets.py <repo> <run dir> <out dir>
- crops/<mode>-{tank,trees,ground}.png: unscaled crops of each mode's screenshot, at the device's own pixels (the same CSS
  areas round the Medium Tank in every mode);
- <device>-crops.png: those crops side by side, unscaled, labelled;
- tank-chain-<mode>.png: where the Medium Tank's detail goes, all at the screen's pixels: the approved 4x masters sized
  straight to the screen (Lanczos: the ideal), the ideal at the canvas's pixels then stretched by the browser to the screen,
  the ideal at the frame's pixels then to the canvas and the screen (only when the frame is not the canvas's size), and the
  game's own picture;
- metrics.json: per mode, detail kept (the fidelity tool's measure: fine contrast inside the tank, against the ideal) for each.
"""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(__file__))
from vehicle_compose import compose

repo, run, out = sys.argv[1:4]
os.makedirs(os.path.join(out, 'crops'), exist_ok=True)
rows = json.load(open(os.path.join(run, 'rows.json')))
try:
    F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 15); FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
except OSError:
    F = FB = ImageFont.load_default()
# CSS areas, relative to the tank's ground point (CSS px): [dx, dy, w, h]
AREAS = {'tank': [-50, -40, 100, 66], 'trees': [150, -60, 110, 110], 'ground': [-150, 60, 100, 56]}
ref = compose(repo, 'mtank', face=2.35); R = ref.info['R']
lum = lambda a: a[..., 0] * 0.299 + a[..., 1] * 0.587 + a[..., 2] * 0.114


def lapstd(L, m):
    k = np.zeros_like(L); k[1:-1, 1:-1] = 4 * L[1:-1, 1:-1] - L[:-2, 1:-1] - L[2:, 1:-1] - L[1:-1, :-2] - L[1:-1, 2:]
    return float(k[m].std())


def sized(img, s, f=Image.LANCZOS):
    return img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), f)


def find(shot, ideal):
    """Where the ideal tank sits in the shot (least mean difference over its opaque pixels), coarse then fine."""
    A = lum(np.asarray(shot.convert('RGB'), np.float32)); B = lum(np.asarray(ideal.convert('RGB'), np.float32)); M = np.asarray(ideal.getchannel('A')) > 250
    H, W = B.shape; best = None
    for step, rng in ((3, None), (1, 4)):
        ys = range(0, A.shape[0] - H + 1, step) if rng is None else range(max(0, best[2] - rng), min(A.shape[0] - H, best[2] + rng) + 1)
        xs = range(0, A.shape[1] - W + 1, step) if rng is None else range(max(0, best[1] - rng), min(A.shape[1] - W, best[1] + rng) + 1)
        for y in ys:
            for x in xs:
                d = float(np.abs(A[y:y + H, x:x + W] - B)[M].mean())
                if best is None or d < best[0]: best = (d, x, y)
    return best


def kept(shot_rgb, x, y, ideal):
    B = lum(np.asarray(ideal.convert('RGB'), np.float32)); M = np.asarray(ideal.getchannel('A')) > 250
    inner = M.copy()
    for _ in range(2): inner[1:-1, 1:-1] &= inner[:-2, 1:-1] & inner[2:, 1:-1] & inner[1:-1, :-2] & inner[1:-1, 2:]
    A = lum(np.asarray(shot_rgb, np.float32))[y:y + B.shape[0], x:x + B.shape[1]]
    return round(lapstd(A, inner) / max(1e-6, lapstd(B, inner)), 3)


def onbg(img, bg=(70, 84, 44)):
    o = Image.new('RGB', img.size, bg); o.paste(img, (0, 0), img); return o


metrics = {}
for r in rows:
    shot = Image.open(os.path.join(run, r['id'] + '.png')).convert('RGB'); dpr = r['devicePixelRatio']
    tx, ty = r['tankCss']
    crops = {}
    for k, (dx, dy, w, h) in AREAS.items():
        box = tuple(round(v * dpr) for v in (tx + dx, ty + dy, tx + dx + w, ty + dy + h))
        crops[k] = shot.crop(box); crops[k].save(os.path.join(out, 'crops', '%s-%s.png' % (r['id'], k)))
    # the tank's chain, all at the screen's px a game px
    sc, cc, fr = r['screenPxPerGamePx'], r['canvasPxPerGamePx'], r['frame']['rs']
    ideal = sized(ref, sc / R)
    at_canvas = sized(sized(ref, cc / R), sc / cc, Image.BILINEAR)   # (a perfect canvas, stretched by the browser)
    chain = [('ideal: 4x masters to the screen', ideal)]
    if abs(sc - cc) > 0.01: chain.append(('ideal at the canvas (%.2f), browser stretch x%.2f' % (cc, sc / cc), at_canvas))
    if abs(fr - cc) > 0.05:   # (a frame of another size than the canvas: nearest at frame scale 1, as gl.js presents it)
        at_frame = sized(sized(sized(ref, fr / R), cc / fr, Image.NEAREST if fr <= 1 else Image.BILINEAR), sc / cc, Image.BILINEAR)
        chain.append(('ideal at the frame (%.2f), to canvas, to screen' % fr, at_frame))
    tc = crops['tank']; best = find(tc, ideal); _, x, y = best
    m = {'screen': sc, 'canvas': cc, 'frame': fr, 'level': r['vehicleLevel'], 'kept_game': kept(tc, x, y, ideal)}
    for lab, im in chain[1:]:
        m['kept_' + ('canvas' if lab.startswith('ideal at the canvas') else 'frame')] = kept(onbg(im if im.size == ideal.size else im.resize(ideal.size, Image.NEAREST)), 0, 0, ideal)
    metrics[r['id']] = m
    # the chain sheet, unscaled
    game = tc.crop((max(0, x - 8), max(0, y - 8), min(tc.width, x + ideal.width + 8), min(tc.height, y + ideal.height + 8)))
    pics = [(lab, onbg(im)) for lab, im in chain] + [('in game (kept %d%%)' % round(m['kept_game'] * 100), game)]
    tw = lambda t, f: int(ImageDraw.Draw(Image.new('RGB', (1, 1))).textlength(t, font=f))
    W = sum(max(p.width, tw(lab, F)) for lab, p in pics) + 20 * len(pics) + 20; H = max(p.height for _, p in pics) + 70
    sh = Image.new('RGB', (max(W, 1500), H), (22, 22, 22)); d = ImageDraw.Draw(sh)
    d.text((10, 6), '%s: Medium Tank, screen %.2f px a game px, canvas %.2f, frame %.2f, tank pictures at %sx (unscaled)' % (r['id'], sc, cc, fr, r['vehicleLevel']), fill='white', font=FB)
    xo = 10
    for lab, p in pics:
        d.text((xo, 34), lab, fill='#ccc', font=F); sh.paste(p, (xo, 56)); xo += max(p.width, tw(lab, F)) + 20
    sh.save(os.path.join(out, 'tank-chain-%s.png' % r['id']))
json.dump(metrics, open(os.path.join(out, 'metrics.json'), 'w'), indent=1)

# crops side by side per device, unscaled
for dev in sorted({r['dev'] for r in rows}):
    rs = [r for r in rows if r['dev'] == dev]
    cols = [[Image.open(os.path.join(out, 'crops', '%s-%s.png' % (r['id'], k))) for k in AREAS] for r in rs]
    cw = [max(c.width for c in col) for col in cols]; rh = [max(col[i].height for col in cols) for i in range(len(AREAS))]
    sh = Image.new('RGB', (sum(cw) + 20 * len(cw) + 20, sum(rh) + 30 * len(rh) + 60), (22, 22, 22)); d = ImageDraw.Draw(sh)
    d.text((10, 6), dev + ': unscaled crops (device pixels), same CSS areas, zoom %.2f' % rs[0]['zoom'], fill='white', font=FB)
    xo = 10
    for r, col, w in zip(rs, cols, cw):
        yo = 40
        lab = '%s (canvas %sx, frame %s)' % (r['id'], r['dprUsed'], r['frame']['rs'])
        for i, c in enumerate(col):
            d.text((xo, yo), lab if i == 0 else '', fill='#ccc', font=F); sh.paste(c, (xo, yo + 20)); yo += rh[i] + 30
        xo += w + 20
    sh.save(os.path.join(out, '%s-crops.png' % dev))
print(json.dumps(metrics, indent=1))
