"""Soviet MiG Fighter, HUD portrait model (Phase 2.6). Offline only: the game's MiG stays models.js jetModel (mig = true).

The game's design, detailed: a swing-wing fighter (a general nod to the Soviet variable-geometry fighters of the 1970s, an
original Red Horizon design). A wide body in the side's red, a long pointed nose with its probe, a framed bubble canopy,
big boxy intakes beside the cockpit with their splitter plates, a raised spine running back into a tall swept fin with a
long dorsal fillet, shoulder-mounted swing wings swept back for speed (on a fixed glove, its pivot fairing), big low
tailplanes; wings and tailplanes grey, the stars on the wings (as the game draws them), a dark exhaust with its airbrake
petals. Its weapons as data.js gives them: two air-to-air missiles on the glove pylons, two ground-attack missiles under the
intakes, the twin-barrel gun pack under the belly. Posed in level flight, gear up. About 120 design units long.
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

M = kit.setup('soviets')
def _add(name, *a, **k):
    RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1
# the airframe: the side's red (a little deeper and duller than the tanks' red panels, it covers the whole body), a darker red
# for the intakes' lower halves and the fin tip, the game's grey for the wings and tailplanes, soot and heat for the engine
M.RED = _add('mig_red', (0.25, 0.024, 0.018), 0.2, 0.5, edge=ST['edge'] * 0.9, dark=ST['dark'], mottle=ST['mottle'] * 1.2, grain=ST['grain'],
             ao=ST['ao'], panel=0.12, grad=ST['grad'] * 0.8, wear=ST['wear'] * 0.55)
M.RED2 = _add('mig_red2', (0.095, 0.012, 0.01), 0.3, 0.5, edge=ST['edge'] * 0.8, dark=ST['dark'], mottle=ST['mottle'] * 1.3, grain=ST['grain'],
              ao=ST['ao'], panel=0.1, wear=ST['wear'] * 0.5)
M.WGR = _add('mig_grey', (0.12, 0.126, 0.134), ST['metal'] - 0.35, ST['rough'] + 0.18, edge=ST['edge'] * 0.9, dark=ST['dark'], mottle=ST['mottle'] * 1.3,
             grain=ST['grain'], ao=ST['ao'], panel=0.14, grad=ST['grad'], wear=ST['wear'] * 0.6)
M.WGR2 = _add('mig_grey2', (0.088, 0.093, 0.1), ST['metal'] - 0.25, ST['rough'] + 0.14, edge=ST['edge'] * 0.85, dark=ST['dark'], mottle=ST['mottle'] * 1.3,
              grain=ST['grain'], ao=ST['ao'], panel=0.12, wear=ST['wear'] * 0.5)
M.SOOT = _add('mig_soot', (0.03, 0.022, 0.018), 0.35, 0.72, edge=ST['edge'] * 0.3, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2, ao=ST['ao'])
M.HEAT = _add('mig_heat', (0.1, 0.08, 0.068), 0.8, 0.42, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 2.0, grain=ST['grain'], ao=ST['ao'] * 0.8)
M.GRNL = _add('mig_greenl', (0.03, 0.6, 0.12), 0.0, 0.3, ao=0, emit=(0.05, 0.85, 0.2))
M.HELM = _add('mig_helmet', (0.24, 0.23, 0.2), 0.05, 0.45, edge=ST['edge'] * 0.4, ao=ST['ao'])
Z0 = 24.0
H = Part('hull')
T = lambda *a: Matrix.Translation(a)
SIDE = lambda sg, a0, a1: (a0, a1) if sg > 0 else (math.pi - a1, math.pi - a0)

# ---- the fuselage: the long pointed nose, the cockpit section, the spine to the tail -------------------------------------
BODY = [(62.0, Z0 + 0.6, 0.3, 0.3, 0.3, 2.0), (56.0, Z0 + 0.7, 1.8, 1.8, 1.8, 2.0), (48.0, Z0 + 0.9, 3.0, 3.0, 2.9, 2.0), (40.0, Z0 + 1.1, 3.8, 3.8, 3.6, 2.2),
        (32.0, Z0 + 1.2, 4.3, 4.2, 4.0, 2.5), (22.0, Z0 + 1.2, 4.6, 4.4, 4.2, 2.8), (10.0, Z0 + 1.0, 4.8, 4.6, 4.2, 3.0), (-6.0, Z0 + 0.8, 4.8, 4.4, 4.2, 3.0),
        (-24.0, Z0 + 0.6, 4.6, 4.0, 4.2, 2.8), (-38.0, Z0 + 0.4, 4.6, 4.0, 4.2, 2.4), (-46.0, Z0 + 0.4, 4.3, 4.0, 4.0, 2.2)]
sloft(H, BODY, M.RED, n=44, sub=6)
patch(H, BODY, 47.0, 60.0, 0.0, 2 * math.pi, M.WGR2, grow=0.03, t=0.08, nx=10, na=40)                    # the radome (dielectric grey)
band(H, BODY, 47.0, 0.35, M.DK, grow=0.05, n=44)
for x in (40.0, 33.0, 6.0, -10.0, -26.0, -36.0): band(H, BODY, x, 0.3, M.DK, grow=0.04, n=44)
for ang in (0.15, math.pi - 0.15, -0.5, math.pi + 0.5): seam_line(H, M, BODY, 46.0, 14.0, ang, n=18)
for ang in (0.0, math.pi): rivets(H, M, BODY, 45.0, 16.0, ang, 20)
patch(H, BODY, 33.4, 40.0, 0.95, math.pi - 0.95, M.MATT if hasattr(M, 'MATT') else M.BLK, grow=0.03, t=0.1, nx=6, na=6)   # anti-glare
for sg in (1, -1):
    patch(H, BODY, 45.0, 40.6, *SIDE(sg, -0.4, 0.35), M.RED2, grow=0.04, t=0.12, nx=4, na=4)                # avionics door
    H.box((44.0, sg * 3.6, Z0 - 2.4), (0.5, 0.12, 1.4), M.DK)                                                 # the "odd rods" (IFF) under the nose
    H.box((52.0, sg * 2.2, Z0 + 1.4), (1.0, 0.4, 0.2), M.DK, rx=sg * 0.4)                                    # angle-of-attack vane
# the nose probe with its yaw/pitch vanes
strut(H, (60.0, 0, Z0 + 0.6), (67.0, 0, Z0 + 0.6), 0.16, M.STEEL, seg=8)
for a in (0.0, math.pi / 2): H.box((64.6, 0, Z0 + 0.6), (0.6, 1.1 * abs(math.cos(a)) + 0.08, 1.1 * abs(math.sin(a)) + 0.08), M.DK)
H.cyl((60.6, 0, Z0 + 0.6), 0.5, 1.4, M.GMET, 'X', seg=12, r2=0.2)

# ---- the centre body behind the intakes: wide and flat, tapering to the exhaust -------------------------------------------
CB = [(22.0, Z0 - 0.4, 5.6, 2.4, 3.4, 4.0), (12.0, Z0 - 0.6, 9.8, 2.8, 3.8, 4.4), (-8.0, Z0 - 0.6, 10.0, 2.8, 3.8, 4.4), (-26.0, Z0 - 0.4, 8.6, 3.0, 3.8, 3.6),
      (-40.0, Z0 + 0.0, 5.6, 4.0, 4.0, 2.6), (-48.0, Z0 + 0.2, 4.4, 4.3, 4.3, 2.2)]
sloft(H, CB, M.RED, n=44, sub=5)
for x in (2.0, -16.0, -30.0): band(H, CB, x, 0.3, M.DK, grow=0.04, n=44)
for ang in (0.85, math.pi - 0.85): seam_line(H, M, CB, 18.0, -40.0, ang, n=22)
for ang in (-0.2, math.pi + 0.2): rivets(H, M, CB, 10.0, -36.0, ang, 26)
patch(H, CB, -38.0, -47.6, 0.0, 2 * math.pi, M.HEAT, grow=0.03, t=0.1, nx=6, na=40)                       # the hot section
for x in (-41.0, -44.0): band(H, CB, x, 0.3, M.SOOT, grow=0.12, n=40)
for k, a in enumerate((0.55, math.pi - 0.55, -0.6, math.pi + 0.6)):                                     # the airbrake petals round the tail
    patch(H, CB, -30.0, -36.5, a - 0.32, a + 0.32, M.RED2, grow=0.05, t=0.14, nx=4, na=4)
nozzle(H, M, (-48.0, 0, Z0 + 0.2), 4.0, 4.6, n=16)

# ---- the intakes: boxy, beside the cockpit, the dark lower halves; splitter plates with bleed holes ------------------------
for sg in (1, -1):
    yi, yo = sg * 5.2, sg * 11.0
    zt, zb = Z0 + 2.8, Z0 - 4.2
    H.hull([(27.0, yi, zt), (27.0, yo, zt), (24.6, yi, zb), (24.6, yo - sg * 0.6, zb), (0.0, yi, Z0 + 2.4), (0.0, sg * 10.2, Z0 + 2.2), (0.0, yi, Z0 - 3.8), (0.0, sg * 9.6, Z0 - 3.6)], M.RED)
    H.hull([(24.0, sg * 5.3, Z0 - 1.6), (24.0, yo - sg * 0.05, Z0 - 1.6), (22.0, sg * 5.3, zb - 0.05), (22.0, yo - sg * 0.65, zb - 0.05),
            (0.4, sg * 5.3, Z0 - 1.2), (0.4, sg * 10.25, Z0 - 1.2), (0.4, sg * 5.3, Z0 - 3.85), (0.4, sg * 9.65, Z0 - 3.65)], M.RED2)   # the darker lower half
    n = Vector((zt - zb, 0, -(27.0 - 24.6))).normalized(); fa = Vector((27.0, 0, zt)); fb_ = Vector((24.6, 0, zb))
    ins = lambda f, y, d: tuple(Vector((f.x, y, f.z)) + n * d)
    a2 = fa.lerp(fb_, 0.07); b2 = fa.lerp(fb_, 0.93)
    H.hull([ins(a2, yi + sg * 0.5, 0.06), ins(a2, yo - sg * 0.5, 0.06), ins(b2, yi + sg * 0.5, 0.06), ins(b2, yo - sg * 1.0, 0.06),
            ins(a2, yi + sg * 0.5, -1.4), ins(a2, yo - sg * 0.5, -1.4), ins(b2, yi + sg * 0.5, -1.4), ins(b2, yo - sg * 1.0, -1.4)], M.BLK)   # the opening
    for (pa, pb) in (((27.0, yi, zt), (24.6, yi, zb)), ((27.0, yo, zt), (24.6, yo - sg * 0.6, zb)), ((27.0, yi, zt), (27.0, yo, zt)), ((24.6, yi, zb), (24.6, yo - sg * 0.6, zb))):
        strut(H, pa, pb, 0.3, M.GMET, seg=8)                                                             # the lip
    # the splitter plate standing off the fuselage, its bleed holes, its struts
    sp = [(31.0, Z0 + 2.2), (31.0, Z0 - 3.4), (28.0, Z0 + 3.0), (28.0, Z0 - 4.4), (14.0, Z0 + 2.8), (14.0, Z0 - 4.0)]
    H.hull([(x, sg * y, z) for (x, z) in sp for y in (4.3, 4.6)], M.RED)
    for i in range(5):
        for j in range(4): H.cyl((29.6 - i * 1.6, sg * 4.66, Z0 + 1.4 - j * 1.4), 0.22, 0.14, M.BLK, 'Y', seg=8)
    for z in (Z0 + 1.2, Z0 - 2.6): H.box((22.0, sg * 4.9, z), (6.0, 0.6, 0.4), M.GMET)
    # the auxiliary inlet doors and joints on the intake's side
    yo_ = lambda x: sg * (10.2 + 0.8 * x / 26.0)
    for x in (18.0, 8.0): H.box((x, yo_(x), Z0 - 0.6), (0.28, 0.24, 6.0), M.BLK, rz=-sg * 0.03)
    for k in range(3): H.box((14.0 - k * 1.6, yo_(14.0 - k * 1.6) + sg * 0.05, Z0 + 0.9), (1.1, 0.3, 1.0), M.BLK)
    H.box((5.0, yo_(5.0), Z0 - 2.2), (3.2, 0.3, 1.6), M.RED2, rz=-sg * 0.03)

# ---- the cockpit: a framed bubble canopy, the windscreen, the rear-view periscope; the pilot; the spine behind -----------
GLS = [(33.6, Z0 + 4.2, 0.8, 0.4, 0.3, 2.0), (31.0, Z0 + 4.4, 3.0, 2.2, 0.3, 2.0), (26.0, Z0 + 4.6, 3.6, 3.4, 0.3, 2.1), (20.0, Z0 + 4.6, 3.6, 3.4, 0.3, 2.1),
       (15.0, Z0 + 4.4, 3.0, 2.4, 0.3, 2.0), (12.6, Z0 + 4.2, 1.2, 0.8, 0.3, 2.0)]
sloft(H, [(25.0, Z0 + 6.4, 0.3, 0.3, 0.3, 2), (25.6, Z0 + 6.4, 1.0, 1.0, 0.9, 2), (26.8, Z0 + 6.4, 1.15, 1.15, 1.05, 2), (27.8, Z0 + 6.4, 0.4, 0.4, 0.4, 2)], M.HELM, n=16, sub=2)   # the pilot's helmet
H.box((27.6, 0, Z0 + 6.3), (0.3, 1.4, 0.8), M.BLK)
H.box((23.4, 0, Z0 + 5.6), (1.4, 2.6, 4.2), M.DK)                                                       # the seat's headrest
H.box((30.0, 0, Z0 + 4.8), (2.0, 5.0, 1.4), M.BLK)                                                      # the coaming
sloft(H, GLS, M.GLASS, n=40, sub=5)
band(H, GLS, 29.6, 0.6, M.DK, grow=0.12, n=40)                                                          # the windscreen frame
band(H, GLS, 22.0, 0.45, M.DK, grow=0.1, n=40)                                                          # the canopy's bow
strut(H, (29.4, 0, Z0 + 7.0), (33.0, 0, Z0 + 4.6), 0.2, M.DK, seg=6)                                     # the windscreen's centre post
H.cyl((21.0, 0, Z0 + 8.1), 0.5, 0.8, M.DK, 'Z', seg=10); H.box((21.0, 0, Z0 + 8.6), (0.9, 0.9, 0.5), M.CHROME)   # the rear-view periscope
for sg in (1, -1):
    H.box((23.0, sg * 3.6, Z0 + 4.3), (21.0, 0.45, 0.6), M.DK)                                            # the sill
    H.box((14.0, sg * 3.0, Z0 + 4.3), (1.2, 0.3, 0.5), M.CHROME)                                          # the hinge
SPINE = [(14.0, Z0 + 4.6, 0.6, 0.4, 0.4, 2.4), (10.0, Z0 + 4.8, 2.2, 1.6, 0.6, 2.6), (-8.0, Z0 + 4.8, 2.4, 1.8, 0.6, 2.8), (-28.0, Z0 + 4.6, 2.2, 1.6, 0.6, 2.6), (-40.0, Z0 + 4.2, 1.6, 1.0, 0.6, 2.4)]
sloft(H, SPINE, M.RED, n=28, sub=4)
for x in (0.0, -16.0): band(H, SPINE, x, 0.28, M.DK, grow=0.04, n=28)
H.box((-2.0, 0, Z0 + 6.75), (1.4, 0.6, 0.5), M.REDL)                                                    # the beacon
for (x, h) in ((6.0, 2.2), (-12.0, 1.6)):                                                               # blade aerials on the spine
    H.hull([(x, -0.12, Z0 + 6.4), (x, 0.12, Z0 + 6.4), (x - 2.0, -0.12, Z0 + 6.4), (x - 2.0, 0.12, Z0 + 6.4), (x - 1.6, -0.1, Z0 + 6.4 + h), (x - 2.0, 0.1, Z0 + 6.4 + h)], M.DK)

# ---- the fin: tall, swept, a long dorsal fillet at its foot; the rudder; the darker tip with its light -------------------
SW = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
F = T(0, 0, Z0 + 5.4) @ SW
top = wing(H, (-22.0, 0.0, 0.0, 22.0), (-45.0, 19.0, 0.0, 9.6), M.RED, t=0.05, F=F)
H.hull([(x, y, Z0 + z) for (x, z) in ((-2.0, 5.6), (-24.0, 5.6), (-22.0, 9.6)) for y in (-0.6, 0.6)], M.RED)   # the dorsal fillet
for sd in (1, -1):
    wing_line(H, M, top, 0.72, 0.06, 0.72, 0.7, side=sd); wing_line(H, M, top, 0.72, 0.7, 1.0, 0.7, side=sd)   # the rudder
    wing_line(H, M, top, 0.04, 0.42, 0.7, 0.42, side=sd, w=0.2)
wing(H, (-42.0, 16.4, 0.0, 10.4), (-45.6, 19.6, 0.0, 9.4), M.RED2, t=0.06, F=F)                          # the dark tip
H.box(tuple(F @ Vector((-50.4, 19.0, 0))), (1.2, 0.6, 0.8), M.CHROME)                                    # the tail light
strut(H, tuple(F @ Vector((-42.0, 19.8, 0))), tuple(F @ Vector((-46.0, 20.3, 0))), 0.14, M.DK, seg=6)   # the aerial on the tip

# ---- the tailplanes: big, set low; the swing wings on their fixed gloves; pylons and weapons ------------------------------
for sg in (1, -1):
    tt = wing(H, (-32.0, sg * 6.0, Z0 - 1.6, 15.0), (-46.0, sg * 25.0, Z0 - 2.4, 6.2), M.WGR, t=0.045)
    wing_line(H, M, tt, 0.06, 0.15, 0.9, 0.15, w=0.2); wing_line(H, M, tt, 0.4, 0.05, 0.4, 0.95, w=0.2)
    H.cyl((-38.0, sg * 6.4, Z0 - 1.6), 1.6, 0.8, M.GMET, 'Y', seg=16)
    # the glove: fixed, triangular, along the intake's top; the pivot fairing at its outer corner
    H.hull([(x, sg * y, Z0 + 2.4 + dz) for (x, y) in ((16.0, 9.6), (-2.0, 9.6), (-4.0, 14.6), (2.0, 14.6)) for dz in (-0.5, 0.5)] + [(16.0, sg * 9.6, Z0 + 2.4)], M.WGR)
    H.cyl((-1.0, sg * 13.8, Z0 + 2.4), 2.2, 1.6, M.WGR2, 'Z', seg=24)
    # the swing wing, swept back (about 45 degrees); flap and spoiler lines, the stars
    top = wing(H, (2.0, sg * 13.6, Z0 + 2.5, 16.0), (-26.0, sg * 44.0, Z0 + 1.7, 6.6), M.WGR, t=0.045)
    wing_line(H, M, top, 0.7, 0.04, 0.7, 0.62); wing_line(H, M, top, 0.72, 0.65, 0.72, 0.95)
    for v in (0.04, 0.62, 0.65, 0.95): wing_line(H, M, top, 0.7, v, 1.0, v, n=3)
    wing_line(H, M, top, 0.12, 0.04, 0.12, 0.98, w=0.2); wing_line(H, M, top, 0.45, 0.04, 0.45, 0.9, w=0.2)
    for v in (0.3, 0.52, 0.8): wing_line(H, M, top, 0.12, v, 0.7, v, w=0.2, n=4)
    for (u, v) in ((0.3, 0.16), (0.58, 0.16), (0.28, 0.4)): H.box(tuple(top(u, v, 0.03)), (2.2, 1.8, 0.12), M.WGR2)
    for v in [0.06 + k * 0.08 for k in range(12)]: H.cyl(tuple(top(0.12, v, 0.04)), 0.14, 0.2, M.GMET, 'Z', seg=6)
    H.hull([tuple(top(0.0, 0.98)), tuple(top(1.0, 0.98)), tuple(top(0.0, 1.0, -0.8)), tuple(top(1.0, 1.0, -0.8))], M.WGR2)   # (the tip)
    tp = top(0.15, 1.0); H.box((tp.x, tp.y + sg * 0.2, tp.z - 0.4), (1.4, 0.5, 0.5), M.REDL if sg > 0 else M.GRNL)   # navigation light
    # the glove pylon: the air-to-air missile
    H.hull([(x, sg * 12.2 + dy, Z0 + z) for x in (8.0, -4.0) for dy in (-0.5, 0.5) for z in (1.8, -0.6)] + [(10.0, sg * 12.2, Z0 + 1.8)], M.WGR)
    H.box((2.0, sg * 12.2, Z0 - 0.8), (9.0, 0.9, 0.5), M.GMET)
    missile_hd(H, M, (-5.0, sg * 12.2, Z0 - 1.9), 15.0, 0.8, M.IVORY, band_mi=M.WARRED, canards=True, seeker=M.DK)
    # the ground-attack missile under the intake
    H.hull([(x, sg * 7.6 + dy, Z0 + z) for x in (14.0, 4.0) for dy in (-0.5, 0.5) for z in (-3.6, -5.6)], M.RED)
    H.box((9.0, sg * 7.6, Z0 - 5.8), (8.0, 0.9, 0.5), M.GMET)
    missile_hd(H, M, (1.6, sg * 7.6, Z0 - 7.4), 15.0, 1.15, M.ROCKET, band_mi=M.HAZ, seeker=M.GLASS)
    for dx in (6.4, 11.6): H.box((dx, sg * 7.6, Z0 - 6.5), (0.6, 0.8, 0.8), M.DK)

# ---- the gun pack under the belly: twin barrels, its fairing; a blade aerial ----------------------------------------------
GP = [(6.0, Z0 - 4.6, 0.6, 0.6, 0.6, 3), (3.0, Z0 - 4.6, 2.2, 0.8, 1.8, 3), (-8.0, Z0 - 4.6, 2.2, 0.8, 1.8, 3), (-12.0, Z0 - 4.6, 0.6, 0.5, 0.5, 3)]
sloft(H, GP, M.GMET, n=24, sub=3)
for dy in (-0.8, 0.8): H.cyl((7.0, dy, Z0 - 5.4), 0.38, 3.0, M.GUN, 'X', seg=12); H.cyl((8.6, dy, Z0 - 5.4), 0.48, 0.5, M.DK, 'X', seg=12)
H.hull([(-20.0, -0.1, Z0 - 4.0), (-20.0, 0.1, Z0 - 4.0), (-23.0, -0.1, Z0 - 4.0), (-23.0, 0.1, Z0 - 4.0), (-22.4, -0.08, Z0 - 5.8), (-23.0, 0.08, Z0 - 5.8)], M.DK)

hull = H.finish(0.25)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('mig_star_%d' % s), 'mig_star', (-18.0 * RH.DU, s * 27.0 * RH.DU, (Z0 + 20) * RH.DU), (0, 0, -1), 6.0, lift=0.08)
RH.run([], prod=None)
