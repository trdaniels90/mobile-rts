'use strict';
// Game data: map size, factions, units, structures and damage tables.

const CELL = 24;            // world pixels per map cell
// The map is MAP x MAP cells. Each map sets its own size (`size` in MAPS, 144 when not given) with
// setMapSize (world.js) when a battle starts; these are the default. The ground is painted in tiles
// (art.js makeGround), so the size is not limited by what a phone can hold in one picture.
let MAP = 144;
let WORLD = MAP * CELL;
let NCELLS = MAP * MAP;
const ORE_MAX = 250;        // credits a single ore cell grows back to, at most
const ORE_START = 1.5;      // fields start this much richer than they ever grow back

const FACTIONS = {
  allies: {
    name: 'Allies',
    pal: { main: '#5b7fb0', light: '#97b4da', dark: '#36547c', deep: '#1d2f48' },
    alt: { main: '#4f9a5a', light: '#8fd09a', dark: '#2f6a3a', deep: '#173a20' },   // a teammate of the same faction: green
    alt2: { main: '#2f9e9a', light: '#72d2cc', dark: '#1d6b68', deep: '#0e3b39' },  // a third (3 v 3): teal
    alt3: { main: '#b4677e', light: '#dc9aac', dark: '#7c3e52', deep: '#45202c', mini: '#f4b6c8' },  // the third instead when Rebels are in the battle (their teal is too near): dusty rose (TEST; review 2026-12-05: lavender sat on the gems, navy read as Allied blue, copper as Soviet amber and ore)
  },
  soviets: {
    name: 'Soviets',
    pal: { main: '#ad3128', light: '#dd6c5c', dark: '#781d18', deep: '#45100c' },
    alt: { main: '#c98a1e', light: '#efc062', dark: '#8c5c0e', deep: '#4e3206' },   // a teammate of the same faction: amber
    alt2: { main: '#8b4a9c', light: '#c487d2', dark: '#5c2a6a', deep: '#331439' },  // a third (3 v 3): purple
  },
  // Rebels (PROTOTYPE, release hold): a third faction of cheap, fast forces. Team colour muted teal on khaki and olive materials.
  rebels: {
    name: 'Rebels',
    pal: { main: '#4e8580', light: '#7fb2ab', dark: '#2f5a56', deep: '#183230' },   // muted teal (art direction 2026-12-04)
    noPower: true,   // no Power Plants: structures and defences always work (world.js noPower); radar from a Radar Truck
    alt: { main: '#c9c7bd', light: '#e4e2d9', dark: '#3c3c38', deep: '#232321' },   // a teammate of the same faction: neutral ivory, charcoal edging (review 2026-12-04: the warmer ivory's highlights read as gold ore)
    alt2: { main: '#7d848c', light: '#b6bcc2', dark: '#50565c', deep: '#2a2e32' },  // a third (3 v 3): slate
  },
};
// Faction names for screens that list sides (a missing or unknown faction reads as Allies, as before).
const factionName = (f) => (FACTIONS[f] || FACTIONS.allies).name;
const reqOf = (d, f) => (d.reqBy && d.reqBy[f]) || d.req || [];   // a structure's prerequisites for a faction (the Rebels need no Power Plant)
const nameOf = (type, f) => { const d = BUILD_DEFS[type] || UNIT_DEFS[type]; return (d.names && d.names[f]) || d.name; };   // a faction's own name for a shared structure

// Veterancy, as in OpenRA's Red Alert: a unit is promoted when the cost of what it has destroyed reaches
// `at` times its own cost. Each rank (index 0 = none, 4 = elite) multiplies the damage it deals (`fire`),
// the damage it takes (`armor`), its speed on the ground, its reload time and its weapons' reach (`range`). An elite unit also heals
// `heal` of its health every `healEvery` seconds once it has not been hit for `healWait`.
const VET = {
  at: [2, 4, 8, 16],
  fire: [1, 1.05, 1.1, 1.2, 1.3],
  armor: [1, 0.95, 0.9, 0.85, 0.75],
  speed: [1, 1.05, 1.1, 1.2, 1.4],
  reload: [1, 0.95, 0.9, 0.85, 0.75],
  range: [1, 1.05, 1.1, 1.15, 1.2],
  heal: 0.05, healEvery: 4, healWait: 5,
  names: ['', 'Veteran', 'Veteran II', 'Veteran III', 'Elite'],
};

// Damage multiplier by warhead against armor class.
// Walls and gates: a layer of the map (G.wall, one piece a cell), not structures. Laid in straight lines near your own
// buildings and paid for by the piece (world.js placeWalls). hard: nothing on the ground passes. wire: stops infantry,
// vehicles drive through and flatten it. gate: its own alliance passes, everyone else is stopped. Only ordered fire
// (Attack ground) hurts them, and units on an Auto Attack that find their way walled off shoot a way through.
const WALLS = {
  sandbag:  { id: 1, name: 'Sandbags', cost: 25, hp: 100, factions: ['allies'], req: 'barracks', hard: true },
  wire:     { id: 2, name: 'Barbed Wire', cost: 20, hp: 40, factions: ['soviets'], req: 'barracks', wire: true },
  concrete: { id: 3, name: 'Concrete Wall', cost: 100, hp: 300, factions: ['allies', 'soviets'], req: 'factory', hard: true },
  // The Gate is three cells bought as one: its middle (id 4 lying west-east, 5 north-south, 7 north-west to south-east,
  // 8 north-east to south-west: a diagonal gate fits a diagonal wall, straight across the iso view) and an end either side (6).
  // The cells share one health and fall together (world.js gateCells). `part` kinds are never bought on their own.
  gate:     { id: 4, name: 'Gate', cost: 500, hp: 600, factions: ['allies', 'soviets'], req: 'factory', gate: true },
  gateV:    { id: 5, name: 'Gate', cost: 500, hp: 600, factions: ['allies', 'soviets'], req: 'factory', gate: true, part: true },
  gateEnd:  { id: 6, name: 'Gate', cost: 500, hp: 600, factions: ['allies', 'soviets'], req: 'factory', gate: true, part: true },
  gateD:    { id: 7, name: 'Gate', cost: 500, hp: 600, factions: ['allies', 'soviets'], req: 'factory', gate: true, part: true },
  gateA:    { id: 8, name: 'Gate', cost: 500, hp: 600, factions: ['allies', 'soviets'], req: 'factory', gate: true, part: true },
};
const WALL_BY_ID = [null];
for (const k in WALLS) { WALLS[k].key = k; WALL_BY_ID[WALLS[k].id] = WALLS[k]; }
const WALL_LINE_MAX = 40;   // pieces in one line
// Pieces laid by the map itself ('W' in a map's rows: Berlin's Wall) belong to nobody: G.wallTeam holds WALL_NEUTRAL (no side
// has that id; netcore sends a side in 4 bits). Concrete; anyone may shoot at them (Attack ground), no one sells them.
const WALL_NEUTRAL = 15;

// A bridge span that can be destroyed (maps with `breakable` in MAPS; world.js addSpan): neutral, never fired on unless
// ordered (Attack ground), armoured like a structure. Down, an Engineer rebuilds it (the computer trains one for it: ai.js aiBridges).
// SPOT: a point on the ground units were told to fire at (commandAttackGround).
const SPOT = { name: 'Ground', armor: 'bld', r: 0 };
const SPAN = { name: 'Bridge', hp: 6000, armor: 'bld', r: 20 };
// A village house (maps with `village`; world.js genVillage): neutral, hurt by blasts near it and by an ordered attack.
const HOUSE = { name: 'House', armor: 'bld', r: 20 };
const INF_SCALE = 0.65;   // soldiers are drawn at this share of their voxel models' size (owner's pick after a Red Alert comparison): sprites, muzzles, aim heights, bodies. Looks only
const BUILD_UP = 2.5;   // seconds a structure takes to go up once placed (world.js updateBuilding; art.js drawBuildUp); both modes, the server must match
const WARHEADS = {
  SA:    { inf: 1.0, light: 0.55, heavy: 0.25, bld: 0.3, air: 0.6 },   // small arms
  PB:    { inf: 1.0, light: 0.215, heavy: 0.098, bld: 0.117, air: 0.235 },   // the Pillbox's gun: SA x 9/23 off infantry, so its 23-damage bullets hit vehicles as the old 9 did
  AP:    { inf: 0.3, light: 0.9,  heavy: 1.0,  bld: 0.7, air: 1.0 },   // tank shells
  HE:    { inf: 0.5, light: 1.0,  heavy: 0.8,  bld: 0.9, air: 1.0 },   // rockets and missiles
  FLAK:  { inf: 0,   light: 0,    heavy: 0,    bld: 0,   air: 1.0 },
  TESLA: { inf: 1.6, light: 1.2,  heavy: 1.3,  bld: 0.6, air: 0 },   // Tesla Coil and Tesla Tank (vehicles 1.0 / 0.9 until 2026.11.17.12, owner: more against tanks)
  FIRE:  { inf: 1.3, light: 0.6,  heavy: 0.3,  bld: 0.7, air: 0 },   // flame tower
  ART:   { inf: 0.9, light: 0.9,  heavy: 0.25, bld: 0.75, air: 0 },   // artillery shells: only the tank figure is OpenRA's 155mm (2026.11.15)
  RF:    { inf: 1.0, light: 0.27, heavy: 0.07, bld: 0.07, air: 0.6 }, // rifles: OpenRA's M1Carbine, with infantry kept at 1
  GR:    { inf: 0.6, light: 0.25, heavy: 0.25, bld: 1.0, air: 1.0 },  // grenades: OpenRA's Grenade
  AT:    { inf: 0.3, light: 0.75, heavy: 1.0,  bld: 0.6, air: 1.0 },   // Rocket Soldier: Red Alert's AP
  HF:    { inf: 0.15, light: 0.9, heavy: 1.0,  bld: 0.7, air: 1.0 },   // Hellfire: a tank killer, wasted on infantry
  CG:    { inf: 1.0, light: 0.8,  heavy: 0.2,  bld: 0.25, air: 0.6 },  // the Comanche's 20 mm chain gun: infantry and light vehicles, little against tanks
  SN:    { inf: 1.0, light: 0.1,  heavy: 0.03, bld: 0.03, air: 0 },    // the Sniper's rifle: one man at a time, next to nothing against armour
  TD:    { inf: 0.2, light: 0.9,  heavy: 1.0,  bld: 0.4, air: 0 },     // the Tank Destroyer's high-velocity gun: armour piercing, wasted on soldiers and walls
  TMG:   { inf: 1.0, light: 0.4,  heavy: 0.1,  bld: 0.15, air: 0 },   // the Tunnel Network's roof gun (2026-12-12): made for infantry, fair on light vehicles, nothing much on tanks
  MSL:   { inf: 0.8, light: 0.48, heavy: 0.3,  bld: 0.5, air: 0 },     // Missile Battleship (SubMissile)
  TORP:  { inf: 0,   light: 1.0,  heavy: 1.0,  bld: 1.0, air: 0 },     // the Submarine's torpedoes: only ships and structures standing in the water (w.naval)
  DC:    { inf: 0,   light: 1.0,  heavy: 1.0,  bld: 0,   air: 0 },     // depth charges: only submarines (w.subOnly)
};

