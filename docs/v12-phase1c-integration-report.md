# V12 Phase 1C: the unified RA2 development build, integration report

2026-12-02, branch `claude/ra2-terrain-integration`. Awaiting the owner's approval.
- **Not touched:** `claude/ra2`, `claude/ra2-models` and `main`. Nothing was released or deployed, and the game server was
  not deployed.
- **Private build:** https://claude.ai/artifact/NZJq1YE38Ld22KV3YFkiUF. It is the `--diag` build of `d5a65c2`: remote
  diagnostics on, the renderer panel showing, no match reports to the stats.
- **Review images:** `reviews/v12/phase1c-integration/` (previews in `review-preview/`).
- **Not begun:** V12 Phase 2 and V13.

## 1. Summary

The three lines of work now run in one build: the released game (`main`), the RA2 vehicles (`claude/ra2`) and the Copper
Bluffs terrain (`claude/ra2-models`).
- **Camera:** everything is drawn at the approved 30° standard.
- **Vehicles:** all six approved HD vehicles were re-rendered at 30° from their own Blender models and pass every vehicle
  check.
- **Copper Bluffs:** matches its approved V11 screenshots, Revision 4 bridge included (mean difference about 1/255).
- **Gameplay, online rules, zoom and unit sizes:** as in the released game.

**What the integration needed beyond merging.** Three problems surfaced, all fixed on the integration branch:
1. **The sprite bake.** It had been broken since HD became the default: soldiers baked at twice their size.
2. **The terrain branch's gameplay changes.** They would have changed every map and broken online play.
3. **The released game's new raised bridge decks.** They painted over the V11 bridge.

## 2. Branches and merges

| Branch | Tip used | Changed by this phase? |
|---|---|---|
| `main` (= `claude/cross-platform-game-k2d9lb`) | `b1e037f5e4` (2026.12.02.1) | No |
| `claude/ra2` | `aac49c9b73`, then `4096f861f4` (Soviet APC Gate 4 work in progress) | No |
| `claude/ra2-models` | `995350d232` | No |
| `claude/ra2-terrain-integration` | new; tip after this report's commit | Yes (pushed) |

Order of work on the integration branch, normal merges only (no rebase, no force-push):
1. `4bea742`: the vehicle template's camera at 30° (`rh_vehicle.py` `ELEV`).
2. `f358975`: `main`'s commit `4e59dab` merged with `-s ours`. That commit removed the RA2 work from the released game; this
   keeps it from removing it here, while `main` counts as merged up to that point.
3. `f8e7174`: merge of `main`, the released game's fixes: phone safeguards, unit visibility, diagnostics, naval units,
   kill bounty, co-op saves.
4. `43d7870`: merge of `claude/ra2-models`.
5. `d10088b`: merge of the newest `claude/ra2` (the Soviet APC work), as the integration plan asks for each new vehicle
   commit.
6. `b878fef` … `d5a65c2`: tools at 30°, fixes, rebakes, the six vehicles (section 4).

### Conflict resolution

| File | Resolution |
|---|---|
| `src/art.js` `drawUnit`, `blit` | `claude/ra2`'s pre-rendered vehicles (turret offsets, twin guns, pods, recoil, ferry cargo) with `main`'s unit visibility. The terrain branch's voxel vehicles, contact shadow, bob and pitch are not used. Slope tilt is kept as `?vtilt=1`, off |
| `src/art.js` shadows, houses, ground | `main`'s per-picture shadow strength and no-shadow diagnostic, with the V11 tree-shadow strength. The terrain branch's painted houses, with `main`'s house-picture record. `main`'s compressed-ground flag, with the terrain branch's map extras and V5/V6 loading |
| `src/models.js` | `claude/ra2`'s `hullSprite` (no tread animation: the pre-rendered sheets have none) |
| `src/gl.js` | The V11 screen-resolution frame on Copper Bluffs; `claude/ra2`'s 4× adaptive frame on other maps. `main`'s atlas gap and ring clearing on the classic atlas; the V11 padded atlas on Copper Bluffs. The renderer's own diagnostics renamed `GLDIAG` beside `main`'s `DIAG` (`src/diag.js`), and on in the `--diag` build too |
| `src/ui.js` | All resolution safeguards: `resFloor` (big screens on big maps), `?mdpr`, `RH_DPR`, `?fixres`, the resolution-change count. Tree and ship depth margins. `main`'s lobby loading with the load-time record |
| `src/world.js`, `src/maps.js` | Both sides' map codes (`r`, `W`), every map (Berlin, City, Isles and Copper Bluffs) |
| `sw.js` | The union of both lists, without `src/vox3d.js` |
| `index.html` | `src/vox3d.js` no longer loaded |
| Baked pictures | Rebaked (section 5), not picked from either side |
| `CLAUDE.md`, `CREDITS.md`, `docs/NOTES.md` | Both sides' text |

