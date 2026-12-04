# Physical-device test: the unified RA2 development build (PC, iPhone, iPad)

For the owner, about 20 minutes per device. Build: https://claude.ai/artifact/NZJq1YE38Ld22KV3YFkiUF (the private diagnostics
build: it sends no match reports; it sends anonymous diagnostics snapshots, as `main`'s diagnostics build does).

## Before you start

- Charge the device, close other apps, and leave it at room temperature.
- On iPhone and iPad, open the link in Safari. Turn Low Power Mode off.
- The build shows the **renderer panel** (top left). It records:
  - **frame times:** average fps, p95, p99, worst
  - **stalls over 50, 100 and 250 ms:** now split by phase (menu, loading, battle, paused), with the 12 worst listed with
    their phase and game time
  - **loading time:** "load", with "(timed out)" when it hit its limit
  - **memory:** texture memory (framebuffers, atlas, own textures, ground, resources) and the estimated GPU total
  - **atlas churn:** pages in use against the cap, pages emptied, frames with every page busy
  - **other:** lost WebGL contexts, the resolution in use, and whether the frame was lowered to keep up
- **Copy stats** puts all of it on the clipboard. Paste it into a note after each step.

## Steps (each device)

1. **Cold start.**
   - Open the link.
   - Note how long it takes until the menu shows: a stopwatch is fine.
2. **Copper Bluffs, 1 v 1, Normal.**
   - Start it. Note the time from tapping Start until the battle moves (stopwatch), and the panel's "load" figure.
   - **Copy stats** at once (S1: the loading phase).
3. **Play 5 minutes.**
   - Build a base and a few tanks.
   - Drive them over the bridge and up a ramp.
   - Zoom fully in and fully out a few times.
   - Then **Copy stats** (S2).
4. **Stress for 5 minutes.**
   - Fight a battle with 15–20 units.
   - Pan quickly across the whole map.
   - **Copy stats** (S3).
5. **Background and return.**
   - Lock the phone for 30 s, unlock, play 1 minute.
   - **Copy stats** (S4). Note whether the picture came back whole.
6. **Online (optional, two devices).** Host a 1 v 1 on River Crossing from one device and join from another. Note the time from
   "Start" until both battles move.
7. **If it freezes:**
   - Note the time and what was on screen.
   - Wait 30 s, then note whether it recovered.
   - If the page reloads by itself, note that (iOS ended it, usually for memory).
   - Copy stats as soon as you can.

**PC:** the same, in Chrome or Edge, full screen. In step 4 also use the mouse wheel to zoom.

## What to send back

Per device:
- the four stats pastes (S1–S4) and the stopwatch times
- any freeze notes
- the device model and iOS or browser version
- one or two screenshots if something looks wrong

## How the results are read

| Question | Where |
|---|---|
| Loading time | S1 "load" and the stopwatch; stalls in the `loading` phase |
| Stalls in play | S2–S4 `battle` counts and the worst list (phase `battle`, game time) |
| Frame times | avg fps, p95, p99 |
| Memory | est. GPU MB; atlas pages / cap; own textures; ground |
| Atlas churn | pages emptied, frames with every page busy |
| Context loss, freezing | lost contexts; freeze notes; the page reloading by itself |

## Extended runs for the iPhone freezing (V13 Phase 1, 2026-12-03)

**Switches.** An artifact passes only the part of a link after `#`, so the switches go there:
- `…/NZJq1YE38Ld22KV3YFkiUF#hdground=0`: HD ground off
- `#probe=0`: the loading probe off
- `#v13=original`: today's proportions instead of the V13 candidate
- Combine them with `&`, for example `#hdground=0&probe=0`.

The renderer panel's **test controls** also switch the V13 parts live.

**What is recorded:**
- **On the device:**
  - every diagnostics snapshot is queued on the device (`rh-diag-q`) until it is sent, so snapshots survive an unexpected
    reload and are sent at the next launch
  - a second thread (the heartbeat) notes when the game's main thread stops answering, kept in IndexedDB; the next launch
    reports "hung, then died" or "killed while running"
- **In the private build's database (owner only, declared 2026-12-03):** the snapshots, readable afterwards without copying
  anything.
- **The panel's "load" line** carries each loading stage's time: sheets, ground, crags, resources, bridge, pictures, ready,
  started. "copy stats" includes them under `load.stages`.

| Run | How | Repeat |
|---|---|---|
| A. Cold start | Close Safari completely (swipe it away), open the link, start Copper Bluffs 1 v 1 | 2× |
| B. Warm start | Straight after A: Quit mission, start the same battle again | 2× |
| C. HD ground off | As A with `#hdground=0` | 1× |
| D. Probe off | As A with `#probe=0` | 1× |
| C2. HD ground pilot (V13 Phase 2) | Copper Bluffs as A (the prebaked, compressed HD ground is the default there), then again with `#hdbake=0` (painted live, as before). Compare load, the panel's `ground res` and est. GPU MB, and any blocky look at zoom 3.5 | 1× each |
| E. Repeated battles | Five battles in a row without reloading: quit each after 2 minutes. Note whether the loading time or the stalls grow | 1× |
| F. Large battle | A 3 v 3 (skirmish against the computer on Lakes, or online with friends), 10 minutes | 1× |
| G. Sustained play | One battle for 30 minutes; copy stats at 10, 20 and 30 minutes | 1× |
| H. After an unexpected reload | If the page reloads by itself at any point, open the link again at once and play 1 minute | as it happens |

