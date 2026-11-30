"""Soviet Heavy Tank (RA2 build): an original polygon model built to the Red Horizon vehicle art standard
(docs/vehicle-art-template.md) from the approved eight-direction concept (voxels/htank/approved_concept_8dir.png).
The shared module tools/blender/rh_vehicle.py holds the camera, light, materials, finishing and production; this file holds
only the tank's model and its Soviet materials. (tools/blender/htank.py is the older voxel model, kept for the voxel renderer.)

  /tmp/bvenv/bin/python -I tools/blender/htank_hd.py <out> concept [--hi]   the approval views: dir0_e (the concept's
        "facing down-right"), dir3_sw ("facing left", the profile) and dir1_se ("facing down"), each with its shadow layer
  /tmp/bvenv/bin/python -I tools/blender/htank_hd.py <out> preview [--hi]   the 8 directions as well (workflow step 7)

The concept's eight views are the game's eight directions: down-right = facing 0 (east), down = pi/4, down-left = pi/2,
left = 3pi/4 ... (the world is turned 45 degrees on screen).

Revision 2 (owner, 2026-11-30): approved and locked (geometry, proportions, materials, faction identity). Revision 1 (the first model, 22 x 16 game px: data.js's size) is in git history and its
renders in tools/blender/reference/htank/stage1/.
Size: the pre-rendered art is drawn at its modelled size; collision, pathfinding and the simulation use data.js (r, speed,
weapon), not the picture, so the hull is modelled larger than data.js's 22 x 16 without any game change: 106 x 64 design
units (26.5 x 16 game px with the side plates), about 8% longer and 7% wider than the Medium Tank as modelled (24.5 x
15.2); the Mammoth (data.js 24 x 22) has to be modelled well above this. Deck 26.5 and turret roof 37.5 (the Medium Tank:
26.5 and 37.7): heavier through length, width, sloped mass and the twin guns, not height.
Twin guns: two barrels side by side (y +-5.6) in two red armoured sleeves with grey armour between. For approval they are
one gun layer; production splits them into two with their own recoil (data.js weapon.stagger) - see docs/NOTES.md.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
from mathutils import Vector, Matrix
import bpy

# ---- Soviet materials: the standard's pbr() with its own colours (index 0 armour, 2 team colour) ------------------------
# Revision 2: darker industrial gunmetal (cool, not purple), more tonal variation (mottle x1.4: the standard's blotching
# and grit scale with it; plate variation 0.16), a little rougher; a deeper, richer Soviet red (index 2: the team mask).
ARMOUR_RGB = tuple(float(v) for v in os.environ.get('HT_ARMOUR', '0.14,0.145,0.16').split(','))
RED_RGB = tuple(float(v) for v in os.environ.get('HT_RED', '0.33,0.011,0.009').split(','))
RH.MATS[0] = pbr('armour_sov', ARMOUR_RGB, ST['metal'], ST['rough'] + 0.05, brushed=1, edge=ST['edge'], dark=ST['dark'], mottle=ST['mottle'] * 1.4,
                 grain=ST['grain'] * 1.2, ao=ST['ao'], panel=0.16, grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 0.75)
RH.MATS[2] = pbr('team_sov', RED_RGB, 0.38, 0.36, edge=ST['edge'] * 0.85, dark=ST['dark'], mottle=ST['mottle'] * 0.8, grain=ST['grain'] * 0.7,
                 ao=ST['ao'], panel=0.07, grad=ST['grad'] * 0.7, wear=ST['wear'] * 0.6)
TEAM_RGB = RED_RGB

# ---- Hull (design units: x -52.5..53.5 forward, y -32.2..32.2 with +y the tank's left, z up) ---------------------------
# Less boxy than revision 1: the side armour's top is a broad slope, the upper hull sides lean in to a narrower deck, a
# two-stage glacis (a long upper slope, a steep lower nose), a sloped rear plate; layered plates on every large face.
H = Part('hull'); DECK = 26.5; SIDE = 23.5; SKIRT = 11.0; YO = 31.0
XR, XF = -50.5, 51.0                                          # the deck's rear and the nose's foot
G1X, G1Z, G2X, G2Z = 20.0, DECK, 40.0, 19.0                   # upper glacis: deck front edge to the break
G3X, G3Z = 50.0, 10.5                                         # lower glacis: the break to the nose
A1 = math.atan2(G1Z - G2Z, G2X - G1X); A2 = math.atan2(G2Z - G3Z, G3X - G2X)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(XR - 2.0, 20.5, 9), (XR, 25.5, SIDE), (XR + 0.5, 21.5, DECK), (G1X, 21.5, DECK), (G1X, 25.5, SIDE + 1.0), (G2X, 21.5, G2Z),
         (G2X - 1, 25.5, SIDE - 1.5), (G3X, 20.0, G3Z), (XF, 19.0, 6), (XR, 19.0, 5)]], 0)
H.box((0, 0, 9.0), (96, 38, 8), 1)                                               # dark belly between the tracks

def xsec(x, zb, zt, y0=21.5, y1=YO, sl=2.6):
    """A cross-section of the side armour at x: inner wall y0, outer face y1 from zb up to zt - sl, then a broad slope
    in to (y1 - sl, zt) (sloped armour, not a box's top edge)."""
    return [(x, y0, zb), (x, y1, zb), (x, y1, zt - sl), (x, y1 - sl * 1.1, zt), (x, y0, zt)]
def sponson(stations, mi):
    """Side armour along x stations [(x, zb, zt)], one convex piece between each pair (so curved ends stay curved)."""
    for (a, b) in zip(stations, stations[1:]):
        for s in (1, -1):
            H.hull([(x, s * y, z) for (x, y, z) in xsec(*a) + xsec(*b)], mi)
sponson([(-41, SKIRT, SIDE), (37, SKIRT, SIDE)], 0)                       # the long grey side armour
# The red front fenders: the side armour's ends, curving down over the front of the tracks.
FEND = [(37, SKIRT, SIDE), (41, SKIRT, SIDE - 0.4), (45, SKIRT + 0.2, SIDE - 1.6), (48.5, SKIRT + 0.6, SIDE - 4.0), (51.5, SKIRT + 1.2, SIDE - 7.0), (53.5, SKIRT + 2.0, SIDE - 9.6)]
for (a, b) in zip(FEND, FEND[1:]):
    for s in (1, -1):
        H.hull([(x, s * y, z) for (x, y, z) in xsec(*a, sl=min(2.6, a[2] - a[1] - 1)) + xsec(*b, sl=min(2.6, b[2] - b[1] - 1))], TEAM_IDX)
# The red rear corner blocks: up to the deck, with a heavy slope on the outside and the back.
for s in (1, -1):
    H.hull([(x, s * y, z) for (x, y, z) in [(-52.5, 21.0, SKIRT), (-52.5, YO - 0.5, SKIRT), (-52.5, YO - 0.5, SIDE - 3.5), (-51.0, YO - 4.5, DECK - 1.0), (-51.0, 21.0, DECK - 1.0),
                                             (-41, 21.0, SKIRT), (-41, YO, SKIRT), (-41, YO, SIDE - 4.0), (-41, YO - 4.9, DECK - 1.0), (-41, 21.0, DECK - 1.0)]], TEAM_IDX)
    H.box((-46.5, s * (YO + 0.3), 15.0), (8.5, 0.8, 6.5), TEAM_IDX)                   # a raised plate on it

def grille(F, cx, cy, lx, ly, z=0.0):
    """A recessed vent: a dark well under a thick raised armour frame, dark slats set low in it."""
    H.box((cx, cy, z + 0.3), (lx, ly, 0.4), 7, F=F)
    for dx in (-lx / 2, lx / 2): H.box((cx + dx, cy, z + 1.4), (2.0, ly + 2.0, 2.8), 0, F=F)
    for dy in (-ly / 2, ly / 2): H.box((cx, cy + dy, z + 1.4), (lx + 2.0, 2.0, 2.8), 0, F=F)
    n = max(3, int(lx / 1.6))
    for i in range(n): H.box((cx - lx / 2 + (i + 0.5) * lx / n, cy, z + 0.8), (0.5, ly - 0.1, 0.9), 1, ry=math.radians(30), F=F)

# Upper glacis: two thick layered plates either side of a centre seam, a driver's hatch; lower glacis: a heavy nose plate,
# headlights at its corners.
F1 = slope_frame(G1X, G1Z, A1); L1 = math.hypot(G2X - G1X, G1Z - G2Z)
F2 = slope_frame(G2X, G2Z, A2); L2 = math.hypot(G3X - G2X, G2Z - G3Z)
for yc in (-10.0, 10.0):
    H.box((L1 * 0.5, yc, 0.9), (L1 * 0.86, 17.0, 1.8), 0, F=F1); H.box((L1 * 0.56, yc, 2.1), (L1 * 0.6, 12.5, 0.9), 0, F=F1)   # two layers
H.cyl((L1 * 0.3, 10.0, 3.0), 3.4, 1.4, 0, 'Z', seg=24, F=F1); H.cyl((L1 * 0.3, 10.0, 3.8), 2.5, 0.4, 1, 'Z', seg=24, F=F1)   # driver's hatch
H.box((L1 * 0.12, 10.0, 2.4), (1.0, 5.0, 1.0), 8, F=F1)
H.box((L2 * 0.5, 0, 0.9), (L2 * 0.8, 34, 1.8), 0, F=F2)
for s in (1, -1):
    LF = F1 @ Matrix.Translation((L1 * 0.82, s * 22.5, 0)) @ Matrix.Rotation(-A1, 4, 'Y')
    H.box((0, 0, 1.6), (4.2, 4.2, 3.6), 1, F=LF)
    H.box((1.8, 0, 2.3), (1.2, 3.2, 2.6), 6, ry=math.radians(-40), F=LF)
# Side armour: layered plates on the face and on its slope, the red emblem plate, a few boxes on the upper hull side.
SLOPE = math.atan2(2.6, 2.6 * 1.1)                                                       # (the side armour's top slope)
for s in (1, -1):
    for x0, x1 in [(-39.5, -16.0), (8.0, 35.5)]:
        H.box(((x0 + x1) / 2, s * (YO + 0.5), (SKIRT + SIDE - 2.6) / 2), (x1 - x0, 1.0, SIDE - 2.6 - SKIRT - 1.8), 0)
        SF = Matrix.Translation(((x0 + x1) / 2, s * (YO - 1.45), SIDE - 1.3)) @ Matrix.Rotation(s * -SLOPE, 4, 'X')
        H.box((0, 0, 0.5), (x1 - x0 - 2, 2.6, 0.9), 0, F=SF)                              # a plate laid on the slope
    H.box((-14.0, s * (YO + 0.3), (SKIRT + SIDE - 2.6) / 2), (1.4, 0.8, SIDE - 2.6 - SKIRT), 1)   # a dark seam ahead of the emblem plate
    H.hull([(x, s * y, z) for y in (YO - 0.4, YO + 1.1) for (x, z) in [(-12.0, SKIRT + 0.4), (6.0, SKIRT + 0.4), (6.0, SIDE - 2.9), (-12.0, SIDE - 2.9)]], TEAM_IDX)
    for x0, x1 in [(-36, -26), (8, 17)]:                                                   # boxes against the upper hull side
        H.box(((x0 + x1) / 2, s * 24.2, SIDE + 1.6), (x1 - x0, 3.0, 3.0), 0)
    for x0, x1 in [(-22, -10), (6, 17)]:                                                   # raised deck plates beside the turret ring
        H.box(((x0 + x1) / 2, s * 18.0, DECK + 0.6), (x1 - x0, 6.0, 1.2), 0)
# Engine deck: a raised block at the rear with sloped sides and two big recessed grilles on top.
EZ = DECK + 6.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(-51.0, 21.5, DECK - 1), (-50.0, 21.5, EZ - 2.4), (-48.6, 17.8, EZ), (-29.4, 17.8, EZ),
                                                          (-27.6, 21.5, EZ - 2.4), (-27.0, 21.5, DECK - 1)]], 0)
