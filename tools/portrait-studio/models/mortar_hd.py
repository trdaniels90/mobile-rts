"""Rebel Mortar Truck, HUD portrait model (Phase 2.3). Offline only: the game's Mortar Truck stays models.js (mortar).

The game's design, detailed: a light civilian flatbed. The cab painted in the side's colour (teal), the bonnet and grille in
front; in the bed, on a wooden floor with low odd-plate sides (rust and scrap grey), a mortar on its baseplate inside a ring
of sandbags, the tube raised steeply forward so its mouth stands over the cab roof, on a bipod; ammunition crates and a jerry
can in the corners. Portrait detail: tyres and wheels, mirrors, the windscreen, the tube's sight and collar, rope, a spare
wheel. 72 x 48 design units (data.js 18 x 12 px).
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
WR, WW, YW = 7.4, 5.6, 16.0
WZ = WR + 0.3
AX = (-24.0, 22.0)
YB = 19.0
for s in (1, -1): H.box((0, s * 8.0, 10.0), (76.0, 3.0, 3.0), M.DK)
H.box((0, 0, 11.6), (72.0, 20.0, 1.6), M.PARK)
H.box((38.6, 0, 11.4), (2.4, 38.0, 3.0), M.CHROME)                                                          # a civilian bumper
# the bonnet and the grille (x 28..44), the cab (x 8..28): teal, rounded civilian lines
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(27.0, YB - 1.0, 13.0), (39.0, YB - 2.0, 13.0), (39.4, YB - 3.0, 20.6), (37.6, YB - 4.6, 22.8), (27.0, YB - 3.0, 24.2), (27.0, YB - 1.0, 22.0)]], M.TEAM)
H.box((39.6, 0, 17.0), (0.8, 18.0, 6.4), M.CHROME); H.box((40.0, 0, 17.0), (0.4, 16.0, 5.2), M.BLK)
for k in range(8): H.box((40.2, -7.0 + k * 2.0, 17.0), (0.4, 0.5, 5.2), M.CHROME)
for s in (1, -1):
    kit.lamp(H, M, (39.6, s * 13.6, 19.4), 1, r=1.6)
    H.hull([(x, s * y, z) for x in (AX[1] - WR - 1.4, AX[1] + WR + 1.4) for y in (YB - 6.0, YB + 0.4) for z in (WZ + WR + 0.6, WZ + WR + 2.2)] + [(AX[1] + WR + 3.0, s * (YB - 2.0), WZ + 2.0)], M.TEAM)
CB0, CB1, ROOF, BELT = 8.0, 27.0, 34.0, 24.6
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0, YB - 1.0, 13.0), (CB1, YB - 1.0, 13.0), (CB1, YB - 1.4, BELT), (CB1 - 4.0, YB - 2.6, ROOF), (CB0, YB - 2.6, ROOF), (CB0, YB - 1.2, BELT)]], M.TEAM)
for s in (1, -1):
    kit.pane(H, M, (CB1 + 0.2, BELT + 0.6), (CB1 - 3.4, ROOF - 0.8), s * 1.2, s * (YB - 3.4))
    H.hull([(x, s * (YB - 1.2 + d), z) for (x, z) in [(CB0 + 2.0, BELT + 1.2), (CB1 - 2.0, BELT + 1.2), (CB0 + 2.0, ROOF - 1.4), (CB1 - 5.0, ROOF - 1.4)] for d in (0.0, 0.3)], M.GLASS)
    H.box((17.0, s * (YB - 0.85), 18.6), (15.0, 0.3, 0.3), M.DK); H.box((25.4, s * (YB - 0.9), 19.0), (0.3, 0.3, 11.0), M.BLK)
    H.box((22.6, s * (YB - 0.6), 22.6), (2.0, 0.4, 0.6), M.CHROME)
    H.box((28.0, s * (YB + 1.6), 26.6), (0.4, 4.0, 0.4), M.CHROME); H.box((28.2, s * (YB + 3.4), 27.4), (0.6, 2.0, 3.0), M.CHROME)
H.box((10.0, -6.0, ROOF + 0.3), (6.0, 6.0, 0.6), M.RUST)                                                      # a patch on the roof
# the bed (x -36..8): a wooden floor, low odd-plate sides, the tailgate
BZ = 15.0
H.box((-14.0, 0, BZ - 1.0), (44.0, 2 * YB, 2.0), M.WOOD)
for k in range(9): H.box((-14.0, -YB + 2.0 + k * 4.4, BZ + 0.05), (44.0, 0.3, 0.2), M.DK)
H.box((-14.0, YB - 0.6, BZ + 2.6), (44.0, 1.2, 5.2), M.GREY); H.box((-14.0, -(YB - 0.6), BZ + 2.6), (44.0, 1.2, 5.2), M.RUST)
H.box((-35.6, 0, BZ + 2.6), (1.2, 2 * YB, 5.2), M.RUST)
for x in (-30.0, -14.0, 2.0):
    for s in (1, -1): H.box((x, s * (YB + 0.1), BZ + 2.6), (0.8, 0.6, 5.4), M.DK)
for s in (1, -1):
    H.hull([(x, s * y, z) for x in (AX[0] - WR - 1.4, AX[0] + WR + 1.4) for y in (YB - 6.0, YB + 0.4) for z in (WZ + WR + 0.6, WZ + WR + 1.8)], M.GREY)
    H.box((-36.2, s * (YB - 2.6), 12.0), (0.6, 2.0, 1.4), M.REDL)
# the mortar: the baseplate in its ring of sandbags, the tube raised steeply forward over the cab, the bipod, the sight
MX, MY = -16.0, 0.0
for k in range(10):
    a = k * 2 * math.pi / 10; r = 9.0
    kit.sandbag(H, M, (MX + r * math.cos(a), MY + r * math.sin(a), BZ), rz=a + math.pi / 2, l=5.6, w=3.0, h=2.0)
    if k % 2 == 0: kit.sandbag(H, M, (MX + r * math.cos(a + 0.3), MY + r * math.sin(a + 0.3), BZ + 2.0), rz=a + 0.3 + math.pi / 2, l=5.6, w=3.0, h=1.8)
H.cyl((MX, MY, BZ + 0.6), 5.0, 1.2, M.GMET, 'Z', seg=24)
for k in range(4): H.box((MX, MY, BZ + 1.2), (9.6, 0.8, 0.6), M.GMET, rz=k * math.pi / 4)
A = Vector((MX, MY, BZ + 1.6)); Bm = Vector((12.0, 0.0, 48.0)); d = Bm - A
TF = Matrix.Translation(A) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
H.cyl((0, 0, d.length / 2), 2.0, d.length, M.GMET, 'Z', seg=24, F=TF)
H.cyl((0, 0, d.length - 0.6), 2.4, 1.4, M.GMET, 'Z', seg=24, F=TF); H.cyl((0, 0, d.length + 0.1), 1.5, 0.2, M.BLK, 'Z', seg=20, F=TF)
H.cyl((0, 0, 1.2), 2.6, 2.4, M.DK, 'Z', seg=20, F=TF)
H.cyl((0, 0, d.length * 0.55), 2.5, 2.0, M.STEEL, 'Z', seg=20, F=TF)                                         # the collar
C = TF @ Vector((0, 0, d.length * 0.55))
for s in (1, -1):
    foot = Vector((MX + 10.0, s * 6.4, BZ + 0.4)); e = C - foot
    H.cyl((0, 0, e.length / 2), 0.6, e.length, M.GMET, 'Z', seg=10, F=Matrix.Translation(foot) @ e.to_track_quat('Z', 'Y').to_matrix().to_4x4())
H.box(tuple(C + Vector((0, 3.6, 0))), (2.0, 2.4, 2.4), M.DK); H.cyl(tuple(C + Vector((0.8, 3.6, 1.6))), 0.6, 1.6, M.GLASS, 'X', seg=10)
# ammunition crates and a jerry can in the corners, a spare wheel against the cab, a coil of rope
for (x, y) in ((-31.0, -13.0), (-31.0, -7.4)):
    H.box((x, y, BZ + 2.2), (6.0, 4.6, 4.4), M.DRAB); H.box((x, y, BZ + 4.6), (6.4, 5.0, 0.5), M.OLD); H.box((x + 3.1, y, BZ + 2.4), (0.3, 2.0, 1.2), M.PARK)
H.box((-31.0, 11.0, BZ + 2.2), (6.0, 4.6, 4.4), M.DRAB)
kit.jerry(H, M, (2.0, 13.0, BZ + 2.8), mi=M.RUST)
H.cyl((4.0, -10.0, BZ + 6.2), 6.4, 3.0, M.RUB, 'X', seg=28); H.cyl((5.6, -10.0, BZ + 6.2), 3.4, 0.6, M.RIM, 'X', seg=20)
H.cyl((-24.0, 12.0, BZ + 0.6), 2.6, 1.2, M.CANV, 'Z', seg=20); H.cyl((-24.0, 12.0, BZ + 0.7), 1.4, 1.3, M.WOOD, 'Z', seg=16)
for s in (1, -1):
    for x in AX: kit.wheel(H, M, x, s * YW, s, WZ, WR, WW, tread=22, nuts=5, military=False)
hull = H.finish(0.45)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
RH.run([], prod=None)
