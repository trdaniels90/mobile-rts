# V13 Phase 2: production standards and HD ground optimization, report

2026-12-03, branch `claude/ra2-terrain-integration`. **Stopped for approval** before any building modelling and before HD ground
changes on any map but Copper Bluffs. Nothing merged, released or deployed.
- **Private build:** https://claude.ai/artifact/NZJq1YE38Ld22KV3YFkiUF, updated: the locked V13 defaults and the HD ground pilot.
- **Review images:** `reviews/v13/phase2-hd-ground/` (previews under 700 KB).
- **Other documents:**
  - building standard: `docs/building-art-template.md` (locked)
  - War Factory: `docs/war-factory-gate1-brief.md`

## 1. V13 settings locked (development defaults, pending the device validation)

- **Proportions:** vehicles 115%; infantry 85% of the previous Enhanced presentation (absolute, no compounding).
- **Tread marks:** 55% opacity, 80% width, RGB (65, 49, 29), 25 s fade.
- **Zoom:** PC 2.0–3.5 starting at 2.75; mobile unchanged.
- **Other profiles:** `original` stays for regression testing (`#v13=original`); `v13alt` (120%) stays experimental.
- **Unchanged:** gameplay dimensions, collision, pathfinding and spacing.

## 2. Building standard (locked) and the War Factory Gate 1 brief

The corrections are applied to `docs/building-art-template.md`:
- **Mobile resolution:** native 4× masters kept; the level is chosen from the frame's resolution, as the vehicles' adaptive
  rule does. No blanket 2× on mobile without device evidence.
- **2D renderer:** the approved HD building art is drawn by it too, from the same sheets.
- **Door clearance:** measured on the vehicles' real width perpendicular to travel at 115%, plus 20%. The Mammoth is
  25.3 game px at 115%, so a War Factory door is at least 30.4.
- **Performance:** measured on complete bases and large battles: aggregate memory, atlas churn, draw calls and stalls by
  phase.
- **Footprints:** preserved. The Construction Yard benchmarks the look, not its overhang.
- **`tools/blender/preview/building_stats.js`:** kept as the calibration tool; it reproduces the V13 figures exactly.

**War Factory Gate 1 brief:**
- footprint 3 × 2 and exit point unchanged
- the drawn width from 1.56× to at most 1.15× of the plot
- material targets lum 33–35, contrast 19–22, saturation 24–28
- door and height measurements against the 115% Mammoth and 85% infantry
- three concept directions for the owner to choose from

No modelling.

## 3. HD ground pilot (Copper Bluffs only)

**What was built:**
- **The bake:** `bake-ground.js --hd` paints Copper Bluffs' HD ground with the game's own code at 2 px a world px: crag
  shadows, patches and dressing included, as the 1× bake has them. `bake-etc.js --hd` compresses it to ETC2 with the existing
  encoder.
- **Loading:** the game uses it only with HD ground on and a matching bake (`GroundSheetsHD`); everything else is as before.
  `#hdbake=0` gives the live HD ground.

| Device | Path |
|---|---|
| Phone with WebGL 2 and `WEBGL_compressed_texture_etc` (checked at run time) | The ETC2 sheets, resident on the GPU (stage 6 made scale-aware). **Only the `.etc` files are downloaded**: no WebP, no decoded copies |
| Phone without ETC2 support | The WebP sheets cut into tiles (prebaked, uncompressed) |
| Computer | The WebP sheets in tiles (2× RGBA resident sheets would be four times the memory) |
| 2D renderer (`?gl=off`) | HD needs WebGL, so the ordinary 1× baked ground, as before |
| No or stale HD bake | Live HD ground, as before |

**Kept working:**
- dynamic lighting (the light pass is unchanged)
- marks of battle: wrecks and scorches drawn into 2× overlays and folded in, as sharp as on live HD ground (`04-`)
- resource depletion and tread marks: drawn over the ground as before

### Measurements (emulated iPhone 13, software WebGL; Copper Bluffs)

