# Red Horizon: Combat and Battlefield Update, Round 2 review package

Candidate for independent review. **Not merged, not deployed, not released.** Taylor makes every gameplay, visual and release
decision; this package is evidence for that decision, not a recommendation to ship.

Start with `ROUND-2-CHANGES.md` (every finding from the first review, what was done, where, the evidence and an honest status).
`PROMPT-for-reviewer.md` is a brief you can hand to an independent reviewer with this ZIP.

## Isolation

- Branch `claude/aftermath-smart-attack`, from baseline `1e4e48c`. Reviewed candidate `32e8deb`. Head: see `CHECKPOINT.txt`.
- Upstream (`claude/cross-platform-game-k2d9lb` at `a82a1384`, release 2026.12.12.5) was merged into the branch so the candidate
  is tested against the current three-faction game. The RA2 branch is untouched; no unfinished Rebel unit was brought in.
- **Pushes.** The repository is public on GitHub, so any push is a public push. Four commits (up to `267aa5cc`) were pushed to
  the development branch before the Round 2 brief said not to push publicly. Everything after that is local only and is
  delivered through this ZIP (full diffs and changed files included). Nothing went to `main`, to either build, to the game
  server or to the Windows app.

## What is in the package

| Path | What |
|---|---|
| `CHECKPOINT.txt` | Commits, how to reproduce every result, file hashes |
| `ROUND-2-CHANGES.md` | Findings-resolution matrix, changes by file, decisions for Taylor |
| `AUDIT.md` | Combat automation audit, updated: who commands a unit, every automatic system, stances |
| `PERFORMANCE.md`, `performance/` | Baseline against candidate, software-rendered, with raw JSON and frames |
| `diffs/from-32e8deb.diff`, `diffs/from-1e4e48c.diff` | Complete source diffs |
| `source/` | Every changed source file in full, plus `src/data.js` (unit and weapon definitions) |
| `tests/` | Every test script added or changed |
| `results/` | Raw output of every test |
| `screenshots/` | The implemented game at its default PC zoom (1366 x 768, zoom 2.5) |
| `recordings/` | MP4: the mouse controls and a Smart Area Attack; a time-lapse of the bridge fight and its clean-up |

## Results at a glance

| Area | Test | Result |
|---|---|---|
| Cosmetic isolation | `cosmetic-isolation.js` | PASS: identical checksums at off, Low, Standard, High in 7 scenarios |
| Budgets, bridges, water | `aftermath-budget.js` | PASS |
| Mouse scheme | `mouse-scheme.js` | PASS (27 checks) |
| Manual priority, rally, release | `manual-priority.js` | PASS (28 checks) |
| Smart Area Attack | `smart-attack.js` | PASS (including edge cases A to E and cost) |
| Stances | `stances.js` | PASS (20 checks) |
| Future units | `future-units.js` | PASS (7 synthetic units through every system) |
| Online security and fog | `online-commands.js` | PASS (18 checks, real server and two clients) |
| Replays | `replay-round2.js` | PASS (8 checks) |
| Saves | `save-round2.js` | PASS (old save in, mid-battle save, this save in the old build reported) |
| Earlier tests | `results/regressions.txt` | Most pass. `pc-controls` (1 timing row), `pc-sidebar` (2), `pc-buildings` (1) fail: read the file |

## Known limitations

- **No hardware performance evidence.** Everything in `PERFORMANCE.md` is headless Chromium drawing WebGL in software. It
  compares baseline with candidate fairly; it says nothing about frames per second on a real PC. Input latency was not measured.
- **No physical device testing.** iPhone testing is deferred by the brief; touch was checked in emulation only. The Windows app
  shell (Electron) was not run. Only Chromium was used.
- **Phone-to-phone online** (Supabase Realtime and WebRTC) could not be run from this sandbox. The dedicated-server path was run
  for real; both share the same host code for orders.
- **Smart Area Attack at 150 v 150** takes about 19 ms for the order (target was under about 16), and the first order of a
  battle about 46 ms while caches fill.
- **Replays after a jump** do not show soldiers' bodies and blood from before the point jumped to (each copy makes those from
  its own effects); wrecks, debris and scorches match the battle.
- **Shift-queued orders** do not exist in the game; not added.
- **A span destroyed under aftermath** is handled by rule but was not exercised on a real map (the test map has no breakable span).
- **The picture of a wreck for a unit without art** (a scrap heap) was not screenshotted.
- In headless Chromium the very first mouse press after the page loads is occasionally missed (seen once while making the
  pictures; the script retries). Not seen in the mouse tests. Worth a moment on a real PC.
- **Not every earlier test is clean** (`results/regressions.txt`). `pc-controls.js`: one keyboard-panning speed row fails on
  the candidate and passes on the baseline, at 7 frames a second under software rendering; this work does not touch panning,
  but that is unresolved until someone pans with W+A on a real PC. `pc-sidebar.js`: one check fails on the baseline too, one is
  a wall-clock queue count. `pc-buildings.js` and `ground-tiles.js` fail identically without this work.
- **A crash was found late** by the ten-minute performance run and fixed (see "Defects found during this round's own testing"
  in `ROUND-2-CHANGES.md`). It slipped past every scripted test, so long real games remain the most valuable check.

## Remaining risks

- The control-state rule touches Auto Dispatch, base defence and the Ally button. All are covered in `manual-priority.js`, but
  long real games are the real test, especially team games.
- The leash while answering fire changes how the player's Guard units chase (decision 3 in `ROUND-2-CHANGES.md`).
- Order validation is strict. A legitimate order with an unusual shape would be dropped silently; every command the game sends
  today was exercised by the existing online tests, but a future command with a nested list would need the validator widened.
- The game server must be redeployed with any release of this work (phones only use it when versions match).

## Concurrent development

- New units need no change to these systems (see `future-units.js`). A unit may add `aftermath: { ... }` to its definition to
  tune what it leaves; without it, defaults by armour class apply.
- New scripts must be added to `index.html`, `FILES` in `sw.js` and `server/headless.js` (already done for `aftermath.js` and
  `smartattack.js`).
- RA2 graphics: the aftermath draws through the same sprite paths as units, with a scrap-heap fallback when a model cannot be
  drawn burnt, so a new renderer needs no gameplay change. Not tested on the RA2 branch itself.
- New online commands: add the name to `COMMANDS` in `netcore.js`, and its numeric arguments to `CMD_NUM`.
