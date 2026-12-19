"""Portrait studio, Phase 2.6 (agent C): the Rebels' Priority 2 structures, new portrait models on the game's own designs.

Offline only, for HUD portraits: nothing here changes a battlefield asset. Each structure keeps the game's layout, on the
game's voxel grid (one unit a voxel, 24 to a cell; x east, y south, z up), read-only from:
  - Operations Compound: src/models.js opsPlaceholderModel (the walled yard, the command block with the side's colour on its
    roof, the mast with its cross-arm, the two sandbag emplacements in front, the gate in the south wall);
  - Service Depot: src/models.js rbDepotModel (the drive-through lane, the rust-orange gantry with its hoist, the scrap racks,
    the open workshop container, gas bottles, the welding cart, the parts crate);
  - Trade Depot: src/models.js tradeDepotModel (two containers with their ends cut open, the crosswise counter container, the
    patched awning on scaffold poles, goods, spare wheels, the sign board, the hand cart);
  - Tunnel Network: tools/blender/rebels/routepost_base.blend and routepost_canopy0.blend (routepost.py), appended read-only,
    and HEADS.route (tunnelGunModel) on its roof.
Then the weathered finish of buildings.make_mat and the Rebel look of the approved Barracks and Ore Yard (bldg25b): corrugated
sheet, timber, tarps, scrap, teal accents, sandbags.

Orientation: each root is mirrored in y (bldg24.mirror), so the studio's camera sees the faces the battlefield shows (the
south face on the left, the east face on the right). No logo is drawn: the Rebels' marks go only into insignia slots
(models/insignia.py), bare until the owner supplies a design. No text: sign boards carry plain painted bands.
"""
import math, os, random
import bpy, bmesh
from mathutils import Vector, Matrix
from PIL import Image
from buildings import Kit, make_mat, lin, plate_rgba
from bldg24 import (mirror, load, ladder, lampbox, drum, sandbag, sandbag_ring, bolt_row, cable, stripes, net_rgba, net_mat, sheet,
                    torus, heap, rock, common_mats, handwheel, REPO)
from bldg25b import bx, khull, precast, container, riveted, pole, sag_sheet, camo_rgba, chevrons, RB


def mdecal(K, img, name, at, normal, size, **kw):
    """A decal on a mirrored structure: the picture flipped first, so the mirror shows it the right way round."""
    return K.decal(img.transpose(Image.FLIP_LEFT_RIGHT), name, at, normal, size, **kw)


def insignia_plate(K, at, normal, size, aspect=1.25, name='slot'):
    """The painted sign plate (olive, a teal border) and the insignia slot on it: bare unless a picture is in insignia/."""
    n = Vector(normal)
    mdecal(K, plate_rgba(512, ground='#4f5233', border='#3f7570', aspect=aspect), name + '_plate', tuple(Vector(at) + n * 0.02), normal, size, aspect=aspect)
    from insignia import insignia_rgba
    mark = insignia_rgba('rebels', 'sign')
    if mark is not None: mdecal(K, mark, name + '_ins', tuple(Vector(at) + n * 0.05), normal, size * 0.8, aspect=mark.size[0] / mark.size[1])


def rb_mats(K, p):
    """The Rebel palette (as the approved Barracks and Ore Yard), keyed by a prefix."""
    M = common_mats(K)
    M.dirt = K.mat(p + 'dirt', RB['dirt'], 'ground'); M.dirt2 = K.mat(p + 'dirt2', '#857356', 'ground'); M.rut = K.mat(p + 'rut', '#5c4f3c', 'ground')
    M.rust = K.mat(p + 'rust', RB['rust'], 'metal', k_age=1.8); M.rustd = K.mat(p + 'rustd', RB['rustD'], 'metal', k_age=1.8)
    M.scrap = K.mat(p + 'scrap', RB['scrap'], 'metal', k_age=1.6); M.stl = K.mat(p + 'stl', RB['steel'], 'metal'); M.dk = K.mat(p + 'dk', '#2c2a26', 'metal')
    M.teal = K.mat(p + 'teal', '#4e8580', 'paint', is_team=True); M.teald = K.mat(p + 'teald', '#2f5a56', 'paint', is_team=True)
    M.wd = K.mat(p + 'wood', RB['wood'], 'wood'); M.wd2 = K.mat(p + 'wood2', '#7d6446', 'wood'); M.can = K.mat(p + 'can', RB['can'], 'paint')
    M.gl = K.mat(p + 'glass', '#1d1f1e', 'glass'); M.khaki = K.mat(p + 'khaki', '#8f7a52', 'cloth'); M.tarp = K.mat(p + 'tarp', RB['tarp'], 'cloth')
    M.rope = K.mat(p + 'rope', '#b49c6a', 'cloth'); M.block = K.mat(p + 'block', '#5a5448', 'ground'); M.stone = K.mat(p + 'stone', '#6e6656', 'ground')
    M.tyre = K.mat(p + 'tyre', '#262420', 'rubber'); M.bulb = K.mat(p + 'bulb', '#ffcf80', 'lamp'); M.warm = K.mat(p + 'warm', '#6a4a22', 'lamp')
    M.oil = K.mat(p + 'oil', '#5a544a', 'ground'); M.radio = K.mat(p + 'radio', '#3d4430', 'paint')
    return M


def hazard_band(w=1184, h=96, a='#d8b12a', b='#151515', step=48):
    """Diagonal hazard stripes on a long band (a decal picture), worn a little."""
    from PIL import ImageDraw
    im = Image.new('RGBA', (w, h), a); d = ImageDraw.Draw(im)
    for x in range(-h, w + h, step * 2): d.polygon([(x, 0), (x + step, 0), (x + step - h, h), (x - h, h)], fill=b)
    return im


def hang_lamp(K, M, c, drop=1.2, r=0.55):
    """A shaded bulb hanging on its flex (c: the point it hangs from)."""
    x, y, z = c
    K.rod((x, y, z), (x, y, z - drop), 0.04, M.dark, seg=4)
    K.cyl((x, y, z - drop - 0.2), r, 0.45, M.dark, 'Z', seg=14, r2=0.18)
    K.cyl((x, y, z - drop - 0.45), r * 0.55, 0.3, M.bulb, 'Z', seg=10, bevel=0)


def stones(K, M, rnd, n, x0, y0, x1, y1, z=1.05, r=(0.2, 0.45)):
    for _ in range(n): rock(K, (rnd.uniform(x0, x1), rnd.uniform(y0, y1), z), rnd.uniform(*r), M.stone, rnd)


def jerrycans(K, M, pts, z=1.0, alt=None):
    for i, (x, y) in enumerate(pts):
        m = (alt or M.can) if i % 3 == 2 else M.can
        bx(K, (x - 0.6, y - 0.8, z), (x + 0.6, y + 0.8, z + 3.8), m, bevel=0.06); bx(K, (x - 0.25, y - 0.2, z + 3.8), (x + 0.25, y + 0.2, z + 4.4), M.dark, bevel=0.02)
        bx(K, (x - 0.62, y - 0.3, z + 1.2), (x + 0.62, y + 0.3, z + 2.8), M.dk, bevel=0.02)


def crate(K, M, c, size, m=None, rz=0.0, strap=True):
    """A plank crate: the box, battens round its faces, a dark band (no stencilled text)."""
    x, y, z = c; lx, ly, lz = size; m = m or M.wd
    K.box((x, y, z + lz / 2), size, m, rz=rz, bevel=0.06)
    for dz in (0.25, lz - 0.25): K.box((x, y, z + dz), (lx + 0.12, ly + 0.12, 0.3), M.wd2, rz=rz, bevel=0.02)
    if strap: K.box((x, y, z + lz / 2), (0.3, ly + 0.14, lz + 0.1), M.dk, rz=rz, bevel=0.0)


def sack(K, M, c, rz=0.0, m=None, l=1.6, w=1.1, h=1.0):
    sandbag(K, c, rz, m or K.mat('sack_jute', '#9a8660', 'cloth'), l=l, w=w, h=h)


def lattice_leg(K, x, y, z0, z1, m, w=1.4, step=2.2):
    """A square lattice post of four angle irons with zigzag bracing on its faces."""
    h = w / 2
    for dx in (-h, h):
        for dy in (-h, h): K.box((x + dx, y + dy, (z0 + z1) / 2), (0.32, 0.32, z1 - z0), m, bevel=0.03)
    n = int((z1 - z0) / step)
    for k in range(n):
        za, zb = z0 + k * step, z0 + (k + 1) * step
        for (a, b) in (((-h, -h), (h, -h)), ((h, -h), (h, h)), ((h, h), (-h, h)), ((-h, h), (-h, -h))):
            p0 = (x + a[0], y + a[1], za); p1 = (x + b[0], y + b[1], zb)
            if k % 2: p0, p1 = (x + b[0], y + b[1], za), (x + a[0], y + a[1], zb)
            K.rod(p0, p1, 0.1, m, seg=5)
        for (a, b) in (((-h, -h), (h, -h)), ((h, -h), (h, h)), ((h, h), (-h, h)), ((-h, h), (-h, -h))):
            K.rod((x + a[0], y + a[1], zb), (x + b[0], y + b[1], zb), 0.09, m, seg=5)


