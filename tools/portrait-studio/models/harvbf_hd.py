"""Allied Ore Truck as the battlefield shows it, HUD portrait model (Phase 2.7 comparison proof). Offline only: the game's
truck stays models.js harvModel(pal, loaded). The imported portrait (allies/harv) is the RA2 six-wheeler; this is the
normal game's design, for the owner to compare.

The game's design, detailed (models.js harvModel, x 4 = design units, 4 a game pixel): an armoured four-wheeler, two axles
(x +-26) with big knobbly tyres (radius 13.4) under flat mudguards; the chassis and a running board the truck's length; a
short hood (x 32..44, up to 36) with a black-slatted grille and a hazard-striped bumper carrying two lamps; a boxy armoured
cab (x 4..32, up to 48) with windscreen, side windows, a roof plate and raised roof armour, door seams; the bed (x -48..4)
with a domed grey ore bin (half an ellipsoid on the bed, its upper cap a lighter grey, darker ribs round its lower part) and
a rectangular loading hatch on top, loaded with gold ore showing through it; rear hazard stripes and tail lights.
Fine detail only (nothing the game's truck lacks): bolts, panel seams and weld lines, hinges and handles, a split windscreen
with wipers, lamp guards, leaf springs and axles, tread blocks, light dust and mud low down.
"""
import math, os, sys, random
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
import kit
import bmesh
from mathutils import Vector, Matrix
import bpy

M = kit.setup('allies')
def add(name, *a, **k):
    RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1
BIN = add('bin_bf', kit.lin('#7a7c76'), 0.55, 0.46, edge=ST['edge'] * 0.8, dark=ST['dark'], mottle=ST['mottle'] * 1.3, grain=ST['grain'] * 1.2, ao=ST['ao'], panel=0.08, wear=ST['wear'] * 0.9)
CAP = add('bincap_bf', kit.lin('#90928b'), 0.55, 0.42, edge=ST['edge'] * 0.8, dark=ST['dark'], mottle=ST['mottle'] * 1.2, grain=ST['grain'], ao=ST['ao'], panel=0.06, wear=ST['wear'] * 0.9)
RIB = add('binrib_bf', kit.lin('#5d5f59'), 0.6, 0.5, edge=ST['edge'] * 0.9, dark=ST['dark'], mottle=ST['mottle'], grain=ST['grain'], ao=ST['ao'], wear=ST['wear'])
ORE = add('ore_bf', (0.6, 0.4, 0.05), 0.6, 0.38, edge=ST['edge'] * 1.2, mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 2.0, ao=ST['ao'])
ORED = add('ored_bf', (0.34, 0.2, 0.03), 0.45, 0.5, edge=ST['edge'] * 0.9, mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 2.0, ao=ST['ao'])
OREL = add('orel_bf', (0.8, 0.6, 0.14), 0.7, 0.3, edge=ST['edge'] * 1.2, mottle=ST['mottle'], grain=ST['grain'] * 1.5, ao=ST['ao'])
MUD = add('mud_bf', (0.085, 0.068, 0.048), 0.0, 0.95, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2.4, ao=ST['ao'], panel=0.2)
LAMPW = add('lamp_bf', (1.0, 0.92, 0.7), 0.0, 0.3, ao=0, emit=(1.0, 0.86, 0.55))
rng = random.Random(11)

def rock(P, c, r, mi, flat=0.8):
    """A lump of ore: the hull of a few jittered points round c (rough, faceted crystals)."""
    P.hull([(c[0] + r * rng.uniform(0.55, 1.0) * math.cos(a) * math.cos(b), c[1] + r * rng.uniform(0.55, 1.0) * math.sin(a) * math.cos(b),
             c[2] + r * flat * rng.uniform(0.6, 1.1) * math.sin(b)) for a in [k * 2 * math.pi / 5 + rng.uniform(0, 0.7) for k in range(5)] for b in (-0.6, 0.2, 0.95)], mi)

