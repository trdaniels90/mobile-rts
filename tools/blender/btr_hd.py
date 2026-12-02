"""Soviet Wheeled APC, `btr` (RA2 build): an original polygon model built to the Red Horizon vehicle art standard
(docs/vehicle-art-template.md) from the owner's Gate 1 choice, concept C "Scalloped Flanks" (voxels/btr/gate1_board.webp,
the rightmost column: visual guidance only; nothing is taken from the picture).
The shared module tools/blender/rh_vehicle.py holds the camera, light, materials, finishing and production; this file holds
only the btr's model and its local materials.

  /tmp/bvenv/bin/python -I tools/blender/btr_hd.py <out> concept [--hi]   dir0_e (front 3/4), dir6_n (rear 3/4), dir4_w
        (rear 3/4, the other side), dir5_nw (from behind), dir3_sw (profile), dir1_se (facing down), each with its shadow
  /tmp/bvenv/bin/python -I tools/blender/btr_hd.py <out> preview [--hi]   the 8 directions
  (true elevations, clay, parts alone: tools/blender/preview/parts_render.py, which runs this script unchanged)

Gate 2 (2026-12-01): the initial model for the owner's review. Not in the game: no data.js, simulation, renderer, packer,
shared-module or approved-vehicle change; no production sheets.

Design (owner's Gate 2 brief): a low, long eight-wheeled troop carrier, clearly lower and longer than the locked Allied APC.
Concept C kept: an inset roof (the troop deck a raised block set in from the hull's sides, a ledge round it), a shallow
faceted bow (a long low upper glacis, the nose narrowed in plan, a short lower plate swept back), and scalloped flanks: four
distinct open wheel arches a side cut into the lower side armour, a bridge of armour between each pair of wheels. Dark Soviet
armour (the Heavy Tank's and Mammoth's), deep-red panels on the sloped shoulders (widened from the concept's stripe, clear of
the arches) and two red strips along the bow's edges. A compact faceted roof mount (its own turning layer) with one short
heavy machine gun (its own recoiling layer, starting at the mantlet's face: the Allied APC's Gate 3 layering lesson).

Size (design units, 4 a game px): hull 100 x 51.2 (25 x 12.8 game px; data.js len 25, wid 13), shoulder ledge 24.4 (6.1),
main roof 30 (7.5), top of the mount 38.2 (9.55). data.js (r 9, carry 5, speed, weapon) and the simulation are unchanged.
Wheels at x +-11.5 and +-33.5 units (+-2.9, +-8.4 game px: close to the btr's wheel-throw points in world.js VEH_DEATH,
+-3 and +-8). The mount's pivot is 4 units (1 game px) ahead of the middle.
Muzzle (recorded for production's flash and tracers; production sets zc): the gun's axis 8.6 game px above the ground, its
tip 4.65 game px ahead of the mount's pivot (5.65 ahead of the hull's centre): pack.py --muzzle 4.65 <8.6 - zc> --turret-off 1.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
from mathutils import Vector, Matrix
import bpy

# ---- Local materials: the approved Soviet armour and red (Heavy Tank, Mammoth), plus the wheeled vehicles' parts ---------
ARMOUR_RGB = tuple(float(v) for v in os.environ.get('BT_ARMOUR', '0.14,0.145,0.16').split(','))
RED_RGB = tuple(float(v) for v in os.environ.get('BT_RED', '0.33,0.011,0.009').split(','))
RH.MATS[0] = pbr('armour_bt', ARMOUR_RGB, ST['metal'], ST['rough'] + 0.05, brushed=1, edge=ST['edge'], dark=ST['dark'], mottle=ST['mottle'] * 1.4,
                 grain=ST['grain'] * 1.2, ao=ST['ao'], panel=0.16, grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 0.75)
RH.MATS[TEAM_IDX] = pbr('team_bt', RED_RGB, 0.38, 0.36, edge=ST['edge'] * 0.85, dark=ST['dark'], mottle=ST['mottle'] * 0.8, grain=ST['grain'] * 0.7,
                        ao=ST['ao'], panel=0.07, grad=ST['grad'] * 0.7, wear=ST['wear'] * 0.6)
TEAM_RGB = RED_RGB
RH.MATS[3] = pbr('tyre_bt', (0.034, 0.034, 0.036), 0.0, 0.78, edge=ST['edge'] * 0.3, grain=ST['grain'] * 1.6, mottle=ST['mottle'] * 0.6, ao=ST['ao'])   # matte rubber
RH.MATS[9] = pbr('rim_bt', (0.4, 0.41, 0.42), 0.75, 0.36, edge=ST['edge'] * 0.8, ao=ST['ao'] * 0.7, grain=ST['grain'])   # hubs: duller steel
PARK = len(RH.MATS); RH.MATS.append(pbr('parkerized_bt', (0.05, 0.052, 0.056), 0.65, 0.52, edge=ST['edge'] * 0.6, grain=ST['grain'], ao=ST['ao']))
GMET = len(RH.MATS); RH.MATS.append(pbr('gunmetal_bt', (0.085, 0.09, 0.096), 0.7, 0.42, edge=ST['edge'] * 0.45, grain=ST['grain'] * 0.6, ao=ST['ao'] * 0.8))
GLIT = len(RH.MATS); RH.MATS.append(pbr('gunlit_bt', (0.5, 0.51, 0.53), 0.85, 0.3, edge=ST['edge'] * 0.5, ao=ST['ao'] * 0.5))   # the barrel's lit top edge
AMBER = len(RH.MATS); RH.MATS.append(pbr('amber_bt', (0.9, 0.42, 0.04), 0.0, 0.3, ao=0, emit=(0.95, 0.4, 0.03)))   # rear lights (red is team colour)
DK, BLK, GLASS, BRIGHT = 1, 7, 8, 9

# ---- Hull (design units: x -49.5..50 forward, y with +y the vehicle's left, z up) ---------------------------------------
H = Part('hull')
XF, XR = 50.0, -49.5            # the nose's tip, the rear face
BELLY = 5.5                     # the belly between the wheels
SKT = 16.4                      # the side armour's band: from here up (the arches' tops), the bridges below it
FEN, YS = 19.0, 25.6            # the fender line (top of the vertical band) and the hull's side faces
LEDGE, YL = 24.0, 20.4          # the shoulder slopes in and up to the ledge round the roof
ROOF, YD = 30.0, 15.6           # the inset troop roof and its half width (its sides lean in 1 unit from the ledge)
YI = 19.4                       # the lower hull's inner wall (behind the wheels: the wheel wells)
XD0, XD1 = 24.0, -40.0          # the roof's front edge (top of the glacis) and its rear edge (top of the rear slope)

# The lower hull between the wheels: belly, the bow's lower plate swept back, a rear plate.
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(-46.0, YI, BELLY), (XR, YI, 9.5), (XR, YI, SKT), (47.0, 15.5, SKT), (39.0, 15.0, BELLY), (36.0, YI, BELLY)]], 0)
H.box((0.0, 0, BELLY + 0.3), (80.0, 2 * YI - 2.0, 0.8), DK)                  # the dark underside
for s in (1, -1): H.box((0.0, s * (YI + 0.25), (BELLY + SKT) / 2 + 0.4), (90.0, 0.5, SKT - BELLY - 0.8), DK)   # wheel wells (dark)

# The upper hull: the vertical band over the arches, the shoulder sloping in to the ledge, one piece from the bow's root
# (x 24) to the rear; the bow and the rear are their own pieces so their facets stay sharp.
def xs(x, yo=YS, yl=YL):        # a cross-section of the band and shoulder at x
    return [(x, yo, SKT), (x, yo, FEN), (x, yl, LEDGE), (x, 14.0, LEDGE), (x, 14.0, SKT)]
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in xs(XD0) + xs(-44.0)], 0)
# The bow: a long, shallow upper glacis from the roof's front edge to the nose (24 degrees), the nose narrowed in plan
# (chamfered corners: facets that catch the key light), the band and shoulder running into it.
GZ, GX = 21.0, 44.0             # the glacis's foot (the nose's upper break)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(XD0, YD, ROOF), (XD0, YL, LEDGE), (XD0, YS, FEN), (XD0, YS, SKT), (41.0, YS, SKT), (41.0, YS, FEN - 0.4),
         (GX, 21.0, GZ), (48.5, 15.5, 17.6), (XF, 13.0, SKT), (47.5, 20.5, SKT)]], 0)
# The rear: the band and shoulder closing on a near-vertical rear face, the roof sloping down to it.
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        xs(-44.0) + [(XR, 24.0, SKT), (XR, 24.0, FEN - 0.2), (-48.2, 19.6, LEDGE - 0.2), (-48.2, 14.0, LEDGE - 0.2), (XR, 14.0, SKT)]], 0)
# The inset troop roof: a raised block set in from the sides (a ledge round it), its front running into the glacis, its
# rear sloping down to the engine deck's edge.
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(XD0, YD, ROOF), (XD0 + 1.0, YD + 1.2, LEDGE), (XD1, YD, ROOF), (-46.5, YD + 0.4, 26.6), (-47.0, YD + 1.2, LEDGE)]], 0)

# Scalloped flanks: four open arches a side (flat tops at the band, sides flaring out downward), a bridge of side armour
# between each pair of wheels, the bow's and rear's corner pieces.
WX = [-33.5, -11.5, 11.5, 33.5]  # the axles (x)
AT, AB, ZB = 7.8, 9.8, 7.0       # an arch's half width at its top and at the bridges' foot; the bridges' foot (z)
def flank(poly, s):             # an x-z outline extruded across the side armour (y YI..YS)
    H.hull([(x, s * y, z) for (x, z) in poly for y in (YI, YS)], 0)
for s in (1, -1):
    for a, b in zip(WX, WX[1:]):
        flank([(a + AT, SKT), (b - AT, SKT), (b - AB, ZB), (a + AB, ZB)], s)
    H.hull([(x, s * y, z) for (x, y, z) in [(WX[-1] + AT, YI, SKT), (WX[-1] + AT, YS, SKT), (WX[-1] + AB, YI, ZB), (WX[-1] + AB, YS, ZB),
                                            (41.0, YS, SKT), (41.0, YS, ZB + 0.6), (46.5, YI, SKT), (45.0, YI, ZB + 1.2)]], 0)
    H.hull([(x, s * y, z) for (x, y, z) in [(WX[0] - AT, YI, SKT), (WX[0] - AT, YS, SKT), (WX[0] - AB, YI, ZB), (WX[0] - AB, YS, ZB),
                                            (XR, 24.0, SKT), (XR, 24.0, ZB + 0.4), (XR, YI, SKT), (XR, YI, ZB)]], 0)
    for a in WX:                # a thin raised lip along each arch's top (catches the key light: the scallops read)
        H.box((a, s * (YS + 0.2), SKT + 0.45), (2 * AT + 0.4, 0.5, 0.9), 0)
    for x in (-39.0, 2.0, 20.0):   # plate seams on the band
        H.box((x, s * (YS + 0.06), (SKT + FEN) / 2), (0.25, 0.2, FEN - SKT - 0.5), DK)

# Deep-red shoulder panels (team colour, painted 0.15 proud): most of the shoulder's slope, nearly the hull's length; the
# arches stay clear (the panels stop 0.3 game px above the arches' tops, just over their lips). The concept's stripe
# widened: folded over the fender edge, 0.35 game px down the band and 0.93 of the slope, about 2 game px across.
NY, NZ = (LEDGE - FEN), (YS - YL); NL = math.hypot(NY, NZ); NY, NZ = NY / NL, NZ / NL   # the slope's outward normal (y, z)
def on_slope(t, d):            # a point t of the way up the shoulder, d proud of it (y, z)
    return (YS + (YL - YS) * t + NY * d, FEN + (LEDGE - FEN) * t + NZ * d)
PANEL_S = (-41.5, 21.5, 0.93, SKT + 1.2)  # x range; how far up the slope; the foot on the band (clear of the arches' lips)
for s in (1, -1):   # one piece folded over the fender edge: the band's upper part and most of the slope
    H.hull([(x, s * y, z) for x in PANEL_S[:2] for (y, z) in [(YS + 0.15, PANEL_S[3]), (YS - 0.3, PANEL_S[3]), (YS + 0.15, FEN),
            on_slope(0.0, 0.15), on_slope(PANEL_S[2], 0.15), on_slope(PANEL_S[2], -0.1)]], TEAM_IDX)
# Red strips along the bow's edges (the long shoulders turning onto the glacis), the glacis's middle left grey.
gzx = lambda x: ROOF + (GZ - ROOF) * (x - XD0) / (GX - XD0)                 # the glacis's height at x
gyx = lambda x: YD + (21.0 - YD) * (x - XD0) / (GX - XD0)                   # its half width at x
GN = Vector((ROOF - GZ, 0, GX - XD0)).normalized()                          # its normal (x, z)
for s in (1, -1):
    pts = []
    for x in (26.5, 41.5):
        for w in (0.9, 5.0):
            for d in (-0.1, 0.15): pts.append((x + GN.x * d, s * (gyx(x) - w), gzx(x) + GN.z * d))
    H.hull(pts, TEAM_IDX)
# Glacis details: driver's vision blocks along the roof's front edge, headlights at the nose's corners, a splash board,
# tow hooks on the lower plate.
for y in (-9.0, -5.8, 5.8, 9.0): H.box((XD0 + 1.0, y, gzx(XD0 + 1.0) + 0.5), (1.8, 2.4, 1.0), GLASS, ry=math.atan2(ROOF - GZ, GX - XD0))
H.hull([(x, y, gzx(x) + lz) for x in (31.5, 33.0) for y in (-7.0, 7.0) for lz in (0.0, 1.6)], 0)          # splash board
for s in (1, -1):
    H.box((45.6, s * 17.6, 20.4), (2.2, 2.6, 2.0), PARK)                       # lamp housing
    H.box((46.75, s * 17.6, 20.5), (0.3, 2.0, 1.4), 6)                         # lens
    H.box((44.0, s * 12.0, 7.6), (3.0, 2.2, 2.2), DK); H.cyl((45.6, s * 12.0, 7.6), 1.0, 1.0, PARK, 'Y', seg=12)   # tow hooks

# The roof: commander's and driver's round hatches up front, the mount's fixed collar, two troop hatches behind it, the
# engine grilles on the rear slope, grab handles.
for y in (-8.5, 8.5):
    H.cyl((17.0, y, ROOF + 0.45), 4.0, 0.9, 0, 'Z', seg=32); H.cyl((17.0, y, ROOF + 0.95), 3.2, 0.2, DK, 'Z', seg=32)
    H.box((17.0, y, ROOF + 1.15), (0.9, 4.0, 0.45), PARK)
PIV = (4.0, 0.0, ROOF + 0.2)
H.cyl((PIV[0], 0, ROOF + 0.55), 7.2, 1.1, 0, 'Z', seg=40)                   # the mount's fixed collar
for y in (-8.0, 8.0):                                                       # troop hatches in dark seams, hinges outboard
    H.box((-15.0, y, ROOF + 0.05), (13.0, 8.6, 0.3), BLK)
    H.box((-15.0, y, ROOF + 0.45), (11.8, 7.4, 0.8), 0)
    H.box((-15.0, y * 1.0 + (2.6 if y > 0 else -2.6), ROOF + 1.0), (8.0, 0.6, 0.5), PARK)
for y in (-7.2, 7.2):                                                       # engine grilles: dark wells, slats low in them
    H.box((-31.0, y, ROOF + 0.15), (13.0, 9.6, 0.5), BLK)
    for k in range(6): H.box((-36.4 + k * 2.15, y, ROOF + 0.3), (0.8, 9.0, 0.55), DK)
for s in (1, -1):
    for x in (-28.0, 0.0):
        H.box((x, s * (YD - 1.4), ROOF + 0.95), (3.4, 0.5, 0.5), PARK)
        for dx in (-1.5, 1.5): H.box((x + dx, s * (YD - 1.4), ROOF + 0.45), (0.5, 0.5, 0.9), PARK)
H.box((-44.0, -11.0, 27.6), (3.4, 5.0, 2.6), DK); H.cyl((-44.0, -11.0, 29.2), 1.0, 0.8, BLK, 'Z', seg=12)   # exhaust box

# Rear face: a small rear hatch outlined, amber lights high on the corners, towing points, a lifting eye each side.
H.box((XR - 0.1, 0, 13.0), (0.3, 16.0, 8.0), BLK)
H.box((XR - 0.3, 0, 13.0), (0.5, 15.0, 7.0), 0)
H.box((XR - 0.6, 4.5, 13.0), (0.5, 1.0, 2.6), PARK)
for s in (1, -1):
    H.box((XR - 0.3, s * 21.0, 17.0), (0.6, 2.2, 1.6), PARK); H.box((XR - 0.62, s * 21.0, 17.0), (0.2, 1.7, 1.1), AMBER)
    H.box((XR - 0.9, s * 13.0, 8.6), (1.8, 3.0, 2.6), DK); H.cyl((XR - 1.6, s * 13.0, 8.6), 0.9, 0.8, PARK, 'Y', seg=12)
    for x in (-44.0, 40.0): H.cyl((x, s * (YS + 0.35), FEN - 0.9), 0.9, 0.7, PARK, 'Y', seg=12)

# Wheels: eight big tyres in the arches (chunky tread that breaks the outline at the bottom), a dark dished disc, a bright
# hub with a dark cap and bolts. Their outer faces just inside the side armour's face.
WR, WW = 7.4, 5.4               # tyre radius (1.85 game px), width
WZ, YW = WR, 22.4               # axle height; the tyres' middle (y)
for s in (1, -1):
    yo = s * (YW + WW / 2)
    for xc in WX:
        H.cyl((xc, s * YW, WZ), WR - 0.35, WW, 3, 'Y', seg=40)
        for k in range(22):                                                 # tread blocks, alternate ones offset
            a = k * 2 * math.pi / 22; o = 0.9 if k % 2 else -0.9
            H.box((xc + (WR - 0.15) * math.cos(a), s * YW + o, WZ + (WR - 0.15) * math.sin(a)), (1.7, WW - 1.9, 0.75), 3, ry=-(a + math.pi / 2))
        H.cyl((xc, yo - s * 0.1, WZ), WR - 1.3, 0.4, 3, 'Y', seg=40)        # the sidewall's bulge
        H.cyl((xc, yo + s * 0.05, WZ), 4.3, 0.6, WHEEL, 'Y', seg=32)        # dished disc (dark)
        H.cyl((xc, yo + s * 0.2, WZ), 4.4, 0.3, BRIGHT, 'Y', seg=32, r2=4.4)  # the rim's lip
        H.cyl((xc, yo + s * 0.1, WZ), 3.7, 0.7, WHEEL, 'Y', seg=32)
        for k in range(6):
            a = k * math.pi / 3 + 0.25
            H.cyl((xc + 2.6 * math.cos(a), yo + s * 0.5, WZ + 2.6 * math.sin(a)), 0.3, 0.3, BRIGHT, 'Y', seg=6)
        H.cyl((xc, yo + s * 0.55, WZ), 1.7, 0.8, BRIGHT, 'Y', seg=20); H.cyl((xc, yo + s * 0.95, WZ), 0.75, 0.4, DK, 'Y', seg=12)
hull = H.finish(0.5)

# ---- Weapon mount (the 'turret' layer, about its pivot; +x forward): a compact faceted mount on the roof collar -----------
# A turning ring, a low eight-sided body leaning in to a flat top (11.6 units across at the foot), a sighting block on top,
# a mantlet in the front face (the gun's slot, dark) and a small ammunition box on the left.
T = Part('turret')
T.cyl((0, 0, 0.55), 6.6, 1.1, PARK, 'Z', seg=40)                            # the turning ring
for k in range(8):
    a = k * math.pi / 4 + 0.39; T.cyl((6.0 * math.cos(a), 6.0 * math.sin(a), 1.15), 0.32, 0.3, BRIGHT, 'Z', seg=6)
oct_ = lambda r, z, dx=0.0: [(dx + r * math.cos(k * math.pi / 4 + math.pi / 8), r * math.sin(k * math.pi / 4 + math.pi / 8), z) for k in range(8)]
T.hull(oct_(5.8, 1.0, -0.3) + oct_(5.9, 3.6, -0.3) + oct_(4.3, 6.6, -0.9), 0)   # the body: low, leaning in
T.hull([(x, y, z) for x in (-3.6, -0.4) for y in (-2.2, 1.6) for z in (6.4, 7.9)], 0)   # sighting block
T.box((-0.2, -0.3, 7.25), (0.4, 2.8, 0.9), GLASS)                            # its glass, facing forward
T.cyl((-3.0, 2.6, 6.85), 1.3, 0.5, DK, 'Z', seg=20)                         # the gunner's small hatch
GA = (4.4, 0.0, 4.2)                                                        # the gun's trunnion (its pivot on the mount)
T.hull([(x, y, z) for x in (4.4, 6.3) for y in (-2.3, 2.3) for z in (2.2, 6.0)], PARK)   # mantlet (fixed: the gun slides in it)
T.box((6.35, 0, 4.2), (0.2, 2.6, 2.6), BLK)                                 # the slot (dark)
T.box((-1.6, 5.4, 2.8), (3.2, 1.8, 2.4), PARK); T.box((-1.6, 5.4, 4.1), (3.4, 2.0, 0.3), PARK)   # ammunition box and lid
turret = T.finish(0.3)

# ---- Machine gun (the 'barrel' layer, from its trunnion; +x out along it): short, heavy, drawn thicker than life -------
# The layer starts at the mantlet's face (nothing of it behind the mount's front: art.js draws it over the mount when it
# points toward the camera). Barrel 2.7 units across (0.68 game px, as the Allied APC's 0.7) with a lit top edge.
GLEN = float(os.environ.get('BT_GUN', 14.2))                                # the tip (x, from the trunnion)
B = Part('barrel')
B.cyl((2.85, 0, 0), 1.75, 1.7, PARK, 'X', seg=20)                           # the sleeve out of the mantlet
B.cyl(((3.7 + GLEN - 1.5) / 2, 0, 0), 1.35, GLEN - 1.5 - 3.7, GMET, 'X', seg=24)   # the heavy barrel
B.box(((3.7 + GLEN - 1.5) / 2, 0, 1.2), (GLEN - 1.5 - 3.7, 0.95, 0.32), GLIT)      # its lit top edge
B.cyl((GLEN - 0.75, 0, 0), 1.65, 1.5, PARK, 'X', seg=20, r2=1.5)            # flash hider
B.cyl((GLEN + 0.02, 0, 0), 0.9, 0.12, BLK, 'X', seg=14)                     # the bore
barrel = B.finish(0.18)
MUZZLE = ((GA[0] + GLEN) / 4, (PIV[2] + GA[2]) / 4)                         # (game px ahead of the pivot, the axis's height)

# ---- Assembly ---------------------------------------------------------------------------------------------------------
RH.rig([hull], [turret], [barrel], turret_at=PIV, gun_at=GA)
CONCEPT = [('dir0_e', (0.0, 0.0)), ('dir6_n', (6 * math.pi / 4, 6 * math.pi / 4)), ('dir4_w', (math.pi, math.pi)),
           ('dir5_nw', (5 * math.pi / 4, 5 * math.pi / 4)), ('dir3_sw', (3 * math.pi / 4, 3 * math.pi / 4)), ('dir1_se', (math.pi / 4, math.pi / 4))]
# Production (Gate 4): zc 8.6 game px, the height the mount's pictures are centred at (the mount's middle, 7.55-9.53) and the
# gun's axis (30.2 + 4.2 units), so pack.py --muzzle 4.65 0.0 (the tip 18.6 units out from the pivot) --turret-off 1.0.
RH.run(CONCEPT if RH.MODE == 'concept' else [], prod=dict(n=32, zc=8.6, team_index=TEAM_IDX, glow_index=6))

# ---- Mask edges (the Ranger's and Allied APC's step, for red): after production and cameo (and alone as `<layers> maskfix`),
# each layer's mask grows one pixel into strongly red, opaque pixels next to it that it left out (the finished, sharpened
# colour pictures spread a panel's red a little past the unfinished mask), so every side's colours cover the whole panel.
# Amber lamps (orange: green well above blue) and everything not red are never taken.
def fix_masks(out):
    import numpy as np
    from PIL import Image
    added = 0
    pairs = [(os.path.join(out, lay, f), os.path.join(out, lay + '_mask', f)) for lay in ('hull', 'turret', 'barrel')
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
if RH.MODE in ('concept', 'preview', 'none'): print('muzzle: %.3f game px ahead of the pivot, axis %.3f game px high' % MUZZLE)