ET = Matrix.Translation((0, 0, EZ))
grille(ET, -39.0, 8.6, 16.5, 12.6, 0.1); grille(ET, -39.0, -8.6, 16.5, 12.6, 0.1)
for s in (1, -1): H.box((-28.6, s * 8.6, EZ + 0.6), (1.6, 11.0, 1.2), 1)                    # hinges at their front edge
# Rear plate (sloped): stowage boxes, exhausts, a tow bar.
RA = math.atan2(2.0, DECK - 1 - 9)
for yc in (-12.0, -4.0, 4.0, 12.0):
    H.box((-52.2, yc, 19.0), (1.6, 6.6, 5.6), 0, ry=RA); H.box((-53.1, yc, 19.0), (0.3, 4.6, 1.0), 1, ry=RA)
for s in (1, -1):
    H.cyl((-52.8, s * 17.5, 13.0), 1.7, 3.2, 1, 'X', seg=16); H.cyl((-54.4, s * 17.5, 13.0), 1.1, 0.4, 7, 'X', seg=12)
H.box((-52.6, 0, 8.5), (1.6, 30, 2.4), 1)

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
WR, RW = 5.3, [-31.0 + i * 12.4 for i in range(6)]          # road wheels (radius, x)
WZ = WR + 1.1                                                # their centres (above the track's lower run)
ENDS = [(-43.0, 9.0, 4.3), (43.0, 9.0, 4.3)]                 # sprocket and idler (x, z, r)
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
    yc = s * 24.4
    for i in range(nl):
        (x, z), dx, dz = along(i * per / nl)
        nx, nz = dz, -dx
        if nx * (x - cx_) + nz * (z - cz_) < 0: nx, nz = -nx, -nz
        H.box((x, yc, z), (2.45, 12.4, TT * 2.2), 4, ry=-math.atan2(dz, dx))
        H.box((x + nx * TT * 1.15, yc, z + nz * TT * 1.15), (0.8, 9.0, 0.5), 10, ry=-math.atan2(dz, dx))
    yo = s * 28.9                                            # the wheels' outer face (2 inside the armour's face)
    for x in RW:   # thick dark tyre, bright rim band, dark dished disc with lightening holes, bright hub with bolts
        H.cyl((x, yo - s * 2.4, WZ), WR, 4.8, 3, 'Y', seg=32)
        H.cyl((x, yo + s * 0.2, WZ), WR - 0.8, 1.0, 9, 'Y', seg=32)
        H.cyl((x, yo + s * 0.45, WZ), WR - 1.6, 1.0, WHEEL, 'Y', seg=28)
        for k in range(6):
            a = k * math.pi / 3 + 0.3
            H.cyl((x + 2.65 * math.cos(a), yo + s * 0.98, WZ + 2.65 * math.sin(a)), 0.62, 0.12, 7, 'Y', seg=10)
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
    p.scale = (10.2, 10.2, 1); p.location = (-3.0, s * (YO + 1.16), (SKIRT + SIDE - 2.5) / 2)
    p.rotation_euler = (math.pi / 2, 0, math.pi if s > 0 else 0)
    p.data.materials.append(em); EMBLEMS.append(p)

