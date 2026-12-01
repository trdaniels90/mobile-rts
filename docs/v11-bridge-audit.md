# Red Horizon V11: Copper Bluffs bridge artwork audit (preparing V11 Phase 4)

Investigation only, 2026-12-01, branch `claude/ra2-models`. The bridge has not been redesigned. Its collision, crossing,
pathfinding, gameplay elevation and layout are unchanged. The one Phase 3 change near the bridge is the boulder fix (see
the Phase 3 report).

## 1. Source artwork

| Item | Value |
|---|---|
| File | `pics/bridge.webp` (the owner's ChatGPT picture, 2026-11-29, credited in `CREDITS.md`) |
| Size | 1770 × 878 px, RGBA, 890 KB; about 6.2 MB decoded |
| Content | One whole straight bridge on transparency: asphalt deck with a yellow centre line, white edge lines, steel guardrails on posts on both sides, a concrete edge beam, 4 square piers on the near side, and a concrete approach slab at each end |
| Native resolution | At zoom 1, Copper Bluffs' bridge covers about 230 × 115 view px. The picture is about **7.7×** that. That is enough for the highest screen density in the game (zoom 3.5 × DPR 2 = 7×). |

## 2. Sprite, procedural, or both

**Both:**
- **Straight bridges** (along x or y, as on Copper Bluffs) use the picture: models.js `bridgeSprite(b)`.
  - Three deck corners in the picture (`BRIDGE_PIC`: L (79, 252), F (393, 94), R (1661, 613)) are pinned to the bridge's
    corners in the view.
  - This sets an **affine stretch** to each bridge's length (the bridge's cells plus half a cell at each end for the
    slabs) and width.
  - A bridge along y uses the same picture, mirrored.
  - It is drawn once into a canvas at 2 px a view pixel (K = 2) and cached.
- **Diagonal bridges** (Lakeside and the generated map) are procedural: art.js `concreteBridge` or the timber code in the
  ground painter. They are baked into the ground.
- **Copper Bluffs also gets procedural parts:**
  - the concrete deck baked into the ground under the picture: hidden by it, and seen only if the picture fails to load
  - V6 stone abutment decals (`TPACK_V6.abutDecal`) laid flat in the ground past each approach slab
- The picture is drawn in ui.js after the ground, as an upright sprite. Its depth is set to the nearer end of the bridge
  plus its width, so the bank never hides it.

## 3. Camera and projection

- **The game:** 2:1 isometric (VIEW: map turned 45°, camera 30° up). A world x-axis edge runs **26.6°** below horizontal on
  screen (slope 0.5); a y-axis edge 26.6° the other way.
- **The picture:** its long deck edge (F to R) runs at **22.3°** (slope 0.41); its short end edge (L to F) at 26.7°
  (slope 0.50).
  - So the picture is not quite in the game's projection. The affine stretch corrects the deck. It also shears everything
    else by the same amount: the piers lean about 4° and the rail posts are not vertical.
  - At play zoom this is hard to see; close up, the piers look slightly skewed.
- **Light:** upper left in the picture (lit deck faces up and left, piers shaded on the right), consistent with the game.

## 4. Deck height and visual elevation

- **Gameplay:** none. Copper Bluffs is `flat: true`. Bridge cells are ordinary passable cells at water level (world.js
  makes bridge cells from the layout; units cross at height 0). The depth margin keeps the deck drawn over the bank.
- **Visual:** the height is painted. In the picture, the deck's near edge stands about **130 px** (picture) above the
  pier feet. After the stretch, that is about 20 view px at zoom 1: the deck reads about a cell's height above the water.
- **Units on the bridge** are drawn at ground height, so they sit on the painted deck plane as seen. That works because
  the picture's deck corners are pinned to the ground-level corners: the "elevation" is only the piers drawn below.

## 5. Orientations and lengths

| Map | Bridges | Picture used |
|---|---|---|
| **Copper Bluffs** | **1, along x:** (1320, 1284) → (1536, 1284), 216 world px (9 cells) + half-cell slabs, width 81.6 (3.4 cells) | Yes |
| Other straight-bridge maps | along x or y, varying length | Yes, stretched; along y mirrored |
| Lakeside, generated map | diagonal | No: procedural |

- **One picture serves all lengths by stretching:**
  - The 4 piers spread further apart on longer bridges and crowd on short ones.
  - The rail posts stretch with the length.
- A long bridge would look best built from tiles: two end pieces and a repeating middle span.

## 6. Damage and destruction

- **Copper Bluffs:** the map is not `breakable`, so its bridge cannot be destroyed (no `G.spans`). No damage art is
  needed here today.
