"""Rebel Scrapjaw, HUD portrait model (Phase 2.3, detailed in Phase 2.4). Offline only: the game's Scrapjaw stays models.js
(Scrapjaw hull and scrapjawTurret).

The game's design, detailed: a compact tracked light tank rebuilt from scrap. The deck in the side's colour (teal), a sloped
scrap glacis with spare track links on it, one headlight (the other lost), mismatched skirt plates over the tracks, a
stowage rack offset to the right of the engine deck (a jerry can, a crate, a rolled tarp), the exhaust on the left. The
turret: a low welded box with a cut-off front and a bustle plate, a rust patch on its left cheek, a short cannon with a
thick sleeve, the commander's hatch and a whip aerial. Faded olive and teal, worn. 64 x 48 design units (data.js 16 x 12 px).

Phase 2.4 (owner: "improve improvised armour, welded repairs, mismatched replacement panels, equipment and weathering"):
the hull's upper sides chamfered; the glacis built of three mismatched plates (rust, red-oxide primer, bare scrap) with hand
weld beads along their joins and bolted patches; skirts of odd plates (primer, rust, teal, scrap) on visible hanger brackets,
one bent, one holed; welded patches on the turret with beads, an applique plate bolted on the front cheek, a scavenged
machine gun on the commander's hatch, a searchlight; the gun's improvised muzzle brake and clamped sleeve; a spare road wheel,
tow cable, shovel and crowbar, mud along the running gear, rust streaks under the bolts. Duller steel road wheels.
"""
import math, os, sys, random
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
from rh_vehicle import ST
import rh_vehicle as RH
import kit
from mathutils import Vector, Matrix
import bpy

M = kit.setup('rebels')
def add(name, *a, **k):
    RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1
PRIMER = add('primer_sj', (0.2, 0.055, 0.035), 0.15, 0.72, edge=ST['edge'] * 0.7, mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 1.5, ao=ST['ao'], panel=0.1, wear=ST['wear'] * 1.2)
BARE = add('bare_sj', (0.2, 0.2, 0.19), 0.7, 0.48, edge=ST['edge'] * 0.8, mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.6, ao=ST['ao'], panel=0.12, wear=ST['wear'])
MUD = add('mud_sj', (0.075, 0.058, 0.04), 0.0, 0.95, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2.4, ao=ST['ao'], panel=0.2)
SCRAP = add('scrap_sj', (0.1, 0.098, 0.088), 0.22, 0.66, edge=ST['edge'] * 0.32, dark=ST['dark'], mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.5, ao=ST['ao'], panel=0.14, wear=ST['wear'] * 0.7)
STREAK = add('streak_sj', (0.11, 0.045, 0.02), 0.2, 0.8, mottle=ST['mottle'] * 1.5, ao=ST['ao'])
RH.MATS[M.WHEEL] = pbr('wheel_sj', (0.085, 0.085, 0.06), 0.35, 0.6, edge=ST['edge'] * 0.7, mottle=ST['mottle'] * 1.4, grain=ST['grain'] * 1.3, ao=ST['ao'], wear=ST['wear'])   # road wheels: old olive paint
RH.MATS[M.RIM] = pbr('rim_sj', (0.26, 0.26, 0.25), 0.7, 0.45, edge=ST['edge'] * 0.7, grain=ST['grain'], ao=ST['ao'] * 0.8)
RH.MATS[M.TRACK] = pbr('track_sj', (0.075, 0.064, 0.052), 0.3, 0.7, edge=ST['edge'] * 0.3, dark=ST['dark'], mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 1.8, ao=ST['ao'])   # worn, rusty links
RH.MATS[M.STEEL] = pbr('steel_sj', (0.16, 0.145, 0.13), 0.55, 0.5, edge=ST['edge'] * 0.45, grain=ST['grain'], ao=ST['ao'] * 0.8)
g = random.Random(4)

H = Part('hull')
DECK, YS = 18.0, 17.0
XR, XG, XN = -30.0, 18.0, 33.0
# the scrap hull: the lower sides upright, the upper sides chamfered in to the deck (facets that catch the key light)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(XR, YS, 6.0), (XR, YS, DECK - 3.0), (XR + 0.4, YS - 2.0, DECK), (XG, YS - 2.0, DECK),
                                                       (XN - 2.0, YS - 1.4, 11.2), (XN, YS - 1.4, 10.0), (XN - 1.0, YS, 6.0), (XG + 2.0, YS, DECK - 3.0)]], SCRAP)
