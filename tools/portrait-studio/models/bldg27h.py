"""Portrait studio, Phase 2.7 (agent H): Soviet structures: Tech Center, Signals Bureau, Submarine Pen.

Offline only, for HUD portraits: nothing here changes a battlefield asset. Each structure follows the game's own design,
read-only, on the game's voxel grid (one unit a voxel, 24 to a cell; x east, y south, z up), every part where the game puts it:
  - Tech Center: src/models.js SOVIET.tech (the research institute: the arcaded hall, the two glazed towers, the drum and
    ribbed glass dome with lantern and starred spire, the portico, steps, banners and the monument);
  - Signals Bureau: src/models.js sigBureauModel (the concrete radio station: the block, the operators' room, the row of whip
    antennas, the guyed lattice mast with its cage aerial, the link dish over the door, the generator and cable reel);
  - Submarine Pen: src/models.js STRUCTURES.subpen (the grey-green bunker, the arched pen, the red roof, the breakwaters, the
    ventilation tower and aerial), shown at a quay edge with a little calm dark water (Phase 2.7 brief).
The family look is the approved Soviet structures' (models/bldg25b.py, bldg26b.py): precast panels, battered feet, the red
parapet, slit and strip windows, sandbags, lamps, weathered concrete (buildings.make_mat).

The view: like bldg24 .. bldg26b, each root is mirrored in y (root.scale.y = -1), so the studio's camera sees the faces the
battlefield shows: the south (+y) face on the left, the east (+x) face on the right. Wall markings are flipped for the mirror
(mdecal); markings on flat tops use top_decal. No text, no real insignia.
"""
import math, random
import bpy, bmesh
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw
from buildings import Kit, make_mat, lin, hazard_rgba, star_rgba
from bldg24 import (mirror, railing, ladder, lampbox, drum, sandbag_ring, bolt_row, cable, pipe_run, stripes, sheet, sphere,
                    torus, glow, handwheel)
from bldg25b import bx, khull, batter, precast, slit, banner_img, chevrons
from bldg25a import mdecal, formwork, point_light, frustum, window
from bldg26b import sov_mats, top_decal, slab_grid, prism, lattice, warn_lamp, crate, red_parapet, star3d


# ---- shared ------------------------------------------------------------------------------------------------------------
def roof_top(K, M, x0, y0, x1, y1, z, seams=6.0):
    """A flat roof (flatRoof): the cap slab, tar membrane with lapped joints, the red parapet."""
    bx(K, (x0 - 0.3, y0 - 0.3, z), (x1 + 0.3, y1 + 0.3, z + 0.8), M.cap, bevel=0.12)
    bx(K, (x0, y0, z + 0.8), (x1, y1, z + 0.9), M.tar, bevel=0.02)
    k = x0 + seams
    while k < x1 - 1:
        bx(K, (k - 0.07, y0 + 0.5, z + 0.88), (k + 0.07, y1 - 0.5, z + 0.95), M.joint, bevel=0); k += seams
    red_parapet(K, M, x0 - 0.3, y0 - 0.3, x1 + 0.3, y1 + 0.3, z + 0.8, h=0.7, w=0.6)


def ac_unit(K, M, x, y, z, s=1.0):
    bx(K, (x, y, z), (x + 3.2 * s, y + 2.2 * s, z + 1.6 * s), M.steel, bevel=0.06)
    K.cyl((x + 1.6 * s, y + 1.1 * s, z + 1.65 * s), 0.85 * s, 0.12, M.dark, 'Z', seg=20, bevel=0)
    for k in range(4): K.box((x + 1.6 * s, y + 1.1 * s, z + 1.73 * s), (1.6 * s, 0.1, 0.05), M.galv, rz=k * math.pi / 4, bevel=0)
    for k in range(5): bx(K, (x + 0.3 * s + k * 0.55 * s, y + 2.18 * s, z + 0.3 * s), (x + 0.55 * s + k * 0.55 * s, y + 2.28 * s, z + 1.3 * s), M.dark, bevel=0)


def lamp_post(K, M, x, y, z0, h, normal=(0, 1, 0)):
    K.cyl((x, y, z0 + 0.3), 0.45, 0.6, M.dark, 'Z', seg=12)
    K.rod((x, y, z0), (x, y, z0 + h), 0.14, M.dark)
    lampbox(K, (x, y, z0 + h), normal, M.dark, M.lamp, 0.7)


def water_mat(name, rx, ry, col='#16292c'):
    """Calm dark water: glossy, a soft long swell and fine ripples (bump), its outer edge fading out (alpha) so the patch
    sits in the studio as a pool, not a board. Object coordinates: the patch's own centre, radii rx, ry."""
    m = bpy.data.materials.new(name); m.use_nodes = True; m.blend_method = 'HASHED'
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    b.inputs['Base Color'].default_value = (*lin(col), 1); b.inputs['Roughness'].default_value = 0.07
    b.inputs['Metallic'].default_value = 0.0
    tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sep.inputs[0])
    def m_(op, a, bb):
        n = N.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, bb)):
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[0]
    dx = m_('DIVIDE', sep.outputs['X'], rx); dy = m_('DIVIDE', sep.outputs['Y'], ry)
    r = m_('SQRT', m_('ADD', m_('MULTIPLY', dx, dx), m_('MULTIPLY', dy, dy)), 0.0)
    fade = N.new('ShaderNodeMapRange'); fade.inputs['From Min'].default_value = 0.72; fade.inputs['From Max'].default_value = 1.0
    fade.inputs['To Min'].default_value = 1.0; fade.inputs['To Max'].default_value = 0.0; L.new(r, fade.inputs['Value'])
    L.new(fade.outputs['Result'], b.inputs['Alpha'])
    # the swell (long waves along x) and ripples (noise), into the bump
    wv = N.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'X'; wv.inputs['Scale'].default_value = 0.05
    wv.inputs['Distortion'].default_value = 4.0; wv.inputs['Detail'].default_value = 2; L.new(tc.outputs['Object'], wv.inputs['Vector'])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.45; nz.inputs['Detail'].default_value = 6
    L.new(tc.outputs['Object'], nz.inputs['Vector'])
    h = m_('ADD', m_('MULTIPLY', wv.outputs['Fac'], 0.6), m_('MULTIPLY', nz.outputs['Fac'], 0.4))
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.22; bump.inputs['Distance'].default_value = 0.3
    L.new(h, bump.inputs['Height']); L.new(bump.outputs['Normal'], b.inputs['Normal'])
    # a touch darker toward the edge and deeper green in the middle of the patch
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(fade.outputs['Result'], mx.inputs['Factor'])
    mx.inputs['A'].default_value = (*lin('#070b0c'), 1); mx.inputs['B'].default_value = (*lin(col), 1); L.new(mx.outputs['Result'], b.inputs['Base Color'])
    return m


def water(K, cx, cy, rx, ry, z, name='water'):
    """A calm patch of water: an ellipse-faded plane centred (cx, cy), radii rx, ry, at level z, finely subdivided."""
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=48, y_segments=48, size=1.0)
    e = max(abs(v.co.x) for v in bm.verts)
    for v in bm.verts: v.co = Vector((v.co.x / e, v.co.y / e, 0.0))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x * v.co.x + v.co.y * v.co.y > 1.0], context='VERTS')
    for v in bm.verts: v.co = Vector((v.co.x * rx, v.co.y * ry, 0.0))
    for f in bm.faces: f.smooth = True
    o = K._obj(bm, name, water_mat(name + '_m', rx, ry), bevel=0)
    o.location = (cx, cy, z); o.visible_shadow = False
    return o


def arch_pts(x0, x1, zs, zt, n=24):
    """The game's pen arch: straight sides to zs, then an elliptical head rising to zt at the middle (x0 .. x1)."""
    c, hw = (x0 + x1) / 2, (x1 - x0) / 2
    return [(c - hw * math.cos(math.pi * k / n), zs + (zt - zs) * math.sin(math.pi * k / n)) for k in range(n + 1)]


