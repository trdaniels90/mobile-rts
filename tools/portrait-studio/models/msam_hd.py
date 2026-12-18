"""Soviet Mobile SAM, HUD portrait model (Phase 2.3). Offline only: the game's Mobile SAM stays models.js msamHull/samTurret.

The game's design, detailed: an SA-13-like launcher on an MT-LB-like carrier. Six road wheels a side and no return rollers,
the drive sprocket at the front, a flat box hull overhanging the tracks, a sloped nose, the cab at the front of the roof with
two vision blocks and two round hatches, rear hatches and doors, a stowage box. On the roof the launcher: a turntable, an
operator housing with a front window, a radar mast with a round dish and its feed horn, and two box launchers of two
canisters each, raised on arms either side (0.32 radians, the game's angle). The launcher boxes in the game's olive-drab
(GOPHER #4c5638), the hull the approved Soviet armour with red team panels. 88 x 56 design units (data.js 22 x 14 px).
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

M = kit.setup('soviets')
RH.MATS.append(pbr('mud_k', (0.075, 0.058, 0.038), 0.0, 0.9, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2.4, ao=ST['ao'], panel=0.2)); MUD = len(RH.MATS) - 1
H = Part('hull')
DECK, BOT, YS = 21.0, 9.0, 27.0                  # roof, the hull's floor over the tracks, the side's face
XR, XF = -42.0, 33.0                             # the rear plate, the roof's front edge (the nose slopes from here)
# hull: a flat box overhanging the tracks, the sloped nose (a long upper plate and a short lower one)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(XR, YS, BOT + 2), (XR, YS, DECK - 0.6), (XR + 0.6, YS - 0.8, DECK), (XF, YS - 0.8, DECK), (XF, YS, DECK - 0.6),
                                                       (43.0, YS, 12.0), (44.0, YS - 1.0, 10.6), (XR, YS - 0.5, BOT + 2)]], M.ARM)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(44.0, YS - 1.0, 10.6), (40.0, 17.0, 5.0), (XR, 17.0, 6.0), (XR, YS - 0.5, BOT + 2), (43.0, YS - 1, 12.0)]], M.DK)
# red team panels: the hull's sides above the tracks, a band round the nose
for s in (1, -1):
    H.box((-4.0, s * (YS + 0.1), DECK - 3.6), (70.0, 0.3, 4.4), M.TEAM)
    H.box((-4.0, s * (YS + 0.2), DECK - 1.0), (74.0, 0.3, 0.5), M.DK)                  # the roof's edge strip
    for x in range(-38, 32, 7): H.cyl((x, s * (YS + 0.25), DECK - 6.5), 0.32, 0.4, M.DK, 'Y', seg=8)   # side weld bolts
# the nose: towing eyes, headlights on brackets, the driver's front vision blocks
NANG = math.atan2(DECK - 12.0, 43.0 - XF); NF = kit.Matrix.Translation((XF, 0, DECK)) @ Matrix.Rotation(NANG, 4, 'Y')
for s in (1, -1):
    H.box((44.2, s * 14.0, 9.0), (1.6, 2.2, 2.2), M.PARK); H.cyl((44.8, s * 14.0, 9.0), 0.9, 2.6, M.DK, 'Y', seg=12)
    kit.lamp(H, M, (41.0, s * 20.0, 17.6), 1, r=1.3)
    H.box((40.0, s * 20.0, 15.4), (1.2, 1.2, 2.6), M.PARK)
    H.box((5.0, 0, -0.3), (1.6, 3.0, 0.8), M.GLASS, F=NF @ Matrix.Translation((0, s * 9.0, 0)))
H.box((5.0, 0, 0.12), (7.0, 40.0, 0.4), M.TEAM, F=NF)                                    # the red band across the nose
kit.grille(H, M, (-34.0, 0, DECK + 0.2), 10.0, 30.0, n=9, along='X')                    # engine deck grille at the back
# the cab at the front of the roof: two raised vision-block housings, two round hatches
for s in (1, -1):
    H.box((27.0, s * 10.0, DECK + 1.6), (8.0, 12.0, 3.2), M.ARM)
    for k in (-1, 1): kit.periscope(H, M, (31.0, s * 10.0 + k * 3.0, DECK + 3.2), 0.0, 2.4)
    kit.hatch(H, M, (22.0, s * 10.0, DECK + 3.2), 3.6)
# rear: two hatches on the roof, the twin rear doors with hinges and handles, tail lights
for s in (1, -1):
    H.box((-30.0, s * 9.0, DECK + 0.4), (10.0, 10.0, 0.8), M.ARM); H.box((-30.0, s * 9.0, DECK + 0.85), (10.4, 0.5, 0.2), M.DK)
    H.box((XR - 0.3, s * 7.0, 14.6), (0.6, 12.0, 10.0), M.ARM)
    for z in (11.0, 18.0): H.box((XR - 0.6, s * 12.4, z), (0.8, 1.2, 1.6), M.DK)
    H.box((XR - 0.7, s * 2.4, 15.0), (0.6, 0.6, 2.6), M.PARK)
    H.box((XR - 0.4, s * 23.0, 17.0), (0.6, 2.6, 1.6), M.REDL)
H.box((XR - 0.5, 0, 14.6), (0.4, 0.5, 10.0), M.BLK)
# stowage: a box on the right-hand rear quarter, a log beam and tow cable on the left side, jerry cans
kit.toolbox(H, M, (-12.0, -20.0, DECK + 2.6), (14.0, 7.0, 5.2), M.ARM)
H.cyl((-16.0, YS + 1.6, DECK - 7.2), 1.3, 34.0, M.WOOD, 'X', seg=14)
for x in (-30.0, -2.0): H.box((x, YS + 0.9, DECK - 7.2), (1.0, 2.4, 3.6), M.PARK)
H.cyl((-29.0, YS + 0.6, DECK - 6.6), 3.0, 0.8, M.STEEL, 'Y', seg=24)
for k, x in enumerate((-37.0, -33.0)): kit.jerry(H, M, (x, -21.0, DECK + 2.6))
# six road wheels a side, no return rollers, the sprocket at the front, the idler at the back
kit.tracks(H, M, [-30.0 + i * 12.0 for i in range(6)], 4.4, [(-38.5, 6.8, 3.2), (37.2, 8.4, 3.8)], yt=21.4, tw=9.6, wheel_face=26.0, spokes=0)
# roof detail: panel seams, lifting eyes, grab rails along the roof's edges, fuel filler caps, a fire-extinguisher handle
for x in (-24.0, -2.0, 14.0): H.box((x, 0, DECK + 0.05), (0.4, 2 * YS - 4.0, 0.2), M.DK)
for s in (1, -1):
    for x in (-38.0, 30.0): H.box((x, s * (YS - 2.6), DECK + 0.9), (1.6, 0.6, 1.8), M.DK)
    for x in (-20.0, 8.0):
        H.box((x, s * (YS - 1.6), DECK + 1.4), (14.0, 0.5, 0.5), M.PARK)
        for dx in (-6.6, 6.6): H.box((x + dx, s * (YS - 1.6), DECK + 0.7), (0.5, 0.5, 1.4), M.PARK)
    H.cyl((-16.0, s * 18.0, DECK + 0.4), 1.4, 0.8, M.DK, 'Z', seg=16)
H.box((12.0, 18.0, DECK + 0.9), (5.0, 1.6, 1.8), M.REDL)
# Phase 2.4 hull detail: bolted appliqué on the nose and the sides, the exhaust on the right with heat staining, tow cables,
# rubber flaps and mud, entrenching tools, a rolled tarp, a second aerial, lamp guards, the driver's wiper
for k in range(9): H.cyl((5.0, -16.0 + k * 4.0, 0.42), 0.38, 0.5, M.DK, 'Z', seg=8, F=NF)                 # the nose band's bolts
for s in (1, -1): dkit.plate(H, M, (1.6, s * 15.0, 0.4), (2.6, 8.0, 0.8), M.ARM, F=NF, nb=(2, 2), br=0.3)   # lifting-eye pads
dkit.weld(H, M, (XF, -(YS - 1.0), DECK + 0.1), (XF, YS - 1.0, DECK + 0.1), r=0.3, step=0.9, mi=M.ARM)
for s in (1, -1):
    for x0 in (-30.0, -8.0, 14.0):
        dkit.plate(H, M, (x0, s * (YS + 0.35), DECK - 9.8), (18.0, 0.7, 3.4), M.ARM, nb=(5, 2), axis='Y' if s > 0 else '-Y', br=0.28)
    tube(H, [(38.0, s * (YS + 0.5), DECK - 1.8), (-34.0, s * (YS + 0.5), DECK - 1.8)], 0.42, M.GMET, seg=8)
    for x in (38.0, -34.0): H.cyl((x, s * (YS + 0.5), DECK - 1.8), 0.9, 0.8, M.STEEL, 'X', seg=10)
    for x in (12.0, -12.0): H.box((x, s * (YS + 0.5), DECK - 1.4), (0.6, 1.2, 1.0), M.PARK)
    H.box((XR + 1.0, s * 21.4, BOT - 0.4), (0.6, 9.6, 4.6), M.RUB); H.box((41.0, s * 21.4, BOT - 0.6), (0.6, 9.6, 4.0), M.RUB)
    H.box((0.0, s * 21.4, 0.6), (70.0, 9.6, 0.5), MUD)
    for x in (-38.5, 37.2): H.cyl((x, s * 26.4, 7.6), 2.2, 0.3, MUD, 'Y', seg=16)
    for dy in (-1.5, 1.5): H.box((42.0, s * 20.0 + dy, 18.0), (0.3, 0.3, 3.4), M.DK)
    H.box((42.2, s * 20.0, 19.6), (1.4, 3.4, 0.3), M.DK)
H.box((0.0, -(YS + 1.2), DECK - 2.2), (6.0, 2.4, 3.0), M.GMET)                                            # the exhaust box on the right
for k in range(3): H.box((0.0, -(YS + 2.45), DECK - 3.2 + k * 1.0), (5.0, 0.2, 0.4), M.BLK)
H.box((-4.8, -(YS + 1.0), DECK - 0.6), (6.0, 2.0, 0.4), M.RUST)
H.box((8.0, YS - 3.0, DECK + 0.5), (10.0, 0.8, 0.5), M.WOOD); H.box((13.6, YS - 3.0, DECK + 0.5), (2.4, 2.4, 0.3), M.GMET)    # shovel
H.box((8.0, YS - 5.0, DECK + 0.5), (12.0, 0.6, 0.6), M.GMET)                                              # crowbar
H.cyl((-24.0, -(YS - 4.0), DECK + 1.8), 1.8, 12.0, M.CANV, 'X', seg=16)
for x in (-28.0, -20.0): H.cyl((x, -(YS - 4.0), DECK + 1.8), 1.95, 0.5, M.STRAP, 'X', seg=16)
kit.aerial(H, M, (-38.0, -(YS - 3.0), DECK + 0.4), 14.0)
H.box((XF + 0.6, 0, DECK - 0.4), (0.5, 12.0, 0.3), M.DK)
hull = H.finish(0.5)

# ---- the launcher (the turret: about its pivot on the roof) ------------------------------------------------------------
T = Part('turret')
T.cyl((0, 0, 1.0), 10.0, 2.0, M.DK, 'Z', seg=40); T.cyl((0, 0, 2.6), 9.0, 1.2, M.ARM, 'Z', seg=40)   # turntable ring and plate
T.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(-6.0, 6.0, 3.2), (6.0, 6.0, 3.2), (7.6, 5.4, 6.0), (6.0, 5.0, 11.0), (-6.0, 5.0, 11.0), (-6.4, 6.0, 4.0)]], M.ARM)   # operator housing
T.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(7.1, 3.6, 6.6), (6.2, 3.4, 10.2)]] + [(7.4, 0, 6.6)], M.GLASS)   # its front window
T.box((0, 0, 11.3), (11.0, 8.6, 0.6), M.TEAM)                                            # a red roof plate
kit.hatch(T, M, (-2.0, 0, 11.4), 2.4)
# the radar mast behind the housing, its round dish facing forward, the feed horn on struts
T.cyl((-7.0, 0, 13.0), 0.9, 14.0, M.PARK, 'Z', seg=12); T.box((-7.0, 0, 6.6), (2.6, 2.6, 3.0), M.DK)
import ccar
DF = ccar.dish(T, (-5.0, 0, 21.0), 5.4, 1.6, (1, 0, 0.12), M.GREY)
T.cyl((0, 0, 1.62), 5.5, 0.35, M.DK, 'Z', seg=40, F=DF)                                    # the rim
for k in range(6):                                                                       # ribs on its back
    a = k * math.pi / 3; T.box((2.6 * math.cos(a), 2.6 * math.sin(a), -0.6), (5.0, 0.4, 0.6), M.GMET, rz=a, F=DF)
T.cyl((0, 0, -1.0), 1.4, 1.6, M.GMET, 'Z', seg=20, F=DF)                                 # the drive housing behind it
T.box((-0.8, 0, 21.4), (1.0, 1.0, 1.8), M.DK); T.cyl((-0.2, 0, 21.4), 0.6, 0.6, M.CHROME, 'X', seg=12)   # the feed horn
for (y, z) in ((3.4, 24.4), (-3.4, 24.4), (0, 16.6)): strut(T, (-4.4, y, z), (-0.9, 0, 21.4), 0.16, M.PARK, seg=6)
T.cyl((-7.0, 0, 17.0), 1.3, 1.4, M.GMET, 'Z', seg=16)                                   # the elevation drive on the mast
tube(T, [(-6.2, 1.0, 7.4), (-6.2, 1.0, 16.4)], 0.3, M.BLK, seg=8)                         # its cable
# the search array: a flat rectangular antenna folded back on the housing's roof, on a hinge, with its element grid
AF = Matrix.Translation((4.2, 0, 12.4)) @ Matrix.Rotation(-0.42, 4, 'Y')
T.box((-3.6, 0, 0.0), (7.2, 9.6, 0.6), M.GREY, F=AF)
for k in range(5): T.box((-3.6, -3.84 + k * 1.92, 0.36), (6.8, 0.2, 0.15), M.DK, F=AF)
for k in range(3): T.box((-6.0 + k * 2.4, 0, 0.36), (0.2, 9.2, 0.15), M.DK, F=AF)
T.cyl((0, 0, -0.2), 0.5, 9.0, M.GMET, 'Y', seg=10, F=AF)
for s in (1, -1): T.box((-3.0, s * 4.9, -0.8), (1.2, 0.4, 1.6), M.DK, F=AF)
T.box((-4.0, 0, 11.8), (0.6, 7.0, 0.8), M.DK); T.box((-4.0, 0, 12.4), (0.3, 7.6, 0.3), M.GMET)        # the IFF bar
# the operator housing: vision slits, the door on its left with hinges, cable reels and a stowage box at the back
for s in (1, -1):
    T.box((2.0, s * 5.9, 8.6), (4.0, 0.3, 0.8), M.GLASS)
    T.box((-3.6, s * 6.05, 6.6), (4.0, 0.3, 6.0), M.ARM)
    for z in (4.6, 8.6): T.box((-5.7, s * 6.2, z), (0.5, 0.4, 0.9), M.DK)
T.box((-2.0, 6.35, 6.6), (0.4, 0.3, 1.0), M.CHROME)
T.cyl((-8.6, 4.4, 5.0), 1.6, 1.4, M.GMET, 'Y', seg=20); T.cyl((-8.6, 4.4, 5.0), 1.2, 1.6, M.BLK, 'Y', seg=20)   # cable reel
kit.toolbox(T, M, (-8.0, -3.6, 5.0), (3.0, 5.0, 3.6), M.DRAB)
turret = T.finish(0.3)
GA = (-1.0, 0.0, 7.0)
# two box launchers of two canisters each, on arms either side, raised by the gun pitch (studio 'pitch')
B = Part('barrel')
for s in (1, -1):
    yc = s * 11.6
    B.box((0, s * 7.4, 0), (4.4, 3.0, 4.4), M.DK)                                        # the arm from the trunnion
    B.cyl((0, s * 9.4, 0), 1.8, 1.2, M.PARK, 'Y', seg=20); B.cyl((0, s * 10.1, 0), 0.9, 0.4, M.CHROME, 'Y', seg=12)
    B.box((1.0, s * 9.0, 0), (24.0, 1.0, 1.6), M.GMET)                                   # the cradle's spine
    for z in (-2.5, 2.5):                                                                 # two canisters, round, in an open frame
        B.cyl((1.0, yc, z), 2.4, 25.0, M.DRAB, 'X', seg=28)
        B.cyl((13.8, yc, z), 2.55, 0.8, M.DK, 'X', seg=28); B.cyl((14.3, yc, z), 2.0, 0.3, M.IVORY, 'X', seg=24)   # front caps
        B.cyl((-11.8, yc, z), 2.55, 0.8, M.DK, 'X', seg=28); B.cyl((-12.3, yc, z), 1.6, 0.3, M.BLK, 'X', seg=20)
        for x in (-5.0, 7.0): B.box((x, yc + s * 2.45, z), (1.6, 0.4, 1.2), M.HAZ)           # stencil marks
    for x in (-9.0, 1.0, 11.0):                                                          # hoop straps
        B.box((x, yc, 0), (1.0, 5.4, 10.4), M.GMET); B.box((x, yc, 0), (1.1, 5.0, 9.6), M.BLK)
        B.box((x, yc, 5.0), (1.1, 5.6, 0.5), M.GMET); B.box((x, yc, -5.0), (1.1, 5.6, 0.5), M.GMET)
        B.box((x, yc + s * 2.7, 0), (1.1, 0.5, 10.4), M.GMET)
    B.box((1.0, yc, 5.25), (25.0, 1.2, 0.5), M.GMET); B.box((1.0, yc, -5.25), (25.0, 1.2, 0.5), M.GMET)   # rails
    tube(B, [(-10.0, yc - s * 2.0, -5.4), (-2.0, s * 8.8, -1.4), (0.0, s * 8.4, 0.0)], 0.28, M.BLK)        # the firing cable
    B.box((-9.0, yc + s * 2.9, 2.0), (3.0, 0.4, 2.0), M.WHITE)                           # a stencilled panel
    dkit.ram(B, M, (-6.0, s * 8.4, -8.0), (-3.0, s * 8.6, -1.2), r=0.6, ext=0.5)          # the elevating ram
barrel = B.finish(0.25)

TS = 1.35                                         # (the launcher as the game draws it against the hull: larger than this build's units)
turret.scale = barrel.scale = (TS, TS, TS)
RH.rig([hull], [turret], [barrel], turret_at=(-8.0, 0.0, DECK), gun_at=tuple(v * TS for v in GA))
# the Soviet star on the hull's sides (behind the cab)
for s in (1, -1): kit.decal_on([hull], kit.star_image('sam_star_%d' % s), 'sam_star', (20.0 * RH.DU, s * 40 * RH.DU, 13.0 * RH.DU), (0, -s, 0), 6.0, lift=0.15)
RH.run([], prod=None)
