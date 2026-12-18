"""Allied Mobile Outpost, HUD portrait model (Phase 2.4; one of three, fob_allies_hd / fob_soviets_hd / fob_rebels_hd, which
replace the shared fob_hd.py of Phase 2.3). Offline only: the game's outpost stays models.js fobModel.

The game's design: a six-wheeled truck carrying a command shelter, a mast at the shelter's rear corner and a radar dish folded
flat on its roof; the cab in the side's colour, lit headlights, team markings on the shelter's sides. It deploys into a
forward outpost.

Owner (Phase 2.4): the three outposts were too similar; the Allies' is an organised Western military field command vehicle.
So: a flat-fronted forward-control cab (squared, upright split windscreen, black-out lamps, a brush guard, big framed
mirrors), a clean boxy shelter with flush panels, rivet lines, corner castings and lifting eyes, a side door with a fold-down
step, a small window with its cover, a signal entry panel; on the roof a neat antenna set: the telescopic mast at the rear
corner (guy collars, a light), three whips on spring bases, a VHF dipole, the folded dish on its plinth, an air conditioner
and a generator in a louvred housing on a front platform, a walkway; orderly stowage: a locker, three jerry cans in holders,
a cable reel; tidy, little wear. Blue-grey Allied finish, cobalt panels, the white star on the doors.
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

M = kit.setup('allies')
def add(name, *a, **k):
    RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1
SHELL = add('shelter_fa', kit.lin('#56603e'), 0.15, 0.6, edge=ST['edge'] * 0.55, dark=ST['dark'], mottle=ST['mottle'] * 0.9, grain=ST['grain'], ao=ST['ao'], panel=0.07, wear=ST['wear'] * 0.35)   # clean olive drab
SHELLD = add('shelterd_fa', kit.lin('#3d4530'), 0.15, 0.6, edge=ST['edge'] * 0.4, mottle=ST['mottle'], ao=ST['ao'], panel=0.06, wear=ST['wear'] * 0.3)
H = Part('hull')
WR, WW, YW = 8.4, 6.6, 20.0
WZ = WR + 0.3
AX = (-32.0, -14.0, 30.0)
YB = 25.0
# ---- chassis -----------------------------------------------------------------------------------------------------------
for s in (1, -1): H.box((-2.0, s * 9.0, 11.6), (88.0, 3.0, 3.6), M.DK)
H.box((-2.0, 0, 13.4), (84.0, 24.0, 2.0), M.PARK)
for x in AX:
    H.cyl((x, 0, WZ), 1.2, 2 * YW - 4.0, M.DK, 'Y', seg=12); H.cyl((x - 1.4, 0, WZ), 2.4, 3.4, M.PARK, 'X', seg=14)
    for s in (1, -1): kit.leaf_spring(H, M, x, s * 9.0, WZ + 1.6, 15.0, leaves=4, t=0.5, w=2.4, arch=0.7)
# ---- the forward-control cab (x 26..47): squared, upright, the floor over the front wheels ---------------------------------
CB0, CB1, CZ0, ROOF, BELT = 25.0, 46.0, 17.0, 41.0, 29.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0, YB - 1.0, CZ0), (CB1, YB - 1.0, CZ0), (CB1, YB - 1.0, BELT), (CB1 - 1.6, YB - 1.4, ROOF),
                                                       (CB0, YB - 1.4, ROOF), (CB0, YB - 1.0, BELT)]], M.ARM)
H.box(((CB0 + CB1) / 2 - 0.6, 0, ROOF + 0.45), (CB1 - CB0 - 2.4, 2 * YB - 4.0, 0.9), M.TEAMD)                        # the roof (pal.dark)
for s in (1, -1): kit.rod(H, (CB1 - 1.4, s * (YB - 1.2), ROOF + 0.2), (CB0 + 0.4, s * (YB - 1.2), ROOF + 0.2), 0.25, M.DK, seg=6)
# the front: upright split windscreen in a frame, a flush grille panel, lamps in the corners, the bumper and a brush guard
for s in (1, -1):
    H.box((CB1 + 0.15, s * 10.6, (BELT + ROOF) / 2), (0.3, 17.0, ROOF - BELT - 2.6), M.GLASS, ry=-0.06)
    for y in (2.0, YB - 2.6): H.box((CB1 + 0.3, s * y, (BELT + ROOF) / 2), (0.6, 1.0, ROOF - BELT - 1.2), M.DK)
    kit.rod(H, (CB1 + 0.6, s * 4.0, BELT + 1.2), (CB1 + 0.6, s * 9.0, BELT + 5.4), 0.16, M.BLK, seg=5)
for z in (BELT + 0.4, ROOF - 0.7): H.box((CB1 + 0.3, 0, z), (0.6, 2 * YB - 4.0, 0.8), M.DK)
H.box((CB1 + 0.25, 0, 23.0), (0.5, 18.0, 7.0), M.GMET)
for k in range(12): H.box((CB1 + 0.5, -8.25 + k * 1.5, 23.0), (0.3, 0.7, 6.0), M.BLK)
for s in (1, -1):
    kit.lamp(H, M, (CB1 + 0.4, s * (YB - 4.2), 22.0), 1, r=1.5)
    H.box((CB1 + 0.3, s * (YB - 4.2), 22.0), (0.6, 4.4, 4.4), M.GMET)
    H.box((CB1 + 0.6, s * (YB - 4.2), 25.4), (0.4, 2.0, 0.8), M.AMBER)                                             # black-out marker lamp
H.box((CB1 + 1.6, 0, 15.4), (3.0, 2 * YB, 3.6), M.GMET)                                                           # the bumper
for s in (1, -1):
    H.box((CB1 + 3.3, s * 14.0, 15.4), (1.0, 2.4, 2.8), M.DK); H.cyl((CB1 + 4.0, s * 14.0, 15.4), 0.9, 2.4, M.DK, 'Y', seg=10)   # shackles
    kit.rod(H, (CB1 + 3.4, s * 8.0, 16.8), (CB1 + 3.4, s * 8.0, 26.0), 0.5, M.PARK, seg=8)                         # the brush guard
kit.rod(H, (CB1 + 3.4, -8.0, 26.0), (CB1 + 3.4, 8.0, 26.0), 0.5, M.PARK, seg=8)
for s in (1, -1):
    # doors: team panel, shut lines, framed window, handle, hinges; the step; the mirror on a frame
    H.box((35.6, s * (YB - 0.85), 27.6), (14.0, 0.3, 19.0), M.TEAM)
    for x in (28.4, 42.8): H.box((x, s * (YB - 0.75), 28.0), (0.3, 0.3, 21.0), M.BLK)
    H.box((35.6, s * (YB - 0.7), 36.0), (12.0, 0.3, 6.6), M.GLASS)
    for (a, b) in (((29.6, 32.7), (41.6, 32.7)), ((29.6, 39.3), (41.6, 39.3)), ((29.6, 32.7), (29.6, 39.3)), ((41.6, 32.7), (41.6, 39.3))):
        kit.bar(H, (a[0], s * (YB - 0.4), a[1]), (b[0], s * (YB - 0.4), b[1]), 0.5, 0.5, M.DK, up=(0, s, 0))
    H.box((30.6, s * (YB - 0.4), BELT + 1.4), (2.0, 0.5, 0.6), M.CHROME)
    for z in (22.0, 30.0): H.box((43.2, s * (YB - 0.4), z), (1.0, 0.6, 1.4), M.PARK)
    for k in range(2): H.box((33.0, s * (YB - 0.6 + k * 0.4), 15.6 - k * 2.6), (6.0, 2.2, 0.5), M.PARK)
    kit.rod(H, (CB1 - 0.4, s * (YB - 0.6), BELT + 1.0), (CB1 + 0.6, s * (YB + 4.0), BELT + 1.6), 0.25, M.PARK, seg=6)
    kit.rod(H, (CB1 - 0.4, s * (YB - 0.6), ROOF - 2.0), (CB1 + 0.6, s * (YB + 4.0), ROOF - 3.0), 0.25, M.PARK, seg=6)
    H.box((CB1 + 0.6, s * (YB + 4.2), BELT + 4.4), (0.6, 3.0, 6.0), M.PARK); H.box((CB1 + 0.25, s * (YB + 4.2), BELT + 4.4), (0.15, 2.6, 5.4), M.GLASS)
    # the front wheels' mudguard (square, military) and the rear ones
    H.hull([(x, s * y, z) for x in (AX[2] - WR - 1.6, AX[2] + WR + 1.6) for y in (12.0, YW + WW / 2 + 0.6) for z in (WZ + WR + 0.6, WZ + WR + 1.6)], M.ARM)
    H.hull([(x, s * y, z) for x in (AX[0] - WR - 1.4, AX[1] + WR + 1.4) for y in (12.0, YW + WW / 2 + 0.6) for z in (WZ + WR + 0.6, WZ + WR + 1.6)], M.PARK)
H.box((CB0 - 0.2, 0, (BELT + ROOF) / 2), (0.3, 20.0, 6.0), M.GLASS)
# ---- the shelter (x -44..21): a clean box, flush panels, rivet lines, corner castings -------------------------------------
SX0, SX1, SZ0, SZ1 = -44.0, 21.0, 15.0, 45.0
H.box(((SX0 + SX1) / 2, 0, (SZ0 + SZ1) / 2), (SX1 - SX0, 2 * YB, SZ1 - SZ0), SHELL)
for x in (SX0, SX1):
    for y in (-YB, YB):
        for z in (SZ0 + 1.0, SZ1 - 1.0): H.box((x, y, z), (2.4, 2.4, 2.4), SHELLD)                                  # corner castings
for s in (1, -1):
    for x in (-28.0, -12.0, 4.0): H.box((x, s * (YB + 0.05), (SZ0 + SZ1) / 2), (0.25, 0.25, SZ1 - SZ0 - 2.4), M.BLK)   # panel seams
    H.box(((SX0 + SX1) / 2, s * (YB + 0.05), SZ1 - 3.0), (SX1 - SX0 - 2.4, 0.25, 0.25), M.BLK)
    for x in (-28.0, -12.0, 4.0):
        for z in range(int(SZ0) + 3, int(SZ1) - 2, 3):
            for dx in (-0.8, 0.8): H.cyl((x + dx, s * (YB + 0.12), z), 0.2, 0.25, SHELLD, 'Y', seg=6)               # rivet lines
    H.box(((SX0 + SX1) / 2, s * (YB + 0.15), SZ0 + 0.6), (SX1 - SX0, 0.3, 1.2), SHELLD)                             # the skirt rail
    H.box((SX0 + 9.0, s * (YB + 0.25), 32.0), (12.0, 0.3, 8.0), M.TEAM)                                            # the side marking panel (team)
    for z in (27.8, 36.2): H.box((SX0 + 9.0, s * (YB + 0.32), z), (12.4, 0.2, 0.5), M.WHITE)
    H.box((12.0, s * (YB + 0.3), 37.0), (5.0, 0.6, 3.0), M.BLK)                                                     # vents
    for k in range(4): H.box((12.0, s * (YB + 0.6), 35.9 + k * 0.75), (4.6, 0.3, 0.3), SHELLD)
H.box((-20.0, YB + 0.2, 27.0), (9.0, 0.4, 19.0), SHELLD)                                                          # the side door
H.box((-20.0, YB + 0.35, 27.0), (8.2, 0.3, 18.2), SHELL)
for z in (20.0, 34.0): H.box((-24.6, YB + 0.5, z), (0.8, 0.6, 2.0), M.PARK)
H.box((-16.6, YB + 0.6, 27.0), (0.6, 0.6, 2.6), M.CHROME)
H.box((-20.0, YB + 0.5, 32.4), (4.0, 0.3, 2.6), M.GLASS); H.box((-20.0, YB + 0.7, 34.0), (4.6, 0.6, 0.6), SHELLD)   # its small window, a cover hinged above
H.box((-20.0, YB + 2.0, 15.0), (8.0, 3.6, 0.5), M.PARK)
for y in (YB + 0.4, YB + 3.6): kit.rod(H, (-23.6, y, 15.0), (-23.6, YB + 0.2, 17.2), 0.2, M.STEEL, seg=5)
H.box((2.0, YB + 0.3, 22.0), (6.0, 0.6, 5.0), SHELLD)                                                             # the signal entry panel
for (dx, dz) in ((-1.6, -1.0), (0.0, -1.0), (1.6, -1.0), (-0.8, 1.0), (0.8, 1.0)): H.cyl((2.0 + dx, YB + 0.9, 22.0 + dz), 0.55, 0.7, M.PARK, 'Y', seg=10)
H.box((SX0 - 0.3, 0, 29.0), (0.6, 14.0, 22.0), SHELL)                                                              # the rear door, steps, ladder
H.box((SX0 - 0.6, -5.0, 29.0), (0.6, 1.0, 3.0), M.CHROME)
for k in range(3): H.box((SX0 - 2.0 - k * 1.6, 0, 13.6 - k * 2.2), (1.8, 12.0, 0.5), M.PARK)
for y in (-(YB - 2.0), -(YB - 7.0)): H.box((SX0 - 1.2, y, 30.0), (0.6, 0.6, 30.0), M.STEEL)
for z in range(18, 46, 4): H.box((SX0 - 1.2, -(YB - 4.5), z), (0.6, 5.0, 0.6), M.STEEL)
for s in (1, -1): H.box((SX0 - 0.4, s * (YB - 2.0), 17.0), (0.6, 2.6, 1.6), M.REDL)
# ---- orderly stowage between the axles: a locker, three jerry cans in holders, the cable reel ------------------------------
H.box((10.0, YB - 2.0, 15.0), (14.0, 5.0, 6.0), SHELLD); H.box((10.0, YB + 0.55, 15.0), (13.0, 0.2, 5.0), SHELL)
for x in (5.0, 15.0): H.box((x, YB + 0.7, 15.6), (1.4, 0.3, 0.6), M.CHROME)
H.cyl((SX0 + 8.0, -(YB + 2.4), 22.0), 4.0, 2.6, M.DK, 'Y', seg=24); H.cyl((SX0 + 8.0, -(YB + 2.4), 22.0), 2.6, 2.8, M.RUB, 'Y', seg=20)
for k, x in enumerate((-4.0, 0.2, 4.4)):
    kit.jerry(H, M, (x + 10.0, -(YB + 1.0), 20.6), mi=M.DRAB)
    H.box((x + 10.0, -(YB + 1.0), 17.6), (4.2, 2.0, 0.5), M.PARK); H.box((x + 10.0, -(YB + 1.85), 21.4), (4.0, 0.3, 0.6), M.STRAP)
# ---- the roof: a walkway, the AC unit and generator on the front platform, the folded dish, the mast and antennas ---------
RZ = SZ1
H.box(((SX0 + SX1) / 2, 0, RZ + 0.3), (SX1 - SX0 + 0.4, 2 * YB + 0.4, 0.6), SHELLD)
H.box((-14.0, -14.0, RZ + 0.75), (40.0, 6.0, 0.3), M.PARK)                                                           # the walkway
for x in range(-32, 6, 3): H.box((x, -14.0, RZ + 0.95), (0.4, 6.0, 0.2), M.DK)
H.box((14.0, 0, RZ + 1.0), (11.0, 2 * YB - 4.0, 1.4), M.PARK)                                                       # the front platform
H.box((14.0, 10.0, RZ + 4.4), (8.0, 12.0, 5.6), SHELL); H.box((14.0, 10.0, RZ + 7.35), (8.4, 12.4, 0.3), SHELLD)    # the generator housing
for k in range(7): H.box((14.0 - 3.0 + k * 1.0, 16.05, RZ + 4.6), (0.45, 0.2, 3.6), M.BLK)
H.cyl((17.0, 6.0, RZ + 9.0), 0.6, 3.8, M.PARK, 'Z', seg=10)
H.box((14.0, -10.0, RZ + 3.6), (8.0, 10.0, 4.4), SHELL)                                                              # the air conditioner
H.cyl((14.0, -10.0, RZ + 5.9), 3.2, 0.3, M.BLK, 'Z', seg=24)
for k in range(4): H.box((14.0, -10.0, RZ + 6.1), (6.0, 0.4, 0.2), M.DK, rz=k * math.pi / 4)
for k in range(5): H.box((18.05, -10.0, RZ + 2.2 + k * 0.7), (0.2, 8.6, 0.35), M.DK)
H.box((SX0 + 10.0, 0, RZ + 1.6), (12.0, 16.0, 2.4), M.GREY)                                                          # the dish's plinth
ccar.dish(H, (-14.0, 4.0, RZ + 3.6), 13.0, 3.0, (0, 0, 1), M.GREY)
H.box((-14.0, 4.0, RZ + 2.6), (4.0, 4.0, 2.0), M.DK); H.cyl((-14.0, 4.0, RZ + 7.2), 0.9, 3.0, M.PARK, 'Z', seg=10)
for a in (0.0, 2.1, 4.2): H.cyl((-14.0 + 4.5 * math.cos(a), 4.0 + 4.5 * math.sin(a), RZ + 5.8), 0.2, 4.0, M.PARK, 'Z', seg=6)
for (x, y) in ((-26.0, 4.0), (-2.0, 4.0)): H.box((x, y, RZ + 1.4), (3.0, 6.0, 1.6), M.DK)                              # the dish's travel locks
# the telescopic mast at the rear corner: sections, guy collars, a light; whips on spring bases; a VHF dipole
MX, MY = SX0 + 4.0, YB - 4.0
H.cyl((MX, MY, RZ + 2.0), 1.8, 4.0, M.PARK, 'Z', seg=16)
for k, (r, h) in enumerate(((1.2, 9.0), (0.9, 8.0), (0.65, 8.0))):
    z0 = RZ + 4.0 + sum((9.0, 8.0, 8.0)[:k]); H.cyl((MX, MY, z0 + h / 2), r, h, M.STEEL, 'Z', seg=12)
    H.cyl((MX, MY, z0 + 0.3), r + 0.4, 0.6, M.DK, 'Z', seg=12)
    for a in (0.4, 2.5, 4.6): H.box((MX + (r + 0.6) * math.cos(a), MY + (r + 0.6) * math.sin(a), z0 + 0.3), (1.0, 0.3, 0.3), M.DK, rz=a)
H.cyl((MX, MY, RZ + 29.6), 1.0, 1.0, M.REDL, 'Z', seg=10)
for (x, y, h) in ((SX1 - 3.0, YB - 3.0, 22.0), (SX1 - 3.0, -(YB - 3.0), 18.0), (-30.0, -(YB - 3.0), 20.0)):
    H.cyl((x, y, RZ + 0.9), 1.2, 1.2, M.DK, 'Z', seg=12); H.cyl((x, y, RZ + 2.2), 0.55, 1.4, M.STEEL, 'Z', seg=8)   # spring base
    kit.aerial(H, M, (x, y, RZ + 2.4), h, r=0.18)
H.cyl((-38.0, -14.0, RZ + 5.0), 0.4, 8.0, M.PARK, 'Z', seg=8); H.cyl((-38.0, -14.0, RZ + 9.2), 0.3, 12.0, M.STEEL, 'Y', seg=6)   # the VHF dipole
for y in (-20.0, -8.0): H.cyl((-38.0, y, RZ + 9.2), 0.5, 0.8, M.DK, 'Y', seg=8)
for s in (1, -1):
    for x in AX: kit.wheel(H, M, x, s * YW, s, WZ, WR, WW, tread=26, nuts=8)
hull = H.finish(0.45)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('fob_star_%d' % s, faction='allies', ring=True), 'fob_star', (35.6 * RH.DU, s * 40 * RH.DU, 24.0 * RH.DU), (0, -s, 0), 6.0, lift=0.15)
RH.run([], prod=None)
