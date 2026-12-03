# V13 Phase 2: HD ground pilot on Copper Bluffs (review images)

Branch `claude/ra2-terrain-integration`, 2026-12-03. Report: `docs/v13-phase2-report.md` (section 3, with every figure).
Emulated iPhone 13 (Playwright's profile, `deviceMemory` removed), software WebGL, the same camera in every candidate.

| File | What it shows |
|---|---|
| `01-hd-ground-live-baked-etc-z35` | Live HD ground (today) beside the prebaked WebP and the prebaked, GPU-compressed ETC2 ground, zoom 3.5 |
| `02-…-z15` | The same at the default zoom |
| `03-hd-ground-close-up` | The middle of 01, enlarged 2× (nearest neighbour) |
| `04-marks-live-vs-compressed` | Wrecks and scorches on live HD ground and on the compressed HD ground (drawn into 2× overlays) |

Full-resolution PNGs here; JPEG previews in `review-preview/`; the raw screenshots and the measurement files (`*.json`, the tours)
in `screenshots/`.
