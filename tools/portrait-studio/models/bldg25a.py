"""Portrait studio, Phase 2.5 (agent S): battlefield orientation for the approved Soviet Power Plant and Rebel Vehicle Works,
the Soviet Flame Tower's quality pass, and the first Allied Priority 1 structures (Power Plant, Barracks, War Factory, Gun
Turret, Pillbox).

Offline only, for HUD portraits: nothing here changes a battlefield asset.

Orientation (owner, Phase 2.5): every structure portrait shows the side and layout the battlefield shows. The game draws the
+x (east) face on the right and the +y (south) face on the left; the studio's building camera (az -45) sees +x and -y, a mirror
image. So each structure here is mirrored in y (bldg24.mirror: the root's y scale -1), as the Phase 2.4 structures are, and
its detail sits on the faces the game shows (+x and +y in the model's own coordinates). Painted markings are flipped before
they are placed (mdecal), so they read the right way round in the mirror. Verified against the game's own models: the voxel
models dumped from the running game (STRUCTURES / HEADS) drawn in the battlefield's projection, and battlefield screenshots.

The Allied structures have no Blender source: they are new portrait models built here on the game's own designs
(src/lookstructs.js TS_MODELS power_allies, barracks_allies, factory_allies; src/models.js STRUCTURES.turret, pillbox and
HEADS.turret), on the same coordinates (one unit a voxel, 24 to a cell), so each keeps its battlefield silhouette and layout.
"""
import math, os, random
import bpy, bmesh
from mathutils import Vector, Matrix
from PIL import Image
import buildings as B
from buildings import Kit, make_mat, lin, hazard_rgba, star_rgba, plate_rgba, open_tower
import bldg24 as P
from bldg24 import (mirror, generate, load, ring_pts, railing, ladder, lampbox, drum, sandbag, sandbag_ring, bolt_row, cable,
                    pipe_run, stripes, named, hide, restyle, brick, glow, sphere, torus, common_mats, sub, handwheel, tank, sheet)


def mdecal(K, img, name, at, normal, size, **kw):
    """A decal on a mirrored structure: the picture flipped first, so the mirror shows it the right way round."""
    return K.decal(img.transpose(Image.FLIP_LEFT_RIGHT), name, at, normal, size, **kw)


# ======================================================================================================================
# 1. Soviet Power Plant (power_soviets.blend; layout in buildings.detail_power's notes). Battlefield view: the hall's portico
# front (+y) on the left, its +x end wall (the star) on the right, the cooling tower behind, the transformer and pylons right.
# The approved detail is kept and moved to the faces the game shows.
# ======================================================================================================================
def detail_power25(root, objs):
    mirror(root); K = Kit(root, 'soviets')
    steel = K.mat('pp_steel', '#5d625c', 'metal'); dark = K.mat('pp_dark', '#33352f', 'metal'); green = K.mat('pp_green', '#4a5544', 'paint')
    red = K.mat('pp_red', '#8f2a20', 'paint', is_team=True); lamp = K.mat('pp_lamp', '#ffd590', 'lamp')
    yellow = K.mat('pp_yellow', '#c9a232', 'paint'); rub = K.mat('pp_rub', '#1d1d1c', 'rubber')
    # the Soviet star on the hall's end wall, a red band under the cornice on the end wall and along the front frieze
    mdecal(K, star_rgba(), 'pp_star', (46.08, 37.0, 7.6), (1, 0, 0), 8.6)
    K.box((46.1, 37.0, 12.2), (0.25, 18.0, 0.9), red, bevel=0.03)
    for (x0, x1) in ((2.4, 17.2), (30.8, 45.6)): K.box(((x0 + x1) / 2, 46.25, 12.75), (x1 - x0, 0.25, 0.55), red, bevel=0.02)
    # the steam main: two insulated pipes on brackets along the hall's end wall, under the star, flanged every few units, then
    # down into the transformer yard
    for (z, r) in ((2.9, 0.75), (4.7, 0.55)):
        K.cyl((47.1, 36.0, z), r, 18.0, steel, 'Y', seg=18)
        for y in range(28, 46, 3): K.cyl((47.1, y + 0.5, z), r + 0.22, 0.35, dark, 'Y', seg=18)
    for y in (30.0, 36.0, 42.0): K.box((46.6, y, 3.8), (1.2, 0.4, 3.0), dark)
    K.cyl((47.1, 27.0, 2.6), 0.75, 1.6, steel, 'Y', seg=18); pipe_run(K, [(47.1, 27.0, 2.9), (47.1, 24.5, 2.9), (47.1, 24.5, 1.4)], 0.75, steel, flange=dark)
    K.cyl((47.1, 24.5, 1.25), 1.0, 0.4, dark, 'Z', seg=18)
    # electrical cabinets at the transformer yard's east edge, with a hazard sign; cable trench covers to the pylons
    for y in (9.5, 13.0):
        K.box((46.6, y, 3.2), (2.0, 3.0, 4.4), green); K.box((47.62, y, 3.4), (0.06, 2.6, 4.0), dark, bevel=0.02)
        K.cyl((47.7, y + 1.0, 3.4), 0.1, 0.15, dark, 'X', seg=6, bevel=0)
    mdecal(K, hazard_rgba(), 'pp_hazard', (47.7, 9.5, 4.0), (1, 0, 0), 1.6)
    for k in range(6): K.box((38.0, 16.8 + k * 0.62, 1.06), (6.0, 0.56, 0.12), steel, bevel=0.02)
    for (c, s) in (((38.0, 6.8, 1.02), (16.0, 0.5, 0.04)), ((38.0, 17.2, 1.02), (16.0, 0.5, 0.04)), ((29.8, 12.0, 1.02), (0.5, 10.8, 0.04)), ((46.2 - 0.9, 12.0, 1.02), (0.5, 10.8, 0.04))):
        K.box(c, s, yellow, bevel=0)
    # drums and a cable reel in the yard's front corner (the corner nearest the viewer on the right)
    for (x, y) in ((44.5, 21.2), (46.3, 20.6), (45.4, 19.0)): K.cyl((x, y, 2.4), 0.85, 2.8, dark if x > 45 else red, 'Z', seg=18)
    K.cyl((40.6, 25.6, 2.6), 2.2, 1.6, K.mat('pp_wood', '#6a4a2c', 'wood'), 'X', seg=24); K.cyl((40.6, 25.6, 2.6), 1.4, 1.7, rub, 'X', seg=24)
    # the tower's caged ladder on its seen side (+x, +y), following the shell's profile; the aviation light; the open top
    rings = []
    for o in objs:
        if o.name.split('.')[0] != 'shell': continue
        ws = [o.matrix_world @ v.co for v in o.data.vertices]
        loc = [root.matrix_world.inverted() @ w for w in ws]   # (the model's own coordinates, whatever the mirror)
        rings.append((sum(v.z for v in loc) / len(loc), max(math.hypot(v.x - 14.0, v.y - 14.0) for v in loc)))
    rings.sort()
    if rings:
        a = math.pi / 4 - 0.32; u = Vector((math.cos(a), math.sin(a), 0)); side = Vector((-u.y, u.x, 0))
        rail = [(z, r + 0.55) for z, r in rings]; last = None
        for z, r in rail:
            p = Vector((14.0, 14.0, z)) + u * r
            if last is not None:
                for sgn in (1, -1): K.rod(last + side * 0.55 * sgn, p + side * 0.55 * sgn, 0.09, dark)
                K.rod(last + u * 0.9, p + u * 0.9, 0.06, dark)
            K.rod(p + side * 0.55, p - side * 0.55, 0.07, dark)
            last = p
        top = Vector((14.0, 14.0, rings[-1][0])) + u * (rings[-1][1] + 0.55)
        K.box(tuple(top + Vector((0, 0, 0.2))), (2.2, 2.2, 0.15), dark, rz=a, bevel=0.02)
        K.cyl((14.0 + u.x * rings[-1][1], 14.0 + u.y * rings[-1][1], rings[-1][0] + 2.0), 0.35, 0.6, K.mat('pp_avn', '#ff3020', 'lamp'), 'Z', seg=10)
        open_tower(K, objs, rings)
    # the front (+y), as the battlefield shows it: the game's tall arched windows, the small windows behind the portico and the
    # door are lit from inside; in the .blend they sit inside the wall, so they are made here on its face
    gl = K.mat('pp_glass', '#2c4452', 'glass'); fr = K.mat('pp_frame', '#e4e2d8', 'paint'); lit = glow(K.mat('pp_lit', '#4a3a24', 'ground'), '#ffc070', 0.9)
    for x in (9.0, 39.0):
        window(K, (x, 46.0, 7.4), (0, 1, 0), 3.6, 6.2, gl, fr, mull=1, lit=lit)
        K.cyl((x, 45.88, 10.5), 1.8, 0.06, gl, 'Y', seg=32, bevel=0); K.cyl((x, 45.7, 10.5), 1.62, 0.04, lit, 'Y', seg=32, bevel=0)
        pts = [Vector((x + 1.95 * math.cos(a), 46.08, 10.5 + 1.95 * math.sin(a))) for a in [math.pi * k / 12 for k in range(13)]]
        for p0, p1 in zip(pts, pts[1:]): K.rod(p0, p1, 0.16, fr, seg=8)
        K.box((x, 46.12, 12.55), (0.6, 0.3, 0.5), fr, bevel=0.04)   # the keystone
    for x in (19.0, 29.0): window(K, (x, 46.0, 6.6), (0, 1, 0), 2.6, 4.6, gl, fr, mull=1, lit=lit)
    K.box((24.0, 45.93, 4.2), (5.8, 0.1, 6.6), K.mat('pp_doorf', '#3a2a22', 'paint'), bevel=0)
    for dx in (-1.4, 1.4):
        K.box((24.0 + dx, 46.0, 3.9), (2.5, 0.12, 5.6), K.mat('pp_door', '#4a3428', 'paint', k_age=1.3), bevel=0.04)
        for z in (2.4, 5.2): K.box((24.0 + dx, 46.08, z), (1.9, 0.06, 2.0), K.mat('pp_doorp', '#3e2c22', 'paint'), bevel=0.03)
    K.box((24.0, 46.0, 7.35), (5.6, 0.08, 0.7), lit, bevel=0); K.box((24.0, 46.05, 7.35), (0.12, 0.1, 0.7), fr, bevel=0)
    K.cyl((23.6, 46.1, 3.8), 0.1, 0.25, K.mat('pp_brass', '#9a7a3a', 'metal'), 'Y', seg=8, bevel=0); K.cyl((24.4, 46.1, 3.8), 0.1, 0.25, K.mat('pp_brass', '#9a7a3a', 'metal'), 'Y', seg=8, bevel=0)
    sphere(K, (24.0, 46.9, 13.6), 0.35, lamp, seg=16, rings=8); point_light(K, (24.0, 46.9, 13.0), 25.0, '#ffc880', 0.3)
    # lamps on the hall's end wall and on the front pilasters
    for (x, y, nx, ny) in ((46.2, 31.0, 1, 0), (46.2, 43.0, 1, 0), (14.0, 46.3, 0, 1), (34.0, 46.3, 0, 1)):
        K.box((x + nx * 0.4, y + ny * 0.4, 11.0), (0.4 + 0.4 * abs(nx), 0.4 + 0.4 * abs(ny), 0.4), dark)
        K.box((x + nx * 0.9, y + ny * 0.9, 10.7), (0.9, 0.9, 0.3), lamp, bevel=0.02)
    return K.objs


