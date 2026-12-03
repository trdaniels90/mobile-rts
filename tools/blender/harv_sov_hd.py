"""Soviet tracked Ore Truck, `harv` for the Soviets (RA2 build): an original polygon model built to the Red Horizon vehicle art
standard (docs/vehicle-art-template.md) from the owner's concept (tools/blender/reference/harv/soviet/gate1/concept_soviet.png:
visual guidance only; nothing is taken from the picture; it draws wheels, the approved design has wide tracks) and the approved
Gate 1 sheet's layout (gate1_sheet.png there, docs/NOTES.md). The shared module tools/blender/rh_vehicle.py holds the camera,
light, materials, finishing and production; this file holds only the truck's model and its local materials.

  python3 -I tools/blender/harv_sov_hd.py <out> concept [--hi]    dir2_s, dir0_e, dir6_n (the Refinery unloading pose), dir5_nw,
        dir3_sw (the left side), dir7_ne (the right side: the intake trough), each with its shadow
  python3 -I tools/blender/harv_sov_hd.py <out> preview [--hi]    the 8 directions
  HV_LOAD=1: the loaded look (the heap in the hopper and ore riding the elevator's belt). (Elevations, clay, parts:
  tools/blender/preview/parts_render.py.)

  python3 -I tools/blender/harv_sov_hd.py <layers> production            Gate 3: the empty truck's 32 facings (one hull sheet)
  HV_LOAD=1 python3 -I tools/blender/harv_sov_hd.py <layers> overlay     the ore overlay's 32 facings into the same dir (heap/)
  HV_LOAD=1 python3 -I tools/blender/harv_sov_hd.py <layers> loadref     the whole loaded truck's 32 facings (the overlay check)
  HV_LOAD=1 python3 -I tools/blender/harv_sov_hd.py <dir> cameo --hi     the build-menu picture (loaded)

Gate 2 (2026-12-02): the model, approved by the owner at ad0e9a8. Gate 3 (2026-12-03): production (the empty truck: one hull
sheet), the ore overlay and the cameo, the Allied truck's steps; packed for review only (not in vehicles/, not in the game).

Design (owner's Gate 2 brief): a heavy Soviet mining machine on two wide continuous tracks whose front and rear curves are open
(sprocket and idler bare, short skirts only over the middle of the top run) so the tracks read at phone zoom; a full-width spiked
cutter drum between red armoured cheeks with lamps and low hazard stripes; a low faceted cab set left of the middle, twin
exhausts behind it; the ore path in the open: an intake trough from the drum housing back along the cab's right side to the foot
of an exposed elevator (an open ribbed belt between steel rails) that climbs behind the cab to a head pulley over the hopper's
front wall; a broad flared hopper (gold stars on its red sides), its steel lip visible all round when loaded.

Size (design units, 4 a game px; Gate 1): 24.0 long (drum spikes +48 to the rear bumper -48), 14.8 wide (tracks' outer faces
+-29.6, cheeks +-29.6, the hopper's lip +-29.4); tracks 13.6 wide (y 16..29.6), x -46.4..+25.6, top run 13.6 up; drum axis x 38,
z 9.6, spikes to radius 9.6, 49.6 wide; cab x 11.2..29.6, y -9.6..+18.4, roof 28 (7.0); trough y -24..-11, from x 30 z 14 to x 7
z 21; elevator y -13.6..+0.8 from its foot x 9 z 18 to its head x -6 z 40 (10.0, the highest point); hopper x -47.2..-5.6, floor
17.0 (4.25, over the tracks), flared walls from +-24 to +-29.2 at the rim 34.4 (8.6), lip 35.6 (8.9), front wall 36.8 (9.2); heap crown about 39.6
(9.9). data.js (r 10, size 24 x 15, capacity 1000) and the simulation are unchanged. No turret or gun layers.
"""
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
from mathutils import Vector, Matrix
import bpy

LOADED = os.environ.get('HV_LOAD', '0') == '1'

# ---- Local materials: Soviet red (the btr's and Heavy Tank's) on the team slot, the Allied truck's working materials -----
RED_RGB = (0.33, 0.011, 0.009)
RH.MATS[TEAM_IDX] = pbr('team_hs', RED_RGB, 0.38, 0.36, edge=ST['edge'] * 0.85, dark=ST['dark'], mottle=ST['mottle'] * 0.8, grain=ST['grain'] * 0.7,
                        ao=ST['ao'], panel=0.1, wear=ST['wear'] * 1.1)