# ---- Turret (design units, about its pivot; +x forward): long, low and angular, in two sloped tiers ---------------------
# Revision 2: a wedge nose, walls sloping in more steeply in two tiers (a lower tier to MID, a narrower upper tier to the
# roof: layered armour), lower than revision 1.
T = Part('turret'); WALL, MID, ROOF = 2.6, 6.6, 11.0
base = [(-23.5, 15.5), (-21.0, 19.6), (11.0, 19.6), (22.5, 12.5), (26.5, 9.5)]
foot = [(x * 0.97, y - 1.0) for (x, y) in base]
mid = [(-22.0, 13.6), (-19.6, 17.3), (9.0, 17.3), (20.4, 10.9), (24.0, 8.2)]
roof = [(-20.0, 10.6), (-18.0, 13.6), (5.0, 13.6), (14.5, 8.0), (17.0, 6.0)]
T.hull([(x, s * y, z) for s in (1, -1) for (ring_, z) in ((foot, 0), (base, 1.4), (base, WALL), (mid, MID)) for (x, y) in ring_], 0)
T.hull([(x, s * y, z) for s in (1, -1) for (ring_, z) in (([(x - 0.4, y - 0.5) for (x, y) in mid], MID - 0.2), (roof, ROOF)) for (x, y) in ring_], 0)
T.cyl((0, 0, 0.5), 18.0, 1.0, 1, 'Z', seg=40)                                     # the dark turret ring
def out(p, k=0.7):   # a point pushed out from the turret's middle (a plate laid on its face)
    x, y, z = p; d = math.hypot(x, y); return (x + x / d * k, y + y / d * k, z)
