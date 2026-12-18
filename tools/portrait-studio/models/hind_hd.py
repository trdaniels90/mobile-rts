"""Soviet Hind gunship, HUD portrait model (Phase 2.3). Offline only: the game's Hind stays models.js hindModel.

The game's design, detailed: the double bubble cockpit (the gunner low in front, the pilot stepped up behind), a chin gun
turret, twin engines on top with their intakes forward and exhausts turned out, drooping stub wings carrying rocket pods and
missile rails at their tips, cabin windows behind the cockpit, a camouflage of the side's colours (the Soviet dark armour and
red), a five-blade main rotor, the tail boom with a swept fin, the tail rotor on its left and a stabiliser. Posed hovering
(the studio's shadow catcher takes its shadow), gear down. About 104 design units long, rotor 92 across.
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit
from mathutils import Vector, Matrix
import bpy

M = kit.setup('soviets')
CAMO = kit.camo('hind_camo', (0.1, 0.105, 0.11), (0.22, 0.01, 0.008), (0.16, 0.165, 0.16), scale=0.032, metal=0.4, rough=0.5)
Z0 = 18.0                                         # the belly's height above the ground (hovering)
H = Part('hull')
# the fuselage: nose, the cabin, the tail boom
kit.loft(H, [(50.0, Z0 + 6.0, 1.0, 1.0, 1.0), (47.0, Z0 + 6.2, 3.6, 3.4, 3.4), (40.0, Z0 + 7.0, 5.6, 5.0, 5.0), (30.0, Z0 + 8.6, 7.6, 7.0, 6.6),
             (20.0, Z0 + 10.0, 8.6, 8.6, 7.6), (2.0, Z0 + 10.2, 8.8, 9.6, 8.0), (-10.0, Z0 + 11.0, 7.6, 8.6, 6.2), (-20.0, Z0 + 13.4, 4.0, 4.0, 3.2),
             (-40.0, Z0 + 14.2, 2.8, 2.8, 2.4), (-56.0, Z0 + 15.0, 2.0, 2.2, 1.8)], CAMO, n=20)
# the double bubble: the gunner's canopy low in front, the pilot's stepped up behind, framed
kit.loft(H, [(46.0, Z0 + 8.0, 1.6, 1.2, 0.5), (42.0, Z0 + 9.6, 4.4, 3.4, 0.5), (36.0, Z0 + 10.4, 5.4, 4.6, 0.5), (32.0, Z0 + 10.6, 5.0, 3.0, 0.5)], M.GLASS, n=18)
kit.loft(H, [(31.0, Z0 + 13.0, 3.8, 1.8, 0.5), (27.0, Z0 + 14.4, 5.8, 4.4, 0.5), (21.0, Z0 + 15.4, 6.4, 5.0, 0.5), (16.0, Z0 + 15.4, 5.4, 3.2, 0.5)], M.GLASS, n=18)
for (x, z, h) in ((39.6, Z0 + 12.5, 3.0), (34.0, Z0 + 13.6, 2.6), (24.4, Z0 + 18.5, 3.0), (19.0, Z0 + 19.6, 2.4)):
    H.box((x, 0, z), (0.6, 10.6, 0.5), M.DK)
for s in (1, -1):
    H.box((37.0, s * 4.4, Z0 + 11.2), (9.0, 0.5, 0.5), M.DK, rx=s * 0.5); H.box((23.0, s * 5.6, Z0 + 16.6), (10.0, 0.5, 0.5), M.DK, rx=s * 0.5)
H.box((36.0, 0, Z0 + 15.2), (10.0, 0.6, 0.6), M.DK, ry=0.2); H.box((22.0, 0, Z0 + 20.2), (9.0, 0.6, 0.6), M.DK, ry=0.1)
# the chin turret and its gun, the sensor pods either side of the nose, the air-data probe
H.cyl((44.0, 0, Z0 + 2.6), 3.4, 3.2, M.ARM, 'Z', seg=20); H.cyl((44.0, 0, Z0 + 1.0), 3.0, 0.6, M.DK, 'Z', seg=20)
H.box((47.0, 0, Z0 + 1.4), (3.4, 3.0, 2.6), M.ARM)
for y in (-0.8, 0.8): H.cyl((52.0, y, Z0 + 1.0), 0.45, 9.0, M.GUN, 'X', seg=10)
H.cyl((56.2, 0, Z0 + 1.0), 1.1, 0.8, M.DK, 'X', seg=12)
for s in (1, -1): H.cyl((46.0, s * 3.6, Z0 + 4.6), 1.3, 4.0, M.DK, 'X', seg=14); H.cyl((48.1, s * 3.6, Z0 + 4.6), 0.9, 0.2, M.LENS, 'X', seg=14)
H.cyl((53.0, 1.6, Z0 + 7.0), 0.2, 8.0, M.STEEL, 'X', seg=6)
# the engines on top: two nacelles, intakes forward with dust guards, exhausts turned out, the gearbox fairing between
for s in (1, -1):
    kit.loft(H, [(22.0, Z0 + 20.6, 2.4, 2.4, 2.4), (18.0, Z0 + 20.6, 3.8, 3.8, 3.8), (-6.0, Z0 + 20.4, 3.8, 3.8, 3.8), (-12.0, Z0 + 19.6, 3.0, 3.0, 3.0)],
             CAMO, n=16, F=Matrix.Translation((0, s * 5.4, 0)))
    H.cyl((22.6, s * 5.4, Z0 + 20.6), 2.2, 1.4, M.BLK, 'X', seg=18); H.cyl((23.4, s * 5.4, Z0 + 20.6), 1.0, 1.8, M.GMET, 'X', seg=12)
    H.cyl((-13.0, s * 7.0, Z0 + 19.6), 2.2, 4.0, M.GMET, 'X', seg=16, F=Matrix.Translation((-13.0, s * 7.0, Z0 + 19.6)) @ Matrix.Rotation(-s * 0.6, 4, 'Z') @ Matrix.Translation((13.0, -s * 7.0, -Z0 - 19.6)))
    H.cyl((-15.0, s * 8.4, Z0 + 19.6), 1.6, 0.6, M.BLK, 'X', seg=16, F=Matrix.Translation((-15.0, s * 8.4, Z0 + 19.6)) @ Matrix.Rotation(-s * 0.6, 4, 'Z') @ Matrix.Translation((15.0, -s * 8.4, -Z0 - 19.6)))
    for x in (4.0, 12.0): H.box((x, s * 9.3, Z0 + 20.4), (6.0, 0.3, 3.0), M.DK)         # cowling panels
kit.loft(H, [(16.0, Z0 + 18.0, 3.0, 3.0, 2.0), (6.0, Z0 + 22.0, 4.0, 4.4, 3.0), (-6.0, Z0 + 21.6, 3.6, 4.0, 3.0), (-16.0, Z0 + 17.0, 2.0, 2.0, 2.0)], CAMO, n=16)
# cabin windows and the door, the tail boom's spine, the swept fin, the tail rotor on the left, the stabiliser, the tail skid
for s in (1, -1):
    for x in (2.0, 7.0, 12.0): H.box((x, s * 8.95, Z0 + 12.6), (2.6, 0.3, 2.4), M.GLASS)
    H.box((7.0, s * 9.0, Z0 + 9.0), (14.0, 0.25, 0.4), M.DK); H.box((-0.4, s * 9.0, Z0 + 10.0), (0.4, 0.25, 8.0), M.DK)
    H.box((-46.0, s * 6.0, Z0 + 14.4), (5.0, 12.0, 0.5), CAMO, rx=0.0)
H.hull([(x, y, z) for y in (-0.7, 0.7) for (x, z) in [(-50.0, Z0 + 15.0), (-58.0, Z0 + 15.0), (-64.0, Z0 + 31.0), (-59.0, Z0 + 31.0)]], CAMO)
kit.tail_rotor(H, M, (-61.6, 2.0, Z0 + 26.0), 7.2, blades=3)
H.box((-60.0, 0, Z0 + 12.0), (1.0, 1.0, 4.0), M.DK, ry=0.4)
# the stub wings, drooping, with pylons: two rocket pods each side, missile rails at the tips
WX = 4.0
for s in (1, -1):
    F = Matrix.Translation((WX, s * 8.0, Z0 + 11.0)) @ Matrix.Rotation(s * 0.22, 4, 'X')
    H.hull([tuple(F @ Vector(p)) for p in [(6.0, 0, 0.6), (-6.0, 0, 0.6), (6.0, 0, -0.6), (-6.0, 0, -0.6), (4.6, s * 14.0, 0.4), (-4.4, s * 14.0, 0.4), (4.6, s * 14.0, -0.4), (-4.4, s * 14.0, -0.4)]], CAMO)
    for k, yy in enumerate((5.4, 10.4)):
        H.box((0, s * yy, -1.8), (6.0, 0.8, 2.4), M.DK, F=F)
        H.cyl((1.0, s * yy, -5.0), 2.6, 11.0, M.ARM, 'X', seg=18, F=F)
        H.cyl((6.6, s * yy, -5.0), 2.3, 0.4, M.BLK, 'X', seg=18, F=F)
        for k2 in range(6):
            a = k2 * math.pi / 3; H.cyl((6.8, s * yy + 1.3 * math.cos(a), -5.0 + 1.3 * math.sin(a)), 0.4, 0.4, M.DK, 'X', seg=8, F=F)
        H.cyl((6.85, s * yy, -5.0), 0.4, 0.4, M.DK, 'X', seg=8, F=F)
        H.cyl((1.0, s * yy, -5.0), 2.7, 1.0, M.TEAM, 'X', seg=18, F=F)
    H.hull([tuple(F @ Vector(p)) for p in [(5.0, s * 14.2, 2.0), (-5.0, s * 14.2, 2.0), (5.0, s * 14.8, -6.0), (-5.0, s * 14.8, -6.0)]] +
           [tuple(F @ Vector(p)) for p in [(5.0, s * 15.2, 2.0), (-5.0, s * 15.2, 2.0), (5.0, s * 15.8, -6.0), (-5.0, s * 15.8, -6.0)]], CAMO)   # the tip's end plate
    for z in (0.0, -4.0):
        H.cyl((2.0, s * 17.0, z), 0.9, 12.0, M.DRAB, 'X', seg=12, F=F); H.cyl((8.4, s * 17.0, z), 0.9, 1.2, M.DRAB, 'X', seg=12, F=F, r2=0.1)
        H.box((-3.0, s * 17.0, z + 1.0), (3.0, 0.2, 2.0), M.DRAB, F=F)
# the gear, down: a nose wheel pair and the main wheels on struts
H.box((36.0, 0, Z0 - 1.0), (1.2, 1.2, 4.0), M.DK); H.cyl((36.0, 0, Z0 - 4.0), 2.0, 2.4, M.RUB, 'Y', seg=18)
for s in (1, -1):
    H.box((-2.0, s * 10.0, Z0 + 0.4), (1.4, 5.0, 1.0), M.DK); H.box((-2.0, s * 12.0, Z0 - 2.0), (1.2, 1.2, 5.0), M.DK)
    H.cyl((-2.0, s * 12.6, Z0 - 5.0), 2.8, 2.2, M.RUB, 'Y', seg=20); H.cyl((-2.0, s * 13.8, Z0 - 5.0), 1.4, 0.3, M.RIM, 'Y', seg=14)
H.cyl((10.0, -9.1, Z0 + 6.0), 0.8, 0.2, M.REDL, 'Y', seg=10); H.cyl((10.0, 9.1, Z0 + 6.0), 0.8, 0.2, M.LENS, 'Y', seg=10)   # nav lights
# the rotor: five blades
kit.rotor(H, M, (1.0, 0, Z0 + 26.4), 46.0, 5, chord=3.0, phase=0.35)
H.cyl((1.0, 0, Z0 + 24.0), 1.3, 3.0, M.GMET, 'Z', seg=14)
hull = H.finish(0.3)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('hind_star_%d' % s), 'hind_star', (-30.0 * RH.DU, s * 30 * RH.DU, (Z0 + 14.0) * RH.DU), (0, -s, 0), 4.6, lift=0.12)
RH.run([], prod=None)
