"""Rebel Ore Truck, HUD portrait model (Phase 2.3). Offline only: the game's Rebel Ore Truck stays models.js rbHarvModel.

The game's design, detailed: a worn tipper rebuilt for ore. A cab-over in the side's colour (teal) behind a welded mesh
guard, a rust dump body patched with odd plates, and a loader scoop on arms out in front, carrying a heap of ore (the game's
cameo shows it loaded). Portrait detail: three axles of tyres, the arms' hydraulic rams, the dump body's ribs and tailgate,
the tipping ram under it, the exhaust stack, ladders and lamps, the ore in the bed. 96 x 60 design units (data.js 24 x 15 px).
"""
import math, os, sys, random
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit
from mathutils import Vector, Matrix
import bpy

M = kit.setup('rebels')
ORE = len(RH.MATS); RH.MATS.append(pbr('ore_k', (0.36, 0.25, 0.06), 0.55, 0.45, mottle=ST['mottle'] * 2.0, grain=ST['grain'] * 2.0, ao=ST['ao'], edge=ST['edge'] * 0.6))
H = Part('hull')
WR, WW, YW = 8.6, 7.0, 21.0
WZ = WR + 0.3
AX = (-34.0, -18.0, 22.0)
YB = 24.0
for s in (1, -1): H.box((-4.0, s * 9.0, 12.0), (84.0, 3.4, 4.0), M.DK)
H.box((-4.0, 0, 14.0), (80.0, 24.0, 2.0), M.PARK)
# the cab-over (x 16..36): teal, flat-fronted, a windscreen in two panes, behind a welded mesh guard
CB0, CB1, ROOF = 16.0, 36.0, 44.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0, YB - 2.0, 15.0), (CB1, YB - 2.0, 15.0), (CB1 + 0.6, YB - 2.4, 30.0), (CB1 - 1.0, YB - 3.0, ROOF), (CB0, YB - 3.0, ROOF)]], M.TEAM)
H.box(((CB0 + CB1) / 2 - 0.4, 0, ROOF + 0.4), (CB1 - CB0, 2 * YB - 7.0, 0.8), M.TEAMD)
for s in (1, -1):
    kit.pane(H, M, (CB1 + 0.65, 31.0), (CB1 - 0.6, ROOF - 1.6), s * 1.0, s * (YB - 4.4))
    H.box((26.0, s * (YB - 1.8), 34.6), (10.0, 0.4, 7.0), M.GLASS)
    H.box((26.0, s * (YB - 1.8), 23.0), (12.0, 0.4, 12.0), M.TEAMD if s > 0 else M.RUST)                         # door (one replaced)
    H.box((CB0 + 0.6, s * (YB - 1.0), 22.0), (2.0, 2.0, 14.0), M.STEEL)                                         # the grab ladder
    for z in range(16, 30, 3): H.box((CB0 + 0.6, s * (YB - 0.2), z), (2.2, 0.4, 0.4), M.DK)
    kit.lamp(H, M, (CB1 + 1.0, s * (YB - 5.0), 20.0), 1, r=1.6)
    H.box((CB1 + 1.0, s * (YB - 2.0), ROOF + 1.6), (1.0, 1.8, 1.6), M.AMBER)
    H.box((CB1 + 2.4, s * (YB + 1.6), 34.0), (0.4, 4.0, 0.4), M.PARK); H.box((CB1 + 2.6, s * (YB + 3.4), 34.6), (0.6, 2.0, 3.6), M.PARK)
# the mesh guard: a frame of bars over the windscreen and grille, welded to the cab's front
GX = CB1 + 2.6
for y in range(-18, 20, 3): H.box((GX, y, 30.0), (0.5, 0.5, 28.0), M.GMET)
for z in range(17, 45, 3): H.box((GX, 0, z), (0.5, 40.0, 0.5), M.GMET)
for s in (1, -1): H.box((GX - 1.0, s * 20.0, 30.0), (2.4, 1.2, 30.0), M.GMET)
H.box((GX - 1.0, 0, 44.4), (2.4, 41.2, 1.2), M.GMET)
# the exhaust stack behind the cab
H.cyl((CB0 - 2.0, -(YB - 4.0), 38.0), 1.4, 26.0, M.RUST, 'Z', seg=14); H.cyl((CB0 - 2.0, -(YB - 4.0), 51.4), 1.7, 1.0, M.BLK, 'Z', seg=14)
# the dump body (x -46..14): rust, ribbed, patched with odd plates, its tailgate, the tipping ram underneath; ore heaped in it
DX0, DX1, DZ0, DZ1 = -46.0, 13.0, 17.0, 36.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(DX0, YB - 1.0, DZ0 + 4.0), (DX1, YB - 1.0, DZ0), (DX1, YB, DZ1), (DX0 - 2.0, YB, DZ1)]], M.RUST)
for x in range(-40, 14, 9):
    for s in (1, -1): H.box((x, s * (YB + 0.5), (DZ0 + DZ1) / 2 + 1.0), (1.2, 1.0, DZ1 - DZ0 - 2.0), M.RUST)
