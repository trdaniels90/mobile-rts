"""Allied Transport (landing ship), HUD portrait model (Phase 2.7, agent I). Offline only: the game's Transport stays models.js
lstModel.

The game's design, detailed: a landing ship with a full, rounded bow (clamshell bow doors, their seam down the stem), the open
well deck for vehicles and troops amidships, the inner ramp raised against the bow, and the bridge right aft (light deckhouse
paint, the window band facing forward over the well, the roof in the side's colour, an upper deckhouse and a mast with its
light); the side's colour in a band under the deck edge; the foredeck hatch and the jack staff. Unarmed, as data.js (ferry,
carry 8). Added detail (an original design in the spirit of a mid-century tank landing ship, no real ship copied, no hull numbers
or text): the well's tie-down grid, lane lines and drainage, walkways with guard rails along its walls, the bow doors' hinges and
the ramp's ribs and chains, two landing boats on davits beside the bridge, exhaust stacks, anchors and bollards, a kedge anchor
winch at the stern, life rafts, ventilators, ladders, scuttles, searchlights, plate seams and rust streaks. Afloat in the
studio's water (navkit.afloat). Design units: the game's model x 4, about 132 long.
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit, dkit, navkit as N
from dkit import strut, tube, ring
from mathutils import Vector, Matrix
import bpy

FAC = 'allies'
M = kit.setup(FAC); N.ship_mats(M, FAC)
P = Part('hull')
D = 16.0; WF = 9.0; WY = 19.0; WA, WB = -38.0, 32.0
Hh = N.hull(P, M, -68.0, 64.0, 27.0, D, draft=5.0, bow=0.27, sheer=5.0, flare=0.08, transom=0.92, rake=0.25, q=4.0, band=(4.4, 2.4), boot=2.4,
            well=(WA, WB, WY, WF, M.DECKD))
dz = Hh.deck_z
N.hull_seams(P, M, Hh, [-50.0, -30.0, -10.0, 10.0, 30.0], z0=0.8)
N.strake(P, M, Hh, -67.0, 58.0, 7.5, t=0.3, h=0.3)
N.strake(P, M, Hh, -67.5, 62.0, dz(0) - 0.35, mi=M.HULLD, t=0.5, h=0.7)
for sg in (1, -1):
    N.streaks(P, M, Hh, [-62.0, -56.0, -40.0, -26.0, -10.0, 4.0, 16.0, 28.0, 46.0], side=sg, seed=6 if sg > 0 else 2)
    N.streaks(P, M, Hh, [38.0], side=sg, top=dz(38.0) - 4.0, length=(4.0, 6.0), seed=22)
    N.portholes(P, M, [(x, sg * (Hh.half(x, 11.0) + 0.12), 11.0) for x in (-64.0, -60.0, -48.0, -44.0, 40.0, 44.0)], 'Y', r=0.5)
    for x in (-20.0, 0.0, 20.0): P.box((x, sg * (Hh.half(x, dz(x) - 1.2) + 0.15), dz(x) - 1.2), (1.8, 0.35, 0.8), M.BLK)   # scuppers

# ---- the bow: the clamshell doors' seam and hinges, the foredeck, its hatch, anchors, the jack staff -----------------------
for k in range(12):   # the doors' meeting seam down the stem, from the deck to the boot-top
    z = 2.6 + (dz(Hh.x1) - 3.0) * (k + 0.5) / 12
    P.box((Hh.x_end(z) + 0.05, 0, z), (0.5, 0.45, (dz(Hh.x1) - 3.0) / 12 + 0.1), M.BLK)
for sg in (1, -1):   # the door edges: a seam running aft along each side of the bow where the doors open, their hinges
    for z in (3.2, 6.4, 9.6, 12.8):
        P.box((47.0, sg * (Hh.half(47.0, z) + 0.12), z), (1.4, 0.5, 1.2), M.GMET)                 # hinges
    for k in range(10):
        z = 2.6 + k * (dz(47.0) - 3.4) / 9
        P.box((46.0, sg * (Hh.half(46.0, z) + 0.05), z), (0.3, 0.2, (dz(47.0) - 3.4) / 9 + 0.1), M.BLK)   # the doors' after seam
    N.anchor(P, M, Hh, 38.0, side=sg, s=1.2)
    N.bollard(P, M, (52.0, sg * 10.0, dz(52.0)), rz=0.3 * sg)
    N.capstan(P, M, (42.0, sg * 6.0, dz(42.0)), r=1.4)
    N.chain(P, M, (43.5, sg * 6.0, dz(43.5) + 0.3), (38.5, sg * 19.0, dz(38.5) + 0.3))
P.box((53.0, 0, dz(53.0) + 0.05), (0.7, 30.0, 0.12), M.BLK)                                    # the doors' seam across the foredeck
P.box((60.0, 0, dz(60.0) + 0.05), (8.0, 0.6, 0.12), M.BLK)
kit.hatch(P, M, (48.0, 0, dz(48.0)), 2.4, mi=M.HULLD)                                             # the foredeck hatch (the game's)
strut(P, (50.0, 0, dz(50.0)), (50.6, 0, dz(50.0) + 10.0), 0.3, M.HOUSED, seg=8)                 # the jack staff (bare)
P.cyl((50.65, 0, dz(50.0) + 10.2), 0.45, 0.4, M.GMET, 'Z', seg=8)

# ---- the well deck: the inner ramp raised at its forward end, the tie-down grid, lane lines, drains, walkway rails ---------
WZ = WF
for k in range(1, 7):   # the tie-down rails across the floor, studs between
    x = WA + k * (WB - WA) / 7
    P.box((x, 0, WZ + 0.08), (0.5, 2 * WY - 1.0, 0.16), M.GMET)
for x in [WA + 2.5 + k * 5.0 for k in range(14)]:
    for y in (-13.0, -6.5, 0.0, 6.5, 13.0): P.cyl((x, y, WZ + 0.05), 0.32, 0.18, M.DK, 'Z', seg=8)
for y in (-9.8, 9.8): P.box(((WA + WB) / 2, y, WZ + 0.05), (WB - WA - 3.0, 0.6, 0.1), M.HAZY)       # the vehicle lanes
for x in (WA + 4.0, WB - 10.0): P.box((x, 0, WZ + 0.05), (0.6, 2 * WY - 6.0, 0.1), M.HAZY)
for sg in (1, -1):
    for x in (WA + 8.0, 0.0, WB - 8.0): P.box((x, sg * (WY - 0.8), WZ + 0.12), (2.0, 1.0, 0.2), M.BLK)   # drains along the walls
    for x in [WA + 6.0 + k * 9.0 for k in range(8)]:   # the wall's frames, inside
        P.box((x, sg * (WY - 0.25), (WZ + dz(x)) / 2), (0.6, 0.5, dz(x) - WZ), M.HULL)
    N.vladder(P, M, (WA + 3.0, sg * WY, WZ), dz(WA) - WZ, along='x', face=-sg, off=0.35)
    N.railing(P, M, [(WA + 0.5, sg * (WY + 0.5), dz(WA)), (WB - 0.5, sg * (WY + 0.5), dz(WB))], h=2.4, step=3.4)
    N.railing(P, M, Hh.edge(-66.0, 56.0, n=34, inset=0.8, side=sg), h=2.6, step=3.6)
    for x in (-24.0, 12.0): N.cleat(P, M, (x, sg * 23.0, dz(x)))
# the inner ramp: raised against the bow's doors, ribbed, on hinges at its foot, its chains up to the gantry
RX = WB - 1.2
P.box((RX, 0, (WZ + dz(RX) + 3.0) / 2), (1.6, 2 * WY - 1.0, dz(RX) + 3.0 - WZ), M.HULLD)
for y in [-WY + 3.0 + k * 4.0 for k in range(10)]: P.box((RX - 1.0, y, (WZ + dz(RX) + 3.0) / 2), (0.6, 0.6, dz(RX) + 2.4 - WZ), M.HULL)
for z in (WZ + 3.0, WZ + 7.0, WZ + 10.0): P.box((RX - 1.0, 0, z), (0.5, 2 * WY - 2.0, 0.5), M.HULL)
for sg in (1, -1):
    P.cyl((RX, sg * 14.0, WZ + 0.9), 1.0, 5.0, M.GMET, 'Y', seg=14)                              # the ramp's hinges
    strut(P, (RX + 1.6, sg * (WY + 2.0), dz(RX)), (RX + 1.6, sg * (WY + 2.0), dz(RX) + 9.0), 0.6, M.HULLD, seg=10)   # the gantry's posts
    strut(P, (RX - 0.9, sg * 12.0, dz(RX) + 2.8), (RX + 1.4, sg * (WY + 1.6), dz(RX) + 8.6), 0.18, M.GMET, seg=5)   # chains
P.box((RX + 1.6, 0, dz(RX) + 9.2), (1.4, 2 * WY + 5.0, 1.2), M.HULLD)                           # the gantry's beam
for sg in (1, -1): P.cyl((RX + 1.6, sg * 12.0, dz(RX) + 8.2), 0.9, 1.2, M.GMET, 'Y', seg=12)    # its sheaves

# ---- the bridge aft: the window band facing the well, the roof in the side's colour, the upper deckhouse, the mast ------------
BX0, BX1, BY, BZ = -68.0, -41.0, 23.0, dz(-60.0) + 22.0
P.box(((BX0 + BX1) / 2, 0, (dz(BX0) - 0.8 + BZ) / 2), (BX1 - BX0, 2 * BY, BZ - dz(BX0) + 0.8), M.HOUSE)
P.box(((BX0 + BX1) / 2 + 0.6, 0, dz(BX0) + 10.0), (BX1 - BX0 + 1.4, 2 * BY + 1.0, 0.5), M.HOUSED)   # a deck ledge round it
N.window_band(P, M, BX1, -18.0, 18.0, BZ - 6.6, BZ - 1.6, 9, rake=0.7, face=1)
for sg in (1, -1):
    N.side_windows(P, M, -60.0, -46.0, sg * BY, BZ - 6.0, BZ - 2.2, 4, side=sg)
    N.portholes(P, M, [(x, sg * (BY + 0.1), dz(x) + 6.0) for x in (-64.0, -59.0, -54.0, -49.0, -44.0)], 'Y', r=0.55)
    N.door(P, M, (BX1, sg * 15.0, dz(BX1)), '+x', w=2.2, h=3.6)
    N.door(P, M, (BX1, sg * 12.0, dz(BX1) + 10.25), '+x', w=2.0, h=3.2)
    N.vladder(P, M, (BX1, sg * 8.0, dz(BX1)), 10.2, along='y', face=1, off=0.4)
    # the bridge wings and their searchlights
    P.box((BX1 - 3.0, sg * (BY + 3.0), BZ - 7.4), (7.0, 6.0, 0.6), M.HOUSED)
    P.box((BX1 - 3.0, sg * (BY + 5.8), BZ - 6.2), (7.0, 0.4, 2.0), M.HOUSE)
    P.box((BX1 + 0.3, sg * (BY + 3.0), BZ - 6.2), (0.4, 6.0, 2.0), M.HOUSE)
    strut(P, (BX1 - 3.0, sg * (BY + 5.0), BZ - 7.6), (BX1 - 3.0, sg * (BY + 0.4), BZ - 12.0), 0.35, M.HOUSED, seg=8)
    N.searchlight(P, M, (BX1 - 2.0, sg * (BY + 3.2), BZ - 7.1), rz=sg * 0.5, r=1.0)
    # the landing boats on their davits, outboard of the bridge (one each side)
    bz = dz(-56.0) + 11.0
    P.box((-56.0, sg * (BY + 2.6), bz - 0.6), (16.0, 5.0, 0.5), M.HOUSED)
    for x in (-62.0, -50.0): N.davit(P, M, (x, sg * BY, bz - 0.4), 5.2, 6.4, side=sg)
    F = Matrix.Translation((-56.0, sg * (BY + 3.0), bz + 0.8))
    P.hull([tuple(F @ Vector(p)) for p in ((-6.0, -2.4, 0.0), (-6.0, 2.4, 0.0), (5.0, -2.4, 0.0), (5.0, 2.4, 0.0), (-6.0, -2.6, 3.0), (-6.0, 2.6, 3.0),
                                         (6.2, -2.6, 3.0), (6.2, 2.6, 3.0), (-5.6, -1.6, -0.8), (-5.6, 1.6, -0.8), (4.0, -1.6, -0.8), (4.0, 1.6, -0.8))], M.DRAB)
    P.box(tuple(F @ Vector((6.4, 0, 1.6))), (0.6, 4.6, 2.6), M.DRAB)                              # its bow ramp
    P.box(tuple(F @ Vector((-4.6, 0, 3.6))), (2.4, 3.0, 1.6), M.DRAB)                            # its coxswain's shelter
    P.box(tuple(F @ Vector((0.0, 0, 3.05))), (11.0, 4.6, 0.12), M.CANV)                          # the canvas cover
    N.raft(P, M, (-46.0, sg * (BY + 2.0), dz(-46.0)), L=4.0, r=1.1)
P.box(((BX0 + BX1) / 2 - 0.4, 0, BZ + 0.6), (BX1 - BX0 + 2.6, 2 * BY + 2.4, 1.2), M.TEAM)          # the roof in the side's colour
P.box(((BX0 + BX1) / 2 - 0.4, 0, BZ - 0.05), (BX1 - BX0 + 2.2, 2 * BY + 2.0, 0.3), M.TEAMD)
N.railing(P, M, [(BX1 + 0.8, -BY - 0.6, BZ + 1.2), (BX1 + 0.8, BY + 0.6, BZ + 1.2)], h=1.8, step=3.2)
for sg in (1, -1): N.railing(P, M, [(BX0, sg * (BY + 0.6), BZ + 1.2), (BX1 + 0.8, sg * (BY + 0.6), BZ + 1.2)], h=1.8, step=3.2)
UX0, UX1, UY, UZ = -64.0, -52.0, 8.0, BZ + 7.0
P.box(((UX0 + UX1) / 2, 0, (BZ + 1.2 + UZ) / 2), (UX1 - UX0, 2 * UY, UZ - BZ - 1.2), M.HOUSED)
P.box(((UX0 + UX1) / 2, 0, UZ + 0.3), (UX1 - UX0 + 1.0, 2 * UY + 1.0, 0.6), M.HOUSE)
N.window_band(P, M, UX1, -6.0, 6.0, UZ - 4.0, UZ - 1.6, 4, rake=0.4, face=1)
# the exhaust stacks either side of the upper deckhouse (sooty tops)
for sg in (1, -1):
    P.cyl((-60.0, sg * 13.0, BZ + 4.6), 2.0, 7.0, M.HOUSE, 'Z', seg=20)
    P.cyl((-60.0, sg * 13.0, BZ + 8.6), 2.05, 1.2, M.SOOTN, 'Z', seg=20)
    P.cyl((-60.0, sg * 13.0, BZ + 9.25), 1.5, 0.2, M.BLK, 'Z', seg=20)
    P.box((-60.0, sg * 13.0, BZ + 3.0), (4.4, 1.0, 1.0), M.HOUSED)
    N.vent(P, M, (-46.0, sg * 15.0, BZ + 1.2), r=0.9, h=1.4)
    N.whip(P, M, (-66.0, sg * 18.0, BZ + 1.2), 11.0, r=0.13, tilt=(-0.1, sg * 0.05))
# the mast (the game's: from the upper deckhouse, its light), a yard, the surface radar
MX = -56.0
strut(P, (MX, 0, UZ + 0.6), (MX, 0, UZ + 17.0), 0.55, M.HOUSED, seg=10, r2=0.35)
for sg in (1, -1): strut(P, (MX - 4.0, sg * 4.0, UZ + 0.6), (MX, 0, UZ + 9.0), 0.3, M.HOUSED, seg=8)
P.box((MX, 0, UZ + 11.0), (0.8, 12.0, 0.5), M.HOUSED)
for sg in (1, -1): P.box((MX, sg * 5.6, UZ + 10.3), (0.7, 0.7, 0.7), M.GLOWT if sg > 0 else M.GRNL)
N.radar_array(P, M, (MX + 1.0, 0, UZ + 12.6), w=7.0, h=1.2, rz=0.9)
P.box((MX + 1.0, 0, UZ + 12.4), (2.4, 2.4, 0.4), M.HOUSED)
P.cyl((MX, 0, UZ + 17.6), 0.6, 0.8, M.GLOWT, 'Z', seg=10)                                       # the masthead light (the game's)

# ---- the stern: the kedge anchor's winch, bollards, rails, the ensign staff ----------------------------------------------
for sg in (1, -1):
    N.bollard(P, M, (-66.0, sg * 18.0, dz(-66.0)))
P.cyl((-67.6, 0, dz(-67.6) + 1.8), 2.0, 6.0, M.GMET, 'Y', seg=20)                              # the stern winch drum
for sg in (1, -1): P.box((-67.6, sg * 3.5, dz(-67.6) + 1.4), (3.0, 0.8, 2.8), M.HULLD)
strut(P, (-67.8, 9.0, dz(-67.8)), (-69.0, 9.0, dz(-67.8) + 7.0), 0.25, M.HOUSED, seg=8)
N.railing(P, M, [(-67.6, -Hh.half(-67.6, D) + 0.8, D), (-67.6, -6.0, D)], h=2.6, step=3.4)
N.railing(P, M, [(-67.6, 6.0, D), (-67.6, Hh.half(-67.6, D) - 0.8, D)], h=2.6, step=3.4)

hull = P.finish(0.22)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
N.afloat(Hh, FAC, a=94.0, b=60.0, cx=0.0, foam_w=2.6, foam_k=(3.0, 2.4))
RH.run([], prod=None)
