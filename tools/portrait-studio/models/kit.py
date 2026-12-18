"""Shared component kit for the studio's own portrait models (Phase 2.3): faction materials, tracked running gear, wheels and
tyres, small fittings (hatches, periscopes, lamps, jerry cans, aerials, grilles, bolts), painted markings, and rotors.
Offline only: the portraits' models never go into the game. Built on the RA2 branch's rh_vehicle.py (Part, pbr, MATS, rig),
which studio.sh copies read-only out of git.

Design units: 4 to a game pixel (data.js sizes x 4), x forward, +y the vehicle's left, z up; the ground at z 0.

    import kit; M = kit.setup('soviets')        # materials: M.ARM, M.TEAM, M.DK, ... (indices into RH.MATS)
    kit.tracks(H, M, ...); kit.wheel(H, M, ...); kit.hatch(T, M, ...); kit.star(...)

Faction finishes follow the approved HD vehicles: the Allies the Light Tank's blue-grey armour with cobalt team panels, the
Soviets the Heavy Tank's and BTR's near-black armour with oxblood red, the Rebels the Skirmisher's faded olive with teal.
Markings: the Allies a white star, the Soviets a red star with a white edge; the Rebels none (insignia.py: a slot that stays
bare until the owner supplies a design)."""
import math, os, sys
import bpy
from mathutils import Vector, Matrix
import rh_vehicle as RH
from rh_vehicle import pbr, ST, TEAM_IDX, GUN, WHEEL


class Mats:
    pass


def lin(h): return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))


