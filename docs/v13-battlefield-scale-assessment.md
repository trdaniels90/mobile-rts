# V13 battlefield scale and camera zoom: assessment (no implementation)

2026-12-02, on `claude/ra2-terrain-integration`. **Assessment only.** Nothing permanent was changed:
- gameplay dimensions, collision, building footprints, pathfinding, approved models, default zoom and zoom limits are as
  released
- the comparisons use four new switches (`?v13veh=`, `?v13inf=`, `?v13trackA=`, `?v13trackW=`), all 1 by default

Review images: `reviews/v12/phase2b-validation/` (`01-` to `16-`, previews in `review-preview/`).

## 1. The owner's findings (physical iPhone, unified build)

| Finding | Confirmed by measurement here |
|---|---|
| The Construction Yard looks excellent: the building benchmark | Its picture is muted and weathered: luminance 33, contrast 20, saturation 28 (`15-`) |
| The War Factory stands out: materials, brightness, saturation | Yes (section 4) |
| Other buildings need a consistent standard | Yes: three styles side by side (section 4) |
| Vehicles look somewhat undersized against buildings and terrain | Partly: the vehicles are about the size RA2 gives a tank against its cell, but our painted buildings are drawn 1.3× their plot (section 2) |
| Infantry look large against vehicles | Partly: the "Enhanced" unit visibility (released 2026-12-01, the default) draws soldiers 15% larger and brightens their team colours (section 3) |
| Tread marks too dark and prominent | Yes: up to 72% opacity in near-black, 2.2 px wide (section 5) |

## 2. Sizes today (game px; one cell is 33.9 wide and 17.0 high on screen at zoom 1)

| Item | Size | Against a cell's width |
|---|---|---|
| Ranger | 19.0 (mean over 32 facings) | 0.56 |
| Light Tank | 22.6 | 0.67 |
| Allied APC / Soviet APC | 24.9 / 25.1 | 0.73 / 0.74 |
| Ore Truck | 26.5 | 0.78 |
| Medium Tank | 27.3 | 0.80 |
| Heavy Tank | 28.6 | 0.84 |
| Mammoth | 35.9 | 1.06 |
| Soldier (baked) | about 12.5 wide × 13 high; drawn 1.15× ("Enhanced"): about 15 high | 0.44 (height) |
| Construction Yard, Allied (painted, 3 × 3 plot) | 138.8 × 112.5 | 4.1 |
| War Factory, Allied (painted, 3 × 2 plot) | 132.6 × 89.7 | 3.9 |
| Barracks, Allied (painted, 2 × 2) | 88.4 × 62.7 | 2.6 |
| Power Plant, Refinery (Allied voxel) | 68.5, 85.5 wide | 2.0, 2.5 |
| Soviet CY, War Factory (voxel) | 102.5, 85.5 wide | 3.0, 2.5 |
| Bridge deck (Copper Bluffs) | 3 cells wide | 3 |

**RA2's general proportions, for orientation.** These are approximate, from the game's well-known layout, not measured from
its files; they should be checked against the owner's reference screenshots.
- Cells are 60 × 30 px.
- A main battle tank is a little under one cell long. Ours: Medium Tank 0.80, Heavy Tank 0.84. Similar.
- A rifleman stands roughly 0.4 of a cell high. Ours: 0.44 with "Enhanced". Similar on paper.
- Construction Yards cover about 4 × 4 cells and war factories about 5 × 3 cells. Ours are 3 × 3 and 3 × 2 plots, drawn 1.3×
  wider than the plot. So our buildings are about RA2's size on screen, but sit on smaller plots.

**Conclusion:**
- By plain size against a cell, our vehicles and infantry are close to RA2's.
- The impression the owner describes comes from:
  - **Contrast against buildings:** our painted buildings are big and bright (the War Factory especially), so vehicles beside
    them look small.
  - **Infantry presentation:** solid team colour over the whole body, 15% larger with "Enhanced", bright edges. Soldiers
    read bigger than their size.
  - **Zoom:** see section 6.

## 3. The comparisons (identical camera, same paused scene; PC 1360 × 1002 and iPhone 13)

| Sheet | What changes |
|---|---|
| `01-` to `04-` vehicle visual scale 100 / 115 / 125 / 135%, PC and iPhone, default and maximum zoom | **115%:** tanks read as solid units beside the War Factory with little crowding. **125%:** closer to the owner's description, but tight groups start to overlap (footprints unchanged). **135%:** vehicles visibly overlap one another and crowd the infantry. Hull, turret and guns stay aligned at every scale |
| `05-` to `08-` infantry visual scale 75 / 85 / 100 / 115% of today's | **85%** is about the "Classic" size (no 15% boost). **75%** makes soldiers clearly secondary to vehicles and they still read in the emulated iPhone at the default zoom (1.5), but small; a real screen should decide between 75 and 85% |
| `13-`, `14-` the bridge: today, vehicles 125%, infantry 85% | The bridge deck is 3 cells wide. At 125% two tanks still pass side by side; infantry at 85% read as a squad, not giants |

