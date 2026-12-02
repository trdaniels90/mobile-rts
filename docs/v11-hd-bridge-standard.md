# Red Horizon HD modular bridge standard (V11 revision 4)

**Status: locked (owner, 2026-12-01). V11 bridge graphical development is complete:**
- Revision 4 is the official Red Horizon HD modular road bridge.
- No further bridge artwork revisions.
- Dedicated material textures are deferred to the future shared environmental material library.
- Physical iPhone testing is pending.

## Known limitations (recorded at acceptance)

- **Diagonal bridges** (Lakeside, the generated map): not supported. They keep the procedural concrete or timber bridges.
  Supporting them would need a 45° module set, a new canvas table and a render.
- **Other widths:** only three-cell-wide bridges (w 81.6). Other widths keep the old picture. A new width needs new
  geometry, canvases and a render.
- **Destructible spans** (maps with `breakable`): not supported. The damaged, broken-end, pier-stub and rubble pieces (the
  production spec's pack B) have not been made. Do not set `bridgeV11` on a breakable map.
- **Device performance:** measured only in emulation. Physical iPhone and iPad testing is pending.

The approved bridge (owner, 2026-12-01: revision 4, Gate 2C artwork, integrated at Gate 3) is the standard road bridge for HD
maps. A new map uses it by setting one flag. No new model, render or artwork is needed unless a genuinely different bridge
type is wanted (see the end of this document).

## What it is

| Item | Value |
|---|---|
| Artwork | `pics/bridge-v11r4-{x,y}.webp`; END variants in `pics/bridge-v11r4-{x,y}-ends.webp`; index `tpack/bridge-v11r4.json` |
| Source | The Blender model `tools/blender/bridge-v11r4.py` (original, procedural geometry and materials), rendered into `maps/designs/sheets/bridge-v11-rev4c-blender/` (60 module PNGs plus 30 END variants and `manifest.json`) |
| Projection | True 2:1 orthographic isometric (30°, map turned 45°), native 4× zoom 1, upper-left sun, the same for both runs |
| Specification | `docs/v11-bridge-production-spec.md` (canvases, origins, layers, joins) |
| Code | `src/tpack.js`: `tpackV11BridgeFor`, `tpackV11BridgeLoad`, `tpackV11Bridge`, `tpackV11BridgeSeq`; drawing in `src/ui.js` (`under` before the units, the near parapet's strips in the drawing list); the old baked bridge and abutments are left out of the ground (`src/art.js`, mapExtra `v11bridge`) |
| Same artwork | PC and mobile |

## Supported bridges

- **Straight runs:** along x (down-right on screen) or along y (down-left). Diagonal bridges keep the old procedural ones.
- **Length:** any whole number of cells from **2** up.
  - The modules are START, then the middles alternating MID and MID-P (variants 1 and 2), then END. MID-P puts a pier every
    2 cells.
  - Materials repeat every 4 cells, so modules join exactly at any length.
  - The END is chosen to match: `end` for 5, 9, 13 … cells, `end-p36` for 2, 6, 10 …, `end-p60` for 3, 7 …, `end-p84` for
    4, 8 ….
  - The variant sheet is fetched only when a bridge on the map needs it.
- **Width:** three cells, so `w` 81.6 (3 × 24 + 0.4 × 24).
  - This is the width the map layout code gives a 3-cell-wide bridge.
  - Bridges of other widths keep the old picture (the guard is in `tpackV11Bridge`).
- **Not supported yet:** destructible spans (maps with `breakable`). The broken-span art of the production spec's pack B has
  not been made. Do not set the flag on a breakable map.

## Using it on a map

1. Lay the bridge out as usual: bridge cells (terrain 5) in a straight run of whole cells, three cells wide.
2. In the map's `MAPS` entry (`src/maps.js`) add `bridgeV11: true`. HD must be on: the flag is meant for HD maps and the
   modules are drawn for it.
3. Rebake the map's ground (`node tools/bake-ground.js <repo> --only <map>`). The flag is in the ground's key: the old bridge
   and abutment decals are left out of the ground.
4. If the map has rocks or trees placed near the bridge, the Phase 3 rule that keeps rocks off the deck and approaches
   applies wherever the V9 rocks are used. Check both entrances at zoom 2 and 3.5.
5. Check the map with `node tools/sim/map-check.js <repo> <map>`. Look at both entrances and a unit crossing at zoom 1, 2 and
   3.5.

**Rollback addresses:**

| Address | Gives |
|---|---|
| `?v11bridge4=0` | revision 3 |
| `?v11bridge3=0` | revision 2 |
| `?v11bridge2=0` | revision 1 |
| `?v11bridge=0` | the old bridge |

## How it draws

- **Assembly:** once per bridge, at battle start, cached for the battle and rebuilt after loading a save.
- **`under`:** shadow, supports, deck and far parapet, drawn under the units at the bridge's depth.
- **The near parapet:** strips 6 world units long, each sorted into the drawing list a cell past its far end. Units on the deck
  pass behind it; units and trees in front of the bridge pass in front.
- **Cost (Copper Bluffs, 9 cells):**
  - about 1 MB of pictures
  - one sheet of 5.3 MB decoded, 333 KB download
  - the same draw calls and texture counts as revision 3

## Changing the bridge type

A genuinely different bridge (a timber bridge, a steel truss, a different width, a destructible span) needs:
- new geometry in a copy of `tools/blender/bridge-v11r4.py`
- a render with the same canvases and origins, or a new canvas table if the width changes
- packing with `tools/pics/pack-bridge-v11.py <dir> <repo> <name>`

The rest of the pipeline is unchanged.

**Dedicated material textures:** `docs/v11-bridge-material-texture-spec.md` holds the specification. It is kept for the
shared environmental material library to come; the current bridge does not use it.