def setup(faction):
    M = Mats(); M.faction = faction
    M.ARM, M.DK, M.TEAM, M.RUB, M.TRACK, M.WHITE, M.LAMP, M.BLK, M.GLASS, M.RIM, M.STEEL, M.GUN, M.WHEEL = range(13)
    if faction == 'soviets':
        RH.MATS[0] = pbr('armour_k', (0.14, 0.145, 0.16), ST['metal'], ST['rough'] + 0.05, brushed=1, edge=ST['edge'], dark=ST['dark'], mottle=ST['mottle'] * 1.4,
                         grain=ST['grain'] * 1.2, ao=ST['ao'], panel=0.16, grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 0.75)
        RH.MATS[TEAM_IDX] = pbr('team_k', (0.33, 0.011, 0.009), 0.38, 0.36, edge=ST['edge'] * 0.85, dark=ST['dark'], mottle=ST['mottle'] * 0.8, grain=ST['grain'] * 0.7,
                                ao=ST['ao'], panel=0.07, grad=ST['grad'] * 0.7, wear=ST['wear'] * 0.6)
    elif faction == 'allies':
        RH.MATS[0] = pbr('armour_k', (0.32, 0.312, 0.39), ST['metal'] - 0.04, ST['rough'] + 0.05, brushed=1, edge=ST['edge'] * 0.92, dark=ST['dark'], mottle=ST['mottle'] * 1.1,
                         grain=ST['grain'], ao=ST['ao'], panel=ST['panel'] * 1.15, grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 0.85)
    else:   # rebels: the Skirmisher's faded olive and teal
        RH.MATS[0] = pbr('olive_k', tuple(v * 0.92 for v in lin('#6b6a45')), ST['metal'] - 0.3, ST['rough'] + 0.16, brushed=0, edge=ST['edge'] * 0.8, dark=ST['dark'],
                         mottle=ST['mottle'] * 1.5, grain=ST['grain'] * 1.3, ao=ST['ao'], panel=ST['panel'] * 1.3, grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 1.3)
        RH.MATS[TEAM_IDX] = pbr('teal_k', tuple(v * 0.9 for v in lin('#4e8580')), 0.2, 0.46, edge=ST['edge'] * 0.7, dark=ST['dark'], mottle=ST['mottle'] * 1.2,
                                grain=ST['grain'], ao=ST['ao'], panel=0.06, grad=ST['grad'] * 0.7, wear=ST['wear'] * 0.8)
    RH.MATS[3] = pbr('tyre_k', (0.036, 0.034, 0.032), 0.0, 0.8, edge=ST['edge'] * 0.35, grain=ST['grain'] * 1.8, mottle=ST['mottle'] * 0.9, ao=ST['ao'])
    RH.MATS[GUN] = pbr('gun_k', (0.5, 0.51, 0.54), 0.85, 0.34, edge=ST['edge'] * 0.55, mottle=ST['mottle'] * 0.6, grain=ST['grain'] * 0.6, ao=ST['ao'] * 0.65)
    def add(name, *a, **k):
        RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1
    M.PARK = add('park_k', (0.05, 0.052, 0.056), 0.65, 0.52, edge=ST['edge'] * 0.6, grain=ST['grain'], ao=ST['ao'])
    M.GMET = add('gunmetal_k', (0.085, 0.09, 0.096), 0.7, 0.42, edge=ST['edge'] * 0.45, grain=ST['grain'] * 0.6, ao=ST['ao'] * 0.8)
    M.CANV = add('canvas_k', (0.2, 0.19, 0.1) if faction != 'rebels' else (0.3, 0.25, 0.14), 0.0, 0.88, mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 1.6, ao=ST['ao'], panel=0.1, edge=ST['edge'] * 0.2)
    M.STRAP = add('strap_k', (0.06, 0.045, 0.025), 0.0, 0.8, grain=ST['grain'], ao=ST['ao'])
    M.AMBER = add('amber_k', (0.9, 0.42, 0.04), 0.0, 0.3, ao=0, emit=(0.95, 0.4, 0.03))
    M.REDL = add('redlamp_k', (0.8, 0.05, 0.03), 0.0, 0.3, ao=0, emit=(0.9, 0.05, 0.02))
    M.CHROME = add('bezel_k', (0.5, 0.5, 0.48), 0.9, 0.28, edge=ST['edge'] * 0.5, ao=ST['ao'] * 0.5)
    M.BRASS = add('brass_k', (0.36, 0.25, 0.08), 0.85, 0.42, ao=ST['ao'] * 0.6)
    M.RUST = add('rust_k', (0.16, 0.06, 0.022), 0.35, 0.78, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 2.0, grain=ST['grain'] * 2.0, ao=ST['ao'], panel=0.14, wear=ST['wear'])
    M.GREY = add('grey_k', (0.17, 0.17, 0.165), 0.55, 0.55, edge=ST['edge'] * 0.7, mottle=ST['mottle'] * 1.4, grain=ST['grain'] * 1.3, ao=ST['ao'], panel=0.1, wear=ST['wear'])
    M.DRAB = add('drab_k', lin('#4c5638'), 0.1, 0.7, edge=ST['edge'] * 0.6, mottle=ST['mottle'] * 1.3, grain=ST['grain'] * 1.2, ao=ST['ao'], panel=0.1, wear=ST['wear'])   # olive stowage, ammunition boxes
    M.OLD = add('oldolive_k', tuple(v * 0.9 for v in lin('#55543a')), 0.2, 0.74, edge=ST['edge'] * 0.7, dark=ST['dark'], mottle=ST['mottle'] * 1.4, grain=ST['grain'] * 1.3, ao=ST['ao'], panel=0.08, wear=ST['wear'] * 1.2)
    M.SAND = add('sandbag_k', (0.33, 0.27, 0.16), 0.0, 0.92, mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 2.0, ao=ST['ao'], panel=0.16)
    M.WOOD = add('wood_k', (0.2, 0.12, 0.05), 0.0, 0.8, mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 2.0, ao=ST['ao'], panel=0.2)
    M.LENS = add('lens_k', (0.02, 0.09, 0.42), 0.2, 0.08, ao=0, emit=(0.18, 0.5, 1.0))
    M.ROCKET = add('rocket_k', lin('#7d8650'), 0.25, 0.5, edge=ST['edge'] * 0.6, mottle=ST['mottle'], grain=ST['grain'], ao=ST['ao'], panel=0.06)
    M.IVORY = add('ivory_k', lin('#c9c7bd'), 0.1, 0.5, edge=ST['edge'] * 0.5, mottle=ST['mottle'] * 0.7, ao=ST['ao'])
    M.WARRED = add('warhead_k', (0.42, 0.03, 0.02), 0.3, 0.45, edge=ST['edge'] * 0.6, ao=ST['ao'])
    M.HAZ = add('hazard_k', (0.6, 0.42, 0.03), 0.2, 0.55, edge=ST['edge'] * 0.6, mottle=ST['mottle'], ao=ST['ao'])
    M.TEAMD = add('teamdark_k', {'soviets': (0.15, 0.006, 0.005), 'allies': (0.012, 0.035, 0.3), 'rebels': (0.05, 0.12, 0.11)}[faction], 0.35, 0.42,
                  edge=ST['edge'] * 0.7, mottle=ST['mottle'], ao=ST['ao'])
    return M


