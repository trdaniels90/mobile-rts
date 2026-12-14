# Round 4: PC gameplay feedback #1

From Taylor's first play of the Combat Test build: (1) Smart Area Attack spent time arranging units before fighting;
(2) the aftermath looked too clean: bodies gone at once, no wrecks, gibs or lasting blood noticed. Both modes (the
changes are in the shared game code); nothing else touched. Measured headless (`tools/sim/saa-engage.js`) and in the real
renderer (`tools/sim/aftermath-visible.js`), each on the previous candidate (`9572bf84`) and on this one, with the same scenes.

## 1. Smart Area Attack: combat before spacing

**Root cause (reproduced).** A Smart Area Attack order is handed to each unit as an ordinary attack order, and that brought
along four pieces of the Auto Dispatch and crowd behaviour:

1. **Lanes** (`assignLane`): every attacking unit gets a sideways offset of up to 70 px (infantry) or 100 px (vehicles) that its
   path keeps *all the way in to the target*: units walked out to the side before closing.
2. **Wave pace** (`paceMul`): each unit walked at 88-100% of its speed so a wave strings out.
3. **The fan** (`approachSpot`): each attacker walks round the target to its own place on an arc up to 112 degrees either side.
4. **Infantry sliding** (`slideOut`): infantry already in range with a friend near them walked to their fan place for up to
   4 s *before firing*. In scene 1, every rifleman in reach walked 0.74 cells before its first shot.

And a fifth, about target choice: a unit whose assigned target was out of reach walked past other designated enemies that were
already in its reach.

**Fix (Smart Area Attack orders only, `order.area`; Auto Dispatch, attack-move and the computer untouched):** no lane and
full speed; only 30% of the fan while the unit is getting nearer, widening to the full fan only after 1.5 s without progress
(blocked behind friends that are already firing); no sliding before the first shot (the crowd rules still part units that stand
too close); and every quarter second a unit out of reach of its target takes over a designated enemy already in its reach (one
it hurts at half its best or better, outside any dead zone, with a clear shot). No weapon, range, damage, reload, speed or
accuracy value changed. No unit in the game fires on the move (none did before): I did not add it, since that would be a
balance change for Taylor to decide.

**Measurements** (same starts, same seed, previous → new):

| Scene | First shot (s) | Half the army firing (s) | Extra walking before first shot (cells) | Never fired in the window | New target to next shot, avg / worst (s) | Order cost (ms) |
|---|---|---|---|---|---|---|
| 1 infantry already in reach | 0.13 → **0.13** | 0.37 → **0.3** | 0.74 → **0.15** | 0 → 0 | – / – → **– / –** | 1.65 → 1.58 |
| 2 tanks already in reach | 0.17 → **0.17** | 0.3 → **0.3** | 0.04 → **0.04** | 0 → 0 | – / – → **– / –** | 0.37 → 0.32 |
| 3 mixed army approaching | 5.9 → **4.13** | 9.67 → **7.47** | 2.18 → **0.22** | 0 → 1 | – / – → **– / –** | 1.12 → 0.79 |
| 4 light vehicles (turrets) | 1.4 → **1.3** | 2.07 → **1.7** | 2.82 → **1.34** | 0 → 0 | – / – → **– / –** | 0.62 → 0.35 |
| 5 fixed guns (stationary fire) | 4.43 → **3.2** | 5.3 → **3.47** | 1.78 → **0.09** | 0 → 0 | – / – → **– / –** | 0.36 → 0.36 |
| 6 artillery and launchers | 5.37 → **4.77** | 7.13 → **6** | 0.73 → **0.05** | 0 → 0 | – / – → **– / –** | 0.35 → 0.34 |
| 7 crowded bridge (Copper Bluffs) | 5.33 → **4.67** | 11.03 → **8.77** | 1.62 → **0.37** | 2 → 0 | – / – → **– / –** | 0.58 → 0.52 |
| 8 retargeting after kills | 3.2 → **1.33** | 4.2 → **2.73** | 2.04 → **1.06** | 0 → 0 | 2.03 / 4.07 → **1.27 / 2.77** | 0.46 → 0.41 |
| 9 many on one target | 0.47 → **0.47** | 1.87 → **1.23** | 0.89 → **0.26** | 12 → 12 | – / – → **– / –** | 0.41 → 0.35 |
| 10 friends in the way | 4.43 → **2.13** | 9.63 → **3.73** | 3.88 → **0.67** | 1 → 1 | – / – → **– / –** | 0.54 → 0.52 |
| 11 large order (60 on 30) | 5.17 → **4.83** | 11.63 → **9.07** | 3.04 → **0.54** | 5 → 4 | – / – → **– / –** | 2.56 → 2.46 |