| | Live HD (today) | Prebaked, uncompressed | Prebaked, ETC2 |
|---|---|---|---|
| Files for the ground | none (painted) | 12.1 MB WebP (9 sheets + preview) | 15.8 MB ETC2 |
| Ground ready (`load.stages`) | 28.7–40.8 s (painting competes for the CPU) | 14.5 s | 15.6–17.7 s |
| CPU ground memory | 24 tile canvases, 48 MB | the same tiles, 48 MB, **plus decoded sheets** (16.8 MB each, up to 9 kept on a phone) | **none** (no tiles) |
| GPU ground memory | 8–35 MB of 2× tiles, growing with the camera | 8+ MB of tiles | **15.8 MB, fixed** |
| GPU estimate after the 7-place tour, end / peak | 132.6 / 172.6 MB | 131.7 / 184.2 MB | **112.5 / 165.0 MB** |
| Camera tour, frame time median / p95 (software) | 240 / 1020 ms | 133 / 585 ms | **137 / 555 ms** |
| Ground uploads during the tour | 61 | 155 | **0** |
| Against live, zoom 3.5 (whole frame) | — | PSNR 39.1 dB, mean difference 0.7 / 255 | PSNR 36.9 dB, 1.1 / 255 |

**Conclusions:**
- **ETC2 on phones is the best of the three:** about 20 MB less GPU memory at the end, no CPU tile memory, no painting
  while the camera moves, and no visible change at gameplay zoom (`01-` to `03-`).
- **The uncompressed prebake is worse on a phone than live:** it adds decoded sheets (the "simultaneous decoded copies"
  risk). It is right only as the computer path and the fallback.
- **ASTC was not needed.** At 4 × 4 it has the same 8 bits a pixel, so no memory gain. ETC2's 36.9 dB is not visible at zoom
  3.5. ASTC would be considered only if the device test shows visible blocking.
- **Download** grows by about 16 MB on Copper Bluffs for phones (ETC2) and 12 MB for computers. Only that map's files are
  fetched.

**Not yet measured:** frame times on a real GPU, Safari's actual memory, and the iPhone's own loading time. These are run C
in the device procedure.

**The private build cannot serve `.etc` files** (the artifact host serves images, data and scripts only; the same limit is
noted for the ordinary compressed ground).
- **In the private build a phone compresses Copper Bluffs' HD sheets itself on the first battle,** with the existing on-device
  path in workers, and keeps them in the browser's cache for later battles.
- **The cost, emulated:** ground ready at 32.5 s against 15.6–17.7 s with the baked `.etc` files; the same GPU memory once
  done.
- **So the owner's first Copper Bluffs battle on the private build is a worst case for loading.** The second and later
  battles are not.
- **The GitHub Pages and Windows builds** serve `.etc` and would load them directly.

## 4. Loading and iPhone diagnostics

**The early Copper Bluffs start is explained.** The loading card (ui.js `loading`) closes in one of three ways:
1. everything is ready and the frames have been smooth for 0.6 s
2. **`LOAD_MAX` (3 s) has passed and the frames have been smooth for 0.6 s, even if something is still loading**
3. the hard cap (45 s in the lobby path)

On Copper Bluffs the frames sometimes settle after 3 s while the unit sprite sheets are still loading.
- **Captured** with the new record (`GLR.loadInfo.why` and `missing`): one start closed `early` at 10 s with `missing:
  ["sheets"]`; three others closed at the cap with everything ready.
- **What happens next:** in an early start the rest of the loading (decoding sheets) happens during the first seconds of
  play. That fits the owner's earlier report of a freeze of about 8 s right after the lobby closed (2026-11-30). **Not proven
  on a device.**
- **Proposed** (not applied: it changes loading behaviour, for approval):
  - the 3 s rule waits for the sprite sheets at least
  - or the remaining sheets decode off the main thread after the start

**Not dismissed as emulator artefacts:**
- **The long waits:** these figures are emulated. With WebGL off, the same battle was ready and started in 3.4 s, which
  points at software frame times. The device runs (procedure A–H) now record `why`, `missing` and every stage.
- **Kept:** phase-specific stalls, the heartbeat, persistent snapshots (and the build's own database) and every iPhone
  safeguard.

**The iPhone freezing is not resolved.**

## 5. Lakes

The visual occlusion correction is locked: Phase 1's change, no further graphical work.

## 6. Branches

| Merged | Brings |
|---|---|
| `main` `48216dd` | No change since Phase 1 |
| `claude/ra2` `79a6ec4` | **Soviet tracked Ore Truck, integrated by faction at 33.4°.** Its 30° re-render from the approved model is under way here, as for the other eight vehicles; it is packed, checked and given its fidelity baselines when done |

Copper Bluffs' terrain and bridges and the approved vehicles are unchanged.

## 7. Waiting for approval

1. War Factory concept direction: then the Gate 1 concept sheet, then Blender at Gate 2.
2. The HD ground approach for other maps: ETC2-resident on phones, WebP tiles on computers.
3. The loading-card change (section 4).
