# Approved model sources for HUD portraits (Phase 2.1 inventory, checked 2026-12-18, read-only)

Branches checked with `git fetch` and `git show` only (nothing checked out, merged or changed): every `origin/*` branch.
The HD vehicle scripts exist on `claude/ra2` and `claude/ra2-terrain-integration` (which contains all of `claude/ra2` and
233 later commits); `claude/diagnostics` has an older subset. The only differences between the two RA2 branches in these
scripts are the vehicle template's 30-degree game camera (b878fef, 4bea742) and the construction yards' later gates: no
geometry or material change to an approved model. **The portraits read `origin/claude/ra2`**, where each approval is
recorded (its `docs/NOTES.md`). The studio's camera replaces the game camera, so the elevation change does not matter here.

## HD vehicles (RA2 build, `tools/blender/<script>.py` with the shared `rh_vehicle.py`)

| Faction | Unit (`id`) | Script | Approved state (RA2 NOTES) | Approval commit | Script's last change on `claude/ra2` |
|---|---|---|---|---|---|
| Allies | Medium Tank (`mtank`) | `mtank.py` | Revision 7 approved and in the game (2026-11-29); the vehicle standard locked 2026-11-30 | (the pilot; standard locked) | `8515a00` |
| Allies | Light Tank (`ltank`) | `ltank_hd.py` | **Revision 2 approved as the production model; integration approved and locked (2026-11-30)** | **`56d79e9` (verified: "Allied Light Tank in production ... Revision 2 the production model", on `claude/ra2`)** | `67ec889` (Revision 2) |
| Allies | Ranger (`ranger`) | `ranger_hd.py` | Revision 2, armour B: accepted and locked (2026-12-01) | `02d1432` | `08f0dda` |
| Allies | APC (`apc`) | `apc_hd.py` | Gate 2 Revision 2: approved and locked (2026-12-01) | `4031023` | `4ab68e7` |
| Allies | Ore Truck (`harv`) | `harv_hd.py` | approved and locked (2026-12-02) | `23306f1` | `23306f1` |
| Allies | Mobile Construction Yard (`mcv`) | `mcv_hd.py` | Gate 2 approved (`8a739f5`); Gate 3 awaiting approval | not final | `4e947b8` |
| Soviets | Heavy Tank (`htank`) | `htank_hd.py` | Revision 2: approved and locked (2026-11-30) | (Revision 2, production `55b1cce`) | `55b1cce` |
| Soviets | Mammoth Tank (`mammoth`) | `mammoth_hd.py` | approved and locked (2026-12-01): Revision 2 geometry `320d61c` | `a5ae3f4` | `3dd8b18` |
| Soviets | Wheeled APC (`btr`) | `btr_hd.py` | approved and locked (2026-12-02) | `e1ddb10` | `4096f86` |
| Soviets | tracked Ore Truck (`harv`, Soviet art) | `harv_sov_hd.py` | approved and locked (2026-12-03) | `79a6ec4` | `5387702` |
| Soviets | Mobile Construction Yard (`mcv`, Soviet art) | `mcv_sov_hd.py` | Gate 2 approved (`8a739f5`); Gate 3 awaiting approval | not final | `4e947b8` |

Correction to the Phase 2 audit: the Allied Light Tank is approved (Revision 2), not awaiting approval.

## The normal game's Blender models (this branch, read from the checkout)

These are the sources of the normal game's voxel models: block models built on the voxel grid, flat colours, no HD
finish. The studio can render them, but they look like what they are (see the proofs); an HD model is the long-term source.

| Faction | Model (`id`) | Source | Last change |
|---|---|---|---|
| Soviets | Power Plant (`power`) | `tools/blender/power_soviet.py` → `saved/refinery/power_soviets.blend` | `ed089d1` |
| Soviets | Advanced Power Plant (`apower`) | `apower_soviet.py` → `saved/refinery/apower_soviets.blend` | |
| Allies, Soviets | Ore Refinery (`refinery`) | `refinery.py` → `saved/refinery/refinery_*.blend` | |
| Soviets | Tesla Coil, Flame Tower | `tesla.py`, `ftur.py` (the .blend is written when run) | |
| Allies | AA Gun (`aagun`) | `aagun.py` | |
| Rebels | Vehicle Works (`factory`) | `vehicleworks.py` → `rebels/vehicleworks.blend` | `05ce554` |
| Rebels | Skirmisher (`skirm`) | `skirmisher.py` → `rebels/skirmisher_hull.blend`, `skirmisher_gun.blend` | `05ce554` |
| Rebels | Radar Truck, Tunnel Network, Rocket Emplacement | `radartruck.py`, `routepost.py`, `rocketemp.py` → `rebels/*.blend` | |
| Soviets, Allies | Heavy and Light Tank, Ranger (voxel versions) | `htank.py`, `ltank.py`, `ranger.py` | superseded by the HD models above |

