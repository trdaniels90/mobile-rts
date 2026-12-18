"""Portrait studio, Phase 2.5 (agent T): Soviet Barracks, Soviet War Factory, SAM Site; Rebel Barracks and Ore Yard.

Offline only, for HUD portraits: nothing here changes a battlefield asset. These structures have no Blender model in the
repository, so each is built here from the game's own design, read-only, on the game's voxel grid (one unit a voxel, 24 to a
cell; x east, y south, z up), keeping every part where the game puts it:
  - Soviet Barracks, War Factory: src/lookstructs.js TS_MODELS.barracks_soviets / factory_soviets (the battlefield's look);
  - SAM Site: src/models.js STRUCTURES.sam, its doors (samDoor) and launcher (HEADS.sam), shown raised as the cameo shows it;
  - Rebel Barracks, Ore Yard: src/models.js rbBarracksModel / rbOreYardModel.
Then the weathered finish of buildings.make_mat and the detail of the Phase 2.4 structures (bldg24's helpers).

The view: like bldg24, each root is mirrored in y (root.scale.y = -1), so the studio's camera sees the faces the battlefield
shows: the south (+y) face, with the doors, on the left, the east (+x) face on the right. No logo is drawn: the Rebels' marks
go only into insignia slots (models/insignia.py), bare until the owner supplies a design.
"""
import math, random
import bpy, bmesh
from mathutils import Vector, Matrix
from buildings import Kit, make_mat, lin, hazard_rgba, star_rgba, plate_rgba
from bldg24 import (mirror, common_mats, railing, ladder, lampbox, drum, sandbag, sandbag_ring, bolt_row, cable, pipe_run, stripes,
                    net_rgba, net_mat, sheet, sphere, torus, heap, rock, ore_mat, glow, handwheel, tank)


# ---- helpers -----------------------------------------------------------------------------------------------------------
def bx(K, a, b, m, bevel=0.08, rz=0.0, name='kit'):
    """A box between corners a and b (the game's m.box(x0, y0, z0, x1, y1, z1) convention)."""
    (x0, y0, z0), (x1, y1, z1) = a, b
    return K.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), m, rz=rz, bevel=bevel, name=name)


def khull(K, pts, m, bevel=0.08, name='hull', smooth=False):
    bm = bmesh.new()
    for p in pts: bm.verts.new(p)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    for f in bm.faces: f.smooth = smooth
    return K._obj(bm, name, m, bevel)


def batter(K, x0, y0, x1, y1, z0, h, d, m):
    """A sloping concrete skirt round a wall's foot: d out at the ground, flush at z0 + h."""
    return khull(K, [(x0 - d, y0 - d, z0), (x1 + d, y0 - d, z0), (x1 + d, y1 + d, z0), (x0 - d, y1 + d, z0),
                     (x0, y0, z0 + h), (x1, y0, z0 + h), (x1, y1, z0 + h), (x0, y1, z0 + h)], m, bevel=0.15, name='batter')


def precast(K, x0, y0, x1, y1, z0, z1, core, panels, px=8.0, pz=4.0, t=0.45, gap=0.2, holes=(), seed=1):
    """A wall of precast concrete panels: the core block, and on the two faces the battlefield shows (south, y1; east, x1)
    panels t thick with recessed joints between them, in slightly differing concrete. holes: rectangles left bare
    ('S' or 'E', u0, u1, z0, z1; u along the face) for doors and windows."""
    rnd = random.Random(seed)
    bx(K, (x0, y0, z0), (x1, y1, z1), core, bevel=0.1)
    for face, (u0, u1) in (('S', (x0, x1)), ('E', (y0, y1))):
        nu = max(1, round((u1 - u0) / px)); nz = max(1, round((z1 - z0) / pz))
        for i in range(nu):
            ua, ub = u0 + (u1 - u0) * i / nu + gap / 2, u0 + (u1 - u0) * (i + 1) / nu - gap / 2
            for j in range(nz):
                za, zb = z0 + (z1 - z0) * j / nz + gap / 2, z0 + (z1 - z0) * (j + 1) / nz - gap / 2
                uc, zc = (ua + ub) / 2, (za + zb) / 2
                if any(h[0] == face and h[1] < uc < h[2] and h[3] < zc < h[4] for h in holes): continue
                m = panels[rnd.randrange(len(panels))]
                if face == 'S': bx(K, (ua, y1, za), (ub, y1 + t, zb), m, bevel=0.1)
                else: bx(K, (x1, ua, za), (x1 + t, ub, zb), m, bevel=0.1)


def slit(K, face, u, z, w, h, depth, glass, frame, sill):
    """A slit window on a face ('S' at y = depth, 'E' at x = depth): dark glazing, a steel frame, a concrete sill and hood."""
    if face == 'S':
        bx(K, (u - w / 2, depth - 0.2, z - h / 2), (u + w / 2, depth + 0.12, z + h / 2), glass, bevel=0)
        for s in (-1, 1): bx(K, (u + s * w / 2 - 0.15, depth, z - h / 2), (u + s * w / 2 + 0.15, depth + 0.35, z + h / 2), frame, bevel=0.02)
        bx(K, (u - w / 2 - 0.4, depth, z - h / 2 - 0.45), (u + w / 2 + 0.4, depth + 0.7, z - h / 2), sill, bevel=0.05)
        bx(K, (u - w / 2 - 0.3, depth, z + h / 2), (u + w / 2 + 0.3, depth + 0.55, z + h / 2 + 0.35), sill, bevel=0.05)
    else:
        bx(K, (depth - 0.2, u - w / 2, z - h / 2), (depth + 0.12, u + w / 2, z + h / 2), glass, bevel=0)
        for s in (-1, 1): bx(K, (depth, u + s * w / 2 - 0.15, z - h / 2), (depth + 0.35, u + s * w / 2 + 0.15, z + h / 2), frame, bevel=0.02)
        bx(K, (depth, u - w / 2 - 0.4, z - h / 2 - 0.45), (depth + 0.7, u + w / 2 + 0.4, z - h / 2), sill, bevel=0.05)
        bx(K, (depth, u - w / 2 - 0.3, z + h / 2), (depth + 0.55, u + w / 2 + 0.3, z + h / 2 + 0.35), sill, bevel=0.05)


def merlons(K, x0, y0, x1, y1, z, h, m, step=4.0, w=0.9):
    """A crenellated parapet round a roof: merlons step apart along each edge, a low wall between."""
    for (a, b, along) in (((x0, y0), (x1, y0), 'x'), ((x0, y1), (x1, y1), 'x'), ((x0, y0), (x0, y1), 'y'), ((x1, y0), (x1, y1), 'y')):
        if along == 'x':
            bx(K, (a[0], a[1] - w / 2, z), (b[0], a[1] + w / 2, z + h * 0.45), m, bevel=0.06)
            n = int((b[0] - a[0]) / step)
            for k in range(n + 1):
                x = a[0] + k * (b[0] - a[0]) / n; bx(K, (x - 1.0, a[1] - w / 2 - 0.05, z), (x + 1.0, a[1] + w / 2 + 0.05, z + h), m, bevel=0.08)
        else:
            bx(K, (a[0] - w / 2, a[1], z), (a[0] + w / 2, b[1], z + h * 0.45), m, bevel=0.06)
            n = int((b[1] - a[1]) / step)
            for k in range(n + 1):
                y = a[1] + k * (b[1] - a[1]) / n; bx(K, (a[0] - w / 2 - 0.05, y - 1.0, z), (a[0] + w / 2 + 0.05, y + 1.0, z + h), m, bevel=0.08)


def concertina(K, p0, p1, r, m, loops_per=0.9, seed=2):
    """A coil of barbed wire from p0 to p1 (radius r): a helix of thin wire with barbs."""
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0; L = d.length; u = d / L
    v = Vector((0, 0, 1)).cross(u).normalized(); w = u.cross(v)
    n = int(L * loops_per * 10); prev = None; rnd = random.Random(seed)
    for i in range(n + 1):
        t = i / n; a = t * L * loops_per * 2 * math.pi
        p = p0 + d * t + (v * math.cos(a) + w * math.sin(a)) * r * (0.92 + 0.08 * math.sin(a * 3.1))
        if prev is not None: K.rod(prev, p, 0.05, m, seg=4)
        if i % 5 == 0: K.rod(p - Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized() * 0.25, p, 0.035, m, seg=3)
        prev = p


def banner_img(w=200, h=280, red='#a32a20', gold='#d9b25a'):
    """A hanging banner (the game's Soviet banners: the side's colour with a gold star): a gold edge, a gold star, a fringed
    foot. No text."""
    from PIL import Image, ImageDraw
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, w - 1, h * 0.9), fill=gold); d.rectangle((w * 0.06, w * 0.06, w * 0.94, h * 0.9 - w * 0.06), fill=red)
    for k in range(0, w, 8): d.rectangle((k, h * 0.9, k + 4, h - 1), fill=gold)
    st = star_rgba(int(w * 0.62), red=gold, edge=gold); im.paste(st, (int(w * 0.19), int(h * 0.12)), st)
    d.rectangle((w * 0.16, h * 0.62, w * 0.84, h * 0.65), fill=gold)
    return im


def chevrons(n=256, a='#d8b12a', b='#151515', k=6):
    """Diagonal hazard stripes, as a decal picture."""
    from PIL import Image, ImageDraw
    im = Image.new('RGBA', (n, n), a); d = ImageDraw.Draw(im); s = n / k
    for i in range(-k, 2 * k):
        if i % 2: d.polygon([(i * s, 0), (i * s + s, 0), (i * s + s - n, n), (i * s - n, n)], fill=b)
    return im


def stack(K, x, y, z0, z1, r, conc, red, white, dark, avn, ladder_m):
    """A smokestack as the game's stackV: concrete below, banded in the side's colour and white for the top 15, a dark lip,
    with steel hoops, a ladder, a railed platform and aviation lamps."""
    zb = z1 - 15
    K.cyl((x, y, (z0 + zb) / 2), r, zb - z0, conc, 'Z', seg=40)
    for k in range(5):
        za = zb + k * 3; K.cyl((x, y, za + 1.5), r, 3.0, red if k % 2 == 0 else white, 'Z', seg=40, bevel=0.02)
    torus(K, (x, y, z1 - 0.1), r - 0.05, 0.45, dark, seg=40, rseg=10)
    K.cyl((x, y, z1 - 0.05), r - 0.4, 0.05, K.mat('st_soot', '#0e0c0b', 'ground'), 'Z', seg=32, bevel=0)
    for z in range(int(z0) + 3, int(zb), 3): K.cyl((x, y, z), r + 0.12, 0.3, dark, 'Z', seg=40, bevel=0)
    a = -0.9; u = Vector((math.cos(a), math.sin(a), 0))
    ladder(K, tuple(Vector((x, y, z0 + 0.5)) + u * (r + 0.35)), tuple(Vector((x, y, z1 - 3)) + u * (r + 0.35)), ladder_m, w=0.8, normal=tuple(u), cage=True)
    for aa in (0.5, 2.6, 4.7): K.box((x + (r + 0.3) * math.cos(aa), y + (r + 0.3) * math.sin(aa), z1 + 0.35), (0.45, 0.45, 0.45), avn, bevel=0)


