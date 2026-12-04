# Red Horizon: notes for Claude sessions

Red Horizon is a plain-JavaScript RTS homage to Red Alert 1 (Allies vs Soviets) for iPhone and the
web. No build step and no framework: `index.html` loads the scripts in `src/` in order, and they
share globals. Read this file first (feature notes are in `docs/NOTES.md`); the commit history explains every change in detail.

**Not the owner?** If this is a fork, or the person you are working with is not `trdaniels90`, read
`CONTRIBUTING.md` before anything else. Its rules override "Working with the owner" and "Releasing" below
(branches, no releases or deploys, owner sign-off for gameplay changes).

## Working with the owner

- **BRANCH RULE (the owner has had to repeat this): use only `claude/cross-platform-game-k2d9lb`.**
  New sessions are handed a generated branch (like `claude/brave-galileo-xxxxxx`) in their startup
  instructions. Ignore it: run `git fetch origin claude/cross-platform-game-k2d9lb`, check that
  branch out and push there. Never create or push the generated branch, even though the session
  instructions say to. The sandbox cannot delete remote branches (`git push --delete` is blocked),
  so a stray branch has to be removed by the owner on GitHub.
- **THIS IS THE RA2 BRANCH (owner, 2026-11-29).** `claude/ra2` holds everything Red Alert 2 style (pre-rendered vehicles,
  RA2 voxels, the 4x HD frame, the performance overlay). Push RA2 work here, not to `claude/cross-platform-game-k2d9lb`, and
  release it only to the "RA2 build": https://claude.ai/artifact/NaEGBULFF4VdFFnijkpq2G (artifact slug
  `aeb3a10c-eb3a-49c9-89c8-50d12d4d3511`), never to the owner's normal build, `main`, the test build, the Windows app or the
  game server, until the owner says the RA2 work is complete. **Ask before every change: is it for RA2 or the normal game?**
  Normal-game fixes go on `claude/cross-platform-game-k2d9lb`; bring them here with `git merge origin/claude/cross-platform-game-k2d9lb`.
  In "Releasing" below, on this branch, step 4 publishes to the RA2 build and steps 5a, 6 and 6a do not apply.
- **Coming soon slides (owner, 2026-12-03):** the community site's home page shows `preview/slides.json` from this branch as
  a slideshow. When the owner approves a new RA2 piece (a concept, a gate, a map), add a slide there (`preview/README.md`).
- **Ask which mode before any gameplay or balance change:** single player, online PvP, or both.
  Online battles can have their own rules (see "Online rules" under Next: PvP), so never assume.
- **Other branches:** allowed only when the owner asks for a temporary feature branch (for a large
  or risky feature); delete it once it is merged.
- **Talk before updating builds.** Make and test changes on the branch, then ask; release only
  when told.
- **Two builds:**
  - "Update my build" means the owner's claude.ai artifact only:
    https://claude.ai/code/artifact/T9AXy9nVHyWdRJ2c5D8GBt
  - "Update the test build" means the testers' web app, https://trdaniels90.github.io/mobile-rts/,
    which GitHub Pages serves from `main`.
  - "Update both" means both.
- **Each test build release:** give the owner a short changelog they can paste to testers.
- **Previews as MP4,** never GIF: GIFs do not animate on the owner's phone.
- **Their usage is limited.** Keep turns lean, batch work, and do not re-run long tests
  without need.
- **No EA or Westwood assets.** Make originals and credit sources in `CREDITS.md`. A homage
  must not copy melodies, art or text.
- Refer to testers by name only as the data shows it, and use "they" for people.

## Releasing

1. Add an entry at the top of `RELEASES` in `src/version.js`. Versions look like `2026.10.29`,
   then `.1`, `.2`... on the same day. `VERSION` is the first entry. The menu shows its title, and
   What's New carries a NEW badge until it is read.
