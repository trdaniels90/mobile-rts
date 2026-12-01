# Unit visibility: release readiness and rollback (2026-12-01)

Normal game only (not RA2). Looks and input only: no simulation, network or server code changed (files: `src/art.js`,
`src/gl.js`, `src/ui.js`, `src/diag.js`, `index.html`). Released in 2026.12.01.1 (owner, 2026-12-01): `OFFER = true`, `DEFAULT = 'enhanced'`.

## State on `claude/cross-platform-game-k2d9lb`

- Settings (art.js `UNITVIS.PRESETS`): **Classic** (as before), **Enhanced** (lighting +25%, night floor, soldiers drawn
  115%, team colour TC2, faint team-colour edge), **Competitive** (Enhanced with a strong edge). Vehicles and buildings
  unchanged. Ground rings only in the DIAG panel.
- Options: "Unit visibility: Classic / Enhanced (Recommended) / Competitive", saved per device (`rh-unitvis`), applied at once.
- Two switches in art.js: `OFFER = false` (the option is hidden in players' builds and they draw Classic) and
  `DEFAULT = 'classic'` (what a device that never chose gets).

## Validation (headless Chrome, software WebGL: relative numbers only)

| Check | Result |
|---|---|
| Standard and HD | All kinds draw; Enhanced/Competitive within about 3-6% of Classic frame time (noise about 3%); draw calls identical; quads identical |
| WebGL and Canvas (`?gl=off`) | Canvas: Enhanced/Competitive shown "(unavailable)" with the reason, units drawn Classic; no outline fallback |
| Taps and selection | Tap on a lone soldier's drawn head: same hit rate as Classic (6/7 standard, 2/5 HD; misses are rocket launchers, as in Classic). Control without the tap fix: 0/7. Brackets, health bars, rank badges follow the drawn size |
| Transports | APC: 5/5 board, unload with the 115% soldiers; `tools/sim/transport.js` (helicopters) all true |
| Occlusion | Buildings in front still cover soldiers (screenshots); depth per unit unchanged, pictures grow round the feet. No dedicated hill-occlusion test |
| Fog and cloaking | Fogged: enemy units drawn 0 (allies still drawn); one enemy made a submerged submarine: its team drops by 1 |
| Six team colours | Blue, green, teal, red, amber, purple checked on snow, Lakes and Heron Fen (round 2) |
| Large battles | 3 v 3, 430-735 units, 4 minutes running: textures flat (4-12 MB), 1 atlas page, 0 evictions, no context loss; heap grows with the battle the same in Classic and Competitive |
| Atlas bleed | 112 frames (7 zooms, sub-pixel offsets, SD/HD): 0 reads past the clear ring; positive control 70,692 |
| Zoom and camera | Sweeps with zoom 1-2.5 in each kind: 0 atlas evictions |
| 300 mode switches | Textures, atlas pages and heap not growing; caches bounded (ring pictures at most a few per colour, 8 marker objects a team) |
| Multiplayer | No network code changed; server spectate and replay test passes. Not yet played online on phones |

Open before making Enhanced the default: the owner's iPhone runs in the diagnostics build (Classic vs Enhanced vs
Competitive: frame p95/p99, stalls over 250 ms, atlas activity, memory estimates), and one online battle on phones.

## Release (when the owner says)

1. art.js: `OFFER = true` (players see the option; default stays Classic).
2. After phone and multiplayer testing pass: `DEFAULT = 'enhanced'`.
3. The normal release checklist (CLAUDE.md "Releasing"): version entry, checks, owner's build, diagnostics build, server
   deploy (version match only; no server change), test build.

## Rollback

- **Fast (one line, no data loss):** `OFFER = false` in art.js and release. Every copy draws Classic and hides the option,
  whatever a device saved; the saved choice comes back if it is offered again.
- **Default only:** `DEFAULT = 'classic'` keeps the option but new devices start on Classic.
- **Full removal:** `git revert c3d405c b17b3ca 523c0ce 0ae21ec` (the four unit visibility commits; check for conflicts with
  later work in `src/gl.js` and `src/art.js`). The diagnostics panel additions go with them.
- Field switch without a release, per device: Options > Unit visibility > Classic.