# ---- Soviet Barracks (TS_MODELS.barracks_soviets): the pad 48 x 48. A precast blockhouse x 4..44, y 6..44, 18 high, on a
# battered foot, a red band (z 14..17), the roof slab and a crenellated parapet (z 18..20); slit windows on the south face
# (x 6..18, 30..42) and the east face (y 9..40) at z 10; the door x 19..29 (z 1..10) under a concrete hood, the banner over it
# (x 20..28 from z 16); the watch post on the roof's north-west corner (x 8..18, y 9..19, z 20..26) with its mast (9, 10) to
# 33; the red star on the roof at (31, 25); a vent (34..38, 34..38), a fan (38, 12), a roof pipe along y 41; sandbags at
# x 6..14 and 34..42 along the front; a flood lamp at (16, 44, 12).
def detail_barracks_soviets(root, objs):
    mirror(root); K = Kit(root, 'soviets'); M = common_mats(K)
    conc = [K.mat('sb_c1', '#8a867b', 'wall', k_age=1.9), K.mat('sb_c2', '#817d75', 'wall', k_age=2.1), K.mat('sb_c3', '#8f8a80', 'wall', k_age=1.8)]
    core = K.mat('sb_core', '#5e5b54', 'wall'); bat = K.mat('sb_bat', '#6d6a62', 'wall', k_age=1.6); slab = K.mat('sb_slab', '#7d786e', 'ground')
    cap = K.mat('sb_cap', '#77736a', 'wall', k_age=1.5); tar = K.mat('sb_tar', '#2b2a28', 'ground')
    red = K.mat('sb_red', '#ad3128', 'paint', is_team=True); rdark = K.mat('sb_rdark', '#781d18', 'paint', is_team=True)
    oliv = K.mat('sb_olive', '#56603b', 'paint'); olivd = K.mat('sb_oliveD', '#414a2c', 'paint'); glass = K.mat('sb_glass', '#1f2a30', 'glass')
    # the pad: a concrete slab with joints, a darker apron before the door
    bx(K, (0, 0, 0), (48, 48, 1.0), slab, bevel=0.2)
    for k in range(1, 4): bx(K, (k * 12 - 0.1, 0.2, 0.99), (k * 12 + 0.1, 47.8, 1.03), M.dark, bevel=0); bx(K, (0.2, k * 12 - 0.1, 0.99), (47.8, k * 12 + 0.1, 1.03), M.dark, bevel=0)
    bx(K, (17, 44, 0.98), (31, 48, 1.06), K.mat('sb_apron', '#5f5b52', 'ground'), bevel=0.05)
    # the blockhouse: battered foot, precast panels, the red band, the roof slab, the tar roof and its crenellated parapet
    batter(K, 4, 6, 44, 44, 1.0, 5.0, 2.2, bat)
    precast(K, 4, 6, 44, 44, 1.0, 14.0, core, conc, px=8.0, pz=4.33, holes=[('S', 19, 29, 0, 11)], seed=3)
    bx(K, (4.0, 6.0, 14.0), (44.5, 44.5, 17.0), rdark, bevel=0.1)
    bx(K, (3.9, 44.45, 14.4), (44.6, 44.75, 16.6), red, bevel=0.05); bx(K, (44.45, 5.9, 14.4), (44.75, 44.6, 16.6), red, bevel=0.05)
    bx(K, (3.0, 5.0, 17.0), (45.4, 45.4, 18.8), cap, bevel=0.2)
    bx(K, (5.0, 7.0, 18.8), (43.4, 43.4, 19.1), tar, bevel=0.05)
    merlons(K, 3.6, 5.6, 44.8, 44.8, 18.8, 2.0, cap, step=4.0, w=1.0)
    # slit windows (embrasures with steel frames and concrete hoods)
    for x in list(range(7, 18, 3)) + list(range(31, 42, 3)): slit(K, 'S', x + 0.5, 10.5, 1.6, 1.3, 44.45, glass, M.dark, cap)
    for y in range(10, 41, 3): slit(K, 'E', y + 0.5, 10.5, 1.6, 1.3, 44.45, glass, M.dark, cap)
    # the door: an armoured double leaf in the recess, horizontal ribs and rivets, hinges, a hazard sill, under a heavy hood
    bx(K, (19.0, 43.6, 1.0), (29.0, 44.1, 10.4), olivd, bevel=0.05)
    for s, x0 in ((0, 19.2), (1, 24.1)):
        bx(K, (x0, 44.0, 1.2), (x0 + 4.7, 44.4, 10.0), oliv, bevel=0.06)
        for z in (2.6, 4.6, 6.6, 8.6): bx(K, (x0 + 0.3, 44.35, z - 0.2), (x0 + 4.4, 44.6, z + 0.2), olivd, bevel=0.03)
        bolt_row(K, (x0 + 0.35, 44.45, 9.6), (x0 + 4.35, 44.45, 9.6), 6, M.dark, r=0.12)
        bolt_row(K, (x0 + 0.35, 44.45, 1.6), (x0 + 4.35, 44.45, 1.6), 6, M.dark, r=0.12)
        hx = 19.4 if s == 0 else 28.6
        for z in (3.0, 8.0): bx(K, (hx - 0.3, 44.3, z - 0.5), (hx + 0.3, 44.7, z + 0.5), M.dark, bevel=0.03)
    for x in (23.4, 24.6): K.box((x, 44.7, 5.6), (0.25, 0.4, 1.6), M.galv, bevel=0.02)
    stripes(K, (24.0, 44.6, 1.06), (10.0, 1.2, 0.08), 0.0, M.yel, M.blk, n=10)
    bx(K, (17.0, 43.0, 10.4), (31.0, 46.6, 12.4), cap, bevel=0.15)                       # the hood
    for x in (17.6, 30.4): khull(K, [(x - 0.5, 44.4, 10.4), (x + 0.5, 44.4, 10.4), (x - 0.5, 46.4, 10.4), (x + 0.5, 46.4, 10.4), (x - 0.5, 44.4, 8.0), (x + 0.5, 44.4, 8.0)], cap, name='corbel')
    lampbox(K, (24.0, 46.5, 10.2), (0, 1, 0), M.dark, M.lamp, 0.9)
    lampbox(K, (16.0, 44.5, 12.0), (0, 1, 0), M.dark, M.lamp)
    # the banner on its rod (the game's x 20..28 from z 16, over the band)
    K.rod((19.0, 45.0, 17.3), (29.0, 45.0, 17.3), 0.14, M.steel)
    for x in (19.0, 29.0): bx(K, (x - 0.2, 44.4, 17.0), (x + 0.2, 45.1, 17.6), M.dark, bevel=0)
    K.decal(banner_img(200, 240), 'sb_banner', (24.0, 45.05, 14.75), (0, 1, 0), 5.0, aspect=200 / 240 * 1.0)
    # the watch post on the roof (north-west), its windows facing south and east, a searchlight, the mast with a red lamp
    precast(K, 8, 9, 18, 19, 19.1, 25.6, core, conc, px=5.0, pz=6.5, holes=[('S', 9, 17, 22, 24.5), ('E', 10, 18, 22, 24.5)], seed=9)
    bx(K, (8.6, 18.9, 22.6), (17.4, 19.2, 24.2), glass, bevel=0); bx(K, (17.9, 9.6, 22.6), (18.2, 18.4, 24.2), glass, bevel=0)
    for u in (11.0, 13.0, 15.0): bx(K, (u - 0.15, 19.0, 22.6), (u + 0.15, 19.45, 24.2), M.dark, bevel=0); bx(K, (18.0, u - 0.15 + 0.5, 22.6), (18.45, u + 0.15 + 0.5, 24.2), M.dark, bevel=0)
    bx(K, (7.0, 8.0, 25.6), (19.2, 20.2, 26.8), cap, bevel=0.15)
    K.cyl((15.0, 16.0, 27.4), 0.9, 1.2, M.dark, 'Z', seg=16); K.cyl((15.0, 16.0, 28.6), 1.1, 1.4, M.dark, 'X', seg=18)
    K.cyl((15.75, 16.0, 28.6), 0.9, 0.12, M.lamp, 'X', seg=18, bevel=0)
    K.cyl((9.0, 10.0, 30.0), 0.22, 6.4, M.steel, 'Z', seg=10); K.box((9.0, 10.0, 33.3), (0.5, 0.5, 0.5), M.avn, bevel=0)
    for (dx, dy) in ((1.4, 0.0), (0.0, 1.4)): K.rod((9.0, 10.0, 31.0), (9.0 + dx, 10.0 + dy, 31.6), 0.06, M.dark)
    for aa in (0.25, 1.35): K.cyl((17.8 + 0.6 * math.cos(aa), 18.6 + 0.6 * math.sin(aa), 25.0), 0.5, 1.2, M.steel, 'Z', seg=12, r2=0.9)   # loudspeakers
    ladder(K, (13.0, 19.6, 19.1), (13.0, 19.6, 26.4), M.dark, w=1.0, normal=(0, 1, 0))
    # roof: the red star, a louvred vent, a fan housing, the pipe along the south edge, a hatch, lightning rods
    K.decal(star_rgba(), 'sb_star', (31.0, 25.0, 19.16), (0, 0, 1), 13.0)
    bx(K, (34.0, 34.0, 19.1), (38.0, 38.0, 21.2), M.steel, bevel=0.08)
    for k in range(5): bx(K, (34.3, 34.4 + k * 0.78, 20.2), (37.7, 34.8 + k * 0.78, 20.6), M.dark, bevel=0, rz=0.0)
    bx(K, (33.7, 33.7, 21.2), (38.3, 38.3, 21.5), M.dark, bevel=0.05)
    K.cyl((38.0, 12.0, 20.0), 2.5, 1.8, M.steel, 'Z', seg=32); K.cyl((38.0, 12.0, 20.95), 2.2, 0.1, M.dark, 'Z', seg=32, bevel=0)
    for k in range(6): K.box((38.0, 12.0, 21.0), (4.2, 0.18, 0.12), M.galv, rz=k * math.pi / 6, bevel=0)
    pipe_run(K, [(20.0, 41.0, 20.5), (42.0, 41.0, 20.5), (42.0, 41.0, 19.2)], 0.85, M.steel, flange=M.dark)
    for x in (24.0, 30.0, 36.0): bx(K, (x - 0.3, 40.4, 19.1), (x + 0.3, 41.6, 19.8), M.dark, bevel=0)
    bx(K, (24.0, 22.0, 19.1), (27.0, 25.0, 19.7), M.steel, bevel=0.06); bx(K, (24.2, 23.3, 19.7), (24.6, 23.7, 20.0), M.dark, bevel=0)
    for (x, y) in ((5.2, 43.2), (42.8, 7.2)): K.cyl((x, y, 22.5), 0.08, 3.0, M.copper, 'Z', seg=6, bevel=0)
    # a sandbagged machine-gun post on the roof's south-east corner, the stair house's hatch, a cable tray along the parapet
    sandbag_ring(K, [(38.4, 36.0), (42.6, 36.0), (42.6, 42.6), (36.0, 42.6), (36.0, 39.0)], 19.1, 2, M.sand, M.sand2, l=1.7, w=1.1, h=0.75, seed=31)
    K.cyl((40.0, 40.0, 20.4), 0.5, 2.6, M.dark, 'Z', seg=10)
    for a in (0.3, 2.4, 4.4): K.rod((40.0, 40.0, 21.2), (40.0 + 1.4 * math.cos(a), 40.0 + 1.4 * math.sin(a), 19.2), 0.1, M.dark)
    F = Matrix.Translation((40.0, 40.0, 21.9)) @ Matrix.Rotation(0.75, 4, 'Z')
    for (c, sz) in (((0.6, 0, 0), (3.0, 0.7, 0.8)), ((-0.8, 0, -0.2), (1.2, 0.9, 1.0))):
        o = K.box((0, 0, 0), sz, M.dark, bevel=0.04); o.matrix_basis = F @ Matrix.Translation(c)
    o = K.cyl((0, 0, 0), 0.18, 4.4, M.dark, 'X', seg=8); o.matrix_basis = F @ Matrix.Translation((3.6, 0, 0.1))
    o = K.cyl((0, 0, 0), 0.32, 0.6, M.dark, 'X', seg=10); o.matrix_basis = F @ Matrix.Translation((5.6, 0, 0.1))
    o = K.box((0, 0, 0), (1.0, 1.2, 0.8), M.olive, bevel=0.03); o.matrix_basis = F @ Matrix.Translation((0.4, -1.0, -0.5))
    bx(K, (26.0, 9.0, 19.1), (31.0, 14.0, 22.6), cap, bevel=0.12); bx(K, (25.7, 8.7, 22.6), (31.3, 14.3, 23.0), M.dark, bevel=0.05)
    bx(K, (31.0, 10.0, 19.4), (31.35, 13.0, 22.0), K.mat('sb_doorr', '#414a2c', 'paint'), bevel=0.03)
    for x in range(8, 41, 4): bx(K, (x, 43.2, 19.1), (x + 0.3, 43.8, 19.9), M.dark, bevel=0)
    bx(K, (7.0, 43.3, 19.8), (42.0, 43.7, 20.0), M.galv, bevel=0)
    # downpipes, a cable run and junction boxes on the east wall, a caged ladder up to the roof, an alarm bell
    for (x, y) in ((44.85, 44.85), (44.85, 7.0)): K.rod((x, y, 17.0), (x, y, 1.2), 0.32, M.steel); K.box((x, y, 1.3), (0.9, 0.9, 0.4), M.steel, bevel=0.05)
    ladder(K, (45.2, 36.0, 1.0), (45.2, 36.0, 20.5), M.dark, w=1.0, normal=(1, 0, 0), cage=True)
    K.rod((45.1, 12.0, 12.6), (45.1, 30.0, 12.6), 0.12, M.dark)
    for y in (14.0, 22.0, 29.0): bx(K, (44.9, y - 0.8, 11.4), (45.6, y + 0.8, 13.2), M.green, bevel=0.05)
    K.cyl((45.4, 33.0, 13.4), 0.6, 0.6, M.red, 'X', seg=16); K.box((45.1, 33.0, 13.4), (0.3, 0.4, 0.4), M.dark, bevel=0)
    lampbox(K, (44.6, 20.0, 13.4), (1, 0, 0), M.dark, M.lamp, 0.8)
    # the sandbag emplacements either side of the door, barbed wire along them; ammunition boxes, drums, a fire point
    for xa, xb in ((5.5, 15.0), (33.0, 42.5)):
        sandbag_ring(K, [(xa, 46.6), (xb, 46.6)], 1.0, 4, M.sand, M.sand2, l=1.9, w=1.3, h=0.8, seed=int(xa))
        sandbag_ring(K, [(xa, 45.0), (xa, 46.6)], 1.0, 3, M.sand, M.sand2, l=1.6, w=1.2, h=0.8, seed=int(xa) + 7)
        concertina(K, (xa + 0.4, 46.6, 4.6), (xb - 0.4, 46.6, 4.6), 0.55, M.dark, seed=int(xa))
    for (x, y, z) in ((31.6, 45.0, 1.0), (31.6, 45.0, 1.9)): bx(K, (x, y, z), (x + 2.2, y + 1.2, z + 0.9), M.olive, bevel=0.06)
    drum(K, (2.4, 44.0, 1.0), rdark, M.dark, r=0.85, h=2.5); drum(K, (2.0, 41.8, 1.0), M.olive, M.dark, r=0.85, h=2.5)
    drum(K, (46.0, 46.0, 1.0), M.olive, M.dark, r=0.8, h=2.4)
    bx(K, (46.0, 26.0, 1.0), (47.2, 30.0, 4.6), M.red, bevel=0.05)
    for y in (27.0, 29.0): K.cyl((47.3, y, 2.4), 0.35, 1.8, M.red, 'Z', seg=12)
    K.decal(hazard_rgba(), 'sb_haz', (45.0, 24.5, 8.0), (1, 0, 0), 1.3)
    return K.objs


