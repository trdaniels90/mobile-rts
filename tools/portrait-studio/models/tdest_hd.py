"""Allied Tank Destroyer, HUD portrait model (Phase 2.4 quality pass). Offline only: the game's Tank Destroyer stays models.js
tdHull/tdTurret.

The game's design, detailed: a low tracked hull carrying a FIXED, sloped armoured casemate with a long high-velocity gun and
no turret (the whole vehicle turns to aim). The casemate's front and sides lean in as it rises to a flat roof; a commander's
cupola, a sight block, a heavy gun mantlet, the long gun thicker at the breech end with a muzzle brake; an aerial at the
back; the engine deck at the rear, track guards and side skirts, lights at the front. 88 x 60 design units (data.js 22 x 15).
Phase 2.4: the casemate built of thick welded plates (bolted appliqué on the front and cheeks, weld beads on the joints),
a cast mantlet with a bolted collar, a cupola ringed with vision blocks, an armoured gunner's sight with its lens and wiper,
smoke dischargers, ventilator domes; the hull's glacis in two layers with a travel lock, segmented bolted skirts with rubber
flaps, tow cables, a spare-link rack, grilles in raised frames, exhausts with heat staining, mud on the running gear.
The Allies' finish: the approved Light Tank's blue-grey armour, cobalt team panels.
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit, dkit
from dkit import slab, strut, tube, sloft, band
from mathutils import Vector, Matrix
import bpy

M = kit.setup('allies')
RH.MATS.append(pbr('mud_k', (0.075, 0.058, 0.038), 0.0, 0.9, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2.4, ao=ST['ao'], panel=0.2)); MUD = len(RH.MATS) - 1
H = Part('hull')
DECK, YS, BOT = 17.0, 25.0, 9.0
XR, XG, XN = -42.0, 26.0, 44.0                   # the rear plate, the glacis's top edge, the nose
gz = lambda x: DECK - (x - XG) * (DECK - 9.0) / (XN - XG)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(XR, YS - 6.0, BOT), (XR, YS - 6.0, DECK - 0.6), (XR + 0.6, YS - 7.0, DECK), (XG, YS - 7.0, DECK),
                                                       (XN, YS - 7.0, 9.0), (XN - 2.0, YS - 7.0, 5.0), (XR, YS - 7.0, 5.0)]], M.ARM)
GA_ = math.atan2(DECK - 9.0, XN - XG); GF = Matrix.Translation((XG, 0, DECK)) @ Matrix.Rotation(GA_, 4, 'Y')
L_ = math.hypot(XN - XG, DECK - 9.0)
# the glacis in two layers: a full plate and a bolted appliqué over its middle, the centre seam, spare links, the driver's hatch
H.box((L_ / 2, 0, 0.4), (L_ - 0.6, 2 * (YS - 7.0) - 1.0, 0.8), M.ARM, F=GF)
dkit.plate(H, M, (L_ * 0.45, 0, 1.25), (L_ * 0.62, 22.0, 0.9), M.ARM, F=GF, nb=(5, 4), br=0.3)
H.box((L_ * 0.45, 0, 1.75), (L_ * 0.62, 0.3, 0.12), M.BLK, F=GF)
for y in (-13.5, -9.5, 9.5, 13.5): H.box((L_ * 0.76, y, 1.2), (2.2, 3.2, 0.9), M.TRACK, F=GF); H.box((L_ * 0.76, y, 1.7), (0.6, 2.6, 0.4), M.STEEL, F=GF)
H.box((L_ * 0.76, 0, 1.0), (0.8, 30.0, 0.6), M.DK, F=GF)                                                      # their rack bar
kit.hatch(H, M, (XG + 2.6, 9.4, gz(XG + 2.6) + 0.2), 2.6)
kit.periscope(H, M, (XG + 0.2, 14.0, DECK - 0.4), 0.0, 2.0)
# the travel lock: a folded crutch on the glacis that clamps the long gun on the move
for s in (1, -1): strut(H, (XG + 7.0, s * 2.6, gz(XG + 7.0) + 1.2), (XG + 1.0, s * 2.6, gz(XG + 1.0) + 4.4), 0.45, M.GMET)
H.box((XG + 1.0, 0, gz(XG + 1.0) + 4.6), (1.4, 6.4, 1.2), M.GMET); H.cyl((XG + 7.0, 0, gz(XG + 7.0) + 1.2), 0.7, 6.6, M.DK, 'Y', seg=12)
# track guards, segmented bolted skirts (team) with rubber flaps, lights with guards, tow cables, mud
for s in (1, -1):
    H.box(((XR + XN) / 2 - 1.0, s * (YS - 2.8), DECK - 1.4), (XN - XR - 2.0, 9.2, 0.8), M.ARM)
    for k in range(5):
        x0 = XR + 3.0 + k * 16.8
        H.box((x0 + 8.0, s * (YS + 1.6), DECK - 3.4), (16.2, 0.7, 4.6), M.TEAM)
        dkit.bolt_line(H, M, (x0 + 0.8, s * (YS + 2.0), DECK - 1.7), (x0 + 15.2, s * (YS + 2.0), DECK - 1.7), 5, 'Y', r=0.3)
        H.box((x0 + 8.0, s * (YS + 1.5), DECK - 6.2), (16.0, 0.4, 1.2), M.RUB)
        H.box((x0 + 8.0 + (k % 2) * 2.0, s * (YS + 2.0), DECK - 5.4), (9.0 - k, 0.15, 1.0 + (k % 3) * 0.4), MUD)   # mud splashes
    H.box((XN - 3.0, s * (YS - 2.8), DECK - 4.0), (0.6, 9.0, 5.0), M.RUB); H.box((XR + 1.2, s * (YS - 2.8), DECK - 4.0), (0.6, 9.0, 5.0), M.RUB)
    kit.lamp(H, M, (XN - 4.0, s * 14.0, gz(XN - 4.0) + 1.6), 1, r=1.1)
    for dy in (-1.4, 1.4): H.box((XN - 3.0, s * 14.0 + dy, gz(XN - 4.0) + 1.8), (0.3, 0.3, 3.2), M.DK)          # the lamp's guard bars
    H.box((XN - 3.2, s * 14.0, gz(XN - 4.0) + 3.4), (1.4, 3.2, 0.3), M.DK)
    H.box((XN - 5.4, s * 18.4, gz(XN - 5.4) + 1.2), (1.2, 1.6, 0.9), M.AMBER)                                    # side marker
    tube(H, [(XN - 6.0, s * (YS - 0.4), DECK - 0.6), (XR + 14.0, s * (YS - 0.4), DECK - 0.6)], 0.42, M.GMET, seg=8)  # tow cable
    for x in (XN - 6.0, XR + 14.0): H.cyl((x, s * (YS - 0.4), DECK - 0.6), 0.9, 0.8, M.STEEL, 'X', seg=10)      # its eyes
    for x in (12.0, -12.0): H.box((x, s * (YS - 0.4), DECK - 0.3), (0.6, 1.2, 1.0), M.PARK)                       # clamps
    H.box((XN - 2.0, s * (YS - 2.8), DECK - 1.0), (3.0, 9.0, 0.25), MUD)
H.box((XN - 0.4, 0, 7.6), (1.4, 22.0, 3.0), M.DK)                                                             # tow bar
for s in (1, -1): H.cyl((XN + 0.6, s * 9.0, 6.4), 1.0, 2.2, M.DK, 'Y', seg=10); H.cyl((XN + 0.9, s * 9.0, 6.4), 0.5, 2.6, M.STEEL, 'Y', seg=8)
# the rear: two grilles in raised frames with hinges, fuel caps, exhausts with heat staining, the stowage bin, the pioneer beam
for y in (-7.0, 7.0):
    H.box((-33.0, y, DECK + 0.4), (13.0, 12.0, 0.8), M.ARM)
    kit.grille(H, M, (-33.0, y, DECK + 0.85), 10.6, 9.6, n=8, along='X')
    for x in (-38.0, -28.0): H.box((x, y + 6.2, DECK + 1.0), (1.4, 0.5, 0.6), M.DK)
for y in (-19.0, 19.0): H.cyl((-24.0, y, DECK + 0.2), 1.2, 0.6, M.GMET, 'Z', seg=14); H.box((-24.0, y, DECK + 0.6), (1.4, 0.4, 0.3), M.DK)
for s in (1, -1):
    H.box((XR - 0.6, s * 10.0, 12.0), (1.4, 5.0, 3.4), M.GMET)
    for k in range(3): H.box((XR - 1.4, s * 10.0, 10.9 + k * 1.1), (0.2, 4.4, 0.4), M.BLK)
    H.box((XR - 0.9, s * 10.0, 14.4), (0.4, 5.6, 1.6), M.RUST)
    H.box((XR - 0.3, s * 15.0, 15.0), (0.6, 2.4, 1.4), M.REDL)
    H.cyl((XR - 0.5, s * 6.0, 7.4), 1.0, 1.6, M.DK, 'X', seg=10)
kit.toolbox(H, M, (-26.0, YS - 2.8, DECK + 1.2), (18.0, 6.6, 3.2), M.TEAM)
H.cyl((10.0, -(YS - 2.8), DECK + 1.0), 1.2, 22.0, M.WOOD, 'X', seg=12)
for x in (2.0, 18.0): H.box((x, -(YS - 2.8), DECK + 1.0), (0.8, 3.4, 2.8), M.PARK)
for x in (-6.0, -2.0): kit.jerry(H, M, (x, -(YS - 2.8), DECK + 2.8))
kit.tracks(H, M, [-30.0 + i * 11.4 for i in range(6)], 4.2, [(-37.6, 7.4, 3.4), (37.6, 8.0, 3.6)], yt=20.6, tw=8.6, rollers=(-22.0, 0.0, 22.0), roller_z=12.6, wheel_face=24.6, spokes=6)
for s in (1, -1):                                                                                             # mud on the lower run
    H.box((0.0, s * 20.6, 0.6), (64.0, 8.8, 0.5), MUD)
    for x in (-37.6, 37.6): H.cyl((x, s * 25.6, 7.6), 2.0, 0.3, MUD, 'Y', seg=16)
hull = H.finish(0.5)

# ---- the casemate: a core, thick welded plates on every face, appliqué and fittings -------------------------------------------
T = Part('turret')
def ring(z, f, b, w): return [(f, -w, z), (f, w, z), (b, -w, z), (b, w, z)]
T.hull(ring(0.0, 20.0, -26.0, 22.0) + ring(16.0, 8.0, -24.0, 16.0), M.ARM)
slab(T, [(20.6, -22.6, 0.0), (20.6, 22.6, 0.0), (8.4, 16.6, 16.4), (8.4, -16.6, 16.4)], 1.0, M.ARM)          # the front plate, overlapping
for s in (1, -1):
    q = [(19.6, s * 22.0, 0.0), (-26.0, s * 22.0, 0.0), (-24.0, s * 16.0, 16.0), (8.2, s * 16.0, 16.0)]
    slab(T, q if s > 0 else [q[1], q[0], q[3], q[2]], 0.8, M.ARM)                                            # side plates
    # the cheek appliqué (team): a bolted plate over the side plate
    wz = lambda z: 22.0 - z * 6.0 / 16.0
    cq = [(13.0, s * (wz(2.5) + 0.8), 2.5), (-17.0, s * (wz(2.5) + 0.8), 2.5), (-17.0, s * (wz(12.5) + 0.8), 12.5), (5.4, s * (wz(12.5) + 0.8), 12.5)]
    slab(T, cq if s > 0 else [cq[1], cq[0], cq[3], cq[2]], 0.6, M.TEAM)
    for (x, z) in [(-15.6, 3.6), (-15.6, 11.4), (-6.0, 3.6), (-6.0, 11.4), (4.0, 3.6), (4.0, 11.4), (11.4, 3.6)]:
        T.cyl((x, s * (wz(z) + 1.55), z), 0.4, 0.5, M.DK, 'Y', seg=8, F=Matrix.Translation((x, s * (wz(z) + 1.55), z)) @ Matrix.Rotation(s * 0.36, 4, 'X') @ Matrix.Translation((-x, -s * (wz(z) + 1.55), -z)))
    # weld beads along the front plate's side joints and the roof edge
    dkit.weld(T, M, (20.2, s * 22.4, 0.4), (8.4, s * 16.6, 16.2), r=0.32, step=0.7, mi=M.ARM)
    dkit.weld(T, M, (7.6, s * 16.5, 16.6), (-23.6, s * 16.5, 16.6), r=0.28, step=0.8, mi=M.ARM)
    T.box((-10.0, s * 19.6, 12.6), (12.0, 1.8, 2.2), M.DRAB, rx=s * 0.36)                                     # stowage on the sides
    for x in (-15.0, -5.0): T.box((x, s * 20.4, 12.6), (0.5, 0.4, 2.6), M.STRAP, rx=s * 0.36)
    dkit.smoke_rack(T, M, (5.0, s * 14.0, 16.6), s * 0.6, n=3)                                               # smoke dischargers
# the front: the mantlet's bolted collar on the front plate
FF = Matrix.Translation((16.4, 0, 6.6)) @ Matrix.Rotation(-math.atan2(12.0, 16.0) + math.pi / 2, 4, 'Y')
T.box((0, 0, 0.0), (12.0, 16.0, 1.2), M.ARM, F=FF)
for (dy, dz) in [(-7.0, -5.0), (7.0, -5.0), (-7.0, 5.0), (7.0, 5.0), (-7.0, 0.0), (7.0, 0.0), (0.0, -5.6), (0.0, 5.6)]:
    T.cyl((dz, dy, 0.8), 0.45, 0.6, M.DK, 'Z', seg=8, F=FF)
# the front plate's appliqué either side of the mantlet (bolted), a seam across its foot, spare links hung at its top corners
_d = Vector((-12.2, 0, 16.4)).normalized(); _n = Vector((16.4, 0, 12.2)).normalized()
fp = lambda u, v, w=0.0: tuple(Vector((20.6, 0, 0)) + _d * u + Vector((0, v, 0)) + _n * (1.0 + w))
for s in (1, -1):
    q = [fp(2.6, s * 9.2), fp(2.6, s * 16.6), fp(15.4, s * 14.0), fp(15.4, s * 9.2)]
    slab(T, q if s < 0 else [q[1], q[0], q[3], q[2]], 0.9, M.ARM)
    for (u, v) in ((3.6, 10.2), (3.6, 15.2), (9.0, 10.2), (9.0, 14.6), (14.4, 10.2), (14.4, 13.6)):
        T.cyl(fp(u, s * v, 1.0), 0.42, 0.5, M.DK, 'Y', seg=8, F=Matrix.Translation(fp(u, s * v, 1.0)) @ Matrix.Rotation(-math.atan2(12.2, 16.4), 4, 'Y') @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation(tuple(-Vector(fp(u, s * v, 1.0)))))
    for k in range(2):
        c = fp(17.6, s * (9.0 + k * 3.4), 0.5)
        T.box(c, (1.0, 3.0, 2.4), M.TRACK, ry=-math.atan2(12.2, 16.4) + math.pi / 2)
        T.box(tuple(Vector(c) + _n * 0.6), (0.4, 2.4, 0.6), M.STEEL, ry=-math.atan2(12.2, 16.4) + math.pi / 2)
    T.box(fp(18.8, s * 10.7, 0.3), (0.6, 7.6, 0.6), M.DK)
q = [fp(1.2, -20.0), fp(1.2, 20.0), fp(1.6, 20.0), fp(1.6, -20.0)]
slab(T, q, 0.12, M.BLK)
# the roof: an inset plate with seams, the cupola ringed with vision blocks, the loader's hatch, the gunner's sight, vents
T.box((-8.0, 0, 16.75), (29.0, 30.0, 0.3), M.ARM)
for x in (-1.0, -15.0): T.box((x, 0, 16.95), (0.3, 30.0, 0.15), M.BLK)
CX, CY = -12.0, 7.0
T.cyl((CX, CY, 17.6), 4.6, 1.8, M.ARM, 'Z', seg=32); T.cyl((CX, CY, 18.6), 4.9, 0.3, M.DK, 'Z', seg=32)
for k in range(7):
    a = k * 2 * math.pi / 7 + 0.3
    T.box((CX + 4.55 * math.cos(a), CY + 4.55 * math.sin(a), 17.7), (0.4, 1.6, 0.9), M.GLASS, rz=a)
kit.hatch(T, M, (CX, CY, 18.3), 3.6, M.ARM)
T.box((CX - 3.6, CY, 19.6), (0.8, 3.0, 0.8), M.DK)                                                          # the hatch's hinge block
kit.hatch(T, M, (-14.0, -8.0, 16.7), 3.0, M.ARM)
kit.periscope(T, M, (-9.6, -8.0, 16.7), 0.0, 2.0)
T.box((1.0, -8.6, 18.2), (5.2, 4.4, 3.0), M.ARM); T.box((1.0, -8.6, 19.8), (5.6, 4.8, 0.4), M.DK)          # the sight's armoured hood
T.box((3.7, -8.6, 18.0), (0.3, 3.2, 1.8), M.LENS); T.box((3.9, -8.6, 19.2), (0.3, 3.4, 0.3), M.DK)          # lens, wiper
for (x, y) in ((-20.0, -1.0), (-4.0, 1.0)):
    T.cyl((x, y, 17.2), 2.0, 0.8, M.GMET, 'Z', seg=20); T.cyl((x, y, 17.8), 1.4, 0.6, M.ARM, 'Z', seg=20, r2=0.9)   # ventilator domes
kit.aerial(T, M, (-22.0, 13.0, 16.6), 20.0)
T.box((-26.6, 0, 7.0), (1.2, 40.0, 14.0), M.TEAMD)                                                            # rear plate
kit.toolbox(T, M, (-28.4, 0, 9.0), (3.0, 26.0, 6.0), M.ARM)                                                   # the bustle stowage bin
for y in (-8.0, 8.0): T.box((-30.0, y, 9.0), (0.3, 0.6, 6.4), M.STRAP)
turret = T.finish(0.45)

GA = (16.0, 0.0, 7.6)
B = Part('barrel')
MANT = [(-1.5, 0.0, 6.6, 6.0, 6.0, 2.6), (3.0, 0.0, 6.4, 5.6, 5.6, 2.4), (6.0, 0.0, 5.2, 4.6, 4.6, 2.2), (8.6, 0.0, 3.6, 3.6, 3.6, 2.0)]
sloft(B, MANT, M.ARM, n=36, sub=4)                                                                            # the cast mantlet
band(B, MANT, 2.4, 0.3, M.DK, grow=0.05, n=36)
for s in (1, -1): B.box((3.0, s * 5.6, 3.2), (2.6, 1.6, 1.2), M.ARM)                                          # lifting lugs
B.box((4.6, 4.4, 2.4), (2.2, 1.4, 1.6), M.GMET); B.box((5.8, 4.4, 2.4), (0.2, 1.0, 1.0), M.LENS)              # the coaxial sight
B.cyl((12.0, 0, 0), 3.0, 9.0, M.GMET, 'X', seg=28)                                                            # the breech end, thicker
B.cyl((17.0, 0, 0), 3.3, 1.2, M.DK, 'X', seg=28)
B.cyl((42.0, 0, 0), 2.0, 50.0, M.GUN, 'X', seg=28)                                                            # the long gun
B.cyl((28.0, 0, 0), 2.6, 7.0, M.GMET, 'X', seg=28); B.cyl((24.6, 0, 0), 2.4, 0.6, M.DK, 'X', seg=28, r2=2.0)   # the bore evacuator
B.cyl((31.6, 0, 0), 2.4, 0.6, M.DK, 'X', seg=28, r2=2.0)
for x in (40.0, 52.0): B.cyl((x, 0, 0), 2.2, 0.5, M.DK, 'X', seg=24)                                          # sleeve joints
B.box((69.4, 0, 0), (5.6, 5.6, 3.8), M.GMET)                                                                  # the double-baffle muzzle brake
for x in (68.0, 70.8):
    for s in (1, -1): B.box((x, s * 2.9, 0), (1.4, 0.3, 2.6), M.BLK)
B.box((69.4, 0, 1.95), (5.4, 4.0, 0.1), M.DK)
B.cyl((72.4, 0, 0), 1.4, 0.8, M.GMET, 'X', seg=20); B.cyl((72.85, 0, 0), 0.9, 0.2, M.BLK, 'X', seg=16)
barrel = B.finish(0.3)
RH.rig([hull], [turret], [barrel], turret_at=(-4.0, 0.0, DECK), gun_at=GA)
for s in (1, -1): kit.decal_on([turret], kit.star_image('td_star_%d' % s, faction='allies', ring=True), 'td_star', (-12.0 * RH.DU, s * 40 * RH.DU, (DECK + 7.0) * RH.DU), (0, -s, 0), 5.4, lift=0.15)
RH.run([], prod=None)
