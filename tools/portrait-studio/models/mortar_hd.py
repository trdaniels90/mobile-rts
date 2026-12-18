"""Rebel Mortar Truck, HUD portrait model (Phase 2.3, rebuilt in Phase 2.4). Offline only: the game's Mortar Truck stays
models.js (mortar).

The game's design, detailed: a light civilian flatbed. The cab painted in the side's colour (teal), the bonnet and grille in
front; in the bed, on a wooden floor with low odd-plate sides (rust and scrap grey), a mortar on its baseplate inside a ring
of sandbags, the tube raised steeply forward so its mouth stands over the cab roof, on a bipod; ammunition crates and a jerry
can in the corners. 72 x 48 design units (data.js 18 x 12 px).

Phase 2.4 (owner: "improve cab proportions, windshield, doors, mirrors, suspension and bed detailing"): a real light-truck
cab: a lower, longer bonnet narrower than the cab with a centre hinge, side louvres and an upright framed grille under a
welded mesh guard; separate rounded front wings with the headlamps on them and running boards; the cab lower and set back,
a split raked windscreen in a frame with a centre post and wipers, drip rails; doors with shut lines, hinges, handles,
framed drop windows and a bolted scrap plate on the left door; mirrors on arms. Underneath: chassis rails, leaf springs with
U-bolts and shackles, axle beams with differentials, shock absorbers. The bed: planked floor, plank-and-plate sides with
stake pockets, a chained tailgate; the mortar on a spaded baseplate, a bipod with its traverse wheel, a sight; a rack of
mortar bombs, rope-handled crates, the jerry can, a spare wheel. Weathered teal, no markings (no insignia slot is needed).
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
MUD = add('mud_mt', (0.075, 0.058, 0.04), 0.0, 0.95, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2.4, ao=ST['ao'], panel=0.2)
SCRAP = add('scrap_mt', (0.1, 0.098, 0.088), 0.22, 0.66, edge=ST['edge'] * 0.32, dark=ST['dark'], mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.5, ao=ST['ao'], panel=0.14, wear=ST['wear'] * 0.7)
BOMB = add('bomb_mt', (0.09, 0.1, 0.06), 0.3, 0.5, edge=ST['edge'] * 0.5, ao=ST['ao'])
g = random.Random(9)
H = Part('hull')
WR, WW, YW = 7.4, 5.6, 15.4
WZ = WR + 0.3
AX = (-22.0, 24.0)
YB = 17.0                                        # the cab's half width
# ---- chassis: rails, cross members, leaf springs, axles with differentials, shock absorbers, the bumper -----------------
for s in (1, -1): H.box((0, s * 8.0, 10.6), (78.0, 2.4, 3.2), M.DK)
for x in (-34.0, -12.0, 6.0, 34.0): H.box((x, 0, 10.6), (2.0, 16.0, 2.4), M.DK)
for x in AX:
    H.cyl((x, 0, WZ), 1.1, 2 * YW - 3.0, M.DK, 'Y', seg=12)
    H.cyl((x, 0, WZ), 2.6, 3.4, M.PARK, 'Y', seg=16); H.cyl((x - 1.6, 0, WZ), 1.6, 3.0, M.PARK, 'X', seg=12)   # the differential
    for s in (1, -1):
        kit.leaf_spring(H, M, x, s * 8.0, WZ + 1.4, 16.0, leaves=4, t=0.5, w=2.2, arch=0.9)
        kit.rod(H, (x + 3.0, s * 10.2, WZ + 0.4), (x + 5.0, s * 10.2, 10.6), 0.55, M.CHROME, seg=8)
        kit.rod(H, (x + 3.0, s * 10.2, WZ + 0.4), (x + 3.8, s * 10.2, WZ + 3.6), 0.85, M.PARK, seg=10)
H.box((41.2, 0, 10.8), (2.0, 36.0, 3.4), M.CHROME)                                                                  # a civilian bumper
H.box((41.4, 9.0, 11.6), (2.2, 6.0, 1.2), M.RUST, ry=0.12)                                                          # (dented, a rust patch)
for s in (1, -1): H.box((39.6, s * 9.0, 10.8), (2.6, 1.4, 2.6), M.DK)
# ---- front wings over the front wheels (rounded), running boards back to the cab -----------------------------------------
FX = AX[1]
for s in (1, -1):
    arc = [(FX + (WR + 2.0) * math.cos(a), WZ + (WR + 2.0) * math.sin(a)) for a in [k * math.pi / 8 for k in range(9)]]
    for (xa, za), (xb, zb) in zip(arc, arc[1:]):
        H.hull([(x, s * y, z) for (x, z) in ((xa, za), (xb, zb)) for y in (YW - WW / 2 - 1.0, YW + WW / 2 + 0.8) for dz in (0.0, 0.7) for z in (z + dz,)], M.TEAM)
    H.hull([(x, s * y, z) for x in (FX - WR - 3.0, FX - WR - 1.0) for y in (YW - WW / 2 - 1.0, YW + WW / 2 + 0.8) for z in (WZ + 0.2, WZ + 1.0)], M.TEAM)
    H.box((FX - WR - 7.0, s * (YB - 0.6), WZ + 0.4), (9.0, 4.0, 0.8), M.PARK)                                       # the running board
    for k in range(4): H.box((FX - WR - 10.0 + k * 2.2, s * (YB - 0.6), WZ + 0.9), (0.5, 3.6, 0.2), M.DK)
    # the headlamp on the wing, the side light, the wing's beading
    kit.lamp(H, M, (FX + 6.4, s * (YB - 3.2), WZ + WR + 4.8), 1, r=1.7)
    H.cyl((FX + 5.6, s * (YB - 3.2), WZ + WR + 4.8), 1.9, 2.0, M.TEAM, 'X', seg=18)
    H.box((FX + 7.6, s * (YB - 0.4), WZ + WR + 1.8), (0.6, 1.0, 0.8), M.AMBER)
# ---- the bonnet (x 26..40): narrower than the cab, a centre hinge, side louvres; the grille upright in its shell ----------
BX0, BX1, BZ0, BZT, BY = 25.0, 39.6, 13.0, 24.8, 12.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(BX0, BY, BZ0), (BX1, BY - 0.4, BZ0), (BX1, BY - 0.4, BZT - 1.4), (BX1 - 1.6, BY - 2.0, BZT), (BX0, BY - 1.4, BZT + 0.6), (BX0, BY, BZT - 1.0)]], M.TEAM)
H.box(((BX0 + BX1) / 2, 0, BZT + 0.55), (BX1 - BX0 - 1.0, 0.6, 0.3), M.DK)                                            # the hinge along the top
for s in (1, -1):
    for k in range(6): H.box((BX0 + 3.0 + k * 1.6, s * (BY + 0.05), BZT - 4.0), (0.6, 0.4, 3.4), M.BLK)            # louvres
    H.box(((BX0 + BX1) / 2, s * (BY + 0.1), BZT - 1.2), (BX1 - BX0 - 1.0, 0.25, 0.25), M.DK)                         # the bonnet's side shut line
    H.box((BX1 - 3.0, s * (BY + 0.2), BZT - 2.0), (1.0, 0.5, 0.8), M.PARK)                                         # the bonnet's catch
H.box((BX1 + 0.4, 0, (BZ0 + BZT) / 2), (1.0, 2 * BY - 0.4, BZT - BZ0), M.CHROME)                                       # the grille shell
H.box((BX1 + 0.8, 0, (BZ0 + BZT) / 2), (0.4, 2 * BY - 3.0, BZT - BZ0 - 2.4), M.BLK)
for k in range(11): H.box((BX1 + 1.0, -9.0 + k * 1.8, (BZ0 + BZT) / 2), (0.4, 0.5, BZT - BZ0 - 2.4), M.CHROME)
# a welded mesh guard over the grille (the game's Rebel trucks)
GX = BX1 + 3.0
for y in range(-9, 10, 3): kit.rod(H, (GX, y, 12.0), (GX, y, BZT - 1.0), 0.22, M.GMET, seg=6)
for z in (12.6, 18.0, BZT - 1.0): kit.rod(H, (GX, -10.6, z), (GX, 10.6, z), 0.32, M.GMET, seg=6)
for s in (1, -1): kit.rod(H, (GX, s * 10.6, 12.6), (41.4, s * 10.6, 11.4), 0.36, M.GMET, seg=6)
# ---- the cab (x 6..25): lower, set back; a raked split windscreen in its frame, drip rails, doors and windows -----------
CB0, CB1, ROOF, BELT = 6.0, 25.0, 33.6, 23.6
WT = CB1 - 4.6                                   # the windscreen's top (raked back)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0, YB, 13.0), (CB1, YB, 13.0), (CB1, YB, BELT), (WT, YB - 1.4, ROOF), (CB0 + 0.4, YB - 1.4, ROOF), (CB0, YB, BELT)]], M.TEAM)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(WT + 0.6, YB - 1.6, ROOF + 0.2), (CB0 - 0.2, YB - 1.6, ROOF + 0.2), (WT, YB - 2.4, ROOF + 1.0), (CB0 + 0.6, YB - 2.4, ROOF + 1.0)]], M.TEAM)   # the roof's crown
for s in (1, -1): kit.rod(H, (WT + 0.2, s * (YB - 1.3), ROOF + 0.1), (CB0, s * (YB - 1.3), ROOF + 0.1), 0.25, M.DK, seg=6)   # drip rails
WN = Vector((ROOF - BELT, 0, CB1 - WT)).normalized()                                                                # the windscreen's normal (x, z)
def wsp(t, y, d=0.0): return (CB1 + (WT - CB1) * t + WN.x * d, y, BELT + (ROOF - BELT) * t + WN.z * d)
for s in (1, -1):   # two panes, the frame round each, the centre post
    H.hull([wsp(t, s * y, d) for t in (0.1, 0.9) for y in (1.2, YB - 2.6) for d in (-0.1, 0.12)], M.GLASS)
    H.hull([wsp(t, s * y, d) for t in (0.0, 1.0) for y in (YB - 2.6, YB - 1.0) for d in (0.0, 0.35)], M.DK)       # the A pillar
    H.hull([wsp(t, s * y, d) for t in (0.02, 0.1) for y in (0.4, YB - 2.4) for d in (0.0, 0.3)], M.DK)            # the frame's foot
    H.hull([wsp(t, s * y, d) for t in (0.9, 0.98) for y in (0.4, YB - 2.4) for d in (0.0, 0.3)], M.DK)            # and its head
    a = Vector(wsp(0.14, s * 3.0, 0.4)); b = Vector(wsp(0.62, s * 6.5, 0.45)); kit.rod(H, a, b, 0.16, M.BLK, seg=5)   # wipers
    kit.rod(H, a + Vector((0, 0, 0)), a + Vector((-0.4, 0, 0.6)), 0.3, M.PARK, seg=6)
H.hull([wsp(t, y, d) for t in (0.0, 1.0) for y in (-0.6, 0.6) for d in (0.0, 0.4)], M.DK)                           # the centre post
H.box((CB1 + 0.3, 0, BELT - 0.4), (0.8, 2 * YB - 1.0, 0.6), M.DK)                                                    # the scuttle
for s in (1, -1):
    # the door: shut lines, hinges, handle, a framed drop window
    DX0, DX1 = CB0 + 2.6, CB1 - 1.2
    for x in (DX0, DX1): H.box((x, s * (YB + 0.05), (13.6 + ROOF - 1.6) / 2), (0.3, 0.3, ROOF - 15.2), M.BLK)
    H.box(((DX0 + DX1) / 2, s * (YB + 0.05), 13.8), (DX1 - DX0, 0.3, 0.3), M.BLK)
    for z in (16.6, 21.4): H.box((DX1 + 0.2, s * (YB + 0.3), z), (1.2, 0.6, 1.6), M.PARK)                          # hinges (front)
    H.box((DX0 + 2.0, s * (YB + 0.35), BELT - 1.4), (2.4, 0.5, 0.6), M.CHROME)                                    # handle
    H.box(((DX0 + DX1) / 2 - 0.6, s * (YB + 0.1), BELT + 0.2), (DX1 - DX0 - 1.0, 0.5, 0.6), M.DK)                   # the window's sill
    WX0, WX1 = DX0 + 1.0, DX1 - 1.2
    H.hull([(x, s * (YB - 0.15 + d), z) for (x, z) in [(WX0, BELT + 0.9), (WX1, BELT + 0.9), (WX0, ROOF - 1.6), (WX1 - 2.6, ROOF - 1.6)] for d in (0.0, 0.25)], M.GLASS)
    for (pa, pb) in (((WX0, BELT + 0.9), (WX0, ROOF - 1.6)), ((WX0, ROOF - 1.6), (WX1 - 2.6, ROOF - 1.6)), ((WX1 - 2.6, ROOF - 1.6), (WX1, BELT + 0.9))):
        kit.bar(H, (pa[0], s * (YB + 0.15), pa[1]), (pb[0], s * (YB + 0.15), pb[1]), 0.5, 0.6, M.DK, up=(0, s, 0))
    kit.mirror(H, M, (CB1 - 0.6, s * (YB - 0.6), BELT + 0.6), s, arm=4.2, h=4.4, w=2.4)
    H.box((CB0 + 3.0, s * (YB - 0.2), 12.4), (5.0, 2.0, 0.6), M.PARK)                                              # the cab step
# a bolted scrap plate on the left door, a primer patch on the right
kit.plate(H, M, (CB0 + 10.0, YB + 0.45, 18.0), (9.0, 0.6, 6.4), M.RUST, face='Y', s=1, nb=(3, 2))
H.box((CB0 + 9.0, -(YB + 0.2), 17.0), (6.0, 0.3, 4.0), SCRAP)
H.box((CB0 - 0.15, 0, (BELT + ROOF) / 2 + 0.4), (0.3, 2 * YB - 8.0, ROOF - BELT - 3.0), M.GLASS)                    # the rear window
H.box((14.0, -6.0, ROOF + 1.15), (6.0, 5.0, 0.4), M.RUST)                                                           # a patch on the roof
kit.aerial(H, M, (CB0 + 1.0, YB - 2.0, ROOF + 0.2), 14.0)
# ---- the bed (x -36..4): planked floor, sides of planks and odd plates, stake pockets, the chained tailgate -------------
BZ = 15.0; BX0_, BX1_ = -36.0, 4.0
H.box(((BX0_ + BX1_) / 2, 0, BZ - 1.0), (BX1_ - BX0_, 2 * YB + 1.0, 2.0), M.DK)
for k in range(8): H.box(((BX0_ + BX1_) / 2, -YB + 2.4 + k * 4.4, BZ + 0.1), (BX1_ - BX0_ - 1.0, 4.1, 0.3), M.WOOD)  # floor planks
for s in (1, -1):
    for k in range(3): H.box(((BX0_ + BX1_) / 2, s * (YB - 0.1), BZ + 1.0 + k * 1.7), (BX1_ - BX0_, 1.0, 1.5), M.WOOD)   # plank sides
    H.box(((BX0_ + BX1_) / 2, s * (YB - 0.1), BZ + 5.6), (BX1_ - BX0_ + 0.4, 1.4, 0.6), M.GMET)                      # the top rail
    for x in (-32.0, -22.0, -12.0, -2.0, 3.2):
        H.box((x, s * (YB + 0.55), BZ + 2.4), (1.4, 0.7, 5.4), M.DK)                                                # stake pockets
        H.cyl((x, s * (YB + 1.0), BZ + 1.0), 0.3, 0.4, M.CHROME, 'Y', seg=6)
    H.box((BX0_ + 0.6, s * (YB - 2.4), 12.0), (0.6, 2.0, 1.4), M.REDL)
    H.hull([(x, s * y, z) for x in (AX[0] - WR - 1.4, AX[0] + WR + 1.4) for y in (YB - 5.6, YB + 0.4) for z in (WZ + WR + 0.6, WZ + WR + 1.6)], SCRAP)   # rear mudguards
kit.plate(H, M, (-24.0, YB + 0.75, BZ + 3.0), (10.0, 0.5, 4.4), M.RUST, face='Y', s=1, nb=(3, 2))                       # odd plates over the planks
kit.plate(H, M, (-8.0, -(YB + 0.75), BZ + 3.0), (12.0, 0.5, 4.6), SCRAP, face='Y', s=-1, nb=(3, 2))
H.box((BX0_ - 0.4, 0, BZ + 2.6), (1.0, 2 * YB, 5.2), M.RUST)                                                         # the tailgate
for y in (-10.0, 0.0, 10.0): H.box((BX0_ - 1.0, y, BZ + 2.6), (0.4, 0.8, 5.0), M.DK)
for s in (1, -1):
    CH = [(BX0_ - 1.0, s * (YB - 1.0), BZ + 5.0 - 2.4 * math.sin(k * math.pi / 8)) for k in range(9)]
    for k, (a, b) in enumerate(zip(CH, CH[1:])):
        kit.rod(H, (a[0], a[1] - s * k * 0.0, a[2]), (b[0], b[1], b[2]), 0.25, M.STEEL, seg=5)
# ---- the mortar: a spaded baseplate in its sandbag ring, the tube raised over the cab, the bipod, its traverse wheel -----
MX, MY = -16.0, 0.0
for k in range(10):
    a = k * 2 * math.pi / 10; r = 9.0
    kit.sandbag(H, M, (MX + r * math.cos(a), MY + r * math.sin(a), BZ + 0.3), rz=a + math.pi / 2, l=5.6, w=3.0, h=2.0)
    if k % 2 == 0 and not (-1.0 < math.cos(a) < -0.4): kit.sandbag(H, M, (MX + r * math.cos(a + 0.3), MY + r * math.sin(a + 0.3), BZ + 2.3), rz=a + 0.3 + math.pi / 2, l=5.6, w=3.0, h=1.8)
H.cyl((MX, MY, BZ + 0.8), 5.0, 1.0, M.GMET, 'Z', seg=28)
for k in range(4): H.box((MX, MY, BZ + 1.3), (9.6, 0.8, 0.6), M.GMET, rz=k * math.pi / 4)
for k in range(3): a = k * 2 * math.pi / 3 + 0.5; H.box((MX + 4.0 * math.cos(a), MY + 4.0 * math.sin(a), BZ + 0.4), (2.6, 0.5, 1.6), M.GMET, rz=a)   # spades
A = Vector((MX, MY, BZ + 1.8)); Bm = Vector((12.0, 0.0, 48.0)); d = Bm - A
TF = Matrix.Translation(A) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
H.cyl((0, 0, d.length / 2), 2.0, d.length, M.GMET, 'Z', seg=28, F=TF)
H.cyl((0, 0, d.length - 0.8), 2.45, 1.6, M.GMET, 'Z', seg=28, F=TF); H.cyl((0, 0, d.length + 0.05), 1.55, 0.2, M.BLK, 'Z', seg=20, F=TF)
H.cyl((0, 0, 1.2), 2.7, 2.4, M.DK, 'Z', seg=24, F=TF); H.cyl((0, 0, 0.0), 1.6, 1.4, M.DK, 'Z', seg=16, F=TF)          # the breech cap and ball
for t in (0.2, 0.35): H.cyl((0, 0, d.length * t), 2.15, 0.4, M.DK, 'Z', seg=24, F=TF)
H.cyl((0, 0, d.length * 0.55), 2.6, 2.2, M.STEEL, 'Z', seg=24, F=TF)                                               # the collar
C = TF @ Vector((0, 0, d.length * 0.55))
for s in (1, -1):
    foot = Vector((MX + 10.0, s * 6.4, BZ + 0.4)); kit.rod(H, foot, C + Vector((0, s * 1.6, -1.0)), 0.6, M.GMET, seg=10)
    H.box(tuple(foot), (1.6, 1.2, 0.6), M.DK)
kit.rod(H, (MX + 10.0, 6.4, BZ + 3.2), (MX + 10.0, -6.4, BZ + 3.2), 0.4, M.PARK, seg=8)                              # the bipod's spread chain / bar
H.box(tuple(C + Vector((0.4, 0, -2.4))), (1.2, 1.4, 3.4), M.DK)                                                    # the traverse screw
H.cyl(tuple(C + Vector((0.4, -3.0, -3.0))), 1.4, 0.3, M.PARK, 'Y', seg=14)                                         # its hand wheel
H.box(tuple(C + Vector((0, 3.6, 0))), (2.2, 2.4, 2.6), M.DK); H.cyl(tuple(C + Vector((1.0, 3.6, 1.8))), 0.65, 2.0, M.GLASS, 'X', seg=10)   # the sight
# ---- ammunition: rope-handled crates, a rack of bombs, the jerry can, a spare wheel against the cab, rope ---------------
for (x, y) in ((-31.0, -12.4), (-31.0, -6.6)):
    H.box((x, y, BZ + 2.4), (6.0, 5.0, 4.4), M.DRAB); H.box((x, y, BZ + 4.8), (6.4, 5.4, 0.5), M.OLD)
    for dx in (-1.6, 1.6): H.box((x + dx, y, BZ + 2.4), (0.3, 5.1, 4.5), M.OLD)
    kit.rod(H, (x + 3.1, y - 1.2, BZ + 3.0), (x + 3.1, y + 1.2, BZ + 3.0), 0.25, M.CANV, seg=6)
H.box((-31.0, 11.4, BZ + 1.6), (6.0, 6.0, 2.8), M.WOOD)                                                           # the bomb rack (open)
for k in range(3):
    for j in range(2):
        bx, by = -32.6 + j * 3.2, 9.4 + k * 2.0
        H.cyl((bx, by, BZ + 3.4), 0.8, 3.0, BOMB, 'X', seg=12); H.cyl((bx + 1.8, by, BZ + 3.4), 0.5, 0.8, M.BRASS, 'X', seg=10, r2=0.2)
        H.box((bx - 1.8, by, BZ + 3.4), (0.8, 1.4, 1.4), M.DK)
kit.jerry(H, M, (1.4, 12.6, BZ + 2.8), mi=M.RUST)
H.cyl((2.6, -10.4, BZ + 6.6), 6.4, 3.0, M.RUB, 'X', seg=32); H.cyl((4.2, -10.4, BZ + 6.6), 3.6, 0.5, M.RIM, 'X', seg=24)
H.cyl((4.5, -10.4, BZ + 6.6), 1.0, 0.6, M.DK, 'X', seg=12)
kit.rod(H, (3.6, -10.4, BZ + 12.4), (3.6, -10.4, BZ + 0.6), 0.25, M.STRAP, seg=5)
H.cyl((-24.0, 12.0, BZ + 0.7), 2.6, 1.2, M.CANV, 'Z', seg=20); H.cyl((-24.0, 12.0, BZ + 0.8), 1.4, 1.3, M.WOOD, 'Z', seg=16)
for s in (1, -1):
    for x in AX: kit.wheel(H, M, x, s * YW, s, WZ, WR, WW, tread=22, nuts=5, military=False)
hull = H.finish(0.4)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
RH.run([], prod=None)
