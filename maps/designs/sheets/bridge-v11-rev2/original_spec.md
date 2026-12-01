# Red Horizon V11: HD bridge production specification (for ChatGPT)

Prepared 2026-12-01 on branch `claude/ra2-models`, before V11 Phase 4. This is a specification only: no artwork was made, and
nothing in the game was changed. The bridge's collision, pathfinding, crossing behaviour and the map layout stay as they are.

**Visual target:** the bridge in the original Copper Bluffs reference picture (`v11-bridge-target-crop.png`), not
`pics/bridge.webp`. **Diagram with every measurement:** `v11-bridge-diagram.png`. Both are in `docs/`.

## 1. What the target bridge looks like (measured from the reference)

The reference is drawn at about zoom 0.88. Measured on it:

- **Character:** a low, plain, weathered concrete road bridge sitting close to the water. It is not an overpass.
- **Deck:**
  - Dark grey asphalt, darker and duller than the banks.
  - One faded yellow centre line, broken in places.
  - No white edge lines.
  - Faint wheel wear.
- **Rails:** two low, solid concrete parapets, each a pale box beam with a lighter top edge.
  - About 3 reference px high, about 4 world units.
  - No tall posts and no lattice.
- **Edge beam:** a narrow grey fascia under the near parapet, about 3 world units deep.
- **Piers:** small, dark and mostly in shadow; only their near faces show between the deck and the water. About 1.5 to 2 cells
  apart.
- **Ends:** pale, cracked concrete approach slabs that run onto the dirt road, with abutments in natural concrete and stone
  into the banks.
- **Light:** from the upper left. The near (lower-left) parapet's face is in shade; its top edge catches the light.

## 2. Camera and projection (all pieces)

| Item | Value |
|---|---|
| Projection | **Orthographic 2:1 isometric (dimetric)**: map turned 45°, camera 30° above the ground. No perspective, no vanishing points |
| Ground axes on screen | Both ground axes are at **26.57°** (rise 1 in 2): world x runs down-right, world y runs down-left |
| One map cell (24 world units) | a diamond 34 × 17 px at zoom 1; **136 × 68 px at delivery scale** |
| One cell edge, delivery scale | 67.9 px across, 33.9 px down |
| One world unit along an axis, delivery scale | 2.828 px across, 1.414 px down |
| Height | **3.464 px up per world unit** at delivery scale (cos 30° × 4) |
| Vertical things | exactly vertical on screen |
| Light | from the **upper left of the screen**: lit faces up and left, shaded faces down and right |
| Delivery scale | **4× zoom 1** (the same as the V9 rocks and V10 resources). The game makes its HD sizes from these |

## 3. World dimensions (fixed by the map; do not change)

Copper Bluffs' bridge runs along world x from (1320, 1284) to (1536, 1284).

| Item | World units | Cells | Delivery px |
|---|---|---|---|
| Deck length, bank to bank | 216 | 9 | 9 cell edges |
| Approach slab at each end | 12 | 0.5 | half a cell edge |
| Whole bridge with slabs | 240 | 10 | about 910 × 455 footprint |
| Width, outside of rail to outside of rail | **81.6** | 3.4 | 230.8 across × 115.4 down |
| Roadway between the parapets | 77.6 | 3.2 | |
| Parapet thickness | 2 | | 5.7 across |
| **Deck surface height** | **0** (the ground plane; vehicles drive at 0) | | |
| **Parapet top** (near and far the same) | **+4** | | **13.9 px** up from the deck edge |
| Edge beam underside | −3 | | 10.4 px below the deck edge |
| Water surface under the bridge | −10 | | 34.6 px below the deck edge |
| Pier feet | −12 | | 41.6 px below the deck edge |
| Pier (each) | 6 along the bridge × 64 across | | about 17 × 8 px plan face; **centred under the deck, inset 8.8 from each side** |
| Pier spacing | **48 (every 2 cells)**, under the middle of each MID-P module | | 3 piers on Copper Bluffs |

The deck surface stays on the ground plane, as now, so vehicles crossing sit on it exactly. The bridge's height comes only from
what is painted below the deck edge (edge beam, piers, abutments): 34.6 px down to the water at delivery scale, about 9 px
at zoom 1. That keeps it low, like the target.

