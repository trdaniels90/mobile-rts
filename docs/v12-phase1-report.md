# Red Horizon V12 Phase 1: technical consolidation, report

Branch `claude/ra2-models`, 2026-12-02.
- **No branch operation:** no merge, rebase or force-push. No other branch was touched.
- **Nothing visible changed:** no artwork, no visual change.
- **Not deployed:** nothing released, and the updated service worker is not deployed.
- **Review folder:** `reviews/v12/phase1-technical/`.

## 1. Branch integration

The full assessment is `docs/v12-branch-integration-assessment.md`. In short:
- **Authoritative branches:**
  - `main` = `claude/cross-platform-game-k2d9lb`: the released game.
  - `claude/ra2`: vehicles, the RA2 build.
  - `claude/ra2-models`: terrain, this branch.
  - `claude/diagnostics` is fully merged into `claude/ra2`.
- **Divergence:**
  - Common ancestor with `ra2` and with `main`: `7dde615` (2026-11-28).
  - This branch has 150 commits since. `ra2` has 144 and `main` 157.
- **Trial merges** (temporary local worktrees, nothing committed or pushed):
  - about 18 text conflict hunks in 11 files
  - 93 ground sheets, 16 sprite sheets and 8 normal sheets in binary conflict
- **The conflicts that are not graphical:**
  1. **Two camera angles.** Terrain is 30° (true 2:1); `ra2` and `main` are 33.4°. Every approved asset on one side is made for
     its own angle. **Owner decision needed;** 30° is recommended.
  2. **Two vehicle systems in `drawUnit`.** This branch's 11-28 voxel vehicles and drive effects against `ra2`'s approved
     pre-rendered HD vehicles. `ra2`'s should win.
  3. **Two diagnostics systems.** `src/diag.js` remote telemetry on `ra2` and `main`; this branch's `GLR.diag` panel.
     Combine them into one.
  4. **UI resolution logic.** `ra2`'s big-map and big-screen floor (after the Pro Max crashes) and this branch's fixed-DPR test
     switch. Keep both.
- **Strategy:**
  1. The owner decides the camera angle and the vehicle system.
  2. Create a temporary `claude/ra2-terrain-integration` from `claude/ra2`.
  3. Merge this branch into it with a normal merge, no rebase.
  4. Rebake every asset once there.
  5. Run the full regressions.
  6. Owner review.
  7. Only then, with approval, update `claude/ra2`.
  8. Keep `claude/ra2-models` as an archive.

## 2. Mobile memory: the atlas "growth from 36 MB to 108 MB"

**Finding: not a leak, and not unbounded. It was mainly how I emulated the phone in the status report.**
- **How the page count is set:**
  - The atlas is a fixed set of 2048 × 2048 pages: colour with 2 mip levels, plus a normal-map twin.
  - That is 36 MB a page pair at the V11 settings.
  - The page count is capped by `ATL_N`: **2 on phones and tablets** (`GROUND_ROOMY` false), 3 on computers.
  - When every page is full, the least recently drawn page is emptied and reused (`emptyAtlas`). The total never grows past
    the cap.
- **What went wrong in the status report:**
  - The "phone" screenshots used a desktop Chromium window sized like a phone, with no touch and no iOS user agent, and
    Chromium reports `navigator.deviceMemory` = 8.
  - So the game took it for a computer (3 pages). The 108 MB was the desktop cap.
- **This phase measures in proper device emulation:**
  - Playwright's iPhone 13 and iPad Pro 11 profiles: touch, iOS user agent, mobile viewport, DPR 3 or 2.
  - `deviceMemory` removed, as on Safari.
  - The game then uses **2 pages**, as designed.

Measured over a tour of Copper Bluffs (7 places at zoom 1, 2 and 3.5, 21 stops), emulated, software WebGL:

