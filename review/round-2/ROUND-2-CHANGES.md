# Round 2 changes and findings-resolution matrix

Reviewed candidate: `32e8deb` (verdict REQUEST CHANGES). Original baseline: `1e4e48c`. This round builds on the candidate; nothing
was restarted. Branch `claude/aftermath-smart-attack`. Nothing is merged, deployed or released, and nothing was pushed after the
Round 2 brief arrived (see "Isolation" in `README.md`).

Statuses are the brief's: FIXED AND VERIFIED, FIXED BUT NOT FULLY VERIFIED, PARTIALLY FIXED, DEFERRED WITH REASON, NOT REPRODUCED,
UNRESOLVED. "Verified" means an automated test in this package exercises the behaviour and its raw output is in `results/`;
where the only evidence is headless or software-rendered, the row says so.

## Findings-resolution matrix

| # | Previous finding (brief section) | Correction | Source location | Test evidence | Status |
|---|---|---|---|---|---|
| 1 | Development isolation (1) | Candidate confirmed at `32e8deb`; upstream `a82a1384` (release 2026.12.12.5: research panel, Rebel work) merged in with no conflicts in the files this work touches; RA2 branch untouched. | merge commit `cb3a9a46` | `git log`; `results/regressions.txt` | FIXED AND VERIFIED |
| 2 | BLOCKER: cosmetic effects change gameplay (2) | Looks-only effects draw from their own generators (`cosRand`, `cosSeeded`), never `Math.random`; vehicle secondaries and tree fires are seeded from the event, so they are the same at every setting. No gameplay effect was removed. | `src/aftermath.js` 62-75; `src/world.js` `kill()`, `igniteTrees` (8203), `treeFires` | `cosmetic-isolation.js`: 7 scenarios x off/Low/Standard/High, 90 s each, identical checksums (positions, hp, shots, RNG draw counts, trees burnt, terrain, blocking) | FIXED AND VERIFIED (headless simulation; the renderer is not part of the checksum because it never writes game state) |
| 3 | Aftermath budgets not strict; fading items uncounted (3) | Budgets are enforced from an index kept as items come and go (per kind, per patch, fading): the patch and map caps hold at all times, the number fading out at once is capped, the list itself has a hard ceiling (`AM_HARD` 1500). No full-list scans per spawn. | `src/aftermath.js` 110-206 (`amIndex`, `amCount`, `amRetire`, `amSweep`) | `aftermath-budget.js`: 57,600 candidates per level, every cap held at every step, list peak 1500/1500 at High, about 21 µs a candidate, High to Low mid-battle recovers | FIXED AND VERIFIED |
| 4 | Aftermath ignores bridges; could sit on water (4) | A bridge deck is ground (items allowed, wrecks rarer: x0.4); open water, fords and ground under structures refuse items; an item whose span is shot away goes with it; aftermath never touches `G.block` or pathfinding. | `amWater`, `amDeck` (`src/aftermath.js` 113), `AM_TUNE.deckWreck`, `amSweep` | `aftermath-budget.js` (deck takes decals, 80/400 wrecks on deck against 200 on land, none on water or under structures, `G.block` unchanged). Pictures `04a`, `04b`. | FIXED AND VERIFIED, with one gap: Copper Bluffs has no breakable span, so "span destroyed under an item" is covered by the rule in `amSweep` but was not exercised on a real map |
| 5 | Probability table: keep provisional, show real screenshots (5) | Table unchanged. Real screenshots at the game's default PC zoom (2.5 at 1366 wide) are in `screenshots/`. | `AM_TUNE` in `src/aftermath.js` | `screenshots/01`-`07` | DEFERRED WITH REASON (tuning is the owner's call after seeing the pictures) |
| 6 | BLOCKER: PC mouse scheme (6) | Modern scheme is the PC default: left click and left drag select; right click moves, attacks or does the contextual action; right drag is Smart Area Attack; Esc cancels. "Legacy" is an option (Options, Mouse). Both go through the same command functions. Touch is unchanged. | `src/ui.js` 1807-1830 (`mouseScheme`, `resolveTap`), pointer handlers; `src/keys.js`; `index.html` `#mouseBtn` | `mouse-scheme.js` (17 groups, real mouse events in Chromium, includes Legacy and touch emulation); `pc-controls.js`, `area-attack-ui.js`, `keybinds.js`, `edge-scroll.js` | FIXED AND VERIFIED for everything except Shift-queued orders: PARTIALLY FIXED (the game has no order queue, so Shift does what it did before; adding waypoint queues is a new feature, listed under owner decisions) |
| 7 | Right-drag quality; empty drags; HUD gestures (7) | Drag threshold, pointer capture, leaving the viewport, Esc, context menu suppressed, lost focus, zoom during a drag all handled; a drag over nothing gives no order and says so; drags that start on the minimap or sidebar never give orders. | `src/ui.js` pointer handlers | `mouse-scheme.js`; pictures `08`-`10`; `recordings/controls-and-area-attack.mp4` | FIXED AND VERIFIED (Chromium; not tested in other browsers or the Windows app shell) |
| 8 | Keep the capability-driven Smart Area Attack; widen tests (8) | Architecture kept (weapons, armour, range, splash and research read from data; no unit ids in the engine). Tests widened. | `src/smartattack.js` | `smart-attack.js` (all scenarios), `future-units.js` | FIXED AND VERIFIED |
| 9A | Unreachable targets (9A) | A unit that is neither closing nor firing for 8 s is taken off that target for 30 s and given the next best; bounded, no thrash. | `saaManage` (`src/smartattack.js` 311) | `smart-attack.js` blockedInReach, insideMinRange | FIXED AND VERIFIED |
| 9B | Ban scope and lifetime (9B) | Bans belong to one engagement and one unit (`u.saaBan = { a, t }`), expire after 30 s, are cleared by a new order. | `saaValid`, `saaAssign` | `smart-attack.js` banScope | FIXED AND VERIFIED |
| 9C | Secondary weapons (9C) | Both weapons are scored; the better one against each target counts. Documented in the file header. | `saaWeapons`, `saaDps` | `smart-attack.js` secondary; `future-units.js` (twin-weapon carrier takes the helicopter only it can reach) | FIXED AND VERIFIED |
| 9D | Units with no eligible target (9D) | Their offensive order is called off and they hold where they are (reported in the order's result); other orders are kept. | `saaOrder` `standBy` | `smart-attack.js` noTargets | FIXED AND VERIFIED. Note: an armed APC joins the attack because the data says it has a gun (owner decision 5) |
| 9E | Save/load identity (9E) | Engagements are plain data keyed by id in `G.saa`; orders carry the id; targets are ids. | `saaArea`, `saaOf` | `smart-attack.js` saveLoad; `save-round2.js` | FIXED AND VERIFIED |
| 10 | BLOCKER: manual control taken back after about 3 minutes (10) | Removed for ground units. One control state per unit (`unitControl`: lifecycle, manual, reserve, auto) with the transitions written out in the code. Aircraft still rearm, land and repair. | `src/world.js` 7745-7830 | `manual-priority.js` (28 checks, including a ten-minute bridge hold with Auto Dispatch on and the earlier failing cases 5, 6, 7) | FIXED AND VERIFIED |
| 11 | Release to Auto Dispatch (11) | `commandRelease` for the selected eligible units; RELEASE button (shown only when something selected can be released) and key R; works online, in saves and in replays. | `commandRelease` (7803), `releasable`; `src/ui.js` 3636; `src/netcore.js` COMMANDS | `manual-priority.js` release cases; `online-commands.js`; `replay-round2.js`; `save-round2.js`; pictures `13a`-`13c` | FIXED AND VERIFIED. Button placement and the key are provisional pending the owner's choice (pictures supplied as asked) |
| 12 | Rally points must create player-held reserves (12) | A unit sent to a rally point the player set is a reserve: Auto Dispatch and base defence never take it. Clearing the rally point (or RELEASE) restores automatic management. | `spawnUnit` (`u.reserve`), `playerHeld` | `manual-priority.js` (9 rally cases, including the Rebel tunnel); pictures `14a`-`14c` (reserves still there a minute later with Auto Dispatch on) | FIXED AND VERIFIED |
| 13 | Stance gaps (13) | Hold Position: no unsolicited movement of any kind (wave, base defence, retaliation, pursuit, crowd shoving re-anchors). Hold Fire: no unauthorised shot from either weapon. Aggressive: leashed while answering fire too; a guard post no longer creeps after a chase. Aircraft are excluded (the simpler option the brief preferred). | `src/world.js` think loop, `holdsSpot` (2301), `setStance` (7735) | `stances.js` 1-11 | FIXED AND VERIFIED. Side effect to approve: the leash while answering fire also applies to the player's units on plain Guard (owner decision 3) |
| 14 | PC Auto Dispatch naming, default, prominence, match rule (14) | Named Auto Dispatch on PC, off by default, smaller and dim when off, state in the label, tooltip, a match-rule hook (`G.rules.noAutoDispatch`, not enforced anywhere). Mobile AUTO unchanged. | `src/ui.js` 3061-3110; `style.css` `body.pc-dispatch`; `matchRule` (7795) | `manual-priority.js` (match rule); pictures `11a`-`11e` and the three earlier layout options in `screenshots/auto-dispatch-options/` | FIXED AND VERIFIED; final look is the owner's choice |
| 15 | Future-unit compatibility (15) | No engine names a unit. Seven synthetic units registered in data only pass through every system. | (no source change needed) | `future-units.js` (anti-infantry vehicle, anti-tank unit, long-range artillery with minimum range, unarmed support vehicle, twin-weapon unit, research-modified weapon, unit with no art) | FIXED AND VERIFIED (headless; the scrap-heap wreck picture for a unit without art was not screenshotted) |
| 16 | Online command security and fog fairness (16) | The host checks every remote order: known command, argument shapes, list size, duplicates, ids, finite coordinates, valid stance, own live units, targets the side is shown and that are enemies. Stance and control state go only to a unit's own side. Aftermath is sent only for ground the receiver has uncovered. | `src/netcore.js` 45-55, 255-295, snapshot event filter | `online-commands.js`: the real game server in-process with two browser clients over WebSocket (18 checks); `server.js` still passes | FIXED AND VERIFIED for the dedicated-server path. FIXED BUT NOT FULLY VERIFIED for phone-to-phone hosting (same `applyCommand` code, but that path needs Supabase Realtime and WebRTC, which this sandbox cannot reach) |
| 17 | Replay and save compatibility (17) | Replays: what deaths leave is put back at its true age after a jump; wreck fires are re-timed. Saves: old saves get defaults; new fields are plain data. | `src/replay.js` `marks`, `goto`; `src/aftermath.js` `amRekindle` | `replay-round2.js` (8 checks), `save-round2.js`, `online-commands.js` (guest receives and expires aftermath) | FIXED AND VERIFIED, with one documented limit: after a jump, soldiers' bodies and blood from before the jump point are absent (they are made by each copy's own effects, never relayed). Wrecks, debris and scorches match the battle as played on every route (three fresh recordings) |
| 18 | Smart Area Attack cost (18) | Per-kind memo of weapon worth, cached stand heights, per-kind candidate lists, no repeated eligibility checks. Targeting quality unchanged (specialisation score 0.99, same as before). | `src/smartattack.js` memo; `standHCache` (`src/world.js` 273) | `smart-attack.js` orderCost: 150 v 150 median 19 ms (was 90), 100 v 100 8 ms, 50 v 50 2.4 ms, 25 v 25 0.75 ms; upkeep average 5.6 ms, worst 19 ms (was 6.7 and 27) | PARTIALLY FIXED: under 16 ms up to about 130 v 130; 150 v 150 is 19 ms and the first call in a battle is about 46 ms (cold caches). Node on this container's CPU, not a desktop |
| 19 | Performance testing (19) | Matched baseline and candidate runs at 50, 100, 250 and 500 units, a ten-minute run, and Rebels v Soviets at the bridge. | `tools/sim/aftermath-perf.js` | `performance/` and `PERFORMANCE.md` | FIXED BUT NOT FULLY VERIFIED: software-rendered headless Chromium only. No physical PC was available, so there is no hardware evidence, and none is claimed |
| 20 | Regression tests (20) | All earlier tests rerun; new coverage added for every list in the brief. | `tools/sim/` | `results/regressions.txt` | PARTIALLY FIXED. All new tests pass and most earlier ones do. Not clean: `pc-controls.js` fails one keyboard-panning speed row on the candidate (706 and 733 px/s against 875; the baseline measured 824 and passes) at 7 frames a second under software rendering: UNRESOLVED until checked on a real PC. `pc-sidebar.js` fails one check the baseline also fails and one wall-clock queue count. `pc-buildings.js` and `ground-tiles.js` fail identically without this work |
| 21 | Real screenshots at normal zoom; recordings (21) | 36 pictures of the implemented game and one MP4 of the controls; a time-lapse of the bridge fight from the performance run. | `tools/sim/round2-shots.js` | `screenshots/`, `recordings/` | FIXED AND VERIFIED (software-rendered, so colours and effects are right but smoothness is not representative) |
| 22 | Review package (22) | This package. | `review/round-2/` | - | FIXED AND VERIFIED |

