"""Allied Attack Helicopter, HUD portrait model (Phase 2.3). Offline only: the game's helicopter stays models.js heliModel.

The game's design, detailed: an AH-64D-like gunship. A slim body, a stepped two-seat cockpit (the gunner low in front, the
pilot behind and above), the chin cannon under the nose with the sensor turret ahead of it, engine pods on either side of the
body behind the rotor, stub wings with Hellfire racks (four missiles) and rocket pods, the tail boom, the low stabilator, the
fin with its tail rotor; the Longbow radar dome over the rotor. The Allies' blue-grey with cobalt team panels; posed
hovering, its shadow on the studio's floor. About 100 design units long, the rotor 90 across.
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit
from mathutils import Vector, Matrix
import bpy

M = kit.setup('allies')
Z0 = 18.0
H = Part('hull')
# the slim body: an angular nose, the cockpit, the narrow centre body, the tail boom
kit.loft(H, [(48.0, Z0 + 5.0, 1.6, 1.6, 1.6), (44.0, Z0 + 5.4, 4.0, 3.4, 3.6), (36.0, Z0 + 6.2, 5.0, 4.0, 4.4), (22.0, Z0 + 7.4, 5.6, 5.0, 5.0),
             (6.0, Z0 + 8.2, 6.0, 6.0, 5.6), (-8.0, Z0 + 8.6, 5.6, 5.6, 4.6), (-18.0, Z0 + 10.6, 3.4, 3.4, 2.8), (-50.0, Z0 + 12.4, 2.0, 2.0, 1.8),
             (-58.0, Z0 + 13.0, 1.8, 2.4, 1.6)], M.ARM, n=10)
# the stepped cockpit: two canopies, flat-paned (the Apache's), framed
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(42.0, 3.2, Z0 + 8.4), (34.0, 4.0, Z0 + 9.6), (34.0, 3.2, Z0 + 11.6), (39.0, 2.6, Z0 + 10.6), (30.0, 4.2, Z0 + 9.6)]], M.GLASS)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(31.0, 4.0, Z0 + 11.6), (22.0, 4.6, Z0 + 12.0), (22.0, 3.6, Z0 + 15.4), (28.0, 3.0, Z0 + 14.4), (17.0, 4.2, Z0 + 12.0), (17.0, 3.4, Z0 + 14.8)]], M.GLASS)
for (x, z) in ((34.0, Z0 + 11.0), (28.0, Z0 + 14.2), (22.0, Z0 + 15.0)): H.box((x, 0, z), (0.6, 9.4, 0.5), M.DK)
for s in (1, -1): H.box((29.0, s * 4.2, Z0 + 11.2), (16.0, 0.4, 0.4), M.DK, rx=s * 0.3)
# the sensor turret on the nose, the chin cannon below the cockpit, the ammunition bay
H.cyl((47.6, 0, Z0 + 3.4), 2.6, 3.0, M.ARM, 'Z', seg=18)
for y in (-1.3, 1.3): H.box((49.6, y, Z0 + 3.4), (1.0, 1.8, 2.4), M.GMET); H.box((50.15, y, Z0 + 3.4), (0.1, 1.4, 1.6), M.LENS)
H.cyl((34.0, 0, Z0 + 0.8), 2.2, 2.4, M.GMET, 'Z', seg=16)
H.cyl((41.0, 0, Z0 - 0.4), 0.8, 14.0, M.GUN, 'X', seg=12); H.cyl((35.0, 0, Z0 - 0.4), 1.4, 3.0, M.DK, 'X', seg=12)
H.box((24.0, 0, Z0 + 1.6), (10.0, 6.0, 3.0), M.ARM)
# the engine pods either side behind the rotor, intakes forward, the exhaust suppressors turned out
for s in (1, -1):
    kit.loft(H, [(12.0, Z0 + 11.4, 2.2, 2.2, 2.2), (9.0, Z0 + 11.4, 3.4, 3.4, 3.4), (-10.0, Z0 + 11.4, 3.4, 3.4, 3.4), (-14.0, Z0 + 11.2, 2.4, 2.6, 2.4)],
             M.ARM, n=14, F=Matrix.Translation((0, s * 8.2, 0)))
    H.cyl((12.4, s * 8.2, Z0 + 11.4), 2.0, 1.0, M.BLK, 'X', seg=16)
    H.box((-16.0, s * 9.4, Z0 + 11.6), (4.0, 3.0, 3.0), M.GMET, rz=s * 0.5); H.box((-17.6, s * 10.6, Z0 + 11.6), (0.6, 2.4, 2.4), M.BLK, rz=s * 0.5)
    H.box((0.0, s * 11.4, Z0 + 11.4), (12.0, 0.3, 2.6), M.TEAM)                                              # cowl panel (team)
    H.box((0.0, s * 5.4, Z0 + 11.0), (14.0, 3.6, 1.4), M.ARM)                                                # the pylon to the body
kit.loft(H, [(14.0, Z0 + 12.0, 2.4, 2.0, 2.0), (6.0, Z0 + 14.8, 3.4, 3.4, 2.4), (-6.0, Z0 + 14.4, 3.2, 3.2, 2.4), (-14.0, Z0 + 12.0, 2.0, 2.0, 2.0)], M.ARM, n=12)
# the stub wings with their pylons: Hellfire racks inboard (four missiles each), rocket pods outboard
for s in (1, -1):
    H.hull([(x, s * y, z) for (x, y, z) in [(6.0, 5.0, Z0 + 7.6), (-4.0, 5.0, Z0 + 7.6), (5.0, 17.0, Z0 + 7.0), (-3.0, 17.0, Z0 + 7.0)] for dz in (0,)] +
           [(x, s * y, z - 1.0) for (x, y, z) in [(6.0, 5.0, Z0 + 7.6), (-4.0, 5.0, Z0 + 7.6), (5.0, 17.0, Z0 + 7.0), (-3.0, 17.0, Z0 + 7.0)]], M.ARM)
    H.box((2.0, s * 17.4, Z0 + 6.6), (6.0, 0.8, 1.4), M.REDL if s < 0 else M.LENS)                            # wingtip lights
    y1 = s * 9.6
    H.box((1.0, y1, Z0 + 5.0), (6.0, 1.0, 2.0), M.DK); H.box((1.0, y1, Z0 + 3.6), (12.0, 4.4, 0.8), M.GMET)
    for dy in (-1.4, 1.4):
        for dz in (2.4, 0.0):
            H.cyl((2.0, y1 + dy, Z0 + dz), 0.75, 12.0, M.DRAB, 'X', seg=12); H.cyl((8.6, y1 + dy, Z0 + dz), 0.75, 1.4, M.DRAB, 'X', seg=12, r2=0.15)
            H.box((-2.6, y1 + dy, Z0 + dz + 0.8), (2.2, 0.15, 1.4), M.DRAB)
    y2 = s * 15.0
    H.box((1.0, y2, Z0 + 5.2), (5.0, 1.0, 2.0), M.DK)
    H.cyl((1.0, y2, Z0 + 1.6), 2.6, 12.0, M.ARM, 'X', seg=18); H.cyl((7.1, y2, Z0 + 1.6), 2.3, 0.3, M.BLK, 'X', seg=18)
    for k in range(6):
        a = k * math.pi / 3; H.cyl((7.3, y2 + 1.3 * math.cos(a), Z0 + 1.6 + 1.3 * math.sin(a)), 0.4, 0.4, M.DK, 'X', seg=8)
    H.cyl((1.0, y2, Z0 + 1.6), 2.7, 1.0, M.TEAM, 'X', seg=18)
# the tail: the fin (swept, its top over the boom's end), the tail rotor on its left, the low stabilator, the tail wheel
H.hull([(x, y, z) for y in (-0.8, 0.8) for (x, z) in [(-48.0, Z0 + 13.0), (-58.0, Z0 + 13.0), (-64.0, Z0 + 28.0), (-59.0, Z0 + 28.0)]], M.ARM)
H.box((-61.0, 0, Z0 + 22.0), (5.0, 1.8, 0.4), M.TEAM)
kit.tail_rotor(H, M, (-62.0, 1.8, Z0 + 25.0), 6.4, blades=4)
H.box((-58.0, 0, Z0 + 12.6), (5.0, 18.0, 0.5), M.ARM)
H.box((-52.0, 0, Z0 + 8.6), (0.8, 0.8, 4.4), M.DK); H.cyl((-52.0, 0, Z0 + 6.0), 1.4, 1.0, M.RUB, 'Y', seg=14)
# the main gear, the rotor (four blades) and the Longbow radar dome over it
for s in (1, -1):
    H.box((20.0, s * 6.6, Z0 + 1.2), (1.2, 3.4, 1.0), M.DK); H.box((20.0, s * 8.0, Z0 - 2.0), (1.2, 1.2, 6.0), M.DK)
    H.cyl((20.0, s * 8.4, Z0 - 5.0), 2.4, 1.8, M.RUB, 'Y', seg=18); H.cyl((20.0, s * 9.4, Z0 - 5.0), 1.2, 0.3, M.RIM, 'Y', seg=14)
kit.rotor(H, M, (2.0, 0, Z0 + 20.0), 44.0, 4, chord=2.6, phase=0.5)
H.cyl((2.0, 0, Z0 + 18.0), 1.2, 4.0, M.GMET, 'Z', seg=14)
H.cyl((2.0, 0, Z0 + 22.4), 1.0, 2.4, M.GMET, 'Z', seg=12)
kit.loft(H, [(-2.4, Z0 + 25.6, 3.6, 0.2, 0.2), (0.0, Z0 + 25.6, 4.4, 2.2, 1.6), (4.0, Z0 + 25.6, 4.4, 2.2, 1.6), (6.6, Z0 + 25.6, 3.4, 0.4, 0.4)], M.GREY, n=16)
hull = H.finish(0.3)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('he_star_%d' % s, faction='allies', ring=True), 'he_star', (-28.0 * RH.DU, s * 30 * RH.DU, (Z0 + 11.6) * RH.DU), (0, -s, 0), 3.8, lift=0.1)
RH.run([], prod=None)