# ---- Soviet War Factory (TS_MODELS.factory_soviets): the pad 72 x 48. The precast hall x 2..70, y 4..46, 22 high on a battered
# foot, pilasters at x 2, 14, 56, 68 on the front, a red band (z 18..21), the roof slab; a rusted, corrugated barrel vault
# (x 4..68, y 5..45, rising 8.8 over z 23) between concrete end walls; windows x 3..14 and 57..68 at z 12..15; the door
# x 20..52 (z 1..16, the shutter) between hazard jambs under a steel lintel with the star plate (x 30..42); banners at x 6..11
# and 61..66 from z 22; two banded stacks at (60, 8) to 42 and (66, 8) to 39; a pipe along the back; flood lamps at the
# front corners.
def detail_factory_soviets(root, objs):
    mirror(root); K = Kit(root, 'soviets'); M = common_mats(K)
    conc = [K.mat('sf_c1', '#8a867b', 'wall', k_age=2.0), K.mat('sf_c2', '#817d75', 'wall', k_age=2.2), K.mat('sf_c3', '#8f8a80', 'wall', k_age=1.9)]
    core = K.mat('sf_core', '#5e5b54', 'wall'); bat = K.mat('sf_bat', '#6d6a62', 'wall', k_age=1.6); slab = K.mat('sf_slab', '#7d786e', 'ground')
    cap = K.mat('sf_cap', '#77736a', 'wall', k_age=1.5); pil = K.mat('sf_pil', '#7a766c', 'wall', k_age=1.6)
    red = K.mat('sf_red', '#ad3128', 'paint', is_team=True); rdark = K.mat('sf_rdark', '#781d18', 'paint', is_team=True)
    white = K.mat('sf_white', '#d8d4c8', 'paint'); oliv = K.mat('sf_olive', '#56603b', 'paint'); olivd = K.mat('sf_oliveD', '#3c4429', 'paint')
    glass = K.mat('sf_glass', '#22303a', 'glass'); rustm = make_mat(lin('#6c432c'), 'sf_vault', 'metal', corrugate='X', k_age=1.9); rustm2 = make_mat(lin('#5a3826'), 'sf_vault2', 'metal', corrugate='X', k_age=2.1)
    gold = K.mat('sf_gold', '#d9b25a', 'paint')
    # the pad, joints, the dark apron before the door with tyre marks, painted chevrons
    bx(K, (0, 0, 0), (72, 48, 2.0), slab, bevel=0.25)
    for k in range(1, 6): bx(K, (k * 12 - 0.1, 0.2, 1.99), (k * 12 + 0.1, 47.8, 2.03), M.dark, bevel=0)
    for k in range(1, 4): bx(K, (0.2, k * 12 - 0.1, 1.99), (71.8, k * 12 + 0.1, 2.03), M.dark, bevel=0)
    bx(K, (18.0, 45.0, 1.98), (54.0, 48.0, 2.06), K.mat('sf_apron', '#5a564e', 'ground'), bevel=0.05)
    for x in (25.0, 30.5, 41.5, 47.0): bx(K, (x - 1.2, 45.2, 2.06), (x + 1.2, 47.9, 2.09), K.mat('sf_tyre', '#3e3a33', 'ground'), bevel=0)
    for x in (19.0, 53.0): K.decal(chevrons(), 'sf_chev', (x, 46.5, 2.1), (0, 0, 1), 2.6)
    # the hall: battered foot, precast walls, pilasters, the band, the roof slab
    batter(K, 2, 4, 70, 46, 2.0, 5.0, 2.0, bat)
    precast(K, 2, 4, 70, 46, 2.0, 18.0, core, conc, px=6.0, pz=4.0, holes=[('S', 17.5, 54.5, 0, 17)], seed=5)
    for x in (2.0, 14.0, 56.0, 68.0):
        bx(K, (x - 0.2, 44.0, 2.0), (x + 2.2, 47.4, 22.8), pil, bevel=0.15); bx(K, (x - 0.4, 46.8, 22.6), (x + 2.4, 47.8, 23.4), cap, bevel=0.08)
        khull(K, [(x - 0.5, 46.0, 2.0), (x + 2.5, 46.0, 2.0), (x - 0.5, 48.0, 2.0), (x + 2.5, 48.0, 2.0), (x - 0.2, 47.4, 9.0), (x + 2.2, 47.4, 9.0), (x - 0.2, 46.0, 9.0), (x + 2.2, 46.0, 9.0)], pil, name='buttress')
    bx(K, (2.0, 4.0, 18.0), (70.5, 46.5, 21.0), rdark, bevel=0.1)
    for (a, b) in (((1.9, 46.45, 18.4), (70.6, 46.75, 20.6)), ((70.45, 3.9, 18.4), (70.75, 46.6, 20.6))): bx(K, a, b, red, bevel=0.05)
    bx(K, (1.0, 3.0, 21.0), (71.4, 47.6, 23.0), cap, bevel=0.2)
    # the barrel vault: corrugated rusting sheet on arched ribs, concrete end walls, a ridge ventilator
    R = 21.0; ys = [5.0 + 40.0 * k / 24 for k in range(25)]
    zf = lambda y: 23.0 + math.sqrt(max(0.0, R * R - (y - 25.0) ** 2)) * 0.42
    for k in range(8): sheet(K, [[(x, y, zf(y)) for y in ys] for x in (4.0 + k * 8.0, 12.0 + k * 8.0)], rustm if k % 2 == 0 else rustm2, name='vault')
    sheet(K, [[(x, y, zf(y) - 0.35) for y in ys] for x in (68.0, 4.0)], K.mat('sf_vin', '#2a2420', 'metal'), name='vault_in')
    for x in range(4, 69, 8):
        for a, b in zip(ys, ys[1:]): K.rod((x, a, zf(a) + 0.12), (x, b, zf(b) + 0.12), 0.22, M.dark, seg=8)
    for a, b in zip(ys, ys[1:]):
        for x in (4.6, 67.4): khull(K, [(x - 0.6, a, 23.0), (x + 0.6, a, 23.0), (x - 0.6, b, 23.0), (x + 0.6, b, 23.0), (x - 0.6, a, zf(a) + 0.5), (x + 0.6, a, zf(a) + 0.5), (x - 0.6, b, zf(b) + 0.5), (x + 0.6, b, zf(b) + 0.5)], cap, bevel=0.05, name='gable')
    for k in range(6):
        x0 = 10.0 + k * 9.0
        bx(K, (x0, 23.6, zf(25.0) - 0.2), (x0 + 6.0, 26.4, zf(25.0) + 1.4), M.steel, bevel=0.08)
        for j in range(5): bx(K, (x0 + 0.4 + j * 1.15, 23.5, zf(25.0) + 0.1), (x0 + 0.9 + j * 1.15, 26.5, zf(25.0) + 1.0), M.dark, bevel=0)
        bx(K, (x0 - 0.2, 23.3, zf(25.0) + 1.4), (x0 + 6.2, 26.7, zf(25.0) + 1.7), M.dark, bevel=0.04)
    for (x, y) in ((22.0, 36.0), (46.0, 36.0), (34.0, 12.0)): K.cyl((x, y, zf(y) + 0.6), 1.1, 1.6, M.steel, 'Z', seg=16); K.cyl((x, y, zf(y) + 1.7), 1.6, 0.6, M.dark, 'Z', seg=16, r2=0.7)
    # the east gable's face: a round louvre, the ladder up from the roof slab
    K.cyl((68.3, 25.0, 27.5), 2.0, 0.4, M.dark, 'X', seg=28)
    for k in range(5): bx(K, (68.4, 23.4, 26.3 + k * 0.6), (68.7, 26.6, 26.6 + k * 0.6), M.steel, bevel=0)
    # windows: strips with mullions and concrete sills between the pilasters
    for (xa, xb) in ((4.6, 13.6), (58.4, 67.4)):
        bx(K, (xa, 46.2, 12.0), (xb, 46.6, 15.0), glass, bevel=0)
        for x in [xa + k * (xb - xa) / 4 for k in range(5)]: bx(K, (x - 0.18, 46.4, 12.0), (x + 0.18, 46.85, 15.0), M.dark, bevel=0)
        bx(K, (xa - 0.3, 46.3, 11.5), (xb + 0.3, 47.1, 12.0), cap, bevel=0.05); bx(K, (xa - 0.3, 46.3, 15.0), (xb + 0.3, 46.9, 15.4), cap, bevel=0.05)
    for y in range(9, 42, 4): slit(K, 'E', y + 1.0, 13.5, 2.4, 3.0, 70.45, glass, M.dark, cap)
    # the door: a slatted olive shutter in its recess, hazard jambs, the guide rails, the steel lintel and the star plate
    bx(K, (20.0, 45.4, 2.0), (52.0, 45.9, 16.0), olivd, bevel=0.02)
    for k in range(14):
        z = 2.4 + k * 1.0; bx(K, (20.2, 45.8, z), (51.8, 46.2, z + 0.82), oliv if k % 3 else olivd, bevel=0.04)
    bx(K, (20.2, 45.9, 2.0), (51.8, 46.4, 2.5), M.dark, bevel=0.03)
    for x in (18.0, 52.0):
        bx(K, (x, 44.0, 2.0), (x + 2.0, 47.0, 17.0), M.yel, bevel=0.06)
        K.decal(chevrons(256, k=8), 'sf_jamb', (x + 1.0, 47.02, 9.5), (0, 1, 0), 15.0, aspect=2.0 / 15.0)
        bx(K, (x + (1.7 if x < 30 else 0.0), 46.0, 2.0), (x + (2.0 if x < 30 else 0.3), 46.6, 16.0), M.dark, bevel=0)
    bx(K, (17.0, 44.0, 16.0), (55.0, 47.2, 21.0), M.steel, bevel=0.1)
    bolt_row(K, (17.6, 47.3, 16.5), (54.4, 47.3, 16.5), 24, M.dark, r=0.16); bolt_row(K, (17.6, 47.3, 20.5), (54.4, 47.3, 20.5), 24, M.dark, r=0.16)
    bx(K, (29.5, 46.9, 15.8), (42.5, 47.8, 21.4), rdark, bevel=0.1)
    K.decal(star_rgba(256, red='#d9b25a', edge='#8a6a20'), 'sf_star', (36.0, 47.85, 18.6), (0, 1, 0), 5.4)
    for x in (30.2, 41.8):
        for z in (16.4, 20.8): K.cyl((x, 47.85, z), 0.2, 0.2, M.dark, 'Y', seg=8, bevel=0)
    for x in (21.0, 51.0):
        K.cyl((x, 47.4, 3.2), 0.45, 2.4, M.yel, 'Z', seg=14)
        for z in (2.6, 3.8): K.cyl((x, 47.4, z), 0.47, 0.4, M.blk, 'Z', seg=14, bevel=0)
    # the banners and their rods
    for xa, xb in ((5.0, 12.0), (60.0, 67.0)):
        K.rod((xa, 47.2, 22.2), (xb, 47.2, 22.2), 0.14, M.steel)
        for x in (xa, xb): bx(K, (x - 0.2, 46.4, 21.9), (x + 0.2, 47.4, 22.5), M.dark, bevel=0)
        K.decal(banner_img(200, 300), 'sf_banner', ((xa + xb) / 2, 47.3, 17.9), (0, 1, 0), 8.2, aspect=200 / 300)
    # the stacks on the roof at the back, braced to it
    for (x, y, h, r) in ((60.0, 8.0, 42.0, 2.8), (66.0, 8.0, 39.0, 2.4)):
        bx(K, (x - r - 0.8, y - r - 0.8, 22.9), (x + r + 0.8, y + r + 0.8, 24.2), cap, bevel=0.1)
        stack(K, x, y, 24.2, h, r, conc[0], red, white, M.dark, M.avn, M.dark)
    K.rod((60.0 + 2.8, 8.0, 34.0), (66.0 - 2.4, 8.0, 33.0), 0.18, M.dark)
    pipe_run(K, [(4.0, 4.0, 24.0), (56.0, 4.0, 24.0), (58.0, 6.5, 24.0)], 1.2, M.steel, flange=M.dark)
    # the east side: a man door with steps and a canopy, a cabinet bank with conduits, a fuel tank on saddles, drums and crates
    bx(K, (70.2, 30.5, 2.0), (70.7, 34.5, 9.0), olivd, bevel=0.04); bx(K, (70.5, 30.0, 9.0), (72.0, 35.0, 9.4), M.dark, bevel=0.04)
    for k in range(3): bx(K, (70.5 + k * 0.5, 30.4, 2.0), (71.6, 34.6, 2.0 + (3 - k) * 0.5), cap, bevel=0.04)
    K.decal(hazard_rgba(), 'sf_haz', (70.8, 36.4, 7.0), (1, 0, 0), 1.3)
    for k in range(3): bx(K, (70.6, 13.0 + k * 2.2, 2.0), (71.8, 15.0 + k * 2.2, 6.4), M.green, bevel=0.05)
    for k in range(3): K.rod((71.2, 14.0 + k * 2.2, 6.4), (70.9, 14.0 + k * 2.2, 17.6), 0.16, M.dark)
    lampbox(K, (70.4, 25.0, 17.0), (1, 0, 0), M.dark, M.lamp)
    for (x, y) in ((3.0, 47.4), (68.4, 47.4)): lampbox(K, (x + 0.6, y, 19.0), (0, 1, 0), M.dark, M.lamp)
    for (x, y) in ((63.0, 47.0), (64.8, 46.6)): drum(K, (x, y, 2.0), rdark if x < 64 else M.olive, M.dark, r=0.8, h=2.4)
    for (x, z) in ((7.0, 2.0), (9.4, 2.0), (8.2, 3.6)): bx(K, (x - 1.1, 46.6, z), (x + 1.1, 47.9, z + 1.6), M.olive, bevel=0.06)
    return K.objs