def arched_window(K, M, x0, x1, y, z0, z1, glass, frame, lit=None):
    """A tall round-headed window on a south face at y: recessed glass, steel frame, a mullion and transoms, a stone
    archivolt with a keystone, a sill."""
    w = x1 - x0; r = w / 2; c = (x0 + x1) / 2; zs = z1 - r
    head = [(c - r * math.cos(math.pi * k / 12), zs + r * math.sin(math.pi * k / 12)) for k in range(13)]
    prism(K, [(x0, z0)] + head[::-1][::-1] + [(x1, z0)], y - 0.35, y - 0.2, glass, axis='Y', bevel=0, name='win_glass')
    if lit is not None: prism(K, [(x0 + 0.2, z0 + 0.2)] + [(c + (u - c) * 0.9, zs + (zz - zs) * 0.9) for u, zz in head] + [(x1 - 0.2, z0 + 0.2)], y - 0.7, y - 0.6, lit, axis='Y', bevel=0, name='win_lit')
    # frame: jambs, the round head as short segments, mullion, transoms
    for xx in (x0 + 0.1, x1 - 0.1): bx(K, (xx - 0.12, y - 0.3, z0), (xx + 0.12, y, zs), frame, bevel=0.02)
    for (a, b_) in zip(head, head[1:]): K.rod((a[0], y - 0.15, a[1]), (b_[0], y - 0.15, b_[1]), 0.1, frame, seg=5)
    bx(K, (c - 0.07, y - 0.3, z0), (c + 0.07, y - 0.1, zs + r * 0.95), frame, bevel=0)
    for zz in (z0 + (zs - z0) * 0.4, zs): bx(K, (x0, y - 0.3, zz - 0.07), (x1, y - 0.1, zz + 0.07), frame, bevel=0)
    # the archivolt: voussoirs round the head, a keystone, the sill
    for k in range(9):
        a = math.pi * (k + 0.5) / 9; p = (c - (r + 0.35) * math.cos(a), zs + (r + 0.35) * math.sin(a))
        K.box((p[0], y + 0.1, p[1]), (0.55, 0.3, 0.5), M.white if k == 4 else M.cap, ry=-(a - math.pi / 2), bevel=0.04)
    bx(K, (x0 - 0.35, y - 0.1, z0 - 0.45), (x1 + 0.35, y + 0.55, z0), M.cap, bevel=0.05)


