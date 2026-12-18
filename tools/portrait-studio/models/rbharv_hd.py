"""Rebel Ore Truck, HUD portrait model (Phase 2.3, rebuilt in Phase 2.4). Offline only: the game's Rebel Ore Truck stays
models.js rbHarvModel.

The game's design, detailed: a worn tipper rebuilt for ore. A cab-over in the side's colour (teal) with a welded mesh guard
over its windscreen, a rust dump body patched with odd plates and a band of the side's colour along its top, and a loader
scoop on arms out in front, carrying a heap of ore (the game's cameo shows it loaded). 96 x 60 design units (data.js 24 x 15 px).

Phase 2.4 (owner: "rework the oversized front grille; a more believable driver's compartment and harvesting equipment;
preserve its improvised industrial appearance"): the cab is a proper cab-over: a split windscreen in its frame with wipers,
the mesh guard now a light bolted frame over the glass only, a modest grille low on the front between the headlamps, a
bumper with steps; doors with framed windows, handles and hinges, one door a replacement in another colour, mirrors on
arms, grab handles and the step ladder, roof marker lamps and a sun visor. The scoop is now a real loader bucket: a curved
back, side plates, a cutting edge with teeth, held curled up and heaped with ore, on lift arms pivoting at the cab's sides
with a cross tube, lift rams from the chassis and a tilt ram and linkage to the bucket. The dump body: ribs, a top rail
with the team-colour band, bolted odd plates, the cab guard, a hinged tailgate with chains, the tipping ram; the chassis
with fuel tank, air tanks, battery box, tandem rear springs and mudguards; ore in rough faceted lumps.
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
ORE = add('ore_k', (0.36, 0.25, 0.06), 0.55, 0.45, mottle=ST['mottle'] * 2.0, grain=ST['grain'] * 2.0, ao=ST['ao'], edge=ST['edge'] * 0.6)
ORED = add('ored_k', (0.2, 0.13, 0.035), 0.45, 0.55, mottle=ST['mottle'] * 2.0, grain=ST['grain'] * 2.0, ao=ST['ao'], edge=ST['edge'] * 0.5)
MUD = add('mud_rh', (0.075, 0.058, 0.04), 0.0, 0.95, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2.4, ao=ST['ao'], panel=0.2)
SCRAP = add('scrap_rh', (0.1, 0.098, 0.088), 0.22, 0.66, edge=ST['edge'] * 0.32, dark=ST['dark'], mottle=ST['mottle'] * 1.8, grain=ST['grain'] * 1.5, ao=ST['ao'], panel=0.14, wear=ST['wear'] * 0.7)
YELLOW = add('loader_k', (0.42, 0.3, 0.03), 0.25, 0.55, edge=ST['edge'] * 0.6, dark=ST['dark'], mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 1.3, ao=ST['ao'], panel=0.1, wear=ST['wear'] * 1.4)   # the loader's faded yellow (scavenged plant)
rng = random.Random(5)
def rock(P, c, r, mi):
    """A lump of ore: the hull of a few points round c (rough, faceted)."""
    P.hull([(c[0] + r * rng.uniform(0.6, 1.0) * math.cos(a) * math.cos(b), c[1] + r * rng.uniform(0.6, 1.0) * math.sin(a) * math.cos(b), c[2] + r * 0.8 * rng.uniform(0.6, 1.0) * math.sin(b))
            for a in [k * 2 * math.pi / 5 + rng.uniform(0, 0.6) for k in range(5)] for b in (-0.6, 0.2, 0.9)], mi)

H = Part('hull')
WR, WW, YW = 8.6, 7.0, 21.0
WZ = WR + 0.3
AX = (-34.0, -18.0, 22.0)
YB = 24.0
# ---- chassis: rails, cross members, springs, axles, tanks ---------------------------------------------------------------
for s in (1, -1): H.box((-4.0, s * 9.0, 12.0), (86.0, 3.0, 4.0), M.DK)
H.box((-4.0, 0, 14.4), (80.0, 24.0, 1.4), M.PARK)
for x in AX:
    H.cyl((x, 0, WZ), 1.3, 2 * YW - 5.0, M.DK, 'Y', seg=12); H.cyl((x - 1.6, 0, WZ), 2.8, 3.8, M.PARK, 'X', seg=14)
for s in (1, -1):
    kit.leaf_spring(H, M, AX[2], s * 9.0, WZ + 1.6, 18.0, leaves=5, t=0.55, w=2.6, arch=0.9)
    kit.leaf_spring(H, M, (AX[0] + AX[1]) / 2, s * 9.0, WZ + 0.8, 18.0, leaves=6, t=0.55, w=2.6, arch=-0.6)          # the tandem's inverted spring
    H.box(((AX[0] + AX[1]) / 2, s * 9.0, WZ + 2.4), (3.0, 3.6, 3.0), M.DK)
H.cyl((2.0, YB - 7.0, 12.4), 3.4, 12.0, M.STEEL, 'X', seg=24)                                                     # the fuel tank (left)
for x in (-3.4, 7.4): H.cyl((x, YB - 7.0, 12.4), 3.6, 0.6, M.DK, 'X', seg=24)
H.cyl((2.0, YB - 7.0, 16.0), 0.8, 0.6, M.DK, 'Z', seg=10)
for x in (-1.0, 5.0): H.cyl((x, -(YB - 7.6), 12.6), 2.2, 5.6, M.GREY, 'X', seg=18)                               # air tanks (right)
H.box((-10.0, YB - 6.8, 12.6), (6.0, 4.0, 4.6), M.DK); H.box((-10.0, YB - 4.7, 12.6), (5.0, 0.3, 3.4), M.OLD)       # the battery box
# ---- the cab-over (x 16..36): teal; a split windscreen in its frame, a light guard over it, a modest grille below --------
CB0, CB1, ROOF, WB = 16.0, 36.0, 44.0, 28.0          # WB: the windscreen's foot
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB0, YB - 2.0, 15.0), (CB1, YB - 2.0, 15.0), (CB1 + 0.4, YB - 2.2, WB), (CB1 - 1.0, YB - 2.8, ROOF),
                                                       (CB0, YB - 2.8, ROOF), (CB0, YB - 2.0, WB)]], M.TEAM)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(CB1 - 1.2, YB - 3.0, ROOF), (CB0 + 0.2, YB - 3.0, ROOF), (CB1 - 2.4, YB - 4.0, ROOF + 1.2), (CB0 + 1.2, YB - 4.0, ROOF + 1.2)]], M.TEAMD)   # the roof
H.box((CB1 + 0.6, 0, ROOF - 0.2), (3.0, 2 * YB - 7.0, 0.5), M.TEAMD, ry=-0.12)                                     # the sun visor
for s in (1, -1):
    H.box((CB1 - 1.2, s * (YB - 5.0), ROOF + 1.6), (1.2, 2.0, 1.0), M.AMBER)                                       # roof marker lamps
H.box((CB1 - 1.2, 0, ROOF + 1.6), (1.2, 2.0, 1.0), M.AMBER)
WN = Vector((ROOF - WB, 0, 1.4)).normalized()
def wsp(t, y, d=0.0): return (CB1 + 0.4 + (CB1 - 1.0 - CB1 - 0.4) * t + WN.x * d, y, WB + (ROOF - WB) * t + WN.z * d)
for s in (1, -1):
    H.hull([wsp(t, s * y, d) for t in (0.1, 0.88) for y in (1.2, YB - 4.6) for d in (-0.1, 0.15)], M.GLASS)
    H.hull([wsp(t, s * y, d) for t in (0.0, 1.0) for y in (YB - 4.6, YB - 2.4) for d in (0.0, 0.4)], M.DK)
    H.hull([wsp(t, s * y, d) for t in (0.02, 0.1) for y in (0.4, YB - 4.4) for d in (0.0, 0.35)], M.DK)
    H.hull([wsp(t, s * y, d) for t in (0.88, 0.97) for y in (0.4, YB - 4.4) for d in (0.0, 0.35)], M.DK)
    a = Vector(wsp(0.12, s * 4.0, 0.45)); kit.rod(H, a, Vector(wsp(0.6, s * 9.0, 0.5)), 0.17, M.BLK, seg=5)       # wipers
H.hull([wsp(t, y, d) for t in (0.0, 1.0) for y in (-0.6, 0.6) for d in (0.0, 0.45)], M.DK)                          # the centre post
# the mesh guard: a light bolted frame over the windscreen only, bars a hand apart
GX = CB1 + 2.4
for (a, b) in (((GX, -YB + 4.0, WB + 0.6), (GX, YB - 4.0, WB + 0.6)), ((GX - 0.8, -YB + 4.0, ROOF - 0.6), (GX - 0.8, YB - 4.0, ROOF - 0.6))):
    kit.bar(H, a, b, 0.9, 0.9, M.GMET)
for y in range(-18, 20, 4): kit.rod(H, (GX, y, WB + 0.6), (GX - 0.8, y, ROOF - 0.6), 0.2, M.GMET, seg=6)
for s in (1, -1):
    kit.bar(H, (GX, s * (YB - 4.0), WB + 0.6), (GX - 0.8, s * (YB - 4.0), ROOF - 0.6), 0.9, 0.9, M.GMET, up=(1, 0, 0))
    for z in (WB + 0.6, ROOF - 0.6): kit.bar(H, (GX - 0.2, s * (YB - 4.0), z), (CB1, s * (YB - 4.0), z), 0.7, 0.7, M.GMET)
# the front below the windscreen: a modest grille between the headlamps, a badge-free panel, the bumper and its steps
H.box((CB1 + 0.5, 0, 21.4), (0.6, 16.0, 6.0), M.GMET)
H.box((CB1 + 0.75, 0, 21.4), (0.3, 14.4, 4.8), M.BLK)
for k in range(7): H.box((CB1 + 0.9, 0, 19.4 + k * 0.7), (0.3, 14.0, 0.3), M.GMET)
for s in (1, -1):
    kit.lamp(H, M, (CB1 + 0.9, s * (YB - 5.6), 21.4), 1, r=1.7)
    H.box((CB1 + 0.6, s * (YB - 5.6), 21.4), (0.6, 4.8, 4.8), M.GMET)
    H.box((CB1 + 0.9, s * (YB - 2.8), 18.0), (0.6, 1.4, 1.0), M.AMBER)
H.box((CB1 + 1.6, 0, 15.6), (3.0, 2 * YB - 2.0, 3.0), M.GMET)                                                       # the bumper
for s in (1, -1):
    H.box((CB1 + 1.9, s * (YB - 3.4), 13.4), (3.4, 4.0, 0.5), M.PARK)                                              # steps in it
    H.box((CB1 + 3.4, s * 12.0, 15.6), (1.2, 2.6, 2.4), M.DK)
for s in (1, -1):
    # the door: shut lines, framed drop window, handle, hinges (the right one a replacement, rust-primed)
    DX0, DX1 = CB0 + 3.0, CB1 - 3.0
    door = M.TEAM if s > 0 else M.RUST
    H.box(((DX0 + DX1) / 2, s * (YB - 1.85), 27.0), (DX1 - DX0, 0.3, 22.0), door)
    for x in (DX0, DX1): H.box((x, s * (YB - 1.7), 27.0), (0.3, 0.3, 22.0), M.BLK)
    H.box(((DX0 + DX1) / 2, s * (YB - 1.6), 16.0), (DX1 - DX0, 0.3, 0.3), M.BLK)
    H.hull([(x, s * (YB - 1.75 + d), z) for (x, z) in [(DX0 + 1.0, 31.0), (DX1 - 1.0, 31.0), (DX0 + 1.0, ROOF - 2.0), (DX1 - 1.0, ROOF - 2.0)] for d in (0.0, 0.25)], M.GLASS)
    for (pa, pb) in (((DX0 + 1.0, 31.0), (DX1 - 1.0, 31.0)), ((DX0 + 1.0, ROOF - 2.0), (DX1 - 1.0, ROOF - 2.0)), ((DX0 + 1.0, 31.0), (DX0 + 1.0, ROOF - 2.0)), ((DX1 - 1.0, 31.0), (DX1 - 1.0, ROOF - 2.0))):
        kit.bar(H, (pa[0], s * (YB - 1.3), pa[1]), (pb[0], s * (YB - 1.3), pb[1]), 0.6, 0.6, M.DK, up=(0, s, 0))
    H.box((DX0 + 2.4, s * (YB - 1.3), 28.4), (2.4, 0.5, 0.6), M.CHROME)
    for z in (20.0, 27.0): H.box((DX1 + 0.4, s * (YB - 1.3), z), (1.2, 0.6, 1.6), M.PARK)
    kit.mirror(H, M, (CB1 - 0.4, s * (YB - 2.2), 30.0), s, arm=5.0, h=5.6, w=2.6)
    # the step ladder and the grab handle by the door
    H.box((CB0 + 1.2, s * (YB - 1.0), 21.0), (1.4, 2.4, 12.0), M.GMET)
    for z in range(15, 27, 3): H.box((CB0 + 1.2, s * (YB - 0.1), z), (2.0, 0.6, 0.5), M.STEEL)
    kit.rod(H, (CB0 + 0.6, s * (YB - 1.2), 30.0), (CB0 + 0.6, s * (YB - 1.2), 40.0), 0.35, M.CHROME, seg=8)
    H.box((24.0, s * (YB - 1.55), 18.6), (3.0, 0.3, 2.4), M.BLK)                                                    # a vent
# the exhaust stack behind the cab, its guard
H.cyl((CB0 - 2.0, -(YB - 4.0), 38.0), 1.4, 26.0, M.RUST, 'Z', seg=16); H.cyl((CB0 - 2.0, -(YB - 4.0), 51.4), 1.7, 1.0, M.BLK, 'Z', seg=16)
H.cyl((CB0 - 2.0, -(YB - 4.0), 36.0), 1.9, 8.0, M.GREY, 'Z', seg=16)
for z in (30.0, 44.0): H.box((CB0 - 0.6, -(YB - 4.0), z), (2.4, 1.0, 1.0), M.DK)
kit.aerial(H, M, (CB0 + 2.0, YB - 5.0, ROOF + 1.2), 14.0)
# ---- the dump body (x -46..13): rust, ribbed, odd plates bolted on, the team band along the top, the tailgate -------------
DX0_, DX1_, DZ0, DZ1 = -46.0, 13.0, 17.0, 36.0
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(DX0_, YB - 1.0, DZ0 + 4.0), (DX1_, YB - 1.0, DZ0), (DX1_, YB, DZ1), (DX0_ - 2.0, YB, DZ1)]], M.RUST)
H.box(((DX0_ + DX1_) / 2, 0, DZ0 + 0.6), (DX1_ - DX0_, 2 * YB - 6.0, 1.6), M.DK)                                      # the body's subframe
for x in range(-41, 13, 9):
    for s in (1, -1): H.box((x, s * (YB + 0.5), (DZ0 + DZ1) / 2 + 1.0), (1.2, 1.0, DZ1 - DZ0 - 3.0), M.RUST)
for s in (1, -1):
    H.box(((DX0_ + DX1_) / 2 - 1.0, s * (YB + 0.55), DZ1 - 1.4), (DX1_ - DX0_ + 2.0, 1.4, 2.6), M.TEAM)               # the team band
    H.box(((DX0_ + DX1_) / 2 - 1.0, s * (YB + 0.4), DZ1 + 0.1), (DX1_ - DX0_ + 2.4, 2.0, 0.6), M.GMET)                # the top rail
    for (x, z, w, h, m) in ((-30.0, 25.0, 9.0, 7.0, SCRAP), (2.0, 28.0, 6.0, 5.0, M.OLD), (-14.0, 22.0, 7.0, 4.0, M.TEAMD)):
        kit.plate(H, M, (x, s * (YB + 0.55), z), (w, 0.4, h), m, face='Y', s=s, br=0.3)
    kit.weld(H, M, (-5.0, s * (YB + 0.5), DZ0 + 2.0), (-5.0, s * (YB + 0.5), DZ1 - 3.0), r=0.26, seed=7)
    H.box((DX0_ - 0.6, s * (YB - 3.0), 14.0), (0.6, 2.4, 1.4), M.REDL)
H.box((DX1_ + 1.0, 0, DZ1 + 3.4), (2.0, 2 * YB, 6.8), M.RUST)                                                        # the cab guard over the cab's back
for y in range(-20, 24, 8): H.box((DX1_ + 2.1, y, DZ1 + 3.4), (0.4, 1.0, 6.4), M.DK)
H.box((DX0_ - 2.6, 0, (DZ0 + DZ1) / 2 + 2.0), (1.0, 2 * YB - 1.0, DZ1 - DZ0 - 2.0), SCRAP)                              # the tailgate
for z in (DZ0 + 6.0, DZ1 - 4.0): H.box((DX0_ - 3.3, 0, z), (0.6, 2 * YB - 2.0, 1.0), M.DK)
for s in (1, -1):
    H.cyl((DX0_ - 2.6, s * (YB - 1.0), DZ1 - 0.4), 0.9, 2.0, M.DK, 'Y', seg=12)
    CH = [(DX0_ - 3.0, s * (YB - 0.8), DZ1 - 1.0 - 9.0 * k / 8) for k in range(9)]
    for a, b in zip(CH, CH[1:]): kit.rod(H, a, b, 0.25, M.STEEL, seg=5)
H.cyl((-6.0, 0, 15.6), 2.0, 6.0, M.CHROME, 'Z', seg=14); H.cyl((-6.0, 0, 13.0), 2.8, 1.4, M.DK, 'Z', seg=14)            # the tipping ram
H.box(((DX0_ + DX1_) / 2, 0, DZ1 - 0.4), (DX1_ - DX0_ - 2.0, 2 * YB - 3.0, 2.0), ORED)
for k in range(80):                                                                                             # the heap of ore
    x = rng.uniform(DX0_ + 3.0, DX1_ - 3.0); y = rng.uniform(-YB + 4.0, YB - 4.0)
    hgt = 2.0 + 6.0 * (1 - abs(y) / YB) * (1 - abs((x - (DX0_ + DX1_) / 2) / ((DX1_ - DX0_) / 2)) * 0.6)
    rock(H, (x, y, DZ1 - 0.2 + hgt * 0.6), rng.uniform(2.2, 3.8), ORE if k % 3 else ORED)
# ---- the loader: lift arms pivoting at the cab's sides, a cross tube, rams; the bucket held curled, heaped ---------------
PIV = Vector((CB0 - 1.0, 0, 24.0))                   # the arms' pivot (on towers at the cab's back corners)
BK = Vector((CB1 + 12.0, 0, 9.0))                    # the bucket's hinge pin
for s in (1, -1):
    y = s * (YB + 1.4)
    H.hull([(x, y + dy, z) for (x, z) in ((CB0 - 3.0, 14.0), (CB0 + 1.0, 14.0), (CB0 - 1.0, 26.0)) for dy in (-1.2, 1.2)], YELLOW)   # the pivot tower
    elbow = Vector((CB1 - 2.0, y, 18.0))
    kit.bar(H, (PIV.x, y, PIV.z), elbow, 2.2, 3.0, YELLOW, up=(0, 0, 1))
    kit.bar(H, elbow, (BK.x - 1.0, y, BK.z + 1.0), 2.2, 3.0, YELLOW, up=(0, 0, 1))
    H.cyl((PIV.x, y, PIV.z), 1.6, 3.4, M.DK, 'Y', seg=14); H.cyl(tuple(elbow), 1.5, 3.0, YELLOW, 'Y', seg=14)
    H.cyl((BK.x - 1.0, y, BK.z + 1.0), 1.3, 3.2, M.DK, 'Y', seg=12)
    # the lift ram: from the chassis by the bumper up to the arm's elbow
    r0 = Vector((CB1 + 0.5, s * (YB - 1.2), 13.0)); r1 = Vector((CB1 - 3.0, y, 17.0))
    r0 = Vector((CB0 + 6.0, s * (YB + 0.4), 13.6)); r1 = elbow + Vector((-4.0, 0, 0.6))
    kit.rod(H, r0, r0.lerp(r1, 0.6), 1.0, YELLOW, seg=12); kit.rod(H, r0.lerp(r1, 0.5), r1, 0.55, M.CHROME, seg=10)
    H.cyl(tuple(r0), 1.1, 2.0, M.DK, 'Y', seg=10)
    kit.rod(H, (CB1 - 4.0, s * (YB - 1.0), 22.0), (CB1 - 4.0, s * (YB + 0.4), 20.0), 0.35, M.RUB, seg=6)          # hoses
kit.rod(H, (CB1 + 4.0, -(YB + 1.4), 15.6), (CB1 + 4.0, YB + 1.4, 15.6), 1.2, YELLOW, seg=14)                         # the cross tube
# the tilt ram and its linkage from the cross tube to the bucket's top
kit.rod(H, (CB1 + 4.0, 0, 16.4), (CB1 + 9.0, 0, 20.0), 1.0, YELLOW, seg=12); kit.rod(H, (CB1 + 8.0, 0, 19.2), (BK.x + 1.0, 0, 21.0), 0.55, M.CHROME, seg=10)
H.box((CB1 + 4.0, 0, 16.6), (2.6, 3.0, 2.6), M.DK)
# the bucket (its own frame: u forward along the floor, v up the back), curled back so the edge is up
CURL = -0.62
BF = Matrix.Translation(BK + Vector((-1.0, 0, 0))) @ Matrix.Rotation(CURL, 4, 'Y')
BW = 2 * YB + 4.0
PROF = [(13.0, 0.0), (5.0, 0.0), (1.6, 0.9), (-0.4, 3.4), (-1.0, 6.6), (-0.6, 9.8), (0.8, 12.6), (2.6, 13.6)]
for (ua, va), (ub, vb) in zip(PROF, PROF[1:]):
    pts = []
    for (u, v) in ((ua, va), (ub, vb)):
        for y in (-BW / 2, BW / 2):
            for d in (0.0, -0.7): pts.append(tuple(BF @ Vector((u + (d if v > 0.5 else 0), y, v + (d if v <= 0.5 else 0)))))
    H.hull(pts, SCRAP)
for s in (1, -1):   # side plates, thick, with a wear strip
    H.hull([tuple(BF @ Vector((u, s * (BW / 2 + dy), v))) for (u, v) in PROF + [(9.0, 6.2)] for dy in (0.0, 0.8)], YELLOW)
    H.hull([tuple(BF @ Vector((u, s * (BW / 2 + 0.9), v))) for (u, v) in ((13.0, 0.0), (10.0, 0.0), (12.0, 2.0), (9.0, 2.6))], M.STEEL)
H.hull([tuple(BF @ Vector((u, y, v))) for u in (12.6, 14.4) for y in (-BW / 2, BW / 2) for v in (-0.7, 0.4)], M.STEEL)   # the cutting edge
for y in [-BW / 2 + 3.0 + k * (BW - 6.0) / 8 for k in range(9)]:
    H.hull([tuple(BF @ Vector(p)) for p in ((14.0, y - 0.9, -0.5), (14.0, y + 0.9, -0.5), (14.0, y - 0.9, 0.5), (14.0, y + 0.9, 0.5), (17.0, y, 0.0), (16.6, y, -0.2))], M.STEEL)   # teeth
for y in (-BW / 2 + 6.0, 0.0, BW / 2 - 6.0):   # stiffeners up the back, the hinge lugs
    H.hull([tuple(BF @ Vector((u, y + dy, v))) for (u, v) in ((-0.4, 1.0), (-1.4, 3.2), (-1.8, 6.0), (-1.2, 9.0)) for dy in (-0.6, 0.6)], YELLOW)
for s in (1, -1): H.box(tuple(BF @ Vector((-1.6, s * (YB + 1.4), 2.4))), (2.0, 1.2, 4.0), M.DK)
kit.weld(H, M, BF @ Vector((5.0, -8.0, 0.2)), BF @ Vector((5.0, 8.0, 0.2)), r=0.3, seed=21)
H.box(tuple(BF @ Vector((5.4, 4.0, 0.15))), (6.0, 10.0, 0.2), SCRAP)                                                  # a patch in the floor
for k in range(26):                                                                                            # the bucket's heap
    u = rng.uniform(1.0, 11.0); y = rng.uniform(-BW / 2 + 2.6, BW / 2 - 2.6)
    v = 1.6 + 4.6 * (1 - abs(y) / (BW / 2)) * (1 - abs(u - 5.0) / 7.0) + rng.uniform(0, 1.2)
    rock(H, tuple(BF @ Vector((u, y, v))), rng.uniform(1.8, 3.2), ORE if k % 3 else ORED)
H.hull([tuple(BF @ Vector((u, y, v))) for u in (0.6, 11.0) for y in (-BW / 2 + 1.0, BW / 2 - 1.0) for v in (0.4, 3.0)], ORED)
# ---- wheels, mudguards ------------------------------------------------------------------------------------------------
for s in (1, -1):
    for x in AX: kit.wheel(H, M, x, s * YW, s, WZ, WR, WW, tread=26, nuts=8)
    H.hull([(x, s * y, z) for x in (AX[2] - WR - 1.6, AX[2] + WR + 1.6) for y in (12.0, YB + 0.4) for z in (WZ + WR + 0.6, WZ + WR + 2.0)], M.TEAM)
    H.hull([(x, s * y, z) for x in (AX[0] - WR - 1.4, AX[1] + WR + 1.4) for y in (12.0, YB + 0.4) for z in (WZ + WR + 0.6, WZ + WR + 1.8)], SCRAP)
    H.box((AX[0] - WR - 1.2, s * (YB - 2.4), WZ - 1.0), (0.4, 5.6, 6.0), M.BLK)
hull = H.finish(0.45)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
RH.run([], prod=None)
