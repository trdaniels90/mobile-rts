"""Soviet Mammoth Tank (RA2 build): an original polygon model built to the Red Horizon vehicle art standard
(docs/vehicle-art-template.md) from the approved Concept Revision 2 with the owner's Gate 1 corrections (2026-11-30).
The shared module tools/blender/rh_vehicle.py holds the camera, light, materials, finishing and production; this file holds
only the tank's model and its local materials. Gate 2 (initial model): not approved, not produced, not in the game.
Gate 2 Revision 2 (owner, 2026-12-01: one targeted refinement pass, no redesign) is the default; MM_REV=1 builds Revision 1
(commit e39cdce) exactly, and MM_REV2=<list> keeps only some of the four changes: turret (a chamfered shoulder, a raised
central roof section with the cupola set into it, guard blocks and a brow round the mantlets), pods (chamfered upper edges, a
proud rim round a recessed launch face, a thicker red plate, a heavier mount, rear hatches), sponson (wider, deeper gaps,
chamfered block ends and lower edges) and rear (a red block on the turret's rear face).

  /tmp/bvenv/bin/python -I tools/blender/mammoth_hd.py <out> concept [--hi]   the approval views: dir0_e (front three-quarter,
        "facing down-right"), dir5_nw (rear three-quarter), dir3_sw (the profile) and dir1_se ("facing down")
  Elevations, clay, chassis only, hull / turret / gun alone: tools/blender/preview/parts_render.py (runs this script unchanged).

Architecture (the owner's Gate 2 brief): two separate armoured track sponsons either side of a lower, narrower central hull,
a dark channel between each sponson and the central hull, the turret on a collar that bridges them; a single broad, flat
turret with integral missile pods on its flanks, two separate mantlets and two independent cannons.
Size (design units, 4 a game px; data.js unchanged: r 12, the picture drawn at its modelled size):
  hull 125 x 88 (31.2 x 22 game px); sponsons 26 wide (6.5 game px), deck 30; channels 4 wide (1 game px); central hull 28
  wide, deck 25; turret 56 wide at its foot (roof 44); pods 28 x 20 x 15.5 (7 x 5 x 3.9 game px), tops 49.8; cannons y +-10
  (+-2.5 game px), radius 4-4.6, tips 88 units (22 game px) ahead of the unit's centre at facing 0.
"""
import math, os, sys
os.environ.setdefault('MT_CANVAS', '64')   # (64 game px: the guns' and their shadows' reach, ~22 px, with ~10 px to spare)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
from mathutils import Vector, Matrix
import bpy

# ---- Materials: the approved Soviet Heavy Tank's (its exact armour and red), plus amber rear lights ---------------------
ARMOUR_RGB = tuple(float(v) for v in os.environ.get('MM_ARMOUR', '0.14,0.145,0.16').split(','))
RED_RGB = tuple(float(v) for v in os.environ.get('MM_RED', '0.33,0.011,0.009').split(','))
RH.MATS[0] = pbr('armour_mm', ARMOUR_RGB, ST['metal'], ST['rough'] + 0.05, brushed=1, edge=ST['edge'], dark=ST['dark'], mottle=ST['mottle'] * 1.4,
                 grain=ST['grain'] * 1.2, ao=ST['ao'], panel=0.16, grad=ST['grad'], bump=ST['bump'], wear=ST['wear'] * 0.75)
RH.MATS[2] = pbr('team_mm', RED_RGB, 0.38, 0.36, edge=ST['edge'] * 0.85, dark=ST['dark'], mottle=ST['mottle'] * 0.8, grain=ST['grain'] * 0.7,
                 ao=ST['ao'], panel=0.07, grad=ST['grad'] * 0.7, wear=ST['wear'] * 0.6)
AMBER = len(RH.MATS); RH.MATS.append(pbr('amber', (0.9, 0.42, 0.04), 0.0, 0.3, ao=0, emit=(0.95, 0.4, 0.03)))   # rear lights (not team colour)
TEAM_RGB = RED_RGB
DK, BLK, GLASS, BRIGHT = 1, 7, 8, 9
# Revisions (Gate 2): MM_REV=1 builds Revision 1 exactly (the baseline, commit e39cdce); Revision 2 (default) is Revision 1 with
# the owner's targeted refinements, each on its own switch so any one can be left out: MM_REV2=turret,pods,sponson,rear (all, the
# default) or any subset, e.g. MM_REV2=turret,pods.
REV2 = set() if os.environ.get('MM_REV') == '1' else set(v for v in os.environ.get('MM_REV2', 'turret,pods,sponson,rear').split(',') if v)

# ---- Hull: two sponsons, a central hull, running gear (x forward, +y the tank's left, z up) -----------------------------
H = Part('hull')
YO, SPI, CW = 44.0, 18.0, 13.0           # sponson outer face, sponson inner wall, central hull half-width (channels 5 wide)
SDECK, CDECK, SBOT = 30.0, 25.0, 15.0    # sponson deck, central deck, sponson housing's lower edge (over the track's top run)
CH = 3.0                                 # the housing's top outer chamfer

def xsec(x, zb, zt, y0=SPI, y1=YO, ch=CH):
    """The sponson housing's cross-section at x: inner wall y0, outer face y1 from zb up to zt - ch, a chamfer in to zt."""
    return [(x, y0, zb), (x, y1, zb), (x, y1, zt - ch), (x, y1 - ch * 1.2, zt), (x, y0, zt)]
