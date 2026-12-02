"""Allied Ore Truck, `harv` (RA2 build): an original polygon model built to the Red Horizon vehicle art standard
(docs/vehicle-art-template.md) from the owner's approved Gate 1 concept (tools/blender/reference/harv/gate1/concept_allied.png:
visual guidance only; nothing is taken from the picture) and the Gate 1 sheet's sizes (gate1_sheet.png, docs/NOTES.md).
The shared module tools/blender/rh_vehicle.py holds the camera, light, materials, finishing and production; this file holds
only the truck's model and its local materials.

  python3 -I tools/blender/harv_hd.py <out> concept [--hi]    dir2_s (front 3/4, as the concept), dir0_e, dir6_n (the
        Refinery unloading pose), dir5_nw (rear 3/4), dir3_sw (profile, left), dir7_ne (profile, the conveyor side), each with its shadow
  python3 -I tools/blender/harv_hd.py <out> preview [--hi]    the 8 directions
  HV_LOAD=1: the loaded look (the ore heap in the hopper). (Elevations, clay, parts: tools/blender/preview/parts_render.py.)
  python3 -I tools/blender/harv_hd.py <layers> production            Gate 4: the empty truck's 32 facings (the shared hull sheet)
  HV_LOAD=1 python3 -I tools/blender/harv_hd.py <layers> overlay     the ore overlay's 32 facings into the same dir (heap/)
  HV_LOAD=1 python3 -I tools/blender/harv_hd.py <dir> cameo --hi     the build-menu picture (loaded)

Gate 2 (2026-12-02): the model, approved by the owner. Gate 4 (2026-12-02): production (the empty truck: one hull sheet), the
ore overlay (`overlay`: the heap with the hull as a holdout) and the cameo (loaded), packed into vehicles/harv/; drawn by
rhveh.js for the Allies' trucks only (the Soviets keep the voxel truck until their tracked truck). data.js and the simulation
are unchanged.

Design (owner's Gate 2 brief): a self-contained six-wheeled mining machine. The ore path reads front to back: a full-width
gathering drum (spiral flights with teeth) between an open yellow arm on the left and the conveyor's intake housing on the
right; an enclosed conveyor climbing the right side over the front wheel to a head housing whose spout turns in over the
hopper's front wall; the large open hopper behind the cab, its rim a grey steel lip that stays visible when loaded (the heap
crowns in the middle and stays below the rim along the walls). Armoured cab in Allied royal blue (team colour) with the
hopper's outer walls, silver armour elsewhere (the Medium Tank's), yellow hazard paint only on the drum's arm, hood edge and
the bumpers.

Size (design units, 4 a game px; Gate 1): 24.0 long (drum teeth +48 units to the rear bumper -48), 14.8 wide over the tyres;
drum axis x 39.4, z 8.8, teeth radius 8.6 (4.3 game px across), 12.2 wide; three axles at x 18.4, -14.4, -34.4 (game px 4.6,
-3.6, -8.6), tyres 11.6 radius (5.8 game px across); cab x 8..29.6, roof 31.2 (7.8); hopper x -47..4.8, floor 24 (6.0), rim
35.2 (8.8) to its lip 36.4 (9.1), front wall 37 (9.25); conveyor head 41 (10.25, its highest point); heap crown 39.6 (9.9).
Headlights at the cab's nose x 30, 15.5 out, 23.5 up (game px 7.5, 3.9, 5.9: art.js navLights uses 8, 5, 6 today).
data.js (r 10, size 24 x 15, capacity 1000) and the simulation are unchanged. No turret or gun layers.
"""
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
from mathutils import Vector, Matrix
import bpy

LOADED = os.environ.get('HV_LOAD', '0') == '1'

