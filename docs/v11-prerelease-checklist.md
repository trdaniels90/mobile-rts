# Copper Bluffs HD (branch `claude/ra2-models`): pre-release checklist

Nothing on `claude/ra2-models` has been released. Before any of it reaches the owner's build or the test build (only with
the owner's explicit approval), all of the following must be done.

1. **Branch integration:**
   - `claude/ra2-models` and `claude/cross-platform-game-k2d9lb` have diverged: about 150 commits on each side since they
     parted.
   - Merge or rebase onto the main development branch, resolve conflicts (likely in `src/art.js`, `src/gl.js`, `src/ui.js`,
     `src/tpack.js`, `src/maps.js`, `docs/NOTES.md`), and rerun every check below.
2. **Sprite bake:**
   - The baked sprites and HD sheets are stale (`node tools/bake-sprites.js <repo> --check` and `--hd --check`). `models.js`
     changed on 2026-11-29.
   - Rebake both (`node tools/bake-sprites.js <repo>`, then `--hd`), then the normal maps (`node tools/bake-normals.js <repo>`).
3. **Offline cache (`sw.js`):** `FILES` and `ART` list none of Copper Bluffs' newer files (about 9.5 MB in all). Add:
   - `pics/veg-v7.webp`, `pics/rocks-v9.webp`, `pics/rocks-v9f.webp`, `pics/res-v10.webp`, `pics/bridge-v11r4-x.webp`
     (and `-y`, the `-ends` sheets if wanted)
   - `tpack/veg-v7.json`, `tpack/rocks-v9.json`, `tpack/rocks-v9f.json`, `tpack/res-v10.json`, `tpack/bridge-v11r4.json`
   - `textures/v8/grass.webp`, `textures/v8/road.webp`, `textures/v8/worn.webp`
   - `grounds/bluffs/*`, `cliffs/bluffs/*`, `cliffs-hd/bluffs/*`, `pics/boulders-v5.webp`
   - Check that an installed copy picks up the new version.
4. **Generic downloads Copper Bluffs does not use:** `pics/ore.webp` and `pics/gems.webp` (18 MB decoded) and `pics/bridge.webp`
   (6.2 MB decoded) are fetched at page load for every map. Fetch them at battle start for the maps that use them (needs step 2).
5. **Physical devices:** iPhone and iPad tests with the private diagnostic build (`docs/v11-device-testing.md`): frame times,
   memory, page reloads, heat. Pending.
6. **The usual release steps** in `CLAUDE.md` ("Releasing"): version entry, `node --check`, ground, crag, HD crag and normal
   bakes, the single-file build, a headless run.
