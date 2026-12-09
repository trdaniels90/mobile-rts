# Evidence (3D prototype)

These were captured in a cloud container: headless Chromium with **SwiftShader software WebGL** on 4 CPU cores and no GPU.
**Nothing here was measured on a device.** "phone" means Playwright's **iPhone 13 emulation** (390×664 CSS px, DPR 3, touch),
not an iPhone. The iPhone Safari 30 fps target is **unverified**.

## Candidate 4 (files in `c4/`)

| File | What |
|---|---|
| `c4/before-after-desktop.mp4` | The same staged fight (`node r3d/tools/stage.js out desktop 26 video`), candidate 3.3 (`c92a921`, top) and candidate 4 (bottom), 1280×720 at gameplay zoom |
| `c4/before-after-phone-emulation.mp4` | The same, **iPhone 13 emulation**, phone quality: 3.3 left, 4 right |
| `c4/flash-desktop.jpg`, `c4/flash-phone-emulation.jpg` | The Heavy Tanks' exchange at 22.8 s, then 0.2 s and 0.9 s later. The flash is smaller and shorter (the Heavy Tank's core grows 8 to 11.5 units over 0.045 s, 3.5 units ahead of the muzzle, two short streaks; its light 0.8 over 30 units for 0.1 s): the red tank's turret stays readable where 3.3 washed it out; the impact and its lingering dust (6 puffs, 3 to 5 s) finish the shot. At the brightest frame of the fight, pixels near white: phone 1151 → 473, desktop 382 → 203 |
| `c4/road-desktop.jpg`, `c4/road-phone-emulation.jpg` | Gameplay zoom at 10 s: the compacted road and gravel now reach both abutments (3.3 stopped a cell or more short in grass); ruts that wander, fade, break and vary in depth, potholes |
| `c4/banks-zoom.jpg` | Zoom 4.5 by the east abutment: the banks blend exposed rock, riprap by the deck ends and a band of wet soil at the water |
| `c4/power-plant-baked.jpg` | Three Power Plants at gameplay zoom (desktop), voxel mesh left, baked right: roofline, stacks and team colours kept, 50.2k → 3.9k triangles and 13.0k → 1.3k in the shadow pass |

The two builds' fights drift apart a little over 26 s (a unit more or less alive at the end): candidate 3.3's effects drew
from the battle's random numbers. Candidate 4's draw never does (its effects have their own generator, and `Math.random` is
swapped for it while drawing), so a seeded benchmark now plays out the same at every quality (checked: phone low and high, the
same 13 units at the same time).

### Frame timing (`node r3d/tools/bench.js <url> <desktop|phone> <bridge|late> 300 [query]`)

Deterministic: Math.random seeded, the battle stepped 1/30 s per drawn frame, the camera's path a function of the frame
number; "late" is the save `r3d/tools/fixtures/late-12m.sav` (12 minutes into a skirmish, the computer on both sides, 129 units
and structures), "bridge" the staged fight. 300 frames each. **SwiftShader on 4 CPU cores**: frame intervals come in steps of
about 16.7 ms, and it shows which build or setting costs more, not what an iPhone does. **No physical iPhone was available:
30 fps on iPhone Safari is unverified.**

**Candidate 3.3 against candidate 4** (same save, camera path and quality)

| Scene | Build | Quality | Median | p95 | Over 33.3 ms | Draw calls | Triangles | Units + structures |
|---|---|---|---|---|---|---|---|---|
| late, phone emulation | 3.3 | scale 0.7, shadow 1024 (pinned) | 50 ms | 83.3 ms | 91% | 64 | 213k | 129 |
| late, phone emulation | **4** | scale 0.7, shadow 1024 (pinned) | 50 ms | 66.8 ms | 89% | 63 | 206k | 129 |
| bridge, phone emulation | 3.3 | scale 0.7, shadow 1024 (pinned) | 50 ms | 66.7 ms | 81% | 36 | 117k | 12 |
| bridge, phone emulation | **4** | scale 0.7, shadow 1024 (pinned) | 50 ms | 66.7 ms | 72% | 37 | 117k | 13 |
| late, desktop | 3.3 | scale 1, shadow 2048 (pinned) | 333.4 ms | 433.3 ms | 100% | 84 | 591k | 129 |
| late, desktop | **4** | scale 1, shadow 2048 (pinned) | 350 ms | 433.3 ms | 100% | 84 | 555k | 129 |
| bridge, desktop | 3.3 | scale 1, shadow 2048 (pinned) | 249.9 ms | 300 ms | 100% | 65 | 182k | 12 |
| bridge, desktop | **4** | scale 1, shadow 2048 (pinned) | 216.7 ms | 266.7 ms | 100% | 66 | 184k | 13 |

