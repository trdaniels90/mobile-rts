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

## RA2 detail across the game (branch claude/ra2-models only, 2026-11-28, looks only, both modes)

- **Owner:** "get everything in this game to red alert 2 fidelity" (units, buildings, ground, trees, civilian buildings). Kept on
  `claude/ra2-models` until all of it is done (owner's rule).
- **Automatic pass** (models.js `ra2Auto`, from `model()`): every HD model (the HD bake) not hand-detailed (`m.ra2`) gets panel
  seams and rivets on metal, pour lines and grain on concrete and rough surfaces, links on tracks and tyres (`RA2_TRACK` colours),
  then `vweather`. Classic models untouched.
- **Trees** (`treeModel`, fine kit): leaf clusters over dark cores, lit toward the top and the sun; pines in ragged drooping tiers.
  The trees are not in the sprite sheets, so with HD on `buildScenery` builds them at 4x (`fineModel`, VModel `fi`) and draws them
  at HD.K (`renderFine`, as the bake's hd-vox). Costs a moment at the first battle.
- **Village houses** (`houseDetail`, HD models only): tile courses, slate, thatch strands, fine brick, coursed stone, damp plaster,
  sills, lintels, glazing bars, a panelled door, gutters.
- **Hand-detailed so far:** Heavy Tank, Soviet War Factory, Grizzly (skirt bolts, wheels under the skirts, lights, stowage, cupola,
  smoke dischargers, muzzle brake, stars), Ore Truck (hubs, grille, mirrors, beacons, exhaust, rails, ladder, bin ribs).
- **From the owner's reference shots (six RA2 screenshots, 2026-11-28):** dark sprite edges (art.js `edgeDark`: the HD bake, HD
  sprites made in play, `renderFine` trees), flatter yellow-green grass, deep blue water, soldiers at `INF_SCALE` 0.85 (owner:
  "yes make soldiers bigger"; was 0.65; muzzles and aim heights follow, so the server must run the same version), crags (look.js
  `cliffPic`): warm grey-brown rock, vertical streaks, cracks, mineral stains, ledges that catch the light with snow (winter) or moss
  on them; faces kept off the palest tones so stepped plateaus stay readable. Every ground vehicle dressed by scanning its hull
  (`dressHull` / `dressTurret`: lights, hooks, grille, rivets, stowage, periscopes).
- **Second set of references (2026-11-28):** temperate crags are orange sandstone (`ROCK` in cliffPic) with deep vertical grooves
  (lit ridges, shadowed gullies); winter crags stay grey-brown with snowy ledges. Snow ground has grass showing through in ragged
  patches (art.js groundPixels, snow). Noted for later: RA2 asphalt roads (double yellow line, edge lines, kerbs, pavements), modern
  city buildings (office blocks with window grids and rooftop units, brownstones, planters) for an urban map.
- **Crags like RA2's plateaus (owner's third set of references, 2026-11-28: "I don't want all the hills to look like this. But I
  want the maps that do have areas that are supposed to be cliffs to look like this"; gameplay changes would be for both modes):**
  look.js cliffPic: the top only at the crag's real top (was every column's top, which streaked sloping faces green), the field's
  own green on it, a ragged grassy rim hanging over the edge (`lip`, at most 12% of the crag's height) with a dark line of shade
  under it, bare faces (no moss: pale sandstone ledges; snow stays on winter ledges), scree at the foot. Rolling hills unchanged.
  Not done: ramps up onto crags (gameplay; Lakeside's mesa already has one), the mesa's own rim drawing.
- **"Their cliffs and ground textures just look more real" (owner, 2026-11-28):** grass is now natural olive (`GRASSN`, blended
  smoothly between tones, not picked from a few: the banding looked artificial) with noise at four scales, dry yellow-tan patches,
  dark clumps and specks of bare earth; crag rock is blended smoothly too and has big forms (buttresses and bulges lit on their sun
  side), and crag tops the same olive.
- **3D rock (owner: "Do proper 3D rock", 2026-11-28):** look.js `cliffRock3D` (`CLIFF_3D`): each crag cell is a voxel model (K small
  voxels per world px) built from the crag's smoothed height field over the cell and a margin, every voxel's column height looked up
  through a 3D noise warp stretched up the face (`rockNoise`: buttresses, gullies, bulges, overhangs; flat tops stay put), coloured
  as sandstone strata with streaks and stains (snow on upward-facing rock on winter maps), grass on top with a ragged lip, scree at
  the foot; rendered by renderVox (its sun, normals, ambient occlusion). The margin's rock is `M_GHOST` (voxel.js: solid for light
  and shade, never drawn) and each cell overlaps its neighbours 3 px, drawn without the sprite outline (`noEdge`), so cells meet
  without seams. Also fixed: `big` (a ridge's height factor) blended between cell middles (it stepped at cell edges). cliffPic
  keeps its old column drawing for the shadow only. Cost: ~4 ms a cell, ~21 ms in HD (baked for fixed maps; in play at most one
  past the frame's time).
- **Every structure dressed (models.js `dressStructure`, HD models; from the owner's RA2 base shots):** hazard bands on the pad's
  two camera-side edges, framed and barred windows with a lit top row, rooftop clutter (AC units with fan grilles, vent stacks)
  on wide flat roofs, railings where the main roof drops away; Allied structures' greys lifted toward RA2's silver-white.
  Village houses (`Shv`) excluded. Hand-detailed ones (m.dressed / m.ra2) skipped.
- **Soviet structures (owner: "Do it", 2026-11-28):** `dressStructure` gives every Soviet structure light warm concrete (greys
  lifted toward 206, 198, 184), a red brick base course with mortar on its walls 2 to 6 px up, and richer red trim.
- **Soviet Barracks redesigned (owner, 2026-11-28):** after several tries (a pitched-roof hall, "looks more like a house"; a
  blockhouse; two attempts from reference shots, the last "still looks terrible"), the owner asked for our own design.
  lookstructs.js `barracks_soviets` is a military academy in a monumental style: symmetrical, light concrete, flat roofs behind
  parapets with red bands; a stepped tower over the entrance crowned by a gold standing star, red banners down its front; two-storey
  wings with pilasters and window bands (some lit); a taller rear block with a mast and beacon; a recessed portal up four steps (the
  door at the old place, x 19-29, y 42-44, z 1-10) under a lintel with a red plate, lamp posts. Banner rods (bannersV).
  Owner: "Needs a hammer and sickle": a gold hammer and sickle (`hammerSickle`, drawn from shapes, our own) on a big red panel
  framed in gold on the tower's front (the tower raised to 28 so the panel sits above the banner rod at z 16), and smaller ones on
  the lintel's plate and the banners; the gold star stays on top. Owner: "It looks more pixelated than the others": its large flat,
  high-contrast faces (white cornices, big lit windows) showed the voxel steps where the others' texture hides them; now its concrete
  has grain and stains, softer cornices, fewer and dimmer lit windows, stronger weathering (vweather 0.85).
- **Soviet Construction Yard (owner: "Keep going with the RA2 upgrade", 2026-11-28; our own design):** lookstructs.js `cy_soviets`
  in the barracks' monumental style, sharing its parts (`sovKit`: colours, hammer and sickle, star, concrete blocks with red bands
  and parapets, window rows with pilasters): a long two-storey hall, a workshop annex at the back right, a tall stepped command
  tower at the back left with a red panel bearing a gold hammer and sickle and a gold star on top, the great gate (x 22-50, y 50-54,
  z 3-14) under a lintel with a red plate and hammer and sickle, hazard jambs, gate lamps, pipework, floodlights, the apron's hazard
  bars. Kept: the lattice crane (pivot (64, 3.5) at 43; SPINNERS, CRANE_HOOK), banner rods (bannersV 'cy'), footprint.
- **Soviet Power Plant and Advanced Power Plant (owner: "keep going with the RA2 upgrade"; our own designs, same style):**
  lookstructs.js `power_soviets` / `apower_soviets` (they replace the Blender models of models.js in the look): hyperbolic concrete
  cooling towers (`sovCooling`: red and white bands at the top, rain streaks, struts) whose open tops are the smoke points
  (models.js plantStacks soviets: power (14, 14) at 39; apower (16, 18) and (46, 18) at 39), turbine halls and a control block
  (sovKit), red panels with a gold hammer and sickle, a gold star over the advanced plant's raised central block, transformer
  yards (`sovTransformers`: fence, finned transformers, insulators), pipes, masts with beacons.
- **Soviet Ore Refinery (our own design, same style):** lookstructs.js `refinery_soviets`: a processing hall (sovKit) with a red
  hammer-and-sickle panel, the truck bay in front of its middle (hazard pad, a hopper on legs, a conveyor into the hall), two
  red-and-white banded stacks whose tops are the smoke points (plantStacks soviets refinery: (54, 12) at 51, (66, 14) at 43), round
  ore silos with conical tops and a gantry, a glinting ore heap, a gas flare at the old flare's spot (5, 6, up to 56), banner rods.
- **Soviet Radar Dome, Outpost, Service Depot, Airfield (owner: "Do the rest of the Soviet buildings"; our own designs, same
  style):** lookstructs.js `dome_soviets` (command block with a hammer-and-sickle panel, the dish's pedestal at (22, 28) up to 18:
  SPINNERS dome, banded lattice mast), `outpost_soviets` (command post ringed with sandbags, panel, mast, the flag pole at
  (38, 10)), `depot_soviets` (repair hall, the door to the pad at x 24-48 y 38-40 up to 15, red gantry crane, parts store, fuel
  tank, booth), `airfield_soviets` (apron and the four parking stands left open: world.js AIRFIELD_SPOTS; a control tower with a
  glazed cab, panel and beacon, a ribbed concrete shelter with a red band and a gold star).
- **The rest of the Soviets (owner: "Do the rest of the Soviets"):** `tech_soviets` (models.js SOVIET.tech plus a red pediment with a
  gold hammer and sickle over the portico, red bands on the towers, beacons), `helipad_soviets` (the four pads as before; a central
  control post with a glazed cab, panel and mast), `tesla_soviets` (concrete plinth with red bands and a plaque, insulated legs, a
  steel column wound with copper rings and three discs, the glowing sphere at the bolt's point: world.js (12, 35) at 50; on the
  footprint's back cell, owner: "why does it have a box behind it" / "come up with your own design": a capacitor bank, three
  glowing blue cores in open steel cages on a red-banded cradle, capped with insulators, heavy cables arcing into the coil's plinth),
  `ftur_soviets` (redone at the owner's request: a round armoured concrete tower with a flared, hazard-banded base, firing slits,
  red bands and a riveted collar under the head's ring: HEADS ftur (12, 13) at 25; two pressurised fuel tanks on legs behind it,
  their fuel lines spiralling up the tower; ladder, plaque, gauge cabinet), `sam_soviets` (sunken revetment round the launcher at HEADS sam (24, 12) at 3, red-banded walls,
  sandbags, a radar mast, a reload rack, a small bunker). Every Soviet structure is now redesigned. Owner: "The defenses don't need the hammer and sickle": the Tesla Coil, Flame
  Tower and SAM Site carry none (their plaques removed; the SAM keeps a small red-banded ammunition bunker).
- **RA2 vehicle look (owner's reference shots of two RA2 Soviet tanks, 2026-11-28: "This is the type of graphical fidelity I'm
  expecting for the vehicles"):** chunky, readable at ~40 px, bold clean shading, a khaki body with the side's colour only on
  panels, little fine wear. The Heavy Tank is the sample: `KHAKI` body (models.js), red track guards, hull-flank panels, engine
  hatch and turret skirt, the white flank stars removed, weathering cut (vweather 0.9 to 0.35 / 0.8 to 0.3). Note: the all-red
  Heavy Tank was the owner's earlier pick (HEAVY_RED); this replaces it on claude/ra2-models only. Then (owner: "Do 1 [a taller
  hull]. It also looks blurry"): the hull stretched up 1.6 px (models.js `vStretch`: everything from z 4.2 up moves up, that layer
  extruded), its turret raised to match (data.js htank `tz` 6 to 7.6: muzzles and shot heights follow, so the server must match);
  every HD picture is sharpened (art.js `sharpenPic`, an unsharp mask over opaque pixels, amount 0.7, run by edgeDark: the HD
  bake, HD sprites made in play, trees).
- **Mammoth Tank in the RA2 look (owner: "Now do the mammoth tank"; our own design):** models.js `mammothHull` / `mammothTurret`
  rebuilt with the fine kit: track pods with armoured skirts (sloping in), road wheels under them, red tops, panel joints and bolts;
  a khaki central hull with a red glacis band, headlights, a grille and a red rear hatch, stretched up (vStretch 3.2, 1.4); a big
  khaki turret with a sloped front, red flank panels, four-tube missile pods with red tips on both sides, a cupola with periscopes,
  twin long guns (fume extractors, slotted muzzle brakes), two red-tipped aerials. data.js mammoth `tz` 4 to 5.4 (the server must
  match). Same boxes.
- **The rest of the Soviet vehicles (owner: "Do the rest"):** models.js `ra2SovietVehicle`, from `model()` for every Soviet vehicle
  hull and turret (keys T J Q F M R W V t q m with 'soviets'; classic and HD): every Soviet team colour (all three team variants and
  HEAVY_RED) turns to the matching `KHAKI` tone, and a band of red is laid on the side faces between 35% and 75% of the height the
  colour covered. Hand-made models (`m.ra2`: Heavy Tank, Mammoth) are left alone. ra2Auto's weathering is 0.3 on these (was 0.6).
  Tesla Tank, V2 Rocket Launcher, BTR, Mobile SAM, MCV, Ore Truck.
- **Moving treads and tyres (owner: "I want all tires and tank treads to move"; HD only, looks only):** models.js `TRACK_ANIM`,
  `TRACK_PHASE`, `TRACK_PHASES` (3), `TRACK_DRAWS`: every ground vehicle's hull is drawn in three frames, its track links and tyre
  tread (ra2Auto's `RA2_TRACK` colours, now with the Grizzly's '#1c2033' and stronger light and dark links; the Heavy Tank's and
  Mammoth's own link patterns) shifted a third of a link each (hull keys '~p1', '~p2'; model() sets TRACK_PHASE from the key while
  it builds). hullSprite picks the frame from the distance along the heading (1.2 px a frame), so they roll while driving and stop
  when it stops; the extra frames share frame 0's shadow (not baked twice). The HD bake bakes them (tools/bake-sprites.js;
  hd-vox.js turns TRACK_ANIM on); art.js turns it on with HD. Classic sprites: one frame, as before.
- **Vehicles rebuilt by hand (owner: "And rebuild the vehicles by hand"):** models.js kit `ra2Tracked` (track runs with moving links,
  road wheels, armoured skirts sloping in with a red top band, a khaki hull with a sloped glacis and red band, headlights, tow
  hooks, a rear grille, a red hatch) and `ra2Wheeled` (big tyres with moving tread and hubs, mudguards, a khaki hull boat with a sloped
  bow and a red side band, lights); `sovB` / `sovP` (KHAKI and HEAVY_RED for the Soviets, the palette otherwise). Rebuilt: Tesla
  Tank (`teslaHull`; `teslaTurret`: armoured drum with a red skirt, a steel dome wound with copper, the glowing cap where the bolt
  leaves, insulators, aerial), Mobile SAM (`msamHull` with an equipment box; `samTurret`: turntable, raised four-missile box with red
  tips, radar dish), BTR (`btrHull`: four axles, doors, vision blocks, hatches, trim vane, water-jet; its turret as before), V2
  (`v2Model`: wheeled chassis, armoured cab; its rail, ram and rocket as before), MCV (`mcvModel`: four axles, a ribbed container with
  red bands and hazard ends, a cab, the yellow crane; Allied MCVs in their palette). Earlier: Heavy Tank, Mammoth, Ore Truck.
- **Vehicles that drive, not slide (owner: "it looks like tanks and vehicles just slide around ... They need to look like they
  actually drive"; looks only):** art.js `driveFx` (per vehicle, in a WeakMap, not saved): smoothed speed and distance driven; a
  suspension bob (two sine waves on the distance, up to ~0.6 view px, growing with speed) applied to the hull and turret; pitch
  from acceleration (the turret rocks forward on braking, back when pulling away); dust puffs from behind the running gear on open
  ground (not water, fords, bridges or roads; white on snow), rising and fading over 1.1 s, drawn under the vehicle. Track links and
  tyre tread are 1.5 px now (were 0.75: too fine to read at normal zoom), the tread frame advancing every 1.5 px driven.
  Then (owner: "still look like they're floating"): the bob moved the cast shadow with the hull, lifting it off the ground. Now the
  cast shadow stays at the vehicle's own spot (drawn twice: darker, as RA2's) and only the hull and turret ride the suspension, the
  bob is a third of what it was, and a soft dark contact shadow lies under each vehicle (`contactPic`: an oval drawn through the
  view's own transform for each facing and size, blitted like a sprite with `_shade` so the WebGL renderer draws it; an ellipse
  drawn on the ground canvas was dropped by gl.js). tools/bake-sprites.js frees each sheet's pictures and models before the next
  (with the tread frames one page ran out of memory: a crashed bake once committed a broken HD set, restored in 3fbad46).
- **Riding the terrain (owner: "They need to ride the terrain like they have actual physics"; looks only):** driveFx reads the
  raised ground's lift (look.js gLift, view px) under the nose, tail and both sides; the slope it wants (half the nose-tail and
  side-side differences) plus small jolts on rough ground at speed is reached through a damped spring (K 90, C 11: it overshoots a
  little and settles), per vehicle. blit shears the hull and turret together about the hull's spot (`g._tilt` {a, c}: y' = y +
  a (x - x0) + c (y - y0), solved from the nose and right-side screen vectors so those points rise or sink by the tilt; clamped to
  0.6); the cast and contact shadows stay flat. Measured on Crossroads Village's steepest slope: nose down to 9 view px below the
  tail going downhill. Then (owner: "Remove the dust smoke and the turrets shouldn't be moving up and down and all over the place
  when going down slopes"): dust off; no suspension bob and no braking or acceleration rock (the turret rides rigidly on the hull);
  the slope spring critically damped (K 40, C 2 sqrt K: eases onto the slope, no swing), no jolts, the shear capped at 0.25.
- **Vehicles as real 3D models (owner: "Draw all vehicles as real 3D models"; looks only, both modes; WebGL only, ?vox3d=0 for the
  pictures):** src/vox3d.js builds each ground vehicle's hull and turret at `VOX3D.D` (2) small voxels per world px with a copy of
  the HD bake's model class (swapped in only while building; dressed by models.js model() as the HD sheets are), keeps only its
  surface (voxel.js surfaceOf: position, smooth normal, ambient occlusion, colour, material). models.js `vehParts(u, pal)` gives the
  hull and turret keys and builders. art.js drawUnit, when drawing through the WebGL recorder (`g.vox`), records the vehicle (its
  spot, heading, slope pitch and roll from driveFx: the ground's lift divided by `HILL_TILT` 2.5, as the hills are drawn 2.5x their
  height, capped at 0.32 / 0.26 rad; the turret's turn, height turretZ, offset and recoil) instead of blitting pictures; the cast
  and contact shadows and muzzle flash as before. gl.js `voxPass` (in drawRec, in order with the pictures) splats each surface voxel
  as a square point lit as renderVox lights it (sun in the view-turned frame, AO, metal and glass highlights, glow), its depth that
  of the ground point under it plus a little for its height, depth-written so the model hides itself correctly and hills in front
  hide it; points 1.9x a voxel's size (no gaps). About 200,000 points a frame with ~37 vehicles in view (desktop, swiftshader: fine);
  not yet measured on a phone. Not yet: tread animation on the 3D models (they use frame 0), the dark sprite outline.
- **Bake sizes (3D rock):** cliffs/ 24 to 44 MB, cliffs-hd/ 75 to 148 MB (fetched per map; HD only when HD is on).
- **Still to do:** every other unit (vehicles, aircraft, infantry) and structure by hand, snow and fen ground, crags.

## Red Alert 2 ground (branch claude/ra2-models only, 2026-11-28, looks only, both modes)

- **Owner:** "do the ground terrain next, look up red alert 2 ground textures for reference, get to that exact detail". Studied
  how RA2's temperate tiles read (60 x 30 tiles; green, rough, sand and pavement LAT transitions); nothing copied.
- **art.js `groundPixels`, temperate maps only (`RA2`: not snow, not fen):** brighter, saturated `GRASS` (6 tones) in clumps (`N0`,
  a 5 px noise) with light tufts, the blade tile kept; rough patches (`ROUGH`, from slow noise) with pebbles; a few yellow and
  white flowers; warm tan `EARTH` with stones; a dry, trodden rim where grass gives way to dirt; paler `SANDS`, brighter `WATER`.
  `pebble` / `stoneOn`: stones lit from the upper left with a dark rim and a shadow below-right (inside groundPixels, so the
  workers have them). look.js `concreteDecal`: the worn ground round structures is warm tan with stones (fen maps as before).
- Rebaked: `grounds/`, `cliffs/`, `cliffs-hd/` (their checks hash art.js).

## Red Alert 2 detail: the fine kit, Heavy Tank and Soviet War Factory (after 2026.11.26.5, not released, looks only, both modes)

- **Owner (2026-11-28):** "do the heavy tank and war factory, looks only. try to get exactly to red alert 2's detail" (a sample; the
  rest follows if the owner likes it). Original designs only; the owner's own designs kept (silhouettes, colours, anchors).
- **Why ours looked plainer:** RA2 builds about 43 voxels per cell and paints detail in; our models were boxes on the 24-per-cell
  design grid, and HD graphics (tools/hd-vox.js, 4x) only rounded the curves. The detail has to be designed finer than a voxel.
- **The fine kit (models.js, after shadeInt):** `vfill` (a box in world px with fractions, cut by `test(x, y, z)`), `vpaint` (repaint,
  `skin` = surface only), `vcyl`, `vprism` (a polygon blended to another: sloped armour, faceted turrets), `vrivets`, `vweather`
  (dust low down, lit top edges, streaks, a faint mottle). On an HD model (`m.vd` small voxels per world px) it fills the small voxels
  (a quarter pixel), on an ordinary one the whole voxels whose centres are inside: same shapes, the finest detail drops out (classic
  sprites look much as before). Works with every VModel method, so a model can mix the two.
- **Heavy Tank (`heavyHull` / `heavyTurret`, models.js; replaces the BLENDER:htank block, so tools/blender/htank.py is out of date):**
  track links, six road wheels a side, toothed sprocket and idler, fenders with tool boxes, a jack block and a tow cable, sloped
  glacis with guarded headlights, vision block, spare links and tow hooks, engine grille, exhausts, fuel drums, panel seams and rivet
  rows; turret: the same shield outline, a cast mantlet, thicker twin guns with fume extractors and slotted muzzle brakes, ringed
  hatches with hinges and periscopes, smoke dischargers, searchlight, stowage rack with tarpaulin, grab rails, vent dome, the white
  aerial with its red tip, a white star on each flank. Same boxes and anchors (muzzles x 14, `tz` 6).
- **Soviet War Factory (lookstructs.js `factory_soviets`):** brick base course, precast panels with joints, pilasters with caps, the band
  with a white pinstripe, steel-framed windows (a few panes lit), corrugated vault with trusses, rust, glazed ridge, catwalk, turbine
  vents, a round star window in the east gable, ladder, the door in an I-beam frame with fine hazard stripes, rivets, beacons, lamps
  and a star plate, stacks with bands and ladder rungs, a pipe run with valves, a transformer, chevrons on the apron. Anchors kept:
  door x 20-52 / y 44-46 / z 1-16 (factoryDoor), banners (bannersV), stacks (60, 8) and (66, 8), footprint.
- **Previews:** `node tools/look/model-preview.js <repo> <out.png> <type> [faction] [hd 1/0] [scale]` (env `PICK` facings for units).
- **Limits:** the detail shows with HD graphics on (2 px per world px; a tank about 50 px across, as big as RA2's). Classic keeps
  the 1 px sprites. RA2's own art is crisper (hand-finished 8-bit pixels); ours is soft-edged. Sheets rebaked (classic, HD, normals).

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
  after the units. These trees never burn (owner: keep it so). `clampCam` keeps the screen's middle up to `EDGE_KEEP` (8)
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
- **Deploying the game server:** the environment's setup script installs `flyctl` (in `~/.fly/bin`) and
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

- **Sniper** (`sniper` in UNIT_DEFS, Allies, Barracks, $700, 60 health, speed 30, sight 9; `upgrade: 'sniper'`, research "Sniper program"
  $1500, 60 s at the Tech Center). Owner: at most 5 on the map at a time: `max: 5` on the def, `unitCount` (world.js) counts alive ones,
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
- **Computer** (ai.js): researches the Sniper program like other upgrades; when it can, 12% of infantry picks (30% against infantry) are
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
Released in 2026.11.29.2 (test build, server). The owner's claude.ai artifact cannot serve `.etc` files (publish_files
refuses the extension), so there the manifest says `etc` but each fetch fails and the phone compresses as before: the fix
reaches the test build (GitHub Pages serves them) and the Windows app, not the artifact.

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

### When the card closes (V13 Phase 3, 2026-12-03, terrain integration branch, both modes)

The card used to close 3 s in (`LOAD_MAX`) once frames had been smooth for 0.6 s, even with this battle's unit sheets still
loading; they were then decoded in the first seconds of play (the stalls just after the card). Now (ui.js `loading`):
- **Essential parts:** the unit sprite sheets in this battle's colours (`SpriteSheets`), **the HD vehicles in every side's
  colours** (`RHVeh.prepare`, called from `newGround`), the ground (or the resident compressed ground), crags, resources,
  bridge, generic pictures. Nothing else is waited for (other maps, the other renderer's levels, cameos).
- **`RHVeh.prepare(teams)`:** for each vehicle package a faction in the battle uses, once its files are in, decodes it once and
  makes each side's set at the level `frame()` will ask for now (WebGL's frame resolution; 1 for the 2D way), one set per
  yield, then closes it. Before, a side not in a package's own colours (a teammate's green or amber, a second Soviet side) had
  its sets made on the main thread during battle (`frame` -> `fetchSets`). A package that fails is skipped (voxel, as before).
- **Closing (`GLR.loadInfo.why`):** `ready` (all in, frames smooth for `SETTLE_MS`); `unsettled` (all in, frames still late
  `SETTLE_AFTER` 8 s later, 20 s in a lobby); `stalled` (no progress for `STALL_MS` 20 s: the battle starts without the part,
  named in `missing`); `cap` (`LOAD_CEIL` 90 s while still moving). Failures are listed in `loadInfo.failed` (sheets,
  vehicles) and count as done. `loadInfo.veh` gives the vehicle sets made and their time; `stages.vehicles` when they were in.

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

## Red Alert 2 style vehicles and imported voxel models (2026-11-29, not released, looks only, both modes; a test setting, off by default)

- **Asked (owner, 2026-11-29):** vehicles drawn in RA2's voxel style, with VXL/HVA support or an equivalent: hull, turret
  and barrel turning apart, fixed iso camera, RA2-like low-resolution light, faction colours, directional shadows, no thick
  outline, custom models, fast enough for hundreds of units. The game already drew vehicles from voxel models pre-rendered
  per facing (32) with a separate turret, so this builds on that rather than a real-time 3D renderer: the pictures are
  made once per model, facing and colour and then are only drawn, so hundreds of units cost the same as now.
- **Setting:** Settings > Graphics, "Vehicles: classic / Red Alert 2 voxels (test)" (vxl.js `VOX_STYLE`, `setVoxStyle`,
  localStorage `rh-vox`; `?vox=ra2` / `?vox=classic` in the address wins). Changes at once.
- **RA2 look (`renderVoxRA2`):** renderVox's projection and painter's order (same picture size, so gl.js `nrmPic` gives
  the matching normal map), lit by `RA2_LIGHT` (higher, from the upper left) with ambient 0.56 + diffuse 0.62, normals
  snapped to `RA2_NORMALS` (244) directions spread over a sphere (original, not RA2's table), light in `RA2_BANDS` (14)
  steps, colours on 6 bits a channel, ambient occlusion halved, one sample per pixel (hard edges, no part-see-through
  pixels) and no darkened rim. The hull's cast shadow includes its turret at the pivot (`turretShadowOf`), turned with the
  hull; it falls along the scene's sun (voxel.js `SHADOW_DX/DY`) like everything else's.
- **Guns apart (`splitTurret`, `barrelSprite`):** a tank turret's gun is its thin front part (each slice across at most
  30% of the fullest). RA2 style only, tanks with `barrel` 6 or more, not the Tesla Tank or Mobile SAM (Heavy Tank: its
  short twin guns are not thin enough and stay on). art.js `drawUnitBody` draws the gun before the turret when it points
  away from the camera, after it otherwise; on firing the turret moves 0.3 of the usual kick and the gun 1.3. Wrecks and
  thrown turrets keep their guns on (`BURNT`). `barrelPitch(u)` (`u.bpitch`, or an import's `pitch`) raises the gun in 5
  degree steps (`pitchModel`).
- **Imported models:** `voxels/<name>/model.json` + VXL/HVA/PAL or MagicaVoxel `.vox` -> `node tools/import-voxels.js
  <repo>` -> `src/voxmodels.js` (`VOX_IMPORTS`, by unit type; `--check` says if it is stale). Drawn in both styles; the
  remap range (16-31 by default) takes the side's colours (`remapColour`), so team colours work. `fit` scales to the
  unit's `size.len`. `tools/export-vxl.js <repo> <type> <folder>` writes any of the game's vehicles as VXL (team-coloured
  voxels found by building the model in two palettes), a starting point for modders. File layout: `tools/voxel-formats.js`;
  how-to: `voxels/README.md`. VXL normals are not read (worked out from the shape) and are written as 0.
- **Not touching models.js / voxel.js:** vxl.js wraps their globals (`renderVox`, `facingSprite`, `hullSprite`,
  `turretSprite`, `turretZ`) so the baked sheets' hash is unchanged. RA2 pictures are under keys starting `%` and are not
  baked: they are rendered while playing within the sprite budget, and art.js's warm-up makes a battle's types (and guns)
  in the background. Every vehicle at 32 facings: about 0.3 ms a picture headless, the same as classic. If it becomes the
  default, bake a `%` set (a `--ra2` pass in bake-sprites.js) so phones do not render them. Once `VOX_IMPORTS` has
  entries, bake-sprites.js hashes voxmodels.js and vxl.js too (imports are baked with the classic sheets).
- **Test:** `node tools/sim/vxl-test.js <repo> [sheet.png]`.
- **Allied Medium Tank V2 (owner's package, 2026-11-29, `voxels/mtank/`):** three MagicaVoxel files (hull 40x24x12, turret
  22x16x14, barrel 23x5x5), the package README (pivots) and `approved_concept.png`, the owner's master reference. Replaces the
  Medium Tank's look only (stats unchanged), in both vehicle styles. Placed by `pivots` (hull 19,12,11; turret 10,8,0; barrel
  on the turret at 20,8,4; barrel's own 0,2,2): the turret turns 1 voxel behind the hull's middle, 11 up. `fit`: 24 px long
  (scale 0.63, the old tank's footprint). `remapBy: "colour"`: its team panels are painted at indices 18-19, which RA2's
  rule makes our lightest step; by brightness they take the side's main colour, as in the concept.
- **Imports rendered at their scale (`importOpts`):** the model keeps every voxel and is rendered with renderVox `scale` and
  `fit` (as soldiers are), so detail is not merged away voxel by voxel. The hull's turret shadow is in the import's voxels.
- **RA2 light retuned for the tank (after comparing with the concept):** ambient 0.5, diffuse 0.6, metal highlight
  pow 28 x 0.3 (was 0.56, 0.62, pow 10 x 0.32), so flat tops are mid grey and highlights catch bevels, not every top.
- **Scale against the concept:** the concept is drawn about 4x the game's size (its tank ~110 px long, ours 24 at
  zoom 1), so its wheels, grilles, emblem and antenna cannot show at gameplay zoom; HD graphics (2 px a game pixel) helps.
  Differences left for the owner to decide: the turret's straight sides (the concept's slope), dark road wheels (dark grey
  on darker grey), no emblem in the files.
- **Before a release:** rebake (`bake-sprites.js`, then `--hd`, then `bake-normals.js`): the sheets' hash now includes
  voxmodels.js and vxl.js, so `--check` reports them stale until then; meanwhile the new tank is rendered in play.
- **Refined (owner: "Refine the voxel files and hd graphics", 2026-11-29):** the package's files are kept in
  `voxels/mtank/original/`; `node voxels/mtank/refine.js` writes the ones model.json uses (then run import-voxels.js).
  Turret rebuilt from its footprint as a sloped wedge (sides and front step in as it rises: `STEP`), same height, hatch,
  antenna and barrel attachment, mantlet with a team-coloured collar, team colour on the front corners and the rear bands;
  road wheels light grey with a dark hub (were dark on darker grey). Barrel unchanged. `writeVOX` added to voxel-formats.js.
  With HD graphics on (2 px a game pixel, the tank drawn at 1.26 px a voxel) every voxel shows: the owner's chosen way to
  see the detail, rather than drawing vehicles larger. HD stays an Options switch, off by default, until it is measured on
  the owner's iPhone (see "HD graphics").
- **Investigation (owner: "not acceptable", 2026-11-29):** the files are hull 38x24x11 filled (40x24x12 grid, 6,802
  voxels), turret 22x16x14 (body 8 high, antenna to 14), barrel 23x5x5. The tank is 24 game px long (0.63 px a voxel);
  HD frames are 2 px a game px; at the usual zoom a PC screen shows about 4-5 screen px a game px, so HD pictures were
  still stretched about 2x. The concept is not upscaled pixel art (runs of 1 px), its grain is about 5-6 image px, so the
  tank is ~190 "art pixels" across against our HD picture's ~48. Camera: ours 45 degree turn, 33.4 degree elevation (ground
  squash 0.55, height 0.83 px a voxel) against RA2's 2:1 (30 degrees: 0.5, 0.87): close, not changed (every building and
  baked sheet depends on it). Import keeps every voxel (no loss); the model's own resolution is the limit.
- **Pipeline fixes:** model.json `detail` (4): an import's pictures are rendered at `detail` px a game px with HD on (half
  without), drawn at game size (`_k`, `_det`; renderVox wrapper; bake-sprites.js skips them); `native: ["allies"]`: the
  Allies' main colour keeps the painted royal blue (other team colours still remap); RA2 shadows are hard edged in HD
  (`_crisp`: art.js no longer blurs them with softShadow).
- **Asked of the owner:** a model at about 2.5x the voxel density (hull ~96 x 56 x 26, turret ~44 x 32 x 14, barrel ~56 x 4
  x 4) to show the concept's wheels, treads, vents and hatches at that resolution.
- **Rebuilt from scratch (owner, 2026-11-29: "build the higher-resolution Allied Medium Tank yourself"):**
  `voxels/mtank/build-model.js` builds it voxel by voxel from the concept (original work) and writes `mtank_hull.vox`
  (96 x 56 x 28), `mtank_turret.vox` (48 x 36 x 35, body 14 high, antenna to 35) and `mtank_barrel.vox` (56 x 6 x 6, tube 3
  across): the owner's permanent assets. Hull: tracks of 3-voxel links with grooves round a stadium, seven road wheels a
  side (tyre, dished rim, bolt ring, hub cap) plus sprocket and idler, side skirts with the white winged star on a royal
  roundel both sides, royal corner armour, sloped shoulders and glacis, headlights, five slatted engine vents, deck seams,
  exhausts. Turret: an angular wedge, royal cheeks, rear corners and gun collar, commander's cupola with vision blocks,
  loader's hatch, periscope block, roof vent, rear-right antenna. Barrel: fume extractor, royal band, ported muzzle brake.
  Placed by pivots (hull 50,28,26; turret 22,18,0; gun 45,18,6; barrel 0,3,3); fit to 24 px, detail 4 (1 voxel a screen
  pixel with HD). The package's own files stay in `original/` for the record; the earlier refine.js is gone.
- **Shells:** import-voxels.js leaves out voxels shut in on six sides (the hull: 117k voxels to a shell) and vxl.js
  `fillSealed` fills a model's sealed inside back in, so normals are those of the solid model. src/voxmodels.js 114 KB.
- **Not yet:** owner approval of the look; then rebake for release. Known gaps: the camera (33.4 degrees) shows more deck
  and less side than the concept's view; stepped slopes on the turret show as light bands.
- **V4 (owner, 2026-11-29: more metal and armour definition, same resolution; shown, awaiting approval):** turret 20%
  lower (body 11) with vertical angular walls and one 45-degree bevel round the roof (no stairs); skirts with raised rails
  and recessed panel seams, a seamed deck; segmented glacis (nose plate, 45-degree lower glacis, ledge, upper glacis, split
  by seams); round 5-across cannon; recessed slatted grilles in gunmetal frames; wheels with bright rims and dark hubs;
  track links with cleats and pins; gunmetal for recessed parts, silver for exposed armour. All slopes 45 degrees.
