"""Allied Ranger (RA2 build): an original polygon model built to the Red Horizon vehicle art standard
(docs/vehicle-art-template.md) from the owner's Gate 1 concept, Option B "Armored Ranger" (voxels/ranger/gate1_concept_optionB.webp:
visual guidance only; nothing is taken from the picture). The shared module tools/blender/rh_vehicle.py holds the camera,
light, materials, finishing and production; this file holds only the Ranger's model and its local materials.
(tools/blender/ranger.py is the older voxel model, kept for the voxel renderer.)

  /tmp/bvenv/bin/python -I tools/blender/ranger_hd.py <out> concept [--hi]   dir0_e (front 3/4), dir6_n (rear 3/4), dir5_nw
        (from behind), dir3_sw (profile), dir1_se (from the front, "facing down"), each with its shadow layer
  /tmp/bvenv/bin/python -I tools/blender/ranger_hd.py <out> preview [--hi]   the 8 directions
  (true elevations, clay, parts alone: tools/blender/preview/parts_render.py, which runs this script unchanged)

Gate 2 (2026-12-01): the initial model for the owner's review. Not in the game: no data.js, simulation, renderer, packer,
shared-module or approved-vehicle change; no production sheets.

Design: a compact, Humvee-inspired armoured reconnaissance car. Wide and low, four big exposed off-road tyres under
squared fender flares, a long flat hood over a recognisable vertical-slot grille, a heavy front bumper with a brush guard,
an angular lightly armoured four-door cab with dark recessed windows (glass set in behind proud pillars and frames),
a spare wheel on the tail, a whip antenna. A roof ring with an independently turning machine-gun mount (a pintle, cradle,
low shield and ammunition box) and a heavy machine gun on it. Olive-drab metallic bodywork (local material), royal-blue
team-colour plates on the hood and the doors with the Allies' white star (restrained: no wings).
Not an APC or MRAP: the body is no taller than the wheels are wide apart allow, the wheels stand clear of the body, the cab
has glass all round, and the hood is long and flat. Not a tank: no tracks, no turret body; the gun stands in the open.

Size (design units, 4 a game px): 74 x 47 with the bumper and spare (the body 66 x 39, tyres 46.5 across) = 18.5 x 11.75
game px; cab roof 28.5 (7.1 game px), gun line 35.5. Collision (data.js r 7) and the simulation are unchanged: the
drawn length against r is 2.6 (Light Tank 2.4, Medium 2.7, Heavy 2.65). The mount's pivot is 12 units (3 game px) behind
the middle, as the voxel jeep's (art.js `off` -3), so the gun turns where it always has.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
from mathutils import Vector, Matrix
import bpy, bmesh

# ---- Local materials (appended or replaced in this script's own list; the approved tanks render from their own scripts) ----
# Olive drab: a metallic military paint over steel, darker and greener than the concept's khaki so it reads olive at game
# size; the armour pipeline's plate variation, mottling, grit, gradient, edge highlights, seams and wear as the tanks'.
RG_OLIVE = tuple(float(v) for v in os.environ.get('RG_OLIVE', '0.135,0.142,0.062').split(','))
RH.MATS[0] = pbr('armour_rg', RG_OLIVE, ST['metal'] - 0.14, ST['rough'] + 0.06, brushed=1, edge=ST['edge'] * 0.9, dark=ST['dark'],
                 mottle=ST['mottle'] * 1.1, grain=ST['grain'], ao=ST['ao'], panel=ST['panel'] * 1.1, grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 0.9)
RH.MATS[3] = pbr('tyre_rg', (0.032, 0.032, 0.034), 0.0, 0.78, edge=ST['edge'] * 0.3, grain=ST['grain'] * 1.6, mottle=ST['mottle'] * 0.6, ao=ST['ao'])   # matte rubber
RH.MATS[8] = pbr('glass_rg', (0.012, 0.018, 0.026), 0.0, 0.16, ao=0)        # dark tinted glass: one soft reflection, no mirror
RH.MATS[GUN] = pbr('gun_rg', (0.5, 0.51, 0.54), 0.85, 0.34, edge=ST['edge'] * 0.55, mottle=ST['mottle'] * 0.6, grain=ST['grain'] * 0.6, ao=ST['ao'] * 0.65)
CANVAS = len(RH.MATS); RH.MATS.append(pbr('canvas_rg', (0.095, 0.085, 0.05), 0.0, 0.85, mottle=ST['mottle'] * 1.3, grain=ST['grain'] * 1.4,
                                            ao=ST['ao'], panel=0.1, edge=ST['edge'] * 0.25, dark=ST['dark'] * 0.6))   # stowage
PARK = len(RH.MATS); RH.MATS.append(pbr('parkerized', (0.055, 0.058, 0.062), 0.7, 0.5, edge=ST['edge'] * 0.6, grain=ST['grain'], ao=ST['ao']))   # the gun's receiver, mount
TAIL = len(RH.MATS); RH.MATS.append(pbr('tail', (0.5, 0.2, 0.03), 0.0, 0.3, ao=0, emit=(0.9, 0.35, 0.05)))   # amber tail lights (red is team colour)

# ---- Revision 2 (owner, 2026-12-01: one targeted pass, geometry and size locked). RG_REV=1 rebuilds Revision 1 exactly
# (geometry hash 385305e5bb84). RG_MAT picks the armour: A the Revision 1 olive drab (control), B desaturated military
# grey-green (from sRGB #777E76, the preferred direction), C Allied grey metallic (toward the approved tanks, restrained).
# Revision 2 also: edge highlights about 30% lower on the armour, team colour, steel parts and rims (seams a little softer);
# team colour painted flush into the bodywork (no raised plates); a heavy machine gun with a rectangular receiver, a
# perforated barrel jacket, a barrel 14% slimmer in dark gunmetal, and a defined ammunition can with its belt.
REV = int(os.environ.get('RG_REV', 2)); REV2 = REV >= 2
RG_MAT = os.environ.get('RG_MAT', 'B').upper()
if REV2:
    EK = 0.7                                                                # edge highlights x0.7 (owner: 25-35% lower)
    ARM = {'A': (RG_OLIVE, ST['metal'] - 0.14, ST['rough'] + 0.06),
           'B': ((0.168, 0.19, 0.163), ST['metal'] - 0.2, ST['rough'] + 0.1),      # #777E76 (linear 0.184/0.209/0.181), a shade darker
           'C': ((0.255, 0.255, 0.295), ST['metal'] - 0.1, ST['rough'] + 0.08)}[RG_MAT]
    RH.MATS[0] = pbr('armour_rg2' + RG_MAT, ARM[0], ARM[1], ARM[2], brushed=1, edge=ST['edge'] * 0.9 * EK, dark=ST['dark'] * 0.8,
                     mottle=ST['mottle'] * 1.0, grain=ST['grain'] * 0.9, ao=ST['ao'], panel=ST['panel'], grad=ST['grad'], bump=ST['bump'] * 0.85, wear=ST['wear'] * 0.85)
    RH.MATS[TEAM_IDX] = pbr('team_rg2', TEAM_RGB, 0.3, 0.4, edge=ST['edge'] * 0.8 * EK, dark=ST['dark'] * 0.8, mottle=ST['mottle'] * 0.6,
                            grain=ST['grain'] * 0.6, ao=ST['ao'], panel=0.04, grad=ST['grad'] * 0.7, wear=ST['wear'] * 0.7)   # painted: a little less metallic
    RH.MATS[9] = pbr('rim_rg2', (0.4, 0.41, 0.42), 0.75, 0.36, edge=ST['edge'] * EK, ao=ST['ao'] * 0.7, grain=ST['grain'])   # rims, hubs: duller steel
    RH.MATS[PARK] = pbr('parkerized2', (0.05, 0.052, 0.056), 0.65, 0.52, edge=ST['edge'] * 0.6 * EK, grain=ST['grain'], ao=ST['ao'])
    GMET = len(RH.MATS); RH.MATS.append(pbr('gunmetal_rg2', (0.085, 0.09, 0.096), 0.7, 0.42, edge=ST['edge'] * 0.45, grain=ST['grain'] * 0.6, ao=ST['ao'] * 0.8))   # the barrel
    AMMO = len(RH.MATS); RH.MATS.append(pbr('ammo_rg2', (0.075, 0.085, 0.04), 0.35, 0.58, edge=ST['edge'] * 0.6, mottle=ST['mottle'], grain=ST['grain'], ao=ST['ao'], dark=ST['dark'] * 0.6))   # olive ammo can
    BRASS = len(RH.MATS); RH.MATS.append(pbr('brass_rg2', (0.36, 0.25, 0.08), 0.85, 0.42, ao=ST['ao'] * 0.6))   # the belt's cartridges

# ---- Body (design units: x -37..37 forward, y -23.3..23.3 with +y the car's left, z up) -------------------------------
H = Part('hull')
YB = 19.5                       # the body's side face
WX, WR, WW = 20.5, 9.6, 7.4     # wheels: x of the axles (front +, rear -), tyre radius, tyre width
WZ = WR + 0.85                  # (standing on the ground on its tread blocks)
YW = 19.2                       # the tyres' middle (y): they stand out past the body's face
BELT, HOOD0, HOOD1, ROOF = 21.5, 21.8, 20.4, 29.6   # belt line, hood at the windscreen and at the nose, cab roof
SILL = 9.5                      # the body's lower edge between the wheels
XF, XR = 33.0, -33.0            # the body's front and rear faces
hz = lambda x: HOOD0 + (x - 12.0) * (HOOD1 - HOOD0) / (XF - 12.0)   # the hood's top at x (front of the windscreen)

# The tub: one armoured band from nose to tail above the wheels (hood and rear deck), its top outer edge chamfered.
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(XR, YB, 18.6), (XR, YB, BELT - 1.2), (XR, YB - 1.4, BELT), (12.0, YB - 1.4, hz(12.0)), (12.0, YB, hz(12.0) - 1.2),
         (XF, YB, HOOD1 - 1.2), (XF, YB - 1.4, HOOD1), (XF + 0.6, YB - 1.0, 18.6), (XF + 0.6, YB - 1.0, 13.0)]], 0)
# Doors between the wheels (down to the sill), the rear corners behind the rear wheels, the nose below the hood.
H.hull([(x, s * y, z) for s in (1, -1) for x in (-10.6, 10.6) for (y, z) in [(YB, SILL + 1.0), (YB - 1.0, SILL), (YB, 19.0)]], 0)
H.hull([(x, s * y, z) for s in (1, -1) for x in (XR, XR + 3.2) for (y, z) in [(YB, 10.0), (YB, 19.0)]], 0)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(XF - 2.0, 14.5, 8.0), (XF, 14.5, 9.0), (XF + 0.6, 14.5, HOOD1 - 0.8), (XF - 2.0, 14.5, HOOD1 - 0.8)]], 0)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(-30.0, 14.0, 5.5), (30.0, 14.0, 5.5), (-30.0, 15.5, 12.0), (30.0, 15.5, 12.0)]], 1)   # dark belly and frame
H.box((0, 0, 9.2), (46.0, 31.0, 2.0), 1)
for s in (1, -1):                                                           # rocker guards under the doors (dark steel)
    H.box((0, s * (YB + 0.2), SILL + 0.5), (21.0, 1.4, 2.0), PARK)
for x in (WX, -WX): H.cyl((x, 0, WZ), 1.5, 2 * YW - 4.0, 1, 'Y', seg=12)   # axles

# Wheel arches: squared fender flares standing out over each tyre (Humvee-like), dark well inside.
def flare(xc, s):
    """One closed band (a single mesh, so no seams between pieces) arching over the tyre and standing out past the body."""
    bm = H.bm; n = 14; ro, ri = WR + 2.7, WR + 1.1; y0, y1 = s * (YB - 0.6), s * (YB + 3.8)
    ang = [math.pi * i / n for i in range(n + 1)]
    ring = [(xc + ro * math.cos(a), WZ + ro * math.sin(a) * 0.93) for a in ang] + [(xc + ri * math.cos(a), WZ + ri * math.sin(a) * 0.93) for a in reversed(ang)]
    va = [bm.verts.new((x, y0, z)) for (x, z) in ring]; vb = [bm.verts.new((x, y1, z)) for (x, z) in ring]
    m = len(ring); fs = []
    for i in range(m):
        j = (i + 1) % m; fs.append(bm.faces.new((va[i], va[j], vb[j], vb[i])))
    for i in range(n):   # the two side faces, as quads between the outer and inner arcs
        o0, o1, i0, i1 = i, i + 1, m - 1 - i, m - 2 - i
        fs.append(bm.faces.new((va[o0], va[i0], va[i1], va[o1]))); fs.append(bm.faces.new((vb[o0], vb[o1], vb[i1], vb[i0])))
    bmesh.ops.recalc_face_normals(bm, faces=fs)
    H._tag(va + vb, 0)
    H.hull([(x, s * y, z) for x in (xc - WR - 1.4, xc + WR + 1.4) for y in (YB - 5.0, YB - 0.2) for z in (WZ, WZ + WR + 1.0)], 7)   # the dark wheel well
for s in (1, -1):
    for xc in (WX, -WX): flare(xc, s)

# Hood: a raised central panel (team colour, the star on it), a low ridge either side, louvres by the windscreen.
if REV2:   # painted into the hood: a skin 0.15 proud of it, no chamfer, no plate edge
    H.hull([(x, y, z) for (x, z0) in ((13.4, hz(13.4)), (31.4, hz(31.4))) for y in (-11.0, 11.0) for z in (z0 - 0.2, z0 + 0.15)], TEAM_IDX)
else:
    H.hull([(x, y, z) for (x, z0) in ((13.5, hz(13.5)), (30.8, hz(30.8))) for y in (-10.5, 10.5) for z in (z0 - 0.2, z0 + 0.9)]
           + [(x, y, hz(x) + 1.5) for x in (14.4, 30.0) for y in (-9.6, 9.6)], TEAM_IDX)
for s in (1, -1):
    H.hull([(x, s * y, z) for (x, y, z) in [(13.0, 12.2, hz(13.0)), (13.0, 14.6, hz(13.0)), (32.0, 12.2, hz(32.0)), (32.0, 14.6, hz(32.0)),
                                            (13.0, 12.6, hz(13.0) + 0.9), (13.0, 14.2, hz(13.0) + 0.9), (32.0, 12.6, hz(32.0) + 0.9), (32.0, 14.2, hz(32.0) + 0.9)]], 0)
H.box((11.6, 0, hz(11.6) + 0.15), (2.4, 30.0, 0.6), 7)                     # the cowl's dark louvre well
for i in range(9): H.box((11.6, -12.0 + i * 3.0, hz(11.6) + 0.45), (2.0, 1.0, 0.7), 0, rx=0.0)

# Front: the vertical-slot grille (a dark well with thick slats in an armour frame), headlights in square guards,
# a heavy bumper with a brush guard, two shackles.
GZ0, GZ1 = 10.2, 18.6
H.box((XF + 0.7, 0, (GZ0 + GZ1) / 2), (0.6, 19.0, GZ1 - GZ0), 7)
for i in range(7): H.box((XF + 1.0, -7.5 + i * 2.5, (GZ0 + GZ1) / 2), (1.4, 1.1, GZ1 - GZ0 - 0.6), 0)
for z in (GZ0 - 0.4, GZ1 + 0.4): H.box((XF + 1.0, 0, z), (1.6, 20.6, 1.2), 0)
for y in (-10.0, 10.0): H.box((XF + 1.0, y, (GZ0 + GZ1) / 2), (1.6, 1.4, GZ1 - GZ0 + 1.8), 0)
for s in (1, -1):
    H.box((XF + 1.0, s * 13.2, 15.4), (1.8, 4.6, 4.6), PARK)               # the lamp's square housing
    H.cyl((XF + 1.9, s * 13.2, 15.4), 1.65, 0.5, 6, 'X', seg=20)           # its warm lens
    H.box((XF + 2.3, s * 13.2, 15.4), (0.5, 4.8, 0.5), PARK); H.box((XF + 2.3, s * 13.2, 15.4), (0.5, 0.5, 4.6), PARK)   # cross guard
    H.box((XF + 1.0, s * 13.2, 11.4), (1.2, 3.6, 1.4), 6)                  # turn lamp below it
BX = XF + 3.4
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(BX - 1.8, 21.0, 6.0), (BX + 1.8, 20.4, 6.4), (BX + 1.8, 20.4, 10.6), (BX - 1.8, 21.0, 10.8)]], PARK)   # the bumper beam
for s in (1, -1):
    H.box((BX + 1.0, s * 6.5, 7.8), (1.4, 2.6, 2.4), 0)                     # bumper armour caps
    H.cyl((BX + 2.2, s * 6.5, 6.8), 1.0, 0.8, 9, 'Y', seg=12)               # shackles
for y in (-5.5, 5.5):                                                       # the brush guard
    H.box((BX - 0.2, y, 14.8), (1.3, 1.3, 8.8), PARK)
H.box((BX - 0.5, 0, 19.0), (1.3, 12.4, 1.3), PARK, ry=math.radians(-8))
H.box((BX - 0.2, 0, 13.6), (1.0, 11.0, 1.0), PARK)

# Cab: an angular hard-top over four doors and the cargo bay. Windows are recessed: the glass sits 0.9 in from the frames,
# pillars and roof that stand proud around it. The windscreen leans back (two panes and a centre post).
WSX0, WSX1 = 12.0, 7.0          # the windscreen's foot (x) and its top (x)
YC0, YC1 = YB - 0.6, YB - 2.2   # the cab's side at the belt and at the roof
CR = -21.0                      # the cab's rear face (x): behind it an open cargo bed
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(CR, YC0 - 0.9, BELT), (WSX0 - 0.9, YC0 - 0.9, BELT), (CR + 0.9, YC1 - 0.9, ROOF - 0.3), (WSX1 - 0.9, YC1 - 0.9, ROOF - 0.3)]], 8)   # the glass core
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CR + 0.5, YC1 - 0.3, ROOF - 1.2), (WSX1 + 0.4, YC1 - 0.3, ROOF - 1.2),
                                                           (CR + 1.3, YC1 - 1.1, ROOF + 0.2), (WSX1 - 0.4, YC1 - 1.1, ROOF + 0.2)]], 0)   # roof slab
yat = lambda z: YC0 + (z - BELT) * (YC1 - YC0) / (ROOF - BELT)          # the cab's side at height z
xws = lambda z: WSX0 + (z - BELT) * (WSX1 - WSX0) / (ROOF - BELT)       # the windscreen's x at height z
def post(x0, x1, s, w=1.6, mi=0):
    """A pillar on the cab's side from the belt to the roof (x0 at the belt, x1 at the roof), standing proud of the glass."""
    H.hull([(xc + dx, s * y, z) for (xc, z) in ((x0, BELT), (x1, ROOF - 0.6)) for dx in (-w / 2, w / 2) for y in (yat(z), yat(z) - 1.4)], mi)