## Not modelled

Every other unit and structure has only its voxel model in `src/models.js`. Command Carrier: a design proof on the approved
BTR chassis (`studio.py soviets/ccar`), not a model of record; it needs Taylor's approval before a portrait.

## Studio portraits (Phase 2.2)

| Subject | Source | State |
|---|---|---|
| Soviets Heavy Tank, Mammoth; Allies Medium Tank, APC; Soviets tracked Ore Truck | the HD scripts above | Phase 2.1 renders kept (owner) |
| Allies Ranger | `ranger_hd.py` | re-rendered larger: thin parts (the antenna) no longer set the framing |
| Allies Light Tank (Revision 2), Allies Ore Truck, Soviets BTR | `ltank_hd.py`, `harv_hd.py`, `btr_hd.py` | new proofs |
| Soviets Command Carrier | `btr_hd.py` + `tools/portrait-studio/models/ccar.py` (Revision 2) | design proof, awaiting approval |
| Rebels Skirmisher | `tools/portrait-studio/models/skirm_hd.py`: a detailed portrait model on the shared HD module, the voxel model's proportions and identity | proof (offline; the battlefield keeps its model) |
| Soviets Power Plant, Rebels Vehicle Works | the game's `.blend` models + `tools/portrait-studio/models/buildings.py` (weathered finish, details, markings) | proofs (offline) |

## Studio portraits (Phase 2.3)

