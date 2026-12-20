# Release checklist and rollback plan: release candidate 2026.12.20 (Phases 2.10 to 2.12, 2026-12-20)

Prepared for the owner's decision; nothing here has been done publicly. The general procedure is CLAUDE.md "Releasing"; this page
lists what is special about this release candidate and how to undo it. The release candidate is the local branch `rc/2.11` (Phase 2.11 head; it contains `rc/2.10`, and its commit `2956091e` adds the
`RELEASES` entry 2026.12.20, local only)
(checkpoint of Phase 2.9: tag `p2.9-checkpoint`; the public release it replaces: tag `release-2026.12.18` = `origin/main`).

## Phase 2.12 status (read first)

- **Decision: NO-GO for public release** (independent review of Phase 2.11); private testing continues. Only Taylor (the owner)
  approves a release. Nothing in this page has been done publicly; GO is never declared by a tool or a session.
- **PENDING, cannot be verified privately** (each stays pending until Taylor supplies the result):
  - [ ] **Real Windows installation:** the NSIS installer from CI (`RedHorizon-Setup-<ver>.exe`), SmartScreen's "Windows protected
        your PC" on an unsigned installer, first start, and **auto-update** (electron-updater, every 30 minutes, newer version only)
        from 2026.1218.0 to 2026.1220.0 and, for a rollback, to 2026.1220.1. Also the diagnostics package's `.bat` under Windows
        PowerShell 5.1 (tested here only under PowerShell 7.4 on Linux and with the Python launcher).
  - [ ] **Live matchmaking on the real server** (`red-horizon-rts.fly.dev`, Fly machine waking from sleep, the 7 s wait, rooms and the
        server browser with real latency). Every online test here used local servers on 127.0.0.1.
  - [ ] **Separate-network PC-to-iPhone play** (phone to phone over WebRTC needs STUN, and TURN behind strict NATs; the tests here meet
        on one machine with host candidates only). Also the server path from a phone on mobile data.
  - [ ] **Real GPU performance:** the extended and quick HUD benchmarks on Taylor's PC at 1080p, 1440p and 4K. Every number produced
        here is software rendering (SwiftShader) and says so on its first line; none is a GPU result.
- **Phase 2.12 changes for the release itself:** the Windows app now carries `hud/` and `fonts/` (it had neither: HUD 4 without its
  pictures, fallback fonts); the host's page names a different server version instead of "cannot be reached"; the diagnostics
  benchmark's load counters split downloaded and revalidated requests. Details in "Artifacts", "Deployment order" and NOTES.

## Owner decisions applied (Phase 2.10 brief)

- Allied Sniper: General Rank III choice, one point, $700, **at most 5 alive or queued**; Scout Marksman removed. Public 2026.12.18
  had no limit. Old saves with more than 5 keep every Sniper; training waits until alive and queued fall below 5
  (`tools/sim/sniper-migration.js`, both histories, both directions).
- PC HUD: HUD2 and HUD4 (portraits, Option C) on by default for computers. Fallbacks: `?hud=r3` or localStorage `rh-hud` = `r3`
  (round 3), `?hud=old` or `rh-hud` = `old` (the HUD before round 2). `HUD_DEFAULT` in `src/ui.js` is the one-line emergency switch.
  Phones are unchanged (HUD2 is computers only).
- Modes: the HUD is presentation only. The Sniper limit and the Tunnel Network destination check are simulation, single player and
  online alike, so **the game server goes out with the client**.

## Intended next version (not published)

`2026.12.20`, a new first entry in `RELEASES` in `src/version.js`, if nothing newer is out on the release day. Reconfirm first, with
fetch only: `git ls-remote origin refs/heads/main` is still `4825e08f` (2026.12.18) and the newest Windows release tag is
`v2026.1218.0` (checked 2026-12-20 by `release-version.js remote`). If a release went out meanwhile, take the next free version
(`.1`, `.2`... the same day) and keep the rollback version above it.

