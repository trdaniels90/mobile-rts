"""Look comparison: the approved concept beside the model's looks (A, B, C) at the concept's view, all at the same size on
the same grass (the concept's own, mirrored into tiles).
  python tools/blender/preview/styles.py <concept.png> <out.png> <label>=<hi dir>,<game dir>[,<shadow opacity>] ...
(shadow opacity 0.8 by default: revision 4's shadow layer holds cast 0.6 + contact 1.0; give 0.5 for revision 3's layers)
Row 1: the high-resolution renders (R 12), the first look scaled so its tank fills the concept's box, the others at the
same scale (true relative size).
Row 2: the game-resolution sprite (R 4, the HD sprite) blown up with nearest-neighbour to the same size (its real pixels).
Row 3: gameplay sizes on grass: the HD sprite at 1:1 and the 1x sprite (24 px long) at 1:1 and 3x nearest (the concept
scaled to the first look's true size, the same way)."""
import sys
from PIL import Image, ImageDraw, ImageOps
concept, out = sys.argv[1], sys.argv[2]
looks = [(a.split('=')[0], *(a.split('=')[1].split(',') + ['0.8'])[:3]) for a in sys.argv[3:]]
C = Image.open(concept).convert('RGBA'); W, H = C.size
BOX = (266, 190, 1344, 866)                       # the concept tank's box (with its antenna), measured
band = C.crop((0, 0, W, 180)); flip = ImageOps.flip(band)
GRASS = Image.new('RGBA', (W, H))
for i, y in enumerate(range(0, H, 180)): GRASS.paste(band if i % 2 == 0 else flip, (0, y))

SCALE = {}   # one scale per resolution (high-res, game), set by the first look: every model at the same true size (the game's scale)
def place(d, resample, op):
    tank = Image.open(f'{d}/concept_view.png').convert('RGBA'); sh = Image.open(f'{d}/concept_view_shadow.png').convert('RGBA')
    bb = tank.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    k = SCALE.setdefault(resample, (BOX[2] - BOX[0]) / (bb[2] - bb[0])); size = (round(tank.width * k), round(tank.height * k))
    t2 = tank.resize(size, resample); s2 = sh.resize(size, resample)
    shadow = Image.new('RGBA', size, (0, 0, 0, 0)); shadow.putalpha(s2.getchannel('A').point(lambda v: int(v * op)))
    ox, oy = round(BOX[0] - bb[0] * k), round(BOX[1] + ((BOX[3] - BOX[1]) - (bb[3] - bb[1]) * k) / 2 - bb[1] * k)
    g = GRASS.copy()
    for im in (shadow, t2):
        layer = Image.new('RGBA', (W, H)); layer.paste(im, (ox, oy), im); g = Image.alpha_composite(g, layer)
    return g

def small(d, op):
    """Gameplay sizes: the HD sprite 1:1, the 1x sprite 1:1 and at 3x, on a grass patch."""
    tank = Image.open(f'{d}/concept_view.png').convert('RGBA'); sh = Image.open(f'{d}/concept_view_shadow.png').convert('RGBA')
    shadow = Image.new('RGBA', tank.size, (0, 0, 0, 0)); shadow.putalpha(sh.getchannel('A').point(lambda v: int(v * op)))
    return strip(Image.alpha_composite(shadow, tank))

def strip(t0):
    tile = Image.new('RGBA', (W, H // 3), (0, 0, 0, 255)); tile.paste(GRASS.crop((0, 300, W, 300 + H // 3)), (0, 0))
    x = 40
    for s, k in ((1, 1), (4, 1), (4, 3)):
        t = t0
        if s > 1: t = t.resize((t.width // s, t.height // s), Image.LANCZOS)
        if k > 1: t = t.resize((t.width * k, t.height * k), Image.NEAREST)
        tile.alpha_composite(t, (x, (H // 3 - t.height) // 2)); x += t.width + 40
    return tile

def concept_small(game):
    """The concept at gameplay size: its tank scaled to the first look's HD sprite (the same true size), on clear alpha."""
    t = Image.open(f'{game}/concept_view.png'); bb = t.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    k = (bb[2] - bb[0]) / (BOX[2] - BOX[0])
    crop = C.crop((BOX[0] - 40, BOX[1] - 20, BOX[2] + 60, BOX[3] + 40))
    return crop.resize((round(crop.width * k), round(crop.height * k)), Image.LANCZOS)   # (with its own painted grass and shadow)

cols = [('approved concept', C, C, strip(concept_small(looks[0][2])))] + [(lab, place(hi, Image.LANCZOS, float(op)), place(game, Image.NEAREST, float(op)), small(game, float(op))) for lab, hi, game, op in looks]
sheet = Image.new('RGB', (W * len(cols), H * 2 + H // 3), (0, 0, 0))
for i, (lab, top, mid, bot) in enumerate(cols):
    sheet.paste(top.convert('RGB'), (W * i, 0)); sheet.paste(mid.convert('RGB'), (W * i, H))
    if bot is not None: sheet.paste(bot.convert('RGB'), (W * i, H * 2))
    dr = ImageDraw.Draw(sheet)
    for y, t in ((0, lab + ('' if i == 0 else ': high-res render')), (H, lab + ('' if i == 0 else ': game sprite (HD, R 4), real pixels enlarged')),
                 (H * 2, lab + ': gameplay size: HD sprite 1:1, 1x sprite 1:1, 1x sprite at 3x' + (' (painting scaled to the same size)' if i == 0 else ''))):
        if t: dr.rectangle((W * i, y, W * (i + 1), y + 44), fill=(0, 0, 0)); dr.text((W * i + 16, y + 10), t, fill=(255, 255, 255), font_size=26)
sheet.save(out)
