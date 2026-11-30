# Red Horizon V8: ground texture specification (grass and dirt tracks)

Measured from the game on 2026-11-30 (V8 Phase 1, Copper Bluffs). Original work only: do not copy or trace Westwood or
EA art.

## Why new textures

The current grass, dirt, dry-grass and sand textures are **four-way mirror tiles**: each is its own reflection left to
right and top to bottom (they differ from their mirror image by only 2–4 of 255). Shown small, that is hidden. But the
game shrinks a tile about 7× on screen at play zoom, which turns the blades into an even carpet. Drawn larger, so the
blades show, the mirror symmetry shows as kaleidoscope patterns. V8 Phase 1 goes as far as the current tiles allow
(96 px repeat, two turned copies switched in patches); new tiles are needed to go further.

## How the game uses them (all textures)

| Item | Value |
|---|---|
| View | painted **straight from above** (not isometric); the game turns them 45° and squashes them 2:1 |
| Seamless | truly wrap-around (the right edge continues into the left, the bottom into the top). **No mirroring**, no visible seams, no single feature that repeats eye-catchingly |
| Lighting | flat and even, no direction (the game adds the sun, hills and shadows). No cast shadows, no vignette |
| Format | PNG, 8-bit RGB, no alpha |
| Size delivered | **1024 × 1024** (the game makes 512 × 512 from it, so keep detail at 2 px or larger) |
| Repeat on the ground | **8 cells (192 game px)** for grass; **6 cells (144 px)** for track earth |
| Filtering | mipmapped and anisotropic: anything smaller than 2 px in the 1024 picture is lost |

At this repeat one texel of the 512 tile is about one screen pixel in HD, so detail drawn at the right size is what
players see.

## 1. Grass (`grass`)

- Short, healthy meadow grass seen from above: many **distinct small clumps**, each about **14–28 px across in the 1024
  picture**, with darker gaps and lighter sunlit tips. A few slightly longer tufts, a few tiny flowers (very sparse, no
  more than 1 in 200 clumps).
- **Colour:** mean about **(100, 118, 34)** RGB, a natural rich green, a touch less yellow than today's (106, 112, 37).
  Tonal range: darkest clump gaps about (40, 60, 14), brightest tips about (160, 175, 70). Slight broad variation
  (lighter and darker drifts 100–200 px across) but no brown or yellow patches (the game adds its own dry patches).
- Even density: no bare earth, no stones, no paths.

## 2. Track earth (`track`)

- Compacted dry earth of a dirt road, from above: fine grit, small pebbles (4–10 px), faint compaction, a few hairline
  cracks. **No wheel ruts, no grass, no edges**: the game paints ruts, grass and the track's shape itself.
- **Colour:** muted brown to ochre, mean about **(138, 108, 64)**, range about (96, 74, 44) to (176, 146, 96). Not sandy
  yellow, not red. Low contrast (standard deviation about 18 per channel), so the painted ruts read over it.

## 3. Worn grass (`worngrass`, optional)

- For ramps and the edges of tracks: the grass above, thinner and shorter, with small patches of earth showing
  (about 20% of the area) in the track earth's colour. Same size, repeat and rules.

## What not to do

- No mirroring or kaleidoscope tiling; no rotation symmetry.
- No perspective, no horizon, no lighting direction, no shadows.
- No large features (rocks, puddles, flowers beds, logs) that would repeat visibly every 8 cells.
- No text, logos or watermarks.

## Notes for the game side

The textures go into the slots the current grass (8) and dirt (9) already use, so the 16-slot limit is unchanged; the
optional worn grass would replace the dry-grass slot (12) on maps that ask for it. They would load only for maps that
use them, like the V6 and V7 packs.
