"""Soviet Submarine, HUD portrait model (Phase 2.7, agent I). Offline only: the game's Submarine stays models.js subModel.

The game's design, detailed: a long black cigar of a hull, low in the water (surfaced, decks awash: shown as it is when it
fires and is revealed), a tall streamlined sail (conning tower) with the side's colour on its top, a periscope and a mast above
it, diving planes on the sail and at the stern, an upper rudder, a red marking forward on the casing. Torpedoes as data.js gives
them (the tube shutters at the bow, under the water). Added detail (an original design in the spirit of a Cold War diesel-electric
patrol submarine, no real boat copied, no hull numbers or text): a raised casing along the top with its non-skid deck, rows of
free-flooding holes, hatches, a retractable capstan and cleats, the safety track; the sail's bridge cockpit and windows, rungs up
its side, its masts (attack and search periscopes, a snorkel head, a radar mast, a whip aerial) and navigation lights; rubber
anechoic tiles on the hull (their joints), a hydrophone fairing, the stern planes awash. Afloat in the studio's water: the water
washes over the low hull; foam at the waterline, more at the bow. Design units: the game's model x 4, about 128 long.
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit, dkit, navkit as N
from dkit import strut, tube, ring, sloft, band, section, surf, seam_line
from mathutils import Vector, Matrix
import bpy

FAC = 'soviets'
M = kit.setup(FAC); N.ship_mats(M, FAC)
# the hull's finish: the game's near-black (#262b2f) as matte rubber tiles; the casing a touch lighter (#363c41); the sail's steel
M.SUBH = N.add_mat('sub_hull', tuple(v * 0.7 for v in N.lin('#262b2f')), 0.12, 0.62, edge=ST['edge'] * 0.55, dark=ST['dark'], mottle=ST['mottle'] * 1.5,
                   grain=ST['grain'] * 1.4, ao=ST['ao'], panel=0.12, grad=ST['grad'], wear=ST['wear'] * 0.25)
M.SUBC = N.add_mat('sub_casing', tuple(v * 0.72 for v in N.lin('#363c41')), 0.25, 0.56, edge=ST['edge'] * 0.65, dark=ST['dark'], mottle=ST['mottle'] * 1.4,
                   grain=ST['grain'] * 1.3, ao=ST['ao'], panel=0.1, grad=ST['grad'], wear=ST['wear'] * 0.4)
M.SUBW = N.add_mat('sub_wet', tuple(v * 0.55 for v in N.lin('#262b2f')), 0.2, 0.2,   # (Phase 2.8: glossier, 0.28 -> 0.2)
                   edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 1.2, grain=ST['grain'], ao=ST['ao'])
P = Part('hull')
CZ = -5.0; SINK = 1.6                     # (the model is built with its axis at CZ, then set SINK lower: decks awash)
HULL = [(-66.0, CZ + 1.2, 0.5, 0.5, 0.5, 2), (-62.0, CZ + 1.0, 3.6, 3.6, 3.6, 2), (-52.0, CZ + 0.5, 7.6, 7.6, 7.6, 2), (-36.0, CZ, 10.8, 10.8, 10.8, 2),
        (-16.0, CZ, 12.2, 12.2, 12.2, 2), (22.0, CZ, 12.2, 12.2, 12.2, 2), (40.0, CZ, 11.2, 11.0, 11.0, 2), (52.0, CZ, 8.4, 8.2, 8.2, 2),
        (58.5, CZ, 4.6, 4.6, 4.6, 2), (61.0, CZ, 0.6, 0.6, 0.6, 2)]
# (below the water the hull is flattened: only the part above the waterline is ever seen, and a deep keel would show past the
# near edge of the studio's small patch of water at the portrait's low angle)
HULL = [(x, cz, ry, rt, min(rb, 1.6), pe) for (x, cz, ry, rt, rb, pe) in HULL]
sloft(P, HULL, M.SUBH, n=48, sub=6)
# the anechoic tiles' joints: rings round the hull and lines along it (fine, dark), above the water
for x in [-48.0 + k * 6.0 for k in range(17)]: band(P, HULL, x, 0.18, M.BLK, grow=0.03, n=48)
for ang in (0.35, 0.7, 1.0, math.pi - 0.35, math.pi - 0.7, math.pi - 1.0): seam_line(P, M, HULL, -50.0, 54.0, ang, grow=0.03, w=0.16, h=0.08, n=30)
# the wet band at the waterline (darker, glossier)
for sg in (1, -1):
    pts = []
    for k in range(41):
        x = -54.0 + k * 2.6; s = section(HULL, x, sub=24); ry, rt = s[2], s[3]
        if rt <= SINK - CZ + 0.6: continue
        y = ry * math.sqrt(max(0.0, 1 - ((SINK - CZ) / rt) ** 2)); pts.append(Vector((x, sg * (y + 0.05), SINK + 0.55)))
    for a, b in zip(pts, pts[1:]):
        d = b - a; F = Matrix.Translation((a + b) / 2) @ d.to_track_quat('X', 'Z').to_matrix().to_4x4()
        P.box((0, 0, 0), (d.length + 0.1, 0.35, 1.2), M.SUBW, F=F)

# ---- the casing: a raised, flat-topped deck along the top, its free-flooding holes, hatches, the red marking --------------
CAS = [(-50.0, 4.2, 0.6, 1.4, 2.0, 4), (-44.0, 5.6, 3.6, 2.4, 2.4, 4), (-30.0, 6.2, 4.6, 2.6, 2.6, 4), (30.0, 6.2, 4.6, 2.6, 2.6, 4),
       (42.0, 5.6, 4.0, 2.4, 2.4, 4), (50.0, 3.8, 1.6, 1.8, 2.0, 4), (53.0, 2.8, 0.4, 0.6, 0.8, 4)]
sloft(P, CAS, M.SUBC, n=28, sub=5)
ZC = 6.2 + 2.6                                                                                   # the casing's deck
for x in [-36.0 + k * 3.0 for k in range(24)]:
    if -6.0 < x < 26.0: continue
    for sg in (1, -1):
        p = surf(CAS, x, math.pi / 2 - sg * 1.35, grow=0.02)
        P.box(tuple(p), (1.6, 0.3, 0.55), M.BLK, rx=sg * 0.3)                                     # free-flooding holes
for x in [-40.0 + k * 4.0 for k in range(22)]:
    for sg in (1, -1): P.box((x, sg * 3.9, ZC + 0.02), (0.2, 0.25, 0.05), M.BLK)
for x in (-40.0, -20.0, 30.0, 40.0): P.box((x, 0, ZC + 0.04), (0.18, 8.0, 0.06), M.BLK)         # the casing's panel joints
for x in [-44.0 + k * 1.2 for k in range(76)]:
    if -5.0 < x < 25.0: continue
    P.box((x, 0, ZC + 0.05), (0.7, 0.35, 0.1), M.GMET)                                            # the safety track along the centreline
P.box((38.0, 0, ZC + 0.06), (10.0, 6.4, 0.12), M.TEAM)                                           # the red marking forward (the game's)
for (x, r) in ((-32.0, 1.6), (34.0, 1.6), (46.0, 1.2)):                                          # hatches (the forward escape, the torpedo loading hatch)
    P.cyl((x, 0, ZC + 0.15), r + 0.4, 0.3, M.DK, 'Z', seg=20); P.cyl((x, 0, ZC + 0.4), r, 0.35, M.SUBC, 'Z', seg=20)
    P.box((x - r * 0.7, 0, ZC + 0.6), (0.5, 1.0, 0.25), M.GMET)
P.box((-40.0, 0, ZC + 0.3), (5.0, 3.0, 0.4), M.SUBC); P.box((-40.0, 0, ZC + 0.52), (4.4, 2.4, 0.1), M.BLK)   # the after hatch (a long one)
for (x, sg) in ((44.0, 1), (44.0, -1), (-46.0, 1), (-46.0, -1)): N.cleat(P, M, (x, sg * 3.0, ZC), s=0.7)
N.capstan(P, M, (48.0, 0, ZC - 0.6), r=0.9)
# the hydrophone fairing on the bow's top, the bow planes (folded against the casing), the torpedo tube shutters (just awash)
sloft(P, [(48.0, 6.0, 0.4, 0.4, 0.4, 2), (50.0, 6.0, 2.0, 1.4, 1.4, 2), (54.0, 5.0, 2.2, 1.4, 1.4, 2), (57.0, 3.0, 0.6, 0.4, 0.4, 2)], M.SUBC, n=18, sub=3)
for sg in (1, -1):
    P.hull([(40.0, sg * 4.6, 6.0), (46.0, sg * 4.6, 5.6), (40.0, sg * 5.0, 6.6), (46.0, sg * 5.0, 6.2), (41.0, sg * 6.2, 5.4), (45.0, sg * 6.2, 5.2)], M.SUBC)
    p = surf(HULL, 57.0, math.pi / 2 - sg * 0.9, grow=0.02)
    P.box(tuple(p), (2.0, 0.4, 1.0), M.BLK, rz=sg * 0.6)

# ---- the sail: a tall streamlined tower; its top in the side's colour, the bridge cockpit and windows, the masts ----------
SX0, SX1, ST_, SZ0, SZ1 = -4.0, 24.0, 6.4, ZC - 1.0, 31.0
N.prism(P, N.foil(SX0, SX1, ST_, n=28), SZ0, SZ1 - 4.0, M.SUBC, top_scale=0.92, top_shift=(-0.8, 0.0))
N.prism(P, N.foil(SX0 - 0.8, SX1 - 0.8, ST_ * 0.92, n=28), SZ1 - 4.0, SZ1, M.TEAM, top_scale=0.97, top_shift=(-0.3, 0.0))
# a fairing at the sail's foot, blending it into the casing
N.prism(P, N.foil(SX0 - 3.0, SX1 + 3.0, ST_ + 1.6, n=28), ZC - 1.6, ZC + 1.2, M.SUBC, top_scale=0.86)
# the bridge cockpit: a well in the top forward, its windscreen, the dark windows on the front
P.box((17.5, 0, SZ1 - 0.2), (6.0, 6.4, 0.6), M.BLK)
P.hull([(20.8, -3.6, SZ1), (20.8, 3.6, SZ1), (21.6, -3.0, SZ1 + 1.6), (21.6, 3.0, SZ1 + 1.6), (20.2, -3.6, SZ1), (20.2, 3.6, SZ1), (20.6, -3.0, SZ1 + 1.6),
        (20.6, 3.0, SZ1 + 1.6)], M.GLASS)
for sg in (1, -1):
    for k in range(3): P.box((19.5 - k * 2.6, sg * (ST_ * 0.92 * 0.92 + 0.1), SZ1 - 6.0), (1.8, 0.3, 1.0), M.GLASS)   # bridge windows down the sides
    for k in range(7): strut(P, (3.0, sg * 4.6, SZ0 + 2.5 + k * 2.4), (3.0, sg * 5.4, SZ0 + 2.5 + k * 2.4), 0.12, M.GMET, seg=5)   # rungs
    P.box((14.0, sg * 6.1, SZ1 - 9.0), (0.8, 0.3, 0.8), M.REDL if sg < 0 else M.GRNL)            # side lights
    P.box((5.0, sg * (ST_ * 0.97 + 0.12), SZ1 - 14.0), (2.4, 0.25, 3.6), M.DK)                     # a door in the side
# the sail planes (the game's): on the sail's sides, a little below the top
for sg in (1, -1):
    P.hull([(12.0, sg * 5.8, 20.0), (5.0, sg * 5.8, 20.0), (12.0, sg * 5.8, 21.4), (5.0, sg * 5.8, 21.4), (10.0, sg * 15.0, 20.4), (6.0, sg * 15.0, 20.4),
            (10.0, sg * 15.0, 21.0), (6.5, sg * 15.0, 21.0)], M.SUBC)
    P.box((8.0, sg * 15.0, 20.7), (4.2, 0.3, 0.8), M.DK)
# the masts through the sail's top: attack and search periscopes (the game's two), a snorkel head, the radar mast, a whip
for (x, y, h, r, mi) in ((14.0, 0.0, 13.0, 0.55, M.GMET), (10.6, 1.2, 10.0, 0.75, M.GMET), (6.0, -1.0, 8.0, 1.1, M.SUBC), (2.0, 0.0, 9.0, 0.8, M.SUBC)):
    P.cyl((x, y, SZ1 + h / 2), r * 1.3, 1.0, M.DK, 'Z', seg=14)
    P.cyl((x, y, SZ1 + h / 2), r, h, mi, 'Z', seg=14)
P.box((14.0, 0, SZ1 + 13.4), (1.6, 0.9, 1.2), M.GMET); P.box((14.85, 0, SZ1 + 13.4), (0.15, 0.6, 0.7), M.GLASS)   # the attack periscope's head
P.cyl((10.6, 1.2, SZ1 + 10.6), 1.0, 1.4, M.GMET, 'Z', seg=14); P.box((11.5, 1.2, SZ1 + 10.6), (0.2, 1.1, 0.8), M.GLASS)
P.box((6.0, -1.0, SZ1 + 8.6), (3.4, 2.4, 1.6), M.SUBC); P.box((7.75, -1.0, SZ1 + 8.6), (0.2, 2.0, 1.0), M.BLK)   # the snorkel's head valve
P.box((2.0, 0.0, SZ1 + 9.6), (1.4, 3.6, 1.4), M.SUBC)                                             # the radar's head
for k in range(4): P.box((2.75, -1.2 + k * 0.8, SZ1 + 9.6), (0.12, 0.3, 1.0), M.DK)
N.whip(P, M, (-1.5, 1.6, SZ1), 9.0, r=0.12, tilt=(-0.1, 0.02))
P.cyl((-2.0, 0, SZ1 + 0.4), 0.45, 0.8, M.GLOWT, 'Z', seg=10)                                      # the stern light on the sail

# ---- the stern: the cruciform planes awash, the upper rudder (the game's), its hinge line ------------------------------------
for sg in (1, -1):
    zp = CZ + 5.6 + SINK
    P.hull([(-50.0, sg * 6.5, zp), (-60.0, sg * 3.2, zp), (-50.0, sg * 6.5, zp + 1.0), (-60.0, sg * 3.2, zp + 0.8), (-55.0, sg * 17.0, zp + 0.4),
            (-59.6, sg * 17.0, zp + 0.4), (-55.4, sg * 17.0, zp + 0.8), (-59.6, sg * 17.0, zp + 0.8)], M.SUBC)
    P.box((-59.2, sg * 11.0, zp + 0.6), (0.3, 11.0, 0.7), M.DK)                                   # the planes' hinge
    P.box((-57.4, sg * 17.1, zp + 0.6), (4.4, 0.3, 0.6), M.DK)
N.prism(P, N.foil(-62.0, -53.0, 0.7, n=16), CZ + 8.0, 13.0, M.SUBC, top_scale=0.85, top_shift=(-1.6, 0.0))   # the upper rudder
P.box((-60.6, 0, 9.0), (0.3, 1.6, 8.0), M.DK, ry=0.2)
P.cyl((-63.0, 0, CZ + 1.3), 0.7, 3.0, M.SUBC, 'X', seg=12)                                        # the towed sonar's fairing at the tail

hull = P.finish(0.2)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
hull.location.z = -SINK
# the waterline: where the hull's section crosses z 0 (and the stern planes', the rudder's), for the foam
out = []
for k in range(60):
    x = -60.0 + k * 2.0; s = section(HULL, x, sub=24); ry, rt = s[2], s[3]
    if rt > SINK - CZ + 0.2: out.append((x, ry * math.sqrt(max(0.0, 1 - ((SINK - CZ) / rt) ** 2))))
outline = [(out[0][0] - 1.0, 0.0)] + out + [(out[-1][0] + 1.5, 0.0)] + [(x, -y) for (x, y) in reversed(out)]
class _H: pass
Hs = _H(); Hs.x0, Hs.x1, Hs.hw = -66.0, 61.0, 12.2
# (outline counter-clockwise from the stern: up the port side to the bow, back down the starboard side)
N.afloat(Hs, FAC, a=90.0, b=58.0, cx=-2.0, foam_w=2.7, foam_k=(3.3, 2.7), outline=outline, strength=1.15, sheen_k=2.15)   # (Phase 2.8: foam
# 0.95 -> 1.15 and a little wider, the water's sheen 1.7 -> 2.15: the waterline and the reflections a touch stronger)
RH.run([], prod=None)
