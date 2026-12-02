# Red Horizon V11 Phase 4B: HD bridge artwork revision 2, report

Copper Bluffs only, branch `claude/ra2-models`, 2026-12-01. Not released, deployed or merged. Phase 4A is backed up in
`backup/v11-phase4a-2026-12-01/`. Its artwork stays in the repository (`pics/bridge-v11-*.webp`, `tpack/bridge-v11.json`).

**Rollback:** `?v11bridge2=0` gives Phase 4A. This was checked pixel-identical (0 of 858,912 pixels differ). Crossroads
Village is unchanged (0 differ). `?v11bridge=0` still gives Phase 3's bridge.

## 1. Inspection of the 60 revision 2 PNGs

- **The pack:** 60 PNGs, `preview_rev2.png` and `original_spec.md` (the same as our spec). It has **no manifest and no notes**.
  I used revision 1's manifest, since the canvases are identical.
- **Geometry is unchanged.**
  - Every file's alpha channel is **identical to revision 1**, pixel for pixel. Canvas sizes, origins, projection, module
    lengths and layer stacking are all unchanged, and the files drop into the Phase 4A system as they are.
  - **This is a material repaint only:** no change of shape, height or size.
- **Shadows:** the 12 shadow files are **byte-identical to revision 1**. The same clipping at the canvas edge remains, hidden
  on the assembled bridge except at the Y-run's END.
- **Colour changes:**
  - Deck: about 10 levels changed on average. Supports: 12–18. Parapets: 6.
  - The near parapet face is darker (median luminance 126 → 119), and the far parapet lighter (128 → 134). This gives more
    definition between the two faces.
  - Piers and supports: wider range (p10–p90: 77–99 → 65–109).
- **Road marking:** now broken into dashes with a hatched texture inside them, and more faded, mean (139, 118, 54).
- **Approach slabs:** paler, with dark blotches.
- **X against Y lighting: still inconsistent.** Y-run parapets are about 20 levels brighter than X-run (near 143 against 119,
  far 156 against 134). It is the same mismatch as revision 1, slightly larger. Copper Bluffs uses only the X-run.

## 2. Problems found in revision 2

1. **Visible seams and tiling on the deck (new in revision 2).**
   - Across each of the 8 joins, the deck's brightness steps by 11–17 levels (X-run) and 6–22 (Y-run).
   - The asphalt varies by only 4–7 levels within a few pixels, so the joins show.
   - In revision 1 the joins measured 1–4, the same as the texture.
   - The new asphalt is a cloudy texture that doesn't continue across module edges. Inside each module it also has a grid of
     diagonal tile lines.
   - At gameplay and maximum zoom the deck reads as a **checkerboard of square slabs** (`v11p4b-max-zoom.png`,
     `v11p4b-joins-4x.png`).
2. **Pale blotches with hard edges** on the deck at 4× (stamped patches), and hatching inside the yellow dashes. At zoom 2
   they turn to noise; at 3.5 they show as smudges.
3. **No structural change:**
   - Piers are still not visible over the water at any zoom.
   - The parapet is the same 3.5 px at zoom 1.
   - There is no dark water band under the near edge.
   - The bridge still reads as a slab beside the target's.
4. **Approach slabs:** paler, as asked, but their dark blotches read as stains or holes rather than wear. The slabs blend into
   the dirt road as before, because their edges are the same feathered alpha.

