# Handoff: Options → Controls, order keys, control groups, Jump to alert (2026-12-04)

Branch `claude/cross-platform-game-k2d9lb`. Commits: `3b43982` (the feature), `56834f6` (Controls page: no empty box
beside Esc). Started from the branch tip `c894d54`; other sessions' changes kept (merged, no conflicts).

**Private PC test build:** https://claude.ai/artifact/TsUDM4i4Fr7q9XtKfKpWfU (built with `--pctest` from `56834f6`).
Production (owner's build, testers' build, `main`) is unchanged: still 2026.12.03.4.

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

## Test results

- `node tools/sim/keybinds.js <repo>`: **PASS** (41 checks; passed on 4 runs in a row after the last test fixes). It covers:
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

1. **Supabase:** review and apply `supabase/settings.sql`. It adds the `player_settings` table (RLS on, no direct access) and the `my_settings()` / `set_keybinds()` functions (security definer, own row only, authenticated only). Until it's applied, the test build keeps keys on the computer, and the Controls page says the account couldn't be reached.
2. **Game server:** redeploy with the release. Battles on the server only send an alert's location after the deploy; until then J has no alerts to jump to in server battles. Phone-to-phone games already send it, because the host phone runs the code itself. Older guests ignore the extra fields.
3. **Release:** set `NEW = true` in `src/keys.js`, then follow the normal release steps in CLAUDE.md.

## Behaviour notes for review

- The order keys run the command buttons' own code (`runSelAct`). They only act when that button is on the selection bar.
- They need the menu to be closed. They're off for spectators and replays, and they work while paused, as clicks do.
- With a selection, Attack move uses only the selected units, which is new. With nothing selected it sends every unit, as before.
- Select all on screen works like a drag box over the whole battlefield, so Ore Trucks are left out when there are fighters on screen.
- Combat alerts: base, Ore Truck or unit under attack, explosive charge planted, unit lost, and structure lost. Each alert needs the announcer to have spoken; the announcer's cooldowns apply.