# ======================================================================================================================
# Operations Compound (opsPlaceholderModel): the pad 48 x 48. A perimeter wall (z 1..5) round the yard: north y 2..4, west x 2..4,
# east x 44..46, south x 2..18 and 30..46 (the gate x 18..30). The command block x 10..38, y 8..30, 9 high, its roof in the
# side's colour (z 10..11); the mast at (31, 13) to z 21 with its cross-arm x 26..36 at z 20; sandbag emplacements at x 8..16
# and 32..40, y 34..40. Detail: a blockhouse of olive-painted block with sandbagged, shuttered windows and a steel door under a
# lamp; a corrugated roof in the side's colour with mismatched sheets, a parapet of sandbags and a camouflage net; the guyed
# radio mast with its dipole and lead-in; whips; a generator and fuel by the east wall; a raised barrier at the gate.
# ======================================================================================================================
def detail_ops(root, objs):
    mirror(root); K = Kit(root, 'rebels'); M = rb_mats(K, 'op_'); rnd = random.Random(31)
    slab = K.mat('op_slab', '#6f6a5f', 'ground'); slab2 = K.mat('op_slab2', '#65604f', 'ground')
    blk = [K.mat('op_b1', '#8d877a', 'wall', k_age=1.9), K.mat('op_b2', '#7f796c', 'wall', k_age=2.1), K.mat('op_b3', '#958f80', 'wall', k_age=1.8)]
    core = K.mat('op_core', '#5e5a50', 'wall')
    olv = [K.mat('op_o1', '#7b7954', 'wall', k_age=1.8), K.mat('op_o2', '#727050', 'wall', k_age=2.0), K.mat('op_o3', '#84815a', 'wall', k_age=1.7)]
    olvc = K.mat('op_oc', '#5c5a40', 'wall')
    roofT = make_mat(lin('#4e8580'), 'op_roofT', 'paint', is_team=True, corrugate='X', k_age=2.2)
    roofR = make_mat(lin(RB['rust']), 'op_roofR', 'metal', corrugate='X', k_age=2.0); roofS = make_mat(lin(RB['scrap']), 'op_roofS', 'metal', corrugate='X', k_age=1.8)
    sheetS = make_mat(lin('#6b6a58'), 'op_sheetS', 'metal', corrugate='X', k_age=2.0)
    # the ground: packed dirt outside the wall, a cracked slab inside, the track in through the gate, stones
    bx(K, (0, 0, 0), (48, 48, 1.0), M.dirt, bevel=0.3)
    bx(K, (4, 4, 0.98), (44, 44, 1.05), slab, bevel=0.1)
    for k in range(1, 5): bx(K, (4.1, k * 8 + 4 - 0.08, 1.04), (43.9, k * 8 + 4 + 0.08, 1.07), M.dk, bevel=0)
    bx(K, (17.0, 30.0, 1.0), (31.0, 48.0, 1.09), M.dirt2, bevel=0.15)
    for x in (20.6, 27.4): bx(K, (x - 0.9, 34.0, 1.06), (x + 0.9, 48.0, 1.12), M.rut, bevel=0.1)
    stones(K, M, rnd, 14, 1, 1, 47, 47, r=(0.15, 0.35))
    # the perimeter wall: courses of concrete block on the two faces the battlefield shows, broken here and there; sandbags along
    # its top; a corrugated sheet patch over a gap; rubble at its foot
    WZ = 5.0
    for (x0, y0, x1, y1, sd) in ((2, 2, 46, 4, 1), (2, 2, 4, 46, 2), (44, 2, 46, 46, 3), (2, 44, 18, 46, 4), (30, 44, 46, 46, 5)):
        precast(K, x0, y0, x1, y1, 1.0, WZ, core, blk, px=2.6, pz=1.33, t=0.3, gap=0.16, seed=sd)
        bx(K, (x0 - 0.1, y0 - 0.1, WZ), (x1 + 0.1, y1 + 0.1, WZ + 0.35), blk[1], bevel=0.08)
    sk = lambda x, y, layer: rnd.random() < 0.12
    sandbag_ring(K, [(2.6, 3.0), (45.4, 3.0)], WZ + 0.35, 1, M.sand, M.sand2, l=1.9, w=1.3, h=0.8, seed=2)
    sandbag_ring(K, [(45.0, 3.4), (45.0, 45.0)], WZ + 0.35, 2, M.sand, M.sand2, l=1.9, w=1.3, h=0.8, seed=3, skip=sk)
    sandbag_ring(K, [(2.6, 45.0), (17.6, 45.0)], WZ + 0.35, 2, M.sand, M.sand2, l=1.9, w=1.3, h=0.8, seed=4, skip=sk)
    sandbag_ring(K, [(30.4, 45.0), (45.0, 45.0)], WZ + 0.35, 2, M.sand, M.sand2, l=1.9, w=1.3, h=0.8, seed=5, skip=sk)
    K.box((38.0, 46.42, 3.2), (5.0, 0.12, 4.2), sheetS, rx=0.03, bevel=0.02)                                   # a sheet patch
    bolt_row(K, (35.8, 46.5, 5.0), (40.2, 46.5, 5.0), 4, M.dk, r=0.1)
    K.box((46.42, 14.0, 3.0), (0.12, 4.0, 3.8), roofR, ry=0.02, bevel=0.02)
    for (x, y) in ((8.0, 47.0), (14.5, 46.9), (35.0, 47.1), (47.1, 30.0), (47.0, 9.0), (42.0, 47.0)):
        for k in range(3): rock(K, (x + rnd.uniform(-0.8, 0.8), y + rnd.uniform(-0.4, 0.4), 1.1), rnd.uniform(0.25, 0.5), blk[k % 3], rnd)
    # the gate: concrete-filled drum posts, a lift barrier raised (banded pale and the side's colour), its counterweight
    for x in (17.2, 30.8):
        drum(K, (x, 45.0, 1.0), M.rustd, M.dk, r=1.0, h=4.6)
        K.cyl((x, 45.0, 5.75), 0.9, 0.12, slab, 'Z', seg=18, bevel=0)
    pale = K.mat('op_pale', '#c8c0a8', 'paint'); bz = Vector((30.8, 45.0, 6.2)); dirn = Vector((-math.cos(1.15), 0, math.sin(1.15)))
    K.cyl(tuple(bz), 0.45, 1.2, M.dark, 'Y', seg=12)
    for k in range(6):
        a = bz + dirn * (k * 1.9 + 0.3); b = bz + dirn * ((k + 1) * 1.9 + 0.3); K.rod(a, b, 0.22, M.teal if k % 2 else pale, seg=10)
    K.box(tuple(bz - dirn * 1.6), (1.4, 1.0, 1.4), M.dk, ry=-1.15, bevel=0.05)
    lampbox(K, (30.8, 45.0, 8.0), (0, 1, 0), M.dark, M.lamp, 0.7)
    # the emplacements in front: horseshoes of sandbags (three courses, open to the north), crates inside, a firing slit
    for (x0, x1) in ((8.0, 16.0), (32.0, 40.0)):
        sandbag_ring(K, [(x0, 34.4), (x0, 39.6), (x1, 39.6), (x1, 34.4)], 1.05, 3, M.sand, M.sand2, l=1.9, w=1.3, h=0.8, seed=int(x0))
        crate(K, M, ((x0 + x1) / 2 - 1.2, 36.2, 1.05), (2.2, 1.4, 1.2), m=M.can)
    K.rod((36.0, 37.6, 2.8), (36.6, 41.4, 3.4), 0.14, M.dark, seg=6)                                             # an MG's barrel over the bags
    bx(K, (35.4, 36.8, 2.4), (36.6, 38.2, 3.2), M.dark, bevel=0.04)
    for (dx, dy) in ((-0.5, -0.6), (0.5, -0.6)): K.rod((36.0, 37.4, 2.5), (36.0 + dx, 37.4 + dy, 1.1), 0.06, M.dark, seg=4)
    # the command block: precast olive-painted panels, windows and the door cut in on the south and east faces
    holes = [('S', 22, 26, 0, 8), ('S', 12.6, 17.4, 4.6, 8.2), ('S', 30.6, 35.4, 4.6, 8.2), ('E', 11.6, 16.4, 4.6, 8.2), ('E', 21.6, 26.4, 4.6, 8.2)]
    precast(K, 10, 8, 38, 30, 1.0, 10.0, olvc, olv, px=4.0, pz=3.0, t=0.35, gap=0.18, holes=holes, seed=12)
    bx(K, (9.6, 7.6, 1.0), (38.8, 30.8, 1.8), K.mat('op_foot', '#5f5a4c', 'wall'), bevel=0.1)                    # a plinth course
    bx(K, (9.8, 7.8, 9.6), (38.6, 30.6, 10.3), olv[1], bevel=0.08)                                               # the roof's edge beam
    # the door: steel, a heavy frame, a step, a lamp over it, sandbag wing walls
    bx(K, (22.0, 29.9, 1.6), (26.0, 30.2, 8.0), M.dk, bevel=0.03)
    bx(K, (22.2, 30.15, 1.8), (25.8, 30.45, 7.7), K.mat('op_door', '#4a4c3a', 'metal'), bevel=0.04)
    for z in (3.2, 6.4): bx(K, (22.3, 30.4, z - 0.15), (25.7, 30.6, z + 0.15), M.dk, bevel=0.02)
    for x in (21.6, 26.4): bx(K, (x - 0.35, 29.9, 1.0), (x + 0.35, 30.9, 8.4), M.stl, bevel=0.04)
    bx(K, (21.2, 29.9, 8.0), (26.8, 31.0, 8.6), M.stl, bevel=0.04)
    K.cyl((25.2, 30.7, 4.6), 0.14, 0.5, M.brass, 'Y', seg=8, bevel=0)
    bx(K, (21.0, 30.6, 1.0), (27.0, 32.2, 1.55), slab2, bevel=0.06)
    lampbox(K, (24.0, 30.6, 9.0), (0, 1, 0), M.dark, M.lamp, 0.7)
    for x in (19.2, 28.8): sandbag_ring(K, [(x, 31.0), (x, 33.6)], 1.05, 3, M.sand, M.sand2, l=1.7, w=1.2, h=0.75, seed=int(x * 3))
    # windows: dark glass with a dim lamp inside, a frame, sandbags on the sill, a propped steel shutter
    for (face, u) in (('S', 15.0), ('S', 33.0), ('E', 14.0), ('E', 24.0)):
        if face == 'S':
            bx(K, (u - 2.4, 29.7, 4.6), (u + 2.4, 30.05, 8.2), M.gl, bevel=0); bx(K, (u - 2.2, 29.5, 4.8), (u + 2.2, 29.6, 8.0), M.warm, bevel=0)
            for s in (-1, 1): bx(K, (u + s * 2.4 - 0.2, 29.9, 4.4), (u + s * 2.4 + 0.2, 30.5, 8.4), M.stl, bevel=0.02)
            bx(K, (u - 2.6, 29.9, 8.2), (u + 2.6, 30.5, 8.5), M.stl, bevel=0.02)
            for k in range(3): sandbag(K, (u - 1.6 + k * 1.6, 30.8, 4.95), 0.0, M.sand if k % 2 else M.sand2, l=1.6, w=1.1, h=0.75)
            sandbag(K, (u - 0.8, 30.8, 5.65), 0.05, M.sand2, l=1.6, w=1.1, h=0.7)
            K.box((u, 31.2, 9.1), (5.0, 0.18, 2.0), M.rust, rx=-0.85, bevel=0.03); K.rod((u - 2.0, 30.4, 8.3), (u - 2.0, 31.6, 9.6), 0.05, M.dark)
        else:
            bx(K, (37.95, u - 2.4, 4.6), (38.3, u + 2.4, 8.2), M.gl, bevel=0); bx(K, (37.85, u - 2.2, 4.8), (37.9, u + 2.2, 8.0), M.warm, bevel=0)
            for s in (-1, 1): bx(K, (37.9, u + s * 2.4 - 0.2, 4.4), (38.5, u + s * 2.4 + 0.2, 8.4), M.stl, bevel=0.02)
            bx(K, (37.9, u - 2.6, 8.2), (38.5, u + 2.6, 8.5), M.stl, bevel=0.02)
            for k in range(3): sandbag(K, (38.8, u - 1.6 + k * 1.6, 4.95), math.pi / 2, M.sand if k % 2 else M.sand2, l=1.6, w=1.1, h=0.75)
            for k in range(4): bx(K, (38.3, u - 2.3, 5.6 + k * 0.7), (38.55, u + 2.3, 5.75 + k * 0.7), M.dark, bevel=0)   # bars
    # the insignia slot's plate on the east face, between the windows
    bx(K, (38.3, 17.0, 3.6), (38.55, 21.0, 7.8), K.mat('op_plate', '#4f5233', 'paint'), bevel=0.04)
    insignia_plate(K, (38.57, 19.0, 5.7), (1, 0, 0), 3.6, aspect=0.95, name='op_sign')
    for (y, z) in ((17.4, 4.0), (20.6, 4.0), (17.4, 7.4), (20.6, 7.4)): K.cyl((38.6, y, z), 0.12, 0.12, M.brass, 'X', seg=6, bevel=0)
    # the roof: corrugated sheets laid across, in the side's colour with odd ones (rust, scrap), battens and stones holding them;
    # a low sandbag parapet on the two seen edges; a camouflage net over the west half; a roof hatch
    for k in range(8):
        xa = 9.6 + k * 3.65; m = roofT if k not in (2, 6) else (roofR if k == 2 else roofS)
        K.box((xa + 1.85, 19.2, 10.45 + 0.05 * (k % 2)), (3.9, 23.6, 0.22), m, ry=0.01 * (k % 3 - 1), bevel=0.02)
    for y in (9.0, 19.2, 29.4): bx(K, (9.5, y - 0.3, 10.65), (38.9, y + 0.3, 11.0), M.rustd, bevel=0.02)
    for (x, y) in ((12.0, 12.0), (27.0, 24.0), (35.0, 10.5)): rock(K, (x, y, 11.1), 0.6, M.stone, rnd)
    torus(K, (17.0, 25.0, 11.0), 1.4, 0.5, M.tyre, seg=28, rseg=10)
    sandbag_ring(K, [(11.0, 30.0), (37.8, 30.0), (37.8, 9.0)], 10.6, 1, M.sand, M.sand2, l=1.9, w=1.2, h=0.75, seed=9)
    bx(K, (20.0, 12.0, 10.6), (23.0, 15.0, 11.4), M.dk, bevel=0.06); bx(K, (19.8, 11.8, 11.4), (23.2, 15.2, 11.7), M.stl, bevel=0.04)
    net = net_mat('op_net', net_rgba(256, seed=13)); rows = []
    for i in range(13):
        x = 8.6 + 12.0 * i / 12; row = []
        for j in range(16):
            y = 7.4 + 24.0 * j / 15; z = 11.5 + 0.45 * math.sin(i * 1.1 + j * 0.8)
            if y > 30.2: z -= (y - 30.2) * 3.5
            row.append((x, min(y, 31.0), z))
        rows.append(row)
    sheet(K, rows, net, name='net_roof')
    # the mast (the game's 2 x 2 post at (31, 13) to 21, its cross-arm x 26..36 at 20): a guyed pipe mast on a base plate, the
    # cross-arm with insulators and a wire dipole, the lead-in down to a box on the roof, a red lamp on top; two whips
    MX, MY = 31.0, 13.0
    bx(K, (MX - 1.2, MY - 1.2, 10.8), (MX + 1.2, MY + 1.2, 11.2), M.dk, bevel=0.04)
    K.cyl((MX, MY, 16.0), 0.38, 10.0, M.stl, 'Z', seg=14); K.cyl((MX, MY, 20.0), 0.3, 2.4, M.stl, 'Z', seg=12)
    for z in (13.0, 17.0): K.cyl((MX, MY, z), 0.5, 0.3, M.dk, 'Z', seg=12, bevel=0)
    K.rod((26.0, MY, 20.2), (36.0, MY, 20.2), 0.16, M.dark, seg=8)
    for x in (26.3, 35.7):
        for k in range(3): K.cyl((x, MY, 19.8 - k * 0.32), 0.24, 0.22, M.ins, 'Z', seg=10, bevel=0)
    for x in (26.3, 35.7): K.rod((x, MY, 18.9), (MX + (x - MX) * 0.15, MY + 0.3, 11.2), 0.035, M.dark, seg=4)
    bx(K, (MX + 1.6, MY + 1.0, 11.0), (MX + 3.6, MY + 2.8, 12.6), M.radio, bevel=0.05)
    K.cyl((MX, MY, 21.5), 0.22, 0.5, M.avn, 'Z', seg=10, bevel=0)
    for (gx, gy) in ((11.0, 9.0), (37.5, 9.0), (37.5, 29.0)): K.rod((MX, MY, 18.8), (gx, gy, 11.0), 0.035, M.rope, seg=4)
    for (wx, wy, h) in ((12.0, 28.0, 7.0), (36.5, 27.5, 5.0)):
        K.cyl((wx, wy, 11.3), 0.35, 0.6, M.dk, 'Z', seg=8); K.rod((wx, wy, 11.5), (wx + 0.1, wy, 11.5 + h), 0.07, M.dark, seg=4)
    cable(K, [(MX + 2.6, MY + 2.8, 11.6), (38.4, 16.0, 10.4), (38.6, 16.4, 3.0)], 0.06, M.rub, sag=0.4, n=8)
    # the east yard: a generator on skids, fuel drums, jerry cans, a cable to the block, a work lamp; a table with a map case
    bx(K, (39.4, 12.4, 1.05), (43.2, 18.0, 1.5), M.wd, bevel=0.05); bx(K, (39.8, 12.8, 1.5), (42.8, 17.6, 4.2), K.mat('op_gen', '#56603b', 'paint'), bevel=0.1)
    for k in range(5): bx(K, (42.8, 13.3 + k * 0.8, 2.0), (43.0, 13.6 + k * 0.8, 3.8), M.dark, bevel=0)
    K.cyl((40.6, 13.6, 5.1), 0.25, 1.8, M.dark, 'Z', seg=10); K.cyl((40.6, 13.6, 6.0), 0.4, 0.25, M.dark, 'Z', seg=10)
    cable(K, [(39.8, 16.0, 3.0), (38.6, 17.0, 3.0)], 0.07, M.rub, sag=0.3, n=4)
    for (x, y, m) in ((41.6, 21.2, M.rust), (41.4, 23.4, M.can), (42.0, 25.6, M.rustd)): drum(K, (x, y, 1.05), m, M.dk, r=0.95, h=2.8)
    jerrycans(K, M, [(40.0, 27.6), (41.4, 27.8), (42.8, 27.6)], alt=M.rust)
    for (x, y) in ((6.0, 41.0), (7.4, 41.2)): crate(K, M, (x, y, 1.05), (1.2, 1.6, 1.2))
    bx(K, (5.0, 32.0, 3.4), (9.0, 34.6, 3.7), M.wd, bevel=0.04)
    for (x, y) in ((5.3, 32.3), (8.7, 32.3), (5.3, 34.3), (8.7, 34.3)): K.rod((x, y, 1.05), (x, y, 3.4), 0.1, M.wd, seg=6)
    bx(K, (5.6, 32.6, 3.7), (7.6, 34.0, 3.78), K.mat('op_map', '#a89a74', 'cloth'), bevel=0)
    bx(K, (7.8, 32.8, 3.7), (8.6, 33.6, 4.4), M.radio, bevel=0.03)
    for (x, y) in ((42.0, 41.0), (6.0, 6.0)):
        K.rod((x, y, 1.0), (x, y, 9.0), 0.22, M.wd, seg=8); K.rod((x, y, 8.6), (x - 0.4, y - 1.2, 9.2), 0.08, M.dark)
        K.cyl((x - 0.4, y - 1.4, 9.0), 0.55, 0.4, M.dark, 'Z', seg=12, r2=0.22); K.cyl((x - 0.4, y - 1.4, 8.78), 0.4, 0.05, M.bulb, 'Z', seg=12, bevel=0)
    return K.objs