**Phase 2.11 validation of the real version** (`tools/sim/release-version.js`, a scratch copy of the candidate with the
2026.12.20 entry, never committed; everything on 127.0.0.1): the public 2026.12.18 web copy, installed with its service worker and
holding a saved battle, updates to 2026.12.20 at the same address (update offered, cache `red-horizon-2026.12.18` deleted for
`red-horizon-2026.12.20`, What's New NEW, changed files and cached art match the candidate by SHA-256, portraits kept as used, the
2026.12.18 save continues with 8 Snipers kept and a 6th refused, offline start from the new cache); 2026.12.20 client and server
play online; each mismatch (2026.12.20 client / 2026.12.18 server and the reverse) is refused with "different version" and the
phone-to-phone form, and hosting falls back to a room code; phone to phone (`?server=off`, local Realtime stand-in, WebRTC) plays,
and mismatched phones are told "Your friend has a different version"; 115 portraits and the manifest by SHA-256 in the web copy,
the owner and diagnostics builds' folder layout and the desktop copy (app version 2026.1220.0), each starting a battle on
2026.12.20; 2026.12.18, 2026.12.17.3 and p2.9 saves load (`sniper-migration.js`). Logs: Phase 2.11 report (scratch
`p211/release/logs/`).

**Known gap (Phase 2.11):** a portrait the manifest names but whose file is missing shows a blank card (no per-picture fallback);
only a missing manifest or folder falls back to the production pictures. Every release artifact is checked to carry all 115.

## Artifacts: built for real, with SHA-256 (Phase 2.12)

`python3 tools/sim/release-artifacts.py <tree> <label> <outdir>` builds every artifact of one version from one tree and writes the
SHA-256 of every file; run it on the exact release commit (candidate) and on the rollback tree (below). Each version gets:

| Artifact | What it is | Check |
|---|---|---|
| Web copy (`web/`) | every tracked file Pages serves for the game (all but art/ plans/ tools/ docs/ desktop/ server/ supabase/ scripts/ ts/ .github/ .claude/, root `*.md`, Dockerfile, fly.toml) | `web-MANIFEST.sha256` |
| Owner build (`owner.html`) | `scripts/build-single-file.py` | RELEASES entry, `RH_BUILD` |
| Diagnostics build (`diag.html`) | `--diag` | `RH_BUILD.diag` true |
| Desktop copy (`desktop/`) | `desktop/scripts/prep.js` as CI runs it: the app files and the app version; `desktop/game` listed in `desktop-game-MANIFEST.sha256`, every file byte-identical to the web copy's | app version above the previous |
| Server (`server-<label>-<ver>.tar.gz`) | exactly the Dockerfile's files (`.dockerignore` leaves out src/music.js, sfx.js, voices.js) plus `npm ci --omit=dev`; Docker is not available here, so no image | started from the tarball, health version |

The zips (`<outdir>/artifacts/`, each under 19 MB, `ZIPS.sha256`) are unpacked and checked with `assemble-artifacts.py`
(every hash; desktop/game rebuilt from the web copy) and started with `node tools/sim/artifact-run.js <assembled dir>`. Build the
single-file HTML once and publish that file: `RH_BUILD` carries the build minute, so two builds of one commit never have the same
SHA-256 (the rest is identical). **Correction to Phase 2.11:** the normal build was *not* byte-identical between `d53b5954` and
`56b218ac`: `src/diag.js` is part of every build (inert unless `RH_BUILD.diag`), so the 15 changed lines of the extended benchmark
are in the normal build too; with diag.js's text taken out (and `RH_BUILD` normalised) the two are identical. The same holds for
every later diag.js change.

## Before

- [ ] `node --check` every script in `src/`, `server/`, `desktop/`, `tools/sim/`.
- [ ] Asset checks: `node tools/bake-sprites.js <repo> --check`, `--hd --check`, `--rm --check`; `node tools/bake-ground.js <repo>
      --check`; `node tools/bake-etc.js <repo> --check`; `node tools/bake-cliffs.js <repo> --check` and `--hd --check`;
      `node tools/bake-normals.js <repo> --check`. (The four reskinned maps, Berlin, Rivergate City, Twin Isles and Twin Lakes, are
      "held" by the ground checks; their 165 baked files differ from `main` by committed private reskin and bridge changes.)
- [ ] Tests that must print PASS on the release tree: `sniper-general.js`, `sniper-flamer.js`, `sniper-migration.js` (with `--from`
      worktrees of `release-2026.12.18`, `39b221c5`, `p2.9-checkpoint`), `generals.js`, `tunnel-network.js`, `tunnel-online.js`,
      `first-wheel.js`, `release-package.js`, `pc-hud-audit.js`, `keybinds.js`, `pc-controls.js`, `pc-powers.js`, and the suites
      brought up to date in the Phase 2.10 regression review (docs/NOTES.md "Release candidate 2.10").
