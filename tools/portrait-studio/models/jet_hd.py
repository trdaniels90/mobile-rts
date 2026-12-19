"""Allied Strike Jet, HUD portrait model (Phase 2.6). Offline only: the game's jet stays models.js jetModel (mig = false).

The game's design, detailed: a grey twin-engined strike fighter (a general nod to the heavy Western two-seat strike fighter,
an original Red Horizon design). A long pointed radome, a two-seat bubble canopy (pilot and weapons officer), boxy raked
intakes beside the cockpit with splitter plates, a broad flat centre body over the two engines, big clipped-delta wings with
flaps and ailerons, stabilators on the tail booms, twin fins canted out in the side's colour, two turkey-feather nozzles.
Its weapons as data.js gives them: two ground-attack missiles and two air-to-air missiles under the wings, the cannon in the
left wing root. Posed in level flight, gear up, its shadow on the studio's floor. About 120 design units long, span 78.
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit, dkit
from dkit import sloft, band, strut, tube, section, patch, seam_line, rivets, wing, wing_line, nozzle, missile_hd
from mathutils import Vector, Matrix
import bpy

M = kit.setup('allies')
def _add(name, *a, **k):
    RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1
# the airframe: the game's blue-grey (the side's blue mixed into air-superiority grey), a darker second grey for the lower
# surfaces and panels, a matte anti-glare, soot and heat for the engines, a green navigation light
RH.MATS[0] = pbr('jet_arm', (0.112, 0.138, 0.188), ST['metal'] - 0.3, ST['rough'] + 0.18, brushed=0, edge=ST['edge'] * 0.9, dark=ST['dark'],
                 mottle=ST['mottle'] * 1.1, grain=ST['grain'], ao=ST['ao'], panel=0.14, grad=ST['grad'], bump=ST['bump'] * 0.5, wear=ST['wear'] * 0.55)
M.ARM2 = _add('jet_arm2', (0.075, 0.092, 0.125), ST['metal'] - 0.3, ST['rough'] + 0.2, edge=ST['edge'] * 0.85, dark=ST['dark'], mottle=ST['mottle'] * 1.3,
              grain=ST['grain'] * 1.1, ao=ST['ao'], panel=0.12, grad=ST['grad'], wear=ST['wear'] * 0.5)
M.MATT = _add('jet_matt', (0.03, 0.033, 0.04), 0.1, 0.82, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 1.2, grain=ST['grain'], ao=ST['ao'])
M.SOOT = _add('jet_soot', (0.03, 0.024, 0.02), 0.35, 0.72, edge=ST['edge'] * 0.3, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2, ao=ST['ao'])
M.HEAT = _add('jet_heat', (0.11, 0.085, 0.07), 0.8, 0.4, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 2.0, grain=ST['grain'], ao=ST['ao'] * 0.8)
M.GRNL = _add('jet_greenl', (0.03, 0.6, 0.12), 0.0, 0.3, ao=0, emit=(0.05, 0.85, 0.2))
M.HELM = _add('jet_helmet', (0.2, 0.2, 0.19), 0.05, 0.45, edge=ST['edge'] * 0.4, ao=ST['ao'])
Z0 = 24.0                                   # the centreline's height above the floor
H = Part('hull')
T = lambda *a: Matrix.Translation(a)
SIDE = lambda sg, a0, a1: (a0, a1) if sg > 0 else (math.pi - a1, math.pi - a0)

# ---- the fuselage: the radome, the forward fuselage under the canopy, the spine between the engines ---------------------
BODY = [(61.0, Z0 + 0.4, 0.25, 0.25, 0.25, 2.0), (57.0, Z0 + 0.5, 1.7, 1.7, 1.7, 2.0), (51.0, Z0 + 0.7, 2.9, 2.9, 2.8, 2.1), (45.0, Z0 + 0.9, 3.7, 3.7, 3.5, 2.3),
        (37.0, Z0 + 1.1, 4.3, 4.2, 3.9, 2.7), (28.0, Z0 + 1.3, 4.7, 4.4, 4.3, 3.0), (18.0, Z0 + 1.3, 5.1, 4.6, 4.5, 3.2), (6.0, Z0 + 1.1, 5.4, 4.6, 4.3, 3.4),
        (-12.0, Z0 + 1.0, 5.0, 4.0, 3.9, 3.4), (-30.0, Z0 + 0.9, 4.2, 3.4, 3.4, 3.0), (-44.0, Z0 + 0.6, 2.6, 2.6, 2.6, 2.6), (-50.0, Z0 + 0.6, 1.4, 1.4, 1.4, 2.2)]
sloft(H, BODY, M.ARM, n=44, sub=6)
band(H, BODY, 45.0, 0.35, M.DK, grow=0.05, n=44)                                                          # the radome joint
patch(H, BODY, 45.2, 57.5, 0.0, 2 * math.pi, M.ARM2, grow=0.03, t=0.08, nx=10, na=40)                    # the radome, a second tone
for x in (38.5, 12.0, -6.0, -24.0, -38.0): band(H, BODY, x, 0.3, M.DK, grow=0.04, n=44)
for ang in (0.2, math.pi - 0.2, -0.45, math.pi + 0.45): seam_line(H, M, BODY, 44.0, 8.0, ang, n=20)
for ang in (0.05, math.pi - 0.05): rivets(H, M, BODY, 43.0, 10.0, ang, 22)
patch(H, BODY, 36.6, 44.0, 0.9, math.pi - 0.9, M.MATT, grow=0.03, t=0.1, nx=6, na=6)                    # anti-glare ahead of the windscreen
for sg in (1, -1):
    patch(H, BODY, 43.6, 38.6, *SIDE(sg, -0.4, 0.4), M.ARM2, grow=0.04, t=0.12, nx=4, na=4)                # the avionics bay door
    patch(H, BODY, 37.0, 30.0, *SIDE(sg, -0.75, -0.2), M.ARM2, grow=0.04, t=0.12, nx=4, na=3)              # the boarding step door
    strut(H, (54.0, sg * 1.2, Z0 + 1.6), (64.0, sg * 1.0, Z0 + 1.6), 0.12, M.STEEL, seg=6)                  # pitot probes
    H.box((50.0, sg * 2.9, Z0 + 0.4), (1.0, 0.5, 0.2), M.DK, rx=sg * 0.3)                                  # angle-of-attack vane
    H.box((40.0, sg * 4.2, Z0 - 1.0), (6.0, 0.15, 0.5), M.GREY)                                            # formation light strip
# the radome tip, the IFF blades on the nose
H.cyl((60.4, 0, Z0 + 0.4), 0.45, 1.4, M.GMET, 'X', seg=12, r2=0.1)
for (x, z) in ((47.0, -3.6), (33.0, 5.4)): H.hull([(x, -0.12, Z0 + z), (x, 0.12, Z0 + z), (x - 2.2, -0.12, Z0 + z), (x - 2.2, 0.12, Z0 + z),
                                                   (x - 1.4, -0.1, Z0 + z + (0.9 if z > 0 else -0.9)), (x - 2.2, 0.1, Z0 + z + (0.9 if z > 0 else -0.9))], M.DK)

# ---- the centre body: broad and flat between the intakes and over the engines; the nacelles under it -------------------
CB = [(22.0, Z0 - 0.2, 6.0, 2.0, 2.4, 4.0), (14.0, Z0 - 0.4, 10.6, 2.6, 3.4, 4.5), (-8.0, Z0 - 0.4, 11.2, 2.8, 3.8, 4.5), (-30.0, Z0 - 0.4, 10.4, 2.6, 3.6, 4.5),
      (-42.0, Z0 - 0.4, 9.4, 2.4, 3.4, 4.0), (-47.0, Z0 - 0.4, 7.0, 2.0, 3.0, 3.4)]
sloft(H, CB, M.ARM, n=44, sub=5)
for x in (2.0, -20.0, -36.0): band(H, CB, x, 0.3, M.DK, grow=0.04, n=44)
for ang in (0.9, math.pi - 0.9): seam_line(H, M, CB, 18.0, -44.0, ang, n=24)
NAC = [(10.0, Z0 - 2.0, 3.2, 3.2, 3.6, 2.2), (0.0, Z0 - 2.0, 4.2, 4.2, 4.4, 2.3), (-30.0, Z0 - 1.8, 4.3, 4.3, 4.3, 2.2), (-47.0, Z0 - 1.4, 4.0, 4.0, 4.0, 2.0), (-50.0, Z0 - 1.3, 3.95, 3.95, 3.95, 2.0)]
for sg in (1, -1):
    F = T(0, sg * 5.0, 0)
    sloft(H, NAC, M.ARM2, n=36, sub=4, F=F)
    for x in (-14.0, -34.0, -43.0): band(H, NAC, x, 0.3, M.DK, grow=0.04, n=36, F=F)
    patch(H, NAC, -36.0, -49.6, 0.0, 2 * math.pi, M.HEAT, grow=0.03, t=0.1, nx=6, na=32, F=F)                # the hot section: bare titanium
    for x in (-38.0, -41.0, -44.0, -47.0): band(H, NAC, x, 0.25, M.SOOT, grow=0.12, n=36, F=F)
    rivets(H, M, NAC, -36.4, -49.4, *SIDE(sg, -0.3, -0.3)[:1], 12, F=F)
    nozzle(H, M, (-50.0, sg * 5.0, Z0 - 1.3), 3.7, 4.6, n=16)
# the speed brake on the spine behind the canopy, its hinge and actuator
patch(H, BODY, 6.0, -6.0, 1.05, math.pi - 1.05, M.ARM2, grow=0.06, t=0.18, nx=6, na=6)
H.box((-6.2, 0, Z0 + 5.5), (0.6, 4.2, 0.3), M.DK)
H.box((-12.0, 0, Z0 + 5.15), (1.2, 0.5, 0.5), M.REDL)                                                    # the anti-collision light
for (x, h) in ((-16.0, 2.0), (-26.0, 1.4)):                                                              # blade aerials on the spine
    H.hull([(x, -0.12, Z0 + 4.9), (x, 0.12, Z0 + 4.9), (x - 2.0, -0.12, Z0 + 4.9), (x - 2.0, 0.12, Z0 + 4.9), (x - 1.6, -0.1, Z0 + 4.9 + h), (x - 2.0, 0.1, Z0 + 4.9 + h)], M.DK)

# ---- the intakes: boxy, raked, beside the cockpit; splitter plates; the ramp's hinge; the opening dark inside -------------
for sg in (1, -1):
    yi, yo = sg * 5.9, sg * 12.2
    ft, fb, zt, zb = 24.0, 19.6, Z0 + 3.2, Z0 - 4.4
    pts = [(ft, yi, zt), (ft, yo, zt), (fb, yi, zb), (fb, yo - sg * 0.9, zb), (-6.0, yi, Z0 + 2.4), (-6.0, sg * 11.0, Z0 + 2.2), (-6.0, yi, Z0 - 3.4), (-6.0, sg * 10.4, Z0 - 3.0)]
    H.hull(pts, M.ARM)
    # the opening: a dark slab set into the raked face, a lip round it
    fa, fb_ = Vector((ft, 0, zt)), Vector((fb, 0, zb)); n = Vector((zt - zb, 0, -(ft - fb))).normalized()   # (the face's outward normal)
    ins = lambda f, y, d: tuple(Vector((f.x, y, f.z)) + n * d)
    a2 = fa.lerp(fb_, 0.08); b2 = fa.lerp(fb_, 0.92)
    H.hull([ins(a2, yi + sg * 0.6, 0.06), ins(a2, yo - sg * 0.6, 0.06), ins(b2, yi + sg * 0.6, 0.06), ins(b2, yo - sg * 0.6, 0.06),
            ins(a2, yi + sg * 0.6, -1.2), ins(a2, yo - sg * 0.6, -1.2), ins(b2, yi + sg * 0.6, -1.2), ins(b2, yo - sg * 0.6, -1.2)], M.BLK)
    H.hull([ins(fa.lerp(fb_, 0.1), yi + sg * 1.0, 0.1), ins(fa.lerp(fb_, 0.1), yo - sg * 1.0, 0.1), ins(fa.lerp(fb_, 0.3), yi + sg * 1.0, 0.1),
            ins(fa.lerp(fb_, 0.3), yo - sg * 1.0, 0.1), ins(fa.lerp(fb_, 0.12), yi + sg * 1.0, -0.6), ins(fa.lerp(fb_, 0.12), yo - sg * 1.0, -0.6)], M.GMET)   # the ramp
    for (pa, pb) in (((ft, yi, zt), (fb, yi, zb)), ((ft, yo, zt), (fb, yo, zb)), ((ft, yi, zt), (ft, yo, zt)), ((fb, yi, zb), (fb, yo, zb))):
        strut(H, pa, pb, 0.28, M.GMET, seg=8)                                                           # the lip
    H.hull([(26.0, sg * 5.3, Z0 + 2.6), (26.0, sg * 5.6, Z0 + 2.6), (21.4, sg * 5.3, Z0 - 3.8), (21.4, sg * 5.6, Z0 - 3.8),
            (12.0, sg * 5.3, Z0 + 2.8), (12.0, sg * 5.6, Z0 + 2.8), (12.0, sg * 5.3, Z0 - 4.0), (12.0, sg * 5.6, Z0 - 4.0)], M.GMET)   # splitter plate
    # panel joints and the ramp hinge on the intake's top and side; the bleed-air louvres; a stencil-free warning panel
    yo_ = lambda x: sg * (11.0 + 1.2 * (x + 6.0) / 27.3)                                                    # (the outer face's y at x)
    for x in (16.0, 6.0, -2.0): H.box((x, yo_(x), Z0 - 0.8), (0.28, 0.24, 6.4), M.BLK, rz=-sg * 0.044)
    for k in range(5): H.box((9.4 - k * 0.9, yo_(9.4 - k * 0.9), Z0 + 1.2), (0.35, 0.3, 1.6), M.BLK)
    H.box((12.4, yo_(12.4), Z0 - 3.0), (3.4, 0.3, 1.8), M.ARM2, rz=-sg * 0.044)
    for (x, z) in ((13.8, -2.4), (13.8, -3.6), (11.0, -2.4), (11.0, -3.6)): H.cyl((x, yo_(x) + sg * 0.16, Z0 + z), 0.16, 0.2, M.GMET, 'Y', seg=6)

# ---- the cockpit: a long two-seat bubble canopy with its windscreen arch and centre bow; seats, helmets, the HUD ----------
GLS = [(37.6, Z0 + 4.4, 0.9, 0.4, 0.3, 2.0), (34.6, Z0 + 4.8, 3.3, 2.4, 0.3, 2.0), (29.0, Z0 + 5.0, 3.8, 3.7, 0.3, 2.1), (21.0, Z0 + 5.0, 3.8, 4.0, 0.3, 2.1),
       (14.0, Z0 + 4.8, 3.4, 3.4, 0.3, 2.1), (8.6, Z0 + 4.5, 2.0, 1.6, 0.3, 2.0), (6.0, Z0 + 4.3, 0.6, 0.4, 0.3, 2.0)]
for (x, z, hr) in ((29.0, 7.1, 1.15), (19.2, 7.7, 1.15)):                                                # the crew: helmets, seat headrests
    sloft(H, [(x - hr, Z0 + z, 0.3, 0.3, 0.3, 2), (x - hr * 0.6, Z0 + z, hr * 0.85, hr * 0.85, hr * 0.8, 2), (x + hr * 0.4, Z0 + z, hr, hr, hr * 0.9, 2), (x + hr, Z0 + z, 0.4, 0.4, 0.4, 2)], M.HELM, n=16, sub=2)
    H.box((x + hr * 0.75, 0, Z0 + z - 0.1), (0.3, 1.4, 0.8), M.BLK)                                    # visor
    H.box((x - 1.9, 0, Z0 + z - 1.0), (1.4, 2.6, 4.4), M.DK)                                            # headrest
    H.box((x + 3.6, 0, Z0 + z - 2.2), (1.6, 5.0, 1.4), M.BLK)                                           # the coaming over the instruments
H.box((33.8, 0, Z0 + 6.6), (0.12, 2.2, 1.6), M.GLASS, ry=0.4)                                             # the HUD combiner
sloft(H, GLS, M.GLASS, n=40, sub=5)
band(H, GLS, 33.6, 0.55, M.DK, grow=0.12, n=40)                                                         # the windscreen arch
band(H, GLS, 24.4, 0.45, M.DK, grow=0.1, n=40)                                                          # the centre bow
for sg in (1, -1):
    H.box((22.0, sg * 3.9, Z0 + 4.7), (30.0, 0.5, 0.6), M.DK)                                            # the canopy sill
    for x in (30.0, 16.0): H.box((x, sg * 4.2, Z0 + 4.6), (1.0, 0.25, 0.4), M.CHROME)                     # latches
strut(H, (34.0, 0, Z0 + 7.2), (35.6, 0, Z0 + 6.0), 0.1, M.DK, seg=6)                                     # the windscreen frame's centre post (short)

# ---- the tail booms; the twin fins canted out (the side's colour); the stabilators ---------------------------------------
SW = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # (wing's span y -> up, its thickness z -> sideways)
for sg in (1, -1):
    yb = sg * 10.6
    H.hull([(x, yb + dy, Z0 + z) for x in (-18.0, -52.0) for dy in (-1.3, 1.3) for z in (-1.4, 2.0)] + [(-14.0, yb, Z0 + 0.2)], M.ARM)   # the boom
    H.box((-52.4, yb, Z0 + 0.3), (1.2, 2.0, 2.6), M.GMET); H.box((-53.1, yb, Z0 + 0.8), (0.3, 0.6, 0.6), M.CHROME)   # the boom's tail cap, a light
    # the fin, 14 degrees out, its rudder, the dark tip cap with its antenna
    F = T(0, yb, Z0 + 1.9) @ Matrix.Rotation(-sg * 0.245, 4, 'X') @ SW
    top = wing(H, (-25.0, 0.0, 0.0, 22.0), (-44.0, 20.0, 0.0, 10.0), M.TEAM, t=0.05, F=F)
    wing_line(H, M, top, 0.7, 0.05, 0.7, 0.62, side=sg)                                                  # the rudder's hinge
    wing_line(H, M, top, 0.7, 0.62, 1.0, 0.62, side=sg)
    wing_line(H, M, top, 0.05, 0.4, 0.68, 0.4, side=sg, w=0.2)
    wing_line(H, M, top, 0.0, 0.88, 1.0, 0.88, side=sg, w=0.24)
    wing(H, (-42.6, 20.0, 0.0, 10.6), (-43.2, 21.2, 0.0, 9.6), M.TEAMD, t=0.06, F=F)                     # the tip cap
    strut(H, tuple(F @ Vector((-44.0, 20.6, 0))), tuple(F @ Vector((-49.0, 21.0, 0))), 0.14, M.DK, seg=6)   # the fin-tip antenna
    H.box(tuple(F @ Vector((-45.2, 21.0, 0))), (1.2, 0.5, 0.5), M.CHROME)                                 # the fin-tip light
    # the stabilator: on the boom, its pivot fairing
    top2 = wing(H, (-38.0, sg * 11.8, Z0 - 0.2, 14.0), (-48.0, sg * 27.0, Z0 - 0.6, 6.4), M.ARM, t=0.045)
    wing_line(H, M, top2, 0.05, 0.12, 0.95, 0.12, w=0.2); wing_line(H, M, top2, 0.35, 0.0, 0.35, 0.95, w=0.2)
    H.cyl((-43.0, sg * 11.9, Z0 - 0.2), 1.3, 0.8, M.GMET, 'Y', seg=16)

# ---- the wings: clipped deltas with flaps and ailerons, panel joints, the tip light, pylons and weapons -------------------
for sg in (1, -1):
    top = wing(H, (17.0, sg * 10.6, Z0 + 0.6, 35.0), (-12.0, sg * 39.0, Z0 + 0.1, 11.5), M.ARM, t=0.05)
    wing_line(H, M, top, 0.76, 0.03, 0.76, 0.56); wing_line(H, M, top, 0.76, 0.6, 0.76, 0.96)          # flap, aileron hinges
    for v in (0.03, 0.56, 0.6, 0.96): wing_line(H, M, top, 0.76, v, 1.0, v, n=3)
    wing_line(H, M, top, 0.12, 0.05, 0.12, 0.98, w=0.2)                                                  # the front spar
    wing_line(H, M, top, 0.45, 0.05, 0.45, 0.9, w=0.2)                                                   # the main spar
    for v in (0.22, 0.42, 0.72): wing_line(H, M, top, 0.12, v, 0.76, v, w=0.2, n=4)
    for (u, v) in ((0.3, 0.3), (0.58, 0.3), (0.3, 0.55), (0.58, 0.55)):                                  # access panels
        H.box(tuple(top(u, v, 0.03)), (2.6, 2.2, 0.12), M.ARM2)
    for v in [0.08 + k * 0.08 for k in range(11)]: H.cyl(tuple(top(0.12, v, 0.04)), 0.14, 0.2, M.GMET, 'Z', seg=6)   # rivets on the spar
    tip = top(0.5, 1.0)
    H.box((tip.x + 4.6, sg * 39.2, Z0 + 0.1), (1.6, 0.8, 0.6), M.REDL if sg > 0 else M.GRNL)            # the navigation light
    H.box((tip.x, sg * 39.3, Z0 + 0.1), (10.0, 0.4, 0.7), M.GMET)                                         # the tip's edge
    if sg > 0:                                                                                          # the cannon in the left wing root
        H.box((12.0, 11.8, Z0 + 1.7), (6.0, 1.6, 0.6), M.ARM2); H.cyl((15.2, 11.8, Z0 + 1.6), 0.55, 1.2, M.BLK, 'X', seg=12)
        for k in range(4): H.box((10.6 - k * 1.0, 11.8, Z0 + 2.0), (0.4, 1.2, 0.2), M.BLK)
    # the inboard pylon: a ground-attack missile on a launch rail; the outboard: an air-to-air missile
    for (yp, big) in ((20.5, True), (31.0, False)):
        v = (yp - 10.6) / (39.0 - 10.6); xl = 17.0 + (-12.0 - 17.0) * v; c = 35.0 + (11.5 - 35.0) * v; zw = Z0 + 0.6 - 0.5 * v
        xp = xl - c * 0.45
        H.hull([(xp + 5.0, sg * yp + dy, zw - 0.6) for dy in (-0.5, 0.5)] + [(xp - 5.5, sg * yp + dy, zw - 0.6) for dy in (-0.5, 0.5)] +
               [(xp + 3.6, sg * yp + dy, zw - 2.8) for dy in (-0.45, 0.45)] + [(xp - 4.6, sg * yp + dy, zw - 2.8) for dy in (-0.45, 0.45)], M.ARM)   # the pylon
        H.box((xp - 0.5, sg * yp, zw - 3.0), (9.0, 0.9, 0.5), M.GMET)                                         # the rail
        if big:
            missile_hd(H, M, (xp - 7.0, sg * yp, zw - 4.6), 15.0, 1.15, M.DRAB, band_mi=M.HAZ, seeker=M.GLASS)
            for dx in (-2.6, 2.6): H.box((xp + dx, sg * yp, zw - 3.7), (0.6, 0.8, 0.8), M.DK)                    # its hangers
        else:
            missile_hd(H, M, (xp - 6.2, sg * yp, zw - 3.9), 13.0, 0.62, M.IVORY, band_mi=M.HAZ, canards=True, seeker=M.DK)

# ---- the belly: the centre-line drop tank on its pylon, the gear doors' joints, an antenna ------------------------------
TANK = [(-14.0, Z0 - 9.2, 0.4, 0.4, 0.4, 2), (-10.0, Z0 - 9.2, 2.4, 2.4, 2.4, 2), (-2.0, Z0 - 9.2, 3.0, 3.0, 3.0, 2), (8.0, Z0 - 9.2, 3.0, 3.0, 3.0, 2),
        (14.0, Z0 - 9.2, 2.0, 2.0, 2.0, 2), (17.0, Z0 - 9.2, 0.3, 0.3, 0.3, 2)]
sloft(H, TANK, M.ARM2, n=28, sub=4)
for x in (-6.0, 9.0): band(H, TANK, x, 0.3, M.DK, grow=0.04, n=28)
H.hull([(x, dy, Z0 - z) for x in (6.0, -6.0) for dy in (-0.5, 0.5) for z in (3.4, 6.4)] + [(8.0, 0, Z0 - 3.6), (-8.0, 0, Z0 - 3.6)], M.ARM)
H.hull([(-20.0, -0.1, Z0 - 4.6), (-20.0, 0.1, Z0 - 4.6), (-23.0, -0.1, Z0 - 4.6), (-23.0, 0.1, Z0 - 4.6), (-22.4, -0.08, Z0 - 6.2), (-23.0, 0.08, Z0 - 6.2)], M.DK)

hull = H.finish(0.25)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('jet_star_%d' % s, faction='allies', ring=True), 'jet_star', (-11.0 * RH.DU, s * 29.0 * RH.DU, (Z0 + 20) * RH.DU), (0, 0, -1), 6.4, lift=0.08)
RH.run([], prod=None)
