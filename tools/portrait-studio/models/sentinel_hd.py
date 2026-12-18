"""Rebel Sentinel, HUD portrait model (Phase 2.3, detailed in Phase 2.4). Offline only.

(Note, Phase 2.4: this portrait follows the tracked anti-aircraft escort of the Phase 2.3 proof, models.js sentinelHull /
sentinelTurret, which the game now keeps unused; the Rebels' Sentinel in the game is the six-wheeled gun truck sentinelRbHull /
sentinelRbTurret. See sentinel_truck_hd.py for a proof of that design.)

The design, detailed: a light tracked anti-aircraft escort. A low hull with side skirts and a rear engine deck; a round turret
with a box radar on its back and twin flak barrels raised steeply.

Phase 2.4 (owner: "improve turret construction, hull detailing and mechanical components"): the turret built up from a cast
ring base, a faceted welded upper ring with seams and lifting eyes, cheek armour plates either side of the gun slot, the
guns' trunnion plates and elevation rams, ammunition feed chutes from side boxes, the gunner's sight; the radar on a proper
yoke and arm with a back cabinet, cables and a framed grille face. The hull: a glacis of bolted plates with seams, the
driver's hatch and vision blocks, headlights in guards, tow hooks, segmented skirts on hanger brackets with one replacement
plate, fender stowage boxes and tools, louvred engine deck, mufflers with heat shields, return rollers, mud. Rebels' faded
olive and teal, weathered and patched.
80 x 52 design units (data.js 20 x 13 px).
"""
import math, os, sys, random
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
import kit
from mathutils import Vector, Matrix
import bpy

M = kit.setup('rebels')
def add(name, *a, **k):
    RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1
MUD = add('mud_sn', (0.075, 0.058, 0.04), 0.0, 0.95, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2.4, ao=ST['ao'], panel=0.2)
PRIMER = add('primer_sn', (0.2, 0.055, 0.035), 0.15, 0.72, edge=ST['edge'] * 0.7, mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 1.5, ao=ST['ao'], panel=0.1, wear=ST['wear'] * 1.2)
RH.MATS[M.WHEEL] = pbr('wheel_sn', (0.085, 0.085, 0.06), 0.35, 0.6, edge=ST['edge'] * 0.7, mottle=ST['mottle'] * 1.4, grain=ST['grain'] * 1.3, ao=ST['ao'], wear=ST['wear'])
RH.MATS[M.RIM] = pbr('rim_sn', (0.26, 0.26, 0.25), 0.7, 0.45, edge=ST['edge'] * 0.7, grain=ST['grain'], ao=ST['ao'] * 0.8)
RH.MATS[M.TRACK] = pbr('track_sn', (0.075, 0.064, 0.052), 0.3, 0.7, edge=ST['edge'] * 0.3, dark=ST['dark'], mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 1.8, ao=ST['ao'])   # worn, rusty links
RH.MATS[M.STEEL] = pbr('steel_sn', (0.16, 0.145, 0.13), 0.55, 0.5, edge=ST['edge'] * 0.45, grain=ST['grain'], ao=ST['ao'] * 0.8)
g = random.Random(6)

H = Part('hull')
DECK, YS = 16.0, 18.0
XR, XG, XN = -38.0, 20.0, 39.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(XR, YS, 6.0), (XR, YS, DECK - 2.4), (XR + 0.6, YS - 1.8, DECK), (XG, YS - 1.8, DECK),
                                                       (XN - 1.6, YS - 1.2, 9.4), (XN, YS - 1.4, 8.0), (XN - 1.0, YS, 5.0), (XR, YS, 5.0), (XG, YS, DECK - 2.4)]], M.ARM)
GA_ = math.atan2(DECK - 9.0, XN - XG); GF = Matrix.Translation((XG, 0, DECK)) @ Matrix.Rotation(GA_, 4, 'Y'); GL = math.hypot(XN - XG, DECK - 9.0)
H.box((GL / 2, 0, 0.1), (GL - 1.6, 2 * YS - 6.0, 0.4), M.TEAM, F=GF)                                            # the glacis's teal plate
for u in (GL * 0.36, GL * 0.7): H.box((u, 0, 0.32), (0.25, 2 * YS - 6.2, 0.12), M.BLK, F=GF)                       # its plate seams
for u in (1.6, GL * 0.36 - 0.8, GL * 0.36 + 0.8, GL * 0.7 - 0.8, GL * 0.7 + 0.8, GL - 1.6):
    for v in range(-12, 14, 4): H.cyl((u, v, 0.45), 0.3, 0.3, M.DK, 'Z', seg=6, F=GF)
