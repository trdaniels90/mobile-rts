# Combat automation audit, Round 3 state (Red Horizon, 2026-12-13)

The Round 2 audit with a Round 3 section in front. Where they disagree, this section is the current state; the earlier
text follows unchanged.

## Round 3: who commands a unit (changes only)

`unitControl(u)` in `src/world.js` is unchanged: `lifecycle`, `manual`, `reserve`, `auto`. What changed is which events
move a unit between them. `takeOver(u, from)` is still the one function that makes a unit the player's.

| Event | Round 2 | Round 3 |
|---|---|---|
| Stop | auto, staged, walks back to the base | **manual, stays where it stands** (a guard anchor on the spot). Ore Trucks resume work; aircraft return to their pad (auto) as before; a unit on a depot pad frees the pad; the computer's units keep the old behaviour |
| Release (R) | auto | unchanged, and now the **only** way back to automatic management |
| Repair at a depot, ordered by the player | came off the pad as auto, staged (could leave with the next wave) | **manual**: waits beside the depot. The computer's own repairs pass `byPlayer = false` and stay auto |
| Through a Rebel tunnel | came out auto | **manual**, stance restored |
| Loaded into a transport and unloaded | came out with the default stance | stance restored (`cst` on the cargo record), control taken by the unload order |
| Deploy / pack up, unload order | not a take-over | `takeOver` |
| Rally point cleared | units already there went back to auto | **only units produced afterwards**; those already there stay reserve |
| Touch STOP button (phones) | stop and auto | stop, then release (`ui.js`): the same result as before, because phones have no Release button. A decision for Taylor |

## Round 3: every automatic system and what it takes

| System | Takes | Never takes |
|---|---|---|
| Auto Dispatch waves (`launchGroups`) | staged units whose role is combat (`offensive(u)`) | manual, reserve, hold stances, transports, support units, lifecycle units |
| Attack-move-all (`launchAll`) | the same | the same |
| Release with Auto Dispatch on | sends combat units out now | transports and support units wait at the base |
| Base defence (`defendBase`) | auto units near the base | manual, reserve, hold stances |
| Smart Area Attack upkeep (`saaManage`) | units in that engagement | anything the player has since ordered elsewhere; in a mixed order, non-combat units are left out of the order itself |
| The computer's planner (`ai.js`) | its own units, all of them (roles are not applied to AI sides) | nothing of the player's |

Roles come from the unit's definition (`combatRole(def)`, world.js:7764): an explicit `role`, else transport if it carries
units, support if it is a radar, command aura, engineer, harvester, deployer or seizer, combat if it has a weapon, a
demolition charge or flies, else none. No unit id appears in the dispatch, targeting or aftermath code.

## Round 3: visibility

The game has shroud only: `G.fog[side]` marks the ground a side has uncovered, it never closes again and allies share it.
There is no dynamic fog; an enemy on uncovered ground is always shown. Hidden on uncovered ground: camouflaged
structures, submerged submarines, a Convoy Screen (until `exposed`), and the crew inside a crewed post. One function,
`sideSees(side, e)` (world.js:2614), is that rule, and these all use it: a guest's order targets (`fairTarget`,
netcore.js:273), Smart Area Attack's target list (`saaEligible`, smartattack.js:53), and what the host sends. The local
player in single player goes through the same `saaEligible`.

## Round 3: decisions for Taylor

1. Phones: STOP still releases (no Release button there). Keep, or add a Release control on touch later?
2. Aircraft: Stop still sends them to their pad as automatic units. Keep?
3. A selection made only of armed transports given a Smart Area Attack still takes part (they are the only attackers).
4. The Sentinel is classed as combat (it has a weapon). Right?
5. Weapon scorches and small craters now fade (1.5 to 5 minutes). Craters that dig the ground stay for good, three
   pictures at most per two-cell patch. Lives and caps are in `AM_TUNE` / `AM_CAP`.
6. Dug craters are still sent to an online guest wherever they fall, as upstream does (the ground must match). They could
   be held back until the guest uncovers the ground; that is a change to upstream's terrain relay, not made here.
7. Path finding's real-time budget (`PATH_MS`, upstream) makes a battle depend on how busy the machine is. It only
   matters for exact replays of a simulation; the host decides everything online. Left as it is.

---

# Combat automation audit, Round 2 state (Red Horizon, 2026-12-12)

This is the first-round audit with a Round 2 section in front. Where the two disagree, this section is the current state; the
original text follows unchanged so the reviewer can see what was found and what became of it.

## Round 2: who commands a unit

Every unit has exactly one control state, `unitControl(u)` in `src/world.js` (the block above `commandMove`):