RH.MATS[8] = pbr('glass_hs', (0.012, 0.02, 0.03), 0.0, 0.16, ao=0)
YEL = len(RH.MATS); RH.MATS.append(pbr('hazard_hs', (0.62, 0.40, 0.035), 0.25, 0.5, edge=ST['edge'] * 0.7, dark=ST['dark'] * 0.8, mottle=ST['mottle'] * 1.2,
                                      grain=ST['grain'], ao=ST['ao'], panel=0.06, wear=ST['wear'] * 1.2))
PARK = len(RH.MATS); RH.MATS.append(pbr('parkerized_hs', (0.05, 0.052, 0.056), 0.65, 0.52, edge=ST['edge'] * 0.6, grain=ST['grain'], ao=ST['ao']))
DSTEEL = len(RH.MATS); RH.MATS.append(pbr('drum_hs', (0.2, 0.2, 0.21), 0.85, 0.38, edge=ST['edge'] * 1.1, dark=ST['dark'], grain=ST['grain'] * 1.3, ao=ST['ao']))
SPIKE = len(RH.MATS); RH.MATS.append(pbr('spike_hs', (0.42, 0.4, 0.37), 0.9, 0.3, edge=ST['edge'] * 1.3, grain=ST['grain'], ao=ST['ao'], wear=ST['wear']))
LINER = len(RH.MATS); RH.MATS.append(pbr('liner_hs', (0.07, 0.068, 0.064), 0.6, 0.6, edge=ST['edge'] * 0.5, mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 1.8,
                                        ao=ST['ao'], dark=ST['dark'], wear=ST['wear']))
BELT = len(RH.MATS); RH.MATS.append(pbr('belt_hs', (0.035, 0.034, 0.033), 0.1, 0.8, edge=ST['edge'] * 0.4, grain=ST['grain'] * 1.6, ao=ST['ao']))
ORE = len(RH.MATS); RH.MATS.append(pbr('ore_hs', (0.58, 0.35, 0.04), 0.45, 0.48, edge=ST['edge'] * 1.2, mottle=ST['mottle'] * 1.5, grain=ST['grain'] * 2.0, ao=ST['ao']))
ORED = len(RH.MATS); RH.MATS.append(pbr('ored_hs', (0.24, 0.15, 0.04), 0.3, 0.6, edge=ST['edge'] * 0.8, mottle=ST['mottle'] * 1.5, grain=ST['grain'] * 2.0, ao=ST['ao']))
GOLD = len(RH.MATS); RH.MATS.append(pbr('gold_hs', (0.62, 0.42, 0.07), 0.8, 0.32, edge=ST['edge'], ao=ST['ao']))   # the stars (not team colour)
LAMPW = len(RH.MATS); RH.MATS.append(pbr('lamp_hs', (1.0, 0.92, 0.7), 0.0, 0.3, ao=0, emit=(1.0, 0.86, 0.55)))
AMBER = len(RH.MATS); RH.MATS.append(pbr('amber_hs', (0.9, 0.42, 0.04), 0.0, 0.3, ao=0, emit=(0.95, 0.4, 0.03)))
DK, BLK, GLASS, BRIGHT, STEEL = 1, 7, 8, 9, 10
LAMP = LAMPW

H = Part('hull')
CX0, CX1, CYR, CYL, CF, CROOF = 11.2, 29.6, -9.6, 18.4, 15.2, 28.0     # cab (y right, y left), its floor and roof
HX0, HX1, HF, HRIM = -47.2, -5.6, 17.0, 34.4                         # hopper (its floor over the tracks' top run)
DX, DZ, DR, DY = 38.0, 9.6, 9.6, 24.6                                # drum axis, spike radius, half width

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