def hazard(P, x, y0, y1, z0, z1, nx=1, period=4.4):
    """Yellow and black diagonal stripes on a face at x (facing nx): black ground, yellow bands leaning one way."""
    P.box((x - nx * 0.6, (y0 + y1) / 2, (z0 + z1) / 2), (1.2, y1 - y0, z1 - z0), M.BLK)
    h = z1 - z0; y = y0 - h
    while y < y1:
        pts = []
        for (ya, za) in ((y, z0), (y + period / 2, z0), (y + period / 2 + h, z1), (y + h, z1)):
            pts.append((min(max(ya, y0), y1), za))
        if max(p[0] for p in pts) - min(p[0] for p in pts) > 0.2:
            P.hull([(x + nx * d, yy, zz) for (yy, zz) in pts for d in (0.0, 0.25)], M.HAZ)
        y += period

H = Part('hull')
L0, L1 = -48.0, 48.0           # nose x 48, tail x -48
AX = (26.0, -26.0)             # axles
WR, WW, YW = 13.4, 10.0, 23.0  # tyre radius, width, the tyres' middle (y)
WZ = WR
YC = 28.0                      # the cab's half width
# ---- chassis, axles, springs --------------------------------------------------------------------------------------------
for s in (1, -1): H.box((0, s * 13.0, 15.0), (94.0, 5.0, 6.0), M.DK)                          # frame rails
H.box((0, 0, 14.0), (92.0, 26.0, 2.0), M.BLK)
for x in (-40.0, -12.0, 12.0, 40.0): H.box((x, 0, 15.5), (2.6, 30.0, 3.4), M.DK)               # cross members
for x in AX:
    H.cyl((x, 0, WZ), 1.6, 2 * YW - 4.0, M.PARK, 'Y', seg=12)
    H.cyl((x, 0, WZ), 3.6, 7.0, M.GMET, 'Y', seg=18)                                           # the differential
    for s in (1, -1): kit.leaf_spring(H, M, x, s * 13.0, WZ + 1.8, 20.0, leaves=5, t=0.55, w=3.0, arch=0.8)
H.cyl((-38.0, 0, 13.0), 1.0, 30.0, M.PARK, 'Y', seg=8)
# ---- running board along each side (pal.dark), tread-plate steps -----------------------------------------------------------
for s in (1, -1):
    H.box((0, s * 21.0, 20.0), (96.0, 6.0, 8.0), M.TEAMD)
    H.box((0, s * 24.05, 23.6), (95.0, 0.4, 0.5), M.DK)                                         # a pressed lip
    for k in range(9):                                                                          # anti-slip bars on the step between the wheels
        x = -9.0 + k * 2.4
        H.box((x, s * 21.0, 24.2), (0.5, 5.0, 0.4), M.GMET, rz=0.5 * (1 if k % 2 else -1))
    kit.bolts(H, M, [(x, s * 24.2, 18.0) for x in range(-44, 46, 8) if abs(abs(x) - 26) > 14], 'Y', 0.34)
    H.box((-8.0, s * 23.9, 17.5), (12.0, 0.3, 3.0), MUD)                                         # a splash of dried mud
# ---- the hood (x 32..44): team blue, a canted top, seams, louvres, latches -----------------------------------------------
HX0, HX1, HZ = 32.0, 44.0, 36.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(HX0, 24.0, 20.0), (HX1, 24.0, 20.0), (HX1, 24.0, HZ - 1.6), (HX1 - 0.8, 22.4, HZ),
                                                       (HX0, 22.4, HZ), (HX0, 24.0, HZ - 1.6)]], M.TEAM)
H.box((38.0, 0, HZ + 0.05), (12.4, 0.35, 0.3), M.DK)                                            # the hood's centre seam
for s in (1, -1):
    H.box((38.0, s * 15.0, HZ + 0.05), (12.0, 0.3, 0.25), M.DK)
    kit.grille(H, M, (38.4, s * 24.05, 28.8), 7.0, 6.0, n=6, along='Z', F=Matrix.Translation((38.4, s * 24.05, 28.8)) @ Matrix.Rotation(-s * math.pi / 2, 4, 'X') @ Matrix.Translation((-38.4, -s * 24.05, -28.8)))
    H.box((HX1 - 1.6, s * 24.25, HZ - 3.2), (1.4, 0.5, 1.8), M.PARK)                              # hood latches
    H.box((HX1 - 1.6, s * 24.5, HZ - 3.2), (0.6, 0.4, 0.8), M.CHROME)
