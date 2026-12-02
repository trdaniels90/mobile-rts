# Red Horizon V11 Phase 3: lighting, colour and environmental depth, report

Copper Bluffs only, branch `claude/ra2-models`, 2026-12-01. Not released, deployed or merged.

**Rollback:** `?v11p3=0` gives V11 Phase 2. This was checked pixel-identical to the backed-up Phase 2 code
(`backup/v11-phase2-2026-12-01/`): 0 of 858,912 pixels differ. Crossroads Village is pixel-identical too (0 differ).
`?v11p3=0` does not touch the renderer switches (`?v11p2`, the diagnostics' renderer and resolution buttons).

**How these figures were made:** headless Chromium with software WebGL (SwiftShader), 1536 × 1024 at DPR 1, HD on. Every
comparison used the same camera, time, weather (none), units and random seed. Frame times are software rendering: only their
ratios mean anything. Nothing here was measured on an iPhone; the private diagnostic build is for that.

## What changed

1. **Colour grade (gl.js ground shader, `uV11`):**
   - The grass detail is desaturated by 12%, shifted from lime toward warm olive (red +4.5%, green −4.5%), and its contrast
     about its middle raised by 10%.
   - The painted shade under trees and at crag feet is allowed to come through darker (down to 0.66 instead of being lifted).
   - Only the grass and ground are graded: cliffs, water, ore, gems, roads, units, buildings, team colours, the interface and
     the light pass are not touched. There is no overall dark filter.
2. **Vegetation tone (tpack.js `tpackV11Tone`):**
   - Each tree sprite is toned once, when it is made, with no per-frame cost.
   - Pines and spruces: warmer and darker olive (red ×1.08, green ×0.95), darker in shade (×0.88) than in light (×0.98),
     so branch highlights stay.
   - Broadleaf trees and saplings: a lighter touch (×0.96 to ×1.02), so they stay brighter than the conifers.
   - Trunks and the darkest pixels are left alone, so interiors don't go black.
   - No model, size, placement or species changes.
3. **Environmental shadows, baked into the ground once (art.js `shadeTile`, P.shade):**
   - A soft field made of overlapping ellipses: each pixel takes the strongest of them, not their sum, so overlapping shadows
     never pile up.
   - **Trees:**
     - a longer cast shadow down and right, strength 0.58
     - a contact shadow at the foot, 0.7
     - sized by tree size
   - **Upright rocks:** a grounding shadow down and right.
   - **Forest interiors** (woods cells with 5 or more woods neighbours): 0.28 to 0.5.
   - **Crag feet**, on the low side: 0.42.
   - Water and grey (roads, pads, the bridge) are left out.
   - The painted shadow cast by each tree sprite (2D and WebGL, art.js `treeShadows`) goes from 0.45 to 0.6 on this map.
4. **Tree-shadow seam fixed (ui.js):**
   - **Cause:** each tree is a flat picture at one depth. Its depth allowance below the foot (14) was smaller than its painted
     shadow, so the ground in front cut the shadow along a straight horizontal line.
   - **Fix:** the allowance is 32 on this map. Units and buildings are unaffected.
5. **Bridge boulder fixed (art.js, the V9 rock layout):**
   - **Cause:** the V9 boulder placement put a large boulder on the cell at the bridge's west end, so its sprite covered the
     deck, guardrail and approach.
   - **Fix:** a visual exclusion zone around each bridge, measured from the sprite bounds: the deck's length plus 1.3 cells
     at each end, and the deck's half-width plus the rock's drawn width.
     - A rock inside it is moved to the far side of its own cell and kept small.
     - If that is not enough, it is replaced by a flat stone.
   - Blocking is unchanged: on this map rocks are only drawn, never part of collision.
   - Checked at both entrances, at zoom 1, 2 and 3. Other rock placements are unchanged.
6. **Crag key:** the crags' baked key leaves out the Phase 3 shade (`groundKey(g, true)`; the shade is only in the flat
   ground), so `?v11p3=0` uses the same baked crags.
7. **Mobile diagnostics:** a private diagnostic build and live test controls (below).

## Colour and contrast, whole frame (comparison camera, zoom 0.88)

| | Phase 2 | **Phase 3** | Target |
|---|---|---|---|
| Mean colour | (101, 110, 37) | **(103, 105, 39)** | (102, 103, 40) |
| Mean brightness | 99 | **97** | 95 |
| Darkest 5% | 39 | **35** | 25 |
| Pixels darker than 60 | 16.7% | **19.4%** | 23.6% |
| Saturation | 0.70 | **0.67** | 0.67 |

The lime cast is gone: mean colour and saturation now match the target. The darks moved about 40% of the way. Most of the
rest is composition, not lighting: the target has much denser woods and rocky outcrops, which belong to Phase 4. Darkening
further here would need a blanket filter, which the brief rules out.

**By area** (`v11p3-closeups.png`). Each row gives brightness, mean colour, darkest 5% and saturation. The target crop is the
same place in a different layout, so read it as the look to aim for.

| Area | Phase 2 | Phase 3 | Target |
|---|---|---|---|
| Forest interior | 90, (89, 101, 32), 31, 0.71 | 87, (91, 95, 35), **27**, 0.67 | 93, (96, 101, 50), 29, 0.60 |
| Trees and rocks | 90, (91, 98, 43), 38, 0.67 | 88, (92, 94, 45), 34, 0.64 | 91, (95, 98, 41), 26, 0.66 |
| Cliff | 97, (101, 105, 45), 39, 0.65 | 95, (102, 100, 46), 35, 0.63 | 99, (111, 105, 39), 26, 0.67 |
| Ore field | 95, (95, 108, 31), 36, 0.74 | 92, (97, 101, 34), 32, 0.70 | 103, (107, 113, 36), 35, 0.70 |

