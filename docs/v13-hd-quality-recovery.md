# V13: HD rendering quality recovery, report

2026-12-04, branch `claude/ra2-terrain-integration`. **Stopped for owner review and physical iPhone testing.** Nothing merged,
released or deployed. Production behaviour is unchanged unless a test mode is picked.
- **Private build:** https://claude.ai/artifact/NZJq1YE38Ld22KV3YFkiUF (updated). The figures show by default; the button
  under them opens the test controls.
- **Images:** `reviews/v13/hd-quality-recovery/` (previews under 700 KB in `review-preview/`).
- **iPhone procedure:** `docs/v12-device-test-procedure.md`, section "V13 HD quality recovery" (runs R1–R6, about 40 minutes).
- **Specifications:** `docs/v13-deferred-experiments-spec.md` (4× ground pilot, one 8× Medium Tank).
- **Notes:** "Rendering quality modes" in `docs/NOTES.md`.

## Summary

- **Live rendering modes are in the private build:**
  - production adaptive, forced 1×, forced 2×, native 3×, and an improved adaptive candidate
  - each part of the candidate switchable on its own
  - 30 or 60 fps
  - all switched in the same battle, with each mode's figures recorded
- **The best change to the emergency mode is to step down in stages** rather than drop to 1 px a game px at once:
  - the first stage keeps the tank at SSIM 0.82 against native 3× (today's emergency: 0.42) with 56% of the frame's pixels
  - the last stage is still today's floor, so the safeguard is kept
- **Smooth presentation and the separate vehicle level give little on their own** in a 1× frame:
  - smooth swaps blocks for blur
  - the 4× vehicle pictures in a 1× frame add shimmer, not detail
- **Native 3× is the reference:**
  - forced 2× (a phone's best today) is SSIM 0.87 for the tank
  - its frame costs about 2.2× the pixels of 2× and 14 MB more GPU memory
  - only the iPhone can say whether it holds 30 fps
- **The clamped cubic filter recovers most of the remaining detail at native 3×:**
  - 87% → about 100% of the masters' fine contrast, with no halos (it never exceeds the neighbouring texels)
  - it costs 13 texture reads per magnified picture pixel instead of 1, about 2.3× the frame time in software rendering
  - its GPU cost has to be measured on the iPhone
- **A correction to the investigation's numbers:** it compared the game's tank, drawn at the V13 vehicle size of 115%, with
  an ideal at 100%.
  - Corrected, native 3× keeps **87%**, not 67%.
  - The ranking and the conclusions are unchanged.

## 1. Standardized graphical reviews

- **Recorded in `CLAUDE.md`** ("HD artwork acceptance screenshots", under the graphical review checkpoints):
  - hold the resolution
  - capture at native device resolution
  - keep unscaled lossless originals
  - label canvas DPR, frame size and scale, vehicle level and zoom
  - never use emergency adaptive pictures for HD acceptance
- **Tools:**
  - `tools/blender/preview/rq_capture.js`: every mode switched live in one battle, captured at the device's pixels
  - `res_audit_sheets.py` now labels every image with those figures (`labelled/`, crop sheets and tank chains)
- **Measures:**
  - SSIM against the game's own native 3× picture (pixel-aligned: same camera and scene) for tank, trees and ground
  - contrast kept against the Lanczos ideal of the masters, sized to the vehicle's drawn scale
  - Contrast alone counts blocks and shimmer as "detail", so the two are always read together.

## 2. Private rendering diagnostics

**Test controls** (`?diag=1`, and the private build):

| Row | Choices |
|---|---|
| quality | `prod`, `1x`, `2x`, `3x`, `cand` |
| parts | `smooth`, `lvl`, `steps`, `recover`, `top3`, `lite30`, `recon` (each on or off) |
| fps | 30, 60 |
| test | `large battle`, `emergency now`, `log mode` |

**Recording:**
- Picking a mode keeps the previous mode's figures in `rqLog`: average fps, p50, p95, p99, max, stalls over 100 and 250 ms,
  GPU MB, texture uploads, resolution changes, context losses, frame size, DPR, step-down, lite and the vehicle level's scale.
- The panel shows the last four modes; **Copy stats** has them all, with `rsLog` (every stage change).
- **Live switching in one running battle, checked:** `prod`, `1x`, `2x`, `3x` and `cand` in turn, 0 errors
  (`live-switch-log.json`).

## 3. Emergency rendering

Each change was measured on its own, all in the same emulated iPhone battle, with the emergency step-down forced
(`emergency now`):
- **Setup:** canvas 2×, zoom 2.5. "SSIM" is against native 3×.
- **Frame ms:** software WebGL, so only the differences between rows mean anything.

| Variant | Frame | Tank pictures | Tank SSIM | Trees | Ground | Frame ms (sw) | GPU MB |
|---|---|---|---|---|---|---|---|
| Today, canvas 1× (the Phase 3 pictures) | 242 × 131 @1 | 1× | 0.40 | 0.51 | 0.55 | 38 | 66.1 |
| Today, canvas 2× | 242 × 131 @1 | 1× | 0.42 | 0.54 | 0.55 | 43 | 66.1 |
| + smooth only | 242 × 131 @1 | 1× | 0.43 | 0.57 | 0.58 | 45 | 66.1 |
| + vehicle level only | 242 × 131 @1 | 4× | 0.43 | 0.54 | 0.55 | 44 | 66.1 |
| + smooth + level | 242 × 131 @1 | 4× | 0.45 | 0.57 | 0.58 | 42 | 66.1 |
| **Steps, stage 1 (×0.75)** | 908 × 491 @3.75 | 4× | **0.82** | 0.93 | 0.86 | 292 | 72.4 |
| Steps, stage 2 (×0.5) | 605 × 328 @2.5 | 4× | 0.69 | 0.90 | 0.82 | 201 | 68.6 |
| Steps, stage 3 (×0.35) | 424 × 229 @1.75 | 2× | 0.64 | 0.81 | 0.73 | 87 | 67.1 |
| Candidate at stage 3 (smooth + level + steps) | 424 × 229 @1.75 | 4× | 0.64 | 0.81 | 0.73 | 91 | 67.1 |
| *(no step-down: forced 2×)* | 1210 × 655 @5 | 4× | 0.87 | 0.94 | 0.88 | 471 | 77.7 |

**Readings:**
- **Steps:** the stages are the real gain.
  - The pixel cost of each stage is the square of its factor: 56%, 25%, 12%, then today's 4%.
  - The candidate tries those first and only reaches today's emergency floor if the device is still slow.
- **Smooth:** removes the blocks, but at 1 px a game px it blurs as much as the blocks hid. Its contrast kept falls from 44% to
  8%, while SSIM rises only slightly. It is still worth keeping for the floor: soft reads better than blocky
  (`emergency-crops.png`).
- **Vehicle level:**
  - In a 1× frame, the 4× pictures are reduced by the GPU's mipmaps to the same pixels, so there is almost no gain (SSIM
    0.42 → 0.43) and slightly more shimmer as they turn.
  - In the stages it matters a little: at ×0.35 the frame is 1.75 px a game px and would pick the 2× pictures.
- **Vehicle level, memory and cost:**
  - The candidate keeps using the level the battle already had before the step-down, so no new textures are made for it.
    GPU MB was unchanged here; the atlas is a fixed set of pages.
  - The cost is sampling larger pictures (mipmapped), not memory.
  - It is not free when a battle starts already stepped down (a new battle resets to the top), or when many new vehicles
    appear while stepped down: their frames are cut at 4× (16 times the pixels of 1×), so more upload work. The device
    runs (R3) measure this.
- **Recovery:**
  - after 20 s of comfortable frames (under 38 ms with no lighter light, or the GPU timer under 11 ms), one stage up
  - stepping down again within 30 s of a step up doubles the next wait (up to 5 minutes)
  - checked by `tools/sim/rq-steps.js` (PASS): down ×0.75 → ×0.5 → ×0.35 → floor; up after 20 s a stage; down again soon
    after a step up, then the next step up waited about 37 s instead of 20
- **Kept unchanged:** today's emergency triggers (lighter light on, frames over 45 ms on phones for 10 s, not in the first
  20 s). The candidate changes only how far each step goes and adds the way back up.