// cls: inf | veh | air.  cat: which sidebar tab builds it.  speed in px/s, sight in cells.
// Speeds match OpenRA's Red Alert at normal speed (its Speed x 25 ticks / 1024 per cell x CELL; 2026.11.13).
const UNIT_DEFS = {
  rifle: {
    name: 'Rifle Infantry', cls: 'inf', cat: 'infantry', producer: 'barracks', factions: ['allies', 'soviets'],
    cost: 100, hp: 50, armor: 'inf', speed: 32, sight: 4, r: 5,
    weapon: { dmg: 7, rof: 1.3, range: 120, wh: 'RF', proj: 'bullet', burst: 3, gap: 0.11, splash: 14 },
  },
  grenadier: {
    name: 'Grenadier', cls: 'inf', cat: 'infantry', producer: 'barracks', factions: ['soviets'],
    cost: 160, hp: 50, armor: 'inf', speed: 40, sight: 5, r: 5,
    weapon: { dmg: 42, rof: 2.0, range: 100, wh: 'GR', proj: 'grenade', splash: 14 },
  },
  // Heavy machine gun team: two men, a gunner and a loader, with a crew-served gun (Allies an M2 .50 cal on a tripod,
  // Soviets a DShK 12.7 mm on its wheeled carriage with a shield). Carried while walking; must stop and set it up
  // (`setup` s) before it can fire, and pack it up (`pack` s) before moving again (world.js hmgReady). Set up, the
  // team is dug in (takes PRONE_COVER of the damage) and is not shoved aside; standing still it sets up on its own.
  // Staged (tools/sim/mg-team.js): 2 set-up teams beat 8 riflemen (equal cost) 6 of 8 times, killing 7.5 on average. Shreds infantry, hurts light vehicles,
  // reaches helicopters (not jets), weak against tanks and buildings.
  hmg: {
    name: 'MG Team', cls: 'inf', cat: 'infantry', producer: 'barracks', factions: ['allies', 'soviets'],
    cost: 400, hp: 150, armor: 'inf', speed: 26, sight: 7, r: 7, setup: 1.5, pack: 1.0,
    weapon: { dmg: 12, rof: 1.4, range: 150, wh: 'SA', proj: 'bullet', burst: 6, gap: 0.09, splash: 10, air: true, heliOnly: true, sound: 'hmg' },
  },
  // Sniper (Allies, after the General Rank choice `sniper`, rank 3; until 2026-12-18 the Tech Center research "Sniper program"): a long scoped rifle that kills most soldiers with one shot from
  // further than anything else on foot can reach, but slowly and one at a time, and does next to nothing to vehicles or
  // buildings. `max`: no more than this many alive at once per side (world.js unitMax; queued ones count). An old save (2026.12.18 had
  // no limit) with more keeps them all; startProduction answers 'limit' until alive and queued fall below 5.
  sniper: {
    name: 'Sniper', cls: 'inf', cat: 'infantry', producer: 'barracks', factions: ['allies'], gen: 'sniper', max: 5,
    cost: 700, hp: 60, armor: 'inf', speed: 30, sight: 9, r: 5,
    weapon: { dmg: 125, rof: 3.0, range: 230, wh: 'SN', proj: 'bullet', sound: 'sniper' },
  },
  // Flamethrower (Soviets, needs a Tech Center): a short jet of fire that burns infantry and splashes groups. Its fuel
  // tanks can go up when he dies (`explodes`: the chance): a fireball that hurts everything round it, friend or foe, and
  // sets the soldiers in it on fire (world.js flamerBlast, burning).
  flamer: {
    name: 'Flamethrower', cls: 'inf', cat: 'infantry', producer: 'barracks', req: ['tech'], factions: ['soviets'],
    cost: 400, hp: 70, armor: 'inf', speed: 30, sight: 5, r: 5, explodes: 1 / 3,
    weapon: { dmg: 30, rof: 1.4, range: 80, wh: 'FIRE', proj: 'fireball', splash: 16 },
  },
  // Specialist (both sides, needs a Tech Center, at most 2 at a time): a commando. An assault rifle (better than the Rifle
  // Infantry's: more rounds a burst, more reach); explosives for structures (`demo`): sent at an enemy structure, or picking one
  // up himself, he walks up to it, plants a charge (SPEC_PLANT s) and moves off; SPEC_FUSE s later it blows and the structure is
  // destroyed whatever its health (world.js demolish, c4Blast). Under fire, he may throw a smoke grenade (`smoke`: world.js
  // throwSmoke): a cloud between him and the shooter that no direct fire passes through for SMOKE_LIFE s.
  spec: {
    name: 'Specialist', cls: 'inf', cat: 'infantry', producer: 'barracks', req: ['tech'], factions: ['allies', 'soviets'], max: 2,
    cost: 1200, hp: 150, armor: 'inf', speed: 36, sight: 6, r: 5, demo: true, smoke: true,
    weapon: { dmg: 9, rof: 0.9, range: 140, wh: 'RF', proj: 'bullet', burst: 4, gap: 0.08, splash: 8 },
  },
  // Unarmed. Walks into an enemy structure and captures it at once (Construction Yards too), into a destroyed bridge span
  // and it is rebuilt, or into a damaged friendly structure and it is repaired in full; either way the Engineer is used up
  // (world.js commandEngineer, captureBuilding). Cost, health, speed and sight
  // as Red Alert's (its speed 4 is the Rifle Infantry's).
  engineer: {
    name: 'Engineer', cls: 'inf', cat: 'infantry', producer: 'barracks', factions: ['allies', 'soviets', 'rebels'],
    cost: 500, hp: 25, armor: 'inf', speed: 32, sight: 4, r: 5, engineer: true,
  },
  // Bails out of a downed aircraft. Cannot be built.
  pilot: {
    name: 'Pilot', cls: 'inf', cat: 'infantry', factions: [], cost: 0, hp: 35, armor: 'inf', speed: 32, sight: 4, r: 5,
    weapon: { dmg: 5, rof: 1.1, range: 60, wh: 'SA', proj: 'bullet' },
  },
  // A Technician: a civilian worker from a structure, with a pistol. Comes out of a structure that is sold or destroyed
  // (world.js escapeSurvivors); cannot be built.
  technician: {
    name: 'Technician', cls: 'inf', cat: 'infantry', factions: [], cost: 0, hp: 25, armor: 'inf', speed: 32, sight: 4, r: 5,
    weapon: { dmg: 4, rof: 1.2, range: 60, wh: 'SA', proj: 'bullet' },
  },
  // A Dragon rocket for armour and a RedEye missile, with more reach, for aircraft. Both fire as often
  // as a Medium Tank's gun. Both sides train it; the Soviet one is drawn with an olive RPG-style launcher.
  rocket: {
    name: 'Rocket Soldier', cls: 'inf', cat: 'infantry', producer: 'barracks', factions: ['allies', 'soviets'],
    cost: 300, hp: 45, armor: 'inf', speed: 32, sight: 5, r: 5,
    weapon: { dmg: 35, rof: 1.5, range: 120, wh: 'AT', proj: 'rocket' },
    weapon2: { dmg: 50, rof: 1.5, range: 180, wh: 'AT', proj: 'rocket', air: true, ground: false, fuel: 1.7, sound: 'redeye' },   // chases a little further than AA_FUEL
  },
  // --- Rebels (PROTOTYPE). `look`: the shared pose set a Rebel figure is built on (models.js infModel draws its own Rebel gear) ---
  // Militia: cheaper, quicker to train and a little faster than Rifle Infantry, with less health and a lighter rifle. Scouting,
  // screening and early pressure. `time`: its own build time (data.js buildTime), shorter than the 3 s floor everyone else has.
  // `lookout`: a Militiaman who has stood still for `still` s sees `add` cells further (world.js sightOf): the Rebels' eyes on a
  // map they have no radar dome for. Its own figure (models.js infModel, Rebel branch: head wrap, bandolier, short carbine).
  militia: {
    name: 'Militia', cls: 'inf', cat: 'infantry', producer: 'barracks', factions: ['rebels'], look: 'rifle', time: 2.2, lookout: { still: 3, add: 2 },
    cost: 75, hp: 40, armor: 'inf', speed: 36, sight: 5, r: 5,
    weapon: { dmg: 6, rof: 1.3, range: 110, wh: 'RF', proj: 'bullet', burst: 3, gap: 0.12, splash: 12 },
  },
  // Rocket Crew: the Rocket Soldier's anti-armour rocket for less, but frailer, and a shorter, weaker shot at aircraft.
  // Its own figure (models.js infModel). Ambush Salvo (PLAYTEST CANDIDATE, off in the baseline): with `ambush: { rest: 10, gap:
  // 0.35 }` its first ground shot after `rest` s without firing is a pair of rockets (world.js shoot); RC_AMBUSH holds the values
  // the tests switch on (tools/sim/rebels-drop.js).
  // Signals Operator (Soviets, round 17, PRIVATE; income.js): unarmed. Standing still, they set up a field terminal (SIGNALS.setup s)
  // and earn SIGNALS.rate credits a second while their side has a Signals Bureau and power; moving packs it up. At most 4 for
  // each finished Signals Bureau (`max` is per Bureau: world.js unitMax), queued ones counted (owner, 2026-12-12).
  sigop: {
    name: 'Signals Operator', cls: 'inf', cat: 'infantry', producer: 'barracks', req: ['sigbureau'], factions: ['soviets'], look: 'signals',
    cost: 250, hp: 40, armor: 'inf', speed: 30, sight: 5, r: 5, max: 4, signals: true,
  },
  // Rebel Uprising (2026-12-12 expansion; inspired by the idea of an armed crowd): one order, a squad of `squad.n` fighters who move,
  // shoot and fall one by one (world.js squads). Out of the fight (no member hit or firing for `calm` s) the squad recruits one more
  // every `grow` s up to `max`, never while it has fewer than 2 left, so it can always be wiped out. Shared veterancy: the squad's
  // kills against its own price promote every member, and a recruit joins at the squad's rank. Old rifles (`weapon`) and fire
  // bottles (`molotov`): against structures and vehicles a fighter closes in and throws one (FIRE, splash, sets soldiers alight).
  // Arm the Uprising (`armup`, Barracks research) adds 25% to both. `crowd`: a crowd packs together, so blasts and splash hit
  // each fighter 1.6 times as hard (world.js damage). Barracks + Operations Compound. Its own figure (models.js
  // infModel: the grenadier's throwing poses with a red bandana, a face scarf, jeans and a bag of bottles).
  mob: {
    name: 'Rebel Uprising', cls: 'inf', cat: 'infantry', producer: 'barracks', req: ['ops'], factions: ['rebels'], look: 'grenadier', time: 10,
    cost: 500, hp: 45, armor: 'inf', speed: 34, sight: 5, r: 5, squad: { n: 5, max: 10, grow: 18, calm: 8 }, crowd: 1.6,
    weapon: { dmg: 7, rof: 1.3, range: 110, wh: 'RF', proj: 'bullet', burst: 3, gap: 0.12, splash: 12 },
    molotov: { dmg: 24, rof: 6, range: 70, wh: 'FIRE', proj: 'grenade', splash: 18, burn: 1 },
  },
  rcrew: {
    name: 'Rocket Crew', cls: 'inf', cat: 'infantry', producer: 'barracks', factions: ['rebels'], look: 'rocket',
    cost: 250, hp: 35, armor: 'inf', speed: 32, sight: 5, r: 5,
    weapon: { dmg: 35, rof: 1.5, range: 120, wh: 'AT', proj: 'rocket' },
    weapon2: { dmg: 40, rof: 1.7, range: 150, wh: 'AT', proj: 'rocket', air: true, ground: false, fuel: 1.5, sound: 'redeye' },
  },
  // Skirmisher: a fast machine-gun truck (its own model, models.js pickupModel). Quicker and cheaper than the Ranger, with less armour:
  // for scouting and running down exposed Ore Trucks' escorts and infantry, not for a stand-up fight.
  skirm: {
    name: 'Skirmisher', cls: 'veh', cat: 'vehicle', producer: 'factory', factions: ['rebels'], draw: 'pickup',
    cost: 450, hp: 120, armor: 'light', speed: 112, turn: 5.5, sight: 7, r: 7, size: { len: 16, wid: 11 },
    weapon: { dmg: 6, rof: 1.2, range: 96, wh: 'SA', proj: 'bullet', air: true, heliOnly: true, burst: 4, gap: 0.08 },
  },
  // Scrapjaw (working name, PLAYTEST values): the Rebels' light tank, a compact tracked hull with a fully turning turret and a
  // short cannon, rebuilt from scrap. It escorts Militia and Mortar Trucks; Rocket Crews keep the anti-armour role. Heavy armour;
  // in the Tunnel Network it takes 3 places (`tunnel`; before 2026-12-12 it could not go through Route Posts). Its own model (models.js scrapjawHull, scrapjawTurret).
  scrapjaw: {
    name: 'Scrapjaw', cls: 'veh', cat: 'vehicle', producer: 'factory', factions: ['rebels'], draw: 'tank', tunnel: 3,
    cost: 600, time: 14.4, hp: 240, armor: 'heavy', speed: 72, turn: 3.4, sight: 5, r: 8, size: { len: 16, wid: 12, tur: 3.5, barrel: 7, tz: 6 },
    weapon: { dmg: 28, rof: 1.6, range: 104, wh: 'AP', proj: 'shell', sound: 'cannonLight' },
  },
  // Mortar Truck: lobs mortar rounds in a high arc: shorter reach and lighter rounds than the Artillery or V2, but cheaper and
  // earlier (Vehicle Works + Operations Compound, no Tech Center). Fragile: it needs an escort. `scoot`: for `t` s after each
  // round it drives `mul` times as fast (world.js moveUnit), so it can fire and get out before the reply lands. Its own model: a
  // flatbed truck with the tube in a sandbagged bed (models.js).
  // General Rank specialists (rank.js GEN_TREE `unit`): trained only once the side has spent a point on them.
  // Salvager (Rebels, rank 3, Vehicle Seizure): a pistol and a toolbag; claims neutral abandoned vehicles (rank.js commandSeize).
  salvager: {
    name: 'Salvager', cls: 'inf', cat: 'infantry', producer: 'barracks', factions: ['rebels'], gen: 'seize', look: 'salvager', seize: 3,
    cost: 300, hp: 35, armor: 'inf', speed: 34, sight: 5, r: 5,
    weapon: { dmg: 8, rof: 1.2, range: 80, wh: 'RF', proj: 'bullet' },
  },
  // Rocket Battery (Soviets, rank 3 doctrine): a truck with a rack of six rockets rippled at structures. Slow and fragile; the V2
  // hits once and hard from further, the Battery a little closer with a spread salvo every 9 s.
  rbat: {
    name: 'Rocket Battery', cls: 'veh', cat: 'vehicle', producer: 'factory', req: ['dome', 'tech'], factions: ['soviets'], gen: 'rbat', draw: 'arty', fixed: true,
    cost: 1000, hp: 140, armor: 'light', speed: 40, turn: 2, sight: 5, r: 9, size: { len: 20, wid: 12, tur: 0, barrel: 10, tz: 12 },
    weapon: { dmg: 45, rof: 9, range: 300, wh: 'HE', proj: 'rocket', burst: 6, gap: 0.25, splash: 18, spread: 22 },
  },
  mortar: {
    name: 'Mortar Truck', cls: 'veh', cat: 'vehicle', producer: 'factory', req: ['ops'], factions: ['rebels'], draw: 'arty', fixed: true, scoot: { t: 4, mul: 1.5 },
    cost: 550, hp: 120, armor: 'light', speed: 60, turn: 2.4, sight: 5, r: 8, size: { len: 18, wid: 12, tur: 0, barrel: 11, tz: 14 },
    weapon: { dmg: 60, rof: 3.2, range: 230, wh: 'ART', proj: 'artyshell', splash: 20, spread: 18 },
  },
  // Sandstorm Launcher (Rebels, 2026-12-12 expansion; an original vehicle inspired by the idea of a truck-borne ballistic missile):
  // an old three-axle heavy truck with one fat missile on an erector that stands it nearly upright to fire. Against the Soviet V2
  // (one accurate heavy rocket every 7 s, 30 px blast): further (380) but with a dead zone (`minRange`: it cannot fire at anything
  // closer, world.js acquire / engage, and backs off when ordered at it), slow to set up (3 s, outriggers down) and to reload (13 s),
  // far less accurate (spread 46) but a much wider blast (54 px, `falloff` 0.6: 40% at the edge) that sets soldiers on fire
  // (`burn`). Fewer points on one tank or one wall than the V2, more on a crowd or a cluster of light things. Its missile flies
  // slower and higher, and a Sentinel near where it comes down may shoot it down (world.js lobIntercept: half its usual chance; the
  // V2 too). Light armour. Vehicle Works + Operations Compound + Service Depot.
  sandstorm: {
    name: 'Sandstorm Launcher', cls: 'veh', cat: 'vehicle', producer: 'factory', req: ['ops', 'depot'], factions: ['rebels'], draw: 'sandstorm', fixed: true, setup: 3, pack: 2, tunnel: 3,
    cost: 1200, time: 24, hp: 170, armor: 'light', speed: 44, turn: 1.8, sight: 5, r: 11, size: { len: 26, wid: 13, tur: 0, barrel: 14, tz: 13 },   // (tz, 2026-12-15: the launch rail's height; without it the missile's height was NaN, so it was never drawn in flight and its trail lay along the ground)
    weapon: { dmg: 220, rof: 13, range: 380, minRange: 150, wh: 'HE', proj: 'scud', splash: 54, spread: 46, falloff: 0.6, burn: 0.7 },
  },
  // Radar Truck (Rebels): unarmed; while one is alive (above ground) the Rebel side has its minimap. No power, no dome.
  // Goes through the Tunnel Network (no radar while underground). The AI replaces a lost one (ai.js).
  rtruck: {
    name: 'Radar Truck', cls: 'veh', cat: 'vehicle', producer: 'factory', factions: ['rebels'], draw: 'rtruck', radar: true,
    cost: 600, time: 14.4, hp: 140, armor: 'light', speed: 76, turn: 4, sight: 8, r: 8, size: { len: 17, wid: 11 },
  },
  ranger: {
    name: 'Ranger', cls: 'veh', cat: 'vehicle', producer: 'factory', factions: ['allies'], draw: 'jeep',
    cost: 600, hp: 150, armor: 'light', speed: 96, turn: 5, sight: 6, r: 7, size: { len: 15, wid: 10 },
    weapon: { dmg: 6, rof: 1.3, range: 96, wh: 'SA', proj: 'bullet', air: true, heliOnly: true, burst: 4, gap: 0.08 },   // heliOnly: shoots helicopters but not jets
  },
  ltank: {
    name: 'Light Tank', cls: 'veh', cat: 'vehicle', producer: 'factory', factions: ['allies'], draw: 'tank',
    cost: 700, hp: 300, armor: 'heavy', speed: 66, turn: 3.2, sight: 5, r: 8, size: { len: 17, wid: 13, tur: 4.5, barrel: 10, light: true, tz: 5 },
    weapon: { dmg: 30, rof: 1.3, range: 108, wh: 'AP', proj: 'shell', sound: 'cannonLight' },   // its own lighter gun sound
  },
  mtank: {
    name: 'Medium Tank', cls: 'veh', cat: 'vehicle', producer: 'factory', factions: ['allies'], draw: 'tank',
    cost: 800, hp: 400, armor: 'heavy', speed: 42, turn: 2.8, sight: 5, r: 9, size: { len: 24, wid: 16, tur: 5.5, barrel: 14, grizzly: true, tz: 5 },
    weapon: { dmg: 40, rof: 1.5, range: 114, wh: 'AP', proj: 'shell' },
  },
  htank: {
    name: 'Heavy Tank', cls: 'veh', cat: 'vehicle', producer: 'factory', factions: ['soviets'], draw: 'tank',
    cost: 1150, hp: 550, armor: 'heavy', speed: 38, turn: 2.5, sight: 5, r: 10, size: { len: 22, wid: 16, tur: 6, barrel: 8, twin: true, heavy: true, tz: 6 },
    weapon: { dmg: 30, rof: 1.7, range: 114, wh: 'AP', proj: 'shell', twin: true, stagger: 0.25, sound: 'cannonTwin' },   // stagger: the second barrel fires this much later
  },
  // Tesla Tank (Soviets, after the Tech Center upgrade `teslatank`): a mobile Tesla Coil, after OpenRA's Red Alert TTNK (cost, health,
  // light armour, speed). Its bolt is shorter-ranged and lighter than the Coil's, hits ground targets only and needs no power.
  ttank: {
    name: 'Tesla Tank', cls: 'veh', cat: 'vehicle', producer: 'factory', upgrade: 'teslatank', factions: ['soviets'], draw: 'tank',
    cost: 1350, hp: 450, armor: 'light', speed: 50, turn: 3, sight: 6, r: 9, size: { len: 21, wid: 15, tur: 5, barrel: 0, tesla: true, tz: 5 },
    weapon: { dmg: 75, rof: 2.4, range: 140, wh: 'TESLA', proj: 'tesla' },
  },
  // Tank Destroyer (Allies, War Factory with a Tech Center; owner's pick for both modes): a turretless tank hunter. No turret, so
  // the whole vehicle turns to aim (`fixed`, like the Artillery); its long gun out-ranges every tank (150 against 114-118).
  tdest: {
    name: 'Tank Destroyer', cls: 'veh', cat: 'vehicle', producer: 'factory', req: ['tech'], factions: ['allies'], draw: 'tank', fixed: true,
    cost: 1100, hp: 400, armor: 'heavy', speed: 50, turn: 2.6, sight: 6, r: 9, size: { len: 22, wid: 15, tur: 4, barrel: 14, td: true, tz: 5 },
    weapon: { dmg: 90, rof: 2.2, range: 150, wh: 'TD', proj: 'shell' },
  },
  // Mobile SAM (Soviets, War Factory; owner's pick for both modes): drawn after the SA-13 Gopher (models.js msamHull, samTurret), the
  // SAM Site on tracks (the Soviets fight aircraft with missiles, the Allies with flak). Air only, needs no power.
  msam: {
    name: 'Mobile SAM', cls: 'veh', cat: 'vehicle', producer: 'factory', factions: ['soviets'], draw: 'tank',
    cost: 800, hp: 250, armor: 'light', speed: 60, turn: 3, sight: 7, r: 9, size: { len: 22, wid: 14, tur: 4, barrel: 8, sam: true, tz: 6 },
    weapon: { dmg: 45, rof: 1.4, range: 190, wh: 'HE', proj: 'missile', air: true, ground: false },
  },
  // Sentinel (Rebels since the 2026-12-12 expansion; Round 12 to 2026.12.12.4 an Allied flak tank). Taylor: "the Sentinel belongs to
  // the Rebel faction", "no replacement AA for allies yet, the rebel one should shoot ground units also mostly strongest against
  // infantry". A support truck, not the Rebels' anti-aircraft (Rocket Crews and Rocket Emplacements are): twin machine guns on a
  // turntable for infantry (weapon), a lighter flak burst at aircraft (weapon2), and interception built in: it shoots down missiles
  // and rockets aimed at friendly units within `intercept.r`, one try every `cd` s (world.js escortStep). Research Interceptor
  // Tuning (`escort`) brings `intercept.up`. Vehicle Works + Operations Compound. Its own model (models.js sentinelRbHull).
  sentinel: {
    name: 'Sentinel', cls: 'veh', cat: 'vehicle', producer: 'factory', req: ['ops'], factions: ['rebels'], draw: 'tank',
    cost: 700, hp: 220, armor: 'light', speed: 74, turn: 4, sight: 7, r: 8, size: { len: 20, wid: 13, tur: 3, barrel: 8, tz: 5 },
    weapon: { dmg: 9, rof: 0.9, range: 130, wh: 'SA', proj: 'bullet', burst: 3, gap: 0.09, splash: 10 },
    weapon2: { dmg: 12, rof: 0.6, range: 160, wh: 'FLAK', proj: 'flak', air: true, ground: false, burst: 2, gap: 0.1 },
    intercept: { r: 90, cd: 3, chance: 0.6, lock: 1.5, always: true, up: { cd: 2.2, chance: 0.8 } },
  },
  // Command Carrier (Round 12, private): a BTR-derived Soviet command vehicle, unarmed. Deployed (DEPLOY: `pack` s to set up or pack
  // up, and it cannot move while set up) it raises its mast and helps friendly infantry within `aura.r` px recover `aura.rate` of their
  // health a second (world.js updateCarriers: one heal a soldier a frame however many carriers cover him). Command Relay (`relay`)
  // widens the radius by 20%.
  ccar: {
    name: 'Command Carrier', cls: 'veh', cat: 'vehicle', producer: 'factory', factions: ['soviets'], draw: 'ccar', command: true, pack: 2,
    cost: 900, hp: 300, armor: 'heavy', speed: 80, turn: 3.2, sight: 7, r: 9, size: { len: 25, wid: 13, tur: 2, barrel: 0, tz: 10 },
    aura: { r: 110, rate: 0.02 },
  },
  mammoth: {
    name: 'Mammoth Tank', cls: 'veh', cat: 'vehicle', producer: 'factory', req: ['tech'], factions: ['soviets'], draw: 'tank',
    cost: 2000, hp: 950, armor: 'heavy', speed: 25, turn: 2, sight: 6, r: 12, size: { len: 24, wid: 22, tur: 7.5, barrel: 14, twin: true, pods: true, mammoth: true, tz: 4 },
    weapon: { dmg: 45, rof: 1.9, range: 118, wh: 'AP', proj: 'shell', twin: true, sound: 'cannonMammoth' },
    weapon2: { dmg: 35, rof: 2.6, range: 140, wh: 'HE', proj: 'rocket', air: true },
  },
  // Long-range support, built once a Radar Dome stands. Neither has a turret: the whole vehicle
  // turns to aim, and both lob their rounds in a high arc, so they can miss a moving target.
  arty: {
    name: 'Artillery', cls: 'veh', cat: 'vehicle', producer: 'factory', req: ['dome', 'tech'], factions: ['allies'], draw: 'arty', fixed: true,
    cost: 600, hp: 190, armor: 'light', speed: 42, turn: 2, sight: 5, r: 9, size: { len: 20, wid: 13, tur: 0, barrel: 15 },
    weapon: { dmg: 110, rof: 4, range: 288, wh: 'ART', proj: 'artyshell', splash: 22, spread: 16 },
  },
  v2rl: {
    name: 'V2 Rocket Launcher', cls: 'veh', cat: 'vehicle', producer: 'factory', req: ['dome'], factions: ['soviets'], draw: 'v2', fixed: true, setup: 1.5, pack: 1,   // the rocket lies flat on the bed: raised (setup s) before it fires, lowered (pack s) before it drives
    cost: 800, hp: 150, armor: 'light', speed: 42, turn: 2, sight: 5, r: 10, size: { len: 22, wid: 12, tur: 0, barrel: 12 },
    weapon: { dmg: 240, rof: 7, range: 340, wh: 'HE', proj: 'v2', splash: 30, spread: 12 },
  },
  harv: {
    name: 'Ore Truck', cls: 'veh', cat: 'vehicle', producer: 'factory', factions: ['allies', 'soviets', 'rebels'], draw: 'harv',
    cost: 1400, hp: 600, armor: 'heavy', speed: 42, turn: 3, sight: 4, r: 10, size: { len: 24, wid: 15 },
    harvester: true, capacity: 1000,
  },
  // Drives out to a distant ore field and deploys into an Outpost, which lets its side build there.
  fob: {
    name: 'Mobile Outpost', cls: 'veh', cat: 'vehicle', producer: 'factory', factions: ['allies', 'soviets', 'rebels'], draw: 'fob',
    cost: 1000, hp: 500, armor: 'heavy', speed: 35, turn: 2.5, sight: 5, r: 10, size: { len: 22, wid: 14 }, deploys: 'outpost',
  },
  // Armoured personnel carriers (OpenRA's APC: $850, 300 health, heavy armour, Speed 142, 5 aboard). Infantry selected, tap
  // the APC: they walk to it and climb in (`carry`); UNLOAD HERE lets them out where it stands. Destroyed with soldiers
  // aboard, each has APC_ESCAPE (world.js) chance to get out of the wreck, hurt. A heavy machine gun on top for infantry and
  // helicopters (Allies: a gunner at an M2 in the hatch; Soviets: a small turret). `apc` / `btr`: one type per side so their
  // wrecks (which are drawn from the type alone) look right.
  apc: {
    name: 'APC', cls: 'veh', cat: 'vehicle', producer: 'factory', factions: ['allies'], draw: 'apc', apc: true, carry: 5,
    cost: 850, hp: 300, armor: 'heavy', speed: 83, turn: 3.2, sight: 5, r: 9, size: { len: 22, wid: 14, tur: 2, barrel: 9, tz: 11 },
    weapon: { dmg: 7, rof: 1.2, range: 100, wh: 'SA', proj: 'bullet', air: true, heliOnly: true, burst: 5, gap: 0.08, sound: 'hmg' },
  },
  btr: {
    name: 'APC', cls: 'veh', cat: 'vehicle', producer: 'factory', factions: ['soviets'], draw: 'apc', apc: true, carry: 5,
    cost: 850, hp: 300, armor: 'heavy', speed: 83, turn: 3.2, sight: 5, r: 9, size: { len: 25, wid: 13, tur: 2, barrel: 10, tz: 10 },
    weapon: { dmg: 7, rof: 1.2, range: 100, wh: 'SA', proj: 'bullet', air: true, heliOnly: true, burst: 5, gap: 0.08, sound: 'hmg' },
  },
  // Unpacks into a Construction Yard anywhere on the map. Needs a Service Depot.
  mcv: {
    name: 'Mobile Construction Yard', cls: 'veh', cat: 'vehicle', producer: 'factory', req: ['depot'], factions: ['allies', 'soviets', 'rebels'], draw: 'mcv',
    cost: 2500, hp: 1200, armor: 'heavy', speed: 35, turn: 2, sight: 5, r: 12, size: { len: 28, wid: 16 }, deploys: 'cy',
  },
  // --- Ships (naval units, `naval`: cls 'veh' that moves on open water only; world.js navCells). Built at the Naval Yard (Allies) or
  // Submarine Pen (Soviets), which stand in the water. OpenRA's Red Alert numbers (cost, health, armour, speed at the same scale as the
  // vehicles), weapons fitted to this game's warheads. `detect`: spots a submerged Submarine within SUB_DETECT (world.js).
  // Transports (`ferry`, unarmed; 8 aboard since the owner's notes of 2026-11-30, both modes, was 5): carry up to `carry` ground units, soldiers or vehicles; they board from the shore beside it and
  // UNLOAD HERE puts them ashore (world.js unloadOne). One type per side, as for the APCs (wrecks are drawn from the type alone).
  lst: {
    name: 'Transport', cls: 'veh', naval: true, cat: 'naval', producer: 'navyard', factions: ['allies'], draw: 'ship', ferry: true, carry: 8,
    cost: 700, hp: 350, armor: 'heavy', speed: 66, turn: 1.6, sight: 6, r: 13, size: { len: 34, wid: 14, tz: 6 },
  },
  lcu: {
    name: 'Transport', cls: 'veh', naval: true, cat: 'naval', producer: 'subpen', factions: ['soviets'], draw: 'ship', ferry: true, carry: 8,
    cost: 700, hp: 350, armor: 'heavy', speed: 66, turn: 1.6, sight: 6, r: 13, size: { len: 34, wid: 14, tz: 6 },
  },
  // Gunboat (Allies): a fast patrol boat with a deck gun, and depth charges for submarines.
  gunboat: {
    name: 'Gunboat', cls: 'veh', naval: true, cat: 'naval', producer: 'navyard', factions: ['allies'], draw: 'ship', detect: true,
    cost: 500, hp: 200, armor: 'heavy', speed: 83, turn: 2.6, sight: 7, r: 10, size: { len: 28, wid: 9, tur: 3, barrel: 7, tz: 6, fwd: 7 },
    weapon: { dmg: 25, rof: 1.2, range: 132, wh: 'AP', proj: 'shell', sound: 'cannonLight' },
    weapon2: { dmg: 80, rof: 3, range: 96, wh: 'DC', proj: 'depth', subOnly: true },
  },
  // Destroyer (Allies): slower and tougher, with a long-reaching missile launcher that also fires at aircraft, and depth charges.
  // Owner's notes of 2026-11-30 (both modes): missiles 216 -> 288 px and sight 7 -> 10, so it sees and shoots down aircraft farther out.
  destroyer: {
    name: 'Destroyer', cls: 'veh', naval: true, cat: 'naval', producer: 'navyard', factions: ['allies'], draw: 'ship', detect: true,
    cost: 1000, hp: 400, armor: 'heavy', speed: 50, turn: 1.8, sight: 10, r: 13, size: { len: 40, wid: 12, tur: 4, barrel: 4, tz: 9, fwd: 9 },
    weapon: { dmg: 30, rof: 2, range: 288, wh: 'HE', proj: 'rocket', air: true, burst: 2, gap: 0.25, sound: 'redeye' },   // 288 (12 cells; 216 until the owner's notes of 2026-11-30, both modes)
    weapon2: { dmg: 80, rof: 3, range: 120, wh: 'DC', proj: 'depth', subOnly: true },
  },
  cvship: {
    name: 'Aircraft Carrier', cls: 'veh', naval: true, cat: 'naval', producer: 'navyard', req: ['tech'], factions: ['allies'], draw: 'ship',
    cost: 2600, hp: 800, armor: 'heavy', speed: 35, turn: 0.9, sight: 7, r: 18, size: { len: 84, wid: 28, tz: 10 },   // (r stays 18: it sails where it did at 60 long)
    // n on the deck at once, stock in all (those n and the spares). Out of spares it restocks beside a Naval Yard, one jet each `restock` s.
    wing: { type: 'cvjet', n: 3, stock: 8, range: 480, replace: 12, rearm: 12, restock: 8 },
  },
  cvjet: {
    name: 'Carrier Jet', cls: 'air', fly: 'jet', scripted: true, factions: [], cost: 0, hp: 75, armor: 'air', speed: 160, turn: 2.4, sight: 2, r: 7,
    weapon: { dmg: 80, ammo: 3, rof: 0.45, range: 120, wh: 'HE', proj: 'missile' },
  },
  // Submarine (Soviets): runs submerged, unseen and only hit by depth charges, until it fires (it surfaces for SUB_REVEAL s) or an
  // enemy ship with `detect` comes near. Torpedoes hit only ships and structures in the water.
  sub: {
    name: 'Submarine', cls: 'veh', naval: true, cat: 'naval', producer: 'subpen', factions: ['soviets'], draw: 'ship', sub: true, fixed: true,
    cost: 950, hp: 250, armor: 'light', speed: 46, turn: 1.8, sight: 6, r: 11, size: { len: 32, wid: 8, tz: 2 },
    weapon: { dmg: 175, rof: 3.2, range: 216, wh: 'TORP', proj: 'torpedo', naval: true },
  },
  mbship: {
    name: 'Missile Battleship', cls: 'veh', naval: true, cat: 'naval', producer: 'subpen', req: ['tech'], factions: ['soviets'], draw: 'ship', fixed: true,
    cost: 2400, hp: 800, armor: 'heavy', speed: 26, turn: 1.1, sight: 7, r: 16, size: { len: 50, wid: 16, tz: 9 },
    weapon: { dmg: 250, burst: 4, gap: 0.4, rof: 12, range: 384, minRange: 72, wh: 'MSL', proj: 'v2', splash: 26, spread: 28 },
  },
  // Closer to the original Red Alert: the Allied helicopter's Hellfires are anti-armour (6 a sortie,
  // 4 cells), the Hind's chain gun shreds infantry (12 bursts a sortie, 5 cells).
  heli: {
    name: 'Attack Helicopter', cls: 'air', fly: 'heli', cat: 'heli', producer: 'helipad', req: ['tech'], factions: ['allies'],
    cost: 1200, hp: 220, armor: 'air', speed: 87, sight: 6, r: 9,
    weapon: { dmg: 55, rof: 0.9, range: 96, wh: 'HF', proj: 'rocket', ammo: 6, prefersArmor: true },
  },
  // RAH-66 Comanche (Allies, after the Tech Center upgrade `comanche`): a stealthy stand-off helicopter. It hangs back at the
  // edge of its reach: the chain gun for infantry and light vehicles (tanks only once its missiles are spent: `spareTanks`), and
  // four missiles for tanks and Ore Trucks alone (`tanksOnly`, world.js missileMark), fired from bays in its sides after holding a lock (`lock` s).
  // The gun outranges the MG Team (150) and the Rocket Soldier (180): it holds at 0.92 of 190 and backs off inside 0.8.
  comanche: {
    name: 'Comanche', cls: 'air', fly: 'heli', cat: 'heli', producer: 'helipad', upgrade: 'comanche', factions: ['allies'], standoff: true,
    cost: 2000, hp: 180, armor: 'air', speed: 100, sight: 8, r: 9,
    weapon: { dmg: 11, rof: 1.0, range: 190, wh: 'CG', proj: 'bullet', ammo: 15, burst: 4, gap: 0.08, splash: 8, spareTanks: true, sound: 'mg' },
    weapon2: { dmg: 120, rof: 1.2, range: 210, wh: 'HF', proj: 'missile', ammo: 4, tanksOnly: true, lock: 1.0, bay: true },
  },
  hind: {
    name: 'Hind Gunship', cls: 'air', fly: 'heli', cat: 'heli', producer: 'helipad', factions: ['soviets'],
    cost: 1200, hp: 240, armor: 'air', speed: 66, sight: 6, r: 10,
    weapon: { dmg: 13, rof: 1.0, range: 120, wh: 'SA', proj: 'bullet', ammo: 12, burst: 5, gap: 0.07 },
  },
  // Transport helicopters (unarmed): carry up to `carry` infantry. Board: infantry selected, tap the transport (it lands by
  // them). Drop: transport selected, tap the ground (it flies there, lands, unloads, goes home). Air Assault (sidebar, world.js
  // commandAirAssault): an idle transport fetches up to `carry` idle infantry from beside a Barracks and lands them where tapped.
  chinook: {
    name: 'Chinook', cls: 'air', fly: 'heli', cat: 'heli', producer: 'helipad', factions: ['allies'], lift: true,
    cost: 1000, hp: 320, armor: 'air', speed: 75, sight: 5, r: 13, carry: 8,
  },
  halo: {
    name: 'Halo Transport', cls: 'air', fly: 'heli', cat: 'heli', producer: 'helipad', factions: ['soviets'], lift: true,
    cost: 1000, hp: 360, armor: 'air', speed: 70, sight: 5, r: 14, carry: 8,
  },
  // Jets carry ground-attack missiles (weapon), air-to-air missiles (weapon2, also fired at ground
  // targets once the ground-attack ones are spent) and a cannon for
  // gun runs (gun: `runs` strafing passes a sortie, each `rounds` shells walked along the flight
  // line through the target, each hurting what is within `splash`), and drop flares that can pull incoming missiles and rockets off course.
  jet: {
    name: 'Strike Jet', cls: 'air', fly: 'jet', cat: 'jet', producer: 'airfield', factions: ['allies'],
    cost: 1100, hp: 140, armor: 'air', speed: 130, turn: 2.4, sight: 6, r: 9,
    weapon: { dmg: 80, rof: 0.45, range: 130, wh: 'HE', proj: 'missile', ammo: 2 },
    weapon2: { dmg: 60, rof: 0.5, range: 200, wh: 'HE', proj: 'missile', air: true, ammo: 2 },
    gun: { dmg: 12, wh: 'SA', range: 110, runs: 3, rounds: 14, gap: 0.045, splash: 9, walk: 70 }, flares: 2,
  },
  // Support aircraft called in from the Airfield (see POWERS); they fly a set route and cannot be ordered.
  spyplane: { name: 'Spy Plane', cls: 'air', fly: 'jet', scripted: true, factions: [], cost: 0, hp: 150, armor: 'air', speed: 343, sight: 8, r: 9 },
  transport: { name: 'Transport', cls: 'air', fly: 'jet', draw: 'cargo', scripted: true, factions: [], cost: 0, hp: 420, armor: 'air', speed: 105, sight: 5, r: 14 },
  // Close air support planes (POWERS.cas): `gun` an anti-tank cannon walked along the flight line (tickStrafe), `msl` homing air-to-ground missiles
  // (fired at vehicles first, then defences and buildings in the area), `perPass` of them each pass. `atgm`: a long-range guided anti-tank
  // missile (AGM-65 Maverick / Kh-29L), not a rocket: dropped from a wing pylon, climbs and dives onto the target, fast, long contrail, big blast.
  a10:  { name: 'A-10 Warthog', cls: 'air', fly: 'jet', scripted: true, factions: [], cost: 0, hp: 520, armor: 'air', speed: 118, turn: 1.6, sight: 6, r: 11,
          gun: { dmg: 30, wh: 'AT', range: 170, rounds: 26, gap: 0.035, splash: 11, walk: 96 },
          msl: { dmg: 160, rof: 0.5, range: 560, wh: 'HF', proj: 'missile', atgm: true, speed: 540, splash: 26, ammo: 4, perPass: 2, sound: 'missile', name: 'AGM-65 Maverick' } },
  su25: { name: 'Su-25 Frogfoot', cls: 'air', fly: 'jet', scripted: true, factions: [], cost: 0, hp: 480, armor: 'air', speed: 125, turn: 1.7, sight: 6, r: 11,
          gun: { dmg: 28, wh: 'AT', range: 170, rounds: 26, gap: 0.035, splash: 11, walk: 96 },
          msl: { dmg: 165, rof: 0.5, range: 560, wh: 'HF', proj: 'missile', atgm: true, speed: 540, splash: 26, ammo: 4, perPass: 2, sound: 'missile', name: 'Kh-29L' } },
  bomber: { name: 'Bomber', cls: 'air', fly: 'jet', draw: 'cargo', scripted: true, factions: [], cost: 0, hp: 480, armor: 'air', speed: 164, sight: 5, r: 14 },
  mig: {
    name: 'MiG Fighter', cls: 'air', fly: 'jet', cat: 'jet', producer: 'airfield', factions: ['soviets'],
    cost: 1200, hp: 170, armor: 'air', speed: 164, turn: 2.3, sight: 6, r: 9,
    weapon: { dmg: 75, rof: 0.45, range: 130, wh: 'HE', proj: 'missile', ammo: 2 },
    weapon2: { dmg: 60, rof: 0.5, range: 160, wh: 'HE', proj: 'missile', air: true, ammo: 2 },
    gun: { dmg: 12, wh: 'SA', range: 110, runs: 3, rounds: 14, gap: 0.045, splash: 9, walk: 70 }, flares: 2,
  },
};

