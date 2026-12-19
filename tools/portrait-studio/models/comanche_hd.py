"""Allied Comanche, HUD portrait model (Phase 2.6). Offline only: the game's Comanche stays models.js comancheModel.

The game's design, detailed: a stealthy stand-off scout/attack helicopter (a general nod to the faceted stealth helicopter
designs of the 1990s, an original Red Horizon design). A faceted body with a sharp chine all round, lighter above it and
darker below; a flat wedge nose with its sensor windows and the long 20 mm chain gun in its turret under it; a big angular
tandem canopy (gunner low in front, pilot raised behind); a wide faceted engine hump behind it with the intakes either side
and the exhaust louvres; a tall faceted rotor-hub fairing and a five-blade rotor; a thick angular tail boom ending in the
large round fan shroud (the fan, its hub and stator inside), the tall fin above it carrying the T-tail with its end fins.
The weapon bays in the lower sides are open: the doors hinge at the chine and lie flat, two anti-tank missiles on each
(data.js: four, fired from the side bays). The stealth grey takes a tint of the side's blue (as the game mixes it), a blue
band on the boom and the end fins. Posed hovering, the gear down, its shadow on the floor. About 112 units long, rotor 92.
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit, dkit
from dkit import sloft, band, strut, tube, section, canopy, faceted, ring, missile_hd
from mathutils import Vector, Matrix
import bpy

M = kit.setup('allies')
def _add(name, *a, **k):
    RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1
# the game's mix: stealth grey with a third of the side's blue; lighter above the chine, darker below; a dark edge tone
RH.MATS[0] = pbr('com_arm', (0.125, 0.146, 0.182), ST['metal'] - 0.35, ST['rough'] + 0.2, brushed=0, edge=ST['edge'] * 0.85, dark=ST['dark'],
                 mottle=ST['mottle'] * 1.2, grain=ST['grain'], ao=ST['ao'], panel=0.14, grad=ST['grad'], bump=ST['bump'] * 0.5, wear=ST['wear'] * 0.5)
M.LO = _add('com_lo', (0.076, 0.088, 0.112), ST['metal'] - 0.35, ST['rough'] + 0.22, edge=ST['edge'] * 0.8, dark=ST['dark'], mottle=ST['mottle'] * 1.3,
            grain=ST['grain'], ao=ST['ao'], panel=0.12, grad=ST['grad'], wear=ST['wear'] * 0.45)
M.EDGE = _add('com_edge', (0.035, 0.04, 0.05), 0.3, 0.6, edge=ST['edge'] * 0.6, mottle=ST['mottle'], grain=ST['grain'], ao=ST['ao'])
M.RAM = _add('com_ram', (0.075, 0.088, 0.112), 0.15, 0.72, edge=ST['edge'] * 0.6, mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 1.3, ao=ST['ao'], panel=0.1)
M.SOOT = _add('com_soot', (0.03, 0.024, 0.02), 0.3, 0.75, edge=ST['edge'] * 0.3, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2, ao=ST['ao'])
M.HELM = _add('com_helmet', (0.17, 0.17, 0.16), 0.05, 0.45, edge=ST['edge'] * 0.4, ao=ST['ao'])
Z0 = 18.0
H = Part('hull')
T = lambda *a: Matrix.Translation(a)

# ---- the faceted body: stations (x, half-width at the chine, belly z, chine z, roof z, belly and roof half-widths) --------
ST_ = [(48.0, 0.9, 3.6, 4.0, 4.4, 0.6, 0.6), (43.0, 3.2, 1.8, 4.2, 6.4, 1.8, 2.0), (35.0, 4.9, 0.7, 4.6, 7.8, 2.6, 3.0), (22.0, 5.9, 0.2, 4.8, 8.8, 3.1, 3.6),
       (12.0, 6.6, 0.0, 5.0, 9.6, 3.4, 4.0), (-6.0, 6.9, 0.0, 5.1, 10.2, 3.5, 4.2), (-14.0, 6.4, 0.6, 5.4, 10.4, 3.2, 4.0), (-21.0, 4.4, 2.8, 6.4, 10.0, 2.2, 2.8),
       (-30.0, 3.4, 4.4, 7.0, 9.8, 1.7, 2.2), (-46.0, 2.8, 5.2, 7.4, 9.6, 1.4, 1.9), (-50.5, 2.7, 5.3, 7.5, 9.6, 1.4, 1.8)]
def poly(s):
    x, hw, zb, zc, zt, bw, tw = s
    return [(bw, Z0 + zb), (hw, Z0 + zc), (tw, Z0 + zt), (-tw, Z0 + zt), (-hw, Z0 + zc), (-bw, Z0 + zb)]
def at(x):
    for a, b in zip(ST_, ST_[1:]):
        if b[0] <= x <= a[0]:
            k = (a[0] - x) / (a[0] - b[0]); return tuple(a[i] + (b[i] - a[i]) * k for i in range(7))
    return ST_[0] if x > ST_[0][0] else ST_[-1]
def fpt(x, e, t, grow=0.0):
    """A point on the body's skin at x, on polygon edge e (0 lower left side, 1 upper left, 2 roof, 3 upper right, 4 lower right,
    5 belly), t along it; grow out from the body's axis."""
    p = poly(at(x)); a, b = Vector(p[e]), Vector(p[(e + 1) % 6]); q = a.lerp(b, t)
    d = Vector((b.y - a.y, -(b.x - a.x))).normalized()   # (the edge's outward normal in the section, for a clockwise-from-+y order)
    c = Vector((0, Z0 + at(x)[3]))
    if d.dot(q - c) < 0: d = -d
    q = q + d * grow
    return Vector((x, q.x, q.y))
