# iPhone freeze diagnostics (branch `claude/diagnostics`)

Owner's brief, 2026-11-30: diagnose the iPhone freezes before more graphics work, from measurements on real phones, by
controlled A/B tests, without lowering quality blindly or changing gameplay. Nothing here is released to a player build.

## The test build

- **Diagnostics build:** https://claude.ai/artifact/RfmVvkZZNSYD2mS5kpZxJr (artifact slug
  `c7c503b1-13e1-4eb1-b2d1-688bf99a8117`, private to the owner). The normal game (owner, 2026-11-30: it follows the normal game, not the RA2 build; republished
  with every normal release, CLAUDE.md step 4a) plus `src/diag.js`, always on; built
  with `python3 scripts/build-single-file.py .build/index.html --diag` and published with every asset folder (no `.etc`).
- Its database (declared `db`, read and write `admin`: the owner only) receives the telemetry. Match reports to Supabase
  are off in this build (`window.RH_BUILD.diag`), so the stats page stays clean.
- **Owner only.** Players' builds (GitHub Pages, the Windows app, the normal and RA2 artifacts) never turn diagnostics on;
  `?debug=1` is ignored there. A developer's own copy (localhost or a file) takes `?debug=1`. With no artifact database,
  snapshots stay queued on the device; DIAG > Export copies them.

## On the iPhone

1. Open the link above in the Claude app or Safari, signed in. A red **DIAG** button sits top right, a small HUD bottom left.
2. Play normally, with no flags, on whatever freezes it (e.g. a 1 v 1 skirmish, a 3 v AI on Lakeside). Don't close the app
   during a freeze if you can wait about 30 s: the worker records how long the main thread was silent.
3. After a freeze or a crash, **open the link again**. The new session reads the dead session's last moments and uploads a
   verdict: `MAIN THREAD HUNG` (stuck, then killed or closed) or `KILLED WHILE RUNNING` (iOS ended the process, typically
   for memory).
4. A/B runs: DIAG > tick **one** flag > *Apply flags and reload* > the same battle again. *Clear flags* returns to normal.
5. Stress test: DIAG > *Start stress test*. AI against AI, seed 424242, more units every 45 s (10, 20, 40, 60, 80, 100 a
   side). Leave it about 5 minutes. **Copper Bluffs is not in the repository:** it must be a map made in the editor, which
   stays on the device it was made on. On that device: Map editor > open it > Export, copy the text. Then, in this build,
   Map editor > Import, paste, save. Until then the stress test uses A Bridge Too Far, and says so on the HUD.
6. Tell Claude roughly when each test happened. Every session is in the database already.

## PC HUD benchmark (computers; 2026-12-20, Phase 2.9)

On a computer, open the diagnostics build in Chrome or Edge, full screen (F11), with nothing else heavy running. Open DIAG
(the button in the corner) and press **Start PC HUD benchmark**. It runs about 4 minutes on its own: for each faction a staged
late battle (a base, about 160 of your units against 150 fighting), then the camera moving, rapid selection, the largest mixed
selection and full queues, then interface scale 100/125/150%, three restarts and the menu. Do not touch the mouse or keys while
it runs (Cancel stops it). Then press **Copy results** and paste the text where it is wanted. It names the GPU: a line saying
SOFTWARE RENDERING means the numbers are not real hardware performance (headless runs, remote desktops, a disabled GPU).
It is for computers only (like the frame benchmark beside it on the panel); do not run it on a phone; the phone game is not changed by it.

### Extended mode (Phase 2.10; diag.js `DiagHudX`)

DIAG > **Start extended benchmark** (about 26 minutes; the quick benchmark above is unchanged). Press F11 first: the run reloads
the page, and the browser's F11 full screen survives a reload where the page's own full screen does not. It works in four loads,
its state kept in sessionStorage `rh-hudx` between them:

1. **This page:** the environment. GPU from WebGL (`WEBGL_debug_renderer_info`, unmasked renderer and vendor) and WebGPU (adapter
   info, fallback adapter), browser and version (`userAgentData` where given), screen, window, `devicePixelRatio` (= the Windows
   scale times browser zoom), physical pixels, full screen or not, cores, `deviceMemory`, the in-game interface scale (setting and
   factor `--hk`), the display refresh estimated from 2 s of `requestAnimationFrame` (the browser paces frames to the display, so
   this is the frame-rate limit; the game adds none on a computer unless the 30 FPS flag is on), cross-origin isolation.
   **SOFTWARE** is named (SwiftShader, llvmpipe, Microsoft Basic Render Driver, a WebGPU fallback adapter) in the report's first line.
