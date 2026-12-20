# Release checklist and rollback plan: release candidate 2.10 (2026-12-20)

Prepared for the owner's decision; nothing here has been done publicly. The general procedure is CLAUDE.md "Releasing"; this page
lists what is special about this release candidate and how to undo it. The release candidate is the local branch `rc/2.10`
(checkpoint of Phase 2.9: tag `p2.9-checkpoint`; the public release it replaces: tag `release-2026.12.18` = `origin/main`).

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

`2026.12.20` (or the release day's date; later than 2026.12.18 in any case), a new first entry in `RELEASES` in `src/version.js`.
Tested locally: a client and an in-process server both at 2026.12.20 play online (`tunnel-online.js` PASS twice in a scratch copy);
a 2026.12.20 client against a 2026.12.18 server is refused and shows "The game server runs a different version of the game...".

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
- [ ] Add the `RELEASES` entry; changelog for testers.

## Release (only when the owner says, and which builds)

1. **Keep the previous release first:** tag `release-2026.12.18` (made locally), a copy of its single-file build outside the
   repository (made locally in the scratch folder), and the live server image: `flyctl releases --image` (note the 2026.12.18 one).
2. Build: `python3 scripts/build-single-file.py .build/index.html`; run `tools/sim/release-package.js` and a smoke battle per faction.
3. **Owner's build** (artifact `d3b16e49-...`): publish `.build/index.html` and `portraits/` as `portraits/<path>` (manifest and
   115 `.webp`, 4.0 MB). Without them the HUD shows the production pictures (tested: no errors).
4. **Diagnostics build** (artifact `c7c503b1-...`, private): `--diag`, with `portraits/`.
5. Commit and push the branch (`claude/cross-platform-game-k2d9lb`, moved to `rc/2.10`).
6. **Game server:** `flyctl deploy --remote-only --depot=false --ha=false`; `curl https://red-horizon-rts.fly.dev/` shows the version.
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

## Rollback

Every build moves **forward** to undo: installed copies update when the version string changes, the Windows app only to a higher
version, so a rollback is a new release of the old code under a higher version string, never an older version string.

- **Client (test build, Windows app):** from tag `release-2026.12.18`, add a `RELEASES` entry with a higher version (e.g.
  `2026.12.20.1`, "Rolled back to 2026.12.18"), push to `main`. Pages updates in minutes; the Windows app within 30 minutes.
- **Game server:** deploy that same tree (VERSION must match the clients'); in an emergency `flyctl deploy --image <noted image>`
  only together with clients of that image's version.
- **Owner's and diagnostics artifacts:** republish the kept `index-2026.12.18.html`; `portraits/` can stay (unused).
- **The PC HUD alone (emergency fallback):** a hotfix release with `HUD_DEFAULT = 'r3'` in `src/ui.js` and nothing else; it still
  needs a new VERSION, so the server goes out with it as with any release. For one player without a release: `?hud=r3` in the
  address, or localStorage `rh-hud` = `r3` (the Windows app: DevTools console), `old` for the oldest HUD.
- **Saves:** tested both ways (`sniper-migration.js`): a 2026.12.18 or 2026.12.17.3 save loads in the release candidate with every
  Sniper and Marksman (as a Sniper) kept; a release-candidate save loads in 2026.12.18 (Snipers kept, unlimited there) and in
  2026.12.17.3 (Snipers kept; training needs the old research there). Nothing else new is saved (the Tunnel Network fix changes no
  data; portraits and the interface scale are not in a saved battle).
