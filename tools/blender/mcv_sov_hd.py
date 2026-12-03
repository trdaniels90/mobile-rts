"""Soviet Mobile Construction Yard, `mcv` for the Soviets (RA2 build): an original polygon model built to the Red Horizon
vehicle art standard (docs/vehicle-art-template.md) from the owner's approved concept "Gantry Crawler" (the separate Soviet
sheet; visual guidance only, nothing is taken from the picture). The shared module tools/blender/rh_vehicle.py holds the
camera, light, materials, finishing and production; this file holds only the vehicle's model and its local materials.
One unit type with a package per faction, as the Ore Trucks (rhveh.js `VAR`): this is the Soviet `mcv`'s art; the Allied
one is tools/blender/mcv_hd.py.

  MT_CANVAS=64 python3 -I tools/blender/mcv_sov_hd.py <out> concept [--hi]    dir0_e (front 3/4, the concept's view), dir2_s (front 3/4,
        the other side), dir4_w and dir6_n (rear 3/4, both sides), each with its shadow
  python3 -I tools/blender/mcv_sov_hd.py <out> preview [--hi]    the 8 directions
  (Elevations, clay, parts: tools/blender/preview/parts_render.py. MT_CANVAS=64.)

Gate 2 (2026-12-03): the model, approved by the owner at 8a739f5 (unchanged at Gate 3: the eight directions at R 4). Not packed,
not in vehicles/, not in the game.

Design (owner's Gate 2 brief): a heavy tracked carrier in its stowed travel pose. Two continuous tracks the full length, their
front and rear curves bare (the Soviet Ore Truck's lesson: readable at phone zoom), olive steel skirts over the middle; a low
forward cab with a wedge nose and a dark window band; behind it, the Yard itself as a tall stack of closed steel panels,
stepped down toward the cab so the roof line climbs to the rear; two deep-red portal frames clamp the stack, the rear one a
lift frame with its two hydraulic rams on the stack's rear face; the short ochre tower-crane kit (a folded lattice mast
section and its slewing winch) is clamped along each side between the frames, above the track; two stabilizer feet are
retracted into pockets in the striped rear bumper. Nothing stands above the stack but the frames' crossheads: the roof profile
stays clear.

Size (design units, 4 a game px): 28.0 long (x -56 rear bumper .. +54 nose; the idler's teeth to +55.4), 16.0 wide (tracks'
outer faces +-31.2, the skirts' marks +-31.8); tracks 14 wide, top run 17.6 (4.4); deck 20 (5.0); cab roof 30.4 (7.6); the stack from 20 to 54 (13.5)
at the rear, stepped down to 25 (6.25) at its front; the rear crosshead 57.4 (14.35, the highest point); the crane kit z 22..34
at y +-25..30.6. data.js (r 12, size 28 x 16, deploys 'cy') and the simulation are unchanged. No turret or gun layers.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
from mathutils import Vector, Matrix
import bpy

# ---- Local materials: olive working steel for the carrier, grey steel slabs for the Yard's panels, Soviet red (the Heavy
# Tank's and the Soviet Ore Truck's) on the team slot, ochre for the crane kit ------------------------------------------
RED_RGB = (0.33, 0.011, 0.009)
RH.MATS[0] = pbr('olive_ms', (0.205, 0.2, 0.15), 0.5, 0.5, brushed=1, edge=ST['edge'] * 0.9, dark=ST['dark'], mottle=ST['mottle'] * 1.4, grain=ST['grain'] * 1.2,
                 ao=ST['ao'], panel=ST['panel'] * 1.3, grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 1.3)
RH.MATS[TEAM_IDX] = pbr('team_ms', RED_RGB, 0.38, 0.36, edge=ST['edge'] * 0.85, dark=ST['dark'], mottle=ST['mottle'] * 0.8, grain=ST['grain'] * 0.7,
                        ao=ST['ao'], panel=0.1, wear=ST['wear'] * 1.1)
RH.MATS[8] = pbr('glass_ms', (0.012, 0.02, 0.03), 0.0, 0.16, ao=0)
SLAB = len(RH.MATS); RH.MATS.append(pbr('slab_ms', (0.34, 0.335, 0.325), 0.55, 0.5, brushed=1, edge=ST['edge'] * 0.95, dark=ST['dark'], mottle=ST['mottle'] * 1.5,
                                       grain=ST['grain'] * 1.3, ao=ST['ao'], panel=0.16, grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 1.2))
OCHRE = len(RH.MATS); RH.MATS.append(pbr('ochre_ms', (0.56, 0.33, 0.03), 0.3, 0.48, edge=ST['edge'] * 0.8, dark=ST['dark'] * 0.8, mottle=ST['mottle'] * 1.2,
                                        grain=ST['grain'], ao=ST['ao'], panel=0.06, wear=ST['wear'] * 1.2))
YEL = len(RH.MATS); RH.MATS.append(pbr('hazard_ms', (0.62, 0.40, 0.035), 0.25, 0.5, edge=ST['edge'] * 0.7, dark=ST['dark'] * 0.8, mottle=ST['mottle'] * 1.2,
                                      grain=ST['grain'], ao=ST['ao'], panel=0.06, wear=ST['wear'] * 1.2))
PARK = len(RH.MATS); RH.MATS.append(pbr('parkerized_ms', (0.05, 0.052, 0.056), 0.65, 0.52, edge=ST['edge'] * 0.6, grain=ST['grain'], ao=ST['ao']))
ROD = len(RH.MATS); RH.MATS.append(pbr('rod_ms', (0.7, 0.71, 0.73), 0.92, 0.22, edge=ST['edge'], ao=ST['ao'] * 0.6))   # hydraulic rams' chrome
LAMPW = len(RH.MATS); RH.MATS.append(pbr('lamp_ms', (1.0, 0.92, 0.7), 0.0, 0.3, ao=0, emit=(1.0, 0.86, 0.55)))
AMBER = len(RH.MATS); RH.MATS.append(pbr('amber_ms', (0.9, 0.42, 0.04), 0.0, 0.3, ao=0, emit=(0.95, 0.4, 0.03)))
DK, BLK, GLASS, BRIGHT, STEEL = 1, 7, 8, 9, 10
LAMP = LAMPW

H = Part('hull')
K = Part('kit')            # the lattice in its own object (a finer bevel: thin members)
DECK = 20.0
CX0, CX1, CROOF = 24.0, 54.0, 30.4       # cab (its rear, its nose) and roof

def strut(P, p, q, t, mi):
    p, q = Vector(p), Vector(q); d = (q - p).normalized()
    a = d.cross(Vector((0, 0, 1))) if abs(d.z) < 0.9 else d.cross(Vector((1, 0, 0)))
    a.normalize(); b = d.cross(a).normalized()
    P.hull([tuple(c + (a * sa + b * sb) * (t / 2)) for c in (p, q) for sa in (-1, 1) for sb in (-1, 1)], mi)

def hull2d(pts):
    pts = sorted(set(pts)); lo, up = [], []
    cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    for p in pts:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cr(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]

# ---- Running gear (the Soviet Ore Truck's recipe, longer): seven road wheels a side, a raised drive sprocket at the rear and
# an idler at the front, both curves bare; olive skirts over the middle of the run, panelled, bolted to the hull -------------
WR, RW = 5.0, [-40.0 + i * 12.4 for i in range(7)]
TT, YT, TW = 1.2, 24.2, 14.0              # track thickness, its middle (y), width (outer face 31.2)
WZ = WR + TT * 2.1 + 0.3
ENDS = [(-48.6, 10.4, 5.8), (48.4, 10.4, 5.4)]
circ = [(x, WZ, WR + TT * 0.5) for x in RW] + [(x, z, r + TT * 0.5) for (x, z, r) in ENDS]
ring = hull2d([(round(x + r * math.cos(t * math.pi / 90), 4), round(z + r * math.sin(t * math.pi / 90), 4)) for (x, z, r) in circ for t in range(180)])
segs = [(ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring))]
per = sum(math.dist(a, b) for a, b in segs); nl = int(per / 2.4); cx_ = sum(p[0] for p in ring) / len(ring); cz_ = sum(p[1] for p in ring) / len(ring)
def along(u):
    for a, b in segs:
        d = math.dist(a, b)
        if u <= d: t = u / d; return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), (b[0] - a[0]) / d, (b[1] - a[1]) / d
        u -= d
    return segs[-1][1], 1, 0
TOPZ = max(p[1] for p in ring) + TT * 0.5
for s in (1, -1):
    yc = s * YT
    for i in range(nl):
        (x, z), dx, dz = along(i * per / nl)
        nx, nz = dz, -dx
        if nx * (x - cx_) + nz * (z - cz_) < 0: nx, nz = -nx, -nz
        H.box((x, yc, z), (2.3, TW, TT * 2.0), 4, ry=-math.atan2(dz, dx))
        H.box((x + nx * TT * 1.05, yc, z + nz * TT * 1.05), (0.8, TW * 0.82, 0.55), 10, ry=-math.atan2(dz, dx))
        H.box((x + nx * TT * 1.1, yc + s * (TW / 2 - 0.4), z + nz * TT * 1.1), (1.0, 0.8, 0.7), 10, ry=-math.atan2(dz, dx))
    yo = s * (YT + TW / 2 - 0.4)
    for x in RW:
        H.cyl((x, yo - s * 3.4, WZ), WR, 6.8, 3, 'Y', seg=28)
        H.cyl((x, yo + s * 0.1, WZ), WR - 0.9, 0.8, WHEEL, 'Y', seg=28)
        H.cyl((x, yo + s * 0.6, WZ), 1.4, 0.9, 9, 'Y', seg=18); H.cyl((x, yo + s * 1.1, WZ), 0.6, 0.4, 1, 'Y', seg=12)
    for (x, z, r) in ENDS:
        H.cyl((x, yo - s * 3.4, z), r, 6.8, WHEEL, 'Y', seg=28)
        for k in range(12):
            a = k * math.pi / 6
            H.box((x + (r + 0.3) * math.cos(a), yo - s * 3.4, z + (r + 0.3) * math.sin(a)), (1.0, 4.4, 1.0), 4, ry=-a)
        H.cyl((x, yo + s * 0.1, z), r - 1.0, 0.7, TEAM_IDX, 'Y', seg=24); H.cyl((x, yo + s * 0.6, z), 1.6, 0.8, 9, 'Y', seg=16)
    # skirts: over the middle of the run only, both curves bare; olive panels with seams, a dark lower lip, hazard marks at the ends
    sk0, sk1 = -38.0, 38.0; zb = WZ + 1.4
    H.hull([(x, s * y, z) for x in (sk0, sk1) for y in (YT - TW / 2 - 0.2, YT + TW / 2 + 0.3) for z in (TOPZ + 0.3, TOPZ + 1.4)], 0)   # top shelf
    H.hull([(x, s * (YT + TW / 2 + 0.3 - t), z) for x in (sk0 + 1.0, sk1 - 1.0) for t in (0, 0.6) for z in (zb, TOPZ + 0.6)], 0)        # side plate
    H.box(((sk0 + sk1) / 2, s * (YT + TW / 2 + 0.25), zb - 0.3), (sk1 - sk0 - 2.0, 0.7, 0.7), DK)
    for k in range(1, 6): H.box((sk0 + 1.0 + k * (sk1 - sk0 - 2.0) / 6, s * (YT + TW / 2 + 0.35), (zb + TOPZ) / 2), (0.4, 0.2, TOPZ - zb), DK)   # panel seams
    for k in range(6):
        x = sk0 + 1.0 + (k + 0.5) * (sk1 - sk0 - 2.0) / 6
        for z in (zb + 1.2, TOPZ - 0.6): H.cyl((x, s * (YT + TW / 2 + 0.45), z), 0.4, 0.3, BRIGHT, 'Y', seg=8)
    for xe in (sk0 + 3.0, sk1 - 3.0):
        H.box((xe, s * (YT + TW / 2 + 0.4), zb + 2.0), (3.4, 0.25, 2.4), YEL)
        for k in range(2): H.box((xe - 0.8 + k * 1.6, s * (YT + TW / 2 + 0.55), zb + 2.0), (0.5, 0.15, 2.8), BLK, ry=math.radians(35))

# ---- Hull between and over the tracks: belly, the deck (it overhangs the tracks' inner halves) ---------------------------
H.box((-1.0, 0, 13.0), (100.0, 34.0, 7.0), DK)
H.box((-2.0, 0, DECK - 1.0), (104.0, 50.0, 2.0), 0)
H.box((-10.0, 0, 9.0), (80.0, 30.0, 1.0), BLK)

# ---- The low forward cab: a wedge nose, a dark window band, a flat roof with a vent; olive, a red band low on the nose -----
CW = 23.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(CX0, CW, DECK - 2.0), (CX1 - 2.0, CW, 9.0), (CX1, CW - 3.0, 9.0), (CX1 + 0.4, CW - 3.0, 14.0), (CX1 - 2.4, CW, 14.6),
         (CX1 - 3.2, CW - 0.4, 22.0), (CX1 - 1.2, CW - 3.6, 22.0), (CX0, CW, 22.0)]], 0)                  # lower body and glacis
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(CX0, CW - 0.4, 22.0), (CX1 - 3.2, CW - 0.4, 22.0), (CX1 - 1.2, CW - 3.6, 22.0), (CX1 - 7.2, CW - 4.0, CROOF), (CX1 - 8.6, CW - 1.6, CROOF), (CX0, CW - 1.6, CROOF)]], 0)
WS = Vector((CROOF - 22.0, 0, 6.0)).normalized()
H.hull([(CX1 - 1.6 - 6.0 * t + WS.x * d, y, 22.6 + (CROOF - 23.2) * t + WS.z * d) for y in (-(CW - 4.4), CW - 4.4) for t in (0.12, 0.82) for d in (0.05, 0.3)], GLASS)   # window band
for y in (-7.0, 7.0): H.hull([(CX1 - 1.6 - 6.0 * t + WS.x * 0.35, y + dy, 22.6 + (CROOF - 23.2) * t + WS.z * 0.35) for dy in (-0.4, 0.4) for t in (0.05, 0.9)] +
                             [(CX1 - 1.6 - 6.0 * t, y + dy, 22.6 + (CROOF - 23.2) * t) for dy in (-0.4, 0.4) for t in (0.05, 0.9)], 0)   # its pillars
for s in (1, -1):
    H.hull([(CX1 - 1.2 - 2.0 * t + 0.4, s * (CW - 3.6 + 3.2 * t) + s * 0.25 * u, 23.0 + 5.4 * t) for t in (0.1, 0.8) for u in (0, 1)] +
           [(CX1 - 1.2 - 2.0 * t - 1.6, s * (CW - 3.6 + 3.2 * t), 23.0 + 5.4 * t) for t in (0.1, 0.8)], GLASS)                 # corner panes
    H.box((CX0 + 15.0, s * (CW - 0.35), 26.0), (8.0, 0.3, 4.0), GLASS)                               # side window
    H.box((CX0 + 6.0, s * (CW + 0.1), 18.0), (0.4, 0.3, 8.0), DK)                                    # hatch seam
    H.box((CX1 - 0.3, s * (CW - 5.4), 15.4), (0.5, 3.6, 2.2), LAMP); H.box((CX1 - 0.7, s * (CW - 5.4), 15.4), (0.8, 4.4, 3.0), PARK)   # headlights
    for k in range(3): H.box((CX1 - 1.0 - k * 0.1, s * (CW - 12.0 + k * 2.4), 11.6), (0.4, 1.0, 3.6), BLK, ry=math.radians(-12), rx=s * math.radians(35))
    H.box((CX1 - 1.2, s * (CW - 8.0), 11.6), (0.5, 9.6, 3.0), YEL, ry=math.radians(-12))              # hazard plates on the glacis
H.box((CX1 + 0.1, 0, 11.4), (0.6, 18.0, 1.6), TEAM_IDX)                                                # red band on the nose
for k in range(5): H.box((CX1 - 4.0 - k * 1.2, 0, 19.6 + k * 0.05), (0.5, 12.0, 0.4), BLK, ry=math.radians(20))   # louvres on the glacis
H.box((CX0 + 6.0, 0, CROOF + 0.6), (10.0, 34.0, 1.2), 0)                                               # roof plate
H.box((CX0 + 6.0, 0, CROOF + 1.3), (6.0, 14.0, 0.3), BLK)                                              # vent
for k in range(6): H.box((CX0 + 3.6 + k * 1.0, 0, CROOF + 1.5), (0.35, 13.0, 0.3), DK)
H.cyl((CX0 + 3.0, 15.0, CROOF + 1.6), 1.0, 1.6, AMBER, 'Z', seg=12); H.cyl((CX0 + 3.0, 15.0, CROOF + 0.9), 1.4, 0.5, PARK, 'Z', seg=12)
H.cyl((CX0 + 1.4, -16.0, CROOF + 3.5), 0.22, 7.0, PARK, 'Z', seg=6)                                   # aerial
# the engine deck behind the cab: louvres, twin exhausts at its corners
H.hull([(x, y, z) for x in (12.0, CX0) for y in (-24.0, 24.0) for z in (DECK, 25.0)], 0)
H.box((18.0, 0, 25.15), (9.0, 30.0, 0.3), BLK)
for k in range(7): H.box((14.4 + k * 1.2, 0, 25.35), (0.4, 29.0, 0.3), DK)
for y in (-22.0, 22.0):
    H.cyl((CX0 - 1.4, y, 31.0), 1.1, 12.0, PARK, 'Z', seg=12); H.cyl((CX0 - 1.4, y, 36.8), 1.3, 0.6, BLK, 'Z', seg=12)

# ---- The stack: the Yard's closed steel panels, seven courses stepped down toward the cab (the roof line climbs to the rear),
# each a bevelled slab with a seam groove and dark grip slots; the courses' ends staggered a little -------------------------
COURSES = [(20.0, 25.4, -50.0, 11.2, 24.6), (25.4, 30.6, -50.6, 9.2, 25.0), (30.6, 35.8, -50.0, 5.6, 24.4), (35.8, 41.0, -51.0, 1.0, 25.0),
           (41.0, 46.2, -50.2, -6.0, 24.6), (46.2, 50.8, -50.8, -14.0, 24.8), (50.8, 54.6, -49.6, -22.0, 24.2)]
for i, (z0, z1, x0, x1, w) in enumerate(COURSES):
    H.hull([(x, y, z) for x in (x0, x1) for y in (-w, w) for z in (z0 + 0.15, z1 - 0.15)], SLAB)
    H.box(((x0 + x1) / 2, 0, z0 + 0.1), (x1 - x0 - 1.0, 2 * w - 1.0, 0.3), BLK)                       # the joint between courses
    n = max(2, round((x1 - x0) / 16.0))
    for s in (1, -1):
        for k in range(n):                                                                           # grip slots along the sides
            x = x0 + (x1 - x0) * (k + 0.5) / n
            H.box((x, s * (w + 0.05), (z0 + z1) / 2), (3.6, 0.3, 1.4), BLK); H.box((x, s * (w + 0.12), (z0 + z1) / 2 + 0.85), (4.2, 0.2, 0.3), DK)
        for k in range(1, n): H.box((x0 + (x1 - x0) * k / n, s * (w + 0.06), (z0 + z1) / 2), (0.35, 0.2, z1 - z0 - 0.8), DK)   # panel seams
    H.box((x1 + 0.05, 0, (z0 + z1) / 2), (0.3, 2 * w - 6.0, 1.2), BLK)                                # a slot on the stepped front
    for y in (-w * 0.55, w * 0.55): H.box((x1 + 0.1, y, (z0 + z1) / 2), (0.2, 0.6, z1 - z0 - 1.2), DK)
# the top course's lifting points
for x in (-44.0, -28.0):
    for y in (-14.0, 14.0): H.cyl((x, y, 54.9), 1.1, 0.6, PARK, 'Z', seg=12); H.cyl((x, y, 55.4), 0.5, 0.6, BRIGHT, 'Z', seg=8)

# ---- Two deep-red portal frames clamp the stack: the middle one ahead of the crane kit, the rear lift frame on the stack's rear
# face with its two hydraulic rams. Faceted uprights, wider at the foot, a crosshead over the stack, clamp pads inside -------
def portal(xa, xb, ztop, rear=False):
    for s in (1, -1):
        H.hull([(x, s * y, z) for (x, z) in ((xa - 1.2, DECK - 1.0), (xb + 1.2, DECK - 1.0), (xb, ztop), (xa, ztop)) for y in (25.6, 30.2)], TEAM_IDX)   # upright
        H.hull([(x, s * y, z) for (x, z) in ((xa - 1.6, DECK - 1.0), (xb + 1.6, DECK - 1.0), (xb + 0.6, DECK + 5.0), (xa - 0.6, DECK + 5.0)) for y in (25.4, 30.8)], TEAM_IDX)   # foot
        H.box(((xa + xb) / 2, s * 30.35, ztop - 6.0), (xb - xa - 2.0, 0.3, 3.4), YEL)                  # hazard patch
        for k in range(2): H.box(((xa + xb) / 2 - 1.0 + k * 2.0, s * 30.5, ztop - 6.0), (0.5, 0.15, 4.0), BLK, ry=math.radians(35))
        for z in (DECK + 3.0, ztop - 2.0):
            for x in (xa + 1.0, xb - 1.0): H.cyl((x, s * 30.35, z), 0.45, 0.4, BRIGHT, 'Y', seg=8)
        for z in (30.0, 42.0):
            if z < ztop - 4.0: H.box(((xa + xb) / 2, s * 25.3, z), (xb - xa - 1.2, 0.8, 3.0), PARK)   # clamp pads on the stack
    H.hull([(x, y, z) for x in (xa, xb) for y in (-30.2, 30.2) for z in (ztop, ztop + 2.8)], TEAM_IDX)    # crosshead
    H.box(((xa + xb) / 2, 0, ztop + 2.9), (xb - xa - 2.0, 40.0, 0.4), DK)
    for y in (-18.0, 0.0, 18.0): H.box(((xa + xb) / 2, y, ztop + 1.4), (xb - xa + 0.3, 1.0, 1.6), DK)   # ribs
    for y in (-25.0, 25.0): H.hull([(x, y + dy, z) for x in ((xa + xb) / 2 - 1.2, (xa + xb) / 2 + 1.2) for dy in (-0.5, 0.5) for z in (ztop + 2.8, ztop + 4.4)], TEAM_IDX)   # lugs
portal(-12.0, -4.0, 46.2)                 # (the middle frame's crosshead sits on course 5 at its step)
portal(-54.6, -50.4, 54.6, rear=True)     # the rear lift frame, behind the stack's rear face
# the rear frame's rams: two hydraulic cylinders on the stack's rear face, a red cross beam low between the uprights
for y in (-13.0, 13.0):
    H.cyl((-52.8, y, 28.0), 1.8, 16.0, PARK, 'Z', seg=16); H.cyl((-52.8, y, 41.5), 1.0, 11.0, ROD, 'Z', seg=14)
    H.cyl((-52.8, y, 47.6), 1.6, 2.0, TEAM_IDX, 'Z', seg=14); H.cyl((-52.8, y, 20.6), 2.2, 1.6, DK, 'Z', seg=14)
    H.box((-53.2, y, 48.8), (2.6, 3.2, 2.4), TEAM_IDX)                                                # the ram's head clamp
H.hull([(x, y, z) for x in (-54.6, -50.4) for y in (-30.2, 30.2) for z in (DECK + 1.0, DECK + 4.0)], TEAM_IDX)   # low beam
H.box((-54.75, 0, DECK + 2.5), (0.3, 40.0, 1.6), DK)

# ---- Rear: the bumper, hazard-striped, with two stabilizer feet retracted into pockets (pad, jack, guide); tail lamps -------
H.box((-54.0, 0, 12.4), (4.0, 50.0, 7.2), 0)
H.box((-56.05, 0, 9.6), (0.3, 50.0, 2.6), YEL)
for k in range(8): H.box((-56.15, -21.0 + k * 6.0, 9.6), (0.2, 2.0, 3.0), BLK, rx=math.radians(35))
for y in (-12.0, 12.0):
    H.box((-55.6, y, 14.0), (1.4, 10.0, 5.0), BLK)                                                    # the pocket
    H.box((-55.0, y, 16.6), (2.4, 10.8, 0.8), DK)                                                     # its lintel
    H.box((-55.3, y, 12.4), (2.2, 8.4, 1.4), DK)                                                      # the foot pad, folded up
    for yy in (y - 3.2, y + 3.2): H.box((-56.1, yy, 12.4), (0.2, 1.6, 1.2), YEL)
    H.cyl((-54.6, y, 14.6), 1.0, 2.6, ROD, 'Z', seg=12)                                               # the jack's rod above it
for s in (1, -1): H.box((-56.1, s * 22.0, 14.4), (0.3, 3.4, 1.6), AMBER); H.box((-55.85, s * 22.0, 14.4), (0.6, 4.2, 2.4), PARK)
for z in (23.0, 26.0, 29.0, 32.0, 35.0, 38.0): H.box((-54.9, 21.0, z), (0.5, 3.6, 0.45), PARK)          # ladder up the rear frame
hull = H.finish(0.5)

# ---- The tower-crane kit, one along each side between the frames, above the track: a short ochre lattice mast section laid
# flat (four chords, Warren lacing), a slewing winch drum at its front, clamped to the stack by grey brackets -----------------
KX0, KX1, KZ0, KZ1 = -47.0, -17.0, 22.6, 33.4
for s in (1, -1):
    yi, yo = 25.2, 30.6
    for y in (yi, yo):
        for z in (KZ0, KZ1): strut(K, (KX0, s * y, z), (KX1, s * y, z), 1.4, OCHRE)
    NP = 6; xs = [KX0 + (KX1 - KX0) * k / NP for k in range(NP + 1)]
    for k, x in enumerate(xs):
        strut(K, (x, s * yo, KZ0), (x, s * yo, KZ1), 0.8, OCHRE); strut(K, (x, s * yi, KZ1), (x, s * yo, KZ1), 0.8, OCHRE)
        strut(K, (x, s * yi, KZ0), (x, s * yo, KZ0), 0.8, OCHRE)
        if k < NP:
            a, b = (KZ0, KZ1) if k % 2 == 0 else (KZ1, KZ0)
            strut(K, (x, s * yo, a), (xs[k + 1], s * yo, b), 0.75, OCHRE)
            strut(K, (x, s * yi, KZ1), (xs[k + 1], s * yo, KZ1), 0.7, OCHRE)
    for x in (KX0, KX1): K.hull([(xx, s * y, z) for xx in (x - 0.8, x + 0.8) for y in (yi - 0.2, yo + 0.2) for z in (KZ0 - 0.8, KZ1 + 0.8)], OCHRE)   # end plates
    # the slewing winch: an ochre drum with flanges and a gear ring, on a plate ahead of the mast section
    K.hull([(x, s * y, z) for x in (KX1 + 0.8, -12.8) for y in (yi - 0.2, yo + 0.2) for z in (KZ0 - 0.8, KZ0 + 0.4)], DK)
    K.cyl((-15.0, s * (yi + yo) / 2, 28.0), 3.2, yo - yi, OCHRE, 'Y', seg=24)
    for y in (yi + 0.4, yo - 0.4): K.cyl((-15.0, s * y, 28.0), 4.2, 0.6, OCHRE, 'Y', seg=24)
    K.cyl((-15.0, s * (yo + 0.2), 28.0), 1.4, 0.6, BRIGHT, 'Y', seg=14)
    for k in range(4): K.cyl((-15.0, s * (yi + 1.6 + k * 0.9), 28.0), 3.45, 0.45, DK, 'Y', seg=24)   # wound cable
    # grey clamps from the stack to the chords
    for x in (-41.0, -29.0, -21.0):
        for z in (KZ0, KZ1): K.hull([(xx, s * y, zz) for xx in (x - 1.0, x + 1.0) for y in (24.4, yo + 0.4) for zz in (z - 1.2, z + 1.2)], PARK)
kit = K.finish(0.18)
objs = [hull, kit]

# ---- Assembly (no turret or gun) -------------------------------------------------------------------------------------
RH.rig(objs, [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
CONCEPT = [('dir0_e', 0.0), ('dir2_s', math.pi / 2), ('dir4_w', math.pi), ('dir6_n', 6 * math.pi / 4)]   # front 3/4 both sides, rear 3/4 both sides
PROD = dict(n=32, zc=0.0, team_index=TEAM_IDX, glow_index=LAMPW)
RH.run(CONCEPT if RH.MODE == 'concept' else [], prod=PROD)