- **Other maps:** on maps with `breakable` (world.js `addSpan`), a destroyed span hides the whole picture (ui.js skips a
  bridge with any span down).
  - In its place, art.js `spanRuin` repaints the span's cells as water, with procedural broken ends.
  - An Engineer rebuilds it, and the picture returns.
  - There are no damaged (cracked, still standing) stages and no rubble art.
- **If Phase 4 adds damage art**, the useful set would be:
  - a damaged middle span (cracks, missing rail sections)
  - a broken span end (snapped deck, exposed rebar) for each side
  - rubble in the water
  - The game would then draw per span, not per bridge: see 7.

## 7. Can deck, guardrails, supports and abutments be separate layers?

**Yes, and it is recommended.** Today the picture is one layer, so it is drawn in one depth slot. Units on the deck are
drawn over the far guardrail, as they should be, but also over the near guardrail, which they should pass behind.

Proposed layers, each placed by the same affine corners:

| Layer | Drawn | Purpose |
|---|---|---|
| **Supports** (piers, under-deck shadow on the water) | baked into the ground or drawn first | Never in front of units |
| **Deck** (road surface, edge beam, approach slabs) | under units | Units drive on it |
| **Far guardrail** | under units | Units pass in front of it |
| **Near guardrail** | over units (its own depth: the bridge's near edge) | Units pass behind it |
| **Abutments** | already separate (V6 decals) | Join the slab to the bank |

**Splitting rule:** in the renderer, one picture can be cut into these layers only if the artist delivers them as
separate files on the same canvas. Cutting the present picture would leave holes behind the near rail.

## 8. Exact ChatGPT specification (for Phase 4)

> Original artwork only: do not copy, trace or imitate Westwood or EA art (Red Alert 2, Tiberian Sun or any other game).
>
> **Subject:** a modern two-lane concrete and steel road bridge for a 2:1 isometric real-time strategy game, matching a
> warm late-afternoon palette (olive grass, copper-ochre cliffs, slate-blue water).
>
> **Projection:** true 2:1 isometric (dimetric). The bridge runs along one ground axis: its long edges go down to the right
> at exactly **26.57°** (rise 1 for every 2 across). Its short ends go up to the right at the same angle. Vertical
> things (piers, rail posts) are exactly vertical. Light from the upper left; shadows fall down and to the right.
>
> **Deliver as tiles, all at the same scale, each on its own transparent PNG (8-bit RGBA, straight alpha, no background,
> no checkerboard, no ground, no water, no cast shadow):**
>
> 1. **End piece, start:** approach slab plus the first 1.5 cells of deck, with a rail end post on each side.
> 2. **Middle span:** a 2-cell repeating length of deck with one pier under its middle. It must tile seamlessly end to end:
>    the deck, edge beam, lane lines and rails line up exactly at both cut edges.
> 3. **End piece, end:** the mirror of 1 (not flipped: lit the same way).
>
> **For each tile, as separate PNGs on identical canvases (same size and position, so they stack exactly):**
> - `deck`: road surface, lane markings, edge beam, approach slab
> - `rail-far`: the guardrail on the far (upper) side, with posts
> - `rail-near`: the guardrail on the near (lower) side, with posts
> - `supports`: the pier and the under-deck shadow strip only
>
> **Scale:**
> - One map cell is a diamond **136 × 68 px** (4× the game's 34 × 17 at zoom 1).
> - The deck is **3.4 cells wide** (two lanes plus a narrow verge each side).
> - The deck surface stands **80 px** above the pier foot (as the present bridge: about one cell's height above the water).
> - Rail height about **14 px**; post spacing about **17 px** along the deck (8 posts per 2-cell span).
>
> **Look:**
> - Weathered grey concrete with darker water staining down the piers and beam.
> - Dark asphalt with faint wear in the wheel tracks.
> - A worn yellow centre line, white edge lines.
> - Galvanised steel rails with a slight warm grey.
> - Matte, not glossy. No pure white or pure black.
>
> **Also provide:** a damaged middle span (cracked deck, one bent rail section) and a broken span end (snapped deck, exposed
> rebar), as the same four layers, plus a separate rubble pile PNG (concrete chunks and rebar, no water).
>
> **Mark** the four deck corners of each tile with their pixel coordinates in a text list (deck surface, not the slab's lower
> edge). Text, logos and watermarks: none.

## 9. Existing versus target close-ups

`v11-bridge-closeups.png` (sent with the Phase 3 report):
- **Existing (Phase 3):** Copper Bluffs' bridge at zoom 1, 2 and 3, after the boulder fix.
- **Target:** the same bridge cropped from the target picture at the same scale.

Read against the target:
- The target's bridge sits lower and darker in its setting: weathered concrete, a dimmer deck and darker water under the
  deck. Ours is brighter and cleaner.
- Ours shows the slight pier lean from the projection mismatch (3).
- Both read clearly as the crossing. No change to the bridge was made in Phase 3 apart from the boulder removal.
