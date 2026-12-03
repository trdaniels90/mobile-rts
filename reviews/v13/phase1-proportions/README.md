# V13 Phase 1: battlefield proportions and visual cohesion (review images)

Branch `claude/ra2-terrain-integration`, 2026-12-03. Report: `docs/v13-phase1-report.md`; building standard
`docs/building-art-template.md`. Private build: https://claude.ai/artifact/NZJq1YE38Ld22KV3YFkiUF (starts on the candidate;
`#v13=original` for today's look; the panel's test controls switch live).

- **Format:** full-resolution lossless PNGs here; JPEG previews under 700 KB in `review-preview/`; raw screenshots, timings and
  building figures in `screenshots/`.
- **Capture:**
  - Headless Chromium, software WebGL. PC is a 1536 × 1024 window; iPhone is Playwright's iPhone 13 profile with
    `deviceMemory` removed.
  - Each comparison stages the same scene under each profile: `original`, the `v13` candidate (vehicles 115%, infantry 85%)
    and `v13alt` (vehicles 120%).
  - Units move under the game's own rules, so later frames differ slightly between profiles.

| File | What it shows |
|---|---|
| `01-exit-…` | New vehicles leaving the War Factory |
| `02-dock-…` | Ore Trucks docking at the Refinery |
| `03-crowd-…` | A crowded formation arriving: 10 vehicles, 8 soldiers |
| `04-fire-…`, `05-fire-z35-…` | A firefight: muzzle flashes, shells and tracers from the drawn guns, shadows; and close up |
| `06-wreck-…` | Wrecks beside live tanks |
| `07-zoom-pc`, `08-zoom-iphone` | Each profile's camera range at minimum, default and maximum zoom |
| `09-tracks-pc`, `10-tracks-iphone` | Tread marks today against the candidate (55% opacity, 80% width, RGB 65 49 29) |
| `11-building-proportion-chart` | Every structure of both factions: drawn width against its plot, with a soldier and the Medium Tank for scale, and the material figures |
| `12-cy-benchmark-vs-factory-barracks` | The Construction Yard benchmark beside the War Factory and Barracks, with their figures |
| `13-hd-ground-on-vs-off-iphone` | HD ground on (today) against off, River and Copper Bluffs, emulated iPhone, zoom 3.5 |
| `14-lakes-before-after` | Lakes: the ore at the plateau's foot before and after the crag correction |
| `15-bridge-crossing-v13` | Columns crossing the Revision 4 bridge under the candidate, zoom 3.5 |
