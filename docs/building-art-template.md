# Red Horizon building art and rendering standard

Draft for approval (V13 Phase 1, 2026-12-03). The companion of `docs/vehicle-art-template.md`: the same production philosophy
(original Blender models, native 4× pre-rendered artwork, gated approvals, regression checks), applied to structures.
**Benchmark:** the Allied Construction Yard. **No building is remodelled until this standard is approved.**

Proportion chart: `reviews/v13/phase1-proportions/09-building-proportion-chart.png` (both factions, every structure).

## 1. Visual standard

Every building matches the Allied Construction Yard's graphical identity:
- **Original designs only:** pre-rendered 3D art in the spirit of classic Red Alert 2 at modern HD fidelity. No EA or Westwood
  assets; concept pictures (including the owner's) are references, never cut into the game.
- **Realistic industrial materials with natural weathering:**
  - concrete with stains and patching
  - steel with grime, rust at seams and runs below fittings, scuffed paint
  - rooftops with soot near stacks
  - dirt at the base where vehicles and people move
  - weathering follows how the building is used: heavier at doors, pads and stacks
- **Restrained faction colours:**
  - the side's colour on panels, stripes, roundels, flags and trims
  - never as a dominant roof or wall colour
  - Allied blue and Soviet red as accents on neutral industrial materials
- **Consistent architectural detail scale:**
  - doors, railings, stairs, windows, crates and barrels are sized for the soldiers and vehicles that use them
  - a door fits the vehicles that leave by it
  - nothing oversized for effect: no huge arrows, vents or doors
- **Silhouettes that read at gameplay zoom:** strong, simple forms first, fine detail second.
- **One light for everything:** consistent upper-left lighting (the vehicles' world-fixed rig); dark, grounded contact
  shadows; cast shadows falling the same way as the units'.
- **Avoid:**
  - clean, untextured or plastic-looking surfaces
  - flat poster colours
  - bright silver everywhere
  - cartoon proportions
  - heavy outlines
  - excessive saturation

## 2. Material calibration (guidance ranges)

The same measurement as the V13 assessment: the building's HD picture as the game draws it, over its opaque pixels, on a 0–100
scale.
- **Luminance:** Rec. 709 weights.
- **Contrast:** the standard deviation of luminance.
- **Saturation:** (max − min) / max, averaged.

These ranges are artistic guidance for comparable Allied industrial buildings, not rigid limits for every building (a radar
dome or a power plant's glow may fall outside).

| | Luminance | Contrast | Saturation |
|---|---|---|---|
| Allied industrial buildings | 30–37 | 18–23 | 24–30 |
| The benchmark: Allied Construction Yard (measured) | 33.4 | 19.6 | 27.9 |
| Allied War Factory target | 33–35 | 19–22 | 24–28 |
| Allied Barracks target | in range | in range | 26–29 |
| Soviet buildings | ranges to be set from a Soviet benchmark once it is chosen; today's Soviet voxel buildings measure 23–40 / 11–25 / 16–41 | | |

The tool: `node <scratch>/bstats2.js <url> <out>`, to be moved into `tools/blender/preview/building_stats.js` with the first
building production. It prints every structure's plot, drawn size and the three figures.

## 3. Technical rendering standard

| | Standard |
|---|---|
| Masters | Native 4× HD (R 4 px a game px); one view (buildings do not turn) |
| Camera | 30° elevation, world turned 45°, true 2:1 orthographic, the vehicles' camera (`rh_vehicle.py` `ELEV`), fixed for every building |
| Light | The vehicles' world-fixed rig: key light from the upper left, the same fill and rim; same exposure and colour management |
| Footprint | The building's ground slab is its plot exactly: `data.js` `w × h` cells, 1 Blender unit = 1 game px (24 per cell), laid on the plot's diamond. **The slab never overhangs the plot**; upper parts (towers, cranes, stacks, roofs) may lean past it only where the shape demands, and the picture's width stays within about 1.15× the plot's screen width |
| Layers | Base (the static building); moving parts as their own layers (crane jib, radar dish, factory door, flag), each with its pivot; lights and glows separate (art.js draws them lit at night); the ground slab's contact shadow in the base |
| Shadows | Cast shadow as its own layer (alpha = darkness), drawn on the ground like the vehicles' |
| Team colour and light | A team-colour mask and a lighting map (gl.js normal-map encoding) per layer, same layout as the colour; masters in the faction's source colour (`native`) |
| States | **Construction** (the build-up: frames or a reveal mask, as the game's `buildT` grows); **production** (doors opening, lights, the crane working: each a layer animated by the game); **damage**: stages 1–3 as `dmgStage` (soot, broken parts, fires as effects, not baked flames); **destruction**: rubble on the plot and a burnt shell for the falling animation (`fallDown`) |
| Build menu | The cameo rendered from the approved model at the build menu's view, as the vehicles' `cameo --hi`, in the same frame and light for every building |
| Packing | Trimmed frames on a one-game-px grid with whole-pixel offsets (pack.py's method); levels 4, 2 and 1 made offline (phones draw level 2) |
| Fallback | The voxel structure (models.js / lookstructs.js) whenever the sheets are not loaded, and with the 2D renderer |

## 4. Proportions

- Measured against the vehicles and infantry at identical world scale (the chart):
  - Medium Tank 27.3 game px long (31.4 at the V13 candidate's 115%)
  - a soldier about 15 high (12.7 at the candidate's 85%)
- **Doors:**
  - a War Factory or Service Depot door is at least the widest vehicle it releases (the Mammoth, 36 game px at 100%), plus a
    margin
  - barracks doors are sized for a soldier: about 1.3 soldier heights
- **Storeys** read as storeys: a soldier is about a third of a floor's height.
- **Today's painted Allied buildings overhang their plots:** Construction Yard 1.36×, War Factory 1.56×, Barracks 1.30× (the
  1.3× `PIC_GROW` and pictures fitted to other plots). The voxel buildings fit at 1.01×. New buildings follow the footprint
  rule above. The Construction Yard benchmark sets the look, not the overhang.

## 5. Direction for the first two buildings (after approval)

**Allied War Factory** (3 × 2 plot, kept):
- Correct the overhang: the slab on the 3 × 2 plot, the picture within about 1.15× the plot's width.
- Fewer bright silver surfaces: weathered steel and concrete as the Construction Yard's.
- Smaller architectural details: doors, vents, arrows and stacks at the scale of the units.
- The doors sized for the vehicles that leave by them.
- Target: luminance 33–35, contrast 19–22, saturation 24–28.

**Allied Barracks** (2 × 2):
- Saturation toward 26–29.
- Much less dominant blue roof: blue as trim and roundels.
- Industrial materials as the Construction Yard's.
- Infantry as the architectural scale reference (doors, stairs, sandbags).

## 6. PC and mobile performance budgets

| Item | Budget per building type and faction |
|---|---|
| Download (WebP, all layers and states) | ≤ 1.5 MB for a 3 × 3 building; ≤ 0.8 MB for 2 × 2 |
| GPU memory, drawn at level 4 (computers) | ≤ 6 MB with masks and lighting maps |
| GPU memory, drawn at level 2 (phones) | ≤ 1.5 MB |
| Decoding | Decoded once, off the battle's first frames (the sheets load with the battle, as the vehicles') |

A full base of both factions must keep the phone within today's atlas cap (2 pages) and the device test's memory figures.

## 7. Production workflow: four approval gates (as the vehicles')

| Gate | Delivered |
|---|---|
| 1. Concept | Assessment of the concept, sizes from the chart and the footprint, the materials planned |
| 2. Model | The Blender model (`tools/blender/<building>.py`, the shared module), previews at the game camera, beside the Construction Yard and the units at identical scale, with the calibration figures |
| 3. States | Construction, production, damage stages and destruction, the cameo |
| 4. Production and integration | Packed sheets, integration behind a switch (the voxel and painted buildings stay the fallback), the checks below, PC and iPhone in-game sheets |

Each gate ends with a stop for the owner's approval. Revisions show only what changed, against the previous revision.

## 8. Regression testing

For each building, at Gate 4 and after any shared change:
- the calibration figures (section 2)
- footprint alignment: the slab's corners against the plot's, at most 1 game px off
- clipping and pivot checks: no layer with pixels on its border; whole-pixel offsets
- team colours: every side's colours through the mask, nothing outside it
- in game, PC and iPhone (no errors):
  - construction, production with a unit leaving, damage, destruction
- the approved vehicles' and buildings' regression baselines unchanged
