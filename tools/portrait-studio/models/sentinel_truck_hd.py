"""Rebel Sentinel as the game draws it now, HUD portrait proof (Phase 2.4, for the owner's choice; the tracked portrait is
sentinel_hd.py). Offline only: the game's Sentinel stays models.js sentinelRbHull / sentinelRbTurret.

The game's design (since 2026-12-12): a six-wheeled stake truck turned gun truck. The cab in the side's colour with a mesh
grille guard and one lamp; on the bed a welded turntable carries twin machine guns behind a rust shield plate and, on a pole
behind them, a salvaged dish with its feed horn (the interception radar). Sandbags round the bed, a humming generator box,
cable reels and a jerry can; wooden stakes along the bed's sides of scrap and rust plate.

Portrait detail: a civilian light-truck cab like the Mortar Truck's (rounded wings, split windscreen, framed doors, mirrors),
a scrap plate on the right door; chassis rails, leaf springs, three axles; the turntable on a ring with bolts, the pedestal
rising over the cab roof, the gun cradle with trunnions, the shield of mismatched plates welded together with its sight slit,
the guns' jackets, feed chutes and ammunition boxes, spade grips; the dish on its pole with struts and the red feed horn,
cables down to the generator; weathered teal and rust.
"""
import math, os, sys, random
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
import kit, ccar
from mathutils import Vector, Matrix
import bpy

M = kit.setup('rebels')
def add(name, *a, **k):
    RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1
SCRAP = add('scrap_st', (0.1, 0.098, 0.088), 0.22, 0.66, edge=ST['edge'] * 0.32, dark=ST['dark'], mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.5, ao=ST['ao'], panel=0.14, wear=ST['wear'] * 0.7)
DISH = add('dish_st', kit.lin('#c8c4b0'), 0.3, 0.5, edge=ST['edge'] * 0.5, mottle=ST['mottle'] * 1.2, grain=ST['grain'], ao=ST['ao'], wear=ST['wear'])
H = Part('hull')
WR, WW, YW = 7.6, 5.8, 16.0
WZ = WR + 0.3
AX = (-28.0, -14.0, 26.0)
YB = 18.0
for s in (1, -1): H.box((0, s * 8.0, 10.8), (90.0, 2.4, 3.0), M.DK)
for x in AX:
    H.cyl((x, 0, WZ), 1.1, 2 * YW - 3.0, M.DK, 'Y', seg=12); H.cyl((x - 1.4, 0, WZ), 2.4, 3.2, M.PARK, 'X', seg=14)
    for s in (1, -1): kit.leaf_spring(H, M, x, s * 8.0, WZ + 1.4, 13.0, leaves=4, t=0.5, w=2.2, arch=0.8)
# ---- the front: bonnet, grille under a welded mesh guard, one lamp (the other lost), rounded wings ------------------------
BX0, BX1, BZT, BY = 30.0, 44.0, 24.6, 12.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(BX0, BY, 13.0), (BX1, BY - 0.4, 13.0), (BX1, BY - 0.4, BZT - 1.4), (BX1 - 1.6, BY - 2.0, BZT), (BX0, BY - 1.4, BZT + 0.6), (BX0, BY, BZT - 1.0)]], M.TEAM)
H.box((BX1 + 0.4, 0, 18.6), (1.0, 2 * BY - 0.6, 10.6), M.GMET)
H.box((BX1 + 0.8, 0, 18.6), (0.4, 2 * BY - 3.0, 8.6), M.BLK)
for k in range(10): H.box((BX1 + 1.0, -8.1 + k * 1.8, 18.6), (0.4, 0.5, 8.6), M.DK)
GX = BX1 + 2.6
for y in range(-12, 14, 3): kit.rod(H, (GX, y, 11.0), (GX - 0.6, y, BZT + 1.2), 0.3, M.GMET, seg=6)
for z in (12.0, 18.0, BZT + 1.2): kit.rod(H, (GX - (z - 11.0) / 24.0, -12.8, z), (GX - (z - 11.0) / 24.0, 12.8, z), 0.4, M.GMET, seg=6)
FX = AX[2]
for s in (1, -1):
    arc = [(FX + (WR + 2.0) * math.cos(a), WZ + (WR + 2.0) * math.sin(a)) for a in [k * math.pi / 8 for k in range(9)]]
    for (xa, za), (xb, zb) in zip(arc, arc[1:]):
        H.hull([(x, s * y, z + dz) for (x, z) in ((xa, za), (xb, zb)) for y in (YW - WW / 2 - 1.0, YW + WW / 2 + 0.8) for dz in (0.0, 0.7)], M.TEAM)
    H.hull([(x, s * y, z) for x in (FX + WR + 1.4, BX1 + 0.6) for y in (YW - WW / 2 - 1.0, YW + WW / 2 + 0.8) for z in (WZ + 1.0, WZ + 1.7)], M.TEAM)
    H.box((FX - WR - 6.0, s * (YB - 0.6), WZ + 0.2), (8.0, 3.6, 0.8), M.PARK)