# ======================================================================================================================
# 1. Tech Center (SOVIET.tech): the pad 72 x 72. The hall x 4..68, y 34..64, 15 high, its flat roof with the red parapet; tall
# arched windows on its south face every 6 from x 4 (z 3..14); the portico: columns at x 4, 10, 16, 52, 58, 64 (y 64..66) to
# 16, the entablature x 4..69, y 64..67, z 15..17; the steps x 22..50 (y 64..70), the door x 32..40 to 10; glazed roof lights
# x 7..21 and 51..65 at y 37, 43, 49, 55; two glazed towers x 5..21 and 51..67, y 8..34 to 30, stepped (x + 3..13, y 12..30) to
# 35; the drum of windows r 13 at (36, 36) z 16..26, the red ring, the ribbed glass dome (r 12.5, 15 high from 27), the
# lantern z 41..45 (lit 42..44), the spire to 56 and the gold star (56..59); banners over x 18..24 and 48..54 from z 15; the
# monument: the plinth x 31..42, y 65..72 (red granite 3..10), the bronze worker, fist raised, holding the banner pole (31.5).
# ======================================================================================================================
def detail_tech(root, objs):
    mirror(root); K = Kit(root, 'soviets'); M = sov_mats(K, 'tc')
    stone = K.mat('tc_stone', '#b2ad9f', 'wall', k_age=1.4); stone2 = K.mat('tc_stone2', '#a59f91', 'wall', k_age=1.6)
    M.white = stone
    gl = K.mat('tc_glass', '#2a3c46', 'glass'); glB = K.mat('tc_glassB', '#3f5a68', 'glass')
    lit = glow(K.mat('tc_lit', '#3a3226', 'ground'), '#ffc27a', 0.45)
    bronze = K.mat('tc_bronze', '#6d5d3e', 'metal'); bronzeD = K.mat('tc_bronzeD', '#4a3f2a', 'metal')
    granite = K.mat('tc_granite', '#6a2c26', 'wall', k_age=1.2); granite2 = K.mat('tc_granite2', '#7d3830', 'wall')
    gold = glow(K.mat('tc_goldstar', '#e3b450', 'metal'), '#ffcc66', 0.6)
    # the pad: cast slabs, a paved forecourt before the steps
    slab_grid(K, 0, 0, 72, 72, 0.0, 1.0, [M.slab, K.mat('tc_slab2', '#76716a', 'ground'), K.mat('tc_slab3', '#827d72', 'ground')], step=12.0, seed=9)
    slab_grid(K, 18, 64, 54, 72, 1.0, 1.12, [K.mat('tc_pave', '#9a9486', 'ground'), K.mat('tc_pave2', '#8d887b', 'ground')], step=3.0, seed=3)
    # -- the hall: battered foot, the core, the south arcade of arched windows between pilasters, the east face in panels
    batter(K, 4, 34, 68, 64, 1.0, 2.0, 0.8, M.bat)
    bx(K, (4.0, 34.0, 1.0), (68.0, 63.6, 15.0), M.core, bevel=0.1)
    precast(K, 4, 34, 67.6, 63.6, 1.0, 15.0, M.core, [stone, stone2], px=6.0, pz=4.7, holes=[('S', 0, 99, 0, 99), ('E', 37, 42, 2.5, 13.5), ('E', 49, 54, 2.5, 13.5)], seed=31)
    for x in range(4, 69, 6):   # pilasters
        bx(K, (x - 0.7, 63.4, 1.0), (x + 0.7, 64.2, 15.0), stone, bevel=0.08)
        bx(K, (x - 0.9, 63.4, 1.0), (x + 0.9, 64.4, 2.0), stone2, bevel=0.06)
    for x in range(4, 64, 6):
        if 26 <= x <= 40: continue   # (the door bay)
        bx(K, (x + 0.7, 63.4, 1.0), (x + 5.3, 63.6, 15.0), stone2, bevel=0.04)
        arched_window(K, M, x + 1.1, x + 4.9, 63.7, 3.0, 13.6, gl, M.dark, lit=lit)
    for (y0, y1) in ((37, 42), (49, 54)):   # east face: two tall windows
        bx(K, (67.6, y0, 1.0), (68.0, y1, 15.0), stone2, bevel=0.03)
        window(K, (68.05, (y0 + y1) / 2, 8.0), (1, 0, 0), y1 - y0 - 1.2, 10.0, gl, M.dark, sill=M.cap, mull=1, lit=lit)
    bx(K, (3.6, 33.6, 13.6), (68.4, 64.2, 15.0), M.rdark, bevel=0.06)   # the dark-red frieze under the roof
    roof_top(K, M, 4.0, 34.0, 68.0, 64.0, 15.0)
    # the door bay: a bronze double door in a stone surround under a hood, a lamp either side
    bx(K, (26.6, 63.4, 1.0), (45.4, 63.8, 15.0), stone2, bevel=0.04)
    bx(K, (31.0, 63.6, 1.0), (41.0, 64.4, 11.2), stone, bevel=0.08)
    bx(K, (32.0, 63.9, 1.0), (40.0, 64.5, 10.0), K.mat('tc_doorD', '#2a2420', 'metal'), bevel=0.03)
    for x0 in (32.2, 36.1):
        bx(K, (x0, 64.4, 1.1), (x0 + 3.7, 64.7, 9.6), bronzeD, bevel=0.04)
        for z in (2.5, 5.5, 8.2): bx(K, (x0 + 0.4, 64.65, z - 0.9), (x0 + 3.3, 64.8, z + 0.9), bronze, bevel=0.05)
    window(K, (36.0, 63.75, 12.5), (0, 1, 0), 8.0, 1.6, gl, M.dark, mull=3, lit=lit)
    bx(K, (30.4, 63.6, 11.2), (41.6, 66.8, 12.0), M.cap, bevel=0.1)
    for x in (29.0, 43.0): lampbox(K, (x, 64.2, 9.0), (0, 1, 0), M.dark, M.lamp, 0.8)
    # -- the portico: columns (base, fluted shaft, capital), the entablature in stone with the red band
    for x in (4, 10, 16, 52, 58, 64):
        cx = x + 0.5; cy = 65.4
        bx(K, (cx - 1.0, cy - 1.0, 1.0), (cx + 1.0, cy + 1.0, 1.7), stone2, bevel=0.06)
        K.cyl((cx, cy, 8.3), 0.72, 13.2, stone, 'Z', seg=20, r2=0.62)
        for k in range(10): a = k * math.pi / 5; K.rod((cx + 0.7 * math.cos(a), cy + 0.7 * math.sin(a), 2.0), (cx + 0.6 * math.cos(a), cy + 0.6 * math.sin(a), 14.6), 0.07, stone2, seg=4)
        bx(K, (cx - 0.95, cy - 0.95, 14.6), (cx + 0.95, cy + 0.95, 15.1), stone2, bevel=0.06)
    bx(K, (3.4, 63.6, 15.0), (69.0, 67.2, 16.6), stone, bevel=0.1)
    bx(K, (3.3, 67.1, 15.7), (69.1, 67.35, 16.3), M.red, bevel=0.03)
    bx(K, (3.2, 63.4, 16.6), (69.2, 67.4, 17.2), M.cap, bevel=0.08)
    bx(K, (3.2, 67.2, 17.2), (69.2, 67.5, 17.6), M.red, bevel=0.04)
    for x in range(5, 69, 2): bx(K, (x - 0.25, 67.1, 14.6), (x + 0.25, 67.4, 15.0), stone2, bevel=0.02)   # dentils
    # the steps
    for k, (x0, x1, y1, zt) in enumerate(((22.0, 50.0, 70.0, 1.7), (23.0, 49.0, 68.8, 2.4), (24.0, 48.0, 67.6, 3.1))):
        bx(K, (x0, 64.2, 1.0), (x1, y1, zt), stone2 if k % 2 else stone, bevel=0.06)
    for x in (22.0, 50.0): bx(K, (x - 1.0, 64.2, 1.0), (x + 1.0, 70.2, 3.6), stone, bevel=0.08)
    # banners on the front (bannersV: the bars over x 18..24 and 48..54 at z 15), red with a gold star
    for x0 in (18.0, 48.0):
        bx(K, (x0 - 1.0, 64.3, 14.6), (x0 + 7.0, 64.9, 15.0), M.steel, bevel=0.03)
        o = mdecal(K, banner_img(), 'tc_banner', (x0 + 3.0, 64.75, 10.6), (0, 1, 0), 8.4, aspect=0.72)
        o.visible_shadow = False
        bx(K, (x0 - 0.1, 64.45, 6.4), (x0 + 6.1, 64.6, 14.6), M.rdark, bevel=0.02)
    # -- glazed roof lights on the hall roof, a pitched glass ridge with steel bars, over a curb
    for x0 in (7.0, 51.0):
        for y in (37.0, 43.0, 49.0, 55.0):
            bx(K, (x0, y, 15.9), (x0 + 14.0, y + 4.0, 16.6), M.cap, bevel=0.06)
            prism(K, [(y + 0.2, 16.6), (y + 3.8, 16.6), (y + 2.0, 18.0)], x0 + 0.2, x0 + 13.8, glB, axis='X', bevel=0, name='rooflight')
            for k in range(8):
                xx = x0 + 0.3 + k * 13.4 / 7
                K.rod((xx, y + 0.2, 16.65), (xx, y + 2.0, 18.05), 0.06, M.dark, seg=4); K.rod((xx, y + 3.8, 16.65), (xx, y + 2.0, 18.05), 0.06, M.dark, seg=4)
            K.rod((x0 + 0.2, y + 2.0, 18.05), (x0 + 13.8, y + 2.0, 18.05), 0.09, M.dark, seg=6)
    # -- the two glazed towers: concrete frames, vertical glass strips in steel, spandrel bands, the stepped tops
    def tower_glass_s(x0, x1, y, z0, z1):
        bx(K, (x0, y - 0.3, z0), (x1, y - 0.1, z1), gl, bevel=0)
        bx(K, (x0 + 0.2, y - 0.6, z0), (x1 - 0.2, y - 0.5, z1), lit, bevel=0)
        for x in [x0 + k * 3.0 for k in range(int((x1 - x0) / 3.0) + 1)]: bx(K, (x - 0.35, y - 0.3, z0), (x + 0.35, y + 0.25, z1), stone, bevel=0.03)
        z = z0 + 2.5
        while z < z1 - 0.5: bx(K, (x0, y - 0.3, z - 0.3), (x1, y + 0.15, z + 0.3), stone2, bevel=0.02); z += 5.0
    def tower_glass_e(y0, y1, x, z0, z1):
        bx(K, (x - 0.3, y0, z0), (x - 0.1, y1, z1), gl, bevel=0)
        bx(K, (x - 0.6, y0 + 0.2, z0), (x - 0.5, y1 - 0.2, z1), lit, bevel=0)
        for y in [y0 + k * 3.0 for k in range(int((y1 - y0) / 3.0) + 1)]: bx(K, (x - 0.3, y - 0.35, z0), (x + 0.25, y + 0.35, z1), stone, bevel=0.03)
        z = z0 + 2.5
        while z < z1 - 0.5: bx(K, (x - 0.3, y0, z - 0.3), (x + 0.15, y1, z + 0.3), stone2, bevel=0.02); z += 5.0
    for x0 in (5.0, 51.0):
        x1 = x0 + 16.0
        batter(K, x0, 8, x1, 34, 1.0, 2.0, 0.8, M.bat)
        bx(K, (x0, 8.0, 1.0), (x1, 34.0, 29.0), M.core, bevel=0.1)
        for (a, b_) in (((x0 - 0.3, 33.6), (x0 + 1.2, 34.3)), ((x1 - 1.2, 33.6), (x1 + 0.3, 34.3)), ((x1 - 0.5, 8.0), (x1 + 0.3, 9.5)), ((x1 - 0.5, 32.5), (x1 + 0.3, 34.3))):
            bx(K, (a[0], a[1], 1.0), (b_[0], b_[1], 29.0), stone, bevel=0.08)   # corner piers
        tower_glass_s(x0 + 1.2, x1 - 1.2, 34.0, 16.6, 28.4)
        tower_glass_e(9.5, 32.5, x1, 2.0, 28.4)
        bx(K, (x0 - 0.2, 7.8, 28.4), (x1 + 0.2, 34.2, 29.0), M.rdark, bevel=0.04)
        roof_top(K, M, x0, 8.0, x1, 34.0, 29.0)
        # the stepped top: the upper storey (x + 3..13, y 12..30) to 35, glazed on its south face
        bx(K, (x0 + 3.0, 12.0, 30.4), (x0 + 13.0, 30.0, 34.4), stone2, bevel=0.08)
        for x in (x0 + 3.0, x0 + 13.0): bx(K, (x - 0.4, 29.6, 30.4), (x + 0.4, 30.4, 34.4), stone, bevel=0.05)
        bx(K, (x0 + 13.0, 12.0, 30.4), (x0 + 13.3, 30.0, 34.4), stone, bevel=0.03)
        window(K, (x0 + 8.0, 30.05, 32.4), (0, 1, 0), 8.0, 2.4, gl, M.dark, mull=3, lit=lit)
        window(K, (x0 + 13.35, 21.0, 32.4), (1, 0, 0), 12.0, 2.4, gl, M.dark, mull=4, lit=lit)
        roof_top(K, M, x0 + 3.0, 12.0, x0 + 13.0, 30.0, 34.4, seams=5.0)
        ac_unit(K, M, x0 + 6.0, 16.0, 35.3, 0.8)
        K.rod((x0 + 11.5, 13.5, 35.3), (x0 + 11.5, 13.5, 40.0), 0.07, M.galv, seg=5)
        # the tower's lower roof: a vent, a hatch
        bx(K, (x0 + 1.5, 9.5, 29.9), (x0 + 3.2, 11.2, 31.0), M.steel, bevel=0.05)
    ladder(K, (67.6, 30.0, 1.0), (67.6, 30.0, 30.0), M.dark, w=1.0, normal=(1, 0, 0), cage=True)
    # -- the drum of windows, the red ring, the ribbed glass dome, the lantern, spire and star
    DX, DY = 36.0, 36.0
    K.cyl((DX, DY, 16.6), 13.6, 1.4, M.cap, 'Z', seg=64)
    K.cyl((DX, DY, 21.6), 13.0, 9.0, stone2, 'Z', seg=64)
    for k in range(16):
        a = (k + 0.5) * 2 * math.pi / 16; u = Vector((math.cos(a), math.sin(a), 0))
        p = Vector((DX, DY, 21.6)) + u * 12.95
        K.box(tuple(p), (0.4, 2.6, 5.2), gl, rz=a, bevel=0)
        K.box(tuple(Vector((DX, DY, 18.6)) + u * 13.1), (0.5, 3.4, 0.5), M.cap, rz=a, bevel=0.03)   # sill
        a2 = k * 2 * math.pi / 16; u2 = Vector((math.cos(a2), math.sin(a2), 0))
        K.box(tuple(Vector((DX, DY, 21.6)) + u2 * 13.1), (0.7, 0.9, 9.0), stone, rz=a2, bevel=0.04)   # pilasters
    K.cyl((DX, DY, 25.6), 13.3, 1.0, M.cap, 'Z', seg=64)
    K.cyl((DX, DY, 26.5), 13.6, 1.0, M.red, 'Z', seg=64)
    dome = make_mat(lin('#34505e'), 'tc_dome', 'metal', k_age=1.3)
    b = dome.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.18; b.inputs['Metallic'].default_value = 0.65
    sphere(K, (DX, DY, 27.0), 12.5, dome, seg=64, rings=32, scale=(1, 1, 1.2))
    for k in range(16):   # the ribs in the side's colour
        a = k * 2 * math.pi / 16; pts = []
        for j in range(13):
            t = j / 12 * math.pi / 2; pts.append((DX + 12.65 * math.cos(t) * math.cos(a), DY + 12.65 * math.cos(t) * math.sin(a), 27.0 + 15.15 * math.sin(t)))
        for p, q in zip(pts, pts[1:]): K.rod(p, q, 0.24, M.red, seg=6)
    for z in (30.0, 34.0, 37.5):   # glazing rings
        t = math.asin((z - 27.0) / 15.0); torus(K, (DX, DY, z), 12.5 * math.cos(t) + 0.05, 0.1, M.dark, seg=64, rseg=6)
    K.cyl((DX, DY, 41.0), 3.2, 0.8, M.cap, 'Z', seg=32)
    K.cyl((DX, DY, 43.0), 2.6, 3.0, stone, 'Z', seg=32)
    for k in range(8):
        a = k * math.pi / 4; K.box((DX + 2.62 * math.cos(a), DY + 2.62 * math.sin(a), 43.0), (0.3, 1.2, 1.8), glow(K.mat('tc_lantern', '#ffd27a', 'lamp'), '#ffd27a', 2.5), rz=a, bevel=0)
    K.cyl((DX, DY, 44.8), 3.0, 0.5, M.red, 'Z', seg=32)
    sphere(K, (DX, DY, 45.0), 2.2, M.cap, seg=32, rings=16, scale=(1, 1, 0.6))
    K.cyl((DX, DY, 50.5), 0.35, 11.0, M.galv, 'Z', seg=10, r2=0.12)
    star3d(K, (DX, DY, 57.4), 1.9, (0.707, 0.707, 0), gold, K.mat('tc_rim', '#9a7a3a', 'metal'), t=0.5)
    # -- the monument: the plinth in red granite with the gold star, the bronze worker striding, fist raised, the banner
    bx(K, (31.0, 65.0, 3.1), (42.0, 72.0, 4.2), stone, bevel=0.1)
    bx(K, (32.0, 66.0, 4.2), (41.0, 71.0, 10.0), granite, bevel=0.1)
    bx(K, (31.0, 65.0, 10.0), (42.0, 72.0, 11.0), granite2, bevel=0.1)
    star3d(K, (36.5, 71.15, 7.0), 1.9, (0, 1, 0), gold, K.mat('tc_rim2', '#9a7a3a', 'metal'), t=0.35)
    khull(K, [(34.2, 67.2, 11.0), (35.8, 67.2, 11.0), (34.2, 68.8, 11.0), (35.8, 68.8, 11.0), (34.6, 67.8, 16.2), (35.8, 67.8, 16.2), (34.6, 68.8, 16.2), (35.8, 68.8, 16.2)], bronzeD, bevel=0.1, smooth=True)
    khull(K, [(37.2, 68.2, 11.0), (38.8, 68.2, 11.0), (37.2, 69.8, 11.0), (38.8, 69.8, 11.0), (37.0, 67.8, 16.2), (38.2, 67.8, 16.2), (37.0, 68.8, 16.2), (38.2, 68.8, 16.2)], bronzeD, bevel=0.1, smooth=True)
    frustum(K, (33.6, 67.0, 39.4, 70.0), (34.4, 67.6, 38.6, 69.4), 14.0, 19.0, bronze, name='coat')
    frustum(K, (34.4, 67.6, 38.6, 69.4), (33.8, 67.5, 39.2, 69.5), 19.0, 22.6, bronze, name='torso')
    khull(K, [(33.6, 67.4, 22.2), (39.4, 67.4, 22.2), (33.6, 69.6, 22.2), (39.4, 69.6, 22.2), (34.2, 67.8, 23.2), (38.8, 67.8, 23.2), (34.2, 69.2, 23.2), (38.8, 69.2, 23.2)], bronze, bevel=0.12, smooth=True)
    K.cyl((36.5, 68.5, 23.6), 0.6, 0.8, bronzeD, 'Z', seg=12)
    sphere(K, (36.5, 68.5, 24.8), 1.25, bronze, seg=24, rings=12, scale=(0.9, 0.95, 1.1))
    sphere(K, (36.5, 68.5, 25.5), 1.3, bronzeD, seg=24, rings=12, scale=(1.0, 1.05, 0.55))   # the cap
    K.rod((39.4, 68.5, 22.6), (41.2, 68.6, 26.0), 0.55, bronze, seg=10); K.rod((41.2, 68.6, 26.0), (42.2, 68.7, 29.0), 0.48, bronze, seg=10)
    sphere(K, (42.3, 68.7, 29.6), 0.75, bronze, seg=16, rings=8)
    K.rod((33.4, 68.5, 22.6), (32.6, 68.5, 18.6), 0.55, bronze, seg=10); K.rod((32.6, 68.5, 18.6), (31.8, 68.5, 16.0), 0.48, bronze, seg=10)
    sphere(K, (31.6, 68.5, 15.8), 0.6, bronze, seg=12, rings=6)
    K.rod((31.5, 68.5, 11.0), (31.5, 68.5, 33.0), 0.22, bronzeD, seg=8)
    sheet(K, [[(31.4 - 6.0 * t, 68.5 + 0.7 * math.sin(t * 4.2), 32.8 - zz - 0.6 * t * t) for t in [i / 12 for i in range(13)]] for zz in [k * 0.9 for k in range(8)]], M.red, name='flag_bronze')
    # -- the forecourt: lamp posts by the steps, flower beds of clipped box, benches; the side's flags
    for x in (19.0, 53.0): lamp_post(K, M, x, 70.5, 1.0, 8.5)
    hedge = K.mat('tc_hedge', '#3c4a2c', 'cloth')
    for x0 in (4.0, 56.0):
        bx(K, (x0, 68.0, 1.0), (x0 + 12.0, 71.0, 1.8), stone2, bevel=0.06)
        bx(K, (x0 + 0.4, 68.4, 1.6), (x0 + 11.6, 70.6, 2.8), hedge, bevel=0.35)
    # -- the east side: a service door, an air plant, drums, a fire point
    bx(K, (68.0, 57.0, 1.0), (68.5, 61.0, 8.0), M.oliv, bevel=0.04); bx(K, (68.3, 56.6, 8.0), (69.6, 61.4, 8.4), M.dark, bevel=0.04)
    for k in range(2): bx(K, (68.5 + k * 0.6, 56.8, 1.0), (69.7, 61.2, 1.0 + (2 - k) * 0.4), M.cap, bevel=0.04)
    for y0 in (14.0, 20.0):
        bx(K, (68.0, y0, 1.0), (71.0, y0 + 4.6, 4.4), M.steel, bevel=0.08)
        for k in range(6): bx(K, (70.95, y0 + 0.4 + k * 0.7, 1.5), (71.1, y0 + 0.75 + k * 0.7, 4.0), M.dark, bevel=0)
        K.cyl((69.5, y0 + 2.3, 4.6), 1.4, 0.4, M.dark, 'Z', seg=24, bevel=0)
    drum(K, (70.0, 44.0, 1.0), M.rdark, M.dark, r=0.85, h=2.5); drum(K, (70.4, 46.2, 1.0), M.oliv, M.dark, r=0.85, h=2.5)
    bx(K, (70.4, 64.0, 1.0), (71.6, 67.0, 4.4), M.red, bevel=0.05)
    for (x, y) in ((1.5, 2.0), (70.5, 2.0)): lamp_post(K, M, x, y, 1.0, 10.0, (0, -1, 0))
    return K.objs


