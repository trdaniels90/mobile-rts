# Studio portraits from the approved HD models (proposal, Phase 2)

Status: proposal for Taylor's review. A proof of concept works (the Soviet Heavy Tank, the Mammoth and the Allied Ranger,
rendered from their approved models); nothing from it is in `portraits/` yet.

## The idea: one model, two render configurations

The approved HD vehicles (`tools/blender/<unit>_hd.py` and the shared `rh_vehicle.py`, on the branch `claude/ra2`) are
built from code. Their own configuration renders game sprites: the game's orthographic camera, 32 facings, shadow and
mask layers. The studio configuration (`tools/portrait-studio/studio.py`, this branch) builds the same model with the same
materials and replaces only what is around it:

| | Game sprites (RA2 branch, unchanged) | HUD studio portrait (this branch) |
|---|---|---|
| Camera | orthographic, the game's 45° turn and 33.4° elevation | perspective, 85 mm, three-quarter front from the left, 24° above |
| Light | the sprite rig (key, fill, rim fixed to the map) | warm key from the upper left, cool rim from the right, soft fill |
| Background | transparent, separate shadow layers | the faction's dark studio backdrop with a vignette (`README.md`), soft ground shadow |
| Output | 32 facings x layers | one 1600 x 1000 PNG master, subject inside the 1150 x 760 safe box |

The geometry, proportions, paint and emblems are the approved ones by construction: nothing is redrawn, so nothing can be
invented or drift from the battlefield design.

## Safe export: only finished pictures cross between branches

1. `tools/portrait-studio/studio.sh <repo> <unit>_hd <faction> <out.png>` reads the model scripts with `git show
   origin/claude/ra2:tools/blender/...` into a temporary folder. No checkout, no merge, no file of the RA2 branch is changed
   or copied into this branch; the temporary folder is deleted afterwards.
2. It renders the master offline (Blender as a Python module, Cycles on the CPU, about 3 minutes a vehicle at 32 samples)
   into a staging folder outside the repository.
3. Taylor reviews the masters.
4. Each approved master goes in with `node tools/portraits.js <repo> add <out.png> <faction>/<type>`: 640 x 400 WebP,
   marked `final` with a version stamp. Only `portraits/<faction>/<type>.webp` and `manifest.json` change; to update a
   build, only those two files are sent. The HUD code, the battlefield graphics and the RA2 branch are not touched.
5. The masters (1600 x 1000 PNG) are kept outside the game files (an archive folder, or a later `art/portraits/` if Taylor
   wants them in git: about 0.6 MB each).

Requirements: `pip install bpy pillow` in a scratch virtual environment (Blender 5.3 as a module). The game never loads
Blender or the masters; only the WebP files ship.

## What can be rendered this way

- **Approved HD models now (8):** Allies Medium Tank, Ranger, APC, Ore Truck; Soviets Heavy Tank, Mammoth, Wheeled APC
  (`btr`), tracked Ore Truck.
- **When approved (3):** Allied Light Tank (stage 1), both Mobile Construction Yards (Gate 3).
- **Normal-game Blender models (10, structures and Rebel vehicles):** the voxel models of several units and buildings were
  modelled in Blender first (`tools/blender/` on this branch: refineries, Soviet power plants, Tesla Coil, Flame Tower, AA Gun,
  Rebel Vehicle Works, Tunnel Network, Rocket Emplacement, Radar Truck, Skirmisher). The same studio script can load their
  `.blend` files: smooth meshes, the game's real geometry. This needs a small loader per file (not written yet).
- **No model (the rest):** vehicles and aircraft without an approved design stay on the game picture until a model is
  approved: no design is invented for a portrait. Buildings without a Blender model can be modelled from the game's own
  structure geometry (`src/models.js`) as architectural miniatures.
- **Infantry (20):** illustrated head-and-shoulders portraits made with ChatGPT to the brief in `README.md`, added with the
  same `portraits.js add` step.

The full list, unit by unit, is `AUDIT.md`.

## Open questions for Taylor

1. The Soviet Ore Truck: the approved HD design is tracked, but the normal game still draws a wheeled truck. Portrait from
   the tracked design (the future look), or match today's battlefield?
2. The Command Carrier: BTR-based, as you said, but there is no approved model, and the game's model is a small vehicle with
   a dish. It needs a design approval before a portrait.
3. Render angle: one fixed angle for every vehicle (proposed: 38° round from the nose, 24° up), or per vehicle?