### Found after merging, and fixed

| Problem | Fix |
|---|---|
| The terrain branch changed **gameplay** on every map, in both modes: rock and wood clusters added to open ground (pathing), the War Factory 3 × 3 instead of 3 × 2, a new factory exit point and idle units pushed out of doorways. The game server runs the released rules, so online battles would disagree | Released rules restored. The terrain branch's versions stay behind switches for a local skirmish: `?outcrops=1`, `?exit=2` (the 3 × 3 War Factory is not kept as a switch: it is a data change). For the owner to decide |
| The terrain branch's **start zoom** (25 cells across, at most 1.5×) replaced the released one | The released start view restored (instructions: no zoom change until V13) |
| The terrain branch's **soldier size** (0.85, released 0.65) and **units drawn 1.25×** | Released sizes; `?infscale=0.85` and `?unitdraw=1.25` to compare (V13) |
| The Heavy Tank's and Mammoth's turret heights (`tz`) from the terrain branch | `claude/ra2`'s (the vehicle branch is authoritative; the server uses them) |
| **The HD sprite bake doubled every model:** with HD on by default since 2026-11-29, the game's live HD wrapper scaled models a second time on top of the bake's own. Soldiers came out twice their size. `claude/ra2`'s sheets were baked before, so it never showed there | `tools/bake-sprites.js` and `bake-normals.js` load the page with `?hd=0`. The fix applies to `claude/ra2` and `main` as well, at their next rebake |
| `main`'s **raised bridge decks** (new on 2026-12-02) painted a plank deck over the V11 bridge, and lifted units above it | They stand aside on maps whose V11 bridge is on and loaded. `?v11bridge=0` or a failed load still falls back to them |

## 3. The camera

30° elevation, 45° rotation, true 2:1 orthographic projection, upper-left light, native 4× vehicle masters.
- **Terrain and HD bridge:** already at 30°; byte-identical bakes (section 5).
- **Vehicles:** re-rendered (section 4).
- **Buildings and other units:** rebaked by the game's own code at 30°.

## 4. Vehicles

Each approved vehicle's `production` and `cameo --hi` were re-rendered from its unchanged script and model, with the
template's camera at 30°, and packed with its approved `pack.py` arguments. **Geometry, materials, team colours and weapons
are unchanged:** the same models, with only the camera constant changed.