kit.hatch(H, M, (XG + 4.0, 8.0, DECK - 1.0), 2.8)
for y in (3.2, 13.0): kit.periscope(H, M, (XG + 0.4, y, DECK - 0.2), 0.0, 2.4)
H.box((XG + 9.0, -7.0, DECK - 2.4), (6.0, 7.0, 0.6), PRIMER, ry=GA_)                                               # a primer-red replacement plate
for s in (1, -1):
    kit.lamp(H, M, (XN - 3.4, s * 12.4, 11.8), 1, r=1.15)
    for dy in (-1.6, 1.6): kit.rod(H, (XN - 4.8, s * 12.4 + dy, 10.4), (XN - 1.4, s * 12.4 + dy, 12.4), 0.2, M.PARK, seg=6)
    kit.rod(H, (XN - 1.4, s * 12.4 - 1.8, 12.4), (XN - 1.4, s * 12.4 + 1.8, 12.4), 0.2, M.PARK, seg=6)
    H.box((XN + 0.4, s * 7.0, 6.6), (2.0, 1.6, 2.8), M.DK); H.cyl((XN + 1.2, s * 7.0, 6.6), 0.9, 2.2, M.GMET, 'Y', seg=12)   # tow hooks
    # side skirts: segmented plates on hanger brackets, one a replacement (rust); the fender over them
    H.box(((XR + XN) / 2, s * (YS + 1.5), DECK - 0.5), (XN - XR - 4.0, 3.2, 0.6), M.ARM)
    H.box(((XR + XN) / 2, s * (YS + 3.0), DECK - 0.9), (XN - XR - 4.0, 0.3, 1.2), M.DK)
    for i, x0 in enumerate(range(-34, 34, 11)):
        m = M.RUST if i == 3 else M.ARM
        H.box((x0 + 5.0, s * (YS + 3.2), DECK - 4.4), (10.4, 0.6, 6.4), m, rx=s * 0.03)
        for x in (x0 + 1.2, x0 + 8.8):
            H.box((x, s * (YS + 2.9), DECK - 1.6), (1.0, 0.8, 1.6), M.DK)
            H.cyl((x, s * (YS + 3.6), DECK - 2.2), 0.36, 0.4, M.CHROME, 'Y', seg=8)
        H.box((x0 + 5.0, s * (YS + 3.55), DECK - 7.3), (10.4, 0.12, 0.8), MUD)
    for (x0, w) in ((14.0, 5.0),): H.box((x0, s * (YS + 3.6), DECK - 4.4), (w, 0.3, 3.4), M.TEAM)                 # a teal patch
    # fender stowage boxes
    kit.toolbox(H, M, (-24.0, s * (YS + 1.2), DECK + 1.6), (9.0, 3.0, 3.6), M.OLD)
H.box((4.0, YS + 1.4, DECK + 0.5), (12.0, 0.6, 0.6), M.STEEL)                                                     # a pick and a shovel on the left fender
kit.rod(H, (-4.0, YS + 1.6, DECK + 0.7), (10.0, YS + 1.6, DECK + 0.7), 0.35, M.WOOD); H.box((11.6, YS + 1.6, DECK + 0.7), (2.6, 2.4, 0.3), M.GREY)
for x in (-2.0, 8.0): H.box((x, YS + 1.6, DECK + 0.9), (0.8, 1.2, 1.0), M.DK)
# the rear engine deck: raised, two louvred grilles, mufflers with heat shields, jerry cans, the tow cable
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(-17.0, YS - 2.6, DECK), (XR + 0.6, YS - 2.6, DECK), (XR + 0.6, YS - 2.6, DECK + 1.6), (-18.0, YS - 2.6, DECK + 2.4)]], M.ARM)
for y in (-7.0, 7.0):
    H.box((-27.0, y, DECK + 2.0), (15.0, 11.0, 0.6), M.DK)
    kit.grille(H, M, (-27.0, y, DECK + 2.2), 14.0, 10.0, n=9, along='X')
H.box((-21.0, 0, DECK + 2.6), (3.0, 2.0, 0.8), M.DK)                                                              # the filler cap
for s in (1, -1):
    H.cyl((XR - 1.2, s * 10.0, DECK - 3.0), 1.8, 6.0, M.RUST, 'Y', seg=16)                                       # mufflers across the back
    H.cyl((XR - 1.2, s * 10.0, DECK - 3.0), 2.2, 3.4, M.GREY, 'Y', seg=16)
    H.cyl((XR - 1.2, s * 13.4, DECK - 3.0), 0.8, 1.4, M.BLK, 'Y', seg=10)
    H.box((XR - 0.3, s * 15.6, DECK - 1.0), (0.6, 2.0, 1.2), M.REDL)