**One render-scale step against one shadow step** (candidate 4, phone emulation, from the phone's starting tier)

| Scene | Build | Quality | Median | p95 | Over 33.3 ms | Draw calls | Triangles | Units + structures |
|---|---|---|---|---|---|---|---|---|
| late, phone emulation | start | scale 0.8, shadow 1024 (pinned) | 50 ms | 66.7 ms | 88% | 63 | 206k | 129 |
| late, phone emulation | scale 0.8 → 0.7 | scale 0.7, shadow 1024 (pinned) | 50 ms | 66.7 ms | 78% | 63 | 206k | 129 |
| late, phone emulation | shadow 1024 → 512 | scale 0.8, shadow 512 (pinned) | 50 ms | 66.8 ms | 85% | 63 | 206k | 129 |
| bridge, phone emulation | start | scale 0.8, shadow 1024 (pinned) | 49.9 ms | 66.7 ms | 62% | 37 | 117k | 12 |
| bridge, phone emulation | scale 0.8 → 0.7 | scale 0.7, shadow 1024 (pinned) | 33.4 ms | 66.5 ms | 42% | 37 | 117k | 12 |
| bridge, phone emulation | shadow 1024 → 512 | scale 0.8, shadow 512 (pinned) | 50 ms | 66.7 ms | 67% | 37 | 117k | 12 |

**Baking the structures** (candidate 4, late game; the default bakes the Power Plant only)

| Scene | Build | Quality | Median | p95 | Over 33.3 ms | Draw calls | Triangles | Units + structures |
|---|---|---|---|---|---|---|---|---|
| late, phone emulation | none baked | scale 0.7, shadow 1024 (pinned) | 50 ms | 66.8 ms | 87% | 64 | 213k | 129 |
| late, phone emulation | Power Plant (default) | scale 0.7, shadow 1024 (pinned) | 50 ms | 66.8 ms | 89% | 63 | 206k | 129 |
| late, phone emulation | all baked | scale 0.7, shadow 1024 (pinned) | 50 ms | 66.7 ms | 80% | 63 | 150k | 129 |
| late, desktop | none baked | scale 1, shadow 2048 (pinned) | 333.3 ms | 450 ms | 100% | 84 | 591k | 129 |
| late, desktop | Power Plant (default) | scale 1, shadow 2048 (pinned) | 350 ms | 433.3 ms | 100% | 84 | 555k | 129 |
| late, desktop | all baked | scale 1, shadow 2048 (pinned) | 283.4 ms | 350 ms | 100% | 84 | 216k | 129 |

**The governor free** (candidate 4, phone emulation)

| Scene | Build | Quality | Median | p95 | Over 33.3 ms | Draw calls | Triangles | Units + structures |
|---|---|---|---|---|---|---|---|---|
| late, phone emulation | **4** | scale 0.6, shadow off (governor, q-5) | 33.3 ms | 66.6 ms | 35% | 35 | 151k | 129 |

Reading it:
- **Where the cost is** (`R3D.trisByType()`, late game, phone): units and structures are 80k of 206k triangles; the largest
  types (main + shadow) are 12 riflemen 25.5k, Advanced Power Plants 20k, refineries 16k, machine gunners 10.8k, Power Plants
  9.3k. Structures are about two-thirds of the unit and structure triangles, so baking started with the commonest one.
- **Baking**: the Power Plant alone takes 3 to 6% of the late scene's triangles (phones already drew it at half detail);
  baking every structure (`?r3dbake=all`) takes desktop from 591k to 216k triangles and its median from 333 to 283 ms, and
  phones from 213k to 150k (87% → 80% of frames over 33.3 ms). Only the Power Plant is baked by default until each other
  structure is checked by eye.
- **Scale against shadow step**: one render-scale step (0.8 → 0.7) cut the frames over 33.3 ms from 88% to 78% (late) and 62%
  to 42% (bridge, median 50 → 33 ms); one shadow step (1024 → 512) did little (85%, 67%). SwiftShader pays for every pixel on
  the CPU, which favours the scale step more than a phone's GPU might: this ordering is what the governor uses, and it is
  the comparison to repeat on an iPhone.
- **Governor**: left free on the late scene (phone emulation) it settles at q-5 (scale 0.6, no shadow map, fewer particles),
  median 33.3 ms, 35% of frames over 33.3 ms. Recovery is tested in `check.js` with made-up frames (`R3D.govTest`): after a
  slowdown it returns to tier 0 in about 32 s at 60 Hz and at a 30 fps cap; when the top tier is too heavy it settles one tier
  down and tries again at growing intervals (8, 29, 85, 252 s), each failed try undone within one 2 s window.

## Candidate 3 (Codex's review: bridge and ford picking, cost, the bridge as the visual benchmark)

| File | What |
|---|---|
| `stage-before-after.mp4` | The same staged fight at the same zoom, `8be5f98` (candidate 2) on the left, candidate 3 on the right: `STAGE_URL=<old copy> node r3d/tools/stage.js out desktop 22 video`, then the same on this commit. Heavy Tanks on both sides (on the right drawn from the Blender model) |
| `stage-desktop.mp4`, `desktop-*.jpg` | Candidate 3 alone, 1280×720 |
| `stage-phone.mp4`, `phone-*.jpg` | Candidate 3, iPhone 13 **emulation**, phone quality |
| `closeup-shot.jpg` | Zoom 4.5: the Blender Heavy Tanks trading shots on the worn road by the bridge: muzzle flash lighting the ground, recoil, impact, lingering dust |
| `skirmish-*.jpg` | From candidate 2 (`node r3d/tools/loop.js`). Run again on candidate 3 (12 minutes, computer on both sides, forced end): no renderer errors, the debrief opened; 58 to 85 draw calls and 190k to 498k triangles with 64 to 128 units and structures alive (candidate 2: 253 calls, 899k at 131) |

### Frame timing (`node r3d/tools/bench.js <url> <desktop|phone> <bridge|late> 10 [r3dq=…]`)

Real time, no fake clock: the median and 95th-percentile frame interval over 10 s, hitches (frames over twice the median),
draw calls and triangles (shadow pass included) mid-run. **SwiftShader renders on the CPU**: its times show which build and
tier costs more, not what an iPhone's GPU does. "bridge" is the staged fight at the bridge; "late" is a battle 12 minutes in
(the computer on both sides; the armies differ from run to run, so the unit counts are given).

| Scene | Build | Quality | Median | p95 | Hitches | Draw calls | Triangles | Units + structures |
|---|---|---|---|---|---|---|---|---|
| bridge, desktop | candidate 2 | high (pinned) | 200 ms | 250 ms | 0 | 133 | 508k | 14 |
| bridge, desktop | **candidate 3** | high (pinned) | 200 ms | 233 ms | 1 | **63** | **202k** | 15 |
| late, desktop | candidate 2 | high (pinned) | 283 ms | 367 ms | 1 | 287 | 927k | 144 |
| late, desktop | **candidate 3** | high (pinned) | 200 ms | 300 ms | 1 | **68** | **404k** | 82 |
| bridge, phone emulation | candidate 2 | low (pinned) | 50 ms | 83 ms | 0 | 119 | 497k | 11 |
| bridge, phone emulation | **candidate 3** | low (pinned) | 17 ms | 67 ms | 97 | **31** | **110k** | 13 |
| late, phone emulation | candidate 2 | low (pinned) | 50 ms | 100 ms | 7 | 123 | 374k | 93 |
| late, phone emulation | **candidate 3** | low (pinned) | 33 ms | 67 ms | 6 | **57** | **206k** | 141 |
| bridge, phone emulation | candidate 3 | no shadows (pinned) | 33 ms | 50 ms | 3 | 21 | 91k | 11 |
| late, phone emulation | candidate 3 | no shadows (pinned) | 33 ms | 50 ms | 6 | 35 | 189k | 102 |
| bridge, phone emulation | candidate 3 | governor (q-3: scale 0.6, 512 shadows) | 17 ms | 50 ms | 84 | 41 | 124k | 10 |
| late, phone emulation | candidate 3 | governor (q-4: scale 0.6, **no shadows**) | 17 ms | 67 ms | 105 | 34 | 148k | 139 |

Reading it: frame intervals here come in steps of about 16.7 ms (the headless display's refresh), so a 17 ms median with
many "hitches" means most frames made 60 fps and many others took 33 to 67 ms. On the phone, candidate 3 renders the same
fight with a quarter of the draw calls and about a fifth of the triangles. The desktop median is set by SwiftShader filling
1280×720 pixels on the CPU and barely moves.

Where the triangles go (`R3D.countTris()`, candidate 3, desktop, high): bridge fight: ground 46k (10 chunks of 36 on
screen), shroud 27k, scenery 60k, units 34k, water 10k, bridge 0.3k. Late game: structures and units 530k of 637k; the
structures' voxel meshes are the largest remaining cost (phones draw them at half detail).

Before the changes (candidate 2, the same breakdown): the ground alone submitted about 210k triangles (all 105k vertices,
the rim at full density, never culled), the shroud up to 106k, and every unit and structure was its own 2 to 6 draw calls.

## Candidate 2

`stage-*.mp4` and the stills before this commit; the numbers then were: staged fight desktop 139 draw calls, 511k
triangles; phone emulation 87 calls, 493k; skirmish minute 12, 131 units and structures, 253 calls, 899k triangles.