| State | Meaning | Who may move it |
|---|---|---|
| `lifecycle` | Ore Trucks, scripted units, transports, parachutists, units inside a house | Their own job only |
| `manual` | The player gave it an order (`u.manual`) | The player, until Stop or Release |
| `reserve` | It came out of a building whose rally point the player set (`u.reserve`) | The player, until the rally point is cleared or Release |
| `auto` | Everything else (`u.staged`: waiting for the next wave) | Auto Dispatch, base defence, the Ally button |

Transitions (all in one place in the code, checked once a second by `controlTidy` so the flags cannot contradict each other):

| Event | New state |
|---|---|
| New unit, no rally point | auto, staged |
| New unit, the player's rally point | reserve |
| Any direct order (`takeOver`) | manual |
| Stop | auto, staged, returns to base (as before; see decision 4) |
| Release to Auto Dispatch | auto: waits at the base if Auto Dispatch is off, goes out now if it is on; a unit on a hold stance is released but stays put |
| A hold stance | state kept; the stance alone keeps it out of every automatic movement |
| Aircraft idle 3 minutes after a manual strike | auto, on its pad (rearm, landing and repair always apply) |
| The computer's units | always auto |

The old rule that returned any manually ordered ground unit to the base after about three minutes (`releaseIdle`) is gone for
ground units. Evidence: `tests/manual-priority.js`, `results/manual-priority.txt` (ten-minute bridge hold with Auto Dispatch on).

## Round 2: every automatic system and what it now respects

| System | Takes `auto` | Takes `manual` / `reserve` | Takes Hold Position / Hold Fire units |
|---|---|---|---|
| Auto Dispatch waves (`launchGroups`, `launchAll`) | yes | no | no |
| Base defence (`defendBase`) | yes | no (they still fire at what comes near) | no |
| Ally button (`recallAlly`, assist) | yes | no | no |
| Return to base when an order ends (`standDown`) | yes | no | no |
| Retaliation and pursuit | within the stance's leash | within the stance's leash | Hold Position: fires in reach, never moves. Hold Fire: nothing |
| Crowd settling (a shoved unit guards from where it ended up) | yes | yes | Hold Position keeps its spot and walks back |
| Repair, rearm, harvest, transport lifecycle | always | always | always |
| Match rule `G.rules.noAutoDispatch` | switches Auto Dispatch off for human sides; nothing sets it yet | | |

## Round 2: stances