## 4. Modules

A bridge of any length is built from 4 module types, laid edge to edge along the bridge. Copper Bluffs (9 cells):

**START · MID · MID-P · MID · MID-P · MID · MID-P · MID · END**

| Module | Length (world) | What it holds |
|---|---|---|
| **START** | 36 (1.5 cells): 12 approach slab on the bank, then 24 deck | Approach slab, abutment and wing walls into the bank, the parapets' start (squared concrete end blocks), first cell of deck |
| **MID** | 24 (1 cell) | Plain deck span, parapets, edge beam; no pier |
| **MID-P** | 24 (1 cell) | The same, with one pier under its middle (at 12) |
| **END** | 36 (1.5 cells): 24 deck, then 12 approach slab | Mirror of START in shape, but **painted with the same upper-left light** (not flipped) |

- **MID and MID-P must tile in any order:** the asphalt, the centre line, the parapets and the edge beam meet exactly at
  every joint.
  - The centre line runs on the deck's centre (v = 0) and breaks at the same spot in each MID.
  - Wear varies inside a module but stays away from its two joining edges (6 px band at each).
- **Variants:** two MID and two MID-P variants (different wear and cracks, same edges) avoid visible repetition.

## 5. Canvases, origins and anchors (exact)

- **Every layer of a module uses the same canvas size and the same origin**, so the layers stack exactly.
- **The origin** is the point on the deck's centre line, at the module's start edge, at deck-surface height (world u = 0,
  v = 0, z = 0). START's u = 0 is the outer end of its approach slab.
- **The ground-contact anchor** is the same point: the game places it on the bridge's ground position.
- The canvases include an 8 px empty margin on every side.

### X-run (the bridge runs along world x: down-right on screen; Copper Bluffs)

| Module | Canvas | Origin | Deck corners at z = 0: start-far, start-near, end-far, end-near |
|---|---|---|---|
| START, END | **350 × 240** | (124, 80) | (239.4, 22.3), (8.6, 137.7), (341.2, 73.2), (110.4, 188.6) |
| MID, MID-P | **316 × 222** | (124, 80) | (239.4, 22.3), (8.6, 137.7), (307.3, 56.2), (76.5, 171.6) |

In an X-run:
- "Far" is the upper-right long side and "near" the lower-left.
- The start is the upper-left end.

### Y-run (the bridge runs along world y: down-left on screen; other maps)

| Module | Canvas | Origin | Deck corners at z = 0: start-far, start-near, end-far, end-near |
|---|---|---|---|
| START, END | **350 × 240** | (226, 80) | (110.6, 22.3), (341.4, 137.7), (8.8, 73.2), (239.6, 188.6) |
| MID, MID-P | **316 × 222** | (192, 80) | (76.6, 22.3), (307.4, 137.7), (8.7, 56.2), (239.5, 171.6) |

In a Y-run:
- "Far" is the upper-left long side and "near" the lower-right.
- The start is the upper-right end.
- **The Y-run is a separate painting, not a mirror image:** a mirror would put the light on the wrong side.

### Joining

- A module's end edge is the next module's start edge: the next origin is this module's **end centre**.
  - X-run: start/end modules (225.8, 130.9), MID (191.9, 113.9).
  - Y-run: start/end (124.2, 130.9), MID (124.1, 113.9).
  - Measured from the canvas's top left.
- **Overlap:** each module's deck, edge beam and parapets extend **4 px past its end edge** (feathered over the last 2 px).
  The next module covers that strip, because the game draws modules from start to end (nearer over farther, in both runs).
  The start edge is not extended.
- No visible seam, step, colour shift or lighting change is allowed at a joint when two modules are laid at these origins.

## 6. Layers (5 PNGs per module)

| # | Layer | Contents | Drawn |
|---|---|---|---|
| 1 | `supports` | Piers (MID-P), abutments and wing walls (START/END), the edge beam's underside, water foam at pier feet | With the ground, under everything |
| 2 | `shadow` | The deck's shadow on the water and banks only: a soft black shape with alpha (see 8) | With the ground, after 1 |
| 3 | `deck` | Asphalt, centre line, approach slabs, the **far parapet's inner face shadow on the road**, the near edge beam's face | Under vehicles |
| 4 | `rail-far` | The far parapet (and its end blocks on START/END) | Under vehicles |
| 5 | `rail-near` | The near parapet (and its end blocks) | **Over vehicles on the bridge** |