- [ ] The whole regression in one go, through the public-server safeguard (`tools/sim/no-public.js`; nothing reaches the public game
      server or Supabase): `node tools/sim/run-suite.js <repo> --out <dir> --list tools/sim/suites/release.txt --list
      tools/sim/suites/phase211.txt --var W=<old checkouts> --var C=<candidate tree> --var P=<release scratch> --var V=<kept
      2026.12.18 build> --var O=<dir>` (about 2 h 45 min). It keeps every log, numbers reruns and writes `summary.json` and
      `summary.md`. Known failures at 2026.12.20 (Phase 2.11 report): `no-public-selftest` (fails by design: it proves the guard),
      `server` "a dropped phone" (the deterministic `server-drop.js`, 20 of 20, is the evidence; from Phase 2.12 the check is made
      from the event trace and is expected to pass: docs/NOTES.md "Immediate reconnection on the game server"), `pc-buildings` "[old HUD] compact"
      (owner's call), `pc-sidebar` 1080p 150% rows (owner's call). Anything else failing stops the release.
- [x] `RELEASES` entry 2026.12.20 (commit `2956091e`); changelog for testers from it. If the release day is not 2026-12-20, or a
      newer version went out, change the version and date first and rerun the version checks.
- [ ] With that entry, in a scratch copy: `tools/sim/release-version.js` (`--cand`, `--old` the public tree, `--from` the three older
      trees) and `tools/sim/rollback-rehearsal.js` (rollback tree at the next higher version) print PASS, apart from known gaps listed
      here; keep their logs. Both use only 127.0.0.1.

## Deployment order (Phase 2.12, measured with `tools/sim/deploy-order.js` on 127.0.0.1)

**What each side does when versions differ** (all observed, logs in the Phase 2.12 report):

| Situation | What the player sees |
|---|---|
| Old client (2026.12.18 or 2026.12.17.3), new server (2026.12.20): Play online page | "The game server runs a different version of the game. Restart the game to update. Until then you can play a friend phone to phone: one of you hosts and gets a 4-letter code, the other joins with it below." and the code box |
| The same old client presses Host a game | **"The game server cannot be reached, so this game is phone to phone: tell your friend to tap Play online, then join with this code."** (old clients keep this wrong reason; their friend on the same old version can join the code and they play phone to phone) |
| New client (2026.12.20), old server: Host a game | "The game server runs a different version of the game, so this game is phone to phone: tell your friend to tap Play online, then join with this code. Restart the game to update." (fixed in Phase 2.12, net.js `lobby.why`) |
| New client whose server works, friend on an old version hosting a code | no code box on the page (it appears only when the server is unreachable or another version): the two cannot meet; through the code itself the joiner is told "Your friend has a different version of the game. Both of you restart the game to update, then try again." |
| Clients of the server's own version | server rooms as usual; old clients keep using an old server |
| The server is replaced while a battle runs on it | see "Interrupted deployment" below |

**Order (recommendation; the owner decides):**

1. Before: `curl https://red-horizon-rts.fly.dev/` (fetch only) shows `battles: 0`, or warn testers: replacing the server's single machine
   ends every battle on it (below). Keep the previous image's id (`flyctl releases --image`).
2. **Clients first, then the server at once:** push `main`, poll Pages until `src/version.js` shows the new version, then
   `flyctl deploy` from the same commit. Why: a web client only updates when Pages serves the new files and it next checks (on open
   or return to the page); deploying the server first would refuse **every** client (none has the new version yet) until Pages is
   live, while pushing first refuses only the few already updated, who still play phone to phone, for the few minutes the deploy
   takes. Either way, once the server is new, players who have not restarted are refused ("different version") until they do:
   the message tells them to restart.
3. The owner's and diagnostics artifacts are independent (no server use without the version match); publish them after the server.
4. The Windows app follows CI (`desktop.yml` after the push, then installed apps update within 30 minutes): until then its players
   are refused by the new server and play phone to phone. Mac: the content manifest, the same way.

## Interrupted deployment (what each side sees, and recovery)

