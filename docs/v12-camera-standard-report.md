# V12 Phase 1B: camera standardization (30°), comparison report

2026-12-02. Review images: `reviews/v12/phase1b-camera/`, with previews under 700 KB in its `review-preview/`.
- **No vehicle asset replaced:** no approved artwork, sheet or vehicle branch was changed.
- **How the renders were made:**
  - From a detached local copy of `claude/ra2` at `dc653b1`, removed after use. Nothing was committed there.
  - With the vehicle branch's own scripts unchanged: `tools/blender/mtank.py` (Medium Tank Revision 7) and
    `tools/blender/htank_hd.py` (Heavy Tank Revision 2), through `tools/blender/rh_vehicle.py`.
  - The only change is the template's camera-elevation setting (`MT_ELEV=30`; the approved renders use its default, 33.4).

## Method

- **Same models and materials:**
  - The same models, materials and look (R7).
  - The same light rig, which is fixed relative to the camera, so the light comes from the upper left at both angles.
  - The same team colours, shadow layer and canvas (56 game px, R 4).
- **Eight directions at each angle**, the `preview` mode. About 5 minutes a run.
- **Reproducibility check:** the 33.4° re-render of the Heavy Tank matches the approved reference renders on `claude/ra2`
  (`tools/blender/reference/htank/rev2/r4/`) to a mean of 0.02 / 255. The only differences are isolated sampling-noise
  pixels. **The comparison is against the approved artwork, not a variant.**

## Findings

| Check | Result |
|---|---|
| Geometry, materials, colours, weapon proportions | Unchanged by construction (one model, one script). The views differ only by the camera's elevation |
| Lighting direction | Upper left at both angles (the rig turns with the camera); shading reads the same |
| Picture size (visible box, game px, 8 directions) | **Width identical** (Medium Tank 0%; Heavy Tank ±0.8%: one row of edge pixels). **Height 2–4% less on average** (Medium Tank −1.9%, Heavy Tank −3.9%; at most −6% facing north-west): 30° looks a little more from the side, so the deck and turret roof are slightly shorter on screen and the hull sides a little taller |
| Gameplay footprint | Unchanged: collision, pathfinding and the simulation use data.js sizes in world units. On screen the ground under the tank is flattened by the same camera (0.5 instead of 0.55 a world unit in depth), so a tank covers the same cells and reads at the same size **relative to the map**. Against today's 33.4° terrain on `ra2` it would be about 4% shorter in depth, but every map moves to 30° together |
| Ground contact and anchor | The picture's centre is the unit's ground position at both angles (the camera looks through the model's root). The lowest visible point sits 0.25–0.75 game px nearer the centre at 30° (the ground plane flatter on screen), as the terrain's own cells do. `canvas_check.py`: no clipping at 30° (border alpha 0), free margins unchanged (Medium Tank 3.0, Heavy Tank 5.8 game px) |
| Turret pivot, muzzle, recoil | Stored in the production manifests in **world units**, for example the Medium Tank turret `off` −1, `zc` 5, muzzle `len` 23, `lift` 3.225, and the game projects them with its own camera. Projected at 30° onto the 30° renders, the muzzle points land on the gun tips in every direction, both of the Heavy Tank's twin guns included (`05-muzzle-check-33.4-vs-30`), as they do at 33.4°. Recoil is a movement along the gun in world units: same |
| Hull, turret and gun alignment | Production renders the hull, turret and gun as separate layers from one rig, so their relation holds at any camera. The whole-tank previews show no change in fit. The layered production check (`verify_layers.py`) runs when production is re-rendered |
| Shadows | The shadow layer (sun fixed to the camera, compact contact shadow) renders at 30° without clipping, falling the same way |
| Texture memory | About the same: trimmed frames at R 4, 32 facings × 5 layers: Medium Tank 6.5 → 6.4 MB, Heavy Tank 6.1 MB |

**Against Copper Bluffs and the bridge** (`04-copper-bluffs-bridge-zoom2…`, `…zoom35…`):
- The renders are composited onto the game's own screenshots of Copper Bluffs, at zoom 2 and 3.5, at their world positions.
- The scale is the game's: 4 render px a game px, scaled by the zoom.
- The shadow is drawn at the game's 0.8 strength.
- **These are composites, not the engine.** The game cannot yet draw the HD vehicles on this branch: the two systems meet at
  integration. The near-parapet occlusion and the game's lighting pass on units are therefore not shown.
- **What they show:**
  - At 30° the tanks sit flat on the 30° deck and ground. Their hull edges run parallel to the bridge's edges and the road.
  - At 33.4° the same tanks look tipped slightly toward the viewer against the 30° ground, with more roof showing and edges a
    little steeper than the deck's. It is subtle at zoom 2 and visible at 3.5.

## Conclusion

The two approved tanks re-render at 30° from their existing models without redesign:
- same geometry, materials, light, colours and weapons
- the same anchors, muzzles and recoil, with no data change
- no clipping
- the same memory
- the same size relative to the map

**Recommendation: approve 30° as the camera standard.** Then at integration:
- re-render every HD vehicle's `production` at 30°: one constant in `rh_vehicle.py`, about 30–40 min each
- update the vehicle preview tools that still hard-code 33.4 (`tools/blender/preview/vehicle_compose.py`, `parts_render.py`,
  sheet captions)
- make new regression baselines

The approved 33.4° sheets stay in history.

## Files

| File | Content |
|---|---|
| `mtank-01-native4x-33.4-vs-30` | Medium Tank Revision 7, eight directions, native 4×, 33.4° above 30° |
| `mtank-02-zoom2-33.4-vs-30` | The same at normal gameplay scale (zoom 2: 2 px a game px) |
| `mtank-03-zoom35-33.4-vs-30` | At maximum zoom on a DPR-2 phone (zoom 3.5: 7 px a game px) |
| `htank_hd-01/02/03-…` | The same three for the Heavy Tank Revision 2 |
| `04-copper-bluffs-bridge-zoom2-33.4-vs-30`, `…zoom35…` | Both tanks composited on Copper Bluffs and the HD bridge |
| `05-muzzle-check-33.4-vs-30` | The manifests' muzzle points projected at each angle onto the renders |
| `measurements.json` | Visible box per direction and angle (width, height, extent below the anchor; game px) |
| `muzzle-points.json` | The projected muzzle points |
| `renders/<vehicle>-<angle>/` | The raw renders (each direction and its shadow layer, and the concept view) |
