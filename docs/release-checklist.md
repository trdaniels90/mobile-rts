# Private release procedure and rollback plan (Phase 2.13, revised Phases 2.14 and 2.15, 2026-12-21)

**2026.12.22:** on Taylor's instruction (2026-12-22) the UI candidate `rc/2.15` and the dynamic fog R4 (`rc/fog`) were merged (`rc/2.16`) and
released together. The identifiers in section 0 describe the UI-only candidate before that; the steps below still apply.

This page is the single authoritative procedure for the release now held in private testing. It replaces the Phase 2.10 to 2.12
versions of this page (their stale branch names, commits and step numbers are listed at the end). CLAUDE.md "Releasing" is the
general procedure for ordinary releases; where the two differ for this release, this page applies, and every live step below names
the CLAUDE.md step it corresponds to (table in section 1). Nothing on this page has been done publicly.

**Who does what.** Steps marked **AGENT** may be run by a session, privately, on this machine (127.0.0.1 only, through the
private-test safeguard `tools/sim/no-public.js`). Steps marked **TAYLOR ONLY** touch GitHub, GitHub Pages, Fly.io, the claude.ai
artifacts or the live game server: they are done by Taylor (the owner) or on Taylor's explicit instruction for that step, never by
a session on its own in this private phase. Only Taylor approves a release or a rollback; GO is never declared by a tool or a session.

## 0. Identifiers (fill the placeholders; do not guess them)

| Item | Value | How it is checked (private, local git objects only) |
|---|---|---|
| Candidate branch | local `rc/2.15` (never pushed). `rc/2.10` to `rc/2.14` are older private stages, all ancestors of `rc/2.15`; they are history, not release branches. The dynamic fog (`rc/fog`) is a separate private branch and is **not** part of this candidate | `git rev-parse rc/2.15`; `git merge-base --is-ancestor rc/2.14 rc/2.15` |
| Private candidate identifier | `2026.12.20`: the first `RELEASES` entry in `src/version.js` (added in `2956091e`). The planned date 2026-12-20 has passed; the identifier stays as it is, unpublished, until Taylor picks the release date (section 3) | `git show rc/2.15:src/version.js \| sed -n 7p` |
| **Final candidate commit** | `<FINAL-CANDIDATE-COMMIT>`: **the commit the final full regression ran on** (every attempt's `commit` in that run's `summary.json`, with no uncommitted changes). Filled in by Taylor's coordinator from the latest frozen-candidate regression (Phase 2.15's ran on the `rc/2.15` head named in its report); any later commit needs its own full run | `python3 -c "import json;print({(a['commit'], bool(a['dirty'])) for a in json.load(open('<run>/summary.json'))['attempts']})"` (one commit, `False`) |
| Release commit | `<RELEASE-COMMIT>` = `<FINAL-CANDIDATE-COMMIT>` plus one commit that changes only the first `RELEASES` entry's `v` and `date` (section 3) | `git diff --stat <FINAL-CANDIDATE-COMMIT> <RELEASE-COMMIT>` lists `src/version.js` only, 1 line |
| **Matching server commit** | **the release commit itself.** The server has no version of its own: `server/server.js` takes `VERSION` from `src/version.js` (`server/headless.js` loads it; the `Dockerfile` copies `src/` and `server/*.js`), and it refuses every other client version (`m.v !== VERSION`). `flyctl deploy` builds from the working tree, so deploy from a clean checkout of `<RELEASE-COMMIT>` | `git status --porcelain` empty; `git rev-parse HEAD` = `<RELEASE-COMMIT>` |
| Release version | `<VER>`, from Taylor's date by `tools/release/set-version.js` (section 3) | the tool's output |
| Windows app version | `<APP>` = `desktop/scripts/game-files.js` `appVersion()` of `<VER>`: YEAR.MMDD.N (2026.12.20 → 2026.1220.0, 2026.12.20.1 → 2026.1220.1) | the tool's output |
| Rollback version | `<RBV>` = the next forward version after `<VER>` (D → D.1, D.n → D.n+1); its app version `<RBAPP>` | the tool's output |
| Current public release | `2026.12.18` = `origin/main` `4825e08f` = tag `release-2026.12.18`; Windows tag `v2026.1218.0`; previous one 2026.12.17.3 | section 2 |
| Old checkpoint | tag `p2.9-checkpoint` = `ccfb395a` (also the local `claude/cross-platform-game-k2d9lb`, which is stale: see section 1) | `git rev-parse p2.9-checkpoint` |
| Branches pushed at release | `claude/cross-platform-game-k2d9lb` (CLAUDE.md step 5) and `main` (step 6), each set to `<RELEASE-COMMIT>` as a fast-forward | section 5 |

