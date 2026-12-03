# Allied War Factory: Gate 1 brief (concept)

2026-12-03, under `docs/building-art-template.md` (locked). Gate 1 is the concept and its measurements only: **no Blender
modelling until the owner approves this brief and a concept.**

## 1. What stays

| | |
|---|---|
| Footprint | **3 × 2 cells** (`data.js` `factory`: 72 × 48 world px). Collision, building placement and pathing unchanged |
| Exit | Vehicles leave from inside the plot at world (36, 40) from its corner, the middle of the front (south) edge, heading south (world.js `spawnUnit`); on screen, out of the lower-right face toward the viewer. The door goes there |
| Gameplay | Cost, health, power, production: unchanged |
| Faction | Allied; team colour through a mask (the vehicles' method) |

## 2. Today's picture against the target

Measured with `tools/blender/preview/building_stats.js` (V13 method):

| | Today (painted, the terrain branch's) | Target |
|---|---|---|
| Drawn width / the plot's screen width (84.9 game px) | 132.6 game px = **1.56×** (fitted to a 3 × 3 plot) | ≤ 1.15× (≤ 97.6 game px): the slab on the plot, only stacks or a crane past it |
| Luminance | 39.6 | **33–35** |
| Contrast | 25.6 | **19–22** |
| Saturation | 28.0 | **24–28** |
| Materials | clean bright silver panels, flat blue, oversized arrows and stacks | weathered steel and concrete as the Construction Yard: grime at the doors and pad, rust at seams, soot round the stacks; blue as trim and a roundel only |

Reference images:
- `reviews/v13/phase1-proportions/12-cy-benchmark-vs-factory-barracks.png`: today against the benchmark
- `11-building-proportion-chart.png`: both factions' proportions
- `01-exit-original-v13-alt.png`: vehicles leaving today's door at 100, 115 and 120%

## 3. Proportions against the approved V13 battlefield (vehicles 115%, infantry 85%)

| Element | Size (game px, world units of the model) |
|---|---|
| Door clear opening | **≥ 30.4 wide** (the Mammoth's 25.3 at 115% + 20%). Suggested 32 (1.33 cells), centred on the exit at x 36 |
| Door height | the tallest vehicle out of it (the Mammoth's guns and pods) plus 20%; to be measured on the approved Mammoth model at Gate 2 |
| A soldier | 12.7 high: railings, stairs, doors for people at about 1.3 soldier heights; windows and storeys read against it |
| The Medium Tank | 31.4 long at 115%: the bay, the apron and any vehicle on the pad read against it |
| Total height | about the Construction Yard's main hall's (not its tower), so the factory reads as large but below the yard |

## 4. Concept directions for the owner to choose from (no images yet)

1. **Assembly hall:**
   - a long low steel hall along the 3-cell side, with a sawtooth roof
   - one wide armoured door on the front face, a concrete apron
   - a small gantry crane over the roof
2. **Twin-bay depot:**
   - two shallower bays under one roof, only one a working door (the exit)
   - the other a closed service bay with stacked crates
   - stacks at the back
3. **Hangar:**
   - an arched roof as the Construction Yard's hangar, echoing the benchmark
   - a deep door, side annexes on the 2-cell sides

Each keeps the slab on the plot and the measurements above. The owner may also supply a concept picture of their own, as for
earlier buildings; it is used as a reference only.

## 5. Gate 1 deliverable on approval of a direction

- one concept sheet: the chosen direction drawn over the 3 × 2 plot at the game camera
- the Construction Yard and an Allied Medium Tank and soldier at the same scale
- the door measured, the colour and material plan with target figures

Then the stop for approval before Gate 2 (the Blender model).