| Stance | Fires | Moves on its own | Auto Dispatch / base defence |
|---|---|---|---|
| Guard (default) | at what comes near; answers fire | chases a little, returns; answering fire is now leashed to about 2.4x sight (or the shooter's range + 3 cells) from its spot | may be sent |
| Aggressive | as Guard | follows further (about 3x sight from its spot), then returns | may be sent |
| Hold Position | at what is in reach of its weapons | never | never sent |
| Hold Fire | only when ordered (attack, Smart Area Attack, attack move on the way) | never | never sent |

Aircraft take no stance (their rules are the airfield's); the STANCE button is offered for ground fighters only. Phones have no
stance control yet (no mobile redesign in this phase): their units are on Guard, as before. Evidence: `tests/stances.js`.

## Round 2: PC and phones

- PC: Auto Dispatch (renamed, off by default, dim when off, state in the label, tooltip); STANCE (V) and RELEASE (R) in the
  selection bar; the modern mouse scheme with a Legacy option.
- Phones: the AUTO button, touch gestures and layout are unchanged. Emulated only; physical testing is deferred.

## Round 2: of the first audit's "Decisions for the owner"

1. The 3-minute return: decided by the Round 2 brief (removed for ground units). Done.
2. Rally points: decided (reserves). Done; base defence does not take them (new decision 6 in `ROUND-2-CHANGES.md`).
3. PC button: option B implemented; still Taylor's to confirm.
4. Modes: unchanged question. These rules are in the shared simulation, so single player and online alike, and the game server
   must be redeployed with any release. **Still needs Taylor's confirmation.**
5. Move orders never fire: unchanged, not touched.

---

# The first-round audit, as delivered


Scope: the brief "Combat Automation and PC Control Refinement", section 2. Everything below was read from the code at
`claude/aftermath-smart-attack` (the PC build 1e4e48c plus Smart Area Attack) and, where marked **measured**, checked with
`tools/sim/manual-priority.js` (headless, Auto on, enemy base known, 240 s per scenario).

All of it is in the shared simulation (`src/world.js`), so it is the same on PC, phones and online (where the host or game
server runs it). Only the buttons and gestures differ (`src/ui.js`).

## 1. The AUTO button (System C today)

| What the tooltip says | What the code does | File |
|---|---|---|
| "Auto attack sends every idle unit to attack" | Switching on (`setAuto` → `launchAll`) sends **every idle armed ground unit** hunting (`setHunt`: walk to the nearest known enemy structure, fight on the way, no leash). Skips units on a player's order (`manual`), defending, assisting an ally, harvesters, `hold`. | world.js `setAuto`, `launchAll` |
| "then new ground units set out in groups of 10" | Once a second (`launchGroups`): new units (`staged`) waiting **within 12 cells of any own structure** (`inBase`) are counted; at 10 they all hunt. One wave in three goes for an outlying Outpost or refinery. | `launchGroups` |
| "aircraft go straight away" | Each armed aircraft on its pad takes off to hunt as soon as it is rearmed. **Jets fly one wave per press** (`oneWave`): after one strike they wait on the pad until AUTO is pressed again or a target side is picked. Helicopters keep going. Not in the tooltip. | `launchGroups`, `oneWave` |
| "(when off, everything guards the base)" | True for new units. | `spawnUnit` |
| — | **Starts off in every new battle**, on every device (ui.js: `G.teams[G.me].auto = false`, only switchable once an enemy structure is known). The brief's PC default is already the game's default everywhere. | ui.js `startGame` |
| — | The button opens a picker: Auto attack (or which enemy side, in team games), **Attack move** (a one-off order to every armed unit) and Cancel. With one enemy side and AUTO on, a press switches it off. | ui.js `autoPicker` |
| — | The label shows `AUTO 7/10` (units waiting for the next wave) or `AUTO OFF`; the chosen enemy's colour on the edge. | ui.js `updateSidebar` |
| — | The **Return** button switches AUTO off and calls everything home; the **Ally** button switches AUTO off. | `recallAlly`, `setAssist` |

The computer sides use the same flag (`team.auto`) with their own planner (`aiLaunch`); nothing below changes them.

## 2. Automatic behaviour that runs whatever AUTO says

| System | What it does | AUTO off? | Notes |
|---|---|---|---|
| **Target acquisition** (System A) | Every 0.35–0.55 s a unit not on a move order picks the best target in sight (`acquire`: what its weapons can hit; units before structures). Long-range guns guarding (Artillery, V2) fire at anything their side sees in range. | Yes | Units on a **move order do not fire at all** (RA1 rules). |
| **Retaliation** | Shot at while on guard, hunt or a breach: turns on the shooter (`avenge`) unless already trading fire in range, and chases it a little past its own reach. Aircraft on guard or hunt do the same. | Yes | Not on a move order. |
| **Leash (pursuit)** | Guard: targets dropped past 1.5x sight from the unit, or 1.6x sight from its spot (Guard order with `hold`: `guardReach`, the weapon's range for artillery). Hunt (AUTO waves, ATTACK button): no leash, map-wide. | Yes | |
| **Base defence** (`defendBase`) | Enemies near the base, shooting a structure from outside, or shooting an Ore Truck: idle units nearby (and aircraft on pads) go for them, only as many as it takes (1.5x the raiders' worth), then go back where they were after 4 quiet seconds. | Yes | Skips units on a player's order (`manual`) and Guard orders (`hold`). |
| **Fighter scramble** (`scramble`) | Enemy aircraft over the base: jets with air-to-air missiles waiting on pads take off for them, land again when clear. | Yes | Skips `manual`. |
| **Ally defence** (`defendAllies`, Ally button) | Team games. | Ally button | |
| **Ore Truck flight** (`truckRetreat`) | A truck under fire runs home. | Yes | |
| **New units** (`spawnUnit`) | Go to their building's rally point, else spread round the base that made them; marked `staged` (ready for AUTO). | — | A rally point **inside** the 12-cell base zone still counts as waiting for AUTO (see 4.7). |
| **Return to the auto pool** (`releaseIdle`) | A unit given a direct **attack** order (ATTACK button, a click on an enemy, Smart Area Attack) that has stood idle **180 s** after its target died loses its "player's order" mark and **walks back to the base** (then, with AUTO on, joins the next wave). | **Yes: runs with AUTO off too** | Not documented anywhere in the interface. Move and Guard orders never return. |
| **Stop** (`commandStop`) | Clears the player's-order mark: ground units walk back into the base and wait for AUTO, aircraft land. | — | The only way to hand a unit back to the automation. |

## 3. Manual orders (`takeOver`)

Every player order except Stop marks the unit `manual` (`takeOver`), which keeps it out of AUTO launches, base defence,
scrambles and the Ally button. The computer's own orders never set it. Guard and Attack move also set `hold`.

## 4. The brief's manual-priority scenarios, measured (Auto on)

| # | Scenario | Today | Verdict |
|---|---|---|---|
| 1 | Tank ordered to retreat | Stays where sent for the whole 240 s | ok |
| 2 | Artillery placed on a position | Stays | ok |
| 3 | Units ordered to guard a spot (Guard) | Stay | ok |
| 4 | Army moved away from an engagement | Stays away | ok |
| 5 | Manual attack on a vehicle | Kills it, waits, then **at 187 s walks home by itself** (Auto on or off) | **overridden** (releaseIdle) |
| 6 | Smart Area Attack with Auto on | Clears the area, holds, then **at 195 s walks home** and joins the next wave | **overridden** (releaseIdle) |
| 7 | Reinforcements at a rally point the player set (inside the base) | **Sent hunting** at 17 s, when the 10th arrived | **overridden** (AUTO waves) |
| 8 | Rebel ambush under a Convoy Screen | **Open fire at once** when the enemy comes in sight, breaking the screen | no way to hold fire |

## 5. Combat stances

There were none (added since: see "What changed" below). What exists: the Guard order (`hold`: a wider guard reach, ignored by AUTO and base defence), Attack move
(`amove`), Stop. `u.stance` in art.js is only the soldiers' crouch and prone poses. No Hold Fire, no Hold Position, no
Aggressive.

## 6. PC and phones

- Shared (the simulation): everything in sections 1–5.
- Phones only: tap orders, long-press box, the SELECT button, the bigger picker. Computers only: right-drag Smart Area
  Attack, keyboard orders (Q attack move, X stop, G guard...), cursors, Repair and Sell modes, edge scroll.
- No combat rule differs by device today. A per-device rule (for example "AUTO off by default on PC") would have to be a UI
  setting, or a per-side flag sent to the host for online battles.

## 7. Conflicts with Smart Area Attack

1. **releaseIdle** (4.6): area-attack units go home after 3 minutes of quiet. The brief says they should hold.
2. **AUTO waves and base defence:** none. Area-attack units are `manual`, so `launchAll`, `launchGroups`, `defendBase` and
   `scramble` leave them alone (checked in the code; scenario 6 shows no hunting before 195 s).
3. **Attack move** and Smart Area Attack: separate orders, the newest wins (tested in smart-attack.js 10, 11).
4. **Retaliation:** a unit on an area order targets what it was given; it does not turn on a shooter outside the area
   (attack orders skip `avenge`). Intended: the player chose the targets.

## 8. Other findings

- Units on a **move** order never fire back (RA1 rules). A PC player retreating under fire gets no return fire. A stance
  question for the owner, not changed.
- A rally point **outside** the 12-cell base zone already keeps its units (AUTO never counts them); inside it, they go with
  the next wave. That difference is not visible to the player.

## What changed after the audit (branch `claude/aftermath-smart-attack`, not released)

- **Combat stances** (world.js `setStance`, `STANCES`): Guard (the default: the game exactly as before), Aggressive (follows
  to 2x sight, never more than 2.5x sight from its spot), Hold Position (fires only within its weapons' reach, never moves
  to engage or answer fire from further), Hold Fire (fires only when ordered). Explicit orders override while they last
  (attack, Smart Area Attack, the ATTACK button, Attack move on its way). Auto Attack, base defence, scrambles and the Ally
  button leave Hold Position and Hold Fire units where they are. The computer's units and harvesters take none. Kept in
  saves (`u.cstance`), an online order (`setStance` in netcore `COMMANDS`).
- **PC control:** a STANCE button in the selection panel (cycles the four, shows MIXED for a mixed selection) and the V key.
  Phones: no control yet (no mobile redesign in this phase); their units stay on Guard, as before.
- **Fix (all units):** a unit on guard chasing a target no longer moves its guard spot to where the chase stalled
  (world.js `followPath`, the squeeze rule meant for crowds at a waiting spot). It let a chasing unit creep forward.
- Tests: `tools/sim/stances.js` (all pass), `tools/sim/manual-priority.js` (1-4 and 8 pass; 5, 6, 7 wait for the owner's
  rules, below).

## Decisions for the owner

1. **The 3-minute return (`releaseIdle`, scenarios 5 and 6).** Options: (a) remove it everywhere: a unit the player
   ordered stays the player's until Stop; (b) only while Auto Dispatch is on; (c) keep it on phones, remove it on PC (needs a
   per-side flag sent to the host). Recommended: (b), which leaves phones with AUTO on as they are and never moves a unit
   while AUTO is off.
2. **Rally points (scenario 7).** Recommended: units made to a rally point the player set are the player's reserve (not
   sent by Auto Dispatch; base defence can still use them). Today a rally point inside the base zone feeds the next wave.
3. **PC button name and place** (screenshots in the review folder): A today's button, B the same place named Auto Dispatch,
   smaller, dim when off, amber when on, with a tooltip saying what it does, C a small switch in the top bar.
   Recommended: B (smallest change, phones untouched).
4. **Modes.** Stances and these rules are in the shared simulation: single player and online alike (the game server must
   be redeployed with them). Confirm both.
5. **Move orders never fire** (RA1 rules). Keep, or let units on Aggressive fire while moving?
