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

Hosted with the game (`fonts/`, the PC HUD's round 4 lettering), SIL Open Font License 1.1 (`fonts/OFL-Barlow.txt`):

| Font | Designer |
|---|---|
| [Barlow Condensed](https://github.com/jpt/barlow) (500, 600, 700) | Jeremy Tribby |
| [Barlow Semi Condensed](https://github.com/jpt/barlow) (500, 600) | Jeremy Tribby |

## PC HUD artwork (round 4)

The HUD's materials, frames, lamps and the three faction insignia (`hud/soviets/`, `hud/allies/`, `hud/rebels/`) are original, drawn in code by `tools/bake-hud.js`.
Studio portraits rendered by `tools/portrait-studio/` (proposal) come from Red Horizon's own original Blender models.
The temporary portraits in `portraits/` (marked `concept-crop` in its manifest) are cut from the owner's own concept images
for Red Horizon.

## Maps

"Copper Bay" is an original layout by JGFortanelli with OpenAI Codex, based on an AI-generated
concept image supplied by JGFortanelli. It uses Red Horizon’s existing Copper Bluffs terrain art.
The reference image is not included in the game.

The guardrail bridges on Twin Lakes, Rivergate City and Berlin reuse the owner's V11 bridge sheets; their guardrails, end
slabs and approaches are drawn in code (`src/tpack.js`, contributed by JGFortanelli with OpenAI Codex and Claude), following the
owner's concept picture. The concept picture is not included in the game.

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

The Naval Yard, Submarine Pen, Transports, Gunboat, Destroyer, Submarine and Missile Battleship are original voxel models written in code
(`src/models.js`: `navyard`, `subpen`, `shipModel`, `shipTurret`), drawn for this game in the style of its other units.
No outside art or reference pictures were used. Their numbers follow OpenRA's Red Alert rules (GPL), as for the other
units. The torpedo and depth-charge sounds are synthesized in `src/audio.js`.

The Missile Battleship's voxel model and Portrait Studio model were made with OpenAI Codex for this game. Its ship and missile figures
come from OpenRA's Red Alert rules (CA, MSUB and SubMissile, including the Versus values).

The Allied Aircraft Carrier and Carrier Jet use original voxel models and a portrait designed in code with OpenAI Codex
for this game (`src/models.js` and `tools/portrait-studio/models/cvship_hd.py`). The balance reference is the carrier
and its aircraft in [OpenRA's RA2 mod](https://github.com/OpenRA/ra2) (rules and weapons), with a custom carrier cost.