// w/h in cells. power: + produces, - consumes. exit: units leave from (or trucks dock at) the cell below the middle.
const BUILD_DEFS = {
  cy:       { name: 'Construction Yard', w: 3, h: 3, hp: 2500, power: 0,   cost: 2500, req: [], factions: [], sight: 6, names: { rebels: 'Field Headquarters' } },
  power:    { name: 'Power Plant',  w: 2, h: 2, hp: 400,  power: 100, cost: 300,  req: ['cy'],       factions: ['allies', 'soviets'] },
  apower:   { name: 'Advanced Power Plant', w: 3, h: 3, hp: 700, power: 200, cost: 500, req: ['factory'], factions: ['allies', 'soviets'] },
  // Deployed from a Mobile Outpost; cannot be built from the sidebar. Lets its side build further around it.
  outpost:  { name: 'Outpost', w: 2, h: 2, hp: 600, power: 0, cost: 1000, req: [], factions: [], sight: 6, buildRadius: 8 },
  refinery: { name: 'Ore Refinery', w: 3, h: 2, hp: 900,  power: -40, cost: 2000, req: ['power'],    factions: ['allies', 'soviets', 'rebels'], exit: true, reqBy: { rebels: [] }, names: { rebels: 'Ore Yard' } },
  barracks: { name: 'Barracks',     w: 2, h: 2, hp: 500,  power: -20, cost: 300,  req: ['power'],    factions: ['allies', 'soviets', 'rebels'], exit: true, reqBy: { rebels: [] } },
  factory:  { name: 'War Factory',  w: 3, h: 2, hp: 1000, power: -30, cost: 2000, req: ['refinery'], factions: ['allies', 'soviets', 'rebels'], exit: true, names: { rebels: 'Vehicle Works' } },
  // Four landing pads in one base (the type stays 'helipad' so the computer and saves keep working).
  helipad:  { name: 'Helicopter Base', w: 4, h: 4, hp: 800, power: -20, cost: 3000, req: ['factory'], factions: ['allies', 'soviets'] },
  // Repairs ground vehicles one at a time on its pad, the open cell in front of it, for credits.
  depot:    { name: 'Service Depot', w: 3, h: 2, hp: 800, power: -30, cost: 1200, req: ['factory'], factions: ['allies', 'soviets', 'rebels'], exit: true, depot: true },
  dome:     { name: 'Radar Dome',   w: 2, h: 2, hp: 1000, power: -40, cost: 1000, req: ['refinery'], factions: ['allies', 'soviets'], sight: 10 },
  airfield: { name: 'Airfield',     w: 4, h: 3, hp: 500,  power: -30, cost: 1000, req: ['dome'],     factions: ['allies', 'soviets'] },
  // Unlocks each side's top-tier units: the Mammoth Tank (Soviets), Artillery and the Attack Helicopter (Allies),
  // and researches UPGRADES (below).
  tech:     { name: 'Tech Center',  w: 3, h: 3, hp: 1000, power: -100, cost: 1500, req: ['dome'],    factions: ['allies', 'soviets'], sight: 5 },
  // Tunnel Network (Rebels; the Route Post until 2026-12-12, id kept): a dug-in tunnel mouth with a machine gun on a turntable on its
  // roof (ground only: infantry and light vehicles, weak against tanks; no power). All of a side's tunnels open on one shared network
  // (world.js Tunnel Network, ROUTE below). Placed on any ground the side has uncovered, away from enemy structures (canPlace `route`).
  // At most `max` a side (a Forward Exit not counted).
  // Operations Compound (Rebels): their tech building, in place of a Radar Dome (no radar: that is the Radar Truck); opens the Mortar Truck.
  ops:      { name: 'Operations Compound', w: 2, h: 2, hp: 900, power: 0, cost: 900, req: ['factory'], factions: ['rebels'], sight: 6 },
  // Secondary income (round 17, PRIVATE playtest values; income.js): ordinary credits without ore, about $600 a minute each at full
  // operation. No limit on how many a side builds (owner, 2026-12-12: each one adds its own income, no overall ceiling). The
  // first payout only after a full cycle. `income` is read by income.js.
  // Supply Drop Pad (Allies): a cargo plane brings $500 every 50 s (paid when the crate lands on the pad; shot down, nothing);
  // its timer stops while the side is short of power.
  supplypad: { name: 'Supply Drop Pad', w: 3, h: 3, hp: 800, power: -40, cost: 2000, req: ['tech', 'airfield'], factions: ['allies'], sight: 5,
              income: { kind: 'drop', pay: 500, every: 50 } },
  // Signals Bureau (Soviets): trains the Signals Operators (Barracks, up to 4 for each Bureau) whose field terminals earn $2.50 a second each.
  sigbureau: { name: 'Signals Bureau', w: 2, h: 2, hp: 700, power: -30, cost: 1200, req: ['tech'], factions: ['soviets'], sight: 6,
              income: { kind: 'signals' } },
  // Trade Depot (Rebels): $250 every 25 s; no power, aircraft or truck.
  tradedepot: { name: 'Trade Depot', w: 3, h: 2, hp: 900, power: 0, cost: 2000, req: ['ops', 'depot'], factions: ['rebels'], sight: 5,
              income: { kind: 'trade', pay: 250, every: 25 } },
  route:    { name: 'Tunnel Network', w: 2, h: 2, hp: 800, power: 0, cost: 800, req: ['barracks'], factions: ['rebels'], route: true, max: 4, sight: 6,
              weapon: { dmg: 12, rof: 1.1, range: 150, wh: 'TMG', proj: 'bullet', burst: 4, gap: 0.07, splash: 12, sound: 'pillbox' } },
  turret:   { name: 'Gun Turret',   w: 1, h: 1, hp: 450,  power: -40, cost: 600,  req: ['barracks'], factions: ['allies'], defense: true,
              weapon: { dmg: 40, rof: 1.4, range: 165, wh: 'AP', proj: 'shell', needsPower: true } },
  aagun:    { name: 'AA Gun',       w: 1, h: 1, hp: 400,  power: -50, cost: 800,  req: ['barracks'], factions: ['allies'], defense: true, antiAir: true,
              weapon: { dmg: 22, rof: 0.35, range: 195, wh: 'FLAK', proj: 'flak', air: true, ground: false, needsPower: true } },
  // Rocket Emplacement (Rebels, in place of the AA Gun and, since round 11, their only defence; TEST values): a sandbagged rocket pit
  // under a camouflage net, crewed (world.js crewed posts). It comes with `crew.n` Rocket Crews stationed in it, real units: each
  // fires its own weapons (air and ground, the Rocket Crew's targets and warheads) from the pit with GARRISON_REACH more range, at
  // `crew.mul` of their damage so the three together match the old emplacement against aircraft (tools/sim/remp-crew.js measures
  // it), and earns its own veterancy. The whole position is camouflaged (`camo`, the Pillbox's rules): its owner always sees the
  // net, an enemy sees neither it nor its crew until it fires (CAMO_REVEAL s after the last shot), is hit, or an enemy ground unit
  // comes within CAMO_DETECT. No power. `weapon` only describes it (range rings, threat): the crew does the firing.
  // (round 10 and before: no crew, fired 22 FLAK every 0.35 s at aircraft only, range 195)
  remp:     { name: 'Rocket Emplacement', w: 1, h: 1, hp: 400, power: 0, cost: 800, req: ['barracks'], factions: ['rebels'], defense: true, antiAir: true, camo: true,
              crew: { type: 'rcrew', n: 3, mul: 0.75 },   // (measured, rank 0: helicopter 52.6 dps v 59.2 before, jet 27.3 v 23.4)
              weapon: { dmg: 40, rof: 1.7, range: 186, wh: 'AT', proj: 'rocket', air: true, ground: true, crewed: true, sound: 'redeye' } },
  tesla:    { name: 'Tesla Coil',   w: 1, h: 2, hp: 450,  power: -100, cost: 1200, req: ['barracks'], factions: ['soviets'], defense: true,
              weapon: { dmg: 100, rof: 2.6, range: 190, wh: 'TESLA', proj: 'tesla', needsPower: true } },
  // (the Rebels lost the Pillbox in round 11: their defence is the crewed Rocket Emplacement. An old save's or replay's Rebel Pillbox still works and draws.)
  pillbox:  { name: 'Pillbox',      w: 1, h: 1, hp: 400,  power: -15, cost: 400,  req: ['barracks'], factions: ['allies'], defense: true, camo: true,
              weapon: { dmg: 23, rof: 1.2, range: 145, wh: 'PB', proj: 'bullet', burst: 5, gap: 0.08, splash: 14, sound: 'pillbox' } },   // its own gun sound; one burst kills a Rifleman (owner, 2026-11-26)
  ftur:     { name: 'Flame Tower',  w: 1, h: 1, hp: 400,  power: -20, cost: 600,  req: ['barracks'], factions: ['soviets'], defense: true,
              weapon: { dmg: 40, rof: 2.0, range: 130, wh: 'FIRE', proj: 'fireball', burst: 2, gap: 0.3, splash: 18,
                        jet: { dps: 10, width: 7 } } },   // jet: the stream of fire burns what stands in it between shots (world.js flameBurn)
  // Naval Yard (Allies) and Submarine Pen (Soviets): stand in open water (`water`: every cell of the footprint, world.js canPlace), within
  // reach of the base like any structure; ships come out of the water beside them. Need a Construction Yard and a Power Plant.
  navyard:  { name: 'Naval Yard',   w: 3, h: 3, hp: 1000, power: -30, cost: 1000, req: ['power'], factions: ['allies'], water: true, sight: 6 },
  subpen:   { name: 'Submarine Pen', w: 3, h: 3, hp: 1000, power: -30, cost: 800, req: ['power'], factions: ['soviets'], water: true, sight: 6 },
  sam:      { name: 'SAM Site',     w: 2, h: 1, hp: 400,  power: -20, cost: 750,  req: ['barracks'], factions: ['soviets'], defense: true, antiAir: true,
              weapon: { dmg: 50, rof: 1.3, range: 195, wh: 'HE', proj: 'missile', air: true, ground: false, needsPower: true } },
};

