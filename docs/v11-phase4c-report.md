# Red Horizon V11 Phase 4C: bridge revision 3, report

Copper Bluffs only, branch `claude/ra2-models`, 2026-12-01. Not released, deployed or merged. Phase 4B is backed up in
`backup/v11-phase4b-2026-12-01/`; its artwork stays in the repository.

**Rollbacks** (each checked pixel-identical, 0 of 858,912 pixels differ where measured):

| Address | Gives |
|---|---|
| `?v11bridge3=0` | Phase 4B, revision 2 (checked) |
| `?v11bridge2=0` | Phase 4A, revision 1 |
| `?v11bridge=0` | Phase 3's old bridge |

Crossroads Village is unchanged (0 differ).

## 1. The pack

- **Contents:** 60 PNGs, `manifest.json` (a new schema), `original_spec.md` (the same as ours), `CLAUDE_PROMPT.txt`,
  `generate_bridge.py` and two previews.
- **Manifest:** I translated it into our schema (`manifest-v1schema.json`, kept beside it). The packer now reads that file
  when present.
- **What the pack says it changes:**
  - Parapets 5.2 world units high (18 px at 4×).
  - A fascia 3.2 world units deep.
  - Piers with brighter faces.
  - One periodic asphalt material in world space whose variations vanish at the joins.
  - Each orientation projected separately.
- **Canvases and origins:** all 60 match the fixed tables exactly. Nothing touches the canvas edge, and the shadows are no
  longer clipped.
- **Kept:** in `maps/designs/sheets/bridge-v11-rev3/`; packed to `pics/bridge-v11r3-{x,y}.webp` (63 KB each, 1024 × 971,
  4.0 MB decoded) and `tpack/bridge-v11r3.json`; credited in `CREDITS.md`.
- **Plain MID modules** have no supports layer (empty). Their fascia is in the deck layer.

## 2. Checks against the brief

| Item | Measured | Result |
|---|---|---|
| **Asphalt across the 8 joins** (native 4×) | Brightness step across each join, against the asphalt's own variation a few pixels away (deck, 11 points across). X-run: 2.2, 3.4, 3.2, 2.5, 3.1, 3.8, 3.1, 2.2 (own 3.8–8.6). Y-run: 3.6, 3.3, 4.0, 3.5, 3.1, 3.2, 3.2, 4.0 (own 3.9–9.3) | **No visible seam.** 4 of the 8 X-run joins are at or under 3 levels and the rest are 3.1–3.8, always below the texture's own variation. Revision 2 was 11–17; revision 1 1–4 |
| **The three piers** | Light pier faces under the near fascia | The west and middle piers are visible at zoom 2 and 3.5. **The east pier is hidden** behind the pine standing on the south bank in front of the bridge. That tree is approved vegetation and drawn correctly in front, so I left it |
| **Structural depth and parapets** | Parapets 18 px at 4× (13.9 before). Light caps: median luminance 125 near, 147 far, 186 on top. Fascia visible along the whole near edge | Clear at zoom 2; at zoom 1 the caps and fascia read as a light frame |
| **Shadow above the water** | Shadows fit their canvases (no clipping). The shadow covers the supports almost completely at about 44% alpha | **Corrected:** under revision 3, the shadow is drawn **before** the supports (shadow, supports, deck, far parapet), so it darkens the water and not the piers' lit faces. The bridge is drawn over the ground, so water never overwrites it. The shadow's offset is short (the pack's choice), so most of it lies under the deck; only a thin band shows past the near edge |
| **Vehicle and infantry occlusion** | Tank hard against the near parapet (v = 30), riflemen at v = 35, both directions, zoom 2 and 3.5 | Correct: the taller parapet covers the units' lower edges. The Phase 4B strip sorting applies. Units and the tree in front of the bridge draw over it |
| **X against Y lighting** | Median luminance: near parapet 125 / 125, far 147 / 147, deck 75 / 75, supports 102 / 102 (X / Y) | **Consistent** (revisions 1 and 2: Y was 15–20 levels brighter) |
| **Mobile cost** (phone 844 × 390, DPR 2, emulated) | Zoom 2: framebuffers 16 MB, atlas 36 MB, own textures 10.2 MB, 534 quads, 28 draw calls. Zoom 1: 23 MB, 1357 quads, 48 calls | **Identical to Phase 4B.** Assembly 5–35 ms once (software). Download 63 KB a sheet (revision 2: 217 KB) |
| Desktop (1536 × 1024) | Zoom 2: 642 quads; zoom 3.5: 781 quads | Same as 4B. Draw calls depend on how full the atlas pages were from earlier shots in the same session, so those figures compare only within one run |

Device performance has not been measured; these are emulation figures.

## 3. Remaining differences from the target

- **The marking:** even, regular dashes (more uniform than revision 2's). The target's line is fainter and broken.
- **The piers:** small, short stubs. In the target, piers and dark water show under a longer stretch of the near edge.
- **The asphalt:** a uniform, fine-grained dark grey. Continuity is right, but it has less wear (ruts, patches) than the
  target.
- **The far parapet's light cap** is brighter than the target's.

These are material and composition notes for a possible revision 4. Revision 3 is the first one with continuous asphalt,
consistent lighting and visible structure.

## 4. Other checks

- Every script passes `node --check`.
- Ground, crag and HD crag bakes are up to date. The sprite bake has been stale since 2026-11-29, before this work, and
  needs a rebake before any release.
- map-check: Copper Bluffs OK (0 open cells under drawn rock).
- save-load: identical after save, reload and continue; references OK; no errors.
- WebGL and 2D (`?gl=off`) both draw it, with no script errors.
- Collision, pathfinding, crossing, bridge cells and width, layout and the Phase 3 rock exclusion are unchanged.

## 5. Comparisons (sent with this report)

| File | Content |
|---|---|
| `v11p4c-rev123-reference-z2.png` | Revisions 1, 2, 3 and the target, empty bridge, gameplay zoom 2 |
| `v11p4c-rev123-reference-z35.png` | The same at maximum zoom 3.5 |
| `v11p4c-empty-zooms.png` | Revision 3 empty at zoom 1, 2, 3.5, and the west end at 3.5 |
| `v11p4c-entrances-crossing.png` | Both entrances, and units crossing both ways at zoom 2 and 3.5 |
| `v11p4c-day-dusk-night-2d.png` | Day, dusk, midnight, and the 2D renderer |
| `v11p4c-joins-native.png` | In game at native 4× (zoom 2 × DPR 2): all joins |
| `v11p4c-assembled-xy.png` | X-run and Y-run assembled at 4×, revisions 1, 2 and 3 |
