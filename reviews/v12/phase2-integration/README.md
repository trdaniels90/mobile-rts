# V12 Phase 2: the unified RA2 development integration (review images)

Branch `claude/ra2-terrain-integration`, 2026-12-02. Report: `docs/v12-phase2-integration-report.md`.
Private build: https://claude.ai/artifact/NZJq1YE38Ld22KV3YFkiUF.

- Full-resolution lossless PNGs here; JPEG previews under 700 KB in `review-preview/` (same names).
- The raw screenshots, the logs and the memory tours in `screenshots/`.
- Headless Chromium, software WebGL. PC is a 1360 × 1002 game view at DPR 1. iPhone and iPad are Playwright's device
  profiles (touch, iOS user agent, DPR 3 and 2), with `navigator.deviceMemory` removed.
- Units were placed and ordered by test scripts (`ops.js`, `cross.js`, `tilt.js`). They drive and fight under the game's own
  rules, but their groups and routes are test arrangements.
- Zoom limits and the default zoom are the released game's.

| File | What it shows |
|---|---|
| `01-`, `02-copper-bluffs-approved-vs-phase2-…` | Seven key areas: the approved V11 status screenshots (2026-12-01), this build at the same camera, and their difference ×4; zoom 2 and 3.5 |
| `03-target-vs-phase2-in-play` | The original target beside this build: HD vehicles and infantry meeting at the bridge |
| `04-in-play-bridge` … `08-in-play-ramp` | HD vehicles (Medium, Light, Heavy Tank, Mammoth, Ranger, both APCs) and infantry operating at the bridge, the woods' edge, open ground, the crags over the river and by the west ramp; PC at zoom 2 and 3.5, iPhone and iPad at their default zoom and 3.5 |
| `09-slope-riding-off-vs-on` | Seven HD vehicles parked on the west ramp: slope riding off (the default) and on (`?vtilt=1`); hull, turret and guns stay together |
| `10-bridge-crossing-sequence` | Columns crossing the Revision 4 bridge both ways and fighting on it, 5 s apart, zoom 3.5: depth sorting against the deck and parapets |
| `11-heavy-tank-mammoth-33.4-vs-30-in-battle` | Previous revision (`claude/ra2`, 33.4°) against the 30° re-render (from Phase 1C) |
| `12-soviet-apc-30-in-game`, `13-…-team-colours-30` | The Soviet APC re-rendered at 30° this phase: in a lineup, firing (tracers from the drawn tip), wrecked, and in all six team colours |
| `14-every-map-started` | Every other map's battle started in this build (each side's opening view under fog), no script errors |
| `15-combat-pc`, `15-combat-iphone` (+ `.mp4`) | `combat.js` frames and video |