# ---- Local materials (the shared silver armour and royal blue stay as the Medium Tank's) ---------------------------------
RH.MATS[3] = pbr('tyre_hv', (0.034, 0.034, 0.036), 0.0, 0.78, edge=ST['edge'] * 0.3, grain=ST['grain'] * 1.6, mottle=ST['mottle'] * 0.6, ao=ST['ao'])   # matte rubber
RH.MATS[8] = pbr('glass_hv', (0.012, 0.018, 0.026), 0.0, 0.16, ao=0)                     # dark tinted glass (the Ranger's)
RH.MATS[9] = pbr('rim_hv', (0.4, 0.41, 0.42), 0.75, 0.36, edge=ST['edge'] * 0.8, ao=ST['ao'] * 0.7, grain=ST['grain'])   # hubs: duller steel
YEL = len(RH.MATS); RH.MATS.append(pbr('hazard_hv', (0.62, 0.40, 0.035), 0.25, 0.5, edge=ST['edge'] * 0.7, dark=ST['dark'] * 0.8, mottle=ST['mottle'] * 1.2,
                                      grain=ST['grain'], ao=ST['ao'], panel=0.06, wear=ST['wear'] * 1.2))   # hazard yellow paint
PARK = len(RH.MATS); RH.MATS.append(pbr('parkerized_hv', (0.05, 0.052, 0.056), 0.65, 0.52, edge=ST['edge'] * 0.6, grain=ST['grain'], ao=ST['ao']))
DSTEEL = len(RH.MATS); RH.MATS.append(pbr('drum_hv', (0.2, 0.2, 0.21), 0.85, 0.38, edge=ST['edge'] * 1.1, dark=ST['dark'], grain=ST['grain'] * 1.3, ao=ST['ao']))   # drum flights and teeth
LINER = len(RH.MATS); RH.MATS.append(pbr('liner_hv', (0.07, 0.068, 0.064), 0.6, 0.6, edge=ST['edge'] * 0.5, mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 1.8,
                                        ao=ST['ao'], dark=ST['dark'], wear=ST['wear']))   # the hopper's worn inside
ORE = len(RH.MATS); RH.MATS.append(pbr('ore_hv', (0.58, 0.35, 0.04), 0.45, 0.48, edge=ST['edge'] * 1.2, mottle=ST['mottle'] * 1.5, grain=ST['grain'] * 2.0, ao=ST['ao']))
ORED = len(RH.MATS); RH.MATS.append(pbr('ored_hv', (0.24, 0.15, 0.04), 0.3, 0.6, edge=ST['edge'] * 0.8, mottle=ST['mottle'] * 1.5, grain=ST['grain'] * 2.0, ao=ST['ao']))
LAMPW = len(RH.MATS); RH.MATS.append(pbr('lamp_hv', (1.0, 0.92, 0.7), 0.0, 0.3, ao=0, emit=(1.0, 0.86, 0.55)))   # headlights, lit
AMBER = len(RH.MATS); RH.MATS.append(pbr('amber_hv', (0.9, 0.42, 0.04), 0.0, 0.3, ao=0, emit=(0.95, 0.4, 0.03)))   # tail and roof lamps
DK, BLK, GLASS, BRIGHT, STEEL = 1, 7, 8, 9, 10
LAMP = LAMPW

# ---- Hull (design units: x -48..48 forward, y with +y the truck's left, z up) -------------------------------------------
H = Part('hull')
AX = [18.4, -14.4, -34.4]                 # axles
WR, WW, YW = 11.6, 10.4, 23.25            # tyre radius, width, the tyres' middle (y): hub caps at 29.6 (14.8 game px wide)
DX, DZ, DR, DY = 39.4, 8.8, 8.6, 24.4     # drum axis x, z; teeth radius; half width
CX0, CX1, CY, CROOF = 8.0, 29.6, 19.0, 31.2   # cab
HX0, HX1, HF, HRIM = -47.0, 4.8, 24.0, 35.2   # hopper

# Chassis: twin frame rails, cross members, the dark underside
for s in (1, -1): H.box((-7.0, s * 11.0, 12.0), (82.0, 4.0, 6.0), DK)
H.box((-7.0, 0, 11.0), (80.0, 18.0, 3.0), BLK)
for x in (-40.0, -24.0, 2.0, 26.0): H.box((x, 0, 14.0), (3.0, 26.0, 3.0), DK)
for x in AX: H.cyl((x, 0, WR), 1.6, 2 * YW, PARK, 'Y', seg=12)                       # axles

