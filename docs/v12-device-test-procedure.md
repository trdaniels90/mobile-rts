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