# ---- SAM Site (STRUCTURES.sam, samDoor, HEADS.sam): the pad 48 x 24. A concrete collar r 9.5 round the launcher pit (r 7.5) at
# (24, 12); door rails along y 3 and 20 (x 5..43); hazard blocks at two corners; two sliding doors (9 x 17), drawn apart; the
# launcher (HEADS.sam: a 10 x 10 platform, the side's colour on its top, two missiles side by side on rails rising toward its
# front, red noses) raised out of the pit. Here the pad is a raised revetment (so the pit has depth above the ground) and the
# launcher stands on its lift, its missiles raised, turned toward the viewer.
def detail_sam(root, objs, tface=-0.62, elev=0.45):
    mirror(root); K = Kit(root, 'soviets'); M = common_mats(K)
    CX, CY, Z0 = 24.0, 12.0, 3.0
    slab = K.mat('ss_slab', '#7d786e', 'ground'); conc = K.mat('ss_conc', '#8d897e', 'wall', k_age=1.4); cap = K.mat('ss_cap', '#77736a', 'wall', k_age=1.5)
    pit = K.mat('ss_pit', '#141310', 'ground'); pitw = K.mat('ss_pitw', '#3a3732', 'wall', k_age=2.0)
    red = K.mat('ss_red', '#ad3128', 'paint', is_team=True); rdark = K.mat('ss_rdark', '#781d18', 'paint', is_team=True)
    doorm = K.mat('ss_door', '#5d5e58', 'metal'); doord = K.mat('ss_doord', '#46473f', 'metal'); gun = K.mat('ss_gun', '#34362f', 'metal')
    white = K.mat('ss_white', '#cdc9bc', 'paint'); nose = K.mat('ss_nose', '#a8261c', 'paint')
    # the revetment: a raised concrete pad (sloped sides) with a hole for the pit; its top's joints
    hole = 7.5
    khull(K, [(0, 0, 0), (48, 0, 0), (48, 24, 0), (0, 24, 0), (0.8, 0.8, Z0), (47.2, 0.8, Z0), (47.2, 23.2, Z0), (0.8, 23.2, Z0)], slab, bevel=0.2, name='pad_outer')
    # (the hollow: the pit's wall, a dark floor near the ground; the pad's top is laid round it in pieces)
    bm = bmesh.new(); seg = 48
    top = [bm.verts.new((CX + hole * math.cos(2 * math.pi * i / seg), CY + hole * math.sin(2 * math.pi * i / seg), Z0 + 0.06)) for i in range(seg)]
    bot = [bm.verts.new((CX + hole * math.cos(2 * math.pi * i / seg), CY + hole * math.sin(2 * math.pi * i / seg), 0.3)) for i in range(seg)]
    for i in range(seg): bm.faces.new((top[i], top[(i + 1) % seg], bot[(i + 1) % seg], bot[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.reverse_faces(bm, faces=bm.faces)
    K._obj(bm, 'pit_wall', pitw, bevel=0)
    K.cyl((CX, CY, 0.32), hole, 0.05, pit, 'Z', seg=48, bevel=0)
    # the pad's top: a ring and the field round it, a thin skin over the hull's top (the hull is solid: hide its middle with
    # the pit's dark disc drawn a hair above the top)
    K.cyl((CX, CY, Z0 + 0.04), hole - 0.02, 0.06, pit, 'Z', seg=48, bevel=0)
    for x in (12.0, 36.0): bx(K, (x - 0.08, 1.0, Z0 - 0.01), (x + 0.08, 23.0, Z0 + 0.03), M.dark, bevel=0)
    # the collar: a raised concrete ring with a steel lip, bolts
    bm = bmesh.new(); ro, ri = 9.5, hole; prof = [(ri, Z0), (ri, Z0 + 1.8), (ri + 0.3, Z0 + 2.1), (ro - 0.6, Z0 + 2.1), (ro, Z0 + 1.5), (ro, Z0)]
    rings = [[bm.verts.new((CX + r * math.cos(2 * math.pi * i / 64), CY + r * math.sin(2 * math.pi * i / 64), z)) for i in range(64)] for (r, z) in prof]
    for a, b in zip(rings, rings[1:]):
        for i in range(64): f = bm.faces.new((a[i], a[(i + 1) % 64], b[(i + 1) % 64], b[i])); f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); K._obj(bm, 'collar', conc, bevel=0)
    torus(K, (CX, CY, Z0 + 2.05), hole + 0.15, 0.22, M.dark, seg=64, rseg=8)
    for k in range(24):
        a = 2 * math.pi * k / 24; K.cyl((CX + 8.6 * math.cos(a), CY + 8.6 * math.sin(a), Z0 + 2.15), 0.16, 0.12, M.dark, 'Z', seg=6, bevel=0)
    # rails along y 3 and 20 with stops; the two doors drawn apart (each 9 x 17), ribbed, a hazard edge where they meet, rollers
    for y in (3.5, 20.5):
        bx(K, (4.5, y - 0.5, Z0), (43.5, y + 0.5, Z0 + 0.35), M.dark, bevel=0.03); bx(K, (4.6, y - 0.25, Z0 + 0.35), (43.4, y + 0.25, Z0 + 0.6), M.steel, bevel=0.02)
        for x in (4.8, 43.2): bx(K, (x - 0.5, y - 0.7, Z0), (x + 0.5, y + 0.7, Z0 + 1.4), M.yel, bevel=0.05)
    for (x0, inner) in ((5.8, 14.8), (33.2, 33.2)):
        bx(K, (x0, 3.5, Z0 + 0.9), (x0 + 9.0, 20.5, Z0 + 1.6), doorm, bevel=0.06)
        for k in range(1, 5): bx(K, (x0 + 0.2, 3.5 + k * 3.4 - 0.25, Z0 + 1.6), (x0 + 8.8, 3.5 + k * 3.4 + 0.25, Z0 + 1.85), doord, bevel=0.03)
        K.decal(chevrons(256, k=10), 'ss_edge', (inner, 12.0, Z0 + 1.64), (0, 0, 1), 17.0, aspect=1.0 / 17.0)
        for y in (3.5, 20.5):
            for dx in (1.5, 7.5): K.cyl((x0 + dx, y, Z0 + 0.95), 0.55, 0.6, M.dark, 'Y', seg=14)
        bx(K, (x0 + 3.5, 11.0, Z0 + 1.6), (x0 + 5.5, 13.0, Z0 + 1.9), M.dark, bevel=0.03)
    # hazard blocks at the corners (bollards), warning lamps
    for (x0, y0) in ((1.0, 1.0), (44.0, 20.0)):
        bx(K, (x0, y0, Z0), (x0 + 3.0, y0 + 3.0, Z0 + 1.2), M.yel, bevel=0.1)
        K.decal(chevrons(128, k=4), 'ss_blk', (x0 + 1.5, y0 + 1.5, Z0 + 1.22), (0, 0, 1), 3.0)
    for (x, y) in ((44.5, 1.8), (3.0, 22.2)): K.cyl((x, y, Z0 + 0.8), 0.25, 1.6, M.dark, 'Z', seg=8); K.cyl((x, y, Z0 + 1.9), 0.45, 0.6, M.avn, 'Z', seg=12)
    # the control box and cable trench to the pit, a spare missile crate
    bx(K, (40.0, 8.0, Z0), (43.6, 10.5, Z0 + 3.6), M.green, bevel=0.06); bx(K, (43.6, 8.3, Z0 + 0.4), (43.75, 10.2, Z0 + 3.2), M.dark, bevel=0)
    K.decal(hazard_rgba(), 'ss_haz', (43.8, 9.25, Z0 + 2.6), (1, 0, 0), 1.0)
    for k in range(8): bx(K, (33.3 + k * 0.85, 8.8, Z0 - 0.01), (34.0 + k * 0.85, 9.8, Z0 + 0.12), M.steel, bevel=0)
    bx(K, (2.0, 6.0, Z0), (4.4, 18.0, Z0 + 2.0), K.mat('ss_crate', '#4c5638', 'paint'), bevel=0.08)
    for y in (8.0, 12.0, 16.0): bx(K, (1.9, y - 0.2, Z0), (4.5, y + 0.2, Z0 + 2.1), M.dark, bevel=0)
    # the launcher: the lift column from the pit floor, a turntable, the platform (the side's colour on top), two missiles on
    # rails on a raised cradle, turned tface, raised elev
    lz = Z0 + 3.4
    K.cyl((CX, CY, (0.4 + lz) / 2), 1.6, lz - 0.4, M.galv, 'Z', seg=24); K.cyl((CX, CY, 1.4), 2.6, 2.0, gun, 'Z', seg=24)
    for a in (0.0, 2.1, 4.2): K.rod((CX + 2.2 * math.cos(a), CY + 2.2 * math.sin(a), 1.0), (CX + 1.0 * math.cos(a), CY + 1.0 * math.sin(a), lz - 1.0), 0.35, M.dark)
    F = Matrix.Translation((CX, CY, lz)) @ Matrix.Rotation(tface, 4, 'Z')
    def P(x, y, z): return tuple(F @ Vector((x, y, z)))
    def fbox(c, s, m, bevel=0.08, F2=None): o = K.box((0, 0, 0), s, m, bevel=bevel); o.matrix_basis = (F2 or F) @ Matrix.Translation(c); return o
    K.cyl(P(0, 0, 0.5), 5.2, 1.0, M.dark, 'Z', seg=40)
    fbox((0, 0, 1.6), (10.0, 10.0, 2.2), gun, bevel=0.15); fbox((0, 0, 2.85), (10.2, 10.2, 0.4), red, bevel=0.08)
    for s in (-1, 1): fbox((0.0, s * 5.15, 1.6), (8.0, 0.2, 1.4), M.dark, bevel=0.02)
    fbox((-4.0, 0, 4.2), (2.6, 4.0, 2.6), gun, bevel=0.1)                                     # the drive housing
    for s in (-1, 1): fbox((0.0, s * 2.6, 4.6), (2.4, 1.0, 3.4), gun, bevel=0.08)              # trunnion cheeks
    G = F @ Matrix.Translation((0.0, 0.0, 5.6)) @ Matrix.Rotation(-elev, 4, 'Y')
    def gbox(c, s, m, bevel=0.06): return fbox(c, s, m, bevel, F2=G)
    def gcyl(c, r, L, m, r2=None, seg=28):
        o = K.cyl((0, 0, 0), r, L, m, 'X', seg=seg, r2=r2); o.matrix_basis = G @ Matrix.Translation(c); return o
    gbox((0.0, 0, 0.0), (2.0, 4.4, 1.8), M.dark)
    for yc in (-3.0, 3.0):
        gbox((2.0, yc, -0.6), (16.0, 1.0, 0.6), M.steel)                                     # the rail
        for x in (-4.0, 2.0, 8.0): gbox((x, yc, -0.95), (0.8, 2.6, 0.5), M.dark)
        gcyl((2.2, yc, 0.6), 1.15, 15.0, white)                                             # the missile: body, nose, fins
        o = K.cyl((0, 0, 0), 1.15, 3.6, nose, 'X', seg=28, r2=0.12); o.matrix_basis = G @ Matrix.Translation((11.5, yc, 0.6))
        gcyl((8.4, yc, 0.6), 1.18, 0.3, M.dark)
        gcyl((-5.6, yc, 0.6), 0.9, 0.6, M.dark); gcyl((-5.95, yc, 0.6), 0.6, 0.2, M.blk)
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2
            o = K.box((0, 0, 0), (2.8, 2.2, 0.14), white, bevel=0.02); o.matrix_basis = G @ Matrix.Translation((-3.8, yc, 0.6)) @ Matrix.Rotation(a, 4, 'X') @ Matrix.Translation((0, 1.4, 0))
            o = K.box((0, 0, 0), (1.0, 1.0, 0.1), white, bevel=0.02); o.matrix_basis = G @ Matrix.Translation((6.2, yc, 0.6)) @ Matrix.Rotation(a, 4, 'X') @ Matrix.Translation((0, 1.4, 0))
        gbox((1.0, yc, 1.78), (1.4, 0.6, 0.12), M.yel)
        gbox((-0.5, yc + (0.9 if yc > 0 else -0.9), -0.2), (0.5, 0.5, 1.4), M.dark)          # the umbilical
    K.rod(P(-4.0, 1.6, 4.4), P(-1.0, 2.4, 6.4), 0.14, M.blk); K.rod(P(-4.0, -1.6, 4.4), P(-1.0, -2.4, 6.4), 0.14, M.blk)
    K.rod(P(3.2, 0, 2.9), tuple(G @ Vector((4.0, 0, -0.9))), 0.45, M.galv)   # the elevating ram
    return K.objs


DETAIL = {'barracks_soviets': detail_barracks_soviets, 'factory_soviets': detail_factory_soviets, 'sam': detail_sam}


# ---- Rebel helpers: corrugated containers and sheds, camouflage paint, canvas, poles -------------------------------------------
RB = dict(rust='#7a4a2c', rustD='#5a3420', scrap='#8f8a74', bag='#b09a6a', tarp='#8a7d55', wood='#6a5238', can='#5a6238', khaki='#a08a5c',
          dirt='#7a6a50', steel='#5d5e58')


def camo_rgba(w=512, h=256, seed=3, cols=('#5c5a3a', '#6e5c3e', '#3f4430', '#8a7c58'), wear=0.0):
    """Hand-brushed camouflage blotches (drab olive, brown, dark green, sand) for painting over a wall: opaque, a little worn."""
    from PIL import Image, ImageDraw, ImageFilter
    rnd = random.Random(seed); im = Image.new('RGBA', (w, h), cols[0]); d = ImageDraw.Draw(im)
    for _ in range(int(w * h / 2600)):
        x, y = rnd.uniform(-20, w + 20), rnd.uniform(-20, h + 20); r = rnd.uniform(14, 42); c = rnd.choice(cols[1:])
        d.polygon([(x + r * math.cos(a) * rnd.uniform(0.5, 1.3), y + r * 0.7 * math.sin(a) * rnd.uniform(0.5, 1.3)) for a in [i * math.pi / 4 for i in range(8)]], fill=c)
    im = im.filter(ImageFilter.GaussianBlur(1.2))
    if wear:
        a = Image.effect_noise((w, h), 60).point(lambda v: 0 if v > 255 * (1 - wear) else 255); im.putalpha(a)
    return im


def container(K, x0, y0, x1, y1, z0, z1, mS, mE, roof, frame, seed=1):
    """A ribbed steel container on blocks: the box, its seen faces corrugated (ribs across each face), corner posts, top rails,
    a roof sheet a little over its edges."""
    bx(K, (x0, y0, z0), (x1, y1, z1), mS, bevel=0.06)
    bx(K, (x0 + 0.2, y1 - 0.05, z0 + 0.3), (x1 - 0.2, y1 + 0.18, z1 - 0.4), mS, bevel=0.02)
    bx(K, (x1 - 0.05, y0 + 0.2, z0 + 0.3), (x1 + 0.18, y1 - 0.2, z1 - 0.4), mE, bevel=0.02)
    for (x, y) in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)): bx(K, (x - 0.35, y - 0.35, z0), (x + 0.35, y + 0.35, z1), frame, bevel=0.05)
    for (a, b) in (((x0, y1 - 0.35, z1 - 0.6), (x1, y1 + 0.3, z1)), ((x1 - 0.35, y0, z1 - 0.6), (x1 + 0.3, y1, z1)), ((x0, y1 - 0.35, z0), (x1, y1 + 0.3, z0 + 0.5)), ((x1 - 0.35, y0, z0), (x1 + 0.3, y1, z0 + 0.5))):
        bx(K, a, b, frame, bevel=0.04)
    bx(K, (x0 - 0.5, y0 - 0.5, z1), (x1 + 0.5, y1 + 0.5, z1 + 0.5), roof, bevel=0.05)