# ---- Running gear: two wide continuous tracks, six road wheels a side, a raised drive sprocket at the rear and an idler at the
# front, the curves at both ends open (the owner: readable at phone zoom). Short red skirts only over the middle of the top run.
WR, RW = 4.6, [-34.0 + i * 9.4 for i in range(6)]          # road wheels (radius, x)
TT, YT, TW = 1.2, 21.6, 13.6                                # track thickness, its middle (y), width (outer face 28.4; hubs and skirts to 29.6)
WZ = WR + TT * 2.1 + 0.3                                   # (the grousers' tips on the ground)
ENDS = [(-39.6, 10.0, 5.2), (20.4, 10.4, 5.0)]              # sprocket (rear) and idler (front): x, z, r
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
        H.box((x, yc, z), (2.3, TW, TT * 2.0), 4, ry=-math.atan2(dz, dx))                            # link
        H.box((x + nx * TT * 1.05, yc, z + nz * TT * 1.05), (0.8, TW * 0.82, 0.55), 10, ry=-math.atan2(dz, dx))   # grouser
        H.box((x + nx * TT * 1.1, yc + s * (TW / 2 - 0.4), z + nz * TT * 1.1), (1.0, 0.8, 0.7), 10, ry=-math.atan2(dz, dx))  # end connector
    yo = s * (YT + TW / 2 - 0.4)                              # the wheels' outer face
    for x in RW:   # rubber-rimmed steel road wheels, a dark disc and a bright hub
        H.cyl((x, yo - s * 3.4, WZ), WR, 6.8, 3, 'Y', seg=32)
        H.cyl((x, yo + s * 0.1, WZ), WR - 0.9, 0.8, WHEEL, 'Y', seg=32)
        H.cyl((x, yo + s * 0.6, WZ), 1.5, 0.9, 9, 'Y', seg=20); H.cyl((x, yo + s * 1.1, WZ), 0.6, 0.4, 1, 'Y', seg=12)
    for (x, z, r) in ENDS:                                    # sprocket and idler: toothed dark discs, a red hub ring, a bright cap
        H.cyl((x, yo - s * 3.4, z), r, 6.8, WHEEL, 'Y', seg=28)
        for k in range(12):
            a = k * math.pi / 6
            H.box((x + (r + 0.3) * math.cos(a), yo - s * 3.4, z + (r + 0.3) * math.sin(a)), (1.0, 4.4, 1.0), 4, ry=-a)
        H.cyl((x, yo + s * 0.1, z), r - 1.0, 0.7, TEAM_IDX, 'Y', seg=24); H.cyl((x, yo + s * 0.6, z), 1.6, 0.8, 9, 'Y', seg=16)
    # skirts: over the middle of the top run only (both curves left bare), red with a dark lower lip, bolted to the hull
    sk0, sk1 = -30.0, 12.0
    H.hull([(x, s * y, z) for x in (sk0, sk1) for y in (YT - TW / 2 - 0.2, YT + TW / 2 + 0.3) for z in (TOPZ + 0.3, TOPZ + 1.4)], TEAM_IDX)
    H.hull([(x, s * (YT + TW / 2 + 0.3 - t), z) for x in (sk0 + 1.0, sk1 - 1.0) for t in (0, 0.6) for z in (TOPZ - 2.6, TOPZ + 0.4)], TEAM_IDX)
    H.box(((sk0 + sk1) / 2, s * (YT + TW / 2 + 0.2), TOPZ - 2.8), (sk1 - sk0 - 2.0, 0.6, 0.6), DK)
    for x in (sk0 + 4, (sk0 + sk1) / 2, sk1 - 4): H.cyl((x, s * (YT + TW / 2 + 0.45), TOPZ - 0.8), 0.45, 0.3, BRIGHT, 'Y', seg=8)

# ---- Hull between the tracks: the belly and deck under the cab and hopper, the drum housing's frame ---------------------------
H.box((-11.0, 0, 11.6), (72.0, 31.0, 6.4), DK)
H.box((-11.0, 0, 14.6), (72.0, 33.0, 1.4), 0)                                                   # deck plate
H.box((-20.0, 0, 8.2), (50.0, 26.0, 1.0), BLK)                                                  # dark underside

# ---- The cutter drum: a dark core, five rings of steel spikes (pyramids), the spikes staggered ring to ring ---------------
H.cyl((DX, 0, DZ), 5.6, 2 * DY, DK, 'Y', seg=32)
for i in range(6): H.cyl((DX, -DY + 2.4 + i * (2 * DY - 4.8) / 5, DZ), 6.6, 1.6, DSTEEL, 'Y', seg=32)   # ring collars
NR, NS = 5, 8
for i in range(NR):
    y = -DY + 4.6 + i * (2 * DY - 9.2) / (NR - 1)
    for k in range(NS):
        a = k * 2 * math.pi / NS + (i % 2) * math.pi / NS
        c, sn = math.cos(a), math.sin(a)
        base = [(DX + 6.2 * c + 1.5 * sn * u, y + 1.5 * v, DZ + 6.2 * sn - 1.5 * c * u) for u in (-1, 1) for v in (-1, 1)]
        H.hull(base + [(DX + (DR - 0.2) * c, y, DZ + (DR - 0.2) * sn)], SPIKE)
# armoured cheeks either side (red, faceted), a lamp in each, a hazard stripe low, a bearing boss inside
for s in (1, -1):
    prof = [(25.6, 2.4), (47.2, 3.2), (48.0, 16.8), (42.4, 20.8), (25.6, 20.8)]
    H.hull([(x, s * y, z) for (x, z) in prof for y in (DY + 0.4, 29.6)], TEAM_IDX)
    H.hull([(x, s * y, z) for (x, z) in ((44.0, 17.4), (47.4, 16.2), (42.6, 20.4), (40.0, 20.4)) for y in (DY + 1.2, 28.8)], 0)   # steel top plate
    H.box((47.9, s * 27.2, 12.6), (0.6, 3.6, 2.8), LAMP); H.box((47.5, s * 27.2, 12.6), (1.0, 4.4, 3.6), PARK)   # cheek lamps (headlights)
    H.box((47.7, s * 27.2, 5.0), (0.6, 4.6, 3.2), YEL)
    for k in range(2): H.box((48.05, s * (25.8 + k * 2.6), 5.0), (0.25, 1.0, 3.6), BLK, rx=math.radians(35))
    H.cyl((DX, s * (DY + 0.2), DZ), 3.4, 1.2, BRIGHT, 'Y', seg=20)
