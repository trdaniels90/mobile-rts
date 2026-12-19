"""Soviet Rocket Battery, HUD portrait model (Phase 2.7). Offline only: the game's Rocket Battery stays models.js rbatModel.

The game's design, detailed: a six-wheeled army truck (three axles, the rear pair close) with a forward-control cab in the side's
red, a dark-red flat bed, a turntable at the bed's rear carrying a boxed rack of six rocket tubes (two rows of three) raised toward
the front, the warheads' light tips showing at the tubes' mouths, the rack's back frame in the side's red; blast shields either side
of the cab (here: armoured shutters over the windows and bolted blast plates on the cab's flanks, a blast wall behind it, all
needed because the salvo is rippled forward over the cab). Against the V2's single long missile: six heavy rockets fired at
structures. In the approved Soviet armour for the running gear, rack and chassis. 80 x 48 design units (data.js 20 x 12 px).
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
RH.MATS.append(pbr('rb_soot', (0.03, 0.024, 0.02), 0.3, 0.75, edge=ST['edge'] * 0.3, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2, ao=ST['ao'])); SOOT = len(RH.MATS) - 1
H = Part('hull')
WR, WW, YW = 8.0, 6.4, 17.0
WZ = WR + 0.3
AX = (-31.0, -15.0, 27.0)                        # the axles (the game's -7, -2.5, 7 px; the rear tandem close)

# ---- chassis: frame rails, a belly, the front bumper with its winch and tow hooks -----------------------------------------
for s in (1, -1): H.box((-4.0, s * 8.0, 11.4), (86.0, 3.0, 3.6), M.DK)
H.box((-4.0, 0, 13.0), (82.0, 20.0, 2.0), M.PARK)
H.box((45.6, 0, 12.4), (3.0, 38.0, 4.4), M.DK); H.box((47.3, 0, 12.4), (0.4, 34.0, 3.0), M.PARK)
for s in (1, -1): H.cyl((47.6, s * 13.0, 10.0), 0.9, 2.0, M.STEEL, 'Y', seg=10); H.box((47.0, s * 13.0, 10.0), (1.6, 2.6, 2.6), M.DK)
H.cyl((47.6, 0, 9.4), 1.5, 11.0, M.GMET, 'Y', seg=20); H.cyl((47.6, 0, 9.4), 1.6, 5.4, M.STEEL, 'Y', seg=20)   # the winch drum and cable
for s in (1, -1): H.box((47.6, s * 6.2, 9.4), (3.4, 0.6, 3.8), M.DK)

# ---- the cab: forward control (over the front wheels), in the side's red; the raked windscreen in two panes ---------------
CF, CB_, CX, BELT, ROOF, CY = 18.0, 17.0, 44.0, 30.0, 42.0, 17.6
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB_, CY, CF), (CX, CY, CF), (CX, CY, BELT), (CX - 2.8, CY - 0.4, ROOF - 0.6), (CB_, CY, ROOF - 0.6),
                                                       (CB_, CY - 1.0, ROOF + 0.3), (CX - 3.6, CY - 1.4, ROOF + 0.3), (CX + 0.4, CY - 1.0, CF + 0.6)]], M.TEAM)
H.box((CB_ + 11.0, 0, ROOF + 0.5), (21.0, 2 * CY - 3.0, 0.8), M.TEAMD)                                   # the roof panel (the game's darker red)
H.box((CX - 0.2, 0, CF - 2.6), (3.6, 2 * CY, 5.6), M.DK)                                               # the lower front under the cab
kit.grille(H, M, (CX + 0.3, 0, 23.4), 7.0, 22.0, n=10, along='Y', F=Matrix.Translation((CX + 0.3, 0, 23.4)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-CX - 0.3, 0, -23.4)))
for s in (1, -1):
    kit.lamp(H, M, (CX + 0.5, s * 14.2, 22.0), 1, r=1.5)
    for dy in (-1.6, 0.0, 1.6): H.box((CX + 1.4, s * 14.2 + dy, 22.0), (0.3, 0.3, 3.8), M.DK)             # headlight guard bars
    H.box((CX + 1.4, s * 14.2, 23.9), (1.6, 3.8, 0.3), M.DK)
    kit.lamp(H, M, (CX + 0.4, s * 16.2, 18.8), 1, r=0.7, amber=True)
    kit.pane(H, M, (CX - 0.15, BELT + 0.8), (CX - 2.6, ROOF - 1.6), s * 1.2, s * 15.6)
    H.box((30.0, s * (CY + 0.12), 33.6), (11.0, 0.3, 6.4), M.GLASS)                                        # side window
    for (a, b) in [((CB_ + 7.6, s * (CY + 0.1), CF + 0.6), (CB_ + 7.6, s * (CY + 0.1), ROOF - 1.4)), ((37.4, s * (CY + 0.1), CF + 0.6), (37.4, s * (CY + 0.1), ROOF - 1.4)),
                   ((CB_ + 7.6, s * (CY + 0.1), CF + 0.6), (37.4, s * (CY + 0.1), CF + 0.6))]:
        dkit.seam(H, M, a, b, w=0.35, d=0.35)                                                               # the door's outline
    H.box((35.6, s * (CY + 0.3), 28.6), (2.0, 0.4, 0.6), M.CHROME)                                         # door handle
    strut(H, (CB_ + 6.8, s * (CY + 0.5), CF + 2.0), (CB_ + 6.8, s * (CY + 0.5), ROOF - 4.0), 0.3, M.CHROME, seg=8)   # grab rail
    # the steps below the door, the mudguards over the front wheels
    for z in (14.6, 9.6): H.box((40.0, s * (CY - 0.4), z), (4.4, 2.6, 0.5), M.PARK)
    H.box((40.0, s * (CY - 1.6), 12.4), (4.4, 0.4, 6.0), M.DK)
    H.hull([(x, s * y, z) for x in (AX[2] - WR - 1.8, AX[2] + WR + 1.8) for y in (11.0, YW + WW / 2 + 0.6) for z in (WZ + WR + 0.8, WZ + WR + 2.0)], M.TEAMD)
    # mirrors on arms
    strut(H, (CX - 1.6, s * CY, 36.0), (CX + 1.6, s * (CY + 4.0), 37.0), 0.22, M.PARK, seg=6)
    strut(H, (CX - 1.6, s * CY, 31.0), (CX + 1.6, s * (CY + 4.0), 34.0), 0.22, M.PARK, seg=6)
    H.box((CX + 1.8, s * (CY + 4.2), 35.6), (0.8, 2.2, 3.8), M.PARK); H.box((CX + 2.25, s * (CY + 4.2), 35.6), (0.2, 1.8, 3.2), M.GLASS)
    H.box((CX - 0.3, s * 7.6, BELT + 1.2), (0.3, 6.0, 0.3), M.BLK, ry=-0.24)                                # wipers
H.box((CX - 0.1, 0, (BELT + ROOF) / 2), (0.6, 1.0, ROOF - BELT - 2.0), M.DK)                             # the windscreen's centre post
for y in (-6.0, 0.0, 6.0): H.box((CX - 3.4, y, ROOF + 1.1), (1.0, 1.6, 0.8), M.AMBER)                    # roof marker lights
kit.hatch(H, M, (CB_ + 7.0, -6.0, ROOF + 0.9), 2.8)
kit.aerial(H, M, (CB_ + 2.0, 14.0, ROOF + 0.9), 18.0)

# ---- the blast protection: armoured shutters hinged above the windscreen (raised), bolted blast plates on the cab's flanks,
# a blast wall behind the cab with the rack's travel lock on it -----------------------------------------------------------
SHF = Matrix.Translation((CX - 3.0, 0, ROOF + 0.6)) @ Matrix.Rotation(-0.42, 4, 'Y')
for s in (1, -1):
    H.box((3.4, s * 8.2, 0.4), (7.4, 14.6, 0.9), M.ARM, F=SHF)
    for k in range(3): H.box((3.4, s * (2.6 + k * 5.4), 0.95), (6.6, 0.4, 0.3), M.DK, F=SHF)                 # stiffeners
    for y in (3.0, 13.0): H.cyl((0.0, s * y, 0.0), 0.7, 2.6, M.DK, 'Y', seg=12, F=SHF)                      # hinges
    H.box((CX - 2.6, s * 9.0, ROOF - 0.4), (1.2, 1.0, 2.2), M.PARK)                                         # its stay
    # the blast plate standing off the cab's rear flank on brackets, bolts round its edge
    dkit.plate(H, M, (CB_ + 4.2, s * (CY + 1.1), 31.0), (8.8, 0.8, 18.0), M.ARM, nb=(3, 2), axis='Y' if s > 0 else '-Y', br=0.3)
    for z in (24.0, 38.0): H.box((CB_ + 4.2, s * (CY + 0.5), z), (3.0, 1.0, 1.0), M.DK)
    # a shutter folded up over the side window
    H.box((30.0, s * (CY + 0.9), ROOF - 0.2), (11.4, 0.6, 3.0), M.ARM, rx=s * 0.5)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(15.4, CY + 0.6, CF - 1.0), (16.6, CY + 0.6, CF - 1.0), (15.4, CY + 0.6, ROOF + 4.0), (16.6, CY, ROOF + 4.0)]], M.ARM)   # the blast wall
for y in (-14.0, -7.0, 0.0, 7.0, 14.0): H.box((15.0, y, 30.0), (0.6, 1.2, 26.0), M.DK)                    # its ribs
for z in (21.0, 39.0):
    for y in (-16.0, -10.0, -4.0, 4.0, 10.0, 16.0): H.cyl((15.0, y, z), 0.32, 0.5, M.GMET, 'X', seg=8)
for s in (1, -1): H.box((13.6, s * 6.0, ROOF + 3.6), (2.6, 1.4, 4.0), M.DK)                               # the travel lock's cradle
H.box((13.6, 0, ROOF + 2.0), (2.6, 13.4, 1.0), M.DK); H.box((13.2, 0, ROOF + 4.2), (1.4, 8.0, 1.2), M.RUB)
# the exhaust stack behind the cab, the air filter, a spare wheel on the blast wall
strut(H, (14.0, -15.0, 14.0), (14.0, -15.0, 46.0), 0.9, M.GMET, seg=14); H.box((14.0, -15.0, 46.4), (2.4, 2.4, 0.4), M.DK, ry=0.4)
H.cyl((13.6, -15.0, 36.0), 1.3, 8.0, M.GREY, 'Z', seg=14); H.cyl((14.0, -15.0, 45.0), 1.0, 1.4, M.RUST, 'Z', seg=14)
H.cyl((12.6, 15.4, 30.0), 2.2, 9.0, M.ARM, 'Z', seg=20); H.cyl((12.6, 15.4, 34.8), 2.4, 0.8, M.DK, 'Z', seg=20)   # air filter
tube(H, [(12.6, 15.4, 25.6), (12.6, 15.4, 22.0), (16.0, 15.4, 20.0)], 0.9, M.GMET)

# ---- the bed: a flat deck in the side's dark red, low sides, the stabiliser jacks down at the rear -------------------------
BZ = 18.0
H.box((-14.0, 0, BZ - 1.0), (60.0, 34.0, 2.0), M.TEAMD)
for s in (1, -1):
    H.box((-14.0, s * 16.8, BZ + 1.2), (60.0, 0.8, 2.8), M.TEAMD)
    for x in range(-42, 16, 8): H.box((x, s * 17.3, BZ + 1.2), (0.6, 0.4, 3.0), M.DK)
    H.hull([(x, s * y, z) for x in (AX[0] - WR - 1.4, AX[1] + WR + 1.4) for y in (11.0, YW + WW / 2 + 0.6) for z in (WZ + WR + 0.8, WZ + WR + 2.0)], M.ARM)   # rear mudguards
    H.box((-42.0, s * 20.0, 10.0), (3.0, 3.0, 8.0), M.DK); H.box((-42.0, s * 20.0, 5.6), (5.0, 5.0, 1.0), M.PARK)   # stabiliser jacks, down
    dkit.ram(H, M, (-42.0, s * 20.0, 16.0), (-42.0, s * 20.0, 8.0), r=0.9, ext=0.4)
    H.box((-43.0, s * 18.0, BZ - 1.2), (2.0, 6.0, 2.4), M.DK)
    H.box((-44.6, s * 14.0, 15.0), (0.6, 2.4, 1.4), M.REDL)
    kit.toolbox(H, M, (0.0, s * 18.6, 12.4), (8.0, 2.4, 4.0), M.ARM)
for x in (-30.0, -8.0, 8.0): H.box((x, 0, BZ + 0.05), (0.3, 33.0, 0.15), M.BLK)
for x in (-40.0, -2.0, 12.0):
    for s in (1, -1): H.cyl((x, s * 15.4, BZ + 0.2), 0.7, 0.4, M.GMET, 'Z', seg=10)
# crew lockers and a cable drum for the firing line at the bed's front, jerry cans, a tarp roll
kit.toolbox(H, M, (6.0, 10.8, BZ + 2.6), (8.0, 6.0, 5.2), M.DRAB)
H.cyl((6.0, -10.0, BZ + 3.6), 3.0, 3.6, M.GMET, 'Y', seg=28); H.cyl((6.0, -10.0, BZ + 3.6), 2.2, 3.8, M.BLK, 'Y', seg=24)
for y in (-12.0, -8.0): H.box((6.0, y, BZ + 1.4), (5.0, 0.6, 3.0), M.DK)
for y in (2.0, -2.0): kit.jerry(H, M, (10.0, y, BZ + 2.6), mi=M.DRAB)
H.cyl((-40.0, -11.0, BZ + 1.8), 1.7, 9.0, M.CANV, 'Y', seg=16)
# ---- the chassis below: cross members, fuel tanks with straps, air tanks, a battery box, leaf springs, differentials ----------
for x in (-40.0, -24.0, -6.0, 12.0, 38.0): H.box((x, 0, 11.4), (1.4, 16.0, 2.6), M.DK)
for s in (1, -1):
    H.cyl((4.0, s * 12.6, 10.4), 2.8, 9.0, M.ARM, 'X', seg=28); H.cyl((4.0, s * 12.6, 10.4), 2.95, 0.4, M.DK, 'X', seg=28)
    for x in (1.0, 7.0): H.cyl((x, s * 12.6, 10.4), 2.95, 0.6, M.STRAP, 'X', seg=28)
    H.cyl((8.6, s * 12.6, 12.6), 0.6, 0.6, M.GMET, 'X', seg=10)
    for x in AX:
        for k, (l, dz) in enumerate(((15.0, 0.0), (12.0, -0.6), (9.0, -1.2), (6.0, -1.8))): H.box((x, s * 11.0, WZ + 2.6 + dz), (l, 2.4, 0.5), M.GMET)
        for dx in (-1.6, 1.6): H.box((x + dx, s * 11.0, WZ + 1.6), (0.5, 2.8, 3.0), M.DK)
        strut(H, (x + 3.0, s * 10.0, WZ + 0.6), (x + 5.4, s * 9.0, 12.0), 0.5, M.PARK, seg=8)
    H.box(((AX[0] + AX[1]) / 2, s * 11.0, WZ + 1.0), (AX[1] - AX[0] + 4.0, 1.6, 1.4), M.DK)
    H.cyl(((AX[0] + AX[1]) / 2, s * 11.0, WZ + 1.0), 1.4, 2.4, M.GMET, 'Y', seg=14)
    H.cyl((-23.0, s * 11.6, 9.8), 1.4, 6.0, M.GMET, 'X', seg=16)
    # mud on the guards, mud flaps
    H.box((AX[2], s * (YW + 1.6), WZ + WR + 1.2), (2 * WR + 2.0, WW + 0.4, 0.3), MUD)
    H.box(((AX[0] + AX[1]) / 2, s * (YW + 1.6), WZ + WR + 1.0), (AX[1] - AX[0] + 2 * WR, WW + 0.4, 0.3), MUD)
    H.box((AX[2] - WR - 1.7, s * (YW + 1.4), WZ + 1.0), (0.5, WW, 6.0), M.RUB)
    H.box((AX[0] - WR - 1.5, s * (YW + 1.4), WZ + 1.0), (0.5, WW, 6.0), M.RUB)
for x in AX: H.cyl((x, 0, WZ), 2.6, 4.0, M.DK, 'X', seg=20); H.cyl((x, 0, WZ), 2.7, 0.5, M.GMET, 'Y', seg=20)
kit.toolbox(H, M, (-10.0, -12.4, 10.6), (4.0, 3.0, 3.0), M.DK)
for s in (1, -1):
    for x in AX: kit.wheel(H, M, x, s * YW, s, WZ, WR, WW, tread=26, nuts=8)
for x in AX: H.cyl((x, 0, WZ), 1.4, 2 * YW - 4.0, M.DK, 'Y', seg=12)

# ---- the turntable at the bed's rear, the trunnion posts, the elevating rams -----------------------------------------------
TX = -24.0
H.cyl((TX, 0, BZ + 1.0), 12.0, 2.0, M.DK, 'Z', seg=48); H.cyl((TX, 0, BZ + 2.6), 11.0, 1.2, M.ARM, 'Z', seg=48)
for k in range(24): a = 2 * math.pi * k / 24; H.cyl((TX + 11.6 * math.cos(a), 11.6 * math.sin(a), BZ + 2.1), 0.32, 0.4, M.GMET, 'Z', seg=6)
H.box((TX - 4.0, 0, BZ + 3.6), (14.0, 22.0, 1.2), M.ARM)
TH = 0.36; PX, PZ, LR = -38.0, BZ + 9.0, 54.0
E = Matrix.Translation((PX, 0, PZ)) @ Matrix.Rotation(-TH, 4, 'Y')
def at(sx, z=0.0, y=0.0): return E @ Vector((sx, y, z))
for s in (1, -1):
    H.hull([(x, s * y, z) for x in (PX - 3.0, PX + 5.0) for y in (14.0, 16.4) for z in (BZ + 4.0,)] + [(PX - 2.0, s * 14.0, PZ + 1.6), (PX + 2.0, s * 14.0, PZ + 1.6),
           (PX - 2.0, s * 16.4, PZ + 1.6), (PX + 2.0, s * 16.4, PZ + 1.6)], M.ARM)                       # the trunnion posts
    H.cyl((PX, s * 16.8, PZ), 1.9, 1.0, M.GMET, 'Y', seg=18); H.cyl((PX, s * 17.4, PZ), 0.9, 0.6, M.CHROME, 'Y', seg=12)
    H.box((TX + 6.0, s * 7.0, BZ + 4.8), (5.0, 3.0, 2.4), M.DK)
    dkit.ram(H, M, (TX + 6.0, s * 7.0, BZ + 5.4), at(26.0, -1.0, s * 7.0), r=1.3, ext=0.5)
    tube(H, [(TX + 4.0, s * 4.6, BZ + 4.4), (TX - 4.0, s * 4.6, BZ + 4.4), (PX + 3.0, s * 4.6, BZ + 5.0)], 0.3, M.BLK)
H.box((TX + 8.0, 0, BZ + 5.4), (6.0, 6.0, 3.6), M.GMET); H.cyl((TX + 8.0, 0, BZ + 7.6), 1.6, 1.0, M.DK, 'Z', seg=14)   # the traverse drive
H.box((TX - 1.0, 8.0, BZ + 6.0), (5.0, 4.0, 4.4), M.DRAB); H.box((TX - 1.0, 8.0, BZ + 8.3), (5.3, 4.3, 0.3), M.DK)   # the firing-control box
hull = H.finish(0.45)

# ---- the rack: a boxed frame of six tubes (two rows of three), raised toward the front; the back frame in the side's red -----
R = Part('rack')
TR, YC, ZR = 4.0, (-11.4, 0.0, 11.4), (5.0, 13.6)
for k, z in enumerate(ZR):
    for y in YC:
        F = E @ Matrix.Translation((0, y, z))
        R.cyl((LR / 2, 0, 0), TR, LR - 2.0, M.GMET if k == 0 else M.PARK, 'X', seg=32, F=F)                 # the tube
        R.cyl((LR - 1.0, 0, 0), TR + 0.25, 1.6, M.DK, 'X', seg=32, F=F); R.cyl((LR - 0.1, 0, 0), TR - 0.5, 0.3, M.BLK, 'X', seg=28, F=F)   # the mouth's ring
        for x in (13.0, 27.0, 41.0): R.cyl((x, 0, 0), TR + 0.18, 0.7, M.DK, 'X', seg=32, F=F)               # its bands
        # the rocket's warhead showing at the mouth: an ogive, the game's light tip, a dark joint band, the fuze
        sloft(R, [(LR - 2.0, 0, TR - 0.6, TR - 0.6, TR - 0.6), (LR + 1.6, 0, TR - 0.6, TR - 0.6, TR - 0.6)], M.ROCKET, n=28, sub=1, F=F)   # the rocket's body
        sloft(R, [(LR + 1.6, 0, TR - 0.62, TR - 0.62, TR - 0.62), (LR + 4.4, 0, TR - 1.0, TR - 1.0, TR - 1.0), (LR + 7.4, 0, TR - 2.0, TR - 2.0, TR - 2.0),
                  (LR + 10.0, 0, 0.9, 0.9, 0.9), (LR + 11.0, 0, 0.15, 0.15, 0.15)], M.IVORY, n=28, sub=4, F=F)          # the warhead: a long ogive
        R.cyl((LR + 1.6, 0, 0), TR - 0.5, 0.5, M.DK, 'X', seg=28, F=F)
        R.cyl((LR + 10.6, 0, 0), 0.45, 0.8, M.WARRED, 'X', seg=12, F=F)                                      # the fuze
        # the tube's rear: the rocket's nozzle, soot round the opening
        R.cyl((1.0, 0, 0), TR + 0.25, 2.0, M.DK, 'X', seg=32, F=F); R.cyl((-0.05, 0, 0), TR - 0.4, 0.3, SOOT, 'X', seg=28, F=F)
        R.cyl((-0.1, 0, 0), 1.6, 0.4, M.BLK, 'X', seg=20, F=F)
# the box frame: three bulkheads (the rear one in the side's red), corner rails, a floor plate, side rails, lifting eyes
ZL, ZH, YL = ZR[0] - TR - 1.0, ZR[1] + TR + 1.0, 17.0
for (x, mi, w) in ((3.0, M.TEAM, 3.0), (27.0, M.ARM, 1.6), (LR - 3.6, M.ARM, 2.0)):
    R.box((x, 0, ZL + 0.6), (w, 2 * YL, 1.2), mi, F=E); R.box((x, 0, ZH - 0.6), (w, 2 * YL, 1.2), mi, F=E)
    for y in (-YL + 0.6, -5.7, 5.7, YL - 0.6): R.box((x, y, (ZL + ZH) / 2), (w, 1.2, ZH - ZL), mi, F=E)
    R.box((x, 0, (ZR[0] + ZR[1]) / 2), (w, 2 * YL, 0.9), mi, F=E)
R.box((3.0, 0, (ZL + ZH) / 2), (0.6, 2 * YL - 1.0, ZH - ZL - 1.0), M.TEAM, F=E @ Matrix.Translation((-1.2, 0, 0)))   # (the back frame's plate)
for (xa, xb) in ((3.0, 27.0), (27.0, LR - 3.6)):
    for y in (-YL + 0.6, YL - 0.6):
        for z in (ZL + 0.6, ZH - 0.6): R.box(((xa + xb) / 2, y, z), (xb - xa, 1.0, 1.0), M.ARM, F=E)
        strut(R, at(xa + 1.0, ZL + 1.2, y), at(xb - 1.0, ZH - 1.2, y), 0.4, M.ARM, seg=8)                     # diagonal braces
R.box((LR / 2, 0, ZL + 0.2), (LR - 6.0, 2 * YL - 2.0, 0.6), M.ARM, F=E)                                   # the floor plate
for x in (3.0, 27.0, LR - 3.6):
    for y in (-YL, YL): R.cyl((x, y * 1.03, ZH + 0.6), 0.8, 0.5, M.DK, 'Y', seg=12, F=E)                    # lifting eyes
R.cyl((0, 0, 0), 1.6, 2 * YL + 2.0, M.PARK, 'Y', seg=16, F=E @ Matrix.Translation((0, 0, ZL - 0.4)))       # the pivot tube
for y in (-YL - 1.2, YL + 1.2): R.box((2.0, y, ZL + 1.6), (5.0, 1.2, 4.0), M.DK, F=E)                       # its brackets
for y in (-7.0, 7.0): R.box((26.0, y, ZL - 0.8), (4.0, 2.4, 2.0), M.DK, F=E)                                # the rams' lugs
# the firing harness: a junction box on the back frame, cables to each tube's igniter, the main line down to the turntable
R.box((1.0, 0, ZH + 1.4), (3.0, 8.0, 2.6), M.DRAB, F=E)
for y in YC:
    for z in ZR: tube(R, [tuple(at(1.0, ZH + 0.4, 0.0)), tuple(at(1.2, z + TR * 0.7, y * 0.9))], 0.18, M.BLK, seg=6)
tube(R, [tuple(at(-0.4, ZH + 1.2, 3.0)), tuple(at(-2.0, ZL, 3.0)), (PX + 3.0, 4.6, BZ + 5.0)], 0.3, M.BLK, seg=8)
# stencils (no text): hazard marks on the bulkheads, the red-white danger strip at the mouth end
for y in (-YL - 0.05, YL + 0.05):
    R.box((LR - 3.6, y, ZH - 3.0), (2.1, 0.2, 2.6), M.HAZ, F=E); R.box((27.0, y, ZL + 3.0), (1.7, 0.2, 2.0), M.HAZ, F=E)
rack = R.finish(0.25)

RH.rig([hull, rack], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('rb_star_%d' % s), 'rb_star', (31.0 * RH.DU, s * 30 * RH.DU, 23.5 * RH.DU), (0, -s, 0), 6.0, lift=0.15)
RH.run([], prod=None)
