# Review package: Battlefield aftermath, Smart Area Attack, combat stances

- **Baseline:** `1e4e48c` (PC radar build, the Rebels in, release 2026.12.12.4 plus PC work).
- **Candidate:** `32e8deb`, branch `claude/aftermath-smart-attack`. Not merged, released or deployed.
- **Diff:** `diff.patch` in this package (`git diff 1e4e48c 32e8deb`, code and tests only): 18 files, +1647 / -41.
- **Briefs:** "Combat Controls & Battlefield Detail Update" (aftermath, Smart Area Attack) and "Combat Automation and PC
  Control Refinement" (audit, stances, manual priority; its text was cut off in section 8).

## What is where

| Part | Code | Notes | Tests |
|---|---|---|---|
| Aftermath (looks only) | `src/aftermath.js` (new); hooks in `src/world.js` (`kill`, `ragdollRest`, `updateTurret`, `crashLanding`, `updateEffects`), `src/art.js` (mark cap, ragdoll fade), `src/ui.js` (`amDraw` call) | `docs/NOTES.md` section "Battlefield aftermath and Smart Area Attack" | `tools/sim/aftermath-perf.js`, `ground-tiles.js` |
| Smart Area Attack (gameplay) | `src/smartattack.js` (new); `src/world.js` (`saaStep` in `update`, `saaNext` where an attack ends, generic research `dmg` in `damage`); `src/ui.js` (right-drag, drawing, options); `src/netcore.js` (`commandAreaAttack` as an online command) | same section | `tools/sim/smart-attack.js`, `tools/sim/area-attack-ui.js` |
| Stances (gameplay) | `src/world.js` (`STANCES`, `setStance`, `explicitFire`, think loop, `engage`, retaliation in `damage`, automation filters); `src/ui.js` (STANCE button, V key) | `review/combat-automation/AUDIT.md` | `tools/sim/stances.js`, `tools/sim/manual-priority.js` |

