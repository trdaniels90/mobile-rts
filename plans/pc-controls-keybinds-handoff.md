# Handoff: Options → Controls, order keys, control groups, Jump to alert (2026-12-04)

Branch `claude/cross-platform-game-k2d9lb`. Commits: `3b43982` (the feature), `56834f6` (Controls page: no empty box
beside Esc), `079e224` (fixes for the four review findings; see "Review fixes" below), merged with the branch tip
`a63cb25` in `d51fc83`, and **`58234d8` (key repeats keep the modifier rules; see "Review fix: repeats and modifiers")**.

**Private PC test build:** https://claude.ai/artifact/TsUDM4i4Fr7q9XtKfKpWfU (rebuilt with `--pctest` from `58234d8`,
artifact version `1796353954-7043`). Production (owner's build, testers' build, `main`), the live game server and the live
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

## Pending before release (owner's go-ahead needed)

1. **Supabase:** review and apply `supabase/settings.sql` (revised in `079e224`: `my_settings()` now returns jsonb, so the file drops and recreates it; `set_keybinds()` returns `{ binds, at, now, saved }`; keys.js expects these shapes, so apply it before releasing `NEW`). It adds the `player_settings` table (RLS on, no direct access) and the `my_settings()` / `set_keybinds()` functions (security definer, own row only, authenticated only). Until it's applied, the test build keeps keys on the computer, and the Controls page says the account couldn't be reached.
2. **Game server:** redeploy with the release. Battles on the server only send an alert's location after the deploy; until then J has no alerts to jump to in server battles. Phone-to-phone games already send it, because the host phone runs the code itself. Older guests ignore the extra fields.
3. **Release:** set `NEW = true` in `src/keys.js`, then follow the normal release steps in CLAUDE.md.

## Behaviour notes for review

- The order keys run the command buttons' own code (`runSelAct`). They only act when that button is on the selection bar.
- They need the menu to be closed. They're off for spectators and replays, and they work while paused, as clicks do.
- With a selection, Attack move uses only the selected units, which is new. With nothing selected it sends every unit, as before.
- Select all on screen works like a drag box over the whole battlefield, so Ore Trucks are left out when there are fighters on screen.
- Combat alerts: base, Ore Truck or unit under attack, explosive charge planted, unit lost, and structure lost. Each alert needs the announcer to have spoken; the announcer's cooldowns apply.