def run_(stations, mi, s, **k):
    for a, b in zip(stations, stations[1:]):
        H.hull([(x, s * y, z) for (x, y, z) in xsec(*a, **k) + xsec(*b, **k)], mi)

# The housing: a grey middle (with gaps that break the side into three armour blocks: no continuous skirt) and red ends,
# the front a heavy prow sloping down ahead of the idler, the back a shorter sloped block.
BLOCKS = [(-48.0, -17.5), (-14.5, 15.5), (18.5, 49.0)] if 'sponson' not in REV2 else [(-48.0, -19.5), (-12.5, 12.5), (19.5, 49.0)]
def xsec2(x, zb, zt, y0=SPI, y1=YO, ch=CH, lc=2.4):
    """Revision 2's armour block section: as xsec, with the lower outer edge chamfered too (a stepped lower edge)."""
    return [(x, y0, zb), (x, y1 - lc, zb), (x, y1, zb + lc), (x, y1, zt - ch), (x, y1 - ch * 1.2, zt), (x, y0, zt)]
def block2(x0, x1, s):
    """An armour block with chamfered ends (each end's section drawn in), so the blocks read apart as separate pieces."""
    e = 3.0; inset = dict(y1=YO - 2.6, ch=CH - 0.6, lc=1.6)
    st = [(x0, SBOT + 2.0, SDECK - 1.4, inset), (x0 + e, SBOT, SDECK, {}), (x1 - e, SBOT, SDECK, {}), (x1, SBOT + 2.0, SDECK - 1.4, inset)]
    for a, b in zip(st, st[1:]):
        H.hull([(x, s * y, z) for (x, y, z) in xsec2(*a[:3], **a[3]) + xsec2(*b[:3], **b[3])], 0)
PROW = [(49.0, SBOT, SDECK), (53.5, SBOT, SDECK - 1.0), (57.5, SBOT + 0.3, SDECK - 3.5), (60.5, SBOT + 1.0, SDECK - 7.0), (62.5, SBOT + 2.0, SDECK - 10.5)]
STERN = [(-48.0, SBOT, SDECK), (-53.0, SBOT, SDECK - 1.0), (-57.5, SBOT + 0.5, SDECK - 4.0), (-60.5, SBOT + 1.5, SDECK - 8.0)]
for s in (1, -1):
    for x0, x1 in BLOCKS:
        if 'sponson' in REV2: block2(x0, x1, s)
        else: run_([(x0, SBOT, SDECK), (x1, SBOT, SDECK)], 0, s)
    for x0, x1 in zip([b[1] for b in BLOCKS], [b[0] for b in BLOCKS[1:]]):   # the gaps: stepped in, darker, lower
        if 'sponson' in REV2:   # (Revision 2: wider and deeper, their top well below the deck: a clear break in the profile)
            run_([(x0 - 1.0, SBOT + 0.5, SDECK - 3.0), (x1 + 1.0, SBOT + 0.5, SDECK - 3.0)], DK, s, y1=YO - 7.0, ch=1.2)
        else: run_([(x0 - 0.5, SBOT + 1.5, SDECK - 0.8), (x1 + 0.5, SBOT + 1.5, SDECK - 0.8)], DK, s, y1=YO - 4.5, ch=1.5)
    run_(PROW, TEAM_IDX, s)
    run_(STERN, TEAM_IDX, s)
    # Raised armour on each block's face and on its chamfer; a stowage box and a hatch plate on the sponson's deck.
    SL = math.atan2(CH, CH * 1.2)
    r2 = 'sponson' in REV2; trim = 7.0 if r2 else 3.0
    for x0, x1 in BLOCKS:
        H.box(((x0 + x1) / 2, s * (YO + 0.55), (SBOT + SDECK - CH) / 2 + (1.1 if r2 else 0.3)), (x1 - x0 - trim, 1.1, SDECK - CH - SBOT - (4.4 if r2 else 3.2)), 0)
        SF = Matrix.Translation(((x0 + x1) / 2, s * (YO - CH * 0.6), SDECK - CH / 2)) @ Matrix.Rotation(s * -SL, 4, 'X')
        H.box((0, 0, 0.5), (x1 - x0 - (trim - 0.5), 2.8, 0.9), 0, F=SF)
    if r2: H.box((0.0, s * 30.5, SDECK + 0.6), (19.0, 16.0, 1.2), 0)                         # deck plate (on the middle block only)
    else: H.box((2.0, s * 30.5, SDECK + 0.6), (32.0, 16.0, 1.2), 0)                        # long deck plate
    H.box((-36.0, s * 30.5, SDECK + 1.6), (14.0, 12.0, 3.2), 0)                            # stowage box
    for i in range(3): H.box((-40.0 + i * 4.0, s * 30.5, SDECK + 3.3), (0.6, 10.5, 0.4), DK)   # its straps
    H.box((36.0, s * 30.5, SDECK + 0.5), (8.0, 11.0, 1.0), 0); H.cyl((36.0, s * 30.5, SDECK + 1.1), 2.0, 0.4, DK, 'Z', seg=16)   # a hatch
    # Red raised plates on the prow's face and the stern block.
    H.box((55.5, s * (YO + 0.2), SBOT + 6.0), (8.0, 0.9, 7.0), TEAM_IDX)
    H.box((-54.0, s * (YO + 0.2), SBOT + 6.0), (7.0, 0.9, 7.0), TEAM_IDX)
    # Amber rear lights in armoured boxes on the stern blocks' back faces.
    H.box((-61.0, s * 33.0, 21.0), (2.2, 6.0, 3.6), DK); H.box((-62.1, s * 33.0, 21.0), (0.5, 4.4, 2.2), AMBER)

