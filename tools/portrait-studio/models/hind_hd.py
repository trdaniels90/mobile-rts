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
from dkit import sloft, band, strut, tube, section, patch, seam_line, rivets
from mathutils import Vector, Matrix
import bpy

M = kit.setup('soviets')
# Phase 2.5: no camouflage (it muddied the red): the Soviet dark-grey armour, a second, greener grey for panels, a matte
# black-grey for the anti-glare and walkways, soot for the exhausts; the red is the team colour, in bands and panels
def _add(name, *a, **k):
    RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1
RH.MATS[0] = pbr('hind_arm', (0.082, 0.086, 0.092), ST['metal'] - 0.12, ST['rough'] + 0.08, brushed=1, edge=ST['edge'] * 1.05, dark=ST['dark'],
                 mottle=ST['mottle'] * 1.4, grain=ST['grain'] * 1.2, ao=ST['ao'], panel=0.18, grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 0.8)
M.ARM2 = _add('hind_arm2', (0.05, 0.056, 0.053), ST['metal'] - 0.2, ST['rough'] + 0.14, edge=ST['edge'] * 0.9, dark=ST['dark'], mottle=ST['mottle'] * 1.5,
              grain=ST['grain'] * 1.2, ao=ST['ao'], panel=0.14, grad=ST['grad'], wear=ST['wear'] * 0.8)
M.MATT = _add('hind_matt', (0.028, 0.029, 0.031), 0.1, 0.84, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 1.2, grain=ST['grain'], ao=ST['ao'])
M.SOOT = _add('hind_soot', (0.03, 0.02, 0.015), 0.3, 0.78, edge=ST['edge'] * 0.3, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2, ao=ST['ao'])
CAMO = M.ARM
SIDE = lambda sg, a0, a1: (a0, a1) if sg > 0 else (math.pi - a1, math.pi - a0)
Z0 = 18.0                                         # the belly's height above the ground (hovering)
H = Part('hull')
T = lambda *a: Matrix.Translation(a)

# ---- the fuselage: the nose, a deep broad cabin, the tail boom ------------------------------------------------------------
BODY = [(55.0, Z0 + 5.4, 1.4, 1.4, 1.4, 2.0), (52.0, Z0 + 5.4, 3.6, 3.2, 3.8, 2.4), (45.0, Z0 + 6.2, 6.0, 4.8, 5.8, 2.8), (35.0, Z0 + 8.2, 8.4, 7.0, 8.0, 3.2),
        (24.0, Z0 + 9.8, 9.8, 8.8, 9.2, 3.6), (10.0, Z0 + 10.2, 10.2, 9.8, 9.6, 3.9), (-4.0, Z0 + 10.6, 9.9, 9.6, 9.2, 3.9), (-14.0, Z0 + 11.8, 7.6, 8.2, 7.0, 3.4),
        (-24.0, Z0 + 14.0, 3.8, 4.3, 3.5, 2.6), (-40.0, Z0 + 15.0, 2.8, 3.0, 2.6, 2.4), (-58.0, Z0 + 15.8, 2.1, 2.3, 1.9, 2.2)]
sloft(H, BODY, CAMO, n=48, sub=6)
for ang in (0.7, math.pi - 0.7, -0.55, math.pi + 0.55): seam_line(H, M, BODY, 40.0, -16.0, ang, n=28)       # longitudinal joints
for ang in (0.45, math.pi - 0.45, -0.3, math.pi + 0.3): rivets(H, M, BODY, 36.0, -14.0, ang, 30)
patch(H, BODY, -36.5, -41.0, 0.0, 2 * math.pi, M.TEAM, grow=0.05, t=0.16, nx=4, na=32)                         # the red boom band
for sg in (1, -1):
    patch(H, BODY, 34.0, -16.0, *SIDE(sg, -0.5, -0.2), M.TEAM, grow=0.06, t=0.16, nx=20, na=4)               # the red cheat line along the side
    patch(H, BODY, 33.0, 24.0, *SIDE(sg, 0.05, 0.55), M.ARM2, grow=0.05, t=0.14, nx=5, na=4)                    # the cockpit side armour
    patch(H, BODY, -16.0, -22.0, *SIDE(sg, -0.3, 0.7), M.ARM2, grow=0.05, t=0.14, nx=4, na=5)                   # the tail-cone access panel
for x in (41.0, 30.0, 18.0, -10.0, -20.0, -32.0, -46.0): band(H, BODY, x, 0.4, M.DK, grow=0.06, n=40)    # panel joints
H.hull([(x, y, Z0 + 0.9 + dz) for x in (30.0, -6.0) for y in (-6.5, 6.5) for dz in (0.0, 1.0)], M.ARM2)   # the belly armour plate
for x in range(-56, -20, 5):                                                                          # the boom's top stiffener
    s = section(BODY, x); H.box((x, 0, s[1] + s[3] + 0.15), (4.6, 0.8, 0.5), CAMO)

