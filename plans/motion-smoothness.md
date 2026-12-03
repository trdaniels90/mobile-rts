# Red Horizon: why motion feels less smooth than RA2 (handoff, 2026-12-03)

## Build
- Played build: `main` at `48216dd` (Release 2026.12.03.1, the test build). Dev branch `claude/cross-platform-game-k2d9lb` was
  `a6c787f` (2 commits after it, neither touches drawing). Probe and A/B flags are committed on top of that branch; all off by default.
- RA2 graphics branch (`claude/ra2`): not looked at.

## What the FPS counters measure
- `?gl=stats` / `#glstats` and the diagnostics HUD (diag.js): their own `requestAnimationFrame` loop. They count browser
  callbacks per 0.5 s, not frames the game drew. On a phone in the default 30 fps mode (ui.js `skipFrame`) they show about 60
  while the game draws 30.
- PC test probe (`?pcproto=1`): frames the game drew per 0.5 s.
- All of them are averages over 0.5 s, and none of them knows whether anything on screen moved. The match report and diag
  record frame gaps with over-33/50 ms counts and p99, which is better but still only timing.

## Repro (repeatable)
Bridge map, `startGame(7)`, AI off, 1280x720 CSS px, headless Chromium 158 (Linux, SwiftShader WebGL2), default PC zoom (3),
DPR 1 (also 2), HD off (the default), WebGL on. Virtual clock: the test hands the game perfectly even frames at 60 or 144 Hz.
That removes frame delivery from the picture, so whatever stutter is left comes from how the game presents motion.
- `node tools/sim/motion.js <repo> 60 1 virtual pan,unit,follow,fight '' out.json` then `node tools/sim/motion-stats.js out.json`
- Online: `node tools/sim/motion-online.js <repo> out.json [glide=lin]` (game server in process, real frames)
- Probe in any build: add `?motion` to the address. The rows are in `window.__motion.rows`; `__motion.track(unit)` picks the unit.

Devices tested: only the headless Chromium above. No real monitor, no iPhone and no RA2 capture were available, so I have no
real-hardware timing yet.

## Results (virtual 60 Hz unless noted)
| Case | Ideal step | Drawn | Repeat frames | Drawn-step CV (ideal) |
|---|---|---|---|---|
| 1 Pan WASD, straight/diagonal, start/stop | 14.58 px | 14/15 px | 0% | 0.03 (0) |
| 1 Pan at 144 Hz | 6.08 | 6/7 | 0% | 0.06 |
| 2 One tank, camera still | 1.87 | 0 or 3 px (4.2 diagonal) | **33%** | **0.71** (0.11) |
| 2 One tank at 144 Hz | 0.78 | 0 or 3 | **71%** | 1.56 (0.12) |
| 2 One tank, DPR 2 (grid 5 px) | 3.12 | 0 or 5 | 33% | 0.71, error 2.5 px RMS |
| 3 Group + panning, unit against the ground | 2.15 | 0/3 | 28% | 0.63 (0.09) |
| 3 Same in a 40-unit fight | 2.11 | 0/3 | 29% | 0.65 (0.10) |

Timelines, one tank at 60 Hz, px per frame: drawn `0 3 3 0 0 4.2 0 0 4.2 0 3 3 0 3 3 0 3 0 3 3 0 0 0 3`, ideal `1.4 1.4 1.4 ...`.
At 144 Hz: `3 0 0 0 0 3 0 0 0 3 0 0 3 0 0 0 0 3`.
The sim steps every other frame (`0101...`) and Smooth's interpolation is even (ideal CV about 0.1). Update ms in the fight: median 0.3, p99 9.

Real frames in the container (software WebGL, so not your hardware): gap median 17 ms with p95 50 when panning, and 33 ms
(p95 67) in the fight. These numbers are the container's GPU, not evidence about the game.