H.box(((XR + XG) / 2 - 0.6, 0, DECK + 0.35), (XG - XR - 2.6, 2 * YS - 4.6, 0.7), M.TEAM)                          # the deck (team)
for x in (-14.0, 2.0): H.box((x, 0, DECK + 0.72), (0.3, 2 * YS - 5.0, 0.1), M.BLK)                                # deck plate seams
# the glacis: three mismatched plates welded together, beads along their joins, a bolted patch, spare track links
GA_ = math.atan2(DECK - 10.0, XN - XG); GF = Matrix.Translation((XG, 0, DECK)) @ Matrix.Rotation(GA_, 4, 'Y'); GL = math.hypot(XN - XG, DECK - 10.0)
GW = 2 * YS - 3.4
for (y0, y1, m) in ((-GW / 2, -4.0, PRIMER), (-4.0, 6.5, M.RUST), (6.5, GW / 2, BARE)):
    H.box((GL / 2, (y0 + y1) / 2, 0.15), (GL - 0.4, y1 - y0 - 0.15, 0.55), m, F=GF)
for y in (-4.0, 6.5): kit.weld(H, M, GF @ Vector((0.4, y, 0.5)), GF @ Vector((GL - 0.4, y, 0.5)), seed=int(y * 10) % 97)
kit.weld(H, M, GF @ Vector((0.2, -GW / 2, 0.4)), GF @ Vector((0.2, GW / 2, 0.4)), seed=3)
for k, y in enumerate((-9.6, -5.0, -0.4)):
    H.box((GL * 0.5, y, 0.75), (6.4, 4.0, 0.8), M.TRACK, F=GF)                                                  # spare links
    for dx in (-2.2, 0.0, 2.2): H.box((GL * 0.5 + dx, y, 1.25), (0.5, 4.2, 0.45), M.STEEL, F=GF)
    H.box((GL * 0.5, y, 1.3), (0.4, 0.6, 0.6), M.DK, F=GF)
H.box((GL * 0.5, -5.0, 1.6), (0.6, 14.0, 0.5), M.PARK, F=GF)                                                     # the bar holding them
for y in (-12.2, 2.2): H.box((GL * 0.5, y, 1.0), (1.4, 0.8, 1.6), M.DK, F=GF)
H.box((GL * 0.32, 11.0, 0.6), (5.0, 4.6, 0.5), M.GREY, F=GF)                                                    # a bolted patch
for (dx, dy) in ((-2.0, -1.8), (2.0, -1.8), (-2.0, 1.8), (2.0, 1.8)): H.cyl((GL * 0.32 + dx, 11.0 + dy, 0.95), 0.32, 0.4, M.DK, 'Z', seg=8, F=GF)
H.box((GL * 0.32 + 0.6, 12.4, 0.55), (4.6, 0.4, 0.5), STREAK, F=GF)
kit.lamp(H, M, (XN - 2.0, 10.4, 12.6), 1, r=1.3)                                                                 # the one headlight, in a guard
for dy in (-1.8, 1.8): kit.rod(H, (XN - 3.6, 10.4 + dy, 11.2), (XN - 0.2, 10.4 + dy, 13.2), 0.22, M.PARK, seg=6)
kit.rod(H, (XN - 0.2, 8.4, 13.2), (XN - 0.2, 12.4, 13.2), 0.22, M.PARK, seg=6)
H.box((XN - 2.4, -10.4, 12.0), (1.4, 2.6, 1.2), M.DK); H.cyl((XN - 1.6, -10.4, 12.6), 0.5, 1.2, BARE, 'X', seg=8)   # the other's empty bracket, a cut wire
H.box((XN + 0.2, 0, 7.6), (1.6, 20.0, 2.6), M.PARK)                                                              # the nose bar
for s in (1, -1):
    H.box((XN + 0.9, s * 7.0, 7.6), (1.6, 1.6, 3.2), M.DK); H.cyl((XN + 1.6, s * 7.0, 7.6), 0.95, 2.0, M.RUST, 'Y', seg=12)   # tow hooks