# hood over the drum, joined to the cheeks; a hazard-striped front edge
for k in range(6):
    a0 = math.radians(60 + k * 20); a1 = math.radians(60 + (k + 1) * 20)
    H.hull([(DX + r * math.cos(a), y, DZ + r * math.sin(a)) for a in (a0, a1) for r in (10.2, 11.6) for y in (-DY - 0.4, DY + 0.4)], TEAM_IDX if k else YEL)
for k in range(6): H.box((DX + 5.4, -20 + k * 8, DZ + 9.6), (2.6, 3.4, 0.4), BLK, ry=-math.radians(60))

# ---- The low cab: faceted, set left of the middle; a raked windscreen in three panes, roof lamps, a star on the nose ----------
H.hull([(x, y, z) for (x, z) in ((CX0, CF), (CX1, CF), (CX1 + 0.6, 21.0), (CX0, 21.0)) for y in (CYR, CYL)], TEAM_IDX)   # lower cab
H.hull([(x, y, z) for (x, z) in ((CX0, 21.0), (CX1 + 0.6, 21.0), (CX1 - 3.2, CROOF), (CX0, CROOF)) for y in (CYR + 0.6, CYL - 0.6)], TEAM_IDX)
H.hull([(x, y, z) for (x, z) in ((CX0 + 0.8, CROOF), (CX1 - 4.4, CROOF), (CX1 - 5.6, CROOF + 1.2), (CX0 + 1.8, CROOF + 1.2)) for y in (CYR + 1.6, CYL - 1.6)], 0)   # roof plate
WS = Vector((CROOF - 21.6, 0, 3.6)).normalized()
for (ya, yb) in ((CYR + 1.6, CYR + 9.0), (CYR + 9.6, CYL - 9.6), (CYL - 9.0, CYL - 1.6)):         # three panes
    H.hull([(CX1 + 0.2 - 3.4 * t + WS.x * d, y, 21.8 + (CROOF - 22.4) * t + WS.z * d) for y in (ya, yb) for t in (0.12, 0.85) for d in (0.05, 0.3)], GLASS)
for y in (CYR + 0.8, CYL - 0.8):
    H.box((CX0 + 7.0, y + (0.05 if y > 0 else -0.05), 24.6), (9.0, 0.3, 3.6), GLASS)             # side windows
H.box((CX1 + 0.7, 4.4, 18.0), (0.4, 22.0, 5.0), BLK)                                              # grille
for k in range(4): H.box((CX1 + 0.95, 4.4, 16.2 + k * 1.2), (0.3, 21.0, 0.45), DK)
H.box((CX1 - 4.6, 4.4, CROOF + 1.9), (2.0, 16.0, 1.4), PARK)                                      # roof lamp bar
for y in (-1.0, 4.4, 9.8): H.box((CX1 - 3.5, y, CROOF + 1.9), (0.4, 3.0, 1.0), LAMP)
H.cyl((CX0 + 2.6, 14.0, CROOF + 3.0), 0.22, 7.0, PARK, 'Z', seg=6)                               # aerial
def star(center, right, up, r, depth, mi):   # a five-pointed star: five points and a pentagon, each a thin convex hull
    c = Vector(center); R_ = Vector(right); U = Vector(up); N = R_.cross(U).normalized() * depth
    pt = lambda a, rr: c + R_ * (rr * math.cos(a)) + U * (rr * math.sin(a))
    outer = [pt(math.pi / 2 + i * 2 * math.pi / 5, r) for i in range(5)]; inner = [pt(math.pi / 2 + math.pi / 5 + i * 2 * math.pi / 5, r * 0.4) for i in range(5)]
    H.hull([tuple(p + N * d) for p in inner for d in (0, 1)], mi)
    for i in range(5): H.hull([tuple(p + N * d) for p in (outer[i], inner[i - 1], inner[i]) for d in (0, 1)], mi)
star((CX1 + 1.0, 4.4, 18.6), (0, 1, 0), (0, 0, 1), 2.4, 0.3, GOLD)                               # on the grille's front
# twin exhausts behind the cab (left), red bands
for y in (14.4, 9.6):
    H.cyl((9.2, y, 30.0), 1.2, 14.0, PARK, 'Z', seg=14); H.cyl((9.2, y, 30.0), 1.35, 1.6, TEAM_IDX, 'Z', seg=14)
    H.cyl((9.2, y, 37.2), 1.4, 0.6, BLK, 'Z', seg=14)