# ======================================================================================================================
# 2. Rebel Vehicle Works (vehicleworks.blend; layout in buildings.detail_factory's notes). Battlefield view: the long front
# wall (+y) with the big door on the left, the lean-to end (+x) on the right, the flue on the far roof slope. The door
# opening (x 20..52, z 1..16) is closed by the game's roller door (models.js factoryDoor: dark steel slats). The approved
# sign plate with its insignia slot moves to the front wall left of the door, on stiffeners like the ones it was bolted to.
# ======================================================================================================================
def detail_factory25(root, objs):
    mirror(root); K = Kit(root, 'rebels')
    olive = K.mat('vw_olive', '#5b5a3a', 'paint'); rust = K.mat('vw_rust', '#6b3a1c', 'metal'); steel = K.mat('vw_steel', '#4d4d47', 'metal')
    dark = K.mat('vw_dark', '#2a2a26', 'metal'); sand = K.mat('vw_sand', '#a89060', 'cloth'); wood = K.mat('vw_wood', '#7a5a34', 'wood')
    teal = K.mat('vw_teal', '#4e8580', 'paint', is_team=True); lamp = K.mat('vw_lamp', '#ffcf80', 'lamp'); brass = K.mat('vw_brass', '#9a7a3a', 'metal')
    red = K.mat('vw_red', '#8a2c22', 'paint'); green = K.mat('vw_green', '#3d5a44', 'paint')
    sheetd = K.mat('vw_sheetd', '#4a4a33', 'paint')
    Y = 46.0   # the front wall's face
    # stiffeners on the front wall, as on the back (vertical channels every 8 units), where the door leaves room
    for x0 in (6, 14, 54):
        K.box((x0 + 0.5, Y + 0.5, 9.5), (1.0, 1.0, 15.0), sheetd, bevel=0.04)
    # the roller door, closed (the game's factoryDoor): slats, a bottom rail, guide channels, a lock bar, a hood above
    slat = K.mat('vw_slat', '#3b3b37', 'metal', corrugate=None); slatd = K.mat('vw_slatd', '#2c2c28', 'metal')
    for z in range(1, 16):
        K.box((36.0, Y + 0.12, z + 0.5), (32.0, 0.22, 0.92), slat if z % 2 else slatd, bevel=0.06)
    K.box((36.0, Y + 0.3, 1.25), (32.0, 0.45, 0.5), dark, bevel=0.03)
    for x in (20.3, 51.7): K.box((x, Y + 0.45, 8.5), (0.6, 0.7, 15.0), dark, bevel=0.03)
    K.box((36.0, Y + 0.6, 15.6), (32.4, 1.0, 0.9), steel, bevel=0.05)
    for x in (34.0, 38.0): K.box((x, Y + 0.38, 2.1), (0.5, 0.3, 0.8), brass, bevel=0.02)
    rnd = random.Random(4)
    rstain = K.mat('vw_rstain', '#4a3424', 'metal')
    for k in range(5): K.box((rnd.uniform(22, 50), Y + 0.25, rnd.uniform(1.6, 6)), (rnd.uniform(0.8, 1.8), 0.03, 0.35), rstain, bevel=0)
    # the workshop's sign: the approved plate (olive, teal border) bolted across the stiffeners left of the door, and the
    # insignia slot on it (a picture in insignia/, rebels-sign.png or rebels.png, else the plate stays bare)
    SX, SZ = 11.0, 9.4
    K.box((SX, Y + 1.05, SZ), (12.0, 0.25, 9.6), olive, bevel=0.05)
    mdecal(K, plate_rgba(512, ground='#4f5233', border='#3f7570', aspect=1.25), 'vw_plate', (SX, Y + 1.19, SZ), (0, 1, 0), 9.0, aspect=1.25)
    from insignia import insignia_rgba
    mark = insignia_rgba('rebels', 'sign')
    if mark is not None: mdecal(K, mark, 'vw_insignia', (SX, Y + 1.25, SZ), (0, 1, 0), 7.2, aspect=mark.size[0] / mark.size[1])
    for x in (SX - 5.6, SX + 5.6):
        for z in (SZ - 4.4, SZ + 4.4): K.cyl((x, Y + 1.25, z), 0.25, 0.3, brass, 'Y', seg=8)
    # patched panels with rivets, a teal stripe along the foot either side of the door
    for (x, z, w, h, m) in ((57.0, 12.0, 3.6, 3.2, rust), (57.0, 4.6, 3.6, 4.2, olive), (16.6, 15.0, 2.4, 2.0, rust)):
        K.box((x, Y + 0.3, z), (w, 0.2, h), m, bevel=0.03)
        for dx in (-w / 2 + 0.4, w / 2 - 0.4):
            for dz in (-h / 2 + 0.4, h / 2 - 0.4): K.cyl((x + dx, Y + 0.45, z + dz), 0.14, 0.2, steel, 'Y', seg=6, bevel=0)
    for (x0, x1) in ((4.0, 18.0), (54.0, 60.0)): K.box(((x0 + x1) / 2, Y + 1.15, 1.6), (x1 - x0, 0.2, 0.9), teal, bevel=0.03)
    # wall lamps (goosenecks) over the sign and either side of the door, lit
    for (x, y0) in ((11.0, Y + 1.0), (23.0, Y + 1.1), (49.0, Y + 1.1)):
        K.rod((x, y0, 16.4), (x, y0 + 1.2, 17.0), 0.12, dark); K.cyl((x, y0 + 1.4, 16.7), 0.7, 0.5, dark, 'Z', seg=14, r2=0.3)
        K.cyl((x, y0 + 1.4, 16.42), 0.55, 0.06, lamp, 'Z', seg=14)
    # stores along the wall: gas bottles chained to it, jerry cans, crates by the lean-to, sandbags, a tyre leaning
    for (x, m) in ((55.6, green), (56.8, red)):
        K.cyl((x, Y + 0.6, 3.2), 0.5, 4.4, m, 'Z', seg=16); K.cyl((x, Y + 0.6, 5.6), 0.28, 0.5, brass, 'Z', seg=10)
    K.box((56.2, Y + 1.05, 4.2), (2.4, 0.12, 0.16), dark, bevel=0)
    for k in range(3): K.box((5.6 + k * 1.3, Y + 0.9, 1.9), (1.1, 1.2, 1.8), olive if k % 2 else red)
    for (x, y, z, s) in ((62.0, 45.8, 2.0, 2.0), (64.4, 46.0, 2.0, 2.0), (63.2, 45.9, 4.0, 1.8)):
        K.box((x, y, z), (s, s, s), wood); K.box((x, y + s / 2 + 0.02, z), (s * 0.9, 0.05, 0.2), dark, bevel=0)
    for k in range(4):
        for j in range(2 if k % 2 == 0 else 1):
            K.box((66.0 + k * 1.5 + (0.75 if j else 0), 46.9, 1.5 + j * 0.9), (1.6, 1.0, 0.9), sand, bevel=0.3)
    K.cyl((69.0, 43.2, 2.6), 1.8, 0.9, K.mat('vw_tyre', '#262420', 'rubber'), 'Y', seg=24, F=Matrix.Translation((69.0, 43.2, 2.6)) @ Matrix.Rotation(-0.25, 4, 'X') @ Matrix.Translation((-69.0, -43.2, -2.6)))
    # under the lean-to: an engine block on a stand, a chain hoist from the beam
    K.box((66.0, 26.0, 3.0), (3.0, 2.2, 2.0), steel); K.box((66.0, 26.0, 4.3), (2.4, 1.8, 0.6), dark)
    for dy in (-1.4, 1.4): K.box((66.0, 26.0 + dy, 1.5), (0.3, 0.3, 2.2), dark)
    K.rod((66.0, 26.0, 5.0), (66.0, 26.0, 11.8), 0.08, dark); K.box((66.0, 26.0, 9.0), (0.8, 0.6, 1.0), K.mat('vw_yel', '#c9a232', 'paint'))
    return K.objs


# ======================================================================================================================
# Shared finishing for Phase 2.5 (material passes over make_mat materials; geometry cuts)
# ======================================================================================================================
def _sock(m, name):
    b = m.node_tree.nodes['Principled BSDF']; return b, b.inputs[name].links[0].from_socket if b.inputs[name].links else None


def formwork(m, step=1.6, depth=0.25, darken=0.18):
    """Board-marked concrete over a make_mat material: horizontal pour lines every `step` up and fine board grain (bump),
    a little darker along each line."""
    N = m.node_tree.nodes; L = m.node_tree.links; b, src = _sock(m, 'Base Color')
    geo = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], sep.inputs[0])
    wv = N.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'Z'; wv.wave_profile = 'SAW'
    wv.inputs['Scale'].default_value = 1.0 / step / 6.2832 * 6.2832 / 1.0; wv.inputs['Distortion'].default_value = 0.6
    wv.inputs['Detail'].default_value = 3; L.new(geo.outputs['Position'], wv.inputs['Vector'])
    mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.0; mr.inputs['From Max'].default_value = 0.12
    mr.inputs['To Min'].default_value = 1.0 - darken; mr.inputs['To Max'].default_value = 1.0; L.new(wv.outputs['Fac'], mr.inputs['Value'])
    cmb = N.new('ShaderNodeCombineColor'); [L.new(mr.outputs['Result'], cmb.inputs[i]) for i in range(3)]
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0
    L.new(src, mx.inputs['A']); L.new(cmb.outputs['Color'], mx.inputs['B']); L.new(mx.outputs['Result'], b.inputs['Base Color'])
    bump = b.inputs['Normal'].links[0].from_node
    h = N.new('ShaderNodeMath'); h.operation = 'MULTIPLY'; L.new(mr.outputs['Result'], h.inputs[0]); h.inputs[1].default_value = depth
    old = bump.inputs['Height'].links[0].from_socket if bump.inputs['Height'].links else None
    if old is not None:
        ad = N.new('ShaderNodeMath'); ad.operation = 'ADD'; L.new(old, ad.inputs[0]); L.new(h.outputs[0], ad.inputs[1]); L.new(ad.outputs[0], bump.inputs['Height'])
    else: L.new(h.outputs[0], bump.inputs['Height'])
    bump.inputs['Strength'].default_value = max(bump.inputs['Strength'].default_value, 0.3)
    return m


def heat_tint(m, axis_obj_coord='X', a=0.0, b=1.0):
    """Heat discolouration on steel: along the object's own axis from a (cold) to b (hot): straw, bronze, purple, blue-black,
    mixed over the base colour."""
    N = m.node_tree.nodes; L = m.node_tree.links; bsdf, src = _sock(m, 'Base Color')
    tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sep.inputs[0])
    mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = a; mr.inputs['From Max'].default_value = b
    L.new(sep.outputs[axis_obj_coord], mr.inputs['Value'])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.0; L.new(tc.outputs['Object'], nz.inputs['Vector'])
    ad = N.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; L.new(nz.outputs['Fac'], ad.inputs[0]); ad.inputs[1].default_value = 0.25
    L.new(mr.outputs['Result'], ad.inputs[2])
    ramp = N.new('ShaderNodeValToRGB'); L.new(ad.outputs[0], ramp.inputs['Fac']); E = ramp.color_ramp.elements
    E[0].position = 0.25; E[0].color = (*lin('#4a4a42'), 1); E[1].position = 1.05; E[1].color = (*lin('#141210'), 1)
    for p, c in ((0.42, '#7a6a3a'), (0.56, '#6a4a2a'), (0.68, '#4a3050'), (0.8, '#2a3554')): e = E.new(p); e.color = (*lin(c), 1)
    fac = N.new('ShaderNodeMapRange'); L.new(ad.outputs[0], fac.inputs['Value']); fac.inputs['From Min'].default_value = 0.25; fac.inputs['From Max'].default_value = 0.5
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(fac.outputs['Result'], mx.inputs['Factor'])
    L.new(src, mx.inputs['A']); L.new(ramp.outputs['Color'], mx.inputs['B']); L.new(mx.outputs['Result'], bsdf.inputs['Base Color'])
    return m


def cut(obj, cutters):
    """Boolean the cutters out of obj (exact solver, before its bevel); the cutters never render."""
    for c in cutters:
        c.hide_render = True; c.display_type = 'WIRE'
        bo = obj.modifiers.new('cut', 'BOOLEAN'); bo.operation = 'DIFFERENCE'; bo.solver = 'EXACT'; bo.object = c
        while obj.modifiers.find(bo.name) > 0: bpy.context.view_layer.objects.active = obj; bpy.ops.object.modifier_move_up(modifier=bo.name)
    return obj


def cutter_arch(K, c, rz, w, h, depth, name='cutter'):
    """A doorway-shaped cutter (a box under a half round), its depth along the local x, centred on c (the foot of the opening
    at c[2])."""
    m = K.mat('cutter', '#ff00ff', 'metal')
    x, y, z = c; r = w / 2
    a = K.box((x, y, z + (h - r) / 2), (depth, w, h - r), m, rz=rz, bevel=0)
    F = Matrix.Translation((x, y, z + h - r)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'Y')
    bmo = bmesh.new(); bmesh.ops.create_cone(bmo, cap_ends=True, segments=24, radius1=r, radius2=r, depth=depth, matrix=F)
    o = K._obj(bmo, name, m, bevel=0)
    for q in (a, o): K.objs.remove(q)
    return [a, o]


def point_light(K, c, energy, col, radius=0.3, name='lamp_pt'):
    L = bpy.data.lights.new(name, 'POINT'); L.energy = energy; L.color = lin(col); L.shadow_soft_size = radius
    o = bpy.data.objects.new(name, L); bpy.context.scene.collection.objects.link(o); o.parent = K.parent; o.location = c
    return o


