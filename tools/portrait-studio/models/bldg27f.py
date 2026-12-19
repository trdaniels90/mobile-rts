"""Portrait studio, Phase 2.7 (agent F): the Rebels' Operations Compound, revision 2.

Offline only, for HUD portraits: nothing here changes a battlefield asset. The compound keeps the game's layout
(src/models.js opsPlaceholderModel, read-only), on its voxel grid (one unit a voxel, 24 to a cell; x east, y south, z up):
the pad 48 x 48; the perimeter wall z 1..5 (north y 2..4, west x 2..4, east x 44..46, south x 2..18 and 30..46, the gate
x 18..30); the command block x 10..38, y 8..30, 9 high with the side's colour on its roof; the mast at (31, 13) to z 21 with its
cross-arm x 26..36 at z 20; the sandbag emplacements x 8..16 and 32..40, y 34..40.

Revision 2 (owner, Phase 2.7: "make this feel like an established improvised military command headquarters"): the block is a
re-used industrial building of weathered concrete (a cast frame of columns and ring beam, rendered block infill, patched,
bricked-up and boarded windows), with a corrugated-steel radio room built on its roof, water tanks, a satellite dish on a
ballast frame, a guyed lattice mast with dipole and yagi, whips and radio cabinets; a protected command entrance (blast walls,
a sandbagged steel roof, a T-wall chicane in front, a teal fascia, the door ajar on a lit hall); a generator under a lean-to
with exposed cables on timber poles to the building, the gate and the guard posts; fuel drums and jerry cans; camouflage nets
over the roof's west half and the west emplacement; sandbagged positions on the wall corners; concertina
wire; laundry, a map table, plastic chairs, a tea kettle, crates and a wheelbarrow as signs of a long occupation.

Teal identification: the air-recognition panel on the roof, the parapet coping, the entrance fascia, the gate posts' bands, the
radio room's door and the ID plates (insignia slots only: no logo is drawn, no text).

Orientation: the root is mirrored in y (bldg24.mirror) as every structure portrait, so the camera sees the faces the battlefield
shows (the south face, with the gate and entrance, on the left; the east face, with the generator, on the right).
"""
import math, random
import bpy
from mathutils import Vector, Matrix
from buildings import Kit, make_mat, lin
from bldg24 import mirror, ladder, lampbox, drum, sandbag, sandbag_ring, bolt_row, cable, net_mat, net_rgba, sheet, torus, rock
from bldg25b import bx, khull, precast, riveted, concertina, RB
from bldg26c import rb_mats, insignia_plate, crate, jerrycans, stones, lattice_leg, hang_lamp
import os
INSIDE_GLOW = tuple(float(v) for v in os.environ.get("OPS_GLOW", "0.7,0.38").split(","))   # (Phase 2.8: the hall's emission strength, bottom to top, on the amber #a87a46; was a flat 3.0 on #8c5c2a)


# ---- small helpers ---------------------------------------------------------------------------------------------------------
def infill(K, face, u0, u1, z0, z1, plane, t, mats, holes=(), rnd=None):
    """Rendered infill between two columns: pieces of wall (t thick, out from `plane`) round the openings in `holes`
    ((u0, u1, z0, z1) each). face 'S': u along x, the plane y; 'E': u along y, the plane x."""
    zs = sorted({z0, z1} | {h[2] for h in holes if z0 < h[2] < z1} | {h[3] for h in holes if z0 < h[3] < z1})
    for za, zb in zip(zs, zs[1:]):
        zc = (za + zb) / 2; cuts = sorted((h[0], h[1]) for h in holes if h[2] < zc < h[3])
        us = [u0]
        for a, b in cuts: us += [a, b]
        us.append(u1)
        for ua, ub in zip(us[::2], us[1::2]):
            if ub - ua < 0.05: continue
            m = mats[rnd.randrange(len(mats))] if rnd else mats[0]
            if face == 'S': bx(K, (ua, plane, za), (ub, plane + t, zb), m, bevel=0.04)
            else: bx(K, (plane, ua, za), (plane + t, ub, zb), m, bevel=0.04)


def dish(K, c, d, R, depth, m, arm):
    """A satellite dish: a paraboloid shell of radius R facing d (its rim a rolled edge), the feed on three struts."""
    d = Vector(d).normalized(); Q = d.to_track_quat('Z', 'Y').to_matrix(); c = Vector(c)
    rows = []
    for i in range(1, 11):
        r = R * i / 10; z = depth * (r / R) ** 2
        rows.append([tuple(c + Q @ Vector((r * math.cos(a), r * math.sin(a), z))) for a in [2 * math.pi * k / 40 for k in range(41)]])
    o = sheet(K, rows, m, name='dish'); s = o.modifiers.new('sol', 'SOLIDIFY'); s.thickness = 0.1
    K.cyl((0, 0, 0), R * 0.12, 0.25, m, 'Z', seg=16, F=Matrix.Translation(c) @ Q.to_4x4())
    F = Matrix.Translation(c + Q @ Vector((0, 0, depth))) @ Q.to_4x4()
    torus(K, (0, 0, 0), R, 0.07, m, seg=48, rseg=6, F=F)
    f = R * R / (4 * depth); fp = c + d * f
    for a in (math.pi / 2, math.pi * 7 / 6, math.pi * 11 / 6):
        K.rod(c + Q @ Vector((R * 0.92 * math.cos(a), R * 0.92 * math.sin(a), depth * 0.85)), fp, 0.05, arm, seg=5)
    K.cyl((0, 0, 0), 0.22, 0.6, arm, 'Z', seg=12, F=Matrix.Translation(fp) @ Q.to_4x4())
    K.cyl((0, 0, 0), 0.3, 0.2, K.mat('f_lnb', '#cfc8b4', 'paint'), 'Z', seg=12, F=Matrix.Translation(fp - d * 0.35) @ Q.to_4x4())


def chair(K, c, rz, m):
    """A white plastic garden chair (seat, back, splayed legs, arms)."""
    x, y, z = c; R = Matrix.Rotation(rz, 3, 'Z')
    P = lambda u, v, w: tuple(Vector((x, y, z)) + R @ Vector((u, v, w)))
    K.box(P(0, 0, 1.75), (1.6, 1.5, 0.14), m, rz=rz, bevel=0.06)
    K.box(P(0, -0.72, 2.7), (1.55, 0.12, 1.8), m, rx=0.0, rz=rz, bevel=0.06)
    for (u, v) in ((-0.7, 0.65), (0.7, 0.65), (-0.7, -0.65), (0.7, -0.65)): K.rod(P(u * 1.12, v * 1.12, 0.0), P(u, v, 1.7), 0.09, m, seg=6)
    for u in (-0.78, 0.78): K.rod(P(u, -0.7, 2.6), P(u, 0.55, 2.45), 0.08, m, seg=6)


def tank(K, c, r, h, m, band):
    """A rooftop water tank (moulded, ribbed), its lid and an outlet."""
    x, y, z = c
    K.cyl((x, y, z + h / 2), r, h, m, 'Z', seg=28, bevel=0.15)
    for k in range(1, 5): K.cyl((x, y, z + h * k / 5), r + 0.05, 0.16, m, 'Z', seg=28, bevel=0.04)
    K.cyl((x, y, z + h + 0.15), r * 0.85, 0.3, m, 'Z', seg=24, r2=r * 0.5, bevel=0.05)
    K.cyl((x, y, z + h + 0.38), r * 0.32, 0.2, band, 'Z', seg=16, bevel=0.03)