2. Check every script with `node --check`, and that the baked sprites are current: `node tools/bake-sprites.js <repo> --check`
   (if stale, rebake: `node tools/bake-sprites.js <repo>`, see "Baked sprites" in `docs/NOTES.md`), and the HD sheets: `node tools/bake-sprites.js <repo> --hd --check` (rebake with `--hd` after every ordinary rebake; "HD graphics" in `docs/NOTES.md`), and the baked ground: `node tools/bake-ground.js <repo> --check` and its compressed copy for phones: `node tools/bake-etc.js <repo> --check` (rebake with `node tools/bake-etc.js <repo>` after every ground rebake), and the baked crags: `node tools/bake-cliffs.js <repo> --check` and the HD crags: `node tools/bake-cliffs.js <repo> --hd --check` (rebake with `--hd` after every ordinary crag rebake; "HD ground" in `docs/NOTES.md`), and (once the WebGL renderer is in) the baked
   normal maps: `node tools/bake-normals.js <repo> --check` (rebake with `node tools/bake-normals.js <repo>` after every sprite
   rebake; see "WebGL renderer" in `docs/NOTES.md`).
3. Build the single file: `python3 scripts/build-single-file.py <out.html>`. Load it in headless
   Playwright and start a game to check it runs without errors.
4. **Owner's build:** publish `<out.html>` (and, when they changed, the files in `sprites/` as `sprites/<name>`, in `sprites-hd/` and `normals-hd/` the same way and in `grounds/` as `grounds/<path>` (not the `.etc` files: the artifact cannot serve that type, so there a phone compresses the ground itself), and in `cliffs/` and `cliffs-hd/` as `cliffs/<path>` and `cliffs-hd/<path>`, and in `normals/` as `normals/<name>`, the pre-rendered vehicles' sheets in `vehicles/` as `vehicles/<type>/<name>`, and `textures/ground-detail.webp` as itself) to the artifact URL above with the Artifact tool
   (artifact slug `d3b16e49-e1b0-4114-9609-965e7c8a302b`; `get_artifact` for the base version).
   `publish_files` only reads files inside the repo folder, so build to `.build/index.html`, publish,
   then `rm -rf .build` (it is not gitignored, and the Stop hook complains about untracked files).
4a. **Diagnostics build (owner only; it follows the normal game, owner 2026-11-30, never the RA2 build):** after every
   release of the normal game, also build with `--diag`
   (`python3 scripts/build-single-file.py .build/index.html --diag`) and publish it, with any changed asset files, to the
   private diagnostics artifact https://claude.ai/artifact/RfmVvkZZNSYD2mS5kpZxJr (slug `c7c503b1-13e1-4eb1-b2d1-688bf99a8117`),
   so the owner can measure each update on their phone. Never share it or publish `--diag` anywhere else. Reading its data
   and testing on a phone: `docs/diagnostics.md`.
5. Commit, then push the branch `claude/cross-platform-game-k2d9lb`.
5a. **Game server:** phones only use the server when its version matches theirs (otherwise they play
   phone to phone, and team games are unavailable), so deploy it with every release that goes to
   testers: `flyctl deploy --remote-only --depot=false --ha=false` from the repository root (see
   "Deploying the game server" in `docs/NOTES.md`).
6. **Test build:** check `git merge-base --is-ancestor origin/main HEAD`, then run
   `git push origin HEAD:main`. Poll `https://trdaniels90.github.io/mobile-rts/src/version.js`
   until it shows the new version.
6a. **Windows app:** pushing a new `src/version.js` to `main` runs `.github/workflows/desktop.yml`, which builds
   the installer from `desktop/` (Electron, `electron-updater`) and publishes it as a GitHub Release
   (`RedHorizon-Setup-<ver>.exe`). Installed copies check Releases every 30 minutes and offer a restart. See
   "Windows app" below.
7. **New scripts:** add any new script to `index.html` and to `FILES` in `sw.js`, the offline
   cache. Installed copies notice the new version and offer a restart.

## Pre-rendered vehicles: the locked standard (owner, 2026-11-30)

- **`docs/vehicle-art-template.md` is binding for every vehicle** unless the owner approves a deviation: visual standard,
  technical rendering standard, in-game image quality, PC/mobile philosophy, the four-gate workflow (section 5),
  performance-testing rules, restrictions and open limitations. Read it before any vehicle work.
- **Streamlined workflow (owner, 2026-12-01): full quality, lean reviews.** Gates: 1 concept assessment (no modelling), 2 model,
  3 eight directions, 4 production and integration; stop for the owner's approval after each. Reuse renders, render only what a
  change touches, one gameplay comparison per review, no repeated browser emulation, clay, chassis comparisons or dimension
  audits for minor revisions unless a geometry problem needs them. Never lower the art or production standard to save time.