// Airfield support powers: each recharges (in seconds) while its side owns an Airfield,
// at half speed on low power, then waits until it is called in on a target.
const POWERS = {
  spy:  { name: 'Spy Plane',    charge: 60,  ready: 'Spy plane ready',   reveal: 10 },
  para: { name: 'Paratroopers', charge: 150, ready: 'Paratroopers ready',
          squad: { allies: ['rifle', 'rifle', 'rifle', 'rifle', 'rifle', 'rifle', 'rifle', 'rocket', 'rocket', 'rocket'],
                   soviets: ['rifle', 'rifle', 'rifle', 'rifle', 'rifle', 'grenadier', 'grenadier', 'grenadier', 'rocket', 'rocket'] } },
  bomb: { name: 'Bombing Run',  charge: 200, ready: 'Bombing run ready', bomb: { dmg: 90, wh: 'HE', splash: 26 }, bombs: 10 },
  // Close air support (Tech Center upgrade cas1, then cas2 / cas3 for 2 or 3 planes): A-10 Warthogs (Allies) or Su-25 Frogfoots (Soviets) fly in,
  // fire homing missiles at vehicles in the area (r px round the target), then make gun runs with their anti-tank cannon; `passes` runs each.
  cas:  { name: 'Close Air Support', charge: 240, ready: 'Air support ready', upgrade: 'cas1', r: 225, passes: 2, warn: 0 },   // (warn: the round 10 A/B, a ground ring warn s before the first shot; 0 = none, today's; ?caswarn in the address for 3)
};
// General Rank command powers (rank.js), on the same tray, charge and targeting as the Airfield's. `fac`: the side that has it (the
// General Rank tree gives it); `needs`: the finished building it charges from; `warn`: seconds between the target cue (seen by
// anyone who sees the spot, and by the target's side) and the first hit; `tiers`: one dimension that grows per tier.
Object.assign(POWERS, {
  barrage:  { name: 'Artillery Barrage', fac: 'soviets', needs: 'dome', charge: 180, ready: 'Barrage ready', warn: 3, r: 70,
              shells: [12, 18, 24], over: 4, shell: { dmg: 70, wh: 'ART', splash: 22 }, icon: 'v2rl' },
  erepair:  { name: 'Emergency Repair', fac: 'soviets', needs: 'factory', charge: 150, ready: 'Emergency repair ready', r: 110,
              heal: [0.3, 0.45, 0.6], over: 6, icon: 'htank' },
  saturate: { name: 'Saturation Barrage', fac: 'soviets', needs: 'dome', charge: 300, ready: 'Saturation barrage ready', warn: 5, r: 150,
              shells: [60], over: 20, shell: { dmg: 70, wh: 'ART', splash: 22 }, icon: 'v2rl' },
  suppress: { name: 'Electronic Suppression', fac: 'allies', needs: 'dome', charge: 300, ready: 'Suppression ready', warn: 3, r: 150, dur: 12, icon: 'dome' },
  fieldshop:{ name: 'Field Workshop', fac: 'rebels', needs: 'factory', charge: 120, ready: 'Field workshop ready', r: 90, rate: 0.02, dur: 15, icon: 'skirm' },
  tunnel:   { name: 'Tunnel Reinforcements', fac: 'rebels', needs: 'route', charge: 90, ready: 'Tunnel reinforcements ready', squad: [2, 3, 4], icon: 'route' },
  fwdexit:  { name: 'Forward Exit', fac: 'rebels', needs: 'route', charge: 240, ready: 'Forward exit ready', life: 45, icon: 'route' },
  screen:   { name: 'Convoy Screen', fac: 'rebels', charge: 120, ready: 'Convoy screen ready', r: 100, n: 4, dur: 5, icon: 'skirm' },
  // Radar Sweep (Round 12 research, Rebels): `upgrade` and `rfac` (the research's power, outside General Rank); `needs: 'radar'`: a live Radar Truck.
  sweep:    { name: 'Radar Sweep', rfac: 'rebels', upgrade: 'sweep', needs: 'radar', charge: 90, ready: 'Radar sweep ready', r: 6, dur: 5, icon: 'rtruck' },
});
// Tiers of the Airfield powers under General Rank: paratroopers per squad, Air Strike planes; and the bombers' patterns (Allied Heavy
// Bombing Run: a marked corridor; Soviet Carpet Bombing: a marked area).
POWERS.para.size = [10, 13, 16];
POWERS.bomb.corridor = { len: 300, wid: 40, warn: 3, bombs: 14 };
POWERS.bomb.carpet = { r: 110, warn: 3, planes: 2, bombs: 9 };
// Tunnel Network (Rebels, world.js): places in the shared network (`cap`; `more` with Expanded Network), the places a unit takes
// (infantry `inf`, vehicles `veh`, big vehicles `heavy` or their own data.js `tunnel`), the least time underground before a unit can come
// out (`travel` s), the time between two units coming out of one tunnel (`gap` s), how far from an enemy structure a tunnel may stand
// (`clear` cells), and `stuck`: a unit wedged in the crowd by the tunnel counts as there and goes in.
// Rocket Crew Ambush Salvo, the playtest values (not in the baseline; see rcrew).
const RC_AMBUSH = { rest: 10, gap: 0.35 };
const ROUTE = { cap: 10, more: 6, inf: 1, veh: 2, heavy: 3, travel: 3, gap: 0.35, clear: 10, stuck: 1 };
// The power's plane by faction, and how many fly in (the highest close air support tier researched).
const CAS_PLANE = { allies: 'a10', soviets: 'su25' };
if (typeof location !== 'undefined' && /[?&]caswarn\b/.test(location.search || '')) POWERS.cas.warn = 3;   // (private A/B, round 10)

