"""Allied Attack Helicopter, HUD portrait model (Phase 2.4 quality pass). Offline only: the game's helicopter stays models.js
heliModel.

The game's design, detailed: a slim tandem two-seat gunship. A narrow body with avionics bays (cheeks) along its sides, a
stepped two-seat cockpit (the gunner low in front, the pilot behind and above) under framed canopies, the sensor turret on
the nose, the chin cannon under the cockpit with its ammunition chute, engine nacelles on either side of the body behind the
rotor (intakes forward with lips, exhaust suppressors turned out), stub wings with missile racks (four missiles) inboard and
rocket pods outboard, the tail boom, the low stabilator, the swept fin with its tail rotor; the radar dome over the rotor.
Phase 2.4: every curved body is a smooth loft (dkit.sloft) with panel joints, a framed canopy with bows, a spine and sills,
a real rotor head (swashplate, pitch links, grips, dampers, aerofoil blades), trailing-arm main gear with shock struts,
detailed weapons (finned missiles on rails, 19-tube rocket pods). The Allies' blue-grey with cobalt team panels; posed
hovering, its shadow on the studio's floor. About 112 design units long, the rotor 92 across.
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

M = kit.setup('allies')
Z0 = 18.0
H = Part('hull')
T = lambda *a: Matrix.Translation(a)

# ---- the fuselage: a narrow, rounded-box body from the nose to the boom ---------------------------------------------------
BODY = [(51.0, Z0 + 5.0, 1.8, 1.8, 1.8, 2.6), (47.5, Z0 + 5.2, 3.4, 3.2, 3.6, 3.0), (41.0, Z0 + 5.8, 4.4, 3.8, 4.6, 3.4), (31.0, Z0 + 6.6, 4.9, 4.4, 5.6, 3.6),
        (19.0, Z0 + 7.4, 5.2, 5.0, 6.2, 3.6), (6.0, Z0 + 8.2, 5.4, 6.2, 6.6, 3.6), (-6.0, Z0 + 9.0, 5.0, 6.0, 6.0, 3.4), (-16.0, Z0 + 11.0, 3.4, 4.2, 3.8, 3.0),
        (-28.0, Z0 + 12.2, 2.5, 2.9, 2.6, 2.6), (-46.0, Z0 + 13.2, 1.9, 2.1, 1.9, 2.4), (-60.0, Z0 + 13.8, 1.5, 1.8, 1.4, 2.2)]
sloft(H, BODY, M.ARM, n=36, sub=6)
for x in (44.0, 26.0, 11.0, -2.0, -14.0, -24.0, -36.0, -48.0): band(H, BODY, x, 0.35, M.DK, grow=0.06, n=36)   # panel joints
for x in range(-56, -18, 5):                                                                                # the boom's top stiffener
    s = section(BODY, x); H.box((x, 0, s[1] + s[3] + 0.15), (4.6, 0.7, 0.5), M.ARM)
# the avionics bays (cheeks) along the sides, below and behind the cockpit
for sg in (1, -1):
    CH = [(33.0, Z0 + 6.0, 0.6, 1.2, 1.6, 4), (29.0, Z0 + 6.0, 2.0, 2.4, 2.8, 4), (8.0, Z0 + 6.4, 2.4, 2.8, 3.0, 4), (0.0, Z0 + 6.8, 2.0, 2.6, 2.8, 4), (-5.0, Z0 + 7.4, 0.6, 1.4, 1.6, 4)]
    sloft(H, CH, M.ARM, n=28, sub=4, F=T(0, sg * 5.4, 0))
    band(H, CH, 18.0, 0.3, M.DK, grow=0.05, n=28, F=T(0, sg * 5.4, 0))
    dkit.plate(H, M, (22.0, sg * 8.0, Z0 + 6.6), (8.0, 0.4, 3.4), M.ARM, nb=(4, 2), axis='Y' if sg > 0 else '-Y', br=0.22)   # access doors
    dkit.plate(H, M, (12.0, sg * 8.05, Z0 + 6.6), (6.0, 0.4, 3.4), M.TEAM, nb=(3, 2), axis='Y' if sg > 0 else '-Y', br=0.22)
    H.box((4.0, sg * 7.9, Z0 + 7.8), (2.0, 0.5, 1.0), M.GMET); H.box((4.0, sg * 8.15, Z0 + 7.8), (1.2, 0.2, 0.5), M.BLK)   # a vent
    for x in (30.0, 2.0): H.box((x, sg * 7.6, Z0 + 4.4), (1.2, 0.6, 0.6), M.LENS)                          # warning sensors

# ---- the cockpit: two stepped canopies, framed (bows, a centre spine, sills), the blast shield between -------------------
GUN = [(45.0, Z0 + 8.4, 1.6, 0.4, 0.3, 3), (41.0, Z0 + 8.9, 3.6, 2.6, 0.3, 3.4), (35.0, Z0 + 9.4, 4.2, 3.6, 0.3, 3.6), (30.0, Z0 + 9.7, 4.3, 3.6, 0.3, 3.6), (28.0, Z0 + 9.8, 4.2, 2.4, 0.3, 3.4)]
PIL = [(31.0, Z0 + 10.0, 2.6, 0.6, 0.3, 3), (27.0, Z0 + 10.4, 4.4, 4.6, 0.3, 3.6), (21.0, Z0 + 10.8, 4.6, 6.4, 0.3, 3.8), (16.0, Z0 + 11.0, 4.5, 6.0, 0.3, 3.8),
       (12.0, Z0 + 11.2, 4.0, 4.2, 0.3, 3.4), (9.0, Z0 + 11.4, 2.6, 1.2, 0.3, 3)]
sloft(H, GUN, M.GLASS, n=36, sub=5); sloft(H, PIL, M.GLASS, n=36, sub=5)
for (K, xs) in ((GUN, (43.6, 39.0, 33.0, 28.6)), (PIL, (29.0, 24.0, 18.2, 13.0))):
    for x in xs: band(H, K, x, 0.45, M.DK, grow=0.12, n=36)
    for x in [K[0][0] - 0.6 - i * 0.9 for i in range(int((K[0][0] - K[-1][0]) / 0.9))]:                 # the centre spine
        s = section(K, x); H.box((x, 0, s[1] + s[3] + 0.05), (1.0, 0.5, 0.36), M.DK)
    for sg in (1, -1):                                                                                     # the sills
        H.box(((K[0][0] + K[-1][0]) / 2, sg * (max(k[2] for k in K) - 0.1), K[1][1] + 0.35), (K[0][0] - K[-1][0] - 1.0, 0.6, 0.6), M.DK)
H.box((29.2, 0, Z0 + 12.0), (0.6, 8.0, 2.8), M.DK)                                                       # the blast shield between seats
for sg in (1, -1):
    strut(H, (36.0, sg * 3.6, Z0 + 12.6), (32.0, sg * 3.9, Z0 + 13.2), 0.12, M.PARK, seg=6)                # door handles / grab bars
    H.box((24.0, sg * 4.62, Z0 + 13.2), (0.4, 0.15, 2.6), M.DK)                                            # the pilot's door post
H.box((48.0, 0, Z0 + 9.2), (3.0, 0.5, 2.0), M.DK, ry=-0.5)                                               # the upper wire cutter
H.box((44.0, 0, Z0 + 0.3), (3.0, 0.5, 1.6), M.DK, ry=0.4)                                                # the lower wire cutter

# ---- the sensor turret on the nose: a drum with two sight windows, its shroud ------------------------------------------
sloft(H, [(50.0, Z0 + 4.2, 2.6, 2.4, 2.4, 2), (52.4, Z0 + 4.2, 3.0, 2.8, 2.8, 2), (54.4, Z0 + 4.2, 2.4, 2.4, 2.4, 2), (55.2, Z0 + 4.2, 0.8, 0.8, 0.8, 2)], M.ARM, n=28, sub=4)
for sg in (1, -1):
    H.cyl((53.2, sg * 2.6, Z0 + 4.2), 2.0, 1.4, M.GMET, 'Y', seg=24)
    H.box((55.2, sg * 2.6, Z0 + 4.6), (1.2, 1.2, 1.4), M.GMET); H.box((55.9, sg * 2.6, Z0 + 4.6), (0.15, 0.9, 1.0), M.LENS)
    H.box((55.4, sg * 2.6, Z0 + 3.0), (0.8, 1.0, 0.8), M.GMET); H.box((55.85, sg * 2.6, Z0 + 3.0), (0.15, 0.7, 0.55), M.GLASS)
strut(H, (49.0, 2.4, Z0 + 8.0), (56.0, 2.4, Z0 + 8.6), 0.16, M.STEEL, seg=6)                             # the air-data probe

# ---- the chin cannon: a turret under the cockpit, the gun and its ammunition chute ------------------------------------------
H.cyl((36.0, 0, Z0 + 0.6), 2.4, 1.8, M.GMET, 'Z', seg=24); H.cyl((36.0, 0, Z0 - 0.5), 1.8, 0.8, M.DK, 'Z', seg=20)
H.box((37.6, 0, Z0 - 0.9), (4.4, 2.4, 2.0), M.GMET)
H.cyl((44.0, 0, Z0 - 0.9), 0.6, 12.0, M.GUN, 'X', seg=14); H.cyl((50.2, 0, Z0 - 0.9), 0.85, 1.2, M.DK, 'X', seg=14)
for k in range(4): H.cyl((41.0 + k * 1.2, 0, Z0 - 0.9), 0.95, 0.4, M.DK, 'X', seg=14)                      # the barrel's cooling jacket
tube(H, [(34.4, -1.0, Z0 - 0.4), (30.0, -2.0, Z0 + 1.0), (24.0, -2.4, Z0 + 2.4)], 0.6, M.GMET)              # the ammunition chute
H.box((26.0, 0, Z0 + 1.6), (10.0, 6.4, 1.8), M.ARM)                                                     # the magazine bay under the body

# ---- the doghouse behind the cockpit: the fairing round the transmission, the mast pylon -----------------------------------
DOG = [(12.0, Z0 + 13.2, 1.4, 1.0, 1.0, 3), (8.0, Z0 + 13.4, 3.4, 3.4, 2.0, 3.4), (-2.0, Z0 + 13.6, 3.8, 4.0, 2.0, 3.6), (-12.0, Z0 + 13.0, 3.2, 2.8, 2.0, 3.2), (-18.0, Z0 + 12.6, 1.4, 1.0, 1.0, 3)]
sloft(H, DOG, M.ARM, n=32, sub=5)
band(H, DOG, 1.0, 0.3, M.DK, grow=0.05, n=32)
for sg in (1, -1):
    kit.grille(H, M, (-6.0, sg * 3.2, Z0 + 16.4), 5.0, 1.6, n=5, along='X')
H.box((-14.0, 0, Z0 + 16.0), (3.0, 2.0, 1.6), M.GMET); H.cyl((-14.0, 0, Z0 + 17.4), 1.1, 1.4, M.GLASS, 'Z', seg=16)   # the IR jammer
kit.aerial(H, M, (-20.0, 0, Z0 + 14.4), 4.0, r=0.15)

# ---- the engine nacelles either side behind the rotor: intakes with lips, cowls with hinges, exhaust suppressors -------------
NAC = [(13.0, Z0 + 12.6, 2.4, 2.4, 2.4, 2.2), (11.0, Z0 + 12.6, 3.3, 3.4, 3.3, 2.4), (2.0, Z0 + 12.6, 3.6, 3.7, 3.5, 2.6), (-8.0, Z0 + 12.6, 3.5, 3.6, 3.4, 2.6),
       (-14.0, Z0 + 12.4, 2.8, 3.0, 2.8, 2.4)]
for sg in (1, -1):
    F = T(0, sg * 8.6, 0)
    sloft(H, NAC, M.ARM, n=32, sub=5, F=F)
    for x in (8.0, -4.0): band(H, NAC, x, 0.3, M.DK, grow=0.05, n=32, F=F)
    H.cyl((13.2, sg * 8.6, Z0 + 12.6), 2.6, 0.9, M.GMET, 'X', seg=28)                                     # the intake lip
    H.cyl((13.4, sg * 8.6, Z0 + 12.6), 1.9, 0.9, M.BLK, 'X', seg=24); H.cyl((13.6, sg * 8.6, Z0 + 12.6), 0.8, 1.0, M.GMET, 'X', seg=16, r2=0.2)   # the bullet
    H.box((3.0, sg * (8.6 + 3.5), Z0 + 13.2), (10.0, 0.3, 3.6), M.TEAM)                                    # cowl panel (team)
    for x in (-1.6, 7.6): H.box((x, sg * (8.6 + 3.62), Z0 + 15.0), (1.2, 0.3, 0.5), M.DK)                  # its hinges
    H.box((3.0, sg * (8.6 + 3.66), Z0 + 11.6), (1.4, 0.3, 0.5), M.PARK)                                    # latch
    # the pylon down to the body, the exhaust suppressor turned out and down
    H.hull([(x, sg * y, z) for x in (8.0, -8.0) for (y, z) in ((5.0, Z0 + 11.0), (5.0, Z0 + 14.0), (6.4, Z0 + 10.8), (6.4, Z0 + 14.2))], M.ARM)
    EF = T(-16.0, sg * 9.6, Z0 + 12.2) @ Matrix.Rotation(sg * 0.5, 4, 'Z')
    H.box((0, 0, 0), (5.0, 3.2, 3.6), M.GMET, F=EF)
    for k in range(4): H.box((-1.0 + k * 0.0, sg * 1.62, -1.2 + k * 0.8), (4.2, 0.2, 0.35), M.BLK, F=EF)  # louvres
    H.box((-2.6, 0, 0), (0.4, 2.6, 3.0), M.BLK, F=EF)

# ---- the stub wings: tapered aerofoil, two pylons a side (missiles inboard, rocket pods outboard), tip pods ---------------
for sg in (1, -1):
    prof = lambda y, c, t, x0: [(x0 - u * c, sg * y, Z0 + 8.0 + sg * 0 + v * t) for (u, v) in ((0.0, 0.0), (0.08, 0.5), (0.35, 0.6), (1.0, 0.1), (1.0, -0.1), (0.35, -0.5), (0.08, -0.4))]
    H.hull(prof(5.0, 10.0, 1.8, 6.0) + prof(18.0, 7.6, 1.3, 4.4), M.ARM)
    H.box((0.6, sg * 18.4, Z0 + 8.0), (7.6, 0.8, 1.6), M.GMET)                                             # the tip fairing
    H.box((2.6, sg * 18.9, Z0 + 8.0), (2.0, 0.3, 0.9), M.REDL if sg < 0 else M.LENS)                        # wingtip light
    H.box((-1.0, sg * 18.6, Z0 + 6.4), (3.0, 1.2, 1.6), M.GMET)                                             # chaff dispenser
    for y in (8.0, 12.0, 16.0): H.box((1.0, sg * y, Z0 + 9.0), (0.25, 0.2, 0.2), M.DK)
    # inboard: the missile rack, four finned missiles on rails (2 x 2)
    y1 = sg * 10.0
    H.box((1.6, y1, Z0 + 6.2), (5.0, 1.2, 2.4), M.GMET); H.box((1.6, y1, Z0 + 4.8), (12.0, 5.0, 0.8), M.GMET)
    for dy in (-1.5, 1.5):
        for dz in (3.4, 0.4):
            H.box((1.6, y1 + dy, Z0 + dz + 1.05), (11.0, 0.6, 0.4), M.DK)                                    # the rail
            MS = [(-4.4, Z0 + dz, 0.85, 0.85, 0.85, 2), (6.0, Z0 + dz, 0.85, 0.85, 0.85, 2), (7.4, Z0 + dz, 0.7, 0.7, 0.7, 2), (8.4, Z0 + dz, 0.3, 0.3, 0.3, 2)]
            sloft(H, MS, M.DRAB, n=16, sub=3, F=T(0, y1 + dy, 0))
            band(H, MS, 5.0, 0.4, M.HAZ, grow=0.04, n=16, F=T(0, y1 + dy, 0))
            for a in (0.785, 2.356, 3.927, 5.498):
                FF = T(-3.4, y1 + dy, Z0 + dz) @ Matrix.Rotation(a, 4, 'X')
                H.box((0, 0, 1.1), (1.8, 0.1, 0.8), M.DRAB, F=FF); H.box((4.4, 0, 1.0), (1.0, 0.1, 0.5), M.DRAB, F=FF)
    # outboard: the rocket pod, 19 tubes, a fairing nose, a team band
    y2 = sg * 15.6
    H.box((1.0, y2, Z0 + 6.0), (4.6, 1.0, 2.4), M.GMET)
    POD = [(-6.0, Z0 + 2.4, 2.3, 2.3, 2.3, 2), (-5.0, Z0 + 2.4, 2.7, 2.7, 2.7, 2), (6.0, Z0 + 2.4, 2.7, 2.7, 2.7, 2), (7.6, Z0 + 2.4, 2.45, 2.45, 2.45, 2)]
    sloft(H, POD, M.ARM, n=28, sub=3, F=T(0, y2, 0))
    band(H, POD, 0.5, 1.2, M.TEAM, grow=0.05, n=28, F=T(0, y2, 0)); band(H, POD, -3.5, 0.3, M.DK, grow=0.05, n=28, F=T(0, y2, 0))
    H.cyl((7.65, y2, Z0 + 2.4), 2.2, 0.1, M.GMET, 'X', seg=28)
    for (rr, nn) in ((0.0, 1), (0.85, 6), (1.65, 12)):
        for k in range(nn):
            a = k * 2 * math.pi / nn
            H.cyl((7.75, y2 + rr * math.cos(a), Z0 + 2.4 + rr * math.sin(a)), 0.32, 0.2, M.BLK, 'X', seg=10)

# ---- the tail: a swept fin with a thick leading edge, the tail rotor (scissor, four blades), the stabilator, the tail wheel ----
H.hull([(x, y, z) for (x, z, t) in [(-50.0, Z0 + 13.0, 1.0), (-58.6, Z0 + 13.0, 0.5), (-65.0, Z0 + 30.0, 0.4), (-60.6, Z0 + 30.0, 0.8)] for y in (-t, t)] +
       [(-51.6, 0, Z0 + 15.0), (-61.8, 0, Z0 + 30.6)], M.ARM)
H.box((-62.4, 0, Z0 + 23.0), (4.6, 1.6, 2.4), M.TEAM, ry=-0.36)
H.cyl((-63.0, 1.4, Z0 + 26.0), 1.3, 2.4, M.GMET, 'Y', seg=16)                                           # the tail rotor gearbox
H.cyl((-63.0, 2.8, Z0 + 26.0), 0.8, 1.4, M.DK, 'Y', seg=12)
for k, a in enumerate((0.35, 0.35 + math.pi, 1.2, 1.2 + math.pi)):                                       # scissor: two pairs at 55 degrees
    F = T(-63.0, 3.2 + (k // 2) * 0.5, Z0 + 26.0) @ Matrix.Rotation(a, 4, 'Y')
    H.hull([tuple(F @ Vector(p)) for p in [(1.2, 0, -0.7), (1.2, 0, 0.7), (7.6, 0, -0.55), (7.6, 0, 0.55), (1.2, 0.18, 0), (7.6, 0.14, 0)]], M.PARK)
    H.box((7.0, 0.05, 0), (1.2, 0.3, 1.16), M.HAZ, F=F)
H.hull([(x, y, Z0 + 12.6 + dz) for (x, y) in ((-54.0, 1.2), (-60.6, 1.2), (-55.0, 9.6), (-59.8, 9.6), (-54.0, -1.2), (-60.6, -1.2), (-55.0, -9.6), (-59.8, -9.6)) for dz in (-0.3, 0.3)], M.ARM)   # stabilator
for sg in (1, -1): H.box((-57.4, sg * 9.6, Z0 + 12.6), (5.0, 0.4, 1.4), M.TEAM)
strut(H, (-55.0, 0, Z0 + 12.0), (-56.2, 0, Z0 + 7.0), 0.5, M.DK); H.box((-56.2, 0, Z0 + 6.6), (1.6, 2.6, 0.6), M.DK)   # tail wheel and fork
for sg in (1, -1): H.box((-56.6, sg * 1.1, Z0 + 5.6), (0.8, 0.4, 2.2), M.DK)
dkit.gear_wheel(H, M, (-57.0, 0, Z0 + 4.6), 1.9, 1.4, s=1)
H.box((-40.0, 0, Z0 + 11.2), (1.0, 0.6, 1.4), M.REDL)                                                    # the anti-collision light

# ---- the main gear: trailing arms from the cheeks, shock struts, wheels with hubs and brakes ---------------------------------
for sg in (1, -1):
    piv = Vector((26.0, sg * 6.8, Z0 + 4.6)); ax = Vector((20.4, sg * 9.4, Z0 - 2.8))
    strut(H, piv, ax, 0.75, M.GMET, seg=14)                                                             # the trailing arm
    dkit.ram(H, M, (25.0, sg * 6.4, Z0 + 7.8), (21.4, sg * 9.0, Z0 - 1.8), r=0.6, ext=0.55)               # the shock strut
    H.box(tuple(piv), (2.4, 2.0, 1.6), M.DK)
    dkit.gear_wheel(H, M, (20.4, sg * 10.2, Z0 - 2.8), 2.7, 1.8, s=sg)
    H.cyl((20.4, sg * 9.0, Z0 - 2.8), 1.4, 0.6, M.GMET, 'Y', seg=16)                                     # the brake

# ---- the rotor (four blades) and the radar dome over it ---------------------------------------------------------------------
dkit.rotor_hd(H, M, (2.0, 0, Z0 + 21.0), 46.0, 4, chord=2.8, phase=0.5, mast=5.4)
H.cyl((2.0, 0, Z0 + 23.6), 0.9, 2.4, M.GMET, 'Z', seg=14)
DOME = [(-2.0, Z0 + 26.4, 2.6, 0.4, 0.4, 2), (-0.6, Z0 + 26.4, 4.4, 2.2, 1.8, 2), (2.0, Z0 + 26.4, 4.8, 2.6, 2.0, 2), (5.0, Z0 + 26.4, 4.4, 2.2, 1.8, 2), (6.4, Z0 + 26.4, 2.6, 0.4, 0.4, 2)]
sloft(H, DOME, M.GREY, n=32, sub=4)
band(H, DOME, 2.0, 0.5, M.DK, grow=0.05, n=32)

hull = H.finish(0.3)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('he_star_%d' % s, faction='allies', ring=True), 'he_star', (-30.0 * RH.DU, s * 30 * RH.DU, (Z0 + 12.2) * RH.DU), (0, -s, 0), 3.6, lift=0.1)
RH.run([], prod=None)
