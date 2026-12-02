# Red Horizon V11 Phase 1: Copper Bluffs terrain cohesion and visual audit

Investigation only (2026-12-01, branch `claude/ra2-models`). No code or artwork was changed. The current map is V10 Phase 3
(all V5–V10 work), compared with the target picture at the same camera (HD, the usual comparison camera: zoom 0.88, the map's
centre).

**Measured** means measured here from HD renders (headless Chromium, software WebGL, 1× screen), from the code or from files.
**Estimate** means worked out from the code; none of it was measured on a real iPhone or iPad.

## 1. Global audit: measured

Whole frame, current against target:

| | Current | Target |
|---|---|---|
| Mean colour | (102, 111, 37) | (102, 103, 40) |
| Mean brightness | 100 | 96 |
| Darkest 5% | 33 | 25 |
| Pixels darker than 60 | 17.7% | 23.5% |
| Saturation | 0.71 | 0.67 |
| Mid-scale detail (1.5 px blur residue) | 13.3 | 15.4 |
| Pixel-scale edge energy (Laplacian) | 47.8 | 41.7 |

The current map is greener and more saturated, a little brighter, with shallower shadows. It has less real detail at the
scale of a few pixels, but more single-pixel noise.

By area (brightness and mean colour, current vs target):

| Area | Current | Target |
|---|---|---|
| Forest edge and rocks | 104, (104, 118, 31), darkest 5% 40 | 96, (96, 108, 28), darkest 5% 25 |
| Cliff, rim and foot | 112, (119, 120, 43), darkest 5% 38 | 91, (103, 96, 36), darkest 5% 25 |
| Shoreline and water | 89, (95, 92, 56) | 91, (98, 91, 64) |
| Concrete pad and base | 99, (102, 108, 45) | 103, (109, 110, 46) |
| Bridge and approaches | 100, (106, 104, 63) | 104, (110, 108, 66) |
| Ore field and woodland | 130, (142, 141, 44), darkest 5% 72 | 118, (132, 125, 38), darkest 5% 46 |

What each aspect shows:
- **Lighting direction:** it is consistent. Every asset is lit from the upper left, and the shadows fall down and to the right.
- **Depth:** the target's woods, cliff faces and the ground round them have darker darks: long tree shadows, deep crevices,
  shade at the foot of things. Ours stop about 10–15 levels lighter.
- **Grass:** the V8 tiles are right, but drawn on a lime-tinted base that is lighter than the target's olive.
- **Trees and rocks:** the contact shadows are there, but the cast shadows are lighter (0.45 alpha) and shorter than the
  target's.
- **Composition:** the target's woods are denser and mixed with rocks; ours read sparser and more evenly spaced at play zoom.
- **Shorelines:** the target has a lighter shallow band and wet stones in the water's edge; ours step from ochre bank to dark
  blue.
- **Concrete pads:** the target's are weathered, darker, mossy, with soft edges into the grass; ours are a clean, bright tile
  grid with a hard edge.
- **Bridge approaches:** close; the target's road has more worn, crossing ruts.
- **Grading:** ours is warm but lime; the target's is warm olive with more value contrast.
- **Do the assets belong to one game?** Mostly. The odd ones out are the clean pads (graphic, not painted), the bright-green
  trees against the lime grass, and the pine needle speckle (see 2).

## 2. Ranked remaining differences (by impact at play zoom)

1. **Value structure and colour grade:** too bright and lime, shallow shadows, little depth.
   - Renderer only: the final grade and the shadow strengths.
2. **Sharpness and aliasing:** sparkly pines, shimmering grass edges, softness at other zooms.
   - Renderer only: see 3.
3. **Shadows and grounding:** light tree cast shadows, no ambient shade where things meet the ground, shallow forest
   interiors.
   - Renderer only: shadow alpha and length, a soft ground-occlusion pass baked into the ground.
4. **Shoreline water:** no shallow-water gradient or wet edge stones.
   - Mostly renderer (a depth gradient by distance to the bank in the water shader); wet stones could reuse V9 rocks.