# the upper facets (above the chine) in the lighter grey, the lower in the darker: two hulls per segment
for sa, sb in zip(ST_, ST_[1:]):
    pa, pb = poly(sa), poly(sb)
    H.hull([(sa[0], y, z) for (y, z) in pa[1:5]] + [(sb[0], y, z) for (y, z) in pb[1:5]], M.ARM)
    H.hull([(sa[0], y, z) for (y, z) in pa[4:] + pa[:2]] + [(sb[0], y, z) for (y, z) in pb[4:] + pb[:2]], M.LO)
def facet_panel(x0, x1, e, t0, t1, mi, th=0.14, grow=0.02):
    q = [fpt(x0, e, t0, grow), fpt(x1, e, t0, grow), fpt(x1, e, t1, grow), fpt(x0, e, t1, grow)]
    o = [fpt(x0, e, t0, grow + th), fpt(x1, e, t0, grow + th), fpt(x1, e, t1, grow + th), fpt(x0, e, t1, grow + th)]
    H.hull([tuple(v) for v in q + o], mi)
def facet_seam(x0, x1, e, t0, t1, w=0.26):
    dkit.seam(H, M, tuple(fpt(x0, e, t0, 0.03)), tuple(fpt(x1, e, t1, 0.03)), w=w, d=0.16)
# the chine: a dark knife edge all along the body
for sa, sb in zip(ST_, ST_[1:]):
    for e in (1, 4):
        a = fpt(sa[0], e, 0.0); b = fpt(sb[0], e, 0.0)
        strut(H, tuple(a), tuple(b), 0.2, M.EDGE, seg=6)
# panel joints and access doors on the facets
for x in (39.0, 28.0, 16.0, -2.0, -18.0, -27.0, -38.0):
    for e in (0, 1, 2, 3, 4): facet_seam(x, x, e, 0.04, 0.96)
