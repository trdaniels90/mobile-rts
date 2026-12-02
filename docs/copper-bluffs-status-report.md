# Copper Bluffs: consolidated development status (2026-12-01)

Branch `claude/ra2-models`. Assessment only: no artwork or code was changed for this report. Review images are in
`reviews/v11/copper-bluffs-status/`, with previews under 700 KB in its `review-preview/`.

Copper Bluffs is the HD terrain benchmark map. Every V5–V11 change is on this map only (MAPS `bluffs` flags), behind rollback
switches. Nothing has been released, merged or deployed.

## 1. Where it stands

| Area | Phase | Status |
|---|---|---|
| Cliffs and elevation (crags, 1.8× height) | V5 | Approved |
| Shorelines and water | V6 | Approved |
| Vegetation and forest composition | V7 | Approved |
| Grass, dirt roads and ramps | V8 | Approved |
| Rocks | V9 | Approved |
| Gold ore and gems | V10 | Approved |
| HD renderer (screen-resolution frame, mipmapped atlas, resource cache, diagnostics) | V11 Phase 2 | Visually approved; device performance pending |
| Lighting, colour grade, baked shade, tree shadows | V11 Phase 3 | Approved |
| HD modular road bridge | V11 revision 4 | **Locked as the standard; development complete** |

Current look, measured from the screenshots in this folder:
- The whole map at zoom 1 and zoom 2 (`01-`, `02-`, and the four quarters `02a`–`02d`).
- The target camera against the original target (`03-`).
- Seven key areas at zoom 2 and 3.5 (`04-`, `05-`).
- An iPhone viewport (844 × 390 at DPR 2) at zoom 1, 2 and 3.5 (`06-`).
- An iPad viewport (1180 × 820 at DPR 2) at zoom 1 and 2 (`07a`, `07b`).

No script errors in any of these sessions.

## 2. Essential visual improvements (needed to call the map a finished benchmark)

Ranked by how much they show at normal gameplay zoom:

1. **Ramps:**
   - The ramps up to the two ore plateaus draw as flat, untextured dark-green wedges, with no dirt track, grass texture or
     shading change along the slope.
   - Very visible at zoom 1 and 2, on the desktop and the phone (`04-` and `06-`: beside the west base and the ore plateau).
   - Probably the ramp cells taking the ground shader's slope tint without the V8 detail.
2. **Gem field readability:**
   - At zoom 2 and especially 3.5 the gem field reads as dense, evenly spread, saturated multicolour confetti (red, blue,
     green, violet, yellow), the brightest thing on the map (`05-`, gem field).
   - It was approved at V10, but beside the Phase 3 grade it now stands out more than the target's gems.
   - Suggested: fewer and smaller pieces toward the field's edge, a less saturated palette weighted to one or two colours, and
     ground darkening under the field. Renderer only.
3. **Plateau grass:**
   - The two ore plateau tops read lighter and more lime than the surrounding grass at zoom 1 (`01-`).
   - The Phase 3 grade and shade apply, but the plateau tops have neither woods shade nor ruts.
   - Suggested: grade them to match, and add light wear around the ore.
4. **Concrete pads:**
   - The clean, bright tile grids under the bases and the free pad by the bridge read as graphic, not painted. This is the
     V11 Phase 1 audit's item 6, deferred.
   - Suggested: procedural grime, moss in the joints, and edges blended into the ground (renderer); new pad art only if that
     is not enough.
5. **Shorelines:**
   - The water steps from the ochre bank to dark blue with no shallow band and no wet stones. This is the Phase 1 audit's
     item 5, deferred.
   - Suggested: a shallow-water gradient by distance to the bank in the water shader, and a few V9 stones at the water's
     edge. Renderer only.
6. **Depth of the darks:**
   - The darkest 5% is 35 against the target's 25, and pixels darker than 60 are 19.4% against 23.6%.
   - Most of the rest of the gap is composition: denser woods and rock outcrops. That is the Phase 1 audit's item 7 (rocks at
     woods' edges, clumped undergrowth), deferred. No blanket darkening.

