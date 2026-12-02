# V12 Phase 1C: the unified RA2 development build (review images)

Branch `claude/ra2-terrain-integration`, 2026-12-02. Report: `docs/v12-phase1c-integration-report.md`.
Private build: https://claude.ai/artifact/NZJq1YE38Ld22KV3YFkiUF (the `--diag` build of commit `d5a65c2`).

- Full-resolution lossless PNGs here; JPEG previews under 700 KB in `review-preview/` (same names).
- The raw screenshots, unlabelled, in `screenshots/` (with each device's renderer diagnostics as JSON).
- Headless Chromium, software WebGL. PC is a 1360 × 1002 game view at DPR 1. iPhone and iPad are Playwright's device
  profiles (touch, iOS user agent, DPR 3 and 2), with `navigator.deviceMemory` removed as on Safari.
- Zoom: minimum is the device's own lower limit (PC 2.5, touch 0.75); default is the battle's start view (the released
  game's rule: PC 3 here, iPhone 1.5, iPad 2.5); maximum is 3.5. None of these were changed.
- Units and buildings were placed by a test script (both bases, six HD vehicles and eight soldiers per side). Their
  layout is a test arrangement, not a base a player would build.

| File | What it shows |
|---|---|
| `01-copper-bluffs-approved-vs-integrated-zoom2` | Seven key areas: the approved V11 status screenshots (2026-12-01), the integrated build at the same camera, and their difference ×4 |
| `02-…-zoom35` | The same at zoom 3.5 |
| `03-target-vs-integrated-allied-base` | The original target (`reviews/references/copper-bluffs-target.png`) beside the integrated Allied base, with HD vehicles and infantry |
| `04-allies-base-…` | The Allied base on PC, iPhone and iPad, at minimum, default and maximum zoom |
| `05-soviets-base-…` | The Soviet base, the same |
| `06-fight-…` | The Soviet vehicles attacking the Allied group beside the base, the same |
| `07-bridge-with-hd-vehicles` | The Revision 4 bridge with HD vehicles and infantry on its deck, zoom 2 and 3.5 |
| `08-heavy-tank-mammoth-33.4-vs-30-in-battle` | Previous revision: `claude/ra2`'s approved 33.4° sheets. Against them, the 30° re-render of the same models (Heavy Tank and Mammoth, 8 directions, both guns) |
| `09-<vehicle>-layers-verify-30` | `verify_layers.py`: whole-tank preview, production layers put together as the game does, difference |
| `10-<vehicle>-team-colours-30` | `team_check32.py`: 32 facings in all six team colours, for each of the six vehicles |
| `11-combat-pc`, `11-combat-iphone` (+ `.mp4`) | `combat.js`: Medium Tanks fighting, PC and iPhone, frames and video |