# The channels: a dark floor well below the decks between each sponson's inner wall and the central hull.
for s in (1, -1):
    H.box((0, s * (CW + 2.5), 6.5), (118.0, 5.2, 1.0), BLK)                                # deep: the floor well below both decks
    H.box((0, s * (SPI + 0.2), 9.0), (100.0, 0.6, 12.0), DK)                               # the sponson's inner wall face, dark
H.box((0, 0, 4.5), (108.0, 2 * SPI + 2, 4.0), DK)                                          # the belly between the tracks

# The central hull: lower and narrower, a thick two-stage glacis ending in a heavy nose beam, a sloped rear plate.
G1X, G2X, G2Z, NX = 30.0, 52.0, 11.0, 57.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(-59.5, CW, 7.0), (-58.5, CW, CDECK - 1.5), (-57.0, CW - 0.5, CDECK), (G1X, CW - 0.5, CDECK), (G1X, CW, CDECK - 0.8),
         (G2X, CW, G2Z), (NX, CW, 6.5), (NX - 1.5, CW, 3.5), (-58.0, CW, 4.0)]], 0)
A1 = math.atan2(CDECK - G2Z, G2X - G1X); L1 = math.hypot(G2X - G1X, CDECK - G2Z)
F1 = slope_frame(G1X, CDECK, A1)
for yc in (-6.6, 6.6):                                                                    # layered glacis armour, two thick plates
    H.box((L1 * 0.48, yc, 1.0), (L1 * 0.8, 12.4, 2.0), 0, F=F1); H.box((L1 * 0.42, yc, 2.4), (L1 * 0.5, 9.0, 1.0), 0, F=F1)
H.box((L1 * 0.5, 0, 1.4), (L1 * 0.85, 0.9, 2.0), DK, F=F1)                                 # centre seam
H.box((L1 * 0.16, 6.6, 3.4), (4.0, 5.0, 1.2), 0, F=F1); H.box((L1 * 0.1, 6.6, 4.0), (0.8, 3.6, 0.7), GLASS, F=F1)   # driver's hood and slit
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(NX - 3.0, CW - 0.5, 4.0), (NX + 1.2, CW - 0.5, 4.5), (NX + 1.2, CW - 0.5, 10.0), (NX - 3.0, CW - 0.5, 11.5)]], 0)   # nose beam
for s in (1, -1):
    for yy in (9.5, 4.5):                                                                  # four headlamps in two armoured hoods
        LF = F1 @ Matrix.Translation((L1 * 0.86, s * yy, 0)) @ Matrix.Rotation(-A1, 4, 'Y')
        H.box((0.2, 0, 1.8), (3.6, 3.8, 3.8), DK, F=LF); H.box((2.1, 0, 1.9), (0.8, 2.9, 2.6), 6, ry=math.radians(-25), F=LF)
    H.box((NX + 1.6, s * 8.0, 6.0), (2.0, 2.4, 3.0), DK)                                   # tow hooks
# Engine deck at the rear of the central hull: two recessed grilles, exhausts on the rear plate, a tow bar.
def grille(cx, cy, lx, ly, z):
    H.box((cx, cy, z + 0.3), (lx, ly, 0.4), BLK)
    for dx in (-lx / 2, lx / 2): H.box((cx + dx, cy, z + 1.2), (1.8, ly + 1.8, 2.4), 0)
    for dy in (-ly / 2, ly / 2): H.box((cx, cy + dy, z + 1.2), (lx + 1.8, 1.8, 2.4), 0)
    n = max(3, int(lx / 1.7))
    for i in range(n): H.box((cx - lx / 2 + (i + 0.5) * lx / n, cy, z + 0.8), (0.5, ly - 0.1, 0.9), DK, ry=math.radians(30))
grille(-44.0, 6.2, 18.0, 9.0, CDECK); grille(-44.0, -6.2, 18.0, 9.0, CDECK)
for s in (1, -1):
    H.cyl((-59.6, s * 8.5, 16.0), 2.0, 3.0, DK, 'X', seg=16); H.cyl((-61.2, s * 8.5, 16.0), 1.3, 0.4, BLK, 'X', seg=12)
H.box((-59.4, 0, 9.0), (1.6, 22.0, 2.4), DK)
for x0, x1 in [(20.0, 29.0)]:                                                               # a raised plate ahead of the collar
    H.box(((x0 + x1) / 2, 0, CDECK + 0.5), (x1 - x0, 20.0, 1.0), 0)
# The turret collar: bridges the channels under the turret (the turret's foot sits just above the sponsons' decks).
TX, TZ = -2.0, SDECK + 0.8
H.cyl((TX, 0, (CDECK + TZ) / 2), 21.0, TZ - CDECK, DK, 'Z', seg=48)