# skirts: odd plates hung over the tracks on hanger brackets, gaps between them; one bent outward, one holed
PLATES = [(-27.4, -15.6, PRIMER), (-14.6, -2.6, SCRAP), (-1.6, 8.0, M.TEAM), (9.2, 22.0, M.RUST), (23.0, 28.0, BARE)]
for s in (1, -1):
    H.box(((XR + XN) / 2 - 1.0, s * (YS + 1.6), DECK - 2.4), (XN - XR - 4.0, 3.6, 0.6), SCRAP)                   # the guard they hang from
    H.box(((XR + XN) / 2 - 1.0, s * (YS + 3.35), DECK - 2.9), (XN - XR - 4.0, 0.3, 1.4), M.DK)
    for i, (x0, x1, m) in enumerate(PLATES if s > 0 else PLATES[::-1]):
        xa, xb = (x0, x1) if s > 0 else (-x1 + 2.0, -x0 + 2.0)
        z = DECK - 6.4 + (0.6 if i % 2 else -0.3); h = 6.2 + (i % 2) * 0.9
        bent = (i == 3)
        H.box(((xa + xb) / 2, s * (YS + 3.6 + (0.5 if bent else 0)), z), (xb - xa, 0.55, h), m, rx=s * (0.14 if bent else 0.03 * (1 if i % 2 else -1)), rz=s * (0.05 if bent else 0))
        for x in (xa + 1.2, xb - 1.2):
            H.box((x, s * (YS + 3.2), z + h / 2 - 0.2), (1.2, 1.0, 2.2), M.DK)                                 # hanger brackets
            H.cyl((x, s * (YS + 3.95), z + h / 2 - 0.9), 0.38, 0.45, M.CHROME, 'Y', seg=8)
            H.box((x + 0.3, s * (YS + 3.92), z - 0.5), (0.5, 0.12, h * 0.55), STREAK)                           # rust run under the bolt
        if i == 1: H.cyl(((xa + xb) / 2 + 2.0, s * (YS + 3.85), z - 0.4), 1.1, 0.2, M.BLK, 'Y', seg=10)        # a shell hole
        if i == 2: kit.weld(H, M, (xa + 0.3, s * (YS + 3.9), z - h / 2 + 0.4), (xa + 0.3, s * (YS + 3.9), z + h / 2 - 0.4), r=0.26, seed=i)
    # mud along the running gear and the skirts' lower edge
    for k in range(9):
        x = g.uniform(XR + 2, XN - 4); H.box((x, s * (YS + 3.95), DECK - 9.6 + g.uniform(-0.4, 0.6)), (g.uniform(2.0, 5.0), 0.15, g.uniform(0.8, 2.0)), MUD)
# the engine deck at the back: a grille, the exhaust on the left, the stowage rack on the right
H.box((-22.0, 3.0, DECK + 0.75), (11.2, 15.0, 0.6), M.DK)
kit.grille(H, M, (-22.0, 3.0, DECK + 1.0), 10.0, 14.0, n=9, along='X')
for (x, y) in ((-27.2, -3.8), (-16.8, -3.8), (-27.2, 9.8), (-16.8, 9.8)): H.cyl((x, y, DECK + 1.3), 0.3, 0.4, M.DK, 'Z', seg=6)
H.cyl((XR - 0.6, 11.0, DECK - 3.0), 1.6, 7.0, M.RUST, 'X', seg=16); H.cyl((XR - 4.2, 11.0, DECK - 3.0), 1.25, 0.4, M.BLK, 'X', seg=14)
H.cyl((XR - 0.6, 11.0, DECK - 3.0), 2.1, 3.6, M.GREY, 'X', seg=16)                                            # its heat shield, a band
H.box((XR - 0.6, 11.0, DECK - 0.8), (4.0, 3.8, 0.4), MUD)                                                       # soot on the deck edge
RX, RY = -21.0, -11.0
for (x, y) in ((RX - 7.0, RY - 3.0), (RX + 7.0, RY - 3.0), (RX - 7.0, RY + 3.0), (RX + 7.0, RY + 3.0)): H.box((x, y, DECK + 3.0), (0.6, 0.6, 5.0), M.STEEL)
for z in (DECK + 1.2, DECK + 5.4):
    for y in (RY - 3.0, RY + 3.0): H.box((RX, y, z), (14.6, 0.5, 0.5), M.STEEL)