Scene 12, an ordinary Auto Dispatch wave: identical run (fingerprint 852255659 before and after, 14 lanes dealt).

- Scene 9: 12 riflemen were given a heavy tank alone and never fire. That is Smart Area Attack's existing rule (riflemen barely
  scratch a heavy tank, so they hold rather than walk in), unchanged.
- Scenes 3 and 11: 1 and 4 units still had not fired by the end of the window, rear-rank rocket soldiers and tanks waiting
  behind friends already firing (5 before in scene 11).
- Crowding: no overlapping units at the end of any scene, before or after. Bridge scene: everyone fires (2 never did before).
- Order cost unchanged (0.3-2.5 ms). saa-perf: upkeep pass 3.0 ms on average with four engagements of 40 on 20 (3.4 in Round 3).

## 2. Battlefield aftermath

**Root cause (reproduced in the browser, Standard, normal zoom).** Nothing was missing or unwired: every death reached the
aftermath, every vehicle has its wreck picture (fallback used 0 times), nothing was hidden. What Taylor saw came from:

- **Bodies:** 85% of dead soldiers fade 1.4 s after their death animation (15% kept), and the crowding rule cut that further:
  2 of 33 dead left a body in the probe battle. So bodies seemed to vanish at once.
- **Wrecks:** they spawned and drew, but the crowding rule halved the chance with every wreck already nearby (a third of the
  dead tanks in a tank fight), the patch cap of 3 retired some, and the burnt hull is near black: on dark ground it read as one
  more scorch mark.
- **Gibs:** drawn as 1-2 pixel specks: invisible at play zoom. **Blood:** a few dark pixels.

**Fixes:** gentler crowding (`p / (1 + here/cap)`, was `1 + 2 here/cap`); higher chances and longer lives (table below); a
non-kept body fades over 4 s (was 1.4); blood drawn 1.6 times larger with a brighter middle; gibs redrawn as a blood splash with
torn pieces of uniform and now and then the helmet; wreck hulls brightened in proportion (their own light and dark stay apart,
so shape and turret show; the shadow stays black). Scorch marks and craters unchanged.

| Kind | Round 3 (chance, life) | Now at Standard | Map cap / per patch, Round 3 → now |
|---|---|---|---|
| Body | 15%, 30-60 s | **35%, 60-120 s** | 40/5 → 60/7 |
| Blood | 70%, 2-4 min | **85%, 2.5-5 min** | 160/12 → 220/16 |
| Gibs (blast deaths) | 35%, 1-2 min | **50%, 1.5-3 min** | 60/6 → 90/8 |
| Weapon or helmet | 15%, 1-2 min | **25%, 1.5-3 min** | 50/6 → 70/8 |
| Light vehicle wreck | 20%, 2-4 min | **35%, 3-5 min** | |
| Medium vehicle wreck | 30%, 3-5 min | **50%, 4-6 min** | wrecks 36/3 → 48/6 |
| Heavy vehicle wreck | 45%, 3-5 min | **65%, 4-7 min** | |
| Burning wreck (of those kept) | 30%, 15-30 s | **40%, 20-40 s** | |
| Vehicle scorch | 80%, 3-5 min | 80%, 3-5 min (unchanged) | |
| Metal debris | 60%, 1-2.5 min | 60%, **1.5-3 min** | |

Low and High scale these as before (Low: half the chance, 0.6 of the life, 0.35 of the caps; High: 1.4, 1.5, 2). The list's
hard limit rose from 2,400 to 2,800 items (the High caps plus those fading come to 2,576).

**Measurements** (real battles in the browser, Copper Bluffs, Standard, previous → new; each battle is fought anew, so the
casualties differ a little):