# ---- Running gear ----------------------------------------------------------------------------------------------------
def hull2d(pts):
    pts = sorted(set(pts)); lo, up = [], []
    cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    for p in pts:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cr(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]


def tracks(H, M, road, wr, ends, yt, tw, tt=1.1, rollers=(), roller_z=None, link=2.3, wheel_face=None, spokes=6, bright_rim=True):
    """A pair of tracks round road wheels (x list, radius wr, axles at z wr + tt), an idler and a drive sprocket
    (ends: [(x, z, r), ...]), return rollers; links with grousers; the wheels' outer face at wheel_face (y)."""
    wz = wr + tt
    circ = [(x, wz, wr + tt * 0.5) for x in road] + [(x, z, r + tt * 0.5) for (x, z, r) in ends]
    ring = hull2d([(round(x + r * math.cos(t * math.pi / 90), 4), round(z + r * math.sin(t * math.pi / 90), 4)) for (x, z, r) in circ for t in range(180)])
    segs = [(ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring))]
    per = sum(math.dist(a, b) for a, b in segs); nl = int(per / link)
    cx_ = sum(p[0] for p in ring) / len(ring); cz_ = sum(p[1] for p in ring) / len(ring)
    def along(u):
        for a, b in segs:
            d = math.dist(a, b)
            if u <= d: t = u / d; return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), (b[0] - a[0]) / d, (b[1] - a[1]) / d
            u -= d
        return segs[-1][1], 1, 0
    yo_ = wheel_face if wheel_face is not None else yt + tw / 2 - 0.2
    for s in (1, -1):
        yc = s * yt
        for i in range(nl):
            (x, z), dx, dz = along(i * per / nl); nx, nz = dz, -dx
            if nx * (x - cx_) + nz * (z - cz_) < 0: nx, nz = -nx, -nz
            H.box((x, yc, z), (link * 0.95, tw, tt * 2.0), M.TRACK, ry=-math.atan2(dz, dx))
            H.box((x + nx * tt * 1.05, yc, z + nz * tt * 1.05), (link * 0.3, tw * 0.7, 0.45), M.STEEL, ry=-math.atan2(dz, dx))
        yo = s * yo_
        for x in road:
            H.cyl((x, yo - s * tw * 0.24, wz), wr, tw * 0.48, M.RUB, 'Y', seg=32)
            if bright_rim: H.cyl((x, yo + s * 0.15, wz), wr - 0.75, 0.9, M.RIM, 'Y', seg=32)
            H.cyl((x, yo + s * 0.4, wz), wr - 1.5, 0.9, M.WHEEL, 'Y', seg=28)
            for k in range(spokes):
                a = k * 2 * math.pi / spokes + 0.3
                H.cyl((x + (wr - 1.5) * 0.55 * math.cos(a), yo + s * 0.88, wz + (wr - 1.5) * 0.55 * math.sin(a)), (wr - 1.5) * 0.17, 0.12, M.BLK, 'Y', seg=10)
            H.cyl((x, yo + s * 0.85, wz), wr * 0.3, 0.9, M.RIM, 'Y', seg=20); H.cyl((x, yo + s * 1.35, wz), wr * 0.13, 0.5, M.DK, 'Y', seg=12)
        for x in rollers:
            rz = roller_z if roller_z is not None else 2 * wr + tt + 0.4
            H.cyl((x, s * (yt + 1.2), rz), 1.4, 3.0, M.WHEEL, 'Y', seg=16); H.cyl((x, s * (yt + 2.8), rz), 0.6, 0.4, M.RIM, 'Y', seg=10)
        for (x, z, r) in ends:
            H.cyl((x, yo - s * tw * 0.24, z), r, tw * 0.48, M.WHEEL, 'Y', seg=24)
            for k in range(10):
                a = k * math.pi / 5
                H.box((x + (r + 0.25) * math.cos(a), yo - s * tw * 0.24, z + (r + 0.25) * math.sin(a)), (0.9, tw * 0.35, 0.9), M.TRACK, ry=-a)
            H.cyl((x, yo + s * 0.15, z), r - 0.9, 0.7, M.RIM, 'Y', seg=24); H.cyl((x, yo + s * 0.6, z), 1.3, 0.7, M.DK, 'Y', seg=16)


