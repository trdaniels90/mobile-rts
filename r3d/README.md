# Red Horizon 3D prototype (Generals-inspired)

Private prototype on branch `claude/red-horizon-3d-prototype-2x1yjx` (draft PR, never merged or released). Base: `main` at
`4d9b12a` (release 2026.12.04.1). Separate from the RA2 work (`claude/ra2`, PR #19) and from the release branch.

## What it is

The current game with its battlefield drawn in real-time 3D (Three.js r187, vendored in `r3d/vendor/three.min.js`, MIT).
Everything else is the game's own code, unchanged: the simulation (`src/world.js`), the computer opponent (`src/ai.js`),
pathfinding, production, the sidebar, keyboard (WASD) and touch input, saves and replays. One map: **Copper Bluffs**.

| File | What it holds |
|---|---|
| `r3d/boot.js` | The switch (`R3D_ON`: on unless `?r3d=off` or no WebGL2), the camera pitch for ui.js's view plane, the map list |
| `r3d/r3d.js` | The renderer: terrain, water, bridge, scenery, units and structures, effects, camera, picking, overlay |
| `r3d/vox.js` | The game's voxel models (`src/models.js`) as triangle meshes (culled faces, voxel AO, greedy merging) |
| `r3d/tools/stage.js` | The staged bridge battle: screenshots and MP4 at true speed (Playwright fake clock, paused) |
| `r3d/tools/check.js` | Agreement checks: taps land in the cell drawn under them, deck and ford heights, picking, `?r3d=off` |
| `r3d/tools/loop.js` | A whole skirmish through the menus, the computer on both sides, to the debrief; draw calls and triangles |
| `r3d/test-vox.js` | Triangle counts of the models as meshes (Node) |
| `tools/make-copper-map.py` | Copper Bluffs' layout (rows for `src/maps.js`) |

### Hooks in the game's code (all marked `R3D`)

- `src/ui.js`: `draw()` hands the frame to `R3D.draw`; `s2w` (screen to ground) raycasts the 3D ground; `unitSpot`,
  `bldBox` and `pick` use the 3D view's screen positions (taps, drag boxes); the loading card waits for the 3D scene;
  2D sprite warming is skipped; the default map is Copper Bluffs.
- `src/world.js` `makeHeights`: a map may give designed heights (`relief`) instead of the noise hills.
- `src/maps.js`: the `copper` entry. `index.html`, `sw.js`: the new scripts.

## Copper Bluffs

80 x 80 cells, 1 v 1, mirrored west/east. Each base on a bluff (flat high ground, 30 px, the game's top height), rock rims
on the river side broken by two ramps. A river runs down the middle in a low valley: **one bridge in the middle**, and a
**ford in the south** through the lowest ground (the second ground route). Ore: a home field on each bluff, a contested
field by the ford on each bank, one in the north valley. The existing skirmish AI plays it (headless 1 v 1: first fights
by minute 8). `node tools/sim/map-check.js <repo> copper`: OK.

## Heights, the bridge and clicks agree with the battle

- The battle's heights (`hgtAt`, 0..30 px) are shown 2x taller (`VS`). Units, structures, effects and the ground all use
  the same function, so they agree.
- Only the 3D ground has the river's channel (its bed 24 px under the banks), the ford's dip (6 px) and the crags
  standing up. These are cut only inside water, ford and cliff cells (a distance field from the cell edges), so no cell a
  unit can stand on is lowered except the ford, where units wade.
- Bridge cells: units stand on the deck (`DECK`), and the deck mesh covers exactly the bridge cells' run
  (`G.bridges`, built by world.js from those cells). The ground under it is the river's channel.
- Craters (world.js `digCrater`, `fillCraters`) change `hgtAt` mid-battle: the 3D ground's mesh is refreshed there
  (r3d.js `groundDug`, told through `lookDug`), so it keeps matching `groundY`/`unitY`/`pickY`.
- A tap raycasts with the camera as last drawn (its height easing is stepped only by drawing), against `pickY`: the deck on bridge cells, the water's surface on water, else the ground; the cell it
  lands in is the battle's cell (`cellOfPos`). Unit and structure picking compare screen positions of the 3D models.

## Testing privately

    git fetch origin claude/red-horizon-3d-prototype-2x1yjx && git checkout claude/red-horizon-3d-prototype-2x1yjx
    python3 -m http.server 8765 --bind 127.0.0.1
    # open http://127.0.0.1:8765/   (Skirmish -> Start; ?r3dstats shows frame time, draw calls, triangles)
    # ?r3d=off: the 2D game as on main;  ?r3dq=low / ?r3dq=high: force the phone / desktop quality
    node r3d/tools/stage.js out desktop 14 video    # the staged bridge fight, MP4 + shots
    node r3d/tools/stage.js out phone 14 video      # the same, iPhone 13 emulation (emulation, not a device)

A copy served from localhost reports nothing to the stats (src/report.js). No artifact, Pages or server deploy.

## Holding 30 fps

Phones (coarse pointer) start lighter: render scale 0.8, 1024 shadow map, 1400 particles, structures at half voxel
detail. On every device a governor (`govern` in r3d.js) measures the frame rate over 2 s windows: under 28 fps it steps
down the render scale (to 0.6), then the shadow map (to 512), then the particle budget (to 600); over 52 fps for 10 s it
steps the scale back up. `?r3dstats` shows the level (`q-N`); `?r3dq=low|high` pins the quality and turns it off.
Structures cast shadows from a half-detail copy (layer 1, seen only by the sun's shadow camera), and the shroud draws
only the quads that still cover something.

## Prototype limitations

- No iPhone in this environment: the 30 fps target on iPhone Safari is **unverified**. Frame timing here is SwiftShader
  (software WebGL); it shows relative cost (draw calls, triangles), not device speed.
- Online play, the map editor and other maps are not part of the prototype (the menus still show online and replays;
  the 3D view is single player on Copper Bluffs).
- Shroud only (as the game: no fog of war re-darkening). Infantry use the game's voxel poses (stand, walk, aim, prone).
- Aircraft fly at their battle altitude, without rotor or roll animation.
