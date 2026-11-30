# Red Horizon vehicle art and rendering standard

**Status: locked (owner, 2026-11-30).** The approved Revision 7 Allied Medium Tank, with every in-game rendering fix made
after it was integrated, is the master reference for all Red Horizon vehicles. **The approved Soviet Heavy Tank (owner,
2026-11-30) is locked beside it** as the Soviet reference and the worked example of a twin-gun vehicle in its faction's
own colours. **The approved Allied Light Tank Revision 2 (owner, 2026-11-30; integration checkpoint commit `56d79e9`) is
locked as the third reference**: a turret well behind the middle and vehicle-local materials. Every future vehicle follows this document
unless the owner explicitly approves a deviation. It is the **quality** benchmark, not a geometry template: each vehicle
has its own design and faction identity. RA2 build only (`claude/ra2`).

Where things live: the shared Blender module `tools/blender/rh_vehicle.py` (camera, light, materials, rendering, finishing,
production layers, build-menu picture; look `R7`), one model script per vehicle (`tools/blender/mtank.py` is the worked
example and holds only the tank's model), the packer `tools/blender/pack.py`, the game's loader `src/rhveh.js`, the checks
and comparisons in `tools/blender/preview/` (README there), the regression references `tools/blender/reference/mtank/` and `tools/blender/reference/htank/`
(`tools/blender/htank_hd.py` is the twin-gun, Soviet example; `tools/blender/ltank_hd.py`, the Allied Light Tank's approved
Revision 2 production model, the example of a turret well behind the hull's middle and of vehicle-local materials).
History and measurements: "Offline 3D vehicles: Blender pilot" in `docs/NOTES.md`.

## 1. Visual standard

Every vehicle matches the Medium Tank's fidelity:
- High-quality pre-rendered 3D art in the spirit of classic Red Alert 2, at modern HD fidelity; original designs only (no
  EA or Westwood assets).
- Detailed metallic armour with subtle industrial surface texture (the `pbr()` armour: plate variation, mottling, grit,
  blotching, grain, broad gradient, hammered relief).
- Defined armour plates, recessed vents, mechanical parts, hatches and tracks.
- Directional metallic edge highlights on edges turned toward the key light; no white outlines round every plate.
- Strong silhouettes and a recognisable identity at gameplay size.
- One lighting set-up for every vehicle (fixed below); dark, grounded contact shadows.
- Saturated faction colour that reads at gameplay size, rendered in the vehicle's own faction's source colour (Allied
  royal blue, Soviet deep red); team colour replaced through the mask so the material's shading and detail stay (the game
  maps the masters' light-to-dark onto each other side's ramp; see "Source colours and team colour" below).
- Proportions consistent with infantry, buildings and the other vehicles: the game footprint and size from `data.js`,
  1 Blender unit = 1 game px, compared beside the Medium Tank at identical world scale (`scale_compare.py`).
- Avoid: cartoonish proportions, heavy gloss, plastic-looking materials, exaggerated outlines, needless visual noise.

## 2. Technical rendering standard

| | Standard (as built for the Medium Tank) |
|---|---|
| Masters | Native 4x HD (R 4 px a game px), 32 facings (game radians i·2π/32, voxel.js `facingIndex`) |
| Camera | The game's 33.4° orthographic camera, world turned 45° (fixed: never per vehicle) |
| Light | One world-fixed set-up, every facing lit alike (table below) |
| Layers | Hull, turret and gun(s) apart (`RH.rig`; more guns: `barrel2`...); turret turns on its own pivot; each gun recoils along itself (art.js: gun 1.3 × the kick, turret 0.3; a staggered twin's guns each on its own shot) and is drawn in front of or behind the turret by its facing, the far gun first |
| Muzzle | `--muzzle <len> <lift>` in the manifest (game px out from the turret's pivot, up from the pictures' centre), checked against the gun's tip (`verify_layers.py`, within 1 game px); art.js `vehMuzzle` puts the flash there; ui.js `vehShotFix` starts the shot there and eases it onto the simulated path (the simulation's muzzle is not changed) |
| Twin guns | Each gun its own layer (`barrel`, `barrel2`), own pivot, own shadow, mask and lighting map; the manifest's `guns` gives each layer's side (-1 right, +1 left, as world.js `src.barrel`) and `muzzle.side` the barrels' spacing; see "Twin cannons" below |
| Shadows | The hull's ground shadow (with the turret's and the contact shadow) and each gun's own, separate, alpha = darkness, drawn at 0.8; gun shadow strength `RH.ST['gunshadow']` (0.3; 0.26 for a twin, two side by side) |
| Team colour and light | A team-colour mask and a lighting map (gl.js normal-map encoding) per layer, same layout as the colour; masters in the faction's source colour, named `native` in the manifest |
| Anchors | Every frame trimmed on a one-game-px grid about its pivot (pack.py): whole-pixel offsets, no jitter as it turns; turret pictures centred `zc` (data.js `size.tz`) above the turret's pivot |
| Padding | The canvas pads every facing so nothing clips (`canvas_check.py`, `verify_layers.py`); trimmed in the sheets, so padding costs no memory |
| Wrecks | Charred from the same pictures (rhveh.js `BURNT`), turret and every gun together (improvements deferred: see Limitations) |
| Build menu | `rh_vehicle.py cameo` from the approved model at makeCameo's view, packed with `--cameo` |
| Fallback | The voxel renderer draws any vehicle whose sheets are not loaded, and everything with `?veh=voxel` / Options |