# ======================================================================================================================
# Service Depot (rbDepotModel): the pad 72 x 48. The lane x 25..47 (painted edges at x 25 and 46) right through; the gantry: lattice
# legs at x 22 and 48, y 10 and 34 (to 26), rails along y at z 26 and 14 on each side, the box beam x 22..51, y 21..25, z 26..29
# (hazard stripes on its south face, the side's colour on its top), the trolley x 33..39, the cable and hook block (35..37, z 10..12);
# the scrap racks x 2..19 (y 4..14, 20..30; posts at x 2, 10, 18; shelves z 5, 10); stacked wheels (6, 38), (6, 42); an engine
# block x 12..20, y 36..44; the workshop container x 52..70, y 4..20, 12 high, open to the south; gas bottles (55, 26), (58, 26);
# the welding cart x 60..66, y 24..28; the parts crate x 54..70, y 34..44, 7 high; sandbags along y 46; jerry cans (64, 30).
# ======================================================================================================================
def detail_depot(root, objs):
    mirror(root); K = Kit(root, 'rebels'); M = rb_mats(K, 'dp_'); rnd = random.Random(41)
    crane = K.mat('dp_crane', '#b0602a', 'paint', k_age=1.8); craned = K.mat('dp_craned', '#7a4220', 'paint', k_age=1.8)
    conc = K.mat('dp_conc', '#8a8578', 'ground'); conc2 = K.mat('dp_conc2', '#7d786c', 'ground'); yel = K.mat('dp_yel', '#c8b44a', 'paint')
    contS = make_mat(lin(RB['rust']), 'dp_contS', 'metal', corrugate='X', k_age=2.0); contE = make_mat(lin(RB['rust']), 'dp_contE', 'metal', corrugate='Y', k_age=2.0)
    scrS = make_mat(lin(RB['scrap']), 'dp_scrS', 'metal', corrugate='X', k_age=1.8); scrE = make_mat(lin(RB['scrap']), 'dp_scrE', 'metal', corrugate='Y', k_age=1.8)
    roofm = make_mat(lin('#5e3f2a'), 'dp_roof', 'metal', corrugate='X', k_age=2.0)
    inside = K.mat('dp_inside', '#2a241e', 'metal')
    # the ground and the lane: oil-stained concrete slabs with joints, the painted edges, a drain, ruts in the dirt
    bx(K, (0, 0, 0), (72, 48, 1.0), M.dirt, bevel=0.3)
    for k in range(4):
        bx(K, (25.0, k * 12.0 + 0.05, 0.98), (47.0, (k + 1) * 12.0 - 0.05, 1.12), conc if k % 2 else conc2, bevel=0.1)
    for x in (25.4, 46.6): bx(K, (x - 0.4, 0.2, 1.12), (x + 0.4, 47.8, 1.15), yel, bevel=0)
    for (x, y, rx, ry) in ((36.0, 23.0, 3.2, 2.2), (31.0, 30.0, 1.6, 1.0), (40.0, 14.0, 2.0, 1.2), (34.0, 41.0, 1.4, 0.8)):
        for k in range(3):
            ox, oy, sk = rnd.uniform(-rx, rx) * 0.4, rnd.uniform(-ry, ry) * 0.4, rnd.uniform(0.5, 0.9)
            K.cyl((0, 0, 0), 1.0, 0.02, M.oil, 'Z', seg=20, bevel=0, F=Matrix.Translation((x + ox, y + oy, 1.125 + k * 0.004)) @ Matrix.Rotation(rnd.uniform(0, 3), 4, 'Z') @ Matrix.Diagonal((rx * sk, ry * sk, 1.0, 1.0)))
    bx(K, (33.0, 18.6, 1.1), (39.0, 19.4, 1.16), M.dk, bevel=0)
    for k in range(10): bx(K, (33.3 + k * 0.6, 18.65, 1.16), (33.55 + k * 0.6, 19.35, 1.2), M.stl, bevel=0)
    for x in (29.0, 43.0): bx(K, (x - 1.0, 44.0, 1.0), (x + 1.0, 48.0, 1.07), M.rut, bevel=0.1)
    stones(K, M, rnd, 14, 1, 1, 24, 47); stones(K, M, rnd, 8, 48, 22, 71, 47)
    # the gantry: four lattice legs on steel feet, side rails, diagonal braces, the box beam with its stripes and the side's colour
    for lx in (22.5, 48.5):
        for ly in (10.5, 34.5):
            bx(K, (lx - 2.2, ly - 2.2, 1.0), (lx + 2.2, ly + 2.2, 1.7), M.stl, bevel=0.06)
            for (dx, dy) in ((-1.6, -1.6), (1.6, -1.6), (-1.6, 1.6), (1.6, 1.6)): K.cyl((lx + dx, ly + dy, 1.8), 0.22, 0.25, M.dk, 'Z', seg=6, bevel=0)
            lattice_leg(K, lx, ly, 1.7, 26.0, crane, w=1.8, step=2.4)
        for z in (14.0, 26.0): K.box((lx, 22.5, z), (0.9, 25.8, 1.2), crane if z > 20 else craned, bevel=0.05)
        for (a, b) in (((lx, 11.4, 15.0), (lx, 21.6, 25.4)), ((lx, 33.6, 15.0), (lx, 23.4, 25.4))): K.rod(a, b, 0.2, craned, seg=6)
    bx(K, (21.6, 21.0, 26.4), (51.4, 25.0, 29.4), crane, bevel=0.08)
    for x in range(22, 52, 4): bx(K, (x - 0.15, 20.85, 26.4), (x + 0.15, 25.15, 29.4), craned, bevel=0.02)     # stiffeners
    mdecal(K, hazard_band(1184, 96), 'dp_haz', (36.5, 25.06, 27.9), (0, 1, 0), 2.4, aspect=29.6 / 2.4)
    bx(K, (21.6, 21.0, 29.4), (51.4, 22.0, 30.1), M.teal, bevel=0.04)
    bolt_row(K, (22.4, 25.1, 26.8), (50.6, 25.1, 26.8), 16, M.dk, r=0.12)
    # the trolley on the beam's lower flange, its wheels, the chain hoist down to the hook block over the lane
    bx(K, (32.6, 20.4, 24.0), (39.4, 25.6, 26.4), K.mat('dp_trolley', '#3a3a36', 'metal'), bevel=0.08)
    for x in (33.6, 38.4):
        for y in (20.2, 25.8): K.cyl((x, y, 25.8), 0.7, 0.4, M.dk, 'Y', seg=14)
    bx(K, (34.6, 22.0, 21.4), (37.4, 24.0, 24.0), M.yel, bevel=0.06)
    for x in (35.4, 36.6):
        for k in range(14): K.box((x, 23.0, 21.0 - k * 0.62), (0.18, 0.42, 0.62) if k % 2 else (0.42, 0.18, 0.62), M.galv, bevel=0.06)
    bx(K, (34.8, 22.2, 10.4), (37.2, 23.8, 12.4), M.yel, bevel=0.1)
    torus(K, (36.0, 23.0, 9.4), 0.9, 0.25, M.dark, seg=20, rseg=8, F=Matrix.Translation((36.0, 23.0, 9.4)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((-36.0, -23.0, -9.4)))
    for (dx, dy) in ((-2.2, -1.6), (2.2, -1.6), (-2.2, 1.6), (2.2, 1.6)): K.rod((36.0, 23.0, 8.9), (36.0 + dx, 23.0 + dy, 6.6), 0.07, M.galv, seg=4)   # the sling
    bx(K, (33.2, 20.8, 3.2), (38.8, 25.2, 6.6), K.mat('dp_eng3', '#4f514a', 'metal'), bevel=0.2)                     # an engine on the hook
    bx(K, (33.8, 21.4, 6.6), (38.2, 24.6, 7.4), K.mat('dp_eng4', '#3a3c38', 'metal'), bevel=0.12)
    for k in range(4): K.cyl((34.6 + k * 1.2, 23.0, 7.6), 0.35, 0.5, M.dk, 'Z', seg=10)
    K.cyl((38.9, 23.0, 4.6), 1.3, 0.5, M.dk, 'X', seg=22); K.rod((33.2, 21.4, 5.6), (32.0, 21.0, 4.4), 0.3, M.rustd, seg=8)
    K.cyl((36.0, 23.0, 2.9), 0.9, 0.6, M.dk, 'Z', seg=16)
    K.box((36.0, 23.0, 1.16), (6.4, 4.6, 0.1), M.dk, bevel=0.02)                                                  # a drip tray under it
    # strip lamps under the beam
    for x in (28.0, 44.0): bx(K, (x - 2.0, 22.4, 25.7), (x + 2.0, 23.6, 26.4), M.dark, bevel=0.03); bx(K, (x - 1.8, 22.6, 25.62), (x + 1.8, 23.4, 25.7), M.lamp, bevel=0)
    # the lane's kit: wheel chocks, a trolley jack, a tool chest on castors, a drip tray
    for (x, y) in ((30.0, 33.0), (42.0, 33.0)): khull(K, [(x - 0.9, y, 1.12), (x + 0.9, y, 1.12), (x - 0.9, y + 1.6, 1.12), (x + 0.9, y + 1.6, 1.12), (x - 0.9, y + 1.4, 2.0), (x + 0.9, y + 1.4, 2.0)], M.yel, name='chock')
    bx(K, (27.0, 38.0, 1.5), (31.0, 39.6, 2.1), K.mat('dp_jack', '#8a2c22', 'paint'), bevel=0.06); K.rod((27.2, 38.8, 1.9), (24.0, 38.8, 3.4), 0.1, M.dark)
    for x in (27.4, 30.6): K.cyl((x, 38.8, 1.45), 0.35, 1.8, M.dk, 'Y', seg=10)
    # the scrap racks: timber posts and planks, two shelves of plates, wheels, an exhaust, a radiator; stacked tyres; an engine
    for y0 in (4.0, 20.0):
        for x in (2.5, 10.5, 18.5):
            for y in (y0 + 0.5, y0 + 9.5): bx(K, (x - 0.5, y - 0.5, 1.0), (x + 0.5, y + 0.5, 14.0), M.wd, bevel=0.06)
        for z in (5.0, 10.0):
            for k in range(5): bx(K, (2.0, y0 + 0.1 + k * 2.0, z), (19.0, y0 + 1.9 + k * 2.0, z + 0.6), M.wd2 if k % 2 else M.wd, bevel=0.04)
        K.rod((2.5, y0 + 9.5, 5.0), (10.5, y0 + 9.5, 10.0), 0.18, M.wd, seg=6); K.rod((10.5, y0 + 9.5, 5.0), (18.5, y0 + 9.5, 10.0), 0.18, M.wd, seg=6)
        for k, x in enumerate(range(3, 18, 3)):
            m1 = M.scrap if k % 2 else M.rust; m2 = M.rustd if k % 3 else K.mat('dp_grey', '#6a6858', 'metal')
            K.box((x + 1.1, y0 + 5.0, 3.0), (0.4, 7.4, 3.6), m1, ry=rnd.uniform(-0.25, 0.25), bevel=0.03)
            K.box((x + 1.6, y0 + 5.0, 3.0), (0.4, 6.8, 3.2), m2, ry=rnd.uniform(-0.25, 0.25), bevel=0.03)
            if k % 2 == 0: K.cyl((x + 1.2, y0 + 5.0, 7.7), 2.2, 1.2, M.tyre, 'X', seg=24); K.cyl((x + 1.2, y0 + 5.0, 7.7), 1.3, 1.3, M.rustd, 'X', seg=18)
            else: bx(K, (x + 0.2, y0 + 2.0, 6.0), (x + 2.6, y0 + 8.0, 9.4), m2, bevel=0.06)
        K.rod((3.0, y0 + 2.0, 10.9), (17.0, y0 + 2.6, 10.9), 0.45, M.rustd, seg=10)                             # an exhaust pipe on top
        bx(K, (6.0, y0 + 4.0, 10.6), (12.0, y0 + 9.0, 12.4), K.mat('dp_rad', '#4a4c46', 'metal'), bevel=0.05)
        for k in range(10): bx(K, (6.3 + k * 0.55, y0 + 4.0 - 0.05, 10.8), (6.5 + k * 0.55, y0 + 9.0 + 0.05, 12.2), M.dk, bevel=0)
    for (x, y, n) in ((6.0, 38.0, 4), (6.0, 43.0, 3), (2.6, 40.6, 2)):
        for k in range(n): torus(K, (x, y, 1.6 + k * 1.15), 2.3, 0.62, M.tyre, seg=32, rseg=10)
    bx(K, (12.0, 36.0, 1.0), (20.0, 44.0, 1.6), M.wd, bevel=0.05)
    bx(K, (12.6, 36.6, 1.6), (19.4, 43.4, 5.8), K.mat('dp_eng', '#4a4c46', 'metal'), bevel=0.15)
    bx(K, (13.2, 37.2, 5.8), (18.8, 42.8, 7.6), K.mat('dp_eng2', '#3a3c38', 'metal'), bevel=0.15)
    for k in range(4): K.cyl((14.0 + k * 1.4, 38.4, 8.0), 0.45, 0.8, M.dk, 'Z', seg=10)
    K.cyl((16.0, 43.6, 4.2), 1.6, 0.8, M.dk, 'Y', seg=24); K.rod((12.4, 37.0, 4.0), (12.4, 37.0, 6.0), 0.3, M.rustd)
    # the workshop container: rust, open to the south (dark inside), a workbench, tools on the back wall, a lit lamp, the side's
    # colour along its top; a corrugated awning sheet over the opening on two poles
    bx(K, (52.0, 4.0, 1.0), (70.0, 20.0, 12.0), contE, bevel=0.06)
    bx(K, (52.6, 4.6, 1.0), (69.4, 20.3, 11.5), inside, bevel=0)
    bx(K, (69.95, 4.2, 1.3), (70.2, 19.8, 11.6), contE, bevel=0.02)
    for (x, y) in ((52.0, 20.0), (70.0, 20.0), (70.0, 4.0)): bx(K, (x - 0.4, y - 0.4, 1.0), (x + 0.4, y + 0.4, 12.0), M.rustd, bevel=0.05)
    bx(K, (52.0, 19.6, 11.0), (70.0, 20.4, 12.0), M.rustd, bevel=0.04); bx(K, (52.0, 19.6, 1.0), (70.0, 20.4, 1.6), M.rustd, bevel=0.04)
    bx(K, (51.6, 3.6, 12.0), (70.4, 20.6, 12.5), roofm, bevel=0.04)
    bx(K, (51.4, 19.8, 12.0), (70.6, 20.9, 13.0), M.teal, bevel=0.05)
    bx(K, (54.0, 5.0, 5.0), (68.0, 9.0, 5.6), M.wd, bevel=0.04)
    for x in (54.6, 67.4): bx(K, (x - 0.3, 5.2, 1.0), (x + 0.3, 8.8, 5.0), M.wd, bevel=0.03)
    bx(K, (63.0, 6.0, 5.6), (64.6, 7.6, 6.8), M.dark, bevel=0.04)                                              # a vice
    for x in (55.0, 58.0, 61.0, 64.0, 66.5): K.box((x, 4.8, 8.5), (0.3, 0.2, 2.6), M.galv, rz=0.0, ry=rnd.uniform(-0.3, 0.3), bevel=0.02)
    bx(K, (54.0, 4.7, 7.0), (67.0, 4.8, 10.4), K.mat('dp_board', '#5a4a36', 'wood'), bevel=0)
    hang_lamp(K, M, (61.0, 12.0, 11.5), drop=2.2, r=0.6)
    for x in (56.0, 60.0, 64.0): drum(K, (x, 14.5, 1.05), M.rust if x != 60.0 else M.can, M.dk, r=0.9, h=2.6)
    K.box((61.0, 23.0, 12.6), (19.0, 6.4, 0.22), roofm, rx=-0.18, bevel=0.02)
    for x in (52.6, 69.4): K.rod((x, 25.6, 1.0), (x, 25.6, 11.6), 0.16, M.stl, seg=6)
    # gas bottles chained to a post, the welding cart with its cables and mask, the parts crate container, jerry cans, sandbags
    for (x, m) in ((55.0, K.mat('dp_gbot', '#3a6a4a', 'paint')), (58.0, K.mat('dp_rbot', '#7d2c22', 'paint'))):
        K.cyl((x, 27.0, 5.0), 0.9, 8.0, m, 'Z', seg=18); K.cyl((x, 27.0, 9.4), 0.5, 0.8, M.brass, 'Z', seg=10)
        K.cyl((x, 27.0, 9.9), 0.3, 0.3, M.dark, 'Z', seg=8)
    K.rod((53.6, 27.0, 1.0), (53.6, 27.0, 8.0), 0.15, M.stl); K.rod((53.6, 26.0, 6.5), (59.4, 26.0, 6.5), 0.06, M.galv, seg=4)
    bx(K, (60.0, 24.0, 1.8), (66.0, 28.0, 5.0), K.mat('dp_weld', '#3e3a32', 'metal'), bevel=0.1)
    for k in range(5): bx(K, (66.0, 24.6 + k * 0.7, 2.6), (66.15, 24.9 + k * 0.7, 4.4), M.dark, bevel=0)
    for x in (61.0, 65.0): K.cyl((x, 23.8, 1.8), 0.8, 0.4, M.tyre, 'Y', seg=16); K.cyl((x, 28.2, 1.8), 0.8, 0.4, M.tyre, 'Y', seg=16)
    cable(K, [(60.0, 25.0, 4.0), (57.0, 30.0, 1.15), (48.0, 30.0, 1.15)], 0.12, M.rub, sag=0.2, n=8)
    cable(K, [(60.0, 26.6, 4.2), (56.0, 33.0, 1.15)], 0.12, K.mat('dp_redcab', '#6a2a1e', 'rubber'), sag=0.2, n=6)
    container(K, 54.0, 34.0, 70.0, 44.0, 1.0, 7.6, scrS, scrE, roofm, M.rustd, seed=7)
    bx(K, (53.6, 43.6, 7.6), (70.4, 44.6, 8.3), M.teal, bevel=0.04)
    riveted(K, (62.0, 44.4, 4.2), (4.0, 0.2, 2.6), M.rust, M.dark, 'S'); riveted(K, (70.35, 38.0, 3.8), (0.2, 3.0, 2.4), M.teald, M.dark, 'E')
    bx(K, (70.25, 39.6, 2.0), (70.5, 43.0, 6.4), K.mat('dp_plateo', '#4f5233', 'paint'), bevel=0.04)
    insignia_plate(K, (70.52, 41.3, 4.2), (1, 0, 0), 3.4, aspect=0.85, name='dp_sign')
    jerrycans(K, M, [(64.2, 31.0), (65.6, 31.2), (67.0, 31.0)], alt=M.rust)
    for x in (50.6, 53.8, 66.0, 69.0):
        for k in range(2): sandbag(K, (x + (k * 0.9 if k else 0), 46.4, 1.45 + k * 0.75), rnd.uniform(-0.1, 0.1), M.sand if (x + k) % 2 else M.sand2, l=2.0, w=1.3, h=0.8)
    for (x, y) in ((22.0, 44.0), (50.0, 44.0)):
        K.rod((x, y, 1.0), (x, y, 11.0), 0.25, M.wd, seg=8); K.rod((x, y, 10.6), (x + (1.2 if x < 30 else -1.2), y, 11.2), 0.08, M.dark)
        K.cyl((x + (1.4 if x < 30 else -1.4), y, 11.0), 0.55, 0.4, M.dark, 'Z', seg=12, r2=0.22); K.cyl((x + (1.4 if x < 30 else -1.4), y, 10.78), 0.4, 0.05, M.bulb, 'Z', seg=12, bevel=0)
    return K.objs


# ======================================================================================================================
# Trade Depot (tradeDepotModel): the pad 72 x 48. Containers x 3..21 (y 3..13 rust, 15..25 blue-grey), z 1..11, their east ends
# open (x 19..22); the counter container x 46..56, y 4..26, 10 high, crosswise, its hatch cut in the west side (y 9..21, z 4..9)
# over a shelf, the flap in the side's colour propped above it; the awning x 22..44, y 4..26 at 15 on scaffold poles at (23, 5),
# (43, 5), (23, 25), (43, 25), patched; crates (26, 30), (32, 31), (26, 36), an olive box (58, 30); sacks (40..44, 33..36); drums
# (62, 6), (66, 6); spare wheels at (6, 36), (12, 40); a plate pile (4..14, 28..32), a box (15..20, 42..46); the sign board on posts
# at x 60, 70 (y 40), x 59..71, z 9..14, the side's colour with a pale band; the hand cart x 50..56, y 36..40.
# ======================================================================================================================
def detail_tradedepot(root, objs):
    mirror(root); K = Kit(root, 'rebels'); M = rb_mats(K, 'td_'); rnd = random.Random(53)
    rustS = make_mat(lin(RB['rust']), 'td_rustS', 'metal', corrugate='X', k_age=2.0); rustE = make_mat(lin(RB['rust']), 'td_rustE', 'metal', corrugate='Y', k_age=2.0)
    blueS = make_mat(lin('#3f5a6a'), 'td_blueS', 'paint', corrugate='X', k_age=1.8); blueE = make_mat(lin('#3f5a6a'), 'td_blueE', 'paint', corrugate='Y', k_age=1.8)
    scrS = make_mat(lin(RB['scrap']), 'td_scrS', 'metal', corrugate='X', k_age=1.8); scrE = make_mat(lin(RB['scrap']), 'td_scrE', 'metal', corrugate='Y', k_age=1.8)
    roofm = make_mat(lin('#6b5a44'), 'td_roof', 'metal', corrugate='Y', k_age=2.0); inside = K.mat('td_inside', '#231e18', 'metal')
    canv = K.mat('td_canvas', '#a08a5c', 'cloth'); canv2 = K.mat('td_canvas2', '#86724a', 'cloth')
    pipe = K.mat('td_pipe', '#7a7a70', 'metal')
    # the ground: packed dirt, ruts toward the front, a trodden market floor under the awning, stones
    bx(K, (0, 0, 0), (72, 48, 1.0), M.dirt, bevel=0.3)
    bx(K, (22.0, 4.0, 0.98), (45.0, 27.0, 1.04), M.dirt2, bevel=0.2)
    for x in (20.0, 52.0): bx(K, (x - 1.2, 28.0, 1.0), (x + 1.2, 48.0, 1.07), M.rut, bevel=0.12)
    stones(K, M, rnd, 16, 1, 1, 71, 47)
    # the two containers, their east ends cut open (dark inside, goods at the mouth), the side's colour on the eaves
    for (y0, y1, mS, mE, sd) in ((3.0, 13.0, rustS, rustE, 1), (15.0, 25.0, blueS, blueE, 2)):
        for x in (4.0, 12.0, 20.0):
            for y in (y0 + 1.0, y1 - 1.0): bx(K, (x - 1.0, y - 0.8, 0.9), (x + 1.0, y + 0.8, 1.6), M.block, bevel=0.08)
        container(K, 3.0, y0, 21.0, y1, 1.6, 11.0, mS, mE, roofm, M.rustd, seed=sd)
        bx(K, (19.6, y0 + 0.6, 1.8), (21.4, y1 - 0.6, 10.6), inside, bevel=0)
        for y in (y0 + 0.4, y1 - 0.4): K.box((22.4, y, 6.2), (0.25, 3.4, 8.6), mE, rz=(0.9 if y < (y0 + y1) / 2 else -0.9), bevel=0.02)   # the doors, swung open
        bx(K, (2.6, y1 - 0.4, 11.0), (21.6, y1 + 0.6, 11.9), M.teal if y0 > 10 else M.teald, bevel=0.05)
        crate(K, M, (19.6, (y0 + y1) / 2 - 2.0, 1.6), (2.2, 2.0, 2.0), rz=0.1); crate(K, M, (19.4, (y0 + y1) / 2 + 1.0, 1.6), (2.0, 2.0, 1.6), m=M.can)
        sack(K, M, (20.0, (y0 + y1) / 2 + 3.2, 2.1), 0.3)
    riveted(K, (8.0, 25.4, 4.0), (3.0, 0.2, 2.4), M.rust, M.dark, 'S')
    for (x, y) in ((6.0, 6.0), (15.0, 19.0)): rock(K, (x, y, 11.8), 0.6, M.stone, rnd)
    torus(K, (10.0, 9.0, 11.95), 1.5, 0.5, M.tyre, seg=28, rseg=10)
    # the counter container (crosswise), its hatch over the counter shelf, the flap in the side's colour propped up on struts;
    # goods on the counter, a lamp inside
    for y in (5.0, 15.0, 25.0):
        for x in (47.0, 55.0): bx(K, (x - 0.8, y - 1.0, 0.9), (x + 0.8, y + 1.0, 1.6), M.block, bevel=0.08)
    container(K, 46.0, 4.0, 56.0, 26.0, 1.6, 11.0, scrS, scrE, roofm, M.rustd, seed=3)
    bx(K, (45.7, 9.0, 4.2), (46.3, 21.0, 9.0), inside, bevel=0)
    bx(K, (44.6, 8.8, 4.0), (46.4, 21.2, 4.6), M.wd, bevel=0.04)
    for (a, b) in (((45.8, 9.0, 9.2), (42.6, 9.0, 11.4)), ((45.8, 21.0, 9.2), (42.6, 21.0, 11.4))): K.rod(a, b, 0.12, M.dark, seg=6)
    K.box((44.2, 15.0, 10.5), (3.8, 14.2, 0.35), M.teal, ry=0.6, bevel=0.04)
    hang_lamp(K, M, (47.0, 15.0, 9.0), drop=0.8, r=0.45)
    for (y, kind) in ((10.0, 'jar'), (11.4, 'jar'), (13.2, 'box'), (15.6, 'radio'), (17.8, 'sack'), (19.8, 'can')):
        if kind == 'jar': K.cyl((45.4, y, 5.2), 0.45, 1.2, K.mat('td_jar', '#6a7a5a', 'glass'), 'Z', seg=12); K.cyl((45.4, y, 5.9), 0.3, 0.2, M.dark, 'Z', seg=10)
        elif kind == 'box': crate(K, M, (45.4, y, 4.6), (1.2, 1.6, 1.0), strap=False)
        elif kind == 'radio': bx(K, (44.9, y - 0.9, 4.6), (46.0, y + 0.9, 5.8), M.radio, bevel=0.05); K.rod((45.2, y + 0.6, 5.8), (45.0, y + 0.8, 8.0), 0.03, M.dark, seg=4)
        elif kind == 'sack': sack(K, M, (45.3, y, 5.1), math.pi / 2, l=1.4, w=1.0, h=1.0)
        else: bx(K, (44.9, y - 0.5, 4.6), (45.9, y + 0.5, 6.4), M.can, bevel=0.06)
    K.decal(camo_rgba(512, 256, seed=22, wear=0.45), 'td_camoE', (56.32, 16.5, 6.2), (1, 0, 0), 7.0, aspect=2.2)
    bx(K, (56.2, 6.0, 3.4), (56.45, 10.4, 8.2), K.mat('td_plateo', '#4f5233', 'paint'), bevel=0.04)
    insignia_plate(K, (56.47, 8.2, 5.8), (1, 0, 0), 3.8, aspect=0.9, name='td_sign')
    # the awning: scaffold poles (steel tube, couplers, cross braces), a sagging canvas with patches, its hem, strings of lamps
    poles = [(23.0, 5.0), (43.0, 5.0), (23.0, 25.0), (43.0, 25.0), (33.0, 5.0), (33.0, 25.0)]
    for (x, y) in poles:
        K.rod((x, y, 1.0), (x, y, 15.1), 0.28, pipe, seg=10); bx(K, (x - 0.7, y - 0.7, 1.0), (x + 0.7, y + 0.7, 1.25), M.stl, bevel=0.03)
        for z in (7.0, 13.4): K.cyl((x, y, z), 0.42, 0.5, M.dark, 'Z', seg=10)
    for y in (5.0, 25.0): K.rod((22.6, y, 13.2), (43.4, y, 13.2), 0.22, pipe, seg=8)
    for x in (23.0, 33.0, 43.0): K.rod((x, 4.6, 13.6), (x, 25.4, 13.6), 0.22, pipe, seg=8)
    for (a, b) in (((23.0, 5.0, 2.0), (33.0, 5.0, 13.4)), ((43.0, 25.0, 2.0), (43.0, 15.0, 13.4))): K.rod(a, b, 0.16, pipe, seg=6)
    sag_sheet(K, 22.0, 4.0, 44.0, 26.0, 15.4, canv, [23.0, 33.0, 43.0], sx=0.9, sy=0.9, name='awning')
    for (x0_, y0_, w_, h_, m_) in ((28.0, 10.0, 5.0, 5.0, K.mat('td_patch', '#7a6a48', 'cloth')), (36.0, 18.0, 4.0, 4.0, M.teald), (24.0, 18.0, 3.0, 3.6, M.tarp)):
        rows = []
        for i in range(7):
            x = x0_ + w_ * i / 6; row = []
            for j in range(7):
                y = y0_ + h_ * j / 6; t = (y - 4.0) / 22.0; dxp = min(abs(x - p) for p in (23.0, 33.0, 43.0))
                row.append((x, y, 15.4 - (0.9 * math.sin(min(1.0, dxp / 5.0) * math.pi / 2) ** 2 + 0.9 * math.sin(t * math.pi) + 0.12 * math.sin(x * 1.7 + y * 0.9)) + 0.14))
            rows.append(row)
        sheet(K, rows, m_, name='patch')
    rows = []
    for i in range(31):
        x = 22.0 + 22.0 * i / 30; row = []
        for j in range(4):
            t = j / 3; row.append((x, 26.0 + 0.2 * t + 0.15 * math.sin(x * 0.9) * t, 15.25 - 2.4 * t - 0.4 * math.sin(x * 0.5) * t))
        rows.append(row)
    sheet(K, rows, canv2, name='hem')
    for k in range(9): hang_lamp(K, M, (24.5 + k * 2.3, 25.6, 13.6 - 0.35 * math.sin(k * math.pi / 8) * 2), drop=0.3, r=0.25)
    for (x, y) in ((23.0, 25.0), (43.0, 25.0)): K.rod((x, y, 14.6), (x + rnd.uniform(-0.6, 0.6), 29.0, 1.1), 0.05, M.rope, seg=4); K.rod((x, 29.0, 0.9), (x, 29.0, 1.8), 0.15, M.wd, seg=6)
    # under the awning: a trestle table with goods, bolts of cloth, a hanging scale, rugs on the ground
    bx(K, (27.0, 13.0, 3.6), (37.0, 16.0, 4.0), M.wd, bevel=0.04)
    for (x, y) in ((27.4, 13.4), (36.6, 13.4), (27.4, 15.6), (36.6, 15.6)): K.rod((x, y, 1.05), (x, y, 3.6), 0.12, M.wd, seg=6)
    for k, col in enumerate(('#6a3a2a', '#4a5a6a', '#8a7a4a', '#5a4a3a')): K.cyl((28.4 + k * 1.6, 14.5, 4.55), 0.55, 2.4, K.mat('td_bolt%d' % k, col, 'cloth'), 'Y', seg=12)
    for k in range(3): crate(K, M, (34.0 + k * 1.1, 14.5, 4.0), (1.0, 1.4, 0.8), m=(M.can, M.wd, M.rust)[k], strap=False)
    for (x, y, rz, col) in ((30.0, 20.0, 0.1, '#6a3a2a'), (36.0, 21.0, -0.2, '#4a4a3a')):
        K.box((x, y, 1.08), (5.0, 3.2, 0.06), K.mat('td_rug' + col, col, 'cloth'), rz=rz, bevel=0)
    K.rod((33.0, 9.0, 14.4), (33.0, 9.0, 11.0), 0.04, M.dark, seg=4); K.cyl((33.0, 9.0, 10.6), 0.7, 0.3, M.brass, 'Z', seg=16)
    for k in range(3): K.rod((33.0, 9.0, 11.0), (33.0 + 0.6 * math.cos(k * 2.1), 9.0 + 0.6 * math.sin(k * 2.1), 10.75), 0.02, M.dark, seg=3)
    # goods in the yard: crates, the olive box, sacks, drums, spare wheels, the plate pile, the parts box
    for (x, y, h, m) in ((26.0, 30.0, 5.0, M.wd), (32.0, 31.0, 4.0, K.mat('td_crate2', '#7a5a38', 'wood')), (26.0, 36.0, 3.0, K.mat('td_crate3', '#9a7a4a', 'wood'))):
        n = int(h // 2) or 1
        for k in range(n): crate(K, M, (x + 2.5 + rnd.uniform(-0.2, 0.2), y + 2.5, 1.0 + k * h / n), (4.6 - k * 0.4, 4.6 - k * 0.4, h / n - 0.05), m=m, rz=rnd.uniform(-0.08, 0.08))
    crate(K, M, (60.5, 32.5, 1.0), (5.0, 5.0, 6.0), m=M.can)
    K.box((60.5, 32.5, 7.1), (5.4, 5.4, 0.3), M.tarp, bevel=0.1)
    for (x, y, z) in ((40.0, 33.0, 1.0), (43.0, 33.0, 1.0), (41.5, 36.0, 1.0), (44.0, 36.0, 1.0), (41.5, 34.4, 1.9), (43.0, 34.6, 1.9)):
        sack(K, M, (x + 1.0, y + 0.5, z + 0.5), rnd.uniform(-0.3, 0.3))
    for (x, y) in ((62.0, 6.0), (66.0, 6.0), (64.0, 9.0)): drum(K, (x, y, 1.0), K.mat('td_drum', '#4a5a3a', 'paint') if x != 64.0 else M.rust, M.dk, r=1.8, h=7.0)
    for (x, y, n) in ((6.0, 36.0, 3), (12.0, 40.0, 2), (9.0, 44.5, 1)):
        for k in range(n): torus(K, (x, y, 1.6 + k * 1.3), 2.5, 0.7, M.tyre, seg=32, rseg=10); K.cyl((x, y, 1.6 + k * 1.3), 1.8, 0.6, M.rustd, 'Z', seg=20, bevel=0)
    for k in range(5): K.box((9.0 + rnd.uniform(-0.6, 0.6), 30.0 + rnd.uniform(-0.4, 0.4), 1.2 + k * 0.32), (9.4 - k * 0.6, 3.6, 0.28), (M.scrap, M.rust, M.rustd)[k % 3], rz=rnd.uniform(-0.15, 0.15), bevel=0.03)
    bx(K, (15.0, 42.0, 1.0), (20.0, 46.0, 4.0), K.mat('td_box', '#4a4c46', 'metal'), bevel=0.1)
    K.rod((15.6, 42.4, 4.0), (19.4, 45.6, 4.4), 0.3, M.rustd, seg=8)
    # the sign board on two timber posts: the side's colour, a frame, a pale band painted across (no lettering), a lamp over it
    for x in (60.0, 70.0): K.rod((x, 40.0, 1.0), (x, 40.0, 14.6), 0.4, M.wd, seg=8)
    bx(K, (59.2, 39.6, 9.0), (70.8, 40.4, 14.0), M.teal, bevel=0.06)
    for (a, b) in (((59.0, 40.4, 13.8), (71.0, 40.6, 14.2)), ((59.0, 40.4, 8.8), (71.0, 40.6, 9.2))): bx(K, a, b, M.wd2, bevel=0.03)
    bx(K, (60.0, 40.38, 10.9), (70.0, 40.48, 12.0), K.mat('td_band', '#cfc8b4', 'paint'), bevel=0)
    for x in (61.0, 69.0): K.cyl((x, 40.5, 11.45), 0.12, 0.15, M.dark, 'Y', seg=6, bevel=0)
    lampbox(K, (65.0, 40.4, 14.4), (0, 1, 0), M.dark, M.lamp, 0.6)
    # a pallet of jerry cans and a rolled rug by the lane
    bx(K, (36.0, 41.0, 1.0), (40.4, 44.6, 1.5), M.wd2, bevel=0.04)
    jerrycans(K, M, [(36.9, 41.9), (38.2, 41.9), (39.5, 41.9), (36.9, 43.7), (38.2, 43.7)], z=1.5, alt=M.rust)
    K.cyl((43.0, 44.0, 1.6), 0.6, 4.4, K.mat('td_rugroll', '#6a3a2a', 'cloth'), 'X', seg=14)
    # the hand cart: a plank bed, two wheels, handles, sacks on it
    bx(K, (50.0, 36.0, 2.2), (56.0, 40.0, 2.7), M.wd, bevel=0.05)
    for y in (36.0, 40.0): bx(K, (50.0, y - 0.2, 2.7), (56.0, y + 0.2, 3.6), M.wd2, bevel=0.03)
    for y in (35.6, 40.4): K.cyl((53.0, y, 1.9), 1.8, 0.4, M.wd2, 'Y', seg=20); K.cyl((53.0, y, 1.9), 0.4, 0.6, M.dark, 'Y', seg=10)
    for y in (36.6, 39.4): K.rod((50.0, y, 2.4), (46.8, y, 1.1), 0.14, M.wd, seg=6)
    for k in range(3): sack(K, M, (51.4 + k * 1.6, 38.0, 3.2), math.pi / 2 + rnd.uniform(-0.2, 0.2))
    return K.objs


# ======================================================================================================================
# Tunnel Network (routepost_base.blend, routepost_canopy0.blend; HEADS.route): the pad 48 x 48. The entrance block x 8..40,
# y 4..34 (z 0..3); the cutting's side walls x 8..14 and 34..40 (z 3..8, stepping to 6 at the front, y 26..34); the back wall y 4..10
# (z 3..9, coping to 10); the shaft x 14..34, y 10..22; steps rising to the front (y 22..34); the apron y 34..38; sandbags either
# side at the front (x 2..8, 40..46; y 26..44); four posts at (9, 5), (38, 5), (9, 30), (38, 30) to 15; the canopy: canvas from
# z 16 at the back (y 3) to 15 at the ridge (y 19) and down to 12 at its front edge (y 33), x 7..41, the side's colour on its
# middle panel (x 17..31); the machine gun on its turntable at (24, 9) on the roof (z 16). The appended models stay as they
# are, except the stepped voxel canvas and the block sandbags, replaced by a smooth canvas on the same lines and real sandbags.
# ======================================================================================================================
def detail_route(root, objs):
    mirror(root); K = Kit(root, 'rebels'); M = rb_mats(K, 'rt_'); rnd = random.Random(61)
    base = os.path.join(REPO, 'tools', 'blender', 'rebels', 'routepost_base.blend')
    kinds = {'wall': 'wall', 'wall_low': 'wall', 'back_wall': 'wall', 'back_coping': 'wall', 'plinth': 'wall', 'step': 'ground', 'apron': 'ground', 'post': 'metal', 'ground': 'ground'}
    got = load(K, base, hide=('sandbags', 'shaft', 'shaft_deep', 'step', 'plinth', 'ground', 'post'), kinds=kinds, bevel=0.15)
    from bldg25a import formwork
    from bldg25a import panels
    for m in {o.data.materials[0] for o in got if o.data.materials}: formwork(m, step=1.0, depth=0.3, darken=0.22); panels(m, w=4.0, h=2.0, joint=0.1, depth=0.4, tone=0.92)
    conc = K.mat('rt_conc', '#8d877a', 'wall', k_age=1.9); concd = K.mat('rt_concd', '#6f6a5f', 'wall', k_age=2.1); concl = K.mat('rt_concl', '#a39d8e', 'wall', k_age=1.7)
    mud = K.mat('rt_mud', '#4a4032', 'ground'); void = K.mat('rt_void', '#0b0a09', 'ground'); timber = K.mat('rt_timber', '#5a4630', 'wood', k_age=1.8)
    canv = K.mat('rt_canvas', '#b4a47c', 'cloth'); canvd = K.mat('rt_canvasd', '#978763', 'cloth')
    # the ground (trodden earth, a little larger than the game's), the entrance block rebuilt round a real opening
    bx(K, (1.0, 1.0, 0.0), (47.0, 47.0, 1.0), M.dirt, bevel=0.3)
    for (x0, y0, x1, y1) in ((8, 4, 14, 34), (34, 4, 40, 34), (14, 4, 34, 10)): bx(K, (x0, y0, 0.5), (x1, y1, 3.0), concd, bevel=0.12)
    bx(K, (14.0, 10.0, 0.6), (34.0, 22.0, 0.9), mud, bevel=0.05)                       # the cutting's floor, down below the block
    for k in range(4): rock(K, (rnd.uniform(15, 33), rnd.uniform(11, 21), 0.95), rnd.uniform(0.2, 0.4), M.stone, rnd)
    # the steps rising to the front: treads with worn nosings, a steel edge on each
    for i in range(6):
        y0 = 22.0 + i * 2.0; z = 0.9 + (i + 1) * 0.36
        bx(K, (14.0, y0, 0.5), (34.0, y0 + 2.0, z), concl if i % 2 else conc, bevel=0.1)
        bx(K, (14.2, y0 - 0.1, z - 0.12), (33.8, y0 + 0.25, z + 0.04), M.stl, bevel=0.02)
    bx(K, (14.0, 34.0, 0.5), (34.0, 38.0, 1.2), concd, bevel=0.1)
    for x in (14.6, 33.4): K.rod((x, 34.0, 4.0), (x, 22.0, 2.4), 0.12, M.stl, seg=8)                     # hand rails
    for x in (14.6, 33.4):
        for y in (22.4, 28.0, 33.6): K.rod((x, y, 0.9 + (y - 22.0) / 12.0 * 2.2), (x, y, 2.4 + (y - 22.0) / 12.0 * 1.6), 0.1, M.stl, seg=6)
    # the tunnel's mouth in the back wall: a timber-shored portal, black beyond, a lamp over it, a cable down into it
    bx(K, (17.0, 9.4, 0.9), (31.0, 10.2, 8.0), void, bevel=0)
    for x in (16.6, 31.4): bx(K, (x - 0.7, 9.8, 0.9), (x + 0.7, 11.0, 8.2), timber, bevel=0.1)
    bx(K, (15.4, 9.8, 7.8), (32.6, 11.2, 9.0), timber, bevel=0.1)
    for (a, b) in (((17.4, 10.6, 7.6), (19.8, 10.6, 5.6)), ((30.6, 10.6, 7.6), (28.2, 10.6, 5.6))): K.rod(a, b, 0.32, timber, seg=6)
    for k in range(4): K.box((20.0 + k * 2.6, 10.0, 0.95), (1.4, 0.6, 0.12), M.wd2, bevel=0.02)               # duckboards into the dark
    for k in range(6): K.box((24.0, 11.0 + k * 1.8, 1.0), (4.0, 1.2, 0.18), M.wd if k % 2 else M.wd2, rz=rnd.uniform(-0.05, 0.05), bevel=0.03)
    lampbox(K, (24.0, 11.2, 9.6), (0, 1, 0), M.dark, M.lamp, 0.7)
    cable(K, [(33.6, 11.0, 8.6), (31.8, 11.0, 7.0), (31.6, 10.4, 2.0)], 0.07, M.rub, sag=0.3, n=6)
    # weathering on the walls: cracks patched with mortar, a sheet of corrugated iron bolted over a broken corner, timber
    # shoring against the inner faces
    for (x0, x1) in ((13.9, 14.15), (33.85, 34.1)):
        for y in (13.0, 18.5):
            bx(K, (x0, y - 0.3, 3.0), (x1, y + 0.3, 7.8), timber, bevel=0.03)
    K.box((40.1, 20.0, 5.0), (0.14, 5.0, 3.6), make_mat(lin(RB['rust']), 'rt_sheetE', 'metal', corrugate='Y', k_age=2.0), bevel=0.02)
    bolt_row(K, (40.2, 18.0, 6.6), (40.2, 22.0, 6.6), 3, M.dk, r=0.1, axis='X')
    # sandbags banked either side of the front, as the game's blocks (x 2..8 and 40..46; y 26..44, stepping 5, 4, 3 high)
    for (x0, x1) in ((2.0, 8.0), (40.0, 46.0)):
        for (y0, n) in ((26.0, 6), (32.0, 5), (38.0, 4)):
            for layer in range(n):
                for k in range(3):
                    for j in range(2):
                        sandbag(K, (x0 + 1.0 + j * 2.0 + (layer % 2) * 0.5 + rnd.uniform(-0.1, 0.1), y0 + 1.0 + k * 2.0, 1.4 + layer * 0.76),
                                math.pi / 2 + rnd.uniform(-0.1, 0.1), M.sand if rnd.random() > 0.35 else M.sand2, l=1.9, w=1.25, h=0.8)
    # the canopy: two pitched panels on the game's lines (the back from 16 to 15 at the ridge, the front down to 12), smooth,
    # the side's colour on the middle panel, a rope along the ridge, a hem at the front, guy ropes; the posts at its corners
    def zc(y):
        if y <= 19.0: return 16.0 - (y - 3.0) / 16.0 * 1.0
        return 15.0 - (y - 19.0) / 14.0 * 3.0
    def cz(x, y):
        ex = max(0.0, min(1.0, (x - 7.0) / 3.0, (41.0 - x) / 3.0))                     # (the edges held taut on the frame)
        sag = 0.45 * math.sin((x - 7.0) / 34.0 * math.pi) ** 2 * math.sin(min(1.0, abs(y - 19.0) / 14.0) * math.pi) + 0.06 * math.sin(x * 1.3 + y * 0.7)
        sag += ex * (0.16 * math.sin(x * 0.85 + y * 0.22) * math.sin(y * 0.4) + 0.04 * math.sin(x * 1.6 - y * 0.7))   # creases
        return zc(y) - sag
    def panel(x0, x1, lift, m, name):
        nx = int((x1 - x0) * 1.5)
        rows = [[(x0 + (x1 - x0) * i / nx, 3.0 + 30.0 * j / 48, cz(x0 + (x1 - x0) * i / nx, 3.0 + 30.0 * j / 48) + lift) for j in range(49)] for i in range(nx + 1)]
        return sheet(K, rows, m, name=name)
    panel(7.0, 41.0, 0.0, canv, 'canvas')
    for x in (12.0, 36.0):                                                       # the seams between the canvas widths
        rows = [[(x + d, 3.0 + 30.0 * j / 48, cz(x + d, 3.0 + 30.0 * j / 48) + 0.08) for j in range(49)] for d in (-0.2, 0.2)]
        sheet(K, rows, canvd, name='seam')
    for x in range(8, 41, 3): K.cyl((x + 0.5, 33.1, 11.85), 0.16, 0.1, M.brass, 'Y', seg=8, bevel=0)                # eyelets along the hem
    for (x, y) in ((9.5, 30.5), (38.5, 30.5), (9.5, 5.5), (38.5, 5.5)):
        for k in range(3): K.cyl((x, y, zc(y) - 0.5 - k * 0.22), 0.42, 0.18, M.rope, 'Z', seg=10, bevel=0)           # lashings at the posts
    panel(17.0, 31.0, 0.12, M.teal, 'team_panel')
    for (x0_, y0_, w_, h_) in ((9.0, 24.0, 4.0, 4.0), (34.0, 7.0, 4.0, 3.0)):
        rows = [[(x0_ + w_ * i / 8, y0_ + h_ * j / 8, cz(x0_ + w_ * i / 8, y0_ + h_ * j / 8) + 0.08) for j in range(9)] for i in range(9)]
        sheet(K, rows, K.mat('rt_patch', '#8a7d55', 'cloth'), name='patch')
    rows = []
    for i in range(31):
        x = 7.0 + 34.0 * i / 30; row = []
        for j in range(4):
            t = j / 3; row.append((x, 33.0 + 0.3 * t, 12.0 - 1.6 * t - 0.25 * math.sin(x * 0.7) * t))
        rows.append(row)
    sheet(K, rows, canvd, name='hem')
    K.rod((7.0, 19.0, 15.1), (41.0, 19.0, 15.1), 0.18, K.mat('rt_rope', '#5a4c34', 'cloth'), seg=6)
    net = net_mat('rt_net', net_rgba(256, seed=17)); rows = []
    for i in range(17):
        x = 30.0 + 12.2 * i / 16; row = []
        for j in range(15):
            y = 2.4 + 14.0 * j / 14; z = cz(min(x, 41.0), y) + 0.35 + 0.25 * math.sin(i * 1.3 + j * 0.9)
            if x > 41.0: z -= (x - 41.0) * 4.0
            if y < 3.0: z -= (3.0 - y) * 4.0
            row.append((min(x, 41.8), max(y, 2.4), z))
        rows.append(row)
    sheet(K, rows, net, name='net_canopy')
    for (x, y) in ((8.0, 32.2), (40.0, 32.2), (8.0, 4.0)):
        for k in range(2): sandbag(K, (x + (k - 0.5) * 1.2 * (1 if x < 20 else -1), y, cz(x, y) + 0.45), 0.0, M.sand if k else M.sand2, l=1.4, w=1.0, h=0.7)
    for (x, y) in ((9.5, 5.5), (38.5, 5.5)): K.rod((x, y, 3.0), (x, y, zc(y) - 0.1), 0.35, M.dark, seg=8)
    for (x, y) in ((9.5, 30.5), (38.5, 30.5)): K.rod((x, y, 3.0), (x, y, zc(y) - 0.1), 0.35, M.dark, seg=8)
    for (x, y, gx, gy) in ((7.2, 33.0, 4.0, 46.0), (40.8, 33.0, 44.0, 46.0)):
        K.rod((x, y, 11.8), (gx, gy, 1.1), 0.05, M.rope, seg=4); K.rod((gx, gy, 0.9), (gx, gy, 1.8), 0.15, M.wd, seg=6)
    # the gun on the roof (HEADS.route at (24, 9), z 16): a steel deck on legs from the back wall up through the canvas, the
    # turntable and pedestal, a sandbag lip behind, the receiver, the shield in mismatched plates (the side's colour on one),
    # the barrel cluster with its clamps, ammunition box and belt; turned toward the viewer
    GX, GY, GZ = 24.0, 9.0, 16.2
    bx(K, (GX - 5.0, GY - 4.4, GZ - 0.4), (GX + 5.0, GY + 4.4, GZ), M.stl, bevel=0.05)
    for (dx, dy) in ((-4.4, -3.8), (4.4, -3.8), (-4.4, 3.8), (4.4, 3.8)): K.rod((GX + dx, GY + dy, 10.0), (GX + dx, GY + dy, GZ - 0.4), 0.22, M.dark, seg=6)
    railing_pts = [(GX - 5.0, GY + 4.4), (GX - 5.0, GY - 4.4), (GX + 5.0, GY - 4.4)]
    for a, b in zip(railing_pts, railing_pts[1:]): K.rod((a[0], a[1], GZ + 1.4), (b[0], b[1], GZ + 1.4), 0.07, M.dark, seg=5)
    for (x, y) in railing_pts: K.rod((x, y, GZ), (x, y, GZ + 1.4), 0.08, M.dark, seg=5)
    RZ, SG = 2.0, 0.62                                                          # turned across the view, to the left; 0.62 of the game's size
    G = Matrix.Translation((GX, GY, GZ)) @ Matrix.Rotation(RZ, 4, 'Z') @ Matrix.Scale(SG, 4)
    def gp(x, y, z): return tuple(G @ Vector((x, y, z)))
    def gbox(x0, y0, z0, x1, y1, z1, m, bevel=0.05):
        K.box(gp((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), ((x1 - x0) * SG, (y1 - y0) * SG, (z1 - z0) * SG), m, rz=RZ, bevel=bevel)
    K.cyl(gp(0, 0, 0.5), 5.0 * SG, 1.0 * SG, K.mat('rt_ttbl', '#2a2b2d', 'metal'), 'Z', seg=32)
    for k in range(12): K.cyl(gp(4.4 * math.cos(k * math.pi / 6), 4.4 * math.sin(k * math.pi / 6), 1.05), 0.12, 0.15, M.dk, 'Z', seg=6, bevel=0)
    K.cyl(gp(0, 0, 2.0), 3.5 * SG, 2.0 * SG, K.mat('rt_ped', '#3a3d42', 'metal'), 'Z', seg=24)
    for (x, y) in ((-7.0, -4.0), (-7.5, 0.0), (-7.0, 4.0), (-4.5, -6.5), (-4.5, 6.5)):
        sandbag(K, gp(x, y, 2.0), RZ + math.atan2(y, x) + math.pi / 2, M.sand if (x + y) % 2 else M.sand2, l=2.8, w=1.6, h=1.0)
    gunm = K.mat('rt_gunm', '#3c3f3e', 'metal'); plate_ = K.mat('rt_plate', '#5c5a50', 'metal'); gun = K.mat('rt_gun', '#4a4c4a', 'metal')
    gbox(-4, -2, 3, 4, 2, 8, M.dark); gbox(-3, -2, 8, 3, 2, 9, gunm)                                         # receiver, feed cover
    gbox(-6, -1, 4, -4, 1, 6, M.wd, bevel=0.03)                                                              # grips
    for (y0, y1, z0, z1, m) in ((-7, -2.5, 2, 10, plate_), (-2.5, 3, 2, 3, plate_), (3, 7, 6, 10, plate_), (3, 7, 3, 6, M.teal),
                                (-7, -5, 2, 5, M.rust), (-7, 7, 10, 11, M.rust), (-2.5, 3, 7.2, 10, plate_), (3, 7, 2, 3, M.rustd)):
        gbox(1, y0 + 0.04, z0 + 0.04, 3, y1 - 0.04, z1 - 0.04, m, bevel=0.03)
    gbox(1.6, -2.5, 3, 2.4, 3, 7.2, plate_, bevel=0.02)
    gbox(0.9, -1.2, 7.6, 1.0, 1.2, 8.2, M.blk, bevel=0)                                                      # the sight slit
    for (y, z) in ((-1, 5), (1, 5), (0, 6.7), (-1, 4.2), (1, 4.2)): K.rod(gp(3, y * 0.9, z), gp(18, y * 0.9, z), 0.55 * SG, gun, seg=10)
    for x in (8.0, 16.0): K.rod(gp(x, 0, 5.2), gp(x + 1.2, 0, 5.2), 2.3 * SG, M.dk, seg=18)
    K.rod(gp(17.6, 0, 5.3), gp(18.4, 0, 5.3), 1.6 * SG, M.blk, seg=14)
    gbox(-2, -6, 3, 1, -2, 7, K.mat('rt_ammo', '#4f5a33', 'paint'))                                          # ammunition box
    K.rod(gp(-0.5, -2.5, 7.0), gp(0.0, -1.5, 7.6), 0.5 * SG, M.brass, seg=6)                                   # the belt
    # small things: a field telephone box on the wall, a drum, jerry cans by the sandbags, a lamp on a post, boot-worn path
    bx(K, (33.6, 26.4, 4.0), (34.0, 28.4, 5.6), M.radio, bevel=0.04)
    drum(K, (42.0, 22.0, 1.0), M.rust, M.dk, r=0.95, h=2.8)
    jerrycans(K, M, [(3.2, 22.0), (4.6, 22.2), (6.0, 22.0)], alt=M.rust)
    for k in range(3): crate(K, M, (43.0 + (k % 2) * 0.4, 14.0 + k * 2.4, 1.0), (2.2, 2.0, 1.6 if k != 1 else 2.2), m=M.can if k == 1 else M.wd)
    bx(K, (14.0, 38.0, 0.98), (34.0, 46.0, 1.06), M.dirt2, bevel=0.15)
    stones(K, M, rnd, 10, 1, 1, 47, 47)
    return K.objs


DETAIL = {'ops': detail_ops, 'depot_rebels': detail_depot, 'tradedepot': detail_tradedepot, 'route26': detail_route}
