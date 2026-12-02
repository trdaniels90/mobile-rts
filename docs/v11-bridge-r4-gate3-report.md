# Red Horizon V11 bridge revision 4, Gate 3: production integration (report)

Copper Bluffs only, branch `claude/ra2-models`, 2026-12-01. Not released, deployed or merged.

- **Review images:** `reviews/v11/bridge-rev4-gate3-integration/`
  - previews under 700 KB in its `review-preview/`
  - full-resolution PNGs beside them
  - raw screenshots in `screenshots/`
  - the game's own assembly at several lengths in `assembly/`
- **Reusable standard:** `docs/v11-hd-bridge-standard.md`.

## What was integrated

- **The artwork:** the approved Gate 2C artwork, locked as rendered. The Blender model and script are
  `tools/blender/bridge-v11r4.py`, and its renders are in `maps/designs/sheets/bridge-v11-rev4c-blender/`.
  - Packed into `pics/bridge-v11r4-{x,y}.webp` (1024 × 1291, 333 / 330 KB, 5.3 MB decoded each) with `tpack/bridge-v11r4.json`.
  - **This is now the bridge on Copper Bluffs.**
- **Rollback:**
  - `?v11bridge4=0` gives revision 3. Checked pixel-identical to the previous commit (0 of 858,912 pixels differ).
  - `?v11bridge3=0`, `?v11bridge2=0` and `?v11bridge=0` still give revisions 2 and 1 and the old bridge.
- **System unchanged:** the five-layer modular system is unchanged, and so are the near-parapet strip sorting, the
  shadow-before-supports order (as for revision 3) and the cache (one assembly per bridge, about 1 MB).
- **Map unchanged:** bridge cells, width, placement, height, anchors, collision, pathfinding and crossing.
- **Same artwork for PC and mobile.**
- **Backups:**
  - Gate 2: script `tools/blender/bridge-v11r4-gate2.py`, renders in `maps/designs/sheets/bridge-v11-rev4-blender/`
  - Gate 2B: script `tools/blender/bridge-v11r4-gate2b.py`, renders in `maps/designs/sheets/bridge-v11-rev4b-blender/`
  - revision 3: art `pics/bridge-v11r3-*`, code in `backup/v11-phase4c-2026-12-01/`
  - Gate 2C's own renders are unchanged; only END variants were added (below)
- **Texture pack deferred:** the dedicated material texture pack is deferred, and its specification is kept at
  `docs/v11-bridge-material-texture-spec.md`.

### Lengths: END variants (a technical addition, not an artistic change)

- **The problem:** the materials repeat every 4 cells, and the END module was rendered for one place in that repeat. So an
  END joins exactly only on bridges of 5, 9, 13 … cells. Copper Bluffs is 9.
- **The fix:**
  - The script's new `ends` mode renders the same END from the same model at the other three places: `end-p36`, `end-p60` and
    `end-p84`, 30 PNGs.
  - The game picks the matching END for each length.
  - The variants are in their own sheets, `pics/bridge-v11r4-{x,y}-ends.webp` (about 200 KB each), fetched only when a bridge
    needs one. **Copper Bluffs does not load them.**
- **The guard:** only three-cell-wide bridges (w 81.6, the artwork's width) use the modular bridge; others keep the old picture.

## Validation

| Test | Result |
|---|---|
| Both orientations | X-run in the game. X and Y runs assembled by the game's own code (`tpackV11Bridge`) at 2, 3, 4, 5, 6, 9 and 12 cells (`07-`, `08-`); the right END variant chosen each time (2 and 6: p36; 3: p60; 4 and 12: p84; 5 and 9: end) |
| Infantry and vehicles crossing, opposite directions | Blue eastbound, red westbound (heavy, medium and light tanks, Mammoth, harvester, APC, riflemen and rocket soldiers), zoom 1, 2, 3.5 (`05-`) |
| Large vehicles near the parapets | A Medium tank hard against the near parapet and riflemen at the deck's edge: the parapet covers their lower edges. A tank in front of the west entrance and the pine in front of the bridge draw over it (`05-`) |
| Unit sorting and shadows | Units sort between the parapets in day, dusk and midnight; the bridge's shadow falls on the water beside it (`06-`) |
| Both entrances | Zoom 2 and 3.5: the slabs fade into the dirt roads; no rocks or trees on the deck or approaches (`04-`) |
| Module seams, native 4× | No seam at any of the 8 joins in the engine (`09-`) |
| Zoom levels | Zoom 1 (minimum), 2 and 3.5 (maximum) (`03-`); phone at 1, 2 and 3.5 (`10-`) |
| 2D renderer (`?gl=off`) | Draws correctly, with units (`11-`) |
| Copper Bluffs map check | 0 cliff cells showing too little rock, 0 open cells under drawn rock; blocking unchanged |
| Save and continue | Identical after save, reload and continue; references OK; no errors |
| Other maps | Crossroads Village pixel-identical (0 differ); no other map has `bridgeV11` |
| Terrain, water, vegetation, cliffs, roads | No changes. Ground, crag and HD crag bakes up to date; the ground key is unchanged (the bridge flag was already in it) |
| Script errors | None in any session (desktop, phone, 2D, assembly test, save test) |

## Memory, textures and draw calls (emulation, not a device)

| | Revision 3 | Revision 4 (integrated) |
|---|---|---|
| Bridge sheet, decoded | 4.0 MB | 5.3 MB |
| Bridge sheet, download | 63 KB | 333 KB |
| Assembled pictures (once) | 0.98 MB | 0.98 MB |
| Desktop 1536 × 1024, zoom 1 / 2 / 3.5: quads | 2209 / 642 / 781 | 2209 / 642 / 781 |
| Desktop zoom 1 / 2 / 3.5: draw calls | 704 / 185 / 142 | 704 / 185 / 142 |
| Desktop: framebuffers | 26.1 / 22.2 / 21.6 MB | the same |
| Desktop: atlas | 108 MB, 3 pages | the same |
| Phone 844 × 390 DPR 2, zoom 2 / 1: framebuffers | 16 MB | 16 MB |
| Phone, zoom 2 / 1: atlas | 36 MB, 1 page | the same |
| Phone, zoom 2 / 1: quads | 534 / 1357 | the same |
| Phone, zoom 2 / 1: draw calls | 28 / 48 | the same |
| Phone, zoom 2 / 1: own textures | 10.2 / 23 MB | 11.1 / 23.9 MB |

- **Own textures:** the count and memory held at the moment of measuring depend on what the same session drew before (cache
  order). The bridge's own picture is the same size in both.
- **Phone at zoom 3.5:** 16.2 MB framebuffers, 216 quads, 24 draw calls.
- **Real-iPhone testing follows separately.**

## Notes for a release (not done)

- The offline cache (`sw.js`) lists no bridge sheets for any revision. It could add `pics/bridge-v11r4-*` and
  `tpack/bridge-v11r4.json` when Copper Bluffs' HD look is released.
- The sprite bake has been stale since 2026-11-29, before this work, and needs a rebake before any release.

## Review previews (`review-preview/`, all under 700 KB)

| # | Preview |
|---|---|
| 01 | Revision 3, revision 4, target, zoom 2 |
| 02 | The same at zoom 3.5 |
| 03 | Revision 4 at zoom 1, 2, 3.5 |
| 04 | Both entrances at zoom 2 and 3.5 |
| 05 | Units crossing and sorting |
| 06 | Day, dusk, midnight |
| 07 | X-run lengths |
| 08 | Y-run lengths |
| 09 | Seams at native 4× |
| 10 | Mobile emulation |
| 11 | 2D renderer |
