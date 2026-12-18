# Infantry portraits: the brief (19 entries, delivered)

**Phase 2.4 (owner):** all 19 owner-approved illustrated portraits (Red_Horizon_Infantry_19_R4) are imported through
`tools/portraits.js`. The untouched originals are kept byte for byte in `art/portraits/infantry/` (1586 x 992 PNG); the HUD uses
640 x 400 WebP cut from them (no repainting or tinting; only `allies/hmg` is cropped, 1.25x, so the two faces clear the price tag).
Each manifest entry has a `focus` (the lead face) that narrower HUD boxes centre on. The Scout Marksman (row 5) is off the
roster (being removed): no portrait is made for it.

Taylor, Phase 2.1: all 20 infantry portraits are original illustrated military portraits developed with ChatGPT. Nothing is
rendered or cropped for these entries; until a portrait arrives the HUD shows the game's own picture.

## Common requirements (every entry)

| | |
|---|---|
| Deliver | 1600 × 1000 px PNG, sRGB, opaque, named `<faction>-<id>.png` (the table below) |
| Runtime | `node tools/portraits.js <repo> add <faction>-<id>.png <faction>/<id>` makes `portraits/<faction>/<id>.webp` (640 × 400) |
| Framing | head and shoulders (to mid-chest), three-quarter view turned to the left, looking slightly off camera; eyes at about 40% of the height (y ≈ 400); top of the helmet or cap at least 140 px below the top edge; the whole figure, and any weapon that identifies the role, inside the centred 1150 × 760 box (the HUD crops to about 2:1, 1.6:1 and 1.15:1) |
| Style | painted realism, a serious professional expression, natural skin, worn and practical kit; no caricature, no heroic pose, no gore |
| Light | key light from the upper left, a cool rim light from the right, soft shadow |
| Backdrop | plain dark studio backdrop with a soft vignette, no scenery: Soviets warm charcoal (#2a2522 centre to #0d0b0a), Allies dark slate navy (#1e2836 to #0a0e14), Rebels dusty olive brown (#3a3526 to #12110c) |
| Period | 1989 equipment only: no modern optics, no plate carriers, no multicam, no digital camouflage |
| Not allowed | text, numbers, real unit insignia, real national flags, logos, frames, any likeness of a real person, anything from Command & Conquer / Red Alert or another game |
| Faction mark | Allies: a small slate-blue shoulder patch or helmet band. Soviets: a small red star on the helmet or cap, red collar tabs. Rebels: a teal scarf or armband. Nothing else identifies the faction. |

## Faction kit references

- **Allies (a fictional Western alliance, 1989):** PASGT-style kevlar helmet with a cloth cover, woodland-pattern field
  uniform, ALICE-style webbing (olive drab nylon, ammunition pouches, canteen), M16A2-style rifle, scrim scarf.
- **Soviets (1989):** SSh-68-style steel helmet or a field cap, khaki *afghanka*-style field uniform, chest rig for rifle
  magazines, AK-74-style rifle with a plum or tan furniture, *telnyashka* striped undershirt at the collar for a few roles.
- **Rebels (an original insurgent faction):** mixed and captured kit: field caps, bush hats, shemagh-style scarves, old
  helmets of either side, civilian jackets over uniform trousers, mismatched webbing, older rifles, a teal cloth somewhere.

## The 20 entries

| # | Faction | ID | Name | Role and kit that must read in the portrait | File |
|---|---|---|---|---|---|
| 1 | Allies | `rifle` | Rifle Infantry | standard rifleman: helmet, webbing, rifle held across the chest | `allies-rifle.png` |
| 2 | Allies | `rocket` | Rocket Soldier | a tube anti-tank launcher over the right shoulder, its end in frame | `allies-rocket.png` |
| 3 | Allies | `engineer` | Engineer | no rifle; a tool satchel, wire cutters or a demolition bag, ear defenders round the neck, rolled sleeves | `allies-engineer.png` |
| 4 | Allies | `hmg` | MG Team | a two-soldier team: the gunner in front with a belt-fed machine gun and an ammunition belt over the shoulder; the loader half-seen behind | `allies-hmg.png` |
| ~~5~~ | Allies | `marksman` | ~~Scout Marksman~~ (removed, Phase 2.4) | a light scout: boonie hat instead of the helmet, face paint, a scoped rifle, binoculars on the chest | `allies-marksman.png` |
| 6 | Allies | `sniper` | Sniper | a ghillie hood of burlap strips, face paint, a long bolt-action rifle with a large scope | `allies-sniper.png` |
| 7 | Allies | `spec` | Specialist | an elite operator: a dark wool cap or bump helmet, headset, smoke grenades and demolition charges on the webbing, a compact automatic rifle | `allies-spec.png` |
| 8 | Soviets | `rifle` | Rifle Infantry | standard rifleman: steel helmet, chest rig, rifle | `soviets-rifle.png` |
| 9 | Soviets | `rocket` | Rocket Soldier | an RPG-style launcher with its warhead over the shoulder, a rocket bag on the back | `soviets-rocket.png` |
| 10 | Soviets | `engineer` | Engineer | no rifle; a field cap, a tool roll and mine-probe or a demolition bag, padded jacket | `soviets-engineer.png` |
| 11 | Soviets | `hmg` | MG Team | gunner with a belt-fed machine gun and belt, loader half-seen behind | `soviets-hmg.png` |
| 12 | Soviets | `flamer` | Flamethrower | a heavy fire-resistant hood or gas mask pushed up, the tank harness straps on both shoulders, the hose and projector in frame | `soviets-flamer.png` |
| 13 | Soviets | `grenadier` | Grenadier | a grenade bag across the chest, a hand grenade in the raised hand, helmet | `soviets-grenadier.png` |
| 14 | Soviets | `sigop` | Signals Operator | unarmed in frame: a headset with a boom microphone, a man-pack radio on the back with a tall whip antenna, a handset at the shoulder | `soviets-sigop.png` |
| 15 | Soviets | `spec` | Specialist | an elite soldier: a dark beret or balaclava rolled up, *telnyashka* at the collar, demolition charges, a compact rifle | `soviets-spec.png` |
| 16 | Rebels | `militia` | Militia | a young irregular: a cap or headscarf, a civilian jacket over a uniform shirt, an old rifle, a teal armband | `rebels-militia.png` |
| 17 | Rebels | `rcrew` | Rocket Crew | a captured tube launcher over the shoulder, a spare rocket strapped on the back, scarf over the lower face pulled down | `rebels-rcrew.png` |
| 18 | Rebels | `engineer` | Engineer | a welder's goggles on the forehead, a canvas tool apron, wire coils and a pry bar, no rifle | `rebels-engineer.png` |
| 19 | Rebels | `salvager` | Salvager | a scavenger mechanic: a bush hat, heavy gloves, a cutting torch or pry bar over the shoulder, a salvaged part in hand, a pistol-grip carbine slung | `rebels-salvager.png` |
| 20 | Rebels | `mob` | Rebel Uprising | a crowd, shown by its leader: a shouting or determined figure with a lit bottle (molotov) raised, a rifle slung; two or three more figures blurred behind in the haze | `rebels-mob.png` |

The game's own models of these units are on the contact sheets (`tools/portrait-audit.js`); a portrait may add detail
but must keep the role readable from the same kit (the launcher, the tank, the radio).
