# Copper Bluffs HD (branch `claude/ra2-models`): pre-release checklist

Updated at V12 Phase 1 (2026-12-02). Items done on this branch are marked **done**; the rest stand.

Nothing on `claude/ra2-models` has been released. Before any of it reaches the owner's build or the test build (only with
the owner's explicit approval), all of the following must be done.

1. **Branch integration:**
   - Not done. The assessment and the proposed strategy are in `docs/v12-branch-integration-assessment.md`.
   - It needs the owner's decisions first:
     - **the camera angle:** 30° here, 33.4° on `claude/ra2` and `main`
     - **which vehicle system:** `ra2`'s pre-rendered HD vehicles against this branch's voxel vehicles
   - Then a temporary integration branch from `claude/ra2`; no rebase or force-push.
2. **Sprite bake:**
   - Still stale, and **deliberately not rebaked on this branch.**
   - **Cause:**
     - `models.js` and `voxel.js` changed after the last bake (2026-11-28), including the 30° camera.
     - The baked unit and building sheets here are still the 33.4° ones from 11-28.
   - **Why not rebake here:**
     - The vehicle branch (`claude/ra2`) has its own approved HD vehicle sheets and its own rebakes.
     - Rebaking here would produce a third set that conflicts at merge and could be mistaken for approved vehicle artwork.
   - **Rebake once, on the integration branch, after the camera and vehicle decisions:**
     - `node tools/bake-sprites.js <repo>`, then `--hd`
     - then `node tools/bake-normals.js <repo>`
     - The vehicle branch's packed sheets (`rhveh.js`) are separate files and are not overwritten.
3. **Offline cache (`sw.js`): done, not deployed.**
   - Copper Bluffs' artwork (V7, V9, V9 final, V10, the V11 bridge, the V8 textures and its ground preview) is in `ART`, cached
     in the background after install.
   - The generic ore, gem and bridge pictures moved from `FILES` (blocking install) to `ART`.
   - Its baked ground and crag sheets are kept as a battle loads them, like every map's.
   - Versioning (one cache a version, older ones deleted) is unchanged.
   - Tested in a local browser: see the V12 Phase 1 report.
   - The network-first runtime cache was already keeping every file a battle loaded. These lists add offline play on a map
     not yet played on that device.
4. **Generic downloads: done.**
   - `pics/ore.webp`, `pics/gems.webp` and `pics/bridge.webp` are fetched only when a battle's map draws them, while its Loading
     card shows (`art.js genericPicsFor`, `models.js genericPicLoad`).
   - Copper Bluffs loads none of them (−24.4 MB decoded).
   - Other maps load what they use.
5. **Physical devices:** pending. Test with the private diagnostic build, rebuilt at V12 Phase 1 (`docs/v11-device-testing.md`):
   frame times, memory, page reloads, heat.
6. **The usual release steps** in `CLAUDE.md` ("Releasing"): version entry, `node --check`, ground, crag, HD crag and normal
   bakes, the single-file build, a headless run.
