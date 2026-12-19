"""Allied Gunboat, HUD portrait model (Phase 2.7, agent I). Offline only: the game's Gunboat stays models.js gunboatModel and
shipTurret('gunboat').

The game's design, detailed: a fast patrol boat. A long low grey hull with a sharp flared bow (spray rails along it, a deep V
forward, a wide transom), the side's colour in a band under the deck edge; a small wheelhouse amidships (light deckhouse paint)
with its window band and the roof in the side's colour; a short mast with the radar bar and a masthead light; depth-charge
racks aft (two rows of charges on rails); the engine hatch on the after deck. The armament as data.js gives it: the deck gun on
the foredeck (the game's turret: a round mount with one barrel and a shield), the depth charges. Added detail (an original
design in the spirit of a fast attack craft, no real boat copied, no hull numbers or text): guard rails, bollards and cleats, a
searchlight and horn, whip aerials, a life raft, life rings, the engine room's ventilators, the exhausts at the transom, ready-use
ammunition lockers by the gun, plate seams. Afloat in the studio's water (navkit.afloat). Design units: the game's model x 4,
about 116 long.
"""
import math, os, sys
sys.path.insert(0, os.environ.get('RH_SRC', os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rh_vehicle import *
import rh_vehicle as RH
import kit, dkit, navkit as N
from dkit import strut, tube, ring, sloft
from mathutils import Vector, Matrix
import bpy

FAC = 'allies'
M = kit.setup(FAC); N.ship_mats(M, FAC)
P = Part('hull')
D = 12.0
Hh = N.hull(P, M, -56.0, 60.0, 17.0, D, draft=4.0, bow=0.46, sheer=6.0, flare=0.2, transom=0.94, rake=0.9, q=1.6, band=(3.4, 1.8), boot=2.0)
dz = Hh.deck_z
N.hull_seams(P, M, Hh, [-36.0, -14.0, 8.0, 30.0], z0=0.8)
for (z, xa, xb) in ((3.2, -10.0, 52.0), (5.6, 4.0, 55.0)):   # the spray rails forward
    N.strake(P, M, Hh, xa, xb, z, mi=M.HULL, t=0.6, h=0.45)
N.strake(P, M, Hh, -55.0, 57.0, dz(0) - 0.3, mi=M.HULLD, t=0.5, h=0.6)                        # the rubbing strip
for sg in (1, -1):
    N.streaks(P, M, Hh, [-46.0, -40.0, -28.0, -20.0, 0.0, 20.0, 38.0], side=sg, length=(2.0, 4.5), seed=5 if sg > 0 else 8)
    N.portholes(P, M, [(x, sg * (Hh.half(x, 8.0) + 0.1), 8.0) for x in (-4.0, 0.0, 30.0, 34.0)], 'Y', r=0.45)

def deck_box(x0, x1, y0, y1, z1, mi, z0=None):
    z0 = (min(dz(x0), dz(x1)) - 0.8) if z0 is None else z0
    P.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), mi)

# ---- the foredeck: the deck gun (the game's turret), its ready-use lockers, the anchor and bollards -------------------------
GX = 28.0; GZ = dz(GX)
P.cyl((GX, 0, GZ + 0.4), 7.4, 0.8, M.HULLD, 'Z', seg=36)                                       # the deck ring
P.cyl((GX, 0, GZ + 2.6), 6.0, 3.8, M.HOUSED, 'Z', seg=36, r2=5.4)                              # the mount (the game's round mount)
P.cyl((GX, 0, GZ + 4.6), 5.5, 0.4, M.TEAMD, 'Z', seg=36)
G = Matrix.Translation((GX, 0, GZ + 6.4))
# the gun house: a sloped shield in the side's colour, open at the back
P.hull([tuple(G @ Vector(p)) for p in ((4.2, -4.6, -2.0), (4.2, 4.6, -2.0), (1.6, -4.6, 3.6), (1.6, 4.6, 3.6), (-3.8, -4.6, -2.0), (-3.8, 4.6, -2.0),
                                       (-3.8, -4.4, 3.4), (-3.8, 4.4, 3.4))], M.TEAM)