# Wheels: big off-road tyres with chunky tread, dark discs, bright hubs (the btr's recipe, larger)
for s in (1, -1):
    yo = s * (YW + WW / 2)
    for xc in AX:
        H.cyl((xc, s * YW, WR), WR - 0.4, WW, 3, 'Y', seg=44)
        for k in range(24):
            a = k * 2 * math.pi / 24; o = 1.3 if k % 2 else -1.3
            H.box((xc + (WR - 0.2) * math.cos(a), s * YW + o, WR + (WR - 0.2) * math.sin(a)), (2.2, WW - 2.6, 1.0), 3, ry=-(a + math.pi / 2))
        H.cyl((xc, yo - s * 0.1, WR), WR - 1.5, 0.5, 3, 'Y', seg=44)                 # sidewall bulge
        H.cyl((xc, yo + s * 0.05, WR), 6.6, 0.6, WHEEL, 'Y', seg=32)                # dished disc
        H.cyl((xc, yo + s * 0.2, WR), 6.8, 0.3, BRIGHT, 'Y', seg=32, r2=6.8)        # rim lip
        H.cyl((xc, yo + s * 0.1, WR), 5.8, 0.7, WHEEL, 'Y', seg=32)
        for k in range(8):
            a = k * math.pi / 4 + 0.2
            H.cyl((xc + 4.0 * math.cos(a), yo + s * 0.5, WR + 4.0 * math.sin(a)), 0.45, 0.3, BRIGHT, 'Y', seg=6)
        H.cyl((xc, yo + s * 0.55, WR), 2.5, 0.8, BRIGHT, 'Y', seg=20); H.cyl((xc, yo + s * 0.95, WR), 1.1, 0.4, DK, 'Y', seg=12)

# Mudguards: an angled steel fender over each tyre (front pair in team blue, under the cab; rear ones under the hopper, grey)
def fender(xc, s, mi, top=WR * 2 + 1.0):
    for x0, x1, z0, z1 in ((xc - 13.0, xc - 7.0, top - 4.5, top), (xc - 7.0, xc + 7.0, top, top), (xc + 7.0, xc + 13.0, top, top - 4.5)):
        H.hull([(x, s * y, z) for (x, z) in ((x0, z0), (x1, z1)) for y in (YW - WW / 2 - 0.6, YW + WW / 2 + 0.3) for z in (z, z + 1.2)], mi)
for s in (1, -1):
    fender(AX[0], s, TEAM_IDX)
    for xc in AX[1:]: fender(xc, s, 0, top=HF - 0.3)

# The cab: a lower body between the front wheels, the full-width upper cab over them, a raked windscreen, a roof plate, a lamp
# bar with four lamps and an amber beacon; side windows; a step and a grab rail; headlights at the nose's corners.
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CX0, 16.0, 13.0), (CX1, 16.0, 13.0), (CX0, 16.0, 24.6), (CX1 + 0.5, 16.0, 24.6)]], TEAM_IDX)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(CX0, CY, 24.4), (CX1 + 0.5, CY, 24.4), (CX1 + 0.5, CY - 0.6, 25.6), (CX1 - 3.6, CY - 0.8, CROOF), (CX0, CY - 0.8, CROOF)]], TEAM_IDX)
H.box((CX0 + 0.8, 0, CROOF + 0.6), (1.6, 2 * CY - 1.0, 1.2), 0)                    # roof's rear lip
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CX0 + 2.0, CY - 2.0, CROOF), (CX1 - 5.0, CY - 2.0, CROOF), (CX0 + 3.0, CY - 3.0, CROOF + 1.2), (CX1 - 6.0, CY - 3.0, CROOF + 1.2)]], 0)   # roof plate
WS = Vector((CROOF - 25.6, 0, 4.1)).normalized()                                     # the windscreen's normal (x, z)
H.hull([(CX1 + 0.5 - 4.1 * t + WS.x * d, s * (CY - 2.0), 25.6 + (CROOF - 25.6) * t + WS.z * d) for s in (1, -1) for t in (0.12, 0.88) for d in (0.05, 0.3)], GLASS)
H.box((CX1 - 1.6, 0, 28.4), (0.6, 0.8, 5.8), 0)                                      # the windscreen's middle pillar
for s in (1, -1):
    H.box((17.5, s * (CY + 0.05), 28.0), (13.0, 0.3, 4.6), GLASS)                   # side windows
    H.box((11.0, s * (CY + 0.12), 28.0), (0.8, 0.4, 5.0), TEAM_IDX)                  # door pillar
    H.box((CX1 + 0.6, s * 15.5, 23.5), (0.6, 3.6, 2.8), LAMP)                        # headlights (the nose's corners)
    H.box((CX1 + 0.2, s * 15.5, 23.5), (1.0, 4.4, 3.6), PARK)                        # their housings
    H.box((15.0, s * (CY + 1.0), 16.0), (5.0, 1.6, 0.8), PARK)                       # cab step