- **Server replaced mid-battle** (any deploy: Fly stops the one machine; observed with two 2026.12.18 clients in a server battle when
  the 2026.12.20 server took the address): both pages showed **"Reconnecting to the game server…"** with the battle held, and within
  5 s the battle **ended for both as a defeat by leaving** (`G.over.how` = 'left', "Online vs ... · you left"). The rejoin is
  refused because the new server has no such room (`{"k":"err","why":"none"}`; for an old client also `"why":"version"`), and
  net.js ends a battle on any refusal (rejoinServer). Same for a same-version redeploy: rooms live in memory only. **So: deploy when
  `battles` is 0, or tell testers first.** (Whether a co-op battle the server autosaved can be continued after a deploy was not tested.)
- **`main` pushed, server deploy failed or not done:** updated clients are refused ("different version", phone to phone); old clients
  keep the old server until they update, then are refused too. Recover: deploy the server from the **same commit**
  (`flyctl deploy --remote-only --depot=false --ha=false`); if the build itself fails, roll everything back (below) rather than
  leave the versions apart.
- **Server deployed, `main` push failed** (or Pages build failed): every client is refused until Pages serves the new version.
  Recover: push again (`git merge-base --is-ancestor origin/main HEAD` first); if it cannot go out soon, put the previous server image
  back (`flyctl deploy --image <previous image id>`), which matches the clients still on the old version, and try the release again.
- **CI desktop build failed:** the Windows app stays on the old version and is refused by the new server (phone to phone works
  between app players of that version). Re-run the workflow; nothing else to undo.
- **Server rolled back mid-way** (observed: two 2026.12.20 clients in a server battle, the 2026.12.20.1 rollback server takes the
  address): the same as above, "Reconnecting to the game server…" then within 6 s each battle ends as "you left". Afterwards
  2026.12.20 clients read "The game server runs a different version of the game. Restart the game to update. ..." and hosting falls
  back to a code ("The game server runs a different version of the game, so this game is phone to phone: ..."); 2026.12.20.1 clients
  use the server. Clients pick up 2026.12.20.1 when Pages serves it and they restart.

## Rollback initiation

- **Who decides:** only Taylor (the owner). A session may recommend a rollback with its evidence; it never starts one.
- **Triggers** (any one, confirmed on the live builds): saved games that do not load or lose units; a crash or black screen at start
  on a platform (web, Windows app, iPhone); online battles failing to start or desyncing on the server; the server crashing or
  restarting repeatedly (`flyctl logs`); a HUD 4 defect that blocks play (first use the HUD fallback below, no rollback needed).
- **Steps:** the "Rollback" section below, in order: rollback tree at a higher version, rehearsal (`rollback-rehearsal.js`,
  `release-artifacts.py` on the rollback tree, `assemble-artifacts.py`, `artifact-run.js`), then clients first and the server at once
  (as above), then the owner's and diagnostics artifacts, then the Windows and Mac apps through CI. A changelog line for testers
  ("Rollback to 2026.12.18 ... saved games are kept").
- **During a rollback** the same version rules apply: clients that already took 2026.12.20 are refused by the 2026.12.20.1 server
  until they restart; the rollback's What's New says why.

## Release (only when the owner says, and which builds)

1. **Keep the previous release first:** tag `release-2026.12.18` (made locally), a copy of its single-file build outside the
   repository (made locally in the scratch folder), and the live server image: `flyctl releases --image` (note the 2026.12.18 one).
2. Build: `python3 scripts/build-single-file.py .build/index.html`; run `tools/sim/release-package.js` and a smoke battle per faction.
3. **Owner's build** (artifact `d3b16e49-...`): publish `.build/index.html` and `portraits/` as `portraits/<path>` (manifest and
   115 `.webp`, 4.0 MB). Without the folder the HUD shows the production pictures (tested: no errors); publish all of it, as a
   single missing picture shows a blank card.
4. **Diagnostics build** (artifact `c7c503b1-...`, private): `--diag`, with `portraits/`.
5. Commit and push the branch (`claude/cross-platform-game-k2d9lb`, moved to `rc/2.10`).
6. **Game server** (right after step 7 is live on Pages: "Deployment order" above): `flyctl deploy --remote-only --depot=false --ha=false`; `curl https://red-horizon-rts.fly.dev/` shows the version.
7. **Test build:** `git merge-base --is-ancestor origin/main HEAD`, `git push origin HEAD:main`, poll `src/version.js` on Pages.
   The service worker's cache is named for VERSION: on the first load after the update the old cache is deleted and portraits are
   kept in the new cache as they are fetched (tested). Portraits are not pre-cached: offline, a faction's portraits are there only
   after one battle as that faction; before that the production pictures show.
