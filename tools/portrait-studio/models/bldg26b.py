"""Portrait studio, Phase 2.6 (agent B): the Soviet Priority 2 structures: Radar Dome, Service Depot, Helicopter Base, Airfield,
Advanced Power Plant.

Offline only, for HUD portraits: nothing here changes a battlefield asset. Each structure follows the game's own design,
read-only, on the game's voxel grid (one unit a voxel, 24 to a cell; x east, y south, z up), every part where the game puts it:
  - Radar Dome, Service Depot, Airfield: src/models.js, the Soviet STRUCTURES (dome, depot, airfield; radarDish, latticeV,
    panelBox, flatRoof, stripWin, starTop, starFront);
  - Helicopter Base: src/models.js STRUCTURES.helipad, its Soviet branch (the sandbagged fortress);
  - Advanced Power Plant: the game's Blender scene tools/blender/saved/refinery/apower_soviets.blend (apower_soviet.py),
    appended read-only by studio.py as the Soviet Power Plant is, with detail added here.
Then the weathered finish of buildings.make_mat and the family detail of the approved Soviet Barracks, War Factory and SAM
Site (models/bldg25b.py: precast panels, battered feet, red bands, slit windows, sandbags, banded stacks).

The view: like bldg24 / bldg25a / bldg25b, each root is mirrored in y (root.scale.y = -1), so the studio's camera sees the faces
the battlefield shows: the south (+y) face on the left, the east (+x) face on the right. Painted markings on the ground are
drawn in the game's own coordinates (top_decal); wall markings are flipped for the mirror (mdecal). No text, no real insignia.
"""
import math, random
import bpy, bmesh
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw, ImageFilter
from buildings import Kit, make_mat, lin, hazard_rgba, star_rgba
from bldg24 import (mirror, common_mats, railing, ladder, lampbox, drum, sandbag, sandbag_ring, bolt_row, cable, pipe_run, stripes,
                    sheet, sphere, torus, glow, named, hide, tank, handwheel)
from bldg25b import bx, khull, batter, precast, slit, merlons, concertina, banner_img, chevrons
from bldg25a import mdecal, formwork, point_light, frustum, window, panels


# ---- shared ------------------------------------------------------------------------------------------------------------
def sov_mats(K, p):
    """The Soviet family's materials (as bldg25b's barracks and factory): precast concrete in three tones, the core, the
    battered foot, the slab, the cap, tar, the side's red, olive steel, glass."""
    M = common_mats(K)
    M.conc = [K.mat(p + '_c1', '#8a867b', 'wall', k_age=1.9), K.mat(p + '_c2', '#817d75', 'wall', k_age=2.1), K.mat(p + '_c3', '#8f8a80', 'wall', k_age=1.8)]
    M.core = K.mat(p + '_core', '#5e5b54', 'wall'); M.bat = K.mat(p + '_bat', '#6d6a62', 'wall', k_age=1.6)
    M.slab = K.mat(p + '_slab', '#7d786e', 'ground'); M.cap = K.mat(p + '_cap', '#77736a', 'wall', k_age=1.5)
    M.tar = K.mat(p + '_tar', '#2b2a28', 'ground'); M.joint = K.mat(p + '_joint', '#3a3833', 'ground')
    M.red = K.mat(p + '_red', '#ad3128', 'paint', is_team=True); M.rdark = K.mat(p + '_rdark', '#781d18', 'paint', is_team=True)
    M.rlight = K.mat(p + '_rlight', '#dd6c5c', 'paint', is_team=True)
    M.white = K.mat(p + '_white', '#d8d4c8', 'paint'); M.oliv = K.mat(p + '_olive', '#56603b', 'paint'); M.olivd = K.mat(p + '_oliveD', '#414a2c', 'paint')
    M.gl = K.mat(p + '_glass', '#1f2a30', 'glass'); M.gold = K.mat(p + '_gold', '#d9b25a', 'paint')
    M.lit = glow(K.mat(p + '_lit', '#3a3024', 'ground'), '#ffc070', 0.6)
    return M


def top_decal(K, img, name, cx, cy, z, w, h):
    """A marking painted on a flat top, drawn in the game's coordinates (image x east, y south), w x h units."""
    return K.decal(img.transpose(Image.FLIP_TOP_BOTTOM), name, (cx, cy, z), (0, 0, 1), h, aspect=w / h, rough=0.8)


def slab_grid(K, x0, y0, x1, y1, z0, z1, mats, step=8.0, gap=0.16, seed=1, skip=None):
    """A pad of cast concrete slabs `step` square, each its own tone, with sunk joints between them."""
    rnd = random.Random(seed)
    bx(K, (x0, y0, z0), (x1, y1, z1 - 0.12), K.mat('sg_under', '#3c3a35', 'ground'), bevel=0.1)
    nx, ny = max(1, round((x1 - x0) / step)), max(1, round((y1 - y0) / step))
    for i in range(nx):
        for j in range(ny):
            a, b = x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny
            c, d = x0 + (x1 - x0) * (i + 1) / nx, y0 + (y1 - y0) * (j + 1) / ny
            if skip and skip((a + c) / 2, (b + d) / 2): continue
            bx(K, (a + gap / 2, b + gap / 2, z1 - 0.2), (c - gap / 2, d - gap / 2, z1 + rnd.uniform(-0.02, 0.02)), mats[rnd.randrange(len(mats))], bevel=0.08)


def prism(K, pts2, a0, a1, m, axis='Y', bevel=0.12, name='prism'):
    """A solid from a 2-D outline (u, z) swept along `axis` from a0 to a1 (axis 'Y': u is x; 'X': u is y). The outline may be
    concave (an arch with a doorway cut out of its foot)."""
    bm = bmesh.new()
    P = (lambda u, z, a: (u, a, z)) if axis == 'Y' else (lambda u, z, a: (a, u, z))
    A = [bm.verts.new(P(u, z, a0)) for u, z in pts2]; Bv = [bm.verts.new(P(u, z, a1)) for u, z in pts2]
    bm.faces.new(A); bm.faces.new(list(reversed(Bv)))
    n = len(pts2)
    for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], Bv[(i + 1) % n], Bv[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K._obj(bm, name, m, bevel)


def camo(m, cols, scale=0.09, top=0.25):
    """Painted camouflage over a make_mat material: blotches of the colours (noise thresholds), on faces turned upward."""
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']; src = b.inputs['Base Color'].links[0].from_socket
    geo = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Normal'], sep.inputs[0])
    up = N.new('ShaderNodeMapRange'); up.inputs['From Min'].default_value = top - 0.12; up.inputs['From Max'].default_value = top + 0.12
    L.new(sep.outputs['Z'], up.inputs['Value'])
    for k, c in enumerate(cols):
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = scale * (1 + 0.3 * k); nz.inputs['Detail'].default_value = 3
        nz.inputs['Roughness'].default_value = 0.5; nz.noise_dimensions = '4D'; nz.inputs['W'].default_value = k * 7.3
        L.new(geo.outputs['Position'], nz.inputs['Vector'])
        th = N.new('ShaderNodeMapRange'); th.inputs['From Min'].default_value = 0.52; th.inputs['From Max'].default_value = 0.55
        L.new(nz.outputs['Fac'], th.inputs['Value'])
        f = N.new('ShaderNodeMath'); f.operation = 'MULTIPLY'; L.new(th.outputs['Result'], f.inputs[0]); L.new(up.outputs['Result'], f.inputs[1])
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; L.new(f.outputs[0], mx.inputs['Factor'])
        L.new(src, mx.inputs['A']); mx.inputs['B'].default_value = (*c, 1); src = mx.outputs['Result']
    L.new(src, b.inputs['Base Color'])
    return m


def grid_mat(name, reps, col='#4a4f4d', bars=0.32):
    """Steel mesh (an antenna's reflector): a square grid of bars, the gaps open (alpha), reps = (u, v) repeats."""
    n = 64; im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im); w = max(1, round(n * bars / 2))
    rgb = tuple(int(col[i:i + 2], 16) for i in (1, 3, 5))
    d.rectangle((0, 0, n - 1, w - 1), fill=rgb + (255,)); d.rectangle((0, 0, w - 1, n - 1), fill=rgb + (255,))
    img = bpy.data.images.new(name, n, n, alpha=True); img.pixels = [v / 255 for p in im.transpose(1).getdata() for v in p]
    m = bpy.data.materials.new(name); m.use_nodes = True; m.blend_method = 'HASHED'
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']; t = N.new('ShaderNodeTexImage'); t.image = img; t.interpolation = 'Closest'
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (reps[0], reps[1], 1.0)
    L.new(tc.outputs['UV'], mp.inputs['Vector']); L.new(mp.outputs['Vector'], t.inputs['Vector'])
    L.new(t.outputs['Color'], b.inputs['Base Color']); L.new(t.outputs['Alpha'], b.inputs['Alpha'])
    b.inputs['Metallic'].default_value = 0.7; b.inputs['Roughness'].default_value = 0.5
    return m


def lattice(K, x, y, w, z0, z1, mats, step=3.0, band=4.0, w_top=None):
    """A square lattice mast (latticeV): four legs w apart (tapering to w_top), rings every `step`, cross-bracing on each face,
    the legs painted in bands of `band` alternating through mats."""
    w_top = w if w_top is None else w_top
    def corner(z, sx, sy):
        k = (z - z0) / (z1 - z0); ww = w + (w_top - w) * k
        return Vector((x + w / 2 + sx * ww / 2, y + w / 2 + sy * ww / 2, z))
    cs = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    zs = [z0 + k * step for k in range(int((z1 - z0) / step) + 1)]
    if zs[-1] < z1 - 0.01: zs.append(z1)
    for sx, sy in cs:
        z = z0
        while z < z1 - 0.01:
            za = min(z1, (math.floor((z - z0) / band) + 1) * band + z0); m = mats[int((z - z0) / band + 1e-6) % len(mats)]
            K.rod(corner(z, sx, sy), corner(za, sx, sy), 0.16, m, seg=6); z = za
    for i, z in enumerate(zs):
        for k in range(4):
            a, b = cs[k], cs[(k + 1) % 4]
            K.rod(corner(z, *a), corner(z, *b), 0.08, K.mats.get('lat_ring') or mats[-1], seg=5)
            if i + 1 < len(zs):
                zb = zs[i + 1]
                if i % 2: K.rod(corner(z, *a), corner(zb, *b), 0.06, mats[-1], seg=4)
                else: K.rod(corner(z, *b), corner(zb, *a), 0.06, mats[-1], seg=4)


def flag_sheet(K, x, y, z_top, L, H, m, along=1.0, seed=1, name='flag'):
    """A cloth flag along x from a pole at (x, y), rippling (a sheet), top edge at z_top."""
    rnd = random.Random(seed); ph = rnd.uniform(0, 3)
    rows = []
    for j in range(7):
        z = z_top - H * j / 6; row = []
        for i in range(13):
            t = i / 12; row.append((x + along * L * t, y + math.sin(t * 7.0 + ph + j * 0.15) * 0.45 * t, z - 0.5 * t * t))
        rows.append(row)
    return sheet(K, rows, m, name=name)


def warn_lamp(K, c, M, r=0.32):
    sphere(K, c, r, M.avn, seg=12, rings=6); K.cyl((c[0], c[1], c[2] - r - 0.1), r * 0.8, 0.25, M.dark, 'Z', seg=10, bevel=0)


def crate(K, x, y, z, sx, sy, sz, m, band):
    """An ammunition / parts crate: the box, end battens and a lid lip."""
    bx(K, (x, y, z), (x + sx, y + sy, z + sz), m, bevel=0.06)
    for t in (0.12, 0.88): bx(K, (x + sx * t - 0.15, y - 0.05, z), (x + sx * t + 0.15, y + sy + 0.05, z + sz + 0.04), band, bevel=0.02)
    bx(K, (x - 0.05, y - 0.05, z + sz - 0.25), (x + sx + 0.05, y + sy + 0.05, z + sz + 0.02), band, bevel=0.02)


def red_parapet(K, M, x0, y0, x1, y1, z, h=1.0, w=0.8):
    """The flat roof's parapet (flatRoof): a concrete upstand capped in the side's colour, a dark band under it on the front."""
    for (a, b) in (((x0, y0), (x1, y0 + w)), ((x0, y1 - w), (x1, y1)), ((x0, y0), (x0 + w, y1)), ((x1 - w, y0), (x1, y1))):
        bx(K, (a[0], a[1], z), (b[0], b[1], z + h), M.cap, bevel=0.08)
        bx(K, (a[0] - 0.08, a[1] - 0.08, z + h), (b[0] + 0.08, b[1] + 0.08, z + h + 0.35), M.red, bevel=0.06)


