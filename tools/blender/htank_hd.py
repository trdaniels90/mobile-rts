"""Soviet Heavy Tank (RA2 build): an original polygon model built to the Red Horizon vehicle art standard
(docs/vehicle-art-template.md) from the approved eight-direction concept (voxels/htank/approved_concept_8dir.png).
The shared module tools/blender/rh_vehicle.py holds the camera, light, materials, finishing and production; this file holds
only the tank's model and its Soviet materials. (tools/blender/htank.py is the older voxel model, kept for the voxel renderer.)

  /tmp/bvenv/bin/python -I tools/blender/htank_hd.py <out> concept [--hi]   the approval views: dir0_e (the concept's
        "facing down-right"), dir3_sw ("facing left", the profile) and dir1_se ("facing down"), each with its shadow layer
  /tmp/bvenv/bin/python -I tools/blender/htank_hd.py <out> preview [--hi]   the 8 directions as well (workflow step 7)

The concept's eight views are the game's eight directions: down-right = facing 0 (east), down = pi/4, down-left = pi/2,
left = 3pi/4 ... (the world is turned 45 degrees on screen).

Size (data.js htank, unchanged): hull 22 game px long and 16 wide = 88 x 64 design units (4 a game px). Against the Medium
Tank (24 x 16, modelled 24.5 x 14.8) it is shorter but wider, a little taller (deck 27 against 26.5, turret roof 39 against 38)
and broader in the turret: heavier without growing its footprint, leaving the Mammoth (24 x 22) clearly larger.
Twin guns: two barrels side by side (y +-5.5) on one mantlet. For approval they are one gun layer; production splits them
into two layers with their own recoil (data.js weapon.stagger: the second fires 0.25 s later) - see docs/NOTES.md.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
from mathutils import Vector, Matrix
import bpy

# ---- Soviet materials: the standard's pbr() with its own colours (index 0 armour, 2 team colour) ------------------------
# Darker, industrial gunmetal grey (cooler and less purple than the Medium Tank's silver), a little rougher; saturated
# Soviet red as the faction colour (index 2, so the team-colour mask still comes from the material).
ARMOUR_RGB = tuple(float(v) for v in os.environ.get('HT_ARMOUR', '0.205,0.21,0.225').split(','))
RED_RGB = tuple(float(v) for v in os.environ.get('HT_RED', '0.50,0.018,0.012').split(','))
RH.MATS[0] = pbr('armour_sov', ARMOUR_RGB, ST['metal'], ST['rough'] + 0.04, brushed=1, edge=ST['edge'], dark=ST['dark'], mottle=ST['mottle'],
                 grain=ST['grain'], ao=ST['ao'], panel=ST['panel'], grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 0.8)
RH.MATS[2] = pbr('team_sov', RED_RGB, 0.35, 0.34, edge=ST['edge'] * 0.8, dark=ST['dark'], mottle=ST['mottle'] * 0.6, grain=ST['grain'] * 0.6,
                 ao=ST['ao'], panel=0.05, grad=ST['grad'] * 0.7, wear=ST['wear'] * 0.7)
TEAM_RGB = RED_RGB

# ---- Hull (design units: x -44..45.5 forward, y -32.3..32.3 with +y the tank's left, z up) -----------------------------
H = Part('hull'); DECK = 27.0; SIDE = 22.5; SKIRT = 11.0; BODY = 24.5
GX0, GZ0, GX1, GZ1 = 19.0, DECK, 42.0, 16.0                 # glacis: deck front edge to the nose (about 31 degrees)
GANG = math.atan2(GZ0 - GZ1, GX1 - GX0)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(-44, 21.5, 8), (-44, BODY, DECK - 1.5), (-43, BODY - 1.0, DECK), (GX0, BODY - 1.0, DECK), (GX0 + 3, BODY, DECK - 1.8),
         (GX1, 21.5, GZ1), (44.5, 19, 11), (43, 19, 5), (-43, 19, 5)]], 0)
H.box((0, 0, 9.0), (84, 38, 8), 1)                                               # dark belly between the tracks

def xsec(x, zb, zt, y0=21.5, y1=31.5, ch=1.8):
    """A cross-section of the side armour at x: inner wall y0, outer face y1, bottom zb, top zt, chamfered top outer edge."""
    return [(x, y0, zb), (x, y1, zb), (x, y1, zt - ch), (x, y1 - ch * 0.9, zt), (x, y0, zt)]
def sponson(stations, mi):
    """Side armour along x stations [(x, zb, zt)], one convex piece between each pair (so curved ends stay curved)."""
    for (a, b) in zip(stations, stations[1:]):
        for s in (1, -1):
            H.hull([(x, s * y, z) for (x, y, z) in xsec(*a) + xsec(*b)], mi)
sponson([(-34, SKIRT, SIDE), (31, SKIRT, SIDE)], 0)                                # the long grey side armour
# The red front fenders: the side armour's ends, curving down over the front of the tracks (the concept's rounded nose).
FEND = [(31, SKIRT, SIDE), (35, SKIRT, 24.4), (38.5, SKIRT, 22.9), (41.5, SKIRT + 0.3, 20.6), (44, SKIRT + 0.8, 17.6), (45.5, SKIRT + 1.6, 14.6)]
sponson(FEND, TEAM_IDX)
# The red rear corner blocks: taller than the side armour, up to the deck, with a heavy chamfer.
for s in (1, -1):
    H.hull([(x, s * y, z) for x in (-44.6, -34) for (y, z) in [(21.0, SKIRT), (31.5, SKIRT), (31.5, DECK - 3.5), (29.0, DECK - 0.6), (21.0, DECK - 0.6)]], TEAM_IDX)
    H.box((-39.3, s * 31.9, 20.5), (7.5, 0.8, 9.5), TEAM_IDX)                      # a raised plate on it
    H.box((-44.9, s * 26.5, 19.5), (0.8, 6.5, 9.5), TEAM_IDX)                      # and on its back

GF = slope_frame(GX0, GZ0, GANG); GL = math.hypot(GX1 - GX0, GZ0 - GZ1)
def grille(F, cx, cy, lx, ly, z=0.0):
    """A recessed vent: a dark well under a thick raised armour frame, dark slats set low in it."""
    H.box((cx, cy, z + 0.3), (lx, ly, 0.4), 7, F=F)
    for dx in (-lx / 2, lx / 2): H.box((cx + dx, cy, z + 1.4), (2.0, ly + 2.0, 2.8), 0, F=F)
    for dy in (-ly / 2, ly / 2): H.box((cx, cy + dy, z + 1.4), (lx + 2.0, 2.0, 2.8), 0, F=F)
    n = max(3, int(lx / 1.6))
    for i in range(n): H.box((cx - lx / 2 + (i + 0.5) * lx / n, cy, z + 0.8), (0.5, ly - 0.1, 0.9), 1, ry=math.radians(30), F=F)

# Glacis: two thick raised plates either side of a centre seam, a heavy nose plate, a driver's hatch, headlights.
for yc in (-10.5, 10.5): H.box((GL * 0.48, yc, 0.9), (GL * 0.8, 17.5, 2.0), 0, F=GF)
H.box((GL * 0.97, 0, 0.6), (GL * 0.12, 38, 1.8), 0, F=GF)
H.cyl((GL * 0.32, 10.5, 2.4), 3.6, 1.6, 0, 'Z', seg=24, F=GF); H.cyl((GL * 0.32, 10.5, 3.2), 2.6, 0.5, 1, 'Z', seg=24, F=GF)   # driver's hatch
H.box((GL * 0.18, 10.5, 2.6), (1.0, 5.0, 1.0), 8, F=GF)                                     # his vision block
for s in (1, -1):
    LF = GF @ Matrix.Translation((GL * 0.74, s * 21.5, 0)) @ Matrix.Rotation(-GANG, 4, 'Y')
    H.box((0, 0, 1.6), (4.2, 4.2, 3.6), 1, F=LF)
    H.box((1.8, 0, 2.3), (1.2, 3.2, 2.6), 6, ry=math.radians(-40), F=LF)
# Side armour: thick raised plates, the red emblem plate in the middle, a ledge of stowage on the upper hull side.
for s in (1, -1):
    for x0, x1 in [(-32.5, -16.5), (12.5, 29.5)]:
        H.box(((x0 + x1) / 2, s * 32.0, (SKIRT + SIDE) / 2 - 0.4), (x1 - x0, 1.2, SIDE - SKIRT - 3.4), 0)
    H.box((-15.0, s * 31.9, (SKIRT + SIDE) / 2), (1.4, 0.9, SIDE - SKIRT - 1.5), 1)          # a dark seam ahead of the emblem plate
    H.hull([(x, s * y, z) for y in (31.0, 32.6) for (x, z) in [(-13.5, SKIRT + 0.6), (9.5, SKIRT + 0.6), (9.5, SIDE - 1.0), (-13.5, SIDE - 1.0)]], TEAM_IDX)
    for x0, x1 in [(-30, -20), (6, 15)]:                                          # boxes on the ledge between the armour and the deck
        H.box(((x0 + x1) / 2, s * 25.8, SIDE + 1.7), (x1 - x0, 3.6, 3.4), 0)
    H.box((25.0, s * 26.2, SIDE + 1.2), (6, 2.6, 2.4), 1)                                     # a towing shackle block
    for x0, x1 in [(-21, -10), (5, 15)]:                                                      # raised deck plates beside the turret ring
        H.box(((x0 + x1) / 2, s * 20.5, DECK + 0.7), (x1 - x0, 6.0, 1.4), 0)
# Engine deck: a raised block at the rear with two big recessed grilles on top (the concept's twin grille boxes).
EZ = DECK + 6.5
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(-44.2, 21.5, DECK - 1), (-44.2, 21.5, EZ - 1.6), (-43, 20.2, EZ), (-24.5, 20.2, EZ),
                                                          (-23.2, 21.5, EZ - 1.6), (-23.2, 21.5, DECK - 1)]], 0)
ET = Matrix.Translation((0, 0, EZ))
grille(ET, -33.8, 10.0, 15.5, 14.5, 0.1); grille(ET, -33.8, -10.0, 15.5, 14.5, 0.1)
H.box((-33.8, 0, EZ + 0.9), (19, 2.6, 1.8), 0)                                               # the ridge between them
for s in (1, -1): H.box((-24.0, s * 10.0, EZ + 0.6), (1.6, 12.0, 1.2), 1)                    # hinges at their front edge
# Rear plate: stowage boxes, exhausts, a tow bar.
for yc in (-12.0, -4.0, 4.0, 12.0):
    H.box((-45.2, yc, 21.5), (1.6, 6.6, 5.6), 0); H.box((-46.1, yc, 21.5), (0.3, 4.6, 1.0), 1)
for s in (1, -1):
    H.cyl((-45.4, s * 17.5, 16.0), 1.7, 3.2, 1, 'X', seg=16); H.cyl((-47.0, s * 17.5, 16.0), 1.1, 0.4, 7, 'X', seg=12)
H.box((-45.0, 0, 9.5), (1.6, 30, 2.4), 1)

# Running gear: wide dark track loops round six road wheels, a raised sprocket (rear) and idler (front).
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
WR, RW = 4.9, [-27.5 + i * 11.0 for i in range(6)]          # road wheels (radius, x)
WZ = WR + 1.1                                                # their centres (above the track's lower run)
ENDS = [(-37.5, 8.4, 4.1), (37.5, 8.4, 4.1)]                 # sprocket and idler (x, z, r)
TT = 1.2                                                     # track thickness
circ = [(x, WZ, WR + TT * 0.5) for x in RW] + [(x, z, r + TT * 0.5) for (x, z, r) in ENDS]
ring = hull2d([(round(x + r * math.cos(t * math.pi / 90), 4), round(z + r * math.sin(t * math.pi / 90), 4)) for (x, z, r) in circ for t in range(180)])
segs = [(ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring))]
per = sum(math.dist(a, b) for a, b in segs); nl = int(per / 2.5); cx_ = sum(p[0] for p in ring) / len(ring); cz_ = sum(p[1] for p in ring) / len(ring)
def along(u):
    for a, b in segs:
        d = math.dist(a, b)
        if u <= d: t = u / d; return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), (b[0] - a[0]) / d, (b[1] - a[1]) / d
        u -= d
    return segs[-1][1], 1, 0
for s in (1, -1):
    yc = s * 24.8
    for i in range(nl):
        (x, z), dx, dz = along(i * per / nl)
        nx, nz = dz, -dx
        if nx * (x - cx_) + nz * (z - cz_) < 0: nx, nz = -nx, -nz
        H.box((x, yc, z), (2.45, 12.4, TT * 2.2), 4, ry=-math.atan2(dz, dx))
        H.box((x + nx * TT * 1.15, yc, z + nz * TT * 1.15), (0.8, 9.0, 0.5), 10, ry=-math.atan2(dz, dx))
    yo = s * 29.4                                            # the wheels' outer face (2 inside the armour's face)
    for x in RW:   # thick dark tyre, bright rim band, dark dished disc with lightening holes, bright hub with bolts
        H.cyl((x, yo - s * 2.4, WZ), WR, 4.8, 3, 'Y', seg=32)
        H.cyl((x, yo + s * 0.2, WZ), WR - 0.8, 1.0, 9, 'Y', seg=32)
        H.cyl((x, yo + s * 0.45, WZ), WR - 1.6, 1.0, WHEEL, 'Y', seg=28)
        for k in range(6):
            a = k * math.pi / 3 + 0.3
            H.cyl((x + 2.45 * math.cos(a), yo + s * 0.98, WZ + 2.45 * math.sin(a)), 0.62, 0.12, 7, 'Y', seg=10)
        H.cyl((x, yo + s * 0.95, WZ), 1.8, 1.0, 9, 'Y', seg=20); H.cyl((x, yo + s * 1.45, WZ), 0.7, 0.5, 1, 'Y', seg=12)
    for (x, z, r) in ENDS:   # sprocket and idler: toothed dark discs with a bright hub
        H.cyl((x, yo - s * 2.4, z), r, 4.8, WHEEL, 'Y', seg=24)
        for k in range(10):
            a = k * math.pi / 5
            H.box((x + (r + 0.3) * math.cos(a), yo - s * 2.4, z + (r + 0.3) * math.sin(a)), (1.0, 3.6, 1.0), 4, ry=-a)
        H.cyl((x, yo + s * 0.2, z), r - 1.0, 0.8, 9, 'Y', seg=24); H.cyl((x, yo + s * 0.7, z), 1.5, 0.8, 1, 'Y', seg=16)
hull = H.finish(0.7)

# The emblem: a gold-edged red Soviet star (an image made here) on the red side plates. Original drawing, no markings
# beyond it (small stencils would be lost at game size).
def emblem_image():
    w = h = 96
    img = bpy.data.images.new('emblem_sov', w, h, alpha=True); px = [0.0] * (w * h * 4)
    def star(k):
        return [(math.cos(math.pi / 2 + i * math.pi / 5) * (k if i % 2 == 0 else k * 0.4), math.sin(math.pi / 2 + i * math.pi / 5) * (k if i % 2 == 0 else k * 0.4)) for i in range(10)]
    def inside(P, u, v):
        ins = False; j = len(P) - 1
        for i in range(len(P)):
            (xi, yi), (xj, yj) = P[i], P[j]
            if (yi > v) != (yj > v) and u < (xj - xi) * (v - yi) / (yj - yi) + xi: ins = not ins
            j = i
        return ins
    outer, inner = star(0.95), star(0.62)
    for y in range(h):
        for x in range(w):
            u, v = (x + 0.5 - w / 2) / (h / 2), (y + 0.5 - h / 2) / (h / 2) + 0.06
            i = (y * w + x) * 4
            if inside(inner, u, v): px[i:i + 4] = [0.62, 0.035, 0.02, 1.0]        # a brighter red than the plate
            elif inside(outer, u, v): px[i:i + 4] = [0.95, 0.66, 0.06, 1.0]       # gold edge
    img.pixels = px
    return img
EMB = emblem_image()
em = bpy.data.materials.new('emblem_sov'); em.use_nodes = True; nt = em.node_tree
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = EMB; tex.interpolation = 'Linear'
bs = nt.nodes['Principled BSDF']; emx = nt.nodes.new('ShaderNodeMix'); emx.data_type = 'RGBA'
emx.inputs['A'].default_value = (*TEAM_RGB, 1)
nt.links.new(tex.outputs['Alpha'], emx.inputs['Factor']); nt.links.new(tex.outputs['Color'], emx.inputs['B']); nt.links.new(emx.outputs['Result'], bs.inputs['Base Color'])
bs.inputs['Roughness'].default_value = 0.4; bs.inputs['Metallic'].default_value = 0.15
gl = nt.nodes.new('ShaderNodeMix'); gl.data_type = 'RGBA'; gl.inputs['A'].default_value = (0, 0, 0, 1)
nt.links.new(tex.outputs['Alpha'], gl.inputs['Factor']); nt.links.new(tex.outputs['Color'], gl.inputs['B'])
nt.links.new(gl.outputs['Result'], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 0.35   # (the star reads at game size)
EMBLEMS = []
for s in (1, -1):
    bpy.ops.mesh.primitive_plane_add(size=1)
    p = bpy.context.active_object; p.name = 'emblem%d' % s
    p.scale = (11.0, 11.0, 1); p.location = (-2.0, s * 32.66, (SKIRT + SIDE) / 2)
    p.rotation_euler = (math.pi / 2, 0, math.pi if s > 0 else 0)
    p.data.materials.append(em); EMBLEMS.append(p)

# ---- Turret (design units, about its pivot; +x forward): broad, low and angular, sloped walls, a wedge front ------------
T = Part('turret'); WALL, ROOF = 4.2, 12.0
base = [(-21.5, 14.5), (-19.5, 18.8), (13.0, 18.8), (23.0, 12.0), (25.5, 8.5)]
foot = [(x * 0.97, y - 1.0) for (x, y) in base]
roof = [(-19.0, 12.0), (-17.0, 15.0), (7.0, 15.0), (16.0, 9.5), (18.5, 6.5)]
T.hull([(x, s * y, z) for s in (1, -1) for (ring_, z) in ((foot, 0), (base, 1.6), (base, WALL), (roof, ROOF)) for (x, y) in ring_], 0)
T.cyl((0, 0, 0.5), 17.5, 1.0, 1, 'Z', seg=40)                                     # the dark turret ring
for s in (1, -1):
    # Red cheek armour: thick faceted slabs on the sloped front corners (the concept's red turret front).
    T.hull([(x, s * y, z) for (x, y, z) in [(12.6, 19.6, 1.8), (23.6, 12.6, 1.8), (26.2, 8.9, 1.8), (13.0, 19.6, WALL + 0.4), (24.0, 12.6, WALL + 0.4),
                                             (26.4, 9.0, WALL + 0.4), (7.0, 15.8, ROOF - 0.3), (16.3, 10.2, ROOF - 0.3), (18.4, 7.6, ROOF - 0.3),
                                             (12.0, 18.6, 1.8), (22.6, 11.6, 1.8), (6.6, 14.8, ROOF - 0.8), (15.6, 9.4, ROOF - 0.8)]], TEAM_IDX)
    # Grey side armour plates on the walls, a vision slit.
    T.hull([(x, s * y, z) for (x, y, z) in [(-14, 19.5, 2.0), (8, 19.5, 2.0), (-14, 19.5, WALL + 0.5), (8, 19.5, WALL + 0.5), (-13.5, 16.0, ROOF - 2.5), (7.0, 16.0, ROOF - 2.5),
                                             (-14, 18.6, 2.0), (8, 18.6, 2.0), (-13.5, 15.2, ROOF - 2.7), (7.0, 15.2, ROOF - 2.7)]], 0)
    T.box((-4, s * 19.7, 3.6), (6.0, 0.6, 1.2), 7)
# The rear bustle: red, wrapping the turret's back, with two stowage boxes on it.
T.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(-22.4, 15.0, 1.4), (-20.3, 19.4, 1.4), (-14.5, 19.4, 1.4), (-22.4, 15.0, WALL + 0.6),
                                                          (-20.3, 19.4, WALL + 0.6), (-14.5, 19.4, WALL + 0.6), (-19.7, 12.6, ROOF + 0.4), (-17.6, 15.6, ROOF + 0.4), (-13.0, 15.6, ROOF + 0.4)]], TEAM_IDX)
for yc in (-7.0, 7.0): T.box((-22.9, yc, 4.5), (1.8, 7.0, 4.6), 0)
# Roof: a large round commander's cupola, two red periscope housings at the front corners, a loader's hatch, a roof plate.
T.box((-2.0, 0, ROOF + 0.4), (22, 22, 0.8), 0)
T.cyl((-3.0, 1.5, ROOF + 1.2), 6.6, 2.2, 0, 'Z', seg=36); T.cyl((-3.0, 1.5, ROOF + 2.5), 5.4, 0.6, 1, 'Z', seg=36)
T.cyl((-3.0, 1.5, ROOF + 2.9), 4.9, 0.8, 0, 'Z', seg=36); T.box((-3.0, 1.5, ROOF + 3.5), (5.5, 0.7, 0.6), 1)
for k in range(5):
    a = k * 2 * math.pi / 5 + 0.4
    T.box((-3.0 + 6.4 * math.cos(a), 1.5 + 6.4 * math.sin(a), ROOF + 1.8), (1.2, 1.6, 1.4), 8, rz=a)    # vision blocks round the cupola
for s in (1, -1):
    T.box((9.5, s * 9.0, ROOF + 1.2), (4.6, 4.2, 2.6), TEAM_IDX); T.box((11.3, s * 9.0, ROOF + 1.9), (1.0, 3.0, 1.1), 8)
T.cyl((-11.5, -8.5, ROOF + 0.6), 2.6, 1.0, 0, 'Z', seg=24); T.cyl((-11.5, -8.5, ROOF + 1.1), 1.8, 0.3, 1, 'Z', seg=20)
T.box((-12.5, 8.5, ROOF + 0.9), (5.0, 4.0, 1.8), 0)                                         # a vent box
for i in range(3): T.box((-14.0 + i * 1.5, 8.5, ROOF + 1.9), (0.5, 3.4, 0.4), 1)
# Antenna at the rear right: a red armoured base, a drum, a mast and a knob.
T.box((-16.5, -10.0, ROOF + 1.2), (4.6, 4.6, 2.6), TEAM_IDX); T.cyl((-16.5, -10.0, ROOF + 3.2), 1.7, 1.8, 1, 'Z', seg=16)
T.cyl((-16.5, -10.0, ROOF + 10.5), 0.62, 13, 9, 'Z', seg=10); T.cyl((-16.5, -10.0, ROOF + 17.2), 1.0, 1.4, 9, 'Z', seg=12)
# Mantlet: one heavy red block across the nose carrying both guns in raised red sleeves.
GZ = 6.4; GY = 5.6
T.hull([(x, y, z) for x in (20.0, 29.0) for (y, z) in [(-12.0, 2.0), (12.0, 2.0), (13.0, 5.8), (11.0, 10.6), (-11.0, 10.6), (-13.0, 5.8)]], TEAM_IDX)
T.hull([(31.0, y * 0.9, GZ + (z - GZ) * 0.85) for (y, z) in [(-11.0, 2.8), (11.0, 2.8), (12.0, 6.0), (10.0, 9.8), (-10.0, 9.8), (-12.0, 6.0)]]
       + [(29.0, y, z) for (y, z) in [(-12.0, 2.0), (12.0, 2.0), (13.0, 5.8), (11.0, 10.6), (-11.0, 10.6), (-13.0, 5.8)]], TEAM_IDX)
for s in (1, -1):
    T.cyl((33.5, s * GY, GZ), 3.5, 5.6, TEAM_IDX, 'X', seg=32)                    # the guns' sleeves
    T.cyl((36.4, s * GY, GZ), 3.0, 0.6, 1, 'X', seg=32)
    T.box((24.0, s * 12.6, 6.2), (6.0, 1.0, 5.4), 1)                              # the mantlet's dark side gap
turret = T.finish(0.6)

# ---- Twin guns (design units, from their root at the sleeves; +x out along them) --------------------------------------
GL_ = 31.0                                                                            # to the muzzle brake's end: tips ~6 game px past the nose
def gun(y):
    B = Part('gun%+d' % int(y))
    B.cyl((4.0, y, 0), 2.6, 8.0, GUN, 'X', seg=40)                                   # thick root section
    B.cyl((8.2, y, 0), 2.75, 0.8, 1, 'X', seg=40)                                     # its dark collar
    B.cyl((16.0, y, 0), 2.2, 16.0, GUN, 'X', seg=40)                                 # the tube
    B.cyl((GL_ - 3.6, y, 0), 2.75, 7.2, GUN, 'X', seg=40)                             # muzzle brake
    for x in (GL_ - 7.2, GL_): B.cyl((x, y, 0), 2.95, 0.6, 1, 'X', seg=40)
    for x in (GL_ - 5.1, GL_ - 3.6, GL_ - 2.1): B.box((x, y, 0), (0.9, 6.0, 1.5), 7)   # ports right through, each side
    B.cyl((GL_ + 0.3, y, 0), 1.5, 0.2, 7, 'X', seg=16)                                # bore
    return B.finish(0.3)
guns = [gun(GY), gun(-GY)]

# ---- Assembly ---------------------------------------------------------------------------------------------------------
RH.rig([hull] + EMBLEMS, [turret], guns, turret_at=(2.0, 0, DECK + 0.6), gun_at=(36.7, 0, GZ))
RH.run([('dir0_e', (0.0, 0.0)), ('dir3_sw', (3 * math.pi / 4, 3 * math.pi / 4)), ('dir1_se', (math.pi / 4, math.pi / 4))],
       prod=dict(n=32, zc=6.0, team_index=TEAM_IDX, glow_index=6))