**Recommendation for V13 (to approve before any change):**
- Test, on the owner's devices, vehicles at **115–120%** with infantry at **85%** (`?v13veh=1.15&v13inf=0.85`). This brings
  the vehicle-to-infantry ratio near RA2's without crowding.
- Decide the buildings' material standard first (section 4): the War Factory's look drives much of the "small vehicles"
  impression.
- If vehicles go to 125% or more, vehicle spacing (formation and separation, a gameplay change) should be reviewed alongside.

## 4. Buildings: the Construction Yard against the War Factory (`15-`)

| Building | Kind | Luminance | Contrast | Saturation | Drawn size (game px) |
|---|---|---|---|---|---|
| Construction Yard, Allied | painted (owner's picture) | 33.4 | 19.6 | 27.9 | 138.8 × 112.5 on a 3 × 3 plot |
| War Factory, Allied | painted (owner's picture) | **39.6 (+19%)** | **25.6 (+31%)** | 28.0 | 132.6 × 89.7 on a **3 × 2** plot |
| Barracks, Allied | painted | 38.3 | 23.8 | **36.8** | 88.4 × 62.7 |
| Power Plant, Refinery, Allied | voxel | 45.8, 43.2 | 20.2, 18.4 | 14.9, 14.5 | |
| Soviet buildings | voxel | 28.7–40.3 | 16.3–22.9 | 21.1–28.0 | |

- **The Construction Yard:** muted and weathered: warm grime, fine detail, small-scale features.
- **The War Factory:**
  - clean, bright, flat-coloured, with oversized forms (huge doors, vents, arrows), so its scale reads larger
  - its picture was fitted when the terrain branch enlarged the factory to 3 × 3, so on the released 3 × 2 plot it overhangs
    (nearly as wide as the Construction Yard)
- **The Barracks:** shares the War Factory's clean style and is the most saturated.
- **The rest:** voxel models, a third look.

**Plan (V13, after approval; no redesign now):**
1. Write the building standard from the Construction Yard: luminance, contrast and saturation ranges, weathering, detail
   scale, and drawn size against the plot.
2. Rework the War Factory to it: tone, weathering, detail scale, and a fit to its 3 × 2 plot.
3. Then the Barracks, then the voxel buildings.

## 5. Tread marks (`09-` to `12-`)

- **Today:** 2.2 px wide, near-black brown (22, 17, 10), opacity 20–72% by age, fading over 25 s.
- **Opacity 60%, width 80%:** still clearly tracks at both zooms; no longer dominant.
- **Opacity 40%, width 60%:** subtle; at the iPhone's default zoom they almost vanish.
- **Recommendation:** opacity 50–60%, width 80%, and a warmer, lighter earth colour on grass. A look change for both modes,
  for approval.

## 6. Camera zoom and battlefield coverage (released limits, unchanged)

| Device | Default zoom | Cells across the view at default | At minimum zoom | Maximum zoom |
|---|---|---|---|---|
| PC 1360 × 1002 view | 3 (min 2.5) | about 13 | about 16 | 3.5 |
| iPhone 13 landscape (598 CSS px of view) | 1.5 (min 0.75) | about 12 | about 23 | 3.5 |
| RA2 at 1024 × 768 (for orientation) | — | about 14 visible (sidebar taken off) | — | — |

- **PC:** coverage is close to RA2's at 1024 × 768. The PC's narrow range (2.5–3.5) keeps vehicles large on screen and shows
  less of the battlefield than RA2 at higher resolutions.
- **iPhone:** at the default zoom it shows slightly fewer cells than RA2 on a monitor; the phone's small screen is the limit.
- **For V13:** consider a wider PC range (allowing about 2.0) and a default that follows the screen size, together with any
  vehicle scale change, since a larger vehicle scale and a wider default view offset each other.

## 7. Next steps (each needs approval)

1. **Buildings:** decide the material standard (section 4).
2. **Device test:** the switch combinations, on the owner's iPhone and PC (section 3).
3. **Choose** the vehicle and infantry visual scales and the tread-mark look.
4. **Then** implement V13: the default scales, any zoom change, spacing if needed, and rebakes.