Online (case 4): every server battle is a guest copy (net.js `guestStep`). Each unit eases toward the newest 10 Hz snapshot
(`k = 1 - exp(-14 dt)`). Modelled at 60 Hz on a perfect network, a steady drive is drawn at **0.52x to 1.76x its real speed,
pulsing 10 times a second** (speed CV 0.39, 105 ms behind). The live in-container test, guest against a local skirmish in the
same container: speed CV 0.51 against 0.24.

## Cause (what the evidence supports)
1. **Single player: spatial quantisation, not frame timing.** Sprites are placed on whole pixels of the zoom-1 frame
   (art.js `blit`, `frameRound`; gl.js `rnd`). On screen that is a grid of `zoom x DPR / RS` device px: 3 px at the default
   PC zoom, 5 at DPR 2, and 1.5 with HD. The camera is rounded to 1 device px (ui.js draw, the blit offset), so panning is
   smooth. A unit moving under a grid step per frame stays put and then jumps, and higher refresh rates make it worse. RA2
   draws at 1:1, so its grid is 1 px. Counters cannot see this.
2. **Online: the guest's exponential chase** makes speed pulse at 10 Hz, on top of (1).
3. Smaller things: a tank stops dead for one sim step at each path corner and accelerates again (world.js; gameplay, so not
   touched). Phones run at 30 fps by default. Neither is the main cause.

Not supported by the evidence: uneven rAF cadence in the game loop, camera timing or rounding, missing render interpolation
(Smooth works), or sprite facing cadence (32 facings, about every 4 frames while turning).

## A/B patches (flag-gated, presentation only, default unchanged)
- `?motionrs=3` (gl.js): frame 3x the view, so the sprite grid is 1 px. Tank: repeats 33% → **0%**, CV 0.71 → 0.21, error
  1.51 → 0.35 px. Group against the ground: CV 0.63 → 0.19. Sprites stay sharp (same art, nearest). With RS > 1 the ground is
  sampled smoothly, which looks a little different. `?hd=1` (existing, RS 2): repeats 1.3%, CV 0.34.
  **Cost: RS² frame pixels (9x at RS 3).** Untested on a real GPU.
- `?glide=lin` (net.js): linear glide to each snapshot over 120 ms. Model: speed CV 0.39 → 0.02 (perfect network), 0.12 with
  ±30 ms jitter, 28 ms more visual lag (133 ms). Live container: 0.51 → 0.30. Simulation, sync and replays untouched: the copy
  is still overwritten by each snapshot.
- Clip: `unit-motion-ab.mp4` (before on top, `motionrs=3` below, 60 fps, rendered frame by frame on the virtual clock).

## Smallest change to test first
Single player: set the frame scale from the zoom, `RS = round(zoom x DPR)` capped at 3 (gl.js `RS0`). That is native-resolution
drawing, with the existing step-down when the GPU is slow. Online: make `glide=lin` the default.

## Next measurement
On the owner's PC (note the browser, refresh rate and DPR): open the build with `?motion&gl=stats` and run the same pan and
drive, then repeat with `&motionrs=2` and `&motionrs=3`. Record frame gaps and GPU/draw ms, and check by eye whether a tank
driving across the screen looks RA2-smooth. That tells us whether native-resolution sprites fit the GPU budget. On iPhone,
the same with the 60 fps setting on. Online, two phones with and without `glide=lin`.

## Update: units2x prototype (`#motiontest-units2x`)
Frame, ground and light stay at 1x; only units go on a 2x layer that is depth-tested against the 1x ground, cut out by what is
drawn in front of them, lit by the same light buffers and composited at present (details: "Motion smoothness probe" in
`docs/NOTES.md`). Virtual 60 Hz: one tank drawn still on 1.3% of moving frames (1x 33%, 2x frame 1.3%); fight, unit against
ground, 1.0% (1x 29%, 2x 0.7%). Clip: `tank-1x-2x-units2x.mp4`. GPU cost on real hardware still to be measured with the card.
