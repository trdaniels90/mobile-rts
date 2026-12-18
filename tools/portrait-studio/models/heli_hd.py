"""Allied Attack Helicopter, HUD portrait model (Phase 2.5 quality pass). Offline only: the game's helicopter stays models.js
heliModel.

The game's design, detailed: a slim tandem two-seat gunship (a general nod to the modern Western attack helicopter, an
original Red Horizon design). A narrow, flat-sided forward fuselage with boxy avionics sponsons along its sides; a stepped
flat-panel canopy (the gunner low in front, the pilot behind and above, framed, the blast shield between them); the nose
sensor turret (two sight heads either side of a drum, the night sensor above), the chin cannon under the cockpit with its
ammunition chute; podded engines either side behind the cockpit (intake lips, cowls with hinges and latches, turned-out
exhaust suppressors, heat stains); stub wings with missile racks inboard and rocket pods outboard; the tail boom, the low
stabilator, the swept fin with its tail rotor, the tail wheel; the radar dome over the rotor.
Phase 2.5: a darker Allied blue-grey with a second panel tone and a matte anti-glare nose; large cobalt team panels that
follow the skin (sponsons, cowls, boom band, fin, stabilator, pod bands); panel seams and rivet rows along the body; a
faceted canopy with real bows and rails. Posed hovering, its shadow on the studio's floor. About 118 units long, rotor 92.
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit, dkit
from dkit import sloft, band, strut, tube, section, patch, seam_line, rivets, canopy
from mathutils import Vector, Matrix
import bpy

M = kit.setup('allies')
# the airframe: a darker Allied blue-grey than the tanks' silver (an aircraft's low-visibility paint), a second panel tone,
# a matte anti-glare black-grey, soot for the exhausts
RH.MATS[0] = pbr('heli_arm', (0.2, 0.22, 0.265), ST['metal'] - 0.18, ST['rough'] + 0.1, brushed=0, edge=ST['edge'] * 0.95, dark=ST['dark'],
                 mottle=ST['mottle'] * 1.2, grain=ST['grain'], ao=ST['ao'], panel=0.16, grad=ST['grad'], bump=ST['bump'] * 0.6, wear=ST['wear'] * 0.7)
def _add(name, *a, **k):
    RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1
M.ARM2 = _add('heli_arm2', (0.15, 0.163, 0.195), ST['metal'] - 0.2, ST['rough'] + 0.16, edge=ST['edge'] * 0.9, dark=ST['dark'], mottle=ST['mottle'] * 1.4,
              grain=ST['grain'] * 1.1, ao=ST['ao'], panel=0.12, grad=ST['grad'], wear=ST['wear'] * 0.6)
M.MATT = _add('heli_matt', (0.032, 0.034, 0.04), 0.1, 0.82, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 1.2, grain=ST['grain'], ao=ST['ao'])
M.SOOT = _add('heli_soot', (0.03, 0.022, 0.018), 0.3, 0.75, edge=ST['edge'] * 0.3, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2, ao=ST['ao'])
Z0 = 18.0
H = Part('hull')
T = lambda *a: Matrix.Translation(a)
SIDE = lambda sg, a0, a1: (a0, a1) if sg > 0 else (math.pi - a1, math.pi - a0)   # angles round a body, mirrored to the -y side

# ---- the fuselage: a narrow, flat-sided forward body (a rounded box), the boom tapering behind ----------------------------
BODY = [(53.0, Z0 + 5.2, 1.6, 1.6, 1.6, 2.6), (50.0, Z0 + 5.4, 3.2, 3.0, 3.4, 3.2), (46.0, Z0 + 5.8, 3.9, 3.3, 4.2, 4.0), (40.0, Z0 + 6.2, 4.2, 3.3, 4.8, 4.6),
        (30.0, Z0 + 6.8, 4.5, 3.6, 5.4, 4.6), (20.0, Z0 + 7.6, 4.8, 4.0, 6.2, 4.4), (8.0, Z0 + 8.4, 5.0, 5.2, 6.6, 4.0), (-4.0, Z0 + 9.2, 4.8, 5.2, 6.0, 3.6),
        (-16.0, Z0 + 11.0, 3.4, 4.2, 3.8, 3.0), (-28.0, Z0 + 12.2, 2.5, 2.9, 2.6, 2.6), (-46.0, Z0 + 13.2, 1.9, 2.1, 1.9, 2.4), (-60.0, Z0 + 13.8, 1.5, 1.8, 1.4, 2.2)]
sloft(H, BODY, M.ARM, n=44, sub=6)
for x in (47.0, 33.0, 26.0, 11.0, -2.0, -14.0, -24.0, -36.0, -48.0): band(H, BODY, x, 0.3, M.DK, grow=0.05, n=44)   # panel joints
for ang in (0.62, math.pi - 0.62, -0.7, math.pi + 0.7):                                                  # longitudinal joints (shoulders, chines)
    seam_line(H, M, BODY, 46.0, -12.0, ang, n=24)
for ang in (0.35, math.pi - 0.35): rivets(H, M, BODY, 44.0, 14.0, ang, 26)
patch(H, BODY, 45.6, 51.6, 0.95, math.pi - 0.95, M.MATT, grow=0.04, t=0.12, nx=6, na=6)                   # anti-glare panel on the nose
for sg in (1, -1):
    patch(H, BODY, 43.0, 35.0, *SIDE(sg, -0.25, 0.5), M.ARM2, grow=0.05, t=0.14, nx=5, na=4)               # the gunner's side access door
    patch(H, BODY, -18.0, -24.0, *SIDE(sg, -0.6, 0.6), M.ARM2, grow=0.04, t=0.14, nx=4, na=5)              # the boom's access panel
for x in range(-56, -18, 5):                                                                              # the boom's top stiffener
    s = section(BODY, x); H.box((x, 0, s[1] + s[3] + 0.15), (4.6, 0.7, 0.5), M.ARM2)
# cobalt: a broad band round the boom (the star rides behind it)
patch(H, BODY, -36.6, -42.0, 0.0, 2 * math.pi, M.TEAM, grow=0.06, t=0.16, nx=4, na=32)
# the avionics sponsons along the sides, below and behind the cockpit: boxy, with access doors and a large cobalt panel
CH = [(35.0, Z0 + 6.2, 0.6, 1.2, 1.6, 4), (31.0, Z0 + 6.2, 2.2, 2.6, 3.0, 5), (8.0, Z0 + 6.6, 2.7, 3.0, 3.2, 5), (-1.0, Z0 + 7.0, 2.3, 2.8, 3.0, 5), (-6.0, Z0 + 7.6, 0.6, 1.4, 1.6, 4)]
for sg in (1, -1):
    F = T(0, sg * 5.4, 0)
    sloft(H, CH, M.ARM, n=32, sub=4, F=F)
    for x in (28.0, 4.0): band(H, CH, x, 0.3, M.DK, grow=0.05, n=32, F=F)
    patch(H, CH, 25.5, 13.0, *SIDE(sg, -0.75, 0.85), M.TEAM, grow=0.06, t=0.18, F=F, nx=6, na=6)          # cobalt panel
    patch(H, CH, 11.0, 5.0, *SIDE(sg, -0.6, 0.7), M.ARM2, grow=0.05, t=0.16, F=F, nx=4, na=5)              # avionics door
    for (x, z) in ((10.6, 1.2), (10.6, -0.8)): H.box((x, sg * 8.25, Z0 + 6.6 + z), (0.6, 0.3, 0.9), M.DK)  # its hinges
    H.box((5.6, sg * 8.25, Z0 + 6.8), (0.6, 0.3, 1.2), M.PARK)                                             # latch
    seam_line(H, M, CH, 30.0, -3.0, *SIDE(sg, 1.2, 1.2)[:1], F=F, n=14)                                     # the top joint
    H.box((1.0, sg * 7.9, Z0 + 8.6), (2.2, 0.5, 1.0), M.GMET); H.box((1.0, sg * 8.15, Z0 + 8.6), (1.4, 0.2, 0.6), M.BLK)   # a vent
    for x in (32.0, 0.0): H.box((x, sg * 7.5, Z0 + 4.4), (1.2, 0.6, 0.6), M.LENS)                          # warning sensors
    for x in (29.6, 20.0, 9.0): H.box((x, sg * 6.0, Z0 + 3.4), (1.6, 1.0, 0.3), M.DK)                      # drain / step plates

# ---- the cockpit: a stepped flat-panel canopy (gunner low in front, pilot high behind), framed; the blast shield between ------
G = lambda pts: [(y, Z0 + z) for (y, z) in pts]
GUN_ST = [(45.2, G([(3.0, 8.9), (2.5, 9.5), (1.0, 9.8), (-1.0, 9.8), (-2.5, 9.5), (-3.0, 8.9)])),
          (40.8, G([(3.8, 9.2), (3.5, 12.0), (1.5, 13.0), (-1.5, 13.0), (-3.5, 12.0), (-3.8, 9.2)])),
          (36.6, G([(4.0, 9.5), (3.8, 12.4), (1.6, 13.4), (-1.6, 13.4), (-3.8, 12.4), (-4.0, 9.5)])),
          (32.8, G([(4.2, 9.8), (3.9, 12.6), (1.6, 13.6), (-1.6, 13.6), (-3.9, 12.6), (-4.2, 9.8)]))]
PIL_ST = [(32.4, G([(4.2, 12.8), (3.9, 13.4), (1.6, 13.9), (-1.6, 13.9), (-3.9, 13.4), (-4.2, 12.8)])),
          (28.6, G([(4.5, 10.3), (4.3, 14.8), (1.8, 16.2), (-1.8, 16.2), (-4.3, 14.8), (-4.5, 10.3)])),
          (23.6, G([(4.7, 10.8), (4.5, 15.0), (1.9, 16.4), (-1.9, 16.4), (-4.5, 15.0), (-4.7, 10.8)])),
          (18.6, G([(4.8, 11.4), (4.5, 14.9), (1.9, 16.2), (-1.9, 16.2), (-4.5, 14.9), (-4.8, 11.4)])),
          (14.6, G([(4.6, 12.2), (4.1, 14.4), (1.6, 15.2), (-1.6, 15.2), (-4.1, 14.4), (-4.6, 12.2)]))]
canopy(H, M, GUN_ST, M.GLASS, M.DK, fr=0.24)
canopy(H, M, PIL_ST, M.GLASS, M.DK, fr=0.24)
H.hull([(x, y, Z0 + z) for x in (33.2, 31.8) for (y, z) in ((4.1, 9.8), (-4.1, 9.8), (3.8, 13.2), (-3.8, 13.2), (1.6, 13.9), (-1.6, 13.9))], M.DK)   # the frame between the seats
H.box((32.5, 0, Z0 + 11.8), (0.25, 7.2, 3.4), M.GLASS)                                                     # the blast shield (glass)
for sg in (1, -1):
    H.box((30.0, sg * 4.2, Z0 + 9.8), (34.0, 0.7, 0.7), M.DK)                                               # the canopy sill rail
    H.box((26.0, sg * 4.85, Z0 + 12.4), (0.5, 0.25, 2.4), M.PARK)                                           # the pilot's door handle
    for x in (38.6, 26.0): H.box((x, sg * 4.1, Z0 + 10.3), (1.2, 0.25, 0.4), M.CHROME)                      # hinges
    strut(H, (36.0, sg * 4.3, Z0 + 9.6), (33.4, sg * 4.4, Z0 + 9.6), 0.14, M.PARK, seg=6)                   # grab bars
H.box((49.0, 0, Z0 + 9.4), (3.4, 0.45, 2.0), M.DK, ry=-0.55)                                              # the upper wire cutter
H.box((44.0, 0, Z0 + 0.6), (3.0, 0.45, 1.6), M.DK, ry=0.4)                                                # the lower wire cutter
strut(H, (45.0, 0, Z0 + 9.8), (46.6, 0, Z0 + 10.6), 0.18, M.DK, seg=6)                                     # the windscreen wiper

# ---- the nose sensors: the targeting turret (a drum across the nose, a sight head either side with its windows), the night
# sensor's small turret above it, the air-data probe ---------------------------------------------------------------------
H.hull([(x, y, Z0 + z) for x in (50.0, 51.4) for (y, z) in ((2.4, 6.4), (-2.4, 6.4), (2.0, 2.2), (-2.0, 2.2))], M.GMET)   # the turret's yoke
H.cyl((53.0, 0, Z0 + 4.2), 2.7, 4.2, M.ARM2, 'Y', seg=36)                                                 # the drum
for sg in (1, -1):
    H.cyl((53.0, sg * 2.6, Z0 + 4.2), 2.85, 0.5, M.DK, 'Y', seg=36)                                          # its bearing ring
    SH = T(53.4, sg * 3.9, Z0 + 4.2)                                                                       # the sight head
    H.cyl((0, 0, 0), 2.4, 2.2, M.ARM, 'Y', seg=32, F=SH)
    H.box((1.4, 0, 0), (2.4, 2.2, 3.4), M.ARM, F=SH)
    H.box((2.66, 0, 0.75), (0.2, 1.7, 1.3), M.DK, F=SH); H.box((2.78, 0, 0.75), (0.1, 1.4, 1.05), M.LENS, F=SH)    # the day sight
    H.box((2.66, 0, -0.95), (0.2, 1.7, 1.0), M.DK, F=SH); H.box((2.78, 0, -0.95), (0.1, 1.4, 0.75), M.GLASS, F=SH)  # the laser window
    H.cyl((0, sg * 1.15, 0), 1.6, 0.2, M.DK, 'Y', seg=24, F=SH)
    for k in range(6):
        a_ = k * math.pi / 3
        H.cyl((1.9 * math.cos(a_), sg * 1.2, 1.9 * math.sin(a_)), 0.16, 0.2, M.GMET, 'Y', seg=6, F=SH)
sloft(H, [(49.4, Z0 + 8.6, 1.0, 1.0, 1.0, 2), (50.4, Z0 + 8.6, 1.6, 1.5, 1.5, 2), (52.2, Z0 + 8.6, 1.6, 1.5, 1.5, 2), (52.9, Z0 + 8.6, 1.1, 1.1, 1.1, 2)], M.ARM2, n=24, sub=3)
H.box((52.8, 0, Z0 + 8.6), (0.3, 1.6, 1.0), M.GLASS)                                                     # the night sensor's window
strut(H, (48.0, 2.8, Z0 + 7.6), (57.0, 2.8, Z0 + 8.2), 0.15, M.STEEL, seg=6)                              # the air-data probe
H.box((47.0, 2.8, Z0 + 7.5), (1.6, 0.6, 0.6), M.DK)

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
    patch(H, NAC, 9.6, -6.6, *SIDE(sg, -0.75, 1.05), M.TEAM, grow=0.06, t=0.18, F=F, nx=8, na=8)            # the cobalt cowl door
    patch(H, NAC, -8.0, -13.4, *SIDE(sg, -0.3, 1.6), M.SOOT, grow=0.03, t=0.1, F=F, nx=4, na=6)               # heat stain at the tail of the cowl
    seam_line(H, M, NAC, 11.0, -12.0, SIDE(sg, 1.25, 1.25)[0], F=F, n=12)
    rivets(H, M, NAC, 10.4, -6.0, SIDE(sg, 1.15, 1.15)[0], 12, F=F)
    for x in (-2.0, 6.0): H.box((x, sg * (8.6 + 3.2), Z0 + 15.6), (1.2, 0.5, 0.5), M.DK)                    # its hinges
    for x in (-2.0, 6.0): H.box((x, sg * (8.6 + 3.5), Z0 + 10.6), (1.0, 0.4, 0.5), M.PARK)                  # latches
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
    band(H, POD, 0.5, 2.6, M.TEAM, grow=0.05, n=28, F=T(0, y2, 0)); band(H, POD, -3.5, 0.3, M.DK, grow=0.05, n=28, F=T(0, y2, 0))
    H.cyl((7.65, y2, Z0 + 2.4), 2.2, 0.1, M.GMET, 'X', seg=28)
    for (rr, nn) in ((0.0, 1), (0.85, 6), (1.65, 12)):
        for k in range(nn):
            a = k * 2 * math.pi / nn
            H.cyl((7.75, y2 + rr * math.cos(a), Z0 + 2.4 + rr * math.sin(a)), 0.32, 0.2, M.BLK, 'X', seg=10)

# ---- the tail: a swept fin with a thick leading edge, the tail rotor (scissor, four blades), the stabilator, the tail wheel ----
H.hull([(x, y, z) for (x, z, t) in [(-50.0, Z0 + 13.0, 1.0), (-58.6, Z0 + 13.0, 0.5), (-65.0, Z0 + 30.0, 0.4), (-60.6, Z0 + 30.0, 0.8)] for y in (-t, t)] +
       [(-51.6, 0, Z0 + 15.0), (-61.8, 0, Z0 + 30.6)], M.ARM)
H.hull([(x, y, Z0 + z) for (x, z) in ((-57.6, 25.2), (-63.3, 25.2), (-60.5, 30.25), (-65.15, 30.25)) for y in (-0.95, 0.95)], M.TEAM)   # the cobalt fin tip
H.cyl((-63.0, 1.4, Z0 + 26.0), 1.3, 2.4, M.GMET, 'Y', seg=16)                                           # the tail rotor gearbox
H.cyl((-63.0, 2.8, Z0 + 26.0), 0.8, 1.4, M.DK, 'Y', seg=12)
for k, a in enumerate((0.35, 0.35 + math.pi, 1.2, 1.2 + math.pi)):                                       # scissor: two pairs at 55 degrees
    F = T(-63.0, 3.2 + (k // 2) * 0.5, Z0 + 26.0) @ Matrix.Rotation(a, 4, 'Y')
    H.hull([tuple(F @ Vector(p)) for p in [(1.2, 0, -0.7), (1.2, 0, 0.7), (7.6, 0, -0.55), (7.6, 0, 0.55), (1.2, 0.18, 0), (7.6, 0.14, 0)]], M.PARK)
    H.box((7.0, 0.05, 0), (1.2, 0.3, 1.16), M.HAZ, F=F)
H.hull([(x, y, Z0 + 12.6 + dz) for (x, y) in ((-54.0, 1.2), (-60.6, 1.2), (-55.0, 9.6), (-59.8, 9.6), (-54.0, -1.2), (-60.6, -1.2), (-55.0, -9.6), (-59.8, -9.6)) for dz in (-0.3, 0.3)], M.ARM)   # stabilator
for sg in (1, -1): H.box((-57.4, sg * 9.7, Z0 + 12.6), (5.4, 0.6, 1.8), M.TEAM)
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
dkit.rotor_hd(H, M, (2.0, 0, Z0 + 21.0), 46.0, 4, chord=2.8, phase=1.05, mast=5.4)
H.cyl((2.0, 0, Z0 + 23.6), 0.9, 2.4, M.GMET, 'Z', seg=14)
DOME = [(-2.0, Z0 + 26.4, 2.6, 0.4, 0.4, 2), (-0.6, Z0 + 26.4, 4.4, 2.2, 1.8, 2), (2.0, Z0 + 26.4, 4.8, 2.6, 2.0, 2), (5.0, Z0 + 26.4, 4.4, 2.2, 1.8, 2), (6.4, Z0 + 26.4, 2.6, 0.4, 0.4, 2)]
sloft(H, DOME, M.GREY, n=32, sub=4)
band(H, DOME, 2.0, 0.5, M.DK, grow=0.05, n=32)

hull = H.finish(0.3)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('he_star_%d' % s, faction='allies', ring=True), 'he_star', (-30.0 * RH.DU, s * 30 * RH.DU, (Z0 + 12.2) * RH.DU), (0, -s, 0), 3.6, lift=0.1)
RH.run([], prod=None)