# handrails (yellow) round the cab's back deck
for y in (CYL - 1.0,): H.box((8.0, y, 18.6), (6.0, 0.4, 0.4), YEL)
for x in (5.4, 10.6): H.box((x, CYL - 1.0, 16.9), (0.4, 0.4, 3.4), YEL)

# ---- The ore path, in the open: intake trough (drum housing -> along the cab's right side), the exposed elevator --------
TY0, TY1 = -24.0, -11.2
def trough_pt(t, y, h):   # along the trough: t 0 at the drum housing (x 30, z 14) .. 1 at the elevator's foot (x 7, z 21)
    return (30.0 + (7.0 - 30.0) * t, y, 14.0 + 7.0 * t + h)
H.hull([trough_pt(t, y, h) for t in (0, 1) for y in (TY0, TY1) for h in (0, 1.0)], 0)                        # its floor
for y in (TY0, TY1 - 0.9): H.hull([trough_pt(t, yy, h) for t in (0, 1) for yy in (y, y + 0.9) for h in (0, 4.0)], TEAM_IDX)   # side walls
H.hull([trough_pt(t, y, 1.05) for t in (0.02, 0.98) for y in (TY0 + 1.0, TY1 - 1.0)], LINER)                  # worn inside
for t in (0.2, 0.45, 0.7, 0.95): H.hull([trough_pt(t + dt, y, h) for dt in (-0.012, 0.012) for y in (TY0 - 0.3, TY1 + 0.3) for h in (-0.3, 4.3)], DK)   # ribs
H.hull([(x, y, z) for x in (26.0, 33.0) for y in (TY0, -16.0) for z in (10.0, 17.0)], DK)                    # the drum housing's mouth
EY0, EY1 = -13.6, 0.8
EF, EH = (9.4, 18.0), (-6.0, 38.2)                       # the elevator's foot and head (x, z)
ang = math.atan2(EH[1] - EF[1], EH[0] - EF[0]); L_ = math.dist(EF, EH)
def el(t, y, h):   # a point along the elevator: t 0 at the foot .. 1 at the head, h above its belt line
    return (EF[0] + (EH[0] - EF[0]) * t + h * math.cos(ang + math.pi / 2), y, EF[1] + (EH[1] - EF[1]) * t + h * math.sin(ang + math.pi / 2))
for y in (EY0, EY1 - 1.2):                                                                                       # side rails (box girders)
    H.hull([el(t, yy, h) for t in (0, 1) for yy in (y, y + 1.2) for h in (-1.6, 1.6)], STEEL)
H.hull([el(t, y, h) for t in (0.02, 0.98) for y in (EY0 + 1.2, EY1 - 1.2) for h in (-0.4, 0.2)], BELT)          # the belt
for k in range(16):                                                                                              # cleats on the belt
    t = 0.04 + k * 0.058
    H.hull([el(t + dt, y, h) for dt in (-0.006, 0.006) for y in (EY0 + 1.4, EY1 - 1.4) for h in (0.2, 1.0)], DK)
for k in range(5):                                                                                               # rail stiffeners
    t = 0.1 + k * 0.2
    for y in (EY0 - 0.1, EY1 + 0.1): H.hull([el(t + dt, yy, h) for dt in (-0.01, 0.01) for yy in (y, y - 0.3 if y < 0 else y + 0.3) for h in (-1.8, 1.8)], DK)
H.cyl((EF[0], (EY0 + EY1) / 2, EF[1]), 1.8, EY1 - EY0, DK, 'Y', seg=16)                                       # foot pulley
H.cyl((EH[0], (EY0 + EY1) / 2, EH[1]), 2.0, EY1 - EY0 + 1.0, DK, 'Y', seg=16)                                 # head pulley
for y in (EY0 - 0.6, EY1 + 0.6): H.cyl((EH[0], y, EH[1]), 1.4, 0.8, TEAM_IDX, 'Y', seg=14)                     # its red bearing caps
H.hull([(x, y, z) for (x, z) in ((EH[0] - 2.6, EH[1] - 2.2), (EH[0] + 1.0, EH[1] - 2.6), (EH[0] - 3.4, HRIM + 1.0), (EH[0] - 0.6, HRIM + 1.4)) for y in (EY0 + 0.8, EY1 - 0.8)], DK)   # discharge lip into the hopper
for x, zt in ((1.0, 29.0), (-3.6, 35.0)):                                                                        # A-frame legs to the deck
    for y in (EY0 + 0.3, EY1 - 0.9): H.hull([(xx, yy, z) for (xx, z) in ((x - 0.5, 15.2), (x + 0.5, 15.2), (x - 0.5, zt), (x + 0.5, zt)) for yy in (y, y + 0.6)], DK)

