"""Verify a vehicle's production layers and packed sheets (Red Horizon vehicle art standard).
  python tools/blender/preview/verify_layers.py <layers dir> <repo> <type> [<preview dir> <out.png>]
- clipping: no layer picture has a visible pixel on its border;
- pivots: every packed frame's offset is a whole game px (no jitter as it turns) and its box holds its picture;
- turret alignment: each facing put together as the game does (hull at the unit, turret and gun at liftPt(zc) plus the
  turret's offset along the hull: art.js drawUnitBody) and, for the facings a preview has (the 8 directions: whole-tank
  renders), compared with it: the shift that matches best (should be 0, 0) and the mean difference;
- muzzle: the gun's tip in the gun layer (its farthest pixel along the gun) against the manifest's muzzle point.
Writes a contact sheet (preview | layers put together | difference) when given an output path."""
import sys, os, json, math
from PIL import Image, ImageChops
src, repo, typ = sys.argv[1:4]
prev = sys.argv[4] if len(sys.argv) > 4 else None; outp = sys.argv[5] if len(sys.argv) > 5 else None
man = json.load(open(os.path.join(repo, 'vehicles', typ, 'manifest.json')))
meta = json.load(open(os.path.join(src, 'layers.json')))
N, R, S = man['facings'], man['R'], meta['S']; C = S // 2
E = math.radians(float(os.environ.get("MT_ELEV", 30))); c45 = math.cos(math.pi / 4)   # (the game camera: 30 degrees since V12 Phase 1C; was 33.4)
proj = lambda x, y, z=0.0: ((x - y) * c45, (x + y) * c45 * math.sin(E) - z * math.cos(E))   # game px -> screen px
L = lambda lay, i: Image.open(os.path.join(src, lay, '%02d.png' % i)).convert('RGBA')
bad = []
GUNS = meta.get('guns', ['barrel'])   # (the Heavy Tank: barrel, barrel2)
SIDES = {g['layer']: g['side'] for g in man.get('guns', [])} or {'barrel': 0}
# clipping
for lay in ['hull', 'turret', 'hull_sh'] + GUNS + [g + '_sh' for g in GUNS]:
    for i in range(N):
        a = L(lay, i).getchannel('A'); px = a.load(); W, H = a.size
        if max([px[x, 0] for x in range(W)] + [px[x, H - 1] for x in range(W)] + [px[0, y] for y in range(H)] + [px[W - 1, y] for y in range(H)]):
            bad.append('clipped: %s %d' % (lay, i))
# pivots: whole game px offsets, boxes holding the pictures
for part, fr in list(man['frames'].items()) + [('shadow ' + k, v) for k, v in man['shadows'].items()]:
    for i, f in enumerate(fr):
        if any(float(v) != int(v) for v in f): bad.append('fractional offset: %s %d %s' % (part, i, f))
        if f[2] % R or f[3] % R: bad.append('frame not on the grid: %s %d' % (part, i))
print('clipping and pivots:', 'all %d facings fine' % N if not bad else bad[:10])

def assemble(i):
    """Facing i put together as the game draws it (no recoil), on a transparent S x S picture centred on the unit."""
    a = i * 2 * math.pi / N; off, zc = man['turret']['off'], man['turret']['zc']
    sx, sy = proj(off * math.cos(a), off * math.sin(a), zc)
    out = Image.new('RGBA', (S, S))
    out.alpha_composite(L('hull', i))
    t = Image.new('RGBA', (S, S)); t.paste(L('turret', i), (round(sx * R), round(sy * R)))
    bxs = []
    for gk in sorted(GUNS, key=lambda gk: proj(math.sin(a) * SIDES.get(gk, 0), -math.cos(a) * SIDES.get(gk, 0))[1]):   # (far gun first)
        bx = Image.new('RGBA', (S, S)); bx.paste(L(gk, i), (round(sx * R), round(sy * R))); bxs.append(bx)
    front = proj(math.cos(a), math.sin(a))[1] > 0
    for im in ([t] + bxs if front else bxs + [t]): out.alpha_composite(im)
    return out, (sx, sy)

# muzzle: the farthest gun pixel along the gun's screen direction, against the manifest's point
mz = []
for gk, i in [(gk, i) for gk in GUNS for i in range(N)]:
    a = i * 2 * math.pi / N; off, zc = man['turret']['off'], man['turret']['zc']
    sx, sy = proj(off * math.cos(a), off * math.sin(a), zc)
    dx, dy = proj(math.cos(a), math.sin(a)); dl = math.hypot(dx, dy); dx, dy = dx / dl, dy / dl
    ln, lift = man['muzzle']['len'], man['muzzle']['lift']
    sd = man['muzzle'].get('side', 0) * SIDES.get(gk, 0)   # (twin guns: each gun's own line)
    mx, my = proj(off * math.cos(a) + ln * math.cos(a) + sd * math.sin(a), off * math.sin(a) + ln * math.sin(a) - sd * math.cos(a), zc + lift)
    b = L(gk, i).getchannel('A'); px = b.load(); best = None
    for y in range(S):
        for x in range(S):
            if px[x, y] > 128:
                d = ((x + 0.5 - C) / R - sx) * dx + ((y + 0.5 - C) / R - sy) * dy
                if best is None or d > best[0]: best = (d, (x + 0.5 - C) / R + sx * 0, (y + 0.5 - C) / R)
    # the tip's distance from the manifest's muzzle along the gun (0: exact; the pictures' turret is at sx, sy)
    tipx, tipy = best[1] + sx, best[2] + sy
    mz.append(math.hypot(tipx - mx, tipy - my))
    if os.environ.get("VERBOSE"): print(gk, "facing", i, "tip", round(tipx, 2), round(tipy, 2), "manifest", round(mx, 2), round(my, 2))
print('muzzle: tip within %.2f game px of the manifest point (mean %.2f) over %d facings x %d guns' % (max(mz), sum(mz) / len(mz), N, len(GUNS)))

if prev:
    names = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']; rows = []
    for k, nm in enumerate(names):
        i = k * N // 8; pv = Image.open(os.path.join(prev, 'dir%d_%s.png' % (k, nm))).convert('RGBA')
        asm, _ = assemble(i)
        best = None
        for oy in range(-3, 4):
            for ox in range(-3, 4):
                sh = Image.new('RGBA', (S, S)); sh.paste(asm, (ox, oy))
                d = ImageChops.difference(sh.getchannel('A'), pv.getchannel('A'))
                v = sum(d.getdata()) / (S * S)
                if best is None or v < best[0]: best = (v, ox, oy)
        diff = ImageChops.difference(asm.convert('RGB'), pv.convert('RGB'))
        m = sum(sum(p) for p in diff.getdata()) / (3 * S * S)
        cover = sum(1 for p in pv.getchannel('A').getdata() if p > 0)
        print('facing %2d (%s): best match at shift (%d, %d) px; mean colour difference %.1f / 255 over the tank' % (i, nm, best[1], best[2], m * S * S / max(1, cover)))
        g = Image.new('RGBA', (S, S), (110, 120, 60, 255))
        rows.append([Image.alpha_composite(g, pv), Image.alpha_composite(g, asm), diff.point(lambda v: min(255, v * 4)).convert('RGBA')])
    if outp:
        sheet = Image.new('RGBA', (S * 3, S * len(rows)))
        for r, row in enumerate(rows):
            for j, im in enumerate(row): sheet.paste(im, (j * S, r * S))
        sheet.save(outp)