## 1. Step numbering: this page and CLAUDE.md "Releasing"

This page numbers its steps by phase: **P** private preparation, **V** version selection, **C** checks before deployment, **D**
deployment, **A** after, **R** rollback. CLAUDE.md's steps keep their own numbers (1, 2, 3, 4, 4a, 5, 5a, 6, 6a, 7); this table maps
them. **Deployment order (one order, here and in CLAUDE.md):** D1 push the branch (CLAUDE.md 5), D2 test build (6), D3 the server at
once after it (5a), D4 the apps' CI (6a, automatic), then D5 and D6 the owner's and diagnostics builds (4, 4a). CLAUDE.md keeps its
historical step numbers, so 5a and 4/4a appear before 6 in its list, but its text (corrected in Phase 2.14, reconciled in Phase 2.15)
says to run 5a right after 6 and the artifacts last, as here. The measured reason is in section 6 and section 7. CLAUDE.md marks 4,
4a, the push in 5, 5a and 6 TAYLOR-AUTHORIZED and points here.

| CLAUDE.md step | What | This page | Who |
|---|---|---|---|
| 1 | `RELEASES` entry | V1-V4 (the entry exists as 2026.12.20; set-version.js sets its version and date) | AGENT prepares, TAYLOR picks the date |
| 2 | `node --check`, baked asset checks | P2, P3 | AGENT |
| 3 | single-file build, headless smoke test | P5 (release-artifacts.py builds it; artifact-run.js starts it) | AGENT |
| 4 | owner's build (artifact `d3b16e49-...`) | D5 | TAYLOR ONLY |
| 4a | diagnostics build (artifact `c7c503b1-...`) | D6 | TAYLOR ONLY |
| 5 | commit, push `claude/cross-platform-game-k2d9lb` | V3 (commit, AGENT) and D1 (push, TAYLOR ONLY) | |
| 5a | game server | D3 (automatic after D2 since 2026-12-26: `.github/workflows/server.yml`; `flyctl deploy` by hand only if it cannot run) | TAYLOR checks |
| 6 | test build: `git push origin HEAD:main`, poll Pages | D2 | TAYLOR ONLY |
| 6a | Windows app (CI from `main`) | D4 (automatic after D2) | TAYLOR checks |
| 7 | new scripts in `index.html` and `sw.js` FILES | P2 (checked; this release adds none) | AGENT |

The CLAUDE.md branch rule ("use only `claude/cross-platform-game-k2d9lb`") is about where sessions work; in this private phase the
work is on local `rc/2.15`, and the local `claude/cross-platform-game-k2d9lb` (`ccfb395a`) is behind it. At D1 the release commit is
pushed to that branch name directly (`<RELEASE-COMMIT>:claude/cross-platform-game-k2d9lb`); the stale local branch is never pushed.

## 2. Previous public version verification (local git objects only)

No `git ls-remote`, no `git fetch` and no web request by a session. The only step that contacts GitHub is V0, by Taylor.

- **V0 (TAYLOR ONLY, read-only):** `git fetch origin` in the repository, so the local `origin/main` and tags are current. A session
  never runs it in this phase.
- **P1 (AGENT)**, in the repository (outputs recorded in the Phase 2.13 report):
  ```
  for r in origin/main release-2026.12.18; do git rev-parse --short=8 $r; done   # both 4825e08f
  git show origin/main:src/version.js | grep -m1 -o "v: '[0-9.]*'"   # v: '2026.12.18'
  git tag --list 'v*' --sort=-v:refname | head -1                 # v2026.1218.0 (newest Windows release tag)
  git merge-base --is-ancestor origin/main rc/2.15 && echo fast-forward     # main can move to the candidate without force
  git merge-base --is-ancestor origin/claude/cross-platform-game-k2d9lb rc/2.15 && echo fast-forward
  git log -1 --format=%ci origin/main                             # the public release's commit time
  ```
  `tools/release/set-version.js` (V1) repeats these checks and also requires the candidate's second `RELEASES` entry to be the
  public version (so a public release made meanwhile is caught: merge it first). It prints when `origin/main` was last updated
  locally, as a reminder that V0 must be recent.
- **C1 (TAYLOR ONLY), just before D1:** the live public version is still 2026.12.18: `https://trdaniels90.github.io/mobile-rts/src/version.js`
  (first entry), the newest GitHub Release (`v2026.1218.0`) and the game server's health version (C2). If any is newer, stop: fetch,
  merge, rerun V1 to V4.

