"""Allied APC (RA2 build): an original polygon model built to the Red Horizon vehicle art standard
(docs/vehicle-art-template.md) from the owner's Gate 1 board, "Allied Tracked APC" (voxels/apc/gate1_concept.webp: visual
guidance only; nothing is taken from the picture; Gate 1 sheet tools/blender/reference/apc/gate1/, commit adf9cef).
The shared module tools/blender/rh_vehicle.py holds the camera, light, materials, finishing and production; this file holds
only the APC's model and its local materials.

  /tmp/bvenv/bin/python -I tools/blender/apc_hd.py <out> concept [--hi]   dir0_e (front 3/4), dir6_n (rear 3/4), dir4_w
        (rear 3/4, the other side), dir5_nw (from behind), dir3_sw (profile), dir1_se (facing down), each with its shadow
  /tmp/bvenv/bin/python -I tools/blender/apc_hd.py <out> preview [--hi]   the 8 directions
  (true elevations, clay, parts alone: tools/blender/preview/parts_render.py, which runs this script unchanged)

Gate 2 (2026-12-01): the initial model for the owner's review. Not in the game: no data.js, simulation, renderer, packer,
shared-module or approved-vehicle change; no production sheets.

Design (owner's Gate 2 brief): a tracked armoured personnel carrier around data.js's 22 x 14 game px hull. A tall box: a
sloped nose (an upper glacis with a trim vane, a short lower plate), flat vertical sides over fully exposed tracks (five
road wheels a side, the drive sprocket at the front, the idler at the back, no return rollers: the top run lies straight),
one continuous flat troop roof (a driver's hatch front left, an engine grille front right, a large cargo hatch at the
rear), a full-width closed rear ramp in a raised frame with a dark seam all round (a troop door outlined in it), amber rear
lights. A compact shielded machine-gun mount on the roof (its own turning layer) with a short heavy machine gun (its own
recoiling layer, as the Ranger's). Armour: the Ranger's approved grey-green, Variant B. Team colour: a royal-blue panel on
each side of the troop compartment and a smaller one on the glacis, each with the Allies' white star, painted in (masked as
the tanks').

Revision 2 (owner, 2026-12-01: one Gate 2 revision): a small royal-blue panel (4 x 2 game px, the masked Allied blue, a
star) on the closed rear ramp's upper part so the rear facing carries team colour; the ramp handle moved below it. Roof
height, gun, front and side markings unchanged. APC_REV=1 rebuilds the Gate 2 model of commit 1ce011b.

Size (design units, 4 a game px): hull 88 x 55.2 (22 x 13.8 game px; tracks' outer faces 54 apart, the hull's sides 55.2),
troop roof 35.6 (8.9 game px, the board's height, kept for this preview as the owner asked), top of the gun shield 45.1
(11.3). data.js (len 22, wid 14, r 9: drawn length against r 2.44) and the simulation are unchanged. The mount's pivot is
2 units (0.5 game px) ahead of the middle (art.js draws the voxel APC's gun at 0; the board's mount is 1 game px ahead).
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
from mathutils import Vector, Matrix
import bpy

# ---- Local materials (the Ranger's approved Variant B family; appended or replaced in this script's own list) -----------
EK = 0.7                                                                    # edge highlights x0.7 (as the Ranger's Revision 2)
RH.MATS[0] = pbr('armour_apc', (0.168, 0.19, 0.163), ST['metal'] - 0.2, ST['rough'] + 0.1, brushed=1, edge=ST['edge'] * 0.9 * EK,
                 dark=ST['dark'] * 0.8, mottle=ST['mottle'], grain=ST['grain'] * 0.9, ao=ST['ao'], panel=ST['panel'], grad=ST['grad'],
                 bump=ST['bump'] * 0.85, wear=ST['wear'] * 0.85)                 # Ranger Variant B: #777E76, a shade darker
RH.MATS[TEAM_IDX] = pbr('team_apc', TEAM_RGB, 0.3, 0.4, edge=ST['edge'] * 0.8 * EK, dark=ST['dark'] * 0.8, mottle=ST['mottle'] * 0.6,
                        grain=ST['grain'] * 0.6, ao=ST['ao'], panel=0.04, grad=ST['grad'] * 0.7, wear=ST['wear'] * 0.7)   # painted royal blue
RH.MATS[3] = pbr('pad_apc', (0.04, 0.04, 0.042), 0.0, 0.75, edge=ST['edge'] * 0.3, grain=ST['grain'] * 1.6, mottle=ST['mottle'] * 0.6, ao=ST['ao'])   # rubber tyres
RH.MATS[9] = pbr('rim_apc', (0.4, 0.41, 0.42), 0.75, 0.36, edge=ST['edge'] * EK, ao=ST['ao'] * 0.7, grain=ST['grain'])   # hubs: duller steel
PARK = len(RH.MATS); RH.MATS.append(pbr('parkerized_apc', (0.05, 0.052, 0.056), 0.65, 0.52, edge=ST['edge'] * 0.6 * EK, grain=ST['grain'], ao=ST['ao']))
GMET = len(RH.MATS); RH.MATS.append(pbr('gunmetal_apc', (0.085, 0.09, 0.096), 0.7, 0.42, edge=ST['edge'] * 0.45, grain=ST['grain'] * 0.6, ao=ST['ao'] * 0.8))
GLIT = len(RH.MATS); RH.MATS.append(pbr('gunlit_apc', (0.5, 0.51, 0.53), 0.85, 0.3, edge=ST['edge'] * 0.5, ao=ST['ao'] * 0.5))   # the barrel's lit top edge
TAIL = len(RH.MATS); RH.MATS.append(pbr('tail_apc', (0.5, 0.2, 0.03), 0.0, 0.3, ao=0, emit=(0.9, 0.35, 0.05)))   # amber (red is team colour)
AMMO = len(RH.MATS); RH.MATS.append(pbr('ammo_apc', (0.075, 0.085, 0.04), 0.35, 0.58, edge=ST['edge'] * 0.6, mottle=ST['mottle'], grain=ST['grain'], ao=ST['ao'], dark=ST['dark'] * 0.6))

# ---- Hull (design units: x -44..44 forward, y with +y the vehicle's left, z up) -----------------------------------------
H = Part('hull')
XR, XG, XN = -42.0, 29.0, 43.6  # rear face; the roof's front edge (top of the glacis); the glacis's foot (the nose)
ROOF, ZN, SP = 35.6, 19.6, 16.8 # troop roof; the glacis's foot; the sponsons' underside (above the track's top run)
YH = 27.6                       # the hull's side faces
GA_ = math.atan2(ROOF - ZN, XN - XG); GL = math.hypot(ROOF - ZN, XN - XG)   # the glacis's slope from horizontal, its length
gl = slope_frame(XG, ROOF, GA_)                                             # (local x down the glacis, local z its normal)
def gp(lx, y, lz=0.0):          # a point on the glacis frame, in hull units
    v = gl @ Vector((lx, y, lz)); return (v.x, v.y, v.z)

# The upper hull: one box from the rear face to the glacis, vertical sides, the roof's long edges chamfered.
C = 1.4
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(XR, YH, SP), (XR, YH, ROOF - C), (XR, YH - C, ROOF), (XG, YH - C, ROOF), (XG + C * 0.6, YH, ROOF - C * 0.8),
         (XN, YH, ZN), (XN, YH, SP)]], 0)
# The lower nose (between the tracks): a short plate back under the glacis's foot; the belly; the rear's lower plate.
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(XN, 16.0, ZN), (XN - 4.4, 16.0, 8.0), (XN - 9.0, 16.0, 6.0), (XN - 4.0, 16.0, SP)]], 0)
H.hull([(x, s * 16.0, z) for s in (1, -1) for (x, z) in [(XN - 9.0, 6.0), (XR + 2.0, 6.0), (XR, 9.0), (XR, SP), (XN - 4.0, SP)]], 1)
H.box((0, 0, SP - 0.6), (XN - XR - 6.0, 2 * YH - 1.0, 1.2), 1)                 # the sponsons' dark undersides

# Glacis: the trim vane, a plate standing proud on short brackets over most of the upper glacis; the blue panel and star on it.
TV0, TV1, TVY = 2.6, GL - 3.4, 21.0
H.hull([gp(lx, y, lz) for lx in (TV0, TV1) for y in (-TVY, TVY) for lz in (0.9, 1.7)], 0)
for y in (-15.0, 0.0, 15.0):
    for lx in (TV0 + 2.0, TV1 - 2.0): H.hull([gp(lx + dx, y + dy, lz) for dx in (-0.8, 0.8) for dy in (-0.8, 0.8) for lz in (0.0, 1.0)], 1)
PANEL_G = (TV0 + 3.6, TV1 - 3.6, 9.0)                                       # the glacis's blue panel (local x range, half width)
H.hull([gp(lx, y, lz) for lx in PANEL_G[:2] for y in (-PANEL_G[2], PANEL_G[2]) for lz in (1.6, 1.85)], TEAM_IDX)
# Headlights in cages at the glacis's top corners (outside the trim vane), tow shackles on the lower nose.
for s in (1, -1):
    c = gp(4.2, s * 24.4, 0.0)
    H.cyl((c[0] + 1.0, c[1], c[2] + 0.6), 1.9, 2.6, PARK, 'X', seg=20)          # lamp body
    H.cyl((c[0] + 2.4, c[1], c[2] + 0.6), 1.45, 0.4, 6, 'X', seg=20)            # lens
    for dz in (-1.6, 0.0, 1.6): H.box((c[0] + 3.2, c[1], c[2] + 0.6 + dz), (0.4, 4.4, 0.35), PARK)   # cage bars
    for dy in (-2.0, 2.0): H.box((c[0] + 2.0, c[1] + dy, c[2] + 0.6), (2.6, 0.35, 4.0), PARK)
    H.cyl((XN - 2.2, s * 11.0, 13.0), 1.2, 1.0, PARK, 'Y', seg=12)              # shackle
    H.box((XN - 3.0, s * 11.0, 13.0), (1.6, 2.6, 2.6), 1)
# Driver's vision blocks along the roof's front edge (left), the driver's hatch (round) behind them.
for k in range(3): H.box((XG - 0.6, 9.0 + k * 3.2, ROOF + 0.5), (1.6, 2.4, 1.2), 8, rz=0.0)
H.cyl((XG - 5.2, 13.0, ROOF + 0.5), 4.4, 1.0, 0, 'Z', seg=32); H.cyl((XG - 5.2, 13.0, ROOF + 1.05), 3.6, 0.2, 1, 'Z', seg=32)
H.box((XG - 5.2, 13.0, ROOF + 1.3), (1.0, 4.4, 0.5), PARK)                    # its handle bar
# Engine grille (front right of the roof): a dark well with slats.
H.box((XG - 6.0, -14.0, ROOF + 0.1), (9.0, 10.0, 0.4), 7)
for k in range(5): H.box((XG - 9.6 + k * 1.8, -14.0, ROOF + 0.35), (0.7, 9.4, 0.6), 0)
# The weapon mount's fixed collar on the roof.
PIV = (2.0, 0.0, ROOF + 0.2)
H.cyl((PIV[0], 0, ROOF + 0.6), 7.4, 1.2, 0, 'Z', seg=40)
# The rear cargo hatch: a large raised hatch in a dark seam, two hinges forward, a handle.
CH = (-37.6, -16.0, 11.2)                                                   # its x range and half width
H.box(((CH[0] + CH[1]) / 2, 0, ROOF + 0.05), (CH[1] - CH[0] + 1.6, 2 * CH[2] + 1.6, 0.3), 7)
H.box(((CH[0] + CH[1]) / 2, 0, ROOF + 0.45), (CH[1] - CH[0], 2 * CH[2], 0.8), 0)
for y in (-7.0, 7.0): H.cyl((CH[1] + 0.4, y, ROOF + 0.7), 0.8, 3.4, PARK, 'Y', seg=12)
H.box((CH[0] + 2.6, 0, ROOF + 1.1), (1.0, 5.0, 0.5), PARK)
# Roof grab handles along both long edges.
for s in (1, -1):
    for x in (-30.0, -8.0, 16.0):
        H.box((x, s * (YH - 2.6), ROOF + 1.0), (3.6, 0.5, 0.5), PARK)
        for dx in (-1.6, 1.6): H.box((x + dx, s * (YH - 2.6), ROOF + 0.5), (0.5, 0.5, 1.0), PARK)

# Sides: the blue panel (painted in, 0.15 proud, the star on it) over the troop compartment, stowage boxes ahead of it,
# a lifting eye at each upper corner, the side's seam lines.
PANEL_S = (-37.0, -7.0, 20.0, 32.6)                                         # x range, z range
for s in (1, -1):
    H.hull([(x, s * y, z) for x in PANEL_S[:2] for z in PANEL_S[2:] for y in (YH - 0.1, YH + 0.15)], TEAM_IDX)
    for x0 in (3.0, 14.0):                                                  # stowage boxes
        H.box((x0 + 4.6, s * (YH + 1.1), 20.4), (9.2, 2.2, 5.4), 0)
        H.box((x0 + 4.6, s * (YH + 1.2), 23.3), (9.6, 2.5, 0.5), 0)          # lids
        H.box((x0 + 4.6, s * (YH + 2.3), 21.4), (1.2, 0.3, 0.9), PARK)       # latches
    for x in (XR + 3.0, XG - 1.0): H.cyl((x, s * (YH + 0.4), ROOF - 2.4), 1.0, 0.7, PARK, 'Y', seg=12)
    for x in (-3.2, 26.6): H.box((x, s * (YH + 0.08), (SP + ROOF) / 2), (0.25, 0.2, ROOF - SP - 3.0), 1)   # plate seams

# Rear: the full-width closed ramp in a raised frame with a dark seam round it, its hinge at the foot, a troop door outlined
# in it (right), a handle; the amber lights high on the frame's corners.
RY, RZ0, RZ1 = 23.0, SP - 1.4, ROOF - 2.6                                   # the ramp's half width and z range
H.box((XR - 0.15, 0, (RZ0 + RZ1) / 2), (0.4, 2 * RY + 2.6, RZ1 - RZ0 + 2.6), 7)   # the seam (dark, just behind the ramp face)
H.box((XR - 0.55, 0, (RZ0 + RZ1) / 2), (0.9, 2 * RY - 1.2, RZ1 - RZ0 - 1.2), 0)   # the ramp (a 1.6-unit dark seam round it)
for y in (-RY - 2.5, RY + 2.5): H.box((XR - 0.8, y, (RZ0 + RZ1) / 2 + 0.6), (1.6, 2.4, RZ1 - RZ0 + 3.2), 0)   # frame posts (1.6 proud)
H.box((XR - 0.8, 0, RZ1 + 2.1), (1.6, 2 * RY + 7.4, 1.8), 0)                # frame lintel
for y in (-15.0, 0.0, 15.0):
    H.cyl((XR - 1.1, y, RZ0 + 0.9), 1.0, 6.0, PARK, 'Y', seg=14)            # hinge knuckles at the foot
DOOR = (-15.0, -2.0, RZ0 + 3.0, RZ1 - 2.6)                                  # the troop door (y range, z range)
for (y0, y1, z0, z1) in [(DOOR[0], DOOR[1], DOOR[3], DOOR[3] + 0.5), (DOOR[0], DOOR[1], DOOR[2] - 0.5, DOOR[2]),
                         (DOOR[0] - 0.5, DOOR[0], DOOR[2], DOOR[3]), (DOOR[1], DOOR[1] + 0.5, DOOR[2], DOOR[3])]:
    H.box((XR - 1.05, (y0 + y1) / 2, (z0 + z1) / 2), (0.2, y1 - y0, z1 - z0), 7)   # its seam
H.box((XR - 1.3, DOOR[1] - 2.2, (DOOR[2] + DOOR[3]) / 2), (0.6, 1.0, 3.0), PARK)   # door handle
REV = int(os.environ.get('APC_REV', 2))                                     # (APC_REV=1: the Gate 2 model of commit 1ce011b)
RPANEL = (1.4, 17.4, RZ1 - 9.4, RZ1 - 1.4)                                  # Revision 2: the ramp's blue panel (y range, z range)
if REV >= 2:   # a small painted panel on the ramp's upper part, on the vehicle's left (seen from behind: upper left), clear of the door and the seam
    H.hull([(x, y, z) for x in (XR - 1.05, XR - 0.9) for y in RPANEL[:2] for z in RPANEL[2:]], TEAM_IDX)
    H.box((XR - 1.3, 10.0, RZ0 + 3.2), (0.6, 5.0, 0.8), PARK)               # ramp handle (moved below the panel)
else:
    H.box((XR - 1.3, 10.0, RZ1 - 3.0), (0.6, 5.0, 0.8), PARK)               # ramp handle
for s in (1, -1):
    H.box((XR - 1.0, s * (RY + 2.3), ROOF - 6.0), (0.8, 2.0, 3.0), PARK)
    H.box((XR - 1.45, s * (RY + 2.3), ROOF - 5.4), (0.3, 1.5, 1.4), TAIL); H.box((XR - 1.45, s * (RY + 2.3), ROOF - 7.0), (0.3, 1.5, 0.8), 6)
    H.box((XR - 1.2, s * 21.0, SP - 3.0), (2.4, 3.0, 3.0), 1)               # rear towing points
    H.cyl((XR - 2.2, s * 21.0, SP - 3.0), 1.0, 0.8, PARK, 'Y', seg=12)

# Running gear, fully exposed: five road wheels, the drive sprocket at the front, the idler at the back, a continuous track.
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
WR, RW = 5.2, [-27.2 + i * 13.2 for i in range(5)]           # road wheels (radius, x)
TT, YT, TW = 1.1, 22.0, 10.0                                  # track thickness, its middle (y), width (outer face 27)
WZ = WR + TT
ENDS = [(-37.2, 9.4, 4.4), (37.4, 10.6, 4.2)]                 # idler (rear) and drive sprocket (front): x, z, r
circ = [(x, WZ, WR + TT * 0.5) for x in RW] + [(x, z, r + TT * 0.5) for (x, z, r) in ENDS]
ring = hull2d([(round(x + r * math.cos(t * math.pi / 90), 4), round(z + r * math.sin(t * math.pi / 90), 4)) for (x, z, r) in circ for t in range(180)])
segs = [(ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring))]
per = sum(math.dist(a, b) for a, b in segs); nl = int(per / 2.3); cx_ = sum(p[0] for p in ring) / len(ring); cz_ = sum(p[1] for p in ring) / len(ring)
def along(u):
    for a, b in segs:
        d = math.dist(a, b)
        if u <= d: t = u / d; return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), (b[0] - a[0]) / d, (b[1] - a[1]) / d
        u -= d
    return segs[-1][1], 1, 0
for s in (1, -1):
    yc = s * YT
    for i in range(nl):
        (x, z), dx, dz = along(i * per / nl)
        nx, nz = dz, -dx
        if nx * (x - cx_) + nz * (z - cz_) < 0: nx, nz = -nx, -nz
        H.box((x, yc, z), (2.2, TW, TT * 2.0), 4, ry=-math.atan2(dz, dx))
        H.box((x + nx * TT * 1.05, yc, z + nz * TT * 1.05), (0.7, TW * 0.7, 0.45), 10, ry=-math.atan2(dz, dx))
    yo = s * (YT + TW / 2 - 0.4)                              # the wheels' outer face
    for x in RW:   # rubber tyre, dark dished disc with lightening holes, bright hub with a dark cap
        H.cyl((x, yo - s * 2.4, WZ), WR, 4.8, 3, 'Y', seg=32)
        H.cyl((x, yo + s * 0.1, WZ), WR - 0.9, 0.8, WHEEL, 'Y', seg=32)
        for k in range(6):
            a = k * math.pi / 3 + 0.3
            H.cyl((x + 2.5 * math.cos(a), yo + s * 0.52, WZ + 2.5 * math.sin(a)), 0.55, 0.12, 7, 'Y', seg=10)
        H.cyl((x, yo + s * 0.6, WZ), 1.6, 0.9, 9, 'Y', seg=20); H.cyl((x, yo + s * 1.1, WZ), 0.65, 0.4, 1, 'Y', seg=12)
    for (x, z, r) in ENDS:                                    # idler and sprocket: toothed dark discs, a bright hub
        H.cyl((x, yo - s * 2.4, z), r, 4.8, WHEEL, 'Y', seg=24)
        for k in range(10):
            a = k * math.pi / 5
            H.box((x + (r + 0.25) * math.cos(a), yo - s * 2.4, z + (r + 0.25) * math.sin(a)), (0.9, 3.4, 0.9), 4, ry=-a)
        H.cyl((x, yo + s * 0.1, z), r - 0.9, 0.7, 9, 'Y', seg=24); H.cyl((x, yo + s * 0.55, z), 1.3, 0.7, 1, 'Y', seg=16)
hull = H.finish(0.5)

# The emblem: the Allies' white star (no wings, as the Ranger's) on the blue panels. Made here.
def emblem_image(name, w, h, k):
    img = bpy.data.images.new(name, w, h, alpha=True); px = [0.0] * (w * h * 4)
    star = [(math.cos(math.pi / 2 + i * math.pi / 5) * (1 if i % 2 == 0 else 0.42), math.sin(math.pi / 2 + i * math.pi / 5) * (1 if i % 2 == 0 else 0.42)) for i in range(10)]
    def in_star(u, v):
        ins = False; j = 9
        for i in range(10):
            (xi, yi), (xj, yj) = star[i], star[j]
            if (yi > v) != (yj > v) and u < (xj - xi) * (v - yi) / (yj - yi) + xi: ins = not ins
            j = i
        return ins
    for y in range(h):
        for x in range(w):
            u, v = (x + 0.5 - w / 2) / (h / 2), (y + 0.5 - h / 2) / (h / 2)
            if in_star(u / k, v / k): i = (y * w + x) * 4; px[i:i + 4] = [0.92, 0.93, 0.95, 1.0]
    img.pixels = px
    return img
EMB = emblem_image('emblem_apc', 96, 96, 0.92)
em = bpy.data.materials.new('emblem_apc'); em.use_nodes = True; nt = em.node_tree
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = EMB; tex.interpolation = 'Linear'
bs = nt.nodes['Principled BSDF']; emx = nt.nodes.new('ShaderNodeMix'); emx.data_type = 'RGBA'
emx.inputs['A'].default_value = (*TEAM_RGB, 1); emx.inputs['B'].default_value = (0.95, 0.96, 1.0, 1)
nt.links.new(tex.outputs['Alpha'], emx.inputs['Factor']); nt.links.new(emx.outputs['Result'], bs.inputs['Base Color'])
bs.inputs['Roughness'].default_value = 0.35; bs.inputs['Metallic'].default_value = 0.0
nt.links.new(emx.outputs['Result'], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 0.25
EMBLEMS = []
def decal(name, size, loc, rot):
    bpy.ops.mesh.primitive_plane_add(size=1)
    p = bpy.context.active_object; p.name = name; p.scale = (size, size, 1); p.location = loc; p.rotation_mode = 'ZYX'; p.rotation_euler = rot
    p.data.materials.append(em); EMBLEMS.append(p)
decal('emblem_glacis', 9.0, gp((PANEL_G[0] + PANEL_G[1]) / 2, 0.0, 1.97), (0, GA_, math.pi / 2))
if REV >= 2: decal('emblem_ramp', 6.4, (XR - 1.12, (RPANEL[0] + RPANEL[1]) / 2, (RPANEL[2] + RPANEL[3]) / 2), (0, -math.pi / 2, -math.pi / 2))
for s in (1, -1): decal('emblem_side%d' % s, 10.0, ((PANEL_S[0] + PANEL_S[1]) / 2, s * (YH + 0.27), (PANEL_S[2] + PANEL_S[3]) / 2), (math.pi / 2, 0, math.pi if s > 0 else 0))

# ---- Weapon mount (the 'turret' layer, about its pivot; +x forward): turns on the roof collar on its own -----------------
# A turning ring, a low armoured base, a box shield (front plate leaning back, cheeks folded back) with the gun's slot, an
# ammunition can on the left. Compact: 11 units wide, 9.5 high (the board's 2.8 x 2.1 game px).
T = Part('turret')
T.cyl((0, 0, 0.6), 6.4, 1.2, PARK, 'Z', seg=40)                             # the turning ring
for k in range(8):
    a = k * math.pi / 4 + 0.39; T.cyl((5.7 * math.cos(a), 5.7 * math.sin(a), 1.3), 0.35, 0.3, 9, 'Z', seg=6)
T.hull([(x, y, z) for (x, y) in ((-4.6, -4.4), (-4.6, 4.4), (2.6, -4.8), (2.6, 4.8)) for z in (1.0, 4.2)], 0)   # armoured base
T.cyl((-1.6, 0, 4.4), 3.2, 0.5, 7, 'Z', seg=24)                             # (the gunner's open hatch well)
SX = 5.4                                                                    # the shield's front plate
def plate(y0, y1):
    T.hull([(SX + dx - t, y, z) for y in (y0, y1) for (z, dx) in ((1.6, 0.0), (9.4, -2.0)) for t in (0.0, 1.2)], 0)
plate(-5.6, -1.7); plate(1.7, 5.6)
T.hull([(SX + dx - t, y, z) for y in (-1.7, 1.7) for (z, dx) in ((1.6, 0.0), (4.4, -0.7)) for t in (0.0, 1.2)], 0)
T.hull([(SX + dx - t, y, z) for y in (-1.7, 1.7) for (z, dx) in ((8.2, -1.75), (9.4, -2.0)) for t in (0.0, 1.2)], 0)
T.box((SX - 0.9, 0, 6.3), (1.6, 3.4, 3.8), 7)                               # (the slot, dark)
for s in (1, -1):                                                           # cheeks folded back
    T.hull([(x, s * y, z) for (x, y) in ((SX - 0.6, 5.5), (SX - 5.6, 6.0)) for z in (1.6, 8.4)] +
           [(x, s * (y - 1.0), z) for (x, y) in ((SX - 0.6, 5.5), (SX - 5.6, 6.0)) for z in (1.6, 8.4)], 0)
T.hull([(x, y, z) for x in (SX - 2.8, SX + 0.3) for y in (-1.9, 1.9) for z in (4.6, 8.0)], PARK)   # the slot's mantlet collar
T.box((-1.0, 3.2, 5.6), (4.2, 2.2, 3.0), AMMO); T.box((-1.0, 3.2, 7.25), (4.4, 2.4, 0.35), AMMO)   # ammunition can and lid
T.box((-1.0, 3.2, 7.55), (1.8, 0.35, 0.3), PARK)
turret = T.finish(0.3)

# ---- Machine gun (the 'barrel' layer, from its trunnion; +x out along it): short and heavy, drawn thicker than life ------
# Barrel radius 1.4 units (0.7 game px across, the owner's start); a lighter steel strip along its top: the lit upper edge.
GLEN = float(os.environ.get('APC_GUN', 15.0))                               # the barrel's tip (x); Gate 2: short
# Gate 3 layering (2026-12-01): the receiver, top cover and spade grips sit behind the shield, inside the mount. art.js draws
# the whole gun layer over the mount when the gun points toward the camera, so in the gun layer they were painted over the
# shield's top (10-30 px a direction at R 4). They are now their own object on the mount ('turret' layer), in exactly the same
# place and with the gun's bevel, so the whole vehicle renders as before; the gun layer starts at the shield's face.
GA = (2.4, 0.0, 6.3)                                                        # the gun's trunnion on the mount
RC = Part('receiver')                                                       # (in the mount's frame: gun coordinates + GA)
gpt = lambda x, y, z: (x + GA[0], y + GA[1], z + GA[2])
RC.hull([gpt(x, y, z) for x in (-6.0, 3.2) for y in (-1.7, 1.7) for z in (-1.6, 1.6)], PARK)   # receiver
RC.hull([gpt(x, y, z) for x in (-5.4, 2.6) for y in (-1.4, 1.4) for z in (1.6, 2.2)], PARK)    # top cover
for y in (-1.2, 1.2): RC.box(gpt(-7.0, y, 0.2), (1.4, 0.6, 2.4), PARK)      # spade grips
receiver = RC.finish(0.18)
B = Part('barrel')
B.hull([(x, y, z) for x in (3.2, 4.6) for y in (-1.5, 1.5) for z in (-1.3, 1.4)], PARK)    # barrel support
B.cyl(((4.6 + GLEN - 1.6) / 2, 0, 0), 1.4, GLEN - 1.6 - 4.6, GMET, 'X', seg=24)            # the heavy barrel
B.box(((4.6 + GLEN - 1.6) / 2, 0, 1.25), (GLEN - 1.6 - 4.6, 1.0, 0.35), GLIT)              # its lit top edge
B.cyl((GLEN - 0.8, 0, 0), 1.7, 1.6, PARK, 'X', seg=20, r2=1.55)             # flash hider
B.cyl((GLEN + 0.02, 0, 0), 0.95, 0.12, 7, 'X', seg=14)                      # the bore
B.box((GLEN - 2.4, 0, 1.75), (0.5, 0.45, 1.0), PARK)                        # front sight
barrel = B.finish(0.18)

# ---- Assembly ---------------------------------------------------------------------------------------------------------
RH.rig([hull] + EMBLEMS, [turret, receiver], [barrel], turret_at=PIV, gun_at=GA)
def emblem_mask(m):   # the star's blue background is team colour, its white star is not (as the tanks)
    if m is not em: return None
    if not hasattr(emblem_mask, 'mat'):
        mm = bpy.data.materials.new('emblem_apc_mask'); mm.use_nodes = True; nt_ = mm.node_tree; N_ = nt_.nodes; N_.remove(N_['Principled BSDF'])
        tx = N_.new('ShaderNodeTexImage'); tx.image = EMB; tx.interpolation = 'Linear'
        inv = N_.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; nt_.links.new(tx.outputs['Alpha'], inv.inputs[1])
        e_ = N_.new('ShaderNodeEmission'); nt_.links.new(inv.outputs[0], e_.inputs['Color']); nt_.links.new(e_.outputs[0], N_['Material Output'].inputs['Surface'])
        emblem_mask.mat = mm
    return emblem_mask.mat

CONCEPT = [('dir0_e', (0.0, 0.0)), ('dir6_n', (6 * math.pi / 4, 6 * math.pi / 4)), ('dir4_w', (math.pi, math.pi)),
           ('dir5_nw', (5 * math.pi / 4, 5 * math.pi / 4)), ('dir3_sw', (3 * math.pi / 4, 3 * math.pi / 4)), ('dir1_se', (math.pi / 4, math.pi / 4))]
# Production (Gate 4): zc 10 game px, the height the mount's pictures are centred at (the roof 8.95 and the mount's middle);
# the gun's axis 10.525 (pack.py --muzzle 4.37 0.525: the tip 17.48 units out from the pivot); the pivot 0.5 ahead (--turret-off 0.5).
RH.run(CONCEPT if RH.MODE == 'concept' else [], prod=dict(n=32, zc=10.0, team_index=TEAM_IDX, glow_index=6, emblem_team=emblem_mask))

# ---- Mask edges (as the Ranger's, Gate 4): after production and cameo (and alone as `<layers> maskfix`), each layer's mask grows
# one pixel into strongly blue, opaque pixels next to it that it left out (the finished, sharpened colour pictures spread a
# panel's blue a little past the unfinished mask), so every side's colours cover the whole panel. White and non-blue never.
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