# Running gear: wide heavy tracks round six big road wheels, a raised sprocket (rear) and idler (front), all exposed below
# the housings (the Heavy Tank's skirt hides its wheels' tops; the Mammoth's show whole).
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
WR, RW = 6.4, [-40.0 + i * 16.0 for i in range(6)]
TT = 1.4; WZ = WR + TT * 0.8
ENDS = [(-55.0, 9.0, 5.4), (55.5, 9.5, 5.4)]
TY, TW = 31.0, 20.0                                    # the track's middle and width
circ = [(x, WZ, WR + TT * 0.5) for x in RW] + [(x, z, r + TT * 0.5) for (x, z, r) in ENDS]
ring = hull2d([(round(x + r * math.cos(t * math.pi / 90), 4), round(z + r * math.sin(t * math.pi / 90), 4)) for (x, z, r) in circ for t in range(180)])
segs = [(ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring))]
per = sum(math.dist(a, b) for a, b in segs); nl = int(per / 3.0); cx_ = sum(p[0] for p in ring) / len(ring); cz_ = sum(p[1] for p in ring) / len(ring)
def along(u):
    for a, b in segs:
        d = math.dist(a, b)
        if u <= d: t = u / d; return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), (b[0] - a[0]) / d, (b[1] - a[1]) / d
        u -= d
    return segs[-1][1], 1, 0
for s in (1, -1):
    yc = s * TY
    for i in range(nl):
        (x, z), dx, dz = along(i * per / nl)
        nx, nz = dz, -dx
        if nx * (x - cx_) + nz * (z - cz_) < 0: nx, nz = -nx, -nz
        H.box((x, yc, z), (2.95, TW, TT * 2.2), 4, ry=-math.atan2(dz, dx))
        H.box((x + nx * TT * 1.15, yc, z + nz * TT * 1.15), (0.9, TW * 0.72, 0.6), 10, ry=-math.atan2(dz, dx))
    yo = s * (YO - 2.6)                                  # the wheels' outer face, under the housing's overhang
    for x in RW:   # double road wheels: thick tyre, bright rim band, dark disc with lightening holes, bright hub with bolts
        H.cyl((x, yo - s * 4.5, WZ), WR, 9.0, 3, 'Y', seg=32)
        H.cyl((x, yo - s * 4.5, WZ), WR - 0.4, 1.6, 7, 'Y', seg=32)                       # the gap between the pair
        H.cyl((x, yo + s * 0.2, WZ), WR - 0.9, 1.0, BRIGHT, 'Y', seg=32)
        H.cyl((x, yo + s * 0.45, WZ), WR - 1.8, 1.0, WHEEL, 'Y', seg=28)
        for k in range(6):
            a = k * math.pi / 3 + 0.3
            H.cyl((x + 3.2 * math.cos(a), yo + s * 0.98, WZ + 3.2 * math.sin(a)), 0.75, 0.12, BLK, 'Y', seg=10)
        H.cyl((x, yo + s * 0.95, WZ), 2.1, 1.0, BRIGHT, 'Y', seg=20); H.cyl((x, yo + s * 1.45, WZ), 0.8, 0.5, DK, 'Y', seg=12)
    for (x, z, r) in ENDS:   # sprocket and idler: toothed dark discs with a bright hub
        H.cyl((x, yo - s * 4.5, z), r, 9.0, WHEEL, 'Y', seg=24)
        for k in range(10):
            a = k * math.pi / 5
            for dy in (-2.5, 2.5):
                H.box((x + (r + 0.35) * math.cos(a), yo - s * 4.5 + dy, z + (r + 0.35) * math.sin(a)), (1.2, 2.6, 1.2), 4, ry=-a)
        H.cyl((x, yo + s * 0.2, z), r - 1.0, 0.8, BRIGHT, 'Y', seg=24); H.cyl((x, yo + s * 0.7, z), 1.7, 0.8, DK, 'Y', seg=16)
hull = H.finish(0.7)

# ---- The emblem: a gold-edged red Soviet star (the Heavy Tank's drawing, made here) ------------------------------------
def emblem_image():
    w = h = 96
    img = bpy.data.images.new('emblem_mm', w, h, alpha=True); px = [0.0] * (w * h * 4)
    def star(k):
        return [(math.cos(math.pi / 2 + i * math.pi / 5) * (k if i % 2 == 0 else k * 0.4), math.sin(math.pi / 2 + i * math.pi / 5) * (k if i % 2 == 0 else k * 0.4)) for i in range(10)]
    def inside(P, u, v):
        ins = False; j = len(P) - 1
        for i in range(len(P)):
            (xi, yi), (xj, yj) = P[i], P[j]
            if (yi > v) != (yj > v) and u < (xj - xi) * (v - yi) / (yj - yi) + xi: ins = not ins
            j = i
        return ins
    outer, inner = star(0.95), star(0.62)
    for y in range(h):
        for x in range(w):
            u, v = (x + 0.5 - w / 2) / (h / 2), (y + 0.5 - h / 2) / (h / 2) + 0.06
            i = (y * w + x) * 4
            if inside(inner, u, v): px[i:i + 4] = [0.62, 0.035, 0.02, 1.0]
            elif inside(outer, u, v): px[i:i + 4] = [0.95, 0.66, 0.06, 1.0]
    img.pixels = px
    return img
