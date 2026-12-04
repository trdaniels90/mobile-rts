# V13: HD rendering quality investigation

- **Branch:** `claude/ra2-terrain-integration`. The commit is the one that adds this folder.
- **Report:** `docs/v13-hd-quality-investigation.md`.
- **Captures:**
  - Copper Bluffs, the same seeded scene in every mode: zoom 2.5, noon, paused.
  - Emulated iPhone 13 landscape (DPR 3) and a 1440 × 810 desktop at DPR 3 and DPR 1, software WebGL.
- **Made with:** `tools/blender/preview/res_audit.js` and `res_audit_sheets.py`.
- **Investigation only:** no game change; nothing released or deployed.

## Modes

| Mode | Settings |
|---|---|
| `forced1`, `forced2`, `forced3-native` | `?fixres=1` with `RH_DPR` 1, 2 or 3: the canvas held at that many pixels a CSS pixel |
| `adaptive` | Default settings, captured after 40 s of battle (as the Phase 3 review pictures were) |
| `iphone-forced3-flatlight` | Native 3× with the normal-map lighting off |
| `desk1-native`, `desk1-adaptive` | Desktop at DPR 1 |

## Files (lossless PNG, unscaled)

| File | What it shows |
|---|---|
| `iphone-crops.png`, `desk3-crops.png`, `desk1-crops.png` | Tank, trees and ground, every mode side by side, at device pixels |
| `crops/<mode>-{tank,trees,ground}.png` | The single crops |
| `tank-chain-<mode>.png` | The approved 4× Medium Tank sized ideally to the screen, the ideal at the canvas and at the frame, and the game's picture, with the detail kept |
| `screenshots/` | Full captures of the iPhone modes and desktop 1× (the desktop 3× capture, 16 MB, is left out; its crops are in `desk3-crops.png`) |
| `measurements.json` | Every number per mode: viewport, DPR, canvas, frame, step-downs, vehicle level, ground K, tank position |
| `metrics.json` | Detail kept per mode |
| `review-preview/` | JPEG copies under 700 KB |