8. **Windows and Mac apps:** both build from `desktop/scripts/prep.js`, which copies `portraits/` (tested: all 115 in the copy).
   CI builds Windows from `main`; check the installer's `game/portraits/manifest.json`.

## After

- [ ] Test build and server: a 1 v 1 online as Allies (a 6th Sniper refused), a Rebel battle with the Tunnel Network, a 2026.12.18
      save continued (Snipers kept).
- [ ] The owner runs the private Windows diagnostics package (quick and extended) at 1080p, 1440p and 4K.

## Rollback (corrected in Phase 2.11)

Every build moves **forward** to undo: installed copies update when the version string changes, the Windows app only to a higher
version, so a rollback is a new release of the old code under a higher version string, never an older version string. **Every
rollback artifact carries the same rollback version**: the web copy, the owner build, the diagnostics build, the Windows and Mac
apps and the game server are all built from one rollback tree. **Never republish an old-version HTML (the kept
`index-2026.12.18.html`) or deploy an old server image against the rollback:** a client and a server of different versions refuse
each other (the client falls back to phone to phone and team games are unavailable), so an artifact still saying 2026.12.18 would be
shut out of a 2026.12.20.1 server. The kept 2026.12.18 build is a reference copy only.

1. **Rollback tree:** the files of the previous public release (`release-2026.12.18`, `4825e08f`) plus one new first `RELEASES`
   entry with a version **above everything released**: `2026.12.20.1` if `2026.12.20` went out (desktop app version `2026.1220.1` >
   `2026.1220.0`), title "Rollback to 2026.12.18", a line for testers that saved games are kept. Nothing else changes. Made on top of
   what `main` holds, so it goes out as a normal fast-forward (no force push): `git checkout -b rollback origin/main`,
   `git read-tree -u --reset release-2026.12.18` (the working tree and index become the old release's files, files added since are
   removed), edit `src/version.js`, commit. `git diff release-2026.12.18 HEAD --stat` must list only `src/version.js`. For the
   rehearsal, a scratch `git worktree add <dir> release-2026.12.18` with the same entry has the same files.
2. **Rehearse it locally first:** `node tools/sim/rollback-rehearsal.js --rollback <rollback tree> --cand <candidate tree> --prev
   <folder of kept artifacts> --out <folder> --old <2026.12.18 tree>` must print PASS (every artifact reports the rollback version;
   the rollback server refuses candidate clients; a candidate web copy updates to the rollback and its save continues; candidate
   saves with Snipers at and over the limit, one queued, research under way and Rebels underground in the Tunnel Network load
   identically and play on; the kept prior artifacts untouched).
3. **Build every artifact from the rollback tree:** `python3 scripts/build-single-file.py .build/index.html` (owner build) and
   `... --diag` (diagnostics build), from the rollback tree. `portraits/` may stay published (2026.12.18 does not ask for it).
4. **Game server and test build together** (push first, the server as soon as Pages serves it: "Deployment order"): `git merge-base --is-ancestor origin/main HEAD`, `git push origin HEAD:main`, and deploy
   the game server from the same commit at once (`flyctl deploy --remote-only --depot=false --ha=false`); `curl
   https://red-horizon-rts.fly.dev/` shows `2026.12.20.1`. Between the two, phones of the other version play phone to phone only.
5. **Owner's and diagnostics artifacts:** publish the step 3 builds (version 2026.12.20.1), never the kept 2026.12.18 file.
6. **Windows and Mac apps:** CI builds them from `main` (`desktop.yml`); installed 2026.1220.0 apps take 2026.1220.1 within 30
   minutes (Windows: electron-updater, Mac: the content manifest, newer version only).
7. **After:** the web copy reports 2026.12.20.1 (service worker cache `red-horizon-2026.12.20.1` only), a 2026.12.20 save continues,
   an online battle starts on the server.

- **The PC HUD alone (emergency fallback, no rollback):** a hotfix release with `HUD_DEFAULT = 'r3'` in `src/ui.js` and nothing else;
  it still needs a new VERSION, so the server goes out with it as with any release. For one player without a release: `?hud=r3` in
  the address, or localStorage `rh-hud` = `r3` (the Windows app: DevTools console), `old` for the oldest HUD.
- **Saves:** candidate saves load in the rollback code (rehearsed, above) and in 2026.12.17.3 (`sniper-migration.js`). Snipers over
  5 stay; the rollback has no limit, so a rolled-back player can train more.