for s in (1, -1):
    post(WSX0 - 0.5, WSX1 - 0.3, s, 2.0)                                    # A pillar
    post(-1.0, -1.0, s, 2.2)                                                # B pillar (between the doors)
    post(-12.5, -12.5, s, 2.6)                                              # C pillar (behind the rear door)
    post(CR + 1.2, CR + 1.8, s, 2.6)                                        # D pillar (rear corner)
    H.hull([(x, s * y, z) for x in (CR + 0.5, WSX0 - 0.6) for (y, z) in [(YC0, BELT - 0.2), (YC0, BELT + 1.0), (YC0 - 1.2, BELT + 1.0)]], 0)   # the sill rail
    H.hull([(x, s * y, z) for x in (CR + 1.0, WSX1) for (y, z) in [(YC1 - 0.1, ROOF - 0.2), (YC1 - 0.1, ROOF - 1.1), (YC1 - 1.3, ROOF - 0.2)]], 0)   # header rail
# Windscreen frame: a centre post, a lower and upper rail (on the sloping face).
def ws(z, y0, y1, th=1.0, mi=0):
    H.hull([(xws(z) + d, y, z + dz) for y in (y0, y1) for d in (0.25, -0.75) for dz in (-th / 2, th / 2)], mi)
ws(BELT + 0.5, -YC0, YC0); ws(ROOF - 0.9, -YC1, YC1)
H.hull([(xws(z) + d, y, z) for z in (BELT, ROOF - 0.6) for y in (-0.9, 0.9) for d in (0.3, -0.7)], 0)
H.box((xws(BELT + 3.2) + 0.2, 0, BELT + 3.2), (0.6, 2.2, 0.8), PARK)        # (a wiper hub)
# Rear face: the cab's back with a small rear window (frame), the tailgate below, tail lights, the spare wheel carrier.
H.hull([(x, y, z) for x in (CR - 0.1, CR + 0.6) for y in (-YC0 + 0.5, -6.0) for z in (BELT, ROOF - 0.6)], 0)   # rear frame (right of the window)
H.hull([(x, y, z) for x in (CR - 0.1, CR + 0.6) for y in (YC0 - 0.5, 6.0) for z in (BELT, ROOF - 0.6)], 0)     # (left)
H.hull([(x, y, z) for x in (CR - 0.1, CR + 0.6) for y in (-6.0, 6.0) for z in (ROOF - 2.0, ROOF - 0.6)], 0)
H.box((XR - 0.3, 0, 15.0), (0.8, 2 * YB - 6.0, 9.0), 0)                     # tailgate
H.box((XR - 0.6, 0, 18.6), (0.4, 2 * YB - 8.0, 0.6), PARK)
for s in (1, -1):
    H.box((XR - 0.3, s * (YB - 1.6), 15.5), (0.8, 2.4, 3.4), PARK); H.box((XR - 0.7, s * (YB - 1.6), 16.2), (0.4, 1.6, 1.4), TAIL)
    H.box((XR - 0.7, s * (YB - 1.6), 14.4), (0.4, 1.6, 0.8), 6)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(XR - 3.4, 21.0, 6.0), (XR + 0.5, 21.0, 6.0), (XR - 3.4, 21.0, 9.6), (XR + 0.5, 21.0, 9.6)]], PARK)   # rear bumper
