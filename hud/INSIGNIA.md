# Faction insignia: replacement artwork (PC HUD, round 4.1)

The insignia sits on its own plate in the top left of the PC sidebar, beside the credits. The Soviet one in the game now is a
drawn placeholder (`tools/bake-hud.js`). A finished insignia replaces it without code changes.

## What to supply

| | |
|---|---|
| Source file | PNG, **1024 x 1024 px**, square, 8-bit RGBA |
| Background | **Transparent**. No plate, frame, glow or drop shadow: the HUD draws the plate, its bevel and the shadow |
| Safe area | Keep the design inside the **centred circle 860 px across** (84%). Nothing important within 82 px of an edge |
| Smallest detail | Lines and gaps at least **24 px** wide in the source. It shows at 70 to 110 screen pixels across on PC (1080p to 4K), so finer detail is lost |
| Shape | Reads as a solid silhouette at 48 px: test it scaled down before handing it over |
| Light | Upper left, as on every HUD picture. Metal relief (brass, enamel, steel) is welcome; keep shading inside the shape |
| Colours | Soviets: crimson enamel, brass, ivory; no bright red over large areas (bright red is kept for active controls and warnings). Allies: navy, aluminium, white. Rebels: olive, khaki, brass, teal |
| Originality | Original design only. No real national, military or party emblem copied or traced, and nothing from Red Alert or any other game |

One file per faction: `allies.png`, `soviets.png`, `rebels.png`.

## How it goes in

1. Put the PNG in `art/insignia/<faction>.png` (for example `art/insignia/soviets.png`).
2. Run `node tools/bake-hud.js <repo> <faction>`. It scales the picture to the runtime size and writes it as
   `hud/<faction>/emblem.webp` in place of the placeholder.
3. Publish `hud/<faction>/emblem.webp` with the build.

| | |
|---|---|
| Runtime file | `hud/<faction>/emblem.webp`, **256 x 256 px**, WebP with transparency |
| Shown at | 84% of the insignia plate: 66 CSS px at 1080p, up to 92 CSS px at 4K (twice that in screen pixels at 200% scaling, hence the 256 px file) |

To return to the placeholder, delete `art/insignia/<faction>.png` and run the bake again.