kit.bolts(H, M, [(x, y, HZ + 0.1) for x in (34.0, 42.4) for y in (-20.0, -8.0, 8.0, 20.0)], 'Z', 0.3)
# ---- the grille (x 44..48): a dark frame, black slots between vertical slats; lamps; the bumper with hazard stripes -------
H.box((46.0, 0, 24.0), (4.0, 48.0, 16.0), M.DK)
H.box((47.6, 0, 24.6), (1.2, 32.0, 12.0), M.BLK)
for k in range(9):
    y = -14.0 + k * 3.5
    H.box((47.7, y, 24.6), (1.4, 1.6, 12.0), M.GMET)
    H.box((48.45, y, 24.6), (0.2, 0.5, 11.6), M.CHROME)
H.box((48.2, 0, 31.0), (0.8, 34.0, 0.8), M.GMET); H.box((48.2, 0, 18.2), (0.8, 34.0, 0.8), M.GMET)
for s in (1, -1):
    y = s * 20.0
    H.box((47.4, y, 26.0), (1.6, 6.0, 6.0), M.GMET)
    H.cyl((48.2, y, 26.0), 2.4, 1.0, M.CHROME, 'X', seg=24)
    H.cyl((48.65, y, 26.0), 2.0, 0.3, LAMPW, 'X', seg=24)
    for dz in (-1.1, 0.0, 1.1): H.box((49.4, y, 26.0 + dz), (0.3, 5.0, 0.3), M.PARK)            # the lamp guard
    for dy in (-2.6, 2.6): H.box((49.0, y + dy, 26.0), (1.4, 0.4, 5.6), M.PARK)
    kit.bolts(H, M, [(48.3, s * 23.0, z) for z in (19.0, 30.0)], 'X', 0.32)
H.box((46.0, 0, 16.0), (4.0, 56.0, 8.0), M.GMET)                                                # the bumper
hazard(H, 48.0, -28.0, 28.0, 12.4, 19.6, 1)
for s in (1, -1):
    H.hull([(x, s * y, z) for x in (44.5, 47.5) for y in (YC - 0.2, YC + 0.2) for z in (12.4, 19.6)], M.BLK)
    H.box((49.0, s * 10.0, 13.6), (2.4, 2.4, 2.4), M.PARK)                                        # tow eyes
    H.cyl((49.6, s * 10.0, 13.6), 0.8, 2.8, M.DK, 'Y', seg=10)
# ---- the armoured cab (x 4..32, up to 48) --------------------------------------------------------------------------------
CX0, CX1, CZ0, CZ1 = 4.0, 32.0, 20.0, 44.0
H.box(((CX0 + CX1) / 2, 0, (CZ0 + CZ1) / 2), (CX1 - CX0, 2 * YC, CZ1 - CZ0), M.TEAM)
# the windscreen on the front face: two panes, an armoured frame, a centre post, wipers
for s in (1, -1):
    H.box((CX1 + 0.1, s * 12.4, 38.2), (0.4, 21.0, 10.4), M.GLASS)
    H.box((CX1 + 0.5, s * 12.4, 43.8), (1.2, 23.6, 1.4), M.DK)
    H.box((CX1 + 0.5, s * 12.4, 32.4), (1.2, 23.6, 1.4), M.DK)
    H.box((CX1 + 0.5, s * 24.6, 38.0), (1.2, 1.6, 12.6), M.DK)
    kit.rod(H, (CX1 + 0.9, s * 6.0, 33.4), (CX1 + 0.9, s * 14.0, 40.0), 0.2, M.BLK, seg=5)       # wipers
    H.cyl((CX1 + 0.8, s * 6.0, 33.2), 0.5, 1.0, M.PARK, 'X', seg=8)
