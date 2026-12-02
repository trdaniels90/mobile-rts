# V11 bridge revision 4: dedicated material textures, evaluation and specification

Prepared at Gate 2C (2026-12-01). Gate 2C itself improves the procedural materials, and its renders are in
`reviews/v11/bridge-rev4-gate2c-materials/`. This document answers the owner's question: would dedicated, original,
high-resolution material textures from ChatGPT do better than procedural materials?

## Evaluation

**Recommendation: yes, for the asphalt and the concrete faces. Keep the procedural layers for the placement-dependent
weathering.**

| | Procedural (current) | Dedicated textures |
|---|---|---|
| Aggregate, pitting, cast-concrete surface | Built from Voronoi cells and noise. Convincing in close-ups, but regular: every stone is a cell, every pit a dot. Gate 2C's best | Real photographic-style structure: angular stones, binder, pores, form-tie marks. The clearest gain |
| Cracks | Warped Voronoi edges: thin and broken, but the pattern is still cellular | Hand-painted crack networks with a believable branching hierarchy |
| Repaired patches | Warped grid cells: less regular since Gate 2C, still recognisably a grid | Painted patch shapes, each different |
| Joint grime, base grime, water stains, under-cap drips, water line, ochre dust, edge wear | Placed by the model's own geometry (joints, heights, edges, distance to the ends). Correct everywhere | A texture cannot know where the joints and edges are. Keep these procedural |
| Seamless module joins | Free: everything is periodic in world space every 96 units | Needs textures that tile, sampled in world space. The spec below makes 96 units (or a divisor) the repeat, so joins stay exact |
| Effort and risk | None further | One texture set; the script reads it (an image-texture node per material, in place of the noise base). Renders as now |

**Most of the remaining gap to the concept is surface character**: stone, pore, crack and patch shapes. That is what textures do
best and what procedural noise does worst. The placement-dependent weathering is already correct and should stay procedural.

## Texture specification (for ChatGPT)

Original artwork only: no photographs or textures from games (EA, Westwood or others), no stock textures with licence
restrictions.

### Common rules (every texture)

| Item | Value |
|---|---|
| Format | PNG, 8-bit sRGB for colour, 8-bit linear greyscale for height; no alpha |
| Tiling | **Seamless on all four edges** (wrap in both directions); no visible repeat inside the tile |
| Scale | Each texture covers **24 × 24 game world units** (one map cell), at **2048 × 2048 px** (about 85 px a world unit; at the 4× delivery scale one world unit is 2.8–4 px, so the texture is sampled down about 20×, with room for close-ups) |
| Lighting | **Flat, shadowless albedo**: no baked light direction, no shading gradients, no ambient-occlusion darkening at edges, no highlights. Blender lights it from the upper left |
| View | Straight down (orthographic top view) for the asphalt and slab; straight-on for the wall faces |
| Content | No text, logos, numbers, road markings, leaves, debris, puddles or objects |
| Value range | Avoid pure black and white; the colour stays within the ranges below |

### 1. Asphalt (deck surface)

- **`asphalt_albedo.png`:**
  - Aged, weathered road asphalt: dense mid-dark grey binder with visible aggregate of mixed sizes, mostly 2–8 mm.
  - Stones grey to warm grey, some lighter, angular.
  - Slight ravelling: a few areas where binder has worn and stones stand out.
  - Fine hairline cracks only. The game adds the main crack network, so keep major cracks out of this tile.
  - Overall mean about sRGB (58, 58, 57); range (30–100). No colour cast beyond a faint warmth.
- **`asphalt_height.png`:** stones high, binder low, pores darkest. Full 0–255 range used.
- **`asphalt_cracks.png`:** seamless, a separate greyscale mask, white = crack.
  - Irregular, branching fatigue cracking and a few long transverse cracks, about 1–3 px wide at 2048, with thinner side
    branches.
  - About 6–10% of the area cracked in some regions and none in others.
- **`asphalt_patch_mask.png`** (optional): 2048 × 2048 seamless greyscale; white = repaired area.
  - 3–5 irregular patch shapes per tile, each 15–35% of the tile across, with ragged edges, at different angles.
  - Plus **`asphalt_patch_albedo.png`**: the patch material, newer and darker asphalt, about sRGB (42, 43, 44), finer
    aggregate, smoother.

### 2. Concrete (parapet blocks, caps, fascia, piers, abutments)

- **`concrete_albedo.png`:**
  - Aged cast concrete, warm-neutral grey, mean about sRGB (128, 125, 118), range (80–170).
  - Uneven cement tone with slight mottling.
  - Scattered small air pores (1–3 mm) and occasional larger pits.
  - Lightly exposed fine aggregate.
  - Very faint formwork board lines running horizontally, 15–20 cm apart, low contrast.
  - No stains, drips, moss or edge damage: the game places those.
- **`concrete_height.png`:** pores and pits low, aggregate slightly high.
- **`concrete_cap_albedo.png`** (optional): the same concrete, a little lighter (mean about (148, 144, 136)), more weathered and
  smoother from rain, slightly more open pores.

### 3. Approach slab

- **`slab_albedo.png`:**
  - Old pale road concrete, mean about sRGB (164, 158, 146), with traffic wear, light tyre polish and fine surface cracks.
  - No joints: the game draws the joints every 6 units.
- **`slab_height.png`**.

### Delivery

- **Count:** at least 7 PNGs (the optional ones make 10).
- **Folder:** delivered as `maps/designs/textures/bridge-v11-materials/`, with a short `README.txt` stating that the work is
  original and how each was made.
- **Size:** about 30–60 MB uncompressed in all. They are used only by the Blender script, never shipped in the game. The game
  receives only the rendered bridge PNGs, as now.

## How the script would use them

- Each material samples its albedo, and its height for the bump, in world space:
  - u along the bridge, v across it for the deck
  - u along and z for the vertical faces
  - one tile per 24 units, so the 96-unit module repeat holds and module joins stay exact
- The procedural layers stay on top: block tones, joint and base grime, stains, drips, moss, water line, edge wear, dust and
  the centre line.
- The crack mask replaces the Voronoi cracks, and the patch mask the grid patches.
- Gate 2B's geometry, camera, canvases, origins and lighting are unchanged.
- Render time is unchanged (about 30 minutes); memory in the game is unchanged.