for e in (1, 3): facet_seam(40.0, -44.0, e, 0.5, 0.5)
facet_panel(33.0, 25.0, 1, 0.12, 0.6, M.RAM)                                                               # the avionics door (left)
facet_panel(-23.0, -34.0, 1, 0.15, 0.85, M.RAM); facet_panel(-23.0, -34.0, 3, 0.15, 0.85, M.RAM)          # boom access panels
facet_panel(-38.6, -43.0, 1, 0.0, 1.0, M.TEAM, th=0.1); facet_panel(-38.6, -43.0, 2, 0.0, 1.0, M.TEAM, th=0.1); facet_panel(-38.6, -43.0, 3, 0.0, 1.0, M.TEAM, th=0.1)   # the blue boom band
facet_panel(-38.6, -43.0, 0, 0.0, 1.0, M.TEAM, th=0.1); facet_panel(-38.6, -43.0, 4, 0.0, 1.0, M.TEAM, th=0.1)
for x in range(-44, -22, 4): H.cyl(tuple(fpt(x, 1, 0.75, 0.05)), 0.14, 0.2, M.GMET, 'Z', seg=6)
for x in range(-44, -22, 4): H.cyl(tuple(fpt(x, 3, 0.25, 0.05)), 0.14, 0.2, M.GMET, 'Z', seg=6)

# ---- the nose: sensor windows on the wedge's faces, the air-data probes ---------------------------------------------------
H.hull([tuple(fpt(x, e, t, 0.05)) for x in (46.6, 43.6) for (e, t) in ((1, 0.15), (1, 0.85), (3, 0.15), (3, 0.85))], M.GLASS)       # the targeting window (faceted)
H.hull([tuple(fpt(x, e, t, 0.06)) for x in (45.8, 44.2) for (e, t) in ((0, 0.25), (0, 0.85))], M.LENS)                             # the laser window
H.hull([tuple(fpt(x, e, t, 0.06)) for x in (45.8, 44.2) for (e, t) in ((4, 0.15), (4, 0.75))], M.GLASS)
for sg in (1, -1):
    strut(H, (40.0, sg * 2.6, Z0 + 6.4), (49.0, sg * 1.6, Z0 + 6.2), 0.12, M.STEEL, seg=6)
    H.box((40.0, sg * 2.7, Z0 + 6.4), (1.4, 0.5, 0.5), M.DK)

# ---- the canopy: big and angular, gunner low in front, the pilot raised behind; the frames; the crew ----------------------
def cs(x, h, wt=0.62):   # a canopy station: open polygon from sill to sill
    s = at(x); tw = s[6] * 1.06; z0 = Z0 + s[4]
    return (x, [(tw, z0), (tw * 0.92, z0 + h * 0.62), (tw * wt, z0 + h), (-tw * wt, z0 + h), (-tw * 0.92, z0 + h * 0.62), (-tw, z0)])
GUN = [cs(41.0, 0.6, 0.3), cs(37.4, 2.4), cs(31.0, 3.1), cs(27.0, 3.1)]
PIL = [cs(27.0, 4.0, 0.5), cs(24.0, 4.6), cs(17.0, 4.8), cs(12.4, 3.6), cs(9.0, 0.9, 0.4)]
for (x, z, h_) in ((32.0, 9.9, 1.0), (20.6, 12.0, 1.05)):
    sloft(H, [(x - h_, Z0 + z, 0.3, 0.3, 0.3, 2), (x - h_ * 0.6, Z0 + z, h_ * 0.85, h_ * 0.85, h_ * 0.8, 2), (x + h_ * 0.4, Z0 + z, h_, h_, h_ * 0.9, 2), (x + h_, Z0 + z, 0.4, 0.4, 0.4, 2)], M.HELM, n=16, sub=2)
    H.box((x + h_ * 0.75, 0, Z0 + z - 0.1), (0.3, 1.3, 0.7), M.BLK)
    H.box((x - 1.8, 0, Z0 + z - 1.0), (1.3, 2.4, 4.0), M.DK)
    H.box((x + 3.0, 0, Z0 + z - 2.2), (1.6, 4.4, 1.2), M.BLK)
