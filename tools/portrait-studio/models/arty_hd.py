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
import kit, dkit
from dkit import strut, tube, sloft, band, slab
from mathutils import Vector, Matrix
import bpy

M = kit.setup('allies')
RH.MATS.append(pbr('mud_k', (0.075, 0.058, 0.038), 0.0, 0.9, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2.4, ao=ST['ao'], panel=0.2)); MUD = len(RH.MATS) - 1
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
    # ready racks: an open steel frame, shells upright in two rows (brass cases, olive projectiles), a hinged lid propped open
    H.box((-26.0, s * 13.0, DECK + 2.6), (16.0, 4.4, 1.2), M.ARM); H.box((-26.0, s * 15.0, DECK + 5.0), (16.0, 0.5, 5.0), M.ARM)
    for x in (-33.6, -26.0, -18.4): H.box((x, s * 13.0, DECK + 5.4), (0.6, 4.4, 6.4), M.GMET)
    H.box((-26.0, s * 13.0, DECK + 6.6), (16.0, 4.4, 0.4), M.GMET)
    for k in range(6):
        for j in (-1, 1):
            x = -32.6 + k * 2.6; y = s * 13.0 + j * 1.0
            H.cyl((x, y, DECK + 4.6), 0.85, 3.2, M.BRASS, 'Z', seg=14); H.cyl((x, y, DECK + 7.0), 0.8, 1.6, M.DRAB, 'Z', seg=14, r2=0.25)
    H.box((-26.0, s * 15.6, DECK + 10.0), (16.0, 0.4, 5.0), M.TEAMD, rx=s * 0.35)                       # the lid, propped
    H.box((-4.0, s * 12.4, DECK + 4.6), (3.0, 3.0, 0.8), M.CANV); H.box((-5.4, s * 12.4, DECK + 6.4), (0.8, 3.0, 3.6), M.CANV)
# the spades at the rear, folded up; tow hooks, tail lights
for s in (1, -1):
    H.hull([(x, s * y, z) for (x, z) in [(XR - 0.5, 5.0), (XR - 0.5, 14.0), (XR - 2.4, 5.0), (XR - 2.4, 14.0)] for y in (9.0, 15.0)], M.GMET)
    H.box((XR - 1.4, s * 12.0, 4.0), (2.0, 6.0, 1.0), M.DK)
    H.box((XR - 0.3, s * 18.0, 13.0), (0.6, 2.4, 1.4), M.REDL)
kit.tracks(H, M, [-28.0 + i * 11.0 for i in range(6)], 4.0, [(-34.4, 7.0, 3.2), (34.0, 7.6, 3.4)], yt=17.0, tw=8.0, rollers=(-17.0, 5.0, 26.0), roller_z=11.4, wheel_face=20.6)
# Phase 2.4 chassis detail: a bolted appliqué on the glacis, tow cables, mud, flaps, the crew platform's railing, exhausts,
# the spades' hydraulic rams, steps and grab handles, a stowage box and cans
GA_ = math.atan2(DECK - 9.0, XN - XG); GF = Matrix.Translation((XG, 0, DECK)) @ Matrix.Rotation(GA_, 4, 'Y'); L_ = math.hypot(XN - XG, DECK - 9.0)
dkit.plate(H, M, (L_ * 0.5, 0, 0.45), (L_ * 0.7, 22.0, 0.9), M.ARM, F=GF, nb=(4, 3), br=0.3)
H.box((L_ * 0.5, 0, 0.95), (L_ * 0.7, 0.3, 0.12), M.BLK, F=GF)
for s in (1, -1):
    tube(H, [(XN - 4.0, s * (YS + 0.6), DECK - 0.4), (XR + 6.0, s * (YS + 0.6), DECK - 0.4)], 0.4, M.GMET, seg=8)
    for x in (XN - 4.0, XR + 6.0): H.cyl((x, s * (YS + 0.6), DECK - 0.4), 0.85, 0.8, M.STEEL, 'X', seg=10)
    for k in range(4):
        x0 = XR + 8.0 + k * 13.2
        H.box((x0 + 6.0, s * (YS + 2.3), DECK - 6.4), (12.4, 0.4, 1.4), M.RUB)
        H.box((x0 + 6.0 + (k % 2) * 1.6, s * (YS + 2.75), DECK - 5.0), (7.0 + k, 0.12, 1.0 + (k % 2) * 0.5), MUD)
    H.box((0.0, s * 17.0, 0.6), (62.0, 8.2, 0.5), MUD)
    # the crew platform's railing round the gun deck
    tube(H, [(-36.0, s * (YS - 4.6), DECK + 2.0), (-36.0, s * (YS - 4.6), DECK + 8.0), (-4.0, s * (YS - 4.6), DECK + 8.0), (-4.0, s * (YS - 4.6), DECK + 2.0)], 0.32, M.PARK, seg=8)
    strut(H, (-20.0, s * (YS - 4.6), DECK + 2.0), (-20.0, s * (YS - 4.6), DECK + 8.0), 0.3, M.PARK, seg=8)
    # the spades' rams, from the hull's rear to the folded spades
    dkit.ram(H, M, (XR + 1.0, s * 12.0, 15.6), (XR - 1.6, s * 12.0, 9.2), r=0.7, ext=0.5)
    H.box((XR - 2.6, s * 12.0, 4.2), (0.8, 6.0, 1.6), M.STEEL)                                          # the spade's teeth edge
    for k in range(3): H.box((XR - 3.0, s * (9.6 + k * 2.4), 3.6), (0.6, 1.0, 1.2), M.STEEL)
    H.box((XR - 0.6, s * 4.0, 9.0), (1.2, 4.0, 0.5), M.PARK); H.box((XR - 0.6, s * 4.0, 6.0), (1.2, 4.0, 0.5), M.PARK)   # steps
    H.box((XR - 0.6, s * 18.4, 15.6), (0.5, 0.5, 3.0), M.PARK)
    kit.lamp(H, M, (XN - 3.4, s * 11.0, 13.6), 1, r=1.0)
    for dy in (-1.3, 1.3): H.box((XN - 2.4, s * 11.0 + dy, 14.0), (0.3, 0.3, 3.0), M.DK)
    H.box((XN - 2.6, s * 11.0, 15.4), (1.2, 3.0, 0.3), M.DK)