- **Per-model look (model.json `look`, vxl.js ra2Model / renderVoxRA2):** `sharp` normals (26 neighbours only, so bevels
  light up as edges), `light` (view-space direction: the concept's, more from the viewer), `amb` 0.42, `dif` 0.66, `spec`
  0.32, `shine` 18, `shadow` 0.62 (cast shadow length). Other vehicles keep the shared RA2 light.
- **Comparison tool used:** the concept's view is hull and turret at about 1.95 rad (facing 10 of 32), barrel along the hull.
- **V5, final refinement (owner, 2026-11-29, built on V4; readability at gameplay zoom first):** turret wider (38 across)
  and more angular (deep 45-degree rear corners, longer cheeks); cannon a round 6-across tube on an 8-voxel grid centred on
  the turret's centre line (barrel pivot 0,4,4); fewer white edges (bevel and rail colour toned down, `spec` 0.2, `shine`
  14); track links of 4 (plate, groove) without cleats or pins, wheels as tyre, rim, dish and hub only; recesses darker
  (gunmetal 3a3e45, seams 1d1f22, belly 222428); more directional light (`amb` 0.36, `dif` 0.74); shadow 0.5 of its length.

## Fog of war over raised ground: no grid lines (2026-11-29, looks only, both modes)

- **Seen (owner):** thin dark diagonal lines in a diamond grid near the edge of the explored ground. On maps with raised
  ground the fog is drawn in HILL_CH (32) world-pixel chunks with the ground's warp (look.js hillWarp), each widened by
  HILL_LAP (0.7) on every side so no crack opens between chunks whose fitted planes differ. The fog is part see-through
  at its soft edge, so every overlap was darkened twice: a line along every chunk edge, turned into diamonds by the view.
- **Measured (Twin Bridges):** 72% of chunks are flat; between flat chunks at one level the planes meet exactly (mismatch
  0), where the overlap only did harm. On slopes the mismatch is up to 5.9 view px (mean 0.15).
- **Fix:** look.js `hillLaps` gives each edge of a chunk HILL_LAP only where the neighbour's plane does not meet this one's
  (more than 0.05 px apart); ui.js draws the fog with those per-edge overlaps. Fog softness, warp and visibility unchanged.

## Offline 3D vehicles: Blender pilot, the Allied Medium Tank (2026-11-29, approved and integrated, not released, looks only, both modes)

- **Asked (owner):** Option B: original polygon models rendered offline in Blender into 32-facing sprites with separate
  hull, turret and barrel layers, shadows, team-colour masks and lighting maps; the voxel renderer stays as the fallback.
  The Medium Tank is the pilot and sets the standard; nothing integrated until the owner approves its look.
- **Tool:** `tools/blender/mtank.py` (needs `pip install bpy pillow`: Blender 5.3 as a Python module, Cycles on the CPU;
  install it in a scratch venv, not in the repo). Builds the tank from code: convex-hull armour (skirts, shoulder chamfers,
  nose, two-stage glacis), raised skirt and deck plates with seams between, slatted grilles, headlights, exhausts, a
  continuous track of links with grousers, seven road wheels (tyre, metal rim, dish, hub) a side plus sprocket and idler,
  royal-blue corner armour, the winged-star roundel (an image made in the script), an angular turret (base, wall and roof
  rings) with blue cheek and corner plates, mantlet and blue gun collar, cupola with vision blocks, loader's hatch,
  periscope, roof grille, rear-right antenna; a round barrel with fume extractor, blue band and ported muzzle brake.
  Bevel modifier (2 segments) on every part; smooth cylinders, flat armour.
- **Camera and size:** the game's projection exactly (orthographic, 45 degree turn, 33.4 degrees up); 1 Blender unit = 1
  game px; the design (96 x 56 design units, the voxel model's grid) under a root scaled 0.25: 24 game px long, the unit's
  footprint. Facing a = rotation -a about z. Picture centre = the unit's ground position. R = 4 px a game px (HD detail).
- **Look:** a high key sun from the upper left (view space -0.5, 0.3, 0.81, strength 5.5), a dim sky gradient (0.22) for
  the metal to reflect, AgX tone mapping (Standard clipped the plates facing the light to white), filter width 1.0
  (crisp). Materials: silver armour (metallic 0.7, roughness 0.54), dark gunmetal recesses, royal blue (the team-colour
  mask), rubber, track, white emblem, lamps, glass, half-metal rims. Cast shadow: a separate layer from a shadow catcher,
  lit by the scene's sun (voxel.js LIGHT) at half length, like the game's other shadows.
- **Preview harness (scratch, not in the game):** 8 whole-tank renders drawn as the Medium Tank in a real battle by
  wrapping hullSprite in the page. 8 previews + shadows: ~20 s at R 4, ~2 min at 3x (R 12) on this container's CPU.
- **Next, after approval:** separate hull / turret / barrel layers for all 32 facings (turret and barrel about their
  pivots, the barrel at a few pitch steps, recoil by offset), a team-colour mask layer and normal maps for gl.js, packed
  into a sheet the game loads like sprites-hd (vehicle sprites kept apart from the voxel ones, voxel fallback when absent),
  depth order of the barrel by facing (as now), then measure memory, load time and frame time with 100, 250 and 500 tanks.
- **Revision 2 (owner, 2026-11-29: "a generic low-poly tank", refine toward the concept; still not approved):** thick
  individually bevelled skirt plates under a heavy top rail; big royal-blue front fenders (and rear ones); raised
  headlights on them with glowing lenses; the glacis as three bevelled slabs; thick bevelled deck plates; grilles recessed
  in a black well with dark slats; thick track links with raised steel grousers; large road wheels (bright metal disc and
  rim ring, dark hub, bright cap, thin dark tyre); a compact turret 22% taller (walls 8.5, roof 12.8) with the raised
  rectangular centre block, hatch and periscope, large blue side, cheek and rear panels; mantlet drum with a blue collar
  and dark lip; barrel with root sleeve, ringed fume extractor, blue band, a muzzle brake with bright lips and three ports
  a side. The emblem: a white winged star (no oval) on a rectangular royal-blue plate on each skirt.
- **Materials (pbr() in mtank.py):** Cycles node trees: colour variation from noise (brushed: stretched along each part's
  x), fine grain, bright worn edges found by comparing a Bevel node's normal with the true normal (also lowers roughness
  there), ambient occlusion multiplied in (distance 1.2 px). Armour 0.60/0.62/0.66, metallic 0.8, roughness 0.38; deep royal
  blue 0.012/0.05/0.55; black grille wells; half-metal bright rims. Key sun 7.5, sky 0.2, AgX.
