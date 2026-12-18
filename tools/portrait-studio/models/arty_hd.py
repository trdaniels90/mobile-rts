"""Allied Artillery, HUD portrait model (Phase 2.3). Offline only: the game's Artillery stays models.js artyModel.

The game's design, detailed: a tracked chassis carrying an open gun mount: a gun deck, a shield in front, a long howitzer
raised for a high shot (about 0.31 radians in the game) with a muzzle brake, the breech and its loading tray behind, and
spades folded up at the rear. Portrait detail: the recoil cylinders and equilibrators, the traverse ring, ammunition racks
and the crew's seats on the deck, a driver's cab at the front, the Allies' blue-grey with cobalt team panels.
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

M = kit.setup('allies')
H = Part('hull')
DECK, YS = 16.0, 21.0
XR, XG, XN = -38.0, 24.0, 40.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(XR, YS - 5.0, 6.0), (XR, YS - 5.0, DECK - 0.6), (XR + 0.6, YS - 6.0, DECK), (XG, YS - 6.0, DECK),
                                                       (XN, YS - 6.0, 9.0), (XN - 2.0, YS - 6.0, 5.0), (XR, YS - 6.0, 5.0)]], M.ARM)
for s in (1, -1):
    H.box(((XR + XN) / 2 - 1.0, s * (YS - 1.4), DECK - 1.2), (XN - XR - 2.0, 8.0, 0.8), M.ARM)                 # track guards
    H.box(((XR + XN) / 2 + 2.0, s * (YS + 2.4), DECK - 3.4), (XN - XR - 14.0, 0.6, 4.6), M.TEAM)              # side skirts (team)
    for x in range(-28, 36, 8): H.cyl((x, s * (YS + 2.75), DECK - 3.4), 0.36, 0.4, M.DK, 'Y', seg=8)
    kit.lamp(H, M, (XN - 3.4, s * 11.0, 13.6), 1, r=1.0)
# the driver's cab at the front left, an armoured box with vision blocks; the engine deck beside it on the right
H.hull([(x, y, z) for (x, z) in [(XG + 2.0, DECK), (XG - 12.0, DECK), (XG - 0.5, DECK + 6.0), (XG - 12.0, DECK + 6.0)] for y in (2.0, YS - 6.0)], M.ARM)
for y in (6.0, 10.5): kit.periscope(H, M, (XG - 1.0, y, DECK + 5.4), 0.0, 2.4)
kit.hatch(H, M, (XG - 7.0, 9.0, DECK + 6.0), 2.8)
kit.grille(H, M, (XG - 5.0, -8.0, DECK + 0.25), 12.0, 10.0, n=7, along='X')
# the gun deck: a raised platform at the rear, the traverse ring, the crew's seats, ammunition racks along the sides
H.box((-18.0, 0, DECK + 1.0), (40.0, 2 * YS - 12.0, 2.0), M.TEAMD)
H.cyl((-12.0, 0, DECK + 2.4), 11.0, 1.2, M.DK, 'Z', seg=40)
for s in (1, -1):
    H.box((-26.0, s * 13.0, DECK + 5.0), (16.0, 3.6, 6.0), M.ARM)
    for k in range(6): H.cyl((-32.0 + k * 2.4, s * 13.0, DECK + 8.2), 0.9, 1.0, M.BRASS, 'Z', seg=10)     # shell bases in the racks
    H.box((-4.0, s * 12.4, DECK + 4.6), (3.0, 3.0, 0.8), M.CANV); H.box((-5.4, s * 12.4, DECK + 6.4), (0.8, 3.0, 3.6), M.CANV)
# the spades at the rear, folded up; tow hooks, tail lights
for s in (1, -1):
    H.hull([(x, s * y, z) for (x, z) in [(XR - 0.5, 5.0), (XR - 0.5, 14.0), (XR - 2.4, 5.0), (XR - 2.4, 14.0)] for y in (9.0, 15.0)], M.GMET)
    H.box((XR - 1.4, s * 12.0, 4.0), (2.0, 6.0, 1.0), M.DK)
    H.box((XR - 0.3, s * 18.0, 13.0), (0.6, 2.4, 1.4), M.REDL)
kit.tracks(H, M, [-28.0 + i * 11.0 for i in range(6)], 4.0, [(-34.4, 7.0, 3.2), (34.0, 7.6, 3.4)], yt=17.0, tw=8.0, rollers=(-17.0, 5.0, 26.0), roller_z=11.4, wheel_face=20.6)
hull = H.finish(0.5)

# ---- the gun mount: the cradle on the ring, the shield (the game's "turret"), the howitzer raised (studio pitch) -----------
T = Part('turret')
for s in (1, -1):
    T.hull([(x, s * y, z) for (x, z) in [(-6.0, 0.0), (6.0, 0.0), (2.0, 9.0), (-2.0, 9.0)] for y in (4.0, 5.6)], M.ARM)   # trunnion cheeks
T.box((0, 0, 1.0), (12.0, 8.0, 2.0), M.ARM)
# the shield: a wide armoured plate in front of the gun, angled back, cut away for the barrel, wings at its sides
SF = Matrix.Translation((9.0, 0, 0)) @ Matrix.Rotation(-0.22, 4, 'Y')
T.hull([tuple(SF @ Vector((dx, y, z))) for dx in (0.0, 0.8) for (y, z) in [(-15.0, 0.0), (15.0, 0.0), (-15.0, 14.0), (15.0, 14.0), (-12.0, 17.0), (12.0, 17.0)]], M.TEAM)
for s in (1, -1):
    T.hull([tuple(SF @ Vector((dx, s * y, z))) for dx in (0.0, 0.8) for (y, z) in [(15.0, 0.0), (15.0, 14.0)]] + [tuple(SF @ Vector((-6.0 + dx, s * 18.0, z))) for dx in (0.0, 0.8) for z in (0.0, 12.0)], M.TEAM)
    for z in (3.0, 12.0): T.cyl(tuple(SF @ Vector((1.0, s * 11.0, z))), 0.45, 0.6, M.DK, 'X', seg=8)
T.box(tuple(SF @ Vector((1.0, 0, 8.6))), (1.0, 7.2, 6.0), M.BLK, ry=-0.22)                                    # the embrasure
T.box(tuple(SF @ Vector((0.4, 0, 17.4))), (1.0, 24.0, 0.8), M.DK, ry=-0.22)
turret = T.finish(0.35)
GA = (2.0, 0.0, 8.0)
B = Part('barrel')
B.box((-4.0, 0, 0), (14.0, 6.0, 6.0), M.GMET)                                                                 # the cradle
for s in (1, -1): B.cyl((2.0, s * 2.6, -3.4), 1.2, 16.0, M.STEEL, 'X', seg=14); B.cyl((10.4, s * 2.6, -3.4), 0.7, 4.0, M.CHROME, 'X', seg=10)   # recoil cylinders
B.box((-13.0, 0, 0.4), (6.0, 7.4, 6.4), M.GMET); B.box((-16.2, 0, 0.4), (0.6, 5.0, 5.0), M.DK)                  # the breech
B.box((-18.0, 0, -1.6), (6.0, 3.0, 0.6), M.STEEL)                                                              # loading tray
B.cyl((9.0, 0, 0), 2.6, 8.0, M.GMET, 'X', seg=24)
B.cyl((34.0, 0, 0), 1.8, 46.0, M.GUN, 'X', seg=24)
B.cyl((58.0, 0, 0), 2.6, 5.0, M.GMET, 'X', seg=20)                                                            # muzzle brake
for k in range(3): B.cyl((56.6 + k * 1.4, 0, 0), 2.9, 0.5, M.BLK, 'X', seg=20)
B.cyl((60.8, 0, 0), 1.4, 0.4, M.BLK, 'X', seg=16)
for s in (1, -1): B.cyl((-2.0, s * 4.6, 3.6), 0.8, 10.0, M.STEEL, 'X', seg=10)                                  # equilibrators
barrel = B.finish(0.3)
RH.rig([hull], [turret], [barrel], turret_at=(-12.0, 0.0, DECK + 3.0), gun_at=GA)
for s in (1, -1): kit.decal_on([hull], kit.star_image('ar_star_%d' % s, faction='allies', ring=True), 'ar_star', (8.0 * RH.DU, s * 40 * RH.DU, (DECK - 3.4) * RH.DU), (0, -s, 0), 4.0, lift=0.15)
RH.run([], prod=None)