H.box((CX1 + 0.3, 0, 19.0), (0.5, 20.0, 8.0), BLK)                                   # the grille, behind the drum hood
for k in range(6): H.box((CX1 + 0.6, 0, 15.8 + k * 1.3), (0.4, 19.0, 0.5), DK)
H.box((CX1 - 6.5, 0, CROOF + 2.0), (2.4, 22.0, 1.6), PARK)                          # lamp bar
for y in (-8.0, -3.0, 3.0, 8.0): H.box((CX1 - 5.2, y, CROOF + 2.0), (0.4, 2.4, 1.0), LAMP)
H.cyl((CX0 + 4.0, 10.0, CROOF + 2.1), 1.3, 1.8, AMBER, 'Z', seg=14)                 # beacon
H.cyl((CX0 + 4.0, 10.0, CROOF + 1.1), 1.7, 0.6, PARK, 'Z', seg=14)
H.cyl((6.4, 16.0, 31.0), 1.2, 16.0, PARK, 'Z', seg=14)                              # exhaust stack behind the cab (left)
H.cyl((6.4, 16.0, 39.2), 1.4, 0.8, BLK, 'Z', seg=14)

# The gathering drum: a core with ten spiral flights (discs leaning alternately, read as an auger) and teeth on their rims.
H.cyl((DX, 0, DZ), 5.2, 2 * DY, DK, 'Y', seg=32)
NF = 10
for i in range(NF):
    y = -DY + 1.4 + i * (2 * DY - 2.8) / (NF - 1)
    tilt = 0.22 if (y > 0) else -0.22                                                 # (the two halves' flights turn toward the middle)
    F = Matrix.Translation((DX, y, DZ)) @ Matrix.Rotation(tilt, 4, 'Z')
    H.cyl((0, 0, 0), 7.4, 0.9, DSTEEL, 'Y', seg=32, F=F)
    for k in range(6):
        a = k * math.pi / 3 + i * 0.52
        H.box((0, 0, 0), (2.4, 1.1, 1.8), STEEL, F=F @ Matrix.Translation((7.6 * math.cos(a), 0, 7.6 * math.sin(a))) @ Matrix.Rotation(-a, 4, 'Y'))
# The left arm: an open yellow frame from the cab's front to the drum's bearing (the drum shows through it in profile)
for z0 in (18.0, 6.0):
    H.hull([(x, y, z) for (x, z) in ((CX1 - 1.0, z0), (CX1 - 1.0, z0 + 4.0), (DX, DZ - 2.0), (DX, DZ + 2.0)) for y in (DY + 0.6, DY + 3.6)], YEL)
H.cyl((DX, DY + 2.1, DZ), 4.2, 3.0, YEL, 'Y', seg=24); H.cyl((DX, DY + 3.7, DZ), 2.2, 0.6, BRIGHT, 'Y', seg=16)   # bearing
# The right end: the conveyor's intake housing behind the drum's axis (grey steel, a yellow bearing cap on the drum's end)
H.hull([(x, -y, z) for (x, z) in ((CX1 - 1.0, 4.0), (DX + 1.0, 4.0), (DX + 1.0, 17.0), (CX1 + 4.0, 23.0), (CX1 - 1.0, 23.0)) for y in (DY + 0.6, DY + 5.0)], 0)
H.cyl((DX, -(DY + 2.0), DZ), 4.2, 3.4, YEL, 'Y', seg=24); H.cyl((DX, -(DY + 3.8), DZ), 2.2, 0.6, BRIGHT, 'Y', seg=16)
# The hood over the drum: a curved shroud (radius 10.4 about the axis, from its front-top to behind it), yellow edge in front
for k in range(7):
    a0 = math.radians(48 + k * 18); a1 = math.radians(48 + (k + 1) * 18)
    pts = [(DX + r * math.cos(a), y, DZ + r * math.sin(a)) for a in (a0, a1) for r in (10.0, 11.4) for y in (-(DY + 5.0), DY + 3.6)]
    H.hull(pts, YEL if k == 0 else 0)
