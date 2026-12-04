# V13: HD rendering quality investigation, report

2026-12-04, branch `claude/ra2-terrain-integration`. **Investigation only. Stopped for review.** No game code was changed and
nothing was released or deployed.
- **Images:** `reviews/v13/hd-quality-investigation/` (previews under 700 KB in `review-preview/`).
- **Measurements:** `measurements.json` (every number below, per mode) and `metrics.json` (detail kept), both in that folder.
- **Tools:** `tools/blender/preview/res_audit.js` makes the captures; `res_audit_sheets.py` makes the crops, chains and metrics.

## Summary

**The blurry, pixelated Phase 3 pictures were the game's emergency low-resolution mode, not the HD pipeline.** Software
WebGL in the emulator is about 3 times too slow (136 ms frames). That tripped both of the phone's performance safeguards:
- The automatic resolution dropped the canvas to 1 pixel a CSS pixel.
- The battle-long step-down dropped the frame to 1 pixel a game pixel.

The tank was then drawn from its **1× pictures** into a **242 × 131** frame. That frame was stretched 2.5× with **nearest**
sampling to the canvas, and the browser stretched it 3× more to the screen: **7.5 screen pixels per drawn pixel**. Every
capture in the Phase 3 review was taken this way, about 30 s into a battle. A real iPhone runs at hardware speed and may never
trigger either safeguard; only device numbers can show that.

**With the safeguards not triggered, the HD pipeline works.** At native 3× resolution the Medium Tank is drawn from its 4×
masters, with the frame presented 1:1. Measured against an ideal resize of the approved masters, it keeps:

| Mode | Detail kept |
|---|---|
| Adaptive, as captured in Phase 3 | 25% |
| Forced 1× | 31% |
| Forced 2× | 48% |
| **Native 3×** | **67%** |
| Desktop at 1×, native (2.5 px a game px) | 71% |

**There are three further limits even at native resolution:**
1. **The ground's source is 2 px a game px.** At zoom 2.5 on a 3× screen it is magnified 3.75×, so the ground is soft at every
   resolution. This is the main remaining softness.
2. **Phones are capped at a 2× canvas** (`DPR_STEPS`), even on 3× screens. A real iPhone 13 at its best is forced 2× (48%), and
   the browser stretches it the last 1.5×.
3. **Bilinear magnification** of 4× masters to 7.5 px a game px loses about a fifth of the fine contrast by itself. That is
   1.875× magnification, so the masters are below the screen's density at this zoom.

## 1. The cause, for the exact screenshots

The Phase 3 review images reproduce as the `iphone-adaptive` mode:
- Copper Bluffs, emulated iPhone 13 landscape, software WebGL (SwiftShader), default settings, captured after 30–40 s of battle.
- The numbers below are from `measurements.json`.

| Item | iPhone, adaptive (as Phase 3) | iPhone, native 3× (`fixres=1`, `RH_DPR=3`) |
|---|---|---|
| CSS viewport | 750 × 342 | 750 × 342 |
| devicePixelRatio | 3 | 3 |
| Battlefield canvas, CSS (sidebar excluded) | 598 × 322 | 598 × 322 |
| Canvas, actual pixels | **598 × 322** (1 px a CSS px) | 1794 × 966 |
| Frame (WebGL scene buffer) | **242 × 131** | 1815 × 983 (presented 1:1) |
| Frame px a game px (`FRAME_RS`) | **1** | 7.5 |
| Screen px a game px (zoom 2.5 × DPR 3) | 7.5 | 7.5 |
| Effective rendering resolution | 1 px a game px, **7.5× upscaled** to the screen | 7.5 px a game px, no upscaling |
| Automatic resolution stepped down? | **Yes**: 2 → 1.5 → 1 (3 changes) | No (held) |
| Battle-long step-down (`rsDown`)? | **Yes**, at game time 24 s, frames 136.5 ms (`lite` on) | No |
| Vehicle pictures used | **1×** (`rhveh` level from `FRAME_RS` 1) | 4× (the masters) |
| Ground source | 2 px a game px (resident ETC2, k = 2) | Same |
| Vegetation source | 4 px a game px | Same |
| Vehicle masters | 4 px a game px | Same |
| Frame to canvas | **Nearest** (RS 1, no smoothing) | 1:1, no resampling |
| Sprite sampling | Atlas, `LINEAR_MIPMAP_LINEAR` (at magnification: bilinear) | Same |
| Ground sampling | Linear | Linear |
| Canvas to screen | Browser stretch ×3 | None (canvas = device pixels) |
| Capture | 2250 × 1026 device px, no resizing | Same |
| Later resizing | Phase 3 previews were reduced to ≤ 2000 px wide for `review-preview/` (the full PNGs were not) | — |
| Mobile performance safeguards triggered by software WebGL? | **Yes, both** | No (held off for the test) |