# Spare wheel on a swing-out carrier on the tail (right of centre), the carrier's arm across.
SPX, SPY, SPZ, SPR = XR - 4.2, -6.5, 17.2, 7.4
H.box((XR - 1.6, SPY, SPZ), (2.6, 5.0, 5.0), PARK)
H.box((XR - 1.4, 0, SPZ - 5.8), (1.6, 30.0, 1.6), PARK)
H.cyl((SPX, SPY, SPZ), SPR, 4.6, 3, 'X', seg=32)
for k in range(24):                                                         # chunky tread blocks round it
    a = k * 2 * math.pi / 24
    H.box((SPX, SPY + (SPR + 0.25) * math.cos(a), SPZ + (SPR + 0.25) * math.sin(a)), (3.6, 1.4, 0.9), 3, rx=a + math.pi / 2)
H.cyl((SPX - 2.35, SPY, SPZ), SPR - 2.4, 0.6, WHEEL, 'X', seg=28); H.cyl((SPX - 2.6, SPY, SPZ), 1.9, 0.8, 9, 'X', seg=16)
for k in range(5):
    a = k * 2 * math.pi / 5; H.cyl((SPX - 2.9, SPY + 1.2 * math.cos(a), SPZ + 1.2 * math.sin(a)), 0.3, 0.3, 1, 'X', seg=6)

