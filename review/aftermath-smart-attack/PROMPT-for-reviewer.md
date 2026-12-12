# Prompt for an independent reviewer

You are reviewing a candidate change to **Red Horizon**, a plain-JavaScript real-time strategy game (no build step, no
framework: `index.html` loads the scripts in `src/` in order and they share globals). It runs in browsers, on phones and as
a Windows app. Online battles are host-authoritative: one machine (a phone or a Node game server) runs the simulation and
sends snapshots; the others send orders.

The attached zip holds everything you need (you have no repository access):

- `README.md`: what was built, the decisions, results, limitations. **Read it first.**
- `AUDIT.md` and `ui/`: the audit of the game's existing combat automation, the owner's open decisions, mockups of the PC
  Auto Dispatch button.
- `diff.patch`: the complete code change (`git diff 1e4e48c 32e8deb`, code and tests).
- `src/`: the changed and new source files in full at the candidate (`aftermath.js` and `smartattack.js` are new;
  `world.js` is the simulation, `ui.js` input and drawing, `netcore.js` online orders, `data.js` unit stats and `WARHEADS`
  for reference).
- `tools/sim/`: the test scripts; `results/`: their latest output and a performance run against the baseline.
- `CLAUDE.md` and `NOTES-section.md`: the project's rules and the feature notes.

The change has three parts:

1. **Battlefield aftermath** (`aftermath.js`, looks only): instead of baking every wreck and body into the ground for good,
   deaths roll for short-lived items with caps.
2. **Smart Area Attack** (`smartattack.js`, gameplay): right-drag a box over enemies; the selected units share the targets
   out by real weapon effectiveness, avoid overkill, and stay committed with hysteresis.
3. **Combat stances** (`world.js` `setStance`, gameplay): Guard (default, unchanged), Aggressive, Hold Position, Hold Fire,
   and the automatic systems (Auto Attack, base defence) leaving Hold units alone.

Please answer, citing file and line (or function) for each point:

1. **Simulation correctness.** Can any of this change battle outcomes other than through the orders it gives (shared state,
   `Math.random`, ordering)? Is `saaStep` deterministic for a given state? Does `aftermath.js` touch gameplay state or the
   gameplay random stream?
2. **Online and replays.** Guests send `commandAreaAttack(units, targets)` and `setStance(units, stance)`; the host filters
   them (`applyCommand`, `saaEligible`). Can a guest learn or exploit anything it should not (fogged targets, camouflaged
   units, other players' units)? Do aftermath items relayed as `amSpawn` behave correctly for guests and replay seeking?
3. **Fog fairness.** Is any information hidden from the ordering side used in scoring or assignment?
4. **Scoring.** Are the effectiveness numbers right for this combat model (`WARHEADS`, `canHit`, `canTarget`, `wRange`,
   veterancy, research)? Cases where the assignment is clearly worse than the attack-move it replaces? Are the `SAA` constants
   sensible?
5. **Termination and loops.** Can a unit oscillate between targets, get stuck, or chase across the map, under Smart Area
   Attack or any stance (especially Aggressive's leash and the guard-spot fix in `followPath`)?
6. **Stances.** Do Hold Position and Hold Fire hold in every path that can make a unit fire or move: the think loop, `engage`,
   second weapons, retaliation in `damage`, base defence, Auto Attack, scrambles, the Ally button? Anything that slips through?
7. **Performance.** `commandAreaAttack` is greedy over units x targets; `saaManage` runs every 0.25 s. Bounded for 500 units?
   Anything per frame in `amDraw` or `drawArea` too costly?
8. **Saves.** `G.aftermath`, `u.order.area`, `u.cstance` are saved as plain data. Risks loading saves from before the change,
   or a save made with it in an older build?
9. **Input.** Can the right-drag fire by accident (sidebar, minimap, a click-and-wobble)? Are touch screens unchanged?
10. **The owner's open decisions** (end of `AUDIT.md`): do you agree with the recommendations?
11. **Anything you would block the change for**, and anything you would tune before release.

Separate what you verified by reading the code from what you infer. Rank findings by severity (blocker, should fix, minor).