## 3. Release date and version selection

The planned date 2026-12-20 has passed. Until Taylor picks the date, the candidate keeps `2026.12.20` as a **private candidate
identifier** (nothing published carries it). When Taylor picks the date:

- **V1 (AGENT, dry run):** `node tools/release/set-version.js <candidate tree> <YYYY-MM-DD> --rollback-tree <rollback tree>`
  - version `YYYY.MM.DD`; if that day already has a public version or Windows tag, `YYYY.MM.DD.N` one above the highest taken;
  - checks (FAIL stops; nothing is written): the date is real and not in the past; `<VER>` is above every public version and Windows
    tag; the candidate's previous entry is the public version and every public version is in its history; the Windows app version
    (section 4) is valid semver and above `v2026.1218.0` and every local `v*` tag; the rollback version is the next forward version
    and above `<VER>`; the server reads the same `VERSION`; `desktop.yml`, `prep.js` and `main.js` still work as section 4 says;
  - prints the diff (one line in `src/version.js`; one line in the rollback tree's).
  - Tested on scratch copies (Phase 2.13 report): 2026-12-21 → 2026.12.21 / rollback 2026.12.21.1; 2026-12-22 → 2026.12.22 /
    2026.12.22.1; a same-day second release (a public 2026.12.22 out and merged) → 2026.12.22.1 / 2026.12.22.2; a day with only a
    Windows tag → .1; refused: a past date, an impossible date, a public release not merged in, a rollback tree not on the public code.
- **V2 (AGENT):** the same command with `--write`. It changes only that entry's `v:` and `date:`, then checks that git sees no other
  change, that the server's headless loader reports `<VER>` and that `appVersion()` reports `<APP>`.
- **V3 (AGENT):** `git commit -am "Release <VER>: New PC command interface"` on `rc/2.15` = `<RELEASE-COMMIT>`. Check
  `git diff --stat <FINAL-CANDIDATE-COMMIT> <RELEASE-COMMIT>`: `src/version.js | 2 +-` only.
- **V4 (AGENT):** with the release version, rerun the version-dependent suites (section 8: `release-version`, `rollback-rehearsal`,
  `release-package`) and the artifacts (P5) on `<RELEASE-COMMIT>`; the rest of the regression is unaffected by a one-line version
  change and is not rerun unless Taylor asks.
- Changelog for testers (CLAUDE.md "Each test build release"): the entry's text, unchanged by set-version.js.

## 4. Windows version ordering

- `desktop/scripts/prep.js` (run by `npm run release` in `.github/workflows/desktop.yml`, on a push to `main` that changes
  `src/version.js` or `desktop/**`) sets `desktop/package.json` `version` from the first `RELEASES` entry through `appVersion()`:
  `YEAR.MMDD.N` (game versions like 2026.12.20.1 are not semver). The committed `"version": "2026.1120.3"` is never used.
- electron-updater (desktop/main.js: `autoDownload`, a check at start and every 30 minutes, no `allowDowngrade`) installs a release
  only if its semver is **higher** than the installed one. So every new version, including a rollback, must be higher: 2026.1218.0
  < 2026.1220.0 < 2026.1220.1 < 2026.1221.0; the year rolls over correctly (2027.101.0 > 2026.1231.N). The Mac app's content updater
  (desktop/content-update.js) compares the game versions the same way (newer only).
- The GitHub Release is tagged `v<APP>`; a tag that exists already would collide, so set-version.js checks the local `v*` tags.
- D4 (TAYLOR checks): the `Desktop apps` workflow run for `<RELEASE-COMMIT>` succeeded and the release `v<APP>` has
  `RedHorizon-Setup-<APP>.exe` (and the Mac files and `content-manifest.json`); an installed 2026.1218.0 app offers the update within
  30 minutes. PENDING on real Windows (section 11).

## 5. Before deployment

### P: private preparation (AGENT; nothing leaves the machine)

- **P1** previous public version (section 2).
- **P2** syntax and scripts: `for f in src/*.js server/*.js desktop/*.js desktop/scripts/*.js tools/sim/*.js tools/release/*.js; do
  node --check "$f" || echo "BAD $f"; done`; every script `index.html` loads is in `sw.js` FILES (CLAUDE.md step 7):
  `comm -23 <(grep -o 'src="src/[^"]*"' index.html | sed 's/src="//;s/"//' | sort) <(grep -o "'src/[^']*'" sw.js | tr -d "'" | sort)`
  prints nothing.
- **P3** baked assets (CLAUDE.md step 2): `node tools/bake-sprites.js . --check`, `--hd --check`, `--rm --check`;
  `node tools/bake-ground.js . --check`; `node tools/bake-etc.js . --check`; `node tools/bake-cliffs.js . --check` and `--hd --check`;
  `node tools/bake-normals.js . --check`. The ground check prints the maps it "holds" (terrain packs it cannot rebuild without a
  local `BASE=<http url>`): on 7016794c twinlakes, city, berlin, isles, bluffs and copperbay; it still ends PASS. (Earlier versions of
  this page named only four.) Each check ends PASS; in Phase 2.13 all eight passed (report, `suite-assets-2`).
- **P4** the full regression on the final candidate commit, through the safeguard (never without it):
  `node tools/sim/run-suite.js <tree> --out <dir> --list tools/sim/suites/release.txt --list tools/sim/suites/phase211.txt --var
  W=<old checkouts: wt-main, wt-base, wt-p29> --var C=<candidate scratch tree> --var P=<release scratch: wt-old, wt-rollback> --var
  V=<kept 2026.12.18 build folder> --var O=<dir>` (about 2 h 45 min), plus the Phase 2.12/2.13 lists the coordinator names. Its
  commit is `<FINAL-CANDIDATE-COMMIT>`. Expected failures are listed in that run's summary by the coordinator (Phase 2.12 had:
  `no-public-selftest`, which fails by design to prove the guard). Anything else failing stops the release. `$C` must be a scratch
  worktree of the commit, not the working branch: `release-version.js` runs `desktop/scripts/prep.js` inside it.
