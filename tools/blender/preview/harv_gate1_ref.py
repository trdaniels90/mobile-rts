"""Gate 1 reference for the Ore Truck (harv), RA2 build: no modelling. The locked Allied Ranger and Soviet Wheeled APC (btr)
from their packed sheets (vehicle_compose.py) beside the current voxel Ore Truck as the game draws it, empty and full, at one
world scale (the game camera), plus the load threshold and the facts a concept must keep.
    python3 tools/blender/preview/harv_gate1_ref.py <repo> <capture dir> <out.png>
<capture dir>: the voxel truck's pictures from the game (hullSprite at 2 px a game px: <faction>_<dir>_<load>.png and
meta.json with ox, oy in game px), made by tools/blender/preview/harv_capture.js (kept in tools/blender/reference/harv/gate1/voxel/).
"""
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose
repo, CAP, out = sys.argv[1:4]
BG, FG, DIM = (22, 23, 26), (236, 236, 236), (165, 165, 170)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
meta = {(m['f'], m['k'], m['load']): m for m in json.load(open(os.path.join(CAP, 'meta.json')))}
LAB = ['down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right', 'right']
def vox(f, k, load):   # the voxel truck at R 4 (its 2x picture doubled, nearest: its own pixels kept)
    m = meta[(f, k, load)]; im = Image.open(os.path.join(CAP, '%s_%d_%d.png' % (f, k, load))).convert('RGBA')
    im = im.resize((im.width * 2, im.height * 2), Image.NEAREST); im.info['centre'] = (round(-m['ox'] * 4), round(-m['oy'] * 4)); return im
def sc(im, k):
    o = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS); c = im.info['centre']; o.info['centre'] = (round(c[0] * k), round(c[1] * k)); return o
def terrain(w, h, R):
    g = Image.open(os.path.join(repo, 'grounds/lakes/12.webp')).convert('RGBA').crop((760, 380, 1000, 600))
    g = g.resize((max(1, round(g.width * R / 4)), max(1, round(g.height * R / 4))), Image.LANCZOS); t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t
def ground(ims, R, gap=5, pad=3, labels=None):
    up = max(i.info['centre'][1] for i in ims); dn = max(i.height - i.info['centre'][1] for i in ims); p = round(pad * R)
    W = sum(i.width for i in ims) + round(gap * R) * (len(ims) - 1) + 2 * p; H = up + dn + 2 * p + (18 if labels else 0)
    c = terrain(W, H, R); x = p; d = ImageDraw.Draw(c)
    for j, i in enumerate(ims):
        c.alpha_composite(i, (x, p + up - i.info['centre'][1]))
        if labels: t = labels[j]; d.rectangle((x, H - 18, x + d.textlength(t, font=F(12)) + 6, H), fill=BG); d.text((x + 3, H - 16), t, fill=FG, font=F(12))
        x += i.width + round(gap * R)
    return c
def titled(im, t, sub=None):
    th = 27 + (16 if sub else 0); b = Image.new('RGB', (max(im.width, 1200), im.height + th), BG); b.paste(im.convert('RGB'), (0, th)); d = ImageDraw.Draw(b)
    d.text((6, 4), t, fill=FG, font=FB(15)); 
    if sub: d.text((6, 24), sub, fill=DIM, font=F(12))
    return b
rows = []
for k in (0, 3, 6):
    a = k * math.pi / 4
    ims = [compose(repo, 'ranger', a, shadow=True), compose(repo, 'btr', a, shadow=True), vox('allies', k, 0), vox('allies', k, 1000), vox('soviets', k, 1000)]
    rows.append(titled(ground([sc(i, 2) for i in ims], 8, labels=['Ranger (locked)', 'btr (locked)', 'Ore Truck now: empty', 'full', 'full, Soviet colours']),
                       'One world scale, 8 px a game px (R 4 x2): facing %s' % LAB[k]))
ims = [compose(repo, 'ranger', 0, shadow=True), compose(repo, 'btr', 0, shadow=True), vox('allies', 0, 0), vox('allies', 0, 1000)]
rows.append(titled(ground([sc(i, 0.75) for i in ims], 3), 'PC normal zoom (3 px a game px), facing down-right: Ranger, btr, Ore Truck empty, full'))
rows.append(titled(ground([sc(vox('allies', 0, l), 2) for l in (0, 250, 400, 1000)], 8, labels=['load 0', '250', '400', '1000 (capacity)']),
                   'The current truck has two looks: load up to 300 (30% of 1000) draws empty, over 300 full (models.js hullSprite: harvModel(pal, full))'))
rows.append(titled(ground([sc(vox('allies', k, 1000), 1) for k in range(8)], 4, gap=3, labels=LAB), 'Current Ore Truck, full, the eight directions at the masters\' scale (R 4); unloading at a Refinery it turns to face up-right'))
facts = [
 'data.js harv: Ore Truck, both factions, cost 1400, hp 600, heavy armour, speed 42, turn 3, sight 4, collision r 10, size len 24 x wid 15, capacity 1000; no weapon',
 'Measured now (voxel harvModel, game px): 24 long over the bumpers (x -12..12), 14 wide over the tyres, cab front at x 8, cab roof 12-13, ore bin dome to 14',
 '  wheels: two axles at x +-6.5, tyre radius 3.4 (four big tyres); world.js VEH_DEATH.harv throws wheels from (+-6, +-6), a crewman from (6, -2) at height 7',
 'Locked comparison: Ranger 18.0 x 10.9 drawn, cab roof 6.7 (data.js 15 x 10, r 7); btr 24.9 x 12.8, roof 7.5, mount 9.53 (data.js 25 x 13, r 9)',
 'Load: mining adds 60 every 0.3 s (dust puffs at the truck), unloading takes 80 every 0.1 s at the Refinery dock; u.load is sent to online copies',
 'Behaviours to keep: empty and full looks (threshold 30%); headlights at the cab\'s front corners (art.js navLights: x 8, 5 out, 6 up; ground pools 17 and 30 ahead)',
 '  the docked pose (faces -pi/2: up-right on screen); team colour on cab and hood (both factions build it: the masters\' native colour is a choice)',
 '  no turret or gun layers; the wreck from the same pictures; "big" vehicle tyre ruts (look.js); the build-menu picture',
]
t = Image.new('RGB', (1500, 22 * len(facts) + 12), BG); d = ImageDraw.Draw(t)
for j, l in enumerate(facts): d.text((6, 6 + 22 * j), l, fill=FG if not l.startswith('  ') else DIM, font=F(13))
rows.append(titled(t, 'Facts the concept must respect'))
W = max(r.width for r in rows) + 40; H = sum(r.height for r in rows) + 16 * len(rows) + 70
s = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(s); d.text((20, 12), 'Ore Truck (harv) - Gate 1 reference (RA2 build)', fill=FG, font=FB(24))
d.text((20, 44), 'Locked vehicles from their packed sheets (Ranger 71d3881faac7, btr 8c34b55ec4a9); the Ore Truck as the game draws it today (voxel). No modelling.', fill=DIM, font=F(13))
y = 70
for r in rows: s.paste(r, (20, y)); y += r.height + 16
s.save(out); print('wrote', out, s.size)