for k in range(5): H.box((DX + 7.2, -16 + k * 8, DZ + 8.6), (2.6, 3.4, 0.4), BLK, ry=-math.radians(48))   # hazard stripes on the edge

# The conveyor: an enclosed chute up the right side (y -21..-28) from the intake housing over the front wheel to the head
# housing, whose spout turns in over the hopper's front wall. Ribs and an inspection door along it.
CY0, CY1 = -21.0, -28.4
def chute(x0, zb0, x1, zb1, h, mi, yi=CY0, yo=CY1):
    H.hull([(x, y, z) for (x, zb) in ((x0, zb0), (x1, zb1)) for y in (yi, yo) for z in (zb, zb + h)], mi)
chute(36.0, 18.0, 4.0, 33.0, 6.5, 0)
for k in range(6):                                                                    # ribs
    t = (k + 0.5) / 6; x = 36.0 + (4.0 - 36.0) * t; zb = 18.0 + 15.0 * t
    chute(x - 0.5, zb - 0.25, x + 0.5, zb - 0.25, 7.0, DK, yi=CY0 + 0.25, yo=CY1 - 0.25)
H.hull([(x, y, z) for x in (-1.0, 6.0) for y in (CY0 + 1.0, CY1 - 0.4) for z in (32.0, 41.0)], 0)   # head housing
H.cyl((2.5, CY1 - 0.5, 37.0), 2.4, 0.8, YEL, 'Y', seg=20)                         # head pulley's cap
H.hull([(x, y, z) for x in (-2.5, 4.0) for y in (CY0 + 1.0, -9.0) for z in (36.4, 40.4)], 0)   # spout over the hopper
H.hull([(x, y, z) for x in (-3.0, 4.5) for y in (-9.0, -7.6) for z in (35.6, 40.6)], DK)   # its mouth's rim
H.box((0.8, -8.4, 35.4), (5.6, 1.0, 1.2), BLK)                                        # the mouth (dark)

# The hopper: floor, flared side walls (outer team blue, a grey steel lip on top), a front wall, a tailgate; worn liners
# inside. Two silver stripes on each side (the concept's livery), a ladder at the rear left.
def wall_pt(x, t, d, s):   # a point on a side wall's outer face: t 0 at the foot .. 1 at the rim, d proud of it
    y0, z0, y1, z1 = 26.0, HF, 29.2, HRIM; n = Vector((0, z1 - z0, -(y1 - y0))).normalized()
    return (x, s * (y0 + (y1 - y0) * t + n.y * d), z0 + (z1 - z0) * t + n.z * d)
H.box(((HX0 + HX1) / 2, 0, HF + 1.0), (HX1 - HX0, 52.0, 2.0), DK)                     # floor
for s in (1, -1):
    H.hull([(x, s * y, z) for x in (HX0, HX1) for (y, z) in ((26.0, HF), (29.2, HRIM), (27.0, HRIM), (24.0, HF + 2.0))], TEAM_IDX)
    H.hull([(x, s * y, z) for x in (HX0 + 2.0, HX1 - 2.2) for (y, z) in ((24.0, HF + 2.0), (27.0, HRIM - 0.4), (26.4, HRIM - 0.4), (23.4, HF + 2.0))], LINER)
    H.hull([(x, s * y, z) for x in (HX0 - 0.3, HX1 + 0.3) for (y, z) in ((26.6, HRIM), (29.8, HRIM), (29.8, HRIM + 1.2), (26.6, HRIM + 1.2))], 0)   # the lip
    for xa, xb in ((-36.0, -27.0), (-24.0, -19.0)):                                     # silver stripes, leaning back
        H.hull([wall_pt(x, t, d, s) for (x, t) in ((xa, 0.0), (xb, 0.0), (xa + 6.0, 1.0), (xb + 6.0, 1.0)) for d in (-0.1, 0.15)], 0)
    for x in (-30.0, -12.0): H.hull([wall_pt(x + dx, t, d, s) for dx in (-0.6, 0.6) for t in (0.05, 0.95) for d in (-0.1, 0.5)], DK)   # wall ribs