# ---- the tandem cockpit: two bubble canopies, the gunner's low over the nose, the pilot's stepped up behind --------------
GUNR = [(51.6, Z0 + 8.8, 1.0, 0.6, 0.3, 2), (49.2, Z0 + 9.2, 3.8, 3.4, 0.3, 2.1), (45.6, Z0 + 9.8, 5.2, 4.8, 0.3, 2.1), (42.0, Z0 + 10.5, 5.4, 4.8, 0.3, 2.1),
        (38.8, Z0 + 11.2, 4.6, 3.0, 0.3, 2.1), (37.4, Z0 + 11.6, 2.2, 0.6, 0.3, 2)]
PILR = [(38.6, Z0 + 14.2, 1.4, 0.6, 0.3, 2), (35.6, Z0 + 14.8, 5.0, 4.2, 0.3, 2.1), (30.6, Z0 + 15.6, 6.6, 5.6, 0.3, 2.2), (25.4, Z0 + 16.4, 6.9, 5.4, 0.3, 2.2),
        (21.8, Z0 + 17.2, 6.0, 2.8, 0.3, 2.1), (20.2, Z0 + 17.6, 3.0, 0.6, 0.3, 2)]
sloft(H, GUNR, M.GLASS, n=48, sub=5); sloft(H, PILR, M.GLASS, n=48, sub=5)
for (K, xs, x0, x1) in ((GUNR, (48.0, 44.6, 41.0, 38.6), 50.6, 38.0), (PILR, (35.0, 31.0, 26.6, 22.6), 37.8, 21.0)):
    for x in xs: band(H, K, x, 0.55, M.DK, grow=0.12, n=48)                                            # the bows
    for ang in (math.pi / 2, 0.95, math.pi - 0.95, 0.35, math.pi - 0.35):                              # the rails: centre, upper, lower
        seam_line(H, M, K, x0, x1, ang, grow=0.1, w=0.5, h=0.3, mi=M.DK, n=14)
    for sg in (1, -1):                                                                                 # the sills: a heavy frame
        H.box(((K[1][0] + K[-2][0]) / 2, sg * (max(k[2] for k in K) - 0.3), K[2][1] + 0.2), (K[1][0] - K[-2][0] + 1.6, 1.0, 1.0), M.DK)
# the armoured step between the two bubbles: a clear break, the pilot's windscreen frame rising from it
H.hull([(x, y, Z0 + z) for x in (39.6, 36.0) for (y, z) in ((5.6, 11.0), (-5.6, 11.0), (4.6, 14.4), (-4.6, 14.4), (2.0, 15.0), (-2.0, 15.0))], M.ARM)
H.hull([(x, y, Z0 + z) for x in (38.9, 38.3) for (y, z) in ((5.9, 11.2), (-5.9, 11.2), (4.9, 14.6), (-4.9, 14.6), (2.1, 15.3), (-2.1, 15.3))], M.TEAM)
patch(H, BODY, 50.0, 44.0, 1.1, math.pi - 1.1, M.MATT, grow=0.2, t=0.1, nx=4, na=5)                        # anti-glare in front of the gunner
for sg in (1, -1):
    H.box((28.0, sg * 6.6, Z0 + 16.6), (4.0, 0.2, 0.4), M.DK)                                            # the pilot's door hinge line
    H.box((44.0, sg * 4.85, Z0 + 10.6), (2.4, 0.2, 0.3), M.DK)
H.box((52.0, 0, Z0 + 9.0), (3.0, 0.5, 1.8), M.DK, ry=-0.6)                                              # wiper / wire cutter
H.cyl((37.2, 0, Z0 + 15.6), 0.6, 1.2, M.REDL, 'Z', seg=10)                                               # a beacon between the bubbles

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
    yy = sg * 10.2
    for x in (4.0, 9.0, 14.0):
        H.cyl((x, yy, Z0 + 12.4), 1.4, 1.4, M.DK, 'Y', seg=20); H.cyl((x, yy + sg * 0.3, Z0 + 12.4), 1.1, 1.4, M.GLASS, 'Y', seg=20)
    for (a, b) in [((-1.0, yy, Z0 + 4.0), (-1.0, yy, Z0 + 16.0)), ((19.0, yy * 0.98, Z0 + 4.0), (19.0, yy * 0.98, Z0 + 16.0)), ((-1.0, yy, Z0 + 10.0), (19.0, yy, Z0 + 10.0))]:
        dkit.seam(H, M, a, b, w=0.4, d=0.5)
    H.box((16.0, yy * 1.01, Z0 + 8.0), (2.2, 0.5, 0.6), M.CHROME)
    for x in (24.0, 32.0): H.box((x, sg * 9.2, Z0 + 5.4), (3.0, 0.5, 2.6), M.ARM2)                           # access panels
    patch(H, BODY, -4.0, -12.0, *SIDE(sg, -0.2, 0.42), M.ARM2, grow=0.05, t=0.14, nx=5, na=5)            # the equipment bay door
    H.box((26.0, sg * 9.0, Z0 + 2.6), (1.4, 0.5, 0.8), M.LENS)                                             # warning sensors

