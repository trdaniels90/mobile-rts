"""Rebel Sandstorm Launcher, HUD portrait model (Phase 2.6, agent C). Offline only: the game's Sandstorm stays models.js
sandstormModel.

The game's design (2026-12-12 expansion, original): an old three-axle heavy truck, a square cab in the side's colour with a snub
hood (one lamp lit, one dead), a sand tarp on the cab roof and a spare tyre behind it, a rust blast plate between cab and bed. On
the wooden bed (a scrap side, a rust side, a plate in the side's colour) one fat sand-coloured missile (a chequered band, a dark
nose, rust fins) on a lattice erector pivoting at the tail, lifted by a long ram; outriggers down once it starts to rise. The
portrait shows it as the game's cameo does: the erector two-thirds raised (sandstormModel(pal, true, 0.67)).

Design units: 4 to a game pixel (the game's voxels x 4), x forward, +y the truck's left, z up.

Portrait detail: a forward-control cab with a framed split windscreen, doors with drop windows, hinges and handles, mirrors,
cab steps over the wheel wings, the snub bonnet with its grille and bumper, the lashed tarp on the roof; the spare on its
bracket, an exhaust stack; chassis rails, leaf springs, axles, mudguards; the planked bed with its odd plate sides and stake
pockets; the pivot with its lugs and pin; the erector's two box beams with welded lattice and the clamp bands round the missile;
the twin hydraulic rams with their hoses; the four outriggers with jacks and pads on the ground; the missile lofted smooth
(boat tail, ogive nose) with panel lines, the chequered band, swept fins; jerry cans, a control box. Weathered teal, rust,
dust. No markings, no insignia slot (the game shows none on this truck).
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
SCRAP = add('scrap_ss', (0.1, 0.098, 0.088), 0.22, 0.66, edge=ST['edge'] * 0.32, dark=ST['dark'], mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.5, ao=ST['ao'], panel=0.14, wear=ST['wear'] * 0.7)
RAIL = add('rail_ss', kit.lin('#4a4632'), 0.45, 0.6, edge=ST['edge'] * 0.6, dark=ST['dark'], mottle=ST['mottle'] * 1.4, grain=ST['grain'] * 1.2, ao=ST['ao'], panel=0.1, wear=ST['wear'])
RAM = add('ram_ss', kit.lin('#6a6448'), 0.5, 0.5, edge=ST['edge'] * 0.6, mottle=ST['mottle'], grain=ST['grain'], ao=ST['ao'], wear=ST['wear'] * 0.8)
SANDM = add('missile_ss', kit.lin('#c8b27a'), 0.15, 0.55, edge=ST['edge'] * 0.55, dark=ST['dark'] * 0.8, mottle=ST['mottle'] * 1.3, grain=ST['grain'] * 1.1, ao=ST['ao'], panel=0.05, wear=ST['wear'] * 0.9)
NOSE = add('nose_ss', kit.lin('#4b4f3a'), 0.25, 0.5, edge=ST['edge'] * 0.6, mottle=ST['mottle'], grain=ST['grain'], ao=ST['ao'], wear=ST['wear'])
CHKW = add('check_w_ss', kit.lin('#e2dccb'), 0.1, 0.55, edge=ST['edge'] * 0.4, mottle=ST['mottle'], grain=ST['grain'], ao=ST['ao'], wear=ST['wear'])
CHKB = add('check_b_ss', kit.lin('#1c1c1a'), 0.1, 0.55, edge=ST['edge'] * 0.5, mottle=ST['mottle'], grain=ST['grain'], ao=ST['ao'])
TARPS = add('tarp_ss', kit.lin('#8a7d55'), 0.0, 0.9, mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.8, ao=ST['ao'], panel=0.12, edge=ST['edge'] * 0.2)
MUD = add('mud_ss', (0.075, 0.058, 0.04), 0.0, 0.95, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2.4, ao=ST['ao'], panel=0.2)
g = random.Random(17)

H = Part('hull')
WR, WW, YW = 8.6, 6.4, 17.0
WZ = WR + 0.3
AX = (-44.0, -28.0, 36.0)
YB = 19.5                                         # the cab's half width
# ---- chassis: rails, cross members, leaf springs, axles with differentials, the rear tandem's balance beam --------------------
for s in (1, -1): H.box((0, s * 8.0, 12.0), (118.0, 2.6, 3.6), M.DK)
for x in (-56.0, -36.0, -14.0, 6.0, 26.0, 48.0): H.box((x, 0, 12.0), (2.2, 16.0, 2.6), M.DK)
for x in AX:
    H.cyl((x, 0, WZ), 1.2, 2 * YW - 3.0, M.DK, 'Y', seg=12)
    H.cyl((x, 0, WZ), 2.8, 3.6, M.PARK, 'Y', seg=16); H.cyl((x - 1.7, 0, WZ), 1.7, 3.2, M.PARK, 'X', seg=12)
    for s in (1, -1): kit.leaf_spring(H, M, x, s * 8.0, WZ + 1.6, 14.0, leaves=5, t=0.55, w=2.4, arch=0.9)
for s in (1, -1): H.box((-36.0, s * 8.0, WZ + 3.6), (20.0, 2.0, 1.6), M.PARK)                                         # the tandem's beam
# ---- the cab (x 36..58): forward control, over the front wheels; a framed split windscreen, doors, steps, mirrors ------------
CB0, CB1, CZ0, ROOF = 35.0, 58.0, 21.0, 44.0
WS0 = 30.6                                                                                                            # the windscreen's foot
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0, YB, CZ0), (CB1, YB, CZ0), (CB1, YB, WS0), (CB1 - 1.6, YB - 0.6, ROOF), (CB0, YB - 0.6, ROOF)]], M.TEAM)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB1 - 1.8, YB - 1.0, ROOF), (CB0 + 0.2, YB - 1.0, ROOF), (CB1 - 2.6, YB - 2.0, ROOF + 0.9), (CB0 + 0.8, YB - 2.0, ROOF + 0.9)]], M.TEAMD)
H.box(((CB0 + CB1) / 2, 0, 16.5), (CB1 - CB0 - 6.0, 22.0, 9.0), M.DK)                                                 # the engine's housing under it
WN = Vector((ROOF - WS0, 0, 1.6)).normalized()
def wsp(t, y, d=0.0): return (CB1 - 1.6 * t + WN.x * d, y, WS0 + (ROOF - 1.2 - WS0) * t + WN.z * d)
for s in (1, -1):
    H.hull([wsp(t, s * y, d) for t in (0.08, 0.9) for y in (1.0, YB - 2.8) for d in (-0.1, 0.12)], M.GLASS)
    H.hull([wsp(t, s * y, d) for t in (0.0, 1.0) for y in (YB - 2.8, YB - 0.8) for d in (0.0, 0.4)], M.DK)
    H.hull([wsp(t, s * y, d) for t in (0.0, 0.08) for y in (0.4, YB - 2.6) for d in (0.0, 0.35)], M.DK)
    H.hull([wsp(t, s * y, d) for t in (0.9, 1.0) for y in (0.4, YB - 2.6) for d in (0.0, 0.35)], M.DK)
    a = Vector(wsp(0.12, s * 3.0, 0.45)); b = Vector(wsp(0.6, s * 8.5, 0.5)); kit.rod(H, a, b, 0.16, M.BLK, seg=5)     # wipers
    DX0, DX1 = CB0 + 3.0, CB1 - 3.0
    for x in (DX0, DX1): H.box((x, s * (YB + 0.05), (CZ0 + ROOF) / 2), (0.3, 0.3, ROOF - CZ0 - 1.6), M.BLK)
    H.box(((DX0 + DX1) / 2, s * (YB + 0.05), CZ0 + 0.8), (DX1 - DX0, 0.3, 0.3), M.BLK)
    for z in (25.0, 36.0): H.box((DX1 + 0.3, s * (YB + 0.3), z), (1.2, 0.6, 1.8), M.PARK)                          # hinges
    H.box((DX0 + 2.2, s * (YB + 0.35), 31.0), (2.6, 0.5, 0.6), M.CHROME)                                            # handle
    WX0, WX1 = DX0 + 1.2, DX1 - 1.0
    H.hull([(x, s * (YB - 0.15 + d), z) for (x, z) in [(WX0, 32.4), (WX1, 32.4), (WX0, ROOF - 1.8), (WX1, ROOF - 1.8)] for d in (0.0, 0.25)], M.GLASS)
    for (pa, pb) in (((WX0, 32.4), (WX0, ROOF - 1.8)), ((WX0, ROOF - 1.8), (WX1, ROOF - 1.8)), ((WX1, ROOF - 1.8), (WX1, 32.4)), ((WX1, 32.4), (WX0, 32.4))):
        kit.bar(H, (pa[0], s * (YB + 0.15), pa[1]), (pb[0], s * (YB + 0.15), pb[1]), 0.5, 0.6, M.DK, up=(0, s, 0))
    kit.mirror(H, M, (CB1 - 0.8, s * (YB - 0.4), 34.0), s, arm=4.4, h=5.0, w=2.6)
    # the steps up over the wheel, a grab handle; the wing over the front wheel (rounded), its mud flap
    for z in (14.0, 18.4): H.box((CB1 - 6.0, s * (YB - 0.2), z), (5.0, 2.4, 0.7), M.PARK)
    kit.rod(H, (CB0 + 1.2, s * (YB + 0.6), 24.0), (CB0 + 1.2, s * (YB + 0.6), 38.0), 0.3, M.CHROME, seg=6)
    arc = [(AX[2] + (WR + 2.2) * math.cos(t), WZ + (WR + 2.2) * math.sin(t)) for t in [k * math.pi / 10 for k in range(11)]]
    for (xa, za), (xb, zb) in zip(arc, arc[1:]):
        H.hull([(x, s * y, z + dz) for (x, z) in ((xa, za), (xb, zb)) for y in (YW - WW / 2 - 1.0, YW + WW / 2 + 0.8) for dz in (0.0, 0.7)], SCRAP if s > 0 else M.TEAMD)
    H.box((AX[2] - WR - 2.6, s * YW, WZ - 2.0), (0.4, WW + 1.0, 6.0), M.BLK)
H.hull([wsp(t, y, d) for t in (0.0, 1.0) for y in (-0.7, 0.7) for d in (0.0, 0.45)], M.DK)                            # the centre post
H.box((CB0 - 0.15, 0, 38.0), (0.3, 2 * YB - 9.0, 6.0), M.GLASS)                                                        # the rear window
kit.plate(H, M, (CB0 + 11.0, -(YB + 0.45), 26.0), (8.0, 0.6, 5.4), M.RUST, face='Y', s=-1, nb=(3, 2))                  # a scrap plate on the far door
H.box((CB0 + 8.0, YB + 0.2, 24.6), (6.0, 0.3, 3.6), SCRAP)                                                              # a primer patch on the near one
# ---- the snub hood (x 58..64), its grille, the lamps (one lit, one dead), the bumper -------------------------------------------
HX0, HX1, HZT, HY = 57.0, 64.0, 30.0, 18.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(HX0, HY, CZ0 - 6.0), (HX1, HY - 0.6, CZ0 - 6.0), (HX1, HY - 0.6, HZT - 2.4), (HX1 - 2.0, HY - 1.6, HZT), (HX0, HY - 1.0, HZT + 0.4)]], M.TEAMD)
H.box((HX1 + 0.35, 0, (CZ0 - 6.0 + HZT - 2.4) / 2), (0.7, 2 * HY - 9.0, HZT - CZ0 + 1.2), M.BLK)
for k in range(9): H.box((HX1 + 0.7, -11.2 + k * 2.8, (CZ0 - 6.0 + HZT - 2.4) / 2), (0.5, 0.7, HZT - CZ0 + 0.6), M.GMET)
for s in (1, -1):
    for k in range(5): H.box((HX0 + 1.2 + k * 1.2, s * (HY - 0.2), 23.6), (0.5, 0.4, 3.6), M.BLK)                       # side louvres
kit.lamp(H, M, (HX1 + 0.2, -(HY - 3.6), HZT - 4.4), 1, r=1.8); H.cyl((HX1 - 0.6, -(HY - 3.6), HZT - 4.4), 2.0, 1.6, M.GMET, 'X', seg=18)
H.cyl((HX1 - 0.2, HY - 3.6, HZT - 4.4), 2.0, 1.6, M.GMET, 'X', seg=18); H.cyl((HX1 + 0.65, HY - 3.6, HZT - 4.4), 1.7, 0.2, M.BLK, 'X', seg=18)   # the dead lamp: an empty bezel
H.box((HX1 + 2.0, 0, 12.4), (2.4, 40.0, 3.6), M.GMET); H.box((HX1 + 2.2, 12.0, 13.4), (2.6, 7.0, 1.6), M.RUST, ry=0.1)
for s in (1, -1): H.box((HX1 + 3.4, s * 6.0, 12.4), (1.2, 1.6, 2.4), M.PARK)                                            # tow hooks
# ---- the roof: the sand tarp lashed on, its ropes; behind the cab the spare tyre on its bracket, the exhaust stack ---------------
kit.tarp(H, TARPS, (CB0 + 0.6, -(YB - 1.2), ROOF + 0.8), (CB1 - 2.4, YB - 1.2, ROOF + 3.6), sag=1.0, n=3, seed=3)
for (x, y, r) in ((CB0 + 6.0, -6.0, 2.2), (CB1 - 8.0, 5.0, 1.8)): H.hull([(x + r * math.cos(a), y + r * 1.3 * math.sin(a), ROOF + 3.0) for a in [k * 0.785 for k in range(8)]] + [(x, y, ROOF + 4.6)], TARPS)   # lumps of what is under it
for x in (CB0 + 5.0, CB1 - 7.0):
    kit.rod(H, (x, -(YB - 0.4), ROOF + 0.4), (x, -(YB - 1.2), ROOF + 3.6), 0.25, M.CANV, seg=5)
    kit.rod(H, (x, (YB - 1.2), ROOF + 3.6), (x, YB - 0.4, ROOF + 0.4), 0.25, M.CANV, seg=5)
    kit.rod(H, (x, -(YB - 1.2), ROOF + 3.7), (x, YB - 1.2, ROOF + 3.7), 0.25, M.CANV, seg=5)
H.box((CB0 - 1.4, 0, 30.0), (2.0, 10.0, 14.0), M.DK)                                                                    # the spare's bracket
H.cyl((CB0 - 3.4, 0, 31.0), 9.0, 3.6, M.RUB, 'X', seg=36); H.cyl((CB0 - 5.3, 0, 31.0), 5.4, 0.5, M.RIM, 'X', seg=28)
H.cyl((CB0 - 5.5, 0, 31.0), 1.6, 0.8, M.DK, 'X', seg=14)
for k in range(20):
    a = k * math.pi / 10; H.box((CB0 - 3.4, 9.2 * math.cos(a), 31.0 + 9.2 * math.sin(a)), (2.6, 1.6, 0.8), M.RUB, rx=a)
kit.rod(H, (CB0 - 5.6, 0, 40.4), (CB0 - 5.6, 0, 21.6), 0.3, M.STRAP, seg=5)
H.cyl((CB0 - 2.0, YB - 3.0, 36.0), 1.0, 28.0, M.PARK, 'Z', seg=14); H.cyl((CB0 - 2.0, YB - 3.0, 50.4), 1.25, 1.0, M.DK, 'Z', seg=14)
H.box((CB0 - 1.6, YB - 3.0, 51.2), (2.6, 2.4, 0.3), M.PARK, ry=-0.35)                                                    # its rain cap
H.cyl((CB0 - 2.0, YB - 3.0, 38.0), 1.6, 6.0, M.GMET, 'Z', seg=14)                                                        # the heat shield
# ---- the blast plate between cab and bed (rust, a darker strip over it on the far side) -------------------------------------------
BPX = 29.0
kit.plate(H, M, (BPX, 0, 31.0), (2.2, 2 * YB, 30.0), M.RUST, face='X', s=-1, nb=(5, 4))
H.box((BPX, -(YB - 8.0), 48.0), (2.2, 16.0, 4.0), M.RUST)
for (a, b) in (((BPX - 1.2, -YB, 16.0), (BPX - 1.2, -YB, 46.0)), ((BPX - 1.2, YB, 16.0), (BPX - 1.2, YB, 46.0))): kit.weld(H, M, a, b, r=0.3, seed=int(a[1]))
for s in (1, -1): kit.rod(H, (BPX - 1.0, s * (YB - 2.0), 44.0), (BPX - 10.0, s * (YB - 2.0), 19.0), 0.6, M.GMET, seg=8)   # its braces
# ---- the bed (x -58..27): planked floor, a scrap side (far), a rust side (near), the plate in the side's colour, stake pockets ----
BZ = 19.0; X0, X1 = -58.0, 27.0
H.box(((X0 + X1) / 2, 0, BZ - 1.5), (X1 - X0, 2 * YB + 1.0, 3.0), M.DK)
for k in range(9): H.box(((X0 + X1) / 2, -YB + 2.2 + k * 4.4, BZ + 0.1), (X1 - X0 - 1.0, 4.1, 0.35), M.WOOD)
H.box(((X0 + X1) / 2, YB - 0.2, BZ + 3.0), (X1 - X0, 1.0, 6.0), M.RUST); H.box(((X0 + X1) / 2, -(YB - 0.2), BZ + 3.0), (X1 - X0, 1.0, 6.0), SCRAP)
H.box(((X0 + X1) / 2, YB + 0.2, BZ + 6.2), (X1 - X0 + 0.4, 1.4, 0.6), M.GMET); H.box(((X0 + X1) / 2, -(YB + 0.2), BZ + 6.2), (X1 - X0 + 0.4, 1.4, 0.6), M.GMET)
for x in (-52.0, -38.0, -24.0, -10.0, 4.0, 18.0):
    for s in (1, -1): H.box((x, s * (YB + 0.55), BZ + 2.6), (1.6, 0.8, 5.6), M.DK)
kit.plate(H, M, (-16.0, -(YB + 0.7), BZ + 3.0), (16.0, 0.5, 4.8), M.TEAM, face='Y', s=-1, nb=(4, 2))                    # the plate in the side's colour (far side, as the game's)
kit.plate(H, M, (-40.0, YB + 0.7, BZ + 3.4), (10.0, 0.5, 4.0), SCRAP, face='Y', s=1, nb=(3, 2))                           # odd plates over the rust
kit.plate(H, M, (6.0, YB + 0.7, BZ + 2.8), (8.0, 0.5, 4.4), M.TEAMD, face='Y', s=1, nb=(3, 2))
for s in (1, -1):
    H.box((X0 + 0.6, s * (YB - 2.6), 14.0), (0.6, 2.2, 1.6), M.REDL)
    H.hull([(x, s * y, z) for x in (AX[0] - WR - 1.6, AX[1] + WR + 1.6) for y in (YW - WW / 2 - 1.0, YW + WW / 2 + 0.8) for z in (WZ + WR + 0.8, WZ + WR + 1.8)], SCRAP)   # the tandem's mudguard
    H.box((AX[0] - WR - 2.0, s * YW, WZ - 1.0), (0.4, WW + 1.0, 7.0), M.BLK)                                                  # mud flap
H.box((X0 - 0.4, 0, BZ + 2.8), (1.0, 2 * YB, 5.6), M.RUST)                                                                   # the tailgate
# jerry cans in a rack on the near side, a control box with levers (the erector's), a toolbox under the bed
for k in range(3): kit.jerry(H, M, (-2.0 + k * 4.4, YB + 2.0, BZ - 4.6), mi=M.DRAB if k != 1 else M.RUST)
H.box((2.4, YB + 1.0, BZ - 7.8), (14.0, 3.0, 0.8), M.DK)
H.box((14.0, YB - 4.0, BZ + 4.0), (5.0, 5.0, 8.0), M.DRAB); H.box((14.0, YB - 4.0, BZ + 8.2), (5.4, 5.4, 0.4), M.OLD)
for k in range(3): kit.rod(H, (16.6, YB - 5.6 + k * 1.6, BZ + 5.0), (18.4, YB - 5.6 + k * 1.6, BZ + 8.0), 0.22, M.PARK, seg=5); H.cyl((18.5, YB - 5.6 + k * 1.6, BZ + 8.2), 0.5, 0.6, M.REDL if k == 0 else M.BLK, 'Z', seg=8)
kit.toolbox(H, M, (-46.0, YB - 2.0, BZ - 7.0), (10.0, 3.0, 4.6), mi=M.DK)
# ---- the outriggers (down: up > 0): beams out from the chassis, jacks down to the ground, pads ------------------------------------
for x in (-55.0, 17.0):
    for s in (1, -1):
        H.box((x, s * 26.0, 14.6), (5.2, 22.0, 3.6), M.GMET)
        H.box((x, s * 34.0, 8.6), (3.6, 3.6, 13.0), M.GMET); H.cyl((x, s * 34.0, 6.0), 1.2, 8.0, M.CHROME, 'Z', seg=12)
        H.box((x, s * 34.0, 0.6), (8.0, 8.0, 1.2), M.PARK); H.box((x, s * 34.0, 1.6), (4.0, 4.0, 1.0), M.DK)
        kit.weld(H, M, (x - 2.6, s * 15.0, 16.4), (x + 2.6, s * 15.0, 16.4), r=0.3, seed=int(x))
        H.cyl((x, s * 30.0, 17.0), 0.8, 9.0, M.BLK, 'Y', seg=8)                                                               # its hose
# ---- the erector: the pivot (lugs, pin) at the bed's tail, two box beams with welded lattice, clamp bands round the missile -------
PX, PZ, L, TH = -52.0, 26.0, 76.0, 0.67 * 1.32
F = Matrix.Translation((PX, 0, PZ)) @ Matrix.Rotation(-TH, 4, 'Y')                                                          # the erector's frame: x along it
def ep(s, y, off=0.0): return tuple(F @ Vector((s, y, off)))
H.box((-54.0, 0, 24.0), (12.0, 20.0, 10.0), RAIL)                                                                          # the pivot block
for y in (-9.0, -3.0, 3.0, 9.0): H.hull([(PX - 4.0, y - 1.0, 19.0), (PX + 4.0, y - 1.0, 19.0), (PX - 4.0, y + 1.0, 19.0), (PX + 4.0, y + 1.0, 19.0), (PX - 2.4, y - 1.0, PZ + 3.2), (PX + 2.4, y - 1.0, PZ + 3.2), (PX - 2.4, y + 1.0, PZ + 3.2), (PX + 2.4, y + 1.0, PZ + 3.2)], RAIL)
H.cyl((PX, 0, PZ), 1.6, 22.0, M.CHROME, 'Y', seg=16)
for y in (-11.4, 11.4): H.cyl((PX, y, PZ), 2.2, 0.8, M.DK, 'Y', seg=16)
BL = L - 12.0
for y in (-6.6, 6.6):
    H.box((BL / 2, y, 0.0), (BL, 2.6, 3.0), RAIL, F=F)
    H.box((BL / 2, y, 1.65), (BL, 3.4, 0.3), RAIL, F=F)
for k in range(int(BL / 6.0)):
    s0 = 2.0 + k * 6.0
    kit.rod(H, ep(s0, -6.6, -0.6), ep(s0 + 6.0, 6.6, -0.6), 0.45, RAIL, seg=6)
    kit.rod(H, ep(s0, -6.6, -0.6), ep(s0, 6.6, -0.6), 0.4, RAIL, seg=6)
    kit.weld(H, M, ep(s0, -5.4, 0.9), ep(s0, -5.4, -0.9), r=0.28, seed=k)
H.box((BL + 0.6, 0, 3.0), (1.6, 16.0, 6.0), RAIL, F=F)                                                                      # the head's stop plate
OFF = 10.4                                                                                                                 # the missile's axis above the beams
for sc in (18.0, 46.0):
    H.cyl((sc, 0, OFF), 9.0, 2.0, RAIL, 'X', seg=36, F=F)
    for y in (-6.6, 6.6): H.box((sc, y, 4.0), (2.0, 1.6, 7.0), RAIL, F=F)
    H.box((sc, 0, OFF + 9.1), (2.4, 3.0, 1.0), M.PARK, F=F)                                                                 # the band's buckle
# ---- the rams: twin hydraulic cylinders from the bed's front up to the erector's belly; their hoses ----------------------------------
RB0 = Vector((14.0, 0, BZ + 1.0)); RT = Vector(ep(34.0, 0, -1.5))
H.box((14.0, 0, BZ + 1.0), (8.0, 16.0, 3.0), RAIL)
for y in (-3.4, 3.4):
    a = RB0 + Vector((0, y, 1.5)); b = RT + Vector((0, y, 0)); d = b - a
    kit.rod(H, a, a + d * 0.58, 2.4, RAM, seg=18); kit.rod(H, a + d * 0.58 - d.normalized() * 0.6, a + d * 0.58 + d.normalized() * 0.6, 2.8, M.GMET, seg=18)
    kit.rod(H, a + d * 0.58, b, 1.25, M.CHROME, seg=14)
    H.cyl(tuple(b), 1.8, 2.4, M.GMET, 'Y', seg=14); H.cyl(tuple(a), 2.0, 2.6, M.GMET, 'Y', seg=14)
    kit.rod(H, a + d * 0.1 + Vector((0, y * 0.25, 2.6)), a + d * 0.52 + Vector((0, y * 0.25, 2.6)), 0.4, M.BLK, seg=6)
for y in (-1.0, 1.0): kit.rod(H, (16.0, y + 8.0, BZ + 4.0), (12.0, y + 3.0, BZ + 3.6), 0.45, M.BLK, seg=6)
# ---- the missile: lofted smooth (boat tail, body, the chequered band, the dark ogive nose), panel lines, swept fins -----------------
def mloft(secs, mi):
    kit.loft(H, [(s, OFF, r, r, r) for (s, r) in secs], mi, n=28, F=F)
mloft([(1.6, 6.6), (3.0, 7.8), (5.0, 8.4), (52.0, 8.4)], SANDM)
for k in range(4): mloft([(52.0 + k * 2.0, 8.42), (54.0 + k * 2.0, 8.42)], CHKB if k % 2 == 0 else CHKW)
mloft([(60.0, 8.4), (66.0, 8.4)], SANDM)
mloft([(66.0, 8.4), (69.0, 8.1), (72.0, 7.2), (75.0, 5.6), (77.5, 3.6), (79.4, 1.7), (80.4, 0.4)], NOSE)
H.cyl((1.0, 0, OFF), 5.2, 1.2, M.BLK, 'X', seg=24, F=F)                                                                     # the nozzle
for sc in (12.0, 30.0, 40.0, 63.0): H.cyl((sc, 0, OFF), 8.48, 0.3, SCRAP, 'X', seg=36, F=F)                                  # panel lines
for k in range(4):                                                                                                         # four swept fins, rust
    a = math.pi / 4 + k * math.pi / 2; ca, sa = math.cos(a), math.sin(a)
    def fp(s, r, t): return ep(s, r * ca - t * sa, OFF + r * sa + t * ca)
    H.hull([fp(s, r, t) for (s, r) in ((2.0, 7.8), (17.0, 8.2), (3.2, 14.4), (9.4, 14.4)) for t in (-0.45, 0.45)], M.RUST)
    kit.weld(H, M, fp(3.0, 8.3, 0.6), fp(16.0, 8.5, 0.6), r=0.22, seed=k + 9)
hull = H.finish(0.4)
W_ = Part('wheels')
for s in (1, -1):
    for x in AX: kit.wheel(W_, M, x, s * YW, s, WZ, WR, WW, tread=24, nuts=6, military=False)
wheels = W_.finish(0.3)
RH.rig([hull, wheels], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
RH.run([], prod=None)