- Nothing may be painted outside the layer it belongs to. Seen through the transparent parts, the layers stacked must look
  like one bridge.
- **Vehicle draw order** (the game does this):
  1. supports
  2. shadow
  3. ground units below the bridge
  4. deck
  5. far rail
  6. vehicles and infantry on the bridge
  7. near rail (drawn module by module, at the depth of the near edge)
  8. everything in front of the bridge
- **Readability:** the near parapet is only 13.9 px high at delivery scale (3.5 px at zoom 1), so a vehicle's hull and turret
  stay visible above it. Keep the parapet's top a light concrete tone, so a vehicle's dark outline reads against it.

## 7. Transparency, padding and format

| Item | Value |
|---|---|
| Format | PNG, 8-bit RGBA, straight (not premultiplied) alpha |
| Background | fully transparent: no checkerboard, white, grass, water or soil |
| Margin | the 8 px margin in the canvases above stays empty, except the 4 px end overlap |
| Edges | anti-aliased against transparency (no matte halo, no dark or white fringe) |
| Smallest detail | 3 px at delivery scale (smaller turns to noise in game) |
| Naming | `bridge-{x|y}-{start|mid1|mid2|midp1|midp2|end}-{supports|shadow|deck|railfar|railnear}.png` |
| Total, intact | 2 runs × 6 modules × 5 layers = **60 PNGs** |
| Also deliver | a text list of each file's canvas size and origin (they must equal the tables above) |

## 8. Shadows

- **No cast shadows inside layers 1, 3, 4 and 5**, except the self-shading that belongs to the form:
  - the far parapet's narrow shadow on the road (in `deck`)
  - the shade under the deck on piers and abutments (in `supports`)
- **`shadow` layer:** the shadow the bridge throws on the water and banks, falling **down and to the right** (light from the
  upper left).
  - Pure black, with the darkness in the alpha: at most 55% alpha, softened over about 6 px.
  - About 10 world units of offset (28 px across, 14 down).
  - The game may scale its alpha per map.
- **No shadows of vehicles, trees or rocks.**

## 9. Texture filtering and caching (how the game will use the pack)

- The pack is converted to WebP strips, about 4–6 MB of PNG in, about 1 MB of WebP out.
- **At battle start,** each bridge's modules are assembled once per layer into one picture per layer at the game's HD scale
  (half the delivery size, smoothed once).
- **The cache:** 5 pictures a bridge, cached for the battle. On Copper Bluffs that is about 3 MB in all.
- **Drawing:** the pictures are uploaded once as textures with mipmaps and drawn with the V11 linear-with-mipmaps sampler.
  This needs no per-frame work and gives clean edges at every zoom (1 to 3.5) and DPR.
- **Decoding:** after assembly the source strips are released. Only the run a map uses is decoded.

## 10. Destroyed and damaged bridges (future maps; a later pack)

Copper Bluffs' bridge cannot be destroyed, so this is **pack B, not needed now**.

- **How it works:** on maps with destructible bridges, a span is a run of bridge cells. Destroyed, its cells become water;
  an Engineer rebuilds it.
- **Pieces, for each run (X and Y), with the same canvases, origins and 5 layers:**
  - `mid-damaged`: the deck cracked and patched, a section of near parapet broken away, scorch marks. It must still join to
    MID and MID-P.
  - `break-start`: a snapped deck edge facing the gap, with exposed rebar and a dropped parapet end. Used at the start side
    of a gap.
  - `break-end`: the same, facing the other way, for the end side of a gap.
  - `pier-stub`: a broken pier standing in the water, layer 1 only.
- **Rubble:** 3 PNGs of concrete chunks with rebar and a little foam, for the water in the gap. They fit any run, 136 × 96
  canvas, origin at the centre of the base.
- **Total, pack B:** 2 runs × 3 modules × 5 layers + 2 pier stubs + 3 rubble = **35 PNGs**.

## 11. Artistic direction