def wheel(H, M, x, yc, s, wz, r, w, tread=24, nuts=6, rim=None, hub=None, military=True):
    """A road tyre (tread blocks round it) on a steel wheel: centred (x, yc, wz), side s (+1 left, -1 right), width w."""
    yo = yc + s * w / 2
    H.cyl((x, yc, wz), r, w, M.RUB, 'Y', seg=40)
    for k in range(tread):
        a = k * 2 * math.pi / tread; o = w * 0.15 if k % 2 else -w * 0.15
        H.box((x + (r + 0.22) * math.cos(a), yc + o, wz + (r + 0.22) * math.sin(a)), (r * 0.22, w * 0.62, 0.9), M.RUB, ry=-(a + math.pi / 2))
    H.cyl((x, yo - s * 0.15, wz), r - 1.0, 0.5, M.RUB, 'Y', seg=40)
    H.cyl((x, yo + s * 0.05, wz), r * 0.62, 0.7, rim if rim is not None else M.RIM, 'Y', seg=32)
    H.cyl((x, yo + s * 0.25, wz), r * 0.52, 0.5, hub if hub is not None else M.WHEEL, 'Y', seg=32)
    for k in range(nuts):
        a = k * 2 * math.pi / nuts + 0.5
        H.cyl((x + r * 0.27 * math.cos(a), yo + s * 0.55, wz + r * 0.27 * math.sin(a)), 0.35, 0.5, M.CHROME, 'Y', seg=6)
    H.cyl((x, yo + s * 0.6, wz), r * 0.17, 1.0, M.DK, 'Y', seg=16)
    if military: H.cyl((x, yo + s * 1.0, wz), r * 0.09, 0.6, M.RIM, 'Y', seg=10)


# ---- Fittings --------------------------------------------------------------------------------------------------------
def hatch(P, M, c, r, mi=None, open_=False):
    x, y, z = c
    P.cyl((x, y, z + 0.3), r + 0.5, 0.6, M.DK, 'Z', seg=24)
    P.cyl((x, y, z + 0.75), r, 0.5, mi if mi is not None else M.ARM, 'Z', seg=24)
    P.box((x - r * 0.75, y, z + 1.05), (r * 0.5, 1.2, 0.4), M.DK)            # hinge
    P.box((x + r * 0.55, y, z + 1.1), (0.8, 2.0, 0.45), M.PARK)              # handle


def periscope(P, M, c, rz=0.0, w=2.2):
    x, y, z = c
    P.box((x, y, z + 0.7), (1.6, w, 1.4), M.DK, rz=rz)
    P.box((x + 0.82 * math.cos(rz), y + 0.82 * math.sin(rz), z + 0.8), (0.12, w * 0.8, 0.8), M.GLASS, rz=rz)


def lamp(P, M, c, nx=1, r=1.1, amber=False):
    x, y, z = c
    P.cyl((x, y, z), r + 0.35, 0.8, M.CHROME, 'X', seg=18)
    P.cyl((x + nx * 0.45, y, z), r, 0.2, M.AMBER if amber else M.LAMP, 'X', seg=18)
    P.box((x - nx * 0.6, y, z - r - 0.4), (0.5, 0.5, 1.2), M.DK)


def pane(P, M, lo, hi, y0, y1, t=0.35, mi=None):
    """A flat window pane on a raked face: from (x, z) lo at its foot to hi at its top, across y0..y1, t thick."""
    (xa, za), (xb, zb) = lo, hi
    P.hull([(x + dx, y, z) for (x, z) in ((xa, za), (xb, zb)) for y in (y0, y1) for dx in (0.0, -t * 2)], mi if mi is not None else M.GLASS)
    P.hull([(x + dx, y, z) for (x, z) in ((xa, za - 0.6), (xb, zb + 0.5)) for y in ((y1, y1 + (0.7 if y1 > y0 else -0.7))) for dx in (0.15, -0.5)], M.DK)   # the frame's outer post


