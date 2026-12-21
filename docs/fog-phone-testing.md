# Dynamic fog: private phone evaluation (Phase 2.15)

For Taylor's own iPhone only. Private: not for testers, not public.

## What it is

- A single page of the game, built with `python3 scripts/build-single-file.py <out>/index.html --offline --diag` from the fog branch
  (`rc/fog`).
- **Offline:**
  - It plays skirmish only. Play online shows a notice instead.
  - No match reports, no sign-in, no account sync, no cloud saves, no replays from the server.
- **Nothing leaves the phone:**
  - The page carries a policy that lets it reach only its own address. The game server, Supabase and web fonts are refused by the
    browser.
  - Its diagnostics are kept on the phone. They are not uploaded anywhere, not even to the artifact's own database.
- Checked before it reaches you, by `tools/sim/offline-preview-check.js` on an emulated iPhone 14, with all other network refused.
  - A skirmish played for a minute.
  - The diagnostics saved and copied as JSON.
  - No request left the page, no policy violations and no errors.
  - Replays and Leaderboard try their server. The policy refuses it, so those pages stay empty.
- It is published only once you say so, as a private claude.ai artifact.

## How to test

1. Open the artifact link on the iPhone in Safari, or in the Claude app. Turn the phone sideways.
2. **Skirmish** → pick a map → start. A small red **DIAG** button sits at the top right, and a line of figures sits at the bottom left
   (frame rate and memory). Leave them on.
3. Play normally for 10 to 20 minutes. Watch the fog:
   - **Black:** ground you have never seen.
   - **Dimmed (40%):** ground you have seen but are not watching now. You see the ground and enemy structures as you last saw them, and
     no enemy units.
   - **Clear:** what your units and structures see right now.
   - **Changes:** each takes half a second, smoothly, both ways. A unit that steps in and straight back out should not flicker.
   - **Remembered structures:**
     - Tap an enemy structure in the dimmed ground. Its name starts with **LAST SEEN**.
     - Order an attack on it. Your units go there. If it was destroyed while you were away, they find out only when they see the spot.
   - **When you look again:** what changed while you were away (wrecks, craters, rubble, a sold or rebuilt structure) appears only once
     your units see the spot.
4. Things to note (write the battle time from the menu or the figures line):
   - a stutter or a hot phone;
   - fog that jumps instead of fading;
   - an enemy or a change you could see without looking;
   - LAST SEEN missing or staying after you looked again;
   - anything drawn wrongly.

## Sending the diagnostics

1. Tap **DIAG**.
2. **Save to file**: the phone saves `red-horizon-diag-<date>.json`. In Safari, tap the download arrow, then Share, and send the file.
   - If nothing is saved, use **Export (copy)**. It copies the JSON, or shows it in a box: select all, copy and paste it into the chat.
3. Send it with your notes, the battle times included.

It holds frame times, memory, errors and the game's state every so often. Nothing personal: no account, no name, no location.