Canvas size may differ per vehicle; world scale and projection may not. Vehicles with more guns or other moving parts
extend this standard (see Limitations for what the game supports today) without changing the fixed settings.

## 3. In-game image quality (the fixes after integration: keep them)

The Medium Tank first lost much of Revision 7's detail in play (owner, 2026-11-29). Measured with `fidelity.js` (detail
kept = fine contrast inside the tank against the masters at the same screen size), the causes and the fixes were:

| Problem | Fix now in the RA2 build |
|---|---|
| HD graphics off by default (frame at 1 px a game px: a 27 × 15 px hull, blocks when zoomed) | HD is the only mode (art.js `HD`); saved settings ignored; `?hd=0` is a developer rollback only |
| Frames shrunk by the browser's canvas when made (soft) | The packer makes the 2x and 1x frames once from the masters (Lanczos + light sharpening, pack.py); at 4 the game uses the masters' own pixels (checked: difference 0) |
| The frame at 2 px a game px could not hold 4x detail | The frame goes to 4 px a game px when zoomed in (HD.FK) |
| The fixed 4x frame cost four times the screen's pixels at a phone's normal zoom and froze a battle's start ~20 s | The adaptive frame (gl.js `R.frs`, default): 2 px a game px while the screen shows 2 or fewer (the frame is then the screen's own size), 4 beyond; `?frs=fixed` to compare |
| One smooth tap from frame to screen: blur zoomed in, shimmer zoomed out | The hybrid filter (gl.js `R.vf`, default): the light pass marks unit and structure pictures in the lit frame's alpha; zoomed in, those are drawn sharp-bilinear; zoomed out, every screen pixel averages its whole footprint, with a range-held unsharp on those pictures only. Terrain and HUD are never sharpened |

Rules that follow (verify the current code, not earlier notes, before relying on them):
- No downsampling between masters and frame beyond the packer's one-time levels; the atlas samples NEAREST at one level
  (no mipmaps); pictures land on whole frame pixels (gl.js `rnd`).
- Phones draw at most 2 canvas px a CSS px (heat); `?mdpr=3` is the developers' comparison at native 3x. Zoom steps and
  camera limits are not changed for image quality.
- Zooming in must reveal the masters' detail (frame at 4), not enlarge 1x pixels.
- Lighting (gl.js light pass: sun, normal maps, day and night) works on the vehicles' lighting maps as on voxel pictures.
- Terrain and buildings keep their current HD (2x) assets and their improved drawing until they get their own upgrade.
- Measured now (emulation), Medium / Heavy Tank: iPhone normal zoom 42 / 40%, max zoom 97 / 100%; PC 1x normal 82 / 79%;
  PC 2x max 120 / 120%; midnight max 42 / 43%. A new vehicle should land within a few points of these.
  The phone's normal zoom is limited by the 2x display cap (native 3x: about 82%), not by the art.

## 4. PC and mobile

One HD art standard on PC and phones. Develop at full quality first; no separate phone artwork and no early cuts in
asset quality. Phone optimisation comes later, from measurements, without redesigning assets (in this order: off-screen
culling, sprite batching, texture memory, shadow quality, particle density, environmental effects, adaptive resolution);
the game never swaps in the legacy 1x sprites by itself. Keep every vehicle's model script, master renders and packed
masters in the repository.

## 5. Production workflow (every new vehicle)

