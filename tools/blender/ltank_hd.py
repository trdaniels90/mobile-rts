"""Allied Light Tank (RA2 build): an original polygon model built to the Red Horizon vehicle art standard
(docs/vehicle-art-template.md) from the owner's Bradley/Scorpion hybrid concept (voxels/ltank/approved_concept.jpg).
The shared module tools/blender/rh_vehicle.py holds the camera, light, materials, finishing and production; this file holds
only the tank's model and its two extra materials. (tools/blender/ltank.py is the older voxel model, kept for the voxel
renderer.) Not the Medium Tank scaled down: its own hull, turret, gun and running gear, built from nothing here.

  /tmp/bvenv/bin/python -I tools/blender/ltank_hd.py <out> concept [--hi]   dir0_e ("facing down-right"), dir3_sw ("facing
        left", the profile), dir1_se ("facing down") and dir5_nw (from behind), each with its shadow layer
  /tmp/bvenv/bin/python -I tools/blender/ltank_hd.py <out> preview [--hi]   the 8 directions (workflow step 7)
  /tmp/bvenv/bin/python -I tools/blender/ltank_hd.py <out> elev [--hi]      true elevations for inspection (no shadow):
        elev_front, elev_side, elev_rear, elev_top (the camera and its light rig turned together; not a game view)

Stage 1 (2026-11-30): for the owner's visual approval. Nothing here is in the game; no data.js, renderer or approved-tank change.
Revision 1 directionally approved (owner, 2026-11-30); revision 2 (targeted, no redesign): royal-blue plates on both turret
sides and a blue band low on its wedge front, blue strips along the glacis's outer edges, the gun 15% shorter (GLN 46 -> 39),
a slightly darker, rougher armour and less polished gun steel (local to this script). Revision 1's renders:
tools/blender/reference/ltank/stage1/.

Design: a compact reconnaissance tank. Bradley: a boxy hull with flat, near-vertical bolted side armour, a long glacis over
a forward engine (drive sprockets at the front), a raised engine deck with its grilles front right and the driver front
left, a rear ramp door. Scorpion: light, short and low, a small angular two-man turret set well back, a thin autocannon.
Against the Medium Tank (a long, low battle tank: sloped side armour reaching down over seven road wheels, a big central
turret, a heavy long gun): the running gear is fully exposed (five big road wheels, return rollers, the track's top run),
the turret sits behind the middle and is small and low with tall optics on it, the gun is half as thick, the hull is
shorter and relatively taller and wider (a box, not a wedge).

Size (design units, 4 a game px): 77 x 52 (19.25 x 13 game px; the Medium Tank as modelled is 98 x 61, so 79% of its
length, 85% of its width: a light vehicle is relatively wider). Deck 24 (the Medium Tank 26.5); turret roof 32.4 (38.3).
The pictures are drawn at their modelled size; collision and the simulation use data.js (r 8), which is not changed.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
from mathutils import Vector, Matrix, Quaternion
import bpy

# ---- Two materials the Medium Tank does not have (appended: indices 13 and 14) -----------------------------------------
OLIVE = len(RH.MATS); RH.MATS.append(pbr('olive', (0.12, 0.13, 0.048), 0.0, 0.82, mottle=ST['mottle'] * 1.3, grain=ST['grain'] * 1.4,
                                           ao=ST['ao'], panel=0.1, edge=ST['edge'] * 0.25, dark=ST['dark'] * 0.6))   # canvas stowage
LENS = len(RH.MATS); RH.MATS.append(pbr('lens', (0.02, 0.09, 0.42), 0.2, 0.08, ao=0, emit=(0.18, 0.5, 1.0)))   # blue optics (not team colour)
# Revision 2 (owner): a slightly darker, less polished industrial finish, local to this vehicle (the shared module's MATS
# are replaced in this script's own list only; the approved tanks render from their own scripts): armour about 17% darker and a
# little rougher with the edge highlights kept, the gun steel less mirror-like. LT_ARMOUR (linear RGB) for tuning.
ARMOUR_RGB = tuple(float(v) for v in os.environ.get('LT_ARMOUR', '0.32,0.312,0.39').split(','))
RH.MATS[0] = pbr('armour_lt', ARMOUR_RGB, ST['metal'] - 0.04, ST['rough'] + 0.05, brushed=1, edge=ST['edge'] * 0.92, dark=ST['dark'], mottle=ST['mottle'] * 1.1,
                 grain=ST['grain'], ao=ST['ao'], panel=ST['panel'] * 1.15, grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 0.85)
RH.MATS[GUN] = pbr('gun_lt', (0.6, 0.61, 0.65), 0.85, 0.32, edge=ST['edge'] * 0.55, mottle=ST['mottle'] * 0.6, grain=ST['grain'] * 0.6, ao=ST['ao'] * 0.65)

# ---- Hull (design units: x -38.4..38.8 forward, y -26..26 with +y the tank's left, z up) -------------------------------
H = Part('hull'); DECK = 24.0; SIDE = 22.4; BOT = 13.2; YS = 25.5           # roof, side armour's top edge, its bottom, its face
GX0, GX1 = 14.0, 34.0                                                       # the glacis: from the roof's front edge to the nose
gz = lambda x: DECK - (x - GX0) * 0.5                                       # (about 27 degrees, long: the engine is under it)
GANG = math.atan2(DECK - gz(GX1), GX1 - GX0); GL = math.hypot(GX1 - GX0, DECK - gz(GX1))
# The upper hull: a box over the tracks with near-vertical sides (a little chamfer at the roof), a long glacis in front.
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(-37.4, YS, BOT), (-37.8, YS, SIDE), (-37.3, YS - 1.7, DECK), (GX0, YS - 1.7, DECK), (GX0, YS, SIDE), (GX1, YS, gz(GX1) - 1.0),
         (GX1, YS - 1.7, gz(GX1)), (GX1, YS, BOT)]], 0)
# The nose: a steeper upper plate below the glacis, then the lower plate back under the sprockets.
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(GX1, YS - 1.7, gz(GX1)), (GX1, YS, gz(GX1) - 1.0), (38.6, YS - 1.5, 10.8), (38.8, YS - 2.0, 9.2), (GX1, YS, BOT - 1.0), (35.0, 16.0, 4.6)]], 0)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(-35.5, 15.8, 4.6), (-37.4, 15.8, BOT), (35.0, 15.8, 4.6), (35.5, 15.8, BOT)]], 1)   # dark belly
GF = slope_frame(GX0, DECK, GANG)                                           # (on the glacis: local x down it, z out of it)
NA = math.atan2(gz(GX1) - 10.8, 38.6 - GX1); NF = slope_frame(GX1, gz(GX1), NA); NL = math.hypot(38.6 - GX1, gz(GX1) - 10.8)

def grille(F, cx, cy, lx, ly, z=0.0):
    """A recessed vent: a dark well under a thick raised armour frame, close-set slats in it."""
    H.box((cx, cy, z + 0.3), (lx, ly, 0.4), 7, F=F)
    for dx in (-lx / 2, lx / 2): H.box((cx + dx, cy, z + 1.2), (1.6, ly + 1.6, 2.4), 0, F=F)
    for dy in (-ly / 2, ly / 2): H.box((cx, cy + dy, z + 1.2), (lx + 1.6, 1.6, 2.4), 0, F=F)
    n = max(3, int(lx / 1.25))   # (louvres: armour-grey slats tilted to catch the light, so the vent reads as a grille)
    for i in range(n): H.box((cx - lx / 2 + (i + 0.5) * lx / n, cy, z + 1.0), (0.7, ly - 0.1, 1.1), 0, ry=math.radians(38), F=F)
def bolts(pts, mi=0, axis='Y', r=0.42):
    for p in pts: H.cyl(p, r, 0.7, mi, axis, seg=8)

# Forward engine compartment (front right, Bradley-style): a raised engine deck with a big grille, carried down the glacis
# as a raised intake plate with a second grille; the driver's hatch and periscopes front left; access panels between.
H.hull([(x, y, z) for (x, y, z) in [(1.0, -2.5, DECK - 0.2), (1.0, -22.6, DECK - 0.2), (2.4, -2.5, DECK + 2.4), (2.4, -21.4, DECK + 2.4),
                                    (GX0 - 0.5, -2.5, DECK + 2.4), (GX0 - 0.5, -21.4, DECK + 2.4), (GX0 + 1.0, -2.5, DECK - 0.2), (GX0 + 1.0, -22.6, DECK - 0.2)]], 0)
grille(Matrix.Translation((0, 0, DECK + 2.4)), 7.6, -12.0, 9.0, 14.0, -0.1)
H.box((GL * 0.42, -11.9, 0.9), (GL * 0.62, 18.2, 1.8), 0, F=GF)              # raised intake plate on the glacis (right)
grille(GF @ Matrix.Translation((0, 0, 1.8)), GL * 0.42, -12.0, GL * 0.42, 14.0, -0.1)
H.box((GL * 0.5, 11.4, 0.7), (GL * 0.86, 19.2, 1.4), 0, F=GF)               # the driver's side plate (left)
for s_ in (1, -1):                                                          # revision 2: royal-blue armour strips along the glacis's outer edges
    H.box((GL * 0.5, s_ * 22.45, 1.0), (GL * 0.94, 2.5, 2.0), TEAM_IDX, F=GF)
    for i in range(4): H.cyl((GL * 0.14 + i * GL * 0.24, s_ * 22.45, 2.05), 0.42, 0.5, TEAM_IDX, 'Z', seg=8, F=GF)
DH = GF @ Matrix.Translation((GL * 0.22, 12.0, 1.4)) @ Matrix.Rotation(-GANG, 4, 'Y')   # (level again, on the plate)
H.cyl((0, 0, 0.7), 3.6, 1.4, 0, 'Z', seg=24, F=DH); H.cyl((0, 0, 1.5), 2.6, 0.4, 1, 'Z', seg=24, F=DH)   # driver's hatch
for k in range(3): H.box((-4.6, -2.4 + k * 2.4, 1.0), (1.2, 1.8, 1.6), 8, F=DH)                       # his periscopes
H.box((GL * 0.62, 11.5, 2.0), (3.0, 4.5, 1.0), 0, F=GF); H.box((GL * 0.62, 11.5, 2.6), (1.6, 2.6, 0.4), 1, F=GF)   # an access lid
H.box((GL * 0.95, 0, 0.6), (GL * 0.1, 46, 1.2), 0, F=GF)                    # the glacis's thick lower edge
for i in range(6):                                                          # a bolt row down the centre seam
    for y in (-1.4, 1.4): H.cyl((GL * 0.08 + i * GL * 0.16, y, 1.5), 0.42, 0.6, 0, 'Z', seg=8, F=GF)
# Nose: a plate on the upper nose, headlights in armoured housings with brush guards at its corners, two tow hooks below.
H.box((NL * 0.5, 0, 0.6), (NL * 0.8, 34.0, 1.2), 0, F=NF)
for s in (1, -1):
    LF = NF @ Matrix.Translation((NL * 0.45, s * 19.2, 0.9)) @ Matrix.Rotation(-NA, 4, 'Y')
    H.box((0, 0, 1.4), (4.8, 5.4, 3.4), 1, F=LF)                            # the lamp's housing
    H.box((2.2, 0, 1.6), (1.0, 4.0, 2.6), 6, F=LF)                          # its warm lens, facing forward
    for dz in (0.4, 2.8): H.box((3.4, 0, dz), (0.5, 5.8, 0.5), 1, F=LF)      # brush guard bars
    for dy in (-2.9, 2.9): H.box((3.4, dy, 1.6), (0.5, 0.5, 3.2), 1, F=LF)
    hy = s * 9.5                                                            # tow hooks: a block and an open hook
    H.box((37.4, hy, 7.2), (2.4, 3.4, 2.0), 1); H.cyl((39.0, hy, 6.6), 1.2, 1.0, 9, 'Y', seg=14); H.box((38.6, hy, 7.6), (1.0, 1.0, 0.8), 7)
# Side armour: bolted applique plates (Bradley), the royal-blue emblem plate amidships, blue plates wrapping the rear corners,
# louvres for the engine on the right side at the front; olive kit bags strapped along the rear of each side.
for s in (1, -1):
    yo = s * (YS + 0.45)
    for x0, x1 in [(-30.5, -13.5), (11.0, 22.5) if s < 0 else (11.0, 28.5)]:
        H.box(((x0 + x1) / 2, yo, (BOT + SIDE) / 2), (x1 - x0, 0.9, SIDE - BOT - 1.0), 0)
        bolts([(x, s * (YS + 0.95), z) for x in [x0 + 1.2 + i * (x1 - x0 - 2.4) / max(1, round((x1 - x0) / 3.2)) for i in range(round((x1 - x0) / 3.2) + 1)]
               for z in (BOT + 1.2, SIDE - 1.2)])
    H.box((-12.4, yo, (BOT + SIDE) / 2), (1.0, 1.0, SIDE - BOT), 1)            # dark seams round the emblem plate
    H.box((10.2, yo, (BOT + SIDE) / 2), (1.0, 1.0, SIDE - BOT), 1)
    H.box((-1.1, s * (YS + 0.55), (BOT + SIDE) / 2), (21.6, 1.1, SIDE - BOT - 0.6), TEAM_IDX)   # the blue emblem plate
    bolts([(x, s * (YS + 1.15), z) for x in (-11.0, -1.1, 8.8) for z in (BOT + 1.0, SIDE - 1.0)], TEAM_IDX)
    H.hull([(x, s * y, z) for (x, y, z) in [(-38.4, 17.5, BOT + 0.4), (-38.4, 17.5, SIDE - 0.2), (-38.4, YS + 0.8, BOT + 0.4), (-38.4, YS + 0.8, SIDE - 0.2),
                                            (-31.6, YS + 0.8, BOT + 0.4), (-31.6, YS + 0.8, SIDE - 0.2), (-31.6, YS, BOT + 0.4), (-31.6, YS, SIDE - 0.2)]], TEAM_IDX)   # rear corner
    H.hull([(x, s * y, z) for (x, y, z) in [(29.2, YS, BOT + 0.4), (29.2, YS + 1.0, BOT + 0.4), (29.2, YS, SIDE - 0.4), (29.2, YS + 1.0, SIDE - 0.4),
                                            (GX1 + 0.6, YS, BOT + 0.4), (GX1 + 0.6, YS + 1.0, BOT + 0.4), (GX1 - 0.6, YS, gz(GX1) - 1.4), (GX1 - 0.6, YS + 1.0, gz(GX1) - 1.4)]], TEAM_IDX)   # blue front corner
    for x in (-27.5, -19.5):                                                 # kit bags: olive rolls high on the side, strapped
        H.cyl((x, s * (YS + 2.5), SIDE - 2.7), 2.7, 7.4, OLIVE, 'X', seg=20, r2=2.45)
        for dx in (-2.1, 2.1): H.cyl((x + dx, s * (YS + 2.5), SIDE - 2.7), 2.85, 0.6, 1, 'X', seg=20)
    H.box((-23.5, s * (YS + 1.2), SIDE - 0.4), (17.5, 1.2, 0.8), 1)          # the bags' rail
H.box((26.8, -(YS + 0.5), (BOT + SIDE) / 2), (8.2, 1.0, SIDE - BOT - 1.6), 7)   # engine louvres (right side, front)
for i in range(5): H.box((23.6 + i * 1.6, -(YS + 0.9), (BOT + SIDE) / 2), (0.5, 0.8, SIDE - BOT - 2.2), 0, rz=math.radians(25))
# Roof: raised plates round the turret ring, a big rear cargo hatch with hinges, periscopes, a stowage rack at the back.
for s in (1, -1): H.box((-9.0, s * 19.6, DECK + 0.5), (24.0, 6.4, 1.0), 0)
H.box((-30.0, 0, DECK + 0.45), (11.0, 16.0, 0.9), 0); H.box((-30.0, 0, DECK + 1.0), (8.6, 13.6, 0.3), 1)
for y in (-5.0, 5.0): H.cyl((-35.6, y, DECK + 0.9), 0.8, 3.6, 1, 'Y', seg=12)
H.box((-26.0, 0, DECK + 1.3), (0.6, 4.0, 0.6), 9)
for s in (1, -1):                                                           # stowage boxes along the rear roof's edges
    H.box((-27.5, s * 20.2, DECK + 1.5), (15.0, 5.6, 3.0), 0); H.box((-27.5, s * 20.2, DECK + 3.1), (13.6, 4.4, 0.3), 1)
    for x in (-33.0, -22.0): H.box((x, s * 23.05, DECK + 1.9), (1.2, 0.3, 0.9), 9)    # their latches
    H.box((-36.4, s * 20.2, DECK + 0.6), (1.8, 2.4, 1.2), 8)
# Spare track links across the upper nose plate (a light vehicle's field kit).
for i in range(7): H.box((NL * 0.42, -9.0 + i * 3.0, 1.5), (NL * 0.55, 2.6, 1.0), 4, F=NF); H.box((NL * 0.42, -9.0 + i * 3.0, 2.1), (NL * 0.2, 1.6, 0.4), 10, F=NF)
# Rear: the troop ramp (a raised door with a seam round it, a vision block, handles), blue tail corners, tail lights, a pintle.
RZ0, RZ1 = 5.5, 21.0
H.box((-38.2, 0, (RZ0 + RZ1) / 2), (0.9, 23.0, RZ1 - RZ0), 0)
H.box((-38.75, 0, (RZ0 + RZ1) / 2), (0.3, 18.6, RZ1 - RZ0 - 3.0), 1)          # (the door's seam: a dark frame)
H.box((-39.0, 0, (RZ0 + RZ1) / 2), (0.5, 17.6, RZ1 - RZ0 - 4.0), 0)           # the door itself
H.box((-39.4, 4.5, RZ1 - 4.5), (0.5, 3.0, 2.0), 8)
for y in (-5.5, 5.5): H.box((-39.5, y, (RZ0 + RZ1) / 2), (0.6, 2.6, 0.6), 9)
for s in (1, -1):
    H.box((-38.6, s * 15.8, 18.5), (0.8, 2.4, 3.0), 7); H.box((-39.0, s * 15.8, 19.2), (0.3, 1.6, 1.0), 6)   # tail lights
    H.box((-38.9, s * 15.8, 10.5), (1.4, 3.0, 4.0), 0)                       # stowage bins either side of the ramp
H.box((-38.9, 0, 4.4), (2.0, 3.0, 1.6), 1); H.cyl((-40.0, 0, 4.4), 1.0, 1.2, 9, 'Y', seg=14)                   # pintle

# Running gear, fully exposed (the Medium Tank's armour covers its wheels' tops; this one shows them all): five big road
# wheels, two return rollers under the track's top run, the drive sprocket at the front (the engine is there), the idler at
# the back, a continuous track of links with grousers.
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
WR, RW = 5.0, [-23.0 + i * 11.5 for i in range(5)]           # road wheels (radius, x)
WZ = WR + 1.0
ENDS = [(-32.2, 7.6, 3.4), (31.6, 8.6, 3.6)]                  # idler (rear) and drive sprocket (front): x, z, r
TT, YT, TW = 1.1, 20.6, 9.2                                   # track thickness, its middle (y), width
circ = [(x, WZ, WR + TT * 0.5) for x in RW] + [(x, z, r + TT * 0.5) for (x, z, r) in ENDS]
ring = hull2d([(round(x + r * math.cos(t * math.pi / 90), 4), round(z + r * math.sin(t * math.pi / 90), 4)) for (x, z, r) in circ for t in range(180)])
segs = [(ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring))]
per = sum(math.dist(a, b) for a, b in segs); nl = int(per / 2.3); cx_ = sum(p[0] for p in ring) / len(ring); cz_ = sum(p[1] for p in ring) / len(ring)
def along(u):
    for a, b in segs:
        d = math.dist(a, b)
        if u <= d: t = u / d; return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), (b[0] - a[0]) / d, (b[1] - a[1]) / d
        u -= d
    return segs[-1][1], 1, 0
for s in (1, -1):
    yc = s * YT
    for i in range(nl):
        (x, z), dx, dz = along(i * per / nl)
        nx, nz = dz, -dx
        if nx * (x - cx_) + nz * (z - cz_) < 0: nx, nz = -nx, -nz
        H.box((x, yc, z), (2.2, TW, TT * 2.0), 4, ry=-math.atan2(dz, dx))
        H.box((x + nx * TT * 1.05, yc, z + nz * TT * 1.05), (0.7, TW * 0.7, 0.45), 10, ry=-math.atan2(dz, dx))
    yo = s * 24.9                                             # the wheels' outer face (just inside the hull's side)
    for x in RW:   # dark tyre, bright rim band, dark dished disc with six lightening holes, bright hub with a dark cap
        H.cyl((x, yo - s * 2.2, WZ), WR, 4.4, 3, 'Y', seg=32)
        H.cyl((x, yo + s * 0.15, WZ), WR - 0.75, 0.9, 9, 'Y', seg=32)
        H.cyl((x, yo + s * 0.4, WZ), WR - 1.5, 0.9, WHEEL, 'Y', seg=28)
        for k in range(6):
            a = k * math.pi / 3 + 0.3
            H.cyl((x + 2.45 * math.cos(a), yo + s * 0.88, WZ + 2.45 * math.sin(a)), 0.6, 0.12, 7, 'Y', seg=10)
        H.cyl((x, yo + s * 0.85, WZ), 1.6, 0.9, 9, 'Y', seg=20); H.cyl((x, yo + s * 1.35, WZ), 0.65, 0.5, 1, 'Y', seg=12)
    for x in (-17.2, 5.8):                                    # return rollers under the top run
        H.cyl((x, s * (YT + 1.2), 11.1), 1.4, 3.0, WHEEL, 'Y', seg=16); H.cyl((x, s * (YT + 2.8), 11.1), 0.6, 0.4, 9, 'Y', seg=10)
    for (x, z, r) in ENDS:                                    # idler and sprocket: toothed dark discs, a bright hub
        H.cyl((x, yo - s * 2.2, z), r, 4.4, WHEEL, 'Y', seg=24)
        for k in range(10):
            a = k * math.pi / 5
            H.box((x + (r + 0.25) * math.cos(a), yo - s * 2.2, z + (r + 0.25) * math.sin(a)), (0.9, 3.2, 0.9), 4, ry=-a)
        H.cyl((x, yo + s * 0.15, z), r - 0.9, 0.7, 9, 'Y', seg=24); H.cyl((x, yo + s * 0.6, z), 1.3, 0.7, 1, 'Y', seg=16)
hull = H.finish(0.55)

# The emblem: the Allies' white winged star (an image made here, original; the Medium Tank's design language) on the blue plate.
def emblem_image():
    w, h = 200, 60
    img = bpy.data.images.new('emblem_lt', w, h, alpha=True); px = [0.0] * (w * h * 4)
    star = [(math.cos(math.pi / 2 + i * math.pi / 5) * (1 if i % 2 == 0 else 0.42), math.sin(math.pi / 2 + i * math.pi / 5) * (1 if i % 2 == 0 else 0.42)) for i in range(10)]
    def in_star(u, v):
        ins = False; j = 9
        for i in range(10):
            (xi, yi), (xj, yj) = star[i], star[j]
            if (yi > v) != (yj > v) and u < (xj - xi) * (v - yi) / (yj - yi) + xi: ins = not ins
            j = i
        return ins
    for y in range(h):
        for x in range(w):
            u, v = (x + 0.5 - w / 2) / (h / 2), (y + 0.5 - h / 2) / (h / 2)
            au = abs(u)
            wing = any(1.3 < au < x1 and v0 < v - (au - 1.3) * 0.12 < v0 + 0.24 for (x1, v0) in ((3.1, 0.3), (2.75, -0.02), (2.35, -0.34)))
            if in_star(u / 0.92, v / 0.92) or wing:
                i = (y * w + x) * 4; px[i:i + 4] = [0.92, 0.93, 0.95, 1.0]
    img.pixels = px
    return img
EMB = emblem_image()
em = bpy.data.materials.new('emblem_lt'); em.use_nodes = True; nt = em.node_tree
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = EMB; tex.interpolation = 'Linear'
bs = nt.nodes['Principled BSDF']; emx = nt.nodes.new('ShaderNodeMix'); emx.data_type = 'RGBA'
emx.inputs['A'].default_value = (*TEAM_RGB, 1); emx.inputs['B'].default_value = (0.95, 0.96, 1.0, 1)
nt.links.new(tex.outputs['Alpha'], emx.inputs['Factor']); nt.links.new(emx.outputs['Result'], bs.inputs['Base Color'])
bs.inputs['Roughness'].default_value = 0.35; bs.inputs['Metallic'].default_value = 0.0
nt.links.new(emx.outputs['Result'], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 0.25
EMBLEMS = []
for s in (1, -1):
    bpy.ops.mesh.primitive_plane_add(size=1)
    p = bpy.context.active_object; p.name = 'emblem%d' % s
    p.scale = (19.6, 5.9, 1); p.location = (-1.1, s * (YS + 1.13), (BOT + SIDE) / 2)
    p.rotation_euler = (math.pi / 2, 0, math.pi if s > 0 else 0)
    p.data.materials.append(em); EMBLEMS.append(p)

# ---- Turret (design units, about its pivot; +x forward): small, low and angular, set well back ----------------------
# A two-man reconnaissance turret: a faceted wedge front, near-vertical sides, a flat roof carrying tall sights with blue
# optics (the main sight box on the left of the roof, the commander's sight on the right), a side-mounted sensor pod on the
# left wall, smoke dischargers on the front corners, a rear stowage basket with an olive roll, the antenna at the rear right.
T = Part('turret'); WALL, ROOF = 2.2, 8.0
base = [(-13.0, 11.0), (-11.4, 13.4), (4.6, 13.4), (10.6, 9.6), (13.6, 5.2)]
foot = [(x * 0.96, y - 0.9) for (x, y) in base]
roof = [(-11.8, 9.8), (-10.4, 11.9), (3.2, 11.9), (8.2, 8.0), (10.6, 4.4)]
T.hull([(x, s * y, z) for s in (1, -1) for (r_, z) in ((foot, 0), (base, 1.2), (base, WALL), (roof, ROOF)) for (x, y) in r_], 0)
T.cyl((0, 0, 0.4), 12.0, 0.8, 1, 'Z', seg=36)                              # the dark turret ring
def out(p, k=0.6):
    x, y, z = p; d = math.hypot(x, y); return (x + x / d * k, y + y / d * k, z)
for s in (1, -1):
    fr = [(x, s * y, z) for (x, y) in base[2:] for z in (1.6, WALL)] + [(x, s * y, ROOF - 0.5) for (x, y) in roof[2:]]
    T.hull(fr + [out(p) for p in fr], 0)                                     # faceted cheek plates on the wedge front
    sd = [(x, s * y, z) for (x, y, z) in [(-10.5, 13.4, 1.8), (3.5, 13.4, 1.8), (-10.0, 12.0, ROOF - 0.8), (2.8, 12.0, ROOF - 0.8)]]
    T.hull(sd + [out(p, 0.7) for p in sd], TEAM_IDX)                         # side applique: royal blue (revision 2)
    lo_ = [(x, s * y, 1.6) for (x, y) in base[2:]] + [(bx + (rx - bx) * 0.31, s * (by + (ry - by) * 0.31), 4.0) for (bx, by), (rx, ry) in zip(base[2:], roof[2:])]
    T.hull(lo_ + [out(p, 0.75) for p in lo_], TEAM_IDX)                      # a blue band low on the wedge front (revision 2)
    T.box((-3.5, s * 14.1, 4.0), (5.0, 0.5, 0.9), 7)                         # a vision slit
for s in (1, -1):
    for k in range(3):
        Fd = Matrix.Translation((8.6 - k * 1.6, s * (9.8 + k * 1.1), ROOF + 0.9)) @ Matrix.Rotation(s * 0.6, 4, 'Z') @ Matrix.Rotation(-0.5, 4, 'Y')
        T.cyl((1.4, 0, 0), 0.72, 2.8, 1, 'X', seg=12, F=Fd); T.cyl((2.85, 0, 0), 0.5, 0.1, 7, 'X', seg=10, F=Fd)
    T.box((8.2, s * 10.6, ROOF + 0.3), (3.6, 4.4, 0.6), 1)
# Rear: a stowage basket (dark frame) with an olive roll in it.
T.box((-14.6, 0, 1.8), (3.6, 20.0, 0.6), 1)
for y in (-9.6, -3.2, 3.2, 9.6): T.box((-16.2, y, 3.6), (0.5, 0.5, 4.2), 1)
T.box((-16.2, 0, 5.5), (0.5, 19.8, 0.5), 1)
T.cyl((-14.6, 0, 3.7), 1.9, 17.0, OLIVE, 'Y', seg=20, r2=1.8)
# Roof: the main sight (a tall armoured box with two blue lenses forward), the commander's sight on a round base (one lens),
# a hatch, a vent.
T.box((-1.2, 5.6, ROOF + 0.4), (14.0, 9.4, 0.8), 0)                       # (a raised roof plate under the sight)
T.hull([(x, y, z) for (x, y, z) in [(x, y, ROOF + 0.6) for x in (-4.5, 4.0) for y in (2.0, 9.5)] + [(x, y, ROOF + 5.2) for x in (-4.0, 3.0) for y in (2.4, 9.1)]
        + [(x, y, ROOF + 6.0) for x in (-3.4, 2.2) for y in (3.0, 8.5)]], 0)       # the main sight box
T.box((3.5, 5.75, ROOF + 4.6), (1.6, 7.4, 1.0), 0)                          # its armoured hood over the lenses
for y in (4.0, 7.5):
    T.box((3.55, y, ROOF + 3.0), (1.0, 2.6, 2.2), 1); T.box((3.95, y, ROOF + 3.0), (0.4, 2.0, 1.6), LENS)
T.box((-1.0, 5.75, ROOF + 6.15), (3.0, 3.0, 0.4), 1)
T.cyl((-3.5, -6.0, ROOF + 0.6), 2.8, 1.2, 0, 'Z', seg=24); T.cyl((-3.5, -6.0, ROOF + 1.6), 1.3, 1.2, 1, 'Z', seg=14)
T.box((-3.4, -6.0, ROOF + 3.3), (4.2, 4.0, 2.6), 0)                         # the commander's sight head
T.box((-1.2, -6.0, ROOF + 3.4), (0.4, 2.4, 1.6), LENS)
T.box((-3.4, -6.0, ROOF + 4.75), (3.8, 3.6, 0.3), 1)
T.cyl((-8.5, 2.0, ROOF + 0.4), 2.4, 0.8, 0, 'Z', seg=22); T.cyl((-8.5, 2.0, ROOF + 0.9), 1.7, 0.3, 1, 'Z', seg=20)   # a hatch
T.box((-7.0, -6.0, ROOF + 0.3), (3.0, 3.6, 0.5), 7)
for i in range(3): T.box((-8.0 + i * 1.0, -6.0, ROOF + 0.55), (0.4, 3.4, 0.4), 1)
# The side pod on the left wall: an armoured box on two arms, its blue lens forward, a blue plate on its side.
T.box((-3.0, 14.6, 4.6), (2.0, 2.2, 1.0), 1); T.box((1.5, 14.6, 4.6), (2.0, 2.2, 1.0), 1)
T.hull([(x, y, z) for x in (-7.0, 5.0) for y in (15.4, 19.2) for z in (2.4, 7.0)] + [(6.0, y, z) for y in (15.8, 18.8) for z in (2.9, 6.5)], 0)
T.box((6.3, 17.3, 4.7), (0.6, 2.4, 2.4), 1); T.box((6.6, 17.3, 4.7), (0.3, 1.8, 1.8), LENS)
T.box((-1.0, 19.45, 4.7), (11.0, 0.5, 4.0), TEAM_IDX)
# Mantlet: a small faceted block at the nose, the gun's sleeve and the coaxial machine gun beside it.
GZ = 4.4
T.hull([(x, y, z) for (x, k) in ((11.0, 1.0), (15.2, 1.0), (16.4, 0.8)) for (y, z) in [(-4.2 * k, GZ - 2.6 * k), (4.2 * k, GZ - 2.6 * k), (4.6 * k, GZ + 2.4 * k), (-4.6 * k, GZ + 2.4 * k)]], 0)
T.cyl((17.6, 0, GZ), 1.85, 2.6, 1, 'X', seg=28)
T.cyl((17.8, 3.2, GZ - 0.6), 0.45, 3.4, 1, 'X', seg=10)
T.box((15.2, -3.0, GZ + 2.2), (2.0, 1.6, 1.0), 1)                           # a small searchlight-style sight on the mantlet
T.box((16.25, -3.0, GZ + 2.2), (0.2, 1.2, 0.7), LENS)
# Antenna at the rear right.
T.box((-10.0, -8.6, ROOF + 0.7), (2.6, 2.6, 1.4), 0); T.cyl((-10.0, -8.6, ROOF + 1.9), 1.0, 1.2, 1, 'Z', seg=12)
T.cyl((-10.0, -8.6, ROOF + 9.0), 0.4, 13.0, 9, 'Z', seg=8); T.cyl((-10.0, -8.6, ROOF + 15.6), 0.75, 1.0, 9, 'Z', seg=10)
turret = T.finish(0.45)
TSX, TSY = 1.12, 1.06                                                       # (the turret drawn a little larger than designed)
turret.scale = (TSX, TSY, 1.0)

# ---- Gun (design units, from its root at the sleeve; +x out along it): a thin autocannon with a modest muzzle brake -----
GLN = 39.0                                                                  # (revision 2: 15% shorter)
B = Part('barrel')
B.cyl((3.0, 0, 0), 1.55, 6.0, GUN, 'X', seg=32)                             # root section (recoil sleeve)
B.cyl((6.2, 0, 0), 1.75, 0.6, 1, 'X', seg=32)
B.cyl(((6.0 + GLN - 4.0) / 2, 0, 0), 1.2, GLN - 10.0, GUN, 'X', seg=32)     # the long thin tube
B.cyl((GLN * 0.55, 0, 0), 1.4, 1.2, 1, 'X', seg=32)                         # a dark clamp mid-way
B.cyl((GLN - 2.0, 0, 0), 1.65, 4.0, GUN, 'X', seg=32)                       # muzzle brake (modest)
for x in (GLN - 4.0, GLN): B.cyl((x, 0, 0), 1.8, 0.4, 1, 'X', seg=32)
for x in (GLN - 2.6, GLN - 1.2): B.box((x, 0, 0), (0.7, 3.8, 0.9), 7)        # two ports, right through
B.cyl((GLN + 0.25, 0, 0), 0.75, 0.2, 7, 'X', seg=12)
barrel = B.finish(0.25)

# ---- Assembly ---------------------------------------------------------------------------------------------------------
TURRET_AT = (-9.0, 0, DECK + 0.4)                                           # well behind the middle (the hull is -38.4..38.8)
RH.rig([hull] + EMBLEMS, [turret], [barrel], turret_at=TURRET_AT, gun_at=(18.9 * TSX, 0, GZ))
def emblem_mask(m):   # the emblem's blue is team colour, its white star is not (as the Medium Tank)
    if m is not em: return None
    if not hasattr(emblem_mask, 'mat'):
        mm = bpy.data.materials.new('emblem_lt_mask'); mm.use_nodes = True; nt_ = mm.node_tree; N_ = nt_.nodes; N_.remove(N_['Principled BSDF'])
        tx = N_.new('ShaderNodeTexImage'); tx.image = EMB; tx.interpolation = 'Linear'
        inv = N_.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; nt_.links.new(tx.outputs['Alpha'], inv.inputs[1])
        e_ = N_.new('ShaderNodeEmission'); nt_.links.new(inv.outputs[0], e_.inputs['Color']); nt_.links.new(e_.outputs[0], N_['Material Output'].inputs['Surface'])
        emblem_mask.mat = mm
    return emblem_mask.mat

CONCEPT = [('dir0_e', (0.0, 0.0)), ('dir3_sw', (3 * math.pi / 4, 3 * math.pi / 4)), ('dir1_se', (math.pi / 4, math.pi / 4)),
           ('dir5_nw', (5 * math.pi / 4, 5 * math.pi / 4))]
RH.run(CONCEPT if RH.MODE == 'concept' else [], prod=dict(n=32, zc=5.0, team_index=TEAM_IDX, glow_index=6, emblem_team=emblem_mask))

# ---- Elevations for inspection (not game views): the camera and its whole light rig turned together ----------------
if RH.MODE == 'elev':
    piv = bpy.data.objects.new('elevpivot', None); RH.sc.collection.objects.link(piv); piv.rotation_mode = 'QUATERNION'
    for o in [RH.cam] + RH.LIGHTS: o.parent = piv
    right = Vector((1, 1, 0)).normalized(); E0 = RH.ELEV   # (the template camera's elevation: 30 degrees since V12 Phase 1C)
    def tilt(elev):   # turn the rig about the camera's right axis so the camera looks down at `elev`
        for sgn in (1, -1):
            q = Quaternion(right, sgn * (elev - E0)); look = q @ RH.cam.location.normalized()
            if abs(look.z - math.sin(elev)) < 1e-3: piv.rotation_quaternion = q; return
    for nm, elev, face in [('elev_side', 0.0, 3 * math.pi / 4), ('elev_front', 0.0, math.pi / 4), ('elev_rear', 0.0, 5 * math.pi / 4),
                           ('elev_top', math.radians(89.9), -math.pi / 4)]:
        tilt(elev); RH.pose(face); bpy.context.view_layer.update()
        RH.render(os.path.join(RH.OUT, nm + '.png'), RH.S, RH.S)
    print('rendered elevations into', RH.OUT)