for s in (1, -1):
    # Red cheek armour on both tiers' sloped front corners.
    lo = [(x, s * y, z) for (x, y) in base[2:] for z in (1.6, WALL)] + [(x, s * y, MID - 0.3) for (x, y) in mid[2:]]
    T.hull(lo + [out(p) for p in lo], TEAM_IDX)
    up = [(x - 0.4, s * (y - 0.5), MID) for (x, y) in mid[2:]] + [(x, s * y, ROOF - 0.4) for (x, y) in roof[2:]]
    T.hull(up + [out(p, 0.6) for p in up], TEAM_IDX)
    # Grey applique plates on both tiers' sides, a vision slit.
    sd = [(x, s * y, z) for (x, y, z) in [(-15, 19.6, 1.8), (6, 19.6, 1.8), (-15, 19.6, WALL), (6, 19.6, WALL), (-14.5, 17.3, MID - 0.4), (5.5, 17.3, MID - 0.4)]]
    T.hull(sd + [out(p, 0.8) for p in sd], 0)
    su = [(x, s * y, z) for (x, y, z) in [(-14, 16.8, MID + 0.3), (3.5, 16.8, MID + 0.3), (-13.5, 14.2, ROOF - 1.6), (3.0, 14.2, ROOF - 1.6)]]
    T.hull(su + [out(p, 0.7) for p in su], 0)
    T.box((-4, s * 20.2, 2.2), (6.0, 0.6, 1.0), 7)