5. **Concrete pads:** clean graphic tiles against weathered ground.
   - Renderer: grime, moss and an edge blend painted procedurally.
   - Or a new weathered pad texture (artwork).
   - Ranked fifth because the bases cover them in play.

Smaller: road ruts (renderer), trees greener than the target's olive (renderer tint, per species).

## 3. HD fidelity: found in the code, confirmed by the measurements above

- **The frame is sized to the view, not the screen.** WebGL draws the scene into a frame of (screen ÷ zoom) × HD.K pixels
  (gl.js `sceneFb(VW * RS, VH * RS)`), then stretches it onto the screen with plain bilinear filtering and no mipmaps
  (gl.js present, `linS`).
  - Screen pixels per frame pixel = zoom × devicePixelRatio ÷ 2.
  - On a desktop (DPR 1) at zoom 0.88, about 2.3 frame pixels go into each screen pixel through a 4-tap bilinear filter:
    detail is aliased rather than averaged (the high pixel noise), and about 5× more pixels are drawn than shown.
  - At zoom 3.5 the frame is enlarged 1.75×, so it is soft.
  - On an iPhone (DPR 3, capped to 2) at zoom 1 it is exactly 1:1: the best case.
- **Sprites are sampled nearest-neighbour.** Sprites have their own texture or sit on atlas pages filtered NEAREST, with no
  mipmaps (`spriteTex`, `newAtlas`).
  - A sprite drawn at other than its own size is only smoothed when the canvas has smoothing on and it is stretched (the
    run's `s` flag).
  - Most sprites are made at HD.K for zoom 1, so at any other zoom they are point-sampled: the pine speckle and stair-stepped
    edges.
- **Ground tiles** are sampled with a linear sampler in HD (`linSampler`), but have no mipmaps, so at zoom below about 0.7
  they alias too. The detail textures (grass, dirt and so on) do have mipmaps, and anisotropic filtering where V8 turned it on.
- **Unnecessary resampling:** V9 and V10 make their sprites at display size, with one resample. The trees (V7) are also made
  at HD.K. So each sprite is resampled once on the CPU and then point-sampled on the GPU at non-1 zooms. That second step is
  the loss.
- **PC and mobile differ:**
  - HD is on by default on computers and off on phones unless chosen in Options. HD ground follows the same rule.
  - Phones cap DPR at 2 and step down to 1.5 and 1 when slow (`autoRes`).
  - Phones keep the ground compressed on the GPU (ETC2, "stage 6"); computers keep RGBA tiles.

**Renderer-only fix (proposed): draw the HD frame at the screen's own resolution** (zoom × DPR, capped), and give sprites
linear filtering with mipmapped atlas pages (or a 2× supersample with a proper downsample filter). That removes the aliasing
and on desktop cuts the frame from about 5× to 1× the screen's pixels at zoom 0.88.

## 4. Environmental composition

Possible without gameplay changes, with approved assets only:
- **Woods with rocks:** add V9 medium and mossy rocks inside woods cells, which already block, at the woods' edges facing
  open ground (the target's look). About +40 upright rocks, all on blocked cells.
- **Forest interiors:** darker forest floor and longer shadows (renderer) give the target's dense, dark woods without more
  trees.
- **Undergrowth:** shrubs concentrated in fewer, larger clumps at woods' corners; thinner along straight edges. The count
  stays the same or goes down.
- **Rims:** a few V9 stones on cliff rims, on rocky or crag cells only.
- **Open ground:** nothing new on base pads, tracks or open cells; flat stones stay drawn under units.

## 5. Mobile performance and memory

**Measured:**
- Copper Bluffs' own V5–V10 downloads: 4.2 MB, plus baked ground 2.4 MB and crags 2.5 MB.
- Decoded strips:

| Strip | Decoded |
|---|---|
| V2 trees | 5.9 MB |
| V7 vegetation | 2.5 MB |
| V9 rocks | 2.3 MB |
| V9 final rocks | 1.2 MB |
| V5 boulders | 1.1 MB |
| V6 boulders | 1.2 MB |
| V10 resources | 0.2 MB |
| **old ore field strip** | **16.2 MB** |
| **old gem field strip** | **16.2 MB** |

- **The old field strips are 32 MB of decoded images that are no longer needed.** Every map with its own fields fetches its
  strips at page load, and on Copper Bluffs that is still ore-bluffs and gems-pack2, kept only as V10's stand-in for the first
  frames. This is the largest easy saving.
- V10 tile cache: 37.5 KB a tile in HD, 9.4 KB at 1×. Phone budget 8 MB, growing to 1.25× the most tiles one frame shows. On
  this map it peaks at 12.3 MB (simulated tablet at minimum zoom); a phone at minimum zoom stays under 8 MB.
- Draw costs (2D canvas timing, headless): trees about 100 ms for 2,100 trees in view; undergrowth about 0.8 ms. Trees cost
  about 100× the undergrowth.

**Estimates from the code:**
- **GPU atlas pages:** 2048² RGBA plus a normal-map twin: 33.5 MB a pair. 2 pairs on phones (67 MB), 3 on computers (100 MB).
- **Scene frame** (colour, normals, depth) at zoom 1: iPhone 390 × 844 at 2× is about 16 MB; iPad 1024 × 1366 at 2× is about
  64 MB. Zoomed out, the frame grows as 1/zoom², so an iPad at zoom 0.75 is about 114 MB. This is the largest mobile risk,
  and the same fix as in 3 removes it.
- **Ground:**
  - Phones: ETC2 resident ground about 4 MB at 1×, about 16 MB with HD ground.
  - Computers keeping every HD tile: about 133 MB for this map.
- **Tree, shadow and undergrowth blocks:** 640² RGBA, 1.6 MB each, at most twice the blocks on screen: about 20–40 MB in a far
  view.
- **Decode spikes:** about 1.5 MB of base64 artwork decoded at battle start (V5 cliff and V6 shore scripts), plus the strips
  above. Spikes of a few tens of ms on a phone are likely, before the Loading card closes.
- **V10 adaptive budget:** bounded by this map's ore cells (one stage each, about 12.6 MB in HD). On a future map with far more
  ore it could grow further; a hard ceiling (about 16 MB) is advised.
- **iPhone and iPad memory pressure:** iOS Safari tends to reload a page past about 1–1.5 GB of combined use, and lower on
  older devices. The iPad zoomed-out frame and keeping the 32 MB field strips are the items to fix first. **Not measured on a
  device.**

## 6. Proposed V11 work and order

| # | Change | Kind | Expected effect | Performance and memory |
|---|---|---|---|---|
| 1 | Screen-resolution HD frame, mipmapped and linear sprite sampling | Renderer | Removes speckle and aliasing at every zoom | Large saving: desktop frame about 5× → 1× pixels at zoom 0.88; iPad zoomed-out frame about 114 → 30 MB |
| 2 | Don't fetch the old field strips when V10 is on | Renderer | None visible | −32 MB decoded |
| 3 | Global grade: less lime, more olive; deeper darks; per-species tree tint toward olive | Renderer (shader constants) | The biggest step toward the target | None |
| 4 | Shadows and grounding: tree cast shadows 0.45 → about 0.6 and a little longer; soft ground occlusion baked under woods, rocks and crag feet | Renderer (bake) | Depth, dark forest interiors | Rebake only |
| 5 | Shoreline shallow-water gradient and wet stones from V9 rocks | Renderer | Richer banks | Negligible |
| 6 | Weathered concrete pads (procedural grime, moss, edge blend) | Renderer; or new art if not enough | Pads belong to the ground | Rebake only |
| 7 | Composition: rocks in woods' edges, clumped undergrowth, rim stones | Renderer (placement) | Handcrafted look | +about 40 sprites, −some undergrowth |
| 8 | V10 hard cache ceiling (about 16 MB) | Renderer | None | Safety |

Recommended order: 1 and 2 first (fidelity and memory; they change how everything after looks), then 3 and 4 (grade and
depth, judged on the corrected pipeline), then 5, 6 and 7, then 8. **No new artwork is needed for 1–5 and 7–8;** the pads (6)
might need a weathered pad texture if the procedural version is not enough.
