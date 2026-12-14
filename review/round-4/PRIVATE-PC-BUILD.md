# Red Horizon Combat Test: private Windows build (Round 4, Checkpoint A)

| | |
|---|---|
| App | **Red Horizon Combat Test** 2026.1213.4 (private, offline, Windows x64) |
| Game inside | 2026.12.12.5 with the Round 3 combat-controls work, unchanged in gameplay |
| Checkpoint A source commit | `843c5b5cd89546ca436cbbbfbe3be1c2299d8e58` (branch `claude/aftermath-smart-attack`, local only, not pushed) |
| Archive | `RedHorizonCombatTest-2026.1213.4-x64.zip` (384 MB) |
| SHA-256 | `cc3a337c05b8b6791b83c5cfddd1a245d0817a80c786fd21b39cb9d3b668429c` |
| Installs to | `%LOCALAPPDATA%\Programs\Red Horizon Combat Test` |
| Saves, settings, cache, diagnostics | `%APPDATA%\Red Horizon Combat Test` |
| Public app (untouched) | `%LOCALAPPDATA%\Programs\Red Horizon`, data in `%APPDATA%\Red Horizon` |

Not published anywhere, not on GitHub Releases, no update feed.

## Easiest: the one-file installer

**`RedHorizonCombatTest-Setup-2026.1213.4.exe`** (337 MB, SHA-256 `f05b7e2176cf505a0a4f21be88613c3e9fbe1eb1bd87077c022b55ba6afdcc9a`):
double-click it. It installs for you only (no admin) to `%LOCALAPPDATA%\Programs\Red Horizon Combat Test`, adds Desktop and
Start menu shortcuts, and starts the game. SmartScreen: *More info* → *Run anyway*. To remove it: Settings → Apps → "Red Horizon
Combat Test (private test)" → Uninstall (keeps the saves in `%APPDATA%\Red Horizon Combat Test`). Same app as the zip below
(source `843c5b5c`). Built with NSIS directly (`desktop/private-combat/installer.nsi`), not run on Windows by me.

## Install, back up, uninstall with the zip (alternative)

Put the zip and the four `.bat` files in one folder (for example `Downloads\Combat Test`).

1. **`1-Backup-Red-Horizon.bat`** (optional, recommended): copies the public app's saves and settings to a dated folder on
   your Desktop. The test app never reads them, so this is only a precaution.
2. **`2-Install-Combat-Test.bat`**: unpacks the zip to `%LOCALAPPDATA%\Programs\Red Horizon Combat Test` and adds
   "Red Horizon Combat Test" to the Desktop and the Start menu. Windows SmartScreen may warn that the app is unsigned:
   *More info* → *Run anyway*.
3. **`3-Show-GPU-Check.bat`**: after the first start, shows which GPU the app is drawing with (it should name the RTX 5080,
   not "Microsoft Basic Render" or "SwiftShader").
4. **`4-Uninstall-Combat-Test.bat`**: closes nothing for you (close the app first), removes the app folder and both
   shortcuts, then asks whether to delete its saves and settings too (default: keep). It never touches the public app.

Checking the download: in PowerShell, `Get-FileHash RedHorizonCombatTest-2026.1213.4-x64.zip` should print the SHA-256 above.

## Isolation