canopy(H, M, GUN, M.GLASS, M.EDGE, fr=0.24)
canopy(H, M, PIL, M.GLASS, M.EDGE, fr=0.24)
H.hull([(x, y, z) for x in (27.4, 26.6) for (y, z) in GUN[-1][1] + PIL[0][1]], M.EDGE)                     # the step between the seats
for sg in (1, -1):
    H.box((25.0, sg * (at(25.0)[6] * 1.06 + 0.1), Z0 + at(25.0)[4] + 0.2), (32.0, 0.5, 0.5), M.EDGE)      # the sill
    for x in (34.0, 22.0): H.box((x, sg * (at(x)[6] * 1.06 + 0.35), Z0 + at(x)[4] + 1.0), (1.0, 0.25, 0.4), M.CHROME)   # hinges

# ---- the engine hump: wide and faceted, the intakes either side, the exhaust louvres behind; the hub fairing -------------
HUMP = [(12.0, [(3.0, Z0 + 9.4), (4.4, Z0 + 10.2), (3.4, Z0 + 11.0), (-3.4, Z0 + 11.0), (-4.4, Z0 + 10.2), (-3.0, Z0 + 9.4)]),
        (6.0, [(4.2, Z0 + 9.6), (5.8, Z0 + 11.4), (4.0, Z0 + 13.2), (-4.0, Z0 + 13.2), (-5.8, Z0 + 11.4), (-4.2, Z0 + 9.6)]),
        (-10.0, [(4.2, Z0 + 10.0), (5.8, Z0 + 11.6), (4.0, Z0 + 13.4), (-4.0, Z0 + 13.4), (-5.8, Z0 + 11.6), (-4.2, Z0 + 10.0)]),
        (-22.0, [(2.4, Z0 + 9.8), (3.0, Z0 + 10.4), (2.2, Z0 + 10.8), (-2.2, Z0 + 10.8), (-3.0, Z0 + 10.4), (-2.4, Z0 + 9.8)])]
faceted(H, HUMP, M.ARM)
for sg in (1, -1):
    # the intake: a dark, angled opening in the hump's side, a lip round it
    pts = [(4.6, sg * 5.95, Z0 + 10.4), (4.6, sg * 5.95, Z0 + 12.0), (-1.4, sg * 5.95, Z0 + 10.4), (-1.4, sg * 5.95, Z0 + 12.0)]
    H.hull(pts + [(x, y - sg * 1.2, z) for (x, y, z) in pts], M.BLK)
    for (a, b) in ((pts[0], pts[1]), (pts[1], pts[3]), (pts[3], pts[2]), (pts[2], pts[0])): strut(H, (a[0], a[1] + sg * 0.1, a[2]), (b[0], b[1] + sg * 0.1, b[2]), 0.22, M.EDGE, seg=6)
    for k in range(4): H.box((2.6 - k * 1.2, sg * 6.02, Z0 + 11.2), (0.22, 0.2, 1.6), M.GMET)                # the intake screen's bars
    # the exhaust: louvred vents on the boom's upper sides (cooled, shielded)
    for k in range(5): H.box((-20.0 - k * 1.4, sg * 3.25, Z0 + 9.2), (0.9, 0.3, 1.4), M.BLK, rx=sg * 0.55)
    H.hull([tuple(fpt(x, 1 if sg > 0 else 3, t, 0.03)) for x in (-18.6, -27.8) for t in ((0.35, 0.95) if sg > 0 else (0.05, 0.65))], M.SOOT)
    # the hump's side access doors
    H.hull([(x, sg * y, z) for x in (-2.6, -9.0) for (y, z) in ((5.85, Z0 + 11.0), (5.85, Z0 + 11.9), (5.7, Z0 + 11.0), (5.7, Z0 + 11.9))], M.RAM)