# ======================================================================================================================
# 1. Radar Dome (Soviet: STRUCTURES dome): the pad 48 x 48. A precast bunker x 4..44, y 14..44, 12 high, flat roof with the red
# parapet (z 12..14), strip windows on the south face x 6..26 (z 6..8), the olive door x 30..38 (z 1..9); the pedestal at
# (22, 28) z 13..18, the curved mesh antenna on it (radarDish: 33 wide, 15 high, curved back 7.5 at its ends, the feed horn's
# boom 11 out from the pivot); the banded lattice mast at (38..40, 16..18) z 13..42 with the red light at 43. The dish turns in
# battle; the portrait shows it turned three-quarters to the viewer (its face to the south) so the reflector reads.
# ======================================================================================================================
def detail_dome(root, objs, yaw=math.pi - 0.1):
    mirror(root); K = Kit(root, 'soviets'); M = sov_mats(K, 'rd')
    # the pad: cast slabs, a darker apron before the door
    slab_grid(K, 0, 0, 48, 48, 0.0, 1.0, [M.slab, K.mat('rd_slab2', '#76716a', 'ground'), K.mat('rd_slab3', '#827d72', 'ground')], step=12.0, seed=4)
    bx(K, (28.5, 44.5, 0.98), (39.5, 48.0, 1.06), K.mat('rd_apron', '#5f5b52', 'ground'), bevel=0.05)
    # the bunker: battered foot, precast panels, the dark-red band under the roof, the roof slab, tar, the red parapet
    batter(K, 4, 14, 44, 44, 1.0, 4.0, 1.8, M.bat)
    precast(K, 4, 14, 44, 44, 1.0, 10.6, M.core, M.conc, px=8.0, pz=4.8, holes=[('S', 29.5, 38.5, 0, 10), ('S', 5.5, 26.5, 5.2, 8.8)], seed=21)
    bx(K, (4.0, 14.0, 10.6), (44.5, 44.5, 12.0), M.rdark, bevel=0.08)
    bx(K, (3.9, 44.45, 10.9), (44.6, 44.7, 11.8), M.red, bevel=0.04); bx(K, (44.45, 13.9, 10.9), (44.7, 44.6, 11.8), M.red, bevel=0.04)
    bx(K, (3.2, 13.2, 12.0), (45.0, 45.0, 13.0), M.cap, bevel=0.18)
    bx(K, (4.2, 14.2, 13.0), (44.0, 44.0, 13.12), M.tar, bevel=0.03)
    for k in (26.0, 38.0): bx(K, (4.6, k - 0.08, 13.1), (43.6, k + 0.08, 13.16), M.joint, bevel=0)
    for k in (16.0, 28.0): bx(K, (k - 0.08, 14.6, 13.1), (k + 0.08, 43.6, 13.16), M.joint, bevel=0)
    red_parapet(K, M, 3.2, 13.2, 45.0, 45.0, 13.0, h=0.9, w=0.7)
    # the strip windows (stripWin: glazing, mullions every 4, a concrete sill and hood), lit faintly from inside
    bx(K, (5.5, 43.7, 5.2), (26.5, 44.2, 8.8), M.gl, bevel=0); bx(K, (5.8, 43.5, 5.4), (26.2, 43.6, 8.6), M.lit, bevel=0)
    for x in [5.5 + k * 3.0 for k in range(8)]: bx(K, (x - 0.16, 44.0, 5.2), (x + 0.16, 44.55, 8.8), M.dark, bevel=0.02)
    bx(K, (5.5, 44.0, 7.6), (26.5, 44.4, 7.8), M.dark, bevel=0)
    bx(K, (5.0, 44.0, 4.7), (27.0, 45.0, 5.2), M.cap, bevel=0.05); bx(K, (5.2, 44.0, 8.8), (26.8, 44.9, 9.3), M.cap, bevel=0.05)
    # the door: an olive armoured leaf in its recess, ribs and rivets, hinges, a hazard sill, a hood and lamp, two steps
    bx(K, (29.5, 43.5, 1.0), (38.5, 44.0, 10.0), M.olivd, bevel=0.05)
    bx(K, (30.0, 43.9, 1.1), (38.0, 44.35, 9.0), M.oliv, bevel=0.06)
    for z in (2.6, 4.6, 6.6): bx(K, (30.3, 44.3, z - 0.2), (37.7, 44.55, z + 0.2), M.olivd, bevel=0.03)
    bolt_row(K, (30.4, 44.45, 8.5), (37.6, 44.45, 8.5), 9, M.dark, r=0.12)
    for z in (2.5, 7.4): bx(K, (37.7, 44.2, z - 0.5), (38.3, 44.6, z + 0.5), M.dark, bevel=0.03)
    K.box((31.0, 44.6, 5.0), (0.25, 0.4, 1.6), M.galv, bevel=0.02)
    stripes(K, (34.0, 44.8, 1.06), (8.6, 1.4, 0.08), 0.0, M.yel, M.blk, n=8)
    for k in range(2): bx(K, (29.0, 44.6 + k * 0.9, 1.0), (39.0, 45.6 + k * 0.9, 1.0 + (2 - k) * 0.35), M.cap, bevel=0.04)
    bx(K, (28.6, 43.4, 10.0), (39.4, 46.0, 11.0), M.cap, bevel=0.12)
    lampbox(K, (34.0, 46.0, 10.8), (0, 1, 0), M.dark, M.lamp, 0.8)
    # the east face: a cable riser to the mast, junction boxes, the air-conditioning plant, a caged ladder to the roof
    for y in (18.0, 21.0): bx(K, (44.5, y - 0.9, 4.0), (45.5, y + 0.9, 6.6), M.green, bevel=0.05)
    K.rod((45.0, 18.0, 6.6), (45.0, 18.0, 12.6), 0.18, M.dark); K.rod((45.0, 21.0, 6.6), (45.0, 21.0, 11.0), 0.14, M.dark)
    K.rod((45.0, 21.0, 11.0), (45.0, 18.3, 12.6), 0.14, M.dark)
    for y0 in (26.0, 32.0):
        bx(K, (44.7, y0, 1.0), (47.4, y0 + 4.6, 4.4), M.steel, bevel=0.08)
        for k in range(6): bx(K, (47.35, y0 + 0.4 + k * 0.7, 1.5), (47.5, y0 + 0.75 + k * 0.7, 4.0), M.dark, bevel=0)
        K.cyl((46.0, y0 + 2.3, 4.6), 1.4, 0.4, M.dark, 'Z', seg=24, bevel=0)
        for k in range(4): K.box((46.0, y0 + 2.3, 4.85), (2.4, 0.14, 0.08), M.galv, rz=k * math.pi / 4, bevel=0)
    ladder(K, (45.2, 40.0, 1.0), (45.2, 40.0, 14.4), M.dark, w=1.0, normal=(1, 0, 0), cage=True)
    lampbox(K, (44.6, 30.0, 9.6), (1, 0, 0), M.dark, M.lamp, 0.8)
    mdecal(K, hazard_rgba(), 'rd_haz', (44.62, 19.5, 8.2), (1, 0, 0), 1.3)
    for (x, y) in ((44.85, 44.85), (44.85, 14.6)): K.rod((x, y, 12.0), (x, y, 1.2), 0.3, M.steel); K.box((x, y, 1.3), (0.9, 0.9, 0.4), M.steel, bevel=0.05)
    # the pedestal: a concrete plinth on the roof, the steel drum with its slewing ring, cable conduits
    frustum(K, (17.0, 23.0, 27.0, 33.0), (18.4, 24.4, 25.6, 31.6), 13.1, 14.6, M.cap)
    K.cyl((22.0, 28.0, 16.0), 3.0, 2.8, M.steel, 'Z', seg=40)
    for z in (15.1, 16.9): K.cyl((22.0, 28.0, z), 3.08, 0.18, M.dark, 'Z', seg=40, bevel=0)
    K.cyl((22.0, 28.0, 17.7), 3.4, 0.6, M.dark, 'Z', seg=40)
    bolt_row(K, (19.0, 30.6, 15.5), (25.0, 30.6, 15.5), 5, M.galv, r=0.1)
    bx(K, (24.6, 26.6, 14.6), (26.0, 29.4, 16.4), M.green, bevel=0.04)
    # a cable tray on stands from the pedestal to the mast, an equipment cabin with louvres on the roof
    for (a, b) in (((26.0, 28.0), (32.0, 28.0)), ((32.0, 28.0), (32.0, 17.0)), ((32.0, 17.0), (36.6, 17.0))):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); rz = math.atan2(b[1] - a[1], b[0] - a[0])
        K.box(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 14.0), (L + 0.6, 0.9, 0.25), M.galv, rz=rz, bevel=0.02)
        for k in range(int(L / 2.5) + 1):
            q = (a[0] + (b[0] - a[0]) * k / max(1, int(L / 2.5)), a[1] + (b[1] - a[1]) * k / max(1, int(L / 2.5))); K.box((q[0], q[1], 13.5), (0.2, 0.2, 0.8), M.dark, bevel=0)
    bx(K, (30.0, 34.0, 13.1), (37.0, 40.0, 16.6), M.conc[1], bevel=0.1); bx(K, (29.7, 33.7, 16.6), (37.3, 40.3, 17.0), M.cap, bevel=0.06)
    for k in range(5): bx(K, (37.0, 35.0 + k * 0.9, 14.0), (37.25, 35.6 + k * 0.9, 15.8), M.dark, bevel=0)
    bx(K, (31.0, 39.95, 13.1), (33.6, 40.3, 16.0), M.oliv, bevel=0.03)
    # the antenna: the curved reflector (a steel mesh between a frame of chords and ribs), its back truss to the turntable,
    # the feed horn on its boom
    F = Matrix.Translation((22.0, 28.0, 18.0)) @ Matrix.Rotation(yaw, 4, 'Z')
    def P(dx, dy, dz): return tuple(F @ Vector((dx, dy, dz)))
    def cy_(dx): return -3.0 - dx * dx / 34.0
    us = [-16.5 + 33.0 * k / 22 for k in range(23)]; vs = [0.6 + 14.0 * k / 8 for k in range(9)]
    sheet(K, [[P(u, cy_(u), v) for u in us] for v in vs], K.mat('rd_plate', '#5d6260', 'metal'), name='reflector')
    sheet(K, [[P(u, cy_(u) - 0.04, v) for u in us] for v in vs], grid_mat('rd_mesh2', (33, 15), col='#3a3e3c', bars=0.14), name='reflector2')
    rib = K.mat('rd_rib', '#6a6f6c', 'metal'); ribd = K.mat('rd_ribd', '#454a48', 'metal')
    for v in (0.6, 7.6, 14.6):
        for a, b in zip(us, us[1:]): K.rod(P(a, cy_(a) - 0.1, v), P(b, cy_(b) - 0.1, v), 0.16 if v != 7.6 else 0.12, rib, seg=6)
    for u in us[::2]: K.rod(P(u, cy_(u) - 0.12, 0.6), P(u, cy_(u) - 0.12, 14.6), 0.11, rib, seg=6)
    for u in (-16.0, -8.0, 0.0, 8.0, 16.0):
        for v in (1.0, 7.6, 14.2): K.rod(P(u, cy_(u) - 0.2, v), P(0.0, 1.2, 4.0), 0.1, ribd, seg=5)
    K.rod(P(0.0, 1.2, 0.0), P(0.0, 1.2, 8.0), 0.35, ribd, seg=10)
    K.box(P(0.0, 1.3, 2.2), (3.0, 2.4, 2.4), ribd, rz=yaw, bevel=0.1)
    K.box(P(0.0, -5.5 - 1.0, 7.0), (0.9, 11.0, 0.9), M.steel, rz=yaw, bevel=0.06)
    for s in (-1, 1): K.rod(P(s * 4.0, cy_(4.0) - 0.2, 4.0), P(0.0, -10.0, 6.6), 0.08, ribd, seg=5); K.rod(P(s * 4.0, cy_(4.0) - 0.2, 11.0), P(0.0, -10.0, 7.4), 0.08, ribd, seg=5)
    K.box(P(0.0, -11.6, 7.0), (1.6, 1.4, 1.6), M.dark, rz=yaw, bevel=0.1)
    K.box(P(0.0, -12.4, 7.0), (2.2, 0.4, 1.0), ribd, rz=yaw, bevel=0.04)
    # the lattice mast (banded in the side's colour and white), its platform, dipoles and the red light; guy cables
    K.mats['lat_ring'] = M.dark
    bx(K, (36.6, 14.6, 13.0), (41.4, 19.4, 14.2), M.cap, bevel=0.1)
    lattice(K, 37.6, 15.6, 2.8, 14.2, 42.0, [M.red, M.white], step=2.4, band=4.0, w_top=1.8)
    bx(K, (37.3, 15.3, 36.0), (40.7, 18.7, 36.2), M.dark, bevel=0.02); railing(K, [(37.3, 15.3), (40.7, 15.3), (40.7, 18.7), (37.3, 18.7)], 36.2, M.dark, h=0.9, post=0.06, step=1.7, closed=True)
    for (z, a) in ((32.0, 0.0), (28.0, 1.57)):
        K.rod((39.0 - 2.2 * math.cos(a), 17.0 - 2.2 * math.sin(a), z), (39.0 + 2.2 * math.cos(a), 17.0 + 2.2 * math.sin(a), z), 0.08, M.galv, seg=5)
    K.rod((39.0, 17.0, 42.0), (39.0, 17.0, 44.6), 0.1, M.galv, seg=6)
    warn_lamp(K, (39.0, 17.0, 43.0), M); warn_lamp(K, (40.4, 18.4, 36.6), M, r=0.22)
    for (gx, gy) in ((32.0, 15.0), (43.6, 22.0)): cable(K, [(39.0, 17.0, 34.0), (gx, gy, 13.3)], 0.04, M.dark, sag=0.15, n=4)
    # roof: a louvred vent, a hatch, lightning rods
    bx(K, (8.0, 36.0, 13.1), (12.0, 40.0, 15.0), M.steel, bevel=0.08)
    for k in range(5): bx(K, (8.3, 36.3 + k * 0.75, 14.0), (11.7, 36.7 + k * 0.75, 14.5), M.dark, bevel=0)
    bx(K, (7.7, 35.7, 15.0), (12.3, 40.3, 15.3), M.dark, bevel=0.04)
    bx(K, (16.0, 38.0, 13.1), (19.0, 41.0, 13.7), M.steel, bevel=0.06)
    for (x, y) in ((4.6, 43.6), (43.6, 14.6)): K.cyl((x, y, 15.6), 0.07, 2.6, M.copper, 'Z', seg=6, bevel=0)
    # sandbags by the door, drums, a crate, a fire point; lamp posts on the pad
    sandbag_ring(K, [(40.0, 46.6), (46.6, 46.6), (46.6, 44.0)], 1.0, 3, M.sand, M.sand2, l=1.8, w=1.2, h=0.78, seed=5)
    drum(K, (2.4, 45.0, 1.0), M.rdark, M.dark, r=0.85, h=2.5); drum(K, (2.2, 42.6, 1.0), M.oliv, M.dark, r=0.85, h=2.5)
    crate(K, 6.0, 45.2, 1.0, 2.6, 1.6, 1.2, M.oliv, M.olivd)
    bx(K, (46.0, 8.0, 1.0), (47.2, 11.0, 4.4), M.red, bevel=0.05)
    for (x, y) in ((2.0, 2.0), (46.0, 2.0)): K.rod((x, y, 1.0), (x, y, 9.0), 0.16, M.dark); lampbox(K, (x, y, 9.0), (0, 1, 0), M.dark, M.lamp, 0.7)
    return K.objs