| Device | Atlas pages / cap | Atlas MB | Pages emptied | Atlas uploads | Peak / end GPU estimate |
|---|---|---|---|---|---|
| iPhone 13 (landscape) | 2 / 2 | 72 | 1 | 1586 | 147 / 90 MB |
| iPad Pro 11 (landscape) | 2 / 2 | 72 | 7 | 4347 | — / 140 MB |
| Desktop 1536 × 1024 | 3 / 3 | 108 | 1 | 2166 | — / 289 MB |

The GPU estimate covers framebuffers, atlas, own textures, ground tiles and resource tiles. The iPhone peak is at zoom 1, where
the largest pictures (crags, big trees) take textures of their own. Those are let go after 10 s unseen (`TEX_IDLE`) and come
back down.

**Conclusions:**
- **The cap already prevents unbounded growth.** No page cap change is needed, and none was made: no quality reduction, and
  the native 4× masters are untouched.
- **Eviction churn is low on the iPhone** (1 page emptied in the whole tour) and moderate on the iPad: 7 emptyings, each
  re-uploading what is drawn next.
  - On a device each emptying can cost a frame stall of tens of milliseconds while its pictures re-upload.
  - The diagnostics now count emptyings, frames with every page busy, and own-texture evictions, so a device test shows
    whether this matters.
- **Options if a device shows stalls** (not implemented, to avoid speculative change):
  - spread re-uploads over several frames, a budget per frame
  - a third page on iPads with enough memory
  - one mip level on phones (−9 MB a page)
- **iPhone freezing:** a separate issue. These findings bound the atlas and texture memory, but nothing here is evidence
  about the freezing. **Not resolved, and not claimed.**

## 3. Asset loading

**Generic pictures** (`pics/ore.webp`, `pics/gems.webp`, `pics/bridge.webp`: 9.1 + 9.1 + 5.9 = **24.2 MB decoded**, about 1 MB
downloaded):
- **Before:** fetched and decoded at page load on every device, whatever the map.
- **Now:**
  - Fetched only when a battle's map draws them. `art.js genericPicsFor`, called as the battle's Loading card starts, works
    out which: ore and gems unless the map has its own fields or V10 pieces or is snowy; the bridge picture only for straight
    bridges without the V11 bridge.
  - `models.js genericPicLoad` loads each once.
  - The Loading card waits for them (`genericPicsReady`).
  - Not for the paused world behind the start menu.
  - With the V11 bridge, the generic bridge picture is never fetched while the V11 sheet loads.

| Measured (emulated iPhone, tour above) | Before | After |
|---|---|---|
| Copper Bluffs: generic pictures fetched | ore, gems, bridge | **none (−24.2 MB decoded)** |
| Copper Bluffs: bytes downloaded (artwork) | 27.9 MB | 26.9 MB |
| Main menu: generic pictures fetched | ore, gems, bridge | none |
| River Crossing (generic ore, gems, straight bridge) | ore, gems, bridge | ore, gems, bridge |
| Crossroads Village (generic ore and gems, no straight bridge) | ore, gems, bridge | ore, gems |

**Compatibility:**
- **Map switching:** Copper Bluffs, quit, River Crossing in the same page. No generic picture on Copper Bluffs; River's three
  fetched as its battle loaded; both bridges drawn.
- **Saved games:** a saved River battle, the page reloaded, Continue. River's pictures fetched again and drawn. No errors.
- **Pixel-identical before and after** (0 of 858,912 pixels differ): Copper Bluffs, Crossroads Village and River Crossing.

**The stale sprite bake: investigated, deliberately not rebaked.**
- **Cause:** the sheets were baked on 2026-11-28 at 33.4°. Since then `models.js` and `voxel.js` changed, including the 30°
  camera.
- **The game still uses the baked sheets:** the hash only busts caches.
- **Why not rebake here:** rebaking here would make a third set of unit sheets beside the vehicle branch's approved ones.
- **When to rebake:** once, on the integration branch, after the camera and vehicle decisions (pre-release checklist).

**The ground bake:** its code fingerprint includes `models.js`, so the loader change marked it stale. The pictures are
unchanged (the pixel checks above), so it was **restamped**, not rebaked.