dkit.seam(H, M, (-8.0, -3.9, Z0 + 13.42), (-8.0, 3.9, Z0 + 13.42), w=0.26, d=0.16)
# the hub fairing: a tall faceted pylon up to the rotor
FAIR = [(4.0, [(2.6, Z0 + 13.0), (3.4, Z0 + 14.0), (2.8, Z0 + 18.2), (-2.8, Z0 + 18.2), (-3.4, Z0 + 14.0), (-2.6, Z0 + 13.0)]),
        (-1.0, [(3.4, Z0 + 13.0), (4.2, Z0 + 14.4), (3.4, Z0 + 18.6), (-3.4, Z0 + 18.6), (-4.2, Z0 + 14.4), (-3.4, Z0 + 13.0)]),
        (-7.0, [(3.0, Z0 + 13.0), (3.6, Z0 + 14.0), (2.6, Z0 + 17.8), (-2.6, Z0 + 17.8), (-3.6, Z0 + 14.0), (-3.0, Z0 + 13.0)]),
        (-11.0, [(1.2, Z0 + 13.0), (1.4, Z0 + 13.6), (1.0, Z0 + 14.6), (-1.0, Z0 + 14.6), (-1.4, Z0 + 13.6), (-1.2, Z0 + 13.0)])]
faceted(H, FAIR, M.ARM)
for sg in (1, -1): H.hull([(x, sg * y, z) for x in (1.0, -4.6) for (y, z) in ((4.05, Z0 + 14.6), (3.5, Z0 + 17.6), (3.85, Z0 + 14.6), (3.3, Z0 + 17.6))], M.RAM)   # the fairing's side door
kit.aerial(H, M, (-14.0, 0, Z0 + 10.6), 3.0, r=0.14)
H.box((-17.0, 0, Z0 + 10.3), (1.0, 0.6, 0.5), M.REDL)                                                     # the anti-collision light

# ---- the rotor: five blades on a compact bearingless hub, its faceted cap --------------------------------------------------
dkit.rotor_hd(H, M, (-1.4, 0, Z0 + 21.6), 46.0, 5, chord=2.6, phase=0.62, mast=3.0)
faceted(H, [(1.6, [(1.4, Z0 + 23.0), (2.8, Z0 + 23.6), (1.4, Z0 + 24.6), (-1.4, Z0 + 24.6), (-2.8, Z0 + 23.6), (-1.4, Z0 + 23.0)]),
            (-4.4, [(1.4, Z0 + 23.0), (2.8, Z0 + 23.6), (1.4, Z0 + 24.6), (-1.4, Z0 + 24.6), (-2.8, Z0 + 23.6), (-1.4, Z0 + 23.0)])], M.ARM)

# ---- the chain gun: a turret under the nose, the long three-barrel gun; its ammunition feed -----------------------------
H.cyl((34.0, 0, Z0 + 0.4), 2.2, 1.2, M.LO, 'Z', seg=8)
sloft(H, [(31.6, Z0 - 0.9, 0.4, 0.4, 0.4, 2), (32.4, Z0 - 0.9, 1.7, 1.4, 1.5, 2), (35.4, Z0 - 0.9, 1.7, 1.4, 1.5, 2), (36.4, Z0 - 0.9, 0.9, 0.9, 0.9, 2)], M.GMET, n=20, sub=3)
for k in range(3):
    a = k * 2 * math.pi / 3 + 0.5
    H.cyl((44.0, 0.36 * math.cos(a), Z0 - 0.9 + 0.36 * math.sin(a)), 0.24, 16.0, M.GUN, 'X', seg=10)
for x in (39.0, 46.0, 51.6): H.cyl((x, 0, Z0 - 0.9), 0.72, 0.5, M.DK, 'X', seg=14)                          # barrel clamps, the muzzle clamp
tube(H, [(32.0, -1.2, Z0 - 0.4), (28.0, -1.8, Z0 + 0.4), (22.0, -2.2, Z0 + 0.6)], 0.5, M.GMET)

