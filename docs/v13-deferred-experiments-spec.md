# V13 deferred experiments: specifications (not started)

2026-12-04, branch `claude/ra2-terrain-integration`. Both experiments are **specified only**. Nothing is rendered or baked, and
no memory is raised. Each needs the owner's approval to start.

## A. 4× ground texture pilot, Copper Bluffs only

### Why

- At zoom 2.5 on a 3× screen, the screen shows 7.5 px a game px. The HD ground is painted at 2 px a world px (`HD_K` 2), so
  it is magnified 3.75×.
- It is soft in every mode, native 3× included: the largest remaining softness (`docs/v13-hd-quality-recovery.md`).
- Vegetation (4×) and the vehicle masters (4×) are already finer.

### What

| Item | Today (2×) | Pilot (4×) |
|---|---|---|
| Bake | `node tools/bake-ground.js <repo> --hd` (`HD_K` 2), then `tools/bake-etc.js <repo> --hd` | The same with a pilot K of 4, into a **separate** folder (`grounds-hd4/bluffs/`), so the approved 2× sheets stay as they are |
| Files (Copper Bluffs) | WebP 12 MB + ETC2 16 MB (`grounds-hd/bluffs`, 28 MB) | About 4× (WebP about 45 MB, ETC2 about 63 MB): a long first download on a phone |
| GPU, resident ground (stage 6, ETC2) | 15.8 MB | About 63 MB (+47 MB) |
| GPU, desktop (WebP tiles) | Tiles at 2× | Tiles at 4×, 4× the memory per kept tile |
| Painter | `groundPixels.pixels(..., K)`, `paintCliffs`, `paintRuts`: already per-K | No new painting code expected (K is a parameter). Check the grass tile's `tileAt` contrast and `HD_FINE` at K 4 |
| Marks (wrecks, craters, tracks) | Overlays at 2× (`R6.over`) | At 4×: 4× per overlay. Or keep the marks at 2× over a 4× ground (to be compared) |
| Crags | `cliffs-hd/` at 2× | Stay at 2× for the pilot, a separate question |

### Switch and rollback

- A private flag only (`?hdground4=1` / `#hdground4`), Copper Bluffs only.
- Off by default; the 2× ground is unchanged and stays the rollback.

### Measures

1. **Pictures:**
   - native 3× and forced 2× at zoom 2.5 and 3.5
   - ground crops against the 2× ground
   - SSIM and contrast with `res_audit_sheets.py`
2. **Memory:** `GLR.diag().gpuMB` and `mem.groundResident` at the start and after 10 minutes.
3. **Loading:** cold and warm loads (`load.stages.ground`), emulated and on the iPhone.
4. **iPhone:** procedure P1, P2 and P5, plus R1 and R4 from "V13 HD quality recovery", with the pilot on.
   - Watch for the page being closed for memory (the Pro Max's earlier 3 v AI closures).

### Approval gates

1. The bake and pictures (emulated).
2. The iPhone memory and loading runs.
3. Any wider use: other maps, or making it the default. Each is a separate decision.

## B. One 8× Medium Tank comparison

### Why

- At zoom 2.5 on a 3× screen the vehicles show 7.5 × 1.15 = 8.6 px a game px. The 4× masters are therefore magnified 2.2×.
- The masters stay the source. 8× is only a comparison of what more resolution would add.

### What

- **Model:** `tools/blender/mtank.py`, the approved Medium Tank. **Unchanged:** the same model, materials, light rig, camera
  (30°) and finishing (`rh_vehicle.py`, the R7 look).
- **Resolution:**
  - `rh_vehicle.py` has `R = 4` (and 12 with `--hi`, close-ups).
  - The comparison adds an `R = 8` option (for example `MT_R=8`), changing nothing else.
  - The finishing's sharpen radius is in output pixels. At 8× it must be scaled so the finish matches the 4× look, not
    doubled in strength. This is the one setting to review.
- **Output:** one facing set (32 facings, hull, turret and gun) into a scratch folder.
  - Not packed into `vehicles/mtank/`: the 4× masters and their hash `eab5c2121927` are preserved.
  - For the in-game test, a separate `vehicles/mtank8/` with `R = 8` in its manifest, loaded only with a private flag.
  - rhveh `level()` already allows 8 when the frame is over 4 px a game px, capped at the masters' `R`.
- **Cost (to measure):**
  - Files and memory per vehicle at 8× are 4× those at 4×. `vehicles/mtank` is 1.0 MB today.
  - The frames cut at 8× are 4× the pixels, so more uploads when vehicles first appear.
  - Render time about 4× per facing.

### Measures

1. **Offline:** the 8× render reduced to 4× (Lanczos) against today's 4× masters. It must match: the same artwork.
2. **In game:**
   - native 3× at zoom 2.5 and 3.5: the tank's crop at 4× and 8×
   - contrast kept and SSIM against the native picture
   - with and without the `recon` filter (the cubic filter may get most of the way at no memory cost)
3. **Cost:**
   - `GLR.diag()` atlas and own-texture MB
   - uploads when 20 tanks appear (the "large battle" control)

### Approval gates

1. The offline render, compared with the approved 4× masters.
2. The in-game comparison.
3. **No 8× roster** without a separate decision.
