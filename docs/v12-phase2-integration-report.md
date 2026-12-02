# V12 Phase 2: the unified RA2 development integration, report

2026-12-02, temporary branch `claude/ra2-terrain-integration`. Stopped for approval.
- **Not touched:** `claude/ra2`, `claude/ra2-models` and `main`. Nothing was released or deployed, and the game server
  was not deployed.
- **Private build:** https://claude.ai/artifact/NZJq1YE38Ld22KV3YFkiUF, updated to this phase.
- **Review images:** `reviews/v12/phase2-integration/` (previews under 700 KB in `review-preview/`).
- **Phase 1C report:** `docs/v12-phase1c-integration-report.md`. It covers the first integration, the conflict rules as
  applied, the six-vehicle re-render and the fixes found then; this report adds what changed since.

## 1. Decisions applied

- **Camera:** 30° elevation, 45° rotation, true 2:1 orthographic: the locked RA2 standard. The vehicle template
  (`rh_vehicle.py`) defaults to it, and the preview and check tools follow it. The approved 33.4° sheets stay in Git history
  (`claude/ra2` and this branch's earlier commits).
- **Vehicles:** `claude/ra2`'s pre-rendered HD system. The older voxel vehicle renderer (`src/vox3d.js`) is not loaded.
- **Terrain:** Copper Bluffs and the Revision 4 bridge as approved on `claude/ra2-models`.
- **Dimensions:** approved vehicle geometry, materials, dimensions and team colours unchanged. Released gameplay, zoom and
  unit sizes kept, pending V13.

## 2. Branch tips and merges (this phase)

| Branch | Tip verified at the start (2026-12-02 19:03 UTC) | Changed? |
|---|---|---|
| `main` = `claude/cross-platform-game-k2d9lb` | `6f1dbe866e` (Release 2026.12.02.4) | No |
| `claude/ra2` | `462135853e` (Soviet APC locked; Ore Truck Gate 2 in progress) | No |
| `claude/ra2-models` | `995350d232` | No |
| `claude/ra2-terrain-integration` | was `df9c8dc935` (Phase 1C) | Yes: merges and fixes below, pushed |

These SHAs are the backup record. The integration branch already existed from Phase 1C (a temporary branch, merged
nowhere), so it was continued rather than made again. Normal merges only:
1. `063fc90`: **merge of `main`** (Release 2026.12.02.4: naval UNLOAD AT, PC controls, announcer, smoke caps).
   - Conflicts: `gl.js` frame scale, drawing counters, options buttons, notes.
   - `main`'s new iPhone and PC stability fix, **the HD frame stepping down when the GPU cannot keep up** (`R.rsDown`,
     `frameTick`), is kept. It now also applies over the adaptive 4× frame and the V11 screen-sized frame: once stepped
     down, a battle's frame stays at 1×.
2. `2e108ba`: **merge of `claude/ra2`**: the Soviet APC's approved sheets and the Ore Truck's model scripts (in progress,
   not in the game). No conflicts.
3. `4dc8e23`: the Soviet APC re-rendered at 30° (section 3).
4. `e577adc`: slope riding fixed for WebGL (section 4).
5. `a3c01a0`: diagnostics combined (section 6).

## 3. Camera migration: vehicles

All seven completed HD vehicles are at 30°, each re-rendered from its own approved Blender model and packed with its
approved arguments:
- 32 facings
- independent hull, turret and gun layers
- team-colour masks, shadows and cameos
- native 4× masters

Manifests (turret pivot, muzzle) are unchanged except for sheet sizes.

| Vehicle | Muzzle (max / mean, game px) | Other checks |
|---|---|---|
| Medium Tank, Light Tank, Heavy Tank, Allied APC, Ranger, Mammoth | 0.84, 0.38, 0.63, 0.31, 0.36, 1.20 (see the Phase 1C report) | Phase 1C: layers vs whole renders at (0, 0); team colours as approved; twin guns all correct |
| **Soviet Wheeled APC (new this phase)** | **0.30 / 0.18** (approved: within 0.30) | No clipping, whole pivots; team_check32: 0 red outside the mask at every level; in game (`btr_check.js`): 23 of 23 tracers from the drawn tip, at the expected height, wreck drawn, no errors on PC or iPhone |

Run again on this phase's code:

| Check | Result |
|---|---|
| `twin_guns.js` | Every gun frame correct (Heavy Tank, Mammoth) |
| `checks.js` | No page errors. Memory released after a battle. Tanks still drawn after a lost WebGL context. Shots from the drawn gun ends |
| `combat.js` | PC and iPhone: moving, turning, firing, losses; no errors at all. MP4s in the review folder |

## 4. Vehicle movement