# ======================================================================================================================
# 3. Soviet Flame Tower (tools/blender/ftur.py, generated; layout in bldg24.detail_ftur's notes). Phase 2.5 pass, the design and
# silhouette kept: the flat glowing arches become recessed doorways cut into the board-marked concrete foot (steel frames,
# a heavy door half open on a dim, warm-lit interior, a caged bulkhead lamp); the room's windows become framed ports with
# a faint warm light behind armoured glass; real brickwork, timber and steel finishes; slimmer, better proportioned fuel tanks
# on saddles with straps, gauges and valves; heat colours on the nozzle, soot round the projector, the platform and the
# ports, weathering and mechanical detail (hoses, junction boxes, grating, bolts).
# ======================================================================================================================
def detail_ftur25(root, objs):
    mirror(root); K = Kit(root, 'soviets'); M = common_mats(K); g = generate('ftur')
    CX, CY = 12.0, 13.0
    parts = load(K, os.path.join(g, 'ftur.blend'), kinds={'room': 'wall', 'room_band': 'paint', 'pad': 'ground', 'foot': 'wall', 'foot_cap': 'wall',
                                                          'frame_infill': 'wall', 'crate': 'metal', 'crate_lid': 'metal', 'turntable': 'metal',
                                                          'frame_post': 'wood', 'frame_brace': 'wood', 'lattice_post': 'wood', 'platform': 'wood',
                                                          'rail': 'wood', 'rail_post': 'wood', 'floor_low': 'wood', 'floor_high': 'wood'})
    hide(parts, 'arch', 'arch_glow', 'window', 'drum', 'drum_band')
    # finishes: board-marked concrete, brick with soot under the platform, aged timber, a darker, worn team red
    restyle(parts, formwork(make_mat(lin('#857a6e'), 'ft_conc', 'wall', k_age=1.9, soot=(4.5, 7.5)), step=1.25, darken=0.3, depth=0.4), 'foot')
    restyle(parts, make_mat(lin('#6c665c'), 'ft_crate', 'metal', k_age=1.8), 'crate', 'crate_lid')
    restyle(parts, formwork(make_mat(lin('#958b7e'), 'ft_conc2', 'wall', k_age=1.7), step=0.5), 'foot_cap')
    restyle(parts, brick(make_mat(lin('#8a4634'), 'ft_brick', 'wall', k_age=1.8, soot=(10.5, 14.0)), 1.7, mortar='#5d5348'), 'frame_infill')
    restyle(parts, brick(make_mat(lin('#8e2a22'), 'ft_room', 'paint', is_team=True, k_age=1.6, soot=(17.0, 21.5)), 1.7, mortar='#4a2620'), 'room')
    restyle(parts, make_mat(lin('#7a2620'), 'ft_band', 'paint', is_team=True, k_age=1.8, soot=(18.6, 20.6)), 'room_band')
    restyle(parts, make_mat(lin('#3c2c20'), 'ft_timber', 'wood', k_age=1.6, soot=(19.0, 26.5)), 'frame_post', 'lattice_post', 'rail', 'rail_post', 'floor_low', 'floor_high')
    restyle(parts, make_mat(lin('#5a4630'), 'ft_brace', 'wood', k_age=1.6), 'frame_brace')
    restyle(parts, make_mat(lin('#4a3a2a'), 'ft_deck', 'wood', k_age=2.0, soot=(23.5, 25.5)), 'platform')
    restyle(parts, make_mat(lin('#5f574c'), 'ft_pad', 'ground', k_age=1.6), 'pad')
    red = K.mat('ft_red', '#7e2620', 'paint', is_team=True, k_age=1.8); rdeep = K.mat('ft_rdeep', '#45100c', 'paint', is_team=True)
    rdark = K.mat('ft_rdark', '#6a1e18', 'paint', is_team=True, k_age=1.6)
    soot = K.mat('ft_soot', '#1c1612', 'metal', k_age=2.0); gun = K.mat('ft_gun', '#34362f', 'metal', k_age=1.4); iron = K.mat('ft_iron', '#2a2b2d', 'metal', k_age=1.4)
    frame = K.mat('ft_frame', '#3e3f3b', 'metal', k_age=1.6); door = K.mat('ft_door', '#4a4c46', 'metal', k_age=1.8)
    warm = glow(K.mat('ft_warm', '#ffb060', 'lamp'), '#ffb060', 1.6); ember = glow(K.mat('ft_ember', '#2a1a10', 'ground'), '#ff9a50', 0.12)
    def hex_(r, k, turn=0.0): a = math.radians(turn + 60 * k); return (CX + r * math.cos(a), CY + r * math.sin(a))
    foot = named(parts, 'foot')[0]; room = named(parts, 'room')[0]
    # -- the doorways: one in every face of the foot, cut 1.7 deep. The battered face leans in, so each opening's frame stands
    # in a sloping reveal; inside, a heavy steel door stands half open on a dim, warm-lit interior (a bulkhead lamp in a cage)
    cuts = []
    for k in range(6):
        a = math.radians(30 + 60 * k); u = Vector((math.cos(a), math.sin(a), 0)); t = Vector((-u.y, u.x, 0))
        ap = 9.4 * math.cos(math.pi / 6)            # the face's distance at the ground (it leans in to 6.2 at z 7)
        cuts += cutter_arch(K, (CX + u.x * (ap - 0.4), CY + u.y * (ap - 0.4), 1.0), a, 2.8, 4.6, 3.6)
        back = Vector((CX, CY, 0)) + u * (ap - 2.15)   # the recess's back wall
        # the interior beyond the half-open door: a dark room with a warm glow on its floor
        K.box(tuple(back + u * 0.05 + Vector((0, 0, 3.2))), (0.08, 2.6, 4.2), K.mat('ft_dark_in', '#0d0b09', 'ground'), rz=a, bevel=0)
        K.box(tuple(back + u * 0.12 + t * 0.55 + Vector((0, 0, 1.3))), (0.04, 1.4, 0.5), ember, rz=a, bevel=0)
        # the door: steel, ribbed, hinged at one side and swung in
        hinge = back + u * 0.2 - t * 1.25; sw = 1.05
        dvec = (t * math.cos(sw) - u * math.sin(sw)).normalized()
        dc = hinge + dvec * 1.2 + Vector((0, 0, 3.0)); drz = math.atan2(dvec.y, dvec.x)
        K.box(tuple(dc), (2.4, 0.16, 3.9), door, rz=drz, bevel=0.03)
        for dz in (-1.2, 0.0, 1.2): K.box(tuple(dc + Vector((0, 0, dz)) + u * 0.12), (2.2, 0.08, 0.22), frame, rz=drz, bevel=0)
        # the frame round the opening, at the mouth of the reveal: jambs, a lintel plate under the arch, a sill
        mouth = Vector((CX, CY, 0)) + u * (ap - 0.62)
        for s_ in (-1, 1): K.box(tuple(mouth + t * s_ * 1.48 + Vector((0, 0, 2.85))), (0.55, 0.32, 3.7), frame, rz=a, bevel=0.03)
        K.box(tuple(mouth + Vector((0, 0, 4.75))), (0.55, 3.3, 0.34), frame, rz=a, bevel=0.03)
        K.box(tuple(mouth + u * 0.3 + Vector((0, 0, 1.06))), (1.3, 3.2, 0.14), iron, rz=a, bevel=0.02)
        for s_ in (-1, 1):
            for zz in (1.6, 4.2): K.cyl(tuple(mouth + t * s_ * 1.48 + u * 0.18 + Vector((0, 0, zz))), 0.1, 0.12, iron, 'X', seg=6, bevel=0, F=Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(-a, 4, 'Z'))
        # the bulkhead lamp over the door, inside the reveal, in a wire cage; its light on the reveal and the floor
        lp = back + u * 0.55 + Vector((0, 0, 4.85))
        K.box(tuple(lp - u * 0.25), (0.25, 0.7, 0.45), iron, rz=a, bevel=0.02)
        sphere(K, tuple(lp + Vector((0, 0, -0.12))), 0.24, warm, seg=16, rings=8)
        for s_ in (-1, 1): K.rod(lp + t * s_ * 0.3 - Vector((0, 0, 0.1)), lp + t * s_ * 0.3 + u * 0.32 - Vector((0, 0, 0.1)), 0.03, iron)
        point_light(K, tuple(lp + u * 0.3 - Vector((0, 0, 0.5))), 9.0, '#ffb070', 0.25)
        # scorching round the reveal (the tower is a flame weapon): a sooty fan above the arch
        K.decal(_soot_rgba(), 'ft_scorch', tuple(Vector((CX, CY, 0)) + u * (ap - 1.15) + Vector((0, 0, 6.2))), (u.x * 0.94, u.y * 0.94, 0.33), 3.4)
    cut(foot, cuts)
    # -- the ports in the room: armoured glass, framed in steel, a faint warm light behind; soot over each
    pcut = []
    for k in range(6):
        a = math.radians(30 + 60 * k); u = Vector((math.cos(a), math.sin(a), 0)); t = Vector((-u.y, u.x, 0))
        ap = 5.3 * math.cos(math.pi / 6)
        c = Vector((CX, CY, 16.5)) + u * ap
        pcut.append(K.box(tuple(c), (1.4, 1.5, 1.8), K.mat('cutter', '#ff00ff', 'metal'), rz=a, bevel=0)); K.objs.remove(pcut[-1])
        K.box(tuple(c - u * 0.5), (0.06, 1.5, 1.8), K.mat('ft_port', '#2a1e14', 'glass'), rz=a, bevel=0)
        K.box(tuple(c - u * 0.58), (0.04, 1.4, 1.7), glow(K.mat('ft_portlit', '#5a3a1a', 'ground'), '#ff9a40', 0.5), rz=a, bevel=0)
        for s_ in (-1, 1): K.box(tuple(c + t * s_ * 0.86 + u * 0.05), (0.35, 0.24, 2.2), frame, rz=a, bevel=0.02)
        for s_ in (-1, 1): K.box(tuple(c + Vector((0, 0, s_ * 1.0)) + u * 0.05), (0.35, 1.95, 0.24), frame, rz=a, bevel=0.02)
        K.box(tuple(c + u * 0.2 + Vector((0, 0, 1.25))), (0.6, 2.1, 0.12), iron, rz=a, ry=0.0, bevel=0.02)   # a rain hood
        K.decal(_soot_rgba(), 'ft_psoot', tuple(c + u * 0.2 + Vector((0, 0, 1.9))), (u.x, u.y, 0.15), 2.0)
    cut(room, pcut)
    # iron straps and bolts on the timber posts, a steel railing inside the timber one, platform grating
    for k in range(6):
        for z in (9.0, 12.0):
            t_ = (z - 7.6) / 5.6; x0, y0 = hex_(6.7 + (5.7 - 6.7) * t_ + 0.2, k); K.box((x0, y0, z), (1.4, 1.4, 0.3), iron, rz=math.radians(60 * k), bevel=0.02)
            K.cyl((x0, y0, z), 0.16, 1.6, gun, 'Z', seg=6, bevel=0, F=Matrix.Translation((x0, y0, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((-x0, -y0, -z)))
    railing(K, [hex_(6.2, k) for k in range(6)], 25.0, iron, h=1.0, step=3.0, closed=True)
    for k in range(6):   # steel edge angle round the platform, bolted
        p0, p1 = hex_(6.65, k), hex_(6.65, k + 1)
        K.rod((p0[0], p0[1], 24.05), (p1[0], p1[1], 24.05), 0.14, iron)
    # -- the fuel store: a slimmer horizontal tank on concrete saddles with steel straps, a manway, a level gauge, a vent and a
    # filling point; its feed pipe up the tower with clamps, a valve and a pressure gauge
    tx, ty, tz, tr, tl = 21.4, 5.2, 3.0, 1.45, 7.4
    K.cyl((tx, ty, tz), tr, tl, red, 'Y', seg=40)
    for s_ in (-1, 1): sphere(K, (tx, ty + s_ * tl / 2, tz), tr, red, seg=40, rings=20, scale=(1, 0.32, 1))
    for y in (ty - 2.4, ty + 2.4):
        K.box((tx, y, 1.55), (3.2, 0.8, 1.1), M.conc)
        K.cyl((0, 0, 0), 0.6, 0.8, M.conc, 'Y', seg=24, F=Matrix.Translation((tx, y, 2.1)))
        torus(K, (0, 0, 0), tr + 0.05, 0.08, iron, seg=40, rseg=6, F=Matrix.Translation((tx, y, tz)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    for (z_, r_) in ((tz + tr + 0.15, 0.55),): K.cyl((tx, ty + 1.2, z_), r_, 0.35, gun, 'Z', seg=20)   # manway
    bolt_row(K, (tx - 0.5, ty + 1.2, tz + tr + 0.36), (tx + 0.5, ty + 1.2, tz + tr + 0.36), 4, iron, r=0.07, axis='Z', l=0.06)
    K.rod((tx, ty - 1.6, tz + tr - 0.1), (tx, ty - 1.6, tz + tr + 1.4), 0.12, gun); K.cyl((tx, ty - 1.6, tz + tr + 1.5), 0.25, 0.3, iron, 'Z', seg=10, r2=0.1)   # vent
    K.cyl((tx + tr * 0.95, ty + 2.2, tz + 0.2), 0.25, 0.12, K.mat('ft_dial', '#d9d4c2', 'paint'), 'X', seg=14, bevel=0)                   # level gauge
    K.rod((tx + tr * 0.8, ty - 0.8, tz - 0.9), (tx + tr * 0.8, ty - 0.8, tz + 0.9), 0.07, K.mat('ft_glass', '#6a5a3a', 'glass'))
    K.cyl((tx, ty - tl / 2 - 0.6, tz - 0.6), 0.3, 0.6, gun, 'Y', seg=12); handwheel(K, (tx, ty - tl / 2 - 0.95, tz - 0.6), 0.45, M.yel, 'Y')   # drain
    mdecal(K, hazard_rgba(), 'ft_haz', (tx + tr + 0.02, ty - 0.6, tz + 0.1), (1, 0, 0), 1.0)
    pp = [(tx, ty + tl / 2 + 0.3, tz - 0.4), (tx, 11.4, tz - 0.4), (tx, 11.4, 9.2), (19.4, 12.6, 9.2), (19.4, 12.6, 23.4), (16.4, 12.8, 23.4)]
    pipe_run(K, pp, 0.32, gun, flange=iron)
    for z in (11.0, 14.0, 17.0, 20.0, 22.4): K.box((19.0, 12.6, z), (1.2, 0.9, 0.35), iron, bevel=0.02)
    K.cyl((tx, 11.4, 6.2), 0.5, 1.0, iron, 'Z', seg=12); handwheel(K, (tx + 0.7, 11.4, 6.2), 0.55, rdark, 'X')
    K.cyl((tx + 0.45, 11.4, 7.6), 0.32, 0.12, K.mat('ft_dial', '#d9d4c2', 'paint'), 'X', seg=14, bevel=0)
    K.box((22.4, 1.4, 1.2), (2.6, 1.8, 0.4), K.mat('ft_tray', '#3a3d42', 'metal', k_age=1.8))
    # a junction box and conduit on the foot's east face, cable to the platform
    jb = (CX + 6.9, CY - 3.0, 5.2)
    K.box(jb, (0.6, 1.4, 1.8), M.green, rz=math.radians(-30), bevel=0.04)
    K.rod((jb[0], jb[1], jb[2] + 0.9), (CX + 5.2, CY - 3.0, 13.8), 0.09, M.dark); K.rod((CX + 5.2, CY - 3.0, 13.8), (CX + 5.6, CY - 3.2, 24.0), 0.09, M.dark)
    # the ladder up the front face, beside the doorway, to the platform, with stand-off brackets and a grab hoop at the top
    ladder(K, (9.2, 22.5, 1.0), (9.2, 19.25, 26.2), iron, w=1.1, normal=(0, 1, 0))
    for z in (6.0, 13.0, 20.0): K.box((9.2, 20.9 - (z - 6) * 0.08, z), (1.4, 0.2, 0.2), iron, bevel=0)
    # the drums: steel, worn team red, rolling hoops and bungs; a smaller one; a hand pump
    for (x, y) in ((2.8, 20.6), (5.4, 22.0)):
        drum(K, (x, y, 1.0), red, iron, r=1.25, h=3.3)
    for k in range(4): K.box((20.6, 19.9 + k * 0.72, 3.82), (3.6, 0.12, 0.1), iron, bevel=0)   # the crate's lid battens
    drum(K, (3.2, 23.3 - 0.2, 1.0), rdeep, iron, r=0.75, h=2.4)
    K.rod((5.4, 22.0, 4.3), (5.4, 22.0, 6.0), 0.1, iron); K.rod((5.4, 22.0, 6.0), (6.3, 22.0, 6.4), 0.07, iron)
    K.cyl((5.4, 22.0, 5.2), 0.22, 0.8, gun, 'Z', seg=10)
    # oil stains and scorch on the pad by the tank and doors
    for (x, y, s_) in ((20.0, 9.2, 2.6), (16.5, 21.0, 2.0), (4.5, 17.0, 2.2)):
        K.decal(_stain_rgba(seed=int(x)), 'ft_stain', (x, y, 1.02), (0, 0, 1), s_)
    # -- the flame projector (HEADS.ftur, rebuilt, its nozzle turned toward the viewer's left)
    H = sub(K, (CX, CY, 25.0), turn=2.05)
    H.cyl((0, 0, 0.5), 3.0, 1.0, iron, 'Z', seg=40)
    for k in range(16): a = k * math.pi / 8; H.cyl((2.65 * math.cos(a), 2.65 * math.sin(a), 1.05), 0.14, 0.14, gun, 'Z', seg=6, bevel=0)
    torus(H, (0, 0, 0.05), 3.05, 0.12, gun, seg=48, rseg=6)
    pump = K.mat('ft_pump', '#3a3d42', 'metal', k_age=1.6)
    H.box((0.0, 0.0, 2.0), (3.6, 3.6, 2.0), pump, bevel=0.15)
    for dy in (-1.2, -0.6, 0.0, 0.6, 1.2): H.box((-1.85, dy, 2.0), (0.12, 0.25, 1.6), gun, bevel=0)   # cooling fins
    H.cyl((0.0, 0.0, 3.4), 1.0, 0.8, gun, 'Z', seg=20); H.cyl((0.0, 0.0, 3.9), 0.6, 0.3, iron, 'Z', seg=16)
    # the fuel bottles: slimmer and longer, in a strapped cradle, each with a regulator, a gauge and a braided hose
    for y in (-1.75, 1.75):
        bl, br = 5.0, 1.05
        H.cyl((-3.9, y, 2.45), br, bl, red, 'X', seg=36)
        for s_ in (-1, 1): sphere(H, (-3.9 + s_ * bl / 2, y, 2.45), br, red, seg=36, rings=18, scale=(0.36, 1, 1))
        for x in (-5.4, -2.4):
            torus(H, (0, 0, 0), br + 0.04, 0.07, iron, seg=36, rseg=6, F=Matrix.Translation((x, y, 2.45)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
            H.box((x, y, 1.3), (0.35, 1.6, 0.35), iron, bevel=0.02)
        H.cyl((-6.75, y, 2.45), 0.22, 0.6, M.galv, 'X', seg=12); H.cyl((-7.15, y, 2.45), 0.34, 0.3, M.brass, 'X', seg=12)
        handwheel(H, (-7.4, y, 2.45), 0.38, iron, 'X')
        H.cyl((-1.9, y + (0.75 if y > 0 else -0.75), 3.55), 0.26, 0.1, K.mat('ft_dial', '#d9d4c2', 'paint'), 'Z', seg=14, bevel=0)
        cable(H, [(-6.9, y, 2.9), (-4.0, y * 0.5, 4.0), (-0.6, y * 0.3, 3.4)], 0.13, M.rub, sag=0.4, n=10)
        mdecal(H, _stencil_rgba(), 'ft_sten', (-3.9, y + (br + 0.01) * (1 if y > 0 else -1), 2.45), (0, 1 if y > 0 else -1, 0), 1.0, aspect=2.2)
    H.box((-3.9, 0.0, 1.35), (5.2, 1.2, 0.3), iron, bevel=0.03)
    # the splash shield: chamfered armour plate, bolted, a sight slit, scorched on its face
    shield = K.mat('ft_shield', '#6a1e18', 'paint', is_team=True, k_age=1.8)
    H.box((2.0, 0.0, 3.0), (1.4, 7.6, 3.8), shield, bevel=0.22)
    for s_ in (-1, 1): H.box((2.0, s_ * 4.05, 3.0), (1.0, 0.6, 3.0), shield, rz=s_ * 0.5, bevel=0.15)
    H.box((2.72, 0.0, 4.3), (0.08, 2.6, 0.38), M.blk, bevel=0)
    for y in (-3.2, -1.1, 1.1, 3.2):
        for z in (1.4, 4.6): H.cyl((2.74, y, z), 0.13, 0.12, iron, 'X', seg=6, bevel=0)
    H.decal(_soot_rgba(seed=3), 'ft_shsoot', (2.76, 0.0, 3.0), (1, 0, 0), 5.0)
    # the nozzle: a heat-blued barrel, finned cooling collar, the flared scorched mouth, igniter and pilot light, fuel line
    noz = heat_tint(make_mat(lin('#44453f'), 'ft_noz', 'metal', k_age=1.4), 'X', -2.8, 2.2)
    o = H.cyl((5.2, 0.0, 3.0), 0.9, 6.0, noz, 'X', seg=32)
    for x in (3.6, 3.9, 4.2, 4.5): H.cyl((x, 0.0, 3.0), 1.2, 0.14, gun, 'X', seg=32, bevel=0)
    H.cyl((6.6, 0.0, 3.0), 1.08, 0.4, iron, 'X', seg=32, bevel=0)
    H.cyl((8.9, 0.0, 3.0), 0.98, 2.0, soot, 'X', seg=32, r2=1.55)
    H.cyl((9.92, 0.0, 3.0), 1.42, 0.12, K.mat('ft_bore', '#0a0806', 'metal'), 'X', seg=32, bevel=0)
    H.cyl((9.97, 0.0, 3.0), 0.55, 0.05, glow(K.mat('ft_bore_glow', '#2a1206', 'ground'), '#ff6a20', 0.6), 'X', seg=20, bevel=0)
    H.rod((3.0, 0.0, 1.75), (9.0, 0.0, 1.75), 0.24, K.mat('ft_line', '#4e3e2a', 'metal', k_age=1.6))
    for x in (4.4, 6.6, 8.4): H.box((x, 0.0, 2.05), (0.25, 0.5, 0.65), iron, bevel=0)
    H.box((9.5, 0.0, 1.75), (0.7, 0.55, 0.55), iron, bevel=0.04); H.cyl((9.95, 0.0, 1.75), 0.16, 0.3, glow(K.mat('ft_pilot', '#ff8a2a', 'lamp'), '#ff8a2a', 3.0), 'X', seg=10, bevel=0)
    H.rod((5.0, 0.6, 3.9), (9.2, 0.6, 3.9), 0.08, M.dark)   # the igniter lead
    return K.objs


def _soot_rgba(n=256, seed=1):
    from PIL import Image, ImageDraw, ImageFilter
    rnd = random.Random(seed); im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for _ in range(40):
        x = n / 2 + rnd.gauss(0, n * 0.14); y = n * 0.62 + rnd.gauss(0, n * 0.1); r = rnd.uniform(n * 0.05, n * 0.16)
        d.ellipse((x - r, y - r * 1.4, x + r, y + r), fill=(18, 14, 12, rnd.randint(30, 70)))
    return im.filter(ImageFilter.GaussianBlur(n * 0.05))


def _stain_rgba(n=256, seed=1):
    from PIL import Image, ImageDraw, ImageFilter
    rnd = random.Random(seed); im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for _ in range(14):
        x = n / 2 + rnd.gauss(0, n * 0.12); y = n / 2 + rnd.gauss(0, n * 0.12); r = rnd.uniform(n * 0.04, n * 0.16)
        d.ellipse((x - r, y - r * 0.8, x + r, y + r * 0.8), fill=(22, 18, 14, rnd.randint(40, 110)))
    return im.filter(ImageFilter.GaussianBlur(n * 0.03))


def _stencil_rgba(n=128):
    """A plain stencilled band (no text): a pale stripe with two short bars, as a contents marking."""
    from PIL import Image, ImageDraw
    w = round(n * 2.2); im = Image.new('RGBA', (w, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle((0, n * 0.4, w, n * 0.6), fill=(214, 206, 186, 170))
    return im


# ======================================================================================================================
# 4. The Allied Priority 1 structures: new portrait models on the game's designs (no Blender source). Western military
# engineering: precast concrete in panels, battered footings, ribbed steel roofs, steel frames painted, blue identification
# (bands, trims, door plates, the white star), clean mechanical detail.
# ======================================================================================================================
def panels(m, w=10.0, h=6.0, joint=0.14, depth=0.5, tone=0.9):
    """Precast panel joints over a make_mat material (a Brick texture of large panels on the view's u and z): dark, sunk
    joints, a slight tone change panel to panel."""
    N = m.node_tree.nodes; L = m.node_tree.links; b, src = _sock(m, 'Base Color')
    geo = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], sep.inputs[0])
    u = N.new('ShaderNodeMath'); u.operation = 'ADD'; L.new(sep.outputs['X'], u.inputs[0]); L.new(sep.outputs['Y'], u.inputs[1])
    cmb = N.new('ShaderNodeCombineXYZ'); L.new(u.outputs[0], cmb.inputs['X']); L.new(sep.outputs['Z'], cmb.inputs['Y'])
    bt = N.new('ShaderNodeTexBrick'); bt.offset = 0.0; bt.inputs['Scale'].default_value = 1.0 / w
    bt.inputs['Mortar Size'].default_value = joint / w; bt.inputs['Brick Width'].default_value = 1.0; bt.inputs['Row Height'].default_value = h / w
    bt.inputs['Color1'].default_value = (1, 1, 1, 1); bt.inputs['Color2'].default_value = (tone, tone, tone * 0.98, 1)
    bt.inputs['Mortar'].default_value = (0.42, 0.41, 0.4, 1); L.new(cmb.outputs[0], bt.inputs['Vector'])
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0
    L.new(src, mx.inputs['A']); L.new(bt.outputs['Color'], mx.inputs['B']); L.new(mx.outputs['Result'], b.inputs['Base Color'])
    bump = b.inputs['Normal'].links[0].from_node
    hb = N.new('ShaderNodeMath'); hb.operation = 'MULTIPLY'; L.new(bt.outputs['Fac'], hb.inputs[0]); hb.inputs[1].default_value = -depth
    old = bump.inputs['Height'].links[0].from_socket if bump.inputs['Height'].links else None
    if old is not None:
        ad = N.new('ShaderNodeMath'); ad.operation = 'ADD'; L.new(old, ad.inputs[0]); L.new(hb.outputs[0], ad.inputs[1]); L.new(ad.outputs[0], bump.inputs['Height'])
    else: L.new(hb.outputs[0], bump.inputs['Height'])
    bump.inputs['Strength'].default_value = max(bump.inputs['Strength'].default_value, 0.3); bump.inputs['Distance'].default_value = 0.1
    return m


def bx(K, x0, y0, z0, x1, y1, z1, m, bevel=0.08, name='kit'):
    return K.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), m, bevel=bevel, name=name)


def frustum(K, lo, hi, z0, z1, m, name='frustum', bevel=0.06):
    """A sloped block: the rectangle lo (x0, y0, x1, y1) at z0 to hi at z1 (a battered footing, a hip, a hood)."""
    bm = bmesh.new()
    def rect(r, z): return [bm.verts.new(p) for p in ((r[0], r[1], z), (r[2], r[1], z), (r[2], r[3], z), (r[0], r[3], z))]
    a, b = rect(lo, z0), rect(hi, z1)
    bm.faces.new(list(reversed(a))); bm.faces.new(b)
    for i in range(4): bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K._obj(bm, name, m, bevel)


def window(K, c, normal, w, h, glass, frame, sill=None, mull=1, lit=None):
    """A steel-framed window on a wall (c: the centre of the glass on the wall's face): a recessed pane, a frame, mullions,
    a sill. lit: a material for a dim interior glow behind the glass."""
    n = Vector(normal); t = Vector((-n.y, n.x, 0)); c = Vector(c); rz = math.atan2(n.y, n.x)
    K.box(tuple(c - n * 0.12), (0.06, w, h), glass, rz=rz, bevel=0)
    if lit is not None: K.box(tuple(c - n * 0.3), (0.04, w * 0.9, h * 0.9), lit, rz=rz, bevel=0)
    for s in (-1, 1):
        K.box(tuple(c + t * s * (w / 2 + 0.1)), (0.3, 0.22, h + 0.4), frame, rz=rz, bevel=0.02)
        K.box(tuple(c + Vector((0, 0, s * (h / 2 + 0.1)))), (0.3, w + 0.4, 0.22), frame, rz=rz, bevel=0.02)
    for k in range(1, mull + 1):
        K.box(tuple(c + t * (-w / 2 + w * k / (mull + 1)) - n * 0.05), (0.14, 0.12, h), frame, rz=rz, bevel=0)
    K.box(tuple(c - n * 0.05), (0.14, w, 0.1), frame, rz=rz, bevel=0)
    if sill is not None: K.box(tuple(c + n * 0.25 - Vector((0, 0, h / 2 + 0.3))), (0.7, w + 0.8, 0.25), sill, rz=rz, bevel=0.03)


def ribbed_roof(K, x0, y0, x1, y1, z0, z1, m, axis='X', name='roof'):
    """A flat or sloped steel roof plate (corrugated by its material), z0 at y0 rising to z1 at y1."""
    L = math.hypot(y1 - y0, z1 - z0); a = math.atan2(z1 - z0, y1 - y0)
    return K.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2 + 0.15), (x1 - x0, L, 0.3), m, rx=a, bevel=0.04, name=name)


def allied_mats(K):
    M = common_mats(K)
    M.blue = K.mat('al_blue', '#5b7fb0', 'paint', is_team=True); M.bdark = K.mat('al_bdark', '#36547c', 'paint', is_team=True)
    M.blight = K.mat('al_blight', '#97b4da', 'paint', is_team=True)
    M.wall = panels(make_mat(lin('#9a9486'), 'al_wall', 'wall', k_age=1.2), 10.0, 5.6)
    M.wall2 = panels(make_mat(lin('#8c8679'), 'al_wall2', 'wall', k_age=1.3), 12.0, 4.0)
    M.footing = formwork(make_mat(lin('#7d776b'), 'al_foot', 'wall', k_age=1.8), step=1.0, darken=0.25, depth=0.35)
    M.cap = make_mat(lin('#787266'), 'al_cap', 'wall', k_age=1.3)
    M.pad = make_mat(lin('#6c695f'), 'al_pad', 'ground', k_age=1.4); M.padd = make_mat(lin('#403f3a'), 'al_padd', 'ground')
    M.roof = make_mat(lin('#7a8082'), 'al_roof', 'metal', corrugate='X'); M.roofy = make_mat(lin('#5c6264'), 'al_roofy', 'paint', corrugate='Y', k_age=1.3)
    M.gl = K.mat('al_glass', '#2a3f4c', 'glass'); M.frame = K.mat('al_frame', '#3f4446', 'metal')
    M.lit = glow(K.mat('al_lit', '#3a3226', 'ground'), '#ffc88a', 0.45)
    M.olive2 = K.mat('al_olive', '#4c5235', 'paint'); M.steel2 = K.mat('al_steel', '#5f6566', 'metal'); M.steeld = K.mat('al_steeld', '#454a4b', 'metal')
    M.haz = K.mat('al_haz', '#b8902a', 'paint')
    M.white = K.mat('al_white', '#dcdad2', 'paint')
    return M


def plinth(K, M, x0, y0, x1, y1, h=2.0):
    bx(K, x0 - 0.3, y0 - 0.3, 0.0, x1 + 0.3, y1 + 0.3, h * 0.5, M.padd, bevel=0.15)
    bx(K, x0 + 0.6, y0 + 0.6, h * 0.5, x1 - 0.6, y1 - 0.6, h, M.pad, bevel=0.12)
    for x in range(int(x0) + 12, int(x1), 12): bx(K, x - 0.09, y0 + 0.6, h - 0.02, x + 0.09, y1 - 0.6, h + 0.02, M.padd, bevel=0)
    for y in range(int(y0) + 12, int(y1), 12): bx(K, x0 + 0.6, y - 0.09, h - 0.02, x1 - 0.6, y + 0.09, h + 0.02, M.padd, bevel=0)


def concrete_block(K, M, x0, y0, x1, y1, zf, zw, zt, batter=2.0, wall=None):
    """A battered footing from zf (out by `batter`) to zw, then the precast walls to zt."""
    frustum(K, (x0 - batter, y0 - batter, x1 + batter, y1 + batter), (x0, y0, x1, y1), zf, zw, M.footing, name='footing')
    return bx(K, x0, y0, zw - 0.05, x1, y1, zt, wall or M.wall, bevel=0.1, name='wall')


def band(K, m, x0, y0, x1, y1, z0, z1, d=0.12):
    """A painted band round a block (a thin skin, proud by d)."""
    for (c, s) in ((((x0 + x1) / 2, y1 + d / 2, 0), (x1 - x0 + 2 * d, d, 0)), (((x0 + x1) / 2, y0 - d / 2, 0), (x1 - x0 + 2 * d, d, 0)),
                   ((x1 + d / 2, (y0 + y1) / 2, 0), (d, y1 - y0, 0)), ((x0 - d / 2, (y0 + y1) / 2, 0), (d, y1 - y0, 0))):
        K.box((c[0], c[1], (z0 + z1) / 2), (s[0], s[1], z1 - z0), m, bevel=0)


def star(K, c, normal, size, name='al_star'):
    from markings24 import star_white
    return mdecal(K, star_white(), name, c, normal, size)


def fan(K, M, c, r):
    """A roof extract fan: a ribbed drum, a dark throat under a wire guard, the blades."""
    x, y, z = c
    K.cyl((x, y, z + 1.4), r, 2.8, M.steel2, 'Z', seg=40)
    for dz in (0.5, 1.5, 2.5): K.cyl((x, y, z + dz), r + 0.08, 0.16, M.steeld, 'Z', seg=40, bevel=0)
    K.cyl((x, y, z + 2.86), r - 0.35, 0.05, M.blk, 'Z', seg=40, bevel=0)
    for k in range(5):
        a = k * 2 * math.pi / 5; K.box((x + math.cos(a) * r * 0.42, y + math.sin(a) * r * 0.42, z + 2.6), (r * 0.7, 0.5, 0.08), M.dark, rz=a, ry=0.3, bevel=0)
    K.cyl((x, y, z + 2.62), 0.35, 0.3, M.dark, 'Z', seg=12)
    for k in range(6): K.rod((x - r + 0.3, y - r + 0.3 + k * (2 * r - 0.6) / 5, z + 2.95), (x + r - 0.3, y - r + 0.3 + k * (2 * r - 0.6) / 5, z + 2.95), 0.04, M.dark)
    torus(K, (x, y, z + 2.92), r - 0.15, 0.1, M.steeld, seg=40, rseg=6)


def flood(K, M, c, normal, s=1.0):
    lampbox(K, c, normal, M.dark, M.lamp, s)


def stack(K, M, x, y, h, r, z0=2.0, star_at=None):
    """An Allied concrete stack (power_allies): a battered foot, the shaft tapering 12 per cent, a blue band 8 under the top,
    a steel cap and a dark mouth, a caged ladder on the +x side, an aviation lamp, soot at the top."""
    conc = formwork(make_mat(lin('#9a9488'), 'al_stack%d' % int(x), 'wall', k_age=1.6, soot=(h - 10.0, h + 0.5)), step=1.0, darken=0.22)
    frustum(K, (x - r - 2.5, y - r - 2.5, x + r + 2.5, y + r + 2.5), (x - r - 1.0, y - r - 1.0, x + r + 1.0, y + r + 1.0), z0, z0 + 3.0, M.footing)
    K.cyl((x, y, (z0 + 3 + h) / 2), r, h - z0 - 3, conc, 'Z', seg=48, r2=r * 0.88)
    rt = lambda z: r * (1 - 0.12 * (z - z0 - 3) / (h - z0 - 3))
    K.cyl((x, y, h - 7.0), rt(h - 7) + 0.18, 2.0, M.blue, 'Z', seg=48, r2=rt(h - 5) + 0.18)
    for z in (h - 8.1, h - 5.9): K.cyl((x, y, z), rt(z) + 0.24, 0.22, M.bdark, 'Z', seg=48, bevel=0)
    torus(K, (x, y, h - 0.1), rt(h) * 0.95, 0.55, M.steeld, seg=48, rseg=10)
    K.cyl((x, y, h + 0.03), rt(h) * 0.9, 0.05, K.mat('al_throat', '#0c0b0a', 'ground'), 'Z', seg=40, bevel=0)
    for z in range(int(z0) + 8, int(h) - 9, 7): K.cyl((x, y, z), rt(z) + 0.1, 0.25, M.steeld, 'Z', seg=48, bevel=0)
    a = 0.5; u = Vector((math.cos(a), math.sin(a), 0))
    p0 = Vector((x, y, z0 + 3.2)) + u * (r + 0.35); p1 = Vector((x, y, h - 1.0)) + u * (rt(h - 1) + 0.35)
    ladder(K, tuple(p0), tuple(p1), M.dark, w=0.9, normal=tuple(u), cage=True)
    K.box(tuple(Vector((x, y, h + 0.5)) + u * (rt(h) + 0.2)), (0.45, 0.45, 0.45), M.avn, bevel=0)
    if star_at: star(K, (x + (rt(h - 6) + 0.3) * math.cos(star_at), y + (rt(h - 6) + 0.3) * math.sin(star_at), h - 6.0), (math.cos(star_at), math.sin(star_at), 0), 1.6)


# ---- Allied Power Plant (TS_MODELS.power_allies): the pad 48 x 48. The hall x 3..30, y 18..44: a battered footing z 2..6, walls
# to 17, the blue band 13..16, windows along the front (y 44) at z 8..11, the door x 13..18 between hazard posts; the roof slab
# at 17 and a low ribbed roof stepping in four times to 22, two roof fans at (10, 31) and (22, 31). The tall stack at (38, 12)
# to 43 (r 4.4), the small one at (9, 10) to 31 (r 3.2), a flue from the hall to the small stack, a duct between the stacks at
# z 8; the transformer yard x 31..47, y 24..46: two finned transformers (33..43, 26..33 and 36..43) with bushings, a fence.
def detail_allies_power(root, objs):
    mirror(root); K = Kit(root, 'allies'); M = allied_mats(K)
    plinth(K, M, 0, 0, 48, 48, 2.0)
    concrete_block(K, M, 3, 18, 30, 44, 2.0, 6.0, 17.0)
    band(K, M.blue, 3, 18, 30, 44, 13.6, 16.0); band(K, M.bdark, 3, 18, 30, 44, 13.2, 13.6, d=0.16)
    bx(K, 2.0, 17.0, 17.0, 31.0, 45.0, 18.0, M.cap, bevel=0.12)
    for i in range(4): bx(K, 3 + i * 1.6, 18 + i * 0.4, 18.0 + i, 30 - i * 1.6, 44 - i * 0.4, 19.0 + i, M.roofy, bevel=0.06)
    for i in range(4): bx(K, 3 + i * 1.6 - 0.1, 18 + i * 0.4 - 0.1, 18.85 + i, 30 - i * 1.6 + 0.1, 44 - i * 0.4 + 0.1, 19.05 + i, M.steeld, bevel=0)
    fan(K, M, (10, 31, 22), 3.0); fan(K, M, (22, 31, 22), 3.0)
    railing(K, [(2.3, 17.3), (30.7, 17.3), (30.7, 44.7), (2.3, 44.7)], 18.0, M.yel, h=1.1, step=3.0, closed=True)
    # the front: windows, the door between hazard posts under a canopy, the star on the band, a lamp
    for x in (6.5, 10.5, 22.0, 26.0):
        window(K, (x, 44.0, 9.6), (0, 1, 0), 2.8, 2.8, M.gl, M.frame, sill=M.cap, mull=1, lit=M.lit)
    bx(K, 13.0, 43.7, 2.0, 18.0, 44.0, 10.0, M.steeld, bevel=0.03)
    for z in range(3, 10): bx(K, 13.1, 43.95, z, 17.9, 44.08, z + 0.12, M.dark, bevel=0)
    for x in (12.4, 18.6):
        for k in range(8): bx(K, x - 0.6, 43.95, 2.0 + k, x + 0.6, 44.6, 3.0 + k, M.haz if k % 2 == 0 else M.blk, bevel=0.02)
    bx(K, 11.6, 43.8, 10.0, 19.4, 46.6, 10.5, M.steeld, bevel=0.05)
    for x in (12.0, 19.0): K.rod((x, 46.4, 10.0), (x, 44.0, 12.2), 0.1, M.dark)
    bx(K, 13.8, 44.0, 10.6, 17.2, 44.25, 12.6, M.blue, bevel=0.03)
    star(K, (8.5, 44.14, 14.8), (0, 1, 0), 2.2)
    flood(K, M, (4.6, 44.2, 13.0), (0, 1, 0)); flood(K, M, (29.0, 44.2, 13.0), (0, 1, 0), 0.8)
    for x in (2.6, 30.4): K.rod((x, 44.6, 17.0), (x, 44.6, 2.4), 0.25, M.galv)
    # the east face of the hall (toward the yard): windows, a louvred vent, the cable entry
    for y in (34.0, 40.0): window(K, (30.0, y, 9.6), (1, 0, 0), 2.6, 2.6, M.gl, M.frame, sill=M.cap, lit=M.lit)
    bx(K, 29.9, 23.0, 8.0, 30.35, 28.0, 11.0, M.steeld, bevel=0.03)
    for z in (8.5, 9.3, 10.1): bx(K, 30.25, 23.2, z, 30.5, 27.8, z + 0.25, M.dark, bevel=0)
    bx(K, 30.0, 29.0, 15.0, 31.2, 39.0, 16.4, M.steeld, bevel=0.04)
    # the stacks, the flue and the duct between them
    stack(K, M, 38.0, 12.0, 43.0, 4.4, star_at=math.radians(90 - 25))
    stack(K, M, 9.0, 10.0, 31.0, 3.2)
    pipe_run(K, [(16.0, 18.0, 12.0), (16.0, 10.0, 12.0), (12.2, 10.0, 12.0)], 1.3, M.steel2, flange=M.steeld)
    for y in (13.0, 15.5): bx(K, 15.0, y - 0.3, 2.0, 17.0, y + 0.3, 10.8, M.steeld, bevel=0.03)
    pipe_run(K, [(13.0, 12.0, 8.0), (33.6, 12.0, 8.0)], 1.4, M.steel2, flange=M.steeld)
    for x in (18.0, 23.0, 28.0):
        bx(K, x - 0.3, 11.0, 2.0, x + 0.3, 13.0, 6.6, M.steeld, bevel=0.03); bx(K, x - 0.6, 10.6, 6.4, x + 0.6, 13.4, 6.7, M.steeld, bevel=0.02)
    # the transformer yard: gravel, two transformers with radiator fins, porcelain bushings, conservators, cable boxes
    bx(K, 31.5, 24.5, 1.98, 46.5, 45.5, 2.08, K.mat('al_gravel', '#615d55', 'ground'), bevel=0)
    tcol = K.mat('al_tx', '#4c5235', 'paint', k_age=1.4); por = K.mat('al_por', '#6b4a32', 'paint'); pw = K.mat('al_porw', '#cfcabd', 'paint')
    for y0 in (26.0, 36.0):
        bx(K, 33.0, y0, 2.0, 43.0, y0 + 7.0, 9.0, tcol, bevel=0.15)
        bx(K, 32.6, y0 - 0.4, 8.6, 43.4, y0 + 7.4, 9.2, M.steeld, bevel=0.05)
        for k in range(9): bx(K, 33.6 + k * 1.1, y0 + 7.0, 3.0, 34.0 + k * 1.1, y0 + 8.6, 8.2, tcol, bevel=0.02)   # radiator fins (+y)
        for k in range(5): bx(K, 43.0, y0 + 0.9 + k * 1.3, 3.0, 44.4, y0 + 1.25 + k * 1.3, 8.2, tcol, bevel=0.02)  # and on +x
        for dx in (2.0, 5.0, 8.0):
            for j in range(6): K.cyl((33.0 + dx, y0 + 3.5, 9.6 + j * 0.62), 0.62 if j % 2 == 0 else 0.42, 0.32, por, 'Z', seg=16, bevel=0)
            K.rod((33.0 + dx, y0 + 3.5, 9.2), (33.0 + dx, y0 + 3.5, 13.4), 0.18, pw); K.cyl((33.0 + dx, y0 + 3.5, 13.5), 0.3, 0.3, M.galv, 'Z', seg=10)
        K.cyl((38.0, y0 + 0.6, 10.6), 1.0, 6.0, tcol, 'X', seg=24); bx(K, 37.0, y0 + 0.2, 9.0, 37.6, y0 + 1.0, 10.2, M.steeld)
        bx(K, 44.0, y0 + 5.5, 3.0, 45.0, y0 + 7.2, 6.0, M.steeld, bevel=0.03)
        cable(K, [(36.0, y0 + 3.5, 13.6), (31.0, y0 + 3.5, 16.2)], 0.12, M.blk, sag=0.5)
        cable(K, [(41.0, y0 + 3.5, 13.6), (31.0, y0 + 4.5, 15.4)], 0.12, M.blk, sag=0.8)
    mdecal(K, hazard_rgba(), 'al_haz1', (44.38, 27.6, 7.0), (1, 0, 0), 1.3)
    # the fence: steel posts, rails and chain-link (a woven mesh, alpha) round the yard, a gate
    fence_m = chainlink_mat('al_fence')
    for (a, b) in (((31.0, 46.6), (46.6, 46.6)), ((46.6, 46.6), (46.6, 24.0)), ((46.6, 24.0), (31.0, 24.0))):
        A, Bv = Vector((*a, 2.0)), Vector((*b, 2.0)); d = Bv - A; n = max(1, round(d.length / 3.0))
        for k in range(n + 1): p = A + d * (k / n); K.rod(p, p + Vector((0, 0, 5.2)), 0.1, M.galv)
        K.rod(A + Vector((0, 0, 5.1)), Bv + Vector((0, 0, 5.1)), 0.07, M.galv); K.rod(A + Vector((0, 0, 2.6)), Bv + Vector((0, 0, 2.6)), 0.05, M.galv)
        mid = (A + Bv) / 2 + Vector((0, 0, 2.6)); nrm = Vector((-d.y, d.x, 0)).normalized()
        o = K.decal(_chainlink_rgba(), 'al_fence', tuple(mid), tuple(nrm), 5.0, aspect=d.length / 5.0)
        o.data.materials[0] = fence_m(d.length / 5.0); o.visible_shadow = True
    mdecal(K, hazard_rgba(), 'al_haz2', (40.0, 46.66, 4.2), (0, 1, 0), 1.2)
    # the roof: a hatch, vent pipes, a conduit run to the fans, a packaged air unit
    bx(K, 6.0, 22.5, 22.0, 9.0, 25.5, 22.6, M.steeld, bevel=0.05); K.rod((6.2, 24.0, 22.7), (8.8, 24.0, 22.7), 0.06, M.yel)
    for (x, y) in ((15.5, 36.5), (17.0, 36.5), (16.2, 25.0)):
        K.cyl((x, y, 23.0), 0.32, 2.0, M.galv, 'Z', seg=12); K.cyl((x, y, 24.1), 0.55, 0.3, M.steeld, 'Z', seg=12, r2=0.3)
    bx(K, 19.5, 22.6, 22.0, 24.5, 25.8, 24.2, K.mat('al_hvac', '#8a9090', 'metal'), bevel=0.1)
    for k in range(6): bx(K, 19.8 + k * 0.8, 25.79, 22.4, 20.3 + k * 0.8, 25.9, 23.9, M.steeld, bevel=0)
    pipe_run(K, [(10.0, 27.8, 22.2), (22.0, 27.8, 22.2)], 0.14, M.dark, elbow=False)
    # a fuel day tank on saddles between the big stack and the yard, its pipe to the stack's foot, a bund wall
    bx(K, 32.0, 17.0, 2.0, 46.0, 22.6, 2.8, M.cap, bevel=0.08)
    tank(K, (39.0, 19.8, 4.6), 1.7, 8.4, K.mat('al_tank', '#7d878a', 'paint', k_age=1.4), 'X', band=M.steeld)
    for x in (36.0, 42.0): bx(K, x - 0.5, 18.4, 2.8, x + 0.5, 21.2, 3.6, M.cap, bevel=0.05)
    K.cyl((39.0, 19.8, 6.45), 0.5, 0.3, M.steeld, 'Z', seg=16); K.rod((37.0, 19.8, 6.2), (37.0, 19.8, 7.6), 0.1, M.galv)
    pipe_run(K, [(34.4, 19.8, 3.6), (34.4, 16.8, 3.6), (36.6, 15.2, 3.6)], 0.28, M.steel2, flange=M.steeld)
    K.cyl((44.2, 21.6, 3.2), 0.22, 0.3, K.mat('ft_dial', '#d9d4c2', 'paint'), 'Y', seg=12, bevel=0)
    # the big stack's service platform and soot
    zp = 31.5; rr = 4.4 * (1 - 0.12 * (zp - 5) / (43 - 5))
    K.cyl((38.0, 12.0, zp), rr + 1.5, 0.3, M.steeld, 'Z', seg=40, bevel=0)
    railing(K, ring_pts((38.0, 12.0), rr + 1.4, 20), zp + 0.15, M.yel, h=1.2, step=5, closed=True)
    for k in range(6):
        aa = 2 * math.pi * k / 6; K.rod((38.0 + rr * math.cos(aa), 12.0 + rr * math.sin(aa), zp - 2.0), (38.0 + (rr + 1.4) * math.cos(aa), 12.0 + (rr + 1.4) * math.sin(aa), zp - 0.1), 0.1, M.steeld)
    # the hall's east wall: a cable tray to the yard, a pipe at the foot
    pipe_run(K, [(30.6, 20.0, 3.0), (30.6, 43.0, 3.0)], 0.35, M.steel2, flange=M.steeld, elbow=False)
    for y in (24.0, 30.0, 36.0, 42.0): bx(K, 30.0, y - 0.2, 2.2, 31.0, y + 0.2, 3.4, M.steeld, bevel=0.02)
    # stores by the hall's west end: drums, a cable reel; a lamp post by the yard
    for (x, y) in ((1.6, 46.0), (3.4, 46.5)): drum(K, (x, y, 2.0), K.mat('al_drum', '#3d5a74', 'paint'), M.dark, r=0.8, h=2.4)
    K.rod((30.6, 46.8, 2.0), (30.6, 46.8, 11.0), 0.15, M.steeld); flood(K, M, (30.6, 46.8, 11.0), (0, 1, 0), 0.8)
    return K.objs


def _chainlink_rgba(n=256):
    from PIL import Image, ImageDraw
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im); s = n / 16
    for k in range(-16, 33):
        d.line([(k * s, 0), (k * s + n, n)], fill=(150, 156, 156, 255), width=2)
        d.line([(k * s, n), (k * s + n, 0)], fill=(150, 156, 156, 255), width=2)
    return im


def chainlink_mat(name):
    def make(rep):
        img = _chainlink_rgba(); w, h = img.size; bi = bpy.data.images.new(name, w, h, alpha=True)
        bi.pixels = [v / 255 for p in img.transpose(1).getdata() for v in p]
        m = bpy.data.materials.new(name); m.use_nodes = True; m.blend_method = 'HASHED'
        N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']; t = N.new('ShaderNodeTexImage'); t.image = bi
        tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (rep * 3.0, 3.0, 1.0)
        L.new(tc.outputs['UV'], mp.inputs['Vector']); L.new(mp.outputs['Vector'], t.inputs['Vector'])
        L.new(t.outputs['Color'], b.inputs['Base Color']); L.new(t.outputs['Alpha'], b.inputs['Alpha'])
        b.inputs['Metallic'].default_value = 0.8; b.inputs['Roughness'].default_value = 0.45
        return m
    return make


# ---- Allied Barracks (TS_MODELS.barracks_allies): the pad 48 x 48. A sandbag wall round the front yard (x 2..46, y 36..47, 3
# high, three thick), open at x 20..28; the block x 5..43, y 6..34: a battered footing z 1..7 (out 3), walls to 15, the blue
# band 12..15, the eaves slab at 15, a steel hip roof 16..22; windows on the front (y 34) and the east end (x 43) at z 9..10; the
# porch x 18..30, y 33..37 to 13 with its hood, the steel door x 21..27, the blue plate over it, lamps; roof vents at (12, 12)
# and (32, 12), the radio mast at (10, 9), the flagpole at (44, 3) to 30; olive crates at (4, 40) and (40, 39).
def detail_allies_barracks(root, objs):
    mirror(root); K = Kit(root, 'allies'); M = allied_mats(K)
    plinth(K, M, 0, 0, 48, 48, 1.0)
    concrete_block(K, M, 5, 6, 43, 34, 1.0, 7.0, 15.0, batter=3.0)
    band(K, M.blue, 5, 6, 43, 34, 12.4, 15.0); band(K, M.bdark, 5, 6, 43, 34, 12.0, 12.4, d=0.16)
    bx(K, 4.0, 5.0, 15.0, 44.0, 35.0, 16.0, M.cap, bevel=0.12)
    rf = make_mat(lin('#6a7072'), 'al_hip', 'paint', k_age=1.4)
    frustum(K, (4.6, 5.6, 43.4, 34.4), (11.0, 12.0, 37.0, 28.0), 16.0, 21.6, rf, name='hip')
    bx(K, 11.0, 12.0, 21.5, 37.0, 28.0, 22.0, M.steeld, bevel=0.05)
    for k in range(1, 6):   # standing seams down the hip's slopes (front and east), a ridge cap
        t = k / 6
        x = 4.6 + (43.4 - 4.6) * t; K.rod((x, 34.4, 16.05), (11.0 + 26.0 * t, 28.0, 21.65), 0.08, M.steeld)
        y = 5.6 + (34.4 - 5.6) * t; K.rod((43.4, y, 16.05), (37.0, 12.0 + 16.0 * t, 21.65), 0.08, M.steeld)
    for k in range(1, 5):
        z = 16.0 + 5.6 * k / 5; f = k / 5
        a = (4.6 + 6.4 * f, 5.6 + 6.4 * f, 43.4 - 6.4 * f, 34.4 - 6.4 * f)
        K.rod((a[0], a[3], z + 0.08), (a[2], a[3], z + 0.08), 0.06, M.steeld); K.rod((a[2], a[1], z + 0.08), (a[2], a[3], z + 0.08), 0.06, M.steeld)
    # the porch: a concrete block with a hood, the steel door (panelled), the blue plate with the star, lamps either side
    concrete_block(K, M, 18, 33, 30, 37, 1.0, 1.05, 13.0, batter=0.0, wall=M.wall2)
    bx(K, 17.0, 32.0, 13.0, 31.0, 38.0, 14.0, M.cap, bevel=0.12)
    bx(K, 21.0, 36.85, 1.0, 27.0, 37.1, 10.0, M.steeld, bevel=0.03)
    for x in (22.0, 26.0):
        for z in (3.0, 7.0): bx(K, x - 0.85, 37.05, z - 1.6, x + 0.85, 37.18, z + 1.6, M.steel2, bevel=0.03)
    bx(K, 23.9, 37.05, 1.0, 24.1, 37.2, 10.0, M.dark, bevel=0)
    K.cyl((23.4, 37.25, 5.4), 0.12, 0.3, M.brass, 'Y', seg=8, bevel=0); K.cyl((24.6, 37.25, 5.4), 0.12, 0.3, M.brass, 'Y', seg=8, bevel=0)
    bx(K, 20.0, 36.9, 10.2, 28.0, 37.2, 12.6, M.blue, bevel=0.04)
    star(K, (24.0, 37.22, 11.4), (0, 1, 0), 2.0)
    for x in (19.0, 29.0): flood(K, M, (x, 37.1, 11.2), (0, 1, 0), 0.8)
    bx(K, 19.5, 37.0, 1.0, 28.5, 40.0, 1.5, M.cap, bevel=0.06)   # the step
    # windows: the front either side of the porch, the east end
    for x in (8.5, 12.5, 34.5, 38.5): window(K, (x, 34.0, 9.6), (0, 1, 0), 2.6, 2.0, M.gl, M.frame, sill=M.cap, mull=1, lit=M.lit)
    for y in (12.0, 17.0, 23.0, 28.0): window(K, (43.0, y, 9.6), (1, 0, 0), 2.6, 2.0, M.gl, M.frame, sill=M.cap, mull=1, lit=M.lit)
    star(K, (43.14, 20.0, 13.7), (1, 0, 0), 2.4)
    # downpipes, a notice board, an extinguisher by the door
    for (x, y, nx) in ((5.4, 34.6, 0), (42.6, 34.6, 0)): K.rod((x, y, 15.0), (x, y, 1.4), 0.22, M.galv)
    bx(K, 31.0, 34.1, 6.0, 33.0, 34.3, 8.0, K.mat('al_board', '#3d4a3a', 'paint'), bevel=0.03)
    K.cyl((17.5, 37.4, 2.2), 0.32, 1.4, M.red, 'Z', seg=12)
    # gutters along the seen eaves, an air unit and a cable box on the east wall, a lamp at the east corner
    K.cyl((24.0, 35.25, 15.9), 0.28, 40.0, M.galv, 'X', seg=12); K.cyl((44.25, 20.0, 15.9), 0.28, 30.0, M.galv, 'Y', seg=12)
    bx(K, 43.0, 30.0, 4.0, 44.6, 33.0, 6.4, K.mat('al_hvac', '#8a9090', 'metal'), bevel=0.1)
    for k in range(4): bx(K, 44.55, 30.3 + k * 0.7, 4.3, 44.7, 30.7 + k * 0.7, 6.1, M.steeld, bevel=0)
    bx(K, 43.0, 7.5, 4.0, 43.5, 9.5, 6.5, M.green, bevel=0.04); K.rod((43.3, 8.5, 6.5), (43.3, 8.5, 15.0), 0.08, M.dark)
    flood(K, M, (43.3, 34.3, 14.0), (1, 0, 0), 0.8)
    # the roof: louvred vents, the radio mast with its red light, an aerial
    for (x, y) in ((12.0, 12.0), (32.0, 12.0)):
        bx(K, x, y, 19.0, x + 4, y + 4, 21.4, M.steeld, bevel=0.05)
        for z in (19.4, 20.1, 20.8): bx(K, x - 0.05, y + 0.3, z, x + 4.05, y + 3.7, z + 0.25, M.dark, bevel=0)
        bx(K, x - 0.6, y - 0.6, 21.4, x + 4.6, y + 4.6, 21.8, M.steel2, bevel=0.05)
    for z0, z1 in ((16.0, 30.0),):
        K.rod((10, 9, z0), (10, 9, z1), 0.22, M.galv)
        for z in range(int(z0) + 3, int(z1) - 1, 4): K.rod((10, 9, z), (11.4, 9, z), 0.07, M.galv)
        for a in (0.4, 2.5, 4.6): K.rod((10, 9, 26.0), (10 + 4 * math.cos(a), 9 + 4 * math.sin(a), 16.3 + max(0, 6 - abs(4 * math.sin(a)))), 0.03, M.dark)
        sphere(K, (10, 9, 30.3), 0.35, M.avn, seg=12, rings=6)
    # the flagpole (the game hangs its flag there), with a concrete foot
    K.rod((44.0, 3.5, 1.0), (44.0, 3.5, 30.0), 0.2, M.galv); bx(K, 43.2, 2.7, 1.0, 44.8, 4.3, 1.8, M.cap, bevel=0.08)
    sphere(K, (44.0, 3.5, 30.2), 0.3, M.brass, seg=12, rings=6)
    from bldg24 import sandbag_ring
    # the sandbag wall round the front yard: three courses on two rows, the gap at x 20..28
    def skip(x, y, layer): return 19.6 < x < 28.4 and y > 44.0
    for (inset, seed) in ((0.7, 2), (1.9, 3)):
        pts = [(20.0, 47.0 - inset), (2.0 + inset, 47.0 - inset), (2.0 + inset, 36.6), (5.0, 36.6)]
        sandbag_ring(K, pts, 1.0, 3, M.sand, M.sand2, l=2.2, w=1.15, h=0.8, seed=seed, skip=skip)
        pts = [(28.0, 47.0 - inset), (46.0 - inset, 47.0 - inset), (46.0 - inset, 36.6), (43.0, 36.6)]
        sandbag_ring(K, pts, 1.0, 3, M.sand, M.sand2, l=2.2, w=1.15, h=0.8, seed=seed + 7, skip=skip)
    # crates: olive, stencilled bands, rope handles
    for (x, y, rz) in ((5.5, 41.0, 0.1), (41.0, 40.0, -0.15), (40.6, 40.4, -0.15)):
        o = K.box((x, y, 2.5), (4.0, 3.0, 3.0), M.olive2, rz=rz, bevel=0.1)
        K.box((x, y, 4.04), (4.1, 3.1, 0.12), M.steeld, rz=rz, bevel=0)
    bx(K, 39.0, 38.4, 4.0, 42.6, 41.6, 4.6, M.wood, bevel=0.05)
    # a jeep-sized parking mark and a painted walkway on the yard
    return K.objs


# ---- Allied War Factory (TS_MODELS.factory_allies): the pad 72 x 48. The hall x 2..70, y 3..45: a battered footing z 2..6,
# walls to 20 with pilasters on the front every 12, the blue band 17..20, the eaves slab at 20; a saw-tooth roof of four bays
# (y 4 + 10k), each a ribbed slope rising to the north-light glazing that faces the front, a railing round the roof; the door
# x 20..52 (z 1..16) in an armoured frame between hazard posts, the header plate and the blue sign; the office annex at the
# east end (x 56..70, y 30..44) with its windows; two stacks at (62, 9) and (66, 9), vents, a fan, a ladder on the east wall.
def detail_allies_factory(root, objs):
    mirror(root); K = Kit(root, 'allies'); M = allied_mats(K)
    plinth(K, M, 0, 0, 72, 48, 2.0)
    concrete_block(K, M, 2, 3, 70, 45, 2.0, 6.0, 20.0)
    band(K, M.blue, 2, 3, 70, 45, 17.5, 20.0); band(K, M.bdark, 2, 3, 70, 45, 17.1, 17.5, d=0.16)
    for x in range(2, 70, 12):
        if 18 <= x <= 52: continue
        bx(K, x, 44.8, 2.0, x + 2, 46.2, 21.0, M.wall2, bevel=0.1)
    for x in (2, 68): bx(K, x, 44.8, 2.0, x + 2, 46.2, 21.0, M.wall2, bevel=0.1)
    bx(K, 1.0, 2.0, 20.0, 71.0, 46.0, 21.0, M.cap, bevel=0.12)
    # the saw-tooth roof: ribbed slopes and north-light glazing toward the front, mullioned
    for k in range(4):
        y0 = 4 + k * 10; y1 = min(y0 + 9.0, 44.6)
        ribbed_roof(K, 3.0, y0, 69.0, y1, 21.0, 25.2, M.roof)
        K.box((36.0, y1 + 0.05, 23.1), (66.0, 0.1, 4.2), M.gl, bevel=0)
        for x in range(3, 70, 4): bx(K, x - 0.12, y1 - 0.05, 21.0, x + 0.12, y1 + 0.25, 25.4, M.frame, bevel=0)
        bx(K, 3.0, y1 - 0.05, 23.0, 69.0, y1 + 0.22, 23.2, M.frame, bevel=0)
        bx(K, 3.0, y1 - 0.4, 25.2, 69.0, y1 + 0.3, 25.6, M.steeld, bevel=0.04)
        bx(K, 3.0, y1 - 0.2, 20.9, 69.0, y1 + 0.35, 21.2, M.steeld, bevel=0)
        # the gable ends of each bay (triangles) on the east wall
        bm = bmesh.new(); vs = [bm.verts.new(p) for p in ((69.0, y0, 21.0), (69.0, y1, 21.0), (69.0, y1, 25.2))]; bm.faces.new(vs)
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.4); K._obj(bm, 'gable', M.wall2, bevel=0.03)
    railing(K, [(1.4, 2.4), (70.6, 2.4), (70.6, 45.6), (1.4, 45.6)], 21.0, M.yel, h=1.2, step=3.0, closed=True)
    # the door: an armoured frame, hazard posts, the closed roller door (dark slats), guide rails, the header and blue sign
    for z in range(1, 16): bx(K, 20.0, 44.75, z, 52.0, 45.0, z + 0.92, K.mat('al_slat', '#34342f', 'metal', k_age=1.3) if z % 2 else K.mat('al_slatd', '#26261f', 'metal'), bevel=0.05)
    bx(K, 20.0, 44.6, 1.0, 52.0, 45.2, 1.5, M.dark, bevel=0.03)
    for x in (18.0, 52.0):
        for k in range(15): bx(K, x, 44.6, 2.0 + k, x + 2.0, 47.0, 3.0 + k, M.haz if k % 2 == 0 else M.blk, bevel=0.03)
    bx(K, 17.0, 44.6, 16.0, 55.0, 47.0, 19.0, M.steeld, bevel=0.08)
    bolt_row(K, (17.6, 47.02, 16.5), (54.4, 47.02, 16.5), 24, M.dark, r=0.12)
    bolt_row(K, (17.6, 47.02, 18.5), (54.4, 47.02, 18.5), 24, M.dark, r=0.12)
    bx(K, 26.0, 46.9, 16.4, 46.0, 47.25, 18.6, M.blue, bevel=0.05)
    star(K, (36.0, 47.27, 17.5), (0, 1, 0), 2.0)
    bx(K, 20.0, 46.0, 0.9, 52.0, 48.0, 1.08, M.padd, bevel=0)
    stripes(K, (36.0, 47.4, 1.1), (32.0, 0.8, 0.06), 0.0, M.yel, M.blk, n=16)
    # the front wall's windows between the pilasters (high strip windows) and the office annex
    for x in (8.0, 60.0):
        for dx in (-3.0, 0.0, 3.0): window(K, (x + dx, 45.0, 13.6), (0, 1, 0), 2.4, 2.4, M.gl, M.frame, sill=M.cap, lit=M.lit)
    for x in (58.5, 62.5, 66.5): window(K, (x, 45.0, 9.4), (0, 1, 0), 3.0, 2.6, M.gl, M.frame, sill=M.cap, mull=1, lit=M.lit)
    for y in (33.0, 37.0, 41.0): window(K, (70.0, y, 9.4), (1, 0, 0), 3.0, 2.6, M.gl, M.frame, sill=M.cap, mull=1, lit=M.lit)
    bx(K, 56.0, 45.0, 5.0, 68.0, 45.18, 5.6, M.blue, bevel=0); bx(K, 70.0, 30.0, 5.0, 70.18, 45.0, 5.6, M.blue, bevel=0)
    bx(K, 57.0, 45.0, 2.0, 59.6, 45.3, 6.8, M.steeld, bevel=0.03)   # the office door
    bx(K, 56.4, 45.0, 6.8, 60.2, 46.4, 7.2, M.steeld, bevel=0.03)
    # the east wall: a ladder to the roof, windows in the workshop end, a louvred vent, the star
    ladder(K, (70.25, 9.0, 2.0), (70.25, 9.0, 22.0), M.dark, w=1.0, normal=(1, 0, 0), cage=True)
    for y in (14.0, 22.0): window(K, (70.0, y, 13.6), (1, 0, 0), 2.4, 2.4, M.gl, M.frame, sill=M.cap, lit=M.lit)
    star(K, (70.14, 26.0, 18.75), (1, 0, 0), 2.2)
    for y in (6.0,): bx(K, 69.9, y - 1.6, 7.0, 70.35, y + 1.6, 10.0, M.steeld, bevel=0.03)
    # stacks and vents on the roof, a fan
    for (x, y, h) in ((62.0, 9.0, 36.0), (66.0, 9.0, 34.0)):
        K.cyl((x, y, (24.0 + h) / 2), 1.6, h - 24.0, M.steel2, 'Z', seg=24)
        for z in range(27, int(h) - 1, 4): K.cyl((x, y, z), 1.85, 0.3, M.steeld, 'Z', seg=24, bevel=0)
        K.cyl((x, y, h - 0.4), 2.0, 0.8, M.dark, 'Z', seg=24); K.cyl((x, y, h + 0.02), 1.4, 0.05, K.mat('al_throat', '#0c0b0a', 'ground'), 'Z', seg=24, bevel=0)
        for a in (0.3, 2.4, 4.5): K.rod((x + 1.6 * math.cos(a), y + 1.6 * math.sin(a), h - 4.0), (x + 4.5 * math.cos(a), y + 4.5 * math.sin(a), 24.0), 0.04, M.dark)
    for (x, y) in ((10.0, 6.0), (40.0, 16.0)):
        bx(K, x, y, 25.2, x + 4, y + 3, 27.4, M.steeld, bevel=0.05)
        for z in (25.6, 26.3, 27.0): bx(K, x - 0.05, y + 0.3, z, x + 4.05, y + 2.7, z + 0.22, M.dark, bevel=0)
    fan(K, M, (26.0, 36.0, 24.6), 2.4)
    # lamps: over the door ends and the office
    flood(K, M, (19.0, 47.0, 18.6), (0, 1, 0)); flood(K, M, (53.0, 47.0, 18.6), (0, 1, 0)); flood(K, M, (4.0, 46.2, 17.4), (0, 1, 0), 0.8)
    flood(K, M, (63.0, 45.2, 15.6), (0, 1, 0), 0.8)
    # downpipes at the pilasters, bollards at the apron, a fuel point
    for x in (2.2, 69.8): K.rod((x, 46.4, 20.0), (x, 46.4, 2.4), 0.28, M.galv)
    for x in (16.0, 56.0):
        K.cyl((x, 46.8, 3.2), 0.45, 2.4, M.yel, 'Z', seg=14)
        for z in (2.6, 3.8): K.cyl((x, 46.8, z), 0.47, 0.4, M.blk, 'Z', seg=14, bevel=0)
    bx(K, 9.5, 45.6, 2.0, 11.5, 47.2, 5.6, M.red, bevel=0.06); K.rod((11.5, 46.6, 4.4), (12.6, 46.8, 2.4), 0.08, M.rub)
    for (x, y) in ((5.0, 46.8), (6.6, 47.0)): drum(K, (x, y, 2.0), K.mat('al_drum', '#3d5a74', 'paint'), M.dark, r=0.75, h=2.3)
    return K.objs


