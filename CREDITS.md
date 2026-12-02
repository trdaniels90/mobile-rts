# Credits

Red Horizon's code, art, music compositions and interface sounds are original. The recorded
sound effects, instrument samples, voices and fonts below come from freely licensed sources.
Sounds are trimmed, pitched, mixed, filtered and level-matched for the game by
`scripts/make_sfx.py`, `scripts/make_music.py` and `scripts/make_voices.py`.

## Sound effects (OpenGameArt.org unless noted)

| Used for | Sound | Author | Licence |
|---|---|---|---|
| Machine guns | [Gunshots!](https://opengameart.org/content/gunshots-0) | dklon | [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Rocket and missile launches | [Rocket Launch Pack](https://opengameart.org/content/rocket-launch-pack) | dklon | [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Missile hits, vehicle explosions | [2 High Quality Explosions](https://opengameart.org/content/2-high-quality-explosions) | qubodup | [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Vehicle and building explosions | [Big Explosion](https://opengameart.org/content/big-explosion) | Lamoot | [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Infantry deaths | [11 male human pain/death sounds](https://opengameart.org/content/11-male-human-paindeath-sounds) | Michel Baradari | [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Tesla Coil | [Tesla coil powered death ray sound](https://opengameart.org/content/tesla-coil-powered-death-ray-sound) | Varkalandar | [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Allied rifles | [M16 Assault Rifle](https://soundbible.com/1376-M16-Assault-Rifle.html) (SoundBible) | snottyboi | [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Soviet rifles | [Gunshot Sounds](https://opengameart.org/content/gunshot-sounds) (SKS) | Vincent Sevedge (Tabasco) | [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Tank guns, shell hits, AA guns | [25 CC0 bang / firework SFX](https://opengameart.org/content/25-cc0-bang-firework-sfx) | rubberduck | CC0 |
| Shell hits, construction clanks, collapsing buildings | [100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx) | rubberduck | CC0 |
| Tank guns, turret, hits, building explosions | [Cannon fire](https://opengameart.org/content/cannon-fire), [Cannon hit](https://opengameart.org/content/cannon-hit), [Battle at sea](https://opengameart.org/content/battle-at-sea) | thimras | CC0 |
| Flame Tower | [Catching fire](https://opengameart.org/content/catching-fire) | themightyglider | CC0 |
| Flame Tower | [Fire Crackling](https://opengameart.org/content/fire-crackling) | Antum Deluge | CC0 |

## Recorded track

The game has no soundtrack since 2026-11-25: the owner's recorded tracks (Industry, War, Smash, Rain, Airstrike, Roll) were removed.

## Music instruments

The sequenced soundtrack pieces were original (all removed for now, the instruments stay in the code for a new soundtrack). They were played on these recorded instruments,
cut into single notes, power chords, brass stabs, string chords and drum hits:

| Used for | Sample library | Author | Licence |
|---|---|---|---|
| Drums: kick, snare, hi-hats, crash, china, toms, marching boots | [MuldjordKit](https://github.com/freepats/muldjordkit) (FreePats version) | Lars Muldjord; FreePats edition by Roberto (zenvoid.org) | [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Rhythm guitars | [Electric Guitar FSBS dist1](https://github.com/freepats/electric-guitar-FSBS-dist1) | FreePats (Roberto, zenvoid.org) | CC0 |
| Bass | [Picked Bass YR](https://github.com/freepats/electric-bass-YR) | Andrea Biasior; edited for FreePats by Roberto (zenvoid.org) | CC0 |
| Brass lead, brass stabs, string pads | [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE): trumpet, French horn, tenor trombone, cello and viola sections | Versilian Studios (Samuel Gossner) | CC0 |
| Anvil, brake drum, timpani | [Versilian Community Sample Library](https://github.com/sgossner/VCSL) | Versilian Studios (Samuel Gossner) | CC0 |

Changes to the MuldjordKit samples: single hits were chosen, trimmed, mixed to mono and
re-encoded; the marching boots mix a soft kick with a dampened snare.

## Voices

EVA announcements, unit replies and the soundtrack's gang shouts are generated with
[Kokoro](https://github.com/thewh1teagle/kokoro-onnx) (Apache-2.0).

## Fonts

Loaded from Google Fonts under the [SIL Open Font License 1.1](https://openfontlicense.org/):

| Font | Designer |
|---|---|
| [Black Ops One](https://fonts.google.com/specimen/Black+Ops+One) | James Grieshaber, Eben Sorkin |
| [VT323](https://fonts.google.com/specimen/VT323) | Peter Hull |
| [Archivo Narrow](https://fonts.google.com/specimen/Archivo+Narrow) | Omnibus-Type |

## Maps

The layout of "Three Crossings" is traced from a pixel map design supplied by the owner
(`maps/designs/river.png`) with `tools/map-from-image.py`.

The layout of "Lakeside" is traced from a map design drawn by C. Gibke
(http://ourworld.compuserve.com/homepages/CGibke/), `maps/designs/lakes.png`, with `tools/map-from-image.py`.
The two middle start positions were removed and the bridges are concrete.

The layout of "Twin Lakes" is traced the same way from a pixel map design by JGFortanelli
(`maps/designs/twinlakes.png`, redrawn one colour per cell from their picture; the bridges were narrowed
and are concrete).

"Twin Isles" is an original layout made in code (`tools/make-isles-map.py`) for a contributor (JGFortanelli).

## Engineer

The Engineer's look (helmet, olive tactical vest with pouches, knee pads) follows a reference figure supplied by
JGFortanelli, an AI-generated 3D model made with Rodin Gen-1 (prompt: "Military tactical soldier figure"). The voxel
model in `src/models.js` is original; the reference itself is not in the game. Its cost, health, speed and sight are
Red Alert's published unit statistics.

## App icon

The app icon (`icons/`) is AI-generated artwork made with ChatGPT for this project: a Soviet
twin-barrel tank in a forest.

## Unit designs

The new Ore Truck, Rifle Infantry and Allied Light Tank looks are hand-built voxel models (`src/models.js`) that take
their general design from 3D reference models generated with Tripo Studio. No Tripo geometry,
textures or video frames are used in the game.

The Allied Ore Refinery is a hand-built voxel model that takes its general layout (tall stacks, a round process
tank, a low processing hall) from an industrial-complex reference generated with Rodin Gen-1 (Hyper3D). No Rodin
geometry, textures or video frames are used in the game.

The Soviet Flame Tower is a hand-built voxel model (`tools/blender/ftur.py`) that takes its general design
from an AI-generated reference picture supplied by a contributor. The picture itself is not used in the game.

## Ships and naval structures (contributor's change by JGFortanelli)

The Naval Yard, Submarine Pen, Transports, Gunboat, Destroyer and Submarine are original voxel models written in code
(`src/models.js`: `navyard`, `subpen`, `shipModel`, `shipTurret`), drawn for this game in the style of its other units.
No outside art or reference pictures were used. Their numbers follow OpenRA's Red Alert rules (GPL), as for the other
units. The torpedo and depth-charge sounds are synthesized in `src/audio.js`.

The Red Alert 2 style vehicle shading (`src/vxl.js`) is original code: its light, set of normals and colour steps were
made for this game, not taken from any game's files. The VXL/HVA reader and writer (`tools/voxel-formats.js`) follow
the community's public descriptions of the file layout (ModEnc, OpenRA's `VxlReader` and `HvaReader`); no Westwood or
EA models, palettes or normal tables are included.
## Ground textures

`textures/ground-detail.webp` (the fine grain on the ground in the WebGL renderer) is made from four CC0 photo
textures from Poly Haven (https://polyhaven.com, public domain): Rocky Terrain 02 (grass), Brown Mud Dry (earth),
Coast Sand 01 (sand) and Snow 02 (snow). They were shrunk, filtered to their fine detail and recoloured to grey.

The Allied Construction Yard is a hand-built voxel model (`src/lookstructs.js` `cy_allies`). Its layout follows a reference
picture the owner made with ChatGPT: a fenced concrete compound with an arched hangar bearing a star roundel, a control
tower with a glass cab, fuel tanks and a slewing crane. The picture itself is not used in the game.
The pilot painted Construction Yard (`pics/cy_allies.webp`) and the painted grass (`textures/grass-pic.webp`) are cut
directly from that same picture of the owner's (ChatGPT, 2026-11-28): the yard cut out and warped onto the game's view,
and a patch of its grass made into a seamless tile.
The ground textures `textures/grass-pic.webp`, `textures/dirt-pic.webp` and `textures/rocky-pic.webp` are cut from a sheet of
three textures the owner made with ChatGPT (2026-11-29). They replace the earlier grass cut from the Construction Yard
picture and a Poly Haven photo used for the dirt.
The painted trees (`pics/trees.webp`) are cut from a tree sheet the owner made with ChatGPT (2026-11-28).
The painted rock piles (`pics/rocks.webp`) are cut from a rock sheet the owner made with ChatGPT (2026-11-28).
The cliff faces (`src/cliffpic.js`) are painted with the rock band cut from a cliff picture the owner made with ChatGPT
(2026-11-29).
From the owner's ChatGPT pictures (2026-11-29) also: the bridge (`pics/bridge.webp`), the ore and gem fields
(`pics/ore.webp`, `pics/gems.webp`, cut into cells by `tools/pics/cut-field.py`), and the ground textures
`textures/grass-pic.webp` (replaced), `drygrass-pic`, `grassrock-pic`, `dirt-pic` (replaced), `sand-pic` and `water-pic`.
The painted civilian buildings (`pics/civilian.webp`) are cut from two sheets the owner made with ChatGPT (2026-11-29). One
picture on the first sheet showed a real restaurant chain's logo and was left out.
The map Copper Bluffs is traced (`tools/map-from-picture.py`) from a map picture the owner made with ChatGPT
(2026-11-29, `maps/designs/bluffs.png`); the picture itself is not drawn in the game.
The Allied Barracks and War Factory (`pics/barracks_allies.webp`, `pics/factory_allies.webp`) are the owner's own pictures
(ChatGPT, 2026-11-29), cut from their backgrounds; the factory's painted smoke was removed.
The owner's second set of ChatGPT pictures (2026-11-29, kept in `maps/designs/sheets/`): the grass and water tiles
(`textures/grass-pic.webp`, `textures/water-pic.webp`, replacing the earlier ones), the tree and rock sheet (`pics/trees.webp`,
`pics/rocks.webp`, replacing the earlier ones) and the cliff sheet, whose long wall's face is the cliff texture in
`src/cliffpic.js`. Their track tile and shore sheet are kept there, not used yet.
The ground textures (`textures/`), trees and rocks (`pics/trees.webp`, `pics/rocks.webp`) and the cliff face (`tpack/cliff.js`) are
from a prototype terrain asset pack the owner had made externally for this game (2026-11-29), cleaned up by `tools/tpack/build.py`.
Terrain pack V2 (2026-11-29, the same source): reprocessed ground textures and cliff face, sharpened trees and rocks, and
the gem field `pics/gems-pack2.webp` (cut by `tools/tpack/fields.py`).
The V7 vegetation pieces (`pics/veg-v7.webp`, `tpack/veg-v7.json`; trees, saplings, bushes and grass tufts on Copper Bluffs)
are from the Red Horizon V7 Vegetation Pack the owner had made externally for this game (ChatGPT, 2026-11-30; kept in
`maps/designs/sheets/veg-v7/`), cleaned up by `tools/tpack/v7_art.py` (turf and halos removed, shadows made again).
The V8 ground tiles (`textures/v8/grass.webp`, `road.webp`, `worn.webp`; Copper Bluffs) are from the V8 Ground Asset Pack the
owner had made externally for this game (ChatGPT, 2026-11-30; kept in `maps/designs/sheets/ground-v8/`), their wrap seams
repaired by `tools/tpack/v8_art.py`.
The V9 rocks (`pics/rocks-v9.webp`, `tpack/rocks-v9.json`; Copper Bluffs) are from the Red Horizon V9 Rock Asset Pack the owner
had made externally for this game (ChatGPT, 2026-11-30; kept in `maps/designs/sheets/rocks-v9/`), cleaned up by
`tools/tpack/v9_art.py` (detached shards and thin fringes removed, highlights eased).
The V9 final replacement rocks (`pics/rocks-v9f.webp`, `tpack/rocks-v9f.json`; Copper Bluffs) are from the Red Horizon V9 Final
Rock Pack the owner had made externally for this game (ChatGPT, 2026-12-01; kept in `maps/designs/sheets/rocks-v9-final/`),
lightly repaired by `tools/tpack/v9f_art.py`.
The V10 gold nuggets and gems (`pics/res-v10.webp`, `tpack/res-v10.json`; Copper Bluffs) are from the Red Horizon V10 Resource
Asset Pack the owner had made externally for this game (2026-12-01; original procedural mesh renders, kept in
`maps/designs/sheets/res-v10/`), packed by `tools/tpack/v10_art.py`.
The V11 modular HD bridge (`pics/bridge-v11-x.webp`, `pics/bridge-v11-y.webp`, `tpack/bridge-v11.json`; Copper Bluffs) is from
the Red Horizon V11 HD Bridge Pack the owner had made externally for this game (ChatGPT, 2026-12-01; original orthographic geometry with
procedural weathering, kept in `maps/designs/sheets/bridge-v11/`), packed by `tools/pics/pack-bridge-v11.py`.
Its revision 2 (`pics/bridge-v11r2-x.webp`, `pics/bridge-v11r2-y.webp`, `tpack/bridge-v11r2.json`) is from the owner's Red Horizon V11 HD
Bridge Pack Rev2 (ChatGPT, 2026-12-01; kept in `maps/designs/sheets/bridge-v11-rev2/`), packed the same way.
Its revision 3 (`pics/bridge-v11r3-x.webp`, `pics/bridge-v11r3-y.webp`, `tpack/bridge-v11r3.json`) is from the owner's Red Horizon V11
Bridge Revision 3 pack (ChatGPT, 2026-12-01; procedural, generated by its `generate_bridge.py`; kept in
`maps/designs/sheets/bridge-v11-rev3/`), packed the same way.
Its revision 4 (`pics/bridge-v11r4-x.webp`, `pics/bridge-v11r4-y.webp`, `tpack/bridge-v11r4.json`; Copper Bluffs), the approved
Gate 2C bridge, is original work for this game: a 3D model built and rendered in Blender by `tools/blender/bridge-v11r4.py` (procedural
geometry and materials, no outside textures or models) from the owner's approved revision 4 concept; renders kept in
`maps/designs/sheets/bridge-v11-rev4c-blender/`.
