"""Rebel Skirmisher, HUD portrait model (Phase 2.2). Offline only: it makes the portrait and never goes into the game, whose
Skirmisher stays the voxel model built by tools/blender/skirmisher.py.

The voxel model's identity and silhouette, detailed to the HD vehicle standard: a short-wheelbase pickup adapted in a local
workshop, faded olive paint, a square upright cab with a team-colour roof and team-colour door panels, a charcoal open bed
with a canvas roll, and a pedestal heavy machine gun with a broad welded team-colour shield at the tail. Proportions follow
skirmisher.py at 4 design units a voxel (one game pixel): length 64, wheels at x +-18 (radius 8.4), cab roof 36, bed sides 24.
Detail added for the portrait: proper off-road tyres with tread, steel wheels with hubs and wheel nuts, a framed two-pane
windscreen with wipers, door seams, handles and mirrors, body panels with a creased hood and front fenders, a barred grille,
round headlights in bezels, a welded bumper, stake pockets, jerry cans, and the gun's receiver, perforated barrel jacket,
flash hider, ammunition can and belt, and spade grips. Phase 2.3: a lower cab on a longer hood, the windscreen raked, the gun
raised on a taller pedestal so it shows over the cab; no insignia in the model (a decal slot on the doors, models/insignia.py).

Run by the portrait studio (studio.py) on the shared module rh_vehicle.py read from the RA2 branch, with the mode
'studio-build-only' (no render here):  <python with bpy> -I skirm_hd.py <out> studio-build-only
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
from mathutils import Vector, Matrix
import bpy, bmesh

# ---- Materials: the Rebel paint (the voxel model's colours, linear), on the shared module's physically based finish ------
def lin(h): return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))
OLIVE, OLIVE_D, CHARC = lin('#6b6a45'), lin('#55543a'), lin('#2a2a27')
TEAL = lin('#4e8580')
RH.MATS[0] = pbr('olive_sk', tuple(v * 0.92 for v in OLIVE), ST['metal'] - 0.3, ST['rough'] + 0.16, brushed=0, edge=ST['edge'] * 0.8, dark=ST['dark'],
                 mottle=ST['mottle'] * 1.5, grain=ST['grain'] * 1.3, ao=ST['ao'], panel=ST['panel'] * 1.3, grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 1.3)
RH.MATS[TEAM_IDX] = pbr('teal_sk', tuple(v * 0.9 for v in TEAL), 0.2, 0.46, edge=ST['edge'] * 0.7, dark=ST['dark'], mottle=ST['mottle'] * 1.2,
                        grain=ST['grain'], ao=ST['ao'], panel=0.06, grad=ST['grad'] * 0.7, wear=ST['wear'] * 0.8)   # sun-faded team paint
RH.MATS[3] = pbr('tyre_sk', (0.036, 0.034, 0.03), 0.0, 0.8, edge=ST['edge'] * 0.35, grain=ST['grain'] * 1.8, mottle=ST['mottle'] * 0.9, ao=ST['ao'])
RH.MATS[8] = pbr('glass_sk', (0.012, 0.018, 0.024), 0.0, 0.14, ao=0)
RH.MATS[9] = pbr('rim_sk', (0.26, 0.255, 0.22), 0.6, 0.46, edge=ST['edge'] * 0.8, ao=ST['ao'] * 0.7, grain=ST['grain'] * 1.2)   # painted steel wheels
OLD = len(RH.MATS); RH.MATS.append(pbr('olive_d_sk', tuple(v * 0.9 for v in OLIVE_D), ST['metal'] - 0.3, ST['rough'] + 0.18, edge=ST['edge'] * 0.7,
                                       dark=ST['dark'], mottle=ST['mottle'] * 1.4, grain=ST['grain'] * 1.3, ao=ST['ao'], panel=0.08, wear=ST['wear'] * 1.2))
CHAR = len(RH.MATS); RH.MATS.append(pbr('charcoal_sk', CHARC, 0.55, 0.55, edge=ST['edge'] * 0.75, dark=ST['dark'], mottle=ST['mottle'] * 1.2,
                                        grain=ST['grain'] * 1.4, ao=ST['ao'], panel=0.1, wear=ST['wear']))   # the bed and the trim: worn steel
PARK = len(RH.MATS); RH.MATS.append(pbr('park_sk', (0.05, 0.052, 0.054), 0.65, 0.5, edge=ST['edge'] * 0.6, grain=ST['grain'], ao=ST['ao']))
GMET = len(RH.MATS); RH.MATS.append(pbr('gunmetal_sk', (0.085, 0.088, 0.092), 0.72, 0.4, edge=ST['edge'] * 0.5, grain=ST['grain'] * 0.6, ao=ST['ao'] * 0.8))
CANV = len(RH.MATS); RH.MATS.append(pbr('canvas_sk', (0.3, 0.25, 0.14), 0.0, 0.88, mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 1.6, ao=ST['ao'], panel=0.1, edge=ST['edge'] * 0.2))
STRAP = len(RH.MATS); RH.MATS.append(pbr('strap_sk', (0.06, 0.045, 0.025), 0.0, 0.8, grain=ST['grain'], ao=ST['ao']))
AMBER = len(RH.MATS); RH.MATS.append(pbr('amber_sk', (0.9, 0.42, 0.04), 0.0, 0.3, ao=0, emit=(0.95, 0.4, 0.03)))
CHROME = len(RH.MATS); RH.MATS.append(pbr('bezel_sk', (0.5, 0.5, 0.48), 0.9, 0.28, edge=ST['edge'] * 0.5, ao=ST['ao'] * 0.5))
BRASS = len(RH.MATS); RH.MATS.append(pbr('brass_sk', (0.36, 0.25, 0.08), 0.85, 0.42, ao=ST['ao'] * 0.6))
DK, BLK, GLASS, LAMP = 1, 7, 8, 6
V = 4.0   # design units a voxel

# ---- Body (design units: x -32..32 forward, +y the truck's left, z up) -------------------------------------------------
H = Part('hull')
WX, WR, WW, YW = 18.0, 8.4, 7.4, 20.2          # axles at +-18, tyre radius, width, the tyres' middle
WZ = WR + 0.5
XF, XR = 31.6, -32.0                            # bumper face, tailgate face
YB = 19.6                                       # body sides
# Frame and belly
H.box((0, 0, 10.0), (60.0, 26.0, 4.0), PARK)
for s in (1, -1): H.box((0, s * 11.0, 8.0), (62.0, 3.0, 3.0), DK)        # frame rails
for x in (WX, -WX): H.cyl((x, 0, WZ), 1.6, 2 * YW - 6.0, DK, 'Y', seg=12)   # axles
for s in (1, -1): H.box((-WX, s * 9.0, WZ + 2.2), (14.0, 2.0, 1.4), PARK)   # leaf springs (rear)
H.cyl((-6.0, -14.0, 9.0), 1.0, 30.0, PARK, 'X', seg=10); H.cyl((-21.5, -14.0, 9.0), 1.3, 2.4, BLK, 'X', seg=10)   # exhaust

# Nose: the engine compartment (x 16..31), the hood with a centre crease, the front fenders over the wheels
HT0, HT1 = 23.6, 22.6                           # hood top at the windscreen and at the grille
HX0 = 14.0                                      # the hood's back edge: the cab's front (Phase 2.3: a longer hood)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(HX0, 14.0, 12.0), (30.4, 14.0, 12.0), (HX0, 14.0, HT0 - 1.0), (30.4, 14.0, HT1 - 1.0),
                                                       (HX0, 12.6, HT0), (30.0, 12.6, HT1)]], 0)
H.hull([(x, y, z) for (x, y, z) in [(HX0, -1.2, HT0), (HX0, 1.2, HT0), (30.0, -1.2, HT1), (30.0, 1.2, HT1), (HX0, 0, HT0 + 0.5), (30.0, 0, HT1 + 0.45)]], 0)   # crease
for s in (1, -1):
    H.box((23.0, s * 8.0, (HT0 + HT1) / 2 + 0.25), (8.0, 0.5, 0.3), DK)              # hood hinge line / louvre strip
    for k in range(5): H.box((16.8 + k * 1.3, s * 10.6, HT0 - 0.1), (0.5, 3.2, 0.2), BLK)   # louvres by the windscreen
    H.box((29.2, s * 5.0, HT1 + 0.15), (1.4, 1.2, 0.5), PARK)                      # hood latches
    # front fender: an arch over the tyre, its top running back into the cab's foot
    fx = WX
    ring = [(fx + (WR + 2.6) * math.cos(a), WZ + (WR + 2.6) * math.sin(a) * 0.9) for a in [math.pi * i / 14 for i in range(15)]]
    pts = [(x, s * y, z) for (x, z) in ring for y in (13.6, YB + 0.6)] + [(x, s * y, z) for x in (fx - WR - 2.6, fx + WR + 2.6) for y in (13.6, YB + 0.6) for z in (WZ - 0.5,)]
    H.hull([p for p in pts if p[2] >= WZ + 3.0] + [(fx - WR - 2.0, s * y, 19.5) for y in (13.6, YB + 0.6)] + [(fx + WR + 1.6, s * y, 18.5) for y in (13.6, YB)]
           + [(fx - WR - 2.0, s * y, WZ + 3.0) for y in (13.6, YB + 0.6)] + [(fx + WR + 2.4, s * y, WZ + 3.0) for y in (13.6, YB)], 0)
    H.hull([(x, s * y, z) for x in (fx - WR - 1.4, fx + WR + 1.4) for y in (13.0, YB - 0.6) for z in (WZ, WZ + WR + 1.2)], BLK)   # wheel well
    H.box((fx - WR - 2.3, s * (YB - 1.2), 14.0), (0.8, 3.0, 9.0), OLD)           # fender's rear lip to the cab
# Grille: an olive frame, vertical charcoal bars over black, round headlights in bezels, amber indicators
H.box((30.6, 0, 17.4), (1.2, 26.0, 10.6), 0)
H.box((31.0, 0, 17.4), (0.6, 18.0, 7.6), BLK)
for k in range(9): H.box((31.3, -7.2 + k * 1.8, 17.4), (0.8, 0.7, 7.6), CHAR)
H.box((31.4, 0, 21.6), (0.9, 19.0, 0.9), OLD); H.box((31.4, 0, 13.2), (0.9, 19.0, 0.9), OLD)
for s in (1, -1):
    H.cyl((31.2, s * 13.6, 18.4), 3.0, 1.2, CHROME, 'X', seg=24); H.cyl((31.7, s * 13.6, 18.4), 2.4, 0.4, LAMP, 'X', seg=24)
    H.cyl((31.5, s * 13.6, 14.4), 0.9, 0.6, AMBER, 'X', seg=12)
# Bumper: a welded workshop bumper (box section, a plate on the front, tow hooks, two short uprights)
H.box((33.2, 0, 11.2), (3.2, 42.0, 3.6), CHAR); H.box((34.9, 0, 11.2), (0.4, 40.0, 2.6), PARK)
for s in (1, -1):
    H.box((33.6, s * 8.0, 15.0), (1.6, 1.6, 6.0), CHAR); H.cyl((35.2, s * 8.0, 9.6), 1.0, 1.2, PARK, 'Y', seg=10)
    for y in (-15.0, -9.0, 9.0, 15.0): H.cyl((35.1, y, 12.0), 0.35, 0.4, PARK, 'X', seg=6)   # weld bolts

# Cab (Phase 2.3): lower and set back on a longer hood, the windscreen raked back, so it reads as a pickup rather than a box;
# olive sides, the team-colour roof and door panels (the voxel model's), the doors as before
CB0, CB1, ROOF = -3.0, 14.0, 31.6
BELT = 24.6                                     # the waist: the windscreen's foot and the side windows' sills
RK = 4.2                                        # the windscreen's rake (its top this far behind its foot)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0, YB, 12.0), (CB1, YB, 12.0), (CB1, YB, BELT), (CB0, YB, ROOF), (CB1 - RK, YB, ROOF),
                                                       (CB0, YB - 1.0, ROOF + 0.6), (CB1 - RK - 0.4, YB - 1.0, ROOF + 0.6)]], 0)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0 - 0.4, YB - 0.4, ROOF + 0.4), (CB1 - RK + 0.2, YB - 0.4, ROOF + 0.4),
                                                       (CB0, YB - 1.4, ROOF + 1.8), (CB1 - RK - 0.6, YB - 1.4, ROOF + 1.8)]], TEAM_IDX)   # roof panel
for s in (1, -1): H.box(((CB0 + CB1 - RK) / 2, s * (YB - 0.6), ROOF + 0.9), (CB1 - RK - CB0 + 0.4, 0.6, 0.6), CHAR)   # drip rails
# windscreen: two flat panes on the rake, a centre post, a frame, wipers at rest
WS0, WS1 = BELT + 0.6, ROOF - 0.8
def onrake(z): return CB1 - RK * (z - BELT) / (ROOF - BELT)   # the cab's front face at height z
tilt = math.atan2(RK, ROOF - BELT)
for s in (1, -1):
    H.hull([(onrake(z) + 0.25, s * y, z) for z in (WS0, WS1) for y in (1.3, YB - 2.2)], GLASS)
    H.hull([(onrake(z) + 0.35, s * y, z) for z in (WS0 - 0.6, WS1 + 0.4) for y in (YB - 2.2, YB - 1.0)], 0)   # the frame's sides
H.hull([(onrake(z) + 0.45, y, z) for z in (WS0, WS1) for y in (-0.6, 0.6)], DK)                             # centre post
H.hull([(onrake(z) + 0.35, y, z) for z in (WS1 + 0.1, WS1 + 0.8) for y in (-YB + 1.0, YB - 1.0)], 0)          # top rail
H.hull([(onrake(z) + 0.35, y, z) for z in (WS0 - 0.9, WS0 - 0.1) for y in (-YB + 1.0, YB - 1.0)], 0)          # scuttle
for s in (1, -1): H.box((onrake(WS0 + 1.0) + 0.7, s * 8.0, WS0 + 1.0), (0.3, 9.0, 0.35), PARK, rx=s * 0.25, ry=tilt)   # wipers
# side windows (the front one cut to the rake), the door seams, handles, team-colour door panels, mirrors
for s in (1, -1):
    yo = s * (YB + 0.05)
    H.hull([(x, yo + s * dy, z) for dy in (-0.2, 0.2) for (x, z) in [(1.8, BELT + 1.4), (onrake(BELT + 1.4) - 1.2, BELT + 1.4),
                                                                     (1.8, ROOF - 1.0), (onrake(ROOF - 1.0) - 1.2, ROOF - 1.0)]], GLASS)
    H.box((-1.0, yo, (BELT + ROOF) / 2 + 0.2), (2.8, 0.4, ROOF - BELT - 2.4), GLASS)
    H.box((0.9, yo, (BELT + ROOF) / 2 + 0.2), (1.0, 0.5, ROOF - BELT - 1.4), 0)
    H.box((5.4, s * (YB + 0.12), 18.4), (15.6, 0.3, 8.6), TEAM_IDX)                 # door panel (team colour): the insignia slot
    for x in (-2.2, 13.4): H.box((x, s * (YB + 0.15), 18.8), (0.3, 0.3, 13.6), BLK) # door seams
    H.box((5.6, s * (YB + 0.15), BELT - 0.2), (15.6, 0.3, 0.3), BLK)
    H.box((10.6, s * (YB + 0.45), BELT - 1.4), (2.4, 0.5, 0.6), CHROME)             # handle
    H.box((13.6, s * (YB + 2.2), BELT + 1.6), (0.5, 4.0, 0.5), PARK)               # mirror arm
    H.box((13.8, s * (YB + 4.0), BELT + 2.6), (0.8, 2.4, 3.8), PARK); H.box((13.3, s * (YB + 4.0), BELT + 2.6), (0.2, 2.0, 3.2), GLASS)
H.box((CB0 - 0.1, 0, (BELT + ROOF) / 2 + 0.2), (0.4, 20.0, ROOF - BELT - 2.6), GLASS)                                # rear window
H.box((CB0 - 0.4, 0, ROOF - 1.0), (0.4, 0.4, 0.4), DK)

# Bed: charcoal steel, x -32..-4, an open box with ribs, stake pockets, a tailgate with chains
BF, BS = 14.0, 25.0                             # floor top, top of the sides
H.box(((XR + CB0) / 2 - 0.6, 0, BF - 1.0), (CB0 - XR - 1.2, 2 * YB - 2.0, 2.0), CHAR)
for y in (-10.0, -4.0, 4.0, 10.0): H.box(((XR + CB0) / 2, y, BF + 0.25), (CB0 - XR - 3.0, 1.0, 0.5), PARK)   # floor ribs
for s in (1, -1):
    H.box(((XR + CB0) / 2 - 0.6, s * (YB - 0.6), (BF + BS) / 2 - 1.5), (CB0 - XR - 1.2, 1.2, BS - BF + 3.0), CHAR)
    H.box(((XR + CB0) / 2 - 0.6, s * (YB - 0.2), BS - 0.2), (CB0 - XR - 0.4, 2.0, 0.8), CHAR)                  # rolled top rail
    for x in (-29.0, -18.5, -8.0): H.box((x, s * (YB + 0.5), BS - 2.4), (1.6, 0.8, 3.0), PARK)               # stake pockets
    for x in (-24.0, -13.0): H.box((x, s * (YB + 0.15), 18.0), (0.6, 0.4, 7.0), PARK)                         # side ribs
    H.hull([(x, s * y, z) for x in (-WX - WR - 2.4, -WX + WR + 2.4) for y in (YB - 0.6, YB + 2.6) for z in (WZ + WR + 0.6, WZ + WR + 2.4)], OLD)   # rear fender flares
    for x in (-WX - WR - 2.0, -WX + WR + 2.0): H.box((x, s * (YB + 1.0), WZ + 5.0), (1.2, 3.2, 8.0), OLD)
    H.hull([(x, s * y, z) for x in (-WX - WR - 1.4, -WX + WR + 1.4) for y in (12.0, YB - 0.6) for z in (WZ, WZ + WR + 1.2)], BLK)
    H.box((XR + 0.4, s * (YB - 1.6), BS - 2.0), (0.6, 0.6, 3.0), PARK)
    H.cyl((XR - 0.3, s * (YB - 4.0), BS - 4.6), 0.35, 5.0, PARK, 'Z', seg=6, F=Matrix.Rotation(s * 0.5, 4, 'X'))   # tailgate chain
    H.box((XR + 0.2, s * (YB - 2.0), 12.0), (0.8, 3.0, 2.2), AMBER)                   # tail lamp housing
H.box((XR + 0.6, 0, (BF + BS) / 2 - 1.5), (1.2, 2 * YB - 2.4, BS - BF + 3.0), CHAR)  # tailgate
for y in (-12.0, -6.0, 0.0, 6.0, 12.0): H.box((XR - 0.1, y, 18.0), (0.4, 0.6, 7.0), PARK)
H.box((XR - 0.4, 0, BS - 0.6), (0.8, 2 * YB - 2.4, 1.0), CHAR)
# stowage: the canvas roll across the front of the bed with two straps, jerry cans and an ammunition box beside the mount
H.cyl((-8.0, 0, BF + 4.4), 4.2, 2 * YB - 6.0, CANV, 'Y', seg=28)
for y in (-8.0, 8.0): H.cyl((-8.0, y, BF + 4.4), 4.5, 1.4, STRAP, 'Y', seg=28)
for k, y in enumerate((11.0, 15.0)):
    H.box((-13.8, y, BF + 4.6), (4.2, 3.4, 9.2), OLD); H.box((-13.8, y, BF + 9.6), (1.2, 2.0, 0.8), PARK)
    H.box((-13.8, y + 1.72, BF + 4.6), (3.2, 0.1, 6.0), DK)
H.box((-17.0, -13.0, BF + 2.6), (6.0, 4.0, 5.2), OLD); H.box((-17.0, -13.0, BF + 5.4), (6.4, 4.4, 0.6), PARK)
H.box((-24.0, 0, BF + 1.0), (8.0, 8.0, 2.0), PARK)                                 # the gun's foot plate
for x in (-27.0, -21.0):
    for y in (-3.0, 3.0): H.cyl((x, y, BF + 2.1), 0.6, 0.4, DK, 'Z', seg=6)
# aerial base on the cab roof's rear corner (the voxel model's), with a whip antenna
H.box((-0.4, 16.0, ROOF + 2.4), (2.4, 2.4, 1.4), PARK); H.cyl((-0.4, 16.0, ROOF + 14.8), 0.3, 24.0, PARK, 'Z', seg=6)

# Wheels: off-road tyres with chunky tread, painted steel wheels with a hub and six nuts
for s in (1, -1):
    for xc in (WX, -WX):
        yo = s * (YW + WW / 2)
        H.cyl((xc, s * YW, WZ), WR, WW, 3, 'Y', seg=40)
        for k in range(26):
            a = k * 2 * math.pi / 26; o = 1.1 if k % 2 else -1.1
            H.box((xc + (WR + 0.25) * math.cos(a), s * YW + o, WZ + (WR + 0.25) * math.sin(a)), (1.9, WW - 2.4, 1.0), 3, ry=-(a + math.pi / 2))
        H.cyl((xc, yo - s * 0.15, WZ), WR - 1.1, 0.5, 3, 'Y', seg=40)
        H.cyl((xc, yo + s * 0.05, WZ), 5.2, 0.7, 9, 'Y', seg=32)
        H.cyl((xc, yo + s * 0.25, WZ), 4.4, 0.5, WHEEL, 'Y', seg=32)
        for k in range(6):
            a = k * math.pi / 3
            H.cyl((xc + 3.2 * math.cos(a), yo + s * 0.45, WZ + 3.2 * math.sin(a)), 0.45, 0.6, 9, 'Y', seg=6)   # slots
        H.cyl((xc, yo + s * 0.55, WZ), 2.4, 1.0, 9, 'Y', seg=20)
        for k in range(6):
            a = k * math.pi / 3 + 0.5
            H.cyl((xc + 1.6 * math.cos(a), yo + s * 1.1, WZ + 1.6 * math.sin(a)), 0.32, 0.4, CHROME, 'Y', seg=6)   # wheel nuts
        H.cyl((xc, yo + s * 1.15, WZ), 0.9, 0.5, DK, 'Y', seg=12)
hull = H.finish(0.45)

# The insignia slot on the doors (Phase 2.3): no mark is part of the model. A picture in tools/portrait-studio/insignia/
# (rebels-door.png, else rebels.png) is painted on as a decal; with none (the Rebels' case now) the doors stay bare paint.
from insignia import insignia_rgba
DECALS = []
INS = insignia_rgba('rebels', 'door')
if INS is not None:
    w, h = INS.size; img = bpy.data.images.new('ins_door', w, h, alpha=True)
    img.pixels = [v / 255 for p in INS.transpose(1).getdata() for v in p]
    jm = bpy.data.materials.new('ins_door'); jm.use_nodes = True; jm.blend_method = 'HASHED'
    Nn = jm.node_tree.nodes; Ll = jm.node_tree.links; bs = Nn['Principled BSDF']; tx = Nn.new('ShaderNodeTexImage'); tx.image = img
    Ll.new(tx.outputs['Color'], bs.inputs['Base Color']); Ll.new(tx.outputs['Alpha'], bs.inputs['Alpha']); bs.inputs['Roughness'].default_value = 0.75
    for s in (1, -1):
        bpy.ops.mesh.primitive_plane_add(size=1); d = bpy.context.active_object; d.name = 'ins_door'
        d.rotation_euler = (math.pi / 2, 0, math.pi if s > 0 else 0)   # upright on the door, facing out
        d.scale = ((-1 if s > 0 else 1) * 7.0 * w / h, 7.0, 1)         # (mirrored on the left, so it faces forward on both)
        d.location = (5.4, s * (YB + 0.32), 18.4)
        d.visible_diffuse = d.visible_glossy = d.visible_shadow = d.visible_transmission = d.visible_volume_scatter = False   # (a decal: seen, never an occluder)
        d.data.materials.append(jm); DECALS.append(d)

# ---- The gun: a pedestal heavy machine gun with a broad welded team-colour shield, its own layer (as the voxel model) --
PIV = (-24.0, 0.0, BF + 2.0)
T = Part('turret')
# Phase 2.3: a taller pedestal (the gun 5 units higher than in Phase 2.2) so the gun and its shield stand clear over the cab
T.cyl((0, 0, 6.0), 1.6, 12.0, PARK, 'Z', seg=16); T.cyl((0, 0, 0.6), 3.0, 1.2, DK, 'Z', seg=20)
for k in range(3): T.box((0, 0, 3.0), (0.5, 6.4, 4.0), PARK, rz=k * math.pi / 3)   # gusset plates at the pedestal's foot
T.cyl((0, 0, 12.4), 2.2, 1.0, DK, 'Z', seg=16)
T.box((1.2, 0, 13.4), (3.4, 2.6, 1.2), PARK)                              # cradle
for y in (-1.9, 1.9): T.box((1.2, y, 15.4), (1.6, 0.5, 3.4), PARK)        # the yoke's cheeks
# the shield: a broad welded plate, team colour, bevelled top corners, a view slot, bracing behind it
SX = 4.6
T.hull([(SX + dx, y, z) for dx in (-0.35, 0.35) for (y, z) in [(-11.0, 12.0), (11.0, 12.0), (-11.0, 24.0), (11.0, 24.0), (-8.2, 26.6), (8.2, 26.6)]], TEAM_IDX)
T.box((SX + 0.45, 0, 21.6), (0.3, 4.0, 1.2), BLK)                          # view slot
for y in (-6.5, 6.5): T.box((SX - 1.4, y, 14.0), (2.4, 0.6, 3.6), PARK)    # braces
for y in (-9.6, -3.2, 3.2, 9.6):
    for z in (13.2, 24.8): T.cyl((SX + 0.45, y, z), 0.35, 0.3, PARK, 'X', seg=6)   # weld bolts
T.box((SX + 0.4, 0, 12.0), (0.5, 22.0, 0.6), CHAR)                         # the plate's lower weld bead
turret = T.finish(0.3)
GA = (1.2, 0.0, 17.0)
B = Part('barrel')
B.box((-1.2, 0, 0), (8.4, 3.2, 3.4), PARK); B.box((-1.2, 0, 1.9), (7.6, 2.8, 0.5), GMET)   # receiver and its top cover
B.box((1.8, 2.4, -0.4), (3.0, 1.6, 2.4), PARK)                            # feed tray
B.box((0.6, 4.8, -1.6), (4.6, 3.0, 4.4), OLD); B.box((0.6, 4.8, 0.8), (4.8, 3.2, 0.5), PARK)   # ammunition can
for k in range(6): B.cyl((0.6 + (k - 2.5) * 0.75, 3.4, 0.4), 0.28, 1.6, BRASS, 'Y', seg=6)   # the belt
B.cyl((9.0, 0, 0.2), 1.25, 12.0, GMET, 'X', seg=18)                       # perforated barrel jacket
for k in range(8): B.cyl((4.6 + k * 1.3, 0, 0.2), 1.32, 0.35, BLK, 'X', seg=18)   # its cooling holes (dark rings)
B.cyl((16.6, 0, 0.2), 0.62, 3.6, GMET, 'X', seg=12)                       # the barrel beyond the jacket
B.cyl((19.0, 0, 0.2), 0.95, 1.6, PARK, 'X', seg=12, r2=0.8)               # flash hider
B.box((4.0, 0, 2.6), (0.5, 0.4, 1.4), PARK); B.box((15.0, 0, 1.8), (0.4, 0.4, 1.2), PARK)   # sights
for y in (-1.3, 1.3): B.box((-6.4, y, 0.0), (1.5, 0.7, 2.6), PARK)        # spade grips
B.box((-5.8, 0, -0.6), (0.6, 2.8, 0.6), PARK)
barrel = B.finish(0.18)

RH.rig([hull] + DECALS, [turret], [barrel], turret_at=PIV, gun_at=GA)
RH.run([], prod=None)
