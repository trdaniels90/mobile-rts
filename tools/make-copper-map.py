#!/usr/bin/env python3
"""Copper Bluffs (3D prototype map): prints the MAPS rows for src/maps.js.

80 x 80 cells, mirrored west/east. A river runs north-south down the middle in a low valley; one bridge crosses it in the
middle, and a ford crosses it in the south (the second ground route, through the lowest ground). Each base stands on a
bluff (high flat ground, heights in maps.js `relief`), with rock rims (cliff cells) on its river side broken by ramps
toward the bridge and the south. Ore: a home field on each bluff, and a contested field in the low ground by the ford on
each bank. Run: python3 tools/make-copper-map.py  (copy the printed rows into MAPS.copper.rows).
"""
import math

N = 80
MID = (N - 1) / 2  # 39.5


def river_hw(y):
    return 2.6 + 0.9 * math.sin(y / 6.5)


grid = [['.' for _ in range(N)] for _ in range(N)]


def put(x, y, ch, only=None):
    if 0 <= x < N and 0 <= y < N and (only is None or grid[y][x] in only):
        grid[y][x] = ch


BASES = [(12, 36), (67, 36)]
BRIDGE = range(37, 41)   # rows of the bridge (4 wide)
FORD = range(66, 70)     # rows of the ford

for y in range(N):
    hw = river_hw(y)
    for x in range(N):
        if abs(x + 0.5 - (MID + 0.5)) < hw:
            grid[y][x] = '=' if y in BRIDGE else 'f' if y in FORD else '~'

# Mirror helper: everything placed on the west is placed on the east too.
def both(x, y, ch, only=None):
    put(x, y, ch, only)
    put(N - 1 - x, y, ch, only)

# Rock rims of the bluffs (cliff cells): an arc on the river side of each base, broken where the ramps go down.
for y in range(N):
    for x in range(N // 2):
        bx, by = BASES[0]
        d = math.hypot(x - bx, y - by)
        a = math.degrees(math.atan2(y - by, x - bx))   # 0 = east, 90 = south
        if 17.0 <= d < 18.6:
            ramp_bridge = -8 <= a <= 22          # down toward the bridge
            ramp_south = 55 <= a <= 95           # down toward the ford
            if not ramp_bridge and not ramp_south and -150 <= a <= 150:
                both(x, y, '#', '.')

# Copper crags in the north valley (small rock outcrops, block like cliffs), and a few in the south-west/east corners.
CRAGS = [(28, 12, 2.2), (31, 22, 1.6), (24, 6, 1.4), (30, 52, 1.5), (22, 74, 2.0), (33, 78, 1.3)]
for cx, cy, r in CRAGS:
    for y in range(int(cy - r - 1), int(cy + r + 2)):
        for x in range(int(cx - r - 1), int(cx + r + 2)):
            if math.hypot(x - cx, y - cy) < r:
                both(x, y, '#', '.')

# Woods: clumps at the map's edges and on the bluffs' backs.
WOODS = [(3, 6, 3.2), (9, 3, 2.4), (2, 18, 2.2), (3, 56, 2.6), (8, 72, 3.0), (15, 77, 2.2), (2, 64, 2.0),
         (19, 4, 1.8), (26, 30, 1.5), (35, 6, 1.4), (35, 74, 1.2), (24, 62, 1.4)]
for cx, cy, r in WOODS:
    for y in range(int(cy - r - 1), int(cy + r + 2)):
        for x in range(int(cx - r - 1), int(cx + r + 2)):
            if math.hypot(x - cx, y - cy) < r:
                both(x, y, 'T', '.')

# Dirt tracks: base -> bridge, base -> ford (through the southern ramp), along the valley floor.
def track(pts, w=1.3):
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
        for i in range(n + 1):
            t = i / n
            px, py = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            for y in range(int(py - w - 1), int(py + w + 2)):
                for x in range(int(px - w - 1), int(px + w + 2)):
                    if math.hypot(x - px, y - py) <= w:
                        both(x, y, ',', '.')

track([(15, 37), (26, 38), (34, 39.5)])
track([(13, 40), (17, 50), (22, 58), (29, 64), (35, 67.5)])

# Ore: a home field on each bluff, a contested field by the ford in the low ground on each bank.
ORE = [(6, 46, 3.4), (28, 60, 3.0), (27, 20, 2.6)]
for cx, cy, r in ORE:
    for y in range(int(cy - r - 1), int(cy + r + 2)):
        for x in range(int(cx - r - 1), int(cx + r + 2)):
            if math.hypot(x - cx, y - cy) < r:
                both(x, y, 'o', '.,')


def rle(row):
    out, i = [], 0
    while i < len(row):
        j = i
        while j < len(row) and row[j] == row[i]:
            j += 1
        n = j - i
        out.append((str(n) if n > 1 else '') + row[i])
        i = j
    return ''.join(out)


for row in grid:
    print("      '%s'," % rle(row))