// `ai`: how the computer attacks and defends.
//   wave / big: size ranges of a normal wave and of a big push, bigChance: share of big pushes
//   firstWave / bigFrom / waveGap: seconds before the first attack wave and the first big push, and the
//   least time between waves
//   targets: 'cy' (the Construction Yard), 'mixed' or 'weak' (least-defended valuable buildings)
//   strike: Airfield powers held back for big pushes; defMax: ground defences; aa / aaMax: AA
//   sites at first and once the enemy flies aircraft; guard: also defends Outposts / outlying refineries
//   (outpostGuns: guns it keeps at each Outpost)
//   adapt: answers enemy aircraft (more anti-air units, fighters, AA beside its economy), with
//   homeGuard anti-air soldiers kept at home and interceptors (fighters kept back to defend)
//   queue: units it keeps queued per Barracks / War Factory
//   approach: share of planner waves that first gather at a point off the target on a randomly chosen side
//   (aiApproachSpots: reachable, out of gun range, avoiding the sides used lately), then close in
//   gap: the planner's random wait between attacks (seconds): mostly `short`, a `long` lull with `chance`
//   planner: squad planner (Normal and Hard): after it has found the enemy base (and firstWave has passed)
//   each attack comes at a random time, AI_GAP seconds from the last; squads that are clearly losing pull
//   back, and squads on the home half no longer get recalled by defendBase but join a defence the planner
//   judges short-handed (aiSquads)
//   pincer: share of waves (6 units or more) that split in two, gather on either side of the target
//   and close in together (aiPincer); counter: builds against what it has seen of the enemy army and
//   defences (aiCounter: anti-armour, anti-infantry, more artillery against a fortified base)
//   econ: fast opening (a second refinery straight after the Barracks), how many refineries and
//   Ore Trucks it aims for, and whether a missing truck is paid for before more army
//   expand: Mobile Outposts only go to ore fields at least this many cells from its start (past its
//   own base fields) and deploy at the field's edge; 0 keeps the old rule (any field 15 cells from
//   its buildings, deployed a few cells short)
const DIFFICULTY = {
  easy:   { label: 'Easy',   income: 0.7,  speed: 0.8,  credits: 10000,
    ai: { wave: [4, 7], big: null, bigChance: 0,
      firstWave: 720, bigFrom: 0, waveGap: 90, targets: 'cy', strike: [], defMax: 4, aa: 1, aaMax: 1, guard: [], expand: 0, armyWorth: 28000,
      pincer: 0, counter: false, adapt: false, homeGuard: 0, interceptors: 0, queue: 2, planner: false,
      econ: { fast: false, refineries: 3, trucks: 5, truckFirst: false, incMax: 1, incRich: 5000 } } },
  normal: { label: 'Normal', income: 1.0,  speed: 1.0,  credits: 10000,
    ai: { wave: [10, 16], big: [16, 22], bigChance: 0.3,
      firstWave: 720, bigFrom: 720, waveGap: 270, targets: 'weak', strike: ['para', 'bomb'], defMax: 6, aa: 1, aaMax: 3, guard: ['outpost'], outpostGuns: 1, expand: 24, armyWorth: 45000, armyUnits: 100,
      pincer: 0.5, counter: true, adapt: true, homeGuard: 3, interceptors: 1, queue: 3, planner: true, approach: 1, gap: { short: [90, 450], long: [450, 900], chance: 0.2 },
      econ: { fast: true, refineries: 3, trucks: 6, truckFirst: true, incMax: 2, incRich: 3500 } } },
  hard:   { label: 'Hard',   income: 1.35, speed: 1.25, credits: 12000,
    ai: { wave: [6, 12], big: [12, 16], bigChance: 0.35,
      firstWave: 540, bigFrom: 0, waveGap: 0, targets: 'weak', strike: ['para', 'bomb'], defMax: 8, aa: 2, aaMax: 5, guard: ['outpost', 'refinery'], outpostGuns: 2, expand: 24, armyWorth: 45000,   // (round 25, PRIVATE candidate: was 28000; Taylor to approve)
      pincer: 0.6, counter: true, adapt: true, homeGuard: 5, interceptors: 2, queue: 3, planner: true, approach: 1, gap: { short: [70, 270], long: [270, 540], chance: 0.2 },
      econ: { fast: true, refineries: 5, trucks: 10, truckFirst: true, incMax: 3, incRich: 2500 } } },
};

