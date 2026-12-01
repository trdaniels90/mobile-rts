# Red Horizon V11 Phase 2: HD rendering foundation and memory, report

Copper Bluffs only, branch `claude/ra2-models`, 2026-12-01. Not released, deployed or merged.

**Rollback:** `?v11p2=0` gives V10 Phase 3's rendering and resource loading. It was checked pixel-identical to the
backed-up V10 Phase 3 code (`backup/v10-phase3-2026-12-01/`). Other maps are unaffected: Crossroads Village rendered
pixel-identical before and after (0 of 858,912 pixels differ).

**How these figures were made:**
- Frame times and CPU times are **desktop emulation**: headless Chromium with SwiftShader, a software WebGL, so GPU work
  runs on the CPU. Only their ratios mean anything.
- Memory figures are **exact allocated sizes** read from the objects (texture and framebuffer dimensions × 4 bytes a pixel,
  mip levels included), not the browser's own measure.
- **Nothing was measured on a real iPhone or iPad.** Instructions: `docs/v11-device-testing.md`.

## What changed

1. **The frame is the drawing buffer's size.** The scene, normals, depth and lit frame are drawn at zoom × device pixel
   ratio pixels a view pixel (`RS`), not at a fixed 2. The frame no longer grows as the camera zooms out. It goes onto the
   screen 1:1 with no filtering, so the intermediate bilinear scaling is gone.
   - Camera, projection, view coordinates, zoom behaviour, the device-pixel-ratio cap and the adaptive resolution are
     unchanged.
   - Everything is still placed in view pixels; only the framebuffers are sized differently.
   - Pictures snap to whole frame pixels at any scale.
2. **Sprite sampling** (`?v11filter=` nearest | linear | mip; default mip):
   - Atlas pages pad each sprite by 2 px and carry its edge pixels out into the padding (no bleeding between neighbours).
   - Colour pages have 2 mip levels. Each sprite writes its own levels when placed, on boxes aligned to whole multiples, so
     there is no page-wide mipmap pass.
   - Normal-map pages stay 1 level, sampled linearly, at the same spot as the colour.
   - Large sprites with a texture of their own get full mipmaps.
   - Native 4× artwork and the HD sprite sizes are unchanged.
3. **Obsolete resource pictures:** on Copper Bluffs the old ore and gem field strips (`ore-bluffs`, `gems-pack2`) are no
   longer downloaded or decoded (−32.4 MB decoded). The battle's resource tiles are made while the Loading card shows (it
   waits for them). A tile not ready in time stands in with the same cell's tile at another stage, or a shared tile of its
   kind, never the old pictures. `?v10=0` or `?v11p2=0` load the old pictures as before.
4. **Resource cache ceiling:** a hard 16 MB on phones and tablets, 32 MB on computers.
   - A tile drawn in the current frame is never evicted.
   - If the tiles a frame shows would not fit at full HD, new tiles are made at 1×, then 0.5× (only far out over very large
     fields, where a tile is a few screen pixels across).
   - Frames are marked by the draw loop. Before, "12 ms since the last tile" split one slow frame into many.
5. **Diagnostics** (`?diag=1`, also `RH_DIAG` / `GLR.diag()`):
   - frame size, scale, DPR and zoom
   - memory of framebuffers, atlas pages, own textures, ground and resource tiles, and the resource tier
   - frame-gap spikes (>50, >100, >250 ms)
   - texture uploads and lost WebGL contexts
   - `?fixres=1` holds the resolution for measuring; `?v11cap=2` caps the frame at the old 2 px a view pixel

## Filtering comparison (native pixels, `v11-filters-zoom1.png`, `v11-units-filters.png`)

At desktop zoom 1 (HD sprites shrunk 2×):

| Mode | Result |
|---|---|
| A, nearest | Pine needles and tank outlines speckle and stair-step |
| B, linear | Better, but still sparkles (4 texels for 2 × 2) |
| **C, linear with mipmaps** | Matches the old supersampled frame closely; slightly softer edges; no halos, fringes or outlines on rocks, gems, buildings or team colours |

At zoom 2 the frame was already 1:1, and all modes look the same. **C is the default.**

## Measurements

**Scene framebuffers** (scene colour, normals and depth, lit frame, light buffers):