for k, y in enumerate((-4.0, 0.4)): kit.jerry(H, M, (XR - 2.4, y, 10.0), rz=math.pi / 2, mi=M.OLD if k else M.RUST)
H.box((XR - 2.2, -1.8, 13.2), (1.0, 9.0, 0.5), M.STRAP)
CAB = [(-12.0 + 22.0 * k / 12, -(YS - 2.4) + 0.3 * math.sin(k * 1.3), DECK + 0.6 + 0.2 * math.cos(k)) for k in range(13)]
for a, b in zip(CAB, CAB[1:]): kit.rod(H, a, b, 0.5, M.STEEL, seg=8)
for s in (1, -1):
    for k in range(10): H.box((g.uniform(XR + 2, XN - 4), s * (YS + 0.1), g.uniform(6.0, 8.0)), (g.uniform(2.0, 5.0), 0.2, g.uniform(0.8, 1.8)), MUD)
kit.tracks(H, M, [-28.0 + i * 11.2 for i in range(6)], 4.0, [(-34.6, 7.0, 3.2), (34.8, 7.6, 3.4)], yt=16.4, tw=7.6, rollers=(-22.0, -2.0, 18.0), roller_z=11.4,
           wheel_face=20.0, spokes=5, bright_rim=False)
hull = H.finish(0.45)

# ---- the turret: a cast ring base, a faceted welded upper ring, cheek plates, the radar on a yoke at its back -------------
T = Part('turret')
T.cyl((0, 0, 0.8), 13.2, 1.6, M.DK, 'Z', seg=48)                                                                # the turret ring
T.cyl((0, 0, 3.8), 12.8, 4.4, M.ARM, 'Z', seg=48, r2=12.2)                                                       # cast base
n = 10
T.hull([(r * math.cos(2 * math.pi * (k + 0.5) / n), r * math.sin(2 * math.pi * (k + 0.5) / n), z) for k in range(n) for (r, z) in ((12.2, 6.0), (11.0, 10.4))], M.ARM)   # welded upper ring
for k in range(n):   # its vertical weld seams
    a = 2 * math.pi * k / n; p = lambda r, z: (r * math.cos(a), r * math.sin(a), z)
    if abs(math.cos(a)) < 0.92 or math.cos(a) < 0: kit.weld(T, M, p(12.1, 6.2), p(11.05, 10.2), r=0.2, step=0.6, seed=k)
T.cyl((0, 0, 10.6), 10.8, 0.5, M.TEAM, 'Z', seg=40)                                                              # teal roof
for k in range(16):
    a = k * math.pi / 8; T.cyl((12.6 * math.cos(a), 12.6 * math.sin(a), 5.7), 0.34, 0.3, M.DK, 'Z', seg=6)
for s in (1, -1): T.box((-2.0, s * 12.0, 8.0), (3.0, 1.2, 2.0), M.STEEL); T.cyl((-2.0, s * 12.6, 9.4), 0.8, 0.5, M.STEEL, 'Y', seg=10)   # lifting eyes
kit.hatch(T, M, (-3.0, 5.0, 10.8), 3.0)
kit.periscope(T, M, (3.5, -5.0, 10.8), 0.0, 2.0)
T.box((6.0, -8.4, 11.6), (3.4, 2.4, 2.4), M.DK); T.box((7.8, -8.4, 11.8), (0.2, 1.8, 1.4), M.GLASS)                # the gunner's sight
# the gun slot: cheek armour plates either side, the trunnion plates inside
for s in (1, -1):
    T.hull([(x, s * y, z) for (x, y, z) in [(5.0, 5.2, 4.0), (13.2, 5.0, 4.0), (13.0, 5.0, 9.6), (5.0, 5.2, 11.0), (5.0, 9.2, 4.0), (10.6, 9.0, 4.0), (5.0, 9.0, 10.6), (10.0, 8.4, 9.4)]], M.ARM)
    T.box((9.0, s * 9.4, 7.0), (5.0, 0.4, 4.6), M.TEAM if s > 0 else M.OLD)
    kit.bolts(T, M, [(x, s * 9.7, z) for x in (7.0, 11.0) for z in (5.2, 8.8)], 'Y', 0.3)
