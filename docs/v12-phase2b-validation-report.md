# V12 Phase 2B: final integration validation, report

2026-12-02, temporary branch `claude/ra2-terrain-integration`. Stopped for approval.
- **Not merged** into `claude/ra2`. `main` and `claude/ra2-models` are untouched. Nothing was released or deployed.
- **Private build:** https://claude.ai/artifact/NZJq1YE38Ld22KV3YFkiUF, updated to this phase.
- **Review images:** `reviews/v12/phase2b-validation/` (previews under 700 KB in `review-preview/`).
- **Other documents:**
  - V13 assessment: `docs/v13-battlefield-scale-assessment.md`
  - device procedure: `docs/v12-device-test-procedure.md`

## 1. Locked work, and what came in

The 30° camera, the HD vehicles, Copper Bluffs and the Revision 4 bridge are kept. Slope riding stays experimental and off.

| Merged (normal merges) | Tip | Brings |
|---|---|---|
| `main` | `885f8af` (Release 2026.12.02.6) | Save slots and saves on every device, the community site. No conflicts |
| `claude/ra2` | `5aac025` | **The Allied Ore Truck, approved and locked:** the eighth HD vehicle, re-rendered at 30° here (section 2). The Soviet Ore Truck (Gate 2, model only). One conflict: `bakeWreck` keeps both sides' changes (drawing only) |

Gameplay is the released game's; the build's version is `main`'s (2026.12.02.6).

## 2. Vehicles at 30°: fidelity baselines

New regression baselines (`tools/blender/reference/<type>/fidelity.json`), made at 30° with `fidelity.js regress` and
`fidelity_check.py --update`, then **checked by a second independent run** (`--check`). The 33.4° baselines stay in Git history.

| Vehicle | Second run | Detail kept in game, 33.4° → 30° (iPhone normal / iPhone max / PC 1× normal / PC 2× max / night) |
|---|---|---|
| Medium Tank | matches | 0.43→0.46 / 0.97→0.98 / 0.82→0.82 / 1.20→1.20 / 0.42→0.46 |
| Heavy Tank | matches | 0.41→0.40 / 1.01→1.01 / 0.80→0.81 / 1.21→1.21 / 0.43→0.46 |
| Light Tank | matches | 0.42→0.42 / 0.98→1.01 / 0.83→0.83 / 1.22→1.22 / 0.42→0.46 |
| Mammoth | matches | 0.42→0.41 / 1.03→1.01 / 0.83→0.81 / 1.23→1.22 / 0.46→0.48 |
| Ranger | matches | 0.47→0.47 / 0.98→1.01 / 0.84→0.82 / 1.22→1.23 / 0.42→0.47 |
| Allied APC | matches | 0.42→0.41 / 0.98→1.03 / 0.81→0.79 / 1.21→1.26 / 0.40→0.46 |
| Soviet APC | matches | 0.40→0.39 / 0.95→0.97 / 0.81→0.77 / 1.15→1.17 / 0.40→0.45 |
| Allied Ore Truck, empty (re-rendered at 30° this phase) | matches | 0.47→0.52 / 1.03→1.03 / 0.83→0.84 / 1.25→1.24 / 0.53→0.55 |
| Allied Ore Truck, loaded | matches | 0.42→0.44 / 1.00→0.99 / 0.82→0.81 / 1.23→1.20 / 0.49→0.52 |

The detail the game keeps from the masters is unchanged by the camera move: every configuration is within 0.05 of its
33.4° value.

**The Allied Ore Truck at 30°:**
- Production, the ore overlay and the cameo were re-rendered from its locked model and packed with its approved settings.
  The manifest is unchanged except for sizes; there is no turret or gun.
- Clipping and pivots: fine on all 32 facings.
- Team colours: blue outside the mask is 467 px at level 4, against 516 on the approved 33.4° sheet. It is the windows'
  reflections, recorded as intended.
- In game (`harv_check.js` lineup, dock, wreck; PC and iPhone): no errors, and the ore overlay is shown when loaded.
- `verify_layers.py`'s muzzle step does not apply to a vehicle without a gun: it stops after the clipping and pivot
  checks.

## 3. Multiplayer start-up, served properly (http, every baked asset)

The game server ran in process; two pages hosted and joined through it; the join timed until the joining page's battle runs.
All on one machine with software WebGL.

| Build | Joining page, start to battle running |
|---|---|
| `claude/ra2` | 4.4 s |
| `main` | 6.3 s |
| Integration | **46.8 s** |

**Where the time goes** (Chrome CPU profile of a battle start on the same map, integration against `claude/ra2`):

| | Integration | `claude/ra2` |
|---|---|---|
| To a running battle | 52.6 s | 19.7 s |
| Waiting in `readPixels`: the software GPU drawing frames | 44.7 s | 15.7 s |
| Script work | about 5.0 s | about 3.6 s |

- **The loading card waits for frame times to settle** before it lets the battle start. It is capped at 45 s since `main`
  routed loading through its lobby bar; before, the cap was 20 s.
- **In software rendering frames never settle,** so the start waits for the cap. The integration's terrain frames cost
  about 3× more to draw in software.
- **The battle itself is ready much earlier:** sprite sheets at 6 s, ground at 13.5 s.
- **The `readPixels` is `main`'s own loading probe** (`GLR.probe`, one pixel a frame while loading, to locate freezes); in
  the emulator it measures the software GPU's frame time.
- **This start-up figure is an emulator artefact.** A real device's GPU sets the frame times; the device procedure measures
  them.