EMB = emblem_image()
em = bpy.data.materials.new('emblem_mm'); em.use_nodes = True; nt = em.node_tree
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = EMB; tex.interpolation = 'Linear'
bs = nt.nodes['Principled BSDF']; emx = nt.nodes.new('ShaderNodeMix'); emx.data_type = 'RGBA'
emx.inputs['A'].default_value = (*TEAM_RGB, 1)
nt.links.new(tex.outputs['Alpha'], emx.inputs['Factor']); nt.links.new(tex.outputs['Color'], emx.inputs['B']); nt.links.new(emx.outputs['Result'], bs.inputs['Base Color'])
bs.inputs['Roughness'].default_value = 0.4; bs.inputs['Metallic'].default_value = 0.15
gl = nt.nodes.new('ShaderNodeMix'); gl.data_type = 'RGBA'; gl.inputs['A'].default_value = (0, 0, 0, 1)
nt.links.new(tex.outputs['Alpha'], gl.inputs['Factor']); nt.links.new(tex.outputs['Color'], gl.inputs['B'])
nt.links.new(gl.outputs['Result'], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 0.35
def emblem(name, loc, rot, size):
    bpy.ops.mesh.primitive_plane_add(size=1)
    p = bpy.context.active_object; p.name = name; p.scale = (size, size, 1); p.location = loc; p.rotation_euler = rot
    p.data.materials.append(em); return p

# ---- Turret (design units about its pivot, the foot at z 0; +x forward): one broad, flat, angular tier -------------------
T = Part('turret'); ROOF = 44.0 - TZ                        # 13.2: the roof at 44 design units above the ground
base = [(-25.0, 22.0), (-22.0, 28.0), (13.0, 28.0), (23.0, 20.0), (27.0, 13.0)]
foot = [(x * 0.97, y - 1.2) for (x, y) in base]
roof = [(-22.5, 18.0), (-19.5, 23.0), (9.0, 23.0), (18.0, 16.5), (21.5, 10.5)]
TUR2 = 'turret' in REV2
SHZ = ROOF - 2.4                                            # (Revision 2: a steeper wall up to a shoulder, then a chamfer in to the roof)
shoulder = [(b[0] + (r[0] - b[0]) * 0.45, b[1] + (r[1] - b[1]) * 0.45) for b, r in zip(base, roof)]
rings = ((foot, 0), (base, 1.6), (base, 3.6), (shoulder, SHZ), (roof, ROOF)) if TUR2 else ((foot, 0), (base, 1.6), (base, 3.6), (roof, ROOF))
T.hull([(x, s * y, z) for s in (1, -1) for (ring_, z) in rings for (x, y) in ring_], 0)
def out(p, k=0.7):
    x, y, z = p; d = math.hypot(x, y); return (x + x / d * k, y + y / d * k, z)
lerp = lambda a, b, t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
for s in (1, -1):
    # Red cheek armour on the sloped front corners, full height.
    ck = [(x, s * y, z) for (x, y) in base[2:] for z in (1.8, 3.6)] + [(x, s * y, ROOF - 0.4) for (x, y) in roof[2:]]
    if TUR2: ck += [(x, s * y, SHZ) for (x, y) in shoulder[2:]]
    T.hull(ck + [out(p, 0.8) for p in ck], TEAM_IDX)
    # The pod shelf: an armoured ledge growing out of the turret's lower wall that the pod sits on (part of the turret).
    if 'pods' in REV2:   # Revision 2: a heavier mount: the ledge out under the pod's outer edge, two gussets on its face
        T.hull([(x, s * y, z) for (x, y, z) in [(-21.0, 22.0, 0.2), (9.0, 22.0, 0.2), (-21.0, 40.5, 1.2), (9.0, 40.5, 1.2),
                                                 (-21.0, 22.0, 4.2), (9.0, 22.0, 4.2), (-20.5, 41.5, 3.0), (8.5, 41.5, 3.0), (-20.5, 41.5, 4.2), (8.5, 41.5, 4.2)]], 0)
        for gx in (-14.0, 3.0): T.hull([(x, s * y, z) for x in (gx - 1.6, gx + 1.6) for (y, z) in [(40.5, 1.0), (42.6, 2.2), (42.6, 4.0), (40.5, 4.0)]], 0)
        T.box((-6.0, s * 41.7, 2.0), (12.0, 0.6, 1.2), DK)
    else:
        T.hull([(x, s * y, z) for (x, y, z) in [(-21.0, 22.0, 0.4), (9.0, 22.0, 0.4), (-21.0, 37.0, 1.6), (9.0, 37.0, 1.6),
                                                 (-21.0, 22.0, 4.2), (9.0, 22.0, 4.2), (-20.0, 37.0, 4.2), (8.0, 37.0, 4.2)]], 0)
        T.box((-6.0, s * 37.4, 2.6), (24.0, 0.9, 2.0), DK)
# Roof: a raised plate, a low commander's cupola, a loader's hatch, a vent, one short antenna.
if TUR2:
    # Revision 2: a shallow raised central armour section (2 design units, chamfered all round) with the cupola set into its
    # rear-left corner (lower and integrated), the loader's hatch and the vent on it.
    RS = 2.0
    rlo = [(-19.0, 10.5), (-16.5, 13.4), (6.0, 13.4), (12.5, 8.2), (14.5, 4.5)]
    rhi = [(-17.4, 9.0), (-15.2, 11.6), (5.0, 11.6), (10.6, 7.0), (12.4, 3.6)]
    T.hull([(x, s * y, z) for s in (1, -1) for (ring_, z) in ((rlo, ROOF - 0.3), (rlo, ROOF + 0.6), (rhi, ROOF + RS)) for (x, y) in ring_], 0)
    CX, CY, CZ = -8.5, 5.2, ROOF + RS
    T.cyl((CX, CY, CZ + 0.2), 5.6, 1.2, 0, 'Z', seg=36); T.cyl((CX, CY, CZ + 0.85), 4.4, 0.4, DK, 'Z', seg=36)
    T.cyl((CX, CY, CZ + 1.15), 4.0, 0.5, 0, 'Z', seg=36)
    for k in range(5):
        a = k * 2 * math.pi / 5 + 0.3
        T.box((CX + 5.3 * math.cos(a), CY + 5.3 * math.sin(a), CZ + 0.45), (1.0, 1.4, 0.8), GLASS, rz=a)
    T.cyl((-8.5, -6.0, CZ + 0.3), 3.0, 0.7, 0, 'Z', seg=28); T.cyl((-8.5, -6.0, CZ + 0.7), 2.0, 0.25, DK, 'Z', seg=24)
    T.box((4.0, 0, CZ + 0.3), (5.0, 7.0, 0.7), 0)
    for i in range(4): T.box((2.2 + i * 1.2, 0, CZ + 0.75), (0.45, 6.0, 0.3), DK)
else:
    T.box((-4.0, 0, ROOF + 0.35), (26.0, 24.0, 0.7), 0)
    T.cyl((-9.0, 7.5, ROOF + 0.9), 6.0, 1.8, 0, 'Z', seg=36); T.cyl((-9.0, 7.5, ROOF + 1.9), 4.6, 0.5, DK, 'Z', seg=36)
    T.cyl((-9.0, 7.5, ROOF + 2.25), 4.2, 0.6, 0, 'Z', seg=36)
    for k in range(5):
        a = k * 2 * math.pi / 5 + 0.3
        T.box((-9.0 + 5.8 * math.cos(a), 7.5 + 5.8 * math.sin(a), ROOF + 1.2), (1.1, 1.5, 1.0), GLASS, rz=a)
    T.cyl((-9.0, -8.0, ROOF + 0.6), 3.2, 1.0, 0, 'Z', seg=28); T.cyl((-9.0, -8.0, ROOF + 1.15), 2.2, 0.3, DK, 'Z', seg=24)
    T.box((5.0, 0, ROOF + 0.9), (6.0, 8.0, 1.2), 0)
    for i in range(4): T.box((3.0 + i * 1.4, 0, ROOF + 1.6), (0.5, 6.8, 0.4), DK)
T.box((-20.0, -12.5, ROOF + 0.9), (3.0, 3.0, 1.8), DK); T.cyl((-20.0, -12.5, ROOF + 5.0), 0.45, 7.0, BRIGHT, 'Z', seg=8)   # short antenna
# The rear bustle: a stowage box across the back.
if 'rear' in REV2:   # Revision 2: one red armour block on the rear face (the turret's team colour from behind), deeper and taller
    T.hull([(x, y, z) for y in (-14.0, 14.0) for (x, z) in [(-24.0, 1.4), (-28.2, 1.4), (-28.2, 8.6), (-27.0, 10.4), (-24.0, 10.4)]], TEAM_IDX)
    for yc in (-8.0, 8.0): T.box((-28.5, yc, 5.4), (0.6, 4.4, 1.0), DK)
else:
    T.box((-26.2, 0, 6.0), (3.0, 26.0, 6.4), 0)
    for yc in (-8.0, 0.0, 8.0): T.box((-27.9, yc, 6.0), (0.4, 5.6, 1.0), DK)
# Two separate mantlets, one per gun, a dark slot between them; each gun leaves its own mantlet's front face.
GY, GZ, MX = 10.0, 7.0, 33.0                                    # the guns' y, their height on the turret, the mantlets' face
T.box((27.6, 0, 6.6), (2.6, 8.0, 9.6), BLK)
for s in (1, -1):
    T.hull([(x, s * y, z) for (x, z) in [(25.0, 1.2), (MX - 1.0, 1.8), (MX, 3.2), (MX, 11.0), (MX - 1.2, 12.4), (25.0, 12.6)] for y in (GY - 5.6, GY + 5.6)], 0)
    T.box((MX - 3.5, s * GY, 12.8), (5.0, 9.0, 0.8), 0)                         # a cap strap
    T.cyl((MX + 1.4, s * GY, GZ), 5.4, 2.8, 0, 'X', seg=36)                      # the sleeve ring
    T.cyl((MX + 2.9, s * GY, GZ), 4.6, 0.4, DK, 'X', seg=36)
    if TUR2:   # Revision 2: a heavy guard block flanking each mantlet's outer side, its front and top chamfered
        T.hull([(x, s * y, z) for y in (GY + 5.6, GY + 9.2) for (x, z) in [(22.0, 0.6), (30.0, 0.6), (31.6, 2.4), (31.6, 9.6), (29.4, 12.4), (22.0, 12.6)]], 0)
if TUR2:   # ... and a brow across the top of both mantlets, chamfered down at the front
    T.hull([(x, y, z) for y in (-(GY + 9.2), GY + 9.2) for (x, z) in [(22.0, 12.2), (29.2, 12.2), (31.0, 12.8), (29.6, 14.0), (22.0, 14.0)]], 0)
# The missile pods (integral: built into the turret part, on the shelves): grey armoured boxes, a red outer armour plate with
# the star, a front face of six tubes with dark steel warheads and bright tips. Fronts at x 10: well behind the mantlets.
PX0, PX1, PY0, PY1, PZ0, PZ1 = -18.0, 10.0, 24.0, 44.0, 3.8, 19.0
POD2 = 'pods' in REV2
PC = 3.6                                                     # (Revision 2: the housing's heavy upper chamfers)
for s in (1, -1):
    if POD2:
        # Revision 2: an armoured launcher, not a box: both upper edges and the back's top edge heavily chamfered, a thick
        # armoured rim standing proud round a recessed launch face, a thicker red outer plate, access hatches at the back.
        T.hull([(x, s * y, z) for (x, y, z) in [(PX0, PY0, PZ0), (PX1, PY0, PZ0), (PX0, PY1, PZ0), (PX1, PY1, PZ0),
                                                 (PX0, PY0, PZ1 - PC), (PX1, PY0, PZ1 - PC), (PX0, PY1, PZ1 - PC), (PX1, PY1, PZ1 - PC),
                                                 (PX0 + 2.0, PY0 + PC, PZ1), (PX1, PY0 + PC, PZ1), (PX0 + 2.0, PY1 - PC, PZ1), (PX1, PY1 - PC, PZ1)]], 0)
        T.hull([(x, s * y, z) for (x, y, z) in [(PX0 + 1.5, PY1 - 0.2, PZ0 + 0.5), (PX1 - 2.0, PY1 - 0.2, PZ0 + 0.5), (PX0 + 1.5, PY1 - 0.2, PZ1 - PC - 0.3), (PX1 - 2.0, PY1 - 0.2, PZ1 - PC - 0.3),
                                                 (PX0 + 2.2, PY1 + 1.5, PZ0 + 1.0), (PX1 - 2.7, PY1 + 1.5, PZ0 + 1.0), (PX0 + 2.2, PY1 + 1.5, PZ1 - PC - 0.8), (PX1 - 2.7, PY1 + 1.5, PZ1 - PC - 0.8)]], TEAM_IDX)   # (face 23.1 x 9.8: Revision 1's 23 x 11.2 as far as the chamfer allows)   # thick red outer plate
        T.box(((PX0 + PX1) / 2, s * ((PY0 + PY1) / 2), PZ1 + 0.3), (PX1 - PX0 - 10.0, PY1 - PY0 - 2 * PC - 2.0, 0.6), 0)      # top hatch plate
        # The rim: standing 3 units proud of the face, following the chamfered outline.
        RX = PX1 + 1.5; RL = 3.0
        T.box((RX, s * ((PY0 + PY1) / 2), PZ0 + 0.8), (RL, PY1 - PY0, 1.6), 0)                                              # bottom
        for yy in (PY0 + 1.0, PY1 - 1.0): T.box((RX, s * yy, (PZ0 + PZ1 - PC) / 2), (RL, 2.0, PZ1 - PC - PZ0), 0)            # sides
        T.box((RX, s * ((PY0 + PY1) / 2), PZ1 - 1.0), (RL, PY1 - PY0 - 2 * PC, 2.0), 0)                                     # top
        for (yy, a) in ((PY0 + PC / 2, -1), (PY1 - PC / 2, 1)):                                                               # the chamfer corners
            T.box((RX, s * (yy - a * 0.7), PZ1 - PC / 2 - 0.7), (RL, 2.0, PC * 1.414 + 0.6), 0, rx=s * a * math.pi / 4)
        T.box((PX1 + 0.2, s * ((PY0 + PY1) / 2), (PZ0 + PZ1) / 2), (0.4, PY1 - PY0 - 2.0, PZ1 - PZ0 - 2.0), DK)                # the recessed face
        for yy in (PY0 + 6.0, PY1 - 6.0):                                                                                     # rear access hatches
            T.box((PX0 - 0.45, s * yy, (PZ0 + PZ1 - PC) / 2), (0.9, 7.0, PZ1 - PC - PZ0 - 3.0), 0)
            T.box((PX0 - 1.0, s * yy, PZ1 - PC - 1.6), (0.6, 5.0, 0.8), DK)                                                    # hinge bar
        TX0 = PX1 + 0.4
    else:
        T.hull([(x, s * y, z) for (x, y, z) in [(PX0, PY0, PZ0), (PX1, PY0, PZ0), (PX0, PY1, PZ0), (PX1, PY1, PZ0),
                                                 (PX0, PY0, PZ1 - 1.6), (PX1, PY0, PZ1 - 1.6), (PX0 + 1.5, PY0 + 1.6, PZ1), (PX1 - 1.5, PY0 + 1.6, PZ1),
                                                 (PX0 + 1.5, PY1 - 1.6, PZ1), (PX1 - 1.5, PY1 - 1.6, PZ1), (PX0, PY1, PZ1 - 1.6), (PX1, PY1, PZ1 - 1.6)]], 0)
        T.box(((PX0 + PX1) / 2 - 1.0, s * (PY1 + 0.5), (PZ0 + PZ1) / 2), (PX1 - PX0 - 5.0, 1.0, PZ1 - PZ0 - 4.0), TEAM_IDX)   # red outer plate
        T.box(((PX0 + PX1) / 2 - 1.0, s * ((PY0 + PY1) / 2), PZ1 + 0.4), (PX1 - PX0 - 8.0, PY1 - PY0 - 8.0, 0.8), 0)        # top hatch plate
        T.box((PX0 - 0.5, s * ((PY0 + PY1) / 2), (PZ0 + PZ1) / 2), (1.0, PY1 - PY0 - 5.0, PZ1 - PZ0 - 5.0), DK)            # rear access panel
        T.box((PX1 + 0.4, s * ((PY0 + PY1) / 2), (PZ0 + PZ1) / 2), (0.8, PY1 - PY0 - 1.4, PZ1 - PZ0 - 1.4), 0)              # front frame
        TX0 = PX1
    for yy in (28.8, 34.0, 39.2):
        for zz in ((7.6, 13.8) if POD2 else (8.0, 14.6)):
            T.cyl((TX0 + 0.5, s * yy, zz), 2.35, 1.4, BLK, 'X', seg=24)                                  # the tube's mouth
            T.cyl((TX0 + 0.9, s * yy, zz), 1.75, 1.2, DK, 'X', seg=24)                                    # dark steel warhead
            T.cyl((TX0 + 2.0, s * yy, zz), 1.75, 1.2, BRIGHT, 'X', seg=24, r2=0.35)                        # bright neutral tip
turret = T.finish(0.6)
EMBLEMS_T = [emblem('star_pod%d' % s, (-4.25, s * (PY1 + 1.56), (PZ0 + PZ1 - PC) / 2 + 0.3), (math.pi / 2, 0, math.pi if s > 0 else 0), 9.4) if POD2 else
             emblem('star_pod%d' % s, (-5.0, s * (PY1 + 1.06), (PZ0 + PZ1) / 2), (math.pi / 2, 0, math.pi if s > 0 else 0), 9.6) for s in (1, -1)]

# ---- Two independent cannons (design units from their root at the mantlet; +x along the gun) ---------------------------
GL_ = 54.0                                                     # root to muzzle: the tips 88 units (22 game px) ahead at facing 0
def gun(y):
    B = Part('gun%+d' % int(y))
    B.cyl((5.0, y, 0), 4.5, 10.0, GUN, 'X', seg=40)            # thick root section
    B.cyl((10.3, y, 0), 4.7, 0.8, DK, 'X', seg=40)              # its collar
    B.cyl(((10.6 + GL_ - 8.0) / 2, y, 0), 4.0, GL_ - 18.6, GUN, 'X', seg=40)   # the tube
    B.cyl((28.0, y, 0), 4.6, 6.0, GUN, 'X', seg=40)             # bore evacuator
    for x in (25.0, 31.0): B.cyl((x, y, 0), 4.7, 0.5, DK, 'X', seg=40)
    B.hull([(x, y + dy, dz) for x in (GL_ - 8.0, GL_) for (dy, dz) in [(-4.6, -3.2), (4.6, -3.2), (4.6, 3.2), (-4.6, 3.2), (-3.4, -4.4), (3.4, -4.4), (3.4, 4.4), (-3.4, 4.4)]], GUN)   # blocky muzzle brake
    for x in (GL_ - 5.6, GL_ - 2.6): B.box((x, y, 0), (1.4, 9.6, 2.4), BLK)   # ports through it
    B.cyl((GL_ + 0.1, y, 0), 2.2, 0.3, BLK, 'X', seg=20)       # bore
    return B.finish(0.3)
guns = [gun(GY), gun(-GY)]

# ---- Assembly -----------------------------------------------------------------------------------------------------------
RH.rig([hull], [turret] + EMBLEMS_T, guns, turret_at=(TX, 0, TZ), gun_at=(MX + 3.1, 0, GZ))
TWIN = []
for g, y in zip(guns, (GY, -GY)):   # each gun on its own pivot (recoil along itself, independently: Gate 4)
    e = bpy.data.objects.new('gunpivot%+d' % int(y), None); sc.collection.objects.link(e); e.parent = RH.broot
    g.parent = e; TWIN.append(dict(pivot=e, y=y))
RH.PARTS['barrel'] = [guns[1]]; RH.PARTS['barrel2'] = [guns[0]]   # (as the Heavy Tank: right gun 'barrel', left 'barrel2')
RH.ST['gunshadow'] = 0.26
if os.environ.get('MM_RECOIL'):   # a check: MM_RECOIL=<side +1 left / -1 right>,<design units> slides one gun back
    sd, k = (float(v) for v in os.environ['MM_RECOIL'].split(','))
    for t in TWIN: t['pivot'].location = (-k if (t['y'] > 0) == (sd > 0) else 0.0, 0, 0)
# Team colour: index 2 and the star's red are team colour; the star's gold edge is not (as the Heavy Tank, htank_hd.py).
def emblem_image_mask():
    w, h = EMB.size; px = list(EMB.pixels); out = [0.0] * (w * h * 4)
    for i in range(0, len(px), 4):
        gold = px[i + 3] > 0.5 and px[i + 1] > 0.3
        v = 0.0 if gold else 1.0; out[i:i + 4] = [v, v, v, 1.0]
    im = bpy.data.images.new('emblem_mm_mask', w, h, alpha=True); im.pixels = out; return im
def emblem_mask(m):
    if m is not em: return None
    if not hasattr(emblem_mask, 'mat'):
        mm = bpy.data.materials.new('emblem_mm_maskmat'); mm.use_nodes = True; nt_ = mm.node_tree; N_ = nt_.nodes; N_.remove(N_['Principled BSDF'])
        tx = N_.new('ShaderNodeTexImage'); tx.image = emblem_image_mask(); tx.interpolation = 'Linear'
        e_ = N_.new('ShaderNodeEmission'); nt_.links.new(tx.outputs['Color'], e_.inputs['Color']); nt_.links.new(e_.outputs[0], N_['Material Output'].inputs['Surface'])
        emblem_mask.mat = mm
    return emblem_mask.mat
RH.run([('dir0_e', 0.0), ('dir5_nw', 5 * math.pi / 4), ('dir3_sw', 3 * math.pi / 4), ('dir1_se', math.pi / 4)] if RH.MODE == 'concept' else [],
       prod=dict(n=32, zc=4.0, team_index=TEAM_IDX, glow_index=6, emblem_team=emblem_mask))