kit.jerry(H, M, (RX + 3.6, RY - 0.6, DECK + 3.6), mi=M.RUST)
H.box((RX - 2.4, RY, DECK + 3.0), (4.4, 5.0, 4.0), M.WOOD); H.box((RX - 2.4, RY, DECK + 5.05), (4.6, 5.2, 0.3), M.DK)
for dx in (-1.4, 1.4): H.box((RX - 2.4 + dx, RY, DECK + 3.0), (0.2, 5.1, 4.1), M.DK)
H.cyl((RX, RY, DECK + 7.6), 2.0, 13.0, M.CANV, 'X', seg=16)
for x in (RX - 4.0, RX + 4.0): H.cyl((x, RY, DECK + 7.6), 2.15, 0.8, M.STRAP, 'X', seg=16)
# a spare road wheel on the rear plate, the tow cable along the left side, a shovel and a crowbar on the right
H.cyl((XR - 0.9, -4.0, 12.0), 4.0, 1.6, M.RUB, 'X', seg=24); H.cyl((XR - 1.6, -4.0, 12.0), 2.8, 0.4, BARE, 'X', seg=20); H.cyl((XR - 1.9, -4.0, 12.0), 0.9, 0.6, M.DK, 'X', seg=10)
for s in (1, -1): H.box((XR - 0.3, s * 14.0, 14.0), (0.6, 2.4, 1.4), M.REDL)
CAB = [(-24.0 + 40.0 * k / 16, YS - 1.6 + 0.35 * math.sin(k * 1.3), DECK - 0.9 + 0.25 * math.cos(k * 1.1)) for k in range(17)]
for a, b in zip(CAB, CAB[1:]): kit.rod(H, a, b, 0.5, M.STEEL, seg=8)
for x in (-24.6, 16.6): H.box((x, YS - 1.2, DECK - 1.0), (1.8, 1.4, 1.8), M.DK)
kit.rod(H, (-6.0, -(YS - 1.6), DECK - 0.6), (10.0, -(YS - 1.6), DECK - 0.6), 0.35, M.WOOD)                     # shovel shaft
H.box((12.4, -(YS - 1.6), DECK - 0.6), (4.0, 2.6, 0.3), BARE)
kit.rod(H, (-20.0, -(YS - 2.2), DECK - 2.0), (-4.0, -(YS - 2.2), DECK - 2.0), 0.3, M.PARK, seg=6)              # crowbar
for x in (-12.0, 4.0): H.box((x, -(YS - 1.8), DECK - 1.2), (1.0, 1.0, 2.4), M.DK)
kit.tracks(H, M, [-20.0 + i * 10.0 for i in range(5)], 4.2, [(-26.4, 7.4, 3.2), (27.4, 8.2, 3.6)], yt=16.6, tw=7.4, rollers=(-12.0, 8.0), roller_z=11.8,
           wheel_face=20.2, spokes=5, bright_rim=False)
hull = H.finish(0.45)

# ---- the turret: a low welded box with cheek facets, a bustle, patches with weld beads, an applique plate --------------
T = Part('turret')
T.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(-14.0, 12.0, 0.0), (7.0, 12.0, 0.0), (12.0, 8.6, 0.0), (12.0, 7.6, 4.6), (8.0, 10.6, 7.6),
                                                       (-14.0, 11.0, 7.6), (-14.6, 11.4, 3.8), (9.6, 11.4, 3.0)]], M.TEAM)
T.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(-14.0, 8.4, 0.5), (-19.4, 8.0, 0.5), (-14.0, 8.4, 6.6), (-18.6, 8.0, 5.8)]], M.GREY)   # bustle plate
kit.weld(T, M, (-14.1, -8.6, 6.7), (-14.1, 8.6, 6.7), r=0.28, seed=8)
T.box((-2.0, 11.45, 3.6), (7.4, 0.5, 5.4), M.RUST)                                                                # the rust patch on the left cheek
kit.weld(T, M, (-5.8, 11.75, 1.0), (-5.8, 11.75, 6.2), r=0.26, seed=11); kit.weld(T, M, (1.8, 11.75, 1.0), (1.8, 11.75, 6.2), r=0.26, seed=12)
kit.weld(T, M, (-5.6, 11.75, 6.3), (1.6, 11.75, 6.3), r=0.26, seed=13)
T.box((-12.0, -11.3, 3.4), (5.0, 0.5, 4.6), PRIMER)                                                               # a primer patch on the right
for s in (1, -1):
    T.box((-3.0, s * 10.6, 7.68), (21.0, 0.6, 0.25), M.DK)                                                       # weld seams along the roof edge
    T.box((-8.0, s * 12.1, 3.8), (3.4, 0.7, 2.6), M.STEEL); T.cyl((-8.0, s * 12.5, 5.4), 0.9, 0.5, M.STEEL, 'Y', seg=10)   # lifting eyes
