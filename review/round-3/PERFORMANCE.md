# Performance, Round 3: baseline, upstream and the final candidate

**Every figure is software-rendered.** Headless Chromium draws WebGL on the CPU (SwiftShader) in a shared 4-core cloud container.
Frame rates are far below any real PC and say nothing about desktop performance; no physical PC or GPU was available, and input
latency was not measured. What the numbers are good for is comparing the three checkouts with each other.

**Like for like:** one script (`tests/aftermath-perf.js`, the candidate's copy) drove all three checkouts with identical settings:
Copper Bluffs, two mixed armies attack-moving through each other across the bridge, every 6 s each side gets back what it lost,
window 1366 x 768 at scale 1, zoom 2, camera on the bridge, AI off, map explored; then every unit is removed and the field is left
for 4 minutes. The runs were made one after another, nothing else running, all after the last source change of the round
(commit in `CHECKPOINT.txt`). No intermediate build appears in this table. "long" is 200 units for 5 minutes (the prolonged,
reinforced battle). Battles are not seeded identically across checkouts (different code makes different battles), so small
differences are noise; one run each.

| Units | Build | fps | frame ms p50 / p95 / p99 / worst | sim step ms avg / p95 / p99 / worst | draw calls avg / p95 | peak ground marks | peak aftermath (fading) | peak effects | JS heap MB | 4 min after: marks + aftermath |
|---|---|---|---|---|---|---|---|---|---|---|
| 50 | baseline `1e4e48c` | 5.8 | 150 / 283.3 / 316.7 / 316.7 | 0.16 / 0.7 / 2.1 / 27.8 | 40 / 45 | 547 | 0 (0) | 357 | 135 | 547 + 0 |
| 50 | upstream `a82a1384` | 5.6 | 166.6 / 283.3 / 316.7 / 316.7 | 0.15 / 0.6 / 1.8 / 39.2 | 48 / 77 | 536 | 0 (0) | 292 | 134 | 536 + 0 |
| 50 | candidate | 5.2 | 166.8 / 333.3 / 350 / 350 | 0.16 / 0.8 / 1.8 / 28 | 42 / 53 | 30 | 187 (11) | 413 | 142 | 30 + 5 |
| 100 | baseline `1e4e48c` | 5.5 | 166.6 / 283.3 / 350 / 350 | 0.24 / 1.1 / 2.7 / 27.9 | 51 / 89 | 997 | 0 (0) | 591 | 114 | 997 + 0 |
| 100 | upstream `a82a1384` | 5 | 200 / 300 / 300 / 300 | 0.28 / 1.4 / 3 / 20.4 | 46 / 81 | 1118 | 0 (0) | 626 | 130 | 1118 + 0 |
| 100 | candidate | 5.1 | 183.3 / 283.4 / 383.3 / 383.3 | 0.23 / 1.1 / 2.1 / 45.9 | 45 / 63 | 50 | 244 (21) | 591 | 165 | 50 + 7 |
| 250 | baseline `1e4e48c` | 4.8 | 200 / 349.9 / 366.7 / 366.7 | 0.58 / 2.9 / 5 / 56.8 | 54 / 103 | 2527 | 0 (0) | 833 | 167 | 2527 + 0 |
| 250 | upstream `a82a1384` | 4.5 | 216.7 / 300.1 / 350 / 350 | 0.62 / 3.2 / 5.7 / 43 | 55 / 85 | 2372 | 0 (0) | 894 | 155 | 2372 + 0 |
| 250 | candidate | 4.1 | 250 / 333.3 / 350 / 350 | 0.5 / 2.5 / 3.9 / 20.5 | 80 / 115 | 60 | 328 (36) | 832 | 164 | 60 + 9 |
| 500 | baseline `1e4e48c` | 4.1 | 266.6 / 366.7 / 433.3 / 433.3 | 1.04 / 5.5 / 7.7 / 52.9 | 61 / 105 | 4378 | 0 (0) | 1256 | 202 | 4378 + 0 |
| 500 | upstream `a82a1384` | 4 | 233.4 / 366.7 / 449.9 / 449.9 | 1.13 / 6.1 / 8.7 / 56.6 | 83 / 139 | 4483 | 0 (0) | 1299 | 170 | 4483 + 0 |
| 500 | candidate | 3.9 | 266.6 / 366.7 / 400 / 400 | 0.96 / 4.8 / 6.8 / 37.3 | 62 / 101 | 102 | 550 (65) | 1193 | 169 | 102 + 13 |
| long | baseline `1e4e48c` | 8 | 116.6 / 233.4 / 316.7 / 350 | 1.15 / 3.2 / 5.2 / 69.3 | 54 / 80 | 13998 | 0 (0) | 1041 | 231 | 13998 + 0 |
| long | upstream `a82a1384` | 8.6 | 100 / 216.7 / 299.9 / 316.6 | 1.15 / 3.2 / 5.1 / 33.5 | 54 / 83 | 15236 | 0 (0) | 1100 | 220 | 15236 + 0 |
| long | candidate | 7.7 | 116.7 / 250 / 333.3 / 350 | 0.93 / 2.1 / 3.5 / 63.2 | 106 / 172 | 115 | 430 (52) | 1048 | 203 | 115 + 16 |

## What the table shows

- **Simulation cost:** the candidate's average simulation step is the same or lower than both others at every size (0.96 against 1.04 and 1.13 ms at 500 units; 0.93 against 1.15 in the long battle), and its p95 and p99 are lower from 100 units up. Worst steps are single spikes (path requests after a reinforcement wave) and vary run to run in all three.
- **Draw calls:** the candidate makes **more** draw calls in the bigger and longer battles: 80 against 54 and 55 at 250 units, and 106 against 54 in the five-minute battle (p95 172 against about 80). The reason is that deaths and weapon scars are now separate items drawn each frame instead of paint baked into the ground. At 50, 100 and 500 units it is within the others' range. On a real GPU this is the figure to watch; it is the main cost of this work.
- **Frame rate:** under software rendering the three are within about 15% of each other at every size, with the candidate the lowest at 250 units (4.1 against 4.5 and 4.8 fps) and in the long battle (7.7 against 8.0 and 8.6). Because the renderer runs on the same CPU as everything else, these figures mix GPU and CPU work and cannot say what a real PC would do.
- **What is left behind:** baseline and upstream end the five-minute battle with 14,000 to 15,000 permanent marks; the candidate with 115, plus 16 items still fading.
- **Memory:** JS heap peaks are within the same range in all three (135 to 231 MB).

Reading the table:

- "Ground marks" are painted into the ground for good. Baseline and upstream bake every wreck, body, scorch and crater; the candidate keeps deaths and weapon scars as timed items ("aftermath") and paints only craters that dig, ruins and burnt trees.
- "Aftermath (fading)": live items at the peak, and how many of them were fading out at that moment.
- "4 min after" is what the battle leaves behind for the rest of the match.
- Cleanup cost: the aftermath sweep runs twice a second inside the simulation step, so it is inside the "sim step" columns; `results/aftermath-budget.txt` puts one candidate item at about 20 microseconds including the budget bookkeeping.
- JS heap is Chromium's `usedJSHeapSize` at each sample (garbage collection makes it jumpy). GPU memory was not measured (software rendering has none); the private build's readout estimates texture memory on a real PC.
- The worst simulation step in every build is the step after a reinforcement wave, when many units ask for paths at once.

## Smart Area Attack (`tests/saa-perf.js`, raw output `results/saa-perf.txt`)

Node on the container's CPU, no drawing. One simulation step has 33 ms at 30 steps a second.

```
attackers x targets | assigned | order cold ms | order warm ms (median of 9, worst) | upkeep pass ms avg / p95 / worst (passes) | whole step ms p50 / p95 / worst | targets destroyed in 30 s
12 x 8 | 12 | 2.09 | 0.32 (0.55) | 0.16 / 0.38 / 2.02 (112) | 0.26 / 0.74 / 74.41 | 8
40 x 20 | 40 | 1.46 | 1.18 (1.45) | 0.43 / 0.81 / 1.92 (112) | 1.08 / 1.98 / 67.18 | 20
100 x 40 | 100 | 5.72 | 3.66 (4.95) | 0.97 / 1.81 / 2.19 (112) | 2.38 / 4.75 / 66.27 | 37
200 x 60 | 200 | 19.65 | 14.85 (18.86) | 1.96 / 3.59 / 5.74 (112) | 4.90 / 9.67 / 114.00 | 60
300 x 100 | 300 | 28.27 | 22.33 (26.52) | 3.46 / 5.83 / 7.72 (112) | 7.64 / 12.22 / 91.62 | 100
four engagements at once (4 x 40 attackers on 4 x 20 targets, 30 s): 4 engagements; the four orders 5.30 ms together; upkeep pass 1.09 ms on average, worst 2.31; whole step 4.12 ms on average, p50 3.68, p95 6.72, worst 73.69
the same armies sent by attack-move instead (no engagement): orders 0.53 ms; upkeep pass 0.03 ms on average, worst 0.08; whole step 3.85 ms on average, p50 3.47, p95 5.43, worst 98.58
the score table never outlives its pass (saaMemo is empty after every order, at every size): yes; the staleness cases themselves (research, veterancy, a target changing) are in saa-timing.js
PASS
```

- **Cold** is the first order in a fresh runtime (nothing compiled). **Warm** is the same order given again. There is no cache between orders: each order and each upkeep pass builds its own score table and drops it, so "warm" measures compiled code, not remembered scores, and nothing can go stale (`saa-timing.js` checks research and veterancy changes between passes).
- **Upkeep** is the manager's pass every 0.25 s while an engagement runs; it includes reassignment when a target dies.
- **Assignment latency** as the player sees it is the order time: the units have their targets in the same step the order is given.
- The "whole step" worst case is the first step, when every unit asks for a path; the attack-move row shows the same spike without Smart Area Attack.

## What needs a real PC

Frame rate and frame-time spikes with a GPU, GPU memory, whether up to 360 extra scar pictures matter, the feel of the trim when changing the setting, and anything about input latency. The private test build shows all of these on its readout.
