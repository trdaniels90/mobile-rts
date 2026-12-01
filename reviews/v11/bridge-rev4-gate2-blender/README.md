# Bridge revision 4, Gate 2: the Blender model (awaiting approval; not integrated)

Branch `claude/ra2-models`. The model and its renders are in commit bc1a893; these review files were added in the commit
after it. Review: `docs/v11-bridge-r4-blender-review.md`.

- **Model script:** `tools/blender/bridge-v11r4.py`.
- **Module PNGs:** `maps/designs/sheets/bridge-v11-rev4-blender/`.
- **Previous revision:** revision 3 (`../phase4c-bridge-rev3/`).
- **References:** `../../references/`.
- **Status:** the game still draws revision 3. The gameplay previews were made in a private copy of the game that loads these
  PNGs instead; no game code loads them.

| File | Shows |
|---|---|
| `v11r4-compare.png` | Revision 3 (in game), the approved concept, the Blender model (preview in the engine), the original target, zoom 2 |
| `v11r4-gameplay-zooms.png` | Revision 3 against the model at zoom 1, 2, 3.5, and both entrances at 3.5 |
| `v11r4-crossing-preview.png` | Units crossing both ways (zoom 2) and against the near parapet (zoom 3.5) |
| `v11r4-assembled-xy.png` | The model in both runs: rendered whole, and put together from its 9 module PNGs |
| `v11r4-closeups.png` | Asphalt, parapets, piers and approaches, both runs, 12 px a view pixel |
| `v11r4-joins-native.png` | All module joins at native 4× in the engine |
| `screenshots/rev4-preview-*.png` | Raw preview screenshots (no labels drawn on them; named by camera: `z1`, `nounits-z2`, `max-z35`, `max-west-z35`, `max-east-z35`, `cross-z2`, `cross-z35`, `hd-joins`) |
| `screenshots/rev3-*.png` | Revision 3 at the same cameras, for comparison |
| `blender-renders/review-assembled-{x,y}.png` | The whole model rendered at 4× on transparency, with its shadow |
| `blender-renders/review-close-{asphalt,parapet,pier,approach}-{x,y}.png` | Close-ups at 12 px a view pixel, on transparency |