# ======================================================================================================================
# 2. Signals Bureau (sigBureauModel): the pad 48 x 48. The block x 6..34, y 16..44 to 15 with the red parapet, the operators'
# room x 10..26, y 24..40 to 20; the strip windows x 8..32 on the south face (z 6..10); seven whip antennas at x 8..32 along
# y 17, z 16 to 26 / 30; the lattice mast at (39..41, 8..10) to 50, four arms with insulators at z 30 and 44, the cage aerial
# z 46..54 in the side's colour and white, the red light at 54; the link dish on a bracket over the east door (x 36..39, y 31,
# z 18..22); the generator box x 36..44, y 36..44 and the cable reel by it.
# ======================================================================================================================
def detail_sig(root, objs):
    mirror(root); K = Kit(root, 'soviets'); M = sov_mats(K, 'sg')
    slab_grid(K, 0, 0, 48, 48, 0.0, 1.0, [M.slab, K.mat('sg_slab2', '#76716a', 'ground'), K.mat('sg_slab3', '#827d72', 'ground')], step=12.0, seed=5)
    gravel = K.mat('sg_gravel', '#5f5a50', 'ground')
    bx(K, (35.0, 4.0, 0.98), (45.0, 14.0, 1.1), gravel, bevel=0.04)   # the mast's gravel bed
    # -- the block: battered foot, precast panels, the strip windows, the dark-red band, the roof
    batter(K, 6, 16, 34, 44, 1.0, 2.5, 1.0, M.bat)
    precast(K, 6, 16, 34, 44, 1.0, 13.6, M.core, M.conc, px=7.0, pz=4.2, holes=[('S', 7.5, 32.5, 5.2, 10.8), ('E', 28, 34, 0, 9.0)], seed=17)
    bx(K, (8.0, 43.7, 5.6), (32.0, 44.2, 10.4), M.gl, bevel=0); bx(K, (8.3, 43.5, 5.8), (31.7, 43.6, 10.2), M.lit, bevel=0)
    for x in [8.0 + k * 4.0 for k in range(7)]: bx(K, (x - 0.18, 44.0, 5.6), (x + 0.18, 44.55, 10.4), M.dark, bevel=0.02)
    bx(K, (8.0, 44.0, 9.1), (32.0, 44.4, 9.3), M.dark, bevel=0)
    bx(K, (7.5, 44.0, 5.1), (32.5, 45.0, 5.6), M.cap, bevel=0.05); bx(K, (7.6, 44.0, 10.4), (32.4, 45.1, 10.9), M.cap, bevel=0.05)
    bx(K, (6.0, 16.0, 13.6), (34.5, 44.5, 15.0), M.rdark, bevel=0.06)
    roof_top(K, M, 6.0, 16.0, 34.0, 44.0, 15.0, seams=7.0)
    # the east door (olive, armoured) under a hood, a lamp, steps; the operators' room on the roof
    bx(K, (34.0, 28.5, 1.0), (34.5, 33.5, 8.6), M.olivd, bevel=0.04)
    bx(K, (34.3, 29.0, 1.1), (34.75, 33.0, 8.0), M.oliv, bevel=0.05)
    for z in (2.6, 4.6, 6.6): bx(K, (34.7, 29.2, z - 0.18), (34.9, 32.8, z + 0.18), M.olivd, bevel=0.02)
    K.box((34.9, 29.6, 4.6), (0.4, 0.25, 1.4), M.galv, bevel=0.02)
    bx(K, (34.0, 28.0, 8.6), (36.4, 34.0, 9.3), M.cap, bevel=0.08)
    for k in range(2): bx(K, (34.5 + k * 0.7, 28.6, 1.0), (36.4, 33.4, 1.0 + (2 - k) * 0.4), M.cap, bevel=0.04)
    stripes(K, (35.4, 31.0, 1.85), (4.8, 1.2, 0.06), math.pi / 2, M.yel, M.blk, n=8)
    precast(K, 10, 24, 26, 40, 16.6, 20.0, M.core, M.conc, px=5.5, pz=3.4, holes=[('S', 11.5, 24.5, 17.4, 19.4), ('E', 26, 33, 17.4, 19.4)], seed=19)
    bx(K, (11.5, 39.8, 17.4), (24.5, 40.2, 19.4), M.gl, bevel=0); bx(K, (11.7, 39.6, 17.6), (24.3, 39.7, 19.2), M.lit, bevel=0)
    for x in [11.5 + k * 13.0 / 5 for k in range(6)]: bx(K, (x - 0.14, 39.9, 17.4), (x + 0.14, 40.45, 19.4), M.dark, bevel=0.02)
    window(K, (26.05, 29.5, 18.4), (1, 0, 0), 6.6, 1.9, M.gl, M.dark, mull=2, lit=M.lit)
    roof_top(K, M, 10.0, 24.0, 26.0, 40.0, 20.0, seams=5.5)
    bx(K, (11.5, 40.2, 20.0), (24.5, 41.5, 20.4), M.cap, bevel=0.05)   # the sun hood over the operators' windows
    bx(K, (13.0, 27.0, 20.9), (16.0, 30.0, 21.6), M.steel, bevel=0.05); bx(K, (13.3, 27.3, 21.6), (15.7, 29.7, 21.8), M.dark, bevel=0.03)
    K.cyl((21.5, 28.0, 21.9), 0.6, 2.0, M.steel, 'Z', seg=14); K.cyl((21.5, 28.0, 23.1), 0.95, 0.4, M.dark, 'Z', seg=14, r2=0.5)
    ac_unit(K, M, 17.0, 34.0, 20.9, 0.8)
    for x in (12.0, 20.0): pipe_run(K, [(x, 24.2, 20.4), (x, 18.6, 16.1)], 0.14, M.dark, elbow=False)
    for x in (8.0, 14.0): bx(K, (x, 38.0, 15.9), (x + 1.4, 41.0, 16.4), M.dark, bevel=0.03)
    # the whip antennas along the north edge: a mounting rail, base insulators, tapered whips with tip balls
    bx(K, (7.0, 16.4, 15.8), (33.0, 17.6, 16.3), M.steel, bevel=0.04)
    # (Phase 2.8: the whips WT x thicker, their insulators WK x, so the row still reads on the smallest production card; the whips
    # in a mid steel grey that stands out against the dark backdrop rather than the near-black they were)
    WT, WK = 1.3, 1.15; whipm = K.mat('sb_whip', WHIP_HEX, 'metal')
    for x in (8, 12, 16, 20, 24, 28, 32):
        top = 16.0 + 8.0 + (2 if x % 8 else 6)
        K.cyl((x, 17.0, 16.8), 0.32 * WK, 1.0, M.ins, 'Z', seg=10)
        for z in (16.5, 16.9, 17.2): K.cyl((x, 17.0, z), 0.42 * WK, 0.1, M.ins, 'Z', seg=10, bevel=0)
        K.cyl((x, 17.0, (17.3 + top) / 2), 0.26 * WT, top - 17.3, whipm, 'Z', seg=10, r2=0.1 * WT)
        sphere(K, (x, 17.0, top), 0.22 * WT, whipm, seg=8, rings=4)
        K.rod((x, 17.4, 16.3), (x, 18.6, 15.9), 0.06, M.dark, seg=4)
    pipe_run(K, [(8.0, 18.6, 15.95), (32.0, 18.6, 15.95)], 0.12, M.dark, elbow=False)
    # roof plant: an air unit, a hatch, a cable tray from the room to the antennas
    ac_unit(K, M, 28.0, 36.0, 15.9, 1.0)
    bx(K, (28.5, 24.0, 15.9), (31.0, 26.5, 16.6), M.steel, bevel=0.05)
    for (a, b_) in (((18.0, 24.0), (18.0, 19.5)),):
        bx(K, (a[0] - 0.4, b_[1], 15.95), (a[0] + 0.4, a[1], 16.15), M.galv, bevel=0.02)
    # -- the mast: a concrete footing, the lattice (steel), its arms with insulators at 30 and 44, the cage aerial, the red light
    bx(K, (37.6, 6.6, 1.0), (42.4, 11.4, 2.4), M.cap, bevel=0.12)
    K.mats['lat_ring'] = M.dark
    lattice(K, 39.0, 8.0, 2.4, 2.4, 46.0, [M.steel, M.galv], step=2.4, band=6.0, w_top=1.6)
    for z in (30.0, 44.0):
        for (dx, dy) in ((-5, 0), (5, 0), (0, -5), (0, 5)):
            K.rod((40.2 + dx * 0.15, 9.2 + dy * 0.15, z), (40.2 + dx, 9.2 + dy, z), 0.13, M.steel, seg=6)
            K.rod((40.2 + dx * 0.15, 9.2 + dy * 0.15, z - 2.0), (40.2 + dx * 0.8, 9.2 + dy * 0.8, z), 0.07, M.steel, seg=5)
            for k in range(3): K.cyl((40.2 + dx * (1.04 + k * 0.05), 9.2 + dy * (1.04 + k * 0.05), z), 0.24, 0.15, M.red, 'X' if dx else 'Y', seg=10, bevel=0)
            K.rod((40.2 + dx * 1.2, 9.2 + dy * 1.2, z), (40.2 + dx * 1.2, 9.2 + dy * 1.2, z - 3.4), 0.035, M.dark, seg=4)   # dipole droppers
        bx(K, (38.6, 7.6, z - 0.15), (41.8, 10.8, z + 0.05), M.dark, bevel=0.02)
    railing(K, [(38.4, 7.4), (42.0, 7.4), (42.0, 11.0), (38.4, 11.0)], 36.2, M.dark, h=0.9, post=0.06, step=1.8, closed=True)
    bx(K, (38.4, 7.4, 36.0), (42.0, 11.0, 36.2), M.dark, bevel=0.02)
    for z in [46.0 + k * 1.0 for k in range(8)]:
        for (dx, dy) in ((-1.5, 0), (1.5, 0), (0, -1.5), (0, 1.5)):
            K.cyl((40.2 + dx, 9.2 + dy, z + 0.5), 0.16, 1.0, M.red if int(z) % 2 else M.white, 'Z', seg=8, bevel=0)
    for z in (46.0, 50.0, 54.0): torus(K, (40.2, 9.2, z), 1.5, 0.07, M.galv, seg=24, rseg=5)
    K.rod((40.2, 9.2, 46.0), (40.2, 9.2, 55.2), 0.1, M.galv, seg=6)
    warn_lamp(K, (40.2, 9.2, 55.0), M, r=0.36); warn_lamp(K, (41.8, 10.8, 36.6), M, r=0.22)
    ladder(K, (39.0, 10.6, 2.4), (39.0, 10.6, 36.0), M.dark, w=0.7, normal=(0, 1, 0), cage=False)
    # guy cables from the arms to ground anchors
    for (gx, gy, ax, ay) in ((30.0, 4.0, 35.2, 9.2), (47.0, 2.0, 45.2, 9.2), (46.5, 15.0, 40.2, 14.2), (36.0, 1.0, 40.2, 4.2)):
        cable(K, [(ax, ay, 30.0), (gx, gy, 1.6)], 0.035, M.dark, sag=0.12, n=4)
        bx(K, (gx - 0.6, gy - 0.6, 1.0), (gx + 0.6, gy + 0.6, 1.6), M.cap, bevel=0.06)
    # a cable tray from the mast to the block's roof
    pipe_run(K, [(39.0, 11.2, 2.6), (39.0, 13.5, 2.6), (34.6, 13.5, 2.6), (34.6, 17.0, 2.6), (34.6, 17.0, 15.0)], 0.22, M.dark, elbow=True)
    # -- the link dish over the door: a bracket off the wall, the mount box, a parabolic dish facing east, its feed on struts
    K.rod((34.2, 31.0, 13.0), (37.4, 31.0, 17.2), 0.22, M.steel, seg=8); K.rod((34.2, 31.0, 17.6), (37.4, 31.0, 17.6), 0.25, M.steel, seg=8)
    bx(K, (34.3, 30.0, 12.0), (34.6, 32.0, 18.4), M.steel, bevel=0.03)
    bx(K, (36.6, 30.0, 17.4), (38.4, 32.0, 19.0), M.steel, bevel=0.05)
    bx(K, (37.6, 29.2, 18.0), (38.6, 32.8, 21.6), K.mat('sg_mount', '#a8aaa4', 'metal'), bevel=0.05)
    dishm = K.mat('sg_dish', '#c8c8c0', 'paint', k_age=1.3)
    rows = []
    for j in range(9):
        r = 3.5 * j / 8; row = []
        for i in range(33):
            a = i / 32 * 2 * math.pi; row.append((38.9 + 0.09 * r * r, 31.0 + r * math.cos(a), 20.0 + r * math.sin(a)))
        rows.append(row)
    sheet(K, rows, dishm, name='dish')
    torus(K, (38.9 + 0.09 * 12.25, 31.0, 20.0), 3.5, 0.12, M.galv, seg=40, rseg=6, F=Matrix.Translation((38.9 + 1.1, 31.0, 20.0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-(38.9 + 1.1), -31.0, -20.0)))
    for a in (0.0, 2.1, 4.2): K.rod((38.9 + 1.1, 31.0 + 3.4 * math.cos(a), 20.0 + 3.4 * math.sin(a)), (42.2, 31.0, 20.0), 0.06, M.dark, seg=4)
    K.cyl((42.4, 31.0, 20.0), 0.35, 0.8, M.dark, 'X', seg=12)
    mdecal(K, star_rgba(), 'sg_dstar', (39.35, 31.0, 18.2), (1, 0, 0), 1.1)
    # -- the generator box (olive, louvred, a red-capped exhaust), the cable reel, cables to the block
    bx(K, (36.0, 37.0, 1.0), (44.0, 44.0, 5.6), M.oliv, bevel=0.1)
    bx(K, (35.8, 36.8, 5.6), (44.2, 44.2, 6.1), M.olivd, bevel=0.06)
    for k in range(7): bx(K, (37.0 + k * 1.0, 43.95, 2.0), (37.6 + k * 1.0, 44.15, 4.8), M.olivd, bevel=0)
    for k in range(5): bx(K, (43.95, 38.0 + k * 1.1, 2.0), (44.15, 38.6 + k * 1.1, 4.8), M.olivd, bevel=0)
    K.rod((42.5, 38.5, 6.1), (42.5, 38.5, 8.6), 0.3, M.dark); K.cyl((42.5, 38.5, 8.8), 0.42, 0.35, M.red, 'Z', seg=12)
    bx(K, (37.0, 43.9, 4.9), (39.5, 44.3, 5.4), M.dark, bevel=0.02)
    reel = K.mat('sg_reel', '#6a4a2a', 'wood')
    for x in (44.6, 47.0): K.cyl((x, 40.0, 3.2), 2.2, 0.3, reel, 'X', seg=28)
    K.cyl((45.8, 40.0, 3.2), 1.5, 2.1, M.dark, 'X', seg=24)
    for k in range(5): torus(K, (44.9 + k * 0.42, 40.0, 3.2), 1.55, 0.18, M.dark, seg=24, rseg=6, F=Matrix.Translation((44.9 + k * 0.42, 40.0, 3.2)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-(44.9 + k * 0.42), -40.0, -3.2)))
    cable(K, [(44.6, 41.6, 1.6), (40.0, 45.5, 1.2), (36.0, 45.0, 1.2)], 0.14, M.dark, sag=-0.05, n=6)
    cable(K, [(36.0, 40.0, 3.0), (34.2, 40.0, 6.0)], 0.12, M.dark, sag=0.3, n=6)
    # -- sandbags at the door and the front corner, drums, a fire point, lamp posts, a fence post with a hazard plate
    sandbag_ring(K, [(36.0, 26.6), (40.6, 26.6), (40.6, 22.0)], 1.0, 3, M.sand, M.sand2, l=1.8, w=1.2, h=0.78, seed=4)
    sandbag_ring(K, [(1.5, 38.0), (1.5, 46.5), (8.0, 46.5)], 1.0, 2, M.sand, M.sand2, l=1.8, w=1.2, h=0.78, seed=6)
    drum(K, (2.6, 12.0, 1.0), M.rdark, M.dark, r=0.85, h=2.5); drum(K, (2.4, 14.4, 1.0), M.oliv, M.dark, r=0.85, h=2.5)
    crate(K, 2.0, 22.0, 1.0, 2.6, 1.6, 1.2, M.oliv, M.olivd)
    bx(K, (45.6, 22.0, 1.0), (46.8, 25.0, 4.4), M.red, bevel=0.05)
    for (x, y) in ((1.5, 2.0), (46.5, 46.5)): lamp_post(K, M, x, y, 1.0, 9.0, (0, 1, 0) if y < 20 else (0, -1, 0))
    mdecal(K, hazard_rgba(), 'sg_haz', (34.55, 36.0, 7.4), (1, 0, 0), 1.3)
    return K.objs