T.box((8.0, 0, 3.8), (8.0, 10.2, 1.4), M.DK)
# the radar on its back: a cabinet, a yoke and arm, the framed grille face, cables
T.box((-11.8, 0, 9.0), (5.0, 9.0, 7.0), M.OLD); kit.grille(T, M, (-14.35, 0, 9.0), 0.4, 6.0, n=5, along='Y', F=Matrix.Translation((-14.35, 0, 9.0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((14.35, 0, -9.0)))
T.box((-11.8, 0, 12.7), (5.4, 9.4, 0.4), M.DK)
T.cyl((-12.0, 0, 14.4), 1.2, 3.6, M.PARK, 'Z', seg=14); T.cyl((-12.0, 0, 16.4), 2.2, 1.0, M.GMET, 'Z', seg=18)        # the turning post
for s in (1, -1): T.box((-12.0, s * 7.6, 19.4), (2.0, 0.8, 6.8), M.PARK); T.box((-12.0, s * 3.8, 16.6), (2.0, 8.4, 0.8), M.PARK)   # the yoke
RF = Matrix.Translation((-12.6, 0, 21.0)) @ Matrix.Rotation(-0.25, 4, 'Y')
T.box((0, 0, 0), (2.0, 14.0, 9.6), M.TEAM, F=RF)                                                                # the radar face
T.box((-1.2, 0, 0), (0.4, 14.6, 10.2), M.DK, F=RF)                                                             # its frame
T.box((1.15, 0, 0), (0.3, 12.4, 8.0), M.BLK, F=RF)
for k in range(8): T.box((1.3, 0, -3.5 + k * 1.0), (0.25, 12.0, 0.32), M.STEEL, F=RF)
for y in (-6.6, 6.6): T.box((1.3, y, 0), (0.4, 0.6, 9.4), M.DK, F=RF)
T.box((-1.8, 0, 0), (1.4, 6.0, 4.0), M.DK, F=RF)                                                               # the drive box behind it
for s in (1, -1): T.cyl((-12.0, s * 7.6, 21.0), 1.0, 1.4, M.GMET, 'Y', seg=12)                                    # the trunnions
kit.rod(T, (-10.0, 3.0, 12.8), (-12.0, 1.6, 18.6), 0.4, M.RUB, seg=8); kit.rod(T, (-10.4, -3.0, 12.8), (-12.6, -1.2, 18.0), 0.35, M.RUB, seg=8)   # cables
kit.aerial(T, M, (-4.0, 9.4, 10.6), 20.0)
T.box((-14.6, 0, 5.4), (1.0, 10.0, 0.6), M.STEEL)                                                               # a grab rail
turret = T.finish(0.35)
GA = (9.0, 0.0, 7.4)
B = Part('barrel')
B.box((0, 0, 0), (8.0, 9.0, 5.0), M.GMET)                                                                     # the cradle
for s in (1, -1):
    B.cyl((0, s * 4.8, 0), 1.6, 1.2, M.DK, 'Y', seg=14)                                                         # trunnions
    B.box((-1.2, s * 6.4, 1.8), (4.6, 2.0, 3.4), M.OLD); B.box((-1.2, s * 6.4, 3.6), (4.8, 2.2, 0.3), M.DK)     # feed boxes
    kit.rod(B, (1.0, s * 5.4, 2.6), (3.6, s * 3.2, 1.6), 0.55, M.PARK, seg=8)                                   # feed chutes
    B.cyl((10.0, s * 2.6, 0.8), 1.4, 12.0, M.GMET, 'X', seg=16)                                                # the barrel jackets
    for k in range(6): B.cyl((5.0 + k * 2.0, s * 2.6, 0.8), 1.55, 0.35, M.BLK, 'X', seg=16)
    B.cyl((22.0, s * 2.6, 0.8), 0.72, 12.0, M.GUN, 'X', seg=14)
    B.cyl((28.6, s * 2.6, 0.8), 1.05, 2.4, M.PARK, 'X', seg=14, r2=0.8)                                        # flash hiders
    for k in range(4): B.box((28.6, s * 2.6 + 0.8 * math.cos(k * 1.57), 0.8 + 0.8 * math.sin(k * 1.57)), (2.0, 0.3, 0.3), M.BLK, rx=k * 1.57)
B.box((4.0, 0, -1.6), (2.0, 3.0, 2.0), M.DK); kit.rod(B, (3.0, 0, -2.2), (-3.0, 0, -4.6), 0.6, M.CHROME, seg=10)    # the elevation ram
barrel = B.finish(0.25)
RH.rig([hull], [turret], [barrel], turret_at=(4.0, 0.0, DECK), gun_at=GA)
RH.run([], prod=None)