- **Finishing:** rendered at 2x (SS) and brought down with Lanczos and an unsharp mask (radius 0.7, 70%); shadow layer at
  the target size. Shadow shorter (the scene's sun with its height x2.6). A 3x preview of 9 views takes about 12 minutes
  on this CPU (96 samples; 64 for previews), the game-resolution set about 3 minutes.
- **Revision 3 (owner, 2026-11-29: "clean plastic model", match the concept; three looks to choose from; not approved):**
  - *Camera check:* the concept's long hull edges (slope -0.35 on the picture) match hull facing **1.78** at the game's
    camera (revision 2 compared at 1.95, which gives -0.24); its barrel (slope -0.26) gives turret **1.92**. Its front edge
    (headlight pair, slope +0.47) cannot be matched at the game's 33.4 degrees (1.78 gives +0.85): the concept is drawn as
    if from about 24 degrees up, so the front always looks steeper and the deck more visible here. The camera is kept.
    Comparisons now use hull 1.78, turret 1.92 (`CONCEPT_FACE`, `CONCEPT_TURRET`).
  - *Geometry:* taller sides (26) and deck (29.5); one big glacis from x 15 down to the nose (about 28 degrees) with a
    raised plate, a grille in it and the headlights set in it; cobalt fenders as wedges whose tops slope forward; tall
    cobalt rear corner blocks; a big cobalt parallelogram emblem plate with a larger emblem (27 x 8.1); turret lower and
    more sloped (walls 4.5, roof 12) with big cobalt blocks either side of the gun, one on the far roof edge, one at the
    rear; smaller raised block, hatch ring, dome; barrel 40 + brake, turret pivot at x -5.
  - *Bug fixed:* `Part.hull` coloured the wrong faces (new faces are not at the end of the bmesh), which is why parts of
    the blue armour went missing in revision 2.
  - *Lighting:* a rig fixed in view space (so all facings are lit alike): key sun upper left (soft, 2 deg), a soft fill from
    the camera's side (no shadow), a rim from behind right, a studio dome for ambient and reflections; Standard view
    transform (AgX greyed the cobalt). Shadow layer unchanged.
  - *Stylised shading (`pbr`):* a random value per plate (face attribute `panel`) for panel-to-panel variation; mottling
    about 1 game px across and grain about one HD pixel (visible at game size); painted edge highlights (emission) on edges
    turned to the key, darkened seams on edges turned away; AO at 3 units. Heavy steel tracks, bright rims, polished
    barrel (metallic 1, roughness 0.22).
  - *Looks (`MT_STYLE`):* A metallic miniature (metallic 0.85, restrained edges), B classic pre-rendered (crisper edges,
    a light dark rim inside the silhouette), C high contrast hand-finished (strong edges and seams, more grain, stronger
    local contrast, saturation, outline). Finishing per look: Lanczos down, wide light unsharp (local contrast), crisp
    sharpen, colour and contrast.
  - *Preview:* `tools/blender/preview/styles.py` (concept beside each look on the concept's grass: high-res, the game sprite's
    pixels enlarged, gameplay sizes). Concept view at R 12, 96 samples: about 1.5 min a look; game res under 30 s.
- **Revision 4 (owner, 2026-11-29: a hybrid, 65% C and 35% B, from C; refine, do not redesign; not approved):** look
  `R4` (now the default `MT_STYLE`): C's contrast, saturation and cobalt; edge highlights 0.33 (C 0.55 less the asked 25 to
  30%, blended); seams darkened only on edges turned well away from the key (no outline round every plate); armour
  darker (0.40/0.41/0.46), metallic 0.68, roughness 0.34, and a broad gradient across the armour (`grad`: world space, brighter
  toward the key light's side and the top); tracks darker (0.13/0.12/0.105) with small bright grousers. Geometry: barrel 50
  long, radius 2.05 (was 40, 2.7), slimmer brake; the protruding blocks by the gun replaced by a cobalt octagonal armoured
  collar set into the turret nose; seven road wheels radius 6.9 at 12.4 apart (nearly touching, as the concept; the end
  wheels carry the track, no separate sprocket or idler), thick tyre, bright rim, dark dished ring, bright hub; track links
  close together, no side connectors (the zipper look); antenna mast 0.72 thick on a block, drum and collar base, a bigger
  knob; roof: a lower, longer raised block with an inset lid, an oval hatch with a handle, a two-step dome.
  Shadow layer: cast shadow at 0.6 plus a compact contact shadow (a sun straight down, the barrel left out, spread half a
  game px and nudged toward the cast side, softened) at full strength; alpha is darkness, preview tools draw it at 0.8.
  `styles.py` draws every model at one scale (the first look sets it), so sizes compare truly.
- **Diagnostic (owner, revision 5 brief): revision 4 at the concept's camera.** `MT_ELEV=24 MT_FACE=1.64 MT_TFACE=1.79`
  (the free fit of the concept's edges: 24 degrees up, hull 1.64 and turret 1.79 in game terms; diagnosis only, the game
  stays at 33.4). Caused by the camera: how much deck and turret roof show, the steep front edge, how tall the sides look.
  Not caused by the camera (still wrong at 24 degrees, so geometry): the running gear fully exposed (the concept's armour
  hides the top run and the wheels' tops), the tall boxy hull, a bulky turret, fenders reading as separate blocks.
- **Revision 5 (owner, 2026-11-29: silhouette and proportions over small details; not approved):** look `R5` (default).
  Hull: deck 26.5 (was 29.5), side armour top 23 (was 26), heavy sponsons the whole length with a chamfered top edge,
  reaching down to z 11.5 over the wheels; the cobalt front fenders and rear corner blocks are the ends of the same
  sponson cross-section (`sponson(x0, x1)`), flush; glacis 25 degrees as two raised panels with a recessed vent between;
  rear deck raised panels with deep vents (`grille`: thick frame, thin slats set low in a dark well). Running gear: wheels
  radius 6.4 with the outer face 2.8 inside the armour, heavier links (2.8 thick). Turret smaller (half-width 16, was
  18.5) and lower (roof 9.5, was 12) in two sloped tiers; low raised block; smaller octagonal cobalt collar; pivot x -4.
  Barrel radius 2.35 (rev 4 2.05), a heavy muzzle-brake drum (radius 3.35) with dark end rings and three big ports a side.
  Look: royal blue 0.03/0.042/0.52; grey-purple silver 0.385/0.375/0.47; a broad second AO (distance 9, 0.6); coarse
  blotching (`blotch`, about 3 game px); edge highlight 0.42 weighted by (facing the key)^2; warm lens emission; shadow
  layer cast 0.85, contact spread 0.3 px, softened 0.2 px.
- **Revision 6 (owner, 2026-11-29: refine revision 5; not approved):** look `R6` (default). Turret halfway between
  revisions 4 and 5 (half-width 17.3) and taller (roof 11.2), faceted: an undercut foot, two sloped tiers, raised cheek
  plates on the front corners; a prominent raised roof block (4 high, chamfered, lid and sight); the cobalt collar back to
  revision 4's size; the rear-side cobalt armour enlarged. Barrel radius 2.75 (+17%), 56 long (reaches well past the hull),
  cobalt band at 45% (6.5 long), muzzle brake 1.3 x the barrel's radius and 10 long with three big ports a side; polished
  steel 0.82 grey, metallic 0.9, roughness 0.24. Hull: thick raised glacis plates (2.0) and a heavy nose plate, thicker side
  plates (1.6), raised deck plates beside the turret ring, deeper vent frames (2.6), emblem 29 x 8.9. Wheels: dark
  interiors, a bright rim band and hub. Look: edge 0.48 (+15%), short AO 2.2 (tighter, deeper between plates), broad AO
  0.75, panel variation 0.12, blotch 0.16, gradient 0.2, a fine hammered bump (noise 0.55, strength 0.22) in the armour,
  sharpen 90 (was 105), outline 0.3; shadow cast 0.95, contact softened 0.12 px. The render canvas is 48 game px (was 40)
  so the longer gun fits at any facing; R (pixels per game px) unchanged. `styles.py` keeps one scale per resolution and
  shows the concept at gameplay size too.
- **Revision 6 approved for geometry and proportions (owner, 2026-11-29). Revision 7, the finishing pass:** look `R7`
  (grit: a distorted noise in irregular patches; directional wear: bare-steel chips on exposed upward edges; metallic 0.62,
  roughness 0.42; broad AO 0.9; sharpen 70, local contrast 30, silhouette rim 0.18; the gun's cast shadow at 0.4), dark
  belly between the tracks, vents with dark slats low in black wells, wheels as dark discs with six lightening holes, a
  bright rim band and a hub with six bolts. **The template:** the look, light, camera, shadow and finishing moved to
  `tools/blender/rh_vehicle.py` (output pixel-identical), documented in `docs/vehicle-art-template.md`; `mtank.py` keeps
  the model and calls `RH.rig()` and `RH.run()`.
- **Canvas check (`canvas_check.py`):** the pivot is exact (world origin at the picture centre; test points match voxel.js's
  projection to 0.001 px). The tank pictures never touch the canvas edge, but on the 48 game px canvas the gun's shadow was
  cut off facing right, and the shadow catcher left faint alpha (4 to 5) over the whole canvas. Now: alpha under 12
  dropped from the shadow layer, canvas 56 game px (the tank reaches about 25 from its centre). Frames are to be trimmed
  with an offset in production, so the canvas costs no texture memory (numbers in the handoff).
- **Approved and in the game (owner, 2026-11-29: "Revision 7's visual design and eight directional previews are approved";
  production and integration of the Medium Tank only; not released).** Production: `mtank.py <layers> production` (32
  facings; hull, turret and gun layers, ground shadows with the gun's at 0.3, team-colour masks, lighting maps; 28 min on this
  CPU), `pack.py` → `vehicles/mtank/` (797 KB: color, mask, normal and shadow webp, manifest; turret off -1 game px, pictures
  centred at size.tz 5 above the turret's pivot, muzzle 23 game px out and 3.225 up). Game: `src/rhveh.js` (after vxl.js),
  wrapping hullSprite, turretSprite, barrelSprite, turretOffset and turretZ for listed types once their sheets are in; art.js
  takes per-picture shadow strength (`sh._a`, 0.8), the gun's own ground shadow (`gsh`, drawn under the hull) and
  `vehMuzzle` for the flash. World.js and the server are untouched (the shell still leaves from data.js's muzzle, 3.5 game
  px behind the drawn gun's end, inside the barrel). `?veh=voxel` / localStorage rh-veh 'voxel': the voxel tank.
- **Checks (`verify_layers.py`, `ingame.js`, `combat.js`):** no clipping in any layer of the 32 facings; every frame offset a
  whole game px; the layers put together as the game does match the approved whole-tank renders at shift (0, 0) in all 8
  directions (mean colour difference 4-9 / 255, at the turret's and gun's edges: each layer's own anti-aliasing); the gun's
  tip within 0.8 game px of the manifest's muzzle (the brake's radius); team colours (Allied teammate green, Soviet red)
  through the mask; charred wrecks with the gun on; HD on (2 px a game px), HD off and `?gl=off` (1 px) all draw, PC and
  iPhone, no errors; driving, turning, turret tracking, firing, recoil and kills in a fight with Heavy Tanks.
- **Benchmark (`bench.js`, 6 s each, HD on; this container draws WebGL on the CPU, SwiftShader, so absolute frame rates are
  far below a real GPU's and the two ways are what compares):**

  | Tanks | Sprites: fps / mean / p95 ms | Voxels: fps / mean / p95 ms | Units recorded ms (sprite / voxel) | Quads (sprite / voxel) | Draw calls | Vehicle pictures MB (sprite / voxel) |
  |---|---|---|---|---|---|---|
  | 100 | 10.6 / 94.5 / 116.7 | 11.8 / 84.7 / 116.6 | 3.6 / 2.6 | 1747 / 2872 | 13-24 both | 1.5 / 5.7 |
  | 250 | 9.1 / 109.7 / 150.0 | 9.0 / 111.7 / 150.0 | 10.3 / 7.8 | 4137 / 4897 | | 1.5 / 5.7 |
  | 500 | 7.8 / 127.7 / 150.1 | 8.4 / 119.3 / 150.0 | 11.7 / 15.4 | 8161 / 6861 | | 1.5 / 5.7 |

  Frame times are within noise of each other at every count; the sprite tank draws 5 quads (hull shadow, gun shadow, hull,
  turret, gun) to the voxel's 4; its pictures take a quarter of the memory (one side's frames at HD's 2 px a game px with
  lighting maps and shadows, against the voxel renders); the master sheets add 8.4 MB decoded (ImageBitmaps, off the script
  heap). Loading: 0.35-0.41 s for the sheets (797 KB, local server), in the background; tanks drawn as voxels until then.
  GPU memory as such is not measurable here: both ways share gl.js's fixed atlas pages (2-3 of 2048 x 2048, colour + normals).
- **Owner's build (2026-11-29, version kept at 2026.11.29.4 so the game server still plays with it; drawing only; the testers'
  build, the server and the Windows app not updated).** Before more vehicles (owner's list):
  - *Memory (rhveh.js):* a type keeps its sheets as the fetched files (0.8 MB); they are decoded only to make a set of frames
    (one side's colours at one size) and closed straight after. After loading: the Allies' colours and wrecks at 2 and 1 px a
    game px (1.9 MB of frames), 0 MB of open sheets. Another side's colours in a battle: decoded once, a set made (1.1 MB at
    2 px), closed; tanks of that side drawn as voxels for that moment. Sets are made once and never dropped (no growth from
    redrawing; growth only per type, side and size actually used). Frames are canvases: WebGL uploads them again whenever it
    needs; after a lost WebGL context the 2D way uses the 1 px set made at loading (checks.js).
  - *Simulation untouched:* turretZ is no longer wrapped (art.js asks `vehTurretZ` for drawing); world.js, ai.js, data.js,
    netcore.js, net.js, save.js and the server have no change from this work, and none of them call a drawing hook.
    `sim-draw.js`: a seeded 2-minute battle stepped through update(), every unit drawn through art.js drawUnit after every
    step, state hashed before and after: 0 changes in 3600 steps, pre-rendered and voxel. (A seeded A/B of two pages is
    not repeatable even voxel against voxel: something outside the seed differs between page loads; not from this work.)
  - *Shots:* world.js's muzzle (data.js tur + barrel, 19.5 out; 1.5 up) is 2.3 to 4.7 world px from the drawn gun's end; ui.js
    drawShot (`vehShotFix`) now draws a pre-rendered tank's shot leaving the gun's end and easing onto its simulated path
    over 30 game px (0.00 px at the start), the shot's own fields untouched.
  - *Hull and turret apart:* 8 pairs (hull i, turret j) rendered whole in Blender (`combos` mode) against the layers put
    together: shift (0, 0) in all; colour 10-20 / 255 (the hull's lighting is baked with the turret forward, the gun's
    highlights). Any pair: the turret's place depends only on the hull's facing (under 0.1 game px from rounding facings).
  - *Overlay:* src/perf.js, Options > Graphics "Performance overlay" (rh-perf; ?perf=1): fps, frame time, units on screen and
    in the battle, WebGL draw calls and quads, heap (Chrome) and device memory where told, the vehicles' frames, files and
    open sheets. Options "Medium Tank: pre-rendered / voxel" switches at once (rh-veh; ?veh=voxel still works).
  - *Baked sprites:* `bake-sprites.js --check` says STALE (normal and HD) because its hash takes in voxmodels.js (the voxel
    Medium Tank work); the baked pictures skip imported models, so only the hash differs; the same sheets went out with
    2026.11.29.1-4. Rebake before the next testers' release.
- **Clarity on the iPhone (owner, 2026-11-29: "significantly blurrier than the approved renders"; model untouched).** Why:
  the game draws the battle at zoom 1 into a frame of FRAME_RS px a game px (1, or 2 with HD graphics), then stretches it
  to the screen (cam.z x the device pixel ratio, capped at 2 on phones; bilinear with HD; Safari stretches the canvas again
  to the iPhone's 3x). So no sprite can carry more than 2 px a game px of detail with HD, 1 without; the owner's first
  screenshot (0.4 MB of tank frames) was a load with HD off: 24 px for the whole tank, then enlarged about 5 times. The
  atlas, upload and present add no resampling of their own (frames drawn 1:1 into the frame, NEAREST atlas).
  `clarity.js` (iPhone 13 portrait, the owner's settings, one seeded scene, camera at zoom 2): A the masters shrunk by the
  canvas (as shipped), B nearest-neighbour, C the frame at 4 px a game px (`?hdk=4`, a diagnosis only), D the packer's 2x
  frames (Lanczos and light sharpening, made once: color_2 / color_1.webp, now the default). Tank sharpness (Laplacian
  deviation): A 9.8, B 10.8, C 21.1, D 10.5; fps (software GPU, relative): 23.4 / 24.5 / 11.6 / 24.0; heap 72 / 61 / 105 /
  52 MB; tank frames 1.85 / 1.85 / 6.0 / 1.85 MB; frame buffer 4x for C. Only a finer frame gives Revision 7's detail
  back, and that is the whole battle's resolution (global: not changed). Scale: the same footprint as the voxel tank
  (24 game px long), beside riflemen, the Light Tank and the Power Plant as before.
- **Fidelity audit (owner, 2026-11-29: the tank loses Revision 7's detail on the iPhone; `tools/blender/preview/fidelity.js`,
  River Crossing by day, facing 2.35, iPhone 13 and PC 1x/2x, each crop against the masters put together and resized to the
  same screen size; "kept" = Laplacian spread inside the tank, game / ideal).** Not lost: the frames the game makes at 4 are
  the masters' own pixels (max difference 0); atlas NEAREST, one level, no mipmaps anywhere; frames placed on whole frame px;
  a phone with HD on uses the 4x frames. Lost, in order: (1) **HD graphics off** (the default on every device; the owner's
  screenshot is exactly the 1 px a game px grid, the 27 x 15 px hull of color_1): frame 1, 1x frames, nearest stretch;
  (2) **night** (midnight: 64% -> 28% kept, contrast gone under the blue shade); (3) **zoom past the masters**: masters hold
  4 px a game px, the iPhone at zoom 3.5 shows 10.5 (2.6x interpolated; linear 64%, nearest 134% = stair steps); (4) **phone
  normal zoom**: the canvas is capped at 2 px a CSS px and Safari stretches it to 3 (37% kept, PC 1x at the same size 85%).
  Day lighting costs little (64% -> 68% with lookoff=light and gl=flatlight).
- **HD baseline and clarity (owner, 2026-11-29: "HD graphics should become the standard and only player-facing asset
  quality mode"; RA2 build only, not published).** art.js HD always on (PC and phones, HD ground on phones too; rh-hd and
  rh-hd-ground no longer read, so an old "off" cannot turn it off; ?hd=0 / ?hdground=0 legacy, developers only); the two
  Options switches removed. gl.js: the light pass writes a sprite mask (pictures with normal maps: units, structures) into
  the lit frame's alpha (the overs drawn with alpha masked off); present (R.vf) filters by it: zoomed in, sharp bilinear on
  sprites (flat frame px, one screen px blend), the rest smooth; zoomed out, a box over each screen px's footprint
  everywhere plus an unsharp (R.vfs 0.5, held within the neighbours' range: no halos) on sprites only. Terrain and HUD are
  not sharpened. ?vf=linear (HD as before) / nearest to compare. Developer studies, all off by default: ?mdpr=3 (a phone at
  its native 3x; zoom steps unchanged), ?frs=auto (frame at 2 px a game px while the screen shows 2 or fewer, else
  HD.FK), ?nightspr=<share> and ?nightmul=1 (night), ?hdk=8 (frame at 8 for 8x masters later; rhveh.js caps frames at the
  masters' R). GLR.targets() and the performance overlay: frame size, render-target MB, screen x, filter.
- **Validation (fidelity.js, 2026-11-29; browser emulation with WebGL on the CPU: fps compare columns only, not devices).**
  "Kept" = fine contrast inside the tank against the masters at the same screen size. Normal zoom, iPhone 2x: legacy 28%,
  HD linear 37%, hybrid 42%, hybrid + frs=auto 43%; iPhone native 3x: 82-85% (the 2x cap is the limit at normal zoom).
  PC 1x normal: legacy 55%, linear 85%, hybrid 82% (box filter trades a little aliasing); PC 2x normal: linear 72%, hybrid
  87%. Max zoom: iPhone 2x legacy 66% (blocks), linear 64%, hybrid 97%; PC 2x linear 77%, hybrid 120% (crisper than the
  Lanczos reference). Midnight, iPhone normal: legacy 12%, linear 15%, hybrid 18%; max 42%; nightspr=0.6 24%, nightmul with
  0.75 22% (little gain: the night's colour wash over the whole frame, not the units' own shading, takes the detail).
  Cost: the fixed 4x frame at an iPhone's normal zoom is 1568 x 1872 (48 MB of render targets, 3 fps in emulation, against
  5.7 MB and 25 fps legacy); frs=auto makes it 784 x 936 (the screen's size: 14 MB, 9 fps) for the same detail (43%).
  Saved "off" settings: HD and HD ground stay on.
- **Adaptive frame made the default (owner, 2026-11-30: "starting a 1v1 skirmish on mobile freezes the game", playing after
  about 20 s).** The fixed 4x frame at a phone's start zoom (1728 x 2172 on a Pro Max) kept frames over 250 ms, so the loading
  card waited its full SETTLE_MAX (20 s). Emulated iPhone 15 Pro Max, Start to a running 1 v 1 on A Bridge Too Far: fixed 4x
  30 s, adaptive 6.4-7 s, legacy (?hd=0) 4 s; detail unchanged (43% normal zoom, 97% max). ?frs=fixed for the old frame.
  Testing note: the single-file build has no viewport meta (the artifact's frame supplies the width), so opened on its own
  in an emulated phone it lays out at 980 px; prepend the meta for such tests.
- **Standard locked (owner, 2026-11-30: "Lock the Official Vehicle Art and Rendering Standard").** Everything above is
  consolidated in `docs/vehicle-art-template.md` (binding for every vehicle). New tools: `vehicle_compose.py` (a packed
  vehicle put together as the game draws it; the gun's shadow from the turret's lifted point, as art.js), `scale_compare.py`
  (a new vehicle beside the Medium Tank at identical world scale: enlarged, iPhone and PC size), `fidelity_check.py` (the
  in-game quality measure, from the session's scratch script) with `fidelity.js <run> regress` and the reference
  `tools/blender/reference/mtank/` (sheets hash 7735a628a584; kept: iPhone normal 42%, max 97%, PC 1x normal 82%, PC 2x max
  120%, midnight max 42%). Open limitations are listed in the template.
- **Build-menu picture:** `rh_vehicle.py cameo` (the whole tank at makeCameo's view, -0.55, at R 12, and its team mask),
  packed as cameo.webp / cameo_mask.webp; rhveh.js wraps cameoURL: makeCameo's backdrop at 4 x 64 x 48, the tank at 92 %
  of the width, the Allies' blue and a teammate's two colours made at loading; a sidebar already up gets it in place.
  Packer frames now sit on a grid of R px (so the 2x and 1x sheets share the layout, halved and quartered).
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
- **Revision 2 approved as the production model (owner, 2026-11-30); produced and integrated in the RA2 build.**
  - **Production:** `ltank_hd.py <layers> production` (32 facings at R 4, about 35 s each: 19 min with the cameo), layers
    hull, turret, barrel, shadows, masks, lighting maps; `cameo --hi`. Packed with `pack.py <layers> . ltank --muzzle 15.1 2.2
    --turret-off -2.25 --cameo <dir>` -> `vehicles/ltank/` (794 KB; sheets 2032 x 188, shadows 2032 x 144; hash
    c19927018331). Masters in the Allies' royal blue (native Allies, as the Medium Tank). The turret's pivot is 9 design units
    behind the hull's middle: manifest `turret.off` -2.25 game px (the Medium Tank -1.0, the Heavy Tank +0.75), which art.js
    already applies along the hull's facing, so no drawing change was needed. Muzzle: 15.1 game px out from the turret's pivot
    (the gun's root at 21.17 design units on the scaled turret + 39.25 of barrel), 2.2 above the turret pictures' centre (gun
    7.2 game px up, zc 5).
  - **Game side:** rhveh.js `TYPES` adds `ltank`; sw.js caches its sheets; perf.js names it. data.js, the simulation,
    collision (r 8), weapon, cost, build time and the server are unchanged. The blue optics are their own emissive material
    (not team colour, not lamps in the lighting map: production takes one glow material, the warm lamps).
  - **Checks (step 11):** verify_layers.py: no clipping, whole-px pivots on all 32 facings, layers put together match the
    approved whole renders at shift (0, 0) (mean colour difference 6-10 of 255), muzzle within 0.40 game px of the gun's tip
    (mean 0.24). `production_sheet.py` (new: `directions`, `team`, `turret`): the turret turning on the hull at 8 x 4
    combinations sits on its pivot at every one; every side's colours replace the blue cleanly (blue pixels left outside the
    mask: 3 of 3579, 0 of 3597, 5 of 23865 on the cameo: edge pixels; the Medium Tank measures 2, 1, 0), the optics stay blue.
    `battle.js --mine ltank --theirs htank` and `--mine mtank,ltank --theirs ltank` (new options; the Light Tank also in the
    enemy's red), PC and iPhone, no errors: every Light Tank fires, turrets track while the hulls turn and drive, recoil,
    flashes at the muzzle, wrecks charred and painted into the ground like the other two tanks'. `overlap.js --types
    ltank,mtank --faction allies` (new options): six Light Tanks settle 22.4 game px apart (r 8) against a 19.3 px picture
    (no overlap on screen), all six selected with markers and health bars over the picture; the Allies' build-menu picture is
    the new one. `fidelity.js` (VTYPE=ltank): frames at 4 are the masters' own pixels (difference 0); detail kept iPhone
    normal 41% / max 97%, PC 1x normal 83%, PC 2x max 122% (the Medium Tank 42 / 97 / 82 / 120, the Heavy Tank 40 / 100 /
    79 / 120). Both approved tanks: sheets' hashes unchanged.
  - **fidelity.js harness fix:** it pauses the battle to measure, and ui.js only takes its Loading card down on a running
    frame; with a third vehicle building frames at the start the card was sometimes still up and stayed over the capture
    (the Heavy Tank's check failed with a dimmed picture, a different configuration each run). It now hides the card before
    measuring. The game itself is unchanged (a running battle takes the card down as before).
  - **Loading (headless, PC):** the Light Tank's sheets load and their frames are made in about 0.7 s, alongside the other
    two (Medium 0.5 s, Heavy 0.85 s, in parallel); the three tanks' frames 21.3 MB in memory, their files 2.9 MB.
  - **Wrecks:** charred and painted into the ground exactly as the other two tanks' (dark patches; wreck improvements are
    deferred to their milestone).
  - Sheets: `tools/blender/reference/ltank/production/` (directions, team, turret, wreck, in-game shots and MP4s, fidelity pairs).
- **Gameplay integration approved and locked (owner, 2026-11-30); integration checkpoint commit `56d79e9`.**
  - **Regression baseline:** `tools/blender/reference/ltank/` (fidelity.json with sheets c19927018331; kept iPhone normal
    41%, max 97%, PC 1x normal 83%, PC 2x max 122%, midnight max 41%; pairs; `directions.png` from the sheets). Check:
    `VTYPE=ltank node tools/blender/preview/fidelity.js <run> regress && python3 tools/blender/preview/fidelity_check.py . <run> --type ltank --check`.
  - **Released to the RA2 build** (artifact `aeb3a10c-...`, version 1796072882-6766, game version 2026.11.29.4 unchanged as
    for the RA2 build's earlier vehicle releases): index.html and `vehicles/ltank/*`; every deployed vehicle file and the
    page checked byte for byte against the repository (the Medium and Heavy Tank files unchanged). The artifact runs framed,
    so it registers no service worker; sw.js's `ART` list carries the Light Tank's sheets for the hosted builds. The normal
    build, `main`, the test build, the Windows app and the server untouched.
  - **Graphical roadmap (owner, 2026-11-30; not now):** recognisable destroyed-vehicle wrecks, native HD fire and explosions,
    better smoke and debris, more natural craters and ground damage, night light on vehicle optics, better environmental
    lighting and contrast (`docs/vehicle-art-template.md`, Limitations).

## Soviet Mammoth Tank, HD pre-rendered (2026-11-30 to 2026-12-01, RA2 build only: approved, produced, integrated and locked; final commit a5ae3f4)

(The entries below follow the gates in order: concept, Gate 2 model and Revision 2, Gate 3, Gate 4 and its twin-gun check, the close.)

### Gate 2 initial model

The fourth vehicle to the locked standard (`docs/vehicle-art-template.md`), under the owner's four approval gates (1 concept,
2 initial model, 3 eight directions, 4 production and integration). Not in the game: no data.js, simulation, renderer,
packer, rh_vehicle.py or approved-vehicle change; no production sheets.
- **Gate 1 (owner, 2026-11-30):** Concept Revision 2 approved with the corrections from the assessment: separate track sponsons
  round a lower, narrower central hull (the voxel Mammoth's architecture, `models.js mammothHull`), no Heavy Tank-style
  continuous skirt; a single broad flat turret with integral pods on its flanks, pod fronts behind two separate mantlets;
  the Heavy Tank's exact Soviet materials; dark warheads with bright tips and amber rear lights (red means team colour only).
  The concept boards' printed sizes are illustrative: the dimensions below come from the approved vehicles' measured sizes
  (drawn length against collision r: Light 2.4, Medium 2.7, Heavy 2.65; Mammoth r 12 gives ~31).
- **Model:** `tools/blender/mammoth_hd.py` (own geometry; only the shared module and the Heavy Tank's star drawing reused).
  Measured (game px): hull 31.6 x 22.5 with its raised plates (main armour 125 x 88 design units = 31.2 x 22); sponsons 6.5
  wide, deck 30 units; channels 5 units (1.25 px: widened from the approved ~1 so they read from above), floor 6.5 high;
  central hull 26 wide, deck 25; turret 56 wide at its foot (roof 44 units), pivot 0.5 px behind the middle, on a collar
  bridging the channels; pods 7 x 5 x 3.8 px (tops 49.8 units) with a red outer plate and the star; cannons +-2.5 px, radius
  4-4.6 units, tips 22.1 px ahead of the unit's centre; six double road wheels a side, sprocket and idler exposed below the
  housings, which are three separate armour blocks a side (stepped-in gaps between). Red share of the picture 10-16% (Heavy
  13-14%). Canvas 64 game px (`MT_CANVAS` default in the script; smallest free margin 9.8 px, no clipping).
- **Layers prepared:** hull, turret (pods and star plates included: they turn with it) and two gun objects on their own pivots
  (`barrel` the right gun, `barrel2` the left, as the Heavy Tank); `MM_RECOIL=<side>,<units>` slides one back (a check). The
  production `zc` (4.0 = data.js tz) and the star's team mask are placeholders for Gate 4.
- **Tools (new, reusable):** `tools/blender/preview/parts_render.py` runs any vehicle script unchanged and renders chosen
  parts with the standard camera and light, or true elevations, or clay (the Heavy Tank's chassis-only views came from it
  without touching `htank_hd.py`); `gate2_sheet.py` builds sheets A-E; `scene_pair.js` gained `--refs`, `--spacing`, `--pc pc1`,
  `--steady`, `--y0` and prints each device's measured scale (it also hides the Loading card, as fidelity.js).
- **Measured screen scales (scene_pair.js):** PC 1440 x 900 at 1x: normal zoom 3 screen px a game px, furthest out 2.
  iPhone 13 landscape: normal 1.5 CSS px a game px = 4.5 device px, drawn on a canvas of 2 px a CSS px (3 canvas px a game
  px); furthest out 0.75 CSS px (2.25 device px). In emulation the phone's autoRes drops the canvas to 1.5 px a CSS px
  (software WebGL is slow); `--steady` keeps the real phone's 2. (The Gate 1 assessment sheets' "iPhone normal zoom, 2 px a
  game px" was wrong: it is 3 canvas px.)
- **Sheets and renders:** `tools/blender/reference/mammoth/gate2/` (A main previews, B chassis only against the Heavy Tank,
  C the four tanks at one scale and Mammoth against Heavy at equal size, D battle shots at both zooms with native-pixel crops,
  E clay, layers apart, independent cannons, pods, dimensions; `renders/` holds every picture they are made from).
- **Open (self-assessment for the owner):** in the true profile the sponson housing still reads as a long armoured band
  over the wheels (the three blocks' gaps are small at game size); the turret roof is a large plain area; the chassis-only
  view shows the collar as a flat dark disc (never seen in play). Gate 4 items unchanged (second gun's recoil 0.1 s later,
  rockets from alternating pods, no cannon kick on rocket launches, muzzle positions), reviewed separately before any
  world.js or online-snapshot change.

### Mammoth Gate 2 Revision 2 (2026-12-01, owner: one targeted refinement pass; awaiting approval)

Revision 1 is kept: `MM_REV=1` rebuilds it exactly (geometry hash checked against commit e39cdce); `MM_REV2=<list>` keeps any
subset of the four changes (default all: `turret,pods,sponson,rear`), so each can be reverted alone.
- **turret:** the wall rises steeply to a shoulder 2.4 units below the roof, then a chamfer in to it (the roof unchanged at 44);
  a raised central armour section 2 units high, chamfered all round, with the cupola set lower into its rear-left corner, the
  loader's hatch and vent on it (cupola top 46.6 against 46.55: height unchanged); a guard block flanking each mantlet's outer
  side and a brow across both mantlets, chamfered at the front (the mantlets, sleeves and guns unchanged).
- **pods:** both upper edges and the back's top edge chamfered 3.6 units; a rim 3 units proud round a recessed launch face
  (the six tubes and dark warheads with bright tips inside it, rows 0.4 and 0.8 lower); a thicker red outer plate (1.7, chamfered; face
  23.1 x 9.8 against 23 x 11.2, star 9.4 against 9.6: as large as the chamfer allows); the mounting ledge carried out under the
  pod's outer edge with two gussets; two rear access hatches with hinge bars. Fronts still 20 units behind the mantlets' faces.
- **sponson:** the three blocks shortened at their ends (gaps 7 units against 3), each block's ends and lower outer edge
  chamfered, the gap fillers 7 units in from the face (4.5) and 3 below the deck; the deck plate on the middle block only.
- **rear:** one red armour block on the turret's rear face (28 x 4.2 x 9 units, chamfered top), replacing the grey stowage box.
- **Measured:** hull, guns, heights unchanged; the turret 0.12 game px wider each side (pod plates) and 0.17 px longer at the
  back. Red share (R 4): facing down-right 12.1 -> 11.3% (the mantlet guards hide part of the red cheeks), down 16.4 -> 15.1,
  profile 9.9 -> 9.4, from behind 10.7 -> 13.5, rear three-quarter 9.0 -> 10.8.
- **Bright daytime battle:** Village at noon (`scene_pair.js --map village --clock 0.5 --lift 46`; Village's ground stands on a
  hill, so the units are drawn 46 game px above their ground position: `--lift`). Three Crossings was darker than Lakeside.
- Review reduced by the owner (2026-12-01: review overhead, not quality): one sheet,
  `tools/blender/reference/mammoth/gate2/rev2/rev1_vs_rev2.png` (front and rear three-quarter, side profile, gameplay scale
  against the Heavy Tank); renders in `rev2/renders/`. `revision_sheet.py` (the full comparison set) is kept for when it is wanted.

### Mammoth Gate 2 approved, Gate 3 eight directions (2026-12-01)

- **Gate 2 approved (owner):** Revision 2, commit 320d61c, with all four refinements; no further geometry or material changes.
- **Gate 3 (lightweight, owner):** the eight directions at R 4 (the native 4x masters' scale, 96 samples, standard light and
  finishing; five reused from Gate 2, three new), `tools/blender/reference/mammoth/gate3/` (`renders/`):
  `eight_directions.png` (close up at 8 px a game px, at the masters' own pixels, and a layering check) and
  `gameplay_scale.png` (each direction beside the Heavy Tank's approved sheets at PC and iPhone normal zoom, scaled from the
  masters, plus Gate 2's real battle shots). Tool: `tools/blender/preview/gate3_sheet.py`.
- **Layering check:** hull, turret (pods, mantlets) and both guns rendered alone and stacked in art.js's order (guns in front
  of the turret when they point toward the camera) against the whole render, all eight directions: the only differences are
  the turret's and guns' shadows and occlusion on the deck, which a part rendered alone lacks and production keeps (its hull
  layer has the turret and guns present but unseen). No gun drawn over a pod or mantlet, or hidden wrongly, in any direction.

### Mammoth Gate 4: production and integration (2026-12-01, RA2 build; awaiting the owner's approval, not released)

- **Gate 3 approved (owner):** commit c4bdbdd is the Mammoth's approved geometry and preview state.
- **Production:** `mammoth_hd.py <layers> production` (32 facings at R 4, ~90 s each: hull, turret with the pods, `barrel`
  the right gun and `barrel2` the left, shadows, masks, lighting maps) and `cameo --hi`; geometry hash identical to c4bdbdd.
  The only script change: the star's team mask (its red is team colour, the gold edge not; the Heavy Tank's), replacing the
  Gate 2 placeholder. Packed: `pack.py <layers> . mammoth --muzzle 22.55 5.45 --turret-off -0.5 --muzzle-side 2.5 --gun-sides
  -1,1 --native soviets --cameo <dir>` -> `vehicles/mammoth/` (1.8 MB; sheets 2036 x 496; hash 9bd5f735ccb4). zc 4.0 (data.js tz).
- **Checks:** verify_layers.py: clipping and pivots fine on all 32 facings; layers put together match the whole renders at
  shift (0, 0) at the eight directions (mean colour difference 6-12 of 255); muzzle: the farthest gun pixel within 1.21 game
  px of the manifest point (mean 0.81): the blocky muzzle brake's corners stand 1.15 px off the gun's line (the line's length
  is from the geometry). Team colours: every side's colours through the mask, 0 red pixels left outside it (two facings and
  the cameo). battle.js (Medium Tanks against Mammoths, PC and iPhone): no errors, every Mammoth fires, wrecks charred and
  painted in. The approved tanks: `fidelity.js regress` + `fidelity_check.py --check` match their references (mtank, htank,
  ltank), sheets unchanged.
- **Game side (drawing only; no data.js, world.js, snapshot or server change):** rhveh.js `TYPES` adds `mammoth`; `VEH_PODS`
  (the pods' launch faces: 3.25 game px forward of the turret's pivot, +-8.5 to the sides, 6.55 above the turret pictures'
  centre); `vehPodShot(u)`: from the unit's own projectiles launched in the last 0.3 s (a host and an online copy both hold
  them) whether a rocket and no shell was fired; art.js: then no cannon or turret kick and the flash at the pod; a twin fired
  together (data.js `twin` without `stagger`) recoils the left gun 0.1 s after the right (world.js launches the second shell
  0.1 s later) with each gun's flash in turn; vehShotFix: each shell from its own drawn gun (by the sign of its offset across
  the gun line), each rocket from a pod's launch face, the pods in turn (by the unit's shot count). sw.js caches the sheets;
  perf.js names it.
- **Bug found and fixed (affects the approved Heavy Tank's drawing, not its art):** rhveh.js keyed frames type + part +
  facing with no separator, so `barrel` facing 20-29 and `barrel2` facing 0-9 were one key: the second gun drew the first
  gun's frame for facings 20-29 (pointing away) at facings 0-9. The Heavy Tank in the RA2 build has shown this since its
  integration (its left gun, facing down-right through down-left). Key now type + part + '#' + facing; both tanks' guns now
  come from their own frames (checked against the manifests). The Heavy Tank's fidelity check uses facing 12, so it never saw it.
- **Harness:** battle.js hides the Loading card before its shots (as fidelity.js; one run's PC shots were all under it).
- Previews: `tools/blender/reference/mammoth/production/` (facings32.png with the cameo, team.png, gameplay.png, ingame/ with
  MP4s and the recoil, rocket and wreck frames); tools: `tools/blender/preview/facings_sheet.py`.

### Mammoth Gate 4: twin-gun bug check (2026-12-01, owner: the production sheets showed one gun in several directions)

- **Root cause, two bugs:** (1) the preview tool `vehicle_compose.py` (used by facings_sheet.py, production_sheet.py and
  every sheet built from packed vehicles) drew only the layer `barrel`: a twin-gun vehicle's previews showed only its right gun
  (and that gun's shadow) at every facing; the packed sheets were complete. Fixed: every gun layer in the manifest's `guns`,
  the far one first as art.js, each with its shadow. (2) The game's frame-cache collision (rhveh.js, fixed in 3dd8b18): the
  left gun drew the right gun's facing 20-29 frame at turret facings 0-9; it affected the Heavy Tank since its integration.
  The owner approved the key fix (it restores the approved appearance; no gameplay change).
- **Regression check (new, lightweight):** `tools/blender/preview/twin_guns.js` (served over http): both twin-gun vehicles,
  32 hull facings x the turret at 0, 8 and 19 facings away, native and another side's colours: each gun's frame against its own
  packed frame (offset exactly, size at scale): 768 frames, all correct; with the old key it reports the 120 wrong ones
  (30 per vehicle and colours). With an out prefix it also screenshots both vehicles at the eight directions.
- Before and after: `tools/blender/reference/mammoth/production/twin_guns_before_after.png`; facings32.png and team.png
  rebuilt with the fixed tool (the sheets themselves unchanged). The Heavy Tank's `reference/htank/directions.png` was made
  with the old tool and shows one gun; it is a picture only (its regression check compares the sheets' hash), left as it is.

### Mammoth approved and locked (owner, 2026-12-01)

- **Gate 4 approved:** commit a5ae3f4 is the completed production and integration state; Revision 2 (320d61c geometry, c4bdbdd
  previews) the approved model. Both cannon corrections approved: the rhveh.js frame key (restores the Heavy Tank's approved
  appearance; no gameplay change) and the preview tool's twin guns (vehicle_compose.py). `twin_guns.js` is standard validation
  for every vehicle with more than one gun layer.
- **Regression baseline written:** `tools/blender/reference/mammoth/` (fidelity.json with sheets 9bd5f735ccb4; kept iPhone
  normal 42%, max 102%, PC 1x normal 83%, PC 2x max 123%, midnight max 45%; pairs; `directions.png` from the sheets). Check:
  `VTYPE=mammoth node tools/blender/preview/fidelity.js <run> regress && python3 tools/blender/preview/fidelity_check.py . <run> --type mammoth --check`.
- **Heavy Tank reference picture:** `tools/blender/reference/htank/directions.png` rebuilt with the corrected tool from its
  unchanged sheets (it showed one gun); its production assets and baseline untouched.
- **Workflow:** the owner's streamlined gates and lean reviews are in `docs/vehicle-art-template.md` section 5 and CLAUDE.md.
- Not released (the RA2 build keeps its last published version until the owner says). Next vehicle: the Allied Ranger, once
  the owner provides its concept art and authorisation.

## Allied Ranger, HD pre-rendered (2026-12-01, RA2 build only: approved, produced, integrated and locked; development complete; not released)

The fifth vehicle to the locked standard (`docs/vehicle-art-template.md`), Gate 2 of the four gates. Not in the game: no data.js,
simulation, renderer, packer, rh_vehicle.py or approved-vehicle change; no production sheets, wreck or build-menu picture.
- **Gate 1 (owner, 2026-12-01):** concept Option B, "Armored Ranger" (`voxels/ranger/gate1_concept_optionB.webp`; visual
  guidance only, nothing taken from it). Direction: compact Humvee-inspired reconnaissance car, four clear off-road tyres, an
  angular lightly armoured cab, an independently turning roof machine gun, reinforced bumper and military grille, rear spare,
  dark recessed windows, olive-drab metallic body, team-colour panels on the hood and doors, a restrained star; fast and light,
  never an APC, MRAP or small tank.
- **Model:** `tools/blender/ranger_hd.py` (`ranger.py` is the older voxel model, kept). Own geometry, the shared module only.
  One armoured band over the wheels (hood and rear deck), doors down to the sill between the wheels, squared fender flares (each
  one closed mesh, so no seams) over dark wells, a short four-door cab with the glass set 0.9 units behind proud pillars, sill
  and header rails (recessed windows), a leaning two-pane windscreen; an open cargo bed behind the cab (low walls, canvas roll,
  crate, the whip antenna on its rear left corner): a stepped cab-and-bed outline instead of a box, so it does not read as an
  APC. Front: a vertical-slot grille in an armour frame, square lamp housings with cross guards, a heavy bumper with a brush
  guard and shackles. Rear: tailgate, amber tail lights (red is team colour), the spare on a carrier, rear bumper. Tyres:
  radius 9.6 units, 28 alternating tread blocks that break the outline, beadlock rims, bright hubs.
- **Layers:** hull (body, wheels, the ring's fixed collar, the decals); `turret` = the weapon mount (turning ring, pintle,
  cradle, a low olive shield with wings, ammunition box and feed, case bag) on its own pivot 10 units (2.25 game px) behind the
  middle; `barrel` = the machine gun on its trunnion (receiver, feed cover, spade grips, a heavy barrel with cooling rings and a
  flash hider, drawn thicker than life: radius 1.75 units), so it can recoil as the standard's gun. Production `zc` 7 (the
  voxel jeep's turretZ) is a placeholder for Gate 4.
- **Size:** designed in proportion, then the whole car drawn at `RG_SCALE` 0.9 (1 unit = 0.225 game px; the Light Tank's
  turret uses a local scale the same way): 18.0 x 10.9 game px overall, body 14.9 long (data.js len 15, r 7: drawn length
  against r 2.6; Light 2.4, Medium 2.7), cab roof 6.7, gun line 8.3 game px. Smaller than the Light Tank (20.3 x 15.4).
- **Local materials (this script only):** olive drab (0.135/0.142/0.062 linear, metallic 0.48, roughness 0.48, the armour
  pipeline's variation, edges and wear), matte tyre rubber, dark tinted glass (roughness 0.16), parkerized steel for the mount,
  receiver and bumpers, a less polished gun steel, canvas, amber tail lamps. Team colour: the standard's royal blue (index 2):
  the hood plate and one plate across both doors each side, each with the white star (no wings), masked as the tanks'.
- **Sheets:** `tools/blender/reference/ranger/gate2/` (A model geometry, B directional readability, C comparison with the Light
  Tank R2 and Medium Tank R7, D materials; `renders/` the pictures behind them). Tool: `tools/blender/preview/ranger_gate2_sheet.py`.

### Ranger Gate 2 Revision 2 (2026-12-01, owner: Revision 1's geometry, silhouette, size and identity approved; one targeted pass)

Revision 1 is kept: `RG_REV=1` rebuilds it exactly (geometry hash 385305e5bb84, checked). Geometry and size locked: 18.0 x 10.9
game px, body, wheels, cab and windows, bed, spare, antenna, grille, bumper and the mount's position unchanged.
- **Armour variants** (`RG_MAT`, all three with the other Revision 2 changes): A the Revision 1 olive drab (control); B
  desaturated military grey-green from sRGB #777E76 (linear 0.168/0.19/0.163, a shade darker; metallic 0.42, roughness 0.52),
  the preferred direction; C Allied grey (0.255/0.255/0.295, metallic 0.52, roughness 0.5: toward the approved tanks, duller).
  Measured mean armour as rendered (R 4, facing down-right): Rev 1 #686A5B, A #656657, B #676B65, C #6B6B6F.
- **Edges:** key-facing highlights x0.7 on the armour, team colour, parkerized steel and rims (rims and hubs duller steel,
  0.4 grey), seams x0.8, the hammered relief x0.85: fewer bright sparkles on window frames, flares, hood edges and bumper.
- **Team colour painted in:** the hood and door panels are a skin 0.15 units proud of the body (no chamfer, no bolts), the
  stars just above it; same places and sizes. Checked for all six multiplayer colours through a rendered mask (new `mask`
  mode, as production renders masks): blue left outside the mask 0, 5 (edge pixels) and 0 px at three facings.
- **Machine gun:** a flat-sided rectangular receiver with recessed side plates, a top cover and latch, a charging handle, a
  feed tray; a perforated barrel jacket; the barrel radius 1.75 -> 1.5 units (-14%) in dark gunmetal (no bright steel, no
  rings); a smaller flash hider. The ammunition can is larger and defined (bracket, ridged lid, latch, handle, a rib) with a
  brass belt to the feed tray. Mount footprint, pivot, gun height and layer separation unchanged; the gun is still its own
  recoiling layer (muzzle 3.85 game px ahead of the centre against 4.2).
- **Sheets:** `tools/blender/reference/ranger/gate2/rev2/` (A variants, B gun, C eight directions of B, D beside the Light and
  Medium Tanks, E gameplay size PC and iPhone at normal and furthest zoom, F terrain: grass and a dirt road, dirt ground and the
  concrete pad on Village at noon, Lakeside's dark ground, G native pixels, T team colours); tool `preview/ranger_rev2_sheet.py`.
  Village placements for scene_pair.js: grass and road `--y0 -60 --x0 70`, dirt `--y0 70 --x0 40`, concrete pad `--y0 45 --x0 -15`
  (top row; the lower row stands on dirt).
- **Self-assessment:** B reads as a military grey-green, apart from both the grass and the Allied tanks' silver; C is closest
  to the tanks. The darker gun reads less on dark ground at the furthest zoom than Revision 1's bright barrel (its mass is
  kept, its sparkle is not). Lit by a structure's lamp (concrete pad), every variant brightens alike.

### Ranger Gate 4: production and integration (2026-12-01, RA2 build; accepted, see below; not released)

- **Approved (owner):** Gate 2 Revision 2, armour variant B, as the final design (the defaults `RG_REV=2`, `RG_MAT=B`; Revision 1
  and variants A and C stay buildable). Production model geometry hash b4db1f4fd519 = the approved review (e7f1d52).
- **Production:** `ranger_hd.py <layers> production` (32 facings at R 4, about 55 s each) and `cameo --hi`. New local step
  `fix_masks` (after production and cameo, or `<layers> maskfix`): each team-colour mask grows one pixel into strongly blue
  pixels next to it that it left out (the review's edge leakage; 777 px in the layers, 63 in the cameo). Packed:
  `pack.py <layers> . ranger --muzzle 6.1 1.27 --turret-off -2.25 --cameo <dir>` -> `vehicles/ranger/` (526 KB, the smallest
  vehicle; sheets 2044 x 192, shadows 2052 x 96; hash 71d3881faac7). Turret layer = the weapon mount (pivot 2.25 game px behind
  the middle, zc 7 = the voxel jeep's turretZ); barrel layer = the machine gun (muzzle 6.1 out from the pivot = 3.85 ahead of
  the centre, 1.27 above the mount pictures' centre).
- **Game side (drawing only; no data.js, world.js, snapshot or server change):** rhveh.js `TYPES` adds `ranger`;
  `vehTracerFrom(fx)`: bullets are tracer effects from world.js's muzzle (8 game px out); for a pre-rendered unit with a bullet
  weapon the tracer is drawn from its gun's drawn end (the shooter found once by its simulated muzzle among such units, kept on
  the effect; a guest whose unit has moved since keeps the old start). art.js: a pre-rendered machine gun recoils 0.6 game px a
  round on the shell recoil curve (tanks 1.6-2), the jeep's small flash at the gun tip; the tracer asks vehTracerFrom. sw.js
  caches the sheets; perf.js names it. overlap.js hides the Loading card before its group shot (harness).
- **Checks:** verify_layers.py (no clipping, whole-px pivots, layers against the approved renders at shift (0, 0), mean 3.5-5.5;
  muzzle within 0.39 px); new `preview/team_check32.py` (32 facings x 6 colours at 4, 2 and 1 px a game px: blue outside the
  mask 4 / 0 / 0 px, a windscreen reflection of the hood at facing 12; the Light Tank 93 / 4 / 0); new `preview/ranger_check.js`
  (line-ups beside the Light and Medium Tanks at normal and furthest zoom, PC and emulated iPhone; 8 Rangers firing: 64 of 64
  tracers from the gun tip exactly; wreck; 12 Rangers moving and firing, pre-rendered against ?veh=voxel); battle.js
  (`--mine ranger --theirs htank`); overlap.js (`--types ranger,ltank --faction allies`: 19.6 px apart, r 7); fidelity.js
  VTYPE=ranger (frames at 4 = the masters; kept iPhone normal 46%, max 98%, PC 1x normal 84%); the four approved vehicles'
  regression checks match their references. Draw calls and quads the same as the Medium Tank's in the same scene.
- **Wreck (deviation for the owner):** the established pipeline (rhveh.js BURNT from the same pictures, then painted into the
  ground under smoke) keeps the four wheels and cab in the charred sprite, but in play the smoke and the bake leave a dark patch,
  like the approved tanks'. A Ranger-specific wreck would change that shared pipeline; wreck work is a roadmap milestone.
- Sheets: `tools/blender/reference/ranger/production/` (A inventory, B 32 facings, C layers, D team colours, E cameo and wreck,
  F gameplay and directions, G zoom, H battle, I validation; `ingame/` MP4s, report.json). New sheet tool `preview/ranger_gate4_sheet.py`.

### Ranger accepted and locked: development complete (owner, 2026-12-01)

- **Final acceptance:** Revision 2, armour B, is the final Allied Ranger HD artwork. Accepted production reference: commit
  `02d1432` (sheets hash 71d3881faac7; model `tools/blender/ranger_hd.py`, geometry hash b4db1f4fd519; defaults `RG_REV=2`,
  `RG_MAT=B`; Revision 1 and variants A and C kept buildable as development references). Locked: model, geometry,
  dimensions, materials, the 32-facing 4x package (body, weapon mount, recoiling machine gun, shadows, masks, lighting maps,
  2x and 1x levels), the build-menu picture and the gameplay integration (rhveh.js, art.js recoil/flash/tracers).
- **Package:** `vehicles/ranger/` 526 KB on disk (colour 2044 x 192, mask, lighting map, shadow 2052 x 96, color_2, color_1,
  cameo and its mask, manifest); decoded 5.2 MB only while frames are made; the Ranger's frames about 4.5 MB of the 38.3 MB the
  five vehicles hold (by sheet area). Dimensions 18.0 x 10.9 game px (body 14.9); mount pivot -2.25, zc 7; muzzle 6.1 out,
  1.27 up (gun tip 3.85 ahead of the centre). Validation: `tools/blender/reference/ranger/production/I_validation.png`.
- **Regression reference:** `tools/blender/reference/ranger/` (fidelity.json with sheets 71d3881faac7; kept iPhone normal 46%,
  max 98%, PC 1x normal 84%, PC 2x max 122%, midnight max 42%; the pairs; directions.png from the sheets: new tool
  `preview/directions_ref.py`). Final checks at close-out: all five vehicles 'match the approved reference'; twin_guns.js every
  gun frame correct. Check: `VTYPE=ranger node tools/blender/preview/fidelity.js <run> regress &&
  python3 tools/blender/preview/fidelity_check.py . <run> --type ranger --check`.
- **Accepted limitations (owner):** the four windscreen-reflection blue pixels outside the mask (facing 12, full size only);
  the wreck as the shared pipeline makes it (poor visibility in play: an outstanding issue for a future shared destruction and
  wreck overhaul; the shared wreck system was not changed); physical iPhone performance unverified (emulation only: include the
  Ranger in future physical-device performance and stability testing).
- No further Ranger artwork revisions. Not released (the RA2 build keeps its last published version until the owner says).

## Allied APC, HD pre-rendered (2026-12-01, RA2 build only: approved, produced, integrated and locked; development complete; not released)

The sixth vehicle to the locked standard (`docs/vehicle-art-template.md`), Gate 1 of the four gates. Owner (2026-12-01): use the
"Allied Tracked APC" board (`voxels/apc/gate1_concept.webp`) as the Gate 1 art reference, fitted to the Allied APC's existing
data.js hull (`apc`: len 22, wid 14, r 9); compare at one world scale with the approved Ranger, Light Tank and Medium Tank from
their packed sheets; check that the troop compartment and the short roof gun read at PC and iPhone normal zoom; stop before
Blender. The Soviet `btr` is a separate type and out of scope.
- **Sheet:** `tools/blender/reference/apc/gate1/gate1_sheet.png` (profile and three-quarter rows, enlarged, at 3 px a game px:
  PC 1440 x 900 and iPhone 13 at normal zoom, and at 2: PC furthest out; the board's rear view) and the board's views cut out
  (`cut_*.png`). Tool: `tools/blender/preview/apc_gate1_sheet.py <repo> <board> <out dir>` (cut-out, measurements, sheet).
  Two fits, both labelled: the board's side elevation scaled to 22 game px long, beside the approved vehicles facing
  screen-left (1 screen px a game px along the length); the front three-quarter scaled to the width a 22 x 14 hull takes at
  facing pi/2 (its camera is lower than the game's 33.4 degrees, so it reads flatter and longer than the model will). Beside
  each, a plain block of the APC's envelope at the game camera.
- **Measured from the board at 22 long** (30.4 board px a game px): hull 8.9 game px from the track bottom to the roof; the
  weapon station 2.1 above the roof (top 11.0 = data.js tz 11), 2.8 wide, centred 10.0 behind the front (just ahead of the
  middle); barrel 2.5 exposed, 0.43 thick with its flash hider (the tube about 0.3). Drawn length against r: 22 / 9 = 2.44
  (Light 2.4, Ranger 2.6, Medium 2.7): no data.js change.
- **Keep:** the box hull (sloped glacis with the trim vane, flat roof, vertical sides, square rear), five road wheels a side,
  front sprocket and rear idler with exposed track, the side stowage boxes, the round commander's hatch, a cargo hatch, the
  caged headlights, the rear door with its frame and handles, amber rear lights (red is team colour), the small shielded roof
  weapon station (the owner's board; the data.js comment's "gunner at an M2 in the hatch" is superseded).
- **Readability (the sheet's 3 px rows):** the troop box reads at once as a tall flat-roofed carrier, clearly not a tank (no
  turret, no long gun); the rear door shows only from rear facings. The roof gun is a 7-screen-px stub one pixel thick: it
  reads as a bump, not a gun. The board's olive is the darkest, lowest-contrast vehicle on grass, and its one team-colour patch
  (a rear corner) is a few pixels: the side is unreadable at gameplay size.
- **Recommended changes (for the owner's decision):**
  1. *Gun:* keep it short but draw it larger than life, as the Ranger's: about 4 game px exposed and 0.7 thick (the Ranger's
     0.68), the station 3 wide with its shield, dark gunmetal with a lit top edge; muzzle about 5.5 game px ahead of the pivot.
  2. *Team colour:* a panel on each side of the troop compartment and one on the glacis (or roof rear), each with the star,
     painted in as the Ranger's (masked; all six colours checked at Gate 4), instead of the single corner patch.
  3. *Armour:* the Ranger's approved grey-green B (#777E76) so the Allied light vehicles match and it lifts off the grass
     (the board's olive kept only as its weathering); or the tanks' Allied grey if the owner prefers.
  4. *Height:* lower the hull from 8.9 to about 8 game px (roof mount top about 10): at the game camera the 22 x 14 x 8.9 block
     is visibly bulkier than the Medium Tank; 8 keeps the box character.
  5. *Troop compartment cues:* a deep seam and lit frame round the rear door, the rear roof cargo hatch large and outlined, a
     row of vision blocks, the rest of the roof plain so the box reads.
- **Technical:** layers as the Ranger's: hull (tracks, wheels, the station's fixed collar), `turret` = the weapon station on its
  own pivot, `barrel` = the gun (recoil); one gun, so no twin-gun check. The rear door stays shut (no animation planned).
  Production `zc` and the muzzle set at Gate 4.

### APC Gate 2: initial model (2026-12-01, owner: Gate 1 approved, "proceed to Gate 2"; awaiting approval)

- **Brief (owner):** an original model around the 22 x 14 hull keeping the sloped nose, exposed tracks, continuous flat troop
  roof, full-width closed rear ramp and a compact shielded machine-gun mount; the Ranger's approved grey-green Variant B; a
  royal-blue panel each side of the troop compartment and a smaller one on the glacis; the board's 8.9 game px roof kept for
  this preview (judge its bulk before lowering); a short gun, barrel about 0.7 game px with a lit upper edge, separate mount
  and recoiling gun layers as the Ranger's; a clear seam and frame on the ramp.
- **Model:** `tools/blender/apc_hd.py` (own geometry, the shared module only; materials local: Variant B armour #777E76 a shade
  darker, the Ranger's painted team blue, parkerized steel, dark gunmetal, a lighter steel strip along the barrel's top,
  amber rear lights). Layers: hull (with the emblems and the mount's fixed collar), `turret` = the mount on its pivot 0.5 game px
  ahead of the centre, `barrel` = the gun on its trunnion. `APC_GUN` (default 15 units) sets the barrel's tip for a longer try.
  Production `zc` 9.5 is a placeholder for Gate 4. Dimensions: `tools/blender/reference/apc/gate2/renders/dims.txt`.
- **Sheets:** `tools/blender/reference/apc/gate2/` A model (front and rear three-quarter at R 12, elevations, clay, layers,
  dimensions), B comparison with the Ranger, Light Tank and Medium Tank (packed sheets; x2, PC and iPhone normal zoom 1:1,
  iPhone device pixels, x3 inspection, silhouettes, battle screenshots PC 1440 x 900 and iPhone 13, `scene_pair.js --as apc
  --refs ranger,ltank,mtank --dirs 0,3,6 --pc pc1 --steady --spacing 30 --y0 150 --x0 -90`, no page errors), C checks (blue,
  gun, ramp, bulk). Tool `tools/blender/preview/apc_gate2_sheet.py`; `renders/` holds every picture behind them.
- **Measured:** blue share of the picture at normal zoom 7-8% from the sides and three-quarters, 4% facing down (the glacis
  panel), 0% facing up (no blue at the rear); Ranger 11%, Light Tank 9%, Medium Tank 18% (facing down-right). Picture area at
  the game camera: the APC 92-101% of the Medium Tank's at every facing, 127-140% of the Light Tank's.
- **Self-assessment:** the troop box reads at once as a carrier (no turret mass, no long gun, the ramp and door from behind);
  the blue panels read at normal zoom on PC and iPhone from every facing but straight behind. The bulk equals the Medium
  Tank's at the game camera (the 8.9 roof and a full-length box): lowering the roof to about 8 would take roughly 5-8% off.
  The gun reads as a short dark stub from the sides; end-on (facing down or up) the shield hides it and the lit edge is lost
  against the grey roof at 3 px a game px. Options for the owner: lower the roof; add length (`APC_GUN`) or a lighter
  barrel; a small blue panel on the ramp so the rear facing carries team colour.

### APC Gate 2 Revision 2 (2026-12-01, owner: one revision from 1ce011b; awaiting approval before Gate 3)

- **Change:** a small royal-blue panel (the masked Allied blue, `TEAM_IDX`, painted 0.15 proud) with a star on the closed rear
  ramp's upper part, on the vehicle's left (upper left from behind), 4.0 x 2.0 game px, clear of the troop door and inside the
  seam; the ramp handle moved below it. Roof height (8.9), gun length, glacis and side markings unchanged. `APC_REV=1` rebuilds
  the 1ce011b model (its R 4 picture facing up matched pixel for pixel).
- **Measured** (blue share of the picture at 3 px a game px): straight rear 0% -> 3.2%; rear three-quarters 4.4-4.5% -> 6.0-6.1%.
  The seam, frame and door outline stay visible round it at R 12 and at normal zoom.
- **Sheet:** `tools/blender/reference/apc/gate2/rev2/before_after.png` (straight rear and both rear three-quarters: R 12 at the
  game camera, normal gameplay scale 1:1, iPhone device pixels, x4 nearest, an iPhone 13 battle screenshot with the Medium
  Tank; `scene_pair.js ... --as apc --refs mtank --dirs 5,6,4`, no page errors); tool `preview/apc_rev2_sheet.py`; renders in
  `rev2/renders/` (R 12 rear views, all eight R 4 directions).

### APC Gate 3: eight directions (2026-12-01, owner: Gate 2 Revision 2 approved at 5b6a67b; awaiting approval before production)

- **Eight directions:** the approved Revision 2 R 4 renders reused (`gate2/rev2/renders/r4/`), no new renders. Sheets in
  `tools/blender/reference/apc/gate3/`: `eight_directions.png` (close up at 8 px a game px, at the masters' own pixels, the
  layering check) and `gameplay_scale.png` (each direction beside the Ranger, Light Tank R2 and Medium Tank R7 from their packed
  sheets at PC and iPhone normal zoom; real battle screenshots of all eight directions on PC 1440 x 900 and iPhone 13,
  `scene_pair.js --as apc --refs ranger,ltank,mtank --dirs 0,1,2,3` and `4,5,6,7`, no page errors).
- **Layering fix found by the check:** stacked in art.js's order (hull, then the gun over the mount when it points toward the
  camera, else under it), the gun layer's receiver, top cover and spade grips, which sit behind the shield inside the mount, were
  painted over the shield's top whenever the gun pointed toward the camera (10-30 px a direction at R 4: a dark blob on the
  mount). They are now a separate object on the mount (`receiver`, in the `turret` layer) in the same place with the same bevel;
  the gun layer (barrel support, barrel, lit strip, flash hider, sight) starts at the shield's face and still recoils. The whole
  vehicle is unchanged: 96-sample renders against the approved Revision 2 differ by 0.3-0.4 of 255 on average (noise; 0 and 3
  pixels over 24). The model's look and geometry are as approved.
- **Layering check, after the fix:** 3-10 px differ a direction (over 48 of 255), all a thin ring where the mount's turning ring
  meets the roof collar: the soft edge of a layer rendered alone (every turret has it). Before the fix 10-33 px (production-style
  layers) and 28-51 px (layers rendered without the other parts, which also lose their shadows on the roof).
- **New tool:** `tools/blender/preview/prod_layers_render.py` renders h/t/g/a layers as production does (each layer seen alone,
  the other parts present, unseen and casting), so the check measures draw order, not missing shadows. `gate3_sheet.py` now takes
  several reference vehicles (`--ref ranger,ltank,mtank`) and `--script`, `--battle-note`, `--layers-note` captions (the
  Mammoth's sheets rebuild as before). Renders: `gate3/renders/layers/` (after), `layers_before_fix/`, `battle/`.

### APC Gate 4: production and integration (2026-12-01, owner: Gate 3 approved at 7a80c24; approved at 4031023, see below; not released)

- **Production:** `apc_hd.py <layers> production` (32 facings at R 4, 20 min) and `cameo --hi`, the approved Revision 2 model
  with the Gate 3 layering fix. New local step `fix_masks` (as the Ranger's): 1308 px added in the layers, 112 in the cameo.
  Packed: `pack.py <layers> . apc --muzzle 4.37 0.525 --turret-off 0.5 --cameo <dir>` -> `vehicles/apc/` (736 KB; sheets
  2040 x 208, shadows 2044 x 132; hash b79ca6e43d00). Turret layer = the weapon mount with the receiver (pivot 0.5 game px
  ahead of the middle, zc 10: its pictures' centre above the ground); barrel layer = the gun from the shield's face (muzzle 4.37
  out from the pivot, 0.525 above zc: the gun tip 4.87 ahead of the centre at 10.5 game px).
- **Game side (drawing only; no data.js, world.js, snapshot or server change):** rhveh.js `TYPES` adds `apc` (the Allied APC;
  the Soviet `btr` keeps its voxel model); recoil 0.6 game px, the small flash at the gun tip and tracers from the drawn gun come
  from the shared code the Ranger added (art.js, rhveh.js vehTracerFrom); the cameo and the wreck from the sheets as for every
  pre-rendered vehicle; cargo pips unchanged. sw.js caches the sheets; perf.js names it.
- **Checks:** verify_layers.py (no clipping, whole-px pivots, layers against the approved Revision 2 renders at shift (0, 0), mean
  1.0-1.8 / 255; muzzle within 0.38 px); team_check32.py (blue outside the mask 0 / 0 / 0 px at 4, 2, 1 px a game px);
  production_sheet.py team (0 px); new `preview/apc_check.js` (a copy of ranger_check.js: line-ups beside the Ranger, Light and
  Medium Tanks at normal and furthest zoom on PC and emulated iPhone; 8 APCs firing: 48 of 48 APC tracers from the drawn gun tip,
  0 px off, at the expected height; it now matches shooters by height too, so a target rifleman standing beside another APC's
  gun is not counted; wrecks; 12 APCs moving and firing with frame times, pre-rendered against ?veh=voxel); battle.js
  (`--mine apc --theirs htank`: PC and iPhone, APCs fired, APC and Heavy Tank wrecks, no errors, MP4s); overlap.js (`--types
  apc,ltank --faction allies`: 20.6 px apart, r 9); fidelity.js VTYPE=apc (kept iPhone normal 41%, max 97%, PC 1x normal 80%);
  the five approved vehicles' regression checks all match their references.
- **Wreck:** the shared pipeline (rhveh.js BURNT from the same pictures, painted into the ground under the smoke): in play a dark
  patch, as the approved vehicles' (the owner's outstanding shared wreck item; not changed per vehicle).
- Sheets: `tools/blender/reference/apc/production/` (A inventory, B 32 facings, C layers, D team colours (32 facings x 6 colours;
  two facings and the cameo), E cameo and wreck, F directions and gameplay, G zoom, H battle, I validation; verify_layers.png;
  `ingame/` MP4s, report.json, the cited screenshots). Sheet tool `preview/apc_gate4_sheet.py` (a copy of ranger_gate4_sheet.py).

### APC approved and locked: development complete (owner, 2026-12-01)

- **Final approval:** Gate 4 at `4031023`. The Allied APC's HD artwork and gameplay settings are locked as submitted: model
  `tools/blender/apc_hd.py` (Gate 2 Revision 2, `APC_REV=2`, the default; the Gate 3 layering fix: the receiver in the mount
  layer), dimensions (hull 22.0 x 13.8, troop roof 8.9 game px), materials (Ranger Variant B armour, painted royal blue on both
  sides, the glacis and the rear ramp), the 32-facing 4x package `vehicles/apc/` (sheets hash b79ca6e43d00; 736 KB; mount pivot
  +0.5, zc 10; muzzle 4.37 out, 0.525 up), the build-menu picture and the integration (rhveh.js `TYPES`; shared recoil 0.6, flash
  and tracers). data.js unchanged (len 22, wid 14, r 9, weapon, carry 5). The Soviet `btr` stays voxel.
- **Regression reference:** `tools/blender/reference/apc/` (fidelity.json with sheets b79ca6e43d00: kept iPhone normal 41%,
  max 97%, PC 1x normal 80%, PC 2x max 121%, midnight max 40%; the pairs; directions.png from the sheets). Check:
  `VTYPE=apc node tools/blender/preview/fidelity.js <run> regress && python3 tools/blender/preview/fidelity_check.py . <run>
  --type apc --check` (written and checked at close-out: "matches the approved reference"). Added to `docs/vehicle-art-template.md`
  section 7 and to the CLAUDE.md regression list.
- **Carried forward (owner):** the APC joins the next physical-iPhone stability test (emulation only so far); its wreck
  readability (a dark patch in play, as every pre-rendered vehicle's) stays on the shared vehicle wreck task, not per vehicle.
- No further APC artwork revisions. Not released: the RA2 build keeps its last published version until the owner asks for the
  RA2 release.

## Soviet Wheeled APC (`btr`), HD pre-rendered (2026-12-01 to 2026-12-02, RA2 build only: approved, produced, integrated and locked; development complete; not released)

### btr Gate 2: initial model (owner: concept C "Scalloped Flanks" chosen at Gate 1, `voxels/btr/gate1_board.webp`)

- **Brief (owner):** an original low, long eight-wheeled carrier on data.js's `btr` (len 25, wid 13, r 9, tz 10, carry 5; all
  gameplay unchanged); keep C's inset roof, shallow faceted bow and four distinct open wheel arches a side; dark metallic armour,
  deep-red shoulder panels widened from the concept to read at phone size with the arches clear; a compact roof mount with one
  short heavy machine gun; visibly lower and longer than the locked Allied APC (c73b941); main roof about 7-8, mount top about
  9.3-9.9 game px; wheels in the hull layer, mount and recoiling gun apart; the drawn muzzle recorded.
- **Model:** `tools/blender/btr_hd.py` (own geometry, the shared module only; materials local: the Heavy Tank's and Mammoth's
  Soviet armour and red, matte tyres, duller hubs, parkerized steel, gunmetal with a lit top strip, amber rear lights). Layers:
  hull (body, eight wheels, the mount's collar), `turret` = the faceted mount on its pivot 1 game px ahead of the centre (with
  the fixed mantlet), `barrel` = the gun from the mantlet's face (the APC's Gate 3 layering lesson). `BT_GUN` sets the tip.
  Wheels at +-2.9 and +-8.4 game px (world.js VEH_DEATH throws the btr's wheels from +-3, +-8). Dimensions:
  `tools/blender/reference/btr/gate2/renders/dims.txt`.
- **Muzzle (for Gate 4):** tip 4.65 game px ahead of the mount's pivot (5.65 ahead of the centre), axis 8.6 above the ground:
  `pack.py --muzzle 4.65 <8.6 - zc> --turret-off 1`; production sets zc (placeholder 8.6 in the script).
- **Sheets:** `tools/blender/reference/btr/gate2/` A model (front and rear three-quarter R 12, elevations, clay, layers,
  dimensions), B comparison (chassis alone against the APC's, run from `apc_hd.py` unchanged by parts_render.py: side and game
  camera, silhouettes overlaid; one world scale with the APC and Heavy Tank from their packed sheets; PC and iPhone normal zoom;
  battle screenshots `scene_pair.js --as btr --refs apc,htank --dirs 0,3,6 --pc pc1 --steady --spacing 30 --y0 150 --x0 -90`,
  no page errors), C checks (wheel separation, red share, silhouette numbers). Tool `tools/blender/preview/btr_gate2_sheet.py`;
  `renders/` holds every picture behind them.
- **Measured:** hull 24.9 x 12.8, roof 7.5, mount top 9.53 game px (APC: 22.0 x 13.8, roof 8.9, shield top 11.3). At the game
  camera against the APC: picture height -10 to -13% at the three-quarters, -20% in profile; width +15% in profile; area -11 to
  -22%. Red share at 3 px a game px 10-14% by facing (Heavy Tank 16% red, APC 7% blue).
- **Self-assessment:** wheels: four separate tyres a side with an armour bridge between each pair read at PC and iPhone normal
  zoom from the sides and three-quarters (tyre gaps about 5-6 screen px at 3 px a game px); end-on they are hidden by the bow,
  and at the iPhone's furthest zoom they merge into a dark row. Red: the panels, folded over the fender edge, read from every
  facing, including straight ahead and behind, at about the Heavy Tank's share. Silhouette: plainly lower and longer than the APC
  (a flat wedge against its tall box); the bow's chamfered corners catch the key light as bright facets, as on the concept.
  Open points for the owner: no emblem (the concept has none; a red star could go on the glacis); the mount is compact and its
  gun a short stub at gameplay size, as asked.

### btr Gate 3: eight directions (2026-12-02, owner: Gate 2 approved at dc653b1; awaiting approval before production)

- **Eight directions:** the approved Gate 2 R 4 renders reused (`gate2/renders/r4/`; btr_hd.py unchanged since dc653b1), no
  new renders. Sheets in `tools/blender/reference/btr/gate3/`: `eight_directions.png` (close up at 8 px a game px, at the masters'
  own pixels, the layering check) and `gameplay_scale.png` (each direction beside the locked Allied APC from its packed sheets at
  PC and iPhone normal zoom; battle screenshots of all eight directions on PC 1440 x 900 and iPhone 13, `scene_pair.js --as btr
  --refs apc --dirs 0,1,2,3` and `4,5,6,7 --pc pc1 --steady --spacing 30 --y0 150 --x0 -90`, no page errors).
- **Layering check** (`prod_layers_render.py` at 64 samples, `gate3_sheet.py --layers`): 7-15 px differ a direction (over 48 of
  255; mean 0.9-1.3 of 255 over the vehicle), all in the mount's picture: a thin arc where the mount's turning ring meets the
  roof collar (the soft edge of a layer rendered alone, as every turret's; the APC's 3-10 px), and facing down 3 px where the
  gun's sleeve meets the mantlet. No gun pixels painted over the mount or mount over the gun, toward or away from the camera:
  no geometry change.
- **Readability:** the near-side wheels separate from the sides and the three-quarters (left, right, down-left, down-right,
  up-left, up-right) at PC and iPhone normal zoom; facing straight down or up the bow and rear hide them. The red shoulders read
  from all eight directions at both sizes (from ahead and behind as two long strips down the flanks plus the bow strips).
- `gate3_sheet.py`: captions for `apc` and `btr` in its reference names; `--title-note` for the sheet's title (default the
  Mammoth's " (Revision 2)", so its sheets rebuild as before).

### btr Gate 4: production and integration (2026-12-02, owner: Gate 3 approved at aac49c9; awaiting the owner's final approval; not released)

- **Production:** `btr_hd.py <layers> production` (32 facings at R 4, about 20 min) and `cameo --hi`, the approved model unchanged.
  New local `fix_masks` for red (the APC's step with a red test, amber lamps excepted): 596 px added in the layers, 41 in the cameo.
  Packed: `pack.py <layers> . btr --muzzle 4.65 0.0 --turret-off 1.0 --cameo <dir> --native soviets` -> `vehicles/btr/` (670 KB;
  sheets 2036 x 188, shadows 2032 x 140; hash 8c34b55ec4a9). zc 8.6 = the mount's middle and the gun's axis, so the muzzle lift
  is 0.0 (axis 8.6 above the ground, as recorded at Gate 2); the gun tip 5.65 ahead of the centre.
- **Game side (drawing only; no data.js, world.js, snapshot or server change):** rhveh.js `TYPES` adds `btr`; sw.js caches its
  sheets; perf.js names it. Recoil 0.6, the machine gun's small flash at the tip and tracers from the drawn gun come from the shared
  code (art.js `draw === 'apc'`, rhveh.js vehTracerFrom), the masters drawn as they are for the Soviets' main colour and its build-menu
  picture (manifest `native`), other sides through the mask. The voxel btr stays the fallback (`?veh=voxel`, sheets not loaded).
- **Checks:** verify_layers.py (no clipping, whole-px pivots, layers against the approved R 4 renders at (0, 0), mean 1.2-1.7 / 255;
  muzzle within 0.30 px); team_check32.py and production_sheet.py team, now reading red for a Soviet-native vehicle (0 / 0 / 0 px
  red outside the mask; 205 / 24 / 0 masked px not red: the panels' lit bevels and deepest shade); new `preview/btr_check.js` (a copy
  of apc_check.js, the btrs on the Soviet side): line-ups beside the Allied APC, Heavy and Medium Tanks, 93 of 93 tracers from the
  drawn tip (0 px off, at the expected height), wrecks, frame times (emulated, noisy); battle.js `--mine apc --theirs btr` (MP4s);
  overlap.js `--types btr,htank --faction soviets` (20.4 px apart, r 9; the build-menu picture in Soviet main and teammate colours,
  the Allies' colours, which cannot build it, keep the voxel picture as for the Heavy Tank); fidelity.js VTYPE=btr (kept iPhone
  normal 39%, max 94%, PC 1x normal 81%, PC 2x max 114%, midnight max 40%: PC 2x max 6-9 points under the approved vehicles, still
  over 100%); the six approved vehicles' regressions all match their references, twin_guns.js all correct.
- Sheets: `tools/blender/reference/btr/production/` (A inventory, B 32 facings with the cameo, C layers, D team colours (32 facings
  x 6 colours; two facings and the cameo), E cameo and wreck, F in play beside the APC, G zoom, H battle, I validation;
  verify_layers.png; `ingame/` MP4s, report.json, screenshots). Sheet tool `preview/btr_gate4_sheet.py` (a copy of apc_gate4_sheet.py).
- After the owner's final approval: the regression baseline (`VTYPE=btr fidelity.js <run> regress`, `fidelity_check.py --type btr
  --update`, pairs, `directions_ref.py . btr`), the template's and CLAUDE.md's lists.

### btr approved and locked: development complete (owner, 2026-12-02)

- **Final approval:** Gate 4 at `e1ddb10`. The btr's HD artwork and gameplay settings are locked as submitted: model
  `tools/blender/btr_hd.py` (concept C Scalloped Flanks; Gate 2 dc653b1, Gate 3 aac49c9), dimensions (hull 24.9 x 12.8, main roof
  7.5, mount top 9.53 game px), materials (the Heavy Tank's Soviet armour and red; shoulder panels folded over the fender edge, bow
  strips), the 32-facing 4x package `vehicles/btr/` (native soviets; sheets hash 8c34b55ec4a9, checked at lock: `pack.py --check`
  "sheets current"; 670 KB; mount pivot +1.0, zc 8.6; muzzle 4.65 out, lift 0.0: gun axis 8.6), the build-menu picture and the
  integration (rhveh.js `TYPES`; shared recoil 0.6, flash and tracers). data.js unchanged (len 25, wid 13, tz 10, r 9, weapon,
  speed, carry 5); the voxel btr stays the fallback (`?veh=voxel`, sheets not loaded).
- **Regression reference:** `tools/blender/reference/btr/` (fidelity.json with sheets 8c34b55ec4a9: kept iPhone normal 39%, max
  94%, PC 1x normal 81%, PC 2x max 114%, midnight max 40%; the five pairs; directions.png from the sheets). Written from one
  regress run (`fidelity_check.py --type btr --update`) and verified with a second, independent run: "matches the approved
  reference" (identical figures). Check: `VTYPE=btr node tools/blender/preview/fidelity.js <run> regress && python3
  tools/blender/preview/fidelity_check.py . <run> --type btr --check`. Added to `docs/vehicle-art-template.md` section 7 and the
  CLAUDE.md regression list.
- **Carried forward (owner):** the btr joins the next physical-iPhone performance and stability test (emulation only so far); its
  wreck readability (a dark patch in play, as every pre-rendered vehicle's) stays on the shared wreck task, not per vehicle.
- No further btr artwork revisions. Not released: the RA2 build keeps its last published version until the owner asks for the
  RA2 release.

## Ore Truck (`harv`), HD pre-rendered: Gate 1 reference (2026-12-02, RA2 build only; concept art and the Gate 1 review by the owner with ChatGPT; no modelling)

- **Sheet:** `tools/blender/reference/harv/gate1/reference.png`: the locked Ranger (sheets 71d3881faac7) and Soviet Wheeled APC
  (sheets 8c34b55ec4a9) from their packed sheets beside the current voxel Ore Truck, empty and full, at one world scale (8 px a
  game px; PC normal zoom), the load threshold, the eight directions full, and the facts below. Tools:
  `tools/blender/preview/harv_capture.js <out>` (the voxel truck's pictures from the game, kept in `gate1/voxel/`) and
  `tools/blender/preview/harv_gate1_ref.py <repo> <capture dir> <out.png>`. For other same-scale work use `vehicle_compose.py`
  on `vehicles/ranger/` and `vehicles/btr/` (never the locked sources).
- **data.js `harv`:** both factions, cost 1400, hp 600, heavy, speed 42, turn 3, sight 4, r 10, size len 24 x wid 15,
  `harvester`, capacity 1000, no weapon. Drawn length against r: 2.4 (Light Tank 2.4, btr 2.78).
- **Current drawing (models.js `harvModel`, voxel):** 24 long, 14 wide over the tyres, two axles at x +-6.5 with tyres of radius
  3.4, armoured cab x 1..8 (roof 12-13), hood and grille ahead, a domed ore bin over the rear deck (to 14) with a loading hatch;
  team colour on the cab, hood and mudguards; hazard stripes front and rear.
- **Load states:** two looks only. `hullSprite` draws `harvModel(pal, full)` with full = load over 30% of capacity (300): 0-300
  empty (an open hatch), over 300 a heap of ore in the hatch. No partial state, no gem look. Both looks are warmed in advance
  (art.js warm-up). `load` reaches online copies (not on netcore's skip list), so a guest sees the same look.
- **Behaviour to keep:** mining (60 a 0.3 s, ochre dust puffs at the truck; `u.anim` is not drawn); unloading at the Refinery dock
  (80 a 0.1 s, the truck turned to face -pi/2: up-right on screen); headlights at the cab's front corners (art.js navLights: x 8,
  5 out, 6 up; nightLights pools 17 and 30 ahead), fading as it faces up the screen; VEH_DEATH.harv (wheels thrown from (+-6, +-6),
  a crewman from (6, -2) at 7); look.js treats it as a "big" vehicle for tyre ruts; wreck, cameo and the voxel fallback.
- **Technical notes for later gates:** no turret or gun layers; the empty and full looks need two hull sets (a manifest and rhveh.js
  extension: one look per vehicle today); the lamps must sit where navLights puts them, or those positions move with the model;
  both factions build it, so the masters' native colour is a choice (the other side's colour through the mask).

## Allied Ore Truck (`harv`), Gate 1 concept assessment (2026-12-02, RA2 build only; awaiting the owner's approval; no modelling)

- **Sheet:** `tools/blender/reference/harv/gate1/gate1_sheet.png` (`tools/blender/preview/harv_gate1_sheet.py <repo>
  tools/blender/reference/harv/gate1/concept_allied.png <out>`): the owner's concept board, then the proposed sizes as a flat 2D
  envelope at the game camera (not a model), empty and loaded, beside the locked Ranger, btr and Medium Tank from their packed
  sheets and the current voxel truck: enlarged (8 px a game px) at three facings (incl. the unloading pose), PC normal zoom
  (3), iPhone 13 normal zoom (3 px canvas shown at 4.5 device px), PC furthest out (2).
- **Concept:** Allied only, six wheels, front gathering drum between yellow guards, enclosed conveyor, open rear hopper. Its
  top view is about 24 x 11 game px if 24 long (its "15" arrow is illustrative); the proposal uses the full 15.
- **Proposed sizes (game px):** 24.0 long, drum teeth at +12.0, rear bumper -12.0; 14.8 wide; drum axis +9.7, 2.25 up, 4.5
  across the teeth, 12.4 wide; 3 axles +4.6 / -3.6 / -8.6, tyres 5.8; cab x 2.0..7.4, 10 wide, roof 7.8 (lamp bar 8.8);
  headlights at the cab front, 4.0-4.8 out, 5.6-6.4 up; conveyor on the right side, drum housing up to the hopper lip (9.0);
  hopper x -11.8..1.2, 14 wide, floor 4.2, rim 8.8, front wall 9.3; heap crown 9.9. Tallest of the common vehicles by ~1.
- **Concerns for Gate 2+:** load looks need a second hull set (manifest `looks`, rhveh.js picks by `u.load > 0.3 capacity`,
  as models.js); only the hopper's contents differ, so the plan is a shared truck sheet plus a small "heap" overlay layer (a few
  % of the hull's pixels) rather than two full sheets; faction art needs a per-faction choice in rhveh.js (`TYPES` entry by
  type + faction, e.g. `harv` -> `vehicles/harv_allies/`, later `harv_soviets/`), a Soviet player meanwhile drawing the Allied
  masters in red through the mask or the voxel; drum as its own layer is possible later (rotation needs frames per angle; not
  now); the docked pose (face -pi/2) puts the drum against the Refinery and the hopper toward the camera; headlights move to
  the model's lamps (art.js navLights, only on Heron Fen's fixed night); wreck from BURNT; VEH_DEATH.harv wheel points.

## Allied Ore Truck (`harv`), Gate 2 model (2026-12-02, RA2 build only; awaiting the owner's approval; no production)

- **Model:** `tools/blender/harv_hd.py <out> concept [--hi]` (rh_vehicle.py; `HV_LOAD=1` for the loaded look). Measured 24.0 x
  14.9 x 10.25 game px (x -12.00..+12.03, y +-7.47); data.js `harv` unchanged (24 x 15, r 10, capacity 1000). Six wheels (axles
  +4.6 / -3.6 / -8.6, tyres 5.8), front drum (axis +9.85, 2.2 up, 10 flights with teeth, open yellow arm on the left, intake
  housing on the right, hazard-striped hood), cab x 2.0..7.4 (roof 7.8, lamp bar 8.5, emissive headlights at x 7.55, 3.9 out,
  5.9 up: art.js navLights still says 8, 5, 6 and moves at integration), conveyor on the right side from the intake over the
  front wheel to a head housing (10.25, the highest point) and a spout over the hopper's front wall; open hopper x -11.75..1.2,
  rim 8.8, grey lip 9.1, team-blue walls with silver stripes, yellow-black rear bumper, ladder, amber tail lamps.
- **Loaded heap:** its own part (`RH.PARTS['heap']`, parented to the hull root) so production can make it an overlay layer
  over one shared truck sheet: a fill under ~240 rocks (seeded), crown 10.2 a little behind the middle, below the lip along every
  wall so the rim stays visible.
- **Review sheets:** `tools/blender/reference/harv/gate2/` (`A_model.png` close-ups empty/loaded incl. the unloading pose,
  `B_gameplay.png` beside the locked Ranger, btr and Medium Tank: enlarged, PC normal, iPhone 13 normal, PC furthest out,
  `C_geometry.png` elevations, plan, clay, the heap alone, sizes; plus R 12 renders), built by
  `tools/blender/preview/harv_gate2_sheet.py <repo> <in dir> <out dir>` from R 12 and R 4 concept renders and parts_render.py.
- **Known at Gate 2:** the conveyor is on the right, so it reads in the right profile and the facings that show the right side
  (about half), and is hidden behind the cab when the truck faces down-left; the heap's colour is the ore's gold (gems would be a
  later variant).

## Allied Ore Truck (`harv`), Gate 4 production and integration (2026-12-02, RA2 build only; awaiting the owner's final approval; not released)

- **Sheets:** `vehicles/harv/` (1.1 MB, hash c89fd00bfdf5, native allies): one hull sheet from the empty truck (32 facings,
  `harv_hd.py <layers> production`) and the ore as an overlay layer (`HV_LOAD=1 harv_hd.py <layers> overlay`: the heap rendered
  with the hull present as a holdout, so the hopper's walls and lip cut it exactly where they stand in front; lit and shadowed by
  the truck; no shadow layer of its own), packed beside the hull in the same colour/mask/lighting-map layout (manifest
  `overlays: ['heap']`). No turret or gun layers. Cameo: the loaded truck (as the voxel truck's). The Ranger's mask-edge step
  (`fix_masks`) after production and cameo.
- **pack.py:** layers.json `overlays` packed as hull-fixed frames; a turret or gun layer empty at every facing is left out
  (both additive: the seven approved vehicles' sheets unchanged, their hashes checked by the regressions).
- **rhveh.js:** `harv` in TYPES; `ONLY = { harv: 'allies' }` with `activeFor(u)` in the hull, turret and gun wrappers: the
  Soviets' trucks (and any unit or wreck without a faction) keep the voxel truck until the tracked Soviet truck is ready.
  `hull(u)` picks the 'hull+heap' frame (the hull frame with the overlay drawn on, one canvas per facing and set, lighting
  maps composed alike, the hull's shadow) when `u.load > capacity x 0.3`, as models.js's voxel truck; no turret frames: turret
  and gun answer null. Build-menu picture for the Allies only (cameoOf already checks the faction).
- **Drawing-only changes elsewhere:** art.js `bakeWreck(..., seed, faction)`: an optional last argument (world.js passes
  `e.faction` with the seed slot left undefined; markArgs fills a null or missing seed, since the online relay turns undefined
  into null), so a Soviet truck's wreck stays voxel; older saves and marks without it draw the voxel wreck. art.js navLights:
  the pre-rendered truck's headlights at its lamps (x 7.55, 3.9 out, 5.9 up), the voxel truck's as before (8, 5, 6). sw.js
  ART and perf.js list `harv`. No data.js, simulation, AI, docking or server change; `harv` gameplay, load (capacity 1000,
  the 30% look switch) and unloading unchanged. VEH_DEATH.harv debris points left as they are (world.js; looks only).
- **Checks** (`tools/blender/reference/harv/production/`, sheets A-E, `ingame/` with two MP4s): clipping 0 px; pivots all
  on the grid; hull + ore from the sheets against Gate 2's whole loaded renders at six facings: shift (0, 0), mean difference
  3.4-5.2 / 255 (6.4-8.1 in the hopper: the finishing's edge along the rim); team colours (team_check32.py): 516 / 205 / 7
  px blue outside the mask at 4 / 2 / 1 px a game px, 486 of the 516 the shared silver armour's pale lilac edge highlights
  (the drum hood's front edge; not team paint), the rest dull glass and sky reflections; in game (`harv_check.js`: PC
  1440 x 900 and an emulated iPhone 13, Village at noon): no errors anywhere; Allied trucks 'hd' empty and 'hd+ore' loaded,
  Soviet trucks voxel; docked at a Refinery (facing up-right) loaded with the ore and at 20% without; a full drive-in, dock,
  unload (1000 to 0 in about a second, the ore gone at 30%) and drive-off on video; wrecks keep their faction (marks);
  midnight headlights on the cab. Frames for all eight pre-rendered types 58.9 MB, files 7.65 MB. The seven approved
  vehicles' fidelity regressions match and every twin-gun frame is correct after the rhveh.js and pack.py changes.
- **Open:** wrecks read as dark patches (the shared wreck overhaul, as for every vehicle); physical-iPhone performance unverified
  (emulation only): add the Ore Truck to the next physical-iPhone stability test.

## Allied Ore Truck (`harv`) approved and locked (owner, 2026-12-02; Gate 4 at `23306f1`; not released)

- **Regression baseline:** `tools/blender/reference/harv/`: `fidelity.json` (empty; sheets c89fd00bfdf5; kept iPhone normal 47%,
  max 102%, PC 1x normal 82%, PC 2x max 124%, midnight max 52%) and `fidelity-loaded.json` (the ore overlay on: 42 / 99 / 81 / 122
  / 49%), the pairs (`pair-*`, `loaded-pair-*`) and `directions.png` (eight directions empty and loaded from the sheets). Written
  from one run each and verified with a second, independent run: "matches the approved reference". Checks: `VTYPE=harv node
  tools/blender/preview/fidelity.js <run> regress && python3 tools/blender/preview/fidelity_check.py . <run> --type harv --check`
  and `VTYPE=harv VLOAD=1000 ... --type harv --load --check` (fidelity.js `VLOAD` parks the truck loaded; a turretless vehicle's
  turretPx is null; fidelity_check.py `--load` composes with the overlay and uses `fidelity-loaded.json`; defaults unchanged:
  the Medium Tank's check afterwards matches). pack.py --check: sheets current.
- **Carried forward (owner):** the next physical-iPhone stability test includes a full Ore Truck harvest and unload cycle (Allied
  trucks mining, driving loaded, docking and unloading at a Refinery, the ore look switching on and off). The wreck is left for
  the shared wreck pass (not per vehicle). No further Allied Ore Truck art revisions.

## Soviet tracked Ore Truck (`harv` for the Soviets), Gate 1 concept assessment (2026-12-02, RA2 build only; approved by the owner 2026-12-02)

- **Concept:** the owner's pick, `tools/blender/reference/harv/soviet/gate1/concept_soviet.png` (visual guidance only). It draws six
  big tyres; the owner's brief asks for a tracked truck with wide tracks, so the proposal puts wide tracks under the concept's
  other features (owner to confirm). Kept from the concept: the full-width spiked cutter drum between red armoured cheeks with
  lamps and low hazard stripes, the low boxy cab with roof lamps and twin exhausts behind it, the open ribbed elevator climbing
  behind the cab with ore on the belt, the broad flared hopper with a star panel and a steel lip, Soviet red with bare steel.
- **Sheet:** `gate1_sheet.png` there (`tools/blender/preview/harv_sov_gate1_sheet.py <repo> <concept> <out dir>`): the concept,
  an ore-path diagram (top view and right-side elevation with arrows), and the proposed envelope (2D, not a model) empty and
  loaded beside the finished Allied Ore Truck (its packed sheets, hull and ore overlay) and the locked btr: enlarged at four
  facings (incl. the Refinery unloading pose and both sides), PC normal zoom, iPhone 13 normal zoom, PC furthest out.
- **Proposed sizes (game px):** 24.0 x 14.8 (shared data.js `harv` unchanged: 24 x 15, r 10, capacity 1000, speed, docking and
  unloading). Tracks 3.4 wide each (v 4.0..7.4), u -11.6..+6.4, 3.4 high, red skirts over the top run. Drum axis +9.5, 2.4 up,
  4.8 across the spikes, 12.4 wide. Low cab u 2.8..7.4, 7 wide, set left of the middle (v -2.4..+4.6), roof 7.0 (Allied 7.8),
  exhausts to 9.2. Ore path: drum -> an open intake trough right of the cab (v -6.0..-2.8, from z 2.6 up to the elevator's
  foot at u 1.5, z 5) -> the open elevator (v -3.4..+0.2) to its head at 10.0 -> over the hopper's front wall (9.2). Hopper u
  -11.8..-1.4, 12.4 wide at the floor (3.8), 14.6 at the rim (8.6), lip 8.9; heap crown 9.8, below the rim at the walls.
- **For later gates:** a Soviet-native sheet set beside the Allied one (rhveh.js: a per-faction look for one type, e.g.
  `vehicles/harv_soviets/` chosen by `u.faction`, replacing `ONLY`; the same 'hull+heap' overlay, masters in Soviet red,
  `--native soviets`); the ore on the belt belongs to the overlay (loaded only); track animation is not in the standard (static
  tracks, as the tanks); wreck stays on the shared wreck pass; headlights for navLights from the model's cheek lamps.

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

## RA2 ground: photo detail, hill hollows, 3D grass and stones (branch claude/ra2-models, 2026-11-28, not released, both modes, looks only)

The owner asked for three things for the ground: real photo textures, better hill lighting, and standing ground detail. All
three are WebGL only. `?gl=off` draws the ground as before.

- **Photo detail** (gl.js ground FS `detail()`, `detBind`, texture unit 7). `textures/ground-detail.webp` is a 256 x 1024
  strip of four layers, loaded as a 2D texture array: grass (Poly Haven Rocky Terrain 02), earth (Brown Mud Dry), sand
  (Coast Sand 01) and snow (Snow 02). All are CC0 and credited in CREDITS.md. Each layer is high-passed (Gaussian 20 px
  removed, so the painted ground keeps its own large patches), averages mid grey per channel, and its contrast is set to
  a standard deviation of about 33 / 42 / 34 / 20.
  - The painted ground is multiplied by it: `c * mix(1, d * 2, k)`, with k = 0.75 (`?det=` to change, `?det=0` off).
    The colour is kept mostly to its light and shade.
  - The layer is picked per pixel by the painted colour: green for grass, bright and grey for snow (all bright ground on
    winter maps), bright for sand, otherwise earth.
  - It is sampled at two scales turned against each other (72 and 181 world px) so the repeat does not show.
  - It is not drawn under the marks of battle (the overlay's alpha), but it is applied in the stage 6 sheets too.
  - It is fetched only over http(s)/app, like the baked files: from file:// the picture would taint the canvas. It
    stays off (k 0) until loaded. Tests must use a local http server.
  - The file is in sw.js FILES. The owner's build must publish it as `textures/ground-detail.webp`.
- **Hill hollows** (gl.js light pass, the ground branch, `HOLLOW`). The bend of the slope is read from the ground's
  normals 16 view px away on each side (the divergence of the normal). Hollows, valley floors and hill feet get up to 30%
  shade; crests up to 6% light. Strength is 3.5 (`?hollow=`, 0 off) and the distance is `?hollowr=`. Only between
  ground pixels, and only when the sun pass runs (uSunK). The baked hill shading (HILL_SHADE) is unchanged, so this
  needs no rebake.
- **3D grass, shrubs and stones** (vox3d.js `groundProps`, `propModel`). These are small voxel models at VOX3D.D:
  - grass tufts: 4 variants of 9 to 14 bent blades, dark at the root and light at the tip;
  - shrubs: 3 variants of lumps;
  - stones: 3 variants, half sunk.
  - On winter maps the tufts are dry, the shrubs and stones carry snow.
  - They are scattered by a hash of the cell, so they are the same every frame and every battle: on 45% of grass and
    rough cells (terrain 0 and 1), 1 to 3 per cell; rough ground has more stones. None on ore, structures, walls,
    blocked or unseen cells.
  - They are sent to gl.js as one `g.vox` record per frame. Each part carries its own `lift` (gl.js voxPass sets uLift
    per part), so they sit on the hills and are depth-tested with the vehicles.
  - There are at most `PROP_MAX` (1400), and none below zoom 0.9. `?props=0` turns them off.
  - Called from ui.js right after the husks and bodies.

## RA2 side by side: warm ground, ragged edges, bigger outlined units (branch claude/ra2-models, 2026-11-28, not released, both modes, looks only)

The owner compared a RA2 screenshot with ours and asked for these changes ("Do 2, 3 and 4"). The start view went first
(ui.js: about 25 cells across, at most 1.5x; it was 18 cells, up to 2.5x).

- **Colour** (art.js `groundPixels`, RA2 temperate):
  - grass (`GRASSN`) moved from cool olive to warm yellow-green, [46,66,16] to [146,152,54];
  - dry patches toward gold;
  - rough ground more yellow;
  - earth and sand (`EARTH`) to golden ochre, [140,104,52] to [208,168,96].
- **Hard, ragged edges:**
  - The dirt's edge (`dv`) is jittered by noise at two scales (`rag`) and cut hard at 0.36, not faded. There is a worn,
    darker rim on each side (grass x 0.84; the sand's first 0.025 x 0.86).
  - Open grass has clumps of smooth sand where three scales of noise sum past 0.675 (`pa`). Their edge is darker, and
    the grass in a band just outside them is a little darker.
- **Bigger units** (art.js `UNIT_DRAW` 1.25): `drawUnitBody` scales the whole unit about its ground point: its picture
  or 3D model, shadow and flashes. Its footprint, weapons and hit boxes are unchanged.
- **Dark outlines on the 3D models** (gl.js voxPass):
  - Each model is drawn twice. First pass (`uOut`): the points 2 x RS px bigger, near black, pushed back 0.0015 in depth.
    Second pass: the model as before, which leaves a one-pixel dark rim round its outline.
  - The ground props skip it (`noOutline`).
- **Testing:** these need the ground rebaked. To test before a rebake, block `grounds/` and `cliffs/` so the ground is
  painted live (scratch side.js, `NOBAKE`).

## RA2 buildings: taller, darker, harder lit, outlined, lit windows (branch claude/ra2-models, 2026-11-28, not released, both modes, looks only)

The owner asked for "A, B, C and make them bigger" after comparing RA2 screenshots. The code is in models.js:
`structType`, `structTall`, `ra2Building`, called from `model()` for structure keys.

- **Bigger:** `structTall` stretches every building model to `STRUCT_TALL` (1.3) times its height above its 2 px pad,
  before it is dressed. Buildings with a turning head (`HEADS`: turret, ftur, aagun, sam) are left as they are, so the
  head stays on top. Footprints are unchanged.
- **A, colour and contrast:**
  - Every HD building (the hand-built Soviet ones too): pale concrete and grey steel go darker (Soviets 30% toward
    [118,112,104]; Allies only 12% toward [150,154,160], keeping their silver); the side's red and blue get richer.
  - renderVox lights `m.hard` models harder: 0.36 + 0.9 x the sun, against 0.5 + 0.68 (the same on average).
  - art.js `edgeDark` gives every HD picture a two-ring dark outline: x 0.4, then x 0.72.
- **B:** the automatic stacks and masts on every roof were tried and removed the same day. Owner: "Why are you adding
  smoke stacks to everything? The cooling tower already had a stack. Stop it." Each building keeps its own design. Any
  further skyline work is by hand, per building, and only if asked.
- **C, lights:** about 16% of window panes in walls glow warm amber (M_GLOW; only glass with wall above it within 4 px, so skylights such as the Allied War Factory's sawtooth roof stay dark), and amber lamps sit on the main roof's four
  corners.
- **Rebake:** this needs the sprites, the HD sprites and the normals rebaked, along with the ground and crags from the
  previous section.

## Allied buildings, their own set (branch claude/ra2-models, 2026-11-28, not released, both modes, looks only)

The owner asked: "Do 3 and redesign every building. They gotta look distinct."

- **Point 3, the Allied darkening, undone** (models.js `ra2Building`). Only the Soviets are darkened, 38% toward
  [104,104,96], and only they get the harder lighting (`m.hard`).
- **Every Allied structure redesigned** in lookstructs.js: `alKit` and the `Object.assign(TS_MODELS, {...})` block after
  the Soviet set. The earlier `*_allies` entries above it are overridden.
  - Materials, after the owner's reference picture: weathered light concrete (`vweather` 3, 0.5) and strong blue
    (pal.main) on metal: trim, frames, cabinets.
  - Shapes: rounded panel walls, blue-grey roofs with a pale cornice, ribbon windows of blue glass, domes, silos,
    dishes, masts, star roundels, crates, signs and low walls.
  - The places the game uses are kept: flag poles (FLAG_SPOTS), the factory door (x 20-52, y 44-46, z 1-16),
    HELIBASE_SPOTS pads, AIRFIELD_SPOTS stands, HEADS mounts (turret z 6, aagun z 1).
  - New vapour points: plantStacks allies power [43,9,20.5], apower [66,35,24.5], refinery on the silo heads. The
    Allied plants give vapour, not coal smoke (world.js plantSmoke).
- **Construction Yard** after the owner's ChatGPT reference (credited in CREDITS.md):
  - arched hangar with a star roundel and an open door under a hazard header;
  - control tower with a slanted glass cab, dish, antennas, and a flag (FLAG_SPOTS cy allies [17,35,40]);
  - fuel tanks, crane block, office, asphalt yard with yellow lines, walls, crates and signs.
  - The crane is a blue slewing crane (models.js `alliedJib`): SPINNERS.cy allies pivot (60,17) at 17;
    CRANE_HOOK allies [22,20,21,13]. The 4th value, new, is the tip's height above the pivot, where art.js hangs the
    cable from.
- **Heights after the 1.3x stretch:** `tallZ(z, type)` maps a model height to its stretched height for everything drawn
  on top of a building: crane and hook, the Soviet dish, banners, flags and smoke points. `STRUCT_FLAT` (helipad,
  airfield, depot) is not stretched, because aircraft and vehicles stand on their decks. The War Factory's door model
  (`FD` keys) is stretched with its hall.

## Painted pictures pilot: the owner's Construction Yard and grass (branch claude/ra2-models, 2026-11-28, not released, looks only)

The owner asked: "Can we not use the art and grass style that's exactly like the one in my picture?" This pilot uses
their ChatGPT picture of an Allied Construction Yard directly.

- **The yard** (`pics/cy_allies.webp`, plus `_mask.webp` for the side's blue), made by scratch scripts:
  - Cut out of the picture: the non-grass region joined to the slab, holes filled, nothing below the slab's two front
    edges.
  - Slab corners found in the picture: left (25,723), bottom (697,1007), right (1342,713).
  - Warped by the affine map that puts those corners on our plot's (world (0,72), (72,72), (72,0) through `toView`).
    The picture looks down at about 26 degrees and ours at 33.4, so this is a vertical stretch of 1.25.
  - Stored at K = 4 px per view px.
  - Its cast shadow on the grass is kept as semi-transparent black: grass darker than the local grass average, right
    of x 760, below y 470.
- **In the game** (models.js `PIC_STRUCTS`, `picSprite`):
  - `structureSprite` and `damagedSprite` return the picture when it is loaded (http(s)/app only; `?pics=0` for the
    voxel model).
  - Other sides: the mask's blue is recoloured to pal.main, keeping luminance. The painted flag (red, white and blue)
    stays as painted.
  - Damage stages: soot gradients at the voxel model's `damageSpots`, plus a darkening of 12% a stage.
  - The voxel crane (SPINNERS) and the animated flag are not drawn over it.
  - A new picture needs: an entry in `PIC_STRUCTS` with ox, oy, k from its warp; files in `pics/`; sw.js FILES; the
    owner's build publish list.
- **The grass** (`textures/grass-pic.webp`, gl.js `detail()`, `uGrassT` on unit 8):
  - Made from a clean patch of the picture's grass (600-1080, 20-230), un-squashed by 1/0.439 and made seamless by an
    offset cross-fade.
  - Where the painted ground reads as grass, it replaces it, keeping the painted light and shade (`lum / 0.40`,
    clamped 0.65-1.35).
  - Sampled at 26 world px (the picture's grain) mixed with a turned 61 px layer.
  - Not on snow or fen maps. `?grass=0` turns it off. WebGL only.

## RA2's camera angle and the reference picture's ground (branch claude/ra2-models, 2026-11-28, not released, both modes, looks only)

The owner asked for "option 2" (switch to RA2's angle) and said "the ground in my chat gpt picture is the closest to RA2".

- **Camera** (voxel.js `VIEW.elev`): now 30 degrees, RA2's 2:1 isometric (a cell twice as wide as tall); it was 33.4.
  Everything derives from `VIEW.F` and `VK`. Every bake must be redone after this.
- **Painted structures:** `tools/pics/cut.py <picture> <repo> <type> <faction> <w> <h> [seed_x seed_y]` cuts a
  structure picture out and warps it onto the 30-degree view. It writes `pics/<type>_<faction>.webp` and `_mask.webp`
  and prints the corners, the picture's own angle and the `PIC_STRUCTS` entry. The owner's yard picture is at about 26
  degrees, so it is now stretched 1.14 vertically.
- **Ground, following the picture:**
  - art.js `groundPixels` (RA2): no sand clumps, no dry patches, rarer rough ground. Dirt is soft light brown, `EARTH`
    [118,94,54] to [192,162,104], centred on the picture's (159,129,74), fading into the grass over a short ragged band
    with no dark rims.
  - gl.js: the picture's grass tile replaces the painted grass, shaded only within 0.8-1.2, with its turned second layer
    at 20%.
  - Hollows are off (`?hollow=3.5` to see them). The 3D grass, shrubs and stones are off (`?props=1` to see them).
- **Light:**
  - look.js `RA2_BASE`: no colour boost (sat 0), a neutral grade [255,255,252], almost no sun glow at the top of the
    screen (0.06) or shade at the bottom (0.03).
  - `HILL_SHADE` is 1.3 (it was the owner's 2.2 of 2026-11-19), because RA2's ground is lit almost flat.

## The owner's ChatGPT map picture: greener grass, photo earth (branch claude/ra2-models, 2026-11-28, not released, looks only)

The owner sent a ChatGPT map picture ("everything looks... how close it is to RA2... do whatever you can"). Its grass
averages (87,100,25): green, not olive. Its dirt (157,130,61) already matched ours.

- **Grass** (gl.js `detail()`): the grass tile is tinted (0.8, 0.92, 0.58) toward that green. It is varied in broad
  patches of lighter yellow-green and deeper green, using noise at 190 and 75 world px.
- **Earth and sand:** replaced by `textures/dirt-pic.webp` (Poly Haven CC0 "Grass Path 2", recoloured to the picture's
  tan; texture unit 9), sampled at 44 world px with a turned layer at 97.
- **Fix:** water and puddles are excluded from all four ground types (`wet`, the blue in the painted colour) and left as
  painted. Before this, the pond read as grass, and once excluded it was multiplied by zero (black).
- **Still different from the picture:**
  - trees (ours are round voxel trees; the picture's are realistic pines and broadleaf in dense clumps);
  - the map layouts (the village map is mostly wide dirt; the picture has narrow two-track roads);
  - the village houses;
  - rocks.
- **Painted trees** (2026-11-28, the owner's ChatGPT tree sheet; models.js `TREE_PICS`, `applyTreePics`):
  - `tools/pics/cut-sheet.py <sheet> <out.webp> <ref px> <view px> [K]` cuts each object off a sheet's plain grey
    background, with its shadow kept as see-through black. It puts each object's foot at the bottom of its trunk or
    base and packs them into one strip at K px a view px.
  - The trees were cut with ref 470 (the tallest pine's sheet px) to 44 view px.
  - Order: pines 0, 2, 4, 6, 8, 10, 11; leafy 1, 3, 5, 7, 9.
  - They are assigned into the existing voxel tree and pine sprite objects (`Object.assign`), so trees already placed
    change too. They sway and burn as before. Snowy pines and burnt trees stay voxel.
  - Their shadow is painted in; the separate shadow is a blank pixel.
  - The pictures are resampled to `HD.K` (trees are drawn raw, 1:1 on the view canvas).
- **Painted rock piles** (2026-11-28, the owner's ChatGPT rock sheet; models.js `ROCK_PICS`, `rockSprite`):
  - Cut with `tools/pics/cut-sheet.py` at ref 330 to 36 view px. The cutter now also finds grey rock on the grey sheet
    by its texture (local deviation over 0.035), groups pieces within 6 px, and trims a 2 px rim.
  - The ground is painted flat in world space and turned afterwards, so the piles cannot be painted into it. They stand
    upright in the list instead (art.js makeGround `rocks`, `G.ground.rocks`; ui.js kind `rockpic`, drawn with `blit`),
    centred on their spot.
  - Sizes: rocky cells 0.8-1.05; shores 0.32-0.47; fords 0.35.
  - Winter maps keep the painted voxel rocks.
  - Until the picture loads, an upright voxel rock stands in.
  - The baked ground no longer has rocks painted in, so it must be rebaked.
  - Our maps have almost no free rock cells: their rock is cliffs. The piles show mostly in fords and on shores until
    the maps get rock outcrops.

## Rock outcrops and groves on every map (branch claude/ra2-models, 2026-11-28, not released, BOTH modes: gameplay)

Asked "Both" when choosing the mode; owner: "1 yes but also remove rocks from the water, those looked bad".

- **No rocks in the water:** fords get no boulders (art.js makeGround). The random draws are kept, so the rest of the
  scenery stays where it was.
- **Outcrops and groves** (world.js `addOutcrops`, called in newWorld after `makeHeights`):
  - Clusters of rock (terrain 3, blocked, drawn as the painted rock piles) and forest (terrain 2) go on open grass. The
    same layout is used on every battle of a map: seeded from the map's name, so host, guests and server agree.
  - Rock first: about one cluster per 260 free cells. Then woods: one per 300. Rock blobs have a radius of 1.1-2.4
    cells; woods 1.6-3.4.
  - A cluster needs itself plus a 1-cell ring to be free grass. That rules out:
    - 11 cells round every start;
    - 2 cells round ore and gems;
    - 2 cells round dirt and roads;
    - houses, bridges, cliffs, walls, the map's 3-cell edge, and slopes steeper than 14 (`OUT_SLOPE`).
  - Clusters keep 3 cells apart, so open lanes run between them.
  - Up to 400 tries a cluster.
  - Result, rock cells a map: bridge 114, river 195, snowbound 482, lakes 375, twinlakes 103, village 147, frost 460,
    marsh 120.
  - `?outcrops=0` (or `OUTCROPS = false`) turns them off.
- **Checked:**
  - `tools/sim/map-check.js` passes on every map (starts reach each other, all ore reachable).
  - `tools/sim/teams.js river 1v1`, 2 games of 12 minutes: the computer builds, expands and attacks as before.
- Not yet: narrower roads.

## The owner's ground textures (branch claude/ra2-models, 2026-11-29, not released, looks only)

The owner made a ChatGPT sheet of three ground textures: grass, rutted dirt and rocky ground. It was cropped into thirds.

- **Grass:** `textures/grass-pic.webp`, made seamless with an offset cross-fade. Sampled at 60 world px, with a turned
  layer at 137. The earlier green tint is dropped (the texture's own colour), but the broad light and deep patches
  stay.
- **Dirt:** `textures/dirt-pic.webp`, the raw crop. It is not cross-faded, because that ghosted the ruts into rings.
  It tiles with MIRRORED_REPEAT, so the ruts run on across the joins, at 150 world px in one layer.
- **Rocky ground:** `textures/rocky-pic.webp`, on texture unit 10. It goes on the loose rock cells (the outcrops) with
  a skirt of rubble round them:
  - `uCellT` (unit 11) is a texel a cell: 255 on the cell, 200 within 1 cell, 110 within 2, never on water. It is
    rebuilt when the map changes and sampled smoothly.
  - Its edge is made ragged with noise at 9 and 3.5 world px.
  - Sampled at 52 world px.

## The owner's cliff face on the 3D crags (branch claude/ra2-models, 2026-11-29, not released, looks only)

- **The texture** (`src/cliffpic.js`, `CLIFF_TEX`, loaded before look.js; in index.html and sw.js):
  - The rock band (rows 216-574) of the owner's ChatGPT cliff strip, resized to 384 x 96. The last 48 columns are
    cross-faded into the first so it repeats left to right, leaving 336 x 96.
  - Stored as base64 RGB bytes, because the crags are built in JS from voxels, both in play and in the bake (file://,
    where a fetched picture is not allowed).
- **On the crags** (look.js `cliffRock3D`, sandstone branch, not on winter maps):
  - Each face voxel takes the texture's colour, sampled smoothly and brightened 1.12x because renderVox lights it
    again.
  - Along the face: u = (wx - wy), repeating every 4.9 x the crag's height (the band's aspect). Down the face:
    v = 1 - z / height.
  - Grass tops use the owner's grass colour [100,116,26].
- **Bake check:** tools/bake-cliffs.js now hashes `cliffRock3D` and the texture, so a change to either stales the crag
  bake (it didn't before).

## The owner's bridge, ore, gems and more ground textures (branch claude/ra2-models, 2026-11-29, not released, looks only)

- **Bridge** (models.js `BRIDGE_PIC`, `bridgeSprite`; drawn in ui.js before the list, upright):
  - The owner's whole-bridge picture (`pics/bridge.webp`), stretched by an affine map from three of its deck corners
    (L, F, R picture px) onto each straight bridge's deck, with half a cell more at each end for the approach slabs.
  - Bridges along y use it mirrored. Diagonal bridges keep the painted ones.
  - A span that has been destroyed is not drawn (its ruin shows).
  - Short, wide bridges (Twin Lakes) come out squashed and their posts lean.
  - The bridge sheet the owner sent first (pieces) was replaced by this picture before release.
- **Ore and gems** (`tools/pics/cut-field.py`; models.js `FIELD_PICS`, `fieldSprite`; art.js drawOre):
  - Each field picture is mapped onto 4 x 4 cells and cut into cell tiles at the 30-degree view. Each tile is the
    cell's own ground diamond plus the crystals rising above it.
  - There are 4 levels: crystals are removed at random as a cell is mined (0.3 / 0.55 / 0.8 / 1 kept). The removed
    ones are painted over with the blurred ground round them.
  - A cell draws tile (cx & 3, cy & 3), so blocks of 4 x 4 join up as in the picture.
  - Not on winter maps.
- **More ground textures** (gl.js `detail()`, units 12-15, `DET.more`; all seamless at 512 px):
  - Grass is the green grass. Dry grass covers broad noise patches (190 and 75 px). Grass with stones goes in sparse
    patches (260 and 90 px).
  - Dirt and sand: the dirt and sand textures, weighted by the painted ground's `di` / `sa`, at 64 px.
  - Water: the water texture drifting slowly (uTimeG), lifted 2.1x, wherever the painted colour is water.
  - Bug fixed: the loader had been inside the once-a-map block, so the textures never uploaded.
- **Texture units:** 16 are now in use in the ground shader (0-15), which is the WebGL2 minimum (iPhones have 16).
  There is no room for more; the next texture needs an atlas or a texture array.

## Painted civilian buildings (branch claude/ra2-models, 2026-11-29, not released, looks only)

The owner made two ChatGPT sheets: a 4 x 3 town sheet and 4 x 2 office towers. The town sheet's McDonald's picture was
left out (a real brand), which leaves 19 pictures.

- **The strip:** `pics/civilian.webp`. Each picture was cut from its grid cell: the town sheet by texture, against a
  blurred background; the towers by colour distance from the grass. The towers' cast shadows on the grass became
  see-through black.
- **Plots:** the corners are in models.js `CIV_PICS.items` (also `tools/pics/civilian-plots.json`). Each plot spans its
  picture's width: L and R at the extreme columns with 18 or more solid px. B is in the middle, at the 60th percentile of
  the lowest pixels there. The slope is 1:2.
- **In the game** (models.js `civSprite`, through `structureSprite` and `damagedSprite` for `hv:` types):
  - Each building is drawn on the largest square that fits its house plot, centred, by an affine map from the
    picture's plot corners.
  - Which picture: church → the church. Plots 3 or more cells across get an office tower half the time. The rest come
    from a weighted town pool: offices and flats common; the water tower, stadium and radio station rare. The pick is
    made from the type's hash, so it is the same in every game.
  - Damage: stages 1-2 add soot; stage 3 shows the ruin picture.
  - Not used for: the fountain, winter maps, or while held (fortSprite is skipped on a painted building, and the flag
    still shows).
  - The voxel house still provides hit boxes, garrison positions and the falling pieces.
- **Third sheet** (2026-11-29): 21 more pictures (5 + 5 + 6 + 5 in rows; the third row cut into six columns) appended
  to the strip, indices 19-39.
  - Picks are now by plot size: `CIV_PICS.small` (2-cell plots: mostly the two homes, plus flats, the office, the
    second gas station, the diner, stores, the water tower and the substation) and `CIV_PICS.big` (market, hospital,
    bank, courthouse, factory, radio mast, stadiums, cooling towers).
  - There are 14 towers for big plots, half the time.
  - The church picks one of the two churches.
  - Washing lines are not drawn by painted buildings.

## Copper Bluffs: a map traced from the owner's picture (branch claude/ra2-models, 2026-11-29, not released, both modes)

The owner sent a ChatGPT map picture (RA2 style) and asked: "can you now make this map? Get it to a 1 to 1 detail".

- **The picture:** `maps/designs/bluffs.png` (1536 x 1024). It shows a river with one steel bridge, two ore plateaus ringed by
  orange cliffs, a shelf over the river with gems on it, a gem field in the south-west, three concrete pads, dirt tracks,
  woods and rock piles.
- **Scale:** 30 picture px for one cell's diamond across, judged from the pads and the trees. The map is 120 x 120 cells.
  Its diamond holds the whole picture, centred. Past the picture's edges, cells take its edge band, mirrored as a triangle
  wave (300 px at the sides, 150 at the top and bottom). Ore, gems, pads and cliff faces are not copied there. The river runs
  on to the left and right corners.
- **The tracer** (`tools/map-from-picture.py <repo> [--debug out.png]`, then `tools/map-entry-bluffs.py <repo> out.json` writes
  the MAPS entry):
  - Water, woods, rock piles (`r`) and dirt are read from the picture's colours, about 13 samples per cell.
  - Dirt patches under 12 cells are dropped (they were sunlit grass).
  - Ore is read on the plateaus. Fields under 10 cells are dropped.
  - Everything else comes from its SPEC: the plateaus' outlines as seen, the ramps, the pads, the gems, the bridge's ends,
    the start positions and the tracks (picture px).
  - `--debug` draws the layout at the picture's view under the picture, plus `-whole.png`, the whole map's diamond.
- **Plateaus of any shape** (maps.js `mesaField`, `mesaDist`):
  - Each mesa with `mask` has its top where the map's `high` rows hold that letter. A cell is on the top where its ground
    point, 50 px up the screen, lies inside the outline as seen (the face covers the low cells behind it). Its contents are
    read 57 px up, as a top at h 1 is drawn 57 picture px high.
  - The tracer puts a rim of cliff (`#`) 1.6 cells wide round each top. It leaves out the ramps, and the shelf's open west
    side (a slope).
  - `mesaField`: how far each cell lies outside the top. `mesaDist` gives the distance every mesa rule used (top `0`, rim `r`
    1.6), so look.js crags (topOf, tAbs) and art.js `flush` work unchanged. mesaTops passes the field (`f`) to the ground
    workers.
  - Heights (world.js makeHeights): the traced mesas come after the shores, so their cliffs can stand over the river. Each
    `ramps` entry [x, y, dx, dy, half width, length] slopes down from the edge.
  - A: the north-west ore plateau, ramp east toward the north base. B: the south-east one, ramp west where the picture's
    track climbs. C: the shelf, open to the west over 52 cells.
  - The editor does not copy traced mesas (it only has round ones).
- **New map keys:**
  - `flat`: no rolling hills.
  - `outcrops: false`: no rock piles or groves added.
  - `roadLamps: false`: no street lamps along the tracks.
  - `roads`: tracks in cells. world.js genLayoutMap makes G.road from them (wheel ruts).
  - `pads`: concrete pads [x, y, w, h] (art.js `paintPads` in groundPixels, a 9th argument; groundKey includes them only on
    maps that have them, so the other maps' baked ground stays valid). Slabs of half a cell, each its own grey, with joints,
    cracks, stains, moss and a dusty rim. A start position on a pad keeps grass under it, not cleared dirt.
  - Layout `r`: a rock pile (terrain 3, not a cliff).
- **WebGL:** gl.js `detail()` now leaves near-colourless grey (saturation under 0.025 to 0.05) as painted. Before, the pads
  came out as the owner's dirt texture.
- **Bakes:** the crag code changed (`mesaDist`), so every map's crags were rebaked, and the ground and HD sheets for the new
  map. Until a map's crags are baked they are made in play very slowly (59 of 1211 after 70 s in headless).
- **Its own ore and gem fields** (owner: "The fields need to match the image"):
  - `tools/pics/map-fields.py <repo>` cuts them from the map picture itself. The gold is picked out by colour from the
    north-west plateau's field: an 8 x 8 cell diamond at (300, 122). The gems are everything that is not the grass or its
    shadow, in the shelf's field: 7 x 7 at (1300, 165).
  - It writes `pics/ore-bluffs.webp` and `pics/gems-bluffs.webp`, in cut-field.py's tiles, via two new options there:
    `CORNERS` (the diamond, instead of the picture's bounds) and `DIL=0`.
  - `DIL=0`: in a dense field the crystals touch, so the pieces are split where cell borders cross them, and each part is
    drawn by its own cell. Joined, nearly the whole field had gone to one cell.
  - MAPS `fields: { ore, gems, N, NG }`. art.js `mapFieldSprite` uses models.js FIELD_PICS' tile geometry. It lives in
    art.js, not models.js, because the sprite bake hashes models.js. The pictures load as the page loads; when they were
    loaded only once a cell needed them, most cells drew nothing.
  - `oreFull`: every ore and gem cell starts full (world.js genLayoutMap), so the fields are dense to their edges as in the
    picture. More ore than a graded field.
  - `smoothGrass`: no rough patches in the grass (art.js groundPixels, through `mapExtra`, which replaced `mapPads`). A
    rough patch had shown as a brown blotch in the south-east field.
- **Rebaking one map:** `tools/bake-ground.js` and `tools/bake-cliffs.js` take `--only <ids>`. They rebake those maps and
  keep the others' sheets and manifest entries. Use it when a change leaves the other maps' pictures as they were.
- **Picking it:** 1 v 1 (`teamSize` 1). The north base has the north-west plateau's ore and the shelf's gems; the south base
  has the south-east plateau's ore and the south-west gems. The starts are on the end pads, (34, 34) and (79, 82).

## The owner's Allied Barracks and War Factory; War Factory 3 x 3 (branch claude/ra2-models, 2026-11-29, not released, BOTH modes)

The owner asked for their two pictures as the Allied Barracks (2 x 2) and War Factory (3 x 3). Asked for the size,
they picked "3x3 for both sides, both modes".

- **Gameplay** (data.js): the `factory` is now 3 x 3 (was 3 x 2), for both sides.
  - Its exit cell follows: the middle column, one row in front.
  - The roll-out starts at the new front (world.js spawnUnit `outX/outY` from `p.w`, `p.h`).
  - The voxel factories still stand on the back two rows, with the front row a concrete apron.
  - The game server must be redeployed with the release (sizes must match).
  - Saves from before keep their 3 x 2 factories.
- **Exits:** world.js `clearExit(p)` runs whenever a ground unit is made. Idle ground units (not moving, no target or
  destination, not harvesters, not in a house) within 1.3 cells of the exit are sent 2-3 cells further out.
- **The pictures** (models.js `PIC_STRUCTS` barracks / factory allies; `pics/*_allies.webp` and `_mask.webp`):
  - The barracks came with a transparent background. The factory was cut from its dark, glowing background:
    low-detail dark pixels flooded from the edges, plus the soft grey smoke above the stacks.
  - Both are drawn from a slightly turned camera (left edge slope 0.35, right 0.5), so they are not stretched onto the
    grid. They keep their own proportions, are scaled to the plot's width (the slab's left and right corners on the
    plot's), and the slab's front corner sits at the plot's front.
  - Footprints and collision are the game's cells as before; the picture is only drawn.
  - With a picture, the voxel factory door, the flag (FLAG_SPOTS) and the lookfx living lights are not drawn.
- **Checked:**
  - The `allied2` scratch test: 4 soldiers and 4 tanks made from the new buildings all come out and spread, with no
    errors.
  - `tools/sim/teams.js river 1v1`: the computer builds 3 x 3 factories on both sides and plays normally.

## Bigger painted buildings, smaller ore and gems (branch claude/ra2-models, 2026-11-29, not released, looks only)

The owner: "Buildings need to be bigger and ore / gems need to be smaller."

- **Buildings:** `PIC_GROW` (models.js, 1.3) draws every painted structure (`picSprite`) and civilian building
  (`civSprite`) 1.3 times its plot's size. It grows about the plot's front corner, so the building stands where it did
  and rises higher and wider. Plots, collision and exits are unchanged.
- **Ore and gems:** the field pictures are re-cut at 8 x 8 cells (`FIELD_PICS` N 8, K 3; `tools/pics/cut-field.py
  <pic> <out> 8 3`), so the crystals are half their first size. A cell draws tile (cx % 8, cy % 8).
- **Civilian picks:** the pick now also mixes in the house's position (art.js drawHouse passes
  `type@cx,cy` to `civSprite`). Neighbouring houses often share a type string and had come out as rows of the same
  building. The water tower is out of the small pool.
- **Gems, the owner's loose-gem picture** (2026-11-29): round red, blue, green and violet stones scattered on grass.
  - Cut out against a 31 px median of the grass: a difference over 0.28 and not grass-coloured. Holes are filled,
    blobs of 15-3000 px kept, and the edge softened.
  - Cut into 6 x 6 cells (`FIELD_PICS.NG`) by `CLEAR=1 tools/pics/cut-field.py <pic> <out> 6 3`. CLEAR means the
    picture has no ground of its own: every opaque blob is a gem, and a mined one simply goes.
  - Our ground shows between the stones.
- **Ore and gems from one picture** (2026-11-29): the owner's picture of a gem field and a gold field side by side on grass.
  - Each field was cropped and cut out against a 31 px grass median. Blobs were kept by colour: gold (mostly yellow,
    bright) for the ore; red, blue, violet or green and bright for the gems. That drops strays such as the other
    field's pieces, soil specks and a bush.
  - Both are cut 6 x 6 (`FIELD_PICS` N and NG both 6) with `CLEAR=1`.
  - In CLEAR mode each crystal is drawn by one cell only: the cell under its lowest point (`owner`). Before, crystals
    near a cell edge were in two neighbouring tiles. On a hill those cells sit at different heights, so the copies
    doubled up into vertical streaks.

## The owner's second texture set (branch claude/ra2-models, 2026-11-29, not released, looks only, every map)

The owner sent six pictures ("updated texture files"). They are kept in `maps/designs/sheets/`: cliffs2, track, grass2,
trees2, shores and water2.

- **Grass and water:** `textures/grass-pic.webp` and `water-pic.webp`, cross-faded to tile and resized to 512. The new
  water is already the map picture's navy, so gl.js lifts it 1.25x, not 2.1x.
- **Trees and rocks:** `pics/trees.webp` (15 trees: oaks, leafy trees, pines and pairs; pines are 3, 4, 5, 6, 12 and 14)
  and `pics/rocks.webp` (6 piles).
  - The sheet's checkerboard was flattened to grey first, since the cutter took it for texture. Each tree row was cut on its
    own (cut-sheet.py: trees ref 290 to 44 view px, rocks 270 to 38).
  - Light fringe left by the background was cleared (alpha 0 where bright and grey).
  - Their tables are set in art.js over models.js TREE_PICS and ROCK_PICS, so the sprite bake stays valid.
  - The bushes, grass tufts and flowers on the sheet are not used yet.
- **Cliff face:** `src/cliffpic.js` is now the face of the cliff sheet's long wall (top row, x 380-684). Each column from the
  face's top to its foot was unrolled into a 96-row band, made seamless over 48 px and toned 0.9. All crags were rebaked.
- **Copper Bluffs' tracks:** now one cell wide (the tracer marks cells within 0.3 of the track, not 0.6).
- **Not used yet:** the track tile and the shore sheet (corner and edge pieces of rocky banks; they would need the shores
  drawn as tiles).

## Terrain pack (the standard look; branch claude/ra2-models, 2026-11-29, not released, looks only, both modes)

**Made the standard the same day** (owner: "I don't want the terrain pack to be an option. It should be the standard going
forward"). There is no switch any more.
- Its textures, trees and rocks were copied over the game's own (`textures/`, `pics/trees.webp`, `pics/rocks.webp`). The
  earlier files are in `backup/assets-2026-11-29/`.
- `TPACK.on` is always true. It stays only to mark the pack's changes in look.js and art.js.
- src/tpack.js sets the tables and the cliff face at load.
- The ground is baked again (`mapExtra` always carries `pack`), and every map's crags were rebaked with the new face.
- `cliffs-pack/`, the `--pack` bake option and the Settings button were removed.

What follows describes the experimental version first built. The switch, the separate `tpack/` pictures and the pack crag
folders it mentions are gone.


The owner had a terrain asset pack made externally to our spec (the "Red Horizon terrain prototype" zip, kept unpacked
outside the repo). They asked for it as a reversible, experimental upgrade, aiming at the bottom half of their comparison
image: the Copper Bluffs map picture.

- **The switch** (look.js `TPACK`): Settings > Graphics, "Terrain pack" (kept in localStorage `rh-tpack`; the page reloads
  to switch). `?tpack=1` or `?tpack=0` in the address wins. Off by default. Off, nothing changes: every change checks
  `TPACK.on`.
- **Backup:** `backup/assets-2026-11-29/` holds copies of textures/, the tree, rock, ore, gem and bridge pictures and
  src/cliffpic.js. The pack never overwrites them: its files are in `tpack/` and are loaded instead of them.
- **Building it:** `python3 -I tools/tpack/build.py <pack folder> <repo>` writes `tpack/`. After a rebuild, copy
  `tpack/defs.json` into `src/tpack.js` `TPACK_DEFS`.
- **Ground textures:** the seven pack textures, 1024 -> 512 (`tpack/textures/`, the same names), loaded by gl.js `texUrl`.
  - They are world-aligned and top-down as delivered, so the projection is not applied twice.
  - The repeats are kept (60, 64, 70, 64, 64, 52 and 90 px), and so are the 16 texture slots.
  - The grass is lifted 1.15x, because it was darker than the target.
  - The pack's textures are mirrored crops, and the mirror symmetry can show.
- **Trees and rocks** (`tpack/trees.webp`, `rocks.webp`; tables in src/tpack.js, set over models.js TREE_PICS and ROCK_PICS):
  - Cleaned up: holes left by the dark-background extraction filled with a shadow colour, specks dropped, the trees toned
    darker and less yellow (x 0.70 / 0.86 / 0.86).
  - A shadow painted down and to the right (the light comes from the upper left).
  - Scaled so the tallest pine is 44 screen px and the widest pile 52. Anchors at the foot.
  - Pines are 0-4 and 7; leafy trees are 5, 6 and 8.
  - The two bushes are not used (there is no ground-scatter slot).
  - models.js loads its own pictures too, so `tpackEnforce` puts the pack's back each second.
- **Cliff face** (`tpack/cliff.js`, 470 x 96, swapped into CLIFF_TEX by `tpackCliff`): Copper Bluffs' crags were baked with it
  (`tools/bake-cliffs.js --pack --only bluffs`, into `cliffs-pack/` and `cliffs-pack-hd/`). look.js cliffBakeStart uses them
  with the pack on. Other maps keep the game's face and crags.
- **Not used:** the bridge (a small bridge in a mostly empty canvas) and the ore and gem tiles (each a whole field squeezed
  into one cell's tile). The game's own are kept.
- **Ground painting with the pack** (art.js groundPixels `extra.pack`; with the pack on, the ground is painted in play and
  the baked ground is not used; the crags' bake key, `mapExtra(id, true)`, leaves the pack out, so baked crags stay valid):
  - **Rocky banks:** in place of the white surf line, wet dark stones at the water's edge. A bank about a cell wide of damp
    earth and stones (`bankAt`: the water field spread a cell) takes the place of the sand. The foam is at 0.3 (water still
    moves).
  - **Tracks:** along their lines (G.road), about 14 px wide with a ragged edge, not their stair-stepped dirt cells. Dirt
    cells within 52 px of a track are grass. The distance to the track comes from a 4 px grid (`roadDist`).
- **Colour** (look.js `TPACK_MOOD`): less colour boost (sat at least 0.03), a grade a touch below white and warmer
  (x 0.98 / 0.98 / 0.94), a little more shade.
- **Bake tools:** `--restamp` records a changed code fingerprint without rebaking. It is for changes that leave every picture
  as it was, as these do with the pack off.
  - The crag bake hashes the source text of the function that reads CLIFF_TEX, not its pixels. A new cliff face therefore
    does not show as stale, so rebake the crags by hand after one.
- **Not changed:** gameplay, pathfinding, the camera and the map layout.

## Terrain pack V2 (branch claude/ra2-models, 2026-11-29, not released, looks only, both modes)

The owner's V2 pack (red_horizon_v2.zip, with CLAUDE_README.txt and manifest.json). Per its readme, V2 is an incremental
prototype, not a native-resolution rebuild:
- the ground and cliff are reprocessed V1;
- trees and rocks are sharpened V1, and trees 12-15 are colour variants of the pines;
- the ore and gem fields are new, procedural, at four depletion stages;
- the bridge is the rejected V1 picture, for reference only, so ours is kept.

The target is the bottom half of the owner's comparison image (the Copper Bluffs map picture). V1 is backed up in
`backup/assets-v1-2026-11-29/`.

- **Build:** `python3 -I tools/tpack/build.py <V2 folder> <repo>` now writes straight to `textures/`, `pics/trees.webp`,
  `pics/rocks.webp` and `tpack/`. Copy `tpack/defs.json` into src/tpack.js.
- **Grass:**
  - The texture is graded a little toward the target (85% own colour, 15% grey, blue +14).
  - gl.js `GRASS_GAIN` (1.3) brightens only the grass, apart from the look grade.
  - TPACK_MOOD now darkens less (grade 1 / 1 / 0.97, shade +0.02).
  - Measured, with the grass picked out by colour: the game (104, 115, 38) against the target (111, 122, 32).
- **Less brown:**
  - The dry-grass and stony-grass patches in the shader are fewer and fainter.
  - The rubble skirt round rock cells is one cell, not two.
  - look.js `patchPicMake`: no warm "dry" soft-light patches, and less light and dark. They browned the grass and turned the
    pads tan.
  - Dirt away from tracks is only worn patches.
  - No worn paths (dressFor) on maps with their own `roads`.
  - Grass runs right up to the concrete pads.
- **Trees:** 13 (9 pines including the variants, 3 leafy, 1 narrow). The pines are toned a deep cool green (0.58 / 0.76 /
  0.70), the others as V1. Shadows are longer and darker, down and right (dx 0.72, alpha 0.55).
  - Woods: a second tree in a cell 12.5% of the time, not 50% (about 25% fewer trees). Every woods cell keeps its tree, and
    the cells block as before.
  - Pines are picked 65% of the time, not 40%.
- **Tracks:** half width 10.5 world px, not 6.5 (about 60% wider), fading into the grass over 8 px.
- **Banks:** denser stones (keep 0.62-0.95) and a continuous wet-stone edge at the waterline.
- **Concrete pads:** a neutral grey, square 16 px slabs in a grid, less moss and dust.
  - gl.js `co` leaves greys under saturation 0.05-0.09 as painted. Before, the pads took the dirt texture.
- **Ore and gems** (`tools/tpack/fields.py`: each stage's picture cut with cut-field.py, CLEAR, DIL=0, CORNERS 408,48 /
  816,252 / 0,252, N 8):
  - Tested on Copper Bluffs at all four stages (a field split into four bands).
  - The V2 gems are vivid and dense, closer to the target than before: `pics/gems-pack2.webp` (NG 8) on Copper Bluffs.
  - The V2 ore reads as thin orange flakes, so Copper Bluffs keeps the gold cut from its own picture. Other maps keep their
    fields.
- **Bridge:** kept.
- **Rebaked:** every map's ground and crags, normal and HD.

## Vegetation V3 tested, V2 trees kept (branch claude/ra2-models, 2026-11-29, not released, looks only, both modes)

The owner's V3 vegetation pack: 15 trees drawn for the game (8 conifers, 7 deciduous), straight RGBA at 4x, with their
shadows painted in and trunk-foot anchors in manifest.json.
- The pack is kept in `maps/designs/sheets/vegetation-v3/`. The V2 vegetation was backed up in
  `backup/vegetation-v2-2026-11-29/`.
- `tools/tpack/trees_v3.py <V3 folder> <repo>` packs it as delivered: the manifest's anchors at 4x, no shadow added (it has its
  own), each conifer at three sizes and each deciduous tree at two.
- **Verdict:** at gameplay scale (Copper Bluffs, zoom 1, with 3x crops beside V2 and the target), V3 was worse:
  - its conifers are smooth, flat-shaded cones and its deciduous trees pale blobs on stick trunks;
  - its shadows hardly show;
  - V2's textured, lit trees are closer to the target.
  So the V2 trees stay, as the owner asked.
- **Kept from the V3 work, on the V2 trees:**
  - `tools/tpack/tree_sizes.py <strip> <defs.json> <repo>`: each V2 pine at 0.82, 1 and 1.15 of its size, each leafy tree at
    0.85 and 1 (anchored at the same foot), so the woods are not one even canopy. 30 pines and 6 leafy trees.
  - src/tpack.js `tpackScenery` (called by art.js groundPainter after buildScenery) gives every tree in the tables a sprite of
    its own. models.js only makes 6 leafy and 5 pine sprites.
  - Conifers 70% of placements (was 65%).
- Wooded cells, blocking and pathfinding are unchanged.
- Trees are not part of the baked ground: a Copper Bluffs rebake came out identical, so the ground manifest was only
  restamped.

## Terrain tune: composition and lighting (branch claude/ra2-models, 2026-11-29, not released, looks only, both modes)

The owner asked for the V2 vegetation and current assets to be kept (no V3), and for the composition, lighting and terrain
rendering to be worked toward the target picture. No new artwork.

- **One place:** every value is in art.js `TERRAIN_TUNE`. `?tune=0` in the address puts back the look before it:
  - its ground values are in `mapExtra` (and so in the ground's key), so with `?tune=0` the baked ground and crags do not
    match and are painted in play;
  - git has the rest.
- **Forests:**
  - canopies 80% as wide (src/tpack.js `tpackNarrow`);
  - sizes by a slow noise about 3.5 cells across (art.js groundPainter `sizeNoise`): groups of big trees, middle ones,
    smaller ones between them; smaller inside a wood; the second tree in a cell always small;
  - 70% conifers;
  - every woods cell keeps its tree, and the cells block as before. The same draws of the random sequence, so nothing else
    moves.
- **Grass:**
  - `grassGain` 1.38 (+6% over 1.3);
  - `grassVar`: slow light and dark drifts and yellower patches in the shader, never brown;
  - TPACK_MOOD: no shade toward the screen's bottom (`moodShade` false).
  - The RA2 mood had no vignette already. What read as dark edges was mostly woods and that shade.
- **Cliffs** (look.js cliffRock3D, CLIFF_SA):
  - the face 25% brighter, the foot a further 18%;
  - warm orange and tan pushed into its lit parts;
  - no overhang warp low down (`cliffFoot`);
  - the cast shadow at 60%.
  - Under a plateau's rim the steep ground faces away from the light and was shaded nearly black, along with the painted
    rock ridge beneath the crags. Both showed between the crag columns as black caves. Now that slope near cliffs is only
    lightly shaded, and a plateau rim paints no ridge (`flush`).
- **Rocks** (art.js groundPainter; a random draw of their own, so nothing else moves). The existing rock piles (pics/rocks.webp):
  - on half the bank's water cells: one at the land side (30% big at 0.55-0.9, else 0.3-0.48) with 1-3 small stones
    (0.16-0.28);
  - on a third of the cliff cells with a lower open neighbour: a pile at the foot (0.4-0.85), often with a stone;
  - each turned either way at random (`flip`; src/tpack.js `tpackRockFlip`, used by ui.js).
  - Rims are left out: rock piles are not lifted onto raised ground.
- **Banks:** the earthy band starts later (0.26, not 0.16) and is broken by noise, so it is no brown outline. Wet stones
  stay at the waterline.
- **Tracks:**
  - half width 16 world px;
  - two ruts at 45% of it (each about a quarter of it wide), barely-worn grass between them and along the shoulders, the
    edge fading over 8 px;
  - the rut lines (paintRuts) spread to the ruts and at 60% strength.
  - Dirt away from tracks (the plateau ramps) is 45% as strong (`offTrack`).
- **Gold** (art.js mapFieldSprite, maps with their own fields): each cell's crystals drawn 1.2x about the cell's middle,
  with a second set (another tile of the field) shifted under them. The ore in the cell is unchanged: looks only.

## Terrain structure pass (branch claude/ra2-models, 2026-11-29, not released, looks only, both modes)

The owner asked for structural changes on top of the tune, not more colour: cliff geometry, roads, shorelines and grass
detail. The trees are kept as they are (V2, no V3).

- **Switch:** TERRAIN_TUNE's structural values. `?struct=0` leaves them out (and `?tune=0` leaves out both passes).
- **Cliffs** (look.js):
  - **The flat band on top was not the rim.** cliffLookFor's crag cells include plateau-top cells beside the rim, and filling
    the rim solid gave them full-height flat tops. That band, with a cell grid, was what read as a "dark green upper rim".
    On the plateau's top, `cliffHeight` now gives no rock.
  - `cliffSolid`, an escarpment: within a plateau's rim (`mesaDist` < r + 0.15) the rock is solid. It stands at the
    plateau's level at the inner edge and falls as e^2.4 across the rim to the foot, never below the ground. There are no
    grass gaps between columns and no flat shelf.
  - `cliffFacets`: the face is cut along its length into blocks about 15 px wide (uneven) and up into 2-3 tiers. Each
    block is set in or out (depth +-1.7), leans (tilt +-1.2) and takes its own light (0.74-1.24). Its stretch of the face
    band is its own, and the streaks are pulled 30% toward a warm orange-tan.
  - `cliffRim`: the lip is bare sunlit stone with some grass, and any top showing is the plateau's grass tone.
  - `cragFringe`: renderVox's anti-aliased edge left part-transparent pixels black, a dark line wherever two crags
    overlap. Those pixels now take their opaque neighbours' colour. Added to the crag bake's hash.
  - `mesaShade`: no crag shadow on ground within 10 units of the rock's height. They had shaded the plateau top crag by
    crag, the overlaps doubling into a grid.
  - Collision, heights and pathfinding are unchanged: only the crag pictures and the shadows changed.
- **Rim rocks** (`rimRocks`, art.js groundPainter): rock piles on 22% of rim cells, on the high side. Rock piles were
  already raised with the ground (ui.js onHill), so no new elevation code was needed.
- **Roads** (`roadPale`, art.js groundPixels):
  - same half width (16);
  - the whole track one pale worn band (the palest earths, sun-bleached), its edge ragged by noise, grass tufts creeping
    in, ruts only 16% darker;
  - paintRuts' lines are not drawn.
- **Shorelines** (`shoreGravel`):
  - the bank is one continuous embankment of grey-brown stones and gravel (two layers of stoneOn), darker toward the
    water, its edge ragged into the grass;
  - rock piles on 78% of bank cells (was 50%), big ones rarer and at most 0.65, 2-4 small stones (0.1-0.22) each.
- **Grass** (`grassDetail`, gl.js): a third layer of the tile (turned, at 97 px) against the repeat, and small zero-mean
  tufts, clumps and sunlit blades. The average is kept: (110, 120, 40) measured, as before.

## V4 cliff face, a test on Copper Bluffs (branch claude/ra2-models, 2026-11-29, not released, looks only; awaiting the owner's approval)

The owner's Red_Horizon_V4_Cliff_Pack: cliff_v4.png (1960 x 400), cliff_v4_legacy.png (336 x 96) and a preview. The pack is
kept in `maps/designs/sheets/cliff-v4/`. The face in use before is backed up in `backup/cliff-pre-v4-2026-11-29/`.

- **Built from cliff_v4.png, not the legacy file** (`tools/tpack/cliff_v4.py`, to `tpack/cliff_v4.js`, 588 x 96: the face's
  4.9 x height repeat; the loader takes any size):
  - rows 300 and below left out: grass and weeds at the foot;
  - columns 900-1060 left out: a smeared, streaky strip; the cut cross-faded over 40 px.
- **Copper Bluffs only:** MAPS `cliffTex: 'v4'`. src/tpack.js `tpackCliffFor`, called by look.js cliffLookFor each battle and
  in the bake, puts V4 or the pack's face into CLIFF_TEX. `?cliffv4=0` for the pack's face there too.
- **No double darkening:** V4 has its light and shade painted in. With it (cliffLook.v4) the structure pass lights its blocks
  0.9-1.1 (not 0.74-1.24) and pulls the colours 8% toward warm (not 30%).
  - The per-block offset into the band is off, so its formations run whole. With it on, they broke into 15 px streaks.
- **Unchanged:** the structural renderer (escarpment, blocks, rim, fringe fix, shadows), heights, collision and pathfinding.
- **Bakes:** only Copper Bluffs' crags were rebaked, normal and HD. Other maps' crag pictures are byte for byte the same
  (the change applies only with V4). The ground was only restamped, as its pictures are unchanged.
- **To apply V4 everywhere** (when approved):
  - set the default face to V4 (`cliffTex` on every map, or make it the pack's face in src/tpack.js);
  - rebake all crags, normal and HD.
  - The crag bake's code hash only sees the default face's first bytes, so rebake by hand.

## V5 cliff geometry, Phase 1 (Copper Bluffs only; branch claude/ra2-models, 2026-11-29, not released, looks only; awaiting approval)

The owner approved Phase 1: structural cliff geometry on Copper Bluffs only, with V4 as a temporary colour source.
- **Switch:** MAPS `cliffV5: true` on Copper Bluffs (src/tpack.js `tpackV5For`). `?v5=0` gives V4 as it was.
- **Kept as they were:** HILL_DRAW 2.5, the layout, gameplay heights, blocking, pathfinding, aircraft and camera.
- **Separate from gameplay:** only the crag pictures (look.js cliffHeight / cliffRock3D) and the ground paint changed. The
  rules never read either.
- **Masses** (look.js `v5Mass`, `v5Height`):
  - the rim's rock is built of the cells of a jittered grid 44 world px apart (Voronoi), so each mass is 30-80 px across,
    with straight edges, running across neighbouring cells;
  - each mass has its own top: from the plateau's level at the rim's inner edge down to 70-100% of it, a broken rim;
  - each has its own reach (0.78-1.08 of the rim) and steepness, a small tilt and an oblique turn (up to about 25 degrees),
    so the faces meet at angles;
  - at about 38% of the boundaries between masses, a gully 5-10 px wide is cut back by up to 80%. It is never cut at the
    rim's inner edge, so it opens no way up;
  - the rock stands at least V5_FILL (3) over the blocked rim everywhere, so no grassy slope shows that might look
    walkable;
  - talus: broken heaps 2-8 high at the foot.
- **Colour:**
  - V4 with its painted light and shade mostly taken out (`CLIFF_TEX_FLAT`: each texel pulled 58% toward its blurred
    neighbourhood), so the geometry's light is not laid on painted light;
  - each mass its own shade, from pale gold to deep orange;
  - talus and gully floors in sandstone rubble;
  - a lowered mass's top in patches of grass and pale stone.
- **Light:** renderVox's `hard` light (the RA2 buildings'): brighter lit planes and deeper turned-away ones, the same on
  average. voxel.js is unchanged, so no sprite rebake.
- **Ground** (art.js groundPixels, `extra.v5`):
  - scree and fallen stones about the cliffs' feet on the low ground (soft field round the cliff cells);
  - under the rim, where a gully shows the blocked ground, shaded sandstone rubble.
  - Rock piles at cliff feet: more (60%) and smaller (0.28-0.52, stones 0.12-0.24), none big enough to hide a unit.
- **Ready for the V5 art** (src/tpack.js `tpackV5Tex`):
  - `TPACK_CLIFF_V5` (the unlit band, base64 RGB, any size) is used as it is when present;
  - `TPACK_RELIEF_V5` (greyscale, the band's size): look.js cliffRock3D sets the face in or out by it, white forward.
  - Put each in a tpack/ script, loaded in index.html and sw.js.
- **Checks:**
  - tools/sim/map-check: unchanged rules. "Open cells mostly under drawn rock" is 184 (V4: 192; mostly the shelf's top,
    from before). The 9 ore cells under rock are from before.
  - Village's crags rebaked byte for byte the same (V5 is gated), so other maps' bakes were only restamped.
  - HD: the crags are baked at HD. In a slow headless browser HD ground tiles are still being painted for a minute or two
    (a flat grey stand-in), so wait about 100 s before an HD screenshot.

## V5 cliff geometry, Phase 2: the V5 artwork (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

The owner's V5_cliff_assets: cliff_v5_color (1960 x 400, unlit), cliff_v5_relief (1960 x 400, L, white forward),
cliff_v5_rim (1960 x 120), scree_v5 (1024 x 1024) and boulder_v5_01-08. Kept in `maps/designs/sheets/cliff-v5/`.
- **Phase 1 is backed up** in `backup/v5-phase1-2026-11-30/` (Copper Bluffs' bakes and src/tpack.js). `?v5p2=0` shows
  Phase 1 in play (painted then, as its key differs from the baked one), and `?v5=0` V4.
- **Inspected before baking:**
  - colour and relief: seamless (0.0 difference across the wrap); the colour band has no painted light;
  - rim and scree: seamless; their stones are lit from the upper left, as everything is;
  - boulders: clean alpha. Slivers off the source sheet (4 and 8) and stray specks (3 and 7) were removed: only each
    boulder's largest piece is kept.
- **Build:** `tools/tpack/v5_phase2.py <folder> <repo>` writes:
  - `tpack/cliff_v5.js` (about 720 KB, in index.html and sw.js): the colour band 588 x 120, relief 588 x 120 (1 byte a
    texel), rim 588 x 36 and scree 256 x 256. A script, because the crags and ground are made in the bake from file://.
  - `pics/boulders-v5.webp` and `tpack/boulders-v5.json`: widest 46 screen px, foot anchors, a soft shadow added down and
    right (they had none; their own light is kept).
- **Renderer** (look.js; all under cliffLook.v5p2):
  - `v5Face`: the face's outward direction from the plateau's smooth field (mesaDist), and two lookups along the face
    (x - y and x + y) weighted by how it turns. One coordinate alone stretched faces turned the other way.
  - The relief carves the face along that direction, at up to about 4 world px (white forward, black a gully). The Phase 1
    mass-edge gullies are off, so the relief makes the gullies. The masses still give the broken rim.
  - The colour band is used unlit, as the geometry's hard light shades it, with a grade, no light: warmed (r 1.07, b 0.8)
    and its own tones spread 1.25x. Measured face: (153, 110, 54) against the target's (156, 123, 56). The mass tint is
    at 35%.
  - Rim strip: on the lowered masses' tops and the lip, world-fixed.
- **Ground** (art.js):
  - the scree tile (128 world px a repeat) in a ragged band reaching 2.4 cells from the cliff cells, on the low ground and
    the rim, never on a plateau's top (G.hgt over 20), darker under the rim;
  - the tile rides in `mapExtra` (`extra.scree`); groundKey names it (`mapExtra(id, true)`) rather than hashing it.
- **Boulders:** the cliff-foot and rim piles on Copper Bluffs use the V5 boulders (rockpic `b5`, src/tpack.js
  `tpackBoulder`, flipped at random): 161 of them. Other rocks are unchanged.
- **Checks:**
  - map-check is the same as Phase 1 (rules unchanged; 184 open cells under drawn rock, the 9 ore cells from before);
  - Village's ground and crags rebaked byte for byte the same, so other maps were only restamped;
  - HD crags are baked;
  - HD screenshots need about 110 s in headless Chromium for the HD ground to finish.

## V5 cliff geometry, Phase 3: structural refinement (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

The owner: Phase 2's formations were too smooth and vertically uniform, and Phase 1 had more depth.
- **Phase 2 is backed up** in `backup/v5-phase2-2026-11-30/`. `?v5p3=0` shows Phase 2 in play (painted then);
  `?v5p2=0` shows Phase 1 and `?v5=0` V4.
- **Visual elevation per map** (maps.js `mapHillDraw`: a map's `hillDraw`, else 2.5; `?hilldraw=N` overrides it on one
  device for testing):
  - look.js `HILL_DRAW` is now kept current per battle (`hillDrawSync`: in gLift, hillMax and cliffLookFor; gl.js before
    its uHD uniform). That covers the ground mesh, units, trees, rocks, shadows and crags.
  - art.js vehicle tilt reads HILL_DRAW (it was a copy of 2.5).
  - world.js `jetHill()` (jets over the drawn hills; was JET_HILL 2.5) reads mapHillDraw. maps.js is loaded by the game
    server too, so client and server agree for a map's value. The address override is client-only, so test it offline.
  - Gameplay heights are not touched.
  - mapExtra carries `hillDraw` when it is not 2.5, so the bakes' key changes with it.
  - Tested at 2.0 and 1.8 by baking Copper Bluffs' HD crags at each. The committed map keeps 2.5 until the owner picks.
- **The artwork is loaded only where needed:** tpack/cliff_v5.js is no longer in index.html (only in sw.js ART, cached in
  the background).
  - src/tpack.js `tpackV5Load` adds it when a map with cliffV5 starts. cliffsReady holds the loading card until it is in.
  - cliffLookFor rebuilds once it arrives; art.js newGround repaints the ground then, unless the ground is baked.
  - The bake tools and map-check add the script themselves.
- **Rock over walkable cells (the 184 flagged cells):**
  - Cause: the structure pass's solid rim filled every point within the rim's reach, open cells too: ramp cells, the
    shelf's open slope, and the slope at the foot of each rim (its gameplay height still ramps down there).
  - Phase 3 draws V5 rock only over blocked cliff cells (look.js cliffHeight). map-check: 0 open cells under drawn rock,
    and the 9 ore cells under rock are gone.
  - That walkable slope now shows as what it is: grass with a few stones, as in the target. Before, a bug painted it as
    blocked rubble: the scree's reach field had been used for "under a rim"; now CB, the cliff cells only.
- **Geometry** (look.js; L.v5p3):
  - the relief in terraces (35% raw, 65% posterised to 4 levels): planar steps, not the rounded columns its smooth
    gradients gave;
  - each mass cut into 2-3 tiers along a diagonal fracture (slant per mass). Each tier is a plane of its own depth, lean and
    slant: stepped ledges, fractured planes;
  - Phase 1's mass-edge gullies come back, at 0.6, alongside the relief;
  - masses reach 1.04-1.26 of the rim with a steeper fall (power 4-7): buttresses standing to the blocked cells' edge;
  - talus only at the outer fifth.
- **Colour:**
  - the unlit band, less orange (r 1.06, g 1.01, b 0.86; tones spread 1.15);
  - about 24% of masses grey-violet and 26% pale sandstone;
  - occlusion from the relief (0.7-1) and darker gully mouths (0.82), as the band has no light of its own;
  - the mass tint at 15%; renderVox's hard light as before.
- **Rim:** the lip mostly grass (bare stone at 18%) and the rim strip in patches (noise), so no continuous brown band.
- **Base:**
  - talus boulders only in clusters (a slow noise over the cells, about 40% of cliff cells), 1.25-1.5x there, none
    elsewhere;
  - the scree in patches along the feet, not on every cliff;
  - the blocked foot band in pale scree.
- **Checks:**
  - map-check on Copper Bluffs: OK, no problems (the 184 open cells under rock and the 9 ore cells are gone);
  - Village's ground and crags rebaked byte for byte the same (Phase 3 is gated), so the other maps were only restamped;
  - tools/sim/teams.js ran headless on Copper Bluffs (the game server's way, jetHill on maps.js) for 6 minutes with no
    errors.
- **Comparisons** (HD, the same camera): Phase 1, Phase 2, Phase 3 at 2.5, 2.0 and 1.8, and the target. In headless
  Chromium some HD ground tiles are still a flat grey stand-in after 110 s: a test artefact.

## V5 cliff geometry, Phase 4: final polish (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

The owner approved Phase 3 at 1.8x and asked for a finishing pass, not a redesign.
- **Elevation:** Copper Bluffs `hillDraw: 1.8` (maps.js and tools/map-entry-bluffs.py), permanent. All its ground and crags
  (normal and HD) are rebaked at it.
- **Switches:** `?v5p4=0` shows Phase 3 (src/tpack.js `tpackV5P4`). The other switches remain (`?v5p3=0`, `?v5p2=0`,
  `?v5=0`, `?hilldraw=N`).
- **Fractures** (look.js, L.v5p4):
  - each tier's boundary is jagged by noise;
  - a second, crossing fracture splits every tier into two parts, each at its own depth and angle (`sub`), so no block
    stays a rectangle.
- **Contrast:** the relief occlusion runs 0.55-1.08 (was 0.7-1) and gully mouths are 0.72, so the crevices are deeper and
  forward faces a little brighter. No added light, so nothing is shaded twice.
- **Colour:**
  - warmer (r 1.12, g 1.02, b 0.8);
  - grey-violet masses 9% (was 24%), with a grey hint on a further 15%;
  - pale masses 14% (was 26%), more ochre;
  - copper masses 19%;
  - a sandstone saturation lift (1.22).
  - Measured face: (143, 113, 61) against the target's (145-154, 114-124, 55-62).
- **Unchanged:** the rim, clustered talus and ground transitions.
- **Checks at 1.8:**
  - map-check: Copper Bluffs OK, 0 open cells and 0 ore cells under drawn rock;
  - tools/sim/teams.js: 10 game minutes, no errors;
  - jets (server/headless.js, the server's way): world.js jetHill() = 1.8; the cruise top-up is (30 x 0.866 x 1.8), max
    altitude 77; over plateau b the top-up shrinks as it should; the jet came back and landed (altitude 0);
  - in the browser (a power plant on plateau b, Heavy Tanks on its ramp, a helicopter and a jet over it): the building
    stands level on the top; the tanks tilt on the ramp (art.js vehicle tilt now reads HILL_DRAW) and sit on it; the
    shadows are as before.
  - Village's crags rebaked byte for byte the same, so the other maps were only restamped.
- **The grey HD ground patches are a test artefact, not on real hardware:**
  - the HD renderer uploads at most 6 new ground tiles a frame (gl.js), and headless SwiftShader draws about 1.2 frames a
    second, so the last tiles in view arrive after minutes; the stand-in is flat grey till then;
  - art.js had finished painting every tile by 30 s (`ground.missing` 0);
  - a screenshot after 240 s shows none;
  - at 30-60 frames a second the same uploads take well under a second.

## V6 Phase 1: shorelines and water (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

The owner approved V5 Phase 4 as the cliff baseline and locked it: cliff geometry, materials and 1.8x. V6 changes no
cliff code. Copper Bluffs' crags were rebaked only because the ground key changed, and came out byte for byte the same.
- **Switch:** MAPS `shoreV6: true` (src/tpack.js `tpackV6For`). `?v6=0` shows before.
- **Existing artwork only:** the V5 scree tile, the V5 boulders, procedural slabs. No new texture slots (a uniform, `uV6`).
- **Shore** (art.js groundPixels, extra.v6):
  - a rocky embankment out to about 1.6 cells (`bankW`: the water field spread 5 x 5 at 0.8 cells), its width varied by
    a broad noise along the bank;
  - from the water out: warm tan sandstone slabs (`slabAt`, a jittered grid of 13 px slabs, each its own tan, darker
    joints) and big stones, then the V5 scree tile (pebbles, gravel) thinning into the grass, with grass tufts through it;
    damper toward the water. No outline;
  - at the waterline, wet warm slabs and stones in place of the grey wet-stone line, and a sandy-green shallow (60%,
    fading over 0.22 of the water field) deepening to slate.
- **Bank rocks:** the grey rock piles on the banks are replaced by V5 sandstone boulders on about 28% of bank cells (big
  0.5-0.65 at a quarter of them, else 0.24-0.44), none within 1.8 deck widths of a bridge end.
  - From a draw of their own (r6). The grey piles' draws are still taken, so the cliff-foot rubble did not move.
- **Water** (gl.js, uV6):
  - desaturated 32% and lifted (1.27, 1.16, 1.18): measured HD (52, 67, 97), sat 0.47, against the target's (54, 67, 96),
    0.44 (was (38, 60, 96), 0.62);
  - slow, faint light ripples (6%);
  - painted crests at 25%; look.js drawWater crests at 0.15 (was 0.3) and foam at 0.12 (was 0.3).
- **Bridges** (the art unchanged): mapExtra carries the bridges' ends (`extra.bridges`). At each end a pale worn dirt apron
  about the deck's width, ragged and narrowing into the track, and no bank stones on it.
- **Unchanged:** collision, water boundaries, pathfinding, map layout and camera. map-check is OK (0 open cells and 0 ore
  cells under drawn rock). Village's ground rebaked byte for byte the same.

## V6 Phase 2: shoreline and water refinement (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

V6 Phase 1 is approved as the baseline. No cliff code changed. The crags were rebaked for the key alone, byte for byte the
same in normal and HD.
- **Switch:** `?v6p2=0` shows Phase 1 (src/tpack.js `tpackV6P2`); `?v6=0` shows before V6.
- **Shore** (art.js groundPixels, extra.v6p2; existing art):
  - an irregular warm orange-ochre embankment out to about 1.6 cells;
  - big rounded stones (`roundStone`, 13 px grid, radius 3.5-7.5) in clusters, a few flat slabs (stretched, ochre),
    medium stones, gravel (the V5 scree tile, warmed) and bare warm soil between;
  - stones lit from the upper left (`ochre`: mostly orange-ochre, now and then grey-brown);
  - grass pushing in in irregular tongues (noise), less toward the water; damp toward the water;
  - a dark, wet edge just at the water (wv to 0.575): wet ochre stones half under water, dark soil, a glint now and then,
    a film of water over the outer part.
- **Bank boulders:** the V5 boulders in clusters (a slow noise: 60% of bank cells inside one, 6% outside), sizes mixed
  wider (0.16-0.69), spacing looser; their own draw (r6), so the cliffs' rubble is unmoved.
- **Water** (gl.js uV6 = 2):
  - the texture's repeat and drift damped to 45% about its own mean (its smallest mip), with a third, still, turned
    layer at 211 px at 20%, so no repeat lines up;
  - softer, broader ripples (5% at 41 px, 2% at 13 px, slow);
  - the colour as Phase 1: measured HD (53, 67, 97), sat 0.46.
- **Abutments** (`abutAt`): pale dressed stone blocks at each bridge end, broad at the deck (about 0.85 of its width
  along, 0.7 across), narrowing and breaking up into the worn track, the outer blocks fading. The bridge model is unchanged.
- **Ready for the V6 package** (not supplied yet; until then the above is used):
  - `tools/tpack/v6_art.py <folder> <repo>` builds `tpack/v6_art.js` (`TPACK_V6`: shore 256 x 256 and water 512 x 512 as
    RGB base64, boulder and abutment tables) and `pics/boulders-v6.webp` and `pics/abut-v6.webp` (cut to the largest
    piece, foot anchors, a soft shadow added).
  - Loaded only for a map with `v6Art: true` (src/tpack.js `tpackV6Load`; cliffsReady waits; `?v6art=0` leaves it out).
  - Used:
    - the shore tile for the embankment (160 world px a repeat);
    - the water tile uploaded into the water slot (15) on that map only, the usual one put back elsewhere (no new slot);
    - the boulders for the bank stones (rockpic `b6`);
    - the abutments at each bridge end (`ab6`).
  - With baked ground, only the standing stones are remade once it arrives. The bake tools and map-check add the script
    when it exists.
  - Tested end to end with a stand-in package built from existing art (then removed): loaded, used, no errors.
  - To finish: set `v6Art: true` on Copper Bluffs (src/maps.js, tools/map-entry-bluffs.py), add the files to sw.js ART,
    rebake, compare.
- **Checks:** map-check OK (0 open cells and 0 ore cells under drawn rock). Village's ground rebaked byte for byte the
  same.

## V6 Phase 3: the V6 shoreline package (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

The owner's Red_Horizon_V6_Shoreline_Pack:
- shoreline_embankment and water_tile (1024 x 1024 RGB, seamless; the water's mean is exactly 54, 67, 96);
- ten shoreline boulders (180 x 140 RGBA, 4x), and an atlas of them;
- two bridge abutments (200 x 160 RGBA).

It is kept in `maps/designs/sheets/shore-v6/`. Phase 2 is backed up in `backup/v6-phase2-2026-11-30/`.
- **Build:** staged under the names tools/tpack/v6_art.py matches: shore, water, boulder_01-10 (the singles, not the
  atlas), abut_01 (left) and abut_02 (right). The script's `shore*` would have taken the boulders too. Output:
  `tpack/v6_art.js` (1.5 MB, lazy, Copper Bluffs `v6Art: true`, in sw.js ART) and `pics/boulders-v6.webp`.
- **Each part on its own** (`?v6shore=0`, `?v6water=0`, `?v6boulders=0`, `?v6abut=0`; src/tpack.js `tpackV6Has`), each
  compared in HD. All four kept:
  - **embankment:** natural mixed sandstone, rounded stones, gravel and a little grass, in place of Phase 2's procedural
    stones. The wet edge at the water is kept (procedural);
  - **water:** in the water slot on this map. The renderer darkens and cools water (the tile showed as 30, 49, 78), so it
    is calibrated once (x 1.78, 1.37, 1.23) to show as its own colour, with no further grade: measured HD (49, 64, 95),
    sat 0.49, against the target's (54, 67, 96). The Phase 2 damping is not applied to it. Phase 2's water was
    (53, 67, 97); either is within a few levels of the target;
  - **boulders:** the bank boulders (113), clustered and sized as Phase 2. One soft engine shadow is added (the script);
    the pictures keep their own contact shading;
  - **abutments:** flat ground pieces painted into the ground (not standing sprites, which would be drawn over units),
    through the inverse of the view (art.js groundPainter `abutPics`, with the bridges in decorate):
    - anchored at the middle of the stone edge that faces the deck, half a cell beyond its end;
    - sized so that edge spans the deck's width as seen (x 1.15);
    - baked with the ground. Phase 2's cobbled pads are off when they are present.
- **Loading:**
  - the crags' bake waits for the package, as the ground's key includes it. Without the wait, the first check missed and
    the crags were made in play;
  - with baked ground, only the standing stones are remade when the package arrives; unbaked (HD) ground is repainted.
- **Checks:**
  - cliffs rebaked byte for byte the same, normal and HD;
  - map-check OK (0 open and 0 ore cells under drawn rock);
  - Village's ground byte for byte the same.

## V6 Phase 4: regression fixes and shoreline polish (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

- **Regressions in Phase 3 (brown cliffs, reddish concrete), root cause:** in gl.js `detail()` the water gate
  `wet = smoothstep(0.0, 0.06, c.b - max(c.r, c.g)*0.8)` is also nonzero on neutral grey (concrete) and on the crags' cool
  stone (HD crags go through the ground shader). Phase 3's supplied-tile calibration (`uV6 > 2.5`, ×(1.78, 1.37, 1.23))
  was weighted by `wet` alone, so it warmed concrete and stone. Phase 1/2's slate grade had the same flaw, but it was milder
  (pads (112, 107, 81)). Both are now weighted by `wet * smoothstep(0.08, 0.3, c.b - c.r)` (real water only). The baked
  files were never wrong: the crag pictures stay byte-identical. It was the drawing that changed.
- **Verified on HD renders** (1536×1024, same camera): south cliffs (136, 124, 51) sd 38.4, V5 P4 (136, 124, 51) 38.2;
  concrete pad (98, 99, 72), the same as before V6.
- **Water:** Phase 2 water (52, 67, 97), sat 0.46, is closer to the target (54, 67, 96), sat 0.44, than the supplied tile
  (49, 64, 95), sat 0.49, and it is smoother. Phase 2 water is the default; `?v6water=1` brings back the supplied tile with
  the Phase 3 shoreline art.
- **Shorelines (art.js, paint only; water cells and boundaries unchanged):** the bank outline wanders (two noise octaves,
  ±0.07 of the band); bare soil between rocks on the shore tile is blended down (`soil6`, up to 55% off the wet side); the
  wet dark edge is kept; 60% of the bank boulders are 1.25× larger.
- **Bridge approaches:** the abutment decal is 0.78× (a 39% smaller area), its stone joints are pulled toward the local
  mean, and its edges are feathered into the dirt by distance from the anchor. The bridge model is unchanged.
- **Switches:** `?v6p4=0` (back to Phase 3: tile water and ungated grade, no polish); `?v6water=1`; all earlier ones stay.
  The mapExtra flag `v6p4` is in the ground key, so the Copper Bluffs bake was rebaked. map-check passes (bluffs OK).

## V7 Phase 1: vegetation and forest composition (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

V6 Phase 4 is the shoreline and water baseline; cliffs (V5 Phase 4, 1.8x), shorelines, water, bridges and concrete are locked.
MAPS bluffs `vegV7: true`; `?v7=0` puts back V6 Phase 4's woods (the ground and crag bakes carry `v7` in their key, so
with `?v7=0` they are painted in play). Looks only: `G.terr` is untouched, so blocking, pathfinding and the map are the same
(map-check OK).

- **Decorative placement apart from blocking** (art.js groundPainter `woods7`): every woods cell still blocks and still
  holds at least one tree, but where the trees stand, how many and how big comes from a draw of its own (r7) and a slow
  cluster field (`sizeNoise`, about 3.4 cells across, plus a finer one). Cores (field > 0.56): 2 (sometimes 3) trees, big
  ones in the middle; gaps (< 0.4): one small tree and more undergrowth; in between 1–2. Trees on a wood's edge lean 4.5 px
  toward its inside, leaving a ragged rim of grass inside the edge cells. Pines in the middle, leafy trees more often at the
  edges (about 50% there, 28% inside). Second and third trees are small or saplings (V2 small pines and leafy trees at
  0.6x, uniform scale only); every tree gets 0.93–1.07x so none are alike. 7% of edge cells take a small rock pile.
  rs's draws are kept, so nothing else on the map moves. Trees: 3,265 to 4,030 (+23%).
- **Sprites** (tpack.js `tpackV7Sprite`): each made from the 4x strip in one resample (before, the canopy narrowing
  resampled it a second time and softened it); canopies 86% as wide (from 80%); the foliage graded first: unsharp 0.18
  (7 px box at 4x), contrast 1.08 about mid grey, lit tops +6 toward the crown's top. Filled when the strip arrives (`tpackV7Refill`).
- **Low growth in the ground** (art.js `lowGrowth7`, stamps with `low`): forest floor pools under woods cells, a contact
  shadow at every tree's foot, shrubs (in woods cells and on grass by a wood), grass tufts (by woods, and 9% of other grass
  cells). None on the pads, within 0.9 cell of a track or 2 cells of a bridge end. Painted into the ground: no texture slot, no cost
  a frame, under every unit, never in pathfinding.
- **Why it needed the shader:** gl.js `detail()` replaces painted grass with the grass texture and keeps only 0.8–1.2 of
  the painted light, so dark shrubs vanished. Low growth is painted in a deep green no grass has (green over red: painted
  grass reaches 1.43 at the 99th percentile; low growth 1.6–2+). With uniform `uV7` (Copper Bluffs only) such pixels keep
  0.38–1.4 of their light and a deeper green tint. No new texture.
- **Measured (HD, the usual camera):** cliffs S (133, 121, 50) sd 39.5 vs (136, 124, 51) 38.4 (trees in the window);
  pad (99, 100, 72) vs (98, 99, 72). Crag pictures byte-identical.
- **For supplied art (Phase 2):** the asset spec is `docs/v7-vegetation-asset-spec.md`. Trees and saplings will join the
  stand list. Supplied bushes and tufts painted into the ground would lose their colour to the grass shader (only light
  is kept), so they need to go into the per-tile overlay the shader leaves as painted (the marks layer, uD), or the
  shader needs a colour-keep mask. That is to be decided in Phase 2.

## V7 Phase 2: the supplied vegetation artwork (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

The Red Horizon V7 Vegetation Pack (36 RGBA pieces at 4x with a manifest of anchors; kept in `maps/designs/sheets/veg-v7/`)
built by `python3 -I tools/tpack/v7_art.py maps/designs/sheets/veg-v7 <repo> spruce_01 spruce_03` into `pics/veg-v7.webp`
(3349 x 198, 417 KB, lossless) and `tpack/veg-v7.json`. MAPS bluffs `vegArt: true`; fetched only for its map
(tpack.js `tpackV7ArtLoad`). V7 Phase 1 is kept: `?v7p2=0` (its files are in `backup/v7-phase1-2026-11-30/`).

- **Inspection:** every tree and sapling stood on a turf mound left from its source picture; most pieces had a pale halo
  from the removed background; spruce_01 and spruce_03 had blocky, clipped shadows and ragged crowns. Anchors matched the
  trunk bases.
- **Clean-up (v7_art.py):** the turf taken off round the trunk (a band at the foot, all but the brown trunk column); edge
  texels brighter than the solid texels beside them take their colour and fade a little; specks dropped; the supplied
  cast shadow removed and made again from the silhouette (down and right, flattened, 0.5 at most), so no shadow is doubled
  or clipped and the new trees cast the same kind as the V2 ones. Bushes and tufts get a soft contact ellipse in the game.
  No sharpening, no stretching: each sprite is one resample from 4x at a uniform scale.
- **Kinds tested one at a time** (HD, the usual camera; `?v7cat=` or `window.V7_CATS`): pines: lighter, yellower and thinner
  than the V2 pines and the target's dark full pines: **V2 pines kept** (off by default; `?v7cat=pine,...` to see them).
  Spruces 02 and 04: used, in stands (a slow field, about a quarter of the conifers). Broadleaf: round crowns and clean
  trunks, better than V2's speckled leafy trees: used. Saplings, bushes, tufts: used.
- **Placement:** Phase 1's clusters unchanged (the same draws); the art only replaces the sprite chosen. Saplings and shrubs
  mostly on the woods' edges, tufts in the forest floor and by woods, thinned to 8,387 undergrowth pieces (3,543
  shrubs, 4,844 tufts); trees 4,026 as in Phase 1; none on pads, tracks, by bridge ends or within 2 cells of a crag.
- **Undergrowth layer (art.js `lowVegDraw`, G.ground.low):** not painted into the ground (the grass shader keeps only the
  light of what is painted there, not its colour) and not in the battle-marks layer (stage 6, the baked ground on the GPU,
  rebuilds that from G.marks only). It is drawn in the frame right after the ground and before bodies, wrecks, trees and
  units (ui.js), in its own colours: it can never cover a unit and is not in pathfinding. Near views draw the pieces one
  by one (crisp in HD frames); past 900 on screen it switches to cached view-plane blocks like the trees' (at 1x). No new
  texture slot: the ground shader is untouched by it.
- **Ground:** with Phase 2 the procedural shrubs and tufts of Phase 1 are not painted into the ground (the forest floor
  and contact shadows still are), so the Copper Bluffs ground and crag bakes were made again (crag pictures byte-identical).
- **Measured (HD, the usual camera):** cliffs S (135, 123, 51) sd 38.4, exactly V6 Phase 4's; pad (99, 100, 72); water
  (53, 67, 97). map-check OK. Memory: the strip decodes to about 2.6 MB; the made sprites about 1 MB at HD.

## V7 Phase 3: forest composition and vegetation polish (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

V7 Phase 2 is the vegetation baseline; `?v7p3=0` puts it back (MAPS bluffs as before; tpack.js `tpackV7P3`, mapExtra `v7p3`).

- **Species mix** (`TPACK_V7_MIX`, of the trees that are not saplings): 65% V2 pines, 20% V7 spruces 02/04, 15% V7
  broadleaf, in zones: two slow fields (about 1.3 cells a step) cut at the woods cells' own quantiles, so each species
  stands in groups; a stray broadleaf in conifer zones (3%) and conifer in broadleaf zones (12%). Measured: 63.8% pines,
  20.2% spruces, 16.0% broadleaf (Phase 2 was 32 / 17 / 50, which made its woods light and leafy).
- **Groups:** at most 2 trees a cell (3 before in cores), crowns kept at least 11 px apart (9 before); edge cells hold no
  big trees and their second tree is always a sapling. Every woods cell still holds a tree; the cells block as before.
  Trees 3,925 (Phase 2 4,026), of them 1,016 saplings.
- **Contact shadows** (ground, `shadow3`): a tight dark core at the trunk and a soft pool under the crown, in the deep green
  the shader keeps (V7 Phase 1). The sprites' own cast shadows are unchanged (no second long shadow).
- **Conifer green** (tpack.js `tpackV7DeepGreen`, V2 pines and V7 spruces only): less red and blue, saturation 1.15 about
  each texel's light, 0.9-0.98 darker (lit texels less), trunks and painted shadows untouched; made once per sprite. No
  sharpening, no stretching. Broadleaf as supplied, so its brighter tops stand out against the pines.
- **Undergrowth:** only on the woods' edges and by rock outcrops (none scattered on open grass), thin inside the woods
  (shrubs 6%, tufts 10% kept there). 7,708 pieces (3,649 shrubs, 4,059 tufts), from Phase 2's 8,387.
- **Cost, measured apart** (the shot camera, zoom 0.88, HD sprites, each draw function timed 40 times on a 2D canvas in
  headless Chromium: relative, not a device figure; the headless WebGL is software, about 4 s a frame, so its per-part frame
  times are noise): undergrowth 0.8 ms (Phase 2 1.0) with 3,968 pieces in view, from cached blocks (more than 900 in view);
  trees 102 ms (Phase 2 104) for 2,127 in view, drawn one by one (96 vs 128 ms without the far blocks). The trees cost
  about a hundred times the undergrowth. ui.js now times the undergrowth as its own part (`low` in drawParts, the match
  report's frame stats), so real devices will show it.
- **Batching:** the WebGL renderer already packs pictures up to 400 px into shared atlas pages and draws them in batched runs
  (gl.js stage 2b), so the individually drawn pieces are batched on the GPU; what is left per piece is the JS of recording
  it, which the far blocks remove. Nothing was cut in quality; a device test should come first.
- **Measured (HD, the usual camera):** cliffs S (136, 124, 51) sd 37.9; pad (100, 101, 73); water (53, 67, 97); map-check OK.

## V8 Phase 1: grass and dirt tracks (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

V7 Phase 3 is the locked vegetation baseline. MAPS bluffs `groundV8: true`; `?v8=0` puts back V7 Phase 3's ground
(tpack.js `tpackV8For`; mapExtra `v8`, so the Copper Bluffs ground and crag bakes were made again; crag pictures identical).

- **Why the grass was a carpet:** (1) the grass tile (512 px) repeated every 60 world px, so at play zoom about 7 texels
  fell on each HD screen pixel and its blades were averaged away by the mipmaps; (2) it was blended with two turned copies
  (0.25 and 0.22), and an average halves the blades' contrast; (3) no anisotropic filtering, though the ground is seen
  squashed 2:1 and turned, so the mip level follows the longer axis and blurs the other; (4) the tiles themselves (grass,
  dirt, dry grass, sand) are four-way mirror images (each differs from its mirror by 2-4 of 255): kaleidoscope tiling, which
  shows as soon as a tile is drawn larger. Colour was not the problem: on screen our grass averaged (119, 130, 43), the
  target's (118, 131, 34).
- **Grass (gl.js `detail()`, uniform `uV8`):** the tile at 96 px a repeat, its two turned copies switched in patches (a
  narrow smoothstep on a slow noise) instead of averaged, the third layer off; small clumps from the ground's position in
  two sizes (2.6 and 5.5 px; tips +10%, tufts -20%, their density drifting); dry patches 0.22 (from 0.6), none on ramps;
  a touch less yellow (x 0.97, 1.01, 0.86). Measured on screen: (102, 117, 32), target (104, 118, 29).
- **Anisotropic filtering** (`EXT_texture_filter_anisotropic`, up to 8x) on the grass, dirt, dry-grass, grass-rock and sand
  textures, on this map only; `?aniso=N` to try another level, 1 for none. The headless renders here are made with
  `aniso=1`: the software WebGL stalls on 8x over an HD frame. A real GPU does it at almost no cost, so on a device the
  grass will be a little crisper than these pictures.
- **Tracks (art.js, painted; `trk8`):** not one pale band but worn earth from the middle of the earth palette, the width
  drifting slowly (+-6 px), ragged edges, grass in tongues down the middle and in tufts at the edges, four faint wheel ruts
  (two each side, 34% darker, broken by noise). The bridge approaches keep their approved look. In the shader (uCellT green:
  the cells near a track, made in gl.js from G.road; no new texture) the earth is never the bright sand: half dirt, half
  sand tile, tinted (1.06, 1.17, 0.96), with more of the painted light kept (0.55-1.16) so the ruts show. Measured:
  (155, 127, 62), target (160, 133, 65); V7 Phase 3 (181, 145, 81).
- **Dark ovals:** they were the ground dressing's dry-weather "puddles" (look.js `dressFor`), and its oil blotches on the
  tracks: none on this map now (the other dressing stays).
- **Ramps (uCellT blue: sloping cells, not by a crag):** no dry patches, a little less yellow, the lit side capped at 1.06
  (it bleached to yellow); worn earth on them through the tracks' rule. Bare patches off the tracks 45% as strong.
- **Locked work** measured unchanged: cliffs S (135, 124, 49) sd 38.7, pad (100, 102, 71), water (53, 67, 97). map-check OK.
- **New textures** would take this further: `docs/v8-ground-texture-spec.md` (seamless, not mirrored, 1024 px, 8-cell
  grass and 6-cell track repeats; in the slots used now).

## V8 Phase 2: the supplied ground tiles (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

The V8 Ground Asset Pack (grass_v8, road_earth_v8, worn_grass_v8: 1024 x 1024; kept in `maps/designs/sheets/ground-v8/`),
built by `python3 -I tools/tpack/v8_art.py maps/designs/sheets/ground-v8 <repo>` into `textures/v8/grass.webp`,
`road.webp`, `worn.webp` (512 x 512, 82-135 KB each). MAPS bluffs `groundV8Art: true`; `?v8p2=0` keeps Phase 1's ground on the
usual tiles. Fetched only for this map (gl.js), so other maps load nothing new.

- **Inspection:** none is mirror-tiled (each differs from its mirror by 9-22 of 255; the old tiles by 2-4). Each had a faint
  light line where it wraps (the step across the edge 1.4-1.9x the step between texels inside): the build replaces the
  outer 3 px each side with a blend across the wrap (after: 2.1-3.9 against 4.7-9.5 inside, no line). Means: grass
  (104, 117, 17) (blue half of the 34 asked), track earth (143, 106, 54), worn grass (123, 129, 21).
- **Slots (none added):** the grass in the grass slot (8); the worn grass in the dry-grass slot (12); the track earth in the
  stony-grass slot (13). The dirt slot (9) is not touched: it textures every bare earth on the map, the approved shores
  included. Swapped in by gl.js when the map is Copper Bluffs and put back elsewhere; uniform `uV8` 2 once they are in.
- **Shader (uV8 2):** the grass at 192 px a repeat (8 cells, as drawn for), its turned copy switched in patches; the
  procedural clumps at 40% (the tile has its own); blue x1.4 (the tile has little). The stony patches off (their slot holds
  the earth). Worn grass on the ramps (0.38), beside the tracks (0.45 of the track mask) and in a few soft patches (0.25);
  bare patches on a ramp's sides mostly worn grass (0.6). The tracks: the supplied earth at 144 px (6 cells), its turned
  copy switched in patches, tinted (1.2, 1.31, 1.3); Phase 1's painted ruts, edges and width as they were.
- **Still on:** the track mask (uCellT green), the ramp mask (blue), anisotropic filtering (now also on the swapped tiles,
  as it is set on the texture objects), no puddle ovals.
- **Measured** (HD, the usual camera, `aniso=1`): grass (102, 117, 27), target (104, 118, 29), Phase 1 (102, 117, 32);
  tracks (148, 120, 61), target (160, 133, 65), Phase 1 (155, 127, 62); cliffs S (135, 124, 47) sd 38.5, pad (99, 101, 69),
  water (53, 67, 97). No rebake: the painted ground is the same (the tiles are the shader's).
- **Cost:** three 512 px textures in place of three (the same memory once swapped), 350 KB to download, this map only.

## V8 Phase 3: ground finish (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

V8 Phase 2's three tiles and repeats kept. `?v8p3=0` for Phase 2 (tpack.js `tpackV8P3`; mapExtra `v8p3`, so the Copper Bluffs
ground and crag bakes were made again; crag pictures identical; gl.js uV8 3).

- **Meadow:** broad, soft light and shade (two noises, 430 and 180 px; +-9%), the darker drifts a deeper green (x 0.93, 1, 0.9),
  the lighter not yellower. Grass average unchanged: (102, 118, 27). Broad variation (std of 48 px block means) 21.3 -> 22.1.
- **Tracks (art.js, V83):** 3 px wider, the width drifting +-9 (from +-6); three ruts each side of the middle that wander
  (+-0.3 of the half width over about 5 cells, so none run parallel and now and then two cross), one coming and going (a
  branch) and a fourth near the middle at times; grass in tongues down the middle, in patches between the ruts (most of the
  track's width) and along the edges; ragged edges +-12. Where a track's end meets another track (JN8), a ragged patch of
  worn bare ground, its ruts fading out. Tint (1.3, 1.44, 1.38) in the shader: measured (158, 130, 64), target (160, 133, 65).
- **Sandy patches by the crags:** uCellT alpha marks cells 2-5 from a crag (not next to it: the foot, its scree and talus,
  as approved); there bare and sandy patches become mostly worn grass (0.72), as on the ramps.
- **Locked work:** cliffs S (135, 124, 47) sd 38.6, pad (100, 102, 69), water (53, 67, 97); map-check OK. Anisotropic
  filtering, the track and ramp masks and lazy loading as in Phase 2.

## V9 Phase 1: rocks and environmental details, findings (Copper Bluffs; branch claude/ra2-models, 2026-11-30; report only)

V8 Phase 3 is the locked ground baseline. No rock code or art was changed in this phase: findings and the artwork spec
(`docs/v9-rock-asset-spec.md`) for the owner first.

- **Three rock sets on Copper Bluffs:** `pics/rocks.webp` (terrain pack V2: 6 piles, each about ten small cube-like stones
  with near-white tops; strip 959 x 175 at 4x, the widest 61 view px) on rocky cells and beside them, drawn at 0.22-1.04 of
  their size; the V5 boulders (`pics/boulders-v5.webp`, 8 brown sandstone boulders, each on a grass base from its source)
  at the crags' feet and rims; the V6 bank boulders (`pics/boulders-v6.webp`, 10, orange) on the banks, loaded with the V6
  package. Counts (without the V6 package): 619 rocks: 394 V2 piles, 225 V5 boulders.
- **Why they look fragmented and noisy:** the V2 piles are many small stones with bright tops, so shrunk to 0.2-0.5 they turn
  to speckle; and every rock sprite (`rockSprite`, `tpackBoulder`, `tpackV6Sprite`) is kept at the strip's 4x resolution
  (`_k = 4`) and shrunk by the GPU as it is drawn (2x in HD frames, 4x otherwise) from atlas pages with no mipmaps, which
  aliases. Trees, by contrast, are made at the frame's own size (HD.K). The rock caches are also keyed by an unrounded
  scale, so nearly every rock has its own little canvas (hundreds).
- **Walkability:** 246 of the rocks stand on walkable cells (104 V2 piles beside rocky cells, 142 V5 boulders at cliff feet
  and rims, up to 0.86 of a 60 px boulder). They are upright and sorted with the units, so they can cover part of a unit
  behind them and make open ground look blocked.
- **What the renderer can do without gameplay changes:** larger boulders and clusters, yes: rock pieces are upright sprites
  of any size (pictures up to 400 px share the atlas pages; larger get their own texture), placed by art.js groundPainter
  only for looks; blocking comes from the cells (rocky cells, `t === 3`, 100 on this map, plus crags and water). Plan for
  Phase 2, once art arrives: big boulders and formations only on blocked cells, composed into clusters (one large, two or
  three medium, small stones round them) with trees and bushes beside them; on walkable ground only the small flat
  clusters, drawn in the V7 undergrowth pass (under every unit); each sprite made once at its display size (HD.K px a view
  px, one resample), sizes rounded to steps of 0.05 so they share canvases; a soft contact shadow from the undergrowth pass;
  the new strip fetched only for this map. No texture slot is involved (sprites are not ground textures).

## V9 Phase 2: the V9 rocks (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

The Red Horizon V9 Rock Asset Pack (38 pieces at 4x, concept-sheet extractions; kept in `maps/designs/sheets/rocks-v9/`),
built by `python3 -I tools/tpack/v9_art.py maps/designs/sheets/rocks-v9 <repo> R05 R06 M05 F03 L05 ML01` into
`pics/rocks-v9.webp` (4006 x 152, 399 KB) and `tpack/rocks-v9.json`. MAPS bluffs `rockV9: true`; `?v9=0` for V8 Phase 3's
rocks; `?v9cat=L,M,F,S,ML,MM,R` or `window.V9_CATS` to test kinds (default all but R). Fetched only for this map.

- **Inspection:** colour and light right (warm grey-beige, broad faces, light from the upper left, one soft shadow down and
  right), anchors at the front contact (three moved 5-11 px to the measured contact: L04, F01, F03). Faults from the
  extraction: detached shards of neighbouring rocks (L03, M05, M08, F02, F04, ML01, ML03, R05, 100-1,500 px each), thin
  ragged fringes on many right edges, holes (R06); highlights a little over the spec (99.5th percentile 208-232).
- **Clean-up:** the solid body opened (fringes under about 6 px at 4x go, broad faces stay), only the main mass kept, the
  shadow kept where it is dark and not the rock's own fringe, highlights over 215 eased. **Rejected** (worse than they
  should be after cleaning): R05 (broken arch), R06 (hole), M05 (fragmented), F03 (stray piece), L05 and ML01 (fringes).
  32 kept: L 5, M 7, F 3, S 8, ML 2, MM 3, R 4.
- **Kinds tested one at a time** (HD, same camera): L, M, ML and MM clearly better than the old piles; S subtle, under the
  units; F only where two rocky cells sit side by side on the screen (4 such pairs), so the formation's footprint stays on
  blocked cells; R acceptable but grey where the approved V6 bank boulders are warm like the target's banks: **R kept off**
  (the V6 boulders stay).
- **Placement (art.js `cluster9`, draws of its own):** upright V9 rocks only on blocked cells: on each rocky cell a
  formation (over a side-by-side pair) or a large boulder (0.76-0.84 on a lone cell so it stays on it, 0.92-1 in an outcrop),
  mossy near woods; a medium one beside it at times; the woods' edge stones now mossy or plain medium boulders at about the
  old stones' size; small flat clusters on the walkable cells next to an outcrop and in place of the old piles on open
  ground (drawn with the undergrowth, under every unit, with a faint contact shade); a soft contact shade under each
  upright rock in the undergrowth pass (their own cast shadow is in the picture; no second one).
- **Sprites at display size:** V9 rocks, and on this map the V5 and V6 boulders too, are made once at their display size
  (HD.K px a view px, one resample: `tpackDisp`), sizes in steps of 0.05 (`tpackV9Q`), instead of 4x canvases shrunk by
  the GPU without mipmaps. Distinct rock sprites 619 -> 158.
- **Counts:** upright rocks 619 -> 555; upright rocks on walkable cells 246 -> 142 (all of them the locked V5 cliff-foot
  boulders); undergrowth pieces +527 (197 flat clusters, 330 shades). No texture slot; the ground and its bakes unchanged
  (restamped only). Cliffs S (135, 124, 47), pad (100, 102, 69), water (53, 67, 97): unchanged. map-check OK.

## V9 Phase 3: rock composition and polish (Copper Bluffs only; branch claude/ra2-models, 2026-11-30, not released; awaiting approval)

V9 Phase 2 is the working rock baseline; `?v9p3=0` puts it back exactly (tpack.js `tpackV9P3`, mapExtra `v9p3` outside the
ground key: the ground and its bakes unchanged, restamped only). The Phase 2 strip is kept; Phase 3 picks from it by name.

- **Sprites, looked at again** (holes inside the outline, solidity against the convex hull, fragments, by eye at 1.5x):
  **kept** L02, M02, M03, M06, M07, F02, S01-S08, ML03, MM01, MM03 (17). **Rejected** now: L01, L03, L06, M04 (thin leaning
  slabs or spires; L06 also 98 hole px), L04 (a hollow arch), M01 (a leaning slab, a gap under it), M08 (cut off on its
  right), F01 and F04 (spires, 59 and 467 hole px), ML02 and MM02 (torn). With Phase 2's six, 17 of 38 rejected. R01-R04
  sound but not used (the V6 bank boulders kept).
- **Large boulders** (`V9_P3_POOL.BIG`): L02 and the solid mediums drawn 1.38x (their 4x source is still larger than the HD
  sprite, so nothing is enlarged past it). One true large boulder is thin variety: new large boulders would help.
- **Light** (`tpackV9Contrast`, once per sprite): lit faces lighter and shaded ones darker about mid grey (x1.18), the
  brightest eased under about 212; the cast shadow and edges as they are. **Contact shadow:** a second, darker, tighter
  core under each upright rock.
- **Composition:** each rocky cell's boulder gets a ring of 2-4 small flat stones (0.5-0.9) on the open cells round it, at
  uneven angles and 0.6-1.15 cells out; the mossy stones at the woods' edges one or two flat stones in the grass outside;
  formations now found (Phase 2's check looked at a partner already laid out, so none was ever placed): 4, on the four
  side-by-side pairs, their foot inside a rocky cell. No cell changed.
- **Cliff-foot boulders:** of the V5 boulders on open cells (142), those up to 0.42 of their size (61) are laid flat as
  small stone clusters under the units; the larger ones (81), part of the crag's foot, stay upright. All V5 boulders on this
  map a third of the way toward the V9 grey-beige (`tpackV5Harmonize`); the crags, their texture and scree untouched.
- **Counts:** upright rocks 555 -> 493, on open cells 142 -> 81 (all V5, none V9); distinct rock sprites 88 -> 70; flat
  stones 197 -> 526, shades 330 -> 329. Cliffs S (135, 124, 47), pad (100, 102, 69), water (53, 67, 97): unchanged.

## V9 Phase 4: the final replacement rocks (Copper Bluffs only; branch claude/ra2-models, 2026-12-01, not released; awaiting approval)

V9 Phase 3 backed up in `backup/v9-phase3-2026-12-01/`; `?v9p4=0` gives Phase 3 exactly, `?v9p3=0` Phase 2. The Red Horizon
V9 Final Rock Pack (9 pieces at 4x; kept in `maps/designs/sheets/rocks-v9-final/`), built by
`python3 -I tools/tpack/v9f_art.py maps/designs/sheets/rocks-v9-final <repo> R08` into `pics/rocks-v9f.webp` (1853 x 165,
253 KB) and `tpack/rocks-v9f.json`, fetched with the V9 strip only for this map (tpack.js `tpackV9P4`, mapExtra `v9p4`
outside the ground key). Pieces numbered 1000 + their place in that strip.

- **Inspection** (each alone, on olive and on magenta, at 4x and at play size): all solid, rounded-angular boulders
  (solidity 0.90-0.99 against their convex hull), no halo on magenta, the only canvas-edge contact the faint cast shadow at
  the bottom (alpha under 200, no rock clipped). Holes: R08 a notch through its top-right edge (27 px): **rejected**. L08,
  F05, F06 a stray see-through texel or two inside: filled from their neighbours. Anchors within 2-3 px of the measured
  contact, F05's 8 px low: moved. **Kept: L07, L08, L09, R07, ML04, F05, F06, F07.**
- **Pools** (`V9_P4_POOL`): large boulders L02, L07, L08, L09, R07 (R07, the rounded inland one, at 0.92); the solid mediums
  back to being mediums only (Phase 3 drew them 1.38x as stand-in large ones); mossy large ML03, ML04; formations F02, F05,
  F06, F07. Medium, small and mossy-medium pieces, the V6 bank boulders, placement, rings of flat stones, contact shades,
  display-size sprites and 0.05 steps as in Phase 3. Each new formation tested alone on the four formation spots: all fit
  their pair of rocky cells.
- **Counts:** upright rocks 493, on open cells 81 (both unchanged); distinct rock sprites 70 -> 73. Cliffs S (135, 125, 48),
  pad (100, 102, 69), water (53, 67, 97); map-check OK.

## V10 Phase 1: gold ore and gems, findings (Copper Bluffs; branch claude/ra2-models, 2026-12-01; report only)

V9 Phase 4 is the locked rock baseline. No resource code or art changed; the artwork spec is `docs/v10-resource-asset-spec.md`.

- **Sources:** Copper Bluffs uses MAPS `fields: { ore: 'ore-bluffs', gems: 'gems-pack2', N: 8, NG: 8 }`. `pics/ore-bluffs.webp`
  is cut from the owner's map picture (`tools/pics/map-fields.py`, picked out by colour at about 30 picture px a cell), and
  `pics/gems-pack2.webp` comes from terrain pack V2 (`tools/tpack/fields.py`). Both strips are 8064 × 528 RGBA: 8 × 8 = 64 cell
  tiles × 4 stages, each tile 126 × 132 at K = 3 (42 × 44 view px: the cell's diamond plus 16 px of headroom). Other maps
  use `pics/ore.webp` and `pics/gems.webp` (6 × 6 tiles, models.js `FIELD_PICS`).
- **Display:** one tile per ore cell, upright, sorted by depth with the scenery (ui.js `drawOre`, art.js `mapFieldSprite`),
  drawn every frame. 42 × 44 view px is 84 × 88 screen px at HD zoom 1 and about 294 × 308 at the maximum zoom (3.5, HD).
  The tune (`TERRAIN_TUNE` oreScale 1.2, oreDouble) draws the gold 1.2× larger, plus a second shifted set over it.
- **Why the gold reads as particles:** the source holds about 30 px per cell, against 68 screen px per cell across at HD
  zoom 1. So the nuggets are upscaled about 2.3× (the tune adds 1.2×), then drawn from 3× canvases that the GPU shrinks from
  atlas pages without mipmaps (the same speckle the rocks had before V9). The double set doubles the count. Measured on screen:
  ours and the target both read as about 3 × 3 px gold blobs; the target's are cleaner and higher-contrast. Our gems are
  flat 3 × 3 px coloured dots plus white specks.
- **Repetition:** a cell shows the tile of its place in an N × N block (cx % 8, cy % 8), so every field shares one 8 × 8
  pattern, aligned to the map grid.
- **Depletion:** stage by amount (drawOre): 3 at 190 or more, 2 at 120, 1 at 60, 0 below. A field starts at 375 a cell
  (ORE_START 1.5 × ORE_MAX 250), so every cell starts at stage 3. The four stages are made offline by
  `tools/pics/cut-field.py`: crystals removed from the same picture (CLEAR=1: they just go), so their positions are kept.
  Copper Bluffs: 181 ore cells and 154 gem cells in 7 fields.
- **What the renderer can do (looks only; harvesting, regrowth, thresholds and trucks untouched):** compose individual
  pieces into per-cell tiles at load. Each cell gets a deterministic arrangement from a hash of (cx, cy) plus the field, so
  there is no shared grid pattern, and each piece gets a fixed rank: stage k keeps the pieces ranked under 30%, 55%, 80% or
  100%. Pieces keep their places while mined and come back in order as ore regrows. Tiles are made at display size (HD.K px a
  view px, as V9's rocks), only for the stage each cell is at, in an LRU cache. Memory at HD is about 30 KB a tile: 335 cells
  at once is about 10 MB worst case, capped by the LRU to about 4–6 MB on phones (a quarter at 1×). The download is a single
  small strip (about 100–200 KB). No texture slot, fetched only for this map, with a rollback switch.
- **Recommendation:** individual mineral sprites, not complete field atlases. Field pictures repeat, cannot keep crystal
  positions across four separately painted stages, and do not fit the cell diamonds exactly (today's had to be cut and
  warped).

## V10 Phase 2: gold ore and gems from single pieces (Copper Bluffs only; branch claude/ra2-models, 2026-12-01, not released; awaiting approval)

V9 Phase 4 is the locked rock baseline. MAPS bluffs `resV10: true`; `?v10=0` gives V9 Phase 4's field pictures. The V10
Resource Asset Pack (33 procedural mesh renders at 4x; kept in `maps/designs/sheets/res-v10/`) is packed unchanged by
`python3 -I tools/tpack/v10_art.py maps/designs/sheets/res-v10 <repo>` into `pics/res-v10.webp` (1314 × 44, 31 KB) and
`tpack/res-v10.json` (cluster gem counts set by eye: red 3, blue 2, green 3, yellow 2, violet 3). Fetched the first time a
Copper Bluffs ore cell is drawn.

- **Inspection** (olive and magenta, 3×): all 33 single solid pieces, no holes, clean edges, lit from the upper left,
  anchors on the lowest opaque row. All kept. Yellow gems are close to gold in colour, but they appear only in gem fields,
  mixed with the other four colours.
- **Composition** (tpack.js `tpackV10Layout`, `tpackV10Cell`; art.js `drawOre` uses it first; mapExtra, ground and bakes
  untouched): each cell's own arrangement from a hash of its place, so there is no shared 8 × 8 pattern and no oreScale or
  second set for it.
  - Gold: 2 large, 4 medium and 4–6 small, 10–12 nuggets, mean 10.9.
  - Gems: a cluster, 2 large and 2–3 medium, 6–8 gems, mean 7.1.
  - Placed in the cell's diamond, each clear of the others by most of its width (14 tries, else the clearest), drawn back
    to front.
  - Pieces drawn at 0.78 (gold) and 0.82 (gems) of the spec's size: at full size they covered the cell and hid the grass.
  - The gold lifted brighter and yellower once at load (green × 1.15, lit texels most): on screen (205, 180, 59), target
    (193, 176, 51). Its cover is 31% of the field against the target's 19%, because of the 10–12 count asked for.
  - Each piece sits on a soft engine shadow (down and right); none is in the art.
- **Depletion:** fixed ranks from a shuffle; stages 3, 2, 1 and 0 (drawOre's 190 / 120 / 60 thresholds) keep the first
  100%, 80%, 55% and 30% (gold mean 10.9, 8.9, 6.2 and 3.2), and an empty cell is not drawn. Checked on every cell: each stage
  is a subset of the next, layouts are the same when made again, and a field taken to stage 0 and regrown to full renders
  pixel-identical to the start (0 differing pixels).
- **Cost:** a tile (HD: 96 × 100, 37.5 KB; 1×: 48 × 50, 9.4 KB) takes about 0.1 ms to make (headless), at most 6 ms of making
  a frame (the old picture stands in meanwhile), only for the stage a cell is at. LRU cache bounded at 24 MB on a computer
  (GROUND_ROOMY) and 8 MB on a phone (about 210 HD or 850 1× tiles). Drawing is one tile a cell, as before. No texture slot.
- **Locked work:** cliffs S (137, 123, 48), pad (100, 102, 69); the water mean moved to (56, 67, 102) only because blue gems
  fall in the water measure. map-check OK; ore amounts, harvesting, regrowth, the economy and trucks untouched.

## V10 Phase 3: resource polish (Copper Bluffs only; branch claude/ra2-models, 2026-12-01, not released; awaiting approval)

V10 Phase 2 is the baseline; `?v10p3=0` gives it back (tpack.js `V10_P3`; its layouts and tiles are keyed apart).
`?v10gem=N` tries another gem size (% of Phase 2's). The same 33 pieces; no new art needed.

- **Gold:** 7–9 nuggets a full cell (1–2 large, 2–3 medium, 3–4 small; mean 7.66), each drawn at 0.78–1.18 of Phase 2's
  size (mean 0.98). Colour remapped once at load by each texel's own light along a ramp: deep ochre (96, 62, 10), ochre
  (168, 118, 18), gold (226, 188, 38), bright (246, 224, 72), pale-gold peak (252, 242, 140), replacing Phase 2's even lift.
- **Gems:** 0.85 of Phase 2's size (0.80 tested: sparse); per-gem size 0.92–1.08; saturation 0.85 and facet contrast 1.35
  once at load. Count kept: 6–8 a full cell (mean 7.1).
- **Stages:** gold 7.66, 6.14, 4.14 and 2.14 nuggets (100 / 80 / 55 / 30%); gems 7.1, 5.9, 4.0 and 2.7. Nested at every
  cell; a field taken to stage 0 and regrown renders identical to the start.
- **Cache on phones and tablets** (simulated: the map's fields scrolled across twice at the touch minimum zoom 0.75, HD, the
  phone budget of 8 MB): a phone (844 × 390) sees at most 105 ore cells; 122 tiles made again over the two scrolls, the worst
  frame 6.6 ms. A tablet (1366 × 1024) sees all 335 at once, more than 8 MB holds: with plain LRU every frame made tiles
  again (13,950 rebuilds). Now a tile drawn this frame is never let go, and the budget grows to 1.25× the most tiles one
  frame has drawn lately (`v10Peak`): 0 rebuilds, peak 12.3 MB (every cell's tile at one stage).
- **Measured** (HD, the usual camera; the same gold mask on all three): gold cover 23.7% (Phase 2 33.1%, target 19.8%); gold
  mean (197, 167, 62), lit (233, 217, 88), shade (164, 119, 49); target (192, 176, 50), (244, 227, 83), (156, 137, 23). Cliffs
  S (134, 125, 48), pad (100, 102, 69). map-check OK.

## V11 Phase 1: terrain cohesion audit (Copper Bluffs; branch claude/ra2-models, 2026-12-01; report only)

V10 Phase 3 is locked. No code or art changed. The full report is `docs/v11-phase1-audit.md`. In brief:
- The map is greener, brighter and shallower in its darks than the target.
- The HD frame is sized to the view rather than the screen and is shown with bilinear filtering; sprites are point-sampled.
  Together these cause aliasing and wasted pixels.
- Copper Bluffs still decodes the 32 MB of old field strips that V10 replaced.
- Proposed order: screen-resolution frame and sprite filtering; drop the old field strips; grade; shadows and grounding;
  shorelines; pads; composition; a V10 cache ceiling.

## V11 Phase 2: HD rendering foundation and memory (Copper Bluffs; branch claude/ra2-models, 2026-12-01, not released; awaiting approval)

The full report is `docs/v11-phase2-report.md`; real-device steps are in `docs/v11-device-testing.md`. MAPS bluffs
`hdV11: true` (with HD on). `?v11p2=0` gives V10 Phase 3 exactly (checked pixel-identical); other maps are unchanged
(Crossroads Village pixel-identical). V10 Phase 3's gl.js, art.js, ui.js and tpack.js are in `backup/v10-phase3-2026-12-01/`.

- **Frame (gl.js):** `RS` is set each frame to `GLR.screenK` (ui.js: zoom × DPR) instead of HD.K.
  - The scene, depth, normals and lit framebuffers are `fpx(VW)` × `fpx(VH)`, the drawing buffer's size.
  - `R.present` puts the frame on the screen 1:1 with no filtering (`R.present11`).
  - `rnd` and art.js `frameRound` snap to frame pixels at any scale.
  - `?v11cap=N` caps RS (measuring); `GLR.v11force = false` turns V11 off at run time (tests).
- **Sampling (gl.js):**
  - `atlLayout`: atlas pages padded 2 px with edge extrusion (`padLevels`), 2 mip levels for colour that each sprite writes
    for itself (boxes aligned to whole multiples of 2), normals 1 level; a layout change empties the pages (`atlEpoch`).
  - Own textures (`spriteTex`) get full mipmaps.
  - `drawQuads` picks each run's sampler (`R.mipS` where `mipTex` has the texture, else linear), for the normals' unit too.
  - `?v11filter=nearest|linear|mip`.
- **Resources (tpack.js `tpackV10Cell11`, `tpackV10Prebuild`, `tpackV10Ready`, `tpackV10NewFrame`; art.js; ui.js):**
  - The old ore-bluffs and gems-pack2 strips are not loaded on this map (−32.4 MB decoded).
  - The tiles are made while the Loading card shows.
  - Stand-ins come from the same cell's other stage, or a shared tile of its kind, never the old pictures.
  - Hard ceiling `V10_CEIL` (16 MB on phones and tablets, 32 MB on computers); tiers 2× → 1× → 0.5× when the visible tiles
    would not fit; a tile drawn this frame is never evicted; ui.js marks frames.
- **Diagnostics:** `?diag=1` (the `?gl=stats` box with more) and `RH_DIAG` / `GLR.diag()`: frame size and scale, memory by
  kind, resource tier, frame-gap spikes, uploads, lost contexts. `?fixres=1` holds the resolution (ui.js autoRes off).
- **Finding:** phones and tablets used to draw full resolution only at zoom 1; zoomed in (the starting zoom 2 included) the
  frame was half resolution or less, stretched. V11 draws full resolution at every zoom: sharper, up to 4× the GPU fill at
  zoom 2, about 12× at 3.5, with framebuffer memory never above the zoom-1 figure. Needs a real-device test.

## V11 Phase 3: lighting, colour and depth (Copper Bluffs; branch claude/ra2-models, 2026-12-01, not released; awaiting approval)

The full report is `docs/v11-phase3-report.md`; the bridge artwork audit is `docs/v11-bridge-audit.md`. `tpackV11P3(id)`: MAPS
`hdV11` and not `?v11p3=0`. Checked: `?v11p3=0` is pixel-identical to Phase 2 (`backup/v11-phase2-2026-12-01/`), and Crossroads
Village is unchanged.

- **Grass grade:** gl.js ground shader `uV11`: grass detail −12% saturation, toward olive, +10% contrast. The painted shade may
  come through to 0.66.
- **Trees:** tpack.js `tpackV11Tone`, once per sprite (keys get `:t`; `V11_TONE` is set by the ground painter for the map in
  play). Conifers darker and warmer, broadleaf lighter; trunks and dark pixels are left.
  - art.js `treeShadows` alpha 0.6 (else 0.45).
- **Baked shade:** art.js `P.shade`, `[x, y, rx, ry, strength]` ellipses in world px, applied in `decorate` by `shadeTile`.
  - Each pixel takes the strongest ellipse, so shadows never pile up.
  - It skips water and grey.
  - It covers trees (cast and contact), upright rocks, woods interiors (5 or more woods neighbours) and crag feet (low side).
  - It is in the ground's key (mapExtra `v11p3`) but not the crags' (`groundKey(g, true)`, look.js and bake-cliffs.js).
- **Tree depth margin** (ui.js `treeDM`): 32 on this map, 14 elsewhere. It fixed the straight-line shadow seam.
- **Bridge exclusion** (art.js, after the rock layout): a rock within the deck's length ± 1.3 cells and its half-width + 10 +
  38 × scale is moved to its cell's far side (scale ≤ 0.42), or swapped for a flat V9 stone. Drawing only; blocking unchanged.
- **Diagnostics** (gl.js, with `?diag=1`, `#diag` or `window.RH_DIAG_BUILD`):
  - A "test controls" panel:
    - renderer V10 / V11 / V11 old cap (`R.v11force`, `R.v11cap`)
    - resolution auto / DPR 1 / 1.5 / 2 (`window.RH_DPR`; ui.js `layout` and `autoRes` obey it; `window.__rhLayout`)
    - HD toggle, reset stats (`R.resetStats`), copy stats
  - `R.spikes()` gives fps, p50, p95, p99, max and gaps since the last reset.
  - The box also shows `R.up.fb` (framebuffer allocations), created textures, resource tiles and `R.resChanges`.
- **Private diagnostic build:** https://claude.ai/artifact/3w7u5hzQxEPGJynv1XtnNc (slug
  `17c0b121-39c1-4004-b9ef-3d04e33d23d1`; not the owner's build).
  - Built with `scripts/build-single-file.py`, then 3 changes to the page:
    - `<!DOCTYPE html><meta charset="utf-8">` at the top
    - the title prefixed "[PRIVATE V11 DIAGNOSTIC]"
    - a first script setting `window.RH_DIAG_BUILD = 1` and `rh-hd` to `'1'` if unset
  - Published with the asset folders in two calls: sprites-hd alone, since all together is close to 64 MB.
- **18 MB generic ore and gem pictures:** fetched by models.js at page load. The proposal is to fetch them at battle start for
  maps that use them (needs the sprite rebake; see the report).

## V11 Phase 4A: the modular HD bridge (Copper Bluffs; branch claude/ra2-models, 2026-12-01, not released; awaiting approval)

The report is `docs/v11-phase4a-report.md`; the spec the pack was made from is `docs/v11-bridge-production-spec.md`.
- Switches: MAPS bluffs `bridgeV11`, `tpackV11BridgeFor(id)`; `?v11bridge=0` gives Phase 3's bridge exactly.
- **Assets:**
  - The owner's pack is in `maps/designs/sheets/bridge-v11/`.
  - `tools/pics/pack-bridge-v11.py <pack dir> <repo>` packs it into `pics/bridge-v11-{x,y}.webp` (each layer cut to its box,
    shelf-packed) and `tpack/bridge-v11.json`.
  - The JSON holds, per run and module: canvas `w, h`, origin `ox, oy` and `len` (all at 4×), and `parts[layer]` =
    [sheet x, y, w, h, x and y in the canvas].
- **Assembly** (tpack.js `tpackV11Bridge(b)`, cached in a WeakMap by bridge):
  - Straight bridges of whole cells only; the sequence comes from `tpackV11BridgeSeq(n)`.
  - The START origin is half a cell outside the bridge's low end.
  - It is drawn at K = 2 into `under` (supports, shadow, deck, railfar) and the near rail, which is cut into 6-world-unit
    strips by screen column along the near edge (v = W/2 − 1).
  - Each strip is `{ kind: 'brail', x, y }` at the near edge's far end.
  - The sheet loads in `newGround` (`tpackV11BridgeLoad(g)`, only the runs the map's bridges need), and the Loading card waits
    (`tpackV11BridgeReady`).
- **Drawing** (ui.js):
  - `under` takes the place of `bridgeSprite`.
  - The strips go into `ground` and are drawn in the list (WebGL depth `_key + 60`).
  - The old picture, the baked concrete bridge and the V6 abutment decals are off for this map (art.js, mapExtra `v11bridge`,
    in the ground's key but not the crags').
- **Pack notes:**
  - Canvases, origins and joins are exact.
  - Y-run parapets are about 15% brighter than X-run (lighting mismatch).
  - The shadow offset was reduced by the pack (10 right, 4 down).
  - The look is procedural and flat at play zoom, with dim piers and longitudinal lines on the deck; see the report for
    revision notes.

## V11 Phase 4B: bridge artwork revision 2 (Copper Bluffs; branch claude/ra2-models, 2026-12-01, not released; awaiting approval)

Report: `docs/v11-phase4b-report.md`.
- **Art:** the pack is in `maps/designs/sheets/bridge-v11-rev2/` (it came with no manifest; revision 1's is copied there,
  since the canvases are identical). It is packed to `pics/bridge-v11r2-{x,y}.webp` and `tpack/bridge-v11r2.json` by
  `tools/pics/pack-bridge-v11.py <dir> <repo> bridge-v11r2`.
- **Switch:** tpack.js `V11B_NAME` loads revision 2 unless `?v11bridge2=0` (revision 1, Phase 4A exactly).
- **Occlusion:** under revision 2 the near-parapet strips sort a cell past their far end (`kd`), so a unit hard against the
  parapet is drawn before every strip its picture reaches.
- **Findings:**
  - Revision 2's alpha is identical to revision 1's, and its shadows are byte-identical: it is a repaint only.
  - Deck seams of 11–17 levels at the joins, and a tile grid.
  - Y-run lighting is still about 20 levels brighter than X-run.
  - Piers and parapet height are unchanged.
  - The report lists what revision 3 needs.

## V11 Phase 4C: bridge revision 3 (Copper Bluffs; branch claude/ra2-models, 2026-12-01, not released; awaiting approval)

Report: `docs/v11-phase4c-report.md`.
- **Art:** the pack is in `maps/designs/sheets/bridge-v11-rev3/`. Its manifest is in a new schema, so `manifest-v1schema.json`
  holds the translation, and `tools/pics/pack-bridge-v11.py` prefers it. Packed to `pics/bridge-v11r3-*.webp` and
  `tpack/bridge-v11r3.json`.
- **Switches** (tpack.js `V11B_NAME`): revision 3 by default; `?v11bridge3=0` gives revision 2 (Phase 4B exactly);
  `?v11bridge2=0` gives revision 1 (Phase 4A); `?v11bridge=0` gives the old bridge.
- **Drawing:** under revision 3, `under` draws the shadow before the supports, so the piers' lit faces are not darkened. The
  near-parapet strips sort a cell past their far end, as in 4B.
- **Findings:**
  - Join steps are 2.2–3.8 levels (X-run), below the asphalt's own variation.
  - X and Y lighting match.
  - The east pier is hidden by the approved pine on the south bank in front of it.
  - The dashes are regular, and the asphalt has less wear than the target's.

## V11 bridge revision 4, Gate 2: the Blender model (Copper Bluffs; branch claude/ra2-models, 2026-12-01; review only, not integrated)

Review: `docs/v11-bridge-r4-blender-review.md`.
- **The script:** `tools/blender/bridge-v11r4.py` builds the bridge in Blender (pip `bpy`, headless, Cycles CPU) and renders
  the 60 module PNGs with the spec's canvases and origins. They are in `maps/designs/sheets/bridge-v11-rev4-blender/`.
- **Seamless materials:** world space, periodic every 96 units (the 4-module repeat).
- **Per-layer renders:** only that layer's parts are visible to the camera. Other modules' parts of the same layer are left out
  (coplanar overlaps darkened the joins). The shadow is a per-module shadow catcher at the water line (z −8), with alpha × 0.58.
- **Status:** the game still uses revision 3. Integrating would mean `pack-bridge-v11.py <out> <repo> bridge-v11r4`, plus
  tpack.js `V11B_NAME` and the shadow-first order for r4.

## V11 bridge revision 4, Gate 2B: material and geometry polish (2026-12-01; review only, not integrated)

Review: `docs/v11-bridge-r4-gate2b-review.md`; images in `reviews/v11/bridge-rev4-gate2b-polish/`.
- `tools/blender/bridge-v11r4.py` is now Gate 2B; Gate 2's script is kept as `tools/blender/bridge-v11r4-gate2.py`.
- **Changes:**
  - Warm-neutral concrete with stains, joint grime, moss and water-line damp (`concrete_mat` options: joints, base_grime,
    waterline).
  - Parapet blocks over a dark backing, with plinth, caps and Boolean chips placed by `rnd()`, periodic every 96.
  - Asphalt with patches on a 16 × 12 grid and stronger cracks.
  - A darker, deeper-set ledge, and a lower fill light.
- **Outputs:** the PNGs are in `maps/designs/sheets/bridge-v11-rev4b-blender/`.
- **Preview:** engine previews come from a scratch copy that reads `?v11bridgeart=<name>` (not in the repository).

## V11 bridge revision 4, Gate 2C: final material refinement (2026-12-01; review only, not integrated)

Review: `docs/v11-bridge-r4-gate2c-review.md`. Texture specification: `docs/v11-bridge-material-texture-spec.md`.
- **Script:** `tools/blender/bridge-v11r4.py` is now Gate 2C (materials only; Gate 2B kept as `bridge-v11r4-gate2b.py`).
- **Asphalt:** Voronoi aggregate, warped and broken thin cracks, warped irregular patches, ochre dust.
- **Concrete:** per-block tones (`cell_rand`), aggregate and pits, localized grime, under-cap drips, pointiness edge wear.
- **Output:** the renders are in `maps/designs/sheets/bridge-v11-rev4c-blender/`.
- **Render time:** a full render with review images now takes about 73 minutes at 128 samples.

## V11 bridge revision 4, Gate 3: integrated on Copper Bluffs (2026-12-01; awaiting final approval)

Report: `docs/v11-bridge-r4-gate3-report.md`. Reusable standard: `docs/v11-hd-bridge-standard.md`.
- **Art:** `pics/bridge-v11r4-{x,y}.webp` and `tpack/bridge-v11r4.json`, packed from `maps/designs/sheets/bridge-v11-rev4c-blender/`.
- **Switches:** tpack.js `V11B_NAME` is `bridge-v11r4` by default; `?v11bridge4=0` gives revision 3. `V11B_SHADOW_FIRST` covers
  r3 and r4.
- **END variants:** `end-p36`, `end-p60` and `end-p84`, rendered by `bridge-v11r4.py <dir> 128 ends`, in
  `pics/bridge-v11r4-{x,y}-ends.webp`.
  - The packer puts modules named `end-p*` in that separate sheet (`sheet: 'ends'` in the JSON).
  - The loader fetches it only when a bridge's length needs one: phase `(36 + 24(n − 2)) mod 96` not 12.
- **Guard:** only bridges with w 81.6 use the modular bridge.

## V11 bridge: development complete (owner, 2026-12-01)

Revision 4 is locked as the official HD modular road bridge (`docs/v11-hd-bridge-standard.md`, which also lists the limitations:
diagonal bridges, other widths, destructible spans). No more bridge artwork revisions. Material textures are deferred to the
shared environmental material library (`docs/v11-bridge-material-texture-spec.md`). iPhone testing is pending. Pre-release
steps (sprite rebake, offline cache, branch integration): `docs/v11-prerelease-checklist.md`.

## V12 Phase 1: technical consolidation (branch claude/ra2-models, 2026-12-02; no visual change; awaiting approval)

Report: `docs/v12-phase1-report.md`. Branch assessment: `docs/v12-branch-integration-assessment.md` (camera 30° here against 33.4°
on `ra2` and `main`; two vehicle systems; strategy).
- **Generic pictures** (`pics/ore.webp`, `gems.webp`, `bridge.webp`):
  - models.js `genericPicLoad(k)` fetches each once (fieldSprite and bridgeSprite call it if not loaded).
  - art.js `genericPicsFor(G)`, called by ui.js `loading()` when a battle's Loading card starts (not for the paused menu
    world), asks for the ones the map draws. `genericPicsReady()` holds the card.
  - With the V11 bridge, ui.js never calls `bridgeSprite` while the V11 sheet loads.
  - Copper Bluffs loads none (−24.2 MB decoded).
- **Ground bake:** its code fingerprint hashes models.js. A loader-only change is a `--restamp`, not a rebake.
- **Atlas:** capped at `ATL_N` pages (2 on phones and tablets, 3 on computers) with LRU page emptying.
  - Emulate phones with Playwright device profiles and `navigator.deviceMemory` removed, or the game takes them for
    computers.
  - Diagnostics: `atlasMax`, `atlEmptied`, `atlFull`, `ownEvicted`, `gpuMB`, `load` (`GLR.loadInfo`, set by ui.js when the
    Loading card ends), `sessionMin` and `statsMin`.
- **sw.js:** `ART` gains Copper Bluffs' artwork, the HD manifests and main sheets, and the generic pictures (moved from
  `FILES`). Tested offline locally; not deployed.
- **Private diagnostic build:** republished to the same artifact (slug `17c0b121-…`), title "[PRIVATE V12 DIAGNOSTIC]".

## V12 Phase 1B: camera standard and integration preparation (2026-12-02; reports only, awaiting approval)

Camera report: `docs/v12-camera-standard-report.md`. Integration plan: `docs/v12-integration-plan.md`.
- **Owner's standard:** 30° elevation, 45° rotation, true 2:1 orthographic.
- **Vehicles:** `claude/ra2`'s pre-rendered HD vehicles are authoritative; this branch's voxel vehicles are not carried into
  integration.
- **The comparison:**
  - Medium Tank Revision 7 and Heavy Tank Revision 2 were re-rendered by `ra2`'s own scripts with `MT_ELEV=30`
    (`rh_vehicle.py`), in a detached local copy.
  - The 33.4° re-render matches the approved references to a mean of 0.02 / 255.
  - At 30°: same width, 2–4% less height on screen, no clipping, manifests' muzzles on the gun tips (world units).
- **Integration:** a temporary `claude/ra2-terrain-integration` from `ra2`. It merges `main` first (`ra2` is 75 behind), then
  this branch, by normal merges.
  - It keeps both diagnostics systems, the mobile resolution floor and `main`'s standard pictures in phone team battles.
  - It re-renders every HD vehicle at 30° and rebakes everything once.
- **Evidence on `main`** (`docs/diagnostics.md`, 2026-12-02): decoding HD sprite sheets blocked an iPhone's main thread for
  5–29 s in a 3 v 3. That is relevant to the freezing, and not a resolution of it.

## V12 Phase 1C: the unified RA2 development build (branch claude/ra2-terrain-integration, 2026-12-02; awaiting approval)

The temporary integration branch: `claude/ra2` (vehicles) + `main` (the released game) + `claude/ra2-models` (terrain), by
normal merges. The three source branches are unchanged. Report: `docs/v12-phase1c-integration-report.md`; review images
`reviews/v12/phase1c-integration/`.

- **Starting tips:**

  | Branch | SHA |
  |---|---|
  | `main` = `claude/cross-platform-game-k2d9lb` | `b1e037f5e4` |
  | `claude/ra2` | `aac49c9b73`, then `4096f861f4` merged in (btr Gate 4 work in progress) |
  | `claude/ra2-models` | `995350d232` |

- **Camera:** 30 degrees (voxel.js), the approved standard. Vehicle Blender template `rh_vehicle.py` `ELEV` defaults to 30
  (`MT_ELEV` to compare); the inspection rigs (`ltank_hd.py` elevations, `preview/parts_render.py`), `verify_layers.py` and
  `vehicle_compose.py` follow it.
- **Vehicles:** `claude/ra2`'s pre-rendered HD system. The terrain branch's voxel vehicles (`src/vox3d.js`) stay in the tree
  but are not loaded (index.html, sw.js). No contact shadow (the sheets carry their own), no bob or pitch. Slope tilt
  (art.js `driveFx` shear) only with `?vtilt=1`.
- **Today's dimensions kept until V13** (each a switch for comparing, none permanent):
  - `UNIT_DRAW` 1 (`?unitdraw=1.25`: the terrain branch's units drawn 1.25x)
  - `INF_SCALE` 0.65 (`?infscale=0.85`; the sprite bake uses the default)
  - the released start zoom (18 cells across, up to 2.5x) and zoom limits
- **The released game's rules kept** (both modes; the game server runs them): War Factory 3 x 2; the terrain branch's map
  outcrops only with `?outcrops=1`, its factory exit point and doorway clearing only with `?exit=2` (local skirmish only:
  online they would disagree with the server).
- **HD sprite bake fix:** `tools/bake-sprites.js` and `bake-normals.js` load the page with `?hd=0`. With HD on by default
  (2026-11-29) the live HD wrapper (art.js) scaled every model a second time on top of `tools/hd-vox.js`: a fresh bake
  made soldiers twice their size. `claude/ra2`'s sheets dated from before, so it never showed there.
- **Rebaked at 30 degrees:** sprites, HD sprites, normals, every map's ground, the phones' compressed ground
  (`bake-etc.js`: a ground rebake drops it), crags and HD crags. Copper Bluffs' ground and crags are byte-identical to the
  approved V11 bakes.

## V12 Phase 2: unified RA2 development integration (2026-12-02; awaiting approval)

On `claude/ra2-terrain-integration`; report `docs/v12-phase2-integration-report.md`. The 30-degree camera is locked as the RA2
standard. Since Phase 1C:
- `main` 2026.12.02.4 and `claude/ra2` 4621358 merged in. `main`'s GPU step-down (`R.rsDown`) also caps the adaptive and V11
  frames once it triggers.
- The Soviet APC was re-rendered at 30 degrees.
- Slope riding (`?vtilt=1`) shears each layer's corners in WebGL too, about the hull's spot.
- `GLR.diag` carries both the renderer panel's figures and `main`'s (`GLR.diagCache`).

## V12 Phase 2B: final integration validation (2026-12-02; awaiting approval)

Report `docs/v12-phase2b-validation-report.md`.
- **Merged:** `main` 2026.12.02.6 and `claude/ra2` 5aac025.
- **Ore Truck:** the Allied Ore Truck re-rendered at 30 degrees (production, `HV_LOAD=1 ... overlay`, `HV_LOAD=1 ... cameo --hi`;
  `pack.py <layers> . harv --muzzle 0 0 --turret-off 0 --cameo <dir>`).
- **Fidelity baselines:** at 30 degrees for all eight vehicles (`tools/blender/reference/<type>/fidelity.json`, the Ore
  Truck's loaded one too), each checked by a second run.
- **Diagnostics:** stalls counted by phase (`GLR.phase`, set by ui.js `loading`; `spikes.byPhase`, `spikes.worst`).
- **V13 assessment switches**, looks only, 1 by default: `?v13veh=`, `?v13inf=`, `?v13trackA=`, `?v13trackW=` (`window.V13` at run
  time). A unit's picture scale (`blitVK`) now really enlarges its pictures in WebGL, not only their anchors.
- **Findings:**
  - Mobile GPU memory: +35 MB, the HD ground on phones (RA2 build rule).
  - Start-up in emulation: the loading card's 45 s settle cap with software frames.
  - Lakes: ore hidden by the taller crags.

## V13 Phase 1: battlefield proportions candidate (2026-12-03; awaiting approval, nothing locked)

Report `docs/v13-phase1-report.md`.
- **The profile system:** art.js `V13`, with profiles `original`, `v13` (the development build's default) and `v13alt`. Choose
  one by `?v13=` or `#v13=`, or switch live with the renderer panel's test controls.
- **The candidate:**
  - vehicles 115% (`unitVisK`, `blitVK`): shells and tracers from the drawn gun (rhveh.js `vehShotFix`, `vehTracerFrom`), wrecks
    painted at the scale, brackets, chevrons and taps scaled
  - infantry 85% of Enhanced as one absolute figure (`V13.infScale`; `UNITVIS.infK()` agrees)
  - tread marks: look.js `V13.trackA`, `trackW`, `trackRGB`
  - camera: ui.js `V13Z`, PC 2.0–3.5 in quarter steps, starting at 2.75
- **Diagnostics:**
  - `GLR.loadInfo.stages`; `?probe=0`
  - the HD, HD-ground, probe and V13 switches also read the address's `#` part (artifacts pass only that)
  - the private build declares an owner-only database for `diag.js` snapshots
- **Lakes:** look.js `cliffHeight`'s solid rim fades over low-ground ore at a plateau's foot (`lowOre`). Lakes' crags were
  rebaked; Copper Bluffs' are unchanged.
- **Building standard (draft):** `docs/building-art-template.md`.

## V13 Phase 2: HD ground pilot, building standard (2026-12-03; awaiting approval)

Report `docs/v13-phase2-report.md`.
- **Locked development defaults:** the V13 profile `v13` (art.js `V13`).
- **HD ground pilot, Copper Bluffs only:**
  - bake: `tools/bake-ground.js <repo> --hd` (`HD_MAPS`, quality 0.9) into `grounds-hd/`, then `tools/bake-etc.js <repo> --hd`
  - check: `--hd --check` on both
  - game: art.js `GroundSheetsHD` (`#hdbake=0` off)
  - phones: gl.js stage 6 at k = 2 (ETC2 resident; overlays and folds at 2x; `R6.bytes`, diag `groundResident`)
  - computers: the WebP sheets in tiles
  - another map: add its id to `HD_MAPS`, bake both, check with `tools/sim/map-check.js` and the device test; only with the
    owner's approval
- **Loading diagnostics:** `GLR.loadInfo.why` (`ready` / `early` / `cap`) and `missing`.
- **Buildings:** the standard is locked; the calibration tool is `tools/blender/preview/building_stats.js`; the War Factory
  Gate 1 brief is `docs/war-factory-gate1-brief.md`.

## V13: battlefield scale and camera zoom (required phase; not started)

Owner, 2026-12-02: building sizes, unit sizes and the zoomed-out battlefield coverage do not yet resemble Red Alert 2. The
30-degree camera approval is not an approval of today's proportions. V13 compares buildings, vehicles, infantry,
environmental assets and battlefield coverage together against RA2 gameplay references, in the unified build, and then
decides visual scales and zoom. Switches already in place for it: `?unitdraw=`, `?infscale=`, and the terrain branch's start
view (25 cells across, at most 1.5x: in history, `claude/ra2-models` ui.js). Footprints, collision, pathfinding and balance
stay as they are unless the owner decides otherwise.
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

### Late spectators get the whole build order (2026-12-03, online only; the server must match)

- Owner: "when spectating games live can the spectators also get the build order and all that from the replays". The
  observer panel (replay.js `Observer`) already showed live spectators credits, power, kills, what is being built and the
  build order, but one who came in mid-battle only saw builds from when they came.
- world.js `logBuilt` keeps `G.log.built` ([time, side, type, 'bld'|'unit']: structures placed, units finished, after
  0.5 s). server.js sends it as `{ k: 'built', list }` to a late spectator when they have loaded (with the full snapshot);
  net.js gives it to `G.obsBuilt` with the next whole snapshot, and the Observer seeds each side's build order from it.
- Test: a co-op battle (2 raw players v AI, 4x speed), a spectator joining at about 2:00 through `?watch=`: the computer's
  build order runs from 0:08 (Power Plant). A copy of `tools/sim/spectate-late-ui.js` (scratch), all checks passed.

## Soviet tracked Ore Truck, Gate 2 model (2026-12-02, RA2 build only; approved by the owner at ad0e9a8)

- **Owner's brief:** cab, cutter drum, exposed elevator and flared hopper from the picked wheeled illustration; continuous
  tracks and the 24 x 14.8 game px envelope from the Gate 1 sheet; tracks readable at iPhone zoom; uneven ore with the rim
  visible; empty and loaded beside the finished Allied truck at PC and iPhone scale, including the Refinery angle. No separate
  tracked render was attached, so the wheeled illustration plus the Gate 1 layout were the references.
- **Model:** `tools/blender/harv_sov_hd.py` (concept mode only; `HV_LOAD=1` adds the heap as a separate `heap` part for the
  later overlay layer, as the Allied truck). Measured: x -11.97..+12.05, y +-7.45, z 0.1..10.05; the shared data.js `harv`
  (24 x 15, r 10) is unchanged. Six road wheels, a raised rear sprocket and front idler with both track curves left bare (skirts
  only over the middle), a spiked cutter drum between red cheeks with lamps, a low faceted cab left of the middle so the open
  intake trough on the right shows, an exposed cleated elevator up to the hopper, flared hopper walls with gold stars (not
  team colour), Soviet red on the team index. Heap: 260 rocks, crown 9.96, below the lip on every wall.
- **Sheets:** `tools/blender/reference/harv/soviet/gate2/` A_model (R 12 close-ups), B_gameplay (beside the btr and the Allied
  truck from their packed sheets, PC 3 px, iPhone 1.5x, furthest out, Refinery pose), C_geometry (elevations, plan, clay,
  measurements). Built by `tools/blender/preview/harv_sov_gate2_sheet.py`.
- **Next on approval:** Gate 3 (32 directions, production renders and the heap overlay), still only the Soviet side;
  `ONLY.harv` in rhveh.js becomes both factions only at Gate 4.

## Soviet tracked Ore Truck, Gate 3 production (2026-12-03, RA2 build only; approved by the owner at 2294d05)

- **Owner's brief:** all 32 facings from the model reviewed in ad0e9a8, one hull sheet and a separate ore overlay; check the
  overlay's alignment and the hopper rim's occlusion at every facing, above all at the Refinery angle; locked Allied assets and
  the shared `harv` gameplay untouched.
- **Steps (harv_sov_hd.py, the Allied truck's, copied locally so rh_vehicle.py and the locked vehicles are untouched):**
  `<layers> production` (the empty truck, 96 samples), `HV_LOAD=1 <layers> overlay` (the ore with the hull as a holdout: the
  lip, walls and elevator rails cut it), `HV_LOAD=1 <dir> cameo --hi` (loaded), `HV_LOAD=1 <layers> loadref` (the whole loaded
  truck in one piece at the 32 facings: the overlay check's reference, never packed). `fix_masks` (the btr's red test): 633 px
  in the layers, 21 in the cameo. About 45 minutes for the batch.
- **Packed for review only** (`pack.py <layers> <review root> harv --cameo <dir> --native soviets`, not into the repo's
  vehicles/): hash bb683add6ce0, 1126 KB (colour 2008 x 240, shadow 1988 x 148), hull and heap frames at 32 facings, 7.5 MB
  decoded; manifest kept as `tools/blender/reference/harv/soviet/gate3/manifest-review.json`.
- **Checks** (`tools/blender/reference/harv/soviet/gate3/`, `harv_sov_gate3_sheet.py`): clipping 0 px, pivots 0 off the grid;
  overlay against loadref: best shift (0, 0) at all 32 facings, mean difference 3.2-4.6 /255 over the truck and 5.2-8.3 in the
  hopper (render noise and the ore's bounce light on the inner walls), ore outside the hull's outline 37 px in all (rock tips
  over the rear wall at facings 0-8 and 31); at the Refinery facing 24 the lip, walls and elevator rails stand in front of the
  ore exactly as in the one-piece render. One shading line (about 5 game px, 1 px) along the lower edge of the hopper's front
  left wall is brighter in the one-piece loaded render than in the empty hull; it is in the hull frame, the same empty or
  loaded in game, not an overlay fault. Team colours (team_check32.py): red outside the mask 0 px at every level; masked but
  not red 7213 / 1900 / 344 px (dark shaded red under the mask), every side's colours clean in sheet C.
- **Gate 4 (on approval):** pack into the game for the Soviets (the Allied `vehicles/harv/` is locked: a second package and
  rhveh.js choosing by faction), in-game checks at PC and iPhone scale including the Refinery dock, regressions.

## Soviet tracked Ore Truck, Gate 4 integration (2026-12-03, RA2 build only; approved and locked at 79a6ec4; not released)

- **Owner's brief:** integrate the Gate 3 sheets (2294d05), the sprite package chosen by faction, the locked Allied assets and the
  shared `harv` gameplay unchanged; both trucks in game at PC and iPhone scale; a full Soviet harvest and unload cycle with the
  overlay switching at the existing 30%; the Allied empty and loaded regressions.
- **Package:** `pack.py <layers> . harv_sov --cameo <dir> --native soviets` -> `vehicles/harv_sov/` (hash bb683add6ce0, the Gate 3
  review's; 1123 KB). `vehicles/harv/` (Allied, c89fd00bfdf5) untouched.
- **rhveh.js:** `VAR = { harv: { allies: 'harv', soviets: 'harv_sov' } }` picks a unit's package by faction (`keyOf`, exposed as
  `RHVeh.pack(u)`); `ONLY` is gone (both factions now pre-rendered; a truck without a faction, as before, the voxel way);
  every package in `PACKS` is loaded; `frame()` takes a def or a package name; the build-menu picture by faction (`cameoOf`).
  Every other type's package is its own type, so the other vehicles take the same path as before. The 30% switch is the one
  in `hull` (load > capacity x 0.3), shared.
- **art.js navLights:** the Soviet truck's headlights at its drum-cheek lamps (x 11.9, 6.8 out, 3.2 up); Allied and voxel unchanged.
  sw.js caches `vehicles/harv_sov/`; perf.js lists it. data.js, world.js and the simulation unchanged.
- **Tools:** `harv_sov_check.js` (lineup, dock with the threshold at 301/300, cycle with video and a 100 ms trace checked against
  load > 300), `harv_sov_gate4_sheet.py`; fidelity.js `VTYPE=harv_sov` (the unit type `harv`, the Soviets' side).
- **Checks** (`tools/blender/reference/harv/soviet/gate4/`): every truck its own package and picture in the lineup (PC 3 and 2 px,
  iPhone 1.5 and 0.75), no errors; docked: ore on at 1000 and 301, off at 300 and 200 for both trucks; full Soviet cycle (PC and
  iPhone): seek, mine (ore on at 360), return, unload (ore off at 280), seek again, 0 mismatches in 393 samples; MP4s
  `cycle-pc.mp4` (shown at 4x speed: headless drawing is slow) and `cycle-iphone.mp4`. Vehicle frames in memory 69.6 MB with
  both trucks in view (58.9 with the Allied truck only), files 8.75 MB. Regressions after the rhveh.js change: all eight locked
  vehicles match (harv empty and loaded included), twin guns correct; the Soviet truck's own baselines written
  (`tools/blender/reference/harv_sov/`: `VTYPE=harv_sov` / `--type harv_sov`, loaded `VLOAD=1000` / `--load`).
- **Open:** the wreck as the Allied truck's (the sheets charred), left for the shared wreck pass; physical-iPhone check with the
  Allied truck's harvest cycle in the next stability test.
- **Locked (owner, 2026-12-03):** "Gate 4 art approved. Lock the tracked Soviet Ore Truck from 79a6ec4." Its art, sheets
  (`vehicles/harv_sov/`, bb683add6ce0, `pack.py --check`: current) and model (`tools/blender/harv_sov_hd.py`) are not to be changed
  without the owner; after any renderer, rhveh.js, art.js vehicle drawing, gl.js frame/filter, pack.py or rh_vehicle.py change its
  regressions run with the others (`VTYPE=harv_sov` / `--type harv_sov`, and `VLOAD=1000` / `--load`). Both factions' full harvest
  and unload cycles go into the next physical-iPhone stability test; the wreck stays in the shared wreck pass; publication waits
  for the RA2 release. Development complete.
- **At 30 degrees (terrain integration branch, V13 Phase 3, 2026-12-03):** re-rendered from the unchanged locked model at the
  integration branch's camera (`ELEV` 30), as the other eight vehicles were: production, ore overlay and cameo, packed with
  `--native soviets` (hash bb90d1ba2da3; sheets 2008 x 232, from 240 at 33.4). Team colours clean (`team_check32`), clipping and
  pivots fine on all 32 facings (`verify_layers`; its muzzle check does not apply to a gunless truck), fidelity baselines
  rewritten and re-checked empty and loaded ("matches the approved reference"). `claude/ra2` keeps the 33.4-degree package.

## Mobile Construction Yards (`mcv`), Gate 2 models (2026-12-03, RA2 build only; awaiting the owner's approval; no production)

- **Owner's brief:** Gate 2 for both approved designs as faction art variants of the one shared `mcv` (the Ore Trucks'
  precedent: rhveh.js `VAR`, a package per faction at integration). Allied: concept A, "Crane Carrier" (the left of the Allied
  Gate 1 board): low eight-wheel chassis, long exposed lattice jib pinned over the deck, two closed panel cassettes, hook
  cradle, recessed outriggers; the weathered steel and restrained blue of the painted Allied Construction Yard
  (`pics/cy_allies.webp` on `claude/ra2-terrain-integration`, an art reference only; the model work stays here). Soviet: the
  "Gantry Crawler" sheet: continuous tracks, low forward cab, tall stepped stack of closed steel panels, deep-red rear lift
  frame, stabilizer feet in the rear bumper, the short ochre tower-crane kit folded along the side above the track, a clear
  roof profile, the stack tall enough to read beside the Soviet Ore Truck's open hopper at iPhone zoom. Stowed travel pose;
  deployment animation outside this gate.
- **Live definition rechecked (unchanged):** data.js `mcv` 28 x 16 game px, r 12, `deploys: 'cy'`, both factions; world.js
  `deployFob` turns it at once into a Construction Yard (3 x 3 cells) on the nearest clear spot (`deploySpot`), keeping the
  damage share. No gameplay, collision or deployment change.
- **Models:** `tools/blender/mcv_hd.py` (Allied) and `tools/blender/mcv_sov_hd.py` (Soviet), concept and preview modes only,
  `MT_CANVAS=64` (the jib, the stack and their shadows; no clipping at any of the 8 directions). Hull layer only (no turret or
  gun); the lattice (jib, crane kit) is its own object in the hull layer with a finer bevel. Local materials only: the Allied
  armour a warmer, rougher, more worn light steel after the painted Yard, the shared royal blue on the team slot (the jib, the
  deck-edge and cassette bands, the cab band, the star plates, the winch house's cap); the Soviet carrier olive steel, the
  Yard's panels a grey slab steel, Soviet red (the Heavy Tank's) on the team slot for the two portal frames and hubs, ochre
  for the crane kit, chrome on the rams.
  Measured (game px): Allied x -14.16..+14.10, y +-7.95, z 0..13.69 (the jib's head; cassettes 9.35, cab roof 9.25, deck 4.9,
  tyres 4.3 across); Soviet x -14.17..+14.01, y +-8.02 (hub caps), z 0.14..14.75 (the rear crosshead's lugs; the stack's top
  course 13.65, cab roof 7.6, track top run 4.4).
- **Stowage (what deploys later):** Allied: the jib lies forward from its root pin on the rear winch house (hoist drum between
  the blue cheek plates) to a saddle on two hazard-marked posts behind the cab; the hook block hangs short from the head
  sheaves and its hook sits in a striped cradle on the cab roof; the Yard's wall and roof panels ride in the two closed
  cassettes (strapped, lifting eyes on top); four outrigger beams sit in pockets behind the rear wheels and under the cab, ends
  flush and striped, jacks retracted, feet tucked up. Soviet: the Yard's panels are the stack itself (seven courses, stepped
  down toward the cab), clamped by the middle portal frame and the rear lift frame, whose two hydraulic rams stand on the
  stack's rear face; the tower-crane kit (a folded lattice mast section and its slewing winch) is clamped along each side
  between the frames, above the track skirts; two stabilizer feet are folded into pockets in the striped rear bumper.
- **Sheets:** `tools/blender/reference/mcv/gate2/` A_models (R 12 front and rear three-quarters, both sides), B_lineup (one
  world scale beside the finished Allied and Soviet Ore Trucks from their packed sheets and the painted Allied Yard at its
  in-game size: enlarged, PC 1440 x 900 normal zoom, iPhone 13 normal zoom), C_geometry (true side, front and rear elevations,
  plan, clay). Built by `tools/blender/preview/mcv_gate2_sheet.py`.
- **Next on approval:** Gate 3 (eight directions), then production, packing (`vehicles/mcv/`, `vehicles/mcv_sov/`) and
  integration (rhveh.js `VAR.mcv`). Nothing released.

## Rendering quality modes (V13 HD quality recovery, 2026-12-04, private diagnostics, branch `claude/ra2-terrain-integration`)

The owner's objective: keep the most visible detail from the native HD artwork while staying stable. Report:
`docs/v13-hd-quality-recovery.md`. Production is unchanged unless a mode is picked.

- **The policy:** gl.js `R.rq` (`window.RH_RQ`), switched live in the same battle with `R.rqSet(mode, parts)`, the `?diag=1`
  test controls' "quality" and "parts" rows, or `?rq=<mode>` (and `?rq_<part>=1`) in the address.
  - **Modes:** `prod` (today's rules), `f1` / `f2` / `n3` (the canvas held at 1, 2 or 3 px a CSS px through `RH_DPR`, the
    frame never stepped down: `hold`), and `cand` (the candidate: smooth, lvl, steps, recover and lite30 on).
  - **Parts** (each switchable on its own, in `prod` or `cand`):
    - `smooth`: linear sampling (gl.js `R.present`) for a stepped-down frame
    - `lvl`: art.js `FRAME_LVL_RS`, read by rhveh `level()`
    - `steps`: frameTick `RS_STEPS` ×0.75, ×0.5, ×0.35, then 1 px a game px, today's floor
    - `recover`: one stage up after `FR_UP` 20 s of frames under `FR_OK_NT` 38 ms (or `FR_OK` 22 and the GPU timer under
      `FR_GPU_OK` 11); falling back within `FR_BACK` 30 s of a step up doubles the wait, up to 300 s
    - `top3`: ui.js `touchSteps` [3, 2, 1.5, 1], as `?mdpr=3`
    - `lite30`: the lighter light judged against the 30 fps cap: `window.__rhFrameCap`, on at 1.45×, off at 1.1×
    - `recon`: FS2 `cubic()`, a Catmull-Rom of 9 bilinear taps at level 0, clamped to the 2 × 2 texel footprint, only where
      a picture is magnified
- **The log:** each mode's figures are kept when the next is picked (`R.rqLog`, shown in the panel and in "copy stats"):
  - average fps, p50 / p95 / p99 / max
  - stalls over 100 and 250 ms
  - GPU MB, texture uploads, resolution changes and context losses
  - frame size, DPR, `rsDown`, lite and the vehicle level's scale

  `R.rsLog` holds the stage changes.
- **Test controls:** "fps" 30 / 60 live (ui.js `__rhFps`), "large battle" (ui.js `testFight`: two armies of 20), "emergency
  now" (`R.forceDown`: the step-down at once), and "log mode" (a new log line for the same mode).
- **Tests:**
  - `tools/sim/rq-steps.js` (the stages and the hysteresis, through `GLR.testMs`, tests only)
  - `tools/blender/preview/rq_capture.js` (every mode live in one battle, at native resolution, with numbers)
  - `res_audit_sheets.py` with `REF_ID=n3` (crops, the tank's chain, contrast kept and SSIM against native 3×; the ideal tank is
    sized to `V13.veh`, 1.15)
- **Measuring "detail":**
  - Contrast kept (Laplacian) alone rewards blocks and aliasing: a nearest-stretched frame scores higher than a smooth one.
    Read it with SSIM against the game's own native picture.
  - SSIM against the offline masters is not usable: the game's turret placement and light differ by a few pixels.