def riveted(K, c, size, m, rivet, face='S'):
    """A patch plate bolted on (face 'S': on a south wall, 'E': on an east wall, 'T': on a roof)."""
    x, y, z = c; lx, ly, lz = size
    K.box(c, size, m, bevel=0.03)
    if face == 'S':
        for dx in (-lx / 2 + 0.35, lx / 2 - 0.35):
            for dz in (-lz / 2 + 0.35, lz / 2 - 0.35): K.cyl((x + dx, y + ly / 2 + 0.05, z + dz), 0.12, 0.12, rivet, 'Y', seg=6, bevel=0)
    elif face == 'E':
        for dy in (-ly / 2 + 0.35, ly / 2 - 0.35):
            for dz in (-lz / 2 + 0.35, lz / 2 - 0.35): K.cyl((x + lx / 2 + 0.05, y + dy, z + dz), 0.12, 0.12, rivet, 'X', seg=6, bevel=0)
    else:
        for dx in (-lx / 2 + 0.35, lx / 2 - 0.35):
            for dy in (-ly / 2 + 0.35, ly / 2 - 0.35): K.cyl((x + dx, y + dy, z + lz / 2 + 0.05), 0.12, 0.12, rivet, 'Z', seg=6, bevel=0)


def pole(K, x, y, z1, m, r=0.45, rnd=None):
    lean = (rnd.uniform(-0.25, 0.25), rnd.uniform(-0.25, 0.25)) if rnd else (0, 0)
    K.rod((x, y, 0.6), (x + lean[0], y + lean[1], z1), r, m, seg=8)
    K.cyl((x, y, 0.9), r + 0.35, 0.8, K.mat('rb_peg', '#4a4234', 'ground'), 'Z', seg=10)


def sag_sheet(K, x0, y0, x1, y1, z, m, poles_x, sx=1.3, sy=1.0, nx=40, ny=24, name='canopy', lift=0.0):
    """A canvas sagging between its poles (rows at poles_x; along y between the front and back rows)."""
    rows = []
    for i in range(nx + 1):
        x = x0 + (x1 - x0) * i / nx; row = []
        dxp = min(abs(x - p) for p in poles_x); span = max(b - a for a, b in zip(poles_x, poles_x[1:]))
        for j in range(ny + 1):
            y = y0 + (y1 - y0) * j / ny; t = (y - y0) / (y1 - y0)
            sag = sx * math.sin(min(1.0, dxp / (span / 2)) * math.pi / 2) ** 2 + sy * math.sin(t * math.pi) + 0.12 * math.sin(x * 1.7 + y * 0.9)
            row.append((x, y, z - sag + lift))
        rows.append(row)
    return sheet(K, rows, m, name=name)