- **The approved Revision 7 Allied Medium Tank is the master reference** (quality, not geometry), **with the approved
  Soviet Heavy Tank and Allied Light Tank Revision 2 locked beside it** (owner, 2026-11-30: the Soviet and twin-gun
  reference; the rear-offset turret and local-materials reference, integration checkpoint `56d79e9`), **and the Soviet
  Mammoth Tank Revision 2** (owner, 2026-12-01, `a5ae3f4`: twin guns fired together, missile pods), **and the Allied Ranger
Revision 2 armour B** (owner, 2026-12-01, accepted production commit `02d1432`: wheeled, roof machine gun, tracers from the
drawn gun), **and the Allied APC Gate 2 Revision 2** (owner, 2026-12-01, approved production commit `4031023`, sheets
b79ca6e43d00: tracked troop carrier, shielded roof machine gun, the receiver in the mount layer), **and the Soviet Wheeled APC
(`btr`) concept C Scalloped Flanks** (owner, 2026-12-02, approved production commit `e1ddb10`, sheets 8c34b55ec4a9: eight wheels
in open arches, Soviet red, faceted roof mount, gun layer from the mantlet), **and the Allied Ore Truck (`harv`)** (owner,
2026-12-02, approved production commit `23306f1`, sheets c89fd00bfdf5: six wheels, front drum, side conveyor, open hopper; one
hull sheet with the ore as an overlay layer over 30% load; Allied trucks only), **and the Soviet tracked Ore Truck** (owner,
2026-12-03, approved production commit `79a6ec4`, sheets bb683add6ce0: wide tracks with bare curves, spiked cutter drum, open
elevator, flared hopper; the same overlay and 30% switch; its own package `vehicles/harv_sov/`, chosen by faction in rhveh.js `VAR`). Never modify their art;
  after any renderer, rhveh.js, art.js vehicle drawing, gl.js frame/filter, pack.py or rh_vehicle.py change run both
  regression checks (`fidelity.js <run> regress` then `fidelity_check.py . <run> --check`; for the Heavy and Light Tanks
  `VTYPE=htank` / `ltank` / `mammoth` / `ranger` / `apc` / `btr` / `harv` / `harv_sov` and `--type htank` / `ltank` / `mammoth` / `ranger` / `apc` / `btr` / `harv` / `harv_sov`,
  and the loaded Ore Trucks `VTYPE=harv VLOAD=1000` / `VTYPE=harv_sov VLOAD=1000` with `--type harv --load` / `--type harv_sov --load`; references in
  `tools/blender/reference/mtank/`, `htank/`, `ltank/`, `mammoth/`, `ranger/`, `apc/`, `btr/`, `harv/`, `harv_sov/`), and for every vehicle with more than one gun layer `node tools/blender/preview/twin_guns.js`
  (each gun's frame at all 32 facings: standard validation for multi-cannon vehicles, owner 2026-12-01).
- **Outstanding (owner, 2026-12-01):** wrecks read as dark patches in play (the Ranger's wheels and cab are lost; the APC's
  the same): accepted for now, for a future shared destruction and wreck overhaul (never per vehicle). Physical iPhone
  performance and stability are unverified for every pre-rendered vehicle (emulation only so far): include them all, the APC
  and the btr too, in the next physical-iPhone stability test, with a full Ore Truck harvest and unload cycle for both factions
  (owner, 2026-12-02 and 2026-12-03: Allied and Soviet trucks mining, driving loaded, docking and unloading at a Refinery, the
  ore look switching on and off).
- **Deferred to their milestones:** wreck improvements, night lighting refinements, extensive performance optimisation; the
  graphical roadmap in `docs/vehicle-art-template.md` (Limitations): recognisable wrecks, HD fire and explosions, smoke and
  debris, natural craters and ground damage, night light on vehicle optics, environmental lighting and contrast.
- **Graphics philosophy:** HD is the only player-facing quality in the RA2 build (PC and phones; no Options switch; `?hd=0`
  developer rollback only). Full quality first, phone optimisation later from measurements; never fall back to the legacy
  1x sprites automatically. Normal zoom is the benchmark.
- Blender scripts in `tools/blender/` (shared module `rh_vehicle.py`, one model script per vehicle); the game draws them
  with `src/rhveh.js`, the voxel renderer is the fallback (`?veh=voxel`).
- **Converted so far: the Medium Tank, the Soviet Heavy Tank, the Allied Light Tank, the Soviet Mammoth Tank, the Allied
  Ranger, the Allied APC, the Soviet Wheeled APC `btr`, the Allied Ore Truck `harv` and the Soviet tracked Ore Truck (all approved, locked and in the RA2 build; the Mammoth's final commit `a5ae3f4`, model
  `tools/blender/mammoth_hd.py` Revision 2; the Ranger's accepted production commit `02d1432`, model `tools/blender/ranger_hd.py`
  Revision 2 armour B; the APC's approved production commit `4031023`, model `tools/blender/apc_hd.py` Gate 2 Revision 2 with the
  Gate 3 layering fix, development complete 2026-12-01; the btr's approved production commit `e1ddb10`, model `tools/blender/btr_hd.py`,
  development complete 2026-12-02, the voxel btr kept as the fallback; the Ore Truck's approved production commit `23306f1`, model
  `tools/blender/harv_hd.py`, development complete 2026-12-02, its wreck left for the shared wreck pass; the Soviet tracked Ore Truck's
  approved production commit `79a6ec4`, model `tools/blender/harv_sov_hd.py`, development complete 2026-12-03, its wreck in the
  shared wreck pass).** None in progress; not released to the
  RA2 build's artifact until the owner says (owner, 2026-12-01: hold the APC's publication until the RA2 release is asked for; the
  btr and both Ore Trucks likewise).
  Do not start another vehicle until the owner says so; never release unapproved assets; no full benchmarks per
  vehicle (milestones only).

