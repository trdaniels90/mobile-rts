# Performance: baseline `1e4e48c` against the Round 2 candidate

**Every figure here is headless Chromium drawing WebGL in software (SwiftShader) on a shared cloud container.** Frame rates are
far below any real PC and must not be read as desktop performance. The runs are matched (same script, map, armies, camera,
window 1366 x 768, zoom 2), so the comparison between the two columns is fair; the absolute numbers are not representative.
No physical PC was available: there is no hardware-accelerated evidence in this package, and input latency was not measured.

Scenario (`tests/aftermath-perf.js`): Copper Bluffs, two mixed armies attack-move through each other across the bridge; every 6 s
each side gets back what it lost (repeated reinforcements, sustained destruction in one place); then everyone is removed and the
field is left for 4 minutes. "long": 100 units for 10 minutes on open ground. "rebels": Rebels v Soviets at the bridge.

| Run | Build | fps | frame p50 / p95 / p99 / worst (ms) | sim step avg / p95 / p99 / worst (ms) | draw calls avg / p95 | peak ground marks | peak aftermath (retiring) | peak effects (particles) | JS heap MB | 4 min after: marks + aftermath |
|---|---|---|---|---|---|---|---|---|---|---|
| 50 | baseline | 7 | 149.9 / 283.2 / 299.9 / 350 | 0.19 / 0.7 / 1.9 / 36.7 | 39 / 43 | 819 | 0 (0) | 496 | 140 | 819 + 0 |
| 50 | candidate | 6.7 | 133.3 / 316.6 / 366.6 / 366.6 | 0.18 / 0.7 / 1.8 / 34 | 39 / 43 | 220 | 114 (1) | 446 | 175 | 220 + 5 |
| 100 | baseline | 6.6 | 149.9 / 300 / 400 / 400 | 0.35 / 1.5 / 3.6 / 23.7 | 50 / 94 | 1838 | 0 (0) | 615 | 170 | 1838 + 0 |
| 100 | candidate | 6.5 | 150 / 283.3 / 433.4 / 433.4 | 0.33 / 1.3 / 2.7 / 67.7 | 45 / 99 | 329 | 162 (4) | 576 | 135 | 329 + 7 |
| 250 | baseline | 5.1 | 150 / 350 / 383.4 / 383.4 | 0.83 / 3.6 / 5.9 / 38.1 | 53 / 99 | 3894 | 0 (0) | 928 | 200 | 3894 + 0 |
| 250 | candidate | 5.8 | 133.4 / 266.7 / 333.3 / 333.3 | 0.75 / 3.3 / 4.9 / 22.3 | 68 / 130 | 650 | 286 (18) | 835 | 205 | 650 + 9 |
| 500 | baseline | 4.6 | 183.4 / 366.7 / 450 / 450 | 1.58 / 6.9 / 10 / 74.7 | 107 / 207 | 7975 | 0 (0) | 1247 | 225 | 7975 + 0 |
| 500 | candidate | 4.3 | 216.7 / 383.4 / 450 / 450 | 1.43 / 6 / 10.2 / 43.3 | 112 / 266 | 1623 | 453 (41) | 1259 | 230 | 1623 + 21 |
| long | baseline | 9.9 | 99.9 / 166.6 / 250.1 / 400 | 1.11 / 2.9 / 5.3 / 122.6 | 99 / 127 | 26192 | 0 (0) | 920 | 247 | 26192 + 0 |
| long | candidate | 10.2 | 83.4 / 150 / 266.6 / 366.6 | 0.79 / 1.8 / 3 / 62.8 | 171 / 213 | 5954 | 292 (26) | 835 | 205 | 5954 + 8 |
| rebels | baseline | 6.9 | 149.9 / 266.7 / 283.3 / 283.3 | 0.38 / 1.7 / 3.3 / 37.2 | 52 / 83 | 2174 | 0 (0) | 589 | 178 | 2174 + 0 |
| rebels | candidate | 7.3 | 100.1 / 250 / 283.3 / 299.9 | 0.35 / 1.4 / 2.6 / 29.7 | 42 / 55 | 620 | 216 (7) | 563 | 169 | 620 + 8 |

Notes on reading the table:

- "Ground marks" are the permanent scorches, craters and (baseline only) baked wrecks and bodies. The baseline bakes every death into the ground for good; the candidate keeps deaths as timed items ("aftermath") that fade, so its count 4 minutes after is the number to compare.
- "Effects" is the live particle and effect list (smoke, fire, fragments, tracers, ragdolls).
- The simulation step worst case includes the first step after a reinforcement wave (many units pathing at once) in both builds.
- JS heap is Chromium's `usedJSHeapSize`, sampled at each measurement.

- The 50, 100, 250, 500 and Rebels runs were made just before the last two source fixes (a null check, and the fade sweep following the battle clock); the ten-minute candidate run was made after the null check, which it needed to finish. Neither fix changes per-frame work measurably, but the runs were not repeated.

## Smart Area Attack cost (headless Node, `tests/smart-attack.js` orderCost; `results/smart-attack.txt`)

| Armies | Order (median) | First review |
|---|---|---|
| 10 v 10 | 0.25 ms | |
| 25 v 25 | 0.75 ms | |
| 50 v 50 | 2.4 ms | |
| 100 v 100 | 8 ms | |
| 150 v 150 | 19 ms (first order of a battle about 46 ms) | 90 ms |

Upkeep (reassignment, the manager's pass every 0.25 s with 150 v 150 engaged): average about 5.6 ms, worst 19 ms (first review: 6.7 and 27).
These are Node on the same container, not a desktop; a typical desktop CPU is faster per core, but that was not measured.

Several engagements at once are covered functionally in `smart-attack.js` (ban scope, save/load with two engagements) and their upkeep is the manager figure above; a dedicated many-engagement benchmark was not written.

## Aftermath cost

`results/aftermath-budget.txt`: about 21 µs per candidate item (including the budget bookkeeping) over 57,600 candidates per level; the list never exceeded 1,500 items.
