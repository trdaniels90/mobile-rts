# Red Horizon V11 bridge revision 4, Gate 2: the Blender model (review)

Copper Bluffs, branch `claude/ra2-models`, 2026-12-01. **Not integrated into the game:** the game still draws revision 3
(Phase 4C), unchanged. Nothing has been released, deployed or merged. Revision 3 is backed up in `backup/v11-phase4c-2026-12-01/`,
and its artwork stays in `pics/bridge-v11r3-*`.

## What was made

- **The model:** an original 3D model of the bridge built in Blender 5.3, by script: `tools/blender/bridge-v11r4.py`.
  - Blender's Python module runs headless (`pip install bpy`) and renders with Cycles on the CPU.
  - Everything is modelled and textured procedurally from the approved Gate 1 concept. No outside textures or models.
- **Output:** the 60 module PNGs of the modular system, in `maps/designs/sheets/bridge-v11-rev4-blender/`:
  - 2 runs × 6 modules × 5 layers
  - with `manifest.json`
- They are not packed into the game's `pics/`.

### Model (game world units; 24 = one cell)

| Part | Built as |
|---|---|
| Deck | Asphalt slab, 76.8 wide between the parapets, on the ground plane (z 0), as now |
| Edge beam (fascia) | Concrete, 3.2 deep on both sides, with a ledge beam set in below it (structural depth) |
| Parapets | Solid concrete blocks, 12 long with joints, 2.4 thick, 5.2 high, with a lighter 0.9 cap; square end posts at the slabs |
| Piers | 3 wall piers under the MID-P modules (every 2 cells), with a cap beam, standing just proud of the deck on both sides so their ends catch the light, and a footing at the water line |
| Abutments | A concrete wall under each end of the deck |
| Approach slabs | Pale worn concrete, 12 long, with joints and road dirt. The outer 5 units fade to transparent, ragged, into the dirt road |
| Water | z −8 (revision 3: −10). The piers show a little less than in the concept, as you asked |

### Materials

- **Concrete:** cooler grey than the concept, about (138, 141, 146) on the parapets and (122, 125, 130) on the beams, with
  blotches, fine grain, water streaks, grime low on faces, and faint moss.
- **Asphalt:**
  - Dark weathered grey, with lighter wheel paths, grime along the curbs, sealed patches, and sparse cracks. The cracks are
    thinner and masked to about 80% of the concept's.
  - The centre line is faded ochre dashes, 12 on and 12 off, worn through in places.
- **World-space materials:** every material is in world space and repeats exactly every 96 units (4 cells), the length of
  the module sequence's repeat (START, MID1, MIDP1, MID2, MIDP2, MID1, ...). Each module therefore joins its neighbours
  wherever it is placed, at any bridge length.

### Rendering (the existing specification, unchanged)

- **Camera:** orthographic, 30° above the ground, the map turned 45° (true 2:1), at 4 px a view pixel (native 4×).
  - Each module is rendered at its fixed canvas with its origin on the specified pixel.
  - Checked: the X-run MID deck corners land at (239.4, 22.3), (8.6, 137.7), (307.3, 56.2), (76.5, 171.6), and the
    Y-run's at its table values, to 0.1 px.
- **Light:** one sun from the screen's upper left for both runs, with soft sky light and a shadowless fill from the viewer's
  side, so faces turned from the sun stay a readable grey.
- **Layers:**
  - Each layer is rendered with only its parts visible to the camera; the whole bridge still casts its shadows.
  - The shadow layer is Cycles' shadow catcher at the water line, under each module's own stretch, with darkness capped at
    55%.
  - Parapets, deck, supports and shadow keep the five-layer system and its drawing order. The shadow is drawn before the
    supports, as for revision 3, so the piers' lit faces are not darkened.
- **Same artwork everywhere:** one set of PNGs for PC and mobile.

### Checks

| Check | Result |
|---|---|
| Canvases and origins | All 60 exact (350 × 240 or 316 × 222; origins as the tables) |
| Joins (deck brightness step at the 8 joins, 4×) | X-run 1.9–4.3, Y-run 1.7–3.2 levels. That is at the level of the deck's own variation a few pixels away (1.1–4.5) and the render's remaining noise; no visible seam in game at native 4× (`v11r4-joins-native.png`) |
| Lighting, both runs | One sun, upper left. Faces turned toward it are lit in both runs. The Y-run's far parapet inner face looks down-right, away from the sun, so it is darker (median 93) than the X-run's (124), which looks down-left. That is how the one light falls, not a mismatch between two paintings |
| Centre line | Mean (174, 153, 93): faded |
| Shadow | At most 52% (132 of 255). It falls mostly under the deck; there is a thin band past each side |
| Collision, pathfinding, width, crossing | Untouched: no game code changed |
| Memory (preview build only) | The same as revision 3 in the engine (own textures, quads and draw calls identical at zoom 1, 2 and 3.5). The packed sheet would be 1024 × 1293 (5.3 MB decoded, 300 KB download), against revision 3's 4.0 MB and 63 KB |

**Gameplay previews:**
- Made in a private scratch copy of the game (outside the repository) that loads these PNGs in place of revision 3's.
  Nothing in the game itself loads them.
- They show the model under the game's own lighting, at zoom 1, 2 and 3.5, at both entrances, and with units crossing.

## Against the concept: what is the same, and what is not

**Matches:**
- the low bridge, dark weathered asphalt with a faded broken centre line
- block parapets with lighter caps
- the visible fascia and beams
- three visible piers with footings
- pale approach slabs fading into the dirt roads
- cooler grey concrete
- upper-left light, consistent across both runs

**Differs:**
- **Less weathering:** the concept's concrete is a heavily painted texture (dark stains, chipped edges, moss in the joints).
  The model's procedural concrete is cleaner and lighter, especially on the parapets at zoom 2.
- **Parapet proportions:** the concept's are chunkier, nearly twice as thick, with deep joints. The model keeps the spec's
  2.4 thickness inside the 81.6 width, so the roadway stays 76.8.
- **Piers:** in the concept they are taller and darker at the water line. Here they are shorter, as asked, and so smaller.
- **Asphalt:** plainer than the concept's at zoom 3.5 (fewer patches and less colour variation).

**If you want the model closer to the concept before integration, I can:**
- thicken the parapets to about 3.5, keeping the outside width
- add darker grime in the block joints and along the parapet bases
- add edge chipping
- darken the concrete one step

Each is a change to the script and a re-render (about 26 minutes).

## Review files

| File | Content |
|---|---|
| `v11r4-compare.png` | Revision 3 (in game), the approved concept, the Blender model (in the engine, preview), the original reference |
| `v11r4-assembled-xy.png` | The model in both runs: rendered whole, and put together from its 9 module PNGs × 5 layers |
| `v11r4-closeups.png` | Asphalt, parapets, piers and approaches, both runs, at 12 px a view pixel |
| `v11r4-gameplay-zooms.png` | Revision 3 against the model at zoom 1, 2 and 3.5, and both entrances at 3.5 |
| `v11r4-crossing-preview.png` | Units crossing both ways (zoom 2) and against the near parapet (zoom 3.5) |
| `v11r4-joins-native.png` | The model in the engine at native 4×: all module joins |

**To re-render:**
```
pip install bpy pillow
python tools/blender/bridge-v11r4.py <out dir> 128 review
python tools/pics/pack-bridge-v11.py <out dir> <repo> bridge-v11r4
```
The packing step is only for integration, after approval.
