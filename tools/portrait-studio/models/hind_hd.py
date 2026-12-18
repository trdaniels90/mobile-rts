"""Soviet Hind gunship, HUD portrait model (Phase 2.4 quality pass). Offline only: the game's Hind stays models.js hindModel.

The game's design, detailed: a heavy assault helicopter. A deep, broad fuselage with a troop cabin, the distinctive tandem
stepped cockpit: two bubble canopies, the gunner's low over the nose and the pilot's stepped up behind it; a chin gun turret
with sensor pods; two large engine housings over the cabin (domed dust-filter intakes forward, exhausts turned out and
down), the gearbox fairing between them; drooping stub wings with two pylons a side (rocket pods) and missile rails on the
tip end plates; cabin windows and the split cabin door; a five-blade main rotor; the tail boom, the swept fin, the tail rotor
on its left, the stabiliser; retractable tricycle gear, down. Camouflage in the side's colours (the Soviet dark armour and
red). Phase 2.4: smooth lofted bodies (dkit.sloft) with panel joints, framed bubble canopies, a real rotor head, detailed
gear and weapons; an original design (no real-aircraft markings). Posed hovering. About 116 design units long, rotor 100.
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit, dkit
from dkit import sloft, band, strut, tube, section
from mathutils import Vector, Matrix
import bpy

M = kit.setup('soviets')
CAMO = kit.camo('hind_camo', (0.06, 0.063, 0.068), (0.2, 0.011, 0.008), (0.1, 0.102, 0.104), scale=0.045, metal=0.45, rough=0.46)
def _camo_finish(m):
    """kit.camo leaves its AO node loose: multiply it in (short and broad), and a fine relief, so the paint sits in the light."""
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    src = b.inputs['Base Color'].links[0].from_socket
    for dist, fac in ((2.2, 1.0), (9.0, 0.8)):
        a = N.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = dist; a.samples = 16
        mm = N.new('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'; mm.inputs['Factor'].default_value = fac
        L.new(src, a.inputs['Color']); L.new(src, mm.inputs['A']); L.new(a.outputs['AO'], mm.inputs['B']); src = mm.outputs['Result']
    L.new(src, b.inputs['Base Color'])
    tc = N.new('ShaderNodeTexCoord'); bn = N.new('ShaderNodeTexNoise'); bn.inputs['Scale'].default_value = 0.55; L.new(tc.outputs['Object'], bn.inputs['Vector'])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.15; bp.inputs['Distance'].default_value = 0.08
    bv = N.new('ShaderNodeBevel'); bv.inputs['Radius'].default_value = 0.4; L.new(bv.outputs['Normal'], bp.inputs['Normal'])
    L.new(bn.outputs['Fac'], bp.inputs['Height']); L.new(bp.outputs['Normal'], b.inputs['Normal'])
_camo_finish(RH.MATS[CAMO])
Z0 = 18.0                                         # the belly's height above the ground (hovering)
H = Part('hull')
T = lambda *a: Matrix.Translation(a)

# ---- the fuselage: the nose, a deep broad cabin, the tail boom ------------------------------------------------------------
BODY = [(55.0, Z0 + 5.4, 1.2, 1.2, 1.2, 2.0), (52.0, Z0 + 5.4, 3.2, 3.0, 3.6, 2.4), (45.0, Z0 + 6.2, 5.4, 4.6, 5.6, 2.6), (35.0, Z0 + 8.2, 7.6, 6.8, 7.8, 3.0),
        (24.0, Z0 + 9.8, 8.9, 8.6, 9.0, 3.4), (10.0, Z0 + 10.2, 9.3, 9.6, 9.4, 3.6), (-4.0, Z0 + 10.6, 9.0, 9.4, 9.0, 3.6), (-14.0, Z0 + 11.8, 7.0, 8.0, 6.8, 3.2),
        (-24.0, Z0 + 14.0, 3.6, 4.2, 3.4, 2.6), (-40.0, Z0 + 15.0, 2.7, 2.9, 2.5, 2.4), (-58.0, Z0 + 15.8, 2.0, 2.2, 1.8, 2.2)]
sloft(H, BODY, CAMO, n=40, sub=6)
for x in (41.0, 30.0, 18.0, -10.0, -20.0, -32.0, -46.0): band(H, BODY, x, 0.4, M.DK, grow=0.06, n=40)    # panel joints
H.hull([(x, y, Z0 + 1.0 + dz) for x in (30.0, -6.0) for y in (-6.0, 6.0) for dz in (0.0, 1.0)], M.ARM)   # the belly armour plate
for x in range(-56, -20, 5):                                                                          # the boom's top stiffener
    s = section(BODY, x); H.box((x, 0, s[1] + s[3] + 0.15), (4.6, 0.8, 0.5), CAMO)

# ---- the tandem cockpit: two bubble canopies, the gunner's low over the nose, the pilot's stepped up behind --------------
GUNR = [(50.4, Z0 + 8.6, 1.0, 0.6, 0.3, 2), (48.0, Z0 + 9.0, 3.4, 2.8, 0.3, 2.2), (44.0, Z0 + 9.6, 4.6, 4.0, 0.3, 2.3), (40.0, Z0 + 10.4, 4.8, 4.0, 0.3, 2.3),
        (37.0, Z0 + 11.2, 4.2, 2.4, 0.3, 2.2), (35.6, Z0 + 11.6, 2.0, 0.6, 0.3, 2)]
PILR = [(38.0, Z0 + 14.0, 1.4, 0.6, 0.3, 2), (35.0, Z0 + 14.6, 4.6, 3.8, 0.3, 2.3), (30.0, Z0 + 15.4, 6.0, 5.2, 0.3, 2.4), (25.0, Z0 + 16.2, 6.4, 5.0, 0.3, 2.4),
        (21.5, Z0 + 17.0, 5.6, 2.6, 0.3, 2.2), (20.0, Z0 + 17.4, 3.0, 0.6, 0.3, 2)]
sloft(H, GUNR, M.GLASS, n=40, sub=5); sloft(H, PILR, M.GLASS, n=40, sub=5)
for (K, xs) in ((GUNR, (47.0, 43.6, 40.0, 37.4)), (PILR, (34.6, 30.6, 26.0, 22.2))):
    for x in xs: band(H, K, x, 0.5, M.DK, grow=0.14, n=40)
    for x in [K[0][0] - 0.8 - i * 0.9 for i in range(int((K[0][0] - K[-1][0] - 1.0) / 0.9))]:             # the centre frame
        s = section(K, x); H.box((x, 0, s[1] + s[3] + 0.08), (1.0, 0.55, 0.4), M.DK)
    for sg in (1, -1):                                                                                 # the sills: a heavy frame
        H.box(((K[1][0] + K[-2][0]) / 2, sg * (max(k[2] for k in K) - 0.4), K[2][1] + 0.2), (K[1][0] - K[-2][0] + 1.0, 0.8, 0.8), M.DK)
for sg in (1, -1):
    H.box((28.0, sg * 6.6, Z0 + 16.6), (4.0, 0.2, 0.4), M.DK)                                            # the pilot's door hinge line
    H.box((44.0, sg * 4.85, Z0 + 10.6), (2.4, 0.2, 0.3), M.DK)
H.box((52.0, 0, Z0 + 9.0), (3.0, 0.5, 1.8), M.DK, ry=-0.6)                                              # wiper / wire cutter
H.cyl((36.6, 0, Z0 + 13.4), 0.6, 1.2, M.REDL, 'Z', seg=10)                                               # a beacon between the bubbles

# ---- the chin turret (a four-barrel rotary gun), the sensor pod and the guidance pod under the nose --------------------------
sloft(H, [(48.6, Z0 + 1.8, 0.6, 0.6, 0.6, 2), (49.6, Z0 + 1.8, 2.6, 2.6, 2.6, 2), (52.4, Z0 + 1.8, 2.8, 2.8, 2.8, 2), (54.6, Z0 + 1.8, 1.4, 1.4, 1.4, 2)], M.ARM, n=28, sub=4)
H.cyl((51.0, 0, Z0 + 3.4), 2.6, 1.0, M.DK, 'Z', seg=24)
for k in range(4):
    a = k * math.pi / 2 + 0.4
    H.cyl((58.4, 0.55 * math.cos(a), Z0 + 1.8 + 0.55 * math.sin(a)), 0.28, 8.0, M.GUN, 'X', seg=8)
H.cyl((56.0, 0, Z0 + 1.8), 1.0, 0.6, M.DK, 'X', seg=14); H.cyl((61.6, 0, Z0 + 1.8), 0.95, 0.6, M.DK, 'X', seg=14)
for sg, mi in ((1, M.LENS), (-1, M.GLASS)):
    POD = [(42.0, Z0 + 3.8, 0.6, 0.6, 0.6, 2), (43.0, Z0 + 3.8, 1.6, 1.6, 1.6, 2), (49.0, Z0 + 3.8, 1.6, 1.6, 1.6, 2), (50.6, Z0 + 3.8, 1.3, 1.3, 1.3, 2)]
    sloft(H, POD, M.ARM, n=24, sub=3, F=T(0, sg * 4.6, 0))
    H.cyl((50.7, sg * 4.6, Z0 + 3.8), 1.0, 0.2, mi, 'X', seg=20)
strut(H, (52.0, 2.6, Z0 + 8.0), (60.0, 2.6, Z0 + 8.6), 0.18, M.STEEL, seg=6)                            # the air-data probe
strut(H, (52.0, -2.6, Z0 + 8.0), (57.0, -2.6, Z0 + 8.4), 0.14, M.STEEL, seg=6)

# ---- the cabin: three windows a side, the split door (upper half up, lower half a step), hand holds, the step ------------------
for sg in (1, -1):
    yy = sg * 9.4
    for x in (4.0, 9.0, 14.0):
        H.cyl((x, yy, Z0 + 12.4), 1.4, 1.4, M.DK, 'Y', seg=20); H.cyl((x, yy + sg * 0.3, Z0 + 12.4), 1.1, 1.4, M.GLASS, 'Y', seg=20)
    for (a, b) in [((-1.0, yy, Z0 + 4.0), (-1.0, yy, Z0 + 16.0)), ((19.0, yy * 0.98, Z0 + 4.0), (19.0, yy * 0.98, Z0 + 16.0)), ((-1.0, yy, Z0 + 10.0), (19.0, yy, Z0 + 10.0))]:
        dkit.seam(H, M, a, b, w=0.4, d=0.5)
    H.box((16.0, yy * 1.01, Z0 + 8.0), (2.2, 0.5, 0.6), M.CHROME)
    for x in (24.0, 32.0): H.box((x, sg * 8.6, Z0 + 6.0), (3.0, 0.5, 2.6), M.ARM)                           # access panels
    dkit.plate(H, M, (-8.0, sg * 8.9, Z0 + 7.6), (6.0, 0.4, 4.0), M.TEAM, nb=(3, 2), axis='Y' if sg > 0 else '-Y', br=0.24)
    H.box((26.0, sg * 8.9, Z0 + 3.0), (1.4, 0.5, 0.8), M.LENS)                                             # warning sensors

# ---- the engine housings over the cabin: domed intake filters, cowls with hinges and latches, exhausts turned out ------------
NAC = [(26.0, Z0 + 23.0, 3.0, 3.0, 3.0, 2.0), (23.0, Z0 + 23.0, 4.2, 4.2, 4.0, 2.2), (10.0, Z0 + 23.2, 4.4, 4.6, 4.2, 2.6), (-6.0, Z0 + 23.0, 4.3, 4.4, 4.2, 2.6),
       (-13.0, Z0 + 22.2, 3.6, 3.8, 3.6, 2.4)]
for sg in (1, -1):
    F = T(0, sg * 5.4, 0)
    sloft(H, NAC, CAMO, n=36, sub=5, F=F)
    for x in (17.0, 4.0, -8.0): band(H, NAC, x, 0.35, M.DK, grow=0.06, n=36, F=F)
    DOME = [(25.6, Z0 + 23.0, 3.6, 3.6, 3.6, 2), (28.0, Z0 + 23.0, 3.4, 3.4, 3.4, 2), (30.0, Z0 + 23.0, 2.4, 2.4, 2.4, 2), (30.8, Z0 + 23.0, 0.6, 0.6, 0.6, 2)]
    sloft(H, DOME, M.GREY, n=32, sub=4, F=F)                                                            # the dust-filter dome
    for x in (27.0, 28.6): band(H, DOME, x, 0.3, M.DK, grow=0.05, n=32, F=F)
    for x in (2.0, 14.0): H.box((x, sg * 9.8, Z0 + 24.6), (1.2, 0.4, 0.5), M.DK)                         # cowl hinges
    for x in (-2.0, 8.0, 18.0): H.box((x, sg * 9.72, Z0 + 21.4), (1.6, 0.4, 0.5), M.PARK)                # latches
    kit.grille(H, M, (6.0, sg * 8.0, Z0 + 26.7), 8.0, 2.0, n=6, along='X')                               # cooling louvres
    EF = T(-15.0, sg * 7.6, Z0 + 22.0) @ Matrix.Rotation(sg * 0.7, 4, 'Z') @ Matrix.Rotation(0.15, 4, 'Y')
    EX = [(2.0, 0, 2.8, 2.8, 2.8, 2), (-3.0, 0, 2.6, 2.6, 2.6, 2), (-5.0, 0, 2.6, 2.6, 2.6, 2)]
    sloft(H, EX, M.GMET, n=24, sub=3, F=EF)
    H.cyl((-5.1, 0, 0), 2.0, 0.3, M.BLK, 'X', seg=24, F=EF)
    H.cyl((-4.2, 0, 0), 2.75, 0.5, M.RUST, 'X', seg=24, F=EF)                                            # the heat-stained lip
# the gearbox fairing between and behind the engines, the oil cooler intake, the rotor mast
GB = [(22.0, Z0 + 20.0, 2.0, 1.6, 1.6, 3), (14.0, Z0 + 23.4, 3.8, 4.0, 3.0, 3.2), (-2.0, Z0 + 23.6, 4.0, 4.2, 3.0, 3.2), (-14.0, Z0 + 21.4, 3.0, 2.4, 2.4, 3), (-20.0, Z0 + 18.0, 1.4, 1.2, 1.2, 3)]
sloft(H, GB, CAMO, n=32, sub=5)
H.cyl((-15.4, 0, Z0 + 23.0), 2.2, 1.2, M.GMET, 'X', seg=24); H.cyl((-16.1, 0, Z0 + 23.0), 1.7, 0.4, M.BLK, 'X', seg=24)   # oil cooler outlet
kit.grille(H, M, (-15.0, 0, Z0 + 24.4), 3.0, 3.6, n=4, along='X')
kit.aerial(H, M, (-22.0, 0, Z0 + 17.6), 3.0, r=0.15)

# ---- the stub wings, drooping: two rocket pods a side, the tip end plate carrying missile rails ------------------------------
WX = 3.0
for sg in (1, -1):
    F = T(WX, sg * 8.0, Z0 + 12.6) @ Matrix.Rotation(sg * 0.2, 4, 'X')
    prof = lambda y, c, t, x0: [(x0 - u * c, sg * y, v * t) for (u, v) in ((0.0, 0.0), (0.08, 0.5), (0.35, 0.6), (1.0, 0.1), (1.0, -0.1), (0.35, -0.5), (0.08, -0.4))]
    H.hull([tuple(F @ Vector(p)) for p in prof(0.0, 13.0, 1.8, 6.5) + prof(15.0, 10.0, 1.3, 5.0)], CAMO)
    H.box((0.0, sg * 15.0, 0.0), (10.0, 0.6, 1.4), M.DK, F=F)                                            # the tip joint
    for yy in (5.0, 10.4):
        H.box((0.6, sg * yy, -1.6), (5.4, 1.0, 2.2), M.DK, F=F)                                          # pylon
        for dx in (-1.6, 2.6): H.box((dx, sg * yy, -2.9), (0.6, 2.4, 0.6), M.GMET, F=F)                 # sway braces
        POD = [(-6.0, -5.6, 2.5, 2.5, 2.5, 2), (-5.0, -5.6, 2.9, 2.9, 2.9, 2), (5.6, -5.6, 2.9, 2.9, 2.9, 2), (7.6, -5.6, 2.2, 2.2, 2.2, 2), (8.2, -5.6, 1.9, 1.9, 1.9, 2)]
        sloft(H, POD, M.ARM, n=28, sub=3, F=F @ T(0, sg * yy, 0))
        band(H, POD, 0.0, 1.4, M.TEAM, grow=0.05, n=28, F=F @ T(0, sg * yy, 0))
        band(H, POD, -4.0, 0.3, M.DK, grow=0.05, n=28, F=F @ T(0, sg * yy, 0))
        for (rr, nn) in ((0.0, 1), (0.8, 6), (1.5, 12)):
            for k in range(nn):
                a = k * 2 * math.pi / nn + 0.2
                H.cyl((8.25, sg * yy + rr * math.cos(a), -5.6 + rr * math.sin(a)), 0.3, 0.2, M.BLK, 'X', seg=10, F=F)
    # the tip end plate, the missile rails on it (two missiles in launch tubes)
    H.hull([tuple(F @ Vector(p)) for p in [(5.0, sg * 15.4, 2.4), (-5.0, sg * 15.4, 2.4), (5.6, sg * 16.0, -7.0), (-4.6, sg * 16.0, -7.0),
                                           (5.0, sg * 16.4, 2.4), (-5.0, sg * 16.4, 2.4), (5.6, sg * 17.0, -7.0), (-4.6, sg * 17.0, -7.0)]], CAMO)
    for z in (0.4, -4.6):
        MS = [(-5.0, z, 0.95, 0.95, 0.95, 2), (6.0, z, 0.95, 0.95, 0.95, 2), (7.2, z, 0.8, 0.8, 0.8, 2), (8.0, z, 0.3, 0.3, 0.3, 2)]
        sloft(H, MS, M.DRAB, n=16, sub=3, F=F @ T(0, sg * 18.0, 0))
        band(H, MS, 4.6, 0.5, M.HAZ, grow=0.04, n=16, F=F @ T(0, sg * 18.0, 0))
        H.box((0.5, sg * 17.3, z), (9.0, 0.8, 0.6), M.DK, F=F)                                           # the rail
        for a in (0.785, 2.356, 3.927, 5.498):
            FF = F @ T(-4.0, sg * 18.0, z) @ Matrix.Rotation(a, 4, 'X'); H.box((0, 0, 1.15), (2.0, 0.1, 0.9), M.DRAB, F=FF)

# ---- the tail: the swept fin, the tail rotor on its left (three blades), the stabiliser, the tail skid --------------------------
H.hull([(x, y, z) for (x, z, t) in [(-50.0, Z0 + 15.0, 1.2), (-59.0, Z0 + 15.0, 0.6), (-66.0, Z0 + 33.0, 0.5), (-61.0, Z0 + 33.0, 0.9)] for y in (-t, t)] +
       [(-52.0, 0, Z0 + 17.0), (-62.6, 0, Z0 + 33.4)], CAMO)
H.box((-63.4, 0, Z0 + 31.2), (4.2, 2.0, 2.4), M.TEAM, ry=-0.36)
H.cyl((-63.6, 1.6, Z0 + 27.0), 1.5, 2.8, M.GMET, 'Y', seg=16); H.cyl((-63.6, 3.2, Z0 + 27.0), 0.9, 1.2, M.DK, 'Y', seg=12)
for k in range(3):
    a = 0.5 + k * 2 * math.pi / 3
    F = T(-63.6, 3.6, Z0 + 27.0) @ Matrix.Rotation(a, 4, 'Y')
    H.hull([tuple(F @ Vector(p)) for p in [(1.2, 0, -0.8), (1.2, 0, 0.8), (8.4, 0, -0.6), (8.4, 0, 0.6), (1.2, 0.2, 0), (8.4, 0.15, 0)]], M.PARK)
    H.box((7.8, 0.05, 0), (1.2, 0.34, 1.26), M.HAZ, F=F)
for sg in (1, -1):
    H.hull([(x, sg * y, Z0 + 15.4 + dz) for (x, y) in ((-44.0, 1.6), (-50.0, 1.6), (-45.6, 10.4), (-49.6, 10.4)) for dz in (-0.35, 0.35)], CAMO)
    H.box((-47.6, sg * 10.6, Z0 + 15.4), (4.4, 0.5, 1.6), M.TEAM)
strut(H, (-58.0, 0, Z0 + 13.4), (-61.0, 0, Z0 + 9.0), 0.5, M.DK); H.box((-61.4, 0, Z0 + 8.6), (3.0, 1.2, 0.6), M.DK, ry=0.3)   # tail skid
H.cyl((10.0, -9.2, Z0 + 5.6), 0.8, 0.3, M.REDL, 'Y', seg=10); H.cyl((10.0, 9.2, Z0 + 5.6), 0.8, 0.3, M.LENS, 'Y', seg=10)   # nav lights

# ---- the gear, down: twin nose wheels on a fork, main legs with trailing arms and shock struts ----------------------------
strut(H, (42.0, 0, Z0 + 2.0), (41.0, 0, Z0 - 2.6), 0.7, M.GMET); H.box((41.0, 0, Z0 - 2.4), (1.4, 4.4, 1.0), M.DK)
dkit.ram(H, M, (43.4, 0, Z0 + 2.4), (42.0, 0, Z0 - 1.0), r=0.5, ext=0.5)
for sg in (1, -1): dkit.gear_wheel(H, M, (41.0, sg * 2.4, Z0 - 4.2), 2.0, 1.4, s=sg)
for sg in (1, -1):
    piv = Vector((-1.0, sg * 8.6, Z0 + 3.6)); ax = Vector((-5.0, sg * 13.2, Z0 - 2.6))
    strut(H, piv, ax, 0.9, M.GMET, seg=14)
    dkit.ram(H, M, (2.0, sg * 9.0, Z0 + 10.6), (-4.4, sg * 12.6, Z0 - 1.6), r=0.75, ext=0.5)
    H.box(tuple(piv), (2.6, 2.4, 2.0), M.DK)
    dkit.gear_wheel(H, M, (-5.0, sg * 14.0, Z0 - 2.6), 3.2, 2.2, s=sg)
    H.cyl((-5.0, sg * 12.6, Z0 - 2.6), 1.6, 0.6, M.GMET, 'Y', seg=16)

# ---- the rotor: five blades on a heavy hub ------------------------------------------------------------------------------
dkit.rotor_hd(H, M, (2.0, 0, Z0 + 31.4), 50.0, 5, chord=3.2, phase=0.35, mast=5.2)
H.cyl((2.0, 0, Z0 + 28.0), 1.6, 2.6, M.GMET, 'Z', seg=16)

hull = H.finish(0.3)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('hind_star_%d' % s), 'hind_star', (-31.0 * RH.DU, s * 30 * RH.DU, (Z0 + 15.0) * RH.DU), (0, -s, 0), 4.6, lift=0.12)
RH.run([], prod=None)