// Build queues: one each for structures, infantry, vehicles, helicopters (Helipad), jets (Airfield) and ships (Naval Yard / Submarine Pen).
const CATEGORIES = ['structure', 'defense', 'infantry', 'vehicle', 'heli', 'jet', 'naval'];

// Air Assault (sidebar, with a transport helicopter): see world.js commandAirAssault.
const ASSAULT = { name: 'Air Assault' };
// Transport helicopters ON HOLD (owner, 2026-11-17): off, the Chinook and Halo cannot be built by anyone (so no Air Assault either),
// the computer flies no air assaults (ai.js aiOf drops `lift`) and the Field Manual leaves them out. setTransports(true) turns
// them back on (the tests transport.js and ai-lift.js do); to release them, make the line below setTransports(true).
let TRANSPORTS = false;
function setTransports(on) {
  TRANSPORTS = !!on;
  UNIT_DEFS.chinook.factions = TRANSPORTS ? ['allies'] : [];
  UNIT_DEFS.halo.factions = TRANSPORTS ? ['soviets'] : [];
}
setTransports(false);
function defOf(type) { return UNIT_DEFS[type] || BUILD_DEFS[type]; }
// Paid research (UPGRADES; 2026-12-08, private branch): bought once per side at the building it belongs to (`at`), each building
// type with its own research queue beside its production queue (world.js team.labs). Paid as it goes like production. `req`:
// finished buildings needed besides `at` (the Tech Center stays a prerequisite for the advanced ones); `needs`: research done
// first (tiers). An upgrade either unlocks a unit (that unit's `upgrade` names it) or has an effect `fx` on `units` (types; omitted:
// every eligible unit of the side): `hp` (max health +share, existing and future units, missing health kept), `sight` (+cells),
// `train` (training time -share, future production), `rearm` (aircraft reload faster by share at their air facility), `repair`
// (Service Depot repair faster by share). The Tech Center's own unlocks (Artillery, Mammoth Tank, ...) stay on its units' `req`.
// Until 2026-12-08 every upgrade here was bought at the Tech Center; they moved to the building their effect belongs to.
const UPGRADES = {
  comanche: { name: 'Comanche program', unlocks: 'comanche', cost: 1500, time: 60, factions: ['allies'], at: 'helipad', req: ['tech'],
              desc: 'Unlocks the Comanche at the Helicopter Base: a stand-off helicopter with a chain gun for infantry and light vehicles, and four anti-tank missiles fired from its side bays.' },
  teslatank: { name: 'Tesla program', unlocks: 'ttank', cost: 1500, time: 60, factions: ['soviets'], at: 'factory', req: ['tech'],
               desc: 'Unlocks the Tesla Tank at the War Factory: a tank carrying a Tesla coil. Its bolt kills infantry outright and hurts vehicles badly at short range; it cannot hit aircraft.' },
  para2: { name: 'Airborne division', cost: 1500, time: 60, factions: ['allies', 'soviets'], at: 'airfield', req: ['tech'],
           desc: 'Paratroopers come in two transport planes instead of one: twice the soldiers a drop.' },
  // Close air support, three tiers in order. Soviets only since 2026-12-08: the Allies get it from General Rank (Air Strike I-III).
  cas1: { name: 'Close air support I', cost: 2000, time: 60, factions: ['soviets'], at: 'airfield', req: ['tech'],
          desc: 'Adds the Close Air Support power at the Airfield: an Su-25 Frogfoot flies in on the area you pick, fires homing missiles at vehicles there and strafes them with its 30 mm anti-tank cannon. Recharges in 240 s.' },
  cas2: { name: 'Close air support II', cost: 3000, time: 90, factions: ['soviets'], at: 'airfield', req: ['tech'], needs: 'cas1',
          desc: 'Close Air Support sends two planes together.' },
  cas3: { name: 'Close air support III', cost: 4000, time: 120, factions: ['soviets'], at: 'airfield', req: ['tech'], needs: 'cas2',
          desc: 'Close Air Support sends three planes together.' },
  // New research (provisional prices: basic infantry $500 / 20 s, advanced vehicle or aircraft $800 / 30 s).
  optics: { name: 'Infantry Optics', cost: 500, time: 20, factions: ['allies'], at: 'barracks', fx: { sight: 1 }, units: ['rifle'],
            desc: 'Rifle Infantry see 1 cell further. Existing and future soldiers.' },
  hulls: { name: 'Reinforced Hulls', cost: 800, time: 30, factions: ['allies'], at: 'factory', fx: { hp: 0.1 }, units: ['ltank', 'mtank'],
           desc: 'Light and Medium Tanks get 10% more health. Existing and future tanks; damage already taken stays.' },
  turnaround: { name: 'Fast Turnaround', cost: 800, time: 30, factions: ['allies'], at: 'airfield', fx: { rearm: 0.15 },
                desc: 'Allied combat aircraft reload 15% faster at their Airfield or Helicopter Base. Existing and future aircraft.' },
  reserve: { name: 'Reserve Training', cost: 500, time: 20, factions: ['soviets'], at: 'barracks', fx: { train: 0.15 }, units: ['rifle', 'grenadier'],
             desc: 'Rifle Infantry and Grenadiers train 15% faster.' },
  plating: { name: 'Heavy Plating', cost: 800, time: 30, factions: ['soviets'], at: 'factory', req: ['tech'], fx: { hp: 0.1 }, units: ['htank'],
             desc: 'Heavy Tanks get 10% more health. Existing and future tanks; damage already taken stays.' },
  fieldoptics: { name: 'Field Optics', cost: 500, time: 20, factions: ['rebels'], at: 'barracks', fx: { sight: 1 }, units: ['rcrew'],
                 desc: 'Rocket Crews see 1 cell further. Existing and future crews.' },
  workshop: { name: 'Workshop Reinforcement', cost: 800, time: 30, factions: ['rebels'], at: 'factory', req: ['ops'], fx: { hp: 0.1 }, units: ['skirm', 'scrapjaw'],
              desc: 'Skirmishers and Scrapjaws get 10% more health. Existing and future vehicles; damage already taken stays.' },
  fieldserv: { name: 'Field Servicing', cost: 600, time: 25, factions: ['rebels'], at: 'depot', fx: { repair: 0.15 },
               desc: 'Vehicles are repaired 15% faster at the Service Depot.' },
  // Round 12 (private, provisional prices): Generals-inspired research. Effects in world.js (researchFx keys `flares`, `decoy`, `intercept`,
  // `fire`, `radius`, `selfheal`; Radar Sweep is a power, POWERS.sweep; the Auxiliary Rocket Rack swaps the Scrapjaw's def).
  // `elig`: the units it changes, for the research card; `fxText`: the effect in a line.
  counter: { name: 'Countermeasures', cost: 800, time: 30, factions: ['allies'], at: 'airfield', fx: { flares: 1, decoy: 0.15 }, units: ['jet'],
             desc: 'Strike Jets carry 3 flare loads instead of 2, and each burning flare decoys a closing missile or rocket 60% of the time instead of 45%. Existing and future jets; unguided flak is not affected.' },
  armup: { name: 'Arm the Uprising', cost: 600, time: 25, factions: ['rebels'], at: 'barracks', req: ['ops'], fx: { dmg: 0.25 }, units: ['mob'],
            desc: 'Rebel Uprising fighters get better rifles and more fuel in their bottles: 25% more damage from both.' },
  escort: { name: 'Interceptor Tuning', cost: 800, time: 30, factions: ['rebels'], at: 'factory', req: ['ops'], fx: { intercept: 1 }, units: ['sentinel'],
            desc: 'Sentinels already shoot down missiles and rockets aimed at friendly units within 90 px (one try every 3 s, 60% of the time). Tuned, they try every 2.2 s and hit 80% of the time. Each unit can still be saved only once every 1.5 s, so massed fire gets through.' },
  incendiary: { name: 'Incendiary Feed', cost: 800, time: 30, factions: ['soviets'], at: 'factory', req: ['tech'], fx: { fire: 0.15 }, units: ['flamer'],
                desc: 'Flamethrowers do 15% more flame damage (their flame weapon only: not their death blast, not the Flame Tower). Existing and future soldiers.' },
  relay: { name: 'Command Relay', cost: 800, time: 30, factions: ['soviets'], at: 'factory', req: ['tech'], fx: { radius: 0.2 }, units: ['ccar'],
           desc: 'Deployed Command Carriers help infantry recover over a 20% wider area. Overlapping carriers still heal a soldier only once.' },
  salvrep: { name: 'Salvage Repairs', cost: 800, time: 30, factions: ['rebels'], at: 'factory', req: ['ops'], fx: { selfheal: 0.01 }, units: ['skirm', 'scrapjaw'],
             desc: 'Skirmishers and Scrapjaws mend 1% of their health a second after 8 s without firing or being hit. The Service Depot stays faster; elite vehicles keep their own faster mending.' },
  sweep: { name: 'Radar Sweep', cost: 800, time: 30, factions: ['rebels'], at: 'factory', req: ['ops'], power: 'sweep',
           desc: 'While a Radar Truck lives, sweep a 6-cell circle anywhere. Live sight: for 5 s you and your allies see units moving there. Exploration: the ground and buildings there stay mapped for good after that (shown as last seen, as anywhere you have scouted). 90 s cooldown for the whole side; it pauses while no Radar Truck is left.' },
  rack: { name: 'Auxiliary Rocket Rack', cost: 800, time: 30, factions: ['rebels'], at: 'factory', req: ['ops'], fx: { rack: 1 }, units: ['scrapjaw'],
          desc: 'Scrapjaws carry a slow-reloading rocket beside the cannon (40 damage every 8 s), for vehicles and structures. Existing and future Scrapjaws.' },
  // Tunnel Network research (2026-12-12), at a tunnel: world.js tunnelCap (Expanded Network), damage() (Heavy Gun Mount, Fortified Entrances).
  tunnelx: { name: 'Expanded Network', cost: 800, time: 30, factions: ['rebels'], at: 'route', req: ['ops'], fxText: '+6 places underground',
             desc: 'Dig out more galleries: the Tunnel Network holds 16 places instead of 10 (infantry take 1, vehicles 2, Scrapjaws and Sandstorm Launchers 3).' },
  tunnelgun: { name: 'Heavy Gun Mount', cost: 600, time: 25, factions: ['rebels'], at: 'route', fxText: '+35% tunnel gun damage',
               desc: 'A heavier machine gun on every tunnel: 35% more damage. Still made for infantry and light vehicles; tanks shrug it off.' },
  tunnelfort: { name: 'Fortified Entrances', cost: 600, time: 25, factions: ['rebels'], at: 'route', req: ['ops'], fxText: '25% less damage to tunnels',
                desc: 'Sandbags, timber and scrap plate round every tunnel mouth: tunnels take 25% less damage.' },
};
// Completed research is kept for the battle even if its building or every Tech Center is lost (2026-12-08 brief; until then the
// owner's 2026-11-17 rule cleared every upgrade with the last Tech Center). false brings the old rule back.
const RESEARCH_KEEP = true;
for (const k in UPGRADES) UPGRADES[k].id = k;

