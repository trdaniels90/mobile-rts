"""Soviet MiG Fighter, HUD portrait model (Phase 2.7, revision 2). Offline only: the game's MiG stays models.js jetModel (mig = true).

The game's design, detailed: a swing-wing fighter (a general nod to the Soviet variable-geometry interceptors of the 1970s, an
original Red Horizon design). Revision 2 (owner: "too cylindrical and narrow"): the body is no longer a tube. A wide, flat,
blended centre body in the side's red runs between two big angular raked intakes (a forward-raked top lip, a variable ramp
inside, splitter plates standing off the fuselage); a long pronounced nose cone with a sharp chine down each side of the
forward fuselage; a framed faceted canopy (a three-pane windscreen and a heavy-framed hood); sharp root extensions blending
the intakes' tops into the fixed gloves; shoulder-mounted swing wings swept back for speed, slats and flaps; big all-moving
tailplanes set low with anhedral; a raised spine into a tall swept fin with a long dorsal fillet, the ventral fin under the
tail; a big afterburner nozzle in bare heat-tinted metal, airbrake petals. Wings and tailplanes grey, the stars on the wings
(as the game draws them). Its weapons as data.js gives them: two air-to-air missiles on the glove pylons, two ground-attack
missiles under the intakes, the twin-barrel gun pack under the belly. Posed in level flight, gear up. About 124 design units long.
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit, dkit
from dkit import sloft, band, strut, tube, section, patch, seam_line, rivets, wing, wing_line, nozzle, missile_hd, canopy, surf
from mathutils import Vector, Matrix
import bpy

M = kit.setup('soviets')
def _add(name, *a, **k):
    RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1
# the airframe: the side's red, a touch more metallic and less blotchy than revision 1 (restrained weathering), a darker red for
# panels and the intakes' lower halves, the game's grey for the wings and tailplanes, a matte anti-glare, soot and heat metal
M.RED = _add('mig_red', (0.25, 0.026, 0.02), 0.32, 0.46, edge=ST['edge'] * 0.85, dark=ST['dark'], mottle=ST['mottle'] * 0.8, grain=ST['grain'],
             ao=ST['ao'], panel=0.12, grad=ST['grad'] * 0.8, wear=ST['wear'] * 0.4)
M.RED2 = _add('mig_red2', (0.12, 0.014, 0.011), 0.3, 0.5, edge=ST['edge'] * 0.8, dark=ST['dark'], mottle=ST['mottle'] * 0.9, grain=ST['grain'],
              ao=ST['ao'], panel=0.1, wear=ST['wear'] * 0.4)
M.WGR = _add('mig_grey', (0.135, 0.14, 0.148), ST['metal'] - 0.25, ST['rough'] + 0.12, edge=ST['edge'] * 0.85, dark=ST['dark'], mottle=ST['mottle'] * 0.85,
             grain=ST['grain'], ao=ST['ao'], panel=0.14, grad=ST['grad'], wear=ST['wear'] * 0.45)
M.WGR2 = _add('mig_grey2', (0.088, 0.093, 0.1), ST['metal'] - 0.2, ST['rough'] + 0.1, edge=ST['edge'] * 0.8, dark=ST['dark'], mottle=ST['mottle'] * 0.9,
              grain=ST['grain'], ao=ST['ao'], panel=0.12, wear=ST['wear'] * 0.4)
M.MATT = _add('mig_matt', (0.03, 0.028, 0.028), 0.1, 0.82, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 1.0, grain=ST['grain'], ao=ST['ao'])
M.SOOT = _add('mig_soot', (0.03, 0.022, 0.018), 0.35, 0.72, edge=ST['edge'] * 0.3, mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 2, ao=ST['ao'])
M.HEAT = _add('mig_heat', (0.12, 0.095, 0.08), 0.85, 0.38, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 1.4, grain=ST['grain'], ao=ST['ao'] * 0.8)
M.HEAT2 = _add('mig_heat2', (0.09, 0.07, 0.085), 0.85, 0.34, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 1.4, grain=ST['grain'], ao=ST['ao'] * 0.8)   # blued titanium
M.GRNL = _add('mig_greenl', (0.03, 0.6, 0.12), 0.0, 0.3, ao=0, emit=(0.05, 0.85, 0.2))
M.HELM = _add('mig_helmet', (0.24, 0.23, 0.2), 0.05, 0.45, edge=ST['edge'] * 0.4, ao=ST['ao'])
Z0 = 24.0
H = Part('hull')
T = lambda *a: Matrix.Translation(a)
SIDE = lambda sg, a0, a1: (a0, a1) if sg > 0 else (math.pi - a1, math.pi - a0)

# ---- the nose and forward fuselage: a long pronounced cone, the radome joint, then a section that flattens and widens ------
BODY = [(68.0, Z0 + 0.3, 0.25, 0.25, 0.25, 2.0), (63.0, Z0 + 0.5, 1.9, 1.9, 1.7, 2.0), (56.0, Z0 + 0.7, 3.2, 3.1, 2.9, 2.0), (49.0, Z0 + 0.9, 4.1, 3.9, 3.6, 2.1),
        (42.0, Z0 + 1.0, 5.0, 4.2, 4.0, 2.5), (34.0, Z0 + 0.9, 5.8, 4.2, 4.3, 3.0), (26.0, Z0 + 0.7, 6.3, 4.0, 4.4, 3.4), (16.0, Z0 + 0.6, 6.4, 3.8, 4.4, 3.6),
        (6.0, Z0 + 0.6, 6.2, 3.6, 4.2, 3.6)]
sloft(H, BODY, M.RED, n=48, sub=6)
patch(H, BODY, 48.0, 64.0, 0.0, 2 * math.pi, M.WGR2, grow=0.03, t=0.08, nx=12, na=44)                    # the radome (dielectric grey)
band(H, BODY, 48.0, 0.4, M.DK, grow=0.06, n=48)
for x in (42.0, 35.0): band(H, BODY, x, 0.28, M.DK, grow=0.04, n=48)
for ang in (0.32, math.pi - 0.32, -0.55, math.pi + 0.55): seam_line(H, M, BODY, 47.0, 30.0, ang, n=16)
for ang in (0.0, math.pi): rivets(H, M, BODY, 47.0, 31.0, ang + 0.18, 18)
patch(H, BODY, 37.6, 46.0, 0.95, math.pi - 0.95, M.MATT, grow=0.03, t=0.1, nx=6, na=6)                    # anti-glare
for sg in (1, -1):
    patch(H, BODY, 46.4, 41.6, *SIDE(sg, -0.15, 0.55), M.RED2, grow=0.04, t=0.12, nx=4, na=4)                # avionics door
    patch(H, BODY, 40.0, 35.0, *SIDE(sg, -0.85, -0.35), M.RED2, grow=0.04, t=0.12, nx=4, na=3)               # boarding step door
    for x in (44.0, 41.6, 39.2): H.box((x, sg * 3.9, Z0 - 2.7), (0.4, 0.12, 1.3), M.DK)                       # the "odd rods" (IFF) under the nose
    H.box((54.0, sg * 2.7, Z0 + 1.6), (1.0, 0.4, 0.2), M.DK, rx=sg * 0.5)                                    # angle-of-attack vane
    # the chine: a sharp edge down each side of the forward fuselage, from the radome joint into the splitter plate
    a0 = surf(BODY, 47.0, SIDE(sg, 0.05, 0.05)[0]); a1 = surf(BODY, 31.0, SIDE(sg, 0.05, 0.05)[0])
    H.hull([(a0.x, a0.y - sg * 0.6, a0.z + dz) for dz in (-0.5, 0.5)] + [(a0.x, a0.y + sg * 0.15, a0.z)] +
           [(a1.x, a1.y - sg * 0.6, a1.z + dz) for dz in (-0.7, 0.7)] + [(a1.x, a1.y + sg * 1.5, a1.z + dz) for dz in (-0.12, 0.12)], M.RED)
# the nose probe with its yaw/pitch vanes
strut(H, (66.0, 0, Z0 + 0.3), (73.5, 0, Z0 + 0.3), 0.16, M.STEEL, seg=8)
for a in (0.0, math.pi / 2): H.box((71.0, 0, Z0 + 0.3), (0.6, 1.1 * abs(math.cos(a)) + 0.08, 1.1 * abs(math.sin(a)) + 0.08), M.DK)
H.cyl((66.6, 0, Z0 + 0.3), 0.55, 1.6, M.GMET, 'X', seg=12, r2=0.2)

# ---- the centre body: wide and flat between and behind the intakes, a flat top deck, tapering to the afterbody --------------
CB = [(26.0, Z0 + 0.2, 7.0, 3.4, 4.4, 3.6), (16.0, Z0 + 0.3, 13.6, 3.5, 4.5, 6.0), (0.0, Z0 + 0.3, 14.2, 3.5, 4.5, 6.0), (-16.0, Z0 + 0.3, 13.2, 3.4, 4.4, 5.4),
      (-30.0, Z0 + 0.4, 9.6, 3.4, 4.2, 3.8), (-40.0, Z0 + 0.5, 6.6, 4.4, 4.4, 2.8), (-46.0, Z0 + 0.5, 5.6, 5.1, 5.1, 2.3)]
sloft(H, CB, M.RED, n=56, sub=6)
for x in (8.0, -6.0, -20.0, -32.0): band(H, CB, x, 0.3, M.DK, grow=0.04, n=56)
for ang in (0.62, math.pi - 0.62): seam_line(H, M, CB, 14.0, -38.0, ang, n=26, w=0.24)
for ang in (0.9, math.pi - 0.9): rivets(H, M, CB, 12.0, -36.0, ang, 30)
for ang in (-0.25, math.pi + 0.25): seam_line(H, M, CB, 14.0, -36.0, ang, n=24)
# access panels on the top deck (a darker red), fuel filler caps, cooling vents, formation light strips
for (x0, x1, a0_, a1_) in ((12.0, 4.0, 0.42, 0.72), (-8.0, -16.0, 0.42, 0.72), (-22.0, -28.0, 0.55, 0.85), (2.0, -4.0, 0.2, 0.4)):
    for sg in (1, -1): patch(H, CB, x0, x1, *SIDE(sg, a0_, a1_), M.RED2, grow=0.04, t=0.12, nx=4, na=3)
for sg in (1, -1):
    for x in (-2.0, -12.0):
        p = surf(CB, x, SIDE(sg, 0.95, 0.95)[0], 0.05); H.cyl(tuple(p), 0.7, 0.3, M.GMET, 'Z', seg=14); H.cyl(tuple(p), 0.4, 0.4, M.DK, 'Z', seg=10)
    for k in range(4):
        p = surf(CB, -24.0 - k * 1.2, SIDE(sg, 0.7, 0.7)[0], 0.05); H.box(tuple(p), (0.5, 1.8, 0.3), M.BLK)
    p = surf(CB, -10.0, SIDE(sg, 0.08, 0.08)[0], 0.06); H.box(tuple(p), (8.0, 0.2, 0.6), M.GREY)
    p = surf(CB, 4.0, SIDE(sg, -0.05, -0.05)[0], 0.06); H.box(tuple(p), (6.0, 0.2, 0.5), M.GREY)
# the afterbody: the engine's hot section in bare heat-tinted metal, soot bands, airbrake petals; the big afterburner nozzle
patch(H, CB, -37.0, -45.6, 0.0, 2 * math.pi, M.HEAT, grow=0.03, t=0.1, nx=6, na=48)
patch(H, CB, -43.0, -45.6, 0.0, 2 * math.pi, M.HEAT2, grow=0.14, t=0.08, nx=3, na=48)
for x in (-38.4, -41.0): band(H, CB, x, 0.3, M.SOOT, grow=0.14, n=48)
rivets(H, M, CB, -37.4, -45.0, 0.2, 10); rivets(H, M, CB, -37.4, -45.0, math.pi - 0.2, 10)
for a in (0.5, math.pi - 0.5, -0.55, math.pi + 0.55):                                                    # the airbrake petals
    patch(H, CB, -30.0, -36.0, a - 0.3, a + 0.3, M.RED2, grow=0.05, t=0.16, nx=4, na=4)
for sg in (1, -1):
    p = surf(CB, -33.0, SIDE(sg, 0.5, 0.5)[0], 0.25); H.box(tuple(p), (5.6, 0.3, 0.3), M.DK)
nozzle(H, M, (-46.0, 0, Z0 + 0.5), 4.8, 5.4, n=18, mi=M.HEAT)
dkit.ring(H, (-46.6, 0, Z0 + 0.5), 4.6, 5.25, 1.0, M.SOOT, n=36, axis='X')
H.cyl((-49.0, 0, Z0 + 0.5), 3.2, 0.3, M.HEAT2, 'X', seg=28)                                              # the burner's flame holder ring, deep in

# ---- the intakes: big, angular, raked forward at the top; a variable ramp inside; splitter plates with bleed holes ---------
YI, YO, ZT, ZB = 7.6, 14.6, Z0 + 3.7, Z0 - 4.9
XT, XB, XO = 31.0, 25.0, 1.8           # the lip's top and bottom stations, and how far the outer wall stands back of the inner
for sg in (1, -1):
    yi, yo = sg * YI, sg * YO
    lip = [(XT, yi, ZT), (XT - XO, yo, ZT), (XB, yi, ZB), (XB - XO, yo - sg * 0.6, ZB)]
    D = 7.0                                                                                              # the mouth's depth: the duct is hollow back to here
    f = [Vector(p) for p in lip]; fb = [p - Vector((D, 0, 0)) for p in f]
    back = [(6.0, yi, ZT), (6.0, yo, ZT - 0.1), (6.0, yi, ZB + 0.6), (6.0, yo - sg * 0.6, ZB + 0.6)]
    H.hull([tuple(p) for p in fb] + back + [(-6.0, sg * 13.6, Z0 + 3.4), (-6.0, sg * 13.0, Z0 - 3.6)], M.RED)
    c = sum(f, Vector()) / 4
    for (i, j) in ((0, 1), (2, 3), (0, 2), (1, 3)):                                                       # the duct's four walls, 0.7 thick
        pa, pb = f[i], f[j]; qa, qb = fb[i], fb[j]
        ia = pa + (Vector((pa.x, c.y, c.z)) - pa).normalized() * 0.7; ib = pb + (Vector((pb.x, c.y, c.z)) - pb).normalized() * 0.7
        H.hull([tuple(v) for v in (pa, pb, qa, qb, ia, ib, ia - Vector((D, 0, 0)), ib - Vector((D, 0, 0)))], M.RED)
    H.hull([tuple(p + (c - p) * 0.1 + Vector((0.08, 0, 0))) for p in fb] + [tuple(p + (c - p) * 0.1 + Vector((-0.5, 0, 0))) for p in fb], M.BLK)   # the dark duct beyond
    # the variable ramp hanging from the duct's roof, angled down into the mouth; the compressor face's hint behind it
    r0 = Vector((XT - 0.8, (YI + 0.75) * sg, ZT - 0.75)); r1 = Vector((XT - 0.8 - XO, (YO - 0.75) * sg, ZT - 0.75))
    dv = Vector((-D + 1.2, 0, -3.4))
    H.hull([tuple(r0), tuple(r1), tuple(r0 + dv), tuple(r1 + dv), tuple(r0 + Vector((0, 0, 0.35))), tuple(r1 + Vector((0, 0, 0.35)))], M.GMET)
    for k in range(3): strut(H, tuple(r0.lerp(r1, 0.2 + 0.3 * k) + dv * 0.9), tuple(r0.lerp(r1, 0.2 + 0.3 * k) + dv * 0.9 + Vector((-0.6, 0, 2.6))), 0.18, M.DK, seg=6)
    for (pa, pb) in ((f[0], f[2]), (f[1], f[3]), (f[0], f[1]), (f[2], f[3])): strut(H, tuple(pa), tuple(pb), 0.32, M.GMET, seg=8)   # the lip
    # the darker lower half of the duct's outer wall and belly
    H.hull([(x, sg * (YO - 0.6 * t + dy), z) for (x, z, t) in ((XB - XO + 1.4, Z0 - 1.4, 0.35), (XB - XO - 0.1, ZB + 0.1, 1.0), (6.4, Z0 - 1.0, 0.0), (6.4, ZB + 0.7, 1.0))
            for dy in (0.06, 0.3)], M.RED2)
    # the splitter plate standing off the fuselage: its bleed holes, its struts
    sp = [(XT + 4.0, Z0 + 3.0), (XT + 4.0, Z0 - 3.8), (XT + 1.0, ZT + 0.4), (XB + 0.6, ZB - 0.3), (14.0, ZT - 0.2), (14.0, ZB + 0.6)]
    H.hull([(x, sg * y, z) for (x, z) in sp for y in (6.7, 7.05)], M.RED)
    for i in range(6):
        for j in range(4): H.cyl((XT + 2.6 - i * 1.5, sg * 7.12, Z0 + 2.0 - j * 1.6), 0.22, 0.14, M.BLK, 'Y', seg=8)
    for z in (Z0 + 1.6, Z0 - 2.8): H.box((22.0, sg * 6.9, z), (7.0, 0.8, 0.4), M.GMET)
    # the auxiliary inlet doors and joints on the intake's flat outer wall
    yo_ = lambda x: sg * (YO - 0.2 - 0.04 * (XB - x) + 0.02)
    for x in (18.0, 8.0): H.box((x, yo_(x) + sg * 0.1, Z0 - 0.6), (0.28, 0.24, 7.6), M.BLK)
    for k in range(4): H.box((15.6 - k * 1.5, yo_(15.6 - k * 1.5) + sg * 0.12, Z0 + 1.2), (1.1, 0.3, 1.2), M.BLK)
    H.box((12.0, yo_(12.0) + sg * 0.12, Z0 - 2.6), (3.4, 0.3, 1.8), M.RED2)
    for x in (22.0, 10.0, 2.0): H.box((x, sg * (YO - 0.4), ZT + 0.06), (0.3, 7.0, 0.18), M.DK)                   # seams over the duct top
    for k in range(10): H.cyl((22.6 - k * 1.8, sg * (YO - 0.6), ZT + 0.05), 0.15, 0.2, M.GMET, 'Z', seg=6)

# ---- the cockpit: a framed faceted canopy (three-pane windscreen, heavy-framed hood), the pilot; the spine behind -----------
ST_ = lambda x, w, h, tw: (x, [(w, 4.2), (w - 0.5, h - 1.0), (tw, h), (-tw, h), (-(w - 0.5), h - 1.0), (-w, 4.2)])
STNS = [(38.6, [(4.0, 4.0), (3.4, 4.5), (1.3, 4.75), (-1.3, 4.75), (-3.4, 4.5), (-4.0, 4.0)]), ST_(32.4, 4.0, 8.1, 1.5), ST_(25.0, 4.0, 8.7, 1.7),
        ST_(17.6, 3.7, 7.9, 1.4), (13.2, [(3.0, 4.3), (2.6, 5.2), (1.0, 5.6), (-1.0, 5.6), (-2.6, 5.2), (-3.0, 4.3)])]
STNS = [(x, [(y, Z0 + z) for (y, z) in poly]) for (x, poly) in STNS]
sloft(H, [(29.0, Z0 + 6.8, 0.3, 0.3, 0.3, 2), (29.6, Z0 + 6.8, 1.0, 1.0, 0.9, 2), (30.8, Z0 + 6.8, 1.15, 1.15, 1.05, 2), (31.8, Z0 + 6.8, 0.4, 0.4, 0.4, 2)], M.HELM, n=16, sub=2)   # the pilot's helmet
H.box((31.6, 0, Z0 + 6.7), (0.3, 1.4, 0.8), M.BLK)
H.box((27.4, 0, Z0 + 6.0), (1.4, 2.6, 4.6), M.DK)                                                       # the seat's headrest
H.box((34.6, 0, Z0 + 5.2), (2.4, 5.4, 1.6), M.BLK)                                                      # the coaming
H.box((35.6, 0, Z0 + 6.4), (0.2, 1.6, 1.4), M.GLASS, ry=-0.3)                                            # the gunsight glass
canopy(H, M, STNS, M.GLASS, M.DK, fr=0.26, rails=(0, 5), bows=(0, 1, 2, 4))
for j in (1, 2, 3, 4): strut(H, (STNS[0][0],) + STNS[0][1][j], (STNS[1][0],) + STNS[1][1][j], 0.26, M.DK, seg=6)   # the windscreen's posts
for j in (2, 3): strut(H, (STNS[1][0],) + STNS[1][1][j], (STNS[2][0],) + STNS[2][1][j], 0.2, M.DK, seg=6)         # the hood's top rails
strut(H, (STNS[2][0], 0, Z0 + 8.7), (STNS[3][0], 0, Z0 + 7.9), 0.18, M.DK, seg=6)                                  # the hood's centre frame
H.cyl((24.4, 0, Z0 + 9.0), 0.5, 0.8, M.DK, 'Z', seg=10); H.box((24.4, 0, Z0 + 9.5), (0.9, 0.9, 0.5), M.CHROME)   # the rear-view periscope
for sg in (1, -1):
    H.box((25.6, sg * 4.15, Z0 + 4.2), (26.0, 0.6, 0.8), M.DK)                                            # the sill
    for x in (16.0, 19.0): H.box((x, sg * 3.6, Z0 + 4.6), (1.2, 0.3, 0.6), M.CHROME)                       # the hinges
    H.box((30.0, sg * 4.5, Z0 + 3.4), (1.4, 0.2, 0.5), M.GMET)                                             # the external canopy handle
SPINE = [(14.0, Z0 + 3.6, 3.0, 2.2, 0.4, 2.6), (6.0, Z0 + 3.6, 3.8, 2.4, 0.4, 3.0), (-10.0, Z0 + 3.6, 3.6, 2.0, 0.4, 3.0), (-26.0, Z0 + 3.6, 2.8, 1.8, 0.4, 2.8), (-40.0, Z0 + 3.8, 1.8, 1.4, 0.4, 2.4)]
sloft(H, SPINE, M.RED, n=32, sub=4)
for x in (4.0, -14.0): band(H, SPINE, x, 0.28, M.DK, grow=0.04, n=32)
for ang in (0.8, math.pi - 0.8): seam_line(H, M, SPINE, 10.0, -30.0, ang, n=14)
H.box((-4.0, 0, Z0 + 6.1), (1.4, 0.6, 0.5), M.REDL)                                                    # the beacon
for (x, h) in ((8.0, 2.2), (-16.0, 1.6)):                                                               # blade aerials on the spine
    H.hull([(x, -0.12, Z0 + 5.8), (x, 0.12, Z0 + 5.8), (x - 2.0, -0.12, Z0 + 5.8), (x - 2.0, 0.12, Z0 + 5.8), (x - 1.6, -0.1, Z0 + 5.8 + h), (x - 2.0, 0.1, Z0 + 5.8 + h)], M.DK)

# ---- the fin: tall, swept, a long dorsal fillet at its foot; the rudder; the darker tip; the brake-chute fairing ----------
SW = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
F = T(0, 0, Z0 + 5.0) @ SW
top = wing(H, (-20.0, 0.0, 0.0, 24.0), (-44.0, 20.0, 0.0, 10.0), M.RED, t=0.05, F=F)
H.hull([(x, y, Z0 + z) for (x, z) in ((2.0, 5.0), (-22.0, 5.0), (-20.0, 9.4)) for y in (-0.7, 0.7)] + [(2.0, 0, Z0 + 5.6)], M.RED)   # the dorsal fillet
for sd in (1, -1):
    wing_line(H, M, top, 0.72, 0.06, 0.72, 0.72, side=sd); wing_line(H, M, top, 0.72, 0.72, 1.0, 0.72, side=sd)   # the rudder
    for v in (0.3, 0.55): wing_line(H, M, top, 0.04, v, 0.7, v, side=sd, w=0.2)
    wing_line(H, M, top, 0.35, 0.04, 0.35, 0.95, side=sd, w=0.2)
wing(H, (-41.2, 17.2, 0.0, 10.6), (-44.6, 20.6, 0.0, 9.8), M.RED2, t=0.06, F=F)                          # the dark tip
H.box(tuple(F @ Vector((-50.6, 20.0, 0))), (1.2, 0.6, 0.8), M.CHROME)                                    # the tail light
strut(H, tuple(F @ Vector((-41.0, 20.8, 0))), tuple(F @ Vector((-45.0, 21.3, 0))), 0.14, M.DK, seg=6)   # the aerial on the tip
H.cyl((-44.6, 0, Z0 + 6.4), 1.3, 6.0, M.RED, 'X', seg=18); H.cyl((-47.7, 0, Z0 + 6.4), 1.1, 0.4, M.DK, 'X', seg=18)   # the brake-chute fairing
# the ventral fin under the tail, unfolded (gear up), its hinge line
H.hull([(x, y, Z0 + z) for (x, z) in ((-24.0, -4.2), (-40.0, -4.0), (-36.0, -10.6), (-41.6, -10.6)) for y in (-0.35, 0.35)], M.RED)
H.box((-32.0, 0, Z0 - 4.5), (16.0, 1.0, 0.4), M.DK)
H.hull([(x, y, Z0 + z) for (x, z) in ((-36.0, -10.6), (-41.6, -10.6), (-36.5, -9.2), (-41.0, -9.2)) for y in (-0.4, 0.4)], M.RED2)

# ---- the tailplanes: big, all-moving, set low with anhedral; the swing wings on fixed gloves with sharp root extensions -------
for sg in (1, -1):
    tt = wing(H, (-30.0, sg * 8.6, Z0 - 0.8, 16.0), (-47.0, sg * 28.0, Z0 - 3.4, 6.0), M.WGR, t=0.045)
    wing_line(H, M, tt, 0.06, 0.15, 0.9, 0.15, w=0.2); wing_line(H, M, tt, 0.4, 0.05, 0.4, 0.95, w=0.2); wing_line(H, M, tt, 0.06, 0.6, 0.8, 0.6, w=0.2)
    for (u, v) in ((0.2, 0.3), (0.55, 0.45)): H.box(tuple(tt(u, v, 0.03)), (1.8, 1.4, 0.12), M.WGR2)
    H.cyl((-37.0, sg * 9.0, Z0 - 0.8), 1.8, 1.0, M.GMET, 'Y', seg=18)                                     # the pivot fairing
    H.hull([(x, sg * y, Z0 + z) for (x, y, z) in ((-24.0, 8.4, 0.6), (-24.0, 8.4, -2.0), (-44.0, 7.2, 0.6), (-44.0, 7.2, -2.0), (-28.0, 10.4, -0.6), (-42.0, 10.0, -0.6))], M.RED)   # tailplane root fairing
    # the root extension and the fixed glove: a thin sharp-edged wedge from the intake's top lip back and out to the pivot
    gl = [(XT - XO - 1.0, YO - 0.2, 0.0), (6.0, 18.6, 0.0), (-6.0, 20.6, 0.0), (-10.0, 20.6, 0.0), (-10.0, 13.4, 0.0), (8.0, 13.8, 0.0)]
    th = [0.08, 0.12, 0.2, 0.2, 0.8, 0.8]
    H.hull([(x, sg * y, ZT + 0.2 + dz * t) for ((x, y, _), t) in zip(gl, th) for dz in (-1, 1)], M.RED)
    H.hull([(x, sg * (y + 0.06), ZT + 0.2 + dz * 0.1) for (x, y) in ((XT - XO - 1.0, YO - 0.2), (6.0, 18.66), (-6.0, 20.66)) for dz in (-1, 1)] +
           [(XT - XO - 1.6, sg * (YO - 0.6), ZT + 0.2), (5.4, sg * 18.0, ZT + 0.2)], M.GMET)                 # its leading edge, bare metal
    H.cyl((-3.0, sg * 19.4, ZT + 0.2), 2.6, 1.8, M.WGR2, 'Z', seg=28)                                       # the pivot fairing
    H.cyl((-3.0, sg * 19.4, ZT + 1.15), 1.0, 0.3, M.GMET, 'Z', seg=16)
    # the swing wing, swept back (about 47 degrees): slats, flaps and spoilers, panel lines, the stars
    top = wing(H, (2.6, sg * 19.0, ZT + 0.3, 16.0), (-27.0, sg * 50.0, ZT - 0.8, 6.4), M.WGR, t=0.045)
    wing_line(H, M, top, 0.12, 0.04, 0.12, 0.98, w=0.24)                                                    # the slats' hinge
    wing_line(H, M, top, 0.7, 0.04, 0.7, 0.62); wing_line(H, M, top, 0.72, 0.65, 0.72, 0.95)                # flaps
    for v in (0.04, 0.33, 0.62, 0.65, 0.95): wing_line(H, M, top, 0.7, v, 1.0, v, n=3)
    for v in (0.25, 0.45): wing_line(H, M, top, 0.5, v - 0.15, 0.5, v, w=0.22, n=3); wing_line(H, M, top, 0.5, v, 0.68, v, w=0.22, n=2)   # spoilers
    wing_line(H, M, top, 0.45, 0.6, 0.45, 0.92, w=0.2)
    for v in (0.12, 0.3, 0.5, 0.8): wing_line(H, M, top, 0.12, v, 0.45, v, w=0.2, n=4)
    for (u, v) in ((0.3, 0.16), (0.58, 0.18), (0.28, 0.4)): H.box(tuple(top(u, v, 0.03)), (2.0, 1.6, 0.12), M.WGR2)
    for v in [0.06 + k * 0.08 for k in range(12)]: H.cyl(tuple(top(0.12, v, 0.04)), 0.14, 0.2, M.GMET, 'Z', seg=6)
    H.hull([tuple(top(0.0, 0.985)), tuple(top(1.0, 0.985)), tuple(top(0.0, 1.0, -0.8)), tuple(top(1.0, 1.0, -0.8))], M.WGR2)   # (the tip)
    tp = top(0.15, 1.0); H.box((tp.x, tp.y + sg * 0.2, tp.z - 0.4), (1.4, 0.5, 0.5), M.REDL if sg > 0 else M.GRNL)   # navigation light
    # the glove pylon: the air-to-air missile
    H.hull([(x, sg * 16.4 + dy, ZT + z) for x in (10.0, -4.0) for dy in (-0.5, 0.5) for z in (-0.2, -2.6)] + [(12.0, sg * 16.4, ZT - 0.2)], M.WGR)
    H.box((3.0, sg * 16.4, ZT - 2.8), (10.0, 0.9, 0.5), M.GMET)
    missile_hd(H, M, (-5.0, sg * 16.4, ZT - 3.9), 16.0, 0.85, M.IVORY, band_mi=M.WARRED, canards=True, seeker=M.DK)
    # the ground-attack missile under the intake
    H.hull([(x, sg * 11.2 + dy, Z0 + z) for x in (16.0, 4.0) for dy in (-0.5, 0.5) for z in (-4.6, -6.6)], M.RED)
    H.box((10.0, sg * 11.2, Z0 - 6.8), (9.0, 0.9, 0.5), M.GMET)
    missile_hd(H, M, (2.0, sg * 11.2, Z0 - 8.4), 16.0, 1.15, M.ROCKET, band_mi=M.HAZ, seeker=M.GLASS)
    for dx in (6.4, 12.6): H.box((dx, sg * 11.2, Z0 - 7.5), (0.6, 0.8, 0.8), M.DK)

# ---- the gun pack under the belly: twin barrels, its fairing; blade aerials ------------------------------------------------
GP = [(8.0, Z0 - 4.2, 0.6, 0.6, 0.6, 3), (5.0, Z0 - 4.2, 2.4, 0.8, 2.0, 3), (-8.0, Z0 - 4.2, 2.4, 0.8, 2.0, 3), (-12.0, Z0 - 4.2, 0.6, 0.5, 0.5, 3)]
sloft(H, GP, M.GMET, n=24, sub=3)
for dy in (-0.9, 0.9): H.cyl((9.0, dy, Z0 - 5.2), 0.4, 3.2, M.GUN, 'X', seg=12); H.cyl((10.7, dy, Z0 - 5.2), 0.5, 0.5, M.DK, 'X', seg=12)
for k in range(4): H.box((0.0 - k * 1.6, 2.5, Z0 - 5.0), (0.5, 0.2, 1.0), M.BLK)                          # the pack's vents
H.hull([(-18.0, -0.1, Z0 - 4.0), (-18.0, 0.1, Z0 - 4.0), (-21.0, -0.1, Z0 - 4.0), (-21.0, 0.1, Z0 - 4.0), (-20.4, -0.08, Z0 - 5.8), (-21.0, 0.08, Z0 - 5.8)], M.DK)

hull = H.finish(0.25)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
for s in (1, -1): kit.decal_on([hull], kit.star_image('mig_star_%d' % s), 'mig_star', (-17.0 * RH.DU, s * 33.0 * RH.DU, (ZT + 20) * RH.DU), (0, 0, -1), 6.4, lift=0.08)
RH.run([], prod=None)