**What did improve:**
- The near parapet face is darker and the far parapet lighter, which defines the parapets better.
- The marking is more faded and broken.
- The supports have a wider tonal range (though they still can't be seen).

**Assessment: revision 2 does not yet meet the visual targets.** The concrete and the marking moved the right way, but the
deck is worse (seams and tiling), and the structural issues from Phase 4A remain. Structural changes are needed, not only a
material pass.

**Needed for revision 3 (to give ChatGPT):**
- **Deck texture continuity:** paint the asphalt as one continuous strip, then cut the modules from it. Each module's two
  joining edges must match its neighbours' to within about 3 levels. No square tile pattern, no stamped patches.
- **Visible structure** (supports layer):
  - A darker band of water shade under the near edge, 6–10 px tall at 4×.
  - Pier faces lit on their left and clearly lighter than the water: about (120, 116, 104) lit, (70, 68, 62) shaded.
  - The edge beam's face a mid-grey, at least 10 px tall.
- **Parapet** (railnear and railfar): may grow from 13.9 to about 18 px (+5 world units) with a lighter top edge of about
  (190, 186, 172), so it reads at zoom 1. Canvases and origins stay the same; it fits in the margin.
- **Y-run lighting:** match the X-run (the near parapet face darker than the far one, as in the X-run), or derive the Y-run
  from the X-run's materials, re-lit rather than mirrored.
- **Marking:** keep the faded, broken dashes, without the hatching inside them.
- **Slabs:** pale worn concrete with soft dirt staining, not dark blotches.
- **Shadow:** the spec's 55% maximum and its down-right offset, kept inside the canvas.

## 3. Integration

- `tools/pics/pack-bridge-v11.py <pack> <repo> bridge-v11r2` packs revision 2 into `pics/bridge-v11r2-x.webp` and
  `pics/bridge-v11r2-y.webp`.
  - Each sheet is 1024 × 1037, 217 KB, 4.2 MB decoded: the same layout as revision 1, since the alpha is the same.
  - The index is `tpack/bridge-v11r2.json`.
- `tpack.js` loads `bridge-v11r2` unless `?v11bridge2=0`.
- Unchanged:
  - module placement and sequence
  - the five layers and their order
  - the cache
  - the approach blending
  - the Phase 3 rock exclusion
  - collision, pathfinding, crossing, width and layout
- The pack is kept in `maps/designs/sheets/bridge-v11-rev2/` and credited in `CREDITS.md`.
- **Occlusion fix (Phase 4B only; `?v11bridge2=0` keeps 4A's ordering exactly):**
  - **The problem:** a tank standing hard against the near parapet (v = 30) was drawn over the strips just left of it on
    screen. Its picture reaches past its own strip.
  - **The fix:** each parapet strip now sorts at the near edge **one cell past** its far end. Units on the deck are drawn
    before every strip their picture can reach.
  - Checked at zoom 3.5 with a Medium tank at v = 30 and riflemen at v = 35: the parapet now covers the tank's corner
    (`v11p4b-crossing.png`, second row).
  - Units in front of the bridge (south bank, the tree) are still drawn over it.

## 4. Validation

| Check | Result |
|---|---|
| Seams between modules | **Visible** in revision 2 (see 2.1); none in Phase 4A |
| Clipped shadows | None visible on Copper Bluffs (shadow files unchanged from revision 1) |
| X against Y lighting | Inconsistent (2: Y about 20 levels brighter); only the X-run is used here |
| Texture at maximum zoom (3.5) | Tiling and smudges show; the parapets and slabs hold up |
| Vehicle and infantry occlusion | Correct after the fix above, in both directions, at zoom 2 and 3.5 |
| Rocks and vegetation | None on the deck or approaches; the Phase 3 exclusion holds at both ends. The pine beside the near parapet stands on the bank in front of it and is drawn over it, correctly |
| Mobile memory | The same: phone 844 × 390 at DPR 2, framebuffers 16 MB, atlas 36 MB, own textures 10.2 MB at zoom 2 and 23 MB at zoom 1 (Phase 4A: 11.1 and 23.8) |
| Rendering | Quads and draw calls identical to Phase 4A (zoom 2: 642 quads, 131 calls; zoom 3.5: 781, 106). Assembly 5–13 ms once |
| Download | 217 KB a run sheet (revision 1: 111 KB); decoded 4.2 MB either way |

Also checked:
- Every script passes `node --check`.
- Bakes are up to date (the sprite bake has been stale since 2026-11-29, before this work).
- Pixel-identical: Crossroads Village to before, and Copper Bluffs `?v11bridge2=0` to Phase 4A.
- No script errors.

## 5. Comparisons (sent with this report)

| File | Content |
|---|---|
| `v11p4b-4a-4b-reference.png` | Phase 4A / Phase 4B / target reference, no units, zoom 2 |
| `v11p4b-max-zoom.png` | Both phases at zoom 3.5 (maximum), centre and west end, no units |
| `v11p4b-entrances.png` | West and east entrances, zoom 2, with units |
| `v11p4b-crossing.png` | Tanks and infantry crossing both ways, zoom 2 and 3.5 |
| `v11p4b-day-dusk-midnight.png` | Daylight, dusk, midnight |
| `v11p4b-assembled-xy.png` | X-run and Y-run assembled at 4×, both revisions |
| `v11p4b-joins-4x.png` | Every X-run join at 4×, both revisions |
