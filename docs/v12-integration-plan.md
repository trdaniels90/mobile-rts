# V12 Phase 1B: integration preparation (terrain + vehicles + released game)

Prepared 2026-12-02 on `claude/ra2-models`. **Planning only:**
- no merge, rebase or force-push
- no branch created on GitHub
- `claude/ra2` and `main` untouched

The camera comparison is in `docs/v12-camera-standard-report.md`. The earlier assessment is
`docs/v12-branch-integration-assessment.md`.

## 1. Recorded branch tips (2026-12-02)

| Branch | Tip | Role |
|---|---|---|
| `main` | `b1e037f5e4` (Release 2026.12.02.1) | The released game; equal to `claude/cross-platform-game-k2d9lb` |
| `claude/cross-platform-game-k2d9lb` | `b1e037f5e4` | Main development (gameplay, UI, online) |
| `claude/ra2` | `dc653b1a03` (Soviet Wheeled APC, Gate 2) | Vehicle development, the RA2 build; **75 commits behind `main`** |
| `claude/ra2-models` | `96022aa2c7` before this phase's commit | Terrain development (Copper Bluffs V5–V12) |

These SHAs are the backup record. Git keeps every commit reachable from its branch, and nothing here moves any branch. If the
owner wants explicit markers, the next step can add tags (`backup/<branch>-2026-12-02`); pushing tags is optional.

## 2. Decisions now made by the owner

- **Camera:** 30° elevation, 45° rotation, true 2:1 orthographic: the standard for everything. Final approval waits on the
  camera comparison.
- **Vehicles:** `claude/ra2`'s pre-rendered HD system (`src/rhveh.js`, `vehicles/`, `tools/blender/rh_vehicle.py`) is
  authoritative. This branch's older voxel-vehicle code (`src/vox3d.js`, the WebGL voxel pass and `models.js` voxel hulls)
  does not replace it.

## 3. The integration branch (when approved)

**Name:** `claude/ra2-terrain-integration`, created from `claude/ra2`'s tip at the time.

**Order of work:**

1. **Bring `ra2` up to the released game.** `ra2` is 75 commits behind `main`.
   - Merge `main` into the integration branch first: a normal merge, as `ra2` has always done.
   - It brings the 2026-12-02 iPhone fixes: standard pictures in phone team battles, drawing settings in reports, the co-op
     save fix, and the kill bounty and touch UI.
2. **Merge `claude/ra2-models`** with a normal merge commit. Conflicts resolve by these rules:
   - **Vehicles** (`src/art.js` `drawUnit`, `src/models.js` vehicle parts):
     - Take `ra2`'s code.
     - This branch's voxel vehicles stay out of the default path. `src/vox3d.js` can stay in the tree, unused, or be
       dropped; recommended dropped from `index.html`, so phones do not load it.
     - The drive effects: see section 4.
   - **Camera** (`src/voxel.js`): 30°, from this branch.
   - **Terrain** (`src/tpack.js`, `src/cliffpic.js`, art.js ground painter, gl.js V11 renderer, look.js crags): take this
     branch's code, per-map flags unchanged (Copper Bluffs only).
   - **gl.js frame scale:** this branch's V11 frame (`RS` from `screenK`), with `ra2`'s `rnd` kept for maps without `hdV11`.
     Verify each map's frame scale is unchanged except Copper Bluffs.
   - **ui.js resolution:** keep all safeguards:
     - `ra2` and `main`'s big-map and big-screen floor (`resFloor`, after the Pro Max crashes)
     - `?mdpr`
     - `main`'s standard pictures on phones in team battles (`SpriteSheets.setHd`)
     - this branch's diagnostic fixed DPR (`RH_DPR`) and resolution-change count
   - **ui.js depth margins:** this branch's tree margin (`treeDM`, Copper Bluffs only) and `ra2`'s naval-unit margin, both.
   - **art.js shadows:** `ra2`'s per-picture shadow strength (`sh._a`) and diagnostic shadow switch, plus this branch's Copper
     Bluffs tree-shadow strength.
   - **world.js map codes:** both letters (`r` here, `W` there).
   - **maps.js:** every map: `ra2`'s Berlin, City, Isles and this branch's Copper Bluffs.
   - **Diagnostics:** keep both, joined:
     - `src/diag.js`: remote telemetry, the stall heartbeat, the private `--diag` build, `?debug=1`
     - this branch's renderer panel (`GLR.diag`, test controls, atlas, texture and loading figures)
     - The panel turns on in the `--diag` build too (`window.RH_BUILD.diag` as well as `RH_DIAG_BUILD`).
     - `diag.js` snapshots gain `GLR.diag()`'s atlas, texture and loading numbers.
   - **sw.js:** the union of both lists.
   - **Documents:** both sides' sections. Each `CLAUDE.md` branch rule is restated for the unified branch.
3. **Re-render and rebake at 30°**, once, on the integration branch (section 5).
4. **Test** (section 6).
5. **Owner review** of a private build from the integration branch.
6. **Only then, with approval:** `claude/ra2` takes the integration branch, by fast-forward or merge, never a force-push.
   `claude/ra2-models` stays as the terrain archive. The owner deletes the temporary branch.

**Estimated effort:**

| Work | Time |
|---|---|
| Conflict resolution | about a day |
| Vehicle re-renders at 30° | about 4 to 5 hours of machine time (7 vehicles × about 30–40 min) |
| Ground and crag rebakes | about 1 hour |
| Sprite and normal rebakes | about 30 min |