for s in (1, -1):
    H.box(((DX0 + DX1) / 2, s * (YB + 0.4), DZ1 - 0.6), (DX1 - DX0 + 2.0, 1.8, 1.4), M.GMET)                     # top rail
    for (x, z, w, h, m) in ((-30.0, 26.0, 9.0, 7.0, M.GREY), (2.0, 30.0, 6.0, 5.0, M.OLD), (-12.0, 21.0, 7.0, 4.0, M.TEAM)):
        H.box((x, s * (YB + 0.45), z), (w, 0.4, h), m)
        for dx in (-w / 2 + 0.5, w / 2 - 0.5):
            for dz in (-h / 2 + 0.5, h / 2 - 0.5): H.cyl((x + dx, s * (YB + 0.75), z + dz), 0.3, 0.3, M.DK, 'Y', seg=6)
H.box((DX1 + 1.0, 0, DZ1 + 3.0), (2.0, 2 * YB, 6.0), M.RUST)                                                   # the head board over the cab's back
H.box((DX0 - 2.6, 0, (DZ0 + DZ1) / 2 + 2.0), (1.0, 2 * YB - 1.0, DZ1 - DZ0 - 2.0), M.GREY)                     # the tailgate
for z in (DZ0 + 6.0, DZ1 - 4.0): H.box((DX0 - 3.3, 0, z), (0.6, 2 * YB - 2.0, 1.0), M.DK)
H.cyl((-6.0, 0, 15.6), 2.0, 6.0, M.CHROME, 'Z', seg=14)
rng = random.Random(5)
for k in range(40):                                                                                             # the heap of ore
    x = rng.uniform(DX0 + 4.0, DX1 - 4.0); y = rng.uniform(-YB + 5.0, YB - 5.0)
    hgt = 4.0 + 6.0 * (1 - abs(y) / YB) * (1 - abs((x - (DX0 + DX1) / 2) / ((DX1 - DX0) / 2)) * 0.6)
    H.box((x, y, DZ1 - 2.0 + hgt * 0.5), (rng.uniform(3.0, 6.0), rng.uniform(3.0, 6.0), rng.uniform(2.0, 4.0) + hgt * 0.4), ORE, rz=rng.uniform(0, 3), ry=rng.uniform(-0.4, 0.4))
H.box(((DX0 + DX1) / 2, 0, DZ1 - 1.0), (DX1 - DX0 - 2.0, 2 * YB - 3.0, 2.0), ORE)
# the loader scoop on arms out in front, carrying ore, its rams
SX = 50.0
for s in (1, -1):
    H.hull([(x, s * y, z) for x in (12.0, 15.0) for y in (YB - 3.0, YB - 1.0) for z in (17.0, 22.0)] + [(x, s * y, z) for x in (SX - 4.0, SX - 1.0) for y in (YB - 3.0, YB - 1.0) for z in (12.0, 16.0)], M.GMET)
    H.cyl((14.0, s * (YB - 2.0), 19.0), 1.8, 3.0, M.DK, 'Y', seg=14)
    p0 = Vector((20.0, s * (YB - 5.0), 15.0)); p1 = Vector((SX - 6.0, s * (YB - 5.0), 18.0)); d = p1 - p0
    F = Matrix.Translation((p0 + p1) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    H.cyl((0, 0, -d.length * 0.2), 1.3, d.length * 0.6, M.TEAM, 'Z', F=F, seg=12); H.cyl((0, 0, d.length * 0.25), 0.8, d.length * 0.5, M.CHROME, 'Z', F=F, seg=10)
H.hull([(x, y, z) for y in (-YB, YB) for (x, z) in [(SX - 2.0, 6.0), (SX + 8.0, 4.0), (SX + 9.0, 5.0), (SX - 2.0, 20.0), (SX - 4.0, 18.0)]], M.GREY)   # the scoop
H.hull([(x, y, z) for y in (-YB + 1.0, YB - 1.0) for (x, z) in [(SX - 1.0, 7.0), (SX + 7.0, 5.4), (SX - 1.0, 18.0)]], M.BLK)
for y in range(-20, 24, 5): H.box((SX + 9.0, y, 4.6), (2.0, 1.6, 1.0), M.STEEL, ry=0.2)                        # teeth
for k in range(14):
    x = rng.uniform(SX, SX + 6.0); y = rng.uniform(-YB + 3.0, YB - 3.0)
    H.box((x, y, rng.uniform(9.0, 13.0)), (rng.uniform(2.6, 4.6), rng.uniform(2.6, 4.6), rng.uniform(2.0, 3.6)), ORE, rz=rng.uniform(0, 3))
for s in (1, -1):
    for x in AX: kit.wheel(H, M, x, s * YW, s, WZ, WR, WW, tread=26, nuts=8)
    H.hull([(x, s * y, z) for x in (AX[2] - WR - 1.6, AX[2] + WR + 1.6) for y in (12.0, YB + 0.4) for z in (WZ + WR + 0.6, WZ + WR + 2.0)], M.TEAM)
    H.box((-46.4, s * (YB - 3.0), 14.0), (0.6, 2.4, 1.4), M.REDL)
hull = H.finish(0.45)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
RH.run([], prod=None)