| Vehicle | Render | Packed sheet | Manifest (turret, muzzle) | Clipping, pivots | Muzzle (max / mean, game px) | Layers vs whole render, 8 directions |
|---|---|---|---|---|---|---|
| Medium Tank (R7) | 34 min | 2052 × 276, 993 KB | unchanged | fine, 32 facings | 0.84 / 0.59 | shift (0, 0), mean diff 6–11 /255 |
| Light Tank | 24 min | 2032 × 184, 765 KB | unchanged | fine | 0.38 / 0.23 | (no 30° preview) |
| Heavy Tank (Rev 2) | 40 min | 2036 × 308, 1122 KB | unchanged | fine | 0.63 / 0.45 (both guns) | shift (0, 0), 6–9 /255 |
| Allied APC | 24 min | 2040 × 200, 722 KB | unchanged | fine | 0.31 / 0.20 | (no 30° preview) |
| Ranger | 19 min | 2044 × 188, 505 KB | unchanged | fine | 0.36 / 0.18 | (no 30° preview) |
| Mammoth | 52 min | 2036 × 476, 1747 KB | unchanged | fine | 1.20 / 0.82 (1.21 / 0.81 at 33.4°: the muzzle brake's corners) | (no 30° preview) |

- **Sheet heights** are 2–6% lower than at 33.4°, as the camera report predicted. Widths are unchanged.

Other vehicle checks (`claude/ra2`'s own tools, run against the integration build):

| Check | Result |
|---|---|
| `team_check32.py`, all six | Team colours through the mask at every level. Stray pixels as on the approved sheets (for example the Mammoth's gun barrels 44 against 33 at level 2, the same frames worst) |
| `twin_guns.js` | All 768 gun frames correct (Heavy Tank, Mammoth; native and other colours) |
| `checks.js` | Memory: frames released after a battle, 48.7 MB (`claude/ra2`: 50.0 MB). WebGL context loss: tanks still drawn. Muzzle: the shot leaves the drawn gun end in every direction. Overlay. No page errors |
| `combat.js` | PC and iPhone: moving, turning, firing, recolouring for the enemy, losses; MP4s in the review folder |
| Wrecks | Made from the same sheets (charred through the mask): at 30° with them; seen in the combat frames |
| Contact shadow | Single: the sheets' own; the terrain branch's extra ellipse is not drawn |
| Bob, pitch | Off. Slope tilt only with `?vtilt=1` |
| Fidelity baselines (`fidelity.js regress`) | **Not run.** The references are 33.4° renders and every one would differ. New 30° baselines are made once the 30° sheets are approved |

**Coordination:**
- `claude/ra2`'s Soviet APC (`btr`, Gate 4 in progress) is merged as it stands. Its sheets do not exist yet, so the game asks
  for `vehicles/btr/manifest.json` and gets a 404; `claude/ra2` does the same.
- It renders at 30° by default on the integration branch: `rh_vehicle.py`.

## 5. Rebuilt assets

| Asset | Result |
|---|---|
| Sprites, HD sprites, normal maps | Rebaked at 30° (the bake fixed, section 2). Soldiers' frames match `claude/ra2`'s sizes |
| Every map's ground | Rebaked. **Copper Bluffs: byte-identical** to the approved V11 bake |
| Phones' compressed ground (`.etc`, `main`'s iPhone fix) | Rebaked (`bake-etc.js`): a ground rebake drops it |
| Crags and HD crags | Rebaked. **Copper Bluffs: byte-identical** |
| All bake checks (`--check`) | Up to date: sprites, HD sprites, normals, ground, `.etc`, crags, HD crags |

## 6. Copper Bluffs

| Check | Result |
|---|---|
| Against the approved status screenshots (2026-12-01), 7 areas × zoom 2 and 3.5, same script and camera | Mean difference 0.6–2.6 of 255; 0.2–1.2% of pixels over 24 (tree sway, animated parts). `01-`, `02-` |
| Revision 4 bridge | Drawn, with HD vehicles and infantry on its deck (`07-`) |
| Rollback switches `?v11p2=0`, `?v11p3=0`, `?v11bridge=0`, `?v11bridge2=0` … `4=0`, `?v10=0`, `?v9=0`, `?v8=0`, `?v7=0`, `?v6=0`, `?v5=0` | All 12 start a battle with no script errors |

## 7. Regression results

| Test | Result |
|---|---|
| `node --check`, every script and `sw.js` | Pass |
| `tools/sim/map-check.js`, every map | Pass: every start reaches every other, ore reachable. Lakes: "11 ore/gem cells under drawn rock". The terrain branch has the same, from its crag drawing; a known issue (section 9) |
| `tools/sim/save-load.js` | Identical after save, reload and continue; references intact; win clears the save; no errors |
| `tools/sim/server.js` (game server in process: host, join, drop, rejoin, end, phone-to-phone fallback) | **Passes, but only with the joining page's start limit raised from 10 s.** From a file (no baked pictures) the joining page took 24.6 s to start the battle. Same machine and load: `main` 6.0 s, `claude/ra2` 4.0 s. With the longer limit, every step passes. Section 9 |
| Vehicle checks | Section 4 |
| Single-file build, served like the artifact | Copper Bluffs and River Crossing start at 30° with all six HD vehicles; errors only the known `btr` 404 and the blocked outside requests |

## 8. Mobile safeguards and memory

All kept and measured in emulation (iPhone 13, iPad Pro 11, `deviceMemory` removed):
- `resFloor` (big screens on big maps), standard pictures in phone team battles (`SpriteSheets.setHd`), the atlas cap.
- **Atlas:** iPhone 2 of 2 pages, iPad 2 of 2, PC 3 of 3: the cap holds.
- **Estimated GPU memory**, staged scenes: iPhone 140–169 MB, iPad 220–272 MB, PC 146–275 MB.
- **Diagnostics:** `src/diag.js` and the renderer panel are both in the build.
- **Load time** over http, River Crossing, software rendering, CPUs shared with the renders:
  - `claude/ra2` 49 s, the integration build 69 s.
  - Everything River needs is ready by about 26 s. The loading card then waits for frames to settle, which software
    rendering never does, so it runs to its 45 s limit.
  - A device test gives the real figure.

## 9. Known issues

1. **iPhone freezing: unresolved.** The owner reports that the latest diagnostic build still freezes. Nothing here fixes or
   claims to fix it. Evidence from this phase, for the device investigation:
   - When the baked pictures are missing, the page blocks its main thread for minutes building HD crags and sprites live.
     Seen when the build was served from the wrong folder.
   - A battle started from a file (no baked pictures) took the joining phone 24.6 s on the integration build: `main` 6.0 s,
     `claude/ra2` 4.0 s.
   - No speculative performance change was made.
2. **The multiplayer test's 10 s join limit** fails for that reason (above). Online play was not tested on devices. The
   build's version is `main`'s, so it would use the deployed game server: same rules, since gameplay is the released
   game's. Copper Bluffs is unknown to the deployed server, untested online; deploying needs approval.
3. **The terrain branch's look on the other maps came in with the merge:** the 2026-11-28/29 RA2 trees, grass, painted
   buildings and civilian houses. These were on that branch but were never reviewed map by map, as Copper Bluffs was.
   Review sheets of each map are recommended before release.
4. **Held-back terrain-branch gameplay** (`?outcrops=1`, `?exit=2`, the 3 × 3 War Factory) needs the owner's decision,
   for both modes and the server.
5. **Scale (V13):** today's sizes are kept. The switches for comparing are `?unitdraw=1.25`, `?infscale=0.85`, and the
   terrain branch's start view in its history.
6. **Soviet APC:** a 404 for its manifest until `claude/ra2` delivers it.
7. **Lakes:** 11 ore and gem cells drawn under crag rock (already on the terrain branch).
8. **Vehicle fidelity baselines** at 30° are still to be made.
9. **Tread marks** look heavy on open grass when many tanks drive in (the released feature, unchanged).
10. **Unused code left in the tree:** `src/vox3d.js` and the terrain branch's contact-shadow function. Neither is loaded or
    drawn.
11. **Repository size:** this review folder adds about 270 MB of lossless images.

## 10. Waiting for approval

- Owner review of the private build and the review folder.
- On approval: `claude/ra2` takes the integration branch by merge or fast-forward, never a force-push.
  `claude/ra2-models` stays as the terrain archive, and the owner deletes the temporary branch.
- Not without approval: `main`, any release, the game server, the test build.
- **V13, battlefield scale and camera zoom:** recorded as a required phase (`docs/NOTES.md`), not started.