### The chain of loss in the Phase 3 pictures

`tank-chain-iphone-adaptive.png` shows each stage:

1. The 4× masters are reduced to **1×** pictures, because the frame is at 1 px a game px.
2. These are drawn into a 1 px a game px frame (242 × 131 for the whole battlefield).
3. That frame is stretched 2.5× to the canvas with **nearest** sampling: the blocky look.
4. The browser stretches the canvas 3× to the screen with smooth sampling: the blur over the blocks.

The result keeps **25%** of the ideal's fine detail. **The source pictures are not the problem: the drawing resolution is.**

### Desktop

On desktop the safeguards did not act within the test:
- **Desktop 3× adaptive** stayed at 3× (frame 7.5, 4× vehicles, 67.5% kept). It reached only 9 s of game time, because each
  software 3× frame is very slow, so the battle-long step-down (which needs G.t > 20) was never reached.
- **Desktop 1× adaptive** stayed at 1× (71%).

These two rows do not show what happens after 20 s on a slow desktop. The step-down acts the same way there.

## 2. Controlled comparison

**Setup, identical for every mode:**
- Same seed and scene: 2 Medium Tanks, a Ranger and 4 riflemen.
- Same camera (zoom 2.5, held on the tank), noon lighting, game paused before capture.
- Crops are unscaled, at device pixels, of the same CSS areas.

**Sheets:**
- `iphone-crops.png`, `desk3-crops.png` and `desk1-crops.png`: tank, trees and ground side by side.
- `crops/<mode>-{tank,trees,ground}.png`: the single crops.
- `screenshots/`: the full captures of the key modes.

**Detail kept, emulated iPhone (DPR 3):**