# ---- the weapon bays: open, their doors swung out flat from the chine, two missiles on each --------------------------------
for sg in (1, -1):
    e = 0 if sg > 0 else 4; tt = (0.08, 0.92) if sg > 0 else (0.08, 0.92)
    H.hull([tuple(fpt(x, e, t, 0.04)) for x in (13.0, -7.0) for t in tt] + [tuple(fpt(x, e, t, -1.4)) for x in (12.4, -6.4) for t in tt], M.BLK)   # the dark bay
    for x in (12.6, -6.6): strut(H, tuple(fpt(x, e, 0.05, 0.1)), tuple(fpt(x, e, 0.95, 0.1)), 0.2, M.EDGE, seg=6)
    # the door: hinged at the chine, lying flat out from the side; its frame and launch rails
    yc = at(3.0)[1] + 0.2; zc = Z0 + at(3.0)[3] - 0.5
    D = T(3.0, sg * (yc + 3.1), zc)
    H.box((0, 0, 0), (19.6, 6.0, 0.5), M.LO, F=D)
    H.box((0, 0, -0.35), (19.0, 5.4, 0.25), M.GMET, F=D)                                                    # the door's inner face (frame)
    for dy in (-2.6, 0.0, 2.6): H.box((0, dy, -0.5), (18.6, 0.3, 0.3), M.DK, F=D)
    for x in (-9.0, 0.0, 9.0): H.cyl((x, -sg * 3.1, 0.1), 0.35, 1.2, M.CHROME, 'Y', seg=10, F=D)               # hinges at the chine
    for k, dy in enumerate((-1.4, 1.6)):
        H.box((0.6, dy, 0.55), (11.0, 0.5, 0.6), M.GMET, F=D)                                                # the rail
        for dx in (-3.0, 3.6): H.box((dx, dy, 0.95), (0.6, 0.6, 0.6), M.DK, F=D)
        p = D @ Vector((-5.8, dy, 1.75))
        missile_hd(H, M, tuple(p), 13.0, 0.78, M.IVORY, band_mi=M.HAZ, seeker=M.DK)

# ---- the tail: the fan shroud (fan, hub, stator), the fin above it, the T-tail with its end fins, the tail wheel ----------
FX, FZ = -56.0, Z0 + 8.4
ring(H, (FX, 0, FZ), 5.0, 7.8, 4.6, M.ARM, n=20, a0=math.pi / 20)
ring(H, (FX, 0, FZ), 4.82, 5.02, 4.4, M.BLK, n=40)                                                         # the duct's dark lining
for sg in (1, -1): ring(H, (FX, sg * 2.38, FZ), 5.1, 7.7, 0.2, M.EDGE, n=20, a0=math.pi / 20)            # the lips
H.hull([(x, y, z) for x in (-50.0, -51.5) for y in (-2.4, 2.4) for z in (Z0 + 5.4, Z0 + 9.6)] + [(-48.0, 0, Z0 + 7.4)], M.ARM)   # the boom into the shroud
H.cyl((FX, 0.4, FZ), 1.5, 2.4, M.GMET, 'Y', seg=24); H.cyl((FX, 1.7, FZ), 0.9, 0.4, M.CHROME, 'Y', seg=16)   # the fan's hub
for k in range(8):
    a = k * 2 * math.pi / 8 + 0.2
    F = T(FX, 0.6, FZ) @ Matrix.Rotation(-a, 4, 'Y')
    H.box((3.2, 0, 0), (3.6, 0.3, 1.1), M.PARK, F=F @ Matrix.Rotation(0.35, 4, 'X'))
for k in range(5):
    a = k * 2 * math.pi / 5 + 0.9
    F = T(FX, -1.2, FZ) @ Matrix.Rotation(-a, 4, 'Y'); H.box((3.3, 0, 0), (3.6, 0.5, 0.6), M.DK, F=F)          # the stator vanes