H.box((CX1 + 0.5, 0, 38.0), (1.2, 2.4, 12.6), M.DK)
kit.bolts(H, M, [(CX1 + 1.2, y, z) for y in (-24.6, -12.4, 0.0, 12.4, 24.6) for z in (32.4, 43.8)], 'X', 0.3)
H.box((CX1 + 0.1, 0, 25.0), (0.4, 50.0, 0.3), M.DK)                                              # the cowl seam
for s in (1, -1):
    # side windows: a rear quarter and the door's window, framed; the B-post between them
    for (xa, xb) in ((8.5, 15.0), (17.5, 26.0)):
        H.box(((xa + xb) / 2, s * (YC + 0.05), 38.0), (xb - xa, 0.4, 10.4), M.GLASS)
        for (pa, pb) in (((xa, 32.6), (xb, 32.6)), ((xa, 43.4), (xb, 43.4)), ((xa, 32.6), (xa, 43.4)), ((xb, 32.6), (xb, 43.4))):
            kit.bar(H, (pa[0], s * (YC + 0.4), pa[1]), (pb[0], s * (YC + 0.4), pb[1]), 0.9, 0.7, M.DK, up=(0, s, 0))
    # the door: seams (front at x 28.6, rear at x 16 as the game's seam, the sill at z 21), hinges, handle, a grab rail
    for x in (16.2, 28.6): H.box((x, s * (YC + 0.05), 30.0), (0.35, 0.3, 21.0), M.BLK)
    H.box((22.4, s * (YC + 0.05), 20.6), (12.8, 0.3, 0.35), M.BLK)
    H.box((22.4, s * (YC + 0.05), 31.3), (12.8, 0.3, 0.3), M.DK)
    for z in (24.0, 37.0):
        H.cyl((29.2, s * (YC + 0.5), z), 0.6, 3.0, M.PARK, 'Z', seg=10)
        H.box((28.0, s * (YC + 0.3), z), (2.4, 0.5, 2.4), M.PARK)
    H.box((18.6, s * (YC + 0.45), 29.4), (2.6, 0.5, 0.7), M.CHROME); H.box((18.6, s * (YC + 0.3), 29.4), (3.2, 0.3, 1.4), M.DK)
    kit.rod(H, (30.8, s * (YC + 0.9), 24.0), (30.8, s * (YC + 0.9), 34.0), 0.35, M.CHROME, seg=8)
    for z in (24.0, 34.0): H.box((30.8, s * (YC + 0.45), z), (0.6, 1.0, 0.6), M.PARK)
    # armour plate bolts along the cab's corners, a weld down the rear corner
    kit.bolts(H, M, [(x, s * (YC + 0.1), z) for x in (5.4, 31.0) for z in (22.0, 26.0, 30.0)], 'Y', 0.32)
    kit.bolts(H, M, [(x, s * (YC + 0.1), 22.0) for x in (9.0, 12.5)], 'Y', 0.32)
    kit.weld(H, M, (CX0 + 0.2, s * (YC + 0.1), 21.0), (CX0 + 0.2, s * (YC + 0.1), 43.0), r=0.24, seed=3 + s)
    H.box((10.0, s * (YC + 0.2), 22.0), (9.0, 0.25, 2.2), MUD)                                        # dust at the cab's foot
# the roof plate (pal.dark, overhanging a little) and the raised roof armour, bolted; a rain gutter
H.box(((CX0 + CX1) / 2, 0, 46.0), (CX1 - CX0 + 1.0, 2 * YC + 1.0, 4.0), M.TEAMD)
for s in (1, -1): H.box(((CX0 + CX1) / 2, s * (YC + 0.65), 44.2), (CX1 - CX0 + 0.6, 0.5, 0.5), M.DK)
H.box((CX1 + 0.6, 0, 44.2), (0.5, 2 * YC + 0.6, 0.5), M.DK)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(8.0, 24.0, 48.0), (28.0, 24.0, 48.0), (27.0, 23.0, 52.0), (9.0, 23.0, 52.0)]], M.TEAMD)
kit.bolts(H, M, [(x, y, 52.1) for x in (10.5, 18.0, 25.5) for y in (-20.0, -10.0, 0.0, 10.0, 20.0) if abs(y) > 15 or x != 18.0], 'Z', 0.34)
H.box((18.0, 0, 52.15), (13.0, 30.0, 0.25), M.DK)                                                 # the armour's inset seam
H.box((18.0, 0, 52.2), (12.4, 29.4, 0.3), M.TEAMD)
kit.bolts(H, M, [(x, s * (YC + 0.55), 46.0) for s in (1, -1) for x in range(6, 32, 5)], 'Y', 0.3)
kit.bolts(H, M, [(CX1 + 0.6, y, 46.0) for y in range(-24, 26, 8)], 'X', 0.3)
# ---- the bed (x -48..4, pal.dark) ----------------------------------------------------------------------------------------
H.box((-22.0, 0, 26.0), (52.0, 48.0, 4.0), M.TEAMD)
for s in (1, -1):
    H.box((-22.0, s * 24.1, 26.0), (52.0, 0.3, 0.3), M.DK)
    kit.bolts(H, M, [(x, s * 24.2, 26.6) for x in range(-45, 3, 6)], 'Y', 0.3)
    for x in (-40.0, -22.0, -4.0): H.box((x, s * 22.0, 22.5), (2.2, 4.0, 3.0), M.DK)               # bin mounting brackets
