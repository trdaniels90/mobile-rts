"""Rebel Mobile Construction Yard, HUD portrait model (Phase 2.7, agent J). Offline only: the game's Rebel MCV stays models.js
rbMcvModel.

The game's design (rbMcvModel): a tractor unit pulling a low-loader stacked with shipping containers (one rust, one in the
side's colour, a grey one on top), a rust-orange lattice crane folded back along the stack on its turntable, sandbags at the
front of the deck; a flat-fronted cab in the side's colour with a dark grille and two exhaust stacks behind it; four axles
(the trailer's tandem at the back, the drive axle under the crane, the steer axle under the cab).

Design units: 4 to a game voxel (rbMcvModel x 4), x forward, +y the truck's left (the near side in the portrait: the teal
container), z up. The game's sides are kept as the other Rebel vehicle portraits keep them (game y = portrait y).

Portrait detail: the cab with a framed split windscreen, wipers, a welded slat visor, a grille between the lamps, a pipe bull
bar welded on, doors with drop windows, hinges, handles, a scrap patch, mirrors, steps and grab rails, a roof rack with jerry
cans, a rolled tarp, a beacon and spot lamps; the exhaust stacks with heat shields; chassis rails, leaf springs, axles,
mudguards, the fuel tank and air tanks. The deck: side members with stake pockets and lashing rings, cross members, the
coupling under its front. The containers: corrugated walls, corner posts and castings, top and bottom rails, end doors, odd
plates welded over rust, rust streaks; lashing chains with binders to the deck; on the top container a tarp and jerry cans.
The crane: turntable and slewing ring, the machinery house with louvres and counterweight, the operator's cab, the A-frame,
the winch drum, a four-chord lattice boom with laced sides laid back on a welded boom rest on the top container, the head
sheaves and the hook block lashed down. Weathered teal, rust, scrap grey, dust. No markings, no insignia (the game shows none).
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
def dim(h, f): return tuple(v * f for v in kit.lin(h))
SCRAP = add('scrap_mc', (0.1, 0.098, 0.088), 0.22, 0.66, edge=ST['edge'] * 0.32, dark=ST['dark'], mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.5, ao=ST['ao'], panel=0.14, wear=ST['wear'] * 0.7)
CGREY = add('cgrey_mc', dim('#8f8a74', 0.72), 0.25, 0.62, edge=ST['edge'] * 0.5, dark=ST['dark'], mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 1.4, ao=ST['ao'], panel=0.12, wear=ST['wear'] * 1.1)
CGREYD = add('cgreyd_mc', dim('#8f8a74', 0.42), 0.3, 0.6, edge=ST['edge'] * 0.5, mottle=ST['mottle'] * 1.4, grain=ST['grain'] * 1.2, ao=ST['ao'], wear=ST['wear'])
RUSTD = add('rustd_mc', dim('#5a3420', 0.8), 0.35, 0.75, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.8, ao=ST['ao'], panel=0.1, wear=ST['wear'])
CRANE = add('crane_mc', dim('#b0602a', 0.8), 0.3, 0.58, edge=ST['edge'] * 0.6, dark=ST['dark'], mottle=ST['mottle'] * 1.7, grain=ST['grain'] * 1.4, ao=ST['ao'], panel=0.1, wear=ST['wear'] * 1.3)
CRANED = add('craned_mc', dim('#7a4220', 0.8), 0.35, 0.6, edge=ST['edge'] * 0.5, mottle=ST['mottle'] * 1.5, grain=ST['grain'] * 1.3, ao=ST['ao'], wear=ST['wear'])
TARPS = add('tarp_mc', kit.lin('#8a7d55'), 0.0, 0.9, mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.8, ao=ST['ao'], panel=0.12, edge=ST['edge'] * 0.2)
MUD = add('mud_mc', (0.075, 0.058, 0.04), 0.0, 0.95, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2.4, ao=ST['ao'], panel=0.2)
ROPE = add('rope_mc', (0.03, 0.03, 0.028), 0.6, 0.5, grain=ST['grain'], ao=ST['ao'])
g = random.Random(27)

H = Part('hull')
WR, WW, YW = 8.4, 8.0, 30.0
WZ = WR + 0.3
AXF, AXD, AXT = 52.0, 16.0, (-56.0, -42.0)          # steer, drive, the trailer's tandem (game x 13, 4, -14, -10.5)
DY = 29.0                                            # the deck's half width (game 8 less the side's overhang)
DZ0, DZ1 = 14.0, 20.0                                # the deck's underside and top (game z 3..5)
DX0, DX1 = -68.0, 36.0                               # the deck's ends (game x -17..9)

# ---- chassis: the tractor's rails, the trailer's frame, cross members, axles, springs ---------------------------------------
for s in (1, -1):
    H.box((32.0, s * 11.0, 11.6), (68.0, 3.0, 4.4), M.DK)                     # tractor rails (x -2..66)
    H.box((-30.0, s * 15.0, 12.0), (76.0, 3.6, 4.0), M.DK)                    # trailer main beams
for x in (-62.0, -48.0, -34.0, -20.0, -6.0, 8.0, 24.0):
    H.box((x, 0, 12.4), (2.4, 2 * DY - 4.0, 3.0), M.DK)                       # cross members under the deck
for x in (40.0, 62.0): H.box((x, 0, 11.6), (2.2, 22.0, 3.2), M.DK)
for x in (AXF, AXD) + AXT:
    H.cyl((x, 0, WZ), 1.3, 2 * YW - 4.0, M.DK, 'Y', seg=12)
    H.cyl((x, 0, WZ), 2.6, 3.4, M.PARK, 'Y', seg=16)
    sy = 11.0 if x > 0 else 15.0
    for s in (1, -1): kit.leaf_spring(H, M, x, s * sy, WZ + 1.8, 15.0, leaves=5, t=0.55, w=2.6, arch=0.8)
H.cyl((AXD - 2.0, 0, WZ), 3.0, 4.0, M.PARK, 'X', seg=16)                     # the drive axle's differential
kit.rod(H, (AXD + 2.0, 0, WZ), (40.0, 0, 11.0), 0.9, M.GMET, seg=10)          # the propeller shaft
for s in (1, -1): H.box(((AXT[0] + AXT[1]) / 2, s * 15.0, WZ + 3.6), (16.0, 2.2, 1.6), M.PARK)   # the tandem's beam
H.cyl((24.0, 0, 13.2), 7.0, 1.6, M.GMET, 'Z', seg=28)                          # the fifth wheel under the deck's neck
H.cyl((24.0, 0, 11.6), 2.0, 2.4, M.DK, 'Z', seg=12)
# fuel tank and air tanks on the near side between the drive and steer axles; the battery box on the far side
H.cyl((33.0, YW - 9.0, 9.4), 3.8, 10.0, M.STEEL, 'X', seg=24)
for x in (28.4, 37.6): H.cyl((x, YW - 9.0, 9.4), 4.1, 0.5, M.DK, 'X', seg=24)
for x in (30.0, 36.0): H.box((x, YW - 9.0, 13.0), (0.8, 8.4, 0.6), M.STRAP)
H.cyl((33.0, YW - 9.0, 13.4), 0.8, 0.8, M.DK, 'Z', seg=10)
H.cyl((33.0, -(YW - 9.0), 9.8), 2.4, 9.0, M.GREY, 'X', seg=18)
H.box((33.0, -(YW - 9.0), 5.6), (6.0, 4.0, 4.0), M.DK)

# ---- the deck: steel floor on side members, stake pockets and lashing rings, the headboard ---------------------------------
H.box(((DX0 + DX1) / 2, 0, DZ1 - 0.7), (DX1 - DX0, 2 * DY - 1.0, 1.4), M.GMET)                      # the floor plate
for x in range(int(DX0) + 4, int(DX1), 4): H.box((x, 0, DZ1 + 0.05), (0.5, 2 * DY - 3.0, 0.2), M.PARK)   # tread strips
for s in (1, -1):
    H.box(((DX0 + DX1) / 2, s * (DY - 0.6), (DZ0 + DZ1) / 2), (DX1 - DX0, 1.4, DZ1 - DZ0), SCRAP)      # the side member
    H.box(((DX0 + DX1) / 2, s * (DY - 0.1), DZ0 + 0.4), (DX1 - DX0, 2.4, 0.8), M.DK)                  # its bottom flange
    H.box(((DX0 + DX1) / 2, s * (DY - 0.1), DZ1 - 0.4), (DX1 - DX0, 2.4, 0.8), M.DK)                  # its top flange
    for x in range(int(DX0) + 6, int(DX1) - 2, 10):
        if any(abs(x - a) < WR + 2.0 for a in (AXD,) + AXT): continue
        H.box((x, s * (DY + 0.7), DZ1 - 2.2), (2.6, 1.4, 3.2), M.DK)                                   # stake pocket
        H.cyl((x + 5.0, s * (DY + 0.9), DZ0 + 2.0), 0.9, 0.4, M.STEEL, 'Y', seg=10)                    # lashing ring
for x in (DX0 + 0.6,): H.box((x, 0, (DZ0 + DZ1) / 2), (1.4, 2 * DY, DZ1 - DZ0), SCRAP)
for s in (1, -1):
    H.box((DX0 - 0.4, s * (DY - 4.0), 17.0), (0.6, 3.6, 2.0), M.REDL)
    H.box((DX0 - 0.4, s * (DY - 8.0), 17.0), (0.6, 2.4, 2.0), M.AMBER)
# the deck's mudguards over the drive axle and the trailer tandem (scrap plate), mud on them
for s in (1, -1):
    for (xa, xb, mi) in ((AXD - WR - 1.6, AXD + WR + 1.6, SCRAP), (AXT[0] - WR - 1.6, AXT[1] + WR + 1.6, M.RUST)):
        H.hull([(x, s * y, z) for x in (xa, xb) for y in (DY - 1.0, YW + WW / 2 + 1.0) for z in (DZ1 - 1.2, DZ1 + 0.2)], mi)
        H.box((xa + 0.3, s * (YW + 0.5), WZ + 2.0), (0.5, WW + 1.0, 9.0), M.BLK)                      # the mud flap
        H.box(((xa + xb) / 2, s * (YW + WW / 2 + 0.9), DZ1 - 1.2), (xb - xa - 2.0, 0.3, 1.4), MUD)

# ---- the cab (x 40..64): flat-fronted, teal; split windscreen in its frame, a slat visor, a grille between the lamps -----------
CB0, CB1, CZ0, ROOF, CY = 40.0, 64.0, 18.0, 54.0, 26.0
WS0 = 36.0                                                                                          # the windscreen's foot
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0, CY, CZ0), (CB1, CY, CZ0), (CB1, CY, WS0), (CB1 - 1.8, CY - 0.6, ROOF), (CB0, CY - 0.6, ROOF)]], M.TEAM)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB1 - 2.0, CY - 1.0, ROOF), (CB0 + 0.2, CY - 1.0, ROOF), (CB1 - 2.8, CY - 2.0, ROOF + 1.6), (CB0 + 0.8, CY - 2.0, ROOF + 1.6)]], M.TEAMD)
WN = Vector((ROOF - WS0, 0, 1.8)).normalized()
def wsp(t, y, d=0.0): return (CB1 - 1.8 * t + WN.x * d, y, WS0 + (ROOF - 1.4 - WS0) * t + WN.z * d)
for s in (1, -1):
    H.hull([wsp(t, s * y, d) for t in (0.07, 0.9) for y in (1.0, CY - 2.8) for d in (-0.1, 0.12)], M.GLASS)
    H.hull([wsp(t, s * y, d) for t in (0.0, 1.0) for y in (CY - 2.8, CY - 0.6) for d in (0.0, 0.45)], M.DK)
    H.hull([wsp(t, s * y, d) for t in (0.0, 0.07) for y in (0.4, CY - 2.6) for d in (0.0, 0.4)], M.DK)
    H.hull([wsp(t, s * y, d) for t in (0.9, 1.0) for y in (0.4, CY - 2.6) for d in (0.0, 0.4)], M.DK)
    kit.rod(H, Vector(wsp(0.1, s * 3.0, 0.5)), Vector(wsp(0.62, s * 10.0, 0.55)), 0.17, M.BLK, seg=5)   # wipers
H.hull([wsp(t, y, d) for t in (0.0, 1.0) for y in (-0.7, 0.7) for d in (0.0, 0.5)], M.DK)              # the centre post
# the slat visor welded over the top of the windscreen (scrap angle on two brackets)
for k in range(3): kit.bar(H, (CB1 + 2.2 - k * 0.6, -CY + 2.0, ROOF - 1.6 - k * 2.2), (CB1 + 2.2 - k * 0.6, CY - 2.0, ROOF - 1.6 - k * 2.2), 1.6, 0.5, SCRAP, up=(1, 0, 0.4))
for s in (1, -1): kit.bar(H, (CB1 - 1.0, s * (CY - 2.6), ROOF - 0.6), (CB1 + 2.8, s * (CY - 2.6), ROOF - 6.4), 0.8, 0.8, M.GMET)
# the front below the windscreen: the dark grille (game: the dark band between the lamps), the lamps, indicators
H.box((CB1 + 0.3, 0, 27.0), (0.8, 2 * CY - 12.0, 12.0), M.GMET)
H.box((CB1 + 0.55, 0, 27.0), (0.4, 2 * CY - 14.0, 10.4), M.BLK)
for k in range(9): H.box((CB1 + 0.8, 0, 22.4 + k * 1.15), (0.35, 2 * CY - 14.6, 0.45), M.GMET)
for y in (-12.0, 0.0, 12.0): H.box((CB1 + 0.85, y, 27.0), (0.4, 0.6, 10.4), M.GMET)
H.box((CB1 + 0.2, 0, 33.6), (0.6, 2 * CY - 2.0, 1.0), M.TEAMD)
for s in (1, -1):
    H.box((CB1 + 0.4, s * (CY - 3.0), 27.0), (0.8, 5.0, 6.2), M.GMET)
    kit.lamp(H, M, (CB1 + 0.9, s * (CY - 3.0), 27.4), 1, r=1.9)
    H.box((CB1 + 0.6, s * (CY - 3.0), 22.6), (0.6, 3.0, 1.2), M.AMBER)
# the bumper, tow hooks and the welded pipe bull bar
H.box((CB1 + 1.8, 0, 17.4), (3.4, 2 * CY + 2.0, 4.2), M.GMET)
for s in (1, -1):
    H.box((CB1 + 3.8, s * 11.0, 16.4), (1.8, 2.4, 2.4), M.DK)
    kit.rod(H, (CB1 + 4.6, s * 11.0, 16.4), (CB1 + 5.4, s * 11.0, 14.6), 0.6, M.DK, seg=8)
BB = CB1 + 6.0
for s in (1, -1):
    kit.rod(H, (CB1 + 3.4, s * 18.0, 18.6), (BB, s * 18.0, 19.6), 0.8, SCRAP, seg=10)
    kit.rod(H, (BB, s * 18.0, 19.6), (BB, s * 18.0, 33.0), 0.8, SCRAP, seg=10)
    kit.rod(H, (BB, s * 18.0, 33.0), (CB1 + 0.8, s * 20.0, 34.0), 0.8, SCRAP, seg=10)
    kit.rod(H, (BB, s * 18.0, 26.0), (BB - 0.6, s * (CY + 0.6), 24.0), 0.7, SCRAP, seg=10)
    kit.rod(H, (BB - 0.6, s * (CY + 0.6), 24.0), (CB1 + 1.0, s * (CY + 0.6), 20.0), 0.7, SCRAP, seg=10)
for z in (22.0, 30.0): kit.rod(H, (BB, -18.0, z), (BB, 18.0, z), 0.75, SCRAP, seg=10)
for y in (-6.0, 6.0): kit.rod(H, (BB, y, 22.0), (BB, y, 30.0), 0.55, SCRAP, seg=8)
for s in (1, -1): kit.weld(H, M, (BB, s * 18.0, 21.4), (BB, s * 18.0, 22.6), r=0.3, seed=3 + s)
# the doors: shut lines, framed drop windows, handles, hinges; the near door with a scrap patch; mirrors, steps, grab rails
for s in (1, -1):
    D0, D1 = CB0 + 3.0, CB1 - 4.0
    for x in (D0, D1): H.box((x, s * (CY + 0.05), (CZ0 + ROOF) / 2 + 1.0), (0.3, 0.3, ROOF - CZ0 - 4.0), M.BLK)
    H.box(((D0 + D1) / 2, s * (CY + 0.05), CZ0 + 2.0), (D1 - D0, 0.3, 0.3), M.BLK)
    for z in (26.0, 42.0): H.box((D1 + 0.4, s * (CY + 0.3), z), (1.2, 0.6, 2.0), M.PARK)
    H.box((D0 + 2.4, s * (CY + 0.35), 36.0), (2.8, 0.5, 0.6), M.CHROME)
    WX0, WX1 = D0 + 1.4, D1 - 1.2
    H.hull([(x, s * (CY - 0.15 + d), z) for (x, z) in [(WX0, 38.0), (WX1, 38.0), (WX0, ROOF - 2.2), (WX1, ROOF - 2.2)] for d in (0.0, 0.25)], M.GLASS)
    for (pa, pb) in (((WX0, 38.0), (WX0, ROOF - 2.2)), ((WX0, ROOF - 2.2), (WX1, ROOF - 2.2)), ((WX1, ROOF - 2.2), (WX1, 38.0)), ((WX1, 38.0), (WX0, 38.0))):
        kit.bar(H, (pa[0], s * (CY + 0.15), pa[1]), (pb[0], s * (CY + 0.15), pb[1]), 0.55, 0.6, M.DK, up=(0, s, 0))
    kit.mirror(H, M, (CB1 - 0.6, s * (CY - 0.4), 40.0), s, arm=4.6, h=6.0, w=2.8)
    for z in (15.0, 9.5): H.box((CB0 - 1.0, s * (CY - 1.0), z), (4.0, 3.6, 0.6), M.PARK)                       # steps behind the wheel
    kit.rod(H, (CB0 + 0.4, s * (CY + 0.8), 24.0), (CB0 + 0.4, s * (CY + 0.8), 44.0), 0.35, M.CHROME, seg=8)    # grab rail
    H.box((CB0 + 0.6, s * (CY + 0.4), 22.0), (5.0, 0.3, 2.0), M.BLK)                                          # a vent
kit.plate(H, M, (CB0 + 12.0, CY + 0.45, 28.4), (9.0, 0.6, 6.4), SCRAP, face='Y', s=1, nb=(3, 2))                # a patch on the near door
kit.weld(H, M, (CB0 + 7.6, CY + 0.6, 25.4), (CB0 + 7.6, CY + 0.6, 31.4), r=0.26, seed=5)
kit.plate(H, M, (CB0 + 11.0, -(CY + 0.45), 30.0), (8.0, 0.6, 9.0), M.RUST, face='Y', s=-1, nb=(2, 3))         # the far door: rust primer
# the front mudguards (the steer wheels stand out past the cab, as in the game)
for s in (1, -1):
    H.hull([(x, s * y, z) for x in (AXF - WR - 2.0, AXF + WR + 2.0) for y in (CY - 1.0, YW + WW / 2 + 1.0) for z in (WZ + WR + 0.8, WZ + WR + 2.0)], SCRAP)
    H.hull([(x, s * y, z) for x in (AXF + WR + 1.6, AXF + WR + 2.4) for y in (CY - 1.0, YW + WW / 2 + 1.0) for z in (WZ + 3.0, WZ + WR + 2.0)], SCRAP)
    H.box((AXF, s * (YW + WW / 2 + 0.9), WZ + WR + 1.4), (2 * WR + 2.0, 0.3, 1.0), MUD)
# the roof: a rack with jerry cans and a rolled tarp, a beacon, two spot lamps, a whip aerial
RZ = ROOF + 1.6
for x in (CB0 + 3.0, CB1 - 6.0):
    for s in (1, -1): kit.rod(H, (x, s * (CY - 3.0), RZ - 0.2), (x, s * (CY - 3.0), RZ + 2.6), 0.4, M.GMET, seg=6)
for s in (1, -1): kit.rod(H, (CB0 + 2.0, s * (CY - 3.0), RZ + 2.6), (CB1 - 5.0, s * (CY - 3.0), RZ + 2.6), 0.45, M.GMET, seg=8)
for x in (CB0 + 3.0, CB1 - 6.0): kit.rod(H, (x, -(CY - 3.0), RZ + 2.6), (x, CY - 3.0, RZ + 2.6), 0.45, M.GMET, seg=8)
H.box(((CB0 + CB1) / 2 - 1.5, 0, RZ + 0.3), (CB1 - CB0 - 10.0, 2 * CY - 8.0, 0.4), M.PARK)
for k, y in enumerate((14.0, 9.6, 5.2)): kit.jerry(H, M, (CB0 + 7.0, y, RZ + 3.2), rz=math.pi / 2, mi=(M.DRAB, M.RUST, M.OLD)[k])
kit.rod(H, (CB0 + 13.0, -18.0, RZ + 2.4), (CB0 + 13.0, -2.0, RZ + 2.4), 2.2, TARPS, seg=14)
for y in (-15.0, -5.0): H.cyl((CB0 + 13.0, y, RZ + 2.4), 2.35, 0.6, M.STRAP, 'Y', seg=14)
H.cyl((CB1 - 9.0, 0, RZ + 1.4), 1.6, 2.4, M.AMBER, 'Z', seg=16); H.cyl((CB1 - 9.0, 0, RZ + 0.2), 2.0, 0.6, M.DK, 'Z', seg=16)
for s in (1, -1):
    H.box((CB1 - 4.0, s * 9.0, RZ + 0.8), (1.6, 1.2, 1.6), M.DK)
    kit.lamp(H, M, (CB1 - 3.0, s * 9.0, RZ + 2.4), 1, r=1.3)
kit.aerial(H, M, (CB0 + 3.0, CY - 3.0, RZ + 2.8), 16.0)
# the exhaust stacks behind the cab corners (game: two stacks), heat shields, rain caps; the air cleaner
for s in (1, -1):
    ex, ey = CB0 - 3.0, s * (CY + 1.6)
    H.cyl((ex, ey, 41.0), 1.8, 38.0, M.RUST, 'Z', seg=18)
    H.cyl((ex, ey, 40.0), 2.5, 12.0, M.GREY, 'Z', seg=18)
    for z in (35.0, 45.0): H.cyl((ex, ey, z), 2.7, 0.7, M.DK, 'Z', seg=18)
    H.box((ex + 0.2, ey, 60.6), (4.2, 4.0, 0.4), M.DK, ry=-0.35)
    for z in (28.0, 52.0): H.box((CB0 - 1.2, ey - s * 1.4, z), (3.0, 1.0, 1.2), M.DK)
    H.cyl((ex, ey, 23.5), 1.6, 5.0, M.DK, 'Z', seg=12)
H.cyl((CB0 - 3.4, -(CY - 8.0), 46.0), 3.2, 12.0, M.OLD, 'Z', seg=20); H.cyl((CB0 - 3.4, -(CY - 8.0), 52.6), 3.5, 1.2, M.DK, 'Z', seg=20)
H.box((CB0 - 0.6, 0, 37.0), (1.2, 2 * CY - 4.0, 34.0), M.TEAMD)                                               # the cab's back wall
H.box((CB0 - 1.4, 6.0, 44.0), (0.5, 8.0, 5.0), M.GLASS)
for (a, b) in (((CB0 - 1.0, 8.0, 24.0), (34.0, 8.0, 21.0)), ((CB0 - 1.0, 10.0, 25.0), (34.0, 10.0, 21.0))):       # air and electric lines to the trailer
    kit.rod(H, a, b, 0.4, M.RUB if a[1] < 9 else M.HAZ, seg=6)

# ---- the containers: one rust (far side), one teal (near side), a grey one on top (game x -16..-2, -14..-5) -----------------
def container(x0, x1, y0, y1, z0, z1, mi, frame, seed, near=True, doors=True):
    L, W, Hh = x1 - x0, y1 - y0, z1 - z0
    xc, yc, zc = (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2
    H.box((xc, yc, zc), (L - 1.4, W - 1.4, Hh - 1.0), mi)
    for (yf, s) in ((y1, 1), (y0, -1)):                                          # corrugated side walls
        for x in [x0 + 2.6 + k * 2.8 for k in range(int((L - 4.0) / 2.8))]:
            H.box((x, yf - s * 0.7 + s * 0.25, zc), (1.5, 0.5, Hh - 4.2), mi)
    for (xf, s) in ((x1, 1), (x0, -1)):                                          # corrugated ends
        for y in [y0 + 2.6 + k * 2.8 for k in range(int((W - 4.0) / 2.8))]:
            H.box((xf - s * 0.7 + s * 0.25, y, zc), (0.5, 1.5, Hh - 4.2), mi)
    for x in [x0 + 3.0 + k * 3.6 for k in range(int((L - 4.0) / 3.6))]:          # roof bows
        H.box((x, yc, z1 - 0.35), (1.4, W - 3.0, 0.3), mi)
    for (x, y) in ((x0, y0), (x0, y1), (x1, y0), (x1, y1)):                        # corner posts and castings
        sx = 1 if x == x0 else -1; sy = 1 if y == y0 else -1
        H.box((x + sx * 1.1, y + sy * 1.1, zc), (2.2, 2.2, Hh - 2.4), frame)
        for z in (z0 + 1.2, z1 - 1.2):
            H.box((x + sx * 1.3, y + sy * 1.3, z), (2.6, 2.6, 2.4), M.GMET)
            H.box((x + sx * 1.3, y - sy * 0.05, z), (1.4, 0.3, 1.0), M.BLK)
            H.box((x - sx * 0.05, y + sy * 1.3, z), (0.3, 1.4, 1.0), M.BLK)
    for (y, sy) in ((y0, 1), (y1, -1)):                                            # top and bottom side rails
        for z in (z0 + 0.9, z1 - 0.9): H.box((xc, y + sy * 0.9, z), (L - 4.0, 1.8, 1.8), frame)
    for (x, sx) in ((x0, 1), (x1, -1)):
        for z in (z0 + 0.9, z1 - 0.9): H.box((x + sx * 0.9, yc, z), (1.8, W - 4.0, 1.8), frame)
    if doors:                                                                        # the doors at the back end: locking bars
        for y in [y0 + W * f for f in (0.16, 0.38, 0.62, 0.84)]:
            kit.rod(H, (x0 - 0.5, y, z0 + 2.4), (x0 - 0.5, y, z1 - 2.4), 0.35, M.GMET, seg=8)
            H.box((x0 - 0.8, y + 0.8, zc - 3.0), (0.5, 2.0, 0.6), M.GMET)
            for z in (z0 + 2.6, z1 - 2.6): H.box((x0 - 0.6, y, z), (0.6, 1.2, 1.2), M.DK)
        H.box((x0 - 0.3, yc, zc), (0.3, 0.4, Hh - 3.0), M.BLK)
CX0, CX1, CZ1 = -64.0, -8.0, 48.0
container(CX0, CX1, -DY, 0.0, DZ1, CZ1, M.RUST, RUSTD, 1, near=False)
container(CX0, CX1, 0.0, DY, DZ1, CZ1, M.TEAM, M.TEAMD, 2)
TX0, TX1, TY, TZ1 = -56.0, -20.0, 20.0, 60.0
container(TX0, TX1, -TY, TY, CZ1, TZ1, CGREY, CGREYD, 3)
# the teal container's wear: odd plates welded over rust-through, rust streaks from the top rail, a scrap patch on its front end
for (x, z, w, h, mi) in ((-48.0, 28.0, 10.0, 8.0, SCRAP), (-22.0, 37.0, 7.0, 6.0, M.RUST), (-34.0, 25.0, 5.0, 4.0, CGREY)):
    kit.plate(H, M, (x, DY + 0.45, z), (w, 0.5, h), mi, face='Y', s=1, br=0.3, nb=(3, 2))
    kit.weld(H, M, (x - w / 2, DY + 0.6, z - h / 2), (x + w / 2, DY + 0.6, z - h / 2), r=0.24, seed=int(x))
for (x, l) in ((-57.0, 9.0), (-40.5, 6.0), (-29.0, 11.0), (-14.0, 7.0), (-52.0, 5.0)):
    H.box((x, DY + 0.15, CZ1 - 2.0 - l / 2), (1.1, 0.25, l), RUSTD)
for (x, l) in ((-60.0, 5.0), (-11.0, 4.0)): H.box((x, DY + 0.15, DZ1 + 2.0 + l / 2), (2.2, 0.25, l), MUD)
kit.plate(H, M, (CX1 + 0.45, 14.0, 34.0), (0.6, 9.0, 10.0), SCRAP, face='X', s=1, nb=(2, 3))
kit.plate(H, M, (CX1 + 0.45, -16.0, 28.0), (0.6, 7.0, 6.0), M.TEAMD, face='X', s=1, nb=(2, 2))
# a ladder hung on the teal container's side, a spare wheel against the rust one's front end
LX = -20.0
for y in (LX - 3.0, LX + 3.0): kit.rod(H, (y, DY + 1.6, DZ1 + 1.0), (y + 0.6, DY + 1.6, CZ1 + 1.6), 0.45, M.GMET, seg=8)
for k in range(8):
    z = DZ1 + 3.0 + k * 3.4; kit.rod(H, (LX - 3.0 + z * 0.0, DY + 1.6, z), (LX + 3.0, DY + 1.6, z), 0.3, M.GMET, seg=6)
for z in (CZ1 - 1.0,): H.box((LX, DY + 0.9, z), (8.0, 1.4, 0.8), M.DK)
H.cyl((CX1 + 3.0, -14.0, DZ1 + WR + 0.4), WR, 5.0, M.RUB, 'X', seg=36)
H.cyl((CX1 + 5.6, -14.0, DZ1 + WR + 0.4), WR * 0.6, 0.6, M.RIM, 'X', seg=28)
H.cyl((CX1 + 5.9, -14.0, DZ1 + WR + 0.4), WR * 0.18, 0.8, M.DK, 'X', seg=14)
for k in range(18):
    a = k * 2 * math.pi / 18
    H.box((CX1 + 3.0, -14.0 + (WR + 0.2) * math.cos(a), DZ1 + WR + 0.4 + (WR + 0.2) * math.sin(a)), (4.2, WR * 0.2, 0.8), M.RUB, rx=a)
# lashing chains from the deck's rings to the bottom castings, with binders
for (x, s) in ((CX0 + 1.3, 1), (CX1 - 1.3, 1), (CX0 + 1.3, -1), (CX1 - 1.3, -1), (-36.0, 1)):
    a = Vector((x + (6.0 if x < -40 else -6.0), s * (DY + 1.2), DZ0 + 2.0)); b = Vector((x, s * (DY + 0.4), DZ1 + 1.2))
    if x == -36.0: a = Vector((-31.0, DY + 1.2, DZ0 + 2.0)); b = Vector((-36.0, DY + 0.9, CZ1 - 4.0))
    n = 8
    for k in range(n):
        p = a.lerp(b, k / n); q = a.lerp(b, (k + 1) / n)
        kit.rod(H, p, q, 0.32 if k % 2 else 0.26, M.STEEL, seg=5)
    m = a.lerp(b, 0.45); H.box(tuple(m + Vector((0, s * 0.4, 0))), (1.0, 0.8, 3.0), M.HAZ)
# on top of the grey container: a lashed tarp over stores, jerry cans, a cable drum
kit.tarp(H, TARPS, (TX0 + 3.0, 2.0, TZ1), (TX0 + 15.0, TY - 2.0, TZ1 + 4.6), sag=0.7, n=4, seed=8)
for y in (4.0, 12.0): H.box((TX0 + 9.0, y, TZ1 + 2.4), (13.0, 0.5, 5.0), M.STRAP)
for k, y in enumerate((-15.0, -11.0)): kit.jerry(H, M, (TX1 - 5.0, y, TZ1 + 2.6), rz=0.1 * k, mi=(M.DRAB, M.RUST)[k])
H.cyl((TX0 + 6.0, -10.0, TZ1 + 4.2), 4.0, 6.0, M.WOOD, 'Y', seg=24)
H.cyl((TX0 + 6.0, -10.0, TZ1 + 4.2), 3.0, 6.2, M.BLK, 'Y', seg=20)
for y in (-13.2, -6.8): H.cyl((TX0 + 6.0, y, TZ1 + 4.2), 4.6, 0.6, M.WOOD, 'Y', seg=24)

# ---- sandbags across the front of the deck (game: four bags at x 7) and a low wall along its near edge; stores ---------------
SX = 31.0
for row, (z, ys) in enumerate(((DZ1, (-22.5, -18.0, -13.5, 13.5, 18.0, 22.5)), (DZ1 + 1.7, (-20.2, -15.7, 15.7, 20.2)), (DZ1 + 3.4, (-18.0, 18.0)))):
    for y in ys:
        for dx in ((-2.4, 2.4) if row < 2 else (0.0,)):
            kit.sandbag(H, M, (SX + dx + g.uniform(-0.3, 0.3), y + g.uniform(-0.3, 0.3), z), rz=math.pi / 2 + g.uniform(-0.15, 0.15), l=4.4, w=2.6, h=1.8)
for row, (z, xs) in enumerate(((DZ1, (27.0, 22.6, 18.2)), (DZ1 + 1.7, (24.8, 20.4)), (DZ1 + 3.4, (22.6,)))):   # the near edge
    for x in xs: kit.sandbag(H, M, (x + g.uniform(-0.3, 0.3), DY - 2.4 + g.uniform(-0.2, 0.2), z), rz=g.uniform(-0.12, 0.12), l=4.4, w=2.6, h=1.8)
kit.toolbox(H, M, (SX, 0.0, DZ1 + 2.2), (6.0, 12.0, 4.4), mi=M.DRAB)
for k, x in enumerate((-4.0, 0.0)): kit.jerry(H, M, (x, DY - 3.0, DZ1 + 2.6), rz=math.pi / 2, mi=(M.TEAMD, M.DRAB)[k])

# ---- the crane (game: a turntable drum at x 3, z 5..8, a cab on it z 8..11): pedestal drum, slewing ring, machinery house, ----
# ---- operator's cab, boom foot, winch, A-frame ---------------------------------------------------------------------------
TCX = 12.0
H.cyl((TCX, 0, DZ1 + 0.8), 13.2, 1.6, M.GMET, 'Z', seg=40)
H.cyl((TCX, 0, DZ1 + 5.4), 11.6, 8.0, CRANE, 'Z', seg=40)                                             # the pedestal drum
for k in range(8):
    a = k * 2 * math.pi / 8 + 0.2; H.box((TCX + 11.8 * math.cos(a), 11.8 * math.sin(a), DZ1 + 5.0), (1.2, 1.2, 7.0), CRANED, rz=a)   # its ribs
for k in range(28):
    a = k * 2 * math.pi / 28; H.cyl((TCX + 12.5 * math.cos(a), 12.5 * math.sin(a), DZ1 + 1.7), 0.45, 0.4, M.DK, 'Z', seg=8)
H.cyl((TCX, 0, DZ1 + 10.2), 12.4, 1.6, CRANED, 'Z', seg=40)
H.cyl((TCX, 0, DZ1 + 11.6), 11.0, 1.2, M.GMET, 'Z', seg=40)                                           # the slewing ring
PZ = DZ1 + 13.0                                                                                       # the slewing platform's top
H.box((TCX + 1.0, -1.0, PZ - 0.6), (28.0, 22.0, 1.2), CRANED)
MX0, MX1, MZ1 = -1.0, 25.0, PZ + 12.0
H.box(((MX0 + MX1) / 2, -3.0, (PZ + MZ1) / 2), (MX1 - MX0, 16.0, MZ1 - PZ), CRANE)                   # the machinery house
H.box(((MX0 + MX1) / 2, -3.0, MZ1 + 0.3), (MX1 - MX0 + 0.6, 16.6, 0.6), CRANED)
for k in range(7): H.box((MX0 + 4.0 + k * 1.6, -11.1, PZ + 6.5), (0.8, 0.4, 6.0), M.BLK)             # louvres (far side)
for x in (MX0 + 6.0, MX0 + 15.0): H.box((x, -3.0, PZ + 6.0), (0.3, 16.3, MZ1 - PZ - 1.0), M.BLK)      # its panel seams
H.box((MX0 - 2.5, -1.0, PZ + 5.0), (5.0, 20.0, 10.0), RUSTD)                                          # the counterweight slabs
for z in (PZ + 1.8, PZ + 5.2, PZ + 8.6): H.box((MX0 - 5.1, -1.0, z), (0.3, 19.0, 0.3), M.BLK)
for y in (-7.0, 5.0): H.box((MX0 - 5.2, y, PZ + 10.4), (0.6, 2.4, 1.4), M.GMET)                     # lifting eyes
# the operator's cab on the near side (it faces back along the boom): glazed, a door, a grab rail, a work lamp
OX0, OX1, OY0, OY1, OZ1 = 3.0, 21.0, 5.0, 11.4, PZ + 14.0
H.box(((OX0 + OX1) / 2, (OY0 + OY1) / 2, (PZ + OZ1) / 2), (OX1 - OX0, OY1 - OY0, OZ1 - PZ), CRANE)
H.box(((OX0 + OX1) / 2, (OY0 + OY1) / 2, OZ1 + 0.3), (OX1 - OX0 + 0.8, OY1 - OY0 + 0.8, 0.6), CRANED)
H.box((9.0, OY1 + 0.1, PZ + 9.4), (10.0, 0.3, 6.4), M.GLASS); H.box((17.6, OY1 + 0.1, PZ + 6.6), (4.0, 0.3, 10.4), M.GLASS)
for (a, b) in (((3.8, PZ + 6.0), (14.2, PZ + 6.0)), ((3.8, PZ + 12.8), (14.2, PZ + 12.8)), ((3.8, PZ + 6.0), (3.8, PZ + 12.8)), ((14.2, PZ + 6.0), (14.2, PZ + 12.8))):
    kit.bar(H, (a[0], OY1 + 0.3, a[1]), (b[0], OY1 + 0.3, b[1]), 0.5, 0.5, CRANED, up=(0, 1, 0))
for x in (15.4, 19.8): H.box((x, OY1 + 0.25, PZ + 6.6), (0.4, 0.4, 11.0), CRANED)
H.box((19.0, OY1 + 0.4, PZ + 6.0), (0.6, 0.3, 1.0), M.CHROME)
H.box((OX0 - 0.1, (OY0 + OY1) / 2, PZ + 10.0), (0.3, OY1 - OY0 - 1.4, 5.4), M.GLASS)
kit.plate(H, M, (8.0, OY1 + 0.35, PZ + 2.6), (8.0, 0.4, 3.4), M.RUST, face='Y', s=1, nb=(3, 2))        # a patch under the window
kit.rod(H, (OX1 + 0.9, OY1 + 0.6, PZ + 1.0), (OX1 + 0.9, OY1 + 0.6, PZ + 12.0), 0.3, M.GMET, seg=6)
kit.lamp(H, M, (OX0 - 0.8, OY1 - 2.0, OZ1 - 1.6), -1, r=1.0)
# the boom's foot: a pedestal and lugs on the house's front, the heel pin
HEEL = Vector((18.0, 0.0, MZ1 + 11.0))
H.box((18.0, 0, MZ1 + 4.0), (10.0, 13.0, 8.0), CRANE)
for s in (1, -1): H.hull([(x, s * y, z) for x in (12.0, 23.0) for y in (3.6, 5.6) for z in (MZ1 + 7.8,)] + [(x, s * y, HEEL.z + 2.0) for x in (16.0, 20.0) for y in (3.6, 5.6)], CRANED)
H.cyl(tuple(HEEL), 1.4, 13.6, M.GMET, 'Y', seg=14)
for s in (1, -1): H.cyl((HEEL.x, s * 6.9, HEEL.z), 2.0, 0.6, M.DK, 'Y', seg=6)
# the winch drum, its rope
WD = Vector((6.0, -3.0, MZ1 + 3.6))
H.cyl(tuple(WD), 3.0, 12.0, M.GMET, 'Y', seg=24); H.cyl(tuple(WD), 3.3, 10.6, ROPE, 'Y', seg=24)
for y in (-9.4, 3.4): H.cyl((WD.x, y, WD.z), 4.3, 0.8, CRANED, 'Y', seg=24)
for s in (1, -1): H.box((WD.x, WD.y + s * 7.0, MZ1 + 1.6), (4.6, 1.0, 3.4), CRANED)
# the A-frame (gantry) and its pendant ropes to the boom head
AF = Vector((4.0, 0.0, MZ1 + 18.0))
for s in (1, -1):
    kit.bar(H, (0.0, s * 8.0, MZ1), (AF.x, s * 1.8, AF.z), 1.5, 1.5, CRANE, up=(1, 0, 0))
    kit.bar(H, (12.0, s * 8.0, MZ1), (AF.x + 0.6, s * 1.8, AF.z - 0.6), 1.2, 1.2, CRANE, up=(1, 0, 0))
H.cyl(tuple(AF), 1.2, 5.6, M.GMET, 'Y', seg=12)
H.cyl(tuple(AF + Vector((0, 0, 0.2))), 2.2, 1.2, CRANED, 'Y', seg=18)

# ---- the lattice boom: laid back along the stack, resting on a welded rest on the grey container (game: boom to x -15) --------
REST_X = -49.0
REST = Vector((REST_X, 0.0, HEEL.z + (HEEL.x - REST_X) * (TZ1 + 1.8 - HEEL.z) / (HEEL.x - TX1)))               # where the boom's bottom chords sit on the rest
U = (REST - HEEL).normalized()                          # along the boom, toward the head
Wd = Vector((-U.z, 0, U.x)) if U.x < 0 else Vector((U.z, 0, -U.x))
if Wd.z < 0: Wd = -Wd                                   # the boom's "up"
BL = (-64.0 - HEEL.x) / U.x                             # its length: the head over the deck's back end
BD = 7.0                                                # its depth
def hw(t):                                              # half width along it: narrow at the heel and the head
    return 2.4 + 3.4 * min(1.0, t / 14.0) if t < BL - 8.0 else 5.8 - 2.4 * (t - (BL - 8.0)) / 8.0
def dp(t): return BD * min(1.0, 0.35 + t / 12.0) if t < BL - 8.0 else BD * (1.0 - 0.35 * (t - (BL - 8.0)) / 8.0)
def P(t, side, top): return HEEL + U * t + Wd * (dp(t) if top else 0.0) + Vector((0, side * hw(t), 0))
NS = 40
ts = [BL * k / NS for k in range(NS + 1)]
for side in (1, -1):
    for top in (0, 1):
        for a, b in zip(ts, ts[1:]): kit.rod(H, P(a, side, top), P(b, side, top), 0.95, CRANE, seg=8)
lace = [k * BL / 17 for k in range(18)]
for i, (a, b) in enumerate(zip(lace, lace[1:])):
    for side in (1, -1):                                                                   # the sides: zigzag, a post at each panel
        kit.rod(H, P(a, side, i % 2), P(b, side, 1 - i % 2), 0.46, CRANED, seg=6)
        kit.rod(H, P(a, side, 0), P(a, side, 1), 0.32, CRANED, seg=6)
    kit.rod(H, P(a, 1, 1), P(b, -1, 1), 0.34, CRANED, seg=6)                                 # top lacing
    kit.rod(H, P(a, -1, 0), P(b, 1, 0), 0.34, CRANED, seg=6)                                 # bottom lacing
    kit.rod(H, P(a, -1, 1), P(a, 1, 1), 0.3, CRANED, seg=6)
for t in (BL * 0.33, BL * 0.66):                                                           # splice plates where its sections bolt up
    for side in (1, -1):
        for top in (0, 1): H.box(tuple(P(t, side, top) + Vector((0, side * 0.6, 0))), (2.6, 0.4, 2.0), M.GMET)
# the head: sheaves between cheek plates, the hook block hanging and chained down to the container's back end
HD = P(BL, 0, 0) + Wd * (dp(BL) / 2)
for s in (1, -1): H.hull([tuple(HD + U * du + Wd * dw + Vector((0, s * 3.0, 0))) for du in (-3.0, 2.0) for dw in (-3.6, 3.6)] + [tuple(HD + U * du + Vector((0, s * 3.6, 0))) for du in (-3.0, 2.0)], CRANE)
for dw in (-1.2, 1.8): H.cyl(tuple(HD + Wd * dw + U * 0.4), 2.6, 4.4, M.GMET, 'Y', seg=20)
H.cyl(tuple(HD + U * 0.4), 0.8, 8.6, M.STEEL, 'Y', seg=10)
HB = Vector((HD.x + 0.6, 0.0, CZ1 + 7.0))
for y in (-0.8, 0.8): kit.rod(H, HD + Wd * -1.2 + Vector((0, y, -2.4)), HB + Vector((0, y, 3.0)), 0.22, ROPE, seg=5)
H.box(tuple(HB + Vector((0, 0, 1.4))), (3.6, 3.6, 4.4), M.HAZ)
H.cyl(tuple(HB + Vector((0, 0, 1.8))), 1.4, 3.8, M.GMET, 'Y', seg=14)
for k in range(6):                                                                        # the hook
    a = k * math.pi / 5; H.box((HB.x + 1.2 * math.sin(a) * 0.0 + 1.4 * math.cos(a), 0, HB.z - 1.6 - 1.4 * math.sin(a)), (0.9, 0.9, 0.9), M.GMET)
H.box((HB.x - 1.4, 0, HB.z - 0.6), (0.9, 0.9, 2.2), M.GMET)
for k in range(5):
    p = Vector((HB.x, 0, HB.z - 2.8)).lerp(Vector((HB.x - 3.0, 4.0, CZ1 + 0.4)), k / 5); q = Vector((HB.x, 0, HB.z - 2.8)).lerp(Vector((HB.x - 3.0, 4.0, CZ1 + 0.4)), (k + 1) / 5)
    kit.rod(H, p, q, 0.28, M.STEEL, seg=5)
# the pendant ropes from the A-frame to the head, the hoist rope from the drum over the A-frame
for s in (1, -1): kit.rod(H, AF + Vector((0, s * 2.2, 0)), HD + Wd * 3.0 + Vector((0, s * 2.4, 0)), 0.3, ROPE, seg=5)
kit.rod(H, WD + Vector((0, 3.0, 3.2)), AF + Vector((0, 0, -0.6)), 0.25, ROPE, seg=5)
# the boom rest: a welded trestle of scrap tube on the grey container, a timber saddle, a strap round the boom
for s in (1, -1):
    kit.rod(H, (REST_X - 4.0, s * 9.0, TZ1), (REST_X, s * 6.4, REST.z - 1.6), 0.7, SCRAP, seg=8)
    kit.rod(H, (REST_X + 4.0, s * 9.0, TZ1), (REST_X, s * 6.4, REST.z - 1.6), 0.7, SCRAP, seg=8)
    H.box((REST_X, s * 9.0, TZ1 + 0.3), (10.0, 2.4, 0.6), M.DK)
    kit.weld(H, M, (REST_X - 4.2, s * 9.0, TZ1 + 0.6), (REST_X + 4.2, s * 9.0, TZ1 + 0.6), r=0.24, seed=9 + s)
H.box((REST_X, 0, REST.z - 1.6), (2.4, 15.0, 1.8), SCRAP)
H.box((REST_X, 0, REST.z - 0.35), (3.4, 12.0, 0.9), M.WOOD)
for s in (1, -1): kit.rod(H, P((REST_X - HEEL.x) / U.x, s, 1) + Vector((0, s * 0.6, 0.4)), (REST_X, s * 7.2, REST.z - 1.6), 0.28, M.STRAP, seg=5)
kit.rod(H, P((REST_X - HEEL.x) / U.x, 1, 1) + Vector((0, 0.6, 0.5)), P((REST_X - HEEL.x) / U.x, -1, 1) + Vector((0, -0.6, 0.5)), 0.3, M.STRAP, seg=5)

# ---- wheels -----------------------------------------------------------------------------------------------------------
for s in (1, -1):
    for x in (AXF, AXD) + AXT: kit.wheel(H, M, x, s * YW, s, WZ, WR, WW, tread=26, nuts=8)
hull = H.finish(0.45)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
RH.run([], prod=None)