H.hull([(x, y, z) for x in (HX1 - 2.4, HX1) for y in (-29.2, 29.2) for z in (HF, 37.0)], TEAM_IDX)       # front wall
H.hull([(x, y, z) for x in (HX1 - 2.2, HX1 - 2.0) for y in (-26.6, 26.6) for z in (HF + 2.0, 36.2)], LINER)
H.box((HX1 - 1.2, 0, 37.4), (2.9, 59.8, 0.9), 0)                                       # its lip
H.hull([(x, y, z) for x in (HX0, HX0 + 2.0) for y in (-29.2, 29.2) for z in (HF, HRIM)], TEAM_IDX)       # tailgate
H.hull([(x, y, z) for x in (HX0 + 2.0, HX0 + 2.2) for y in (-26.6, 26.6) for z in (HF + 2.0, HRIM - 0.4)], LINER)
H.box((HX0 + 1.0, 0, HRIM + 0.6), (2.6, 59.6, 1.2), 0)                                 # its lip
for y in (-18.0, 18.0): H.cyl((HX0 + 0.3, y, HRIM - 1.0), 1.0, 5.0, PARK, 'Y', seg=12)   # tailgate hinges
for x in (-38.0, -26.0, -14.0, -2.0): H.box((x, 0, HF + 2.1), (0.8, 50.0, 0.3), BLK)   # floor seams
# Rear: bumper with hazard stripes, amber tail lights, a ladder up the left corner
H.box((-46.7, 0, 15.0), (2.4, 50.0, 5.0), YEL)
for k in range(6): H.box((-47.85, -20.0 + k * 8.0, 15.0), (0.3, 3.0, 5.2), BLK, rx=math.radians(35))
for s in (1, -1): H.box((-47.7, s * 21.0, 20.4), (0.6, 4.0, 1.6), AMBER); H.box((-47.4, s * 21.0, 20.4), (0.6, 4.8, 2.4), PARK)
for z in (18.0, 21.0, 24.0, 27.0, 30.0, 33.0): H.box((HX0 - 0.7, 22.5, z), (0.6, 4.0, 0.5), PARK)
for y in (20.5, 24.5): H.box((HX0 - 0.7, y, 26.0), (0.6, 0.6, 18.0), PARK)
hull = H.finish(0.5)
objs = [hull]

# ---- The ore heap (HV_LOAD=1): irregular rocks over a bed of fill. Crowns 1.1 game px over the rim in the middle, below the
# rim along the walls (the grey lip stays visible all round). Production plan: its own layer, drawn over the hull when loaded.
if LOADED:
    O = Part('heap'); rnd = random.Random(11)
    IX0, IX1, IY = HX0 + 2.6, HX1 - 2.8, 25.0
    def top(x, y):   # the heap's surface: a crown slightly behind the middle, falling to below the rim at the walls
        u = (x - (IX0 + IX1) / 2 + 3.0) / ((IX1 - IX0) / 2); v = y / IY
        return 31.5 + 7.6 * max(0.0, 1 - (u * u * 0.8 + v * v)) ** 0.8
    O.hull([(x, y, z) for x in (IX0, IX1) for y in (-IY + 0.6, IY - 0.6) for z in (HF + 2.0, 31.0)], ORED)   # the fill below
    for k in range(240):
        x = rnd.uniform(IX0 + 1.5, IX1 - 1.5); y = rnd.uniform(-IY + 2.0, IY - 2.0); z = top(x, y)
        r = rnd.uniform(1.6, 3.4) * (1.3 if z > 36.0 and rnd.random() < 0.4 else 1.0)
        pts = [(x + r * rnd.uniform(-1, 1), y + r * rnd.uniform(-1, 1), z - r * 0.8 + r * rnd.uniform(0, 1.3)) for _ in range(9)]
        O.hull(pts, ORE if rnd.random() < 0.72 else ORED)
    heap = O.finish(0.25)