for k in range(2):                                                                                        # exhausts on the right of the engine deck
    H.cyl((XG - 6.0 - k * 4.0, -(YS - 6.6), DECK + 2.0), 0.9, 4.0, M.GMET, 'Z', seg=14); H.cyl((XG - 6.0 - k * 4.0, -(YS - 6.6), DECK + 4.1), 0.7, 0.3, M.BLK, 'Z', seg=12)
    H.cyl((XG - 6.0 - k * 4.0, -(YS - 6.6), DECK + 3.6), 0.95, 0.6, M.RUST, 'Z', seg=14)
kit.toolbox(H, M, (XG - 6.0, -(YS - 8.6) + 0.4, DECK + 1.6), (8.0, 3.0, 3.2), M.TEAM)
for k in range(3): kit.toolbox(H, M, (XG + 8.0 - k * 5.4, YS - 1.4, DECK + 1.4), (4.8, 5.0, 2.4), M.DRAB)          # ammunition boxes on the left guard
H.cyl((-8.0, YS - 1.4, DECK + 1.6), 1.8, 14.0, M.CANV, 'X', seg=16)                                         # a rolled tarp, strapped
for x in (-13.0, -3.0): H.cyl((x, YS - 1.4, DECK + 1.6), 1.95, 0.5, M.STRAP, 'X', seg=16)
H.cyl((10.0, -(YS - 1.4), DECK + 1.2), 3.6, 1.6, M.RUB, 'Z', seg=28); H.cyl((10.0, -(YS - 1.4), DECK + 2.1), 2.6, 0.4, M.RIM, 'Z', seg=24)   # spare road wheel
for x in (XG - 14.0, XG - 18.4): kit.jerry(H, M, (x, YS - 7.2, DECK + 2.8))
H.box((XG - 1.0, -4.0, DECK + 0.6), (1.6, 1.6, 1.2), M.DK); H.cyl((XG - 1.0, -4.0, DECK + 1.4), 0.5, 0.6, M.GMET, 'Z', seg=10)   # filler cap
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
    T.hull([tuple(SF @ Vector((dx, s * y, z))) for dx in (0.0, 0.8) for (y, z) in [(15.0, 0.0), (15.0, 14.0)]] + [tuple(SF @ Vector((-3.2 + dx, s * 17.0, z))) for dx in (0.0, 0.8) for z in (0.0, 9.0)], M.TEAM)
    for z in (3.0, 12.0): T.cyl(tuple(SF @ Vector((1.0, s * 11.0, z))), 0.45, 0.6, M.DK, 'X', seg=8)
T.box(tuple(SF @ Vector((1.0, 0, 8.6))), (1.0, 7.2, 6.0), M.BLK, ry=-0.22)                                    # the embrasure
T.box(tuple(SF @ Vector((0.4, 0, 17.4))), (1.0, 24.0, 0.8), M.DK, ry=-0.22)
# Phase 2.4 mount detail: trunnion bearings, the elevating arc and the handwheels, the panoramic sight, the crew's seats, a
# shell tray behind the breech, the shield's bolt rows and its sight visor
for s in (1, -1):
    T.cyl((2.0, s * 5.4, 8.0), 2.0, 1.4, M.GMET, 'Y', seg=24); T.cyl((2.0, s * 6.2, 8.0), 1.2, 0.6, M.DK, 'Y', seg=16)
    for k in range(4): T.cyl((2.0 + 1.4 * math.cos(k * math.pi / 2 + 0.4), s * 6.5, 8.0 + 1.4 * math.sin(k * math.pi / 2 + 0.4)), 0.3, 0.4, M.CHROME, 'Y', seg=8)
