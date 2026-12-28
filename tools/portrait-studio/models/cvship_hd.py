"""Allied Aircraft Carrier, studio model. Four design units per game pixel."""
import math
import rh_vehicle as RH
import kit
import navkit as N
from dkit import strut

M = kit.setup('allies')
N.ship_mats(M, 'allies')
P = RH.Part('hull')
H = N.hull(P, M, -114, 119, 30, 24, draft=7, bow=0.34, sheer=3, band=(6, 3), boot=3)
N.hull_seams(P, M, H, range(-100, 115, 16), z0=2)
for s in (-1, 1):
    N.anchor(P, M, H, 98, side=s, s=1.6)
    N.streaks(P, M, H, range(-104, 89, 13), side=s, seed=4+s)
    N.portholes(P, M, [(x, s*(H.half(x, 15)+0.12), 15) for x in range(-105, 84, 6)], 'Y', r=0.8)
    N.railing(P, M, H.edge(-110, 74, n=40, inset=0.6, side=s), h=2.6, step=4)
    for x in range(-96, 78, 12):
        P.hull([(x+dx, s*y, z) for dx in (-0.7, 0.7) for y, z in ((26, 16), (26, 30), (36, 30))], M.HULLD)
    for x in (-81, -42, 34, 62):
        P.box((x, s*29, 24), (19, 6, 6), M.HOUSE)
        P.box((x, s*32, 24), (16, 0.5, 4), M.HULLD)
        for dx in (-6, 0, 6):
            N.raft(P, M, (x+dx, s*34, 23), L=5, r=1.4)

# Overhanging flat top with a separate angled approach and forward catapult.
edge = [(-120, 26), (-107, 40), (49, 40), (111, 26), (120, 15)]
for z, top, mat in [(24, 29, M.HULLD), (29, 32, M.HOUSED), (32, 32.5, M.DECK)]:
    P.hull([(x, s*y, h) for x, y in edge for s in (-1, 1) for h in (z, top)], mat)
for x in range(-104, 94, 8):
    P.box((x, 0, 32.51), (0.12, 62, 0.02), M.DECKD)
    for s in (-1, 1):
        P.box((x, s*31, 32.56), (4, 0.55, 0.1), M.PAINTW)
        P.box((x, s*32, 32.65), (0.6, 0.6, 0.3), M.GLOWT)
        for y in range(0, 30, 6):
            P.cyl((x, s*(y+3), 32.53), 0.32, 0.05, M.HULLD, 'Z', seg=8)
for s in (-1, 1):
    P.box((-39, -7+s*12, 32.6), (154, 1.3, 0.13), M.PAINTW, rz=-0.154)
    P.box((77, s*13, 32.6), (73, 1.3, 0.13), M.PAINTW)
    P.box((76, s, 32.59), (78, 0.45, 0.1), M.HULLD)
for x in range(-112, 37, 10):
    P.box((x, -7-(x+39)*0.155, 32.63), (6, 0.9, 0.12), M.HAZY, rz=-0.154)
for x in (-86, -76, -66):
    strut(P, (x-2, -16, 32.8), (x+2, 13, 32.8), 0.22, M.GMET)

# Starboard island, bridge glazing, signal mast and radar.
for z, w, d, h, mat in [(39, 43, 14, 13, M.HOUSE), (46, 36, 16, 2, M.TEAMD),
                        (49, 34, 14, 4, M.HOUSE), (52, 39, 17, 3, M.BLK),
                        (55, 41, 18, 3, M.TEAM), (58, 15, 12, 4, M.HOUSED)]:
    P.box((0, 28, z), (w, d, h), mat)
for x in range(-18, 19, 4):
    P.box((x, 28, 52), (0.45, 17.2, 3), M.HOUSE)
    P.box((x, 35.1, 42), (2.8, 0.3, 1.7), M.BLK)
for s in (-1, 1):
    strut(P, (s*7, 28, 59), (0, 28, 76), 0.8, M.HULLD)
    P.cyl((s*13, 28, 61), 2, 9, M.HULL, 'Z')
    P.cyl((s*13, 28, 66), 2.2, 1.6, M.BLK, 'Z')
    strut(P, (s*18, 28, 55), (s*18, 28, 70), 0.25, M.GMET)
for z in (64, 70, 76):
    P.box((0, 28, z), (18, 2, 0.8), M.HOUSE)
strut(P, (0, 28, 58), (0, 28, 84), 0.6, M.HULL)
N.dish(P, M, (0, 28, 79), r=4.8, face=(1, 0.5, 0.2))
P.cyl((0, 28, 84), 0.8, 1.4, M.GLOWT, 'Z')

# Three parked twin-tail jets with swept wings, canopies and paired nozzles.
for x, y in [(-91, 25), (-51, 25), (67, 0)]:
    P.cyl((x, y, 36), 2.6, 26, M.PAINTW, 'X')
    P.cyl((x+17, y, 36), 2.6, 8, M.PAINTW, 'X', r2=0.2)
    P.cyl((x+8, y, 38), 1.6, 7, M.BLK, 'X')
    for s in (-1, 1):
        P.cyl((x-6, y+2*s, 35), 1.5, 18, M.HOUSE, 'X')
        P.cyl((x-15, y+2*s, 35), 1.4, 2, M.SOOTN, 'X')
        P.hull([(x+a, y+s*b, z) for a, b in ((8, 1), (-7, 13), (-10, 13), (-7, 1)) for z in (35.6, 36.4)], M.PAINTW)
        P.hull([(x+a, y+s*b+dy, z) for a, b, z in ((-13, 3, 36), (-6, 3, 36), (-12, 5, 44), (-15, 5, 44)) for dy in (-0.4, 0.4)], M.TEAM)
        P.box((x-12, y+s*5, 36), (5, 6, 0.8), M.PAINTW, rz=-s*0.35)

RH.rig([P.finish(0.22)], [], [], turret_at=(0, 0, 0), gun_at=(0, 0, 0))
N.afloat(H, 'allies', a=149, b=70, cx=0, foam_w=3, foam_k=(3, 2.6))
RH.run([], prod=None)