2. **Cold load** (HUD 4): Cache Storage cleared and every same-origin asset address made unique (`?rhcold=<nonce>` added to
   pictures, `fetch` and XHR by diag.js before the game's scripts run), so the HTTP cache cannot answer. The OS file cache and the
   GPU's shader cache may still be warm (restart Windows for a truly cold start). Page, DOM ready, menu ready, the first battle's
   load (Allies, fixed seed), its portraits' decode, requests from the network or a cache (Resource Timing).
3. **Warm load, HUD 4** (`?hud=r4`): the same load numbers, then the scene set.
4. **Warm load, HUD 3** (`?hud=r3`): the same, the same scene set and seeds. Then a reload to the starting address and the report.

The scene set, for each faction: a staged late battle (own base, 200 units and 16 aircraft against 200), then 30 s windows of
the battle, the camera panning across the whole map, rapid selection (a new selection every 100-250 ms, now and then a structure:
structures are selected on their own in this game), the largest mixed selection (infantry, vehicles, aircraft) and full production
queues (every unit queued five deep, the structure queues filled, each of the four tabs shown in turn). Then six restarts switching
faction (load time, heap floor, portraits held) and the menu. Per window: average FPS, 1% low, p50/p95/p99/max frame time, frames
over 33 and 50 ms, stalls over 100 ms, heap. Memory: `performance.memory` (Chrome, Edge) and, when the page is cross-origin
isolated (the package's servers send COOP `same-origin` and COEP `credentialless`), `measureUserAgentSpecificMemory`; n/a otherwise.

**Latency, two kinds, never mixed:** *estimated next-frame latency* is the scripted selection change to the second animation frame
after it (the sidebar redrawn, the frame committed; not when it reached the screen), with the sidebar's own script time.
*Measured presentation latency* only comes from real input: **Click test (20 s)** starts a battle and records the browser's Event
Timing (`PerformanceEventTiming.duration`: input to the next paint, 8 ms steps, only interactions of 16 ms or more are reported;
our own listener counts all of them). Any real input during the benchmark is reported the same way.

Results: shown on screen at the end, **Copy report** (plain text, HUD 4 and HUD 3 side by side per scene), **Download JSON** (all
of it) and **Download CSV** (one row per HUD and scene, with the GPU, browser, screen, window, DPR, refresh and scale on each row).
The last result stays in localStorage `rh-hudx-last` and in the DIAG panel. `?diagquick=1` (tests only) makes every window 2 s
and says TEST RUN in the report.

### Per-phase profiler (Phase 2.13; `?diagprof=1`)

Add `?diagprof=1` to the address (or DIAG > Turn profiler on) and run either benchmark: every scene also gets a per-phase profile
(simulation, pathfinding and AI, fog, ground, units by class and faction, structures, effects, water, sidebar, radar, style and
layout, WebGL draw calls and uploads, GPU timer, pacing, long frames, internal resolution and HUD scale). Off, nothing changes.
Details: "Per-phase profiler" in `docs/NOTES.md`.

## Windows diagnostics package (private, owner only; Phase 2.10)

`tools/windows-diag/make-package.sh <repo> <outdir>` makes a folder for the owner's own Windows PC, with no deployment and no
install: `game/` (the `--diag` single file and every asset folder a computer loads: portraits, sprites, sprites-hd, sprites-rm,
normals, normals-hd, normals-rm, grounds and grounds-hd without the phones' `.etc` files (a computer takes the `.webp` pictures:
art.js `GROUND_ROOMY`, gl.js `RES_RGBA`), cliffs, cliffs-hd, textures, tpack, pics, maps, fonts, icons, hud, images),
`launcher/serve.ps1` (a web server in Windows PowerShell 5.1 or 7: .NET `HttpListener` on `http://localhost:<free port>/`, this PC
only and no admin rights, eight workers, MIME types including .webp .json .js .wasm .woff2, no folder listings, `..`,
backslashes, drive letters and hidden files refused and the resolved path checked to be inside `game/`, `Last-Modified`/304,
`no-cache` for the page and an hour for assets, COOP/COEP for memory measurement), `launcher/serve.py` (the same with Python, the
fallback), `Start Red Horizon Diagnostics.bat` (runs serve.ps1 with `-ExecutionPolicy Bypass`, which opens the default browser;
falls back to `py -3`/`python`) and `README.txt` (plain steps for the owner: start, Windows resolution and scale, quick and
extended benchmarks, the click test, copy and download, software rendering does not count). Never publish it or put it online.

`node tools/windows-diag/test-package.js <url> <outdir>` checks a package served on Linux (serve.ps1 under `pwsh`, or serve.py):
the extended benchmark run headless with `?diagquick=1` through all its reloads, every request answered (no 404), both HUDs'
scenes, the cold load missing the cache, JSON and CSV downloaded, the click test with trusted mouse input. Headless runs are
SwiftShader: their numbers mean nothing.

## Isolation flags (DIAG panel; one at a time)

| Flag | What it changes | Kind |
|---|---|---|
| No vegetation | Trees and the woods past the map edge not drawn (they still block movement) | drawing |
| No shadows | Cast shadows of units and structures (`blit`) and tree shadows off | drawing |
| No particles | Effects, smoke, fire, debris not drawn (the simulation still runs them) | drawing |
| 30 FPS cap / 60 FPS | 30 everywhere (menus and loading too) / phones draw every frame | drawing |
| DPR cap 1 / 1.5 | The screen canvas at 1 or 1.5 px per CSS px (the HD frame inside is not changed by this) | resolution |
| Frame 2x | `?hdk=2`: the HD frame at 2 px a game px, never 4 (lower render resolution) | resolution |
| Fixed 4x frame | `?frs=fixed`: the 4x frame from before 927fc0e (heavier; a check) | resolution |
| 1x ground | `?hdground=0`: ground textures at 1x; this brings back the baked ground and the compressed GPU ground | assets |
| Legacy assets | `?hd=0`: 1x sprites, 1x frame, 1x ground: the pre-RA2 asset set | assets |
| Voxel vehicles | `?veh=voxel`: no pre-rendered vehicle sheets | assets |
| No resident ground | `?gl=noresident`: the whole-ground compressed texture off | assets |
| No WebGL | `?gl=off`: the 2D canvas way (HD off with it) | assets |
| TS look off | `?look=off`: lighting, hills, water, smoke of the Tiberian Sun look | assets |
| No audio | No AudioContext is made at all | sound |
| No AI | Computer sides do not think or send waves. Test only | simulation |
| No pathfinding | Routes are straight lines (`findPath` skipped). Test only: units hit walls | simulation |

The address-switch flags are written into `location.search` before the game reads it (a claude.ai artifact passes no query
string and only a plain `#name`, so the panel is the only way to set them there).

## What is recorded

One **session** a page load (`sessions/<sid>`): build (version, commit, branch, built), device (user agent, screen,
viewport, DPR, cores, `deviceMemory` where given, GPU renderer and limits, storage estimate, standalone or framed), flags,
settings, the battles (map, seed, sides, mode, difficulty) and the previous session's verdict.

A **snapshot** every 10 s (`snaps/<sid>-<seq>`), and at once on a stall over 2 s, a context loss or the page hiding:
- frames: fps, mean, p95, worst, counts over 33/50/100/250/1000 ms; the game's own update, draw and other ms
- **stalls** (frame gaps over 250 ms): length, game time, phase (load, play, pause), the frame's own ms, and **whether the
  main thread's timers kept running** (`mainThread`: BLOCKED, or FREE meaning frames were held back by the GPU/compositor)
- worker stalls: how long the main thread was silent, seen from the worker
- simulation per step: grid, units, collision (`separate`), projectiles, pathfinding (and routes asked), production, AI and
  timers, effects, the rest; worst step
- game: units by kind, structures, projectiles, effects (top kinds), smokes, trees, path queue, ground tiles
- drawing: drawParts, WebGL draw calls and quads, frame size, render targets, resident ground, the ground's tile canvases
  (`render.ground`), WebGL picture textures and atlases (`render.glCache`), sprite cache size, pre-rendered vehicles' memory
- memory, **measured** only if the browser exposes it (`performance.memory`: Chrome; Safari does not, and it says so).
  Everything else is **estimated** from hooks: live canvases (width x height x 4, until garbage-collected), images,
  ImageBitmaps, WebGL textures, renderbuffers and buffers as requested, audio buffers; uploads a second; GPU syncs
  (`readPixels`, `finish`, `clientWaitSync`) with their time; `getContext` returning null (canvas memory limit)
- audio: contexts, sources made and playing, decoded buffers
- errors (window, promise, resource, the game's guarded `Report.oops`), context lost and restored, visibility, pagehide,
  pageshow, focus, resize, the game's black-box crumbs and stress-test stages

A **postmortem** (`postmortems/<sid>`) when the next launch finds the last session died: the worker's IndexedDB record and
the main thread's last alive mark (`rh-diag-alive`, written every second).

## Glitch report (DIAG > Report glitch, 2026-12-01)

For something drawn wrong (owner, 2026-12-01: a garrisoned house in Berlin turned into a black slab, then vanished, around 13
minutes into a 3 v 3, soon after the phone's atlas emptied a page). Keep it on screen and tap. gl.js `R.capture` waits for the
next whole frame and returns: the frame as drawn (JPEG, read back after `present`), every picture atlas page (the rows in
use, over a grey check so empty and black differ), `R.atlLog` (every page emptied: frame, game time, page, how full), and a
check of every picture that frame drew from an atlas: its copy there against the picture itself (alpha at 36 points; over
20% wrong is a mismatch) plus the houses in view (art.js `housePics`). Uploaded as `glitches/<sid>-<n>` (with the last
snapshot's frames and game counts) and the pictures in 200 KB pieces as `glitchimg/<id>-<frame|page0|page1>-<i>` (data URL
pieces in order). Each page emptied is also an `atlas-evict` event in the snapshots. Without a connection the report (not the
pictures) waits in the queue. Tested: a clean frame, 116 pictures, 0 wrong; one house's atlas copy blanked (`?gl=test`,
`GLR.testScribble`): named, 29 of 36 points wrong. The capture costs about 0.1 s once.
- **Made light (2026-12-02):** the first version held some 80 MB at once (both pages read whole, display copies, page-size
  canvases for the JPEGs) and got the owner's iPhone killed in a 3 v 3. Now: the frame halved when over 800 px, each page read
  64 rows at a time into one 0.5 MB buffer and sent as a quarter-size preview (`scale`), each picture checked by reading its
  own rectangle. Headless: 0.28 s, 67 checked, 0 wrong; 5 copies blanked, 4 named (the fifth not on screen).

## Retrieving (for Claude)

Artifact database tools with slug `c7c503b1-13e1-4eb1-b2d1-688bf99a8117`: `db_list` `glitches` for reports (pictures: `db_query` `glitchimg` where `id == <id>`, join `data` by `name` and `i`);
`db_list` `sessions`; `db_query` `snaps` where `sid == <sid>` ordered by `seq`; `db_list` `postmortems`.
The older match reports are in Supabase `matches` (`stats.frames.fz` freeze rows, `stats.crash` black boxes).

## Evidence so far (2026-11-30, before any phone run of this build)

From Supabase `matches`, phones 402-440 CSS px wide at DPR 3 (iPhone Pro / Pro Max), last 12 days:
- **The long freezes are not game code.** Freeze rows show gaps of 4.6-28.6 s while the frame's own work was ~10 ms
  (2026.11.30 skirmish `92bcc06e`: a 27.3 s gap at t=0 with draw 10 ms, update 0). One exception: `cfd48361` (3 v AI) had
  a 1.7 s frame spent painting the ground (`gnd` 1656 ms) and a 170 ms frame of crags. So the time goes elsewhere: a
  blocked main thread (GPU sync, image decode, GC, memory pressure) or frames held back by the GPU/compositor. The new
  `mainThread` field decides between these.
- **Most deaths come at the start of a battle.** 2026.11.29.x co-op: about 10 pages died 5-15 s into the battle, after
  loading took 17-42 s and the card gave up (`load.full`). The normal build there compressed the ground on the phone
  (`gl resident 11307 ms`). Long games (25-30 min, 140-250 entities) also ended open, but those may be the app closed.
- A "crash" in `matches` means the page was found open at the next launch. It cannot tell a kill from the app being
  swiped away; the worker verdict now can.

From a headless emulated iPhone (SwiftShader, so times mean little, but sizes are what the code asks for), RA2 build,
1 v 1 start: canvases ~200 MB live (2,500, mostly 512 px ground tiles: HD ground keeps up to 196), GPU textures ~178 MB,
ImageBitmaps ~85 MB (17,000 sprite pictures), render targets ~21 MB: about **470 MB** estimated before a shot is fired.
With `1x ground`: canvases 36 MB, textures 59 MB.

## Root-cause candidates (ranked; each with the flag or metric that settles it)

1. **Memory from HD ground on phones** (art.js:30 turns it on; GK=2 turns off the baked and compressed ground, art.js:2077,
   gl.js:546): up to 196 kept 1 MB tile canvases plus their GPU copies (35 tiles x 2 layers). Test: `1x ground`. Metrics:
   `render.ground.tileMB`, `mem.estimated.canvas.MB`, postmortem `KILLED WHILE RUNNING`.
2. **Baked HD crag sheets** kept as whole 2048 px ImageBitmaps and uploaded whole as 16.8 MB textures, re-uploaded after
   10 s unused (look.js:518, gl.js:783/794). Snowbound 150 MB decoded. Metrics: `gpu.uploadMBps`, `glCache.texOfBiggestMP`
   around stalls; compare Snowbound against A Bridge Too Far.
3. **Sprite sheets cut into ImageBitmaps never trimmed** (art.js:353, ui.js:651): ~17k bitmaps in a 1 v 1, ~42k in a 3 v 3.
   Metric: `bitmaps.MB`; compare 1 v 1 with 3 v 3 on one map.
4. **Old and new battle overlapping at a battle's start** (previous G held by gl.js S, lookfx, caches until the first new
   frame; a battle already made behind the menu). Metric: estimated MB across the `battle` event.
5. **Synchronous GPU readbacks during loading:** gl.js `sync()` probe (readPixels each frame while loading and 5 s after,
   added to locate the freezes) and `resFold` (resident ground). 216 calls in the first 30 s headless. Metric:
   `gpu.readPixels`, `readPixelsMs` near start stalls.
6. **Ground tiles re-uploaded whole for every mark** (art.js:1865, gl.js:272) and the bits atlas uploaded every frame
   (gl.js:1179). Metric: `gpu.uploadMBps` in big fights.
7. Render targets realloc on zoom/RS flips (gl.js:1271/1287/1474), 32-45 MB each set. Metric: `rbMB`, `render.gl.frame`.
8. Lower: autosave serialising G every 2 min, pathfinding (bounded: 8 a step, 6 ms), audio (one context).

## Bisect points (commits), if the flags do not settle it

c6df5b4 vs f2fcc7f (normal build, lobby fix); 4e59dab vs b6c06c4 (RA2 vehicles in); afcab77 vs parent (4x frame); 132a541
vs afcab77 (HD forced and HD ground on phones); 927fc0e vs parent (adaptive frame); 67b2d00 vs parent (compressed ground).
Most are reproduced without a checkout by the flags above (`hdground0`, `hd0`, `hdk2`, `frsfixed`, `vehvoxel`).

## HD sprites in a 3 v 3 on the owner's iPhone (2026-12-02, session 4c1d4fb1)

Watch AI vs AI, Lakes, 3 v 3, HD on, HD ground off, the build before `SpriteSheets.setHd`. The main thread was BLOCKED for
17.5, 26, 4.8, 21 and 29 s in the first two minutes, one stall per HD colour sheet decoded and cut (`sheetsPending` 6 -> 2,
`bitmaps.MB` 32 -> 207, the game's own frame work about 5 ms); game time reached 5 s. The HD-off run (921d1565) held every
picture in 103 MB and ran 24 game minutes until Report glitch (then 80 MB at once) got it killed. So on an iPhone a team
battle with HD sprites is not playable: the standard-sprites switch for phones is the fix ("after" published the same day).