**Synchronous work during start-up worth removing later** (not changed now; no quality reduction):
- shader compilation forced synchronously (`getShaderParameter`, 0.45 s; parallel compilation would avoid the stall)
- build-menu pictures made synchronously while loading (`warmCameos`, 0.34 s)
- texture uploads (0.75 s)
- crag items, live ground lighting and water set-up (about 0.4 s each)

## 4. Mobile GPU memory: the increase explained

Copper Bluffs tour, emulated iPhone 13:

| Build | GPU estimate at the end / peak | Ground on the GPU | Own textures | Atlas | Loading figure |
|---|---|---|---|---|---|
| Phase 1 code (`claude/ra2-models`, HD) | 90.8 / 142.6 MB | 0 MB | 3.4 MB | 72 MB | 20.3 s |
| Integration | **132.6 / 171.2 MB** | **35 MB** | 10.2 MB | 72 MB | 45.7 s |
| Integration, `?hdground=0` | 89.9 / 142.4 MB | 0 MB | 2.5 MB | 72 MB | 45.4 s |

- **The whole increase is the HD ground on phones.**
  - `claude/ra2`'s RA2 build turns HD ground on for phones too (2026-11-29). The terrain branch kept it off on phones.
  - With HD ground the ground is painted live at 2× and held on the GPU uncompressed: 35 MB, plus about 7 MB of related own
    textures. The baked ground and `main`'s compressed phone ground are not used in that mode.
  - With HD ground off, the integration's memory matches Phase 1 exactly.
- **No change made.** Options for the owner, after the device test:
  - (a) phones without HD ground, as Phase 1 had
  - (b) bake the HD ground (a bake mode does not exist yet)
  - (c) compress the HD ground on phones, as `main` compresses its ordinary ground
- **The loading figure** (45 s against 20 s) is the cap again: `main`'s 45 s lobby cap, against 20 s before.

## 5. The iPhone stalls (187 over 50 ms, 7 over 250 ms)

- **Those numbers could not say when.** The counters covered every frame since the page opened: the menu, the map screen and
  loading included.
- **Diagnostics now split them** (this phase; diagnostics only):
  - stalls counted per phase (`menu`, `loading`, `battle`, `paused`, `over`)
  - the 12 worst listed with their phase, game time, map and minute
  - shown on the panel and sent in `diag.js` snapshots
- **Checked in emulation:** the loading phase holds the largest stalls (up to 5 s in software rendering).
- **The owner's next device run** answers loading against play directly (procedure step 2 against steps 3 and 4).

## 6. Other validation

| Check | Result |
|---|---|
| All bake checks (sprites, HD sprites, normals, ground, phones' compressed ground, crags, HD crags) | Up to date after both merges |
| Offline caching | Rerun on this phase's build (cache `red-horizon-2026.12.02.6`): offline, a Copper Bluffs battle starts from the cache alone, the Revision 4 bridge built, 335 resource tiles, no failed requests, no errors. `sw.js`: no duplicates, every listed file present, every script cached |
| Combined diagnostics | Kept, plus the stall phases (section 5) |
| iPhone safeguards | All kept: `resFloor`, standard pictures in phone team battles, the GPU step-down, atlas caps, loading probe |
| Lakes resource occlusion | **Confirmed** (`16-`, below) |

**Lakes:**
- **What happens:** Lakes has a large circular plateau with an ore ring at its foot. The terrain branch's taller crag walls
  hide the 10 listed ore cells: those at the wall's foot (east and west), and those directly behind the raised top (north).
  Harvesters still reach them; it is visual.
- **On `main`:** the check passes, with lower crags.
- **Correction plan (look only, for approval):**
  1. Lower Lakes' drawn crag height (its own `hillDraw`, as Copper Bluffs has 1.8), or keep the crag's drawn rock off ore cells
     at the wall's foot (`look.js` crag mask).
  2. Rebake the crags and HD crags for Lakes.
  3. Rerun `map-check.js` until Lakes passes, and review screenshots.
  4. The ore placement is not moved: that would change gameplay.

## 7. V13 preparation

See `docs/v13-battlefield-scale-assessment.md`. Assessment switches only; all 1 by default:
- `?v13veh=` (vehicle visual scale)
- `?v13inf=` (infantry visual scale)
- `?v13trackA=` (tread-mark opacity)
- `?v13trackW=` (tread-mark width)

**Found and fixed while preparing it:** a vehicle visual scale did not enlarge the HD vehicles at all in WebGL, because
upright pictures are drawn at their own size. The terrain branch's `?unitdraw=` had the same limitation. Pictures now take the
unit's scale explicitly, and hull, turret and guns stay aligned at every scale.

## 8. Physical-device testing

See `docs/v12-device-test-procedure.md`: about 20 minutes per device (PC, iPhone, iPad). It covers:
- loading time
- stalls by phase
- frame times
- texture memory
- atlas churn
- context loss
- freezing events

## 9. Known issues

1. **iPhone freezing:** not reproduced or fixed here. The new phase split and the device procedure should place the stalls.
2. **HD ground on phones:** +35 MB GPU memory; an owner decision (section 4).
3. **The multiplayer start-up test** cannot pass its 10 s limit in software rendering (section 3).
4. **Building art consistency and V13 scales:** awaiting the owner's choices.
5. **Lakes:** ore under the crags (correction plan above).
6. **The Soviet Ore Truck** (Gate 2 on `claude/ra2`) is still the voxel truck in game, as on `claude/ra2`.

## 10. Waiting for approval

- Merging the integration branch into `claude/ra2`, any release, any deployment.
- V13 implementation: buildings standard, scales, zoom, tread marks.
- The Lakes correction.
- The HD-ground-on-phones decision.
