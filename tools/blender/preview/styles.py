"""Look comparison: the approved concept beside the model's looks (A, B, C) at the concept's view, all at the same size on
the same grass (the concept's own, mirrored into tiles).
  python tools/blender/preview/styles.py <concept.png> <out.png> <label>=<hi dir>,<game dir> ...
Row 1: the high-resolution renders (R 12), each scaled so the tank fills the concept's box.
Row 2: the game-resolution sprite (R 4, the HD sprite) blown up with nearest-neighbour to the same size (its real pixels).
Row 3: gameplay sizes on grass: the HD sprite at 1:1 and the 1x sprite (24 px long) at 1:1 and 3x nearest."""
import sys
from PIL import Image, ImageDraw, ImageOps
concept, out = sys.argv[1], sys.argv[2]
looks = [(a.split('=')[0], *a.split('=')[1].split(',')) for a in sys.argv[3:]]
C = Image.open(concept).convert('RGBA'); W, H = C.size
BOX = (266, 190, 1344, 866)                       # the concept tank's box (with its antenna), measured
band = C.crop((0, 0, W, 180)); flip = ImageOps.flip(band)
GRASS = Image.new('RGBA', (W, H))
for i, y in enumerate(range(0, H, 180)): GRASS.paste(band if i % 2 == 0 else flip, (0, y))

def place(d, resample):
    tank = Image.open(f'{d}/concept_view.png').convert('RGBA'); sh = Image.open(f'{d}/concept_view_shadow.png').convert('RGBA')
    bb = tank.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    k = (BOX[2] - BOX[0]) / (bb[2] - bb[0]); size = (round(tank.width * k), round(tank.height * k))
    t2 = tank.resize(size, resample); s2 = sh.resize(size, resample)
    shadow = Image.new('RGBA', size, (0, 0, 0, 0)); shadow.putalpha(s2.getchannel('A').point(lambda v: int(v * 0.5)))
    ox, oy = round(BOX[0] - bb[0] * k), round(BOX[1] + ((BOX[3] - BOX[1]) - (bb[3] - bb[1]) * k) / 2 - bb[1] * k)
    g = GRASS.copy()
    for im in (shadow, t2):
        layer = Image.new('RGBA', (W, H)); layer.paste(im, (ox, oy), im); g = Image.alpha_composite(g, layer)
    return g

def small(d):
    """Gameplay sizes: the HD sprite 1:1, the 1x sprite 1:1 and at 3x, on a grass patch."""
    tank = Image.open(f'{d}/concept_view.png').convert('RGBA'); sh = Image.open(f'{d}/concept_view_shadow.png').convert('RGBA')
    shadow = Image.new('RGBA', tank.size, (0, 0, 0, 0)); shadow.putalpha(sh.getchannel('A').point(lambda v: int(v * 0.5)))
    def on_grass(im, s, k=1):
        im = im.resize((im.width // s, im.height // s), Image.LANCZOS) if s > 1 else im
        g = GRASS.crop((300, 0, 300 + im.width, im.height)).resize((im.width // 1, im.height // 1))
        g = g.resize((round(g.width / 3) or 1, round(g.height / 3) or 1)).resize(g.size, Image.NEAREST) if False else g
        return im, g
    tile = Image.new('RGBA', (W, H // 3), (0, 0, 0, 255)); tile.paste(GRASS.crop((0, 300, W, 300 + H // 3)), (0, 0))
    x = 40
    for s, k in ((1, 1), (4, 1), (4, 3)):
        t = Image.alpha_composite(shadow, tank)
        if s > 1: t = t.resize((t.width // s, t.height // s), Image.LANCZOS)
        if k > 1: t = t.resize((t.width * k, t.height * k), Image.NEAREST)
        tile.alpha_composite(t, (x, (H // 3 - t.height) // 2)); x += t.width + 40
    return tile

cols = [('approved concept', C, C, None)] + [(lab, place(hi, Image.LANCZOS), place(game, Image.NEAREST), small(game)) for lab, hi, game in looks]
sheet = Image.new('RGB', (W * len(cols), H * 2 + H // 3), (0, 0, 0))
for i, (lab, top, mid, bot) in enumerate(cols):
    sheet.paste(top.convert('RGB'), (W * i, 0)); sheet.paste(mid.convert('RGB'), (W * i, H))
    if bot is not None: sheet.paste(bot.convert('RGB'), (W * i, H * 2))
    dr = ImageDraw.Draw(sheet)
    for y, t in ((0, lab + ('' if i == 0 else ': high-res render')), (H, lab + ('' if i == 0 else ': game sprite (HD, R 4), real pixels enlarged')),
                 (H * 2, '' if i == 0 else lab + ': gameplay size: HD sprite 1:1, 1x sprite 1:1, 1x sprite at 3x')):
        if t: dr.rectangle((W * i, y, W * (i + 1), y + 44), fill=(0, 0, 0)); dr.text((W * i + 16, y + 10), t, fill=(255, 255, 255), font_size=26)
sheet.save(out)