# The rear bustle: red, wrapping the turret's back over both tiers, with two stowage boxes on it.
T.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(-24.2, 15.8, 1.4), (-21.6, 20.2, 1.4), (-15.0, 20.2, 1.4), (-24.2, 15.8, WALL),
                                                          (-21.6, 20.2, WALL), (-15.0, 20.2, WALL), (-22.6, 13.8, MID), (-20.2, 17.8, MID), (-14.5, 17.8, MID),
                                                          (-20.6, 10.8, ROOF + 0.4), (-18.6, 14.2, ROOF + 0.4), (-13.0, 14.2, ROOF + 0.4)]], TEAM_IDX)
for yc in (-7.0, 7.0): T.box((-24.6, yc, 3.6), (1.8, 7.0, 4.2), 0)
# Roof: a large round commander's cupola, two red periscope housings, a loader's hatch, a vent, a raised roof plate.
T.box((-3.0, 0, ROOF + 0.35), (21, 21, 0.7), 0)
T.cyl((-3.0, 1.5, ROOF + 1.1), 6.4, 2.0, 0, 'Z', seg=36); T.cyl((-3.0, 1.5, ROOF + 2.3), 5.2, 0.6, 1, 'Z', seg=36)
T.cyl((-3.0, 1.5, ROOF + 2.7), 4.7, 0.8, 0, 'Z', seg=36); T.box((-3.0, 1.5, ROOF + 3.3), (5.5, 0.7, 0.6), 1)
for k in range(5):
    a = k * 2 * math.pi / 5 + 0.4
    T.box((-3.0 + 6.2 * math.cos(a), 1.5 + 6.2 * math.sin(a), ROOF + 1.6), (1.2, 1.6, 1.3), 8, rz=a)
