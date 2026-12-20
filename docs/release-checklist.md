# Release checklist and rollback plan: the PC HUD release candidate (Phase 2.9, 2026-12-19)

Prepared for the owner's decision; nothing here has been done. The general procedure is CLAUDE.md "Releasing"; this page lists
what is special about this release candidate and how to undo it. Results behind it: docs/NOTES.md "PC HUD Phase 2.9".

## Decisions the owner makes first

1. **The Sniper's limit.** Release 2026.12.18 (on `main` and the test build since 2026-12-18, made in another session) has the
   Sniper as the Allied rank-3 choice with **no training limit** and the Scout Marksman removed. This branch (Phase 2.6 onwards,
   confirmed in the Phase 2.9 brief) has **at most 5 alive or queued**. The two histories conflict in `src/data.js`, `src/rank.js`,
   `src/save.js`, `src/ai.js`, `tools/sim/generals.js` and `tools/sim/sniper-flamer.js`; this branch is 6 commits behind
   `origin/claude/cross-platform-game-k2d9lb` and 3 behind `origin/main`. The merge cannot be pushed until the owner says which
   rule ships. Either way the old saves of both lines must load (2026.12.18's save migration turns finished Sniper research into the
   choice; this branch's does the same with the limit).
2. **Turn the PC HUD on for players.** Everything from PC HUD rounds 4 to Phase 2.9 (portraits, Option C, the command console) shows
   only with `?hud=r4` or in the diagnostics build: `src/ui.js` `HUD4` (`... && (RH_BUILD.diag || ?hud=r4)`). A release that should
   show it to every computer changes that line to `HUD2 && !/[?&]hud=r3\b/.test(location.search)` (and keeps `?hud=r3` as the way
   back for one session). Phones never see it (HUD2 is computers only).
3. **Modes.** The HUD is presentation only (both modes). The Tunnel Network destination check (netcore contract) and the Sniper are
   simulation: single player and online alike, so the game server goes out with the client.

## Before

- [ ] Merge `origin/claude/cross-platform-game-k2d9lb` into the branch with decision 1 applied; resolve the six files above.
- [ ] `node --check` every script in `src/`, `server/`, `desktop/`, `tools/sim/`.
- [ ] Asset checks (no battlefield art changed, so all should be current): `node tools/bake-sprites.js <repo> --check`, `--hd --check`,
      `--rm --check`; `node tools/bake-ground.js <repo> --check`; `node tools/bake-etc.js <repo> --check`; `node tools/bake-cliffs.js
      <repo> --check` and `--hd --check`; `node tools/bake-normals.js <repo> --check`.
- [ ] Tests (each prints PASS): `tools/sim/tunnel-network.js`, `generals.js`, `rebel-expansion.js <repo> tunnel`, `sniper-general.js`,
      `sniper-flamer.js`, `command-contract.js`, `online-commands.js`, `pc-hud-audit.js`, `save-*`/`old-save.js`, and
      `server-rebels.js <repo> generals` (server and phones in step).
- [ ] VERSION: a new entry at the top of `RELEASES` in `src/version.js`, **later than 2026.12.18** (the live version), e.g.
      `2026.12.20`. The server only serves phones of its own version, so this one string decides who can play whom.
- [ ] Changelog for testers (below, to adjust after decision 1 and 2).

## Release (only when the owner says, and which builds)

1. Build: `python3 scripts/build-single-file.py .build/index.html`; Playwright smoke: menu, a battle per faction, no page errors.
2. **Owner's build** (artifact `d3b16e49-...`): publish `.build/index.html` **and the `portraits/` folder as `portraits/<path>`**
   (`manifest.json` and the 115 `.webp`, 4.4 MB; new in this release: without it the PC HUD falls back to the old cameos). Other asset
   folders only if they changed (they did not).
3. **Diagnostics build** (artifact `c7c503b1-...`, private): `--diag`, with `portraits/` too. It carries the PC HUD benchmark.
4. Commit and push the branch.
5. **Game server:** `flyctl deploy --remote-only --depot=false --ha=false`; check `curl https://red-horizon-rts.fly.dev/` shows the new
   version. Before deploying, note the current image (`flyctl releases --image`) for the rollback.
6. **Test build:** `git merge-base --is-ancestor origin/main HEAD`, `git push origin HEAD:main`, poll
   `https://trdaniels90.github.io/mobile-rts/src/version.js` until it shows the new version. GitHub Pages serves `portraits/` from the
   repository; the service worker fetches portraits network-first and keeps each one it has fetched (not pre-cached: a faction's
   portraits are offline only after one battle as that faction online).
7. **Windows app:** CI builds from `main`. `desktop/scripts/game-files.js` now copies `portraits/` (it did not before Phase 2.9: the app
   would have shown the old cameos). Check the installer's `game/portraits/manifest.json` exists.

## After

- [ ] On the test build and the server: a 1 v 1 online as Allies (Sniper rule as decided), a Rebel battle using the Tunnel Network,
      and a saved game from 2026.12.18 continued.
- [ ] The owner runs DIAG > PC HUD benchmark on their PC (diagnostics build) at 1080p, 1440p and 4K and pastes the summaries.

## Rollback

Every build moves **forward** to undo: installed copies (Windows app, home-screen app) update when the version string changes and the
Windows app only to a higher version, so a rollback is a new release with the old code, never an older version string.

- **Client (test build, Windows app):** `git revert` the release commits on a branch from `main` (or check out the previous release's
  tree), add a `RELEASES` entry with a higher version (e.g. `2026.12.20.1`, "Rolled back to ..."), push to `main`. Pages updates in
  minutes; the Windows app within 30 minutes.
- **Game server:** deploy the same rolled-back tree (its VERSION must match the clients'), or in an emergency
  `flyctl deploy --image <the image noted in Release step 5>` together with a client of that image's version.
- **Owner's and diagnostics artifacts:** republish the previous version's `index.html` (keep a copy of `.build/index.html` from the
  last release outside the repository before publishing); `portraits/` files can stay (unused without the PC HUD).
- **The PC HUD alone:** if only the HUD misbehaves, a release with `HUD4` gated again (decision 2 reversed) leaves the simulation as
  is; players on a computer can also add `?hud=r3` to the address for the round-3 HUD.
- **Saves:** Phase 2.9 adds nothing to a saved battle (the Tunnel Network fix changes no data; portraits and the interface scale are
  not saved in battles), and both Sniper lines use the same choice id (`sniper`), so a save made by the release candidate loads in
  the rolled-back version as far as these changes go; check one at the merge (decision 1) for the branch's other changes since
  2026.12.17.3. A save with more than 5 Snipers loads either way (the limit only stops training).