H.box((2.6, 0, 33.0), (2.4, 46.0, 10.0), M.DK)                                                     # the cab's back, behind the bin
# ---- the domed ore bin: half an ellipsoid (smooth), its upper cap a lighter grey, ribs round its lower part ---------------
BX, BZ, RX, RY, RZ = -22.0, 27.6, 26.0, 23.0, 22.4
CAPZ = 44.0
res = bmesh.ops.create_uvsphere(H.bm, u_segments=96, v_segments=48, radius=1.0,
                                matrix=Matrix.Translation((BX, 0, BZ)) @ Matrix.Diagonal((RX, RY, RZ, 1)))
vs = res['verts']; below = [v for v in vs if v.co.z < BZ - 0.5]
bmesh.ops.delete(H.bm, geom=below, context='VERTS')
vs = [v for v in vs if v.is_valid]
for f in {f for v in vs for f in v.link_faces}:
    c = f.calc_center_median()
    f.material_index = CAP if c.z >= CAPZ else BIN; f.smooth = True; f[H.pl] = 0.37
def ring_pts(x, zmax, off, n=40):
    """Points round the dome's section at x, off outside its skin, for z up to zmax."""
    t = (x - BX) / RX
    if abs(t) >= 1: return []
    k = math.sqrt(1 - t * t); out = []
    for i in range(n + 1):
        a = math.pi * i / n; y = math.cos(a) * (RY * k + off); z = BZ + math.sin(a) * (RZ * k + off)
        out.append((y, z))
    return [p for p in out if p[1] <= zmax]
def band(x, w, off, mi, zmax, both_halves=True):
    pts = ring_pts(x, zmax, off)
    segs = [pts[i:i + 2] for i in range(len(pts) - 1)]
    for (a, b) in segs:
        if abs(a[0] - b[0]) > 8: continue
        H.hull([(x + dx, y, z) for (y, z) in (a, b) for dx in (-w / 2, w / 2)] + [(x + dx, y * 0.96, BZ + (z - BZ) * 0.96) for (y, z) in (a, b) for dx in (-w / 2, w / 2)], mi)
for x in (-32.0, -16.0, 0.0):                                                                     # the ribs (the game's darker bands)
    band(x, 1.8, 0.45, RIB, CAPZ - 1.0)
    for (y, z) in ring_pts(x, CAPZ - 2.0, 0.9, n=14)[1:-1]:
        nrm = Vector((0, y, z - BZ)).normalized()
        H.cyl((x, y, z), 0.32, 0.5, M.DK, 'Y', seg=8, F=Matrix.Translation((x, y, z)) @ nrm.to_track_quat('Y', 'Z').to_matrix().to_4x4() @ Matrix.Translation((-x, -y, -z)))
# the flange where the cap meets the lower shell: a band of the cap's grey round the dome at z 44 (a ring of bolts on it)
for i in range(72):
    a = 2 * math.pi * i / 72; ca, sa = math.cos(a), math.sin(a)
    zz = (CAPZ - BZ) / RZ; k = math.sqrt(max(0.0, 1 - zz * zz))
    p = Vector((BX + ca * RX * k, sa * RY * k, CAPZ))
    nrm = Vector((ca / RX, sa / RY, 0)).normalized()
    q = nrm.to_track_quat('X', 'Z').to_matrix().to_4x4()
    H.box((0, 0, 0), (1.0, 2.0 * math.pi * RX * k / 72 * 1.25, 1.2), RIB, F=Matrix.Translation(p + nrm * 0.1) @ q)
    if i % 3 == 0: H.cyl((0, 0, 0), 0.3, 0.5, M.DK, 'X', seg=8, F=Matrix.Translation(p + nrm * 0.65 + Vector((0, 0, 0.2))) @ q)
