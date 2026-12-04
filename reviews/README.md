# Review files

Full-resolution, lossless PNG review images for each graphical development checkpoint. Each is labelled in the image and
named for what it shows. Reports are in `docs/`. Nothing here is loaded by the game.

- `references/`
  - `copper-bluffs-target.png`: the original Copper Bluffs target reference.
  - `bridge-rev4-concept-gate1.png`: the approved bridge revision 4 concept (Gate 1).
- `v11/<checkpoint>/`: one folder per checkpoint (from Gate 2C on, with a `review-preview/` subfolder of optimized images under 700 KB), with a `README.md` giving its branch, commit, report, rollback switch and
  file list.

| Checkpoint | Folder | Commit (branch `claude/ra2-models`) | Report |
|---|---|---|---|
| V11 Phase 3: lighting, colour and depth | `v11/phase3-lighting/` | 470e228 | `docs/v11-phase3-report.md` |
| V11 Phase 4A: modular bridge, revision 1 | `v11/phase4a-bridge-rev1/` | 0698edf | `docs/v11-phase4a-report.md` |
| V11 Phase 4B: bridge revision 2 | `v11/phase4b-bridge-rev2/` | f1e31dd | `docs/v11-phase4b-report.md` |
| V11 Phase 4C: bridge revision 3 | `v11/phase4c-bridge-rev3/` | 41959a5 | `docs/v11-phase4c-report.md` |
| Bridge revision 4, Gate 2: Blender model (not integrated) | `v11/bridge-rev4-gate2-blender/` | bc1a893 (images added in the commit after it) | `docs/v11-bridge-r4-blender-review.md` |
| Bridge revision 4, Gate 2B: material and geometry polish (not integrated) | `v11/bridge-rev4-gate2b-polish/` | see the folder's README and the commit that adds it | `docs/v11-bridge-r4-gate2b-review.md` |
| Bridge revision 4, Gate 2C: final material refinement (not integrated) | `v11/bridge-rev4-gate2c-materials/` (previews in `review-preview/`) | see the folder's README and the commit that adds it | `docs/v11-bridge-r4-gate2c-review.md` |
| Bridge revision 4, Gate 3: production integration (approved and locked as the bridge standard) | `v11/bridge-rev4-gate3-integration/` (previews in `review-preview/`) | see the folder's README and the commit that adds it | `docs/v11-bridge-r4-gate3-report.md` |
| Copper Bluffs consolidated status (assessment) | `v11/copper-bluffs-status/` (previews in `review-preview/`) | see the folder's README and the commit that adds it | `docs/copper-bluffs-status-report.md` |
| V12 Phase 1: technical consolidation (no visual change) | `v12/phase1-technical/` | see the folder's README and the commit that adds it | `docs/v12-phase1-report.md` |
| V12 Phase 1B: camera standardization (30°) and integration preparation | `v12/phase1b-camera/` (previews in `review-preview/`) | see the folder's README and the commit that adds it | `docs/v12-camera-standard-report.md`, `docs/v12-integration-plan.md` |
| V12 Phase 1C: the unified RA2 development build (branch `claude/ra2-terrain-integration`) | `v12/phase1c-integration/` (previews in `review-preview/`) | see the folder's README and the commit that adds it | `docs/v12-phase1c-integration-report.md` |
| V12 Phase 2: unified RA2 development integration (branch `claude/ra2-terrain-integration`) | `v12/phase2-integration/` (previews in `review-preview/`) | see the folder's README and the commit that adds it | `docs/v12-phase2-integration-report.md` |
| V12 Phase 2B: final integration validation and the V13 assessment | `v12/phase2b-validation/` (previews in `review-preview/`) | see the folder's README and the commit that adds it | `docs/v12-phase2b-validation-report.md`, `docs/v13-battlefield-scale-assessment.md` |
| V13 Phase 1: battlefield proportions and visual cohesion | `v13/phase1-proportions/` (previews in `review-preview/`) | see the folder's README and the commit that adds it | `docs/v13-phase1-report.md`, `docs/building-art-template.md` |
| V13 Phase 2: HD ground pilot (Copper Bluffs) | `v13/phase2-hd-ground/` (previews in `review-preview/`) | see the folder's README and the commit that adds it | `docs/v13-phase2-report.md`, `docs/war-factory-gate1-brief.md` |
| V13 Phase 3: loading stability and HD ground validation | `v13/phase3-loading-hd-ground/` (previews in `review-preview/`) | loading card old against new; ETC2 ground with damage, lighting, ore depletion and tracks | `docs/v13-phase3-report.md` |

How the images were made:
- Headless Chromium with software WebGL, desktop 1536 × 1024 at DPR 1 unless the image says otherwise, HD on.
- Copper Bluffs, with the same camera, time, units and random seed across revisions.
- "Native 4×" means zoom 2 at DPR 2, the bridge artwork's delivery scale.
| V13: HD rendering quality investigation (no game change) | `v13/hd-quality-investigation/` (previews in `review-preview/`) | the Phase 3 blur traced to the emergency low-resolution mode; forced 1×, 2×, 3× and adaptive on iPhone and desktop; the 4× tank against the game | `docs/v13-hd-quality-investigation.md` |
| V13: HD rendering quality recovery (private diagnostics; nothing released) | `v13/hd-quality-recovery/` (previews in `review-preview/`) | the live rendering modes compared at native resolution; the emergency changes one by one; the cubic filter | `docs/v13-hd-quality-recovery.md`, `docs/v13-deferred-experiments-spec.md` |