The game is plain JavaScript with shared globals; `index.html` loads `src/*.js` in order. The simulation (`world.js`) runs on
the host only in online battles (a phone or the Node game server, `server/headless.js`); guests get snapshots and send
orders (`netcore.js` `COMMANDS`, filtered by `applyCommand` to the sender's own units).

## Architecture

### Aftermath
Before: every vehicle death baked a wreck and scorch into the ground tiles for good, every infantry ragdoll ended as a
permanent body. Now each death rolls for items (body, blood, gibs, gear, wreck, burning wreck, scorch, debris) with
lifetimes (`AM_TUNE`, the brief's provisional table), kept in `G.aftermath`, drawn per frame between ground and units,
faded at the end. Density: chance falls as a 6-cell patch fills, per-patch and global caps retire the oldest; permanent
scorch and non-dug craters capped per 2x2-cell patch (`amMarkFull`). Nothing on water, bridges or building cells. Per-unit
profile from stats, optional `def.aftermath` overrides. Own random generator (`amRand`), never `Math.random`. Online:
`amSpawn` is relayed like the old decals, so guests and replays get the host's rolls. Options: Battlefield effects
Low/Standard/High (device setting, looks only).

### Smart Area Attack
Right-drag a box (computers only; a right-click without a drag still deselects, as before). Eligible targets: enemies the
side knows (explored ground, not camouflaged/submerged/screened, known structures; `saaEligible`). Each selected combat unit
(support units keep their orders) is scored against each target:

`score = dps x worth / max(hp_left, 0.2 hp) x eff / (1 + travel/3)`, where `dps` is the real damage per second
(`WARHEADS[wh][armour]`, burst, rate of fire, veterancy, research, `canHit`/`canTarget` rules, both weapons for vehicles),
`eff` = dps / the unit's best dps against anything in the box (0 below 12%), `worth` = cost x (1 + 0.5 x threat),
`hp_left` = hp minus damage already promised by other units over 4 s. A target already promised its death scores x0.25
(overkill). Splash favours clusters (x(1 + 0.3 x neighbours, up to 6)). Inside minimum range: excluded. Blocked shot: x0.5.

Assignment: pickiest units first (fewest targets they can hurt), then by id; greedy, each adds its promise. Deterministic
(ids only). Upkeep every 0.25 s on the host (`saaStep`): dead or invalid target -> next best; every 3 s (staggered by id)
a unit not firing may switch, only to a target 1.5x better and after 2.5 s on its own; no progress for 8 s -> that target
banned for the unit for 30 s; targets that leave the box (+6 cells) are let go; nothing left -> the unit holds where it
is (no map-wide hunt). Any new order replaces it.

### Stances
Guard (default, unchanged), Aggressive (2x sight chase, never past 2.5x sight from its spot), Hold Position (only within
weapon reach, never moves to engage), Hold Fire (only when ordered). Explicit orders override while they last
(`explicitFire`). Auto Attack, base defence, scrambles and the Ally button skip Hold units (`stanceKeeps`). Computer units and
harvesters take none. PC: STANCE button and V. Phones: no control yet.

## Results (logs in `results/`)

| Test | Result |
|---|---|
| `smart-attack.js` (20 scenarios: infantry, tanks, rockets, mixed army vs attack-move, anti-air, minimum range, fog, reassignment, leaving targets, overrides, unreachable, overlapping orders, research, future units, Rebels, 150 v 150, empty, determinism) | PASS |
| `area-attack-ui.js` (browser, real mouse: drag, plain right-click, empty box, Esc, drag over the sidebar, nothing selected, options) | PASS |
| `stances.js` (Hold Fire x 3 factions, Hold Position, Aggressive bounded, automation skips Hold units, explicit overrides, future unit, guards) | PASS |
| `manual-priority.js` (the brief's 8 scenarios with Auto on) | 1-4, 8 pass; **5, 6, 7 fail by design**: they wait for the owner's rules (AUDIT.md "Decisions") |
| Regressions: `pc-controls.js`, `edge-scroll.js`, `attack-move.js`, `save-load.js` | PASS / clean |
| `ground-tiles.js` | Live vs repainted tiles exact. Two comparisons (256 vs 512 px tiles, save-continue checksum) differ **identically on the baseline**: pre-existing, not from this change |

**Mixed army, smart vs attack-move** (`smart-attack.js` 4): units on a target they are at least 60% of their best against:
0.99 v 0.48; most units on one target 8 v 18; after 30 s against an army worth 15410: both destroyed all of it, smart lost
5920, attack-move 7060.

**Determinism** (`smart-attack.js` 20): two fresh runs, same seed: identical assignments and identical battle 20 s on.

**Performance** (software WebGL in headless Chromium, so absolute numbers are low; compare only with each other):
100 units, 90 s at the Copper Bluffs bridge, then 4 quiet minutes.

| | Baseline | Candidate |
|---|---|---|
| fps (avg) / p50 / p95 frame ms | 6.0 / 150 / 333 | 6.8 / 150 / 267 |
| sim step avg ms | 0.38 | 0.29 |
| draw calls avg | 51 | 41 |
| ground marks at peak | 1692 (never fall) | 212 + 78 aftermath items |
| after 4 quiet minutes | 1692 marks | 216 marks + 1 item |

Smart Area Attack cost: a 150 v 150 order 90 ms (one-off); its upkeep, forced every step, averages 6.7 ms (worst 27 ms),
normally every 0.25 s and staggered. **Not yet run:** 50 / 250 / 500 units and the 10-minute battle (deferred until the
rules settle).

## Implemented, tested, provisional, unverified

- **Implemented and tested:** everything in the tables above.
- **Provisional (tuning):** every number in `AM_TUNE`, `AM_LEVELS`, `AM_CAP`, `SAA`, stance ranges. Dug craters (vehicle
  deaths) now dominate the visible aftermath.
- **Unverified:** real GPUs and phones (all measured headless); online play end to end (commands are wired, not run with a
  server); replay seeking with aftermath; the 500-unit case; the Windows app.

## Known limitations and risks

- Right-click in this game deselects (orders are on the left button); the drag was added without changing that.
- Old saves keep their permanent body and wreck marks; new deaths use the aftermath.
- A guest's copy does not carry the area of an order, so its assignment lines do not show.
- Aircraft have no stances (their own flight logic); stances are ground and naval units.
- A unit that finishes a manual or Smart Area attack walks back to base 3 minutes later (`releaseIdle`, existing rule),
  pending the owner's decision.
- Units on a move order never fire (RA1 rule, unchanged).
- The game server must run the same version for online battles (gameplay changed: Smart Area Attack, stances, a
  generic research `dmg` multiplier that no current upgrade uses).
- `world.js` fix affecting all units: a guarding unit chasing a target no longer re-anchors its guard spot.
