"""Workflow steps 4-5 of the vehicle standard (docs/vehicle-art-template.md) on one sheet: a new vehicle against its
concept and beside the approved Medium Tank at identical world scale, on Red Horizon terrain (a baked ground sheet).
    python3 tools/blender/preview/approval_sheet.py <repo> <out.png> --hi <dir> --game <dir> --concept <8-view png>
        [--views 0,3] [--battle <png>,<png>] [--ground grounds/lakes/12.webp:760,380,1000,600] [--ref mtank]
--hi: the vehicle script's concept views at --hi (R 12); --game: the same at R 4 (the masters' scale). Views are the game's
eight directions (0 = the concept's "facing down-right", 3 = "facing left"); the concept sheet is the 4 x 2 grid of eight
views in the game's direction order across then down. Nothing is resized on its own: both tanks are scaled together."""
import sys, os, math
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
from vehicle_compose import compose

a = sys.argv[1:]; repo, out = a[0], a[1]
opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
hi, game, concept = opt('--hi'), opt('--game'), opt('--concept')
views = [int(v) for v in opt('--views', '0,3').split(',')]; ref = opt('--ref', 'mtank')
NAMES = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
LABELS = ['facing down-right', 'facing down', 'facing down-left', 'facing left', 'facing up-left', 'facing up', 'facing up-right', 'facing right']
gfile, gbox = opt('--ground', 'grounds/lakes/12.webp:760,380,1000,600').split(':')
GROUND = Image.open(os.path.join(repo, gfile)).convert('RGBA').crop(tuple(int(v) for v in gbox.split(',')))   # 1 px a game px
BG = (18, 18, 20)

def whole(d, k):
    """A render with its shadow layer under it (alpha x 0.8, as the game draws it); the unit's ground point at the centre."""
    v = Image.open(os.path.join(d, 'dir%d_%s.png' % (k, NAMES[k]))).convert('RGBA')
    o = Image.new('RGBA', v.size, (0, 0, 0, 0)); sp = os.path.join(d, 'dir%d_%s_shadow.png' % (k, NAMES[k]))
    if os.path.exists(sp): o.putalpha(Image.open(sp).getchannel('A').point(lambda x: int(x * 0.8)))
    o.alpha_composite(v); o.info['centre'] = (v.width // 2, v.height // 2); return o

def terrain(w, h, R):
    g = GROUND.resize((GROUND.width * R, GROUND.height * R), Image.LANCZOS)
    t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t

def pair(k):
    """The Medium Tank (its approved sheets) and the new vehicle at R 4, facing k, on terrain, ground points on one line."""
    r = compose(repo, ref, face=k * math.pi / 4, shadow=True); R = r.info['R']; rc = r.info['centre']
    vv = whole(game, k); c0 = vv.info['centre']; bb = vv.getbbox(); v = vv.crop(bb); vc = (c0[0] - bb[0], c0[1] - bb[1])
    gap = 10 * R; up = max(rc[1], vc[1]); dn = max(r.height - rc[1], v.height - vc[1])
    W = gap + r.width + gap + v.width + gap; H = up + dn + 2 * gap
    s = terrain(W, H, R); s.alpha_composite(r, (gap, gap + up - rc[1])); s.alpha_composite(v, (2 * gap + r.width, gap + up - vc[1]))
    return s, R

def label(im, text, w=None):
    b = Image.new('RGB', (max(w or 0, im.width), im.height + 24), BG); b.paste(im.convert('RGB'), (0, 24))
    ImageDraw.Draw(b).text((6, 6), text, fill=(235, 235, 235)); return b

def hstack(ims, pad=12):
    W = sum(i.width for i in ims) + pad * (len(ims) - 1); H = max(i.height for i in ims)
    o = Image.new('RGB', (W, H), BG); x = 0
    for i in ims: o.paste(i, (x, 0)); x += i.width + pad
    return o

rows = []
C = Image.open(concept).convert('RGB'); cw, ch = C.width // 4, C.height // 2
for k in views:
    c = C.crop(((k % 4) * cw, (k // 4) * ch + 22, (k % 4 + 1) * cw, (k // 4 + 1) * ch))
    h = whole(hi, k); bb = h.getbbox(); pad = 40
    g = Image.new('RGBA', h.size, (110, 122, 60, 255)); g.alpha_composite(h)
    g = g.crop((bb[0] - pad, bb[1] - pad, bb[2] + pad, bb[3] + pad))
    H = 520; c2 = c.resize((round(c.width * H / c.height), H), Image.LANCZOS); g2 = g.resize((round(g.width * H / g.height), H), Image.LANCZOS)
    rows.append(hstack([label(c2, 'Approved concept: ' + LABELS[k]), label(g2, 'New model, high-resolution render (12 px a game px), the game camera: ' + LABELS[k])]))
strips = [pair(k) for k in views]; R = strips[0][1]
rows.append(hstack([label(s.resize((s.width * 2, s.height * 2), Image.NEAREST), 'True world scale, native 4x masters enlarged 2x: left Medium Tank (approved), right Heavy Tank') for s, _ in strips]))
for spx, name in ((3, 'iPhone, normal zoom (3 screen px a game px)'), (2, 'PC 1x at zoom 2 (2 screen px a game px)')):
    g = [s.resize((round(s.width * spx / R), round(s.height * spx / R)), Image.LANCZOS) for s, _ in strips]
    rows.append(hstack([label(x, ('iPhone' if spx == 3 else 'PC') + ' %d px a game px' % spx) for x in g] + [label(x.resize((x.width * 3, x.height * 3), Image.NEAREST), 'Gameplay size: ' + name + ', enlarged 3x to inspect') for x in g]))
for f in (opt('--battle') or '').split(',') if opt('--battle') else []:
    im = Image.open(f).convert('RGB'); rows.append(label(im, 'In a battle (river map, the game\'s renderer): Medium Tanks drawn by the game, Heavy Tank renders in their place beside them - ' + os.path.basename(f)))
W = max(r.width for r in rows); sheet = Image.new('RGB', (W, sum(r.height + 16 for r in rows)), BG); y = 0
for r in rows: sheet.paste(r, (0, y)); y += r.height + 16
sheet.save(out); print('wrote', out, sheet.size)
