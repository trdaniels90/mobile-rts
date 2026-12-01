# Red Horizon V11 bridge revision 4, Gate 2B: material and geometry polish (review)

Copper Bluffs, branch `claude/ra2-models`, 2026-12-01. **Not integrated:** the game still draws revision 3, untouched.
Nothing has been released, deployed or merged. Review images are in `reviews/v11/bridge-rev4-gate2b-polish/`.

## Backups

- **The Gate 2 model:**
  - its script is kept as `tools/blender/bridge-v11r4-gate2.py`
  - its 60 module PNGs stay in `maps/designs/sheets/bridge-v11-rev4-blender/`
- **The Gate 2B model:**
  - its script is `tools/blender/bridge-v11r4.py` (same structure, camera, canvases and origins)
  - its 60 module PNGs are in `maps/designs/sheets/bridge-v11-rev4b-blender/`
- **Revision 3** (in the game) is backed up in `backup/v11-phase4c-2026-12-01/`.

## What changed (all in the Blender script)

**Concrete:**
- Darker, aged, warm-neutral grey:
  - parapet faces about (118, 115, 108)
  - caps (150, 146, 137)
  - fascia (112, 109, 102)
  - ledge (84, 82, 77)
  - piers (116, 113, 106)
- Weathering is broad and irregular, at a scale that survives being shrunk to gameplay zoom. The fine grain is turned down to a
  quarter (no speckle).
- Stains and grime:
  - vertical water stains: varying fast across a face, slowly down it
  - dark grime in the block joints and along the parapet bases
  - grime low on faces under the deck
- Moss and damp:
  - restrained moss in damp, recessed places only (joints, bases, the water line)
  - dark damp bands at the piers' and abutments' water line

**Parapets:**
- Each block is distinct: 12 long, with a 0.6 joint over a dark backing, so the joints read as deep recesses.
- A plinth course at the foot and a lighter cap, each 0.25 to 0.3 proud on the road side only. The outside stays on the
  footprint (81.6 wide).
- The roadway between the parapets narrows from 76.8 to 76.3 at the plinth and 76.2 under the caps. Units keep to the bridge's
  cells (±36 from the centre line), so they stay at least 2 units clear of the walls.
- Edge damage: two small notches knocked out of each cap's top edges and one in a block's vertical corner (Boolean cuts).
  They are placed by a deterministic random repeating with the 96-unit module cycle, so joins stay exact.

**Asphalt:**
- Wider tonal range (about 38 to 74), with lighter wheel paths broken up by wear.
- Repaired patches: rectangles on a 16 × 12 grid, about 1 cell in 9, darker with a sealed rim.
- Moderately stronger warped cracks in about half the deck (Gate 2: thinner, in about 40%).
- Brown-grey dirt along the parapet bases.
- The faded broken centre line is unchanged.

**Structure:**
- The ledge beam is set further in (1.6 behind the fascia face, was 0.8) and is darker, so a shadowed recess separates fascia
  from ledge.
- The fill light is lower (0.9 → 0.55) and the sky a little lower (0.95 → 0.8), so recesses keep more shadow.
- Bridge height, pier height and the water line (z −8) are unchanged.

**Approach slabs:**
- Same size and place.
- Added broad discoloration, darker worn edges along the sides, and sparse cracks.
- The outer 5 units still fade, ragged, into the dirt road.

**Unchanged:**
- native 4×, the orthographic 2:1 camera, the upper-left sun for both runs, the five layers
- every canvas size, origin and deck corner (checked again to 0.1 px)
- one set of artwork for PC and mobile

There is no double shading: the shadow is still its own layer, drawn first under the supports (as for revision 3), and the
fill light casts no shadows.

## Measurements