# Doors: the team-colour armour plates (front and rear doors, one plate with the star across the B pillar's foot),
# hinges and handles; the plates stand proud of the door skin with a chamfer.
for s in (1, -1):
    yo = s * (YB + 0.35)
    if REV2:   # painted across both doors, flush with the skin (0.15 proud), no bolts
        H.hull([(x, s * y, z) for x in (-11.0, 10.2) for (y, z) in [(YB - 0.1, 11.0), (YB - 0.1, 19.4), (YB + 0.15, 11.0), (YB + 0.15, 19.4)]], TEAM_IDX)
    else:
        H.hull([(x, s * y, z) for x in (-11.0, 10.2) for (y, z) in [(YB - 0.1, 11.2), (YB - 0.1, 19.6), (YB + 0.7, 11.8), (YB + 0.7, 19.0)]], TEAM_IDX)
        for x in (-10.0, 9.2):
            for z in (12.4, 18.4): H.cyl((x, s * (YB + 0.85), z), 0.38, 0.5, TEAM_IDX, 'Y', seg=8)
    for x in (8.6, -3.2): H.box((x - 2.4, s * (YB + 0.95), 17.6), (2.2, 0.5, 0.6), PARK)   # door handles
    H.box((XR + 1.8, yo, 15.0), (2.4, 0.9, 6.0), 7)                         # rear quarter vent
    for i in range(3): H.box((XR + 1.8, s * (YB + 0.75), 13.0 + i * 2.0), (2.2, 0.5, 0.5), 0)
    H.box((WX + 13.0, s * (YB - 0.2), 18.0), (1.8, 0.6, 1.0), 6)            # side marker lamp (front corner)