## Rain and water (owner's rules, 2026-11-24)

- **No weather and no day/night cycle on any map** (owner, 2026-11-30): no map has `weather` (rain, falling snow, lightning,
  storms) or a day/night cycle; Village, City, Frost and Berlin are day maps now, and the editor no longer offers either. The one
  night map is Heron Fen (`marsh`: `daynight` with a fixed `clock: 0`), made for a fixed hour from the start; a new night map only
  if the owner designs it that way. Winter maps keep their snowy ground. Details: "No weather, day maps only" in `docs/NOTES.md`.

- **No weather in any battle** (owner, 2026-11-29: "Remove weather from single player too"; online went on 2026-11-28): no rain, snow or storms anywhere (world.js `newWorld` sets `G.weather = null` and `G.clearSky`; `NO_WEATHER` stops `stormLevel`; save.js clears both from an old save). The drawing code stays for a later return (the maps' `weather` went on 2026-11-30); the rules below apply if the owner brings rain back.
- **Rain only where the owner says.** Never add `weather: { kind: 'rain' }` to a map on your own; ask.
- **A map with rain always gets the full rain look:** puddles and rivulets (look.js `lookPuddles`) and runoff from buildings
  (`lookRunoff`). Never gate these per map; a new rain effect goes on every rainy map.
- **Water moves on every map** that has open water (look.js `drawWater`: waves and surf), in both renderers (WebGL and
  `?gl=off`). Exceptions: icy winter water and Heron Fen's still pools. Details: "Rain and water rules" in `docs/NOTES.md`.

## Code map

| File | What it holds |
|---|---|
| `src/data.js` | Unit and building stats, `WARHEADS`, `POWERS`, `DIFFICULTY` (AI behaviour per difficulty), `CATEGORIES` (build queues: structure, infantry, vehicle, heli, jet) |
| `src/world.js` | The simulation: `G` (game state), `update(dt)`, production, combat, aircraft (`updateAir`), fog, powers, win check |
| `src/ai.js` | The computer opponent: build order, army mix, attack waves (planner), scouting |
| `src/ui.js` | Input (touch and mouse), camera, sidebar, menus |
| `src/maps.js` | The `MAPS` list, `mapCardsHtml` and the skirmish map screen (`MapSelect`). `newWorld(..., mapId)` stores `G.mapId`; the online host picks the map in the lobby and sends it with `start`. A new map needs an entry here and a layout in `genMap` |
| `src/art.js`, `src/models.js`, `src/voxel.js` | Drawing |
| `src/audio.js`, `src/music.js`, `src/sfx.js`, `src/voices.js` | Sound. Music is sequenced in the `SONGS` array in `audio.js` |
| `src/manual.js` | The Field Manual and What's New pages |
| `src/debrief.js` | The end-of-mission debrief |
| `src/report.js` | Match reporting to Supabase and the leaderboard |
| `src/profile.js` | Accounts (email plus a 6-digit code), commander names and the service record |
| `src/editor.js` | The map editor (main menu): paint a fixed-layout map, place starts, gems, plateaus, village houses and plots; maps kept on the device (`CustomMaps` in maps.js), skirmish only |
| `src/replay.js` | Replays: recording a battle (whole-map snapshots, gzipped), Save replay (Supabase storage bucket `replays` and table `replays`), the Replays page and playing one back |
| `src/save.js` | Save and continue a skirmish: one slot in IndexedDB, the whole of `G` as a graph (references kept, data.js tables by name), the marks of battle in `G.marks` |
| `src/netcore.js` | The host's snapshot engine (per remote player: only what their side sees), event and decal relays, carrying out remote orders. Used by a hosting phone and by the server |
| `src/net.js` | Online play: the game server first, else room codes over Supabase Realtime and WebRTC; the guest's copy and orders; the online page and lobby |
| `server/` | The dedicated game server (Node, `ws`): `headless.js` loads the game scripts without a browser, `server.js` runs rooms and battles. `Dockerfile` and `fly.toml` at the root deploy it to Fly.io |

- **Sides:** `PLAYER = 0`, `ENEMY = 1` are just the two slots. `G.me` is the side this device
  shows and commands; either side can be "you" (`newWorld(..., me)`, `?side=1` in the address,
  `setViewer(side)`). The announcer (`notify`) speaks only for `G.me`.
- **Map knowledge:** `G.fog[side]` is what each side has uncovered; `G.seen` is `G.fog[G.me]`,
  the one drawn. Both sides only target enemy buildings they know about (`knownTo`,
  `targetable`).

- **Saved games:** a skirmish autosaves when the menu opens (also on phone lock), and every 2
  minutes; Continue on the menu loads it, and a win, loss or quit clears it. There are also three save slots (Saved games
  in the menu), and signed in, every save is kept in the account too (any device): "Saved games" in `docs/NOTES.md`. Anything new kept in
  `G` is saved automatically if it is plain data, a typed array or a reference to an entity or a
  data.js table. Canvases, Maps and functions are not: rebuild them in `SaveGame.load`.

- **Saved games and match reports:** a save remembers its match id and Continue calls
  `Report.resume`, so one game is one `matches` row however often it is saved and continued (play
  time counts once). Saves made before 2026.10.30 have no id and start a new match when continued.

## Soundtrack

None for now: the owner had all music removed on 2026-11-25 (the player code stays for new tracks). Details and how to add a
track: "Soundtrack" in `docs/NOTES.md`.

## Work in progress

- **Unified RA2 build (V12 Phase 1C, 2026-12-02; awaiting the owner's approval):** `claude/ra2-terrain-integration` joins
  `main`, `claude/ra2` (vehicles) and `claude/ra2-models` (Copper Bluffs terrain) at the 30-degree camera. Until approved:
  vehicle work stays on `claude/ra2` and is merged in (never rebased); `claude/ra2` takes this branch only with approval.
  Released gameplay, zoom and unit sizes are kept (switches for V13: `?unitdraw=`, `?infscale=`). Report:
  `docs/v12-phase1c-integration-report.md`; notes: "V12 Phase 1C" and "V13" in `docs/NOTES.md`.
- **Tiberian Sun look and the WebGL renderer** (hills with rules, lighting, storms, heavier structures, craters, WebGL2
  drawing with `?gl=off` for the 2D way) were developed on `claude/ts-look` and `claude/webgl`, and merged into the main
  game on 2026-11-20 (owner: "Merge it to the main build"). Work on them here, on `claude/cross-platform-game-k2d9lb`.
  Notes: "Tiberian Sun look" and "WebGL renderer" in `docs/NOTES.md`, and `plans/webgl-renderer.md`.
- **TS test link** (`ts/` on `main`, https://trdaniels90.github.io/mobile-rts/ts/): the older separate test copy of the look.
  Now that the look is in the main game it is out of date; never touch `ts/` in a normal release, and remove it only when
  the owner says.

## Feature notes (`docs/NOTES.md`)

Detailed notes on every feature (mechanics, constants, measurements, owner's picks) are in `docs/NOTES.md`, one `##` section each. **Before changing a feature, read its section there** (`grep -n '^## ' docs/NOTES.md`, then read that range). Add notes for new work there, not here; keep this file to rules every session needs.
Often needed for releases: "Dedicated server and team battles" (deploying the game server), "The ground in tiles" (baked sprites and ground), "Soundtrack" (music files in the artifact), "Windows app", "Mac app".

## Windows app (`desktop/`)

Electron app built and released by CI from `main` (release step 6a). Details: "Windows app" in `docs/NOTES.md`.

## Supabase

- **Project:** `yorrgemlhoxbxvyvzcwe`. The Supabase MCP tools work in these sessions.
- **Setup files:** `supabase/schema.sql` covers matches and the leaderboard, `supabase/profiles.sql`
  covers profiles, and `supabase/stats.sql` holds the queries behind the owner's stats page.
- **`matches` table:** one row per mission, with debrief numbers in `stats` jsonb and an optional
  `user_id`.
- **Profiles:** each profile is linked to an `auth.users` row.
- **Sign-in email:** codes are sent through a Gmail account over custom SMTP. The Magic Link and
  Confirm signup templates both carry `{{ .Token }}`.
- **Owner's stats page:** a dashboard artifact, https://claude.ai/artifact/M6HpucTzaWMnQvx5g59BH9.
  Its queries live in the artifact's datasets.

## Graphical review checkpoints (owner's rule, 2026-12-01)

ChatGPT reviews the work straight from GitHub. At every graphical development checkpoint:
- Commit and push the work to its development branch.
- Save the full-resolution review images, comparisons, gameplay screenshots and the report in the repository under `reviews/`
  (one folder per checkpoint with a `README.md`; index in `reviews/README.md`). Never leave required images only in the
  scratchpad.
- Use lossless PNG, with each image labelled.
- In comparisons, include the original target (`reviews/references/`) and the previous revision when there is one.
- Tell the owner the branch, the commit SHA and the review folder.
- Also give each checkpoint folder a `review-preview/` subfolder of optimized single comparison images, each under 700 KB, for
  reviewers whose GitHub access cannot fetch large images. Use high-quality JPEG or WebP for opaque screenshots and PNG for
  transparent assets. Keep the full-resolution originals separately in the folder. Cover at least: previous revision against
  this one against the target or concept, both orientations, normal and maximum gameplay zoom, material close-ups, units, and
  seam checks.
- Keep the approval gates, backups and rollback switches. Never merge, release or deploy without the owner's explicit
  approval.
- **HD artwork acceptance screenshots (owner's rule, 2026-12-04):**
  - Hold the rendering resolution: `?fixres=1`, or the test controls' forced modes (gl.js `R.rq`: `?rq=n3` / `f2` / `f1`).
    The frame must never be stepped down (`GLR.rsDown` null).
  - Capture at the device's native resolution (an emulated iPhone 13 at DPR 3: `?rq=n3`).
  - Keep the unscaled, lossless originals. Only `review-preview/` copies may be resized.
  - Label every image with the canvas DPR, the internal frame's size and scale (`GLR.diag().frame`), the vehicle picture level
    (1×, 2×, 4×) and the zoom.
  - Never use pictures from the emergency adaptive mode (`rsDown`, or an automatic step-down of the canvas) for HD artwork
    acceptance. Software WebGL in emulation triggers it within seconds.
  - Tools: `tools/blender/preview/rq_capture.js` and `res_audit_sheets.py`. Details: "Rendering quality modes" in
    `docs/NOTES.md`.

## Testing

`tools/sim/` holds headless test scripts, run as `node tools/sim/<script> <repo path> ...`. Each script is described in
`tools/sim/README.md`: read it to pick the one test that covers a change, rather than running many.