| Device (emulated) | Zoom | Before | V11 Phase 2 |
|---|---|---|---|
| Desktop 1360 × 1002, DPR 1 | 0.88 (comparison camera) | 3082 × 2272, **113.5 MB** | 1362 × 1004, **27.5 MB** |
| | 1 (minimum) | 2724 × 2008, **88.7 MB** | 1362 × 1004, **26.1 MB** |
| | 2 (normal) | 1364 × 1006, 22.2 MB | the same |
| | 3 (maximum) | 912 × 672 stretched, 9.9 MB | 1368 × 1008, 21.6 MB |
| iPhone 692 × 370 CSS, DPR 2 | 1 (minimum after snapping) | 1388 × 744, 16 MB | the same |
| | 1.5 | 928 × 498 stretched, 7.2 MB | 1392 × 747, 16 MB |
| | 3.5 (maximum) | 400 × 216 stretched, 1.3 MB | 1400 × 756, 16.2 MB |
| iPad 1190 × 1002 CSS, DPR 2 | 1 (minimum after snapping) | 2384 × 2008, 77.6 MB | the same |
| | 1.5 | 1592 × 1340 stretched, 34.6 MB | 2388 × 2010, 75.3 MB |
| | 3.5 (maximum) | 684 × 578 stretched, 6.1 MB | 2394 × 2023, 74 MB |

**Correction to the V11 Phase 1 audit:** on DPR-2 devices the game snaps any zoom below 1 to 1. So the "114 MB zoomed-out
iPad frame" estimated there cannot happen: the iPad's worst case was and is 77.6 MB. The 0.88 comparison camera is below the
real desktop minimum (1).

**Atlas pages** (colour plus normals): desktop 2 pages, 64 MB → 72 MB (+12.5%, the mip level); phone 1 page, 32 → 36 MB.
In-session mode switches refill the pages, so their page counts vary.

**Other memory:**
- Resource tiles: 12.3 MB (all 335 cells) on every device.
- The cache simulation over about 3,000 synthetic ore cells stays within 16 MB on phone and tablet views. The tablet drops
  to 0.5× tiles; the worst frame was 50 ms on the phone, 14 ms on the tablet.
- Decoded images: −32.4 MB on Copper Bluffs (the old field strips). The generic `ore.webp` and `gems.webp` used by other
  maps (another 18 MB, unused here) are still loaded: they are fetched from models.js, which the sprite bake checks.

**Frame time** (software rendering; ratios only):

| | Before | V11 Phase 2 |
|---|---|---|
| Desktop zoom 1 | 3.36 s | 1.09 s (3.1× faster: a quarter of the pixels) |
| Desktop zoom 2 | the same | the same |
| Desktop zoom 3 | 0.33 s | 0.68 s (full resolution) |
| iPhone zoom 1.5 | 0.22 s | 0.39 s |
| iPhone zoom 3.5 | 0.06 s | 0.37 s |
| iPad zoom 1.5 | 1.1 s | 2.2 s |
| iPad zoom 3.5 | 0.25 s | 1.6 s |

CPU draw time (the game's own drawing work) is about the same or lower in every case (desktop zoom 1: 27.7 → 23.8 ms).
GPU time could not be measured (no GPU timer in software WebGL).

**Loading** (tap Start to the battle showing; emulation): desktop 30.8 → 32.7 s; iPhone 18.5 → 27.9 s.
- The iPhone difference is the frame, not the resource tiles, which take milliseconds.
- A phone starts at zoom 2, where the old "HD" frame was half the screen's resolution, stretched 2×. V11 draws the full
  screen: **4× the pixels at the phone's default zoom**, and the Loading card waits for frames to settle.

**Texture uploads:** each sprite is uploaded once per atlas layout. With mipmaps, each placement writes 2 levels (colour) and
1 level (normals); it was 1 and 1. Created textures are about the same as before.

## What this means for phones and tablets

The old pipeline drew phones and tablets at the full screen resolution only at zoom 1. Zoomed in (including the starting
zoom of 2), it drew at half or less and stretched. V11 Phase 2 draws every zoom at the screen's resolution: sharp, but up to
4× the GPU fill at the starting zoom and about 12× at the maximum.
- Framebuffer memory stays at the zoom-1 figure (16 MB iPhone, 77.6 MB iPad): the peak does not grow.
- The adaptive resolution (DPR steps 2 → 1.5 → 1 when frames run slow) is unchanged and will act if a device cannot keep up.
- **A real-device test is the deciding measure** (`docs/v11-device-testing.md`), with `?v11cap=2` to compare against the old
  fill rate.

## Regression results

- Every script passes `node --check`.
- Ground, crag and HD crag bakes up to date; normals up to date.
- map-check: Copper Bluffs and Crossroads Village OK.
- save-load: identical after save, reload and continue; no errors.
- Crossroads Village pixel-identical to before; Copper Bluffs with `?v11p2=0` pixel-identical to before.
- No script errors in any emulated session (desktop, iPhone, iPad, units).
- Visually checked at every zoom on all three devices: terrain, units, buildings, shadows, lighting, bars and the 1:1 present
  are aligned. Fog and targeting go through the same view-pixel recording as before.
- **Pre-existing, not this phase:**
  - The sprite bake check reports stale (models.js changed on 2026-11-29 after the last sprite bake). It needs a rebake before
    any release.
  - A tree-shadow block edge shows on Copper Bluffs in both the old and new frames: it belongs to the later shadows phase.
