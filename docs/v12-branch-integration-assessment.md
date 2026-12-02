# V12 Phase 1: branch integration assessment and proposed strategy

Prepared 2026-12-02 on `claude/ra2-models`. Read-only analysis: **no branch was merged, rebased, force-pushed or changed**.
The trial merges below ran in temporary local worktrees from detached copies. Nothing was committed or pushed from them.

## 1. The branches that matter

| Branch | Tip (2026-12-02) | What it holds | Released to |
|---|---|---|---|
| `main` | `00dcf29` | The released game (2026.12.02). Identical to `claude/cross-platform-game-k2d9lb` | The test build (GitHub Pages), the Windows app |
| `claude/cross-platform-game-k2d9lb` | `00dcf29` | The main development branch: gameplay, UI, online, the released game | The owner's build |
| `claude/ra2` | `dc653b1` | **Vehicle development**, the "RA2 build": pre-rendered HD vehicles (Light Tank, Medium Tank, Mammoth, Ranger, Allied APC approved and locked; Soviet APC at Gate 2), `src/rhveh.js`, `src/vxl.js`, `src/voxmodels.js`, `src/perf.js`, the remote diagnostics (`src/diag.js`), new maps (Berlin, City, Isles) | The RA2 build artifact (owner only) |
| `claude/ra2-models` (this branch) | `dd568e7` | **Terrain development**: Copper Bluffs V5–V11 (cliffs, shores, vegetation, ground, rocks, resources, the HD renderer, lighting, the HD bridge), **plus** the earlier 11-28/29 "RA2 models" work: see 3 | Nothing (a private diagnostic build only) |
| `claude/diagnostics` | `6d790b8` | Remote diagnostics for the iPhone freezing. Already fully merged into `claude/ra2` (nothing left to bring over) | — |
| `claude/ts-look`, `claude/webgl`, `claude/iso-view` | 11-17 to 11-20 | Merged into the main game on 2026-11-20 (CLAUDE.md); historical | — |
| `claude/dazzling-faraday-shfbqd` | `b12106e`, 11-28 | A session's generated branch, not in use (the owner can delete it) | — |

## 2. Divergence and common ancestors

| Pair | Common ancestor | Commits on each side since |
|---|---|---|
| `ra2-models` and `ra2` | `7dde615` (2026-11-28, "Notes: the RA2 models live on claude/ra2-models until all are done") | ra2-models +150, ra2 +144 |
| `ra2-models` and `main` | `7dde615` | ra2-models +150, main +157 |
| `ra2` and `main` | `b6c06c4` (2026-11-29) | ra2 +56, main +69 (ra2 merges the main branch from time to time) |

Files changed on both sides since the common ancestor (`ra2-models` against `ra2`), ignoring `reviews/`:

| Kind | Files |
|---|---|
| Source | `src/art.js`, `src/gl.js`, `src/ui.js`, `src/models.js`, `src/world.js`, `src/maps.js`, `src/data.js`, `src/look.js`, `index.html`, `sw.js` |
| Tools | `tools/bake-ground.js`, `tools/bake-sprites.js` |
| Baked assets (binary) | `sprites/`, `sprites-hd/`, `normals/`, `normals-hd/` (8 + 8 + 4 + 4 files), `grounds/` (93 files across 8 maps), `cliffs/` and `cliffs-hd/` manifests |
| Documents | `CLAUDE.md`, `CREDITS.md`, `docs/NOTES.md` |

Against `main` the list is the same, plus `src/editor.js`.

## 3. Trial merges (temporary worktrees, not committed)

`git merge-tree` and a `--no-commit` merge, both from `claude/ra2-models`:

| Merging in | Text conflicts (hunks) | Binary conflicts |
|---|---|---|
| `claude/ra2` | art.js 6, ui.js 3, gl.js 2, models.js 1, world.js 1, maps.js 1, sw.js 1, CLAUDE.md 1, CREDITS.md 1, NOTES.md 1, cliffs manifest 1 | 93 ground sheets, 16 sprite sheets, 8 normal sheets, 2 crag manifests |
| `main` | art.js 7, ui.js 3, gl.js 3, the others as above | the same |

What the conflicts are:
- **Easy (both sides added different things in the same place):**
  - maps.js: new maps on `ra2` (Berlin, City, Isles) against `bluffs` here
  - world.js: map-code letters: `r` here, `W` there; keep both
  - sw.js file lists
  - CREDITS.md, NOTES.md, CLAUDE.md
- **Logic to combine by hand:**
  - ui.js resolution:
    - `ra2` added the big-map and big-screen resolution floor (`resFloor`, after the Pro Max crashes) and `?mdpr`
    - this branch added the diagnostics' fixed DPR (`RH_DPR`) and the resolution-change count
    - both must stay
  - ui.js tree depth margin: this branch's `treeDM` against `ra2`'s naval-unit margin.
  - gl.js frame scale:
    - this branch's V11 screen-resolution frame (`RS` from `screenK`, `rnd` for any `RS ≠ 1`)
    - `ra2`'s `RS > 1` rounding
  - art.js shadows: `ra2`'s per-picture shadow alpha (`sh._a`) and shadow-off diagnostic flag against this branch's V11 tree-shadow alpha.
