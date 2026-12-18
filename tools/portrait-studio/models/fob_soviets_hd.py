"""Soviet Mobile Outpost, HUD portrait model (Phase 2.4; one of three, see fob_allies_hd.py). Offline only: the game's outpost
stays models.js fobModel.

The game's design: a six-wheeled truck carrying a command shelter, a mast at the shelter's rear corner and a radar dish folded
flat on its roof; the cab in the side's colour, lit headlights, team markings on the shelter's sides.

Owner (Phase 2.4): a rugged, heavy Soviet military command truck. So: a heavy bonneted six-wheeler on big single tyres, a long
bonnet with a slatted radiator grille and broad flat wings carrying the headlamps, a massive bumper with a winch, tow hooks
and a lamp guard; a heavy cab with a flat split windscreen, a rounded roof and a spare wheel behind it; the command body a
high steel van with chamfered (rounded) roof edges, horizontal ribs, small square windows with armoured shutters, a rear door
with a hanging ladder and a filter-ventilation unit; a canvas-covered roof rack, the telescopic mast at the rear corner, the
folded dish on its plinth, a heavy whip on an armoured base; fuel tanks, toolboxes, a crew ladder. Dark armour with oxblood
red, the red star on the doors, a red band along the body.
88 x 56 design units (data.js 22 x 14 px).
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
import kit, ccar
from mathutils import Vector, Matrix
import bpy

M = kit.setup('soviets')
def add(name, *a, **k):
    RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1
BODY = add('kung_fs', kit.lin('#4a5038'), 0.25, 0.62, edge=ST['edge'] * 0.6, dark=ST['dark'], mottle=ST['mottle'] * 1.3, grain=ST['grain'] * 1.2, ao=ST['ao'], panel=0.1, wear=ST['wear'] * 0.8)   # the van's Soviet green
BODYD = add('kungd_fs', kit.lin('#32382a'), 0.25, 0.62, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 1.2, ao=ST['ao'], panel=0.08, wear=ST['wear'] * 0.6)
H = Part('hull')
WR, WW, YW = 10.2, 7.6, 20.4
WZ = WR + 0.3
AX = (-34.0, -16.0, 40.0)
YB = 25.0
# ---- chassis: heavy rails, cross members, springs, axles, the tandem's balancer -------------------------------------------
for s in (1, -1): H.box((0.0, s * 9.0, 15.0), (96.0, 3.6, 4.6), M.DK)
for x in (-44.0, -25.0, -6.0, 14.0, 30.0): H.box((x, 0, 15.0), (2.4, 18.0, 3.4), M.DK)
for x in AX:
    H.cyl((x, 0, WZ), 1.5, 2 * YW - 5.0, M.DK, 'Y', seg=12); H.cyl((x - 1.8, 0, WZ), 3.2, 4.4, M.GMET, 'X', seg=16)
for s in (1, -1):
    kit.leaf_spring(H, M, AX[2], s * 9.0, WZ + 2.0, 20.0, leaves=6, t=0.6, w=3.0, arch=1.0)
    kit.leaf_spring(H, M, (AX[0] + AX[1]) / 2, s * 9.0, WZ + 1.2, 20.0, leaves=7, t=0.6, w=3.0, arch=-0.7)
    H.box(((AX[0] + AX[1]) / 2, s * 9.0, WZ + 3.2), (4.0, 4.0, 3.6), M.GMET)
# ---- the bonnet (x 34..56) on broad flat wings; the slatted grille; the massive bumper with a winch ------------------------
BX0, BX1, BZT = 32.0, 55.0, 30.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(BX0, 11.0, 18.0), (BX1, 10.0, 18.0), (BX1, 10.0, BZT - 2.0), (BX1 - 2.0, 9.0, BZT), (BX0, 9.4, BZT + 1.2), (BX0, 11.0, BZT - 1.0)]], M.ARM)
H.box(((BX0 + BX1) / 2, 0, BZT + 0.95), (BX1 - BX0 - 2.0, 0.6, 0.3), M.DK)
for s in (1, -1):
    for k in range(8): H.box((BX0 + 3.0 + k * 1.5, s * 10.7, BZT - 5.0), (0.6, 0.5, 4.4), M.BLK)                     # bonnet louvres
    H.box(((BX0 + BX1) / 2, s * 10.6, BZT - 1.8), (BX1 - BX0 - 1.0, 0.3, 0.3), M.DK)
H.box((BX1 + 0.5, 0, 24.0), (1.2, 20.6, 11.6), M.GMET)                                                              # the grille
for k in range(13): H.box((BX1 + 1.2, -9.0 + k * 1.5, 24.0), (0.6, 0.6, 10.4), M.DK)
H.box((BX1 + 0.9, 0, 24.0), (0.4, 19.0, 10.4), M.BLK)
for s in (1, -1):
    # the wing: broad and flat, its front edge down to the bumper, the headlamp on its nose
    H.hull([(x, s * y, z) for (x, y, z) in [(BX0 - 2.0, 10.0, 24.6), (BX1 + 1.0, 10.0, 24.6), (BX1 + 1.0, YB + 0.6, 24.6), (BX0 - 2.0, YB + 0.6, 24.6),
                                            (BX0 - 2.0, 10.0, 23.4), (BX1 + 1.0, 10.0, 23.4), (BX1 + 1.0, YB + 0.6, 23.4), (BX0 - 2.0, YB + 0.6, 23.4)]], M.ARM)
    H.hull([(x, s * y, z) for (x, z) in ((BX1 + 1.0, 24.6), (BX1 + 1.0, 23.4), (BX1 + 3.0, 17.0), (BX1 + 2.0, 17.0)) for y in (10.0, YB + 0.6)], M.ARM)
    H.hull([(x, s * y, z) for (x, z) in ((BX0 - 2.0, 24.6), (BX0 - 2.0, 23.4), (BX0 - 5.0, 15.6), (BX0 - 4.0, 15.6)) for y in (12.0, YB + 0.6)], M.ARM)
    kit.lamp(H, M, (BX1 - 1.0, s * (YB - 4.4), 27.6), 1, r=1.9)
    H.cyl((BX1 - 2.6, s * (YB - 4.4), 27.6), 2.2, 2.4, M.ARM, 'X', seg=18)
    for dy in (-1.8, 0.0, 1.8): H.box((BX1 + 0.2, s * (YB - 4.4) + dy, 27.6), (0.3, 0.3, 4.6), M.PARK)                  # the lamp's guard bars
    H.box((BX1 - 1.0, s * (YB - 1.0), 25.4), (1.2, 1.4, 1.0), M.AMBER)
H.box((BX1 + 4.0, 0, 16.6), (4.0, 2 * YB + 2.0, 4.6), M.GMET)                                                        # the massive bumper
H.box((BX1 + 6.1, 0, 16.6), (0.4, 2 * YB + 1.6, 3.6), M.DK)
H.cyl((BX1 + 3.0, 0, 21.0), 2.4, 14.0, M.PARK, 'Y', seg=20); H.cyl((BX1 + 3.0, 0, 21.0), 2.0, 12.0, M.STEEL, 'Y', seg=20)   # the winch drum
for y in (-7.6, 7.6): H.box((BX1 + 3.0, y, 21.0), (5.0, 1.2, 5.6), M.GMET)
kit.rod(H, (BX1 + 3.0, 0, 18.8), (BX1 + 6.6, 0, 15.4), 0.4, M.STEEL, seg=6)
for s in (1, -1):
    H.box((BX1 + 6.6, s * 14.0, 14.6), (2.6, 2.2, 3.0), M.DK); H.cyl((BX1 + 7.6, s * 14.0, 14.6), 1.2, 2.8, M.TEAM, 'Y', seg=12)   # red tow hooks
# ---- the heavy cab (x 16..32): flat split windscreen, rounded roof, doors with the star, spare wheel behind ----------------
CB0, CB1, CZ0, ROOF, BELT = 16.5, 32.0, 18.0, 44.0, 32.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0, YB - 1.0, CZ0), (CB1, YB - 1.0, CZ0), (CB1, YB - 1.0, BELT), (CB1 - 2.4, YB - 2.0, ROOF - 1.2),
                                                       (CB0, YB - 2.0, ROOF - 1.2), (CB0, YB - 1.0, BELT)]], M.ARM)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB1 - 2.4, YB - 2.0, ROOF - 1.2), (CB0, YB - 2.0, ROOF - 1.2), (CB1 - 3.4, YB - 5.0, ROOF + 0.4), (CB0 + 0.4, YB - 5.0, ROOF + 0.4)]], M.ARM)   # the rounded roof
H.box(((CB0 + CB1) / 2 - 1.0, 0, ROOF + 0.55), (CB1 - CB0 - 5.0, 2 * YB - 12.0, 0.4), M.TEAMD)
WN = Vector((ROOF - 1.2 - BELT, 0, 2.4)).normalized()
def wsp(t, y, d=0.0): return (CB1 - 2.4 * t + WN.x * d, y, BELT + (ROOF - 1.2 - BELT) * t + WN.z * d)
for s in (1, -1):
    H.hull([wsp(t, s * y, d) for t in (0.1, 0.88) for y in (1.4, YB - 4.0) for d in (-0.1, 0.15)], M.GLASS)
    H.hull([wsp(t, s * y, d) for t in (0.0, 1.0) for y in (YB - 4.0, YB - 1.6) for d in (0.0, 0.4)], M.DK)
    H.hull([wsp(t, s * y, d) for t in (0.0, 0.1) for y in (0.4, YB - 3.8) for d in (0.0, 0.4)], M.DK)
    H.hull([wsp(t, s * y, d) for t in (0.88, 1.0) for y in (0.4, YB - 3.8) for d in (0.0, 0.4)], M.DK)
    kit.rod(H, Vector(wsp(0.92, s * 4.0, 0.5)), Vector(wsp(0.4, s * 9.0, 0.5)), 0.17, M.BLK, seg=5)                    # wipers from the top
    H.box((CB1 + 0.2, s * 6.0, BELT - 1.0), (0.8, 3.0, 0.5), M.PARK)
H.hull([wsp(t, y, d) for t in (0.0, 1.0) for y in (-0.7, 0.7) for d in (0.0, 0.45)], M.DK)
for s in (1, -1):
    H.box((23.6, s * (YB - 0.85), 28.0), (13.0, 0.3, 18.0), M.TEAM)                                                 # the door (team)
    for x in (17.0, 30.2): H.box((x, s * (YB - 0.75), 29.0), (0.3, 0.3, 21.0), M.BLK)
    H.box((23.6, s * (YB - 0.7), 38.4), (11.0, 0.3, 6.0), M.GLASS)
    for (a, b) in (((18.2, 35.3), (29.0, 35.3)), ((18.2, 41.5), (29.0, 41.5)), ((18.2, 35.3), (18.2, 41.5)), ((29.0, 35.3), (29.0, 41.5))):
        kit.bar(H, (a[0], s * (YB - 0.4), a[1]), (b[0], s * (YB - 0.4), b[1]), 0.6, 0.6, M.DK, up=(0, s, 0))
    H.box((19.0, s * (YB - 0.4), BELT + 1.0), (2.2, 0.6, 0.7), M.CHROME)
    for z in (23.0, 31.0): H.box((30.6, s * (YB - 0.4), z), (1.2, 0.7, 1.8), M.PARK)
    for k in range(2): H.box((21.0, s * (YB - 0.2 + k * 0.4), 17.4 - k * 3.0), (6.0, 2.6, 0.6), M.PARK)           # steps
    kit.mirror(H, M, (CB1 - 0.6, s * (YB - 1.2), BELT + 1.2), s, arm=4.6, h=5.6, w=3.0)
H.cyl((12.0, 0, 33.0), WR, WW, M.RUB, 'X', seg=36); H.cyl((15.9, 0, 33.0), WR * 0.6, 0.8, M.RIM, 'X', seg=28)   # the spare wheel behind the cab
H.cyl((16.2, 0, 33.0), 1.6, 1.0, M.DK, 'X', seg=12)
for y in (-8.0, 8.0): H.box((12.0, y, 33.0), (1.0, 1.2, 2 * WR), M.PARK)
# ---- the command body (x -48..10): a high steel van, rounded roof edges, ribs, shuttered windows, the band ----------------
SX0, SX1, SZ0, SZ1 = -48.0, 7.5, 22.0, 52.0
H.hull([(x, s * y, z) for s in (1, -1) for x in (SX0, SX1) for (y, z) in ((YB, SZ0), (YB, SZ1 - 3.0), (YB - 1.6, SZ1 - 0.8), (YB - 4.0, SZ1))], BODY)
for z in (SZ0 + 8.0, SZ0 + 18.0):
    for s in (1, -1): H.box(((SX0 + SX1) / 2, s * (YB + 0.25), z), (SX1 - SX0, 0.6, 1.2), BODYD)                       # horizontal ribs
for x in (-36.0, -20.0, -4.0):
    for s in (1, -1): H.box((x, s * (YB + 0.15), (SZ0 + SZ1) / 2 - 1.0), (0.3, 0.3, SZ1 - SZ0 - 4.0), M.BLK)
for s in (1, -1):
    H.box(((SX0 + SX1) / 2, s * (YB + 0.3), SZ0 + 3.0), (SX1 - SX0, 0.4, 2.4), M.TEAM)                                # the red band
    for x in (-28.0, -12.0):   # small square windows with armoured shutters hinged above
        H.box((x, s * (YB + 0.1), 37.0), (5.0, 0.3, 5.0), M.GLASS)
        H.box((x, s * (YB + 0.25), 37.0), (5.8, 0.3, 0.6), M.DK); H.box((x, s * (YB + 0.25), 34.2), (5.8, 0.3, 0.6), M.DK)
        H.box((x, s * (YB + 1.6), 41.2), (6.0, 0.6, 5.0), BODYD, rx=s * 0.9)
    H.box((2.0, s * (YB + 0.5), 42.0), (5.0, 1.0, 3.6), M.BLK)
    for k in range(4): H.box((2.0, s * (YB + 1.0), 40.6 + k * 0.9), (4.6, 0.3, 0.35), BODYD)
# the body's rear: a door, a hanging ladder, the filter-ventilation unit
H.box((SX0 - 0.3, 0, 33.0), (0.6, 14.0, 24.0), BODYD)
H.box((SX0 - 0.6, -5.0, 33.0), (0.6, 1.0, 3.0), M.CHROME)
for y in (-4.0, 4.0): H.box((SX0 - 1.6, y, 16.0), (0.6, 0.6, 14.0), M.STEEL)
for z in range(10, 23, 3): H.box((SX0 - 1.6, 0, z), (0.6, 8.0, 0.6), M.STEEL)
H.box((SX0 - 2.4, 14.0, 42.0), (4.0, 7.0, 7.0), BODYD); H.cyl((SX0 - 4.6, 14.0, 42.0), 2.2, 0.6, M.BLK, 'X', seg=18)
for s in (1, -1): H.box((SX0 - 0.4, s * (YB - 2.0), 21.0), (0.6, 2.6, 1.6), M.REDL)
# ---- fuel tank, toolboxes and the battery box between the axles; the crew ladder -------------------------------------------
H.cyl((3.0, YB - 5.0, 16.4), 4.0, 14.0, M.ARM, 'X', seg=24)
for x in (-3.6, 9.6): H.cyl((x, YB - 5.0, 16.4), 4.2, 0.7, M.DK, 'X', seg=24)
kit.toolbox(H, M, (3.0, -(YB - 4.0), 16.6), (12.0, 6.0, 6.0), M.ARM)
kit.toolbox(H, M, (-25.0, YB - 3.6, 22.2), (6.0, 6.0, 4.4), M.GMET)
# ---- the roof: a canvas-covered rack, the folded dish on its plinth, the telescopic mast, a heavy whip ---------------------
RZ = SZ1
for x in (-44.0, -30.0, -16.0, -2.0, 7.0):
    for s in (1, -1): H.box((x, s * (YB - 5.0), RZ + 1.2), (0.8, 0.8, 2.4), M.STEEL)
for s in (1, -1): H.box(((SX0 + SX1) / 2, s * (YB - 5.0), RZ + 2.4), (SX1 - SX0 - 4.0, 0.8, 0.8), M.STEEL)
kit.tarp(H, M.CANV, (-6.0, -12.0, RZ + 0.4), (8.0, 12.0, RZ + 5.0), sag=0.8, n=3, seed=5)                              # canvas over the rack's front
for x in (-3.0, 5.0): H.box((x, 0, RZ + 4.7), (0.7, 24.6, 0.4), M.STRAP)
H.box((-28.0, 0, RZ + 1.4), (12.0, 16.0, 2.6), M.GREY)
ccar.dish(H, (-24.0, 0, RZ + 3.6), 14.4, 3.4, (0, 0, 1), M.GREY)
H.box((-24.0, 0, RZ + 2.6), (4.0, 4.0, 2.0), M.DK); H.cyl((-24.0, 0, RZ + 7.4), 1.0, 3.0, M.PARK, 'Z', seg=10)
for a in (0.0, 2.1, 4.2): H.cyl((-24.0 + 4.8 * math.cos(a), 4.8 * math.sin(a), RZ + 6.0), 0.22, 4.0, M.PARK, 'Z', seg=6)
MX, MY = SX0 + 4.0, YB - 5.0
H.cyl((MX, MY, RZ + 2.0), 2.2, 4.0, M.GMET, 'Z', seg=16)
for k, (r, h) in enumerate(((1.4, 9.0), (1.05, 8.0), (0.75, 8.0))):
    z0 = RZ + 4.0 + sum((9.0, 8.0, 8.0)[:k]); H.cyl((MX, MY, z0 + h / 2), r, h, M.STEEL, 'Z', seg=12)
    H.cyl((MX, MY, z0 + 0.4), r + 0.5, 0.8, M.DK, 'Z', seg=12)
H.cyl((MX, MY, RZ + 29.6), 1.0, 1.0, M.REDL, 'Z', seg=10)
H.box((6.0, YB - 4.0, RZ + 1.4), (3.6, 3.6, 2.8), M.ARM); kit.aerial(H, M, (6.0, YB - 4.0, RZ + 2.8), 22.0, r=0.3)        # a heavy whip on an armoured base
for s in (1, -1):
    for x in AX: kit.wheel(H, M, x, s * YW, s, WZ, WR, WW, tread=28, nuts=10)
    H.hull([(x, s * y, z) for x in (AX[0] - WR - 1.4, AX[1] + WR + 1.4) for y in (12.0, YW + WW / 2 + 0.8) for z in (WZ + WR + 0.6, WZ + WR + 1.8)], M.ARM)
    H.box((AX[0] - WR - 1.2, s * (YB - 2.4), WZ - 1.0), (0.4, 6.0, 7.0), M.BLK)
hull = H.finish(0.45)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('fob_star_%d' % s), 'fob_star', (23.6 * RH.DU, s * 40 * RH.DU, 26.0 * RH.DU), (0, -s, 0), 6.4, lift=0.15)
RH.run([], prod=None)