P.box(tuple(G @ Vector((-3.9, 0, 0.6))), (0.3, 7.4, 4.6), M.BLK)                              # (the open back: dark inside)
for sg in (1, -1):
    P.box(tuple(G @ Vector((0.0, sg * 4.7, 0.6))), (5.0, 0.3, 3.0), M.TEAMD)
    P.box(tuple(G @ Vector((-1.6, sg * 4.75, 1.4))), (1.6, 0.25, 0.8), M.GLASS)                # sight ports
P.box(tuple(G @ Vector((-0.8, 0, 3.9))), (5.6, 8.6, 0.35), M.TEAMD)
P.cyl(tuple(G @ Vector((-0.6, 2.4, 4.3))), 0.6, 0.8, M.GMET, 'Z', seg=10)                       # the gun's sight periscope
P.box(tuple(G @ Vector((-0.6, 2.4, 4.8))), (1.0, 0.7, 0.6), M.DK)
# the barrel: the mantlet, the recoil sleeve, a slim tapering barrel with a muzzle brake (raised a little)
B = G @ Matrix.Translation((4.2, 0, 0.2)) @ Matrix.Rotation(-0.05, 4, 'Y')
P.cyl((0.4, 0, 0), 2.0, 1.2, M.TEAMD, 'X', seg=24, F=B)
P.cyl((2.6, 0, 0), 1.3, 3.6, M.GUN, 'X', seg=20, F=B)
P.cyl((12.0, 0, 0), 0.85, 16.0, M.GUN, 'X', seg=20, r2=0.7, F=B)
P.cyl((20.6, 0, 0), 1.05, 2.0, M.GMET, 'X', seg=20, F=B)
for dx in (20.1, 21.0): P.box((dx, 0, 0), (0.4, 2.3, 0.6), M.BLK, F=B)
P.cyl((21.65, 0, 0), 0.5, 0.2, M.BLK, 'X', seg=12, F=B)
for sg in (1, -1):   # ready-use lockers either side of the gun, an ammunition hoist hatch behind it
    P.box((GX - 9.0, sg * 9.0, GZ + 1.6), (4.0, 3.0, 3.2), M.HOUSED)
    P.box((GX - 9.0, sg * 9.0, GZ + 3.3), (4.3, 3.3, 0.3), M.TEAMD)
    for dz_ in (0.9, 2.3): P.box((GX - 9.0, sg * 10.55, GZ + dz_), (3.2, 0.2, 0.2), M.DK)
kit.hatch(P, M, (GX - 12.5, 0, GZ), 1.8, mi=M.HOUSED)
for sg in (1, -1):
    N.anchor(P, M, Hh, 50.0, side=sg, s=0.95)
    N.bollard(P, M, (44.0, sg * 7.0, dz(44.0)), rz=0.2 * sg, r=0.65, h=1.3)
    N.cleat(P, M, (8.0, sg * 14.0, dz(8.0)), s=0.85)
    N.cleat(P, M, (-50.0, sg * 13.0, dz(-50.0)), s=0.85)
    N.bollard(P, M, (-44.0, sg * 12.0, dz(-44.0)), r=0.65, h=1.3)
N.capstan(P, M, (48.0, 0, dz(48.0)), r=1.1)
strut(P, (57.0, 0, dz(57.0)), (57.6, 0, dz(57.0) + 7.0), 0.22, M.HOUSED, seg=8)                # the jack staff (bare)

