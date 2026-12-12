# Prompt for an independent reviewer

You are reviewing a candidate change to **Red Horizon**, a plain-JavaScript real-time strategy game (no build step, no
framework; `index.html` loads the scripts in `src/` in order and they share globals). The game runs in browsers, on phones and
as a Windows app, and online battles are host-authoritative: one machine (a phone or a Node server) runs the simulation and
sends snapshots; the others send orders.

The change has two parts:

1. **Battlefield aftermath** (`src/aftermath.js`, looks only): instead of baking every wreck and body into the ground for
   good, deaths roll for short-lived items (bodies, blood, gibs, gear, wrecks, burning wrecks, scorch, debris) with caps.
2. **Smart Area Attack** (`src/smartattack.js`, gameplay): drag with the right mouse button over enemies; the selected units
   share the targets out by real weapon effectiveness, avoid overkill, and stay committed with hysteresis.

Read, in this order: `review/aftermath-smart-attack/README.md` (what was built, the decisions, results, limitations),
then the diff between the baseline and candidate commits it names (`git diff <baseline> <candidate>`), then the two new
files in full, then the touched lines of `src/world.js`, `src/ui.js`, `src/art.js` and `src/netcore.js`.
`CLAUDE.md` and `docs/NOTES.md` (section "Battlefield aftermath and Smart Area Attack") give the project's rules.

Please answer, with file and line references:

1. **Correctness of the simulation.** Can Smart Area Attack change the outcome of a battle in ways other than through the
   orders it gives (for example by mutating shared state, or through `Math.random`)? Is `saaStep` deterministic for a given
   game state? Does anything in `aftermath.js` touch gameplay state or the gameplay random stream?
2. **Online and replays.** Guests send `commandAreaAttack(units, targets)`; the host filters with `applyCommand` and
   `saaEligible`. Can a guest learn or exploit anything it should not (targets in fog, enemies' camouflaged units, other
   players' units)? Do aftermath items relayed as `amSpawn` decals behave correctly on guests and in replay seeking?
3. **Fog fairness.** Is any information hidden from the ordering side used in scoring or assignment?
4. **Scoring.** Are the effectiveness numbers right for this game's combat model (`WARHEADS`, `canHit`, `canTarget`,
   `wRange`, veterancy, research)? Do you see cases where the assignment is clearly worse than the plain attack-move it
   replaces (for example clustering, a target nobody can reach, long travel)? Are the thresholds (`SAA` constants) sensible?
5. **Termination and loops.** Can a unit oscillate between targets, get stuck forever, or chase across the map? Is the
   completion policy (hold position when nothing is left) clear and safe?
6. **Performance.** `commandAreaAttack` is greedy over units x targets; `saaManage` runs every 0.25 s. Is the cost bounded
   for 500 units? Is anything per frame in `amDraw` or `drawArea` too costly?
7. **Saves.** `G.aftermath` and `u.order.area` are saved as plain data. Any risk when loading saves from before the change,
   or loading a save made with the change into an older build?
8. **Input.** Right-click previously only deselected. Can the new drag fire by accident (sidebar, minimap, a
   click-and-wobble)? Are phones and touch screens left unchanged?
9. **Anything else** you would block the change for, and anything you would tune before release.

Separate what you verified by reading or running code from what you infer. The tests are runnable with Node and Playwright
(`node tools/sim/smart-attack.js <repo>`, `node tools/sim/area-attack-ui.js <repo>`, `node tools/sim/aftermath-perf.js <repo> 100 90`).