| Scene | Dead (infantry / vehicles), before → after | Wrecks | Bodies | Blood | Gibs | Weapons and helmets | Vehicle scorch | Metal debris |
|---|---|---|---|---|---|---|---|---|
| 1-infantry-firefight | 21/0 → 20/0 | 0 → **0** | 5 → **9** | 13 → **16** | 0 → **0** | 4 → **4** | 0 → **0** | 0 → **0** |
| 2-infantry-under-artillery | 24/0 → 24/0 | 0 → **0** | 4 → **7** | 13 → **15** | 7 → **9** | 2 → **3** | 0 → **0** | 0 → **0** |
| 3-tank-battle | 0/17 → 0/18 | 4 → **9** | 0 → **3** | 5 → **7** | 0 → **3** | 1 → **2** | 9 → **13** | 24 → **26** |
| 4-mixed-battle | 28/8 → 26/12 | 4 → **5** | 0 → **4** | 17 → **20** | 3 → **7** | 2 → **10** | 7 → **6** | 10 → **19** |
| 6-bridge-battle | 15/7 → 11/7 | 1 → **2** | 1 → **0** | 2 → **0** | 0 → **0** | 1 → **0** | 7 → **4** | 11 → **13** |
| 5-major-engagement | 36/15 → 37/16 | 2 → **10** | 6 → **16** | 26 → **33** | 8 → **8** | 3 → **10** | 8 → **11** | 19 → **26** |

| Major engagement, after the fighting | Wrecks | Bodies | Blood | Gibs | Weapons | Debris | Weapon scorch | Small craters |
|---|---|---|---|---|---|---|---|---|
| now | 10 | 16 | 33 | 8 | 10 | 26 | 59 | 43 |
| 30s | 10 | 16 | 33 | 8 | 10 | 26 | 59 | 43 |
| 2min | 10 | 0 | 33 | 2 | 1 | 11 | 17 | 0 |
| 5min | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Render cost right after the major engagement (software rendering, only a comparison): before {"frameMs": 125.4, "p95": 183, "drawCalls": 19, "items": 158}, after {"frameMs": 105.6, "p95": 150, "drawCalls": 16, "items": 217}

Spawn counters, major engagement (new build):

Deaths seen: {"inf": 45, "blast": 25, "burnt": 2, "light": 0, "medium": 5, "heavy": 11} ; burning wrecks: 4 ; wreck art fallback: 0

| Kind | Tries | Kept | Turned down by chance | By ground | Retired by a cap | Ended by age | Active / peak |
|---|---|---|---|---|---|---|---|
| pit | 249 | 134 | 115 | 0 | 91 | 0 | 43 / 43 |
| scar | 203 | 124 | 79 | 0 | 65 | 0 | 59 / 59 |
| scorch | 18 | 14 | 4 | 0 | 3 | 0 | 11 / 11 |
| wreck | 16 | 11 | 5 | 0 | 1 | 0 | 10 / 10 |
| debris | 86 | 38 | 48 | 0 | 12 | 0 | 26 / 26 |
| turret | 4 | 1 | 3 | 0 | 0 | 0 | 1 / 1 |
| blood | 43 | 33 | 10 | 0 | 0 | 0 | 33 / 33 |
| gib | 25 | 8 | 17 | 0 | 0 | 0 | 8 / 8 |
| gear | 35 | 10 | 25 | 0 | 0 | 0 | 10 / 10 |
| body | 45 | 16 | 29 | 0 | 0 | 0 | 16 / 16 |

The private app's diagnostics export now has these counters too (`pc.aftermath`: deaths seen by kind, and per kind tries, kept,
turned down by chance, by ground, retired by a cap, ended by age, active, peak, average life), so a real match shows why
something was or was not kept.

## Pictures and a clip

`shots/` (2732 x 1536, the game's own zoom for a 1366 x 768 window, Standard): `before/` and `after/` for each scene, and the
major engagement at once, 30 s, 2 min and 5 min later. `smart-area-attack-aftermath.mp4`: a mixed army given one Smart Area
Attack order (3 times real speed), and what the fight leaves. Software-rendered: right to look at, says nothing about speed.

## Safety and regressions

- Cosmetic isolation (`cosmetic-isolation.js`): 9 scenarios x 75 checkpoints identical at Off, Low, Standard, High and cycling. PASS.
- `aftermath-round3`, `aftermath-budget` (every cap held at every level, the game's generator never drawn): PASS.
- `smart-attack`, `saa-timing`, `saa-perf`, `manual-priority`, `stances`, `contextual-control`, `stop-command`, `roles-rally`,
  `leash-crash`, `future-units`: PASS.
- An Auto Dispatch wave runs exactly as before (scene 12).
- Render cost after the major engagement, software-rendered (comparison only): before 125 ms a frame, 19 draw calls, 158 items;
  after 106 ms, 16 draw calls, 217 items. No hardware measurement: Taylor's diagnostics export will give one.

Not done: firing on the move (no unit has it; a balance decision); separate wreck pictures per damage state.