# the applique plate bolted over the left front cheek (scrap grey, a different thickness)
APF = Matrix.Translation((10.0, 9.6, 3.8)) @ Matrix.Rotation(-0.62, 4, 'Z')
T.box((0, 0.5, 0), (6.0, 0.9, 6.2), BARE, F=APF)
for (u, v) in ((-2.2, -2.3), (2.2, -2.3), (-2.2, 2.3), (2.2, 2.3), (0, 0)): T.cyl((u, 1.05, v), 0.36, 0.4, M.DK, 'Y', seg=8, F=APF)
T.box((11.2, 0, 2.9), (4.2, 12.4, 5.8), M.TEAMD)                                                                  # the cut-off front, the mantlet
for z in (0.6, 5.2): kit.weld(T, M, (13.3, -6.0, z), (13.3, 6.0, z), r=0.24, seed=int(z * 3))
kit.hatch(T, M, (-6.0, -4.0, 7.6), 3.4, M.TEAMD)
kit.periscope(T, M, (3.0, 5.0, 7.6), 0.0, 2.2); kit.periscope(T, M, (0.0, -8.4, 7.6), -0.5, 1.8)
kit.aerial(T, M, (-12.0, -8.0, 7.6), 18.0)
T.box((-16.0, 0, 6.9), (4.0, 12.0, 0.6), M.STEEL)                                                                # a rail on the bustle
for y in (-5.0, 0.0, 5.0): T.box((-17.8, y, 5.6), (0.5, 0.5, 2.6), M.STEEL)
T.box((-16.4, 4.0, 8.4), (3.4, 4.0, 2.4), M.DRAB); T.box((-16.4, 4.0, 9.7), (3.6, 4.2, 0.3), M.OLD)               # an ammunition box on the bustle
# a scavenged machine gun on a post by the commander's hatch, and a searchlight on the right cheek
T.cyl((-6.0, -4.0, 9.6), 0.6, 4.0, M.PARK, 'Z', seg=10)
T.box((-5.0, -4.0, 11.8), (5.0, 1.4, 1.6), M.GMET); T.cyl((1.4, -4.0, 12.0), 0.4, 8.0, M.GMET, 'X', seg=8)
T.cyl((5.6, -4.0, 12.0), 0.62, 1.6, M.PARK, 'X', seg=10); T.box((-4.0, -5.4, 11.0), (2.4, 1.6, 2.2), M.DRAB)
T.box((-8.0, -4.0, 12.1), (2.6, 0.6, 1.0), M.WOOD)
T.cyl((4.0, -10.6, 9.2), 1.6, 2.4, M.PARK, 'X', seg=18); T.cyl((5.3, -10.6, 9.2), 1.25, 0.2, M.LAMP, 'X', seg=18)
T.box((3.2, -10.6, 7.9), (1.0, 1.0, 1.4), M.DK)
turret = T.finish(0.4)
GA = (13.0, 0.0, 3.4)
B = Part('barrel')
B.cyl((4.0, 0, 0), 2.8, 8.0, M.GREY, 'X', seg=24)                                                                 # the thick sleeve
for x in (1.2, 6.8): B.cyl((x, 0, 0), 3.05, 0.9, M.DK, 'X', seg=24)
for x in (2.6, 5.4): B.box((x, 0, 3.0), (0.8, 1.2, 0.8), M.DK)                                                  # the clamp's bolts
B.cyl((16.0, 0, 0), 1.6, 20.0, M.GUN, 'X', seg=20)
B.cyl((12.0, 0, 0), 1.9, 1.0, PRIMER, 'X', seg=20); B.cyl((19.0, 0, 0), 1.85, 0.8, M.DK, 'X', seg=20)            # welded collars
B.cyl((26.8, 0, 0), 2.2, 3.2, M.GMET, 'X', seg=20)                                                               # the improvised muzzle brake
for s in (1, -1): B.box((26.8, s * 2.0, 0), (1.8, 0.6, 2.4), M.BLK)
B.cyl((28.5, 0, 0), 1.1, 0.4, M.BLK, 'X', seg=12)
barrel = B.finish(0.3)
RH.rig([hull], [turret], [barrel], turret_at=(-4.0, 0.0, DECK + 0.8), gun_at=GA)
RH.run([], prod=None)
