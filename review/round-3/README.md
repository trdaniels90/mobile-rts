# Red Horizon: Combat Controls and Battlefield Detail, Round 3 review package

Round 3 is a stabilisation round: correctness, refinement and readiness for a private PC test. No new feature was added.
Start with `CHECKPOINT.txt` (commits, hashes), then `ROUND-3-CHANGES.md` (the findings matrix).

**State:** branch `claude/aftermath-smart-attack`, local commits only. Nothing merged, nothing pushed since `267aa5cc`
(the repository is public, so pushing needs Taylor's word), nothing deployed, nothing released, no artifact or build
updated. The public Windows app, the web build and the game server are unchanged.

## What is in the package

| Path | What |
|---|---|
| `CHECKPOINT.txt` | Baselines, this candidate's commit, commits of the round, how to reproduce, SHA-256 of changed sources |
| `ROUND-3-CHANGES.md` | Findings-resolution matrix, the provisional directions table, future-content notes |
| `AUDIT.md` | Control states and automatic systems as they are now (Round 3 section first, earlier audits after) |
| `PERFORMANCE.md` | Three-way benchmark (baseline `1e4e48c`, upstream `a82a1384`, this candidate), Smart Area Attack timing |
| `PRIVATE-PC-BUILD.md` | The private Windows test app: what it is, how to install and start it, the diagnostics readout |
| `TAYLOR-CHECKLIST.md` | Taylor's play checklist |
| `PROMPT-for-reviewer.md` | The prompt for the independent reviewer |
| `diffs/` | From Round 2 (`290df72a`) and from upstream (`a82a1384`) |
| `source/` | Every changed source file in full, and `src/data.js` (unit and weapon definitions) |
| `tests/` | The test scripts; `results/` their raw output from this candidate; `results/regressions/` the three-checkout comparisons; `results/defects/` the new tests run against the Round 2 code |
| `screenshots/` | The game at its normal PC zoom (1366 x 768) |
| `performance/` | Raw benchmark JSON |

## The visibility model (section 3 of the brief)

Red Horizon does not have classic shroud plus dynamic fog. It has **shroud only**:

- `G.fog[side]` holds, per cell, whether that side has uncovered it. Uncovered ground **never closes again**. Allies
  share one array, so an ally's sight is your sight.
- On uncovered ground everything is drawn, is sent to an online guest and may be targeted, whether or not a unit of
  yours is near. An enemy that walks across ground you uncovered ten minutes ago is visible. This is the game's existing
  rule (upstream), not something this work introduced, and it was not changed.
- Three things are hidden even on uncovered ground until `exposed`: camouflaged structures, submerged submarines, and a
  convoy under a Convoy Screen. Camouflage is exposed by an enemy ground unit within 3 cells, or by firing or being hit,
  for 4 s. The crew inside a crewed post is never shown.

`sideSees(side, e)` in `src/world.js` is that rule in one function. The same function decides what a guest may target
(`fairTarget`), what Smart Area Attack may consider for any player, host or guest or single player (`saaEligible`), and
what the host puts in a snapshot. So Smart Area Attack cannot know more than the screen shows, and host and guest are
under one rule. Consequence worth stating: because there is no dynamic fog, "seen and then went out of sight" only
exists for the three hidden kinds; a target that walks into never-uncovered ground is dropped from an engagement at the
next quarter-second pass. `tests/fog-fairness.js` exercises ten cases.

## What was verified, and how

All of it on this candidate's final code, in this cloud container (Node 22, headless Chromium with software WebGL).

- Headless simulation tests (the game's own code loaded by `server/headless.js`): command contracts, Stop, contextual
  control, roles and rally, Smart Area Attack timing, the crash regression, visibility, aftermath aging and trimming and
  surfaces, plus Round 2's manual-priority, smart-attack, stances, future-units, aftermath-budget, save-round2, server.
- Browser tests (the real page, real mouse and key events): cosmetic isolation, camera, mouse scheme, key bindings, edge
  scroll, area-attack UI, PC powers, PC controls, replays.
- **A real host-and-guest session**: `online-commands.js` starts the dedicated server in-process and two browser pages
  join one battle through it over WebSocket; a modified client's messages are sent from one page.
- Tests shown to fail on the defect: see `results/defects/README.txt`.

## What was NOT verified

- **Nothing was run on a physical PC or with a real GPU.** Every frame rate and frame time in this package is
  software-rendered (SwiftShader) and far below real hardware; only comparisons between runs mean anything.
- The private Windows app was built here but **never started on Windows** (the container cannot run it; wine crashes
  here). A Linux build of the same configuration was started and checked; see `PRIVATE-PC-BUILD.md`.
- No physical iPhone (deferred by the brief). Touch code paths were left alone and the touch tests of earlier rounds
  were not re-run this round, except where a changed function is shared (Stop: the touch button keeps its old result).
- Online: one 1 v 1 session through the server. Not tested: team battles, phone-to-phone rooms, a slow or lossy link,
  a guest joining late, spectators with the new aftermath kinds.
- Ironford and Slate Basin do not exist on this branch; bridges were tested on Copper Bluffs and every other map here.
- Replays recorded by Round 2 code were not replayed on Round 3 code (replays are whole-map snapshots, so they do not
  depend on the simulation matching; `replay-round2.js` passes on this code).
- How it feels: scar lifetimes, the trim speed, Guard pursuit distance, Auto Dispatch's look. That is Taylor's checklist.

## Known limitations

1. **Path finding has a wall-clock budget** (`PATH_MS` in `src/world.js`, upstream): a step stops finding paths after a
   few milliseconds of real time. On a busy machine the same seeded battle can therefore differ between two runs,
   whatever the effects setting. The isolation proof and the headless harness stand the clock still with the game's own
   switch (`clockFix`). With the clock running, cosmetic work that makes a step slower could, like any other load, move
   a path to the next step. Online play is host-authoritative, so this cannot desynchronise players.
2. Dug craters (terrain) are sent to guests wherever they fall, as upstream does. A guest could in principle notice
   ground changing in an area it has not uncovered once it gets there; nothing is shown while it is covered.
3. Phones: STOP still releases to automatic management (there is no Release button on touch).
4. Aircraft: Stop returns them to their pad as automatic units, as before.
5. Deaths and weapon scars are items drawn each frame now, not paint baked into the ground: up to 360 more small pictures for scars alone. Measured: about twice the draw calls of upstream in the five-minute battle (106 against 54 on average), and the lowest software-rendered frame rate of the three at 250 units (4.1 against 4.5 and 4.8 fps). See `PERFORMANCE.md`.
6. At Low fewer weapon scars are kept than at High, and at "off" (tests only) none: the ground looks different between
   settings. Gameplay state is identical (the isolation proof).
7. A unit list containing a dead unit is accepted and the dead unit dropped; a list with a repeat is refused whole.
8. Smart Area Attack scores are not cached between passes (each pass builds and drops its own table), so there is no
   "warm cache" and no stale-cache risk; the cost is paid every quarter second while an engagement runs.
9. The isolation proof switches off the end-of-battle screen (`hooks.gameOver`) inside its scenarios, as well as standing the clock still. Both are written in the test's header.

## Remaining risks

- Real-GPU performance and memory are unknown until the private PC test.
- The Windows app itself is untested on Windows.
- Stop changing from "go home" to "stay" is a behaviour change players will notice; it is what the brief asks for.
- `combatRole` infers roles from definition fields; a future unit with an unusual mix (for example a transport whose
  main job is fighting) needs `role: 'combat'` in its definition. Six made-up units are tested.
- The pre-existing test failures listed in the matrix (sidebar card count, compact building bar) are upstream's and were
  left alone, as the brief asks.
