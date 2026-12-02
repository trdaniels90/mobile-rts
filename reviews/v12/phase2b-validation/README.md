# V12 Phase 2B: final integration validation and the V13 assessment (review images)

Branch `claude/ra2-terrain-integration`, 2026-12-02. Reports: `docs/v12-phase2b-validation-report.md`,
`docs/v13-battlefield-scale-assessment.md`; device procedure `docs/v12-device-test-procedure.md`.
Private build: https://claude.ai/artifact/NZJq1YE38Ld22KV3YFkiUF.

- **Format:** full-resolution lossless PNGs here; JPEG previews under 700 KB in `review-preview/`; raw screenshots and
  building pictures in `screenshots/`.
- **How the comparisons were made:**
  - Headless Chromium, software WebGL. PC is a 1360 × 1002 game view at DPR 1; iPhone is Playwright's iPhone 13 profile.
  - **Identical cameras:** each comparison is one paused scene. Only the V13 assessment switches change between shots
    (`?v13veh=`, `?v13inf=`, `?v13trackA=`, `?v13trackW=`; all 1, today's look, by default).
  - "Default" zoom is the released game's start view (PC 3, iPhone 1.5); "max" is 3.5.
- **Nothing in these images is a change to the game:** footprints, collision, pathfinding, models and zoom are as released.

| File | What it shows |
|---|---|
| `01-` to `04-veh-…` | Vehicle visual scale 100 / 115 / 125 / 135%, PC and iPhone, default and maximum zoom (crops of the scene) |
| `05-` to `08-inf-…` | Infantry visual scale 75 / 85 / 100 / 115% of today's drawn size |
| `09-` to `12-tracks-…` | Tread marks today, at 60% opacity and 80% width, and at 40% and 60% |
| `13-`, `14-bridge-scale-…` | The bridge against the vehicles: today, vehicles 125%, infantry 85% |
| `15-buildings-material-consistency` | Every Allied and Soviet structure as the game draws it, with luminance, contrast, saturation and size |
| `16-lakes-ore-under-crag` | Lakes: the ore cells map-check lists, hidden by the plateau's crag wall and raised top |
| `17-ore-truck-30-in-game`, `18-…-team-colours-30` | The Allied Ore Truck re-rendered at 30°: lineup, docking, close look, team colours |
