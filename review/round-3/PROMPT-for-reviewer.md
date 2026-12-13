# Prompt for an independent reviewer (Round 3)

You are reviewing a candidate change to Red Horizon, a plain-JavaScript real-time strategy game (Allies, Soviets, Rebels)
for PC browsers and phones. This is the third round. Round 2 (commit `290df72a`) returned REQUEST CHANGES; its findings
are the numbered sections of the Round 3 brief, which `ROUND-3-CHANGES.md` answers one by one. Nothing has been merged,
pushed publicly, deployed or released. The owner (Taylor) decides.

Please be sceptical. A changed code path is not evidence that a finding is fixed, and a passing test is not evidence
unless it would fail on the defect.

## What to read, in order

1. `CHECKPOINT.txt`: commits, what was run, file hashes.
2. `ROUND-3-CHANGES.md`: the findings-resolution matrix (finding, correction, source location, test evidence, status).
3. `README.md`: the visibility model, what was and was not verified, limitations, remaining risks.
4. `diffs/from-round2-290df72a.diff` (this round) and `diffs/from-upstream-a82a1384.diff` (everything this work adds to
   the public game). Full files are in `source/`; unit and weapon definitions are `source/src/data.js`.
5. `tests/` with the matching raw output in `results/`. `results/defect-demonstrations.txt` lists the tests that were
   run against the defective code and failed there.
6. `AUDIT.md`, `PERFORMANCE.md`, `screenshots/`, `PRIVATE-PC-BUILD.md`, `TAYLOR-CHECKLIST.md`.

## What to check

- **Command contracts** (`source/src/netcore.js`: `T`, `CMD`, `checkCommand`, `applyCommand`). Read it as an attacker.
  Is there a command on `COMMANDS` whose contract is looser than the function needs? Can `checkCommand` itself change
  state? Can a well-typed order still do something its sender could not do through the game's own interface? Does
  `command-contract.js` compare enough state to notice a partial effect?
- **Visibility.** Is the README's description of the model right for this code base? Find any place where Smart Area
  Attack, an order, a snapshot or an aftermath event tells a side something `sideSees` would not.
- **Stop.** Can anything move a stopped unit: Auto Dispatch, base defence, the Ally button, the three-minute rule for
  aircraft, a stance, `controlTidy`? Is the phone exception (STOP releases) reasonable?
- **Contextual orders.** Any player order that does not end in `takeOver`? Any exit (depot, tunnel, transport, house,
  deploy) that leaves a held unit `staged`?
- **Cosmetic isolation.** `tests/lib/canon.js` lists what is NOT compared (`CANON_SKIP`) with a reason each. Is anything
  on that list gameplay? The test stands the wall clock still (`clockFix`); the README says why. Is that acceptable, and
  is the underlying real-time path budget a concern for this change?
- **Roles.** Does `combatRole` misclassify any unit in `data.js`, or any plausible future unit?
- **Scars.** Is any gameplay terrain change (digging, burnt trees, ruins) affected by the aging or the picture cap?
- **Camera.** The matrix says NOT REPRODUCED. Do `camera-pan.js` and its four-checkout table support that?
- **Regressions.** For each remaining failure, is the classification (upstream / harness / candidate) supported by the
  baseline run in `results/regressions/`?
- **Performance.** Are the three checkouts measured like for like? Everything is software-rendered: say what needs a
  real PC.
- **Honesty.** Any status in the matrix the evidence does not support; anything missing from the limitations.

## What to return

- A verdict: APPROVE FOR PRIVATE PC TESTING, APPROVE WITH CONDITIONS, or REQUEST CHANGES.
- Blocking findings (file and line, a concrete failing scenario, how to verify a fix).
- Non-blocking findings.
- Matrix statuses you disagree with, and why.
- What you could not verify from the package.
- Anything Taylor should look for on a real PC that these tests cannot show.
