"""Allied Tank Destroyer, HUD portrait model (Phase 2.3). Offline only: the game's Tank Destroyer stays models.js
tdHull/tdTurret.

The game's design, detailed: a low tracked hull carrying a fixed, sloped armoured casemate with a long high-velocity gun and
no turret (the whole vehicle turns to aim). The casemate's front and sides lean in as it rises to a flat roof; a commander's
hatch, a sight block, a heavy gun mantlet, the long gun thicker at the breech end with a muzzle brake; an aerial at the
back; the engine grille at the rear of the deck, a tool box, track guards, the glacis lit lighter, lights at the front. The
Allies' finish: the approved Light Tank's blue-grey armour, cobalt team panels. 88 x 60 design units (data.js 22 x 15 px).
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
DECK, YS, BOT = 17.0, 25.0, 9.0
XR, XG, XN = -42.0, 26.0, 44.0                   # the rear plate, the glacis's top edge, the nose
gz = lambda x: DECK - (x - XG) * (DECK - 9.0) / (XN - XG)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(XR, YS - 6.0, BOT), (XR, YS - 6.0, DECK - 0.6), (XR + 0.6, YS - 7.0, DECK), (XG, YS - 7.0, DECK),
                                                       (XN, YS - 7.0, 9.0), (XN - 2.0, YS - 7.0, 5.0), (XR, YS - 7.0, 5.0)]], M.ARM)
# track guards over the tracks, with front and rear mudflaps; the glacis lit (lighter) with the driver's hatch and lights
for s in (1, -1):
    H.box(((XR + XN) / 2 - 1.0, s * (YS - 2.8), DECK - 1.4), (XN - XR - 2.0, 9.2, 0.8), M.ARM)
    H.box(((XR + XN) / 2 - 1.0, s * (YS + 1.6), DECK - 3.2), (XN - XR - 6.0, 0.6, 4.4), M.TEAM)                 # skirt (team blue)
    H.box((XN - 3.0, s * (YS - 2.8), DECK - 4.0), (0.6, 9.0, 5.0), M.RUB); H.box((XR + 1.2, s * (YS - 2.8), DECK - 4.0), (0.6, 9.0, 5.0), M.RUB)
    for x in range(-36, 40, 9): H.cyl((x, s * (YS + 1.95), DECK - 3.2), 0.36, 0.4, M.DK, 'Y', seg=8)
    kit.lamp(H, M, (XN - 4.0, s * 14.0, gz(XN - 4.0) + 1.6), 1, r=1.1)
    H.box((XN - 4.0, s * 14.0, gz(XN - 4.0) + 3.0), (1.6, 3.2, 0.6), M.DK)                                     # its guard
GA_ = math.atan2(DECK - 9.0, XN - XG); GF = Matrix.Translation((XG, 0, DECK)) @ Matrix.Rotation(GA_, 4, 'Y')
L_ = math.hypot(XN - XG, DECK - 9.0)
H.box((L_ / 2, 0, 0.05), (L_ - 1.0, 2 * (YS - 7.0) - 2.0, 0.3), M.ARM, F=GF)
for y in (-12.0, -6.0, 0.0, 6.0, 12.0): H.box((L_ * 0.6, y, 0.5), (1.2, 2.4, 0.8), M.TRACK, F=GF)               # spare links on the glacis
kit.hatch(H, M, (XG + 4.0, 10.0, gz(XG + 4.0) - 0.6), 2.8)
H.box((XN - 0.4, 0, 7.6), (1.4, 22.0, 3.0), M.DK)                                                             # tow bar
for s in (1, -1): H.cyl((XN + 0.6, s * 9.0, 6.4), 1.0, 2.2, M.DK, 'Y', seg=10)
# the rear: engine grille on the deck, exhausts, the rear plate's tow hooks, tail lights, the tool box on the left guard
kit.grille(H, M, (-34.0, 0, DECK + 0.25), 12.0, 26.0, n=10, along='X')
for s in (1, -1):
    H.cyl((XR - 0.6, s * 10.0, 12.0), 1.4, 2.0, M.GMET, 'X', seg=14); H.cyl((XR - 1.6, s * 10.0, 12.0), 1.0, 0.5, M.BLK, 'X', seg=12)
    H.box((XR - 0.3, s * 15.0, 15.0), (0.6, 2.4, 1.4), M.REDL)
kit.toolbox(H, M, (-26.0, YS - 2.8, DECK + 1.2), (18.0, 6.6, 3.2), M.TEAM)
H.cyl((10.0, -(YS - 2.8), DECK + 1.0), 1.2, 22.0, M.WOOD, 'X', seg=12)                                     # a pioneer beam on the right guard
for x in (2.0, 18.0): H.box((x, -(YS - 2.8), DECK + 1.0), (0.8, 3.4, 2.8), M.PARK)
kit.tracks(H, M, [-30.0 + i * 11.4 for i in range(6)], 4.2, [(-37.6, 7.4, 3.4), (37.6, 8.0, 3.6)], yt=20.6, tw=8.6, rollers=(-22.0, 0.0, 22.0), roller_z=12.6, wheel_face=24.6, spokes=6)
hull = H.finish(0.5)

# ---- the casemate (the game draws it as the "turret": fixed in line with the hull) ----------------------------------------
T = Part('turret')
def ring(z, f, b, w): return [(f, -w, z), (f, w, z), (b, -w, z), (b, w, z)]
T.hull(ring(0.0, 20.0, -26.0, 22.0) + ring(16.0, 8.0, -24.0, 16.0), M.ARM)                                   # leaning in as it rises
T.hull(ring(15.6, 8.4, -24.2, 16.4) + ring(16.6, 7.6, -23.6, 15.6), M.ARM)                                   # the flat roof's lip
T.box((-26.6, 0, 7.0), (1.2, 40.0, 14.0), M.TEAMD)                                                            # rear plate
for s in (1, -1):
    wz = lambda z: 22.0 - z * 6.0 / 16.0                                                    # the side's half width at height z
    T.hull([(x, s * (wz(z) + d), z) for (x, z) in [(14.0, 3.0), (-16.0, 3.0), (6.0, 13.0), (-16.0, 13.0)] for d in (0.05, 0.35)], M.TEAM)   # cheek panels (team)
    for (x, z) in ((-18.0, 4.0), (-18.0, 11.0), (11.0, 4.0)): T.cyl((x, s * (wz(z) + 0.25), z), 0.45, 0.5, M.DK, 'Y', seg=8)
    T.box((-10.0, s * 18.6, 11.4), (12.0, 1.8, 2.2), M.DRAB, rx=s * 0.36)                                     # stowage on the sides
kit.hatch(T, M, (-12.0, 6.0, 16.6), 3.4, M.ARM)
kit.periscope(T, M, (-4.0, 10.0, 16.6), 0.0, 2.6)
T.box((0.0, -9.0, 17.8), (4.6, 3.8, 2.6), M.GMET); T.box((2.4, -9.0, 18.0), (0.3, 3.0, 1.4), M.LENS)          # sight block
T.box((-20.0, -10.0, 17.0), (4.0, 6.0, 1.2), M.DK)                                                           # roof vent
kit.aerial(T, M, (-22.0, 13.0, 16.6), 20.0)
for x in (-6.0, -16.0): T.box((x, 0, 16.75), (0.4, 28.0, 0.25), M.DK)
turret = T.finish(0.45)
GA = (16.0, 0.0, 7.6)
B = Part('barrel')
B.hull([(x, y, z) for x in (-2.0, 6.0) for y in (-7.0, 7.0) for z in (-5.6, 5.6)] + [(8.4, y, z) for y in (-5.0, 5.0) for z in (-4.4, 4.4)], M.ARM)   # mantlet
B.cyl((12.0, 0, 0), 3.0, 9.0, M.GMET, 'X', seg=24)                                                            # the breech end, thicker
B.cyl((17.0, 0, 0), 3.3, 1.2, M.DK, 'X', seg=24)
B.cyl((42.0, 0, 0), 2.0, 50.0, M.GUN, 'X', seg=24)                                                            # the long gun
B.cyl((26.0, 0, 0), 2.4, 3.0, M.GMET, 'X', seg=24)                                                            # the fume extractor
B.box((69.4, 0, 0), (5.0, 5.6, 3.6), M.GMET); B.box((69.4, 0, 0), (1.0, 5.8, 1.6), M.BLK)                      # muzzle brake
for s in (1, -1): B.box((69.4, s * 2.9, 0), (3.6, 0.2, 2.0), M.BLK)
B.cyl((72.2, 0, 0), 1.4, 0.8, M.BLK, 'X', seg=16)
barrel = B.finish(0.3)
RH.rig([hull], [turret], [barrel], turret_at=(-4.0, 0.0, DECK), gun_at=GA)
for s in (1, -1): kit.decal_on([turret], kit.star_image('td_star_%d' % s, faction='allies', ring=True), 'td_star', (-14.0 * RH.DU, s * 40 * RH.DU, (DECK + 7.0) * RH.DU), (0, -s, 0), 6.0, lift=0.15)
RH.run([], prod=None)