def jerry(P, M, c, rz=0.0, mi=None):
    x, y, z = c
    P.box((x, y, z), (3.8, 1.5, 5.2), mi if mi is not None else M.DRAB, rz=rz)
    P.box((x, y, z + 2.9), (1.4, 0.9, 0.7), M.PARK, rz=rz)
    P.box((x, y, z), (2.8, 1.62, 0.25), M.DK, rz=rz)


def aerial(P, M, c, h, r=0.22):
    x, y, z = c
    P.cyl((x, y, z + 0.6), 0.75, 1.2, M.PARK, 'Z', seg=10)
    P.cyl((x, y, z + 1.2 + h / 2), r, h, M.PARK, 'Z', seg=6)


def grille(P, M, c, lx, ly, n=7, F=None, along='X'):
    """A louvred grille: a dark well with bars across it."""
    x, y, z = c
    P.box((x, y, z), (lx, ly, 0.6), M.BLK, F=F)
    for k in range(n):
        if along == 'X': P.box((x - lx / 2 + (k + 0.5) * lx / n, y, z + 0.25), (lx / n * 0.45, ly, 0.5), M.DK, F=F)
        else: P.box((x, y - ly / 2 + (k + 0.5) * ly / n, z + 0.25), (lx, ly / n * 0.45, 0.5), M.DK, F=F)


def bolts(P, M, pts, axis='Y', r=0.36, mi=None):
    for p in pts: P.cyl(p, r, 0.4, mi if mi is not None else M.DK, axis, seg=8)


def toolbox(P, M, c, size, mi=None):
    x, y, z = c
    P.box(c, size, mi if mi is not None else M.ARM)
    P.box((x, y, z + size[2] / 2 + 0.15), (size[0] + 0.3, size[1] + 0.3, 0.3), M.DK)
    P.box((x, y + (size[1] / 2 + 0.2 if y >= 0 else -size[1] / 2 - 0.2), z + size[2] * 0.2), (0.9, 0.3, 0.9), M.PARK)


