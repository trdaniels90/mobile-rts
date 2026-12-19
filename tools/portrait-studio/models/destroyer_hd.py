"""Allied Destroyer, HUD portrait model (Phase 2.7, agent I). Offline only: the game's Destroyer stays models.js destroyerModel
and shipTurret('destroyer').

The game's design, detailed: a long grey steel hull with a fine flared bow and a transom stern, the side's colour in a band under
the deck edge; a tall forward bridge block (light deckhouse paint) with its window band, bridge wings and the roof in the side's
colour, an upper bridge; a funnel with a sooty top and a band in the side's colour; a lattice mast on the bridge carrying a radar
dish and a masthead light; a low aft deckhouse; the helicopter spot on the quarterdeck; depth-charge racks at the stern; a jack
staff at the bow. The armament as data.js gives it: the box launcher of four missile tubes on a turntable, tipped up a little
(the game's turret), forward of the bridge on a raised barbette; the depth charges. Added detail (an original design in the spirit
of a 1970s-80s Western escort, no real ship copied, no hull numbers or text): anchors in their hawse pipes, chain, capstans,
bollards, guard rails, life raft canisters, a rigid inflatable boat on davits, ventilators, watertight doors, ladders, scuttles,
searchlights, whip aerials, the air-search array, plate seams and a little rust weeping from the scuppers. Afloat in the studio's
water (navkit.afloat). Design units: 4 to a game pixel (the game's model x 4), about 172 long.
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit, dkit, navkit as N
from dkit import strut, tube, ring
from mathutils import Vector, Matrix
import bpy

FAC = 'allies'
M = kit.setup(FAC); N.ship_mats(M, FAC)
P = Part('hull')
D = 16.0                                   # the main deck amidships (the game's 4)
Hh = N.hull(P, M, -80.0, 92.0, 22.0, D, draft=5.0, bow=0.42, sheer=7.0, flare=0.16, transom=0.86, rake=0.5, band=(4.2, 2.2), boot=2.4)
dz = Hh.deck_z
N.hull_seams(P, M, Hh, [-60.0, -40.0, -20.0, 0.0, 20.0, 40.0, 60.0, 76.0], z0=0.8)
N.strake(P, M, Hh, -78.0, 78.0, 7.0, t=0.28, h=0.28)
N.strake(P, M, Hh, -79.0, 88.0, dz(0) - 0.35, mi=M.HULLD, t=0.5, h=0.7)            # the deck edge's rubbing strip
for sg in (1, -1):
    N.portholes(P, M, [(x, sg * (Hh.half(x, 10.5) + 0.12), 10.5) for x in (-44, -40, -8, -4, 0, 4, 8, 30, 34, 38)], 'Y', r=0.5)
    N.streaks(P, M, Hh, [-70.0, -62.0, -44.0, -30.0, -14.0, -6.0, 12.0, 26.0, 44.0, 56.0], side=sg, seed=4 if sg > 0 else 9)
    N.streaks(P, M, Hh, [76.0], side=sg, top=dz(76.0) - 4.6, length=(4.0, 6.0), seed=21)   # from the hawse pipe
    for x in (-66.0, -14.0, 18.0): P.box((x, sg * (Hh.half(x, dz(x) - 1.0) + 0.15), dz(x) - 1.0), (1.6, 0.35, 0.7), M.BLK)   # scuppers
# the deck's walkway lines and a few plate seams on the deck
for x in (-50.0, -26.0, 30.0, 52.0): P.box((x, 0, dz(x) + 0.03), (0.25, 36.0 if x < 40 else 26.0, 0.06), M.DECKD)

def deck_box(x0, x1, y0, y1, z1, mi, z0=None):
    z0 = (min(dz(x0), dz(x1)) - 0.8) if z0 is None else z0
    P.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), mi)

# ---- the bow: the breakwater, the anchors, chain, capstans, bollards, the jack staff ------------------------------------
for sg in (1, -1):
    N.anchor(P, M, Hh, 76.0, side=sg, s=1.3)
    N.capstan(P, M, (70.0, sg * 4.5, dz(70.0)), r=1.5)
    N.chain(P, M, (71.5, sg * 4.5, dz(71.5) + 0.3), (77.5, sg * 7.0, dz(77.5) + 0.3))
    N.bollard(P, M, (62.0, sg * 10.5, dz(62.0)), rz=0.15 * sg)
    N.bollard(P, M, (-6.0, sg * 17.5, dz(-6.0)))
    N.bollard(P, M, (-70.0, sg * 15.5, dz(-70.0)))
    N.cleat(P, M, (30.0, sg * 18.0, dz(30.0)))
    N.cleat(P, M, (-56.0, sg * 18.0, dz(-56.0)))
P.box((81.0, 0, dz(81.0) - 0.2), (8.0, 3.0, 1.2), M.HULLD)                                   # the bow's chock and stem fitting
strut(P, (86.0, 0, dz(86.0)), (87.0, 0, dz(86.0) + 11.0), 0.3, M.HOUSED, seg=8)               # the jack staff (no flag)
P.cyl((87.05, 0, dz(86.0) + 11.2), 0.45, 0.4, M.GMET, 'Z', seg=8)
# the breakwater: a low V of plate across the foredeck, braced
for sg in (1, -1):
    a = Vector((62.0, 0, dz(62.0))); b = Vector((54.0, sg * 16.0, dz(54.0)))
    d = b - a; F = Matrix.Translation((a + b) / 2 + Vector((0, 0, 1.4))) @ d.to_track_quat('X', 'Z').to_matrix().to_4x4()
    P.box((0, 0, 0), (d.length, 0.4, 2.8), M.HULL, F=F)
    for k in range(4):
        p = a.lerp(b, (k + 0.5) / 4); P.hull([tuple(p + Vector((0, 0, 0))), tuple(p + Vector((0, 0, 2.6))), tuple(p + Vector((-2.2, 0, 0))),
                                              tuple(p + Vector((0.0, 0.3, 0))), tuple(p + Vector((0, 0.3, 2.6))), tuple(p + Vector((-2.2, 0.3, 0)))], M.HULLD)

# ---- the barbette and the box launcher (the game's turret: four tubes in a box on a turntable, tipped up) ----------------
LX, LZ = 38.0, dz(38.0) + 6.0
P.cyl((LX, 0, (dz(LX) + LZ) / 2 - 0.4), 10.5, LZ - dz(LX) + 0.8, M.HULL, 'Z', seg=40)          # the barbette
P.cyl((LX, 0, LZ + 0.15), 10.9, 0.3, M.HULLD, 'Z', seg=40)
N.railing(P, M, [(LX + 10.2 * math.cos(a), 10.2 * math.sin(a), LZ + 0.3) for a in [math.radians(t) for t in range(-150, 151, 15)]], h=2.0, step=3.0)
P.cyl((LX, 0, LZ + 1.0), 7.2, 1.6, M.GMET, 'Z', seg=36)                                      # the turntable
P.cyl((LX, 0, LZ + 1.9), 6.6, 0.4, M.HULLD, 'Z', seg=36)
TIP = 0.12
F = Matrix.Translation((LX, 0, LZ + 2.2)) @ Matrix.Rotation(-TIP, 4, 'Y')
for sg in (1, -1):   # the trunnion arms
    P.box((0.5, sg * 7.0, 2.6), (7.0, 1.6, 5.4), M.HULLD, F=F)
    P.cyl((0.5, sg * 7.8, 4.0), 1.5, 0.6, M.GMET, 'Y', seg=16, F=F)
P.box((1.0, 0, 5.6), (24.0, 12.0, 7.8), M.HOUSED, F=F)                                         # the launcher box
P.box((1.0, 0, 9.8), (24.4, 12.4, 0.7), M.TEAM, F=F)                                           # its lid in the side's colour
for sg in (1, -1):
    P.box((1.0, sg * 6.1, 5.6), (22.0, 0.3, 0.3), M.DK, F=F)                                   # stiffening ribs on the sides
    for x in (-7.0, -1.0, 5.0, 10.0): P.box((x, sg * 6.15, 5.6), (0.35, 0.3, 7.0), M.DK, F=F)
    P.box((-4.0, sg * 6.2, 4.0), (5.0, 0.3, 3.0), M.HOUSE, F=F)                                # access panel
for (yy, zz) in ((-2.9, 3.6), (2.9, 3.6), (-2.9, 7.4), (2.9, 7.4)):                            # the four tube mouths (frangible covers)
    P.box((13.1, yy, zz), (0.4, 5.0, 3.2), M.DK, F=F)
    P.box((13.25, yy, zz), (0.2, 4.4, 2.6), M.PAINTW, F=F)
    P.box((13.35, yy, zz), (0.12, 4.0, 0.18), M.BLK, F=F)
P.box((-11.6, 0, 5.6), (0.6, 12.6, 8.2), M.DK, F=F)                                            # the blast-door end
for (yy, zz) in ((-2.9, 3.6), (2.9, 3.6), (-2.9, 7.4), (2.9, 7.4)): P.cyl((-12.0, yy, zz), 1.3, 0.4, M.GMET, 'X', seg=14, F=F)

# ---- the bridge block: windows, wings, the roof in the side's colour, the upper bridge -----------------------------------
BX0, BX1, BY, BZ = -12.0, 24.0, 16.0, 44.0
deck_box(BX0, BX1, -BY, BY, BZ - 6.0, M.HOUSE)
deck_box(BX0 + 4.0, BX1 - 1.0, -BY + 0.5, BY - 0.5, BZ, M.HOUSE, z0=BZ - 6.5)                  # (the pilot house above, set in)
P.box(((BX0 + BX1) / 2 + 1.0, 0, BZ - 6.0 + 0.2), (BX1 - BX0 + 2.0, 2 * BY + 1.0, 0.4), M.HOUSED)   # a deck ledge
N.window_band(P, M, BX1 - 1.0 + 0.0, -13.5, 13.5, BZ - 4.6, BZ - 1.2, 7, rake=0.8, face=1)
for sg in (1, -1):
    N.side_windows(P, M, 4.0, 18.0, sg * (BY - 0.5), BZ - 4.4, BZ - 1.6, 4, side=sg)
    # the bridge wings: open platforms out to the deck edge, a bulwark, a searchlight, a pelorus
    P.box((16.0, sg * (BY + 4.0), BZ - 6.2), (10.0, 8.0, 0.6), M.HOUSED)
    P.box((16.0, sg * (BY + 7.8), BZ - 4.9), (10.0, 0.4, 2.2), M.HOUSE)
    P.box((20.8, sg * (BY + 4.0), BZ - 4.9), (0.4, 8.0, 2.2), M.HOUSE)
    for x in (12.0, 20.0): strut(P, (x, sg * (BY + 6.8), BZ - 6.4), (x, sg * (BY + 0.5), BZ - 12.0), 0.35, M.HOUSED, seg=8)
    N.searchlight(P, M, (14.0, sg * (BY + 5.5), BZ - 5.9), rz=sg * 0.5, r=1.0)
    P.cyl((18.5, sg * (BY + 3.0), BZ - 4.9), 0.5, 2.0, M.GMET, 'Z', seg=10); P.cyl((18.5, sg * (BY + 3.0), BZ - 3.7), 0.9, 0.5, M.CHROME, 'Z', seg=12)
    N.door(P, M, (-4.0, sg * BY, dz(-4.0)), '+y' if sg > 0 else '-y', w=2.0, h=3.4)
    N.door(P, M, (8.0, sg * BY, BZ - 6.0), '+y' if sg > 0 else '-y', w=1.8, h=3.0)
    N.portholes(P, M, [(x, sg * (BY + 0.1), dz(x) + 6.0) for x in (2.0, 7.0, 12.0, 17.0)], 'Y', r=0.55)
    N.vladder(P, M, (-10.0, sg * BY, BZ - 6.0), 6.0, along='x', face=sg, off=0.4)
    N.raft(P, M, (-6.0, sg * (BY + 2.6), dz(-6.0) + 6.6), rz=0.0, L=4.0, r=1.1)               # rafts on brackets on the block's side
    P.box((-6.0, sg * (BY + 1.2), dz(-6.0) + 6.5), (4.4, 2.6, 0.4), M.HOUSED)
    N.life_ring(P, M, (22.0, sg * (BY + 0.2), dz(22.0) + 8.0), side=sg)
# the roof in the side's colour (overhanging, as the game's), the upper bridge, the visors
P.box(((BX0 + BX1) / 2 + 0.5, 0, BZ + 0.6), (BX1 - BX0 + 3.0, 2 * BY + 2.0, 1.2), M.TEAM)
P.box(((BX0 + BX1) / 2 + 0.5, 0, BZ - 0.05), (BX1 - BX0 + 2.6, 2 * BY + 1.6, 0.3), M.TEAMD)
UX0, UX1, UY, UZ = -4.0, 16.0, 10.0, BZ + 8.0
deck_box(UX0, UX1, -UY, UY, UZ, M.HOUSED, z0=BZ + 1.2)
P.box(((UX0 + UX1) / 2, 0, UZ + 0.35), (UX1 - UX0 + 1.0, 2 * UY + 1.0, 0.7), M.HOUSE)
N.window_band(P, M, UX1, -7.0, 7.0, UZ - 4.8, UZ - 2.0, 4, rake=0.5, face=1)
N.railing(P, M, [(BX1 + 0.6, -BY - 0.4, BZ + 1.2), (BX1 + 0.6, BY + 0.4, BZ + 1.2)], h=2.0, step=3.4)
for sg in (1, -1):
    N.railing(P, M, [(BX0 - 0.8, sg * (BY + 0.4), BZ + 1.2), (BX1 + 0.6, sg * (BY + 0.4), BZ + 1.2)], h=2.0, step=3.4)
    N.dish(P, M, (12.0, sg * 6.0, UZ + 2.8), r=1.8, face=(1, sg * 0.6, 0.25))                  # the fire-control directors
    P.cyl((12.0, sg * 6.0, UZ + 1.0), 1.4, 2.0, M.HOUSED, 'Z', seg=16)
    N.whip(P, M, (-2.0, sg * 9.0, UZ + 0.7), 12.0, r=0.14, tilt=(-0.08, sg * 0.05))
    N.vent(P, M, (BX0 + 2.0, sg * 12.0, BZ + 1.2), r=0.9, h=1.4)
# the lattice mast on the upper bridge, its yard, the air-search array and the masthead light
lv = N.lattice(P, M, (5.0, 0, UZ + 0.7), (5.0, 0, UZ + 22.0), 7.0, 2.2, levels=5, r=0.28, mi=M.HOUSED)
P.box((5.0, 0, UZ + 14.0), (1.0, 16.0, 0.6), M.HOUSED)                                         # the yard
for sg in (1, -1):
    strut(P, (5.0, sg * 7.6, UZ + 14.0), (5.0, sg * 7.6, UZ + 12.0), 0.15, M.DK, seg=6)
    P.box((5.0, sg * 7.6, UZ + 11.6), (0.8, 0.8, 0.8), M.GLOWT if sg > 0 else M.GRNL)
P.box((5.0, 0, UZ + 22.4), (3.4, 3.4, 0.6), M.HOUSED)
N.radar_array(P, M, (5.0, 0, UZ + 22.6), w=11.0, h=2.2, rz=0.35)
P.cyl((5.0, 0, UZ + 27.0), 0.5, 1.6, M.HOUSED, 'Z', seg=10); P.cyl((5.0, 0, UZ + 28.1), 0.6, 0.6, M.GLOWT, 'Z', seg=10)   # masthead light
# the game's radar dish on its mast: an elliptic dome (a surface-search radome) on a platform behind the array
P.box((-1.0, 0, UZ + 17.6), (5.0, 5.0, 0.5), M.HOUSED)
dkit.sloft(P, [(-3.4, UZ + 19.6, 0.3, 0.3, 0.3, 2), (-2.6, UZ + 19.6, 1.6, 1.6, 1.0, 2), (-1.0, UZ + 19.6, 2.1, 2.1, 1.2, 2), (0.6, UZ + 19.6, 1.6, 1.6, 1.0, 2),
                (1.4, UZ + 19.6, 0.3, 0.3, 0.3, 2)], M.PAINTW, n=20, sub=3)
P.box((-1.0, 0, UZ + 18.4), (1.2, 1.2, 1.6), M.GMET)

# ---- the funnel: an oval stack, the cap's grilles, the sooty top, the band in the side's colour ------------------------------
FX = -30.0
ZB = dz(FX) - 0.5
def oval(sc, dx):
    return [(FX + dx + 10.5 * sc * math.copysign(abs(math.cos(t)) ** 0.7, math.cos(t)), 7.0 * sc * math.copysign(abs(math.sin(t)) ** 0.7, math.sin(t)))
            for t in [2 * math.pi * k / 40 for k in range(40)]]
def fseg(z0, z1, mi, g=0.0):   # a raked, slightly tapering funnel: each band a prism between its two heights
    k0, k1 = (z0 - ZB), (z1 - ZB)
    sc0, sc1 = 1 - k0 * 0.004, 1 - k1 * 0.004
    pts = [(x, y) for (x, y) in oval(sc0 + g, -k0 * 0.16)]
    N.prism(P, pts, z0, z1, mi, top_scale=(sc1 + g) / (sc0 + g), top_shift=(-(k1 - k0) * 0.16, 0.0))
fseg(ZB, 50.0, M.HOUSE); fseg(50.0, 53.0, M.TEAM, 0.012); fseg(53.0, 56.0, M.HOUSE); fseg(56.0, 60.0, M.SOOTN, 0.008)
FT = -(60.0 - ZB) * 0.16
N.prism(P, oval(1 - (60.0 - ZB) * 0.004 - 0.06, FT), 60.0, 60.3, M.BLK)
FX_ = FX + FT
for (dx, rr) in ((-3.4, 2.2), (2.6, 2.2), (-0.4, 1.4)):                                         # the uptakes, their rims
    P.cyl((FX_ + dx, 0, 61.0), rr, 2.4, M.GMET, 'Z', seg=18); P.cyl((FX_ + dx, 0, 62.25), rr * 0.8, 0.2, M.BLK, 'Z', seg=18)
for sg in (1, -1):
    for k in range(5): P.box((FX - 7.0 + k * 2.0, sg * 6.9, 43.0), (1.0, 0.4, 4.0), M.BLK)   # the intake louvres
    
    strut(P, (FX_ + 1.0, sg * 6.0, 57.0), (FX_ + 1.0, sg * 8.4, 59.0), 0.25, M.GMET, seg=6)       # whistle
# the funnel's base casing and the deckhouse it stands on
deck_box(FX - 13.0, FX + 12.0, -12.0, 12.0, dz(FX) + 9.0, M.HOUSE)
P.box((FX - 0.5, 0, dz(FX) + 9.25), (25.6, 24.6, 0.5), M.HOUSED)
for sg in (1, -1):
    N.door(P, M, (FX + 4.0, sg * 12.0, dz(FX)), '+y' if sg > 0 else '-y', w=2.0, h=3.4)
    N.portholes(P, M, [(x, sg * 12.1, dz(x) + 6.0) for x in (FX - 8.0, FX - 4.0)], 'Y', r=0.5)
    N.vent(P, M, (FX + 9.0, sg * 8.0, dz(FX) + 9.5), r=1.0, h=2.2, goose=True, rz=math.pi if sg > 0 else 0.0)
    # the boat deck: a rigid inflatable on its davit beside the funnel (port), rafts (starboard)
    if sg > 0:
        P.box((FX - 1.0, sg * 15.0, dz(FX) + 0.3), (12.0, 4.0, 0.6), M.DECKD)
        N.rhib(P, M, (FX - 1.0, sg * 15.5, dz(FX) + 1.6), L=10.0, w=4.2)
        for x in (FX - 5.5, FX + 3.5): N.davit(P, M, (x, sg * 12.4, dz(FX) + 9.5), 3.4, 5.0, side=sg)
    else:
        for x in (FX - 7.0, FX - 1.5, FX + 4.0): N.raft(P, M, (x, sg * 14.6, dz(FX)), L=4.0, r=1.15)

# ---- the aft deckhouse, the hangar-less flight deck (the helicopter spot), the depth-charge racks ---------------------------
deck_box(-48.0, -36.0, -12.0, 12.0, dz(-40.0) + 12.0, M.HOUSE)
P.box((-42.0, 0, dz(-40.0) + 12.4), (13.0, 25.0, 0.8), M.TEAMD)
for sg in (1, -1):
    N.door(P, M, (-48.0, sg * 6.0, dz(-48.0)), '-x', w=2.0, h=3.4)
    N.portholes(P, M, [(x, sg * 12.1, dz(x) + 7.0) for x in (-45.0, -41.0)], 'Y', r=0.5)
    N.vent(P, M, (-38.0, sg * 6.0, dz(-40.0) + 12.8), r=0.8, h=1.2)
N.searchlight(P, M, (-46.0, 0, dz(-40.0) + 12.8), rz=math.pi, r=1.0)
N.whip(P, M, (-38.0, 0, dz(-40.0) + 12.8), 10.0, r=0.13, tilt=(-0.1, 0.0))
N.railing(P, M, [(-48.4, -12.4, dz(-40.0) + 12.8), (-48.4, 12.4, dz(-40.0) + 12.8)], h=1.8, step=3.0)
# the helicopter spot: a painted touchdown ring and a line-up line (no lettering), deck-edge lights, tie-down points
HX = -64.0
ring(P, (HX, 0, dz(HX) + 0.05), 8.6, 9.4, 0.12, M.PAINTW, n=48, axis='Z')
P.box((HX, 0, dz(HX) + 0.06), (30.0, 0.8, 0.12), M.PAINTW)
P.box((HX + 1.0, 0, dz(HX) + 0.06), (0.8, 10.0, 0.12), M.HAZY)
for (x, y) in [(HX + dx, dy) for dx in (-9.0, -3.0, 3.0, 9.0) for dy in (-6.0, 0.0, 6.0)]: P.cyl((x, y, dz(HX) + 0.05), 0.35, 0.12, M.DK, 'Z', seg=8)
for sg in (1, -1):
    for x in (-76.0, -66.0, -56.0): P.box((x, sg * (Hh.half(x, dz(x)) - 0.9), dz(x) + 0.2), (0.7, 0.5, 0.4), M.GRNL)
# the depth-charge racks on the stern (the game's two racks): inclined rails, the charges, the release gear
for yy in (-13.0, 13.0):
    F2 = Matrix.Translation((-75.0, yy, dz(-75.0) + 0.6)) @ Matrix.Rotation(0.12, 4, 'Y')
    for s2 in (-1, 1): P.box((0, s2 * 1.6, 0.6), (10.0, 0.4, 0.5), M.GMET, F=F2)
    for k in range(4): P.box((-3.8 + k * 2.6, 0, 0.1), (0.5, 3.6, 0.5), M.GMET, F=F2)
    for k in range(4): P.cyl((-3.6 + k * 2.4, 0, 2.0), 1.05, 2.4, M.DRAB, 'Y', seg=16, F=F2)
    for k in range(4): P.cyl((-3.6 + k * 2.4, 0, 2.0), 1.1, 0.25, M.DK, 'Y', seg=16, F=F2)
    P.box((4.8, 0, 1.4), (1.0, 3.8, 2.4), M.HULLD, F=F2)
    for s2 in (-1, 1): strut(P, (-75.0 - 4.6, yy + s2 * 1.6, dz(-75.0) + 1.0), (-75.0 - 4.6, yy + s2 * 1.6, dz(-75.0) + 3.4), 0.18, M.GMET, seg=6)
# the stern: the transom's fittings, the ensign staff (bare), the towing fairlead
strut(P, (-79.2, 0, dz(-79.0)), (-80.6, 0, dz(-79.0) + 8.0), 0.25, M.HOUSED, seg=8)
P.box((-79.6, 0, dz(-79.0) - 0.5), (1.0, 4.0, 1.4), M.HULLD)
for sg in (1, -1): P.box((-80.15, sg * 12.0, 3.4), (0.3, 3.4, 2.4), M.HULLD)                    # the transom's exhaust flaps

# ---- guard rails along the deck edges, the bow to the stern ---------------------------------------------------------------
for sg in (1, -1):
    N.railing(P, M, Hh.edge(-79.0, 56.0, n=30, inset=0.8, side=sg), h=2.6, step=3.6)
    N.railing(P, M, Hh.edge(56.0, 87.0, n=16, inset=0.8, side=sg), h=2.6, step=3.0)
N.railing(P, M, [(-79.2, -Hh.half(-79.2, D) + 0.8, D), (-79.2, Hh.half(-79.2, D) - 0.8, D)], h=2.6, step=3.6)

hull = P.finish(0.22)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
N.afloat(Hh, FAC, a=108.0, b=56.0, cx=6.0, foam_w=2.4, foam_k=(2.6, 2.2))
RH.run([], prod=None)
