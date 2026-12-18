"""Rebel Scrapjaw, HUD portrait model (Phase 2.3). Offline only: the game's Scrapjaw stays models.js (Scrapjaw hull and
scrapjawTurret).

The game's design, detailed: a compact tracked light tank rebuilt from scrap. The deck in the side's colour (teal), a sloped
scrap glacis with spare track links on it, one headlight (the other lost), mismatched skirt plates over the tracks (rust,
scrap grey and teal, gaps between them), a stowage rack offset to the right of the engine deck (a jerry can, a crate, a
rolled tarp), the exhaust on the left. The turret: a low welded box with a cut-off front and a bustle plate, a rust patch on
its left cheek, a short cannon with a thick sleeve, the commander's hatch and a whip aerial. Faded olive and teal, worn.
64 x 48 design units (data.js 16 x 12 px).
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit
from mathutils import Vector, Matrix
import bpy

M = kit.setup('rebels')
H = Part('hull')
DECK, YS = 18.0, 17.0
XR, XG, XN = -30.0, 18.0, 33.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(XR, YS, 7.0), (XR, YS, DECK - 0.6), (XR + 0.6, YS - 0.6, DECK), (XG, YS - 0.6, DECK),
                                                       (XN, YS, 10.0), (XN - 1.0, YS, 6.0), (XR, YS, 6.0)]], M.GREY)                     # the scrap hull
H.box(((XR + XG) / 2 - 1.0, 0, DECK + 0.4), (XG - XR - 2.0, 2 * YS - 1.6, 0.8), M.TEAM)                          # the deck (team)
GA_ = math.atan2(DECK - 10.0, XN - XG); GF = Matrix.Translation((XG, 0, DECK)) @ Matrix.Rotation(GA_, 4, 'Y'); GL = math.hypot(XN - XG, DECK - 10.0)
H.box((GL / 2, 0, 0.1), (GL - 0.6, 2 * YS - 2.0, 0.5), M.RUST, F=GF)                                             # the welded glacis plate
for k, y in enumerate((-7.0, -2.4, 2.2)):
    H.box((GL * 0.55, y, 0.7), (6.0, 3.8, 0.8), M.TRACK, F=GF)                                                   # spare links
    for dx in (-2.0, 0.0, 2.0): H.box((GL * 0.55 + dx, y, 1.2), (0.5, 4.0, 0.4), M.STEEL, F=GF)
for (x, y) in ((4.0, -12.0), (11.0, 9.0), (GL - 2.0, 0.0)): H.box((x, y, 0.4), (0.4, 4.0, 0.3), M.DK, F=GF)        # weld beads
kit.lamp(H, M, (XN - 2.6, 11.0, 12.8), 1, r=1.2)                                                                  # the one headlight
H.box((XN - 2.6, -11.0, 12.6), (1.2, 2.4, 1.2), M.DK)                                                             # (the other's empty bracket)
H.box((XN + 0.4, 0, 7.4), (1.4, 18.0, 2.4), M.DK)
for s in (1, -1): H.cyl((XN + 1.2, s * 7.0, 7.4), 0.9, 1.8, M.RUST, 'Y', seg=10)
# skirts: odd plates hung over the tracks, gaps between them
PLATES = [(-27.0, -15.0, M.RUST), (-13.6, -3.0, M.GREY), (-1.4, 8.6, M.TEAM), (11.0, 24.0, M.RUST)]
for s in (1, -1):
    for i, (x0, x1, m) in enumerate(PLATES if s > 0 else PLATES[::-1]):
        xa, xb = (x0, x1) if s > 0 else (-x1 + 2.0, -x0 + 2.0)
        z = DECK - 3.6 + (0.6 if i % 2 else -0.4)
        H.box(((xa + xb) / 2, s * (YS + 2.8), z), (xb - xa, 0.6, 6.4 + (i % 2) * 0.8), m, rx=s * 0.04 * (1 if i % 2 else -1))
        for x in (xa + 1.0, xb - 1.0): H.cyl((x, s * (YS + 3.15), z + 2.4), 0.4, 0.4, M.DK, 'Y', seg=8)
    H.box(((XR + XN) / 2, s * (YS + 1.4), DECK - 0.6), (XN - XR - 2.0, 3.0, 0.6), M.GREY)                         # the guard they hang from
# the engine deck at the back: a grille, the exhaust on the left, the stowage rack on the right
kit.grille(H, M, (-22.0, 3.0, DECK + 0.9), 10.0, 14.0, n=8, along='X')
H.cyl((XR - 0.4, 10.0, DECK - 2.0), 1.4, 6.0, M.RUST, 'X', seg=14); H.cyl((XR - 3.4, 10.0, DECK - 2.0), 1.1, 0.4, M.BLK, 'X', seg=12)
RX, RY = -21.0, -12.0
for (x, y) in ((RX - 7.0, RY - 3.0), (RX + 7.0, RY - 3.0), (RX - 7.0, RY + 3.0), (RX + 7.0, RY + 3.0)): H.box((x, y, DECK + 3.0), (0.6, 0.6, 5.0), M.STEEL)
for z in (DECK + 1.2, DECK + 5.4):
    for y in (RY - 3.0, RY + 3.0): H.box((RX, y, z), (14.6, 0.5, 0.5), M.STEEL)
kit.jerry(H, M, (RX + 3.6, RY - 0.6, DECK + 3.6), mi=M.RUST)
H.box((RX - 2.4, RY, DECK + 3.0), (4.4, 5.0, 4.0), M.WOOD); H.box((RX - 2.4, RY, DECK + 5.05), (4.6, 5.2, 0.3), M.DK)
H.cyl((RX, RY, DECK + 7.6), 2.0, 13.0, M.CANV, 'X', seg=16)
for x in (RX - 4.0, RX + 4.0): H.cyl((x, RY, DECK + 7.6), 2.15, 0.8, M.STRAP, 'X', seg=16)
H.box((XR - 0.3, -13.0, 14.0), (0.6, 2.4, 1.4), M.REDL)
kit.tracks(H, M, [-20.0 + i * 10.0 for i in range(5)], 4.2, [(-26.4, 7.4, 3.2), (27.4, 8.2, 3.6)], yt=16.6, tw=7.4, rollers=(-12.0, 8.0), roller_z=11.8, wheel_face=20.2, spokes=5)
hull = H.finish(0.45)

T = Part('turret')
T.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(-14.0, 12.0, 0.0), (8.0, 12.0, 0.0), (12.0, 9.0, 0.0), (12.0, 8.0, 4.6), (8.0, 11.0, 7.6), (-14.0, 11.0, 7.6)]], M.TEAM)   # the welded box
T.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(-14.0, 8.0, 0.5), (-19.0, 8.0, 0.5), (-14.0, 8.0, 6.6), (-18.4, 8.0, 5.8)]], M.GREY)   # bustle plate
T.box((-2.0, 11.4, 3.7), (7.0, 0.5, 5.4), M.RUST)                                                                 # the rust patch on the left cheek
for (x, z) in ((-5.0, 1.4), (1.0, 1.4), (-5.0, 6.0), (1.0, 6.0)): T.cyl((x, 11.75, z), 0.35, 0.3, M.DK, 'Y', seg=6)
for s in (1, -1):
    T.box((-3.0, s * 10.8, 7.65), (21.0, 0.6, 0.3), M.DK)                                                       # weld seams
    T.box((-8.0, s * 12.0, 3.8), (4.0, 0.6, 3.2), M.STEEL)                                                       # lifting eyes / hooks
T.box((11.0, 0, 2.9), (4.0, 12.0, 5.8), M.TEAMD)                                                                  # the cut-off front, the mantlet
kit.hatch(T, M, (-6.0, -4.0, 7.6), 3.4, M.TEAMD)
kit.periscope(T, M, (3.0, 5.0, 7.6), 0.0, 2.2)
kit.aerial(T, M, (-12.0, -8.0, 7.6), 18.0)
T.box((-16.0, 0, 6.9), (4.0, 12.0, 0.6), M.STEEL)                                                                # a rail on the bustle
turret = T.finish(0.4)
GA = (13.0, 0.0, 3.4)
B = Part('barrel')
B.cyl((4.0, 0, 0), 2.8, 8.0, M.GREY, 'X', seg=20)                                                                 # the thick sleeve
for x in (1.2, 6.8): B.cyl((x, 0, 0), 3.05, 0.8, M.DK, 'X', seg=20)
B.cyl((16.0, 0, 0), 1.6, 20.0, M.GUN, 'X', seg=18)
B.cyl((26.6, 0, 0), 2.0, 2.0, M.GMET, 'X', seg=18); B.cyl((27.7, 0, 0), 1.0, 0.4, M.BLK, 'X', seg=12)
barrel = B.finish(0.3)
RH.rig([hull], [turret], [barrel], turret_at=(-4.0, 0.0, DECK + 0.8), gun_at=GA)
RH.run([], prod=None)
