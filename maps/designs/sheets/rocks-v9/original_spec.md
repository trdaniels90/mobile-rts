# Red Horizon V9: rock artwork specification

Measured from the game on 2026-11-30 (V9 Phase 1, Copper Bluffs). Original work only: do not copy or trace Westwood or EA
art.

## How the game shows rocks

| Item | Value |
|---|---|
| View | 2:1 isometric: the camera 30° above the ground, the map turned 45°. Draw each rock **front-on as the camera sees it** (upright, as the trees were drawn), not from straight above |
| One map cell on screen at zoom 1 | a diamond 34 × 17 px |
| Light | from the **upper left** of the screen; lit faces up and left, shadowed faces down and right |
| Delivered size | **4×** the size shown at zoom 1 (the game makes its HD and normal sizes from that) |
| Format | PNG, 8-bit RGBA, straight (not premultiplied) alpha, real transparency: no checkerboard, white or grass background |
| Margin | at least 8 px of empty space round the rock and its shadow |
| Anchor | the centre of the rock's **front ground contact** (where its lowest front edge meets the ground). List it per file as (x, y) in the PNG if you can; otherwise our tools measure it |

## Style (all kinds)

- Natural weathered stone in **warm grey to beige**: lit faces about (176, 168, 140), middle tones about (132, 126, 104),
  shadowed faces about (70, 66, 58). The target's rocks average about (148, 148, 62) on screen, after the game's own
  warm grade, so keep the art a little cooler and less saturated than that.
- **Broad, flat faces** (3–6 per boulder) with crisp edges, a few natural fractures and cracks. Light and shade come from
  the faces, not from fine texture.
- **No speckle:** no detail smaller than 4 px in the 4× picture (it turns to noise on screen). No near-white highlights:
  keep the brightest texel at or under about (215, 208, 185).
- No orange or red sandstone (the cliffs and banks already carry that), no blue-grey granite.
- **No ground under the rock:** no grass tufts, soil patch, pebbles or turf round the base (the game draws the ground and
  its own contact shadow). Our current V5 boulders came with grass bases that had to be cut away.

## Shadows

- **Large boulders, medium boulders, formations, riverbank boulders:** include a cast shadow, falling **down and to the
  right**, flattened onto the ground, **soft-edged, black at 40–55% opacity**, reaching no further than about **35% of the
  rock's width** beyond it. One shadow only: no second shadow, no glow, no outline.
- **Small stone clusters:** **no cast shadow** (they lie flat in the ground layer; the game adds a faint contact shade).
- Do not paint a contact shadow under the rock: the game adds one.

## What to make

| Kind | Quantity | PNG size (4×) | Rock within the PNG | On screen at zoom 1 | Where the game uses it |
|---|---|---|---|---|---|
| Large angular boulders | 6 | **200 × 168** | about 150–175 wide, 110–140 tall | about 40–44 px wide | on rock outcrop cells (which block movement), at the heart of a cluster |
| Medium boulders | 8 | **128 × 104** | about 90–110 wide, 65–85 tall | about 24–28 px wide | round the large ones; at cliff feet on blocked cells |
| Multi-rock formations (2–4 boulders fused or leaning together, one dominant) | 4 | **320 × 200** | about 260–300 wide, 140–175 tall | about 70–75 px wide (2 cells) | larger rock outcrops |
| Small scattered stone clusters (3–7 stones, flat, low) | 8 | **96 × 56** | about 70–88 wide, 28–44 tall | about 18–22 px wide | open ground beside outcrops, woods and tracks: **flat, never hides a unit** |
| Weathered / moss-covered rocks (green-grey moss on top faces, about 20–40% of the lit area; lichen spots) | 6 (3 large-size, 3 medium-size) | as large or medium | as large or medium | as large or medium | mixed in with the plain ones near woods and in shade |
| Rounded riverbank boulders (smooth, water-worn, slightly darker and cooler, about (120, 118, 108); the lowest quarter darker as if damp; no water drawn) | 6 | **128 × 96** | about 95–115 wide, 55–75 tall | about 26 px wide | along the river banks, next to the water |

Total: **38 pieces**. Individual pieces, not pre-composed scenes: the game composes clusters (one large, two or three
medium, a few small) so that the same 38 give many different groups.

## Size and memory

- At 4× the 38 pieces make one strip about 5,500 × 200 px: about 4.5 MB decoded, 0.5–0.8 MB as a lossless WebP. Loaded only
  on maps that use them.
- The game will make each piece at its display size in one step (HD: 2 px per screen px), not draw the 4× picture
  shrunk on the fly (see the findings in `docs/NOTES.md`, "V9 Phase 1").

## Do not

- Do not draw grass, soil, pebbles or puddles round the base; no water; no cast shadow on the small clusters.
- Do not draw the rock from straight above or in a different perspective from the others.
- No text, logos or watermarks.