# ======================================================================================================================
# 2. Service Depot (Soviet: STRUCTURES depot): the pad 72 x 48. An olive barrel-vaulted workshop x 14..58 (the vault rising
# 0.95 sqrt(22^2 - (x - 36)^2) from the ground, its ribs every 5 along y 2..40), its concrete front gable at y 39..40 with the
# door x 24..48 (z 1..15) open on the workshop, hazard jambs x 21..24 and 48..51, the star over the door at z 18.5; the red
# gantry before the door (legs x 18..20 and 54..56 at y 40..42 to 28, the beam y 40..43 z 28..30, the hook block x 34..38
# z 20..22); the parts store x 2..12, y 4..20 (9 high, flat roof); crates at (3, 24), (3, 31), (8, 27); the olive fuel tank at
# (65, 12) r 5 to 14 with its red band; the control booth x 62..70, y 26..40 (12 high, a window on the south face, the red
# light on the roof at (66, 33)).
# ======================================================================================================================
def detail_depot(root, objs):
    mirror(root); K = Kit(root, 'soviets'); M = sov_mats(K, 'dp')
    slabs = [M.slab, K.mat('dp_slab2', '#76716a', 'ground'), K.mat('dp_slab3', '#827d72', 'ground')]
    slab_grid(K, 0, 0, 72, 48, 0.0, 1.0, slabs, step=12.0, seed=7)
    # the service bay before the door: a darker pad with yellow guide lines, tyre marks and oil stains, the drain
    bay = K.mat('dp_bay', '#55524b', 'ground')
    bx(K, (21.0, 40.5, 0.98), (51.0, 48.0, 1.06), bay, bevel=0.05)
    for x in (24.6, 47.4): bx(K, (x - 0.2, 41.0, 1.06), (x + 0.2, 47.8, 1.09), M.yel, bevel=0)
    for x in (29.0, 33.5, 38.5, 43.0): bx(K, (x - 1.1, 41.0, 1.06), (x + 1.1, 47.9, 1.08), K.mat('dp_tyre', '#3e3a33', 'ground'), bevel=0)
    for (x, y, r) in ((31.0, 44.0, 1.4), (40.0, 46.0, 1.0), (36.5, 42.6, 0.8)): K.cyl((x, y, 1.075), r, 0.02, K.mat('dp_oil', '#24211d', 'ground'), 'Z', seg=20, bevel=0)
    bx(K, (26.0, 47.0, 1.06), (46.0, 47.6, 1.1), M.dark, bevel=0)
    for x in range(27, 46, 1): bx(K, (x - 0.06, 47.0, 1.1), (x + 0.06, 47.6, 1.12), M.galv, bevel=0)
    # the barrel vault: corrugated olive sheet on arched ribs, a dark lining, the ridge vents and a skylight strip
    def hz(x): return 1.0 + 0.95 * math.sqrt(max(0.0, 22.0 * 22.0 - (x - 36.0) ** 2))
    xs = [14.0 + 44.0 * k / 36 for k in range(37)]
    vault = make_mat(lin('#56603b'), 'dp_vault', 'paint', corrugate='Y', k_age=1.8); vault2 = make_mat(lin('#4e5736'), 'dp_vault2', 'paint', corrugate='Y', k_age=2.0)
    for k in range(8):
        y0, y1 = 2.0 + k * 4.75, 2.0 + (k + 1) * 4.75
        sheet(K, [[(x, y, hz(x)) for x in xs] for y in (y0, y1)], vault if k % 2 == 0 else vault2, name='vault')
    sheet(K, [[(x, y, hz(x) - 0.3) for x in xs] for y in (40.0, 2.0)], K.mat('dp_vin', '#24221e', 'metal'), name='vault_in')
    for y in [2.0 + 5.0 * k for k in range(8)] + [39.6]:
        for a, b in zip(xs, xs[1:]): K.rod((a, y, hz(a) + 0.1), (b, y, hz(b) + 0.1), 0.22, M.olivd, seg=8)
    for x in (14.4, 57.6):
        bx(K, (x - 0.8, 2.0, 1.0), (x + 0.8, 40.0, 2.4), M.cap, bevel=0.1)
    for k in range(4):
        y0 = 6.0 + k * 8.5; K.cyl((36.0, y0 + 2.0, hz(36.0) + 0.7), 1.0, 1.4, M.steel, 'Z', seg=16); K.cyl((36.0, y0 + 2.0, hz(36.0) + 1.6), 1.5, 0.5, M.dark, 'Z', seg=16, r2=0.6)
    for x in (27.0, 45.0):
        for k in range(3):
            y0 = 7.0 + k * 11.0; z0 = hz(x)
            bx(K, (x - 1.4, y0, z0 - 0.1), (x + 1.4, y0 + 6.0, z0 + 0.35), M.gl, bevel=0.03, rz=0.0)
    # the front gable: concrete, panel joints, the door opening, a hood over the door, the star, lamps
    gw = formwork(make_mat(lin('#8a867b'), 'dp_gable', 'wall', k_age=1.9), step=1.2, darken=0.2, depth=0.3)
    arch = [(x, hz(x) + 0.4) for x in reversed(xs)]
    pts = [(48.0, 1.0), (58.6, 1.0)] + [(58.6, 2.2)] + arch[1:-1] + [(13.4, 2.2), (13.4, 1.0), (24.0, 1.0), (24.0, 15.0), (48.0, 15.0)]
    prism(K, pts, 38.6, 40.6, gw, axis='Y', name='gable')
    prism(K, [(14.0, 1.0), (58.0, 1.0)] + [(x, hz(x)) for x in reversed(xs)][1:-1], 1.4, 2.4, gw, axis='Y', name='gable_n')
    for x in (19.0, 30.0, 42.0, 53.0):
        top = hz(x) - 0.6
        if not (23.5 < x < 48.5): bx(K, (x - 0.08, 40.55, 1.2), (x + 0.08, 40.7, top), M.joint, bevel=0)
        else: bx(K, (x - 0.08, 40.55, 15.2), (x + 0.08, 40.7, top), M.joint, bevel=0)
    bx(K, (23.0, 38.4, 15.0), (49.0, 41.0, 16.4), M.steel, bevel=0.08)
    bolt_row(K, (23.6, 41.05, 15.7), (48.4, 41.05, 15.7), 16, M.dark, r=0.13)
    mdecal(K, star_rgba(), 'dp_star', (36.0, 40.66, 18.8), (0, 1, 0), 6.0)
    torus(K, (36.0, 40.62, 18.8), 3.2, 0.12, M.dark, seg=40, rseg=6, F=Matrix.Translation((36.0, 40.62, 18.8)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((-36.0, -40.62, -18.8)))
    for x in (17.0, 55.0): lampbox(K, (x, 40.6, 12.0), (0, 1, 0), M.dark, M.lamp, 0.85)
    # the hazard jambs, the roller-door's guides and the rolled-up door drum under the lintel
    for x0 in (21.0, 48.0):
        bx(K, (x0, 38.4, 1.0), (x0 + 3.0, 41.2, 15.0), M.yel, bevel=0.08)
        mdecal(K, chevrons(256, k=8), 'dp_jamb', (x0 + 1.5, 41.22, 8.0), (0, 1, 0), 14.0, aspect=3.0 / 14.0)
        xin = 24.0 if x0 < 30 else 48.0
        mdecal(K, chevrons(256, k=8), 'dp_jamb2', (xin + (-0.02 if x0 < 30 else 0.02), 39.8, 8.0), (1 if x0 < 30 else -1, 0, 0), 14.0, aspect=2.8 / 14.0)
    K.cyl((36.0, 39.2, 14.2), 0.8, 24.0, M.olivd, 'X', seg=20)
    bx(K, (24.0, 39.3, 13.2), (48.0, 39.5, 13.8), M.oliv, bevel=0.02)
    # inside: the dim workshop, a lift with its rails, a bench, a hoist, a warm work light
    bx(K, (14.5, 2.5, 1.0), (57.5, 38.6, 1.1), K.mat('dp_floor', '#2c2a26', 'ground'), bevel=0)
    for x in (31.0, 41.0):
        bx(K, (x - 1.0, 18.0, 1.1), (x + 1.0, 36.0, 2.4), M.yel, bevel=0.05); bx(K, (x - 1.2, 18.0, 2.4), (x + 1.2, 36.0, 2.6), M.dark, bevel=0.03)
    for x in (28.0, 44.0):
        K.rod((x, 34.0, 1.1), (x, 34.0, 4.6), 0.25, M.yel)
    bx(K, (49.0, 30.0, 1.1), (54.0, 33.0, 4.0), M.oliv, bevel=0.04); bx(K, (48.8, 29.8, 4.0), (54.2, 33.2, 4.3), M.dark, bevel=0.02)
    K.rod((36.0, 34.0, hz(36.0) - 0.8), (36.0, 34.0, 9.0), 0.06, M.dark, seg=5); bx(K, (35.4, 33.4, 7.6), (36.6, 34.6, 9.0), M.yel, bevel=0.05)
    bx(K, (24.5, 3.0, 1.1), (47.5, 3.6, 12.0), K.mat('dp_back', '#3a3a34', 'wall'), bevel=0)
    for x in (30.0, 42.0):
        K.cyl((x, 30.0, 13.0), 0.5, 0.3, M.dark, 'Z', seg=12, bevel=0); K.cyl((x, 30.0, 12.8), 0.42, 0.1, M.lamp, 'Z', seg=12, bevel=0)
        point_light(K, (x, 30.0, 12.0), 260.0, '#ffc888', 0.6)
    # the gantry: I-section legs with knee braces, the red box beam with stiffeners and bolts, the trolley, the hoist and hook
    for x in (18.0, 54.0):
        bx(K, (x, 40.6, 1.0), (x + 2.0, 41.4, 28.0), M.steel, bevel=0.05)
        for dy in (40.0, 41.6): bx(K, (x - 0.1, dy, 1.0), (x + 2.1, dy + 0.4, 28.0), M.steel, bevel=0.04)
        bx(K, (x - 1.0, 39.4, 1.0), (x + 3.0, 42.6, 1.8), M.cap, bevel=0.1)
        bolt_row(K, (x - 0.6, 42.7, 1.5), (x + 2.6, 42.7, 1.5), 3, M.dark, r=0.12)
        sgn = 1 if x < 30 else -1
        K.rod((x + 1.0, 42.0, 23.0), (x + 1.0 + sgn * 5.0, 42.0, 28.0), 0.22, M.steel)
        bx(K, (x + 0.3, 42.0, 1.6), (x + 1.7, 42.3, 6.0), M.yel, bevel=0.02)
    bx(K, (17.0, 40.0, 28.0), (57.0, 43.0, 30.4), M.red, bevel=0.1)
    for x in range(19, 56, 3): bx(K, (x - 0.12, 42.95, 28.2), (x + 0.12, 43.2, 30.2), M.rdark, bevel=0)
    bolt_row(K, (17.6, 43.1, 28.4), (56.4, 43.1, 28.4), 26, M.dark, r=0.1); bolt_row(K, (17.6, 43.1, 30.0), (56.4, 43.1, 30.0), 26, M.dark, r=0.1)
    bx(K, (16.6, 39.6, 30.4), (57.4, 43.4, 30.7), M.dark, bevel=0.04)
    bx(K, (33.2, 39.6, 26.4), (38.8, 43.4, 28.0), M.dark, bevel=0.06)
    for x in (34.0, 38.0): K.cyl((x, 41.5, 27.0), 0.5, 4.2, M.steel, 'Y', seg=12)
    for dx in (-0.4, 0.4): K.rod((36.0 + dx, 41.5, 26.4), (36.0 + dx, 41.5, 22.2), 0.06, M.dark, seg=5)
    bx(K, (34.0, 40.2, 20.0), (38.0, 42.8, 22.2), M.yel, bevel=0.1)
    stripes(K, (36.0, 42.82, 21.1), (4.0, 0.06, 2.2), 0.0, M.yel, M.blk, n=6)
    torus(K, (36.0, 41.5, 18.8), 0.8, 0.22, M.dark, seg=20, rseg=8, F=Matrix.Translation((36.0, 41.5, 18.8)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-36.0, -41.5, -18.8)))
    K.rod((36.0, 41.5, 20.0), (36.0, 41.5, 19.5), 0.2, M.dark)
    bx(K, (19.6, 42.6, 6.0), (21.2, 43.6, 8.0), M.green, bevel=0.04)
    K.rod((20.4, 43.1, 8.0), (20.4, 43.1, 27.6), 0.1, M.dark, seg=6)
    # the parts store (panelBox, flatRoof): precast walls, a door and a window, the red parapet; an air vent
    batter(K, 2, 4, 12, 20, 1.0, 2.5, 1.0, M.bat)
    precast(K, 2, 4, 12, 20, 1.0, 8.6, M.core, M.conc, px=5.0, pz=3.8, holes=[('S', 5, 9.4, 0, 7.4), ('E', 9, 15, 4.5, 7.2)], seed=12)
    bx(K, (2.0, 4.0, 8.6), (12.5, 20.5, 9.4), M.rdark, bevel=0.06)
    bx(K, (1.6, 3.6, 9.4), (12.9, 20.9, 10.0), M.cap, bevel=0.1); red_parapet(K, M, 1.6, 3.6, 12.9, 20.9, 10.0, h=0.5, w=0.5)
    bx(K, (2.2, 3.8, 10.0), (12.3, 20.3, 10.1), M.tar, bevel=0)
    bx(K, (5.2, 19.9, 1.0), (9.2, 20.5, 7.2), M.oliv, bevel=0.05)
    for z in (2.6, 4.6): bx(K, (5.4, 20.4, z - 0.15), (9.0, 20.6, z + 0.15), M.olivd, bevel=0)
    K.box((8.6, 20.65, 4.0), (0.2, 0.3, 1.0), M.galv, bevel=0.02)
    bx(K, (4.6, 20.2, 7.2), (9.8, 21.6, 7.7), M.cap, bevel=0.05)
    window(K, (12.45, 12.0, 5.85), (1, 0, 0), 5.6, 2.5, M.gl, M.dark, sill=M.cap, mull=2, lit=M.lit)
    bx(K, (6.0, 8.0, 10.0), (8.5, 10.5, 11.3), M.steel, bevel=0.06); K.cyl((7.25, 9.25, 11.6), 0.9, 0.5, M.dark, 'Z', seg=16, r2=0.4)
    lampbox(K, (7.2, 20.5, 8.0), (0, 1, 0), M.dark, M.lamp, 0.7)
    # crates (the game's three), a pallet of tyres, track links, drums
    for (x, y, h) in ((3.0, 24.0, 4.0), (3.0, 31.0, 4.0), (8.0, 27.0, 4.0)):
        crate(K, x, y, 1.0, 4.0, 4.0, 2.2, M.oliv, M.olivd); crate(K, x + 0.3, y + 0.3, 3.2, 3.4, 3.4, 1.6, M.olivd, M.dark)
    for k, (x, y) in enumerate(((5.0, 38.0), (8.6, 38.4), (6.8, 41.6))):
        for j in range(3 if k < 2 else 2): torus(K, (x, y, 1.45 + j * 0.85), 1.25, 0.42, M.rub, seg=28, rseg=10)
    drum(K, (12.6, 43.0, 1.0), M.rdark, M.dark, r=0.85, h=2.5); drum(K, (14.6, 44.0, 1.0), M.oliv, M.dark, r=0.85, h=2.5); drum(K, (13.2, 45.6, 1.0), M.oliv, M.dark, r=0.85, h=2.5)
    for k in range(6): bx(K, (2.0 + k * 1.1, 44.5, 1.0), (2.9 + k * 1.1, 47.0, 1.35), M.dark, bevel=0.05)
    # the fuel tank: an olive vertical tank (r 5) with its red band, a domed top, a caged ladder, a walkway, pipes; a bund
    K.cyl((65.0, 12.0, 7.25), 5.0, 12.5, M.oliv, 'Z', seg=48)
    sphere(K, (65.0, 12.0, 13.5), 5.0, M.oliv, seg=48, rings=24, scale=(1, 1, 0.22))
    K.cyl((65.0, 12.0, 9.0), 5.05, 2.0, M.red, 'Z', seg=48, bevel=0)
    for z in (2.0, 5.0, 11.0): K.cyl((65.0, 12.0, z), 5.08, 0.18, M.olivd, 'Z', seg=48, bevel=0)
    bx(K, (58.6, 5.6, 1.0), (71.4, 18.4, 1.0 + 1.2), M.cap, bevel=0.1)
    bx(K, (59.4, 6.4, 1.0), (70.6, 17.6, 2.25), M.joint, bevel=0)
    a = 0.75; u = Vector((math.cos(a), math.sin(a), 0))
    ladder(K, tuple(Vector((65.0, 12.0, 2.2)) + u * 5.3), tuple(Vector((65.0, 12.0, 14.4)) + u * 5.3), M.dark, w=0.9, normal=tuple(u), cage=True)
    railing(K, [(65.0 + 3.6 * math.cos(t), 12.0 + 3.6 * math.sin(t)) for t in [0.0 + k * 0.4 for k in range(5)]], 14.5, M.dark, h=0.9, post=0.07, step=1.6)
    K.cyl((65.0, 12.0, 14.65), 0.6, 0.5, M.dark, 'Z', seg=12)
    pipe_run(K, [(69.6, 14.0, 2.2), (71.0, 15.4, 2.2), (71.0, 24.0, 2.2), (69.0, 24.0, 2.2)], 0.4, M.steel, flange=M.dark)
    handwheel(K, (71.6, 19.0, 2.2), 0.55, M.red, axis='X')
    mdecal(K, hazard_rgba(), 'dp_haz', (65.0 + 5.05 * math.cos(0.55), 12.0 + 5.05 * math.sin(0.55), 5.8), (math.cos(0.55), math.sin(0.55), 0), 1.6)
    # the control booth: precast, the window on the south face, a door on the east face, the roof beacon, an aerial
    batter(K, 62, 26, 70, 40, 1.0, 2.5, 1.0, M.bat)
    precast(K, 62, 26, 70, 40, 1.0, 11.0, M.core, M.conc, px=4.0, pz=5.0, holes=[('S', 62.5, 69.5, 5.5, 9.5), ('E', 31, 35, 0, 8)], seed=14)
    bx(K, (62.0, 26.0, 11.0), (70.5, 40.5, 11.8), M.rdark, bevel=0.06)
    bx(K, (61.6, 25.6, 11.8), (70.9, 40.9, 12.4), M.cap, bevel=0.1); red_parapet(K, M, 61.6, 25.6, 70.9, 40.9, 12.4, h=0.45, w=0.45)
    bx(K, (62.2, 26.2, 12.4), (70.3, 40.3, 12.5), M.tar, bevel=0)
    window(K, (66.0, 40.45, 7.6), (0, 1, 0), 6.6, 3.6, M.gl, M.dark, sill=M.cap, mull=2, lit=M.lit)
    bx(K, (70.0, 31.0, 1.0), (70.5, 35.0, 8.0), M.oliv, bevel=0.04); bx(K, (70.3, 30.6, 8.0), (71.6, 35.4, 8.4), M.dark, bevel=0.04)
    K.box((70.65, 34.2, 4.4), (0.3, 0.2, 1.0), M.galv, bevel=0.02)
    for k in range(2): bx(K, (70.5 + k * 0.6, 30.8, 1.0), (71.7, 35.2, 1.0 + (2 - k) * 0.4), M.cap, bevel=0.04)
    K.cyl((66.0, 33.0, 12.9), 0.55, 0.8, M.dark, 'Z', seg=12); sphere(K, (66.0, 33.0, 13.6), 0.5, M.avn, seg=14, rings=8)
    K.rod((63.0, 27.5, 12.5), (63.0, 27.5, 20.0), 0.08, M.galv, seg=6)
    lampbox(K, (70.4, 28.0, 10.2), (1, 0, 0), M.dark, M.lamp, 0.8)
    # a compressor and hose reel by the bay, a fire point, a lamp post at the pad's front corner, cones
    bx(K, (54.0, 44.0, 1.0), (58.0, 46.6, 3.4), M.red, bevel=0.1); K.cyl((56.0, 45.3, 3.8), 0.6, 2.8, M.dark, 'Y', seg=14)
    for k in range(5): bx(K, (54.2, 46.55, 1.4 + k * 0.4), (57.8, 46.7, 1.6 + k * 0.4), M.dark, bevel=0)
    torus(K, (60.0, 42.6, 2.4), 1.0, 0.25, M.rub, seg=20, rseg=8, F=Matrix.Translation((60.0, 42.6, 2.4)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-60.0, -42.6, -2.4)))
    bx(K, (59.6, 41.5, 1.0), (60.4, 43.7, 1.6), M.dark, bevel=0.03)
    bx(K, (70.4, 43.0, 1.0), (71.6, 46.0, 4.4), M.red, bevel=0.05)
    for (x, y) in ((70.6, 47.0), (1.4, 47.0)): K.rod((x, y, 1.0), (x, y, 10.0), 0.18, M.dark); lampbox(K, (x, y, 10.0), (0, -1, 0), M.dark, M.lamp, 0.8)
    for x in (19.0, 53.0): K.cyl((x, 46.8, 1.8), 0.55, 1.6, K.mat('dp_cone', '#d06a24', 'paint'), 'Z', seg=14, r2=0.1)
    return K.objs


