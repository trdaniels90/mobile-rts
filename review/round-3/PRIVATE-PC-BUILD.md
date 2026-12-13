# Private PC test build: "Red Horizon Combat Test"

**Private. For Taylor only. Not published, not uploaded anywhere, not a release.** It was built in the cloud session
from the Round 3 candidate and exists only as a file handed over in that session.

## What it is

- The existing Windows app (`desktop/`, Electron) built with a separate identity: app id
  `io.github.trdaniels90.redhorizon.combattest`, name "Red Horizon Combat Test"
  (`desktop/private-combat-builder.json`). It installs to its own folder and keeps its saves in its own
  `%APPDATA%\Red Horizon Combat Test`. **The installed Red Horizon, its saves and the Rebels Test app are not touched.**
- It uses the app's existing private mode (`desktop/main.js`, `PRIVATE`): it **never updates itself** (the public
  releases would otherwise replace it) and it is **offline**: every http, https and WebSocket request is cancelled, so
  no match reports, no sign-in, no online play. Skirmish only.
- Game version label 2026.12.12.5 plus this work; the commit is shown on the diagnostics readout.
- File: `RedHorizonCombatTest-2026.1213.3-x64.zip` (about 385 MB; about 640 MB unpacked). Windows 10 or 11, 64-bit.
  It is not code-signed, so Windows SmartScreen may ask once ("More info", then "Run anyway").

## Install and start

Keep the zip and the three `.bat` files from `desktop/private-combat/` in one folder.

1. (Optional) `1-Backup-Red-Horizon.bat`: copies the public app's saves to a dated folder first. The test app does not
   touch them; this is belt and braces.
2. `2-Install-Combat-Test.bat`: unpacks to `%LOCALAPPDATA%\Programs\Red Horizon Combat Test` and makes Desktop and
   Start-menu shortcuts.
3. Double-click **Red Horizon Combat Test** on the Desktop.

Without the scripts: unzip anywhere and run `Red Horizon Combat Test.exe`.

To remove it: delete the install folder and the two shortcuts; delete `%APPDATA%\Red Horizon Combat Test` only if its
saves should go too.

## Diagnostics

Diagnostics are on in this build (the game's own `src/diag.js`, normally only in the owner's diagnostics build).
Nothing is uploaded: the app is offline.

- **Readout, bottom left** (updates twice a second):
  - build label, game version and commit
  - frames a second, average and worst frame time over the last half second
  - units, projectiles, effects, paths waiting
  - the GPU and renderer WebGL reports (if this says SwiftShader, WARP or "Basic Render", the game is not on the GPU)
  - window size, device pixel ratio, the frame's real size in pixels (the render scale), zoom
  - simulation cost per step (average and worst, ms)
  - aftermath: the setting, the total and the count of each kind; permanent ground marks; live effects
  - Smart Area Attack: engagements open, the last order's time and the worst, the worst upkeep pass
  - draw calls (the "calls" figure), estimated GPU texture memory
  - errors caught so far
- **DIAG button, top right**: the panel with isolation switches (no shadows, no particles, resolution caps...),
  *HUD on/off*, and *Export (copy)*, which copies everything recorded (frame-time history, stalls, errors with stacks,
  device and GPU details) to the clipboard. Paste that into a message after a session, especially after a stutter or
  an error.
- `3-Show-GPU-Check.bat` prints the GPU report the app writes 8 s and 90 s after starting (start a battle within 90 s).
- F9 (PC test) starts a staged test fight; F6 cycles the keyboard scroll speed.

## How it was built

From `desktop/`, on the candidate commit:

```
node scripts/prep-private.js combat-r3 "--title=Red Horizon Combat Test" --diag --pctest --commit=<commit>
npm i --no-save resedit@2
npx electron-builder --win zip --x64 --config private-combat-builder.json --publish never
```

## What was checked, and what was not

- **Checked here:** the same configuration built for Linux was started under a virtual display and driven through its
  real window by `tools/kit/desktop-private-check.js`: starts to the menu, window title, outside requests blocked,
  Rebels v Soviets on Copper Bluffs starts, a save, a full close, reopen, Continue, Allies and Soviets battles:
  see `results/private-app-check.txt`. The readout itself is screenshot 12 (taken in the browser with the same build
  switches).
- **Not checked:** the Windows executable has never been started (the cloud container cannot run Windows programs).
  The NSIS installer is not built for the same reason; the zip and the install script stand in for it. GPU use,
  frame rate and memory on a real PC are exactly what this build is for and are unknown.