function buildTime(def) { return def.time || Math.max(3, def.cost / 1000 * 24); }   // (`time`: the Rebel Militia's own)
// Defensive structures build in their own slot ('defense'), beside the main structure queue, like walls: a power plant and a Pillbox can go up together.
function catOf(type) { return UNIT_DEFS[type] ? UNIT_DEFS[type].cat : BUILD_DEFS[type] && BUILD_DEFS[type].defense ? 'defense' : 'structure'; }
const isBuildCat = (cat) => cat === 'structure' || cat === 'defense';

for (const [k, d] of Object.entries(UNIT_DEFS)) d.type = k;
// Auxiliary Rocket Rack (Round 12; in the normal game, skirmish and online, since Taylor's 2026-12-12 go): the Scrapjaw with a slow-reloading rocket
// beside its cannon (`noInf`: vehicles and structures only). Not buildable on its own: a Scrapjaw of a side that researched `rack`
// takes this def (world.js rackDef), keeping its type, name and model. The standard cannon-only Scrapjaw stays the default.
// Round 14: the candidate is 40 damage every 8 s (it was 60 / 6 s; research13 keeps both for comparison).
UNIT_DEFS.scrapjawR = Object.assign({}, UNIT_DEFS.scrapjaw, { factions: [], rack: true,
  weapon2: { dmg: 40, rof: 8, range: 130, wh: 'AT', proj: 'rocket', noInf: true } });
UNIT_DEFS.scrapjawR.type = 'scrapjaw';
// Private test variants, off by default (Taylor approves before any is on). `rack` is no longer one (on for everyone since
// 2026-12-12); the flag stays so old playtest links still load.
const RESEARCH_TEST = { rack: typeof location !== 'undefined' && /[?&]rack=1\b/.test(location.search || ''),
  // Round 15 (private swapped-start playtests, skirmish against the computer only): `?pstart=0` puts you in the first half of the
  // map's start positions (Copper Bluffs: the north-west start, cell 34,34), `?pstart=1` the second (79,82); no flag: random as ever.
  pstart: typeof location !== 'undefined' && /[?&]pstart=[01]\b/.test(location.search || '') ? +/[?&]pstart=([01])/.exec(location.search)[1] : null,
  // Round 19 (private candidate, Taylor decides): `?tradeup=1` gives each side a one-time 150 s trade start-up before its first
  // Trade Depot pays (first payment 175 s after completion instead of 25 s); income.js TRADE_STARTUP. Kept by the battle (G.tradeUp).
  tradeUp: typeof location !== 'undefined' && /[?&]tradeup=1\b/.test(location.search || '') };
for (const [k, d] of Object.entries(BUILD_DEFS)) d.type = k;
