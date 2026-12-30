# Red Horizon: feature notes

Moved out of `CLAUDE.md` (2026-11-19) so sessions do not load them all. Read the section for the part of the game you are changing; add notes for new features here, newest last.

## Red Alert 2 colours (test setting, after 2026.11.26.5, not released, looks only, both modes)

- **Goal (owner, 2026-11-28):** move toward Red Alert 2's look, one step at a time; step 1 is RA2's bright, saturated midday light,
  as its own setting next to the Tiberian Sun mood ("if it turns out well then I will replace it"). Original work only.
- **Setting:** Settings > Graphics, "Colours: Tiberian Sun / Red Alert 2 (test)" (look.js `LOOK_STYLE`, `setLookStyle`, kept in
  localStorage `rh-style`; `?style=ra2` / `?style=ts` in the address wins). Switches at once, mid-battle too. Default: Tiberian Sun.
- **What it changes** (look.js `RA2_BASE`, per theme `RA2_MOOD`, picked by `lookMood` instead of `MOOD`): saturation pushed up
  (`sat` below 0: gl.js mixes away from grey; the 2D way cannot boost, so there colours are only left unmuted), a grade a little
  above white (brighter; above 255 works in WebGL only), a soft high warm light, thin shade, no vignette, no cloud shadows
  (`cloud` 0: drawLook and gl.js `uCloudK`), weaker light pools by day. Weather and day/night still apply on top.
- **RA2 night (owner asked, 2026-11-28, after seeing the TS night unchanged):** look.js `nightStyle()` gives the night shade's colour,
  strength and the lights' glow per style; art.js `drawNightRest` and gl.js (`uNightC`, the warm pass) use it. RA2: moonlit blue
  (26, 44, 96) at 0.5 instead of navy (6, 12, 34) at 0.62, lamps and windows glowing 1.7x; its saturation boost is kept at night
  (gl.js `uSat`: a negative sat is not faded by the night). TS night unchanged.
- **Preview:** `node tools/look/record.js <repo> <out> ra2 [secs] [still]` (before = TS colours, after = RA2), MP4 via `tools/look/video.sh`.
- **RA2 models (owner, 2026-11-28: "work on models separately, I don't want models pushed until all models are done"):** on the
  feature branch `claude/ra2-models` only (the fine kit, Heavy Tank, Soviet War Factory, notes there). They were on this branch
  briefly and were reverted here (commits 4732a11, 998384b); when all models are done, merge `claude/ra2-models` and revert those two
  reverts, then rebake. Bring this branch into it now and then so it stays current.
- **Next steps proposed to the owner:** a 30 degree camera (`VIEW.elev`, true 2:1 diamonds) with units scaled up and a full rebake;
  a higher, glossier voxel light; RA2-proportioned models; an urban theatre; a metallic sidebar per side.

## Tiberian Sun look (WORK IN PROGRESS, prototype off by default; looks only, both modes)

**Goal (owner, 2026-11-19):** bring the game's look closer to Tiberian Sun's (original work only, nothing copied). A prototype in
`src/look.js` (`LOOK.light`, `LOOK.cliffs`, `LOOK.concrete`).
- **Kept apart (owner: "I don't want this touching the main game until it is ready"):** it lives ONLY on the branch
  `claude/ts-look`; the main branch `claude/cross-platform-game-k2d9lb` has none of it (only a pointer in CLAUDE.md). Never release
  it to the owner's build, the test build or the Windows app until the owner says it is ready. Bring the main branch in now and
  then (`git merge origin/claude/cross-platform-game-k2d9lb`) so the look test shows the current game. On this branch the look is
  ON unless the address has `?look=off`; the menu's version line says "Look test".
- **Look test page** (shareable, the owner shares it from claude.ai): artifact https://claude.ai/artifact/PiiUht6h9D94h1KR1DD2gP
  (slug `b7fc1b4a-ebb5-41ce-bf4c-f9fab9d9fbb0`). Update it like the owner's build (CLAUDE.md "Releasing" step 3-4: single file to `.build/index.html` plus
  `sprites/`, `grounds/`, `music/`), but from this branch and to this slug. Single player only: a claude.ai page blocks
  connections to other hosts, so online play and match reports do not work there (which keeps look tests out of the stats).
  For online testing later: a test build on GitHub Pages would need the owner's OK (Pages serves `main`). Owner reviews each step as a before/after MP4 (`tools/look/record.js` makes the frames, `tools/look/video.sh` the MP4;
recorder usage at the top of record.js).
- **Done, owner liked it ("good starting point", "looks better"):** `drawLook` (ui.js, after the view is put on the screen, not on
  day/night maps): saturation -26%, a cool multiply grade, a low sun from the upper left (soft-light gradient), a light shade with
  holes where fires, blasts, Tesla bolts and structures glow, their warm glow added once at 0.3 ('lighten' buffer, so overlapping
  blasts never pile up; owner said the first version's flames were overwhelming), a vignette. `cloudShadows`: a tileable noise
  cut into clouds, fixed to the ground, drifting (9, 3.5) view px a second, multiplied over the picture.
- **Made, video sent, waiting on the owner's verdict:** tall cliffs and concrete (video of 2026-11-19).
  - Cliffs: `G.cliff` ridges stand up as flat-topped plateaus (Tiberian Sun style mesas): paintCliffs' own mound sum (cut from its
    source, so the crag stands on its painted foot), steep sides to `CLIFF_TOP` (34) and lone rocks lower (`big`), drawn per cell
    as a voxel-space picture (columns back to front, rock faces with strata, grassy/mossy tops, snowy on winter maps) sorted in with
    the units (ui.js `cliffItems` / kind 'cliff' / `drawCliff`), and a shadow to the screen's right (`cliffShadow`). Pictures are
    made 9 a frame (`cliffItems`), so they pop in at first: needs warming at battle start before release.
  - **Ground round structures, redone 2026-11-19 (owner, from a Tiberian Sun screenshot: "I don't see any concrete besides
    the ore refinery and war factory. Even then they're slabs"):** `concreteDecal` now paints ragged patches of worn ground
    round every structure (dark wet earth on snow, trodden dirt elsewhere; out to `CON_M` 40 px, edges from a world-position
    noise so neighbouring patches run together) and a concrete slab only under the Ore Refinery and War Factory
    (`CON_SLABBED`), exactly the footprint, with a neat edge. bibDecal now takes the structure's type (world.js passes it;
    older saved marks have none: dirt only). The notes below on the earlier concrete are history.
  - Concrete (earlier): `concreteDecal` replaces `bibDecal`'s dirt (art.js hook): 12 px slabs on a world grid with joints, grit, oil stains,
    cracks, a full outer ring (owner, 2026-11-19: no missing slabs; was 22% left out) with about a third of its slabs weathered and cracked (`worn`), and a little dirt; every pixel from its world position, so pads and tiles join seamlessly.
- **Made, video sent 2026-11-19 (owner asked for them; verdict pending):** `LOOK.lamps` and `LOOK.ground`.
  - Lamps (`structLamps`, `drawLamps`, in drawLook): from each structure type's voxel model, red beacons on its 1-2 highest
    points (blink 0.14 of every 1.6 s, own phase per structure), a warm glow per 4 x 4 x 4 block of window glass facing the camera
    (up to 10; out below 30% health). **Defences give off no light at all** (owner, 2026-11-19: "it doesn't look correct on
    them"; no beacons, windows or structure glow, and on day/night maps not the night pool of light in drawNight either, art.js
    hook), with one exception: the **Allied AA Gun's searchlight, at night only** (`drawSkyBeams`, after drawNight on day/night
    maps, fading in with `dayNight().night`): a beam up into the sky, sweeping overhead, locked on the nearest enemy aircraft it
    can see within `AA_LOOK` (320 px). Dropped earlier tries: ground searchlights on every defence, SAM beams, AA beams by day.
    On the day/night maps (Village, Frost), where drawLook is not used, the beacons and windows were missing (owner,
    2026-11-19: "my buildings as allies had no lights"): now drawn there on their own, after drawNight (`drawLampsAlone`).
    Note for the main game: its own night lighting puts a pool of light round every structure, the camouflaged pillbox included.
  - Ground (`lookGround`, called from `cliffItems`, so under units and cliff shadows): a fixed soft-light noise of drier, lusher
    and darker patches (12 world px a noise pixel), and tank tracks: every 5 px a ground vehicle moves, a pair of tread marks,
    fading over `TRACK_LIFE` 25 s (max 6000; kept in `lookTracks`, not in G, so not saved). The first strength was invisible on
    the dark graded grass; now up to 0.72 alpha.
- **Made 2026-11-19 (owner asked: "do this"; verdict pending):**
  - Debris round wrecks: `wreckDebris`, drawn under each wreck by wrapping `MARK_DRAW.bakeWreck` (a mark, so once, on the tiles;
    from the wreck's seed, within 35 px: torn metal, rust, plates, bright scraps, track links, ash).
  - Smoother edges: art.js `groundPixels` with `SOFT` (`LOOK_SOFT`, also written into the ground workers' constants line, so it
    is fixed when they start: compare with `?lookoff=ground`): grass fades into dirt and road over a band (darker, worn at the
    middle of it) instead of a dithered cut-off at 0.42, and into the shore's sand. **The baked grounds (`grounds/`) on this
    branch are rebaked with it**: if the look ever becomes optional, the fixed maps need both bakes or none.
  - Water (`LOOK.water`, `drawWater` from `lookGround`, under units): open water (terr 4) as a quarter-size mask from the cells'
    water field, two layers of thin wave crests drifting different ways (added), and foam in a band just off the shore that
    swells and ebbs. Not on winter maps (icy water). Tank tracks are not laid on bridges, fords or water.
  - `tools/look/record-ground.js`: before/after as two page loads (`?lookoff=ground,water`), the same staged scene at the
    crossing nearest River Crossing's middle.
- **Made 2026-11-19 (owner asked; verdict pending): bigger smoke and fires** (`LOOK.smoke`, `lookSmoke`, from ui.js after the
  sorted list, so over the units): the look's own particles (not in G: not saved, not online), fed from structures below 60%
  health (dark smoke from their `damageSpots`, thicker below 30%, where the spots also burn with flames; not the camouflaged
  pillbox), 'fire' effects (one flame per 14 px cluster, so a wreck's many small flames make one, and a puff now and then) and
  smouldering craters (thin grey). Puffs rise, swell, lean more with `windNow()` as they age and fade (life 5-8 s; max
  `SMOKE_MAX` 1400); flames from 6 drawn frames, added; embers. The first try had a big flame on every small flame (far too
  much), now merged and smaller. Thinned at the owner's word ("thin the smoke a bit"): structures' smoke 0.38 / 0.28 opacity (was 0.55 / 0.4) and
  5 / 2.5 puffs a second per spot (was 7 / 3.5), fires' puffs 0.3, craters' 0.22.
- **Tank turret fix (main game, 2026-11-19, on both branches, not released):** see the commit "Fix: a tank's turret slipped a
  pixel" (art.js `blit`): hull and turret were rounded to pixels separately, twice, so the turret wobbled on the hull.
- **Terrain height, stage 1 of 3 (2026-11-19; owner's picks: "Height with rules", **both modes**, on the existing maps):**
  - world.js `makeHeights` -> `G.hgt` (cell middles, world px 0..`HG_MAX` 30): two layers of smooth noise from the map's ground
    seed (fixed maps: always the same hills), down to 0 within 5 cells of water, and level ground round every start position
    (see "Flat starting bases" below; was 8-13 cells). Same on the server and every phone (online games call newWorld with the
    seed and map). `hgtAt`, `standH` (none for aircraft in the air), `slopeMul`.
  - Rules: `distTo` divides the distance by 1 + `HG_DOWN` (0.2) x height difference / 30 when the first is higher, 1 - `HG_UP`
    (0.1) x ... when lower (so reach, acquiring, AI distances all follow; measured 135 px -> 113 down, 150 up); sight +`HG_SIGHT`
    (2) cells at the top (`revealAround`); speed x `slopeMul` (65% to 112%; 81% up a typical hillside) in followPath and slideOut.
  - Looks, for now: hill shading painted into the ground (art.js groundPixels `hgt`, also in the workers and `groundKey`): slopes
    toward the sun lit, the others shaded. Grounds rebaked. Units are NOT drawn raised yet.
  - **Stage 2, made 2026-11-19 (video sent; verdict pending): the ground drawn raised** (`LOOK.hills`, look.js "Raised ground";
    `?lookoff=hills` draws it flat as in stage 1). Drawing only: rules, saves and online play are unchanged.
    - `gLift(x, y)`: `hgtAt` x VK view px up the screen (up to about 25), faded to 0 over the outer `HILL_EDGE` (72 px) of the
      map so the flat land past the edge meets it. `hillPt` (a world point lifted), `onHill(g, x, y, fn)` (fn drawn with the
      world transform moved up by the lift there).
    - The ground: not a view-space picture per tile after all, but `hillWarp` (look.js) + makeGround's `draw(..., warp, after)`
      (art.js): each tile drawn in `HILL_CH` (32 px) chunks, each through its own affine transform fitted to the lift at its
      four corners, drawn `HILL_LAP` (0.6 px) larger so neighbours overlap (no seams seen). Tiles whose 256 px square (and a
      cell round it) is all height 0 are drawn in one piece (`hillFlatBox`: bases and shores). No per-tile pictures, so marks,
      stand-ins and the baked ground work as before; the cost is one drawImage per chunk per layer (some hundreds a frame on
      a phone; zoomed far out on a big screen a few thousand: measure before release). The hills are gentle (steepest slope
      well under what would hide the ground behind it from this camera), so nothing needs sorting.
    - The ground layer and the wrecks layer ('t', 'd') warp; the soft patches (lookGround) are drawn per chunk with the ground
      (`hillPatch`); the shroud is drawn in chunks too (only where some cell round it is dark, ui.js `shroudClear`).
    - Lifted by the ground under them: units (aircraft too, above the ground under them), structures (at their footprint's
      middle), houses, props, villagers, hens, walls, cliffs and their shadows, ore (per cell), trees and their shadows (in
      drawTree / treeShadows, so the far view's tree blocks too), husks and bodies, effects (a tracer's far end by its own
      spot), shots, the flame tower's jet, smoke and embers (look.js lookSmoke), tank tracks, structure glows and lamps,
      the AA searchlight's target, the night lights (art.js drawNight), the rally line, the placement grid and ghost, wall
      lines, power circles, selection brackets, health bars, ranks and the labels over structures.
    - Taps: `s2w` gives the point of the raised ground under the finger (a few steps down the screen by the lift);
      `pick` and the double-tap select compare on the screen with the lifted spots.
    - Not lifted (on low ground anyway): water and its foam (heights are 0 near water), bridges and broken spans, pigeons.
    - Structures stand at their middle's height, their pads follow the slope (bases are on level ground, so only an
      expansion on a hillside shows it): since 2026-11-26 a footing fills the gap ("Structure lights on slopes" below). Left for later: the minimap and debrief are flat; the camera's edge limits ignore the lift.
  - **Taller hills, made 2026-11-19 (owner: "lets tackle this"; video sent, verdict pending):** the hills are drawn
    `HILL_DRAW` (2.5) times as tall as `G.hgt` (up to about 62 view px). **No rule changes:** reach and sight compare heights as
    a share of `HG_MAX`, and slope speed uses `G.hgt` itself, so only the picture is taller (no mode question needed: both
    modes play exactly as before). `HILL_EDGE` 160 px, smoothstep, at the map's edge.
    - Hills now hide what is behind them. The ground is drawn as a list of chunks (art.js makeGround `chunks` / `drawChunk`,
      `HILL_CH` 32 px on a world grid) sorted back to front by their back corner's depth, each with its patches and its wrecks
      layer; ore is merged into that order (key: its cell's middle + 40 px, so flat ground in front never clips it).
      `hillFit` (look.js, worked out once a battle per chunk) holds the chunk's plane and `occ`: whether some point of it
      stands higher on the screen than ground up to `hillMax()` behind it in its column (it hides ground).
    - Units, trees, structures, cliffs: ui.js draws an `occ` chunk again (`reHill`, with its ore) just before the first thing
      in the sorted list standing less than 6 px behind its back corner, if something already drawn shows where it does
      (`drawnBox`). Things drawn after the list (shots, effects, smoke, aircraft) are never hidden; tank tracks, tree shadows
      and cliff shadows behind a crest can show through it (not yet sorted). The far view's tree blocks are off with hills
      (trees one by one, so hills can hide them: measure the cost on a big screen zoomed out).
    - Taps: `s2w` walks its screen column from as far in front as the highest hill could show, back to the first ground
      that stands at or above the tap (then a few halvings): the nearest ground under the finger, not ground hidden behind.
    - Hill shading stronger (owner, 2026-11-19: "too faint"; picked A from a still of Now / A 2.2 / B 3.5): `HILL_SHADE` 2.2
      (look.js; copied into the ground workers and part of `groundKey`; `?hillshade=1` shows the first version): the slope
      term x2.2, its limits widened, lit slopes a little warmer and shaded ones a little cooler. Grounds rebaked. On rain or
      night maps the shaded side is fairly dim: ease it back if the owner finds it too dark.
  - **Phone speed, 2026-11-19 (owner: "incredibly laggy on a phone"):** measured in headless Chromium at an iPhone's
    landscape size (844 x 390, 3x pixels), CPU slowed 4x, River Crossing at 5 minutes, our base: the look test ran at a
    median **433 ms a frame** (the look off: 50-67 ms). Fixed:
    - drawLook (grade, sun, haze, shade, glows, vignette: several blend passes over the whole picture) now runs on the view
      canvas at zoom 1, before it is scaled up (ui.js, after the bars), not on the screen canvas at 3x pixels: about 25 times
      fewer pixels for soft light that looks the same. Its W/H now come from vw/vh x k, not the canvas.
    - The soft ground patches are painted into each ground tile once (`lookPatchTile`, from makeGround finishSome, with the
      dressing) instead of a soft-light pass over the view every frame (with the raised ground: one per chunk).
    - Raised ground: flat tiles drawn in one piece again (`hillTileFlat`, `HILL_FLAT_FIT`), chunks off the screen skipped.
    - Water (`drawWater`) only round the open water that shows (it worked over the whole box round the turned screen: about
      50 ms of the slowed frame on River Crossing).
    - Now **150 ms** median (hills off: 100 ms; look off: 67 ms). Left: the raised ground's chunks (about a third), lookfx and
      the pools; to measure on a real phone (the owner's) before more work. Profiler: `tools/look/prof.js`.
  - **Stage 3 (next):** the AI using high ground; a game server for the look branch (online testing); balance with the owner;
    the cost of the warped ground on a phone.
  - Checked: teams.js 1v1 river 4 min, no errors.
- **Proposal of 2026-11-19 (page https://claude.ai/artifact/BCzR1QoVMcAXYE8N3mcFkP, slug `52a7f35d-f1d8-4fb0-adf4-dbd0b9aa2f04`;
  our screenshots only). Owner picked 1, 2 and 3; made 2026-11-19, video sent, verdict pending (see below). The list:** 1 light pools on the ground (lamp posts, window spill, ore glow),
  2 ground dressing (rocks, gravel, puddles, worn paths, painted in once), 3 per-map mood (sun colour, shadow tint, haze; merge
  with day/night), 4 living structures (moving parts, build-up), 5 bigger blasts (fireball, shockwave, debris, lasting craters),
  6 steel sidebar skin, 7 storms (looks only; ask the mode if they should affect play), 8 grittier structure colours (owner, 2026-11-19: a full structure redesign). 7 and 8 made 2026-11-19, verdict pending (see below).
  Recommended: 1-3 first. All drawing only (except 7 if made to affect play). Owner then picked 4, 5 and 6: made 2026-11-19, video sent, verdict pending (see below).
- **Made 2026-11-19 (proposal items 1-3, owner's picks; video sent, verdict pending).** All drawing only, both modes; each its own
  switch (`?lookoff=pools`, `dress`, `mood`). Recorder: `tools/look/record-pools.js <repo> <out> <map> <pools|dress|mood> [s] [night|rain]`.
  - **Light pools** (`LOOK.pools`, look.js "Light pools"): lamp posts of our own design (plinth, slim post with a lit edge, bent arm,
    hooded head lit from below; 28 view px tall, `postPic`) placed once a battle from the ground seed (`poolLampsFor`, not in G):
    along every road line every `POOL_GAP` 150 world px, 1.7 cells off it, sides alternating, and 7 in a ring `POOL_RING` 8.5 cells
    (+-1) round each start position; only on grass or dirt, 3 cells from water, ore, cliffs, trees, other lamps and the village's
    own street lamps. Colours: 70% warm yellow, 18% cool blue, 12% red (ring: 80% warm). Hidden while a structure or wall stands
    on its cell. Sorted in with the units as a picture (pushed as kind 'cliff' with `post`, so ui.js needed no change), with a
    shadow to the lower right. Pools (`poolLights`): radius `POOL_R` 46 view px squashed to the ground's slant (VIEW.F), holes in
    drawLook's shade and coloured light screened on at `POOL_DAY` 0.55, so units passing through are lit; a small glow at the head.
    Window spill: up to 4 warm spots (22 px) on the ground just in front of a structure's lit windows (`windowSpill`, not
    defences, not below 30% health). Ore glows faint gold, gems violet (every other cell on screen, 30 px, by amount).
    Day/night maps: drawNight's own darkness gets the pools as holes (`lookNightLights`, one line in art.js drawNight) and their
    colour after it (`lookNightPools`, ui.js, x night), so they grow with the night; by day they come from drawLook (x day).
  - **Ground dressing** (`LOOK.dress`, look.js "Ground dressing"): painted into each ground tile once (art.js makeGround's
    `finishSome` calls `lookDress` before the marks, so pads, scorches and wrecks cover it; nothing per frame). Placed once a
    battle from the ground seed (`dressFor`, not in G), per cell: grass 5% rock clusters, 5% gravel, 7% bushes, 1.5% puddles;
    dirt 8% gravel, 5% rocks, 4% puddles; road cells 12% cracks, 8% oil, 6% gravel, 4% puddles; plus worn paths (two ruts and
    trodden dirt) from each start position to its two nearest ore fields (within 40 cells, not their first 12% nor last 10%).
    Never on or next to water, ore, cliffs, or on trees, fords and bridges. No puddles on snow maps (rocks and bushes snow-capped).
    Each detail from its own seed, so one split between tiles matches.
  - **Per-map mood** (`LOOK.mood`, `MOOD` / `lookMood`): drawLook's saturation cut, multiply grade, sun and shadow tints (soft-light),
    a haze ('screen', thicker toward the top of the screen), the shade's tint, the vignette and the pools' day strength, per map
    id: bridge as before (BASE), river green-grey, lakes cool and misty, twinlakes dry late-summer warm, village golden, snow theme
    (snowbound, frost) cold and bright, a desert theme warm (no desert map yet). Rain pulls toward an overcast grey and falling
    snow toward a white haze, by weatherLevel x 0.8. The day/night maps (village, frost) now get drawLook too (with the mood), faded
    out as night falls (`night` argument), before drawNight; their lamps still come from drawLampsAlone.
- **Fog, made 2026-11-19 (owner: "on the grass maps at night and early morning can we add the possibility of fog rolling in if the
  weather settings are correct for it"; video sent, verdict pending):** `LOOK.fog` (`?lookoff=fog`), look.js `lookFogLevel` (when and how thick),
  drawn into the view before drawLook and drawNight (the night darkens it; the pools' colour shines through it). Only on day/night
  maps that are not snow (Village). On `FOG_CHANCE` 0.55 of nights (rolled per night from G.seed: a night and its morning share one
  roll), never in a battle with rain or snow (G.weather), thinner when the wind gusts (windNow, down to 0.35 of full), each foggy
  night 0.6-1 thick. Day phase (art.js dayNight's: 0 midnight): rolls in from 0.82 to 0.95, lifts from 0.26 to 0.38.
  - First try (a screen-wide veil and drifting noise) rejected by the owner: "It now looks like it's just a screen filter". Now it
    **lies on the ground** (look.js `fogField` / `fogFrame` / `lookFogGround` / `lookFogOver`): a density field fixed to the world
    (`FOG_Q` 8 world px a pixel), thick in low ground (gone above 45% of HG_MAX), thicker within 4 cells of water, cut into banks
    with clear gaps by a fixed noise; each frame thinned by a second noise drifting downwind (0.12 of the wind, 0.15-1). Drawn in
    the world transform: 4 sheets under the units (from cliffItems, after the ground; lifted 0/4/9/15 view px, 0.8/0.5/0.35/0.22)
    so banks have a soft top, and 2 lighter sheets over the units (from lookSmoke, under the smoke; 0/7 px, 0.45/0.25), so
    structures, trees and units stand out of it. Up to `FOG_MAX` 0.75, x (1 - 0.35 x night) (milky in the dark otherwise).
    Drawn flat (not warped with the raised ground): it lies only in low ground, where the lift is about 0.
  Looks only: sight and the fog of war are unchanged (making it cut sight would be a gameplay change: ask the mode).
  Recorder: `record-pools.js <repo> <out> village fog 6 fognight|fogdawn`.
- **Made 2026-11-19 (proposal items 4-6, owner's picks; video sent, verdict pending).** All drawing only, both modes, nothing in G
  (the look's own particles in `lookFxS`, src/lookfx.js); each its own switch (`?lookoff=alive`, `blasts`, `sidebar`; the three
  keys are added to LOOK by lookfx.js itself). Hooks, each marked "lookfx": ui.js drawOne (`lookAlive` after drawStructure),
  ui.js after lookSmoke (`lookFxOver`), ui.js drawRadar (`lookRadar(on)`), look.js cliffItems (`lookFxGround`: the update, then
  ground marks), look.js drawLook (`lookFxLights`). Recorder: `tools/look/record-fx.js <repo> <out> <map> <alive|blasts|sidebar> [s]`.
  - **Living structures** (`LOOK.alive`): stacks found from each type's voxel model (`aliveSpots`: the highest columns, at least
    70% of the top, 9 voxels apart; `ALIVE_STEAM` refinery 2, factory 2, power 2, apower 3). White steam from them (1.1 puffs a
    second a stack, 2.4 from a producing factory, x0.3 on low power; life 1.8-2.6 s, max `STEAM_MAX` 260; none below 60% health,
    where the look's dark smoke takes over). Power plants' glow breathes at their stacks (cool blue Allies, amber Soviets;
    stutters on low power). The Allied Radar Dome gets a small dish turning on its roof (the Soviet one already turns) with a
    green blink. While producing (own side and allies only, so nothing gives away the enemy's work): the War Factory's amber
    beacon sweeps twice a second, a Barracks / Helipad / Airfield's green door lamp blinks. Not below 30% health; defences none
    (owner's rule: no light from defences). **Build-up:** the game already builds each structure layer by layer from its model
    with scaffold and sparks over `BUILD_UP` (2.5 s, a rule shared with the server, so not changed to 1 s); the look adds a glowing
    plane in the team colour at the height reached, with lit corners, and a dust ring and dust puffs round the footprint when it is done.
  - **Bigger blasts** (`LOOK.blasts`): every new 'expl' effect the player can see (the game's own sizes 5-20 already follow the
    weapon and what was destroyed: shells 9, tanks 16, a structure's death a run of 10-18) gets: a core flash ('lighter', 0.14 s +),
    a fireball of 1-7 balls swelling, rising and cooling yellow > orange > soot (drawn normally, not added, so many at once stay
    fire-coloured), from size 10 a shockwave ring on the ground (pressure front and a dust ring, out to about 4-7 x size), debris
    chunks (0.55 per size, a share glowing hot) that fly, fall at 330 px/s2 and bounce (x0.35), dark smoke handed to lookSmoke's
    puffs, and a scorch mark (soot rays) that fades over `SCORCH_LIFE` 70 s (x0.7-1 by size; max `SCORCH_MAX` 120). Its light goes
    through drawLook's shared 'lighten' buffer, so overlapping blasts never pile up into white. Caps: `FX_MAX` 700 balls and cores,
    `DEBRIS_MAX` 260, `BLASTS_PER_FRAME` 10.
  - **Steel sidebar** (`LOOK.sidebar`): CSS injected by lookfx.js (`STEEL_CSS`, body class `lk-steel`): dark brushed plate with rows
    of rivets down both edges and along the top strip, a team-colour trim (`--accent`: blue Allies, red Soviets) on the sidebar's
    inner edge, under the top strip, round the radar, the power bar and along each build icon's foot; build icons framed (bevel,
    two rivets, a sheen); steel buttons with corner rivets; a hatched well behind the strips; the credits amber and the clock green
    on the glow of a display. The radar: a frame, scan lines, a slow scan bar, and a burst of green static (about 1.1 s, a rolling band)
    when it comes online. Same buttons, layout and hit areas (only colours, borders, shadows and pseudo-elements change).
- **Made 2026-11-19 (proposal items 7 and 8; videos sent, verdict pending).** Drawing only, both modes, nothing in G; each its
  own switch (`?lookoff=storms`, `?lookoff=structs`; keys added to LOOK by their own files). Recorder:
  `tools/look/record-look2.js <repo> <out> <map> <structs|storms> [s]` (one page; structures swapped per frame by `lookStructs.set`).
  - **Storms** (world.js `stormLevel` / `stormStrikes`, src/lookstorm.js `lookStorm`). **Their bolts are a rules change, both
    modes (owner, 2026-11-19: "yes to both but make the lightning more rare"); the rest is looks only.** Now and then a storm rolls
    in, planned from G.seed on the battle clock G.t (so the host, the server and every phone agree): the first after `STORM_FIRST`
    70-160 s, then every `STORM_GAP` 160-320 s, lasting `STORM_LEN` 70-110 s, building over `STORM_IN` 16 s, clearing over
    `STORM_OUT` 20 s. At its height (level above 0.6) each second has a `STORM_BOLT_P` 1/75 chance of a bolt (seeded per second):
    world.js `boltStrike`, as the rain's lightning (a visible bolt, a scorch, trees alight, a building or span burns for BOLT_BURN
    10 s losing BOLT_DMG 10%). The host decides (`G.remote` skips), guests get the bolt and its fires as usual; `G.stormT` (a number,
    saved). None on snow maps. Measured headless: 20 min on River Crossing, about 225 s of storm height, 3 bolts (about 1-2 a storm).
    - Looks (lookstorm.js, `?lookoff=storms` hides only these): under the rain a slate multiply (`STORM_DARK` 0.55 at the height,
      heavier toward the top of the screen) and a murk; the rain is drawWeather given a stand-in weather `{ kind, lvl, storm, real }`
      (art.js weatherLevel returns `w.lvl`) at 0.12 + 0.88 x the level, or the battle's own rain if heavier (its own lightning still
      runs from G.weather only). Sheet lightning, this phone's own (local clock, looks only): every `STORM_SKY_GAP` 4-10 s the
      scene flashes ('screen', up to `STORM_FLASH` 0.5 x 0.55-0.9, flicker 0.7 s) with distant thunder. Every bolt that lands on
      the screen (a new 'bolt' effect) gives a full flash and close thunder panned to it. No full-screen flash with reduced motion
      (`calmFlash`). On snow maps a blizzard (heavy snow, pale haze, no lightning).
    - History: first made looks only with a drawn bolt every 3.5-9 s ending in mid-air; owner: "cut back on the lightning bolts, sky
      can flash but I want the bolts to be rarer and actually strike the ground as before"; then asked whether storm bolts should
      hurt and burn as the rain's do: "yes to both" (both modes), rarer.
    - Hooks: ui.js where drawWeather is called (`lookStorm.weather`, `.dark`, `.flash`), art.js weatherLevel (`w.lvl`) and
      drawWeather (the stand-in skips its lightning), world.js update (`stormStrikes`), boltStrike(at) takes a cell (recorders).
      A game server for the look branch (online tests) must carry this world.js.
  - **Structures redesigned** (`src/lookstructs.js`; owner: "Let's get away from our toy structures look"). Studied from
    Tiberian Sun and Red Alert 2 screenshots (nothing copied); the principles: squat, wide and layered (stepped plinth, battered
    lower walls, set-back storeys, buttresses); real materials (weathered concrete with pour lines and joints, riveted plate,
    ribbed sheet, tar roofs; grime at the foot, rain streaks under top edges, rust); small detail at the right scale (pipes with
    flanges, vents, fans, ladders, railings, masts with beacons, floodlights, hazard stripes); the team colour as bands, stripes
    and plates, not whole roofs; a darker, muted palette with strong form shading; each role readable at a glance.
    - Stage 1 (done): new models for the Construction Yard, Barracks and War Factory of both sides, and the Allied Power Plant and
      Ore Refinery (`TS_MODELS`, kit `tsConc`, `tsBatter`, `tsPlinth`, `tsPlate`, `tsRibbed`, `tsBand` (3 voxels, the team colour),
      `tsRoofStripes`, `tsHazard`, `tsPipeX/Y/Z`, `tsRail`, `tsLadder`, `tsVent`, `tsFan`, `tsMast`, `tsFlood`, `tsWinX/Y`,
      `tsSandbags`, `tsHipRoof`; palette `TSC`). Every model ends with `tsWeather` (saturation x0.88, darker x0.97, near-white
      walls x0.86, speckle, mud on the lowest 4 voxels of side faces, rain streaks within 12 below a top edge, rust specks on
      steel). **Every other structure** (Soviet Power Plant and Refinery, Radar Domes, Advanced Power, Service Depot, Helipad,
      Airfield, Tech Centre, Outpost, the defences) gets `tsWeather` strong only (saturation x0.8, old white walls x0.74).
    - Left for the next stages: new models for the Soviet Power Plant and Refinery, then the Radar Domes, Advanced Power Plants,
      Depot, Helipad, Airfield, Tech Centre, Outpost; the defences last (their heads, models.js HEADS, are separate). Watch the
      team colour: with the darker grade the bands are smaller than the old roofs (make them wider if sides are hard to tell).
    - Kept, so other code still fits: ids, footprints, model boxes and hit areas; the yard's crane mast and jib pivot (SPINNERS.cy,
      CRANE_HOOK; roofs under the hook stay below 28); the War Factory's door opening (x 20-52, y 44-46, z 1-16: factoryDoor);
      the power plants' and refineries' stack tops (plantStacks: world.js smoke); flag poles (FLAG_SPOTS); the Soviet banner rods
      (BANNERS); the refinery's truck bay (x 24-44, open to the south).
    - **For the other look sessions:** window glass is still M_GLASS (structLamps, windowSpill find it: the factories now have
      glazed saw-tooth steps and slit windows, the yard a slanted control-room band), new masts carry an M_GLOW red beacon at
      their tops, and the stacks are still the highest points (aliveSpots steam). `STRUCTURES[type]` now goes through
      lookstructs.js (it checks LOOK.structs on each call); models.js is unchanged. If you add moving parts, read the anchors above.
    - Baked sprites: the sheets in sprites/ are of the earlier models, so while LOOK.structs is on from the start, baked
      pictures of structures are refused (lookstructs.js wraps spriteCache2.set and spriteAny.set) and these models are rendered
      while playing (as on a page opened from a file). Nothing rebaked: models.js is untouched, so `bake-sprites --check` is
      unaffected. If the look becomes the game: move the models into models.js and rebake.
- **Craters that dig the ground, made 2026-11-19 (owner: "ground marks depending on the explosion can make craters like in
  Tiberian Sun and actually affect the ground where units can go in them"; owner's picks: **both modes**, units dip and are
  slowed, heavy blasts only; video sent, verdict pending).** A rules change (world.js, terrain height section), on this branch only.
  - `G.dig` (Float32Array per cell, saved with G) is added to G.hgt's heights in `hgtAt`, so every height rule follows it: units
    drive down into a crater, climb out slower (slopeMul: 65% at the steepest), reach a little less and see a little less from the
    bottom (distTo, revealAround). Nothing is blocked. G.hgt itself is untouched (the painted hill shading and ground keys stay).
  - `craterAt` digs from rad `DIG_MIN` 5 (artillery 5, V2 9, bombs 8, aircraft crashing 9, tanks destroyed 5, the hit at
    world.js "craterAt(x, y, 6)"; not rifles, tank shells or flak) and a destroyed structure now leaves one (rad 6 + up to 4 by
    size; not 1-cell defences). `digCrater`: a bowl of radius 1 + rad / 6 cells, rad x `DIG_K` 0.55 deep (rad 9: about 4.5 of HG_MAX
    30 at the middle, 11 view px), a low rim (+12%), a cell no deeper than `DIG_MAX` 9; not in water, cliffs or under structures.
    A structure placed on dug ground fills it (`fillCraters`, from addBuilding). `G.craters` ([x, y, rad], the newest 400) for drawing.
  - Online: craterAt passes a 6th argument (1) to the `crater` mark, which the host relays as a decal event; net.js digs the
    guest's copy when it plays it. A server for the look branch is still needed before online tests (the look test page is
    single player).
  - **Look redone 2026-11-19** (owner: "Redo craters look at Tiberian Sun craters. In that video ours are all glitched out and it
    looked like a unit was driving through a hill"). Cause: the dip was drawn 2.5x deep through the raised ground's 32 px planar
    chunks, so crater rims became chunks that hide what is behind them (occ) and were drawn over units in the bowl; and the
    bowls were big round opaque discs. Now: craters are TS-sized (radius 0.6 + rad / 10 cells, rad x `DIG_K` 0.5 deep, cells
    no deeper than `DIG_MAX` 7; rules otherwise as above). The drawn ground leaves them out (look.js `gLift(x, y, noDig)`,
    used by hillFit; world.js `hgtAt(x, y, noDig)`), and what stands in a crater sinks `DIG_SHOW` 0.9 view px per unit of depth
    (up to about 6 px) into the painted pit. `lookCraters` (lookfx.js, `?lookoff=craters`): one of `CRATER_VAR` 6 pictures per
    crater (from its position), never turned: a ragged scorched hollow (outline from three sine waves), a faint soot halo, a
    ring of thrown earth and clods, the pit darkest at its heart, its wall on the sun's side (the screen's upper left, turned
    into world axes) in shade and the far wall lit, a soft lit lip; soft edges so overlapping craters run together; drawn at
    the ground's height, 3 x the bowl's radius. `lookDug` is now a no-op.
  - **Look redone again 2026-11-19** from the owner's Tiberian Sun snow screenshot (style reference only; original art): not a
    pit with a lip but a splat in a darker shade of the ground (cool blue-grey on snow, dark earth elsewhere). `craterPic(v, snow,
    big)`: 70 tapered, slightly bent streaks of all lengths thrown out from the middle (overlapping, so darkest there), clumps
    and loose splotches past the ends, a soft dark middle, fine dark and pale streaks; the big ones (rad >= 8: bombs, V2s,
    crashes, structures) also a ragged hollow and two broken rings round a deeper middle; pale flecks round the edge.
    `CRATER_VAR` 4 per kind, turned by the crater's position, 2.6 x the bowl's radius. The blasts' own scorch mark (lookfx)
    is left out where a crater was dug (its black soot hid the colour).
  - **Redrawn a third time 2026-11-19** (owner: "idk these still dont look good"): the splats read as soft stains, the reference's
    as holes. Now each picture is worked out pixel by pixel from a small height field and lit like the hills (`craterPic`): a
    round-ish hollow with 48 short spikes in its edge, uneven grooves running out, steps round a deeper middle in the big ones
    (rad >= 8), a low rim of thrown earth; each pixel's tone from its slope toward the sun (upper left of the screen, in world
    axes) and its depth (darker deeper), between the ground's own dark, middle and lit tones (snow: slate blue to white; else
    dark soil to dry earth), with grain; the rim pale, its edge a hard dither. 60 px (84 big) pictures drawn 1:1 in world
    pixels, scaled 0.8-1.25 by rad, without smoothing; not turned (lit from the sun's side).
- **Service Depot pad hidden on raised ground (owner, 2026-11-19: "the service depot repair cross on the ground wasn't level cause
  of the hill. Maybe remove it?"):** art.js padDecal draws nothing while `LOOK.hills` is on (the mark is still recorded, so saves
  and online play are unchanged; `?lookoff=hills` shows it again).
- **Lighting and weather per map, decided 2026-11-19 (owner picked "A": leave it as it is).** Offered: per-map defaults plus
  weather for A Bridge Too Far and Twin Lakes (none now), and a skirmish "Conditions" choice (time, weather). Kept as is: weather
  per map (rain 50% on Three Crossings, Lakeside, Village; snow 50% Snowbound, 60% Frostlight; none on A Bridge Too Far, Twin Lakes),
  day and night only on Crossroads Village and Frostlight Valley, mood per map, storms on rain maps, fog on Village.
- **Real-time lighting demo (WebGL), 2026-11-19 (owner: "show me a video example of how real time lighting would work ... if
  we went with webgl"; a demo only, nothing in the game changed):** `tools/look/webgl-light.html` (loads the game's data, voxel,
  models and art scripts) and `tools/look/record-webgl.js` (frames; needs Chromium's SwiftShader WebGL flags, in the script).
  Top half: the game's way now (renderVox sprites lit once by the fixed sun, a multiply darkness and 'lighter' glows). Bottom:
  a G-buffer per pixel from the same voxel models (`gbuf`: renderVox's projection, keeping each pixel's colour, material,
  turned normal, 3D position and occlusion), lit every frame by a WebGL2 shader: ambient and the sun by the day level, the
  sprites' cast shadows as a sun mask on the ground, up to 6 point lights (a flickering fire, a flare circling the factory,
  three blasts) with distance fall-off and facing, metal highlights, glowing parts. Not shown: shadows cast by the point lights.
  For the game this would mean: sprites baked as colour + normal + height pictures (about 3x the sprite memory), the view
  drawn through WebGL instead of 2D canvas (a large rewrite of art.js/ui.js drawing), and its cost measured on a phone.
- **TS test link for testers, 2026-11-19 (owner: "Update the test build for this new TS so I can start testing it", picked "Separate
  TS link"):** https://trdaniels90.github.io/mobile-rts/ts/ , the folder `ts/` on `main` (and `claude/cross-platform-game-k2d9lb`),
  built by `tools/look/build-ts.sh` from this branch: VERSION + '-ts' (the server and room codes check the version, so TS phones
  only play other TS phones, phone to phone; no team games), its own saved game (IndexedDB 'red-horizon-ts'), its own baked ground
  (`ts/grounds`), sprites, music and map pictures from the main site (`../`; the script stops if they differ from main), `<meta
  charset>` added (the single file has none). It registers no service worker of its own and its update check finds no
  `ts/src/version.js` (so no restart offer: testers reload). Match reports still go to Supabase, with the `-ts` version (filter
  them out of the leaderboard and stats if needed). The main game, the Windows app (its workflow only runs on src/version.js or
  desktop/) and the server are unchanged.
- **Next ideas offered to the owner (not started):**
  real terrain height (gameplay, a big project on its own branch; ask single player / online / both), a Tiberian Sun-style sidebar.
- **Before switching it on for players:** owner's OK; test the cost on a phone (the grade is 4 full-screen passes plus two half-size
  layers; cliffs add one picture per rock cell); an Options switch was offered; decide per map grade (snow maps colder, rain maps
  cloudier); day/night maps (village, frost) use drawNight instead, so merge the two; cliffs on the minimap and in the debrief are flat.

## Iso view (branch `claude/iso-view`, test only: not for players until the bugs are fixed, owner's call)

- Tiberian Sun style camera: the world is turned 45 degrees (cells show as diamonds) and seen from about 33 degrees.
  All in `VIEW` (voxel.js): `rot`, `elev`, `F` (ground squash), `VK` (height), `toView` / `fromView` (world to view plane and
  back), `liftPt` (the world point that shows h px straight up), `viewDepth` (draw order). A "no turn" option later = `rot` 0
  plus a sprite and ground bake for it.
- `renderVox` renders from that camera; `opts.flat` / `FLAT_PASS` render from straight above for things painted into the
  ground (rocks, wrecks), which the ground's transform then turns and squashes.
- ui.js `draw`: the battle is drawn through a world-to-view transform; `uprightCtx` (art.js) stands sprites (pictures with
  `_ox`/`_oy`) upright at their projected spot, and while `g.upright` (units onward) every picture, pixel and label too.
  Bars, brackets and labels are drawn on the view plane (`bldBox`, `unitSpot`). `cam.x/y` are on the view plane; taps,
  pinch, wheel, box select, double tap, radar outline, sounds and shakes convert. Saves keep `cam.view`; older saves are
  converted. Sprites and ground rebaked.
- **Fixed:** rising smoke and flames keep their climb as `fx.lift` (world.js `updateEffects`; spawn heights from chimneys,
  stacks and damage holes too) and ui.js draws them that high straight up the screen. Trees: `treesInView` (shadows, the
  list) and `drawTree` (art.js), sorted in with the units; the sway is a shear on the screen about the foot, leaning with
  the wind's left-right part as the camera sees it.
- **Fixed (effects):** explosion debris, loose wreckage (`frag`), blown-off turrets, ragdolls, crashing aircraft (and rotor),
  ejection seats, parachutes (canopy drawn in screen pixels), husk turrets, flames (stand on their spot) are drawn at their
  height with `liftPt`; sparks, promotion rings and flares carry `lift` (flares sink, their trail points keep `l`).
- **Fixed (shots):** `muzzle` returns `h` (the height it folds into y) and `aimH(t)` mirrors `aimY`; shells, rockets and
  missiles carry `x0, y0, h0` and `projH(p)` gives their height now (ui.js draws them at it); tracers and Tesla bolts carry
  `h0`/`h2`; sparks, flak bursts, hit explosions (`impact(.., h)`, marks now on the ground under the target), muzzle and
  barrel smoke and missile trails carry `lift`; muzzle flashes and bombs are lifted in art.js / ui.js. The game's own
  positions, ranges and hits are unchanged. The server must run the same version (shots carry three more numbers).
- **Fixed (walls, order, ground, edges, flames):** walls and gates are solid prisms (`drawWallIso` in art.js: a post and an
  arm per joined side; sandbags two courses, concrete with the owner's colour on top, wire posts and coils, gate pylons
  with lamps and a barrier that sinks with `open`), sorted with the units (kind 'wall'); `wallPic` is now only for the
  sidebar. Draw order: a structure sorts by its footprint's front corner, and anything within 1.5 cells that is nearer the
  camera than the closest footprint point is moved just after it. Ground: `G.ground.keep(fn)` limits tiles to those that
  show on the turned screen (`tilesIn(.., pad)`). Past the map's edge (owner's pick, option B of two shown as video):
  woods `RIM` (7) cells deep (`rimTrees`, `rimInView` in ui.js: the map's own tree pictures through `drawTree`, snowy pines on
  winter maps, none where the edge is water, 1.5 cells back on the two sides nearest the camera); the floor (`edgePic`) is the
  edge colour darkening to woodland, fading into a haze (`hazeRGB`, also the screen's background) from `FADE0` to `FADE1`
  cells out; `edgeSeam` softens the edge on the ground, `edgeVeil` and `edgeMist` (drifting wisps) go over the outer woods
  after the units. These trees never burn (owner: keep it so).
  **Since 2026-12-03 (owner: the band "looks like a fence"; RA2-style playable bounds with land going on past them):** no
  more band. Under WebGL the ground goes on past the edge as a mirror of the land just inside (gl.js `edgeGhosts` /
  `drawGhosts`: `EDGE_STRIP` 8 cells; each edge mirrored across it, corners through the corner point so there is no seam;
  the same tile textures, heights fading flat outward; built once a battle, drawn only when the view shows past the edge).
  Water carries on too, waves and all (look.js `waterPastEdge`). `rimTrees` now mirrors the map's own trees within `RIM`
  (8) cells of an edge, jittered and thinned outward, so woods that meet an edge carry on as a few loose clumps and open
  ground stays open. The haze (`edgeVeil`, `edgeMist`) starts `VEIL0` 3.5 cells out. `edgeSeam` is skipped under WebGL;
  the ground shader clamps its sample point to the map (this fixed a dotted sand line along the edge); ground depth has
  `DPAD` room past the map. Looks only: rules, pathing, building and `clampCam` are unchanged. The 2D way (`?gl=off`)
  keeps `edgePic` (the blurred mini-map, no longer darkened to woodland) with the mirrored trees. Ore and gems are sprites
  and are not mirrored (ghost ground shows grass there). `clampCam` keeps the screen's middle up to `EDGE_KEEP` (8)
  cells inside the map. Flame jets and the rally flag are drawn in screen pixels
  (`onScreen`, `screenDraw` in ui.js); the rally line stays on the ground.
- **Village (after the 2026.11.16.3 merge):** `standAt(g, x, y, h, fn)` (art.js) stands old-style pixel drawing up the
  screen at a world spot: villagers, hens, pigeons (in the air at their height), washing lines, a held house's flag and
  pips, structure flags. Banners are drawn as strips along their (turned) wall; the fountain's water and the lamps' glow
  and night lights are at their heights (`add(.., h)` in `drawNight`). Far-view tree blocks: see "Still trees in far views" below.
- **Draw cost on big screens (after 2026.11.17.4, looks only; match a90f56b1, 2560 x 1370 desktop, draw 5 to 13 ms a frame over
  33 min with bursts of 90-110 ms in big fights):** `uprightCtx` did a full `save()` / `restore()` for every upright picture, pixel and
  label (24,000 a frame in a zoomed-out fight); now it only swaps the transform and puts it back, and `drawTree` puts back only what it
  changes. ui.js `draw` also culls trees, rim trees, ore, units, effects and wisps by where they show on the screen (`onScr`), not
  only by the world box round the turned screen (about twice the screen's area), and draws the edge haze, rim and mist only when the
  screen itself shows past the map's edge (`past`). Village, widest zoom, mid-fight: trees drawn 7,700 to 3,400, effects 1,100 to 440.
  Same picture (checked culled against unculled, pixel for pixel on a still scene).
- **Still trees in far views** (after 2026.11.17.7, both modes, looks only; owner: zoomed out on the 2560 x 1370 desktop the game lags all the
  time): past `TREE_FAR_N` (700) trees on screen (back below `TREE_NEAR_N` 550), `isoTreeBlocks` (art.js, from ui.js `draw` after the tree lists)
  draws still trees from cached `TREE_BLOCK` (512 px) blocks of the view plane (the same at every zoom), each the shadows then the trees (living or
  burnt, upright, no sway) whose foot is in it, back to front, made with the game's own `treeShadows` / `drawTree` (`treeFrame` set to still), rim
  woods included. Blocks are drawn before the units, so in a far view a unit behind a tree shows in front of it, and a burning tree (still drawn one by
  one, out of its block) shows its flames over the trees in front of it. A block is redrawn when one of its trees catches fire or burns out; at most
  `TREE_BLOCK_BUILD` (3) are made a frame (the rest's trees drawn one by one meanwhile); unused for 5 s, dropped. `treesInView` / `rimInView` take
  `noShadow`; shadows are drawn by `isoTreeBlocks`. Village at 2560 x 1370, widest zoom: trees drawn one by one 3,266 to 0 (burning ones only), trees'
  share of drawing 64 to 12 ms here (software drawing); with the wind stilled the picture differs only round burning trees.
- **Wrecks, bodies, blown-off turrets in the ground** (after 2026.11.17.19, looks only): `standOnGround` (art.js) draws a mark as it
  looked standing on the view (upright sprites and pixels, `uprightCtx`) into a scratch picture through the view's turn and squash, then into
  the ground through the inverse (nearest pixel), so on screen it matches the live unit. Used by `bakeWreck` (the burnt iso sprites, as
  `drawHusk`; no longer `FLAT_PASS`), `bakeTurret` and `bakeRagdoll` (pools and scorch stay flat on the ground). Before, wrecks showed as flat
  dark slabs and bodies as smears. Old saves' marks redraw the new way. `ground-tiles.js`: tiles still match pixel for pixel.
- **Known bugs:** not tried on a real phone or online; washing lines lie across the screen, not along their house; the
  debrief and Field Manual pictures are unchanged.

## Spy Planes: Soviet Beriev A-50, Allied SR-71 (after 2026.11.18, looks only, both modes)

- Owner's request: the Soviet Spy Plane (power `spy`) is drawn as the A-50 AWACS: `il76Model(pal, true)` (models.js): the Il-76 airframe with a
  solid nose and refuelling probe, the tail glazing faired over, no paratroop doors, and a rotodome on two raked struts over the rear fuselage
  (pale, dark rim and panels, a band of side colour). Sprite key `'Y'` in `hullSprite`; the sidebar cameo
  use it too; the night lights have their own spots (`PLANE_LIGHTS.a50`: the Il-76's wingtips and tail, the beacon moved forward of the dome onto the spine, x 5). Speed, health and size (`r`) unchanged. Not baked (scripted); sprites and ground rebaked for the hash only.
- The Allied Spy Plane is the SR-71 Blackbird: `sr71Model(pal)` (models.js, redrawn from the owner's photo: a needle nose with broad flat chines flaring into the delta wing, big nacelles reaching ahead of the wing with long inlet spikes, tall inward-canted fins with
  a side-colour tip, the tail cone past the wing, matt charcoal with red walkway lines on the inner wing), sprite key `'X'`, cameo, and night lights `PLANE_LIGHTS.sr71` (wingtips, tail cone, spine).

## Recent mechanics (2026.10.31 and .31.1)

- **Defending jets** (`defendBase`, `pickRaider`, `updateAir`): each defending jet takes a raider
  no other defender has, makes one pass (a missile at an aircraft, or the bomb run, sets
  `u.rearming`), flies home, rearms fully and goes out again. Raider ids are in `team.raiders`.
  A jet whose raider dies picks the next free one.
- **Jets fly out to line up** (after 2026.11.12.8, both modes; `u.extT` in `updateAir`): a jet's turning circle (about 210 px
  for a MiG) is wider than its missile range (130), so a raider beside the Airfield was inside it and defending jets
  circled it without firing (owner's report: jets not defending the base). A jet that is closer than 1.6 turning radii
  and not facing the target flies straight out until it has room (2 radii + range + 40 px, at most 3 s), then comes
  round. `jet-defense.js` seeds 11-14: raiders killed 9 to 15, MiGs lost 12 to 10, worst time on a target without
  firing 60 to 16 s.
- **Scrambles are not player orders** (after 2026.11.12.8, both modes): `scramble` launches jets with `commandAttack`,
  which since 2026.11.12.1 marks a player's unit `manual` (`takeOver`), so after the first enemy air raid a player's jets
  sat out base defence and later scrambles (co-op match 265e31c8 / 60025946: York's jets 2-3 kills in 11 minutes). Now
  cleared right after. Staged co-op on Snowbound (two idle player bases with 3 Strike Jets each, two Normal computers):
  jet time defending 54-84 to 163-325 jet-seconds, shots 15-17 to 30-50. **Any game-side caller of the command
  functions on a player's units must clear `manual` the same way.**
- **Anti-air missiles** (`fireWeapon`, `updateProjectiles`): missiles and rockets fired at aircraft
  have fuel of `AA_FUEL` (1.5) times the weapon's range, `SAM_FUEL` (3) for SAM Sites, and burn out
  if the target lands. Missiles at ground targets are unchanged.
- **Infantry lanes** (`assignLane`, `laneOffsetPath`): infantry on a hunt or attack order march
  in their own lane off the route, and a loose wave gets a speed spread (`paceMul`). Each wave rolls
  once; `TIGHT_CHANCE` (0.3) of waves stay tight so V2 blasts still kill big groups.
  Ground vehicles (not Ore Trucks or deployables) get lanes too since 2026.11.03: wider
  (`LANE_VEH_LOOSE` 100, `LANE_VEH_TIGHT` 50) and a pace spread that only slows them. Measure with
  `node tools/sim/infantry-spread.js <repo> <runs> mtank`.
- **Computer on Normal and Hard** (`pincer`, `counter` in `DIFFICULTY`): two-pronged attacks
  (`aiPincerStart` / `aiPincer`: a wave splits, gathers 13 cells off either flank of the target, then
  closes in together) and counter-building (`aiCounter`: `team.counter` = inf / armor / turtle).
  Normal now targets 'weak' and holds bombs for big pushes too.
- **PvP guest must never create entities.** The guest runs effects, and anything an effect spawns
  with `addUnit` takes a low id that clashes with the host's, then `applySnapshot` crashes. Guard
  such spawns with `G.remote` (as `ejectPilot` does).
- **Damaged structures** (`damageModel`, `damagedSprite`, `damageSpots` in models.js;
  `structureDamageFx` in world.js): below 60% and 30% health every structure is drawn from a
  damaged copy of its own voxel model (holes, char, embers, rubble; heads char too), built one at
  a time in the background. Fire, smoke and falling pieces come out of the holes. They run in the
  effects pass, so the PvP guest works them out from the health it is sent and nothing extra goes
  over the network (their timers are in net.js `SKIP`).
- **App icon** is AI-generated (ChatGPT) art; credited in `CREDITS.md`.

## Map "Three Crossings" (after 2026.11.02.1, not released yet)

- `MAPS.river` in maps.js: a fixed layout traced from the owner's design `maps/designs/river.png` by
  `tools/map-from-image.py` (run-length `rows` plus `spawns`). Any map with `rows` is laid out by
  `genLayoutMap` (world.js) instead of the procedural `genMap`: ore fields come from touching ore
  cells, bridges from runs of bridge cells. Same map every game.
- One bridge in the middle; the north and south crossings are shallow fords (`'f'`, `--ford` in the tool):
  terrain 5 like a bridge (walkable) with `G.ford` set, painted in `paintTerrain` as a rocky bed under
  shallow water (`fordStone` lays out lit, rounded stones; a few boulder stamps; ragged edges). No speed penalty. Ford ends with no river up or down stream become bank.
- Gem fields (`gems` in `MAPS.river`, `[x, y, radius]`): one beside each start position, then ten in pairs
  (one per bank) by the bridge, the fords, the flanks and mid-bank. Placed only on open ground.
- Made for 2 v 2 (`teams`: west bank starts 0-3 against east bank 4-7); 2 v 2 itself is not built.
  A 1 v 1 puts one player on each bank (`newWorld` picks from opposite halves of `G.spawns`).
  The layout is not mirrored, so the banks are not exactly equal.
- Its rock (`'#'`) is painted into the ground as brown rocky ridges (`G.cliff` mask, `paintCliffs` in art.js:
  a height field from the cliff cells, shaded by slope, cached per cell). They only block; the game has no
  height or high-ground bonus.

## Jets: gun runs instead of bombs (after 2026.11.13.2, not released, both modes)

- Strike Jet and MiG no longer carry bombs (`bombs`/`bomb` gone from data.js, `u.bombs` is now `u.guns`). They have
  `gun` (`runs` 3 a sortie, `rounds` 14 SA shells of 12, `splash` 9 px, walked `walk` 70 px along the flight line
  through the target): `startStrafe` / `tickStrafe` in world.js, fired when a ground target is within `gun.range`
  (110) and nearly dead ahead, after the missiles. Deadly to infantry, light on vehicles, little against tanks and
  buildings. `strafe` is a host timer (netcore `SKIP`). The Strike Jet model's bombs are gone (sprites rebaked).
  Air-to-air missiles (`weapon2`, no `ground: false` now) are fired at ground targets once the ground-attack ones
  are spent; a jet goes home only when both kinds and its gun runs are used. On the way home it fires them only at aircraft. Headless check: 10 riflemen, one MiG with an Airfield, 90 s: 8 killed.

## Computer air strikes spaced out (after 2026.11.13.2, not released, skirmish and co-op)

- The computer's aircraft went out again as soon as two were rearmed (every 30-60 s). Now `launchGroups` holds them
  until `firstWave` has passed, then `AIR_STRIKE_GAP` (180 s, owner's pick, every difficulty) between jet strikes and
  between helicopter strikes (`team.airNext[kind]`). Its new aircraft no longer take off on their own when built
  (`spawnUnit`): they wait for the next strike. Base defence and scrambles are unaffected.

## OpenRA pace (after 2026.11.13, not released, both modes)

- Owner asked for a slower game, modelled on OpenRA's Red Alert (`mods/ra` rules at normal speed: 25 ticks a second,
  1024 units a cell). **Build time** is cost x 0.024 s (`buildTime` in data.js; was 0.012), as OpenRA's
  `BuildDurationModifier` 60. **Every unit's speed** is OpenRA's Speed x 25 / 1024 x `CELL` (rifle 32, light tank 66,
  medium 42, heavy 38, Mammoth 25, Ore Truck 42, Ranger = Jeep 96, Longbow 87, Hind 66, Strike Jet = Yak 104, MiG 131,
  Spy Plane = U2 219, Transport and Bomber = Badger 105; since 2026.11.13, both modes, Spy Plane 274 and Bomber 131, 1.25x at the owner's request, Transport unchanged). Cash, ore and combat unchanged.
- **Computer timing x 1.5:** `firstWave` 720 (Easy, Normal) / 540 (Hard), `bigFrom`, `waveGap`, the planner `gap`s
  (cap 900 in `aiGap`), `AI_GAP_MIN` 70, `AIR_STRIKE_GAP` 270. `ai-timing.js` 2 Normal games: first waves 535 to
  785 s. `jet-defense.js` seeds 11-12: raiders killed 12 to 10, MiGs lost 5 to 5.

## Flame Tower jet burns (2026.11.14.1, both modes)

- The new Flame Tower (PR #6) draws a steady jet of fire (ui.js `flameJet`). Now the jet does damage too: `flameBurn` in world.js,
  called from `updateBuilding` for a weapon with `jet` (`ftur`: `jet: { dps: 10, width: 7 }`, FIRE warhead). While the tower is
  engaging (target in range, a shot within a reload), every `JET_TICK` (0.25 s) each hostile ground unit within `width` px (plus
  its radius) of the line from the tower along its aim, out to the target, takes `dps x JET_TICK`; the target always does. Shots
  are unchanged. `burnT` is a host timer (netcore `SKIP`). Measured (staged: 10 riflemen or 4 light tanks attacking one tower):
  the burn adds about a quarter to the tower's damage (riflemen: 98 from the burn, 368 from shots; light tanks 12 and 56).
  Fights vary too much from run to run for kill counts to show it.

## Units gather at their own base, rally points, primary buildings (after 2026.11.14.3, not released, both modes)

- Owner's report: a Barracks and War Factory built at an Outpost by an ally's base sent their units back to the main base
  (`scatterSpot` picked a random building of the side). Now `scatterSpot(team, near)` uses only buildings within `BASE_REACH`
  (14 cells) of the producer (or, in `releaseIdle`, of the unit). Computer too.
- **Rally points** (`setRally(b, x, y)`, `b.rally`, `rallySpot`): Barracks and War Factories (`canRally`; not aircraft). New ground
  units go there (still `staged`, so Auto Attack launches them). UI: RALLY (next map tap, `beginRally`), NO RALLY, a dashed
  line and flag from the exit while selected (`drawRally`).
- **Primary building** (`setPrimary(b)`, `b.primary`): `spawnUnit` uses the primary producer of the type, else the newest as
  before. Double-tap the building or PRIMARY on the bar (shown with 2+ of the type); a PRIMARY tag is drawn on it.
- Both are orders in netcore `COMMANDS` (the server must run the same version) and plain fields on the building (saved, synced).
  `node tools/sim/rally.js <repo>`.

## More Airfields and Helicopter Bases build faster (2026.11.14.2, both modes)

- `producerBoost` (world.js) now covers every producer in `BOOSTED` (barracks, factory, helipad, airfield; since after 2026.11.17.9, owner's pick for both modes, Construction Yards for the structure queue, `cat`): `PRODUCER_BOOST`
  1x, 1.5x, 2x, 2.5x with 1 to 4+ of that building. Applies to the computer too. The Field Manual says so for all four.

## Units spread out in a fight (after 2026.11.13, not released, both modes)

- Owner's report: units always balled up when auto attacking or defending. Three causes, three fixes (world.js):
  **Approach spot** (`approachSpot`, `fanR`, `fanAngle`): `engage` used to path every attacker to the target's centre. Now each
  heads for a spot at 0.85 of its range on its own side, turned by `u.fan` (dealt by id) over an arc sized for its group
  (attackers in `atkOn`, or friends within 5 cells; `FAN_GAP_INF` 16 / `FAN_GAP_VEH` 31 px each, at most `FAN_MAX` +-1.95 rad); the bearing is fixed per target (`u.apT` id, `u.apA`).
  **Sliding** (`slideOut`, `SLIDE_MAX` 4 s): a unit that comes into reach beside a friend (within 20 px) steps along to its
  spot; infantry hold fire meanwhile, vehicles fire on the move. **Spacing** (`separate`): ground units keep 1.4 times their radii
  apart from allies, 1 from foes (was 0.85), push up to 3 px a step. **Fire spread** (`atkOn`, `pledge`, `overkill`, rebuilt in
  `buildGrid` each step, not saved): `acquire` and `defendBase` put a unit already as good as dead (next shots of its attackers
  >= 1.2 x its health) `OVERKILL` (3 cells) further back. The new unit fields are in netcore.js `SKIP`.
- `node tools/sim/bunching.js <repo> 10 90` (headless staged fight: Soviet hunters into an Allied base defence; friends within a
  V2 blast of each engaging unit): attackers 7.35 to 3.26 average, 6+ in one blast 67% to 10%, worst 19 to 13 (owner's in-between pick of three tunings shown as
  video: narrow +-1.5 rad / 13-26 px / 1.25 / 3 s gave 3.87, 19%; wide +-2.4 / 20-36 / 1.5 / 5 s gave 2.7, 4%);
  defenders were already about 2.4. Defenders kill more (7-8 of 24 attackers, was 6): the attackers still win every run.

## Soldiers drawn at 65%, front rank fires first (after 2026.11.18, both modes)

- **65% soldiers** (owner's pick after comparing Red Alert's real sprites, looks only): `INF_SCALE` (data.js) 0.65. `infSprite` renders the voxel models
  at that scale (`renderVox` option `fit`: offsets in the scaled picture's pixels); muzzles, `aimY` / `aimH`, recoil, flashes, ragdolls (`RAG_PTS` scaled,
  thinner limbs, smaller head), dropped weapons, blood pools, corpses, paratrooper shadows, selection brackets, health bars and rank chevrons follow.
  Sidebar pictures and villagers unchanged. Positions, ranges and spacing unchanged. Sprites rebaked.
- **Front rank** (owner's pick, both modes; the server must match): a soldier coming into reach in a crowd used to step out to his spot round the
  target (`slideOut`) for up to `SLIDE_MAX` (4 s) without firing. Now `frontRank(u, t)` (world.js) lets one with no friend in front of him (within
  `FRONT_NEAR` 30 px, nearer the target by `FRONT_GAP` 4 px, within `FRONT_CONE` 1.1 rad of his line to it) fire at once; only those behind step out first.
  Decided once per target (when `slideT` is 0). Staged 12 v 10 riflemen in sight, 12 seeds: wait from in reach to first shot 1.6 to 0.8 s, soldiers waiting
  over 0.8 s 4.4 to 2.9. `bunching.js` 4 x 90 s: attackers 3.44 to 3.64 friends in a V2 blast, 6+ 12% to 15% (a narrower cone, 22 px / 0.6 rad, gave 4.18 / 23%).
- Under consideration, not built: soldiers packed 3 a cell (formation gap 14, friendly soldier spacing 1.2 radii; MP4 shown to the owner).
- **Group moves stay as they are** (owner, after an MP4 of ours beside a Red Alert-style mock-up: soldiers setting off one by one in a file and packing
  five to a cell round the tapped cell). `formationSpots` (16 px square grid) and the spacing are unchanged.

## Saved online co-op battles (2 v AI, 3 v AI; not released, online co-op only; the server must match)

- Owner's picks: kept online, autosave plus "Save and leave", the leader seats players, a missing player's side can go to the computer.
- **Server** (server.js `Saves`, `saveBattle`, `loadSave`): a co-op battle gets `R.saveId` at start and is saved (`SaveGame.freeze` of the room's `G`,
  gzipped, about 40-200 KB) every `SAVE_EVERY` (120 s), when a player drops (the hold starts), when the room closes with everyone gone, and on `savequit`
  (any player: saves, sends `saved` with their name, closes the room, battle reported `how: 'saved'`). A battle that ends deletes its save. Stored in Supabase
  `coop_saves` (`supabase/coop-saves.sql`, applied 2026-11-18; server token functions like server.sql, 60 days kept), in memory without `SERVER_TOKEN`.
- **Who:** phones send `pids` (a signed-in account's id, `Account.uid`, and the phone's `Report.device`) with create and join. The leader's `saves` lists the
  newest 8 saves any player in the room was in; `load` sets `R.resume`: mode, map, difficulty and factions are fixed, each player sits in their old place
  (by pid), an empty human place shows whose it was (`had`) and the leader can give it to the computer (`mate`, any open player place). Saved again, that side
  stays the player's (`human`). Starting: `SaveGame.adopt` (save.js, the old load's fixups as `revive`; save.js is now in headless.js's SCRIPTS) rebuilds `G`,
  each side is set to player or computer, peers get a full resync, `start` carries `save` and `resume`.
- **Phones:** lobby "Saved co-op battles" (leader), a "Continuing a saved battle" note, Continue battle; pause menu "Save and leave" (tap twice, `Net.canSave`);
  on `saved` everyone goes back to the online page with a note (`UIBridge.saved`, `Report.park`: the match row stays open). A phone that played the battle
  carries on its own match row (`rh-coop-matches` in localStorage, `Report.resume(.., 'pve', partner)`).
- **Marks of battle:** the server records none (`HEADLESS`), so in a co-op battle netcore.js keeps every relayed decal (scorch, crater, rubble, wreck, pads) as
  `[name, packed args]` in `G.keepMarks` (newest `KEEP_MARKS` 8000; a 15-minute 3 v 3 makes about 2,600, 160 KB, 52 KB gzipped), saved with the battle; on
  continuing, the server sends them in one `marks` message and each phone draws them as relayed decals. Not kept: bodies and blown-off turrets (made on each
  phone by its effects), burnt trees' looks. A save from another version loads as skirmish saves do.
- `node tools/sim/server-coop-save.js <repo>` (raw sockets) and `node tools/sim/coop-save-ui.js <repo>` (two browser pages). Not yet tried on real phones or with the live table.

## Recent mechanics (2026.10.31.2)

- **Map:** "A Bridge Too Far" (`MAPS.bridge`, `src/maps.js`), 144 x 144 cells (`MAP` in data.js). The
  layout scales from an 88-cell design (`K`, `S96`, `FR` in world.js). Ore fields grow with the map
  (`FR` = MAP / 112, inner edge unchanged so building ground is kept); gem fields stay small. Four gem
  fields (two per side, the second out by the lake ends). Pictures in `maps/*.png` come from
  `node tools/make-map-previews.js <repo>`; rerun it after any layout change. The sims tap Skirmish,
  then Start on the map screen (`#maps [data-map-go]`).
- **Saves** record `size: MAP`; a save from another map size is ignored (Continue hidden).
- **Rangers:** `heliOnly` weapon flag (can hit helicopters, not jets, see `canHit`), fire every 1.3 s. The
  computer's home guard (`aiHomeGuard`) no longer counts them as anti-air.
- **Pilots** that come down on water drown (`landChute`).
- **Decided to leave:** helicopters answer base-defence calls only for raiders within 32 cells
  (`bd` in `defendBase`) while jets have no limit; the owner likes distant bases calling jets.
- **Possible follow-ups:** move the second gem fields further from start positions 2 and 6; push ore
  fields about 2 cells clear of the 14-cell building circles; record the map in match reports; check
  performance on a real phone and a long `pvp-air-inf.js` run on the 144 map; per-map `MAP` size
  once a second map exists.

## Released in 2026.11.02 (also damaged structures and the SAM pit)

- **Service Depot** (`depot` in `BUILD_DEFS`, `commandRepair` / `updateRepairOrder` in world.js): 1200
  credits, needs a War Factory, both modes. Ground vehicles drive onto its pad (the `exitCell`, drawn by
  `padDecal`) one at a time (`depot.svc`) and are repaired at the aircraft-pad rate and price; others
  wait beside it. REPAIR button for damaged vehicles, or tap the depot. Out of money, Ore Trucks leave
  at once and the computer's vehicles after 8 s. The computer builds one on every difficulty and sends
  damaged vehicles (only while it has over 400 credits, at most 4 queued per depot).
- **Win rule:** a side loses when it has no production building (`PRODUCTION`: cy, barracks, factory,
  helipad, airfield) and no Mobile Construction Yard (`mcvsOf`) left (`inTheFight`, `checkWin`). Once a
  side has no production building, the enemy is told where its Mobile Construction Yards are
  (`lastStand`, also in `enemyBaseKnown` and `aiWaveTarget`). Sims end games by destroying every
  production building.
- **Mobile Construction Yard** (`mcv` in `UNIT_DEFS`, `deploys: 'cy'`, `mcvModel`): 2500, needs a Service
  Depot, deploys anywhere with the Mobile Outpost's `deployFob`. The computer builds one only to replace
  a lost yard (`aiDriveMcv`: drives home, tries further out if it cannot unpack).
- **Computer outposts** (Normal and Hard): `ai.expand`, `ai.outpostGuns`, 1 to 3 refineries per
  Outpost (`o.refWant`, `o.refineries`), `defMax` up by 3.

## Camouflaged Pillbox (after 2026.11.02.1, both modes)

- The Allied Pillbox has `camo: true` in data.js. `camoHidden(b, viewer)` (world.js) is true for an enemy
  structure that is not `exposed`. Hidden means: not drawn, picked or shown on the minimap
  (`visibleToPlayer` in ui.js), not chosen by `acquire` or `targetable` (so the computer's attack logic
  ignores it), and the host never sends it to an online guest until it is exposed (`shown` in net.js).
- Exposed for `CAMO_REVEAL` (4 s) after an enemy ground unit comes within `CAMO_DETECT` (3 cells), after it
  fires, or after it takes damage. Always exposed while under construction. `exposed` is synced;
  `revealT` is a host timer (in net.js `SKIP`).
- It leaves no dirt pad (`addBuilding` skips `bibDecal` for `camo`). Its roof takes the colour of the
  ground (`groundColour` in art.js, `camoPal` in models.js): grass, dirt or a mix, in quarter steps.
- Tested with throwaway scripts: hidden/exposed/hidden again, and an online host/guest pair (the guest
  has no entry for a hidden host Pillbox, gets it when exposed, keeps `exposed` current afterwards).

- **One burst kills a Rifleman, with splash (after 2026.11.26, not released, both modes, owner's pick):** bullets 9 to 23 damage, `splash: 14`
  (the rifle bullet splash in `fireWeapon`), and its own warhead `PB` (inf 1.0, everything else SA x 9/23, so vehicles, buildings and
  aircraft take what they did before). Infantry go prone on the first hit, so all 5 bullets are halved: 5 x 23 x 0.5 x 0.9 = 51.75 at the
  lowest roll, enough for 50 health (Rifleman, Grenadier, Engineer); not MG Teams, Specialists, veterans past the first rank or men behind
  sandbags. Checked with a throwaway script: a lone rifleman died to the first burst 6 of 6; a Ranger took 24 to 26 per burst as before.

## Errors and ping in a match (2026.11.04.1)

- The main loop (`frame` in ui.js) runs each part (update or `guestStep`, `hostTick`, draw, sidebar,
  radar) inside `guard`, and asks for the next frame first, so an error no longer freezes the game.
  Errors go to `Report.oops(where, e)`, with uncaught `error` and `unhandledrejection` events too: up to 6
  distinct ones per match, with a repeat count, end up in the match's `stats.errors` (sent with the
  heartbeat and the result). Find them with `select id, stats->'errors' from matches where stats ? 'errors'`.
- **Ping** (net.js `notePing`, `noteFrame`, `netStats`): each phone records its ping over the battle
  (average, worst, share over 250 and 500 ms) and per minute of battle (ping, worst, this phone's real
  frames per second, frames over 100 ms, units alive) in `stats.net`. High ping with low host fps in big
  fights means the host phone is overloaded; high ping at any battle size means the route between phones.
- **Frame rate in every battle** (after 2026.11.12.1, skirmish and online): `Report.noteFrame` (called from ui.js `frame`)
  keeps per-minute figures in `G.perf` (saved with the game), sent as `stats.frames`: `cores`, `w`, `h`, `dpr`, and per
  minute `fps`, `slow` (frames over 50 ms), `long` (over 100 ms), `worst` (ms), `upd` / `drw` (average ms a frame spends in
  the simulation and in `draw`), `jumps` (camera moved over half a screen in one frame, e.g. a minimap tap), `wait` (frames
  with ground tiles still painting on screen) and `units`; since 2026.11.12.4 also the worst of each part (`wu` simulation,
  `wd` draw, `wg` the ground's update, `wo` sidebar and radar, ms), `gnd` (average ms in the ground), `tiles` (finished)
  and `lx` (frames over 100 ms mostly spent outside the game's code: the browser collecting memory or compositing), and
  `lf`: the first 4 frames over 100 ms each minute, part by part, put down to the frame before the gap (`t`, `gap`, `upd`,
  `drw`, `gnd`, `spr` / `sprN` new sprites made and how many, `oth` sidebar and radar, `tiles`, `units`). Query:
  `select m->>'m' min, m->>'fps' fps, m->>'long' long, m->>'worst' worst, m->>'upd' upd, m->>'drw' drw, m->>'jumps' jumps, m->>'wait' wait, m->>'units' units from matches, jsonb_array_elements(stats->'frames'->'minutes') m where id::text like '<id>%'`.
- **Drawing by part** (after 2026.11.17.6, both modes, reports only): ui.js `draw` laps its parts into `drawParts` (art.js): `gnd` (ground,
  ore, wrecks), `list` (tree shadows, lists, sort), `tree`, `bld` (structures, houses, walls), `unit`, `misc` (village props, folk, hens),
  `edge` (haze past the map), `fx` (shots, effects), `air`, `bars` (bars, labels, shroud), `blit` (the view put on the screen), `night`,
  `wthr`, and counts `nTree`, `nUnit`, `nFx`. Each minute has `dp` (averages, ms) and `dw` (the minute's slowest drawing frame, with `t`);
  zeros are left out, and `dp` is trimmed first when a report is too big. The parts add up to `drw`. Since 2026-11-25 (after
  2026.11.25.3) also `tsh` (tree shadows and far-view tree blocks, were in `list`), `crag` (crags found and made, were in `list`)
  and `gpu` (with WebGL: the recorded frame handed to WebGL and its light pass, were in `air`); with WebGL `air` is now only
  aircraft and birds, `wthr` the lamps, night lights and weather, `bars` the HUD. Older reports' `air` is mostly `gpu`. Query:
  `select m->>'m' min, m->>'drw' drw, m->'dp' avg, m->'dw' slowest from matches, jsonb_array_elements(stats->'frames'->'minutes') m where id::text like '<id>%'`.
- **Joining** (net.js `listen`, `knock`, `dropAttempt`, `retryable`; 2026.11.04.2):
  a connection attempt that fails before the lobby connects no longer kills the host's room. The host drops
  it and keeps listening, and a new hello replaces a stale attempt (before, the retry got "already has two
  players", so the host had to start a new room). The guest also keeps host ICE candidates that arrive
  before the offer. `tools/sim`-style check: a ghost guest that never answers, then a real guest.
  Still open: only STUN is configured, so some mobile networks may need a TURN relay.
- Added after PvP match 67484441 froze at about 22 minutes on both phones (stuck picture, no message,
  shortly after a big Auto Attack). Its cause is still unknown: look at `stats.errors` after the next one.

## Dedicated server and team battles (branch `claude/dedicated-server-2v2`, not released yet)

- **Server** (`server/server.js`, run in Node by `headless.js`: the game scripts in a `vm` context with stub
  canvases; their `const`/`let` names are read with `ctx.get('G')`). One context per room. Rooms by 4-letter
  code, up to 4 seats; seat 0 leads (picks battle, map, co-op difficulty). Battle runs at 30 steps a second,
  snapshots 10 a second per player (`NetCore.snapshots`). Holds while a player is away; after `WAIT_LIMIT`
  a 1 v 1 is lost, and in a team game the computer takes over the side (`handOver`, also on surrender); an
  alliance with no players left loses; if every player is gone when the wait runs out, the room just closes with no winner (`tick`). The server sets `G.me = -1` so every side's announcer lines go out.
- **Phones:** `net.js` tries `SERVER` (`wss://red-horizon-rts.fly.dev`, `?server=<url>` to override,
  `?server=off`) for 7 s on Host or Join; failing that, or on a version mismatch, 1 v 1 goes phone to phone
  as before. On the server both phones are guests (`role === 'guest'`), `lobby.via === 'server'`.
- **Machine size:** `performance-1x` (dedicated CPU, 2 GB) since 2026-11-05. On `shared-cpu-1x` a co-op battle
  (match 81ea382d, ~470 units) became a slideshow: a shared CPU is held to 6.25% of a core once its burst balance
  (5 s at each wake) is spent, and a 4-sided battle needs about a third of a core by mid-game. Billed only while
  awake. The beat and each battle's `perf` report CPU use (`cpu_pct`, `cpu_peak_pct`, machine in `CPU_KIND`).
- **Fly.io:** app `red-horizon-rts` (change it in `fly.toml` and `SERVER` together if taken), one machine
  (rooms are in memory), sleeps when idle and wakes on the next connection. Health: `GET /` returns the
  version and room count.
- **Automatic deploy (2026-12-26):** `.github/workflows/server.yml` deploys when a new `src/version.js` reaches `main`
  (`tools/release/server-ready.sh`: waits for Pages up to 30 min and for battles to end up to 3 h, then checks the live version).
  Run it from the Actions tab for a server change without a new version. Secret: `FLY_API_TOKEN`, a deploy token for this app only.
- **Deploying the game server by hand (fallback):** the environment's setup script installs `flyctl` (in `~/.fly/bin`) and
  `FLY_API_TOKEN` is set in sessions. From the repository root: `flyctl deploy --remote-only --depot=false
  --ha=false`. `--depot=false` because Fly's default builder (Depot) rejects the session proxy's certificate;
  `--ha=false` keeps one machine. Then check `curl https://red-horizon-rts.fly.dev/` shows the new version.
  The app was created (personal org, `dfw`) and first deployed on 2026-11-04 from this branch.
- **Stats page reports** (`rpc`, `beat`, `reportBattle`, `noteError` in server.js; tables and functions in
  `supabase/server.sql`): with the `SERVER_TOKEN` Fly secret set, the server sends a status beat every minute
  (`server_status`: version, rooms, battles, players, memory, step time) and a `server_battles` row when a battle
  starts and when it ends (mode, map, players, winner, `how` incl. `abandoned`, up to 6 errors, `perf`: step ms,
  slow steps over 33 ms, peak units, snapshot KB/s per player, time held). Supabase keeps only the token's SHA-256
  (`server_secret`); the functions refuse any other token, and the tables are not readable through the API. Without
  the secret (tests, local runs) nothing is sent. The owner's stats page shows them in its "Game server" section.
- **Teams in the simulation:** `newWorld(..., sides)` takes up to four `{ faction, ally, ai, name }`. Sides
  with the same `ally` are a team: `hostile(a, b)` is the enemy test everywhere (never compare `team`
  directly for enemies), `alliedSides`, `foesOf`, `enemyUnitsOf`, `enemyBuildingsOf`. Allies share one fog
  array (`G.fog[a] === G.fog[b]`; save.js joins them up again on load). `enemyOf(team)` is the enemy side
  the AI fights now (nearest still in the fight, kept 20 s). A side with nothing left is `out`; the battle
  ends when one alliance is left, and `G.over.winner` is an **alliance** number (in a 1 v 1 the same as
  the side). In a 1 v 1 each side is its own alliance (`ally = id`), so old behaviour is unchanged.
- **Modes:** skirmish 1 v 1 or 2 v 2 (you and a computer ally; the map screen's `data-mode`); online
  `1v1`, `2v2` (four players) and `coop` (two players against two computer sides, reported as `pve` with
  its difficulty). Team games need the server. A 2 v 2 skirmish never offers the leaderboard.
- **Performance** (found with 4 sides): `G.grid` buckets entities every step (`buildGrid`, `nearBuckets`)
  so `acquire` only looks nearby; a unit with a second weapon and nothing in reach waits 0.3 s before
  looking again (it searched every frame). A 2 v 2 of four Hard computers peaks around 440 units and
  8 s of CPU per game minute on the dev container.
- **Team extras (2026.11.04.5):** teammates of the same faction get a second colour (`team.variant`, `FACTIONS[f].alt`, `drawVar` in models.js, set per draw in art.js); "Ally defeated"/"Enemy defeated" have voice clips (rendered with `scripts/make_voices.py`'s pipeline, Kokoro model from the kokoro-onnx releases); the debrief compares your whole alliance with all foes; the ALLY button (`setAssist`, `defendAllies` in world.js, `team.assist`, `u.garrison`/`u.assisting`) garrisons an ally's base, and computer allies help defend (Normal and Hard, ground units only).

## Beaten in a team game (after 2026.11.05, both modes)

- A side with no production left is `out`, but the battle goes on while an ally is in it. The phone then shows a card
  (`beaten` in ui.js): **Keep watching** (`G.watching`; `G.seen` becomes this device's own all-revealed array, the
  shared ally fog is untouched; online `Net.watch()` sends `watch`, and the server's peer gets `watch`, so `snapshot`
  in netcore.js sends the whole map) and the alliance's result counts; or **Debrief**: a loss now with `how = 'out'`
  (online `Net.surrender('out')`, the server's `handOver(.., 'out')`).
- The server sends a player it hands over (surrender or beaten) an `end` with the battle's log, so their debrief and
  match report have graphs (before, match a858b156 had none).
- Snapshots also carry the debrief log as it grows (`s.log` in netcore.js `snapshot`, applied in net.js `applySnapshot`),
  so a phone that ends a battle on its own (it could not reconnect) still has its graphs.

## Map "Crossroads Village" and village houses (after 2026.11.16, not released, both modes)

- `MAPS.village` in maps.js: grassland, **144 x 144**, `teamSize: 2`, 4 starts (west 0-1 against east 2-3), laid out by
  `python3 tools/make-village-map.py` (no design picture: one quarter worked out in code and mirrored both ways; it prints
  `spawns`, `gems`, `lots` and `rows` to paste over the entry). Big lakes on the north and south edges push west-east
  traffic through or beside the village (with plain ponds there, 14 minutes of computer play never fought in it).
  **The lakes reach the village** (owner's pick of A, after the first test: the computer hugged the water and almost never fought in the
  village): each lake has a stub down to the village's outer lane (`VARIANT=a`, now the generator's default; `old`, `b`, `c` for the other
  layouts), and the shore road is gone. Before, west-east armies took the open strip between lake and village; C (woods in the strip) did
  not work because the shore stays walkable. 12-minute 4-computer Hard games, units killed inside the village: seed 21 8 of 269 (3%) to
  165 of 327 (50%), seed 22 151 of 335 (45%) to 181 of 373 (49%); houses hurt 6 / 16 to 19 / 24. The routes along the north and south
  edges now run along the village's outer lane and the gate gems.
  **Ore** (owner: "add more ore", after 2026.11.16): four fields per start (three by the base, one forward toward the village),
  about 449,000 ore in all (224,000 per alliance's half; Three Crossings 197,000), and 8 gem fields (4 at the village's north
  and south gates, 4 beside the side ponds, moved off the water), about 48,000. Every field reachable from a start.
- **Houses** (`village: true`, `lots` = building plots `[x0, y0, x1, y1]` between the lanes): `genVillage` (world.js, called
  from `genMap` after `genLayoutMap`) rolls them from the battle's seed, so every battle has its own village and every copy
  (online guest, server) the same one with the same ids. One church (`church0`/`church1`: tower toward the square) on a
  plot beside the square, then houses of 2x2 to 4x2 along plot edges with a cell of yard all round.
- Like a bridge span: `kind: 'house'`, `team: -1`, `def: HOUSE` (data.js), **not in `G.entities`**, in `G.byId`
  (`registerSpans` and save.js put them back). Standing, its cells are `G.block`; down (`collapseHouse`), open, with
  rubble and smoulder marks. Hurt only by `houseBlast` (shells, rockets and missiles hitting the ground within
  `HOUSE_SPLASH` 12 px; artillery, V2, grenade, flame and bomb blasts within their splash) and by ATTACK GROUND on it
  (`commandAttackGround` picks `houseAt`). Never auto-targeted. Health 150 + 70 per cell (max 1000), church 1400.
- **Looks:** `type` is `'hv:<kind>:<w>:<h>:<look>'`; `houseModel` (models.js) rolls the whole design from that text
  (plaster, brick, stone or timber walls, one or two storeys, gabled or hipped tile, slate or thatch roof, windows,
  shutters, door, chimney, fence, garden) and `houseStructure` registers it in `STRUCTURES`, so `damagedSprite` works as
  for any structure. `HOUSE_LOOKS` (6) looks per footprint a battle. Not baked (made at run time). `houseFx` adds fire and
  smoke below 30%. Drawn in ui.js `draw` sorted with units, on explored ground (`houseSeen`), and on the radar.
- **Online:** snapshots carry `hv` (every house's health, 0 = down) whenever one changes; `applyHouses` on the copy.
  The server must run the same version.
- `node tools/sim/village.js <repo>`: same seed same village, blocking, reachability, no fire unasked, blast damage, ordered
  attack and collapse, the online copy and snapshot, a 14-minute computer 2 v 2. Save and continue checked in a browser.
- **Garrisons** (owner OK'd, both modes): `commandGarrison(units, house)` / `commandExit(units)` (netcore `COMMANDS`). Armed
  infantry (not Engineers) walk to `besideSpot` and `enterHouse` (`updateEnterHouse`): `u.inHouse` = the house, `h.team` /
  `h.n` (one side at a time, up to `h.cap`: 3-6 by size, church 10, fountain 0). Inside, the soldier stays an entity at the
  house's middle (enemies can aim at him; grid, fog and saves as usual) but is hidden (ui `visibleToPlayer`, box select,
  radar skip `inHouse`), skipped by `separate`, and runs `updateGarrison` instead of moving: fires with `GARRISON_REACH`
  (1 cell + half the house) more range. `damage` on him hurts the house in full and him by `GARRISON_COVER` (0.3). Any
  other order: `updateUnit` calls `leaveHouse` (out by `houseDoor`, south side first) and re-paths. `kill` leaves first (the
  body falls in the doorway). `collapseHouse` throws the garrison out, `GARRISON_FALL` (35%) of their health lost.
  UI: infantry selected + tap a house = go in; tap your held house = select its garrison; EXIT on the bar; enemy-held
  house tapped with fighters = attack it. A flag in the side's colour on the roof, a pip per soldier for your alliance,
  side colour on the radar. Snapshots: `hv` entries are `[health, side, count]`.
- **Shots from the windows** (owner's request, looks only): `muzzle(src, t)` for a garrisoned soldier is `windowSpot` (world.js):
  a window on the wall facing the target (FORT_INFO `wins` on the south and east faces, mirrored to the north and west walls;
  `box` = the walls), one of the two nearest by unit id, else the middle of that wall. Tracers, rockets and the MG Team's
  smoke start there. The server builds `houseModel` once per house type to learn its windows. Incoming fire still aims at
  the house's middle.
- **Garrison fixes** (owner OK'd, both modes; the server must match): soldiers inside fire full bursts (`shoot` in `updateGarrison`).
  `damage(.., splashed)`: a garrisoned soldier caught in a blast passes nothing on to his house when the house is hit on its own
  (`houseBlast` after shell, grenade, artillery and V2 blasts, `splash`), or a `Set` so each house is passed on once (jet strafing,
  falling debris, the Flame Tower's jet); before, a house of 4 took one grenade 5 times. Bullet splash (rifles, MG Team) skips
  soldiers in houses (the walls), since all of them stand on the house's middle. Staged (Crossroads Village, 3 riflemen and a
  Rocket Soldier inside, 6 runs, 90 s): 7 riflemen + a Grenadier attacking left 7.2 alive and killed the whole garrison before;
  now none left, 3.7 of 4 inside survive. 4 riflemen + 4 Grenadiers: 0.8 attackers left, 1.8 inside, the house fell once;
  8 Grenadiers take the house 4 of 6 times. Grenadiers, artillery and ATTACK GROUND are the answer to a held house.
- **Fortified look** (owner's request, RA2 garrisons as reference only): a held house is drawn from `fortSprite(type, stage)`
  (models.js `fortifyModel`: the house's own model, damaged or not, padded by `FORT_PAD` 10 px, with a two-tier sandbag
  wall round the plot (gap at the door), two coils of barbed wire on posts outside, bags in the windows up to a slit,
  ammunition boxes by the gate). Made in the background (`pumpFort`); the plain house shows until it is ready.
  `FORT_INFO` (filled by `houseModel` / `churchModel`) holds the door, windows and flag spot (roof ridge, church tower).
- **Computer** (`aiGarrison` in ai.js, `AI_GARRISON` Normal 2 / Hard 3 houses, from minute 4, every 15 s): idle staged
  infantry, 3 a house, in houses on its own half nearest the enemy. Its waves never take them (not staged).
- **Village life** (looks only, no network; skipped on the server, `G.me < 0`): a fountain (`fountainModel`, 4x4 house kind
  `fountain` in the middle of `square`, destructible, water drawn by `fountainWater`); `G.props` (`villageProps`): street
  lamps from MAPS `lamps` (glow, `lampGlowPic`), market stalls and benches on the square, barrels, crates, hay, carts;
  knocked over (`knockProp`) by blasts and passing vehicles (`villageLife`); chimney smoke from about 2 houses in 5
  (`m.chim` of the house model); pigeons (`G.birds`, `birdFlocks`, `flyBirds`, art.js `drawBirds`) round the fountain and on
  the church roof that take off at units, shots and blasts and come back after 20-45 s.
  More (after 2026.11.16, owner's "more life"): **villagers** (`G.folk`, `villagers`, `moveFolk`, art.js `drawFolk`: up to 16
  pixel figures walking `streetNet`, a graph of the lamps plus a ring round the fountain and points along the square's
  edges, joined where the straight line is clear) who run into the nearest free house (`scareFolk`) when an armed unit
  comes within 200 px or a blast within 260 px, and come out 25-55 s later once `G.calmAt` has passed; **hens** in four
  yards (`hens`, `moveHens`, `drawHen`) that scatter and come back; **washing lines** (`laundry` props in front of about
  3 houses in 10, swaying with `windNow`, hidden while the house is held); **sounds**: the church bell tolls 3-5 times
  every 2-3 minutes while calm and not held (`bell` in audio.js), sparrows chirp in the square (`chirp`). All looks and
  sound only, worked out on each phone (effects pass, `G.inFx`, so the host relays nothing).

## Map "Frostlight Valley", a 3 v 3 winter map with five villages (after 2026.11.17.14, not released, both modes)

- `MAPS.frost` in maps.js: **216 x 216**, `teamSize: 3`, west (starts 0-2) against east (3-5), `theme: 'snow'`, snow weather (0.6), `daynight`.
  Laid out by `python3 tools/make-winter-map.py [--png out.png]` (prints `squares`, `lamps`, `spawns`, `gems`, `lots`, `rows` to paste over the
  entry): every feature is listed for the west and turned half round the middle (`P`), and the tool asserts the halves match.
  Three roads (north, middle through a pass between two hills, south), a market town in the middle, a village on the north and south roads,
  two hamlets on the diagonal roads; frozen lakes between the routes. Lamps along every village lane and beside the main roads.
- **Hills:** the game has no height. A big blob of rock paints as a flat dark mass (`paintCliffs` saturates), so a hill is a ring of cliff
  (`'#'`) round woods and crags. Narrow ridges paint well.
- **Several villages** (`squares` in MAPS instead of `square`; `villageSquares(m)` in world.js): a fountain, market and pigeons on each square,
  a church on a 4 x 6+ plot within 3 cells of each square, villagers 8 + 8 per village (max 48). Crossroads Village rolls exactly as before.
- **Snow on roofs:** on a `snow` theme map house types end in `:s`; `houseModel` builds the plain house and `snowCover` (models.js) whitens the top
  of every voxel column from z 3. Fountains are left as they are (their water still shows).
- Checked: all six starts connect; `teams.js <repo> 1 10 frost 3v3` no errors, 74 s CPU, ~830 units by minute 8 (no waves yet by 10 min);
  `village.js` passes. Ground baked (`grounds/frost/`, ~8 MB); sprite manifest hash only (no pictures changed).

## Crossroads Village: day and night, rain (after 2026.11.16, both modes)

- **Superseded (owner, 2026-11-30):** Crossroads Village is a dry day map now; see "No weather, day maps only".

- `daynight: true` in `MAPS.village`. **Looks only:** `dayNight(t)` (art.js) gives `night` and `warm` (dusk/dawn) from the battle
  clock, a `DAY_LEN` (720 s, owner: "a little faster" than 900) day starting at `DAY_START` (0.3, morning): dusk about 5 min in, about 5 min of night, then dawn.
  Every phone has the same hour. `drawNight` (from ui.js `draw`, before the weather) multiplies an amber tint at dusk and
  dawn, and at night lays a dark blue layer (`nightCv`, up to 62%) with holes cut where there is light (`lightPic`): street
  lamps, about 3 in 5 house windows (`FORT_INFO` windows), every finished building, fires, blasts, bolts and bolt fires, then
  a faint warm glow over them. Lamps glow faintly by day (`nightLevel`). Sight, fog and combat are unchanged.
- **Aircraft lights** (after 2026.11.17.2, looks only): `navLights` (art.js, end of `drawNight`) draws every visible aircraft's lights over
  the darkness: red and green wingtips, a double-flash white tail strobe and a pulsing red beacon on planes; a beacon, tail light and
  side lights on helicopters. ui.js passes `visibleToPlayer` so hidden enemy aircraft stay hidden.
  The Bomber's lights come from its own model (`PLANE_LIGHTS`: B-1 / Tu-22M swept wingtips, fin top, spine; heights x `VK`); before, the
  generic transport spots left them floating off the wings.
  The paratrooper transports likewise (`PLANE_LIGHTS` c130 / il76, after 2026.11.17.6): the generic spots put the wingtips 22 px out
  near the ground (2 px up) while the wings are 24-25 out and 7-9 voxels up (the Il-76's swept well back), so the lights hung below the wings.
- Villagers walk home at nightfall (`dark` in `moveFolk`, `v.slow`) and stay in until morning; sparrows only by day.
- `weather: { kind: 'rain', chance: 0.5 }` as on Lakeside: rain, lightning and the bolts that land (gameplay, both modes,
  server must match). `boltStrike` can now hit a village house too (it burns for 10% of its health like a building).

## Map "Berlin", a 3 v 3 divided city (contributor's map by JGFortanelli, not released, both modes, needs the owner's OK)

- `MAPS.berlin` in maps.js: **200 x 200**, `teamSize: 3` (2 v 2 and 3 v 3), west of the city (starts 0-2) against the east (3-5),
  `daynight`, concrete bridges, no weather (no rain without the owner's word). Laid out by `python3 tools/make-berlin-map.py [--png out.png]`
  (prints `squares`, `lamps`, `spawns`, `gems`, `lots`, `rows` to paste over the entry); every feature is listed for the west and turned
  half round the middle, and the tool asserts the halves match. An original layout after the city's Cold War geography, nothing traced.
- **The Wall:** a jagged line of concrete pieces (`'W'` in the rows: a track cell with a piece of the walls layer on it) from the north
  edge to the south, one cell thick (laid as diagonal and straight runs, like a player's `wallLine`) and right down to the water where the
  Spree crosses it, with a bare death strip either side and floodlights (`lamps`) along it. Four checkpoints open it (`GAPS`), two north
  and two south of the river. Sealed otherwise (flood fill with the checkpoints shut reaches no east base).
  - The pieces belong to nobody: `G.wallTeam` = `WALL_NEUTRAL` (15, data.js; no side has that id, and netcore packs a side in 4 bits).
    Concrete's health (300); anyone can shoot one down with Attack ground (tapping a piece with fighters selected orders it, ui.js),
    nobody can sell one, and the computer never targets it (units on Auto Attack only shoot through *hostile* walls, and the
    checkpoints mean they are never walled off). Three Medium Tanks take a piece down in about 5 s.
  - `mapWallCells(m)` (world.js) lists a map's `'W'` cells; `genLayoutMap` lays them at its very end (it rebuilds `G.block` from the
    ground partway through, which wiped them when laid earlier). Online, the remote copy lays them too, so netcore seeds `P.wallSent`
    with them and sends only changes (a piece shot down out of sight goes when the cell is next seen).
  - Gameplay change for both modes (the server must match): needs the owner's OK.
- **The Spree** winds from the Havel lake (west) to its twin lake (east), two concrete bridges on each side of the Wall. It runs straight west-east with smooth banks for a few cells either side of each bridge, so each bridge is a clean north-south rectangle of deck cells: on a slanting stretch the run came out a parallelogram, which genLayoutMap drew as a slab lying along the river. Six districts
  (`squares`, 117 plots, about 175 houses a battle), the Tiergarten and its twin park (woods with paths), the old airfield (open ground,
  a runway road) south-west and its twin north-east.
- Checked: all six starts connect (flood fill from each base); `node tools/sim/teams.js <repo> 1 8 berlin 3v3`: no errors, 38 s CPU,
  ~700 units by minute 6 (no waves yet by minute 8, as on Frostlight Valley). Ground baked (`grounds/berlin/`, ~6 MB), crags baked
  (`cliffs/berlin/`, `cliffs-hd/berlin/`), picture `maps/berlin.png` (make-map-previews.js), both in `ART`/`FILES` in sw.js.
- **Copper Bluffs graphics** (contributor's change by JGFortanelli, branch `friend/berlin-reskin`, looks only): `MAPS.berlin` carries
  the same look flags as Twin Isles (`cliffTex`, `cliffV5`, `shoreV6`, `v6Art`, `vegV7`, `vegArt`, `groundV8`, `groundV8Art`, `rockV9`,
  `resV10`, `smoothGrass`, `fields`), so art.js `tpackMap('berlin')` is true. Not `flat`, `outcrops`, `oreFull` or `pads`.
  - **Streets:** this look draws road cells away from a track as worn patches in the grass (art.js groundPixels, "dirt away from
    the tracks"), which broke the districts' street grids and the roads up. So the map now has `roads` (tracks with wheel ruts, as
    Copper Bluffs'): `make-berlin-map.py` prints one down the middle of every road in `ROADS`, every district street and lane (the main
    streets stop at the square's fountain) and the airfield's runway. Tracks change no cell (`G.road` is drawn only); `roadLamps: false`
    keeps the look's pools of light off them, as the streets have their own lamps.
  - Terrain, heights, cliffs, blocked cells, ore, gems, fields, bridges, starts, houses and props hash the same as before (headless,
    three seeds); only `G.road` changed. Ground and crags rebaked over http (`BASE=<url> ONLY=berlin` for bake-ground and bake-cliffs,
    with and without `--hd`, then bake-etc); no HD ground bake (painted live, as Twin Isles). Concrete bridges skip V6's stone bridge
    ends (art.js `mapExtra`, the same lines as Twin Lakes). Known: by day the street lamps are dark posts against the bright grass.

## Map "Twin Lakes" (contributor's map by JGFortanelli, owner OK'd, not released)

- `MAPS.twinlakes` in maps.js: **132 x 132** cells, 4 start positions, `teamSize: 2` (1 v 1, 2 v 2, co-op). Two lakes run from the
  north-west to the south-east; the north-east (starts 0-1) fights the south-west (2-3) over the land between the lakes and
  a concrete bridge at each end (`bridge: 'concrete'`; two spans each, with an island in the middle). One gem field behind each start.
- Traced from `maps/designs/twinlakes.png` (75 cells), which was redrawn one colour per cell from the contributor's screenshot
  (cropped to the land plus 2 cells of water). Changes from the picture: the 6-cell bridges are 4 design cells wide (7 in
  the game) and the rails on their approaches are dirt road, so armies are not squeezed into 3 cells.
- Its ground is baked (`grounds/twinlakes/`), its preview is in `ART` and its picture in `FILES` in sw.js.
- Checked: all four starts connect; `node tools/sim/teams.js <repo> 1 10 twinlakes` (2 v 2 of computers: about 470 units by
  minute 8, every side sent a wave). The contributor confirmed the design is their own and chose to keep the name and the gem fields; the size is a first guess.
- Its id is `twinlakes` because the owner's Lakeside already uses `lakes`.
- Its south-east bridge's lower span is as long as it is wide (7 x 7 cells), and `genLayoutMap` drew a square run west-east. A square run now
  runs north-south when the water is to its west and east (world.js; the other maps have no square runs, their bakes are unchanged).
- **Copper Bluffs graphics** (contributor's change by JGFortanelli, branch `friend/twin-lakes-reskin`, looks only): `MAPS.twinlakes`
  carries the same look flags as Twin Isles (`cliffTex`, `cliffV5`, `shoreV6`, `v6Art`, `vegV7`, `vegArt`, `groundV8`, `groundV8Art`,
  `rockV9`, `resV10`, `smoothGrass`, `fields`), so art.js `tpackMap('twinlakes')` is true. Not `flat`, `outcrops`, `oreFull` or `pads`.
  Layout, heights, cliffs, ore, gems, bridges and starts hash the same as before (headless, three seeds). Ground and crags rebaked over
  http (`BASE=<url> ONLY=twinlakes` for bake-ground and bake-cliffs, with and without `--hd`, then bake-etc); no HD ground bake
  (painted live, as Twin Isles). Baked against live paint (`?lookoff=bake`) in four views: mean pixel difference under 4.5 of 255.
- **Bridge ends:** V6's apron, stone abutments and supplied abutment decal fit Copper Bluffs' narrow bridge. On Twin Lakes' 7-cell
  concrete decks they painted a sand slab with a seam across the small islands (and `?v6abut=0` gave cobbles instead), so art.js
  `mapExtra` leaves them out for any map with `bridge: 'concrete'` (no `abut6`, an empty `bridges` list). Only mapExtra changed, which
  the bakers do not hash, so every other map's baked ground and crags stay current. The baker fixes are the same two lines as Twin Isles.
- Known gaps, as on Twin Isles: its tracks are terrain cells, so on the grass they mostly fade out; the menu picture
  (`maps/twinlakes.png`) is the old one.

## Map "Rivergate City" (contributor's map by JGFortanelli, branch `friend/city-map`, needs the owner's OK, not released)

- `MAPS.city` in maps.js: **144 x 144**, `teamSize: 2` (1 v 1, 2 v 2, co-op), 4 starts (west 0-1 against east 2-3), laid out by
  `python3 tools/make-city-map.py` (no design picture: the north-west quarter worked out in code and mirrored both ways; it prints
  `squares`, `lamps`, `spawns`, `gems`, `lots` and `rows` to paste over the entry).
- A river 8 cells wide runs the whole height of the map down the middle; the only crossings are three concrete bridges
  (`bridge: 'concrete'`, `breakable: true`): the north and south boulevards (6 wide) and the main avenue (8 wide) in the middle.
  With every bridge down the banks are cut off (`map-check.js`), as on Twin Lakes; Engineers rebuild spans.
- **Level city** (`flats: [[34, 12, 109, 131, 8]]`, world.js `makeHeights`: per box, the hills times 0 inside, easing back
  over `ease` cells). Without it the north and south banks stood about 24 high and fell to the water over 4 cells, so the deck
  ends were painted onto the slope and looked curved (contributor: "not curved at the edges"). Other maps have no `flats`, unchanged.
- The city on each bank: a street grid (dirt `,`, streets 3 wide), 12 blocks per bank of about 10 x 10. The buildings are the
  village houses (`village: true`, world.js `genVillage`) rolled on the blocks in `lots` (about 170 a battle). Two plazas per bank
  by the main bridge (`squares`, expanded 1 cell into the streets so a church fits on a neighbouring block: a fountain, market stalls
  and a church each) and two park blocks of woods. Street lamps along the streets, `daynight: true`, no weather (rain only where the owner says).
- Ore: four fields per start (three by the base, one forward by the city's west side), gems north of the city and by the avenue
  between the bases (24 fields' worth of cells in all, `map-check.js`).
- Its mood is `MOOD.city` (look.js, a cool grey). Ground baked (`grounds/city/`; the other maps' sheets came out
  byte-identical), picture `maps/city.png` (`make-map-previews.js`), both in sw.js.
- Checked: all four starts connect; `node tools/sim/map-check.js <repo>` OK; `node tools/sim/teams.js <repo> 1 10 city` (computer 2 v 2:
  about 580 units by minute 8, first kills around minute 8-10, no errors); Explore this map in a browser, no page errors.
- **Copper Bluffs graphics** (contributor's change by JGFortanelli, branch `friend/rivergate-reskin`, looks only): `MAPS.city` carries the
  same look flags as Twin Isles and Twin Lakes (`cliffTex`, `cliffV5`, `shoreV6`, `v6Art`, `vegV7`, `vegArt`, `groundV8`, `groundV8Art`,
  `rockV9`, `resV10`, `smoothGrass`, `fields`), so art.js `tpackMap('city')` is true; concrete bridges skip V6's bridge ends (art.js
  `mapExtra`, as on Twin Lakes). Layout, heights, ore, gems, bridges, starts, houses and props hash the same as before (headless, three seeds).
- **Paved streets:** the terrain pack paints dirt away from its tracks (`G.road`) as patches in the grass, which broke the city's street
  grid into meadow. `MAPS.city.streets` lists the city's dirt cells (inside the flats box) as 54 rectangles, and `mapExtra` passes them
  to the ground as `pads` (`m.pads || m.streets`), so they get the pack's concrete slabs (art.js `paintPads`). Looks only: `streets` is
  not `pads`, which also clears the start positions' ground (world.js) and is used by `rebelPads`. Where two rectangles meet, the
  later one's dusty rim shows as a thin seam (paintPads is in the bakers' code hash, so it was left alone). The dirt roads out in the
  country keep the pack's patchy look, as on Twin Isles.
- Ground rebaked over http (`BASE=<url> ONLY=city`, then bake-etc); the city has no crags. `tools/sim/terrain-bakes.js` leaves out
  cells under a pad (grey on purpose: the paved streets read as "blue" against its cut); Copper Bluffs still passes.

## Attack ground, bridges that can be destroyed, Engineers (contributor's change by JGFortanelli, not released, both modes, needs the owner's OK)

- **Attack ground** (`commandAttackGround(units, x, y)` in world.js; ATTACK GROUND on the selection bar for fighters, then a
  tap: `aimSpan` in ui.js; an enemy under the tap gets the usual attack order). On a standing bridge span it is an attack
  on the span. Anywhere else the target is a **spot**: a plain object (`kind: 'spot'`, `SPOT` in data.js, no id, not in
  `G.entities` or `G.byId`), never hurt (`damage` returns), shelled until another order. It travels in snapshots as plain
  data on the unit. Meant for buildable walls and gates later.
- **Bridges** per map: `breakable: true` in MAPS (only Twin Lakes so far). Fixed maps only (`genLayoutMap`): each run of
  bridge cells becomes a **span** (`addSpan`, `G.spans`), `SPAN` in data.js (6,000 health, structure armour).
- A span is **not in `G.entities`** (nothing targets, draws, counts or sends it as an entity) but it is in `G.byId`, so
  `commandAttack` and an online order can name it (`kind: 'span'`, `team: -1`). `registerSpans()` puts them back after
  `G.byId` is rebuilt (net.js `clearCopy`; save.js does the same on load). Both copies of an online battle lay out the
  same map, so span ids match. Old saves have no `G.spans`: their bridges cannot be destroyed.
- Only an ordered attack hurts it (`damage` has a branch for spans; `splash`, `acquire` and base defences never see it).
  `breakSpan`: its cells become water (`setSpan`: `G.terr` 4, `G.block` 1), ground units on it are killed, every moving
  ground unit re-paths, every human side hears "Bridge destroyed".
- **Engineer** (`engineer` in UNIT_DEFS, both factions, Barracks, 500 credits, 25 health, speed 32, sight 4, unarmed,
  `engineer: true`). `commandEngineer(units, target)`: a destroyed span, or a damaged finished structure of its own
  alliance (`engineerJob`). It walks to the nearest reachable free cell beside it (`besideSpot`), then `updateEngineer`
  rebuilds the span or restores the structure to full health at once and the Engineer is used up (`alive = false`, not a
  loss). UI: Engineers selected, tap the destroyed span or the damaged structure. No capturing of enemy structures.
  Its model is the infantry figure with an olive vest, knee pads, a spanner on the pack and a yellow toolbox, no weapon
  (`E` in `infModel`; listed with `pilot` wherever a rifle is left out).
- **The computer** (`aiBridges` in ai.js, every 10 s, every difficulty): while a span is down it sends each idle Engineer
  of its own to the nearest destroyed span it can walk to that no Engineer of its alliance is heading for, and trains
  one (never a second while one is alive or queued) when it holds 800 credits. It never attacks bridges and does not use
  Engineers on structures. Headless 2 v 2 of Hard computers on Twin Lakes with two spans destroyed at minute 4: both
  rebuilt within a minute, no errors in 12 minutes; each side trained one, so an Engineer or two is left over, waiting
  for the next span. Paying credits for a rebuild (`rebuildSpan`, the 45 s wait, the blue bar) is gone.
- **Online:** `commandAttackGround` and `commandEngineer` are in netcore `COMMANDS` (the server must run the same
  version); snapshots carry `sp` (`[health, standing]` per span, whenever it changes) and the copy
  applies it with `applySpans`.
- **Looks:** the bridge stays painted in the ground (and its bake); while a span is down `spanRuin` (art.js) draws water,
  a ragged stub at each end and broken pieces of the deck in the water over it, after the wrecks layer, so no marks are
  involved. Health bar on a span while hit or while a ground target is being picked; the minimap repaints span cells
  when one changes (`spanSig`). Sprites and ground were rebaked (models.js changed).
- `node tools/sim/bridges.js <repo>` (headless: ordered attack only, collapse, re-routing, attack ground, Engineers
  rebuilding and repairing, training at the Barracks, snapshot and remote orders, the computer training and sending one). A phone-sized
  browser run checked the button, the taps and the pictures. Not yet tried: two real phones online, and a save and
  continue in the browser. `tools/sim/production.js` fails on `main` too (not from this change).
- On a phone the selection bar wraps to two rows with ATTACK GROUND on it.

## Walls and gates (contributor's change by JGFortanelli, owner OK'd for both modes, not released; branch `friend/walls-gates`, on top of the bridges branch)

- **Not structures.** A map layer: `G.wall` (kind id per cell, `WALLS` / `WALL_BY_ID` in data.js), `G.wallTeam`, `G.wallHp`,
  `G.wallN` (how many stand), made by `ensureWalls()` (newWorld; save.js for older saves). Nothing that loops over
  buildings sees them: no power, no win rule, no base alarms, no auto targeting.
- **Kinds:** Sandbags (Allies, Barracks, $25, 100 health), Barbed Wire (Soviets, Barracks, $20, 40), Concrete Wall (both,
  War Factory, $100, 300), Gate (both, War Factory, $500, 600, three cells bought as one: see below). All need a Construction Yard (`wallAvailable`).
- **Blocking:** hard pieces (sandbags, concrete) set `G.block`, so every terrain test sees them. Wire and gates do not:
  `freeCell` asks `softBlocks(c)`, which goes by `MOVER`, the unit a path (`processPaths`) or a step (`tryMove`) is being
  worked out for: wire stops infantry, a gate stops whoever is not of its alliance, and with no unit named both stop
  everything. `canPlace` refuses any wall cell. A vehicle flattens the wire it drives over (`tryMove`).
- **Placing:** `placeWalls(team, kind, x0, y0, x1, y1)` lays `wallLine` (straight; a slant steps diagonally, one piece a step
  since 2026.11.17.6, see Diagonal walls below; at most `WALL_LINE_MAX` 40) on every cell `wallOk` allows (open ground, nothing on it, within the
  building range of one of the side's buildings), paying per piece as far as the money goes. Built at once.
  `sellWall(team, x, y)` takes down one of your own for half its price. In the UI the second tap must come at least `WALL_SELL_GAP` (600 ms) after the first, so a double tap or double click never sells.
- **Damage:** only ordered fire. `commandAttackGround` on a wall cell makes a spot target with `wall: cell`; `damage`
  passes it to `hitWall`, and the spot dies with the piece so the attackers stand down. Structure armour.
- **Shooting a way through** (`breachWalls`, each side every 4 s while walls stand; `wallInTheWay`): hunting units
  (Auto Attack, the computer's waves) whose way to the nearest enemy building is shut attack the first enemy wall or gate
  on the shortest way in (two floods: as the unit walks, then also through enemy walls), up to 3 groups a turn, units
  within `BREACH_REACH` 15 cells join. `u.breach` sends them back to the hunt after; `manual` is cleared (not a player's
  order). Direct orders are left alone.
- **Breaching units still fight** (after 2026.11.17.12, both modes; the server must match; owner's report: after beating one side, an Auto Attack army
  walked past the next side's defences and buildings to shoot a wall): a unit on a breach order (`u.breach`) takes anything hostile within its main gun's
  reach (`breachReach`) first, defences and structures included, and answers fire from within that reach; the wall only when nothing else is. Only in-reach
  targets, so the base behind the wall does not pull it round looking for a way in. A breacher whose wall falls goes back to the hunt even if its attack
  order is still up (before, it could be left standing guard). Staged (6 Heavy Tanks sent at a far wall, a Pillbox beside the way): first shot at it 22 s to 4 s.
- **Widening a gap** (after 2026.11.17.4, owner's request, both modes; the server must match): a hunting group of `BREACH_CROWD` (8)+ whose
  open way in squeezes through a gap (`wallInTheWay(u, goal, out)`: `out.choke`, an enemy wall within 2 cells on both sides of a cell of the
  way, within `CHOKE_NEAR` 25 cells) sends its nearest half that can hurt walls (warhead `bld` >= 0.25, so not rifles) to shoot the wall beside
  the gap while the rest go through; again each breach turn until it is wide. `breachWalls` also no longer lets a lead shut in by trees speak
  for its whole group (up to 6 tries a turn). Staged (60 units, a 29-cell walled area with a 1-cell gap, cy 14 cells inside): inside after
  30 s 28-36 to 44-48; yard damage by 90 s about the same.
- **The computer** (`aiWalls` in ai.js, Normal and Hard, from minute 5, with 1,200 credits to spare, every 15 s): five
  pieces across the enemy's line of approach, 2.6 cells in front of each ground defence (`b.walled`), never a ring.
  Sandbags or wire; Concrete on Hard with a War Factory. Cap 20 pieces (Normal), 36 (Hard). It builds no gates.
- **Online:** `placeWalls` and `sellWall` are in netcore `COMMANDS` (the server must run the same version). Snapshots
  carry `wl` (`[cell, kind, side, health]` for cells that changed, where the player can see or the wall is their
  alliance's, every fifth snapshot like ore); the copy applies it with `applyWalls`, and `clearWalls` on a resync.
- **Looks:** `wallPic` in art.js draws each piece on a canvas (by kind, joined sides, side colour, battered, gate open),
  no voxel models, so no sprite rebake. Redrawn after 2026.11.15.7 (looks only, not released, owner's ideas): the gate is two
  concrete pylons with a ribbed steel barrier that sinks into a slot in the ground (`open` is 0 to `GATE_STEPS`; ui.js
  `gateAnim` moves it over 0.35 s; lamps amber, green when down); sandbags are two staggered courses of single sacks. Drawn in ui.js `draw` after the wrecks layer, on explored ground. A gate shows
  open while a ground unit of its alliance is beside it (looks only). Grey dots on the radar, gates yellow.
- **The Gate is three cells, one purchase** (after 2026.11.15.7, owner OK'd for both modes, not released; the server must
  run the same version): $500, 600 health (was one cell, $250, 300). Its cells are kinds 4 (middle, west-east), 5 (middle,
  north-south: `gateV`) and 6 (an end: `gateEnd`); 5 and 6 are `part` kinds, never offered. `gateCells(c)` gives the whole
  gate from any of its cells. `wallLine('gate', x0, y0, x1, y1)`: (x0, y0) is the middle, north-south when the second cell
  is further off up or down than across. `placeWalls` lays all three or nothing; `hitWall` keeps one health on all three
  and takes them down together; `sellWall` removes all three for $250. UI (`placeTap`): tap the middle, it turns to fit a
  gap in a wall, tap the same cell again to turn it. Drawn as one (`gm` in `wallPic`: pylons only at the ends), opens as
  one (ui.js `draw`). A save's old one-cell gates stay as they are (a middle alone). `walls.js` covers it; a phone-sized
  browser run bought one each way from the sidebar and took one down.
- **A Gate over your own wall** (after 2026.11.16, owner OK'd, both modes; the server must match): `gateCellOk` (world.js) accepts a cell
  holding the side's own non-gate piece (`ownPiece`) as well as `wallOk` ground; `placeWalls` replaces those pieces and refunds half
  their price (`gateRefund`, owner's pick: as if sold), which also counts toward affording the Gate. Never over an enemy's piece or
  another gate. UI: tapped on your own wall, the gate lies along it (`placeTap`); the bar says "replacing your wall ($N back)".
  `walls.js` covers it.
- **UI:** `wl:<kind>` items at the end of the structures strip (`wallCameo`); `beginWall` / `wallBar` / `placeTap`: tap the
  start, tap the end (tap again to move it), BUILD; it stays in wall mode for the next line. Tap an enemy wall with
  fighters selected to attack it; tap your own twice with nothing selected to take it down.
- `node tools/sim/walls.js <repo>` (headless: rules and prices, each kind's blocking, gates and alliances, wire under
  tracks, ordered fire only, selling, hunters shooting through a walled-in base, snapshots and remote orders). A
  phone-sized browser run laid concrete, a gate and sandbags, walked a soldier through the gate and took a piece down.
  Not yet tried: two real phones online, and a save and continue in the browser.

- **Sandbag cover** (after 2026.11.17.11, owner's pick for both modes; the server must match): sandbags drawn smaller (`WALL_LOOK[1]` h 6.5, a 4; was 8, 6; darker sides and seams, each sack a shade apart by cell, `tone` in `drawWallIso`).
  `sandbagCover(u, sx, sy)` (world.js): an infantryman not in a house, beside a sandbag of his alliance that lies toward the shooter (within about 40 degrees,
  not point blank), takes `SANDBAG_COVER` (0.65) of the damage, on top of prone. `defendBase` gives defending infantry a spot behind the alliance's sandbags
  near the base (`sandbagCells`, `coverSpot`: the free cell on the far side of a bag from the raider, within `COVER_SEEK` 12 cells, raider within reach + 2 cells;
  `u.cover` `{ c, s }`, each spot one soldier, netcore `SKIP`); `engage` walks there, fights from it without sliding, waits there up to `COVER_WAIT` (8 s) for an
  out-of-reach target (then `coverBan` 20 s), and leaves when the bag falls, the defence ends or the target moves off. Computer too. Staged (8 riflemen defending
  behind a 9-bag line against 8 attacking riflemen, 6 seeds that fought): defenders left 2.2 average without bags, 6.2 with.
- **Diagonal walls** (after 2026.11.17.6, owner's pick for both modes; the server must match): in the iso view a wall straight across the
  screen is a diagonal on the grid, and it was laid as a staircase (two pieces a step, drawn as a saw-tooth). Now `wallLine` steps
  diagonally, so a diagonal costs half as many pieces. `cornerShut(a, b)` (world.js): a step between diagonal neighbours whose two
  shared cells are both blocked is shut; `findPath` already refused it, now `tryMove`, `los` (path shortcuts), `walkDistances` and the
  `aiFindSpot`-style flood do too (also between two buildings or rocks touching at a corner). Drawing: ui.js adds diagonal bits to the mask
  (16 NE, 32 SE, 64 SW, 128 NW: a piece touching another only at a corner); `drawWallIso` turns the post to lie along the wall and draws an arm
  to each joined corner (`prism`, any convex outline), so a run is one straight wall. Old staircase walls draw as before. `walls.js` covers it.
- **Diagonal gates** (after 2026.11.17.8, both modes; the server must match): a Gate can lie diagonally too, so it fits a diagonal wall (straight
  across the iso view; owner's report: walls straight, gates not). Middle kinds 7 (north-west to south-east, step `MAP + 1`) and 8 (north-east to
  south-west, `MAP - 1`), `gateStep`, `gateDiag` (world.js); `wallLine('gate', ..)` lies diagonally when the second cell is as far off both ways.
  Placing (`placeTap`): it lies along your own wall under the tap or across a gap two cells off, now in any of the four ways; tapping it again
  cycles them (`p.dir`). Drawn along its line (`drawWallIso`: cells corner to corner, CELL x sqrt 2 long), a diagonal wall runs into its ends (ui.js mask),
  and an end with a wall beyond gets a stub of that wall up to its pylon (with the owner's stripe on concrete). The computer's rings still use straight gates.

- **Slanted walls and gates on a bend** (2026-11-25, owner's screenshot: a slanted wall drawn as a saw-tooth, a gate on it with a hole
  beside it; both modes, the server must match): `wallLine` no longer mixes diagonal and straight steps along a slant (that drew the
  saw-tooth); it lays two straight runs, the longer first (diagonal then straight, or straight then diagonal), still one piece a step and
  ending on the tapped cell. A gate's end now joins wall in any of its eight neighbours (ui.js mask: a corner join to a gate end, kind 6;
  art.js `drawWallIso`: a stub from the pylon to that edge or corner), so a gate at the bend, or an old saw-tooth wall, has no hole.
  `placeTap` turns a gate to lie where your wall (or the gap's wall) is on both sides first, one side only if none. `walls.js` covers the line.
- **Ring detours** (owner, 2026-11-24, a Soviet turtle on Lakeside "didnt finished his wall"; owner picked "walk round it",
  both modes): cells of a ring's line that can never be walled (ore, trees, water, rock, a building: ai.js `ringStuck`) were left
  open for good. Now `ringDetours` (each build pass, ore changes) finds each such stretch on the ring's line and `ringDetour`
  the fewest pieces round it (8-way: corner-touching pieces shut the way) from the cell before it to the one after, inside the
  ring first (at most `RING_DETOUR_IN` 8 cells in), else up to `RING_DETOUR_OUT` 3 outside, never next to a building (doors),
  at most 3 x the gap + 14 pieces. Built by the side the gap starts on, after its line, from the credits above RING_KEEP.
  Headless (scratch test: Lakeside 3 v 3, all turtles, 16 min): rings with no way out 1 of 6 before, 4 of 6 after (the other
  two only had plain cells not built yet).
## Map "Snowbound", the first 3 v 3 map (a winter map), and per-map sizes (2026.11.11.2; bridges, weather 2026.11.12)

- `MAPS.snowbound` in maps.js: traced from the owner's design `maps/designs/snowbound.png` (126 cells, a lavender-ground palette:
  `tools/map-from-image.py` detects it; its light grey roads become dirt tracks) at **210 x 210** cells (5/3 of the design;
  168 until 2026.11.12, so older Snowbound saves no longer continue), `teamSize: 3`,
  three bridges over the long lake (`--bridge` boxes in the comment), 16 gem fields placed in twins by the half turn, and an
  ore field added in code for the north-west start (`ore` in MAPS, from `claude/ai-squads`). After a re-trace, rescale the
  `gems` and `ore` positions (x 210/168 last time) and snap them to open ground.
  **Winter look:** `theme: 'snow'` in MAPS (`mapTheme`, `snowy()` in art.js): paintTerrain's snow, slush, ice and cold water
  palettes, snowy rock in `paintCliffs`, snowy pines only (`scenery.snowPines`, `treeModel(.., snow)`), and the minimap
  (`terrainMini`), base pads (`bibDecal`) and Pillbox camouflage (`groundColour`). Saves repaint with the theme.
  **Concrete bridges:** `bridge: 'concrete'` in MAPS (`concreteBridge` in art.js; timber when not given).
  **Weather (looks only, both modes):** `weather: { kind, chance }` in MAPS (Snowbound snow, Three Crossings rain, each
  0.5). `rollWeather` in newWorld sets `G.weather` from the seed (both online phones agree; saved); `weatherLevel(w, G.t)`
  comes and goes in spells, 0.2 to 1; `drawWeather` (art.js) draws drops, splashes or flakes and a haze over the screen
  canvas after the view (ui.js `draw`). Nothing in the simulation reads it.
  North (starts 0-3) against south (4-7): the starts are listed north first, not in the tool's west-first order.
- **Each map has its own size:** `size` in `MAPS` (default 144, `mapSize(id)`). `MAP`, `WORLD`, `NCELLS` are `let` now and
  `setMapSize(n)` (world.js) sets them, the pathfinder's arrays and `GRID_N`; `newWorld` calls it, and `SaveGame.load`
  (saves record `map` and `size`). ui.js remakes its one-pixel-per-cell pictures (`mapPictures`). Anything new sized by the
  map must be made after `setMapSize`, never once at load. genMap's constants (`K`, `MID`, `FR`...) are for 144 only.
- **No size limit from the ground** since it is painted in tiles (below). Bigger maps cost CPU (paths, the server) and
  game length, not memory. A 240-cell test map started and scrolled like Snowbound.
- `node tools/sim/teams.js <repo> 1 8 snowbound 3v3`: at 210 cells (with the ai-squads computer) about 750 units by minute 6
  and 150 s of CPU for 8 game minutes here (111 s on the 168 map with the same computer): watch the server's `cpu_pct`.

## Computer refinery cap (after 2026.11.14.5, not released, both modes)

- Owner's request after match 553c3209: the computer sides out-mined the humans (4 to 7 refineries, up to 16 Ore Trucks, against 2 or 3).
  `aiRefCap(team)` in ai.js: the computer's refineries (every refinery step in `aiNextStructure`, Outpost refineries too) stop at the
  average count of the human sides still in the fight (`!isAI`, not `out`; at least 2). An Outpost's first refinery may go one over.
  No human in the game (sims, a handed-over side): no cap. Every refinery brings a free truck, so trucks are capped with it.
  Staged `lakes` 3 v 3 with one idle human side, Normal, 15 min: computers 3 refineries / 6 trucks each (was 4 to 7 / 6 to 10).
  A side the server hands to the computer counts as a computer from then on.

## Map "Lakeside", a 3 v 3 map (2026.11.14.3; enlarged to 192 after 2026.11.14.4, not released, both modes)

- **Enlarged to 192 x 192** (owner's pick, both modes): match 553c3209 (3 v AI, 29 min) ran out of ore on the 96 map: 58,000 ore a side at the start against 1.8 million harvested by six sides (regrowth), and the computers out-harvested the humans. The same design now traces at 2 x (`map-from-image.py lakes.png 96 192 --decks`), so ore is about 4 x (203,000 a side; Three Crossings 197,000). Spawns and gems are the old ones x 2 + 1 (gem radii 3.2 / 3.5). Saves of a 96-cell Lakeside no longer continue. `teams.js <repo> 1 12 lakes 3v3`: no errors, 68 s CPU for 12 minutes. The 96-cell notes below are the original.

- `MAPS.lakes`: traced 1:1 from `maps/designs/lakes.png` (96 design cells = **96 x 96** game cells, the size asked for),
  `teamSize: 3`, 6 starts: north (0-2) against south (3-5), nearly symmetric by a half turn; the design's two middle
  starts were removed at the owner's request. Concrete bridges. Name is a placeholder.
- Its bridges are diagonal: `--decks` in `tools/map-from-image.py` turns strips of the deck colour (100, 88, 84) and the
  rails touching them into bridge cells, and `genLayoutMap` fits a run of bridge cells within 22.5 degrees of a diagonal
  along its main axis (axis-aligned runs as before, so the other maps' bakes are unchanged).
- Ore as on Snowbound: the traced fields (every start has its own, so no `ore` entries), a gem field behind each start and
  two twin pairs. `teams.js <repo> 1 10 lakes 3v3`: no errors, fighting from minute 4, 72 s CPU for 10 minutes.
- Design drawn by C. Gibke (credited in `CREDITS.md`), found online. Permission to use it is not confirmed: the owner
  decides before release.

## The ground in tiles, and the marks of battle (2026.11.12)

- Before: the ground and the wrecks layer were each one WORLD x WORLD canvas (130 MB at 168 cells; iOS refuses canvases
  over 4096 px a side, so maps stopped at 170 cells), painted whole at battle start (21 s on Snowbound at 4x CPU throttle).
- Now (`makeGround`, `groundPainter` in art.js): `G.ground` paints `GROUND_TILE` (256 px) tiles as they come into view,
  32 rows at a time (`update(view, 6 ms, 3 ms ahead)` from ui.js `draw`; the ring round the view is painted ahead, so
  scrolling finds tiles ready; a tile not ready shows the minimap colours). Up to `max(140, 3 x on screen)` tiles are kept,
  least recently seen let go. Battle start: about 1.5 s at 4x throttle.
- **Marks:** `scorch`, `crater`, `rubble`, `bibDecal`, `padDecal`, `bakeWreck`, `bakeTurret`, `bakeRagdoll` (`MARK_FNS`)
  given `G.tctx` / `G.dctx` (now layer tokens, not canvases) record `[layer, name, args, box]` in `G.marks` and are drawn on
  the tiles there are; a tile painted later draws its marks again, in order. Each mark is drawn once into a scratch picture
  and copied onto tiles, so it is the same on either side of a tile edge. A wreck keeps its char seed; effects are copied
  (`markArgs`). Every pixel of the painter depends only on its position (`speck` hash, not a running random), so tiles
  match; bridges are drawn once each into their own picture; road ruts are worked out per pixel (`paintRuts`).
- **Ground workers** (after 2026.11.12.1, both modes): a tile's pixels (`groundPixels`, about 90% of the cost) are worked
  out in Web Workers (`groundWorkers`, 1 to 3, made from the functions' own source as a Blob, so no extra file); the main
  thread only puts them in a canvas, draws bridges and scenery (`decorate`) and then the marks a few at a time
  (`finishing`, `finishSome`; a busy battlefield tile can hold hundreds). A tile is shown only once all its marks are on.
  Anything `groundPixels` uses must be listed in `groundWorkers`. Without workers (game server, old browsers) the old
  main-thread strips are used. Jumping the camera on a 3 v 3 Snowbound at 1920 x 1080 and 4x CPU throttle: worst frame
  238 ms before, about 15 ms after. `bibDecal` now builds its pixels in one picture (it was a fillRect per pixel).
- **The first frame uses the workers too** (2026-11-20, not released, both modes, performance only): it used to paint
  everything on screen on the main thread, about 1.2 s at 4x CPU throttle, so the game froze for a second or more at
  launch (the battle behind the menu) and at the start of every match. Now the workers paint it while the deploying card
  (ui.js `loading`, which waits for `G.ground.missing === 0`, at most 3 s) is up. Worst long task at 4x throttle:
  launch 2.4 s to about 1.1 s, match start 1.6 s to about 0.5 s (plus `newWorld`, about 0.7 s, mostly the voxel trees in
  `buildScenery`, and the first `waterMasks`, about 0.2 s: what is left). A first frame given a huge budget (`ms >= 1e6`,
  as `tools/sim/ground-tiles.js` does) still paints synchronously.
- **Stutters while scrolling a big battle (2026.11.12.4, match 8f2b3d32 on a phone):** unit sprites are made the first time
  each model and facing is drawn (`sprite` in models.js), and a 3 v 3 has six colours, so scrolling into a big fight made
  dozens in one frame. Now held to `SPRITE_BUDGET` (5 ms) a frame (`spriteSpend`, reset in ui.js `draw`); past it the same
  model at another facing stands in (`spriteAny`), or nothing for a frame or two (`spriteBlank`) for a model never drawn
  (a 4x-throttled test had 26 new sprites, 327 ms, in one frame). `pumpDamaged` is exempt. Marks are exempt (`drawMark`), or a stand-in would be baked into the
  ground. Sidebar cameos are drawn a few at a time early in the battle (`warmCameos` in ui.js; a new building unlocking
  several items stalled a frame by 0.4 s). Tile canvases are reused (`spare`), `bibDecal` keeps one picture (`bibPic`).
  Phone-sized 3 v 3 at 4x throttle while tapping the radar: worst frame 317 to 133 ms, worst draw 230 to 75 ms.
- **Simulation spikes (after 2026.11.12.4, both modes; `simprof`-style: wrap world.js functions in the headless context
  and time each step):** a 10-minute 3 v 3 of computers had steps up to 287 ms. Causes and fixes: `aiApproachSpots` ran up
  to 26 `findPath`s in one step, now one `pathField` (a Dijkstra distance map, cached within the step; Float64, since
  Float32 rounding made it skip cells); `defendAllies` tested every enemy unit against every ally building every second
  (330,000 `distTo` a second, a tenth of all CPU), now a bounding box first; `damageSpots` built a model the first time a
  type was damaged (the server has none), now warmed one type a second in `structureDamageFx`; every side's `aiThink` and
  `launchGroups(team)` ran in the same step, now the sides take turns through the second (`T.aiI`, `T.grp`, `T.grpI`);
  `findPath`'s heuristic is 1.001 times octile (ties broken toward the goal: same lengths, about 28% faster). Worst step
  287 to 37 ms; 12 game minutes of a 3 v 3 cost 111 s of CPU (was 150 s for 8). Unit sprites are also made ahead
  (`warmSprites` in art.js, 2 ms a frame from ui.js: every facing of the hull and turret, and soldiers' common poses
  `WARM_POSES`, for the kind of unit nearest the view not done yet).
- **Zooming round a 3 v 3 (match 532b38f5, iPhone, 2026.11.12.5):** fine for 11 minutes, then 20 radar jumps zoomed out:
  642 tiles finished in a minute, single ground updates of 110 to 287 ms, 136 frames of stand-in. Not reproducible in
  Chromium here (worst ground step 17 ms; no WebKit in the container), so likely Safari canvas costs. Changes: `charred`
  (a wreck's char) is kept per sprite, `CHAR_LOOKS` (4) looks chosen by seed (it made a canvas and hundreds of
  source-atop fills for every wreck at every repaint); the burnt hull and turret of each vehicle type are warmed
  (`warmSprites`); the **preview**: the workers paint the whole ground at a quarter size when idle (`pv` jobs, tiles
  nearest the view first, finished tiles are copied in too), drawn smoothed as the stand-in instead of the minimap
  colours (`pvDone`; `blocky` counts tiles still on flat colours). Reports add `gp` / `gd` / `gm` / `gmk` (worst
  pixels put, scenery, single mark and its kind, ms) and `blk` (frames with flat stand-ins).
- **Match c49f975f (another tester's iPhone, Hard 3 v 3, 2026.11.12.5):** every long frame was in the ground update:
  one sprite made inside a mark taking 95-185 ms (`sprN` 1; the same sprites take under 20 ms in Chromium at 4x), or 2-3
  tiles finished at 100-160 ms with no sprites. Likely Safari pausing to collect memory where the game allocates. The
  workers' 256 KB pixel buffers now go back and forth (`bufs`, `buf` in the job, `pvBuf` in the worker) instead of a new one
  per tile. The `gp`/`gd`/`gm` figures of the next report will say which step is slow.
- **ground-tiles.js save and continue** saves the battle paused: the page's own loop ran the battle on between loading
  and looking (a computer side placed a building, +1 mark) once sides took turns thinking.
- **Baked sprites (after 2026.11.12.6, both modes):** `tools/bake-sprites.js` renders every unit (all facings, looks and soldier
  poses), every structure and the wrecks' burnt hulls and turrets, in each palette (`allies0-2`, `soviets0-2`: faction and
  team colour, and `burnt`), with the game's own code, into `sprites/<name>.webp` (lossless; solid pixels exact, see-through
  edges within 4/255) and `sprites/manifest.json` (key, place in the sheet, offsets, shadow). About 4.8 MB in all.
  `SpriteSheets` (art.js, so its changes need no rebake) loads the main colours and `burnt` at start and a battle's teammate colours from `newGround`,
  cutting them into `spriteCache2` as ImageBitmaps (about 1 s in the background); anything not loaded or not baked is
  rendered as before. Only over http(s) and `app:` (the Windows app): pages opened from a file (the tools/sim tests) keep
  rendering, since a picture loaded from a file cannot be read back. **Rebake after changing models.js, voxel.js or the
  FACTIONS colours** (`--check` compares a hash of those). The service worker caches the main sheets with the music
  (`ART`), the Windows app copies `sprites/`, and the owner's artifact needs them published as files like the music.
- **Deploying card (2026.11.12.7, both modes):** `loading` in ui.js holds a new, continued or online battle behind a
  "Deploying forces" card until `SpriteSheets.ready()` and `G.ground.missing === 0` (at least `LOAD_MIN`, at most
  `LOAD_MAX` 3 s; shown only after 120 ms). A skirmish does not run meanwhile; an online battle does (`Net.role`). Those
  frames are left out of the match report.
- **Pop-in (after 2026.11.13, both modes; match 258ad396, a 2560 x 1370 desktop at 120 fps with up to 1,136 frames a
  minute showing stand-ins):** tiles were let go past `max(140, 3 x on screen)` and repainted on the way back. Now a
  roomy computer (`GROUND_ROOMY` in art.js: Chrome's `deviceMemory` >= 8, or no touch screen, not a phone and 4+ cores)
  keeps every tile and, once the preview is done, has the workers paint the rest of the map in the background, nearest
  the view first (finished with the `ahead` time only). Snowbound: all 400 tiles in about 20 s, about 100-130 MB.
  Phones keep the old limit. On every device a tile that comes in where a stand-in was on screen fades in over it
  (`GROUND_FADE`, 250 ms, `t.born`) instead of popping.
- **Baked ground (2026.11.13.2, both modes):** the fixed maps (`rows` in MAPS: Snowbound, Three Crossings) paint with a fixed
  seed (`groundSeed`), so `tools/bake-ground.js` paints their ground once into `grounds/<map>/<i>.webp` (1024 px sheets,
  `GROUND_SHEET`, row by row, bridges and scenery included, lossy WebP 0.8, about 35 dB) plus `preview.webp` (quarter size)
  and `grounds/manifest.json` (about 12 MB in all). `GroundSheets` (art.js) loads the manifest at start; `newGround` uses a
  map's bake only if its `key` equals `groundKey(G)` (a hash of everything the ground is painted from), so a changed layout
  paints as before. In `makeGround`, `bk` cuts tiles from decoded sheets (`bakedFeed`, `finish` with `m.bmp`; a phone keeps
  12 sheets, 4 loading at once); the preview comes from the file. A sheet that fails to load falls back to painting
  (`bk.failed`, `Report.oops('groundSheet')`). Only over http(s) and `app:`, so tools/sim tests (file://) still paint.
  **Rebake** after changing the ground painting in art.js, scenery (models.js, voxel.js) or a fixed map
  (`node tools/bake-ground.js <repo> --check` in the release checklist). The service worker caches the manifest and
  previews (`ART`) and sheets as they are used; the Windows app copies `grounds/`; the owner's artifact needs them as files.
  4x-throttled phone-sized 3 v 3 here: start 3.6 to 2.9 s, stand-in frames while circling the map 26 to 20 (the
  container's workers are fast; on a phone painting costs far more).
- **Anything new drawn onto the ground** must be a function in `MARK_FNS` (deterministic from its arguments, with a box in
  `markBox`), never a draw on a canvas kept in G. The game server records no marks (`HEADLESS`).
- **Saves** keep `G.marks` (no pictures). An old save's two pictures are used as the ground (`legacy`, `G.legacyGround`,
  kept while that game goes on).
- `node tools/sim/ground-tiles.js <repo> [maps] [old checkout]`: a staged battle; live tiles = repainted tiles and 256 =
  512 px tiles (pixel for pixel), the whole map in one picture differs by blending rounding only (at most 3/255 on the
  ground); save and continue identical; an old save continues with the same scars.

## 3 v 3 and 3 v AI: the foundation (after 2026.11.11, not released)

- **Battles** are one table, `BATTLES` in maps.js (`size` = sides per alliance, `coop` = the other alliance is the
  computer's, `players` online): `1v1`, `2v2`, `coop` (2 v AI), `3v3`, `coop3` (3 v AI). The server reads it too
  (`MODES`, slots, room size, Switch team). Sides alternate between alliances: side i is in alliance i % 2.
- **Maps say what they are made for:** `teamSize` in `MAPS` (largest alliance; both maps are 2). `battleFits(map, mode)`
  gates the skirmish map screen's battles, the online lobby's battles and maps (cards that do not fit are disabled), and
  the server's `setup`. An alliance can never be larger than half the map's start positions. **To enable 3 v 3 on a map,
  give it `teamSize: 3`** (and at least 3 start positions per half). Snowbound is the first.
- **Online lobby offers every battle** (2026-11-29: testers could not find 3 v AI, shown only once a 3 v 3 map was picked):
  picking one the room's map does not fit sends `setup` with the battle and the first map that fits it (net.js `setMode`).
- **Testing on today's maps:** `?battles=all` in the address offers every battle that physically fits; the server takes
  `ANY_BATTLE=1`. `node tools/sim/teams.js <repo> 1 12 river 3v3` runs a computer-only 3 v 3 headless (on the dev
  container about 680 units and 16 s of CPU per game minute by minute 6, double a 2 v 2: watch the server's `cpu_pct`).
- **Skirmish 3 v 3:** you and two computer allies against three computers (`teamSides(f, size)` in ui.js).
- **Colours:** a third same-faction teammate is `variant` 2 with `FACTIONS[f].alt2` (Allies teal, Soviets purple).
- **Reports:** 3 v AI is `pve` like co-op, and team battles record `stats.size` (sides per alliance). Only 2-player co-op
  offers the co-op leaderboard (`online.coop === 'board'`); a 3-player board needs `get_leaderboard` to split by size.
- **Computer teammates in co-op (online, not released):** in `coop` and `coop3` the leader can give an open place on
  the players' team to the computer (lobby button Add computer / Open for a friend; `{ k: 'mate', slot }`, slot
  `mate: true` and `ai: true` in server.js). So two friends can play 3 v AI. Its difficulty is the co-op one. A co-op
  with a computer teammate is unranked (no co-op board). `node tools/sim/server-coop-mate.js <repo>`.
- Not done yet: the leaderboard split, and phones with six players for real (server load and the
  lobby on a small screen).

## Computer attacks, direct orders, team economy (2026.11.12.1, both modes)

- **Planner** (`planner: true` in `DIFFICULTY` Normal and Hard; Easy keeps fixed waves): after the base is found and
  `firstWave` has passed (480 s on Easy and Normal, 360 on Hard since 2026.11.12.4, 2 min later than before at the owner's
  request: harder on a phone; all devices, skirmish and co-op), each attack comes after `aiGap()` (`ai.gap`: mostly `short`, a `long` lull with `chance`, never over
  600 s), or at once when the units waiting reach `ARMY_FULL` (60%) of the army cap (at least `AI_GAP_MIN` after the last). A
  wave takes three quarters of what waits; from 12 units it splits into 2 squads, from 20 into 3 half the time.
- **Flanking** (`aiApproachSpots`, `aiGather`, `aiPincer`): each squad gathers 13-17 cells off the target on a side that is
  reachable, out of range of known guns, rarely straight ahead and not one of the last 4 used (`team.apHist`, bearings round the
  target's side's Construction Yard), then all close in together. `ai.approach` is the share that flank first (1 on both).
- **aiSquads:** a squad that started with 8+ units and is down to 35% of its worth against twice its strength pulls back; squads
  near home answer a defence `defendBase` reports as short (`team.defShort`). `defendBase` no longer recalls planner waves itself.
- **Raids were removed** on every difficulty (they almost never destroyed their target). `aiWaveTarget` attacks another found
  enemy when its chosen one (`enemyOf`) has not been found (team games).
- **Starved economy** (`aiStarved`: under `STARVED` 2,500 ore within 14 cells of its refineries and Outposts): the computer buys a
  Mobile Outpost with 250 credits (a third if need be) at the front of the queue and holds army production until it is out.
- **Aircraft avoid known anti-air** (`knownAA`, `aaCover`, `airPick` in world.js): hunting aircraft pick a building no detected AA
  covers (finished SAM/AA Gun on explored ground, AA units there; Rangers only count against helicopters), else the least
  covered; with an open target they also skip covered targets on the way (`airTarget`).
- **Direct orders** (`takeOver`, `u.manual`, `u.manualFrom`): move, guard, attack and the Attack button keep a player's unit out of
  Auto Attack, base defence, scrambles and the Ally button until Stop (`commandStop`). After an attack order, `releaseIdle` sends
  it home to rejoin once it has stood idle `MANUAL_IDLE` (180 s). Never set for the computer.
- **Team-game ore** (`growOre`): `ORE_REGROW_PER_SIDE` cells per field per tick for each side, and cells under a third full grow
  twice as fast. Maps can add ore fields in code: `ore: [[x, y, r]]` in `MAPS` (Snowbound has one by the north-west start).
- Sims: `ai-timing.js` (wave times, how waves went in), `teams.js` (prints `how`), `ore-econ.js` (ore and income every 5 min),
  `aa-avoid.js`, `manual-override.js`, `ai-starved.js`. 2 v 2 of Hard computers: no winner in 35 min, as with the old AI.

## Auto Attack target picker (2026.11.12.1, both modes)

- In a battle with more than one enemy side, AUTO opens a picker (`autoPicker` in ui.js): each enemy side by name, faction
  and colour name, disabled until its base is scouted (`enemyBaseKnown(tid, side)`) or once beaten; plus Nearest enemy, Auto
  attack off and Cancel. A 1 v 1 keeps the plain toggle. The picked side's colour shows as a stripe on the button (`.aimed`).
- `setAuto(team, on, side)` sets `team.focusSide` (synced in netcore `TEAM`; the guest's order passes the number). `chosenFoe(team)`
  is that side while it is in the fight and known; `enemyOf` returns it first, and `nearestEnemyBuilding` keeps hunters to its
  buildings (others are still fought on the way). Units already hunting another side drop their raid focus.
- Computer (`aiPickFoe` in ai.js, every 30 s): Easy nearest (`focusSide = null`); Normal and Hard score each scouted foe by
  distance, seen strength (army plus known guns) against its own, allies already on it (+0.5 each, so allies gang up) and
  stickiness. A 3 v 3 of Hard computers on Snowbound: each alliance on one foe, the first side out at 9.7 min, then all moved on.

## Giving credits to an ally (2026.11.12.8, from PR #4 by JGFortanelli, team games in both modes)

- `sendCredits(team, toSide, amount)` in world.js: only to another side of the same alliance that is not `out`, cut down
  to what the sender has; both sides hear a line (`say`). `toSide` is a side number, because netcore.js turns any team
  in a remote order into the sender's own. Totals in `stats.given` / `stats.received` (go out with match reports).
- The GIVE button (`giveBtn`, the `#give` card in ui.js) shows in team games: each ally still in the fight and
  `GIVE_AMOUNTS` (500, 1000, 2500), plus a typed whole amount per ally (`giveTyped`). No tax or cooldown. The computer never gives or asks.
- Online it is one more entry in `COMMANDS` (netcore.js), so the server must run the same version.

## Mac app (`desktop/`, after 2026.11.15.6, not released, needs a Mac to test)

- Unsigned `.dmg` and `.zip` (universal, ad-hoc signed by `scripts/adhoc-sign.js`, so Gatekeeper needs right-click > Open once), built by the
  `mac` job in `.github/workflows/desktop.yml` after the Windows job, on the same release. `npm run dist:mac` builds locally (on a Mac).
- **No electron-updater on Mac** (Squirrel.Mac needs a signature). `desktop/content-update.js` updates the game's files instead: the `mac` job
  uploads `content-manifest.json` (every file in `desktop/game` with SHA-256, game version, `shell` version) to the release; the app reads the
  newest release that has one every 30 min, builds the new files in `userData/content/<ver>.part` (unchanged files copied, changed ones fetched
  from the Pages site and hash-checked, so a deploy that has not finished is retried later), then offers a restart. `pickBase` in main.js uses the
  downloaded copy if newer than the bundled one; one that never finished loading is ignored (`bad`). Windows is unchanged.
- **When a game update needs a newer `main.js` / `preload.js`**, raise `SHELL_API` in content-update.js and `SHELL` in `scripts/make-manifest.js`
  together: older Mac apps then show "download the new app" instead of updating.
- **Runner** (after 2026.11.17.14): the `mac` job runs on `macos-15-intel`. On `macos-latest` (Apple Silicon) it was never picked up from 2026.11.17.8 to .14
  ("not acquired by Runner", GitHub capacity), so Mac apps got no updates. To rebuild only the Mac side of a version already out on Windows: run the
  workflow by hand with `mac_only` (the `build` job is skipped).
- Tested here only with a stubbed Electron (`pickBase`, staging, restart offer, unconfirmed-boot fallback); the packaged app is untested.

## Soundtrack (separate files since 2026.11.03.9)

- **Removed on 2026-11-25 (owner's call): the game has no music for now.** `SONGS` in `audio.js` and `TRACKS` in
  `sw.js` are empty, `music/` is gone, and `Music.start` does nothing without songs. The Music toggle, music volume
  slider and Next track button in Options are `hidden` in `index.html`; unhide them when tracks come back. The owner's
  artifact still holds the old `music/*.mp3` files: remove them on the next artifact publish (`publish_files` `remove`).
  The notes below describe how tracks worked, for adding new ones.
- Four recorded tracks, shuffled: Industry, War, Smash, Rain. Each is an MP3 in `music/<name>.mp3`, listed in `SONGS`
  in `audio.js` with `rec: '<name>'`. `Music.loadRec` fetches the file (`music/<id>.mp3`) and decodes it on demand;
  if the fetch or decode fails the song is skipped (`recFailed`). `Music.nextSong` deals a shuffled deck (no immediate
  repeat), `Music.newMatch` (called from `startMission` and the online start in ui.js) opens a match on a random
  track. Only the playing track is kept decoded (about 60 to 100 MB).
- **Adding a track:** put `music/<name>.mp3` in the repo, add it to `SONGS` in `audio.js` and to `TRACKS` in `sw.js`
  (the service worker downloads the tracks in the background after install, so the soundtrack works offline), credit
  it in `CREDITS.md`.
- **The single-file build no longer contains the music.** For the owner's artifact, build to `.build/index.html`,
  copy `music/` to `.build/music/`, and publish with the Artifact tool's `files` map
  (`"music/<name>.mp3": ".build/music/<name>.mp3"`) alongside the page, so the page's relative `music/...` URLs work.
  Each file may be up to 16 MB; the page is now about 2.5 MB. Later releases only need to resend the page
  (files left out are kept). Remove `.build` afterwards.
- The owner supplies the tracks (credited in `CREDITS.md`). Convert with ffmpeg: `loudnorm=I=-16:TP=-1.5`,
  a 2.5 s fade out, 44.1 kHz stereo, 96 kbps.
- **Play over my music** (Options, `settings.mix`, off by default, 2026-11-25): lets a player's own music app keep
  playing under the game. On: `navigator.audioSession.type = 'ambient'` (iOS 16.4+) and no looping silent `<audio>`
  (`keepAlive`), since that media element is what makes iOS and Android stop other apps' audio. Cost: iOS then mutes
  game sounds when the ring/silent switch is on silent. Off: `'playback'` plus `keepAlive`, as before. `mixSession()` in `audio.js`.
- Volume sliders (`musicVol`, `sfxVol` in `Sound.settings`, `setVolume`) scale the buses; full is the original mix.

## Windows app (`desktop/`)

- `main.js` serves the game from `app://game/` (not `file://`, so match reports work and `fetch` of the music works;
  no service worker, since `ui.js` only registers it on http). `scripts/prep.js` copies the game into `desktop/game`
  (gitignored) and sets the app version from `src/version.js` as `YEAR.MMDD.N` (semver cannot hold `2026.11.07`).
- Local test: `cd desktop && npm install && npm start`. Installer: `npm run dist` (Windows). CI does the release.
- The installer is unsigned, so Windows SmartScreen warns on first run until a code-signing certificate is added.
- The app's game version equals the web version, so it matches the game server.
- **Full screen** (owner, 2026-11-26: "I can still see my taskbar"): Settings > Graphics has "Full screen: on/off", shown only in
  the app (preload.js `rhDesktop.fullScreen(on)` / `onFullScreen`; ui.js hides it on the web and in an older app). Real full
  screen (`win.setFullScreen`), taskbar covered. Remembered in userData/window.json and the app opens that way; F11 (and
  Shift+Esc to leave) still work and the button follows them. Default off. Windows gets the new shell with the next installer;
  a Mac app on the old shell just shows no button.

## Claude token tracker (2026.11.16)

- A Stop hook (`.claude/settings.json`) runs `node tools/claude-usage.js` after every Claude turn: it reads the session's
  transcript (and subagent transcripts), one row per Claude reply (input, output, cache read, cache write, model, branch),
  and upserts them by message id into Supabase `claude_usage` via `log_claude_usage` (`supabase/claude-usage.sql`). Never fails
  the hook. `node tools/claude-usage.js <transcript.jsonl> --dry` prints a session summary.
- The table is not readable through the API; `claude_usage_report(days)` returns totals only (per day, last 40 sessions, per model).
- Dashboard: https://claude.ai/artifact/SBZjzKFR33gmneBDGY3su4 (slug `cbee14e8-11b5-4a4a-bd7d-ec0a90da7d73`, source
  `tools/claude-usage.html`), live through the owner's Supabase connector (`execute_sql`), else the snapshot baked into the page.

## Next: PvP

Agreed with the owner, built in stages. Profiles shipped in 2026.10.29; stages 1 to 3 shipped in
2026.10.29.1 (online battles). Later releases: 2026.10.29.2 leaderboard scores (best score per
commander per difficulty, `match_score`), 2026.10.29.3 save and continue a skirmish.

1. **Either side can be "you".** Done. Replaced the "human is side 0" assumptions with a local viewer
   side. That covers the camera, fog (`G.seen` vs `G.aiSeen`), selection, the sidebar, notices,
   sounds and the debrief. Test it on one device before any networking.
2. **Online play.** Done, in `src/net.js`. How it works:
   - The host plays side 0 and the guest side 1. Both build the map from the same seed. The guest's
     copy has `G.remote` set: it never simulates, and `damage()` does nothing there.
   - About 10 snapshots a second carry only the entity fields that changed (host timers are left
     out), new effects, fog and ore changes, team state, and events (sounds, shakes, ground marks,
     the guest's announcer lines). Things set off inside `updateEffects` (`G.inFx`) are left out,
     because the guest runs the effects itself. Nothing is sent about the host's side, or about
     effects, shots and sounds, in ground the guest has not uncovered. A big battle costs about 15 KB/s.
   - The guest's orders: `net.js` wraps the order functions (`commandMove`, `startProduction`,
     `placeStructure`, `setAuto` and the rest) and sends them to the host. The host only accepts
     them for the guest's own units.
   - `matches.opponent` holds the other player's name; the game may now insert that column.
   Original plan:
   - The host's device runs the battle and the guest's device sends orders.
   - The host sends state snapshots several times a second.
   - The connection is phone to phone over WebRTC, with Supabase Realtime only for introductions
     (signalling). Supabase's free plan caps relayed messages at about 2 million a month, so it
     cannot carry whole matches.
   - Players meet with a 4-letter room code, then pick sides in a lobby.
   - Each match records to `matches` with `mode = 'pvp'`.
3. **Hardening.** Done:
   - A heartbeat every second (the ping shows at the top, next to the opponent's name). After 6
     seconds of silence, or when the channel closes, both phones hold the battle (`G.hold`) and
     show "Waiting for your opponent". The guest knocks on the room code again, the host listens,
     and on reconnecting the host sends a full snapshot (`full`).
   - A phone going to sleep sends `away`, so the other side holds at once.
   - After 2 minutes of waiting, whoever stayed wins (`G.over.how = 'left'`). A phone that was
     asleep that long loses when it wakes.
   - Quitting an online battle is surrendering (`how = 'quit'`). Rematch returns both players to
     the lobby on the same connection.
   - Still to do: real phones over cellular, and a relay (TURN) only if direct connections fail.
   Original plan:
   - Pause with "waiting for opponent" when a phone locks or a connection drops, and resume on
     reconnect.
   - Rematch and quitting.
   - Real phones over cellular. Add a relay server (TURN, such as Cloudflare's free tier) only if
     direct connections fail.
4. **Later:** ranked play, matchmaking and a PvP leaderboard.

**Online rules (agreed, not built yet):** balance can differ between single player and online.
Plan: an "online rules" table in `src/data.js` listing only the stats that differ. It is applied
to the unit, structure and power stats in place when an online battle starts and restored when
it ends, so net.js keeps matching rules by identity. Behaviour changes check the battle's
online flag. The Field Manual notes any stat that differs online. Build it with the first
online-only change.

Lockstep (both devices simulating) was rejected. The simulation uses `Math.random` and
frame-time maths everywhere, so it is not deterministic.

## Defend ally: pick the ally, answer units outside the base (after 2026.11.14.8, not released, team games, both modes)

- With 2+ allies the ALLY button opens a picker (`allyPicker` in ui.js); `setAssist(team, on, side)` stores `team.assistSide` (synced; the guest's order carries the side). `assistAlly(team)` is the picked ally (else the first). A human's units go to and defend only that one; picking another moves the garrison over. The computer still answers any ally's call.
- `defendAllies` also treats an enemy unit as a threat when it is shooting at an ally's unit within `R2` (22 cells) of that ally's buildings (raiders at the base were 14 cells). `node tools/sim/ally-defend.js <repo>` (3 v 3 on Lakeside): old code never answered raiders at the second ally and killed 1 of 2 units hitting a unit outside the base; now 3 of 3 and 2 of 2.

## Tech Center (after 2026.11.15.1, not released, both modes)

- `tech` in `BUILD_DEFS` (both factions, 3x3, 1500 credits, 1000 health, -100 power, needs a Radar Dome). Unlocks the top-tier
  units through their `req`: Mammoth Tank (`['tech']`), Artillery (`['dome', 'tech']`), Attack Helicopter (`['tech']`). The Hind and
  V2 are not gated. A new Helicopter Base gives its free helicopter only if it is `available` (so no free Apache before a Tech Center).
  Models (redrawn at the owner's request: elegant, lots of glass, Red Alert as inspiration only): `STRUCTURES.tech` (Allied glass
  campus: curtain-walled tower and hall with roof lights, geodesic glass dome, glazed entrance canopy) and `SOVIET.tech` (institute:
  arched windows behind a portico, two glazed towers, a drum of windows under a ribbed glass dome with lantern and star spire,
  and a bronze worker statue with raised fist and banner on a granite plinth at the foot of the steps). Sprites rebaked; ground bakes only got a new key.
- Computer: `['tech', 1]` after the Service Depot in `aiNextStructure`; vehicle picks it cannot build yet fall back (Mammoth to Heavy
  Tank, Artillery to Medium Tank); helicopters only when `available`. Headless 1 v 1 on A Bridge Too Far: Tech Center at 370 s (Hard)
  and 580 s (Easy), then helicopters, Artillery and Mammoths.
- The owner plans to use it later for per-unit upgrades bought there and for new units. Online, the server must run the same version.

## Tech Center upgrades and the Comanche (after 2026.11.17.1, not released, owner OK'd for both modes)

- **Upgrades** (`UPGRADES` in data.js: name, cost, `time` s, factions, `unlocks`, `desc`): researched at a Tech Center, one at a time per side
  (`startResearch` / `cancelResearch` / `updateResearch` in world.js, both in netcore `COMMANDS`; the server must run the same version). Paid as it
  goes like production (half speed on low power, `G.diff.speed` for the computer). `team.research` `{ id, progress, spent, stalled }` and
  `team.upgrades` `{ id: true }` are plain data (saved; netcore `TEAM`). Owner's rules: a finished upgrade is kept for the battle even if every
  Tech Center falls; research under way when the last one falls (or is sold) is cancelled and refunded. A unit with `upgrade: '<id>'` is
  `available` only once researched (`hasUpgrade`), and needs nothing else from the Tech Center. Later upgrades can change existing units' stats.
- **UI:** UPGRADES on a finished Tech Center's selection bar (shows the percentage while researching) opens the `#upgrades` card (`openUpgrades`,
  `upFill` in ui.js): Research (the button names what it unlocks, e.g. "Comanche · $1500 · 60 s") / Cancel / Researched. A blue bar under each Tech Center while research runs. "Upgrade complete" is text only (no voice clip yet).
- **Comanche** (`comanche` in UNIT_DEFS, Allies, Helicopter Base, $1500, 180 health, speed 100, sight 8, `standoff`; upgrade "Comanche program" $1500, 60 s):
  needs a free pad like any helicopter (`padRoom`). `standoffFight` (world.js) instead of the plain helicopter attack: it holds near the edge of the
  weapon's reach (`STANDOFF_FAR` 0.92), backs away nose-on below `STANDOFF_NEAR` (0.8; was 0.6) at `BACK_SPEED` (0.55 x speed). Looks as far as its missiles
  reach (`airTarget`). **Chain gun** (`weapon`: 4-round bursts of 11, range 190 (was 150; owner: outrange the MG Team's 150 and the Rocket Soldier's 180), splash 8, warhead `CG`, 15 bursts a sortie): `spareTanks`, so `canHit`
  skips tanks (`isTank`: `draw === 'tank'`) while it has missiles; `airWeapons` swaps in `anyTarget(w)` (the same gun without the flag) once they are spent.
  **Missiles** (`weapon2`: 4, 120 HF, range 210, `tanksOnly`, `lock` 1 s, `bay`): the bays open (`u.bay` 0 to 1 over `BAY_OPEN` 0.4 s, synced, while
  `u.bayHold`), a lock builds while it faces the target (`u.lock`, `u.lockOn`, host timers in netcore `SKIP`), one missile per `rof` (cd2). `fireWeapon`'s `bay`
  branch launches from the side bays in turn (`bayN`), the missile falls clear for `BAY_DROP` (0.22 s, `dropStep`, also run by the guest's `flyShots`) and lights
  with a puff, then flies as any missile. No nose flash for those (`shots` is put back).
- **Looks:** `comancheModel(pal, bay)` (models.js, reworked from photos of the real RAH-66 at the owner's request: stealth grey tinted with the side's colour, faceted body with a dark chine line, flat wedge nose and long chain gun, big angular tandem canopy, wide engine hump with intakes and a tall hub fairing, thick boom, big round fan shroud, tall fin with T-tail and end fins; rotor drawn higher; doors flat out
  with a missile on each when open), `BAY_STEPS` 2, key `'A' + key + 'b' + step` in `hullSprite`; baked (`looks` in bake-sprites.js) and warmed; five-blade
  rotor (art.js); cameo with the bays open. Sprites and ground key rebaked.
- **Computer** (ai.js, Normal and Hard: `aiOf(team).planner`): researches any upgrade it can once it has a Tech Center and 2,500 to spare; Allied
  helicopters are then Comanches 45% of the time (65% when countering armour). Two 18-minute Hard 1 v 1s: researched at 411 / 476 s, up to 2 Comanches, no errors.
- `node tools/sim/comanche.js <repo>`: research cost and refund, kept without a Tech Center, pads full, bays and lock (first missile 1.2 s after coming into
  reach), no gun at tanks while missiles last, missiles 471 of 480 damage, the gun on tanks after (6 bursts, 53 damage), gun only on infantry from 138 px,
  backing off. Staged (2 Comanches, 45 s): 9 of 10 riflemen, 1 of 3 Heavy Tanks killed, no losses; against 6 riflemen + 3 Rocket Soldiers both
  Comanches are lost (RedEye reach 180 is past the gun's 150) for one kill. Balance not tuned further: owner's call.
- **Hunting fixes** (after 2026.11.17.4, both modes; the server must match): with its gun spent and no tank in missile reach it flies home to
  rearm (`gunSpent` in `updateAir`; before, it flew on to the enemy base with only tank missiles and hung there without a shot), and on Auto
  Attack it fights every unit it meets, even under known anti-air (`open` in `airTarget`). Scratch hunt run (2 Comanches, 8 units on the way):
  5 of 8 killed and both lost before, 8 of 8 and none lost after. Landed aircraft's ammunition pips are drawn with `standAt` (a stray black
  bar on the turned view) and a load over 6 is a gauge.
- **Comanches on an ordered target, missiles, spacing** (after 2026.11.17.6, both modes; the server must match; owner: Comanches bunched over an
  enemy base doing nothing): with an attack order on a building it emptied its gun, then could neither hit the building (missiles are for
  tanks) nor go home (`gunSpent` saw a tank or Ore Truck in missile reach) and hovered for good. Now `airTarget` keeps an ordered target only
  while a weapon can hit it, else takes a missile target in reach or goes home. With only missiles left it looks `MISSILE_SEEK` (2) x their
  reach for one before going home (it used to fly home with all 4 beside tanks just out of reach). `spreadHelis` eases friendly helicopters
  holding on a target `HELI_SPACE` (34 px) apart. Staged: refinery attack with a tank and truck beside it, the truck killed by missiles (none
  fired before); a hunt into a base, both Heavy Tanks hit after the gun (none before). `comanche.js` passes.
- **Comanches defend from the pad** (after 2026.11.17.6, both modes; owner: they sat on the pad while the base was attacked): a helicopter
  rearming or repairing on its pad was left out of `defendBase` until fully loaded (the Comanche loads 15 bursts, then 4 missiles). Now a
  landed helicopter answers a raid with `padReady` (half its health, half a load of gun or missiles) and a weapon that can hit one of the
  raiders (`airWeapons`, so a Comanche with only tank missiles waits for its gun against infantry). Jets are unchanged (one pass, full rearm).
- **Missiles at Ore Trucks** (owner's request, both modes; the server must match): `missileMark` (world.js) = tanks and Ore Trucks; `tanksOnly`
  missiles fire at both and the `spareTanks` gun leaves both to them while it has missiles. A Comanche against a parked Ore Truck: all 4 missiles,
  then the gun, 600 to 70 health in 12 s. Field Manual says so.
- Field Manual: Comanche entry (Aircraft), Tech Center text, "Needs" shows the upgrade.
- **Comanche balance** (after 2026.11.17.9, owner's pick for both modes; the server must match): its stats are unchanged, but it costs $2000 (was 1500),
  and SAM Site and AA Gun range is 195 (was 180 / 170; 220, 200 and 190 tried), past its gun (190), so it can no longer strip a defended base from outside
  reach. This affects every aircraft. Staged (2 Comanches ordered onto a powered SAM Site, 60 s, 3 seeds): before, the SAM fell every time and 1-2 Comanches
  lived; at 200 both are lost every time and the SAM keeps about 60% (the same at 220: against buildings only the gun counts). 3 Comanches lose too (SAM 15% left), 4 win with 2 left. At 190 the SAM lost every time (2 Comanches both lived). At 195: 2 Comanches won 1 of 2 runs, 3 lost both (SAM 15% left), 4 won with 2 left. `comanche.js` passes.
- **Tesla Tank** (Soviets, owner's pick for their upgrade; `ttank` in UNIT_DEFS, War Factory; upgrade `teslatank` "Tesla program" $1500, 60 s): OpenRA's
  TTNK numbers ($1350, 450 health, light armour, speed 50), `draw: 'tank'` (so it counts as a tank: the Comanche's missiles go for it), size `tesla`.
  Weapon: Tesla bolt, 75 TESLA, every 2.4 s, range 140, ground only, no power needed. `teslaTurret` (models.js, reworked at the owner's request: a big steel dome with a copper band and a glowing cap on a low armoured drum, blue insulators; was copper windings on a
  mast, blue insulators, glowing ball); `muzzle` fires from the cap (`TESLA_TOP` 10). The computer adds it to its Soviet vehicle picks once researched.
  `node tools/sim/tesla-tank.js <repo>`: Soviets only, locked until researched, kills a rifleman, 132 damage to a Heavy Tank in 5 s, never fires at a helicopter.

## Transport helicopters and Air Assault (after 2026.11.17.11, ON HOLD: not released, owner OK'd for both modes; the server must match)

- **ON HOLD (owner, 2026-11-17): keep this work but do not put it in any build (artifact, test build, Windows/Mac app, game server)
  until the owner says so.** Hidden behind a switch: `setTransports(false)` in data.js (`TRANSPORTS`) leaves `chinook` / `halo` with no
  factions (nobody can build them, so no Air Assault button), `aiOf` drops `lift` (no computer air assaults, no extra Helicopter Bases) and the
  Field Manual leaves them out. Releasing them = change that line to `setTransports(true)`. `transport.js` and `ai-lift.js` turn it on. Open question
  when it comes back: computer drops die within a minute in computer-only games (see the tuning notes below); next ideas were trying it
  against a person, a counter-drop (fly when the enemy army is seen away from home), or skipping paired drops when the wave is outnumbered.

- **Units** (data.js, Helicopter Base, $1000, unarmed, `lift: true`, `carry: 8`): Chinook (Allies, 320 health, speed 75) and Halo Transport
  (Soviets, after the Mi-26, 360 health, speed 70). Models `chinookModel` / `haloModel` (models.js); rotors from `ROTORS` in art.js (the Chinook's
  two turn opposite ways, the Halo's has 8 blades); green pips for soldiers aboard (own alliance only). Sprites rebaked.
- **Passengers are plain data** on the transport (`u.cargo`: type, hp, rank, kills, kw, born), like jets in reserve: boarding sets `alive = false`
  (not a loss), `unloadOne` makes them again with `addUnit` (host only). Shot down loaded: all aboard count as lost (`kill`).
- **Orders** (world.js `updateLift`, `u.order.type 'lift'`): step `pick` (land at x, y, wait for boarders), `go` (fly and land), `drop` (one out every
  `LIFT_DROP_GAP`, then home; empty, it parks there). A guard order on the pad flies home and is repaired there (`padRepair`, split out of `updateAir`).
  Any other order (Auto Attack, hunt) sends it home: it never joins attacks, base defence or scrambles.
- **Controls (option 1):** infantry selected + tap your transport = `commandBoard` (it comes down beside them, or they walk to it where it is parked).
  Transport selected + tap the ground = `commandMove` → `liftTo` (drop and go home, or park if empty). UNLOAD HERE on the selection bar.
- **Air Assault (owner's idea):** `as:assault` in the left strip once the side has a transport (`ASSAULT` in data.js). Tap it, tap where to land:
  `commandAirAssault(team, x, y)` takes a free transport (`liftReady`), the Barracks with the most idle infantry within `ASSAULT_REACH` (14 cells),
  up to 8 of them dealt round-robin by kind (`assaultCrew`: no Engineers, nobody busy or ordered to hold), at least `ASSAULT_MIN` (4). It lands below
  the Barracks, waits up to `LIFT_WAIT` (25 s), flies, unloads (player's troops guard the spot, `manual`; the computer's hunt) and goes home.
  No recharge. Online both commands are in netcore `COMMANDS`; the guest checks `assaultPlan` locally for the button.
- **Computer, by personality** (owner's picks, Normal and Hard; `lift` in `AI_STYLES`, `aiAirAssault` in ai.js; Easy has none). A transport is queued
  first while a pad is free; with every pad taken it builds another Helicopter Base (`aiLiftPad`, up to 3; owner: attack helicopters are never held back). **Rusher:** 1 transport from 0.4 x `firstWave`; every wave takes a drop behind its
  target (`aiLiftWithWave`, `pair: 'behind'`) plus drops of its own every ~100 s (`aiLiftSolo`), rifle-heavy (`prefer`). **Raider:** 2 transports,
  drops every ~90 s behind refineries, power, Outposts and Ore Trucks it can see, landing on the far side from its base, never crossing known
  anti-air's reach and 1.25 x clear of it where it lands (`aaWide`), rockets and grenadiers first. **Balanced:** a drop with each planned wave on its
  flank, full loads only. **Turtle:** `aiLiftDefend` flies idle infantry from the main base to an outlying building (18+ cells from its main yard)
  with raiders at it; they hold there (`unloadOne` mode `guard`); attacks by air only with a wave its stall rule sent (`stallOnly`). Paired drops
  board at launch (taken out of the wave) and wait on the ground (`order.goAt`, kept up by `aiLiftTiming`) to land as the wave's lead gets within
  `LIFT_LAND` (6) cells; spots are tried round the target until one is clear of known anti-air. Hard: a quarter less between drops of their own.
  Allies: no drop within `LIFT_ALLY_R` (10 cells) of an ally's drop of the last minute (`G.liftDrops`). `node tools/sim/ai-lift.js <repo> [minutes]`.
  **Tuning (owner OK'd, after every drop died within a minute):** drops land `LIFT_OFF` (10-12 cells) from the target (was 4-9); soldiers dropped
  with a wave hold the spot (`unloadOne` mode `wait`, `u.liftWait`, netcore `SKIP`) until the wave engages (`aiLiftRelease`: a wave unit fighting or
  within `LIFT_ENGAGED` 8 cells of the target, or the wave gone; at most `LIFT_HOLD_MAX` 75 s), and paired drops land as the wave's lead is
  `LIFT_LAND` (6; was 14: owner, so defenders are busy with the wave) cells out, or at once if the wave is already fighting, and those soldiers attack on landing; the raider weighs Ore Trucks in the open and refineries, Outposts and power away from a main base `LIFT_OUT_W` (4) x
  and lands 4 cells off those (in-base targets: 10-12 cells beyond); balanced pairs only with waves of `minWave` (15)+.
- Owner's choice: everyone gets both controls (no PC / phone split). `node tools/sim/transport.js <repo>` (boarding, drop, parking, Air Assault mix,
  shot down, a forged online order, a Normal computer flying one: 8 men at about 11 min). Not yet tried: two real phones online, save and continue
  with soldiers aboard in a browser.

## APCs (not released, owner's picks for both modes; the server must match)

- `apc` (Allies, a tracked box with a gunner standing in the hatch at an M2 .50 cal) and `btr` (Soviets, an eight-wheeled boat-hulled carrier with a small
  heavy-MG turret), both named APC, War Factory, OpenRA's numbers: $850, 300 health, heavy armour, speed 83, 5 aboard (`carry`, `apc: true`). Heavy MG
  (`sound: 'hmg'`: cal50 / dshk), hits helicopters, not jets. One type per side because wrecks are drawn from the type alone.
- **Boarding** reuses the transport helicopters' code (and is not behind their `TRANSPORTS` switch): infantry selected + tap your APC = `commandBoard`;
  `updateBoard` walks them to the APC wherever it is and `climbIn` (plain data in `u.cargo`). UNLOAD HERE = `commandUnload` (netcore `COMMANDS`): it
  stops and lets one out every `APC_DROP_GAP` (`updateUnload`, `unloadOne`; another order stops it). Pips for those aboard (`cargoPips` in art.js).
- **Destroyed with soldiers aboard** (owner's pick, `apcEscape` from `kill`, host only, not while a beaten side is wiped): each gets out with `APC_ESCAPE`
  (0.5) chance at `APC_ESCAPE_HP` (half) the health they had, not under the player's orders; the rest count as lost. The vehicle's own crew may still bail out.
- **Looks:** `apcHull` / `apcTurret(pal, frame)` and `btrHull` / `btrTurret` (models.js, hulls built with the turret ring at the origin, so turret offset 0);
  the gun kicks back on alternate rounds of a burst (`apcFrame`: `fireT` and `shots` parity, frame 1, baked); a wreck's turret has no gunner. Sprites rebaked.
- **Computer** (every personality and difficulty; `aiApcs` in ai.js): up to `APC_MAX` (2, raider 3) in its vehicle picks; an APC waiting at home takes idle
  staged infantry aboard (no Engineers) and goes out with a wave; loaded in the field it unloads when hurt under half, fighting, hit, or with known enemies within
  `APC_UNLOAD_R` (7 cells), then hunts (`u.apcBack`). Home APCs that join a defence unload too.
- **Engineers capture** (owner's picks, both modes; the server must match): `engineerJob` takes a finished enemy structure (not a hidden Pillbox), any kind,
  Construction Yards included; `updateEngineer` calls `captureBuilding(b, team)` at once and the Engineer is used up. **A Construction Yard takes `CAPTURE_CY`
  (8 s, owner's pick)**: `b.capture` (0 to 1, synced) and `b.capU` (netcore `SKIP`); reset when the Engineer dies, leaves or is sent elsewhere (`updateBuilding`),
  one Engineer at a time, a flashing yellow bar over it (ui.js). The structure keeps its health, takes the
  new owner's side and faction (so its look and colours; faction-only types such as the Tesla Coil draw fine in either), and lets go of the old owner's rally,
  primary, docking trucks, based aircraft and a vehicle at its door; the old side counts a building lost (and loses its upgrades with its last Tech Center),
  the new one `stats.captured`. UI: Engineers selected + tap an enemy structure (the rest of the selection attacks it).
- **Engineer raids** (Raider only, Normal and Hard; `aiEngRaid`): from 0.6 x its first-wave time, every `ENG_RAID_GAP` (150 s) + up to 60: trains 2 Engineers and
  an APC if short, loads 2 Engineers + up to 3 soldiers, drives to the least covered spot round the best known enemy structure (`aiEngTarget`: `ENG_VALUE` worth
  over known guns and seen armed units covering the spot, 12 spots round each), unloads, Engineers capture, soldiers attack it. Engineers left in the field go
  for the nearest enemy structure within 15 cells. `team.engRaid` is plain data (saved).
- `node tools/sim/apc.js <repo> [minutes]`: boarding, the sixth soldier left out, driving, unloading, a forged online order, 40 kills with 5 aboard (about half get
  out, at half health), capture of a power plant and a Construction Yard (the side is out), and a Normal 1 v 1 (balanced against raider): both build and ride APCs,
  raids happen (1 capture in one 20-minute run, 0 with 3 raids in another). `bridges.js`: an enemy Engineer now captures instead of repairing.

## Unit veterancy (after 2026.11.14.12, not released, both modes)

- Owner's request, OpenRA's Red Alert rules (`^GainsExperience` in its `mods/ra/rules/defaults.yaml`). `VET` in data.js: a unit is
  promoted when `killWorth` (cost of what it destroyed, already kept for the debrief) reaches 2, 4, 8, 16 times its own cost.
  `u.rank` 1-4 (4 = Elite): damage dealt x 1.05 / 1.1 / 1.2 / 1.3 and taken x 0.95 / 0.9 / 0.85 / 0.75 (both in `damage`), reload
  x 0.95 / 0.9 / 0.85 / 0.75 (where `u.cd` is set from `rof`), ground speed x 1.05 / 1.1 / 1.2 / 1.4 (`followPath`, `slideOut`;
  **aircraft keep their speed**, their turning-circle maths depends on it). Elite heals 5% every 4 s after 5 s unhit (`vetHeal`).
- `promote` (world.js, from `kill`): only armed units that cost something (`gainsRank`: not Ore Trucks, support planes, pilots'
  free spawns or structures); a gold ring effect and "Unit promoted" / "Unit promoted to elite" (text only, no voice clip yet,
  at most every 12 s). The computer's units earn ranks too; the AI does not reason about them.
- `rank` is a plain unit field: saved, and synced to online guests (so the server must run the same version); `healT` is a host
  timer (netcore `SKIP`). Drawn by `drawRank` in ui.js for every visible ranked unit (gold chevrons, a star for Elite; enemy
  ranks show too) and named in the selection bar. Field Manual row "Veterancy".
- **Voice lines** (after 2026.11.15, owner's pick over a chime or trumpet, which were tried and removed): "Unit promoted." and
  "Unit promoted to elite." in `src/voices.js` (`eva:unit promoted`, `eva:unit promoted to elite`), rendered alone with
  `scripts/make_voices.py`'s `render()` and settings (`af_heart`, 0.93, `EVA_FX`), so the other clips were left as they were. Only
  the unit's owner hears them (`notify`), online guests too.
- Not done: ranks in the debrief.
- **Range** (after 2026.11.22.2, owner's pick, both modes): weapon reach x 1.05 / 1.1 / 1.15 / 1.2 (`VET.range`). Every unit range
  check goes through `wRange(u, w)` in world.js (targeting, engage, approach spot, garrison, bursts, aircraft, Guard reach, missile fuel);
  buildings have no rank so it is plain `w.range` for them. `tools/sim/veterancy.js` checks an Elite tank hits 12% past its normal reach.

## Computer waves, Soviet tank costs, OpenRA armour multipliers (after 2026.11.14.12, not released, both modes)

- **Computer (Normal and Hard):** `defMax` 11 to 6 / 15 to 8, `outpostGuns` 2 to 1 / 3 to 2; a planner wave sends every waiting unit
  (was three quarters) and waits until the army is `WAVE_HOLD` (half) of its cap by count or worth. Computer-only games still never
  end (1 v 1 run to 75 min): waves of 35 to 59 units die within about 100 s of contact, and both sides attack at the same moment.
- **Owner's picks from an OpenRA comparison:** Heavy Tank 950 to 1150, Mammoth 1700 to 2000 (OpenRA's costs). Warheads: `RF` (rifle;
  was SA) 1 / 0.27 / 0.07 / 0.07 for inf / light / heavy / bld, `GR` (Grenadier; was HE) 0.6 / 0.25 / 0.25 / 1, `ART` 0.9 / 0.9 / 0.25 / 0.75 (only the tank figure is OpenRA's; the full OpenRA row was tried and put back).
- Measured after (Hard computers, 20 min): Soviets still lead 8 of 8 1 v 1 on `bridge` and 10 of 10 faction-against-faction 2 v 2 on
  `twinlakes` (either seat); by value lost (4 games) Allies 372,000 to Soviets 283,000. Unit kill counts alone overstate it: Allies field more cheap infantry.

## Artillery 200 health, rifle splash (after 2026.11.15.2, not released, both modes)

- Owner's picks after staged fights (equal credits, `bridge`, 6 seeds, 180 s; open-ground script not in the repo) showed the Allies losing most matchups.
  Artillery health 120 to 200; Rifle Infantry (both sides) bullets splash `splash: 14` px on hostile ground units beside the target
  (`fireWeapon`, bullet branch: full damage at the target, half at the edge, RF multipliers). Before / after: Artillery vs V2 Allies won 0 of 6
  to 6 of 6 (left 2,258 / 4,612 to 5,321 / 3,603); Mixed army 1 to 2 of 6 (left 1,590 / 3,305 to 2,343 / 2,700); Rifles vs Grenadiers still 1 of 6;
  tank rows moved by noise only. Soviet infantry and Mammoths still win most of the rest.
  Then Artillery health 200 to 190 (owner: it won every fight): Artillery vs V2 Allies won 4 of 8 (left 3,828 / 4,096), Mixed 1 of 8, Infantry only 3 of 8,
  Medium vs Mammoth 1 of 8, Rifles vs Grenadiers 1 of 8. Runs vary a lot with 6 to 8 seeds, so treat 1 or 2 wins as noise.
  Then Rifle Infantry range 70 to 120 px (5 cells, OpenRA's M1Carbine; both sides): Rifles vs Grenadiers 1 to 3 of 8 (left 1,866 / 1,866), Mixed 1 to 3 of 8, Infantry only 2 of 8.
  Grenadier splash is the main lever for infantry (22 px: rifles won 2 of 10; 12 px: 7 of 10; 6 px, OpenRA's: 9 of 10): not changed yet.
  OpenRA infantry share cells (`SharesCell` on the foot locomotor, up to 5 per cell), so they do clump; ours keep 1.4 radii apart.
  Then Grenadier splash 22 to 14 px (owner's pick): Rifles vs Grenadiers Allies won 7 of 8 (left 2,683 / 1,498), Mixed 4 of 8, Infantry only 3 of 8, Artillery vs V2 3 of 8,
  Medium vs Mammoth 2 of 8, Medium vs Heavy 5 of 8, Light vs Heavy 4 of 8, Rockets vs Mammoth 4 of 8, Rangers + Light vs Heavy 1 of 8.

## Trees sway in the wind and burn (after 2026.11.15.6, not released, both modes, looks only)

- Trees are no longer painted into the ground (or its bake): `groundPainter`'s `prepare` puts them in `P.trees` (same random stream, so
  rocks and bushes are where they were), `newGround` keeps them in `G.ground.trees` (sorted by y; none on the server or for an old
  save's legacy ground), and `drawTrees` (art.js, called from ui.js `draw` before the units) draws them and their shadows each frame.
  Each leans with `windNow()` (world.js, the wind that already blows smoke), harder in rain or snow (`weatherLevel`), with a gust rolling
  across the woods downwind and a little flutter: a shear about the tree's foot. Pines are stiffer, burnt trees hardly move.
- **Burning** (world.js `igniteTrees`, `treeFires`): an `expl` effect of size 9 or more sets the trees within `max(12, 1.4 x size)` px
  alight when it goes off (in `updateEffects`, so each phone does it from the explosions it sees; `litFx` is a WeakSet, not a field, so
  the host never sends it). Each burning tree may catch each neighbour within 16 px (`TREE_SPREAD` 0.22, a few seconds later), so a fire
  spreads a little and dies out. It burns `TREE_BURN` (9) s engulfed (`treeHeat`: ablaze in about 1 s, dies down over the last 3 s; `treeFlames` draws the tree's own shape in rising, flickering flame, 4 frames cached per tree picture, plus flame and smoke effects over the crown), fading into a burnt tree (`burntTreeModel`: a thick charred trunk and limbs with grey ash on top, so it shows against dark woods;
  in models.js, `scenery.burntTrees` / `burntPines`), then leaves a scorch mark (14 px). `G.treeFire` (tree number -> time it caught) and
  `G.treeHot` are plain data, so saves keep burnt trees. Ground rebaked (`groundKey` has a `live-trees` token); sprites rebaked for the hash only.

- **Far views (after 2026.11.16.2, both modes, looks only):** on a big PC screen zoomed right out, Crossroads Village had about 2,900
  trees in view, each drawn with its own sway transform (about 12,000 draw calls, 23 ms a frame); rain was 0.6 ms. Past `TREE_FAR_N`
  (700) trees in view, `drawTreeBlocks` (art.js) draws still and burnt trees, upright, from cached `TREE_BLOCK` (512 px) blocks, redrawn
  when one of their trees catches fire or burns out and dropped 5 s after the last far view; burning trees are still drawn one by one.
  Rain splashes are capped with the view like the drops. Phones never get that many trees in view.

## Soviet radar dish turns, new build-up for every structure (after 2026.11.16.5, not released, both modes; the server must match)

- **Build-up takes `BUILD_UP` (2.5 s, data.js; was 1.4)** after placing: the one gameplay change (owner's pick). `node tools/sim/teams.js <repo> 1 8 bridge 1v1`
  before and after: same 25 buildings at minute 8, so the computer is not held up.
- **`SPINNERS`** (models.js, next to `HEADS`, same layout, kept apart because `HEADS` is keyed by type only and world.js `muzzle` reads it): the Soviet Radar's mesh antenna
  and feed horn (`radarDish`) are no longer in the building's model (the cameo still has them, still). `spinnerSprite(type, faction, angle, stage)`; art.js `drawStructure` draws it on
  its pedestal. `dishAngle` (art.js; a `Map` by building id, never a field on `b`): `DISH_SPEED` 0.9 rad/s, turns from the first frame after the build-up (its 32 facings are made during the build-up, `drawBuildUp`), stops at damage stage 2 and on low power (a new Radar can put a side on low power until it has more plants).
  Not baked. The Allied Radar Dome's small dish does not turn yet (owner's call).
- **`drawBuildUp`** (art.js) replaces the old row crop for `buildT < 1` and selling (`sellT / 1.2`, backwards): the footprint's diamond as a pad with a dashed outline, a scaffold of poles
  and rails at the corners (Allies yellow, Soviets red-brown; back sides before the building, front after), the structure's own model cut at a rising height (`buildSprite`,
  `BUILD_STEPS` 6 layers, made one at a time in the background by `pumpBuild`, warmed by `warmBuild` when an item is READY in the sidebar, dropped by `dropBuildSprites` after 30 s unused;
  not baked), welding sparks, dust at the corners, a white sheen at the end. Until a layer is made the finished sprite sinks into the pad, clipped to the footprint's front edges.
  Everything comes from `k`, the building's id and `G.t`: no state, no effects.

## Construction Yard crane (after 2026.11.17.2, not released, both modes, looks only)

- The tower crane's jib (both factions) is a turning part, `SPINNERS.cy` (models.js `towerJib`; only the cameo keeps it in the model).
  art.js `craneState` / `drawCraneHook` (kept by building id, never on the building): when its side places a structure within
  `CRANE_REACH` (16 cells), the jib swings to it (`CRANE_SPEED`), the hook (`CRANE_HOOK`) works up and down while it goes up, never
  into the yard's roof, an amber lamp blinks at the tip, and `CRANE_HOLD` (2 s) after the build-up it swings home (angle 0 = rest).

## Flags fly in the wind (after 2026.11.16, both modes, looks only)

- The modelled flags (Allied Ore Refinery, Allied and Soviet Outposts) keep only their poles in models.js; the cloth is drawn
  live by `drawFlag` (art.js) from `FLAG_SPOTS` (pole x, y, top, cloth length, height, Soviet star) in `drawStructure`. It
  streams downwind with `windNow()` (world.js), waves faster and harder in a gust, droops when the wind drops, and is
  foreshortened (never under 60% of its width) when the wind blows up or down the screen. The village garrison flags use it
  too. Sprites rebaked (the Allied refinery; Outposts are not in the sheets).
- **Banners** (Soviet Construction Yard, Refinery, Barracks, War Factory, Tech Center): `BANNERS` in models.js holds each one
  (`[x0, x1, face y, top, length]`); the models keep only the steel rod (`bannersV`) and `drawBanners` (art.js, from
  `drawStructure`) draws the cloth: its lower end swings sideways with the wind's east-west push, a ripple runs down it
  (faster in a gust), dark hem, gold star. Soviet sprites rebaked.

## Rain on Lakeside, lightning (after 2026.11.15.6, not released, both modes, looks and sound only)

- Lakeside has `weather: { kind: 'rain', chance: 0.5 }` (A Bridge Too Far and Twin Lakes still have none, owner's call; see
  "Rain and water rules").
- **Lightning** in any rain (`lightning`, `lightningAt` in art.js, from `drawWeather`): each second of battle clock rolls from the weather's
  seed, so every online phone flashes together; none under level 0.45, up to `LIGHTNING_RATE` (0.05 a second) in the heaviest rain. Every strike:
  a double screen flash (skipped with prefers-reduced-motion, `calmFlash`) and `thunder` (audio.js FX: crack and a 4 s rolling rumble on a looped
  noise source) 0.25 to 1.85 s later. No bolt is drawn for these.
- **Bolts that land** (owner's request, **both modes, gameplay**; world.js `lightningStrikes`, `boltStrike`, host only, so the server must run the
  same version): `BOLT_SHARE` (0.35) of strikes (the 4th number of `lightningAt`) come down as a visible bolt (the `bolt` effect, drawn in art.js
  `drawEffect`) on a random cell of dry land anywhere on the map, every cell as likely (owner: "anywhere on the map"); whatever is there takes it: a finished
  building of any side, a standing bridge span (only maps with `breakable` bridges have spans), a wood or open ground. 2,000 strikes on Lakeside at the start: even over the
  map's quarters (lakes aside), 0.2% buildings, 4% woods. It
  leaves an `expl` (size 12: the trees round it catch) and a scorch, and a fire in `G.bolts` (saved) that burns `BOLT_BURN` (10) s with flames
  and smoke; a building or span hit loses `BOLT_DMG` (10%) of its full health over the burn (`damage(.., 'GR', null)`: no attacker, no alarm).
  Checked: forced strikes every second for a minute (60 bolts, 40 trees burnt, no errors); a hit Construction Yard lost exactly 10% in 10 s.

## Stuck trucks and Outposts, defeated sides blow up (after 2026.11.15.5, not released, both modes)

- **Dock deadlock** (`dockProgress`, `DOCK_PATIENCE` 5 s, `DOCK_BAN` 8 s): a truck holding a refinery's dock claim but getting no nearer lost it to
  nobody and blocked the queue for minutes (Snowbound 2 v 2: 154 stuck-truck samples to 36). `findPath` returned the raw goal when start and the nearest
  open cell were the same cell, so a goal inside water or rock left a unit pushing at the shore for ever (computer Outposts on Twin Lakes, 195 samples to 11);
  it now returns that open cell. `aiDriveStalled` (ai.js): a driving Outpost or Construction Yard idle 20 s unpacks where it stands or picks a new goal.
  `node tools/sim/stuck.js <repo> [minutes] [map] [1v1|2v2]` lists units idle 20 s on an order.
- **Defeated sides** (`startWipe`, `tickWipe`, `t.wipe`): when a side goes `out`, each unit and building blows up at its own moment over 5 s. No survivors
  (`WIPING` stops crew, pilots and building escapees) and not counted in the debrief's losses. A beaten player's "Keep watching" sees the empty base.
  `node tools/sim/wipe-out.js <repo>`.

## Stuck-unit diagnostics (after 2026.11.15.6, not released, both modes)

- Owner's report (Twin Lakes 2 v 2, red attacked while they attacked, a computer side's army went to defend and sat shooting without moving, one soldier
  in the middle "walking" in place) could not be reproduced: 400 random long paths all arrive; a staged raid on one base had its ally's 58 defenders go out
  and none stick; a tight ball of 100 riflemen walks off, and 10 walkers leave a ball of 120 idle ones in 20 s; the squad gather (`aiPincer`) times out.
- So `stuckWatch` (world.js, every 15 s, host only): a computer ground unit with somewhere to go (hunt/attack/move, `assisting`, a path) that has not moved
  6 px in `STUCK_AFTER` (30 s) with nothing in weapon reach is written by `Report.oops('stuck1'..'stuck3', ...)`: at most 3 per match, 60 s apart. Query
  `select id, stats->'errors' from matches where stats->'errors' @> '[{"where":"stuck1"}]'`. The `stack` field holds JSON for up to 2 units: type, side, cell, order,
  `as` assisting, `df` defending, `sg` staged, `dest` (cells), `np` needPath, `pl`/`pi` path length and index, `sn` stuckN, `mv` moving, `tg` [target type, distance],
  `foe` enemy units within 8 cells, `fr` friends within 2, `pin` in a pincer squad. 12 minutes of a 2 v 2 on Twin Lakes: no reports (no false alarms).

## Stall recovery and squad leaders (after 2026.11.15.6, not released, both modes; ideas from OpenRA's bot)

- Compared with OpenRA's `SquadManagerBotModule` / `GroundStates` (bleed branch): theirs drops a squad's order after about 2.5 s without progress and picks a
  target again, keeps a squad round a leader (its slowest unit) and regroups strays on it, and sends defenders only from near the attack. Ours is stronger on
  strategy (flanks, foe scoring, counter-building), so only the first two were taken.
- **Stall recovery** (`stuckWatch`, `unstick`, `STUCK_AFTER` 10 s, checked every 5 s; every difficulty, host only): a computer ground unit with somewhere to go that has not
  moved 6 px, has nothing in weapon reach and is not waiting for a leader: the first stall clears its target and path and re-issues the order (`u.stallN` 1); the
  second sends it home (`scatterSpot`, staged) to rejoin the next wave. `stallN` goes back to 0 when it moves. The first 3 stalls of a match still go to `stats.errors`
  as `stuck1..3` (field `st` is the stall count). Wedged-unit test: re-picked at about 15 s, sent home at about 25 s.
- **Squad leader** (`aiLeader` in ai.js, called from `aiSquads` once a second, Normal and Hard only: Easy has no squads): the slowest unit (nearest the middle if several)
  leads. A unit more than `LEADER_R` (6) + 1.5 x sqrt(n) cells ahead of it toward the target holds still for 2.5 s at a time (`u.waitLeader`, read in `updateUnit`),
  at most `LEADER_MAX` 20 s, then goes on and is not held again for `LEADER_BAN` 30 s. Nothing holds once any unit of the squad has a target or was hit in the last 8 s.
  Measured (24 mixed units sent at an empty base on `bridge`): worst front-to-back stretch 988 to 646 px, the first arrival is slower, 24 of 24 arrived (22 without).
  12 min of a 2 v 2 on Twin Lakes and 8 min of a 3 v 3 on Snowbound: no errors, 32 s CPU for the 3 v 3.

## Path churn: the computer keeps its route (after 2026.11.15.6, not released, both modes)

- Found with the stall recovery on Twin Lakes 2 v 2 (a defender with a destination and no path, `need` true, place 37 of 108 in `G.pathQueue`): in a big fight the computer
  called `goTo` about 140 times a second (`defendBase` / `defendAllies` re-send every defender after a moving target each second), and every call threw away the unit's path and
  put it at the back of the queue, so units spent the time waiting for a route (waits up to 1.5 s, restarted each second). `goTo(u, x, y, force)` now keeps a computer unit's route
  (or its place in the queue) while the new goal is within `max(REROUTE_MIN 3 cells, REROUTE_FRAC 0.15 of the way left)` of the old one and the route is under `REROUTE_AGE` (4 s)
  old (`u.pathT`, set in `processPaths`), so walls, buildings and bridges that change are picked up. `force` (stuck units in `checkStuck`) always re-routes. Humans' orders are unchanged.
  Units waiting for a route per game: about 8,800 samples to 4,800 (3 runs each, 12 min, Twin Lakes 2 v 2); route searches a second in the fight 143 to 100.
- Open: a computer V2 Launcher wedged for 40 s inside its own walled base (path of 5 points, next point 25 px away, free cells around it); seen once in about ten 12-minute runs, the stall
  recovery cannot help (it was already heading for its scatter spot). Not reproduced a second time.
- **PR #11 (walls and gates, JGFortanelli) is merged into this branch** (merge commit). `tools/sim/walls.js` is flaky on its own, with or without this branch: 'a line of wire' fails about
  half the runs (placement depends on trees), 'hunters shoot a way through' 2 in 16.

## MG Team: heavy machine gun infantry (after 2026.11.16, not released, owner OK'd for both modes)

- `hmg` in UNIT_DEFS (both factions, Barracks, $400, 150 health, speed 26, sight 7, `r` 7): one unit drawn as two men. Allies carry an
  M2 .50 cal (low tripod), Soviets a DShK 12.7 mm (two-wheeled carriage, shield). Weapon: SA bursts of 6 x 12, range 150, splash 10,
  `air` + `heliOnly` (helicopters, not jets), sound `mg`.
- **Set up to fire** (`setup` 1.5 s, `pack` 1 s; `u.setup` 0 to 1, a plain synced and saved field): `setUpGun` (world.js) in `engage`
  before firing, and whenever it stands still with no target (it digs in on its own). `followPath` packs it up before it walks;
  `slideOut` is skipped once it has begun. Set up it takes `PRONE_COVER` damage (never goes prone) and `separate` hardly pushes it.
- Drawn by `hmgModel` (models.js; `stampModel` merges two `infModel` figures, internal types `hmgG` gunner and `hmgL` loader):
  frames 0 and walks carrying, 4 setting up or packing, 5/7 set up. art.js `drawUnit` picks by `u.setup`. Dies as two ragdolls.
  Sprites and ground rebaked. Field Manual entry; the computer trains some (`mgs` in ai.js: 12%, 30% against infantry).
- `node tools/sim/mg-team.js <repo>`: first shot after about 1.5-1.9 s, half damage set up, no movement while packing. Tuned with a
  staged fight: 2 set-up teams against 8 riflemen (equal cost) won 6 of 8 (100 health / 9 damage won 0 of 8).
- **Sound and smoke** (owner's request): `sound: 'hmg'` -> `weaponSound` plays `cal50` (Allies) or `dshk` (Soviets), recorded
  layers in audio.js `COMBO` (the `mg` clip pitched down to 0.62 / 0.72 under a short pitched-up `cannon` thump; the DShK adds the
  SKS crack), synthesised `FX.cal50` / `FX.dshk` if the recordings are missing. No new recordings, so CREDITS.md is unchanged.
  `fireWeapon` puffs light smoke from the muzzle every round and, 40% of rounds, a slower wisp off the hot barrel.
- Online: the server must run the same version.

## Sniper (Allies) and Flamethrower (Soviets) (after 2026.11.23, not released, owner's picks for both modes; the server must match)

- **Release candidate 2.10 (owner, 2026-12-20, both modes; the server must match): the Sniper keeps the limit of 5.** Public release
  2026.12.18 (`main`) had made it a General Rank 3 choice with no limit and removed the Scout Marksman; the owner's decisions for the
  release candidate: General Rank III, one point, $700, at most 5 alive or queued, the Marksman stays removed. An old save with more
  than 5 (from 2026.12.18, or a Marksman loaded as a Sniper) keeps every one of them; `startProduction` answers `'limit'` until alive
  and queued together fall below 5 (`tools/sim/sniper-migration.js`). The computer buys it with its 5th point (after Composite Armor).
- **Sniper** (`sniper` in UNIT_DEFS, Allies, Barracks, $700, 60 health, speed 30, sight 9). **Since 2026-12-18 (owner,
  Phase 2.6, both modes; the server must match): a General Rank choice**, `gen: 'sniper'` (rank.js GEN_TREE.allies `sniper`, rank 3,
  1 point, "Sniper Program", in place of the Scout Marksman, which was removed in 2026.12.18: save.js `GONE` loads a saved Marksman as
  a Sniper), unlocked by the existing `unit` node mechanism (world.js `available`: `d.gen`). The Tech Center research "Sniper program"
  ($1500, 60 s at the Barracks, `req: tech`) is gone; a save that had finished it gets the choice free; research under way is refunded and does not grant the
  choice (save.js revive). Owner: at most 5 on the map at a time: `max: 5` on the def, `unitCount` (world.js) counts alive ones,
  those aboard a transport and those queued; `startProduction` answers `'limit'` (ui.js: "No more than 5 Snipers at a time"). Weapon:
  one round of 125 `SN` (new warhead: infantry 1, light 0.1, heavy 0.03, buildings 0.03, no aircraft) every 3 s, range 230 (past the MG
  Team's 150 and the Rocket Soldier's 180), sound `sniper` (audio.js COMBO: the rifle pitched down over a light cannon thump; synthesised
  fallback). Kills any single soldier in one hit standing (prone ones keep half: an MG Team survives one).
- **Flamethrower** (`flamer`, Soviets, Barracks, `req: ['tech']`, no research and no cap; $400, 70 health, speed 30): fireball (FIRE) 30
  every 1.4 s, range 80, splash 16, drawn as the Flame Tower's stream from the nozzle (no muzzle flash). Owner: when he dies he may
  explode and set infantry round him on fire: `explodes: 1/3` (owner's pick) -> `flamerBlast` (world.js, from `kill`, host only, not in a
  defeat wipe or inside a house): `FLAMER_DMG` 25 FIRE to every ground unit within `FLAMER_BLAST` 36 px, **friend or foe**, and infantry
  in it burn (`setOnFire`: `u.burnT` `BURN_TIME` 4 s, `BURN_DPS` 15 in `BURN_TICK` 0.25 s ticks, trailing flames; credited to whoever
  killed the Flamethrower). `burnT` is synced and saved; `burnBy` / `burnTick` are host-only (netcore SKIP). A Flamethrower killed in
  the blast can go up too (chains).
- **Looks:** models.js `infModel`: Sniper with a boonie hat, painted face, a long rifle with a scope (aim pose to the shoulder); Flamethrower
  with a gas mask, two fuel tanks with red bands on a back frame, a fire wand with a pilot flame. Idle poses in art.js `IDLES`. Sprites,
  normals and ground key rebaked.
- **Computer** (ai.js): takes Sniper Program in AI_GENERAL after Composite Armor (its 5th point; it no longer researches it); when it can, 12% of infantry picks (30% against infantry) are
  Snipers (Allies, while under the cap) or Flamethrowers (Soviets).
- Field Manual entries. `node tools/sim/sniper-flamer.js <repo>`: locks and factions, the cap (queue, alive, room after a loss), a
  rifleman one-shot at 215 px, 12 damage to a Heavy Tank in 9 s, blast rate about 0.3 over 60 deaths, burns both sides and not at 80 px,
  burning takes 42 of a rifleman's 50 (prone), a Flamethrower kills 3 still riflemen in 8 s.

## Aircraft crashes in 3D (after 2026.11.23, not released, looks only, both modes)

Owner: "with the new camera angle lets add better physics to our plane and helicopter crashes". What a crash damages (20 on impact,
35 to what it skids over, 60 to a structure in its path, crashLanding's 30) and where it can go are unchanged.
- **Attitude** (world.js `updateCrash`): `fx.pitch` (nose down positive) and `fx.roll`, drawn by turning the model (models.js
  `tiltSprite` / `tiltModel`: the voxels turned through pitch and roll, sampled backwards so there are no holes, then rendered at the
  heading as usual). Steps of `TILT_N` 16 to a turn; pictures only kept (`TILT_KEEP` 500, oldest dropped), at most `TILT_BUDGET` 1
  new one in any 30 ms (1.5 to 4 ms each on a desktop), otherwise the last one (art.js `CRASH_LAST`, off the effect so not saved or
  sent). Level: the usual sprite. `airBuild` (models.js) holds the aircraft models by type for `hullSprite` and the tilt.
- **Height on hills:** `fx.z` is on the drawn ground's scale (look.js `gLift`, view px); `fx.alt = fx.z - crashGround` each step, so a
  plane comes down on a hillside where the hill is. The server has no `gLift` (flat: only the moment of impact differs a little).
- **Jets:** lift fades, the nose follows the flight path down (pitch eases to atan2(vz, speed)), the roll banks the flight path into
  a spiral. Comes in steeper than `CRASH_STEEP` 0.9 rad: nose-in, a bigger blast and crater, done. Shallow with a wing tip down
  (|sin roll| > `CRASH_TIP` 0.55) above 60 px/s: cartwheels (spins round, sheds the wing, bounces once). Otherwise bounces once if hard,
  then skids on its belly or back, slowed by the ground and pulled down any slope (`crashSlope`), and burns where it stops.
- **Helicopters:** spin up round the mast (as before), the main rotor holds the fall to `CRASH_HELI_VZ` 38 (autorotation), and they
  wallow (pitch up to 0.35, roll up to 0.45, swinging wider as they fall). Down: four blade pieces fly off and it rolls onto its side
  (`fx.tip`, 0.55 s), then burns.
- Checked: a sheet of tilted MiG and Hind pictures, a browser recording of five shot down over a base, and 25 s of six crashes without
  a browser. Sprites, normals and ground rebaked (models.js changed).
- **Breaks up on a bounce** (owner: "if planes hit the ground and bounce ... they need to break into a bunch of pieces"): where a jet
  used to cartwheel or bounce, `breakUp` (world.js) ends the crash: three blasts along its path, wings and tail in the side's colour,
  three fuselage sections, two burning engines and 12 small bits (`frag` effects) carried on at 60-120% of its speed and thrown up,
  tumbling and bouncing; `crashLanding` (wreck, fire, its 30 damage) where it hit. So no skid after a bounce (the skid's 35 / 60
  damage now only comes from a jet that lands without bouncing). Headless: 19 of 20 test jets broke up, one went in nose first.

## Mined ore rests in team games (2026-11-26, not released, owner's pick for both modes; the server must match)

- Owner: in 3 v 3 "ore trucks never really leave peoples spawns". Team fields regrow `ORE_REGROW_PER_SIDE` x sides cells per tick
  (6 in a 3 v 3), so home fields never fell below `FIELD_EMPTY`; about 80% of all income was regrowth.
- Now (team games only, world.js `growOre`) a cell mined within `ORE_REST` 40 s does not regrow (`G.oreMinedT`, Float32Array of
  the time each cell was last mined, set where trucks take ore; host only, saved; older saves lack it and regrow as before).
  `ORE_REGROW_PER_SIDE` and `TEAM_BARE_BOOST` are `let` switches for tests: `ORE_TWEAK='...' node tools/sim/ore-econ.js`.
- Tests, `ore-econ.js <repo> 6 15` (bridge, Hard, seed 1000), "away" = trucks on a field other than the two nearest their start,
  at 5 / 10 / 15 min:
  - Before: away 30 / 36 / 49%, income a side a minute 5.7k / 19.2k / 17.6k, 45k ore left at 15 min.
  - Rest 40 s (picked): away 30 / 47 / 72%, income 5.3k / 14.8k / 10.0k, 53k left.
  - Rest plus half regrowth and no bare-cell boost (rejected): away 29 / 76 / 63%, income 5.5k / 10.3k / 4.2k, 7k left (map mined out).

## Ore Trucks stay on the field they are sent to (bug fix, both modes)

- Owner: "if i tell ore trucks to harvest a specific field they need to keep going to that field until its empty". A truck sent to ore
  kept that field only until it fell under `FIELD_EMPTY` (300), and took ore outside it when another truck held the field's last cells.
  Now `commandMove` sets `u.fieldPick` (saved, plain): `pickField` keeps that field while it has any ore, `findOre` takes a cell in it
  even if another truck has it before going elsewhere, and `nextOreCell` stays inside it. At 0 the flag clears and it picks fields as
  usual; a move order off the ore clears it too. Headless: a field thinned to 700 ore was mined to 0 (regrowth and a refinery trip
  between), then the truck moved on.

## Specialist (both sides) (after 2026.11.23, not released, owner's picks for both modes; the server must match)

- **Unit** (`spec` in UNIT_DEFS): Barracks, `req: ['tech']` (no research), Allies and Soviets, `max: 2` (owner's picks), $1200, 150 health,
  speed 36, sight 6. Assault rifle: 9 RF x 4-round burst every 0.9 s, range 140 (rifleman 7 x 3, 120).
- **Explosives** (`demo: true`, world.js `demolish` from `engage`): any time his target is an enemy structure (an attack order, a hunt, or
  one he picks up himself) he walks beside it (`besideSpot`), plants for `SPEC_PLANT` 1.5 s, then moves `SPEC_CLEAR` past its edge and
  will not take another structure until it blows (`u.clearT`; a hunting one goes back to hunting after it, `u.rehunt`). `SPEC_FUSE` 5 s
  later `c4Blast` destroys it whatever its health (owner's pick) and hurts ground units within `C4_SPLASH` of its edge (80 HE, either
  side). One charge a structure (`b.c4T` blow time and `b.c4Team`, synced; `b.c4By` host-only, netcore SKIP); dropped if the structure
  comes over to the planter's side. The owner is told "Explosive charge planted on our base". art.js `drawStructure` flashes the whole
  structure red (`redSprite`: its sprite in solid red, pulsed over it), faster as the fuse runs down, for both sides (owner: no countdown bar).
- **Smoke** (`smoke: true`, `throwSmoke` from `damage`, host only): hit by an enemy, `SMOKE_CHANCE` 0.3 a hit and at most once every
  `SMOKE_CD` 25 s (owner's pick: automatic, no button), a cloud `SMOKE_R` 1.8 cells across a little toward the shooter for `SMOKE_LIFE`
  12 s, thick (owner: about 30 puffs at once, then one every 0.035 s, near-opaque) (`G.smokes`, plain data, saved; online copies see only the puffs, sent as effects). `clearShot` -> `smokeBlocks`: no direct fire
  through, into or out of a cloud (lobbed rounds go over; within `SMOKE_NEAR` 1.1 cells they still see each other; to or from aircraft
  only if the one on the ground is inside). So `acquire` skips them, and units ordered at a target walk round or in (as for cliffs).
- **Looks:** a beret (Allies green, Soviets maroon) and dark glasses instead of a helmet, two satchel charges and an aerial on the back,
  the rifle. Sprites, normals and ground key rebaked. **Computer:** 8% of infantry picks once available (cap permitting).
- Field Manual entry. `node tools/sim/specialist.js <repo>`.

## Computer personalities (after 2026.11.16.5, not released, Normal and Hard, both modes)

- Owner's report: on Normal every computer side attacked at the same moment. Measured (headless 2 v 2 on Twin Lakes): all four first
  waves at 724-725 s. Cause: `firstWave` is the same for every side, and by then each had ~92 units, past `ARMY_FULL`, which skipped the
  random `aiGap` timer; after that, waves went whenever the army refilled (6 of 7 before their timer), so the timer never mattered.
- **Timer fix (all styles):** a full army now halves what is left of the wait once (`team.fullCut`) instead of skipping it.
- **Styles** (`AI_STYLES`, `aiStyle`, `aiOf(team)` in ai.js): each computer side rolls `team.style` (rusher, turtle, raider, balanced) the first
  time it thinks (also a side the server hands over) and keeps it (saved). **A pick is completely random** (since 2026.11.17.14: `STYLE_DUP_CHANCE` 0.1 keeps a roll that matches an ally's style, else it is rolled again among the unused ones, so allies rarely share one); enemies may too.
  `aiOf(team)` is the difficulty's `ai` settings with the style applied (cached per difficulty and style); every team-scoped `G.diff.ai` in
  ai.js (and the air-strike gate in world.js `launchGroups`) reads it. Easy (no planner) has no styles. Hidden from players; Field Manual says they exist.
  Rusher: first wave -180 s, waves at 30% of the cap, waits x 0.6, 2 fewer defences, half the walls, one held house fewer.
  Turtle (owner: scout sooner, attack a bit earlier; 2 v 2 Twin Lakes: both turtles attacked by 16-18 min, before one never did in 24): +90 s (was +210), waves at 75%, waits x 1.2 (was 1.4); every style scouts from the difficulty's `firstWave`, 3 more defences, +1 Outpost gun, walls x 1.6, one more house, splits only from 18 / 30 units.
  Raider: waves at 40%, air strikes x 0.6 apart, splits from 8 (3 squads from 12, 75%), targets refineries, power and Outposts (x 1.5) and avoids guns more.
- Measured after (Normal, headless; scratch script, not in the repo): 1 v 1 first waves 915 / 1039 s; 2 v 2 first waves 597, 921, 1164, 1382 s
  (rusher, raider, turtle, turtle); 3 v 3 Lakeside 678 (rusher), 811, 832 (balanced), 956 (raider), 1010 (turtle). Allies' styles differed every run.
  Balanced's first wave is now 12:45-15:45 on Normal (was 12:00 exactly). The server must run the same version.

## Computer allies spread out, then gang up together (after 2026.11.17.1, not released, every difficulty, both modes)

- Owner's report (match 2d652450, Normal 2 v 2): both enemy computers attacked only them until beaten (the old `aiPickFoe` gave +0.5
  for a foe an ally was on). Now `aiPickFoe` (ai.js, every 30 s) has two phases per alliance. **Spread:** `aiSpreadPlan` gives each
  computer side (in side order) the nearest found enemy no earlier one has taken, so each player base gets its own attacker; an enemy
  whose base is still hidden is not counted, so two may share the one found meanwhile. **Gang:** once the alliance's computers have sent
  `SPREAD_WAVES` (3) waves each on average (`team.waves`; a turtle sends few, so the total counts), `aiGangPlan` rolls one enemy for the
  whole alliance at random, kept `GANG_HOLD` (360 s) or until beaten, in `G.gang[ally]` (plain data, saved). Owner's picks:
  **the leader** is more likely (weight 1 + strength / strongest's; strength = all armed units' and buildings' cost, not just what it has seen:
  20 extra Medium Tanks on one side made it 62% of picks), and **a breather**: a side that lost a Construction Yard in the last `BREATHER`
  (150 s, `team.cyLostT` set in `kill`) is not picked while anyone else can be, and a gang on it breaks up at the next look (within 30 s). Easy now spreads too (was nearest). Headless Normal 2 v 2 on Twin Lakes: four different targets until minute 28,
  then one alliance on one foe. The server must run the same version.
- **Scouting every base** (after 2026.11.17.18, both modes; the server must match; owner's match b76bd95e, 3 v 3: all three enemy computers attacked only him for 33 min,
  his allies lost no building): a computer stopped scouting at the first enemy base it found, and the spread / gang picks only count found bases, so an alliance
  that had found one player sent everything at that player. Now `aiLaunch` keeps one scout out (`aiScout(team, [], true)`: an idle staged unit, not one waiting
  for a wave; a lost one replaced at most every `SCOUT_AGAIN` 60 s) until every enemy base is found, waves going meanwhile; scouts skip allies' starts, and a
  scout leaving home goes to its k-th nearest start (k = its rank among its alliance's computers). Headless Normal 3 v 3 on Snowbound: before, all three of an
  alliance on side 0 from minute 10 to 14; after, every base found by minute 14 and each computer on its own foe.
- Match reports now record each side's `ally`, `style` and `waves` in `stats.teams` (and `style` in the server's `players`).
- Fire effects lifted past x < 0 picked `flameFrames[-n]` (art.js `drawEffect`): 631 draw errors in that match's last 80 s. Fixed.

## Turtles attack when stalled, more guns, ring their second base; computer army cap 100 (after 2026.11.17.9, not released, both modes)

- Owner's report (match 688f49e9, Normal 2 v 2 on Crossroads Village): the turtle had sent 0 waves at 21 minutes. It waits for `hold` (75%) of its
  army cap, and the player kept killing its units (185 lost), so it never got there; its army piled up by its outlying Barracks and War Factory.
- **Stall release** (`stallAfter` 240 s, `stallMin` 18 in `AI_STYLES.turtle`, `aiLaunch`): once the wave timer (`team.attackAt`) is 4 minutes past
  with no wave, a turtle goes with whatever has gathered if that is 18 units or more.
- **More anti-air** (owner): `aaAdd` 2 on both the starting count and the cap (`aa`, `aaMax` in `aiOf`): a Normal turtle 3 SAMs / AA Guns from the start, up to 5 once it sees aircraft; Hard 4 to 7.
- **More guns:** `defAdd` 3 to 5, and it tops them up from 800 credits (`defRich`; others 1,500). Second base: 4 guns (`guns2`; others 2).
- **Second base ring** (`ring2`): `aiRing` also plans `team.ring2` (`aiPlanRing(team, yard, at, reach)` round the buildings within 12 cells of the
  second yard, `yard` = its id, replanned for a new yard) once `aiBase2Next` wants nothing more there or `RING2_AFTER` (240 s) after the yard
  unpacked (`team.b2At`; one structure at a time shared with the main base is slow), after the main ring is paid for
  (`aiBuildRing` returns false when money runs short).
- **Army cap** (owner): `ARMY_UNITS` 80 to 100 (Easy, Hard), Normal `armyUnits` 90 to 100. Wave sizes that are shares of it grow with it.
- The server must run the same version.

## Turtles: bigger army, better defended; Tesla hits vehicles harder (after 2026.11.17.12, owner's picks for both modes; the server must match)

- **Turtle** (`AI_STYLES.turtle` in ai.js): timing unchanged (owner: not sooner, a bigger army instead): `armyMul` 1.3, its army cap is 130 units and 1.3 x the
  worth (`aiOf`); the extra 30 stay at home to defend (owner's pick): `aiLaunch` measures waves against the usual cap and never sends the newest `keep` units. Defences: `defAdd` 8 (was 5: about 3 more ground guns), `aaAdd` 4 (was 2: a Normal turtle
  5 anti-air from the start, up to 7), `guns2` 5 at a second base (was 4).
- **TESLA warhead** (Tesla Coil and Tesla Tank, data.js): light 1.0 to 1.2, heavy 0.9 to 1.3 (+40% against tanks; owner chose the Tesla Tank too). A Coil bolt does
  130 to a tank (was 90). `tesla-tank.js`: 201 damage to a Heavy Tank in 5 s (was 132). Headless 2 v 2 of Normal computers on Twin Lakes, 14 min: no errors.

## Computer base rings, breaching a long way round (after 2026.11.16.5, not released, Normal and Hard, both modes)

- Owner's pick (by personality): `aiRing` / `aiPlanRing` in ai.js. A turtle from minute 6, a balanced computer from minute 12 once it holds
  3,000 credits (with a War Factory) plans `team.ring` once (plain data, saved): a rectangle `RING_MARGIN` (3) cells round its main base's
  buildings (within 16 cells of its start), skipped past `RING_MAX` (200) cells. Sides facing the enemy first; each side's Gate first (middle
  cell nearest the side's middle with open ground in front and behind, `mids`), then Concrete runs either side of it, paid from what it holds
  above `RING_KEEP` (turtle 800, balanced 2,000), every 15 s. Ring builders lay no `aiWalls` short lines; rushers and raiders keep them.
  Cells it cannot wall (ore, water, rock, buildings, units standing there until they move) stay open, so most rings have a gap or two.
- **Breaching a long way round** (`wallInTheWay` in world.js, both modes, human Auto Attack and computer waves): besides a shut way, a way round
  longer than `BREACH_DETOUR` (1.6) x the way through enemy walls + `BREACH_SLACK` (12) cells counts as walled off (BFS steps of both floods).
- Measured (headless, Normal): 1 v 1 `bridge` turtle 70 pieces + 4 gates by minute 9, income unhurt; 2 v 2 `twinlakes` (2 turtles, 2 balanced)
  all four ringed by minute 14 (69-90 pieces). Staged: a turtle's ring (83 pieces, guns and units removed), 24 Soviet units on a human's Auto
  Attack outside it: 21 breaching at 20 s, 16 inside by 40 s, base gone by 120 s. `walls.js` passes. With computers alone, turtles and
  balanced sides attack little in 24 minutes (2 v 2: 0-3 waves each; turtles late to scout since they scout only after `firstWave`).

- **Buildings off the ring's line (after 2026.11.21.9, not released; owner: "they build a wall with buildings sticking out"):** the ring
  was planned round the base as it stood and `aiFindSpot` knew nothing of it, so later buildings went up on its line (a gap with the
  building poking through) or beyond it. Now `aiPlanRing(team, cy, at, reach, room)` leaves room to grow: at least `RING_ROOM` (12,
  second base `RING_ROOM2` 9) cells from the base's middle each way, still `RING_MARGIN` round the buildings within `reach`; a side is
  pulled in short of any building further out (never inside the margin), else pushed out round it, so its line crosses none; a side on
  the map's edge that a building touches is left out. `aiFindSpot` rejects any spot on a ring's line or the cell either side, and
  takes spots inside the ring of the base it builds for first (outside only once the inside is full, then further out, clear of it).
  Headless Normal 1 v 1s (Snowbound balanced, Frostlight and Twin Lakes turtles, 18 min): buildings across the line 1-2 per game
  before, 0 after (bar ones standing before the ring was planned or against the map's edge); main-base buildings outside
  the ring fell. Rings 83-122 pieces (69-94 before). `walls.js` passes. The server must match.

- **Engineers trained over and over (after 2026.11.21.9, not released; owner: "it looks like he's building nothing but engineers"):**
  `aiEngRaid` (raiders) trained Engineers until two stood idle *at home*; once a second base had a Barracks, Engineers came out
  there, never counted, so it trained one after another (headless Snowbound, seed 5: 20 ordered by minute 20, crowding the army
  cap). Now an idle Engineer away from home walks back to its start (`commandMove`), and every idle or homeward Engineer counts:
  2-3 ordered in the same game. Staged in that game (14 Heavy Tanks at the main yard, army at the second base): 23 of 37 units
  from the second base came to defend within 20 s, so the defence itself reaches a second base's army.

- **Second bases clear of teammates (after 2026.11.21.9, not released, owner's pick for both modes; the server must match):** owner: a
  raider ally "built his expansion base next to me instead of next to the enemy". `aiExpandField` looked only at the side's own
  yards, so in a team game the richest field on its half could be beside a teammate's base or the field it mines. Now it skips
  fields within `BASE2_SEP` + r + 4 of a teammate's Construction Yard or a teammate's planned field (`expField`, an MCV on its way),
  and within r + 8 of a teammate's refinery. Rushers' forward bases are unchanged. Headless Frostlight 3 v 3 (all expanding, seed 3):
  before, three second bases 19-23 cells from a teammate's yard or refinery (two teammates also picked the same field at once);
  after, teammates' yards all 35+ cells apart, second bases spread to the middle and flanks.

## Artillery and V2s fire on what their side spots (after 2026.11.21.9, not released, owner's pick for both modes; the server must match)

- Owner: "make it so v2s and artillery can use the eye sight of other units... in range of it so it can shoot it". world.js `spotter(u)`
  (a lobbed weapon reaching past the unit's own sight: Artillery 12 cells, V2 14.2, both sight 5) and `liveSight(side)`: what the
  alliance sees this moment (sight circles of its units and structures, hilltop bonus as `revealAround`; worked out at most once a step
  per alliance, kept off `G`). `spottedBy(side)` tests a thing's cell. In `engage` (any order but move, not hold-position guard,
  which already uses all uncovered ground): own sight first, else anything in weapon range its side spots; such a target is kept
  while it is in range and spotted (the guard leash widens to the weapon's range). Computers too. Before, they picked targets only
  within sight x 1.5 (7.5 cells).
- Headless (`bridge`, an MCV as target, an Engineer as spotter 3 cells from it): Artillery at 10 cells, no spotter: no fire; with it:
  fires at 1.7 s; V2 at 13 cells fires; hunting Artillery fires; Artillery at 13 (out of reach) and a Medium Tank at 7: no fire.

## Computer second bases (after 2026.11.16.5, not released, Normal and Hard, both modes)

- Owner's pick ("full expansion", by personality): `team.exp2` rolled once (`EXPAND_CHANCE` balanced 0.8, raider 0.8, turtle 0.5, rusher 0.25).
  From `EXPAND_FROM` (600 s), with its main yard standing (`aiMainYard`: a yard within `BASE2_SEP` 18 cells of its start), no second yard
  (`aiBase2`), MCV cost + 2,000 credits, not starved: it picks `aiExpandField` (richest field with 3,000+ ore on its own half, 20+ cells
  from its start, no yard of its own within 18 + r + 4, no known enemy building within 15), stores it in `team.expField` and buys an MCV
  (no queue jump; `EXPAND_RETRY` 300 s between tries). `aiDriveMcv`: an MCV built while the main yard stands has `u.expand` and unpacks
  at the field's home side (r + 4 cells out); otherwise it rebuilds at home as before.
- `aiBase2Next`: refinery, power, Barracks, gun, 2nd refinery, War Factory, 2nd gun, AA once it has seen aircraft (counted within 12 cells
  of the second yard; refineries still under `aiRefCap` + 1). In `aiThink` every other structure goes there (`team.alt2`); `team.buildAt`
  ({ id, type }) makes `aiFindSpot(team, type, at)` anchor on that yard. `aiFindSpot` otherwise anchors on the main yard.
- Headless (exp2 forced): 1 v 1 `bridge` both yards up at about 11-12 min, full second base by 18 min; 2 v 2 `twinlakes` 3 of 4 expanded
  (one found no field). A first version let an MCV whose field stopped qualifying unpack at home (a raider ended with 4 yards): fixed with `expField`.

## Rusher forward base (after 2026.11.17.12, owner's picks for both modes; the server must match)

- A rusher no longer builds the own-half second base (`EXPAND_CHANCE.rusher` 0). Once it has found an enemy base (`enemyBaseKnown`), with its main yard
  up, MCV cost + 1,000 credits and not starved, it buys an MCV for `aiForwardSpot` (ai.js): `FWD_DIST` (35) cells from the nearest known enemy building
  toward its own start (up to about 45 degrees either way), clear of every known enemy building by 31 cells and of known guns by their reach + `FWD_GUNS` (6),
  reachable by land (`walkDistances`), near ore preferred. `team.expField` gets `fwd: true`; `aiDriveMcv` drives to the spot itself; `aiBase2Next` builds power,
  Barracks, War Factory, a gun, a refinery only with ore within 10 cells, more guns, AA. New units come from the newest producer, so out of the forward base.
  Retries `EXPAND_RETRY` (300 s) after it is lost. Headless Normal 1 v 1 (rusher against balanced): `bridge` forward yard at 14 min, 31 cells from the nearest
  enemy building, rusher won at 26 min; `twinlakes` yard at 13-14 min, 43 cells off (it unpacked short of its spot), rusher won at 20 min.

## Computer allies answer calls later and from nearer (after 2026.11.15.7, not released, both modes)

- Owner's request: attacking one computer always brought the other's army at once. In `defendAllies` (world.js) a computer ally now sends only idle units within `AI_ALLY_REACH` (35 cells of the raiders, was 70)
  and only after the ally's base has been under attack for `AI_ALLY_DELAY` (10 s, `team.allyT`, a host timer cleared once the area is calm; units already assisting are not held). Humans' Ally button is unchanged.
  Checked headless (2 v 2 of computers, three raiders at one base): an ally 14 cells off answers between 9 and 13 s, one 67 cells off never comes; `ally-defend.js` unchanged.

## Defenders kept waiting for routes (after 2026.11.16.4, not released, both modes)

- Owner's report (Crossroads Village): units sent to defend an ally, or leaving the base on Auto Attack, stopped in a pile and moved again after a while.
  Cause: `defendAllies` / `defendBase` re-send `goTo` to every defender about once a second as the raider moves, and for a human's unit each call threw away
  its route and put it at the back of `G.pathQueue` (the computer's units already kept theirs). Staged (Village, 70 units sent to an ally, raiders arriving):
  30 to 46 units stood waiting for a route for about 26 s; now 0 to 9.
- `goTo(u, x, y, force, auto)`: `auto` (the game's own re-sends in `defendAllies` and `defendBase`) gives a human's unit the computer's route-keeping rule.
  Player orders still re-route at once. `processPaths` serves a human's unit first (within the first 64 queued) so a big computer wave cannot hold an army in the queue.
- Ruled out: the infantry lanes (100 units leaving a base on Village: biggest group within a cell 17.7 with lanes, 19.2 without) and the fight fan (`approachSpot`),
  which needs a target in sight. Not reproduced: a pile in front of the base after Auto Attack with no enemy in sight; a phone's slower route-finding is the guess.
- **Pile diagnostic** (`pileWatch` in world.js, every 5 s with `stuckWatch`, host only, reports only, both modes): 20+ of a human side's ground units with no target within 40 px, 70% not moving, some with a destination or waiting for a route, for 10 s.
  The first 3 a match (60 s apart) go to `stats.errors` as `pile1..3`; `stack` is JSON: `n`, `c` cell, `np` waiting for a route, `mv`, `dd`, `ord`, `ty`, `q` path queue length, `rock` blocked cells within 3 cells, `auto`, `assist`, `old`, `sn`.
  Query: `select id, stats->'errors' from matches where stats->'errors' @> '[{"where":"pile1"}]'`. Staged: a forced heap reports (all 23 waiting for a route); a 100-unit Auto Attack march and a defend-and-return of 70 units report nothing.
- The owner's piles were on Crossroads Village (2026.11.16.3), on the land strips between a lake and the village, which the lakes reaching the village (2026.11.16.3) funnel armies through; a Lakeside run with 150 units showed no heap.
- **The real cause of the piles: route corners** (after 2026.11.16.4, both modes). A column shares its route's corner points, and `followPath` needed a unit within 7 px of
  each before it turned, while `separate` keeps friends 1.4 radii apart: in a crowd units could not reach the point and milled round it, moving but going nowhere, until
  the others had gone (staged Auto Attack on Village: 11 of 24 piled units on one corner at 10-30 px, the pile in the same 2 cells for 10-15 s, on open ground). Now
  within `CORNER_R` (1.5 cells) of a corner a unit with a clear `los` to the next point takes the corner (`u.cornerT`, checked every 4 steps; netcore `SKIP`).
  100 units on Auto Attack with three computer sides marching, 75 s, 2 seeds: worst pile within 40 px 31-33 to 19-22, average 20 to 14, the army 56 to 74 cells out.
  `bunching.js` 4 x 90 s unchanged (3.32, 7.7% six or more, worst 10), `rally.js` and `village.js` pass. Slowing `findPath` to phone speed did not change the piles,
  so the route queue (above) was a smaller part of it.

## Defenders running back and forth (after 2026.11.17.4, not released, both modes; the server must match)

- Owner's screenshot (Crossroads Village, night): a computer side's units in a strip between woods by its Helipad and Tesla Coils, running back and
  forth; match a90f56b1 reported `stuck1..3` there (staged and assisting units, moving but no further on in 10 s, 17-25 friends within 2 cells).
- **Main cause:** `defendBase` gives a defender a raider up to 32 cells off every second; the unit's own look round (`updateUnit` think) dropped any
  target past 1.5 x sight (or far from its guard spot), took a nearer enemy and `engage` routed it there; next second the raider again. Each switch
  threw the route away, so defenders turned round every second. Now a target that is in `team.raiders` is kept by a `defending` unit (`told`).
  `flip.js`-style count (goTos alternating between defence and engage within 1.5 s, 20-min Normal 2 v 2s on Village): 8,464 to 2,007 and 15,160 to 1,240.
- **Crowds:** a unit that gets no nearer its next route point for `SQUEEZE_AFTER` (1.5 s) walks through its allies for `SQUEEZE_FOR` (3 s)
  (`u.prog`, `u.squeezeT`, skipped in `separate`; friends in its way are moved aside); a waiting unit (guard order) stuck within 4 cells of its spot
  settles where it is; a guard unit shoved off its spot does not walk back when a friend stands there now (`spotTaken`); `scatterSpot` only uses
  `roomyCell`s (3 x 3 free, not in a gap under 4 cells wide), so waiting units no longer park in the gaps between woods.
- `ally-defend.js`, `rally.js` pass; `bunching.js` 4 x 90 s: 3.28 average, 10% six or more, worst 9 (unchanged).

## Units sent to one spot get a cell each (after 2026.11.17.18, not released, both modes; the server must match)

- Owner's report (match b76bd95e, Frostlight 3 v 3, Normal): green (a balanced Allied computer) kept a pile of units by its Airfield; they walked into it,
  and Rocket Soldiers pushed out walked back in. Cause: defenders going back after a defence (`defendBase`, `defendAllies`) all had the same post, the
  rally point (hunting units pulled into a defence get `rallyPoint`), and `aiSquads` retreats, `aiScoutDone` and the wave gather (`aiGather`, random within
  1.5 cells) did the same. Now `spotDealer(team)` (world.js) gives each unit its own open cell round the point (flood over open ground, nearest first,
  skipping cells friends stand on or wait for; vehicles keep a cell clear round them). `aiPincer` counts a group there within `max(5, 2 + sqrt(n))` cells.
  Headless Frostlight 3 v 3 (sides styled as in that match, 22 min): green's 15-20-unit piles on its rally point (23 samples) to none.
  `ally-defend.js`, `rally.js` pass; `teams.js` 2 v 2 Twin Lakes 12 min, no errors.

## V2 rocket raised to fire (after 2026.11.16.4, not released, owner OK'd for both modes)

- The rocket lies flat on the truck's bed and is raised on its rail before it fires, like the MG Team's set-up: `setup: 1.5`, `pack: 1` on
  `v2rl` (data.js), the same `u.setup` field (0 to 1, synced and saved) and `setUpGun` in `engage`; `followPath` lowers it before the truck
  moves. It lowers on its own 3 s after its last target (`u.lowT`, a host timer in netcore `SKIP`). The MG-only parts stay infantry-only
  (digging in when idle, `PRONE_COVER`, the cameo scale). First shot 1.5 s after the order (was as soon as the truck faced the target).
- `v2Model(pal, loaded, up)` (models.js): the rail pivots on its rear end up to `V2_RAISE` (0.85 rad), with a ram; `V2_STEPS` (3) + 1 looks,
  keyed `'W' + key + loaded + step` in `hullSprite`, all baked (`looks` in bake-sprites.js and `warmSprites`). Sprites and ground key rebaked.
  The server must run the same version.

## War Factory door opens (contributor's change by JGFortanelli, not released, both modes)

- The door opens first, then the vehicle rolls out. `spawnUnit` for a ground unit from a War Factory sets `b.doorAt` (a plain
  field, saved and synced) and queues the vehicle in `G.doorQ` (plain data, saved); `updateDoors` (world.js, from `update`)
  makes it `DOOR_UP` (0.5 s) later with `spawnUnit(team, type, from)`. So a vehicle arrives 0.5 s after it is built (host only;
  the server must run the same version). A second vehicle while the door is up keeps it up (`doorOpen` gives where it is).
- The new vehicle carries `outT`, `outX`, `outY` (synced); art.js `drawUnit` draws it rolling from the doorway to where it
  stands and coming out of the dark over `EMERGE` (0.6 s), then calls `drawUnitBody`. The simulation's position is unchanged.
- `drawStructure` draws `factoryDoorSprite(faction, step)` (models.js `factoryDoor`, `DOOR_STEPS` 5) over the door: a shutter
  that rolls up over `DOOR_UP`, stays open `DOOR_HOLD` 1.4 s, rolls down over `DOOR_DOWN` 0.7 s, the dark hall below it.
  The structure's own model is unchanged.

## Bigger paratrooper drops, Airborne division, upgrades lost with the Tech Center (after 2026.11.17.12, not released, owner's picks for both modes; the server must match)

- `POWERS.para.squad` is 10 soldiers (was 7): Allies 7 Rifle + 3 Rocket, Soviets 5 Rifle + 3 Grenadier + 2 Rocket. `dropTroops` lands squads over 8
  on a 22 px ring (was 16) and staggers the chutes 0.14 s (was 0.18).
- **Airborne division** (`para2` in `UPGRADES`, both factions, $1500, 60 s): `launchPower` sends a second transport 70 px to one side and 50 px
  behind, dropping its own squad there: 20 soldiers a drop. The computer researches it like the others (ai.js).
- **Upgrades are lost with the last Tech Center** (owner's rule, replaces "kept for the battle"): `kill` clears `team.upgrades` when a side's last
  Tech Center is destroyed or sold ("Upgrades lost", text only). Queued Comanches / Tesla Tanks wait until re-researched; units already built stay.
  Field Manual updated; `comanche.js` checks the new rule.

## Close Air Support: A-10 Warthog / Su-25 Frogfoot (2026.11.17.18, owner's picks for both modes; the server must match)

- Three Tech Center upgrades in order (`UPGRADES` cas1 $2000 60 s, cas2 $3000 90 s, cas3 $4000 120 s; `needs` the tier before, `req: 'airfield'`, checked in
  `canResearch`; the upgrade card shows "Needs ..." while locked; `desc` may be per faction). cas1 adds the Airfield power `POWERS.cas` (240 s, `upgrade: 'cas1'`:
  `hasPower` gates the sidebar, charging and `powerReady`); cas2 / cas3 send 2 / 3 planes (`casPlanes`), 60 px to either side and 45 px behind the lead.
  Lost with the last Tech Center like every upgrade.
- Planes (`a10` Allies, `su25` Soviets via `CAS_PLANE`; scripted, 520 / 480 health, can be shot down): `updateCas` (world.js, from `updateFlight`). Each makes
  `passes` (2) runs over its spot: on the way in, from `msl.range` (560 px), `perPass` (2) long-range guided anti-tank missiles (AGM-65 Maverick / Kh-29L: `atgm: true`, HF 160 / 165, splash 26, speed 540; not rockets: see below) at vehicles in the area (`r` 150 px;
  `casPick`: heavy vehicles, other vehicles, defences, other buildings, infantry; a different one each where it can), then one gun run (`startStrafe` /
  `tickStrafe` with its own `gun`: 26 AT shells of 28-30, splash 11, walked 96 px) at the best target nearly dead ahead within 170 px; then `CAS_OUT` px on,
  turns (`flyJet`) and comes back; after the last run it flies off. Camouflaged Pillboxes not exposed and garrisoned soldiers are skipped.
- **ATGM missiles** (`w.atgm`, owner: they flew like rockets): `fireWeapon`'s bay branch launches them from a wing pylon 9 px out (left and right in turn), dropped clear for `BAY_DROP` (`dropStep`), then they climb and dive onto the target (`p.arc`, up to 46 px, added in `projH` so the guest and `ui.js` follow), 540 px/s, a long white contrail (life 2.2 s, every 0.02 s), drawn as a slim white body with a dark seeker and a bright motor (ui.js). The hit is `atgmBlast`: full damage to the target, a size-14 explosion with debris, smoke, a small shake, scorch and crater, splash half damage within 26 px, `houseBlast`. `cas.js` (Allies, 1 / 2 / 3 planes): 1,370 / 1,730 / 2,490 vehicle damage, 1 / 3 / 5 of 6 killed.
- Computer: researches the tiers like any upgrade (Normal and Hard); fires at the biggest seen group of 3+ enemy vehicles (`aiCasTarget`), else the thickest part of the base.
- Looks: `a10Model` / `su25Model` (models.js, sprite keys 'G' / 'U', not baked: scripted); power cameo. Sprites rebaked for the hash only. "Air support ready" is text only (no voice clip).
- `node tools/sim/cas.js <repo> [allies|soviets]`: rules, then 1 / 2 / 3 planes against 6 tanks + 3 riflemen in the open (Allies: 1,170 / 1,615 / 2,400 vehicle damage
  of 2,500, 0 / 3 / 4 of 6 killed), and 3 planes beside a SAM Site.

## Captured structures stop being attacked by the captor's side (bug fix, not released, both modes)

- Owner's report: an ally captured an enemy Tech Center while the owner's units were attacking it, and they destroyed it anyway. `captureBuilding` only stood
  down the old owner's units. Now every unit and gun no longer hostile to it drops it as a target; an attack order on it ends (a human side's unit holds where it
  stands, as when a target dies; a computer's goes back to hunting), and a shell or missile in flight does it no harm (`capturedFriend` in `updateProjectiles`
  and `atgmBlast`). Headless 2 v 2: before, 901 to 344 health in 15 s after the capture; after, no damage.

## Computer APCs bail out; bigger Close Air Support area (not released, owner's picks for both modes; the server must match)

- `aiApcs` (ai.js): each computer APC rolls `a.bail` once (`APC_BAIL` 0.5). One that rolled it, with soldiers aboard, below `APC_BAIL_HP` (35%) and hit in
  the last 2 s unloads them whatever it is doing (driving out, going home, defending); Engineer raids keep their own 40% drop. Before, it unloaded only below
  half health while attacking or defending. Headless: 23 of 40 rolled it, all unloaded at 30%, none at 60%, cargo out within 3 s.
- `POWERS.cas.r` (data.js) 150 to 225 px: the circle you pick with and the area the planes look for targets in (`casFoes`), and the computer's cluster count.

## Computer escape MCV to an ally's base (not released, owner's picks for both modes, every difficulty; the server must match)

- Owner's request: in a team game a computer that thinks it is about to be beaten builds an MCV and sends it to an ally's base to rebuild.
- `aiEvac` (ai.js, from `aiThink`): `team.evac` rolled once by personality (`EVAC_CHANCE`: turtle 0.7, balanced 0.5, raider 0.4, rusher 0.25; no style = balanced).
  Triggers once a battle (`team.evacDone`) when it has a yard, an ally with a yard (`alliesOf`, `aiAllyYard`), no MCV out or queued, a quarter of the MCV's cost (`EVAC_PAY`; it pays as it builds: first version waited for the full 2,500, which a
  losing computer never had, so none escaped in two 40-minute 2 v 2s), and either a yard
  below half health hit in the last `EVAC_HIT` (10) s, or at most `EVAC_LEFT` (40%) of its most buildings (`team.peakB`, 5+) left with `EVAC_FOES` (3) enemy
  ground units within `EVAC_NEAR` (14) cells of its yard. It picks the ally with the most buildings (`team.evacFor`), buys the MCV and moves it to the front of the queue.
- `aiDriveMcv` hands that MCV (`u.evac`, the ally's side) to `aiDriveEvac`: `EVAC_OFF` (8) cells from the ally's yard on the side away from the ally's enemy, further
  out and turned after each failed try; another ally if that one has lost its yard, home as usual if none has one. The new yard is a second base (`aiBase2`) while the
  home yard stands, and the only yard once it falls.
- `node tools/sim/evac.js <repo> [diff] [map] [seed]` (forced at 10 min, Normal 2 v 2 Twin Lakes): MCV out at 62 s, unpacked 8 cells from the ally's yard at 131 s,
  outpost, refinery, power and Barracks round it 2 min later.

## Computer comeback: sells off to rebuild its Ore Refinery and War Factory (after 2026.11.17.13, not released, Normal and Hard, both modes; the server must match)

- `aiRebuild` / `aiRebuildChain` (ai.js, from `aiThink`): a computer that once had a refinery (`team.hadRef`) or a War Factory (`team.hadFactory`), has none now, still has
  a Construction Yard and cannot pay for the missing chain (power if it has none, the refinery, then the War Factory) sells a building every 3 s (`sellStructure`; defences
  first, then the dearest of the rest, its Barracks, Helipads and Airfields only when nothing else is left; never the yard, power, refineries, Outposts or War Factories)
  until credits plus pending sales cover it, then builds the chain in that order before anything else (`team.rebuild`). The refinery brings a free Ore Truck.
  `node tools/sim/rebuild.js <repo> [diff] [factory|refinery|both]`: Normal, 0 credits, trucks gone at 10 min: factory back in 73 s, refinery 85 s, both 118 s.

## Turtles: a late big push and help for allies; refinery cap +1 (2026.11.17.18, owner's picks for both modes; the server must match)

- From the owner's 8 latest Normal wins (0 buildings lost in 5, enemy turtles sent no wave in 5 of 7 games, enemy computers mined about 60% of his ore).
- **Refinery cap** (`REF_CAP_OVER` 1 in ai.js `aiRefCap`): the computer may have one refinery more than the human sides' average.
- **Big push** (`pushEvery` 480, `pushMin` 12 in `AI_STYLES.turtle`, `aiLaunch`): at most 8 min after its last wave (or its first-wave time) a turtle goes
  with every unit gathered, its home reserve (`keep`) too, as a big wave (strike units), then digs in again. Normal turtle: first push about 21.5 min.
- **Answers its allies** (`allyReach` 120 cells, `allyDelay` 4 s, `allyNeed` 2.5 x the raiders' worth; world.js `defendAllies` reads them through `aiOf`,
  other styles keep `AI_ALLY_REACH` 35, `AI_ALLY_DELAY` 10, 1.5).
- Headless Normal 2 v 2 (balanced + rusher against two forced turtles, 28 min, 3 seeds on Twin Lakes / Lakeside): turtle waves at 1152-1633 s (pushes at 1290-1291),
  up to 28-136 turtle units at once defending an ally; no errors.

## Defences build in their own slot (not released, both modes; the server must match)

- Owner's request: a power plant and a Pillbox can be built at the same time. `catOf` (data.js) gives `defense: true` structures the category `'defense'`: `team.queues.defense` is a second single slot like `queues.structure` (`isBuildCat`), with its own progress, READY and placing (`placeStructure` picks the slot by type). Same Construction Yard boost. The computer does it too (`aiThink` places and starts per slot; `aiNextStructure(team, c, slot)` picks defences for the defence slot and everything else for the main slot, power first when a defence needs it; what is queued counts as built). Headless 1 v 1 `bridge`, 8 min: no errors, `rebuild.js` unchanged. `pendingStructure` (world.js) still gives either queued item. Old saves have no `queues.defense` (treated as empty).

## Smoother big fights: fixed simulation steps, tree blocks kept (after 2026.11.19, not released, both modes, performance only)

Owner's match ea39d315 (3 v 3, 40 min, a 120 Hz PC at 2560 x 1370): 117 fps early, 50 to 60 once 700+ units were out, and
20 to 37 frames over 50 ms a minute in the big fights (minutes 16, 17, 21, 22, 30).
- **Fixed steps** (`ui.js` frame, `STEP`, `Smooth`): the battle is stepped at 1/30 s whatever the screen's rate (the game server
  and the tests already were). Before, every frame ran `update(dt)`, and a step costs nearly the same however short, so a
  120 Hz screen did about 3 x the work: a 16-minute 3 v 3 on Lakeside cost 577 ms of CPU per game second at 120 steps a second,
  184 at 30 (Frostlight 744 against 243). Between steps `Smooth` draws units, shots and effects part of the way from where
  they were before the last step (x, y, headings turned the short way, height, roll, walk cycle, shots' and effects'
  progress) and `G.t` likewise, then puts every value back straight after `draw` (in a `finally`), so nothing else ever
  sees them. Moves of over 4 cells in a step are jumps and are not blended. Drawing is at most one step (33 ms) behind. Not
  for an online guest (`guestStep` glides its own copy). Checked: hashing every unit, shot and effect after each step and
  after each frame's drawing gives the same values (only the draw sort key `_key` differs).
- **Tree blocks** (`art.js` isoTreeBlocks, far views): blocks are made for up to `TREE_BLOCK_MS` (5 ms) a frame (at least 3,
  as before) and kept `TREE_BLOCK_KEEP` (30 s, was 5 s) up to twice the blocks a screen shows (at least 24), least recently
  used dropped first. The slowest frames of the match drew 2,000 to 3,500 trees one by one after a jump (minimap taps:
  up to 8 a minute), with 20 to 33 ms in `list`. Returning to a spot looked at in the last 30 s now uses the blocks at once
  (headless test: 4,000 to 7,000 trees one by one before, none after). Memory: a block is 640 x 640 (1.6 MB).

## Computer bases only where the army can get out; Close Air Support planes no longer circle at the map edge (not released, both modes)

- `aiOpenSite` (ai.js): a base spot must be reachable on the ground from the main yard (`walkDistances`) with at least `OPEN_MIN` of the
  11x11 cells round it drivable and connected. Used by `aiExpandField` (also: road at most twice the straight line plus 20 cells) and by the
  escape MCV's spot (`aiDriveEvac`, which tries nearby angles and distances for an open one). The forward base already checked reachability.
  (Not confirmed which of these built the base in the owner's snow-map screenshot, so all are covered.)
- Close Air Support (`updateCas`, world.js): a strike on an area near the map edge left the plane circling for ever, because `flyJet` pins it
  inside the world and the area ended up inside its turning circle. A turn that takes over `CAS_TURN_MAX` (6) seconds is given up and the plane leaves.
  Checked by flying an A-10 at three edge spots: before, two still flew after 90 s; after, all left.

## Ally picker was invisible (not released, team games, both modes)

- With 2+ allies the Ally button builds `#allyPick` (`allyPicker`, ui.js), but style.css only styled `#autoPick`, so the card was never shown and the button seemed to do nothing (owner, 3 v AI online). `#allyPick` now shares the overlay rules. With one ally the button still toggles at once.

## WebGL renderer (`src/gl.js`, from branch `claude/webgl`, merged into `claude/ts-look` 2026-11-20)

The whole battlefield is drawn by WebGL2 when it can; `?gl=off` (and no WebGL2, a lost context, or `GLR.paused`) draws
it the 2D way as before. Drawing only: rules, saves and online play do not change. The full history, measurements and
reasons are in `plans/webgl-renderer.md`; the short version:

- **How:** the ground is a mesh lifted by the hills (tiles as textures). From the ground to the HUD, ui.js draw draws
  into a stand-in for the view canvas (`GLR.listBegin`): pictures become quads (atlases, normal-map twins), solid
  rectangles, thin and thick straight lines, convex shapes and whole ellipses become coloured quads and triangles, big
  gradient fills are drawn small and stretched, and anything else (curves, clipped drawing, unusual blends) is cut out of
  a 2D layer into a per-frame atlas, in its place in the order. `GLR.listDepth` sets what is tested against the hills'
  depth. `GLR.listEnd` draws the scene (colour and normals), the light pass (the look's mood, the night, lights from
  `lookDayLights` / `nightLights`, the side of a picture or a hill facing a light lit more, the sun where it is in the
  day on day/night maps), then what goes over the light (lamps, weather, storms) and the HUD; `GLR.present` puts it on
  its own canvas (`#gl`) under the game's.
- **Switches:** `?gl=off` the 2D way; `?gl=flatlight` no normal-map lighting; `?gl=nosun` the baked sun; `?gl=normals`
  shows the normal maps; `?glstats` (or `#glstats`) a speed readout with a 2D / WebGL button.
- **Baked normal maps:** `tools/bake-normals.js <repo> [--check]` writes `normals/` in the sprite sheets' layout (team
  colours share one sheet; structures are left out while lookstructs.js redraws them). **Rebake after every
  `tools/bake-sprites.js`**, and after a change to gl.js `nrmPic` (`--check` says so). Releases publish `normals/` with
  `sprites/` (CLAUDE.md, Releasing step 4; tools/look/build-ts.sh copies it). Missing or stale, the game works them out
  in play (at most 3 ms a frame).
- **Do not change** `src/models.js` or `src/voxel.js` for it (the sprite bake's check hashes them): gl.js wraps
  `renderVox` and `sprite` to know which model a picture came from.
- **Checking:** `tools/look/gl-compare.js <repo> <prefix> <map> [fight|fightfx] [rain|snow]` draws one paused moment the 2D
  way and with WebGL (flat light, sun off: about 1-2% of pixels differ, the hills' sampling) and lit.
- **Phone:** the owner's iPhone: 60 fps zoomed all the way out at the start of a battle (16 before the zoomed-out fixes).
- **Crash guard and the Options switch (2026.11.20, a tester's RTX 5080 in the Windows app on Electron 33: placing a
  structure flashed the window black, no sound; `?gl=off` played).** `localStorage` `rh-gl-live` is set by `R.present`
  while WebGL draws on a visible page and cleared on `pagehide`, on the page being hidden and on a lost context. Found
  set at launch, the page died drawing with WebGL: `rh-gl` becomes `'off'` (the 2D way), `rh-gl-crash` keeps the time,
  `GLR.crashed` is true, the menu's **WebGL graphics** button says why, and match reports carry `frames.glCrash`.
  The button (`GLR.pref`) takes effect at the next launch. `?gl=off` still forces the 2D way for one load.
- The Windows app (`desktop/main.js`) loads the page again on `render-process-gone` (up to 3 times), so a crash comes
  back to the menu in the 2D way instead of a black window; Electron went from 33 to 45 in the same change (newer
  Chromium and ANGLE for new graphics cards). Checked under xvfb with Playwright's `_electron` and
  `forcefullyCrashRenderer()`.
- **The black box (2026.11.20.4; 2026.11.20.3 still went black on the RTX 5080).** `report.js` keeps a match's last
  moments in `localStorage` `rh-crumb` every second (`Report.crumb(what)` events: start, `placed <type>` from
  `placeStructure`, `gl ...` from gl.js (context lost or restored, a stage switched off, the first frame drawn), errors;
  plus `GLR.gpu` (the unmasked renderer string), quads, calls, heap, screen) with `open: true`, written `false` on
  `pagehide` and on the page being hidden. Found open at launch: `rpc/match_crash` (`supabase/schema.sql`) puts it in
  the match row as `stats.crash`. The Windows app logs `render-process-gone`, `child-process-gone` (GPU) and
  `unresponsive` to `userData/crash-log.json` with the exit code; `preload.js` gives the game `rhDesktop.crashLog()`
  (the log, emptied as read, the driver from `app.getGPUInfo('basic')`, Electron and Chrome versions), sent along.
  Query: `select started_at, stats->'crash' from matches where stats ? 'crash' order by started_at desc`.
  Tested with Playwright's `_electron` and `forcefullyCrashRenderer()`; route the Supabase host so no test rows land.
- **The crash itself (2026.11.20.5): a memory leak in WebGL frames.** The black box's report (crashed 41 s in, the page,
  exit code -36861, which is only "no crash handler") led to it: with WebGL the page grew ~100 KB a frame at 1280x720,
  linearly (476 -> 1495 MB in 220 s; 2D flat at ~400 MB). Chrome's memory-infra dump showed one growing `malloc`
  directMap block. Cause: `ui.js` draw never fills or clears the view canvas when WebGL draws the frame (`glWill`), yet a
  few things still draw on it, so Chrome kept every recorded command on that never-shown canvas. Fix: a full
  `clearRect` of it each WebGL frame (flat at ~450 MB over 4 min). At the tester's 3576x2022 and 115 fps it was
  hundreds of MB a second. Also: ground meshes in buffers made once (`meshOf`), `drawQuads` fills a kept buffer with
  `bufferSubData`. Finding a leak like it again: sample the renderer's RSS (`ps`) with WebGL on and `?gl=off`, then
  turn WebGL calls into no-ops one kind at a time (MB per 1000 frames), and dump `disabled-by-default-memory-infra`.

## Flat starting bases: low ground or a broad hilltop (2026-11-20, not released, both modes)

Owner: "The ai doesn't really know how to make walls with the hills in the base, I saw an ore factory in between the walls.
Let's make it so the starting bases are always flat either on low ground or they're starting on a huge hilltop."
- world.js `makeHeights`: the ground is level out to `BASE_FLAT` (21) cells from every start (a whole base and the computer's
  wall ring, `aiPlanRing`: buildings within 16 cells plus `RING_MARGIN` 3), easing into the hills over `BASE_EASE` (9). Before,
  only 8 cells were level (fading by 13): 20-65% of the ground within 16 cells of a start was off-level on most maps.
- All starts on a map alike (no side gets the high ground): low ground (0), or with `startHill: true` in `MAPS` a hilltop at
  `HG_MAX`, used only if every start is at least `BASE_FLAT` + 5 cells from water (heights fall to 0 at shores), else low.
  **Crossroads Village** is the hilltop map (water 27 cells from each start); every other map is low ground (water 10-19 cells
  from most starts, too close for a level hilltop).
- Hills left on land (cells over 3 px): Bridge 33% -> 8% (8 starts on a small map), River 45 -> 21, Snowbound 49 -> 35,
  Lakeside 43 -> 26, Twin Lakes 44 -> 21, Frostlight 51 -> 40, Village 51 -> 78 (the four hilltops).
- Baked grounds rebaked (hill shading). Saves keep the heights they were made with. Online: the server must be redeployed
  with it (heights are worked out on each copy).

## Map check: cliffs, routes, ore (2026-11-20, `tools/sim/map-check.js`)

Owner: "Check all the maps and make sure cliffs are correct and don't block off routes, make sure all the ore and gems are
fine." Every map (Bridge Crossing over several seeds) passes: every start reaches every other over open ground (Twin Lakes
also with its bridges down), none only through one-cell gaps; every ore and gem cell is open ground and reachable; each
start has an ore field 10-31 cells away. Open pockets nothing reaches are left as they are: forest corners (Bridge),
clearings behind trees at map edges (Frost, Lakes), a strip behind a creek loop and a cliff at Snowbound's west edge; none
holds ore or a start. Fixed (looks only, look.js cliffLookFor): the tall crags now agree with the rules cell by cell: rock
fades off ore and gem cells it reached (Twin Lakes 32,85, Snowbound 152,139) and off open cells it mostly covered (River
90,82, Snowbound 132,37), and a blocked cliff cell its rock hardly reached gets a boulder (River 105,86). Costs 16-42 ms
once a battle on a desktop. Rules, saves and online play unchanged.


## Freezes in the match report (after 2026.11.20, not released, both modes, reporting only)

Owner: the screen would not move for a few seconds at the start of a 3 v 3 on the phone (match 5e6aa20b, 2026.11.20, WebGL).
The report showed nothing: the minutes leave out gaps over a second (a pause looks the same) and nothing was noted while
the Deploying forces card held the battle. Now `stats.frames` also has `fz` (up to 8 frames that came 0.4 s or more after
the one before, also while loading, `st` 'load', or paused; not when the phone was locked or the app put away: `hidAt`;
each with the previous frame's simulation, drawing, ground, sprites made, other work, tiles finished, ground tiles still
missing, WebGL or not, and drawing by part when drawing took over 100 ms), `fzN` and `fzMs` (all of them), `load` (how
long the card held, `full`: LOAD_MAX ran out with the ground or sheets not ready) and `gl`; and `stats.map` the map id.
Headless (desktop CPU): Frostlight 3 v 3 at a phone's 440 x 894 x 3 runs out the 3 s card with ground still missing (as the
phone did: 21 frames with stand-in ground after the card); A Bridge Too Far once had a 750 ms frame under the card,
534 ms of it the ground. No freeze of seconds reproduced headless (SwiftShader WebGL is slow on every frame).

## Lower resolution on big maps for big screens (2026-11-29, not released, looks only, both modes)

Owner: "Lower the resolution on big maps for big screens", after their Pro Max (440 x 956 CSS px, drawing 880 x 1200) was
closed by iOS at the start of every 3 v AI on Lakeside, Snowbound and Berlin (see "The whole ground on the GPU, compressed").
- **Rule:** ui.js `resFloor`: a touch screen (`pointer: coarse`) whose `screen` is at least `BIG_SCREEN` (400,000) CSS px
  (iPhone Plus and Pro Max, iPads; not the Pro or the standard iPhones), in a battle on a map over `BIG_MAP` (160) cells a
  side (Lakeside 192, Berlin 200, Snowbound 210, Frostlight 216), starts at and never goes above the second resolution step
  (1.5 px a CSS px instead of 2). The automatic resolution can still step down to 1; the map editor is never limited.
- **What it saves (measured, emulated Pro Max on Lakeside):** the screen-sized buffers, about 16 MB at 2 down to about 9 at
  1.5, and 44% of the pixels filled each frame (heat). The map's own textures (about 45 MB) do not change, so this is
  mostly about heat, not memory; the baked compressed ground is the larger fix.

## Start-of-battle freezes on the iPhone with WebGL (2026.11.21.1, both modes, looks and reporting only)

Owner: "Started a new skirmish on mobile. Game was unresponsive for a few seconds and jumped around." Match f0ee3edc
(2026.11.21, Frostlight, iPhone 440 x 894, WebGL): 4 frames 2.7-4.1 s late in the first 2 s of the battle (14.3 s in all),
the game's own code ~3 ms in each, so the stall is in the graphics process. Match 75f2808a (2026.11.20.1, Frostlight, WebGL)
the same (4, 13.7 s); after them 59-60 fps. The Deploying card had given up at 3 s (`load.full`), so the battle ran and the
camera leapt after each freeze (a pan applies the finger's moves queued during the stall all at once). The shaders are tiny,
so it is probably not their compiling; not reproduced headless.
- **Card holds until smooth** (`ui.js` loading): after the sheets and ground are ready (or LOAD_MAX), it stays until
  `SETTLE_MS` (600 ms) has passed without a frame 250 ms late, at most `SETTLE_MAX` (20 s). Covers the screen, so no touches
  reach the camera. `frames.load.slow`: late frames under the card. Headless: a 3 s stall at 0.3 s held the battle at 0:00
  until 4.6 s, then it ran.
- **What the GPU got** (`gl.js` R.ev, wrapped gl calls; `report.js` glEv): each `fz` row has `ge` for the frame before the
  freeze: `tx`/`txMB` textures made, `up`/`upMB` uploads, `pg` programs linked, `fb` framebuffers/renderbuffers, `bl` blend
  states first used; and the **probe**: while the card is up and 5 s after (`GLR.probe`), gl.js `sync` reads one pixel after
  each stage so the page waits for the GPU there, and adds the ms waited: `wPre` (before this frame's drawing), `wFlush`
  (atlas uploads), `wScene`, `wLight`, `wOver`, `wPres`. A freeze in one of them shows in `drw` and that `w...`; a freeze
  in none happened after the frame was handed over (the compositor). Released to the owner's build as 2026.11.21.1. Query: `select started_at, stats->'frames'->'load', stats->'frames'->'fz' from matches order by started_at desc`.

## A paused battle is not redrawn under the menu (2026.11.21.2, both modes, looks and speed only)

Owner (iPhone, WebGL): "Even the menus have a delay." The menu is see-through, and the paused battle under it (and the
battle behind the start menu) was drawn in full every frame, WebGL light pass included. `ui.js` frame: with `G.paused`, the
menu shown and no online battle, the battle is drawn once and then kept on the screen (`stillKey`: screen size, DPR,
camera) until the menu closes or that key changes. Headless (SwiftShader, 440 x 894): the page under the menu went
from 16-24 frames a second to 60, no WebGL frames drawn; the battle still shows behind the menu, after a rotation too.

## Phones draw at 2x, not 3x (after 2026.11.20, not released, both modes, looks and heat only)

Owner: "while playing my phone is getting really hot"; picked "Draw at 2x on phones" (over a 30 fps battery saver). `ui.js`
layout: `DPR` is at most 2 on a touch screen (`(pointer: coarse)`), 3 elsewhere as before. An iPhone at 440 x 894 CSS px drew
the battle at 1320 x 2088 (2.76 MP, twice a frame with the WebGL light pass's normals); now 880 x 1392 (1.22 MP, 56% fewer).
Everything sized by `DPR` follows (view, WebGL canvas, radar, snapZ).

## Pop-in when jumping round the map with WebGL (after 2026.11.21.2, not released, both modes, looks and memory only)

Owner (iPhone): "Clicking around the map on my current mobile game causes a lot of the ground and textures to pop in."
- **Ground:** the 2D way had the blurred quarter-size preview as the stand-in and a fade (`GROUND_FADE`), but the WebGL
  ground (gl.js `R.ground`) showed the flat one-pixel-a-cell colours and snapped tiles in. Now `G.ground.gl` also gives
  `preview`, `pvN`, `pvHas`, `PV`, `fade`; gl.js uploads the preview as texture unit 4 (again when more is done, at most
  twice a second, and once complete) and the shader uses it where it was done (`uPvOn`), fading a tile in over it (`uFade`:
  from its first upload on screen, or art.js `t.born`). The few new uploads a frame left over go to painted tiles just off
  screen, so a scroll finds them on the GPU.
- **Crags** (look.js `cliffItems`): made on screen within `CLIFF_MS` (4 ms, at least 9) a frame, then those within
  `CLIFF_AHEAD` (320 px) of the screen; one made on screen fades in over `CLIFF_FADE` (250 ms). They were kept for the
  whole battle: every cliff cell of Snowbound is 16,365 pictures, ~172 MB (Lakes 88, Frostlight 59, River 43). A phone
  (`!GROUND_ROOMY`) now keeps `CLIFF_KEEP` (3500, ~35 MB), the least recently seen let go.
- Checked headless (SwiftShader, 440 x 894 touch, Snowbound, camera jumped to far corners): the first frame after a jump
  shows the preview instead of flat blocks; no errors.

## Cliffs block direct fire; no flame on the Soviet refinery (after 2026.11.21.2, not released)
- **Cliffs block fire (both modes; the server must match):** owner, 2026-11-21: "tanks/soldiers are shooting through cliffs".
  world.js `clearShot(a, t, w)`: the line from shooter to target (a structure: its nearest edge), checked every third of a cell,
  is blocked by a ridge cell of `G.cliff` (`ridgeCells`: a cliff cell with 2 or more cliff neighbours, so lone boulders do not
  block; cached per map). Lobbed rounds (`LOBBED`: artillery, V2, grenades) and anything to or from the air are never blocked.
  Used in `acquire` (blocked targets are skipped), `engage` (a unit that picked a target itself lets it go; one ordered to attack
  it, or after a structure, drives toward it until the line is clear: `u.round` keeps it going round when the way takes it out
  of reach), garrisoned soldiers and base defences (re-acquire when blocked). Only the layout maps have `G.cliff`.
  Headless check: tank 4 cells from a rifleman across a River ridge fired at 0.4 s before, never through it after.
- **Soviet Ore Refinery:** the flame on its corner flare stack (a glowing blob on a thin pipe, read as a stray fire on the
  roof) removed from the model and `tools/blender/refinery.py`; sprites and normal maps rebaked.

## Phone crash 17 minutes into a 3 v 3 (2026-11-21, not released, phones' memory, both modes)
Owner: "My phone game crashed, phone was also getting a little hot". Match cff0d72a (2026.11.21.2, Frostlight 3 v 3, iPhone
440 x 894, WebGL): the page died while open and on screen at 17:07 with 909 entities; 54-60 fps to the end (no slowdown first),
so most likely iOS ending the page for memory. After it, gl.js switches WebGL off by itself (`rh-gl-live`).
- Measured headless as an iPhone (UA, no deviceMemory, so not `GROUND_ROOMY`; 440 x 894, DPR 3, 3 v 3 Frostlight, camera
  jumping every 6 s; scratch script, not in tools/sim): at 18 min canvases ~107 MB (ground tiles ~45 MB, ~3,700 sprites made
  on the fly, mostly infantry frames in six colours, never let go: +2.5 MB a minute), WebGL textures ~160 MB (mostly the
  3 sprite atlases and their normal-map twins filling up to their cap, 33.5 MB a page), JS heap ~80 MB. No runaway leak found.
- Fixed on the way: gl.js `spriteTex` textures (pictures too big for the atlases) were never deleted; now freed after
  `TEX_IDLE` (600) frames unused. Little change in this test.
- **Owner picked "lighter memory on phones"** (not the 30 fps saver). Phones only (`!GROUND_ROOMY`):
  - ui.js `SPRITE_KEEP` (1500): sprites made in play (canvases; baked ImageBitmaps never) are let go least lately drawn first,
    none drawn in the last `SPRITE_IDLE` (10 s), checked every 120 frames (`trimSprites`, `sprite` wrapped to stamp use).
  - gl.js `ATL_N` 2 atlas pages on phones (3 elsewhere): 33.5 MB less.
  - gl.js (all devices): when every page was full and drawn from each frame none was ever emptied again, and every new
    picture got its own texture for the rest of the battle (634 at 18 min). Now `atlWipe` empties the page filled longest ago
    at the next frame's start. `TEX_IDLE` is 10 s. Counters `R.atlEmptied`, `R.atlFull`.
  - Same headless 3 v 3 at 18 min: textures 125 MB (was 160), 188 textures (634 with 2 pages before the wipe fix), sprites
    made in play trimmed back to about 1,500 (were 3,700 and rising), canvases 7,200 (were 9,900). No errors.

## Own units invisible after 2026.11.21.3; automatic resolution on phones (2026-11-21, not released, looks only, both modes)
- **Invisible units:** owner (Allies, resumed 3 v 3): "all of my units were invisible ... I could select them and my buildings
  and ally units and buildings were visible". The rebake for the refinery moved 456 sprites in `sprites/allies0.webp` (6-12 in
  the other sheets). Sheets were fetched by bare name, so a browser holding the old sheet image cut it with the new manifest's
  layout. Not reproduced headless (fresh caches). Fix (art.js): manifests fetched `cache: 'no-cache'`; each sheet asked for with
  its bake's hash (`sprites/x.webp?h=<hash>`, normals `?h=`, ground `?k=<key>.<code>`); sw.js falls back to a cached copy
  without the query when offline (`ignoreSearch`). The Windows app's protocol ignores the query.
- **Automatic resolution (phones only):** owner picked it after a hot iPhone fell to 15-19 fps late in a 3 v 3. ui.js
  `autoRes`: every `AUTO_WIN` (3 s) of running battle, if over `AUTO_SLOW` (25%) of frames came over `SLOW_MS` (45 ms) apart,
  `DPR_STEPS` 2 -> 1.5 -> 1; under `AUTO_OK` (3%) for `upWait` (20 s, doubling to 5 min if it has to step down again within
  30 s of stepping up) it steps back up. Low Power Mode's 30 fps (33 ms) does not count as slow. Each new battle starts at 2.
  Match report crumbs `res 1.5x (down, 40% slow)`. Headless: a 60 ms busy loop a frame took it 2 -> 1.5 -> 1; cheap frames
  again climbed back to 1.5 then 2 about 20 s apart.

## Street lamps only on roads and in villages; brighter days on day/night maps (2026-11-21, not released, looks only, both modes)
Owner: "It's just hard to tell when it's daylight. Also for all maps and all maps going forward. Can we remove street lights
away from bases? Unless the bases have a main road next to them? Street lights should only be on roads and villages".
- **Map lamps** (world.js `villageProps`, MAPS `lamps`): kept only in a village (a house within `LAMP_VILLAGE` 3 cells) or
  beside a dirt road (`LAMP_ROAD` 4), and in a base (within `LAMP_BASE` 16 cells of a spawn) only right at a road's edge
  (`LAMP_EDGE` 1.6). Frostlight 238 -> 220 (the 18 where the roads enter the bases); Crossroads Village keeps its 40.
  Applies to every map's lamp list, now and later. Old saves keep the lamps they had (G.props is saved).
- **Look-only lamps** (look.js `poolLampsFor`): the ring of 7 round each start position (every map) is gone; those beside
  `G.road` lines (the generated map) stay.
- **Daylight** (look.js `dayLift`, `DAY_LIFT`): on every map with `daynight` the mood's tint, shade and vignette are lighter
  by day and the grade nearer white (both renderers use lookMood); nights as before. Checked by screenshots at noon and
  midnight on Frostlight and Crossroads Village (WebGL).

## Map view (owner only)

Asked for 2026-11-21 so the owner can watch starting places and unit movement and help tune maps. In a skirmish, the
Options menu shows "Map view (owner)" only when signed in with the owner's account (`MAP_VIEW_UID` in `ui.js`, the
Supabase `auth.users` id; no email in the code). On, `G.seen` becomes an all-ones copy (the same trick as watching after
defeat), so the shroud is gone and every unit shows; the radar works without a dome while it is on. Never online.
A match where it was used carries `stats.mapView: true`, gets no leaderboard name box, and `Report.submitName` refuses it.
Continuing a saved game starts with it off (`save.js` rebuilds `G.seen` from `G.fog`).

**Watch AI vs AI** (same day): the skirmish map screen shows a "Watch AI vs AI" button to the owner (`Account.owner`).
It starts the chosen map and battle (1 v 1, 2 v 2, 3 v 3) with every side a computer (`startWatch`, `G.spectate`), the
whole map shown and the radar on, the sidebar's controls hidden (`body.spectate`) and the selection kept empty. Options
offers Speed 1x/2x/4x (`G.speed`: extra simulation steps a frame). Nothing is reported or saved, and the saved skirmish is
kept. The debrief says which side won; Rematch watches again.

## Baked crags, crag shadows and ground dressing in the baked ground (2026-11-21, not released, looks and memory only, both modes)

Owner (iPhone, spectating): "the cliffs and some of the ground textures were popping in... like entire cliffs were being drawn
while zooming around"; asked for the crags baked "and whatever else real games do without losing too much detail".
- **Why it popped:** every crag (look.js `cliffPic`, a voxel column picture per cliff cell) was made in play, `CLIFF_MS` a
  frame: Snowbound's 16,365 cells took ~13 s on a desktop, and a phone kept only `CLIFF_KEEP` of them, so a zoomed-out spectator
  kept making them again. Their shadows (one picture each) were two thirds of the memory (Snowbound: 60 MB of crags, 120 MB of
  shadows). The ground's stand-in (the quarter-size preview) lacked the soft patches and dressing that each tile got when it
  came in, so tiles changed as they arrived.
- **Crags baked** (`tools/bake-cliffs.js <repo> [--check]`, `cliffs/`): each fixed map's crags trimmed to their rock and packed,
  a 24-cell region at a time, into 1024 px wide lossless WebP sheets (`cliffs/<map>/<i>.webp`, where each cell's picture is in
  `index.json`). All maps 9.6 MB of files; decoded Snowbound 39 MB, River 10. look.js `CliffSheets` / `cliffBakeStart` loads
  a battle's sheets while the deploying card is up (ui.js `loading` waits for `cliffsReady`, still at most `LOAD_MAX`), and
  they stay for the battle (no LRU: they are parts of the sheets). With WebGL each sheet is a texture of its own (gl.js
  `spriteTex`, over `PIC_MAX`), so crags no longer fill the shared sprite atlases. Used only when the map's ground key
  matches (`groundKey`); generated maps, a stale bake and `?lookoff=bake` make crags in play as before. Checked: each map's
  crag inputs (ore and blocked cells next to cliffs) are the same whatever the seed or number of sides. A continued game
  shows the crags of the map's start (before, mined-out ore near a cliff changed them).
- **Crag shadows in the ground bake:** `tools/bake-ground.js` paints them into the ground sheets (look.js `cliffShadowPaint`:
  the same rays as cliffPic, laid in world pixels, each crag's at `CLIFF_SA`), manifest `shadows`; the game then draws none
  (`cliffShadowsBaked`). They now lie under the water's live drawing and under tracks (were over them).
- **Soft patches and dressing in the ground bake:** `bakeTileLook` paints `lookPatchTile` (manifest `patched`) and, on maps
  where the dressing is the same every battle (`dressed` per map; not Village or Frostlight, where it depends on the houses),
  `lookDress`, one tile at a time, cut to it, as play did. makeGround's `finishSome` skips them for tiles cut from a sheet.
  The preview has them too, so a tile coming in only sharpens. A continued game's dressing now matches a new one's.
- `?lookoff=cliffs` / `dress` / `ground` no longer remove what is baked into the ground on the fixed maps.
- Release: `node tools/bake-cliffs.js <repo> --check` (CLAUDE.md step 2), and publish `cliffs/` with the owner's build
  (step 4). Rebake after changing look.js's crag code, paintCliffs / cliffCells, voxel.js VIEW or a fixed map; rebake the
  ground after the crag shadow code, lookPatchTile or the dressing.
- **Loading card** (owner, 2026-11-21: "Add a loading bar... and just call the card loading"): the "Deploying forces" card is
  now titled "Loading", with a bar (ui.js `loading` / `showLoading`, style.css `.load-bar`). 90% of it is what the card waits
  for, a third each: sprite sheets (`SpriteSheets.pending`), the ground on screen (`G.ground.missing`), the crag sheets
  (look.js `cliffsProgress`), each as a share of the most it was waiting for; the last 10% while the frames settle. It never
  goes back, and it is shown full for 250 ms before the card goes (the battle runs on behind it).

## The whole ground on the GPU, compressed (gl.js stage 6; 2026-11-21, not released, phones, looks and memory only, both modes)

**Baked since 2026-11-29 (owner: "do option 1").** Three iPhones in a 3 v AI: the owner's large iPhone spent 21-30 s
compressing Lakeside's and Berlin's ground on every core at the start, got hot and was killed by iOS, and the server held
everyone else for 2 minutes. Now `tools/bake-etc.js` compresses every baked sheet ahead of time (gl.js's own `etcEncode`,
edges as in `resStart`) into `grounds/<map>/<i>.etc` (0.5 byte a pixel, ~75 MB for the ten maps) and marks the map's
manifest entry `etc` (sheet key, ground code, encoder hash). `resStart` fetches these first; with none (a ground rebake
rewrites the manifest without `etc`) or a bad length it compresses on the phone as before. Workers are only started when
needed (a fold, or a missing file). To make this possible every map's ground dressing is now the same in every battle:
look.js `dressFor` ignores the houses (different every battle; they stand over it anyway), so Village, City, Frostlight,
Marsh and Berlin are `dressed` in the bake too and no longer dress the sheets on the phone. Rebake `.etc` after every
ground rebake (release checklist).

**Fetched in the lobby (2026-11-29, after a 3 v AI on Lakeside froze):** a smaller iPhone (402 x 714) on the test build took
54 s to get the ground ready as the battle began, its connection silent for up to 42 s (it kept drawing), so the server took
the player for gone and held everyone; the other two players were fine. The download itself was the stall (about 8 MB
gzipped for Lakeside, four at a time, alongside the battle's traffic). Now a phone fetches the lobby's map's `.etc` sheets
while waiting (art.js `GroundSheets.prefetch`, called from net.js `render`, one at a time, stopped by a map change or the
battle's start; not with HD ground), and resStart fetches baked sheets two at a time instead of four.

**Everything in the lobby, with a bar under each name (owner, 2026-11-29: "download everything we need in the lobby"):**
net.js `Preload` fetches, one at a time, every address a battle on the lobby's map fetches as it starts: the ground
(art.js `GroundSheets.urls`: preview, and `.etc` on a phone or `.webp` on a computer), the crags (look.js
`CliffSheets.urls`) and each side's colour sheets with their normal maps (art.js `SpriteSheets.urls`; colours worked out from
the lobby's slots as newWorld does). Restarted when the map or the colours change; stopped when the battle begins. Progress
(0-100, in 5% steps) goes to the server (`{ k: 'prog', p }`), which keeps it on the seat and sends it in each slot (`prog`);
the lobby shows a bar under each player's name (Downloading n% / Ready; your own moves at once), and the line above says to
wait while any bar is short of Ready. Start is not blocked. Phone to phone (no server) the downloads run without bars.

**The start's grace on the server (owner, 2026-11-29: "add the server change"):** for the first `START_GRACE` (90) s of a
battle, server.js counts a phone as dropped only after `SILENT_START` (30) s of silence instead of `SILENT` (6), and a seat
that is gone (dropped, or away with the app hidden) does not hold the battle: the others play on, are not sent `away`, and
the seat waits for its player (`WAIT_LIMIT`, then the computer takes the side, as before). Still gone when the grace ends:
the battle is held then and the others are sent `away`. Test: a raw 3 v AI where one connection dies 3 s in kept running
(5 s of game in 5 s); with `START_GRACE=0` (env, for tests) it held as before. tools/sim/server.js's drop comes back too fast
to show either way.

Owner (iPhone): spectating Frostlight 3 v 3 crashed (page reloaded, phone hot): the second Frostlight 3 v 3 crash that day.
Offered keeping fewer ground sheets; owner: "I don't want any loading in while jumping. There's gotta be another way";
then "Yes go ahead" to compressed textures.
- **How:** gl.js "Stage 6". A battle on a baked map (art.js `G.ground.src`) loads every ground sheet behind the Loading card,
  compresses it to ETC2 RGB8 (`etcEncode`, our own: ETC1-style blocks, both splits, differential or individual, the
  modifier tables near each half's spread; ~37 dB on the ground, 0.2 s a 1024 sheet in desktop Chromium) in 1-3 workers
  (`resWorkers`, a Blob made from the function's source) and keeps it as `compressedTexImage2D` textures for the whole
  battle: no ground loads in, ever. Then art.js's tiles, sheets and preview are let go (`G.ground.release`, `resident`).
- **Marks of battle:** drawn (art.js `markCanvas`, the same scratch picture as before) into overlays, an RGBA 256 px
  texture per tile with marks, premultiplied, over the compressed ground in the ground shader (`uRes`). A tile's overlay
  quiet for `RES_FOLD_IDLE` (2 s), or the oldest while more than `RES_OVER_MAX` (32) are open, is folded in: drawn
  with its ground (`PF`, texelFetch), read back, compressed, `compressedTexSubImage2D` into its sheet, and let go (marks
  that came meanwhile are drawn again, `redo`). Two folds at a time, one every 100 ms at most. The marks already made
  when a battle loads (a continued one) are done tile by tile, each folded at once (`backlog`). Marks look the same:
  0.0% of pixels differ from before as overlays, 0.01% once folded (hand-placed craters and scorches, Snowbound).
- **Caching:** maps with baked dressing keep their compressed sheets in Cache Storage (`RES_CACHE` 'rh-etc-1', keyed by the
  sheet's address with the bake's hash), so later battles there load faster (Lakes 7.7 s to 3.9 s headless, software GPU).
  Village and Frostlight have their dressing painted in first (look.js `lookDressRegion`; it depends on the houses), so
  they are compressed every battle.
- **When:** phones (not `GROUND_ROOMY`) with WebGL and `WEBGL_compressed_texture_etc`; `?gl=resident` on any device,
  `?gl=noresident` off. The Loading card waits for it (`GLR.resident()` 'building', up to `RES_LOAD_MAX` 25 s, still capped
  by SETTLE_MAX 20 s; then the old tiles draw until it is ready); its bar follows `GLR.resProgress`. Anything failing
  (`resOff`, a note in the match's crumbs), WebGL lost, or the 2D way (`GLR.paused`) brings art.js's tiles back.
- **Measured** (headless iPhone, Frostlight 3 v 3 spectate, camera jumping, 16 min; scratch script): released 2026.11.21.7
  canvases 105 MB + decoded images 104 MB + textures 157 MB = 366 MB; now 37 + 54 + 114 = 205 MB (44% less). Overlays
  stayed at 25-51 (about 600 folds). Build time headless (software GPU, shared CPU): Snowbound 6.5-8.5 s, Frostlight 9 s;
  a phone is expected faster (not yet measured on one).
- Left as before: the crags (look.js baked sheets, RGBA), unit sprites made in play (grow in big fights: ~15 MB a minute
  from minute 12 in this test), the atlases.

## Automatic resolution on computers too (2026-11-21, not released, looks only, both modes)
Owner: "can we also look into fixing the pc build? it lags at full screen zooming out 3v3. maybe have it load everything in
beforehand as well?" The owner's PC reports (2560 x 1370 at 1.5x: 3840 x 2055 = 7.9 million pixels a frame, 16 cores) ran
3 v 3s at 100-115 fps on 2026.11.19 with 6-7 ms drawing, before the WebGL renderer; none since (spectating does not report).
A computer already keeps all of the ground (`GROUND_ROOMY`: it paints the whole map in the background) and the crags are
baked, so loading is not the cause; zoomed out at that size it is drawing (pixels, and thousands of trees and crags).
Headless full HD (software GPU, so only a rough guide) zoomed out over a 3 v 3 at 12 min: the game's own drawing ~120 ms a
frame, mostly structures and crags (`bld`), aircraft (`air`) and the sorted list (`list`).
- ui.js `autoRes` now also runs on computers: `PC_STEPS` (the screen's own, at most 3, then 1.25, then 1), slow being frames
  over `PC_SLOW_MS` (25 ms, under about 40 fps); same windows and stepping back up as phones. A step that would not lower
  the resolution (a 1x screen) is skipped. Headless 1280 x 720 at 1.5x with a 30 ms busy loop a frame: 1.5 -> 1.25 -> 1.
- **Computers get the whole ground too (gl.js stage 6, RGBA):** owner (RTX 5080, 9800X3D, 2560 x 1370 at 1.5x): "zooming out all
  the way i had 22 fps and tons of pop in". With WebGL a computer drew its ground from at most `TEX_MAX` (140) tile textures,
  uploading 6 a frame; fully zoomed out at that size ~170 tiles are in view, so they were let go and uploaded again all the
  time. Now `GROUND_ROOMY` devices (and `?gl=rgba`) keep every sheet as an RGBA texture (`RES_RGBA`: Frostlight ~110 MB of
  graphics memory; nothing compressed, no workers), loaded behind the Loading card; folds are drawn and copied straight into
  the sheet (`copyTexSubImage2D`), up to four a frame. Headless 2560 x 1370 (software GPU), Frostlight 3 v 3 at 6 min, fully
  zoomed out, six jumps: frames with ground missing 47 of 120 before, 0 now; art.js tiles 417 before, 0 now. Loading 3.9 s
  to 7.4 s headless (a real PC is far quicker). `?gl=noresident` turns it off.
- **The owner's 3 v 3 report (2026.11.21.9, Frostlight, 43 min, PC):** 450-680 units alive from minute 9, 40-55 fps; simulation
  2-3 ms a frame, drawing 12-22 ms (the game's own JavaScript, not the GPU). Slowest frames: `air` (in WebGL: the recorded frame
  handed over, light pass, weather and HUD) 30-62 ms, `list` 16-32 ms (with ~3,500 trees and 250-300 units in view).
  `list` checked every thing in view against every structure in view (which side of it to sort to): now only the things
  within `NEAR` of each structure, found by cell. Headless 2560 x 1370 (software GPU), the same 3 v 3 at 22 min fully zoomed out:
  `list` 70 ms -> 20 ms. The HUD's selection test is a Set (was `includes` per thing in view).

## Minimap units

Units on the minimap (`drawRadar` in `src/ui.js`) are at least `MM_DOT` (1.6) screen points across, with a dark edge, in a
full, bright form of their side's light colour (`vividOf`), so they show on snow, sand and grass alike. Structures keep their
side's main colour. Before 2026-11-22 a unit was 1.2 cells across in the pale light colour, often about 1 point on a phone and
lost on snowy maps (owner: "hard to see units moving on the mini map"). A pulsing red ring where your forces were under fire was
tried and taken out at the owner's request; dots of 3 and 2 points were tried and found too big (armies became blobs).

## Smart 30/60 fps on phones (2026-11-22, not released, both modes, heat only)
**Replaced 2026-11-28 by a plain switch** (owner: "for phones and ipads lets make a toggle for 30 or 60fps not the hybrid we have
now and make 30fps the default"; a co-op match on 2026-11-27 left both phones hot: touching brought 60 back, so a played battle
ran at 42-52 fps). ui.js `skipFrame`: on a touch screen in a running battle, a frame is drawn only once 29 ms have passed since
the last (60 Hz: every 2nd, 120 Hz: every 4th). Menu, Graphics: **Frame rate: 30 fps / 60 fps** (`#fpsBtn`, same `rh-full60`
key, so anyone who picked "Always 60" keeps 60). Menus, pause and loading still draw every frame. The rest of this section is history.
Owner: "Game is running way better on iPhones but it still getting a little hot". Their iPhone reports (2026.11.21-22) showed
a steady 60 fps with the game's own code ~5 ms a frame, so the heat is the GPU drawing 60 frames a second. Owner picked smart
30/60 over a fixed 30, 40 or 45 (40 and 45 show unevenly on a 60 Hz screen); computers untouched.
- ui.js `skipFrame` (before `loop`): on a touch screen (`touchScr`), in a running battle, once nobody has touched the screen,
  dragged, scrolled or pressed a key and the camera has not moved for `IDLE_MS` (1.2 s), a whole animation frame is skipped
  when the last one was under 25 ms ago, so the game runs at 30 fps. The battle steps at 30 a second anyway (`STEP`), so only
  the in-between (`Smooth`) frames go. Any touch or camera move (a fling still gliding) brings 60 back at once. Paused, menus
  and loading are unaffected (the paused battle is already kept still).
- Menu, Graphics group: **Always 60 fps** (`#fpsBtn`, phones only via `touch-only`; `localStorage` `rh-full60`).
- Match reports: a phone's `fps` per minute now reads 30-60 depending on how much the player touched the screen; `autoRes`
  is not affected (30 fps gaps of 33 ms are under `SLOW_MS`).
- Headless (200 x 160 so the software GPU keeps up): phone 30 fps idle, 60 while dragging, 30 again after; with the switch
  on, 60 throughout; PC 60 throughout.

## WebGL always; the WebGL graphics switch removed (2026-11-22, not released, both modes, looks only)
Owner: "remove the option to toggle webgl. I want that to be the only option always, removing the old graphics build from the game".
- The menu's "WebGL graphics" button and note are gone (index.html, ui.js `syncGl`); the Graphics group now holds only "Always
  60 fps" and shows on touch screens only. gl.js: the `rh-gl` preference is cleared at launch (an old "off" or a crash's
  switch-off no longer applies), `R.pref`/`R.wanted` removed, and the crash guard (`rh-gl-live`) still records a crash
  (`R.crashed`, `R.crashedAt`, match report `glCrash`) but no longer switches WebGL off. The Windows app reloads a crashed
  page into WebGL again (at most 3 reloads, desktop/main.js), so a driver that crashes every time ends on a black window.
- Not deleted: the 2D drawing itself. WebGL records the same drawing code (`GLR.listBegin`) and replays it on the GPU, so most
  of it is shared; what is 2D-only is the fallback for a device with no WebGL2 or a lost context (else a black screen), and
  `?gl=off` for development comparisons (tools/look/gl-compare.js). Players cannot reach it otherwise.
- Headless (phone and PC, `rh-gl` 'off' stored beforehand): WebGL on and lit, no switch, no errors.

## Start menu answers at once (after 2026.11.22.1, performance only, both modes)

The radar's "NO RADAR" static was drawn speck by speck (thousands of `fillRect`s, each with a new colour string) every
0.2 s, even hidden under the start menu: on a phone that was a 30 to 50 ms stall five times a second, so the menu missed
taps and scrolls. Now four static frames are made once per radar size (`radarNoise` in `ui.js` drawRadar) and cycled, and
the sidebar and radar are not updated at all while the menu covers a paused battle (`still` in `frame`). In a headless
iPhone profile at 4x CPU throttle, the repeating 100 to 180 ms long tasks on the menu went to none.

## Main menu and Skirmish answer on iPhone and iPad (2026-11-26, not released, performance only, both modes)

- Owner, 2026-11-26: "on the iphone and ipad the main menu lags and is un responsive for a while, when you click on skirmish
  it is un responsive again".
- Menu: the baked sprite sheets start loading at once (art.js `SpriteSheets.need` at load) and were cut 64 sprites at a
  time with no pause, three `createImageBitmap`s each with WebGL (picture, normals, shadow): about 15,000 cuts, which
  Safari does on the page's own thread. Now `load` cuts in slices: while no battle runs (`G` paused or missing: the start
  menu) about 5 ms of cutting, then a 30 ms gap; once a battle is loading (Loading card) slices of up to 24 ms, no gap.
  The menu loads all three sheets in about 6 s (headless iPhone, 4x CPU throttle) and answers meanwhile.
- Skirmish: the first tap starts the sound (audio.js `init`), whose `preload` decoded every effect and voice clip and the 56
  soundtrack instrument clips inside that tap. Now it decodes a few milliseconds' worth every 50 ms, starting 300 ms
  later, and the instruments only when `SONGS` has a track.
- Measured (headless iPhone, 4x throttle): long tasks on the menu after the loading screen, 6 (up to 365 ms) to none; the
  Skirmish tap, 377 ms to 171 ms (what is left is making the AudioContext and its reverb).

## Loading screen (after 2026.11.22.1, looks only, both modes)

`#splash` at the top of the body in `index.html` (its own inline style, so it paints before `style.css` and the scripts
are done): the picture `images/loading.jpg` (for now the app icon, made from `icons/icon-512.png` at JPEG 82, 66 KB;
the owner is making a proper one), the title and a bar that moves on the compositor. `ui.js` `frame` fades it out after
20 frames in a row on time with the battle behind the menu drawn, so the startup stalls happen under it and the first
taps on the menu are not lost; a timer in `index.html` removes it after 20 s whatever happens. The single-file build
puts the picture in the page as a data URI (`scripts/build-single-file.py`); `sw.js` caches it. Measured on a headless
iPhone at 4x CPU throttle: shown at 0.4 s, gone after the last startup long task.

## Screen jumping on its own (after 2026.11.22.1, bug fix, both modes)

Owner (PC): "when zoomed in and idle around my base the screen seems to jump around on its own". `snapZ` rounded the zoom to
whole screen pixels at the resolution being drawn (`DPR`), and `autoRes` changes that resolution: each step down or up
re-rounded the zoom (2 became 2.4, then 2.67 on the way back up) around the screen's top left corner. Zoomed in near a base
the battle runs fast, so after 20 s autoRes stepped back up and the view jumped. Now the zoom's steps come from the full
resolution (`ZDPR`, set in `layout`), which autoRes never changes. Headless 1280 x 720 at 1.5x with a 35 ms busy loop a frame:
the canvas went 1380 -> 1104 px wide with the zoom and camera unchanged (before: zoom 2.4 -> 2).

## Tank tracks missing with WebGL (after 2026.11.22.1, bug fix, both modes, looks only)

Owner: "tank tracks arent being drawn on the map. sometimes they pop in and immediately disappear". look.js `lookGround`
stroked each fade band as a `Path2D` (`g.stroke(path)`). The WebGL recording (gl.js `stroke` hook) only sees paths built on the
context itself (moveTo, lineTo): a Path2D fell through to the layer's cut-out, boxed by the *last* path's box (stale or
none), so tracks showed only where that box happened to be. Now each band is built with `beginPath`/`moveTo`/`lineTo` on g,
1,500 tracks a stroke (gl.js turns up to 16,000 numbers, 4,000 segments, into lines). Headless: three tanks driven 260 px,
no tracks before, a clear double trail after. Don't hand a Path2D to the recording context.

## Close Air Support: longer recharge when shot down, a careful computer (after 2026.11.22.1, owner's picks for both modes; the server must match)

Owner: "make it so the tech center air support upgrade has a longer cooldown if all air support planes are shot down, ai has to be
more careful where they are called in". Picks: both modes, 6 minutes, only when every plane is lost.
- world.js: `launchPower` gives a Close Air Support strike's planes one shared `flight.strike` ({ team, n, lost }); `kill` calls
  `casLost`, and when the last of the n is shot down (planes that fly home are not killed) the side's charge drops by
  `CAS_LOST_PEN` (120 s: 240 s becomes 360 s from the launch; it can go below 0), with a message. `team.powerPen.cas` holds the
  extra seconds so the sidebar's bar fills over the whole 360 s (ui.js); cleared when ready or used; sent to guests (netcore TEAM).
- ai.js `aiCasTarget`: only targets `casSafe` from what the computer knows (`knownAA`, jets): no anti-air within its reach plus
  `CAS_SAFE` (the strike's radius + 120 px, where the planes turn) of the target, and none over the straight way in from its base.
  Targets: the biggest seen group of 3+ vehicles; else, with 2+ planes, the thickest uncovered part of an enemy base. Nothing safe:
  the strike is held (before, it fell back to the thickest part of the base, usually under SAMs).
- `node tools/sim/cas-careful.js <repo>`: one of two planes lost keeps 240 s; both lost gives 360 s (not ready at 240, ready at 361);
  tanks in the open are a target, not with a SAM Site beside them or between them and the computer's base.

## Aircraft lights on hills (after 2026.11.22.1, bug fix, both modes, looks only)

Owner: "hills have messed with aircraft lights". art.js `navLights` (night, day/night maps) placed each light at the aircraft's
own altitude only, but ui.js draws aircraft raised by the ground under them too (`onHill`, `gLift`): over a hill (Crossroads
Village's are up to ~60 view px) the lights stayed down at flat-ground height, off the aircraft or out of view. Now the lift is
added (`alt + gLift(u.x, u.y)`). Headless, Village at midnight, a helicopter over the highest hill near the base: lights
missing from it before, on it after. (The AA Gun's searchlight already aimed with the lift.)

## Faster hand-over to the graphics card zoomed out (after 2026.11.22.1, performance only, both modes)

Owner (PC, Frostlight 3 v 3, 47 min, 17 fps zoomed out): option 1 of three ("speed up the hand-over", then simpler far forests
if needed). Benchmark: headless 1920 x 1080, Frostlight 3 v 3 watched, 15 min fast-forwarded (~1,000 things, ~3,000 effects),
fully zoomed out, paused, CPU profile per frame (software GPU, so only the game's own JavaScript is comparable):
- gl.js `stroke`: whole circles and ellipses (`whole()` marks them `P.ring`) are drawn as their 24 sides in lines, not cut out
  of the 2D layer. The blast and dust rings (lookfx.js), the fountains' ripples and the walls' stones were ~570,000 px a frame
  copied off the layer and uploaded (`R.listDepth` -> `flush1`: ~19 ms a frame); now nearly nothing.
- gl.js `drawQuads`: the vertex loop written out (no closure per quad), and each piece of GL state (sampler, blend, uOver,
  normal texture, uHasN, texture) set only when it changes from the run before: 8.3 -> 4.9 ms.
- gl.js recorder: `setTransform` with six numbers and `translate` keep the cached matrix (`mCache`) instead of dropping it, so
  the next picture does not read it back with `getTransform` (a new matrix each time).
- ui.js fog: `shroudDark` (unexplored cells, counted when the fog is redrawn): none, no fog drawn; else look.js `hillWarp.each`
  takes `skip` (`shroudClear`) so clear chunks are left out before sorting and setting transforms: ~8 ms -> under 1 ms with
  the map uncovered.
- Result on that scene: the game's drawing 106 -> 81 ms a frame, the hand-over (`air`: R.listEnd) 27 -> 16 ms. Pictures
  unchanged (old and new compared pixel by pixel on a paused Village scene: only clock-driven things differ, cloud shadows and
  blinking beacons).
- Left: structures, walls, cliffs and props (`onHill` -> `drawOne`, ~34 ms), sorting (`list` ~11), trees (`tree` + `isoTreeBlocks`
  ~13), ground ~8. Village houses and props being made for the first time cost ~16 ms a frame until all are made (warm-up).

## Vehicles cut off in craters with WebGL (2026-11-22, bug fix, both modes, looks only)

Owner (2026-11-22, with a snow screenshot): "vehicles kind of disappear with those new big ground craters instead of
driving in them like a hill". With WebGL each picture in the list is tested against the ground's depth at its base plus a
margin (ui.js: units +10 viewDepth). The drawn ground leaves craters out (look.js `gLift(x, y, true)`), while a unit in one
sinks up to about 6 view px (`DIG_SHOW`), which is about 11 viewDepth (/ `VIEW.F`): more than the margin, so the ground
hid the lower half of the sprite. Fix: look.js `craterSink(x, y)` (the sink turned into depth, + 2) is added to the margin
of units and of husks and corpses. The 2D way was never affected. Checked with a scratch Playwright scene (six units in
dug craters, WebGL against `GLR.paused`).

## The computers' base moves in the match report (2026-11-22, reporting only, both modes)

Owner (2026-11-22, after a 3 v 3 on Frost): "no one really built a expansion base or a new base when they were about to
loose why was that". The report only had 'cy lost' and 'outpost lost', so that could not be answered. Now ai.js `aiLog`
adds events with `ai: 1` (world.js `logEvent(team, kind, more)`; the debrief leaves them out of its graph):
- `mcv ordered` (`why`: `rebuild`, `second base`, `forward base`, `escape` with `to`: the ally's side),
- `base set up` (`why` as ordered, `at`: the yard's cell; ai.js `aiDeploy`, from aiDriveMcv and aiDriveEvac),
- `mcv lost` (`why`; world.js `kill`, a computer's MCV only),
- `escape blocked` (`why`: `no factory`, an MCV needs a War Factory and a Service Depot, or `no money`), once each a battle,
  when it rolled the escape and was about to be beaten (aiEvac now checks `available` after the danger test, not before),
- `rebuild blocked` (`why` the same), once each while it has no yard, no MCV and none queued.
The report's `teams` also carry each computer's rolls: `exp2` (a second base) and `evac` (the escape). Supabase:
`select e from matches, jsonb_array_elements(stats->'log'->'events') e where id = '...' and e ? 'ai'`.

## Faster structures, walls and props zoomed out (after 2026.11.22.1, performance only, both modes)

Owner picked "faster buildings/walls/props" next (no look change). Same benchmark as "Faster hand-over" above:
- art.js `drawWallIso`: sandbags and concrete walls are drawn once per look into a small picture (`wallIsoPics`, key: type,
  joins mask, damaged, sack pattern `c % 5` for sandbags, owner's colour for concrete, the transform's linear part) by the
  old code (now `drawWallIsoLive`) and drawn as one picture after; gates (they open) and barbed wire (its 0.7 px coils came out
  faint in a picture) stay live. 7.2 -> 1.4 ms a frame. Pixel-compared on a staged scene of every kind: the same.
- gl.js recorder: `setTransform(matrix)` (one argument: onHill and drawCliff putting a saved matrix back) keeps it as the cached
  matrix too, so the next picture does not read it back.
- art.js `laundryPixels`: the line's rope as one rectangle per run of pixels at the same sag (was a rectangle per pixel); the
  same pixels (checked for widths 20 to 57).
- Result on that scene: the game's drawing ~84 -> ~63 ms a frame (structures, walls and props, `drawOne`, 25.7 -> 18.1 ms).

## Map "Heron Fen", a 2 v 2 on plateaus over a misty fen (after 2026.11.22.2, not released, both modes; the server must match)

- Owner's request (2026-11-23): "a 2v2 map. Early morning setting with constant fog, a slight percent chance of the map also getting
  rain. Bases start on high cliff plateaus which then go down to a misty swamp area in the middle of the map with a small fishing
  village in the swamp."
- `MAPS.marsh` in maps.js: **160 x 160**, `teamSize: 2`, 4 starts (west 0-1 against east 2-3), laid out by
  `python3 tools/make-marsh-map.py [--png out.png]` (one quarter mirrored both ways; prints `square`, `lamps`, `boats`, `racks`,
  `spawns`, `gems`, `lots`, `rows` to paste over the entry; asserts every start reaches the others and the village, and no water
  within RP + 6 cells of a start).
- **Plateaus** (`plateau: { r: 22, ease: 7, low: 0.2 }`, world.js makeHeights): each start's ground at HG_MAX out to `r` cells,
  down to the low ground over `ease`; the rest of the map gets `low` x the usual hills. In the layout, a ring of cliff ('#') at the
  plateau's rim with two ramps (gaps 7 cells wide): south toward the ally and diagonally toward the village. (A third, east along
  the map's edge, was removed with the channel below.)
- **One way across** (`CHANNEL` in the tool; owner: "it looks like all 4 bases are connected around the edge, so ... no fighting
  takes place in the middle town"): deep water 12 cells wide from the north and south edges to the island splits west from east,
  so every west-east route crosses the village island (the tool asserts it: with the island taken away, no way across). Before,
  mud causeways along the north and south edges joined the enemies' east ramps about as short as the way through the town.
  14-minute 4-computer Hard games, units lost inside the village: seed 1000 47 of 729 (6%) before, 152 of 389 (39%) after;
  seed 8919 50 of 604 (8%) before, 248 of 527 (47%) after (scratch tally of where ground units died). The usual high-ground rules apply (sight, reach, slope speed).
- **The fen**: fords ('f', shallow water anyone can cross) as its shallows, deep pools ('~'), reed beds and dead woods ('T'), mud
  causeways (','). `marsh: true` keeps every ford cell (genLayoutMap otherwise turns a ford with no water just up or down stream
  into bank). `theme: 'marsh'` (art.js groundPixels): olive grass, peaty mud, murky green-brown water with a muddy rim, and the
  shallows painted as weed and duckweed over mud, not a stony creek bed; no waves or surf (look.js drawWater). Other code treats
  the theme as summer.
- **Fishing village** on the island in the middle (`village: true`, a 10 x 10 square with the fountain, 12 small plots, so about a
  dozen houses and a church), two jetties per side (bridge cells '=' out into a pool, drawn as timber decks), rowboats moored
  beside them (`boats`, prop `boat`, bobbing) and nets drying on pole frames (`racks`, prop `nets`). Their models are in art.js
  (`fishPropModel`), not models.js, so the baked sprites' hash is unchanged. Looks only (props are not sent online).
- **Always night** (`daynight: true`, `clock: 0`; owner 2026-11-23: "it isnt dark enough. so maybe instead of early morning its just
  night time"; before that always early morning, `clock` 0.275 then 0.255): `dayPhase(t)` (art.js) gives the map's fixed hour instead
  of the day's clock (dayNight, gl.js sunNow use it): midnight, night 1 and no dawn tint from dayNight, as dark as the other maps'
  nights, with lamps, windows, structures and fires lit.
- **Constant fog** (`mist: 0.65`, look.js lookFogLevel): the ground fog at that strength all battle, x0.75 in rain, thinned by
  wind gusts (to 0.6). It lies in the low ground and by water, so the plateaus stand clear above it. Looks only (sight unchanged).
  Mood `MOOD.marsh` (look.js): grey-green, low warm sun, haze.
- **Weather**: rain in 15% of battles (`weather: { kind: 'rain', chance: 0.15 }`). `lightning: false` (owner: "When it rains on this
  map I don't want lighting"): art.js lightningAt gives no strikes (so no flashes, thunder or bolts: world.js lightningStrikes uses it)
  and world.js stormLevel is 0 (no storms, their sheet lightning or bolts).
- Checked: `node tools/sim/teams.js <repo> 1 10 marsh` (2 v 2 of computers): no errors, about 600 units by minute 8, one wave
  by minute 10, about 200 kills. Ground and crags baked (`grounds/marsh/`, `cliffs/marsh/`); preview `maps/marsh.png`.
- **Copper Bluffs graphics and `fenGround`** (contributor's change, branch `friend/heron-fen-reskin`, looks only): `MAPS.marsh`
  carries Twin Lakes' look flags (`fields`, `cliffTex`, `cliffV5`, `shoreV6`, `v6Art`, `vegV7`, `vegArt`, `groundV8`, `groundV8Art`,
  `rockV9`, `resV10`, `smoothGrass`) plus `fenGround: true`. Without `fenGround`, `groundPixels`'s cliff-foot code reads `P.N0`
  (only allocated for summer maps) and crashes, and `extra.pack` shrinks the fen's mud roads, ramps, causeways and village lanes
  (dirt cells, not `G.road` lines). With `fenGround: true`, `art.js` `mapExtra` (unhashed, pure, no side effects) returns the
  reduced set (`hs`, `smooth`, `v7*`, `v9*`, `pack: true`), and `makeMapPainter` passes two plain objects — `pack: false` to
  `groundPixels` and ground workers, `pack: true` to `groundPainter` — preserving the fen's olive grass, dark mud, murky pools,
  weedy shallows and timber jetties without editing any hashed function. `tpack.js` tones V7 foliage and undergrowth to muted
  olive with scattered weathered dead trees (`tpackFenTrees`), tones V9 rocks darker and damper (`tpackFenRock`), keeps upright
  boulders off mud paths, jetties and shallows (`tpackFenRocks`), and lifts V10 gems with a soft glow (`tpackFenGemFinish`,
  cached under `:f`) so gem fields read at night through the mist; `lowGrowth7` paints a dark olive forest floor. Ground, crags
  (1x and `--hd`) and `.etc` rebaked for `marsh` over HTTP; gameplay hashes match upstream `main` on seeds 1, 7 and 4242.

## Rain runs off roofs, puddles (after 2026.11.22.2, not released, every map with rain, both modes, looks only)

- Owner, 2026-11-23 (on Heron Fen): "can we make the rain run off buildings realistically? And make small puddles". Made for every
  battle with rain (Three Crossings, Lakeside, Crossroads Village, Heron Fen), since it is how rain looks anywhere. look.js, end of
  file; nothing in G, nothing sent online. `?lookoff=rain` turns both off (`RAIN_FX`; not a LOOK key, which would stale the bakes).
- Wetness (`rainState`): a rain battle's rain never stops, so the ground is soaked after `RAIN_SOAK` (75) s of battle clock.
- **Puddles** (`lookPuddles`, from cliffItems before the fog, lying flat on the raised ground): spots picked once a battle from the
  ground seed on open grass (4.5% of cells) and dirt tracks (20%), not on ore, cliffs or fords, not under a building, only on
  explored ground. Each fills from its own wetness (0.08-0.58) and grows over 0.3 of it; 6 pictures (lobed dark water, a pale sky
  sheen, a wet rim); rings from drops landing, by the rain's strength. At most `PUDDLE_MAX` 700 a frame, rings on the first 300.
  `PUDDLE_BIG` (22%) of them keep growing after the soak, to 1.6-3 x their size over `PUDDLE_GROW` (240) s (owner: "puddles have a
  chance to get bigger and run down the hill from our base").
- **Rivulets** (`rivuletPaths`, `rivulets`, drawn with the puddles): from spots on hills and plateau slopes (65-98% of HG_MAX, 9% of
  open cells, picked from the ground seed), traced down the steepest way (`hgtAt`, a little meander) in `RIV_STEP` 6 px steps
  until low ground, water, woods or a cliff; the longest `RIV_MAX` 140 kept. Cliffs stop them, so off Heron Fen's plateaus the water
  runs down the ramps. They start after 0.6 x the soak and run further down over `RIV_IN` 45 s: a soft dark channel (overlapping
  dabs, widening downhill) with glints running down it, and where one ends a pool that grows (1.4-2.8 x) over PUDDLE_GROW.
- **Runoff** (`lookRunoff`, from lookSmoke, over the units): per structure and village house on screen, `runoffSpots` (cached
  per type) finds up to `RUNOFF_SPOTS` 5 points on the roof edges the camera sees (the south or east edge of a broad roof, a
  drop of 4+ voxels; masts and chimneys left out), 12 px apart. From each, single drips (every 0.7-1.6 s, its own), falling and
  speeding up to the ground or the roof below, a splash as each lands, and a small wet pool on the ground. Fades in with the
  wetness. (First made as 16 streams per roof; owner: "make the run off slower and not every inch of the roof".)
- **The rain itself** (art.js drawWeather, rain; owner: "make the rain look more realistic rather than a screen filter"): drops fall
  through the air onto spots on the ground (view px, lifted with the raised ground), blown downwind by `windNow`, in three
  layers (far thin and faint, middle, a few near long soft ones), each streak a faint tail and a brighter head (motion blur);
  where a drop lands, a crown of droplets on land or a spreading ring on water. Instead of a flat dark wash: a light overcast
  heavier toward the top of the screen, and sheets of heavier rain (a soft streaky noise) sweeping across with the wind. 520
  drops at full rain on a phone-sized view (was 330 streaks). Snow is as before.
- **Runoff made visible** (owner, 2026-11-24, raining on Lakeside: "i dont see any run off"). Two causes: `runoffSpots` picked
  eaves at random, and most were steps onto a lower roof (a 3-7 px fall, some too short to draw): now eaves that drop to the
  ground come first, then the longest, and a fall under 6 voxels is not used. And a 2 px drip every second or so could not be
  seen at night: now each spot has a steady stream (`P.stream`: a bright 2 px core, soft edges, pulses running down), two drips
  falling along it and a splash where it lands.
- **Too much runoff off the war factory** (owner, 2026-11-24, screenshot by a PRIMARY factory: "its getting allot of extra
  rain"): spots only 12 px apart let four full-height streams run down the factory's front, a curtain of water. Now at most
  `RUNOFF_SPOTS` 3 a structure, `RUNOFF_GAP` 26 px apart: the factory sheds from its two front corners and one back eave,
  barracks one stream, refinery and power plant 2-3.
- **Rain missing with WebGL** (same report: splash dots but no drops): art.js drawWeather stroked its drops and rings as
  `Path2D` objects (since 73592b4), which gl.js's recorder cannot see (it follows moveTo / lineTo / ellipse on the context), so
  nothing was cut out of its layer and the drops never showed. Now drawn on `g` itself, as quads (stage 5 lines and rings).
- **No water from stacks** (owner, 2026-11-25, Allied Power Plant in the rain: "its far off the stack"): the 5-neighbour "broad"
  test let the rim of a chimney or tower pass as a roof, so the Power Plant poured a stream from its small stack's top (30
  voxels up) beside the stack. `runoffSpots` now also needs most of a 13 x 7 patch behind the eave (70 of 91 voxels within 3
  of its height). Gone with it: the Soviet Power Plant's and Advanced Power Plant's towers, the Allied Advanced Power Plant's
  and Construction Yard's tall parts, the Soviet Refinery's tower; roofs keep theirs (War Factory still has none).
- **Storms too** (owner, 2026-11-25, in a storm with HD on: "i dont see any runoff"; HD was not the cause): a storm
  (lookstorm.js) rains on any map but a snowy one or Heron Fen, also in battles that rolled no rain, and the puddles, runoff
  and rivulets went by the battle's own weather only. look.js `rainState` now gives `S.L` (the harder of the battle's rain and
  the storm's stand-in, `0.12 + 0.88 x stormLevel`) and `S.rt`, seconds of rain the ground has had: the battle clock with rain,
  else `stormRainT` (from world.js `stormPlan` on the battle clock: each storm adds its length, the gaps dry one second a
  second). Wetness, the puddles' growth and the rivulets go by `S.rt`. When the rain stops the roofs stop running and the
  rivulets' glints stop; the puddles shrink as it dries (gone about 75 s after a 70 s storm).
- **None off defences** (owner, 2026-11-25, screenshot of Tesla Coils and Flame Towers in the rain: "run off from these
  defensive structures looks weird"). First a thin trickle of drops was tried in place of the stream; owner: "the tesla coil and
  flame turret have two random streams that just stick out ... remove it". `lookRunoff` now skips every structure with
  `defense` (turrets, AA guns, Tesla Coils, Pillboxes, Flame Towers, SAM Sites); the puddles round them stay.

- **Puddles that react** (owner, 2026-11-25: "add physics to the puddles", picked splashes and blast ripples; flowing water
  later): look.js `puddleMovers` (ground units on and round the screen that moved since the last frame, by map row),
  `puddleWade` (a unit inside a filled puddle's ellipse, 13 x 9 x its size: a ring centred a little behind it, a vehicle every
  0.22 s, a soldier every 0.4 s, and droplets thrown up and back), `puddleBlasts` (each new `expl` effect: up to 4 puddles within
  2.5 x its size + 14 px get two rings and a spray of 8-18 droplets away from it), `puddleRipples` (draws and ages them: rings
  spread by the square root of age; droplets fly on `SPRAY_G` gravity, drawn with `hillPt` at their height), `puddleGlow`
  (fire and blasts within 90 px shine in a puddle, 'lighter'). Kept in `rainS.rip` (at most `RIP_MAX` 160), on the battle
  clock; nothing in G, nothing online. Same in both renderers.

- **Water that flows** (owner, 2026-11-25: "lets do option 3"): look.js `flowTick` / `flowStep` / `flowDraw`. A depth per cell
  over the whole map (`rainS.flow.W`, G.hgt units), stepped every `FLOW_DT` 0.5 s of battle clock (at most 2 steps a frame;
  ~2.5 ms a step on a 192-cell map in headless Chromium). Each step: rain adds `FLOW_RAIN` x its strength, the ground takes
  `FLOW_SOAK` (`FLOW_DRY` in dry weather) plus `FLOW_SEEP` x the depth (so pools stop growing and level ground stays below a
  pool); each cell passes water to its four neighbours whose surface (G.hgt + G.dig + a little roughness from the ground seed
  + water) is lower, by the difference. Structures, cliffs, woods and rock hold none; a lake swallows what runs in. `Q`, `qx`,
  `qy`: how much runs through and which way (smoothed). A wet battle (continued, or long in the rain) works its water out at
  once (40 coarse steps, ~110 ms headless). Drawn under the puddles: a pool where the depth passes `FLOW_MIN` (size and
  darkness by depth, neighbours overlapping into one sheet; not over ore); where water runs (`FLOW_Q`, on a log scale)
  `flowStreams` follows it downhill cell to cell (`F.to`: where most of each cell's water goes) into runnels, each one smooth
  path (Catmull-Rom through jittered cell spots): a dark wet edge and a pale line of water catching the sky, in three widths by
  how much runs, with highlights sliding along the whole runnel (owner, on the first try: "i dont see it flowing", it had
  only faint dots, which a time-lapse also hid). Rain `FLOW_RAIN` 0.014, soak 0.004, seep 0.06 x the depth; pools from
  `FLOW_MIN` 0.22 (Lakeside soaked: ~14% of cells deeper than 0.12, so the pool line is higher).
  Owner then: "make them wander more and make it look more realistic" (no physics engine: a fluid engine would cost far more
  than this, which is only how it is drawn and how the water is routed). Changes: water passes to eight neighbours (a
  diagonal's drop over its longer way, `FL_DX`/`FL_DY`/`FL_W`); the roughness is smooth value noise at 3 and 8 cells plus a
  little grain (the old 4 x 4-cell blocks made runnels run straight along their edges); each runnel meanders (two sideways
  waves of its own along it, fading at the ends), starts as a trickle, only carries real water (log amount > 0.3), never
  starts in a pool and ends where it reaches one, and never crosses another's diagonal; the highlights are unevenly spaced,
  each with its own size, brightness and flicker. A step is spread over `FLOW_SPLIT` 3 frames (`flowBegin`, `flowRows`,
  `flowEnd`): ~5 ms a step on a 192-cell map headless, so under 2 ms a frame. The puddles scale with the water round them (0.35 to
  1.7 x: drained off a slope, filled in a hollow); dug craters fill. Tank ruts on soaked ground hold a thin pale line of water
  (lookGround, the tracks). Looks only, nothing in G, nothing online; snowy maps and Heron Fen's storm-free weather as before.

- **Water drawn by WebGL** (owner, 2026-11-25, of the runnels: "it just doesnt look good"; picked a proper water surface):
  gl.js `water()` in the ground shader, both ways of drawing the ground (tiles and stage 6). `waterBind` packs look.js's water
  (`flowForGl`: rainS.flow) into two MAP x MAP RGBA textures (depth / 2; how much runs, log scale 0.0025-0.1 a second; which
  way), the step before and the last one (`F.ver`), mixed by `uWm` over a step so it changes smoothly. In the shader: soaked
  ground darker and cooler (`uWet`); pools where the smoothed depth (with a little noise for ragged edges) passes ~0.21: dark
  water with the grey sky's sheen drifting over it, a bright waterline, a band of darker wet mud round it, and rings where
  drops land (`rings`, by the rain's strength); running water as rivulets: a pattern in each cell's own flow frame (stretched
  along the flow, sliding down it as a two-phase flow map), the four nearest cells' blended (a direction smoothed between
  cells turned every pixel and scrambled into speckle), shown where enough runs. `hsh` has no sin() (precision far into the
  map). The water's routing: `FLOW_RELAX` 0.1 of each difference a neighbour (more sloshed to and fro, pools flickering), the
  puddle spots are hollows in the roughness so the rain fills them first. With the water drawn (`GLR.waterOn`), look.js draws
  no puddle pictures or pools: units splash and blasts ripple where the depth is over 0.18, fire glows on pooled cells. The
  2D way keeps the puddles and simple pools; the runnel lines are gone in both.

- **Waterfalls** (owner, 2026-11-25, screenshot of Lakeside's plateau: "make it so rain can also pool on top of these and if
  the pool gets enough it can run off the sides like waterfalls"): the plateau's top holds its rain (cliff cells hold none and
  pass none). Each open cell on high ground beside a cliff knows where its water would land (`F.spill`: the first open cell
  across the cliff, 2-4 cells out, `FALL_DROP` 4 or more lower; `F.sdir` the way), and in `flowRows` water standing past
  `FALL_MIN` on such a lip pours `FALL_K` of the rest down there each step (`F.SQ`: how much, smoothed), where it pools or runs
  on. `lookFalls` (from lookSmoke, over the units, as the roof runoff) draws each pouring lip facing the camera as the runoff's
  stream pictures, as wide as the flow, falling straight down the cliff's outer face from the top's height to the foot's, with
  mist and a splash where it lands; lips facing away are left out (behind the plateau). Both renderers.
  Owner then: "i dont see it pool on the top": a flat top's rain soaked in and ran off its edges before any pool formed. Now
  each plateau top (MAPS mesas, the cells within r + 1.5 at the top's height) is a shallow basin in the roughness
  (`MESA_DISH` 0.7 lower in the middle, its roughness x 0.3) and soaks a third as fast (`F.sk` 0.3: thin soil over rock), and
  a lip pours only past `FALL_MIN` 0.3 (pond water reaching it, not a hollow on the edge). Lakeside after ~6 min of rain:
  moderate (0.5) a pond over ~60% of the top, ~5 falls; heavy (0.9) the top flooded, ~30 falls.
  Owner, with a screenshot: "close but ... its still not making it to the edge": the rim's crags are pictures over the ground,
  so the ground's water stopped at their inner edge. `lookFalls` now draws the pond over the rim's rock (`F.rim`: mesa cliff
  cells beside a top cell; `F.rimAll`: cliff cells beside those, for a rim two cells deep), at the top's height, wherever the
  top cell beside it holds 0.24 or more: soft blobs of water with ragged edges (`P.rimw`, 4 of them, 1.7 cells wide,
  overlapping), under the falls. The basin is level over its outer ring (`(d / 0.7)^2`) and reaches r + 4 (cells at the top's
  height only), so a full pond reaches the rim.
  Owner: "add this new water logic to all maps that can have rain": the pools, running water, splashes and wet ground were on
  every rainy map and storm already; the plateaus were Lakeside's mesa only. Now `plateauTops` finds them on any map: raised
  ground (G.hgt at least `PLAT_H` 0.45 x HG_MAX) joined where level (within 3), 15+ cells, at least 40% of its edge cliffs;
  each cell's distance from the edge gives the basin. A big one (over 700 cells: Heron Fen's base plateaus, 1,520 each) is a
  gentle dip (0.35 x) that soaks as usual, else bases flooded (92% of their tops in 5 min of heavy rain); now ~19%, ~20 falls.
  Lakeside unchanged; Three Crossings has none; Crossroads Village and River Crossing have a few lips that can pour.

## Lighter light when frames run slow; GPU timing in match reports (2026-11-24, not released, looks only, both modes)

- Owner's match 305e950b (Heron Fen, desktop 2560 x 1370, WebGL): 70 fps on average, no frame over 100 ms, but minutes 18, 35
  and 43 at 39-56 fps with up to 27 ms a frame in the hand-over (`drawParts.air`: gl.js `listEnd`, the light pass and what goes
  over it) even with ~200 trees and 48 units on screen. The frame is the view's size (zoom 1, ~960 x 510 there), and a headless
  profile found only ~6 ms of script in it, so the GPU falling behind (or the browser waiting on it) is the likely cause.
- **`GLR.lite`** (gl.js `liteTick`, from `listEnd`): frames averaging over `LITE_ON` 24 ms for `LITE_IN` 2 s switch it on; under
  `LITE_OFF` 18 ms for `LITE_OUT` 8 s switch it off; coming back on within a minute of leaving doubles the wait out (to 4 min).
  Lite: the light buffers at a quarter of the frame (`GLR.lightScale` 0.25, was always 0.5) and no side lighting from the normal
  maps (`uNrmK` 0: 16 texture reads a pixel saved). Headless (emulated GPU): 206 frames against 157 in the same time. Looks almost
  the same. `?gl=lite` always on, `?gl=full` never.
- **Report** (report.js): each minute's `gq`: `rec`, `light`, `over` (listEnd's CPU ms, averages) and their worst `wr`, `wl`, `wv`;
  `gpu` / `wg`, the GPU's own ms a frame (gl.js `R.gpuMs`, a timer query from `R.ground` to the end of `R.present`, where the
  browser offers `EXT_disjoint_timer_query_webgl2`; null otherwise); `ls`, the light scale. `frames.liteN`: times lite came on.
  Next match: GPU ms near or over the frame time means GPU-bound; low GPU ms with a slow hand-over means the browser or driver.

## Toward a steady 60 on PC: rain sheets, searchlights, cliffs (2026-11-24, not released, looks and speed only, both modes)

Owner's goal: "both pc and mobile to run this at a constant 60 fps". Phones already hold 57-60 (their reports since
2026.11.21); with **Always 60 fps** chosen a phone must hold 60, the idle 30 fps saver stays otherwise (owner). PCs at
2560 x 1370 fell to 39-55 fps late in long games (matches 305e950b, 591fa579), drawing 14-22 ms a frame, the slowest frames'
hand-over (`air`) 20-28 ms, list ~12, trees 8-14, structures 6-11.
- Benchmark (scratch, not in the repo): Heron Fen, 4 computers, 18 min fast-forwarded, 1707 x 913 at 1.5x, zoom 0.75, map
  uncovered, 25 s warm-up, drawParts and a CPU profile over 15 s. The software GPU makes fps meaningless; compare parts.
- gl.js `fillRect`: a big fill with a **pattern** (the rain's sweeping sheets, art.js drawWeather) now takes the quarter-size
  soft-fill path like gradients. Before, it was cut out of the 2D layer and uploaded whole: ~3.2 million px a frame.
- look.js `drawSkyBeams`: the AA searchlight's beam is one picture (`skyBeamPic`, the same wedge and fade) laid along it by
  a transform, not a gradient-filled path (which was cut out and uploaded each frame); aircraft gathered once, not per gun.
- look.js `cliffItems`: cliff cells indexed by map row once (`L.rows`); only the rows round the screen are looked at.
- Result on the benchmark (raining, night): hand-over 68-90 -> 15 ms, list 22.6 -> 18.1, cut-out uploads 7.4% -> 0.2% of
  CPU samples. Pictures checked side by side (rain, a searchlight at night).
- Next candidates: far trees (`tree` + isoTreeBlocks), the per-frame sort of still things (`list`), structures zoomed out.
- **Parachutes** (art.js `drawChute`, `chutePics`): the canopy with its lines and the shadow are pictures made once; as
  paths each was cut out and uploaded every frame. Headless, 20 troopers hanging in the air: units 50 ms -> 0.3 ms a frame.
  Owner's match 3adc0dcf (Twin Lakes, 2026.11.24, PC) had 29-34 ms of units in its slowest frames with 85-163 units in view.
- That match also answered the GPU question: the GPU's own time averaged 0.2-1.8 ms a frame (worst 45), so the PC is not
  GPU-bound; the drawing code on the CPU (14-17 ms a frame on average late in the game, plus 3-4 ms of simulation) is what
  keeps it under 60. Lite light was on all game (light scale 0.25) and does little there.
- **Zoomed out** (owner: "keep going on the zoomed out slowdown"; benchmark on Twin Lakes, 4 computers, 14 min, zoom 0.75,
  2560 x 1370-like): a third of the drawing was WebGL re-uploading pictures that change every frame (gl.js `spriteTex`), ~4
  million px a frame, nearly all the water's two scratch canvases (look.js drawWater, 1524 x 1296 each, and never shrunk).
  - drawWater: resolution `min(0.5, zoom x devicePixelRatio / WATER_PX)` (WATER_PX 4.5, at least 0.2), so on a computer zoomed
    out a canvas px covers about 4.5 screen px (phones at 3x pixels unchanged; at 2x pixels fully zoomed out slightly
    coarser); canvases sized to what is drawn (64 px steps); refilled only when the battle clock has moved a step (1/30 s)
    or the box changed, else drawn as they are (headless small window: 73 refills in 152 frames). ~1.4 million px a refill.
  - lookPuddles and rivulets take `shows` (ui.js onScr, 160 px below for hills' lift): only puddles and rivulet steps on the
    screen are drawn, not all ~700 in the turned screen's box.
  - Profile share of the frame's drawing: spriteTex 14.4% -> 4.6% of all samples, cliffItems (puddles inside) 5.8 -> 2.7,
    the whole draw 23.5 -> 14.5. Pictures compared (lake water zoomed out): the same.
- **Structures and sorting** (owner: "keep going on buildings and sorting"; after 2026.11.24.1). Benchmark now served over
  http (`python3 -m http.server`: from file:// the baked crags fail to load and are made live, ~9 a frame, which misled the
  first measurements), the scene frozen (`G.paused` after the fast-forward) so runs repeat, rain forced on or off.
  - The sort itself is cheap (~0.4 ms; keys and the near-structure fix ~0.4 more). "list" was the work done before it.
  - "bld" zoomed out over Lakeside was mostly **crags** (~1,100 a frame), not structures (drawStructure ~0.1% of samples):
    each went through onHill + drawCliff, five transform changes. With WebGL (and no `occs`), ui.js draws a run of crags in
    screen px from one transform change, the spot worked out in look.js `drawCliffAt`. 13.5-14 -> 4.4-5.4 ms; pixel-compared
    in one frozen scene: the same.
  - **Rivulets** in the rain were ~17 ms of "list" (a dab per half step, hundreds of thousands of px). Zoomed out (under
    `RIV_ZS` 2 screen px per world px) a rivulet that has run its full length is one picture (`rivPic`, `RIV_Q` 0.5 px per world
    px, its own texture), made again when one of its cells is uncovered or built on; at most `RIV_PICS` (200, phones 40),
    least lately drawn dropped. Glints and end pools stay live. list with rain 22.1 -> 8.3 ms; compared with live drawing:
    at most 3 levels apart.
  - Left in a frozen zoomed-out Lakeside scene: list ~4-8, bld ~4-7, trees ~2-4, units ~1-3 ms; "gnd" (20-38 here) is the
    software GPU and the resident ground being built, not comparable to a real PC (owner's reports: 1.3-7).
## Rain and water rules (owner, 2026-11-24)
- **Single player only (owner, 2026-11-28: "Remove rain and snow from all online matches. Keep it to single player skirmishes
  only"):** world.js `newWorld` rolls weather only without `pvp`, and every online battle (co-op and PvP, a hosting phone, a
  guest, the server) is made with `pvp`; server.js clears `G.weather` from a continued co-op save. No weather online means no
  lightning strikes (`lightningStrikes`) online either. Winter maps keep their snowy ground. Headless: 0 of 80 online worlds
  with weather (Crossroads Village, Lakeside, Snowbound, Frostlight, seeds 1-20), 32 of 80 skirmishes.
- **No storms online either (2026-11-29):** the passing storms (world.js `stormLevel`, lookstorm.js) come on every map, not
  only rainy ones, so the 2026-11-28 change left them online. In a PvP battle on Twin Lakes (no rain of its own) a storm's dark
  sky made the other side's army almost impossible to see. `newWorld` now sets `G.clearSky` with `pvp` (saved; server.js sets
  it on a continued save) and `stormLevel` is 0 while it is set: no dark sky, heavy rain or storm bolts online. Headless:
  storm level 0 over 3000 s online on Twin Lakes, up to 1 in a skirmish.
- **No weather anywhere (owner, 2026-11-29: "Remove weather from single player too"):** `newWorld` no longer calls
  `rollWeather` (G.weather is always null) and always sets `G.clearSky`; `NO_WEATHER` in world.js keeps `stormLevel` at 0
  even for a battle saved with storms, and save.js `load` clears `weather` and sets `clearSky` on a continued game. Skirmish,
  AI vs AI watching and online alike. Kept for a later return: the maps' `weather` entries, `rollWeather`, drawWeather, the
  rain look (puddles, runoff), lookstorm.js. Winter maps keep their snowy ground; Heron Fen keeps its mist. Headless: no
  weather and storm level 0 in 40 skirmishes (Crossroads Village, Three Crossings, Lakeside, Twin Lakes, seeds 1-10).

- Owner: "im not saying every map gets rain. only the maps i say do, however if they do get rain i want them to always get the building
  run off and puddles, however there are maps with water on the map like river and lakes that dont have movement".
- **Rain** only on maps the owner names (now: Three Crossings, Lakeside, Crossroads Village, Heron Fen). A rainy map always gets the
  whole rain look (puddles, rivulets, roof runoff: look.js, gated only on `G.weather.kind === 'rain'`, never per map).
- **Moving water** (look.js `drawWater`) on every map with open water, in both renderers; not icy winter water, not Heron Fen's still pools.
- **Still water with WebGL** (owner: river and lakes "dont have movement"): the same cause as the stray wave lines, fixed in
  commit 293e705 (two scratch canvases, `_ver` raised each frame). Measured over open water 1.7 s apart (scratch Playwright test,
  default WebGL): 0-0.2% of pixels changed before, 27-38% after on A Bridge Too Far, Three Crossings, Lakeside, Twin Lakes and
  Crossroads Village, the same as `?gl=off`.
## Main menu as its own screen, skirmish tabs by battle size (2026-11-24, not released, looks and menus only, both modes)

Owner: "build a proper main menu like the og red alert and red alert 2. dont have the battle drawn in the background. and
have maps filtered by tabs on the top 1v1 2v2 and 3v3".

- `#menu` in `index.html`: a dark backdrop of its own (`.mm-bg`: map grid, a CSS radar sweep, scan lines; all original,
  no game art), the title on the left and a metal column of command buttons (`.mm-col`, `.mm-btn`) on the right; title
  above the column on portrait or narrow screens. `data-view` switches the column between `main`, `options` (sound,
  60 fps) and `info` (credits, briefing): `menuView` in `ui.js`. In a battle (`data-mode="pause"`) the backdrop is
  see-through and dimmed over the paused battle.
- The battle made behind the start menu is no longer drawn at all (`offstage` in `frame`), nor are the sidebar and radar.
- The side and difficulty pickers moved to the skirmish screen: they live in `#skirmishSetup` and `MapSelect.open(map,
  mode, setupEl, go)` puts them in its `.map-setup` slot. Online still uses the last side picked (the lobby can flip it).
- Skirmish screen: tabs along the top (`[data-mode]`, 1 v 1, 2 v 2, 3 v 3) list only the maps `battleFits` that battle
  (`mapCardsHtml(..., mode, only = true)`); each card says the largest battle it is made for ("up to 3 v 3"). Picking a
  tab the chosen map does not fit selects the first map that does. Ids kept for tests: `#startBtn`, `#maps [data-mode]`,
  `#maps [data-map]`, `#maps [data-map-go]`.

## Stray white wave lines over the ground with WebGL (2026-11-24, bug fix, both modes, looks only)

- Owner, 2026-11-24 (screenshot, night): "whatever that white line is gets moved around a lot whenever i zoom out or move the camera".
- Cause: gl.js uploads a canvas to the GPU at the end of the frame, and uploads it again only when its `_ver` changes (small
  ones go into an atlas once). look.js `drawWater` drew its wave crests and foam on one scratch canvas that never bumped
  `_ver`, so the GPU kept the crests of an earlier camera box: bright arcs on the grass that jumped as the view moved.
  `fogFrame`'s canvas had the same fault (the night fog never drifted).
- Fix: `drawWater` has two scratch canvases (crests, foam), `_own` and bumped each frame; `fogFrame` bumps its canvas.
  Rule: a canvas redrawn after its first use and drawn through gl.js needs `_own = true` and `_ver++` on every change.

## Lakeside's bridges narrowed to 4 cells (2026-11-24, not released, both modes; the server must match)

- Owner, 2026-11-24 (screenshot of Lakeside): "these two bridges are huge they need to be smaller"; picked about 4 cells, both modes.
- The traced layout's four bridges were 6 to 10.5 cells wide. `bridgeW: 4` on the map (maps.js) makes world.js `genLayoutMap`
  keep a band that wide along each run of deck cells' main axis (the same fit the drawing uses); the rest becomes lake. Now
  3.3 to 4.2 cells. Any layout map can take `bridgeW`. `map-check.js` passes; Lakeside's baked ground and `maps/lakes.png` redone.

## Map photos: every map whole, for the owner to look for issues (2026-11-24, tools only)

- Owner, 2026-11-24: "give me a way to view every map fully so i can look for issues".
- `tools/map-photos/capture.js <repo> <out> [ids]` starts each map in headless Chromium (1800 x 1100), lifts the fog, drops
  clouds and weather, and screenshots the battlefield at zoom 1 in a grid half a screen apart (`window.__ps.cam`).
  `stitch.py <out> <id>` joins them (whole tiles, then each tile's middle, so the screen-tied lighting does not seam) into
  `<id>.webp` and `<id>_small.webp`. About 2 s a tile. `viewer.html` is the page: a card per map, full-screen pinch zoom;
  it reads `maps.json` (`[{ id, name, info, small, full }]`) beside it. Published to the owner as an artifact (see the session).

## Play online and Replays in the Skirmish lobby's look (2026-12-01, not released, looks and menus only, both modes)

- Owner, 2026-12-01 (screenshots of both pages): "i dont like these screens, they no longer fit the style of our main menus".
- The pages kept the parchment Field Manual book while Skirmish, beside them on the main menu, had moved to the red-on-black
  lobby (`.rl-screen`). CSS only (style.css, after `.rp-status`), scoped to `#online` and `#replays`: the book fills the screen
  on the lobby's backdrop, a metal title bar, a red-framed page, gold text, red plates for every button (`.pf-btn`, `.on-go`
  brighter), dark red rows for open games and replays, the phone-to-phone code box dark. No markup or ids changed.
- The Field Manual and What's New followed later that day (owner: "make the field manual and whats new screens match too"):
  `#manual` and `#news` are in the shared `:is(...)` rules, plus `:is(#manual, #news)` rules for the cover, contents, unit and
  structure cards, stat lists, tables, the Prev / Next footer and the releases. No parchment page is left on the menu.
- Leaderboard and Profile followed the same day (owner: "make the
  leaderboard and profile screens match too"): the shared rules are `:is(#online, #replays, #board, #profile)`, plus the
  battle tabs, the score tables (your row picked out), the service record's boxes, Sign out and Delete account.

## Spectators can join a battle already under way (2026-12-01, not released, online only; the server must match)

- Owner, 2026-12-01: "can someone join a match thats already in progress to spectate"; then "yes build it, live with no delay".
- Server (server.js): `openRooms` also lists a battle under way while an Observer place is free (`battle`: its time in
  seconds; `players` = those still in). Watch (`join` with `spec`) in battle is let in (`specLate`): the start kept from the
  battle's start (`R.specStart`), the marks of battle so far (`G.keepMarks`, now kept in every online battle, not only
  co-op), and the phone loads on its own; when it says `loaded`, a full snapshot (`specPeer(R, true)`) and `run`. While the
  players are still loading, a late spectator loads with them. Nobody waits for a spectator; still `SPEC_MAX` 2. A spectator
  that drops while still loading frees its place; one watching keeps it to come back, as before.
- Client (net.js `roomsHtml`): such a battle shows "in battle m:ss", "2 playing" and Watch only (no Join).
- Not shown to a late spectator: sounds and effects from before they came in. Tests: `tools/sim/server-spectate.js` (raw
  sockets, a late spectator), `tools/sim/spectate-late-ui.js` (a browser page finds the battle and watches).

## Red Alert 2 colours on by default (2026-12-01, not released, looks only, both modes)

- Owner, 2026-12-01: "make the ra2 colors test in options on by default". look.js `LOOK_STYLE` is `ra2` unless the phone
  has `rh-style` = `ts` (a player who picked Tiberian Sun in Options keeps it); `?style=ts` still works.

## Profile: rating, results by battle, favourites, medals, recent battles (2026-12-01, not released, both modes; the server must match)

- Owner, 2026-12-01: picked win rate by mode, recent battles (with Watch for a kept replay), favourites, medals, and a rating
  for online 1 v 1 (the leaderboard gets an Online 1 v 1 tab).
- Database (`supabase/record.sql`, applied 2026-12-01): `my_record()` reads the player's own `matches` (old ones too) into one
  jsonb: `modes` (kind: skirmish / coop / 1v1 / 2v2 / 3v3 from the number of sides, with won, lost, left), `recent` (last 20,
  each with its replay: `replays.battle`, new, matched to `stats.battle` or the match id), `fav` (side, map, most-used unit: the
  most common type in the debrief's `fallen` and `alive` lists, which hold this phone's units that died or made kills),
  `facts` (the numbers the medals use) and `rating`. `rate_1v1(token, p)`: the server only; Elo from 1000, K 32; once per
  battle (`rated_battles`); only when both players are signed in with a commander name (their pids include the account id).
  `rating_board()` for the tab. Tested in rolled-back transactions.
- Server (server.js `rate1v1`, from `onOver`): a 1 v 1 that ends (win, surrender, a player who left) sends `rate_1v1` with each
  player's pids. Its kept replays carry `battle` (R.match); phone replays carry the online match or `Report.matchId`.
- Profile (profile.js `renderMore`, `MEDALS`): Rating, Results (won / lost / left / win %), Favourites, Medals (16, original
  names; worked out on the phone from `facts`, with a bar toward the next), Recent battles (Watch opens `Replay.watch`).
  Leaderboard (report.js `MODES` 'rated'). Only replays kept from this release on are linked to their battles.
- Opponent names in the recent list are as the `matches` row keeps them, at most 20 letters.
- Tests: `tools/sim/server-rating.js` (the server sends one rating for a 1 v 1, none for co-op).

## Explore a map: empty, no fog of war (2026-11-24, not released, menus only)

- Owner, 2026-11-24: "give me a option in the game to load into a empty map with no fog of war and view each map that way".
- Skirmish map screen: **Explore this map · empty, no fog of war** (everyone sees it; `data-map-explore` in maps.js), for the
  map picked under the tab. ui.js `startExplore`: `newWorld(..., sides = null, empty = true)` (world.js) places no starting
  bases or units and sets `G.explore` (`checkWin` stands down; every team `isAI = false`); then spectate mode (no sidebar),
  the whole map uncovered, no weather. Not saved (`mission` false), not reported. Pan, zoom and the radar work as usual;
  leave by the menu. `afterNewWorld` centres on the start position when there is no Construction Yard.

## Tank Destroyer (Allies) (after 2026.11.23, not released, owner's picks for both modes; the server must match)

- **Tank Destroyer** (`tdest` in UNIT_DEFS, Allies only, War Factory, `req: ['tech']`, no research): $1100, 400 health, heavy armour, speed
  50, turn 2.6, sight 6. No turret: `fixed: true` like the Artillery, so the whole vehicle turns to aim. Gun: 90 every 2.2 s, range 150 (every
  tank is 114-118), new warhead `TD` (infantry 0.2, light 0.9, heavy 1.0, buildings 0.4, no aircraft). Owner's pick of three proposals ("Tank
  hunter").
- **Looks:** models.js `tdHull` (low tracked hull, sloped glacis, engine grille) and `tdTurret` (a sloped casemate with a long gun, muzzle brake,
  hatch). It is `draw: 'tank'` with `size.td`: the casemate is the "turret", which a fixed unit keeps in line with the hull, so recoil, muzzle
  flash, missile marks (`isTank`) and the baked turret sprites come with it. Sprites rebaked.
- **Computer** (ai.js): Allied vehicle picks add a Tank Destroyer once it is available, three against an armour-heavy enemy (`counter.armor`).
- Field Manual entry (Armour). `node tools/sim/tank-destroyer.js <repo>`: locked until a Tech Center, Allies only, turns its hull to fire at
  a tank 140 px away (out of a tank's reach), 16-28 damage to a rifleman a shot, never fires at a helicopter, and one on one from its range
  against a live Heavy Tank ($1150) it loses by a hair (leaves it under 150 of 550 health).

## Mobile SAM (Soviets) (after 2026.11.23, not released, owner's picks for both modes; the server must match)

- **Mobile SAM** (`msam` in UNIT_DEFS, Soviets only, War Factory, no extra building): $800, 250 health, light armour, speed 60, sight 7.
  Owner: a mobile SAM rather than a flak track, "to fit with the theme": Soviets fight aircraft with missiles, Allies with flak guns.
  Weapon: missiles (`proj: 'missile'`, HE) 45 every 1.4 s, range 190, `air: true, ground: false` (aircraft only); no power needed, and
  AA_FUEL (not the SAM Site's longer SAM_FUEL).
- **Looks** (owner: "make it look like this", a photo of an SA-13 Gopher): `draw: 'tank'` with `size.sam`. `msamHull`: a low, flat,
  boxy MT-LB-style carrier (deck overhanging the tracks, six road wheels a side, small cab with vision blocks and hatches at the front,
  cargo hatches and a stowage box at the back). `samTurret`: an operator's housing with a window, a round radar dish on a mast and two
  olive box launchers (two canisters each, `GOPHER` colours) raised on arms either side. The launcher turns to aim; the hull does not.
  The real one lays its launchers flat on the move; ours keeps them raised (always ready).
- **Computer** (ai.js): a Soviet vehicle pick adds a Mobile SAM while it has fewer than 2 (6, picked three times as often, once it has
  seen enemy aircraft: `anti`). A hard computer-vs-computer game had 1 by 8 minutes and 6 by 16 once the Allies flew.
- Field Manual entry (Armour). `node tools/sim/mobile-sam.js <repo>`: needs a War Factory, Soviets only, no shots at a tank or a rifleman,
  shoots down an attack helicopter, the hull stays put.
## Lakeside: high ground over the north-middle ore field (2026-11-24, not released, both modes; the server must match)

- Owner (with a picture of the rock ring with woods in the ore field at about 103,69): "this needs to be raised up with a way
  up overlooking all the ore around it as an advantage area ... expand that plateau area flatten it out some, add the trees
  scattered on top as well, a ramp access on the back so units and buildings can be built on top of it".
- Layout (`tools/lakes-mesa.py <repo>`, run once on the rows): open flat top within 9.5 cells of (103, 69) with trees scattered on it
  (a few small clumps and singles, about 1 cell in 5), a cliff rim out to 11.6, a gap 7 cells wide on the north (the back,
  away from the camera, toward the north bases) with a dirt ramp 8 cells long. The 274 ore cells it covered were put back
  as a ring round its foot (nearest open grass first), so the field holds as much ore.
- Owner, after the first try (a raised hill ringed by a low crag wall): "i still wanted it to be like a cliff how it was drawn
  originally just bigger to where units could get on it". So it is one block of cliff, drawn like the map's other crags:
- Heights: `MAPS.lakes.mesas` (world.js makeHeights; any map can use it): HG_MAX on top, dropping sheer to 0 under the rim
  (from `top` to `r`), nothing outside, and down the ramp over `rampLen`.
- Owner, next: "make the rock wall a little shorter": the top is `h` (0.75) x HG_MAX (wall 47 view px, was 62), so the
  high-ground rules give a little less there (reach and sight scale with the height difference). The natural hills are
  levelled round its foot (back to normal over 6 cells past `r`): one under its south-east rim had made that wall short.
- Owner, next (picture of the rim's top looking different from the middle): the rim's crag tops were flat painted grass,
  lighter and smooth, against the ground's textured grass, with a dark band of the rim's shadow and brown rock specks
  on the top. Now (mesa crags only, cliffPts `gcol`): the crag's top, and any rock within 3 units of the plateau's level,
  takes the ground's own grass (groundPixels painted without the rock, `L.gp`, lit as level ground at that height); its
  shadow falls only where the ray lands on lower ground (`mesaShade`; in play, also only at the crag's own foot height,
  as that picture lies there); and the ground painter leaves the rock, scree and ridge shadow off a mesa's level top
  (art.js `mesaTops` -> groundPixels `mesas` -> paintCliffs `flush`, also in the ground workers).
- Crags (look.js cliffHeight `topOf`): a rim cell within `r` + 1.5 of a mesa rises (HG_MAX - its height) x HILL_DRAW + 2
  instead of CLIFF_TOP, so every rim crag's top is level with the drawn top (62 view px) whatever its own foot; a rim cell
  up on the top is only a lip. The height is sized for the cell being drawn (cliffPts passes `c`; its 5 x 5 smoothing had
  taken the next cell's taller target), and each column stops at the ground under it (cliffPts `f`), so no rock shows on
  the top. Maps without mesas are drawn as before (the rock shading's height term is capped at CLIFF_TOP, a hair at most). The usual high-ground rules apply (+2 sight, longer reach down, shorter up, slow
  climb). It is closer to the north team's bases (the map is not mirrored there; the south has no twin).
- `map-check.js`: OK (the top is reached by the ramp; every start and ore cell reachable). Ground and crags rebaked, preview
  redrawn. Saves of a Lakeside battle keep the layout they were made with.

## Map editor (2026-11-25, not released, skirmish only; online unchanged)

- Owner: "can you build me a level editor where i can place grass, cliffs, water, ore, village buildings etc".
- Main menu → **Map Editor** (hidden in a battle: testing a map would end it). `src/editor.js` (`MapEditor`), its own styles
  injected. A top-down picture of the cells; one finger or the mouse paints, two fingers or the wheel zoom, Move tool or
  right-drag pans. Tools: Grass, Dirt road, Trees, Cliff, Water, Shallows, Bridge, Ore (brush 1-8), Gems (a field, size from
  the brush), Start (team A or B, 4 a team at most; tap one to remove), Plateau (press on the middle, drag toward the ramp;
  top 6-14 cells; paints the rim and ramp as tools/lakes-mesa.py and adds a MAPS `mesas` entry, height 0.75), House (8 sizes,
  rotate), Church (rotate: footprint and tower end), Square (drag, 8 x 8 or more: paved, fountain, stalls, benches), Village plot
  (drag: houses rolled each battle), Lamp, Remove (objects), Undo (40 steps, Ctrl+Z). Settings: name, description, look
  (summer, winter, fen), rain/snow in half the battles, day and night, timber or concrete bridges; and the map check.
- A map is an ordinary fixed-layout MAPS entry (`rows`, `spawns` team A then team B, `gems`, `lots`, `houses`, `squares`,
  `lamps`, `mesas`, `teamSize` = starts a team up to 3, `custom: true`, `img` a 224 px picture). New in world.js genVillage:
  `houses: [[x0, y0, w, h, kind]]` placed as given (kind 'house', 'church0'/'church1', 'fountain'; on open ground, not
  overlapping), and `lots` may be left out.
- Kept on the device: maps.js `CustomMaps` (localStorage `rh-custom-maps`; ids `my-...`), put into MAPS and MAP_LIST as the page
  loads, so the skirmish screen, Explore, saved games and Continue find them. The map being edited is also kept
  (`rh-editor-draft`). Maps menu: new blank map (96 to 216 cells), my maps (open, delete), a copy of any built-in map (its other
  settings, e.g. Lakeside's `bridgeW`, carried along as `extra`), Export (the entry as JSON text, to add a map to the game for
  everyone in maps.js) and Import.
- Check (Save, Explore, Play): both teams need starts, the same number, 6+ cells from the edge, every start reachable from the
  first over open ground (houses block); warnings for ore trucks cannot reach and no ore at all. Explore and Play save first,
  then ui.js `EditorHooks`: Explore starts the empty, fog-free look round; Play opens the skirmish screen with the map chosen.
- Not online: net.js lobby cards leave custom maps out (`mapCardsHtml(..., online = true)`) and `setMap` refuses one. No baked
  ground or crags for them (painted while loading, as the generated map is).
- `node tools/sim/editor.js <repo> [out]`: passes in the repo and in the single-file build.
- **Real view** (owner, next: "can you build it like a real world editor? like i can see the actual build and ground being
  placed"): the editor now opens over the map built as in a battle (ui.js `EditorHooks.live`: `newWorld(..., empty)` on
  `MAPS['my-edit']`, a working copy not in the map lists, seed 1 so a plot's houses stay put; `G.editing`: no Loading card,
  starts in pairs padded with stand-ins off the map). After each change (stroke lifted, object placed, undo, settings) it is
  rebuilt 250 ms later with the camera kept: about 0.35 s on a computer, then the ground tiles stream in. While a stroke is
  under way its cells are tinted on the real ground (`pending`). Overlays are drawn on the real ground through the game's
  camera and hills (`EditorHooks.w2s` / `s2w`): starts with their base ring, plateau rings and ramp arrows, plot, square and
  house outlines, gem rings. The editor's canvas covers only the battlefield (the radar beside it stays usable). Pan with
  Move, right-drag or two fingers; zoom with the wheel or a pinch (`EditorHooks.zoomTo`, the game's 0.75-3.5 range).
  Zoom also has + and − buttons (bottom right). The PC zoom limit (`zMin` in ui.js) does not apply while `G.editing`,
  so a computer gets the full 0.75-3.5 too; the wheel keeps the editor's wanted zoom between notches, so a trackpad's
  small steps add up instead of being snapped away (owner, 2026-11-25: "allow us to zoom in and out in the map editor").
  **Plan view** (the flat one, every cell a colour) stays one button away for big changes or seeing the whole map; the
  game's camera looks at the map corner-on, so the plan's diagonals are the real view's up and down. Explore is gone from
  the editor (the real view is it). Close or Play ends the working copy (`EditorHooks.leave`: a fresh menu world).

- **Rebuilds keep what did not change** (owner, 2026-11-25: deleting cliffs on a copy of Lakeside blurred the whole ground
  "for a minute" and redrew every crag). The working copy has no baked ground or crags, so each rebuild painted the whole map
  again. Now art.js `editorCarry(old, new)` (called from `EditorHooks.live`, result in `EditorHooks.carried`) hands the new
  build every finished ground tile (`G.ground.adopt`) and every crag picture (look.js `cliffLook.pics`) whose inputs are the
  same within `EDIT_KEEP_M` (6) cells: terrain, cliffs, shallows, ore, gems, blocked cells, hill heights, houses, roads and
  bridges (their boxes); a tile also needs the same scenery stamps over it (`painter.stamps()`: they come from one random
  sequence across the map, so a change can move bushes far away). Look, bridge kind and width, and plateaus are compared as
  `G.editMap`; any difference repaints everything. Measured (headless, one cliff cell removed on Lakeside): ~80 of 94 tiles
  and every on-screen crag kept, blurred ground 4.7 s → about 1 s; kept tiles match a fresh repaint pixel for pixel.

## HD graphics (2026-11-25, not released, looks only, both modes; an Options switch, off by default)

Owner, after a study of Red Alert Remastered's screenshots: "go ahead with 1, 2 and 4 as an HD option" (1: the models at 4x
detail, 2: sprites at 2x drawn smoothly, 4: soft shadows). Remastered's trick is art made larger than it is ever shown and
shrunk to the screen; ours was the reverse: sprites at one pixel per world pixel, in a frame of one pixel per world pixel,
stretched 2x to 7x (zoom x screen sharpness) with no smoothing.
- **Switch:** Options, Graphics, "HD graphics" (shown on every device), `localStorage` `rh-hd`; `?hd=1` / `?hd=0` for one
  load. Chosen at launch (the sheets and the frame's size): from the start menu the page reloads at once, in a battle it
  says it takes effect next time. Needs WebGL 2 (art.js `HD.on`); the 2D way (`?gl=off`, a lost context) draws HD pictures at
  their world size, in an ordinary frame.
- **The frame (gl.js `RS` = `R.rs`, art.js `FRAME_RS`):** the scene, its depth and normals and the lit frame are `RS` (2) times
  the view's size. Everything is still placed in view pixels: `uSize` stays the view's size, only framebuffers and viewports
  grow, and the light pass works its view position back (`uRS`). Picture spots round to half pixels (`frameRound`, gl.js
  `rnd`), so units move in finer steps. The ground's tiles are sampled smoothly (a linear sampler on units 0 and 1 during
  `R.ground`, unbound after), and the lit frame is put on the screen smoothly. The 2D cut-out layer (curves, text) stays at
  the view's size, as before.
- **Pictures with `_k`:** an HD picture holds `_k` pixels per world pixel; art.js `hdArgs` (uprightCtx's drawImage) and gl.js's
  recorder draw it at its world size, with a source rectangle given in world pixels (a structure rising from its pad).
  `picW`/`picH` give its world size; `sdPic` makes a one-pixel-per-world-pixel copy for what is painted into the ground
  (wrecks, bodies: `charredLook`, `dimmed`); `redSprite` keeps `_k`.
- **Baked (tools/bake-sprites.js `--hd`):** `sprites-hd/` and `normals-hd/` (same layout, normal maps from gl.js `nrmPic` in
  the same run). `tools/hd-vox.js` (loaded by the bake only) builds every model at `HD_D` = 4x detail: boxes still cover
  whole design voxels, but cylinders, ellipsoids and lines are filled at the fine grid, so they come out round;
  `paint`/`paintTop` patterns keep their size; `stampModel` and lookstructs.js `tsWeather` have fine-grid versions there.
  Pictures at `HD_K` = 2, soft edged (no crisp infantry), shadows blurred (art.js `softShadow`). The manifest has `k` and
  `structs` (baked with lookstructs.js's models, so those structure pictures are kept: lookstructs.js no longer refuses them
  in HD). About 20 MB, fetched only with HD on (the service worker keeps them once used; not precached). The hash covers
  models.js, voxel.js, lookstructs.js, hd-vox.js, nrmPic and softShadow: **rebake (`--hd`) whenever the ordinary sheets are
  rebaked, and after changing lookstructs.js.** Missing or older files: the ordinary sheets are used.
- **Not baked (live):** art.js wraps `sprite` in HD so what is rendered while playing (damaged structures, turret heads, a
  structure going up, anything the sheets lack) is rendered at 2x with soft shadows, from the ordinary (1x detail) models:
  sharper but still stepped. About 4x the time of an ordinary sprite (a structure ~90 ms once).
- **Cost:** the GPU fills 4x the pixels. Measure on the owner's iPhone before it is ever the default.
- **Death effects in HD (2026-11-26):** the thrown wheels, hull plates and ragdolls are drawn as shapes, not sprites, so the sheets
  do not cover them. In an HD frame (`FRAME_RS` > 1) art.js draws them finer. `pxLine` steps and sits on the frame's half pixels,
  so limbs are smooth. A ragdoll's outline is half a pixel, its head round with the helmet, and its hands and boots smaller.
  A `wheel` has 28 points, not 12, plus a tyre wall, rim lip, hub cap and five bolts that turn as it rolls. A `frag` plate gets a
  lit edge and a shaded edge. Without HD, the drawing is unchanged.
- Windows app: desktop/scripts/prep.js copies `sprites-hd` and `normals-hd`. (It does not copy `normals` or `cliffs`, before
  this change too.)

## PC zoom-out limit (after 2026.11.25, computers only, both modes)

Owner: "on pc we should limit the zoom out, so if you're zoomed in all the way two mouse scroll wheel out should be the max".
ui.js `zMin()`: on a computer (`!isTouch`) the widest zoom is where two wheel notches (`PC_WHEEL_OUT`, each `wheelStep`) from
`Z_MAX` land after `snapZ`; phones keep `Z_MIN_TOUCH` (0.75) for pinching. Measured: screen scale 1 → 4, 3, 2 (min 2);
1.5 → 3.33, 2.67, 2 (min 2); 2 → 3.5, 3, 2.5 (min 2.5). Old saves and the starting zoom are pulled in by `clampCam`.

## Wrecks and bodies hidden by dug craters (2026-11-25, bug fix, looks only, both modes)

Owner: "wrecks and dead bodies were not present in my first HD game". Not HD: since the dug craters (2026-11-22,
`digCrater`) a crater's shaded bowl (lookfx.js `craterPic`) was drawn over the finished ground every frame (`lookCraters`,
from `lookFxGround`), so it covered whatever was baked into the ground there. A vehicle's death digs one (rad 5, `DIG_MIN`)
under its own wreck, and blasts that kill soldiers dig under their bodies, so most wrecks and many bodies were hidden, in
every mode. Now art.js `crater` paints the bowl itself when its `dig` flag is set (the mark already carried it, so old saves
and online guests get it too), into the ground layer under the wrecks layer; `MARK_BOX.crater` is 56 for dug ones (the
picture is up to 105 px across). `lookCraters` is no longer called (`G.craters` stays for `craterSink` and the scorch check).
Checked with a scratch Playwright scene (four tanks killed in a row, HD off and on): wrecks lie in their craters.

## HD ground (2026-11-25, not released, looks only, both modes; part of HD graphics)

Owner, on HD: "we need to redo the terrain". Picked a full 2x ground, on for computers, behind a switch on phones to try on
an iPhone first (memory: four times the ground; the phone's compressed whole-map ground, gl.js stage 6, needs baked sheets).
- **Switch:** art.js `HD.ground` (with HD on): on by default on a computer, off on a phone or tablet (`HD.phone`: touch or a
  phone's user agent); Options "HD ground" (shown with HD on), `localStorage` `rh-hd-ground` '1' / '0', `?hdground=1` / `0`.
  Chosen at launch. `GK`: the ground's pixels per world pixel (2, or 1).
- **The painter** (`groundPixels.pixels(d, X0, Y0, w, h, K)`, `paintCliffs`, `paintRuts`, all with `K`): each of the K x K
  small pixels is worked out at its own middle (world `(xi + 0.5) / K - 0.5`); the grain is on the fine grid (`speck`, crests,
  white water: their spacing kept, lines thinner). Grass: the blade tile sampled between its pixels (`tileAt`) with its contrast
  put back (x 1.7: smoothing flattened it) and a half-size copy mixed in (`HD_FINE` 0.3). K 1 is pixel for pixel as before
  (checked: every fixed map's whole ground, old code against new). The bakes' `--check` hash the source, so ground and crags
  were rebaked (same pixels).
- **Tiles:** makeGround `K` (GK; 1 for baked sheets and old saves' pictures): tile canvases `T x K`, workers paint at K (`m.K`;
  the preview stays at a quarter of world size), `decorate` scaled (scenery pictures at their world size, `picW`; bridges drawn
  at K), the soft patches and dressing scaled, the marks' scratch picture at K (`markPic`, `g._gk`). Drawn at world size by
  the 2D way (`draw`, `drawChunk`, `whole`); WebGL samples tiles by world position, so only memory changes. Kept tiles
  (`keepN`): a roomy computer 400 (~400 MB), a phone a quarter of before; gl.js `TEX_MAX` a quarter on phones.
- **No baked ground with HD ground** (`newGround`: `baked` only at GK 1): painted live by the workers, so no stage 6 either.
  Desktop (swiftshader, not a real GPU): Frostlight ready in ~2.6 s; scrolling about as before. Baking `grounds-hd/` (~4x
  the files) is the way to bring stage 6 to phones if they cope.
- **Marks at HD:** `standOnGround` draws at K (`uprightCtx` `g._px`: upright pictures and pixels at that scale), and `charred`
  / `dimmed` keep the HD sprites (no `sdPic`), so wrecks and bodies are as sharp as the units; dug craters (`craterPic(.., K)`)
  worked out at K.
- **HD crags:** look.js `cliffPts(L, c, K)` samples the rock's height on the fine grid (smoothed over the same world width,
  in two passes) and `cliffPic(.., K)` draws K x K columns per world pixel into a picture of K pixels per view pixel (`_k`,
  `k`; X0, Y0, w, h stay in view pixels); `cliffBlit` draws a crag, live or cut from a sheet, at its view size. Baked:
  `tools/bake-cliffs.js <repo> --hd [--check]` into `cliffs-hd/` (2048 px sheets; index x, y, w, h in the sheet's pixels;
  manifest `k`), loaded by `CliffSheets` with HD ground (a manifest of another `k` is ignored: crags made in play at GK).
  K 1 crags are the same as before (the rebake changed only the manifest).
- **Crag shadows with HD ground:** there is no baked ground to carry them, so finishSome paints them into each tile
  (`cliffShadowPaint`, as the ground bake does) and `cliffShadowsBaked` is true: no shadow pictures.
- Windows app: prep.js copies `cliffs-hd`. Release: CLAUDE.md steps 2 and 4 list it.

## Survivors from structures: Technicians (after 2026-11-25, not released, owner OK'd for both modes; the server must match)

- Owner: destroyed buildings only *may* let people out, and they come out hurt; full-health people only when you sell.
- `world.js escapeSurvivors(b, sold)`: same head count as before (1-3 by footprint, 4 from a Construction Yard). Each is a
  Technician with chance `SURVIVOR_TECH` (1/3), else Rifle Infantry. Destroyed: `SURVIVORS_ESCAPE` (0.5) chance anyone
  gets out, at 25-50% health. Sold (`kill` with `sellT > 0`): always, at full health. Host only (`G.remote` returns).
- Technician (`UNIT_DEFS.technician`): a civilian with a pistol, 25 HP, dmg 4, range 60, cannot be built (`factions: []`).
  Like the Pilot, not counted in `stats.units`, and drawn live (not in the baked sheets: those only hold buildable types).
  Model: `models.js infModel` (`TC`), bare-headed, shirt in the side's colour, work trousers, no pack.

## Attack move (2026-11-25, not released, both modes)

Owner's ask: from the AUTO button, an "Attack move": pick a spot, every unit goes there and stops to fight anything on the
way; not a recurring wave, it turns off right after.

- **Button:** AUTO now opens the picker (title "Attack") whenever Auto Attack is off, and in team games always. With one
  enemy side the picker shows "Auto attack" (disabled until the enemy base is scouted), "Attack move" and Cancel; with Auto
  Attack on, a press still just turns it off. Team games list the enemy sides as before, plus Attack move.
- **Aiming:** after "Attack move" the button pulses (`.icon.auto.amove`) and the next tap on the map is the spot (ui.js
  `aimMove`, checked first in `tap`). Pressing AUTO again calls it off. One tap, one trip: nothing stays switched on.
- **Order** (world.js `commandAttackMove`, `canAttackMove`): every armed ground unit of the side (no harvesters, transports,
  aircraft, units in houses) gets a Guard order with `hold` and `amove`, spread in formation round the spot, and is taken
  out of the auto logic (`takeOver`, like Guard). While `amove` is set the guard leash to the spot is off, so it fights
  whatever it meets on the way and then walks on; within 1.5 cells of its spot `amove` clears and it holds there as a
  Guard. Stop sends it home as usual.
- **Online:** `commandAttackMove` is in netcore `COMMANDS`, so a guest's order goes to the host or server.
- **Aircraft go too** (owner, after 2026.11.25.4: "no aircraft went"): armed aircraft (not transports or scripted planes) get
  `commandGuard` on the spot, so they take off, fly there, fight what is about it and stay (they arrive before the column).
- **SAMs at the back** (owner, same report: "they charge right in and die"): an anti-aircraft-only ground unit (`aaOnly`: the
  Mobile SAM) on a hunt (Auto Attack, the computer's waves) or an Attack move runs `trailArmy` instead of heading for the base
  or the spot: once a second it picks the nearest friendly ground fighter on the same kind of order (within 40 cells) and
  drives to 4 cells behind it, away from where it is heading. Aircraft in reach are still shot at. No such friend: on a hunt
  it waits where it is for the next wave; on an Attack move it holds where it stopped (or goes on alone if it was sent alone).
  Both modes and the computer too. Measured: before, the SAM was in front of the tanks at every check (30/30); now 0.
- Test: `tools/sim/attack-move.js` (also the aircraft and both SAM cases).

## Faster drawing list, finer timing (2026-11-25, after 2026.11.25.3, not released, both modes, speed and reporting only)

Owner's match 932a916c (PC 2560 x 1370 at 1.5x, Lakeside 3 v 3, 40 min): 115-120 fps early, 41-71 with 450-750 units, no frame
over 100 ms; drawing 10-16 ms a frame, the biggest part `air` (3-6 ms). Owner picked: split the timing, one HUD pass, faster sort.
- **Timing:** new parts `tsh`, `crag`, `gpu` (see "Errors and ping in a match"). Headless (software GPU, so `gpu` is far too high
  there), 1600 x 900 zoomed out at 0.5 over a 10-min Lakeside 3 v 3 (700 units, 250 in view, 1,000 trees): old `air` 23 ms was
  `gpu` 17 + `wthr` 0.9 + `bars` 0.3 + aircraft 0.2. So the HUD is cheap; the WebGL hand-off is what the next report should show.
- **depthSort** (ui.js): the drawing list (`ground`) was sorted with `Array.sort` and a comparator, ~1.5 ms a frame headless. Now
  a bucket pass by `_key` plus one insertion pass: the same order as the stable sort, ties included (3,000 random lists with
  ties, 0 differences; 11x faster). `list` 3.0 -> 1.75 ms in the headless battle.
- **HUD in one pass:** the research, capture and PRIMARY bars no longer each loop over every entity; they are picked out in the
  health-bar pass and drawn after it in the same order. Tiny (the HUD was 0.3 ms).

## Jets and planes fly above the hills (after 2026.11.25.3, not released, looks only, both modes; the server should match)

Owner: "make jets and planes fly higher so they're not influenced by the terrain as much? leave helicopters alone". Aircraft
are drawn on the raised ground (look.js `gLift`), so jets rose and dipped with every hill. world.js `jetAbove` (wraps
`updateAir` / `updateFlight` for every `fly: 'jet'` aircraft: Strike Jet, MiG, A-10, Su-25, bomber, transport, spy plane)
tops up `u.alt` after the flight code by `(hillTop() - hgtAt) x VK x JET_HILL` (JET_HILL = look.js HILL_DRAW), scaled by
`altB / JET_ALT`: level flight sits just above the map's highest hill, the climb and descent blend in, landed jets are on the
ground. The flight code still sees the plain height (`u.altB`, 0..JET_ALT); `u.altD` notices alt set elsewhere (spawns,
landings). Since shots, lights, crashes, flares and taps all use `u.alt`, they follow. Helicopters unchanged. Flat maps:
no change. Side effect: shots at a jet and its gun runs fold the extra height into their path (aimY, muzzle), so they fly a
little further (up to ~60 px on the hilliest maps); jet-rush.js and cas.js results unchanged within noise.

## Vehicles come apart, more ways for soldiers to fall (2026-11-25, not released, looks only, both modes)

Owner: "more death animations and physics to infantry and vehicles, for example rangers have their tires launched around and
the driver and gunner die like physics infantry". All effects made in `kill` on the host and relayed to guests like any effect.
- **Vehicles** (world.js `vehicleDeath`, table `VEH_DEATH` by draw type): wheeled ones (Ranger 2-4 of 4, Ore Truck, V2, Outpost,
  MCV, Soviet APC 1-3) throw wheels as a `wheel` effect (`updateWheel`): tumbling flight (axle swinging and turning over), bounces,
  then rolls on its tread if it landed upright, wobbling more as it slows, and falls flat; some smoke as burning tyres; splashes in
  water, bounces off anything impassable; fades after 16-22 s. Drawn in art.js `drawEffect` 'wheel' as a disc turned in 3D (12 points
  through `liftPt`), outline, tread, hub, one bolt turning. Tracked ones throw 0-2 road wheels and maybe a length of track (`frag`),
  more on a cook-off. All throw 2-4 hull plates (`frag`, side's colours; more on a cook-off).
- **Crew thrown as ragdolls** (`ragdoll(e, 'HE', from, { lift, burn, quiet })`, drawn as Rifle Infantry): the Ranger's driver and
  gunner always, one fewer when `crewBailOut` made a survivor (it now returns the unit); a truck's driver 45%; a tank's commander
  30% (not on a cook-off). Only the first cries out. No stats: effects only.
- **Soldiers** (`ragdoll`): blasts (now also `TD`) flail arms and legs; a Sniper's round (`SN`) snaps the head back and he drops
  where he stands; small arms (`SA`, `RF`, `CG`, none) 40% of the time: sinks to his knees and pitches forward (55%) or is spun
  round and falls on his side; otherwise as before (knocked back, fire stagger, Tesla shakes).
- The wrecks are unchanged (still drawn with their wheels: the burnt sprites are baked).

## Ore trucks' headlights (2026-11-26, not released, looks only, both modes)

After dark, on night maps (Heron Fen's `clock: 0`) and on day/night maps as night falls, Ore Trucks (`def.harvester`) show
headlights. They follow `dayNight().night`, as the other night lights do, so they fade in at dusk. There are two parts, both in
art.js and used by both renderers. `nightLights` adds two pools on the ground ahead of the cab (17 and 30 ahead, radius 16
and 24) to the darkness's holes and the warm glow. `navLights` adds the two lamps at the cab's front corners (harvModel: x 8,
5 out, 6 up). The lamps fade out as the truck turns to face up the screen, where the cab would hide them. Trucks are lit
only where the viewer sees them (their own side and allies, or under uncovered ground).

## Structures break up and come down (contributor's change by JGFortanelli, not released, both modes, looks only)

Owner's ask: "building destruction need to look better ... maybe big chunks being broken off or starting to collapse
depending on damage dealt". Nothing in the battle changes (health, cells, timings): only what is drawn.

- **Stage 3 of battle damage** (models.js `DMG_AT` is now `[0.6, 0.3, 0.12]`, `dmgStage` returns 0 to 3): below 12% health
  the structure starts to come down. `slumpModel` takes the stage 2 model and cuts a jagged crack across it (angle from the
  type's name, always with the fallen side to the front, south and east, where the camera sees it); on that side everything
  above the lower quarter drops, the more the further from the crack (a slab hanging from its hinge), the crack opens and
  chars, and what is pushed below the floor is heaped as rubble round the foot. Structures with a weapon head (`HEADS`) and
  the SAM keep the stage 2 model (`slumps`), so heads never float. At stage 3 the turning parts (radar dish, yard crane),
  flags, banners and look.js roof lamps are not drawn (their spots may have fallen). Heads, spinners and the crane take at
  most stage 2 (art.js `drawStructure`). Village houses use the same stages.
- **Lumps of the structure** (models.js `debrisSet`, `debrisSprite`; effect `vchunk`, drawn in art.js `drawEffect`, moved by
  world.js `updateFrag`): a dozen small pieces (radius 1.6 to 3.4 voxels) cut from each type's own walls and roof, broken
  edges bare concrete (`cutFace`), tumbling (4 tip steps of 45 degrees, 8 facings) with a shadow. Reaching a new stage
  throws lumps as well as scraps; stage 3 is a heavy event (more lumps from every hole, a bigger dust cloud, the `collapse`
  sound, a small shake) and drops a lump every 0.6 to 1.8 s after; about half the hits knock one off.
- **Coming down in pieces** (models.js `pieceSet`, `pieceGen`, `tipModel`, `partSprite`; world.js `fallDown`, `fallParts`,
  `stepParts`, `updateFall`; art.js `drawFall`). A destroyed structure or house no longer vanishes. Its model at the damage
  stage it had reached (`fx.st`, from `dmgSeen`; houses 2) is split into 6 to 28 pieces (about one per 1400 voxels: nearest
  of random seeds, worked out per 2x2x2 block with a jittered spot, so the breaks are rough), the faces where pieces broke
  apart recoloured as cracked concrete; the bottom layer is the foundation and stays. Each piece's model is centred on its
  middle and tipped in 3D in steps of `TILT_STEP` (22.5 degrees) about its own level axis by turning its voxels (8
  sub-points each, so no holes); each step is rendered once and cached per type, colours and stage. Motion: it stands
  shuddering, then gives way from a random point outward (delays 0.3 to 1 s); pieces fall under `FALL_G` (110 voxels/s/s),
  thrown outward more the higher they were, tipping as they fall (slabs over 1500 voxels up to 80 degrees, smaller ones
  tumbling), bounce once, then slide to a stop; a tall piece topples on over, the rest lean (`tt`), flat ones lie. Dust where
  each lands, a shadow under each piece in the air. The heap stays, smoulders and fades out over the rubble decal by 9 s.
  Pieces never start below where they were (`floor` is at most their bottom). The cells are free at once, as before. ui.js
  sorts the effect in with the structures (`kind: 'fall'`, a `big` item), only where the viewer has seen. The death blasts
  after the first two are smaller so the pieces show.
- **Cost:** pieces are made in the background (`pumpPieces`, about 4 ms a tick; the split is a generator that yields every
  4096 voxels) from a structure's first hit, for the stage it shows. One coming down before its pieces are ready stands
  shuddering until they are (asked first: `urgent`), then falls from that moment (`fallParts` `from`). Measured on a
  desktop: about 1 s of background ticks for a Construction Yard, worst tick 9 ms; a tipped step about 2 ms a piece, made
  under the frame's sprite budget with the nearest step already made standing in. `pieceSet(..., now)` makes a set at once
  (tests only).
- **Online:** the host sends the one `fall` effect (with `st`); the pieces exist only on a copy that draws it (art.js makes
  them, `fallParts`) and move in its effects pass, so nothing more goes over the network, and the game server, which never
  draws, only runs the dust. Lumps are made in the effects pass on every copy (`G.inFx`, not sent).
- **Not a slide:** the first version sank the whole picture into its footprint (cut off as a structure going up is); asked
  for real pieces and no sliding, it was replaced by the above.
- **Bakes:** damaged models and pieces are made at runtime, never baked, so no baked picture changes, but the bake manifests
  hash models.js: `bake-sprites.js --check` (and `--hd`) report stale until the owner refreshes the manifests at release.
- Tested: `tools/sim/village.js`, a headless computer 2 v 2 (`teams.js`), and Playwright runs through each stage and the
  fall of a War Factory, and of a Tech Center destroyed unhurt (screenshots, video, no page errors).

## Tree shadows from cached blocks on hilly maps; resolution and zoom in match reports (2026-11-26, after 2026.11.26.1, not released, both modes, speed and reporting only)

Owner's co-op 24a2bd9e/9594e5fa (Heron Fen, 2 v AI on the game server): DSM4LIFE's iPad (1180 x 788 at 2x) fell from ~30 to 17 fps at
minute 33 and stayed there to the end. Not the battle (its own simulation under 1 ms, and it stayed at 17 when the units halved) nor
the server: drawing went 17 -> 37 ms as the trees in view went 120 -> 437 -> 814 (a wide view over the woods), tree shadows 3 -> 11 ms.
- **Why:** on maps with raised ground (look.js hills, every map with `G.hgt`) `isoTreeBlocks` never used its cached far-view blocks,
  so every tree's shadow was drawn one by one through `onHill`.
- **art.js `shadowBlocks`:** there, with over `SHADOW_FAR_N` (260) trees in view (off again under `SHADOW_NEAR_N` 200), the shadows
  of standing and burnt trees are drawn once into 640 x 640 blocks of the view plane (`TREE_BLOCK`, same build budget and keep rules
  as the tree blocks) and kept; burning trees and blocks not made yet are drawn one by one. Trees stay one by one (hills hide them).
  Blocks are keyed by where the shadow shows on the raised ground (`liftKey`, lift without craters) so none is cut at a block's edge.
  Same picture: an offscreen compare of 620 trees' shadows at a whole-pixel camera: 159 of 85,000 pixels off by under 8 (rounding).
  Headless iPad size, Heron Fen woods (919 trees in view), CPU 4x slowed: `tsh` 6.6 -> 0.7-1 ms a frame.
- The tree blocks (and these) now bump `_ver` when redrawn, so WebGL uploads the new picture (a block redrawn after a tree burnt
  kept its old texture).
- **Report** (report.js): each minute's `res` (lowest drawing resolution, pixels a CSS pixel: ui.js `autoRes` steps it down when frames
  run slow) and `z` (lowest zoom). That match could not show whether autoRes had already stepped the iPad down; its drawing time was
  CPU (shadows, ground, crags), which fewer pixels do not help.

## Structure lights on slopes (2026-11-26, bug fix, both modes, looks only)

Owner: "slopes mess up building lights" (screenshot: Frostlight, glows off to the side of the War Factory and Power Plant).
A structure is drawn raised by the lift under its middle (`onHill`), but its lights were raised by the ground under each light:
look.js `drawLampsOn` (lit windows, red beacons), `poolLights` window spill, `lookDayLights`' and art.js `nightLights`' glow in
front of it. On a slope they slid up or down off the structure. Now all use the structure's own lift: look.js `bldLift(e)`, and
`bldUp(e, x, y)` (the `h` to pass a light adder). Computer-built bases are flat (no change there); a War Factory placed by
hand on a 47 px slope on Frostlight: beacons above the roof, the door glow well below it before, on the structure after.
## HD ground: no pop-in on radar jumps on a computer (2026-11-26, after 2026.11.26.2, not released, looks and memory only, both modes)

Owner (PC, 2560 x 1370 at 1.5x, Frostlight 3 v 3, match 486b9bc9): "when zooming around the map by clicking on the radar im noticing
ground detail popping in". The report showed frames with ground missing and tiles painted again right after jumps (minutes 10, 12,
14-16). HD ground has no baked sheets, so no stage 6: the ground came from art.js tiles and gl.js tile textures, and both were capped
below Frostlight's 21 x 21 = 441 tiles:
- art.js `keepN`: a roomy computer with HD ground kept 400 tiles (now all, `n * n`: ~1 MB a tile, Frostlight ~440 MB).
- gl.js `upload`: at most `TEX_MAX` (140) tile textures, 6 new uploads a frame, so a jump showed the blurred preview and faded the
  detail in. A `GROUND_ROOMY` device now keeps every tile, and painted tiles not on the GPU yet go up in the background, two a frame.
- `GLR.gPop`: tiles on screen in the last frame still a stand-in or fading in (tests).
- Headless (1280 x 720, `?hd=1&hdground=1`, Frostlight, six jumps to far corners, 20 frames each): before, 25-68 tile-frames popping
  in a jump and up to 28 frames with ground missing (only 400 tiles ever painted); now 0 and 0, all 441 painted. No errors.
- Phones are unchanged (HD ground is off there by default; their caps stay).
- **Footings** (owner, same day, after the fix above: "the base below it looks wrong now"): the pad painted on the ground (art.js
  `bibDecal`) follows the slope, so on the downhill side it showed below the level structure. look.js `drawFoundation` (ui.js
  `drawOne`, before `drawStructure`, in its lifted transform; not for camouflaged structures): the footprint, `FOUND_M` (3) px
  wider, as a block of packed earth and stone (grey on snow maps) down to the ground at each corner, only the faces toward the
  camera, lit by the sun's side, courses every 6 view px and a pale lip. Nothing on level ground. Checked on that slope in WebGL
  and `?gl=off`.
- **Ramps** (owner, same day: "if its built like that on stilts its fine, but id like for vehicle to come out on ramps that go
  down to the actual ground. and they actually come out and drive down it"; looks only, rules unchanged): a structure with an
  exit (War Factory, Barracks, Refinery, Service Depot) whose floor stands `RAMP_DROP` (3) view px or more above the ground at
  its door gets a ramp from the door straight out (+y, over the exit cell), `RAMP_W` (1.5 cells) wide, `RAMP_MIN`..`RAMP_MAX`
  (1..4 cells) long, no steeper than `RAMP_S` where it can be (look.js `rampOf`, kept per structure in a WeakMap; `drawRamp`
  from `drawFoundation`: the side toward the camera down to the ground, a steel deck with ridges and yellow edges; with WebGL
  its own list depth, the far end's, as pictures are tested against the ground only). Ground units are drawn at
  `standLift(x, y)`: a ramp's height on it, the structure's floor inside its door, else the ground (ui.js list loop through
  `onHill`'s new `lift` argument, and `unitSpot` for bars and brackets); a vehicle rolling out of the door uses art.js
  `emergePos`. Video (Frostlight, factory on a 20 px drop, 68 px ramp): Rangers roll out and drive down it; WebGL and `?gl=off`.
  Not done: tank tracks on the ramp are drawn on the ground under it.

## Chat and map pings in online battles (2026-11-26, not released, online only; the server must match)

- `src/chat.js` (the `Chat` module), sent through `Net.talk` (net.js). Messages `{ k: 'chat', text, team }` and `{ k: 'mark', x, y }`
  (world pixels). The server's `relayTalk` puts on the sender's name and side and passes chat to everyone or the sender's alliance,
  pings to the alliance only (at most 12 a player in 10 s; text cleaned, 160 characters). Phone to phone (1 v 1) they go straight to
  the other phone. Nothing touches the battle. An older server ignores them.
- **Buttons** CHAT and PING at the bottom left of the battlefield (above the console in portrait), only in an online battle; PING
  only with another player on your side. The chat box: Team / All (team games), a text field, quick messages. Computers: Enter opens
  team chat, Shift+Enter chat to everyone, Enter sends, Escape closes; Alt+click on the map or radar pings.
- **Pings:** PING, then a tap on the map or radar. Allies see rings and a pin with the sender's name (ui.js `hud`, `Chat.drawView`), a
  pulse on the radar (`Chat.drawRadar`) and a log line; tapping the line moves the camera there (`UIBridge.lookAt`). One ping a player,
  8 s. Phones keep drawing every frame while a ping is up (`skipFrame`).
- Tested with a throwaway script (server in-process, a 2 v 2 with iPhone, iPad, PC and portrait iPhone pages): team chat only to the ally,
  all chat to all, pings only to the ally, Alt+click, quick messages, no page errors.

## Server browser instead of room codes (2026-11-26, not released, online only; the server must match)

- The Online page lists the server's open games (net.js `Online.roomsHtml`, `Net.browse`): the leader's name, the battle, the map,
  co-op difficulty, "saved battle", players here / needed, and Join. It asks `GET /rooms` on the game server (server.js `openRooms`:
  rooms in their lobby with a free place, at most 50) when the page opens and every 4 s while it is open with no game; Refresh asks at once.
  Join uses the room's code underneath (`Net.join(code, true)`); a room that has just started or closed gives a message, with no phone
  to phone search. A hosted server game says it is listed under Open games; no code is shown.
- Each row starts with a picture of the room's map (`MAPS[id].img`, as on the map cards); it changes when the leader picks another map.
- **Codes only as the fallback:** when the server cannot be reached or runs another version, the page says so and shows the 4-letter
  code form, and hosting falls back to phone to phone with a code, as before.
- Every hosted game is public (no private rooms yet). The server tests (`server.js`, `server-teams.js`, `give-credits.js`,
  `team-beaten.js`, `coop-save-ui.js`) now join from the list.

## Lighter late-game simulation in big team games (2026-11-26, after 2026.11.26.4, not released, both modes, speed only)

Owner's PC match 01f0fd2c (Snowbound 3 v 3, 26 min): 117 fps early, 32-45 from minute 20, with frames of 60-80 ms. The drawing
stayed at 10-13 ms; the simulation grew from 0.3 to 7.3 ms a frame (worst 80) while the units fell from 700 to 420. A headless
Snowbound 3 v 3 of computers (scratch profiler: every part of `update` timed per minute, and a CPU profile of minutes 16-19)
showed the same: about 280 structures by minute 16, armies crossing the map. Late-game shares: units' own thinking 45% (of it
the spotting sight map 8-10%), route-finding 6-14% (one run 45%: a wave hunting a target it could not reach, every search
running to the 14,000-cell limit), sending groups 6% (most of it `defendAllies` and `defendBase`).
- **Spotting** (world.js `liveSight`): the sight map artillery and V2s pick targets from is made at most every `LIVE_SIGHT_T`
  (0.25 s) per alliance, not every step. A target comes into their sight up to a quarter of a second later.
- **Routes** (world.js `findPath`, `pathMemo`, not saved): a unit starting within `PATH_SHARE_R` (2) cells of where a route to
  the same goal cell was found under `PATH_SHARE_T` (1) s ago, with a clear line to its first cell, smooths a copy of it; a
  search that never reached its goal remembers the nearest cell it got to, and for `PATH_FAIL_T` (3) s units starting within
  `PATH_FAIL_R` (12) cells head there instead (where the failed search sent them anyway). Both keyed by the pass rules
  (alliance, infantry) where walls are about.
- **Route queue** (`processPaths`): the one route always worked out a step waits when the step has already taken
  `PATH_LATE_MS` (8 ms) and the next in line is the computer's, asked for under `PATH_WAIT_MAX` (0.5) s ago. A player's units
  are never held back.
- **Base defence checks** (`bldBins`): "is this enemy near any of these structures" tests only structures in 8 x 8-cell bins
  in reach (r x 1.2 on hills, where `distTo` shortens a distance from above). Same answers: 25,956 checks against the old
  test, 0 differences.
- Headless, minutes 14-26: average step 22.8 -> 20.7 ms, worst 110 -> 82 ms; units' thinking 10.6 -> 7.8 ms, sending
  groups 1.6 -> 1.0 ms (the two battles go differently, so route-finding varies run to run). Route waits (2 v 2, 12 min):
  90th percentile 1.47 -> 0.63 s. `ally-defend.js` passes.

## Co-op crash at the end of a 2 v 2 (2026-11-28, not released, both modes; the server fix needs a deploy)
Owner: "both phones got hot and my game crashed and went to a white screen towards the end". Match KFWL (2026.11.26.5,
Crossroads Village, owner and York v two computers, server): the owner's iPhone page died at 29:48 (`frames.glCrash`) as the
two computer bases fell (about 30 and 22 structures to 6 each in the last minute); it reloaded, took 45 s to load, and the
battle was continued from its save twice (YXYK abandoned, HRQJ won). York's phone held 42-52 fps all game (the smart 30/60
went back to 60 at every touch), drawing 8-14 ms: the heat was steady near-60 fps.
- **Black box wiped (fixed, database):** the crash report (`match_crash`, `stats.crash`) was sent at the reload, then the
  continued battle's `match_progress` replaced the whole of `stats`. `public.keep_crash(old, new)` (supabase/schema.sql)
  keeps `crash` through `match_progress` and `match_end`. Applied to the project 2026-11-28.
- **Server saves reported as failed (fixed, server.js `rpcJson`):** `coop_save_put` answers nothing, so `r.json()` threw
  ("save: Unexpected end of JSON input", 19 times in KFWL) although the save was stored; Save and leave would answer `err save`.
  An empty answer is now `null`.
- **Plant smoke off screen (world.js `plantSmoke`, ui.js `hooks.nearView`):** every power plant and refinery the player had
  uncovered puffed all game wherever the camera was: in a headless 2 v 2 on Crossroads Village (all computers, 12 min),
  ~4,600 puffs made in 30 s, ~720 alive (of ~1,200 effects). Now only plants within half a screen of the view puff
  (world.js's default `nearView` says yes, for the server and tests). 12 min: 374 effects (was 1,199).
- **Structures falling together (world.js `structureFalls`):** more than 2 falling within 2 s get at most 4 blasts each, more
  than 4 get 2 (were w x h + 2, with debris). Looks only.
- **Measuring like a phone headless:** Chromium reports `navigator.deviceMemory` 8, so the game takes it for a roomy computer
  (no sprite trim, RGBA ground). Override it to undefined in an init script (`Object.defineProperty(Navigator.prototype,
  'deviceMemory', { get: () => undefined })`) with an iPhone context.
- **Soldiers' pictures are not a problem on phones (checked):** opened from a file (tools/sim), the baked sheets do not load,
  so every soldier frame is made in play and churns against `SPRITE_KEEP` (~860 remade in 32 s of a late 2 v 2). Served over
  http as a phone gets it (`python3 -m http.server`, same 12 min battle, iPhone, no deviceMemory): 29 pictures made in 32 s
  (houses, Construction Yard pieces), none of them soldiers; with HD on (`?hd=1`), 144 ejected pilots (`Ipilot*`, not a unit
  type, so never baked) and some village props. Measure memory over http, never from a file.

## Soviet Missile Battleship (friend/missile-battleship, #18)

Single player and online use the same rules. **The server must match** the released client for online play.
The Submarine Pen builds `mbship` for the Soviets once they have a Tech Center. OpenRA's Red Alert Cruiser
(CA) supplies the ship figures and its Missile Submarine (MSUB) supplies the SubMissile weapon and armour multipliers.

- Cost 2400, 800 HP, heavy armour, speed 26, turn 1.1, sight 7 cells. Radius 16, hull 50 by 16, tz 9.
- The hull turns to aim. Four missiles do 250 base damage each, 0.4 s apart, with a 12 s reload. Splash 26,
  spread 28. MSL deals 80% to infantry, 48% to light armour, 30% to heavy armour, 50% to buildings and 0% to air.
- Range 72 to 384 px (3 to 16 cells, capped at NAV_NEAR). A spotter can extend the ship's view of the target.
  Each launch needs live sight. On a direct order inside three cells the ship backs away on water.
  Sentinels can intercept the missiles like V2s. Water impacts throw spray. The ship has no air defence,
  submarine detection or depth charges.
- With two Submarines afloat and 2400 credits available, the Soviet computer can include one in its usual fleet
  on Normal or two on Hard. Easy builds none.

## Allied Aircraft Carrier (friend/aircraft-carrier, #19)

Single player and online use the same rules. For online battles **the server must match** the client.
The reference is the Aircraft Carrier and its plane in [OpenRA/ra2](https://github.com/OpenRA/ra2)
(rules and weapons). The cost here is $2,600, up from $2,000 in the mod.

- The Allied Naval Yard builds `cvship` with a Tech Center. Heavy armour, 800 HP, speed 35, turn 0.9,
  sight 7 cells, radius 18, hull 84 by 28 (60 by 20 at first; the owner asked for a bigger ship with more detail), tz 10. It has no guns, anti-air weapons, depth charges or detection.
- Three Carrier Jets (`cvjet`) launch about 0.6 seconds apart within 480 px (20 cells). Each has air armour,
  75 HP, speed 160, turn 2.4, sight 2 cells and radius 7. Three HE missiles per sortie deal 80 base damage
  each at 120 px range, 0.45 seconds apart. Jets attack ground and surface targets, even far inland.
  Units need live sight at launch and at each shot. Orders can also target remembered structures.
- The jets use the deck (world.js `CV_DECK`, `deckRun`, `deckStep`; the same spots are painted in models.js `carrierModel`).
  One is shot off the bow catapult, one off the waist one, and the third taxis from the stern to the waist one. Coming home
  each passes the ship, turns in astern and lands on the angled lane, 0.7 seconds apart, then taxis to its spot. The legs are
  measured from the hull, so they hold while the ship sails or turns. `u.apron` has one bit for each jet standing on the deck
  (`u.deck` counts the ready ones). A wave comes about 2 seconds later than when jets flew straight to the hull.
- Command the ship. Jets return when orders change or their target dies. They rearm in 12 seconds and the
  ship replaces losses from its spares, one every 12 seconds. If the ship sinks its airborne jets crash. Kills
  credit the carrier. Jets need no Airfield or unit slots. Saves and online snapshots include airborne jets.
- **A limited wing (owner, 2026-12-28).** `wing.stock` 8 jets in all: 3 on the deck and 5 spares (`u.spare`). Only jets shot down
  count. Out of spares an empty slot stays empty, and with no jets the ship neither attacks nor hunts. Within `RESTOCK_R` 5 cells of a
  Naval Yard (its own side's or an ally's), with no target and no jet in the air, it takes on one jet every `wing.restock` 8 seconds,
  free: about a minute from empty. The computer's carriers go back at two jets or fewer and stay until full.
- **Alongside the yard (2026-12-29).** Tapping the yard, or stopping within 5 cells of it short of jets, brings the ship to the nearest free side
  (world.js `dockShip`): it sails round the yard and any ship lying there (`roundYard`), turns parallel as it comes in sideways, and loads only
  once moored. A side needs open water for the hull (`berthAt`); the side new ships leave by is taken only when it is much nearer. With no side
  free, or on Hold Position or Stop, it restocks from where it lies. On its next order it slides clear first. `u.dock` holds the stage.
- Fighters parked at an Airfield take off against carrier jets within 20 cells of their base, as against any aircraft
  (world.js `scramble`).
- The computer (Normal and Hard) answers a carrier as it does other aircraft: seeing the ship, a jet of it, or being bombed by one means
  more anti-air sites, Rocket Soldiers and fighters. A carrier in view counts as 3 aircraft (ai.js `aiAirInView`); Easy does not adapt.
- With two other warships afloat and enough credits, the Allied computer can include one carrier on Normal
  or two on Hard in its usual fleet. Easy builds none. Carriers follow hunting escorts on guard.

## Ships: Naval Yard, Submarine Pen and naval units (contributor's change by JGFortanelli, branch `friend/naval-units`, not released; owner OK'd for both modes; the server must match)

- **Structures** (data.js `water: true`): Naval Yard (Allies, $1000) and Submarine Pen (Soviets, $800), 3 x 3, 1000 health, -30 power,
  need a Construction Yard and a Power Plant. `canPlace`: every cell open water (`G.terr` 4, not a bridge deck), within build reach of
  the base like any structure, and an exit cell that opens onto real water (`navExit`, `navOpens`: a flood of `NAV_OPEN` cells, so a
  pocket by the shore never traps ships). No slab decal; destroyed, splashes instead of rubble and crater. Both count as production
  (`PRODUCTION`, the win rule) and speed their queue when doubled (`BOOSTED`). Rally points work (`canRally`).
- **Ships** (`naval: true`, `cls: 'veh'`, queue `naval`, sidebar after the jets): Allies Transport `lst` $700, Gunboat $500, Destroyer
  $1000; Soviets Transport `lcu` $700, Submarine `sub` $950. OpenRA's cost, health, armour and speed at the game's scale.
- **Water movement:** `navCells()` (world.js, kept off G, rebuilt per battle: never saved or sent): open water cells (terr 4, and terr 5 that
  is not a ford: ships pass under bridges), water bodies and their sizes, and for every cell the distance to the nearest water (`near`, up to
  `NAV_NEAR` 16) and its body. `freeCell` turns to `navFree` while `MOVER` is a ship, so `findPath`, `tryMove`, `los` and `nearestFreeCell`
  all keep ships on water; a ship sent inland goes to the nearest water. Ships and land units never shove each other (`separate`).
- **No structures on bridge decks or fords** (a bug found recording a Transport landing a Mobile Outpost on Twin Lakes, branch
  `friend/naval-balance`, a fix, both modes, the server must match): `deploySpot` and `canPlace` (land structures) refuse cells with
  `G.terr` 5. Before, a Mobile Outpost unpacked onto a bridge deck from 59 of 60 deck cells tried; now it picks clear ground beside
  the bridge within 3 cells (21 of 60), else "Cannot deploy here".
- **Ships keep apart by their hulls** (contributor's bug report "all naval units are colliding", branch `friend/naval-balance`, a fix,
  both modes, the server must match): `separate` no longer pushes ship on ship by the round `r`; `shipSeparate` treats each hull as a
  capsule along `u.face` (its `size.len`, `size.wid` plus `SHIP_GAP` 6: 12 px between hulls; 2.5 still looked like a pile on screen, decks drawn over the ship behind) and pushes every overlapping pair of ships apart, either
  side, along the line between the nearest points (hull lines that cross: centre to centre), at most 4 px a tick, the moving one
  giving way less. Measured (eight ships of three kinds, headless): two groups crossing overlapped up to 13 px in 48 to 514 of
  1350 ticks before, 0 to 2 px in 0 to 5 ticks after.
- **Reach** (`shipReach`, `shipCanHit`): a ship only takes targets within its weapon's range of water in its own body (`acquire`), drops an
  unreachable ordered target ("Target out of reach"), and hunts (`shipHuntStep`: the nearest reachable known structure or seen unit, enemy
  ships first; nothing known: out over unexplored water). Ships are left out of the land army code (waves, base defence, ally help, wall
  breaching, the stuck watch, Service Depots).
- **Weapons:** Gunboat deck gun (AP) and Destroyer missiles (HE, 2-round burst, 216 px, also hit aircraft); both carry depth charges
  (`wh: 'DC'`, `subOnly`). Submarine torpedoes (`wh: 'TORP'`, `naval`: only ships and structures in the water, 216 px). New projectiles
  `torpedo` (bubble trail) and `depth`; hits on the water make spray, never scorch (`impact`). Sounds `torpedo`, `depth` (audio.js, synthesized).
- **Submarines:** hidden like the Pillbox (`camoHidden` now covers units with `sub`): not drawn, picked, targeted or sent online to the
  other side (netcore sends one last snapshot with `exposed: false` as it dives). Exposed `SUB_REVEAL` (3 s) after firing or being hit, or
  while an enemy ship with `detect` (Gunboat, Destroyer) or an enemy Naval Yard / Submarine Pen is within `SUB_DETECT` (4 cells)
  (`updateSub`). Submerged, only depth charges hit it (`canHit`). Your own submerged Submarine is drawn faint.
- **Transports** (`ferry`, carry 5): take any ground unit, vehicles too (`canFerry`). Selected units + tap your Transport: they walk to the
  shore by it and board (within `FERRY_BOARD_R`, or settled within 4.5 cells); a Transport out of their reach comes in to them. UNLOAD HERE
  puts them on land within `FERRY_SHORE` (3) cells, refused out at sea ("Move the Transport to the shore"). Sunk with units aboard: all lost.
- **UNLOAD AT** (owner's request, 2026-12-02, not released): a selection-bar button beside UNLOAD HERE for loaded Transports; the next
  tap on the map (ui.js `aimDrop`) calls world.js `commandUnloadAt` (netcore `COMMANDS`, so it works online; the server must match):
  each Transport gets its own water cell against the shore, in its own water, within `FERRY_DROP_R` (10) cells of the tap and 2 cells
  from the others, and a move order with `drop` set; arriving turns it into `commandUnload`. No beach in reach: "No beach there".
  Any other order cancels it. Tested in `tools/sim/naval.js` (`unloadAt*`).
- **Loading and landing look like it (looks, and a little timing):** a Transport comes right in to the beach (the computer's to water
  against it: ai.js `beachSpot`) and turns its bow ramp to the land (`ferryTurn`) while troops come aboard or before it unloads.
  Troops walk to the ramp (`bowRamp`) and board within `FERRY_BOARD_R` (1.2 cells) of it, or settled within 4.5 cells (a crowd),
  never while it is still moving; each is drawn walking up the ramp and fading into the hold (the `board` effect, art.js
  drawBoarding). Unloading, one every 0.55 s, each comes down the ramp and walks ashore at a walk (`u.outD`, drawn like a vehicle out
  of the War Factory door: art.js drawUnit, emergePos).
- **WebGL depth:** a picture is tested against the ground at its base plus a margin (10 for units); a ship reaches up to its length
  toward the camera from its middle, so ships get `10 + size.len` (ui.js draw, also for ships under bridges), or the water cut off
  their near end (a contributor saw it on Transports pointing at the camera).
- **Death:** a ship sinks (`shipSinks`, the `sink` effect in art.js: the hull settles and fades), no wreck, crater or crew.
- **Looks:** models.js `gunboatModel`, `destroyerModel`, `subModel`, `lstModel`, `lcuModel`, `shipTurret` (turret `size.fwd` ahead of the
  middle, `muzzle` follows), `shipWhole` (cameos, sinking); `navyard` and `subpen` in `STRUCTURES`; a foam wake while moving (`shipWake`);
  cameos on a water background. Not baked: models.js changed, so `bake-sprites.js --check` (and `--hd`) report stale until the owner rebakes
  at release; until then ships and the yards are rendered live.
- **Raised bridges on piers (looks only, every map with bridges):** the ground keeps only each bridge's shadow on the water and its
  abutments (art.js `bridgeGround`); the deck is drawn every frame above the water (`drawBridges`): it climbs off each abutment over
  `BRIDGE_RAMP` (52 px, at most 35% of the bridge) and stands `bridgeTop(L)` (9 to 16 view px, longer higher) over the middle; a jetty
  (Heron Fen: one end out over the water) climbs only off its land end and stays level to the other. A bridge runs bank to bank:
  world.js genLayoutMap takes its direction from where the water lies beside its run of cells (water west and east: north-south),
  its shape only when the water does not say (Berlin's wide crossings had been laid along the river, the hump water to water),
  on concrete piers (slabs a little wider than the deck, so they show under its edge, foam at the waterline) or timber bents (two
  rows of three piles, cross braces), with a `BRIDGE_EDGE` (3 px) edge. **Piers block ships** (contributor's ask: "take the path of
  an opening"; ships only, both modes, the server must match): world.js `bridgePiers` spreads them evenly `PIER_GAP` cells apart
  (concrete 5, timber 4: openings of 4 and 3 cells) over water, clear of the abutments; `pierCells` (the cells across the deck at
  each) are left out of `navCells`, so ships route through the openings; drawBridges draws them at the same places. Land units
  crossing are not affected. Tested in naval.js (`underBridge`: a Destroyer crosses, never in a pier cell). The top is cut in `BRIDGE_SLICE` slices, each lifted
  to its height, overlapping and drawn lowest first (no seams on the ramps). Ground-plane drawing like a destroyed span's ruin, so
  both renderers draw it; nothing over a span that is down. ui.js draw: the ground, its moving water (cliffItems), ships under a
  bridge (`decksOver`: a deck cell within the ship's length plus the deck's rise), then `drawBridges`, then the sorted list: land units
  on a deck are lifted to its height (`deckLift`, look.js `standLift`; ships pass `wet` and stay on the water), and so are effects
  there. The rules do not change. **Baked grounds:** rebaked on `friend/naval-and-maps` (with Berlin and Rivergate City; 35 sheets
  changed, those with bridges); `bridgeGround` and `bridgeTop` are in tools/bake-ground.js's hash. `friend/naval-units` on its own is
  not rebaked (its `--check` reports stale).
- **Computer** (ai.js, every difficulty): `aiNaval` (once, `team.naval`, plain data): the nearest open water of `NAVAL_BODY` (300) cells within
  `NAVAL_REACH` (32) cells of its start with an enemy start within `NAVAL_FOE` (14) cells of it. With one, after a War Factory and two
  refineries it builds its yard (`aiNavalNext`, `aiWaterSpot`); out of reach, up to `NAVAL_CREEP` (4) Power Plants go up toward the water
  first (`aiCreepSpot`). `aiFleet`: 2 / 4 / 6 warships by difficulty (more against an enemy fleet), Gunboats and Destroyers or Submarines;
  they wait by the yard until `NAVAL_SAIL` (3) are ready, then hunt; badly hurt ones go back. No computer Transports yet. On maps where
  its water reaches no enemy (Lakeside's starts, for example) it builds no yard.
- **Owner's balance notes of 2026-11-30** (after a 1 v 1; both modes, branch `friend/naval-balance`, not released; the server must match):
  Transports carry 8 (was 5); the Destroyer's missiles reach 288 px, 12 cells (was 216), and it sees 10 cells (was 7), so it spots and
  shoots down aircraft on its own out to 240 px and to 288 with another unit spotting. naval.js boards 10 and expects 8 aboard.
- **Online:** orders reuse `commandBoard` and `commandUnload` (netcore COMMANDS); `detT` and `spotted` are not sent. The game server must
  run this version for online play.
- **Old saves:** a save without the naval queue gets one (`activeItem`).
- Test: `node tools/sim/naval.js <repo> [map] [minutes]` (PASS on Twin Lakes, A Bridge Too Far and Lakeside); `apc.js` and a 20-minute
  computer 1 v 1 on A Bridge Too Far (`teams.js`) still run clean.

## The raider's Outposts across the sea (contributor's change, branch `friend/ai-island-outposts`, not released; Normal and Hard, both modes; the server must match)

Owner's pick, 2026-11-30, passed on by the contributor: "I think the raider personality would be a good fit". Mode: both.

- **Why:** on Twin Isles every ore field across the strait is nearer the enemy's start, so the usual Outpost rule
  (`aiRemoteField`: fields nearer home than the foe) never sends one over. Only the raider (`AI_STYLES` `isle: true`) now does.
- **When** (`aiIsleRun`, called from `aiFleet` with the ferries, only when cut off by sea: `team.naval.isle`): from
  `ISLE_FROM` (420 s), with a War Factory and a Transport, over the Outpost's cost plus 1000 credits, not defending, no Mobile Outpost
  out or queued, and fewer than `ISLE_MAX` (1) of its Outposts on another island. Looked for at most every 30 s. A failed run
  (Outpost or Transport lost, could not board, no way there in `ISLE_SAIL_MAX` s) waits `ISLE_RETRY` (300 s).
- **Where** (`aiIsleField`): an ore field on another island with 800+ ore, `ISLE_CLEAR` (14) cells plus its radius from the enemy
  buildings it knows of, out of reach of known guns (plus 6 cells), not by its own refineries or Outposts, and with a beach on that
  island its ships' water reaches. Rich, close to that beach and far from the enemy's start score best.
- **The run** (`team.naval.run`, plain data, saved): `buy` (a Mobile Outpost is queued; the ordinary Outpost rule waits meanwhile,
  `isleBuy`), `ship` (it waits for an empty Transport in the convoy's loading state), `board` (the Transport leaves the convoy,
  `ferry.run`, and goes to the convoy's loading beach; the Outpost and up to `isleEscort` (the Transport's carry less one: 7 with the 8-slot Transports of `friend/naval-balance`, was 3) idle units climb in, rocket soldiers
  and grenadiers first (the raider's `lift.prefer`), the escorts getting `ISLE_BOARD_WAIT` (45) s), `sail`, `drop` (they come ashore
  guarding, `unloadAi = 'guard'` read by world.js `updateUnload`; the escorts go to the field to guard it) and `land` (the Outpost
  drives to the field's near edge, from the side it landed on, `u.isle` in `aiDriveFob`, and deploys). Its refineries and gun follow
  as at any Outpost. The Transport then rejoins the convoy. The scout boat (`aiScout`) never takes a Transport on a run.
- **Gather, then board** (contributor's ask, branch `friend/naval-balance`, both modes; needs the owner's OK): at the beach the Outpost
  and its escorts (`R.crewList`) stand guard by the ship's shore cell (`R.gx`, `R.gy`), unstaged so the waves leave them be, and able
  to shoot. All within `ISLE_GATHER_R` (3.5) cells (or `ISLE_BOARD_WAIT` passed, the Outpost there): they board together, `ISLE_LOAD_MAX`
  (15) s to get in. A seen enemy with a weapon within `ISLE_THREAT` (9) cells of the ship or the spot (`isleThreat`) stops the boarding,
  and anyone aboard is unloaded (`unloadAi = 'guard'`) to fight; it carries on once the beach is clear. No Outpost aboard after
  4 x `ISLE_BOARD_WAIT` at the beach: the run fails (the usual `ISLE_RETRY` wait). Test: `isle-outpost.js <repo> 30 hard 7 ambush`
  (three Heavy Tanks at the beach as they climb in: all out again in 4 s, no sailing with them there; that run was called off
  in the fight and the next one set the Outpost up).
- **Test:** `tools/sim/isle-outpost.js` (a raider against a turtle on Twin Isles). 5 of 5 seeds (Normal 2, 4, 11; Hard 3, 9) set up
  the Outpost and a refinery on the enemy island, 10 to 15 minutes in. The turtle never tries. A turtle that finds the Outpost
  can still destroy it.

## Map "Twin Isles", a naval map (contributor's change by JGFortanelli, branch `friend/naval-and-maps`, not released; the server must match)

- **Layout** (`tools/make-isles-map.py`, 144 cells, 2 v 2 or 1 v 1): two islands, west and east, across a strait (about 12 cells at
  its narrowest, in the middle), open sea all round, no bridges or fords: the only ways to the enemy are by sea and by air. One
  quarter worked out and mirrored both ways (the four starts alike): each base near its island's outer coast (so it has water for a
  Naval Yard or Submarine Pen), ore by it and in the island's middle, a gem field on the strait's shore. Ground baked
  (`grounds/isles`), preview `maps/isles.png`, both in sw.js.
- **Scouting** (contributor's pick: "scout by sea, land, and air"; nothing is revealed at the start, for anyone): the computer's
  aiScout, once its first-wave time is up, sends the Spy Plane (with an Airfield) or a helicopter as on every map; a walking scout
  only where it can walk (`aiLandmass`); otherwise an idle warship or an empty Transport (`ferry.scout`) sails to the coast nearest
  the spot; and it asks for a scouting party (`team.scoutParty`): its Transports take `SCOUT_PARTY` (3) of the fastest waiting units
  over without waiting for a full load. A computer unit on another island with nothing known to attack (world.js nothingKnown)
  explores it: the start positions there it has not seen, then unseen ground, hunting again every 12 s (`rehunt`). Tested (headless
  1 v 1s): bases found at 9:52 to 15:10 by APCs, Transports along the coast, Hinds and an Attack Helicopter, then full convoys.
- **The computer across the sea** (ai.js, every difficulty): `aiNaval` works out `isle` (no foe's start on its own landmass,
  `aiLandmass`) and then accepts water that reaches the foe's island within `NAVAL_ISLE` (40) cells. `aiFleet` builds Transports first
  (`FERRY_WANT`: Easy 1, Normal 2, Hard 3). `aiStrait` finds the shortest crossing once (two floods over the water from each shore):
  `up` by its own shore, `down` by the foe's. `aiFerry`: each Transport waits at `up` while launched units still on its island, and
  (from 0.75 of its first-wave time, once it has found an enemy base) its waiting army, are sent aboard. They cross together as a convoy (contributor's pick: "wait for
  a full load and cross together"): when every Transport loading is full, or, if the army is too small, once all are at `up` and
  `FERRY_WAIT` (90) s have passed since the first was full, with `FERRY_MIN` (3) aboard each (`team.naval.fullT`). Each lands at its own
  spot along the far beach (3 cells apart; in to `down` if its spot is too far from land), they hunt on, and the Transports come back. world.js stuckWatch leaves such a side's hunting and boarding
  units be (they wait on the beach for a ride).
- Tested headless (computer against computer): a Normal 1 v 1 for 22 minutes (one side landed up to 12 units at once and destroyed 6
  structures; the other lost its Transports to the first side's warships), and a Hard 2 v 2 (all four built yards and Transports by
  minute 9; two had landed 12 and 9 units).

- **Copper Bluffs graphics** (contributor's change by JGFortanelli, branch `friend/twin-isles-revamp`, looks only): `MAPS.isles`
  carries Copper Bluffs' look flags (`cliffTex`, `cliffV5`, `shoreV6`, `v6Art`, `vegV7`, `vegArt`, `groundV8`, `groundV8Art`,
  `rockV9`, `resV10`, `smoothGrass`, `fields`), so art.js `tpackMap('isles')` is true. Not `flat`, `outcrops`, `oreFull` or
  `pads`: those change the ground or the ore. Layout, heights, ore, gems and blocked cells hash the same as before (headless, 1 v 1
  and 2 v 2). Ground and crags rebaked over http (`BASE=<url> ONLY=isles`, then bake-etc); no HD ground bake (painted live, as before).
  The baked ground was compared with `?lookoff=bake` (live paint) in four views: mean pixel difference under 2.5 of 255.
  Two baker fixes made that possible: bake-ground.js passes `mapExtra(id)` to groundPainter as play does, and bake-cliffs.js
  records the crags' key `groundKey(G, true)` as look.js cliffBakeStart compares it (both no-ops off the terrain pack).
  Its tracks are terrain cells, not MAPS `roads` lines, so they draw as worn patches rather than Bluffs' smooth ruts (adding
  `roads` would fill `G.road`, which placement and lamps read).
- **map-check.js** treats it as an island map: the starts' islands share one navigable sea, so routes, gaps, pockets and ore are
  checked within each island holding a start. Twin Isles passes; every other map's output is unchanged.

## A big navy on Hard, Twin Isles (contributor's change by JGFortanelli, branch `friend/isles-hard-navy`, released 2026.12.04.2; single player skirmish; the owner's OK: update both builds, 2026-12-04)

- **Single player only (merged 2026-12-04, release 2026.12.04.2):** `bigNavy` also needs at most one human side, so an online
  team battle on Twin Isles (a computer in an open seat, or taking over from someone who left) keeps the usual navy.

- Only when the map is Twin Isles (`G.mapId === 'isles'`), the computer is on Hard and it is cut off by sea (`team.naval.isle`):
  `bigNavy(team)` in ai.js. Every other map and difficulty is unchanged.
- **Two yards** (`BIG_NAVY_YARDS`): once the first Naval Yard or Submarine Pen stands, a second goes up (doubled yards build faster, `BOOSTED`).
- **A fleet of `BIG_NAVY_WANT` 14 warships** (plus up to 3 more against enemy ships), not held back by the land army's cap; Allies pick
  Destroyers 75% of the time. Transports still come first (the queue must be empty for a warship, as before).
- **Sails `BIG_NAVY_SAIL` 6 at a time** (3 when enemy ships are seen) instead of 3 (or 1).
- Measured headless (computer v computer, Hard, Twin Isles, 20 to 25 min): before, at most 7 warships and one yard; after, two yards
  each and peaks of 9 to 15 warships. `isle-outpost.js` still passes.
- **Bigger waves across:** `BIG_FERRY` 5 Transports (Hard was 3), and a convoy that is not full waits `BIG_FERRY_WAIT` 150 s (was 90)
  with at least `BIG_FERRY_MIN` 6 aboard each (was 3). Measured: up to 40 units aboard one convoy (5 full Transports).
- **Outposts dig in and build ships:** every Outpost wants `BIG_OUTPOST_GUNS` 4 guns (Hard was 2), counted on top of the base's own
  gun cap; and once the home yard stands, each Outpost with no yard within `BIG_OUTPOST_YARD_R` 16 cells gets one in the water in
  reach of the buildings there (`aiOutpostYard`; `team.naval.yardAt` tells `aiFindSpot` where it goes). Yards by Outposts do not
  count toward the two at home. Measured (raider v turtle, 15 min): Outposts with 4 to 5 guns, yards beside those by the sea.

## Dynamic fog of war (2026-12-21, owner's item 17, both modes, released in 2026.12.22)

- Owner: "Dynamic StarCraft-style fog of war": three visibility states, explored areas dimmed (begin about 40%), a smooth fade of
  about 0.5 s, last-known enemy buildings and ore, recon gives live sight for a while, radar and the computer under the same rules.
  Owner's picks (2026-12-21): **single player and online both; no Classic option** (one rule set).
- **States per cell, per alliance:** unexplored (`G.fog[side]` 0, black); explored out of live sight (dimmed `FOG_DIM` 0.4; enemy
  structures as last seen, ore as last seen, no enemy units, shots or effects); in live sight (`liveSight(side)`, worked out every
  0.25 s, the same function the spotters already used).
- **Memory** (world.js `fogRemember`, with the shroud timer every 0.25 s; host only): `G.mem[ally][id]` is a shallow copy of each
  enemy structure taken while it is in live sight (and not camouflaged). A structure put up out of sight is not in it (unknown); one
  destroyed out of sight stays until its ground is in live sight again; `G.oreMem[ally]` keeps ore and gems as last seen. Both are
  plain data, so saves keep them. Ground uncovered with no one looking (a whole-map reveal, a test scene that fills `G.fog`, a save
  from before, which has no memory) is learnt once as it is then: `G.memFog[ally]` keeps the explored ground of the last look, and
  cells new since are read whether or not they are in sight. A structure built later on ground already explored stays unknown. A
  camouflaged structure that closes again is forgotten wherever it is (online the same: its last snapshot, `exposed: false`, goes
  out wherever it stands, as a Submarine's does).
- **One rule everywhere:** `knownTo` (memory, or in sight now) for structures; `sideSees` and `inViewOf` (live sight) for units;
  so the computer (ai.js: its unit awareness moved from `G.fog` to `inViewOf`), online orders (`fairTarget`), Smart Area Attack and
  the snapshots agree. Attack orders on a remembered structure still go while it stands.
- **Reconnaissance:** Radar Sweep was already live sight for its 5 s; the Spy Plane's circle now also gives `SPY_SIGHT_T` 5 s of
  live sight; a side shot at from outside its live sight gets a `GLIMPSE_T` 2 s glimpse (radius `SHOT_REVEAL`) of the shooter (once
  per shooter per 2 s). All are entries in `G.sweeps` (world.js `glimpse`).
- **Online** (netcore `snapshot`): units, shots, effects, sounds and ore go only where the player has live sight. An enemy unit
  leaving it is taken off the player's copy (`r`) and sent whole again when seen; an enemy structure out of sight gets no news (the
  copy is the player's last-known picture) and its removal is sent only once its ground is in sight. `s.sw` carries the player's
  reconnaissance (G.sweeps) so their copy can dim the fog the same way. The guest's copy itself needs no memory: a copy
  started afresh (a reconnect or a resync) is sent the side's remembered structures from `G.mem` as remembered (their health then,
  destroyed ones too), not as they are now. Marks on the
  ground (what a death leaves: wrecks, bodies, scorch and craters) are still relayed on uncovered ground, as before: each goes once,
  so one made out of sight must still reach the copy (it shows under the dim fog, as in single player).
- **Drawing** (ui.js): `fogCur` holds each cell's drawn darkness and moves to its aim (255 / FOG_DIM / 0) over `FOG_FADE` 0.5 s
  (straight there for a new battle, map view or watching); the shroud picture is the same one-pixel-per-cell canvas, uploaded when
  it changes. `fogGhosts()` draws remembered structures out of sight (also on the radar), `fogOre()` the remembered ore; enemy
  units, shots and effects are drawn in live sight only (the player's own markers anywhere: `FX_ANYWHERE`). A tap on a remembered
  structure still standing picks the structure (so attack orders work); one since destroyed is not picked.
- **Measured at R1 (headless, AI against AI, seeds 9, 21, 33, 30 minutes, against the unchanged candidate):** both computers still find
  and fight each other; kills 518 / 459 / 484 (candidate 329 / 529 / 506); structures destroyed 24 / 24 / 18 (candidate 1 / 6 / 7).
  The computer reaches bases more often under the fog: a balance effect for the owner to judge.
- **R2 (2026-12-21, owner's Phase 2.14 B1-B12, same branch):**
  - **Memory as data:** `fogCopy`/`fogClone` make each record a deep copy of its own (nested objects and arrays copied, no entity
    references), refreshed in place while in sight and marked `alive = false` and dropped when found gone (`fogForget`), so an
    order holding a record learns it. Houses are remembered like structures; walls and gates in `G.wallMem[ally]` (`{w, t, h}`),
    ore in `G.oreMem`. Sold, captured, destroyed or rebuilt out of sight: as last seen until looked at.
  - **Orders and fire:** an attack (or engineer) order on a remembered structure is the same whether it still stands or not
    (`fogResolve`): the units drive to where it was seen; nothing fires at a structure out of live sight (`fogBlocks`: `shoot`,
    `acquire`, `engage`); in sight the record gives way to the structure, or the order ends if it is gone. Online the guest may
    order onto a remembered record (`memEnt` in the netcore validators). The pathfinder still steers on the true ground (a
    footprint free again can bend a path by a pixel when the units are within about 12 cells: tools/sim/fog-r2.js reports it).
  - **The computer** plans from `knownStructures(team)` (memory, or live and visible), counts enemy aircraft and ships as seen in
    the last 120 s (`aiSeenCount`), and reads enemy units through `sideSees`; it may go and look at a remembered spot.
  - **Glimpses** per watching alliance (`src.glimA[ally]`): one shooter firing on two alliances gives each its own.
  - **Online, what a guest is told:** marks on the ground (scorch, craters, dug ones too, rubble, wrecks, aftermath) wait per
    player in `P.markWait` (newest `MARK_WAIT` 4000) until their spot is in live sight, then go once; shots and sounds of a fight
    out of sight never; walls, houses and ore as last seen (a reconnect too); a camouflaged structure closing again goes by id
    alone (`r`). Spectators, replay recorders and a beaten player watching get everything. Single player the same (`G.markWait`,
    art.js `MARK_FNS`; aftermath items carry `a.sa`, a bit per alliance that has seen them, `1 << (ally & 31)`).
  - **Drawing:** every change of level takes `FOG_FADE` 0.5 s whatever its size, a reversal turns from the value drawn now
    (`fogVal`/`fogAim`/`fogRate`); the guest draws its own live sight (`fogLive` uses `liveSight(G.me)` on a guest's copy too)
    while what is shown stays the host's decision. A remembered structure selected reads **LAST SEEN** first in its name (also on a
    guest's copy: an enemy structure out of its live sight, ui.js `lastSeen`); hulks and falling things in live sight only.
  - **Private phone preview:** `python3 scripts/build-single-file.py <out> --offline` (RH_BUILD.offline: no online play, no match
    reports, a Content-Security-Policy keeping the page on its own address; the web fonts are not loaded).
  - **Known limits:** bridges (`G.spans`) are still relayed to everyone; a co-op battle's kept marks go back on reconnect whole; a
    dug crater's height change applies at once in single player (the mark waits, the ground does not); replays record the
    spectator's view.
- Tests: `tools/sim/fog-dynamic.js`, `tools/sim/fog-r2.js` (R2, 30 checks), `tools/sim/fog-r2-ui.js` (browser, host and guest
  pages through the game server), `tools/sim/fog-fairness.js` (case 9: no marks from a fight out of sight),
  `tools/sim/fog-r2-perf.js` (cost apart from drawing), `tools/sim/fog-ai-study.js` (paired computer battles). Evidence is private.
- **R3 (Phase 2.15, private, `rc/fog`; the "Known limits" above are fixed except where said):**
  - **Routes on knowledge (`FOG_PLAN`, a `let` so tests can compare):** `G.obsMem[ally]` (a byte per cell: 1 ground blocked, 2 a
    structure) is the ground as the alliance last saw it, kept in `fogRemember`; `findPath`, `pathField` (with a team), the corner
    check in `followPath`, `laneOffsetPath` and the AI's approach spots plan on it through `PLAN`/`planOf`/`planFree` (the path
    cache key carries the alliance). Movement and collision stay on the true ground. A cell found blocked that the plan thought
    open re-routes the alliance's units whose remaining route crosses it (`planDiscover`, at most once per unit per
    `PLAN_REROUTE_T` 1.5 s, `u.planRT`); a way found open re-routes nobody. Alternatives weighed in the R3 report (truth,
    humans only, blind planning, a full rewrite). An older save starts `obsMem` from the ground as it is (once).
  - **Firing on what the side sees (`FOG_SIGHTED`):** an enemy unit out of the side's live sight is never picked or kept as a
    target (acquire, engage, defences, garrisons, crewed posts, aircraft); one ordered at sends the units to where it was last seen
    (`order.seen`, `fogLoseUnit`) to guard there. Shots in flight, splash, Attack Ground and the General's powers stay physical.
    Units whose reach exceeds their sight (rifle, rocket soldier, destroyer...) now need a spotter: a decision for the owner.
  - **Bridges per side:** `G.spanMem[ally]`, `spanKnown`/`spanView`/`terrView` (minimap, drawing, health bar, snapshots, the
    "Bridge destroyed" line and re-routing only for those who know).
  - **Crater heights:** the drawn ground (`hgtAt(x, y, 'view')`, `G.digView`) changes once seen (`G.digWait`, `digFlush`).
  - **Online:** an opponent's credits, power, queues, settings and statistics are not sent; the debrief log's opponent columns,
    events and fallen only once the battle is over (allies and spectators get all); kept co-op marks carry alliance bits and wait
    per seat on continue and reconnect (`markWait` kept across a resync); ore only on explored ground (before: every cell in the
    first snapshot and each resync, 0.3 to 2 MB).
  - **Known limits:** a blind kill (Attack Ground, splash) still promotes the shooter and counts in its statistics (confirmation of
    a hidden kill: owner's decision); shared random numbers mean hidden events can shift visible ones by a pixel (not knowledge).
  - Tests: `tools/sim/fog-r3.js` (paired worlds per path, AI production with unseen forces), `tools/sim/fog-r3-oldsave.js` (saves
    from before the fog and from R2), `fog-r2-ui.js` (now also a real drop and rejoin, LAST SEEN on the name line and its removal),
    `fog-r3-perf.js`, `fog-r3-render.js`, `fog-ai-study2.js` (prepared, not run), `offline-preview-check.js`.
- **R4 (Phase 2.16, private, `rc/fog`; FOG_PLAN and FOG_SIGHTED kept, Astra's direction):**
  - **More decisions on the side's knowledge:** `withPlan(team, f)` runs `f` with the side's plan; `walkDistances(start, team)`
    (a harvester's field in `pickField`, the AI's evacuation, expansion, forward and engineer spots), the AI pincer's fallback
    spots (`aiPincerStart`) and the approach candidates (`aiApproachSpots`). Left on the true ground on purpose (each a physical
    placement next to the unit or one's own structures): a crew bailing out, survivors, pilots, a truck docking, unloading, a
    factory's exit, rally spots, a ferry's beach (`shoreCell`), the AI's yard-side start cells.
  - **The placing preview (`canPlace(..., known)`):** the build zone (6 cells past one's own structures) reaches past what most
    structures see, so the preview no longer turns red over an enemy unit out of sight, an enemy structure the side does not know
    of or an enemy wall it has not seen; placing there fails with "Cannot build there" (`placeStructure`'s true check). The
    computer still places on the true ground (its rare failed spot would cost it a build).
  - **Silent credit (`killSeen`, `e.quietKill`):** a kill its side did not see (the spot out of the killer side's live sight, or
    camouflaged) pays everything as before (bounty, kills, rank, squad rank, General XP and rank, statistics) with nothing on screen:
    no cash text, no promotion ring or line, no squad line, no General rank line (`promote(u, quiet)`, `squadKill(.., quiet)`,
    `genXp(.., quiet)`, rank.js Salvage text); the unit card leaves it out of the confirmed kills and the rank bar (`u.hk`,
    `u.hkw`). Still visible: the unit's rank badge, the General rank and points to spend (alternatives in the R4 report: defer
    the credit until the wreck is seen, or bank it unusable until then).
  - **An enemy's low power as last seen (`lowSeen(team, viewer)`, `G.lowMem`):** updated only while one of its structures is in
    the viewer's live sight; used for its structures' look (radar dish, plant lights, steam) and in what netcore sends an opponent.
  - **Tests:** `tools/sim/fog-r4.js` (paired worlds stepped together at 1/30 s, unrounded positions, orders, slots, destinations,
    waypoints, targets and route requests compared every tick until the change is first seen; formations of 4 to 96; bridge and
    helicopter completion with arrival at each unit's own formation place; a truck's field; silent credit; the 12 s after a
    camouflaged Pillbox falls; the placing preview). **A harness defect fixed:** `server/headless.js` gives every world the host's
    `Math`, so paired worlds in one process shared one `Math.random`; each now takes `Math = Object.create(Math)` first (fog-r2,
    fog-r3, fog-r4). R3's paired search counts were inflated by it (six-unit scene: 39 searches then, 6 now).
  - **Random numbers:** gameplay and looks share `Math.random`, so a structure's fall out of sight (dust, debris, the collapse)
    moves later random choices of every unit (a scouting spot, a push apart). Not knowledge (fog-r4 shows the guest's copy
    byte-identical once those draws are on a stream of their own, in the test only). Separating the streams in the game breaks no
    save or replay (replays are snapshots, saves hold no generator) but changes every seeded test's numbers (their expected
    battles would need checking again, not rewriting): not done, for the owner to decide.

## Fog of war over raised ground: no grid lines (2026-11-29, looks only, both modes)

- **Seen (owner):** thin dark diagonal lines in a diamond grid near the edge of the explored ground. On maps with raised
  ground the fog is drawn in HILL_CH (32) world-pixel chunks with the ground's warp (look.js hillWarp), each widened by
  HILL_LAP (0.7) on every side so no crack opens between chunks whose fitted planes differ. The fog is part see-through
  at its soft edge, so every overlap was darkened twice: a line along every chunk edge, turned into diamonds by the view.
- **Measured (Twin Bridges):** 72% of chunks are flat; between flat chunks at one level the planes meet exactly (mismatch
  0), where the overlap only did harm. On slopes the mismatch is up to 5.9 view px (mean 0.15).
- **Fix:** look.js `hillLaps` gives each edge of a chunk HILL_LAP only where the neighbour's plane does not meet this one's
  (more than 0.05 px apart); ui.js draws the fog with those per-edge overlaps. Fog softness, warp and visibility unchanged.

## Ore Trucks only use a refinery they can drive to (contributor's fix by JGFortanelli, branch `friend/ore-trucks-island`, both modes; the server must match)

On Twin Isles a truck took the nearest refinery as the crow flies, which could be on the other island, and drove to the shore
facing it and stayed there. world.js `landOf` labels each piece of land (ground joined by bridges and fords; open water 0), worked
out again when a bridge span falls or is rebuilt and kept off G; `landAt` reads it (land next to a water cell, for a truck or
dock against the shore). `nearestRefinery(u)`: the nearest of its own refineries whose dock is on the truck's own piece of land,
used where a truck heads home to unload (`updateHarvester` 'return') and where it picks a field (`pickField`). With none it can
reach, it waits where it is and the player is told "Ore Truck cannot reach a refinery" (every 30 s at most). A span down splits
the banks; rebuilt, trucks cross again. Test: `node tools/sim/ore-islands.js <repo>` (Twin Isles and Rivergate City).

## Skirmish lobby and loading in the lobby (2026-11-30, not released, both modes; the server must match)

Owner (screenshots of Red Alert 2's skirmish and online host screens): "When you press skirmish it should take you to a lobby
like in multiplayer and there is where all the loading is done ... it shows a progress bar under your name." Picks: the normal
game; the bar covers everything (downloads, then the battle loading; no Loading card); online battles wait for everyone;
side and difficulty per place, plus team (colours and starts stay automatic).

- **Skirmish lobby** (maps.js `MapSelect`, `#maps.rl`, CSS "Skirmish lobby" in `style.css`): replaces the map screen and its
  1 v 1 / 2 v 2 / 3 v 3 tabs. Six rows (Players, Side, Color, Team), as many open as the map takes (`teamMax` x 2, at most 6):
  you first (your name and the bar), then each place Closed / Easy / Normal / Hard Computer and Team 1
  or 2. Only your side is picked (Allies or Soviets; no Random, owner 2026-11-30: "i want the ai to always start on the opposite
  side"): computers on your team play your faction, Team 2 the other (`factionOf`). Colour shows what newWorld will give. Start is refused (with a line why) unless Team 2 has someone and
  neither team is larger than the map takes. Quick setup buttons (`[data-mode]`, kept for tests) fill a 1 v 1, 2 v 2 or 3 v 3;
  the map cards (`[data-map]`) sit below the rows (Choose Map scrolls there); the right column has the map's picture, its name
  and Start Game (`[data-map-go]`), Choose Map, Explore Map, Watch AI vs AI (owner) and Back. Places are kept in
  localStorage `rh-lobby`.
- **Per-side difficulty:** newWorld's `sides[i].diff` becomes `team.diffKey`; world.js `diffOf(team)` / `diffKeyOf(team)`
  (falling back to `G.diff`) replace `G.diff` / `G.diffKey` wherever a side is known (starting money, income, build speed,
  the AI's settings, `aiOf`'s cache key, garrison, walls, ferries, trucks). Old saves have no `diffKey`: the battle's.
  The match report and save use the first enemy computer's difficulty (`diffKey` in ui.js).
- **Loading in the lobby:** `BattleBoot.hook` (maps.js). While it is set, ui.js `loading` sends its bar (0..1) to
  `hook.progress` instead of the Loading card, and calls `hook.done()` when the battle is ready. Opening the lobby starts the
  downloads (net.js `Preload`, now with several `onStep` listeners and `stop()`; a Random side fetches both factions); the bar
  under your name says Downloading n% / Ready. Start builds the battle behind the lobby (menu hidden, battle held by `loading`),
  the bar says Loading n%, and the lobby closes when it is done.
- **Online:** after `start`, net.js `begin` sets `boot` and `G.boot` (world.js `update`, `guestStep` and the reports skip while
  it is set), and the hook sends `{ k: 'prog', p }` (5% steps) and `{ k: 'loaded' }`. The online page stays up (`bootView`,
  `#online.on-boot`: opaque, no close) with a bar per player. Server (`R.boot`): nothing moves until every connected seat has
  sent `loaded`, or `BOOT_LIMIT` (60 s, env); it sends `{ k: 'boot', prog }` as bars change and `{ k: 'run' }` to begin
  (the start's grace, `START_GRACE`, counts from then; a phone quiet for `SILENT_START` while loading is dropped; one coming
  back gets `run` or the bars again). Phone to phone the host waits for its own load and the guest's `loaded` (60 s at most)
  and sends `run`. The raw WebSocket tests (`server-3v3.js`, `server-coop-*.js`) send `loaded` on `start`.
- Continue (a saved skirmish) still loads behind the Loading card: it has no lobby.
- **iPhone freeze when the lobby closed (2026.11.30.2, then after):** owner's iPhone, Watch AI vs AI with WebGL: frozen when
  the lobby closed (fine with `?gl=off`). Safari need not draw a canvas under an opaque page, so the lobby is now a little
  see-through while a battle loads (`#maps.rl-busy`, `#online.on-boot`). Then: "stuck at 93 for a while" and about 8 s of
  freeze after: the frames never came smoothly within SETTLE_MAX. In a lobby the wait may now run to `SETTLE_MAX_LOBBY`
  (45 s), the bar creeps on towards 99% while late frames come, the lobby while loading is plain (no gradients, no map
  list), and its bar touches the page only when the figure changes.
- **A bar that keeps moving (after 2026.11.30.3):** owner: the bar "hung out in the 40s then jumped to the 90s". ui.js
  `loading` now shows `F.bar`, which glides towards what has loaded (`F.real`, at most 12% of the gap a frame), creeps
  on by itself (towards 88% before everything has loaded, 99% while the frames settle) and, in a lobby, runs on to 100%
  in about a second before the lobby closes (`F.finishing`) instead of jumping there.

## Replays and spectators (2026-11-30, not released, both modes; the server must match)

Owner: "save and store replays that me or anyone can watch" and "a spectator slot for when players do online pvp game so someone
can watch in real time". Picks: the normal game; every battle recorded, kept from the debrief (Save replay) or dropped; a
public Replays page; up to 2 spectators a room, whole map, live, joined in the lobby.

- **One mechanism:** a NetCore peer with `all` (netcore.js: every entity, every side's news as it changes, no announcer) and
  `watch` (the whole map). Spectators get it live; a replay is its snapshots saved. `every: n` peers get a snapshot every nth
  round, with the sounds and effects of the rounds between kept for them (`fxq`, `evq`).
- **Format (.rhr):** gzipped lines of JSON: header `{ k: 'rh-replay', v, mode, map, seed, sides, t0 }`, snapshots, then
  `{ k: 'end', over }`. 5 snapshots a second. Measured: a 3 min skirmish 95 KB; 15 min AI 1 v 1 about 1 MB; 3 v 3 several MB.
- **Who records:** a skirmish in the browser (replay.js `start`/`tick`/`finish`, CompressionStream as it goes, so only the
  compressed bytes stay in memory; a continued save records from where it was), a phone hosting phone to phone (net.js
  `hostTick` with `Replay.peer`, every 2), and the game server for its battles (server.js `recStart`/`recLine`/`recEnd`,
  zlib; the last battle kept 15 min in `R.lastRec`). Not recorded: Explore, Watch AI vs AI, the editor.
- **Keeping one:** the debrief's Save replay (replay.js `saveBox`, only for that battle's recording). Skirmish and phone host:
  the file goes to Supabase storage, public bucket `replays` as `<uuid>.rhr` (insert-only, 50 MB (was 25: a 31 MB Berlin 3 v 3 replay was refused, 2026-12-01), octet-stream, public key),
  then `replay_add` lists it in `public.replays` (it checks the file is there). Online on the server: the phone sends
  `{ k: 'savereplay' }`, the server uploads once however many ask and answers `{ k: 'replay', ok }`. `REPLAY_STORE=mem` keeps
  them in memory (tests). Setup: `supabase/replays.sql`. Needs CompressionStream (iOS 16.4+), else nothing is recorded.
- **Measured: replays at 10, 5 and 2 snapshots a second (2026-12-03)** (`tools/sim/replay-rate.js`: one AI battle recorded three
  ways at once as the server records, gzipped). Village 2v2, 25 min: 8.2 / 12.8 / 19.6 MB (2 / 5 / 10 a second), unpacked 45 / 77 /
  128 MB. Berlin 3v3, 33 min (ended): 19.2 / 28.5 / 42.5 MB, unpacked 97 / 162 / 266 MB. 10 a second is 2.2-2.4x the size of 2 a
  second, 5 a second 1.5x. As one file a 3v3 near 40 min would pass the 50 MB limit. In one-minute pieces (each with a whole
  snapshot, gzipped alone) the biggest piece was 1.8 MB (2v2) and 3.0 MB (3v3), unpacked 9 and 16 MB; the pieces together are 12-14%
  more than one file (21.9 and 48.6 MB). Snapshot work for the four recorders together, late in the battle: 10.8 ms (2v2) and 21.7
  ms (3v3) per 0.1 s round on this machine; a 10-a-second replay costs the server as much as one more spectator. Why it came up:
  owner, "the sound jump is really obvious, you can tell there are snapshots": a snapshot's sounds and effects have no time of
  their own and all play when it is applied (2 a second: in bursts).
- **2 snapshots a second (2026-12-01, not released):** a 31 MB Berlin 3 v 3 was refused by storage (25 MB then; 50 MB now, the
  free plan's most). Skirmish `SNAP` 0.5, a phone host and the server `every` 5. Playback (replay.js `step`, `LINEAR`) puts
  units at each snapshot's place at once (net.js `replayApply` linear) and moves them in a straight line to the next one's
  (`replayLerp`, `x._lin`, in `guestStep`): eased as an online copy they would stop and go at 2 a second. A jump over 6
  cells waits for the next snapshot. Measured (`tools/look/replay-compare.js`, one battle recorded both ways at once): after
  the first whole snapshot, 1.56-2.14x smaller. Save replay now says "too large" (over 50 MB, checked before sending and
  from the storage's answer) rather than blaming the connection.
- **Replays page** (main menu, replay.js `open`): the newest 25 rows (`More` for the next), players by team with sides,
  battle, map, length, winner, age, views (`replay_played`), and the version when it differs. **Watch** downloads, unzips
  (DecompressionStream), indexes the lines and plays: ui.js `UIBridge.replayStart` makes the battle from the header as an
  online guest's copy (seed, map, sides, `G.remote`, `Net.clearCopy`), seen whole, and each frame `Replay.step` (instead of
  the battle's step) applies the snapshots due by its clock (net.js `replayApply`) and glides (`Net.guestStep`). Bar along the
  bottom (`#rpBar`): pause/play, 1x/2x/4x/8x (above 4x without sounds and effects), a slider to seek (forward: applied quietly
  then snapped; back: the battle made again and run on quietly), the time, who played, Leave. A replay from another version
  may not play back exactly (the map comes from its seed).
- **Spectators** (server.js `R.specs`, `SPEC_MAX` 2): the server browser lists a room while a spectator place is free (even
  with every player place taken), with Watch (`{ k: 'join', code, spec: true }`); only in the lobby. The lobby shows Observer
  rows and Open Observer places; a spectator sees the lobby read-only. In battle: `start` with `spec: true`, a peer with
  `all`, `run` and `boot` like the players, never holding the battle or the loading; their orders, chat and lobby messages are
  ignored; one that drops in battle can come back. Client: `G.spectate` (no controls), no chat, no match report, top bar
  "Watching A vs B"; the debrief says who won and offers Save replay. Test: `tools/sim/server-spectate.js`.

## Soviet Heavy Tank, HD pre-rendered (2026-11-30, RA2 build only: approved, produced and integrated; in the RA2 build for the owner's testing, awaiting integration approval)

The second vehicle to the locked standard (`docs/vehicle-art-template.md`), workflow steps 1-5. Not in the game yet; no
gameplay, data.js, renderer or Medium Tank change.
- **Concept:** the owner's eight-direction sheet, `voxels/htank/approved_concept_8dir.png` (4 x 2 views; across then down
  they are exactly the game's eight directions: down-right = facing 0 ... right = 7pi/4). The classic twin-barrel Soviet
  Heavy Tank, not the Mammoth.
- **Model:** `tools/blender/htank_hd.py` (`tools/blender/htank.py` is the older voxel model, kept). Own geometry: a wide,
  heavy hull with a 31-degree glacis, long grey side armour reaching to the road wheels' tops, red front fenders curving
  down over the tracks (the side armour's own ends), tall red rear corner blocks, red emblem plates with a gold-edged red
  star (an image made in the script), a raised rear engine deck with two big recessed grilles, rear stowage and exhausts;
  six road wheels with raised sprocket and idler inside a continuous track. A broad, low, angular turret (sloped walls,
  wedge front) with red faceted cheeks, a red rear bustle, a large cupola with vision blocks, red periscope housings,
  rear-right antenna; one heavy red mantlet carrying both guns in red sleeves. Twin guns (y +-5.6 design units = +-1.4
  game px apart, art.js's staggered-twin flash offset is 1.6): thick root, tube, ported muzzle brake.
- **Size (data.js, unchanged):** 22 x 16 game px (88 x 64 design units). It is 2 game px *shorter* than the Medium Tank
  (24), so it reads heavier through width (16 against 14.8 modelled), height (deck 27 against 26.5, turret roof 39 against
  38 design units), a turret 38 units wide against 35 and the twin guns; the Mammoth (24 x 22) stays clearly bigger.
  Gun tips about 17 game px from the unit's centre (6 past the nose, as the concept), against data.js `size.barrel` 8 (the
  voxel picture's): the simulation's muzzle is not changed; at integration the manifest's `--muzzle` and ui.js
  `vehShotFix` start the shot at the real tips, as for the Medium Tank.
- **Materials:** the standard's `pbr()` with Soviet colours put in the script (`RH.MATS[0]`, `[2]`): darker cooler
  gunmetal armour 0.205/0.21/0.225 (roughness +0.04, wear x0.8), Soviet red 0.50/0.018/0.012 as index 2 (so the team
  mask still comes from the material). `HT_ARMOUR`, `HT_RED` (linear RGB) for tuning.
- **Open for production (step 9), decided with the owner:** (1) the masters are rendered in Soviet red, not the Allies'
  royal blue: rhveh.js treats only the Allies as native, so integration either makes the vehicle's own faction native or
  maps from red (the ramp works on lightness, any hue); (2) two gun layers with their own recoil (the rig has one gun:
  both barrels move together for now); manifest and art.js extended for two muzzles (data.js `stagger` 0.25 s), the Medium
  Tank's output checked unchanged (`fidelity.js regress`); (3) the cameo in Soviet colours (rhveh.js `cameoOf` is
  Allies-only).
- **Approval tools (new, reusable):** `tools/blender/preview/approval_sheet.py` (concept against the high-resolution render
  per view; beside the Medium Tank's approved sheets at true world scale on baked Red Horizon ground; enlarged masters,
  iPhone and PC gameplay size; battle screenshots) and `tools/blender/preview/scene_pair.js` (a new vehicle's renders in a
  real battle beside the game's own Medium Tanks, PC and iPhone, served over http).
- **Renders:** `concept` mode writes dir0_e, dir3_sw and dir1_se with shadow layers (R 4 in ~35 s; `--hi` R 12 ~3 min a
  view). The stage-1 sheet: `tools/blender/reference/htank/stage1_comparison.png`; its renders (R 12 and R 4) and battle shots in `stage1/`.
- **Revision 2 (owner's notes on revision 1):** two separate red octagonal armoured sleeves, one per gun, with grey armour
  and a dark divider between them (gap 4.8 design units = 1.2 game px, ~3.6 screen px on an iPhone); a less boxy hull
  (the side armour's top a broad slope, upper hull sides leaning in, a two-stage glacis, a sloped rear plate, plates laid on
  the slopes and a second layer on the glacis); a longer, lower turret in two sloped tiers with a wedge nose, red cheeks on
  both tiers, applique plates; materials: gunmetal 0.14/0.145/0.16 with more tonal variation (mottle x1.4, so the
  standard's blotching and grit scale up; plate variation 0.16), a deeper red 0.33/0.011/0.009 (measured on the renders:
  red 184 -> 161, grey 106 -> 101 of 255; the finishing's metallic highlights keep it readable, and the dusk battle shot
  shows it does not sink into the dark).
- **Size, visual only (investigated):** the pre-rendered pictures are drawn at their modelled size; data.js `size.len/wid`
  are not used to scale them (only vxl.js's imported voxel models are fitted to `size.len`). Collision and pathfinding use
  `r` (htank 10, mtank 9); the simulation reads `size.len` only to scatter wreck pieces (world.js `vehicleDeath`, kept at
  22). So revision 2 is modelled 106 x 64 design units, 26.5 x 16 game px with its side plates: about 8% longer and 7%
  wider than the Medium Tank as modelled (24.5 x 15.2), with no change to data.js or any game rule. Side effects at
  integration: neighbouring units may overlap a little more on screen (their circles are unchanged); check that the
  selection marker and health bar still sit well over the larger picture. The Mammoth must be modelled clearly above this (data.js 24 x 22: much
  wider).
- **Tools:** `approval_sheet.py` now takes several revisions (`--rev "name=<hi dir>:<R4 dir>"`) and battle shots
  (`--battle "Daytime=<pc>,<iphone>"`), in fixed-size panels; `scene_pair.js` takes several render dirs (columns after
  the Medium Tank), `--clock` for a time of day (0.765 dusk) and crops to the tanks. Revision 2's sheet and renders:
  `tools/blender/reference/htank/rev2_comparison.png`, `rev2/`.
- **Revision 2 approved (owner, 2026-11-30):** geometry, proportions (26.5 x 16 game px as drawn), materials and faction
  identity locked. Workflow step 7, the eight directions: `htank_hd.py <out> preview [--hi]`, sheet
  `tools/blender/reference/htank/eight_directions.png` (`tools/blender/preview/eight_sheet.py`: the eight close up at one
  scale, then each beside the Medium Tank's sheets at iPhone and PC gameplay size, then the checks below). Renders in
  `tools/blender/reference/htank/eight/`.
- **Checks at eight directions:** `canvas_check.py <R4 preview> 4 56`: no clipping (largest border alpha 0), smallest free
  margin 5.8 game px (the guns' shadows facing right), so the standard 56-px canvas holds; every view is centred on the
  unit's ground point by the camera (one model, one rig), so alignment between directions is by construction; trimmed
  frames ~41 KB each at R 4 (the Medium Tank's order).
- **Twin guns, prepared:** each barrel hangs from its own pivot (`TWIN` in the script: pivot, root and muzzle per barrel, in
  design units on the turret: muzzles at x 74.5, y +-6, z 6 above the turret's base; from the unit's centre at facing 0
  that is 19.4 game px forward, +-1.5 to the sides, 8.3 up). `HT_RECOIL=<side>,<units>` renders one barrel slid back (a
  check; the sheet shows it). Production still needs `rh_vehicle.py` extended for two gun layers and art.js/rhveh.js for
  two muzzles (art.js already offsets a staggered twin's flash by `u.barrel * 1.6` game px; the model's 1.5 matches), with
  the Medium Tank's regression check.
- **Team colour:** the mask is the material (index 2) plus the emblem (its red; not the star's gold edge): 18.6% of the
  vehicle. `tools/blender/preview/team_check.py <picture> <mask> <out>` recolours a picture exactly as rhveh.js does,
  for every side's colours in data.js; on the Heavy Tank's cameo all six read cleanly (lightness 33..178). One finding
  for integration: rhveh.js uses masters as they are only for the Allies (`native`); for the Soviets it would recolour the
  approved deep red onto the Soviets' palette ramp (#ad3128 / #dd6c5c: lighter, less deep). To keep the approved look,
  integration makes a vehicle's masters native for the faction they are rendered in (a `native` side in its manifest),
  recolouring only other sides and teammates; the Medium Tank (native Allies) is unaffected. The build-menu picture
  (`cameo --hi`, with its mask) is made and checked the same way.
- **Production and integration (owner approved the eight directions, 2026-11-30):** `htank_hd.py <layers> production`
  (32 facings at R 4, ~50 s each; layers hull, turret, barrel (the right-hand gun, world.js `src.barrel` -1, fired first)
  and barrel2 (the left, +1, 0.25 s later), shadows, masks, lighting maps), cameo `--hi`, packed with
  `pack.py <layers> . htank --muzzle 18.625 2.275 --turret-off 0.75 --muzzle-side 1.5 --gun-sides -1,1 --native soviets
  --cameo <cameo dir>` -> `vehicles/htank/` (1.16 MB; sheets 2036 x 320). Gun shadow 0.26 each (two side by side; the
  Medium Tank's one 0.3). Everything is drawing only: data.js, the simulation, collision and the server are unchanged.
- **Game side:** rhveh.js lists `htank`; a manifest's `native` faction (the Heavy Tank: soviets) is drawn from the masters
  as they are (its build-menu picture too), other sides through the mask; `guns`/`vehGuns` give each gun its frame; wrecks
  carry both guns. art.js draws each gun on its own: the gun that fired last recoils fully, a staggered pair's other gun
  from its own shot (`recoil(u, stagger)`), an idle gun moves with its turret's small kick; the far gun first; the flash at
  the firing gun's side (manifest `muzzle.side` 1.5). vehShotFix starts each shell at its own gun (world.js puts it 2 to
  the side). sw.js caches the sheets. perf.js names both tanks.
- **Checks (lightweight, step 11):** verify_layers.py: no clipping, whole-px pivots on all 32 facings, layers put together
  match the approved whole renders at shift (0, 0) (mean colour difference 4-7 of 255), both muzzles within 0.67 game px
  of the gun tips. In the game (`battle.js`, lakes, day and midnight, PC and iPhone, no errors): both guns fire in turn
  (counted per gun), turrets track while the hulls turn and drive, wrecks are charred and painted into the ground like the
  Medium Tank's (`bakeWreck`; dark, as before). `fidelity.js` with `VTYPE=htank` (now takes the vehicle and its native side):
  frames at 4 are the masters' own pixels (difference 0); detail kept iPhone 40% / 100% zoomed, PC 79% / 120%, midnight
  43% (the Medium Tank: 42 / 97 / 82 / 120 / 42); its reference is written (`fidelity_check.py --type htank --update`)
  only after the owner approves. The Medium Tank: sheets' hash unchanged, `fidelity.js regress` + `--check` "matches the
  approved reference" before and after the Heavy Tank was added. Packing (`overlap.js`): six sent to one point settle
  28 game px apart (collision r 10) against a 26.5 px picture, the Medium Tanks 25.2 apart (r 9) against 24.5: the same
  small overlap end to end, nothing more.
- **Released to the RA2 build** (artifact `aeb3a10c-...`, version 1796012664-4314) for the owner's testing: index.html and
  `vehicles/htank/*`. Screenshots and MP4s: `tools/blender/reference/htank/integration/`.
- **Approved and locked (owner, 2026-11-30)** as the Soviet vehicle reference beside the Medium Tank. Regression baseline
  written: `tools/blender/reference/htank/` (fidelity.json with sheets 8c0c06508648; kept iPhone normal 40%, max 100%,
  PC 1x normal 79%, PC 2x max 120%, midnight max 43%; pairs; `directions.png` from the sheets). Check:
  `VTYPE=htank node tools/blender/preview/fidelity.js <run> regress && python3 tools/blender/preview/fidelity_check.py . <run> --type htank --check`.
  Wreck improvements, night lighting refinements and performance work deferred to their milestones.

## Allied Light Tank, HD pre-rendered: stage 1 (2026-11-30, RA2 build only: awaiting the owner's visual approval)

The third vehicle to the locked standard (`docs/vehicle-art-template.md`), workflow steps 1-5 only. Not in the game: no
gameplay, data.js, renderer, packer or approved-tank change; no production sheets.
- **Concept:** the owner's Bradley/Scorpion hybrid sheet, `voxels/ltank/approved_concept.jpg` (supersedes every earlier
  Light Tank idea; the owner rejected earlier ones as "smaller Medium Tanks").
- **Model:** `tools/blender/ltank_hd.py` (`ltank.py` is the older voxel model, kept). Own geometry, nothing from mtank.py
  but the standard's shared module: a boxy hull with near-vertical bolted applique sides, a long 27-degree glacis over a
  forward engine (raised engine deck and grilles front right, driver's hatch front left, louvres on the right side, drive
  sprockets at the front), spare track links and caged headlights on the nose, tow hooks, a rear troop ramp with tail lights,
  rear-roof stowage boxes and cargo hatch; fully exposed running gear (five road wheels, two return rollers, the track's top
  run); a royal-blue emblem plate amidships with the winged star, blue rear and front corners; olive kit bags (new
  material, index 13). A small angular turret set well back (pivot 9 design units behind the middle): wedge front, flat
  roof with a tall main-sight box (two blue lenses), the commander's sight (one lens), a side sensor pod on the left wall,
  smoke dischargers, a rear basket with an olive roll, antenna rear right. Blue optics are their own emissive material
  (index 14), not team colour. A thin autocannon (radius 1.2 design units against the Medium Tank's 2.75) with a modest
  two-port muzzle brake, its own part on its own pivot (recoil as the standard).
- **Size (drawn as modelled, data.js unchanged):** 77 x 52 design units = 19.3 x 13 game px, 79% of the Medium Tank's
  modelled length (98.5) and 85% of its width; deck 24 (26.5), turret roof 32.4 (38.3). Gun tip about 12.5 game px ahead
  of the centre.
- **Renders:** `ltank_hd.py <out> preview [--hi]` (8 directions), `concept` (the four approval views), and a new `elev`
  mode: true front, side, rear and top elevations for inspection (the camera and its whole light rig turned together;
  not game views).
- **Approval sheets (new tool `tools/blender/preview/stage1_sheet.py`):** `model` (Preview A), `compare` (Preview C:
  beside the approved Medium and Heavy Tanks from their own packed sheets, enlarged, true scale, PC and iPhone gameplay
  size, plus `scene_pair.js` battle shots with `--as ltank`) and `silhouette` (Preview D: solid silhouettes against the
  Medium Tank at identical hull length, overlaid, and at true size). Preview B is `eight_sheet.py` (new `--name`).
  Sheets and renders: `tools/blender/reference/ltank/stage1/`.
- **Open for the owner:** team colour reads less strongly than on the Medium Tank at gameplay size (blue only on the hull
  panels and the turret pod's strip, as the concept); more blue on the turret is an easy change if wanted. Production
  later needs the blue lenses counted as lamps in the lighting maps (production takes one glow material today).
- **Revision 1 directionally approved; revision 2 (owner, 2026-11-30: targeted refinements, no redesign):** royal-blue
  applique plates on both turret sides (the side pod's blue plate enlarged to its whole outer face) and a blue band low on
  the turret's wedge front; blue armour strips along both outer edges of the glacis (the intake and driver's plates a little
  narrower to make room; grilles and hatch uncovered); the gun 15% shorter (GLN 46 -> 39 design units, still thin, still
  its own recoiling part); armour about 17% darker and a little rougher (0.32/0.312/0.39, metallic -0.04, roughness +0.05,
  edge highlights x0.92) and less mirror-like gun steel, replaced in this script only (the approved tanks render from their
  own scripts; shared module untouched). Measured: mean colour about 5% darker overall. Geometry, size (19.3 x 13 game
  px), turret placement, running gear, engine, ramp, optics, olive kit and antenna unchanged. Sheets and renders:
  `tools/blender/reference/ltank/rev2/` (`stage1_sheet.py` new modes `revisions` and `iso`; `compare` takes `--battle-note`).

## Remote diagnostics for iPhone freezes (branch `claude/diagnostics`, 2026-11-30, not released, diagnostics only)

`src/diag.js`: telemetry, a worker heartbeat, isolation flags and a stress test, on only in the owner's
private `--diag` build, or with `?debug=1` on localhost or a file (players' builds ignore it). Off, every `DIAG.flags.x` is false and nothing in the game
changes. The private diagnostics artifact, how to test on a phone, how to read the data, the evidence from Supabase and the
ranked candidates: `docs/diagnostics.md`.
- **Observer panel (after the replays work, not released):** owner: "in the replays and while spectating i want to see the
  players ore amount, kills, building kills and their build order and what they are currently building" (as C&C's observers).
  replay.js `Observer`, ticked by ui.js in spectator mode (replays, online spectators, Watch AI vs AI): the sidebar's build
  strips, arrows and buttons give way (`body.spectate`) to `#obsPanel`, a card per side: colour, side and name; credits and
  power made/used (orange when short); kills (units) and Bldgs (structures destroyed); lost and ore mined (left out on short
  screens); each queue's first item as its cameo with a progress bar (and how many of it are queued) plus research; the latest
  builds with times. Tap a card for the whole build order. The build order is worked out on the watching device: a structure
  or unit that appears (its snapshot's time, `bornT`, net.js applySnapshot; else when first seen), less what each side had
  when the recording began (the earliest `bornT`), with runs of the same unit put together (×n). Cards are updated in place
  and not while a finger is on the panel (a redraw under a tap lost it). The top bar's credits are hidden while spectating.
  The replay bar stops short of the sidebar.

## Unit visibility (2026-11-30, NOT RELEASED, looks only, both modes; awaiting the owner's pick)

The owner asked for units that stand out from the ground without losing the Red Alert look, and for a comparison before
choosing. The dark outline (first try) did too little for soldiers; the team-colour outline (`?outline=team`, art.js
`OUTLINE`, kept as variant B) changed the look too much. Both are now off unless asked for in the address.

- **Settings** (art.js `UNITVIS`): `classic` (as before), `enhanced` (units lifted, team colour stronger, a floor at night,
  a faint team-colour edge), `competitive` (the same with a strong edge). Until approved they count only with `?unitvis=`
  in the address (`?unitvis=enhanced`, or `?unitvis=1` for the one kept in `rh-unitvis`); then Options shows a "Unit
  visibility" button. Without it every copy draws Classic.
- **How** (gl.js picture shader, `FS2`): blit marks a unit's own pictures (`GLR.ufx`, set by `drawUnitBody`), and the quad
  carries the team's index in its colour (red below 0 = a unit). The shader lifts darks and middles (`p*k/(1+(k-1)p)`:
  whites stay white), raises saturation and brightness only where a pixel's hue is the team's, and draws the edge where a
  transparent texel touches a solid one; edged quads are one texel bigger all round, so the atlas now keeps pictures 2 px
  apart and clears the ring round each one it places (`clearRing`). The turret gets no edge (it would line the hull). Night:
  the lift is raised so a unit keeps at least `P.night` of its daytime brightness under the darkness (at most 2.2x).
  Uniforms are set once a frame (`unitUniforms`). No extra quads, draw calls or textures; nothing worked out per sprite.
- **Ground ellipses** (variant E, `P.ell`, a test only): a team-colour ring on the ground under each unit, drawn by blit
  between the shadow and the unit; one picture per team colour and size; one more quad a unit, in the same run.
- **The 2D way** (`?gl=off`): no shader, so Enhanced draws as Classic and Competitive uses B's outline pictures.
- **Rules kept:** only units `drawUnitBody` draws are touched (ui.js `visibleToPlayer` already left out fog, camouflage and
  units in houses); submerged submarines get no edge or ellipse.
- **Comparison and cost:** `tools/look/unit-vis.js <url> <out> <scene> [hd]` (scenes day, night, bare, base, mixed, army,
  snow, dusk). In a 700-unit 3 v 3 (software WebGL, so relative only): draw calls the same for every kind; Enhanced and
  Competitive within 0-6% of Classic's frame time, ellipses +5-10% and +1 quad a unit, B about +1-7% plus ~120 outline
  pictures. There is no desert map; Berlin's death strip at noon and Snowbound stood in for bare and bright ground.

## No weather, day maps only (2026-11-30, not released, looks only, both modes)

- Owner: "all rain and snow effects need to be removed along with storms. if a map has a day and night cycle attached to it it
  needs to be removed and be a day map only. night maps only exist if the map was designed with that from the start and its like
  that now."
- maps.js: `weather` taken off Three Crossings, Snowbound, Lakes, Crossroads Village, Frost and Heron Fen (and Heron Fen's
  `lightning: false`); `daynight` taken off Crossroads Village, City, Frost and Berlin, so `dayNight` gives 0 there at every hour
  and they are lit as the other day maps (drawLook's mood, no drawNight, lamps faint by day). Their blurbs no longer promise rain,
  snow, storms or night.
- Kept: Heron Fen's `daynight` + `clock: 0` (always night; it was made for a fixed hour, early morning, then midnight at the
  owner's word) and its mist; the winter maps' snowy ground (`theme: 'snow'`); the weather, storm and night drawing code and
  world.js `NO_WEATHER` / `G.clearSky` (already in force since 2026-11-29) for a later return.
- Editor: the "Rain" and "Day turns to night" choices are gone; CustomMaps drops `weather`, `daynight` and `clock` from maps saved
  before, so they load dry and by day.
- Checked in a browser: every former cycle map has night 0 at every hour of an hour-long clock, Heron Fen 1; `G.weather` null and
  `stormLevel` 0 on all of them.
- **Round 2 (2026-12-01, owner: D is Enhanced, Competitive the strong edge; test infantry size and stronger team colour):**
  - *Infantry size* (`P.inf`, rh-unitvis-inf; `?infsize=1.15`): soldiers' pictures are marked (`s.inf`, a wrapper round models.js
    `infSprite` in art.js, so the baked sprites' hash is untouched) and blit draws them `P.inf` larger round their feet (the
    anchor), with their shadow; the muzzle flash moves with the gun. Drawing only: radius, selection, ranges, spacing, paths and
    the network are untouched. gl.js samples those quads with sharp bilinear (flag 2: crisp texels, a one-pixel blend between
    them; 4 texel fetches on soldiers' pixels only); a dying soldier's picture (no team work) gets flag 6.
  - *Team colour strength:* tested sat/tlum 0.45/0.15 (D), 0.75/0.25, 1.05/0.35 on six colours, snow and night: the strongest is
    richer without glow; not yet the preset.
  - *Atlas bleed:* `?gl=ringprobe` packs pictures 5 px apart, paints magenta 3 texels out (`probed=2`: 2, the positive control),
    and draws units black, coloured by which read hit it (red own, green sharp, blue edge). `tools/look/unit-vis2.js <url> <out>
    army probe [hd]`: 7 zooms x 2 sub-pixel offsets x 4 variants x SD/HD = 112 frames: 0 pixels after the fix (an edge read from a
    pixel centre on the grown quad's edge reached 3 texels: the grown texture range is now 1/32 texel short); the control: 70,692.
    `vUV` is highp in the picture shader (mediump, 16-bit on iPhones, cannot address 2048 texels exactly).
  - *Diagnostics build:* DIAG panel > Unit visibility: Classic / Enhanced / Competitive, infantry 100-120%, team colour strength,
    switched live; a snapshot closes the window at each switch; snapshots carry `unitVis`, `frames.p99`, `render.glCache.atlPages`
    and `atlEmptied`. The Options button shows there too.
  - *Cost* (3 v 3, phone screen, software WebGL): every variant within about 3% of Classic; draw calls the same; F6 +1 quad a
    soldier; one atlas page, nothing evicted, no context loss.
- **Final (2026-12-01, owner approved the settings; release waits for the owner's word):**
  - *Presets* (art.js `UNITVIS.PRESETS`): Classic as ever; Enhanced = lift 1.25, night floor 0.5, soldiers 1.15, team colour
    TC2 (sat 1.05, tlum 0.35), edge 0.3; Competitive the same with edge 0.85. Vehicles and structures keep their size. Ground
    rings (`ell`) only in the DIAG panel.
  - *Option* (index.html `unitVisBtn`, ui.js): "Unit visibility: Classic / Enhanced (Recommended) / Competitive", kept in
    `rh-unitvis`, in force at once (every frame reads `UNITVIS.P`). `OFFER` in art.js shows it in players' builds (false
    until the owner approves the release); `DEFAULT` is what a device that never chose draws ('classic' until phone and
    multiplayer testing pass, then 'enhanced'). The diagnostics build and `?unitvis=` show it regardless.
  - *Where the shader is missing* (the 2D way: `?gl=off`, no WebGL 2, WebGL given up): `UNITVIS.supported()` is false, units
    are drawn Classic and Options says "(unavailable)" with why. The old outline pictures (B) are never a fallback (only
    `?outline=` in the address).
  - *Taps and markers follow the drawn size:* ui.js `pick` (the tap area: spot and radius x `UNITVIS.infK()`), the selection
    brackets, health bars and rank badges; drag-box selection uses the feet as before. Input only: nothing in the battle.
    Test: a tap on a lone soldier's drawn head selects him as often as in Classic (6 of 7 standard, 2 of 5 HD; the misses are
    rocket soldiers' raised launchers, as in Classic); the control (Enhanced drawn, Classic tap area): 0 of 7.
  - *Validation tools:* `tools/look/unit-vis-validate.js <url> <out> [hd] [gl=off]` (each kind and its Options text, taps,
    fog and a submerged submarine via `GLR.ufxTeams`, an APC boarding and unloading, a camera sweep, 300 switches with
    memory and caches before and after) and `tools/look/unit-vis-memtrend.js <url> <kind> [hd]` (a running 3 v 3, every 30 s).

## Kill bounty (2026-12-01, not released, owner's pick for both modes; the server must match)

Like OpenRA's GivesBounty: the side that destroys an enemy unit or structure gets back 10% of its cost (`KILL_BOUNTY` in
world.js, paid in `kill` next to the kill stats). Only hostile kills pay; a sold building, a side's own losses and a
defeated side's wipe have no attacker and pay nothing. Passengers lost with a transport or APC pay nothing (only the
vehicle). The host alone adds the credits (`!G.remote`); a guest's credits arrive in a snapshot.
- **"+$n" floating text** (owner 2026-12-01): green, rising and fading over 1.6 s where the kill was, drawn upright in ui.js
  `hud` (after the PRIMARY labels, so the shroud covers one in unexplored ground). Only the side that earned it sees it:
  world.js `bountyText` adds to `CASH_FX` (kept off `G`: not saved, not in snapshots) when it is `G.me`, else calls
  `hooks.cashFor`, which netcore.js relays as a `'c'` event to that side's player only (not spectators or replays); net.js
  `playEvent` shows it.

## One-tap squads (2026-12-01, not released, touch screens, both modes)

- `#squadBar` in the sidebar (index.html), touch screens only (`touch-only`): INFANTRY, VEHICLES and AIRCRAFT with live
  counts. Portrait: a full-width row on top of the bottom console (`--cons-h` 176 px grows to 222 px with `body.touch`, and
  `layout()` reads the sidebar's top, so the battlefield shrinks to fit; chat buttons follow `--cons-h`). Landscape: a row
  under AUTO and SELECT (`grid-area: squad`, only under `body.touch`, so the desktop sidebar is unchanged). Hidden while
  spectating.
- A tap replaces the selection with every unit of `G.me` in the class across the map (`squadOf` in ui.js) and redraws the
  selection bar at once; the camera stays put. Local selection only: orders go out through the usual tap and selection-bar
  path, so online needs nothing new. Infantry: all except garrisons (`inHouse`) and paratroopers still falling. Vehicles:
  armed ground vehicles, not Ore Trucks, Outposts, MCVs or ships. Aircraft: not scripted planes (spy plane, air strikes)
  or jets flying off to reserve (`leaving`).
- `updateSquads` runs with the HUD (every 0.1 s): empty classes are disabled, and a button is pressed while the selection
  is exactly that class. Tested with a Playwright script on iPhone 13 portrait and landscape (counts, off-screen units,
  losses and new units, an order to the group, the highlight clearing after a battlefield tap).
- **Command buttons on touch screens (owner, 2026-12-01):** in a team game AUTO, ALLY, GIVE, RETURN and SELECT were 18-25 px
  wide. Portrait: they now have their own full-width row on top of the console, above the squad row (`--cons-h` 259 px;
  73 px each on an iPhone 13, 59 px on an SE; icon above label up to 400 px wide). Landscape: they wrap in the sidebar,
  AUTO, ALLY, GIVE on top and RETURN, SELECT below (44 and 68 px, 36 px tall); in a 1 v 1 AUTO and SELECT share one row.
  Portrait radar (after 2026.12.01.5): the radar column is 159 px, the height of the two build strips, so the square
  screen fills its steel housing (at 124 px an empty strip of housing showed under it once AUTO and SELECT moved up);
  screens 360 px wide or less keep 104 px with the radar centred. The desktop sidebar is unchanged. RETURN's ↩ and AUTO's ⚔ carry U+FE0E so iPhones draw them as text, not emoji.

## More battlefield on phones (2026-12-01, not released, looks only, both modes)

- **Fold the console** (portrait, touch screens): a tab on the console's top right edge (`#foldBtn`, ui.js `setFold`) hides
  the radar and build strips (`body.fold`, `--cons-h` 95 px), leaving the command and squad rows: on an iPhone 13 the
  battlefield goes from 383 to 547 px tall. Kept on the device (`rh-fold`). A structure becoming ready to place opens it
  once (`buildReady` in `updateSidebar`); it can be folded again while the structure waits. `layout()` skips resizing the
  radar canvas while it has no size, so it comes back sharp. Not in landscape, not while spectating.
- **Landscape, touch:** no ▲▼ arrows under the build strips (they scroll with a swipe; ~26 px more for the icons).
- **Selection panel, touch:** one line (`#selbar` nowrap): the count and health, then the buttons scrolling sideways,
  with a fade on the right edge while some are out of sight (`.more`, `selMore`). About 46 px tall, was about 115 in portrait.
- **Announcer, portrait:** `min(17px, 4.6vw)`, so "Select a structure to build" is one line even on a 320 px screen; a
  long message wraps to a second small line rather than being cut.
- **Selection panel in the console (portrait, touch; owner's pick):** while something is selected `body.sel-on` (ui.js
  `updateSelbar`) hides the squad row and `#selbar` sits exactly over it (fixed, `bottom: safe-b + 169px`: the console's
  padding 5, the build strips 78 + 3 + 78, the gap 5; folded `safe-b + 5px`), 40 px tall with 32 px buttons; nothing covers
  the battlefield. Deselecting brings the squad row back. The announcer moves up to `--ts + 26px`.
- **Landscape, touch: a compact panel** (36 px): the count and health bar on one line, 28 px buttons, 11 px text.
- **Landscape, touch: flush on top** (owner, 2026-12-01): `#selbar` and `#placebar` sit against the top strip
  (`top: var(--ts)`, no top border; the selection panel against the left edge too), both 34 px, at z-index 8 so the
  Options tab's larger touch area (it reaches below the strip) does not take their taps. The announcer moves to `--ts + 44px`.
- **Announcer on touch screens: 14 px** (owner, 2026-12-01: "way smaller"), both orientations; one line for most messages.

## Co-op crash loop after continuing a saved 3 v AI (2026-12-02, not released, online co-op; the server must be redeployed)

- Owner: a 3 v AI on Lakes (2026.12.01.6), all on iPhones, "crashed a bunch and we had to reload the save constantly".
- Evidence (matches 929c0253, bc76f8a1, 40b2c1c5, 9e340aaa; coop save 4ff74bd1): every phone's black box (`stats.crash`) after
  "resume pve" reads `gl resident off: tick: null is not an object (evaluating 'd.type')`, then the same error in draw
  (805 and 1187 times), and the page died while open with WebGL drawing (iOS ending it, most likely for memory).
- Cause: server/headless.js hands the vm context Node's own `JSON`, so netcore.js `pack()` on the server makes objects with
  the other realm's `Object.prototype`; save.js `freeze` took them for canvases and saved them as null. Every wreck in
  `G.keepMarks` (`{ $d: [...] }` unit) came back null after a save, the phones got them in `marks` on continuing, and drawing
  them threw in models.js `hullSprite`. That threw inside gl.js `resStart`, which turned the resident (compressed) ground
  off, so the ground went back to tile canvases and textures (the memory the phone work of 2026-11-21 took away), and the
  phones were killed; continuing the save brought the same marks back each time.
- Fix: save.js `plain` (a plain object from any realm); art.js `bakeWreck` skips a wreck with no unit (the saves already
  made keep their null wrecks; their debris is still drawn). Check: a packed wreck survives `freeze`/`thaw` (null before);
  `tools/sim/server-coop-save.js` passes.
- Not known: why the first crash came, about 20 minutes into the fresh battle (no error reported before it; the black box
  of that session was overwritten by the later ones). 500+ units in a 3 v 3 at DPR 3 is near the phones' memory limit.

## Standard sprites in team battles on phones; drawing settings in reports (2026-12-02, not released, looks and memory only, both modes)

- Owner picked "standard sprites in big battles on phones" and "settings in the match report" after the 3 v AI crashes.
- Why: a 3 v 3 loads six colour sheets, each cut into ImageBitmaps kept for the battle, plus their normal maps with WebGL:
  from the manifests about 150 MB of HD pictures (300 MB with normals) against 37 MB (75 MB). In the headless phone 3 v 3
  (2 atlas pages) HD emptied a page 84 times in 8 game minutes and was full and in use 1,267 times; ordinary sprites 12 and 20.
  No picture was ever wrong in either (atlas check, 22,538 pictures), so the garbling on iPhones points at memory.
- art.js `SpriteSheets.setHd(on)`: HD sprites or the ordinary ones from now on; a switch lets go of every baked picture
  (ImageBitmaps in `spriteCache2`, `spriteAny`) and asks for the sheets again; `gen` stops a sheet still being cut for the
  other kind. `newGround` sets it per battle: phones and tablets (`!GROUND_ROOMY`) with more than two sides get the ordinary
  sprites even with HD on; a 1 v 1 gets HD again. The frame stays HD (sprites drawn crisp at 2x), as do pictures made in play.
  net.js `Preload.want` sets it for the lobby, so phones download the sheets the battle will use. `SpriteSheets.hd`: in use.
- Also pictures made in play: the HD `sprite()` wrapper makes them at HD.K only while `SpriteSheets.hdWant` (an iPhone 3 v 3
  watched at 4x held 70 MB of them at 2x). A switch now clears `spriteCache2` and `spriteAny` whole (both kinds share keys).
  On the owner's iPhone (diagnostics, HD on): before, five main-thread stalls of 17-29 s while the HD sheets loaded; after,
  loading as with HD off, 40-45 fps for 15 game minutes at 4x, killed at 750 units (est. 311 MB). Released in 2026.12.02.1.
- report.js `settings()`: `stats.settings` and the black box's `set`: `hd`, `hdSprites`, `hdGround`, `gl`, `vis` (unit
  visibility), `fps` (30/60), `roomy`. Query: `select id, stats->'settings', stats->'crash'->'set' from matches ...`.
- Checked (headless, HD on): phone 3 v 3 15,728 ordinary pictures and no HD; back to two sides, HD again; desktop 3 v 3 HD.

## Caps on smoke and flames (2026-12-02, after 2026.12.02.1, not released, owner's pick for both modes, looks only)

The owner's co-op on Twin Lakes (2026.12.02.1, two PCs, 2 v 2 AI) fell from 44 to 10 fps over 23 minutes while the
simulation stayed near 2 ms a frame: 1,788 effects in view at the end (`frames.minutes[].dp.nFx`), drawing up to 55 ms and
the GPU 36 ms with HD on. Smoke made almost all of it: burning bases, wrecks and woods (world.js `treeFires`,
`structureDamageFx`, `smoulder`) keep puffing long after the fighting.

- world.js `FX_CAP` (smoke 400, fire 150) and `capFx`, run at the end of `updateEffects` on every copy (single player, the
  host, the server and online guests, which run their own effects). Over a cap, the puffs nearest their end (the faintest)
  end now; new ones keep coming, so plumes get shorter and fires thinner rather than stopping. Nothing in the battle
  changes and nothing is sent differently.
- Measured headless (`G.me = 0` so tree fires make flames and smoke; a 2 v 2 of computers on Twin Lakes, 18 minutes):
  smoke and flames alive at once peaked at 1,480-2,160 a minute from minute 10 before, 400-456 after.

## HD frame steps down on slow graphics; graphics chip and draw calls in reports (2026-12-02, after 2026.12.02.2, not released, owner's pick, both modes, looks and reporting only)

Owner: the co-op PCs are "older work computers with no dedicated graphics card". Their Berlin co-op (2026.12.02.2, 41 min):
the HD PC's GPU rose from 13 to 25-40 ms a frame (10-17 fps late); the same kind of PC with HD off stayed at 6-10 ms.
- **Step-down** (gl.js `frameTick`, after `liteTick` in `listEnd`): `RS` (the HD frame's scale) is no longer fixed. With the
  lighter light already on (`R.lite`), frames averaging over `FR_SLOW` 30 ms and the GPU (where the browser times it) over
  `FR_GPU` 18 ms for `FR_IN` 10 s, not in a battle's first `FR_START` 20 s nor paused: `RS = R.rs = 1` for the rest of that
  battle (a quarter of the pixels; HD pictures stay, drawn at 1x). No GPU timer (phones, at 30 fps): `FR_SLOW_NT` 45 ms. A new
  battle (`G` changed) starts at `RS0` again. `R.rsDown` = { t, gpu, ms } when it happened; `UIBridge.tip` (ui.js: the
  announcer's line, not spoken, 4 s) says "Graphics lowered to keep the battle smooth". `?gl=full`: never. Framebuffers already
  follow the size asked each frame; `rnd` reads `RS` each call. Headless (1600 x 900, ?hd=1, 50 ms added a frame): stepped down
  10 s after the 20 s mark, the note shown, drawn correctly at 1x, back to 2 in the next battle; no errors.
- **Reports** (report.js): `frames.gpu` (the graphics chip's name, gl.js `R.gpu`), `frames.rsDown`; each minute's `gq` adds
  `calls` and `quads` (WebGL draw calls and pictures a frame) and `rs` (average frame scale); `dp.nBld` structures and houses
  drawn a frame (ui.js `drawOne`).
- **What grows in a long battle:** headless 2 v 2 of computers on Berlin, 36 min: the game's own lists stay flat (smoke held at
  `FX_CAP`, `G.craters` at 400, the marks painted into the ground). What grows is the computers' bases: 8 structures at the
  start, 237 at 30 min (32 refineries, 39 advanced power plants, 23 Tesla coils...), with WebGL draw calls per frame at a base
  up from 9-23 to 31-57 and structure drawing at the busiest base 0.3 -> 9-10 ms. On Berlin the 178 houses' chimneys and the
  plants keep smoke at its cap from minute 4 (plumes a little shorter all game).

## Structures invisible after a graphics driver reset (2026-12-02, after 2026.12.02.2, not released, bug fix, both modes, looks only)

York's skirmish on Snowbound (2026.12.02.2, a PC without a graphics card of its own, HD off): about 12 minutes in the screen
flashed white and every structure went invisible, units still shown; they quit and reloaded (the match row: freezes of 2.2,
0.8 and 1.6 s at 714-715 s with 24 ground tiles missing, then the reloaded battle's first frame at 746 s, `st: load`).
- Cause: with HD off, lookstructs.js refuses the baked structure pictures, so structures (and anything else not in the baked
  sheets) are rendered by voxel.js `renderVox` into ordinary canvases, which Chrome keeps on the GPU; a driver reset (the
  white flash) wipes them, and the game, then drawing the 2D way after the lost WebGL context, drew blank structures. Units
  come from the baked sheets as ImageBitmaps, which kept their pixels.
- Fix: art.js wraps `renderVox`, swapping `mkCanvas` while it runs for one whose canvases have `willReadFrequently` (kept in ordinary memory, never wiped).
  Done this way because the baked sheets hash voxel.js and the crags hash mkCanvas's text; same pixels, the bakes still `--check`
  up to date. Checked in a browser: a structure's picture and shadow are CPU canvases, other canvases unchanged, no errors.
  A real driver reset cannot be staged headless (a lost WebGL context alone drew structures in both versions).

## PC controls, Phase 1: steady keyboard panning and battlefield cursors (2026-12-02, not released, computers only, both modes, input only)

Owner asked for a Phase 1 of PC (mouse and keyboard) controls; picks: both modes, no panning while paused, W A S D stays panning.
- **Audit (before):** ui.js `frame()` panned `700 * dt / cam.z` a frame with the battle's `dt` (capped at 0.05 s), so below
  20 fps the camera slowed (measured in headless Chromium: 175 to 1006 screen px for the same one-second hold, slowest
  zoomed out and with the CPU slowed), and a diagonal was 1.41x faster.
- **Now:** the pan uses the real time between frames (capped at 0.25 s), the direction normalised, in screen pixels a second
  (`PAN_SPEED`: Slow 700, the old speed; Normal 875, the default; Fast 1050), the same at every zoom. Options "Scroll speed"
  (mouse-only, `localStorage` `rh-pan-speed`). Still only while the battle runs (not paused, not loading).
- **Cursors:** `tap()` is now `resolveTap(sx, sy, shift, alt)` (decides, changes nothing: `{ cur, run }`) and `run()`; every
  side effect (attack-ground aiming let go, double-click tracking, the wall sale) is in `run`. `hoverCursor()` runs each frame
  for a mouse over the battlefield (not while a button is held, nor under the menu) and sets `canvas.style.cursor` from the
  same `resolveTap`, so the cursor is the click's own order. `cur`: arrow (select, nothing, ping, placing), move (move, board,
  garrison, Service Depot, Ore Truck return, Engineer repair or bridge), attack (attack, attack move or ground aiming, enemy
  wall or house, Engineer capture), invalid (only where a click is refused already: attack move with no units, a full house).
  Four original 32 px drawings (`CURSOR_SVG`), made into 1x and 2x PNGs at launch (`-webkit-image-set`, else 1x). Not built on
  touch screens; touch input and all click bindings unchanged. Test: `tools/sim/pc-controls.js`.

## PC controls, pass 2: test build, harvest and attack-ground cursors, order markers (2026-12-02, not released, computers only, both modes, input and looks only)

Owner: a playable test build to compare Slow / Normal / Fast at different zooms and in a busy fight (W A S D stays the
default); mock-ups of harvest and attack-ground cursors from the order resolver; brief move and attack confirmations; what a
jump-to-last-alert key would take; middle-mouse drag, radar drag and wheel zoom in the help.
- **The PC test build:** `python3 scripts/build-single-file.py .build/index.html --pctest` (`RH_BUILD.pctest`), or
  `?pcproto=1` on a local copy. ui.js `PC_PROTO` turns on, in that build only: the two new cursors, the order markers, F6
  (cycle Scroll speed), F9 (a test fight at the middle of the screen: 20 a side, attack-moving through each other) and a
  readout (speed, zoom, fps). Published to its own private artifact, never to the owner's build, main or `claude/ra2`.
  The artifact: https://claude.ai/artifact/TsUDM4i4Fr7q9XtKfKpWfU (slug `d999906e-2be1-41a9-b981-aaa69d39aa03`), with
  every asset folder but the phones' `.etc` ground (a PC test).
- **resolveTap** now also returns `harvest` (only Ore Trucks selected, over ore you can see: commandMove sends them to that
  field) and `attackGround` (attack-ground aiming, an enemy or neutral wall). Outside the test build they show the move and
  attack cursors. Cursor art: harvest, a gold ground cell with ore and a scoop arrow (hot spot on the cell); attack ground, a
  red ground diamond with an amber cross.
- **Order markers** (art.js `ordMove`, `ordAtk`; ui.js `confirmMark`): a move, green chevrons closing on the spot round a
  small cell (0.5 s); an attack (unit, attack move, attack ground), red brackets closing on the target then two blinks
  (0.8 s), drawn with the selection brackets so the target's sprite never covers them. Elsewhere the old ring (`marker`).
- **Help:** Field Manual controls: Scroll (keys, Scroll speed, middle-mouse drag, radar click or drag), Zoom (wheel toward
  the pointer), Home (H), Cursor.
- **Jump to last alert (not built):** `notify()` (world.js) keeps no place, and "Our base is under attack" / "Ore Truck under
  attack" reach an online guest as text only (hooks.evaFor). Needed: the spot kept on the team when `notify` fires
  (`team.alerts`, last 5, plain data so saves keep it), sent with the guest's message, and a key in ui.js keydown
  (`centerOn`); a second press steps back through older alerts. H (home), P / Space (pause), W A S D, Esc are taken.


## PC controls, pass 3: pixel-art cursors and button icons, edge scrolling, steadier panning (2026-12-03, not released, computers only, both modes, input and looks only)

Everything new here is behind the PC test flag (`PC_PROTO`: `build-single-file.py --pctest` or `?pcproto=1`); production keeps
the Phase 1 SVG cursors and has no edge scrolling. Test build: the same private artifact as pass 2.

- **Cursors (ui.js `PIX`):** original pixel art drawn on a 32-unit grid with an automatic 1 px black outline, so each reads by
  shape on snow and on dark marsh. Move (green chevrons around a diamond), Attack (red gapped ring, ticks, yellow centre),
  Harvest (an Ore Truck carrying cyan ore), Attack ground (a flat red diamond on the ground with an amber X: aimed at a place),
  Unload at (a green arrow down onto a ground diamond, the Transport's drop), Invalid, and the arrow. 2x pictures for sharp
  screens are pixel-doubled. Outside the test build harvest and unload show Move and attack ground shows Attack.
- **Button icons:** ATTACK, ATTACK GROUND and UNLOAD AT carry the matching 16 px icon (`BTN_ICON`); a button waiting for its
  click is outlined in yellow (`.cmd-armed`, `aria-pressed`).
- **One resolver:** the cursor still comes from `resolveTap`; UNLOAD AT's aim now returns `unload`. Checked: enemy wall gives
  attack ground, own wall with nothing selected the arrow, a tank and an Ore Truck together over ore give move.
- **Attack brackets (art.js `ordAtk`):** drawn in the selection-bracket pass (above units) with a black, then light, then red
  stroke so they stay readable over red tanks, in WebGL and `?gl=off`.
- **Panning (`panStep`):** moves for the time since the press or the last frame, capped at 0.5 s, and once more on key release,
  so speed holds at 4 fps and a quick tap moves 875 x the time held. Diagonals normalised; divided by zoom; never while paused
  or with the menu open.
- **Edge scrolling:** pointer within 10 px of the battlefield's edge pans at the same speed; next to the top strip or sidebar
  it waits 150 ms first. Off over the HUD, with a menu open, the window in the background or a drag in progress. Options:
  "Edge scroll: on/off" (`rh-edge-scroll`, computers only).
  - **Fix (owner, 2026-12-04, PC test build first):** that version panned right at the seam between the battlefield and the
    sidebar, not at the window's right edge, and up and down only right at the window's edge. Now (ui.js `edgeDir`,
    `gameRect`, `edgePtr`) the zones are the four **outer edges of the game**: `gameRect` is the battlefield, the top strip
    and the sidebar together, measured each frame, so it is the browser window, the frame the game is embedded in, or the
    full screen. Each zone is `EDGE_PX` (10 CSS px) inside the edge; the right one is beyond the sidebar; the seam is no edge.
    The pointer is followed over the whole page (a capture `pointermove` on the window), not only the battlefield. Over a
    control (`EDGE_CTRL`: buttons, cards, tabs, the radar, support powers, the All powers panel) only the outer
    `EDGE_GUTTER` (3 px) pans, so the sidebar's controls never move the view. No waits: all four sides and the corners start
    at once and pan at `PAN_SPEED` (the same on every side; diagonals as before). It stops at once when the pointer leaves the
    zone or the page (`pointerout` without a `relatedTarget`, `mouseleave`), the window loses focus or is hidden, Options open,
    Edge scroll is off, or a button is held (middle-mouse drag pans by itself). Wheel zoom unchanged.
  - **Test:** `tools/sim/edge-scroll.js` (README).
- **Test:** `tools/sim/pc-controls.js` covers all of the above through the real mouse, keyboard and buttons.

## PC controls, pass 4: Options → Controls, order keys, control groups, Jump to alert, keys in the account (2026-12-04, not released, PC test build only, both modes, input only)

Behind `Keys.NEW` (keys.js; true in the PC test build: `--pctest` or `?pcproto=1`). Production keeps its keys (pan, H, P or
Space, Esc, F6) and ignores any saved bindings. To release: set `NEW = true` in keys.js (and drop the test-build wording in
the Field Manual rows), apply `supabase/settings.sql`, deploy the game server.

- **One list (src/keys.js `ACTIONS`):** id, name, group, default keys (main and alternate). The key handler in ui.js asks
  `Keys.action(key)`; panning asks `Keys.held(id, keys)`; the Field Manual's Controls rows print `Keys.binds(id)`; the Controls
  page draws from the same list. Keys are `KeyboardEvent.key`, letters lower case, so Shift does not change them.
- **Default key map:**

  | Action | Keys |
  |---|---|
  | Scroll up / left / down / right | W or ↑ / A or ← / S or ↓ / D or → |
  | Centre on home | H |
  | Jump to combat alert | J (new) |
  | Scroll speed | F6 |
  | Stop | X (new) |
  | Guard | G (new) |
  | Attack move | Q (new) |
  | Attack ground | F (new) |
  | Unload at | U (new) |
  | Select all units on screen | E (new) |
  | Pause | P or Space |
  | Cancel or deselect | Esc (fixed) |
  | Test fight | F9 (PC test build) |
  | Control groups | Ctrl+1..9 keep, 1..9 select, twice within 400 ms centres (fixed) |

- **Reserved (cannot be bound):** Tab, F5, F12 (browser), F11 (full screen), Enter (chat), Esc (always Cancel), 1 to 9 (groups),
  keypad numbers, modifier keys. Group keys are told by one test, `Keys.group(e)` (by `e.code`: Digit1-9 or Numpad1-9, so
  Shift+1 = `!` on a US keyboard is still group 1; else by `e.key`), used both by the Controls page and in play (review fix,
  2026-12-04); no binding with Ctrl, Alt or Cmd. Gameplay keys never fire with Ctrl, Alt or Cmd held, in a
  text field (chat, names), or while the Controls page waits for a key (it listens first, in the capture phase).
- **Order keys** go through the command buttons' own code (`runSelAct`, split out of the selection bar's click handler) and
  only when that button is on the bar (`selButtons`). Attack move is the AUTO picker's (`setAimMove`), now with the selection's
  units when there is a selection (none selected: every unit, as before). Select all on screen is a drag box over the whole
  battlefield (`boxSelect`: Ore Trucks left out when there are fighters). Esc now also lets go of an armed Attack ground, Unload
  at or Attack move. Order keys need the menu closed and are off for spectators and replays; they work while paused, as clicks do.
- **Control groups (`G.ctrlGroups`):** ids, so they save and work on an online guest's copy. Picking a group leaves out dead
  units and anything no longer this side's (captured) or scripted.
- **Combat alerts:** `notify(team, key, msg, cooldown, at)` (world.js) now passes the spot for Our base is under attack, Ore
  Truck under attack, Explosive charge planted, Unit lost and Structure lost; `say` → `hooks.eva(msg, x, y)`. ui.js keeps the
  newest five in `G.alertLog` (plain data: saved). J goes to the newest, each press within 10 s steps back, then round again; a
  new alert, or a new or continued battle, starts from the newest. Online the host's 'e' event carries the spot
  (`['e', msg, x, y]`, netcore.js) and the guest passes it on (net.js). **The game server must be redeployed** for server
  battles to carry the spot (phone-to-phone uses the host phone's netcore.js; an older server sends lines without a spot,
  so J has nothing until it is deployed). Older guests ignore the extra fields.
- **Controls page** (Options → Controls; `#controlsBtn`, `[data-panel=controls]`, `#kbPage`): every action with its main and
  alternate key; click a key and press the new one; Esc cancels; Backspace clears; a reserved key says why; a key already used
  asks "Swap them?" naming the other action (Swap gives that action this one's old key; Cancel changes nothing); Reset to
  defaults; the mouse listed read-only.
- **Saving, per account (review fix, 2026-12-04):** `localStorage['rh-keys:<user id>']` for each account and `rh-keys` signed
  out, each `{ at, binds }` (only actions changed from their defaults), at once. `Keys.scope` is whose keys are in use; on
  every sign-in, sign-out or account switch (`Account.onChange`) `useScope` loads that slot, forgets any save waiting and counts
  a new generation; every answer from the account is dropped unless it is for the same account and generation (`call`), so a
  late answer for account A is never applied after switching to B, and A's keys are never sent to B. Signed-out keys are
  never sent anywhere. Signed in: on every change `set_keybinds(p_binds, p_at)`, at load and at sign-in `my_settings()`; the
  newer of the two (by `at`) wins both ways. Offline or failing: the keys keep working here, and it is sent on the next
  change, sign-in, load or the browser's `online` event.
- **Server clock (review fix):** both functions return the server's `now`; keys.js keeps the difference (`skew`) and stamps
  edits with the server's time as this computer reckons it. The server never keeps a stamp later than its own now
  (`least(p_at, now)`), so a computer whose clock runs fast cannot block later edits from others; a row already stamped in the
  future counts as written at its `updated_at` and is set back to that on the next save, so it recovers. A local copy
  stamped in the future counts as now.
- **Sync state on the page (`Keys.status`):** signed out (kept on this computer only, separate from any account), saving,
  synced, updated from the account, offline, error with its HTTP code, and refused (the server kept another edit or refused
  the shape). The keys keep working here in every case.
- **Key repeat (review fix, PC test build):** a held key's repeats are ignored (ui.js keydown, `e.repeat`) except the scroll
  keys, so holding Q arms Attack move once and holding 1 picks group 1 once without centring; two real presses still centre.
  A repeat keeps the first press's modifier rules: with Ctrl, Alt or Cmd held a held arrow never pans (fix, 2026-12-04).
  The Controls page ignores repeats too. Production as before.
- **Supabase (`supabase/settings.sql`, not applied):** table `player_settings` (user_id, keybinds jsonb, keybinds_at bigint),
  RLS on and no direct access; `my_settings()` (returns jsonb `{ binds, at, now }`; dropped and recreated since the return
  type changed) and `set_keybinds()` (returns `{ binds, at, now, saved }`) security definer, own row only, signed-in only (anon
  has no execute); set_keybinds keeps the newer edit and checks the shape (an object of at most 64 arrays of up to 2 strings
  of up to 16 characters, under 4 KB). Checked on a local Postgres 16: runs twice cleanly over the old version, older edit
  refused and the kept keys returned, a fast-clock stamp is held to now and a later edit wins, a future-dated row reads as its
  write time and the next edit is kept, malformed and signed-out saves refused, anon denied.
- **Test:** `tools/sim/keybinds.js` (see tools/sim/README.md).
## PC controls, pass 6: the tabbed sidebar (2026-12-04, not released, PC test build on computers only, both modes, looks and input only)

Behind `TABS_ON` in ui.js (`= FIX_UI`: the PC test build on a computer; body class `pc-tabs`). Touch screens and production keep
the two columns (`#stripL`, `#stripR`). A layout after the classic sidebar of the second Red Alert, in Red Horizon's own gunmetal
art: top to bottom the radar, REPAIR and SELL (`#fixBar`, pass 5), four tabs (`#tabBar`), the open tab's cards in a grid of two
columns (`#tabGrid`, scrolls; the arrows under it scroll it), the support powers in a fixed row (`#powerRow`), AUTO and the arrows.

- **Tabs (`tabTypes`):** cut from the same lists as the two columns (`stripTypes`), so availability, prerequisites and order
  are unchanged. **Build:** the `structure` queue's structures (economy, power, tech, production). **Defense:** the
  `defense` queue's structures and the walls and gates (`wl:`). **Infantry:** the `infantry` queue's units. **Vehicles:**
  the `vehicle`, `heli`, `jet` and `naval` units, under a heading per producer (War Factory, Helicopter Base, Airfield, Naval
  Yard, Sub Pen: `.grp`).
- **Same cards, queues and handlers:** a tab only chooses which cards `rebuildStrip` draws into `#tabGrid`; the clicks
  (`cameoAction`), right-click and hold (`cameoCancel`) and the state loop in `updateSidebar` (cost, count, progress,
  READY, ON HOLD, QUEUED, dim) are the ones the columns use. Switching tabs touches no queue and leaves `G.place` alone, so
  production and placing go on. Each tab keeps its scroll position.
- **Tab marks (`tabState`, from the queues, not the cards):** a thin progress bar while its queue works (amber on hold);
  a structure ready to place puts a small blinking green light in the corner of its tab, and its word turns green, while
  the tab is not open (the ghost warmed up as the card would). Build and Defense run at the same time, as before (two queues).
- **Revision (owner, 2026-12-04, from the first test copy):**
  - **Radar** shorter: square like the map, `min(100%, 15vh, 150px)` wide and centred (108 px at 720 px tall, 150 px from
    1000 px). Its clicks and drags work on its box as before. REPAIR and SELL right under it.
  - **Tabs** carry the words Build, Defense, Infantry, Vehicles (no pictures); the open tab is solid gold with dark text.
  - **Cards:** the picture, then a name strip of up to two lines (mixed case, 10 px: "Advanced Power Plant" and "Mobile
    Outpost" read in full); the cost always in the picture's top right, the count top left; progress as the clock over the
    picture plus a bar along its foot; READY (green), ON HOLD (amber) and QUEUED as tags at the foot of the picture, the
    card framed green when ready and amber on hold. Rows 58 px (76 px on big screens). 11 cards in view at 1280x720 where
    the first copy had 10.
  - **Width:** 200 px (was 176), 236 px when the window is at least 1600x900, so the tab words and two-line names fit.
  - **Quieter:** plain dark ground under the cards and thin frames; the steel look's diagonal stripes, rivets and bevels
    (lookfx.js `lk-steel`, injected after style.css) are overridden for the grid and the powers by ID selectors.
  - **Support powers:** a framed group headed SUPPORT POWERS above AUTO (which stays where it was), icons four to a row.
    Hovering one shows a tooltip beside the sidebar (`tipShow`, `#sbTip`): its name, what it does, and "Ready: click, then
    pick the spot" or "Charging n%, ready in m:ss" (kept up to date while shown); the browser's own title is dropped there.
- **Online:** nothing new is sent: the cards call the same `startProduction` / `cancelProduction` a guest already sends.
- **Fix found on the way:** a new battle reset the card signatures without the tab ones, which left the grid empty (fixed in
  both resets).
- **Test hooks:** `__ps.setTab`, `__ps.tab`, `__ps.stripTypes`.
- **Polish (owner, 2026-12-04, second pass):**
  - **Card pictures** (`tabCameoURL` in art.js; the model choice shared with the usual cameo through `cameoModel`): 88 x 44,
    drawn at 2x and shrunk smoothly, the model as large as the picture allows (up to 1.6x its cameo size, 1.25x for
    structures), centred on a plain radial gunmetal ground (blue for ships and yards) with a soft shadow, drawn brighter
    (`brightness(1.2) saturate(1.12)` where the canvas has filters). Walls and powers keep the usual cameo. Rows 67 px (78 px
    on big screens): picture 43 px, name strip 24 px.
  - **Corners and edges:** count top left, price top right, progress a 4 px bar along the picture's foot (the darkening
    clock is gone from the grid). Tags sit just above that bar, clear of the price and the name: READY green, ON HOLD amber,
    QUEUED slate. The card at work gets a blue frame, a ready one green, one on hold amber.
  - **Dim means "cannot be ordered now"** (the tabbed sidebar only): another structure in the same queue (the queue takes one
    at a time), or for units QUEUE FULL (`QUEUE_MAX`), MAX (`max` reached) or PADS FULL (`padRoom`), each named in the tag.
    Another unit in the queue no longer dims the rest (they can be queued). Touch screens and production dim as before.
  - **Tabs:** the open tab solid gold; a closed tab with a structure ready: one small green light in its corner (its word
    green); a tab at work: a thin bar along its foot (amber on hold), never the light.
  - **Support powers tray (`updateTray`):** a fixed height (59 px: heading and one row of four slots) above AUTO. Up to four
    powers fill the slots; past four, three slots and MORE ("+n", and a green "n ready" when powers it hides are ready).
    MORE opens the **All powers** panel (`#powerMore`, `openMore`; the tray keeps its SUPPORT POWERS heading, which is why
    the tray's powers show in the list too) above the tray, its right edge on the tray's and at least 248 px wide (on the
    200 px sidebar it reaches left over the battlefield, so "Paratroopers" never breaks), over the grid (the grid does not move
    or shrink). It scrolls when taller than the room up to the top strip; Esc, a click elsewhere or MORE again close it.
    Each row has four columns: icon, the name (it may wrap between words), the state in a column of fixed width (READY or
    charge %), and the pin. The first three are one button that uses the power, the pin is a button of its own. Picking a
    ready power closes the panel as its targeting starts (the battlefield is clear for the target click); picking one that is
    charging leaves the panel open (`cameoAction` says it is not ready). Esc calls targeting off; a right-click on a row calls
    off that power's targeting (`cameoCancel`).
  - **Pins (apart from being in the tray):** "In tray" under a name says the power shows in the tray, pinned or not; the pin
    says whether it is pinned (pressed: solid gold, `aria-pressed`, labelled "Pin <name> to tray" / "Unpin <name> from tray",
    tooltip "Pin to tray" / "Unpin from tray"). A click on a pin changes the pin and nothing else (the panel stays, no power
    starts). Pins are on a slot's corner (on hover; always once pinned) and on every row. Pinned powers take the first slots
    in pin order, then the rest in their usual order, so nothing moves as charges run. At most three (the slots MORE leaves).
    Kept on the device across reloads: `localStorage['rh-power-pins']`, a list like `["pw:bomb"]`.
  - **Tooltips (`tipText`):** name, what it does, "Target: ..." and the state: "Ready: click, then pick the spot",
    "Charging n%, ready in m:ss" (the time at half speed on low power, said so), "Needs an Airfield", "Needs its upgrade at the
    Tech Center", or for Air Assault "Needs a transport helicopter" / "Needs n idle infantry by a Barracks". The same tooltip on
    the panel's rows, in the same order (effect, target, readiness), then whether it is pinned. A power without words in
    `POWER_TIP` may carry `does` and `target` itself.
- **Test:** `tools/sim/pc-sidebar.js` and `tools/sim/pc-powers.js` (README). Screenshots: `tools/sim/pc-sidebar-shots.js`, kept in
  `plans/img/pc-sidebar-*.jpg` and `plans/img/pc-powers-*.png`.

## PC controls, pass 5: the structure panel over the structure, Repair and Sell modes (2026-12-04, not released, PC test build on computers only, both modes, input and looks only)

Behind `FIX_UI` in ui.js (`PC_PROTO && !isTouch`: the PC test build on a computer). Touch screens and production are as before.

- **The structure panel (`placeSelbar`, every frame):** one structure selected (yours or not), the selection panel (`#selbar`,
  class `anchored`, a compact style) stands just above it on the screen, centred on it, 6 px clear; just below when there is no
  room above. It follows the structure as the view pans and zooms, is kept on the battlefield (`fieldRect`: under the top strip,
  left of the sidebar; above the console in a portrait window), and is hidden (`visibility`) while the structure is off the
  battlefield. Deselecting or the structure's end hides it as before (`updateSelbar`). Its buttons are DOM buttons over the
  canvas, so a click on them never reaches the battlefield. A units' panel keeps its place at the top left.
- **No REPAIR or SELL in the structure panel** on computers in the test build (the touch panel keeps both). Before this,
  the desktop panel still had them (`selButtons`); RALLY, NO RALLY, PRIMARY and UPGRADES stay where they apply.
- **REPAIR and SELL by the radar (`#fixBar`, a row of its own under the radar, `body.pc-fix`):** shown in a battle you
  command, not when watching, in a replay or after the end.
  - **Repair mode:** the wrench cursor over a structure of yours that is built, not being sold and damaged (or already
    repairing: a click stops it); a click there toggles its repair (`setRepair`) and the mode stays on for the next.
    Anything else shows the no cursor; a click there says why and does nothing.
  - **Sell mode:** the dollar cursor over a structure of yours that is not the Construction Yard and not already being sold.
    The structure under the pointer is outlined red with "SELL FOR $n" (`sellValue`: half its price times its health, as
    world.js pays). The first click picks it ("CLICK AGAIN: SELL FOR $n"); a second click on it within 2.5 s
    (`SELL_WAIT`, as the touch panel's CONFIRM) sells it (`sellStructure`) and ends the mode; a click sooner than 600 ms
    (`WALL_SELL_GAP`, a double click) does nothing. The button pulses red, the battlefield gets a red frame and a bar at
    the top says which mode is on (`#modeTag`).
  - **Ending a mode:** Esc, a right-click, the lit button again, the other mode's button, or any other aimed order (ATTACK
    GROUND, UNLOAD AT, Attack move, RALLY, placing a structure or wall, a power: `endFix`). A mode cancels a waiting attack
    ground, unload or attack move.
  - **Online:** `setRepair` and `sellStructure` are the same commands a guest already sends (netcore.js `COMMANDS`); the host
    and server check them as before (own structures only).
- **Cursors and icons:** `repair` (a wrench) and `sell` (a dollar sign) added to the pixel-art set (`PIX`); the buttons carry
  the same pictures (`ICON_ONLY`).
- **Test hooks:** `__ps.bldBox`, `__ps.fieldRect`, `__ps.fixMode` (read only).
- **Test:** `tools/sim/pc-buildings.js` (see tools/sim/README.md). Screenshots: `plans/img/pc-buildings-*.png`.
## Saved games: three slots and saves in the account (2026-12-02, not released, single player skirmish only)

Owner's picks (2026-12-02): keep the autosave and add **manual slots** (three), and when signed in every save follows the
player to their other devices **automatically**; the newer copy of a slot wins.

- **Slots:** `auto` (the autosave, IndexedDB key `skirmish` as before) and `1` to `3` (keys `slot1`..`slot3`), each with a
  `-meta` summary. `SaveGame.save(view, slot)`. Meta now also carries `slot`, `gid` (the battle: `G.saveId`, made at its first
  save and kept in G, so a slot and the autosave of the same battle share it), `device` (`Report.device`) and `uid`.
- **Menu:** "Saved games" on the main menu, "Save or load" in a skirmish's pause menu (hidden online and when watching):
  the menu page `data-panel="saves"` (index.html), drawn by `renderSaves` in ui.js. Save here / Save over (slots only, pause
  menu only), Load, Delete. Overwriting, deleting and loading over a battle under way take a second tap. Continue still picks
  up the autosave, from the account if that copy is newer ("from your account").
- **Account copies (supabase/saves.sql, applied 2026-12-02):** the private bucket `saves`, file `<user id>/<slot>.rhs`
  (gzip of a line of JSON `{ meta, cam }` then the frozen G; a 3 minute battle is about 80 KB), and the table `saves`
  (`user_id, slot, meta`), both readable and writable only by their owner. Every local save is uploaded after it is written
  (one upload a slot at a time, the newest waiting replaces an older one). `SaveGame.list()` merges the device's and the
  account's copies, newer wins, and sends up a device copy the account lacks or has older (a save made offline, signed in as
  the same account). Needs CompressionStream (iOS 16.4+); without it saves stay on the device.
- **Gone:** a finished battle (win, loss, quit, new skirmish: `SaveGame.clear`) tombstones the account's autosave only if it
  holds that battle (`gid`); Delete tombstones the slot. The row stays as `{ gone, gid, at }` and the file is deleted, so
  another device holding an older copy of that battle drops it at its next list. Deleting the account deletes the files first
  (profile.js `deleteAccount` calls `SaveGame.wipeCloud`); the rows go with the user (cascade).
- **Match reports:** `match_end` only takes the device that started the match, and a slot may hold a battle already finished,
  so only the autosave continued on the device that made it carries on its match (`Report.resume`); any other load starts a
  new match.
- Test: `tools/sim/cloud-saves.js` (two devices, fake Supabase); `save-load.js` still covers the local save itself.

## Community site (`community/`, 2026-12-02, branch `claude/community-site`, draft PR, not released)

- Static pages at `/community/` beside the game (which stays at `/`): home, gallery, game updates (from `RELEASES`), Windows and
  macOS downloads (GitHub Releases API), tester bug board with screenshots, leaderboard (`get_leaderboard`), players and public
  profiles. Shared `community/assets/site.js` and `site.css`; no build step, not in `sw.js` `FILES` or the desktop app.
- Reuses the game's sign-in from `localStorage` (`ps-auth`), so it must stay on the game's origin.
- Public profiles and the bug board: `supabase/community.sql`, applied 2026-12-02. Profiles are public by default (owner: the game
  asks for no personal information); players can hide theirs on their community player page. Player screenshots in the gallery are not built. Hosting: GitHub Pages (`main`) and the Cloudflare Pages project `red-horizon`
  (connected in the Cloudflare dashboard, previews on every PR at `<branch>.red-horizon-6fk.pages.dev`). More, and how to test:
  `community/README.md`.
- **Gallery** (2026-12-02): 12 battle screenshots in `community/shots/` (owner picked them; real computer battles, sidebar cropped),
  and player screenshots: shared from the gallery page, approved by the owner on the same page (`gallery_shots`, bucket `gallery`,
  `supabase/community.sql`). How both work: `community/README.md`.
- **Share screenshot in the game** (2026.12.03): the battle menu's Share screenshot (`shareShotBtn`, shown in a battle, replay or
  watch) opens the `share` menu panel. ui.js calls `draw()` itself (frame() keeps the last picture while the battle is paused
  under the menu) and copies the WebGL layer `#gl` and the page canvas `#game` at once (WebGL keeps no picture between frames,
  `preserveDrawingBuffer` false); `src/share.js` (`ShareShot`) shrinks it to 1600 px and about 400 KB JPEG and sends it like the
  gallery page (bucket `gallery`, `submit_gallery_shot`), so it waits for the owner's approval. Signed out: a Sign in with Profile
  button. Tested in headless Chromium with WebGL and `?gl=off`; not yet on a phone.
- **Community site button** (main menu, under Credits, 2026-12-02): opens `community/` beside the game on GitHub Pages and
  Cloudflare Pages, else (the Windows and Mac apps, the claude.ai artifact) https://trdaniels90.github.io/mobile-rts/community/;
  always a new tab or the system browser, so a battle is never left. `communityBtn` in ui.js.
- **"Page cannot be reached" on Cloudflare** (fixed 2026-12-02): Cloudflare redirects `x.html` to `x`, and sw.js answered page
  loads with the redirected response, which browsers refuse. Links now have no `.html`, sw.js skips `community/`, and a
  redirected page load gets a real redirect (`Response.redirect`).

### Leaderboard maps and the Stats page (2026-12-03)

- **Leaderboard map:** `get_leaderboard` (schema.sql) returns `map` (`stats->>'map'`; co-op: the battle's). Changing the result
  type needs `drop function` first. Games reported before maps were kept show "–". The game's own board (report.js) ignores the
  column; showing it in the game too would be a game release.
- **Stats page** (`community/stats.html`, nav "Stats"): one call, `community_stats()` (community.sql, security definer, anon can
  call) returns jsonb: `totals`, `maps`, `sides`, `difficulties` (skirmish only), `modes`, and `top_kills`, `top_play`, `top_wins`
  (public profiles only, opt-out respected). Matches under 30 s are left out. Kills are each reporting side's `killed`.
- **Map names** for the site are in `MAP_NAMES` in `community/assets/site.js`: add a new map there as well as in `src/maps.js`.

## WebGL lost mid-battle in the match report (2026-12-03, after 2026.12.03, not released, both modes, reporting only)

A co-op on Berlin (2026.12.03, two Windows PCs on Intel graphics): one player's screen flashed white about 4:34 in. Their row
(`afe7ddbd`, Intel UHD 630) showed freezes of 1.5 s and 0.5 s at 274-277 s, then ground tiles drawn the 2D way (`tiles` 41,
then 5; 0 before) and 58 -> 38 fps: a graphics driver reset that lost the WebGL context. The game went on the 2D way (the
12-02 fix kept structures drawn). But `frames.gl` is `GLR.on` (what was asked for), still 1 after a loss, so reports could not show it.
- gl.js `lose(why)` sets `GLR.lost` (`why`, game time `t`, `match` id, count `n`) on a lost context and wherever a stage throws
  and turns WebGL off (ground, list, present). report.js `frameStats` sends `frames.glLost`: `{ t, why, n }` if it happened
  in this match, `{ before: 1, why }` if in an earlier battle on the same page (still drawing the 2D way).
- Query: `select id, started_at, stats->'frames'->'glLost', stats->'frames'->>'gpu' from matches where stats->'frames' ? 'glLost'`.
- WebGL is not brought back after a loss (a reload, or Save and leave then continue, does). Owner, 2026-12-03: decide on
  restoring it once `glLost` shows how often it happens.
- Check: `tools/look/gl-lost.js` (no `glLost` before the loss; after it `{ t: 10, why: 'context lost', n: 1 }`, no errors).

### Live battles and replays on the community site (2026-12-03, needs a game release)

- **Game links** (ui.js, after the Replays button): `?watch=CODE` opens Play online and takes a spectator's place in that
  server battle (`Net.join(code, true, true)`); `?replay=<uuid>` opens Replays and plays it (`Replay.watch({ id })`). Both
  are taken out of the address at once (`history.replaceState`), so a reload goes to the menu. Tested: the replay link
  plays, and `?watch=` against a local server (a copy of `tools/sim/spectate-late-ui.js` going straight to the link) passed.
- **Site:** `RH.watch(query, title)` (site.js) opens the game from `../` in a full-page window (iframe) only when pressed:
  a live battle has 2 spectator places (server.js `SPEC_MAX`), so the home page never joins on its own. "Live now" on the
  home page reads the server's `/rooms` (battles under way: `battle` is a number) every 30 s. `community/replays.html` reads
  table `replays` (anon select; it does not ask for `device_id`), 25 a page, Watch per row.
- Watching live needs the game on `main` and the server to be the same version (they are after every release).

### Coming soon slideshow (RA2 preview) on the community home page (2026-12-03)

- Owner: "a coming soon slide show window on the main page with our RA2 concept art, models and maps that constantly get
  worked on". `community/index.html` reads `preview/slides.json` and its files from the `claude/ra2` branch through
  raw.githubusercontent.com (public repo; cached about 5 min), so RA2 sessions add slides there with no site release
  (`preview/README.md` and a line in that branch's CLAUDE.md). Nothing from RA2 is merged here: only the site reads it.
- Pictures every 7 s; a clip (`.mp4`) plays to its end (30 s at most). raw serves `.mp4` as octet-stream with nosniff, so
  clips are fetched and played from a `video/mp4` blob. Arrows, dots, swipe; pauses under the mouse. Hidden if the list
  cannot be read. First set (9): Ore Truck concept, Mammoth model, Light Tanks, APCs, battles, three iPhone clips.
- **Pictures only** (owner, 2026-12-03: "Remove the videos from the RA2 coming soon slide show"): the clips were taken out of
  `preview/` (9 pictures, Copper Bluffs included). The page still plays an `.mp4` if one is listed; don't add any.

### Late spectators get the whole build order (2026-12-03, online only; the server must match)

- Owner: "when spectating games live can the spectators also get the build order and all that from the replays". The
  observer panel (replay.js `Observer`) already showed live spectators credits, power, kills, what is being built and the
  build order, but one who came in mid-battle only saw builds from when they came.
- world.js `logBuilt` keeps `G.log.built` ([time, side, type, 'bld'|'unit']: structures placed, units finished, after
  0.5 s). server.js sends it as `{ k: 'built', list }` to a late spectator when they have loaded (with the full snapshot);
  net.js gives it to `G.obsBuilt` with the next whole snapshot, and the Observer seeds each side's build order from it.
- Test: a co-op battle (2 raw players v AI, 4x speed), a spectator joining at about 2:00 through `?watch=`: the computer's
  build order runs from 0:08 (Power Plant). A copy of `tools/sim/spectate-late-ui.js` (scratch), all checks passed.

### Observer panel on phones held upright (2026-12-03, looks only, online spectators and replays)

- A tester "couldn't see the build order and ore amount spectating a live match". In portrait the spectator rule
  (`body.spectate #sidebar`: areas "radar" / "strips") stacked the panel under the radar in the console's two columns, so it
  was 2 px tall. Now in portrait the console is "radar strips" side by side, 230 px tall (`--cons-h`). On short landscape
  screens (max-height 500 px) the ore stays and only the losses are left out. Checked with Watch AI vs AI
  (`__ps.diagStart`) on iPhone 13 portrait and landscape.

## Motion smoothness probe and A/B flags (2026-12-03, not released, diagnostics only, both modes)

Investigation of "motion feels less smooth than RA2 though the FPS looks fine"; the full write-up is `plans/motion-smoothness.md`.
- `?motion` (ui.js `MOTION`, `motionRow`): one row per game frame in `window.__motion.rows`: rAF time and gap, update and draw ms,
  steps run and Smooth's fraction, the camera's and a tracked unit's drawn screen position in device px (rounded as drawn:
  `frameRound` for sprites, the blit's rounding for the camera) and unrounded. Off: one `if` a frame.
- `?motionrs=N` (gl.js `RSQ`, 1-4): the WebGL frame N times the view's size, so sprites sit on a grid N times finer. A/B only;
  costs N² frame pixels.
- `?glide=lin` / `glide=lin150` (net.js `GLIDE_LIN`): an online guest moves units in a straight line to each snapshot over
  120 ms (or the number given) instead of easing toward it. A/B only.
- Tests: `tools/sim/motion.js`, `motion-online.js`, `motion-stats.js` (README).
- **Preview links** (a private claude.ai artifact; only a plain `#name` reaches the page there): `#motiontest` (1x), `#motiontest-2x`,
  `#motiontest-3x` (same as `?motionrs=N`), `#motiontest-netsim` (simulated online drawing), `#glide-lin` / `#glide-ease` (the live
  switch in real online battles). `#motiontest` (ui.js `MT`, `mtTick`) starts a fixed battle (Bridge, seed 7, no computer players,
  whole map shown, the game's own zoom for the window), runs it on to 21 s of game time at once (so gl.js `frameTick` may step the
  frame down), then 7 s of one tank driving and turning with the camera still and 16 s of a 30 v 30 fight with scripted W A S D
  pans, and shows a card: frame gaps (median, p95, p99, worst), GPU ms where the browser times it, draw and update p95, the frame
  scale, pixel ratio and lighter light before and after (DROPPED if either scale fell), and for the tracked unit the share of
  frames it was drawn still while it moved. Copy results / Run again.
- **Frame rate:** `#motiontest-60` is the 1x test in the 60 fps mode, set before the first frame (ui.js `full60`), whatever was
  saved; every other `#motiontest` link sets the default 30. Neither is saved. The card prints the mode and whether it is in
  effect (only touch screens skip frames; a computer draws every frame in either). Checked on an iPhone 13 profile with 60
  saved: 60 of 120 screen frames drawn on `#motiontest`, 120 on `#motiontest-60`.
  In the motion test the link's mode also overrides diag.js's saved 30 FPS cap and 60 FPS flags (`skipFrame`; the normal game
  keeps them). The card's "browser rAF" line counts every requestAnimationFrame callback (`loop`, `MT.cad`) against the frames
  drawn, and says whether the game skipped any and why (`skipWhy`): callbacks near 30 a second with no game-side cap means the
  limit is the browser or web view (a claude.ai artifact runs in a cross-origin frame; Low Power Mode also halves it).
  Checked (iPhone 13 profile, diag 30 FPS cap saved, even 60 Hz): `#motiontest-60` 60 callbacks, 60 drawn, no cap;
  `#motiontest` 60 callbacks, 30 drawn, cap "30 fps mode".
- **Same art on every link:** `#motiontest` forces HD off (art.js `HD`). With `?motionrs` the art's own detail is still drawn for 1x
  (art.js `FRAME_ART`, `artRound`: HD limbs, plates, wheels), the ground and the frame are not smoothed, and the ground shader reads
  each view pixel's middle (gl.js `uQ`), so only where things sit (and the light, a little finer) differs. Checked: a still scene
  differs from 1x by about 1 level in 255 on average.
- **Simulated online** (ui.js `NETSIM`): instead of Smooth, every unit's x, y, face and turret are taken from the battle 10 times a
  second and drawn eased (as `guestStep` now) or glided over 120 ms, live switch; true values put back after drawing.
- Found: the camera and frame delivery are even; units are drawn on a grid of zoom x DPR / frame scale device px (3 px at the
  default PC zoom 3, DPR 1, HD off), so a driving tank is drawn in the same place on 33% of frames at 60 Hz (71% at 144 Hz);
  online, the guest's ease makes units run 0.5x to 1.8x their speed in a 10 Hz pulse.
- **units2x prototype** (`#motiontest-units2x` / `?units2x`, gl.js `U2`, `unitLayer`; owner asked for it 2026-12-03): the frame,
  ground and light stay at 1x; only units go on a layer twice the view's size. art.js `drawUnitBody` sets `GLR.u2on` and
  `FRAME_RS = 2` while it draws a unit (body, turret, shadow, ground ring, muzzle flash), so those quads are tagged (`pushU2`) and
  placed on half frame pixels. The 1x scene is drawn without them and lit as usual. Then the layer gets the 1x ground's depth
  (`blitFramebuffer`, nearest, so hills hide units along the 1x ground's own edge). It is drawn from the first unit quad on: unit
  quads as usual, later 'source-over' quads (trees, buildings in front, smoke) as erasers (blend 4: ZERO, 1 - src alpha), and
  added or multiplied ones left out. It is lit by FS3 with `uLayer` (same light buffers, alpha kept, premultiplied). The pass
  that goes over the light (shroud, lamps) is drawn into the layer too, so it still covers units. present lays the layer over
  the frame. Setting `u2on` flushes the canvas bits so they keep their own tag.
  Measured (virtual 60 Hz, Bridge, zoom 3, DPR 1): one tank is drawn still on 1.3% of its moving frames (1x 33%, 2x frame 1.3%);
  units against the ground in the fight: 1.0% (1x 29%, 2x 0.7%). Stills against 1x: only half-pixel edges round units differ
  (tanks behind trees, a barracks and the shroud match). Bridge's steepest ground is at the map's edge under shroud, so hill
  occlusion was not seen directly. Known limits: translucent smoke over a unit cuts it partly away rather than tinting it, glows
  over a unit go under it, and health bars and selection stay on the 1x grid. Cost: the 1x frame plus a 2x layer that holds
  only units (scene, depth copy, one light pass that skips empty pixels, one composite); no real-GPU timing yet.
- **1x subpixel experiment** (`#motiontest-subpixel`, or `?motionsubpixel=1` in a normal match with HD off): ground-unit
  pictures keep fractional view positions and use the soldier shader's sharp bilinear sampling. The hull, turret and cast
  shadow share the same translation. The quads stay in the scene's existing depth tests and draw order. Terrain, lighting
  and the framebuffers stay at 1x. The card reports the unit's anchor motion. Compare the actual image and busy-fight frame
  gaps with `#motiontest` and `#motiontest-default`. Try it on integrated graphics and iPhone before changing the default.
- The automatic scale drop now happens before the ground pass, so ground colour, depth and sprite placement all switch
  together on the same frame.

- **Pass 2 (2026-12-03, after 80604a4; diagnostics, plus two late-game stutter fixes for both modes):**
  - **Online glide.** `tools/sim/glide-model.js` runs the real simulation (a Medium Tank on Bridge: straight drive, 90 degree
    turn, U-turn, halt, start from rest), takes snapshots every 0.1 s, sends them over a modelled network (perfect 70 ms;
    jitter 40-100 ms; late: jitter plus one in eight held 180 ms; loss: one in ten dropped) and draws them at 60 Hz with
    net.js's maths. Straight drive, drawn speed CV (lower is steadier): perfect ease 0.40 / steady 0.07; jitter 0.43 / 0.23;
    late 0.77 / 0.71; loss 0.57 / 0.48. Lag behind the truth the same (about 185 ms; 220 with late snapshots). Response: a
    start is seen 17 ms later with the glide (150 against 133 ms), a halt settles 15-35 ms sooner (283-300 against 317-333).
    Turns: no corner cutting either way (under 0.5 px off the track). Late and lost snapshots: the glide stalls as often as
    the ease (22% against 18% of driving frames under a quarter speed), because it arrives and waits. Two candidates tried
    in the model only: carrying on at the last speed for up to 60 ms (stalls 22% -> 13%, loss 11% -> 3%, but overshoots
    2 px on turns and stops) and a play clock 150 ms behind (late CV 0.40, loss 0.22, but 85 ms more lag). Real match
    (`motion-online.js`, game server in process, localhost, `VW=480 VH=270` and `gl=off` so the container draws 60 fps):
    tank speed CV 0.52 ease / 0.32 steady, drawn still on 36% / 23% of frames (2 px grid). Kept opt-in (`#glide-lin`).
  - **Late-game motion test:** add `-late` to any motion test link (`#motiontest-late`, `#motiontest-default-late`,
    `#motiontest-subpixel-late`, ...): both sides hard computer players, run on for 9 minutes of game time while loading
    (ui.js `MT_LATE`; Math.random seeded and world.js `clockFix` holding path finding's clock, the battle paused between
    slices), then the same tank and fight parts. Close to the same battle on every link (208-233 units at 9 min in the
    container: the page still adds a little variation). `tools/sim/motion-card.js <repo> <hash>` runs a link and prints
    the card and slowest frames (`BASE=http://...` to use the baked sheets; a `file:` page renders sprites live).
  - **Late-game stutter 1, path finding (both modes; the server should match):** a computer unit guarding a cell shut in
    by buildings or walls (a one-cell pocket) searched its whole region (12,500 cells, 20-45 ms) each time it asked. world.js
    `pocketOf` (up to `POCKET_MAX` 48 cells) spots such a goal and `findPath` heads for the nearest open cell outside it;
    a search that got no nearer than its start is remembered for that cell (`pathMemo.fail`). Node, 9-minute hard AI
    battle plus 60 units fighting in the middle (287 units, 1,440 steps): step p99 31 -> 15-17 ms, path searches over
    8 ms 33-46 -> 0-4, path time on the worst steps 24 -> 4 ms.
    Two holes the owner found on 98787ce, fixed (world.js `pocketExit`): with two sealed pockets side by side the
    replacement goal could be inside the second one (a full search again, 14,001 cells); now a candidate in another
    sealed pocket the unit is not in is passed over (up to 8 tries; if all are sealed, the old full search), and the
    retarget happens before the dead-end memo so its keys are the goal searched for. And an expired memo of an empty
    route was never renewed (`!fm`), so every later call searched; now a fresh failure renews it unless it would overwrite
    another unit's fresh memo that leads somewhere. A candidate in a big region may still be across water from the unit:
    only the search can tell. Test: `tools/sim/path-pockets.js` (on 98787ce: 12,899 cells searched, and a search every call
    after expiry; now 12 cells and none). Late fight, three runs: step p99 13.7 / 15.2 / 14.4 ms, searches over 8 ms
    0 / 2 / 0 (the two: a 105-cell APC route across the map, 10 ms). The remaining worst step (65-70 ms) is the damage-hole
    warm-up below, which only a bare headless run has; the server now does it at start.
  - **Late-game stutter 2, game server only:** models.js `damageSpots` (where a structure's damage holes go) builds the
    structure's model, 40-105 ms a type on the server (no models there), and every room has its own scripts, so each
    battle paid it again as types appeared (world.js `structureDamageFx` warms one a second): a stall of the whole server
    loop, so every room's snapshots came late. server.js works them out once at start (`DMG_SPOTS`, about 1 s) and gives
    them to each room. In a browser it is 6-13 ms a type (models are already built). Needs a server deploy.
  - **Render modes, late game** (container: headless Chromium 158, SwiftShader, 1280x720, DPR 1; the GPU is software, so
    frame gaps are not evidence for real hardware): fight frame gap median / p95 / p99: 1x 67 / 100 / 117 ms, default 2x
    67 / 117 / 133 (stepped down to 1x at the fight's start), subpixel 67 / 100 / 100. Update p95 15 / 14 / 15 ms, draw CPU
    p95 40 / 45 / 38 ms. No GPU timer in this browser. Needs integrated graphics and a phone.
  - **HD Medium Tank and Rifleman** (`#motiontest-default-hdunits`, add `-late`; or `?hdunits=1`, HD off; art.js `HDU`,
    `loadHdu`): those two units' pictures (hull, turret, all 32 facings and the soldier's frames: 320) come from the HD
    bake (`sprites-hd/`, models at 4x detail, pictures at 2x) and the rest from the ordinary sheets. Best in the desktop 2x
    frame. Container: 3.7 MB more fetched (the whole HD sheet and its normals: a real version would bake its own small
    sheet), 16 ms to cut, texture memory 2.8 MB against 0.7 MB for those pictures; fight pacing no different within the
    container's noise. Looks: rounder turrets and wheels, hatches show, soldiers a little softer. Needs a look on the
    owner's PC and phone before more units.

## Build-order panel for desktop replays (2026.12.03.2, desktop replays only)

Owner: "while watching replays on a monitor, the build order is too small to read". A design review (two mock-ups, references:
OpenRA's observer production tab, Kane's Wrath Command Post, CaptureAge, AoE2 Record Viewer, SC2 Tools, the SC2 overlay) chose
A (a docked panel) by default with B (Compare) one click away. Owner tested the private preview and approved the layout;
released in 2026.12.03.2 as a replay-only release from `main` (the motion experiments, the still trees and the portrait observer
panel on the development branch stayed out).
- **Where it shows:** a replay (`Replay.playing`) in a window at least 1280 x 600 with a mouse (`(hover: hover) and (pointer:
  fine)`): replay.js `BuildPanel.wanted()`. `Observer.tick` hands over to it, so phones, tablets, narrow windows and live
  spectators keep the observer cards. `body.rp-wide` widens the sidebar (`--sbw` 380 px, 440 px at 1300 px tall and more).
- **The event index** (replay.js `makeReplayIndex`, built once when a replay opens, in 8 ms slices: Village 2v2 21 min, 32 MB:
  about 320 ms of work): replays have no build events, but each snapshot carries a changed side's whole queues (`tm`) and each
  new entity, so comparing snapshots gives queued, started, ready, placed (structure left its queue and a building of that type
  appeared in the same snapshot), done (a unit appeared within 3 s: vehicles come out of the door a snapshot later), unknown (left
  its queue, nothing appeared: canceled or its factory lost) and free (no queue made it: crew, survivors, paratroopers, a
  refinery's truck, an FOB's Outpost, reinforcements). Each event keeps its own time (the snapshot's: 0.5 s skirmish, about
  0.66 s server); queue items have no ids, so identical ones match first in, first out. On 05eec9cc: 961 queued, 968 started,
  140 ready, 154 placed, 741 done, 6 unknown, 489 free.
- **The panel (A):** Players (money, power, kills; click a player for units and structures destroyed and lost, ore mined),
  Producing now (each queue's first item, progress, count, green when ready to place, amber bar when on hold; on a green ground
  marked live), Build history: placed, done and unknown up to `Replay.clock`, one feed, runs of one item by one side drawn as one
  row ("×3", times 11:07–11:15, each time on hover), labels placed / completed / unknown, chips per player, Structures, + Free
  (free arrivals are out by default). It follows new rows; scrolling up (or clicking a row) pauses that, keeps the row being read
  in place, and a pill counts new rows ("↓ 13 new · Resume following"); the pill or scrolling to the bottom resumes. Sizes:
  names 17 px, icons 38 x 30, rows 40 px, clock 15 px (18 / 40 x 32 / 44 / 16 on a tall screen); below 1000 px tall the radar
  is 170 px and the chips one line.
- **A row click** (`Replay.jump(t)`): pauses at that moment and keeps the camera (`UIBridge.replayStart(h, keepCam)`: a seek
  backward re-creates the battle; before, it re-centred on side 1's base).
- **Compare (B):** a button in the playback bar (wide only), Esc or ✕ closes. Columns per player grouped by team, 30 s bands of
  match time, the band with the playhead marked; the future hidden unless Show full match (then dimmed). More than 4 players: two
  chosen ones (`MAXCOLS`; tests set `BuildPanel.maxCols = 2`). Row clicks as in A.
- **Compare's bands (owner, 2026-12-03: "put each event in its 30-second band before grouping repeated units"):** each event
  goes in its own band first, then a run of one player's same item is grouped only inside that band (`rowsAt(..., split, cut)`),
  and with Show full match a later event never joins a row of past ones (its own dimmed row). Compare is redrawn when any row
  gains an event, even if the number of rows stays the same (its key counts events). Before the fix, Village side 2's Rangers at
  3:13, 3:28 and 3:42 were one ×3 row in the 3:00 band, and a ×1 → ×2 Rocket row at 1:30 was not redrawn. Test:
  `tools/look/replay-compare-bands.js <replay .txt> [side:type:t1:t2 across a band edge] [side:type:t1:t2 in one band]`
  checks every drawn row against bands worked out straight from the index, during playback (as each event lands), after
  scrubbing back from 25:00 and with Show full match. Village (`2:ranger:208:222.55 0:rocket:90.72:98.02`): all pass (3:00
  Ranger ×2 + 3:30 Ranger ×1; 1:30 Rocket ×1 → ×2 → ×4, redrawn each time); the old code fails 6 of 8 checks. Berlin 48:40: all
  4 pass (1877 rows with the full match).
- **Seek consistency** (`tools/look/replay-buildorder.js`): history at T reached by watching from 0:00, jumping straight and
  scrubbing back from later. Village 2v2 (05eec9cc) at 12:00: 457 rows on all three, identical, 29 of them for units already dead;
  Berlin 2v2 48:40 (f8dd1880) at 12:00: 410 rows, identical; at 30:00: 1211 rows, identical, 784 for units already dead. The old
  cards on the same paths: 104/144/89/117 watched against 103/132/88/106 jumped (they rebuild from what is alive and count crew).
- **Checked** in headed Chromium with its tab strip and address bar: a maximised 1080p window (viewport 1920 x 953), 1440p (2560 x
  1313) and the community site's replay embed (`community/replays.html` → Watch: the game in an iframe, 1894 x 885).
- **Private preview:** `python3 scripts/build-single-file.py .build/index.html --replays=<list.json>`: RH_BUILD.replays lists
  replays published beside the page (`file`), shown on the Replays page instead of the public ones (an artifact cannot reach
  Supabase); there a replay is base64 text (`<id>.b64.txt`), as an artifact serves no `.rhr`. Published with every asset folder but
  the phones' `.etc` ground. The preview (private, owner only): https://claude.ai/artifact/EfiS2FWnFbd7iCjhQsZRvA (slug
  `6eae994e-4e0a-45cf-8e05-f519bccaaaeb`), with the Village 2v2 (05eec9cc) and the 48-minute Berlin replay (f8dd1880).

## Late-game stutter fixes (2026.12.03.3, both modes; the server must match)

From the motion and late-game profiling on the development branch (details there: "Motion smoothness probe and A/B flags",
pass 2). Only these fixes are in this release; the motion experiments, the desktop 2x default, the map edge and the sprite
test are not.
- **Sealed pockets (world.js `pocketOf`, `pocketExit`, `POCKET_MAX` 48):** a goal in a small sealed pocket (a free cell shut in
  by buildings or walls) the unit is not in: findPath heads for the nearest free cell within 12 that is not in another sealed
  pocket the unit is not in (up to 8 tries; if all are sealed, the full search as before). A computer unit guarding such a
  cell searched its whole region (12,500 cells, 20-45 ms) each time it asked. Done before the dead-end memo, so the memo's
  keys are the goal searched for. A candidate in a big region may still be across water: only the search can tell.
- **Dead-end memo (`pathMemo.fail`):** a search that got no nearer than its start is remembered for that cell
  (`PATH_FAIL_T` 3 s) and answered with no route without searching; a fresh failure renews an expired memo, unless it would
  overwrite another unit's fresh memo that leads somewhere. Once a way opens, the first search after the memo ends finds it.
- **Server (server.js `DMG_SPOTS`):** models.js `damageSpots` (where a structure's damage holes go) builds the structure's
  model, 40-105 ms a type on the server, and every room has its own scripts, so each battle paid it as types appeared: a
  stall of the server's whole loop. Worked out once at start (about 1 s) and copied into each room.
- Measured (node, 9-minute hard AI battle plus 60 units fighting, 287 units, 1,440 steps): step p99 31 -> 14-15 ms,
  searches over 8 ms 33-46 -> 0-2. Test: `tools/sim/path-pockets.js`.

## Remaster prototype: terrain, units, sidebar (2026-12-03, not released, looks only, both modes; opt-in A/B, awaiting the owner's review)

Brief: a small, opt-in visual pass toward Red Alert Remastered's clarity at normal playing zoom (cleaner terrain, readable
units and buildings, a sharper sidebar), using only our own art; Remastered's screenshots as a reference for the feel.
Baseline: `46851a4`. Nothing changes without the switch (the baked and compressed ground, ordinary sprites and the sidebar as
before; the ground, crag and sprite bakes' `--check` pass).

- **Switch (art.js `RM`):** only in the address, for one load: `?remaster=1` (all parts) or `?remaster=terrain`,
  `?remaster=terrain,units`, `?remaster=sidebar`... No Options entry, nothing stored. `RM.stats()` gives what the units part
  loaded. Works with `?gl=off`.
- **Terrain (`RM_GROUND`, copied into the ground workers):** art.js `groundPixels`: tones blended between the palette's steps
  instead of stepped (`pickTone`), the blade tile's strokes x0.36 and per-pixel grain x0.3, the broad noise (40 and 160 px)
  given more weight than the 10 px one, rare bright blades; the grass-to-dirt edge firmer (about 5 px) with a darker trodden rim,
  smooth earth with an occasional pebble. `paintRuts`: a packed road bed (lighter, smoother, a soft shoulder) under darker
  ruts, so roads read as roads. look.js `concreteDecal`'s worn ground round structures: smooth trodden earth with a soft edge,
  no pale pebbles (the dense white flecks over the old dirt were these pebbles and the dithered edge). Map geometry, terrain
  rules and the layout are untouched.
  - Cost: `groundKey` differs with it on, so the ground is painted live (no baked ground, no compressed whole-map ground on
    phones, crags made in play). The painter is 20-30% slower per tile (256 px, worker: Bridge 23 -> 28 ms, River 36 -> 47 ms).
    A candidate for players would rebake `grounds/` (and `.etc`, crags) with it, as HD ground did; not done for the prototype.
  - The ground, crag and ETC bakes hash the painter's source, so they were rebaked: every ground `.webp` and `.etc` and every
    crag sheet came out byte for byte the same (the switch off is the game as before); only the four manifests' codes changed.
- **iPhone check (pending, owner):** the diagnostics build has two DIAG flags for this, `Remaster prototype` (`remaster=1`) and
  `Remaster units` (`remaster=units`); its publish must then include `sprites-rm/` and `normals-rm/`. Steps are in the
  checkpoint for the owner (2026-12-03).
- **Units (`?remaster=units`):** `tools/bake-sprites.js <repo> --rm [--check]` bakes `sprites-rm/allies{0,1,2}.webp` and
  `normals-rm/allies0.webp` (shared by the colours) exactly as `--hd` does (models at 4x detail, pictures at 2x, soft shadows,
  normal maps), but only the Allied Medium Tank (hull and turret, 32 facings), Rifleman (16 poses x 16 facings), Ore Refinery,
  Construction Yard and its crane jib (32 facings): 354 pictures, 0.50 MB a colour + 87 KB manifest, normals 72 KB. art.js
  `loadRm` puts them over the ordinary pictures once a colour's ordinary sheet is in (same keys, offsets in world pixels, `_k`
  2: same pivot, world size, selection and animation timing). Not with HD sprites (they already have them), nor with the older
  `?hdunits=1` test (which fetches the whole 3.4 MB HD sheet and normals). lookstructs.js refuses baked structure pictures
  unless baked with its models: the rm manifest says `structs`, and `loadRm` writes past the refusal with Map's own `set`.
  - The hash covers what `--hd` hashes plus the list of types: rebake `--rm` with every `--hd` rebake.
- **Sidebar (`?remaster=sidebar`, style.css `body.rm-side`):** art.js `makeCameo` draws the picture at 2x (models at twice the
  scale, everything else scaled with them), shown with smooth scaling; the time left a darker sweep (0.72) and a green bar
  along the foot (over the name); READY on a green band with a green frame and a slow pulse (still with reduced motion), ON
  HOLD on an amber band with an amber frame. Same layout, sizes and controls, portrait and landscape phone layouts included.
- **A/B tool:** `tools/look/remaster-ab.js <url> <out> name=query ...` (http, so the baked sheets are used): A Bridge Too Far,
  our Allied Construction Yard with a Power Plant, Ore Refinery, Barracks and War Factory set down beside it, four Medium Tanks
  and eight Riflemen on the road hub, the sidebar with a Power Plant READY, a Medium Tank at 62% and two Riflemen queued; the
  battle paused at once, so every variant draws the same world. Shots: desk (1600 x 900, 1x, the game's own zoom), close (2x
  zoom), the sidebar; `VIEW=phone` / `VIEW=portrait` (844 x 390 / 390 x 844 at 3x, touch); `PAN=n` frames of a pan for an MP4.
  Prints and writes load time, paused frame times, draw calls, heap, bytes per asset folder, `RM.stats()`.
- **Results (container: headless Chromium, SwiftShader software GL, so frame times are relative only):**
  - Desktop WebGL, paused scene, 3 s: baseline p50 96-100 ms / p95 106-114; terrain 92-97 / 112-142; terrain+units 102 / 131;
    all 97-102 / 122-137 (within run-to-run noise); draw calls 18-19, quads 507-510 in all. Canvas (`gl=off`): 16.7 / 22.5
    baseline, 16.7 / 23.9 all. Load (Start to battle shown) 4.3-4.6 s in every WebGL variant, 2.1-2.3 s with Canvas.
  - Units, extra downloads: 0.59 MB (sheet and manifest) + 0.07 MB normals for one colour; cut in 16-26 ms; texture memory
    for those pictures 4.1 MB against 0.7-0.8 MB ordinary (WebGL, with normals and shadows), 2.7 against 0.46 MB on Canvas.
  - Looks: terrain is the clear gain (roads and the worn ground round the base stand out, grass and dirt read as broad
    patches, not a dither). Construction Yard and Refinery: much finer, at 1x and on a 3x phone. Medium Tank: rounder turret,
    hatches, cleaner hull; a small gain at 1x. Rifleman: softer and lighter, losing the dark edge that makes the ordinary one
    pop: no gain at playing zoom (keep the ordinary one unless the owner prefers it). Sidebar: READY and progress much clearer;
    the 2x pictures are smoother but no more detailed (the cameo models are 1x detail; HD cameos would need the bake's 4x models).
- **Not done / pending:** a physical iPhone check (the gate for any phone use of these sheets; the 3 v 3 rule in "Standard
  sprites in team battles on phones" stays: this prototype does not touch `setHd`); a real GPU's frame times; a rebaked
  remaster ground for baked maps; Soviet units.

## Smooth replays: 10 snapshots a second, one-minute chunks, timed sounds (2026.12.03.4, both modes; the server must match)

Owner (2026-12-03): "the replays are jumpy ... the sound jump is really obvious, you can tell there are snapshots". Built as a
private prototype; it shipped early with 2026.12.03.4 (another session released the shared branch), and the owner then chose
to apply `supabase/replays-chunked.sql` at once so Save replay kept working.

- **Rate:** the game server and computers record 10 snapshots a second of battle, iPhones and other touch screens 5
  (`COARSE` in replay.js). Was 2. On the server the recorder has its own timer in battle time (`R.recT`, carrying the
  remainder); players and spectators keep the released rate, every third turn of the loop (`R.snapT`), which is about 7.5 a
  second because the loop's timer fires about every 44 ms, not 33. Their snapshots are the server's biggest cost at a 3 v 3's
  peak (in this container at minutes 12-16, 600-700 units: a step 11-30 ms, six players' snapshots 29-65 ms a round, the
  recorder's 7-12 ms), so they were left alone. A round for the recorder alone holds the players' peers (netcore.js `hold`):
  they get the held sounds and effects with their next snapshot (checked: a peer held half the rounds gets every one).
  Tests run the server at SPEED 1: at a faster SPEED the loop cannot keep up late in a 3 v 3 and the recording thins.
- **Chunks:** a recording is one gzip per minute of battle (`CHUNK_S`), each with its own header
  (`{k:'rh-replay', ..., t0, T0, chunk, cs}`) and a whole first snapshot (a fresh peer), so any chunk plays on its own and
  storage's 50 MB per file is never near (biggest seen: 1.1 MB on a phone, see below for the 3 v 3).
- **Timed sounds:** each event carries its time (`ev._t`, not sent live: JSON drops array properties); the recording peer
  (`P.times`) writes `s.et`, hundredths of a second before the snapshot. Playback reads one snapshot ahead (`harvest`) and
  plays sounds, shakes and cash at their times; effects use their age. Old replays (no `et`) spread a snapshot's sounds
  evenly (`Replay.sounds`: 'auto', 'spread' or 'burst'). Pause and seek clear what is waiting (`hushAll`: queue, look-ahead,
  `Sound.hush()`); the sidebar's credits tick is quiet while a replay is paused.
- **Playback memory:** only the chunk playing and the next are unpacked (the next fetched halfway through); gzipped chunks are
  kept up to 48 MB (`GZ_CAP`). Crossing a boundary applies the next chunk's first snapshot as news (`asNews`), not a reset.
- **Saving:** chunks go to `replays/c/<id>/<k>.rhr` one by one, 3 tries each (storage never replaces a file: 409 Duplicate
  counts as sent); then `replay_add_chunked` lists the replay in `replays_chunked`, only if every chunk is there. `K.id` and
  `K.up` last as long as the kept replay, so a retry sends only the missing chunks and lists it once. Released copies read
  only `replays`, so they never see one they cannot play; the Replays page merges the newest chunked rows into its first page.
- **Server fix on the way:** the recording peer broke the slow-socket check (`of.get(P)` undefined), dropping most snapshots
  of a recording when no one was spectating; `P === rp` is let through.

Measurements (2026-12-03, this container; phone figures are Chromium's iPhone 13 emulation with the CPU slowed 4x, a guide
and not a phone):
- **1x sound A/B** (`tools/look/replay-audio-ab.js`, Village 2 v 2, 40 s of fighting, 618 sounds): new replay median 0.03 s
  from the battle's time (90% within 0.09 s); old format spread 0.07 s (0.41 s); old as released, bursts, 0.23 s (0.48 s).
  The new replay bunches sounds like the battle (12 within 50 ms at most, battle 11; bursts 21).
- **Phone recording, 14 min Village 2 v 2:** 15 chunks, 4.6 MB, biggest 1.1 MB; recorder 6.9 ms a snapshot on average, about
  15 ms late in the battle (4 s a minute at 5 a second); finishing the recording 1.1 s.
- **Phone playback, same replay:** open 2.6 s, jump 1-3 s; 30 s played across a chunk boundary with no wait; the replay's own
  step 2.8 ms median, 22 ms at the 99th percentile; at most 5.6 MB unpacked, 4.5 MB gzipped kept, JS heap 94-142 MB.
- **Chunk-boundary seek** (`replay-chunk-seek.js`, 599.9 and 600.3 s of that replay, 547 entities): watched, jumped and
  scrubbed back give the same build history, Compare and battle.
- **Save interrupted and retried:** passes on a phone's copy (`replay-save-retry.js`) and on the server
  (`server-replay-chunks.js`, a 3 v 3 on Berlin at 1x that ended itself at 30 min): the broken first save lists nothing, the
  retry sends only the missing chunks (19 of 31), one listing; every chunk holds 600 snapshots. 46 MB in all, the biggest
  chunk 3.5 MB (2 a second, one file: about 31 MB for a long 3 v 3). Supabase's free plan keeps 1 GB of files: about twenty
  such replays.

## Rebels, a third faction (PROTOTYPE on the public branch `claude/rebels-faction-kickoff-e3qfll` for review: never merge into main, the working branch or any build until Taylor says it is done; skirmish only)

- **Hold:** pushed for review only (owner, 2026-12-04); never released, deployed, merged or put in an artifact until the owner says. Online play, the
  game server and the Field Manual's text do not offer the Rebels yet.
- **No power, no Radar Dome (owner spec, 2026-12-04):** `FACTIONS.rebels.noPower`: no Power Plants or Radar Dome; their
  structures and defences always work (world.js `noPower`: `updatePower` never marks them low; the power bar is hidden). The
  Ore Yard and Barracks need only the Field Headquarters (`reqBy: { rebels: [] }`, `reqOf`). Radar: world.js `hasRadar(team)`:
  a powered dome for the others, for the Rebels at least one **Radar Truck** alive above ground; losing the last turns the
  minimap off, a new one turns it back on (ui.js `radarOn`).
  - **Radar Truck** (`rtruck`, Vehicle Works): unarmed, $600, 14.4 s, 140 light HP, speed 76, sight 8; `noRoute` keeps it out
    of Hidden Routes for the first test. The AI keeps one: a lost truck is replaced before other vehicles (ai.js, after the
    Ore Truck check). Waves skip it (no weapon).
  - **Operations Compound** (`ops`, $900, needs a Vehicle Works, 2x2): the Rebels' tech building. The **Mortar Truck** needs
    it (with the Vehicle Works, its producer) instead of a Radar Dome. AI: `['ops', 1]` in its structure list where the
    others take the dome.
  - **Names:** `names: { rebels: ... }` on shared structures and `nameOf(type, faction)`: Field Headquarters (cy), Ore Yard
    (refinery), Vehicle Works (factory), shown on build cards, the group heading, the selection label and placement text.
  - **First mortar (measured 2026-12-04, Normal AI, bridge, 4 pairings x 2 seeds, tools/sim/rebels.js with PAIRS):** the
    prototype (Radar Dome route): Vehicle Works at about 176 s, dome 224 s, first Mortar Truck median 474 s (433 to 875). Now:
    Vehicle Works 160 s (no Power Plant first), Radar Truck about 240 s, Operations Compound median 246 s (237 to 342), first
    Mortar Truck median 375 s (303 to 730): about 1.6 min earlier. Results otherwise alike (no errors; the Rebels lost 3 of 8
    in both, the rest unfinished at 25 min).
  - **Rocket Emplacement** (`remp`, review 2026-12-04, TEST values): replaces the AA Gun for the Rebels (Pillbox kept). $800,
    400 HP, 1x1, needs a Barracks, range 195, air only, no power; the AA Gun's damage output (the same dmg 22, rof 0.35 and
    FLAK warhead), fired as rockets. Model `rocketemp.py` (`BLENDER:remp`): a sandbagged pit, and a turning rack of four
    tubes as its head (`HEADS.remp`, `HEAD_TIPS.remp`). The AI builds it where it built AA Guns (ai.js `aa`).
  - **Air raid** (`tools/sim/rebels-air.js`, 2026-12-05): a Hind and a MiG sent at a structure beside the Rocket Emplacement,
    against the powered AA Gun and the AA Gun on low power, 3 seeds. It never fires at a Heavy Tank standing in its reach, fires
    with no power at all, and shoots down both every raid. Against the Hind its damage matches the AA Gun's (51 v 57 per second
    in reach). Against the MiG it does about 55% (30 v 54): the jet's flares pull aside about a quarter of the rockets (flak
    cannot be decoyed) and the slower rockets lag a fast target, so the jet dies in 16 to 18 s against 8 to 16 s. Left as it is
    for the owner (an option: rockets the flares cannot pull, or faster ones).
    Attack-and-egress passes (2026-12-07, 8 matched seeds each; each raider flies its own attack until its ammunition is spent,
    then home; closest approach logged, so a pass that never came into reach is told apart from one not fired on; every pass
    came into reach): Hind v Rocket Emplacement died 8/8, 87 damage to its target (a Barracks, 500 HP); v AA Gun died 8/8, 76.
    MiG v Rocket Emplacement died 6/8 and escaped 2/8, home with 16 and 23 HP of 170, 275 damage to its target; v AA Gun
    died 8/8, 223. Not "through with little risk", so no change; the A/B with the rockets 20% faster (test-only, in the
    harness; flares unchanged): MiG died 8/8, 292 to its target, the Hind as before.
  - **Earliest two-mortar push, scripted player v the Normal computer** (`tools/sim/rebels-rush.js`, 2026-12-07; a script
    standing in for a person, both starts, Allies and Soviets, 2 seeds): Ore Yard, Vehicle Works, Operations Compound (up at
    1:58), 2 Skirmishers, then the second Mortar Truck is out at 2:25. Lean (sets out at 2:25 with 2 Skirmishers and 4
    Militia; the computer then has 8 to 11 armed units and 1 defence): first useful volley 3:33 to 3:55, at infantry
    met in the field; both mortars lost by 3:45 to 4:04; mortarPush in 4 of 8 at 3:36 to 3:53, with 12 to 18 armed units and
    1 to 2 defences in reach of the target. Escorted (adds 2 Pike Carriers, 2 Skirmishers, 6 Militia, 2 Rocket Crews; sets
    out at 3:17 against 19 to 25 armed units and 2 to 3 defences): first volley 4:34 to 5:15, mostly at a defence; mortarPush in 3 of 8 at 4:36 to
    5:11, with 19 to 25 armed units and 2 to 3 defences in reach. No push lands before the defender has a real answer on the spot,
    so the Compound stays at $900 / 21.6 s. Human against human stays open (see the Rebel multiplayer test path below).
  - **Private Rebel 1 v 1 online (round 6, test only):** the Rebels can be picked online only when BOTH ends allow it. Server:
    `REBELS_TEST=1` in the environment (server.js `REBELS_TEST`; `faction()` turns `rebels` into `allies` otherwise, and in 1 v 1
    only; the lobby message carries `rebels: true` only then). Client: `?rebels=1` in the address, honoured only in a developer's
    copy (file://, localhost) or the diagnostics build (net.js `REBELS_ASK`), and only in a lobby on a server that offers them
    (`sidesFor`). The public server is never started with `REBELS_TEST`, so a client switch cannot expose the Rebels there
    (`tools/sim/server-rebels.js gate`: a raw socket asking for `rebels` on the public configuration gets `allies`). Room codes
    as usual; host or guest may be the Rebels.
  - **Route Post feedback for a guest:** the host sends the owner only (own side, not spectators) an `rt` field with
    `routeView(team)`: ready time, the gather (posts, places used, until) and transfers (posts, arrival, turning back, count,
    exit blocked); no unit kinds or health, and nothing to opponents. net.js puts it on `G.teams[G.me].route`, so `routeStatus`
    shows gathering, in transit, exit blocked or recharging on the guest as on the host. The arrival time on the exit post
    (`routeIn`) goes to an opponent only inside the last `ROUTE_CUE` (2.2 s) and only while the post is in their sight
    (netcore). Tested by `server-rebels.js routes` (transfer, blocked exit, receiving post destroyed, radar lost and rebuilt).
  - **Mortar push recorder** (world.js `noteMortar`, `MORTAR_PUSH`): the first time two Mortar Trucks of a side, each with an
    armed escort within 5 cells, fire within 8 s of each other on a defended position (a defence, or anything within reach of
    one), logs `mortarPush` in `G.log.events` once a side, with the defender's armed units and defences by type, and the
    time in `G.log.mortarPush[side]`. Round 6: the event carries `on`: `structure` (a volley straight at a defended structure) or `unit` (at a unit within a defence's reach), each logged once a side (`G.log.mortarPushOn[side]`); rebels-rush.js reports both (16 games: structure 1 of 16 at 5:06, unit 4 of 16 at 3:35 to 4:59). For the paired human games (owner: if the push keeps arriving before a practical
    response, test the Operations Compound 30 s slower). `tools/sim/rebels.js` prints it per side; `OPS_TIME=<s>` sets the
    Compound's build time for a run.
  - **Mortar push, computer stand-in (2026-12-04; the paired human games are still to play):** Normal AI, bridge, 4 pairings x 2
    seeds, 25 min. Compound at its own time (21.6 s): the escorted two-mortar push on a defended position came in 4 of 8, at
    15.9 to 24.3 min, against defenders already holding 48 to 131 armed units and 10 to 21 defences. Compound 30 s slower: 3 of
    8, at 14.2 to 24.9 min. The computer never pushes early, so this says nothing yet about a human rush; no change made.
  - **Building art list:** Field Headquarters, Ore Yard, Barracks, Vehicle Works, Route Post, Rocket Emplacement, Operations
    Compound. Order: Skirmisher and Route Post first, then the Radar Truck and Vehicle Works together; then the Pike Carrier,
    Mortar Truck, Militia and Rocket Crew. Rebel models go in `REBEL_MODELS` (models.js), which lookstructs.js uses for the
    Rebels before anything else; others still borrow the Allied look. The Operations Compound is a hand-made placeholder.
- **Faction:** `FACTIONS.rebels` (muted teal; teammates ivory and slate), `factionName(f)` for screens that list sides. Shared:
  Construction Yard, Ore Refinery, Barracks, War Factory, Service Depot, Engineer,
  Ore Truck, Mobile Outpost, MCV, Pillbox, Sandbags, Concrete Wall, Gate; the Rocket Emplacement in place of the AA Gun. No Tech Center, aircraft, ships or Airfield powers.
  They start with 3 Militia instead of 3 Rifle Infantry.
- **Roster** (data.js; placeholder looks: `look` names the infantry figure borrowed, vehicles use `draw` models in Rebel colours):
  Militia $75 2.2 s (`time`, under the 3 s floor), Rocket Crew $250 6 s, Skirmisher $450 10.8 s, Scrapjaw $600 14.4 s (light tank,
  turning turret, `AP` shells, heavy armour; round 7, replaced the Pike Carrier), Mortar Truck $550 13.2 s (needs Vehicle Works + Operations Compound; `ART` warhead), Radar Truck $600 14.4 s (unarmed, the radar).
- **Art (local branch `rebels-art`, private until the owner authorizes publication):** a fictional army: standardized field
  uniforms, older kit, workshop-adapted civilian vehicles; faded olive and khaki, charcoal trim, rough concrete, dusty tyres; the
  team colour (teal; a neutral ivory with charcoal edging and slate for teammates; ochre, then a warm ivory, were dropped as
  their highlights read as gold ore; the minimap keeps near-neutral colours neutral, ui.js `vividOf`; in a battle with Rebels a
  third Allied teammate is a dusty rose, variant 3 `alt3`, TEST: Rebel teal is too near the Allied third teal; review 2026-12-05:
  lavender sat on the purple gems and turned violet-blue on the minimap, navy read as Allied blue, copper as Soviet amber and ore;
  rose is clear on the field; on the minimap, made vivid, it turned a crimson close to the Soviet red, so its palette carries its
  own minimap colour, a pale rose `mini: '#f4b6c8'` kept as it is (ui.js drawRadar; TEST, 2026-12-07; `#f78fb0` the fallback if it
  reads too near the ivory's white on a phone). On a winter map, `theme: 'snow'`,
  the second Rebel is slate and the third ivory, world.js newWorld, as ivory is lost on snow; slate checked against Allied blue
  and the shroud edge on Frost) on the broad
  top panels the camera sees. Models are made in Blender by scripts in `tools/blender` (`skirmisher.py`, `routepost.py`; run
  `python3 -I <script> tools/blender/rebels`, then `splice.py src/models.js tools/blender/rebels/<x>.js <block>`); the `.blend`
  files they write are the editable sources. Paint is seeded noise in patches so the box count stays low. Drawn live (no baked
  sheet for Rebel colours yet: the bake tool needs the rebels palettes before a release).
  - **Skirmisher** (`BLENDER:skirm`, `pickupModel` / `pickupGunModel`, `draw: 'pickup'`; review 2026-12-04: charcoal bed and tailgate,
    teal only on the cab roof and doors, the gun shield a voxel taller): squared cab, open dark-steel bed, canvas
    roll behind the cab, a gap, then a shielded pedestal gun at the tail. `TURRET_Z.pickup` 4, `TURRET_OFF.pickup` -6 (`turretOff`,
    used by art.js, the cameo and preview-unit.js). Wreck spec `VEH_DEATH.pickup`.
  - **Radar Truck** (`BLENDER:rtruck`, `rtruckModel` / `rtruckAntennaModel`, `draw: 'rtruck'`, `radartruck.py`): a squared cab
    and a tall closed shelter box (team colour on its roof), so its silhouette is a tall block, unlike the Skirmisher's low
    open bed; the antenna (a long team-colour bar on a mast) turns all the time (models.js `turretSprite`, by the clock and the
    unit's id). `TURRET_Z.rtruck` 13, `TURRET_OFF.rtruck` -2.5. Wreck spec `VEH_DEATH.rtruck`.
  - **Vehicle Works** (`BLENDER:vworks`, `vworksModel`, `vehicleworks.py`, `REBEL_MODELS.factory`): a pitched corrugated
    hall, team colour across the south roof slope, a welded door frame, a canvas lean-to with a bench and drums, tyres and a
    flue. It keeps the War Factory's door opening (x 20-52, y 44-46, z 1-16), so the same rolling door and exit work.
  - **Route Post** (`BLENDER:route`, `routeBaseModel` and `routeCanopyModel(pal, k)`, k 0 to 3 = the canopy's front lifting): the
    base is the structure; the canopy is drawn over it (art.js `drawRouteCanopy`, sprite `RC<pal><k>`) and stamped on the cameo.
    Idle: a short sway every 6.5 s (offset by id). Review 2026-12-04: the front lifts further (frames 0, 2, 4, 5.5 voxels) and
    the dust is a low puff pushed outward from the foot of the steps, so the opening stays readable. Cue: world.js sets `routeIn` on the receiving post (departure + `ROUTE.delay`,
    or the turn-back time); from `ROUTE_CUE` (2.2 s) before until 0.6 s after, the canopy flaps and dust rises from the opening.
    `routeIn` is plain data, so saves, snapshots and replays carry it, and the cue shows only where the post is seen.
- **Hidden Routes** (world.js, "Hidden Routes" section; `ROUTE` in data.js): a side's first two Route Posts are linked. Built on
  any uncovered ground at least `ROUTE.clear` cells from an enemy structure (canPlace `route`), at most 2 (`max`, `available`).
  Units selected and a post tapped (ui.js, `commandRoute`, also in netcore COMMANDS): they walk in like soldiers into an APC
  (plain-data records, entity `alive = false`), leave as a group after 1.2 s or when full (6 slots, vehicles 2), come out round the
  other post `ROUTE.delay` s later, and the pair recharges for `ROUTE.cool` s. Exit lost underground: back out of the entrance;
  exit blocked: wait, then after `ROUTE.hold` s back out of the entrance; both lost: counted lost. Runs only where the battle is
  simulated (not a guest's copy); saves, snapshots and replays carry the result. Test: `tools/sim/rebels.js`.
- **AI:** the computer plays the Rebels (Militia and Rocket Crews; Scrapjaws, Skirmishers, Mortar Trucks; Pillboxes and AA
  Guns) but never builds or uses Route Posts.
- **Compatibility:** Allied and Soviet ids, saves and replays are unchanged. A save or replay with Rebels needs this branch.
  The baked sprite hash is stale (models.js changed for the Rebel head wrap and the Route Post): rebake before any release.
- **Lobby:** each computer has its own Side (Auto = as before: your team plays your faction, Team 2 the other one, Allies against
  Rebels).
  - **Rebel roster: own art and a reason to field each (round 6).** Every unit the Rebels start with, train, build or get
    from a special path is drawn by the game's own voxel code (no other game's art). Infantry use the shared poses with Rebel
    gear (models.js `infModel`, `RB` branches); vehicles use `REBEL_VEH` (models.js: hullSprite, turretSprite, cameoModel): the
    Pike and Mortar always, the Ore Truck, Mobile Outpost and MCV when they are the Rebels'. Build icons come from the same
    models. Role mechanics (data.js fields, world.js):
    - Militia (vs Rifle Infantry): a pale checked head wrap with a tail and face scarf, brass bandoliers, khaki trousers, a
      canvas bag, a short carbine. `lookout`: still for 3 s, sight +2 cells (`sightOf`, for the shroud and live sight).
    - Rocket Crew (vs Rocket Soldier): a peaked cap with goggles, a three-tube launcher, spare rockets in a sling. Ambush Salvo
      (round 7: a PLAYTEST CANDIDATE, off in the baseline; standard fire is the baseline): with `ambush: RC_AMBUSH` the first
      ground shot after 10 s without firing is a pair of rockets 0.35 s apart (`shoot`). `tools/sim/rebels-drop.js` measures it.
    - Scrapjaw (round 7, working name; replaced the Pike Carrier, whose fixed gun, `TD` warhead, long reach and +40% flank
      bonus are gone): the Rebels' light tank, a compact tracked hull, a fully turning turret with a short cannon, mismatched
      skirt plates, a stowage rack offset on the engine deck (models.js `scrapjawHull`, `scrapjawTurret`; REBEL_VEH `turret`
      also draws its turret on the build icon). PLAYTEST values: $600 14.4 s, 240 HP, heavy armour, speed 72, range 104, `AP`
      shells 28 every 1.6 s. `noRoute` (and heavy armour): never in Hidden Routes. Its job: escorting infantry and Mortar
      Trucks; Rocket Crews keep anti-armour. `tools/sim/rebels-tank.js`: duels and an escort test (`SJ_HP=270` for the round-8
      A/B, health the only change; 240 stays in data.js until Taylor decides). The runs are not exactly repeatable (the
      no-Scrapjaw arm moved by 1 win in 12 between two runs), so read differences that small as noise.
    - Mortar Truck (vs Artillery, V2): a civilian flatbed, the tube in a sandbag ring raised over the cab (muzzle `tz` 14).
      `scoot`: 1.5x speed for 4 s after each round (both movement paths).
    - Engineer (shared role, Rebel figure): a welding mask pushed up, a leather apron, a gas bottle and hose, a long wrench.
    - Ore Truck: a rebuilt tipper, cab-over behind a mesh guard, a rust dump body with odd plates, a loader scoop (ore in it
      when loaded). Mobile Outpost: a flatbed under a canvas tilt with a camouflage net, whip aerial and jerrycans. MCV: a
      tractor and low-loader with shipping containers and a folded rust-orange crane. Their mechanics are unchanged.
    - Survivors of a Rebel building are Militia (or a Technician), no longer Rifle Infantry (world.js `escapeSurvivors`).
    - Technician (round 7, the Rebel survivor; role unchanged): a workshop mechanic in oil-stained bib overalls, a cap turned
      backwards, rolled sleeves, a rag, a low tool satchel on a long strap at the right knee, a pistol (models.js `RT`). Round 8:
      the cap is faded orange (`#c8742e`): dark, it read as the Engineer's welding mask in a crowd at normal zoom.
    - Field Headquarters (round 8, the Rebels' Construction Yard, preplaced or deployed: one model, `REBEL_MODELS.cy`,
      models.js `rbHqModel`): the MCV's rust container off its trailer, cut open into a workshop (doorway, window, the side's
      colour along the top, a scrap container on its back end), a low cast-concrete command room (slit windows, sandbags, radio
      mast and dish), a broad khaki canopy on poles over crates, jerrycans and a fuel drum, and at the back right the MCV's
      rust-orange lattice crane (`RB_CRANE`) stood up on a container stub, offset from the buildings. The jib turns in the
      battle like the other yards' (`SPINNERS.cy.rebels`, pivot (62, 12) at 33; `rbJib`; `CRANE_HOOK.rebels`; art.js lamp
      at 30 along the jib). Footprint (3 x 3), deployment (`deployFob`), selling and the build menu are unchanged.
    - Still shared: the Pilot (the Rebels have no aircraft, so it never appears for them). The Rebels have no support powers (no Airfield), so no paradrop squad.
    - The baked sprite sheets do not hold these: rebake before any release (they are drawn live until then).


## Research and General Rank (2026-12-08, PRIVATE: local branch `rebels-art` from e45f355, release hold; balance values provisional, Taylor decides)

Generals-inspired research and a per-battle General Rank for Allies, Soviets and Rebels, in single player and online (both modes for now:
ask the owner whether online battles should differ). `GENERALS` (rank.js) turns General Rank off in one place; `RESEARCH_KEEP` (data.js)
keeps completed research when its buildings fall (replaces the owner's 2026-11-17 rule that upgrades go with the last Tech Center).

- **Research** (`UPGRADES` in data.js, `at`: the building type that researches it; `req`: finished buildings it also needs; `needs`: research
  done first; `fx`: `sight` cells, `hp` share of max health, `train` faster training, `rearm` faster aircraft rearming, `repair` faster depot
  repair; `units`: types it applies to). One queue per physical building (`team.labs[<building id>]` `{ id, at, progress, spent, stalled,
  held }`, round 2): two Barracks research two different upgrades at once; the same upgrade is under way in one building at most
  (`busy-same`); beside the building's production and independent of it; paid as it goes. Cancel refunds what was spent; that building sold,
  destroyed or captured cancels its research with a refund (another of the type can start it again; a sale counts from the moment it starts,
  so research one tick from completion is cancelled, not completed, when the building is sold then: round 3, tested); completed research stays whatever
  falls (RESEARCH_KEEP); a `req` lost holds it (no progress, no cost) until rebuilt; too little money stalls it. `researchHp` keeps damage
  taken (200/300 → 230/330). Older saves (`labsOf`): one `team.research` (before 2026-12-08) or `labs` keyed by building type (the first
  version) move to the oldest free finished building of that type with progress and money kept, or are refunded if none stands
  (`tools/sim/old-save.js` loads a save made by the e45f355 checkout). UI: RESEARCH on a building's selection bar opens that building's
  card (`openUpgrades(bld)`): cost in credits, time, needs, progress bar, Cancel, "Busy: one at a time here", and "Under way at another
  <building>" for what another of the type is doing; a bar under each building while it runs. The computer: `AI_RESEARCH` per faction
  (`aiResearch`, planner AIs, a money floor; any free building of the type).
  - Tech Center: keeps every unit unlock (Artillery: Radar Dome + Tech Center, Flame Infantry, Spetsnaz, Tank Destroyer, Mammoth, Hind,
    Rocket Battery). Its upgrade actions moved to their own buildings and still need a Tech Center: Comanche (Helicopter Base), Tesla Tank
    (War Factory), Sniper (Barracks), Airborne division and Soviet close air support I-III (Airfield).
  - New: Allies Infantry Optics (Barracks, $500/20 s, Rifle +1 sight), Reinforced Hulls (War Factory, $800/30 s, Light and Medium Tank +10%
    health), Fast Turnaround (Airfield, $800/30 s, aircraft rearm 15% faster); Soviets Reserve Training (Barracks, $500/20 s, Rifle and
    Grenadier train 15% faster), Heavy Plating (War Factory + Tech Center, $800/30 s, Heavy Tank +10%); Rebels Field Optics (Barracks,
    $500/20 s, Rocket Crew +1 sight), Workshop Reinforcement (Vehicle Works + Operations Compound, $800/30 s, Skirmisher and Scrapjaw +10%),
    Field Servicing (Service Depot, $600/25 s, depot repair 15% faster). The Rebels stay without power; the Radar Truck still gives radar;
    the Operations Compound still unlocks the Mortar Truck ($900, 21.6 s).
- **General Rank** (rank.js; `team.gen` `{ xp, rank, pts, spent: { id: tiers }, pk, pv, sg, sp, sw, log, fwd, seized }`, plain data: saved,
  in snapshots (netcore `TEAM`) to its own side, allies, spectators and replays, so a reconnecting phone gets it back; an opponent's snapshot
  has the public rank only (`teamPublicJSON`: `gen` a stand-in `{ pub: true, rank }` with nothing else, and no `powers`, `powerPen`,
  `upgrades`, `research` or `labs`; what powers do still reaches them as effects, flights and shells they see). Rank 1 with 1 point; XP 1 per $100 of hostile units and
  structures destroyed (`genKill` in `kill`, once per death: `e.genDone`); ranks 2-5 at 30/75/140/230 XP, 1 point each, 3 at rank 5 (7 in a
  battle). Choices at ranks 1, 3 and 5 (`GEN_TREE`), 1 point an unlock or tier, tier II after I, III after II, points can be kept, spending
  is final (`spendPoint`, an online command: the host checks it again). No XP and no kill bounty (`genPays`) for friendly kills, sold or
  expired structures, units that leave (routes), units made by a power (`u.gen`: paratroopers, tunnel Militia) or kills by a power (bombs,
  shells, scripted aircraft, close air support: counted in `pk`/`pv`). Units a power brings in earn XP with their own weapons.
- **Powers** (`POWERS`, data.js; the tray, charge and targeting are the Airfield powers' own). `hasPower` = `genPowerOk` (bought, or a legacy
  power outside the side's tree), `powerBase` (its building: `needs`, default Airfield; `route`: a linked Route Post pair), `launchPower`
  sends the new ones (`fac`) to `genLaunch`; an invalid target returns false and keeps the charge. Cues: `genWarn` pushes a `warn` effect
  (art.js: a dashed ring or corridor with a countdown, drawn over everything in ui.js's overlay pass), relayed to whoever sees the spot and
  always to the caster's side (`warnTeam`, netcore), and the target side hears "Warning: ..." if it sees the spot.
  - Legacy powers and how they are obtained now (report): **Allies** (air-power candidate, round 3, private): the Spy Plane and the basic
    drop (Paratroopers tier I, 10 soldiers) come free with the Airfield, as for the Soviets; points buy Forward Observers (1★: the Spy Plane
    uncovers radius 16 instead of 10 and the last 640 px of its run in; replaces Recon Flight, which the free plane made a dead choice),
    Improved Drop (3★, `base: 1`: sells tiers II and III, 13 and 16 a plane; `genTierName` names tiers counting the free one), Air Strike
    I-III (1/2/3 planes instead of the cas research) and Heavy Bombing Run (5★ only: 14 bombs along a marked 300 x 40 corridor); all need the
    Airfield. Legacy Airborne research (para2) still sends a second transport with the same squad: 20 / 26 / 32 soldiers a drop at tiers
    I / II / III (tested). Before round 3 the Spy Plane and the drop needed their choices (Recon Flight; Paratroopers I-III). **Soviets** keep Spy Plane and Paratroopers free
    with the Airfield and close air support by research; their Bombing Run is now Carpet Bombing (rank 5: two bombers, 9 bombs each over a
    marked 110 px area). **Rebels**: no Airfield powers at all.
  - New: Artillery Barrage (Soviets, Radar Dome, 180 s, 3 s cue, 12/18/24 shells over 4 s in 70 px), Saturation Barrage (Radar Dome, 300 s,
    5 s cue, 60 shells over 20 s in 150 px), Emergency Repair (War Factory, 150 s, own vehicles in 110 px mend 30/45/60% over 6 s),
    Electronic Suppression (Allies, Radar Dome, 300 s, 3 s cue, known enemy defences in 150 px silent 12 s: `b.supT`, then a blue ring and
    "Defences back online"), Field Workshop (Rebels, Vehicle Works, 120 s, own vehicles mend 30% over 15 s), Tunnel Reinforcements (Rebels,
    a linked pair, 90 s and the route's shared recharge `R.ready`, 2/3/4 Militia out of a chosen post after its 2.2 s cue: a transit record
    with `gen`), Forward Exit (Rebels, a linked pair, 240 s: a temporary Route Post `fwd` for 45 s on uncovered ground away from enemy
    structures; transfers go to it (`genRouteExit`); destroyable; not part of the pair and not a building anchor; expiring mid-transit sends
    the units back out of the entrance), Convoy Screen (Rebels, 120 s: up to 4 own units within 100 px hidden 5 s via `camoHidden`
    `screenT`, broken by firing).
  - Training choices start new units of their type at veterancy rank 1 (`genNewUnit`): Light Armor Training (Light Tank), Assault Training
    (Rifle Infantry), Siege Training (V2, still needs the Radar Dome), Skirmisher Training. Units: Rocket Battery (Soviets, War Factory + Radar Dome + Tech Center, $1000, `rbatModel`), Salvager (Rebels, Barracks, $300, `commandSeize`).
  - Salvage Bounty: 5/8/12% of what the side destroys (not power kills), at most $250 in any 60 s; `sg` gross and `sp` paid recorded.
  - Vehicle Seizure PROTOTYPE, a TEST SCENARIO only (round 3): `GEN_SCENARIO.wrecks` (rank.js; a test sets it before `newWorld`, a browser
    with `?scenario=wrecks`), kept in `G.scenario` and saved (older saves: on if they have wrecks). Without it a battle has no wrecks and
    Vehicle Seizure is not in the Rebel tree (a node's `scenario`), for the panel and the computer (ai.js skips plan steps not in the tree).
    In that scenario, a battle with a Rebel side has two abandoned neutral vehicles (`G.hulks`, a Light Tank and a Ranger near
    the middle; not entities: nothing targets them, no XP). A Salvager works on one for 3 s beside it; it becomes the side's at half health.
    Online the guest sees them as made by its own `newWorld` (same map); the host does the claiming.
- **UI, round 3 (Taylor disliked the parchment panel):** `#general .gr-panel` in the HUD's dark metal, the sidebar's type and the faction's
  accent. Head: stars and RANK n, an XP bar to the next rank, the unspent points, Close. Choices are tiles (`.gr-tile`: an original icon
  drawn on a canvas, genicons.js `genIconURL`, name, cost or tier, I / II / III pips; states `available`, `nopoint`, `locked`, `owned`) in
  three groups, 1★ Opening, 3★ Command, 5★ Capstone: side by side on a wide screen; on a phone (`genNarrow`: under 900 x 520 CSS px) three
  rank tabs and one group at a time, the detail area beside it. A tap selects a tile; its description, status and Unlock / Tier n go in a
  fixed detail area (`.gr-detail`), where the confirm step also appears, so nothing moves the tiles (tested). Locked ranks can be looked at
  (their tiles say LOCKED · n★, the action disabled). It opens on the highest unlocked group with a choice you can buy now.
- **UI before round 3:** the General Rank button in the top strip (stars, XP to next rank, a gold badge with points) opened `#general`:
  three columns (ranks 1, 3 and 5), each choice with what it does, tier marks, Unlock / Tier n · 1 point, a confirm step ("This is final").
  Round 2, for phones: the card is a column with a fixed top (title, Close ✕, rank and points), ONE scrolling part (`.gen-body`, the
  columns) and the confirm bar under it (`.gen-ask`: the question, Confirm, Back), so confirming never moves the cards and Close and the
  confirm controls are always on screen (safe-area padding). The ground cue (art.js `warn`) was made to read over any ground and through
  the explosions: dark outer edge under a solid bright edge, a turning dashed inner edge, a stronger pulsing fill, hazard ticks pointing
  in, a crosshair, and the count upright in a dark pill (drawn in ui.js's overlay pass, over units and effects). Daylight (round 3,
  SIMULATED: the same paused frame with and without it, emulated iPhone 13 and SE, Bridge, Frost and River, a flat veiling glare added):
  the shape stays readable; the red edge leans on colour, its luminance contrast with the ground falling from 1.7-2.3 to 1.2-1.4 under
  strong glare (against its own dark outline 3.8-4.7 to 1.5). A light inner line would raise it; not made without the owner's word.
  The powers appear in the sidebar's power row as they are bought.
- **Rebel computer and Route Posts (round 4; the round-3 gap closed):** ai.js `AI_ROUTE`, `aiRouteNext` (in the build order as
  `['route', 2]`), `aiRouteSpot`, `aiRoute`. From 4:00, with a factory and 2 Refineries, it builds one post at home (within 24 cells of its
  start), then a forward post on ground its own units have walked (a trail of their cells, every 3 s, at most 300), at least 14 cells from
  enemy structures it knows of, at the spot nearest half the way to the enemy's start (8% either side before 12:00, 20% after). A forward
  post destroyed: 90 s pause, that spot shunned (10 cells), the next aimed 10% nearer home (not under 30%), at most 3 rebuilds. Its home
  post lost: the next goes at home. It counts its own posts and queue (not the build-order counts, which miss a post placed in the same
  tick: that made it order the forward post at once, beside home, until fixed). Groups of 3 to 6 slots of staged ground units muster by
  the home post, go in together (`commandRoute`), and on coming out (`u.routeOut`, world.js `routeEmerge`) are set hunting. Tunnel
  Reinforcements and Forward Exit come through `aiGeneral` as before. Measured with `tools/sim/rebel-routes.js` (below).
  Results (SIMULATED, final code, 8 ordinary matches, Hard, Bridge and River, against both factions, each side, 20 min, no staged posts):
  home post 8/8 (median 5:23), forward post 8/8 (median 9:55, median 0.47 of the way), every one of 34 posts legal, pair linked 8/8
  (9:58); 33 transfers, all complete (145 units out); 130/145 on the attack 5 s out, 126/145 hit an enemy within 90 s; 30/33 transfers
  did damage, 18 killed something (7,367 damage, 53 kills); Tunnel Reinforcements bought 8/8, used 7/8 (26 uses, first 14:28); Forward
  Exit bought 7/8, used 4/8 (5 uses, first 16:56). 19 posts lost in 6/8 sides (18 destroyed, 1 captured by an engineer, none sold):
  forward ones at 0.30-0.54 of the way, rebuilt after a loss in 6/6. Where its base is overrun it keeps rebuilding the home post (one
  side lost 6 home posts in 5 minutes; the rebuild limit covers forward posts only): an open point. An earlier run of the same code
  (before the capture count) had the forward post at 0.48 and 51 transfers: matches differ from run to run (the computer uses
  unseeded randomness), so take these as one sample.
- **Pacing switch (round 4, private playtests):** rank.js `GEN_PACES` (`control`: 30/75/140/230 XP, every power from empty;
  `candidate`: 30/75/180/320, rank-3 powers half charged at first purchase, capstones empty), picked with `?pace=candidate` (default
  control), kept in `G.pace` (saved; an old save is control; `genPaceSet` on load). No menu. Online the host's pace rules the ranks; a
  guest's XP bar reads its own address's. generals-timing.js's variants are paces (`combo` is `candidate`).
- **Pacing, control against candidate (round 4, SIMULATED, final code, tools/sim/generals-timing.js, Hard, Bridge and River, each
  pairing with starts swapped, 12 battles per pace, 24 sides each, paired by battle and side):** every battle but one went to 25 min
  without a result. The battles share map, factions, starts and seed, but the computer's unseeded randomness makes them part early
  (first combat differs by about 2 min in the Allied battles), so the times of day move both ways; the effects that hold are the
  intervals. Rank-3 power from purchase to ready: Allies 4:00 to 2:05 (Air Strike), Soviets 3:00 to 1:30 (barrage), Rebels 1:30 to 0:45.
  First combat to the first command strike: Allies 6:57 to 5:46, Soviets 5:14 to 3:47. Rank 3 to rank 5: Allies 0:51 to 1:05, Soviets
  0:42 to 0:51, Rebels 2:00 to 2:40 (late battles give XP fast, so the higher thresholds add less than a minute). Allied Air Strike, per
  match (medians): bought 11:52 against 10:02, ready 15:52 against 12:12, first used 17:10 against 13:59 (7/8 matches each); the first
  power fired is a free one (control: Paratroopers 7, Spy Plane 1; candidate: Paratroopers 5, Spy Plane 3); the first command strike
  control: Carpet Bombing 4, Air Strike 4; candidate: Air Strike 6, Carpet Bombing 2. So in control the later Air Strike is a slow first
  charge (4-5 min) that the rank-5 bomb often beats; half charged, the Air Strike is usually first. (A power the computer fires in the
  tick it fills is never sampled ready: ready is then its first use.) Pairing would be tighter with seeded randomness in the timing tool.
- **Allied drops (round 4, SCRIPTED, tools/sim/drop-test.js, Bridge, 5 seeds, medians):** basic Paratroopers stay 10 (free with the
  Airfield); 16 = Improved Drop II, 20 = Airborne (2 x 10), 32 = both (2 x 16). Defender: 2 SAM, a Tesla Coil, 2 Flame Towers, 8 Rifle and
  4 Grenadiers round the yard, and an expansion a third of the way toward the Allies (Refinery, a Flame Tower, 2 Rifle). No transport is
  ever shot down (power aircraft are scripted, and anti-air never targets scripted aircraft: an existing rule). On the yard: all three
  wiped out by 60 s, nothing destroyed. At the base edge: 16 and 20 wiped out ($780 and $1,990 lost by the defender), 32 leaves 11 alive
  ($2,330, a structure). On the expansion: 16 and 20 wiped out ($360, $1,000; its Refinery destroyed 1/5 and 2/5), 32 leaves 14 alive
  ($3,820; the Refinery destroyed 5/5). Time to react, from a transport first in sight of anything of the defender's to the first landing:
  about 8.5 s at the yard, 7.5 s at the edge, 2.7 s at the expansion (its few buildings see little).
- **Locked tiles brighter (round 4):** `.gr-tile[data-state="locked"]` icons grayscale 0.7 and brightness 0.85, names #c9ccc3, costs
  #aeb2a7, locked group headings and rank tabs lighter; the padlock badge dark with a light lock; the action still disabled. Emulated
  iPhone SE landscape: generals-ui.js 81 ok.
- **Strike warning inner line (round 4, A/B, behind `?warnline=1`, OFF by default):** art.js `WARN_LINE`: a near-white 1.1 px line just
  inside the red edge. SIMULATED (emulated SE, p90 luminance ratio edge against ground, A / B): grass 3.16 / 4.74 (glare 0.35: 1.36 /
  2.30), snow 5.27 / 2.90 (1.77 / 1.70), grass with explosions 3.35 / 4.03, snow with explosions 8.19 / 7.16. It helps on grass and dark
  ground and is about even on snow (the dark outline carries it there). Kept for the real-iPhone daylight comparison; Taylor decides.
- **Round 5 (private, release hold):** what changed, then what was measured. Kinds: SCRIPTED (staged headless or browser checks),
  EMULATED (Playwright phone emulation), SIMULATED (computer v computer). Real-iPhone and human checks: PENDING, none done.
  - **Pace online:** the host's `?pace=` goes with `create` (server) or the phone-to-phone `start`; the server keeps `room.pace` only with
    `REBELS_TEST` (public: always control), sets `GEN_PACE.pick` before `newWorld` and sends `pace` with `start` and to spectators; net.js
    `begin(..., pace)` applies it after `UIBridge.start`. Saved in `G.pace` (save.js revive calls `genPaceSet`; an old save plays control).
    SCRIPTED (server-rebels.js generals, browser phones on the in-process private server, Rebels as host and as guest, 24 ok): pace
    candidate on the server and both phones at the start, after the owner's phone drops and reconnects, and after a server-side save and
    load; points spent through the panel, out-of-turn choices refused, the opponent sees the public rank only, Tunnel Reinforcements and
    Recon Flight cast, the bombing cue on both phones. `gate` (4 ok): a `?pace=candidate` host on the public configuration plays control.
  - **Home Route Post rule (ai.js `AI_ROUTE.homeWait` 90):** when the home post falls (`A.homeId`), the computer waits 90 s
    (`A.homeNext`) and does not order a new one while `team.defending`; forward-post placement and transfers are unchanged. SCRIPTED
    (generals.js): no order for 100 s while attacked; an order 9 s after the attackers die, placed at home, linked again, a squad of 4
    through and out on the attack; with no attack, the order at 90.5 s. SIMULATED (rebel-routes.js, seeded, 8 Rebel sides, Hard, Bridge
    and River, 20 min): every side built and linked the pair (forward post median 0.45 of the way), 43/43 transfers complete, 202 units
    through, 165 on the attack, 138 hit an enemy; Tunnel used by 7/8, Forward Exit 3/8; 16 posts destroyed. Home posts lost 4: rebuilt 2
    (98 s and 3:49 after the loss, 17 s and 22 s after the attack ended), never while under attack; 2 not rebuilt (one under attack to
    the end, one lost 4 s before the end).
  - **Drops, 32 against 24 (rank.js `PARA_BOTH`, `?drop=24`; default stays 32):** with Airborne, each transport carries at most 12, so
    the top drop is 2 x 12 = 24 (Improved Drop II with Airborne becomes 24, not 26). Basic stays 10; 16 (Improved Drop) and 20 (Airborne
    only) unchanged. The General Rank panel (phone) and the tooltip (PC) give the real drop (`paraDropText`: "2 transports x 16 = 32
    soldiers"). EMULATED (drop-ui.js, iPhone 13 and 1440x900, A and B: 24 ok). SCRIPTED (drop-test.js, seeded, Bridge, 5 seeds, medians):
    base edge, main Refinery destroyed 16: 0/5, 20: 3/5, 32: 2/5, 24: 2/5; alive at 60 s 0 / 2 / 9 / 5; value $580 / $3,580 / $2,030 /
    $2,940. Expansion: its Refinery destroyed 0/5, 2/5, 4/5, 2/5; alive at 60 s 0 / 0 / 9 / 0; value $200 / $360 / $2,800 / $720. Warning
    (transport first seen to first landing): about 7.5 s at the edge, 2.8 s at the expansion, the same for every size. No transport shot down.
  - **Pacing, seeded and paired (generals-timing.js `--pair`, SIMULATED, Hard, Bridge and River, 12 battles each way, 24 sides; the
    same random stream per battle, so the pair differs only by the pace; medians of the paired differences, candidate minus control,
    from first combat; first combat median 9:45 in both):** rank 3 unchanged; rank 5 later (Allies +0:54, Soviets +0:32, Rebels +1:23);
    first command strike sooner (Allies -1:47, Soviets -1:30) from the 50% charge: Air Strike ready -2:00 and used -2:03, Barrage -1:30,
    Emergency Repair ready -1:15, Tunnel used -0:58. Capstones later: Heavy Bombing Run (Allied) bought +0:54, used +0:52; Carpet
    Bombing (Soviet) bought +0:32, used +0:28; Forward Exit used +2:34; Screen +2:20. The Allies' first command strike: control Heavy
    Bombing Run 5 of 8, Air Strike 3; candidate Air Strike 5, Heavy Bombing Run 3. The first power fired is the same (Paratroopers 6,
    Spy Plane 2). Results: control 2 battles decided (both Soviets v Rebels on Bridge), candidate none in 25 min.
- **Round 6 (private playtest setup, release hold):** kinds as in round 5; real-iPhone and human checks PENDING.
  - **Defaults for the next private playtest:** a page of this branch's build starts at `candidate` pace and drop rule `24`;
    `?pace=control` and `?drop=32` give the setup before. Without a page (the game server, `server/headless.js` sets `HEADLESS`) the
    defaults stay control and 32; the server sets the room's pace and rule before each battle (`room.drop`, kept only with
    `REBELS_TEST`; a public server: control and 32). A release would have to decide the defaults again.
  - **Drop rule (rank.js `GEN_DROPS`, `G.drop`, `genDropSet`):** one transport 10 / 13 / 16 by Improved Drop tier under either rule;
    with the Airborne division, per transport `24`: 10 / 11 / 12 (20 / 22 / 24 in all; both tier purchases add soldiers), `32`: 10 / 13 /
    16 (20 / 26 / 32). Replaces round 5's `PARA_BOTH` cap. Saved (an old save is 32), sent online with `start` and to spectators like the
    pace. `paraDropText` gives now and after the next tier ("22 → 24 soldiers with Airborne (2 transports × 11 → × 12)"; without Airborne
    "13 → 16 soldiers; with Airborne 22 → 24"); the Improved Drop choice's description (`paraNodeDesc`) gives the rule's totals.
    SCRIPTED (generals.js, 134 ok): both orders under both rules, soldiers landed from real drops against the panel's figure (24: tiers
    first 10 → 13 → 16 → 24, Airborne first 10 → 20 → 22 → 24; 32: 10 → 13 → 16 → 32 and 10 → 20 → 26 → 32), the rule through a save, an
    old save 32. EMULATED (drop-ui.js, 28 ok): panel (iPhone 13) and tooltip (1440 x 900) at every tier, with and without Airborne.
    SCRIPTED online (server-rebels.js generals, 30 ok): rule 24 on the server and both phones; the Allied phone, as guest and as host,
    bought Improved Drop II in its panel, showed "22 → 24 soldiers with Airborne", called a drop: 22 landed on the server and 22 on its
    screen; the rule kept through a server save. `gate` (4 ok): public configuration plays control and 32. Phone-to-phone play sends the
    host's rule in `start` the same way (code read; not run: tools/sim/pvp.js is out of date, it waits for a lobby button that is gone).
  - **Playtest record (rank.js `ptRec`, `ptCombat`, `ptPower`, `ptRefinery`, `ptLines`; `G.log.pt`):** first combat, each side's first
    rank-3 power used (a rank-3 choice the side bought; the free basic drop does not count) and first capstone used, every power use, each
    drop's size, every Refinery destroyed with a drop's soldiers in it (killing blow, or a drop soldier hit it in the 20 s before). Saved
    with the battle; the phones get it only at the end (netcore `s.pt`); the debrief's Scorecard shows it ("Playtest record"); the match
    report carries it (`stats.pt`). SCRIPTED online: the record reaches both phones only at the end and both debriefs show it.
  - **Two-player test with stand-ins (tools/sim/playtest.js, SIMULATED: Hard computer in both seats, Allies v Soviets, Bridge and River,
    starts swapped, seeded, 25 min, 4 battles per setup; times after first combat, which came at 9:38-10:04):** candidate/24: Allied
    first rank-3 power (Improved Drop) +3:30 to +5:30, capstone (Heavy Bombing Run) +8:37 to +11:37; Soviet first rank-3 (Artillery
    Barrage) +4:01 to +5:02, capstone (Carpet Bombing) +7:05 to +8:58. control/32: Allied rank-3 the same, capstone +6:23 to +7:48;
    Soviet rank-3 +5:27 to +6:32, capstone +6:13 to +7:11. Refineries destroyed by a drop: candidate/24 Allied drops 0, Soviet drops
    (2 x 10, the Soviets have no Improved Drop) 7; control/32 Allied 1 (a 32 drop on River), Soviet 3. No battle decided in 25 min. The
    record survived a save and load in every battle. Human results: PENDING.
- **The computer:** `AI_GENERAL` per faction (ai.js `aiGeneral`, every 2 s from `updateGen`): the plan in order, keeping a point when the next
  step is locked by rank; it uses the new powers (barrage at the thickest base, repair on clusters of damaged vehicles, suppression when 4+
  of its units are near enemy defences, tunnel at the post nearest the enemy, screen on attacking groups, a forward exit ahead of its army).
- **Tests:** `tools/sim/generals.js` (research, ranks, every power, save/load, reconnect snapshot), `tools/sim/generals-ui.js` (browser,
  PC and emulated iPhone, each faction), `tools/sim/server-rebels.js <repo> generals` (online, Rebels as guest and host),
  `tools/sim/generals-timing.js` (computer v computer timings). Updated for General Rank: `cas.js` (Soviets by default), `cas-careful.js`,
  `pc-powers.js` (buy the Allied powers first), `comanche.js` (research at the Helicopter Base, held without a Tech Center).
- **Release checklist (not done):** rebake sprites (the Rocket Battery and Salvager are drawn live), owner sign-off on every value
  above, the legacy power changes and RESEARCH_KEEP; the server must match the phones (a new version).

## Copper Bluffs in the private build (2026-12-09, PRIVATE: local branch `rebels-art`, release hold; skirmish and the private 1 v 1)

**Source.** The map and its terrain were ported from `claude/ra2-terrain-integration` at commit
**18d672b0a5cc18188aef0345b7bf5e10b41c7851** (merge base with this branch: 48216dda). The RA2 branch itself is NOT merged
(CLAUDE.md): only the Copper Bluffs map entry (`MAPS.bluffs` in maps.js, with `mesaField`, `mesaDist`, `mapHillDraw`), the
layout rules it needs in world.js (`flat`, mask mesas, `r` rows, pads under the starts, `oreFull`, `m.roads`, `jetHill`), and the
drawing it needs were brought over. Skipped from the source: addOutcrops, EXIT_V2, the wreck faction bake, plantSmoke, the V11
HD frame and sprite atlas, the V13 changes and the source's diagnostics (gl.js hunks 2-4, 12, 26-28, 30, 36, 37, 50, 56).

**Gated to the map.** Everything from the terrain pack applies only where `tpackMap(id)` (art.js: the map has `cliffTex`, today
Copper Bluffs alone): `TERRAIN_TUNE` (a Proxy over `TERRAIN_TUNE_SET` / `TERRAIN_TUNE_OFF`), the RA2 grass/earth/water palettes,
hill shade 1.3 (`hillShadeFor`), `mapExtra` in the ground key, `TPACK.on` (look.js, a getter), the gl.js detail textures
(`detBind`, else the detail uniforms are 0), the rock and tree pictures, the cliff look (`CLIFF_SA_()`), water foam. Other maps:
layouts identical to before (all 11, headless hashes) and pixels identical on Lakes and River (WebGL, 1440x900; River differs
only in animated sparkles and radar noise).

**New files:** `src/tpack.js`, `src/cliffpic.js` (both the source's), `src/tpackpics.js` (the rock and tree picture tables
and loaders the pack needs, which the source kept in models.js: kept out of models.js so the sprite bake's hash is not
touched), `tpack/*`, `textures/*`, `pics/` (boulders-v5/v6, res-v10, rocks-v9/v9f, rocks, veg-v7, trees, bridge-v11*),
`maps/bluffs.png`, and the source's baked ground and crags for the map (`grounds/bluffs`, `grounds-hd/bluffs`, `cliffs/bluffs`,
`cliffs-hd/bluffs`; manifests gained the bluffs entries). Their keys match in play (ground eb54fb7d, crags c7182481), so the
baked pictures are used. `index.html` and `sw.js` list the new scripts and files.

**The map as it is.** 120 x 120 cells, two starts (cells 34,34 and 79,82; Construction Yards at 33,33 and 78,81). ONE river
crossing: the central bridge (27 deck cells, x 55-63, y 52-54). There is **no ford** on Copper Bluffs, in the source or in the
design picture (`maps/designs/bluffs.png` on the RA2 branch): with the bridge closed the banks are cut apart. Adding a southern
ford would be a map change for Taylor to decide. Plateaus (1768 cells, height 30) are reached only by ramps (294 cells); 234 cliff
cells, all blocking. 335 ore cells, 154 gem cells.

**Checks (2026-12-09):** `tools/sim/bluffs.js` (headless, 35 ok) and `tools/sim/bluffs-online.js` (browser, emulated phones:
online host/guest/server same map for Rebels v Soviets and Allies v Rebels, save and load, replay playback). The pacing
playtest (candidate pace, drop 24) ran Copper Bluffs beside Bridge and River (`tools/sim/playtest.js`).

**Before any release:** rebake. The ground, crags and sprites report stale (`--check`); ground and sprites were already stale
at the base commit, the crags now are too (the painter source changed). `tools/bake-ground.js` reads `CLIFF_SA_()` now.
A single-file build loads the map's pictures from beside the page (`tpack/`, `textures/`, `pics/`, `grounds/bluffs`...): an
artifact build must publish them too. Over `file://` the pack's pictures cannot load and the map draws with the old bridge and
ground (a test-only case; the game is always served over http(s)).

### Round 8 (2026-12-09, PRIVATE, release hold): swapped-start Rebel test, strikes at the bridge, the ore under rocks

Kept as they were: Copper Bluffs bridge-only, candidate pacing, the 20 / 22 / 24 Airborne progression, the warning's inner line
optional. Not applied: the ore correction below (a proposal) and any change to the Route Post gather (needs Taylor).

**Strikes at a bridge (playtest record).** rank.js `ptStrike` (called from world.js `launchPower`, both paths) records a damaging
strike (Bombing Run at 3 cells, Close Air Support, Artillery and Saturation Barrage at their radius) whose area touches a bridge's
zone (`PT_BRIDGE`: the deck plus 3 cells past each end, 1 cell either side), with the caster's enemies on the ground in the zone.
`ptStrikesTick` (every second) marks a unit crossed once it is 2 cells past the far end, and judges 30 s later: empty (nobody
crossing), crossed (someone crossed anyway), stalled (some of those units still in the zone), cleared (all killed or turned
back). Units that arrive later, and crew from its wrecks, do not count. In the debrief (`ptLines`), the match report and the
playtest summary (`tools/sim/playtest.js`, which also counts each faction's own Refineries lost to drops; `SEEDS=n`).

**Swapped-start Rebel test** (`tools/sim/bluffs.js` section 8, scripted player, both starts, the bridge held by 4 Soviet riflemen
and a Heavy Tank, a Rebel picket contesting it): a Skirmisher walks to the near-bank spot that looks over the most far-bank ground
(7-9 s) and uncovers 23-25 far-bank cells; the nearest legal far-bank Route Post is 11 cells from the bridge (Rebels at 34,34:
cell 65,44) or 18.7 (Rebels at 79,82: 42,60), linked; the squad goes in at home and comes out on the far bank 7 s later behind the
holders and attacks. (Round 8 reported that only the 4 Militia came out and the Rocket Crews missed the gather: wrong. The test had
put the Rocket Crews inside the Barracks, where they could not move; on free cells all 6 go through together. Corrected in round 9.) The AI measurement (`rebel-routes.js`, `FOES=soviets SEEDS=3`):
see the round 8 report.

**The Route Post test that failed sometimes** (generals.js, about 3 runs in 16): not the wall clock but unseeded `Math.random`.
The AI's random muster spots sometimes put 2 of 4 Militia more than `ROUTE_GATHER` (1.2 s) behind the others; they missed the
group and waited 45 s. generals.js now seeds `Math.random` per world and holds `clockFix = 0` (134 / 134 on three seeds). A game
fix for Taylor to decide: keep the gather open while squad mates already ordered in are still walking to the post (with a cap).

**Nine resource cells under drawn rocks** (map-check): (14,48), (13,50), (88,63), (101,66), (100,67), (89,68), (90,71),
(91,71), (92,71), all ore (375 each) on plateau tops at the crag rim; 3,375 of 125,625 credits on the map, 750 near the NW start
and 2,625 near the SE start. Smallest Copper Bluffs-only correction (proposed, not applied): `oreClear: [...]` on `MAPS.bluffs`
and, in world.js `genLayoutMap` after the ore is placed, `for (const [x, y] of m.oreClear || []) { const c = idx(x, y); G.ore[c] = 0;
if (G.gem) G.gem[c] = 0; }`; then rebake the map's ground and crags.

**Twin Lakes** (`bridges.js`, pre-existing, also at the round 7 base): "captures it (not repaired)" fails; "its Engineer walks
over and rebuilds the span" failed in round 7 and passed this time.

### Round 9 (2026-12-09, PRIVATE, release hold): the Route Post gather A/B, the ore moved, scripted bridge strikes, a clean package

Kept as they were: Copper Bluffs bridge-only, candidate pacing, the 20 / 22 / 24 Airborne progression, the warning's inner line
optional. Strike values unchanged.

**Route Post gather, A/B** (`tools/sim/route-gather.js`, `tools/sim/route-seeds.js`). Two switches in data.js `ROUTE`, both 0 (off)
in this build, so play is as before until Taylor picks:
- `wait` (B): after the first unit goes in, the group also waits for squad mates **of the same route order** (world.js
  `commandRoute` numbers each order, `team.route.ord`; the gather keeps the first unit's, `g.rid`) that are still ordered to that
  post, can use the route, fit the room left, and can reach it at their speed before the cap (`ROUTE.wait` s after the first one
  in, 4 tested). It leaves at once when full or when none is still coming (world.js `routeWaiting`). A unit given another order,
  killed, too slow or too far is not waited for; another order's units still join while there is room but are not waited for.
  Room (6) and recharge (45 s) unchanged.
- `stuck` (C): a unit wedged in the crowd by the post (no progress for a second, within the 3.7-cell waiting range) counts as there
  and goes in (world.js `updateRouteEnter`); today it must stand still, and its path is dropped only after about 6 s stuck.
Results: on Copper Bluffs, a player's 4 Militia + 2 Rocket Crews squad from the south-east start splits under A (4, then 2 after
the 45 s recharge: all out at 54.6 s) and goes in one transfer under B (9.7 s); from the north-west start A already takes all 6.
The computer's muster (seeds 10, 13, 14) takes all 6 in one under every variant. The old failing case (generals.js, Bridge map,
seeds 10, 13, 14: 2 of 4 Militia left behind) fails 3 of 3 under A, 2 of 3 under B (seed 10 fixed), 0 of 3 with C (with A or B):
the 2 left behind were wedged by the post, not late, so only C reaches them. C alone can split a squad (the computer's muster from
the south-east, seed 10: wedged Militia go in sooner and the 1.2 s window closes before the Rocket Crews come); B + C split none of
the cases, the recommendation for Taylor (`wait: 4, stuck: 1`).
Correction to round 8: its swapped-start test put the Rocket Crews inside the Barracks; on free cells all 6 go through (section 8).

**Ore moved off the crag rims** (`MAPS.bluffs.oreMove`, world.js `genLayoutMap`): the nine cells map-check found under drawn rock
moved to clear cells on the same plateau (height 30), next to and within their own fields, reachable by a truck, no drawn rock on
them and no cliff within a cell: (14,48)->(15,53), (13,50)->(15,52), (88,63)->(91,62), (101,66)->(96,66), (100,67)->(98,57),
(89,68)->(90,69), (90,71)->(91,69), (91,71)->(91,68), (92,71)->(92,70). 375 each; totals unchanged (125,625; ore by nearest start
NW 28,500, SE 39,375); map-check: Copper Bluffs OK; bluffs.js section 9: a truck from either start mines every moved cell.
**Not rebaked, on purpose:** the move changes no terrain cell (ore is drawn in play, not baked), so the map's ground and crag keys
are the same and the ported bakes stay in use. A Copper Bluffs rebake on this branch (bake-ground.js / bake-cliffs.js now take
`ONLY=<map>`, `OUT=<dir>`, `BASE=<http url>`) paints the old dark ground and plain crags: this branch's painters are not the RA2
branch's (the port left parts out), and the HD ground has no baker here at all. Rebaking would replace the approved look.

**Scripted bridge strikes** (`tools/sim/bridge-strikes.js`): Soviet CAS (cas1, 1 plane) and Artillery Barrage I (12 shells) on an
Allied column (8 Riflemen; 4 Medium Tanks; 4 + 2) as it reaches the deck, the column told to continue or retreat at the warning,
both starts. The bridge cannot be destroyed (no breakable span). Summary in the round 9 report.

**Single-file build:** starts with a doctype and `<meta charset="utf-8">`; and it no longer registers `sw.js` or polls
`src/version.js` (ui.js: not when `window.RH_BUILD`), neither of which it ships. On claude.ai neither ran anyway (framed page).

### Round 10 (2026-12-09, PRIVATE, release hold): the Route Post candidate on, an obstacle guard, a CAS warning ring A/B

**Route Post candidate (B + C) is the default** (data.js `ROUTE`: `wait: 4, stuck: 1`). A, today's rule, stays selectable: `?gather=a`
in the address (or `ROUTE.wait = ROUTE.stuck = 0` in a test). Room 6 and recharge 45 s are unchanged.
**2026-12-12 (Taylor): the cap is 20 s** (`wait: 20`, was 4). With 4 s a mixed order split: the Skirmisher and Mortar Truck went in
alone and the Rocket Crews behind them waited out the 45 s recharge (also one Rocket Crew of a 6-man squad sent from 25 cells). With
20 s all of those go in one trip; the group still leaves at once when full or when no squad mate is still on the way.
- **Guard on entering from beyond normal reach** (world.js `updateRouteEnter`, `routeLineClear`). Both the old settled rule and the stuck
  rule now need a clear straight line from the unit to the nearest point of the post's footprint: no other building, wall piece, cliff or
  water in between. Before, a settled unit was let in through a wall under A as well, and with the stuck rule so was a wedged one.
  The line runs to the post's edge, not its centre, so a unit by a corner (another building on the line to the centre) still counts.
- **Walking round** (`routeSideWay`). A unit in the band whose line is blocked follows a short 4-way search (within 8 cells, at most 600
  cells, at most every 2 s) to the nearest free cell touching the post, cell centre to cell centre. Path-finding to the post's centre can
  end in a pocket behind a building corner. Walled in, it finds none and stays out.
- **Round 9 correction.** route-seeds.js spawned its squad at fixed offsets, and on seed 13 two Militia stood *inside* a Power Plant.
  Round 9's "B + C passes 3/3" relied on the stuck rule letting them in through the building. The probe now spawns on free cells. With
  valid spawns, A, B and B + C all pass seeds 10/13/14 (4 of 4 out).
- tools/sim/route-obstacle.js (10 ok), both starts: behind wall pieces, the candidate goes in only after coming round (line clear);
  without the guard it went in through the wall at 0.1 s. Walled in, it never goes in (without the guard, and before under A, it did).
  Wedged with a clear line, the stuck rule still lets it in at once. Saved and loaded mid-gather (first in at 0.4 s): the gather's `t0`,
  `rid` and `ord` survive, and all 6 leave in one transfer 2.4 / 3.3 s after the first, with a 45 s recharge.
- route-gather.js 40/40 (unchanged from round 9). bluffs.js 53 ok, now on the candidate by default (`ROUTE_WAIT` only when set).
  server-rebels.js checks the server (host) and both phones carry `4/1/6/45`, and the guest-ordered squad goes in one transfer.

**CAS warning ring, A/B** (`POWERS.cas.warn`: 0 = today, off by default; `?caswarn` for 3; Barrage unchanged).
- The ring goes down 3 s before the first shot. Each plane of the strike works out how soon it could fire: missiles at a vehicle or
  building once within missile range of its part of the area, the gun at anything within gun range (allowing for the target's own
  speed toward it). It counts anything already inside the ring, and at the latest 3 s before it is over its part. When the flight is
  shorter it goes down at launch: Allies side 2, the far bank, 2.1 s.
- Radius: `POWERS.cas.r` + the wingman's side offset + half the gun's walk + gun splash + half a cell: **296 px with one plane, 356 px
  with two or three**. Drawn at `r` (225 / 285), it was wrong: hits landed up to 20 px beyond it.
- tools/sim/cas-ring.js 54/54 (SCRIPTED). Aim points: bridge, near bank, far bank; CAS I-III; both starts. Every hit inside the ring
  (farthest 192-292 px); 3.0 s ahead (2.1 s at launch, above); 2 passes; the same hits with the ring off. (Hits are counted only from the
  planes: the Soviets' starting Riflemen shoot targets near their base.)
- bridge-strikes.js (SCRIPTED), ring v today, original column / next squad health lost:

| start, column | continue (either) | retreat, today | retreat at ring | next squad, today / ring (retreat) |
|---|---|---|---|---|
| 1 infantry | 21% | 47% | 0% | 17% / 16% |
| 1 armour | 72% | 94% | 0% | 0% / 39% |
| 1 mixed | 78% | 82% | 0% | 59% / 47% |
| 2 infantry | 34% | 51% | 0% | 33% / 30% |
| 2 armour | 65% | 94% | 0% | 10% / 37% |
| 2 mixed | 71% | 94% | 20% | 53% / 41% |

  Continue is identical with and without the ring (damage and pass count unchanged; the ring came 3.1-3.9 s before the first shot).
  Retreating at the ring saves the column in 5 of 6. The planes then spend their passes on the next squad, ordered across when the
  first plane is over the area (or its first shot). Barrage: as round 9.

**Bakes.** The package still selects the ported Copper Bluffs ground and crag bakes: their keys match `groundKey`, and the files are
unchanged since the port commit 4df78c8d. RA2 baker work (for the coming 2v2 / 3v3 maps) is left for a separate task.

### Round 11 (2026-12-09, PRIVATE, release hold): Rebel structure models, no Pillbox, the crewed camouflaged Rocket Emplacement

**Ore Yard, Barracks, Service Depot models** (models.js `rbOreYardModel`, `rbBarracksModel`, `rbDepotModel`, in `REBEL_MODELS`, so the
battle and the build icons both use them). Same footprints, doors, roles and prices; the Field Headquarters' materials (rust and scrap
containers, khaki canvas on wooden poles, sandbags, the side's colour in stripes). The door the game uses (`exitCell`, south of x 24..48)
is kept clear on each.
- Ore Yard: an open-sided sorting shed (rust roof on posts over a screen deck and a sorting table), a steel hopper on legs with ore in
  its mouth, a conveyor from the hopper up into the shed, and the trucks' lane up the middle (ruts, hazard kerbs, a grate at its head).
  Sorted ore heaped on the right behind a scrap wall; a container office in the side's colour.
- Barracks: two low prefab cabins along the back, and the open muster area in front under a broad khaki canopy (rifle rack, benches,
  a water drum, sandbags on the open side).
- Service Depot: a rust-orange gantry straddling the drive-through lane (hoist and hook over it), scrap racks on the left (plates,
  wheels, an engine block), an open workshop container and gas bottles on the right.

**No Pillbox for the Rebels** (data.js `pillbox.factions: ['allies']`; ai.js: the Rocket Emplacement is the Rebel AI's defence,
anti-infantry pick and base gun). Allied and Soviet defences unchanged. A Rebel Pillbox already in an older save or replay still draws
(the Allied model in the Rebel colours), fires, saves and plays back (tools/sim/rebel-pillbox-old.js).

**Crewed Rocket Emplacement** (world.js "Crewed posts"; data.js `remp.crew = { type: 'rcrew', n: 3, mul: 0.75 }`, `camo: true`).
- Finished, it is manned with three Rocket Crews (host only; `b.manned`; not counted as trained). They are real units held in the post
  as a garrison is in a house (`u.inHouse` = the post, order `post`): not drawn, not selectable, not aimed at. Each fires its own two
  weapons (rockets at the ground, missiles at aircraft: the Rocket Crew's targets and warheads) from the pit with GARRISON_REACH more
  range (156 px ground, 186 px air), at `mul` of their damage, and gets its own kills and rank (VET reload, fire etc. as any infantry).
- The structure itself no longer fires; its `weapon` only describes it (range rings, threat). It turns its rack toward the last shot.
- **Camouflage** (the Pillbox's rules, CAMO_REVEAL 4 s, CAMO_DETECT 3 cells): its owner always sees it, under a net (models.js
  `rempNetModel`: spread over the whole pit and rack while hidden, rolled back along the north edge while seen). An enemy sees neither
  the post nor its crew until it fires (each crew shot resets the 4 s timer, so sustained fire keeps it revealed), is hit, or an enemy
  ground unit comes within 3 cells. A shot reveals it at once, the same step. Snapshots never send a stationed crew to an opponent
  (netcore.js). As with the Pillbox, an opponent's copy keeps the post once it has seen it (drawn only while exposed).
- Destroyed: the crew are thrown out hurt (GARRISON_FALL). Sold: they walk out. Captured by an Engineer: they walk out on their own
  side and the captor gets an empty post. An emplacement from before round 11 (no crew) is manned on its first step after loading.
- Selected (owner and allies): one plate per crew place under it (lit while manned, gold chevrons for rank, a star for elite, a health
  line) and "Crew 3/3: Veteran II, Rookie, Rookie" in the name line (truncated on a narrow selection box).
- **AA output** (remp-crew.js, rank 0, damage a second, 60 s on a hovering helicopter, 90 s of jet passes on a fixed line): old
  emplacement 59.2 / 23.4; three crew at mul 1: 70.6 / 35.1 (1.19x, 1.50x); at **0.75**: 52.6 / 27.3 (0.89x, 1.17x). Ranks raise it
  further (an elite crew member fires 1.33x as often and hits 1.3x as hard).
- Pre-existing, not changed: a jet ordered to attack a target it cannot see orbits an undefined point and its position becomes NaN
  (world.js updateAir `orbit(u, o.x, o.y)` with an attack order); the test gives the attacker sight of the ground.

## Round 12 research: Generals-inspired upgrades (2026-12-09, PRIVATE: local branch `rebels-art` from 56afe3cc, release hold; prices and values provisional, Taylor decides)

Seven research entries bought with credits at the existing building research (UPGRADES in data.js, team.labs), all $800 / 30 s.
General Rank stays separate. The Tech Center and the Operations Compound are prerequisites only; their unit unlocks are unchanged
(generals.js checks the Tech Center's list against e45f355, which is why the new Command Carrier needs only a War Factory).

| Research | Side, building | Needs | Effect (world.js) |
|---|---|---|---|
| Countermeasures (`counter`) | Allies, Airfield | | Strike Jets: flare loads 2 → 3 (`flareMax`: addUnit, rearmStep, existing jets +1 on completion); decoy chance per burning flare 45% → 60%. Only the Strike Jet has flares on the Allied side. Unguided flak is not decoyed |
| Sentinel Escort (`escort`) | Allies, War Factory | Tech Center | The new Sentinel (`sentinel`, mobile AA: twin flak, aircraft only) also shoots at missiles and rockets aimed at friendly units within 90 px (`escortStep`): one try per Sentinel every 3 s, 75% to hit, and a unit can be saved once every 1.5 s however many Sentinels are near |
| Incendiary Feed (`incendiary`) | Soviets, War Factory | Tech Center | The Flamethrower's fireball +15% (`fireBlast`, once a blast). Not its death blast, not the Flame Tower (`G.incTower` turns the tower on, tests only) |
| Command Relay (`relay`) | Soviets, War Factory | Tech Center | The new Command Carrier (`ccar`, BTR-derived, unarmed): DEPLOY sets it up in 2 s (u.setup), a move order or DEPLOY packs it up; deployed it heals friendly infantry within 110 px 2% a second (`updateResearchFx`, once a soldier a frame however many carriers). Relay: radius +20% (132 px) |
| Salvage Repairs (`salvrep`) | Rebels, Vehicle Works | Operations Compound | Skirmisher and Scrapjaw mend 1%/s after 8 s without firing (u.shotAt) or being hit (u.hitT) (`salvageHeal`). Elite units keep only their own faster veteran mending; host only; both times ride a Hidden Route trip |
| Radar Sweep (`sweep`) | Rebels, Vehicle Works | Operations Compound | A power (POWERS.sweep, `rfac`, `needs: 'radar'`): uncover a 6-cell circle for the side and allies, live sight there 5 s (G.sweeps, liveSight); 90 s cooldown per side, paused with no Radar Truck; ring drawn and sent only to the side and allies (`onlyTeam`) |
| Auxiliary Rocket Rack (`rack`) | Rebels, Vehicle Works | Operations Compound | In the normal game, skirmish and online, since 2026-12-12 (Taylor; was a test variant behind `?rack=1`); the computer buys it once it has two Scrapjaws: Scrapjaws take UNIT_DEFS.scrapjawR (40 AT rocket every 8 s since round 14, vehicles and structures, `noInf`), drawn with a two-tube rack. The cannon-only Scrapjaw stays the default |

- The research card lists, for each entry, what it changes ("Affects: ...") besides cost, time and needs.
- AI (`AI_RESEARCH`, `aiResUseful`): the new entries after the existing ones, each only once the side has two of the units it
  helps (Sweep: a Radar Truck); never the test rack. The Allied computer builds a couple of Sentinels (more against air), as
  the Soviets do Mobile SAMs. The computer does not build Command Carriers yet.
- Online: `commandDeploy` is a remote order; research stays private (PRIVATE in netcore); the sweep's fog goes out as any fog.
- Tests: `tools/sim/research12.js` (sections counter, escort, incendiary, carrier, salvage, sweep, rack, flow, net).

## Round 13: research panel, Soviet AI Command Carrier, carrier look, rack comparison (2026-12-09, PRIVATE, `rebels-art`, release hold)

- **Research panel** (Taylor disliked the parchment card): ui.js `upFill`/`openUpgrades`, CSS `.rs-*` in style.css. It reuses the General
  Rank panel's gunmetal (`.gr-panel`, `.gr-head`, `.gr-close`, `.gr-btn`) with the faction `--accent` on edges and the Research button only.
  Head: the building, what it is doing (`Researching / Paused / Waiting for credits: name · n%` or Idle), credits, Close (always in view).
  A list (its own scroll) of rows: icon (genicons.js `resIconURL(id, faction)`, original motifs in the `'rs:<id>'` cases), name, cost and
  time, a state chip and a bar. States (`rsState`): done, progress, held (a prerequisite lost), credits (waiting for credits), elsewhere
  (under way at another building of the type: the detail says where, `n cells <direction> of this one`, with Show to look there), busy (this
  building is researching another entry), locked, available. The detail area beside the list: icon, name, cost and time, the status line,
  the effect, Affects/Unlocks, Requires with each prerequisite ticked or missing, a bar; a fixed action area with Research and Cancel
  (always there, enabled or not). Live numbers are set in place (`data-lt`, `data-lw`), so the markup only changes when a state changes and a
  tap is not lost to a rebuild. Wide screens: 940 x 440 px. Narrow (`innerWidth < 900 || innerHeight < 520`): full height, the detail 46%
  wide, Close an icon (44 x 40). Checked at 1280 x 760, iPhone 13 and iPhone SE (3rd gen) landscape (emulated): nothing clipped, Close,
  Research and Cancel in the same place in every state, all at least 44 px tall.
- **Radar Sweep copy:** data.js desc and manual.js `POWER_TEXT.sweep` separate the 5 s of live sight (units seen moving) from the
  permanent exploration (ground and buildings stay mapped, as last seen). research13 `sweep` checks both.
- **Soviet AI Command Carrier** (ai.js `aiCarrier`, called from `aiThink`): planner AIs only. One carrier, ordered when it has CAR_GROUP (4)
  armed infantry and none is queued or behind the factory door (`G.doorQ`); after one is lost, another after 120 s. Its group: the densest
  knot of infantry within the aura radius, kept while CAR_KEEP (3) live. It drives to the group, DEPLOYs when the group is still and it is
  within CAR_NEAR (2.5 cells); when half the group is moving or it is further away, a move order (which packs it first, `moveUnit`). It has no
  weapon, so attack waves never take it. Command Relay: `AI_RES_MIN.relay = 1`, so it is considered only once a carrier is on the field.
- **Carrier look** (models.js `ccarModel`): a tall full-width cabin over the rear of the BTR hull, a pale band, a light roof, windscreen and
  side windows, radio boxes, two tall whips, and the mast stowed along the roof when packed (raised when set up). Rebaked (all sprite sets,
  normals).
- **Rack comparison** (test only; round 13 kept 60 / 6 s behind `?rack=1`, cannon only by default; round 14: 40 / 8 s): research13 `rack` and `escort` swap
  `UNIT_DEFS.scrapjawR.weapon2` dmg/rof in the test world only.

## Round 14: research panel states, HUD credits, carrier group choice, rack 40 / 8 s (2026-12-10, PRIVATE, `rebels-art`, release hold)

- **Primary action** in the research panel names the state when it cannot be pressed: Researching…, Paused, Waiting for credits,
  Under way elsewhere, Building busy, Locked, Complete ✓; otherwise `Research · $cost`. The completed row's border is a quiet 1 px edge
  (the gold COMPLETE badge stays); the selected row has a white outline and a lighter background, so it is the easiest to find.
- **Credits:** the panel showed `team.credits` while the HUD shows the rolling counter `team.shown`, so a capture could show two totals.
  The panel now shows the HUD's own figure: `updateSidebar` writes the same value into the panel in the same tick. Checked in a live game
  (research started from the panel, stalled by no money, paused by losing the Operations Compound, finished by the tick) at 1280 x 760 and
  iPhone SE landscape (emulated): equal in every capture.
- **Carrier group choice** (ai.js `aiCarrier`): in computer battles the densest knot was often a still guard at home that never needed
  healing. Every CAR_LOOK (8) s each knot of 4+ infantry within the aura is scored: 1 a soldier, +2 wounded (under 90%), +2 out of the base
  (`inBase`), +1 staged for a wave; it changes group when another scores half as much again plus 2. `c.healed` (world.js) totals what a
  carrier healed (tests). `tools/sim/carrier-matches.js` runs ordinary computer battles and samples it each second.
- **Rack candidate:** `UNIT_DEFS.scrapjawR.weapon2` is 40 damage every 8 s (was 60 / 6 s). research13 keeps both; its `mixed` section is the
  mixed-force playtest against heavier armour (cannon only, 40 / 8 s, 60 / 6 s, and a Rocket Crew swap).


## Round 15: the carrier and village houses, the rack comparison record, swapped starts (2026-12-10, PRIVATE, `rebels-art`, release hold)

Baseline kept: Round 14 (cdbf1108): research panel, research values, Command Carrier behaviour, Scrapjaw cannon-only by default with
40 damage / 8 s behind `?rack=1`.

- **Village carrier outlier (cause found, fixed).** Traced second by second (`carrier-matches.js` with the round-15 tracer; the battles
  are not seeded, so "seed 1400" picks the map and starts, not the exact run). On Crossroads Village the AI's infantry garrison the
  houses. `aiCarrier` counted soldiers in a house (or walking into one) in its groups, but the aura does not reach them (world.js skips
  `inHouse`). So the carrier picked a full house, set up beside it and healed nobody. Garrisoned soldiers have no destination, so the
  group never "moved" and the carrier never packed up. In one run its group of 7 was all inside a house near the map centre from 303 s
  to 840 s, the carrier set up beside it the whole time. In the before traces, 222 of the 228 sampled moments where it was set up with
  nobody in reach had garrisoned soldiers in its group. Fix (ai.js `aiCarrier`): soldiers in a house or ordered into one are left out
  of the candidates and of the kept group; and when no group is left outside, a carrier set up away from the base packs up and goes to a
  free spot at home (`scatterSpot`), where the next wave gathers. research13 `garrison` checks both (it fails on cdbf1108).
- **Repair waits** (seen in the same traces, unchanged): a damaged carrier sent to the Service Depot waits beside a busy pad without
  healing anyone; that is the depot queue working as for any vehicle.
- **Rack comparison record** (rank.js `ptArm`, `ptArmorHit`, `ptBuy`, `ptArmTick`; in `G.log.pt.armor`, saved, in the debrief and the
  match report): for each Rebel side its start cell, whether the rack test was on, when the rack finished, its first brush with enemy
  heavy armour (the first hit either way), Rocket Crews bought before and after it, Scrapjaws, Mortars bought and lost, Skirmishers,
  and damage to enemy heavy-armoured vehicles by weapon (the Scrapjaw cannon is AP, the rack AT: counted apart exactly).
- **Swapped starts:** `?pstart=0|1` (data.js `RESEARCH_TEST.pstart`, skirmish against the computer only; pvp ignores it): your side's
  half of the start list. Copper Bluffs 34,34 / 79,82; Crossroads Village 22,24 / 121,24. No flag: random as before.
- **Human comparison:** the kit (`.chatgpt15/playtest-kit.md`, private) has 8 skirmishes per tester, Copper Bluffs and Crossroads Village
  × both starts × cannon-only / rack, counterbalanced, plus the real-iPhone checklist (Research panel tap targets, bridge readability,
  the strike warning). Emulated iPhone SE landscape: research rows 342×50 px with 4 px gaps, Research / Cancel 138×44, Close 44×40
  (4 px under 44 tall; left as it is for the real-iPhone check).
- **Terrain bakes:** the package keeps the approved ground and crag bakes (copied from the round-13/14 package). `--check` still reports
  stale ground and crags (pre-existing); no replacement bake is adopted until it is checked against Copper Bluffs.

## Round 16: PC playtests, End battle → debrief, first performance look (2026-12-11, PRIVATE, `rebels-art`, release hold)

- **Real-iPhone playtest (Taylor, one game, Round 15 package served from their PC):** quit at about 20 min when the money ran
  out; the phone ran hot, about 10 fps once fighting started. No Playtest record (Quit mission skips the debrief, and the
  match report was refused, below), so the cannon/rack comparison is INCONCLUSIVE. The other iPhone checks are still pending.
  Taylor prefers to playtest on PC from now on (performance work stays on the list).
- **Match reports from Rebel games are refused:** the live `matches` table's check `matches_side_check` allows only
  `allies`/`soviets`, so Taylor's two POSTs on 2026-12-11 got 400 and their frame stats were lost. Changing the live database
  needs Taylor's approval (not done).
- **End battle → debrief (private):** with `?pstart=`, `?rack=` or `?ptend=` in the address, the Options (pause) menu of a
  single-player battle shows "End battle → debrief"; tap twice (the first tap reads "Tap again to end" for 3 s). The battle
  ends as `G.over.how = 'pt'`, the debrief is titled "Battle ended (playtest)" ("ended early for the playtest" in its line),
  the match report counts it as quit, and the Scorecard keeps the Playtest record. Hidden online and without those flags.
- **Performance, first look (SCRIPTED/EMULATED: headless Chromium, 844x390 at 3x, CPU slowed 4x, SwiftShader WebGL; relative
  only, the real iPhone is pending).** A 26 v 26 fight at the bridge, scratch `fightprof.js` (r16):
  - Over `file://` Copper Bluffs' rock pictures cost about 8 ms a frame: `pics/rocks.webp` is never loaded there, so
    `tpackRockFlip` makes a new canvas for each flipped rock every frame and WebGL uploads each one. Served over http (as
    on the phone) this does not happen; still worth caching the fallback.
  - Over http, about 7-11% of the time is `texImage2D` re-uploads: the moving water's two masks (look.js `waterMasks`,
    256x384) every frame, on River too. Water must keep moving (owner's rule); a lower refresh rate is a candidate.
  - Smoke: 110-250 smoke effects in a fight (G.effects up to ~380); the effects part is 7-14 ms a frame.
  - The simulation is small (~3.9 ms a step, CPU slowed 4x); drawing and the browser's own raster work dominate.
  - The game already steps its resolution down (ui.js `autoRes`, 2x → 1.5x → 1x on phones) when frames are slow.
- **Test flags (Taylor: "try them behind a test flag"), private, off without them:** `?water=N` fills the waves and foam at
  most N times a second (default 30) and rounds their box to 4-cell steps so a moving camera does not refill them each frame;
  `?smoke=N` draws at most about N smoke puffs on screen (every k-th kept; the battle's effects are unchanged, so saves,
  replays and online play are not affected). SCRIPTED, same fight, 3 s windows: `water=10` cut water uploads 38 → 14;
  `smoke=60` cut effects drawn 278 → 144 a frame. Frame rates moved within the emulator's noise (6.2-7.7 fps); a real
  comparison on Taylor's machines is pending.

## Round 17: Rocket Emplacement marker and crew, Rebel HQ on dirt, secondary income (2026-12-11, PRIVATE, `rebels-art` from 7d1ae0c4, release hold; all values are private playtest values, Taylor decides)

- **Rocket Emplacement (Rebels):** its owner sees a thin teal outline round the footprint (art.js `campMark`, `CAMP_TEAL`),
  stronger with corner ticks while selected; drawn only when `b.team === G.me`, so never for an opponent or spectator. Enemy
  camouflage is unchanged (hidden idle, seen while firing, hidden again after `CAMO_REVEAL`). The crew is protected while the
  post stands (world.js `damage`): a hit on a crewman (direct, splash, fire) goes to the post instead, once per blast
  (`blastOnce`); crew never burn. All three still fire and earn veterancy. When the post falls, the whole crew is removed once
  (losses and the attacker's kills counted once); selling it still lets the crew walk out. Test: `tools/sim/remp-r17.js`.
- **Rebel Field Headquarters on dirt:** the grey slab came from two places: the model's own `slabV` base (removed from
  `rbHqModel`) and Copper Bluffs' `pads` (concrete squares baked into the approved ground). The pad under a Rebel yard is
  covered with packed dirt as the yard is placed (world.js `rebelPads` → look.js `concreteDecal(..., 'rbpad')`, a ground mark,
  so it saves and relays to guests). The bake is untouched; Allied and Soviet pads stay concrete.
- **Secondary income (income.js; data.js `income` on the structures):** about $600 a minute each at full operation, first
  payout only after a full cycle, host only.
  - Allies, **Supply Drop Pad** ($2,000; Tech Center + Airfield; one a side): every 50 s a cargo plane (the `transport` with
    `flight.key 'supply'`) takes off from the map edge behind the pad (away from the enemy) and drops a crate on it; $500 when
    the crate lands (2.2 s). Shot down first, or the pad sold, destroyed or captured by then: nothing, a missed delivery. Low
    power holds the timer; a crate already falling still lands.
  - Soviets, **Signals Bureau** ($1,200; Tech Center; one a side) and **Signals Operators** ($250; Barracks; at most 4 a side,
    queued ones counted): an operator standing still 1.5 s sets up a field terminal (3 s), then earns $2.50 a second while the
    side has a finished Bureau and power. Moving, a transport or a house packs it up; dead, its income stops that step.
    "Standing still" is `!moving && !dest && !needPath` (a unit's `path` keeps its last steps after arriving).
  - Rebels, **Trade Depot** ($2,000; Operations Compound + Service Depot; one a side): $250 every 25 s; no power, no plane.
  - Sold or destroyed: stops at once. Captured: a fresh cycle for the new owner (`b.inc` reset; a plane already flying for the
    old owner pays nothing). Each payout is credited and recorded (`team.stats.income`) in the step that earns it, and the
    timers, plane and crate are plain data in `G`, so a save or a reconnect never pays twice.
  - HUD (owner only): a gunmetal plate under the structure (next drop/trade, plane inbound, crate landing, LOW POWER, delivery
    shot down, operators active and $/min) and a mast mark over each operator (amber setting up, green on the air). Opponents'
    snapshots carry no timers (netcore: only a falling crate). Debrief Scorecard: a row per source and "Secondary income"
    beside Ore harvested.
  - AI: Trade Depot after the Service Depot, Signals Bureau after the Tech Center, Supply Drop Pad after the Airfield
    (`aiNextStructure`), operators to the cap with $500 in reserve (`aiSignals`); operators set up at the rally point.
  - Art: original voxel models (models.js `supplyPadModel`, `sigBureauModel`, `tradeDepotModel`, the operator's radio pack
    in `infModel` 'signals', `sigTerminalModel`), drawn live (not in the baked sheets).
  - Tests: `income-r17.js` (rules, SCRIPTED), `income-online.js` (host and guest on a test server, EMULATED),
    `income-ai.js` (computer battles, SIMULATED).
- **Computer battles, Hard v Hard, 30 min, one seed, Copper Bluffs and Crossroads Village, each pairing with starts swapped,
  with income and without (SIMULATED):** Rebels built the Trade Depot first (median 6:35, first payout 6:59, ~$12.6k a
  battle), Soviets the Bureau at 8:25 (operators on the air 65-99% of their time, ~$8.3k), Allies the pad at 10:41 (one of
  eight never did; ~$7.1k; 113 drops, 1 shot down). The computer harvests $120-340k of ore in that time, so income was 3-11%
  of it. Battles without a result by 30:00: 8 of 12 with income, 6 of 12 without; decided ones lasted longer (median 24:14 v
  21:57). A weak sign that income helps a defender; per-battle changes are not causal (one seed; any change in the build
  diverges the battle). Not measured: human play after the ore runs out, where $600 a minute would be all of a side's income
  (Taylor's Round 16 game ran out of ore around 20 min); that is the likelier turtling risk, behind a bridge or not.
- **Checks:** the sprite check (`bake-sprites --check`) reads STALE since this round because its hash covers all of
  models.js; no baked Allied or Soviet model changed (the new models are drawn live). Rebake at release time.

## Round 18: validation, the cost of secondary income, the depleted-ore hold (2026-12-11, PRIVATE, `rebels-art`, release hold; nothing in the game changed)

Evidence labels: SCRIPTED (staged, no computer), SIMULATED (computer v computer), EMULATED (headless Chromium, SwiftShader;
PC 1600x900, iPhone 13 landscape). Physical PC and iPhone checks are PENDING.

- **Rebel fixes in normal play (EMULATED).** A menu-started Copper Bluffs skirmish, both starts, PC and phone: a real mouse
  click (and a touch tap) selects the idle camouflaged Rocket Emplacement beside trees and rocks; a click on empty ground and a
  right-click deselect. The opponent never sees it idle, sees it while it fires and after it re-camouflages loses it (4 s, and
  no enemy ground unit within 3 cells). The crew stays inside, shoots air and ground, keeps a rank from its kill, and takes no
  damage until the post falls (then it is gone with it). The Field HQ stands on dirt at both starts and after an MCV deploys.
  Round 17's "a PC mouse click selects nothing" was the old harness, not the game.
- **Phone ground defect found (EMULATED, shared renderer, not fixed here):** with the resident ETC ground (`gl.js`, phones),
  part of a new structure's pad can be grey where it lies in a 512-px tile that has taken many marks (reproduced after the
  emplacement fight, SE start); `?gl=rgba` and `?gl=noresident` draw it right, and the ETC encoder itself keeps the colour
  (round trip in node). Left for the renderer owner; to be confirmed on a real iPhone.
- **Cost of income** (`tools/sim/income-r18.js`). Normal matches (SIMULATED, 12 battles): tech access Rebels 4:30-5:59, Soviets
  6:00-8:44, Allies 8:02-10:59; first payout Rebels 5:58-7:40, Soviets 6:46-9:50, Allies 10:16-12:09; payback after the queue
  Rebels 4:00, Allies 4:21-5:02, Soviets 4:47-14:20 (Operators replaced: 51 of 76 killed); median income by 20 min Rebels
  $8,000, Soviets $5,578, Allies $4,500; income was 3-11% of the ore mined. One Supply plane of 114 was shot down.
  Staged counterplay (SCRIPTED): 1 or 3 Mobile SAMs never stop a delivery (the plane drops first); 6 on the approach line cost
  $1,500-2,000 in 4 min; moving the Operators costs about $80 and 9 s each time; killing two costs $100 and $500 to replace;
  a destroyed Trade Depot costs $500 missed, $2,000 to rebuild and 76 s.
- **Depleted-ore hold** (`tools/sim/bridge-hold-r18.js`, SIMULATED, 12 matched saves, 36 runs). Copper Bluffs ran out of ore at
  7:30-13:05 (Crossroads Village not by 24 min in 5 of 6). Over the next 10 minutes income went mostly into units, little into
  defences (+$0-400 a side on average); breakthroughs were unchanged in 10 of 12 saves (one Bluffs save broke open only at
  $600, one Village one held only at $600); the two Bluffs stalemates stayed stalemates at every setting. The $300 rate is
  harness-only (payouts x0.5 in the test). The human A/B package uses `tools/ab/ab-harness.js` (package only).
- **Recommendation for Taylor:** keep $600/min; change the Rebel Trade Depot's timing, not the rate (details in the Round 18
  report).
- Integration preparation: `plans/rebels-integration.md`.

## Round 19: Trade Depot start-up candidate, quick bridge A/B, grey-tile handoff (2026-12-11, PRIVATE, `rebels-art`, release hold; defaults unchanged, Taylor decides)

Evidence labels as in Round 18: SCRIPTED, SIMULATED, EMULATED. Physical PC and iPhone checks are PENDING.

- **Trade Depot start-up (private candidate, off by default).** `?tradeup=1` (data.js `RESEARCH_TEST.tradeUp`, kept by the
  battle as `G.tradeUp`, never online) gives each side a one-time 150 s trade start-up (income.js `TRADE_STARTUP`) before its
  first depot pays: first payment 175 s after completion, then $250 every 25 s ($600/min unchanged). The start-up is per side
  (`team.tradeUp`, counted once a tick however many depots), runs only while the side has a finished depot, and is never
  restarted: a depot destroyed during it leaves the rest for the rebuild; once it is over, a rebuilt depot pays after the
  standard 25 s. A captured depot runs on the new owner's start-up; the old owner keeps what it had. Plain data, so saves keep
  it; snapshots send it (`inc.up`) to the owner only. The plate reads "Setting up trade · first m:ss".
  Test: `tools/sim/trade-startup-r19.js` (SCRIPTED, 10 checks).
- **AI comparison (SIMULATED,** `SEEDS=2 TRADEUP=0|1 income-r18.js ... ai bluffs,village soviets-rebels,rebels-allies 20`, 16
  battles a setting, identical until the first payment): first payout 24-25 s against 174-175 s after completion; Rebel
  income by 15 min median $5,000 against $3,500, by 20 min $7,750-8,000 against $6,250-6,500 (net of all depots built,
  replacements included: $3,500-6,500 against $2,000-5,000); payback 8:41-10:43 against 11:11-13:13. Copper Bluffs: the depot
  paid before the ore ran out in 6 of 6 games at the current timing, 3 of 6 with the candidate.
- **Quick bridge A/B (human, PENDING):** `tools/ab/ab-r19.js` (package only): two saves from Round 18 (the Copper Bluffs
  stalemate and a Crossroads Village control), the player in the defending (Soviet) seat, income off and $600/min in an
  alternating order (`?game=1..4`, `&order=b`), with an on-screen 10-minute record (defence built, units bought, crossings,
  far bank, key structures lost).
- **Grey ground tile (EMULATED, shared renderer, handed off, not fixed):** with the phone's resident ETC ground, the part of a new
  Construction Yard's pad that lies in ground tile (3,3) (world px 1536-2047 both ways; the pad crosses into (4,3) at x 2048)
  can show grey after the SE-start emplacement fight on Copper Bluffs. Intermittent and transient: Round 18 2 of 2 runs,
  Round 19 1 of 3 runs of the same steps (and 0 of 8 shorter variants: wreck, rubble, 60 craters, viewer switch, tank kill);
  where it appears it is gone within 24 s, as later folds of that tile arrive. `?gl=rgba` and `?gl=noresident` never show it.
  Hypothesis (unconfirmed): the async fold of a heavily marked tile (resident overlay replaced before the new compressed block is ready), not
  at a mark type. The fix stays with the RA2 foundation renderer work; graphics defaults unchanged.

## Round 20: playtest handoff (2026-12-12, PRIVATE, `rebels-art`, release hold; defaults unchanged, Taylor decides)

Evidence labels as before: SCRIPTED, SIMULATED, EMULATED. Physical PC and iPhone checks are PENDING.

- **Bridge A/B kit validated (EMULATED).** `tools/ab/ab-r20.js` (was ab-r19.js; package only, the page `ab20.html`). All
  eight links (`?game=1..4`, orders a and b) load the right save: map, the Soviet defending seat (Bluffs seat 0, Village seat
  1), $2,000 each side, ore 0, the right income setting and default Trade Depot timing (`G.tradeUp` false). The record box
  (now top left, with a `check:` line) freezes at 10:00 or when the battle ends earlier, with an outcome: HELD 10 MINUTES,
  BROKE OUT (an enemy key structure down, or won) or OVERRUN (lost, or Construction Yard and War Factory both gone). A loss
  first seen in the tick that passes 10:00 stays out of the record. Fast-forwarded to 10:00 with an idle defender, income ON
  paid about $6,000 a side and OFF $0. Harvesters loaded at the save still unload (a few thousand credits, both settings).
  Human results PENDING.
- **Economy for Taylor (SIMULATED, Round 19 runs):** per Copper Bluffs battle, the Rebel depot's first payout from
  completion (25 s against 175 s) and from the map's ore running out. Current timing paid 1:03-3:21 before the ore ran out
  in all 6; the candidate paid 0:04-0:50 before it in 3 and 0:39-1:26 after it in 3: up to 1:26 with neither ore nor trade
  income. Kept separate from the bridge A/B.
- **Grey ground tile (EMULATED, corrected):** `tools/sim/grey-tile-r20.js` captures +1 to +30 s after the deploy. The grey
  part of the new yard's pad in tile (3,3) shows in 2 of 3 default (resident ETC) runs at +1 and +3 s and is gone by +6 s.
  It also shows at +1 s with `?gl=rgba` (resident, uncompressed). `?gl=noresident` and the clean-deploy control are clean at
  every time. Round 18's "rgba is clean" and Round 19's "1 in 3" came from later single captures; Round 19's "+24 s/+60 s"
  labels were +30 s/+90 s. So it is a resident-path problem, not ETC compression. The asynchronous tile update remains a
  hypothesis. The fix stays with the RA2 foundation renderer work; graphics defaults unchanged.

## Round 21: bridge playtest kit closed out (2026-12-12, PRIVATE, `rebels-art`, release hold; defaults unchanged)

- **Kit `tools/ab/ab-r21.js`** (was ab-r20.js; package page `ab21.html`). The outcome now comes only from the frozen record
  (10:00, or the battle's end), in this order: battle won or lost before 10:00 (BROKE OUT / OVERRUN); no Construction Yard and
  no War Factory standing at 10:00 = OVERRUN, even after destroying an enemy key structure ("after breaking out"); an enemy
  key structure destroyed = BROKE OUT; else HELD. The record shows Construction Yards and War Factories standing (and at
  the load), defences lost, key losses grouped by type, and money split into cash at the load, harvester cargo at the load,
  ore credits delivered since the load and secondary income since the load. Nothing after the freeze changes the record.
- **Village reconciled (EMULATED):** the Soviet base in the Village save has 2 Construction Yards and 4 War Factories; the
  idle defender lost some but never all of both in 10 minutes (4 runs), so HELD was right; Round 20's report merged two runs.
- Balance handoff labels the timing gap "time from map ore below 10% to first trade payout". Balance iteration stops until
  human results come back. Renderer captures (resident ETC, resident RGBA, noresident, control) handed to the RA2 renderer
  work; the iPhone check stays PENDING.
- **Waiting for human results (Taylor, 2026-12-12).** `rebels-r21` is the private playtest baseline; the four-game kit runs in
  both orders. No balance changes until Taylor supplies results. Trade Depot stays 25 s / $600/min; 175 s stays offline and
  opt-in (`?tradeup=1`). When results arrive: pair each tester's income-on and income-off games on the same map and compare
  defences lost, rebuild spending, units bought, crossings, key structures lost, ore delivered and secondary income. On
  Copper Bluffs say whether the added income went into a counterattack, replaced defences, or was banked. Village is a
  separate scenario (different opponent and save), never pooled with the Bluffs. The grey tile stays with the RA2 renderer
  work; record the physical iPhone result separately when it comes. Release hold on all pushes, merges, deploys, publishing.

## Round 22: no limit on income sources (2026-12-12, owner's call after the bridge playtest; single player and online)

- **Human playtest (physical PC, owner, Round 21 kit, order a, games 1-2 then stopped: "no need to do any more tests").**
  Copper Bluffs, Soviet defender: income off held to 9:04, $6,340 of units, 37 over the river, none deep, out of money
  ($130); income on held to 4:08, $9,230 of units, 39 over the river, none deep, $1 (spent as it came in). No defences lost
  or rebuilt in either; no key structures lost on either side. Village not played. Results in the Round 21 handoff.
- **Owner's rule:** players and the computer build as many income sources as they want, with no overall ceiling. Supply
  Drop Pad, Signals Bureau and Trade Depot lost `max: 1`; every pad and depot runs its own timer (income.js already worked per
  building). Signals Operators: 4 for each finished Bureau (`world.js unitMax`, queued counted); losing a Bureau idles the
  extra Operators (earnings capped, the plate shows "over the Bureau cap"). Rates unchanged: Trade Depot $250 / 25 s,
  Supply Drop Pad $500 / 50 s, Operator $150/min. The 175 s Trade Depot candidate (`?tradeup=1`) is still offline and opt-in.
- **Computer:** once its first source stands, adds another (Rebels Trade Depot, Allies Supply Drop Pad, Soviets Signals
  Bureau, whose 4 Operators follow) while its cash is over `econ.incRich` (Easy $5,000, Normal $3,500, Hard $2,500) and at
  least two defences are up, to `econ.incMax` (Easy 1, Normal 2, Hard 3). data.js DIFFICULTY.
- Online: the game server runs the same scripts, so it needs a redeploy with the release; release hold until Taylor approves.
- Test: `tools/sim/income-stack-r22.js` (SCRIPTED checks pass; `ai` SIMULATED). income-r17.js and trade-startup-r19.js pass.

## Round 23: unlimited income validated (2026-12-12, private, `rebels-art`)

- **Tests:** `income-six-r23.js` (SCRIPTED: six of each source through the ordinary queue, 24 Operators, edge cases, save and
  continue), `income-six-online-r23.js` (EMULATED: six sources a side on an in-process test server, host and guest, reconnect),
  `ai-spend-r23.js` (SIMULATED diagnosis: every AI structure decision logged; what holds a rich side's spending back),
  `income-stress-r23.js` (SIMULATED: Copper Bluffs bridge save, 1/3/6 sources defended or exposed, matched cash). All passed;
  the AI never went over `incMax` in 12,604 logged decisions.
- **Fix:** a Supply crate still falling when its pad is sold, destroyed or captured now counts as a missed delivery and gives
  the "Supply delivery lost" notice (income.js `team.crates`, plain data). Nobody was ever paid for it; only the stat and the
  notice were missing.
- **Diagnosis (no change):** the late-game banked money is mostly the army cap by worth (Hard `armyWorth` 28,000, below
  Normal's 45,000), with every structure built and income at its limit; units also wait at home for the planner's wave hold and
  attack gap. The Easy/Normal/Hard 1/2/3 income limits are hard stops (`n(inc) < incMax`): whether they should be preferences is
  Taylor's call.
- **Flags, not changed:** Operators queued before a Bureau is lost still train if another Bureau stands (idle over the cap); the
  Soviet AI can sit on low power with $0 after the ore runs out, idling its Operators.
- **Recommendation to Taylor:** keep unlimited income and the rates; make Hard's spending ceiling the next AI change (army worth
  cap at least Normal's) before touching the income thresholds.
- The Round 22 human result is an early-stop comparison on the older one-source economy. Carried forward: physical iPhone check
  PENDING, Twin Lakes capture failure, stale bake checks. Online needs a server redeploy under the release hold.


## Round 24: Hard AI spending, the Signals queue hold, what stacking costs (2026-12-12, private, `rebels-art`)

- **Signals queue hold (prototype, both modes, world.js `opHeld`):** a queued Operator that no longer fits under the cap (4 for each
  finished Bureau, after a Bureau is lost) is held: no progress, no cost, progress and paid kept, refunded on cancel, the infantry
  behind it train, it goes on when a Bureau is rebuilt (standing Operators count first, then the queue in order). `activeItem` skips
  held items; the plate (income.js `incLabel`) tells "earning", "set up over the Bureau cap", "not set up" and "held in the queue"
  apart; the cameo shows ON HOLD (ui.js, code-checked only). Test: `signals-hold-r24.js` (SCRIPTED, PASS).
- **Hard army worth $28,000 v $45,000** (`ai-cap-r24.js`, SIMULATED, Bluffs and Village, 18 battles per cap): $45k gave +20% units
  committed and +20% deep crossings, 9 v 5 of 18 battles decided, 11% less banked, idle army +7%; the 100-unit count cap then binds
  (Rebels). Not changed: the recommendation to Taylor is to raise it.
- **Bought income** (`income-buy-r24.js`, SIMULATED, Bluffs, equal cash, normal production, targets 1/3/6): army spending stayed about
  $95k whatever the target and outcomes did not move; the extra income was banked; at six the payback ran to 16:41 and 15 sources
  were lost in 5 of 12 runs; after payback the AI spent on army, almost nothing on defences. Rebels pay back fastest (7:30 at one),
  Soviets often miss the target.
- **Recommendations to Taylor:** raise Hard army worth to $45,000 (count cap next); keep the Operator hold (rendered cameo check
  before release); let the AI go one source over its target only when it cannot spend (army at a cap, nothing to build), cash over
  twice the price, no source under attack, Rebels first, and only after the army-cap change.
- Report: scratchpad `r24/REPORT-r24.md` (not in the repo). Carried forward: physical iPhone PENDING, Twin Lakes capture failure, stale
  bake checks; online needs a server redeploy under the release hold.

## Round 25: Hard unit cap 100 v 120, the Operator hold on screen, bought income clarified (2026-12-12, private, `rebels-art`)

- **Hard army worth $45,000** is in `data.js` as the private candidate (was $28,000; Taylor to approve).
- **Unit cap 100 v 120** (`ai-units-r25.js`, SIMULATED, Bluffs and Village, 18 matched battles each, wave timing held at 100):
  - What 120 changed:
    - time at the count cap: 17% → 9%
    - units per launch: 41 → 44
    - deep crossings: +15%, mostly Rebels (units per launch 45 → 55)
    - launch gap: 203 → 227 s
    - Soviets on Bluffs: worse
  - Battles decided: 9 at 100, 8 at 120.
  - Headless cost: +15% ms per update late in the battle.
  - Rendered frames (`frame-late-r25.js`, EMULATED, software 2D in headless Chromium, relative only): no difference between the caps; frame time followed the units on screen.
  - Recommendation to Taylor: keep 100, and keep 120 test-only. A Rebels-only 120 would be the next test.
- **Operator hold on screen** (`signals-hold-ui-r25.js`, EMULATED desktop and iPhone 13, PASS):
  - The cameo shows ON HOLD with its progress kept while a Rifleman trains.
  - The plate reads "(n held in the queue)".
  - Cancel through the sidebar (right-click, or press and hold) refunds exactly what was paid.
  - An order at the cap is refused.
  - It trains on once a Bureau is back.
  - On phones the ON HOLD label fills the cameo, so the progress is hard to see.
- **Bought income**, from the Round 24 logs:
  - Allies met the target 11 of 12 times; Rebels 12 of 12; Soviets 8 of 12. The Soviets fall short because Bureaus need Operators: some never paid back, and some lost or ran out of cash.
  - Defences after payback: under $100 a minute for every faction.
- **Report:** scratchpad `r25/REPORT-r25.md`.
- **Carried forward:**
  - physical iPhone check: PENDING, now also covering frame time with large armies
  - Twin Lakes capture failure
  - stale bake checks

## Round 26: the held Signals Operator cameo on phones (2026-12-12, private, `rebels-art`, looks only, both modes)

- **What changed (style.css, phones and the classic sidebar; the PC tabs and the remaster sidebar are untouched):**
  - A held cameo's ON HOLD is now 9px on one line. Before, it was 13px and wrapped onto two lines in the 56 × 46 phone cameo.
  - The saved progress is now an amber bar on a dark track just under the label, clear of the name (`.cameo.hold .clock::before/::after`, its width from `--p`).
  - Training, queued and ready cameos look as before.
- **Test: `signals-hold-ui-r26.js` (EMULATED, normal zoom; desktop, iPhone 13 landscape, iPhone SE landscape), PASS:**
  - The layout is checked from the page: one line, inside the cameo, the bar as wide as the saved progress.
  - Phones, the cancel check: press and hold cancels the held Operator and refunds exactly what was paid ($113.89, read at the cancel itself).
  - Every screen, the resume check: a Rifleman trains behind the held Operator while it keeps its progress. Once a Bureau is rebuilt, the same queue item goes on from its saved 0.456.
- **Pending:**
  - physical iPhone check
  - late-army WebGL performance
  - Twin Lakes capture failure
  - stale bake checks

## Round 27: physical iPhone kit (2026-12-12, private, `rebels-art`; the game unchanged)

- **Package:** `tools/kit/pack-r27.py` builds the single-file game (commit a5f89348: Round 26 sidebar, Hard 100 units and $45,000) with the asset folders. It adds `kit27.html`, the same build with `tools/kit/kit-r27.js` added last, and the Round 25 save `late-bluffs-1-soviets-rebels-100.json`.
- **How Taylor opens it:** served from a computer over Wi-Fi (`py -m http.server 8000`). Nothing is published.
- **`?case=hold`:**
  - Staged skirmish as the Soviets: enemy off, $50,000, two Bureaus, four Operators set up.
  - "Lose a Bureau" and "Rebuild Bureau" buttons.
  - The box follows the first Operator queued, every frame. It reports where it was held, where the same item resumed, and "Saved progress kept".
  - A cancel is recorded at the moment it happens: paid against refunded, EQUAL or NOT EQUAL.
  - The buttons are never redrawn: a box redrawn 4 times a second swallowed a tap in the first emulated run.
- **`?case=late`:**
  - The save loads through Saved games; the camera goes to the busiest fight (both sides weighted).
  - 5 s to settle, then 30 s counting frames actually drawn (`GLR.frames`) against the 30 fps phone target: median, p95 and worst gap, stutters over 50 ms, hitches over 100 ms.
  - The box shows WebGL ACTIVE or NOT ACTIVE, and flags software renderers (SwiftShader and others) to be kept separate.
  - It also shows the GPU, iOS version, screen and the Graphics menu's settings.
- **Pre-check:** `tools/kit/check-r27.js` (EMULATED, iPhone 13 and SE profiles, the package over HTTP), 12 of 12 on each:
  - resume within one game step of the hold (53.9% → 54.4%)
  - cancel refund equal ($131.94 and $133.33)
  - late case: headless reports SwiftShader and is labelled SOFTWARE; its 9 fps is not a phone result
- **Physical results: PENDING** (Taylor).
- **Carried forward:** Twin Lakes capture failure, stale bake checks.

## Private Windows test app: Red Horizon Rebels Test (2026-12-12, private, not released)

- **What it is:** a side-by-side private copy of the Windows app carrying the Rebel gameplay checkpoint `a5f89348`. Built
  from `desktop/` with the same launcher, `main.js`.
- **Identity** (`desktop/private-builder.json`): its own app id and name, "Red Horizon Rebels Test". So it gets its own
  install folder and its own `%APPDATA%\Red Horizon Rebels Test`. The installed Red Horizon and its saves are never touched.
- **Private mode** (main.js `PRIVATE`): it is on when `game/private-build.json` exists, which `scripts/prep-private.js`
  writes. The public build never has that file. In private mode:
  - there are no updates, since the public releases would replace it;
  - every http, https, ws and wss request is cancelled, so it is offline and no match reports go out;
  - the window title is fixed;
  - `userData/gpu-check.json` is written 8 s and 90 s after load. Its `hardwareWebGL` needs the game's WebGL on with frames
    drawn, a renderer that isn't SwiftShader, WARP or Basic Render, and Chrome's `webgl` feature enabled.
- **Build** (from `desktop/`):
  1. `node scripts/prep-private.js <label>`. It copies every asset folder the game loads.
  2. `npm i --no-save resedit@2`.
  3. `npx electron-builder --win zip --x64 --config private-builder.json --publish never`.
- **Notes on the build:**
  - The exe's icon and version are set by `scripts/private-afterpack.js` (resedit), because wine crashes in the cloud
    container, which also blocks the NSIS installer there.
  - The zip goes with `desktop/private/*.bat`: backup, install with shortcuts, and GPU report. `CHECKLIST.md` holds the
    Windows checks W1–W10.
- **Check:** `xvfb-run -a node tools/kit/desktop-private-check.js <linux-unpacked exe> <out>` on a `--linux dir` build of
  the same config (EMULATED, no GPU).
  - Covers: menu offline, Rebels v Soviets on Bluffs, save, full close, reopen, Continue, Allies and Soviets starts.
  - Result: 14/14 on 2026-12-12.
- **Note on the public app:** `scripts/prep.js` copies only src, music, maps, icons, sprites, sprites-hd, normals-hd,
  grounds and cliffs-hd. The game also loads images, pics, sprites-rm, normals, normals-rm, grounds-hd, cliffs, textures
  and tpack, so the public Windows app may be missing those. Not changed; the owner decides.

## The Rebels released into the main game (2026-12-12, version 2026.12.12.1)

- **Owner's decision (2026-12-12):** "Update the main build of the game with this rebels build": the release hold is lifted.
  Target: the owner's build and the testers' build (web, Windows app, game server). Modes: single player and online.
  Candidates: everything as tested at checkpoint `a5f89348`.
- **What merged:** the private branch `rebels-art` (73 commits from base 13b429c0) into `claude/cross-platform-game-k2d9lb`
  at 2026.12.12. One conflict, `aiFindSpot` in ai.js: both kept (the navy's Outpost yard, then the Rebel Route Post spot).
  It brings the Rebels, Copper Bluffs, Research, General Rank, secondary income, and Hard at $45,000 army worth / 100 units.
- **The notes above marked PRIVATE or "release hold" are history now.** The URL-flag experiments (`?rack=1`, `?pstart=`,
  `?tradeup=1`, `?gather=a`, `?caswarn`) stay off unless the flag is in the address.
- **Online:** server.js `faction` accepts `rebels` in every battle size and the lobby always says `rebels: true`; net.js
  `sidesFor` offers them when the room is on a server that says so (an older server does not). Phone-to-phone rooms still
  offer Allies and Soviets only (that lobby was never tested with the Rebels). `REBELS_TEST=1` now only unlocks the lobby's
  pace and drop candidates on a private test server; the public server plays pace `control`, drop 32.
- **Tested for the release:** `server-rebels.js gate` (rewritten as the release check: plain pages offered the Rebels on the
  public configuration, a Rebels v Soviets battle starts on both phones, a 2 v 2 room keeps `rebels`). Not tested: an online
  team battle with the Rebels played through, and anything on a physical phone (the iPhone kit of Round 27 was never run).
- **Bakes:** every bake was rebaked for the release (the bake code hash covers models.js, which the Rebel models changed).

## Copper Bluffs hotfix: water and cliffs (2026-12-12, version 2026.12.12.3, owner: "update both builds with that fix")

- **Symptom (2026.12.12.1 and .2, computers with HD graphics):** broad water under the bases and across dry land, the bridge on
  dry grass, trees and units "in water"; the crags plain green-topped blocks. The simulation was right all along (`G.terr`,
  pathing, placement, the bridge: `tools/sim/bluffs.js` 53 ok, unchanged).
- **Cause 1, the water:** Copper Bluffs' HD ground is baked at 2 px per world px (`grounds-hd/`, `src.k` 2). gl.js `resStart`
  (the resident ground sheets; on computers `RES_RGBA`) took every sheet as 1x and drew its top-left quarter at twice the size.
  The source branch (`claude/ra2-terrain-integration`, 18d672b) had k-aware code there (and a computer returned for k > 1); the
  port into the private build (4df78c8) left it out. Fix: `resStart` returns for `src.k > 1`, so the HD ground stays in
  art.js's tiles, which read it at its own k (as the source did on computers). Phones with HD ground get tiles too.
- **Cause 2, the cliffs:** the release's "every bake rebaked" ran `bake-ground.js` and `bake-cliffs.js` over `file://`, where the
  terrain pack's artwork never loads: Copper Bluffs' ground and crags were baked plain under key `d3aa908a`, which play never
  computes (play: ground `eb54fb7d`, crags `c7182481`). So the standard ground was painted live and both crag sets were made in
  play without their pictures. Fix: the approved bakes from 750992b (the private build) restored with their manifest entries.
- **Guard:** both bake tools now hold terrain-pack maps (art.js `tpackMap`) unless `BASE=<http url> ONLY=<map>`: files and
  manifest entry kept, left out of `--check`. Test: `tools/sim/terrain-bakes.js` (keys against play, crag sheets loaded, no 2x
  resident ground, drawn water against `G.terr` at the starts and bridges, every map, HD off and on); FAILs on 2026.12.12.2.

## PC radar fills the sidebar (2026-12-12, not released, computers only, both modes, looks and input only; Gate 1 of the Rebel expansion)

- **Taylor's ask:** the radar should fill the width above the build sidebar, keep the map's aspect ratio, and be the same box with
  and without radar. Before: a square `min(100%, 15vh, 150px)` wide, centred (108 px at 1280x720, 150 px at 1920x1080).
- **Now (tabbed sidebar, not spectating or replays):** the radar box is the sidebar's full width and 1 / sin(33.4 deg) = 1.8166
  times as wide as tall (style.css), so about the old height (187x107 at 1280x720, 223x127 with the 236 px sidebar). The map is
  drawn as the battlefield shows it, turned and tilted (ui.js `drawRadarIso`: a flat map a pixel a cell, then `toView` as a canvas
  transform), so it is a diamond with a dim green rim, the screen's outline is a rectangle, and the corners are CRT glass with a
  faint grid. NO RADAR / RADAR OFFLINE static fills the whole box. Units stay upright dots (Minimap units).
- **Input:** `radarWorld` turns a click or drag in the box back into the world (`fromView`, clamped to the map); chat pings use
  it too (`Chat.drawRadar` takes a mapping function). A square canvas (touch screens, spectating) keeps the old drawing and maths.
- **Measured:** clicks at five map points put the screen's centre on the aimed point (0 px off) at 1280x720 and after a resize to
  1920x1080; cards in view unchanged (11). A full-width square was also tried: 187x187 at 1280x720, one card row fewer (10).

## PC radar, version C (2026-12-13, not released, computers only, both modes, looks and input only)

- **Owner's pick** after comparing A (as it was), B (3:2 box, 20% taller) and C on Copper Bluffs: C. B drew the same size
  diamond with 10 px of empty glass above and below and cost a row of build cards at 1280x720 (11 -> 10).
- **C (ui.js `drawRadarIso`):** the compact box (177 x 97 CSS px at 1280x720, border box), unit markers 2.4 CSS px, a quieter camera
  rectangle (a 0.6 px soft line, alpha 0.62, on a faint dark edge 2.5x as wide). Markers are whole backing pixels
  (`radarBS()`: the canvas's own backing px per CSS px, which the automatic resolution can lower), so 2.4 px is 2 px at 100%,
  3 at 125%, 4 at 150%; their edge is black at 0.80, at least one backing pixel; all edges are drawn before all colours.
- **One scale:** `isoQ` fits the whole diamond with the same scale both ways, centred.
- **Content box (computers):** the canvas is sized to its content box (inside the 2 px frame) and clicks, drags and pings are
  mapped on it (`radarBox()`); before, the bitmap was sized to the border box and squeezed into the content box (a little
  non-uniform) while clicks used the border box. Touch screens keep the border box (unchanged; checked on an iPhone 13 and an iPad
  Mini: same size, backing and tap result as before).
- **Final pass (owner, 2026-12-13):** marker rule kept (`Math.max(1, Math.round(2.4 * bs))`, 2 backing px at 100%), with
  `bs` from the content box. Clicks, drags and chat pings: the pointer's place in the content box (CSS px) is turned into backing
  px and handed to `radarWorld` with `radar.width` x `radar.height` (`radarAt`), the same numbers the drawing uses; touch
  screens keep their CSS-px path. A new backing size (`layout`, e.g. the automatic resolution) is redrawn from the new geometry
  at once (`radarFresh`), so the stretched copy is never painted; the 0.2 s rhythm restarts from there. Drawing order: map,
  rim, camera rectangle, all unit edges, all unit colours, chat pings. Test hook `__ps.forceRes(k)` (as autoRes sets a step).
  Measured (1280x720 and 1280x600 at 100%, 1280x720 at 125% and 150%): the four tips, the centre and the bridge, and an
  Alt+click ping, ask for the aimed world point exactly (0 px); resolution forced 1.5 -> 1.25 -> 1 during a drag: the radar
  redrawn in the same task (no blank frame), a unit's marker still within 0.01 CSS px, the requested point within 3 world px
  (the backing sizes are whole pixels); 11 and 8 cards; iPhone 13 and iPad Mini unchanged.
- **Release check (2026-12-13):** `layout` resizes the radar's backing store only with room: `radarHasRoom = rr.width >= 2 &&
  (isTouch || rr.height >= 2)` (a hidden radar's content box on a computer is -4 x -4). Checked: resizing at the main menu, with
  the in-game menu open (1280x720 -> 1024x600 -> 1680x950: redrawn at the new size while the menu is up, right on Resume),
  the radar hidden -> resized -> shown, the fold button on a computer; no errors, no stale size, no blank radar. The test scenes
  before this check spawned no tanks (a War Factory's vehicles wait for its door, which never opens while paused): the
  formations were soldiers only. Tanks are now spawned through the factory (`spawnUnit(team, type, factory)`).
- **Input guard (2026-12-13):** on a computer `radarAt` returns null when the content box is under 2 CSS px either way;
  `radarJump` and the Alt+click ping then do nothing (a radar collapsed mid-drag cannot move the camera or ping). Smoke test
  (headless Chromium, not Windows): fullscreen (a real request, and a 1280x800 screen emulated), Ctrl zoom 125% / 80% / reset,
  a 150% monitor emulated by a scale change alone, spectating, a replay: backing store, projection, a click on the bridge.
  Found, not changed: (1) a scale change with no change of CSS size (another monitor) fires no resize here, so neither the radar
  nor the battlefield canvas re-sizes until the next resize (no listener on devicePixelRatio); (2) on a computer, spectating and
  replays squeeze the sidebar's radar to about 16 CSS px (the square radar in the narrow spectator column), already so on
  4f68225, before the radar work.
- **Follow-up (2026-12-14):** computers end a radar drag on `lostpointercapture` too (collapse -> release -> reopen: the camera
  moves only on a new press). A PC-only watcher on `matchMedia('(resolution: <raw dpr>dppx)')`, re-armed at each change, calls
  `layout()` (cap and automatic step as usual): a scale change with no resize (another monitor) now re-sizes the battlefield and
  the radar. Headless Chromium's scale emulation (CDP) fires neither 'change' nor 'resize', so the test delivers the change
  event itself; a real mixed-scaling Windows monitor move is untested.
- **Spectating and replays on computers (fixed 2026-12-14):** the tab bar was only `visibility: hidden` there and has no area in
  the spectator grid, so it made two implicit columns and squeezed the radar's to 26 px. `body.pc-tabs.spectate #sidebar .sb-tabs
  { display: none; }`: one column the sidebar's width, the square radar 94 CSS px (108 px box) spectating, 156 px in a replay
  with the wide panel; bridge clicks exact, the camera moves; back in a battle the compact diamond returns.
- **Closed out (2026-12-14), release candidate 9a0f6ef:** narrow replays (below `WIDE`: 1200x700 and 1024x640) keep one 187 px
  column, a square radar (91 and 82 CSS px) and the observer stats; bridge clicks exact, the camera moves; the diamond returns in
  the next battle. No fix needed. Open: a native mixed-DPI Windows monitor move (does Chrome/Edge deliver the resolution query's
  'change' or a 'resize'?) is untested; the watcher was proven only with a test-delivered event.
- **Preview `?radar=shapes`** (not the default): soldiers 2 x 2 CSS px, other units 3 x 2. Compared with the same scene
  (two groups at the bridge, three soldiers and a tank on the east bank), it made the small group no easier to spot (smaller at
  125% and 150%, the same at 100%); kept as a switch until the owner decides.
- **Measured** (1280x720 and 1280x600 at 100%, 1280x720 at 125% and 150%): clicks on the four diamond tips ask for the map's
  corners to within 18 world px (under a cell: the mouse lands on whole pixels), the camera then clamped as before; cards in view
  11 and 8, as before; no page errors.

## The Sentinel moves to the Rebels (2026-12-12, not released, both modes; Rebel expansion)

- **Taylor:** "the Sentinel belongs to the Rebel faction", "no replacement AA for allies yet, the rebel one should shoot ground
  units also mostly strongest against infantry". The Allies lose it (no replacement); their computer and research list drop it.
- **Now (data.js `sentinel`):** Rebels, Vehicle Works + Operations Compound, $700, 220 light, speed 74. Twin machine guns (SA 9 x3
  every 0.9 s, 130 px, a little splash) and a lighter flak burst at aircraft (12 x2 every 0.6 s, 160 px; was 18 x2 / 0.5 s, 175).
  Interception is built in (`intercept.always`): one try every 3 s, 60%, 90 px, each unit saved once every 1.5 s. Interceptor
  Tuning (`escort`, now Rebel research at the Vehicle Works, $800, needs the Operations Compound): every 2.2 s, 80% (`intercept.up`).
  Still only missiles and rockets aimed at units.
- **Look:** an original six-wheeled gun truck (models.js `sentinelRbHull`, `sentinelRbTurret`): twin guns on a pedestal over the
  cab behind a rust shield, a salvaged dish on a pole, sandbags, generator, cable reels. The old tracked hull is kept unused.
- **Computer:** Rebels build two with the army, three once the enemy flies; researches Interceptor Tuning after the Rocket Rack.
- **Saves:** the ids stay `sentinel` and `escort`, so old saves load; an old Allied save keeps its Sentinels (they fight, and
  intercept, as Rebel ones) but cannot build more; its `escort` research has no effect now (researchFx checks the faction).
- **Measured** (`tools/sim/rebel-expansion.js <repo> sentinel`, 4 seeds): 6 Rocket Soldiers on 4 armoured targets for 30 s land
  3962 damage; with 1 Sentinel 3745 (6.5 of 10 tries hit), 2: 3572, 2 tuned: 3409. One Sentinel beats 5 Rifle Infantry (4/4,
  14% health left; a Skirmisher loses 0/4); it loses to a Light Tank and to an Allied helicopter (not a tank, not the AA).

## Sandstorm Launcher (2026-12-12, not released, both modes; Rebel expansion)

- **Taylor's brief:** a Rebel long-range missile truck, original art, distinct from the Soviet V2 and not making it obsolete.
- **Values (data.js `sandstorm`):** $1200, 24 s, Vehicle Works + Operations Compound + Service Depot. 170 light, speed 44, turns
  slowly (no turret: `fixed`). Sets up 3 s (V2 1.5), packs 2 s. One missile every 13 s (V2 7): 220 HE (V2 240), range 380 (V2 340),
  dead zone 150 px (`minRange`), spread 46 (V2 12), blast 54 px (V2 30) with `falloff` 0.6 (40% at the edge; V2 85%), and soldiers
  within 70% of the blast set on fire (`burn`, world.js setOnFire). The missile flies slower and higher (`proj: 'scud'`).
- **Dead zone (world.js):** `acquire` skips targets inside a weapon's `minRange`; `engage` on one: ordered at it, the unit backs off
  to minRange + 2 cells (a passable spot round the line from the target) and fires; otherwise it lets it go.
- **Interception (world.js `lobIntercept`):** at three quarters of a V2's or Sandstorm's flight, the first hostile Sentinel within
  1.5 x its interception radius of the landing point, off cooldown, has one try at half its chance (30%; 40% tuned). This also
  touches the V2 (only Rebel Sentinels can do it).
- **Look:** models.js `sandstormModel` (three-axle truck, square cab with a sand tarp, spare tyre, rust blast plate; a fat sand
  missile with a chequered band on a lattice erector that stands nearly upright; outriggers down when raised). The flying missile
  is drawn bigger and sand-coloured (ui.js drawShot); bigger launch flash and smoke, shake, a ring of fires and dust at impact.
- **Computer:** the Rebels keep 2 (3 against infantry-heavy or turtling enemies) once they can build it.
- **Measured** (`tools/sim/rebel-expansion.js <repo> sandstorm`, 4 seeds, same money: 2 Sandstorms v 3 V2s shelling unarmed
  targets from 320 px): 12 Rifle Infantry cleared in 52 s (V2s 80 s); 6 light vehicles 36 s (39 s); 4 Medium Tanks 46 s (25.5 s);
  an Allied War Factory 33 s (11 s). Two Sentinels under two Sandstorms for 90 s shot down 4.8 of 14 tries.

## Rebel Uprising: a squad infantry unit (2026-12-12, not released, both modes; Rebel expansion)

- **Taylor's brief:** an original squad unit, about 5 growing to about 10, one selection, members fight and fall on their own,
  shared veterancy, improvised guns and fire, optional weapon research, good against structures and soft targets, weak to
  anti-infantry, area damage and aircraft, and never impossible to wipe out.
- **How (world.js "Squads"):** members are ordinary soldiers (`mob`) with `u.sq`, tied to a plain record in `G.squads`
  ({ team, type, kw, rank, growT, emptyT }; saved with the game, `sq` rides through snapshots and Route Post records). One finished
  order is a squad: `spawnUnit` wraps the old body (`spawnOne`) and `squadForm` adds `squad.n - 1` mates beside it with its
  orders. `ui.js select` expands any member to the whole squad (click, box, groups). `updateSquads` (host, once a frame, one pass
  over the entities): with 2 or more left, under `max`, and no member hit or firing for `calm` s, one recruit every `grow` s beside
  a random member, with its orders and the squad's rank; a record with no member (not even underground) for 2 minutes is dropped.
  Kills count for the squad against its price (`squadKill`); every member takes the rank. `crowd` 1.6: splash and blasts hit a
  member 1.6 times as hard. Fire bottles (`molotov`, world.js engage): against a structure or ground vehicle a fighter closes to
  70 px and throws one (grenade flight, FIRE, splash 18, sets soldiers alight: grenadeBlast `burn`).
- **Values (provisional):** $500, 10 s, Barracks + Operations Compound; per fighter 45 hp, speed 34, rifle 7 x3 / 1.3 s, 110 px
  (the Militia's), bottle 24 every 6 s; n 5, max 10, grow 18 s, calm 8 s. Arm the Uprising (`armup`, Barracks, $600): +25% damage
  (research fx `dmg`, world.js damage, squads only).
- **Look:** the grenadier's poses for the Rebels (models.js infModel `UP`): red bandana, dust scarf, shirt of the side's colour,
  jeans, a bag of bottles, an old wooden rifle; throwing, a lit bottle.
- **Computer:** now and then a squad from the Barracks (12% of infantry picks, 25% against a turtle), at most 3; researches Arm the
  Uprising once it has two fighters.
- **Measured** (`tools/sim/rebel-expansion.js <repo> uprising`, 4 seeds): 5 fighters v 5 Rifle Infantry lose 0/4 (6 Militia win 4/4;
  with Arm the Uprising 3/4); beat a Ranger 4/4 and 3 Grenadiers 4/4; grown to 10 beat a Light Tank 4/4 (35 s), lose to an
  Artillery 0/4 and 10 Rifle Infantry 0/4; 5 lose to a Medium Tank. An Allied Power Plant falls in 39 s (6 Militia 90 s). 8 grown
  squads and 80 rifles: 2.4 ms a simulation step; squad upkeep 0.002 ms.

## Tunnel Network: the Route Posts' overhaul (2026-12-12, both modes; Rebel expansion)

Taylor's brief: a visible rotating machine gun on top (ground only, good against infantry and light vehicles, weak against tanks, no power);
all standard Rebel units in, vehicles included; one shared network of about 10 places with heavier costs for big vehicles; no duplication,
blocked exits handled, no cooldown resets, units kept while one tunnel stands, a clear rule for the last one; a panel; research ideas
evaluated; AI use. The building keeps its id `route` (saves, replays, AI, art), shown as "Tunnel Network".

- **Network** (world.js "Tunnel Network", data.js `ROUTE`): every finished tunnel of a side opens on `team.route.net`, a list of records
  (one per unit: type, health and max health, rank, kills, squad, reload end times, Salvage Repairs timer). `cap` 10 places (`more` +6
  with Expanded Network); infantry 1, vehicles 2, `tunnel: 3` (Scrapjaw, Sandstorm) or heavy armour 3. A unit may come out `travel` 3 s
  after going in. `commandTunnelOut(team, post, 'all' | [n...])` queues records at a tunnel (`r.go`); the tunnel lets one out every `gap`
  0.35 s on the first free cell within 2 of its footprint, front first. No free cell: `R.blk[post]` (EXIT OBSTRUCTED on the panel, EVA
  once) and they wait underground. `commandTunnelHold` takes a queued record back. Both are netcore COMMANDS.
- **Rules:** a record leaves the list once (emerge or lost), so nothing is doubled. Reload kept as end times (`cdEnd`, `cd2End`). A tunnel
  destroyed: its queue goes back underground. The last tunnel gone (finished, going up or being sold): everyone underground is lost (stats
  lost, EVA). Selling the last finished tunnel: the network empties at it first (no trip wait). Side beaten: all lost. Max 4 tunnels
  (a Forward Exit not counted). Old saves: a Route Post gather or transfer becomes records queued at their exit (`routeOf` migrates).
- **Gun:** `weapon` on BUILD_DEFS.route, warhead `TMG` (inf 1, light 0.4, heavy 0.1), 12 x 4 every 1.1 s, range 150; fired by
  updateBuilding like any defence (not `defense`: it builds in the structure queue). Model: models.js `tunnelGunModel`, a turning head
  (`HEADS.route`, pivot on the roof, x 24 y 9 z 16); the cameo stamps it on. Measured (tools/sim/rebel-expansion.js tunnel, unkillable
  targets): 21.6 dps on infantry, 17.2 on a Ranger, 4.3 on a Medium Tank; a lone tunnel beats 2 Rangers 4/4, 5 Riflemen 2/4, loses to one
  Light Tank.
- **Research** (at a tunnel): Expanded Network $800 (+6 places, needs the Operations Compound), Heavy Gun Mount $600 (+35% gun damage),
  Fortified Entrances $600 (tunnels take 25% less damage). Evaluated: Rapid Deployment and Underground Repairs became General Rank
  doctrines (rank 2 and 4); Surprise Offensive was left out (Tunnel Reinforcements and Forward Exit already cover it).
- **Panel** (ui.js openTunnel, TUNNEL n/cap on a selected tunnel): every record with picture, rank, health, places and state; DEPLOY HERE /
  HOLD; EVACUATE ALL HERE; places bar; this tunnel's health and EXIT OBSTRUCTED. A guest reads its own side's `routeView` (netcore `s.rt`).
- **AI** (ai.js aiRoute): home and forward tunnels as before; a group musters at home and goes in with `to` = the forward tunnel (they come
  out there and hunt); hurt units (under 35%) near the forward tunnel go home underground; a raid on its base (4+ raiders) calls everyone
  out at home (at most once a minute). Researches Fortified Entrances, Expanded Network, Heavy Gun Mount. 20-minute hard AI runs: groups
  of 5 to 16 sent forward every 20 to 60 s, withdrawals of hurt units, no recall loops.
- Older route tests (tools/sim/rebels.js, rebels-drop.js, rebel-routes.js, server-rebels.js route parts, generals.js tunnel parts) test the
  linked pair and are superseded by `tools/sim/rebel-expansion.js tunnel`.

## General Rank overhaul (2026-12-12, both modes; Rebel expansion)

- Choices at every rank 1 to 5, 13 a side (the Allies' rank-3 Scout Marksman became the Sniper on 2026-12-18: see the Sniper
  section; the Rebels 13 plus Vehicle Seizure in the wrecks test); still 7 points a battle (ranks 2-4 one
  each, rank 5 three), so a general takes about half. Rebels: no power, aircraft or navy powers (ambush, salvage, mass infantry, mobility,
  reinforcements, improvised siege).
- New node kinds: `fx` + `units` (doctrines, read by world.js researchFx through rank.js genFx: hp, sight, train, dmg, selfheal; hp applies
  to existing units on purchase), and flags read where they act (`rapid`: trip 1.5 s, exit gap 40%; `undergr`: 2% health a second
  underground, GEN_MEND). damage() now applies the `dmg` fx to every unit attacker (was squads only).
- Panel: "General's Command" board (ui.js genFill, style.css `.gr-panel.cmd`): a band per rank with an insignia plate (stars, RANK I-V,
  title, LOCKED / n TAKEN), the choices across; the dossier of the selected choice on the right; narrow screens keep rank tabs (I-V).
- AI: AI_GENERAL lists one doctrine per rank in order, then the capstones. Icons: genicons.js cases for each new id.
- Tests: `node tools/sim/rebel-expansion.js <repo> general`. tools/sim/generals-ui.js expects the old 1/3/5 layout.

## Structures only on level ground (2026-12-13, after 2026.12.12.5, not released, both modes; the server must match)

Owner: "like red alert 2 and other c&c games make it so buildings can only be placed if the ground is flat. if its on a hill thats fine
as long as its flat. we have building that add ramps and platforms if theyre built on slopes and non flat ground. i dont like that anymore."
Taylor picked both modes.
- world.js `levelSite(cx, cy, w, h)`: every cell corner of the footprint (the outer ones pushed out `LEVEL_M` 3 px, the footing's
  margin) within `LEVEL_TOL` 0.5 height units of each other, at any height (hgtAt with noDig: a crater does not refuse a spot; the
  structure fills it). 0.5 units is about 1 view px drawn (x VK x HILL_DRAW), under look.js `drawFoundation`'s 1 px and well under
  `RAMP_DROP` 3, so a new structure never gets a footing or a door ramp. Maps without hills: always level. Naval structures skip it.
- `canPlace` (player, computer, online orders, Tunnel Network forward spots) and `deploySpot` (MCV and Mobile Outpost unpacking)
  both use it. Walls and gates are not checked: they follow the ground (Taylor picked "Walls follow the ground", 2026-12-13).
- ui.js: the outline is red off level ground, and the place bar says "The ground is not level here: structures need flat ground".
- look.js footing and ramp code stays, for structures in older saves that stand on slopes.
- Measured (all maps, 3x3 footprints on open land): most land is exactly level (the hills' smoothstep has flat tops and floors);
  share passing 0.5 units: Bridge 89%, City 73%, Bluffs 89%, the rolling maps 42-61%. Bases are level out to BASE_FLAT anyway.
- ai.js `aiScanSpot`: when aiFindSpot's random tries all miss (on Copper Bluffs they often landed on the plateau slopes beside the
  base, and a ready structure waited 40 s), a scan nearest the anchor out to `AI_SCAN_R` 18 cells, inside the wall ring first; at most
  every `AI_SCAN_T` 3 s per type while it finds nothing (team.aiScan). Not for defences (they keep their own sites).
- Test: `node tools/sim/level-ground.js <repo> [minutes=10] [maps]` (rules on every map, an MCV on a slope, a Hard computer-only battle
  at full team size: no structure on a slope, every side builds). About 2 minutes a map; split the maps over processes.
- Computer check (tools: a 10 minute Hard computer-only battle at full team size on every map, before and after): structures built
  and time spent holding a ready structure match the old rules within run-to-run noise; no structure on a slope after.

## C&C-style start: a Mobile Construction Yard and an escort (2026-12-13, not released, both modes; the server must be redeployed)

Owner: "game starts are more like C&C your construction yard starts unpacked and youre able to move it around and deploy it
where you want. you also start with some basic riflemen and tanks". Picks: normal game, both modes, 4 riflemen + 2 tanks.

- world.js `newWorld`: every side starts with an `mcv` on its start cell. A person's is selected on this device, so DEPLOY
  shows at once (deployed where it stands, it lands on the old yard's cells).
- **Computers move by personality** (owner, 2026-12-13, both modes; ai.js `aiOpening`, `aiOpeningSite`): the MCV has
  `opening` set, and drives to open, level ground within `OPEN_R` (6) cells before it unpacks. Rusher: forward toward the
  nearest enemy start (at least 3 cells). Turtle: higher ground if any is in reach (start areas are flat, so in practice
  never), else back 3+ cells away from the nearest enemy start. Raider: 2+ cells closer to its nearest ore field (staying 3
  cells off it). Balanced and every Easy computer (no planner, no personality): where it stands. Past `OPEN_MAX` (15 s) or
  stuck, it unpacks wherever it got to; if it cannot, it carries on as a rebuilding MCV (back to its start). After it
  unpacks, `team.start` moves to the yard, so the base is planned around it. Measured (Hard, 2 game minutes, all 12 maps):
  rushers, turtles and raiders move 4 to 7 cells and unpack 3 to 5 seconds in; none failed.
- Every side (people and computers) gets `START_FORCE`: 4 infantry (`rifle`; rebels `militia`) and 2 tanks (allies `mtank`,
  soviets `htank`, rebels `scrapjaw`), on guard out toward the middle of the map. Before: 3 riflemen.
- Nothing else changed: a side with only an MCV is already "in the fight" (`inTheFight`), and DEPLOY is the existing
  `deployFob` (an online guest's order goes through netcore).
- The old start (yard standing) is kept for the tests in `tools/sim`, which were written for it: `BUILT_START` is on in a
  headless context (`server/headless.js` `START_BUILT`; the server loads with `{ mcvStart: true }`), on a page opened from a
  file, and with `?start=built`. A test of the real start: `headless.load({ mcvStart: true })` or `index.html?start=mcv`.
- Checked: headless, all three factions on three seeds (deploys on the old yard cells, nobody is out while the MCV waits,
  the computer builds on); in the browser, a skirmish starts with the MCV selected and DEPLOY builds the yard.

## Battlefield aftermath and Smart Area Attack (2026-12-12, branch `claude/aftermath-smart-attack`, not released, both modes)

Built from the owner's brief "Combat Controls & Battlefield Detail Update", on its own branch from 1e4e48c (the PC radar build).
Nothing merged, released or deployed; the review package is `review/aftermath-smart-attack/`.

### Aftermath (`src/aftermath.js`; looks only)
- **Before:** every vehicle death baked a wreck and a scorch into the ground tiles for good (`bakeWreck`, `scorch` on
  `G.dctx`/`G.tctx`), and every infantry ragdoll ended as a permanent body (`bakeRagdoll`). A long battle became a carpet:
  1692 marks after 90 s of 100 units, 2338 after the land fight, never fewer.
- **Now:** each death rolls for a short list of items, each with its own lifetime, kept in `G.aftermath` and drawn each frame
  over the ground (ui.js, the old husk layer: `amDraw`). `AM_TUNE` holds the brief's provisional table (body 15% 30–60 s,
  blood 70% 2–4 min, gear 15%, gibs 35% of blast deaths, wrecks light/medium/heavy 20/30/45% 2–4/3–5/3–5 min, burning
  wrecks 30% for 15–30 s, scorch 80% 3–5 min, debris 60%). Items fade over their last `AM_FADE` s.
- **Density:** the chance falls as a patch (`AM_PATCH` = 6 cells) fills (`p / (1 + 2 * here / cap)`), and per-patch and
  global caps (`AM_AREA`, `AM_CAP`) retire the oldest. Permanent scorch and non-dug craters are capped per 2x2-cell patch
  (`amMarkFull`, art.js MARK wrapper), so a long fight no longer blackens the ground.
- **Terrain:** nothing on water, bridges or building cells (`amSpawn`); items stand on hills like the old marks (`onHill`).
- **Per-unit data:** `amProfile(def)` works out weight (light, medium, heavy) and the rest from the unit's stats; an optional
  `aftermath: { weight, wreck, wreckLife, scale, debris, scorch, secondary, gibs }` on a def overrides it. A new unit needs nothing.
- **Randomness:** `amRand`, its own generator, never `Math.random` or the battle's: the battle is the same with or without
  aftermath, at every setting.
- **Options → Battlefield effects:** Low (half the chance, 60% of the life, a third of the caps), Standard, High (more and longer),
  kept on the device (`rh-aftermath`). Looks only: online players can have different settings.
- **Online and replays:** `amSpawn` is a relayed decal (netcore `DECALS`), so guests and replays get the host's rolls; a replay
  jump skips items already expired. Saves keep `G.aftermath`; an old save has none and keeps its old permanent marks.
- **Ragdolls:** a body that is not kept sinks and fades (`ragdollRest`, `fx.sink`, `AM_SINK` s) instead of being baked.

### Smart Area Attack (`src/smartattack.js`; gameplay, both modes)
- **Controls (computers):** drag with the right button over enemies. A right-click that does not move still clears the
  selection, as before (this game's orders are on the left button; the brief assumed right-click orders, and the owner decides
  whether to change that). The drag starts past 12 px, only on the battlefield (never under the HUD), and the box stops at
  the battlefield's edge; Esc while dragging calls it off. A red box, red brackets on each enemy it takes in, a count, the
  attack-area cursor (`PIX` `attackArea`). On release: the box flashes, the attack brackets on the targets, the units answer;
  or a grey box with "No targets in that area", "No targets these units can hit" or "No units selected". Options →
  Assignment lines (off by default, `rh-saa-lines`): a dashed line from each selected unit to its target. Phones unchanged.
- **Who takes part:** units with a weapon (`saaCombat`); engineers, medics, mechanics, harvesters, transports and the like keep
  their orders. A unit with nothing worth hitting in the box keeps its order too.
- **What is a target:** enemies this side knows: units on explored ground, not camouflaged, submerged or screened
  (`camoHidden`), known structures (`knownTo`); not garrisoned, parachuting or being sold (`saaEligible`). The host checks again.
- **Scoring** (`saaScore`): damage per second against that target (`saaDps`: the real `WARHEADS[wh][armour]`, burst, rate of
  fire, veterancy, research `dmg` and `fire`, `canHit`/`canTarget` rules (air, naval, subs, tanks only...), vehicles' two
  weapons summed) as a share of the unit's best against anything in the box (below `minEff` 12%: not a target), times the
  target's worth (cost, more for what threatens), over the health still to take (health minus damage already promised by
  others over `horizon` 4 s), less for travel time, none inside a minimum range. A target already promised its death scores a
  quarter (overkill), so fire spreads once a kill is covered, but focus fire stays where one unit cannot kill alone. Splash
  weapons favour clusters. A blocked shot halves the score.
- **Sharing out:** pickiest units first (fewest targets they can hurt), then by id; each takes its best and adds its promised
  damage. Deterministic: ids only, no randomness.
- **Keeping at it** (`saaStep`, every 0.25 s, host only): a dead or no longer valid target, the next best in the area; every
  3 s (spread by id) a unit not firing may switch, only to one 1.5x better and only after 2.5 s on its target; no getting
  nearer for 8 s, banned for that unit 30 s (unreachable). Targets that leave the box (plus 6 cells) are let go; with nothing
  left the unit holds where it is (guard): no hunt across the map. A new order of any kind replaces it.
- **Research:** a new upgrade only needs `fx: { dmg: x }` (new generic multiplier in `damage()`; no current upgrade has it) or
  a def swap (the Rebels' rack), and the scoring follows.
- **Online:** `commandAreaAttack` is in netcore `COMMANDS`: a guest sends its units and the targets it saw, the host filters both.
  The guest's lines show only if its copy carries the order's area (it does not today).
- **Tests:** `tools/sim/smart-attack.js` (the brief's scenarios, headless), `tools/sim/area-attack-ui.js` (the mouse, in the
  browser), `tools/sim/aftermath-perf.js` (aftermath counts and frame times, base vs candidate).

### Combat stances and the automation audit (same branch)
- Audit of every automatic combat system and the brief's manual-priority scenarios: `review/combat-automation/AUDIT.md`.
- Stances (`setStance`, `u.cstance`): Guard (default, unchanged), Aggressive, Hold Position, Hold Fire; explicit orders
  override (`explicitFire`); Auto Attack, base defence, scrambles and the Ally button skip Hold units (`stanceKeeps`). PC:
  STANCE button (selection panel) and V. Phones: none yet. Online: `setStance` is a command. Tests: `tools/sim/stances.js`.
- Fixed: a guarding unit chasing a target no longer re-anchors its guard spot where the chase stalled (`followPath`).


## Round 2 of the combat and battlefield update (2026-12-12, branch `claude/aftermath-smart-attack`, not released, both modes unless said)

The independent review of `32e8deb` asked for changes; this is what was done. Package: `review/round-2/` (`ROUND-2-CHANGES.md`
has every finding with its source location, test and status). Nothing merged, deployed or released. The repository is public,
so nothing was pushed after the Round 2 brief; the owner decides when.

- **Looks cannot change the game.** Looks-only effects use their own generators in aftermath.js (`cosRand`, `cosSeeded(seed)`,
  `cosReset`), never `Math.random`. Vehicle secondaries (`kill()`) and tree fires (`igniteTrees`) are seeded from the event, so
  they are identical at every Battlefield effects setting. A new looks-only effect must use these. Test: `cosmetic-isolation.js`.
- **Hard budgets.** `amIndex` keeps per-kind, per-patch and fading lists as items come and go; `amSpawn` retires the oldest until
  the caps hold; `AM_HARD` (1500) bounds the list. `AM_LEVELS.off` exists for tests only.
- **Bridges.** `amDeck`: a deck (terr 5, not a ford) takes items; wrecks at `AM_TUNE.deckWreck` (0.4) of the usual chance. Open
  water, fords and ground under structures take none; `amSweep` drops items whose ground has become water.
- **Mouse (computers only).** `mouseScheme` in ui.js: `'modern'` (default; left click and drag select, right click orders, right
  drag is Smart Area Attack) or `'legacy'` (localStorage `rh-mouse`; Options, Mouse). `resolveTap(sx, sy, shift, alt, mode)` with
  mode `'both' | 'select' | 'order'` serves both. No order queue exists, so Shift queues nothing. Touch is untouched.
- **Who commands a unit.** `unitControl(u)`: `lifecycle`, `manual` (`u.manual`), `reserve` (`u.reserve`: made to a rally point the
  player set) or `auto`. `playerHeld(u)` is what every automatic system checks (`launchAll`, `launchGroups`, `idleGround`,
  `defendBase`, `standDown`). The 3-minute return (`releaseIdle`) is for aircraft only now. The transitions are written above
  `playerHeld` in world.js: read them before touching Auto Dispatch.
- **Release to Auto Dispatch.** `commandRelease(units)` (online command too), RELEASE button and key R on computers.
- **Auto Dispatch (computers).** The AUTO button's name on computers (`PC_DISPATCH`, body class `pc-dispatch`), off by default,
  dim when off. `matchRule('noAutoDispatch')` (`G.rules`) keeps it off for human sides; nothing sets it yet. Phones keep AUTO.
- **Stances.** Hold Position keeps its spot even when shoved by a crowd (`holdsSpot`) and walks back; a guard spot no longer
  creeps after a chase (the squeeze rule only on the way to its own spot); a unit answering fire is leashed to its post (this
  also applies to the player's units on plain Guard: owner to confirm). Aircraft take no stance (`setStance` skips them).
- **Smart Area Attack.** Engagements are plain data in `G.saa[id]`, `u.order.area` is the id; bans are per engagement and per
  unit (`u.saaBan`), 30 s; a unit neither closing nor firing for 8 s moves on. Cost: weapon worth memoised per unit kind,
  `standHCache` in world.js during an order. 150 v 150: about 19 ms (was 90).
- **Online.** `applyCommand` in netcore.js validates every remote order (`CMD_ARGS`, `CMD_LIST`, `CMD_STR`, `CMD_NUM`,
  `fairTarget`); a new command's numeric arguments go in `CMD_NUM`. Fields in `OWN` (`cstance`, `manual`, `manualFrom`, `reserve`,
  `staged`) go to a unit's own side only; `saa*` bookkeeping is never sent. `amSpawn` events go only to sides that have uncovered
  that ground.
- **Replays.** A jump puts each aftermath event back at its own time (`marks` in replay.js sets `G.t` per mark), and the fade
  sweep follows the battle clock (`amDue`: on every spawn and tick, 0.5 s of `G.t` since the last sweep), so the list is as the
  battle had it on any route; `amRekindle` then re-times wreck fires. Bodies and blood from before a jump are not shown (each
  copy makes them from its own effects).
- **Tests:** see `tools/sim/README.md` (`cosmetic-isolation`, `aftermath-budget`, `mouse-scheme`, `online-commands`,
  `replay-round2`, `save-round2`, `future-units`, `round2-shots`).

## Round 3 of the combat and battlefield update (2026-12-13, branch `claude/aftermath-smart-attack`, not released, both modes unless said)

A stabilisation round after the second independent review (Round 2 candidate `290df72a`). No new features. Tests are in
`tools/sim/README.md`; each change below names its test.

- **Online commands have contracts** (netcore.js `CMD`, `checkCommand`, `applyCommand`): every command on the `COMMANDS` list
  has one entry saying what each argument must be (`T`: own units, own building, a place inside the map, a target the side
  can see, a known stance...). The check only reads. A refused order changes nothing; a command with no contract stops the
  load. A list of units with a repeat, with another side's unit or with something that is not a unit is refused whole;
  units that died on the way are dropped (an honest race). Places are finite and inside the map. A command that throws is
  caught and logged. An enemy-held village house in uncovered ground may be attacked (Round 2 refused it for guests).
  Test: `command-contract.js`; real session: `online-commands.js`.
- **Visibility, as the game has it:** shroud only. `G.fog[side]` is the ground a side has uncovered; it never closes
  again, and allies share it. Everything on uncovered ground is drawn, sent to a guest and targetable. There is no
  dynamic fog. Three things hide on uncovered ground: camouflaged structures, submerged submarines and a Convoy Screen
  (`camoHidden` until `exposed`), and the crew of a crewed post is never shown. `sideSees(side, e)` (world.js) is that one
  rule; orders (`fairTarget`), Smart Area Attack (`saaEligible`) and the snapshots use it. Aftermath, weapon scorches and
  small craters outside a guest's uncovered ground are not sent; craters that dig are (they change the ground: upstream
  behaviour, see the limits below). Test: `fog-fairness.js`.
- **Stop** (`commandStop`): cancels the order; the unit stays where it is and stays the player's (`takeOver`, a guard
  anchor on the spot). It no longer releases anything; Release (R) is the only way back to Auto Dispatch. Ore Trucks go
  back to work, aircraft go back to their pad as before, a unit on a depot pad leaves it free, AI units keep the old
  behaviour. Phones have no Release button, so the touch STOP button still stops and releases (ui.js). Test:
  `stop-command.js`.
- **Control kept through contextual orders:** repair (`commandRepair(units, depot, byPlayer)`: held units come off the
  pad beside the depot and wait there, the AI passes `false`), tunnels (`routeEmerge`), transports (cargo keeps its
  stance, `unloadOne`), deploy and unload all go through `takeOver`. Test: `contextual-control.js`.
- **Combat roles from data** (`combatRole(def)`, `offensive(u)`): `role` on a unit's definition if given, else transport
  (carries units), support (radar, command aura, engineer, harvester, deploys, seizes), combat (a weapon, demolition, an
  aircraft), none. Auto Dispatch, `launchAll`, Release with Auto Dispatch on and mixed Smart Area Attack orders take only
  offensive units on player sides; no unit ids are listed anywhere. A new unit sets `role` only if the rule reads it
  wrong. Test: `roles-rally.js` (six made-up units).
- **Rally reserves:** Auto Dispatch and base defence never take them; clearing a rally point changes later units only.
- **Smart Area Attack's clock** is `G.saaT` (saved, new per world), so a save in mid-engagement continues the same.
  Test: `saa-timing.js`.
- **Weapon scars age** (aftermath.js `amScar`): scorches and small craters that do not dig are aftermath items now
  (`scar`, `pit`), not paint: lives 90 to 180 s (big blasts 180 to 300 s), caps 220 and 140 a map, 10 and 6 a patch.
  Ruins' and burnt trees' scorches stay for good (`scorch(..., 1)`). **Craters that dig are untouched** (`digCrater`,
  `DIG_MAX`: the owner's terrain rule); only the number of their pictures a patch is capped (`AM_DUG = 3`,
  `amMarkFull`). Nothing is kept on a cliff's face. Test: `aftermath-round3.js`.
- **Changing Battlefield effects in a battle** (`amSetLevel`, `amTrim`): what is over the new caps starts to fade
  oldest first, at most max(12, a tenth of the excess) each half second; raising the setting takes nothing away.
- **Camera:** the Round 2 report of slower keyboard panning was not reproduced. `camera-pan.js` measures 875 px/s at
  every frame rate on this code, Round 2, upstream and the baseline, run for run. Two things read as "slower" in a
  headless measurement: a frame longer than half a second only counts as half a second (by design, so a stall is not a
  leap), and a long pan from the middle reaches the map's edge, where the camera stops.
- **The ten-minute crash** (a Guard unit's leash check with a target that had just died): `leash-crash.js` keeps it
  fixed and fails when the guard is taken out.
- **Private PC test app** ("Red Horizon Combat Test"): `desktop/private-combat-builder.json` and
  `desktop/private-combat/`, built like the Rebels Test above with
  `node scripts/prep-private.js combat-r3 "--title=Red Horizon Combat Test" --diag --pctest --commit=<id>`. `--diag` turns
  the game's diagnostics on in that copy (the DIAG button; the readout also shows the build and commit, the GPU, the
  window and frame size, the simulation's cost, aftermath counts and Smart Area Attack timing). Offline, never updated,
  its own folders; the public app and its saves are not touched.
- **Known limits:** path finding stops for the step after `PATH_MS` of real time (upstream), so the same battle can
  differ between two runs on a busy machine; the tests stand the clock still (`clockFix = 0`). Dug craters are sent to a
  guest wherever they fall. Low shows fewer weapon scars than High (it is a looks setting). Ironford and Slate Basin are
  not on this branch.

## Round 4 Checkpoint A: the private PC app fails closed (2026-12-13, branch `claude/aftermath-smart-attack`, not released)

- **Private mode needs two markers that agree:** `rhPrivate` in the packaged `package.json` (builder `extraMetadata`) and
  `game/private-build.json` with the same `label` (prep-private.js). A missing or unreadable manifest, no label, a mismatch, a
  manifest in an unmarked package, or the public name stops the app (error box, exit 2) before any window, data folder or
  request. `RH_FAULT_CHECK=1` skips the box for `tools/kit/desktop-fault-check.js`. Prep labels: `combat-r4` (Combat Test),
  `rebels-test` (Rebels Test).
- Private mode: `userData` = `%APPDATA%\<productName>`, every non-local request cancelled, DNS mapped to nothing, non-proxied
  WebRTC off, no outside links or navigation, no updates; Online, Leaderboard, Profile and Community hidden in every private copy.
- Diagnostics in the private app (`D.pc` in diag.js): windows per effects level × render scale × window size (p50/p95/p99 from
  1 ms bins, worst frames, stalls, sim and path cost, draw calls, peaks), a setting-change log, Smart Area Attack order and
  upkeep times with the next frame's gap; DIAG → Save to file. Build notes: `review/round-4/PRIVATE-PC-BUILD.md`.

## Round 4 PC feedback #1: Smart Area Attack fires first, a fuller aftermath (2026-12-14, not released)

- Smart Area Attack orders (`order.area`) no longer take the Auto Dispatch lane and wave pace (`saaAssign`), close in on 30% of
  the fan until held up for 1.5 s (`approachSpot`), skip the infantry slide before the first shot (`engage`), and take over a
  designated enemy already in reach when their own is out of reach (`saaInReach`, every manager tick). Measured by
  `tools/sim/saa-engage.js` (12 scenes; scene 12 shows an Auto Dispatch wave unchanged).
- Aftermath at Standard: more bodies, blood, gibs, gear and wrecks kept and for longer, gentler crowding, bigger blood, visible
  gibs, brighter wreck hulls, a body fading over 4 s; counters `amStats()` in the private app's export. Tables, pictures and
  causes: `review/round-4/FEEDBACK-1.md`; scenes: `tools/sim/aftermath-visible.js`.

## Copper Bay (contribution by JGFortanelli, 2026-12-13, skirmish and online 1v1)

`copperbay` uses the fixed layout in maps.js. The southern bay has no crossing. Two tracks lead around its north
shore. The two sides have different coastlines and four plateau masks in total, each with two ramps. Flat lowlands,
daylight and clear skies. No changes to faction rules. The dedicated server supports all three factions. The
existing phone-to-phone fallback offers Allies and Soviets.

Each side has two nearby, two inland and two elevated ore fields (radius 4) and a radius-5 gem field. The game’s
usual falloff applies. Per side at the start, that is 66,138 ore and 14,715 gems, with gems worth twice as much.
Run `node tools/sim/copperbay.js <repo>` for deployment, routes, field totals and distances. The map card is
from tools/make-map-previews.js.

Keep the supplied terrain-pack sheets when baking other maps, as with Copper Bluffs. These were generated locally
over HTTP for Copper Bay only. The ground bake passed mapExtra(id) to groundPainter as in play, at 1x and 2x
(with scaled shadows and dressing), plus tools/bake-etc.js for standard mobile ground. The cliff bake sampled the
existing TPACK_CLIFF_V4 colour band on the V5 heights for both resolutions and used groundKey(G, true). The
stock bakers alone omit those texture steps. Check `node tools/sim/terrain-bakes.js <repo> copperbay` and
inspect the ramps and shore in Explore Map after any rebake.

## Copper Bluffs terrain on Three Crossings, Crossroads Village, Lakeside and A Bridge Too Far

These maps use Twin Lakes’ terrain and resource artwork. `bridgeEnds: false` keeps the stone
approach off timber decks. The village generator mirrors the road tracks, keeps its own
lamps and fills the existing market footprint with packed earth (`packedSquare`).
Lakeside’s `grassRim` samples pasture without shoreline earth and follows the original
cliff cells around the ramp. Its `raisedGuardrails` decks follow each ramp’s slope.
Short near-rail strips sort with vehicles, trees and crags at the edge of the deck.
A Bridge Too Far paints the terrain from its `layoutSeed`. The hidden menu skips its terrain
pack so choosing another map starts with that map’s own artwork.

## Guardrail bridges on Twin Lakes, Rivergate City and Berlin (contributor's change by JGFortanelli, branch `friend/maps-bluffs-reskin`, looks only, released in 2026.12.22)

A stand-in until the owner's own bridge art goes in; it replaced an earlier steel-truss Blender render (`bridge-steel`, removed).

- **Gating:** `MAPS.<id>.bridgeConcept: true` (with `bridgeV11`) on `twinlakes`, `city` and `berlin` only; tpack.js `v11bConcept`
  also refuses editor maps (`m.custom`). Every other map, Copper Bluffs included, draws exactly as before (checked pixel for pixel).
- **Art:** Copper Bluffs' revision 4 sheets (`bridge-v11r4`) at native scale, never stretched: a wide bridge is three deck modules
  across (centre plus two overlapping ones, offset `(b.w - 81.6) / 2`), the outer ones' centre paint covered with nearby asphalt and
  one worn centre line painted along the middle (`finishRoad`). The parapets are not the sheet's: `bridgeGuard` draws silver twin-beam
  guardrails on posts every 12 units with a 5.6-unit fascia, projected box by box into the far and near layers (no canvas `filter`,
  so iPhone Safari matches). No shadow or pier ink under the last 16 units of each end.
- **Ends:** one continuous alpha mask per end (smooth noise along the edge). Twin Lakes and Berlin: a worn concrete slab 13 units
  long, then dust and gravel fading into the dirt road over `APRON` (34). Rivergate City (`bridgeApron: false`): the asphalt fades into
  the cobbles over 12 units, no dirt; its quay walls are unchanged.
- **Loading:** on these maps every bridge is assembled while the Loading card shows (`prepareBridgeBatch`, one per tick), then the
  decoded sheets are closed (about 8 MB). Twin Lakes: about 115 ms and 6.3 MB of canvases on a desktop. The cache is keyed by the
  battle's `G.bridges`, so switching maps never reuses another map's bridges. sw.js keeps the r4 x, y and end sheets in the install
  set for offline play.
- **Rivergate City's quay walls** (`MAPS.city.quays: 12`, tpack.js `tpackQuays`, drawn in ui.js before ships and bridges; `?quays=0`
  for none): Jamie asked for the river to sit lower like a bank. Water is height 0 to the game and heights carry rules (range, speed),
  so raising the city would change play; Jamie chose looks only: on banks whose edge faces the viewer (land west or north of the
  water) a dressed-stone wall 12 units tall is drawn over the water's edge (coping, two courses, wet weedy foot, lapping line, its
  shadow on the water); the other banks get a coping and a dark band on the water under the lip.
- **Destroyed span:** `ruin()` keeps a ragged stub at each end (with its guardrails) and drops fractured slabs cut from the finished
  road into the gap, sunk and shaded into the water. art.js `spanRuin` is skipped where the V11 bridge is drawn.
- **Ships under a deck** are drawn before the bridge (ui.js `shipsUnder`): the GL list order decides, so they were drawn over it.

## Any faction against any faction, Random sides, no Rebel walls (2026-12-15, not released, both modes; the server must match)

- **Owner (2026-12-15):** "make it so any faction can play together and in the lobby i can select random instead of auto ... also
  remove walls from rebels".
- **Mixing:** any faction on any team, the same one on both sides too. Skirmish already let computers pick a faction; online 1 v 1
  forced the other side to a different faction (server.js `across`, gone): now each player keeps what they pick (a new room's
  second side still starts on the other faction). Colours (world.js `newWorld`, maps.js `colours`, net.js `slotColours` and
  `Preload.names`) now count earlier sides of the same faction on either team, not just teammates, so Allies v Allies get two colours.
- **Random:** the skirmish lobby offers Random for you and every computer (it replaced the computers' Auto; a lobby saved with Auto
  loads as the faction Auto gave). maps.js `sides` picks the faction at Start; the row shows a grey colour until then. Online on the
  server the lobby offers Random too (the lobby says `random: true`); server.js `start` picks it (`resolveFaction`).
  Phone-to-phone rooms are unchanged (Allies or Soviets).
- **Walls:** the Rebels build no walls or gates (data.js `WALLS` factions); their AI skips walls through `wallAvailable`.

## Owner's list of 2026-12-15, items 13, 15 and 16: private playtest record, Sandstorm missile, Sandstorm Attack move (not released, both modes; the server must match)

- **Playtest record is private (item 13).** rank.js `ptOn()`: the record (`G.log.pt`: pace, first combat, first rank-3 power and capstone,
  drops, the rack comparison, bridge strikes, damage by weapon) is only kept in the diagnostics build (`DIAG.on`), the private PC test
  app (`RH_BUILD.private`) and a developer's own copy (file or localhost) with `?playtest=1`. Everywhere else `ptRec` makes none, so
  public matches do none of the work, the match report carries no `stats.pt`, and debrief.js hides the Playtest record even for an old
  save that has one. The game server never keeps it now (it has no address to read), so an online two-player playtest gets no record:
  if Taylor wants it back for online tests it needs a room flag. Tests that read the record set `PT_ON = true` (playtest.js,
  bluffs.js, research13.js); server-rebels.js now checks that no phone gets one.
- **The Sandstorm's missile in flight (item 15).** The Sandstorm had no launch height (`turretZ`: no `TURRET_Z.sandstorm`, no `size.tz`),
  so `muzzle` gave NaN: the projectile's height was NaN, the missile was never drawn, and its smoke trail lay in a straight line along
  the ground. That was the "straight line". `size.tz: 13` on the def (data.js, not models.js, so the baked sprites stay current) gives
  it the arc it always had in the simulation: higher (h = 30 + 0.7 d against the V2's 0.5 d) and slower than the V2, a thicker,
  longer-lasting trail, a bigger launch cloud and blast. Damage, range and balance unchanged. No other vehicle lacked a height.
- **Attack move (item 16).** `LOBBED` (world.js) had `v2` but not `scud`, so the Sandstorm was not a spotter: it only picked targets
  inside its own sight (5 cells, 120 px), all of which lie inside its 150 px dead zone, so it never acquired anything itself and drove
  past enemies on Attack move (in a mixed group it fired 0 shots: the tanks did the work). Now it fires at whatever its side sees in
  reach, as the V2. And a launcher with a dead zone on Attack move or a hunt that sees an enemy unit only inside the dead zone backs off
  to firing distance and keeps that target (`u.dzT`, kept to minRange + 4 cells), as it already did when ordered at it, instead of
  driving on past. Test: `node tools/sim/scud-amove.js <repo> [types]` (Sandstorm and V2, alone and with two tanks; manual attack
  inside the dead zone). Before: lone Sandstorm 0 kills, mixed group 0 shots. After: both pass, no shot inside 150 px.
- Pre-existing failures seen while testing (same on the code before): bluffs.js 3 (the Rebel squad crossing, an Ore Truck on start 2),
  research13.js 1 ("cannon only: the record says which test it was": the rack has been on for everyone since 2026-12-12).

## PC camera zoom comparison (owner's list of 2026-12-15, item 10; measurement only, nothing in the game changed)

- **What "current" is.** Taylor's match reports (RTX 5080, 2560 x 1440 CSS at DPR 1.5, so 3840 x 2160 at 150% scaling) show z 2 in every
  minute of every PC match: the widest the PC allows (`zMin`, two wheel notches out, 2026-11-25). The game starts closer (z 2.67 at that
  screen, z 3 at 1080p) and Taylor zooms all the way out. So "too close" means the widest zoom is too close.
- **Why 15/25/35% cannot be picked today.** `snapIn` keeps a whole number of screen pixels per game pixel. At DPR 1.5, z 2 is 3 device
  px; the next step out is 2 device px (z 1.33, 50% farther). With HD on, gl.js draws the scene into a frame of 2x (`HD.K`) and then scales
  it to the screen, so a fractional zoom only resamples a detailed frame: in the 1:1 crops it is clean (no shimmer or stair-steps). The
  snap was for the 1x art on phones; it need not apply on a PC with HD on.
- **Measured** (`tools/sim/zoom-compare.js`, Hard 2 v 2 on A Bridge Too Far at 9:00, 300-425 units on the map). Cells on screen
  (base / army scene):
  | Zoom | z | 1080p (DPR 1) | 1440p (DPR 1) and Taylor's 4K at 150% | soldier tap radius | Medium Tank length |
  |---|---|---|---|---|---|
  | current | 2.00 | 1262 / 1383 | 2202 / 2078-2167 | 10 px | 48 px |
  | 15% farther | 1.74 | 1642 / 1742 | 2800 / 2653-2761 | 8.7 px | 42 px |
  | 25% farther | 1.60 | 1881 / 2032 | 3197 / 3093-3167 | 8 px | 38 px |
  | 35% farther | 1.48 | 2146 / 2324 | 3654 / 3467-3667 | 7.4 px | 36 px |
  (CSS px.) The zoom is in CSS pixels, so the view depends on Windows scaling as well as resolution: 1080p at 100% shows 60% of what
  Taylor's screen shows at the same z. Software-rendered frame time grows about in step with the area (4K army: 567 → 750 → 850 →
  967 ms median): drawing cost scales with what is on screen; the real cost on Taylor's GPU must be measured there (item 14).
- **Against Red Alert 2** (geometry, not Taylor's screenshot, which is not in the repository): an RA2 cell is a 60 x 30 diamond (900 px²),
  so RA2 shows about 715 cells at 1024 x 768, 2100 at 1920 x 1080 and 3800 at 2560 x 1440. Taylor's screen at z 2 already shows about as
  much as RA2 at 1080p; 25-35% farther matches RA2 at about 1440p. The resolution of Taylor's RA2 screenshot decides which is "right".
- **Readability.** At 35% farther infantry are about 18 device px tall on Taylor's 4K and still read as soldiers; at 1080p they become
  specks, and the Rebels' teal is weak on green grass at any zoom. Sidebar and HUD do not change with the zoom (already independent).
- **Proposal, awaiting Taylor:** on a computer with HD on, let the zoom take any value (no snap); start a battle at 25% farther than today's
  widest (z 1.6) and let the wheel go out to 35% farther (z 1.48); zoom in unchanged (to 3.5). Maps unchanged until this is settled.

## PC wide view (TEST CANDIDATE, 2026-12-15, not released; computers with HD graphics on, both modes, view only)

Taylor's pick after the zoom comparison: start 25% farther out than the old widest PC zoom, zoom out to 35% farther, closest zoom kept.
- **ui.js:** `zMinOld` is the old widest (two wheel notches out: z 2 at DPR 1 and 1.5). `wideOn()`: a computer (`!isTouch`), HD on
  (`HD.on`), Options "Wide view" on (`rh-wide`, on unless '0'), not the map editor. Then `zMin` = old widest / 1.35, a battle starts at
  old widest / 1.25 (`wideStart`), and the wheel (`wheelZ`) steps old widest / 1.15, / 1.25, / 1.35 below the old widest. These are
  z 1.74, 1.60, 1.48 at DPR 1 and 1.5, and they follow the old widest at other scalings, e.g. browser zoom. Below the old widest there
  is no whole-pixel snap (`snapZ`): the HD frame is drawn at 2x and scaled to the screen, which at Taylor's 4K is less of a stretch at
  1.6 (1.2x) than at z 2 (1.5x). From the old widest in, everything is as before. `clampCam`'s edge cap grows with the view, so no more
  of the haze past the map shows than at the old widest. Wide view off: the old start and limit at once, kept on the device.
  Unchanged: phones and tablets, HD off, the editor, UI sizes, maps, gameplay.
- **Limitations:** if the HD frame steps down to 1x on slow graphics (gl.js `frameTick`), a fractional zoom is a non-whole stretch of a
  1x frame, so it is softer. Right after a battle starts, a fading overlay takes the first wheel notches (seen with HD off too, not
  part of this change).
- **Tests** (`tools/sim/wide-view.js`, 1080p at 100% and 4K at 150%). zoom and settings: all pass. input through the real mouse at z 1.6 and 1.48
  (one soldier, overlapping soldiers, box select of 26, right-click attack, sidebar placement, Barracks rally, radar click): 32 of 32
  pass. Edges: the share of the screen past the map is the same at all three zooms (1080p: 25% at an edge, 45-48% in a corner; 4K:
  30%, 52-54%). It was already that large before, because the map is a diamond.
- **1080p readability:** at z 1.6 soldiers are about 14-16 px tall: readable on dirt, weak on grass (the Rebels' teal); at 1.48 near
  specks. Proposed alternative for Taylor (not applied): start at the 15% stop (z 1.74) when the battlefield is under about 1100 CSS px tall.
- **Real hardware:** the diagnostics build's DIAG panel, "Start zoom test" (diag.js `DiagZoom`): a fixed Hard 2 v 2 (seed 20261215)
  on A Bridge Too Far fast-forwarded to 18:00, the camera on the biggest army, the old widest, 25% and 35% in turns (5 s each, 4
  rounds). It records fps, 1% low, worst frame, frames over 50 ms, GPU ms, draw calls, quads, simulation ms a step, render scale and JS
  heap, then uploads them (`zoom-bench` event) and shows them in the panel.
- **Software numbers (headless, no GPU: only the relative cost means anything):** same battle, camera and render scale 2.
  1080p: old widest 2.88 fps, 451 calls, 9413 quads; 25%: 1.85 fps, 508, 10836; 35%: 1.60 fps, 524, 11106. 4K at 150%: old widest
  1.48 fps, 415 calls, 5717 quads; 25%: 1.15 fps, 490, 6721; 35%: 1.00 fps, 521, 7148. Simulation ms a step does not change with zoom.
  So 25% costs about 13-18% more draw calls and quads than today's widest, 35% about 18-25% more.
- **Taylor's RTX 5080 (2026-12-16, diagnostics build zoom test, full screen 2560x1440 at 150%, HD 2x, 18:00, 354 units):** old widest
  60.8 fps (1% low 34, worst 38 ms), 25%: 47.9 fps (34, 42 ms), 35%: 45.5 fps (27, 46 ms); no frame over 50 ms; GPU 0.5 / 0.8 / 0.9 ms a
  frame, quads 13.1k / 18.8k / 19.1k. The cost is all on the CPU side (building the frame's quads), not the GPU. The same test in the
  claude.ai side panel (1185x1311): 71.7 / 64.0 / 60.3 fps.
- **Motion** (`wide-view.js motion`, 4K at 150%, the battle paused and the pointer mid-field): pan clips at the three zooms and a wheel
  zoom through the stops. No stair-stepping, shimmer or soft frames seen at 1.6 or 1.48; the sidebar keeps its size. Software frames
  take seconds each, so this shows the picture, not the smoothness: smoothness needs the hardware test.

## Faster drawing for the wide view (2026-12-16, not released; WebGL drawing, both modes, nothing in the battle changes)

Taylor: speed up drawing first, with 25% farther as the intended default and 35% as the optional maximum. The benchmark is the
late battle of the zoom test, now repeatable to the bit.
- **The benchmark** (diag.js `DiagZoom`, now the "Frame benchmark" in the diagnostics build's DIAG panel; headless:
  `tools/sim/frame-bench.js`). A Hard 2 v 2 on A Bridge Too Far, seed 20261215, run on to 19:10 with seeded random numbers and the path
  search's time budget off (`clockFix = 0`), so every computer gets the same battle (signature `{t: 34501, alive: 496, units: 320,
  blds: 176}`; the "354 units" of the earlier zoom test counted differently). Saved as a snapshot (`SaveGame.freeze`), put back before
  each window (`restoreLook`), the camera on the biggest army. For each zoom (old widest, 15%, 25%, 35% farther) it runs one window with
  the drawing as before these changes (gl.js `R.opt` all off) and one as now, in turns, 3 rounds. It records fps, 1% low (1000/p99) and
  the mean of the slowest 1%, frame-time percentiles (p50 to p99.9, worst), the share of frames over 16.7/20/25/33/50 ms, the main
  thread's split (simulation, drawing, the rest of the frame, outside JS), the drawing's parts (ui.js `lap`: now also `sort`), GPU ms,
  draw calls, quads, and the JS heap (min, max, drops = collections, growth MB/s). It also records the resolution: CSS size, DPR, full
  screen, the battlefield (`__ps.field`), the game's DPR, both canvases' sizes, the render scale and HD.
- **What the GPU timer measures** (gl.js `gpuBegin` and `gpuEnd`, `EXT_disjoint_timer_query_webgl2` TIME_ELAPSED): the GPU's own time
  for the battlefield's WebGL work, from the start of `R.ground` to the end of `R.present`. It leaves out all CPU time, the HUD and
  sidebar (2D canvases), and the browser's compositing. Taylor's 0.5-0.9 ms says the GPU is idle most of the frame. The cost is on
  the main thread, building the frame.
- **Where the time went** (CPU profile, `frame-bench.js profile`; Taylor's frame parts at 25%: crag 3.3 ms, handing over to WebGL
  ('gpu') 3.0, trees 2.7, effects 1.9, ground 1.7): about 19,600 quads a frame, of which only 4,800 were pictures. The rest were drawings
  recorded through gl.js's hooks every frame although they had not changed:
  - bridges (2,300);
  - discs under wheels and tracks (3,500);
  - big fires' glow (1,400);
  - blood pools (1,100) and still bodies (pixel limbs and dots, 3,700).
  Also the bounty labels ("+$n") were text, cut out of the 2D layer, and labels far apart made one box round them all: up to 190,000 px
  copied to an atlas and uploaded a frame.
- **The changes** (each behind a switch in gl.js `R.opt`, all on; the benchmark turns them off for "before"):
  - `keep`: gl.js `R.keep(g, owner, key, fn)` keeps the quads a drawing made and puts them in again, moved by the camera's pan, while
    its key stays the same. Used for still bodies and settled pools (art.js ragdoll), flat wheel discs, big fires' glow (its fade now in
    the alpha: the same shape every frame) and bridges (keyed by the spans standing and the picture). Not kept: anything that made a
    cut-out, a fractional or units-at-2x quad, or a picture of its own.
  - `tree`: a standing tree goes straight into the list as its sheared quad (gl.js `_shear`), without setting the transform on the
    layer and back for each tree. Burning trees are drawn as before.
  - `text`: bounty labels are made once as pictures (ui.js `cashPic`, `CASH_PICS`) and drawn as quads. On the 2D renderer they are text as before.
  - The recorder's plain-picture quads no longer build temporary arrays.
- **Checks:** `ab` screenshots (on, off, off, on, the moment held) and `tools/sim/frame-diff.py`. At the 25% zoom the cache and
  tree path differ from before in about 150 px of 4.9 million, all inside flames and explosions (the floor with nothing switched is
  32 px); bounty labels shift by under a pixel. One mistake found and fixed this way: the glow's fade had become squared. Cut-out area
  at 25%: 194,000 px a frame before, 2,400 after.
- **Software numbers** (headless SwiftShader, 2560x1440 at DPR 1.5, battlefield 2324x1418 CSS, WebGL canvas 2324x1418, render scale
  2, HD 2x; 2 rounds of 15 s; about 1 fps, so 85-90% of each frame is the software GPU outside JS: only the main thread's drawing ms
  means anything). Drawing ms a frame, before to after: old widest 91 to 74, 15% 78 to 72, 25% 82 to 81, 35% 99 to 87. The crags'
  part (bridges, water) fell 30-45% and effects about 20%. Trees did not change in software: the fast path is taken (2,832 of 2,952),
  and what is left is each tree's place in the sorted list. A first run showed the HUD part up 2-5x from cutting the labels' box into
  pieces; replaced by the label pictures. Heap: no growth trend beyond the before runs (max 240-320 MB, collections every
  1-2 s in both).
- **Not yet measured on real hardware.** The software run cannot show whether 25% reaches 60 fps on Taylor's RTX 5080: the diagnostics
  build's Frame benchmark gives before and after per zoom on their PC in one run. Footage: `frame-bench.js video` with and without
  `--off` (the same 3 s at 25%, stepped 1/30 s a frame); `wide-view.js zoom,input` passes after the changes.
- **Taylor's RTX 5080 (2026-12-16, diagnostics build, full screen 2560x1440 at 150%, canvas 3486x2127, render scale 2, HD 2x; 3
  rounds of 6 s, before and after in turns).** fps before to after (1% low, p50/p95/p99 ms, share over 16.7 ms):
  - old widest (z 2.00): 66.6 to 72.1 (47.9 both; 16.6/20.8/20.9 to 12.5/16.7/20.9; 22% to 11%);
  - 15% (1.74): 57.4 to 62.5 (40 both; 46% to 29%);
  - 25% (1.60): 52.3 to 55.7 (34 both; p50 20.7 to 16.7; 70% to 56%);
  - 35% (1.48): 49.6 to 52.4 (34 to 40; 82% to 69%).
  Drawing at 25%: 16.5 to 15.4 ms (crags 3.4 to 2.4, effects 0.9 to 0.5; trees 2.8 to 3.0, the hand-over 3.0, HUD 1.7, ground 1.6),
  simulation 1.4, outside JS 1.1; GPU 0.74 ms. Worst frame 33-37 ms, none over 50. Frame times fall on 4.17 ms steps (a 240 Hz
  display): a frame that misses 16.7 ms shows for 20.8. **The 60 fps target at 25% is not met** (about 1.5-2 ms a frame short).
  JS heap grows 140-200 MB/s in every window (about 3 MB a frame) and is collected often (100-170 drops a window): allocation is the
  next target, with the trees' per-item cost and the hand-over. The battle on Taylor's PC (units 367, alive 539) is not the one
  headless (320, 496): the seeded run is not yet identical across computers, though every window on one computer is the same.
- **Second round (2026-12-16, not released):**
  - **Allocation.** Measured with `frame-bench.js alloc` (CDP sampling heap profiler, collected objects counted). In software at
    25%: 20 MB a frame with the drawing as before, 12 MB now. Changes:
    - quad records reused from frame to frame (gl.js `nq`, `R.opt.pool`; ~15,000 objects and corner arrays a frame);
    - `hillLaps` worked out once per ground chunk (it was the largest single source, 1.8 MB a frame, from the fog in the HUD);
    - the recorder's `drawImage` takes fixed arguments (no array per picture);
    - drawTree makes its closure only for burning trees.
    What is left: the main draw function's per-item arrays and closures, the light pass's splats, the fog chunks' lists.
  - **The same battle on every computer.** Two causes:
    - the headless page opened as a file got the old start (world.js); `frame-bench.js` now adds `start=mcv`;
    - fast-forwarding gave another battle on each computer (Taylor's 367 units against 314 headless with the real start): something
      outside the simulation step depends on how many frames are drawn between steps (not found).
    So the benchmark now loads the saved battle from `bench/scene.json` beside the page (made headless, published with the
    diagnostics build; `sceneFrom` in the result says file or run). Headless now also draws the game canvas at the page's DPR
    (3486x2127, as on Taylor's PC); the earlier headless runs drew 2324x1418.
  - Pictures (`ab`, all switches): the same as before except the "+$" labels' sub-pixel placement.
- **Taylor's second run (RTX 5080, the saved battle: 314 units, camera at 924, 2172; full screen 2560x1440 at 150%).** Not the
  same moment as the first run (a heavier spot: 22,000 quads at 25% against 15,000), so only before and after within it compare.
  The game's own resolution had come down to 1x by the end (ui.js `autoRes`: over 25% of frames slower than 25 ms in 3 s steps it
  down), so the windows were not all drawn at the same resolution. fps before to after (1% low; share of frames over 16.7 ms):
  - old widest 50.0 to 58.5 (30 to 40; 74% to 42%);
  - 15% 41.9 to 49.4 (30 to 40; 100% to 81%);
  - 25% 38.4 to 44.5 (27 to 34; 100% to 97%);
  - 35% 35.0 to 40.0 (27 to 30; 100% to 100%).
  Drawing at 25%: 22.8 to 19.7 ms (crags 5.3 to 3.2, effects 2.3 to 1.6); left: buildings and cliffs 3.2, the hand-over 3.1, trees
  2.8, ground 2.2, HUD 1.1, units 1.2; simulation 1.7. Heap growth about halved (200 to 90-100 MB/s). The 60 fps target at 25% is
  not met in this spot. The benchmark now holds the full resolution while it measures (`__ps.holdRes`) and records each
  window's DPR.
- **Provisional (Taylor, 2026-12-16).** Both of Taylor's runs above, and every headless run before round 3, were measured at mixed
  or lowered resolution (the game's own `autoRes` stepped it down mid-run; headless drew 2324x1418 against 3486x2127). Their gains,
  the second run's 14% less drawing at 25% among them, are provisional until the corrected benchmark repeats them.
- **The corrected benchmark (round 3):**
  - the game's resolution step is held at full while it measures (`__ps.holdRes(true)`) and put back as it was afterwards, also when a
    run fails or is cancelled (a `finally`); each window logs both canvases' backing sizes and the render scale for every frame
    (`dims`: one entry per size seen, so a change shows as two);
  - every window starts from the same saved battle (`bench/scene.json`, put back with `restoreLook`), the same camera and zoom; one
    unmeasured warm-up window first; the order of zooms and of before/after turns rotates (`offset`);
  - **Compare builds** (diagnostics panel): the exact commits' own builds, made by `tools/sim/bench-versions.py` with the current
    benchmark patched in (diag.js, holdRes, `__ps` getters, `SaveGame.revive` where missing), listed in `bench/versions.json`, each
    run in turn in a full-screen frame, in the order A B C C B A, each with the drawing as it was in that commit (no switches).
    Result per build and zoom: fps, 1% low, p50/p95/p99, share over 16.7 ms, drawing and simulation ms, heap, sizes, each run's fps.
- **Round 3 changes** (commit 31108fb):
  - cut-outs: rectangle outlines (the camp marks) and dashed lines (the ramps) went to the 2D layer and were copied to an atlas every
    frame (12.6 ms a frame of `drawImage` in software); now quads (gl.js `R.opt.cut`; dashes cut into segments, thin lines' alpha
    scaled by coverage so they look as bright as before). One small cut-out a frame left (a ramp's side fill, 440 px);
  - burnt trees (148 in the battle) take the fast path too (art.js `drawTree`, `p === 1`).
  - Pictures (`ab` with the resolution held): 2,352 px of 7.4 million differ beyond the noise, all on the camp marks' anti-aliased
    edges, at the same brightness.
- **Software comparison of the exact builds** (headless SwiftShader, full screen 2560x1440 at DPR 1.5, both canvases 3486x2127 in
  every window, render scale 2; A B C C B A; about 1 fps, 6 frames a window: only drawing ms means anything, not fps). Drawing ms a
  frame, original (a71737f) / round 2 (4c70ce6) / round 3 (31108fb): old widest 88 / 72 / 71; 15% 111 / 112 / 67; 25% 115 / 106 / 94;
  35% 150 / 137 / 132. Simulation 11-15 ms in all.
- **Memory kept by the caches** (`frame-bench.js retain`: the battle run on 5.5 game minutes with the camera panned, heap after a
  full collection every 20 frames): caches on 105 to 184 MB, off 114 to 181 MB; the two rise together with the battle (its own
  state), on ending 2.5 MB above off. The quad pool stays at 16,627 records (about 2 MB); kept quads rise and fall (0 to 6,400) with
  what is on screen; the label pictures are capped at 120 and the chunk overlaps at one set per ground chunk. No cache grows.
- **Taylor's Compare builds run (2026-12-16, RTX 5080, full screen 2560x1440 at 150%; every window 3486x2127, WebGL 3486x2127,
  render scale 2; the saved battle from the file, signature as headless; A B C C B A, 6 s a window).** The confirmed baseline. Averages of
  the two runs each, fps (1% low; p50/p95/p99 ms; frames over 16.7 ms; drawing ms; simulation ms), original a71737f / round 2
  4c70ce6 / round 3 75e9616:
  - old widest: 46.6 (29.9; 24.9/25.1/33.4; 58%; 17.0; 1.8) / 56.5 (39.8; 16.7/25/25.1; 20%; 14.1; 1.4) / 58.3 (40; 16.7/24.9/25; 13%; 13.7; 1.3);
  - 15%: 38.1 (24.0; 25/33.4/41.6; 99%; 20.8; 2.3) / 45.3 (29.9; 24.9/25.1/33.4; 64%; 17.0; 1.9) / 50.2 (39.8; 16.7/25.1/25.1; 43%; 16.0; 1.5);
  - 25%: 36.1 (24.0; 25/33.4/41.6; 100%; 23.0; 2.1) / 41.7 (30.0; 25/25.1/33.3; 88%; 18.7; 1.8) / 42.7 (29.9; 25/25.1/33.4; 80%; 17.1; 1.9);
  - 35%: 30.7 (24.0; 33.3/33.5/41.7; 100%; 25.8; 2.6) / 38.9 (24.0; 25/33.3/41.7; 98%; 21.3; 1.9) / 40.7 (24.0; 25/29.2/41.6; 90%; 18.9; 2.1).
  The run-to-run spread within one build is 1-4 fps. Round 2's drawing gain at 25% is confirmed (23.0 to 18.7 ms, 19%; the
  provisional 14% was low); round 3 adds 1.6 ms, mostly buildings (the camp marks: 2.9 to 1.6 ms). Frame times step by 8.3 ms
  here, so a frame that misses 16.7 ms shows for 25. **The gap at 25%:** a 23.4 ms average frame against 16.7: the main thread's
  drawing 17.1, simulation 1.9, outside JS 2.5-5 (the browser's work and collections). Drawing must come down by about 7 ms for
  60 fps with headroom. Parts at 25%, round 3: crags 2.4-3.1, trees 2.8, the hand-over 2.7, ground 2.1, buildings 1.6, effects 1.4,
  units 1.2, HUD 1.0. GPU 0.6 ms. Heap growth 77-100 MB/s (original 220-230).
- **Round 4 (2026-12-16, not released; baseline round 3, 75e9616).** Taylor: trees, the hand-over, cliffs and ground; less work
  redone every frame for scenery that does not change; each change measurable on its own. Each is a switch in gl.js `R.opt`:
  - `tree` (a fix): round 1's tree fast path was never taken in the main view. The main list is drawn upright (`v.upright`, ui.js),
    and `_shear` refused upright layers, so all ~1,040 trees on screen took the slow path (two transforms set a tree) in every
    round: Taylor's trees stayed at 2.8 ms. The slow path sets upright aside for trees itself, so the test was dropped. Pictures: 33 px
    beyond the noise.
  - `found`: a structure's footing and ramp (look.js drawFoundation, drawRamp) are kept as quads (R.keep), owner an object per
    structure (ui.js `FOUND_OWN`, a WeakMap: let go with the structure). Key (ui.js `foundKey`): its height, built or not (the ramp
    shows once built), snow, its cell, and the ground's height at the footing's corners and along both sides of the ramp (a crater
    dug beside it, world.js digCrater, changes the key, so it is drawn again). A new map is a new G with new structures; a
    structure under the fog is not drawn (and its kept quads wait, unchanged). The ramp's side, one 14-sided outline and a cut-out
    of the layer every frame (the last one left), is drawn as six four-sided strips when recorded for WebGL (each convex: quads;
    shared edges, no seams; 2D unchanged). R.keep now also puts back the depth a drawing leaves set (drawRamp sets its own).
  - `mat`: the recorder's `getTransform` hands back the matrix it keeps (`mCache`) instead of a new DOMMatrix from the canvas at
    each onHill, blit, standAt and the like (thousands a frame). Read only: every hook replaces `mCache`, never changes it in place.
    A plain `{a..f}`, so no DOMMatrix methods: the one user of `transformPoint` (art.js, the countdown) works it out itself.
  - `am`: wrecks, bodies and stains (aftermath.js amDraw) drawn with onHill's lift added to the picture's corner, instead of a
    closure, a transform read, moved and put back per item. The same quad.
  - `aref`: a picture's place in an atlas kept on the picture (`img._ae`), read without a WeakMap once per quad (atlasFor); the atlas
    page's generation still checked.
  - `idx`: quads written as 4 corners (36 floats) with a fixed index buffer (two triangles each, 0 1 2, 1 3 2), not 6 corners (54
    floats): a third less written and uploaded every frame. The same triangles in the same order.
  Checked with `ab` at 25% and 35% (all six switches, the moment held): the battlefield the same (the overlay's fps text aside; 18 and
  189 px of sub-pixel edges).
- **Software, one switch at a time** (`frame-bench.js parts`: the moment held, base and candidate blocks of 8 frames alternated, 4
  each; headless SwiftShader over HTTP, the ground fully painted first; drawing ms a frame at 25%; a part moves by up to about 1 ms
  between blocks with nothing changed): `tree` trees 4.9 to 1.9; `found` buildings 7.7 to 4.0; `mat` hand-over -1.2, units -0.5,
  effects -0.4; `am` ground -1.25; `aref` hand-over -0.4; `idx` nothing beyond the noise in software (its saving is in the upload,
  on the GPU process). Whole held frame (CPU profile): drawing 44.4 ms to 34.6 (-22%).
- **Benchmark corrections (round 4):**
  - gl.js has two automatic steps of its own besides ui.js's resolution: the lighter light (`R.lite`, on when frames average over
    24 ms for 2 s) and the HD frame's step down (`frameTick`). Taylor's 25% and 35% windows ran near 24 ms, so the light may have
    switched within a run. Now held while measuring (`R.held`, set by `__ps.holdRes`, the light full) and logged per frame (`dims`:
    " lite"); `bench-versions.py` patches the hold into older builds.
  - The frame interval is now split three ways: the game's JS (simulation, drawing, the rest), `late` (from the frame's start to
    the game's code: the browser's own work in that frame before it, input, timers, collections) and `idle` (after the game's code
    until the next frame: the browser putting the frame up and waiting for the screen, which JS cannot tell apart).
  - `growMBs` is the allocation rate (every rise of the heap added up a second), now also `allocMBs`; `floor` is what stays: the
    lowest heap in the first and last third of each window. The long check of what stays is `frame-bench.js retain`.
  - Compare builds can run one build several times with switches off (versions.json `off`, `?off=`; bench-versions.py
    `--variant id=a,b`), so each change is measured on Taylor's PC against the same build.
  - Headless: `frame-bench.js --http` (a hosted page, as on Taylor's PC) and the wait for the ground (A Bridge Too Far has no baked
    ground: painted in workers after loading, its preview uploaded again twice a second until done; minutes in software).
- **Round 4 checks (software):**
  - Moving play: `video --move --keep` (the camera pans and the zoom sweeps from 35% to the old widest and back, the battle running,
    120 frames) with the drawing as originally (`--off`) and as now, compared frame by frame (`frame-diff-video.py`): a median of
    20,000 px a frame differ, the same as two runs of the round 4 code against each other (21,000): sparks, flicker and the light
    that follow the real clock. No missing scenery, overlap or flicker found. Footage: before above, after below.
  - Input (`wide-view.js zoom,input`): PASS, 60 checks.
  - Memory kept (`retain --http`, 300 frames of one game second each, the camera panned; after full collections): round 4 with the
    caches on ended at 268.5 MB, off at 265.4 MB (the quad pool's 19,859 records the difference); a third run 191 MB. The battle
    goes a little differently in each run, and the rise follows its fighting (V8 objects and ArrayBuffer storage together, from
    `Runtime.getHeapUsage`), then levels off; the caches add nothing that grows. Not the replay recording (the benchmark's battle is
    not recorded) and not the ground tiles (canvases: outside the JS heap; 133 to 196 tiles, the heap unchanged). The 77-100 MB/s
    of the benchmark is the allocation rate, not memory kept.
- **Taylor's Compare builds, round 4 (2026-12-16, RTX 5080, full screen 2560x1440 at 150%; every window 3486x2127, WebGL
  3486x2127, render scale 2, light held full; the saved battle; 6 builds twice each, A..F F..A).** fps (1% low; p50/p95/p99;
  frames over 16.7 ms; drawing ms), round 3 75e9616 against round 4 (b204e70, built as 84e752a):
  - old widest: 56.1 (39.8; 16.7/25/25.1; 22%; 14.0) to 69.5 (40; 16.6/16.7/25; 4%; 10.5);
  - 15%: 45.0 (29.9; 25/25.1/33.4; 67%; 16.7) to 62.2 (39.8; 16.7/16.8/25.1; 12%; 11.9);
  - 25%: 42.0 (30.0; 25/25.1/33.3; 85%; 17.6) to 57.8 (34.3; 16.7/25/29.2; 14%; 13.0);
  - 35%: 40.1 (29.9; 25/33.3/33.4; 93%; 19.6) to 54.1 (39.8; 16.7/25/25.1; 28%; 14.9).
  Each change at 25%, drawing ms with it off against round 4's 13.0 (the two runs of one build agree within 0.2-0.4 ms):
  `tree` 14.7 (+1.6; trees 2.8 to 0.6), `mat`+`am` 14.7 (+1.6; ground 2.1 to 1.2), `found` 13.7 (+0.7; buildings 1.3 to 1.0),
  `idx`+`aref` 13.2 (+0.2: within the spread). The frame at 25%, round 4: 17.3 ms on average = the game's JS 14.5 (drawing 13.0,
  simulation 1.4) + the browser before it 1.2 + after it 1.6 (putting the frame up and waiting for the screen). Allocation 105
  MB/s at 58 fps = 1.8 MB a frame (round 3: 87 MB/s at 42 fps = 2.1 MB a frame). The per-window heap floor (`floor`) swings
  180-590 MB with the collector's timing: no use for memory kept; the long `retain` run is the check. **Left at 25%:** crags
  2.7, the hand-over 2.6, effects 1.3, ground 1.2, HUD 1.0, buildings 1.0, units 1.0, trees 0.6. For 60 fps with headroom the
  game's work wants to be about 12-13 ms: drawing about 2.5 ms less at 25%, 4 ms at 35%.
- **Round 5 (2026-12-16): tracks, polygons, impostors.** Three more switches in `GLR.opt` (each can be turned off with `?off=`):
  - `trk` (look.js `tracksKept`): vehicles' tracks, with WebGL, kept from frame to frame (`R.keep`) in groups: the tracks laid in
    one second of the battle on one 384 px block of the map (`TRK_BOX`). A group whose tracks all sit in one fade band is stroked
    once and put in again while it stays in that band; the group still being laid, and one straddling a band's edge, are stroked
    each frame, track by track in its own band, as before. Drawn band by band, faintest first, the groups oldest first in each (the
    old order of the strokes). A group off the screen is left out; one partly on it is drawn whole. Key: band, track count, snow,
    and the craters dug on its block so far (lookfx.js `lookDigAt`, counted per 384 px block in `lookDug`: a crater sinks the
    ground under a track; one count for the whole map re-recorded every group at each crater). Invalidation: a group
    goes with its tracks (`TRACK_LIFE`; its key changes as its oldest tracks expire), with the battle (`lookTracks.g`); a new map is
    a new `G`. The 2D way (`?gl=off`) and rain's wet ruts are unchanged.
  - `fan` (gl.js `fill`): a convex polygon (circles, ellipses: blood pools, dots, rings) was one quad per triangle of its fan, the
    quad's second triangle empty; now two of the fan's triangles a quad, `(Pi, P0, Pi+1)` and `(P0, Pi+2, Pi+1)`, the quad's own
    two triangles sharing the edge `P0 Pi+1`: the same triangles, half the quads. No cache.
  - `imp` (gl.js impostors, `impCheck`, `impMake`): a kept drawing (`R.keep`) of at least 8 quads, all solid colours or pictures
    without a normal map, source-over, one depth, no smooth sampling (a body lying still, a blood pool spread, a bridge, a track
    group) is drawn once into a page of its own (`impPage`, a 2048 px framebuffer texture, 1024 on phones) at the frame's scale RS,
    and then put in as one quad of that page instead of its hundreds. The same pixels: the camera pans in whole view pixels, the
    page is drawn at RS and sampled to the nearest texel, the quads laid in order and the result laid over what is under it as one
    (source-over composes). Made at the start of the hand-over (`listEnd`, at most 40 a frame), used from the next frame.
    **Invalidation:** the kept drawing's key changes (a new entry: a body sinking, a bridge span destroyed, a track group's band);
    the frame's scale changes (`I.rs`); the drawing's alpha differs from the alpha it was kept at (a body fading out goes quad by
    quad again: overlapping squares faded one by one darken where they overlap, which one quad would not); the page is full (no
    new impostors; it is emptied at the next frame's start, `R.listBegin` -> `impWipe`, at most once every 2 s, all impostors
    forgotten at once, `impGen`, `R.impWipes`, and made again as they are next drawn). Not emptied in the middle of a hand-over:
    the first try did, after that frame's list already held impostors of the page, and they were drawn from an empty page
    (tracks went missing in the moving check, `ab --moments`). Only dense drawings of at least 48 quads (`IMP_MIN`): what their
    quads fill (each quad's two triangles' area) at least a fifth of their box (`IMP_COVER`): bodies (3-4x: squares overlap),
    bridges (1.35) pass; a track group (a few lines over a 384 px block, about 0.01-0.05) does not, as they filled the page every
    frame. (Round 5 as first measured on Taylor's PC counted quads instead, at most 600 frame px a quad, with `IMP_MIN` 8: `fan`
    halved the bridges' quads, so they failed it and went quad by quad, and about 60 small impostors each split a run of draw
    calls, 0.25 ms more. Fixed after: see round 5b.) Not used for what goes over the
    light (`R.ufxOk` false: units2x draws that at another scale). A destroyed entity's kept drawing goes with it (KEPT is a
    WeakMap); a new map is a new `G` with new owners.
  - Hand-over timed in parts for the benchmark (`drawParts` `gRes`: drawRec's pass over the quads; `gFill`: drawQuads filling and
    uploading the vertex buffer; `gCall`: its draw calls; `gLit`: the light pass, its own quads included). Parts of `gpu`, not
    added to it.
  - Quads at 25% (software, the saved battle): about 15,500 a frame to about 13,900 after 2 s of play (`fan`, and `imp`: about
    60 impostors, 2 bridges, bodies and pools, wrecks' wheels), no page emptied in 10 frames. Effects were the most quads: bodies
    lying still about 450 each (limbs as rows of pixel squares, drawn twice for the outline), a blood pool spreading about 450
    (12 ellipses), not kept until spread.
  - The picture the same: `ab --moments 4` (four held moments 2 s of play apart, so tracks laid and groups changing bands are
    compared too): 0-117 px beyond the noise each, all flickering flames. Drawing in software (`parts`, alternated blocks of 32
    frames; noisy, 1-2 ms between blocks): `trk` crags -0.6 ms; `imp` hand-over -0.5; `trk`+`fan`+`imp` 26.2 to 24.5 ms (crags
    -0.9, hand-over -0.4 to -1.8 between runs). Tried and dropped: `tref` (a picture's own texture read from the picture, not a
    Map): no measurable gain.
  - Moving play (`video --move --keep`, round 5's three switches off against on, `--off-opts trk,fan,imp`): a median of 20,264 px
    a frame differ (two runs of the same code: 20-21,000), the tracks where they were. Input untouched (no change to ui.js).
  - The hand-over's own parts (`gRes`, `gFill`, `gCall`, `gLit`) are in Compare builds' parts from this build on, to see on
    Taylor's PC what the 2.6 ms of `gpu` is made of.
  - Found on the way (not changed): water drawn past the map's edge (look.js `waterPastEdge`) goes onto the layer and is cut out
    at the next flush, with the depth set then; with `trk` on, the first kept group flushes it straight after the water, so the
    sea past the edge showed in one moment where round 4 showed brown stripes.
- **Taylor's Compare builds, round 5 (2026-12-16, RTX 5080, full screen 2560x1440 at 150%; every window 3486x2127, WebGL
  3486x2127, render scale 2, light held full; the saved battle; 5 builds twice each).** Round 4 (84e752a) against round 5
  (7bbbc20), fps (1% low; p50/p95/p99; frames over 16.7 ms; drawing ms):
  - old widest: 68.8 (40; 16.6/16.8/25; 7.3%; 10.05) to 78.3 (40.2; 16.6/16.7/24.9; 4.6%; 9.23) (runs 72/84: noisy);
  - 15%: 57.7 (39.8; 16.7/25/25.1; 13%; 12.32) to 64.3 (40; 16.7/16.8/25; 8.2%; 11.05);
  - 25% (z 1.60): 57.4 (39.8; 16.7/25/25.1; 14.2%; 13.65) to 59.8 (40; 16.7/16.8/25; 10.7%; 12.49);
  - 35%: 54.3 (39.8; 16.7/25.1/25.1; 26.6%; 14.96) to 57.4 (39.8; 16.7/25/25.1; 15.8%; 13.77).
  Almost all of it in the crags part (25%: 3.12 to 2.28 ms). Hand-over at 25%: gRes 0.89, gFill 0.85, gCall 0.51, gLit 0.35
  (= gpu 2.62). Allocation 107 to 103 MB/s. Each switch off at 25% (drawing; crags; gCall), against round 5's 12.49; 2.28; 0.51:
  `trk` 12.87; 2.64; 0.51 (35%: 14.32, 1% low 30: the clear gain); `fan` 12.25; 1.76; 0.54 (faster without it: with `fan`
  the bridges have half the quads and so fail `IMP_AREA`, and are put in quad by quad again); `imp` 12.48; 2.35; 0.26 (no net
  gain: its quads saved, but about 0.25 ms more in draw calls, the page's texture breaking runs of the white atlas).
- **Round 5b (2026-12-16, after Taylor's round 5 run): `fan` and `imp` no longer work against each other.** An impostor now needs
  at least 48 quads (`IMP_MIN`) whose triangles fill at least a fifth of their box (`IMP_COVER`), measured on the area, not the
  quad count. Held frame at 25% (software): 10,360 quads with all on, 11,455 with `fan` off, 12,078 with `imp` off; 6 impostors
  (the two bridges, 674 quads each, and small dense drawings), 447 draw calls against 442 without (round 5: 26 impostors, about
  50 calls more). Bodies lying still are not used as impostors in the benchmark: they sink and fade, so their alpha is not the
  one they were kept at. `ab --moments 4`: 21-147 px beyond the noise, all flickering flames. `parts` (software, noisy): `imp`
  hand-over -0.45 ms (draw calls -0.12, not +); `fan` hand-over -0.61.

- **Taylor's Compare builds, round 5b (2026-12-16, same setup; every window 3486x2127, WebGL 3486x2127, render scale 2, light
  held; 6 builds twice each).** At 25% (z 1.60), fps (1% low; p50/p95/p99; over 16.7 ms; drawing ms): round 4 59.0 (40;
  16.7/16.8/25; 12%; 13.40), round 5 61.1 (39.8; 16.7/20.8/25.1; 12.5%; 11.92), round 5b 60.2 (39.8; 16.7/24.9/25.1; 11.8%;
  12.06). At 35%: 53.8 (30; 16.7/25/33.3; 25.8%; 14.72), 57.0 (17.1%; 13.81), 57.7 (39.8; 16.7/25/25.1; 14.1%; 13.73). (This
  run's machine was about 1.5 fps faster all round than the round 5 run: compare within a run.) Each switch off at 25%, drawing
  against round 5b's 12.06: `trk` 13.13 (+1.07; crags 1.78 to 3.01; 35%: +0.68, 1% low 30), `fan` 12.66 (+0.60; crags 2.30,
  gFill 0.97 against 0.83; 35%: -0.07), `imp` 12.08 (none: gCall 0.26 against 0.51 with it, the quads it saves worth about as
  much; the same in round 5). Hand-over at 25%: gRes 0.87, gFill 0.83, gCall 0.51, gLit 0.38. Allocation 112 to 85 MB/s (1.9 to
  1.4 MB a frame). Proposed: turn `imp` off by default (its code kept), keep `trk` and `fan`; awaiting Taylor's
  decision. Left at 25%: hand-over 2.6, crags 1.8, effects 1.25, ground 1.2, HUD 1.0, buildings 1.0, units 1.0, trees 0.65; the
  frame 16.6 ms = JS 13.4 + browser before 1.6 + after 1.5, so steady 60 still wants about 1.5 ms less.
- **Round 6 (2026-12-17, after Taylor's round 5b run; `imp` now off by default, Taylor's pick).** Measured at z 1.60 (software,
  headless probes): the 12 soldiers' bodies were 2,882 of 12,087 quads, and the 6 whose pool was still spreading 1.2 ms of
  recording (drawn afresh every frame). Three switches, all on:
  - `pxl` (art.js pxLine): a limb was a square every half pixel. Standing up (`g.upright`, while recording for WebGL) it is now
    filled as one polygon, the hull of its two end squares (2 quads). Lying on the ground's plane, squares in a row or column that
    touch are one rectangle (the same pixels). Only for an opaque colour at full alpha; the 2D way unchanged but for the merge.
    A first try merged in world coordinates while upright too: wrong, upright squares are placed in screen space (ab found it).
  - `bpool` (drawEffect 'ragdoll'): while the pool spreads the body is kept (`R.keep`, it no longer moves) and the pool kept
    while its size is the same to a quarter of a world pixel (`drawPool(..., sq)`).
  - `sides` (gl.js whole): a whole circle or ellipse gets as many sides as keep its edge within a quarter of a frame pixel of
    the curve, 8 to 24 in fours (was always 24): the pools' 12 ellipses were 132 of a body's ~200 quads.
  Held frame: 12,075 quads all off, 11,265 with `pxl` off, 11,546 with `sides` off, 10,738 all on (`bpool` saves recording, not
  quads). Parts (software, noisy): `pxl` alone -2.2 ms drawing, `bpool` alone -1.5 (fx -1.1), all three -1.3 (fx -1.3);
  `sides` alone read +2.3 (gpu +1.0, against fewer quads: taken as noise, Taylor's run to settle). `ab --moments 4` with all
  three off and on: 9 to 313 px beyond the noise, single edge pixels on lying bodies and a flame.
- **Taylor's Compare builds, round 6 (2026-12-17 00:46, same setup; every window 3486x2127, WebGL 3486x2127, render scale 2,
  light held; 5 builds twice each, no errors).** At 25% (z 1.60), fps (1% low; p95; over 16.7 ms; drawing): round 5b 59.3 (40;
  20.8; 10.7%; 12.44), round 6 60.1 (39.8; 16.8; 11.6%; 12.16), no `pxl` 62.2 (40; 16.8; 10.6%; 11.58), no `bpool` 60.9 (40;
  16.8; 8.3%; 11.81), no `sides` 59.6 (39.8; 20.8; 9.8%; 12.17). At 35%: 57.1, 56.7, 58.1, 57.7, 58.1. **A fault in the benchmark
  swamped it:** the crags read about 1.3 ms in each run's first window and 2.2 to 2.5 in every later one, whatever the build,
  so which zoom came first (the run's offset) moved each build's average by up to 1 ms. Cause: look.js keeps the tracks per G,
  and the benchmark puts the battle back into the same G (`restoreLook`), so every window kept the last one's tracks, stamped
  ahead of the clock that had been put back: never faded, never kept. Fixed in diag.js (`lookTracks = null` in
  `restoreLook`); not a fault in play (the clock never goes back there). Without the crags, at 25%: round 5b 10.15, round 6
  9.77, no `pxl` 9.76, no `bpool` 9.96, no `sides` 9.82 ms. Effects: 1.21 (5b), 0.84 (6), no `bpool` 1.14, no `pxl` 0.88, no
  `sides` 0.88 (35%: 1.62, 1.18, 1.52, 1.16, 1.19). So `bpool` gives the effects' gain (-0.3 to -0.35 ms); `pxl` and `sides`
  are within the noise (they cut quads, but the bodies were kept already). `imp` off: draw calls 0.52 to 0.26 ms. Round 6 against
  5b: about -0.4 ms of drawing at 25% and 35% once the crags are set aside.
- **Taylor's Compare builds, round 6 again with the benchmark fixed (2026-12-17 02:25, same setup; every window 3486x2127, WebGL
  3486x2127, render scale 2, light held; no errors).** The crags now read the same in every window (0.73 to 0.91 ms; fewer tracks
  than a long battle has: each window makes its own, about 7 s of them). Drawing ms at 15% / 25% / 35%: round 5b 10.01 / 10.70 /
  11.86, round 6 9.32 / 9.99 / 11.20, no `pxl` 9.13 / 10.26 / 11.37, no `bpool` 9.62 / 10.48 / 11.63, no `sides` 9.43 / 10.12 /
  11.36. At 25%: 68.2 to 70.0 fps, 1% low 40 to 48, over 16.7 ms 8.4% to 6.5%; at 35%: 61.5 to 65.0 fps, 8.4% to 6.1%. Round 6
  against 5b: -0.7 ms of drawing at every zoom. With each switch off (25% / 35%): `bpool` +0.49 / +0.43 (effects 0.80 to 1.12,
  1.12 to 1.48), `pxl` +0.27 / +0.17, `sides` +0.13 / +0.16 (both small, within a run's spread at 15%); the rest is `imp` off
  (draw calls 0.42 to 0.22). Allocation 71 to 66 MB/s at 25%; heap 190 to 440 MB, no growth. Left at 25% (round 6): hand-over
  2.1, ground 1.2, HUD 1.0, buildings 1.0, units 1.0, crags 0.8, effects 0.8, trees 0.65.
- **Round 7 (2026-12-17, after the fixed round 6 run): the HUD's fog, and the hand-over.** Probes at z 1.60 (software): the fog
  over the raised ground (ui.js hud, `warp.each`) visited ~5,400 chunks of 32 px a frame and drew ~1,100 of them (the benchmark's
  side has 44% of the map unexplored), each with its own transform, overlaps and recording: ~2.8 ms in software, most of the HUD
  part. Two switches, both on:
  - `shr` (ui.js `shroudKept`): recording for WebGL, the fog drawn in blocks of 384 world px, each kept (`R.keep`) while
    `shroudCanvas._ver` and the block's craters (`lookDigAt`) stay the same; whole chunks, those past the view too (a chunk all
    explored round about draws nothing; the fog is one colour, so overlap order does not matter). gl.js `keepable` lets a
    changing picture be kept when it has `_keepOk` (only the fog: its version is in the key).
  - `kres` (gl.js drawRec): a kept quad (`R.keep` replays now carry `src`) remembers its atlas place and corners once its
    normal map is settled; later frames check the place is still valid and read them back instead of `atlasFor`,
    `withNormal` and the corner sums.
  Parts (software, 32 frames each): `shr` HUD -1.96 ms; `kres` small (gRes -0.14, the rest noise); `shr`, `kres` and
  `amk` (below) together: HUD -1.40. `ab --moments 4` (shr, kres): 7 to 123 px beyond the noise (flames, edge pixels).
  Tried and dropped: `amk`, the ground's leftovers (aftermath.js) kept in blocks of 384 px: two wrecks overlapping across a
  block's edge came out in the other order (a whole wreck on top of the other: 8,240 px), and no gain (ground +1.2 ms, noisy).
- **Taylor's Compare builds, round 7 (2026-12-17 03:11, same setup; every window 3486x2127, WebGL 3486x2127, render scale 2,
  light held; no errors; the fixed benchmark).** Drawing ms at 15% / 25% / 35%: round 6 9.34 / 10.27 / 11.36, round 7 8.77 / 9.69
  / 10.62, no `shr` 9.18 / 10.40 / 11.35, no `kres` 8.93 / 9.47 / 10.83. HUD (bars): 0.86 / 1.01 / 1.18 to 0.38 / 0.41 / 0.44
  with `shr`. At 25%: 70.6 to 74.9 fps (no `kres` 76.8), over 16.7 ms 6.4% to 4.7% (3.2%); at 35%: 64.7 to 64.1 fps (9.4%
  over, the run's spread 62.6 to 65.5). So `shr` gives the gain (-0.6 to -0.75 ms of drawing at 25% and 35%); `kres` none
  (gRes 0.92 with it, 0.88 without: reading the place back costs as much as finding it). Heap 170 to 540 MB, no growth;
  allocation 65 to 73 MB/s. `kres` turned off by default (Taylor's pick; code kept), `shr` stays.
- **Round 8 (2026-12-17, after Taylor's round 7 run; `kres` off by default, Taylor's pick).** Probes at z 1.60 (software): of
  ~11,200 quads a frame, ~1,550 were the fog (one per 32 px chunk, all of them kept), and the hand-over wrote 36 floats a quad.
  - `shrm` (ui.js `shroudKept`): along each row of a block, chunks with the same plane (equal `hillFit` Lx, Ly, F0: set() gives
    the same transform, no overlap between them) are one quad of the fog picture over their joined rectangle: the same mapping,
    so the same pixels; a chunk explored all round ends a run. And each block's key is its own explored cells, a cell's margin
    round it (count and a hash of the explored cells), not the whole map's `shroudCanvas._ver`: a cell explored anywhere had
    made every block record again, most frames in a big battle (found when the first try of `shrm` read slower in software).
    11,188 to 10,319 quads.
  - `inst` (gl.js `drawQuadsI`, program `P2i`, `useP2`): each quad one instance of 17 floats (corners, picture corners, depth,
    alpha, colour), the corner picked by a static attribute `aK`, indices 0 1 2, 1 3 2 (the same triangles); runs as before,
    each drawn with `drawElementsInstanced` after pointing the instance attributes at its first quad (or the base-instance
    extension where there is one: not in SwiftShader); divisors put back to 0 after.
  Parts (software, 32 frames each): `shrm` -1.8 ms drawing (gRes -0.39, gFill -0.21); `shrm` and `inst` together -0.56 (gFill
  +0.24: `inst` no better in software, where instancing is emulated). `ab --moments 4`: `shrm,inst` 34 to 59 px beyond the
  noise, `shrm` alone 21 to 103 (a flame; 8 px of fog edge at one spot).
- **Taylor's Compare builds, round 8 (2026-12-17 04:19, same setup; every window 3486x2127, WebGL 3486x2127, render scale 2,
  light held; no errors).** Drawing ms at 15% / 25% / 35%: round 7 8.66 / 9.47 / 10.41, round 8 8.56 / 9.43 / 10.37, no `shrm`
  8.70 / 9.52 / 10.50, no `inst` 8.55 / 9.28 / 10.26: all within a run's spread. Hand-over at 25%: `shrm` gRes 0.90 to 0.78
  (35%: 1.04 to 0.90), gpu 2.17 to 2.00; `inst` gFill 0.67 to 0.58 but draw calls 0.21 to 0.29 (35%: fill -0.07, calls +0.11:
  pointing the instance attributes at each run costs what the smaller fill saves; the base-instance extension is not there).
  fps at 25%: 73.8 (round 7), 75.9, 75.5, 77.8, run spread up to 9 fps. So `shrm` about -0.1 to -0.15 ms, `inst` none.
  `inst` turned off by default (Taylor's pick; code kept), `shrm` stays.
## PC HUD, version 2 (2026-12-17, owner's items 7 and 8)

Computers only (ui.js `HUD2` = `FIX_UI`; `?hud=old` brings back the HUD as it was). Body class `hud2`; styles at the end of
`style.css` ("PC HUD, version 2"), with selectors that outrank lookfx.js's steel sidebar.
- **Sidebar:** full height (the top strip is hidden, `--ts: 0`); width `clamp(288px, 28vh, 420px)` and a HUD unit `--hu`
  (1 px at 1080p, 1.33 at 1440p, capped at 1.4) that scales type and controls. Top down: credits and clock (`.sh-cred`),
  Menu (was Options) and Objectives, the General Rank plate (`#genBtn` moved here: stars, RANK n · xp/next XP, points badge,
  an XP bar `--xp`), the diamond radar at full width, Repair/Sell, the tabs, two-column cards (`--tab-row` from the width),
  then Auto Dispatch on its own row with Ally/Give/Return under it (icon and word side by side, ellipsis instead of overflow).
- **Faction styles:** variables `--f-*` on `#sidebar[data-faction]`, `#cmdStrip[data-faction]`, `#objPop` and `#csTip`.
  Allies brushed steel, navy, lit blue; Soviets heavy steel, charcoal, red; Rebels weathered metal, sand edges, teal.
  `#sidebar`'s data-faction now comes from the side shown (`G.teams[G.me].faction`), not the menu's pick.
- **Objectives** (`objOpen`/`objFill`): the win rule (world.js `checkWin`: production buildings and Mobile Construction Yards)
  and each side's state: yours and allies' production count, enemies only "Base located" / "Not scouted" / "Defeated".
- **Command strip** (`#cmdStrip`, `updateCmdStrip`; the old `#selbar` stays hidden): along the foot of the battlefield
  (`--gw` wide). Portrait, name, rank or cargo, health; then the types in the selection with counts and health (click: only
  those; right-click or Shift+click: drop them), or a structure's production (or research, construction, "Nothing in
  production"), or one unit's range/damage/armour; then the commands. Units always show Attack, Guard, Attack ground, Stop,
  Repair, Release (greyed when they do not apply), context ones (deploy, unload, unload at, exit) and the four stances with the
  current one lit (dashed: part of a mixed selection). Structures: Rally, No rally, Primary, Research, Tunnel, Deploy.
  Tooltips (`#csTip`) give the name and key. No close button: it follows the selection.
- **Round 2 (2026-12-17, owner):** the strip in three zones (`.cs-left` selection and types, `.cs-cmds` the orders in the
  middle: Attack, Guard, Attack ground, Stop large, Repair and Release smaller; `.cs-right` the stance group and specials;
  columns 1.3fr / auto / 0.7fr). Types that do not fit fold into a `+N` tile (click: only those). Multi-selections count their
  veterans; one unit shows `VET.names`. Disabled buttons are hatched and grey; the active one lit with an underline.
  Radar offline (HUD2): a dark glass with a faint grid and the map's dashed rim in the faction colour (nothing from the map),
  and `.rd-off` saying why and how to restore it (Rebels: a Radar Truck from the Vehicle Works; others: a Radar Dome, or more
  power when the dome is starved). Faction metal: Allies rounded brushed plates and thin icon lines; Soviets square riveted
  heavy plates, thick lines, red pressed with a hazard stripe; Rebels cut corners, sand edges, teal. Width checked against a
  narrower sidebar (`clamp(256px, 24vh, 360px)`): +2% battlefield, but at 1080p credits touch the clock, the rank line and the
  Vehicles tab clip and cards shrink to 105x80, so the width stays. Review captures: `tools/sim/pc-hud-review.js` (modes
  shots, radar, width, clips, cost).
- **Round 3 (2026-12-17, owner):**
  - **Kills:** already recorded by the simulation (world.js `kill`: the attacker's `kills` and `killWorth`, the cost of what it
    destroyed, which drives `promote`). Splash (`blast`), projectiles (`p.from`), fire (`burnBy`, credited while the burner lives)
    and garrisoned crews pass their attacker; deaths with no attacker (falls, wipes, selling) credit no one. Plain fields on the
    unit, so saves, snapshots (netcore copies every field but `SKIP`), replays and cargo (`kills`/`kw`) carry them. Nothing
    changed in the simulation.
  - **Unit card** (`unitCard`): portrait (the production cameo, `tabCameoURL`, framed 1.25:1), name, rank insignia (`insignia`:
    one to three gold chevrons for Veteran I-III, a star over two for Elite; original SVG), health; KILLS, progress to the next
    rank (`killWorth` against `VET.at[r] * cost`; a squad's shared `kw`), DMG (rank bonus in; ×burst), RANGE (`wRange`, cells),
    ARMOR; tags for research done for its type (UPGRADES with `fx` and `units`), cargo, garrisoned, burning, prone, radar,
    deployable, needs repair. Tooltips give the base values and how each is worked out.
  - **Structure card** (`bldCard`): production with its queue as thumbnails (grouped), ON HOLD, research in the building
    (`labIn`), construction, idle; tags Primary, Rally set, Low power, power supplied, Selling.
  - **Large selections:** the `+N` tile opens `#csTypes`, every type with count, veterans and health (click: only those;
    right-click or Shift+click: drop). The strip refreshes at most 10 times a second while the selection is unchanged.
  - **Radar:** scanlines and sweep halved (HUD2); attack pings are the battle audio alerts' (`drawAlertPings`,
    alerts.js; round 3's own `radarAlerts` was dropped at the merge so there is one implementation). `__ps.radarNow()` for tests.
  - **Faction materials:** Allies brushed aluminium plates on navy with tick scales; Soviets charcoal with rivet rows, a
    hazard band, amber readouts, heavy red edge; Rebels olive and sand with scratches, sand edging and teal corner brackets.
  - **Map edge:** `?edge=dark|clamp|both` is a comparison only (default unchanged): dark haze; the wide view's camera middle
    kept up to 42% of the view inside the map.
  - **HUD cost:** `__ps.hudCost` (script time of the sidebar and strip each HUD tick, and the radar), read by
    `pc-hud-review.js cost`. Input checks: `pc-hud-review.js input`.
- **Screenshots:** `node tools/sim/pc-hud-shots.js <repo> <out> [sizes] [factions] [query]` (served over http, WebGL on, fog
  lifted): army, structure and Objectives per size and faction, with sizes and overflowing buttons printed.
- **Round 4 (2026-12-17, owner's "1989 Cold War military command interface", PRIVATE: diagnostics build or `?hud=r4`;
  `?hud=r3` for round 3; phase 1 is the Soviets, the Allies and Rebels keep round 3's look until phase 2):**
  - **Switch:** ui.js `HUD4` (HUD2, and `RH_BUILD.diag` or `?hud=r4`, not `?hud=r3`) adds `body.hud4`; style.css's round 4
    block is scoped `body.hud4 ... [data-faction="soviets"]`. A public build never gets it unless asked for.
  - **Authored artwork:** `tools/bake-hud.js <repo> [--check]` draws each faction's materials (tileable steel, plate, worn
    paint with chips), nine-slice frames (the crimson rim with bolts, bolted panels for the radar and the production grid,
    strip bays, wells, display glass, card frames, buttons in normal/hover/down/on/off), lamps (off, red, amber) and the
    insignia (a faceted star on a riveted brass roundel, hammer and sickle; original) into `hud/<faction>/*.webp` at 2x.
    style.css draws them with `border-image` whose width is not the layout border's, so frames sit over the padding and no
    panel grew: the battlefield keeps 79% of the screen with a selection, 84% without (as round 3).
  - **Lettering:** Barlow Condensed (headings, buttons, numbers with tabular figures) and Barlow Semi Condensed (text), SIL
    OFL, hosted in `fonts/` (`@font-face` 'RH Barlow Cond' / 'RH Barlow Semi'). The rest of the game still uses Google Fonts.
  - **Portraits:** `portraits/` with `manifest.json` (`<faction>/<type>`, an optional `-strip` crop, `any/<type>`); ui.js
    `Portraits`/`pcPic` use one when listed, else the production picture. Used by the production cards, the strip's portrait,
    type tiles, queue and type list. Spec and naming: `portraits/README.md`; roster: `portraits/STATUS.md`
    (`tools/portrait-status.js`). The 27 present are temporary crops of the owner's concept images (`src: concept-crop`).
  - **Crew rank titles** (`RANK_TITLES`, `rankTitle`): presentation only, the five VET levels named per faction and per
    service (infantry, vehicle crew by its commander, aircraft pilot). Allies: Private, Corporal, Sergeant, Staff Sergeant,
    Master Sergeant (crews from Corporal to Master Sergeant; pilots Second Lieutenant to Lieutenant Colonel). Soviets:
    Private, Lance Corporal, Junior Sergeant, Sergeant, Senior Sergeant (crews Junior Sergeant to Warrant Officer; pilots
    Lieutenant to Lieutenant Colonel). Rebels (4.1, Taylor: grounded paramilitary ranks): Fighter, Senior Fighter, Team
    Leader, Squad Leader, Veteran Commander (crews Driver, Gunner, Crew Leader, Section Leader, Veteran Commander; pilots
    Pilot to Veteran Commander). The tooltip keeps the Veteran name; thresholds, bonuses and kill credit unchanged. General
    Rank is separate.
  - **Right-click above the strip (round 3's open item):** traced with `pc-hud-review.js rclick` (what the press lands on,
    the units' orders over the next seconds): the press reaches the battlefield canvas 4, 12 and 30 px above the strip and
    all 24 units move, at 2560x1440 100% and 150% and at 1440p 150% (1707x960 CSS). Round 3's failure was the test reading
    too soon: an order is carried out on the next game tick, 0.8-1.6 s in a headless browser at those sizes.
  - **Sizes:** `pc-hud-review.js` sizes are CSS pixels with a scale: 1440p at 150% is `1707x960@1.5`; `2560x1440@1.5` is a
    4K screen at 150% (round 3 called it "1440p at 150%").
- **Round 4.1 (2026-12-17, Soviets only, before phase 2; Taylor approved round 4's direction and asked for deeper construction):**
  - **Construction (bake-hud.js):** a shared machined `chamfer` (a bright facet top and left, a dark one bottom and right) and a
    hex `bolt` on a washer. The rim: scuffs along the outer edge, a stepped inner lip, a steel gusset and bolt in each corner and a
    rivet half way along each side (repeated every 112 CSS px with `round`). Paint wear restrained (`wear` 0.745, was 0.69).
    New `plate` (each sidebar row, head, Repair/Sell, tabs, Auto Dispatch, arrows, drawn 4 px outside it with
    `border-image-outset` on a darker chassis; the sidebar's gap 6 to 9 `--hu` makes room), `radar` (a heavy bezel, two steps
    down, graduation ticks, bolted corners, 14 px wide, 3 px outside), `port` (the strip portrait's riveted bezel). Keys:
    a recessed seat lit along its lower edge, a chamfered cap with a specular top line and a dark lip (slice 14, 7 px); pushed,
    the cap sits lower. `paint.webp` and `well.webp` went (unused).
  - **Radar:** glass over the screen (`.sb-radar::after`: a faint reflection from the upper left, a darker rim; under the offline
    notice, clicks pass through). Offline: a faint 8 x 8 tactical grid with centre lines (`.sb-radar.off::before`) and the
    warning on its own dark plate with a red lamp; the advice in lighter ivory.
  - **Strip:** the portrait inside a riveted bezel (padding, so the picture no longer covers the frame; 16:10, the portraits'
    shape); an ORDERS label plate on the orders' bay like STANCE's; stances each carry a lamp (dark, red when chosen, amber
    when only some of the selection hold it) and the chosen one glows; icons ivory with a cut shadow; secondary lettering
    lighter. Wide screens: the keys widen with the screen (`width` in vw, shrinking back to round 4's minimum when a large
    group needs the room); one unit's or a structure's bay keeps 31% of the screen width with its record and numbers spaced
    out (gap up to 80 px) and the orders centred in the rest; a group's bay takes the free width. The strip's height is
    unchanged.
  - **Unavailable cards:** names #b9ad97 and prices #c99a58 (were #7a6f62 and #8a6a3a), the picture less dark.
  - **Insignia:** placeholder kept; the replacement spec is `hud/INSIGNIA.md` (1024 x 1024 transparent PNG, safe circle 860 px,
    runtime 256 x 256 WebP). A finished one goes in `art/insignia/<faction>.png`; `bake-hud.js` then uses it as `emblem.webp`.
  - **Portraits one at a time:** `tools/portraits.js <repo> add <picture> <faction>/<type>` (16:10 crop, 640 x 400 WebP, marked
    final with a version stamp `v` that ui.js appends to the address, STATUS.md rewritten); the manifest is fetched with
    `cache: 'no-cache'`. Publishing a new portrait is that file and `manifest.json`; no HUD rebuild.
  - **Identical comparisons:** `pc-hud-review.js same` sets the battle up once, saves it (slots 3 and 2) and loads the save in
    every variant with the game paused, the same camera numbers and selection, so the battlefield is pixel for pixel the same;
    combat runs 150 seeded steps from the saved start in each (the units' hash printed matches). Variants as
    `label=dir?query;...`, a dir overlaying this checkout (round 4 was compared from `git archive 0f196a7` of style.css, ui.js,
    hud/ and portraits/). `cost` takes the same `label=dir?query` form.
- **Phase 2 (2026-12-18, Allies and Rebels; Taylor approved 4.1; still private):**
  - **One recipe, three looks:** `bake-hud.js` has one `RECIPE(L, S)` and a `STYLES` entry per faction (steel, plate, rim metal
    or paint over wear, fasteners `hex` / `flush` / `rivet`, ticks, glass tint, key and lamp colours) and an emblem each. Soviets
    bake byte-identical to 4.1 (`--check`). Allies: dark navy steel, brushed aluminium rims, flush screws, cool white lettering,
    blue keys and lamps, a compass-star emblem. Rebels: weathered olive paint over sand wear, rivets, khaki keys, teal lamps and
    selection, a stencil spearhead emblem on a brass-rimmed disc. Files: `hud/<faction>/` (18 each).
  - **CSS:** the round 4 block is one rule set on `[data-faction]`: pictures through `--h4-<name>` and colours through
    `--s4-*` / `--h4-*` variables, set per faction. Every control sits in the same place for every faction. Amber (credits,
    prices) and the red offline warning are shared. Rebels keep no fake controls, and the radar still needs power and a Radar Truck.
  - **Checks:** 5 sizes x 2 factions, round 3 against Phase 2 (`same` mode): nothing clipped, no errors. The combat hash compare
    is not valid for Rebels: two identical variants already differ (something in a Rebel battle is not seeded; not the HUD).
  - **Portraits:** `portraits/AUDIT.md` (all 97, the current picture against the real unit, 13 concept crops wrong:
    the Heavy Tank's one barrel, the Mammoth that reads as a Heavy Tank, the V2's rack...), `tools/portrait-audit.js` (contact
    sheets: current, game model, studio render), and the studio-render proposal `portraits/STUDIO.md` with
    `tools/portrait-studio/` (reads the approved HD models from `claude/ra2` with `git show`, never merges).
  - **Single-file build:** `build-single-file.py` puts the HUD pictures (`hud/<faction>/*.webp`, about 110 KB) in the page as data
    URLs, so an artifact needs no `hud/` files (the diagnostics artifact was at its 512-file limit; its `hud/soviets/` files went).
- **Phase 2.1 (2026-12-18; Taylor approved the Phase 2 layout and the studio approach; private, local):**
  - **Sources:** `portraits/MODELS.md`, every approved model with its branch and revision (read-only `git show`; the Allied Light
    Tank is approved, Revision 2, integration `56d79e9`).
  - **Studio revision 2** (`tools/portrait-studio/studio.py`, `studio.sh <repo> <out> <faction/type>...`): lower camera (14° vehicles,
    22° buildings), a stronger warm key, a cool rim and a weaker back kicker for metal edges, a soft top light for a soft contact
    shadow, a faint studio dome for reflections, the subject framed larger (78% x 68%, a few thin parts such as aerials left out of
    the fit), local contrast and a light sharpen, a restrained atmospheric backdrop (haze behind the subject, floor gradient,
    grain). Also renders the normal game's `.blend` models (team colours remapped to the faction, materials given tonal noise and
    rounded-edge shading). Writes the 1600 x 1000 PNG and the 640 x 400 WebP. About 6 minutes a vehicle at 48 samples on 4 cores.
  - **Command Carrier:** a separate design proof, the approved BTR chassis with its gun mount off and an unarmed radio cabin,
    stowed mast, folded dish, whip aerials, generator and cable reels (`studio.py soviets/ccar`). Not a model of record.
  - **Wrong crops removed:** the 13 concept crops showing the wrong vehicle are gone from `portraits/`; the game's picture shows.
  - **Defences:** the HUD 4 portrait fallback (`tabCameoURL(..., head)`, only from `pcPic`) draws the weapon head on the base
    (Gun Turret, AA Gun, Flame Tower), projected as `renderVox` does. The battlefield and the ordinary build pictures are unchanged.
  - **HUD materials:** Allies' rims, fasteners and ticks brighter blue steel; Rebels greener olive worn to sand, brass rivets and
    ticks, the jackal insignia (a stencilled head in profile), stripes on the Auto Dispatch plate; the chosen tab lit for every
    faction (outer glow, a lit bar under the name, glowing lettering). Soviets' pictures unchanged (byte-identical).
  - **Infantry:** all 20 reserved for illustrated portraits; the brief, faction kit and file names are `portraits/INFANTRY.md`.
  - **Review fixture:** the "120 units" group is 120 for every faction now (72 infantry, 48 vehicles over the available types; the
    Rebels had 88). The log prints each portrait box's size (card, strip, tile) for proofs at true size.
- **Phase 2.2 (2026-12-18; the Phase 2.1 layout accepted as the working layout; private, local):**
  - **Kept as rendered in 2.1:** Heavy Tank, Mammoth, Medium Tank, APC, tracked Soviet Ore Truck.
  - **Studio:** `trim` in a subject frames the body: the highest slices of the subject narrower than 12% of its widest (whip
    antennas, masts) are left out of the fit, so they no longer set the size (the Ranger is larger now); `--draft` (env `DRAFT`)
    renders 800 x 500 at 16 samples for quick looks; new subjects: Light Tank (Revision 2), the Allied Ore Truck, the BTR.
  - **Portrait models** (`tools/portrait-studio/models/`, offline only; the battlefield keeps its own models):
    `skirm_hd.py`, the Rebel Skirmisher detailed to the HD standard on the shared `rh_vehicle.py` (the voxel model's proportions at
    4 design units a voxel: tyres with tread, steel wheels, hubs and nuts, a framed two-pane windscreen, body panels and fenders, a
    barred grille, headlights in bezels, a welded bumper, the bed with stowage, the shielded machine gun with its receiver,
    perforated jacket, ammunition and grips; the jackal stencilled on the doors); `ccar.py`, the Command Carrier design proof,
    Revision 2 (a raised command compartment on the BTR, a folding dish on a hinged arm with its empty travel cradle, four whips
    and a telescopic mast, radio sets, tuners and cables, stowage bins, a tarpaulin and jerry cans, red bands and red stars; no
    weapon; Revision 1 stays as `soviets/ccar1`); `buildings.py`, a weathered finish for the normal game's structure models (grime
    in recesses, rain streaks, worn edges, ground dust, rust, cracked and stained concrete, corrugated sheet, soot on the cooling
    tower) and extra detail with the faction's markings: the Power Plant (a Soviet star on the hall's end wall, red bands, a steam
    main on brackets, cabinets with a hazard sign, trench covers, safety lines, drums, a cable reel, a caged ladder up the tower,
    an aviation light, lamps), the Vehicle Works (a workshop sign with the jackal, patched panels, a teal stripe, lamps, gas
    bottles, jerry cans, crates, sandbags, an engine on a stand under a chain hoist). Decals are seen but never occlude (no false
    ambient-occlusion shadow), and sit where a ray meets the surface.
  - **Plan:** `node tools/portrait-plan.js <repo>` writes `portraits/PLAN.md`: every roster entry's source class (approved HD,
    needs detailing, new model, awaiting approval, infantry), priority (1 start menus, 2 mid tier, 3 tech and naval), studio
    state, and the completion counts.
- **Phase 2.3 (2026-12-18; private, local; no simulation, gameplay, mobile or battlefield change):**
  - **Imported** (`node tools/portraits.js <repo> add`, marked final): Heavy Tank, Mammoth, Medium Tank, APC, tracked Soviet Ore
    Truck (Phase 2.1 renders); Ranger (enlarged), Light Tank Revision 2, Allied Ore Truck, BTR, Command Carrier Revision 2 (Phase
    2.2). They replace the temporary crops of the Medium Tank, the Allied Ore Truck and the BTR (11 temporary crops remain).
  - **Corrections:** the Skirmisher (`skirm_hd.py`): a lower cab (roof 31.6, was 34) set back on a longer hood, the windscreen raked
    back 4.2 units with framed panes and the wipers on the rake, and the gun on a taller pedestal (5 units higher, gusset plates, a
    yoke) so it and its shield show over the cab; posed turned to the rear quarter (`tface` -2.0) so the receiver, feed and barrel
    read in profile. The Power Plant (`buildings.open_tower`): the game's tower is a stack of solid discs, so its top read as a
    capped cylinder; in the portrait only, the rings' caps above z 28 are cut away, a concrete throat lines the inside down to a dark
    floor and a concrete rim sits on the lip (the aviation light moved onto it). The game's model is unchanged.
  - **Insignia** (owner: the jackal is temporary and must not become part of any vehicle, structure or portrait; no replacement to
    be designed): removed from the Skirmisher's doors and the Vehicle Works sign (the sign is a bare olive plate with its teal
    border). Both are now insignia slots (`models/insignia.py`): a picture in `tools/portrait-studio/insignia/` (`<faction>-<slot>.png`,
    else `<faction>.png`; slots `door` and `sign`; or another folder with `RH_INSIGNIA`) is painted on as a decal; with none the
    slot stays bare. The HUD's emblem is separate and already replaceable on its own: `art/insignia/<faction>.png` (hud/INSIGNIA.md),
    baked by `tools/bake-hud.js` into `hud/<faction>/emblem.webp`; the portraits never read it.
  - **Next batch, the standard vehicle menus** (14 new portrait models, `models/<unit>_hd.py`, on the shared kit `models/kit.py`:
    faction materials as the approved HD vehicles, tracks and running gear, tyres and wheels, hatches, periscopes, lamps, jerry cans,
    aerials, grilles, raked panes, lofted bodies, rotors, camouflage paint, ray-cast markings): Soviets Mobile SAM (`msam_hd`),
    V2 Rocket Launcher (`v2rl_hd`: one large rocket on an erector, partly raised), Mobile Outpost and Hind (`hind_hd`: camouflage of
    the dark armour and red, hovering); Allies Tank Destroyer (`tdest_hd`: a fixed casemate gun), Artillery (`arty_hd`), Mobile
    Outpost, Attack Helicopter (`heli_hd`, Longbow dome); Rebels Scrapjaw (`scrapjaw_hd`: tracked, scrap skirts), Mortar Truck
    (`mortar_hd`), Radar Truck (`rtruck_hd`, from radartruck.py's design), Sentinel (`sentinel_hd`), Ore Truck (`rbharv_hd`) and
    Mobile Outpost (`fob_hd.py`, one design for all three factions, the faction from `RH_FACTION`). Each follows its game model's
    design comment in models.js; nothing in the game changes. Studio: `pitch` in a subject raises the gun layer (radians), the
    model gets the faction in `RH_FACTION`; helicopters are framed on the body (`fitz`) with the rotor running out of the picture.
  - **Interface scale** (PC HUD round 4 only, `?hud=r4` or the diagnostics build; ui.js `hudScale`, Options → "Interface scale",
    saved as `rh-hud-scale`): Auto, 100%, 125%, 150%. **Option C since Phase 2.8** (owner): `--hk` multiplies the whole HUD size
    (style.css `body.hud4.hud2`: `--hu` = clamp(0.86 px, 0.0926vh, 1.4 px) x `--hk`, `--sbw` = clamp(262 px, 28vh, 420 px) x `--hk`),
    so 125% and 150% are larger on every screen. Above 100% the sidebar is held to 22% of the window's width (ui.js `SB_MAX`): the
    factor stops growing there, never below 100%. The base size follows the window height in CSS pixels, so Windows display scaling
    and browser zoom are honoured; Auto is 100% except on a native 4K screen at 100% display scaling, where it is 125% (owner's
    defaults: 1080p 100%, 1440p 100%, 4K 125%). Recalculated on every resize (fullscreen, moving screens, zoom). The battlefield's zoom
    and drawing scale never move with it. **Phase 2.12:** a second limit, `SB_TALL` (1.2): the factor also stops where the production
    grid would show fewer than three complete rows of cards (under a group heading, with the support powers row up); so native 1080p and
    1440p (and 4K at Windows 150%, 2560x1440 CSS) give 120% for both 125% and 150%, 4K at Windows 125% 137% for 150%, native 4K the full
    150%, and a 720-pixel window (1080p at Windows 150%) 100% (see "Phase 2.12" below). Phones and the older HUDs are not touched. (Before Phase 2.8 `--hk` multiplied only the
    caps, so 1080p and 1440p never changed: "Interface scale (finding...)" under Phase 2.7.)
    - **Effective scale shown (Phase 2.13, owner: "Show the effective interface scale when the requested setting is limited by
      screen dimensions"):** where `SB_MAX` or `SB_TALL` holds the factor below the setting, the Options button reads
      "Interface scale: 150% · 120% effective" (Auto: "Interface scale: Auto 125% · 120% effective"), and its tooltip says it in full:
      "150% requested, 120% effective: limited by this window's height" (or width). The owner's example wording, "150% requested ·
      120% effective", took the button to two lines (332 CSS px wide at every screen size), so the shorter form keeps it on one
      line like the other Options buttons. Otherwise it reads as before ("Interface scale: 150%", "125% (recommended for 4K)",
      "Auto (100%)"). Percentages are rounded; both are shown only when the rounded numbers differ (4K at Windows 125%, 150%: "137%
      effective"). Only the button's text and tooltip change: no layout, no factor, no portrait or radar change. It follows the window live: `hudScaleApply` (every resize, a change of the
      setting) writes it, and a change of device pixel ratio alone is watched with a `(resolution: Ndppx)` media query, re-armed
      for the new ratio each time (`hudScaleDprWatch`; headless Chromium fires no change event for an emulated DPR change, so the
      test dispatches it on the game's own query). Phones and HUD3 (`?hud=r3`) have no Interface scale: the button stays hidden.
      **`hudScaleInfo()`** (ui.js; also `window.hudScaleInfo` and `__ps.hudScaleInfo`; read-only, keep the name and shape for
      diag.js and the tests): `{ requested: 1.5 | 'auto', requestedK: the factor asked for (Auto resolved: 1 or 1.25), effective:
      the factor --hk carries (rounded to 0.001 as applied; 1 where HUD4 is off), limitedBy: 'width' | 'height' | null, hud4,
      css: { w, h }, dpr }`. It and `hudScaleK` read the one calculation, `hudScaleCalc`, so they cannot drift apart. Verified by
      `tools/sim/hud-scale-label.js` (Windows display scaling, DPR alone and the setting as three variables; factors and card sizes
      the same as the Phase 2.12 matrix).
- **Phase 2.4 (2026-12-18; private, local; no simulation, gameplay, balance or battlefield change):**
  - **Infantry:** the owner's 19 illustrated portraits (Red_Horizon_Infantry_19_R4: 6 Allies, 8 Soviets, 5 Rebels) imported with
    `tools/portraits.js`, unaltered (no repaint or tint); masters kept byte for byte in `art/portraits/infantry/` (47 MB), runtime
    640 x 400 WebP (19 files, 1.1 MB). `portraits.js add` takes `--crop cx,cy,zoom` (only `allies/hmg`: 1.25x so both faces clear the
    price tag), `--focus fx,fy` (the lead face) and `--master <dir>`. ui.js `Portraits.pos`/`pcImg`: boxes narrower than 16:10 (group
    tiles, queue thumbnails, about 1.15:1) slide their crop so the face sits at 42% across, left of the count badge. Cards (16:10)
    are unaffected. The Scout Marksman is off the portrait roster (`removed` in portraits/manifest.json; the plan and status
    scripts skip it): 96 entries. The unit itself is still in the game (removing it is a gameplay change, not made).
  - **Checked:** 1920x1080, 2560x1440 and 3840x2160 at interface 100/125/150%, three factions, three scenes (barracks queue, one
    soldier, mixed infantry): 81 captures, no clipped text, no errors. The setting only changes the 4K HUD: at 1080p and 1440p
    `--hu` is already capped by the screen height (0.0926vh), so 100/125/150 measure the same (cards 115x72 and 166x103).
  - **Capture timing (the Phase 2.3 "flat green ground, Allied buildings missing, floating lights"):** not a rendering
    regression. pc-hud-review waited only for the loading card, which had not yet appeared, and the buildings `setup()` adds
    load their sheets afterwards: the shots came at clock 0:00 with 36 ground tiles and 3 sprite sheets still loading. All in
    after about 30 s. `loaded()` now also waits for `SpriteSheets.pending`, `G.ground.missing`, the crags and the HUD's pictures,
    after `setup()` and before every shot, and names what is missing if it gives up (180 s; a warning, the shot is still taken).
    Open question: in mode `same` (a save continued and paused) two sprite sheets stayed queued for 180 s; unexplained, not seen in
    a live battle.
  - **Vehicle quality pass (proofs, not imported):** all 14 Phase 2.3 models reworked toward the HD benchmark (models/dkit.py: smooth
    lofts and parts for the helicopters; kit.py gained rod, bar, weld, plate, leaf_spring, mirror, tarp, insignia). The three Mobile
    Outposts are now three designs (fob_allies_hd, fob_soviets_hd, fob_rebels_hd; fob_hd.py unused). Sentinel: the portrait model was
    the old tracked design, but the Rebels' Sentinel has been a six-wheeled gun truck since 2026-12-12; both are rendered
    (`rebels/sentinel`, `rebels/sentinel_truck`) for the owner to choose.
  - **Structures (Priority 1, proofs):** both Ore Refineries, Tesla Coil, Flame Tower, AA Gun, Rocket Emplacement (`remp`)
    (models/bldg24.py, markings24.py). Tesla, Flame Tower and AA Gun run the game's generator scripts (tools/blender/*.py) into a
    temporary folder, read-only. These six are mirrored (`scale.y = -1`) to match the battlefield's view; the approved Power Plant
    and Vehicle Works proofs are the mirror image of the battlefield (owner to decide).
- **Phase 2.5 (2026-12-18; private, local; no simulation, gameplay, balance or battlefield change):**
  - **Imported (owner-approved):** 20 studio portraits: the corrections (rebels/skirm, soviets/power, rebels/factory), Allies tdest,
    arty, fob, refinery, aagun; Soviets msam, v2rl, fob, refinery, tesla; Rebels scrapjaw, mortar, rtruck, harv, fob, remp and the
    Sentinel gun truck (`rebels/sentinel`, from sentinel_truck_hd). The tracked Sentinel is archived
    (`art/portraits/archive/rebels-sentinel-tracked.png`; studio subject `rebels/sentinel_tracked`). Masters in
    `art/portraits/studio/`. The HUD has 49 final portraits; the only concept crops left are allies/heli and soviets/hind (proofs).
  - **Orientation:** every structure portrait now faces as on the battlefield (the game's view is Blender's mirror image:
    `scale.y = -1`). The Power Plant and Vehicle Works were re-rendered from their original scenes that way; details that sat on the
    faces now visible were rebuilt there (models/bldg25a.py), the designs unchanged.
  - **Infantry tiles:** `-tile` keys in `portraits.js add` (`<faction>/<type>-tile`, 320 x 274, from the master with a per-soldier
    crop) feed group tiles, queue thumbnails and type rows (`pcImg(..., 'tile')`); cards keep the 16:10 portrait. Masters untouched;
    no repaint or tint. A contrast enhancement was only compared (A/B sheet for the owner), not applied.
  - **Blank group tile (Phase 2.4 Allied mixed selection):** the selection panel rebuilt `.cs-mid` on every health or progress change,
    so new imgs were blank until decoded; ui.js now keeps the decoded imgs across the rebuild.
  - **Radar static:** intentional. lookfx.js `lookRadar` plays a 1.1 s static burst when the radar comes online; review captures
    caught it because `setup()` adds the radar dome during loading. `loaded()` in pc-hud-review now waits for it.
  - **Sniper:** at the time an upgrade unit (Tech Center research "Sniper program" at the Barracks); since Phase 2.6 a General Rank
    choice (see "Sniper (Allies) and Flamethrower"). Verified: hidden, researching, available, queued, MAX,
    portrait in the card and group tile.
  - **Proofs for review (not imported):** allies/heli, soviets/hind (refined, models/heli_hd.py, hind_hd.py), soviets/ftur (recessed lit
    doorways, fuel tanks, soot), Allies power, barracks, factory, turret, pillbox (models/bldg25a.py), Soviets barracks, factory, sam,
    Rebels barracks, refinery (models/bldg25b.py) and the Tesla Tank (models/ttank_hd.py).
  - **Checked:** 1080p, 1440p, 4K x 100/125/150, three factions, seven scenes: 189 captures, 0 blank portraits, 0 wrong faction,
    0 clipped, all queue pictures present. Plan: 51% final, 66% with the proofs (`portraits/PLAN.md`).
- **Phase 2.6 (2026-12-19; private, local):**
  - **Sniper as a General Rank choice** (owner; both modes, the server must match): see "Sniper (Allies) and Flamethrower".
  - **Contrast B** on the 19 infantry cards and tiles (`portraits.js --grade c12`: x1.12 contrast about the mean luminance, clarity
    0.15 x (picture - blur of 1.5% of the width)); masters untouched; the manifest notes `grade`.
  - **Blank tiles:** pictures complete but not decoded were painted as nothing for a frame or more (seconds at software-GL frame rates).
    ui.js `Portraits.warmUp(fac)` fetches and decodes a faction's portraits once, when first shown; HUD imgs say `decoding="sync"`.
    Checked by a pixel test of every on-screen portrait (1962 in the matrix, 0 blank) and a stress run (cold start, rapid selection,
    queues, faction changes).
  - **Imported:** the 13 Phase 2.5 proofs and the Pillbox with its roof pass. 63/96 final.
  - **Proofs (models/bldg26a.py, bldg26b.py, bldg26c.py, sandstorm_hd.py, comanche_hd.py, jet_hd.py, mig_hd.py):** Allied and Soviet
    Radar Dome, Service Depot, Helicopter Base, Airfield, Advanced Power Plant; Rebel Operations Compound, Service Depot, Trade Depot,
    Tunnel Network, Sandstorm Launcher; Comanche, Strike Jet, MiG.
  - **Checked:** 1080p/1440p/4K x 100/125/150, three factions, seven scenes: 189 captures, 0 blank, 0 wrong faction, 0 clipped.
- **Phase 2.7 (2026-12-19; private, local):**
  - **Imported:** 16 of the 18 Phase 2.6 proofs (owner); the MiG and the Rebel Operations Compound went back for Revision 2. 79/96 final.
  - **Proofs for the owner (17, not imported):** MiG and Operations Compound Revision 2; Allied and Soviet Tech Center, Supply Drop
    Pad, Signals Bureau, Rocket Battery, Naval Yard, Submarine Pen; Destroyer, Gunboat, Allied Transport, Submarine, Soviet Transport;
    the three MCVs (Gate 3 comparison sheet). With them every roster entry has a final or a proof. Models: portraits/MODELS.md.
  - **Allied Ore Truck:** the imported portrait is the HD truck (harv_hd); a proof of the normal battlefield truck (harvbf_hd,
    studio key `allies/harvbf`) was made for the owner's choice at card sizes. Nothing changes until the owner picks.
  - **Sniper validation:** `tools/sim/sniper-general.js` (single player and online parity through `NetCore.applyCommand`, AI order,
    five-unit limit with queued units, old-save migration, no research references). **Release note:** the Sniper change is in the
    simulation, so `VERSION` and the game server must be released together (the server matches phones on `VERSION`).
  - **Interface scale (finding, nothing changed):** style.css `body.hud4.hud2` multiplies only the caps of `--hu` and `--sbw` by
    `--hk`, so at 1080p and 1440p (height-based size below the cap) 100/125/150% look the same; only a 4K screen responds. Option B
    (the whole clamp times `--hk`) was captured for the owner: 1080p sidebar 302/378/454 px, 4K unchanged at 100 and 125%.
  - **Memory:** the warmed portraits of one faction decode to about 21 (Rebels) to 32 MB (Soviets) of bitmaps; JS heap within noise
    of a run with the manifest blocked. Portrait files 3.5 MB in all (98 WebPs).
- **Phase 2.8 (2026-12-19/20; private, local):**
  - **Roster complete: 96/96 final** (0 temporary crops, 0 fallbacks, 0 missing): the 17 Phase 2.7 proofs imported, the Operations
    Compound (doorway glow ~35% dimmer, amber), Signals Bureau (whips 1.3x, steel grey) and Submarine (cool rim light, waterline)
    after the owner's refinements (portraits/MODELS.md). All three MCVs approved (Gate 3).
  - **Allied Ore Truck:** the HD truck stays (owner). The battlefield-design version is archived
    (`art/portraits/archive/allies-harv-battlefield-design.png`). **Known mismatch, for a future battlefield graphics pass:** the
    battlefield's own Allied Ore Truck (models.js `harvModel`: four wheels, domed bin) differs from the portrait (harv_hd: six wheels,
    front rollers, open hopper). Not changed in this phase.
  - **Interface scale Option C** (see "Interface scale" under the PC HUD round 4 notes): measured sidebar 302/378/422 px at 1080p
    100/125/150% (150% held at 22% = factor 1.397), 403/504/563 at 1440p, 420/525/630 at 4K. The command keys keep their widths
    (4.8/3.4/4.1vw) and grow only where a scaled label needs it, so the selection bay keeps its tiles at 150%. Production cards that
    overflow scroll (wheel and the sidebar's arrows; checked to the last card of every tab).
  - **Memory:** ui.js `Portraits.keepOnly`: a new battle lets go of other factions' warmed portraits and warms its own at once.
    Measured (headless, software GL): one faction decoded 23 (Rebels) to 40 MB (Soviets), never more than one faction after six
    faction changes and six restarts; JS heap flat at about 78 MB over the restarts. Warm decode 0.7-0.9 s, asynchronous; first-battle
    transfer 1.5-3.1 MB. HUD cost: selection change and tab switch no slower with portraits than with the manifest blocked.
  - **Sniper:** unchanged (validated in Phase 2.7: `tools/sim/sniper-general.js` PASS). **Release requirement:** `VERSION` and the game
    server go out together, because the server matches phones on `VERSION` and the Sniper's unlock is in the simulation.
  - **Tests:** generals.js reads the Tunnel Network's deleted `transit` list safely; it then reaches 99 ok, and a later check ("the
    route's own recharge is shared") fails and a further step throws: Tunnel Network tests out of date with world.js, not from this
    phase's changes (no simulation change here). Left for a separate fix.
- **Phase 2.9 (2026-12-20; release candidate preparation, private, local, nothing released):**
  - **Tunnel Network tests.** generals.js stopped at 99 checks after release 2026.12.12.5 (commit 727bd5eb turned the linked pair
    of Route Posts into one shared network per side; design: "Tunnel Network" above). The design has no shared recharge, no
    pair and no `transit` list: the tests were out of date, the simulation was not broken (rebel-expansion.js `tunnel` passed all
    along). generals.js now checks the network (the power's militia take no place, Tunnel again at once is refused, a trip waits
    out `ROUTE.travel` and comes out once, the Forward Exit is one more tunnel, a queue at a lost Forward Exit goes back underground
    with none lost and comes out at another tunnel) and counts the Rebel rank-3 nodes from `GEN_TREE` (Hardened Fighters was added in
    12.12.5): 136 passed, 0 failed. New `tools/sim/tunnel-network.js` (35 checks): entry, trip and exit; recharge; three Rebel sides
    with a network each; destroyed entrances and destinations, units underground when the last tunnel falls; invalid destinations;
    ownership and capture; save and load mid-trip against the same battle unsaved; determinism (two runs hash alike) and the snapshot
    `rt` going only to the owner.
  - **One fix (online only, cosmetic):** world.js `routeEnter` kept any entity id as the destination, so a modified client could
    name an enemy tunnel and set its arrival cue. The destination is now kept only if it is another tunnel of the same side, and
    netcore's contract checks it as a `tunnel` (was `int?`). Honest players never send it. rank.js: the unused `genRouteExit` removed.
  - **First wheel over the production grid:** not a grid bug. The first wheel in the Phase 2.8 failures came while the loading card
    (`#deploying`, full screen, shown while a battle's art loads) was still up and took the input. After the card: 36 fresh starts
    (Allies, Soviets, Rebels; 1080p 150% x15 each faction mix, 1080p 100%, 1440p 125%, 4K 125%, and 6 Rebel starts on Build and
    Vehicles), 26 with an overflowing grid: 0 failures, 0 battlefield zooms from the grid, the last card reachable, the arrows
    working, the battlefield wheel still zooming. A scripted glide tried on the way was taken out: under load it lagged (4 failures
    in 30) where the browser's own compositor scrolling does not. No game change kept.
  - **PC HUD benchmark** (diag.js `DiagHud`; diagnostics build only, DIAG panel "Start PC HUD benchmark", about 4 minutes, then
    "Copy results"): per faction a staged late battle (own base, ~160 units against ~150 fighting), 6 s windows of the fight, a moving
    camera, rapid selection, the largest mixed selection and full queues; scale 100/125/150; three restarts; the menu. Reports FPS,
    1% low, p50/p95/p99, frames over 33/50 ms, stalls over 100 ms, selection response, portrait decode time and memory, heap; names
    software rendering. Headless (SwiftShader) runs at six screen and scale settings: 0 errors, the sidebar's script for a selection
    p95 at most 22 ms, portraits held 23 (Rebels) to 40 MB (Soviets), one faction at a time; frame rates there (1-4 fps) are software
    rendering and say nothing about real hardware. Memory: heap after a forced collection at the menu 91-101 MB after the whole run;
    staged battles of one faction level off (40/50/57/48 MB), rotating factions grows with each faction's sprite caches and stops.
  - **Release audit:** `tools/sim/pc-hud-audit.js` (19 checks: portraits for every buildable unit and structure per faction, cards
    showing their own faction's portraits, scale kept over a reload, Auto by screen, Windows scaling and browser zoom, resize).
    The Windows and Mac apps did not copy `portraits/` (desktop/scripts/game-files.js): fixed. The PC HUD (HUD4) is on only in the
    diagnostics build or with `?hud=r4`: turning it on for players is an owner decision. The service worker does not precache
    portraits (they load on first use). **Conflict:** `main` has release 2026.12.18 "Sniper by General Rank" (no training limit, Scout
    Marksman removed), this branch keeps the five-Sniper limit (Phase 2.6); this branch is behind `main` and its own remote by those
    commits, and they conflict (rank.js, save.js, data.js, ai.js, generals.js, sniper-flamer.js and others). The owner decides
    before any merge. Checklist and rollback: `docs/release-checklist.md`.

- **Release candidate 2.10 (2026-12-20; private, local branch `rc/2.10`, nothing pushed or released):**
  - **Integration:** checkpoint tag `p2.9-checkpoint` (and a bundle in the session scratch); `origin/claude/cross-platform-game-k2d9lb`
    (holding `main`'s release 2026.12.18) merged in. Owner's decisions: Sniper General Rank III, one point, $700, **at most 5 alive or
    queued** (public had no limit); Scout Marksman removed (public); old saves with more keep them all (see "Sniper (Allies)").
    Conflicts: ai.js (kept the 5th-point purchase), data.js (`max: 5`), rank.js (public Combat Drills list without the Marksman; the
    node "Sniper Program" with the limit), manual.js (limit text), genicons.js (public), save.js (this branch's revive plus public's
    `GONE` Marksman-to-Sniper), generals.js and sniper-flamer.js (cap checks kept, an auto-merged hunk that had dropped the cap check
    restored, public's old-save check taken), portraits/AUDIT.md and STATUS.md (this branch's final roster; the Marksman row says
    removed). Tag `release-2026.12.18` marks the public release.
  - **PC HUD:** HUD4 on for every computer (`ui.js` `HUD_DEFAULT = 'r4'`); `?hud=r3`/`?hud=old` or localStorage `rh-hud` for the
    fallbacks; the HUD default is the emergency switch.
  - **Tests added:** `sniper-migration.js` (saves of both histories made by their own code, and back: 45 checks), `tunnel-network.js`
    section 10 (59 checks), `tunnel-online.js` (a real server session, 15), `first-wheel.js` (loading card gone, then the first wheel
    at once), `release-package.js` (portraits in the desktop copy, first use, missing portraits, HUD fallbacks, service worker).
  - **Regression review:** every listed suite classified (none a gameplay defect). Headless: research12, research13, manual-override,
    rebels outdated (Tunnel Network, Sentinel to the Rebels, Stop/Release), contextual-control timing of a random pick, teams a
    measurement, level-ground long (30 min, PASS). Browser: the online tests predated the server's MCV start and the loading hold
    (90 s now), the PC HUD (old-HUD layout checks on `?hud=old`); pvp no longer tries the public game server (`?server=off`).
    pc-buildings "compact" still fails, on `main` too (old panel only). Reports in the session scratch (`p210/reg-*`).
  - **Marsh HD "drawn water":** not a regression; the result depends on the HUD layout over the sampled cells (`fieldRect` includes
    the command strip) and Marsh HD's dry ground sits on the 15% bound (dark peat and grass under the fen grade; camera shifts of
    2-12 px flip it). Marsh files identical in all versions. Test fix proposed (skip cells under the HUD), bound left to the owner.
  - **Diagnostics:** `src/diag.js` `DiagHudX`, the extended PC HUD benchmark (HUD4 against HUD3, cold and warm loads, scenes of 30 s);
    `tools/windows-diag/` makes the private Windows package (local PowerShell server, no deployment). docs/diagnostics.md.
  - **Release:** docs/release-checklist.md (intended version 2026.12.20; client and server matching tested locally).
  - **Phase 2.11 (UI and test coverage):** ui.js `loading` hides the Loading card when the battle is over (it returned at once
    once `G.over`, leaving a card already up over the debrief; `tools/sim/loading-end.js`). Tests: research12 `tuning` (one Sentinel
    under sustained rocket fire: tries follow `cd`/`up.cd`, 40 -> 54 in 120 s; against Rocket Soldiers firing in sync, volleys every
    1.5 s, both reloads give 40), contextual-control (repair spots checked against `scatterSpot`'s own criteria), production
    (trainable units derived from the data, exclusions with checked reasons, ships on Twin Lakes), pc-buildings 1b (command strip
    PRIMARY/RALLY reach no battlefield click), pc-sidebar 7b (Windows sizes and scales). Found, not changed (layout is the owner's):
    HUD4 at 1920x1080 150% shows 2 complete rows of cards once the support powers row is up (3.4 before), HUD3 there 1-2 and its
    stance group covers RELEASE. The old panel's "compact" stays failing (two rows since RESEARCH, never recorded as intended).
    (Correction, Phase 2.12: "1920x1080 150%" there is Windows display scaling, 1280x720 CSS at DPR 1.5, not the game's Interface
    scale.)
- **Phase 2.12 (display scaling and HUD3; private, local, nothing released):**
  - **Two scalings, kept apart.** Windows display scaling changes the CSS viewport and the device pixel ratio (a 1080p screen at
    Windows 150% is 1280x720 CSS at 1.5); the game's Interface scale (Options; Auto, 100, 125, 150%; ui.js `hudScale`) multiplies the
    HUD (`--hk`, Option C). `tools/sim/hud-scaling.js` measures every combination: 9 screen configurations (native 1920x1080, 1280x720
    at 1.5, 1536x864 at 1.25, 1366x768, native 2560x1440, 2048x1152 at 1.25, 3072x1728 at 1.25, 2560x1440 at 1.5, native 3840x2160)
    x the four Interface scales x the three factions, in a late battle (every structure, every General Rank choice, support powers
    ready, full queues, limited units at their limit, a mixed selection): complete rows per tab, card and grid size, every card
    reachable, the real wheel and arrows to the final card and a real click on it, the first wheel as the loading card goes, every
    command clear, RELEASE on (and working) and off. Matrix and screenshots in the Phase 2.12 evidence.
  - **Finding:** native 1080p at Interface scale 125% and 150% showed only two complete rows (150%: one on Vehicles, under its
    heading), and so did every window of the same proportions (native 1440p, 1440p at Windows 125%, 4K at Windows 150%) and 4K at
    Windows 125% at 150%; the whole sidebar grows with `--hk`, so at a factor over 1.2 of the HUD's base size three rows of the larger
    cards no longer fit under the larger radar and head. Options considered (owner: keep HUD4, Option C, themes and portraits, no
    global portrait shrink): (a) the factor stops at 1.2 of the base size, like the existing 22% width limit (chosen: nothing changes
    shape, 125%/150% on those screens look like 120%, cards 153x118 at 1080p instead of 161x124/183x140, every 100% and native 4K
    unchanged); (b) the radar kept at its 100% size above 100% plus a cap at about 1.27 (radar visibly smaller than the sidebar, a
    layout change); (c) only the cards grow, the radar, head and buttons held (more visible, against Option C). No change to the
    portraits, the faction themes or anything at 100%.
  - **720-pixel windows** (1080p at Windows 150%): two complete rows at 100% (the owner's allowance there), every card and command
    reachable. At 125%/150% (1.075 before) the Vehicles tab kept one row and the command strip's +N type tile lay under ATTACK: they
    now stay at 100%.
  - **HUD3 (`?hud=r3`):** the stance group no longer covers REPAIR and RELEASE at 1280x720 (the strip's right column is never narrower
    than its buttons); under 1170 CSS px of strip (1280x720 and 1366x768 measured; 1440x900 falls under it too, not measured) the strip packs tighter so the selection keeps its
    type tiles clear (the name panel may shrink, a several-unit selection drops the lead portrait, ATTACK GROUND on two lines, stance
    icons only with their names in the tooltip); the radar is at most 31vh wide, giving two complete rows on every tab at 720 CSS px
    (Vehicles had one). HUD3 at 1080p: unchanged. Before, a real click on RELEASE at 1280x720 and 1536x864 hit the Guard stance
    button and released nothing.
  - **Old HUD (`?hud=old`):** pc-buildings "compact" now checks the owner's revised criterion (two rows allowed if every command is
    visible, functional and clear; RESEARCH clicked too); the historical one-row rule and its failures are kept in the test's comment
    and README.
  - **First wheel:** in every configuration but native 3840x2160 the first wheel as the loading card goes scrolled the grid within
    0.6 s. At native 4K (Allies, Soviets; the Rebels' build tab did not overflow) it scrolled 0.7 s after the wheel, the same before
    and after this phase: late, not lost (software rendering at 3840x2160: a frame takes longer than the wait). Real hardware pending.
  - **Tests changed:** pc-sidebar 7b (two rows accepted at 1280x720 CSS at 1.5), pc-hud-audit 3 (expectations follow `SB_TALL`; the
    reload check on a 4K window). New suite list `tools/sim/suites/phase212-hud.txt`.

## Wide view review (2026-12-17, not released; review open, computers with HD graphics, both modes)

Taylor, 2026-12-17: stop the drawing rounds and review the wide camera in play before anything is released.
- **Review candidate:** commit `d756a12` on `claude/cross-platform-game-k2d9lb` (gl.js `R.opt`: imp, kres and inst off; shrm and
  the rest on). Neither the wide camera nor the drawing changes go to `main` while the review is open.
- **Frames "over 16.7 ms" (Taylor's round 8 Compare builds, 15,567 frames):** Taylor's screen refreshes at 120 Hz, so frame gaps
  come in steps of 8.3 ms: 8.3 (52.8%), 16.7 (46.1%), 25 (0.9%), 33 or more (0.12%). The table's "over 16.7" (3.6-5.6% at 25%) counts
  mostly two-refresh frames whose timestamps read 16.8-16.9 (2.8% of all frames): timing jitter, not a missed refresh. Real
  misses (a third refresh, 25 ms) are 1.4% of frames at 25% and 2.1% at 35%; 33 ms or more 0.16-0.18%; one 58 ms frame in all.
  They come one at a time (152 single, 14 pairs, 3 triples, one run of 8) and many land at the same moment of the 6 s window in
  several runs (25%: 4.75 s in 7 of 8 runs), which is the same seeded battle: so battle events (a burst of deaths or explosions,
  new bodies and wrecks drawn the first time) make most of them, not garbage collection (about 7 small collections a second, no
  pattern). The bigger effect on smoothness is the steady pace: at 25% the frame takes about 13 ms, so the frames alternate 8.3 and
  16.7 ms (75 fps on a 120 Hz screen), an uneven pace a 60 fps cap would make even. Not changed; for Taylor to judge in play.
- **Trace (diag.js `measure`):** the benchmark now keeps every frame's [gap, simulation, drawing, rest, browser-before, GPU, heap
  change] (`trace`) and, for every gap over 18 ms (`SPIKE`), the drawing parts of that frame and the one before it with the unit and
  effect counts (`spikes`); the Compare table adds "missed refresh" (gaps over 18 ms). The next Compare run says what each miss was.
- **Late battle (DIAG panel, "Play late battle", `DiagZoom.play`):** the benchmark's battle at 19:10 handed to the player as the
  Rebels (side 0, its computer player off, fog of war on) at 25% farther; the wheel goes on to 35%. For the PC gameplay check in motion.
  Taylor's first try (2026-12-17, session 7b494d20): the battle was fast-forwarded on the PC instead of loaded, turned out another
  battle there (as the benchmark found on 2026-12-16), and ended at about 17:50, so the hand-over at 19:10 gave a finished, paused
  game in the side panel. Fixed: it loads the saved battle (`bench/scene.json`, as Compare builds does), goes full screen first,
  and clears any end state at the hand-over.
  Taylor's second try (session e068e390, 0781243): the saved battle loaded in about a second, full screen 2560x1440, z 1.6, about
  80 s of play (19:10 to 20:32, 337 down to 266 units), no script errors (two AI soldiers idle on an order: the stuck-unit check).
  First 10 s: one 746 ms stall at the hand-over and 33 frames over 50 ms while the pictures of the battle were made; the game's
  resolution stepped down to 2905x1773 then (ui.js autoRes) and was back at 3486x2127 by 30 s. After that, every 10 s: 89-117 fps,
  p95 12-17 ms, p99 17-21 ms, worst 21-37 ms, no frame over 50 ms. The sprite atlas emptied a page every 1-4 s (`atlas-evict`;
  3 pages cycling at 7-17k quads), far more often than in the side panel: a lead for the slow frames and worth checking against
  the Command Carrier glitch (a picture drawn from a reused page), not a finding yet.
  Taylor's verdict (2026-12-17): it looked fine at both zooms, z 1.60 and 1.48, with no glitches. The review's play check is
  passed; nothing is released until Taylor says so.
- **Vehicle drawing bug (tracked, not fixed):** Taylor's screenshot (2026-12-17) is kept as `docs/evidence/2026-12-17-floating-vehicle.webp`.
  The floating part, in the upper middle among orange infantry, is a **Command Carrier** (`ccar`, Soviet; models.js `ccarModel`): the
  command cabin in the side's colour (orange here), the pale band, the light roof, the radio boxes and the two whip aerials all
  match. Its eight-wheeled BTR hull (`btrHull`, copied into the lower part of the same model) does not show, so only the cabin
  (z 10 and up) is seen, above the ground. Not yet known: why the lower part is missing (the depth test against the ground,
  the baked or HD sprite for that team colour, or the hull copy), whether it is the same in `?gl=off`, and in which build and zoom.
  Taylor (2026-12-17): on the PC with HD on, late in a battle; the hull was drawn well behind the cabin, apart from it. The two
  dark parallel lines from the cabin down to the left in the screenshot are most likely the long cast shadows of the two whip
  aerials, so the shadow was drawn with the cabin. The carrier is one picture (no turret; models.js `REBEL_VEH.ccar`, art.js `blit`
  draws its shadow and picture together), so a hull apart from the cabin is not the normal drawing path: something drew part of it
  elsewhere or drew over it. A Command Carrier drawn alone in the late battle (teal) shows its hull. Next, before a fix: reproduce with a Command Carrier
  in an orange side, deployed and packed, on flat ground and craters, with WebGL and `?gl=off`.

## Black box false crashes; a tester's iPhone crash (2026-12-16, not released, reporting only, both modes)
Owner: a player said the game crashed several times on their phone. Supabase `matches`, last 30 days: most `stats.crash` rows
were false. The black box (report.js `saveCrumb`) stopped writing when a match ended, leaving `open: true` from a second
before, so closing the app after any finished match reported a crash at the next launch (owner's PC 21 of 22, phones most of
theirs: crash `t` within 2 s of `duration_s` and a result set). Fix: the box keeps going after the end with `after` (seconds
since the match ended), so a death on the debrief or menu is still caught; `park` closes it (`open: false`).
- To find real crashes in old rows: no result, or `t` far from `duration_s`, or `crash.glNow.crashed` (gl.js crash guard).
- Real ones: the 2026-11-29 to 12-02 co-op deaths (`d.type` draw error, see "Co-op crash loop"), and one iPhone
  (device c36a3638, 440 x 894, standard sprites, 30 fps) on 2026-12-16: Berlin skirmish continued from a save, lost at 43 min with
  604 entities, then the page died with WebGL drawing (debrief or menu). Not reproduced.
- **Tester's account** (owner, 2026-12-16, iPhone 17 Pro Max, that match): it crashed mid-battle several times; each time they
  continued the save ("it would take 1-2 minutes to load then I was back at it until it crashed, the last stretch it got
  really glitchy"). Only the last report survived: `match_crash` replaced `stats.crash` each time. **Now (applied to Supabase,
  migration keep_every_crash, schema.sql):** `stats.crashes` keeps every report, oldest first, the last 12; `stats.crash` is
  still the latest; `keep_crash` keeps both. Server-side only, so released copies use it at once.
- **Cause found: the voxel model cache.** `tools/sim/phone-memory.js` (Berlin, the same six sides, emulated iPhone; headless
  Chromium reports 8 GB `deviceMemory`, which made it a computer, `GROUND_ROOMY`, until the script hid it): the JS heap grew
  ~15 MB a game minute to 778 MB at 45 min, and did not fall when the battle was saved and continued. A heap snapshot: models.js
  `modelCache` held 665 MB at 45 min (3,205 models: Berlin's houses with damage and fire stages, every structure's collapse
  parts `P...s#p#t#`, damage stages), each with its surface arrays (voxel.js `surfaceOf`), never let go, across battles too;
  and every picture held its model (gl.js `img._vox.m`, for normal maps).
- **Fix (art.js `MODEL_CAP`, gl.js):** `model` wrapped in art.js (models.js unchanged: the baked sprites' check hashes it):
  least recently asked for first, past 48 MB on phones down to 3/4 (computers: no cap and the model wrapper is not installed, owner 2026-12-17: "i want to pc version to be the best it can be while if needed downgrading the mobile version only"; pictures look the same either way, a model built again is identical); an evicted model leaves a small
  stand-in with its numbers (height, chimney, fountain, part centre) for the code that reads the cache directly, and is built
  again when a picture needs it (`modelStats`: trims, dropped, rebuilt, bytes). Pictures hold their model weakly (`_vox.mw`,
  WeakRef) plus how to build it again (`mkey`, `build`), but only models the cap looks after (`MODEL_MADE`): a model made outside the cache and held weakly was thrown away before its normal map was made (32 pictures without one in a phone smoke test). `nrmPic` is unchanged (the HD sprite and normal-map checks hash its text): `_vox.m` is a getter that gives the model while it lives, else builds it again, else an empty model (no normal map). Released in 2026.12.17 (only these crash fixes, on top of 2026.12.15).
- **Measured (same script, both at once):** heap at 12 / 24 / 36 / 45 min 246 / 523 / 694 / 778 MB before, 100 / 167 / 262 /
  301 MB after; cache 38 MB (2,418 entries, mostly stand-ins), 864 rebuilt over 45 min; run time 829 s before, 865 s after
  (two runs side by side: noise); no errors. Still some growth (~5-7 MB a minute after the fix), not looked into yet. After
  the continue the resident ground took 19 s against 6-7 s on a fresh start, in both runs (the tester's phone logged 59 s).
- **The rest of the growth (2026-12-17, after 2026.12.17, not released, phones only; owner: the PC as good as it can be).**
  `phone-memory.js` with `HEAPAT=12,30 HEAPDIR=<dir>` (heap snapshots at those minutes) and a scratch diff of the two by
  retainer path: after the model cap the heap still grew 106 -> 253 MB from minute 12 to 30, +140 MB of it collapse pieces.
  1. **Piece sets** (models.js `pieceSets`, one per type, colours and damage stage, made when a structure is first hit) were
     kept for good. art.js `PIECE_CAP` (24 MB): past it, sets nobody asked for in `PIECE_IDLE` (30 s) go, least lately asked
     for first (`pieceSet` wrapped; `pieceStats`). A falling structure and a damaged one in view ask every frame, so a set in
     use stays; one needed again is made again in the background (drawFall waits, shuddering, as for one destroyed unhurt).
     Alone: 253 -> 238 MB, because the pictures still held the pieces:
  2. **Pictures held their models through `_vox.build`** (models.js's closures, e.g. `() => tipModel(p.m, ...)`, kept for
     the normal map). gl.js `withNormal`: once a picture's normal map is worked out (kept on it, `_nrm`, never redone), its
     `_vox` is cut to `{ mkey }`. And pieces' pictures made ahead (often never drawn) rebuild from the set found by name
     (gl.js `pieceBuild`: `P<type><colours>s<stage>p<i>t<step>` and `...base`; set gone: an empty model, no normal map).
  - Same test: heap at 12 / 18 / 24 / 30 min 91 / 111 / 117 / 121 MB (was 106 / 157 / 210 / 253 after the model cap, and
    246 / 425 / 523 / 633 before it). Left between 12 and 30: the two caps filling, the pathfinding memo (+1 MB), baked
    pictures. Phone and PC smoke tests: normal maps made, none mismatched, no errors; bake checks unchanged (nrmPic untouched).
- **Computers get the caps too (2026-12-17, after 2026.12.17.1, not released; owner: "Turn on PC limits").** Measured first, at
  the owner's ask (do rebuilds cost frames?): `PC=1 BUILDT=1 node tools/sim/phone-memory.js "<url>?hd=1" 45 39 3` (1920 x 1080,
  HD, the same Berlin 3 v 3, save and continue at 39). No caps: heap 582 MB at minute 30 and 785 at 45, still climbing ~20 MB a
  game minute; the model cache 656 MB (village houses ~200 MB, collapse pieces and power plants most of the rest). A model
  build takes 5-10 ms (village houses up to ~25-30 ms) on this machine; a rebuild costs the same as the first build.
  - `?modelcap=<MB>` in the address sets the model cap for one load (`0` none), for measuring. Model cap alone at 300 MB: 499 MB
    at 45, 137 rebuilds from minute 21, none over a frame (16.7 ms), 0.2 s in all.
  - Now on computers: `MODEL_CAP` 300 MB, `PIECE_CAP` 96 MB, and gl.js's `_vox` release and `pieceBuild` wherever the caps are
    on (`MODEL_CAP !== Infinity`, not `!GROUND_ROOMY`). Same run: heap 300-400 MB from minute 18 on, 347 MB at 45 (was 785);
    149 rebuilds, 2 over a frame, 0.3 s in all; 0 normal-map mismatches, nothing on screen changes. First builds over a frame
    (15) happen with or without the caps.
  - Still growing on computers: the pictures (live canvases, outside the JS heap), 82 -> 750 MB over the 45 minutes.
- **A continued battle kept the old one (2026-12-17, after 2026.12.17.2, not released; both modes, every device).** The PC's
  pictures (`PICS=1`: sprite pictures, normal maps, shadows, and live canvases by size) level off at ~530 MB without a save:
  ~360 MB of it the HD ground (361 tiles of 512 x 512 on Berlin, every tile kept on a computer by design), ~220 MB sprite
  pictures growing slowly (houses most). After a save and continue they climbed to 750-900 MB: the old battle's 361 tiles
  were never let go, so the new ground was painted on top (722 tiles), and each further continue (or new battle) would add
  another map's worth. Found with a heap snapshot after a continue (a marker class put on the old G and its ground, the
  retainers listed): caches that remembered "the battle they were made for" in a plain variable and were not asked again
  in a continued battle: world.js `folkNetFor` (villagers' streets; a continued battle's villagers come from the save),
  world.js `NAV` (water bodies) and ai.js `landmassOf`. All three are WeakMaps keyed by G now. After: the old G and its
  ground are freed (WeakRef check), and a continue at minute 12 has 337 tiles at 18 and 531 MB of pictures at 21 (was 722
  and 902). Other caches holding `{ g: G }` refresh as soon as the new battle draws or runs, so they hold it only briefly.

## Battle audio alerts: attack warnings, radar pings, production chimes, voice priority (2026-12-17, released in 2026.12.22, both modes; the server needs no change)

Taylor's design: keep the RTS voice, make crowded battles easier to follow. Not released: on the owner's private test
artifact for listening first. New file `src/alerts.js` (in `index.html` and `sw.js`; client only, not loaded by the server).

- **What spoke before (measured in code):** "Unit ready" for every unit (at most once every 4 s), "Construction complete"
  for every structure, "Training"/"Building" when a queue starts (6 s calm), unit replies on every order (1.5 s apart),
  "Our base is under attack" (one 15 s cooldown per side for the whole map) and "Ore Truck under attack" (15 s), nothing
  for other units under fire. Every announcer line cut the one before it off, and unit replies could play over her.
- **Attack warnings (alerts.js):** each device watches its own side's units and structures for new hits (`hitT`, set by
  `damage`; sent in snapshots, so the same code works in single player, hosting, as an online guest and against the game
  server). Kinds: a structure hit, or a unit hit within `BASE_R` 7 cells of one of our structures, is **Base under attack**;
  any other unit (aircraft too) is **Forces under attack**; an Ore Truck starting a forces incident says the old **Ore Truck
  under attack**. Hits within `GROUP_R` 9 cells of an incident of the same kind still active (hit in the last `ACTIVE` 6 s)
  join it (its spot follows the fighting, no new voice); otherwise a new incident.
  A new incident speaks unless: within `COOL` 15 s of the last warning of its kind and less than `FAR` 26 cells from an
  incident of its kind that warned in that time (the same fight: silent, but it still gets its ping and line); or within
  `GAP` 4 s of any warning (`BASE_GAP` 1.7 s when a base warning follows a forces one). One held back by the gap speaks
  later only while still under fire (a hit in the last 1.5 s) and within `LATE` 6 s of its start. Incidents stay in the list
  (dim ping, J) until `KEEP` 15 s after their last hit. All times are battle seconds (a pause stops them).
- **On screen: audio and the radar ping only** (owner, 2026-12-17: "i dont want alert text at the top of the screen just
  audio and the radar ping"; the first version's lines at the top, edge arrows and battlefield rings were taken out before
  it shipped). A ping per incident on the radar (pulsing rings, red base / amber forces, a dim diamond once quiet; the radar
  redraws every 0.1 s on a computer while there are pings). The incident gone to (J or a press on its ping) flashes for
  1.6 s: a white square on the radar and a white ring on the battlefield. Only our own things' spots are used: nothing
  about the attackers, nothing the fog hides. Radar offline: no pings (the static stays); the voice and J still work, and
  jumping moves the camera only.
- **Jump to alert (J, `Keys` 'alert'):** the incident with the newest hit first; presses within 8 s go on down that order and
  round again, skipping incidents that have gone; a new incident starts again from the newest. With no incidents, the old
  behaviour over `G.alertLog` (Unit lost, Structure lost, charges). **Space** was asked for but is already Pause's second key,
  so J stays (Options → Controls can bind Space to it, swapping it off Pause). A press on a radar ping (within about 9 CSS
  px) goes to that incident.
- **Production:** units of 1000 credits or more, every aircraft, the Engineer, Sniper, Rebel Uprising and Radar Truck are
  still announced (world.js `unitVoiced`, `VOICED_COST`, `VOICED`); every other unit gets the short 'ready' chime
  (`readyCue` sends 'cue:ready' through `notify`; ui.js `eva` plays the sound; an older copy hears no clip and still chimes).
  Each faction keeps voiced units (tested). "Construction complete" and order replies unchanged.
- **One voice channel (audio.js `playClip`):** priorities 3 (Base under attack, a charge on our base, the end of the battle),
  2 (Forces/Ore Truck under attack, Unit/Structure lost, Low power, Radar offline, Enemy/Ally defeated), 1 (other
  announcements), 0 (unit replies, "Training"/"Building"). A higher line cuts the speaking one off (15 ms fade); an equal
  routine line replaces a routine one; a warning is never cut by an equal or lower one; a lower line is dropped, never
  queued; a line whose clip decodes more than 0.8 s late is dropped. Replies never start over an announcement.
- **Volumes (Options):** Effects (battle sounds, `sfxVol`), Voice (`voiceVol`, announcements and replies), Attack alert
  (`alertVol`), Interface (`uiVol`: clicks, chimes, credits; its own bus, not muted by the Effects switch). New switch
  **Attack alerts** (`settings.alerts`); the Voice switch now mutes routine voices only, so warnings can be kept with the
  chatter off. On the update each new slider starts where the old Game sound slider was. Let go of a slider: a sample.
- **Voices:** "Base under attack" and "Forces under attack" rendered with the same Kokoro voice (af_heart, 0.93, EVA_FX,
  `scripts/make_voices.py`; re-rendering the old base line gave the shipped clip's exact length, 1.593 s); no old clip
  changed. world.js no longer says the attack lines; ui.js drops them if an older host or server still sends them.
- **Tests:** `tools/sim/alerts-test.js` (headless, 8 cases incl. a 40 v 40 battle for 120 s with a raid) and
  `tools/sim/alerts-ui.js <repo> [out.mp4] [?gl=off]` (browser: no alert text on the screen, J, a ping clicked, radar
  offline; the sound recorded into an MP4).
- **Radar offline:** with no pings, an attack is only heard; J (and the old alert log) is the way to find it.
- **Known cases:** an equal-priority line is dropped, not delayed (Radar offline is lost under the Structure lost of the
  dome itself); a second attack within 26 cells and 15 s of an announced one is silent (ping only); one held by
  the gap stays silent if it stops being hit within 1.5 s or lasts past 6 s first; damage from our own splash or a falling
  house counts as an attack (the client cannot tell who fired); a structure killed by its first hit gives only Structure lost.

## Private test safeguard, regression runner, deterministic server drop (Phase 2.11, 2026-12-20, tests only, no game change)

- **Why:** the Phase 2.10 final run ran tests that could reach public services: any page that opened Play online without
  `?server=` polled `https://red-horizon-rts.fly.dev/rooms` and would host there, and phone-to-phone tests (`pvp.js`, server.js's
  fallback) opened real channels (`realtime:pvp-<code>`) on the public Supabase project. Its summary was also written by hand: the
  initial failures its own exit codes recorded (pc-hud-audit, server, pc-buildings) were not all carried into it.
- **`tools/sim/no-public.js`** (preload, `NODE_OPTIONS="--require <repo>/tools/sim/no-public.js"`): wraps Playwright's
  launch/newContext/newPage so every context refuses the public game server (fatal), answers Supabase Realtime with a local
  Phoenix broadcast hub in the test process (phx_join, heartbeat, broadcast to the others on the topic: room codes and WebRTC
  signalling still work, between pages of one test only), and aborts other Supabase HTTP the test has not faked itself (counted;
  fatal with `NO_PUBLIC_STRICT=1`: the game's anonymous background calls, the leaderboard and match reports, would otherwise
  fail every browser test; no release suite needs the real REST service). Node's net/tls/http(s)/fetch/WebSocket to those
  hosts throw (fatal). A fatal attempt prints `NO-PUBLIC BLOCKED ...` at once and `FAIL (no-public: n ...)` at exit, exit code 1.
  A test's own `page.route` comes first, so tests that fake Supabase keep working. Proof: `no-public-selftest.js` must exit 1.
- **`tools/sim/run-suite.js`**: the only way release suites should be run from now on. Lists in `tools/sim/suites/`
  (`release.txt`: the 29 suites of Phase 2.10's final run with its arguments; `phase211.txt`: the selftest and server-drop).
  Logs are opened with `wx` (never overwritten; reruns are `<name>.rerunN.log`); `summary.json` keeps every attempt (commit,
  uncommitted files, version, command, start, duration, exit code, counts parsed from the log, verdict line, the safeguard's
  events, the log's SHA-256) and `summary.md` is generated from it with the initial result beside any reruns.
- **`tools/sim/server-drop.js`**: the drop that server.js could not hold (a dropped page rejoins at once). The test routes each
  page's WebSocket through Playwright (`routeWebSocket` + `connectToServer`) and shuts that gate to drop a page (`close` or
  `silent`), refusing every reconnection try until it opens the gate again. Measured on 8467cbc0 (20 of 20 passed, 10 close, 10
  silent, each page dropped 10 times): the hold began 0.47-1.09 s after a close (the close passes through the page's route) and
  5.7-6.5 s after a silent cut (SILENT, 6 s from the last word heard). (Corrected in Phase 2.12: these are the times from the cut to
  the server's first held tick, the table's "server held after the cut" column, not how long a hold lasts; every hold in this test
  lasts the 8 s the test keeps the page off the network, `--hold`.) The server's G.t, entities, credits and queues did not move
  through the 8 s hold; the remaining page showed its waiting card 0.4-1.3 s after the hold and its clock stood still (a copy's
  clock runs on between snapshots, net.js guestStep, until held: it stops within a snapshot or so of the server's); the dropped
  page was back on its own next try (rejoinServer, every 2 s) and the battle resumed 0.9-5.1 s after the network returned. Commands sent while cut are not queued or resent by net.js
  (send drops them), so nothing can run twice; the test logs every command the server carries out to prove it.

### Phase 2.13: controlled self-tests and a second, independent network layer (2026-12-21, tests only, no game change)

- **Why:** in Phase 2.12 a safeguard design under test (Chromium host-resolver rules) let three read-only GETs reach the public game
  server and Supabase (see "Release artifacts..." below). Owner, 2026-12-21: "Do not test safeguards against actual Red Horizon public
  services. Use local stand-ins and controlled test destinations. Add independent process or environment network restrictions where
  supported. Preserve the existing publication safeguard and refusing proxy. Document the resulting coverage and limitations."
- **Self-test, controlled destinations only (`no-public-selftest.js`):** the real hosts are checked statically, never contacted:
  `global.__noPublic.config.publicHost` (a pure classifier) must block every Red Horizon / Supabase host found in the game's source
  (src/, index.html, sw.js, server/, desktop/: red-horizon-rts.fly.dev, the Supabase project, playredhorizon.com,
  trdaniels90.github.io), and every other host there must be a listed third party (Google fonts, GitHub, the SVG namespace), so a new
  public host in the game fails the self-test until it is classified. The blocking is proved on test-only blocked hosts
  (`NO_PUBLIC_TEST_HOSTS=localhost`, `NO_PUBLIC_TEST_SUPA=rt.selftest.invalid`; only `localhost` and `*.invalid` are accepted, and they
  only add blocking): a local HTTP + WebSocket stand-in on 127.0.0.1 is reachable as 127.0.0.1 (the control) and refused as
  `localhost` from Node (fetch, http.get, http.request, net, tls, ws, WebSocket), from the page (fetch, WebSocket, navigation) and
  from the game's own connection (`?server=ws://localhost:<port>`), with nothing arriving at the stand-in. no-public.js now also
  blocks playredhorizon.com and trdaniels90.github.io (fatal); nothing else in it changed.
- **Second layer (`tools/sim/netjail.py`, run-suite.js `--netjail`, default `auto`):** Python, its own process, and the kernel, so it
  shares nothing with no-public.js. `ns`: the suite runs in its own network namespace (`unshare(CLONE_NEWNET)`, as root here;
  elsewhere inside a user namespace); nothing can leave the machine, the sandbox's egress proxy (a loopback port of the parent
  namespace) included, and DNS fails. Besides `lo` the namespace holds one veth pair with BOTH ends inside it (`rhjail0`
  10.213.13.1/32 with the default route into it, `rhjail0p` with nothing; iptables REJECT on rhjail0 so packets fail at once):
  with only a loopback, or without a default route, Chromium's WebRTC gathered no ICE candidates at all and `pvp.js` timed out
  (measured, 2026-12-21); with the pair, pvp passes. Before every suite the jail confirms the isolation (interfaces only
  lo/rhjail0/rhjail0p, no route except into rhjail0, ip_forward 0, a TCP connect to 198.51.100.1 does not connect,
  `netjail-probe.invalid` unresolved, loopback works) or exits 3 without running anything. (The controlled address is RFC 5737
  TEST-NET-2: this sandbox itself uses TEST-NET-1 192.0.2.0/24 for its gateway and TEST-NET-3 203.0.113.0/24 for its DNS server.) In both `ns` and `env`
  every proxy variable is pointed at a refusing proxy the jail runs (403, logged per request: `<suite>.netjail.jsonl`). Works here
  with Chromium and the in-process game server; a side effect: each suite has its own loopback, so fixed test ports never clash.
- **Coverage and limits:** layer 1 covers Node and Playwright browsers for the listed hosts only, in-process (a program that does not
  load it, such as Python or a browser launched another way, is not covered by it; with `NO_PUBLIC_CACHE`, plain HTTP to a
  loopback *name* is not routed, which never concerns a public host). Layer 2 `ns` covers every process of the suite and every host
  (Linux with namespaces only: this sandbox yes; Taylor's Windows machine no). Layer 2 `env` (no namespace) covers only programs that
  honour proxy variables (Chromium on Linux, curl, Python, npm): Node ignores them, so there it is layer 1 alone for Node. A script
  run by hand outside run-suite gets layer 2 only as `python3 tools/sim/netjail.py -- node ...`. Under `NO_PUBLIC_CACHE` the browser
  uses no-public.js's own refusing proxy, ahead of the jail's (the namespace still holds). Verified by `suites/phase213-safety.txt`
  (`netjail-selftest.js`: loopback works; interfaces and routes; Node: 198.51.100.1 ENETUNREACH, `.invalid` unresolved; Chromium's
  requests refused by the jail's proxy and logged; a Chromium with no proxy at all gets ERR_ADDRESS_UNREACHABLE; two pages still
  connect over WebRTC; checks a mode cannot cover print `n/c`).

## Release artifacts, warm-cache evidence, deployment order (Phase 2.12, 2026-12-20, tools and packaging; one text fix)

- **Why the extended benchmark's "warm" loads were not warm (Phase 2.11: 54-55 cold against 53-55 warm):** the test harness, not
  the game or the launchers. The safeguard (`tools/sim/no-public.js`) sets context routes, and Playwright turns the browser's HTTP
  cache off (`Network.setCacheDisabled`) while any route is set, so every request of every load reached the server as a plain 200.
  `tools/windows-diag/cache-probe.js` shows each load three ways (DevTools Network events with fromDiskCache / served from memory,
  the page's Resource Timing, the launcher's request log): under the default safeguard 0 cache hits on every load; with the cache
  on, the warm HUD 4 load downloads nothing at its measuring point (48 from cache, 5 manifests revalidated with 304, 0 MB) against
  51 downloaded cold. The manifests are fetched with `cache: 'no-cache'` on purpose (art.js, look.js, ui.js: a new bake must never be
  cut with an old layout), so a warm load always revalidates them; diag.js now counts those apart (`downloaded`, `revalidated`;
  the report's LOADING table shows downloaded/revalidated/cache). serve.py and serve.ps1 behave the same (max-age=3600 and
  Last-Modified on files, no-cache on the page, 304 on If-Modified-Since); both take a request log (`--log=` / `-Log`).
- **`NO_PUBLIC_CACHE=1`** (no-public.js, Chromium only): the same protection without request interception, so the HTTP cache
  works: the browser is launched with `--proxy-server` at a refusing proxy in the test process (loopback is never proxied; every
  other request 403, recorded; game server fatal, Supabase counted). Host resolver rules alone were tried first and do NOT work in
  this sandbox (Chromium still reached the hosts through the environment's egress proxy: one GET of the public server's `/` and
  `/rooms` and one Supabase REST GET were made by that first check, read-only, no room or channel). `test-package.js` checks warm
  loads only in this mode and prints a named SKIP otherwise.
- **Windows app files:** `desktop/scripts/game-files.js` copied neither `hud/` (HUD 4's faction pictures, 53 files) nor `fonts/`
  (5), which `style.css` draws with `url()`; the candidate's app would have shown HUD 4 without its pictures. Both are in `DIRS`
  now and `checkGame()` also checks every local `url()` of style.css. Found by `release-artifacts.py`.
- **Host page text:** a host refused by the server for its version now reads "The game server runs a different version of the game,
  so this game is phone to phone: ..." (net.js `lobby.why`), not "cannot be reached". Older clients (2026.12.18, 2026.12.17.3) keep
  the old text.
- **Tools:** `tools/sim/release-artifacts.py` (real artifacts from one tree: web copy, owner and diagnostics builds, desktop copy,
  the server as the Dockerfile packages it with `npm ci --omit=dev`, SHA-256 of every file, zips under 19 MB),
  `assemble-artifacts.py` (unzip and check every hash; desktop/game rebuilt from the web copy, whose files it carries byte for
  byte), `artifact-run.js` (start each assembled artifact), `deploy-order.js` (mixed versions and interrupted deployments).

## Immediate reconnection on the game server (Phase 2.12, 2026-12-20, tests only, no game change)

Why: `tools/sim/server.js` "a dropped phone: the other waits and the server holds" passed twice in Phase 2.10 and failed 3 of 3
in Phase 2.11 (the other page waited, the test's poll never saw the server's `G.hold`). Phase 2.12 had to say whether that was a
missed observation or a real fault, with coverage of the immediate reconnection that `server-drop.js` (which keeps a dropped page
off the network for 8 s) does not give.

**What happens on a drop, step by step (server/server.js, net.js), as the trace shows it:**
- A connection closes (either end): the server's `close` handler calls `drop()` at once: the seat's `ws` is cleared, `R.held` set
  and `'away'` sent to the others (their waiting card). A silent connection: the server's tick finds the seat quiet for `SILENT`
  (6 s from the last word, normally a ping a second) and calls the same `drop()`; the page finds the server quiet after its own
  `SILENT` (6 s, checked every second), so in practice the server notices first (about 6.0 s after the cut) and the page 6.5-7.5 s.
- `G.hold` is written by every server tick (33 ms timer): true while a seat is missing, and the tick then returns before
  `R.update`. So the simulation never steps while a seat is missing, however short the absence.
- The page (`net.js lost()`) closes its socket and `rejoinServer()` opens a new one at once; its `join` (same gid) puts the new
  socket in the seat (`reattach`), with a new snapshot peer (`full`: the next snapshot carries everything) and `'run'`. The next
  tick finds nobody missing: `G.hold` false, `R.held` false, `'resume'` to everyone, and the dropped page gets the full snapshot.
- **So a drop always holds the battle (`R.held`, `'away'`, no simulation step) until the seat is back, but `G.hold` is only set
  if a tick falls inside the absence.** When the page is back in under one tick, which a fast immediate rejoin is, `G.hold` is
  never true at all.

**Findings (Phase 2.12, logs in the Phase 2.12 report):**
- `tools/sim/server-rejoin-raw.js` (no browser, the fastest rejoin there is), 120 trials (close and server-side close, each
  client dropped 30 times): all passed; the seat was missing 0.14-35 ms (median 0.6 ms) and `R.held` lasted 0.75-67 ms;
  `G.hold` was set on no tick in 106 of 120 trials and on one tick in 14; no simulation step while a seat was missing in any
  trial; the other client always got `'away'` then `'resume'`; a 20 ms poll of `G.hold` in the same process saw it only in the
  14 one-tick trials. This is the Phase 2.11 failure: the drop was held, but there was nothing in `G.hold` for the poll to see
  (or one tick, ~33 ms, falling between reads made 200-1400 ms apart by the poll's page calls). In the three Phase 2.11 runs the
  battle clock (29 s at the end) equals the wall time from loading to the end within 0.2 s, so the hold there was under ~0.2 s.
  **Missed observation, not a game fault.**
- In browser tests the rejoin is much slower than on a phone, because under the private-test safeguard every page WebSocket
  goes through Playwright's WebSocket mock (`routeWebSocket` in `no-public.js` makes Playwright replace the page's WebSocket; a
  new socket waits for a round trip to the test process before it connects) and the machine was heavily loaded (load average
  25-50 on 4 CPUs): reconnection took 1-9 s, so those holds were 1.8-9 s long and the old poll saw every one of them. How long
  a hold is depends only on how fast the page gets back.
- `tools/sim/server-reconnect.js` (browser pages, immediate rejoin, nothing in the path but the safeguard), 120 trials, 30 per
  scenario (close and silent, each page dropped): 116 passed. The 4 failures (all silent, page A) were in the test's own
  secondary check that the moved unit reached its spot (it stopped 54-94 px away among the soldiers the earlier trials had
  built); in each the move was carried out exactly once and every reconnection check passed. Holds: close 0.5-6.8 s, silent
  1.0-30.8 s (the server found the silence 5.98-6.04 s after the cut; the rest is the page's own detection and its slow
  reconnection on that machine); the old poll saw G.hold in 60 of 60 close trials. Orders given during the cut: close 0 sent,
  silent 30 sent on the dead socket, none carried out, none sent again. Every hold was a hold (R.held on at the loss, off at the first tick after the return, no
  simulation step in between, the server's `G.t` the same at the loss and the return), the other page always waited, the dropped
  page always got back by itself (one attempt, except where the machine stalled a page for more than 6 s), the full snapshot it
  applied matched the server's state of its side at that very step (unit ids, types, health, credits, queues), nothing was lost,
  the soldier queued before the drop was built and paid once and the move given before it carried out once.
- `server.js`'s check is now made from the trace (B's loss, `R.held` set by the drop, `'away'` to A, A's waiting card on and
  off, B's seat back with `G.t` unchanged and no simulation step, B's own reconnection and resync); the old poll still runs and
  prints what it saw (`info`), so the history stays visible. Phase 2.12 runs: the hold lasted 709, 417, 472 and 155 ms (lighter
  load, faster rejoin: 4 ticks in the last), all passed; three earlier attempts stopped at the lobby under load average ~50.

**Orders given while disconnected (known behaviour, unchanged):**
- net.js `send` drops a message when the connection is not open: nothing is queued and nothing is sent again after the
  reconnection, so an order can never run twice; it is simply lost. Once the page knows it is disconnected its waiting card
  (`#netWait`, the whole screen) is up, so only keys could give an order then.
- An order given while the connection is silently dead (before either end notices, up to 6-7 s) goes out on the dead socket and
  is lost the same way.
- An order given just as the server closes the connection may still reach the server before the close (then it is carried out
  once) or be lost; never twice.
- Production, research and their cancels are also shown at once on the page's copy (net.js `order`); one given while
  disconnected shows in the sidebar until the resync's full snapshot takes it off; nothing is paid for it.
- **Orders that reach the server while the battle is held are refused** (server.js: a `'c'` is carried out only when
  `!R.G.hold`), from either player: nothing is queued or carried out later. After a silent drop `G.hold` is set in the same
  tick that finds the silence, so an order the stalled page sends on its old socket when it wakes (before it has seen the close)
  is received during the hold and refused; one it gives after it has seen the close is dropped by net.js `send`. Measured
  (`server-rejoin-raw.js --modes stall`, 30 trials): the old-socket order was received during the hold and refused in 18,
  not sent (socket already closing or closed) in 12, carried out in 0; the other client's order given at the same moment was
  received during the hold and refused in 30 of 30. (Only after a close is there a gap of up to one tick, 33 ms, between the
  drop and `G.hold`; an order arriving in it would be carried out once, with no simulation step until the seat is back.)
  This is what lost a General Rank point order in a loaded Phase 2.12 run of sniper-online.js (the server dropped a stalled page
  by silence; the order went into the hold or into the closed socket).
- server-reconnect.js checks all of these (the move given during the cut; with `--cut-prod` a second soldier too).

**Tools:** `tools/sim/net-trace.js` (the trace: server room and pages, no game code changed), `tools/sim/server-reconnect.js`,
`tools/sim/server-rejoin-raw.js` (tools/sim/README.md). server-drop.js is unchanged and still covers the 8 s held drop.

### Phase 2.13: the arrival failures and the R.held to G.hold interval (2026-12-21, tests only, no game or server change)

**The arrival failures were the test reading the unit at the wrong moment.** The Phase 2.12 final run of
`server-reconnect.js` failed 3 of 120 trials (71, 87, 104), and development runs 4 of 120: every one silent, the move and the
soldier carried out once, every reconnection check passed, and "the unit went there and stopped (order now move; 47-55 px from
it)". Until 2.13 that check read the live unit *after* the trial had already given its follow-on order (to a spot about 60 px
away) and waited 2.5 s. Where the follow-on spot needs a detour (Bridge: the rock just north of one start, a 130 px way round;
the north edge by another), the unit is still on its new move order about 50 px from the first spot at that moment.
- Reproduced with no browser and no disconnect (`tools/sim/server-arrival.js`, and the 2.13 investigation's replay of the same
  trial sequence on the real server with plain clients, 320 trials: no cut, close, silent and the plan's mix): at the arrival
  check the unit had arrived in 320 of 320 (2-59 px, every one off its move order); read 2.5 s after the follow-on order instead,
  8 failed with 48-56 px and order move: 2 with no disconnect at all, 1 close, 5 silent. Headless from the frozen server state of such a
  trial, 20 of 20 the same: arrived 20 px from the spot 1.7 s after the move; the follow-on takes 4.6-4.9 s, so 2.5 s after it
  the unit is 47-51 px from the first spot on its move order.
- Why only silent: the 4th move of the same unit in a battle (the 7th and 8th trials) is where the moves have drifted next to the
  rock, and with `--modes close,silent` those trials are always silent.
- Not congestion: with friends at the spot the unit stops at the edge of the crowd (world.js `arriveRadius`: 6 + 11 sqrt(n) px,
  here 19-31 px) and settles; with every unit near the spot removed it stops 2-3 px from it; 20 of 20 arrive within 1.7 s either
  way. Not test duration: the move had 7.5-8.7 s of simulation (silent more, not less); it needed under 2 s. Not reconnection: no
  simulation step runs while a seat is missing (G.t equal at the loss and the return), and the failure appears with no cut at all.
- Changed: `server-reconnect.js` takes the arrival reading before the follow-on order (the criterion is unchanged: within 40 px of
  the spot the game assigned, or off the move order and within 100 px), and prints where the follow-on has taken the unit as
  information. `tools/sim/server-arrival.js` is the dedicated movement regression: the same trial sequence on the real server
  with plain clients, cut none / close / silent, from pinned start seeds that include both detour starts; delivery (each order
  once, the dead-connection order never) and arrival are checked separately.

**The interval between `R.held` and `G.hold` (`tools/sim/server-hold-window.js`).** After a socket close, server.js `drop()`
sets `R.held` at once, but `G.hold` is only written by the next tick (up to 33 ms later), and a `'c'` is refused only when
`G.hold` is set. The test puts an order exactly into that interval (from a `close` listener that runs in the same emit as
`drop()`, before any tick) through server.js's own message handler. 40 trials a run (the first suite run, which still looked for
the interval from a setImmediate loop, missed it once: a tick came first and the order was refused by `G.hold`; the rerun 40 of
40):
- The other player's order in the interval: received with `G.hold` false, carried out once; the next tick holds, no simulation
  step until the dropped seat is back (G.t equal), and the order's effect is in the server state the resync sends. It is the same
  as an order that arrived a moment before the close. 10 of 10.
- The dropped player's order sent just before its close: arrives ahead of the close on the same connection, carried out once.
  10 of 10.
- The dropped player back inside the interval (its new socket open before the next tick: 10 of 10 in the rerun, 9 of 10 in
  development): its first order is carried out once; when a tick fell in between (1 in development) `G.hold` was on and the
  order was refused, as in any hold.
- Nothing is queued, so nothing can run twice: net.js never sends an order again, and the server carries out what it receives
  at most once. **No defect.**
- Observation (pending an owner decision, unchanged): `onMessage` does not check that a message came on the seat's current
  socket. After a takeover (the page rejoined before the server noticed the old connection had gone), an order still in flight on
  the old socket is carried out once when it arrives (10 of 10). Not a duplicate (net.js sends it once) and the snapshots carry
  the result, but it can arrive after newer orders from the new socket. Ignoring such orders would lose them instead.

### Connection ownership (Phase 2.15 A1, server only)

A seat (or a spectator's place) belongs to the socket that took it last. Every take (create, join, rejoin with the same gid)
raises `seat.gen`, and the socket's state keeps the generation it took (`st.gen`). `onMessage` checks `owns(ws, st)` first: a
socket that is no longer its seat's (superseded by a reconnect, or let go by drop, leave or removeSpec) changes nothing. Its
orders, lobby choices (setup, lobby, faction, team, mate), saves and loads, savequit, away/back, chat and marks, quit, watch, bye,
savereplay and loading progress are counted and dropped (logged for the first three and every hundredth); a ping is still answered
but does not count as hearing from the seat. Before this (Phase 2.14 A3, 3 of 3 trials) a late move on the old socket overrode the
newer one, and a stale `away` held the battle, a stale chat was relayed and a stale `bye` removed the seat (the scenarios in
`tools/sim/conn-ownership.js` fail 9 checks on the 2.14 server). The page is unchanged: a page's own reconnect already ignores its
old socket's close (`link !== L`), and two pages never share a gid (it is made per page), so two tabs are two players.
Command sequence numbers (ordering and duplicates across sockets) remain a written proposal pending a compatibility check.

## Release procedure corrected, version selection tool (Phase 2.13, 2026-12-21, docs and tools only, no game change)

- `docs/release-checklist.md` is now the one private release procedure: identifiers (candidate `rc/2.13`; the final candidate
  commit is the one the final regression ran on; the server commit is the release commit itself, since server.js reads VERSION
  from src/version.js), steps numbered by phase (P private, V version, C checks, D deployment, A after, R rollback) with a table
  mapping CLAUDE.md "Releasing" 1-7, and who may run each (AGENT or TAYLOR ONLY). The stale names (`rc/2.11` as the candidate,
  "moved to `rc/2.10`", commit `2956091e` as the release) and the old overlapping numberings are gone. The measured order (test build,
  then the server at once) differs from CLAUDE.md's listing order (5a before 6); CLAUDE.md is unchanged pending Taylor.
- The planned 2026.12.20 date passed: `2026.12.20` stays as the private candidate identifier. `tools/release/set-version.js` sets the
  version from Taylor's date (see tools/sim/README.md) and derives the rollback version (the next forward version).
- The health endpoint `/` reports `battles`; `/rooms` lists open lobbies only. The active-battle check is a manual step for Taylor.
- `ZIPS.sha256` (release-artifacts.py) has a byte count after each name, so plain `sha256sum -c` fails; verify with
  `awk '{print $1"  "$2}' ZIPS.sha256 | sha256sum -c -`.

## Per-phase profiler `?diagprof=1` (Phase 2.13, 2026-12-21, diagnostics build only, no game change)

Why: Taylor's RTX 5080 quick benchmark (physical 4K, Windows 150%, Auto scale) ran 57-79 fps in the battle scenes with Rebels
camera movement the lowest, against a long-term 120+ target. The quick and extended benchmarks give frame times only; this splits
each frame by phase so the real-hardware runs can say where the time goes. Opt-in; nothing in the game, its pictures or its
simulation changes.

- **On only with `diagprof=1` in the address** (`?diagprof=1`, or `#diagprof=1` in an artifact), in the diagnostics build or a
  developer's copy with diagnostics on. DIAG > "Turn profiler on (reload)" adds it. Without it `DiagProf` is null and
  `DIAG.prof` undefined: no wrapper, no observer, no timer; the benchmarks' windows return exactly the keys they did and the
  reports are unchanged (`tools/sim/diag-prof.js` checks this). The extended benchmark keeps the address across its reloads, so
  the flag carries through it.
- **Per frame** (diag.js `DiagProf`, hooked on `DIAG.frame`, battle frames only): the game's own update / draw / rest (ui.js),
  the simulation's parts (`DIAG.sim`: grid, units, collision, projectiles, path queue, production, AI and timers, effects), and,
  by wrapping the game's global functions once a battle exists, `findPath`, `processPaths`, `aiThink`, `launchGroups`,
  `revealAround` (fog of war), `drawUnit` split into infantry / vehicles / aircraft and by faction, `drawStructure`,
  `drawFoundation`, `drawTree`, `drawWater`, `lookSmoke`, `lookFxOver`, tree shadows; art.js `drawParts` (ground, crags, lists,
  trees, structures, units, effects, bars/labels/shroud, the WebGL hand-over and light pass); the sidebar and radar (ui.js
  `hudCost`); sprites made in play this frame (models.js `spriteMs`); a forced style+layout read of the page (the DOM work of the
  frame, done there instead of just after: the total is unchanged).
- **WebGL:** draw calls (instanced counted too), texture uploads (count, bytes, the six biggest by kind and size) and buffer
  uploads, by wrapping the context prototype's `draw*`, `tex*Image*`, `buffer*Data` (counting only). `DIAG.prof.trace(px)` /
  `traceTake()` (console, tests): the call stacks of uploads of at least `px` pixels.
- **GPU time:** gl.js `R.gpuMs` (EXT_disjoint_timer_query_webgl2, the latest reading, a few frames late). Without the extension
  the report says "unavailable" and the CPU-vs-GPU split gives no GPU share; nothing is estimated.
- **CPU vs GPU:** per frame, main-thread-bound when the frame's JS is 85% or more of its interval, GPU-bound (timer only) when
  the GPU time is; the rest "neither" (vsync, compositor, other tasks).
- **Pacing:** each interval in display refreshes (1x, 2x, 3x, 4x, 5+); the refresh period is the lowest median of 30-frame blocks
  seen in the session (the menu runs at the display's rate).
- **Long frames and GC:** PerformanceObserver `long-animation-frame` (duration, style/layout, render, top scripts) and
  `longtask`; heap falls over 1 MB in `performance.memory` (coarse in Chrome unless started with `--enable-precise-memory-info`).
- **Portraits:** `HTMLImageElement.decode()` calls and time to resolve, the portrait MB held (`Portraits.decoded`).
- **Resolution, kept apart:** CSS window, `devicePixelRatio` (Windows scaling x browser zoom: not separable in a page), screen and
  the physical estimate; the game canvas and the WebGL canvas in device px with the game's own DPR (ui.js `autoRes` steps it to
  1.25 and 1 on a computer when over 25% of frames take over 25 ms), gl.js render scale, lighter light (`LITE`) and HD frame, per
  frame and counted (a change inside a window shows as two entries); the HUD: round, scale setting, `--hk` factor, sidebar px,
  and `hudScaleInfo()` where it exists.
- **Overhead:** each timed wrapper call is two `performance.now()`; `calib()` measures one and the report gives the estimate per
  frame (headless ~1.4 ms on a loaded 4-CPU box; on a desktop far less). FPS from a run without the flag stays the reference.
- **Reports:** each benchmark window carries `.prof` (JSON and the extended run's download); the quick report adds a few lines
  under each scene and the extended report a PER-PHASE PROFILE section, only when the flag is on. DIAG > "Profile the battle 10 s"
  profiles whatever is on screen and copies it.
- **Findings (Phase 2.13, SOFTWARE RENDERING, relative only; hardware confirmation pending):**
  - Rebel pictures are not in the baked sheets (bake-sprites.js bakes allies and soviets only). About 620-645 are rendered in play
    in the first ~16 s of a battle with a Rebel army, within `SPRITE_BUDGET`. Drawing a Rebel unit then costs 2-2.7x.
  - In the benchmarks' order (Allies, Soviets, Rebels in one page), the Rebels battle draws with about twice the WebGL draw calls
    and texture binds of an Allies battle after the same history (438-459 calls, 610-643 binds, against 277-291 and 249-317).
    Fresh pages do not show this.
  - The water's two scratch canvases are refilled and uploaded every frame while the camera moves (their key is the exact box),
    against once per battle step when still.
  - Taylor's 4K run: the display runs at 240 Hz (frame times are whole 4.17 ms steps). It measured full resolution and light:
    autoRes and the lighter light could not engage at those frame times.
- Findings and the hardware measurement plan in full: the Phase 2.13 performance report (scratch `p213/perf/REPORT.md`).

## Engine savings (`SIMOPT`) and memory between battles

From the private engine work (Phases 0E to 0H). The battles are the same, step for step; only the work is less.

- **Simulation** (`SIMOPT` in `world.js`, all on): `kindIdx` (structures and units in lists of their own: `ENT('bld')`, `ENT('unit')`),
  `sepReuse`, `sepFlat` and `sepSoA` (unit separation without new Maps and arrays every step), `fxInPlace` (ended effects taken out in
  place), `unitShape` (every unit and structure has its later fields from the start, as `undefined`, so they share an object layout).
- **Memory** (browser only): `modeldrop` and `housepics` in `art.js` (the last battle's village house models and pictures go when the
  next one starts), `ghostFree` in `gl.js` (the buffers of the land past the map's edge and the patch texture are deleted).
- **Rules when changing `world.js`:** `G.entities` grows by push or is replaced whole, never changed in place. Never test an entity's
  field with `in`, `hasOwnProperty` or a key count: use `=== undefined`. `tryMove` may write only `x`, `y` and `wire` on a unit
  (`sepPairsSoA` reads the rest once a step). `G.entities.filter(...)` is always right in place of `ENT(...)`, only slower.
- **After any merge that touches `world.js`:** `node tools/sim/engine-release.js <repo>`.
- **Going back:** `SIMOPT_ON = false` in `world.js` (everyone, next release); `?simopt=0` in the address (one device); `RH_SIMOPT=0` in
  the game server's environment. For memory: `?modeldrop=0`, `?housepics=0`, `?ghostfree=0`. Saves, replays and online play are the same
  either way, and mixing is safe.

## A Bridge Too Far: one fixed layout (contributor's change by JGFortanelli, branch `friend/bridge-fixed-layout`, both modes)

A Bridge Too Far rolled new shorelines, woods, rocks and hills every battle. The owner agreed to one layout in all modes. Start positions,
ore, gems and bridges are where they were.

- **`layoutSeed`** on the `MAPS` entry: `genMap` and `makeHeights` make the land from it, the same every battle. `G.seed` is now the seed
  of the land (what `groundSeed` and `groundKey` read) and `G.battleSeed` the battle's own (start positions, wind, storms); on every other
  map they are equal. `mapFixed(id)` says whether a map's land never changes, so its ground can be baked.
- **The pick:** 3,670 seeds were compared headless. Only about 15% left any way round the lake ends, which the map's description promises.
  The chosen seed has room for an army at both ends and about as much high ground near the crossings on each side.
- **Old battles keep their land:** a saved game has its own `G.seed`; a replay's header and the game server's `start` message carry `land`
  (a replay without it, from before, uses its battle seed).
- **The server needs this change too** (it makes the land), so it goes out as a normal release with a server deploy.
- **Baked ground:** `tools/bake-ground.js` now includes this map. It uses the Copper Bluffs art, so rebake it with `BASE=<http url>
  ONLY=bridge`, then `tools/bake-etc.js`. No HD ground (painted live). The hidden menu world never fetches these sheets (`newGround`).