def sandbag(P, M, c, rz=0.0, l=4.2, w=2.2, h=1.5):
    x, y, z = c
    P.cyl((x, y, z + h / 2), w / 2, l, M.SAND, 'X', seg=12, F=Matrix.Translation((x, y, z + h / 2)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Diagonal((1, 1, h / w, 1)) @ Matrix.Translation((-x, -y, -z - h / 2)))


# ---- Markings --------------------------------------------------------------------------------------------------------
def star_image(name, n=256, faction='soviets', ring=False):
    """The Soviets' red star with a white edge; the Allies' white star (in a ring of the team blue when ring)."""
    from PIL import Image, ImageDraw
    def pts(r1, r0, c):
        return [(c + math.cos(-math.pi / 2 + k * math.pi / 5) * (r1 if k % 2 == 0 else r0), c + math.sin(-math.pi / 2 + k * math.pi / 5) * (r1 if k % 2 == 0 else r0)) for k in range(10)]
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = n / 2
    if faction == 'soviets':
        d.polygon(pts(n * 0.49, n * 0.19, c), fill=(235, 232, 222, 255)); d.polygon(pts(n * 0.405, n * 0.155, c), fill=(155, 26, 20, 255))
    else:
        if ring:
            d.ellipse((n * 0.02, n * 0.02, n * 0.98, n * 0.98), fill=(232, 234, 238, 255)); d.ellipse((n * 0.07, n * 0.07, n * 0.93, n * 0.93), fill=(30, 52, 120, 255))
        d.polygon(pts(n * (0.42 if ring else 0.49), n * (0.165 if ring else 0.19), c), fill=(232, 234, 238, 255))
    im = im.transpose(Image.FLIP_TOP_BOTTOM)
    img = bpy.data.images.new(name, n, n, alpha=True); img.pixels = [v / 255 for p in im.getdata() for v in p]; return img


def decal_on(objs, img, name, origin, direction, size, lift=0.12, rough=0.55, aspect=1.0):
    """A painted marking: cast from origin along direction onto the first of objs it hits, laid on that surface
    (upright), never an occluder. Returns the decal object, or None when nothing was hit. Call after the parts are rigged."""
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    best = None; o_w = Vector(origin); d_w = Vector(direction).normalized()
    for o in objs:
        mi = o.matrix_world.inverted(); oo = mi @ o_w; dd = (mi.to_3x3() @ d_w).normalized()
        ok, loc, nor, _ = o.ray_cast(oo, dd, depsgraph=dg)
        if ok:
            lw = o.matrix_world @ loc; nw = (o.matrix_world.to_3x3().inverted().transposed() @ nor).normalized()
            dist = (lw - o_w).length
            if best is None or dist < best[0]: best = (dist, lw, nw, o)
    if best is None: return None
    _, lw, nw, o = best
    m = bpy.data.materials.new(name); m.use_nodes = True; m.blend_method = 'HASHED'
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']; t = N.new('ShaderNodeTexImage'); t.image = img
    L.new(t.outputs['Color'], b.inputs['Base Color']); L.new(t.outputs['Alpha'], b.inputs['Alpha']); b.inputs['Roughness'].default_value = rough
    bpy.ops.mesh.primitive_plane_add(size=1); d = bpy.context.active_object; d.name = name
    d.data.materials.append(m)
    q = nw.to_track_quat('Z', 'Y'); s = o.matrix_world.to_scale()[0]
    d.matrix_world = Matrix.Translation(lw + nw * lift * s) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((size * aspect * s, size * s, 1, 1))
    pw = d.matrix_world.copy(); d.parent = o; d.matrix_world = pw
    d.visible_diffuse = d.visible_glossy = d.visible_shadow = d.visible_transmission = d.visible_volume_scatter = False
    return d


# ---- Lofted bodies (fuselages, rockets, canisters) -----------------------------------------------------------------------
def loft(P, secs, mi, n=14, F=None):
    """A smooth body through cross-sections: secs = [(x, cz, ry, rz_top, rz_bot), ...] along x, each an ellipse (half-width
    ry; above the centre rz_top, below it rz_bot). Each pair of neighbouring sections is one convex hull."""
    def ring(sec):
        x, cz, ry, rt, rb = sec
        return [(x, ry * math.cos(2 * math.pi * k / n), cz + (rt if math.sin(2 * math.pi * k / n) >= 0 else rb) * math.sin(2 * math.pi * k / n)) for k in range(n)]
    for a, b in zip(secs, secs[1:]):
        pts = ring(a) + ring(b)
        if F is not None: pts = [tuple(F @ Vector(p)) for p in pts]
        P.hull(pts, mi)


# ---- Rotors ----------------------------------------------------------------------------------------------------------
def rotor(P, M, c, r, blades, chord=2.4, phase=0.2, droop=0.04, mi=None):
    """A main rotor: a hub with its swashplate and links, and blades (thin, a slight droop), stopped."""
    x, y, z = c
    P.cyl((x, y, z - 1.6), 1.6, 3.2, M.GMET, 'Z', seg=16); P.cyl((x, y, z), 2.4, 1.0, M.DK, 'Z', seg=16)
    P.cyl((x, y, z + 0.9), 1.0, 1.0, M.GMET, 'Z', seg=12)
    for k in range(blades):
        a = phase + k * 2 * math.pi / blades
        F = Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(droop, 4, 'Y')
        P.box((r / 2 + 1.5, 0, 0), (r - 1.0, chord, 0.35), mi if mi is not None else M.PARK, F=F)
        P.box((r - 1.2, 0, 0.02), (2.0, chord + 0.05, 0.38), M.HAZ, F=F)       # the tip's warning band
        P.box((2.4, 0, 0), (2.4, 1.0, 0.8), M.DK, F=F)                         # the blade's grip


def tail_rotor(P, M, c, r, blades=4, axis='Y'):
    x, y, z = c
    P.cyl((x, y, z), 0.8, 1.6, M.DK, axis, seg=12)
    for k in range(blades):
        a = 0.4 + k * 2 * math.pi / blades
        F = Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, 'Y')
        P.box((r / 2, 0, 0), (r, 0.3, 1.2), M.PARK, F=F)
        P.box((r - 0.6, 0, 0), (1.2, 0.32, 1.22), M.HAZ, F=F)


