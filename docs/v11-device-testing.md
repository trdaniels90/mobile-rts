# V11 Phase 2: testing the HD renderer on a real iPhone and iPad

Copper Bluffs only, branch `claude/ra2-models`. None of the figures in the V11 Phase 2 report come from a real phone or
tablet: they are desktop emulation (headless Chromium with software WebGL) or worked out from the code. These steps
produce real figures.

## 1. Get the branch onto the device

The branch is not released. Use one of these:

- **A local server on the same Wi-Fi:** on a computer with the repository checked out on `claude/ra2-models`, run
  `python3 -m http.server 8000` in the repository folder. On the iPhone or iPad, open Safari at `http://<computer's LAN IP>:8000/`.
- **A temporary private artifact build:** ask Claude to build `scripts/build-single-file.py` into an artifact for testing
  only (not the owner's build). This needs the owner's go-ahead.

## 2. Addresses to open

Add these to the address (after `?`, joined by `&`). Always include `hd=1` (HD is opt-in on phones and tablets) and
`diag=1` (the diagnostics box).

| Test | Address |
|---|---|
| V11 Phase 2 (new) | `index.html?hd=1&diag=1` |
| Before V11 (the frame as in V10 Phase 3) | `index.html?hd=1&diag=1&v11p2=0` |
| Nearest sampling | `index.html?hd=1&diag=1&v11filter=nearest` |
| Linear sampling, no mipmaps | `index.html?hd=1&diag=1&v11filter=linear` |
| Full resolution held (no automatic resolution) | add `&fixres=1` |

Start a skirmish on **Copper Bluffs**. Other maps draw as before.

## 3. What the diagnostics box shows

It appears at the top of the screen, refreshed twice a second:

1. Frames a second, and the CPU time of drawing a frame (average and worst).
2. WebGL quads and draw calls.
3. `frame W×H @RS (DPR, zoom)`: the scene framebuffer's size, the screen pixels a view pixel, the device pixel ratio in use,
   and the zoom. `V11 mip 1:1` means the frame is the screen's size and is put on the screen without scaling.
4. `MB fb / atlas / own / ground / res`: the memory held by the framebuffers, the sprite atlas pages (with mip levels), large
   sprites' own textures, ground tiles, and the resource tiles (with the resource tier, if lowered).
5. `frames p95 / max`, and the count of frame gaps over 50, 100 and 250 ms since the page opened. `uploads` gives texture
   uploads (atlas / own / ground). `lost` counts lost WebGL contexts.
6. `heap`: JS heap where the browser reports it (not Safari).

From a connected Mac, Safari's Web Inspector console gives all of it as `RH_DIAG` (also `GLR.diag()`).

## 4. What to try, and what to write down

For each device (iPhone, iPad), in both the new and `v11p2=0` builds:

1. **Loading:** time from tapping Start to the battle showing. Note any frame-gap counts after the first 10 seconds.
2. **Normal play, 2 minutes:** pan around the map at the starting zoom. Note fps, `frames p95`, `max`, and the `>100` count.
3. **Zoomed fully out** (pinch out): pan across both ore fields and the woods for 30 s. Note fps, `MB` values, `res` tier.
4. **Zoomed fully in:** look at a tank, a pine wood, the gems. Note whether anything looks blocky or blurred.
5. **A 5-minute battle against the computer** (Normal): note fps at the end, the `MB` values, and whether the page ever
   reloaded by itself (iOS does that when a page uses too much memory) or showed `lost 1`.
6. **Leave the page in the background for a minute and come back:** check it still draws, and `lost` stays 0.

Screenshots of the diagnostics box at each step are enough. If the device runs hot or the battery drains fast, say so:
the frame now follows the screen, so a zoomed-in iPad draws more pixels than before (see the report).

## V11 Phase 3: the private diagnostic build

Open https://claude.ai/artifact/3w7u5hzQxEPGJynv1XtnNc on the iPhone (private to the owner). HD is on and the diagnostics box is
always shown. Start a skirmish on Copper Bluffs, then tap **test controls** under the box.

For each of these, tap **reset stats**, play or pan for 60 s, then tap **copy stats** and paste the JSON into a note:

1. renderer **V11**, resolution **auto**
2. **V11**, **DPR 2**
3. **V11**, **DPR 1.5**
4. **V11**, **DPR 1**
5. **V11 old cap**, **auto**
6. **V10**, **auto**

Each JSON holds the average fps, p95, p99 and worst frame time, the gaps over 50, 100 and 250 ms, the frame size, memory by
kind, framebuffer and texture allocations, resource tiles, texture uploads, lost contexts and resolution changes. Note whether
the page ever reloaded by itself (iOS memory pressure) and how warm the phone got.

## V12 Phase 1: the rebuilt diagnostic build

The same link (https://claude.ai/artifact/3w7u5hzQxEPGJynv1XtnNc), rebuilt from the V12 Phase 1 code on 2026-12-02. Its panel
adds:
- atlas pages and this device's cap (2 expected on an iPhone and iPad)
- pages emptied (each re-uploads what is drawn next), frames with every page busy, own textures let go
- the estimated GPU memory
- the battle's loading time, how long the page and the stats have run

**What to do on each device:**
1. Note the `load` figure after the battle starts.
2. Tap **reset stats**.
3. Pan across Copper Bluffs for 2 minutes at zoom 1, 2 and the maximum.
4. Tap **copy stats**.
5. Leave it running for 10 minutes and copy again, noting heat and whether the page ever reloaded by itself.

**What to look out for:** a rising `emptied` count with long stalls (over 100 ms) points to atlas churn.