# ---- Assembly (no turret or gun) -------------------------------------------------------------------------------------
RH.rig(objs, [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
if LOADED: heap.parent = RH.hroot; RH.PARTS['heap'] = [heap]   # (its own layer: parts_render.py can show it alone)
CONCEPT = [('dir2_s', math.pi / 2), ('dir0_e', 0.0), ('dir6_n', 6 * math.pi / 4), ('dir5_nw', 5 * math.pi / 4), ('dir3_sw', 3 * math.pi / 4), ('dir7_ne', 7 * math.pi / 4)]
PROD = dict(n=32, zc=0.0, team_index=TEAM_IDX, glow_index=LAMPW)
if RH.MODE == 'production' and LOADED: raise SystemExit('production is the empty truck (the shared hull sheet); the ore is the overlay mode')
RH.run(CONCEPT if RH.MODE == 'concept' else [], prod=PROD)


# ---- Gate 4: the ore overlay (HV_LOAD=1 ... overlay), into the same layers dir as the production ----------------------------
# heap/NN.png: the ore alone at each of the 32 facings, lit as in the whole truck (the hull present, casting and occluding,
# but a holdout: the hopper's walls and lip cut the heap where they stand in front of it, leaving alpha 0), so the game can
# lay it over the one shared hull frame; heap_nrm/ its lighting map (the hull a holdout there too); heap_mask/ empty (no team
# colour in the ore). No shadow layer: the heap stands at most 1.1 game px over the rim, inside the hull's own shadow.
def overlay(n=32):
    import json
    out = RH.OUT; S = RH.S
    for d in ('heap', 'heap_mask', 'heap_nrm'): os.makedirs(os.path.join(out, d), exist_ok=True)
    hulls, heaps = RH.PARTS['hull'], RH.PARTS['heap']
    nrm = RH._normal_mat(); lamp = RH._emit('nrmlamp', (0.5, 0.5, 1 / 255)); glow = RH.MATS[LAMPW]
    only = os.environ.get('MT_ONLY_FACINGS'); todo = [int(v) for v in only.split(',')] if only else range(n)
    for o in hulls: o.hide_render = False; o.visible_camera = True; o.is_holdout = True
    for o in heaps: o.hide_render = False; o.visible_camera = True; o.is_holdout = False
    for k in ('turret', 'barrel'):
        for o in RH.PARTS.get(k, []): o.hide_render = True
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

# ---- Mask edges (the Ranger's and Allied APC's step, Gate 4): after production and cameo (and alone as `<layers> maskfix`),
# each mask grows one pixel into strongly blue, opaque pixels next to it that it left out (the finished, sharpened colour
# pictures spread a panel's blue a little past the unfinished mask), so every side's colours cover the whole panel.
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
        blue = (c[..., 2] > c[..., 0] + 40) & (c[..., 2] > c[..., 1] + 30) & (c[..., 3] > 100)
        near = np.zeros_like(m)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1): near = np.maximum(near, np.roll(np.roll(m, dy, 0), dx, 1))
        grow = blue & (m < 200) & (near > 128)
        if grow.any():
            mi = Image.open(mp); a_ = np.asarray(mi.convert('RGBA')).copy(); a_[grow, :3] = 255
            if mi.mode == 'RGBA': a_[grow, 3] = np.maximum(a_[grow, 3], c[grow, 3])
            Image.fromarray(a_, 'RGBA').convert(mi.mode).save(mp); added += int(grow.sum())
    print('mask edges: %d px added' % added)
if RH.MODE in ('production', 'cameo', 'maskfix'): fix_masks(RH.OUT)

if RH.MODE == 'overlay':
    if not LOADED: raise SystemExit('overlay needs HV_LOAD=1')
    from PIL import Image
    overlay()