| Step | What | How |
|---|---|---|
| 1 | Review the approved concept | the concept image in the vehicle's folder; its exact view and size |
| 2 | Build the model to this standard | a `tools/blender/<vehicle>.py` like mtank.py: `from rh_vehicle import *`, `Part`s in design units, palette indices below, `RH.rig(...)`, `RH.run(...)` |
| 3 | One high-resolution comparison-angle render | `<vehicle>.py <out> concept --hi` |
| 4 | Compare with the concept and the Medium Tank at identical world scale | `compare.py` (concept view), `scale_compare.py <preview> . out.png --concept <png>` |
| 5 | Show it enlarged and at gameplay size | `scale_compare.py` (enlarged, iPhone normal zoom, PC) and `scene.js` (in a battle) |
| 6 | **Wait for visual approval** | |
| 7 | Eight directional previews | `<vehicle>.py <out> preview`, `sheet8.py` |
| 8 | **Wait for directional approval** | |
| 9 | The 32-direction production layers and sheets | `<vehicle>.py <layers> production`, `cameo`; `pack.py ... --muzzle --turret-off --cameo` |
| 10 | Integrate (RA2 build) | add the type to `TYPES` in src/rhveh.js and its sheets to `ART` in sw.js |
| 11 | Verify (and, after the owner's approval, write the vehicle's regression baseline: `fidelity.js <run> regress`, `fidelity_check.py . <run> --type <t> --update`) | `verify_layers.py` (clipping, pivots, layers against the whole renders, muzzle); `production_sheet.py` (directions, team colours, turret on the hull); `battle.js`, `overlap.js`, `ingame.js` and `combat.js` (movement, turret, firing, recoil, shadows, team colours, wrecks, build menu); `fidelity.js` + `fidelity_check.py` for its image quality; `fidelity.js <run> regress` + `fidelity_check.py . <run> --check`, and the same with `VTYPE=htank` / `--type htank` (both approved tanks unchanged) |
| 12 | **In-game screenshots for final approval** | then release only when the owner says |

Nothing unapproved is released.

## 6. Performance testing

