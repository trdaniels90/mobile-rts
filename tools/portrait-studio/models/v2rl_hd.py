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
import kit
from mathutils import Vector, Matrix
import bpy

M = kit.setup('soviets')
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
    kit.toolbox(H, M, (4.0, s * 18.6, 12.4), (12.0, 2.4, 4.0), M.ARM)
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
# the hydraulic ram: from the bed to the rail's middle
p0 = Vector((-6.0, 0, BZ + 1.0)); p1 = at(L * 0.5, -1.6)
for s in (1, -1):
    d = p1 - p0; mid = (p0 + p1) / 2; F = Matrix.Translation(mid + Vector((0, s * 2.6, 0))) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    H.cyl((0, 0, -d.length * 0.22), 1.3, d.length * 0.56, M.PARK, 'Z', F=F, seg=14)
    H.cyl((0, 0, d.length * 0.25), 0.8, d.length * 0.5, M.CHROME, 'Z', F=F, seg=12)
hull = H.finish(0.45)

R = Part('rocket')
RR = 6.2; ZC = RR + 1.2
secs = [(2.0, ZC, RR * 0.82, RR * 0.82, RR * 0.82), (5.0, ZC, RR, RR, RR), (42.0, ZC, RR, RR, RR)]
kit.loft(R, secs, M.ROCKET, n=24, F=E)
kit.loft(R, [(42.0, ZC, RR + 0.05, RR + 0.05, RR + 0.05), (47.0, ZC, RR + 0.05, RR + 0.05, RR + 0.05)], M.IVORY, n=24, F=E)    # the band
kit.loft(R, [(47.0, ZC, RR, RR, RR), (54.0, ZC, RR * 0.84, RR * 0.84, RR * 0.84), (60.0, ZC, RR * 0.52, RR * 0.52, RR * 0.52),
             (63.6, ZC, RR * 0.2, RR * 0.2, RR * 0.2), (64.6, ZC, 0.25, 0.25, 0.25)], M.WARRED, n=24, F=E)                    # the warhead
for k in range(4):                                                                       # the fins and their rudder vanes
    a = math.pi / 4 + k * math.pi / 2
    F = E @ Matrix.Translation((0, 0, ZC)) @ Matrix.Rotation(a, 4, 'X')
    R.hull([tuple(F @ Vector((x, dy, z))) for dy in (-0.35, 0.35) for (x, z) in [(1.0, RR - 0.5), (12.0, RR - 0.5), (2.6, RR + 6.4), (-1.6, RR + 6.4)]], M.ROCKET)
    R.box((0.2, 0, RR + 6.0), (2.4, 1.2, 1.0), M.DK, F=F)
for sx in (14.0, 30.0):                                                                  # the clamps holding it to the rail
    R.box((sx, 0, ZC - RR - 0.4), (2.4, 9.0, 1.4), M.DK, F=E)
    for s in (1, -1): R.box((sx, s * (RR + 0.2), ZC - 2.0), (2.4, 0.6, 5.0), M.DK, F=E)
R.box((24.0, 0, ZC + RR - 0.3), (6.0, 0.6, 0.8), M.DK, F=E)                              # umbilical
rocket = R.finish(0.25)

RH.rig([hull, rocket], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('v2_star_%d' % s), 'v2_star', (29.0 * RH.DU, s * 30 * RH.DU, 20.0 * RH.DU), (0, -s, 0), 6.4, lift=0.15)
RH.run([], prod=None)
