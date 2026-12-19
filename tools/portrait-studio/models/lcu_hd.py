"""Soviet Transport (landing craft), HUD portrait model (Phase 2.7, agent I). Offline only: the game's Transport stays models.js
lcuModel.

The game's design, detailed: a square landing barge. A box hull (the boot-top, the side's colour in a band along the sides), an
open well deck the length of the craft out to the bow, twin side walls standing above the deck along both sides, the bow ramp
raised and closed (a thick plate across the whole bow, leaning out a little, on hinges, its top hazard-striped, in the red the
game gives it), the bridge on the starboard side aft (the window band facing forward, the roof in the side's colour), an exhaust
stack with a black top on the port side, a mast with its light. Unarmed, as data.js (ferry, carry 8). Added detail (an original
design in the spirit of a Cold War utility landing craft, no real craft copied, no hull numbers or text): the ramp's ribs, its
hoisting wires to winches on the side walls, the well's tie-down grid and drains, ladders and walkways with guard rails on the
side walls, bollards and fairleads, a kedge anchor and its winch at the stern, rubber fendering along the sides, life rafts,
ventilators, a searchlight and horn, the surface radar, plate seams, wear and rust streaks. Afloat in the studio's water
(navkit.afloat). Design units: the game's model x 4, about 140 long with the ramp.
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

FAC = 'soviets'
M = kit.setup(FAC); N.ship_mats(M, FAC)
M.RAMP = N.add_mat('lcu_ramp', tuple(v * 0.8 for v in N.lin('#7a2a24')), 0.3, 0.5, edge=ST['edge'] * 0.7, dark=ST['dark'], mottle=ST['mottle'] * 1.3,
                   grain=ST['grain'], ao=ST['ao'], panel=0.1, grad=ST['grad'], wear=ST['wear'] * 0.9)
P = Part('hull')
X0, X1, HW, D = -68.0, 52.0, 28.0, 16.0
WY, WF = 20.0, 9.5
Hh = N.hull(P, M, X0, X1, HW, D, draft=4.0, bow=0.0, sheer=0.0, flare=0.0, transom=1.0, rake=0.0, band=(8.0, 4.0), boot=2.4, box=True,
            well=(-48.0, X1, WY, WF, M.DECKD))
dz = Hh.deck_z
N.hull_seams(P, M, Hh, [-50.0, -30.0, -10.0, 10.0, 30.0], z0=0.8)
for sg in (1, -1):
    N.streaks(P, M, Hh, [-58.0, -36.0, -14.0, 6.0, 26.0, 44.0], side=sg, seed=11 if sg > 0 else 13, length=(3.0, 7.0))
    # rubber fendering along the sides: a D-section strake and vertical rubbing bars
    N.strake(P, M, Hh, X0 + 1.0, X1 - 1.0, 13.6, mi=M.RUB, t=1.2, h=1.2)
    for x in [X0 + 6.0 + k * 12.0 for k in range(10)]: P.box((x, sg * (HW + 0.5), 7.5), (1.0, 1.0, 9.0), M.RUB)
    for x in (-60.0, -20.0, 20.0): P.box((x, sg * (HW + 0.1), dz(x) - 1.2), (1.8, 0.35, 0.8), M.BLK)   # scuppers
# the transom's corners rounded off by a bumper, the stern's exhaust outlets
for sg in (1, -1): P.cyl((X0 + 0.4, sg * (HW - 1.0), 8.0), 1.4, 14.0, M.RUB, 'Z', seg=12)
for sg in (1, -1): P.cyl((X0 - 0.2, sg * 10.0, 5.0), 1.2, 0.8, M.SOOTN, 'X', seg=14)

# ---- the side walls (the game's), their walkways, rails, bollards, the ramp's winches -----------------------------------------
WT = 24.0
for sg in (1, -1):
    yc = sg * (WY + HW) / 2
    P.box(((X0 + X1) / 2, yc, (D + WT) / 2 - 0.3), (X1 - X0, HW - WY, WT - D + 0.6), M.HULLD)
    P.box(((X0 + X1) / 2, yc, WT + 0.15), (X1 - X0 + 0.2, HW - WY + 0.2, 0.3), M.DECKD)
    for x in [X0 + 8.0 + k * 10.0 for k in range(12)]: P.box((x, sg * (HW + 0.15), (D + WT) / 2), (0.5, 0.3, WT - D - 1.0), M.HULL)   # frames outside
    for x in [-44.0 + k * 8.0 for k in range(12)]: P.box((x, sg * (WY - 0.25), (WF + WT) / 2), (0.7, 0.5, WT - WF - 0.4), M.HULL)    # frames inside
    N.railing(P, M, [(X0 + 2.0, sg * (HW - 0.6), WT + 0.3), (X1 - 2.0, sg * (HW - 0.6), WT + 0.3)], h=2.4, step=3.6)
    for x in (-30.0, 0.0, 30.0): N.bollard(P, M, (x, sg * (WY + 3.6), WT + 0.3), r=0.7, h=1.3)
    for x in (-38.0, -8.0, 22.0): N.vladder(P, M, (x, sg * WY, WF), WT - WF, along='x', face=-sg, off=0.35)
    # the ramp's winch on the wall's forward end, its wire up over a sheave to the ramp's top
    P.cyl((36.0, sg * 24.0, WT + 2.0), 1.8, 4.6, M.GMET, 'Y', seg=18)
    for d in (-2.6, 2.6): P.box((36.0, sg * 24.0 + d, WT + 1.4), (4.0, 0.6, 3.0), M.HULLD)
    P.box((36.0, sg * 24.0, WT + 0.5), (5.0, 6.0, 0.6), M.HULLD)
    strut(P, (47.0, sg * 24.0, WT), (47.0, sg * 24.0, WT + 10.0), 0.6, M.HULLD, seg=10)         # the sheave post
    P.cyl((47.0, sg * 24.0, WT + 10.4), 1.2, 0.8, M.GMET, 'Y', seg=14)
    strut(P, (36.5, sg * 24.0, WT + 3.6), (47.0, sg * 24.0, WT + 11.4), 0.16, M.DK, seg=5)
    strut(P, (47.6, sg * 24.0, WT + 11.0), (58.6, sg * 22.0, 27.2), 0.16, M.DK, seg=5)
# the well: the tie-down grid, drains, lane lines
for x in [-42.0 + k * 8.0 for k in range(12)]:
    P.box((x, 0, WF + 0.08), (0.5, 2 * WY - 1.0, 0.16), M.GMET)
    for y in (-14.0, -7.0, 0.0, 7.0, 14.0): P.cyl((x + 4.0, y, WF + 0.05), 0.32, 0.18, M.DK, 'Z', seg=8)
for sg in (1, -1):
    P.box((2.0, sg * 11.0, WF + 0.05), (96.0, 0.6, 0.1), M.HAZY)
    for x in (-40.0, -10.0, 20.0): P.box((x, sg * (WY - 0.8), WF + 0.12), (2.0, 1.0, 0.2), M.BLK)

# ---- the bow ramp (the game's): raised and closed, leaning out, ribbed, hazard stripes on its top, its hinges ----------------
RT = 28.0; LEAN = 0.3; RTH = 8.0
def ramp_x(z): return X1 + 0.4 + z * LEAN
P.hull([(ramp_x(0.6), -HW, 0.6), (ramp_x(0.6), HW, 0.6), (ramp_x(RT), -HW, RT), (ramp_x(RT), HW, RT),
        (ramp_x(0.6) + 2.4, -HW, 0.6), (ramp_x(0.6) + 2.4, HW, 0.6), (ramp_x(RT) + 2.4, -HW, RT), (ramp_x(RT) + 2.4, HW, RT)], M.RAMP)   # the plate
# its outer face: a sloped toe at the foot (so it ploughs onto a beach), ribs across, stiffeners
P.hull([(ramp_x(0.6) + 2.4, -HW + 0.5, 0.6), (ramp_x(0.6) + 2.4, HW - 0.5, 0.6), (ramp_x(9.0) + 2.4, -HW + 0.5, 9.0), (ramp_x(9.0) + 2.4, HW - 0.5, 9.0),
        (ramp_x(2.0) + 6.0, -HW + 0.5, 2.0), (ramp_x(2.0) + 6.0, HW - 0.5, 2.0), (ramp_x(8.0) + 4.4, -HW + 0.5, 8.0), (ramp_x(8.0) + 4.4, HW - 0.5, 8.0)], M.RAMP)
Fr = Matrix.Translation((ramp_x(0.0) + 2.4, 0, 0.0)) @ Matrix.Rotation(-math.atan(LEAN), 4, 'Y')
for z in (12.0, 17.0, 22.0): P.box((0.6, 0, z / math.cos(math.atan(LEAN))), (1.2, 2 * HW - 1.0, 0.9), M.RAMP, F=Fr)
for y in [-HW + 2.0 + k * (2 * HW - 4.0) / 6 for k in range(7)]: P.box((0.5, y, 17.0 / math.cos(math.atan(LEAN))), (1.0, 0.8, 18.0), M.RAMP, F=Fr)
# hazard stripes along the top (the game's): yellow and black diagonal bands on the top of the outer face and the top edge
Ft = Matrix.Translation((ramp_x(RT - 3.0) + 2.5, 0, RT - 3.0)) @ Matrix.Rotation(-math.atan(LEAN), 4, 'Y')
P.box((0.0, 0, 0.0), (0.2, 2 * HW, 5.8), M.BLK, F=Ft)
for k in range(17):   # diagonal yellow bands (parallelograms laid on the face, kept inside the ramp's width)
    ya = -HW - 2.0 + k * 3.8; cl = lambda y: max(-HW + 0.6, min(HW - 0.6, y))
    q = [(cl(ya), -2.9), (cl(ya + 1.9), -2.9), (cl(ya + 1.9 + 3.0), 2.9), (cl(ya + 3.0), 2.9)]
    if q[1][0] - q[0][0] < 0.05 and q[2][0] - q[3][0] < 0.05: continue
    P.hull([tuple(Ft @ Vector((xx, y, z))) for (y, z) in q for xx in (0.1, 0.3)], M.HAZY)
P.box((ramp_x(RT) + 1.2, 0, RT + 0.15), (2.4, 2 * HW, 0.3), M.HAZY)
for sg in (1, -1):   # the cheek plates that close the ramp's sides, the hinges at its foot, the locking dogs
    P.hull([(X1 - 1.0, sg * (HW - 0.2), D), (X1 - 1.0, sg * HW, D), (ramp_x(RT), sg * (HW - 0.2), RT), (ramp_x(RT), sg * HW, RT), (X1 - 1.0, sg * (HW - 0.2), WT),
            (X1 - 1.0, sg * HW, WT), (ramp_x(D), sg * (HW - 0.2), D), (ramp_x(D), sg * HW, D)], M.HULLD)
    for y in (sg * 22.0, sg * 6.0):
        P.box((X1 + 1.0, y, 14.0), (5.0, 2.0, 6.0), M.GMET)                                         # the hinges (the game's)
        P.cyl((X1 + 1.6, y, 13.0), 1.4, 2.6, M.GMET, 'Y', seg=14)
    P.box((X1 - 1.5, sg * (WY + 1.0), WT - 2.0), (2.0, 1.6, 1.6), M.GMET)
P.box((ramp_x(0.6) + 1.2, 0, 0.9), (2.8, 2 * HW, 1.6), M.BOOT)                                    # the ramp's toe in the boot-top's colour

# ---- the bridge on the starboard side aft (the game's), its windows, roof in the side's colour, mast and radar --------------
BX0, BX1, BY0, BY1, BZ = -68.0, -42.0, -28.0, -6.0, 48.0
P.box(((BX0 + BX1) / 2, (BY0 + BY1) / 2, (WF + BZ) / 2), (BX1 - BX0, BY1 - BY0, BZ - WF), M.HOUSED)
P.box(((BX0 + BX1) / 2 + 0.6, (BY0 + BY1) / 2 - 0.4, 36.0), (BX1 - BX0 + 1.4, BY1 - BY0 + 1.4, 0.5), M.HOUSE)   # a deck ledge
N.window_band(P, M, BX1, BY0 + 2.0, BY1 - 1.5, BZ - 9.0, BZ - 2.4, 6, rake=0.8, face=1)
N.side_windows(P, M, -64.0, -48.0, BY1, BZ - 8.0, BZ - 3.0, 4, side=1)
N.portholes(P, M, [(x, BY1 + 0.1, 30.0) for x in (-64.0, -58.0, -52.0, -46.0)], 'Y', r=0.6)
N.door(P, M, (-56.0, BY1, WF), '+y', w=2.4, h=4.0)
N.door(P, M, (BX1, -14.0, WT + 0.3), '+x', w=2.2, h=3.6)
N.vladder(P, M, (BX1, -9.0, WT + 0.3), BZ - WT - 0.3, along='y', face=1, off=0.4)
P.box(((BX0 + BX1) / 2 - 0.4, (BY0 + BY1) / 2 - 0.2, BZ + 0.7), (BX1 - BX0 + 3.0, BY1 - BY0 + 3.0, 1.4), M.TEAM)   # the roof (the game's red)
P.box(((BX0 + BX1) / 2 - 0.4, (BY0 + BY1) / 2 - 0.2, BZ - 0.05), (BX1 - BX0 + 2.6, BY1 - BY0 + 2.6, 0.3), M.TEAMD)
N.railing(P, M, [(BX0 - 1.0, BY1 + 1.2, BZ + 1.4), (BX1 + 1.2, BY1 + 1.2, BZ + 1.4), (BX1 + 1.2, BY0 - 1.2, BZ + 1.4)], h=1.8, step=3.0)
N.searchlight(P, M, (BX1 - 2.0, BY1 - 2.0, BZ + 1.4), rz=0.4, r=1.1)
P.cyl((BX1 - 2.0, BY0 + 3.0, BZ + 2.0), 0.5, 1.2, M.GMET, 'Z', seg=10)
P.cyl((BX1 - 1.0, BY0 + 3.0, BZ + 2.6), 0.6, 1.6, M.HOUSED, 'X', seg=12, r2=0.9)                  # the horn
for (x, y) in ((-64.0, BY0 + 3.0), (-64.0, BY1 - 3.0)): N.vent(P, M, (x, y, BZ + 1.4), r=0.9, h=1.4)
N.raft(P, M, (-55.0, BY0 - 2.4, 30.0), L=4.4, r=1.2)
P.box((-55.0, BY0 - 1.2, 29.9), (5.0, 2.8, 0.4), M.HOUSED)
# the mast (the game's), its yard and lights, the surface radar, a whip
MX, MY = -52.0, -16.0
strut(P, (MX, MY, BZ + 1.4), (MX, MY, BZ + 15.0), 0.5, M.HOUSED, seg=10, r2=0.35)
for (dx, dy) in ((-4.0, 3.0), (-4.0, -3.0)): strut(P, (MX + dx, MY + dy, BZ + 1.4), (MX, MY, BZ + 8.0), 0.3, M.HOUSED, seg=8)
P.box((MX, MY, BZ + 9.0), (0.8, 10.0, 0.5), M.HOUSED)
for sg in (1, -1): P.box((MX, MY + sg * 4.6, BZ + 8.3), (0.7, 0.7, 0.7), M.GLOWT if sg > 0 else M.GRNL)
N.radar_array(P, M, (MX + 1.0, MY, BZ + 10.0), w=6.0, h=1.0, rz=0.7)
P.box((MX + 1.0, MY, BZ + 9.8), (2.2, 2.2, 0.4), M.HOUSED)
P.cyl((MX, MY, BZ + 15.6), 0.6, 0.8, M.GLOWT, 'Z', seg=10)
N.whip(P, M, (BX0 + 2.0, BY0 + 2.0, BZ + 1.4), 11.0, r=0.13, tilt=(-0.1, -0.05))
# the exhaust stack on the port side (the game's: a black top), its silencer and bracket
EX, EY = -60.0, 16.0
P.cyl((EX, EY, (WT + 40.0) / 2), 4.2, 40.0 - WT, M.HOUSED, 'Z', seg=24)
P.cyl((EX, EY, 41.6), 4.25, 3.2, M.SOOTN, 'Z', seg=24)
P.cyl((EX, EY, 43.3), 3.4, 0.3, M.BLK, 'Z', seg=24)
for (dx, rr) in ((-1.2, 1.2), (1.4, 1.0)): P.cyl((EX + dx, EY, 44.0), rr, 1.6, M.GMET, 'Z', seg=14); P.cyl((EX + dx, EY, 44.85), rr * 0.75, 0.15, M.BLK, 'Z', seg=14)
P.box((EX, EY, WT + 0.4), (10.0, 10.0, 0.8), M.HULLD)
for z in (30.0, 36.0): ring(P, (EX, EY, z), 4.2, 4.6, 0.6, M.GMET, n=24, axis='Z')
N.vladder(P, M, (EX + 4.6, EY, WT + 0.8), 14.0, along='y', face=1, off=0.0)
# the aft deck: the kedge anchor and its winch, bollards, fairleads, the stern rail
P.cyl((-63.0, 0, D + 2.4), 2.4, 8.0, M.GMET, 'Y', seg=20)
for d in (-4.6, 4.6): P.box((-63.0, d, D + 1.8), (4.2, 1.0, 3.6), M.HULLD)
P.hull([(-67.6, -3.0, D), (-67.6, 3.0, D), (-66.0, -3.0, D), (-66.0, 3.0, D), (-67.0, -2.4, D + 2.0), (-67.0, 2.4, D + 2.0)], M.GMET)   # the fairlead
P.hull([(-69.6, -2.4, D - 1.0), (-69.6, 2.4, D - 1.0), (-68.2, -2.4, D - 1.0), (-68.2, 2.4, D - 1.0), (-69.6, -0.6, D - 5.0), (-69.6, 0.6, D - 5.0), (-68.4, 0, D - 5.0)], M.GMET)   # the anchor at the stern
for sg in (1, -1): N.bollard(P, M, (-58.0, sg * 6.0, D), r=0.7, h=1.3)
N.railing(P, M, [(-67.6, -HW + 9.0, D), (-67.6, -4.0, D)], h=2.4, step=3.2)
N.railing(P, M, [(-67.6, 4.0, D), (-67.6, HW - 9.0, D)], h=2.4, step=3.2)

hull = P.finish(0.24)
RH.rig([hull], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
outline = [(X0 + (X1 - X0) * k / 30, HW + 0.3) for k in range(31)] + [(ramp_x(0.6) + 6.4, HW - 1.0), (ramp_x(0.6) + 6.4, -HW + 1.0)] + \
          [(X1 - (X1 - X0) * k / 30, -HW - 0.3) for k in range(31)] + [(X0 - 0.6, -HW + 1.0), (X0 - 0.6, HW - 1.0)]
N.afloat(Hh, FAC, a=112.0, b=78.0, cx=2.0, foam_w=2.6, foam_k=(2.6, 2.4), outline=outline)
RH.run([], prod=None)
