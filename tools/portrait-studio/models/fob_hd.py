"""Mobile Outpost, HUD portrait model for all three factions (Phase 2.3). Offline only: the game's outpost stays models.js
fobModel, one design for every side.

The game's design, detailed: a six-wheeled truck carrying a command shelter, a mast and a folded radar dish. The cab up
front (the side's colour in the game: team-colour doors and roof here, on the faction's finish), lit headlights; the
shelter an olive box with ribs every few units and a darker roof edge, team-colour markings on its sides; a mast standing
at the shelter's rear corner; the dish folded flat on the roof (face up) on a low plinth. Portrait detail: the shelter's
door with steps, vents, a cable reel, the cab's windscreen and mirrors, mudguards and jerry cans. 88 x 56 design units
(data.js 22 x 14 px). The faction comes from the studio (RH_FACTION); the Rebels' finish is weathered and patched.
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit, ccar
from mathutils import Vector, Matrix
import bpy

FAC = os.environ.get('RH_FACTION', 'allies')
M = kit.setup(FAC)
REB = FAC == 'rebels'
H = Part('hull')
WR, WW, YW = 8.4, 6.6, 20.0
WZ = WR + 0.3
AX = (-32.0, -12.0, 24.0)                        # the game's wheels at x -8, -3, 6 px
YB = 25.0                                        # the body's half width
SHELL = M.DRAB if not REB else M.OLD             # the shelter: olive drab (the Rebels' a faded olive)
for s in (1, -1): H.box((-2.0, s * 9.0, 11.6), (86.0, 3.0, 3.6), M.DK)
H.box((-2.0, 0, 13.4), (84.0, 24.0, 2.0), M.PARK)
H.box((45.0, 0, 12.6), (3.0, 44.0, 4.0), M.DK)
for s in (1, -1): H.cyl((46.8, s * 15.0, 10.2), 1.0, 2.0, M.DK, 'Y', seg=10)
# the cab (x 20..44): a short nose, team-colour doors and a darker roof, the windscreen in two panes
CB0, CB1, ROOF, BELT = 20.0, 37.0, 38.0, 27.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB1 - 0.5, YB - 1.0, 15.0), (45.2, YB - 1.0, 15.0), (45.2, YB - 1.0 - 1.0, 24.0), (CB1 - 0.5, YB - 1.0, 24.0 + 0.6), (CB1 - 0.5, YB - 1.0 - 1.0, 24.0 + 0.9), (45.2 - 1.0, YB - 1.0 - 2.0, 24.0 + 0.4)]], M.ARM)   # the bonnet
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0, YB - 1.0, 15.0), (CB1, YB - 1.0, 15.0), (CB1, YB - 1.0, BELT), (CB1 - 2.5, YB - 1.0 - 0.4, ROOF), (CB0, YB - 1.0, ROOF - 0.4),
                                                       (CB0, YB - 1.0 - 1.0, ROOF + 0.4), (CB1 - 3.0, YB - 1.0 - 1.4, ROOF + 0.4)]], M.ARM)   # the cab, its front raked above the waist
H.box((CB0 + 7.6, 0, ROOF + 0.6), (15.0, 2 * YB - 4.0, 1.0), M.TEAMD)                    # the cab roof (the game's pal.dark)
kit.grille(H, M, (45.4, 0, 19.6), 7.0, 22.0, n=11, along='Y', F=Matrix.Translation((45.4, 0, 19.6)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-45.4, 0, -19.6)))
for s in (1, -1):
    kit.lamp(H, M, (45.6, s * (YB - 5.0), 21.4), 1, r=1.5)
    kit.lamp(H, M, (45.6, s * (YB - 2.0), 16.8), 1, r=0.7, amber=True)
    kit.pane(H, M, (CB1 + 0.25, BELT + 0.8), (CB1 - 2.2, ROOF - 1.0), s * 1.4, s * (YB - 3.0))
    H.box((28.4, s * (YB - 0.85), 21.0), (13.0, 0.3, 10.0), M.TEAM)                        # door
    H.box((28.4, s * (YB - 0.8), 32.4), (12.0, 0.3, 7.0), M.GLASS)
    for x in (21.6, 35.4): H.box((x, s * (YB - 0.75), 25.0), (0.3, 0.3, 21.0), M.BLK)
    H.box((32.6, s * (YB - 0.6), 26.6), (2.0, 0.4, 0.6), M.CHROME)
    H.box((38.6, s * (YB + 1.4), 31.0), (0.5, 4.4, 0.5), M.PARK); H.box((38.8, s * (YB + 3.4), 31.6), (0.8, 2.2, 3.6), M.PARK)
    H.hull([(x, s * y, z) for x in (AX[2] - WR - 1.6, AX[2] + WR + 1.6) for y in (12.0, YW + WW / 2 + 0.6) for z in (WZ + WR + 0.8, WZ + WR + 2.2)], M.ARM)
    H.hull([(x, s * y, z) for x in (AX[0] - WR - 1.4, AX[1] + WR + 1.4) for y in (12.0, YW + WW / 2 + 0.6) for z in (WZ + WR + 0.8, WZ + WR + 2.0)], M.ARM)
    H.box((CB0 + 2.0, s * (YB + 0.4), 15.2), (4.0, 2.4, 0.6), M.PARK)
H.box((CB1 + 0.3, 0, (BELT + ROOF) / 2), (0.5, 1.0, ROOF - BELT - 1.6), M.DK)
# the shelter (x -44..16): an olive box, ribs standing proud every few units, a dark band at its roof, team markings
SX0, SX1, SZ0, SZ1 = -44.0, 16.0, 15.0, 44.0
H.box(((SX0 + SX1) / 2, 0, (SZ0 + SZ1) / 2), (SX1 - SX0, 2 * YB, SZ1 - SZ0), SHELL)
H.box(((SX0 + SX1) / 2, 0, SZ1 + 0.4), (SX1 - SX0 + 0.6, 2 * YB + 0.6, 0.8), M.DK)
for x in range(-40, 16, 8):
    for s in (1, -1): H.box((x, s * (YB + 0.3), (SZ0 + SZ1) / 2), (1.0, 0.6, SZ1 - SZ0 - 1.0), SHELL)
    H.box((x, 0, SZ1 + 0.9), (1.0, 2 * YB, 0.4), SHELL)
for s in (1, -1):
    H.box((SX0 + 8.0 + 0.2, s * (YB + 0.25), 30.0), (14.0, 0.3, 10.0), M.TEAM)            # the side marking panel (team)
    H.box((SX0 + 8.0, s * (YB + 0.32), 30.0), (14.4, 0.2, 0.6), M.WHITE)
    H.box((2.0, s * (YB + 0.4), 38.0), (4.0, 0.6, 2.6), M.BLK)                             # vents
    for k in range(4): H.box((2.0, s * (YB + 0.7), 37.1 + k * 0.6), (3.6, 0.3, 0.25), M.DK)
    H.box((10.0, s * (YB + 0.5), 20.0), (3.0, 1.0, 3.0), M.DK)                             # power socket
H.box((SX0 - 0.3, 0, 29.0), (0.6, 14.0, 22.0), SHELL)                                     # the rear door
H.box((SX0 - 0.6, 0, 29.0), (0.4, 14.6, 0.6), M.DK); H.box((SX0 - 0.7, -5.0, 29.0), (0.6, 1.0, 3.0), M.CHROME)
for k in range(3): H.box((SX0 - 2.0 - k * 1.6, 0, 13.4 - k * 2.2), (1.8, 12.0, 0.5), M.PARK)   # the folding steps
for s in (1, -1): H.box((SX0 - 0.4, s * (YB - 2.0), 17.0), (0.6, 2.6, 1.6), M.REDL)
H.cyl((SX0 + 6.0, -(YB + 2.4), 22.0), 4.0, 2.6, M.DK, 'Y', seg=24); H.cyl((SX0 + 6.0, -(YB + 2.4), 22.0), 2.6, 2.8, M.RUB, 'Y', seg=20)   # the cable reel
for k, x in enumerate((-2.0, 2.4)): kit.jerry(H, M, (x, YB + 1.0, 19.0), mi=M.DRAB if not REB else M.RUST)
# the mast at the shelter's rear right corner, with its guys' brackets and a lamp; the dish folded flat on the roof
MX, MY = SX0 + 4.0, YB - 4.0
H.cyl((MX, MY, SZ1 + 12.0), 1.0, 24.0, M.STEEL, 'Z', seg=12); H.cyl((MX, MY, SZ1 + 2.0), 1.6, 4.0, M.PARK, 'Z', seg=14)
H.cyl((MX, MY, SZ1 + 18.0), 0.7, 14.0, M.STEEL, 'Z', seg=10)
H.cyl((MX, MY, SZ1 + 25.6), 1.0, 1.0, M.REDL, 'Z', seg=10)
for a in (0.4, 2.3, 4.2): H.box((MX + 1.6 * math.cos(a), MY + 1.6 * math.sin(a), SZ1 + 22.0), (1.2, 0.3, 0.3), M.DK, rz=a)
H.box((SX0 + 10.0, 0, SZ1 + 1.6), (12.0, 16.0, 2.4), M.GREY)                              # the dish's plinth
ccar.dish(H, (-14.0, 0, SZ1 + 3.6), 13.6, 3.2, (0, 0, 1), M.GREY)
H.box((-14.0, 0, SZ1 + 2.6), (4.0, 4.0, 2.0), M.DK); H.cyl((-14.0, 0, SZ1 + 7.4), 0.9, 3.0, M.PARK, 'Z', seg=10)
for a in (0.0, 2.1, 4.2): H.cyl((-14.0 + 4.5 * math.cos(a), 4.5 * math.sin(a), SZ1 + 6.0), 0.2, 4.0, M.PARK, 'Z', seg=6)
kit.aerial(H, M, (12.0, YB - 3.0, SZ1 + 0.8), 18.0)
if REB:   # the Rebels' outpost: patched plates, a rust streak, a tarp over the shelter's front corner
    for (x, z, w, h) in ((-30.0, 22.0, 6.0, 5.0), (6.0, 34.0, 5.0, 4.0)): H.box((x, -(YB + 0.4), z), (w, 0.4, h), M.RUST)
    H.box((10.0, 0, SZ1 + 1.6), (8.0, 2 * YB - 6.0, 2.6), M.CANV)
for s in (1, -1):
    for x in AX: kit.wheel(H, M, x, s * YW, s, WZ, WR, WW, tread=26, nuts=8)
for x in AX: H.cyl((x, 0, WZ), 1.4, 2 * YW - 4.0, M.DK, 'Y', seg=12)
hull = H.finish(0.45)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
if FAC == 'soviets':
    for s in (1, -1): kit.decal_on([hull], kit.star_image('fob_star_%d' % s), 'fob_star', (28.4 * RH.DU, s * 40 * RH.DU, 21.0 * RH.DU), (0, -s, 0), 6.4, lift=0.15)
elif FAC == 'allies':
    for s in (1, -1): kit.decal_on([hull], kit.star_image('fob_star_%d' % s, faction='allies', ring=True), 'fob_star', (28.4 * RH.DU, s * 40 * RH.DU, 21.0 * RH.DU), (0, -s, 0), 6.4, lift=0.15)
RH.run([], prod=None)