## 3. Essential technical fixes

1. **Branch integration:**
   - `claude/ra2-models` and the main development branch `claude/cross-platform-game-k2d9lb` have diverged: about 150
     commits each way. `main` is 142 commits ahead of this branch.
   - Merging later only gets harder. Integrate (merge or rebase), resolve conflicts, then rerun every bake, check and the
     regression tests.
   - Gameplay is untouched on this branch, so conflicts should be confined to drawing code and `docs/NOTES.md`.
2. **Stale sprite bake:** the baked sprites and HD sheets are stale (models.js, 2026-11-29). Rebake, then rebake the normal
   maps.
3. **Offline cache (`sw.js`):** none of Copper Bluffs' newer files (about 9.5 MB: V7 trees, V9 rocks, V10 resources, the V11
   bridge, V8 textures, baked ground and crags) are listed. An installed copy would fetch them every time, or fail offline.
4. **Unused downloads:** the generic `ore.webp` and `gems.webp` (18 MB decoded) and `bridge.webp` (6.2 MB decoded) are fetched at
   page load for every map, Copper Bluffs included. Fetch them at battle start, only for maps that use them (needs item 2).
5. **Atlas growth in long sessions:**
   - In a phone session that visited seven areas, the sprite atlas grew from 1 page (36 MB) to 3 pages (108 MB).
   - Phase 2 planned for up to 2 page pairs on phones.
   - The atlas needs a page cap or eviction on phones, or must at least be measured on a device (section 4).
6. **Phone ground resolution at maximum zoom:** at zoom 3.5 on a DPR-2 phone, the ground (baked at 2 px a world px) is enlarged
   about 3.5× and looks soft (`06-`, last row). An option is mobile HD ground at zoom 3+ or capped maximum zoom on phones; a
   device test decides whether it matters.
7. **The private diagnostic build** (https://claude.ai/artifact/3w7u5hzQxEPGJynv1XtnNc) dates from Phase 3. Rebuild it from the
   current branch before the device tests, so the bridge and later work are measured.

The full list for release is `docs/v11-prerelease-checklist.md`.

## 4. Performance and physical-device validation (all pending)

Nothing has been measured on a real iPhone or iPad. Emulation figures from this report's sessions (software WebGL, so memory
only, not speed):

| Viewport | Zoom | Framebuffers | Atlas | Own textures | Quads | Draw calls |
|---|---|---|---|---|---|---|
| iPhone 844 × 390, DPR 2 | 1 | 16 MB | 36–108 MB (grows) | 23–34 MB | 1287–1703 | 138–429 |
| | 2 | 16 MB | | 22–23 MB | 464–908 | 87–227 |
| | 3.5 | 16.2 MB | | 22.7 MB | 146–658 | 42–178 |
| iPad 1180 × 820, DPR 2 | 1 | 52.2 MB | 108 MB | 62–83 MB | 1229–1668 | 527–782 |
| | 2 | 50.1 MB | 108 MB | 61–82 MB | 1031–1570 | 149–397 |
| Desktop 1360 × 1002 | 2 | 22.2 MB | 72–108 MB | 38–41 MB | 1746–2026 | 235–589 |
| | 3.5 | 21.6 MB | | 19–23 MB | 781–1191 | 152–356 |

Ranges are by area: dense woods give the most draw calls, the bridge and open ground the fewest.

**The tests**, with the rebuilt diagnostic build (`docs/v11-device-testing.md`), on an iPhone and an iPad:

1. **Loading time.** Emulated, the iPhone went from 18.5 s to 27.9 s with the V11 frame.
2. **Frame times** at each zoom: average, p95, p99, gaps over 50 ms and over 100 ms. Compare the renderer settings V11, V11
   with the old cap, and V10.
3. **A 5-minute battle:** memory (watch for the page reloading itself), atlas pages, and lost contexts.
4. **Heat and battery** over 10 minutes.
5. **Decisions that follow from it:**
   - phone resolution steps
   - atlas cap (section 3, item 5)
   - maximum zoom on phones (section 3, item 6)