| Item | Gate 2 | Gate 2B |
|---|---|---|
| Module joins (deck brightness step at the 8 joins, 4×) | X 1.9–4.3, Y 1.7–3.2 | **X 1.7–3.1, Y 2.1–3.1** (the deck's own variation a few pixels away: 1.5–4.0) |
| Packed sheet (per run) | 1024 × 1293, 5.3 MB decoded, 303 KB WebP | 1024 × 1291, 5.3 MB decoded, 303 KB (X) and 300 KB (Y) WebP |
| Revision 3 (in the game now), for scale | 1024 × 971, 4.0 MB decoded, 63 KB | |
| Assembled bridge pictures (CPU, once) | 0.98 MB | 0.98 MB |
| Desktop 1536 × 1024, zoom 1 / 2 / 3.5: own textures | 52 / 41 / 41 | 52 / 41 / 41 |
| Desktop zoom 1 / 2 / 3.5: quads | 2209 / 642 / 781 | the same |
| Desktop zoom 1 / 2 / 3.5: draw calls | 704 / 185 / 142 | the same |
| Phone 844 × 390 DPR 2 (emulated), zoom 2 / 1: framebuffers | 16 MB | 16 MB |
| Phone, zoom 2 / 1: atlas | 36 MB, 1 page | the same |
| Phone, zoom 2 / 1: own textures | 10.2 / 23 MB (3 / 9 textures) | the same |
| Phone, zoom 2 / 1: draw calls | 28 / 48 | the same; also the same as revision 3 |

- The polish changed only pixels, not sizes: memory, texture counts and draw calls are identical to Gate 2 and revision 3. The
  bridge is one picture under the units plus 40 small parapet strips in the sprite atlas.
- Only the download (about 300 KB per run) and the decoded sheet (+1.3 MB against revision 3) differ from revision 3.
- **Not measured on a device.**

## Review images (`reviews/v11/bridge-rev4-gate2b-polish/`)

| File | Deliverable |
|---|---|
| `A-gate2-gate2b-concept-reference.png` | A: Gate 2, Gate 2B, the approved concept; also revision 3 (in the game), the original target, Gate 2B with units |
| `B-isolated-both-runs-4x.png` | B: both runs in isolation at native 4×, rendered whole and assembled from the module PNGs |
| `C-closeup-{asphalt,parapet,fascia,pier,approach}-{x,y}.png`, `C-closeups-12x-sheet.png` | C: close-ups at 12 px a view pixel |
| `D-ingame-zoom-1-2-3.5.png` | D: revision 3, Gate 2 and Gate 2B in the engine at zoom 1, 2, 3.5, and both entrances |
| `E-units-crossing.png` | E: tanks, infantry and vehicles crossing both ways at zoom 1, 2, 3.5 |
| `F-joins-native-4x.png` | F: all module joins at native 4× in the engine |
| `screenshots/gate2b-*.png` | Raw engine screenshots |
| `blender-renders/review-*.png` | Raw Blender renders (transparent) |

The engine images come from a private scratch copy of the game that loads these PNGs in place of revision 3's. No code in the
repository loads them.

## Remaining differences from the approved concept (judged at gameplay zoom 2)

1. **Overall contrast.** The concept's bridge is darker and higher in contrast, with near-black recesses and bright,
   sun-struck caps. Gate 2B is closer but still flatter at zoom 2: the game's own light pass and the shrink to a quarter even
   out its weathering.
2. **Parapet mass.** The concept's parapets look about twice as thick. Here they stay 2.4 thick, the plinth and cap only
   0.25–0.3 proud on the road side, to keep the footprint and roadway as required. At zoom 2 they read as a row of blocks, but
   lighter in weight than the concept's.
3. **Weathering visibility.** Stains, joint grime and edge damage show clearly at zoom 3.5 and in the close-ups; at zoom 2 they
   read mainly as tonal variation and dark joints. The concept shows them more boldly at its own, larger scale (the concept
   sheet is drawn at about zoom 3–4).
4. **Asphalt.** The patches and cracks read at zoom 2. The concept's asphalt has more ochre dirt and a rougher, darker texture.
5. **Piers.** They are the requested lower height. They read as short, pale stepped blocks. The concept's are taller and darker
   at the water line.

**Options if you want it closer before integration:**
- raise contrast (darker joints and recesses, brighter caps)
- add bolder stains
- let the parapets grow about 0.5 outward (it would change the footprint slightly; it needs your approval)
- add more road dirt

Each is a script change and a re-render (about 32 minutes).
