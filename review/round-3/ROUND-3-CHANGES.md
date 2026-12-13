# Round 3: findings and what became of them

Statuses: **FIXED AND VERIFIED** (changed, and a test that fails on the old code passes), **FIXED BUT NOT FULLY VERIFIED**,
**PARTIALLY FIXED**, **DEFERRED WITH REASON**, **NOT REPRODUCED**, **UNRESOLVED**. Source lines are in `source/`; tests in
`tests/`, their output in `results/`. Section numbers are the Round 3 brief's.

## Section 1: scope and isolation

Round 3 started from `290df72a` (confirmed). Upstream `claude/cross-platform-game-k2d9lb` has nothing newer than
`a82a1384`, which Round 2 already merged (0 new commits at the start of the round). All work is on
`claude/aftermath-smart-attack`, in local commits. Nothing merged, pushed, deployed, published or released.

## Priority 0

| # | Previous finding | Correction | Source | Test evidence (actual) | Status |
|---|---|---|---|---|---|
| 2 | Online command validation was partial: a shared loose check, malformed orders could reach the command functions and change state | One contract per command (`CMD`, 41 entries) built from typed checkers (`T`). `checkCommand` only reads and returns clean arguments or nothing; `applyCommand` runs the command only then, inside try/catch. A command without a contract stops the load. Lists: 1 to 600 own live units, a repeat or a foreign entity refuses the whole order, units that died on the way are dropped. Places finite and inside the map. Targets must pass the visibility rule | `src/netcore.js` 273 (`fairTarget`), 280 (`T`), 344 (`CMD`), 359 (`checkCommand`), 380 (`applyCommand`) | `command-contract.js`: 1,273 malformed orders across all 41 commands, each compared on the whole canonical state and the random generator before and after: all refused, nothing changed. 37 of 37 well-formed orders that the scene allows are carried out. The Round 2 validator, run on the same 1,254 orders, carried out 627 and 112 changed state. `online-commands.js` (real server, two pages): 19 checks pass | FIXED AND VERIFIED |
| 2 | (regression found while fixing) A guest could not attack an enemy-held village house | `foe` accepts an enemy-held house on uncovered ground | `src/netcore.js` `T.foe` | `command-contract.js` "enemy-held house" | FIXED AND VERIFIED |
| 3 | Fog fairness: unclear model; Smart Area Attack and orders might use information the player does not have | Model established and written down (README): shroud only. One rule, `sideSees`, used by order targets, Smart Area Attack for every player, and snapshots. Aftermath, weapon scorches and small craters outside a guest's uncovered ground are not sent | `src/world.js` 2614; `src/smartattack.js` 53; `src/netcore.js` 131, 273 | `fog-fairness.js`: 10 cases (never-seen target, target leaving for covered ground mid-engagement, camouflaged emplacement before and after exposure, Convoy Screen, crewed post, ally's sight, host and guest alike, aftermath and scars in covered ground, a crater that digs) | FIXED AND VERIFIED |
| 3 | | Dug craters are still relayed to a guest wherever they fall (terrain must match; upstream behaviour) | `src/netcore.js` 131 | `fog-fairness.js` case 10 states it | DEFERRED WITH REASON (changing upstream's terrain relay is outside this round; listed for Taylor) |
| 4 | Stop released units to automatic management and sent them home | Stop cancels the order; the unit stays where it stands and stays the player's. Release is separate | `src/world.js` 7998 (`commandStop`), 7815 (`takeOver`) | `stop-command.js`: 13 cases, each 220 s with Auto Dispatch on (moving column, on a bridge, in a Smart Area Attack, artillery, units staged for a wave, rally reserves, Hold Position, Hold Fire, Release still works, Ore Truck, aircraft, depot pad, computer's unit): 0 cells moved. On Round 2 code 10 of the 13 fail | FIXED AND VERIFIED |
| 4 | (found during this round's screenshots) A column stopped on a bridge was shoved along by an Auto Dispatch wave of its own side driving through it, and each tank adopted where it ended up as its new spot (the crowd rules for waiting Guard units) | A unit the player stopped keeps its spot like Hold Position does. It still gives way to traffic, so a stopped column cannot close a bridge to its own army, and it walks back when the spot is free (a try every 3 s; as near as it can get if a neighbour of the same column stands there) | `src/world.js` `stoppedSpot`, `homeFree`, the guard walk-back branch, and the two crowd-settling rules in `followPath` | `stop-command.js` case 14: 6 tanks stopped on the deck, a wave of 10 drives through, all 10 get out; the tanks are shoved up to 3 cells, their spots move 0, after 220 s they are within 1.2 cells of them, all still manual | FIXED AND VERIFIED (a fresh case; the Round 2 code fails it with the other Stop cases) |
| 4 | | Phones: the STOP button stops and then releases, because touch has no Release control | `src/ui.js` (touch STOP handler) | Not tested on a phone | DEFERRED WITH REASON (touch controls are not to change; Taylor decides) |
| 5 | Repair ended manual control; other contextual orders unchecked | Player-ordered repair keeps control and the unit waits beside the depot; tunnels, transports (stance kept in the cargo record), deploy, unload all go through `takeOver`. The computer's repairs are marked and unchanged | `src/world.js` 5530, 5543, 6154, 6270, 6500, 7194; `src/ai.js` (one call) | `contextual-control.js`: 9 cases. On Round 2 code 8 of 9 fail | FIXED AND VERIFIED |
| 6 | Cosmetic isolation proof too narrow (a hand-picked checksum, few checkpoints) | The whole canonical state is compared: every key of `G` except a listed cosmetic set with reasons, every field of every entity (one hash per field), trees, the random generator's draws and state. 9 scenarios, 75 one-second checkpoints each, at off, Low, Standard, High and with the setting changed every 6 s | `tests/lib/canon.js`, `tests/cosmetic-isolation.js` | `results/cosmetic-isolation.txt`: all scenarios identical at all five settings, 135 to 166 sections each. The run needs the wall clock stood still (limitation 1 in the README). It also switches off the end-of-battle screen inside a measured scenario: in the Rebels scenario one side is wiped out, and that screen's delayed part threw after the next scenario had reset the world (an error in the harness, the battle itself matched at all 75 checkpoints); it is not gameplay | FIXED AND VERIFIED, with the stated condition |

## Priority 1

| # | Previous finding | Correction | Source | Test evidence (actual) | Status |
|---|---|---|---|---|---|
| 7 | Transports and support units joined offensive waves; fixes used unit names | `combatRole(def)` from the definition's own fields (or an explicit `role`); `offensive(u)`. Auto Dispatch, attack-move-all, Release with Auto Dispatch on, and mixed Smart Area Attack orders take combat units only. No ids | `src/world.js` 7764, 7767, 2985; `src/smartattack.js` 229 | `roles-rally.js`: 12 checks, including six made-up units (armed transport, IFV, unarmed transport, mobile radar, repair vehicle with a gun, multi-weapon support) and that computer sides are not filtered | FIXED AND VERIFIED |
| 8 | Rally reserves: clearing a rally point returned units already there to automatic control | Clearing affects later units only; reserves are skipped by Auto Dispatch and base defence | `src/world.js` 7547 and the dispatch filters | `roles-rally.js` (rally move, clear, release, base defence with reserves present) | FIXED AND VERIFIED |
| 9 | Smart Area Attack's manager clock lived outside the saved game | `G.saaT`: saved with the battle, new with each world | `src/smartattack.js` 307 | `saa-timing.js`: two identical matches in one runtime are the same battle for 40 s; a save 9 s into two engagements continues identically for 30 s. Both fail on Round 2 code | FIXED AND VERIFIED |
| 10 | Secondary weapons unverified | No change needed; verified | `src/smartattack.js` (scoring uses each weapon the unit can bring to bear) | `saa-timing.js`: 5 secondary-weapon cases (Mammoth-class second weapon, a defensive secondary that must not pull a unit into an order, a Sentinel) | FIXED AND VERIFIED (verification only) |
| 11 | Stances unverified across orders | No rule changed; stance now survives transport and tunnel | `src/world.js` 6154, 6500 | `stances.js` (20), `saa-timing.js` (stances kept through every order; aircraft have none), `contextual-control.js` | FIXED AND VERIFIED |
| 12 | Scorches and craters accumulated without limit | Weapon scorches and craters that do not dig are aging items (`scar`, `pit`) with caps per map and per patch. Craters that dig, ruins' scorches and burnt trees are untouched; only the number of pictures of dug craters per patch is capped | `src/aftermath.js` 30, 48, 303, 319, 321; `src/art.js` (mark wrapper) | `aftermath-round3.js`: 7,200 marks in ten minutes leave nothing painted, at most 220 + 140 items, 10 a patch, all gone 5 minutes after the fighting; 200 heavy shells on one spot still dig to the game's limit with 12 pictures. Fails on Round 2 code (2,457 marks painted) | FIXED AND VERIFIED |
| 13 | Changing the effects setting in a battle: unbounded work or pop | Over-cap items start fading oldest first, at most max(12, 10% of the excess) per half second; raising takes nothing away; list ceiling `AM_HARD` 2,400 | `src/aftermath.js` 55, 207, 227 | `aftermath-round3.js`: High to Standard (808 to 512 in 9.5 s), High to Low (804 to 179 in 12.5 s), Standard to Low, Low to High (nothing removed), High to Low during fighting, to off; canonical state unchanged in all six | FIXED AND VERIFIED |
| 14 | Bridges, water, shores, cliffs | Cliff faces now refuse items; the rest verified | `src/aftermath.js` 117 | `aftermath-round3.js`: all 12 maps, 0 of 8,230 candidates kept on water, shore water, fords, cliff faces or under structures; bridge decks tried at centre and four corners; a span shot down (twinlakes) takes its 455 items with it and keeps nothing after | FIXED AND VERIFIED on the maps that exist here. Ironford and Slate Basin are not on this branch: NOT VERIFIED there |
| 15 | Keyboard panning measured slower than baseline | No code change. The pan is time-based (`panStep`); it measures 875 px/s at 30, 60, 144, 240 and 7 frames a second and at irregular frames, on this code, Round 2, upstream and the baseline alike, and on the real clock under a 6x slowed CPU. The slower figures come from the measurement: a frame over 0.5 s counts as 0.5 s (by design), and a long diagonal pan from the middle of the map reaches the edge, where the camera stops. The older `pc-controls.js` shows it on upstream too (677 px/s once at 5 frames a second) | `src/ui.js` 2359 to 2382 | `camera-pan.js` with four checkouts: 24 controlled runs each, identical run for run; stalls 300 / 700 / 1200 ms give 875 / 625 / 365 as the cap predicts | NOT REPRODUCED (root cause of the reading documented; speed not changed) |
| 16 | PC mouse regressions | None found; no Shift-queue work | | `mouse-scheme.js` 27, `area-attack-ui.js` 8, `keybinds.js` 67, `edge-scroll.js` 53, `pc-powers.js` 30, `pc-controls.js` 20: all pass | FIXED AND VERIFIED (verification only) |
| 17 | The ten-minute crash had no regression test | `leash-crash.js`: 8 scenarios including a 600 s fight | `src/world.js` (leash check) | Passes; with the guard removed again 4 of 8 throw, one with the original message | FIXED AND VERIFIED |
| 18 | Remaining regression failures unclassified | Each run on candidate, upstream and baseline with that checkout's own script: see "Regressions" below | | `results/regressions/` | See below |

## Priority 2

| # | Finding | What was done | Evidence | Status |
|---|---|---|---|---|
| 19 | Benchmarks compared unlike things | One script, identical settings, three checkouts, run one after another on an idle machine: baseline `1e4e48c`, upstream `a82a1384`, this candidate's final code | `PERFORMANCE.md`, `performance/*.json` | FIXED BUT NOT FULLY VERIFIED (software rendering only; no physical PC) |
| 20 | Smart Area Attack cost unmeasured | Order cold and warm, upkeep pass, reassignment as targets die, four engagements at once, and that no score outlives its pass | `saa-perf.js`, `results/saa-perf.txt`, `PERFORMANCE.md` | FIXED AND VERIFIED (CPU times in Node; not on a PC) |
| 21 | Rendering cost | fps, frame time p50 / p95 / p99 / worst, simulation step cost, draw calls, populations, heap, at 50 / 100 / 250 / 500 units and a five-minute reinforced battle | `PERFORMANCE.md` | FIXED BUT NOT FULLY VERIFIED (software rendering) |

## Regressions (section 18)

Each test was run with each checkout's own copy of the script, on a quiet machine.

| Test | Candidate | Upstream `a82a1384` | Baseline `1e4e48c` | Classification |
|---|---|---|---|---|
| `pc-sidebar.js`: "the Rifleman card shows count" | fails | fails | fails | **Upstream**: the same check fails the same way on all three. Not fixed (unrelated to this work) |
| `pc-sidebar.js`: "cards start production ... five Riflemen" (the sidebar queue count) | passes on a quiet machine, failed once while another test was running | failed on a quiet machine | passed quiet, failed once under load | **Harness timing**: intermittent on every checkout, more often when the machine is busy (the test clicks five times and reads the queue after a fixed wait). Not a candidate regression |
| `pc-buildings.js`: "compact: 340 x 64 px" (compact building bar) | fails | fails | fails | **Upstream**: identical on all three |
| `pc-buildings.js`: "switching: Sell then REPAIR" | passes | failed once | passes | **Harness timing** on upstream; not seen on the candidate |
| `ground-tiles.js`: tiles at 256 v 512 px, and against one picture (first map pass) | differs (max 246 / 235) | differs (246 / 235) | differs (246 / 235) | **Upstream / harness**: the same maximum difference on all three checkouts on all three maps; the second pass is 0 on all. On the candidate the "one picture" second pass is 0 where upstream has 1,228 to 1,685 differing values (baked wrecks; the candidate no longer bakes them) |
| `ground-tiles.js`: save and continue, ground hash before and after | hash differs | hash differs | hash differs | **Upstream / harness**: differs on all three; mark counts are equal before and after on each |
| `pc-controls.js` (its keyboard-pan table: real clock, a 2 s diagonal hold from the middle of the map) | 20 checks pass; the table passed in one run and in the final run (`results/pc-controls.txt`) read 739 px/s for W+A at zoom 2, so the script prints FAIL | 20 checks pass; the same row read 677 px/s: FAIL | passed | **Harness**, not a regression: the same row moves between pass and fail on the candidate and on upstream from run to run. A long diagonal pan from the middle reaches the map's edge, where the camera stops (finding 15). `camera-pan.js` measures without the edge and gives 875 px/s on all four checkouts. Left as it is: changing the old test is not this round's work |

No remaining failure is a candidate regression. Nothing upstream was fixed to make the report green.
The candidate paints far fewer permanent marks than upstream in `ground-tiles.js` (44 to 76 against 568 to 850) because
deaths and weapon scars are aging items now; that is the intended change, not a failure.

## Section 22: provisional directions

| Direction | State in this candidate |
|---|---|
| "Auto Dispatch" as the name on PC | Done in Round 2 (`AUTO_NAME`, ui.js 3061); phones keep "Auto attack" |
| Option B: smaller, dim when off | Done in Round 2; screenshots 10 and 11 |
| Default OFF for new PC profiles | Yes: off at the start of every new battle on every device (`team.auto = false`, ui.js 500; a continued save keeps what it had). By source reading and the screenshot; no test asserts it |
| Phone default preserved | Unchanged (off, as before) |
| R release, V stance | Bound in `keys.js`; `keybinds.js` finds no conflicts (67 checks) |
| Bounded Guard pursuit | As Round 2 (leash); `stances.js`, `leash-crash.js` |
| Stop stays | Done this round |
| Armed transports excluded | From Auto Dispatch and from mixed Smart Area Attack orders, by role |
| Rally reserves protected from dispatch and from defensive reassignment | Done; `roles-rally.js` |
| Clearing a rally point affects future units only | Done; `roles-rally.js` |
| Shift command queue | Deferred, not started |
| Aftermath probabilities | Provisional; all in `AM_TUNE` |
| Craters bounded and aging | Weapon scars age; dug craters stay (terrain) with capped pictures |
| Online aftermath follows visibility | Yes, except dug craters (terrain) |
| Ranked restrictions | An integration point only: `autoDispatchAllowed(team)`; no rule set |

## Section 23: future content

Nothing in `smartattack.js`, `aftermath.js`, the dispatch code or the control-state code names a unit, a faction or a
weapon. They read fields: `weapon`, `weapon2`, `carry`, `role`, `fly`, `camo`, `cls`, the warhead tables. A Sentinel,
a Sandstorm Launcher, Uprising infantry, the Tunnel Network, a mobile radar or a camouflaged emplacement work through
those fields. `future-units.js` and `roles-rally.js` keep made-up units as permanent tests. No unit being developed
elsewhere was implemented here.