# ---- The hopper: floor, flared side walls (red outside, worn liners in), a steel lip all round, front wall and tailgate; a gold
# star on each side, hazard stripes at the rear corners, a ladder at the front left.
def wall_pt(x, t, d, s):   # a point on a side wall's outer face: t 0 at the foot .. 1 at the rim, d proud of it
    y0, z0, y1, z1 = 24.6, HF, 29.0, HRIM; n = Vector((0, z1 - z0, -(y1 - y0))).normalized()
    return (x, s * (y0 + (y1 - y0) * t + n.y * d), z0 + (z1 - z0) * t + n.z * d)
H.box(((HX0 + HX1) / 2, 0, HF + 1.0), (HX1 - HX0, 48.0, 2.0), DK)                                              # floor
for s in (1, -1):
    H.hull([wall_pt(x, t, d, s) for x in (HX0, HX1) for t in (0, 1) for d in (0, -1.6)], TEAM_IDX)              # outer wall
    H.hull([wall_pt(x, t, d, s) for x in (HX0 + 2.0, HX1 - 2.0) for t in (0.08, 0.95) for d in (-1.7, -1.9)], LINER)
    H.hull([(x, s * y, z) for x in (HX0 - 0.3, HX1 + 0.3) for (y, z) in ((26.4, HRIM), (29.4, HRIM), (29.4, HRIM + 1.2), (26.4, HRIM + 1.2))], 0)   # lip
    for x in (-38.0, -26.5, -15.0): H.hull([wall_pt(x + dx, t, d, s) for dx in (-0.7, 0.7) for t in (0.02, 0.98) for d in (-0.1, 0.6)], DK)   # ribs
    H.hull([wall_pt(x, t, d, s) for x in (-36.2, -16.8) for t in (0.2, 0.9) for d in (-0.1, 0.2)], 0)          # steel band round the star
    c = Vector(wall_pt(-26.5, 0.55, 0.25, s)); up = (Vector(wall_pt(-26.5, 1.0, 0.25, s)) - Vector(wall_pt(-26.5, 0.0, 0.25, s))).normalized()
    star(tuple(c), (s * -1.0, 0, 0), tuple(up), 5.6, 0.35, GOLD)
    for k in range(2): H.hull([wall_pt(x, t, d, s) for x in (HX0 + 1.0 + k * 3.2, HX0 + 2.6 + k * 3.2) for t in (0.05, 0.4) for d in (0.0, 0.3)], YEL)
H.hull([(x, y, z) for x in (HX1 - 2.4, HX1) for y in (-29.0, 29.0) for z in (HF, 36.8)], TEAM_IDX)                  # front wall
H.hull([(x, y, z) for x in (HX1 - 2.6, HX1 - 2.4) for y in (-24.0, 24.0) for z in (HF + 2.0, 36.0)], LINER)
H.box((HX1 - 1.2, 0, 37.2), (2.9, 59.0, 0.9), 0)
H.hull([(x, y, z) for x in (HX0, HX0 + 2.0) for y in (-29.0, 29.0) for z in (HF, HRIM)], TEAM_IDX)                 # tailgate
H.hull([(x, y, z) for x in (HX0 + 2.0, HX0 + 2.2) for y in (-24.0, 24.0) for z in (HF + 2.0, HRIM - 0.4)], LINER)
H.box((HX0 + 1.0, 0, HRIM + 0.6), (2.6, 59.0, 1.2), 0)
for y in (-16.0, 16.0): H.cyl((HX0 + 0.3, y, HRIM - 1.0), 1.0, 5.0, PARK, 'Y', seg=12)
for x in (-38.0, -27.0, -16.0): H.box((x, 0, HF + 2.1), (0.8, 46.0, 0.3), BLK)                                  # floor seams
for z in (19.0, 22.0, 25.0, 28.0, 31.0): H.box((HX1 + 0.6, 22.0, z), (0.5, 4.0, 0.5), TEAM_IDX)               # ladder (red)
for y in (20.0, 24.0): H.box((HX1 + 0.6, y, 25.0), (0.5, 0.6, 13.0), TEAM_IDX)
# Rear: bumper with hazard stripes, tail lamps, towing eyes
H.box((-46.4, 0, 11.0), (2.6, 48.0, 4.6), YEL)
for k in range(6): H.box((-47.7, -20.0 + k * 8.0, 11.0), (0.3, 3.0, 4.8), BLK, rx=math.radians(35))
for s in (1, -1): H.box((-47.5, s * 21.0, 16.2), (0.6, 4.0, 1.6), AMBER); H.box((-47.2, s * 21.0, 16.2), (0.6, 4.8, 2.4), PARK)
hull = H.finish(0.5)
objs = [hull]