# Roof: the gun ring's fixed base (a low armoured collar).
PIV = (-10.0, 0.0, ROOF + 0.2)                                              # the mount's pivot on the roof (2.5 game px back)
# The cargo bed behind the cab: low armoured walls, a dark floor, a canvas roll and a crate in it; the whip antenna on its
# rear left corner. (A short cab and an open bed keep the profile a light car's, not an APC's box.)
BW = BELT + 2.4
for s in (1, -1):
    H.hull([(x, s * y, z) for x in (XR, CR + 0.4) for (y, z) in [(YB, BELT - 0.6), (YB - 0.4, BW), (YB - 1.8, BW), (YB - 1.8, BELT - 0.6)]], 0)
H.hull([(x, y, z) for x in (XR - 0.2, XR + 1.4) for y in (-YB + 0.4, YB - 0.4) for z in (BELT - 0.6, BW)], 0)   # its tailgate wall
H.box(((XR + CR) / 2, 0, BELT - 0.4), (CR - XR, 2 * YB - 3.0, 0.6), 1)     # the bed's floor
H.cyl((-27.6, 2.0, BELT + 2.6), 2.9, 21.0, CANVAS, 'Y', seg=20)
for y in (-5.5, 9.5): H.cyl((-27.6, y, BELT + 2.6), 3.1, 0.7, 1, 'Y', seg=20)
H.box((-24.0, -12.4, BELT + 1.6), (4.6, 6.0, 3.6), 0); H.box((-24.0, -12.4, BELT + 3.5), (4.8, 6.2, 0.4), PARK)
H.box((-30.0, 15.2, BW + 0.6), (2.6, 2.6, 1.6), 0); H.cyl((-30.0, 15.2, BW + 1.9), 1.0, 1.2, 1, 'Z', seg=12)   # antenna base
H.cyl((-30.0, 15.2, BW + 15.0), 0.38, 25.0, 9, 'Z', seg=8); H.cyl((-30.0, 15.2, BW + 27.6), 0.6, 0.8, 9, 'Z', seg=8)
H.cyl((PIV[0], 0, ROOF + 0.7), 9.6, 1.4, 0, 'Z', seg=40)                  # the gun ring's fixed collar on the roof
H.cyl((PIV[0], 0, ROOF + 1.45), 8.6, 0.2, 1, 'Z', seg=40)