# ---- Rebel Barracks (rbBarracksModel): the pad 48 x 48 of packed dirt. Two prefab quarters along the back on blocks: x 2..26,
# y 3..16 (scrap grey) and x 28..46, y 3..19 (scrap), 10 high under roofs, the side's colour on the eaves, windows on their
# south faces, a door at x 34..40 to the muster area; a stove pipe (8, 8) and a radio whip (42, 6). In front, the open muster
# area under a broad khaki canopy (x 9..47, y 21..44, 15 high, sagging) on wooden poles (x 10, 28, 46 by y 22, 43): a rifle rack
# (x 13..15, y 26..34), benches (x 18..26 at y 28, 34), a water drum (42, 27); sandbags along the open west side (x 3) and
# the front corner; jerry cans at (4..8, 18..20). The door (exitCell) opens south onto the muster ground; nothing stands there.
def detail_barracks_rebels(root, objs):
    mirror(root); K = Kit(root, 'rebels'); M = common_mats(K); rnd = random.Random(11)
    dirt = K.mat('rb_dirt', RB['dirt'], 'ground'); dirt2 = K.mat('rb_dirt2', '#857356', 'ground'); rut = K.mat('rb_rut', '#5c4f3c', 'ground')
    scrapS = make_mat(lin(RB['scrap']), 'rb_scrapS', 'metal', corrugate='X', k_age=1.8); scrapE = make_mat(lin(RB['scrap']), 'rb_scrapE', 'metal', corrugate='Y', k_age=1.8)
    preS = make_mat(lin('#8a8670'), 'rb_preS', 'metal', corrugate='X', k_age=1.8)
    roofm = make_mat(lin('#6b5a44'), 'rb_roof', 'metal', corrugate='Y', k_age=2.0)
    rust = K.mat('rb_rust', RB['rust'], 'metal', k_age=1.8); rustd = K.mat('rb_rustd', RB['rustD'], 'metal', k_age=1.8)
    teal = K.mat('rb_teal', '#4e8580', 'paint', is_team=True); teald = K.mat('rb_teald', '#2f5a56', 'paint', is_team=True)
    wood = K.mat('rb_wood', RB['wood'], 'wood'); khaki = K.mat('rb_khaki', '#8f7a52', 'cloth'); tarp = K.mat('rb_tarp', RB['tarp'], 'cloth')
    patchc = K.mat('rb_patch', '#7d6a48', 'cloth'); patchc2 = K.mat('rb_patch2', '#6a6a48', 'cloth'); rope = K.mat('rb_rope', '#b49c6a', 'cloth')
    can = K.mat('rb_can', RB['can'], 'paint'); glass = K.mat('rb_glass', '#1d1f1e', 'glass'); block = K.mat('rb_block', '#5a5448', 'ground')
    # the ground: packed dirt, the stamped muster ground, boot-worn paths, stones
    bx(K, (0, 0, 0), (48, 48, 1.0), dirt, bevel=0.3)
    bx(K, (10, 22, 0.98), (47, 47, 1.04), dirt2, bevel=0.2)
    for (a, b) in (((36.0, 20.0), (37.0, 48.0)), ((12.0, 46.0), (36.0, 47.0))): bx(K, (a[0], a[1], 1.0), (b[0], b[1], 1.06), rut, bevel=0.1)
    for k in range(18): rock(K, (rnd.uniform(1, 47), rnd.uniform(1, 47), 1.05), rnd.uniform(0.2, 0.45), K.mat('rb_stone', '#6e6656', 'ground'), rnd)
    # the quarters: two containers on blocks, the side's colour on the eaves, windows with propped shutters, patches
    for (x0, y0, x1, y1, mS) in ((2, 3, 26, 16, preS), (28, 3, 46, 19, scrapS)):
        for (x, y) in ((x0 + 1, y0 + 1), (x1 - 1, y0 + 1), (x0 + 1, y1 - 1), (x1 - 1, y1 - 1), ((x0 + x1) / 2, y1 - 1), ((x0 + x1) / 2, y0 + 1)):
            bx(K, (x - 1.0, y - 0.8, 0.9), (x + 1.0, y + 0.8, 1.6), block, bevel=0.08)
        container(K, x0, y0, x1, y1, 1.6, 10.0, mS, scrapE, roofm, rustd, seed=x0)
        bx(K, (x0 - 0.6, y1 - 0.6, 10.0), (x1 + 0.6, y1 + 0.7, 10.9), teal, bevel=0.05)          # the side's colour on the eaves
        for x in range(x0 + 3, x1 - 3, 6):
            bx(K, (x, y1 + 0.1, 5.0), (x + 3.0, y1 + 0.3, 8.0), glass, bevel=0)
            bx(K, (x - 0.2, y1 + 0.2, 4.8), (x + 3.2, y1 + 0.45, 5.0), rustd, bevel=0); bx(K, (x - 0.2, y1 + 0.2, 8.0), (x + 3.2, y1 + 0.45, 8.2), rustd, bevel=0)
            o = K.box((x + 1.5, y1 + 1.0, 8.7), (3.2, 0.2, 2.0), rust, rx=-0.9, bevel=0.03)          # a propped shutter
            K.rod((x + 0.3, y1 + 0.3, 5.4), (x + 0.3, y1 + 1.5, 8.2), 0.06, M.dark)
    # cabin B's east wall (the side the battlefield shows): camouflage brushed over it, a window, the insignia slot's plate, patches
    K.decal(camo_rgba(512, 256, seed=4, wear=0.12), 'rb_camoE', (46.3, 11.0, 5.8), (1, 0, 0), 8.0, aspect=2.0)
    K.decal(camo_rgba(512, 256, seed=7, wear=0.15), 'rb_camoS', (37.0, 19.3, 5.8), (0, 1, 0), 8.0, aspect=2.2)
    bx(K, (46.2, 13.5, 5.0), (46.45, 17.0, 8.0), glass, bevel=0)
    for z in (4.8, 8.0): bx(K, (46.25, 13.3, z), (46.55, 17.2, z + 0.2), rustd, bevel=0)
    for k in range(4): bx(K, (46.3, 13.5, 5.3 + k * 0.75), (46.55, 17.0, 5.45 + k * 0.75), M.dark, bevel=0)   # bars
    bx(K, (46.25, 4.4, 4.0), (46.5, 11.6, 9.2), K.mat('rb_plate', '#4f5233', 'paint'), bevel=0.04)
    K.decal(plate_rgba(512, ground='#4f5233', border='#3f7570', aspect=1.35), 'rb_sign', (46.52, 8.0, 6.6), (1, 0, 0), 4.8, aspect=1.35)
    from insignia import insignia_rgba
    mark = insignia_rgba('rebels', 'sign')
    if mark is not None: K.decal(mark, 'rb_insignia', (46.56, 8.0, 6.6), (1, 0, 0), 3.8, aspect=mark.size[0] / mark.size[1])
    for (y, z) in ((4.8, 4.4), (11.2, 4.4), (4.8, 8.8), (11.2, 8.8)): K.cyl((46.55, y, z), 0.14, 0.14, M.brass, 'X', seg=6, bevel=0)
    riveted(K, (46.35, 18.0, 3.2), (0.2, 1.6, 2.4), rust, M.dark, 'E')
    riveted(K, (16.0, 16.35, 3.0), (3.0, 0.2, 2.4), rust, M.dark, 'S'); riveted(K, (6.0, 16.35, 7.4), (2.4, 0.2, 2.0), teald, M.dark, 'S')
    # roofs: rocks and a tyre holding the sheets, a camouflage net thrown over cabin B, the stove pipe, the radio whip and its guys
    for (x, y) in ((6.0, 5.0), (14.0, 12.0), (22.0, 6.0)): rock(K, (x, y, 10.6), 0.7, K.mat('rb_stone', '#6e6656', 'ground'), rnd)
    torus(K, (19.0, 10.0, 10.95), 1.6, 0.55, K.mat('rb_tyre', '#262420', 'rubber'), seg=32, rseg=10)
    for k in range(5): bx(K, (2.0 + k * 4.8, 2.6, 10.5), (2.2 + k * 4.8, 16.4, 10.7), rustd, bevel=0)
    net = net_mat('rb_net', net_rgba(256, seed=9))
    rows = []
    for i in range(15):
        x = 27.4 + 19.4 * i / 14; row = []
        for j in range(11):
            y = 2.4 + 15.0 * j / 10; z = 11.0 + 0.5 * math.sin(i * 0.9 + j * 1.3) + 0.4
            if x > 45.8: z -= (x - 45.8) * 3.0
            row.append((min(x, 46.9), y, z))
        rows.append(row)
    sheet(K, rows, net, name='net_roof')
    K.cyl((8.0, 8.0, 14.0), 0.5, 7.0, M.dark, 'Z', seg=12); K.cyl((8.0, 8.0, 17.6), 0.9, 0.3, M.dark, 'Z', seg=12, r2=0.4)
    K.cyl((8.0, 8.0, 15.6), 0.52, 2.6, K.mat('rb_sootp', '#1a1816', 'metal'), 'Z', seg=12)
    K.rod((42.0, 6.0, 10.6), (42.0, 6.0, 22.0), 0.12, M.dark); K.box((42.0, 6.0, 22.0), (0.35, 0.35, 0.35), K.mat('rb_glow', '#e6c060', 'lamp'), bevel=0)
    for (dx, dy) in ((3.0, 2.0), (-3.0, 2.0), (0.0, -2.5)): K.rod((42.0, 6.0, 18.0), (42.0 + dx, 6.0 + dy, 10.8), 0.03, rope, seg=4)
    bx(K, (40.6, 4.0, 10.5), (43.4, 5.6, 12.0), K.mat('rb_radio', '#3d4430', 'paint'), bevel=0.05)
    # the canopy: khaki canvas sagging on wooden poles, patched, its hem hanging along the front, guy ropes to pegs
    poles = [(10, 22), (28, 22), (46, 22), (10, 43), (28, 43), (46, 43)]
    for (x, y) in poles: pole(K, x, y, 15.0, wood, rnd=rnd)
    for x in (10, 28, 46): K.rod((x, 21.5, 14.8), (x, 43.5, 14.8), 0.3, wood, seg=8)
    sag_sheet(K, 9.0, 21.0, 47.0, 44.0, 15.1, khaki, [10.0, 28.0, 46.0], name='canopy')
    for (x0_, y0_, w_, h_, m_) in ((15.0, 26.0, 5.0, 4.0, patchc), (33.0, 34.0, 4.0, 5.0, patchc2), (21.0, 38.0, 3.5, 3.0, tarp)):
        rows = []
        for i in range(7):
            x = x0_ + w_ * i / 6; row = []
            for j in range(7):
                y = y0_ + h_ * j / 6; t = (y - 21.0) / 23.0
                dxp = min(abs(x - p) for p in (10.0, 28.0, 46.0))
                z = 15.1 - (1.3 * math.sin(min(1.0, dxp / 9.0) * math.pi / 2) ** 2 + 1.0 * math.sin(t * math.pi) + 0.12 * math.sin(x * 1.7 + y * 0.9)) + 0.09
                row.append((x, y, z))
            rows.append(row)
        sheet(K, rows, m_, name='patch')
    rows = []
    for i in range(41):
        x = 9.0 + 38.0 * i / 40; row = []
        for j in range(5):
            t = j / 4; row.append((x, 44.0 + 0.25 * math.sin(x * 0.8) * t + 0.15 * t, 15.0 - 0.15 - 3.6 * t - 0.5 * math.sin(x * 0.45 + 1.0) * t))
        rows.append(row)
    sheet(K, rows, tarp, name='hem')
    for (x, y) in ((10, 43), (28, 43), (46, 43)): K.rod((x, y, 14.6), (x + rnd.uniform(-0.5, 0.5), 47.2, 1.1), 0.05, rope, seg=4); K.rod((x, 47.2, 0.9), (x, 47.2, 1.8), 0.15, wood, seg=6)
    for (x, y) in ((46, 22), (46, 43)): K.rod((x, y, 14.6), (47.6, y, 1.1), 0.05, rope, seg=4)
    # the camouflage net over the canopy's open east end, hanging down over its edge
    rows = []
    for i in range(13):
        x = 32.0 + 15.6 * i / 12; row = []
        for j in range(15):
            y = 20.4 + 24.2 * j / 14; t = (y - 21.0) / 23.0
            dxp = min(abs(x - p) for p in (28.0, 46.0))
            z = 15.1 - (1.3 * math.sin(min(1.0, dxp / 9.0) * math.pi / 2) ** 2 + 1.0 * math.sin(max(0, min(1, t)) * math.pi)) + 0.35
            if x > 46.6: z -= (x - 46.6) * 7.0
            row.append((min(x, 47.4), y, z))
        rows.append(row)
    sheet(K, rows, net, name='net_canopy')
    # under the canopy: the rifle rack, benches, a table with a field radio, the water drum, ammunition boxes, a lamp
    bx(K, (13.0, 26.0, 1.0), (15.0, 34.0, 1.6), wood, bevel=0.05); bx(K, (13.0, 26.0, 5.4), (15.0, 34.0, 6.0), wood, bevel=0.05)
    for y in (26.2, 33.8): bx(K, (13.6, y - 0.2, 1.0), (14.4, y + 0.2, 6.0), wood, bevel=0.03)
    for y in [27.0 + k * 0.9 for k in range(8)]:
        K.rod((14.5, y, 1.2), (14.0, y + 0.1, 8.0), 0.16, M.dark, seg=6); K.box((14.45, y, 2.2), (0.5, 0.3, 2.0), wood, ry=0.07, bevel=0.03)
    for y in (28.0, 34.0):
        bx(K, (18.0, y, 2.4), (26.0, y + 1.6, 2.9), wood, bevel=0.05)
        for x in (18.6, 25.4): bx(K, (x - 0.25, y + 0.2, 1.0), (x + 0.25, y + 1.4, 2.4), wood, bevel=0.02)
    bx(K, (31.0, 26.0, 3.6), (36.0, 30.0, 4.0), wood, bevel=0.05)
    for (x, y) in ((31.4, 26.4), (35.6, 26.4), (31.4, 29.6), (35.6, 29.6)): K.rod((x, y, 1.0), (x, y, 3.6), 0.15, wood, seg=6)
    bx(K, (32.0, 27.0, 4.0), (34.0, 28.4, 5.4), K.mat('rb_radio', '#3d4430', 'paint'), bevel=0.05); K.rod((33.6, 27.3, 5.4), (33.9, 27.2, 9.0), 0.04, M.dark, seg=4)
    K.cyl((42.0, 27.0, 3.6), 2.2, 5.0, can, 'Z', seg=32)
    for z in (2.2, 4.9): K.cyl((42.0, 27.0, z), 2.28, 0.25, teald, 'Z', seg=32, bevel=0)
    K.cyl((42.0, 27.0, 6.2), 2.0, 0.2, M.dark, 'Z', seg=24, bevel=0); K.cyl((41.0, 28.4, 3.0), 0.2, 0.6, M.brass, 'Y', seg=8)
    for (x, y, z) in ((38.0, 38.0, 1.0), (38.0, 38.0, 2.0), (40.4, 38.6, 1.0)): bx(K, (x, y, z), (x + 2.2, y + 1.2, z + 1.0), can, bevel=0.05)
    K.cyl((28.0, 32.0, 13.6), 0.25, 0.4, M.dark, 'Z', seg=8); K.cyl((28.0, 32.0, 13.1), 0.5, 0.6, K.mat('rb_bulb', '#ffcf80', 'lamp'), 'Z', seg=12)
    # sandbags along the open west side and the front corner, two courses with a third over the gaps; jerry cans; a fire barrel
    sandbag_ring(K, [(3.0, 21.5), (3.0, 44.0), (9.5, 46.8)], 1.0, 3, M.sand, M.sand2, l=1.9, w=1.3, h=0.8, seed=4)
    for (x, m) in ((4.0, can), (5.4, can), (6.8, rust)):
        bx(K, (x - 0.6, 18.2, 1.0), (x + 0.6, 19.8, 4.8), m, bevel=0.06); bx(K, (x - 0.25, 18.8, 4.8), (x + 0.25, 19.2, 5.4), M.dark, bevel=0.02)
    drum(K, (44.0, 46.0, 1.0), rust, M.dark, r=0.9, h=2.8)
    for k in range(5): rock(K, (44.0 + rnd.uniform(-0.4, 0.4), 46.0 + rnd.uniform(-0.4, 0.4), 3.9), 0.25, K.mat('rb_char', '#1f1a16', 'ground'), rnd)
    for (x, y) in ((20.0, 46.0), (22.6, 46.2)): bx(K, (x, y, 1.0), (x + 2.2, y + 1.4, 2.4), wood, bevel=0.06)
    return K.objs