## Defects found during this round's own testing

- **A crash in the candidate** (fixed): the new leash rule read a target that the line before it could clear
  (`src/world.js`, the "answering fire" leash). Every headless test passed with it; the ten-minute performance run hit it.
  Fixed with a null check and the run repeated to completion. No test reproduces it on demand.
- **Replays showed more or fewer wrecks after a jump than the battle had** (fixed): the fade sweep ran per frame, so a jump
  (hundreds of items put back with no frames between) judged crowding against the wrong list. The sweep now follows the battle
  clock (`amDue`) and a jump puts each item back at its own time.
- **The stance tooltip was cut short** (fixed): a misplaced declaration in `src/ui.js`.
- **An opponent could read a visible enemy unit's stance and control state from snapshots** (fixed, row 16).

## What changed since `32e8deb`, by file

- `src/aftermath.js`: cosmetic generators; index-based hard budgets; bridge decks; `amKindle`/`amRekindle`.
- `src/world.js`: seeded cosmetic effects in `kill()` and tree fires; the control-state block (`playerHeld`, `unitControl`,
  `controlTidy`, `takeOver`, `standDown`, `releaseIdle` for aircraft only, `matchRule`, `autoDispatchAllowed`, `releasable`,
  `commandRelease`); rally reserves in `spawnUnit`; stance fixes (`holdsSpot`, leash while answering fire, the squeeze rule);
  `setStance` skips aircraft; `standHCache`.