# ---- The load (HV_LOAD=1): irregular rocks over a bed of fill, crowning a little behind the middle about 1.2 game px over the
# rim and staying below it along every wall (the lip visible all round); a few rocks riding the elevator's belt.
if LOADED:
    O = Part('heap'); rnd = random.Random(23)
    IX0, IX1 = HX0 + 2.6, HX1 - 2.8
    def iy(z): return 24.0 + (z - HF) / (HRIM - HF) * 4.0 - 1.2      # the walls' inside at height z (flared)
    def top(x, y):
        u = (x - (IX0 + IX1) / 2 + 2.4) / ((IX1 - IX0) / 2); v = y / iy(31.5)
        return 31.2 + 7.2 * max(0.0, 1 - (u * u * 0.85 + v * v)) ** 0.75
    O.hull([(x, y, z) for x in (IX0, IX1) for (y, z) in ((iy(HF + 2.0) - 0.4, HF + 2.0), (iy(30.8) - 0.4, 30.8)) for y in (y, -y)], ORED)
    for k in range(260):
        x = rnd.uniform(IX0 + 1.5, IX1 - 1.5); y = rnd.uniform(-iy(31.0) + 2.0, iy(31.0) - 2.0); z = top(x, y)
        r = rnd.uniform(1.6, 3.4) * (1.25 if z > 36.0 and rnd.random() < 0.4 else 1.0)
        pts = [(x + r * rnd.uniform(-1, 1), y + r * rnd.uniform(-1, 1), z - r * 0.8 + r * rnd.uniform(0, 1.3)) for _ in range(9)]
        O.hull(pts, ORE if rnd.random() < 0.72 else ORED)
    for k in range(9):                                                   # ore on the belt, between the cleats
        t = 0.08 + k * 0.1; x, _, z = el(t, 0, 1.0); y = rnd.uniform(EY0 + 3.5, EY1 - 3.5); r = rnd.uniform(1.3, 2.0)
        O.hull([(x + r * rnd.uniform(-1, 1), y + r * rnd.uniform(-1, 1), z + r * rnd.uniform(-0.3, 1.2)) for _ in range(8)], ORE)
    heap = O.finish(0.25)

