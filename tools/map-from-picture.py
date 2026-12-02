#!/usr/bin/env python3
"""Trace an isometric map picture (RA2-style, 2:1, the game's 30-degree view) into a fixed layout for src/maps.js.

    python3 tools/map-from-picture.py <repo> [--debug <out.png>]

Made for the owner's ChatGPT map picture of Copper Bluffs (maps/designs/bluffs.png, 2026-11-29; branch claude/ra2-models).
Everything about that picture is in SPEC below: its scale (U picture px for one cell's diamond across), the plateaus'
tops as they are seen in the picture, the ramps, pads, ore, gems, bridge, start positions and the tracks. The rest
(water, woods, rock piles, dirt) is read from the picture's colours, cell by cell.

The map is a square of N cells; its diamond on the screen holds the whole picture, centred. Cells outside the picture
take the picture's edge band mirrored (no ore, gems, pads or cliff faces there), so the river runs on to the map's
edges and the woods carry on.

Plateaus: a cell is on a plateau's top where its ground point, MASK px up the screen, is inside the top's outline (the
outline as seen, so the cliff face below it covers the low cells it hides). Its contents are read LIFT px up the
screen (the top is drawn that much higher). A rim of cliff ('#') goes round each top, RIM cells wide, except at its
ramps and its `open` sides (sloped, no rock).

Writes the map's rows, `high` rows (the plateau letter of each top cell, '.' none), and the rest as JS to stdout.
"""
import sys, math, json, re
import numpy as np
from PIL import Image

N, U = 120, 30.0                 # cells a side; picture px across one cell's diamond
LIFT, MASK, RIM = 57, 50, 1.6    # a plateau's top drawn LIFT px higher; the mask's offset; rim width (cells)
SPEC = {
    'picture': 'maps/designs/bluffs.png',
    # Plateau tops as seen (picture px), each with ramps [x, y (cells, at the top's edge), dx, dy, half width, length]
    # and `open`: picture-x limits of a side with no cliff (ground point x below it: no rim, a slope instead).
    'plateaus': {
        'a': {'top': [(45, 165), (70, 110), (110, 60), (170, 40), (260, 28), (350, 22), (430, 35), (480, 55), (505, 90),
                      (515, 140), (520, 200), (450, 200), (350, 198), (250, 198), (150, 197), (70, 195)]},
        'b': {'top': [(1023, 770), (1083, 733), (1137, 690), (1250, 680), (1350, 680), (1450, 690), (1475, 750),
                      (1490, 822), (1400, 826), (1300, 825), (1200, 822), (1150, 818), (1080, 795)]},
        'c': {'top': [(1060, 315), (1150, 312), (1250, 318), (1350, 312), (1450, 300), (1536, 300), (3000, 300),
                      (3000, -1600), (1060, -1600)], 'open': 1080},
    },
    'pads': [(31, 31, 6, 6), (69, 58, 5, 5), (76, 79, 6, 6)],
    'spawns': [(34, 34), (79, 82)],
    # Tracks (picture px, ground level; the shelf's track is on its top and is lifted).
    'tracks': [
        [(820, 0), (860, 60), (940, 110), (1020, 150), (1070, 200), (1060, 250), (1000, 290), (900, 330), (840, 360), (790, 410)],
        [(790, 410), (700, 375), (600, 360), (500, 350), (400, 330)],
        [(930, 480), (1000, 520), (1080, 560), (1160, 580), (1280, 600), (1400, 620), (1536, 640)],
        [(1200, 585), (1080, 620), (1060, 660), (1090, 700)],
        [(0, 600), (120, 560), (240, 530), (360, 520), (480, 536), (530, 570), (490, 620), (450, 680), (460, 740),
         (500, 790), (580, 830), (680, 880), (780, 920), (860, 960), (900, 1024)],
    ],
    'shelfTrack': [(1070, 250), (1120, 260), (1200, 280), (1280, 292)],
}


def to_screen(cx, cy):   # a cell point (cell units, x across, y down) to picture px at ground level
    return 768 + (cx - cy) * U / 2, 512 + (cx + cy - N) * U / 4


def to_cell(X, Y):
    a, b = (X - 768) / (U / 2), (Y - 512) / (U / 4)
    return (a + b + N) / 2, (b - a + N) / 2


def inside(poly, x, y):
    c = False
    for i in range(len(poly)):
        (x0, y0), (x1, y1) = poly[i - 1], poly[i]
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0): c = not c
    return c