def louvres(K, face, c, w, h, n, m):
    x, y, z = c
    for k in range(n):
        zz = z - h / 2 + (k + 0.5) * h / n
        if face == 'E': K.box((x, y, zz), (0.12, w, h / n * 0.55), m, rx=0.0, ry=0.5, bevel=0.0)
        else: K.box((x, y, zz), (w, 0.12, h / n * 0.55), m, rx=-0.5, bevel=0.0)


# ======================================================================================================================
def detail_ops27(root, objs):
    mirror(root); K = Kit(root, 'rebels'); M = rb_mats(K, 'f_'); rnd = random.Random(27)
    slab = K.mat('f_slab', '#6f6a5f', 'ground'); slab2 = K.mat('f_slab2', '#625d51', 'ground')
    # concrete: the cast frame, the rendered infill (sand and grey, weathered unevenly), patches, fresh block
    frame = K.mat('f_frame', '#8c877b', 'wall', k_age=2.2)
    rend = [K.mat('f_r1', '#a6987c', 'wall', k_age=2.2), K.mat('f_r2', '#998b72', 'wall', k_age=2.4), K.mat('f_r3', '#ada184', 'wall', k_age=2.0),
            K.mat('f_r4', '#8f846f', 'wall', k_age=2.6)]
    patch = K.mat('f_patch', '#b9ae96', 'wall', k_age=1.2); fresh = K.mat('f_fresh', '#a39d90', 'wall', k_age=0.9)
    core = K.mat('f_core', '#6c665a', 'wall')
    blk = [K.mat('f_b1', '#8d877a', 'wall', k_age=2.0), K.mat('f_b2', '#7f796c', 'wall', k_age=2.2), K.mat('f_b3', '#958f80', 'wall', k_age=1.9)]
    corS = make_mat(lin('#6e6d5e'), 'f_corS', 'metal', corrugate='X', k_age=2.0); corE = make_mat(lin('#6a685a'), 'f_corE', 'metal', corrugate='Y', k_age=2.0)
    corR = make_mat(lin(RB['rust']), 'f_corR', 'metal', corrugate='X', k_age=2.0); corRY = make_mat(lin(RB['rust']), 'f_corRY', 'metal', corrugate='Y', k_age=2.0)
    corG = make_mat(lin('#8a8c86'), 'f_corG', 'metal', corrugate='Y', k_age=1.6)
    teal = M.teal; teald = M.teald; tealc = K.mat('f_tealc', '#4e8580', 'cloth', is_team=True)
    pale = K.mat('f_pale', '#c8c0a8', 'paint'); plast = K.mat('f_plast', '#d4cfc2', 'paint'); ply = K.mat('f_ply', '#9a7c52', 'wood')
    blacktank = K.mat('f_btank', '#262624', 'rubber'); beigetank = K.mat('f_ytank', '#b9ae90', 'paint')
    door = K.mat('f_door', '#4a4c3a', 'metal'); inside = K.mat('f_in', '#8c5c2a', 'lamp'); dishm = K.mat('f_dish', '#a9a598', 'paint', k_age=1.6)
    # (Phase 2.8: the lit hall toned down about 35% and warmed: a dim incandescent amber rather than a bright orange, brightest
    # low down under the hanging lamp, falling off toward the top of the doorway)
    _n = inside.node_tree.nodes; _l = inside.node_tree.links; _b = _n['Principled BSDF']
    _b.inputs['Emission Color'].default_value = (*lin('#a87a46'), 1)
    _tc = _n.new('ShaderNodeTexCoord'); _sz = _n.new('ShaderNodeSeparateXYZ'); _l.new(_tc.outputs['Generated'], _sz.inputs[0])
    _mr = _n.new('ShaderNodeMapRange'); _mr.clamp = True; _l.new(_sz.outputs['Z'], _mr.inputs['Value'])
    _mr.inputs['To Min'].default_value, _mr.inputs['To Max'].default_value = INSIDE_GLOW
    _l.new(_mr.outputs['Result'], _b.inputs['Emission Strength'])
    for _k in [k for k in _l if k.to_socket == _b.inputs['Base Color']]: _l.remove(_k)
    _b.inputs['Base Color'].default_value = (*lin('#4a3626'), 1)   # (the hall's own colour, dim: the glow carries it)

    # ---- the ground: dirt outside, a cracked slab inside, the track through the gate, oil stains, stones ----------------------
    bx(K, (0, 0, 0), (48, 48, 1.0), M.dirt, bevel=0.3)
    bx(K, (4, 4, 0.98), (44, 44, 1.05), slab, bevel=0.1)
    for k in range(1, 5): bx(K, (4.1, k * 8 + 4 - 0.08, 1.04), (43.9, k * 8 + 4 + 0.08, 1.07), M.dk, bevel=0)
    bx(K, (17.0, 31.0, 1.0), (31.0, 48.0, 1.09), M.dirt2, bevel=0.15)
    for x in (19.6, 28.4): bx(K, (x - 0.9, 38.5, 1.06), (x + 0.9, 48.0, 1.12), M.rut, bevel=0.1)
    for (x, y, r) in ((41.0, 21.0, 1.6), (40.2, 31.5, 1.1), (24.0, 41.0, 1.4)): K.cyl((x, y, 1.06), r, 0.04, M.oil, 'Z', seg=20, bevel=0)
    stones(K, M, rnd, 16, 1, 1, 47, 47, r=(0.15, 0.35))

    # ---- the perimeter wall: block courses between cast posts, broken and patched; a sheet patch; a breach plugged with drums ----
    WZ = 5.0
    for (x0, y0, x1, y1, sd) in ((2, 2, 46, 4, 1), (2, 2, 4, 46, 2), (44, 2, 46, 28, 3), (44, 33, 46, 46, 33), (2, 44, 18, 46, 4), (30, 44, 46, 46, 5)):
        precast(K, x0, y0, x1, y1, 1.0, WZ, core, blk, px=2.6, pz=1.33, t=0.3, gap=0.16, seed=sd)
        bx(K, (x0 - 0.1, y0 - 0.1, WZ), (x1 + 0.1, y1 + 0.1, WZ + 0.35), blk[1], bevel=0.08)
    for x in (10.0, 36.0, 42.0):                                                       # cast posts on the south face
        bx(K, (x - 0.6, 46.0, 1.0), (x + 0.6, 46.6, WZ + 0.6), frame, bevel=0.1)
    for y in (10.0, 18.0, 38.0):                                                       # and on the east face
        bx(K, (46.0, y - 0.6, 1.0), (46.6, y + 0.6, WZ + 0.6), frame, bevel=0.1)
    K.box((38.6, 46.42, 3.0), (3.6, 0.12, 3.6), corR, rx=0.03, bevel=0.02); bolt_row(K, (37.2, 46.52, 4.6), (40.0, 46.52, 4.6), 4, M.dk, r=0.1)
    K.box((14.0, 46.4, 2.2), (2.6, 0.12, 2.0), patch, bevel=0.03)                     # a rendered repair
    # the breach in the east wall (y 28..33): stacked drums and a sheet of corrugated steel wired across
    for (y, z, m) in ((29.2, 1.0, M.rust), (31.8, 1.0, M.rustd), (30.5, 3.65, M.can)): drum(K, (45.0, y, z), m, M.dk, r=1.0, h=2.6)
    K.box((46.25, 30.5, 3.0), (0.12, 5.6, 3.8), corRY, ry=0.04, bevel=0.02)
    for (x, y) in ((8.0, 47.0), (14.5, 46.9), (35.0, 47.1), (47.1, 30.5), (47.0, 9.0), (42.0, 47.0), (47.2, 22.0)):
        for k in range(3): rock(K, (x + rnd.uniform(-0.8, 0.8), y + rnd.uniform(-0.4, 0.4), 1.1), rnd.uniform(0.25, 0.5), blk[k % 3], rnd)
    for (x, y) in ((24.0, 2.6), (2.7, 30.0)):                                         # rebar from broken tops
        for k in range(3): K.rod((x + k * 0.5, y, WZ + 0.2), (x + k * 0.5 + rnd.uniform(-0.3, 0.3), y + rnd.uniform(-0.2, 0.2), WZ + 1.3), 0.06, M.rustd, seg=4)
    # wall tops: sandbags along the south, concertina wire along the north and east
    sk = lambda x, y, layer: rnd.random() < 0.15
    sandbag_ring(K, [(9.5, 45.0), (17.6, 45.0)], WZ + 0.35, 1, M.sand, M.sand2, l=1.9, w=1.3, h=0.8, seed=4, skip=sk)
    sandbag_ring(K, [(30.4, 45.0), (38.6, 45.0)], WZ + 0.35, 1, M.sand, M.sand2, l=1.9, w=1.3, h=0.8, seed=5, skip=sk)
    wire = K.mat('f_wire', '#5a5650', 'metal')
    for (a, b) in (((5.0, 3.0, WZ + 0.95), (38.5, 3.0, WZ + 0.95)), ((45.0, 9.5, WZ + 0.95), (45.0, 27.5, WZ + 0.95))):
        concertina(K, a, b, 0.6, wire, loops_per=0.55, seed=int(a[0] + a[1]))
    # corner fighting positions on the wall: sandbag L's (a plank floor, an MG and a ladder up to the south-east one)
    for (pts, sd) in (([(9.0, 45.3), (2.7, 45.3), (2.7, 39.0)], 11), ([(39.0, 45.3), (45.3, 45.3), (45.3, 38.6)], 12), ([(39.0, 2.7), (45.3, 2.7), (45.3, 9.0)], 13)):
        sandbag_ring(K, pts, WZ + 0.35, 3, M.sand, M.sand2, l=1.8, w=1.25, h=0.75, seed=sd)
    bx(K, (40.0, 40.6, WZ + 0.35), (42.0, 42.6, WZ + 0.55), M.wd, bevel=0.03)                     # a plank floor in the corner
    K.rod((41.2, 43.4, 7.4), (42.0, 46.8, 7.9), 0.12, M.dark, seg=6); bx(K, (40.7, 42.6, 6.9), (41.7, 43.8, 7.6), M.dark, bevel=0.04)
    ladder(K, (40.4, 37.6, 1.05), (40.4, 39.4, WZ + 0.4), M.stl, w=0.9, normal=(0, 1, 0))
    K.rod((3.8, 42.0, 7.0), (2.4, 46.6, 7.4), 0.1, M.dark, seg=6)                                     # a rifle laid on the bags

    # ---- the gate: concrete-filled drum posts banded teal, the lift barrier raised, a mesh gate leaf pulled back ----------------
    for x in (17.2, 30.8):
        drum(K, (x, 45.0, 1.0), M.rustd, M.dk, r=1.0, h=4.6)
        for z in (2.2, 4.2): K.cyl((x, 45.0, z), 1.05, 0.45, teal, 'Z', seg=20, bevel=0.02)
        K.cyl((x, 45.0, 5.75), 0.9, 0.12, slab, 'Z', seg=18, bevel=0)
    bz = Vector((30.8, 45.0, 6.2)); dirn = Vector((-math.cos(1.15), 0, math.sin(1.15)))
    K.cyl(tuple(bz), 0.45, 1.2, M.dark, 'Y', seg=12)
    for k in range(6):
        a = bz + dirn * (k * 1.9 + 0.3); b = bz + dirn * ((k + 1) * 1.9 + 0.3); K.rod(a, b, 0.22, teal if k % 2 else pale, seg=10)
    K.box(tuple(bz - dirn * 1.6), (1.4, 1.0, 1.4), M.dk, ry=-1.15, bevel=0.05)
    lampbox(K, (17.2, 45.0, 7.0), (0, 1, 0), M.dark, M.lamp, 0.7)
    for x in (31.6, 38.4): K.rod((x, 43.4, 1.05), (x, 43.4, 4.6), 0.1, M.stl, seg=6)               # the gate leaf, open behind the wall
    for z in (1.4, 4.4): K.rod((31.6, 43.4, z), (38.4, 43.4, z), 0.09, M.stl, seg=6)
    for k in range(12): K.rod((31.6 + k * 0.6, 43.4, 1.4), (31.6 + k * 0.6, 43.4, 4.4), 0.03, M.stl, seg=3)
    # the ID plate on the wall beside the gate (teal, an insignia slot, bare until the owner supplies a design)
    bx(K, (11.6, 46.3, 1.9), (15.6, 46.55, 4.7), teald, bevel=0.04)
    insignia_plate(K, (13.6, 46.57, 3.3), (0, 1, 0), 2.5, aspect=1.35, name='f_gsign')

    # ---- the emplacements in front (sandbag horseshoes); the west one under a camouflage net, an MG in the east one ----------------
    for (x0, x1) in ((8.0, 16.0), (32.0, 40.0)):
        sandbag_ring(K, [(x0, 34.4), (x0, 39.6), (x1, 39.6), (x1, 34.4)], 1.05, 3, M.sand, M.sand2, l=1.9, w=1.3, h=0.8, seed=int(x0))
    crate(K, M, (10.4, 35.6, 1.05), (2.2, 1.4, 1.2), m=M.can); crate(K, M, (33.6, 35.4, 1.05), (2.0, 1.4, 1.1), m=M.can)
    K.rod((36.0, 37.6, 3.2), (36.8, 41.6, 3.6), 0.14, M.dark, seg=6); bx(K, (35.4, 36.8, 2.6), (36.6, 38.2, 3.4), M.dark, bevel=0.04)
    for (dx, dy) in ((-0.5, -0.6), (0.5, -0.6), (0.0, 0.7)): K.rod((36.0, 37.4, 2.7), (36.0 + dx, 37.4 + dy, 2.5 - 1.4 + 0.1), 0.06, M.dark, seg=4)
    bx(K, (35.0, 35.6, 1.05), (37.0, 36.4, 1.9), M.olive, bevel=0.04)                              # an ammunition box
    for (x, y) in ((7.4, 33.6), (16.6, 33.6), (7.4, 40.4), (16.6, 40.4)): K.rod((x, y, 1.0), (x, y, 6.6), 0.13, M.wd, seg=6)
    net = net_mat('f_net', net_rgba(256, seed=27)); rows = []
    for i in range(14):
        x = 6.6 + 10.8 * i / 13; row = []
        for j in range(10):
            y = 32.8 + 8.4 * j / 9; z = 6.8 - 0.5 * math.sin(math.pi * i / 13) * math.sin(math.pi * j / 9) + 0.15 * math.sin(i * 1.3 + j)
            if x < 7.2: z -= (7.2 - x) * 3.0
            if y > 40.8: z -= (y - 40.8) * 3.0
            row.append((x, y, z))
        rows.append(row)
    sheet(K, rows, net, name='net_emp')

    # ---- the command block: a re-used industrial building. The core, a plinth, the cast frame (columns and ring beam), the
    # rendered infill between the columns round the openings, a parapet with teal coping ----------------------------------------
    bx(K, (10.0, 8.0, 1.0), (37.6, 29.6, 10.0), core, bevel=0.1)
    bx(K, (9.6, 7.6, 1.0), (38.5, 30.5, 1.7), K.mat('f_foot', '#5f5a4c', 'wall'), bevel=0.1)
    colS = (10.0, 19.6, 28.4, 38.0); colE = (8.0, 15.4, 22.6, 30.0)
    for x in colS: bx(K, (x - 0.65, 29.4, 1.0), (x + 0.65, 30.4, 10.0), frame, bevel=0.1)
    for y in colE: bx(K, (37.4, y - 0.65, 1.0), (38.4, y + 0.65, 10.0), frame, bevel=0.1)
    bx(K, (9.5, 7.5, 9.2), (38.5, 30.5, 10.4), frame, bevel=0.1)                                      # the ring beam
    bx(K, (9.6, 7.6, 10.4), (38.4, 30.4, 10.6), slab2, bevel=0.05)                                     # the roof slab's edge
    for (a, b) in (((9.5, 29.8), (38.5, 30.5)), ((37.8, 7.5), (38.5, 30.5)), ((9.5, 7.5), (38.5, 8.2)), ((9.5, 7.5), (10.2, 30.5))):
        bx(K, (a[0], a[1], 10.6), (b[0], b[1], 11.5), frame, bevel=0.06)
        bx(K, (a[0] - 0.05, a[1] - 0.05, 11.5), (b[0] + 0.05, b[1] + 0.05, 11.75), teal, bevel=0.04)
    bx(K, (10.2, 8.2, 10.5), (37.8, 29.8, 10.62), K.mat('f_roof', '#77715f', 'ground'), bevel=0)     # the roof (bitumen patched)
    for (x, y, w, h) in ((14.0, 22.0, 4.0, 3.0), (31.0, 26.0, 3.0, 2.4)): bx(K, (x, y, 10.6), (x + w, y + h, 10.66), M.dk, bevel=0)
    # openings: (face, u0, u1, z0, z1)
    DOOR = (22.4, 25.6, 1.7, 8.0); WSW = (12.4, 17.2, 4.4, 8.0); WSE = (30.8, 35.6, 4.4, 8.0); WEN = (9.4, 14.0, 4.4, 8.0); WES = (24.0, 28.6, 4.4, 8.0)
    for (u0, u1), holes in (((10.65, 18.95), [WSW]), ((20.25, 27.75), [DOOR]), ((29.05, 37.35), [WSE])):
        infill(K, 'S', u0, u1, 1.7, 9.2, 29.6, 0.45, rend, [h for h in holes if h], rnd)
    for (u0, u1), holes in (((8.65, 14.75), [WEN]), ((16.05, 21.95), []), ((23.25, 29.35), [WES])):
        infill(K, 'E', u0, u1, 1.7, 9.2, 37.6, 0.45, rend, holes, rnd)
    # weathering: a rendered patch, a hairline crack (a dark seam), a stain below the roof's scupper
    bx(K, (11.0, 30.03, 2.2), (14.2, 30.12, 3.9), patch, bevel=0.02)
    for (a, b) in (((27.2, 30.06, 9.1), (26.4, 30.06, 7.2)), ((26.4, 30.06, 7.2), (26.9, 30.06, 5.4))): K.rod(a, b, 0.035, M.dk, seg=4)
    K.box((34.0, 30.55, 10.0), (0.6, 0.9, 0.35), M.stl, bevel=0.03)                                     # a scupper
    bx(K, (33.6, 30.05, 3.0), (34.4, 30.08, 9.8), K.mat('f_stain', '#5c5446', 'wall'), bevel=0)
    stain = K.mat('f_stain2', '#6a604f', 'wall')
    for (x0, x1) in ((15.0, 16.4), (29.4, 30.2), (35.6, 36.8)): bx(K, (x0, 30.04, 8.0 - (x1 - x0) * 1.5), (x1, 30.07, 9.2), stain, bevel=0)
    for (y0, y1) in ((10.0, 11.8), (19.0, 20.0), (27.0, 28.8)): bx(K, (38.04, y0, 7.6 - (y1 - y0)), (38.07, y1, 9.2), stain, bevel=0)
    for (x, z) in ((17.6, 2.6), (11.4, 6.4), (36.2, 3.0)):                                                       # spalls: block showing
        for k in range(3): bx(K, (x + (k % 2) * 0.62, 30.0, z + k * 0.45), (x + (k % 2) * 0.62 + 0.58, 30.08, z + k * 0.45 + 0.4), blk[k % 3], bevel=0.01)
    for (y, z) in ((17.8, 2.4), (27.4, 2.2)):
        for k in range(3): bx(K, (38.0, y + (k % 2) * 0.62, z + k * 0.45), (38.08, y + (k % 2) * 0.62 + 0.58, z + k * 0.45 + 0.4), blk[k % 3], bevel=0.01)
    # a corrugated patch bolted over a broken panel (south face, the bay east of the door)
    riveted(K, (27.0, 30.2, 3.0), (1.3, 0.12, 2.4), corR, M.dk, face='S')

    # the protected command entrance: blast walls either side, a steel deck roof sandbagged on top, a teal fascia, the steel door
    # ajar on a lit hall, a lamp; a T-wall chicane in front with sandbag wings; a camouflage curtain at the side
    for x0 in (19.9,):                                                                                 # the west blast wall
        bx(K, (x0, 30.1, 1.05), (x0 + 1.0, 34.8, 7.6), frame, bevel=0.1)
        for z in (2.9, 4.9): bx(K, (x0 - 0.02, 30.3, z - 0.04), (x0 + 1.02, 34.6, z + 0.04), core, bevel=0)
    for y in (30.5, 34.9): K.cyl((27.7, y, 4.3), 0.22, 6.6, M.stl, 'Z', seg=10)                       # the east side: steel posts, sandbags
    sandbag_ring(K, [(27.7, 30.9), (27.7, 34.6)], 1.05, 3, M.sand, M.sand2, l=1.6, w=1.15, h=0.72, seed=46)
    hang_lamp(K, M, (24.0, 32.6, 7.6), drop=0.9, r=0.4)
    bx(K, (19.6, 29.9, 7.6), (28.4, 35.4, 8.0), M.stl, bevel=0.04)
    bolt_row(K, (20.0, 35.45, 7.8), (28.0, 35.45, 7.8), 9, M.dk, r=0.09)
    bx(K, (19.5, 35.3, 7.0), (28.5, 35.55, 7.9), teal, bevel=0.03)
    sandbag_ring(K, [(20.2, 34.6), (27.8, 34.6)], 8.0, 2, M.sand, M.sand2, l=1.8, w=1.2, h=0.7, seed=41)
    sandbag_ring(K, [(20.2, 31.6), (27.8, 31.6)], 8.0, 1, M.sand, M.sand2, l=1.8, w=1.2, h=0.7, seed=42)
    sandbag_ring(K, [(20.2, 33.1), (27.8, 33.1)], 8.0, 1, M.sand, M.sand2, l=1.8, w=1.2, h=0.7, seed=43)
    bx(K, (DOOR[0], 29.7, DOOR[2]), (DOOR[1], 30.0, DOOR[3]), inside, bevel=0)                     # the lit hall behind
    for x in (DOOR[0] - 0.25, DOOR[1] + 0.25): bx(K, (x - 0.25, 29.9, 1.7), (x + 0.25, 30.35, DOOR[3] + 0.3), teald, bevel=0.03)
    bx(K, (DOOR[0] - 0.5, 29.9, DOOR[3]), (DOOR[1] + 0.5, 30.35, DOOR[3] + 0.5), teald, bevel=0.03)
    hx = DOOR[0]; ang = 0.6; L = DOOR[1] - DOOR[0] - 0.2                                                  # the leaf, hinged west, ajar
    K.box((hx + 0.1 + math.cos(ang) * L / 2, 30.15 + math.sin(ang) * L / 2, (DOOR[2] + DOOR[3]) / 2), (L, 0.18, DOOR[3] - DOOR[2] - 0.15), door, rz=ang, bevel=0.03)
    bx(K, (21.0, 30.4, 1.0), (27.0, 31.8, 1.5), slab2, bevel=0.06)
    lampbox(K, (24.0, 30.4, 9.1), (0, 1, 0), M.dark, M.lamp, 0.6)
    bx(K, (20.6, 36.4, 1.05), (27.4, 37.8, 1.7), frame, bevel=0.08)                                    # the T-wall: foot and blade
    bx(K, (20.8, 36.8, 1.7), (27.2, 37.4, 4.9), frame, bevel=0.1)
    bx(K, (20.75, 37.4, 3.6), (27.25, 37.46, 4.1), teal, bevel=0)
    for k in range(4): K.cyl((21.4 + k * 1.75, 37.1, 4.9), 0.1, 0.4, M.rustd, 'Z', seg=6, bevel=0)    # its lifting eyes
    sandbag_ring(K, [(18.6, 31.2), (18.6, 36.6)], 1.05, 3, M.sand, M.sand2, l=1.7, w=1.2, h=0.75, seed=44)
    sandbag_ring(K, [(30.0, 32.4), (30.0, 35.2)], 1.05, 2, M.sand, M.sand2, l=1.7, w=1.2, h=0.75, seed=45)
    rows = []
    for i in range(6):
        z = 7.6 - 6.0 * i / 5; rows.append([(19.85, 30.3 + 4.4 * j / 7 + 0.1 * math.sin(i * 2 + j), z) for j in range(8)])
    sheet(K, rows, net, name='net_door')

    # windows: south-west sandbagged to the sill, a propped steel shutter; south-east bricked up in fresh block with a firing slit;
    # east-north a welded grille and an air conditioner; east-south boarded with plywood, sandbags in front
    gl = M.gl
    u0, u1, z0, z1 = WSW
    bx(K, (u0, 29.75, z0), (u1, 29.85, z1), gl, bevel=0); bx(K, (u0 + 0.3, 29.65, z0 + 0.3), (u1 - 0.3, 29.7, z1 - 0.3), M.warm, bevel=0)
    for k in range(5): bx(K, (u0 + 0.2 + k * 0.95, 29.8, z0), (u0 + 0.32 + k * 0.95, 30.0, z1), M.dark, bevel=0)
    bx(K, (u0 - 0.3, 29.9, z0 - 0.45), (u1 + 0.3, 30.6, z0), frame, bevel=0.04)
    for k in range(3): sandbag(K, (u0 + 0.9 + k * 1.5, 30.9, z0 + 0.3), 0.0, M.sand if k % 2 else M.sand2, l=1.5, w=1.1, h=0.7)
    sandbag(K, (u0 + 1.7, 30.9, z0 + 0.95), 0.05, M.sand2, l=1.5, w=1.1, h=0.65)
    K.box(((u0 + u1) / 2, 31.0, z1 + 0.75), (u1 - u0 + 0.4, 0.16, 2.0), M.rust, rx=-0.9, bevel=0.03)
    K.rod((u0 + 0.3, 30.1, z1 - 0.1), (u0 + 0.3, 31.5, z1 + 1.1), 0.05, M.dark, seg=4)
    u0, u1, z0, z1 = WSE
    for j in range(5):
        for i in range(4):
            off = 0.6 if j % 2 else 0.0; xa = u0 + i * 1.2 + off; xb = min(u1, xa + 1.12)
            if xa >= u1 - 0.1: continue
            if j == 3 and 1 <= i <= 2: continue
            bx(K, (xa, 29.7, z0 + j * 0.72), (xb, 30.0 + rnd.uniform(-0.03, 0.03), z0 + j * 0.72 + 0.66), fresh, bevel=0.03)
    bx(K, (u0 + 1.2, 29.6, z0 + 2.16), (u0 + 3.6, 29.7, z0 + 2.82), M.blk, bevel=0)
    if True:
        bx(K, (u0 - 0.6, 30.0, z0 + 3.6), (u1 + 0.6, 30.3, z0 + 3.95), frame, bevel=0.03)
    u0, u1, z0, z1 = WEN
    bx(K, (37.75, u0, z0), (37.85, u1, z1), gl, bevel=0); bx(K, (37.65, u0 + 0.3, z0 + 0.3), (37.7, u1 - 0.3, z1 - 0.3), M.warm, bevel=0)
    for k in range(6): bx(K, (38.0, u0 + 0.35 + k * 0.78, z0), (38.15, u0 + 0.47 + k * 0.78, z1), M.dark, bevel=0)
    for z in (z0 + 1.2, z0 + 2.4): bx(K, (38.0, u0, z - 0.06), (38.15, u1, z + 0.06), M.dark, bevel=0)
    bx(K, (37.9, u0 - 0.3, z0 - 0.4), (38.5, u1 + 0.3, z0), frame, bevel=0.04)
    bx(K, (38.4, 10.2, 2.0), (39.7, 13.2, 3.6), K.mat('f_ac', '#c9c3b2', 'paint'), bevel=0.08)       # the air conditioner
    K.cyl((39.72, 11.7, 2.8), 0.62, 0.06, M.dark, 'X', seg=18, bevel=0)
    for z in (2.15,): K.rod((38.4, 10.4, z), (39.6, 10.4, 1.9), 0.04, M.stl, seg=4)
    u0, u1, z0, z1 = WES
    bx(K, (37.75, u0, z0), (37.85, u1, z1), gl, bevel=0)
    K.box((38.15, (u0 + u1) / 2 - 0.4, (z0 + z1) / 2), (0.12, u1 - u0 - 0.6, z1 - z0 + 0.1), ply, rx=0.03, bevel=0.02)
    for (y, z) in ((u0 + 0.4, z0 + 0.4), (u1 - 1.2, z0 + 0.4), (u0 + 0.4, z1 - 0.4), (u1 - 1.2, z1 - 0.4)): K.cyl((38.24, y, z), 0.07, 0.08, M.dk, 'X', seg=6, bevel=0)
    bx(K, (37.9, u0 - 0.3, z0 - 0.4), (38.5, u1 + 0.3, z0), frame, bevel=0.04)
    sandbag_ring(K, [(39.0, u0 - 0.2), (39.0, u1 + 0.2)], 1.05, 4, M.sand, M.sand2, l=1.6, w=1.1, h=0.72, seed=51)
    # the ID plate on the east face (teal, an insignia slot) and a flood lamp over it
    bx(K, (38.4, 16.6, 3.8), (38.65, 20.9, 7.6), teald, bevel=0.04)
    insignia_plate(K, (38.67, 18.75, 5.7), (1, 0, 0), 3.4, aspect=1.05, name='f_esign')
    for (y, z) in ((16.9, 4.1), (20.6, 4.1), (16.9, 7.3), (20.6, 7.3)): K.cyl((38.7, y, z), 0.1, 0.1, M.brass, 'X', seg=6, bevel=0)
    lampbox(K, (38.4, 18.75, 8.6), (1, 0, 0), M.dark, M.lamp, 0.6)
    # a welded ladder up the east face to the roof (a field modification), its hoops over the parapet
    ladder(K, (38.75, 25.4, 1.05), (38.75, 25.4, 12.4), M.stl, w=1.0, normal=(1, 0, 0))
    for s in (-0.5, 0.5): K.rod((38.75, 25.4 + s, 12.4), (37.9, 25.4 + s, 11.75), 0.08, M.stl, seg=6)

    # ---- the roof: the radio room (corrugated steel, built on), water tanks, the air-recognition panel in teal, the dish, the
    # mast, radio cabinets and whips, a sandbagged look-out, a camouflage net over the west half on poles ------------------------
    RZ = 10.62
    # the radio room: x 11..20, y 9..17, a mono-pitch roof falling north
    bx(K, (11.0, 9.0, RZ), (20.0, 17.0, 14.6), core, bevel=0.05)
    for x in (11.0, 20.0):
        for y in (9.0, 17.0): bx(K, (x - 0.25, y - 0.25, RZ), (x + 0.25, y + 0.25, 15.0), M.stl, bevel=0.03)
    bx(K, (11.0, 17.0, RZ), (20.0, 17.15, 14.9), corS, bevel=0.02)
    bx(K, (20.0, 9.0, RZ), (20.15, 17.0, 14.9), corE, bevel=0.02)
    bx(K, (14.6, 17.12, RZ + 0.1), (14.8 + 4.0, 17.2, 13.3), corR, bevel=0.01)                         # a rusty sheet replaced
    khull(K, [(10.4, 8.4, 14.1), (20.6, 8.4, 14.1), (10.4, 17.7, 15.4), (20.6, 17.7, 15.4),
              (10.4, 8.4, 14.3), (20.6, 8.4, 14.3), (10.4, 17.7, 15.6), (20.6, 17.7, 15.6)], corRY, bevel=0.02, name='rr_roof')
    bx(K, (12.0, 17.15, RZ + 0.1), (14.0, 17.45, 14.0), teal, bevel=0.03)                                 # its door, painted teal
    K.cyl((13.7, 17.5, 12.2), 0.08, 0.3, M.brass, 'Y', seg=6, bevel=0)
    bx(K, (20.15, 11.0, 12.4), (20.3, 14.6, 14.2), gl, bevel=0); bx(K, (20.15, 10.8, 12.2), (20.45, 14.8, 12.4), M.stl, bevel=0)
    K.box((20.9, 12.8, 14.6), (0.12, 4.0, 1.4), corR, ry=0.7, bevel=0.02)
    K.cyl((12.4, 10.2, 16.6), 0.22, 3.2, M.dark, 'Z', seg=10); K.cyl((12.4, 10.2, 18.3), 0.45, 0.3, M.dark, 'Z', seg=10, r2=0.2)   # a stove pipe
    bx(K, (16.0, 17.2, 11.4), (18.6, 18.4, 12.6), K.mat('f_ac2', '#c2bba8', 'paint'), bevel=0.06)
    # water tanks: a black one on a steel stand, a pale one on the slab, their pipes down
    for (x, y) in ((22.4, 9.6), (25.0, 9.6), (22.4, 12.2), (25.0, 12.2)): K.rod((x, y, RZ), (x, y, 12.8), 0.12, M.stl, seg=6)
    bx(K, (22.0, 9.2, 12.8), (25.4, 12.6, 13.0), M.stl, bevel=0.03)
    tank(K, (23.7, 10.9, 13.0), 1.45, 2.6, blacktank, M.dk)
    tank(K, (27.4, 10.4, RZ), 1.2, 2.2, beigetank, M.dk)
    K.rod((23.7, 12.4, 13.2), (23.7, 12.4, RZ), 0.08, M.stl, seg=6); K.rod((23.7, 12.4, RZ + 0.1), (21.0, 12.4, RZ + 0.1), 0.08, M.stl, seg=6)
    # the air-recognition panel: teal canvas pegged out on the slab, its ropes to the parapet
    rows = []
    for i in range(12):
        x = 22.6 + 8.4 * i / 11; rows.append([(x, 19.6 + 8.6 * j / 9, RZ + 0.08 + 0.06 * math.sin(i * 1.4 + j * 0.9) + 0.05 * (i % 3 == 0)) for j in range(10)])
    o = sheet(K, rows, tealc, name='airpanel'); o.modifiers.new('sol', 'SOLIDIFY').thickness = 0.06
    for (x, y) in ((22.6, 19.6), (31.0, 19.6), (22.6, 28.2), (31.0, 28.2)): K.rod((x, y, RZ + 0.12), (x + (0.6 if x > 26 else -0.6), y + (0.6 if y > 24 else -0.6), RZ + 0.05), 0.04, M.rope, seg=4)
    for (x, y) in ((24.0, 21.0), (29.6, 26.8), (26.8, 23.8)): rock(K, (x, y, RZ + 0.25), 0.45, M.stone, rnd)
    # the sandbagged look-out at the south-east corner of the roof
    sandbag_ring(K, [(32.4, 29.3), (37.4, 29.3), (37.4, 25.0)], RZ, 3, M.sand, M.sand2, l=1.7, w=1.15, h=0.72, seed=61)
    K.rod((36.0, 28.0, 12.9), (37.0, 31.4, 13.3), 0.11, M.dark, seg=6); bx(K, (35.5, 27.2, 12.4), (36.5, 28.4, 13.1), M.dark, bevel=0.04)
    crate(K, M, (33.2, 26.2, RZ), (1.6, 1.1, 1.0), m=M.can)
    # the satellite dish on a ballast frame (concrete blocks on its feet), facing south and up
    DX, DY = 34.6, 18.4
    bx(K, (DX - 1.9, DY - 1.9, RZ), (DX + 1.9, DY + 1.9, RZ + 0.25), M.stl, bevel=0.03)
    for (x, y) in ((DX - 1.4, DY - 1.4), (DX + 1.4, DY - 1.4), (DX - 1.4, DY + 1.4), (DX + 1.4, DY + 1.4)): bx(K, (x - 0.5, y - 0.5, RZ + 0.25), (x + 0.5, y + 0.5, RZ + 0.95), slab, bevel=0.06)
    K.cyl((DX, DY, RZ + 1.6), 0.18, 2.8, M.stl, 'Z', seg=10)
    for (x, y) in ((DX - 1.5, DY), (DX, DY - 1.5)): K.rod((x, y, RZ + 0.3), (DX, DY, RZ + 2.4), 0.07, M.stl, seg=5)
    dd = Vector((0.12, 0.86, 0.5)).normalized()
    dish(K, Vector((DX, DY, RZ + 3.4)) + dd * 0.2, dd, 2.5, 0.62, dishm, M.stl)
    K.rod((DX, DY, RZ + 3.0), tuple(Vector((DX, DY, RZ + 3.4)) + dd * 0.15), 0.15, M.stl, seg=8)
    # the mast (the game's post at (31, 13) to 21 and its cross-arm x 26..36 at 20): a lattice mast on a base plate, the cross-arm
    # with insulators and a wire dipole, a yagi, a whip and a red lamp on top; guys to the parapet; its cabinet and the lead-ins
    MX, MY = 31.0, 13.0
    bx(K, (MX - 1.3, MY - 1.3, RZ), (MX + 1.3, MY + 1.3, RZ + 0.4), M.dk, bevel=0.04)
    lattice_leg(K, MX, MY, RZ + 0.4, 20.6, M.stl, w=1.2, step=2.0)
    K.cyl((MX, MY, 21.6), 0.22, 2.2, M.stl, 'Z', seg=10); K.rod((MX, MY, 22.6), (MX, MY, 24.2), 0.05, M.dark, seg=4)
    K.cyl((MX, MY, 22.85), 0.24, 0.45, M.avn, 'Z', seg=10, bevel=0)
    K.rod((26.0, MY, 20.2), (36.0, MY, 20.2), 0.16, M.dark, seg=8)
    for x in (26.3, 35.7):
        for k in range(3): K.cyl((x, MY, 19.8 - k * 0.32), 0.24, 0.22, M.ins, 'Z', seg=10, bevel=0)
    for x in (26.3, 35.7): K.rod((x, MY, 18.9), (MX + (x - MX) * 0.18, MY + 0.3, 15.0), 0.035, M.dark, seg=4)
    # a yagi on a side arm at z 17.6, pointing south-east
    yb = Vector((MX + 0.6, MY + 0.6, 17.6)); yd = Vector((0.55, 0.83, 0.0)).normalized(); yp = Vector((-yd.y, yd.x, 0))
    K.rod(yb, yb + yd * 4.2, 0.07, M.galv, seg=6)
    for k in range(7):
        p = yb + yd * (0.5 + k * 0.6); hl = 1.0 - k * 0.06; K.rod(p - yp * hl, p + yp * hl, 0.035, M.galv, seg=4)
    for (gx, gy, gz) in ((10.4, 8.0, 11.5), (37.9, 8.0, 11.5), (37.9, 22.0, 11.5), (21.0, 22.0, 10.9)):
        K.rod((MX, MY, 20.2), (gx, gy, gz), 0.03, M.rope, seg=4); K.rod((MX, MY, 16.4), (gx, gy, gz), 0.03, M.rope, seg=4)
    bx(K, (MX + 1.6, MY + 1.0, RZ), (MX + 3.8, MY + 2.6, RZ + 2.2), M.radio, bevel=0.06)
    bx(K, (MX + 1.7, MY + 2.6, RZ + 0.4), (MX + 3.7, MY + 2.7, RZ + 2.0), M.dk, bevel=0)
    for k in range(3): K.cyl((MX + 2.1 + k * 0.6, MY + 2.75, RZ + 1.5), 0.12, 0.1, M.brass, 'Y', seg=8, bevel=0)
    for (wx, wy, h) in ((19.2, 9.6, 6.5), (36.6, 9.4, 5.0), (21.0, 29.0, 4.5)):
        K.cyl((wx, wy, RZ + 0.3), 0.32, 0.6, M.dk, 'Z', seg=8); K.rod((wx, wy, RZ + 0.5), (wx + 0.15, wy, RZ + 0.5 + h), 0.06, M.dark, seg=4)
    K.cyl((19.2, 9.6, RZ + 0.5 + 6.5), 0.1, 0.2, M.dark, 'Z', seg=6, bevel=0)
    # cables over the roof: the radio room to the mast cabinet, the cabinet to the mast, a lead from the ladder side down the face
    cable(K, [(20.1, 15.2, 13.6), (MX + 1.6, MY + 1.6, RZ + 1.6)], 0.06, M.rub, sag=0.9, n=10)
    cable(K, [(MX + 1.8, MY + 1.2, RZ + 2.0), (MX + 0.5, MY + 0.5, 15.6)], 0.05, M.rub, sag=0.3, n=5)
    cable(K, [(DX - 0.3, DY - 0.6, RZ + 2.0), (MX + 2.6, MY + 2.4, RZ + 1.0)], 0.05, M.rub, sag=0.2, n=6)
    # the camouflage net over the roof's south-west quarter (a shaded work area: a bench, crates), on poles, draped over the parapet
    for (x, y, h) in ((11.0, 19.0, 14.4), (21.4, 19.0, 14.4), (21.4, 29.2, 13.8), (11.0, 29.2, 13.8)): K.rod((x, y, RZ), (x, y, h), 0.12, M.wd, seg=6)
    bx(K, (13.0, 20.6, RZ), (19.0, 21.8, RZ + 1.4), M.wd, bevel=0.04); crate(K, M, (16.6, 26.6, RZ), (2.0, 1.4, 1.2), m=M.can)
    chair(K, (14.6, 24.0, RZ), 2.6, plast)
    rows = []
    for i in range(15):
        x = 8.6 + 14.4 * i / 14; row = []
        for j in range(13):
            y = 18.0 + 13.6 * j / 12
            z = 14.4 - 0.05 * (y - 18.0) - 0.5 * math.sin(math.pi * (x - 8.6) / 14.4) * math.sin(math.pi * (y - 18.0) / 13.6) + 0.12 * math.sin(i * 1.3 + j * 0.7)
            if x < 10.2: z -= (10.2 - x) * 3.4
            if y > 30.6: z -= (y - 30.6) * 4.0
            if x > 22.0: z -= (x - 22.0) * 2.4
            row.append((x, y, z))
        rows.append(row)
    sheet(K, rows, net, name='net_roof')

    # ---- the east yard: the generator under its lean-to, exhaust, fuel; the cables on timber poles to the building and the gate ----
    for (x, y, h) in ((39.3, 9.6, 8.6), (43.6, 9.6, 7.6), (39.3, 19.4, 8.6), (43.6, 19.4, 7.6)): K.rod((x, y, 1.0), (x, y, h), 0.16, M.wd, seg=6)
    for y in (9.6, 19.4): K.rod((39.3, y, 8.5), (43.6, y, 7.5), 0.1, M.wd2, seg=6)
    rows = []
    for i in range(9):
        y = 8.8 + 11.4 * i / 8; row = []
        for j in range(8):
            x = 38.7 + 5.6 * j / 7; z = 8.6 - 0.19 * (x - 38.7) - 0.45 * math.sin(math.pi * i / 8) + 0.1 * math.sin(i * 1.7 + j)
            if x > 43.8: z -= (x - 43.8) * 3.0
            row.append((x, y, z))
        rows.append(row)
    sheet(K, rows, net, name='net_gen')
    bx(K, (39.6, 11.0, 1.05), (43.4, 18.2, 1.5), M.stl, bevel=0.04)                                   # skid
    gen = K.mat('f_gen', '#56603b', 'paint', k_age=1.8)
    bx(K, (39.9, 11.4, 1.5), (43.1, 17.8, 4.4), gen, bevel=0.12)
    louvres(K, 'E', (43.15, 13.0, 3.0), 2.4, 2.0, 7, M.dark); louvres(K, 'E', (43.15, 16.2, 3.0), 2.4, 2.0, 7, M.dark)
    bx(K, (40.4, 17.8, 2.0), (42.6, 18.1, 4.0), M.dk, bevel=0.03)                                        # its panel
    for (x, z) in ((40.9, 3.4), (41.5, 3.4), (42.1, 3.4)): K.cyl((x, 18.15, z), 0.14, 0.1, M.ins, 'Y', seg=8, bevel=0)
    K.cyl((41.5, 18.15, 2.6), 0.1, 0.1, M.avn, 'Y', seg=8, bevel=0)
    for x in (40.3, 42.7): K.cyl((x, 14.6, 4.5), 0.2, 0.2, M.dark, 'Z', seg=8, bevel=0)
    K.rod((40.6, 12.2, 4.4), (40.6, 12.2, 7.8), 0.24, M.dark, seg=10)                                    # the exhaust through the roof
    K.rod((40.6, 12.2, 7.8), (40.6, 12.2, 9.9), 0.22, M.rustd, seg=10); K.cyl((40.6, 12.2, 10.1), 0.45, 0.2, M.dark, 'Z', seg=10, r2=0.2)
    K.cyl((40.6, 12.2, 8.75), 0.9, 0.04, K.mat('f_soot', '#1f1d1a', 'ground'), 'Z', seg=16, bevel=0)
    drum(K, (42.4, 20.6, 1.05), M.rust, M.dk, r=0.95, h=2.8); drum(K, (42.6, 22.8, 1.05), M.can, M.dk, r=0.95, h=2.8)
    drum(K, (40.4, 21.0, 1.05), M.rustd, M.dk, r=0.95, h=2.8)
    K.rod((40.4, 21.0, 3.9), (41.1, 18.1, 2.2), 0.06, M.rub, seg=5)                                       # the fuel line
    jerrycans(K, M, [(40.0, 27.6), (41.4, 27.8), (42.8, 27.6)], alt=M.rust)
    torus(K, (41.3, 25.1, 1.15), 0.9, 0.09, M.rub, seg=24, rseg=6); torus(K, (41.3, 25.1, 1.33), 0.85, 0.09, M.rub, seg=24, rseg=6)
    # timber poles with cross-arms and insulators; the cables strung between them
    pa, pb, pc = (42.8, 24.2), (42.8, 37.4), (9.6, 42.6)
    for (x, y) in (pa, pb, pc):
        K.rod((x, y, 1.0), (x, y, 10.8), 0.2, M.wd, seg=8)
        bx(K, (x - 1.0, y - 0.12, 10.0), (x + 1.0, y + 0.12, 10.3), M.wd2, bevel=0.02)
        for s in (-0.8, 0.8): K.cyl((x + s, y, 10.45), 0.12, 0.3, M.ins, 'Z', seg=8, bevel=0)
    cable(K, [(41.5, 18.2, 3.8), (41.5, 18.6, 6.5), (pa[0] - 0.8, pa[1], 10.5)], 0.07, M.rub, sag=0.3, n=8)
    cable(K, [(pa[0] - 0.8, pa[1], 10.5), (38.55, 21.6, 8.6)], 0.06, M.rub, sag=0.9, n=10)
    cable(K, [(pa[0] + 0.8, pa[1], 10.5), (pb[0] + 0.8, pb[1], 10.5)], 0.06, M.rub, sag=1.1, n=12)
    cable(K, [(pb[0] - 0.8, pb[1], 10.5), (40.6, 43.4, 9.6)], 0.05, M.rub, sag=0.5, n=8)
    cable(K, [(pb[0] - 0.8, pb[1], 10.5), (36.5, 37.6, 4.2)], 0.05, M.rub, sag=0.7, n=8)
    cable(K, [(38.55, 21.6, 8.6), (38.6, 21.4, 11.9), (35.0, 20.4, 11.0)], 0.06, M.rub, sag=0.3, n=8)
    bx(K, (38.5, 20.9, 7.4), (39.1, 22.3, 9.0), M.stl, bevel=0.05)                                      # a junction box on the wall
    cable(K, [(38.8, 22.3, 7.6), (38.8, 23.2, 4.8), (38.6, 24.4, 4.2)], 0.05, M.rub, sag=0.2, n=6)
    cable(K, [(pa[0], pa[1] - 0.12, 10.2), (30.8, 45.0, 8.6)], 0.05, M.rub, sag=1.6, n=14)              # to the gate's lamp
    cable(K, [(30.8, 45.0, 8.6), (pc[0] + 0.8, pc[1], 10.5)], 0.05, M.rub, sag=1.6, n=14)
    lampbox(K, (30.8, 45.0, 8.2), (0, 1, 0), M.dark, M.lamp, 0.7)
    K.rod((30.8, 45.0, 6.0), (30.8, 45.0, 8.6), 0.1, M.stl, seg=6)

    # ---- the west yard: laundry, the map table with chairs and a radio, a tea kettle on a burner, crates, a wheelbarrow ---------
    for y in (12.0, 26.0): K.rod((6.4, y, 1.0), (6.4, y, 7.2), 0.12, M.wd, seg=6)
    cable(K, [(6.4, 12.0, 7.0), (6.4, 26.0, 7.0)], 0.03, M.rope, sag=0.5, n=10)
    cloth = [K.mat('f_c1', '#d8d2c2', 'cloth'), K.mat('f_c2', '#7b3a2c', 'cloth'), K.mat('f_c3', '#5c6040', 'cloth'),
             K.mat('f_c4', '#b49a6a', 'cloth'), K.mat('f_c5', '#3c4a4e', 'cloth')]
    for k, (y, hh, w) in enumerate(((13.6, 2.2, 1.6), (15.6, 1.6, 1.4), (17.6, 2.6, 1.8), (20.0, 1.4, 1.2), (21.8, 2.0, 1.6), (24.0, 2.4, 1.4))):
        t = (y - 12.0) / 14.0; zt = 7.0 - 0.5 * 4 * t * (1 - t)
        K.box((6.4, y, zt - hh / 2), (0.08, w, hh), cloth[k % 5], rz=0.05 * (k % 3 - 1), rx=0.06 * (k % 2), bevel=0.0)
    bx(K, (5.0, 31.4, 3.4), (9.2, 34.4, 3.7), M.wd, bevel=0.04)
    for (x, y) in ((5.3, 31.7), (8.9, 31.7), (5.3, 34.1), (8.9, 34.1)): K.rod((x, y, 1.05), (x, y, 3.4), 0.1, M.wd, seg=6)
    bx(K, (5.4, 31.8, 3.7), (7.8, 33.6, 3.76), K.mat('f_map', '#a89a74', 'cloth'), bevel=0)
    bx(K, (7.9, 32.2, 3.7), (8.8, 33.2, 4.5), M.radio, bevel=0.03); K.rod((8.6, 32.4, 4.5), (8.7, 32.4, 6.6), 0.04, M.dark, seg=4)
    chair(K, (7.0, 36.0, 1.05), math.pi + 0.3, plast); chair(K, (4.6, 29.6, 1.05), 0.4, plast)
    crate(K, M, (5.8, 26.8, 1.05), (1.4, 1.4, 1.2))
    K.cyl((5.8, 26.8, 2.45), 0.45, 0.25, M.dark, 'Z', seg=12); K.cyl((5.8, 26.8, 2.9), 0.36, 0.6, M.galv, 'Z', seg=14, r2=0.26)
    K.rod((6.1, 26.8, 3.0), (6.5, 26.8, 3.3), 0.05, M.galv, seg=4)
    K.cyl((7.6, 27.8, 1.8), 0.5, 1.5, K.mat('f_gas', '#3e5a58', 'paint', is_team=True), 'Z', seg=14)
    for (x, y, s) in ((5.6, 8.0, 0), (7.2, 8.2, 1), (5.8, 9.8, 2)): crate(K, M, (x, y, 1.05), (1.4, 1.6, 1.3), m=M.can if s == 1 else None)
    crate(K, M, (6.4, 8.9, 2.35), (1.3, 1.4, 1.1))
    # the north yard: stacked crates and sacks, drums
    for (x, y) in ((14.0, 5.6), (16.2, 5.6), (15.1, 5.6)): crate(K, M, (x, y, 1.05 if x != 15.1 else 2.35), (2.0, 1.6, 1.3))
    for (x, y) in ((33.0, 5.8), (35.2, 5.8)): drum(K, (x, y, 1.05), M.rustd, M.dk, r=0.9, h=2.6)
    # a wheelbarrow of rubble in the yard by the entrance; a work lamp on a pole
    wb = K.mat('f_wb', '#5b6a64', 'metal')
    khull(K, [(12.6, 31.6, 2.0), (15.4, 31.6, 2.0), (12.9, 32.9, 1.4), (15.1, 32.9, 1.4), (12.4, 31.2, 2.6), (15.8, 31.2, 2.6), (12.6, 33.4, 2.6), (15.6, 33.4, 2.6)], wb, bevel=0.06, name='wbarrow')
    torus(K, (16.4, 32.3, 1.55), 0.5, 0.15, M.tyre, seg=16, rseg=6, F=Matrix.Translation((16.4, 32.3, 1.55)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-16.4, -32.3, -1.55)))
    for y in (31.4, 33.2): K.rod((12.0, y, 2.4), (10.4, y, 2.2), 0.06, M.dark, seg=4)
    for k in range(5): rock(K, (13.4 + rnd.uniform(0, 1.6), 31.8 + rnd.uniform(0, 1.2), 2.7), rnd.uniform(0.3, 0.5), blk[k % 3], rnd)
    return K.objs


DETAIL = {'ops27': detail_ops27}
