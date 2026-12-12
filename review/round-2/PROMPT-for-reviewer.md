# Prompt for an independent reviewer (Round 2)

You are reviewing a candidate change to Red Horizon, a plain-JavaScript real-time strategy game (Allies, Soviets, Rebels) for
PC browsers and phones. This is the second round. The first review of commit `32e8deb` returned REQUEST CHANGES. The attached
ZIP is the corrected candidate. Nothing has been merged or released; the owner (Taylor) decides.

Please be sceptical. A code path having been modified is not evidence that a finding is fixed.

## What to read, in order

1. `ROUND-2-CHANGES.md`: the findings-resolution matrix. Each row names the source location and the test that is claimed as
   evidence, with a status.
2. `README.md`: what was and was not verified, limitations, risks.
3. `diffs/from-32e8deb.diff` (this round) and `diffs/from-1e4e48c.diff` (everything). Full files are in `source/`.
4. `tests/` and the matching raw output in `results/`.
5. `AUDIT.md`, `PERFORMANCE.md`, `screenshots/`, `recordings/`.

## What to check

For each row of the matrix, answer: does the source at the named location do what the row says, does the named test actually
exercise it (or could it pass vacuously), and is the status honest? In particular:

- **Cosmetic isolation.** Is there any remaining path from a looks-only setting to game state (`Math.random`, damage, terrain,
  blocking, targeting, timers)? Is the checksum in `cosmetic-isolation.js` wide enough to catch one?
- **Budgets.** Can any sequence of spawns exceed a cap, including items that are fading? Any scan of the whole list per spawn?
- **Mouse scheme.** Do both schemes go through the same command functions? Can a right-drag from the HUD, a drag over nothing,
  a lost focus or Esc leave an order behind? Is touch truly unchanged?
- **Manual priority.** Find any automatic system that can still move a unit whose state is `manual` or `reserve`. Check the
  transitions written above `playerHeld` in `src/world.js` against the code.
- **Stances.** Any movement on Hold Position or shot on Hold Fire that the player did not order?
- **Online.** Read `applyCommand` and `fairTarget` in `src/netcore.js` as an attacker would. Can a client order another side's
  units, target something it was never shown, learn hidden state from snapshots or aftermath events, or crash the host?
- **Replays and saves.** Anything that accumulates across seeks? Any new field that an old save would lack and the code reads
  without a default?
- **Future units.** Any unit id, faction name or hard-coded list in `smartattack.js`, `aftermath.js` or the control-state code?
- **Performance.** Are the comparisons like for like? Note that all figures are software-rendered; say what would need a real PC.
- **Honesty.** Anything in the documents that the evidence does not support, and anything missing from the limitations.

Also list the "Decisions for Taylor" you would add, and say whether any of the listed ones is really a defect.

## What to return

- A verdict: APPROVE, APPROVE WITH CONDITIONS, or REQUEST CHANGES.
- Blocking findings (with file and line, a concrete failing scenario, and how to verify a fix).
- Non-blocking findings.
- Which matrix statuses you disagree with, and why.
- What you could not verify from the package.
