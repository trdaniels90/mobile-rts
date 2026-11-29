# Handoff: Allied Medium Tank, Blender pipeline (2026-11-29)

Read first: CLAUDE.md, then docs/NOTES.md sections "Red Alert 2 style vehicles and imported voxel models",
"Offline 3D vehicles: Blender pilot", "Fog of war over raised ground". Work on `claude/cross-platform-game-k2d9lb`.

## Where things stand
- **Owner's build updated (2026-11-29) with the pre-rendered Medium Tank, the performance overlay and the Options switches;
  the testers' build NOT updated.** Waiting for the owner's own tests on iPhone and PC. Do not convert other vehicles until
  they approve the gameplay results. When releasing to testers: rebake sprites (STALE hash, see NOTES), version entry,
  server deploy, publish vehicles/.
- **2026-11-29, latest: Revision 7 approved; the Medium Tank is produced (32 facings, layered) and in the game (src/rhveh.js,
  vehicles/mtank/), verified, play-tested on PC and iPhone and benchmarked (NOTES).** Not released. Waiting for the owner's
  verdict on gameplay and performance validation; until then **do not convert other vehicles**. Release note: publish
  vehicles/ with the artifact (CLAUDE.md step 4).
- Owner chose **Option B**: original polygon models in Blender, rendered offline into 32-facing sprites (separate hull,
  turret, barrel layers, shadow layer, team-colour mask, lighting maps), voxel renderer kept as fallback. The Allied
  Medium Tank is the pilot and sets the standard. **Not approved yet; nothing integrated; game unchanged for vehicles.**
- `tools/blender/mtank.py` = revision 2 of the model (sculpted plates, blue fenders and turret panels, raised headlights,
  taller compact turret with raised centre block, big wheels, thick track links, emblem on a rectangular blue plate,
  procedural brushed silver with grain/edge wear/AO, 2x supersample + unsharp mask). Previews: tools/blender/preview/.
- **Revision 6 (2026-11-29)** shown to the owner (look R6, NOTES). **Waiting for the owner's verdict on the comparison
  angle**; then the 8 preview directions. Note: the sprite canvas is now 48 game px (longer gun).
- Revision 5 (2026-11-29) shown to the owner (look R5, the 24-degree diagnostic, NOTES). **Waiting for the owner's
  verdict on the comparison angle**; then the 8 preview directions. Open: turret may now be too small next to the concept's;
  the rear deck still reads as a broad flat area.
- Revision 4 (2026-11-29) shown to the owner (look R4, 65% C / 35% B, refinements in NOTES). **Waiting for the owner's
  verdict on the comparison angle**; when approved, render the 8 preview directions (preview mode, sheet8.py, scene.js).
- Revision 3 (2026-11-29) shown to the owner: three looks (A metallic miniature, B classic pre-rendered, C high-contrast
  hand-finished, `MT_STYLE`) at the concept's view (hull 1.78, turret 1.92: measured, see NOTES), comparison made with
  `tools/blender/preview/styles.py`. **Waiting for the owner to pick a look**; then render the 8 preview directions in that
  look (preview mode, sheet8.py, scene.js). Still no full sheets, no integration, no other vehicles.
- Known gaps in revision 3: the concept is drawn from lower (about 24 deg) than the game camera, so ours shows more deck and a
  steeper front; turret block still boxier than the concept; tracks a bit "zipper"-like at game size.
- Revision 2 open points (my own assessment, now addressed in revision 3): wheels read darker than the concept (side away from the
  light: add a front fill light or brighter wheel paint); turret block and blue panels less bold than the concept;
  finish cleaner than the concept's hand-finished grit; emblem small at game size; glacis should read as one big sloped
  plate with headlights set in it.
- **Owner's rules for this work:** concept (`voxels/mtank/approved_concept.png`) is the master reference; previews must
  come from the actual model (no illustrations); compare at the concept's exact view (hull and turret about 1.95 rad,
  barrel along the hull), size and grass; show a high-res render, the native game sprite, and gameplay zoom beside the
  Allied buildings; do not generate full sprite sheets or integrate until the owner approves; do not convert other
  vehicles; keep camera (45 deg, 33.4 deg), footprint (24 px long) and all gameplay.
- **After approval:** 32 facings for hull, turret, barrel (+ pitch steps, recoil by offset), shadow, team mask (gl.js
  tint), normal maps; pack like sprites-hd; loader with voxel fallback; depth order of barrel by facing; then measure
  memory, load time and frame time with 100 / 250 / 500 tanks on PC and mobile.

## Also done this session (committed)
- RA2-style voxel vehicles test setting (src/vxl.js), VXL/HVA/.vox import pipeline (tools/import-voxels.js,
  tools/export-vxl.js, tools/voxel-formats.js), the voxel Medium Tank V5 (voxels/mtank/, currently what the game imports
  for mtank). Sprite sheets need a rebake before any release (their hash covers voxmodels.js now).
- Fog-of-war diamond grid lines over raised ground fixed (look.js hillLaps, ui.js).
- Nothing released; no test build or artifact updated.
