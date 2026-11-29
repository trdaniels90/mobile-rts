# Custom vehicle models

Each folder here holds one imported vehicle: its model files and a `model.json`. `node tools/import-voxels.js <repo>`
turns them all into `src/voxmodels.js`, and the game then draws that unit type from them (`src/vxl.js`), in both the
classic and the Red Alert 2 style. Gameplay is unchanged: only the picture changes.

Only use models you made yourself or have the right to use: no files taken from Westwood or EA games (see `CLAUDE.md`).

## Formats

- **VXL + HVA** (the Tiberian Sun / Red Alert 2 voxel format, made with a VXL editor): `hull.vxl`, `hulltur.vxl`,
  `hullbarl.vxl`, each with an `.hva` of the same name (optional). The palette is the one in the VXL, or a `.pal` given
  in `model.json`. Palette indices 16-31 take the side's colours (RA2's remap range; change with `remap`).
- **MagicaVoxel `.vox`**: one file per part, or `"tank.vox#1"` for a file's second model. Its own palette is used; say
  which indices are the team colour with `remap`.

The normals stored in a VXL are not used: the game works them out from the shape.

## model.json

```json
{
  "unit": "htank",
  "hull": "htank.vxl",
  "turret": "htanktur.vxl",
  "barrel": "htankbarl.vxl",
  "palette": "htank.pal",
  "remap": [16, 31],
  "fit": true,
  "turretX": 0,
  "pitch": 0
}
```

| Key | Meaning |
|---|---|
| `unit` | The unit type it draws (a key of `UNIT_DEFS` in `src/data.js`) |
| `hull`, `turret`, `barrel` | The parts. Only `hull` is needed. The turret turns on its own, and the barrel turns with the turret but recoils (and pitches) on its own |
| `hva` | `{ "hull": "x.hva", ... }` if the HVA files have other names |
| `palette` | A `.pal` file (768 bytes) |
| `remap` | `[first, last]` palette indices drawn in the side's colours, brightest first |
| `remapBy` | `"colour"`: each team-coloured voxel takes the step of the side's colours as bright as the colour it was painted in (default: by its index alone, as in RA2) |
| `pivots` | For `.vox` parts, which do not record where they sit on each other: `{ "hull": [x, y, z], "turret": [..], "turretGun": [..], "barrel": [..] }`, each in its own file's voxel coordinates: where the turret turns on the hull, the turret's own turning point, where the barrel attaches on the turret, and the barrel's own attachment point |
| `glow`, `matte` | Palette indices that glow; `true` to make everything matte instead of metal |
| `fit`, `scale` | `fit` (the default) scales the model to the unit's length in `data.js`; `"fit": false` uses `scale`. Every voxel is kept: the model is rendered at that scale, not resampled |
| `rotate`, `flipY` | Turn the model (90, 180, 270 degrees) so it faces +x |
| `turretX`, `turretZ` | The turret's pivot ahead of the middle, and its height (default: where the turret sits in the files) |
| `detail` | Pixels per game pixel for this model's pictures with HD graphics on (half without), for a model finer than the usual 1 voxel per game pixel. 4 suits a model of about 4 voxels per game pixel of length |
| `native` | Side colours (palette keys such as `"allies"`) that keep the colours painted in the file instead of remapping them |
| `pitch` | The barrel raised, in degrees (artillery) |

## Starting from one of the game's vehicles

`node tools/export-vxl.js <repo> htank voxels/htank` writes the Heavy Tank as VXL/HVA/PAL with a `model.json`, ready to
edit (run the editor's auto normals before using it in another game). Then delete that folder's `model.json` to drop it
again, or change the model and run `node tools/import-voxels.js <repo>`.

After importing, rebake the sprites (`node tools/bake-sprites.js <repo>`, then `--hd`), as after any model change.