| Mode | Canvas px a CSS px | Frame px a game px | Vehicle level | Kept | Best this canvas allows |
|---|---|---|---|---|---|
| Adaptive (Phase 3) | 1 | 1 | 1× | **25%** | 44% (27% at frame 1) |
| Forced 1× | 1 | 2.5 | 4× | 31% | 44% |
| Forced 2× (a real iPhone's best today) | 2 | 5 | 4× | 48% | 77% |
| Native 3× | 3 | 7.5 | 4× | **67%** | 100% |
| Native 3×, flat lighting (`gl=flatlight`) | 3 | 7.5 | 4× | 67% | 100% |

**Detail kept, desktop:**

| Mode | Kept |
|---|---|
| 3× screen, forced 1× | 33% |
| 3× screen, forced 2× | 49% |
| 3× screen, native 3× | 68% |
| 3× screen, adaptive | 67.5% (stayed at 3×, see above) |
| 1× screen, native | 71% |
| 1× screen, adaptive | 71% |

"Best this canvas allows" is the ideal drawn perfectly at the canvas's pixels, then stretched by the browser to the screen.

**What the crops show:**
- **Tanks and trees:** clear at forced 2× and native 3×; soft at forced 1×; blocky at adaptive.
- **Ground:** soft in every mode, its 2 px a game px source being the limit (section 3).

## 3. Asset fidelity: the 4× Medium Tank against the game

**Method:**
- The sheets (`tank-chain-<mode>.png`) put four pictures side by side at the same screen pixels:
  1. The approved 4× masters sized straight to the screen with Lanczos: the ideal.
  2. The ideal at the canvas's pixels, then the browser's stretch.
  3. The ideal at the frame's pixels, where the frame differs.
  4. The game's own picture.
- "Kept" is the fidelity tool's measure: the fine contrast (Laplacian) inside the tank, game against ideal, with a 2-pixel
  margin from the outline.

**Where detail is lost, at native 3× (67% kept):**

| Stage | Loss | How it was established |
|---|---|---|
| Lighting (normal-map shading) | None: 67% with it, 67% without | Flat-lighting run |
| Bilinear magnification of the 4× masters (1.875× at this zoom) | About 19% (81% kept by bilinear alone) | Python, the same masters and measure |
| Remainder, about 14% | Not isolated | See below |

**The remainder is not isolated.** The likely contributors, unverified:
- **Sub-pixel placement:** bilinear sampling between pixel centres softens more than an aligned resize.
- **Hull and turret drawn as separate quads.**
- **The scene's colour grade.**

**Where it is lost in the lower modes:**
- **Forced 1×:** the canvas holds 2.5 px a game px, so the browser's 3× stretch loses more than half before the renderer is
  involved (44% best).
- **Forced 2×:** the browser's 1.5× stretch caps it at 77%.
- **Adaptive:** the 1× pictures and the nearest stretch (section 1).

**The source artwork arrives intact.** The masters are the approved 4× renders; nothing in the pipeline reduces them except the
level choice when the frame is stepped down.

## 4. Recommendations (proposals only, none applied)

1. **Review captures.** Capture with the resolution held (`?fixres=1`, plus `RH_DPR` for the device's own ratio), so neither
   safeguard acts, and with no rescaling. Software WebGL captures in adaptive mode show the emergency mode. Add device captures
   (iPhone screenshots are native 3×) as the true reference.
2. **The stepped-down frame.** When `rsDown` has set the frame to 1:
   - present it with smooth (linear) sampling, not nearest
   - choose the vehicle level from the canvas's pixels, not the frame's

   This makes the safeguard look soft rather than broken, with no performance cost. The safeguard itself is kept.
3. **Native 3× on 3× phones.** The touch cap of 2 throws away a third of the screen's density: forced 2× keeps 48% against
   67%. Options:
   - allow 3 as the top automatic step on capable phones (today `?mdpr=3`), still stepping down when slow
   - judge the safeguards' thresholds on the device (45 ms frames over 25% of the time; `rsDown` after 10 s over 45 ms)

   Both need iPhone frame times before deciding.
4. **The ground at high zoom.** The 2 px a game px ground source is the largest remaining softness at zoom 2.5 on 3× screens.
   A 4 px a game px ground (Copper Bluffs only, as a pilot) would cost about 4 times the ground's memory (resident ETC2: 15.8 MB
   to about 63 MB). It needs approval and device memory checks.
5. **Vehicles at maximum zoom.** The 4× masters are magnified 1.875× at zoom 2.5 on 3× screens. There are two ways to close
   that, neither of them sharpening:
   - **Higher-resolution masters:** 8× renders of the locked models. Same artwork, re-rendered at higher resolution.
   - **A better reconstruction filter in the sprite shader:** bicubic or Lanczos instead of bilinear, for magnified sprites
     only. The gain is not yet measured.
6. **Device numbers first.** Run the existing iPhone procedure with `?diag=1` and read `GLR.diag().frame`, `GLR.rsDown` and the
   canvas size after 60 s of battle. If a real iPhone holds 2× without stepping down, items 1, 3, 4 and 5 are the remaining
   work and item 2 is a safety net.

## 5. Not done, as asked

- Artwork unchanged.
- No sharpening.
- Safeguards unchanged (forced off only inside the test captures).
- Source quality unchanged.
- Nothing released or deployed.
