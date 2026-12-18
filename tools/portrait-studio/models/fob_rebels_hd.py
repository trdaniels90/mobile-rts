"""Rebel Mobile Outpost, HUD portrait model (Phase 2.4; one of three, see fob_allies_hd.py). Offline only: the game's Rebel
outpost stays models.js rbFobModel.

The game's design (rbFobModel): a six-wheeled flatbed under a canvas tilt hung with a camouflage net, a long whip aerial and a
mast, jerry cans racked along the side; the cab in the side's colour with a short bonnet; a banner in the side's colour on each
side of the canvas; a rear flap.

Owner (Phase 2.4): an improvised civilian truck converted into a mobile operations base: a civilian cab (rounded wings, a
chrome-edged grille and bumper, a two-tone cab), welded-on armour (a slotted plate over the lower windscreen, scrap plates on
the doors and wings, a ram bar), the canvas tilt over hoops, patched, with the camouflage net draped over it and lashed tarp
bundles on the cab roof; the banners in the side's colour (the insignia slot: models/insignia.py, bare until the owner
supplies a design: no mark is drawn into the model), jerry cans racked along the side, scavenged antennas (the mast with a
salvaged TV-style yagi and a whip on a bent bracket), mismatched panels, a generator and cable reel on the tailboard step.
88 x 56 design units (data.js 22 x 14 px).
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
SCRAP = add('scrap_fr', (0.1, 0.098, 0.088), 0.22, 0.66, edge=ST['edge'] * 0.32, dark=ST['dark'], mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.5, ao=ST['ao'], panel=0.14, wear=ST['wear'] * 0.7)
PRIMER = add('primer_fr', (0.2, 0.055, 0.035), 0.15, 0.72, edge=ST['edge'] * 0.7, mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 1.5, ao=ST['ao'], panel=0.1, wear=ST['wear'] * 1.2)
TARP = add('tarp_fr', kit.lin('#8a7a54'), 0.0, 0.9, mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.8, ao=ST['ao'], panel=0.12, edge=ST['edge'] * 0.2)   # the game's tarp khaki
TARPD = add('tarpd_fr', kit.lin('#6e6242'), 0.0, 0.9, mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.8, ao=ST['ao'], panel=0.12)
NETG = add('netg_fr', kit.lin('#4f5a33'), 0.0, 0.95, mottle=ST['mottle'] * 1.5, grain=ST['grain'] * 2.0, ao=ST['ao'])
NETB = add('netb_fr', kit.lin('#6b6a42'), 0.0, 0.95, mottle=ST['mottle'] * 1.5, grain=ST['grain'] * 2.0, ao=ST['ao'])
CREAM = add('cream_fr', kit.lin('#b9b39a'), 0.1, 0.55, edge=ST['edge'] * 0.6, mottle=ST['mottle'] * 1.4, grain=ST['grain'] * 1.2, ao=ST['ao'], wear=ST['wear'] * 1.2)   # the cab's civilian second colour
g = random.Random(12)
H = Part('hull')
WR, WW, YW = 8.0, 6.2, 19.6
WZ = WR + 0.3
AX = (-30.0, -14.0, 26.0)
YB = 23.0
# ---- chassis, springs, axles ---------------------------------------------------------------------------------------------
for s in (1, -1): H.box((0, s * 8.0, 11.0), (90.0, 2.6, 3.0), M.DK)
for x in AX:
    H.cyl((x, 0, WZ), 1.1, 2 * YW - 4.0, M.DK, 'Y', seg=12); H.cyl((x - 1.4, 0, WZ), 2.4, 3.2, M.PARK, 'X', seg=14)
    for s in (1, -1): kit.leaf_spring(H, M, x, s * 8.0, WZ + 1.4, 14.0, leaves=4, t=0.5, w=2.2, arch=0.8)
# ---- the civilian front: a rounded bonnet, chrome-edged grille, rounded wings, the bumper with a welded ram bar -----------
BX0, BX1, BZT, BY = 30.0, 45.0, 25.0, 12.6
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(BX0, BY, 13.0), (BX1, BY - 0.6, 13.0), (BX1, BY - 0.8, BZT - 1.6), (BX1 - 1.8, BY - 2.6, BZT), (BX0, BY - 2.0, BZT + 0.8), (BX0, BY, BZT - 1.2)]], M.TEAM)
H.box(((BX0 + BX1) / 2, 0, BZT + 0.85), (BX1 - BX0 - 1.4, 0.6, 0.3), M.CHROME)                                       # a chrome strip along the bonnet
H.box((BX1 + 0.4, 0, 19.0), (1.0, 2 * BY - 1.4, 10.4), M.CHROME)
H.box((BX1 + 0.8, 0, 19.0), (0.4, 2 * BY - 4.0, 8.6), M.BLK)
for k in range(5): H.box((BX1 + 1.0, 0, 15.6 + k * 1.7), (0.4, 2 * BY - 4.2, 0.6), M.CHROME)                        # horizontal civilian bars
FX = AX[2]
for s in (1, -1):
    arc = [(FX + (WR + 2.0) * math.cos(a), WZ + (WR + 2.0) * math.sin(a)) for a in [k * math.pi / 8 for k in range(9)]]
    for (xa, za), (xb, zb) in zip(arc, arc[1:]):
        H.hull([(x, s * y, z + dz) for (x, z) in ((xa, za), (xb, zb)) for y in (YW - WW / 2 - 1.0, YW + WW / 2 + 0.8) for dz in (0.0, 0.7)], M.TEAM)
    H.hull([(x, s * y, z) for x in (FX + WR + 1.4, BX1 + 0.6) for y in (YW - WW / 2 - 1.0, YW + WW / 2 + 0.8) for z in (WZ + 1.0, WZ + 1.7)], M.TEAM)
    kit.lamp(H, M, (BX1 - 0.4, s * (BY + 3.6), WZ + WR + 3.2), 1, r=1.8)
    H.cyl((BX1 - 1.4, s * (BY + 3.6), WZ + WR + 3.2), 2.0, 2.2, M.TEAM, 'X', seg=18)
    H.box((FX - WR - 6.0, s * (YB - 1.0), WZ + 0.2), (8.0, 4.0, 0.8), M.PARK)                                        # running boards
kit.plate(H, M, (FX + 2.0, YW + WW / 2 + 1.1, WZ + WR + 1.4), (8.0, 0.5, 3.0), SCRAP, face='Y', s=1, nb=(3, 2))        # a scrap plate on the left wing
H.box((BX1 + 2.4, 0, 12.0), (2.0, 2 * YB - 6.0, 2.8), M.CHROME)                                                       # the civilian bumper
for y in (-12.0, -4.0, 4.0, 12.0): kit.rod(H, (BX1 + 3.0, y, 12.0), (BX1 + 5.6, y, 13.0), 0.6, M.GMET, seg=8)           # the welded ram bar
kit.bar(H, (BX1 + 5.8, -15.0, 13.0), (BX1 + 5.8, 15.0, 13.0), 1.6, 3.0, M.GMET)
for y in (-15.0, 15.0): kit.rod(H, (BX1 + 5.8, y, 14.2), (BX1 + 1.4, y, 24.0), 0.45, M.GMET, seg=8)
kit.rod(H, (BX1 + 1.4, -15.0, 24.0), (BX1 + 1.4, 15.0, 24.0), 0.45, M.GMET, seg=8)
for y in (-13.6, 13.6): kit.weld(H, M, (BX1 + 4.0, y, 11.6), (BX1 + 4.0, y + 2.0, 11.6), r=0.3, seed=int(y))
# ---- the cab (x 12..30): two-tone civilian, a slotted armour plate welded over the lower windscreen, doors patched ---------
CB0, CB1, ROOF, BELT = 12.0, 30.0, 36.0, 25.6
WT = CB1 - 4.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0, YB, 13.0), (CB1, YB, 13.0), (CB1, YB, BELT), (WT, YB - 1.4, ROOF), (CB0 + 0.4, YB - 1.4, ROOF), (CB0, YB, BELT)]], M.TEAM)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(WT + 0.6, YB - 1.6, ROOF + 0.2), (CB0 - 0.2, YB - 1.6, ROOF + 0.2), (WT, YB - 2.6, ROOF + 1.0), (CB0 + 0.6, YB - 2.6, ROOF + 1.0)]], CREAM)   # the roof, cream
for s in (1, -1): H.box(((CB0 + CB1) / 2, s * (YB + 0.05), BELT - 0.6), (CB1 - CB0, 0.3, 1.2), CREAM)                  # the waist stripe
WN = Vector((ROOF - BELT, 0, CB1 - WT)).normalized()
def wsp(t, y, d=0.0): return (CB1 + (WT - CB1) * t + WN.x * d, y, BELT + (ROOF - BELT) * t + WN.z * d)
for s in (1, -1):
    H.hull([wsp(t, s * y, d) for t in (0.1, 0.9) for y in (1.2, YB - 2.6) for d in (-0.1, 0.12)], M.GLASS)
    H.hull([wsp(t, s * y, d) for t in (0.0, 1.0) for y in (YB - 2.6, YB - 1.0) for d in (0.0, 0.35)], M.DK)
    H.hull([wsp(t, s * y, d) for t in (0.9, 0.98) for y in (0.4, YB - 2.4) for d in (0.0, 0.3)], M.DK)
H.hull([wsp(t, y, d) for t in (0.0, 1.0) for y in (-0.6, 0.6) for d in (0.0, 0.4)], M.DK)
# the armour plate over the lower windscreen: bolted on brackets, a vision slot each side
H.hull([wsp(t, y, d) for t in (-0.05, 0.5) for y in (-YB + 0.6, YB - 0.6) for d in (0.9, 1.7)], SCRAP)
for s in (1, -1):
    H.hull([wsp(t, s * y, 1.75) for t in (0.3, 0.38) for y in (4.0, 15.0)], M.BLK)
    for y in (2.0, 20.0): H.cyl(wsp(0.08, s * y, 1.8), 0.4, 0.5, M.DK, 'X', seg=8)
kit.weld(H, M, Vector(wsp(0.5, -YB + 1.0, 1.75)), Vector(wsp(0.5, YB - 1.0, 1.75)), r=0.3, seed=2)
for s in (1, -1):
    DX0, DX1 = CB0 + 2.4, CB1 - 1.4
    for x in (DX0, DX1): H.box((x, s * (YB + 0.05), 24.0), (0.3, 0.3, 20.0), M.BLK)
    H.hull([(x, s * (YB - 0.15 + d), z) for (x, z) in [(DX0 + 1.0, BELT + 0.9), (DX1 - 1.2, BELT + 0.9), (DX0 + 1.0, ROOF - 1.6), (DX1 - 3.4, ROOF - 1.6)] for d in (0.0, 0.25)], M.GLASS)
    H.box((DX0 + 2.0, s * (YB + 0.35), BELT - 1.6), (2.2, 0.5, 0.6), M.CHROME)
    kit.mirror(H, M, (CB1 - 0.6, s * (YB - 0.6), BELT + 0.6), s, arm=4.0, h=4.2, w=2.2, mi=M.CHROME)
kit.plate(H, M, (CB0 + 9.0, YB + 0.45, 18.6), (11.0, 0.6, 7.0), M.RUST, face='Y', s=1, nb=(3, 2))                     # door armour (rust, primer)
kit.plate(H, M, (CB0 + 9.0, -(YB + 0.45), 18.6), (11.0, 0.6, 7.0), PRIMER, face='Y', s=-1, nb=(3, 2))
for s in (1, -1): kit.weld(H, M, (CB0 + 3.4, s * (YB + 0.8), 15.0), (CB0 + 3.4, s * (YB + 0.8), 22.0), r=0.28, seed=s + 5)
# lashed tarp bundles on the cab roof, a roof rack of pipe
for (x, y) in ((CB0 + 0.6, YB - 3.0), (CB0 + 0.6, -(YB - 3.0)), (WT - 0.6, YB - 3.0), (WT - 0.6, -(YB - 3.0))): H.box((x, y, ROOF + 2.0), (0.6, 0.6, 2.6), M.GMET)
for x in (CB0 + 0.6, WT - 0.6): H.box((x, 0, ROOF + 3.2), (0.6, 2 * YB - 6.0, 0.6), M.GMET)
H.cyl((CB0 + 7.0, 4.0, ROOF + 5.0), 2.6, 2 * YB - 12.0, TARPD, 'Y', seg=16)
H.cyl((CB0 + 12.0, -2.0, ROOF + 4.8), 2.2, 2 * YB - 16.0, NETG, 'Y', seg=14)
for y in (-10.0, 6.0, 14.0): H.cyl((CB0 + 7.0, y, ROOF + 5.0), 2.75, 0.8, M.STRAP, 'Y', seg=16)
# ---- the bed: a wooden flatbed, the canvas tilt rounded over hoops, patched, the camouflage net, the banners ---------------
BZ = 14.6; TX0, TX1 = -44.0, 10.0
H.box(((TX0 + TX1) / 2, 0, BZ - 0.6), (TX1 - TX0, 2 * YB + 1.0, 2.0), M.WOOD)
for s in (1, -1): H.box(((TX0 + TX1) / 2, s * (YB + 0.4), BZ - 0.6), (TX1 - TX0, 0.6, 2.2), M.DK)
TH = 29.0          # the tilt's height above the bed
def tilt_pt(x, t, out=0.0):   # a point on the tilt's rounded section: t from -1 (right foot) over the top to 1 (left foot)
    a = (t + 1) / 2 * math.pi
    return (x, -math.cos(a) * (YB + out), BZ + 7.0 + max(0.0, math.sin(a)) * (TH - 7.0 + out))
NS = 26
sec = [-1.0 + 2.0 * k / NS for k in range(NS + 1)]
for xa, xb in ((TX0, TX1),):
    for ta, tb in zip(sec, sec[1:]):
        H.hull([tilt_pt(x, t, o) for x in (xa, xb) for t in (ta, tb) for o in (0.0, 0.5)], TARP)
for s in (1, -1):   # upright sides of the tilt down to the bed, the rope lashing along the foot
    H.box(((TX0 + TX1) / 2, s * (YB + 0.1), BZ + 4.0), (TX1 - TX0, 0.6, 7.0), TARP)
    for x in range(int(TX0) + 3, int(TX1), 6):
        H.box((x, s * (YB + 0.55), BZ + 1.2), (0.5, 0.4, 2.0), M.STRAP)
        kit.rod(H, (x, s * (YB + 0.5), BZ + 0.4), (x, s * (YB + 1.2), BZ - 1.4), 0.2, M.CANV, seg=5)
for x in (TX0 + 0.4, -26.0, -8.0, TX1 - 0.4):   # the hoops showing through as ridges
    for ta, tb in zip(sec[1:-1], sec[2:-1]):
        H.hull([tilt_pt(x + dx, t, o) for dx in (-0.5, 0.5) for t in (ta, tb) for o in (0.4, 0.9)], TARPD)
# patches on the canvas, a darker replacement panel
for (x, t, w, h) in ((-34.0, 0.62, 6.0, 4.0), (-2.0, 0.78, 5.0, 3.6), (-18.0, -0.4, 7.0, 5.0)):
    p = Vector(tilt_pt(x, t, 0.6)); H.box(tuple(p), (w, 0.4, h), TARPD, rx=-(t + 1) / 2 * math.pi + math.pi / 2)
# the banners in the side's colour on both sides (the insignia slot)
BAN = (-26.0, 10.0)
for s in (1, -1):
    H.box((-16.0, s * (YB + 0.5), BZ + 9.4), (BAN[1] * 1.6, 0.3, 10.0), M.TEAM)
    for z in (BZ + 4.6, BZ + 14.2): H.box((-16.0, s * (YB + 0.65), z), (BAN[1] * 1.6 + 0.4, 0.2, 0.4), M.TEAMD)
    for x in (-23.8, -8.2): H.cyl((x, s * (YB + 0.7), BZ + 14.0), 0.35, 0.3, M.CHROME, 'Y', seg=6)
# the camouflage net over the top: a draped grid, scraps of cloth in two colours tied into it
for k in range(-10, 11, 2):
    t = k / 11.0; pts = [Vector(tilt_pt(x, t, 1.0)) for x in [TX0 + 4.0 + i * 6.0 for i in range(9)]]
    for a, b in zip(pts, pts[1:]): kit.rod(H, a, b, 0.11, M.STRAP, seg=4)
for i in range(9):
    x = TX0 + 4.0 + i * 6.0; pts = [Vector(tilt_pt(x, t / 11.0, 1.0)) for t in range(-10, 11, 2)]
    for a, b in zip(pts, pts[1:]): kit.rod(H, a, b, 0.11, M.STRAP, seg=4)
for k in range(110):
    x = g.uniform(TX0 + 3.0, TX1 - 3.0); t = g.uniform(-0.82, 0.82)
    p = Vector(tilt_pt(x, t, 1.2)); a = (t + 1) / 2 * math.pi
    H.box(tuple(p), (g.uniform(2.0, 3.8), g.uniform(1.6, 3.0), 0.3), NETG if k % 2 else NETB, rz=g.uniform(0, 3), rx=-(a - math.pi / 2))
# net hanging down the left front corner, the rear flap tied up
for k in range(5): H.box((TX1 - 2.0 - k * 2.4, YB + 1.0, BZ + 10.0 - k * 0.6), (2.6, 0.3, 4.0 + k * 0.4), NETG if k % 2 else NETB, rx=0.1)
H.box((TX0 - 0.3, 0, BZ + 9.0), (0.6, 2 * YB - 4.0, 16.0), TARPD)
H.cyl((TX0 - 1.2, 0, BZ + 18.6), 1.6, 2 * YB - 6.0, TARP, 'Y', seg=14)
# ---- jerry cans racked along the right side, scavenged antennas, the generator on the tailboard step ------------------------
for k, x in enumerate((-36.0, -31.0, -26.0, -21.0)):
    kit.jerry(H, M, (x, -(YB + 1.6), 10.2), mi=(M.RUST, M.OLD, M.DRAB, M.TEAMD)[k])
H.box((-28.5, -(YB + 1.6), 7.4), (21.0, 2.4, 0.5), M.GMET); H.box((-28.5, -(YB + 2.5), 11.8), (21.0, 0.3, 0.6), M.STRAP)
kit.toolbox(H, M, (-2.0, YB + 1.0, 9.4), (8.0, 3.0, 4.0), SCRAP)
# the mast at the front right of the bed: a salvaged TV-style yagi on top, cable taped down it
MX, MY = TX1 - 2.0, -(YB - 2.0)
H.box((MX, MY, BZ + 1.0), (3.0, 3.0, 2.0), M.DK)
kit.rod(H, (MX, MY, BZ + 1.0), (MX, MY, BZ + 42.0), 0.6, M.STEEL, seg=10)
for z in (BZ + 14.0, BZ + 28.0): H.box((MX, MY, z), (1.6, 1.6, 0.8), M.DK)
YZ = BZ + 41.0
kit.rod(H, (MX - 8.0, MY, YZ), (MX + 8.0, MY, YZ), 0.3, M.CHROME, seg=6)
for k in range(7):
    w = 9.0 - k * 0.9; x = MX - 7.0 + k * 2.4
    kit.rod(H, (x, MY - w / 2, YZ + 0.4), (x, MY + w / 2, YZ + 0.4), 0.16, M.CHROME, seg=5)
for k in range(8): H.box((MX + 0.7, MY, BZ + 3.0 + k * 4.6), (0.4, 0.8, 1.0), M.RUB)
# a whip aerial on a bent bracket at the rear left; a guy line
kit.bar(H, (TX0 + 2.0, YB + 0.6, BZ + 6.0), (TX0 + 2.0, YB + 3.4, BZ + 9.0), 0.8, 0.6, M.GMET)
kit.aerial(H, M, (TX0 + 2.0, YB + 3.4, BZ + 9.0), 40.0, r=0.2)
kit.rod(H, (MX, MY, BZ + 28.0), (TX1 + 1.0, -(YB + 1.0), BZ), 0.08, M.BLK, seg=4)
# the tailboard step: a small generator, a cable reel
H.box((TX0 - 4.0, 0, BZ - 2.4), (6.0, 2 * YB - 6.0, 0.8), M.GMET)
H.box((TX0 - 4.4, 9.0, BZ + 1.8), (5.0, 8.0, 6.0), M.DRAB); H.box((TX0 - 4.4, 9.0, BZ + 4.95), (5.4, 8.4, 0.3), M.DK)
for k in range(5): H.box((TX0 - 6.95, 9.0 - 3.0 + k * 1.4, BZ + 1.8), (0.2, 0.5, 4.0), M.BLK)
H.cyl((TX0 - 4.4, -9.0, BZ + 2.8), 3.6, 4.0, M.DK, 'Y', seg=22); H.cyl((TX0 - 4.4, -9.0, BZ + 2.8), 2.6, 4.2, M.RUB, 'Y', seg=20)
for s in (1, -1): H.box((TX0 - 0.6, s * (YB - 1.6), 10.6), (0.6, 2.0, 1.4), M.REDL)
# mudguards (one replaced, rust), mud flaps
for s in (1, -1):
    H.hull([(x, s * y, z) for x in (AX[0] - WR - 1.4, AX[1] + WR + 1.4) for y in (11.0, YW + WW / 2 + 0.8) for z in (WZ + WR + 0.6, WZ + WR + 1.6)], M.RUST if s > 0 else SCRAP)
    H.box((AX[0] - WR - 1.2, s * (YB - 2.6), WZ - 1.0), (0.4, 5.0, 5.4), M.BLK)
    for x in AX: kit.wheel(H, M, x, s * YW, s, WZ, WR, WW, tread=24, nuts=6, military=False)
hull = H.finish(0.42)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
# the insignia slot on the banners: a picture in tools/portrait-studio/insignia/ (rebels-banner.png, else rebels.png) is
# painted on as a decal; with none (the Rebels' case now) the banners stay plain team colour
for s in (1, -1): kit.insignia([hull], 'rebels', 'banner', (-16.0 * RH.DU, s * 40 * RH.DU, (BZ + 9.4) * RH.DU), (0, -s, 0), 2.2, lift=0.1)
RH.run([], prod=None)
