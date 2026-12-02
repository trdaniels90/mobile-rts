# Red Horizon V7: vegetation asset specification (for the artist)

Measured from the game on 2026-11-30 (V7 Phase 1, Copper Bluffs). This supersedes section 3 of the terrain asset spec
for vegetation. Do not copy or trace Westwood or EA art: all original work.

## Camera and light (all vegetation)

| Item | Value |
|---|---|
| View | 2:1 isometric, camera 30° above the ground, map turned 45° |
| Light | from the upper left of the screen |
| Painted shadows (upright pieces) | cast down and to the right, flattened on the ground, black at 35–55% opacity, soft edge |
| Contact shadow | do not paint one: the game adds a soft dark pool at each trunk's foot |
| Colour | natural, slightly warm greens: pines deep cool green, leafy trees lighter yellow-green; lit tops clearly brighter; dark crown interiors (the game's grade adds warmth, so do not over-saturate) |

## Format

- PNG, 8-bit RGBA, straight (not premultiplied) alpha, real transparency: no checkerboard or white background.
- **Individual sprites**, one object per file (or one sheet with at least 16 px of empty space around each object). The
  game cuts them into its own strips (one lossless WebP strip per kind) and measures the anchors.
- Drawn at **4×** the size they show on screen at zoom 1 (the game makes its HD and normal sizes from that).
- Each object whole and upright, its foot at the bottom; no ground, grass or soil patch under it.
- **Anchor:** the centre of the trunk's base (or a bush's ground contact centre). If you can, list it per file as
  (x, y) pixels; otherwise the tools measure it.

## What to make

| Kind | Quantity | On screen (zoom 1, w × h, shadow included) | At 4× | Notes |
|---|---|---|---|---|
| Pines (e.g. Scots pine) | 4 | big 30 × 56, mid 26 × 46, small 20 × 36 | 120–130 × 220 max | one shape each; the game makes sizes |
| Spruces / firs | 4 | as pines, narrower and more conical | | |
| Broadleaf (oak, beech-like) | 3 | 44 × 46 big | 180 × 185 | round crowns, light tops |
| Broadleaf (birch-like, lighter) | 3 | 34 × 46 | 136 × 185 | pale trunk, airy crown |
| Saplings | 6 (3 conifer, 3 broadleaf) | 12–16 × 18–26 | 60 × 100 max | thin, a few branches |
| Bushes / shrubs | 8 | 12–22 × 8–14 | 90 × 56 max | low, rounded, mixed greens, a couple with dark berries or dry tips |
| Grass tufts and low plants | 8 | 6–12 × 4–8 | 48 × 32 max | clumps of blades, a few with tiny flowers |

Total about 44 pieces. **No pre-composed clusters**: the game places pieces into clusters itself, so individual pieces
give more variety for the same memory.

## How the game will use them (and why the sizes matter)

- Trees and saplings stand in the woods' cells (which block movement): they sway, burn and sort with the units.
- Bushes, tufts and low plants are **painted flat into the ground** (they never block, never hide a unit, cost nothing
  a frame and need no new texture slot). Keep them low and readable from above.
- Memory: about 44 pieces at 4× is roughly 3–4 MB decoded in the strips plus about 1.5 MB of made sprites at HD. They
  load only on maps that use them.

## Do not

- Do not paint in isometric ground, outlines or a dark halo round the edge.
- Do not stretch a piece to make another size: one natural shape per piece.
- Do not reuse V3 vegetation (rejected) or copy existing game art.
