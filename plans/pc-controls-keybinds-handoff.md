# Handoff: Options → Controls, order keys, control groups, Jump to alert (2026-12-04)

Branch `claude/cross-platform-game-k2d9lb`. Commits: `3b43982` (the feature), `56834f6` (Controls page: no empty box
beside Esc), `079e224` (fixes for the four review findings; see "Review fixes" below), merged with the branch tip
`a63cb25` in `d51fc83`, `58234d8` (key repeats keep the modifier rules), `3f72aa6` (building controls: the structure
panel over the structure, Repair and Sell modes; see "Building controls"), and **the desktop sidebar, tip `2cc767f`
(tabs, card polish, Support Powers tray and the All powers panel; see "Desktop sidebar")**.

**Private PC test build:** https://claude.ai/artifact/TsUDM4i4Fr7q9XtKfKpWfU (rebuilt with `--pctest` from `2cc767f`,
artifact version `1796364550-82b2`). Production (owner's build, testers' build, `main`), the live game server and the live
Supabase schema were not touched by this work.

Everything new is behind `Keys.NEW` in `src/keys.js` (true only in the PC test build: `--pctest` or `?pcproto=1`).
Production keeps its keys and ignores saved bindings. Full notes: "PC controls, pass 4" in `docs/NOTES.md`.

## Default key map

| Action | Keys | |
|---|---|---|
| Scroll up / left / down / right | W or ↑ / A or ← / S or ↓ / D or → | unchanged |
| Centre on home | H | unchanged |
| Scroll speed (Slow, Normal, Fast) | F6 | unchanged |
| Pause | P or Space | unchanged |
| Cancel or deselect | Esc | unchanged, fixed (Esc can never be rebound) |
| Test fight | F9 | unchanged, PC test build only |
| Stop | X | new |
| Guard | G | new |
| Attack move | Q | new (the selection; nothing selected: every unit, as the AUTO picker) |
| Attack ground | F | new |
| Unload at | U | new |
| Select all units on screen | E | new |
| Jump to combat alert | J | new (J was free) |
| Control groups | Ctrl+1..9 keep, 1..9 select, twice within 400 ms centres the view | new, fixed |