kit.lamp(H, M, (BX1 - 0.6, -(BY + 3.2), WZ + WR + 3.4), 1, r=1.7); H.cyl((BX1 - 1.6, -(BY + 3.2), WZ + WR + 3.4), 1.9, 2.0, M.TEAM, 'X', seg=18)
H.box((BX1 - 1.0, BY + 3.2, WZ + WR + 2.6), (1.4, 2.4, 1.0), M.DK); H.cyl((BX1 - 0.4, BY + 3.2, WZ + WR + 3.2), 0.4, 1.0, M.CHROME, 'X', seg=6)   # the lost lamp's bracket
H.box((BX1 + 3.4, 0, 11.2), (2.2, 34.0, 3.0), M.GMET)
# ---- the cab (x 12..30) ------------------------------------------------------------------------------------------------
CB0, CB1, ROOF, BELT = 12.0, 30.0, 34.0, 24.4
WT = CB1 - 4.4
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0, YB, 13.0), (CB1, YB, 13.0), (CB1, YB, BELT), (WT, YB - 1.4, ROOF), (CB0 + 0.4, YB - 1.4, ROOF), (CB0, YB, BELT)]], M.TEAM)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(WT + 0.6, YB - 1.6, ROOF + 0.2), (CB0 - 0.2, YB - 1.6, ROOF + 0.2), (WT, YB - 2.6, ROOF + 0.9), (CB0 + 0.6, YB - 2.6, ROOF + 0.9)]], M.TEAMD)
WN = Vector((ROOF - BELT, 0, CB1 - WT)).normalized()
def wsp(t, y, d=0.0): return (CB1 + (WT - CB1) * t + WN.x * d, y, BELT + (ROOF - BELT) * t + WN.z * d)
for s in (1, -1):
    H.hull([wsp(t, s * y, d) for t in (0.1, 0.9) for y in (1.2, YB - 2.6) for d in (-0.1, 0.12)], M.GLASS)
    H.hull([wsp(t, s * y, d) for t in (0.0, 1.0) for y in (YB - 2.6, YB - 1.0) for d in (0.0, 0.35)], M.DK)
    H.hull([wsp(t, s * y, d) for t in (0.02, 0.1) for y in (0.4, YB - 2.4) for d in (0.0, 0.3)], M.DK)
    H.hull([wsp(t, s * y, d) for t in (0.9, 0.98) for y in (0.4, YB - 2.4) for d in (0.0, 0.3)], M.DK)
    DX0, DX1 = CB0 + 2.4, CB1 - 1.2
    for x in (DX0, DX1): H.box((x, s * (YB + 0.05), 23.0), (0.3, 0.3, 19.0), M.BLK)
    H.hull([(x, s * (YB - 0.15 + d), z) for (x, z) in [(DX0 + 1.0, BELT + 0.9), (DX1 - 1.2, BELT + 0.9), (DX0 + 1.0, ROOF - 1.6), (DX1 - 3.4, ROOF - 1.6)] for d in (0.0, 0.25)], M.GLASS)
    H.box((DX0 + 2.0, s * (YB + 0.35), BELT - 1.4), (2.2, 0.5, 0.6), M.CHROME)
    kit.mirror(H, M, (CB1 - 0.6, s * (YB - 0.6), BELT + 0.6), s, arm=3.8, h=4.0, w=2.2)
