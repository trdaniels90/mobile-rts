# Red Horizon vehicle art template

The look the owner approved for offline-rendered vehicles (Allied Medium Tank, revision 7, 2026-11-29): premium,
hand-finished, pre-rendered RTS sprites. Code: `tools/blender/rh_vehicle.py` (look `R7`). The Medium Tank
(`tools/blender/mtank.py`) is the worked example. History and measurements: "Offline 3D vehicles: Blender pilot" in
`docs/NOTES.md`.

## Making a new vehicle

1. Set up Blender once per session: `python3 -m venv /tmp/bvenv && /tmp/bvenv/bin/pip install -q bpy pillow`.
2. Copy `mtank.py`'s shape: `from rh_vehicle import *`, then build the model from `Part`s (`box`, `cyl`, `hull`; `finish()`
   adds the bevel) in **design units** (4 a game px: a vehicle `n` game px long is `4n` design units), with the palette
   indices below. Hull along +x, +y its left, z up, the ground at z 0, centred on the unit's position.
3. `RH.rig(hull_objs, turret_objs, gun_objs, turret_at=..., gun_at=...)` (empty lists for parts a vehicle lacks), then
   `RH.run([...extra views...])`.
4. Look at it: `/tmp/bvenv/bin/python -I tools/blender/<vehicle>.py <out> preview` (8 directions, HD sprite resolution),
   `... --hi` (3x, close-ups); the preview tools in `tools/blender/preview/` (README there). Check the canvas with
   `canvas_check.py`.
5. Keep the game's footprint and scale from `data.js`; never change the camera.

## Fixed settings (do not change per vehicle)

| | Setting |
|---|---|
| Camera | The game's: orthographic, the world turned 45°, 33.4° up (voxel.js `VIEW`). 1 Blender unit = 1 game px. The camera looks through the world origin: picture centre = the unit's ground position. `MT_ELEV` exists for diagnosis only. |
| Facing | Game radians (0 east, clockwise on screen) = a rotation of −a about Blender z. Turret and gun turn on their own pivots (`pose(face, tface, recoil, pitch)`). |
| Resolution | R = 4 pixels a game px (the HD sprite); `--hi` R = 12 for close-ups. Rendered at 2x (SS) and brought down. |
| Canvas | 56 × 56 game px (224 px at R 4; `MT_CANVAS`), centred on the unit: the Medium Tank reaches about 25 game px from its centre (the gun's shadow at some facings). Production sheets trim each frame to its contents and store its offset, so the canvas costs no texture memory. Check with `canvas_check.py`. |
| Light (view space, fixed: every facing lit alike) | Key sun (−0.55, 0.25, 0.80), 2.95, 2° soft shadows; fill from the camera's side (0.2, 0.9, 0.45), 0.85, no shadow; rim from behind right (0.6, −0.75, 0.35), 0.95, no shadow; studio dome (dark below, cool light above) 0.27. View transform Standard. Cycles, 96 samples, denoised, filter 1.0. |
| Shadow layer (alpha = darkness) | Cast shadow from the scene's sun (voxel.js `LIGHT`, its height ×2.6: compact) at 0.95; the gun's cast shadow at 0.4 (grounded, not a long stripe); a contact shadow (sun straight down, gun left out, spread 0.3 game px, nudged 0.35/0.2 px toward the cast side, softened 0.12 px) at 1.0; alpha under 12 dropped (the shadow catcher's faint noise). Draw the layer at about 0.8 opacity. |
| Finishing | Lanczos down from 2x; local contrast (unsharp radius 2 HD px, 30%); light sharpen (radius 0.7, 70%, threshold 1); a faint dark rim inside the silhouette only (0.18); colour ×1.12; contrast ×1.16. No pixelation, no outlines round plates, no global heavy sharpening. |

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