# Wheels: big off-road tyres (thick, chunky tread blocks that break the outline), beadlock rims, a bright hub.
for s in (1, -1):
    for xc in (WX, -WX):
        yo = s * (YW + WW / 2)
        H.cyl((xc, s * YW, WZ), WR, WW, 3, 'Y', seg=40)
        for k in range(28):                                                 # tread blocks, alternate ones offset
            a = k * 2 * math.pi / 28; o = 1.2 if k % 2 else -1.2
            H.box((xc + (WR + 0.3) * math.cos(a), s * YW + o, WZ + (WR + 0.3) * math.sin(a)), (2.0, WW - 2.6, 1.1), 3, ry=-(a + math.pi / 2))
        H.cyl((xc, yo - s * 0.15, WZ), WR - 1.2, 0.5, 3, 'Y', seg=40)          # the sidewall's bulge
        H.cyl((xc, yo + s * 0.05, WZ), 5.6, 0.7, WHEEL, 'Y', seg=32)          # rim disc (dark)
        H.cyl((xc, yo + s * 0.25, WZ), 5.7, 0.4, 9, 'Y', seg=32, r2=5.7)       # beadlock ring
        H.cyl((xc, yo + s * 0.1, WZ), 4.8, 0.9, WHEEL, 'Y', seg=32)
        for k in range(8):
            a = k * math.pi / 4 + 0.2
            H.cyl((xc + 5.15 * math.cos(a), yo + s * 0.55, WZ + 5.15 * math.sin(a)), 0.3, 0.3, 9, 'Y', seg=6)
        H.cyl((xc, yo + s * 0.6, WZ), 2.2, 0.9, 9, 'Y', seg=20); H.cyl((xc, yo + s * 1.05, WZ), 1.0, 0.4, 1, 'Y', seg=12)
hull = H.finish(0.5)

# The emblem: the Allies' white star (no wings: restrained, as asked) on the hood plate and the door plates. Made here.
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
EMB = emblem_image('emblem_rg', 96, 96, 0.92)
em = bpy.data.materials.new('emblem_rg'); em.use_nodes = True; nt = em.node_tree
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
HA = math.atan2(HOOD0 - HOOD1, XF - 12.0)
DZ, DY = (0.26, 0.26) if REV2 else (1.62, 0.75)                             # (the stars just above the paint)
decal('emblem_hood', 11.0, (22.2, 0, hz(22.2) + DZ), (0, HA, math.pi / 2))
for s in (1, -1): decal('emblem_door%d' % s, 7.4, (-0.4, s * (YB + DY), 15.4), (math.pi / 2, 0, math.pi if s > 0 else 0))

# ---- Weapon mount (the 'turret' layer, about its pivot; +x forward): turns on the roof ring on its own -----------------
# A rotating ring with a pintle post, a cradle, a low angled shield (olive armour, the shield reads at game size and shows
# where the gun points even when the barrel is end-on), the ammunition box on the left, a spent-case bag on the right.
T = Part('turret')
T.cyl((0, 0, 0.6), 8.2, 1.2, PARK, 'Z', seg=40)                             # the turning ring
for k in range(8):
    a = k * math.pi / 4 + 0.39; T.cyl((7.4 * math.cos(a), 7.4 * math.sin(a), 1.3), 0.4, 0.3, 9, 'Z', seg=6)
T.cyl((0, 0, 1.4), 6.6, 0.4, 7, 'Z', seg=32)                                # (the open hatch's dark well inside the ring)
T.cyl((0.5, 0, 3.4), 1.3, 4.4, PARK, 'Z', seg=16)                           # pintle post
T.hull([(x, y, z) for x in (-1.6, 3.6) for y in (-2.2, 2.2) for z in (5.0, 6.4)], PARK)   # cradle
GA = (3.2, 0.0, 6.9)                                                        # the gun's trunnion (its pivot on the mount)
# Shield: a front plate leaning back, with two wings folded back; olive armour, chamfered top corners, a slot for the gun.
SX = 7.4
def shield_plate(y0, y1, mi=0, back=0.0):
    pts = []
    for y in (y0, y1):
        for (z, dx) in ((2.6, 0.0), (11.4, -2.4)):
            for t in (0.0, 1.2): pts.append((SX + dx - t - back * abs(y) / 10.0, y, z))
    T.hull(pts, mi)
shield_plate(-8.0, -1.6); shield_plate(1.6, 8.0)
T.hull([(SX + dx - t, y, z) for y in (-1.6, 1.6) for (z, dx) in ((2.6, 0.0), (4.9, -0.6)) for t in (0.0, 1.2)], 0)
T.hull([(SX + dx - t, y, z) for y in (-1.6, 1.6) for (z, dx) in ((8.9, -1.9), (11.4, -2.4)) for t in (0.0, 1.2)], 0)
for s in (1, -1):
    T.hull([(x, s * y, z) for (x, y) in ((SX - 0.6, 7.8), (SX - 5.4, 9.6)) for z in (2.6, 9.6)] +
           [(x, s * (y - 1.1), z) for (x, y) in ((SX - 0.6, 7.8), (SX - 5.4, 9.6)) for z in (2.6, 9.6)], 0)   # wings
