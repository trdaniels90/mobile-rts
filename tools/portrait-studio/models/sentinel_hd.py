"""Rebel Sentinel, HUD portrait model (Phase 2.3). Offline only: the game's Sentinel stays models.js (sentinel hull and turret).

The game's design, detailed: a light tracked anti-aircraft escort. A low hull with side skirts and a rear engine deck; a
round turret with a box radar on its back and twin flak barrels raised steeply. Portrait detail: the skirts' hangers and
bolts, the driver's hatch and vision blocks, the radar's grille face and its mount, the guns' cradle and ammunition feed,
flash hiders, a whip aerial, stowage; the Rebels' faded olive with teal panels, weathered and patched.
80 x 52 design units (data.js 20 x 13 px).
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit
from mathutils import Vector, Matrix
import bpy

M = kit.setup('rebels')
H = Part('hull')
DECK, YS = 16.0, 18.0
XR, XG, XN = -38.0, 22.0, 39.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(XR, YS, 6.0), (XR, YS, DECK - 0.6), (XR + 0.6, YS - 0.6, DECK), (XG, YS - 0.6, DECK),
                                                       (XN, YS, 9.0), (XN - 1.0, YS, 5.0), (XR, YS, 5.0)]], M.ARM)
GA_ = math.atan2(DECK - 9.0, XN - XG); GF = Matrix.Translation((XG, 0, DECK)) @ Matrix.Rotation(GA_, 4, 'Y'); GL = math.hypot(XN - XG, DECK - 9.0)
H.box((GL / 2, 0, 0.1), (GL - 1.0, 2 * YS - 4.0, 0.4), M.TEAM, F=GF)                                            # the glacis's teal plate
kit.hatch(H, M, (XG + 4.0, 8.0, DECK - 1.4), 2.8)
for y in (3.0, 13.0): kit.periscope(H, M, (XG - 1.0, y, DECK), 0.0, 2.4)
for s in (1, -1):
    kit.lamp(H, M, (XN - 4.0, s * 13.0, 12.4), 1, r=1.1)
    # side skirts: a long plate on hangers, two odd patches
    H.box(((XR + XN) / 2, s * (YS + 2.6), DECK - 3.2), (XN - XR - 6.0, 0.6, 6.0), M.ARM)
    H.box(((XR + XN) / 2, s * (YS + 1.4), DECK - 0.4), (XN - XR - 4.0, 3.0, 0.6), M.ARM)
    for x in range(-32, 36, 8): H.cyl((x, s * (YS + 2.95), DECK - 1.0), 0.4, 0.4, M.DK, 'Y', seg=8)
    for (x0, w, m) in ((-24.0, 7.0, M.RUST), (12.0, 6.0, M.TEAM)): H.box((x0, s * (YS + 3.0), DECK - 3.6), (w, 0.4, 4.0), m)
# the rear engine deck: raised, two grilles, exhausts, a jerry can rack and the tow cable
H.box((-28.0, 0, DECK + 1.0), (20.0, 2 * YS - 2.0, 2.0), M.ARM)
for y in (-7.0, 7.0): kit.grille(H, M, (-28.0, y, DECK + 2.1), 14.0, 10.0, n=7, along='X')
for s in (1, -1):
    H.cyl((XR - 0.4, s * 11.0, DECK - 3.0), 1.3, 3.0, M.RUST, 'X', seg=14)
    H.box((XR - 0.3, s * 15.0, DECK - 1.4), (0.6, 2.0, 1.2), M.REDL)
for k, y in enumerate((-3.0, 1.0)): kit.jerry(H, M, (XR - 2.4, y, 11.0), rz=math.pi / 2, mi=M.OLD)
H.cyl((-10.0, -(YS + 0.8), DECK + 0.6), 2.4, 1.2, M.STEEL, 'Y', seg=20)
kit.tracks(H, M, [-28.0 + i * 11.2 for i in range(6)], 4.0, [(-34.6, 7.0, 3.2), (34.8, 7.6, 3.4)], yt=16.4, tw=7.6, wheel_face=20.0, spokes=5)
hull = H.finish(0.45)

# ---- the turret: round, the box radar on its back; the twin flak guns on a cradle through its front (raised: studio pitch) ---
T = Part('turret')
T.cyl((0, 0, 1.0), 13.0, 2.0, M.DK, 'Z', seg=40)
T.cyl((0, 0, 5.4), 12.4, 7.0, M.ARM, 'Z', seg=40, r2=11.2)
T.cyl((0, 0, 9.2), 11.2, 0.8, M.TEAM, 'Z', seg=40, r2=10.6)
for k in range(12):
    a = k * math.pi / 6; T.cyl((12.2 * math.cos(a), 12.2 * math.sin(a), 3.0), 0.35, 0.3, M.DK, 'Z', seg=6)
kit.hatch(T, M, (-2.0, 5.0, 9.6), 3.0)
kit.periscope(T, M, (4.0, -5.0, 9.6), 0.0, 2.0)
T.box((8.0, 0, 6.4), (6.0, 9.0, 7.0), M.ARM)                                                                  # the gun's slot housing
# the box radar on its back: a frame, a dark grille face, its mount on the turret's rear
T.box((-12.0, 0, 11.0), (3.0, 3.0, 6.0), M.PARK)
RF = Matrix.Translation((-14.0, 0, 17.0)) @ Matrix.Rotation(-0.25, 4, 'Y')
T.box((0, 0, 0), (2.4, 14.0, 9.0), M.TEAM, F=RF)
T.box((-1.3, 0, 0), (0.3, 12.4, 7.4), M.BLK, F=RF)
for k in range(7): T.box((-1.45, 0, -3.3 + k * 1.1), (0.25, 12.0, 0.35), M.STEEL, F=RF)
T.box((1.4, 0, 0), (0.6, 6.0, 4.0), M.DK, F=RF)
kit.aerial(T, M, (-6.0, 9.0, 9.4), 20.0)
turret = T.finish(0.35)
GA = (8.0, 0.0, 7.4)
B = Part('barrel')
B.box((0, 0, 0), (8.0, 8.6, 5.0), M.GMET)                                                                     # the cradle
for s in (1, -1):
    B.box((-1.0, s * 5.2, 1.0), (5.0, 1.8, 3.4), M.OLD)                                                        # feed boxes
    B.cyl((10.0, s * 2.6, 0.8), 1.4, 12.0, M.GMET, 'X', seg=16)                                                # the barrel jackets
    for k in range(5): B.cyl((5.4 + k * 2.2, s * 2.6, 0.8), 1.5, 0.4, M.BLK, 'X', seg=16)
    B.cyl((22.0, s * 2.6, 0.8), 0.7, 12.0, M.GUN, 'X', seg=12)
    B.cyl((28.6, s * 2.6, 0.8), 1.0, 2.0, M.PARK, 'X', seg=12, r2=0.8)                                        # flash hiders
barrel = B.finish(0.25)
RH.rig([hull], [turret], [barrel], turret_at=(4.0, 0.0, DECK), gun_at=GA)
RH.run([], prod=None)