for s in (1, -1):
    T.box((8.5, s * 8.6, ROOF + 1.0), (4.4, 4.0, 2.2), TEAM_IDX); T.box((10.3, s * 8.6, ROOF + 1.6), (1.0, 2.8, 1.0), 8)
T.cyl((-12.0, -8.0, ROOF + 0.6), 2.5, 1.0, 0, 'Z', seg=24); T.cyl((-12.0, -8.0, ROOF + 1.1), 1.7, 0.3, 1, 'Z', seg=20)
T.box((-12.5, 8.0, ROOF + 0.9), (5.0, 4.0, 1.8), 0)
for i in range(3): T.box((-14.0 + i * 1.5, 8.0, ROOF + 1.9), (0.5, 3.4, 0.4), 1)
# Antenna at the rear right: a red armoured base, a drum, a mast and a knob.
T.box((-17.0, -9.5, ROOF + 1.1), (4.4, 4.4, 2.4), TEAM_IDX); T.cyl((-17.0, -9.5, ROOF + 3.0), 1.6, 1.8, 1, 'Z', seg=16)
T.cyl((-17.0, -9.5, ROOF + 10.2), 0.6, 13, 9, 'Z', seg=10); T.cyl((-17.0, -9.5, ROOF + 16.9), 1.0, 1.4, 9, 'Z', seg=12)
# Gun assembly (revision 2, as the concept): grey armour across the nose between the cheeks, a dark divider at its middle,
# and two separate red armoured sleeves, one round each gun, with grey armour showing between them.
GZ = 6.0; GY = 6.0
T.hull([(x, y, z) for (x, z) in [(20.0, 1.6), (27.5, 1.6), (27.5, 3.0), (25.6, 9.4), (20.0, 9.4)] for y in (-10.0, 10.0)], 0)
T.box((27.0, 0, 5.4), (2.4, 1.6, 6.0), 1)
oct_ = lambda k: [(math.cos(math.pi / 8 + i * math.pi / 4) * k / math.cos(math.pi / 8), math.sin(math.pi / 8 + i * math.pi / 4) * k / math.cos(math.pi / 8)) for i in range(8)]
for s in (1, -1):
    T.hull([(x, s * GY + dy, GZ + dz) for (x, k) in ((23.0, 3.7), (33.0, 3.5), (35.6, 3.0)) for (dy, dz) in oct_(k)], TEAM_IDX)
    T.cyl((35.9, s * GY, GZ), 2.8, 0.6, 1, 'X', seg=32)                          # the sleeve's dark mouth
    T.box((29.0, s * GY, GZ + 3.6), (5.0, 1.6, 0.6), 0)                          # a grey strap over the sleeve
turret = T.finish(0.6)

# ---- Twin guns (design units, from their root at the sleeves; +x out along them) --------------------------------------
GL_ = 38.0                                                                            # to the muzzle brake's end: tips ~6 game px past the nose
def gun(y):
    B = Part('gun%+d' % int(y))
    B.cyl((4.0, y, 0), 2.6, 8.0, GUN, 'X', seg=40)                                   # thick root section
    B.cyl((8.2, y, 0), 2.75, 0.8, 1, 'X', seg=40)                                     # its dark collar
    B.cyl(((8.0 + GL_ - 7.2) / 2, y, 0), 2.2, GL_ - 15.2, GUN, 'X', seg=40)           # the tube
    B.cyl((GL_ - 3.6, y, 0), 2.75, 7.2, GUN, 'X', seg=40)                             # muzzle brake
    for x in (GL_ - 7.2, GL_): B.cyl((x, y, 0), 2.95, 0.6, 1, 'X', seg=40)
    for x in (GL_ - 5.1, GL_ - 3.6, GL_ - 2.1): B.box((x, y, 0), (0.9, 6.0, 1.5), 7)   # ports right through, each side
    B.cyl((GL_ + 0.3, y, 0), 1.5, 0.2, 7, 'X', seg=16)                                # bore
    return B.finish(0.3)