H.hull([wsp(t, y, d) for t in (0.0, 1.0) for y in (-0.6, 0.6) for d in (0.0, 0.4)], M.DK)
kit.plate(H, M, (CB0 + 9.0, -(YB + 0.4), 18.0), (9.0, 0.5, 5.0), M.RUST, face='Y', s=-1, nb=(3, 2))                     # the game's scrap plate on the door
H.box((CB0 - 0.15, 0, (BELT + ROOF) / 2 + 0.4), (0.3, 2 * YB - 8.0, ROOF - BELT - 3.0), M.GLASS)
# ---- the bed (x -42..10): wooden floor, odd plate sides with wooden stakes, sandbags, the generator, reels, jerry can -----
BZ = 14.6; X0, X1 = -42.0, 10.0
H.box(((X0 + X1) / 2, 0, BZ - 1.0), (X1 - X0, 2 * YB + 1.0, 2.0), M.WOOD)
for k in range(8): H.box(((X0 + X1) / 2, -YB + 2.4 + k * 4.5, BZ + 0.1), (X1 - X0 - 1.0, 0.3, 0.2), M.DK)
H.box(((X0 + X1) / 2, YB - 0.2, BZ + 2.6), (X1 - X0, 0.8, 5.2), M.RUST); H.box(((X0 + X1) / 2, -(YB - 0.2), BZ + 2.6), (X1 - X0, 0.8, 5.2), SCRAP)
H.box((X0 + 0.4, 0, BZ + 2.4), (0.8, 2 * YB, 4.8), M.RUST)
for x in (-40.0, -24.0, -8.0, 8.0):
    for s in (1, -1):
        H.box((x, s * (YB + 0.4), BZ + 4.6), (1.6, 1.2, 9.2), M.WOOD); H.box((x, s * (YB + 0.4), BZ + 0.6), (2.0, 1.6, 1.4), M.DK)
for s in (1, -1): kit.rod(H, (-41.0, s * (YB + 1.1), BZ + 8.0), (9.0, s * (YB + 1.1), BZ + 8.0), 0.3, M.CANV, seg=6)        # a rope along the stakes
for (x, y) in ((-38.0, -12.0), (-38.0, 12.0), (4.0, -12.0), (4.0, 12.0)):
    for k in range(2): kit.sandbag(H, M, (x, y + (k - 0.5) * 3.2, BZ), rz=math.pi / 2, l=5.0, w=3.0, h=2.0)
    kit.sandbag(H, M, (x, y, BZ + 2.0), rz=0.0, l=5.0, w=3.0, h=1.8)
GXc = -36.0
H.box((GXc, 0, BZ + 6.0), (10.0, 14.0, 12.0), M.DRAB); H.box((GXc, 0, BZ + 12.15), (10.4, 14.4, 0.3), M.OLD)          # the generator
for k in range(6): H.box((GXc + 5.05, -4.4 + k * 1.8, BZ + 6.0), (0.2, 0.7, 7.0), M.BLK)
H.cyl((GXc - 2.0, 5.0, BZ + 14.0), 0.7, 4.0, M.RUST, 'Z', seg=10)
for y in (-13.6, 13.6): H.cyl((-18.0, y, BZ + 5.0), 4.0, 2.6, M.DK, 'Y', seg=22); H.cyl((-18.0, y, BZ + 5.0), 2.8, 2.8, M.RUB, 'Y', seg=20)   # cable reels
kit.jerry(H, M, (4.0, 13.0, BZ + 2.8), mi=M.RUST)
for s in (1, -1):
    H.hull([(x, s * y, z) for x in (AX[0] - WR - 1.4, AX[1] + WR + 1.4) for y in (10.0, YW + WW / 2 + 0.8) for z in (WZ + WR + 0.6, WZ + WR + 1.6)], SCRAP)
    H.box((X0 + 0.2, s * (YB - 2.4), 11.6), (0.6, 2.0, 1.4), M.REDL)
    for x in AX: kit.wheel(H, M, x, s * YW, s, WZ, WR, WW, tread=22, nuts=5, military=False)
hull = H.finish(0.42)

# ---- the turntable: a bolted ring, the pedestal up over the cab roof, the gun cradle, the shield, the dish on its pole -------
T = Part('turret')
T.cyl((0, 0, 0.8), 6.0, 1.6, M.GMET, 'Z', seg=32)
for k in range(12): a = k * math.pi / 6; T.cyl((5.4 * math.cos(a), 5.4 * math.sin(a), 1.7), 0.35, 0.4, M.DK, 'Z', seg=6)
PH = 21.0
T.box((0, 0, 1.6 + PH / 2), (3.2, 3.2, PH), M.GMET)
for k in range(4): kit.rod(T, (2.6 * math.cos(k * math.pi / 2 + 0.78), 2.6 * math.sin(k * math.pi / 2 + 0.78), 1.6), (0.8 * math.cos(k * math.pi / 2 + 0.78), 0.8 * math.sin(k * math.pi / 2 + 0.78), 9.0), 0.4, M.GMET, seg=6)   # gussets
kit.weld(T, M, (1.7, 1.7, 1.8), (1.7, 1.7, 8.0), r=0.24, seed=1)
CZ = 1.6 + PH
T.box((0, 0, CZ + 1.0), (8.0, 8.0, 2.0), M.TEAMD)                                                                # the cradle's base
for s in (1, -1): T.box((1.0, s * 4.4, CZ + 3.6), (5.0, 0.8, 5.2), M.TEAMD); T.cyl((1.0, s * 4.9, CZ + 4.4), 1.0, 0.6, M.DK, 'Y', seg=12)   # trunnion plates
# the shield: mismatched plates welded together, the sight slit
SH = Matrix.Translation((5.4, 0, CZ + 6.0)) @ Matrix.Rotation(-0.08, 4, 'Y')
for (y0, y1, z0, z1, m) in ((-7.2, 0.6, -5.0, 3.4, M.RUST), (0.6, 7.2, -5.0, 2.0, SCRAP), (0.6, 7.2, 2.0, 3.4, M.RUST), (-7.2, -2.0, 3.4, 5.4, SCRAP), (2.0, 7.2, 3.4, 4.8, M.OLD)):
    T.box((0, (y0 + y1) / 2, (z0 + z1) / 2), (0.8, y1 - y0 - 0.1, z1 - z0 - 0.1), m, F=SH)