# the fin, leaning back from the top of the shroud; the T-tail and its end fins
fin = [(-52.0, Z0 + 14.0), (-60.4, Z0 + 14.0), (-60.6, Z0 + 25.6), (-56.0, Z0 + 25.6)]
H.hull([(x, y, z) for (x, z) in fin for y in (-1.1, 1.1)] + [(-50.6, 0, Z0 + 14.0), (-55.0, 0, Z0 + 25.6)], M.ARM)
H.hull([(x, y, z) for (x, z) in ((-55.6, Z0 + 15.2), (-60.6, Z0 + 15.2), (-60.6, Z0 + 24.0), (-57.0, Z0 + 24.0)) for y in (-1.2, 1.2)], M.LO)   # the rudder panel
for z in (17.0, 20.0, 23.0): dkit.seam(H, M, (-53.0, 1.18, Z0 + z), (-59.8, 1.18, Z0 + z), w=0.2, d=0.12)
H.hull([(x, y, Z0 + 25.4 + dz) for (x, y) in ((-54.6, 0.0), (-61.2, 0.0), (-57.6, 10.0), (-61.4, 10.0), (-57.6, -10.0), (-61.4, -10.0)) for dz in (-0.35, 0.35)], M.ARM)
for sg in (1, -1):
    H.hull([(x, sg * y, z) for (x, z) in ((-57.0, Z0 + 23.2), (-61.8, Z0 + 23.2), (-62.4, Z0 + 28.4), (-59.0, Z0 + 28.4)) for y in (10.0, 10.6)], M.TEAM)   # the end fins
    H.box((-57.4, sg * 10.7, Z0 + 25.4), (0.8, 0.3, 0.5), M.REDL if sg > 0 else M.LENS)
dkit.seam(H, M, (-60.2, -9.8, Z0 + 25.8), (-60.2, 9.8, Z0 + 25.8), w=0.24, d=0.12)
H.box((-63.6, 0, FZ), (0.6, 0.6, 0.6), M.CHROME)                                                           # the tail light
# the tail wheel under the boom
strut(H, (-44.0, 0, Z0 + 5.4), (-45.4, 0, Z0 + 1.6), 0.5, M.DK)
H.box((-45.4, 0, Z0 + 1.6), (1.4, 2.4, 0.5), M.DK)
dkit.gear_wheel(H, M, (-45.8, 0, Z0 + 0.4), 1.6, 1.2, s=1)

# ---- the main gear: trailing arms out of the belly, struts, wheels ---------------------------------------------------------
for sg in (1, -1):
    piv = Vector((24.0, sg * 3.0, Z0 + 1.0)); ax = Vector((19.0, sg * 4.8, Z0 - 5.0))
    strut(H, piv, ax, 0.7, M.GMET, seg=14)
    dkit.ram(H, M, (24.6, sg * 2.6, Z0 + 2.4), (20.2, sg * 4.4, Z0 - 4.0), r=0.55, ext=0.55)
    H.box(tuple(piv), (2.0, 1.6, 1.4), M.DK)
    dkit.gear_wheel(H, M, (19.0, sg * 5.6, Z0 - 5.0), 2.5, 1.6, s=sg)
    H.cyl((19.0, sg * 4.5, Z0 - 5.0), 1.3, 0.5, M.GMET, 'Y', seg=16)
    H.hull([tuple(fpt(x, 5, t, 0.03)) for x in (28.0, 18.0) for t in ((0.55, 0.95) if sg > 0 else (0.05, 0.45))], M.EDGE)   # the open gear well

hull = H.finish(0.22)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('com_star_%d' % s, faction='allies', ring=True), 'com_star', (-32.0 * RH.DU, s * 30 * RH.DU, (Z0 + 8.2) * RH.DU), (0, -s, 0), 3.2, lift=0.1)
RH.run([], prod=None)