## 4. Drive effects with the HD vehicles (evaluation)

This branch's `driveFx` (art.js), what is left of it after the owner's earlier choices (the dust and the jolts were removed):

| Effect | How it works | With pre-rendered HD sprites | Recommendation |
|---|---|---|---|
| Slope riding (tilt) | A screen shear of the vehicle's pictures from the ground lift under its nose, tail and sides; a critically damped spring | Works on any picture: hull, turret and gun layers sheared together. The baked shadow stays on the ground. Matters only on ramps and hills (Copper Bluffs' ramps) | **Keep**, behind a switch, after a check that the shear does not split the layers |
| Acceleration and braking pitch | Hull and turret shifted along the facing by up to 1.2 px; turret rocks forward on braking | A shift is compatible. The "rock" can only be a shift: no re-rendered angle | **Optional**, owner's taste; default off |
| Suspension bob | Vertical lift growing with speed | Compatible as a 1 px lift | Default off (the owner removed turret movement before) |
| Contact shadow under the hull | A dark ellipse drawn under the vehicle | **Doubles** the HD sheets' own contact shadow (their shadow layer has one) | **Drop** for HD vehicles |
| Track-link animation (`TRACK_ANIM`) | Voxel hull frames | Not applicable to sprites | **Drop** for HD vehicles |

The kept effects should live in `rhveh.js`'s drawing path as an option (`veh-drive`), so they never alter the approved
pictures, only where they are drawn. **Implementation waits for approval.**

## 5. What the 30° camera changes, and what must be redone

| Asset | At 30° | Work |
|---|---|---|
| HD vehicles: Light Tank, Medium Tank, Heavy Tank, Mammoth, Ranger, Allied APC; Soviet APC in progress | Re-render from the same Blender models. The template has one camera constant (`rh_vehicle.py` `ELEV`); everything else is in world space or tied to the camera | Change the constant, run `production` and `pack.py` for each. The camera comparison shows this works without redesign |
| Muzzles, turret pivots, recoil, anchors (`vehicles/*/manifest.json`) | Stored in world units, projected by the game's own `toView` | None: they follow the camera. Verified for two tanks in the camera report |
| Baked unit and building sheets (`sprites/`, `sprites-hd/`, normals) | Made by the game's own code | Rebake |
| Every map's baked ground and crags | Made by the game's own code | Rebake (Copper Bluffs is already 30°) |
| Painted buildings and civilian houses (owner's pictures, warped onto their plots) | Warped by the projection | Check by eye |
| Copper Bluffs' V5–V11 artwork and the HD bridge | Already 30° | None |
| Vehicle reference sheets and regression baselines on `ra2` | Made at 33.4° | New baselines at 30°; old ones kept as history |

## 6. Tests on the integration branch

- **Every map** starts, plays 5 minutes headless and saves and continues (`tools/sim/save-load.js`); `map-check.js` on every
  map.
- **`ra2`'s vehicle checks** at 30°: `verify_layers.py`, `canvas_check.py`, `ingame.js`, `combat.js` (per its notes), and
  muzzle and recoil.
- **Copper Bluffs:** every rollback switch (`?v11p2=0`, `?v11p3=0`, `?v11bridge4=0` …) still gives its earlier state.
- **Other maps:** pixel checks against a `ra2` build where nothing but the camera changed are not possible, since the camera
  changes all of them. Instead, review sheets of each map before and after.
- **Mobile:** iPhone and iPad emulation, then the private diagnostic build on the owner's devices. The resolution floor,
  standard pictures in phone team battles, and the atlas cap must all hold.
- **Online:** the game server's protocol is untouched by drawing changes, but the release steps require deploying the server
  with any test-build release.

## 7. Keeping vehicle work flowing during and after integration

- **Until the owner approves the integration:**
  - Vehicle work continues on `claude/ra2` as now: the Soviet APC Gate 2 and later vehicles.
  - The integration branch takes each new `ra2` commit by **merging `claude/ra2` into it**, not by rebasing.
  - New vehicles are rendered at 33.4° on `ra2` meanwhile. Their `production` reruns at 30° on the integration branch, one
    constant.
- **After approval:**
  - `claude/ra2` is the unified RA2 build (terrain + vehicles + 30° camera).
  - Vehicle and terrain sessions both work on it, or on short feature branches from it merged back by normal merges.
  - `claude/ra2-models` is retired as the terrain archive.
- **The released game (`main`):** `ra2` keeps merging `main` as it does today. The RA2 look reaches `main` only when the owner
  decides to release it.

## 8. Mobile notes for integration (evidence, not speculation)

- **`main`'s diagnostics, 2026-12-02** (`docs/diagnostics.md` on `main`, owner's iPhone, 3 v 3 on Lakes, HD sprites on):
  - Decoding and cutting each HD sprite sheet **blocked the main thread for 5 to 29 s**.
  - Decoded bitmaps went from 32 to 207 MB.
  - `main`'s fix: standard pictures on phones in team battles.
- **What it means here:**
  - The integration must keep that safeguard.
  - The private diagnostic build of this branch turns HD on for testing, so in a team battle it can show the same stalls.
    That is **existing evidence about the iPhone freezing, not a resolution of it**.
  - No graphics were reduced here. Any change for 1 v 1 on Copper Bluffs waits for the device test's numbers.