- **P5** artifacts of the release commit, with SHA-256 (section 9).
- **P6** rollback tree and rehearsal (section 10, R1 and R2).

### C: checks before deployment (TAYLOR ONLY)

- **C1** previous public version still live (section 2).
- **C2 Active battle check (manual).** The game server's health endpoint reports running battles: open
  `https://red-horizon-rts.fly.dev/` in a browser (or `curl -s https://red-horizon-rts.fly.dev/`). It answers
  `{"ok":true,"game":"red-horizon","version":"2026.12.18","rooms":N,"battles":N}` (fields as `server/server.js` writes them; `/rooms`
  lists open lobbies only and does **not** count battles). A stopped machine (Fly `auto_stop`) starts on this request and reports
  `battles: 0`. Deploy only when `battles` is 0, or after warning the testers, because replacing the server's single machine ends
  every battle on it for both players (section 7). Note the time, version, rooms and battles in the release record; repeat C2
  immediately before D3 (and before R4 in a rollback). A session never makes this request in this private phase.
- **C3** keep the previous release (section 9): tag `release-2026.12.18` present locally; the kept 2026.12.18 single-file build and the
  Phase 2.12/2.13 artifact folders verified by SHA-256; the live server image id written down: `flyctl releases --image` (TAYLOR
  ONLY), the image of the 2026.12.18 release.

## 6. Deployment (TAYLOR ONLY, in this order)

- **D1** (CLAUDE.md 5) `git merge-base --is-ancestor origin/claude/cross-platform-game-k2d9lb <RELEASE-COMMIT>` then
  `git push origin <RELEASE-COMMIT>:refs/heads/claude/cross-platform-game-k2d9lb` (fast-forward only, never `--force`).
- **D2** (CLAUDE.md 6) test build: `git merge-base --is-ancestor origin/main <RELEASE-COMMIT>` then
  `git push origin <RELEASE-COMMIT>:refs/heads/main`; poll `https://trdaniels90.github.io/mobile-rts/src/version.js` until its first
  entry is `<VER>`. The service worker's cache is named for VERSION: on the first load after the update the old cache is deleted;
  portraits are kept in the new cache as they are fetched (not pre-cached).
- **D3** (CLAUDE.md 5a) **since 2026-12-26 GitHub does this by itself after D2** (`.github/workflows/server.yml`, a rollback's new
  version too): check the run and the health endpoint. By hand only if it cannot run: game server, **as soon as D2 is live** and after repeating C2: from a clean checkout of `<RELEASE-COMMIT>`
  (Phase 2.15: the server now carries connection ownership, so a client of `<VER>` must meet a server of `<VER>`, as always),
  `flyctl deploy --remote-only --depot=false --ha=false`; then the health endpoint shows `"version":"<VER>"`.