## Readability: day, dusk and midnight (zoom 2, units placed, 4 selected)

| | Phase 2 | Phase 3 |
|---|---|---|
| Day | brightness 94, darkest 5% 30, saturation 0.66 | 92, 26, 0.64 |
| Dusk | 83, 30, 0.57 | 81, 27, 0.54 |
| Midnight | 72, 37, 0.35 | 71, 35, 0.31 |

- Tanks, infantry, the harvester, team colours (blue and red), health bars, selection brackets and buildings look the same in
  both. They are not graded.
- Units stand out a little more against the darker olive ground at dusk.
- At midnight the change is small: the night light pass dominates, and the ground still reads.
- Fog is unaffected (`v11p3-day-dusk-midnight.png`).

## Performance and memory (software rendering)

- **Memory:** identical. Framebuffers 27.5 MB, atlas 108 MB, own textures 79.3 MB, ground 144 tiles, resource tiles
  12.3 MB, in both phases at every shot.
  - The shade is baked into the ground tiles the ground already had.
  - The toned trees replace the untoned sprites (same count).
- **Frame time** (zoom 2, 20 s measured, `?diag=1`): Phase 2 p50 510 ms, p95 580 ms; Phase 3 p50 553 ms, p95 670 ms. That is
  about 8% in software rendering, from the grass grade's extra shader work (a few multiply-adds per pixel).
  - On a phone's GPU this should be a fraction of a millisecond.
  - The diagnostic build measures it for real.
- **Per frame:** nothing new. The shade is baked once with the ground at battle start (not timed separately), and the trees
  are toned once each.

## Regression checks

- Every script passes `node --check`.
- Ground, crag, HD crag and normal-map bakes are up to date.
  - The sprite bake reports stale: this was already the case before this phase (models.js, 2026-11-29). It needs a rebake
    before any release.
- map-check: Copper Bluffs and Crossroads Village OK, no change in blocking (0 open cells under drawn rock).
- save-load: identical after save, reload and continue; no errors.
- Pixel-identical:
  - Crossroads Village to before
  - Copper Bluffs `?v11p3=0` to Phase 2
- No script errors in any session.

## Mobile testing preparation

**Private diagnostic build:** https://claude.ai/artifact/3w7u5hzQxEPGJynv1XtnNc
- Private to the owner.
- Titled "[PRIVATE V11 DIAGNOSTIC] Red Horizon".
- A separate artifact: the owner's build and the test build are unchanged.
- HD is on by default. The diagnostics box is always shown.

**Test controls** (tap "test controls" under the box; the normal game shows none of this):

| Row | Buttons |
|---|---|
| Renderer | **V10** (the previous renderer), **V11** (screen resolution), **V11 old cap** (V11 with the old 2 px a view pixel cap) |
| Resolution | **auto** (adaptive, as in the game), **DPR 1**, **DPR 1.5**, **DPR 2** (held fixed; the adaptive steps stop) |
| Other | **HD on/off** (reloads), **reset stats**, **copy stats** (the full JSON) |

**The box shows:**
- average fps; frame-time p95, p99 and worst; gaps over 50, 100 and 250 ms since the last reset
- the active frame size, scale, DPR and zoom
- memory by kind
- framebuffer allocations and created textures
- resource tiles (cached, made and evicted)
- texture uploads (atlas, own and ground)
- WebGL contexts lost
- resolution changes
- the renderer and DPR mode

These are the renderer's controls only. The Phase 3 look is always on in this build (`?v11p3=0` is the address's switch,
which a claude.ai artifact does not pass).

Checked in emulation (an iPhone 13 in landscape): every button works with no errors.

| Setting | Frame | Framebuffer memory |
|---|---|---|
| DPR 1 | 833 × 431 | 5.6 MB |
| DPR 1.5 | 1249 × 646 | 12.5 MB |
| DPR 2 | 1665 × 861 | 22 MB |
| V10 | 1110 × 574 | 9.9 MB |

Each change is counted.

## The 18 MB of generic ore and gem pictures

- **Where:** `pics/ore.webp` and `pics/gems.webp` (9.1 MB decoded each) are fetched by `models.js` at page load for every map
  (`FIELD_PICS`, `fieldSprite`). Copper Bluffs never draws them under V10.
- **Can they be left out?** Yes, safely, but not in this phase, for two reasons:
  - **The sprite pipeline:** `tools/bake-sprites.js` hashes `models.js`, so any edit there marks the sprites stale. (They
    already are; a rebake is due before release anyway, so this costs nothing extra.)
  - **Other maps:** they are fetched at page load, before the map is chosen. The safe change is to fetch them **when a battle
    on a map that uses them starts** (in `newWorld`, before the Loading card closes), not at page load. Then:
    - Copper Bluffs never fetches them: −18 MB decoded.
    - Other maps get them before their first frame, so nothing pops in.
    - A map edited in the map editor gets them like any other map.
- **Proposed** for Phase 4 or the next release, with the sprite rebake: about 6 lines in `models.js` and 1 in `world.js`.

## Bridge

The boulder fix is above (5). The artwork audit for Phase 4 is `docs/v11-bridge-audit.md`.

## Deliverables (sent with the report)

- `v11p2-v11p3-target-HD.png`: full map, Phase 2 / Phase 3 / target
- `v11p3-closeups.png`: forest interior, trees and rocks, cliff, ore field, with the target's same area
- `v11p3-day-dusk-midnight.png`: with units
- `v11-bridge-closeups.png`: the bridge at zoom 1, 2 and 3 before and after, plus the target's bridge and the source picture