def tri(v, lo, hi, band):   # reflect a coordinate outside [lo, hi) into the band at that edge (a triangle wave)
    if lo <= v < hi: return v, False
    if v < lo:
        t = (lo - v) % (2 * band); return lo + (t if t < band else 2 * band - t), True
    t = (v - hi) % (2 * band); return hi - 1 - (t if t < band else 2 * band - t), True


def main():
    repo = sys.argv[1]
    dbg = sys.argv[sys.argv.index('--debug') + 1] if '--debug' in sys.argv else None
    im = np.asarray(Image.open(repo + '/' + SPEC['picture']).convert('RGB')).astype(int)
    H, W = im.shape[:2]
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b)
    s = (mx - mn) / np.maximum(mx, 1)
    water = (b > r + 8) & (b > g - 5) & (b > 40)
    tree = (mx < 90) & (g >= r) & ~water
    face = (r > g + 45) & (r - b > 60)
    dirt = (r > g + 8) & (r - b > 45) & (mx > 105) & ~face
    grey = (s < 0.25) & (mx > 70) & (mx < 215) & ~water
    ore = (r > 175) & (g > 150) & (b < 120) & (r - b > 80)
    gemp = ((b > g + 25) & (r > g + 10)) | ((r > 140) & (g < r * 0.55) & ~face) | (b > g + 40)
    cls = np.zeros((H, W), np.int8)   # 0 grass 1 tree 2 dirt 3 grey 4 ore 5 water 6 gem 7 face
    cls[dirt] = 2; cls[grey] = 3; cls[tree] = 1; cls[face] = 7; cls[ore] = 4; cls[water] = 5; cls[gemp & ~water & ~ore & ~face] = 6

    # the pads and the bridge are laid out from SPEC: their grey is not rock (the mirrored edge band reads them too)
    for poly in [[(687, 120), (770, 78), (857, 122), (787, 162)], [(860, 610), (960, 567), (1005, 592), (905, 637)],
                 [(655, 825), (720, 782), (800, 815), (715, 857)], [(770, 440), (840, 420), (950, 470), (880, 500)]]:
        x0, x1 = min(p[0] for p in poly), max(p[0] for p in poly); y0, y1 = min(p[1] for p in poly), max(p[1] for p in poly)
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if inside(poly, x, y) and cls[y, x] != 5: cls[y, x] = 0
    tops = {k: [(x, y + MASK) for x, y in p['top']] for k, p in SPEC['plateaus'].items()}
    high = [['.'] * N for _ in range(N)]
    for cy in range(N):
        for cx in range(N):
            X, Y = to_screen(cx + 0.5, cy + 0.5)
            for k, poly in tops.items():
                if inside(poly, X, Y): high[cy][cx] = k
    # rim: open cells within RIM of a top, not on an open side
    rim = [[False] * N for _ in range(N)]
    for cy in range(N):
        for cx in range(N):
            if high[cy][cx] != '.': continue
            for dy in range(-2, 3):
                for dx in range(-2, 3):
                    x, y = cx + dx, cy + dy
                    if 0 <= x < N and 0 <= y < N and high[y][x] != '.' and math.hypot(dx, dy) <= RIM:
                        op = SPEC['plateaus'][high[y][x]].get('open')
                        if op is None or to_screen(cx + 0.5, cy + 0.5)[0] >= op: rim[cy][cx] = True
    pads = SPEC['pads']
    grid = [['.'] * N for _ in range(N)]
    samples = [(i / 4, j / 4) for i in range(-1, 2) for j in range(-1, 2)] + [(i / 8, j / 8) for i in (-3, 3) for j in (-1, 1)]
    for cy in range(N):
        for cx in range(N):
            if rim[cy][cx]: grid[cy][cx] = '#'; continue
            lift = LIFT if high[cy][cx] != '.' else 0
            cnt = np.zeros(8)
            out_any = False
            for i, j in samples:
                X, Y = to_screen(cx + 0.5 + i, cy + 0.5 + j)
                Y -= lift
                X, ox = tri(X, 0, W, 300); Y, oy = tri(Y, 0, H, 150)
                c = cls[int(Y), int(X)]
                if ox or oy:
                    out_any = True
                    if c in (4, 6, 7): c = 0
                if c == 7: c = 0
                cnt[c] += 1
            n = len(samples)
            ch = '.'
            if cnt[5] / n > 0.45: ch = '~'
            elif cnt[1] / n > 0.5: ch = 'T'
            elif cnt[3] / n > 0.28: ch = 'r'
            elif cnt[2] / n > 0.4: ch = ','
            grid[cy][cx] = ch
    # bridge: along x through the river at the picture's bridge (cells 3 wide)
    (ax, ay), (bx, by) = to_cell(790, 430), to_cell(930, 480)
    by = int(round((ay + by) / 2 - 0.5))
    b0, b1 = int(round(ax)), int(round(bx))
    for y in range(by - 1, by + 2):
        for x in range(b0, b1 + 1): grid[y][x] = '='
    for y in (by - 2, by + 2):   # the river either side of the deck
        for x in range(b0 + 2, b1 - 1):
            if grid[y][x] != '~': grid[y][x] = '~'
    # dirt read from the colours: only broad patches (small ones were sunlit grass); the tracks are laid below
    seen = set()
    for y0 in range(N):
        for x0 in range(N):
            if grid[y0][x0] != ',' or (x0, y0) in seen: continue
            comp, i = [(x0, y0)], 0; seen.add((x0, y0))
            while i < len(comp):
                x, y = comp[i]; i += 1
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    q = (x + dx, y + dy)
                    if 0 <= q[0] < N and 0 <= q[1] < N and q not in seen and grid[q[1]][q[0]] == ',': seen.add(q); comp.append(q)
            if len(comp) < 12:
                for x, y in comp: grid[y][x] = '.'
    # pads: open ground (grass under the concrete) with a ring of dirt
    for x0, y0, w, h in pads:
        for y in range(y0 - 1, y0 + h + 1):
            for x in range(x0 - 1, x0 + w + 1): grid[y][x] = '.' if x0 <= x < x0 + w and y0 <= y < y0 + h else ','
    # ore: cells on each ore plateau whose (lifted) samples show the yellow; then filled out
    for cy in range(N):
        for cx in range(N):
            if high[cy][cx] not in 'ab' or grid[cy][cx] in '#T': continue
            k = 0
            for i, j in samples:
                X, Y = to_screen(cx + 0.5 + i, cy + 0.5 + j); Y -= LIFT
                if 0 <= X < W and 0 <= Y < H:
                    y0, x0 = int(Y), int(X)
                    k += (cls[max(0, y0 - 4):y0 + 5, max(0, x0 - 6):x0 + 7] == 4).mean()
            if k / len(samples) > 0.11: grid[cy][cx] = 'o'
            elif grid[cy][cx] == ',': grid[cy][cx] = '.'   # (the field's grass: its gold read as dirt)
    # ore fields of fewer than 10 cells (stray yellow) are dropped
    seen = set()
    for y0 in range(N):
        for x0 in range(N):
            if grid[y0][x0] != 'o' or (x0, y0) in seen: continue
            comp, i = [(x0, y0)], 0; seen.add((x0, y0))
            while i < len(comp):
                x, y = comp[i]; i += 1
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        q = (x + dx, y + dy)
                        if 0 <= q[0] < N and 0 <= q[1] < N and q not in seen and grid[q[1]][q[0]] == 'o': seen.add(q); comp.append(q)
            if len(comp) < 10:
                for x, y in comp: grid[y][x] = '.'
    # gems: a field where each picture field is (seen; the shelf's lifted)
    gems = []
    for (X, Y, lift, rad) in [(1300, 160, LIFT, 5.0), (180, 760, 0, 5.0)]:
        gx, gy = to_cell(X, Y + lift); gems.append((round(gx, 1), round(gy, 1), rad))
        for y in range(int(gy - rad - 1), int(gy + rad + 2)):
            for x in range(int(gx - rad - 1), int(gx + rad + 2)):
                if math.hypot(x + 0.5 - gx, y + 0.5 - gy) <= rad and grid[y][x] in 'Tr,': grid[y][x] = '.'
    # tracks: dirt under them, and their wheel ruts (G.road)
    roads = []
    for t, lift in [(p, 0) for p in SPEC['tracks']] + [(SPEC['shelfTrack'], LIFT)]:
        pts = [to_cell(X, Y + lift) for X, Y in t]
        roads.append([[round(x, 1), round(y, 1)] for x, y in pts])
        for (ax, ay), (bx2, by2) in zip(pts, pts[1:]):
            n = int(math.hypot(bx2 - ax, by2 - ay) * 3) + 1
            for k in range(n + 1):
                x, y = ax + (bx2 - ax) * k / n, ay + (by2 - ay) * k / n
                for oy in (-1, 0, 1):
                    for ox in (-1, 0, 1):
                        X0, Y0 = int(x + ox * 0.3), int(y + oy * 0.3)   # (narrow: the picture's tracks are two ruts in the grass)
                        if 0 <= X0 < N and 0 <= Y0 < N and grid[Y0][X0] in '.Tr': grid[Y0][X0] = ','
    # ramps (heights in world.js; here only: no rock or woods on them)
    ramps = {'a': [], 'b': [], 'c': []}
    def ramp(k, X, Y, dx, dy, w, ln):
        x, y = to_cell(X, Y + MASK)
        ramps[k].append([round(x, 1), round(y, 1), dx, dy, w, ln])
        for cy in range(N):
            for cx in range(N):
                ux, uy = cx + 0.5 - x, cy + 0.5 - y
                al, ac = ux * dx + uy * dy, abs(-ux * dy + uy * dx)
                if -2 < al < ln + 1 and ac < w + 0.5 and high[cy][cx] == '.':
                    rim[cy][cx] = False
                    if grid[cy][cx] in '#Tr': grid[cy][cx] = ','
    q = math.sqrt(0.5)
    ramp('a', 520, 110, q, -q, 3.0, 7)        # TL plateau: its east side, toward the north base
    ramp('b', 1050, 755, -q, q, 3.0, 7)       # BR plateau: its west corner, where the track climbs
    cx0, cy0 = to_cell(1065, 63)              # the shelf's open west side (ground y -240 to 365): one broad slope
    ramps['c'].append([round(cx0, 1), round(cy0, 1), -q, q, 26, 5])

    enc = lambda s: ''.join((str(len(m.group())) if len(m.group()) > 1 else '') + m.group()[0] for m in re.finditer(r'(.)\1*', s))
    rows = [enc(''.join(r)) for r in grid]
    hrows = [enc(''.join(r)) for r in high]
    out = {'rows': rows, 'high': hrows, 'gems': gems, 'roads': roads, 'ramps': ramps, 'pads': pads, 'spawns': SPEC['spawns'],
           'bridge': [b0, by - 1, b1, by + 1]}
    print(json.dumps(out))
    if dbg:   # the layout drawn at the picture's own view, beside the picture
        pal = {'.': (110, 170, 60), 'T': (20, 70, 20), ',': (200, 160, 90), 'r': (150, 150, 150), '~': (30, 60, 200),
               '=': (240, 240, 240), '#': (200, 90, 40), 'o': (255, 230, 0)}
        D = Image.new('RGB', (W, H)); px = D.load()
        for Y in range(H):
            for X in range(W):
                cx, cy = to_cell(X, Y)
                x, y = int(cx), int(cy)
                if 0 <= x < N and 0 <= y < N:
                    c = pal[grid[y][x]]
                    if high[y][x] != '.': c = tuple(min(255, v + 40) for v in c)
                    if any(x0 <= x < x0 + w and y0 <= y < y0 + h for x0, y0, w, h in pads): c = (90, 90, 90)
                    if any(math.hypot(x + 0.5 - a, y + 0.5 - b2) <= rr for a, b2, rr in gems): c = (255, 0, 255)
                    px[X, Y] = c
        both = Image.new('RGB', (W, H * 2)); both.paste(Image.fromarray(im.astype(np.uint8)), (0, 0)); both.paste(D, (0, H))
        both.resize((W // 2, H)).save(dbg)
        F = Image.new('RGB', (N * 6, N * 3)); fp = F.load()   # the whole map's diamond, picture's frame outlined
        for Y in range(N * 3):
            for X in range(N * 6):
                a, b2 = (X - N * 3) / 3, (Y - N * 1.5) / 1.5
                cx, cy = (a + b2 + N) / 2, (b2 - a + N) / 2
                x, y = int(cx), int(cy)
                if 0 <= x < N and 0 <= y < N:
                    c = pal[grid[y][x]]
                    if high[y][x] != '.': c = tuple(min(255, v + 40) for v in c)
                    fp[X, Y] = c
        from PIL import ImageDraw
        k = 6 / U   # picture px to F px
        ImageDraw.Draw(F).rectangle([N * 3 - 768 * k, N * 1.5 - 512 * k, N * 3 + 768 * k, N * 1.5 + 512 * k], outline=(255, 0, 0))
        F.resize((N * 6 * 2, N * 3 * 2), Image.NEAREST).save(dbg.replace('.png', '-whole.png'))


if __name__ == '__main__':
    main()