- **D4** (CLAUDE.md 6a) Windows and Mac apps: CI starts from D2; check as in section 4. Nothing to run.
- **D5** (CLAUDE.md 4) owner's build, artifact `d3b16e49-e1b0-4114-9609-965e7c8a302b`: publish the P5 `owner.html` (built from
  `<RELEASE-COMMIT>`, SHA-256 in its MANIFEST) as `index.html`, with `portraits/` as `portraits/<path>` (manifest and 115 `.webp`) and
  any other asset folder that changed since the artifact's last version. Without `portraits/` HUD 4 shows the production pictures; a
  single missing picture shows a blank card, so publish all of it.
- **D6** (CLAUDE.md 4a) diagnostics build, artifact `c7c503b1-13e1-4eb1-b2d1-688bf99a8117` (private): the P5 `diag.html`, with
  `portraits/`.
- Why D2 before D3: a web client only updates when Pages serves the new files and it next checks; a server deployed first refuses
  every client until Pages is live, while pushing first refuses only the few already updated (they play phone to phone) for the
  minutes the deploy takes. The owner's and diagnostics builds do not use the server unless versions match, so they follow.

## 7. Mixed versions and interrupted deployment (observed in Phase 2.12, `tools/sim/deploy-order.js`, 127.0.0.1)

Evidence: Phase 2.12 report `/tmp/claude-0/s/907852648663/scratchpad/p212/release/REPORT.md`; logs `deploy-order-8.log` (all five
sections, 23 checks, PASS), `deploy-order-7.log` (swap and rollback sections, PASS), `deploy-order-3.log` (prev and early) in
`p212/release/logs/`. Measured with 2026.12.18 / 2026.12.17.3 / 2026.12.20 / 2026.12.20.1 trees; the behaviour depends on version
inequality only, so it holds for `<VER>` and `<RBV>`. Phase 2.15 changed server.js's message handling (connection ownership: a
seat obeys only the socket that took it last) but not the version check or the join refusal; `deploy-order.js` has not been rerun
on `rc/2.15`, so treat this table as measured on Phase 2.12 code and rerun it at P4 if Taylor wants it re-measured.

| Situation | What the player sees |
|---|---|
| Old client (2026.12.18 or 2026.12.17.3), new server: Play online page | "The game server runs a different version of the game. Restart the game to update. Until then you can play a friend phone to phone: ..." and the code box |
| The same old client presses Host a game | "The game server cannot be reached, so this game is phone to phone: ..." (old clients keep this wrong reason; a friend on the same old version can join the code) |
| New client, old server: Host a game | "The game server runs a different version of the game, so this game is phone to phone: ... Restart the game to update." (fixed in Phase 2.12, net.js `lobby.why`) |
| New client whose server works, friend on an old version hosting a code | no code box (it appears only when the server is unreachable or another version); through the code the joiner is told "Your friend has a different version of the game. Both of you restart the game to update, then try again." |
| Clients of the server's own version | server rooms as usual |

Interrupted deployment and recovery:

- **Server replaced mid-battle** (any deploy, also a same-version redeploy: rooms live in memory on one machine): both players see
  "Reconnecting to the game server…", and within 5-6 s the battle ends for both as a defeat by leaving (`G.over.how` = 'left'). The
  rejoin is refused (`{"k":"err","why":"none"}`, or `"version"` for another version) and net.js ends the battle on any refusal.
  Nothing is corrupted. Prevention: C2.
- **D2 done, D3 failed or not done:** updated clients are refused ("different version") and play phone to phone; old clients keep the
  old server until they update. Recover: repeat C2, then D3 from the same `<RELEASE-COMMIT>`; if the server build itself fails, roll
  everything back (section 10) rather than leave the versions apart.
- **D3 done, D2 failed or Pages not live:** every client is refused until Pages serves `<VER>`. Recover: D2 again (ancestry check
  first); if it cannot go out soon, put the previous server image back, `flyctl deploy --image <image id from C3>` (TAYLOR ONLY), which
  matches the clients still on 2026.12.18, and try the release again later.
- **D1 failed:** no player effect (the branch is not served). Fix and push again before D2.
- **D4 (CI) failed:** Windows and Mac apps stay on 2026.12.18 and are refused by the new server (phone to phone between app players
  of that version works). Re-run the workflow (`workflow_dispatch`; `mac_only` if only the Mac job failed). Nothing to undo.
- **D5/D6 failed:** publish again from the same P5 files; the artifacts do not affect other players.
- **Server rolled back mid-battle:** as a server replacement (observed 2026.12.20 → 2026.12.20.1: each battle ended "you left" within
  6 s; afterwards 2026.12.20 clients read "different version" and host phone to phone; rollback clients use the server).

## 8. Version-dependent suites (AGENT; P6 and V4)