guns = [gun(GY), gun(-GY)]

# ---- Assembly ---------------------------------------------------------------------------------------------------------
RH.rig([hull] + EMBLEMS, [turret], guns, turret_at=(3.0, 0, DECK + 0.6), gun_at=(36.2, 0, GZ))
# Twin guns, prepared for production (step 9): each barrel hangs from its own pivot (an empty on the gun's pivot, at the
# barrel's own y), so each can recoil along itself on its own (data.js weapon.stagger: the second fires 0.25 s later).
# The shared module's pose() still moves both together (one gun layer) until it is extended for two gun layers.
# TWIN: per barrel, its pivot (design units on the turret) and its muzzle (the brake's end) - for the manifest's muzzles.
TWIN = []
for g, y in zip(guns, (GY, -GY)):
    e = bpy.data.objects.new('gunpivot%+d' % int(y), None); sc.collection.objects.link(e); e.parent = RH.broot
    g.parent = e; TWIN.append(dict(pivot=e, y=y, root=(36.2, y, GZ), muzzle=(36.2 + GL_ + 0.3, y, GZ)))
# Two gun layers for production (the shared module renders every PARTS key starting 'barrel' as its own layer): 'barrel' is
# the right-hand gun (world.js: src.barrel -1, the first shot of a pair), 'barrel2' the left (+1, the follow-up 0.25 s later).
RH.PARTS['barrel'] = [guns[1]]; RH.PARTS['barrel2'] = [guns[0]]
RH.ST['gunshadow'] = 0.26   # (two guns' shadows side by side: a little lighter each than the Medium Tank's one, 0.3)
def twin_recoil(side, k):
    """Slide one barrel (side +1: the tank's left, -1: its right) back k design units along itself (checks only)."""
    for t in TWIN: t['pivot'].location = (-k if (t['y'] > 0) == (side > 0) else 0.0, 0, 0)
if os.environ.get('HT_RECOIL'):   # (a check: e.g. HT_RECOIL=1,4 renders the views with the left barrel back 4 units)
    sd, k = (float(v) for v in os.environ['HT_RECOIL'].split(',')); twin_recoil(sd, k)

# Team colour: everything in index 2 (the Soviet red) and the emblem's red (plate and star) is team colour; the star's
# gold edge is not. The masters are rendered in the Soviets' own red: the game is to use them as they are for the Soviets'
# main colours, and to put other colours in through the mask (see docs/NOTES.md, "Team colour").
def emblem_image_mask():
    w, h = EMB.size; px = list(EMB.pixels); out = [0.0] * (w * h * 4)
    for i in range(0, len(px), 4):
        gold = px[i + 3] > 0.5 and px[i + 1] > 0.3        # (the gold edge: green high; the reds are not)
        v = 0.0 if gold else 1.0; out[i:i + 4] = [v, v, v, 1.0]
    im = bpy.data.images.new('emblem_sov_mask', w, h, alpha=True); im.pixels = out; return im
def emblem_mask(m):
    if m is not em: return None
    if not hasattr(emblem_mask, 'mat'):
        mm = bpy.data.materials.new('emblem_sov_maskmat'); mm.use_nodes = True; nt_ = mm.node_tree; N_ = nt_.nodes; N_.remove(N_['Principled BSDF'])
        tx = N_.new('ShaderNodeTexImage'); tx.image = emblem_image_mask(); tx.interpolation = 'Linear'
        e_ = N_.new('ShaderNodeEmission'); nt_.links.new(tx.outputs['Color'], e_.inputs['Color']); nt_.links.new(e_.outputs[0], N_['Material Output'].inputs['Surface'])
        emblem_mask.mat = mm
    return emblem_mask.mat
RH.run([('dir0_e', (0.0, 0.0)), ('dir3_sw', (3 * math.pi / 4, 3 * math.pi / 4)), ('dir1_se', (math.pi / 4, math.pi / 4))] if RH.MODE == 'concept' else [],
       prod=dict(n=32, zc=6.0, team_index=TEAM_IDX, glow_index=6, emblem_team=emblem_mask))
