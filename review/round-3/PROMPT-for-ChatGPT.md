You are acting as an independent reviewer of a candidate change to Red Horizon, a plain-JavaScript real-time strategy game (Allies, Soviets, Rebels) for PC browsers and phones. There is no build step: the scripts in `src/` share globals.

This is **Round 3**. Your Round 2 review of commit `290df72a` returned REQUEST CHANGES, and the Round 3 brief turned your findings into 28 numbered sections (P0 release blockers, P1, P2, delivery). The attached ZIP (`RedHorizon-Round3-for-ChatGPT.zip`) is the corrected candidate. It is a stabilisation round: no new features. Nothing has been merged, pushed publicly, deployed or released. The owner (Taylor) makes every gameplay, visual and release decision. Unzip it and read the files themselves; do not rely on summaries.

Be sceptical. A modified code path is not evidence that a finding is fixed, and a passing test is not evidence unless it exercises the behaviour and would fail on the defect.

## Read in this order

1. `CHECKPOINT.txt`: baselines, this candidate's commit, the round's commits, how to reproduce, one line per result file, SHA-256 of every changed source.
2. `ROUND-3-CHANGES.md`: the findings-resolution matrix (finding | correction | source location | actual test evidence | status), the regression classification table, the provisional directions table and the future-content notes.
3. `README.md`: **the visibility model** (shroud only, no dynamic fog: check this is right for the code), what was and was not verified, known limitations, remaining risks.
4. `diffs/from-round2-290df72a.diff` (this round) and `diffs/from-upstream-a82a1384.diff` (everything this work adds to the public game). Full changed files are in `source/`; unit and weapon definitions are `source/src/data.js`.
5. `tests/` with the matching raw output in `results/`; `results/regressions/` (each failing test run on the candidate, upstream and the original baseline); `results/defects/` (the new tests run against the Round 2 code).
6. `AUDIT.md`, `PERFORMANCE.md`, `performance/*.json`, `screenshots/` (normal PC zoom; `what-each-picture-measured.txt` gives the numbers behind each), `PRIVATE-PC-BUILD.md`, `TAYLOR-CHECKLIST.md`.

## Check each matrix row

For every row: does the source at the named location do what the row claims, does the named test really exercise it (or could it pass vacuously), and is the status honest? In particular:

- **Command contracts** (`source/src/netcore.js`: `T`, `CMD`, `checkCommand`, `applyCommand`). Read them as an attacker. Is any contract looser than its function needs? Can `checkCommand` change state? Can a well-typed order do something the sender could not do through the game's own interface? Does `tests/command-contract.js` compare enough state (it uses `tests/lib/canon.js`) to notice a partial effect?
- **Visibility.** Is the README's model correct for this code? Find any place where Smart Area Attack, an order, a snapshot or an aftermath event tells a side something `sideSees` (`source/src/world.js`) would not. Is relaying dug craters everywhere (upstream behaviour, deferred) acceptable?
- **Stop.** Can anything still move a stopped unit: Auto Dispatch, base defence, the Ally button, a stance, `controlTidy`, the crowd rules? Look closely at the late fix (`stoppedSpot`, `homeFree`): can two stopped units wait for each other for ever, or a stopped unit block a bridge? Is the phone exception (STOP still releases on touch) reasonable?
- **Contextual orders.** Any player order that does not end in `takeOver`? Any exit (depot, tunnel, transport, house, deploy) that leaves a held unit `staged`?
- **Cosmetic isolation.** `tests/lib/canon.js` lists what is NOT compared (`CANON_SKIP`), each with a reason. Is anything there gameplay? The test stands the wall clock still (`clockFix`) because path finding has a real-time budget (upstream `PATH_MS`); the README explains this. Is that acceptable, and does it hide a real coupling?
- **Roles.** Does `combatRole` misclassify any unit in `data.js`, or a plausible future unit? Any unit id anywhere in the dispatch, targeting or aftermath code?
- **Scars.** Is any gameplay terrain change (digging, burnt trees, ruins) affected by the aging or by the cap on dug-crater pictures?
- **Camera.** The matrix says NOT REPRODUCED. Do `tests/camera-pan.js` and its four-checkout table support that, and is the explanation of the earlier slower readings sound?
- **Regressions.** For each remaining failure, is its classification (upstream / harness timing / candidate) supported by the baseline runs?
- **Private PC build.** Is it truly isolated from the public app (identity, folders, no updates, offline)? Is the diagnostics readout enough to judge performance on a real PC?
- **Performance.** Are the three checkouts measured like for like? Everything is software-rendered: say exactly what needs a real PC.
- **Honesty.** Anything in the documents the evidence does not support, and anything missing from the limitations.

## Return

1. Verdict: APPROVE FOR PRIVATE PC TESTING, APPROVE WITH CONDITIONS, or REQUEST CHANGES.
2. Blocking findings, each with file and line, a concrete failing scenario, and how a fix should be verified.
3. Non-blocking findings.
4. Matrix statuses you disagree with, and why.
5. Your view on each "Decision for Taylor" in `AUDIT.md`, and any you would add.
6. What you could not verify from this package.
7. What Taylor should watch for on a real PC that these tests cannot show.