# ======================================================================================================================
# 3. Submarine Pen (STRUCTURES.subpen): 72 x 72. The bunker x 3..69, y 3..46, 20 high, of grey-green concrete; the roof slab
# x 1..71, y 1..48, z 20..24, red on top (24..25) with diagonal joints; the pen: an arch through the front x 20..52 (straight
# sides to 6, the head rising to 16), dark water inside back to y 20; the red star over the arch (z 19.5); vents x 6..10 and
# 62..66 (z 6..10); two breakwaters x 8..18 and 54..64, y 46..70, 5 high, lights at their heads; the ventilation tower
# x 52..62, y 8..18, z 25..33; the aerial at (12, 10) to 38 with the red light. Here at a quay edge: the bunker stands on the
# quay, the water before it and inside the pen.
# ======================================================================================================================
def diag_joints(n=512, step=10, col=(40, 12, 10, 150)):
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im); s = n / 70.0 * step
    for k in range(-20, 20): d.line([(k * s, 0), (k * s + n, n)], fill=col, width=3)
    return im


def detail_subpen(root, objs):
    mirror(root); K = Kit(root, 'soviets'); M = sov_mats(K, 'sp')
    cw = [K.mat('sp_c1', '#7d8273', 'wall', k_age=2.0), K.mat('sp_c2', '#767b6c', 'wall', k_age=2.2), K.mat('sp_c3', '#838877', 'wall', k_age=1.9)]
    cwD = K.mat('sp_cD', '#646a5c', 'wall', k_age=2.2); core = K.mat('sp_core', '#5a5f53', 'wall')
    front = formwork(make_mat(lin('#7a7f70'), 'sp_front', 'wall', k_age=2.2), step=1.4, darken=0.2, depth=0.3)
    stain = K.mat('sp_wet', '#3c4238', 'wall', k_age=2.6)
    gloom = K.mat('sp_gloom', '#141a1c', 'ground')
    redroof = K.mat('sp_redroof', '#9a2c24', 'paint', is_team=True, k_age=1.8)
    WZ = 0.0   # the water level
    # -- the water: before the pen and round the quay, calm and dark; inside the pen a still darker pool
    water(K, 36.0, 42.0, 50.0, 38.0, WZ, name='water')
    bx(K, (19.6, 19.0, -3.0), (52.4, 46.0, WZ - 0.05), K.mat('sp_pit', '#050707', 'ground'), bevel=0)
    # -- the quay the bunker stands on: a concrete deck round its sides and back, its edge into the water with fenders
    qz = 1.4
    for (a, b_) in (((-3.0, -3.0), (75.0, 3.4)), ((-3.0, 3.0), (3.4, 46.0)), ((68.6, 3.0), (75.0, 46.0))):
        bx(K, (a[0], a[1], -3.0), (b_[0], b_[1], qz), cw[0], bevel=0.12)
    slab_grid(K, -3.0, -3.0, 75.0, 3.4, qz - 0.1, qz + 0.05, [M.slab, K.mat('sp_q2', '#76716a', 'ground')], step=6.0, seed=2)
    slab_grid(K, 68.6, 3.4, 75.0, 46.0, qz - 0.1, qz + 0.05, [M.slab, K.mat('sp_q2', '#76716a', 'ground')], step=6.0, seed=3)
    slab_grid(K, -3.0, 3.4, 3.4, 46.0, qz - 0.1, qz + 0.05, [M.slab, K.mat('sp_q2', '#76716a', 'ground')], step=6.0, seed=4)
    for (x0, x1) in ((-3.0, 3.0), (69.0, 75.0)):   # the quay's front edge: a kerb, a tide-stained face, tyre fenders
        bx(K, (x0, 45.4, qz), (x1, 46.2, qz + 0.5), M.cap, bevel=0.06)
        stripes(K, ((x0 + x1) / 2, 46.22, qz + 0.25), (x1 - x0, 0.06, 0.5), 0.0, M.yel, M.blk, n=6)
        bx(K, (x0, 45.95, WZ - 0.4), (x1, 46.05, WZ + 0.6), stain, bevel=0)
    for (x, y) in ((74.6, 12.0), (74.6, 24.0), (74.6, 36.0)):
        torus(K, (x + 0.35, y, 0.4), 0.8, 0.32, M.rub, seg=20, rseg=8, F=Matrix.Translation((x + 0.35, y, 0.4)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-(x + 0.35), -y, -0.4)))
    bx(K, (75.0, -3.0, WZ - 0.4), (75.1, 46.0, WZ + 0.6), stain, bevel=0)
    for (x, y) in ((73.4, 8.0), (73.4, 30.0), (73.4, 43.0), (0.0, 43.4)):   # bollards
        K.cyl((x, y, qz + 0.6), 0.55, 1.2, M.dark, 'Z', seg=16); K.cyl((x, y, qz + 1.25), 0.75, 0.2, M.dark, 'Z', seg=16)
    ladder(K, (75.2, 18.0, WZ - 0.5), (75.2, 18.0, qz + 1.0), M.dark, w=0.8, normal=(1, 0, 0))
    # -- the bunker: the core, battered foot, precast panels on the east face, the arched front wall, the pen inside
    batter(K, 3, 3, 69, 46, qz, 3.0, 1.4, cwD)
    precast(K, 53, 3, 69, 44, qz, 20.0, core, cw, px=7.4, pz=4.6, holes=[('S', 0, 99, 0, 99), ('E', 28.5, 33.5, 0, 9.2)], seed=27)
    bx(K, (3.0, 3.0, qz), (19.0, 44.0, 20.0), core, bevel=0.12)   # (the core round the pen, the pen itself left open)
    bx(K, (19.0, 3.0, qz), (53.0, 20.0, 20.0), core, bevel=0.12)
    AR = arch_pts(20.0, 52.0, 6.0, 16.0, n=28)
    prism(K, AR + [(53.0, 6.0), (53.0, 20.0), (19.0, 20.0), (19.0, 6.0)], 20.0, 44.0, core, axis='Y', bevel=0, name='over_vault')
    outline = [(3.0, -2.0), (20.0, -2.0)] + AR + [(52.0, -2.0), (69.0, -2.0), (69.0, 20.0), (3.0, 20.0)]
    prism(K, outline, 44.0, 46.2, front, axis='Y', bevel=0.1, name='front_arch')
    # tide line on the front, wet stains running down from the roof
    bx(K, (3.0, 46.2, -2.0), (20.0, 46.3, WZ + 1.0), stain, bevel=0); bx(K, (52.0, 46.2, -2.0), (69.0, 46.3, WZ + 1.0), stain, bevel=0)
    # the archivolt: a stepped concrete band round the opening, a red-painted steel lip
    ring_o = [(36.0 + (x - 36.0) * 1.1, 6.0 + (z - 6.0) * 1.12 if z > 6.0 else z) for x, z in AR]
    for (a, b_), (c, d) in zip(zip(AR, AR[1:]), zip(ring_o, ring_o[1:])):
        khull(K, [(a[0], 46.1, a[1]), (b_[0], 46.1, b_[1]), (c[0], 46.1, c[1]), (d[0], 46.1, d[1]),
                  (a[0], 46.9, a[1]), (b_[0], 46.9, b_[1]), (c[0], 46.9, c[1]), (d[0], 46.9, d[1])], cw[2], bevel=0.04, name='archivolt')
    for (a, b_) in zip(AR, AR[1:]): K.rod((a[0], 46.75, a[1]), (b_[0], 46.75, b_[1]), 0.22, M.red, seg=6)
    for x in (20.0, 52.0):
        bx(K, (x - 1.4, 46.1, -2.0), (x + 1.4, 47.0, 6.0), cw[2], bevel=0.08)
    # inside the pen: side walls, the vault, the back wall in gloom; catwalks along the sides with rails; dim lamps
    for (x0, x1) in ((19.0, 20.0), (52.0, 53.0)): bx(K, (x0, 20.0, -2.0), (x1, 44.2, 16.0), cwD, bevel=0.05)
    sheet(K, [[(x, y, z) for x, z in AR] for y in (44.2, 20.0)], K.mat('sp_vault', '#2a2f2c', 'wall'), name='vault')
    bx(K, (19.0, 19.0, -2.0), (53.0, 20.2, 16.0), gloom, bevel=0)
    for (x0, x1) in ((20.0, 23.0), (49.0, 52.0)):
        bx(K, (x0, 20.2, 1.2), (x1, 44.0, 1.6), M.dark, bevel=0.04)
        railing(K, [((x1 if x0 < 30 else x0), 21.0), ((x1 if x0 < 30 else x0), 43.6)], 1.6, M.yel, h=1.1, post=0.06, step=3.0)
    for y in (26.0, 34.0, 41.0):
        for x in (24.0, 48.0):
            K.cyl((x, y, 13.8), 0.45, 0.3, M.dark, 'Z', seg=10, bevel=0); K.cyl((x, y, 13.62), 0.36, 0.08, glow(K.mat('sp_plamp', '#ffd08a', 'lamp'), '#ffd08a', 6.0), 'Z', seg=10, bevel=0)
    point_light(K, (36.0, 36.0, 12.0), 900.0, '#ffb070', 1.0); point_light(K, (36.0, 26.0, 9.0), 500.0, '#ff9a60', 1.0)
    # a submarine's sail and casing, dark, in the pen's gloom
    subm = K.mat('sp_sub', '#2c3130', 'metal')
    K.cyl((36.0, 34.0, 0.2), 3.0, 22.0, subm, 'Y', seg=32)
    sphere(K, (36.0, 45.0, 0.2), 3.0, subm, seg=32, rings=16, scale=(1, 1.4, 1))
    khull(K, [(34.8, 34.0, 0.5), (37.2, 34.0, 0.5), (34.8, 41.0, 0.5), (37.2, 41.0, 0.5), (35.1, 35.0, 7.0), (36.9, 35.0, 7.0), (35.1, 39.6, 7.0), (36.9, 39.6, 7.0)], subm, bevel=0.2, smooth=False)
    for (dy, h) in ((36.0, 9.5), (37.4, 8.6)): K.rod((36.0, dy, 7.0), (36.0, dy, h), 0.12, M.dark, seg=6)
    K.box((36.0, 39.4, 5.0), (6.0, 0.6, 0.3), subm, bevel=0.05)
    # the vents in the front wall: louvred grilles in steel frames
    for x in (8.0, 64.0):
        bx(K, (x - 2.3, 46.1, 5.6), (x + 2.3, 46.6, 10.4), M.dark, bevel=0.05)
        for k in range(6): K.box((x, 46.6, 6.1 + k * 0.75), (4.0, 0.12, 0.45), M.steel, rx=-0.6, bevel=0)
    # the star over the arch, relief in red with a gold rim
    star3d(K, (36.0, 48.35, 22.0), 1.85, (0, 1, 0), K.mat('sp_star', '#b3261e', 'paint', is_team=True), K.mat('sp_starrim', '#c9a34a', 'metal'), t=0.5)
    # pen gate lamps and a red/green traffic light pair either side of the opening
    for (x, col) in ((17.6, '#ff3a28'), (54.4, '#3aff6a')):
        bx(K, (x - 0.5, 46.2, 9.0), (x + 0.5, 47.0, 11.6), M.dark, bevel=0.04)
        sphere(K, (x, 47.05, 10.9), 0.35, glow(K.mat('sp_sig' + col, col, 'lamp'), col, 4.0), seg=12, rings=6)
        sphere(K, (x, 47.05, 9.8), 0.35, M.dark, seg=12, rings=6)
    for x in (12.0, 60.0): lampbox(K, (x, 46.2, 14.0), (0, 1, 0), M.dark, M.lamp, 0.9)
    # the east door, a stair down to the quay
    bx(K, (69.0, 28.5, qz), (69.6, 33.5, 9.2), M.olivd, bevel=0.04)
    bx(K, (69.3, 29.0, qz + 0.1), (69.85, 33.0, 8.6), M.oliv, bevel=0.05)
    for z in (3.0, 5.0, 7.0): bx(K, (69.8, 29.2, z - 0.18), (70.0, 32.8, z + 0.18), M.olivd, bevel=0.02)
    bx(K, (69.0, 28.0, 9.2), (71.4, 34.0, 9.9), M.cap, bevel=0.08)
    lampbox(K, (69.6, 35.0, 8.6), (1, 0, 0), M.dark, M.lamp, 0.8)
    pipe_run(K, [(69.8, 6.0, 3.0), (69.8, 26.0, 3.0), (69.8, 26.0, 18.0)], 0.35, M.steel, flange=M.dark)
    # -- the roof slab and its red top with the diagonal joints, a drip edge, scuppers
    bx(K, (1.0, 1.0, 20.0), (71.0, 48.0, 24.0), cwD, bevel=0.2)
    bx(K, (1.0, 47.8, 20.0), (71.0, 48.3, 21.0), stain, bevel=0.03)
    bx(K, (1.3, 1.3, 24.0), (70.7, 47.7, 24.9), redroof, bevel=0.12)
    seam = K.mat('sp_seam', '#6e1f19', 'paint', is_team=True, k_age=2.0)
    X0, X1, Y0, Y1 = 1.6, 70.4, 1.6, 47.4
    for c in range(10, 120, 10):
        pts = [(x, c - x) for x in (X0, X1) if Y0 <= c - x <= Y1] + [(c - y, y) for y in (Y0, Y1) if X0 <= c - y <= X1]
        if len(pts) >= 2:
            (a0, a1), (b0, b1) = pts[0], pts[1]
            if abs(a0 - b0) + abs(a1 - b1) > 1.0: K.rod((a0, a1, 24.95), (b0, b1, 24.95), 0.16, seam, seg=6)
    for (x, y) in ((20.0, 30.0), (44.0, 38.0)):
        bx(K, (x, y, 24.9), (x + 3.0, y + 3.0, 25.5), M.steel, bevel=0.05); bx(K, (x + 0.3, y + 0.3, 25.5), (x + 2.7, y + 2.7, 25.7), M.dark, bevel=0.03)
    for x in (6.0, 30.0, 50.0, 66.0): K.rod((x, 46.6, 24.9), (x, 46.6, 26.8), 0.07, M.copper, seg=6)
    pipe_run(K, [(14.0, 11.0, 25.3), (14.0, 20.0, 25.3), (51.6, 20.0, 25.3)], 0.25, M.dark, elbow=True)
    for x in (10.0, 30.0, 42.0, 62.0): bx(K, (x - 0.4, 47.9, 21.0), (x + 0.4, 49.2, 21.6), M.dark, bevel=0.03)
    # the ventilation tower: concrete, louvres on its faces, a dark grille top, a fan cowl
    bx(K, (52.0, 8.0, 24.9), (62.0, 18.0, 32.4), cw[1], bevel=0.12)
    for k in range(6):
        K.box((57.0, 18.1, 26.2 + k * 1.0), (8.0, 0.14, 0.55), M.dark, rx=-0.6, bevel=0)
        K.box((62.1, 13.0, 26.2 + k * 1.0), (0.14, 8.0, 0.55), M.dark, ry=0.6, bevel=0)
    bx(K, (51.6, 7.6, 32.4), (62.4, 18.4, 33.0), M.cap, bevel=0.06)
    bx(K, (53.0, 9.0, 33.0), (61.0, 17.0, 33.5), M.dark, bevel=0.03)
    for k in range(9): bx(K, (53.1 + k * 0.95, 9.1, 33.5), (53.4 + k * 0.95, 16.9, 33.7), M.steel, bevel=0)
    # the aerial with its red light, a hatch, a periscope-like vent pipe, an air-raid siren on a short mast
    bx(K, (10.8, 8.8, 24.9), (13.2, 11.2, 25.6), M.cap, bevel=0.05)
    K.cyl((12.0, 10.0, 31.6), 0.16, 12.0, M.galv, 'Z', seg=8, r2=0.07)
    for z in (28.0, 32.0): K.rod((10.6, 10.0, z), (13.4, 10.0, z), 0.05, M.galv, seg=4)
    warn_lamp(K, (12.0, 10.0, 37.9), M, r=0.32)
    for (gx, gy) in ((7.0, 6.0), (17.0, 6.0), (12.0, 16.0)): K.rod((12.0, 10.0, 33.0), (gx, gy, 24.95), 0.03, M.dark, seg=4)
    bx(K, (24.0, 8.0, 24.9), (28.0, 12.0, 25.8), M.steel, bevel=0.06)
    K.rod((40.0, 12.0, 24.9), (40.0, 12.0, 29.0), 0.25, M.steel); K.cyl((40.0, 12.0, 29.4), 0.7, 0.9, M.dark, 'Z', seg=12, r2=0.9)
    for k in range(3): K.cyl((40.0, 12.0, 29.6), 0.5, 0.6, M.galv, 'X' if k % 2 else 'Y', seg=10)
    railing(K, [(1.4, 47.4), (71.0, 47.4), (71.0, 1.4)], 24.9, M.dark, h=1.0, post=0.06, step=3.6)
    # -- the breakwaters: concrete piers into the water, their deck slabs, kerbs, bollards, beacon lights at their heads
    for x0 in (8.0, 54.0):
        x1 = x0 + 10.0
        bx(K, (x0, 46.0, -3.0), (x1, 70.0, 4.4), cw[0], bevel=0.14)
        bx(K, (x0 - 0.4, 46.0, -3.0), (x1 + 0.4, 70.4, WZ + 0.7), stain, bevel=0.1)
        slab_grid(K, x0 + 0.2, 46.0, x1 - 0.2, 69.8, 4.3, 4.6, [M.slab, cw[2]], step=5.0, seed=int(x0))
        for x in (x0 + 0.4, x1 - 0.4): bx(K, (x - 0.4, 46.6, 4.6), (x + 0.4, 69.6, 5.1), M.cap, bevel=0.05)
        for y in (52.0, 60.0):
            K.cyl((x0 + 5.0, y, 5.2), 0.5, 1.2, M.dark, 'Z', seg=14); K.cyl((x0 + 5.0, y, 5.85), 0.7, 0.18, M.dark, 'Z', seg=14)
        for y in (50.0, 57.0, 64.0):
            for x in (x0 - 0.35, x1 + 0.35):
                torus(K, (x, y, 1.4), 0.75, 0.3, M.rub, seg=20, rseg=8, F=Matrix.Translation((x, y, 1.4)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-x, -y, -1.4)))
        bx(K, (x0 + 3.6, 65.6, 4.6), (x0 + 6.4, 68.4, 6.0), M.cap, bevel=0.06)
        K.cyl((x0 + 5.0, 67.0, 7.0), 0.75, 2.0, M.red, 'Z', seg=16)
        for z in (6.4, 7.6): K.cyl((x0 + 5.0, 67.0, z), 0.8, 0.25, M.white, 'Z', seg=16, bevel=0)
        sphere(K, (x0 + 5.0, 67.0, 8.4), 0.6, glow(K.mat('sp_beacon', '#ff6a50', 'lamp'), '#ff6a50', 3.0), seg=16, rings=8)
        stripes(K, (x0 + 5.0, 70.05, 4.0), (10.0, 0.08, 0.8), 0.0, M.yel, M.blk, n=8)
    # -- on the quay: a torpedo on its cradle trolley, crates, drums, a fire point, a lamp post
    tm = K.mat('sp_torp', '#5a5e55', 'metal')
    for y in (8.0, 14.0): bx(K, (71.0, y - 0.4, qz), (73.6, y + 0.4, qz + 1.4), M.dark, bevel=0.04)
    K.cyl((72.3, 11.0, qz + 2.0), 0.7, 9.0, tm, 'Y', seg=24)
    sphere(K, (72.3, 15.5, qz + 2.0), 0.7, tm, seg=24, rings=12, scale=(1, 1.6, 1))
    K.cyl((72.3, 6.3, qz + 2.0), 0.7, 0.4, M.dark, 'Y', seg=24, r2=0.3)
    for a in (0.0, math.pi / 2): K.box((72.3, 6.2, qz + 2.0), (1.8, 0.4, 0.08), M.dark, rx=0, ry=a, bevel=0)
    K.cyl((72.3, 13.2, qz + 2.0), 0.72, 0.4, M.red, 'Y', seg=24, bevel=0)
    crate(K, 70.0, 38.0, qz, 2.6, 2.2, 1.6, M.oliv, M.olivd); crate(K, 70.4, 38.3, qz + 1.6, 2.0, 1.6, 1.2, M.olivd, M.dark)
    drum(K, (73.6, 40.5, qz), M.rdark, M.dark, r=0.8, h=2.4); drum(K, (73.4, 42.6, qz), M.oliv, M.dark, r=0.8, h=2.4)
    drum(K, (0.6, 38.0, qz), M.oliv, M.dark, r=0.8, h=2.4)
    bx(K, (-1.8, 30.0, qz), (-0.6, 33.0, qz + 3.4), M.red, bevel=0.05)
    lamp_post(K, M, 74.0, 1.0, qz, 9.0, (0, 1, 0)); lamp_post(K, M, -2.0, 1.0, qz, 9.0, (0, 1, 0))
    return K.objs


WHIP_HEX = __import__('os').environ.get('SB_WHIP', '#5a5e58')   # (Phase 2.8 whip colour, a steel grey; they were M.dark, '#2e302c')
DETAIL = {'tech27': detail_tech, 'sigbureau27': detail_sig, 'subpen27': detail_subpen}
