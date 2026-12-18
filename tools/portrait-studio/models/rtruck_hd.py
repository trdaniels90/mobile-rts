"""Rebel Radar Truck, HUD portrait model (Phase 2.3). Offline only: the game's Radar Truck stays the voxel model built by
tools/blender/radartruck.py (models.js rtruckModel and rtruckAntennaModel).

The game's design, detailed (radartruck.py's notes): a box-bodied utility truck. A short squared nose with a charcoal grille
and bumper, an upright cab with a khaki canvas sun cover on its roof; behind it a tall closed shelter box, faded olive, the
team colour across its roof, welded ribs standing proud on both sides, a door and vents on each side, a ladder at the
back; on the shelter roof a mast carrying the antenna: a long team-colour bar with four elements on it (it turns in the
game). Twin rear wheels. Portrait detail: tyres and wheels, the windscreen and mirrors, a cable reel, jerry cans, cables
up the mast, worn paint. 68 x 44 design units (data.js 17 x 11 px).
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit
from mathutils import Vector, Matrix
import bpy

M = kit.setup('rebels')
H = Part('hull')
V = 4.0                                            # radartruck.py's voxel = 4 design units
WR, WW = 8.2, 6.4
WZ = WR + 0.2
YB = 20.0
for s in (1, -1): H.box((0, s * 8.0, 10.0), (72.0, 3.0, 3.0), M.DK)
H.box((0, 0, 11.4), (72.0, 22.0, 2.0), M.PARK)
H.box((35.0, 0, 10.0), (3.0, 40.0, 3.6), M.GMET)                                                             # the bumper
# the nose (x 24..36) and the cab (x 8..24)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(23.0, 16.0, 12.0), (36.0, 16.0, 12.0), (36.0, 15.4, 20.0), (23.0, 15.4, 20.6)]], M.ARM)
H.box((36.2, 0, 16.0), (0.8, 24.0, 7.0), M.GMET)
for k in range(9): H.box((36.7, -9.6 + k * 2.4, 16.0), (0.4, 0.8, 6.0), M.BLK)
for s in (1, -1):
    kit.lamp(H, M, (36.4, s * 13.4, 17.6), 1, r=1.4)
    H.hull([(x, s * y, z) for x in (22.0 - WR - 1.0, 22.0 + WR + 1.0) for y in (12.0, YB + 0.4) for z in (WZ + WR + 0.6, WZ + WR + 2.0)], M.ARM)
CB0, CB1, ROOF, BELT = 8.0, 24.0, 32.0, 21.6
H.box(((CB0 + CB1) / 2, 0, (12.0 + ROOF) / 2), (CB1 - CB0, 2 * YB, ROOF - 12.0), M.ARM)
for s in (1, -1):
    kit.pane(H, M, (CB1 + 0.4, BELT + 0.6), (CB1 + 0.4, ROOF - 1.2), s * 1.0, s * (YB - 2.0))
    H.box((15.6, s * (YB + 0.05), (BELT + ROOF) / 2), (10.0, 0.4, ROOF - BELT - 2.4), M.GLASS)
    for x in (CB0 + 0.6, CB1 - 0.6): H.box((x, s * (YB + 0.1), 21.0), (0.3, 0.3, 18.0), M.BLK)
    H.box((19.6, s * (YB + 0.25), BELT - 1.2), (2.0, 0.4, 0.6), M.CHROME)
    H.box((CB1 + 0.6, s * (YB + 2.0), BELT + 3.0), (0.4, 4.0, 0.4), M.PARK); H.box((CB1 + 0.8, s * (YB + 3.8), BELT + 3.8), (0.6, 2.0, 3.4), M.PARK)
H.box((CB1 + 0.5, 0, (BELT + ROOF) / 2), (0.5, 1.0, ROOF - BELT - 1.0), M.DK)
# the canvas sun cover on the cab roof, on hoops
H.box(((CB0 + CB1) / 2, 0, ROOF + 1.6), (CB1 - CB0 + 1.0, 2 * YB + 1.0, 2.4), M.CANV)
for x in (CB0 + 1.0, (CB0 + CB1) / 2, CB1 - 0.4): H.box((x, 0, ROOF + 2.9), (0.6, 2 * YB + 1.2, 0.4), M.STRAP)
# the shelter (x -36..8, 32 high): a tall closed box, ribs proud on both sides, the team colour across its roof
SX0, SX1, SZ0, SZ1 = -36.0, 8.0, 12.0, 44.0
H.box(((SX0 + SX1) / 2, 0, (SZ0 + SZ1) / 2), (SX1 - SX0, 2 * YB, SZ1 - SZ0), M.ARM)
H.box(((SX0 + SX1) / 2, 0, SZ1 + 2.0), (SX1 - SX0, 2 * YB, 4.0), M.TEAM)                                        # the team-colour roof
H.box(((SX0 + SX1) / 2, 0, SZ1 + 0.2), (SX1 - SX0 + 0.4, 2 * YB + 0.4, 0.5), M.DK)
for x in (-30.0, -10.0):
    H.box((x, 0, (SZ0 + SZ1) / 2 + 2.0), (4.0, 2 * YB + 4.0, SZ1 - SZ0 - 4.0), M.OLD)                          # welded ribs
for s in (1, -1):
    H.box((-20.0, s * (YB + 0.25), 25.0), (8.0, 0.5, 20.0), M.DK)                                                # the door
    H.box((-17.0, s * (YB + 0.6), 25.0), (0.8, 0.6, 2.4), M.CHROME)
    H.box((2.0, s * (YB + 0.4), 38.0), (4.0, 0.8, 6.0), M.BLK)                                                   # vents
    for k in range(5): H.box((2.0, s * (YB + 0.8), 35.6 + k * 1.2), (3.6, 0.3, 0.4), M.DK)
    H.box((-26.0, s * (YB + 0.3), 16.0), (6.0, 0.4, 4.0), M.RUST)                                                # a patch
H.box((SX0 - 0.6, 0, 26.0), (1.2, 8.0, 0.6), M.STEEL)
for z in range(14, 44, 4): H.box((SX0 - 1.4, 0, z), (0.6, 7.0, 0.6), M.STEEL)                                    # the ladder at the back
for y in (-3.6, 3.6): H.box((SX0 - 1.4, y, 28.0), (0.6, 0.6, 32.0), M.STEEL)
H.cyl((SX0 + 4.0, -(YB + 2.0), 20.0), 3.6, 2.4, M.DK, 'Y', seg=24); H.cyl((SX0 + 4.0, -(YB + 2.0), 20.0), 2.4, 2.6, M.RUB, 'Y', seg=20)
for x in (-2.0, 2.0): kit.jerry(H, M, (x, -(YB + 1.0), 16.0), mi=M.OLD)
for s in (1, -1): H.box((SX0 - 0.3, s * (YB - 2.0), 14.0), (0.6, 2.0, 1.4), M.REDL)
# wheels: the front pair, twin rear tyres (the voxel model's wider rear tyre)
for s in (1, -1):
    kit.wheel(H, M, 22.0, s * 16.6, s, WZ, WR, WW, tread=24, nuts=6)
    kit.wheel(H, M, -22.0, s * 17.2, s, WZ, WR, WW, tread=24, nuts=6); H.cyl((-22.0, s * 11.4, WZ), WR, 5.0, M.RUB, 'Y', seg=36)
    H.hull([(x, s * y, z) for x in (-22.0 - WR - 1.4, -22.0 + WR + 1.4) for y in (9.0, YB + 0.6) for z in (WZ + WR + 0.6, WZ + WR + 1.8)], M.ARM)
hull = H.finish(0.45)

# ---- the antenna: a mast on the shelter roof, the long team-colour bar with its elements (turned across the view) --------
T = Part('turret')
T.box((0, 0, 1.0), (6.0, 6.0, 2.0), M.DK)
T.cyl((0, 0, 9.0), 1.6, 16.0, M.PARK, 'Z', seg=14)
T.cyl((0, 0, 16.4), 3.2, 2.0, M.STEEL, 'Z', seg=18)                                                            # the hub
T.box((0, 0, 18.8), (56.0, 6.0, 3.4), M.TEAM)                                                                  # the bar
T.box((0, 0, 20.6), (56.6, 6.4, 0.4), M.DK)
for x in (-22.0, -10.0, 10.0, 22.0):
    T.box((x, 0, 22.6), (3.0, 14.0, 3.6), M.GREY)                                                              # the elements
    for y in (-5.6, -2.0, 2.0, 5.6): T.cyl((x, y, 25.2), 0.4, 1.8, M.STEEL, 'Z', seg=6)
for k in range(6): T.box((0.6, 1.8, 3.0 + k * 2.4), (0.4, 0.6, 1.8), M.RUB)                                     # cable clips up the mast
turret = T.finish(0.3)
RH.rig([hull], [turret], [], turret_at=(-12.0, 0.0, SZ1 + 4.0), gun_at=(0, 0, 0))
RH.run([], prod=None)