T.box((SX - 0.9, 0, 6.9), (1.6, 3.4, 4.0), 7)                               # (the gun's slot, dark)
T.hull([(x, y, z) for x in (SX - 3.0, SX + 0.4) for y in (-1.9, 1.9) for z in (5.2, 8.6)], PARK)   # the slot's mantlet collar
# Ammunition box (left, olive canvas-green steel) with its feed chute to the gun; a bag for spent cases (right).
if REV2:   # a defined ammunition can on a bracket: flat sides, a ridged lid with a latch and a carry handle, the belt feeding the gun
    T.box((0.6, 4.9, 3.6), (4.6, 2.6, 0.6), PARK)                           # bracket
    T.box((0.6, 4.9, 6.0), (6.2, 3.4, 4.4), AMMO)                           # the can
    T.box((0.6, 4.9, 8.35), (6.5, 3.7, 0.5), AMMO); T.box((0.6, 4.9, 8.7), (5.6, 2.6, 0.25), PARK)   # lid and its ridge
    T.box((3.75, 4.9, 7.5), (0.4, 1.4, 1.2), PARK)                          # latch
    T.box((0.6, 4.9, 9.05), (2.6, 0.4, 0.35), PARK)                         # carry handle
    T.box((0.6, 6.65, 6.0), (4.8, 0.15, 3.2), PARK)                         # (a pressed rib on its outer side)
    for k in range(5):                                                       # the belt: cartridges from the lid to the feed tray
        t = k / 4; T.cyl((1.2 + 0.4 * t, 3.4 - 2.0 * t, 8.75 - 0.6 * t), 0.32, 1.6, BRASS, 'X', seg=8)
else:
    T.box((0.6, 4.6, 5.6), (5.2, 3.0, 4.0), 0); T.box((0.6, 4.6, 7.7), (5.4, 3.2, 0.4), PARK)
    T.box((0.6, 6.15, 5.6), (1.2, 0.2, 1.0), 9)
    T.hull([(x, y, z) for x in (0.4, 2.8) for (y, z) in [(3.1, 7.0), (3.1, 7.8), (1.2, 7.4), (1.2, 8.0)]], PARK)
T.cyl((0.8, -3.4, 4.6), 1.6, 3.6, CANVAS, 'Z', seg=14, r2=1.3)
turret = T.finish(0.3)

# ---- Machine gun (the 'barrel' layer, from its trunnion; +x out along it): a heavy MG, drawn thicker than life -------
B = Part('barrel')
if REV2:   # a heavy machine gun: a long rectangular receiver, a perforated barrel jacket, a slim dark barrel, a small flash hider
    B.hull([(x, y, z) for x in (-7.4, 4.2) for y in (-1.85, 1.85) for z in (-1.7, 1.7)], PARK)          # receiver: a flat-sided box
    B.hull([(x, y, z) for x in (-6.6, 3.6) for y in (-1.55, 1.55) for z in (1.7, 2.35)], PARK)          # top cover
    B.box((3.4, 0, 2.55), (0.9, 2.0, 0.4), PARK)                                                         # its front latch
    for y in (-1.95, 1.95): B.box((-1.6, y, 0.0), (7.6, 0.12, 2.4), 1)                                   # recessed side plates
    B.box((-3.0, -2.25, 0.6), (2.4, 0.5, 0.7), PARK); B.cyl((-4.3, -2.25, 0.6), 0.45, 0.9, PARK, 'Y', seg=10)   # charging handle (right)
    B.box((1.6, 1.95, 1.0), (2.4, 0.3, 0.9), PARK)                                                       # feed tray (left, where the belt enters)
    B.hull([(x, y, z) for x in (4.2, 5.6) for y in (-1.5, 1.5) for z in (-1.3, 1.4)], PARK)              # barrel support block
    B.cyl((8.4, 0, 0.05), 1.85, 5.6, GMET, 'X', seg=24)                                                  # perforated barrel jacket
    for k in range(4):
        for a_ in (0.0, math.pi / 2, math.pi, 3 * math.pi / 2):
            B.box((6.4 + k * 1.3, 1.78 * math.cos(a_), 0.05 + 1.78 * math.sin(a_)), (0.7, 0.5, 0.5), 7, rx=a_)
    B.cyl((16.3, 0, 0.05), 1.5, 10.6, GMET, 'X', seg=24)                                                 # the barrel (radius 1.75 -> 1.5)
    B.cyl((22.6, 0, 0.05), 1.85, 2.4, PARK, 'X', seg=20, r2=1.6)                                         # flash hider
    B.cyl((23.85, 0, 0.05), 1.0, 0.15, 7, 'X', seg=14)                                                   # the bore
    for y in (-1.2, 1.2): B.box((-8.6, y, 0.2), (1.6, 0.7, 2.6), PARK)                                   # spade grips
    B.box((-7.9, 0, -0.5), (0.6, 2.6, 0.6), PARK)
    B.hull([(x, y, z) for x in (0.4, 2.0) for y in (-0.5, 0.5) for z in (2.35, 3.5)], PARK)              # rear sight
    B.box((20.6, 0, 1.75), (0.6, 0.5, 1.3), PARK)                                                        # front sight
