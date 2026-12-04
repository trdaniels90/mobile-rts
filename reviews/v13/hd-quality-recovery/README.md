# V13: HD rendering quality recovery

- **Branch:** `claude/ra2-terrain-integration`. The commit is the one that adds this folder.
- **Report:** `docs/v13-hd-quality-recovery.md`.
- **Captures:**
  - every rendering mode switched live in **one** Copper Bluffs battle (`tools/blender/preview/rq_capture.js`)
  - emulated iPhone 13 landscape at its native DPR 3, software WebGL
  - zoom 2.5, noon, paused, lighting held
- **Sheets:** `res_audit_sheets.py` with `REF_ID=n3`.
- **Status:** not released or deployed.

Every image is labelled with the canvas DPR, the internal frame's size and scale, the tank pictures' level and the zoom.

## Measures

- **SSIM against native 3×:** the game's own picture at the same pixels, for tank, trees and ground. 1 is native; blur and
  false detail both lower it.
- **Contrast kept:** the tank's fine contrast against the Lanczos ideal of the approved 4× masters, sized to the vehicles' drawn
  115%. Blocks and shimmer raise it falsely, so it is read with SSIM.

## Files (lossless PNG, unscaled)

| File | What it shows |
|---|---|
| `modes-crops.png` | Production's emergency at canvas 1× (the Phase 3 pictures), forced 1×, production (= forced 2×), forced 2×, native 3×, the candidate with `top3`: tank, trees, ground |
| `emergency-crops.png` | Today's emergency against each change alone: smooth, vehicle level, both, the three stages, and the candidate at its deepest stage |
| `filter-crops.png` | Forced 2× and native 3×, each with and without the clamped cubic filter (`recon`), and native 3× with the lighter light |
| `tank-chain-<mode>.png` | The Medium Tank: the ideal, the ideal at the canvas and the frame, and the game's picture, with contrast kept |
| `labelled/<mode>.png` | Full screenshots of the key modes at device pixels (2250 × 1026) under a label bar |
| `crops/` | Every single crop |
| `metrics.json` | Contrast kept and SSIM per mode and area |
| `measurements.json` | Every number per mode: canvas, frame, stage, vehicle level, frame ms (software), GPU MB, atlas |
| `live-switch-log.json` | The panel's per-mode log after switching `prod`, `1x`, `2x`, `3x`, `cand` live in a running battle (0 errors) |
| `review-preview/` | JPEG copies under 700 KB (the wide sheets reduced to 2400 px) |