## 4. Native mobile resolution

| Mode (emulated iPhone 13, DPR 3) | Canvas | Frame | Tank SSIM | Trees | Ground | Frame ms (sw) | GPU MB |
|---|---|---|---|---|---|---|---|
| Forced 1× | 598 × 322 | 605 × 328 @2.5 | 0.72 | 0.82 | 0.69 | 152 | 68.6 |
| Production (top step 2×) = forced 2× | 1196 × 644 | 1210 × 655 @5 | 0.87 | 0.94 | 0.88 | 476 | 78.5 |
| **Native 3×** (`3x`, or `cand` + `top3`) | 1794 × 966 | 1815 × 983 @7.5 | 1 | 1 | 1 | 1056 | 92.8 |

**Readings:**
- **Cost:** native 3× is 2.25× the pixels of 2× and 14 MB more GPU memory (framebuffers). In software it took 2.2× the frame
  time; a phone's GPU will differ.
- **Default:** `top3` is not the default anywhere. It needs R1, R3 and R4 on the iPhone, at both 30 and 60 fps.
- **Frame rate:** at a stable 30 fps a phone draws every other frame, so 3× at 30 fps fills about the same pixels a second as
  2× at about 67 fps. Following the owner's priority (quality at a stable 30 over blur at 60), the proposal to test is
  **native 3× at 30 fps, stepping down by the candidate's stages when slow**.