## 4. Offline caching (`sw.js`; tested locally, not deployed)

- **`ART`** (cached in the background after install) gains:
  - Copper Bluffs' own artwork: V7 trees, V9 and V9 final rocks, V10 resources, the V11 bridge sheet and index, the V8 ground
    textures, its ground preview
  - the HD sheets' manifests and main colours (as the ordinary sheets'), for the HD look
  - the generic ore, gem and bridge pictures, moved from `FILES` so they no longer hold up install
- **Unchanged:** versioning (one cache per `VERSION`, older ones deleted on activate), network-first fetching, and the runtime
  cache of every file a battle loads.
- **Test** (local server, headless Chromium):
  1. The worker installed and the cache held every listed file.
  2. A Copper Bluffs battle online.
  3. Offline, the page reloaded.
  4. A new Copper Bluffs battle started from the cache: V11 bridge assembled, 326 resource tiles built, **no failed requests,
     no errors**.
  - The first run, before the HD entries were added, failed offline on the HD manifests. That was found by the test and fixed.

## 5. Private diagnostic build

**https://claude.ai/artifact/3w7u5hzQxEPGJynv1XtnNc**
- Private to the owner. Rebuilt from this phase's code, now titled "[PRIVATE V12 DIAGNOSTIC]".
- HD is on and the panel always shows. Tap **test controls** for the renderer and resolution buttons.
- **The panel shows:**
  - average fps; p95, p99 and worst frame; stalls over 50, 100 and 250 ms
  - atlas pages and the device's cap, pages emptied, frames with every page busy
  - own textures and evictions, texture uploads, the estimated GPU memory
  - WebGL context losses
  - the battle's loading time, session length, time since the last reset
  - the renderer, frame size, DPR, DPR mode and zoom
- **Copy stats** gives all of it as JSON.
- Checked in iPhone emulation: every control works, no errors.
- Steps for a real iPhone and iPad: `docs/v11-device-testing.md`.

## 6. Regression results

| Check | Result |
|---|---|
| `node --check`, every script and `sw.js` | Pass |
| Ground, crag, HD crag and normal-map bakes | Up to date (ground restamped, pictures unchanged) |
| Sprite bake | Stale, deliberately (section 3) |
| map-check, Copper Bluffs | OK; blocking unchanged |
| save-load test | Identical after save, reload and continue; references OK; no errors |
| Pixel identity before and after | Copper Bluffs, Crossroads Village and River Crossing: 0 differ |
| Map switching and continuing a save | Pass (section 3) |
| Offline battle | Pass (section 4) |
| Script errors | None in any session (iPhone, iPad, desktop, switching, offline, diagnostic build) |

The loading time could not be compared before and after: the old code has no load-time record. The new record
(`GLR.loadInfo`) shows about 20 s to a battle in software rendering for every version. No phase change adds loading work; the
generic pictures are no longer decoded at page load.

## 7. Remaining technical risks

1. **Branch integration** (section 1): the camera angle and the vehicle system need owner decisions. Until integrated, the
   terrain and vehicle work cannot be seen together.
2. **No physical-device evidence yet:** frame times, stalls, iOS memory limits, heat. Emulation measures memory accounting,
   not speed.
3. **Atlas churn on iPad** (7 emptyings in a tour): harmless or a source of stalls; only a device can say.
4. **iPhone freezing:** unknown cause, tracked separately (`src/diag.js` on `ra2`). Not addressed here.
5. **The stale sprite bake** stays until integration: units here are drawn from 33.4° sheets in a 30° game. This is a small
   mismatch on this development branch only.
6. **The `reviews/` folder size** (several hundred MB of lossless PNGs) grows the repository. Consider Git LFS or a separate
   review branch.

## 8. Pre-release checklist

Updated: `docs/v11-prerelease-checklist.md`. Asset loading and offline caching are marked done; branch integration, the sprite
rebake (on the integration branch) and device tests remain.