for k in range(13):                                                                                       # the elevating arc's teeth
    a = -0.25 + k * 0.1; T.box((2.0 - 5.6 * math.cos(a), 6.4, 8.0 - 5.6 * math.sin(a)), (0.5, 0.6, 0.7), M.GMET, ry=a)
T.hull([(2.0 - r * math.cos(a), y, 8.0 - r * math.sin(a)) for a in (-0.3, 1.0) for r in (4.6, 5.3) for y in (6.0, 6.8)], M.GMET)
def handwheel(c, r, axis_y=True):
    x, y, z = c
    for k in range(16):
        a = k * math.pi / 8; T.box((x + r * math.cos(a), y, z + r * math.sin(a)), (0.6, 0.35, 0.6), M.PARK, ry=-a)
    for k in range(3):
        a = k * 2 * math.pi / 3; T.box((x + r * 0.5 * math.cos(a), y, z + r * 0.5 * math.sin(a)), (r, 0.25, 0.3), M.PARK, ry=-a)
    T.cyl((x, y, z), 0.5, 0.6, M.DK, 'Y', seg=10); T.cyl((x + r, y + 0.6, z), 0.25, 1.2, M.WOOD, 'Y', seg=8)
handwheel((-4.0, 7.6, 6.0), 1.8); T.cyl((-4.0, 6.6, 6.0), 0.5, 2.0, M.GMET, 'Y', seg=10)                   # elevation
handwheel((-4.0, -7.6, 4.6), 1.6); T.cyl((-4.0, -6.6, 4.6), 0.5, 2.0, M.GMET, 'Y', seg=10)                # traverse
T.box((-3.0, 7.2, 10.4), (1.6, 1.6, 3.2), M.GMET); T.box((-2.6, 7.2, 12.4), (2.4, 1.8, 1.2), M.DK)        # the panoramic sight
T.box((-1.3, 7.2, 12.4), (0.2, 1.2, 0.7), M.LENS)
for s in (1, -1):                                                                                         # the crew's seats
    strut(T, (-8.0, s * 6.6, 2.0), (-8.0, s * 6.6, 5.4), 0.4, M.GMET)
    T.box((-8.0, s * 6.6, 5.8), (3.0, 3.0, 0.8), M.CANV); T.box((-9.6, s * 6.6, 7.6), (0.6, 3.0, 3.4), M.CANV, ry=-0.15)
T.box((-12.0, 0, 3.4), (6.0, 3.6, 0.5), M.STEEL); T.box((-12.0, 0, 2.2), (0.8, 1.0, 2.4), M.GMET)         # the shell tray on its post
SF_ = Matrix.Translation((9.0, 0, 0)) @ Matrix.Rotation(-0.22, 4, 'Y')
for s in (1, -1):
    for z in (2.0, 7.0, 13.0): T.cyl(tuple(SF_ @ Vector((0.95, s * 13.8, z))), 0.38, 0.5, M.DK, 'X', seg=8, F=None)
    for y in (4.0, 8.0): T.cyl(tuple(SF_ @ Vector((0.95, s * y, 15.6))), 0.38, 0.5, M.DK, 'X', seg=8)
T.box(tuple(SF_ @ Vector((1.2, 7.0, 12.4))), (0.6, 3.4, 1.4), M.DK, ry=-0.22); T.box(tuple(SF_ @ Vector((1.5, 7.0, 13.4))), (1.4, 3.6, 0.3), M.TEAM, ry=-0.6)   # sight visor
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
# Phase 2.4 gun detail: the recuperator over the barrel, the cradle's side plates, the breech's operating lever, barrel joints
B.cyl((4.0, 0, 3.8), 1.5, 16.0, M.GMET, 'X', seg=18); B.cyl((12.2, 0, 3.8), 1.1, 0.6, M.DK, 'X', seg=16)
for x in (-3.0, 9.0): B.box((x, 0, 2.6), (1.0, 2.0, 2.0), M.DK)
for s in (1, -1):
    B.box((-1.0, s * 3.2, 0.0), (16.0, 0.5, 5.6), M.ARM)
    dkit.bolt_line(B, M, (-8.0, s * 3.5, 2.2), (6.0, s * 3.5, 2.2), 6, 'Y', r=0.28)
B.box((-13.0, -4.2, 2.4), (0.8, 0.6, 5.0), M.STEEL, ry=0.4); B.cyl((-14.0, -4.4, 4.6), 0.45, 1.6, M.WOOD, 'Y', seg=8)
for x in (22.0, 40.0): B.cyl((x, 0, 0), 2.1, 0.6, M.DK, 'X', seg=24)
barrel = B.finish(0.3)
RH.rig([hull], [turret], [barrel], turret_at=(-12.0, 0.0, DECK + 3.0), gun_at=GA)
for s in (1, -1): kit.decal_on([hull], kit.star_image('ar_star_%d' % s, faction='allies', ring=True), 'ar_star', (8.0 * RH.DU, s * 40 * RH.DU, (DECK - 3.4) * RH.DU), (0, -s, 0), 4.0, lift=0.15)
RH.run([], prod=None)
