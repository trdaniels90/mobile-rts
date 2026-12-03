# V13 Phase 3: loading stability and HD ground validation, report

2026-12-03, branch `claude/ra2-terrain-integration`. **Stopped for approval.** Nothing merged, released or deployed; HD ground
still only on Copper Bluffs.
- **Private build:** https://claude.ai/artifact/NZJq1YE38Ld22KV3YFkiUF (updated).
- **Review images:** `reviews/v13/phase3-loading-hd-ground/` (previews under 700 KB in `review-preview/`).
- **iPhone procedure:** `docs/v12-device-test-procedure.md`, section "V13 Phase 3" (runs P1–P5, about 25 minutes).

## 1. Loading stability (the priority)

### The fault

The card closed 3 s in (`LOAD_MAX`) once the frames had been smooth for 0.6 s, even when this battle's unit sheets were still
loading. They were then decoded and cut in the battle's first seconds.

A second source of early-battle work was also found: the HD vehicles. Only each package's own colours are made at start-up.
Every other side's colours were made on the main thread the first time such a vehicle appeared on screen (a whole package
decoded, recoloured pixel by pixel, closed). This covers a teammate's green or amber in 2 v 2 and 3 v 3, or a second side of a
faction.

### The fix (ui.js `loading`, rhveh.js `RHVeh.prepare`)

**Essential parts, all waited for:**
- the unit sprite sheets in this battle's colours
- **the HD vehicles in every side's colours** (new: made behind the card, one set per yield so the card keeps moving)
- the ground, or the resident compressed ground on phones
- crags, resources, bridge and generic pictures

**Not waited for (optional, background):** other maps' sheets, the other renderer's sizes, cameos.

**The card closes when** (recorded as `load.why`):

| `why` | When |
|---|---|
| `ready` | Everything in and the frames smooth for 0.6 s |
| `unsettled` | Everything in, but the frames still late 8 s later (20 s in a lobby). The device's own pace; waiting on would not help |
| `stalled` | Nothing has progressed for 20 s: the battle starts without that part (voxel vehicles, the painted ground), named in `load.missing` |
| `cap` | 90 s while still progressing: a last resort |

**Also:**
- Files that fail count as done and are listed in `load.failed`.
- `load.veh` records the vehicle sets made and their time.
- Stage times (`load.stages`, now with `vehicles`) are when each part last became ready. The compressed ground no longer shows
  as ready at 0 ms before its building starts.
- Every iPhone safeguard is kept: the heartbeat, persistent snapshots, phase stalls and the probe.
- No timeout was simply lengthened: the 3 s exit is gone, and the remaining limits only catch genuine failures.

### Measured (emulated iPhone 13, software WebGL: absolute times are several times a real phone's)

| | Old | New |
|---|---|---|
| Copper Bluffs 1 v 1 | Everything in at 12.9 s; the card stayed to the 45 s cap (frames never smooth in emulation) | Everything in at 16.0 s, closed `unsettled` at 36.3 s |
| Lakes 3 v 3 | Closed at the 45 s cap **with the unit sheets still loading** (`missing: sheets`); they finished during play | **Waited for them** (in at 67 s, vehicle sets at 37 s), closed `unsettled` at 87 s, nothing missing |
| Vehicle sets made during the first 30 s of play | 0 in both (few new-coloured vehicles on screen yet) | 0: all 18 extra sets for 3 v 3 made behind the card in **1.0 s** of work |
| Errors | none | none |

**Reading it:**
- **3 v 3 is where the old card failed:** it opened onto a battle still loading six sides' sheets. The new card does not.
- **The long pole is the unit sprite sheets** (7 sheets for 3 v 3, one after another; 67 s emulated). Their decoding is
  already off the main thread (`createImageBitmap`). Their cutting and upload are not: the next candidate if the device shows
  3 v 3 loading too long.
- **Vehicle colours are cheap to make up front** (about 57 ms a set emulated), so they are made in full behind the card rather
  than moved to a worker.
- **Battle stalls cannot be judged in emulation:** software rendering makes nearly every frame late. The device runs decide
  this, with `battle` stalls and `worst[]` game times under 30 s as the figure to watch.

### Investigated, not changed

- **Off-main-thread decoding:** the sprite sheets, the vehicle masters and the HD ground already decode with
  `createImageBitmap` from blobs (off the main thread in Safari and Chrome). On-device ETC2 compression runs in workers.
- **Staged texture uploads:** atlas uploads are already spread over frames (gl.js), and the resident ground uploads one sheet
  per step. No change without device evidence that an upload is the stall.

## 2. HD ground (Copper Bluffs only)

### Loading costs (emulated iPhone, ground ready, `load.stages.ground`)

| | Cold (first visit) | Warm (reload, same browser) |
|---|---|---|
| `.etc` served (GitHub Pages, Windows app) | 12.7 s | 13.4 s |
| No `.etc` (the private build): the phone compresses the sheets itself | **26.3 s** | 13.2 s (from the browser's `rh-etc-1` cache, 9 sheets) |

**Conclusions:**
- **The private build costs about 13 s extra, once:** on the first Copper Bluffs battle. After that it matches the served files.
- **A served `.etc` gains nothing from a warm cache here** (local server); on a phone's network the cold download (15.8 MB)
  adds to it.
- **GPU estimate at the start:** 68.7 MB in every case; resident ground 15.8 MB.

### Battlefield features on the ETC2 ground

Same scene and seed, ETC2 against the live HD ground (`#hdbake=0`), zoom 2.5 and 3.5:
- **Damage:** wrecks and scorches drawn into the 2× overlays and folded in.
- **Lighting:** day, dusk and midnight.
- **Resource depletion:** an ore field half mined out, the rest at a third.
- **Track marks:** tanks driving across.

All present and matching. No errors. Images `01-` to `04-`; the loading chart is `05-`.

**Kept:**
- HD quality and the native sources
- the desktop WebP path
- `#hdbake=0` (the live HD ground) as the rollback

## 3. Battlefield proportions and zoom

Unchanged: vehicles 115%, infantry 85% (V13 defaults). PC and mobile zoom, the `original` and `v13alt` profiles, footprints
and collision are all as before.

## 4. Buildings

- **No modelling.** The War Factory Gate 1 concept continues in its own conversation.
- **The brief is unchanged:** `docs/war-factory-gate1-brief.md` (footprint 3 × 2, door ≥ 30.4 game px, scale, materials).

## 5. Vehicles

- **Soviet tracked Ore Truck at 30°**, re-rendered from the locked model (production, ore overlay, cameo) and packed
  (`--native soviets`, hash bb90d1ba2da3).
- **Checks passed:** team colours clean; clipping and pivots fine on all 32 facings; fidelity baselines rewritten and
  re-checked, empty and loaded.
- **Every vehicle on this branch is now at 30°.**
- **`claude/ra2` merged** (8a739f5): the Ore Truck lock note and the Mobile Construction Yard Gate 2 models (tools and review
  sheets only, nothing in the game).

## 6. Waiting for approval

1. **The loading change, after the iPhone runs P1–P5:**
   - `ready` or `unsettled` closes, never `stalled`
   - no freeze in the first 30 s of play
2. **HD ground for other maps:** still waiting on the device results (P1, P2, P4, P5).
3. **War Factory concept direction:** from the separate conversation.