# ---- the engine housings over the cabin: domed intake filters, cowls with hinges and latches, exhausts turned out ------------
NAC = [(26.0, Z0 + 23.0, 3.2, 3.2, 3.2, 2.0), (23.0, Z0 + 23.0, 4.5, 4.5, 4.3, 2.2), (10.0, Z0 + 23.2, 4.8, 5.0, 4.5, 2.6), (-6.0, Z0 + 23.0, 4.7, 4.8, 4.5, 2.6),
       (-13.0, Z0 + 22.2, 3.6, 3.8, 3.6, 2.4)]
for sg in (1, -1):
    F = T(0, sg * 5.8, 0)
    sloft(H, NAC, CAMO, n=36, sub=5, F=F)
    for x in (17.0, 4.0, -8.0): band(H, NAC, x, 0.35, M.DK, grow=0.06, n=36, F=F)
    patch(H, NAC, 18.0, -1.0, *SIDE(sg, -0.35, 1.4), M.TEAM, grow=0.06, t=0.18, F=F, nx=8, na=8)              # the red cowl door
    patch(H, NAC, -9.0, -12.6, *SIDE(sg, -0.4, 1.5), M.SOOT, grow=0.04, t=0.1, F=F, nx=3, na=6)               # heat stain
    rivets(H, M, NAC, 22.0, -10.0, SIDE(sg, 1.5, 1.5)[0], 16, F=F)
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
    F = T(WX, sg * 9.0, Z0 + 12.6) @ Matrix.Rotation(-sg * 0.2, 4, 'X')   # anhedral: the tips droop
    prof = lambda y, c, t, x0: [(x0 - u * c, sg * y, v * t) for (u, v) in ((0.0, 0.0), (0.08, 0.5), (0.35, 0.6), (1.0, 0.1), (1.0, -0.1), (0.35, -0.5), (0.08, -0.4))]
    H.hull([tuple(F @ Vector(p)) for p in prof(0.0, 13.0, 1.8, 6.5) + prof(15.0, 10.0, 1.3, 5.0)], CAMO)
    H.box((0.0, sg * 15.0, 0.0), (10.0, 0.6, 1.4), M.DK, F=F)                                            # the tip joint
    for yy in (5.0, 10.4):
        H.box((0.6, sg * yy, -1.6), (5.4, 1.0, 2.2), M.DK, F=F)                                          # pylon
        for dx in (-1.6, 2.6): H.box((dx, sg * yy, -2.9), (0.6, 2.4, 0.6), M.GMET, F=F)                 # sway braces
        POD = [(-6.0, -5.6, 2.5, 2.5, 2.5, 2), (-5.0, -5.6, 2.9, 2.9, 2.9, 2), (5.6, -5.6, 2.9, 2.9, 2.9, 2), (7.6, -5.6, 2.2, 2.2, 2.2, 2), (8.2, -5.6, 1.9, 1.9, 1.9, 2)]
        sloft(H, POD, M.ARM, n=28, sub=3, F=F @ T(0, sg * yy, 0))
        band(H, POD, 0.0, 2.6, M.TEAM, grow=0.05, n=28, F=F @ T(0, sg * yy, 0))
        band(H, POD, -4.0, 0.3, M.DK, grow=0.05, n=28, F=F @ T(0, sg * yy, 0))
        for (rr, nn) in ((0.0, 1), (0.8, 6), (1.5, 12)):
            for k in range(nn):
                a = k * 2 * math.pi / nn + 0.2
                H.cyl((8.25, sg * yy + rr * math.cos(a), -5.6 + rr * math.sin(a)), 0.3, 0.2, M.BLK, 'X', seg=10, F=F)
    # the tip end plate, the missile rails on it (two missiles in launch tubes)
    H.hull([tuple(F @ Vector(p)) for p in [(5.0, sg * 15.4, 2.4), (-5.0, sg * 15.4, 2.4), (5.6, sg * 16.0, -7.0), (-4.6, sg * 16.0, -7.0),
                                           (5.0, sg * 16.4, 2.4), (-5.0, sg * 16.4, 2.4), (5.6, sg * 17.0, -7.0), (-4.6, sg * 17.0, -7.0)]], M.TEAM)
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
H.hull([(x, y, Z0 + z) for (x, z) in ((-57.9, 28.0), (-64.1, 28.0), (-60.9, 33.25), (-66.15, 33.25)) for y in (-1.15, 1.15)], M.TEAM)   # the red fin tip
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
for s in (1, -1): kit.decal_on([hull], kit.star_image('hind_star_%d' % s), 'hind_star', (-29.5 * RH.DU, s * 30 * RH.DU, (Z0 + 14.8) * RH.DU), (0, -s, 0), 5.8, lift=0.12)
RH.run([], prod=None)