# ---- the wheelhouse: the window band, side windows, doors, the roof in the side's colour, the mast and radar bar -------------
WX0, WX1, WY, WZ = -16.0, 12.0, 12.0, dz(0) + 14.0
deck_box(WX0, WX1, -WY, WY, WZ, M.HOUSE)
# a raked front: the window band leans back over a sloped lower face
P.hull([(WX1, -WY, dz(WX1) - 0.5), (WX1, WY, dz(WX1) - 0.5), (WX1, -WY, WZ - 7.0), (WX1, WY, WZ - 7.0), (WX1 + 3.0, -WY + 1.0, dz(WX1) - 0.5),
        (WX1 + 3.0, WY - 1.0, dz(WX1) - 0.5), (WX1 + 1.4, -WY + 1.0, WZ - 7.0), (WX1 + 1.4, WY - 1.0, WZ - 7.0)], M.HOUSE)
N.window_band(P, M, WX1, -10.5, 10.5, WZ - 6.4, WZ - 1.2, 5, rake=-1.2, face=1)
for sg in (1, -1):
    N.side_windows(P, M, -2.0, 10.0, sg * WY, WZ - 5.8, WZ - 1.8, 3, side=sg)
    N.door(P, M, (-10.0, sg * WY, dz(-10.0)), '+y' if sg > 0 else '-y', w=2.0, h=3.6)
    N.vladder(P, M, (WX0, sg * 7.0, dz(WX0)), WZ - dz(WX0), along='y', face=-1, off=0.4)
    N.life_ring(P, M, (6.0 + 0.0, sg * (WY + 0.25), dz(6.0) + 3.4), side=sg)
P.box(((WX0 + WX1) / 2 - 0.5, 0, WZ + 0.7), (WX1 - WX0 + 5.0, 2 * WY + 4.0, 1.4), M.TEAM)       # the roof (the game's: overhanging)
P.box(((WX0 + WX1) / 2 - 0.5, 0, WZ + 0.05), (WX1 - WX0 + 4.6, 2 * WY + 3.6, 0.3), M.TEAMD)
N.railing(P, M, [(WX0 - 2.2, -WY - 1.6, WZ + 1.4), (WX1 + 2.2, -WY - 1.6, WZ + 1.4), (WX1 + 2.2, WY + 1.6, WZ + 1.4), (WX0 - 2.2, WY + 1.6, WZ + 1.4), (WX0 - 2.2, -WY - 1.6, WZ + 1.4)],
          h=1.8, step=3.0)
N.searchlight(P, M, (WX1 - 1.0, 6.0, WZ + 1.4), rz=0.3, r=1.0)
for sg in (1, -1):   # on the roof: two raft canisters at the back, ventilators, the radar's cable trunk
    N.raft(P, M, (WX0 + 1.5, sg * 7.0, WZ + 1.4), rz=0.0, L=4.0, r=1.1)
    N.vent(P, M, (WX0 + 9.0, sg * 9.5, WZ + 1.4), r=0.8, h=1.0)
P.box((-8.0, 0, WZ + 1.7), (8.0, 1.2, 0.6), M.HOUSED)
P.cyl((WX1 - 1.5, -6.0, WZ + 2.0), 0.5, 1.2, M.GMET, 'Z', seg=10)                             # the horn
P.cyl((WX1 - 0.6, -6.0, WZ + 2.6), 0.6, 1.6, M.HOUSED, 'X', seg=12, r2=0.9)
for sg in (1, -1): N.whip(P, M, (WX0 + 1.0, sg * 10.0, WZ + 1.4), 10.0, r=0.13, tilt=(-0.12, sg * 0.06))
# the mast (the game's: on the roof, a radar bar, the masthead light), a tripod for stiffness
MX = -4.0
for (dx, dy) in ((2.0, 3.0), (2.0, -3.0), (-3.0, 0.0)): strut(P, (MX + dx, dy, WZ + 1.4), (MX, 0, WZ + 13.0), 0.35, M.HOUSED, seg=8)
P.cyl((MX, 0, WZ + 17.0), 0.45, 9.0, M.HOUSED, 'Z', seg=10)
P.box((MX, 0, WZ + 13.0), (2.6, 2.6, 0.5), M.HOUSED)
N.radar_array(P, M, (MX, 0, WZ + 13.3), w=10.0, h=1.4, rz=1.35)
P.box((MX, 0, WZ + 18.0), (0.8, 9.0, 0.5), M.HOUSED)                                           # the yard, its navigation lights
for sg in (1, -1): P.box((MX, sg * 4.2, WZ + 17.3), (0.7, 0.7, 0.7), M.GLOWT if sg > 0 else M.GRNL)
P.cyl((MX, 0, WZ + 21.9), 0.55, 0.6, M.GLOWT, 'Z', seg=10)

