# Rebels project: integration preparation (Round 18, PRIVATE)

Status for the Unified Development Roadmap (phases A RA2 foundation, B maps, C Rebels into a separate candidate, D validate the
combined build, E continue). Nothing here has been merged, pushed, deployed or published; Taylor makes every integration and
release decision. "Do not perform any merges yet": none performed.

## Branch and commit

- Branch: `rebels-art`, **local only** (never pushed). The exact commit is the one that adds this file (see `git log -1` on
  `rebels-art`); the playable game is unchanged since Round 17's `b0d9d042` (Round 18 added only tests, harnesses and notes).
- Base: `13b429c0` (the tip of `claude/cross-platform-game-k2d9lb` when the work started: release 2026.12.04.1 and its handoff).
  53 commits on top of it. Copper Bluffs came from `claude/ra2-terrain-integration` at `18d672b0` (ported, not merged).
- Game files changed against the base: 28 (about +7,900 / -360 lines): `src/` ai, art, cliffpic, data, debrief, genicons (new),
  gl, income (new), look, lookstructs, manual, maps, models, net, netcore, rank (new), replay, report, save, tpack (new),
  tpackpics (new), ui, world; `index.html`, `sw.js`, `server/headless.js`, `server/server.js`, `scripts/build-single-file.py`.

## Dependencies on the other projects

- **RA2 HD graphics and PC performance (A).** The Rebel art is voxel models (`models.js` `REBEL_MODELS`) drawn through the
  existing baked-sprite pipeline; native 4x HD Rebel art, the 30-degree camera, hull/turret/weapon layers, team-colour masks,
  lighting, shadows and wrecks all wait for A's shared production templates. Copper Bluffs uses the terrain pack from the RA2
  terrain branch (`tpack.js`, `tpackpics.js`, `cliffpic.js`, `look.js` additions); its `hdV11` flag is kept but the V11 frame and
  atlas were left out of `gl.js` in the port. A's version of those files must win; the Rebels must then be re-checked on it.
- **HD team maps (B: Ironford 2v2, Slate Basin 3v3).** Nothing Rebel-specific is tested in team games yet. Systems that must
  work there: Route Posts (pair linking, legality), crewed Rocket Emplacements and camouflage (`camoHidden` per side), the three
  income sources (`incEnemyAt` already averages all enemies), research and General Rank per side, the Rebel AI (build order,
  route use, income wants), and the Field HQ dirt pad (`rebelPads` reads a map's `pads`; the new maps need theirs listed).
- **Shared systems the other projects also touch:** `world.js` (combat, production, fog, saves), `netcore.js` (snapshots),
  `save.js`, `replay.js`, `ui.js` (sidebar, panels), `gl.js` and `look.js` (ground and marks).

## Files and systems likely to conflict

| Area | Rebels changes | Likely conflict with |
|---|---|---|
| `models.js`, `art.js`, `genicons.js` | Rebel models, icons, crate/terminal/camp art, the owner outline | A (HD sprites, layers, masks) |
| `gl.js`, `look.js`, `tpack*.js`, `cliffpic.js` | Copper Bluffs port; `concreteDecal` `rbpad` | A (renderer, HD ground), B (map art) |
| `maps.js` | Copper Bluffs entry, pads, ore moves | B (new maps), A (map flags) |
| `world.js` | crews, camo, route posts, income hooks, research effects | A (perf work), B (team-game rules) |
| `data.js` | Rebel units/structures, research, income, POWERS | all |
| `ai.js` | Rebel build order, routes, income wants, research | B (team AI) |
| `ui.js`, `manual.js`, `debrief.js` | panels, income plates, debrief rows, Field Manual | A (settings, overlay) |
| `netcore.js`, `net.js`, `save.js`, `replay.js`, `server/*` | privacy of `inc`, new fields, Rebel snapshots | B (team games), observers |
| sprites / HD / rm sheets, normals, ground, crags | not rebaked on this branch | every project (rebake once, on the candidate) |
| `index.html`, `sw.js`, `server/headless.js` | new scripts (`income.js`, `rank.js`, `tpack*.js`, `genicons.js`) | any project adding scripts |

## Shared changes (not Rebel copies)

Gameplay: research queues per building and General Rank (all factions), secondary income (one system, three sources),
crewed defences and camouflage (data flags, not faction code), mortar push, the debrief income rows, snapshot privacy of
income timers. Rendering: the owner-only outline, ground marks for pads (`rbpad`), the income plates. Each is a data flag or a
shared function; no system is duplicated per faction.

## Remaining blockers

1. Taylor's decisions: secondary income values and mode (single player, online or both), the Trade Depot timing (Round 18
   recommendation), Copper Bluffs ore per patch, Command Carrier/rack results.
2. Real-device checks: all PENDING (iPhone and Taylor's PC).
3. Known test failure: `bridges.js` "captures it (not repaired)" on Twin Lakes (unchanged since Round 15).
4. Stale bake checks: ground and crag bakes (known), and the sprite check reads STALE because its hash covers all of
   `models.js` (no baked Allied/Soviet model changed): rebake once on the candidate, after A's pipeline is in.
5. Found in Round 18 (EMULATED, shared renderer, not Rebel code): on the phone path (`gl.js` resident ETC ground) a newly
   deployed yard's pad can show grey where it crosses a 512-px ground tile that has taken many battle marks; `?gl=rgba` and
   `?gl=noresident` draw it correctly. Belongs to the renderer owner (A); confirm on a real iPhone first.
6. Rebel art is not native HD yet (waits for A).

## Regression tests required before Phase D

Scripts: `node --check` on every script; all bake checks (`bake-sprites` plain, `--hd`, `--rm`; `bake-ground`; `bake-etc`;
`bake-cliffs` plain and `--hd`; `bake-normals`). Headless (`tools/sim/`): `rebels.js`, `bluffs.js`, `generals.js`,
`income-r17.js`, `income-online.js`, `income-r18.js staged`, `bridges.js`, `map-check.js`, `server-rebels`, `bluffs-online`,
`mobile-sam`, `rebel-pillbox-old`, the save/continue check with an older save, `playtest.js` on every map, and each new team map
with a Rebel seat (2v2 and 3v3, computer and online). Browser: a menu-started skirmish per faction on each map, PC and emulated
iPhone (the Round 18 `val1` click/camo/crew script), replay and observer, the single-file build served over http.
Performance: A's PC targets (30-60 fps older integrated, 60+ mainstream, 120+ high-end; 30 fps iPhone/iPad) with Rebel armies
on screen.

## Recommended sequence (Phase C, after A and B are approved)

1. Branch a **separate candidate** from the approved A+B baseline; never commit on the baseline.
2. Bring `rebels-art` over as a reviewed series, in layers, each tested before the next: (a) shared systems in `data.js`,
   `world.js`, `netcore.js`, `save.js` (research, rank, crews, camo, income); (b) the Rebel faction data and AI; (c) Rebel art
   on A's templates (or the voxel art as a stand-in); (d) Copper Bluffs, reconciled with B's map format.
3. Rebake every sheet once on the candidate; run the regression list; then Taylor validates (Phase D).

## Rollback

- Tag the Rebels state before any integration (`rebels-r18`, local) and keep `rebels-art` unchanged.
- The candidate is separate: rolling back means dropping the candidate; the A+B baseline is never touched.
- Within the candidate, layer by layer (`git revert` of a layer's commits). Saves and replays made on the candidate with
  Rebels will not load in a build without them; older saves load in the candidate (tested in Round 17).
