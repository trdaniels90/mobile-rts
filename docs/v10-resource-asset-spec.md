# Red Horizon V10: gold ore and gem artwork specification

Measured from the game on 2026-12-01 (V10 Phase 1, Copper Bluffs). Original work only: do not copy or trace Westwood or
EA art.

## What we need: individual mineral pieces, not field pictures

The game will compose fields itself from individual pieces. Each map cell gets its own deterministic arrangement of
nuggets or gems, and the same pieces stay in the same places as a field is mined down. **Please do not paint whole
fields, field tiles or depletion stages.** Paint loose, separate pieces only.

## Camera, light and format (all pieces)

| Item | Value |
|---|---|
| View | 2:1 isometric: camera 30° above the ground, map turned 45°. Draw each piece **front-on as the camera sees it** (upright, like the rocks and trees), not from straight above |
| One map cell on screen at zoom 1 | a diamond 34 × 17 px |
| Light | from the **upper left** of the screen: lit faces up and left, shaded faces down and right |
| Delivered size | **4×** the size shown at zoom 1 |
| Format | PNG, 8-bit RGBA, straight (not premultiplied) alpha, real transparency: no checkerboard, white, grass or soil background |
| Separation | one piece per file, or one sheet with at least **12 px** of empty space round every piece |
| Margin | at least 4 px of empty space round each piece inside its canvas |
| Anchor | the centre of the piece's **front ground contact** (where its lowest front edge meets the ground). List it as (x, y) per file if you can; otherwise our tools measure it |
| Shadows | **none**: no cast shadow, no contact shadow, no glow, no outline. The game adds one consistent soft shadow (down and to the right) under every piece |
| Ground | none: no grass, soil, dust or pebbles round the base |

## 1. Gold nuggets (18 pieces)

Solid, irregular golden mineral nuggets: some angular with 3–5 broad faces, some rounded and lumpy. They should look
heavy and metallic, never like flakes, sparks or cartoon crystals.

| Kind | Quantity | PNG (4×) | Nugget within it | On screen at zoom 1 |
|---|---|---|---|---|
| Large nuggets | 6 | **48 × 40** | about 36–40 wide, 26–32 tall | about 9–10 px wide |
| Medium nuggets | 6 | **36 × 32** | about 24–28 wide, 18–22 tall | about 6–7 px wide |
| Small nuggets | 6 | **24 × 20** | about 14–18 wide, 10–14 tall | about 4 px wide |

**Colour:**
- Lit faces about (236, 196, 72).
- Middle tones about (196, 148, 40).
- Shaded sides a darker ochre, about (122, 84, 24).
- Deepest crevices about (70, 46, 14).
- At most one or two small highlight spots per nugget, no brighter than (250, 232, 160) and no larger than 3 × 3 px at 4×. **No pure white.**
- No orange flakes, no green or brown tints.
- Detail no smaller than 3 px at 4× (it turns to noise on screen).

## 2. Gems (15 pieces: 5 colours × 3)

Recognisable three-dimensional faceted gemstones, cut-crystal shapes with 4–7 visible facets, sitting on the ground or half
buried. Each colour must stay distinct from the others at play zoom.

| Kind (each in red, blue, green, yellow and violet) | Per colour | PNG (4×) | Gem within it | On screen at zoom 1 |
|---|---|---|---|---|
| Large single gem | 1 | **40 × 44** | about 28–32 wide, 32–38 tall | about 7–8 px wide |
| Medium single gem | 1 | **32 × 34** | about 20–24 wide, 22–28 tall | about 5–6 px wide |
| Small cluster (2–3 small gems together) | 1 | **48 × 40** | about 36–42 wide, 26–32 tall | about 9–10 px wide |

**Colours** (lit facet / middle / shaded facet):

| Colour | Lit facet | Middle | Shaded facet |
|---|---|---|---|
| Red | (226, 64, 58) | (170, 30, 36) | (84, 12, 22) |
| Blue | (70, 132, 230) | (36, 78, 182) | (16, 32, 92) |
| Green | (70, 206, 110) | (26, 146, 70) | (10, 70, 36) |
| Yellow | (246, 210, 64) | (206, 160, 24) | (110, 76, 10) |
| Violet | (178, 96, 228) | (122, 52, 178) | (58, 20, 94) |

- Facets must read as flat planes with clear light and dark.
- At most one small highlight per gem, no brighter than about 85% white.
- No neon glow, no halo, no outline, no sparkle stars.
- No flat dots of colour.

## Quantity, density and depletion (for reference; the game handles them)

- **Density:** a full ore cell shows about 10–12 nuggets (2 large, 4 medium, 5 small). A full gem cell shows about 6–8 gems,
  mixed colours.
- **Depletion:** each piece in a cell has a fixed rank. As the cell is mined, the game removes pieces in rank order, and
  adds them back in the same order as ore regrows. That gives the four visible stages (100%, 80%, 55% and 30% of pieces kept,
  at the existing 190 / 120 / 60 ore thresholds), with every remaining piece staying where it was.
- **Total:** 33 pieces. Download about 100–200 KB (two lossless strips); memory about 1 MB decoded.

## Do not

- Do not paint fields, patches, tiles or depletion stages.
- Do not draw ground, grass, soil, shadows, glows or outlines.
- Do not use pure white highlights, sparkle effects or cartoon crystal spikes.
- Do not draw from straight above or in a different perspective from the others.
- No text, logos or watermarks.