| Subject | Source | State |
|---|---|---|
| The ten above (Heavy Tank, Mammoth, Medium Tank, APC, Soviet Ore Truck; Ranger, Light Tank, Allied Ore Truck, BTR, Command Carrier) | as above | imported, final |
| Rebels Skirmisher, Soviets Power Plant, Rebels Vehicle Works | `skirm_hd.py`; `buildings.py` (`open_tower`; the sign's insignia slot) | corrected proofs |
| Soviets Mobile SAM, V2 Rocket Launcher, Hind; Allies Tank Destroyer, Artillery, Attack Helicopter; Rebels Scrapjaw, Mortar Truck, Radar Truck, Sentinel, Ore Truck | `tools/portrait-studio/models/<unit>_hd.py` on `kit.py`, each from its game model's design | proofs (offline portrait models) |
| Mobile Outpost (all three factions) | `fob_hd.py` (one design, the faction's finish) | proofs |

Insignia are decals in slots, never part of a model: `tools/portrait-studio/insignia/README.md`.

Every other entry and its source class: `portraits/PLAN.md`.

## Studio portraits (Phase 2.4)

Proofs for review, rendered with `tools/portrait-studio/studio.sh` (masters 1600 x 1000, 48 samples; not imported):

| Subject | Model | Change |
|---|---|---|
| allies/tdest, allies/arty, allies/heli | tdest_hd, arty_hd, heli_hd (+ dkit.py) | quality pass; the helicopter rebuilt on smooth lofts |
| soviets/msam, soviets/v2rl, soviets/hind | msam_hd, v2rl_hd, hind_hd (+ dkit.py) | quality pass; the Hind with a tandem stepped cockpit |
| rebels/scrapjaw, mortar, rtruck, harv | scrapjaw_hd, mortar_hd, rtruck_hd, rbharv_hd | quality pass; Ore Truck grille and loader reworked; Radar Truck larger in frame |
| rebels/sentinel, rebels/sentinel_truck | sentinel_hd, sentinel_truck_hd | the tracked design refined; the game's current gun truck (owner to choose) |
| allies/fob, soviets/fob, rebels/fob | fob_allies_hd, fob_soviets_hd, fob_rebels_hd | three faction designs (fob_hd.py no longer used) |
| allies/refinery, soviets/refinery, soviets/tesla, soviets/ftur, allies/aagun, rebels/remp | bldg24.py, markings24.py | Priority 1 structure detailing |

## Studio portraits (Phase 2.5)

The Phase 2.4 proofs above were approved and imported (the Sentinel as the gun truck, sentinel_truck_hd; the tracked one archived as
`rebels/sentinel_tracked`). New proofs:

| Subject | Model | Change |
|---|---|---|
| soviets/power, rebels/factory | original scenes + bldg25a.py | battlefield orientation (imported) |
| allies/heli, soviets/hind | heli_hd, hind_hd (+ dkit.py) | final refinement: attack-helicopter and heavy gunship references, original designs |
| soviets/ftur | bldg25a.py | recessed lit openings, fuel tanks, soot and weathering |
| allies/power, barracks, factory, turret, pillbox | bldg25a.py | new, on the game's designs |
| soviets/barracks, factory, sam; rebels/barracks, refinery | bldg25b.py | new, on the game's designs |
| soviets/ttank | ttank_hd.py | new |

## Studio portraits (Phase 2.6)

Imported: the Phase 2.5 proofs, the Pillbox with a camouflage-roof pass (bldg26a.pillbox_roof). New proofs:

| Subjects | Model |
|---|---|
| allies/dome, depot, helipad, airfield, apower | bldg26a.py |
| soviets/dome, depot, helipad, airfield, apower | bldg26b.py (apower on apower_soviets.blend) |
| rebels/ops, depot, tradedepot, route | bldg26c.py (route on routepost_base.blend) |
| rebels/sandstorm | sandstorm_hd.py |
| allies/comanche, allies/jet, soviets/mig | comanche_hd.py, jet_hd.py, mig_hd.py (+ dkit.py additions) |

## Studio portraits (Phase 2.7)

Imported: 16 of the 18 Phase 2.6 proofs (all but the MiG and the Rebel Operations Compound, sent back for Revision 2). New proofs,
each on its game model's design (battlefield orientation for structures; ships and yards afloat in a small patch of calm water):

| Subjects | Model |
|---|---|
| soviets/mig (Revision 2: wider blended body, hollow raked intakes, wing-root extensions, framed canopy, detailed nozzle) | mig_hd.py (Revision 1 kept in the Phase 2.7 review package) |
| soviets/rbat | rbat_hd.py |
| rebels/ops (Revision 2: established improvised command post) | bldg27f.py (`ops27`) |
| allies/tech, supplypad, navyard | bldg27g.py |
| soviets/tech, sigbureau, subpen | bldg27h.py |
| allies/destroyer, gunboat, lst; soviets/sub, lcu | destroyer_hd.py, gunboat_hd.py, lst_hd.py, sub_hd.py, lcu_hd.py on navkit.py (shared water, foam, hull and fittings) |
| allies/mcv, soviets/mcv (Gate 3 comparison) | the RA2 branch's mcv_hd.py and mcv_sov_hd.py (read with `git show`, as studio.sh does) |
| rebels/mcv (Gate 3 comparison) | rbmcv_hd.py |
| allies/harvbf (Ore Truck comparison: the normal battlefield truck, not a roster key) | harvbf_hd.py |

## Studio portraits (Phase 2.8): the roster complete, 96/96

Imported: all 17 Phase 2.7 proofs (owner), three after refinements:
- **rebels/ops** (bldg27f.py `INSIDE_GLOW`): the doorway's glow amber #a87a46 instead of orange, about 35% dimmer
  (doorway luma 0.587 to 0.377), falling off from the floor; everything else unchanged.
- **soviets/sigbureau** (bldg27h.py `WHIP_HEX`): roof whips 1.30x thicker (radius 0.26 to 0.338), insulators 1.15x, steel grey
  #5a5e58 instead of near-black so they read on the dark ground at 174x109.
- **soviets/sub** (studio.py `xrim`, light-linked to the submarine only; navkit.py `sheen_k`, default unchanged for the other
  ships): a cool rim light from behind-right, water sheen 1.7 to 2.15, foam 0.95 to 1.15 and a little wider, glossier wet band.

The Allied Ore Truck stays the HD truck (harv_hd, owner). The battlefield-design truck is archived:
`art/portraits/archive/allies-harv-battlefield-design.png` (models/harvbf_hd.py, studio key `allies/harvbf`).