# a weld seam down the bin's flanks and its lifting lugs
for s in (1, -1):
    kit.weld(H, M, (-24.0, s * 22.6, 30.0), (-24.0, s * 17.0, 41.0), r=0.22, seed=9 + s)
# the loading hatch: a rectangular coaming on the dome's crown (x -36..-8, y -12..12), a bolted flange; the opening heaped
HX_0, HX_1, HY = -36.0, -8.0, 12.0
TOPZ = 50.4
for (c, sz) in ((((HX_0 + HX_1) / 2, HY + 0.8, 45.0), (HX_1 - HX_0 + 3.2, 1.6, 2 * (TOPZ - 45.0))),
                (((HX_0 + HX_1) / 2, -HY - 0.8, 45.0), (HX_1 - HX_0 + 3.2, 1.6, 2 * (TOPZ - 45.0))),
                ((HX_0 - 0.8, 0, 45.0), (1.6, 2 * HY, 2 * (TOPZ - 45.0))), ((HX_1 + 0.8, 0, 45.0), (1.6, 2 * HY, 2 * (TOPZ - 45.0)))):
    H.box(c, sz, CAP)
# the coaming's lip: a heavier rim on top, bolted; a dark band where it meets the dome
for (a, b) in (((HX_0 - 1.6, HY + 0.8), (HX_1 + 1.6, HY + 0.8)), ((HX_0 - 1.6, -HY - 0.8), (HX_1 + 1.6, -HY - 0.8))):
    H.box(((a[0] + b[0]) / 2, a[1], TOPZ + 0.4), (b[0] - a[0] + 0.6, 2.4, 0.9), M.GMET)
for x in (HX_0 - 0.8, HX_1 + 0.8): H.box((x, 0, TOPZ + 0.4), (2.4, 2 * HY + 4.0, 0.9), M.GMET)
kit.bolts(H, M, [(x, s * (HY + 0.8), TOPZ + 0.9) for s in (1, -1) for x in range(-34, -8, 4)], 'Z', 0.3)
kit.bolts(H, M, [(x, y, TOPZ + 0.9) for x in (HX_0 - 0.8, HX_1 + 0.8) for y in (-8.0, 0.0, 8.0)], 'Z', 0.3)
for s in (1, -1):                                                                                 # hinge knuckles on the coaming's flank
    for x in (-30.0, -14.0):
        H.cyl((x, s * (HY + 1.9), TOPZ - 1.4), 0.8, 3.0, M.PARK, 'X', seg=10)
        H.box((x, s * (HY + 1.7), TOPZ - 2.6), (3.0, 0.5, 2.4), M.PARK)
    H.box(((HX_0 + HX_1) / 2, s * (HY + 1.65), 47.2), (HX_1 - HX_0 + 2.0, 0.3, 0.3), M.DK)
H.box(((HX_0 + HX_1) / 2, 0, 46.0), (HX_1 - HX_0, 2 * HY, 1.0), M.BLK)                              # the floor of the opening
# the ore: gold lumps heaped in the opening, crowning in the middle above the coaming (as the game's loaded truck)
H.hull([(x, y, z) for x in (HX_0 + 0.6, HX_1 - 0.6) for y in (-HY + 0.6, HY - 0.6) for z in (46.0, 50.0)], ORED)
for k in range(130):
    x = rng.uniform(HX_0 + 1.4, HX_1 - 1.4); y = rng.uniform(-HY + 1.4, HY - 1.4)
    crown = max(0.0, 1.0 - math.hypot((x + 22.0) / 15.0, y / 13.0))
    z = 50.0 + crown * 7.0 + rng.uniform(-0.4, 1.0)
    r = rng.uniform(1.4, 2.6)
    mi = (ORE, ORE, ORED, OREL)[rng.randrange(4)]
    rock(H, (x, y, z), r, mi)