Run through the runner, so the safeguard is always on and every log is kept:
`node tools/sim/run-suite.js <tree> --out <dir> --list <list> --var W=... --var P=... --var V=... --var C=... --var O=...`
with the lines of `tools/sim/suites/phase211.txt` (`release-version`, `rollback-rehearsal`) and `tools/sim/suites/release.txt`
(`release-package`). Give each browser suite a free port range (`--port`) when other tests run on the machine. Each uses only
127.0.0.1. Phase 2.13 results: report section "Suites".

## 9. Artifact preservation and SHA-256 verification

- **Build (AGENT, P5):** `python3 tools/sim/release-artifacts.py <tree at RELEASE-COMMIT, clean> candidate <outdir> --port <free
  port>` builds the web copy, `owner.html`, `diag.html` (`--diag`), the desktop copy (prep.js as CI runs it) and the server tarball
  (exactly the Dockerfile's files plus `npm ci --omit=dev`; no Docker image here), writes the SHA-256 of every file
  (`<outdir>/candidate-<VER>/MANIFEST.sha256`, `web-MANIFEST.sha256`, `desktop-game-MANIFEST.sha256`) and zips under 19 MB each in
  `<outdir>/artifacts/` with `ZIPS.sha256` and `assemble-artifacts.py`. The same for the rollback tree with label `rollback`.
- **Verify the zips:** `ZIPS.sha256` lines are `<sha>  <name>  (<bytes> bytes)`, which `sha256sum -c` does not read as is. Use:
  `cd <outdir>/artifacts && awk '{print $1"  "$2}' ZIPS.sha256 | sha256sum -c -` (every line `OK`).
- **Unpack and verify every file:** `python3 <outdir>/artifacts/assemble-artifacts.py <outdir>/artifacts candidate-<VER> <dest>`
  (ends `PASS`: every file against both manifests, desktop/game rebuilt from the web copy and checked).
- **Start every artifact:** `node tools/sim/artifact-run.js <dest> --port <free port>` (server from its tarball, web copy, owner and
  diagnostics builds, desktop copy: each starts a skirmish with the right version; ends `PASS`).
- **What to publish:** the exact files whose hashes are in the MANIFEST: publish `owner.html` from P5, never a rebuild.
  `RH_BUILD` carries the build minute, so two builds of one commit never have the same SHA-256 (the rest is identical); a rebuild is
  a new artifact and needs its hashes recorded again. Since Phase 2.12, `src/diag.js` is part of every build (inert unless
  `RH_BUILD.diag`), so diag.js changes alter the normal build's bytes.
- **Keep (never delete or overwrite until Taylor says):** the candidate and rollback artifact folders with their manifests and zips,
  the kept `index-2026.12.18.html` (reference only: never republish it, section 10), tag `release-2026.12.18`, the previous server
  image id (C3), and the regression run folders with `summary.json`. Record the SHA-256 of `ZIPS.sha256` itself in the release record;
  before any publish, rerun the zip check and `assemble-artifacts.py`.

## 10. Rollback: always a matching forward version

Who decides: only Taylor. A session may recommend a rollback with its evidence; it never starts one. Triggers (any one, confirmed on
the live builds): saved games that do not load or lose units; a crash or black screen at start on a platform (web, Windows app,
iPhone); online battles failing to start or desyncing on the server; the server crashing or restarting repeatedly; a HUD 4 defect
that blocks play (first try the HUD fallback below; no rollback needed).

Every build moves **forward** to undo: installed copies update when the version string changes, the Windows app only to a higher
version. A rollback is the previous public code under the rollback version `<RBV>` (from set-version.js; e.g. 2026.12.21 →
2026.12.21.1), and **every** rollback artifact carries that one version: web copy, owner build, diagnostics build, Windows and Mac
apps and the game server, all from one rollback tree. Never republish the kept 2026.12.18 HTML or deploy the old server image
against a rollback: a client and a server of different versions refuse each other. (`flyctl deploy --image` of the old image is only
the D2-failed recovery in section 7, while clients are still on 2026.12.18.) If a rollback is needed on a later day than `<VER>`'s,
any version above `<VER>` is valid; rerun set-version.js's checks against the rollback tree.

- **R1 (AGENT prepares)** rollback tree: on top of what `main` holds, so it is a fast-forward: `git checkout -b rollback origin/main`
  (after the release `origin/main` is `<RELEASE-COMMIT>`), `git read-tree -u --reset release-2026.12.18` (the old release's files;
  files added since are removed), then the entry: copy the rollback entry ("Rollback to 2026.12.18", "...Your saved games are kept.")
  as the new first entry of `src/version.js` with version `<RBV>`, commit. `git diff --stat release-2026.12.18 HEAD` must list only
  `src/version.js`. Prepare it **before** the release (P6): V1/V2 with `--rollback-tree` check and set its version while 2026.12.18
  is still the public version. After the release, set-version.js no longer applies (its public version is then `<VER>` itself): set
  the one line by hand; R2 checks that `<RBV>` is above the candidate's version. For a rehearsal, a scratch
  `git worktree add <dir> release-2026.12.18` with the same entry has the same files.
- **R2 (AGENT)** rehearse: `node tools/sim/rollback-rehearsal.js --rollback <rollback tree> --cand <candidate tree> --prev <folder of
  kept artifacts> --out <folder> --old <2026.12.18 tree> --port <free port>` must print PASS (every artifact reports `<RBV>`; the
  rollback server refuses candidate clients; a candidate web copy updates to the rollback and its save continues; candidate saves with
  Snipers at and over the limit, one queued, research under way and Rebels in the Tunnel Network load and play on; the kept prior
  artifacts untouched). Then section 9 on the rollback tree (label `rollback`).
- **R3 (TAYLOR ONLY)** C2 (battles), then push: `git merge-base --is-ancestor origin/main <ROLLBACK-COMMIT>`,
  `git push origin <ROLLBACK-COMMIT>:refs/heads/main` and to `claude/cross-platform-game-k2d9lb`; poll Pages for `<RBV>`.
- **R4 (TAYLOR ONLY)** as soon as Pages serves `<RBV>`, repeat C2, then `flyctl deploy --remote-only --depot=false --ha=false` from a
  clean checkout of `<ROLLBACK-COMMIT>`; health shows `<RBV>`. Between R3 and R4, phones of the other version play phone to phone.
- **R5 (TAYLOR ONLY)** owner's and diagnostics artifacts: the rollback tree's P5 builds (version `<RBV>`), never the kept 2026.12.18
  file. `portraits/` may stay published (2026.12.18 does not use it).
- **R6 (TAYLOR checks)** Windows and Mac apps through CI from R3: installed `<APP>` apps take `<RBAPP>` within 30 minutes.
- **R7 (TAYLOR)** after: the web copy reports `<RBV>` (service worker cache `red-horizon-<RBV>` only), a `<VER>` save continues, an
  online battle starts on the server. Changelog line for testers: "Rollback to 2026.12.18 ... saved games are kept".
- During a rollback the same version rules apply: clients that already took `<VER>` are refused by the `<RBV>` server until they
  restart; the rollback's What's New says why.
- **The PC HUD alone (no rollback):** a hotfix release with `HUD_DEFAULT = 'r3'` in `src/ui.js` and nothing else; it still needs a
  new VERSION (set-version.js), so the server goes out with it. For one player without a release: `?hud=r3`, or localStorage
  `rh-hud` = `r3` (Windows app: DevTools console), `old` for the oldest HUD.
- **Saves:** candidate saves load in the rollback code (rehearsed) and in 2026.12.17.3 (`sniper-migration.js`). Snipers over 5 stay;
  the rollback has no limit, so a rolled-back player can train more.

## 11. After, and what stays pending

- **A1 (TAYLOR)** test build and server: a 1 v 1 online as Allies (a 6th Sniper refused), a Rebel battle with the Tunnel Network, a
  2026.12.18 save continued (Snipers kept); the health endpoint shows `<VER>`.
- **A2 (TAYLOR)** the private Windows diagnostics package (quick and extended) at 1080p, 1440p and 4K.
- **PENDING, cannot be verified privately** (each stays pending until Taylor supplies the result): real Windows installation
  (NSIS installer, SmartScreen on an unsigned installer, first start, auto-update 2026.1218.0 → `<APP>` and, for a rollback, →
  `<RBAPP>`; the diagnostics `.bat` under Windows PowerShell 5.1); live matchmaking on the real server (Fly machine waking, the 7 s
  wait, real latency); separate-network PC-to-iPhone play (STUN/TURN); real GPU performance; a real Fly deploy, including one that
  fails halfway, and Pages publishing delay; a Docker image build of the server (no Docker daemon here).

## Owner decisions in this release (fixed)

Allied Sniper: General Rank III, one point, $700, at most 5 alive or queued across all Barracks, permanent unlock, no Barracks
research, Scout Marksman removed, over-limit saves keep every Sniper. PC HUD: HUD4 default on computers, `?hud=r3` / `?hud=old`
fallbacks, `HUD_DEFAULT` in `src/ui.js` the one-line emergency switch; phones unchanged. The Sniper limit and the Tunnel Network
check are simulation (single player and online alike), so the game server goes out with the client. Known gap: a portrait the
manifest names but whose file is missing shows a blank card; every release artifact is checked to carry all 115.

## Corrections made in Phase 2.13 (what was stale or contradictory in the earlier versions of this page)

- The candidate was named as `rc/2.11` with commit `2956091e` (which only added the 2026.12.20 entry); it is `rc/2.13`, and the
  release commit is a placeholder filled from the final regression (section 0).
- "Commit and push the branch (`claude/cross-platform-game-k2d9lb`, moved to `rc/2.10`)": no branch was moved; the local
  `claude/cross-platform-game-k2d9lb` is the stale p2.9 checkpoint. D1 pushes the release commit to that name.
- Three overlapping numberings (Release 1-8, Deployment order 1-4, Rollback 1-7) and a step 6 that had to wait for step 7, against
  CLAUDE.md's 1-7 with a different order: replaced by the P/V/C/D/A/R steps and the mapping table (section 1).
- "Reconfirm with fetch only: `git ls-remote origin ...`" (a remote call) → local git objects only, with V0 by Taylor.
- "Deploy when `/rooms` shows battles: 0" (Phase 2.12 report) → the health endpoint `/` reports `battles`; `/rooms` does not.
- `sha256sum -c ZIPS.sha256` does not work on that file's format → the `awk` form in section 9 (verified on the Phase 2.12 zips).
- The rollback version was fixed at 2026.12.20.1; it is now derived from the chosen release version.

## Phase 2.14 revisions (2026-12-21)

- **CLAUDE.md "Releasing" corrected (approved in Phase 2.13, applied on `rc/2.14`):** (1) the server deploy 5a comes right after the
  test build 6; (2) the push is `<RELEASE-COMMIT>:refs/heads/claude/cross-platform-game-k2d9lb`, a fast-forward, never the stale
  local branch; (3) check the health endpoint `/` shows `battles: 0` before 5a; (4) a rollback is the next forward version
  (D → D.1) set with `tools/release/set-version.js`, because the Windows app only updates upwards; (5) `portraits/` is in step 4's
  publish list; (6) while a release hold is on, sessions do only the private steps; (7) step 2's ground check holds back six maps by
  design. Every remote step (4, 4a, the push in 5, 5a, 6, 6a's check) is TAYLOR-AUTHORIZED only.
- **Rollback rehearsal fixed (test race, not a product fault):** `tools/sim/rollback-rehearsal.js` clicked Start before the lobby
  was ready, and a click on the disabled button does nothing, so both pages stayed at the lobby. It now waits for a ready lobby and
  an enabled Start (traces: `tools/sim/rollback-trace.js`). (`sniper-online.js`, `server-reconnect.js` and `release-version.js`
  were changed the same way in Phase 2.15, below.)
- **Offline diagnostics (Windows package):** procedure in `tools/windows-diag/README.txt`, "RUNNING WITH NO INTERNET": start the
  launcher, turn the network off, open `?diagprof=1&server=off`, do not sign in; compare offline runs only with offline runs (web
  fonts fall back). The profiler summary now records the run's conditions (refresh estimate, framebuffer sizes, GPU timer
  availability, auto-resolution and lighting state).
- **Version:** still 2026.12.20, private; Taylor picks the release date (V1).

## Phase 2.15 revisions (2026-12-21)

- **Candidate:** local `rc/2.15` (rc/2.14 plus the Phase 2.15 commits); every `rc/2.13` reference in the live steps above now names
  it. The old names stay only in the history sections. The final candidate commit is still a placeholder until Taylor's coordinator
  fills it from the Phase 2.15 frozen-candidate regression (or a later one).
- **Server: connection ownership** (`server/server.js` `owns`, seat.gen): frames from a superseded socket are dropped. Tests:
  `tools/sim/conn-ownership.js --expect reject` (trials plus scenarios S1-S7). It is part of this candidate, so the server and the
  web copy go out together (D2 then D3), as before.
- **Start on a ready lobby:** `sniper-online.js`, `server-reconnect.js` and `release-version.js` now press Start only when the lobby is
  ready, checked and clicked in one task on the page (no assertion changed).
- **Deployment order reconciled:** section 1 and CLAUDE.md "Releasing" now state one order (D1-D6); CLAUDE.md's header names the
  artifacts last and the server deploy from a clean checkout of the release commit, as section 6 does.
- **Still TAYLOR ONLY:** every step that pushes, deploys, publishes or contacts a remote (V0, C1-C3, D1-D6, R3-R7, A1, A2).