- `src/smartattack.js`: edge cases A-E; engagements as plain data in `G.saa`; cost work.
- `src/ui.js`, `src/keys.js`, `src/manual.js`, `index.html`, `style.css`: the mouse scheme and its option; Auto Dispatch on PC;
  RELEASE; tooltips.
- `src/netcore.js`, `src/net.js`: order validation, own-side-only fields, aftermath fog filter; a test hook (`Net.test.raw`).
- `src/replay.js`: aftermath and wreck fires after a jump.
- Tests: new `cosmetic-isolation.js`, `aftermath-budget.js`, `mouse-scheme.js`, `online-commands.js`, `replay-round2.js`,
  `save-round2.js`, `future-units.js`, `round2-shots.js`; extended `manual-priority.js`, `smart-attack.js`, `stances.js`,
  `aftermath-perf.js`; updated for the new mouse default: `area-attack-ui.js`, `pc-controls.js`, `keybinds.js`.

## Decisions for Taylor

1. **Button and key for Release** (RELEASE in the selection bar, key R) and **Stance** (key V): provisional. Pictures `12`, `13`.
2. **Auto Dispatch look on PC**: the implemented one is option B of the three shown earlier (same place, renamed, dim when off).
3. **Leash while answering fire** now also applies to your units on plain Guard (they stop chasing a shooter past about 2.4x
   their sight, or the shooter's range plus 3 cells, and go back). Before, a Guard unit answering fire could follow without limit.
   This fixed the stance finding but is a behaviour change outside stances.
4. **Stop** still sends a unit back towards the base as it always did. Under the new rule ("manual until released") it might be
   expected to stand still. Not changed.
5. **Armed transports** (the APC) join a Smart Area Attack because their data says they have a gun.
6. **Reserves and base defence**: rally-point reserves are not pulled to defend the base. They still fire at what comes near.
7. **Shift-queued orders**: the game has no order queue. Adding one is a feature in its own right; not done.
8. **Aftermath probabilities** stay provisional until you have looked at the pictures.
9. **Craters after a long fight.** With wrecks and bodies now fading, what remains after ten minutes of fighting on one spot
   is a field of dug craters (see the last frames of the time-lapse recording). Craters are the game's existing permanent
   marks and were not changed; before, they were hidden under the carpet of wrecks. Whether to cap or fade them is your call.
10. **Fog and aftermath online**: deaths in ground a player has never uncovered leave nothing on that player's copy, so if they
   explore there later the wrecks are not shown. Fairer, slightly less complete. Easy to reverse.
