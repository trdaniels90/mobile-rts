"""Allied Medium Tank: an original polygon model built in Blender from approved_concept.png (voxels/mtank/), rendered
offline into the game's sprites. Pilot of the offline 3D pipeline (docs/NOTES.md, "Offline 3D vehicles").

  python3 -I tools/blender/mtank.py <out_dir> preview        8 directions and the concept's view (whole tank + shadow)
  python3 -I tools/blender/mtank.py <out_dir> concept        only the concept's view (look tuning)
  add --hi for 3x the game sprite's resolution (close-ups); MT_STYLE=A|B|C picks the look (see STYLES)
Needs `pip install bpy pillow` (Blender 5.x as a Python module); Cycles on the CPU.

Scale: one Blender unit = one game (world) pixel. The model is designed in "design units" (the hull 96 long) under a root
scaled 0.25, so the hull is 24 game px long, the Medium Tank's size in data.js.
Camera: the game's (voxel.js VIEW): orthographic, the world turned 45 degrees and seen from 30 degrees up (V12 Phase 1C; was 33.4); a world point
(x, y, z) shows at (x c - y s, (x s + y c) sin(33.4) - z cos(33.4)). Game y runs south (down the screen); Blender y = -game y.
Facing a (game radians, 0 east, clockwise on screen) is a rotation of -a about Blender z. The picture's centre is the
unit's ground position.
The concept's view: its long hull edges (slope -0.35 on the picture) match facing 1.78 at the game's camera. The concept is
drawn as if from about 24 degrees up (its front edge, slope 0.47, is flatter than the game's camera can show: 0.85 at that
facing), so the front always looks steeper here than in the painting; the game camera is kept (revision 3 notes).

Revision 3 (owner, 2026-11-29): match the concept, studio lighting fixed in world space (key upper left, soft front fill,
controlled ambient, rim from behind), stylised shading (edge highlights toward the key light, panel-to-panel variation,
visible mottling and grain at game size, baked occlusion) and three looks to choose from:
  A  metallic military miniature (reflective silver, studio reflections, restrained finishing)
  B  classic pre-rendered RTS sprite (bright readable faces, crisp edge highlights, dark seams)
  C  higher contrast, hand-finished (strong edge paint, deeper recesses, visible grain, punchier blue)
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *            # the Red Horizon vehicle art template: camera, light, materials, shadow, finishing
from rh_vehicle import STYLES, ST   # (explicit, for readers)
import rh_vehicle as RH
from mathutils import Vector, Matrix
import bpy

CONCEPT_FACE = float(os.environ.get('MT_FACE', 1.78))                      # the concept's hull facing at the game's camera (measured, see above)
CONCEPT_TURRET = float(os.environ.get('MT_TFACE', 1.92))                    # its turret and barrel (the barrel's slope, -0.26, gives 1.92)

# ---- Hull (design units: x -48..50 forward, y -29.6..29.6 with +y the tank's left, z up) -------------------------------
# Revision 5: long, low and muscular. A lower deck; heavy side armour (sponsons) running the whole length and reaching
# down over the upper third of the road wheels; the cobalt front fenders and rear corner blocks are the ends of that same
# armour (one cross-section, so they read as part of the hull); one big glacis in front of the turret.
H = Part('hull'); W2 = 28.0; DECK = 26.5; SIDE = 23.0; SKIRT = 11.5
GX0, GZ0, GX1, GZ1 = 15.0, DECK, 44.0, 13.0                # glacis from the deck's front edge to the nose
GANG = math.atan2(GZ0 - GZ1, GX1 - GX0)                    # its slope (about 25 degrees)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(-47, 21.5, 9), (-47, 28.2, SIDE), (-46, 24.5, DECK), (GX0, 24.5, DECK), (22, 28.2, SIDE), (GX1, 20, GZ1), (47, 18, 10),
         (45, 18, 5), (-45, 18, 5)]], 0)
H.box((0, 0, 9.5), (90, 37, 9), 1)                                               # dark belly between the tracks (deep shadow under the armour)
def sponson(x0, x1, mi):
    """The side armour between x0 and x1: a long profile (flat top at SIDE, sloping down at the front to the fender's
    nose), a chamfered top outer edge, the bottom at SKIRT; clipped to [x0, x1] so its pieces join flush."""
    prof = [(-48, SKIRT), (-48, SIDE), (30, SIDE), (50.5, 17.5), (50.5, 12.5), (47, SKIRT)]
    def zt(x):   # top of the profile at x
        return SIDE if x <= 30 else SIDE + (x - 30) * (17.5 - SIDE) / 20.5
    xs = sorted({x0, x1} | {x for x, _ in prof if x0 < x < x1})
    for sgn in (1, -1):
        pts = []
        for x in xs:
            zb = SKIRT if x <= 47 else SKIRT + (x - 47) * 2.5 / 3.5
            zt_ = zt(x)
            pts += [(x, sgn * 21.5, zb), (x, sgn * 29.6, zb), (x, sgn * 29.6, zt_ - 1.6), (x, sgn * 28.0, zt_), (x, sgn * 21.5, zt_)]
        H.hull(pts, mi)
sponson(-48, -37, TEAM_IDX); sponson(-37, 33, 0); sponson(33, 50.5, TEAM_IDX)
GF = slope_frame(GX0, GZ0, GANG)                            # (on the glacis: local x down it, z out of it)
GL = math.hypot(GX1 - GX0, GZ0 - GZ1)
def grille(F, cx, cy, lx, ly, z=0.0, slat=0):
    """A recessed vent: a dark well under a thick raised armour frame, thin light slats set low in it."""
    H.box((cx, cy, z + 0.3), (lx, ly, 0.4), 7, F=F)
    for dx in (-lx / 2, lx / 2): H.box((cx + dx, cy, z + 1.4), (2.0, ly + 2.0, 2.6), 0, F=F)
    for dy in (-ly / 2, ly / 2): H.box((cx, cy + dy, z + 1.4), (lx + 2.0, 2.0, 2.6), 0, F=F)
    n = max(3, int(lx / 1.7))
    for i in range(n): H.box((cx - lx / 2 + (i + 0.5) * lx / n, cy, z + 0.75), (0.5, ly - 0.1, 0.8), 1, ry=math.radians(30), F=F)   # (dark slats, low in the well)
# Raised glacis panels (two slabs either side of a centre seam) with the front vent between them; headlights at its sides.
for yc in (-7.6, 7.6): H.box((GL * 0.5, yc, 0.9), (GL * 0.84, 14.2, 2.0), 0, F=GF)      # thick raised glacis plates
H.box((GL * 0.95, 0, 0.6), (GL * 0.12, 30, 1.6), 0, F=GF)                                  # a heavy nose plate across the front
grille(GF, GL * 0.36, 0, 9, 14, 1.5)
for s in (1, -1):
    LF = GF @ Matrix.Translation((GL * 0.66, s * 16.0, 0)) @ Matrix.Rotation(-GANG, 4, 'Y')   # (level again, on the plate)
    H.box((0, 0, 1.5), (4.4, 4.4, 3.4), 1, F=LF)                                    # lamp housing set in the plate
    H.box((1.9, 0, 2.2), (1.2, 3.4, 2.6), 6, ry=math.radians(-40), F=LF)             # its warm lens, tilted up toward the camera
for s in (1, -1):
    # Raised side panels on the armour and the emblem's cobalt plate.
    for x0, x1 in [(-36, -28.5), (6.5, 17.5), (18.5, 29)]:                            # thick raised side plates
        H.box(((x0 + x1) / 2, s * 30.3, (SKIRT + SIDE) / 2 - 0.3), (x1 - x0, 1.6, SIDE - SKIRT - 3.0), 0)
    H.hull([(x, s * y, z) for y in (29.0, 31.0) for (x, z) in [(-27.5, SKIRT + 0.7), (2.4, SKIRT + 0.7), (5.2, SIDE - 1.2), (-24.7, SIDE - 1.2)]], TEAM_IDX)
    for x0, x1 in [(-27, -14), (6, 13)]:                                                 # raised deck plates beside the turret ring
        H.box(((x0 + x1) / 2, s * 21.5, DECK + 0.7), (x1 - x0, 5.2, 1.4), 0)
# Rear deck: raised armour panels with deep vents between them.
for y0, y1 in [(-23, -19), (-3, 3), (19, 23)]:
    H.box((-35.5, (y0 + y1) / 2, DECK + 0.7), (19, y1 - y0, 1.4), 0)
TOP = Matrix.Translation((0, 0, DECK))
grille(TOP, -35.5, -11, 16, 14, 0.2); grille(TOP, -35.5, 11, 16, 14, 0.2); grille(TOP, -22, 15, 6, 8, 0.2); grille(TOP, -22, -15, 6, 8, 0.2)
for s in (1, -1): H.box((-47.8, s * 12, 17.5), (1.8, 7, 4.4), 1); H.box((-48.6, s * 12, 17.5), (0.4, 4.4, 1.8), 7)   # exhausts
# Running gear, set in under the armour: heavy dark steel links round seven big road wheels (the end ones carry the track).
WR, WX = 6.4, [-37.2 + i * 12.4 for i in range(7)]
TR, TZ, TX0, TX1 = WR + 1.4, WR + 1.4, WX[0], WX[-1]
per = 2 * (TX1 - TX0) + 2 * math.pi * TR
nlinks = int(per / 2.6)
for s in (1, -1):
    yc = s * 21.4
    for i in range(nlinks):
        u = i * per / nlinks
        if u < TX1 - TX0: x, z, a = TX0 + u, TZ - TR, 0.0
        elif u < TX1 - TX0 + math.pi * TR: t = (u - (TX1 - TX0)) / TR; x, z, a = TX1 + TR * math.sin(t), TZ - TR * math.cos(t), t
        elif u < 2 * (TX1 - TX0) + math.pi * TR: x, z, a = TX1 - (u - (TX1 - TX0) - math.pi * TR), TZ + TR, math.pi
        else: t = (u - 2 * (TX1 - TX0) - math.pi * TR) / TR; x, z, a = TX0 - TR * math.sin(t), TZ + TR * math.cos(t), math.pi + t
        H.box((x, yc, z), (2.55, 11.0, 2.8), 4, ry=-a)
        nrm = Vector((-math.sin(-a), 0, -math.cos(-a)))   # (outward from the loop)
        H.box((x + nrm.x * 1.45, yc, z + nrm.z * 1.45), (0.8, 8.0, 0.5), 10, ry=-a)
    yo = s * 26.8                                         # (the wheels' outer face, 2.8 inside the armour's face)
    for x in WX:   # thick dark tyre, bright outer rim, dark dished ring, bright raised hub with a dark cap
        H.cyl((x, yo - s * 2.6, TZ), WR, 5.2, 3, 'Y', seg=32)
        H.cyl((x, yo + s * 0.2, TZ), WR - 0.9, 1.0, 9, 'Y', seg=32)                      # bright rim band (its outer ring shows)
        H.cyl((x, yo + s * 0.45, TZ), WR - 1.9, 1.0, WHEEL, 'Y', seg=28)                 # dark heavy wheel disc
        for k in range(6):                                                               # six lightening holes and six hub bolts
            a = k * math.pi / 3 + 0.3
            H.cyl((x + 3.25 * math.cos(a), yo + s * 0.98, TZ + 3.25 * math.sin(a)), 0.8, 0.12, 7, 'Y', seg=10)
        H.cyl((x, yo + s * 0.95, TZ), 2.3, 1.0, 9, 'Y', seg=20); H.cyl((x, yo + s * 1.5, TZ), 0.9, 0.5, 1, 'Y', seg=12)   # bright hub, dark cap
        for k in range(6):
            a = k * math.pi / 3
            H.cyl((x + 1.55 * math.cos(a), yo + s * 1.5, TZ + 1.55 * math.sin(a)), 0.3, 0.3, 1, 'Y', seg=6)
hull = H.finish(0.7)

# The emblem: a white winged star (an image made here, original) filling the cobalt plates on both sides.
def emblem_image():
    w, h = 200, 60
    img = bpy.data.images.new('emblem', w, h, alpha=True); px = [0.0] * (w * h * 4)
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
            au = abs(u)
            wing = any(1.3 < au < x1 and v0 < v - (au - 1.3) * 0.12 < v0 + 0.22 for (x1, v0) in ((3.2, 0.32), (2.85, 0.0), (2.45, -0.32)))
            if in_star(u / 0.9, v / 0.9) or wing:
                i = (y * w + x) * 4; px[i:i + 4] = [0.92, 0.93, 0.95, 1.0]
    img.pixels = px
    return img
EMB = emblem_image()
em = bpy.data.materials.new('emblem'); em.use_nodes = True; nt = em.node_tree
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = EMB; tex.interpolation = 'Linear'
bs = nt.nodes['Principled BSDF']; emx = nt.nodes.new('ShaderNodeMix'); emx.data_type = 'RGBA'
emx.inputs['A'].default_value = (*TEAM_RGB, 1); emx.inputs['B'].default_value = (0.95, 0.96, 1.0, 1)
nt.links.new(tex.outputs['Alpha'], emx.inputs['Factor']); nt.links.new(emx.outputs['Result'], bs.inputs['Base Color'])
bs.inputs['Roughness'].default_value = 0.35; bs.inputs['Metallic'].default_value = 0.0
nt.links.new(emx.outputs['Result'], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 0.25   # (reads white)
EMBLEMS = []
for s in (1, -1):
    bpy.ops.mesh.primitive_plane_add(size=1)
    p = bpy.context.active_object; p.name = 'emblem%d' % s
    p.scale = (29, 8.9, 1); p.location = (-10.9, s * 31.06, (SKIRT + SIDE) / 2)
    p.rotation_euler = (math.pi / 2, 0, math.pi if s > 0 else 0)   # (facing out, the right way up)
    p.data.materials.append(em); EMBLEMS.append(p)

# ---- Turret (design units, about its pivot; +x forward): smaller and lower, sculpted in two sloped tiers -------------
T = Part('turret'); WALL, MID, ROOF = 3.8, 7.8, 11.2          # (revision 6: halfway between revisions 4 and 5, a bit taller)
base = [(-21, 12), (-18, 17.3), (7.5, 17.3), (17.5, 10.2), (21, 6.5)]
foot = [(x * 0.96, y - 0.9) for (x, y) in base]                                  # (an undercut foot: the wall flares out, then slopes in)
mid = [(-19.8, 10.6), (-17.2, 15.3), (-6, 15.6), (6.5, 15.3), (16.3, 9.0), (19.8, 5.6)]
roof = [(-17.5, 8.6), (-14.5, 12.4), (5, 12.4), (13.3, 7.0), (16, 4.4)]
T.hull([(x, s * y, z) for s in (1, -1) for (ring, z) in ((foot, 0), (base, 2.0), (base, WALL), (mid, MID), (roof, ROOF)) for (x, y) in ring], 0)
for sgn in (1, -1):   # faceted cheek plates: raised slabs on the front corners of the sloped tier
    T.hull([(x, sgn * y, z) for (x, y, z) in [(6.5, 15.9, MID - 0.2), (15.9, 9.6, MID - 0.2), (8.5, 17.4, WALL + 0.2), (17.9, 10.5, WALL + 0.2),
                                                (6.0, 15.0, MID - 0.6), (15.0, 8.8, MID - 0.6), (8.0, 16.4, WALL), (17.0, 9.8, WALL)]], 0)
T.box((0, 0, 0.5), (38, 29, 1.0), 1)                                            # the dark turret ring
# Raised block on the roof (low, chamfered, an inset lid), an oval hatch with a handle, a two-step dome, periscope.
T.hull([(x, y, z) for (x, y, z) in [(x, y, ROOF - 0.5) for x in (-12, 3) for y in (-5, 7.5)] + [(x, y, ROOF + 2.6) for x in (-12, 3) for y in (-5, 7.5)]
        + [(x, y, ROOF + 4.0) for x in (-10.8, 1.6) for y in (-3.8, 6.3)]], 0)                  # prominent raised block, chamfered top
T.box((-4.6, 1.25, ROOF + 4.1), (8.4, 6.0, 0.5), 0); T.box((-1.0, 1.25, ROOF + 4.5), (2.4, 3.2, 0.6), 1)   # its lid and a sight
OV = Matrix.Translation((7.5, -6.5, 0)) @ Matrix.Diagonal((1.0, 0.7, 1.0, 1)) @ Matrix.Translation((-7.5, 6.5, 0))
T.cyl((7.5, -6.5, ROOF + 0.4), 2.7, 0.9, 0, 'Z', seg=24, F=OV); T.cyl((7.5, -6.5, ROOF + 0.9), 1.9, 0.3, 7, 'Z', seg=24, F=OV)
T.box((7.5, -6.5, ROOF + 1.1), (2.8, 0.45, 0.45), 0)
T.cyl((7.0, 5.0, ROOF + 0.6), 2.0, 1.4, 0, 'Z', seg=20); T.cyl((7.0, 5.0, ROOF + 1.4), 1.4, 0.4, 0, 'Z', seg=20)
T.box((3.4, 1.25, ROOF + 2.0), (0.6, 6.0, 1.4), 8)
# Cobalt armour: the gun's collar (below), a plate along the far top edge and one at the rear.
T.hull([(x, y, z) for x in (-9, 4) for (y, z) in [(-9.5, ROOF - 0.5), (-9.5, ROOF + 1.8), (-12.8, ROOF + 1.8), (-15.8, ROOF - 3.0), (-13.0, ROOF - 3.0)]], TEAM_IDX)
T.hull([(x, y, z) for y in (-1, 14) for (x, z) in [(-21.6, ROOF - 5.0), (-21.6, ROOF + 0.4), (-19.2, ROOF + 2.2), (-8.5, ROOF + 2.2), (-8.5, ROOF - 0.5)]], TEAM_IDX)   # (enlarged)
# Mantlet: a cobalt armoured collar round the gun (an octagonal block set into the turret's nose, bevelled), a dark bore ring.
T.hull([(x, y * k, 5.8 + z * k) for x, k in ((13.5, 1.0), (23.5, 1.0), (25.8, 0.8)) for (y, z) in
        [(3.2, 5.3), (5.9, 2.6), (5.9, -2.6), (3.2, -5.0), (-3.2, -5.0), (-5.9, -2.6), (-5.9, 2.6), (-3.2, 5.3)]], TEAM_IDX)   # (revision 4's size)
T.cyl((26.0, 0, 5.8), 3.3, 0.8, 1, 'X')
# Turret grille (rear, far side), a vision slit on the near wall, the antenna at the rear far corner.
T.box((-14, -1.5, ROOF + 0.1), (4.4, 6.0, 0.4), 7)
for i in range(3): T.box((-15.4 + i * 1.4, -1.5, ROOF + 0.45), (0.5, 5.8, 0.5), 1)
for s in (1, -1): T.box((2, s * 17.35, 3.0), (4.5, 0.6, 1.1), 7)
# Antenna: a substantial base (a block, a drum and a collar), a thicker mast, a knob on top.
T.box((-14.5, -8.0, ROOF + 0.8), (4.4, 4.4, 2.4), 0); T.cyl((-14.5, -8.0, ROOF + 2.9), 1.8, 2.0, 1, 'Z', seg=16)
T.cyl((-14.5, -8.0, ROOF + 4.3), 1.2, 1.0, 9, 'Z', seg=12)
T.cyl((-14.5, -8.0, ROOF + 12), 0.72, 15, 9, 'Z', seg=10); T.cyl((-14.5, -8.0, ROOF + 19.8), 1.15, 1.6, 9, 'Z', seg=12)
turret = T.finish(0.65)

# ---- Barrel (design units, from its root at the collar; +x out along it) ---------------------------------------------
B = Part('barrel')
BL = 56.0                                                                           # (revision 6: longer, reaching well past the hull)
GR = 2.75                                                                           # (17% thicker than revision 5's 2.35)
B.cyl((BL / 2, 0, 0), GR, BL, GUN, 'X', seg=48)
B.cyl((1.5, 0, 0), GR + 0.6, 3, 1, 'X', seg=32)                                     # root sleeve
B.cyl((BL * 0.45, 0, 0), GR + 0.45, 6.5, TEAM_IDX, 'X', seg=40)                      # cobalt band (the concept's: about mid-barrel)
B.cyl((BL + 4.4, 0, 0), GR * 1.3, 10, GUN, 'X', seg=48)                              # muzzle brake: a drum 1.3 x the barrel, 3.6 x as long
B.cyl((BL - 0.4, 0, 0), GR * 1.3 + 0.2, 0.6, 1, 'X', seg=48); B.cyl((BL + 9.2, 0, 0), GR * 1.3 + 0.2, 0.6, 1, 'X', seg=48)   # its dark end rings
for x in (BL + 1.9, BL + 4.4, BL + 6.9): B.box((x, 0, 0), (1.5, GR * 2.8, GR * 0.85), 7)   # three big ports a side, right through
B.cyl((BL + 9.55, 0, 0), GR * 0.7, 0.2, 7, 'X', seg=16)
barrel = B.finish(0.35)


# ---- Assembly ---------------------------------------------------------------------------------------------------------
RH.rig([hull] + EMBLEMS, [turret], [barrel], turret_at=(-4, 0, DECK + 0.6), gun_at=(26.4, 0, 5.8))
# Production (tools/blender/pack.py packs the layers into the game's sheets): the emblem's cobalt is team colour too, its
# white star is not; turret pictures centred at the unit's turretZ (data.js size.tz 5) above the turret's pivot.
def emblem_mask(m):
    if m is not em: return None
    if not hasattr(emblem_mask, 'mat'):
        mm = bpy.data.materials.new('emblem_mask'); mm.use_nodes = True; nt = mm.node_tree; N = nt.nodes; N.remove(N['Principled BSDF'])
        tx = N.new('ShaderNodeTexImage'); tx.image = EMB; tx.interpolation = 'Linear'
        inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; nt.links.new(tx.outputs['Alpha'], inv.inputs[1])
        e = N.new('ShaderNodeEmission'); nt.links.new(inv.outputs[0], e.inputs['Color']); nt.links.new(e.outputs[0], N['Material Output'].inputs['Surface'])
        emblem_mask.mat = mm
    return emblem_mask.mat
RH.run([('concept_view', (CONCEPT_FACE, CONCEPT_TURRET))], prod=dict(n=32, zc=5.0, team_index=TEAM_IDX, glow_index=6, emblem_team=emblem_mask))