**A finding to check on the iPhone:**
- The lighter light (`R.lite`) turns on when frames average over 24 ms. A phone held at 30 fps draws a frame every 33 ms, so
  today it may always run with the lighter light in battle.
- In these scenes it changed almost nothing: 0.02% of pixels at midnight. It drops normal-map shading under point lights
  (fires, muzzle flashes, building lights), and none were close by.
- `lite30` judges it against the 30 fps cap instead. The iPhone's `lite` reading in the panel will show whether it matters.

## 5. Texture fidelity at native resolution

| | Native 3× | + clamped cubic (`recon`) | Forced 2× | 2× + `recon` |
|---|---|---|---|---|
| Tank contrast kept (vs Lanczos ideal) | 87% | 102% | 63% | 75% |
| Tank SSIM vs native 3× | 1 | 0.99 | 0.87 | 0.86 |
| Trees SSIM vs native 3× | 1 | 0.98 | 0.94 | 0.94 |
| Frame ms (sw) | 1056 | 2433 | 471 | 1239 |

**Where the remaining loss was:**
- **Not lighting:** the investigation's flat-lighting test changed nothing.
- **Not the frame:** 1:1 at native.
- **The bilinear sampling of the 4× masters,** magnified 2.2× at this zoom.

**The filter:**
- Catmull-Rom (cubic) for magnified pictures restores the fine contrast to about the Lanczos ideal's (102%).
- It is clamped to the four nearest texels, so it cannot ring or halo. It is reconstruction, not sharpening: it never pushes
  a value outside what the artwork has there.
- At forced 2× the gain is partly undone by the browser's own 1.5× stretch afterwards.

**Cost:**
- 9 bilinear reads plus 4 texel reads per magnified picture pixel, instead of 1.
- In software rendering the whole frame took 2.3× as long. On a phone GPU, texture reads are cheaper relative to everything
  else, but pictures cover much of the screen.
- **Device measurement first (R5).** If it is too dear, the cheaper options are to apply it to units only, or a 5-tap
  approximation.

## 6. Deferred experiments

Specified in `docs/v13-deferred-experiments-spec.md`, not started:
- **4× ground pilot (Copper Bluffs):**
  - a separate folder and a private flag
  - GPU about 15.8 → 63 MB resident
  - the files about 4×
  - approval gates for the bake, the iPhone memory runs and any wider use
- **One 8× Medium Tank:**
  - from `tools/blender/mtank.py` unchanged; only the render resolution changes, plus the finishing's sharpen radius scaled
    to match
  - checked against the 4× masters at 4×
  - in game through a separate `vehicles/mtank8/` behind a flag
  - no roster

## 7. Restrictions kept

- Artwork, gameplay, the native 4× masters (hash unchanged), the 30° camera and the V13 proportions are all unchanged.
- Production rules are unchanged unless a mode is picked.
- All work is on this branch. Nothing merged, released or deployed.

## 8. Waiting for

1. **The iPhone runs R1–R6:**
   - native 3× at 30 and 60 fps
   - the candidate in a large battle
   - the cubic filter's cost
   - the lighter light at 30 fps
2. **Then a proposal for production:** probably the stages and recovery (`steps`, `recover`, `smooth`), and `top3` and
   `recon` if the device holds them. Each change needs the owner's approval.
3. **Approval to start either deferred experiment.**
