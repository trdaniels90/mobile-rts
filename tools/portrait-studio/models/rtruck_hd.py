"""Rebel Radar Truck, HUD portrait model (Phase 2.3, detailed in Phase 2.4). Offline only: the game's Radar Truck stays the
voxel model built by tools/blender/radartruck.py (models.js rtruckModel and rtruckAntennaModel).

The game's design, detailed (radartruck.py's notes): a box-bodied utility truck. A short squared nose with a charcoal grille
and bumper, an upright cab with a khaki canvas sun cover on its roof; behind it a tall closed shelter box, faded olive, the
team colour across its roof, welded ribs standing proud on both sides, a door and vents on each side, a ladder at the
back; on the shelter roof a mast carrying the antenna: a long team-colour bar with four elements on it (it turns in the
game). Twin rear wheels. 68 x 44 design units (data.js 17 x 11 px).

Phase 2.4 (owner: "improve the radar assembly and equipment; increase the vehicle's visual size within its portrait;
preserve its improvised military identity"): the antenna is a real array: a lattice mast section on a bolted base, a turning
head (a gearbox drum, a slip-ring housing and a counterweight), the team-colour boom as a box girder, four yagi elements on
it (booms with rows of dipoles) and their feed cables; on the shelter roof a generator with louvres and an exhaust, an air
conditioner, cable drums, a rack of spare antenna sections and a whip aerial. The truck: a squared nose with a framed grille,
bumper and tow hooks, a split windscreen, framed doors and mirrors, the canvas sun cover on hoops with straps; the shelter's
ribs, a door with steps, vents, a scrap plate patch, a cable reel and jerry cans, leaf springs, twin rear tyres, mudguards.
The camera frames the truck's body (studio.py fitz), the array rising above it.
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
MUD = add('mud_rt', (0.075, 0.058, 0.04), 0.0, 0.95, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2.4, ao=ST['ao'], panel=0.2)
SCRAP = add('scrap_rt', (0.1, 0.098, 0.088), 0.22, 0.66, edge=ST['edge'] * 0.32, dark=ST['dark'], mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.5, ao=ST['ao'], panel=0.14, wear=ST['wear'] * 0.7)
H = Part('hull')
WR, WW = 8.2, 6.4
WZ = WR + 0.2
YB = 20.0
AXF, AXR = 22.0, -22.0
# ---- chassis, leaf springs, axles -----------------------------------------------------------------------------------------
for s in (1, -1): H.box((0, s * 8.0, 10.4), (72.0, 2.6, 3.0), M.DK)
H.box((0, 0, 11.6), (72.0, 22.0, 1.6), M.PARK)
for x in (AXF, AXR):
    H.cyl((x, 0, WZ), 1.2, 30.0, M.DK, 'Y', seg=12); H.cyl((x - 1.4, 0, WZ), 2.4, 3.6, M.PARK, 'X', seg=14)
    for s in (1, -1): kit.leaf_spring(H, M, x, s * 8.0, WZ + 1.4, 16.0, leaves=5, t=0.5, w=2.4, arch=0.8)
H.box((35.6, 0, 10.0), (3.0, 40.0, 3.6), M.GMET)                                                                    # the bumper
for s in (1, -1):
    H.box((35.0, s * 6.0, 7.8), (2.6, 1.6, 2.4), M.DK); H.cyl((36.4, s * 6.0, 7.8), 0.9, 2.0, M.RUST, 'Y', seg=10)   # tow hooks
    for x in (35.6,): H.box((x, s * 15.0, 10.0), (3.2, 2.0, 3.8), M.DK)
# ---- the nose (x 24..36): squared, a framed grille, headlights in their bezels ------------------------------------------
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(23.0, 15.6, 12.0), (35.6, 15.6, 12.0), (35.6, 15.0, 20.4), (34.6, 14.2, 21.4), (23.0, 14.4, 22.0)]], M.ARM)
H.box((29.0, 0, 21.9), (11.0, 0.5, 0.3), M.DK)
for s in (1, -1):
    for k in range(4): H.box((26.0 + k * 1.6, s * 15.65, 18.0), (0.6, 0.3, 3.2), M.BLK)
H.box((36.0, 0, 16.2), (1.0, 22.0, 7.6), M.GMET)                                                                    # the grille's frame
H.box((36.3, 0, 16.2), (0.4, 19.0, 6.0), M.BLK)
for k in range(9): H.box((36.6, -8.6 + k * 2.15, 16.2), (0.4, 0.8, 6.0), M.GMET)
for s in (1, -1):
    kit.lamp(H, M, (36.2, s * 13.2, 18.0), 1, r=1.5)
    H.box((36.2, s * 13.2, 15.4), (0.8, 2.0, 0.8), M.AMBER)
    # front mudguards, squared (the game's), with mud flaps
    H.hull([(x, s * y, z) for x in (AXF - WR - 1.6, AXF + WR + 1.6) for y in (12.0, YB + 0.4) for z in (WZ + WR + 0.6, WZ + WR + 2.0)], M.ARM)
    H.hull([(x, s * y, z) for (x, z) in ((AXF + WR + 1.6, WZ + WR + 2.0), (AXF + WR + 3.2, WZ + 2.0)) for y in (12.0, YB + 0.4) for dx in (0, -0.6) for x in (x + dx,)], M.ARM)
    H.box((AXF - WR - 1.4, s * (YB - 2.4), WZ - 1.0), (0.4, 5.0, 6.0), M.BLK)
# ---- the cab (x 8..24): upright, a split windscreen, framed doors, mirrors; the canvas sun cover on hoops ----------------
CB0, CB1, ROOF, BELT = 8.0, 24.0, 32.0, 21.6
H.box(((CB0 + CB1) / 2, 0, (12.0 + ROOF) / 2), (CB1 - CB0, 2 * YB, ROOF - 12.0), M.ARM)
for s in (1, -1):
    kit.pane(H, M, (CB1 + 0.4, BELT + 0.8), (CB1 + 0.4, ROOF - 1.4), s * 1.1, s * (YB - 2.2))
    H.box((CB1 + 0.5, s * (YB - 1.4), (BELT + ROOF) / 2), (0.6, 1.6, ROOF - BELT), M.DK)                             # the windscreen's outer posts
    H.box((15.6, s * (YB + 0.05), (BELT + ROOF) / 2 + 0.2), (10.0, 0.4, ROOF - BELT - 2.8), M.GLASS)
    for (a, b) in (((10.4, BELT + 0.8), (10.4, ROOF - 1.0)), ((10.4, ROOF - 1.0), (20.8, ROOF - 1.0)), ((20.8, ROOF - 1.0), (20.8, BELT + 0.8)), ((10.4, BELT + 0.8), (20.8, BELT + 0.8))):
        kit.bar(H, (a[0], s * (YB + 0.3), a[1]), (b[0], s * (YB + 0.3), b[1]), 0.6, 0.5, M.DK, up=(0, s, 0))
    for x in (CB0 + 0.8, CB1 - 0.8): H.box((x, s * (YB + 0.1), 21.0), (0.3, 0.3, 18.0), M.BLK)
    H.box((CB0 + 0.8 + 8.0, s * (YB + 0.1), 12.6), (16.0, 0.3, 0.3), M.BLK)
    H.box((19.6, s * (YB + 0.35), BELT - 1.2), (2.0, 0.5, 0.6), M.CHROME)
    for z in (15.0, 20.0): H.box((CB1 - 0.4, s * (YB + 0.35), z), (1.2, 0.6, 1.4), M.PARK)
    kit.mirror(H, M, (CB1 + 0.2, s * (YB - 0.4), BELT + 2.0), s, arm=3.6, h=4.6, w=2.2)
    H.box((CB0 + 4.0, s * (YB - 0.6), 11.2), (5.0, 2.0, 0.6), M.PARK)
H.box((CB1 + 0.5, 0, (BELT + ROOF) / 2), (0.6, 1.0, ROOF - BELT - 0.6), M.DK)
for s in (1, -1): kit.rod(H, (CB1 + 0.8, s * 3.0, BELT + 1.0), (CB1 + 0.8, s * 8.0, BELT + 5.0), 0.16, M.BLK, seg=5)   # wipers
kit.plate(H, M, (13.0, YB + 0.45, 16.4), (6.0, 0.5, 4.6), M.RUST, face='Y', s=1)                                        # a scrap plate on the door
H.box(((CB0 + CB1) / 2, 0, ROOF + 0.3), (CB1 - CB0 + 0.4, 2 * YB + 0.4, 0.6), M.DK)
kit.tarp(H, M.CANV, (CB0 - 0.4, -YB - 0.6, ROOF + 0.6), (CB1 + 1.2, YB + 0.6, ROOF + 3.4), sag=0.7, n=4, seed=3)
for x in (CB0 + 1.0, (CB0 + CB1) / 2, CB1 - 0.4):
    H.box((x, 0, ROOF + 3.25), (0.6, 2 * YB + 1.4, 0.35), M.STRAP)
    for s in (1, -1): H.box((x, s * (YB + 0.75), ROOF + 1.8), (0.6, 0.3, 3.0), M.STRAP)
# ---- the shelter (x -36..8, 32 high): ribs proud on both sides, the team colour across its roof -------------------------
SX0, SX1, SZ0, SZ1 = -36.0, 8.0, 12.0, 44.0
H.box(((SX0 + SX1) / 2, 0, (SZ0 + SZ1) / 2), (SX1 - SX0, 2 * YB, SZ1 - SZ0), M.ARM)
H.box(((SX0 + SX1) / 2, 0, SZ1 + 1.8), (SX1 - SX0, 2 * YB, 3.6), M.TEAM)                                            # the team-colour roof
H.box(((SX0 + SX1) / 2, 0, SZ1 + 0.1), (SX1 - SX0 + 0.5, 2 * YB + 0.5, 0.6), M.DK)
for x in (-30.0, -10.0):
    H.box((x, 0, (SZ0 + SZ1) / 2 + 1.6), (3.2, 2 * YB + 3.0, SZ1 - SZ0 - 3.4), M.OLD)                              # welded ribs
    for s in (1, -1):
        kit.weld(H, M, (x - 1.7, s * (YB + 0.1), SZ0 + 2.0), (x - 1.7, s * (YB + 0.1), SZ1 - 1.6), r=0.24, step=0.7, seed=int(x))
for s in (1, -1):
    for z in (SZ0 + 0.4, 28.0): H.box(((SX0 + SX1) / 2, s * (YB + 0.05), z), (SX1 - SX0, 0.3, 0.3), M.BLK)          # panel seams
    for x in (-20.0, 0.0): H.box((x, s * (YB + 0.05), (SZ0 + SZ1) / 2), (0.3, 0.3, SZ1 - SZ0), M.BLK)
for s in (1, -1):
    H.box((-20.0, s * (YB + 0.25), 25.0), (8.4, 0.5, 20.4), M.DK)                                                    # the door
    H.box((-20.0, s * (YB + 0.4), 25.0), (7.6, 0.4, 19.6), M.ARM)
    for z in (18.0, 32.0): H.box((-24.2, s * (YB + 0.6), z), (0.8, 0.6, 2.0), M.PARK)
    H.box((-17.0, s * (YB + 0.75), 25.0), (0.8, 0.6, 2.4), M.CHROME)
    H.box((-20.0, s * (YB + 0.55), 30.0), (4.0, 0.3, 2.6), M.GLASS)
    for k in range(2): H.box((-20.0, s * (YB + 1.6 + k * 1.4), 11.6 - k * 2.6), (7.0, 1.4, 0.5), M.PARK)            # the folding steps
    H.box((2.0, s * (YB + 0.4), 38.0), (4.0, 0.8, 6.0), M.BLK)                                                       # vents
    for k in range(5): H.box((2.0, s * (YB + 0.8), 35.6 + k * 1.2), (3.6, 0.3, 0.4), M.DK)
    H.box((2.0, s * (YB + 0.3), 18.0), (3.0, 1.0, 3.0), M.DK); H.cyl((2.0, s * (YB + 1.0), 18.0), 0.9, 0.6, M.PARK, 'Y', seg=10)   # power socket
kit.plate(H, M, (-26.0, YB + 0.45, 18.0), (7.0, 0.5, 5.0), M.RUST, face='Y', s=1)
kit.plate(H, M, (-4.0, -(YB + 0.45), 22.0), (6.0, 0.5, 6.0), SCRAP, face='Y', s=-1)
H.box((SX0 - 0.6, 0, 26.0), (1.2, 8.0, 0.6), M.STEEL)
for z in range(14, 44, 4): H.box((SX0 - 1.4, 0, z), (0.6, 7.0, 0.6), M.STEEL)                                        # the ladder at the back
for y in (-3.6, 3.6): H.box((SX0 - 1.4, y, 28.0), (0.6, 0.6, 32.0), M.STEEL)
H.cyl((SX0 + 4.0, -(YB + 2.0), 20.0), 3.6, 2.4, M.DK, 'Y', seg=24); H.cyl((SX0 + 4.0, -(YB + 2.0), 20.0), 2.4, 2.6, M.RUB, 'Y', seg=20)
for x in (-6.0, -2.0): kit.jerry(H, M, (x, YB + 1.0, 15.6), mi=M.OLD if x < -4 else M.RUST)
H.box((-4.0, YB + 1.2, 18.4), (9.0, 0.5, 0.5), M.STEEL)
for s in (1, -1): H.box((SX0 - 0.3, s * (YB - 2.0), 14.0), (0.6, 2.0, 1.4), M.REDL)
# ---- equipment on the shelter roof: a generator, an air conditioner, cable drums, spare antenna sections, a whip --------
RZ = SZ1 + 3.6
for s in (1, -1): H.box(((SX0 + SX1) / 2, s * (YB - 0.6), RZ + 1.0), (SX1 - SX0 - 1.0, 0.5, 0.5), M.STEEL)          # roof rails
for x in range(-34, 8, 7):
    for s in (1, -1): H.box((x, s * (YB - 0.6), RZ + 0.5), (0.5, 0.5, 1.0), M.STEEL)
GX0 = -30.0
H.box((GX0, 9.0, RZ + 3.0), (9.0, 8.0, 6.0), M.DRAB); H.box((GX0, 9.0, RZ + 6.15), (9.4, 8.4, 0.3), M.DK)              # the generator
for k in range(6): H.box((GX0 - 3.0 + k * 1.2, 13.05, RZ + 3.0), (0.5, 0.2, 4.0), M.BLK)
H.cyl((GX0 + 3.0, 11.0, RZ + 8.0), 0.6, 4.0, M.RUST, 'Z', seg=10); H.box((GX0 - 2.0, 5.0, RZ + 6.6), (2.0, 1.4, 0.6), M.PARK)
H.box((GX0, 9.0, RZ + 0.3), (10.0, 9.0, 0.6), M.PARK)
H.box((0.0, 10.0, RZ + 2.6), (7.0, 7.0, 5.2), M.OLD)                                                                # the air conditioner
H.cyl((0.0, 10.0, RZ + 5.3), 2.6, 0.3, M.BLK, 'Z', seg=20)
for k in range(4): H.box((0.0, 10.0, RZ + 5.5), (5.0, 0.4, 0.2), M.DK, rz=k * math.pi / 4)
for k in range(5): H.box((3.55, 10.0, RZ + 1.0 + k * 0.8), (0.2, 6.0, 0.4), M.DK)
H.cyl((-2.0, -11.0, RZ + 2.4), 2.4, 4.0, M.DK, 'Y', seg=20); H.cyl((-2.0, -11.0, RZ + 2.4), 1.8, 4.2, M.RUB, 'Y', seg=18)   # cable drums
H.cyl((-30.0, -11.0, RZ + 2.4), 2.4, 4.0, M.DK, 'Y', seg=20); H.cyl((-30.0, -11.0, RZ + 2.4), 1.8, 4.2, M.CANV, 'Y', seg=18)
for k in range(3): H.cyl((-16.0, -14.0 + k * 1.4, RZ + 1.0), 0.55, 18.0, M.STEEL, 'X', seg=8)                       # spare antenna sections
for x in (-24.0, -8.0): H.box((x, -12.6, RZ + 0.8), (1.0, 5.0, 1.6), M.DK)
kit.aerial(H, M, (6.0, -16.0, RZ), 22.0)
kit.rod(H, (-12.0, 2.0, RZ + 0.4), (-26.0, 6.0, RZ + 0.4), 0.45, M.RUB); kit.rod(H, (-12.0, 1.0, RZ + 0.4), (-2.0, 7.0, RZ + 0.4), 0.45, M.RUB)   # cables
# ---- wheels: the front pair, twin rear tyres; rear mudguards -----------------------------------------------------------
for s in (1, -1):
    kit.wheel(H, M, AXF, s * 16.6, s, WZ, WR, WW, tread=24, nuts=6)
    kit.wheel(H, M, AXR, s * 17.2, s, WZ, WR, WW, tread=24, nuts=6); H.cyl((AXR, s * 11.0, WZ), WR, 5.0, M.RUB, 'Y', seg=36)
    H.hull([(x, s * y, z) for x in (AXR - WR - 1.4, AXR + WR + 1.4) for y in (9.0, YB + 0.6) for z in (WZ + WR + 0.6, WZ + WR + 1.8)], M.ARM)
    H.box((AXR - WR - 1.2, s * (YB - 2.0), WZ - 1.0), (0.4, 6.0, 6.0), M.BLK)
hull = H.finish(0.45)

# ---- the antenna: a lattice mast on a bolted base, the turning head, the boom with its four yagi elements -----------------
T = Part('turret')
T.box((0, 0, 0.6), (8.0, 8.0, 1.2), M.DK)
for (x, y) in ((-3.2, -3.2), (3.2, -3.2), (-3.2, 3.2), (3.2, 3.2)): T.cyl((x, y, 1.3), 0.4, 0.4, M.CHROME, 'Z', seg=6)
MH = 9.0
for (x, y) in ((-1.6, -1.6), (1.6, -1.6), (1.6, 1.6), (-1.6, 1.6)): T.box((x, y, 1.2 + MH / 2), (0.6, 0.6, MH), M.PARK)   # the lattice's legs
for k in range(4):
    z0 = 1.2 + k * MH / 4; z1 = z0 + MH / 4
    for (a, b) in (((-1.6, -1.6), (1.6, -1.6)), ((1.6, -1.6), (1.6, 1.6)), ((1.6, 1.6), (-1.6, 1.6)), ((-1.6, 1.6), (-1.6, -1.6))):
        kit.rod(T, (a[0], a[1], z0), (b[0], b[1], z1), 0.18, M.PARK, seg=5)
    T.box((0, 0, z1), (3.8, 3.8, 0.3), M.PARK)
HZ = 1.2 + MH
T.cyl((0, 0, HZ + 1.2), 3.0, 2.4, M.GMET, 'Z', seg=24)                                                            # the gearbox drum
T.cyl((0, 0, HZ + 2.6), 3.4, 0.5, M.DK, 'Z', seg=24)
T.box((2.4, 2.4, HZ + 1.0), (2.4, 2.0, 2.4), M.DK)                                                                # its motor
T.cyl((0, 0, HZ + 3.6), 1.6, 1.8, M.STEEL, 'Z', seg=16)                                                           # the slip-ring housing
BZ_ = HZ + 5.6; BL = 56.0
T.box((0, 0, BZ_), (BL, 4.0, 3.2), M.TEAM)                                                                        # the boom, a box girder
for x in range(-26, 28, 4): T.box((x, 2.05, BZ_), (0.4, 0.2, 3.0), M.TEAMD); T.box((x, -2.05, BZ_), (0.4, 0.2, 3.0), M.TEAMD)
T.box((0, 0, BZ_ + 1.75), (BL + 0.6, 4.4, 0.35), M.DK); T.box((0, 0, BZ_ - 1.75), (BL + 0.6, 4.4, 0.35), M.DK)
T.box((0, 0, HZ + 4.4), (6.0, 5.0, 1.6), M.GMET)                                                                   # the head's saddle
T.box((0, -4.0, BZ_), (4.0, 4.0, 3.6), M.GMET); T.box((0, -6.6, BZ_ - 0.6), (3.4, 2.0, 4.6), M.DK)                    # the counterweight
for x in (-22.0, -10.0, 10.0, 22.0):   # yagi elements: a boom across, rows of dipoles standing on it, a feed box
    T.box((x, 0, BZ_ + 2.6), (2.0, 15.0, 1.4), M.GREY)
    T.box((x, 0, BZ_ + 2.0), (3.0, 3.0, 1.0), M.DK)
    for y in (-6.4, -3.6, -0.8, 2.0, 4.8):
        T.cyl((x, y, BZ_ + 5.6), 0.32, 5.6 - abs(y) * 0.25, M.STEEL, 'Z', seg=6)
        T.cyl((x, y, BZ_ + 3.4), 0.55, 0.6, M.DK, 'Z', seg=8)
    T.box((x - 1.4, 6.8, BZ_ + 2.4), (1.4, 1.6, 2.0), M.OLD)
    kit.rod(T, (x - 1.4, 6.8, BZ_ + 1.4), (x * 0.3, 2.2, BZ_ - 1.4), 0.3, M.RUB, seg=6)                            # feed cables
for k in range(6): T.box((0.6, 1.8, 2.4 + k * 2.0), (0.4, 0.6, 1.2), M.RUB)                                        # cable clips up the mast
kit.rod(T, (0.8, 1.9, 1.2), (0.8, 1.9, HZ), 0.35, M.RUB, seg=6)
T.cyl((0, 0, BZ_ + 3.6), 0.5, 4.0, M.STEEL, 'Z', seg=8); T.cyl((0, 0, BZ_ + 5.8), 0.8, 0.8, M.REDL, 'Z', seg=10)      # a beacon at the hub
turret = T.finish(0.3)
RH.rig([hull], [turret], [], turret_at=(-12.0, 0.0, SZ1 + 3.6), gun_at=(0, 0, 0))
RH.run([], prod=None)