def camo(name, c1, c2, c3=None, scale=0.09, metal=0.35, rough=0.5):
    """A camouflage paint (blotches of two or three colours, object space so they stay put), appended to RH.MATS."""
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = scale; nz.inputs['Detail'].default_value = 3.0
    nz.inputs['Roughness'].default_value = 0.55; L.new(tc.outputs['Object'], nz.inputs['Vector'])
    cr = N.new('ShaderNodeValToRGB'); cr.color_ramp.interpolation = 'CONSTANT'; e = cr.color_ramp.elements
    e[0].position = 0.0; e[0].color = (*c1, 1); e[1].position = 0.5; e[1].color = (*c2, 1)
    if c3 is not None: el = e.new(0.6); el.color = (*c3, 1)
    L.new(nz.outputs['Fac'], cr.inputs['Fac'])
    fn = N.new('ShaderNodeTexNoise'); fn.inputs['Scale'].default_value = 3.0; fn.inputs['Detail'].default_value = 8; L.new(tc.outputs['Object'], fn.inputs['Vector'])
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 0.3
    L.new(cr.outputs['Color'], mx.inputs['A']); L.new(fn.outputs['Color'], mx.inputs['B']); L.new(mx.outputs['Result'], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    ao = N.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 3.0
    RH.MATS.append(m); return len(RH.MATS) - 1


# ---- Phase 2.4 additions (Rebel vehicles and the Mobile Outposts): bars between points, weld beads, bolted plates,
# leaf springs, mirrors, tarps, the insignia slot as a decal. Existing helpers above are unchanged. -------------------------
def rod(P, a, b, r, mi, seg=10, r2=None):
    """A round bar from point a to point b (radius r; r2 at b for a taper)."""
    a = Vector(a); b = Vector(b); d = b - a
    if d.length < 1e-6: return
    F = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    P.cyl((0, 0, 0), r, d.length, mi, 'Z', seg=seg, F=F, r2=r2)


def bar(P, a, b, w, h, mi, up=(0, 0, 1)):
    """A square bar from a to b, w wide and h deep (h along up)."""
    a = Vector(a); b = Vector(b); d = b - a; L = d.length
    if L < 1e-6: return
    x = d / L; u = Vector(up); z = (u - x * u.dot(x)); z = z.normalized() if z.length > 1e-6 else Vector((0, 0, 1)); y = z.cross(x)
    R = Matrix((x, y, z)).transposed().to_4x4(); P.box((0, 0, 0), (L, w, h), mi, F=Matrix.Translation((a + b) / 2) @ R)


def weld(P, M, a, b, r=0.32, step=0.55, mi=None, seed=0):
    """A weld bead from a to b: a row of small overlapping lumps (the ripple of a hand weld)."""
    import random as _r
    g = _r.Random(seed); a = Vector(a); b = Vector(b); d = b - a; n = max(2, int(d.length / step))
    for i in range(n + 1):
        p = a + d * (i / n)
        P.box(tuple(p), (r * 2.2, r * 2.2, r * 1.6), mi if mi is not None else M.DK, rz=g.uniform(0, 1.5), ry=g.uniform(-0.4, 0.4), rx=g.uniform(-0.4, 0.4))


def plate(P, M, c, size, mi, face='Y', s=1, bolt=True, inset=0.9, br=0.32, nb=(2, 2), bmi=None):
    """An applied plate (size lx, ly, lz) centred c, bolted on its outer face: face 'Y' (outer side s*y), 'Z' (top) or 'X'
    (front s*x); nb bolts along its two face directions (corners and between)."""
    P.box(c, size, mi)
    if not bolt: return
    x, y, z = c; lx, ly, lz = size
    def spread(L, n): return [-L / 2 + inset + k * (L - 2 * inset) / max(1, n - 1) for k in range(n)] if n > 1 else [0.0]
    if face == 'Y':
        pts = [(x + u, y + s * (ly / 2 + 0.1), z + v) for u in spread(lx, nb[0]) for v in spread(lz, nb[1]) if abs(u) > lx / 2 - inset - 0.01 or abs(v) > lz / 2 - inset - 0.01]
        bolts(P, M, pts, 'Y', br, bmi)
    elif face == 'Z':
        pts = [(x + u, y + v, z + lz / 2 + 0.1) for u in spread(lx, nb[0]) for v in spread(ly, nb[1]) if abs(u) > lx / 2 - inset - 0.01 or abs(v) > ly / 2 - inset - 0.01]
        bolts(P, M, pts, 'Z', br, bmi)
    else:
        pts = [(x + s * (lx / 2 + 0.1), y + u, z + v) for u in spread(ly, nb[0]) for v in spread(lz, nb[1]) if abs(u) > ly / 2 - inset - 0.01 or abs(v) > lz / 2 - inset - 0.01]
        bolts(P, M, pts, 'X', br, bmi)


def leaf_spring(P, M, x, y, z, L, leaves=4, t=0.55, w=2.4, arch=1.2, mi=None):
    """A truck's leaf spring along x centred (x, y, z) (its top leaf L long, arched up arch), the axle's U-bolts at its middle
    and shackles at its ends."""
    mi = mi if mi is not None else M.PARK
    for k in range(leaves):
        l = L * (1 - 0.18 * k); zz = z - k * t
        for sgn in (1, -1):   # each half a slight slope (the arch)
            a = (x, y, zz); b = (x + sgn * l / 2, y, zz + arch * (1 - 0.2 * k))
            bar(P, a, b, w, t * 0.9, mi)
    for dy in (-w / 2 - 0.2, w / 2 + 0.2): P.box((x, y + dy, z - leaves * t / 2), (0.5, 0.4, leaves * t + 2.2), M.STEEL)   # U-bolts
    for sgn in (1, -1): P.box((x + sgn * L / 2, y, z + arch + 0.6), (1.0, w + 0.6, 2.2), M.DK)                           # shackles


def mirror(P, M, base, s, arm=4.0, h=4.0, w=2.2, mi=None):
    """A side mirror: a bar out from base (toward side s) and a framed glass."""
    x, y, z = base
    rod(P, (x, y, z), (x + 0.4, y + s * arm, z + 1.0), 0.22, mi if mi is not None else M.PARK, seg=6)
    rod(P, (x + 0.4, y + s * arm, z + 1.0 - h * 0.45), (x + 0.4, y + s * arm, z + 1.0 + h * 0.6), 0.2, mi if mi is not None else M.PARK, seg=6)
    P.box((x + 0.2, y + s * (arm + 0.2), z + 1.0), (0.6, w, h), mi if mi is not None else M.PARK)
    P.box((x - 0.15, y + s * (arm + 0.2), z + 1.0), (0.15, w * 0.85, h * 0.85), M.GLASS)


def tarp(P, mi, lo, hi, sag=0.6, n=5, seed=1):
    """A lashed tarpaulin over a box lo..hi (x, y, z): a lumpy top (convex pieces, a little sag between the lumps)."""
    import random as _r
    g = _r.Random(seed); (x0, y0, z0), (x1, y1, z1) = lo, hi
    for i in range(n):
        xa = x0 + (x1 - x0) * i / n; xb = x0 + (x1 - x0) * (i + 1) / n
        P.hull([(x, y, z) for x in (xa - 0.3, xb + 0.3) for y in (y0, y1) for z in (z0,)] +
               [(x, y, z1 - g.uniform(0, sag)) for x in (xa + 0.4, xb - 0.4) for y in (y0 + 0.6, y1 - 0.6)] +
               [(x, y, z1 - sag - 0.4) for x in (xa, xb) for y in (y0, y1)], mi)


def insignia(objs, faction, slot, origin, direction, size, lift=0.12):
    """The faction's insignia in this slot (models/insignia.py), painted on as a decal; None (a bare slot) when there is no
    picture for it. Never draw a mark into a model: this is the only way one goes on."""
    from insignia import insignia_rgba
    im = insignia_rgba(faction, slot)
    if im is None: return None
    w, h = im.size; img = bpy.data.images.new('ins_' + slot, w, h, alpha=True)
    img.pixels = [v / 255 for p in im.transpose(1).getdata() for v in p]
    return decal_on(objs, img, 'ins_' + slot, origin, direction, size, lift=lift, rough=0.75, aspect=w / h)