**For each run:**
- **Copy stats** at the end, with the run's letter.
- Note with a stopwatch:
  - from tapping Start to the battle moving
  - any freeze: when it started, how long it lasted, whether the page reloaded

**What to look for:**
- **Loading:** `load.stages`, and `load.why` (`ready`, `early`: the card closed after 3 s before everything was in, with `load.missing`; `cap`). Which stage takes longest, and whether C, C2 or D shortens it.
- **Stalls:** the `loading` phase against the `battle` phase, and `worst[]`'s game times. Are long stalls clustered at the
  start, after zooming, or late in long sessions?
- **Memory:** est. GPU MB and the ground figure with HD ground on against off (A against C).
- **Growth:** does anything climb from battle to battle (E) or minute to minute (G): own textures, atlas pages emptied, heap?

## V13 Phase 3: loading stability and the HD ground (iPhone, about 25 minutes)

The loading card now waits for every essential part (unit sheets, the vehicles in every side's colours, the ground, crags,
resources, bridge, pictures). The panel's "load" line and **Copy stats** show how it closed (`load.why`):
- `ready`: everything in, frames smooth: the expected result
- `unsettled`: everything in, but the frames were still uneven 8 s later (20 s from the lobby)
- `stalled`: something stopped loading for 20 s; `load.missing` names it, `load.failed` lists files that failed
- `cap`: still loading after 90 s

| Run | How | Note |
|---|---|---|
| P1. Cold start | Swipe Safari away, open the link, Copper Bluffs 1 v 1 | Stopwatch from Start to the battle moving; any freeze in the first 30 s of play; Copy stats |
| P2. Warm start | Quit mission, start the same battle again | As P1. The private build compresses the HD ground on the phone the first time, so P1 is the slowest and P2 should be clearly quicker |
| P3. Large battle | Skirmish 3 v 3 on Lakes | As P1; then play 5 minutes and Copy stats again |
| P4. HD ground off | P1 again with `#hdbake=0` (the live HD ground) | Compare load time and the first 30 s |
| P5. Look | In P1's battle, zoom fully in near wrecks, ore being mined and tank tracks, at day and at dusk | A screenshot of any blocky or smeared ground |

**Send back:** the Copy stats pastes with their run names, the stopwatch times, freeze notes (when, how long, whether the page
reloaded) and screenshots. The figure that matters most: **no freeze in the first 30 s of play** (the panel's `battle` stalls
and `worst[]` game times under 30).

## V13 HD quality recovery: rendering modes (iPhone, about 40 minutes)

The private build's **test controls** (the button under the figures) now have:
- **quality:** `prod` (today), `1x`, `2x`, `3x` (the canvas held, never stepped down) and `cand` (the improved adaptive
  candidate)
- **parts:** the candidate's pieces, each on or off: `smooth`, `lvl`, `steps`, `recover`, `top3` (native 3× at the top of
  the automatic steps), `lite30`, `recon` (the cubic filter for magnified pictures)
- **fps:** 30 or 60, live
- **test:** `large battle` (two armies of 20 fight in the middle of the screen), `emergency now` (the step-down at once, to
  see it), `log mode`

Picking a mode starts its figures afresh and keeps the previous mode's (the panel's last lines, and **Copy stats** `rqLog`):
average fps, p95, p99, stalls, GPU MB, uploads, resolution changes and context losses. Everything below is in **one battle**:
Copper Bluffs 1 v 1, zoom in to where the tanks are about a thumbnail wide.

| Run | How | Note |
|---|---|---|
| R1. Modes at 30 fps | fps 30. Pick `prod`, play 2 minutes (scroll, select, fight). Then `1x`, `2x`, `3x` and `cand`, 2 minutes each | After `cand`, pick `prod` again (this logs `cand`), then Copy stats |
| R2. Modes at 60 fps | fps 60, then as R1 | Copy stats |
| R3. Large battle | fps 30. In `prod`, `3x` and `cand` in turn: press `large battle`, watch 1 minute | Copy stats after the last |
| R4. Sustained native 3× | fps 30, `cand` with `top3` on. Play 10 minutes | Is the phone warm? Copy stats: `rsLog` shows every stage change |
| R5. Cubic filter | `3x`, then the `recon` part on. 2 minutes each | Copy stats; does anything look sharpened, or have halos? |
| R6. Screenshots | Zoom fully in on tanks and trees. Take an iPhone screenshot (it is native 3×) in `prod`, `2x`, `3x`, `3x` + `recon`, and `cand` after `emergency now` | These are the reference pictures |

**Send back:**
- the Copy stats pastes with their run names
- the R6 screenshots, as they are (not cropped or resized)
- whether the phone grew hot in R4

**What decides it:**
- **Native 3×:** whether `3x` holds a stable 30 fps (p95 under about 40 ms, no stalls over 250 ms) in R1, R3 and R4. If so,
  `top3` can be proposed.
- **The candidate:** whether `cand` stepped down less (`rsLog`) and looked better than `prod` in R3.