| Requirement | How | Evidence |
|---|---|---|
| Distinct identity | appId `io.github.trdaniels90.redhorizon.combattest`, product name and exe "Red Horizon Combat Test", window title "… (private)" | packaged `package.json` read from the Windows `app.asar`; exe version resource 2026.1213.4.0 |
| Own install, saves, settings, cache | own install folder; `userData` set to `%APPDATA%\Red Horizon Combat Test` before anything loads; Chromium's cache and storage live under it | main.js; Linux twin: data written only under `~/.config/Red Horizon Combat Test` |
| Never replaces the public app | different folder, exe name, appId and shortcuts; no installer that registers an uninstall entry | packaged files |
| Never reads the public saves | different data folder; nothing reads `%APPDATA%\Red Horizon` | main.js |
| No update system | `setupUpdates` returns at once in private mode; `publish: null`; no `app-update.yml` in `resources` (only `app.asar`) | packaged files |
| No public multiplayer or accounts | every non-local request cancelled (`app:`, `file:`, `data:`, `blob:` only), DNS mapped to nothing, non-proxied WebRTC disabled; Online, Leaderboard, Profile and Community hidden | Linux twin: example.com and the Supabase project both blocked; buttons hidden |
| No outside links or navigation | external browser handler off in private mode (links do nothing); `will-navigate` / `will-redirect` blocked outside `app://game/` | Linux twin: `window.open` and `location.href` to a website both refused, page stayed |
| **Fails closed** (the reviewer's fail-open concern) | private mode needs both the package marker `rhPrivate` and a matching `game/private-build.json`; a missing, unreadable or label-less manifest, a mismatch, a manifest in an unmarked package, or the public name stops the app with an error box (exit code 2) before any window, data folder or network | `tools/kit/desktop-fault-check.js`: 6 broken copies refuse to start, the untouched copy starts (7/7) |

**What this does not claim.** Packaged-file inspection and the Linux twin are not a Windows run. The app has not been
started on Windows by me. The network block is enforced in the app's own session (request filter, DNS rule, WebRTC policy);
it is not a firewall, and Windows itself (SmartScreen, crash reporting outside the app) is not covered. "Offline" means the
game page cannot reach the internet, tested on Linux only.

## Defaults on first start

Modern RTS mouse (legacy in Options → Mouse), render scale 2× (steps down to 1× only if the GPU is slow), effects Standard,
Auto Dispatch OFF, Guard stance, WASD camera, ordinary combat AI. Diagnostics on: the **DIAG** button (top corner) opens the
panel; its HUD shows build, commit, GPU, window and render size, sim cost, aftermath counts, Smart Area Attack timing and errors.

## Diagnostics export

DIAG → **Save to file** writes `red-horizon-diag-<date>.json` to Downloads (Windows asks where to save); **Export (copy)**
puts the same text on the clipboard. The `pc` part holds:

- build (app, game, commit), OS, GPU and vendor, graphics API (WebGL 2 through ANGLE / Direct3D 11), hardware acceleration
  (flags software rendering), screen, window, DPR, render scale, canvas size, frame limit (none set by the game: vsync);
- **one window per setting** (effects level × render scale × window size), so Low, Standard and High after the same battle
  stay separate: average FPS, frame time mean/p50/p95/p99 (1 ms bins), five worst frames with times, stalls over 250 ms,
  frames over 33 ms, game update and draw ms, simulation ms per step and worst step, pathfinding ms and paths found, draw
  calls, peaks of units, effects, aftermath, scars, marks and projectiles;
- every setting change with its clock and game time (effects, render scale, window size, mouse scheme, Auto Dispatch, map);
- Smart Area Attack: each order's own time (initial assignment), units and targets, and **the gap to the next frame** (an
  input stall shows here), plus the quarter-second reassignment upkeep (passes, average, worst, passes over 2 and 8 ms);
- memory (JS heap), error count; the older snapshots and stall records follow.

Diagnostics only read the game. They wrap two Smart Area Attack functions with a timer and count frames; they change no
game state (the cosmetic-isolation proof in Round 3 covers the game with diagnostics loaded in the same way).

## Known limitations

- Unsigned: SmartScreen warns on first start.
- The diagnostics build tries to upload snapshots and keeps them queued on the device when blocked (harmless; the queue is capped).
- Draw calls read empty when the WebGL renderer is not drawing (2D fallback); the GPU line reads "no WebGL" then.
- Not tested on Windows by me; the Linux twin uses software WebGL, so none of its frame numbers say anything about the RTX 5080.
- Online play, accounts and leaderboards are unavailable by design.

## Checks run on this build (Linux twin of the same source and config)

`tools/kit/desktop-private-check.js` 19/19: menu, title, offline, Rebels v Soviets on Copper Bluffs, factions, defaults, hidden
online parts, build marker, diagnostics export (windows, percentiles, changes), GPU report, save, reopen, Continue, battle runs,
Allies and Soviets starts, blocked navigation. `tools/kit/desktop-fault-check.js` 7/7.
