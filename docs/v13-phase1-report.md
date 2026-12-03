# V13 Phase 1: battlefield proportions and visual cohesion, report

2026-12-03, branch `claude/ra2-terrain-integration`. **Stopped for approval:** no V13 setting is locked, no building production
has started, nothing is merged into `claude/ra2`, released or deployed.
- **Private build:** https://claude.ai/artifact/NZJq1YE38Ld22KV3YFkiUF. It starts on the V13 candidate; `#v13=original` gives
  today's look, and the renderer panel's **test controls** switch the whole profile or any part live, mid-battle.
- **Review images:** `reviews/v13/phase1-proportions/` (previews under 700 KB in `review-preview/`).
- **Other documents:** `docs/building-art-template.md` (draft standard); `docs/v12-device-test-procedure.md` (extended).

## 0. Branch tips merged first (normal merges)

| Branch | Tip | Brings |
|---|---|---|
| `main` | `48216dd` (Release 2026.12.03.1) | Screenshots to share, watch from the community site, WebGL loss reported (kept beside the panel's context-loss count) |
| `claude/ra2` | `8f44952` | Soviet Ore Truck Gate 2 review sheets; Coming soon slides. No game change |

Every bake check stayed up to date after the merges.

## 1. Battlefield proportions: the playable candidate

| Profile | Vehicles | Infantry | Tread marks | Camera |
|---|---|---|---|---|
| `original` | 100% | Enhanced (1.15 × the baked size) | today's | released |
| **`v13` (the build's default)** | **115%** | **85% of Enhanced** (0.98 × baked) | **55% opacity, 80% width, RGB 65 49 29** | **PC 2.0–3.5, start 2.75; touch 0.75–3.5, start 1.5** |
| `v13alt` | 120% | 85% of Enhanced | as `v13` | as `v13` |

- **No compounding:** the infantry figure is absolute.
  - With the candidate on, a soldier is drawn at 1.15 × 0.85 = 0.98 of the baked size, whatever unit-visibility mode is
    chosen.
  - The mode's own size is not multiplied in: `V13.infScale`. `UNITVIS.infK()` reports the same figure, so selection boxes,
    rank chevrons and taps on soldiers match what is drawn.
- **Vehicles follow their scale everywhere they are drawn:**
  - pictures, shadows, slope riding
  - muzzle flashes
  - **shells and tracers leave the enlarged gun's drawn end**
  - wrecks (painted at the vehicle's scale)
  - selection brackets, rank chevrons, tap targets
- **Unchanged:** models, materials and team colours (the same sheets, drawn larger); every gameplay dimension, collision,
  pathfinding and formation spacing.

**Validation in play** (Copper Bluffs, PC and emulated iPhone, each test under all three profiles, `01-` to `06-`; no
script errors anywhere):

| Check | Result |
|---|---|
| Muzzle positions | `checks.js` with the candidate's scale: the shot's drawn start is **0.00 px** from the drawn gun end in all six turret directions (the simulation's own muzzle is 4–10 px away, as before) |
| Tracers | `btr_check.js`: every Soviet APC tracer starts at the drawn tip (6 of 6, 0 px off), at the scaled height |
| Recoil, twin guns, pods | Unchanged code paths: guns move along themselves at the scale; the firefight sheet (`04-`, `05-`) |
| Shadows | Scaled with the pictures; one contact shadow (the sheets' own) |
| Wrecks | At the vehicle's scale; `06-` |
| Selection indicators | Brackets and chevrons round the drawn size; taps find the drawn vehicle |
| Factory exits | New vehicles roll out of the War Factory door (`01-`). At 115% and 120% they still clear the door frame; the Medium Tank's hull is about as wide as the door opening |
| Refinery docking | The Ore Truck docks at the same spot (gameplay unchanged); at 115–120% the truck covers more of the refinery's pad (`02-`) |
| Crowded formations | Ten vehicles and eight soldiers arriving together (`03-`): at 115% hulls touch in the tightest spots, at 120% some overlap visibly. Spacing (gameplay) is unchanged, so crowding grows with scale; the main argument for 115% over 120% |
| Bridge crossings | Columns of HD vehicles and infantry cross the Revision 4 bridge both ways under the candidate (`15-`); the deck takes two 115% tanks side by side |
| Other vehicle checks | `checks.js` (memory released, context loss survived), `btr_check.js`, `harv_check.js` (overlay when loaded, docking poses) and `combat.js` (PC, iPhone): no errors |

## 2. Tread marks (`09-`, `10-`)

The candidate:
- 55% of today's opacity, 80% width, starting colour RGB (65, 49, 29)
- the same 25 s fade; snow maps keep their own colour

**Finding:** on Copper Bluffs' bright grass the candidate is **much** quieter than today. At the default zoom the tracks are
faint; at 3.5 they read clearly as tyre and track marks. If they should stay visible at the default zoom, 65–70% opacity with
the same colour is the next step to try (one number in `V13.PROFILES`).

## 3. Camera zoom (`07-`, `08-`)

| | Original | Candidate |
|---|---|---|
| PC | 2.5–3.5, start 3 | **2.0–3.5 in quarter steps, start 2.75** |
| Touch | 0.75–3.5, start 1.5 | unchanged |

**Coverage at the PC's widest:**
- About 20 cells across the 1360 px view at 2.0, against 16 at the old minimum of 2.5: 25% wider, about 56% more area.
- At the new start (2.75) the view is about 14.6 cells across, against 13.4 at today's start (3).
- A 115% tank at 2.75 is drawn 3.16 screen px a game px, about 5% larger than a 100% tank at today's 3. So the candidate
  shows more battlefield while keeping vehicles as readable as now.

**Frame cost by zoom** (emulated PC, software WebGL: relative figures only):

| Zoom | 2.0 | 2.5 | 2.75 | 3.0 | 3.5 |
|---|---|---|---|---|---|
| Draw calls | 299 | 176 | 134 | 123 | 101 |
| Pictures (quads) | 3936 | 3040 | 2713 | 2729 | 2338 |
| Frame time, median (software) | 1069 ms | 746 | 699 | 622 | 598 |

- The widest view costs about 2.2× the draw calls and 1.4× the pictures of 2.75.
- Its software frame time is about 1.5× the 2.75 figure.
- On a real PC GPU this should stay within budget, but the device test should confirm it (procedure, PC run).

## 4. Building art standard

- **Draft:** `docs/building-art-template.md`, with the Construction Yard as the benchmark and the requested material
  ranges. War Factory and Barracks directions are included.
- **Proportion chart:** every structure of both factions (`11-`), drawn width against the plot's screen width, with the
  soldier and Medium Tank for scale and each building's material figures.

| Finding | Detail |
|---|---|
| The painted Allied buildings overhang their plots | Construction Yard 1.36×, **War Factory 1.56×**, Barracks 1.30×. Every voxel building fits at 1.01× |
| Allied voxel buildings fall outside the material ranges | Brighter (lum 43–52) and far less saturated (9–18) than the benchmark |
| Soviet voxel buildings | lum 23–40; a Soviet benchmark is still to be chosen |

No building has been remodelled.

## 5. Mobile performance: HD ground and start-up

Emulated iPhone 13, served properly (http, every baked asset), times from tapping Start (`load.stages`, new this phase):

| Run | Sheets | Ground | Crags | Everything ready | Battle started | GPU MB | Ground MB |
|---|---|---|---|---|---|---|---|
| River, HD ground on (today) | 8.9 s | 0 s (painted live) | 8.9 s | 8.9 s | 45.2 s | 62 | 8 |
| River, `#hdground=0` | 6.0 s | 14.1 s (compressed `.etc` sheets, 6.2 MB) | 5.2 s | 14.1 s | 45.1 s | 54 | 0 |
| River, `#probe=0` | 8.4 s | 0 s | 8.4 s | 8.4 s | 45.3 s | 62 | 8 |
| Copper Bluffs, HD ground on | — | 0 s | 9.0 s | (not reached) | **9.0 s** | 70 | 8 |
| Copper Bluffs, `#hdground=0` | 6.5 s | 0 s | 5.1 s | 9.0 s | 45.2 s | 62 | 0 |
| Copper Bluffs, `#probe=0` | — | 0 s | 9.0 s | (not reached) | 9.0 s | 70 | 8 |

**Findings:**
1. **Everything the battle needs is ready in 8–14 s; the battle then waits up to 45 s.**
   - The wait is the loading card's "frames must settle" rule: software rendering never settles, so it waits out its cap.
   - On a device it settles as fast as the device draws.
   - Copper Bluffs (HD ground on) started at 9 s although the record shows no "ready" mark. Why it let the battle start
     early there and not on River is **not explained yet**; the device test's `load.stages` will show whether it happens
     on a device.
2. **The loading probe (`readPixels`) costs nothing measurable here** (8.4 against 8.9 s ready). Its 44 s in Phase 2B's
   profile was the software GPU's frame time showing through the probe, not the probe's own cost. The device test compares
   the two (run D).
3. **HD ground on a phone today:**
   - It is painted live: 8 MB on the GPU at the start, growing as the camera moves (35 MB after Phase 2B's tour).
   - It is not prebaked or compressed.
   - With it off the phone uses `main`'s compressed (ETC2) ground: 0 MB of live tiles, quicker crags and sheets, a later ground
     (14 s, decoding 6.2 MB of `.etc`).
4. **Visual difference** (`13-`, zoom 3.5): HD ground is clearly crisper. Turning it off on phones would lose approved
   quality, so it is not proposed.

**Prebaked and compressed HD ground: the plan** (not built: it is a large bake and a format change, for approval):
- **Bake:** HD ground (2 px a world px) per map, as `bake-ground.js` does at 1×. About 4× the files: 139 MB of ground sheets
  today, so about 550 MB for every map, or about 40 MB for Copper Bluffs alone.
- **Compress for the GPU:** ETC2 (`bake-etc.js`'s encoder, already used by `main` for phones) works in iOS Safari on every
  iPhone with WebGL 2. ASTC is better quality at the same size but needs `WEBGL_compressed_texture_astc` (iPhone 6s and
  later Safari: supported). Recommended: ETC2 first (no new encoder), ASTC as a later quality step.
- **Effect:** GPU memory for the ground about a quarter of uncompressed (8 bits a pixel instead of 32), no painting on the
  phone. Download grows; it can be limited to the maps a phone opens.
- **2D renderer:** unchanged: it keeps the painted ground.
- **Order:** Copper Bluffs only first, measured on the owner's iPhone against today.

**Other start-up stalls seen in the profile** (Phase 2B; unchanged, for a later pass, no quality impact):
- shader compilation forced synchronously (0.45 s; could use the parallel-compile extension)
- build-menu pictures made while loading (0.34 s; could be made after the battle starts)
- texture uploads (0.75 s; could be spread over frames)

## 6. iPhone freezing diagnostics

Extended in `docs/v12-device-test-procedure.md`. It covers cold and warm starts, HD ground on and off, the probe on and off,
five battles in a row, a large 3 v 3, a 30-minute session and recovery after an unexpected reload.

What is recorded:
- **Snapshots recoverable after a reload:** queued on the device and sent at the next launch. **New:** the private build now
  declares its own owner-only database, so snapshots arrive without copying.
- **External heartbeat:** the worker thread that notes a hung main thread, kept in IndexedDB (`main`'s, kept).
- **Loading-stage timings:** `load.stages`.
- **Stalls by phase** (Phase 2B).

The device switches also work after `#` in the artifact link.

**The freezing is not resolved, and nothing here claims it is.**

## 7. Lakes correction (`14-`)

**The fix:** the solid crag wall of a plateau now fades over ore and gems lying on the low ground at its foot, as the ridges
already did. This is drawing only:
- ore locations, heights, blocking and pathfinding are unchanged
- ore up on a plateau's top (Copper Bluffs) is left out

**The results:**
- Crags and HD crags rebaked; only Lakes' files changed. Copper Bluffs' are byte-identical.
- `map-check.js`: **Lakes passes** (it failed in Phase 2B), and Copper Bluffs still passes.

## 8. Preserved

- Copper Bluffs terrain and the Revision 4 bridge: bakes byte-identical.
- The HD vehicles: the same sheets.
- The 30° camera.
- Gameplay and multiplayer: the released rules.
- Backups and rollback switches: `#v13=original` restores today's look in full.

Vehicle work continues on `claude/ra2` and is merged in.

## 9. Outstanding

1. **Your decisions:**
   - Choose 115% or 120%: 115% recommended (crowding at 120%).
   - Approve the infantry 85% and the camera range.
   - Decide the tread marks (the candidate is very faint at the default zoom; 65–70% suggested to try).
2. **Building standard:** approval before any building production.
3. **HD ground bake and compression:** approval to build it for Copper Bluffs first.
4. **iPhone freezing:** the device runs in the procedure.
5. **The multiplayer start-up test** still cannot pass its 10 s limit in software rendering (the settle wait, finding 1).
6. **Refinery docking at 120%:** the truck covers more of the pad. Not a problem in play, but worth a look on device.