# ======================================================================================================================
# 3. Helicopter Base (Soviet: STRUCTURES helipad, the sandbagged fortress): 96 x 96. A dark concrete apron 3 high; four square
# pads 36 across at (24, 24), (72, 24), (24, 72), (72, 72) with a red border, a dark ground and a white H; hazard-striped lanes
# (x 44..52 and y 44..52) between them; a sandbag wall round the edge (3 thick, z 3..7) with gates in the middle of each side;
# floodlight towers at the corners (a 6 x 6 concrete base to 14, a pole to 24, the lamp head in the side's colour); blast walls
# between the pads (x 44..52 at y 18..22 and 74..78, and y 44..52 at x 18..22 and 74..78, to 6); the squat bunker tower x 41..55
# to 16 with gun slits on its south and east faces (z 10..12), its red roof x 39..57 to 20 with a yellow star, the antenna to 34
# with the red light; fuel drums at (9, 47), (9, 51), (85, 47), (85, 51).
# ======================================================================================================================
def heli_marks(pal_light='#dd6c5c', n=16):
    """The apron's paint, in the game's coordinates (n px a unit): the pads (red border, dark ground, white H), the lanes'
    hazard stripes, worn and stained."""
    S = 96 * n; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    def R(x0, y0, x1, y1, c): d.rectangle((x0 * n, y0 * n, x1 * n - 1, y1 * n - 1), fill=c)
    for (cx, cy) in ((24, 24), (72, 24), (24, 72), (72, 72)):
        R(cx - 19, cy - 19, cx + 19, cy + 19, pal_light); R(cx - 17, cy - 17, cx + 17, cy + 17, '#383733')
        R(cx - 7.8, cy - 9, cx - 4.2, cy + 9, '#e4e2da'); R(cx + 4.2, cy - 9, cx + 7.8, cy + 9, '#e4e2da'); R(cx - 6, cy - 1.6, cx + 6, cy + 1.6, '#e4e2da')
        for (ax, ay) in ((-13, -13), (13, -13), (-13, 13), (13, 13)): d.ellipse(((cx + ax - 0.6) * n, (cy + ay - 0.6) * n, (cx + ax + 0.6) * n, (cy + ay + 0.6) * n), outline='#1c1c1a', width=max(1, n // 5))
    stripe = Image.new('RGBA', (S, S), (0, 0, 0, 0)); ds = ImageDraw.Draw(stripe)
    for k in range(-96, 192, 4):
        ds.polygon([(k * n, 0), ((k + 2) * n, 0), ((k + 2 - 96) * n, 96 * n), ((k - 96) * n, 96 * n)], fill='#c9a232')
    mask = Image.new('L', (S, S), 0); dm = ImageDraw.Draw(mask)
    dm.rectangle((44 * n, 3 * n, 52 * n - 1, 93 * n - 1), fill=255); dm.rectangle((3 * n, 44 * n, 93 * n - 1, 52 * n - 1), fill=255)
    for (cx, cy) in ((24, 24), (72, 24), (24, 72), (72, 72)): dm.rectangle(((cx - 19) * n, (cy - 19) * n, (cx + 19) * n - 1, (cy + 19) * n - 1), fill=0)
    dm.rectangle((40 * n, 40 * n, 56 * n - 1, 56 * n - 1), fill=0)
    lane = Image.new('RGBA', (S, S), '#1d1d1a'); lane.paste(stripe, (0, 0), stripe)
    im.paste(lane, (0, 0), mask)
    # wear: the paint broken up, scuffed where the skids land, darker oil stains
    rnd = random.Random(9); wear = Image.new('L', (S // 8, S // 8), 255); dw = ImageDraw.Draw(wear)
    for _ in range(2600):
        x, y, r = rnd.uniform(0, S // 8), rnd.uniform(0, S // 8), rnd.uniform(0.2, 0.9); dw.ellipse((x - r, y - r, x + r, y + r), fill=rnd.randint(70, 200))
    wear = wear.resize((S, S), Image.BILINEAR).filter(ImageFilter.GaussianBlur(1))
    a = im.getchannel('A'); im.putalpha(Image.composite(a, Image.new('L', (S, S), 0), wear).point(lambda v: int(v * 0.92)))
    ov = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d2 = ImageDraw.Draw(ov)   # oil stains, laid over the paint
    for (cx, cy) in ((24, 24), (72, 24), (24, 72), (72, 72)):
        for _ in range(5):
            x, y, r = cx + rnd.uniform(-8, 8), cy + rnd.uniform(-8, 8), rnd.uniform(1.0, 2.6)
            d2.ellipse(((x - r) * n, (y - r) * n, (x + r) * n, (y + r) * n), fill=(28, 26, 22, 70))
    return Image.alpha_composite(im, ov.filter(ImageFilter.GaussianBlur(n * 0.4)))


def detail_helipad(root, objs):
    mirror(root); K = Kit(root, 'soviets'); M = sov_mats(K, 'hp')
    apron = [K.mat('hp_ap1', '#4a4944', 'ground'), K.mat('hp_ap2', '#45443f', 'ground'), K.mat('hp_ap3', '#4f4e48', 'ground')]
    bx(K, (-0.6, -0.6, 0.0), (96.6, 96.6, 1.4), M.bat, bevel=0.2)
    slab_grid(K, 0, 0, 96, 96, 1.2, 3.0, apron, step=8.0, gap=0.14, seed=11)
    top_decal(K, heli_marks(), 'hp_marks', 48.0, 48.0, 3.04, 96.0, 96.0)
    # pad lights round each pad (small lamps at the border's corners and mid-sides), tie-down rings
    for (cx, cy) in ((24, 24), (72, 24), (24, 72), (72, 72)):
        for (dx, dy) in ((-18, -18), (18, -18), (-18, 18), (18, 18), (0, -18), (0, 18), (-18, 0), (18, 0)):
            K.cyl((cx + dx, cy + dy, 3.15), 0.38, 0.3, M.dark, 'Z', seg=10, bevel=0); K.cyl((cx + dx, cy + dy, 3.34), 0.26, 0.1, M.lamp if (dx == 0 or dy == 0) else M.avn, 'Z', seg=10, bevel=0)
    # the sandbag wall round the edge, open at the gates; red-and-white barrier arms across the gates
    def skip(x, y, layer): return 43.0 < x < 53.0 or 43.0 < y < 53.0
    for inset, seed in ((0.8, 1), (2.2, 2)):
        a0, a1 = inset, 96.0 - inset
        sandbag_ring(K, [(a0, a0), (a1, a0), (a1, a1), (a0, a1), (a0, a0)], 3.0, 5, M.sand, M.sand2, l=2.3, w=1.45, h=0.85, gap=0.06, seed=seed, skip=skip)
    for (p, rz) in (((48.0, 1.5), 0.0), ((48.0, 94.5), 0.0), ((1.5, 48.0), math.pi / 2), ((94.5, 48.0), math.pi / 2)):
        for s in (-1, 1):
            q = (p[0] + s * 4.6 * math.cos(rz), p[1] + s * 4.6 * math.sin(rz))
            bx(K, (q[0] - 0.5, q[1] - 0.5, 3.0), (q[0] + 0.5, q[1] + 0.5, 6.0), M.cap, bevel=0.06)
        for k in range(8):
            t = -3.6 + k * 0.9; c = (p[0] + t * math.cos(rz), p[1] + t * math.sin(rz), 5.4)
            K.box(c, (0.92, 0.28, 0.28), M.red if k % 2 == 0 else M.white, rz=rz, bevel=0.02)
    # floodlight towers at the corners
    for (x, y) in ((0, 0), (90, 0), (0, 90), (90, 90)):
        frustum(K, (x - 0.3, y - 0.3, x + 6.3, y + 6.3), (x + 0.3, y + 0.3, x + 5.7, y + 5.7), 3.0, 6.0, M.bat)
        precast(K, x + 0.3, y + 0.3, x + 5.7, y + 5.7, 6.0, 13.6, M.core, M.conc, px=3.0, pz=3.8, seed=int(x + y + 3))
        bx(K, (x - 0.1, y - 0.1, 13.6), (x + 6.1, y + 6.1, 14.4), M.cap, bevel=0.1); bx(K, (x + 0.2, y + 0.2, 14.4), (x + 5.8, y + 5.8, 14.7), M.red, bevel=0.05)
        K.cyl((x + 3, y + 3, 19.2), 0.42, 9.6, M.steel, 'Z', seg=12)
        for z in (16.0, 20.0): K.cyl((x + 3, y + 3, z), 0.55, 0.3, M.dark, 'Z', seg=12, bevel=0)
        bx(K, (x + 1.0, y + 1.0, 23.6), (x + 5.0, y + 5.0, 24.0), M.dark, bevel=0.03)
        bx(K, (x + 1.2, y + 1.2, 24.0), (x + 5.8, y + 5.8, 25.6), M.red, bevel=0.1)
        for (lx, ly) in ((x + 2.2, y + 6.0), (x + 4.4, y + 6.0)): K.box((lx, ly - 0.25, 24.6), (1.3, 0.4, 0.9), M.lamp, bevel=0.02)
        for (lx, ly) in ((x + 6.0, y + 2.2), (x + 6.0, y + 4.4)): K.box((lx - 0.25, ly, 24.6), (0.4, 1.3, 0.9), M.lamp, bevel=0.02)
        warn_lamp(K, (x + 3, y + 3, 26.0), M, r=0.3)
        ladder(K, (x + 3.0, y + 6.05, 6.0), (x + 3.0, y + 6.05, 14.4), M.dark, w=0.8, normal=(0, 1, 0))
        ladder(K, (x + 3.0, y + 3.5, 14.6), (x + 3.0, y + 3.5, 23.6), M.dark, w=0.7, normal=(0, 1, 0))
        lampbox(K, (x + 6.0, y + 3.0, 12.4), (1, 0, 0), M.dark, M.lamp, 0.6)
    # blast walls between the pads (precast, battered, capped)
    for (x0, y0, x1, y1) in ((44, 18, 52, 22), (44, 74, 52, 78), (18, 44, 22, 52), (74, 44, 78, 52)):
        frustum(K, (x0 - 0.4, y0 - 0.4, x1 + 0.4, y1 + 0.4), (x0 + 0.4, y0 + 0.4, x1 - 0.4, y1 - 0.4), 3.0, 6.0, M.conc[(x0 + y0) % 3])
        bx(K, (x0 + 0.2, y0 + 0.2, 6.0), (x1 - 0.2, y1 - 0.2, 6.4), M.cap, bevel=0.06)
        for k in (1, 2, 3):
            if x1 - x0 > y1 - y0: bx(K, (x0 + k * 2 - 0.05, y1 - 0.1, 3.2), (x0 + k * 2 + 0.05, y1 + 0.32, 5.9), M.joint, bevel=0)
            else: bx(K, (x1 - 0.1, y0 + k * 2 - 0.05, 3.2), (x1 + 0.32, y0 + k * 2 + 0.05, 5.9), M.joint, bevel=0)
    # the bunker tower: battered foot, precast walls, gun slits south and east, a steel door, the red roof with the yellow star,
    # the antenna and its red light, a searchlight and loudspeakers on the roof
    batter(K, 41, 41, 55, 55, 3.0, 3.0, 1.4, M.bat)
    precast(K, 41, 41, 55, 55, 3.0, 15.0, M.core, M.conc, px=4.7, pz=4.0, holes=[('S', 45.5, 50.5, 0, 9.5)], seed=17)
    for u in (42.5, 45.0, 51.0, 53.5): slit(K, 'S', u, 11.0, 1.5, 1.2, 55.45, M.gl, M.dark, M.cap)
    for u in (42.5, 45.0, 47.5, 50.0, 52.5): slit(K, 'E', u, 11.0, 1.5, 1.2, 55.45, M.gl, M.dark, M.cap)
    bx(K, (45.8, 54.9, 3.0), (50.2, 55.5, 9.2), M.oliv, bevel=0.05)
    for z in (4.6, 6.6): bx(K, (46.0, 55.4, z - 0.18), (50.0, 55.7, z + 0.18), M.olivd, bevel=0.03)
    bx(K, (45.2, 55.0, 9.2), (50.8, 56.6, 9.9), M.cap, bevel=0.06)
    lampbox(K, (48.0, 56.5, 9.8), (0, 1, 0), M.dark, M.lamp, 0.7)
    bx(K, (41.0, 41.0, 15.0), (55.4, 55.4, 16.0), M.rdark, bevel=0.06)
    bx(K, (39.0, 39.0, 16.0), (57.0, 57.0, 19.2), M.red, bevel=0.18)
    bx(K, (38.8, 38.8, 19.2), (57.2, 57.2, 19.7), M.rdark, bevel=0.1)
    bx(K, (39.6, 39.6, 19.7), (56.4, 56.4, 19.8), K.mat('hp_rooftop', '#8e2a22', 'paint', is_team=True), bevel=0)
    K.decal(star_rgba(256, red='#d9b25a', edge='#9c7a2c'), 'hp_star', (48.0, 48.0, 19.86), (0, 0, 1), 13.0)
    for (x, y) in ((40.6, 40.6), (55.4, 40.6), (40.6, 55.4), (55.4, 55.4)): K.cyl((x, y, 17.6), 0.3, 0.4, M.dark, 'Z', seg=8, bevel=0)
    K.cyl((48.0, 48.0, 20.3), 0.8, 1.0, M.dark, 'Z', seg=14)
    K.cyl((48.0, 48.0, 27.4), 0.16, 13.4, M.galv, 'Z', seg=8); warn_lamp(K, (48.0, 48.0, 34.3), M)
    for z in (26.0, 30.0): K.rod((46.6, 48.0, z), (49.4, 48.0, z), 0.06, M.galv, seg=5)
    for (gx, gy) in ((40.0, 40.0), (56.0, 40.0), (40.0, 56.0), (56.0, 56.0)): cable(K, [(48.0, 48.0, 30.0), (gx, gy, 19.8)], 0.03, M.dark, sag=0.1, n=3)
    K.cyl((53.0, 53.0, 20.4), 0.6, 1.2, M.dark, 'Z', seg=12); K.cyl((53.0, 53.0, 21.6), 0.9, 1.3, M.dark, 'X', seg=16); K.cyl((53.66, 53.0, 21.6), 0.72, 0.1, M.lamp, 'X', seg=16, bevel=0)
    for aa in (0.3, 1.3): K.cyl((43.0 + 0.6 * math.cos(aa), 43.0 + 0.6 * math.sin(aa), 20.6), 0.45, 1.0, M.steel, 'Z', seg=12, r2=0.8)
    # fuel drums (the game's four, big and dark red), hoses, a refuelling cart, extinguishers by the lanes
    for (x, y) in ((9, 47), (9, 51), (85, 47), (85, 51)):
        K.cyl((x, y, 5.5), 2.0, 5.0, M.rdark, 'Z', seg=32)
        for z in (4.2, 6.8): K.cyl((x, y, z), 2.06, 0.22, M.dark, 'Z', seg=32, bevel=0)
        K.cyl((x, y, 8.05), 1.85, 0.1, M.dark, 'Z', seg=32, bevel=0); K.cyl((x + 0.9, y, 8.2), 0.25, 0.3, M.dark, 'Z', seg=8, bevel=0)
    for (x, y) in ((12.5, 49.0), (82.5, 49.0)):
        bx(K, (x - 1.2, y - 0.8, 3.0), (x + 1.2, y + 0.8, 4.8), M.oliv, bevel=0.06); handwheel(K, (x, y, 5.1), 0.5, M.red, axis='Z')
    cable(K, [(10.2, 48.4, 7.0), (12.5, 49.0, 4.8)], 0.12, M.rub, sag=0.8, n=8); cable(K, [(83.8, 48.4, 7.0), (82.5, 49.0, 4.8)], 0.12, M.rub, sag=0.8, n=8)
    for (x, y) in ((40.0, 58.0), (58.0, 40.0)): K.cyl((x, y, 4.0), 0.4, 2.0, M.red, 'Z', seg=12); sphere(K, (x, y, 5.1), 0.4, M.red, seg=12, rings=6)
    crate(K, 58.0, 57.4, 3.0, 2.6, 1.6, 1.2, M.oliv, M.olivd); crate(K, 58.2, 57.6, 4.2, 2.2, 1.2, 1.0, M.olivd, M.dark)
    return K.objs


# ======================================================================================================================
# 4. Airfield (Soviet: STRUCTURES airfield): 96 x 72. A concrete apron 1 high in slabs 8 across (joints every 8); markings
# (airfieldMarks): yellow taxi lines at y 16 and 52 through the stands (x > 26), white stand boxes round (40, 16), (74, 16),
# (40, 52), (74, 52), the dashed centre line at y 33..35, threshold bars at the east end (x 91..95). The control tower x 2..20,
# y 2..22 to 18, its glazed cab to 23, the flat roof with the red parapet, a star on the roof (11, 12) and on the south face
# (11, 21, 11), the aerial at (5, 5) to 32 with its red light. The hardened aircraft shelter x 2..24, y 28..68 (rising
# 0.8 sqrt(400 - (y - 48)^2), 16 at the crown) in concrete with olive camouflage over its top, its doors on the east face
# (y 34..62 to 11) under a red panel (y 46..50, z 11..15).
# ======================================================================================================================
def air_marks(n=16):
    S_w, S_h = 96 * n, 72 * n; im = Image.new('RGBA', (S_w, S_h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    def R(x0, y0, x1, y1, c): d.rectangle((x0 * n, y0 * n, x1 * n - 1, y1 * n - 1), fill=c)
    W, Y = '#e2e0d6', '#d0a52e'
    for sy in (16, 52):
        R(26.5, sy - 0.3, 96, sy + 0.3, Y)
        for sx in (40, 74):
            for (x0, y0, x1, y1) in ((sx - 11.8, sy - 9.8, sx + 11.8, sy - 9.2), (sx - 11.8, sy + 9.2, sx + 11.8, sy + 9.8), (sx - 11.8, sy - 9.8, sx - 11.2, sy + 9.8), (sx + 11.2, sy - 9.8, sx + 11.8, sy + 9.8)):
                R(x0, y0, x1, y1, W)
            R(sx - 1.2, sy - 6.0, sx + 1.2, sy - 5.4, Y)   # the nose-wheel stop bar
    for x in range(31, 90, 10): R(x, 33.2, x + 5, 34.8, W)
    for y in list(range(6, 26, 3)) + list(range(45, 68, 3)): R(91, y, 95, y + 1.2, W)
    R(24.5, 36.6, 30.0, 37.0, Y); R(24.5, 59.0, 30.0, 59.4, Y)   # lead-in lines from the shelter
    d.line([(24.5 * n, 48 * n), (30 * n, 48 * n), (34 * n, 34 * n)], fill=Y, width=max(1, int(0.4 * n)))
    rnd = random.Random(4); wear = Image.new('L', (S_w // 8, S_h // 8), 255); dw = ImageDraw.Draw(wear)
    for _ in range(900):
        x, y, r = rnd.uniform(0, S_w // 8), rnd.uniform(0, S_h // 8), rnd.uniform(0.4, 2.0); dw.ellipse((x - r, y - r, x + r, y + r), fill=rnd.randint(0, 150))
    wear = wear.resize((S_w, S_h), Image.BILINEAR).filter(ImageFilter.GaussianBlur(2))
    im.putalpha(Image.composite(im.getchannel('A'), Image.new('L', (S_w, S_h), 0), wear).point(lambda v: int(v * 0.9)))
    ov = Image.new('RGBA', (S_w, S_h), (0, 0, 0, 0)); d2 = ImageDraw.Draw(ov)   # oil stains and tyre marks, over the paint
    for (sx, sy) in ((40, 16), (74, 16), (40, 52), (74, 52)):
        for _ in range(4):
            x, y, r = sx + rnd.uniform(-5, 5), sy + rnd.uniform(-4, 4), rnd.uniform(0.8, 2.2); d2.ellipse(((x - r) * n, (y - r) * n, (x + r) * n, (y + r) * n), fill=(26, 24, 20, 80))
        for dx in (-3.0, 3.0): d2.line([((sx - 11) * n, (sy + dx) * n), ((sx + 6) * n, (sy + dx * 0.4) * n)], fill=(30, 28, 24, 60), width=int(0.7 * n))
    return Image.alpha_composite(im, ov.filter(ImageFilter.GaussianBlur(n * 0.3)))


def detail_airfield(root, objs):
    mirror(root); K = Kit(root, 'soviets'); M = sov_mats(K, 'af')
    apron = [K.mat('af_ap1', '#5a5a54', 'ground'), K.mat('af_ap2', '#55554f', 'ground'), K.mat('af_ap3', '#605f58', 'ground'), K.mat('af_ap4', '#5d5b53', 'ground')]
    bx(K, (-0.5, -0.5, 0.0), (96.5, 72.5, 0.5), M.bat, bevel=0.15)
    slab_grid(K, 0, 0, 96, 72, 0.3, 1.0, apron, step=8.0, gap=0.18, seed=13)
    top_decal(K, air_marks(), 'af_marks', 48.0, 36.0, 1.04, 96.0, 72.0)
    # edge lights along the apron's south and east edges, threshold lights at the east end
    for x in range(30, 96, 8): K.cyl((x, 71.4, 1.25), 0.3, 0.5, M.dark, 'Z', seg=8, bevel=0); K.cyl((x, 71.4, 1.55), 0.22, 0.15, K.mat('af_blue', '#5a8adf', 'lamp'), 'Z', seg=8, bevel=0)
    for y in list(range(5, 26, 4)) + list(range(46, 68, 4)): K.cyl((95.4, y, 1.25), 0.3, 0.5, M.dark, 'Z', seg=8, bevel=0); K.cyl((95.4, y, 1.55), 0.22, 0.15, K.mat('af_green', '#4ad070', 'lamp'), 'Z', seg=8, bevel=0)
    # the control tower: battered foot, precast storeys, strip windows, the door, the glazed cab with its walkway, the roof
    batter(K, 2, 2, 20, 22, 1.0, 3.0, 1.2, M.bat)
    precast(K, 2, 2, 20, 22, 1.0, 17.2, M.core, M.conc, px=4.5, pz=4.05, holes=[('S', 9.0, 13.0, 0, 7.2), ('S', 2.5, 7.5, 9.2, 12.4), ('S', 14.5, 19.5, 9.2, 12.4)], seed=23)
    for (a, b) in ((2.5, 7.5), (14.5, 19.5)):
        window(K, ((a + b) / 2, 22.45, 10.8), (0, 1, 0), b - a - 0.6, 2.6, M.gl, M.dark, sill=M.cap, mull=1, lit=M.lit)
    for y in (6.0, 12.0, 18.0): slit(K, 'E', y, 10.8, 2.6, 2.0, 20.45, M.gl, M.dark, M.cap)
    bx(K, (9.0, 21.9, 1.0), (13.0, 22.5, 7.0), M.oliv, bevel=0.05)
    for z in (2.6, 4.6): bx(K, (9.2, 22.4, z - 0.15), (12.8, 22.65, z + 0.15), M.olivd, bevel=0.03)
    bx(K, (8.4, 22.2, 7.0), (13.6, 23.8, 7.6), M.cap, bevel=0.06); lampbox(K, (11.0, 23.7, 7.6), (0, 1, 0), M.dark, M.lamp, 0.7)
    for k in range(2): bx(K, (8.6, 22.5 + k * 0.8, 1.0), (13.4, 23.4 + k * 0.8, 1.0 + (2 - k) * 0.35), M.cap, bevel=0.04)
    mdecal(K, star_rgba(), 'af_star_f', (11.0, 22.5, 14.6), (0, 1, 0), 4.2)
    bx(K, (2.0, 2.0, 17.2), (20.5, 22.5, 18.0), M.rdark, bevel=0.06)
    bx(K, (1.0, 1.0, 18.0), (21.0, 23.0, 18.5), M.cap, bevel=0.12)
    railing(K, [(1.2, 22.8), (20.8, 22.8), (20.8, 1.2)], 18.5, M.dark, h=1.0, post=0.07, step=2.0)
    # the cab: slanted glazing (wider at the top, as tower cabs are), mullions, a sill band, the console glow inside
    frustum(K, (3.0, 3.0, 19.0, 21.0), (2.6, 2.6, 19.4, 21.4), 18.5, 23.0, K.mat('af_cabglass', '#24343e', 'glass'), name='cab_glass', bevel=0)
    bx(K, (4.0, 4.0, 18.5), (18.0, 20.0, 19.8), M.lit, bevel=0)
    for k in range(7):
        x = 3.0 + k * 16.0 / 6; K.rod((x, 21.0, 18.5), (x - (x - 11.0) * 0.05, 21.4, 23.0), 0.12, M.dark, seg=6)
        y = 3.0 + k * 18.0 / 6; K.rod((19.0, y, 18.5), (19.4, y - (y - 12.0) * 0.045, 23.0), 0.12, M.dark, seg=6)
    for (a, b) in (((3.0, 21.0, 18.6), (19.0, 21.0, 18.6)), ((19.0, 3.0, 18.6), (19.0, 21.0, 18.6))): K.rod(a, b, 0.14, M.dark, seg=6)
    bx(K, (2.0, 2.0, 23.0), (20.0, 22.0, 23.8), M.cap, bevel=0.1)
    red_parapet(K, M, 2.0, 2.0, 20.0, 22.0, 23.8, h=0.5, w=0.5)
    bx(K, (2.5, 2.5, 23.8), (19.5, 21.5, 23.9), M.tar, bevel=0)
    K.decal(star_rgba(), 'af_star_t', (11.0, 12.0, 23.95), (0, 0, 1), 11.0)
    K.cyl((5.0, 5.0, 28.2), 0.14, 8.6, M.galv, 'Z', seg=8); warn_lamp(K, (5.0, 5.0, 32.6), M)
    for z in (27.0, 30.0): K.rod((3.8, 5.0, z), (6.2, 5.0, z), 0.05, M.galv, seg=5)
    K.cyl((16.0, 6.0, 24.4), 0.7, 1.0, M.dark, 'Z', seg=12); K.box((16.0, 6.0, 25.4), (3.4, 0.3, 0.5), M.galv, rz=0.6, bevel=0.03)
    K.cyl((17.0, 18.0, 24.6), 0.8, 1.2, M.dark, 'Z', seg=12); K.cyl((17.0, 18.0, 25.6), 1.0, 1.0, M.dark, 'X', seg=14); K.cyl((17.6, 18.0, 25.6), 0.8, 0.1, M.lamp, 'X', seg=14, bevel=0)
    ladder(K, (20.6, 8.0, 1.0), (20.6, 8.0, 18.6), M.dark, w=0.9, normal=(1, 0, 0), cage=True)
    for (x, y) in ((20.6, 3.0), (20.6, 21.8)): K.rod((x, y, 17.2), (x, y, 1.2), 0.25, M.steel)
    # the hardened aircraft shelter: a thick concrete arch (the game's profile), camouflage painted over its top, a ribbed
    # front ring, the steel sliding doors on rails under the red panel, the exhaust port at the back
    def hy(y): return 1.0 + 0.8 * math.sqrt(max(0.0, 400.0 - (y - 48.0) ** 2))
    ys = [28.0 + 40.0 * k / 40 for k in range(41)]
    shell = camo(formwork(make_mat(lin('#8a867b'), 'af_has', 'wall', k_age=2.0), step=1.4, darken=0.16, depth=0.25),
                 [lin('#5a6440'), lin('#6e6248'), lin('#3e4630')], scale=0.11, top=0.3)
    prism(K, [(y, hy(y)) for y in reversed(ys)], 2.0, 23.0, shell, axis='X', bevel=0.3, name='has')
    ring = make_mat(lin('#827e73'), 'af_ring', 'wall', k_age=1.8)
    outer = [(27.4, 1.0)] + [(y, hy(y) + 0.5) for y in [27.4 + 41.2 * k / 40 for k in range(41)]][1:-1] + [(68.6, 1.0)]
    face = outer + [(62.6, 1.0), (62.6, 11.6), (33.4, 11.6), (33.4, 1.0)]
    prism(K, list(reversed(face)), 22.4, 24.4, ring, axis='X', bevel=0.25, name='has_front')
    for y in (36.0, 43.0, 53.0, 60.0):
        bx(K, (24.35, y - 0.08, 11.8), (24.5, y + 0.08, hy(y) - 0.3), M.joint, bevel=0)
    bx(K, (24.4, 46.0, 11.8), (24.75, 50.0, 15.4), M.red, bevel=0.06)
    mdecal(K, star_rgba(), 'af_has_star', (24.8, 48.0, 13.6), (1, 0, 0), 2.6)
    door = K.mat('af_door', '#33342f', 'metal'); doorl = K.mat('af_doorl', '#3c3d37', 'metal')
    for k, (y0, y1) in enumerate(((33.6, 41.0), (41.0, 48.0), (48.0, 55.0), (55.0, 62.4))):
        bx(K, (23.2 + (k % 2) * 0.45, y0, 1.1), (23.8 + (k % 2) * 0.45, y1, 11.4), door if k % 2 else doorl, bevel=0.06)
        for z in (3.0, 5.6, 8.2, 10.6): bx(K, (23.8 + (k % 2) * 0.45, y0 + 0.3, z - 0.15), (24.0 + (k % 2) * 0.45, y1 - 0.3, z + 0.15), M.dark, bevel=0)
        bolt_row(K, (24.05 + (k % 2) * 0.45, y0 + 0.5, 1.8), (24.05 + (k % 2) * 0.45, y1 - 0.5, 1.8), 6, M.dark, r=0.1, axis='X')
    bx(K, (23.0, 33.0, 11.4), (24.6, 63.0, 12.0), M.steel, bevel=0.05)
    for y0 in (33.4, 62.6): bx(K, (24.4, y0 - 0.4, 1.0), (25.0, y0 + 0.4, 11.6), M.yel, bevel=0.04)
    for x in (24.6, 25.6): bx(K, (x, 30.0, 1.0), (x + 0.3, 66.0, 1.12), M.galv, bevel=0)
    for y in (31.6, 64.4): lampbox(K, (24.4, y, 10.6), (1, 0, 0), M.dark, M.lamp, 0.8)
    bx(K, (0.6, 44.6, 1.0), (2.2, 51.4, 12.0), ring, bevel=0.15); bx(K, (0.4, 45.4, 9.0), (1.0, 50.6, 11.2), M.dark, bevel=0.04)
    for k in range(4): bx(K, (0.3, 45.6, 9.2 + k * 0.5), (0.5, 50.4, 9.45 + k * 0.5), M.steel, bevel=0)
    # blast-deflector blocks and wheel chocks, a ground power cart and a fire cart on the apron by the shelter
    for (y0, y1) in ((26.0, 28.0), (68.0, 70.0)): bx(K, (18.0, y0, 1.0), (24.5, y1, 3.0), M.conc[0], bevel=0.12)
    bx(K, (28.0, 63.0, 1.0), (31.4, 65.0, 2.8), M.oliv, bevel=0.1)
    for (x, y) in ((28.6, 63.0), (30.8, 63.0), (28.6, 65.0), (30.8, 65.0)): K.cyl((x, y, 1.45), 0.45, 0.3, M.rub, 'Y', seg=12)
    cable(K, [(28.0, 64.0, 2.0), (25.6, 62.0, 1.2)], 0.08, M.rub, sag=0.2, n=5)
    bx(K, (28.0, 68.0, 1.0), (30.2, 69.4, 2.8), M.red, bevel=0.1); K.cyl((29.1, 68.7, 3.2), 0.4, 0.8, M.red, 'Z', seg=10)
    for (x, y) in ((39.0, 14.0), (39.0, 18.0), (73.0, 50.0), (73.0, 54.0)): bx(K, (x - 0.5, y - 0.3, 1.0), (x + 0.5, y + 0.3, 1.5), M.yel, bevel=0.04)
    for (x, y) in ((24.5, 1.2), (95.0, 70.8)): K.rod((x, y, 1.0), (x, y, 9.6), 0.18, M.dark); lampbox(K, (x, y, 9.6), (0, 1, 0) if y < 30 else (-1, 0, 0), M.dark, M.lamp, 0.8)
    return K.objs


# ======================================================================================================================
# 5. Advanced Power Plant (apower_soviets.blend; apower_soviet.py): the pad 72 x 72. The ochre turbine hall x 2..70, y 40..70
# (13 high) with white pilasters, cornice and arched windows on the front (+y), end pavilions to 19, the tin hip roof with the
# red ridge; the columned portico (x 25..47, y 69..73, the pediment to 22) over the door; the stepped tower (tier 1 x 23..49,
# y 45..63 to 30, tier 2 to 41, tier 3 to 50, the spire with the red star to 63) with corner turrets; two hyperbolic cooling
# towers at (16, 18) and (46, 18) (r 7 at the waist, z 22; 11 at the foot and lip; to 39, the red band at 36..38.4); the
# switchyard on the east: two finned transformers at (64, 8) and (64, 22), three lattice pylons at (62, 34), (70, 34), (66, 2);
# two flagpoles at (3, 72) and (69, 72) to 36. Battlefield view: the portico front (+y) on the left, the east pavilion and the
# switchyard on the right, the cooling towers behind. Here: the towers are rebuilt smooth and open (a lathed shell on raking
# columns, the throat dark and sooted), the hall's arched windows, door and portico are made on the wall's face (in the .blend
# they sit inside it), the tower tiers get windows and pilasters on the faces the battlefield shows, the flags are cloth, the
# switchyard gets its conductors, a fence and cabinets.
# ======================================================================================================================
def cooling_tower(K, M, cx, cy, seg=72):
    """A hyperbolic cooling tower on the game's profile (r = 7 + 4 ((z - 22) / 21)^2, z 3..39): a lathed shell with a thin
    wall, raking columns round the foot (z 1..4), a ring beam, the side's red band at 36..38.4, the open throat sooted inside."""
    def r(z): return 7.0 + 4.0 * ((z - 22.0) / 21.0) ** 2
    shellm = formwork(make_mat(lin('#b0ada3'), 'ap_shell', 'wall', k_age=1.9, soot=(30.0, 40.0)), step=1.5, darken=0.12, depth=0.2)
    inner = K.mat('ap_throat', '#2a2622', 'wall', k_age=2.4, soot=(20.0, 40.0)); floor = K.mat('ap_tfloor', '#0d0c0b', 'ground')
    zs = [4.2 + (39.2 - 4.2) * k / 30 for k in range(31)]
    def tube(prof, name, m):
        bm = bmesh.new(); loops = []
        for (z, rr) in prof: loops.append([bm.verts.new((cx + rr * math.cos(2 * math.pi * i / seg), cy + rr * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
        for a, b in zip(loops, loops[1:]):
            for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for f in bm.faces: f.smooth = True
        return K._obj(bm, name, m, bevel=0)
    tube([(z, r(z)) for z in zs] + [(39.4, r(39.2) - 0.1), (39.4, r(39.2) - 0.7)] + [(z, r(z) - 0.7) for z in reversed(zs)], 'ct_shell', shellm)
    tube([(z, r(z) - 0.72) for z in reversed(zs)], 'ct_throat', inner)
    bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, segments=seg, radius=r(8.0), matrix=Matrix.Translation((cx, cy, 8.0))); K._obj(bm, 'ct_floor', floor, bevel=0)
    K.cyl((cx, cy, 4.0), r(4.2) + 0.15, 0.7, M.cap, 'Z', seg=seg)
    for i in range(30):   # raking columns in crossed pairs, standing in the basin
        a = 2 * math.pi * i / 30
        for (a0, a1) in ((a, a + 0.16), (a + 0.16, a)):
            p0 = Vector((cx + (r(4.0) + 0.9) * math.cos(a0), cy + (r(4.0) + 0.9) * math.sin(a0), 1.0)); p1 = Vector((cx + r(4.0) * math.cos(a1), cy + r(4.0) * math.sin(a1), 3.8))
            K.rod(p0, p1, 0.24, M.conc[i % 3], seg=6)
    K.cyl((cx, cy, 1.1), r(4.0) + 2.2, 0.25, K.mat('ap_pond', '#1a1d1c', 'glass'), 'Z', seg=seg, bevel=0)
    torus(K, (cx, cy, 1.3), r(4.0) + 2.3, 0.45, M.bat, seg=seg, rseg=8)
    tube([(z, r(z) + 0.1) for z in (36.0, 36.8, 37.6, 38.4)], 'ct_band', M.red)
    for z in (35.9, 38.5): tube([(z - 0.12, r(z) + 0.1), (z - 0.12, r(z) + 0.22), (z + 0.12, r(z) + 0.22), (z + 0.12, r(z) + 0.1)], 'ct_ring', M.rdark)
    torus(K, (cx, cy, 39.35), r(39.2) - 0.35, 0.45, M.cap, seg=seg, rseg=10)
    # a caged ladder up the side the battlefield shows, an aviation light on the lip
    a = math.pi / 4 + 0.35; u = Vector((math.cos(a), math.sin(a), 0)); side = Vector((-u.y, u.x, 0)); last = None
    for z in [4.6 + k * 1.4 for k in range(25)]:
        p = Vector((cx, cy, z)) + u * (r(z) + 0.5)
        if last is not None:
            for s in (1, -1): K.rod(last + side * 0.5 * s, p + side * 0.5 * s, 0.08, M.dark, seg=5)
        K.rod(p + side * 0.5, p - side * 0.5, 0.06, M.dark, seg=5); last = p
    warn_lamp(K, tuple(Vector((cx, cy, 40.2)) + u * r(39.2)), M, r=0.35)


def star3d(K, c, R, normal, m, rim, t=0.7):
    """A solid five-pointed star (a spire's star): red, rimmed in gold, standing square to `normal` (horizontal)."""
    n = Vector(normal).normalized(); u = Vector((-n.y, n.x, 0)); w = Vector((0, 0, 1)); c = Vector(c)
    for (rr, tt, mm) in ((R * 1.14, t * 0.6, rim), (R, t, m)):
        bm = bmesh.new()
        pts = [(rr if k % 2 == 0 else rr * 0.42) for k in range(10)]
        cs = [c + u * (p * math.cos(math.pi / 2 + k * math.pi / 5)) + w * (p * math.sin(math.pi / 2 + k * math.pi / 5)) for k, p in enumerate(pts)]
        A = [bm.verts.new(q - n * tt / 2) for q in cs]; Bv = [bm.verts.new(q + n * tt / 2) for q in cs]
        ca, cb = bm.verts.new(c - n * tt * 0.9), bm.verts.new(c + n * tt * 0.9)   # (a low pyramid each side, so the arms catch the light)
        for i in range(10):
            j = (i + 1) % 10
            bm.faces.new((A[i], A[j], Bv[j], Bv[i])); bm.faces.new((ca, A[j], A[i])); bm.faces.new((cb, Bv[i], Bv[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        K._obj(bm, 'spire_star3d', mm, bevel=0.04)


def detail_apower(root, objs):
    mirror(root); K = Kit(root, 'soviets'); M = sov_mats(K, 'ap')
    hide(objs, 'spire_star', 'seam_n', 'seam_s')   # (the star is made solid below; the roof's seams, voxel sticks, become ribs)
    star3d(K, (36.0, 54.0, 60.6), 2.7, (1, 1, 0), M.red, M.gold)
    # standing seams on the hip roof's south slope (y 71 at z 14 up to the ridge, y 56 at z 20.5), a gutter at the eaves
    tin = K.mat('ap_seam', '#3c4438', 'metal')
    def rz_(y): return 14.0 + (71.0 - y) / 15.0 * 6.5 + 0.12
    for x in [9.0 + k * 3.2 for k in range(18)]:
        y1 = 63.4 if 22.5 < x < 49.5 else 56.2
        K.rod((x, 70.9, rz_(70.9)), (x, y1, rz_(y1)), 0.09, tin, seg=5)
    K.rod((8.0, 71.2, 13.9), (64.0, 71.2, 13.9), 0.3, M.steel, seg=10)
    for (cx, cy) in ((16.0, 18.0), (46.0, 18.0)): cooling_tower(K, M, cx, cy)
    # the hall's front (+y = 70): arched windows lit from inside, the door under the portico, a red frieze band
    gl = K.mat('ap_glass', '#2c4452', 'glass'); fr = K.mat('ap_frame', '#e4e2d8', 'paint')
    for x in (8.0, 16.0, 24.0, 48.0, 56.0, 64.0):
        window(K, (x, 70.0, 7.4), (0, 1, 0), 3.6, 6.2, gl, fr, mull=1, lit=M.lit)
        K.cyl((x, 69.88, 10.5), 1.8, 0.06, gl, 'Y', seg=32, bevel=0); K.cyl((x, 69.7, 10.5), 1.62, 0.04, M.lit, 'Y', seg=32, bevel=0)
        pts = [Vector((x + 1.95 * math.cos(a), 70.08, 10.5 + 1.95 * math.sin(a))) for a in [math.pi * k / 12 for k in range(13)]]
        for p0, p1 in zip(pts, pts[1:]): K.rod(p0, p1, 0.16, fr, seg=8)
        K.box((x, 70.12, 12.55), (0.6, 0.3, 0.5), fr, bevel=0.04)
    K.box((36.0, 69.93, 4.6), (7.0, 0.1, 7.2), K.mat('ap_doorf', '#3a2a22', 'paint'), bevel=0)
    for dx in (-1.7, 1.7):
        K.box((36.0 + dx, 70.0, 4.0), (3.1, 0.12, 6.0), K.mat('ap_door', '#4a3428', 'paint', k_age=1.3), bevel=0.04)
        for z in (2.4, 5.4): K.box((36.0 + dx, 70.08, z), (2.4, 0.06, 2.2), K.mat('ap_doorp', '#3e2c22', 'paint'), bevel=0.03)
    K.box((36.0, 70.0, 7.65), (7.0, 0.08, 0.9), M.lit, bevel=0)
    sphere(K, (36.0, 70.9, 14.0), 0.4, M.lamp, seg=16, rings=8); point_light(K, (36.0, 70.8, 13.2), 40.0, '#ffc880', 0.3)
    for (x0, x1) in ((2.0, 25.0), (47.0, 70.0)): K.box(((x0 + x1) / 2, 70.32, 12.2), (x1 - x0, 0.2, 0.5), M.red, bevel=0.02)
    # the pavilions' faces the battlefield shows: tall windows on the front and on the east end; the east wall's windows
    for x in (4.0, 68.0): window(K, (x, 70.0, 16.3), (0, 1, 0), 2.4, 2.8, gl, fr, mull=1, lit=M.lit)   # (attic lights over the pilasters)
    for y in (46.0, 55.0, 64.0):
        window(K, (72.0, y, 9.5), (1, 0, 0), 3.0, 8.0, gl, fr, mull=1, lit=M.lit)
        K.box((72.15, y, 14.6), (0.3, 3.8, 0.5), fr, bevel=0.03)
    mdecal(K, star_rgba(), 'ap_star_e', (72.08, 55.0, 16.4), (1, 0, 0), 3.2)
    # the portico: the star on the pediment (starFront 36, 72, 18.4), steps' nosings, lamps on the columns
    mdecal(K, star_rgba(), 'ap_star', (36.0, 72.66, 18.6), (0, 1, 0), 5.0)
    for x in (27.0, 45.0): lampbox(K, (x, 72.4, 12.0), (0, 1, 0), M.dark, M.lamp, 0.7)
    # the tower tiers: windows and pilasters on the south (+y) and east (+x) faces, a red frieze under each cap
    for x in (27.5, 32.0, 40.0, 44.5):
        window(K, (x, 63.0, 23.0), (0, 1, 0), 2.2, 7.0, gl, fr, mull=1, lit=M.lit)
    for y in (49.0, 54.0, 59.0):
        window(K, (49.0, y, 23.0), (1, 0, 0), 2.2, 7.0, gl, fr, mull=1, lit=M.lit)
    for x in (25.0, 36.0, 47.0): K.box((x, 63.25, 22.0), (1.6, 0.5, 15.0), fr, bevel=0.06)
    for y in (46.5, 61.5): K.box((49.25, y, 22.0), (0.5, 1.6, 15.0), fr, bevel=0.06)
    K.box((36.0, 63.2, 29.2), (26.2, 0.3, 0.7), M.red, bevel=0.02); K.box((49.2, 54.0, 29.2), (0.3, 18.2, 0.7), M.red, bevel=0.02)
    for x in (31.0, 36.0, 41.0): window(K, (x, 59.5, 36.0), (0, 1, 0), 2.4, 5.4, gl, fr, mull=1, lit=M.lit)
    for y in (51.5, 56.5): window(K, (44.0, y, 36.0), (1, 0, 0), 2.4, 5.4, gl, fr, mull=1, lit=M.lit)
    K.box((36.0, 59.7, 40.3), (16.2, 0.3, 0.6), M.red, bevel=0.02); K.box((44.2, 54.0, 40.3), (0.3, 11.2, 0.6), M.red, bevel=0.02)
    for (x, y, n) in ((36.0, 57.0, (0, 1, 0)), (40.0, 54.0, (1, 0, 0))): window(K, (x, y, 46.0), n, 1.6, 4.0, gl, fr, mull=0, lit=M.lit)
    # the roof: dormer vents on the hip roof's south slope, lightning rods, the ridge's ventilators
    for x in (14.0, 22.0, 50.0, 58.0):
        K.box((x, 64.0, 16.4), (2.4, 2.6, 2.2), K.mat('ap_dormer', '#4f5a4b', 'metal'), bevel=0.1)
        for k in range(4): K.box((x, 65.35, 15.9 + k * 0.4), (2.0, 0.1, 0.18), M.dark, bevel=0)
    for x in (12.0, 60.0): K.cyl((x, 55.0, 21.8), 0.7, 1.4, M.steel, 'Z', seg=12); K.cyl((x, 55.0, 22.7), 1.1, 0.4, M.dark, 'Z', seg=12, r2=0.5)
    # the flags as cloth (the game's red flags on the two poles)
    flagm = K.mat('ap_flag', '#ad3128', 'cloth', is_team=True)
    for x in (3.0, 69.0): flag_sheet(K, x + 0.4, 72.0, 35.6, 7.6, 4.8, flagm, seed=int(x))
    # the switchyard: conductors from the transformers' bushings to the pylons and on, cabinets, a fence along its south side
    cond = K.mat('ap_cond', '#2a2a28', 'metal')
    for sgn in (-1, 1):
        for (z, hw) in ((24.4, 5.5), (17.4, 4.5)):
            cable(K, [(66.0 + sgn * (hw - 0.6), 2.0, z), (62.0 + sgn * (hw - 0.6), 34.0, z)], 0.06, cond, sag=1.2, n=10)
            cable(K, [(66.0 + sgn * (hw - 0.6), 2.0, z), (70.0 + sgn * (hw - 0.6), 34.0, z)], 0.06, cond, sag=1.2, n=10)
    for y in (8.0, 22.0):
        for dy in (-3, 0, 3): cable(K, [(64.0 + dy, y, 9.5), (62.0 + dy * 0.8, 34.0 if y > 10 else 2.0, 17.4)], 0.05, cond, sag=0.6, n=8)
    for y in (13.0, 15.0, 17.0):
        bx(K, (70.6, y - 0.8, 1.0), (72.0, y + 0.8, 4.4), M.green, bevel=0.05); K.box((72.05, y, 2.8), (0.06, 1.3, 3.0), M.dark, bevel=0)
    mdecal(K, hazard_rgba(), 'ap_haz', (72.08, 15.0, 3.6), (1, 0, 0), 1.2)
    chain = K.mat('ap_fence', '#6a6f6c', 'metal')
    for y in range(4, 38, 4): K.rod((72.6, y, 1.0), (72.6, y, 4.8), 0.1, chain, seg=6)
    for z in (1.6, 3.2, 4.8): K.rod((72.6, 4.0, z), (72.6, 36.0, z), 0.04, chain, seg=4)
    for (x, y) in ((54.0, 38.0), (58.0, 38.0)): drum(K, (x, y, 1.0), M.rdark if x < 56 else M.oliv, M.dark, r=0.85, h=2.5)
    # the cold-water pipes into the hall get flanges and supports; sandbags and a sentry box by the east flagpole
    for x in (16.0, 46.0):
        for y in (31.0, 35.0, 39.0): K.cyl((x, y, 4.0), 2.45, 0.4, M.dark, 'Y', seg=20, bevel=0)
        for y in (33.0, 37.0): bx(K, (x - 1.2, y - 0.3, 1.0), (x + 1.2, y + 0.3, 2.2), M.cap, bevel=0.04)
    sandbag_ring(K, [(62.0, 71.6), (66.6, 71.6)], 1.0, 3, M.sand, M.sand2, l=1.6, w=1.0, h=0.7, seed=3)
    return K.objs


DETAIL = {'dome26': detail_dome, 'depot26': detail_depot, 'helipad26': detail_helipad, 'airfield26': detail_airfield, 'apower26': detail_apower}
