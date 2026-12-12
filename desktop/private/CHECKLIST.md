# Red Horizon Rebels Test: private Windows app

Private, local build, never published. It is the Round 27 private Rebel gameplay checkpoint `a5f89348`. The game files
are identical at `46e65594`, which added only the iPhone kit and notes.

- **App:** `RedHorizonRebelsTest-2026.1204.1-x64.zip`. Inside the window the game is 2026.12.04.1 plus the Rebels candidate.
- **Engine:** the same desktop launcher as the installed Red Horizon app, `desktop/main.js` (Electron 45.4.1).
  - It runs in its own window with its own bundled renderer.
  - It opens no browser and needs no server.

## It sits beside your current app

| | Red Horizon (current) | Red Horizon Rebels Test (this one) |
|---|---|---|
| App folder | `%LOCALAPPDATA%\Programs\red-horizon` | `%LOCALAPPDATA%\Programs\Red Horizon Rebels Test` |
| Saves and settings | `%APPDATA%\Red Horizon` | `%APPDATA%\Red Horizon Rebels Test` |
| Updates | From the public releases | None (never updates itself) |
| Network | Online play, accounts, match reports | None: every outside request is blocked |
| Window title | Red Horizon | Red Horizon Rebels Test (private) |

- **Your saves are separate.** Existing saves are not visible in the test app, and test-app saves never reach the current app.
- **Offline only.** Online play, sign-in, cloud saves and match reports don't work in the test app. That's on purpose, so
  test games stay out of the shared leaderboard.

## Steps (on the PC)

1. Close Red Horizon.
2. Run **`1-Backup-Red-Horizon.bat`**.
   - It copies your current app and saves to `Documents\RedHorizon-backup-<date>`.
   - It only copies; nothing is changed.
   - Check that the folder exists and holds files.
3. Put the zip and **`2-Install-Rebels-Test.bat`** in the same folder, then run the .bat.
   - It unpacks the app (about 610 MB) and adds Desktop and Start menu shortcuts.
   - Windows SmartScreen may warn on first start, because the app is unsigned: choose "More info", then "Run anyway".
4. Turn off Wi-Fi or unplug the network, so the offline start is proven. Then double-click **Red Horizon Rebels Test**.

## Windows checks to tick

| # | Check | How | Result |
|---|---|---|---|
| W1 | Starts offline to the main menu | Network off, double-click the shortcut | |
| W2 | Menu offers Allies, Soviets, Rebels and Copper Bluffs | Skirmish → your faction list → the map list | |
| W3 | Rebels v Soviets on Copper Bluffs starts | Your faction Rebels, enemy Soviets, Copper Bluffs, Start Game | |
| W4 | Hardware WebGL | Stay in that battle over 90 seconds, then run `3-Show-GPU-Check.bat` | |
| W5 | Save mid-match | Options (pauses and autosaves) → Saved games → Save in slot 1. Note the battle clock | |
| W6 | Full close | Close the window, then check Task Manager shows no "Red Horizon Rebels Test" | |
| W7 | Reopen and continue | Double-click again → Continue shows "Rebels vs Soviets … <clock>" → same battle, same clock, runs on | |
| W8 | Allies start from the menu | Options → Quit mission (tap twice) → Skirmish → Allies v any, Start Game | |
| W9 | Soviets start from the menu | Same, with Soviets | |
| W10 | Current app untouched | Open the old Red Horizon; its Continue and saves are as before | |

- **W4 passes** when the GPU check shows:
  - `Hardware WebGL : True`
  - your real graphics card under "GPU (game)", such as NVIDIA, AMD or Intel, not "SwiftShader", "Microsoft Basic Render" or "WARP"
  - frames drawn above 0
- **If W4 says False,** send the file `%APPDATA%\Red Horizon Rebels Test\gpu-check.json`.

## Removing it later

1. Delete `%LOCALAPPDATA%\Programs\Red Horizon Rebels Test` and the two shortcuts.
2. Delete `%APPDATA%\Red Horizon Rebels Test` only if you also want its saves gone.

## What was checked before delivery (EMULATED, not Windows)

- **Where it ran:** the same app built for Linux, from the same files and launcher, driven through its real window
  (`tools/kit/desktop-private-check.js` under a virtual display). There was no GPU, so WebGL was off and the game used
  its 2D fallback. The GPU report correctly said `hardwareWebGL: false`.
- **Result:** 14 of 14 checks passed.
  - Offline: example.com and the Supabase API were both blocked.
  - Menu sides: allies, soviets, rebels.
  - Rebels v Soviets on Copper Bluffs started.
  - Saved at 0:45 in the autosave and slot 1.
  - Closed fully, reopened, and Continue read "Rebels vs Soviets · Normal · 0:45".
  - The battle continued at 45.3 s with the same 6 units and 3 buildings and kept running.
  - Allies v Soviets and Soviets v Rebels started from the menu.
- **Windows exe:** cross-built from Linux. Its icon and version details were checked by reading them back. It was not
  started on Windows.