Assets and visual quality come first. Per vehicle: lightweight functional and regression checks only (step 11). Full
benchmarks (`bench.js`, fidelity.js's frame times, memory) at milestones: the whole vehicle roster, the building upgrade,
the environment upgrade, final optimisation. Significant slowdowns, crashes or memory problems are investigated at once.

## 7. Regression reference

One per approved vehicle: `tools/blender/reference/mtank/` (Medium Tank, sheets 7735a628a584),
`tools/blender/reference/htank/` (Heavy Tank, sheets 8c0c06508648) and `tools/blender/reference/ltank/` (Light Tank, sheets
c19927018331). Each holds the approved sheets' hash, the in-game quality baseline (`fidelity.json`), the in-game
pairs (masters | game) and the eight directions put together from the sheets (`directions.png`). After any change to the
renderer, rhveh.js, gl.js's frame or filter, or the shared Blender module, run
`node tools/blender/preview/fidelity.js <run> regress && python3 tools/blender/preview/fidelity_check.py . <run> --check`
for the Medium Tank and `VTYPE=htank node tools/blender/preview/fidelity.js <run> regress && python3
tools/blender/preview/fidelity_check.py . <run> --type htank --check` for the Heavy Tank, and the same with `VTYPE=ltank`
/ `--type ltank` for the Light Tank (served over http; about 3 minutes each). It fails if the vehicle's sheets changed or any configuration keeps over 5 points
less detail. `--update` rewrites the baseline: only after the owner approves the change.

## 8. Restrictions

- HD vehicle work stays in the RA2 build until the owner says otherwise.
- The approved Medium Tank and Heavy Tank artwork is not modified (their sheets' hashes are checked); no further
  cosmetic changes without the owner.
- No change to balance, movement, collision, weapon damage or the simulation (pictures and drawing only).
- Fallbacks stay (voxel renderer, `?hd=0`, `?frs=fixed`, `?vf=linear`).

## Limitations (open)

- **One turret; one or more guns:** since the Heavy Tank, every PARTS key starting `barrel` is its own gun layer
  (`barrel`, `barrel2`: rh_vehicle.py production, pack.py, the manifest's `guns` [{layer, side}] and `muzzle.side`,
  rhveh.js `guns`/`vehGuns`, art.js drawing each gun and its recoil on its own). A second turret or other moving parts
  still need the same kind of extension.
- **Team colour in the faction's own colours:** a vehicle's masters are rendered in its faction's colour (index 2: the
  Medium Tank royal blue, the Heavy Tank Soviet red) and named in the manifest (`native`, pack.py `--native`); rhveh.js
  uses them as they are for that faction's main colours and its build-menu picture, and maps other sides' ramps onto them
  through the mask (`tools/blender/preview/team_check.py` shows every side).
- **The phone's 2x display cap** limits normal-zoom detail (42% against 82% at native 3x); a decision for the
  optimisation milestone.
- **Deferred to their milestones (owner, 2026-11-30):** wreck improvements (today charred and painted into the ground,
  dark patches), night lighting refinements, and extensive performance optimisation. Do not start them per vehicle.
  The graphical improvement roadmap (owner, 2026-11-30, at the Light Tank's integration; not to be built until the owner
  says): detailed, recognisable destroyed-vehicle wrecks; native HD fire and explosion effects; better smoke and debris;
  more natural explosion craters and ground damage; night-time illumination for vehicle optical sensors (the Light Tank's
  blue optics: production lights only one glow material today); better environmental lighting and contrast.
- **Night:** the night's colour wash takes most fine detail (midnight 18% at normal zoom); readability ideas are listed in
  NOTES (local light round units), not built.
- **8x masters** are prepared for, not made: 4x the tank's download and a full re-render; try on the Medium Tank alone
  first (`?hdk=8`).
- Production is slow on this container's CPU (about 50 s a facing: 30 min a vehicle) and Blender needs a one-time
  venv per session.

## Fixed settings (do not change per vehicle)

The Blender side of section 2, all in `rh_vehicle.py`.

| | Setting |
|---|---|
| Camera | The game's: orthographic, the world turned 45°, 33.4° up (voxel.js `VIEW`). 1 Blender unit = 1 game px. The camera looks through the world origin: picture centre = the unit's ground position. `MT_ELEV` exists for diagnosis only. |
| Facing | Game radians (0 east, clockwise on screen) = a rotation of −a about Blender z. Turret and gun turn on their own pivots (`pose(face, tface, recoil, pitch)`). |
| Resolution | R = 4 pixels a game px (native 4x HD masters); `--hi` R = 12 for close-ups and approval renders. Rendered at 2x (SS) and brought down once (Lanczos + the finishing below). 8x masters are prepared for (game `?hdk=8`, rhveh.js takes frames up to the masters' R) but not used: see Limitations. |
| Canvas | Per vehicle, enough padding that nothing clips at any facing (default 56 × 56 game px = 224 px at R 4; `MT_CANVAS`), always centred on the unit: the Medium Tank reaches about 25 game px from its centre (the gun's shadow at some facings). Production sheets trim each frame to its contents and store its offset, so the canvas costs no texture memory. Check with `canvas_check.py`. |
| Light (view space, fixed: every facing lit alike) | Key sun (−0.55, 0.25, 0.80), 2.95, 2° soft shadows; fill from the camera's side (0.2, 0.9, 0.45), 0.85, no shadow; rim from behind right (0.6, −0.75, 0.35), 0.95, no shadow; studio dome (dark below, cool light above) 0.27. View transform Standard. Cycles, 96 samples, denoised, filter 1.0. |
| Shadow layer (alpha = darkness) | Cast shadow from the scene's sun (voxel.js `LIGHT`, its height ×2.6: compact) at 0.95; the gun's cast shadow at 0.4 (grounded, not a long stripe); a contact shadow (sun straight down, gun left out, spread 0.3 game px, nudged 0.35/0.2 px toward the cast side, softened 0.12 px) at 1.0; alpha under 12 dropped (the shadow catcher's faint noise). Draw the layer at about 0.8 opacity. |
| Finishing | Lanczos down from 2x; local contrast (unsharp radius 2 HD px, 30%); light sharpen (radius 0.7, 70%, threshold 1); a faint dark rim inside the silhouette only (0.18); colour ×1.12; contrast ×1.16. No pixelation, no outlines round plates, no global heavy sharpening. |

## Production details

- **Blender, once per session:** `python3 -m venv /tmp/bvenv && /tmp/bvenv/bin/pip install -q bpy pillow`; run scripts as
  `/tmp/bvenv/bin/python -I tools/blender/<vehicle>.py <out> <mode> [--hi]` (modes: `concept`, `preview`, `production`,
  `cameo`, `combos`; look-tuning variables `MT_*` are for diagnosis, the defaults are the standard).
- **Model:** `Part`s (`box`, `cyl`, `hull`; `finish()` bevels) in design units (4 a game px: a vehicle `n` game px long is
  `4n` units), hull along +x, +y its left, z up, the ground at z 0, centred on the unit's position. Keep data.js's
  footprint and size. `RH.rig(hull_objs, turret_objs, gun_objs, turret_at=..., gun_at=...)` (empty lists for parts a
  vehicle lacks), then `RH.run([extra views], prod=dict(n=32, zc=<data.js size.tz>, team_index=2, glow_index=6,
  emblem_team=...))`.
- **Production layers** for each facing: `hull/` (turret and gun present but unseen: their shadows and occlusion on the deck
  stay), `turret/` and `barrel/` (each alone, the rest unseen but casting; centred zc game px above the turret's pivot),
  `hull_sh/` (hull, turret and contact shadow), `barrel_sh/` (the gun's, at `RH.ST['gunshadow']`; each further gun its own
  `barrel2/`, `barrel2_sh/`...), `<layer>_mask/` (team colour) and
  `<layer>_nrm/` (lighting map: red, green = the surface's direction in view space, blue = height × 3 + 1.5 game px, 1 on
  lamps). About 50 s a facing at 96 samples on this container's CPU.
- **Pack:** `python3 tools/blender/pack.py <layers> <repo> <type> --muzzle <len> <lift> --turret-off <px> --cameo <dir>`
  (a twin gun adds `--muzzle-side <px> --gun-sides -1,1`; a vehicle not in Allied blue adds `--native soviets`)
  → `vehicles/<type>/`: color, mask, normal (one layout), shadow (alpha = darkness), color_2 and color_1 (the 2x and 1x
  frames, Lanczos + light sharpening, made once), cameo and cameo_mask, manifest.json (frames [x, y, w, h, ox, oy];
  turret off and zc; muzzle; levels; the sheets' hash). `--check` says whether the sheets match the layers.
- **In the game (src/rhveh.js):** a set of frames per side's colours and frame size (4 = the masters' own pixels; 2 and 1
  from the packer's levels), made once and kept as canvases; the fetched files kept, decoded sheets closed after use;
  other sides' colours through the mask; wrecks charred; the voxel renderer until the sheets are in.

## Materials (`pbr()` and the palette `MATS`)

`pbr()` is a stylised Principled BSDF: base colour × plate variation (a random value per Part piece, the `panel` face
attribute) × mottling (about 1.5 game px) × grit (a distorted noise pushed into irregular patches) × blotching (about 3
game px) × grain (about one HD pixel) × a broad gradient (brighter toward the key's side and the top, world space);
key-facing edge highlights (emission, weighted by facing²); darkened seams only where an edge turns well away; directional
wear (bare-steel chips on exposed upward edges, broken by a noise mask); a fine hammered relief (bump); short (2.2) and
broad (9) ambient occlusion.

| Index | Material | Values (linear RGB, metallic, roughness) |
|---|---|---|
| 0 | Armour: grey-purple silver | 0.385/0.375/0.47, 0.62, 0.42; plate variation 0.12, mottle 0.2, grit 0.16, blotch 0.18, grain 0.12, gradient 0.2, edge 0.48, seams 0.4, wear 0.55, bump 0.26 |
| 1 | Gunmetal (recesses, mechanisms, slats) | 0.07/0.075/0.085, 0.75, 0.45 |
| 2 | Team colour (royal blue; the team-colour mask) | 0.03/0.042/0.52, 0.35, 0.32; wear 0.44 (chips to steel) |
| 3 | Tyres | 0.05/0.05/0.055, 0.3, 0.6 |
| 4 | Track links: heavy dark steel | 0.13/0.12/0.105, 0.75, 0.42 |
| 5 | White | 0.9/0.91/0.93 |
| 6 | Lamps: warm yellow-white glow | emission 1.0/0.82/0.45 × 1.5 |
| 7 | Black: vent wells, holes, ports | 0.008 |
| 8 | Glass: vision blocks | 0.03/0.07/0.09, roughness 0.08 |
| 9 | Bright metal: wheel rims, hubs, antenna | 0.62/0.63/0.66, 0.85, 0.25 |
| 10 | Track grousers | 0.3/0.28/0.25, 0.85, 0.3 |
| 11 | Polished gun steel | 0.82/0.83/0.87, 0.9, 0.24 |
| 12 | Wheel discs: dark heavy steel | 0.105/0.105/0.12, 0.7, 0.45 |

## Modelling rules learned on the Medium Tank

- Silhouette and proportions first: long, low, heavy; armour reaching down over the running gear; team-colour pieces
  as the ends of the hull's own armour, not bolted-on blocks.
- Raised, bevelled plates break up every large flat area; vents are dark wells under thick frames with dark slats low in
  them; wheels are heavy discs (dark interior, lightening holes, bright rim band, bright hub with bolts).
- Faction colour on armour, never on mechanisms; the emblem on a team-colour plate, large enough to read at game size.
- Everything team-coloured uses index 2, so the team-colour mask comes from the material.
- Each faction's vehicles get their own design language (the Soviet Heavy Tank is heavy and angular, not a recoloured
  Medium Tank); the standard fixes the quality, light and camera, not the shapes.

## Twin cannons (worked example: the Soviet Heavy Tank, `htank_hd.py`)

- **Model:** one gun assembly per barrel, each a list of `Part`s; `RH.PARTS['barrel']` is the right-hand gun (world.js
  fires it first: `src.barrel` -1), `RH.PARTS['barrel2']` the left (+1, 0.25 s later). Each gun gets its own empty
  pivot under the turret, so it can slide back alone (`twin_recoil`, `HT_RECOIL=side,units` for checks).
- **Production:** every PARTS key starting `barrel` is a gun layer (`GUNS()` in rh_vehicle.py): each rendered alone with
  the others unseen but casting, with its own shadow, mask and lighting map; `layers.json` lists `guns`.
- **In the game:** rhveh.js `guns(u, pal)` / `vehGuns` gives each gun's frames and side; art.js draws the far gun first
  (by facing), kicks only the gun that fired (`recoil(u, before)`: the second gun on the follow-up shot), and puts the
  flash at `muzzle.side` on the firing side; `vehShotFix` starts each shell at its own barrel's tip and eases it onto the
  simulated path. The simulation (two shots, offsets, damage) is unchanged.
- **Checks:** `verify_layers.py` (both muzzles within 1 game px of their tips), `battle.js` (shots counted per gun).

## Source colours and team colour

- Each vehicle's masters are rendered in its faction's source colour on palette index 2 (Allied royal blue
  0.03/0.042/0.52; Soviet deep red 0.33/0.011/0.009, `HT_RED`), with metallic shading and wear on top.
- The manifest's `native` (pack.py `--native`, default `allies`) names that faction: rhveh.js draws the masters as they are
  for that faction's main colour and builds its build-menu picture from them; every other palette (teammates, the other
  side) is mapped onto the masters' lightness ramp through the team-colour mask (deep 0, dark 0.35, main 0.7, light 1),
  so shading and detail stay. Non-team details on the same index (the gold edge of the Soviet star) are left out of the
  mask (`emblem_team`).
- Check every side with `tools/blender/preview/team_check.py <picture> <mask> <out> --native <faction>`.

## Turret off the middle and vehicle-local materials (worked example: the Allied Light Tank, `ltank_hd.py`)

Approved Revision 2 (owner, 2026-11-30) is the production model; its gameplay integration approved (owner, 2026-11-30;
checkpoint commit `56d79e9`), released to the RA2 build, regression baseline in `tools/blender/reference/ltank/`.
- **Turret well behind the middle:** `RH.rig(..., turret_at=(-9.0, 0, DECK + 0.4))` and `pack.py --turret-off -2.25` (its x
  in game px). The production layers centre the turret on its own pivot, and art.js moves it `turret.off` along the hull's
  facing, so no drawing change is needed for any offset; check with `production_sheet.py <type> turret` (the turret at 8 x 4
  hull and turret facings) and `verify_layers.py`.
- **A turret object scaled in the script** (`turret.scale`): put the gun's pivot in the scaled frame (`gun_at` x the scale)
  and work the muzzle out from it (`--muzzle` = (gun pivot x + barrel length) / 4, lift = gun height in game px - zc).
- **Vehicle-local materials:** a vehicle may replace entries of `RH.MATS` in its own script (the Light Tank: a darker,
  rougher armour and less polished gun steel; the Heavy Tank: Soviet armour and red) or append its own (the Light Tank's
  olive canvas, index 13, and blue optics, 14). Never edit the shared module's palette for one vehicle. Fixed colours that are
  not team colour (the blue optics) stay out of index 2, so the mask leaves them alone (`production_sheet.py <type> team`
  reports any blue left outside the mask).
