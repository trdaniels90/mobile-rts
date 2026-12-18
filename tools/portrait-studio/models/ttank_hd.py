"""Soviet Tesla Tank, HUD portrait model (Phase 2.5). Offline only: the game's Tesla Tank stays models.js tankHull/teslaTurret.

The game's design, detailed: a mobile Tesla Coil on a medium tracked hull (data.js 21 x 15 px: 84 x 60 design units). The hull is
the game's standard tank hull (tracks either side, a box hull over them with the side's colour, a slatted engine deck at the
back, headlights at the front corners, a tool box); the turret (teslaTurret) a low armoured drum in the side's colour under a
big steel dome wound with copper bands, a glowing cap at its crown that the bolt leaves from, blue insulators either side, a
small mantlet at the front and an aerial at the back. Here the emitter is built to read at HUD size: the dome's copper winding,
a stack of ceramic insulators on its crown, a corona ring and the glowing electrode, blue side insulators with lit tips and
their feed cables. The hull in the approved Soviet finish (the Heavy Tank's near-black armour, oxblood red), with the detail of
the approved vehicles: layered glacis, bolted skirts, real running gear, external fuel drums, grilles, mud and wear.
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
RH.MATS.append(pbr('copper_k', (0.55, 0.22, 0.08), 0.9, 0.34, edge=ST['edge'] * 0.5, mottle=ST['mottle'] * 1.2, grain=ST['grain'] * 0.8, ao=ST['ao'] * 0.7)); COP = len(RH.MATS) - 1
RH.MATS.append(pbr('copperd_k', (0.3, 0.11, 0.04), 0.85, 0.42, edge=ST['edge'] * 0.4, mottle=ST['mottle'], ao=ST['ao'])); COPD = len(RH.MATS) - 1
RH.MATS.append(pbr('dome_k', (0.24, 0.25, 0.27), 0.8, 0.3, edge=ST['edge'] * 0.6, mottle=ST['mottle'] * 1.1, grain=ST['grain'], ao=ST['ao'], panel=0.05)); DOME = len(RH.MATS) - 1
RH.MATS.append(pbr('ceramic_k', (0.62, 0.6, 0.55), 0.0, 0.22, edge=ST['edge'] * 0.3, mottle=ST['mottle'] * 0.5, ao=ST['ao'])); CER = len(RH.MATS) - 1
RH.MATS.append(pbr('insblue_k', (0.04, 0.16, 0.42), 0.1, 0.2, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 0.5, ao=ST['ao'])); INSB = len(RH.MATS) - 1
RH.MATS.append(pbr('arc_k', (0.25, 0.55, 1.0), 0.0, 0.2, ao=0, emit=(0.22, 0.75, 2.4))); ARC = len(RH.MATS) - 1
RH.MATS.append(pbr('arcd_k', (0.3, 0.6, 1.0), 0.0, 0.2, ao=0, emit=(0.5, 1.1, 2.4))); ARCD = len(RH.MATS) - 1

# ---- Hull (x -42..42 forward, y -30..30 with +y the tank's left, z up) ---------------------------------------------------
H = Part('hull')
DECK, SIDE, BOT, YS = 25.0, 21.0, 9.0, 29.5
XR, XG, XN = -40.0, 18.0, 42.0                   # the rear plate, the glacis's top edge, the nose
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(XR - 1.5, 19.5, BOT), (XR, 20.5, DECK - 0.8), (XR + 0.8, 19.5, DECK), (XG, 19.5, DECK),
                                                       (34.0, 19.5, 17.5), (XN, 19.0, 11.0), (XN - 2.0, 18.0, 6.0), (XR, 18.0, 6.0)]], M.ARM)
H.box((0, 0, 8.0), (76, 34, 6), M.DK)                                                    # the belly between the tracks
# sponsons over the tracks: a side box with a sloped top, the front fenders in the side's colour curving down, bolted skirts
def xs(x, zb, zt, y0=19.0, y1=YS, sl=2.4): return [(x, y0, zb), (x, y1, zb), (x, y1, zt - sl), (x, y1 - sl, zt), (x, y0, zt)]
for (a, b) in [((-38.0, 13.5, SIDE), (32.0, 13.5, SIDE))]:
    for s in (1, -1): H.hull([(x, s * y, z) for (x, y, z) in xs(*a) + xs(*b)], M.ARM)
FEND = [(32.0, 13.5, SIDE), (36.0, 13.6, SIDE - 0.6), (39.5, 14.0, SIDE - 2.2), (42.5, 14.6, SIDE - 4.8), (44.5, 15.4, SIDE - 7.4)]
for (a, b) in zip(FEND, FEND[1:]):
    for s in (1, -1): H.hull([(x, s * y, z) for (x, y, z) in xs(*a, sl=min(2.4, a[2] - a[1] - 1)) + xs(*b, sl=min(2.4, b[2] - b[1] - 1))], M.TEAM)
for s in (1, -1):
    H.hull([(x, s * y, z) for (x, y, z) in [(-42.5, 19.0, 13.5), (-42.5, YS - 0.5, 13.5), (-42.5, YS - 0.5, SIDE - 3.0), (-41.5, YS - 3.0, SIDE), (-41.5, 19.0, SIDE),
                                             (-38.0, 19.0, 13.5), (-38.0, YS, 13.5), (-38.0, YS, SIDE - 2.4), (-38.0, YS - 2.4, SIDE), (-38.0, 19.0, SIDE)]], M.TEAM)
    for (x0, x1) in ((-37.0, -16.5), (-15.5, 5.5), (6.5, 31.0)):                          # three bolted skirt plates a side
        dkit.plate(H, M, ((x0 + x1) / 2, s * (YS + 0.45), 16.2), (x1 - x0, 0.9, 4.6), M.ARM, nb=(6, 2), axis='Y' if s > 0 else '-Y', br=0.3)
    H.hull([(x, s * y, z) for y in (YS + 0.3, YS + 1.3) for (x, z) in [(-12.0, 13.8), (2.0, 13.8), (2.0, SIDE - 2.6), (-12.0, SIDE - 2.6)]], M.TEAM)   # the emblem plate
    for x in (-24.0, 0.0, 24.0): H.box((x, s * 20.8, SIDE + 1.2), (8.0, 2.6, 2.4), M.ARM)   # boxes against the upper hull side
# the glacis: a full plate, a bolted applique over its middle with the centre seam, the driver's hatch and periscopes, spare links
GA = math.atan2(DECK - 17.5, 34.0 - XG); GF = slope_frame(XG, DECK, GA); GL = math.hypot(34.0 - XG, DECK - 17.5)
NA = math.atan2(17.5 - 11.0, XN - 34.0); NF = slope_frame(34.0, 17.5, NA); NL = math.hypot(XN - 34.0, 17.5 - 11.0)
H.box((GL / 2, 0, 0.45), (GL - 0.6, 37.0, 0.9), M.ARM, F=GF)
dkit.plate(H, M, (GL * 0.55, -6.5, 1.3), (GL * 0.7, 18.0, 0.9), M.ARM, F=GF, nb=(4, 3), br=0.3)
kit.hatch(H, M, (XG + 3.2, 10.0, DECK - 1.0), 3.0)
for dy in (-2.6, 0.0, 2.6): kit.periscope(H, M, (XG + 0.6, 10.0 + dy, DECK - 0.2), 0.0, 2.0)
H.box((NL / 2, 0, 0.5), (NL - 0.6, 36.0, 1.0), M.ARM, F=NF)
for y in (-12.0, -8.0, 8.0, 12.0): H.box((NL * 0.5, y, 1.3), (2.4, 3.4, 1.0), M.TRACK, F=NF); H.box((NL * 0.5, y, 1.85), (0.7, 2.8, 0.4), M.STEEL, F=NF)
H.box((NL * 0.5, 0, 1.15), (0.8, 30.0, 0.6), M.DK, F=NF)
for s in (1, -1):
    H.box((XN + 0.6, s * 12.0, 8.6), (2.0, 2.4, 2.4), M.PARK); H.cyl((XN + 1.2, s * 12.0, 8.6), 0.9, 2.8, M.DK, 'Y', seg=12)   # tow eyes
    kit.lamp(H, M, (37.5, s * 22.5, SIDE + 0.8), 1, r=1.3)
    for dy in (-1.7, 1.7): H.box((39.0, s * 22.5 + dy, SIDE + 0.8), (0.3, 0.3, 3.2), M.DK)
    H.box((39.2, s * 22.5, SIDE + 2.4), (1.0, 3.6, 0.3), M.DK)
    dkit.smoke_rack(H, M, (22.0, s * 18.5, DECK + 0.4), s * 0.5)
dkit.weld(H, M, (XG, -18.5, DECK + 0.1), (XG, 18.5, DECK + 0.1), r=0.3, step=0.9, mi=M.ARM)
# the engine deck: raised, two grilles in frames, hinges; exhausts and two external fuel drums on the rear plate
EZ = DECK + 3.2
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(XR + 0.5, 18.8, DECK - 0.5), (XR + 1.5, 18.8, EZ - 1.2), (XR + 2.8, 16.5, EZ), (-21.0, 16.5, EZ), (-19.5, 18.8, EZ - 1.2), (-19.0, 18.8, DECK - 0.5)]], M.ARM)
for s in (1, -1):
    kit.grille(H, M, (-29.5, s * 8.2, EZ + 0.1), 14.0, 11.0, n=9, along='X')
    for dx in (-7.4, 7.4): H.box((-29.5 + dx, s * 8.2, EZ + 0.7), (1.2, 12.4, 1.2), M.ARM)
    for dy in (-5.9, 5.9): H.box((-29.5, s * 8.2 + dy, EZ + 0.7), (15.6, 1.2, 1.2), M.ARM)
    H.box((-21.8, s * 8.2, EZ + 1.1), (1.2, 9.0, 0.8), M.DK)
    H.cyl((XR - 1.6, s * 14.0, 17.0), 1.8, 3.4, M.GMET, 'X', seg=16); H.cyl((XR - 3.4, s * 14.0, 17.0), 1.2, 0.4, M.BLK, 'X', seg=14)
    H.box((XR - 1.2, s * 14.0, 19.8), (2.4, 4.6, 1.4), M.RUST)
    H.cyl((XR - 3.4, s * 6.0, 19.6), 3.0, 11.0, M.DRAB, 'Y', seg=24)                      # the fuel drums, across the back
    for dy in (-3.4, 3.4): H.cyl((XR - 3.4, s * 6.0 + dy, 19.6), 3.15, 0.5, M.DK, 'Y', seg=24)
    for z in (17.0, 22.4): H.box((XR - 1.8, s * 6.0, z), (2.6, 12.0, 0.6), M.STRAP)
    H.box((XR - 0.6, s * 6.0, 15.4), (1.6, 11.6, 1.2), M.DK)
H.box((XR - 0.8, 0, 10.5), (1.6, 26.0, 2.4), M.DK)                                       # the tow bar
for x in (-14.0, 8.0): H.box((x, 0, DECK + 0.05), (0.4, 37.0, 0.2), M.DK)                  # deck seams
kit.toolbox(H, M, (-14.0, -22.0, SIDE + 1.6), (14.0, 3.2, 3.0), M.ARM)
H.cyl((-2.0, 23.6, SIDE + 0.6), 1.1, 26.0, M.WOOD, 'X', seg=12)                           # an unditching beam
for x in (-12.0, 8.0): H.box((x, 23.6, SIDE + 0.6), (0.8, 2.6, 2.6), M.STRAP)
kit.jerry(H, M, (-36.0, -21.5, DECK + 2.6))
# running gear: five road wheels a side, return rollers, the sprocket at the back, the idler at the front; mud
kit.tracks(H, M, [-27.0 + i * 13.5 for i in range(5)], 5.0, [(-37.5, 8.8, 3.8), (38.0, 8.8, 3.8)], yt=23.0, tw=12.0, rollers=(-20.0, 0.0, 20.0), roller_z=13.0,
           wheel_face=28.6, spokes=6)
for s in (1, -1):
    H.box((0.0, s * 23.0, 0.6), (70.0, 12.0, 0.5), MUD)
    for x in (-37.5, 38.0): H.cyl((x, s * 28.9, 8.2), 2.4, 0.3, MUD, 'Y', seg=16)
    H.box((XR - 0.6, s * 23.0, 11.0), (0.6, 12.0, 5.0), M.RUB)
hull = H.finish(0.5)

# ---- the turret: the drum, the dome wound with copper, the emitter (about its pivot on the deck) -----------------------------
T = Part('turret')
DR, DH = 20.0, 8.0                                         # the drum's radius and height
T.cyl((0, 0, 0.6), DR + 1.0, 1.2, M.DK, 'Z', seg=64)       # the turret ring
T.cyl((0, 0, 1.2 + DH / 2), DR, DH, M.TEAM, 'Z', seg=64)   # the drum, in the side's colour
T.cyl((0, 0, 1.6), DR + 0.25, 0.8, M.TEAMD, 'Z', seg=64)
# its armour segments' bolts
for k in range(24):
    a = 2 * math.pi * k / 24; F = Matrix.Translation(((DR + 0.1) * math.cos(a), (DR + 0.1) * math.sin(a), DH + 0.2)) @ Matrix.Rotation(a, 4, 'Z')
    T.cyl((0, 0, 0), 0.32, 0.5, M.DK, 'X', seg=8, F=F)
for k in range(8):
    a = 2 * math.pi * k / 8 + 0.2; T.box((DR * math.cos(a), DR * math.sin(a), 1.2 + DH / 2), (0.4, 0.6, DH - 1.2), M.TEAMD, rz=a)
T.cyl((0, 0, 1.2 + DH + 0.3), DR - 0.5, 0.6, M.DK, 'Z', seg=64)
Z0 = 1.2 + DH + 0.6                                         # the dome's foot
DOMEH = 21.0
# the dome: a body of revolution (lofted along x, stood up), the emitter's stack on its crown
UP = Matrix.Translation((0, 0, Z0)) @ Matrix.Rotation(-math.pi / 2, 4, 'Y')   # (local +x up)
prof = [(0.0, DR - 1.2), (3.0, DR - 1.0), (7.0, DR - 2.2), (11.0, DR - 4.6), (15.0, DR - 8.6), (18.5, DR - 13.2), (20.5, 4.6), (DOMEH, 3.6)]
keys = [(h, 0.0, r, r, r, 2.0) for (h, r) in prof]
sloft(T, keys, DOME, n=64, sub=6, F=UP)
for k in range(9): band(T, keys, 2.0 + k * 1.05, 0.62, COP, grow=0.3, n=64, F=UP)        # the copper winding
band(T, keys, 1.2, 0.6, COPD, grow=0.45, n=64, F=UP); band(T, keys, 11.6, 0.7, COPD, grow=0.45, n=64, F=UP)
band(T, keys, 14.4, 0.5, M.DK, grow=0.25, n=64, F=UP)                                     # the seam
for k in range(12):                                                                       # ribs up the dome
    a = 2 * math.pi * k / 12 + 0.13
    pts = [dkit.surf(keys, h, a, grow=0.15, F=UP) for h in (12.2, 14.0, 16.0, 18.0, 19.6)]
    for p, q in zip(pts, pts[1:]): strut(T, p, q, 0.28, M.GMET, seg=6)
TOP = Z0 + DOMEH
for k in range(4):                                                                        # the insulator stack on the crown
    T.cyl((0, 0, TOP + 0.6 + k * 1.3), 3.4 - 0.25 * k, 0.6, CER, 'Z', seg=32); T.cyl((0, 0, TOP + 1.25 + k * 1.3), 2.0, 0.7, INSB, 'Z', seg=24)
ZC = TOP + 6.2
T.cyl((0, 0, ZC - 0.4), 1.4, 1.4, COP, 'Z', seg=20)
for k in range(32):                                                                       # the corona ring (a torus of short segments)
    a0 = 2 * math.pi * k / 32; a1 = 2 * math.pi * (k + 1) / 32; R = 4.6
    strut(T, (R * math.cos(a0), R * math.sin(a0), ZC + 0.6), (R * math.cos(a1), R * math.sin(a1), ZC + 0.6), 0.75, M.CHROME, seg=10)
for k in range(4):
    a = k * math.pi / 2 + math.pi / 4; strut(T, (0, 0, ZC + 0.6), (4.2 * math.cos(a), 4.2 * math.sin(a), ZC + 0.6), 0.3, M.GMET, seg=6)
_bm = __import__('bmesh'); _r0 = _bm.ops.create_uvsphere(T.bm, u_segments=40, v_segments=20, radius=3.8, matrix=Matrix.Translation((0, 0, ZC + 4.4)))
T._tag(_r0['verts'], ARC, smooth=True)
for k in range(6):                                                                        # little discharge points round the orb
    a = k * math.pi / 3 + 0.3; strut(T, (3.6 * math.cos(a), 3.6 * math.sin(a), ZC + 4.0), (5.2 * math.cos(a), 5.2 * math.sin(a), ZC + 5.0), 0.16, M.CHROME, seg=6)
    T.cyl((5.3 * math.cos(a), 5.3 * math.sin(a), ZC + 5.1), 0.35, 0.4, ARCD, 'Z', seg=8)
import random as _r
_g = _r.Random(4)
for k in range(5):                                                                        # crackling arcs from the electrode to the corona ring
    a = k * 2 * math.pi / 5 + 0.5; pts = []
    for i in range(7):
        t = i / 6; r = 3.4 + (4.6 - 3.4) * t; z = ZC + 3.6 + (0.6 - 3.0) * t
        pts.append((r * math.cos(a + _g.uniform(-0.12, 0.12)), r * math.sin(a + _g.uniform(-0.12, 0.12)), z + (_g.uniform(-0.5, 0.5) if 0 < i < 6 else 0)))
    tube(T, pts, 0.11, ARC, seg=6)
# the side insulators: blue ceramic stacks on brackets either side of the drum, lit tips, cables up to the dome's winding
for s in (1, -1):
    y = s * (DR + 2.6)
    T.box((-3.0, s * (DR + 1.0), 4.0), (5.0, 3.0, 3.0), M.ARM)
    T.cyl((-3.0, y, 6.0), 1.8, 1.2, M.DK, 'Z', seg=20)
    for k in range(5): T.cyl((-3.0, y, 7.0 + k * 1.1), 1.7 - 0.12 * k, 0.55, INSB, 'Z', seg=24); T.cyl((-3.0, y, 7.55 + k * 1.1), 0.9, 0.55, CER, 'Z', seg=16)
    T.cyl((-3.0, y, 13.0), 0.5, 1.0, COP, 'Z', seg=12); T.cyl((-3.0, y, 13.9), 0.75, 0.8, ARC, 'Z', seg=16)
    tube(T, [(-3.0, y, 13.4), (-3.5, s * (DR + 1.8), 15.0), (-4.5, s * (DR - 0.6), Z0 + 3.0)], 0.35, M.BLK, seg=8)
# the mantlet at the front: a small armoured housing with a sensor lens; a periscope sight; the aerial and stowage at the back
T.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(DR - 2.0, 6.0, 1.4), (DR + 4.0, 5.0, 2.0), (DR + 4.6, 4.2, 6.6), (DR - 2.0, 5.0, 8.2)]], M.ARM)
T.cyl((DR + 4.7, 0, 4.8), 1.6, 0.6, M.DK, 'X', seg=20); T.cyl((DR + 5.0, 0, 4.8), 1.1, 0.2, M.LENS, 'X', seg=20)
for s in (1, -1): T.box((DR + 4.4, s * 3.0, 3.0), (0.6, 0.6, 0.6), M.DK)
kit.periscope(T, M, (DR - 4.0, -9.0, DH + 1.0), 0.0, 2.6)
T.box((-DR - 2.0, 0, 5.4), (5.0, 22.0, 7.4), M.ARM)                                      # the bustle: a capacitor box with fins
for k in range(9): T.box((-DR - 4.7, -9.6 + k * 2.4, 5.4), (0.6, 0.7, 6.4), M.GMET)
T.box((-DR - 2.0, 0, 9.3), (5.4, 22.4, 0.5), M.DK)
kit.aerial(T, M, (-DR - 1.4, 9.0, 9.4), 18.0)
kit.hatch(T, M, (-8.0, -10.0, DH + 0.6), 2.8)
turret = T.finish(0.3)
B = Part('barrel'); B.box((0, 0, 0), (0.1, 0.1, 0.1), M.DK); barrel = B.finish(0.01)

RH.rig([hull], [turret], [barrel], turret_at=(-4.0, 0.0, DECK), gun_at=(0.0, 0.0, 4.0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('tt_star_%d' % s), 'tt_star', (-5.0 * RH.DU, s * 40 * RH.DU, 17.4 * RH.DU), (0, -s, 0), 4.4, lift=0.15)
RH.run([], prod=None)
