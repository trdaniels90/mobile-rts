# Red Horizon V11 Phase 4A: modular HD bridge, report

Copper Bluffs only, branch `claude/ra2-models`, 2026-12-01. Not released, deployed or merged.

**Rollback:** `?v11bridge=0` gives V11 Phase 3's bridge. Checked pixel-identical to the Phase 3 code (0 of 858,912 pixels
differ). Crossroads Village is unchanged too (0 differ). The Phase 3 terrain (grade, trees, shade, rocks) is untouched.

## 1. Asset inspection (all 60 PNGs)

| Check | Result |
|---|---|
| Files | 60 PNGs, 8-bit RGBA, named as specified; `manifest.json` matches every file |
| Canvas sizes and origins | **All exact**: X-run START/END 350 × 240 at (124, 80), MID 316 × 222 at (124, 80); Y-run START/END 350 × 240 at (226, 80), MID 316 × 222 at (192, 80) |
| Projection | Correct 2:1. Deck corners land on the spec's points; the parapets run at 26.57° |
| Layer alignment | The five layers of every module stack exactly (assembled at the given origins: no offsets, gaps or doubled edges) |
| Module joins | **Seamless.** Across each of the 8 joins, the luminance step on the deck averages 0.9–3.7 levels, the same as the asphalt's own texture a few pixels away (1.4–3.5). No transparent pixels at any join. The centre line and parapets meet exactly |
| Transparency and edges | Clean alpha. No matte halo or dark fringe. Approach slab ends are feathered into transparency as asked |
| Margins and clipping | The far parapet reaches 2 px into the 8 px margin (the spec's own geometry: its top at the far corner is that high). See the shadow item below |
| Shadow layer | The pack's note says it **reduced the offset** to 10 px right and 4 px down (spec: 28 and 14) to avoid clipping. Maximum alpha 108 (42%; spec: up to 55%). Even so, the shadow touches the canvas edge in 10 of the 12 START/MID files (13–17 px of border). Assembled, each clipped edge lies under the next module's shadow, so **no clipping shows on the bridge**. The Y-run END is the exception: clipped at its outer end (not used on Copper Bluffs) |
| Lighting, X against Y | **Inconsistent.** The Y-run's parapets are about 15% brighter (median luminance 145 against 126). With upper-left light, the Y-run's near parapet faces down-right and should be the darker of the two. Copper Bluffs uses only the X-run, so this matters only for other maps |
| Centre marking | Faded ochre dashes, mean (161, 138, 67), at most (181, 155, 77): within the spec (restrained) |

`v11p4a-asset-inspection.png` shows both runs assembled, and every X-run join at 2×.

**Artistic notes for a revision** (not corrected here; the artwork was used as delivered):
- The pack is procedural, not painted. The asphalt is a smooth cloudy texture, and five thin dark lines run along the deck
  (they read as plank or lane lines, which the target doesn't have). The look is cleaner and flatter than the target and the
  terrain around it.
- At play zoom it reads as **a flat slab**:
  - The near parapet is 3.5 px high at zoom 1, and the edge beam is the only visible height.
  - The piers are drawn so dim and small that they cannot be seen over the water.
  - The target shows its piers, darker water under the deck, and a heavier, lighter-topped parapet.
- **Suggestions for revision 2:**
  - painted weathering
  - no longitudinal lines
  - a slightly taller, lighter-topped parapet
  - a visible dark band of water and pier faces under the near edge
  - the Y-run's lighting matched to the X-run

## 2. Integration (what changed)

- **Assets:**
  - `tools/pics/pack-bridge-v11.py` cuts each module layer to its visible box and shelf-packs it into
    `pics/bridge-v11-x.webp` and `pics/bridge-v11-y.webp`.
  - Each sheet is 1024 × 1037, lossless, 110 KB, 4.2 MB decoded; Copper Bluffs loads the X sheet only.
  - The index is `tpack/bridge-v11.json`.
  - The original pack is kept in `maps/designs/sheets/bridge-v11/` and credited in `CREDITS.md`.
- **Assembly (tpack.js `tpackV11Bridge`):**
  - Once per bridge, the game builds START, MID1, MIDP1, MID2, MIDP2, MID1, MIDP1, MID2, END (the specified sequence) from the
    bridge's own ends.
  - The START origin is half a cell outside the bridge's west end, so the slabs sit on the banks exactly where the old ones did.
  - It is drawn at 2 px a view pixel, layer by layer across the whole bridge:
    - `under`: supports, then shadow, then deck, then far parapet.
    - The near parapet: cut into 40 strips, each 6 world units long.
  - **Cached** for the battle (a WeakMap by bridge); rebuilt only for a new bridge object, such as after loading a save.
  - It takes 7–40 ms once (software rendering).
  - The Loading card waits for the sheet (`tpackV11BridgeReady`).
- **Drawing (ui.js):**
  - `under` is drawn where the old picture was, before the units.
  - Each parapet strip goes into the drawing list, sorted at the near edge's depth at its far end. Units on the deck are
    drawn before it (behind the parapet), and units or trees in front of the bridge after it.
  - With WebGL, the strips get the bridge's depth, so the bank never cuts them.
  - The same code runs in 2D (`?gl=off`), checked.
- **The old artwork is removed from this map's rendering:**
  - The stretched `pics/bridge.webp` picture is not drawn.
  - The concrete bridge and the V6 stone abutment decals are not baked into the ground (mapExtra `v11bridge`; ground rebaked).
- **Unchanged:**
  - The Phase 3 rock exclusion around the bridge: it uses the bridge's position, which is unchanged.
  - Collision, pathfinding, crossing, bridge cells and width, and the layout. map-check still reports 0 open cells under drawn
    rock.
- **The bridge stays low:** the deck is on the ground plane, and only the edge beam and piers are painted below it.
- **The slabs blend into the roads:**
  - The pack's slabs feather out over about 8 px onto the existing dirt road.
  - With the V6 decals gone, the road and the bank's apron run straight up to the slab at both ends.

## 3. Validation

All shots use the same camera, time, units and seed. Units:
- **Eastbound blue:** heavy tank, medium tank and harvester.
- **Westbound red:** Mammoth tank, light tank and APC.
- **Infantry:** along the near parapet.
- **Off the bridge:** a tank on the south bank in front of the west end, and one north of the east end.

| Comparison | File |
|---|---|
| Existing / new / reference (zoom 2; the reference scaled from the target picture) | `v11p4a-existing-new-reference.png` |
| Both ends at zoom 2 and 3.5 (maximum), existing and new | `v11p4a-bridge-ends.png` |
| Day, dusk, midnight with units, existing and new | `v11p4a-day-dusk-midnight.png` |
| Every module join at native HD (zoom 2 × DPR 2 = the delivery scale) | `v11p4a-joins-native.png` |
| The pack assembled, both runs, and its joins | `v11p4a-asset-inspection.png` |

What the comparisons show:
- **Joins:** no seams in the game at native HD.
- **Ordering:**
  - Units on the deck sit between the parapets.
  - The tree and the tank in front of the bridge draw over the near parapet.
  - In these shots, no unit is cut or drawn in the wrong order.
- **Night:** the bridge follows the light pass like the ground.

### Memory and rendering cost

| | Existing | New |
|---|---|---|
| Decoded artwork for the bridge | `bridge.webp` 6.2 MB | the X sheet 4.2 MB |
| Assembled pictures (CPU) | 1 stretched canvas | under + near 0.98 MB, strips about 0.5 MB |
| Desktop zoom 2: own textures | 78.4 MB, 41 | 78.0 MB, 41 |
| Desktop zoom 1: own textures | 103.4 MB, 54 | 97.8 MB, 52 |
| Desktop zoom 2: quads, draw calls | 682, 202 | 722, 211 (+40 strips) |
| Desktop zoom 3.5: draw calls | 179 | 140 |
| Phone (844 × 390 at DPR 2), zoom 2: framebuffers, own textures | 16 MB, 10.7 MB | 16 MB, 10.2 MB |
| Phone, zoom 1: quads | 1307 | 1347 |
| Atlas | 108 MB desktop, 36 MB phone | the same |

- The old `bridge.webp` is still fetched at page load by models.js for other maps (6.2 MB decoded), as with the generic ore
  and gem pictures. The same proposed fix applies: fetch at battle start for maps that use it, with the sprite rebake.
- No frame-time change was measurable: 40 more small quads in a list of 700–1,350.

## 4. Regression checks

- Every script passes `node --check`.
- Ground, crag and HD crag bakes are up to date. The sprite bake is stale since 2026-11-29 (before this work); it needs a
  rebake before any release.
- map-check: Copper Bluffs OK.
- save-load: identical after save, reload and continue; no errors.
- Pixel-identical:
  - Crossroads Village to before
  - Copper Bluffs `?v11bridge=0` to Phase 3
- No script errors in any session (WebGL and 2D, desktop and phone).
