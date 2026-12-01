# Red Horizon V11 bridge revision 4, Gate 2C: final material refinement (review)

Copper Bluffs, branch `claude/ra2-models`, 2026-12-01. **Not integrated:** the game still draws revision 3, untouched.
Nothing has been released, deployed or merged. Review images: `reviews/v11/bridge-rev4-gate2c-materials/`. Optimized previews,
all under 700 KB: its `review-preview/`.

The geometry is Gate 2B's, unchanged (not rebuilt). Only the materials changed.

## Backups

- **Gate 2B:**
  - script kept as `tools/blender/bridge-v11r4-gate2b.py`
  - renders in `maps/designs/sheets/bridge-v11-rev4b-blender/`
- **Gate 2:**
  - script `tools/blender/bridge-v11r4-gate2.py`
  - renders in `maps/designs/sheets/bridge-v11-rev4-blender/`
- **Gate 2C:**
  - script `tools/blender/bridge-v11r4.py`
  - renders in `maps/designs/sheets/bridge-v11-rev4c-blender/`

## Material changes

### Asphalt

The cloudy shading is replaced by an aggregate surface:
- **Aggregate:**
  - Binder with stones of two sizes (about 0.35 and 0.9 units), each its own tone (Voronoi cells), plus dark binder between
    them and a bump from the stones.
  - Restrained mid-scale variation: ravelled lighter areas, and darker oil and tar along the wheel paths and the centre.
- **Cracks:**
  - Thin (a soft-edged core about a third of Gate 2B's width) and warped more strongly.
  - Broken into lengths rather than continuous, with a finer secondary network at about 70% strength.
- **Repaired areas:**
  - The grid cells are warped by noise, so outlines are irregular and not axis-aligned.
  - Each has a random inset, so sizes differ.
  - Filled with a finer, darker mix of the same aggregate.
- **Ochre road dust:** patchy, along the parapet bases and over the last 12–40 units at each entrance.
- **Centre line:** the faded broken centre line is unchanged.

### Concrete

Concrete now reads as a cast surface:
- **Per-block tone:** each 12-unit parapet block has its own shade, seeded per block and side and periodic every 96, so the
  blocks read as separate castings.
- **Discoloration:** irregular, in two hues: warm dirt and cool damp.
- **Surface texture:** exposed aggregate (lighter and darker stones) and sparse small pits, with a bump.
- **Water stains:** vertical, and denser under the cap's drip edge.
- **Localized grime:**
  - in the joints, at the parapet bases, low under the deck, and at the water line
  - each broken up by noise rather than an even band
- **Worn edges:** where the bevels turn (Cycles pointiness), slightly lighter, darker in places (chips).
- **Moss:** only in damp corners.
- **Palette:** the warm-neutral grey palette is kept.

### Piers

- Higher contrast.
- A broken dark wet band over the lowest 3.2 units.
- A greenish algae line at the water.
- Stronger stains.
- Height and water line unchanged.

## Measurements

| Item | Gate 2B | Gate 2C |
|---|---|---|
| Canvases, origins, deck corners | Exact | Exact (rechecked to 0.1 px) |
| Join step on the deck (4×), against the asphalt's own pixel-to-pixel variation | 1.7–3.1 against 1.5–4.0 | 3.5–9.0 against 3.3–7.6 |
| Packed sheet per run | 1024 × 1291, 5.3 MB decoded, 303 / 300 KB | 1024 × 1291, 5.3 MB decoded, **333 / 330 KB** |
| Desktop zoom 1 / 2 / 3.5: own textures | 52 / 41 / 41 | the same |
| Desktop zoom 1 / 2 / 3.5: quads | 2209 / 642 / 781 | the same |
| Desktop zoom 1 / 2 / 3.5: draw calls | 704 / 185 / 142 | the same |
| Phone 844 × 390 DPR 2, zoom 2 / 1: framebuffers | 16 MB | 16 MB |
| Phone, zoom 2 / 1: own textures | 10.2 / 23 MB | 11.1 / 23.9 MB |
| Phone, zoom 2 / 1: quads | 534 / 1357 | the same |
| Phone, zoom 2 / 1: draw calls | 28 / 48 | the same |

**On the joins:**
- The aggregate makes neighbouring pixels differ more, so both numbers rose; the joins stay within the texture's own range.
- The materials are still periodic in world space, so no seam shows in the native 4× engine shot
  (`17-seams-native-4x` here: the file name has a number that depends on the list).

**On memory:** the phone's own-texture figure is the same picture set, sampled in a different session order (the count of
textures held at that moment differs, 8 against 3). Quads and draw calls are identical. Nothing in the game's drawing changed.

The figures are from emulation, not from a device.

## Review files

- **`review-preview/`:** 19 images, JPEG, under 700 KB (largest 374 KB), numbered:
  1. Gate 2B, Gate 2C and the concept at zoom 2
  2. the same at zoom 3.5
  3. revision 3, Gate 2C and the target
  4. Gate 2C at zoom 1, 2 and 3.5
  5. both entrances
  6. and 7. both orientations, Gate 2B against 2C
  8. to 17. asphalt, parapet, fascia, pier and approach close-ups, each run, Gate 2B against 2C
  18. units crossing
  19. seams at native 4×
- **Full-resolution originals:** the same names as PNG in the folder.
- **`screenshots/` and `blender-renders/`:** raw images.

## Assessment against the approved concept (gameplay zoom first)

- **At zoom 3.5 and in the close-ups:**
  - The asphalt now has a real aggregate, thin irregular cracks and irregular patches, close to the concept's road.
  - The concrete reads as cast blocks with separate tones, stains and grime.
- **At zoom 2:**
  - A quarter-size shrink merges the aggregate into tone, so the road reads mostly as tone variation, dark crack lines and
    patches.
  - The parapets read as distinct, weathered blocks with dark joints.
- **Remaining differences:**
  - The concept is still darker and more contrasty overall.
  - Its patches and cracks have hand-painted shapes; ours are procedural and somewhat regular at a distance.
  - Its concrete has bolder, larger staining.

## Material production approach (the owner's question)

**Recommendation:** for the final quality, use dedicated original material textures for the base surfaces (asphalt, concrete,
slab), together with masks for cracks and patches. Keep the procedural, geometry-placed weathering (joints, grime, stains,
water line, dust, edge wear) on top.

**Why:** Gate 2C is near the useful limit of procedural detail. More noise would only add speckle that vanishes at gameplay
zoom. The remaining gap is surface character, which painted textures give directly.

The exact texture specification for ChatGPT is `docs/v11-bridge-material-texture-spec.md`:
- 2048² seamless tiles, 24 world units each, flat unlit albedo plus height
- a crack mask and a patch mask
- concrete, cap and slab sets
- the colour ranges, and how the script would use them

With the textures, one more full render (about 70 minutes now, because of the extra material detail) produces the
integration candidate. Without them, Gate 2C is the procedural candidate.