else:
    B.hull([(x, y, z) for x in (-7.0, 4.6) for y in (-1.8, 1.8) for z in (-1.6, 1.8)], PARK)   # receiver
    B.hull([(x, y, z) for x in (-6.0, 3.2) for y in (-1.5, 1.5) for z in (1.8, 2.6)], PARK)    # feed cover
    B.box((-1.0, 0, 2.8), (1.2, 3.0, 0.4), 9)                                   # its latch
    B.cyl((5.0, 0, 0.1), 2.2, 2.4, PARK, 'X', seg=24)                           # barrel support / trunnion block
    B.cyl((14.0, 0, 0.1), 1.75, 17.0, GUN, 'X', seg=24)                         # the heavy barrel (exaggerated)
    for x in (8.0, 10.8, 13.6): B.cyl((x, 0, 0.1), 1.95, 0.8, PARK, 'X', seg=24)   # cooling rings
    B.cyl((23.6, 0, 0.1), 2.25, 3.6, PARK, 'X', seg=24)                         # flash hider
    B.cyl((25.45, 0, 0.1), 1.25, 0.2, 7, 'X', seg=16)                            # the bore
    for y in (-1.2, 1.2): B.box((-8.3, y, 0.2), (1.6, 0.7, 2.6), PARK)          # spade grips
    B.box((-7.6, 0, -0.5), (0.6, 2.6, 0.6), PARK)
    B.hull([(x, y, z) for x in (1.0, 2.6) for y in (-0.5, 0.5) for z in (2.3, 3.6)], PARK)    # rear sight
    B.box((21.2, 0, 2.1), (0.6, 0.6, 1.4), PARK)                                # front sight
barrel = B.finish(0.18)

# ---- Assembly ---------------------------------------------------------------------------------------------------------
RH.rig([hull] + EMBLEMS, [turret], [barrel], turret_at=PIV, gun_at=GA)
# The whole car (pivots included) drawn at RG_SCALE of its design size: designed in proportion first, then sized to the
# game (data.js len 15, r 7; smaller than the Light Tank). 1 design unit = RG_SCALE / 4 game px.
RG_SCALE = float(os.environ.get('RG_SCALE', 0.9)); RH.root.scale = (RH.DU * RG_SCALE,) * 3
def emblem_mask(m):   # the star's blue background is team colour, its white star is not (as the tanks)
    if m is not em: return None
    if not hasattr(emblem_mask, 'mat'):
        mm = bpy.data.materials.new('emblem_rg_mask'); mm.use_nodes = True; nt_ = mm.node_tree; N_ = nt_.nodes; N_.remove(N_['Principled BSDF'])
        tx = N_.new('ShaderNodeTexImage'); tx.image = EMB; tx.interpolation = 'Linear'
        inv = N_.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; nt_.links.new(tx.outputs['Alpha'], inv.inputs[1])
        e_ = N_.new('ShaderNodeEmission'); nt_.links.new(inv.outputs[0], e_.inputs['Color']); nt_.links.new(e_.outputs[0], N_['Material Output'].inputs['Surface'])
        emblem_mask.mat = mm
    return emblem_mask.mat

CONCEPT = [('dir0_e', (0.0, 0.0)), ('dir6_n', (6 * math.pi / 4, 6 * math.pi / 4)), ('dir5_nw', (5 * math.pi / 4, 5 * math.pi / 4)), ('dir3_sw', (3 * math.pi / 4, 3 * math.pi / 4)),
           ('dir1_se', (math.pi / 4, math.pi / 4))]
# (zc is the voxel jeep's turretZ, 7 game px: a placeholder for production, Gate 4)
RH.run(CONCEPT if RH.MODE == 'concept' else [], prod=dict(n=32, zc=7.0, team_index=TEAM_IDX, glow_index=6, emblem_team=emblem_mask))

# ---- Mask edges (Gate 4): the Revision 2 review found a few blue pixels just outside the team-colour mask at panel edges
# (the colour pictures are finished, sharpened and supersampled; the masks are not). After production (and alone as
# `<layers> maskfix`), each layer's mask is grown by one pixel into strongly blue, opaque pixels next to it that it left
# out, so every side's colours cover the whole panel. The stars' white and everything that is not blue are never added.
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
        if grow.any():   # (the mask picture's own mode and alpha kept: only its colour set to white there)
            mi = Image.open(mp); a_ = np.asarray(mi.convert('RGBA')).copy(); a_[grow, :3] = 255
            if mi.mode == 'RGBA': a_[grow, 3] = np.maximum(a_[grow, 3], c[grow, 3])
            Image.fromarray(a_, 'RGBA').convert(mi.mode).save(mp); added += int(grow.sum())
    print('mask edges: %d px added' % added)
if RH.MODE in ('production', 'cameo', 'maskfix'): fix_masks(RH.OUT)

# ---- Team-colour masks for review (Gate 2 Revision 2: every side's colours checked before production) ------------------
# `<out> mask`: for the eight directions, dir<i>_<name>_mask.png (white where team colour shows, the stars' white excluded),
# rendered as production renders its masks (emission only, the same camera), to recolour the R 4 pictures as rhveh.js does.
if RH.MODE == 'mask':
    white = RH._emit('rgmask1', (1, 1, 1)); black = RH._emit('rgmask0', (0, 0, 0)); team = RH.MATS[TEAM_IDX]
    for L in RH.LIGHTS: L.hide_render = True
    RH.bg.inputs['Strength'].default_value = 0.0; RH.catcher.hide_render = True; RH.SHADOW_SUN.hide_render = True
    RH.sc.cycles.samples = 16; RH.sc.cycles.use_denoising = False
    restore = RH._swap_mats(lambda m: white if m is team else (emblem_mask(m) or black))
    only = os.environ.get('MT_ONLY')
    for nm, a in RH.DIRS8:
        if only and nm not in only.split(','): continue
        RH.pose(a); bpy.context.view_layer.update(); RH._vis(tuple(RH.PARTS), ())
        RH._plain(os.path.join(RH.OUT, nm + '_mask.png'), RH.S, RH.S, RH.SS)
    restore(); print('rendered masks into', RH.OUT)