# ---- Allied Gun Turret (STRUCTURES.turret, HEADS.turret): a round concrete base r 10.5 to z 5 under a cap r 9 to 6; the head
# (pivot 12, 12, 6) an arrowhead in plan, point forward, a ridge down the middle so its armour slopes away on both sides, the rear
# plate, the barrel from the tip (x 8..16 at z 2.5) with its muzzle brake (14..16.5) and the mantlet. Team blue.
def detail_allies_turret(root, objs):
    mirror(root); K = Kit(root, 'allies'); M = allied_mats(K)
    CX, CY = 12.0, 12.0
    base = formwork(make_mat(lin('#8e897c'), 'gt_base', 'wall', k_age=1.4), step=1.0)
    K.cyl((CX, CY, 0.3), 12.6, 0.6, M.padd, 'Z', seg=64, r2=12.3)
    K.cyl((CX, CY, 0.9), 11.6, 0.6, M.pad, 'Z', seg=64, r2=11.2)
    K.cyl((CX, CY, 3.0), 10.5, 4.4, base, 'Z', seg=64, r2=10.2)
    K.cyl((CX, CY, 5.25), 10.3, 0.5, M.cap, 'Z', seg=64)
    K.cyl((CX, CY, 5.75), 9.0, 0.5, M.cap, 'Z', seg=64)
    torus(K, (CX, CY, 6.05), 7.0, 0.22, M.steeld, seg=64, rseg=8)
    for k in range(24): a = k * math.pi / 12; K.cyl((CX + 7.7 * math.cos(a), CY + 7.7 * math.sin(a), 6.05), 0.16, 0.14, M.dark, 'Z', seg=6, bevel=0)
    K.cyl((CX, CY, 4.6), 10.42, 0.7, M.blue, 'Z', seg=64, r2=10.32)
    # the base: an access door on the seen side, a vent grille, the ammunition hatch, ladder rungs to the deck, drain spouts
    for (a, kind) in ((math.radians(60), 'door'), (math.radians(10), 'vent'), (math.radians(110), 'rungs'), (math.radians(-35), 'hatch')):
        u = Vector((math.cos(a), math.sin(a), 0)); p = Vector((CX, CY, 0)) + u * 10.45
        if kind == 'door':
            K.box(tuple(p + Vector((0, 0, 2.3))), (0.3, 2.2, 2.9), M.steeld, rz=a, bevel=0.04)
            K.box(tuple(p + u * 0.1 + Vector((0, 0, 2.3))), (0.15, 1.6, 2.4), M.steel2, rz=a, bevel=0.03)
            K.cyl(tuple(p + u * 0.25 + Vector((0, 0, 2.3)) + Vector((-u.y, u.x, 0)) * 0.6), 0.1, 0.2, M.brass, 'Z', seg=6, bevel=0)
            mdecal(K, hazard_rgba(), 'gt_haz', tuple(p + u * 0.19 + Vector((0, 0, 3.15))), tuple(u), 0.6)
        elif kind == 'vent':
            K.box(tuple(p + Vector((0, 0, 3.0))), (0.25, 2.0, 1.2), M.steeld, rz=a, bevel=0.03)
            for dz in (-0.35, 0.0, 0.35): K.box(tuple(p + u * 0.12 + Vector((0, 0, 3.0 + dz))), (0.1, 1.8, 0.12), M.dark, rz=a, bevel=0)
        elif kind == 'rungs':
            for z in (1.8, 2.8, 3.8, 4.8): K.box(tuple(p + u * 0.25 + Vector((0, 0, z))), (0.4, 1.0, 0.12), M.galv, rz=a, bevel=0)
        else:
            K.box(tuple(p + Vector((0, 0, 1.8))), (0.25, 1.6, 1.2), M.steeld, rz=a, bevel=0.04)
    # sandbags at the foot on the exposed side, ammunition boxes
    for (x, y, rz) in ((4.4, 20.6, 0.75), (5.6, 21.6, 0.8), (5.0, 21.1, 0.78)): sandbag(K, (x, y, 0.9 + (0.6 if x == 5.0 else 0.0) + 0.35), rz, M.sand)
    K.box((20.4, 4.4, 1.7), (2.0, 1.2, 1.0), M.olive2, rz=0.8, bevel=0.06)
    # the head: armour plates in the team blue, welded seams, bolts, a commander's hatch, vision blocks, the barrel
    H = sub(K, (CX, CY, 6.0), turn=2.05)
    arm = make_mat(lin('#5b7fb0'), 'gt_arm', 'paint', is_team=True, k_age=1.9)
    armd = K.mat('gt_armd', '#36547c', 'paint', is_team=True)
    gun = K.mat('gt_gun', '#34362f', 'metal', k_age=1.2)
    H.cyl((0.0, 0.0, 0.25), 5.4, 0.5, M.steeld, 'Z', seg=48)
    # the arrowhead: a faceted hull (base outline wide at the back, a point at the front; a ridge along the middle)
    bm = bmesh.new()
    lo = [(-7.0, -7.6, 0.4), (9.6, -0.7, 0.4), (9.6, 0.7, 0.4), (-7.0, 7.6, 0.4)]
    sh = [(-7.0, -7.2, 3.0), (8.8, -0.6, 3.0), (8.8, 0.6, 3.0), (-7.0, 7.2, 3.0)]
    rg = [(-6.4, -1.0, 6.6), (6.0, -0.5, 6.2), (6.0, 0.5, 6.2), (-6.4, 1.0, 6.6)]
    A = [bm.verts.new(p) for p in lo]; Bv = [bm.verts.new(p) for p in sh]; C = [bm.verts.new(p) for p in rg]
    bm.faces.new(list(reversed(A))); bm.faces.new(C)
    for P_, Q_ in ((A, Bv), (Bv, C)):
        for i in range(4): bm.faces.new((P_[i], P_[(i + 1) % 4], Q_[(i + 1) % 4], Q_[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    head = H._obj(bm, 'turret_head', arm, bevel=0.18)
    H.box((-7.3, 0.0, 2.2), (1.0, 8.0, 3.6), armd, bevel=0.15)   # the rear plate
    for s in (-1, 1):   # welded seams along the knuckle lines, bolt rows on the skirt
        H.rod((-7.0, s * 7.2, 3.02), (8.8, s * 0.6, 3.02), 0.09, armd)
        H.rod((-6.4, s * 1.0, 6.62), (6.0, s * 0.5, 6.22), 0.08, armd)
        for k in range(7):
            t = (k + 0.5) / 7; x = -7.0 + 15.8 * t; y = s * (7.4 - 6.8 * t)
            H.cyl((x, y, 1.6), 0.14, 0.18, gun, 'Z', seg=6, bevel=0, F=Matrix.Translation((x, y, 1.6)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((-x, -y, -1.6)))
    H.box((-3.0, 1.4, 6.3), (2.4, 1.0, 0.6), armd, rx=0.25, bevel=0.06)          # vision blocks
    H.box((-3.0, 1.95, 6.25), (1.8, 0.1, 0.25), M.gl, rx=0.25, bevel=0)
    H.cyl((-4.2, -1.6, 6.45), 1.15, 0.35, armd, 'Z', seg=24)                      # the commander's hatch, hinge, handle
    H.box((-5.35, -1.6, 6.5), (0.3, 1.2, 0.3), gun, bevel=0.02)
    H.rod((-4.6, -1.0, 6.7), (-3.8, -1.0, 6.7), 0.06, gun)
    H.box((-6.0, 4.8, 3.9), (1.6, 1.0, 0.2), gun, rz=0.42, bevel=0.02)            # a stowage bin on the slope
    H.box((-8.3, 0.0, 2.4), (1.0, 5.0, 2.2), K.mat('gt_box', '#4c5235', 'paint'), bevel=0.08)   # a stowage box on the rear plate
    H.box((-0.2, 0.0, 6.5), (12.0, 1.0, 0.1), K.mat('gt_ridge', '#97b4da', 'paint', is_team=True), ry=math.atan2(0.4, 12.4), bevel=0)   # the lit ridge
    for sgn in (-1, 1):   # grab handles and a lifting eye on each slope, a lower skirt plate in the darker blue
        for x in (-4.5, 0.5):
            hw = 7.2 - (x + 7.0) / 15.8 * 6.6; y = sgn * (hw * 0.62); z = 3.0 + (hw - abs(y)) / (hw - 0.9) * 3.4 + 0.2
            H.rod((x - 0.6, y, z), (x + 0.6, y, z), 0.07, gun)
        torus(H, (0, 0, 0), 0.32, 0.08, gun, seg=12, rseg=6, F=Matrix.Translation((2.0, sgn * 1.6, 6.15)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
        H.rod((-7.0, sgn * 7.45, 1.2), (9.0, sgn * 0.75, 1.2), 0.22, armd)
    H.rod((-6.2, 0.9, 6.6), (-6.2, 0.9, 11.5), 0.04, gun); H.cyl((-6.2, 0.9, 6.7), 0.22, 0.3, gun, 'Z', seg=10)   # the aerial
    # applique armour on both slopes: raised plates following the slope, bolted round their edges, the white star between them
    def slope(x, t, sgn):
        hw = 7.2 - 6.6 * (x + 7.0) / 15.8; rr = 1.0 - 0.5 * (x + 6.4) / 12.4; zr = 6.6 - 0.4 * (x + 6.4) / 12.4
        e = Vector((x, sgn * hw, 3.0)); r = Vector((x, sgn * rr, zr)); return e + (r - e) * t
    def nrm(x, sgn):
        a = slope(x + 0.5, 0.5, sgn) - slope(x - 0.5, 0.5, sgn); b = slope(x, 0.9, sgn) - slope(x, 0.1, sgn)
        n = a.cross(b).normalized(); return n if n.z > 0 else -n
    from markings24 import star_white
    for sgn in (-1, 1):
        for (xa, xb) in ((-6.2, -2.6), (2.0, 5.4)):
            n = nrm((xa + xb) / 2, sgn); off = n * 0.14
            q = [slope(xa, 0.12, sgn) + off, slope(xb, 0.12, sgn) + off, slope(xb, 0.78, sgn) + off, slope(xa, 0.78, sgn) + off]
            bm = bmesh.new(); vs = [bm.verts.new(p) for p in q]; f = bm.faces.new(vs)
            bmesh.ops.recalc_face_normals(bm, faces=[f])
            if f.normal.dot(n) < 0: f.normal_flip()
            bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.22); H._obj(bm, 'applique', arm, bevel=0.06)
            for (x, t) in ((xa + 0.3, 0.2), (xb - 0.3, 0.2), (xa + 0.3, 0.7), (xb - 0.3, 0.7), ((xa + xb) / 2, 0.2), ((xa + xb) / 2, 0.7)):
                p = slope(x, t, sgn) + n * 0.4; H.cyl(tuple(p), 0.13, 0.12, gun, 'Z', seg=6, bevel=0, F=Matrix.Translation(p) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Translation(-p))
        n = nrm(3.7, sgn); H.decal(star_white(), 'gt_star', tuple(slope(3.7, 0.45, sgn) + n * 0.42), tuple(n), 2.2)   # on the front plate's face
    # the mantlet and the barrel: a fume extractor, the muzzle brake
    H.box((8.7, 0.0, 2.5), (2.4, 2.4, 2.8), armd, bevel=0.2)
    H.cyl((10.4, 0.0, 2.5), 1.05, 1.4, gun, 'X', seg=24)
    H.cyl((14.0, 0.0, 2.5), 0.62, 7.6, gun, 'X', seg=24)
    H.cyl((13.4, 0.0, 2.5), 0.95, 2.0, gun, 'X', seg=24, r2=0.95)
    for x in (12.4, 14.4): H.cyl((x, 0.0, 2.5), 0.98, 0.12, M.dark, 'X', seg=24, bevel=0)
    H.cyl((17.6, 0.0, 2.5), 1.05, 1.6, gun, 'X', seg=24)
    for x in (17.2, 17.8): H.box((x, 0.0, 2.5), (0.28, 2.3, 0.9), M.dark, bevel=0.02)
    H.cyl((18.45, 0.0, 2.5), 0.4, 0.1, M.blk, 'X', seg=16, bevel=0)
    return K.objs


# ---- Allied Pillbox (STRUCTURES.pillbox): a hexagon (corners on the axes) r 10.6, concrete walls z 1..8, a sloping buttress at
# each corner, a firing slit in every face, the slab roof 8..10 in the ground's colour (turfed), its rim shaded, a broken ring
# and the side's colour at the centre. Here: cast concrete with shuttering lines, the turf roof with camouflage, the blue disc.
def detail_allies_pillbox(root, objs):
    mirror(root); K = Kit(root, 'allies'); M = allied_mats(K)
    CX, CY, R = 12.0, 12.0, 10.6
    conc = formwork(make_mat(lin('#85827a'), 'pb_conc', 'wall', k_age=2.0), step=0.9, darken=0.28, depth=0.4)
    turf = K.mat('pb_turf', '#3f5229', 'ground'); turf2 = K.mat('pb_turf2', '#34421f', 'ground'); earth = K.mat('pb_earth', '#5c4c34', 'ground')
    def hexpts(r, turn=0.0): return [(CX + r * math.cos(turn + k * math.pi / 3), CY + r * math.sin(turn + k * math.pi / 3)) for k in range(6)]
    def prism(lo, hi, z0, z1, m, name='hex', bevel=0.08):
        bm = bmesh.new(); A = [bm.verts.new((x, y, z0)) for x, y in lo]; Bv = [bm.verts.new((x, y, z1)) for x, y in hi]
        bm.faces.new(list(reversed(A))); bm.faces.new(Bv)
        for i in range(6): bm.faces.new((A[i], A[(i + 1) % 6], Bv[(i + 1) % 6], Bv[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return K._obj(bm, name, m, bevel)
    # the ground: a hex of earth and turf under it, no pad
    prism(hexpts(R + 2.4), hexpts(R + 1.2), 0.0, 0.7, turf2, bevel=0.3)
    prism(hexpts(R + 1.2), hexpts(R + 0.4), 0.6, 1.1, earth, bevel=0.2)
    # the walls: a slight batter, then straight; slits cut in every face, each with a steel frame and a dark embrasure
    walls = prism(hexpts(R + 0.3), hexpts(R - 0.2), 1.0, 8.0, conc, name='walls', bevel=0.12)
    cuts = []
    for k in range(6):
        a = math.pi / 6 + k * math.pi / 3; u = Vector((math.cos(a), math.sin(a), 0)); t = Vector((-u.y, u.x, 0))
        ap = (R + 0.05) * math.cos(math.pi / 6)
        c = Vector((CX, CY, 4.6)) + u * ap
        ct = K.box(tuple(c), (3.6, 6.4, 1.3), K.mat('cutter', '#ff00ff', 'metal'), rz=a, bevel=0); K.objs.remove(ct); cuts.append(ct)
        # the embrasure: a splayed reveal (dark inside), a steel lintel, a shadowed sill
        K.box(tuple(c - u * 1.9), (0.1, 6.4, 1.4), K.mat('pb_dark', '#0e0d0c', 'ground'), rz=a, bevel=0)
        K.box(tuple(c + u * 0.05 + Vector((0, 0, 0.85))), (0.9, 7.0, 0.4), M.steeld, rz=a, bevel=0.04)
        K.box(tuple(c + u * 0.1 - Vector((0, 0, 0.8))), (0.9, 6.8, 0.3), M.cap, rz=a, bevel=0.04)
        if k in (0, 1):   # a machine-gun barrel in the slits facing the viewer
            K.rod(c - u * 1.2 + t * (0.8 if k else -0.6), c + u * 0.9 + t * (0.8 if k else -0.6), 0.16, K.mat('pb_gun', '#2a2b2d', 'metal'))
            K.cyl(tuple(c + u * 0.95 + t * (0.8 if k else -0.6)), 0.24, 0.35, K.mat('pb_gun', '#2a2b2d', 'metal'), 'Z', seg=10,
                  F=Matrix.Translation(c + u * 0.95 + t * (0.8 if k else -0.6)) @ u.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Translation(-(c + u * 0.95 + t * (0.8 if k else -0.6))))
    cut(walls, cuts)
    # buttresses: a sloping block at each corner, leaning out from the wall
    for k in range(6):
        a = k * math.pi / 3; u = Vector((math.cos(a), math.sin(a), 0)); t = Vector((-u.y, u.x, 0))
        p = Vector((CX, CY, 0)) + u * (R - 0.4)
        bm = bmesh.new()
        lo = [p + u * 2.6 + t * 1.8, p + u * 2.6 - t * 1.8, p - u * 0.8 - t * 2.0, p - u * 0.8 + t * 2.0]
        hi = [p + u * 0.6 + t * 1.3, p + u * 0.6 - t * 1.3, p - u * 0.8 - t * 1.5, p - u * 0.8 + t * 1.5]
        A = [bm.verts.new((v.x, v.y, 1.0)) for v in lo]; Bv = [bm.verts.new((v.x, v.y, 7.6)) for v in hi]
        bm.faces.new(list(reversed(A))); bm.faces.new(Bv)
        for i in range(4): bm.faces.new((A[i], A[(i + 1) % 4], Bv[(i + 1) % 4], Bv[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); K._obj(bm, 'buttress', conc, bevel=0.15)
    # the roof: a thick slab with a drip edge, earth heaped on it and turfed, camouflage, the side's disc and broken ring
    prism(hexpts(R + 0.6), hexpts(R + 0.6), 8.0, 8.9, M.cap, bevel=0.15)
    prism(hexpts(R - 0.2), hexpts(R - 2.6), 8.9, 10.2, earth, bevel=0.6)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    rnd = random.Random(3)
    for v in bm.verts:
        x, y, z = v.co; z = max(z, 0.0); n = 1 + 0.05 * math.sin(x * 9 + y * 7) * math.sin(y * 11)
        v.co = Vector((CX + x * (R - 2.0) * n, CY + y * (R - 2.0) * n, 9.6 + z * 1.4 * n))
    for f in bm.faces: f.smooth = True
    K._obj(bm, 'mound', turf, bevel=0)
    K.decal(net_like_camo(), 'pb_camo', (CX, CY, 11.08), (0, 0, 1), 15.0)
    torus(K, (CX, CY, 10.85), 4.2, 0.28, K.mat('pb_ring', '#2c3a1e', 'ground'), seg=48, rseg=8)
    K.cyl((CX, CY, 11.06), 1.8, 0.24, M.blue, 'Z', seg=32, bevel=0.05)
    torus(K, (CX, CY, 11.08), 1.9, 0.12, M.steeld, seg=40, rseg=6)
    for k in range(3):   # the ring is broken by three gaps: little cut-outs of turf
        a = k * 2 * math.pi / 3; K.box((CX + 4.2 * math.cos(a), CY + 4.2 * math.sin(a), 10.95), (0.9, 1.2, 0.5), turf, rz=a, bevel=0.1)
    # tufts of grass on the roof and at the foot, a periscope and a vent pipe through the roof, sandbags by the entrance
    for k in range(26):
        a = rnd.uniform(0, 2 * math.pi); r = rnd.uniform(2.5, R - 1.8)
        x, y = CX + r * math.cos(a), CY + r * math.sin(a); z = 9.6 + 1.4 * max(0.0, 1 - (r / (R - 2.0)) ** 2) ** 0.5
        for j in range(4):
            b = rnd.uniform(0, 6.3); K.rod((x, y, z - 0.1), (x + 0.4 * math.cos(b), y + 0.4 * math.sin(b), z + rnd.uniform(0.4, 0.9)), 0.05, turf2 if j % 2 else turf)
    K.cyl((CX - 2.6, CY + 1.8, 11.4), 0.3, 1.6, M.steeld, 'Z', seg=10); K.box((CX - 2.6, CY + 1.8, 12.3), (0.7, 0.5, 0.4), M.steeld, bevel=0.03)
    K.cyl((CX + 2.2, CY - 2.8, 11.2), 0.35, 1.4, M.steeld, 'Z', seg=10); K.cyl((CX + 2.2, CY - 2.8, 12.0), 0.6, 0.3, M.steeld, 'Z', seg=10, r2=0.3)
    for (x, y, z, rz) in ((CX - 9.6, CY - 3.8, 1.5, 1.1), (CX - 9.0, CY - 5.4, 1.5, 1.1), (CX - 9.3, CY - 4.6, 2.2, 1.1)): sandbag(K, (x, y, z), rz, M.sand)
    return K.objs


def net_like_camo(n=512, seed=8):
    """Camouflage on the turf: soft patches of darker green, dry grass and earth (alpha), no symbols."""
    from PIL import Image, ImageDraw, ImageFilter
    rnd = random.Random(seed); im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for _ in range(70):
        x, y = rnd.uniform(0, n), rnd.uniform(0, n); r = rnd.uniform(n * 0.03, n * 0.09)
        c = rnd.choice([(46, 64, 30, 150), (88, 96, 50, 140), (92, 74, 48, 120), (36, 52, 24, 160)])
        d.polygon([(x + r * math.cos(a) * rnd.uniform(0.6, 1.3), y + r * math.sin(a) * rnd.uniform(0.6, 1.3)) for a in [i * math.pi / 4 for i in range(8)]], fill=c)
    mask = Image.new('L', (n, n), 0); ImageDraw.Draw(mask).ellipse((n * 0.08, n * 0.08, n * 0.92, n * 0.92), fill=255)
    im = im.filter(ImageFilter.GaussianBlur(3)); a = im.getchannel('A'); from PIL import ImageChops; im.putalpha(ImageChops.multiply(a, mask)); return im


DETAIL = {'power25': detail_power25, 'factory25': detail_factory25, 'ftur25': detail_ftur25,
          'allies_power': detail_allies_power, 'allies_barracks': detail_allies_barracks, 'allies_factory': detail_allies_factory,
          'allies_turret': detail_allies_turret, 'allies_pillbox': detail_allies_pillbox}