None of the new defaults clashed with an existing key. Reserved (can't be bound): Tab, F5, F12, F11 (full screen), Enter
(chat), Esc, 1–9 and the keypad numbers (groups), and the modifier keys. No binding fires with Ctrl, Alt or Cmd held.

## Edge scrolling fix (`f904a79`, 2026-12-04, PC test build)

**Private PC test build:** https://claude.ai/artifact/TsUDM4i4Fr7q9XtKfKpWfU, rebuilt with `--pctest` from `f904a79`,
artifact version `1796377568-03d1`. The owner's build, the testers' build (`main`, 2026.12.04.1), the server and Supabase
were not touched. Edge scrolling is on every computer, so this fix will reach them with the next release.

**What was wrong:** the right zone was the seam between the battlefield and the sidebar, not the window's right edge. The
top zone was just under the top strip. Only the battlefield tracked the pointer, and the HUD sides waited 150 ms first.

**Now** (`src/ui.js`: `gameRect`, `edgePtr`, `edgeDir`):
- **Zones:** each is 10 CSS px inside one of the four outer edges of the game. `gameRect` joins the battlefield, the top
  strip and the sidebar, so the zones follow the game in a browser window, an embedded frame or full screen. The right
  zone lies beyond the sidebar, and the seam no longer scrolls.
- **Controls:** over a button, card, tab, the radar or a support power, only the outer 3 px gutter scrolls.
- **Timing:** there is no wait on any side. All four sides and the corners pan at the same speed (`PAN_SPEED`, 875 px/s
  on Normal).
- **Stops:** when the pointer leaves the zone or the page, when the window loses focus or Options opens, when Edge scroll
  is off, and during a middle-mouse drag.
- **Unchanged:** wheel zoom and diagonals.

### Test results

| Test | Result |
|---|---|
| `tools/sim/edge-scroll.js` (new, real mouse). Window 1280x720, full screen, and a 1100x620 frame inside a page. Checks: the four edges and four corners; equal speed (175/175/175/175 in the window and in full screen); the seam, the middle, a card, a tab, the radar, a power and AUTO all stay still; the 3 px gutter on the radar and AUTO; stopping off the edge, out of the window or frame, in the background, with Options open and with Edge scroll off; middle-mouse drag; wheel zoom | PASS |
| `tools/sim/pc-controls.js` (its edge checks now expect the seam to stay still and the window's right edge to pan at 875 px/s) | edge checks PASS. The "tank over ground" cursor check is flaky: two runs failed and one passed, and it also fails on the code before the fix |
| `tools/sim/pc-sidebar.js`, `tools/sim/pc-powers.js`, `tools/sim/keybinds.js` | PASS |
| `tools/sim/pc-buildings.js` | PASS. Earlier runs failed on a different check each time: pan overshoot, repair during a raid, sell, switching. A temporary log showed edge scrolling never fired in those runs |
| Built single file (`--pctest`): starts with no errors on a desktop and on a phone | PASS |

The "production" cases of pc-sidebar and pc-buildings now check a phone on the release build, because computers have had
the tabbed sidebar and the panels since 2026.12.04.1.

## Desktop sidebar (tip `2cc767f`, 2026-12-04)

PC test build on a computer only (`FIX_UI`); touch layouts unchanged. Notes: "PC controls, pass 6: the tabbed sidebar" in
`docs/NOTES.md`.

- `1c44c63`, `5b9f365`, `5c01194`: four tabs (Build, Defense, Infantry, Vehicles) over a two-column grid.
- `34c3d34`: revision (shorter radar, word tabs, name strips, quieter frames, grouped powers, wider sidebar).
- `300ec3e`, `b32cb7d`, `a4cf7bb`: polish (larger, brighter card art; dim only when it cannot be ordered, with the reason
  named: QUEUE FULL, MAX, PADS FULL; count top left, price top right, progress bar along the art; ready light vs work bar on
  tabs; Support Powers tray of fixed height with MORE, pins and fuller tooltips).
- `e1a8614`, `2e759bc`, `2cc767f`: **All powers panel.** MORE opens "All powers" (the tray keeps "Support Powers"). Rows
  in four columns: icon, name (wraps between words), status of fixed width (READY or n%), pin. The panel is at least 248 px
  wide, so "Paratroopers" stays on one line. The pin is its own button (`aria-pressed`, "Pin X to tray" / "Unpin X from tray",
  tooltip "Pin to tray" / "Unpin from tray", solid gold when pressed) and changes only the pin; "In tray" marks tray
  visibility apart from pinning. Pins persist in `localStorage['rh-power-pins']`. A ready pick closes the panel as
  targeting starts; a charging pick leaves it open; Esc cancels targeting. Tooltip order kept: effect, target, readiness
  (charge % and time left). MORE keeps its hidden-ready count.

### Screenshots

- Sidebar before and after, Build and Vehicles: `plans/img/pc-sidebar-{before,after}-{1280x720,1920x1080}-{build,vehicles}.jpg`
- Tray (three powers): `plans/img/pc-powers-tray-{1280x720,1920x1080}.png`
- Six powers, tray with MORE and "ready" badge: `plans/img/pc-powers-more-*.png`
- All powers panel open: `plans/img/pc-powers-panel-*.png`; with pins: `plans/img/pc-powers-pinned-*.png`
- Targeting after a ready pick (panel closed): `plans/img/pc-powers-targeting-*.png`

### Test results (on `2e759bc`, unchanged code at `2cc767f`)

| Test | Result |
|---|---|
| `tools/sim/pc-powers.js` (1280x720 and 1920x1080: six-power overflow, column alignment, Paratroopers/46% gap, long-name wrap, scroll, pin labels, pin only changes pin, reload persistence, slot unpin, hidden-ready count, charging pick stays open, ready pick closes and targets, Esc cancels) | PASS |
| `tools/sim/pc-sidebar.js` (19 checks) | PASS |
| `tools/sim/pc-buildings.js` (31) | PASS |
| `tools/sim/pc-controls.js` (19) | PASS |
| `tools/sim/keybinds.js` (67) | PASS |
| `node --check` on every `src/*.js` and the new tools | PASS |
| Built single file (`--pctest`) in headless Chromium: game starts, tabs shown, no errors | PASS |

Production (owner's build, diagnostics, `main`/testers), the game server and Supabase were not touched.

## Building controls (`3f72aa6`, 2026-12-04)

These changes apply only to computers running the PC test build (`FIX_UI` in `src/ui.js`). Touch screens and production are unchanged. Full notes are in
"PC controls, pass 5" in `docs/NOTES.md`.

- **Before starting:** the request said the desktop selection panel no longer had Repair or Sell, but on the tip (`1ee0c82`) it still
  did (`selButtons`: REPAIR and SELL/CONFIRM for any structure of yours). They are now left out on computers in the test build.
  The touch panel keeps them.
- **The structure panel (`placeSelbar`, runs every frame):**
  - When one structure is selected, its panel sits 6 px above it on screen, centred, in a compact style. It goes just below the structure when there is no room above.
  - It follows the structure as the view pans and zooms.
  - It stays on the battlefield, below the top strip and clear of the sidebar.
  - It is hidden while the structure is off the battlefield, and goes when the structure is deselected or destroyed.
  - RALLY, NO RALLY, PRIMARY and UPGRADES stay where they apply.
  - Its buttons are page elements over the battlefield, so clicking them never reaches the battlefield.
  - A units' panel stays in its old place.
- **REPAIR and SELL** sit in a row of their own directly under the radar (`#fixBar`). The row shows only in a battle you command:
  not when watching, in a replay, or after the end.
  - **Repair mode:**
    - A wrench cursor appears over your structures that are damaged (or already repairing).
    - Each click starts that structure's repair, or stops it if it is already repairing, and the mode stays on, so several structures can be repaired in a row.
    - Anywhere else shows the "not allowed" cursor; clicking there explains why and does nothing.
  - **Sell mode:**
    - A dollar cursor appears over your structures, except the Construction Yard and structures already being sold.
    - The structure under the pointer gets a red dashed outline and a "SELL FOR $n" label.
    - The first click picks it ("CLICK AGAIN: SELL FOR $n"). A second click within 2.5 s sells it, the same timing as the touch panel's CONFIRM, and ends the mode.
    - A second click within 600 ms (a double click) is ignored.
    - While Sell mode is on, the button pulses red, the battlefield has a red frame, and a bar at the top names the mode.
  - **Ending a mode:**
    - Esc, a right-click, pressing the lit button again, or pressing the other mode's button ends it.
    - So does any other order that waits for a click on the battlefield: ATTACK GROUND, UNLOAD AT, Attack move, RALLY, placing a structure or wall, or a power.
    - Starting Repair or Sell also cancels any of those that is waiting.
  - **Validation and online:** both modes call the existing `setRepair` and `sellStructure`, which guests already send to the
    host or server (netcore.js `COMMANDS`, own structures only). The interface sends nothing for a target it refuses.
- **New pixel-art cursors and button icons:** `repair` (a wrench) and `sell` (a dollar sign).

### Screenshots (from `tools/sim/pc-buildings.js`, with the mouse cursor drawn in)

- The structure panel just above the selected Barracks, with only PRIMARY, RALLY and the close button. REPAIR and SELL are under the radar:
  ![panel](img/pc-buildings-panel.png)
- Repair mode during a raid: the wrench cursor over a damaged Refinery, which is outlined and labelled, with the mode bar at the top:
  ![repair](img/pc-buildings-repair.png)
- Sell mode, first click made: a War Factory in a crowded base waiting for the confirming click, with the dollar cursor, the red frame and the pulsing SELL button:
  ![sell](img/pc-buildings-sell.png)

### Test results

- **`node tools/sim/pc-buildings.js <repo> [shots dir]` (new):** PASS, 31 checks, 2 runs in a row on the final code. It covers:
  - **Panel position:**
    - just above the Barracks (6 px), centred, about 258 x 36 px
    - follows a held-D pan (−393 px) and a wheel zoom (2 to 3)
    - goes below at the top edge
    - stays on the battlefield at the left edge (6 px) and the bottom
    - clear of the sidebar at the right edge
    - hidden off the battlefield, and back when the structure returns
  - **Panel buttons and hiding:**
    - PRIMARY, RALLY and the close button each give 0 battlefield clicks and only their own command.
    - Esc hides the panel, and so does destroying the structure.
    - A units' panel stays at the top left.
  - **Repair mode, while a 3-tank raid hits the base:**
    - The button lights and the mode bar shows.
    - Three damaged structures are repaired in a row with the wrench cursor, staying in the mode.
    - A structure at full health, an enemy structure and bare ground all show the "not allowed" cursor, send nothing, and keep the mode on.
    - Repairs heal and cost credits.
  - **Ending modes:**
    - Esc, a right-click and the button again each end Repair.
    - F (attack ground) ends Repair. REPAIR then drops the waiting attack ground. Q (attack move) ends Sell.
  - **Sell mode, crowded base (8 units around the target):**
    - The button lights red and the battlefield gets its frame.
    - The Construction Yard, an enemy structure and ground are refused, and nothing is sent.
    - The sell cursor appears, with "SELL FOR $n" matching world.js's refund.
    - A double click only picks the structure, and nothing is sold.
    - The confirming click sells that Power Plant alone: no other structure is sold and every unit survives. The mode ends and the sale completes.
    - A pick lapses after 2.5 s.
    - Esc cancels, and the next click selects normally.
    - Switching between the modes works, and right-click ends Sell.
  - **Online** (game server in-process, two browser guests):
    - Repair from a guest reaches the server's battle.
    - An enemy structure is refused, and nothing is sent.
    - Sell (two clicks) sells the Barracks on the server and ends the mode.
  - **Phone and production:**
    - An emulated iPhone landscape running the test build, and production on a computer, show no REPAIR or SELL by the radar.
    - Their panel is unchanged, with REPAIR and SELL, in its old place.
- **Existing suites:**
  - `node tools/sim/keybinds.js`: PASS, 67 checks.
  - `node tools/sim/pc-controls.js`: PASS, 19 checks.
  - `node --check` passes on every `src/*.js`.
- **Built test file:** starts a battle with no page errors.
- **Test-only hooks** (read only): `__ps.bldBox`, `__ps.fieldRect`, `__ps.fixMode`.
- **Pending:** nothing new for rollout. The building controls ship with the rest of the PC test build. Release steps are below.

## Review fix: repeats and modifiers (`58234d8`, 2026-12-04)

- **Found on the tip (`56bd744`):** yes, the issue was still there. In `src/ui.js`, the keydown handler's repeat branch added pan keys
  before the Ctrl/Alt/Cmd check. Ctrl+Arrow held down was ignored on the first press but started panning once
  auto-repeat began.
- **Fix:** a repeat now follows the first press's rules.
  - It pans only with no Ctrl, Alt or Cmd held, and it starts the pan clock just as a first press does.
  - Every other repeat does nothing.
  - Ctrl+1..9 is untouched: the group code still takes it before the modifier check.
- **Regression checks** (`tools/sim/keybinds.js`):
  - Control+→, Alt+→ and Meta+→, each held through 12 repeats, leave the camera where it was.
  - These checks fail on the old code: the camera moved 293, 191 and 176 px.
  - D held through repeats pans at 875 px/s (674 px, want 675) and moves 0 px after release.
  - Q held arms Attack move once.
  - 1 held selects group 1 without moving the view. Two deliberate presses of 1 still centre it.
  - Ctrl+1 keeps the current selection (2 tanks) as group 1.
- **Results:**
  - `node tools/sim/keybinds.js`: PASS, 67 checks, 3 runs in a row.
  - `node tools/sim/pc-controls.js`: PASS, 19 checks.
  - `node --check` passes on every `src/*.js`.
  - The built test file starts a battle with no page errors.
- **Rollout:** nothing new. The "Pending before release" steps below still apply.

## Review fixes (`079e224`, 2026-12-04)

Before starting, I checked the branch tip (`a63cb25`): nothing after `c467522` touched `src/keys.js`, the keydown code in `src/ui.js` or
`supabase/settings.sql`, so none of the four findings had been addressed.

1. **Account isolation (`src/keys.js`).**
   - Keys are now stored per account: `rh-keys:<user id>` for each account, and `rh-keys` for signed out.
   - `Keys.scope` is the account in use, and a generation count rises on every sign-in, sign-out or switch (`useScope`, run from `Account.onChange`). A switch loads that account's own copy and drops any save still waiting.
   - Every request records its account and generation (`call`). An answer is applied only when both still match and the same account is still signed in. Otherwise it is dropped.
   - So a late `my_settings` or `set_keybinds` answer for account A changes nothing after a sign-out or a switch to B, and A's keys are never sent to B.
   - Signed-out keys are never sent anywhere.
2. **Clock skew (`supabase/settings.sql`, `src/keys.js`).**
   - Both functions now return the server's `now`. keys.js keeps the difference (`skew`) and stamps each edit with server time.
   - `set_keybinds` keeps `least(p_at, now)`, so no stamp is later than the server's own clock.
   - A row already stamped in the future reads as written at its `updated_at`, and is set back to that on the next save, so a later edit from any computer wins.
   - A local copy stamped in the future counts as now.
   - `set_keybinds` returns `{ binds, at, now, saved }`. When `saved` is false, the computer takes the account's newer keys.
   - The page shows the real sync state: saving, synced, updated from the account, offline, `error <HTTP code>`, or refused. The keys keep working on the computer in every state.
3. **Reserved group keys.**
   - One classifier, `Keys.group(e)`, is used by both key capture and play. It decides by `e.code` (`Digit1`-`9` or `Numpad1`-`9`) and falls back to `e.key`.
   - On a US keyboard, Shift+1 (`!`, code `Digit1`) is refused as a binding and picks group 1 in play.
   - Keypad 1 and Shift+keypad 7 are refused too.
4. **Key repeat (`src/ui.js`, PC test build only).**
   - A held key's repeat events (`e.repeat`) are ignored, except for the scroll keys, which still pan.
   - Holding Q arms Attack move once. Holding 1 picks group 1 once and does not centre the view; two real presses still centre it.
   - The Controls page also ignores repeats while it waits for a key.
   - Production keyboard handling is unchanged.

### Verified

- **`node tools/sim/keybinds.js <repo>`:** PASS, 62 checks, 3 runs in a row on the final code. New regression checks:
  - **Repeat:**
    - Q held with repeats arms once.
    - 1 held selects group 1 without moving the camera; two presses centre it.
    - D held pans at 875 px/s.
  - **Group keys:**
    - Shift+1 picks group 1 in play, through Playwright's key and through a synthetic `!` with code `Digit1`.
    - The Controls page refuses Shift+1, 5, keypad 1, Shift+keypad 7 and the synthetic `!`.
  - **Accounts:**
    - Sign out while A's save is held: the signed-out keys are in use, A's late answer changes nothing, and the save lands only in A's account.
    - A key chosen while signed out reaches no account.
    - Switch from A to B while A's `my_settings` is held, with A's account changed meanwhile: B starts from its own keys, A's answer is dropped, and none of A's or the signed-out keys reach B.
    - B's edit goes to B only.
    - Switch from B back to A while B's save is held: B's answer is dropped, and A gets its own keys back.
    - The signed-out keys return after signing out.
  - **Clocks:**
    - On a computer an hour fast, an edit is stamped within 5 s of the server's time.
    - A later edit from a computer with the right clock wins, and the fast computer takes it.
    - A future-dated row in the mock recovers: the next edit is kept.
  - **Sync state:**
    - A refused save shows "refused", and the key still works.
    - A server 500 shows "error 500", and the key still works.
- **Existing checks:** all of them still pass. Two checks were made reliable:
  - The local-copy checks sign out and back in instead of reloading. Headless Chromium sometimes reloaded a `file://` page before a fresh `localStorage` write was stored.
  - The online "Q then a click attack-moves" check polls for the order instead of reading it once after a fixed 800 ms. That check failed once in about six runs.
- **`node tools/sim/pc-controls.js <repo>`:** PASS twice. One earlier run failed on "tank over ground: order given null". It passed on the next run and also passes without these changes. It uses only the mouse, so it is a pre-existing flake and not part of this work.
- **`node --check`** passes on every `src/*.js`. The built test file starts a battle with no page errors.
- **`supabase/settings.sql`** on a local Postgres 16 (not applied to the live project):
  - It runs twice cleanly over the old version.
  - A fast-clock stamp is held to the server's now, and a later edit then wins.
  - An older edit is refused, and the kept keys come back.
  - A future-dated row reads as its write time, and the next edit is kept.
  - Malformed and signed-out saves are refused, and anon is denied.

## Test results (feature, `3b43982`)

- `node tools/sim/keybinds.js <repo>`: **PASS** (the last three runs in a row, after the final fixes). It covers:
  - **Single player, through real keys and clicks:**
    - X, G, F, Q (selection, and every unit with nothing selected), U (Transport, button lit, unload cursor) and E. X does nothing with no selection.
    - Esc lets an armed order go.
    - Ctrl+1 then 1; twice quickly centres the view; dead and captured units are left out; Ctrl+2 with nothing selected clears the group.
    - Alerts from real `damage()`: five kept, newest first; J steps back and wraps round; still there after a save and Continue.
    - Typing in a text field gives no order.
  - **Controls page:**
    - Rebinding works: the old key goes dead and the new key works in battle.
    - Esc cancels a capture and the menu stays open. Tab is refused with a reason.
    - A clash names the other action; Cancel keeps both, Swap swaps them.
    - Backspace clears a key. Changes are kept after a reload, and Reset to defaults works.
  - **Account sync (mock of `supabase/settings.sql`):**
    - A change is sent to the account, and a second computer picks it up at sign-in.
    - A newer edit on either side wins.
    - Offline, the new key works at once, the page says the account couldn't be reached, and the account is updated when back online.
  - **Online (game server run in-process, two browser guests):**
    - X and Q reach the server's battle.
    - Ctrl+3 / 3 works on the guest.
    - An alert from the server arrives with its spot, and J goes there.
    - Typing "xgqfue3j" in chat sends no command.
  - **Production:** no Controls button, the new keys do nothing, and P still pauses.
- **`tools/sim/pc-controls.js`:** PASS on the last two runs. One run before that ended FAIL, but its output was cut off, so I can't say which check failed.
- **`tools/sim/naval.js`:** PASS. `node --check` passes on every script.
- **Built test file:** starts a battle with no page errors. The Field Manual's Controls rows show the chosen keys in the test build, with no new rows in production.
- **`supabase/settings.sql`:** checked on a local Postgres 16:
  - it runs twice cleanly
  - an older edit is ignored
  - malformed and signed-out saves are refused
  - anon has no access

## Released: 2026.12.04.1 (2026-12-04)

The owner asked to update both builds with the PC controls on. Done:
1. **Supabase:** `supabase/settings.sql` applied as migration `player_settings_keybinds`. The functions run for signed-in players only (anon has no execute), the table has RLS on and no direct access.
2. **Switches:** `Keys.NEW = true` (keys.js) and `FIX_UI = !isTouch` (ui.js). Every computer gets the Controls page, order keys, control groups, Jump to alert, the structure panel, Repair and Sell modes, the tabbed sidebar and the Support Powers tray. Only the F9 test fight and the readout stay in `--pctest`. Phones are unchanged.
3. **Released:** owner's build, diagnostics build, game server and `main` (testers).

## Behaviour notes for review

- The order keys run the command buttons' own code (`runSelAct`). They only act when that button is on the selection bar.
- They need the menu to be closed. They're off for spectators and replays, and they work while paused, as clicks do.
- With a selection, Attack move uses only the selected units, which is new. With nothing selected it sends every unit, as before.
- Select all on screen works like a drag box over the whole battlefield, so Ore Trucks are left out when there are fighters on screen.
- Combat alerts: base, Ore Truck or unit under attack, explosive charge planted, unit lost, and structure lost. Each alert needs the announcer to have spoken; the announcer's cooldowns apply.