| Item | State |
|---|---|
| Slope riding | **Kept as an experiment, off by default** (`?vtilt=1`). **Fixed this phase:** in WebGL the game draws each picture as an upright rectangle, so each layer was only moved by the shear at its own spot, and the turret and guns would slide against the hull on a ramp. Each layer's four corners are now sheared about the hull's spot, as the 2D renderer already did, and the shear starts at the hull (the guns' ground shadows stay flat). Checked with seven vehicles parked on Copper Bluffs' west ramp (nose-to-tail lift 0.3 to 9.6 px): layers stay together (`09-`) |
| Acceleration and braking pitch, suspension bob | Off, and not switchable on |
| Contact shadow | Only the HD sheets' own; no second shadow |
| Older voxel vehicle renderer | Not loaded; not used for HD vehicles (or any vehicle by default) |

## 5. Rebuilt assets

Every bake check reports **up to date** after this phase's merges:
- sprites, HD sprites and normal maps
- every map's ground and the phones' compressed ground
- crags and HD crags

Copper Bluffs' ground and crags remain byte-identical to the approved V11 bakes.

## 6. Validation

| Test | Result |
|---|---|
| Every map starts (`smoke`, 11 maps besides Copper Bluffs) | See `14-every-map-started`; script errors: none (the log in `screenshots/`) |
| `map-check.js`, every map | Unchanged from Phase 1C and the released game. Lakes: 11 ore and gem cells under drawn rock, a terrain-branch item already known. Twin Isles: starts reachable only by sea, as on `main` (an island map) |
| `save-load.js` | Identical after save, reload and continue; references intact; a win clears the save; no errors |
| Bridge crossing and sorting (`10-`) | Allied tanks, APCs and infantry and Soviet tanks and APCs cross the Revision 4 bridge both ways and fight on it. Units drawn over the deck, under the near parapet's strips; no units raised off the deck (the released raised deck stands aside on this bridge); no errors |
| Copper Bluffs against the approved status screenshots (7 areas × zoom 2 and 3.5) | Mean difference 0.4–1.2 of 255 (woods 3.0–3.3: swaying trees); 0.2–1.5% of pixels over 24 (`01-`, `02-`) |
| Copper Bluffs rollback switches (12) | All start a battle with no script errors |
| Combined diagnostics | `GLR.diag()` carries the renderer panel's figures (frame, atlas, textures, GPU estimate, spikes, load time) **and** `main`'s (texture and atlas counts, ground tiles). `diag.js` snapshots and glitch captures send both. Before this fix the panel's version had silently replaced `main`'s |
| Offline loading (service worker) | Installed, cache `red-horizon-2026.12.02.4`. Offline, a Copper Bluffs battle starts from the cache alone: Revision 4 bridge built, 335 resource tiles, no failed requests, no errors |
| Multiplayer (`server.js`: host, join, drop, rejoin, end, phone-to-phone fallback) | **Passes with the joining page's start limit raised.** From a file (no baked pictures) the joining page took 19 s to start (Phase 1C: 24.6 s; `main` 6.0 s, `claude/ra2` 4.0 s), over the test's 10 s limit. With a longer limit every step passes |
| Desktop and mobile emulation | PC, iPhone 13 and iPad Pro 11 (touch, iOS user agent, `deviceMemory` removed) throughout |

## 7. Memory and rendering performance (emulated, software WebGL)

A tour of Copper Bluffs (7 places × zoom 1, 2, 3.5):

| Device | Atlas pages (cap) | Pages emptied | GPU estimate, peak / end | Lost contexts | Phase 1 (same tour) |
|---|---|---|---|---|---|
| iPhone 13 | 2 (2) | 2 | 171 / 133 MB | 0 | 147 / 90 MB, 1 emptied |
| iPad Pro 11 | 2 (2) | 7 | 333 / 181 MB | 0 | 140 MB end, 7 emptied |
| Desktop | 3 (3) | 0 | 337 / 269 MB | 0 | 289 MB end |

- **Caps hold:** the atlas cap, the iPhone safeguards (`resFloor`, standard pictures in phone team battles, the GPU
  step-down) and the generic pictures fetched only where used (none on Copper Bluffs) are all in place.
- **Mobile peaks are higher than Phase 1's** (+24 MB iPhone). The HD vehicles and their staged battles add textures, and
  the iPad ran 833 frames with every atlas page busy.
- Software rendering cannot measure frame time; the device test gives the real figures.

## 8. Known issues

1. **iPhone freezing: unresolved.** Nothing here claims to fix it, and no speculative performance change was made. Evidence
   for the device investigation:
   - Missing baked pictures make the page block for minutes building HD crags live.
   - A battle started from a file took the joining page 19–25 s, against 4–6 s on the source branches.
   - Mobile GPU estimates are higher than Phase 1's (section 7).
2. **Online:** this build's version is `main`'s (2026.12.02.4), so it uses the deployed game server with the released rules.
   Copper Bluffs is not on the deployed server; deploying needs approval.
3. **The multiplayer test's 10 s join limit** (section 6).
4. **The other maps carry the terrain branch's 11-28/29 look** (RA2 trees, grass, painted buildings), never reviewed map
   by map (`14-`).
5. **Held-back terrain-branch gameplay** (`?outcrops=1`, `?exit=2`, the 3 × 3 War Factory) awaits the owner's decision.
6. **Scale (V13):** today's sizes are kept. Switches: `?unitdraw=1.25`, `?infscale=0.85`.
7. **Lakes:** ore under drawn crag rock (terrain branch).
8. **Vehicle fidelity baselines** (`fidelity.js`) at 30° still to be made once the 30° sheets are approved.
9. **Ore Truck:** at Gate 2 on `claude/ra2` (model only). It renders at 30° when its production runs from this branch.
10. **Repository size:** the review folders add several hundred MB of lossless images.

## 9. Waiting for approval

- Owner review of the private build and `reviews/v12/phase2-integration/`.
- **Only with explicit approval:**
  - `claude/ra2` takes this branch by merge or fast-forward, never a force-push.
  - Any change to `main`, any release, any deployment of the game server or test build.
- Vehicle production can continue on `claude/ra2` meanwhile. Its commits are merged into this branch, never rebased; new
  vehicles' production is run at 30° here.
- V13 (battlefield scale and camera zoom) is recorded and not started.