# ---- Assembly (no turret or gun) -------------------------------------------------------------------------------------
RH.rig(objs, [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
if LOADED: heap.parent = RH.hroot; RH.PARTS['heap'] = [heap]
CONCEPT = [('dir2_s', math.pi / 2), ('dir0_e', 0.0), ('dir6_n', 6 * math.pi / 4), ('dir5_nw', 5 * math.pi / 4), ('dir3_sw', 3 * math.pi / 4), ('dir7_ne', 7 * math.pi / 4)]
PROD = dict(n=32, zc=0.0, team_index=TEAM_IDX, glow_index=LAMPW)
if RH.MODE == 'production' and LOADED: raise SystemExit('production is the empty truck (the shared hull sheet); the ore is the overlay mode')
RH.run(CONCEPT if RH.MODE == 'concept' else [], prod=PROD)


# ---- Gate 3: the ore overlay (HV_LOAD=1 ... overlay), into the same layers dir as the production (the Allied truck's step) ----
# heap/NN.png: the ore alone at each of the 32 facings, lit as in the whole truck (the hull present, casting and occluding, but
# a holdout: the hopper's walls and lip and the elevator's rails cut the ore where they stand in front of it, leaving alpha 0),
# laid by the game over the one shared hull frame; heap_nrm/ its lighting map; heap_mask/ empty (no team colour in the ore).
# No shadow layer: the heap stands about 1.2 game px over the rim, inside the hull's own shadow.
def overlay(n=32):
    import json
    out = RH.OUT; S = RH.S
    for d in ('heap', 'heap_mask', 'heap_nrm'): os.makedirs(os.path.join(out, d), exist_ok=True)
    hulls, heaps = RH.PARTS['hull'], RH.PARTS['heap']
    nrm = RH._normal_mat(); lamp = RH._emit('nrmlamp', (0.5, 0.5, 1 / 255)); glow = RH.MATS[LAMPW]
    only = os.environ.get('MT_ONLY_FACINGS'); todo = [int(v) for v in only.split(',')] if only else range(n)
    for o in hulls: o.hide_render = False; o.visible_camera = True; o.is_holdout = True
    for o in heaps: o.hide_render = False; o.visible_camera = True; o.is_holdout = False
    for i in todo:
        RH.pose(i * 2 * math.pi / n); bpy.context.view_layer.update()
        f = lambda d: os.path.join(out, d, '%02d.png' % i)
        RH.catcher.hide_render = True; RH.SHADOW_SUN.hide_render = True; RH.CONTACT_SUN.hide_render = True
        for L in RH.LIGHTS: L.hide_render = False
        RH.bg.inputs['Strength'].default_value = RH.WORLD
        RH._camat((0, 0, 0)); RH._shot(f('heap'))
        for L in RH.LIGHTS: L.hide_render = True
        RH.bg.inputs['Strength'].default_value = 0.0
        sc = bpy.context.scene
        keep = (sc.view_settings.view_transform, sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.filter_width)
        sc.view_settings.view_transform = 'Raw' if 'Raw' in [t.identifier for t in type(sc.view_settings).bl_rna.properties['view_transform'].enum_items] else 'Standard'
        sc.cycles.use_denoising = False; sc.cycles.samples = 1; sc.cycles.filter_width = 0.01
        restore = RH._swap_mats(lambda m: lamp if m is glow else nrm)
        RH._plain(f('heap_nrm'), S, S, 1); restore()
        sc.view_settings.view_transform, sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.filter_width = keep
        a = Image.open(f('heap')).getchannel('A'); m = Image.new('RGBA', (S, S), (0, 0, 0, 0)); m.putalpha(a); m.save(f('heap_mask'))
        print('heap facing', i, 'done', flush=True)
    lp = os.path.join(out, 'layers.json')
    if os.path.exists(lp):
        meta = json.load(open(lp)); meta['overlays'] = ['heap']; json.dump(meta, open(lp, 'w'))

# ---- The overlay check's reference (HV_LOAD=1 ... loadref): the whole loaded truck at the 32 facings, rendered in one piece
# exactly as the hull layer (loadref/NN.png), so hull + overlay can be compared with it frame by frame. Review only, not packed.
def loadref(n=32):
    out = os.path.join(RH.OUT, 'loadref'); os.makedirs(out, exist_ok=True)
    only = os.environ.get('MT_ONLY_FACINGS'); todo = [int(v) for v in only.split(',')] if only else range(n)
    for i in todo:
        RH.pose(i * 2 * math.pi / n); bpy.context.view_layer.update()
        RH.catcher.hide_render = True; RH.SHADOW_SUN.hide_render = True; RH.CONTACT_SUN.hide_render = True
        for L in RH.LIGHTS: L.hide_render = False
        RH.bg.inputs['Strength'].default_value = RH.WORLD
        RH._camat((0, 0, 0)); RH._vis(tuple(RH.PARTS), ()); RH._shot(os.path.join(out, '%02d.png' % i))
        print('loadref facing', i, 'done', flush=True)

# ---- Mask edges (the btr's step): after production and cameo (and alone as `<layers> maskfix`), each mask grows one pixel into
# strongly red, opaque pixels next to it that it left out, so every side's colours cover the whole panel.
def fix_masks(out):
    import numpy as np
    from PIL import Image
    added = 0
    pairs = [(os.path.join(out, lay, f), os.path.join(out, lay + '_mask', f)) for lay in ('hull',)
             if os.path.isdir(os.path.join(out, lay)) for f in sorted(os.listdir(os.path.join(out, lay)))]
    if os.path.exists(os.path.join(out, 'cameo.png')): pairs.append((os.path.join(out, 'cameo.png'), os.path.join(out, 'cameo_mask.png')))
    for cp, mp in pairs:
        c = np.asarray(Image.open(cp).convert('RGBA')).astype(int)
        m = np.asarray(Image.open(mp).convert('L')).astype(int)
        red = (c[..., 0] > c[..., 1] + 50) & (c[..., 0] > c[..., 2] + 40) & (c[..., 1] < c[..., 2] + 25) & (c[..., 3] > 100)
        near = np.zeros_like(m)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1): near = np.maximum(near, np.roll(np.roll(m, dy, 0), dx, 1))
        grow = red & (m < 200) & (near > 128)
        if grow.any():
            mi = Image.open(mp); a_ = np.asarray(mi.convert('RGBA')).copy(); a_[grow, :3] = 255
            if mi.mode == 'RGBA': a_[grow, 3] = np.maximum(a_[grow, 3], c[grow, 3])
            Image.fromarray(a_, 'RGBA').convert(mi.mode).save(mp); added += int(grow.sum())
    print('mask edges: %d px added' % added)
if RH.MODE in ('production', 'cameo', 'maskfix'): fix_masks(RH.OUT)

if RH.MODE in ('overlay', 'loadref'):
    if not LOADED: raise SystemExit(RH.MODE + ' needs HV_LOAD=1')
    from PIL import Image
    overlay() if RH.MODE == 'overlay' else loadref()
