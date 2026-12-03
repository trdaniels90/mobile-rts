"""Allied Mobile Construction Yard, `mcv` for the Allies (RA2 build): an original polygon model built to the Red Horizon
vehicle art standard (docs/vehicle-art-template.md) from the owner's approved Gate 1 concept A, "Crane Carrier" (the left of
the Allied board; visual guidance only, nothing is taken from the picture), its livery matched to the painted Allied
Construction Yard (pics/cy_allies.webp on claude/ra2-terrain-integration: weathered light steel, restrained royal-blue trim,
yellow and black hazard marks). The shared module tools/blender/rh_vehicle.py holds the camera, light, materials, finishing
and production; this file holds only the vehicle's model and its local materials.

  MT_CANVAS=64 python3 -I tools/blender/mcv_hd.py <out> concept [--hi]    dir0_e (front 3/4, the concept's view), dir2_s (front 3/4,
        the other side), dir4_w and dir6_n (rear 3/4, both sides), each with its shadow
  python3 -I tools/blender/mcv_hd.py <out> preview [--hi]    the 8 directions
  (Elevations, clay, parts: tools/blender/preview/parts_render.py. MT_CANVAS=64: the jib and its shadow need it.)

Gate 2 (2026-12-03): the model, approved by the owner at 8a739f5. Gate 3 (2026-12-03): the cassettes' finish darker and rougher
(MC_REV=1 builds the Gate 2 model exactly), the eight directions at R 4. Not packed, not in vehicles/, not in the game.

Design (owner's Gate 2 brief): a low eight-wheeled crane carrier in its stowed travel pose. Four axles in two pairs; a
forward-control cab ahead of them; a long exposed lattice jib, pinned at the rear on a winch house and laid forward over the
deck to rest on a saddle behind the cab, the hook block hanging short from the head and parked in a cradle on the cab roof; two closed panel cassettes (the
Construction Yard's wall and roof panels) on the deck under the jib; outrigger beams recessed into the chassis under the cab
and behind the rear wheels, their hazard-striped ends flush and their feet tucked up. Blue only on the jib, a band along the
deck edge and cassettes, the cab's band and the star plates (the painted Yard's restraint).

Size (design units, 4 a game px): 28.0 long (x -56 rear .. +56 bumper), 16.0 wide (y +-32 at the mirrors; tyres +-28.0,
deck +-29.6); tyres radius 8.6 (4.3 game px across) at axles x -38, -22, 4, 20; deck 19.5 (4.9); cassettes to 37.4 (9.35);
cab roof 37.0 (9.25); jib from its root pin x -48 z 42 to its head x 30 z 50.4, resting on a saddle at x 25.2; its top chord
at the head 53.8 (13.45, the highest point); the hook block parked over the cab's rear (x 32.6), the hook in a roof cradle.
data.js (r 12, size 28 x 16, deploys 'cy') and the simulation are unchanged. No turret or gun layers.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
from mathutils import Vector, Matrix
import bpy

# ---- Local materials: the painted Yard's weathered light steel (a warmer, rougher, more worn grey than the tanks' armour), the
# shared royal blue on the team slot, the Ore Truck's working materials ----------------------------------------------------
RH.MATS[0] = pbr('armour_mcv', (0.40, 0.392, 0.378), ST['metal'] * 0.85, min(0.62, ST['rough'] + 0.08), brushed=1, edge=ST['edge'] * 0.9, dark=ST['dark'],
                 mottle=ST['mottle'] * 1.35, grain=ST['grain'] * 1.2, ao=ST['ao'], panel=ST['panel'] * 1.2, grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 1.3)
RH.MATS[3] = pbr('tyre_mcv', (0.034, 0.034, 0.036), 0.0, 0.78, edge=ST['edge'] * 0.3, grain=ST['grain'] * 1.6, mottle=ST['mottle'] * 0.6, ao=ST['ao'])
RH.MATS[8] = pbr('glass_mcv', (0.012, 0.018, 0.026), 0.0, 0.16, ao=0)
RH.MATS[9] = pbr('rim_mcv', (0.4, 0.41, 0.42), 0.75, 0.36, edge=ST['edge'] * 0.8, ao=ST['ao'] * 0.7, grain=ST['grain'])
YEL = len(RH.MATS); RH.MATS.append(pbr('hazard_mcv', (0.62, 0.40, 0.035), 0.25, 0.5, edge=ST['edge'] * 0.7, dark=ST['dark'] * 0.8, mottle=ST['mottle'] * 1.2,
                                      grain=ST['grain'], ao=ST['ao'], panel=0.06, wear=ST['wear'] * 1.2))
PARK = len(RH.MATS); RH.MATS.append(pbr('parkerized_mcv', (0.05, 0.052, 0.056), 0.65, 0.52, edge=ST['edge'] * 0.6, grain=ST['grain'], ao=ST['ao']))
HOOK = len(RH.MATS); RH.MATS.append(pbr('hooksteel_mcv', (0.3, 0.3, 0.31), 0.9, 0.32, edge=ST['edge'] * 1.2, grain=ST['grain'], ao=ST['ao'], wear=ST['wear']))
LAMPW = len(RH.MATS); RH.MATS.append(pbr('lamp_mcv', (1.0, 0.92, 0.7), 0.0, 0.3, ao=0, emit=(1.0, 0.86, 0.55)))
AMBER = len(RH.MATS); RH.MATS.append(pbr('amber_mcv', (0.9, 0.42, 0.04), 0.0, 0.3, ao=0, emit=(0.95, 0.4, 0.03)))
DK, WHITE, BLK, GLASS, BRIGHT, STEEL = 1, 5, 7, 8, 9, 10
# Gate 3 (owner, 2026-12-03): the two panel cassettes a little darker and rougher, nearer the painted Yard's weathered finish
# (a local material for the cassettes' bodies and ribs only; everything else as approved at Gate 2). MC_REV=1 builds Gate 2's.
REV = int(os.environ.get('MC_REV', '2'))
if REV >= 2:
    CAS = len(RH.MATS); RH.MATS.append(pbr('cassette_mcv', (0.315, 0.307, 0.293), ST['metal'] * 0.7, min(0.72, ST['rough'] + 0.2), brushed=1, edge=ST['edge'] * 0.75,
                                          dark=ST['dark'] * 1.15, mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.6, ao=ST['ao'], panel=ST['panel'] * 1.6, grad=ST['grad'],
                                          bump=ST['bump'] * 1.3, wear=ST['wear'] * 1.5))
else:
    CAS = 0
LAMP = LAMPW

H = Part('hull')
J = Part('jib')            # the lattice in its own object (a finer bevel: thin members)
AX = [-38.0, -22.0, 4.0, 20.0]
WR, WW, YW = 8.6, 7.0, 24.5             # tyre radius, width, the tyres' middle (y): outer face 28.0
DECK0, DECK = 17.5, 19.5                # the deck plate's underside and top
CX0, CX1, CROOF = 30.0, 55.0, 37.0      # cab
ROOT, HEAD = (-48.0, 42.0), (30.0, 50.4)   # the jib's root pin and head (x, z)

def strut(P, p, q, t, mi, t2=None):
    """A square-section member from p to q (t across; t2 at q if tapered): a convex prism."""
    p, q = Vector(p), Vector(q); d = (q - p).normalized()
    a = d.cross(Vector((0, 0, 1))) if abs(d.z) < 0.9 else d.cross(Vector((1, 0, 0)))
    a.normalize(); b = d.cross(a).normalized(); t2 = t if t2 is None else t2
    P.hull([tuple(c + (a * sa + b * sb) * (tt / 2)) for (c, tt) in ((p, t), (q, t2)) for sa in (-1, 1) for sb in (-1, 1)], mi)

def star(P, center, right, up, r, depth, mi):   # a five-pointed star: five points and a pentagon, each a thin convex hull
    c = Vector(center); R_ = Vector(right); U = Vector(up); N = R_.cross(U).normalized() * depth
    pt = lambda a, rr: c + R_ * (rr * math.cos(a)) + U * (rr * math.sin(a))
    outer = [pt(math.pi / 2 + i * 2 * math.pi / 5, r) for i in range(5)]; inner = [pt(math.pi / 2 + math.pi / 5 + i * 2 * math.pi / 5, r * 0.4) for i in range(5)]
    P.hull([tuple(p + N * d) for p in inner for d in (0, 1)], mi)
    for i in range(5): P.hull([tuple(p + N * d) for p in (outer[i], inner[i - 1], inner[i]) for d in (0, 1)], mi)

def stripes(P, x0, x1, y, z0, z1, s, n, mi=BLK):   # black diagonal bars across a hazard face standing at side y (s: which way it faces)
    w = (x1 - x0) / n
    for k in range(n):
        P.hull([(x0 + w * (k + 0.15) + dx, s * (y + 0.12), z) for (dx, z) in ((0, z0), (w * 0.45, z0), (w * 0.35, z1), (-w * 0.1, z1)) if x0 - 0.1 <= x0 + w * (k + 0.15) + dx <= x1 + 0.1]
               + [(x0 + w * (k + 0.15) + dx, s * (y + 0.32), z) for (dx, z) in ((0, z0), (w * 0.45, z0), (w * 0.35, z1), (-w * 0.1, z1)) if x0 - 0.1 <= x0 + w * (k + 0.15) + dx <= x1 + 0.1], mi)

# ---- Chassis: frame rails, cross members, the dark underside, axles --------------------------------------------------------
for s in (1, -1): H.box((-2.0, s * 10.0, 12.0), (104.0, 4.0, 6.0), DK)
H.box((-2.0, 0, 11.0), (100.0, 16.0, 3.0), BLK)
for x in (-46.0, -30.0, -9.0, 12.0, 28.0): H.box((x, 0, 14.0), (2.6, 24.0, 3.0), DK)
for x in AX: H.cyl((x, 0, WR), 1.5, 2 * YW, PARK, 'Y', seg=12)
for s in (1, -1):   # dark wheel wells behind the tyres
    for x0, x1 in ((-48.0, -12.0), (-6.0, 30.0)): H.box(((x0 + x1) / 2, s * 19.6, 12.6), (x1 - x0, 2.0, 9.6), BLK)

# ---- Wheels: eight heavy crane-carrier tyres, chunky tread, dark discs, bright hubs (the Ore Truck's recipe) --------------
for s in (1, -1):
    yo = s * (YW + WW / 2)
    for xc in AX:
        H.cyl((xc, s * YW, WR), WR - 0.4, WW, 3, 'Y', seg=40)
        for k in range(22):
            a = k * 2 * math.pi / 22; o = 1.0 if k % 2 else -1.0
            H.box((xc + (WR - 0.2) * math.cos(a), s * YW + o, WR + (WR - 0.2) * math.sin(a)), (2.0, WW - 2.2, 0.9), 3, ry=-(a + math.pi / 2))
        H.cyl((xc, yo - s * 0.1, WR), WR - 1.3, 0.5, 3, 'Y', seg=40)
        H.cyl((xc, yo + s * 0.05, WR), 5.0, 0.6, WHEEL, 'Y', seg=28)
        H.cyl((xc, yo + s * 0.2, WR), 5.2, 0.3, BRIGHT, 'Y', seg=28)
        H.cyl((xc, yo + s * 0.1, WR), 4.4, 0.7, WHEEL, 'Y', seg=28)
        for k in range(8):
            a = k * math.pi / 4 + 0.2
            H.cyl((xc + 3.0 * math.cos(a), yo + s * 0.5, WR + 3.0 * math.sin(a)), 0.4, 0.3, BRIGHT, 'Y', seg=6)
        H.cyl((xc, yo + s * 0.55, WR), 1.9, 0.8, BRIGHT, 'Y', seg=18); H.cyl((xc, yo + s * 0.95, WR), 0.8, 0.4, DK, 'Y', seg=10)

# ---- The deck: one long low plate over the wheels (it is the mudguard), a blue band along its edge, a dark lip below ------
H.box((-12.5, 0, (DECK0 + DECK) / 2), (87.0, 59.2, DECK - DECK0), 0)
for s in (1, -1):
    H.box((-12.5, s * 29.55, DECK0 + 0.95), (87.0, 0.3, 1.5), TEAM_IDX)                          # blue band on the edge
    H.box((-12.5, s * 28.8, DECK0 - 0.5), (87.0, 1.2, 1.0), DK)                                   # dark lip under it
    for x in (-30.0, -9.0, 12.0): H.box((x, s * 29.75, DECK0 + 0.95), (0.5, 0.2, 1.6), DK)          # plate seams
    # lockers between the axle pairs, a hand rail over them
    H.box((-9.0, s * 26.8, 12.6), (8.4, 2.6, 9.0), 0)
    H.box((-9.0, s * 28.15, 12.6), (6.6, 0.2, 6.8), DK)
    H.box((-9.0, s * 28.3, 14.6), (3.0, 0.3, 0.5), BRIGHT)

# ---- Outriggers, recessed: a box beam in a pocket of the chassis behind the rear wheels and under the cab; the beam's end
# flush with the side, hazard-striped; its jack retracted, the foot pad tucked up under it ----------------------------------
def outrigger(xa, xb, s):
    xm = (xa + xb) / 2
    H.box((xm, s * 26.6, 11.6), (xb - xa + 1.6, 3.0, 9.6), DK)                                    # the pocket's frame
    H.box((xm, s * 27.3, 11.6), (xb - xa, 2.0, 7.6), BLK)                                         # the pocket (dark)
    H.box((xm, s * 27.0, 12.6), (xb - xa - 2.4, 2.4, 4.4), YEL)                                   # the beam's end
    stripes(H, xa + 1.2, xb - 1.2, 28.2, 10.6, 14.6, s, 4)
    H.cyl((xm, s * 26.4, 8.2), 1.3, 3.4, PARK, 'Z', seg=14)                                     # the jack, retracted
    H.cyl((xm, s * 26.4, 6.2), 2.6, 0.8, DK, 'Z', seg=20)                                       # the foot pad, tucked up
for s in (1, -1):
    outrigger(-55.0, -47.2, s)
    outrigger(33.0, 45.0, s)

# ---- Two closed panel cassettes on the deck (the Yard's wall and roof panels), round-topped, ribbed, a blue band -----------
PROF = [(22.5, DECK), (22.5, 31.0), (20.5, 34.4), (16.0, 36.6), (8.0, 37.3), (0.0, 37.4)]
def cas_pts(x, k=1.0, dz=0.0):
    return [(x, sg * y * k, DECK + (z - DECK) * k + dz) for (y, z) in PROF for sg in (1, -1)]
for (x0, x1) in ((-44.0, -12.0), (-10.0, 22.0)):
    H.hull(cas_pts(x0) + cas_pts(x1), CAS)
    for xe in (x0, x1): H.hull(cas_pts(xe - 0.6, 1.03) + cas_pts(xe + 0.6, 1.03), DK)          # end frames
    n = 6
    for k in range(1, n):                                                                       # ribs over the top
        x = x0 + (x1 - x0) * k / n; H.hull(cas_pts(x - 0.35, 1.018) + cas_pts(x + 0.35, 1.018), CAS)
    for s in (1, -1):
        H.box(((x0 + x1) / 2, s * 22.65, 25.6), (x1 - x0 - 1.4, 0.3, 3.0), TEAM_IDX)             # the blue band
        for k in range(n):                                                                      # latches
            H.box((x0 + (x1 - x0) * (k + 0.5) / n, s * 22.75, 29.0), (1.4, 0.3, 0.8), PARK)
        H.box(((x0 + x1) / 2, s * 22.7, 20.6), (x1 - x0 - 1.4, 0.3, 0.6), DK)                     # foot seam
    for y in (-14.0, 14.0):                                                                     # lifting eyes on top
        for x in (x0 + 4.0, x1 - 4.0): H.cyl((x, y, 36.4), 1.0, 0.5, PARK, 'Y', seg=10)
# star plates on the front cassette's sides (blue square, white star), as on the concept
for s in (1, -1):
    H.box((6.0, s * 22.75, 26.0), (9.6, 0.4, 9.0), TEAM_IDX)
    star(H, (6.0, s * 22.98, 26.0), (s * -1.0, 0, 0) if s > 0 else (1.0, 0, 0), (0, 0, 1), 3.6, 0.22, WHITE)
# tie-down straps over the cassettes (dark), clamped to the deck edge
for x in (-28.0, 15.0): H.hull(cas_pts(x - 0.6, 1.035) + cas_pts(x + 0.6, 1.035), DK)

# ---- The winch house at the rear: the jib's root, its pinned brackets and the hoist drum; a counterweight face behind -----
H.hull([(x, y, z) for x in (-56.0, -45.0) for y in (-16.0, 16.0) for z in (DECK, 35.0)], 0)
H.hull([(x, y, z) for x in (-55.4, -45.6) for y in (-15.0, 15.0) for z in (35.0, 36.4)], TEAM_IDX)    # blue cap
H.box((-56.1, 0, 27.0), (0.4, 28.0, 10.0), DK)                                                     # counterweight plates
for z in (23.0, 27.0, 31.0): H.box((-56.3, 0, z), (0.3, 28.0, 0.4), BLK)
for s in (1, -1):
    H.box((-50.5, s * 16.1, 27.0), (6.0, 0.4, 9.0), DK); H.box((-50.5, s * 16.3, 27.0), (4.0, 0.3, 6.4), BLK)   # louvres
    for k in range(4): H.box((-50.5, s * 16.4, 24.6 + k * 1.6), (4.0, 0.3, 0.5), DK)
    # root brackets: twin blue cheek plates either side of the jib's root, the pin through them
    H.hull([(x, s * y, z) for (x, z) in ((-54.0, 36.0), (-43.0, 36.0), (-45.5, 45.0), (-51.0, 45.0)) for y in (6.4, 8.2)], TEAM_IDX)
    H.cyl((ROOT[0], s * 8.7, ROOT[1]), 1.6, 1.0, BRIGHT, 'Y', seg=16)
H.cyl((ROOT[0], 0, ROOT[1]), 0.9, 18.0, BRIGHT, 'Y', seg=12)                                      # the root pin
H.cyl((-51.0, 0, 38.6), 2.6, 11.0, DK, 'Y', seg=20)                                               # hoist drum
for y in (-5.6, 5.6): H.cyl((-51.0, y, 38.6), 3.2, 0.6, PARK, 'Y', seg=20)
for k in range(5): H.cyl((-51.0, -4.0 + k * 2.0, 38.6), 2.75, 0.5, HOOK, 'Y', seg=20)             # wound cable
# rear: bumper with hazard stripes, tail lamps, a ladder at the rear right
H.box((-55.0, 0, 8.6), (2.0, 46.0, 4.0), YEL)
for k in range(6): H.box((-56.05, -19.0 + k * 7.6, 8.6), (0.3, 2.8, 4.2), BLK, rx=math.radians(35))
for s in (1, -1): H.box((-56.2, s * 20.5, 13.6), (0.5, 3.6, 1.6), AMBER); H.box((-55.9, s * 20.5, 13.6), (0.6, 4.4, 2.4), PARK)
for z in (21.0, 24.0, 27.0, 30.0, 33.0): H.box((-56.4, -12.0, z), (0.5, 3.6, 0.45), PARK)
for y in (-10.2, -13.8): H.box((-56.4, y, 27.0), (0.5, 0.5, 14.0), PARK)

# ---- The jib's rest and the hook cradle: two hazard-marked posts behind the cab carry a saddle under the jib; the hook block,
# hanging short from the head sheaves over the cab's rear, is parked in a striped cradle on the cab roof ---------------------
RX, HX = 25.2, 32.6                      # the rest's posts, the hook's line
for s in (1, -1):
    H.hull([(x, s * y, z) for (x, z) in ((RX - 3.0, DECK), (RX + 3.0, DECK), (RX + 1.6, 46.0), (RX - 1.6, 46.0)) for y in (6.4, 8.6)], YEL)
    for k in range(5):
        z0 = DECK + 1.6 + k * 4.6
        H.hull([(x, s * y, z) for (x, z) in ((RX - 2.6, z0), (RX + 2.4, z0 + 2.0), (RX + 2.3, z0 + 3.2), (RX - 2.6, z0 + 1.2)) for y in (8.65, 8.85)], BLK)
H.box((RX, 0, 46.5), (4.4, 18.0, 1.0), DK)                                                         # the saddle
for s in (1, -1): H.box((RX, s * 6.8, 47.5), (4.0, 1.0, 1.4), PARK)                                # its guides
# the cradle on the roof: a striped U bracket; the hook resting in it
for s in (1, -1):
    H.hull([(x, s * y, z) for x in (HX - 2.6, HX + 2.6) for y in (3.0, 4.6) for z in (CROOF + 1.0, CROOF + 4.6)], YEL)
    for k in range(2): H.hull([(HX - 2.2 + k * 2.4 + dx, s * y, z) for (dx, z) in ((0, CROOF + 1.4), (1.0, CROOF + 1.4), (0.4, CROOF + 4.2), (-0.6, CROOF + 4.2)) for y in (4.65, 4.85)], BLK)
H.box((HX, 0, CROOF + 1.5), (5.4, 9.6, 1.0), DK)
# the hook block (striped cheek plates, sheaves inside) and the hook
HB0, HB1 = CROOF + 4.8, CROOF + 9.8
H.hull([(x, y, z) for (x, z) in ((HX - 2.8, HB0), (HX + 2.8, HB0), (HX + 2.2, HB1), (HX - 2.2, HB1)) for y in (-4.2, 4.2)], YEL)
for y in (-4.25, 4.25):
    for k in range(3): H.hull([(x, y + (0.12 if y > 0 else -0.12), z) for (x, z) in ((HX - 2.6, HB0 + 0.6 + k * 1.8), (HX - 0.8, HB0 + 0.6 + k * 1.8), (HX + 2.0, HB0 + 2.4 + k * 1.8), (HX + 0.2, HB0 + 2.4 + k * 1.8))], BLK)
H.cyl((HX, 0, HB1 - 1.6), 1.1, 9.0, BRIGHT, 'Y', seg=14)
H.cyl((HX, 0, HB0 - 0.6), 0.8, 1.4, HOOK, 'Z', seg=12)                                              # swivel
hk = [Vector((HX + 1.7 * math.sin(a), 0, CROOF + 3.4 - 1.7 * math.cos(a))) for a in [math.radians(-100 + k * 30) for k in range(8)]]   # the hook: a bar bent round
strut(H, (HX - 1.67, 0, CROOF + 3.7), (HX, 0, HB0 - 1.2), 1.1, HOOK)
for p, q in zip(hk, hk[1:]): strut(H, p, q, 1.1, HOOK)

# ---- The cab: forward control, ahead of the axles; a lower body, the upper cab with a raked windscreen, front corners
# chamfered; the blue band round it, a grille, headlights, a striped bumper, mirrors, a lamp bar and beacon on the roof -------
def cabsec(x, y, z): return (x, y, z)
CW = 28.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(CX0, CW, 6.0), (CX1 - 2.6, CW, 6.0), (CX1, CW - 3.0, 6.0), (CX0, CW, 22.0), (CX1 - 2.4, CW, 22.0), (CX1 + 0.2, CW - 3.0, 22.0)]], 0)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(CX0, CW - 0.6, 22.0), (CX1 - 2.6, CW - 0.6, 22.0), (CX1 - 0.2, CW - 3.4, 22.0), (CX1 - 3.6, CW - 3.8, CROOF), (CX1 - 5.6, CW - 1.2, CROOF), (CX0, CW - 1.2, CROOF)]], 0)
for s in (1, -1):
    H.hull([(x, s * y, z) for (x, y) in ((CX0 - 0.1, CW + 0.15), (CX1 - 2.5, CW + 0.15), (CX1 + 0.1, CW - 2.85)) for z in (16.4, 19.6)] +
           [(x, s * y, z) for (x, y) in ((CX0 - 0.1, CW - 0.2), (CX1 - 2.5, CW - 0.2), (CX1 - 0.25, CW - 3.1)) for z in (16.4, 19.6)], TEAM_IDX)   # the blue band
    H.box((CX0 + 10.0, s * (CW - 0.45), 29.2), (11.0, 0.3, 6.6), GLASS)                           # door window
    H.box((CX0 + 3.4, s * (CW - 0.6), 29.2), (3.6, 0.3, 6.6), GLASS)                              # rear quarter window
    H.box((CX0 + 6.6, s * (CW + 0.12), 14.0), (0.4, 0.3, 15.0), DK)                               # door seams
    H.box((CX0 + 15.0, s * (CW + 0.12), 14.0), (0.4, 0.3, 15.0), DK)
    H.box((CX0 + 13.0, s * (CW + 0.25), 20.6), (2.0, 0.3, 0.5), BRIGHT)                           # door handle
    H.box((CX0 + 10.5, s * (CW + 0.9), 7.4), (6.0, 1.6, 0.7), PARK)                               # cab step
    # mirrors on arms at the front corners
    strut(H, (CX1 - 5.0, s * (CW - 1.4), 31.0), (CX1 - 4.4, s * 31.0, 30.2), 0.45, PARK)
    H.box((CX1 - 4.4, s * 31.3, 28.4), (0.6, 1.0, 4.0), PARK); H.box((CX1 - 4.0, s * 31.3, 28.4), (0.2, 0.8, 3.4), GLASS)
    H.box((CX1 + 0.05, s * (CW - 5.4), 10.6), (0.5, 4.2, 2.6), LAMP); H.box((CX1 - 0.3, s * (CW - 5.4), 10.6), (0.6, 5.0, 3.4), PARK)   # headlights
    H.box((CX1 - 0.4, s * (CW - 1.6), 20.6), (0.5, 1.6, 1.2), AMBER)                             # side indicator
# the windscreen: two panes on the raked face, a centre pillar
WS = Vector((CROOF - 22.0, 0, 3.4)).normalized()
for (ya, yb) in ((-(CW - 4.6), -1.0), (1.0, CW - 4.6)):
    H.hull([(CX1 - 0.5 - 3.4 * t + WS.x * d, y, 22.6 + (CROOF - 22.6) * t + WS.z * d) for y in (ya, yb) for t in (0.1, 0.86) for d in (0.05, 0.3)], GLASS)
H.box((CX1 - 1.8, 0, 29.4), (0.7, 1.6, 12.6), 0, ry=-math.atan2(3.4, 15.0))
H.box((CX1 + 0.35, 0, 14.0), (0.5, 28.0, 9.0), BLK)                                                # the grille
for k in range(6): H.box((CX1 + 0.6, 0, 10.4 + k * 1.45), (0.4, 27.0, 0.55), DK)
H.box((CX1 + 0.4, 0, 20.4), (0.6, 46.0, 1.4), TEAM_IDX)                                            # blue band across the nose
H.box((55.2, 0, 6.2), (1.6, 52.0, 4.2), YEL)                                                       # bumper
for k in range(7): H.box((56.05, -21.0 + k * 7.0, 6.2), (0.3, 2.8, 4.4), BLK, rx=math.radians(35))
for y in (-8.0, 8.0): H.box((55.9, y, 3.6), (1.0, 2.0, 1.2), PARK)                                 # towing eyes
H.box((CX0 + 9.0, 0, CROOF + 0.6), (16.0, 2 * CW - 6.0, 1.2), 0)                                   # roof plate
H.box((CX1 - 6.6, 0, CROOF + 1.8), (2.0, 26.0, 1.4), PARK)                                         # lamp bar
for y in (-9.0, -3.0, 3.0, 9.0): H.box((CX1 - 5.5, y, CROOF + 1.8), (0.4, 2.6, 1.0), LAMP)
H.cyl((CX0 + 3.0, -14.0, CROOF + 2.1), 1.3, 1.8, AMBER, 'Z', seg=14); H.cyl((CX0 + 3.0, -14.0, CROOF + 1.1), 1.7, 0.6, PARK, 'Z', seg=14)   # beacon
H.cyl((CX0 + 2.0, 18.0, CROOF + 4.0), 0.22, 8.0, PARK, 'Z', seg=6)                                # aerial
# exhaust stack behind the cab, left
H.cyl((CX0 - 1.6, 24.0, 30.0), 1.2, 21.0, PARK, 'Z', seg=14); H.cyl((CX0 - 1.6, 24.0, 40.8), 1.4, 0.8, BLK, 'Z', seg=14)
for z in (26.0, 34.0): H.box((CX0 - 0.6, 24.0, z), (1.6, 0.8, 0.6), PARK)

hull = H.finish(0.5)

# ---- The lattice jib: four chords tapering from root to head, Warren lacing on its sides and top, ties below; a sheave
# head at the front; the hoist cables from the drum along the jib, over the head sheaves and down to the hook block --------
L = math.dist(ROOT, HEAD); ang = math.atan2(HEAD[1] - ROOT[1], HEAD[0] - ROOT[0])
def jp(t, y, h):   # a point on the jib: t 0 at the root pin .. 1 at the head; y across; h above its axis (perpendicular)
    return Vector((ROOT[0] + (HEAD[0] - ROOT[0]) * t - h * math.sin(ang), y, ROOT[1] + (HEAD[1] - ROOT[1]) * t + h * math.cos(ang)))
hw = lambda t: 6.0 - 1.4 * t           # half width
H0, H1 = -2.8, 3.4                    # bottom and top chords about the axis
T0 = 0.06                              # the chords start just ahead of the pin
for y in (1, -1):
    for h in (H0, H1): strut(J, jp(T0, y * hw(T0), h), jp(1.0, y * hw(1.0), h), 1.5, TEAM_IDX)
NP = 13
ts = [T0 + (1.0 - T0) * k / NP for k in range(NP + 1)]
for k, t in enumerate(ts):
    for y in (1, -1): strut(J, jp(t, y * hw(t), H0), jp(t, y * hw(t), H1), 0.8, TEAM_IDX)         # verticals
    strut(J, jp(t, hw(t), H1), jp(t, -hw(t), H1), 0.8, TEAM_IDX)                                  # top ties
    strut(J, jp(t, hw(t), H0), jp(t, -hw(t), H0), 0.8, TEAM_IDX)                                  # bottom ties
    if k < NP:
        tn = ts[k + 1]
        for y in (1, -1):                                                                         # side diagonals (Warren)
            a, b = (H0, H1) if k % 2 == 0 else (H1, H0)
            strut(J, jp(t, y * hw(t), a), jp(tn, y * hw(tn), b), 0.75, TEAM_IDX)
        strut(J, jp(t, hw(t) * (1 if k % 2 else -1), H1), jp(tn, hw(tn) * (-1 if k % 2 else 1), H1), 0.7, TEAM_IDX)   # top diagonals
# the root: a solid boxed section between the cheeks, the pin's boss
J.hull([tuple(jp(t, y * hw(t), h)) for t in (-0.02, T0 + 0.02) for y in (1, -1) for h in (H0 - 0.6, H1 + 0.6)], TEAM_IDX)
# the head: a boxed nose, two bright sheaves, a hazard plate on the tip
J.hull([tuple(jp(t, y * hw(1.0), h)) for t in (0.965, 1.02) for y in (1, -1) for h in (H0 - 0.6, H1 + 0.6)], TEAM_IDX)
hd = jp(1.035, 0, 0.0)
for y in (-2.0, 2.0): J.cyl((hd.x, y, hd.z), 2.4, 1.2, BRIGHT, 'Y', seg=20); J.cyl((hd.x, y, hd.z), 1.0, 1.4, DK, 'Y', seg=12)
J.hull([tuple(jp(t, y * hw(1.0), h)) for t in (1.02, 1.035) for y in (1, -1) for h in (H1 - 1.0, H1 + 0.7)], YEL)
# cables: from the drum's top along under the top chord to the head sheaves, and down to the hook block
for y in (-2.0, 2.0):
    strut(J, Vector((-51.0, y, 41.2)), jp(0.99, y, 2.3), 0.38, BLK)
    strut(J, Vector((hd.x, y, hd.z - 2.2)), Vector((HX, y * 0.6, HB1 - 0.4)), 0.38, BLK)
jib = J.finish(0.18)
objs = [hull, jib]

# ---- Assembly (no turret or gun) -------------------------------------------------------------------------------------
RH.rig(objs, [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
CONCEPT = [('dir0_e', 0.0), ('dir2_s', math.pi / 2), ('dir4_w', math.pi), ('dir6_n', 6 * math.pi / 4)]   # front 3/4 both sides, rear 3/4 both sides
PROD = dict(n=32, zc=0.0, team_index=TEAM_IDX, glow_index=LAMPW)
RH.run(CONCEPT if RH.MODE == 'concept' else [], prod=PROD)