for (a, b) in (((0.5, 0.6, -5.0), (0.5, 0.6, 3.4)), ((0.5, -7.2, 3.4), (0.5, 7.2, 3.4)), ((0.5, 0.6, 2.0), (0.5, 7.2, 2.0))):
    kit.weld(T, M, SH @ Vector(a), SH @ Vector(b), r=0.24, seed=int(a[2] * 7 + b[1]))
T.box((0.45, 0, 1.0), (0.3, 4.0, 1.0), M.BLK, F=SH)                                                              # the sight slit
for s in (1, -1): T.box((-2.0, s * 7.0, -1.0), (4.0, 0.6, 1.0), M.DK, F=SH)                                         # the shield's braces
T.box((-3.0, 0, CZ + 6.2), (2.0, 4.0, 2.0), M.DK)                                                                  # the grips' bar
for s in (1, -1): T.box((-4.2, s * 1.6, CZ + 6.2), (1.6, 0.8, 2.4), M.WOOD)                                         # spade grips
for s in (1, -1): T.box((-1.0, s * 5.6, CZ + 3.6), (4.0, 2.4, 3.6), M.DRAB); T.box((-1.0, s * 5.6, CZ + 5.5), (4.2, 2.6, 0.3), M.OLD)   # ammunition boxes
# the dish on its pole behind: a pole from the turntable, struts, the bowl facing forward and up, the red feed horn
T.box((-6.0, 0, 1.6 + 15.0), (1.4, 1.4, 30.0), M.GMET)
DC = Vector((-6.0, 0, 33.0)); DN = Vector((0.75, 0, 0.66))
ccar.dish(T, tuple(DC), 6.6, 1.6, tuple(DN), DISH)
T.box(tuple(DC - DN * 1.2), (2.0, 2.0, 2.0), M.DK)
for a in (0.0, 2.1, 4.2):
    p = DC + Matrix.Rotation(a, 3, DN) @ (DN.cross(Vector((0, 1, 0))).normalized() * 5.6) + DN * 1.4
    kit.rod(T, tuple(p), tuple(DC + DN * 5.0), 0.16, M.GMET, seg=5)
T.cyl(tuple(DC + DN * 5.4), 0.7, 1.4, M.WARRED, 'X', seg=10)
kit.rod(T, (-6.8, 0.8, 30.0), (-1.6, 2.0, 2.0), 0.35, M.RUB, seg=6)
kit.aerial(T, M, (-5.4, -4.0, 1.6), 16.0, r=0.18)
turret = T.finish(0.3)
GA = (2.0, 0.0, CZ + 4.4)
B = Part('barrel')
for s in (1, -1):
    B.box((0.0, s * 1.6, 0), (6.0, 2.2, 2.6), M.GMET)                                                            # receivers
    B.cyl((8.0, s * 1.6, 0.2), 1.0, 10.0, M.GMET, 'X', seg=14)                                                    # jackets
    for k in range(5): B.cyl((4.0 + k * 1.8, s * 1.6, 0.2), 0.3, 0.3, M.BLK, 'Y', seg=6)
    B.cyl((16.0, s * 1.6, 0.2), 0.5, 7.0, M.GUN, 'X', seg=12)
    B.cyl((19.6, s * 1.6, 0.2), 0.75, 1.6, M.PARK, 'X', seg=12, r2=0.6)
    kit.rod(B, (-1.0, s * 2.8, -0.8), (-1.6, s * 5.0, -2.0), 0.5, M.PARK, seg=8)                                # feed chutes
barrel = B.finish(0.25)
RH.rig([hull], [turret], [barrel], turret_at=(-14.0, 0.0, BZ), gun_at=GA)
RH.run([], prod=None)