# ---- Rebel Ore Yard (rbOreYardModel): the pad 72 x 48 of packed dirt. The truck lane up the middle (x 26..46, y 26..48; ruts at
# x 31, 41; hazard kerbs) to a grate (x 28..44, y 30..38); the hopper behind it on four legs (x 29..43, y 18..28) up to 16, ore
# heaped in its mouth, the side's colour on its front lip; the conveyor from its foot (30, 20, 6) up to (16, 14, 22) into the
# sorting shed (posts x 2..22, y 3..24 to 22, a rust roof x 1..24, y 1..27 rising to the south, a screen deck, a sorting table,
# ore that fell through at (8, 34), (17, 37), sandbags on x 3); sorted ore heaped on the right behind a scrap wall (y 28,
# x 49..71); the container office (x 52..70, y 34..44, 10 high, the side's colour along its top, a window and a door on the
# south face); jerry cans and a drum at the front right.
def detail_oreyard_rebels(root, objs):
    mirror(root); K = Kit(root, 'rebels'); M = common_mats(K); rnd = random.Random(23)
    dirt = K.mat('ry_dirt', RB['dirt'], 'ground'); lane = K.mat('ry_lane', '#86765a', 'ground'); rut = K.mat('ry_rut', '#4e4334', 'ground')
    rust = K.mat('ry_rust', RB['rust'], 'metal', k_age=1.8); rustd = K.mat('ry_rustd', RB['rustD'], 'metal', k_age=1.8)
    roofm = make_mat(lin('#7a4a2c'), 'ry_roof', 'metal', corrugate='X', k_age=2.0); roofm2 = make_mat(lin('#5e3f2a'), 'ry_roof2', 'metal', corrugate='X', k_age=2.0)
    scrapS = make_mat(lin(RB['rust']), 'ry_contS', 'metal', corrugate='X', k_age=2.0); scrapE = make_mat(lin(RB['rust']), 'ry_contE', 'metal', corrugate='Y', k_age=2.0)
    scrap = K.mat('ry_scrap', RB['scrap'], 'metal', k_age=1.6); steel = K.mat('ry_steel', RB['steel'], 'metal'); dk = K.mat('ry_dk', '#2c2a26', 'metal')
    teal = K.mat('ry_teal', '#4e8580', 'paint', is_team=True); teald = K.mat('ry_teald', '#2f5a56', 'paint', is_team=True)
    wood = K.mat('ry_wood', RB['wood'], 'wood'); can = K.mat('ry_can', RB['can'], 'paint'); glass = K.mat('ry_glass', '#1d1f1e', 'glass')
    ore = ore_mat(K, 'ry_ore', '#b8913c'); ored = K.mat('ry_ored', '#8a6a2a', 'ground'); oredirt = K.mat('ry_oredirt', '#6e5428', 'ground')
    # the ground, the lane with its ruts, the hazard kerbs, the grate
    bx(K, (0, 0, 0), (72, 48, 1.0), dirt, bevel=0.3)
    bx(K, (26, 26, 0.98), (46, 48, 1.05), lane, bevel=0.2)
    for x in (31.0, 41.0): bx(K, (x - 1.2, 38.5, 1.0), (x + 1.2, 48.0, 1.08), rut, bevel=0.15)
    for x0 in (24.0, 46.0):
        bx(K, (x0, 28.0, 1.0), (x0 + 2.0, 48.0, 1.9), M.conc, bevel=0.15)
        K.decal(chevrons(256, k=12), 'ry_kerb', (x0 + 1.0, 38.0, 1.92), (0, 0, 1), 20.0, aspect=2.0 / 20.0)
    bx(K, (28.0, 30.0, 1.0), (44.0, 38.0, 1.5), dk, bevel=0.06)
    for k in range(15): bx(K, (28.4 + k * 1.05, 30.2, 1.5), (28.8 + k * 1.05, 37.8, 1.7), steel, bevel=0)
    for k in range(3): bx(K, (28.2, 31.5 + k * 2.6, 1.5), (43.8, 31.8 + k * 2.6, 1.72), steel, bevel=0)
    for k in range(12): rock(K, (rnd.uniform(29, 43), rnd.uniform(30.5, 37.5), 1.8), rnd.uniform(0.25, 0.45), ore, rnd)
    # the hopper: a funnel of rusted plate on four braced legs, ore heaped in its mouth, the side's colour on its front lip
    for (x, y) in ((29.0, 18.0), (43.0, 18.0), (29.0, 28.0), (43.0, 28.0)):
        bx(K, (x - 1.0, y - 1.0, 1.0), (x + 1.0, y + 1.0, 8.6), steel, bevel=0.08); bx(K, (x - 1.4, y - 1.4, 1.0), (x + 1.4, y + 1.4, 1.4), dk, bevel=0.04)
    for (a, b) in (((29, 18), (43, 18)), ((29, 28), (43, 28)), ((29, 18), (29, 28)), ((43, 18), (43, 28))):
        K.rod((a[0], a[1], 1.8), (b[0], b[1], 7.6), 0.22, steel); K.rod((b[0], b[1], 1.8), (a[0], a[1], 7.6), 0.22, steel)
    khull(K, [(32.0, 20.0, 8.0), (40.0, 20.0, 8.0), (40.0, 27.0, 8.0), (32.0, 27.0, 8.0), (25.4, 15.3, 16.0), (46.6, 15.3, 16.0), (46.6, 31.7, 16.0), (25.4, 31.7, 16.0)], rust, bevel=0.1, name='hopper')
    for (a, b) in (((25.0, 14.9, 16.0), (47.0, 32.1, 17.0)),): bx(K, a, b, rustd, bevel=0.1)
    heap(K, (36.0, 23.5, 16.6), 9.0, 7.0, 2.6, oredirt, seed=5, chunks=ore, nchunk=50)
    bx(K, (25.0, 31.6, 13.0), (47.0, 32.4, 16.2), teal, bevel=0.06)
    for x in range(26, 47, 3): K.cyl((x + 0.5, 32.45, 15.6), 0.14, 0.12, M.dark, 'Y', seg=6, bevel=0)
    for (c, s, m) in (((33.0, 32.5, 10.5), (4.0, 0.2, 3.0), rustd), ((41.0, 32.6, 9.6), (3.0, 0.2, 2.2), scrap)): riveted(K, c, s, m, M.dark, 'S')   # patches on its front
    bx(K, (34.5, 28.6, 5.6), (37.5, 30.0, 8.2), dk, bevel=0.05)                              # the chute
    # the conveyor: a belt frame on lattice legs from the hopper's foot up into the shed, ore on the belt
    a, b = Vector((30.0, 20.0, 6.0)), Vector((16.0, 14.0, 22.0)); d = (b - a); u = d.normalized(); side = Vector((0, 0, 1)).cross(u).normalized()
    for s in (1, -1): K.rod(a + side * 1.6 * s, b + side * 1.6 * s, 0.25, steel)
    for t in [k / 14 for k in range(15)]:
        p = a.lerp(b, t); K.rod(p - side * 1.6, p + side * 1.6, 0.12, steel)
        if 0 < t < 1 and int(t * 14) % 2: K.box(tuple(p + Vector((0, 0, 0.55))), (0.9, 0.9, 0.5), ore, bevel=0.1)
    khull(K, [tuple(a + side * 1.4 * s + Vector((0, 0, z))) for s in (1, -1) for z in (0.15, 0.35)] + [tuple(b + side * 1.4 * s + Vector((0, 0, z))) for s in (1, -1) for z in (0.15, 0.35)], dk, bevel=0, name='belt')
    for t in (0.25, 0.5, 0.75):
        p = a.lerp(b, t)
        for s in (1, -1): K.rod((p.x + side.x * 1.6 * s, p.y + side.y * 1.6 * s, 1.0), tuple(p + side * 1.6 * s), 0.2, steel)
        K.rod((p.x - side.x * 1.6, p.y - side.y * 1.6, 1.0), tuple(p + side * 1.6), 0.1, steel)
    for k in range(6):
        p = a.lerp(b, (k + 0.5) / 6) + side * 1.9 + Vector((0, 0, 1.4)); K.rod(p, p - Vector((0, 0, 1.4)), 0.08, M.yel)
    K.rod(a + side * 1.9 + Vector((0, 0, 1.4)), b + side * 1.9 + Vector((0, 0, 1.4)), 0.08, M.yel)
    K.cyl((30.4, 20.2, 6.2), 1.0, 3.4, dk, 'Y', seg=14); bx(K, (30.8, 22.0, 4.0), (32.8, 24.2, 6.0), K.mat('ry_motor', '#3d5a44', 'paint'), bevel=0.06)
    # the sorting shed: braced timber posts, a corrugated rust roof (patched, two tones) rising to the south, the screen deck,
    # the sorting table, sacks; the ore that fell through
    for (x, y) in ((2, 3), (22, 3), (2, 24), (22, 24), (12, 3), (12, 24)):
        zt = 22.0 + (y - 1) / 9.0
        K.rod((x + 0.75, y + 0.75, 1.0), (x + 0.75, y + 0.75, zt), 0.55, wood, seg=8)
        if y == 24: K.rod((x + 0.75, y + 0.75, 14.0), (x + 0.75 + (4.0 if x < 20 else -4.0), y + 0.75, zt - 0.3), 0.25, wood, seg=6)
    for y in (3.75, 24.75): K.rod((1.5, y, 22.0 + (y - 1) / 9.0 - 0.6), (23.5, y, 22.0 + (y - 1) / 9.0 - 0.6), 0.4, wood, seg=8)
    for k in range(6):
        xa = 0.6 + k * 4.0; m = roofm if k % 3 else roofm2
        sheet(K, [[(x, y, 22.0 + (y - 1) / 9.0 + 0.1 + 0.08 * (k % 2)) for y in (0.6, 27.6)] for x in (xa, xa + 4.3)], m, name='shed_roof')
    for (x, y, w, h) in ((6.0, 18.0, 3.0, 4.0), (17.0, 8.0, 3.5, 3.0)):
        sheet(K, [[(xx, yy, 22.0 + (yy - 1) / 9.0 + 0.3) for yy in (y, y + h)] for xx in (x, x + w)], K.mat('ry_tealsheet', '#4e8580', 'paint', is_team=True) if x < 10 else scrap, name='roof_patch')
    for (x, y) in ((5.0, 6.0), (15.0, 20.0)): rock(K, (x, y, 22.0 + (y - 1) / 9.0 + 0.6), 0.6, K.mat('ry_stone', '#6e6656', 'ground'), rnd)
    bx(K, (5.0, 7.0, 1.0), (19.0, 15.0, 8.0), steel, bevel=0.1); bx(K, (5.2, 7.2, 8.0), (18.8, 14.8, 8.6), dk, bevel=0.04)
    for k in range(13): bx(K, (5.6 + k * 1.04, 7.4, 8.6), (5.9 + k * 1.04, 14.6, 8.8), steel, bevel=0)
    bx(K, (5.0, 17.0, 4.6), (17.0, 21.0, 5.6), wood, bevel=0.06); bx(K, (5.0, 17.0, 5.6), (17.0, 21.0, 6.0), K.mat('ry_tabletop', '#4a3a28', 'wood'), bevel=0.04)
    for (x, y) in ((5.6, 17.6), (16.4, 17.6), (5.6, 20.4), (16.4, 20.4)): K.rod((x, y, 1.0), (x, y, 4.6), 0.25, wood, seg=6)
    for k in range(6): rock(K, (rnd.uniform(6, 16), rnd.uniform(17.5, 20.5), 6.1), rnd.uniform(0.25, 0.4), ore, rnd)
    heap(K, (8.0, 34.0, 1.0), 5.0, 4.0, 3.0, oredirt, seed=8, chunks=ore, nchunk=26)
    heap(K, (17.0, 37.0, 1.0), 4.0, 3.5, 2.5, ored, seed=9, chunks=ore, nchunk=18)
    sandbag_ring(K, [(3.0, 29.0), (3.0, 41.0)], 1.0, 3, M.sand, M.sand2, l=1.9, w=1.3, h=0.8, seed=6)
    for (x, y) in ((20.0, 26.0), (21.6, 26.6), (20.8, 28.0)): sandbag(K, (x, y, 1.4), rnd.uniform(0, 3), M.sand2, l=1.5, w=1.1, h=0.8)
    # sorted ore heaped on the right; the scrap wall in front of it (plates, rust and scrap, on posts, one in the side's colour)
    for (x, y, rx, ry, h, sd) in ((58.0, 10.0, 8.0, 6.0, 6.0, 11), (66.0, 18.0, 5.0, 5.0, 4.0, 12), (55.0, 22.0, 5.0, 4.0, 3.5, 13)):
        heap(K, (x, y, 1.0), rx, ry, h, oredirt, seed=sd, chunks=ore, nchunk=60)
    for k, x in enumerate(range(49, 71, 3)):
        h = 5.4 + (k % 3) * 0.9 + rnd.uniform(-0.3, 0.3)
        m = (teal if k == 4 else rust if k % 2 else scrap)
        K.box((x + 1.4, 28.7, 1.0 + h / 2), (2.8, 0.4, h), m, rz=rnd.uniform(-0.05, 0.05), ry=rnd.uniform(-0.06, 0.06), bevel=0.04)
        K.rod((x, 29.2, 1.0), (x, 29.2, h + 0.8), 0.22, steel)
        for z in (2.0, h - 0.4): K.cyl((x + 1.4, 28.95, z), 0.12, 0.12, M.dark, 'Y', seg=6, bevel=0)
    bx(K, (70.6, 28.4, 1.0), (71.6, 29.4, 6.4), steel, bevel=0.04)
    # the container office: rusted, camouflage brushed over its south face, the side's colour along its top, window and door,
    # a lamp, an aerial, a step; the insignia slot's plate beside the door
    for (x, y) in ((53.0, 35.0), (69.0, 35.0), (53.0, 43.0), (69.0, 43.0), (61.0, 43.0)): bx(K, (x - 1.0, y - 0.8, 0.9), (x + 1.0, y + 0.8, 1.6), K.mat('ry_block', '#5a5448', 'ground'), bevel=0.08)
    container(K, 52, 34, 70, 44, 1.6, 10.0, scrapS, scrapE, roofm2, rustd, seed=5)
    bx(K, (51.6, 33.6, 10.0), (70.4, 36.0, 11.0), teal, bevel=0.05); bx(K, (51.6, 43.5, 10.0), (70.4, 44.6, 10.8), teal, bevel=0.05)
    K.decal(camo_rgba(512, 256, seed=12, wear=0.18), 'ry_camo', (61.0, 44.32, 5.8), (0, 1, 0), 8.0, aspect=2.2)
    K.decal(camo_rgba(512, 256, seed=13, wear=0.2), 'ry_camoE', (70.32, 39.0, 5.8), (1, 0, 0), 8.0, aspect=1.2)
    bx(K, (56.0, 44.1, 4.2), (62.0, 44.4, 8.0), glass, bevel=0)
    for z in (4.0, 8.0): bx(K, (55.8, 44.2, z), (62.2, 44.6, z + 0.25), rustd, bevel=0)
    for x in (58.0, 60.0): bx(K, (x - 0.1, 44.2, 4.2), (x + 0.1, 44.5, 8.0), M.dark, bevel=0)
    K.box((59.0, 45.4, 8.8), (6.4, 0.2, 1.6), rust, rx=-1.0, bevel=0.03)                     # its propped awning plate
    bx(K, (64.0, 44.1, 1.6), (68.0, 44.45, 8.0), K.mat('ry_door', '#3e3a32', 'metal'), bevel=0.04)
    K.cyl((67.4, 44.5, 4.8), 0.14, 0.4, M.brass, 'Y', seg=8, bevel=0)
    bx(K, (63.6, 44.4, 1.0), (68.4, 46.0, 1.7), K.mat('ry_pallet', '#5c4a32', 'wood'), bevel=0.05)
    lampbox(K, (66.0, 44.4, 9.0), (0, 1, 0), M.dark, K.mat('ry_lamp', '#ffcf80', 'lamp'), 0.8)
    bx(K, (70.2, 36.0, 4.0), (70.45, 41.0, 8.4), K.mat('ry_plate', '#4f5233', 'paint'), bevel=0.04)
    K.decal(plate_rgba(512, ground='#4f5233', border='#3f7570', aspect=1.0), 'ry_sign', (70.47, 38.5, 6.2), (1, 0, 0), 4.2, aspect=1.0)
    from insignia import insignia_rgba
    mark = insignia_rgba('rebels', 'sign')
    if mark is not None: K.decal(mark, 'ry_insignia', (70.5, 38.5, 6.2), (1, 0, 0), 3.4, aspect=mark.size[0] / mark.size[1])
    K.rod((55.0, 36.0, 10.8), (55.0, 36.0, 20.0), 0.1, M.dark); K.box((55.0, 36.0, 20.0), (0.3, 0.3, 0.3), K.mat('ry_glow', '#e6c060', 'lamp'), bevel=0)
    torus(K, (62.0, 39.0, 11.4), 1.5, 0.5, K.mat('ry_tyre', '#262420', 'rubber'), seg=28, rseg=10)
    # the front right: jerry cans, the red drum box, sandbags, a wheelbarrow of ore
    for (x, m) in ((50.0, can), (51.4, can), (52.8, rust), (54.2, can)):
        bx(K, (x - 0.6, 45.2, 1.0), (x + 0.6, 46.8, 4.8), m, bevel=0.06); bx(K, (x - 0.25, 45.8, 4.8), (x + 0.25, 46.2, 5.4), M.dark, bevel=0.02)
    bx(K, (70.0, 42.0, 1.0), (72.0, 46.0, 6.0), K.mat('ry_red', '#7d2c22', 'metal'), bevel=0.06)
    for (x, y) in ((68.6, 46.6), (66.6, 46.9)): drum(K, (x, y, 1.0), rust if x > 67 else can, M.dark, r=0.85, h=2.6)
    khull(K, [(47.6, 40.0, 2.4), (51.0, 40.0, 2.4), (47.6, 42.4, 2.4), (51.0, 42.4, 2.4), (48.2, 40.6, 1.2), (50.4, 40.6, 1.2), (48.2, 41.8, 1.2), (50.4, 41.8, 1.2)], steel, name='barrow')
    K.cyl((51.6, 41.2, 1.8), 0.8, 0.4, K.mat('ry_tyre', '#262420', 'rubber'), 'Y', seg=16)
    for y in (40.2, 42.2): K.rod((47.8, y, 2.2), (45.4, y, 2.9), 0.1, wood, seg=6)
    for k in range(5): rock(K, (49.3 + rnd.uniform(-0.8, 0.8), 41.2 + rnd.uniform(-0.6, 0.6), 2.6), 0.35, ore, rnd)
    # improvised power: a generator on skids by the office, timber poles with lamps, the cable slung from it to the shed
    bx(K, (45.0, 33.0, 1.0), (50.0, 36.4, 1.5), wood, bevel=0.05); bx(K, (45.4, 33.4, 1.5), (49.6, 36.0, 4.6), K.mat('ry_gen', '#56603b', 'paint'), bevel=0.1)
    for k in range(5): bx(K, (49.6, 33.7 + k * 0.5, 2.0), (49.8, 33.9 + k * 0.5, 4.2), M.dark, bevel=0)
    K.cyl((46.4, 34.7, 5.6), 0.3, 2.2, M.dark, 'Z', seg=10); K.cyl((46.4, 34.7, 6.8), 0.45, 0.3, M.dark, 'Z', seg=10)
    lamp_ = K.mat('ry_lamp2', '#ffcf80', 'lamp')
    for (x, y) in ((48.0, 30.6), (24.0, 26.4)):
        K.rod((x, y, 1.0), (x, y, 15.0), 0.35, wood, seg=8); K.rod((x - 1.2, y, 14.2), (x + 1.2, y, 14.2), 0.15, wood, seg=6)
        K.rod((x, y, 13.4), (x + (1.6 if x > 30 else -1.6) * 0, y + 1.6, 13.8), 0.08, M.dark); K.cyl((x, y + 1.8, 13.5), 0.6, 0.4, M.dark, 'Z', seg=12, r2=0.25)
        K.cyl((x, y + 1.8, 13.28), 0.45, 0.05, lamp_, 'Z', seg=12, bevel=0)
    cable(K, [(46.4, 34.7, 5.0), (48.0, 30.6, 14.0), (24.0, 26.4, 14.0), (13.0, 24.6, 20.0)], 0.07, M.rub, sag=1.6, n=12)
    # a ladder up the hopper's side, sacks of sorted ore by the lane, a pick and shovel against the wall
    ladder(K, (46.4, 24.0, 1.0), (46.4, 24.0, 16.6), wood, w=1.0, normal=(1, 0, 0))
    for i in range(3):
        for j in range(2 - (i // 2)): sandbag(K, (21.0 + i * 1.6, 41.0, 1.4 + j * 0.8), 0.0, K.mat('ry_sack', '#8a7a58', 'cloth'), l=1.5, w=1.1, h=0.8)
    K.rod((48.6, 28.2, 1.0), (49.4, 28.4, 5.0), 0.1, wood, seg=6); K.box((49.45, 28.4, 5.0), (0.2, 1.4, 0.5), M.dark, bevel=0.02)
    for k in range(6): rock(K, (rnd.uniform(26, 46), rnd.uniform(39, 47.5), 1.08), rnd.uniform(0.2, 0.35), ore, rnd)
    for (x, y, rx, ry) in ((38.0, 43.0, 2.2, 1.2), (56.0, 30.5, 1.8, 1.0)): K.cyl((0, 0, 0), 1.0, 0.04, K.mat('ry_oil', '#1a1714', 'glass'), 'Z', seg=24, bevel=0, F=Matrix.Translation((x, y, 1.02)) @ Matrix.Diagonal((rx, ry, 1.0, 1.0)))
    return K.objs


DETAIL.update({'barracks_rebels': detail_barracks_rebels, 'oreyard_rebels': detail_oreyard_rebels})
