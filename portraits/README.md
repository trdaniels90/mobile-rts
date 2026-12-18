# HUD portraits

Illustrated portraits for the PC HUD (round 4): the production cards, the selection strip (one unit, a structure, the type
tiles of a group, the queue) and the full type list. The battlefield never uses them; replacing a picture here changes only
the HUD. Shown when round 4 is on (the diagnostics build, or `?hud=r4`). The roster and what each faction still lacks are
listed in `STATUS.md` (`node tools/portrait-status.js <repo>` rewrites it).

## How the game finds them

- `manifest.json` lists what exists: `items["<faction>/<type>"] = { file, w, h, src }`.
  - `<type>` is the unit or structure id in `src/data.js` (`htank`, `rifle`, `factory`...), lower case.
  - `<faction>` is `allies`, `soviets` or `rebels`. A picture shared by every faction can go under `any/<type>`.
  - An optional `<faction>/<type>-strip` gives the selection strip its own crop (it is less wide than a production card).
  - `src` is `final` for finished art, `concept-crop` for the temporary pictures cut from the concept images.
- Anything not listed falls back to the production picture the game draws itself (`tabCameoURL` in `src/art.js`), so a
  missing portrait never breaks the HUD.
- File: `portraits/<faction>/<type>.webp`.

## Adding a finished portrait (one at a time, no HUD rebuild)

```
node tools/portraits.js <repo> add <picture.png> <faction>/<type>
```

It crops the picture to 16:10 from its centre if needed, scales it to 640 x 400, writes `portraits/<faction>/<type>.webp`,
marks it `final` in `manifest.json` with a version stamp (`v`: browsers then fetch the new picture, not a cached one) and
rewrites `STATUS.md`. To publish it, send only that `.webp` and `manifest.json`; the game code and the HUD stay as they are,
and the next battle shows it. `node tools/portraits.js <repo> remove <faction>/<type>` returns to the fallback.

First batch (Taylor, round 4.1): `soviets/rifle` (Rifle Infantry), `soviets/htank` (Heavy Tank), `soviets/mammoth`
(Mammoth Tank), `soviets/factory` (War Factory). The other ids are in `STATUS.md`.

## The art (for whoever produces it)

Every portrait is one picture used in several frames by cropping, so keep the subject inside the safe area.

| | Source (deliver) | Runtime (in the repo) |
|---|---|---|
| Size | 1600 × 1000 px (16:10), PNG, sRGB | 640 × 400 px WebP, quality 88 |
| Transparency | none: opaque, with its backdrop | none |
| Safe area | the whole subject inside the centred 1150 × 760 px box | |
| Crops made from it | production card about 2:1, strip portrait 1.45:1, group tiles 1.15:1 | |

- **Backdrop:** a plain dark studio backdrop with a soft vignette, lighter behind the subject, no scenery, no text, no
  frame, no price, no logo. Soviets: warm charcoal (#2a2522 at the centre to #0d0b0a). Allies: dark slate navy (#1e2836 to
  #0a0e14). Rebels: dusty olive brown with a hint of ground haze (#3a3526 to #12110c).
- **Light:** a key light from the upper left, a cool rim light from the right, a soft shadow under the subject.
- **Vehicles, aircraft, ships:** a three-quarter front view from the left, about 30° above, the same angle for every one,
  realistic military proportions, detailed armour and equipment, worn faction paint (Soviets oxblood red and steel,
  Allies slate blue and gunmetal, Rebels olive, sand and teal patches over captured hardware). Aircraft in flight attitude,
  slightly banked; ships on a strip of dark water.
- **Infantry:** head and shoulders, three-quarter, serious, 1989 equipment for the faction (Allies: PASGT-style helmet and
  woodland webbing; Soviets: SSh-68-style helmet and khaki field uniform; Rebels: mixed captured kit, scarves, caps).
  Each role recognisable from its kit (the rocket soldier's launcher over the shoulder, the engineer's tools, the
  flamethrower's tank hose, the sniper's ghillie hood, the signals operator's headset and radio). Eyes at about 40% of
  the height, the top of the helmet at least 140 px from the top edge.
- **Structures and defences:** a detailed miniature architectural illustration of the building as the game shows it,
  from the same three-quarter view, on a small patch of ground.
- **Original work only:** nothing traced or copied from Command & Conquer, Red Alert or any other game (see `CREDITS.md`).

## The temporary pictures

The 27 pictures marked `concept-crop` were cut from the owner's three concept images (2026-12-17) and enlarged. They are low
resolution (about 120 × 60 px of the original each) and only stand in until finished portraits arrive.