# ---- the after deck: the engine hatch, ventilators, exhausts, a raft, the depth-charge racks ---------------------------------
P.box((-28.0, 0, dz(-28.0) + 0.5), (12.0, 8.0, 1.0), M.DECKD)                                  # the engine hatch (the game's)
P.box((-28.0, 0, dz(-28.0) + 1.05), (11.4, 7.4, 0.1), M.HULLD)
for k in range(4): P.box((-32.5 + k * 3.0, 0, dz(-28.0) + 1.12), (0.3, 7.6, 0.12), M.DK)
for (x, y) in ((-33.6, 3.6), (-33.6, -3.6), (-22.4, 3.6), (-22.4, -3.6)): P.cyl((x, y, dz(-28.0) + 1.1), 0.3, 0.3, M.GMET, 'Z', seg=6)
for sg in (1, -1):
    N.vent(P, M, (-21.0, sg * 9.0, dz(-21.0)), r=1.0, h=2.0, goose=True, rz=math.pi if sg > 0 else 0.0)
    N.vent(P, M, (-36.0, sg * 9.0, dz(-36.0)), r=0.9, h=1.4)
    for zz in (4.0, 7.0): P.cyl((-56.2, sg * 8.0, zz), 1.0, 0.8, M.SOOTN, 'X', seg=16)             # the engines' exhausts in the transom
N.raft(P, M, (-20.5, 0, dz(-20.5)), rz=math.pi / 2, L=4.4, r=1.2)
# the depth-charge racks (the game's: two rows aft): rails, the charges lying in them, a stop bar at the stern
for yy in (-10.0, 10.0):
    z0 = dz(-48.0)
    for s2 in (-1, 1): P.box((-47.5, yy + s2 * 1.6, z0 + 0.5), (14.0, 0.4, 0.8), M.GMET)
    for k in range(5): P.box((-53.0 + k * 3.0, yy, z0 + 0.15), (0.5, 3.6, 0.3), M.GMET)
    for k in range(4): P.cyl((-52.0 + k * 3.1, yy, z0 + 2.1), 1.2, 2.6, M.DRAB, 'X', seg=16)
    for k in range(4):
        for e in (-1.3, 1.3): P.cyl((-52.0 + k * 3.1 + e, yy, z0 + 2.1), 1.25, 0.2, M.DK, 'X', seg=16)
    P.box((-55.0, yy, z0 + 1.6), (0.6, 4.0, 2.6), M.HULLD)
    P.box((-40.5, yy, z0 + 1.4), (1.2, 4.0, 2.4), M.HULLD)                                     # the release gear
strut(P, (-54.0, 0, dz(-54.0)), (-55.0, 0, dz(-54.0) + 7.0), 0.22, M.HOUSED, seg=8)            # the ensign staff (bare)

# ---- guard rails along the deck edges --------------------------------------------------------------------------------------
for sg in (1, -1):
    N.railing(P, M, Hh.edge(-55.0, 54.0, n=34, inset=0.7, side=sg), h=2.4, step=3.4)
N.railing(P, M, [(-55.2, -Hh.half(-55.2, D) + 0.8, D), (-55.2, Hh.half(-55.2, D) - 0.8, D)], h=2.4, step=3.4)

hull = P.finish(0.2)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
N.afloat(Hh, FAC, a=82.0, b=46.0, cx=2.0, foam_w=2.2, foam_k=(2.8, 2.6))
RH.run([], prod=None)