for k in range(8):                                                                                  # a few loose lumps on the bin's crown by the coaming
    x = rng.uniform(HX_0, HX_1); s = rng.choice((1, -1)); y = s * rng.uniform(HY + 3.2, HY + 6.0)
    t = (x - BX) / RX; zz = BZ + RZ * math.sqrt(max(0.0, 1 - t * t - (y / RY) ** 2))
    rock(H, (x, y, zz + 0.4), rng.uniform(0.7, 1.1), ORE if k % 2 else ORED, flat=0.6)
# ---- the tail (x -48): pal.dark end plate, the hazard-striped rear bumper, tail lights -----------------------------------
H.box((L0 + 0.6, 0, 20.0), (1.6, 48.0, 8.0), M.TEAMD)
hazard(H, L0 - 0.2, -24.0, 24.0, 12.4, 16.0, -1)
H.box((L0 + 1.2, 0, 14.2), (2.4, 50.0, 3.6), M.GMET)
for s in (1, -1):
    y = s * 19.0
    H.box((L0 - 0.1, y, 21.0), (1.0, 6.0, 3.6), M.GMET)
    H.box((L0 - 0.6, y + s * 1.2, 21.0), (0.4, 2.4, 2.4), M.REDL)
    H.box((L0 - 0.6, y - s * 1.4, 21.0), (0.4, 2.0, 2.4), M.AMBER)
    kit.bolts(H, M, [(L0 - 0.5, s * 22.5, z) for z in (17.6, 22.4)], 'X', 0.3)
H.box((L0 - 1.4, 0, 14.0), (2.6, 4.0, 3.0), M.PARK); H.cyl((L0 - 2.6, 0, 14.0), 1.4, 1.6, M.DK, 'Z', seg=12)   # the tow pintle
# ---- wheels: big knobbly tyres, flat mudguards (pal.dark) over each ------------------------------------------------------
for s in (1, -1):
    for x in AX:
        kit.wheel(H, M, x, s * YW, s, WZ, WR, WW, tread=30, nuts=8)
        for k in range(30):                                                                          # the second row of knobs (chevron)
            a = (k + 0.5) * 2 * math.pi / 30; o = -WW * 0.2 if k % 2 else WW * 0.2
            H.box((x + (WR + 0.35) * math.cos(a), s * YW + o, WZ + (WR + 0.35) * math.sin(a)), (WR * 0.16, WW * 0.42, 1.1), M.RUB, ry=-(a + math.pi / 2))
        H.box((x, s * (YW + WW / 2 + 0.2), WZ - WR * 0.55), (WR * 1.2, 0.3, WR * 0.5), MUD)           # mud on the tyre's lower side wall
        # the mudguard: a flat top plate with sloped ends, a rolled edge, bolted to the running board
        GZ = WZ + WR + 2.0
        H.hull([(xx, s * y, z) for (xx, z) in ((x - 18.0, GZ - 4.2), (x - 15.0, GZ), (x + 15.0, GZ), (x + 18.0, GZ - 4.2)) for y in (17.6, YW + WW / 2 + 0.6)] +
               [(xx, s * y, z - 1.0) for (xx, z) in ((x - 18.0, GZ - 4.2), (x - 15.0, GZ), (x + 15.0, GZ), (x + 18.0, GZ - 4.2)) for y in (17.6, YW + WW / 2 + 0.6)], M.TEAMD)
        for (xa, za, xb, zb) in ((x - 18.0, GZ - 4.6, x - 15.0, GZ - 0.4), (x - 15.0, GZ - 0.4, x + 15.0, GZ - 0.4), (x + 15.0, GZ - 0.4, x + 18.0, GZ - 4.6)):
            kit.rod(H, (xa, s * (YW + WW / 2 + 0.7), za), (xb, s * (YW + WW / 2 + 0.7), zb), 0.45, M.TEAMD, seg=8)
        kit.bolts(H, M, [(xx, s * (YW + WW / 2 + 0.3), GZ + 0.1) for xx in (x - 10.0, x, x + 10.0)], 'Z', 0.3)
hull = H.finish(0.45)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
RH.run([], prod=None)
