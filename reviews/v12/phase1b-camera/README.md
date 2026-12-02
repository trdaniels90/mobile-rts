# V12 Phase 1B: camera standardization and integration preparation (awaiting approval)

Branch `claude/ra2-models`.
- **Camera report:** `docs/v12-camera-standard-report.md`.
- **Integration plan:** `docs/v12-integration-plan.md`.
- **Earlier assessment:** `docs/v12-branch-integration-assessment.md`.
- **Previews:** `review-preview/`, all under 700 KB.
- **Full-resolution PNGs and the raw renders** (`renders/`) sit beside them.
- **No approved vehicle artwork or branch was changed.** The renders come from a detached local copy of `claude/ra2` at
  `dc653b1`, with only the template's camera-elevation setting changed.

| File | Content |
|---|---|
| `mtank-01-native4x-33.4-vs-30` | Allied Medium Tank Revision 7: eight directions, native 4×, 33.4° (approved) above 30° |
| `mtank-02-zoom2-33.4-vs-30` | Normal gameplay scale (zoom 2) |
| `mtank-03-zoom35-33.4-vs-30` | Maximum gameplay zoom (3.5 on a DPR-2 phone) |
| `htank_hd-01/02/03-…` | The same for the Soviet Heavy Tank Revision 2 |
| `04-copper-bluffs-bridge-zoom2-…`, `…zoom35…` | Both tanks composited onto Copper Bluffs and the HD bridge (game screenshots; composites, not the engine) |
| `05-muzzle-check-33.4-vs-30` | The production manifests' muzzle points projected at each camera onto the renders |
| `measurements.json`, `muzzle-points.json` | Picture extents per direction and angle; projected muzzles |
| `renders/` | Raw renders: `mtank-33.4`, `mtank-30`, `htank_hd-33.4`, `htank_hd-30` |