- **Asphalt:**
  - Weathered mid-dark grey, about (78, 78, 74) in light and (58, 58, 56) in shade, never black.
  - Faint wheel ruts, a few sealed cracks and patches.
  - No glossy or wet look.
- **Centre marking:** one restrained, faded ochre line, about (176, 150, 70) at most, 4 px wide at delivery scale, worn
  through in places. No white edge lines, no arrows, no lane text.
- **Parapets:**
  - Low, solid, weathered concrete box beams, light grey-beige about (176, 172, 160) on top, (128, 124, 116) on the shaded face.
  - Square concrete end blocks.
  - Simple expansion joints every 2 cells.
  - No tall posts, lattice, lights or signs.
- **Edge beam:** grey concrete with darker water streaks.
- **Piers:** compact rectangular concrete with a slightly wider foot, darkened by the shade of the deck, with water staining
  and a little moss at the waterline. They should read as dim shapes, not as the bridge's main feature.
- **Abutments and approach slabs:**
  - Natural, weathered concrete and fitted stone into the bank, ochre-grey to suit the copper-ochre banks.
  - Slab joints, cracks and dirt from the road.
  - The slab's outer edge feathers into the dirt road (about 8 px of soft alpha), so it blends into the ground.
- **Overall:**
  - Premium, painterly RA2-style realism, matching the game's terrain: warm olive grass, copper-ochre cliffs, slate-blue water.
  - Matte, low contrast within the bridge.
  - It should read clearly as a road crossing at zoom 1 without catching the eye more than the vehicles on it.
  - **Not** a modern highway overpass: no tall piers, no thick box girders, no lane markings, no signage, no lights.
- **Vehicle readability:** the road surface is darker than any parapet and lighter than the water, so tanks (blue, red, grey)
  and infantry stand out on it.

## 12. Do not

- Do not copy, trace or imitate Westwood or EA artwork (Red Alert 2, Tiberian Sun or any other game). Original work only.
- Do not draw water, grass, sky or vehicles into any layer.
- Do not use perspective, a different camera angle, or mirrored lighting.
- Do not change the canvas sizes or origins.
- No text, logos or watermarks.

## 13. Prompt text for ChatGPT (paste with sections 2–12 and the two pictures)

> Create an original HD bridge asset pack for a 2:1 isometric real-time strategy game, as specified in the attached
> specification. The look must match the bridge in the attached reference crop: a low, weathered concrete road bridge with
> dark worn asphalt, one faded ochre centre line, low solid concrete parapets, compact dim piers and natural concrete
> abutments, lit from the upper left. Use true orthographic 2:1 isometric projection (both ground axes at 26.57°, verticals
> vertical). Deliver the modules START, MID (2 variants), MID-P (2 variants) and END, for both the X-run (bridge running
> down-right) and the Y-run (bridge running down-left, painted separately with the same light). Each module has 5 separate
> transparent PNG layers (supports, shadow, deck, railfar, railnear) on identical canvases with the exact sizes and origins
> in the specification's tables (X-run START/END 350 × 240 origin (124, 80); MID 316 × 222 origin (124, 80); Y-run START/END
> 350 × 240 origin (226, 80); MID 316 × 222 origin (192, 80)). Modules must join seamlessly edge to edge at those origins,
> each extending 4 px past its end edge. One map cell is a 136 × 68 px diamond; the deck is 3.4 cells wide; parapets are
> 13.9 px high; the water is 34.6 px below the deck edge. 8-bit RGBA PNG, straight alpha, no background, no ground, no water,
> no text. Name the files bridge-{x|y}-{start|mid1|mid2|midp1|midp2|end}-{supports|shadow|deck|railfar|railnear}.png and
> list each file's canvas size and origin. Original artwork only: do not copy or imitate any existing game's art.

## 14. What Phase 4 will change in the game (for review, not done)

- **models.js:** a new bridge loader replacing `bridgeSprite`'s stretched picture, for Copper Bluffs only at first.
- **ui.js:** layers 1–2 baked with the ground, 3–4 drawn under units, 5 drawn per module over units on the bridge.
- **The V6 abutment decals:** replaced by the START/END supports layer.
- **Unchanged:** collision, pathfinding, crossing, bridge cells and the layout. Copper Bluffs' approved terrain stays locked.