## 5. Optional future improvements (should not delay completion)

- **The shared environmental material library:** dedicated textures for asphalt, concrete and slabs
  (`docs/v11-bridge-material-texture-spec.md`), later for pads, rocks and cliffs.
- **Bridge extensions:**
  - destructible spans (the spec's pack B)
  - diagonal bridges
  - other widths
- **Map edge:** the flat grey haze band past the map edge at zoom 1 (`01-`): a painted or blurred terrain falloff.
- **Road wear:** more worn, crossing ruts on the dirt roads (the Phase 1 audit's smaller items).
- **Ambient life:** weather or day and night on this map. Only by the owner's choice; the rain rules apply.
- **Undergrowth:** clumped and thinned along straight woods edges (the audit's item 7, finer part).

## 6. Reusable artwork and systems ready for other maps

Each is switched per map by a `MAPS` flag and needs a ground rebake. The artwork was tuned for Copper Bluffs' temperate theme
(olive grass, ochre banks, slate water); snow, desert or marsh maps would need their own palettes or art.

| System | Flag(s) | Ready for reuse? |
|---|---|---|
| V11 HD renderer (screen-resolution frame, mip atlas, resource cache ceiling, diagnostics) | `hdV11` | Yes: map-independent. Device validation pending |
| HD modular road bridge (revision 4) | `bridgeV11` | **Yes, documented:** `docs/v11-hd-bridge-standard.md`; straight, three-cell-wide, non-destructible bridges |
| Phase 3 grade, tree tone and baked shade | follows `hdV11` (`tpackV11P3`) | Yes for temperate maps; the grade is tuned for olive grass |
| V5 cliffs (crag geometry and texture, 1.8× height) | `cliffV5`, `hillDraw` | Yes for maps with crags; rebake crags |
| V6 shorelines and water package | `shoreV6`, `v6Art` | Yes for temperate water; not icy water |
| V7 vegetation (species, toning, undergrowth) | `vegArt`, `vegV7` | Yes for temperate woods |
| V8 grass and dirt-road tiles | `groundV8`, `groundV8Art` | Yes for temperate grass; other themes need their own tiles |
| V9 rocks (final pack) and the bridge-clear rule | `rockV9` | Yes |
| V10 resource pieces (gold, gems, composed per cell) | `resV10` | Yes, mechanically. Section 2's gem readability fix should come first |
| Blender production pipeline (headless `bpy`, modular five-layer renders, packer) | `tools/blender/`, `tools/pics/pack-bridge-v11.py` | Yes: the template for future modular structures |
| Review workflow (`reviews/`, previews under 700 KB, labelled comparisons) | `CLAUDE.md` | In use |

## 7. Recommendation for the next development phase

In this order:

1. **Technical consolidation (V12 Phase 1, no artwork):**
   - integrate the branch with the main development branch
   - sprite rebake
   - offline cache entries
   - fetch the generic pictures at battle start
   - a phone atlas cap
   - rebuild the private diagnostic build

   **Why first:** the divergence grows with every phase, and nothing here changes the look. The rollback switches and
   pixel-identity checks prove that.
2. **Visual completion (V12 Phase 2, renderer only, Copper Bluffs):**
   - the ramps
   - gem field readability
   - plateau grass
   - concrete pad weathering
   - shoreline shallow water and wet stones
   - (optionally) rocks at woods' edges for the darks

   These are section 2's items. No new artwork is expected, except perhaps a weathered pad texture if the procedural pass is
   not enough.
3. **Physical-device validation (V12 Phase 3):** section 4's tests on an iPhone and an iPad with the rebuilt diagnostic
   build, then any resolution, atlas or zoom adjustments they call for.

After those three, Copper Bluffs can be declared the completed HD terrain benchmark, and its systems (section 6) rolled out to
other maps one at a time, each with the owner's approval.