- **Not graphical, and the hardest:**
  - **art.js `drawUnit` and models.js vehicle code.** This branch carries the 11-28 "3D vehicles" and "vehicles drive"
    work: voxel vehicles in WebGL (`src/vox3d.js`), suspension bob, pitch, dust, slope tilt, contact shadow. `ra2` replaced
    vehicle drawing with pre-rendered HD sheets (`rhveh.js`), with turret offsets, twin guns and ferry cargo.
  - They are two different vehicle systems in the same function. **The vehicle branch's approved system must win.** This
    branch's voxel-vehicle and drive code should be dropped or put behind a switch. That is a decision for the owner and the
    vehicle project.
- **Diagnostics:** two separate systems.
  - `ra2` and `main` have `src/diag.js` (remote telemetry and the stall heartbeat for the iPhone freezing, the private
    `--diag` build).
  - This branch has the renderer's own panel (`GLR.diag`, the test controls).
  - They don't collide in name (`DIAG` is a global on `ra2`, a local in gl.js here), but should be merged into one panel and
    one build.

## 4. The biggest integration risk: two camera angles

| | Camera elevation | Consequence |
|---|---|---|
| `claude/ra2-models` (terrain) | **30°** (true 2:1; `voxel.js` VIEW, changed here on 2026-11-28, commit `b6c61e7`) | All approved V5–V11 terrain is made for 30°: baked ground and crags, V9 rocks, V10 pieces, the HD bridge (Blender renders at exactly 30°) |
| `claude/ra2` and `main` | **33.4°** | The approved HD vehicles (32-facing sheets rendered by `tools/blender/*_hd.py`) are made for 33.4° |

- The camera is not a merge conflict: `voxel.js` merges without a text conflict, taking this branch's 30°.
- **But only one angle can be right for both sets of art.** Either the vehicles are re-rendered at 30°, or the terrain is
  re-made at 33.4°.
  - The vehicle Blender scripts are parametric, so re-rendering at 30° is mostly machine time.
  - The terrain's baked ground and crags rebake automatically.
  - The Blender bridge re-renders (about 75 minutes).
  - V9 and V10 artwork was delivered for 2:1, and would only be approximately right at 33.4°.
- **Recommendation: unify on 30°** (true 2:1, the RA2 standard both projects were aiming at; the vehicle notes already
  proposed it as the next step). This needs the owner's decision before any integration.
- Gameplay is not affected (world coordinates); only drawing.

## 5. Proposed integration strategy (needs approval at each step)

1. **Decide the camera angle (owner).** 30° recommended (section 4).
2. **Decide the vehicle system (owner and vehicle project).** The `ra2` pre-rendered HD vehicles replace this branch's
   voxel vehicles and drive effects; or the drive effects are kept as an option on top of the sheets.
3. **Integrate terrain into the RA2 build first, not into `main`.**
   - The HD terrain belongs with the RA2 look, and `ra2` already merges the main branch regularly.
   - Then `ra2` reaches `main` whenever the owner releases the RA2 look.
4. **Work on a temporary branch, never on either existing branch:**
   - Create `claude/ra2-terrain-integration` from `claude/ra2`'s tip.
   - Merge `claude/ra2-models` into it with a normal merge commit, no rebase and no force-push: both branches' histories are
     kept.
   - Resolve the conflicts as section 3 describes.
5. **Rebuild every baked asset once, on the integration branch, from the merged code**, rather than picking binary sides:
   - sprites and HD sprites: the vehicle branch's packed vehicle sheets are separate files (`rhveh.js`), not overwritten
   - normal maps
   - every map's ground
   - crags and HD crags
6. **Test on the integration branch:**
   - the full regression set: map check, save-load, every map pixel-checked against its source branch where the code path is
     unchanged
   - the vehicle branch's own checks (its regression baselines)
   - Copper Bluffs' rollback switches
   - the diagnostic build on a device
7. **Owner review** of the integration branch's build and its review folder.
8. **Then, with approval:** fast-forward or merge `claude/ra2` to the integration branch. Keep `claude/ra2-models` as it is (an
   archive of the terrain work). The owner deletes the temporary branch when done.

**Effort:** the text conflicts are about a day's careful work. The vehicle-system decision and the camera re-render are the
long poles.

## 6. Backups

- **Every branch tip is recorded above** (SHAs). Git keeps every commit reachable from its branch.
- **No branch has been changed by this assessment.**
- **Before step 4:** tag the three tips, `backup/ra2-2026-12-02`, `backup/ra2-models-2026-12-02` and
  `backup/main-2026-12-02`, if tags may be pushed. Otherwise the SHAs above are the record.
