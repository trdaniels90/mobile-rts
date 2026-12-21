# Dynamic fog: plan for the expanded paired study of computer battles (Phase 2.15, item 8)

Status: **prepared, not run.** The request says run it once the visibility rules stabilise (after fog R3). The computer is measured, never
tuned: no AI or balance change follows from it without Taylor's decision. The 54-game R2 study is not a reason to rebalance anything.

## What it compares

- The same games (map, seed, lineup, starts, difficulties) on two checkouts: the classic-fog baseline (`rc/2.13`, 8c72c6da) and the fog
  tree under test (R3's final commit). Path finding's time budget is off the wall clock (`clockFix = 0`), so a tree plays the same game
  on every run; a difference between the trees is the fog's, not noise.
- Script: `tools/sim/fog-ai-study2.js` (resumable; `--analyze` writes the tables with sign tests by layout and by difficulty).

## The games (`--preset full`, the defaults)

| Layout | Maps | Lineups (each faction equally often), both starts | Difficulties | Seeds | Games |
|---|---|---|---|---|---|
| 1 v 1 | A Bridge Too Far, Three Crossings, Crossroads Village | allies v soviets, allies v rebels, soviets v rebels | Normal, Hard, Easy, Hard v Normal | 11, 23, 37 | 216 |
| 2 v 2 | Twin Lakes, Rivergate City | allies+soviets v rebels+allies, soviets+rebels v allies+soviets, rebels+allies v soviets+rebels | the same four | 11, 23, 37 | 144 |
| 3 v 3 | Lakeside, Berlin | allies+soviets+rebels v soviets+rebels+allies | the same four | 11, 23, 37 | 48 |
| | | | | | **408 a tree** |

"Hard v Normal": team A Hard against team B Normal, played from both starts (the difficulty moves with the team). Up to 30 minutes a game.

## Measures (per game; per team where it matters)

Decided (a winner within 30 minutes); minutes to the end; units and structures destroyed; credits harvested; units built; each team's
first enemy unit and structure destroyed; every side's statistics every 5 minutes; what is alive at the end; the same winner or not.

## How much it can see (power, sign test, 80% power, two-sided 0.05)

- From the R2 study, 39% of pairs disagree on "decided". A change of 10 points in the share of decided games needs about 300 pairs; the
  full 408 sees about 9 points overall, about 12 points in the 1 v 1 games alone (216), and only large changes (about 20 points) inside
  one difficulty (102 pairs).
- For a measure that differs in nearly every pair (units destroyed, credits): about 85 pairs to detect one tree ahead in 65% of pairs,
  about 190 pairs for 60%. Each difficulty stratum (102 pairs) sees a 65/35 split.
- Many measures and strata are tested: one p near 0.05 is a cue to look, not a result. The analysis says so.

## Run time (this container, 3 jobs; measured on the smoke games and the R2 study)

| Layout | Per game (30 min, about) | Games | At 3 jobs |
|---|---|---|---|
| 1 v 1 | 2.5 min (shorter when decided) | 216 | about 3 h |
| 2 v 2 | 5 min | 144 | about 4 h |
| 3 v 3 | 10 min | 48 | about 2.7 h |
| | | | **about 10 h a tree, 20 h for the pair** |

A shorter first pass (about 5 h for the pair): `--diffs normal,hard` (204 games a tree). The run stops at the shell's 2-hour limit in these
sessions: start the same command again and it carries on (finished games are skipped).

## Commands

```bash
node tools/sim/fog-ai-study2.js <baseline-tree> --out base.jsonl --jobs 3
```

```bash
node tools/sim/fog-ai-study2.js <fog-tree> --out fog.jsonl --jobs 3
```

```bash
node tools/sim/fog-ai-study2.js --analyze base.jsonl fog.jsonl > fog-ai-study2.md
```

Every run inside the network jail with the safeguard: `python3 tools/sim/netjail.py --mode ns -- env NODE_OPTIONS="--require $PWD/tools/sim/no-public.js" node ...`.

Smoke test done (Phase 2.15): `--preset smoke` (one game per layout, Hard v Normal, 3 minutes) on the baseline and R2 (38a0971a); all
three ran, the difficulties reached each side, and `--analyze` paired them.
