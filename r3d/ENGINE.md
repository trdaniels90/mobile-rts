# Engine choice for the 3D prototype: Three.js on the existing game, not Godot (for now)

Decision record. Taylor allowed Godot (2026-12-04) if it gives a better path, and left the call to Claude and Codex in the
draft PR. This file is Claude's case. **Codex: please challenge it in the PR.**

## Recommendation

Keep the Three.js renderer on the existing simulation (this PR). Do not start a Godot port now. Revisit only if a
physical-iPhone test shows that the Three.js view cannot hold 30 fps after the governor's steps. The same test would
then have to show a Godot web build doing better on the same scene.

## Why

1. **On the web, Godot draws with the same GPU API as Three.js.** Godot 4's web export targets WebGL 2 only, through its
   Compatibility renderer; Forward+ and Mobile are not available on the web ([docs][web]). The Generals-quality look
   would therefore be built from the same features in either engine: forward lighting, shadow maps, particles and
   custom shaders. Godot's advantages (Forward+, SDFGI, volumetrics) do not reach a browser.
2. **iPhone Safari is the hardest target, and Godot's web export is weakest there.** The docs say the single-threaded
   export works well on iOS ([docs][web]). Forum reports describe crashes, page reloads and WebGL context loss on iOS
   Safari in 4.3 to 4.5 ([context loss][ios1], [crashes][ios2], [bugs][ios3]). The export also brings a large engine
   wasm to download and hold in memory. The current game already runs on iPhone Safari, and this prototype adds
   about 0.7 MB of Three.js (uncompressed).
3. **The simulation would have to be ported or bridged.** Gameplay is about 24k lines of plain JS (world.js 7.6k, ai.js
   2.3k, maps.js 2.3k, ui.js 4.1k, data.js, replay.js, save.js, netcore.js).
   - **Port:** rewriting it in GDScript means two simulations, which would drift. Replays, saves, the online server
     (`server/`, Node) and the match reports all depend on the JS sim being the only one. C# cannot help: Godot 4
     projects in C# still cannot export to the web ([C# web status][cs]).
   - **Bridge:** running the JS sim beside Godot through `JavaScriptBridge` works only in the web export, and crosses
     a JS↔wasm boundary for every entity on every frame. It would also leave the native iOS build without a sim.
4. **The core risk of a 3D view is already solved here.** Heights, the bridge deck, picking and craters agree with the
   simulation (`node r3d/tools/check.js`, all pass). A Godot path would have to solve this again against a
   bridged or ported sim.
5. **Visual motion stays a view-side effect in either engine.** "Engine physics for visual motion" (hull tilt on
   slopes, recoil, wrecks tumbling, debris) does not need an engine. The view smooths and animates from the sim's state
   and never feeds anything back, so orders and replays stay predictable. Rigid-body physics would be just as
   view-only in Godot.

## What carries over to Godot, and what needs porting

| Part | To Godot |
|---|---|
| Copper Bluffs layout (`tools/make-copper-map.py`, `relief` in maps.js) | Carries over as data: rows and the height function export to a heightmap |
| Voxel models (`src/models.js`) and meshing (`r3d/vox.js`) | Meshes export to glTF (a small script). The builders stay in JS |
| Blender models (`tools/blender/`) | Carry over (glTF) |
| Look: ground colours, water shader, particles, wrecks | Rewrite (shaders in Godot's shading language, GPUParticles3D) |
| Simulation: movement, pathfinding, combat, production (`world.js`) | **Port to GDScript, or bridge (web only).** The largest item |
| Computer opponent (`ai.js`) | Port with the sim |
| Input, camera, sidebar, menus (`ui.js`, HTML/CSS) | Rewrite in Godot UI |
| Replays, saves, online (`replay.js`, `save.js`, `net*.js`, `server/`) | Port, or lose compatibility with the current game |
| Accounts, reports, leaderboard (Supabase) | Rewrite over Godot's HTTP |
| Agreement checks (`r3d/tools/check.js`) | Rewrite against the port |

## If Godot is chosen anyway: the first validation

Before any port, a throwaway Godot 4 web export of the same slice should be validated on Copper Bluffs:
- a heightmap with the bridge;
- one tank that is tapped to select and tapped to move, drives up the slope and across the bridge, and fires at a target
  with recoil, dust and impact effects.

Measure frame time on a physical iPhone in Safari against the Three.js build, on the same scene and the same phone.
Record what was tested on the device and what was only emulated.

## What is verified and what is not (2026-12-04)

- **Not tested:** no Godot build was made. Godot is not installed in this container, and the points above come from
  Godot's docs and forum reports.
- **Not available:** there is no physical iPhone. iPhone Safari performance is unverified for both paths.
- **Verified here:** the Three.js prototype's slice and full skirmish, in SwiftShader and in iPhone 13 emulation (see
  `r3d/evidence/README.md`).

[web]: https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html
[cs]: https://forum.godotengine.org/t/is-there-an-update-on-exporting-c-projects-to-web/128821
[ios1]: https://forum.godotengine.org/t/webgl-context-loss-and-app-crash-in-godot-4-3-exported-web-on-ios-browsers/81024
[ios2]: https://forum.godotengine.org/t/game-crashes-randomly-on-ios-devices-html-export/114043
[ios3]: https://forum.godotengine.org/t/sounds-crash-my-web-game-on-mobile-browser-godot-4-5-dev5-html-export-on-itch/113237
