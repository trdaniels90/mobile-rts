"""Soviet V2 Rocket Launcher, HUD portrait model (Phase 2.3). Offline only: the game's launcher stays models.js v2Model.

The game's design, detailed: a six-wheeled truck (three axles), the cab up front, a launch rail on the back pivoting on its
rear end, carrying a single large rocket raised for launch (the game raises it 0.85 radians; the portrait shows it partly
raised, so the whole rocket and the erector read). The rocket in the game's colours: an olive body, a light band, a red
warhead; four fins at its tail. The truck in the approved Soviet armour, the cab doors and bed sides in the team red.
88 x 48 design units (data.js 22 x 12 px).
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
H = Part('hull')
WR, WW, YW = 8.0, 6.4, 17.0
WZ = WR + 0.3
AX = (-34.0, -18.0, 26.0)                        # the axles (the game's -8, -3, 7 px, the rear pair closer)
# chassis: frame rails, a belly, the bumper
for s in (1, -1): H.box((-4.0, s * 8.0, 11.4), (84.0, 3.0, 3.6), M.DK)
H.box((-4.0, 0, 13.0), (80.0, 20.0, 2.0), M.PARK)
H.box((44.6, 0, 12.6), (3.0, 38.0, 4.0), M.DK); H.box((46.3, 0, 12.6), (0.4, 34.0, 2.8), M.PARK)
for s in (1, -1): H.cyl((46.5, s * 13.0, 10.0), 1.0, 2.0, M.DK, 'Y', seg=10)
# the cab: a short bonnet and an upright cab, the windscreen in two panes, doors in the team red
CB0, CB1, ROOF, BELT = 22.0, 36.0, 36.0, 26.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB1 - 0.5, 17.0, 14.0), (45.0, 17.0, 14.0), (45.0, 17.0 - 1.0, 23.0), (CB1 - 0.5, 17.0, 23.0 + 0.6), (CB1 - 0.5, 17.0 - 1.0, 23.0 + 0.9), (45.0 - 1.0, 17.0 - 2.0, 23.0 + 0.4)]], M.ARM)   # the bonnet
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0, 17.0, 14.0), (CB1, 17.0, 14.0), (CB1, 17.0, BELT), (CB1 - 2.5, 17.0 - 0.4, ROOF), (CB0, 17.0, ROOF - 0.4),
                                                       (CB0, 17.0 - 1.0, ROOF + 0.4), (CB1 - 3.0, 17.0 - 1.4, ROOF + 0.4)]], M.ARM)   # the cab, its front raked above the waist
kit.grille(H, M, (45.2, 0, 18.6), 7.0, 20.0, n=9, along='Y', F=Matrix.Translation((45.2, 0, 18.6)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-45.2, 0, -18.6)))
for s in (1, -1):
    kit.lamp(H, M, (45.4, s * 13.6, 20.6), 1, r=1.4)
    kit.pane(H, M, (CB1 + 0.25, BELT + 0.8), (CB1 - 2.2, ROOF - 1.0), s * 1.4, s * (15.0))
    H.box((29.0, s * 17.15, 20.0), (12.0, 0.3, 9.0), M.TEAM)                            # door (red)
    H.box((29.0, s * 17.2, 31.0), (11.0, 0.3, 7.0), M.GLASS)                            # side window
    for x in (22.6, 35.4): H.box((x, s * 17.25, 24.0), (0.3, 0.3, 21.0), M.BLK)
    H.box((33.4, s * 17.4, 25.6), (2.0, 0.4, 0.6), M.CHROME)
    H.box((37.4, s * 19.6, 30.0), (0.5, 4.4, 0.5), M.PARK); H.box((37.6, s * 21.6, 30.6), (0.8, 2.2, 3.6), M.PARK)
    # mudguards over the front wheels, the steps
    H.hull([(x, s * y, z) for x in (AX[2] - WR - 1.6, AX[2] + WR + 1.6) for y in (11.0, YW + WW / 2 + 0.6) for z in (WZ + WR + 0.8, WZ + WR + 2.2)], M.ARM)
    H.box((CB0 + 2.0, s * 18.0, 14.6), (4.0, 2.4, 0.6), M.PARK)
H.box((CB1 + 0.3, 0, (BELT + ROOF) / 2), (0.5, 1.0, ROOF - BELT - 1.6), M.DK)
H.box((CB0 + 6.0, 0, ROOF + 0.8), (10.0, 26.0, 1.0), M.ARM)                            # roof plate
kit.hatch(H, M, (CB0 + 5.0, 6.0, ROOF + 0.9), 2.6)
kit.aerial(H, M, (CB0 + 1.0, -14.0, ROOF + 0.6), 16.0)
# the bed: a flat deck with the rail's pivot at the rear, low team-red sides, the erector's hydraulic ram, outriggers
BZ = 18.0
H.box((-10.0, 0, BZ - 1.0), (64.0, 34.0, 2.0), M.ARM)
for s in (1, -1):
    H.box((-10.0, s * 16.8, BZ + 1.4), (64.0, 0.8, 3.2), M.TEAM)
    for x in range(-38, 20, 8): H.box((x, s * 17.3, BZ + 1.4), (0.6, 0.4, 3.4), M.DK)
    H.hull([(x, s * y, z) for x in (AX[0] - WR - 1.4, AX[1] + WR + 1.4) for y in (11.0, YW + WW / 2 + 0.6) for z in (WZ + WR + 0.8, WZ + WR + 2.0)], M.ARM)   # rear mudguards
    H.box((-42.0, s * 20.0, 10.0), (3.0, 3.0, 8.0), M.DK); H.box((-42.0, s * 20.0, 5.0), (5.0, 5.0, 1.0), M.PARK)   # stabiliser jacks, down
    H.box((-42.6, s * 14.0, 15.0), (0.6, 2.4, 1.4), M.REDL)
    kit.toolbox(H, M, (-3.0, s * 18.6, 12.4), (7.0, 2.4, 4.0), M.ARM)
for k, y in enumerate((-8.0, -4.0)): kit.jerry(H, M, (14.0, y, BZ + 2.6), mi=M.DRAB)
# wheels: six, military tyres
for s in (1, -1):
    for x in AX: kit.wheel(H, M, x, s * YW, s, WZ, WR, WW, tread=26, nuts=8)
for x in AX: H.cyl((x, 0, WZ), 1.4, 2 * YW - 4.0, M.DK, 'Y', seg=12)

# ---- the erector: a rail pivoting on the bed's rear end, the rocket on it, raised by TH ------------------------------------
TH = 0.42; PX, PZ, L = -44.0, BZ + 6.4, 66.0
E = Matrix.Translation((PX, 0, PZ)) @ Matrix.Rotation(-TH, 4, 'Y')
def at(sx, z=0.0, y=0.0): return E @ Vector((sx, y, z))
for s in (1, -1):
    H.box((PX + 1.0, s * 4.0, BZ + 3.0), (5.0, 2.0, 6.4), M.DK)                         # the pivot brackets
    H.box((L / 2 - 2.0, s * 3.4, -0.6), (L - 4.0, 1.4, 2.4), M.GREY, F=E)               # the rail's two beams
for sx in range(4, int(L) - 6, 9): H.box((sx, 0, -0.6), (1.2, 8.2, 1.6), M.GREY, F=E)    # cross members
H.cyl((0, 0, 0), 1.8, 10.0, M.PARK, 'Y', F=Matrix.Translation((PX, 0, PZ)))              # the pivot pin
# the erector: an A-frame of two arms from a trunnion bracket on the bed to the rail, two hydraulic rams, their lines
TRX = -12.0
for s in (1, -1):
    H.box((TRX, s * 6.0, BZ + 1.6), (5.0, 2.4, 3.2), M.DK); H.cyl((TRX, s * 6.0, BZ + 2.2), 1.3, 3.0, M.GMET, 'Y', seg=16)
    a0 = Vector((TRX, s * 6.0, BZ + 2.2)); a1 = at(L * 0.42, -1.4, s * 3.4)
    strut(H, a0, a1, 0.9, M.GREY, seg=10); strut(H, a0 + Vector((0, 0, 0)), at(L * 0.30, -1.4, s * 3.4), 0.7, M.GREY, seg=10)
    dkit.ram(H, M, (-2.0, s * 4.2, BZ + 1.6), at(L * 0.56, -1.6, s * 4.0), r=1.2, ext=0.48)
    H.box((-2.0, s * 4.2, BZ + 0.8), (4.0, 3.0, 1.6), M.DK)
    tube(H, [(-2.0, s * 2.6, BZ + 0.4), (10.0, s * 2.6, BZ + 0.4), (20.6, s * 2.6, BZ + 0.4), (20.6, s * 2.6, 24.0)], 0.3, M.BLK)
    for sx in range(6, int(L) - 8, 8): H.cyl((sx, s * 4.15, -0.6), 0.7, 0.2, M.BLK, 'Y', seg=12, F=E)          # lightening holes in the beams
    H.box((L - 2.0, s * 3.4, 0.2), (3.0, 1.6, 3.4), M.DK, F=E)                                                 # the rail's nose stops
H.box((L * 0.36, 0, -1.4), (2.0, 8.6, 1.4), M.GREY, F=E)
# the blast deflector at the bed's rear, a hydraulic pump and tank on the bed, tie-down rings, deck seams
H.hull([(x, y, z) for y in (-9.0, 9.0) for (x, z) in ((-43.0, BZ + 0.2), (-46.0, BZ + 0.2), (-46.6, BZ + 6.0), (-45.8, BZ + 6.4))], M.GMET)
H.box((-45.0, 0, BZ + 6.3), (2.0, 18.4, 0.5), M.RUST)
H.cyl((8.0, -10.6, BZ + 2.4), 2.0, 7.0, M.GMET, 'X', seg=20); H.box((8.0, -10.6, BZ + 0.6), (6.0, 3.6, 1.2), M.DK)   # hydraulic tank
H.box((14.6, -10.6, BZ + 1.8), (3.0, 3.0, 3.6), M.GMET); H.cyl((14.6, -10.6, BZ + 3.9), 0.6, 0.6, M.CHROME, 'Z', seg=10)
for x in (-36.0, -20.0, 0.0, 16.0):
    for s in (1, -1): H.cyl((x, s * 15.4, BZ + 0.2), 0.7, 0.4, M.GMET, 'Z', seg=10)
for x in (-26.0, -4.0): H.box((x, 0, BZ + 0.05), (0.3, 33.0, 0.15), M.BLK)
# crew lockers along the bed's left side, a cable drum for the launch-control line, a tarp roll
for x in (-34.0, -24.0): kit.toolbox(H, M, (x, 12.6, BZ + 2.4), (8.0, 4.4, 4.8), M.DRAB)
H.cyl((10.0, 11.0, BZ + 3.6), 3.0, 3.6, M.GMET, 'Y', seg=28); H.cyl((10.0, 11.0, BZ + 3.6), 2.2, 3.8, M.BLK, 'Y', seg=24)
for y in (9.0, 13.0): H.box((10.0, y, BZ + 1.4), (5.0, 0.6, 3.0), M.DK)
H.cyl((-38.0, -12.0, BZ + 1.8), 1.7, 10.0, M.CANV, 'X', seg=16)
# ---- the chassis: cross members, fuel tanks with straps, air tanks, a battery box, leaf springs, differentials, a walking beam ----
for x in (-40.0, -26.0, -6.0, 12.0, 38.0): H.box((x, 0, 11.4), (1.4, 16.0, 2.6), M.DK)
for s in (1, -1):
    H.cyl((9.0, s * 12.6, 10.4), 2.8, 9.0, M.ARM, 'X', seg=28); H.cyl((9.0, s * 12.6, 10.4), 2.95, 0.4, M.DK, 'X', seg=28)
    for x in (6.0, 12.0): H.cyl((x, s * 12.6, 10.4), 2.95, 0.6, M.STRAP, 'X', seg=28)
    H.cyl((13.6, s * 12.6, 12.6), 0.6, 0.6, M.GMET, 'X', seg=10)                                               # filler cap
    for x in AX:                                                                                          # leaf springs, U-bolts, shackles
        for k, (l, dz) in enumerate(((15.0, 0.0), (12.0, -0.6), (9.0, -1.2), (6.0, -1.8))): H.box((x, s * 11.0, WZ + 2.6 + dz), (l, 2.4, 0.5), M.GMET)
        for dx in (-1.6, 1.6): H.box((x + dx, s * 11.0, WZ + 1.6), (0.5, 2.8, 3.0), M.DK)
        for dx in (-7.4, 7.4): H.box((x + dx, s * 11.0, WZ + 3.6), (1.0, 1.6, 2.0), M.DK)
        strut(H, (x + 3.0, s * 10.0, WZ + 0.6), (x + 5.4, s * 9.0, 12.0), 0.5, M.PARK, seg=8)                 # shock absorber
    H.box(((AX[0] + AX[1]) / 2, s * 11.0, WZ + 1.0), (AX[1] - AX[0] + 4.0, 1.6, 1.4), M.DK)                     # the tandem's walking beam
    H.cyl(((AX[0] + AX[1]) / 2, s * 11.0, WZ + 1.0), 1.4, 2.4, M.GMET, 'Y', seg=14)
    H.cyl((-28.0, s * 11.6, 9.8), 1.4, 6.0, M.GMET, 'X', seg=16)                                                 # air tanks
for x in AX: H.cyl((x, 0, WZ), 2.6, 4.0, M.DK, 'X', seg=20); H.cyl((x, 0, WZ), 2.7, 0.5, M.GMET, 'Y', seg=20)  # differentials
kit.toolbox(H, M, (-12.0, 12.4, 10.6), (4.0, 3.0, 3.0), M.DK)                                                   # battery box
# ---- the cab: wipers, a sun visor, roof marker lights, door seams and handles, grab rails, mirrors on arms, the exhaust stack,
# bonnet louvres and hinge, the winch and the bumper's tow hooks, headlight guards, a spare wheel behind the cab, mud
for s in (1, -1):
    H.box((CB1 + 0.3, s * 7.6, BELT + 1.0), (0.3, 6.0, 0.3), M.BLK, ry=-0.2)                                   # wipers
    for (a, b) in [((23.2, s * 17.35, 15.4), (23.2, s * 17.35, 33.6)), ((34.8, s * 17.35, 15.4), (34.8, s * 17.35, 33.6)), ((23.2, s * 17.35, 15.4), (34.8, s * 17.35, 15.4))]:
        dkit.seam(H, M, a, b, w=0.35, d=0.35)
    strut(H, (21.4, s * 17.6, 16.0), (21.4, s * 17.6, 30.0), 0.3, M.CHROME, seg=8)                              # grab rail
    strut(H, (CB1 - 1.0, s * 17.4, 30.6), (37.6, s * 21.4, 32.0), 0.22, M.PARK, seg=6)                           # mirror arms
    strut(H, (CB1 - 1.0, s * 17.4, 26.0), (37.6, s * 21.4, 29.0), 0.22, M.PARK, seg=6)
    H.box((37.8, s * 21.6, 30.6), (0.3, 1.8, 3.2), M.GLASS)
    for k in range(5): H.box((39.0 + k * 1.4, s * 16.9, 19.4), (0.5, 0.3, 3.0), M.BLK)                         # bonnet louvres
    for dy in (-1.6, 0.0, 1.6): H.box((46.2, s * 13.6 + dy, 20.6), (0.3, 0.3, 3.4), M.DK)                      # headlight guard bars
    H.cyl((46.8, s * 10.0, 11.2), 0.8, 2.0, M.STEEL, 'Y', seg=10)                                              # tow hooks
    H.box((AX[2], s * (YW + 1.6), WZ + WR + 1.2), (2 * WR + 2.0, WW + 0.4, 0.3), MUD)
    H.box(((AX[0] + AX[1]) / 2, s * (YW + 1.6), WZ + WR + 1.0), (AX[1] - AX[0] + 2 * WR, WW + 0.4, 0.3), MUD)
    H.box((AX[2] - WR - 1.5, s * (YW + 1.4), WZ + 1.0), (0.5, WW, 6.0), M.RUB)                                 # mud flaps
    H.box((AX[0] - WR - 1.5, s * (YW + 1.4), WZ + 1.0), (0.5, WW, 6.0), M.RUB)
H.box((CB1 - 0.6, 0, ROOF + 1.2), (3.0, 30.0, 0.5), M.ARM, ry=0.25)                                            # sun visor
for y in (-6.0, 0.0, 6.0): H.box((CB1 - 1.2, y, ROOF + 1.6), (1.0, 1.6, 0.8), M.AMBER)
H.box((40.6, 0, 23.5), (9.0, 0.5, 0.4), M.DK)
H.cyl((47.4, 0, 9.6), 1.6, 12.0, M.GMET, 'Y', seg=20); H.cyl((47.4, 0, 9.6), 1.7, 6.0, M.STEEL, 'Y', seg=20)   # the winch drum and its cable
for s in (1, -1): H.box((47.4, s * 6.6, 9.6), (3.6, 0.6, 4.0), M.DK)
strut(H, (21.0, -15.6, 14.0), (21.0, -15.6, 39.0), 0.9, M.GMET, seg=14); H.box((21.0, -15.6, 39.4), (2.4, 2.4, 0.4), M.DK, ry=0.4)   # exhaust stack
H.cyl((21.0, -14.6, 30.0), 1.3, 8.0, M.GREY, 'Z', seg=14); H.cyl((21.0, -15.6, 38.0), 1.0, 1.4, M.RUST, 'Z', seg=14)
H.cyl((20.8, 6.0, 27.0), 6.4, 4.4, M.RUB, 'X', seg=36); H.cyl((18.4, 6.0, 27.0), 4.0, 0.6, M.RIM, 'X', seg=28)   # spare wheel
H.cyl((18.0, 6.0, 27.0), 1.4, 0.8, M.DK, 'X', seg=16); H.box((20.8, 6.0, 20.0), (2.0, 2.0, 4.0), M.DK)
hull = H.finish(0.45)

R = Part('rocket')
RR = 6.2; ZC = RR + 1.2
secs = [(2.0, ZC, RR * 0.82, RR * 0.82, RR * 0.82), (5.0, ZC, RR, RR, RR), (42.0, ZC, RR, RR, RR)]
sloft(R, secs, M.ROCKET, n=36, sub=3, F=E)
sloft(R, [(42.0, ZC, RR + 0.05, RR + 0.05, RR + 0.05), (47.0, ZC, RR + 0.05, RR + 0.05, RR + 0.05)], M.IVORY, n=36, sub=1, F=E)    # the band
sloft(R, [(47.0, ZC, RR, RR, RR), (54.0, ZC, RR * 0.84, RR * 0.84, RR * 0.84), (60.0, ZC, RR * 0.52, RR * 0.52, RR * 0.52),
             (63.6, ZC, RR * 0.2, RR * 0.2, RR * 0.2), (64.6, ZC, 0.25, 0.25, 0.25)], M.WARRED, n=36, sub=4, F=E)                    # the warhead
for k in range(4):                                                                       # the fins and their rudder vanes
    a = math.pi / 4 + k * math.pi / 2
    F = E @ Matrix.Translation((0, 0, ZC)) @ Matrix.Rotation(a, 4, 'X')
    R.hull([tuple(F @ Vector((x, dy, z))) for dy in (-0.35, 0.35) for (x, z) in [(1.0, RR - 0.5), (12.0, RR - 0.5), (2.6, RR + 6.4), (-1.6, RR + 6.4)]], M.ROCKET)
    R.box((0.2, 0, RR + 6.0), (2.4, 1.2, 1.0), M.DK, F=F)
for sx in (14.0, 30.0):                                                                  # the clamps holding it to the rail
    R.box((sx, 0, ZC - RR - 0.4), (2.4, 9.0, 1.4), M.DK, F=E)
    for s in (1, -1): R.box((sx, s * (RR + 0.2), ZC - 2.0), (2.4, 0.6, 5.0), M.DK, F=E)
R.box((24.0, 0, ZC + RR - 0.3), (6.0, 0.6, 0.8), M.DK, F=E)                              # umbilical
for x in (12.0, 22.0, 32.0): band(R, secs, x, 0.35, M.DK, grow=0.04, n=36, F=E)                              # section joints
for sx in (14.0, 30.0):
    for sg in (1, -1): R.box((sx, sg * (RR * 0.72), ZC - RR * 0.72), (2.6, 1.6, 1.0), M.RUB, rx=sg * 0.78, F=E)   # saddle pads
for k in range(8): R.box((8.0 + k * 3.6, 0, ZC + RR - 0.05), (0.4, 0.8, 0.2), M.DK, F=E)                          # the umbilical's clips
R.box((3.0, 0, ZC + RR + 0.1), (1.0, 2.2, 0.6), M.HAZ, F=E)
rocket = R.finish(0.25)

RH.rig([hull, rocket], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('v2_star_%d' % s), 'v2_star', (29.0 * RH.DU, s * 30 * RH.DU, 20.0 * RH.DU), (0, -s, 0), 6.4, lift=0.15)
RH.run([], prod=None)
