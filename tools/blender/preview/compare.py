import sys
from PIL import Image, ImageDraw, ImageOps
concept, d, out, label, resample = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]
C = Image.open(concept).convert('RGBA'); W, H = C.size
box = (266, 190, 1344, 866)   # the concept tank's box (with its antenna), measured
# Grass: the concept's top band (no tank), mirrored up and down so the tiles join without seams.
band = C.crop((0, 0, W, 180)); flip = ImageOps.flip(band)
grass = Image.new('RGBA', (W, H))
for i, y in enumerate(range(0, H, 180)): grass.paste(band if i % 2 == 0 else flip, (0, y))
tank = Image.open(f'{d}/concept_view.png').convert('RGBA'); sh = Image.open(f'{d}/concept_view_shadow.png').convert('RGBA')
bb = tank.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
k = (box[2] - box[0]) / (bb[2] - bb[0])
rs = Image.NEAREST if resample == 'nearest' else Image.LANCZOS
size = (round(tank.width * k), round(tank.height * k))
t2 = tank.resize(size, rs); s2 = sh.resize(size, rs)
shadow = Image.new('RGBA', size, (0, 0, 0, 0)); shadow.putalpha(s2.getchannel('A').point(lambda v: int(v * 0.5)))
ox, oy = round(box[0] - bb[0] * k), round(box[1] + ((box[3] - box[1]) - (bb[3] - bb[1]) * k) / 2 - bb[1] * k)
layer = Image.new('RGBA', (W, H)); layer.paste(shadow, (ox, oy), shadow); g2 = Image.alpha_composite(grass, layer)
layer = Image.new('RGBA', (W, H)); layer.paste(t2, (ox, oy), t2); g2 = Image.alpha_composite(g2, layer)
sheet = Image.new('RGBA', (W * 2, H)); sheet.paste(C, (0, 0)); sheet.paste(g2, (W, 0))
dr = ImageDraw.Draw(sheet); dr.rectangle((0, 0, W * 2, 40), fill=(0, 0, 0, 150))
dr.text((14, 12), 'approved concept', fill=(255, 255, 255)); dr.text((W + 14, 12), label, fill=(255, 255, 255))
sheet.convert('RGB').save(out)
