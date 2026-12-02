"""Shared by the vehicle tools (Red Horizon vehicle art standard, docs/vehicle-art-template.md): a packed vehicle
(vehicles/<type>/, pack.py) put together at one facing exactly as the game draws it (src/art.js drawUnitBody with
src/rhveh.js: hull at the unit; turret and gun lifted zc game px and moved by the turret's offset along the hull; the gun in
front of or behind the turret by its facing), at the masters' R pixels a game px, with or without the ground shadows.
    from vehicle_compose import compose, projection
    img = compose(repo, 'mtank', face=2.35, shadow=True)   # RGBA, the unit's ground point at img.info['centre']
"""
import json, math, os
from PIL import Image

E = math.radians(float(os.environ.get("MT_ELEV", 30))); C45 = math.cos(math.pi / 4)   # the game's camera (voxel.js VIEW): 45 degrees round, 30 up (V12 Phase 1C; was 33.4; MT_ELEV to compare)


def projection(x, y, z=0.0):
    """Game px (world x, y; height z) to screen px about the unit, at 1 px a game px."""
    return ((x - y) * C45, (x + y) * C45 * math.sin(E) - z * math.cos(E))


def manifest(repo, typ):
    return json.load(open(os.path.join(repo, 'vehicles', typ, 'manifest.json')))


def compose(repo, typ, face=0.0, tface=None, shadow=False, shadow_alpha=0.8, sheet='color', load=False):
    """Facing face (game radians) of the hull, tface of the turret (default: the hull's). Returns an RGBA picture at the
    masters' R, cropped to what shows; .info['centre'] is the unit's ground point in it and .info['R'] the scale.
    sheet: 'color' (default), or 'mask' / 'normal' (the same layout) for the team-colour mask or the lighting map.
    load: lay the manifest's overlays (the Ore Truck's ore, 'heap') over the hull, as rhveh.js does over 30% of capacity."""
    man = manifest(repo, typ); R, N = man['R'], man['facings']
    d = os.path.join(repo, 'vehicles', typ)
    col = Image.open(os.path.join(d, man['sheets'][sheet])).convert('RGBA')
    if sheet != 'color':   # (mask and lighting map have no alpha of their own: each pixel shows where the colour does)
        col.putalpha(Image.open(os.path.join(d, man['sheets']['color'])).convert('RGBA').getchannel('A'))
    shs = Image.open(os.path.join(d, man['sheets']['shadow'])).convert('RGBA') if shadow else None
    idx = lambda a: round(a / (2 * math.pi) * N) % N
    i, j = idx(face), idx(face if tface is None else tface)
    S = 80 * R; C = S // 2                                      # a working canvas far larger than any vehicle
    out = Image.new('RGBA', (S, S))
    crop = lambda sheet, f: sheet.crop((f[0], f[1], f[0] + f[2], f[1] + f[3]))
    a = i * 2 * math.pi / N; t = j * 2 * math.pi / N; off, zc = man['turret']['off'], man['turret']['zc']
    sx, sy = projection(off * math.cos(a), off * math.sin(a), zc)   # the turret's place: lifted zc, moved along the hull
    # Every gun layer (a twin-gun vehicle's manifest `guns`: barrel and barrel2), the far one first as art.js drawGuns sorts
    # them (by the screen depth of each gun's side offset); one gun: 'barrel'. (Before 2026-12-01 only 'barrel' was drawn,
    # so a twin-gun vehicle's previews showed one gun.)
    gs = man.get('guns') or [{'layer': 'barrel', 'side': 0}]
    gun_layers = [g['layer'] for g in sorted(gs, key=lambda g: projection(math.sin(t) * g['side'], -math.cos(t) * g['side'])[1])]
    if shadow:   # (the hull's shadow from the unit, the gun's from where the turret stands, as art.js draws them)
        for part, k, dx, dy in [('hull', i, 0, 0)] + [(g, j, round(sx * R), round(sy * R)) for g in gun_layers]:
            fr = man['shadows'].get(part)
            if not fr: continue
            f = fr[k]; al = crop(shs, f).getchannel('A').point(lambda v: int(v * shadow_alpha))
            s = Image.new('RGBA', al.size, (0, 0, 0, 0)); s.putalpha(al)
            out.alpha_composite(s, (C + f[4] * R + dx, C + f[5] * R + dy))
    fh = man['frames']['hull'][i]; out.alpha_composite(crop(col, fh), (C + fh[4] * R, C + fh[5] * R))
    for ov in (man.get('overlays', []) if load else []):
        fo = man['frames'][ov][i]; out.alpha_composite(crop(col, fo), (C + fo[4] * R, C + fo[5] * R))
    front = projection(math.cos(t), math.sin(t))[1] > 0
    for part in (['turret'] + gun_layers if front else gun_layers + ['turret']):
        if part not in man['frames']: continue
        f = man['frames'][part][j]
        out.alpha_composite(crop(col, f), (C + f[4] * R + round(sx * R), C + f[5] * R + round(sy * R)))
    bb = out.getbbox(); img = out.crop(bb)
    img.info['centre'] = (C - bb[0], C - bb[1]); img.info['R'] = R
    return img
