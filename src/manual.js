'use strict';
// The Field Manual: a multi-page booklet opened from the main menu, in the spirit of the printed
// manuals that came with mid-90s strategy games. Pictures are the game's own sidebar portraits and
// every number comes from the unit and structure tables, so the manual always matches the game.

const Manual = (() => {
  // The PC test build (build-single-file.py --pctest, ui.js PC_PROTO) also lists its F9 test fight.
  const PCT = !!(window.RH_BUILD && RH_BUILD.pctest) || /[?&]pcproto=1/.test(location.search);
  // The keyboard column comes from keys.js (the keys the player has chosen in Options → Controls).
  const KB = (id) => (typeof Keys === 'object' ? Keys.binds(id).filter(Boolean).map(Keys.label).join(' or ') : '') || 'no key';
  // --- What each piece is for ---------------------------------------------------
  const TEXT = {
    // Structures
    cy: ['The heart of your base: every structure is built here, within reach of any of your buildings. It cannot be sold. More Construction Yards build structures faster (1.5x with two, 2x with three, up to 2.5x with four). Lose every Construction Yard and you can build no more structures until a Mobile Construction Yard unpacks a new one.', '', ''],
    power: ['Supplies 100 power. Keep production above demand: on low power everything builds more slowly, radar goes offline and every defence except the Pillbox and Flame Tower falls silent.', '', 'A tempting target for raids'],
    apower: ['Twice the output of a standard plant on a 3x3 footprint. Unlocked by the War Factory.', '', 'Losing one hurts twice as much'],
    refinery: ['Processes ore into credits. Each comes with a free Ore Truck that harvests and unloads on its own. Build them close to ore fields.', '', 'Key target for enemy raids'],
    outpost: ['Unpacked from a Mobile Outpost. You can build up to 8 cells around it, so a refinery can sit right beside a distant ore field.', '', 'Lightly defended unless you add guns'],
    barracks: ['Trains infantry. More Barracks train faster (1.5x with two, 2x with three, up to 2.5x with four), and losing one does not stop training if you have another. New soldiers come out of your PRIMARY Barracks (double-tap one to choose), else the newest.', '', ''],
    factory: ['Builds tanks, support vehicles, Ore Trucks and the Mobile Outpost. Unlocks the Helicopter Base and Advanced Power Plant. More War Factories build faster (1.5x with two, 2x with three, up to 2.5x with four). Vehicles come out of your PRIMARY War Factory (double-tap one to choose), else the newest.', '', ''],
    dome: ['Turns on the radar minimap (it goes offline on low power) and unlocks the Airfield, the Tech Center and, for the Soviets, the V2 Rocket Launcher.', '', 'Without it you fight blind'],
    tech: ['A research centre that unlocks your side\'s top-tier units: the Mammoth Tank and Missile Battleship for the Soviets, Artillery, the Attack Helicopter and the Aircraft Carrier for the Allies. Lose it and you cannot build them until you rebuild it. Select it and tap UPGRADES to research upgrades, one at a time (Allies: the Comanche program; Soviets: the Tesla program; both: the Airborne division, a second Paratroopers plane, and Close air support I, II and III, which need an Airfield too and add the Close Air Support power with one, two or three planes). Lose your last Tech Center and every upgrade is lost and must be researched again; research still under way is refunded. Needs a Radar Dome and plenty of power.', '', 'Costly, and a prime target'],
    depot: ['Repairs ground vehicles: tanks, support vehicles, Ore Trucks and the Mobile Outpost. Select damaged vehicles and tap REPAIR, or tap the depot. One vehicle at a time is repaired on the pad in front of it while the rest wait beside it. A full repair costs half the vehicle\'s price. Needs a War Factory.', '', 'Vehicles on the pad do not fire back'],
    navyard: ['The Allied shipyard. It stands in open water (every cell of it), near your base like any structure, so build toward a lake or river first if it is out of reach. Builds the Transport, Gunboat and Destroyer. A Tech Center also unlocks the Aircraft Carrier. Ships come out onto the water beside the yard. Its presence nearby gives away enemy Submarines. Needs a Construction Yard and a Power Plant.', '', 'Submarines, Destroyers'],
    subpen: ['The Soviet submarine base: a concrete bunker standing in open water (every cell of it), near your base like any structure. Builds Transports and Submarines. Add a Tech Center to build Missile Battleships. Its presence nearby gives away enemy Submarines. Needs a Construction Yard and a Power Plant.', '', 'Destroyers, Gunboats'],
    helipad: ['Four landing pads in one base: each base holds four helicopters, so build another base for more. Builds and rearms helicopters, each parked on its own pad, and comes with one free helicopter (for the Allies only once a Tech Center stands). Aircraft are repaired on their pad for credits. More bases build helicopters faster (1.5x with two, 2x with three, up to 2.5x with four).', '', ''],
    airfield: ['Builds and rearms jets and charges the Spy Plane, Paratrooper and Bombing Run powers. Parks up to 4 jets, so build more Airfields for a bigger air force. If one is lost and the rest have no room, the surplus jets fly off the map into reserve and come back and land when there is room again. Comes with one free jet. More Airfields build jets faster (1.5x with two, 2x with three, up to 2.5x with four).', '', ''],
    pillbox: ['A camouflaged machine-gun nest, coloured to match the ground. The enemy cannot see it until a ground unit comes within 3 cells or it opens fire, and it hides again a few seconds later. Cheap and quick to build.', 'Infantry', 'Tanks'],
    turret: ['A heavy gun turret that outranges most tanks.', 'Tanks, vehicles', 'Infantry swarms, artillery'],
    aagun: ['Fills the sky with black flak. Cannot fire at ground targets.', 'Helicopters, jets', 'Anything on the ground'],
    ftur: ['Hoses its target with a jet of fire that burns everything standing in it, and throws burning fuel that keeps burning on the ground for a moment.', 'Infantry', 'Tanks'],
    tesla: ['Long-range lightning: one strike kills a soldier outright and each one tears into armour. Needs plenty of power: on low power it goes dark.', 'Infantry, vehicles', 'Artillery, V2 rockets, power cuts'],
    sam: ['Launches guided missiles at aircraft, with a roar of backblast. Cannot fire at ground targets.', 'Helicopters, jets', 'Anything on the ground'],
    // Infantry
    rifle: ['The backbone of every army: cheap, quick to train and useful in numbers. Under fire they drop prone, which halves the damage they take.', 'Infantry', 'Tanks, flame, Tesla'],
    grenadier: ['Lobs grenades in an arc over cover, with a blast that hurts groups. Carries spare grenades in bags on his hips.', 'Infantry groups, light vehicles', 'Tanks at range'],
    rocket: ['Anti-armour and anti-aircraft infantry for both sides (the Soviet one carries an olive RPG-style launcher): Dragon rockets punch through tank armour, and RedEye missiles reach further to bring down aircraft. One launcher, so it fires one or the other.', 'Tanks, aircraft', 'Infantry, light vehicles'],
    hmg: ['A two-man heavy machine gun team for both sides: the Allies carry an M2 .50 cal on a tripod, the Soviets a DShK 12.7 mm on a wheeled carriage behind a shield. It cannot fire on the move: it stops and takes 1.5 s to set the gun up, and a second to pack it up before walking on. Set up, it outranges rifles, cuts down infantry in long bursts, can hit helicopters, and is dug in (half damage, cannot be pushed aside). Slow on foot.', 'Infantry, light vehicles, helicopters', 'Tanks, artillery, flanking'],
    sniper: ['An Allied marksman with a long scoped rifle, trained once you spend a General Rank point on Sniper Program (rank 3). One shot kills most soldiers, from further than any other infantry can reach, but he fires slowly and does next to nothing to vehicles or buildings. No more than 5 at a time.', 'Infantry, MG Teams', 'Vehicles, aircraft, rushes'],
    flamer: ['A Soviet soldier with a flamethrower, trained once you have a Tech Center. A short jet of fire that burns groups of infantry. His fuel tanks may blow up when he dies (one time in three), burning everyone around him, friend or foe, and setting soldiers on fire. Keep them spread out.', 'Infantry groups, garrisons', 'Tanks, long-range units'],
    spec: ['A commando for both sides, trained once you have a Tech Center (no more than 2 at a time). An assault rifle with more reach than a rifleman\'s, and explosives: send him at an enemy structure and he plants a charge beside it, moves off, and 5 seconds later it is destroyed whatever its health. Under fire he may throw a smoke grenade: nothing can shoot through the cloud for a while.', 'Structures, infantry', 'Tanks, aircraft, snipers'],
    technician: ['A civilian worker who walks out of a structure when it is sold, or may stagger out hurt when it is destroyed. Armed with a pistol. Cannot be trained.', '', ''],
    pilot: ['Bails out of a downed aircraft, parachutes down and runs for the nearest friendly structure. Reaching it, the pilot is recovered and you get $100. Cannot be trained.', '', ''],
    // Vehicles
    ranger: ['A fast armed jeep for scouting and raids. Its machine gun can also fire at helicopters, but not at jets.', 'Infantry, Ore Trucks', 'Tanks'],
    apc: ['An Allied tracked armoured personnel carrier with a gunner at a .50 cal in the hatch. It carries 5 infantry: select them and tap the APC to climb in, then UNLOAD HERE to let them out. If it is destroyed with soldiers aboard, each has an even chance of getting out of the wreck, hurt. Its gun can hit helicopters, not jets.', 'Infantry, helicopters', 'Tanks, rockets'],
    btr: ['A Soviet eight-wheeled armoured personnel carrier with a heavy machine gun turret. It carries 5 infantry: select them and tap the APC to climb in, then UNLOAD HERE to let them out. If it is destroyed with soldiers aboard, each has an even chance of getting out of the wreck, hurt. Its gun can hit helicopters, not jets.', 'Infantry, helicopters', 'Tanks, rockets'],
    ltank: ['Quick, cheap armour with a light cannon.', 'Light vehicles', 'Heavy tanks'],
    mtank: ['The Allied main battle tank: well armoured with a solid gun.', 'Vehicles, structures', 'Rockets, Tesla Coils'],
    htank: ['Thick Soviet armour and twin cannons.', 'Vehicles, structures', 'Rockets, artillery'],
    mammoth: ['Slow and enormous. Twin cannons for ground targets and missile pods that also fire at aircraft. Needs a Tech Center.', 'Everything', 'Its own speed'],
    arty: ['A tracked howitzer that outranges every defence. With no turret the whole vehicle turns to aim, and its shells drop in a high arc, so it can miss a moving target. Needs a Tech Center.', 'Defences, infantry, anything standing still', 'Anything that reaches it'],
    v2rl: ['A truck carrying one huge rocket on a launch rail. Slow to reload but the blast wrecks buildings, with a crater and a shake you can feel. Needs a Radar Dome.', 'Structures, defences', 'Fast units, aircraft'],
    engineer: ['Unarmed. Send one into an enemy structure to capture it: most are yours at once; a Construction Yard takes 8 seconds with the Engineer beside it (kill him and it starts again). Or into a destroyed bridge to rebuild it, or into a damaged structure of yours or an ally\'s to repair it in full. Either way the Engineer is used up. Ride them in an APC to get them past the defences; the computer does the same.', 'Enemy structures, bridges, battered buildings', 'Everything: keep it out of the fight'],
    harv: ['Finds ore, fills up and drives home to unload, all on its own. It works the field nearest its refinery until every last bit is gone, then the next nearest; at most three trucks share a field. Gems are worth twice as much as ore but never grow back. Under fire it runs home and waits by the refinery until the danger has passed.', '', 'Unarmed: protect it'],
    mcv: ['A Construction Yard on wheels. Drive it anywhere on the map and tap DEPLOY to start a second base, or to rebuild a lost yard. While it is driving it still keeps your side in the fight. Needs a Service Depot.', '', 'Slow and unarmed'],
    fob: ['Drive it to a distant ore field and tap DEPLOY: it unpacks into an Outpost you can build around.', '', 'Unarmed while driving'],
    // Aircraft
    heli: ['A fast gunship with six Hellfire missiles a sortie: armour-piercing, deadly to tanks but poor against infantry. Flies home to rearm. Needs a Tech Center.', 'Tanks, vehicles', 'Infantry, AA Guns, SAM sites, rocket soldiers'],
    tdest: ['An Allied tank hunter with a long high-velocity gun on a low, turretless hull, built once a Tech Center stands. It out-ranges every tank, but with no turret the whole vehicle turns to aim, and its rounds do little to infantry or structures. It cannot hit aircraft.', 'Tanks and other vehicles, from range', 'Infantry, Tesla Coils, aircraft'],
    sentinel: ['A Rebel gun truck with twin machine guns on a turntable and a salvaged dish on a pole. It cuts down infantry, gives aircraft a light flak burst, and shoots down some of the missiles and rockets aimed at units around it (one try every 3 s, 60% of the time; Interceptor Tuning at the Vehicle Works: every 2.2 s, 80%). A support truck, not an anti-aircraft unit or a tank. Needs an Operations Compound.', 'Infantry, incoming missiles and rockets', 'Tanks, buildings'],
    ccar: ['A Soviet command vehicle built on the APC hull, unarmed. DEPLOY it and it raises its radio mast: friendly infantry close by recover 2% of their health a second (one carrier\'s worth, however many are near). It cannot move while deployed; a move order packs it up first. Command Relay at the War Factory widens its reach by 20%.', 'Keeping infantry in the fight', 'Anything: it has no gun'],
    msam: ['A Soviet SAM Site on tracks: four guided missiles on a turning rack and a radar to aim them. It keeps up with the army and covers it from helicopters and jets, and needs no power, but it cannot fire at anything on the ground and is lightly armoured.', 'Helicopters, jets, transports', 'Anything on the ground'],
    ttank: ['A Soviet tank carrying a Tesla coil, unlocked by the Tesla program upgrade at the Tech Center. Its bolt never misses: it kills infantry outright and hurts vehicles badly, but its reach is short and it cannot hit aircraft. Unlike the Tesla Coil it needs no power. Lightly armoured for a tank.', 'Infantry, light vehicles, tanks up close', 'Artillery, helicopters, long-range guns'],
    comanche: ['A stealthy Allied stand-off helicopter, unlocked by the Comanche program upgrade at the Tech Center. It hangs back at the edge of its reach and backs away from anything that closes in. Its chain gun cuts down infantry and light vehicles; its four missiles, fired from bays in its sides, lock on to tanks and Ore Trucks from long range (a second to lock). Once the missiles are spent the gun takes on those too, for little damage. AA Guns and SAM Sites outreach it, so it cannot pick a defended base apart from a distance. Needs a free pad at a Helicopter Base like any helicopter.', 'Tanks and Ore Trucks (missiles), infantry, light vehicles', 'AA Guns, SAM sites, rocket soldiers'],
    chinook: ['An unarmed Allied twin-rotor transport that carries 8 infantry. Select infantry and tap the Chinook: it lands beside them and they climb in. Select it and tap the ground: it flies there, lands, lets them out and flies home (tap the ground while it is empty to park it there). UNLOAD HERE sets them down where it is. Or use Air Assault in the sidebar. If it is shot down, everyone aboard is lost.', 'Moving infantry over water, round defences and to the far side of the map', 'AA defences, rockets, MG Teams'],
    halo: ['An unarmed Soviet heavy transport helicopter that carries 8 infantry, a little tougher and slower than the Chinook. Select infantry and tap the Halo: it lands beside them and they climb in. Select it and tap the ground: it flies there, lands, lets them out and flies home (tap the ground while it is empty to park it there). UNLOAD HERE sets them down where it is. Or use Air Assault in the sidebar. If it is shot down, everyone aboard is lost.', 'Moving infantry over water, round defences and to the far side of the map', 'AA defences, rockets, MG Teams'],
    lst: ['An Allied landing ship. It carries 8 units, soldiers or vehicles: select them and tap the Transport, and they come down to the shore beside it and go aboard. Sail it to another shore and tap UNLOAD HERE: they go ashore on the land nearest it (it must be close to the shore). Or tap UNLOAD AT and then a spot on the map: it sails to the beach nearest that spot and lands them there. If it is sunk, everyone aboard is lost. Unarmed.', '', 'Everything'],
    lcu: ['A Soviet landing barge. It carries 8 units, soldiers or vehicles: select them and tap the Transport, and they come down to the shore beside it and go aboard. Sail it to another shore and tap UNLOAD HERE: they go ashore on the land nearest it (it must be close to the shore). Or tap UNLOAD AT and then a spot on the map: it sails to the beach nearest that spot and lands them there. If it is sunk, everyone aboard is lost. Unarmed.', '', 'Everything'],
    gunboat: ['A fast Allied patrol boat with a deck gun for ships and anything near the shore, and depth charges for submarines. It spots submerged Submarines close by.', 'Submarines, Transports, the shore', 'Destroyers, tanks on the shore'],
    destroyer: ['A big Allied warship. Its missile launcher reaches far inland and also hits aircraft; depth charges for submarines, which it spots close by.', 'Aircraft, the shore, Submarines', 'Submarines in numbers, heavy guns'],
    mbship: ['A heavy Soviet ship that turns its bow to fire four missiles. It sees seven cells but can reach sixteen, so keep a scout near the target. Escort it against aircraft and enemies inside three cells.', 'Shore bases, massed infantry', 'Aircraft, Submarines, Sentinels'],
    cvship: ['A slow Allied ship with three jets. Needs a Tech Center. Order the ship to attack and it sails within 20 cells, then launches its ready jets. Each jet fires three missiles and returns to rearm for 12 seconds. A new order recalls the jets. It carries eight jets, three on the deck and five spare. A lost jet is replaced from the spares in 12 seconds. When they run out, tap a Naval Yard: the ship pulls up along a free side and takes on a new jet every 8 seconds, free. Keep an escort close by as the ship has no weapons of its own.', 'Shore positions, inland structures, surface ships', 'Submarines, aircraft, anti-air defences'],
    sub: ['A Soviet attack submarine. Submerged it cannot be seen or hit except by depth charges, until it fires (it comes up for a few seconds) or an enemy Gunboat, Destroyer or shipyard is close by. Its torpedoes hit only ships and structures in the water.', 'Ships, Naval Yards', 'Gunboats, Destroyers'],
    hind: ['An armoured Soviet gunship whose chain gun tears through infantry, with twelve bursts a sortie.', 'Infantry, light vehicles', 'AA defences, rockets'],
    jet: ['Styled after the F-15E Strike Eagle: two ground-attack missiles, two air-to-air missiles (fired at ground targets too once the others are spent), three cannon gun runs and two bursts of flares per sortie.', 'Structures, aircraft, infantry', 'SAM sites, flak, rockets'],
    // Since 2026.12.12.1: secondary income, General Rank specialists, and the Rebels
    supplypad: ['Allied secondary income. A cargo plane brings a $500 crate to the pad every 50 s; the timer stops while you are short of power, and a plane shot down on the way brings nothing. Each pad pays on its own, with no limit on how many you build.', '', 'AA on the cargo plane\'s way in, raids'],
    sigbureau: ['Soviet secondary income. Lets the Barracks train Signals Operators, up to 4 for each Bureau, whose field terminals earn credits while your side has power.', '', 'Losing it stops every terminal'],
    sigop: ['An unarmed Soviet radio operator. Left standing still, they set up a field terminal in a few seconds and earn $2.50 a second while you have a Signals Bureau and power; moving packs it up. Up to 4 for each Signals Bureau.', '', 'Everything: keep them out of the fighting'],
    rbat: ['A Soviet truck with a rack of six rockets, rippled at structures every 9 s. A little shorter-ranged than the V2 but a spread salvo instead of one big hit. Trained once you spend a General Rank point on Rocket Battery Doctrine (rank 3), and needs the Radar Dome and Tech Center.', 'Structures, defences, groups', 'Anything that reaches it'],
    ops: ['The Rebels\' tech building, in place of the Radar Dome. It gives no radar (that is the Radar Truck), but opens the Mortar Truck and the Trade Depot, and the Vehicle Works research: Workshop Reinforcement, Salvage Repairs, Radar Sweep and the Auxiliary Rocket Rack. Uses no power.', '', 'Losing it stops new research (finished research is kept)'],
    route: ['A dug-in tunnel mouth with a machine gun on its roof. Every tunnel you build opens on one shared underground network. Select infantry or vehicles and click a tunnel: they go in. Select a tunnel and open TUNNEL n/10 to see who is underground (health, rank, places) and bring them out there, one at a time or EVACUATE ALL HERE, at any of your tunnels, after at least 3 s underground. The network holds 10 places (infantry 1, vehicles 2, Scrapjaws and Sandstorm Launchers 3; 16 with Expanded Network). Their reload goes on while they travel. If the exit is blocked they wait underground (EXIT OBSTRUCTED); if a tunnel is destroyed its queue stays underground; if your last tunnel falls, everyone underground is lost. Build it on any ground you have uncovered, 10 cells or more from enemy structures. At most 4. No power. Ore Trucks, MCVs, Outposts and transports cannot go in. Research at the tunnel: Expanded Network, Heavy Gun Mount, Fortified Entrances.', 'Infantry and light vehicles (its gun); moving your army unseen', 'Tanks, artillery'],
    tradedepot: ['Rebel secondary income: $250 every 25 s. No power, aircraft or trucks needed. Each depot pays on its own, with no limit on how many you build.', '', 'Raids'],
    remp: ['The Rebels\' only defence: a camouflaged, sandbagged pit with three Rocket Crews who fire their rockets at ground targets and aircraft from further than they could in the open. The enemy cannot see it until it fires, is hit, or a ground unit comes close. No power.', 'Vehicles, aircraft', 'Artillery, infantry in numbers'],
    militia: ['Cheap, quick to train and a little faster than Rifle Infantry, with less health and a light carbine that fires short bursts. A Militiaman who stands still for 3 s sees 2 cells further: the Rebels\' eyes on a map they have no Radar Dome for.', 'Infantry, scouting', 'Tanks, flame, grenades'],
    rcrew: ['The Rebels\' anti-armour soldier: the Rocket Soldier\'s rocket for less, but frailer, with a shorter, weaker shot at aircraft.', 'Tanks, vehicles, helicopters', 'Infantry'],
    salvager: ['A Rebel with a pistol and a toolbag who claims abandoned vehicles for your side. Trained once you spend a General Rank point on Vehicle Seizure (rank 3), in battles with abandoned vehicles on the map.', 'Abandoned vehicles', 'Everything'],
    skirm: ['A fast Rebel machine-gun truck: quicker and cheaper than the Ranger, with less armour. For scouting and running down infantry and escorts, not for a stand-up fight. Its gun also hits helicopters.', 'Infantry, helicopters, Ore Truck escorts', 'Tanks, defences'],
    scrapjaw: ['The Rebels\' tank: a compact tracked hull with a turning turret and a short cannon. Heavy armour; it takes 3 places in the Tunnel Network. With the Auxiliary Rocket Rack research (Vehicle Works, needs the Operations Compound) it also carries a slow-reloading rocket for vehicles and structures (40 damage every 8 s).', 'Vehicles, structures', 'Rocket Soldiers, heavier tanks in numbers'],
    mortar: ['Cheap early Rebel artillery: lobs mortar rounds in a high arc, shorter-ranged and lighter than Artillery or the V2, but with no Tech Center. After each round it drives half again as fast for 4 s, so it can fire and get out before the reply lands. Fragile: give it an escort. Needs the Operations Compound.', 'Infantry, defences, anything standing still', 'Anything that reaches it'],
    sandstorm: ['A Rebel missile truck with one big sand-coloured missile on a scrap erector. It has to stop and raise the missile (3 s) before it fires and pack up (2 s) before it moves, reloads for 13 s, and cannot hit anything closer than about 6 cells: it backs off first. The missile is less accurate than a V2 but its blast is wider and sets infantry on fire. Sentinels can shoot it down. Light armour. Needs the Operations Compound and a Service Depot.', 'Massed infantry, light vehicles, defences from long range', 'Anything that gets close, Sentinels and fast raiders'],
    mob: ['A Rebel squad: one order brings 5 fighters, one selection, each moving and shooting on its own. Out of a fight (8 s with nobody hit or shooting) and with 2 or more left, the squad recruits one more every 18 s, up to 10; with one left it never grows again. The squad shares one veterancy. Old rifles for infantry, fire bottles thrown at vehicles and buildings. Packed together, they take more from blasts. Arm the Uprising at the Barracks: 25% more damage. Needs the Operations Compound.', 'Infantry, buildings, light vehicles', 'Machine guns, flame, artillery, grenades'],
    rtruck: ['An unarmed truck that gives the Rebels their minimap: while one is alive, you have radar, with no power and no dome. Lose the last one and the radar goes dark until you build another. While it is in the Tunnel Network you have no radar.', '', 'Raids: keep it out of sight'],
    mig: ['A fast Soviet delta-wing fighter with missiles for ground and air targets (the air-to-air pair also strikes the ground), a cannon for strafing runs and flares.', 'Structures, aircraft, infantry', 'AA Guns, rockets'],
  };
  const WEAPON = {
    rifle: 'Rifle (small splash)', grenadier: 'Grenades (arcing, splash)', rocket: 'Dragon rockets; RedEye missiles (air)', hmg: 'Heavy machine gun (sets up to fire; hits helicopters, not jets)', sniper: 'Scoped rifle (one shot, long range)', spec: 'Assault rifle; demolition charges (structures); smoke grenades', flamer: 'Flamethrower (short range, splash; may explode on death)', pilot: 'Pistol', technician: 'Pistol',
    ranger: 'Machine gun (hits helicopters, not jets)', apc: 'Heavy machine gun (hits helicopters, not jets)', btr: 'Heavy machine gun (hits helicopters, not jets)', ltank: 'Light cannon', mtank: 'Cannon', tdest: 'Long-range anti-tank gun', htank: 'Twin cannons', msam: 'Surface-to-air missiles (aircraft only)', sentinel: 'Twin machine guns; light flak at aircraft; shoots down missiles', ccar: 'None (heals infantry when deployed)', mammoth: 'Twin cannons + anti-air missile pods',
    arty: 'Howitzer (arcing, splash)', v2rl: 'V2 rocket (arcing, huge splash)', ttank: 'Tesla bolt (ground only)', heli: 'Hellfire missiles (anti-armour)', hind: 'Chain gun', comanche: '20 mm chain gun; 4 missiles (tanks and Ore Trucks, lock-on)', chinook: 'None (carries 8 infantry)', halo: 'None (carries 8 infantry)',
    lst: 'None (carries 8 soldiers or vehicles)', lcu: 'None (carries 8 soldiers or vehicles)', gunboat: 'Deck gun; depth charges (submarines)', destroyer: 'Missiles (ground and air); depth charges (submarines)', cvship: 'Three Carrier Jets with high-explosive missiles (ground and surface targets)', sub: 'Torpedoes (ships and structures in the water)',
    mbship: 'Four siege missiles (ground and surface targets, 3 to 16 cells)',
    jet: 'Missiles (ground and air), cannon', mig: 'Missiles (ground and air), cannon',
    militia: 'Carbine (short bursts)', rcrew: 'Rockets; anti-aircraft rockets', salvager: 'Pistol', sigop: 'None (earns credits)',
    skirm: 'Machine gun (hits helicopters, not jets)', sandstorm: 'Ballistic missile (arcing, wide burning blast, 6-cell dead zone)', mob: 'Old rifles; fire bottles (vehicles and buildings)', sentinel: 'Twin machine guns; light flak at aircraft; shoots down missiles', scrapjaw: 'Cannon; rocket rack (with the research)', mortar: 'Mortar (arcing, splash)', rbat: 'Six rockets, rippled (splash)', rtruck: 'None (gives radar)',
    remp: 'Rockets, ground and air (three Rocket Crews)', route: 'Machine gun (ground only)',
    pillbox: 'Machine gun', turret: 'Cannon', aagun: 'Flak (aircraft only)', ftur: 'Flamethrower', tesla: 'Tesla bolt', sam: 'SAM missiles (aircraft only)',
  };
  const POWER_TEXT = {
    barrage: 'After a 3 s warning, artillery shells fall across the marked area: 12, 18 or 24 shells by tier. Everything in the ring is hit, your own units too.',
    saturate: 'After a 5 s warning, 60 shells fall on a wide area over 20 s: time to get out.',
    erepair: 'Your vehicles round the spot mend over 6 s: 30%, 45% or 60% of their health by tier.',
    suppress: 'After a 3 s warning, the enemy defences you know of round the spot stop firing for 12 s.',
    fieldshop: 'Your vehicles round the spot mend 30% of their health over 15 s.',
    tunnel: 'Militia come up out of the tunnel you pick after a short cue: 2, 3 or 4 by tier. They take no places in the network. Needs a Tunnel Network; shows greyed (NEEDS TUNNEL) until you have one.',
    fwdexit: 'Opens a temporary tunnel for 45 s where you choose (ground you have uncovered, away from enemy structures), open on your Tunnel Network: bring units out of it, or send them in. It can be destroyed and you cannot build round it. Needs a Tunnel Network.',
    screen: 'Hides up to 4 of your units near the spot for 5 s, until they fire.',
    spy: 'A fast reconnaissance plane reveals a wide area around the target. It reveals nothing on the way there, but anything that fires at it gives away where it stands.',
    para: 'A transport drops a squad of ten infantry by parachute wherever you choose (two transports, twenty soldiers, with the Tech Center\'s Airborne division upgrade).',
    bomb: 'A bomber carpet-bombs a strip of ground along its flight path.',
    sweep: 'Rebels, after the Vehicle Works research Radar Sweep, while a Radar Truck is alive: sweep a 6-cell circle anywhere, for your side and allies only. Live sight for 5 s: units there are seen as they move. Exploration is permanent: the ground and buildings stay mapped afterwards, shown as last seen. 90 s cooldown for the whole side, paused while no Radar Truck is left.',
    cas: 'Needs the Tech Center upgrade Close air support I (and an Airfield). A-10 Warthogs (Allies) or Su-25 Frogfoots (Soviets) fly in on the area you pick and make two runs over it: on the way in each fires two long-range guided anti-tank missiles (AGM-65 Maverick on the Warthog, Kh-29L on the Frogfoot, 560 px reach) at vehicles there (then defences and other buildings), then strafes the best target ahead with its 30 mm anti-tank cannon. Deadly to tanks. One plane, two with Close air support II, three with III. They can be shot down: if every plane is lost, the power takes 6 minutes to recharge instead of 4.',
  };

  // --- Helpers ---------------------------------------------------------------------
  const side = (d) => (d.factions.length >= 2 ? 'both' : d.factions[0] || 'none');
  const badge = (s) => s === 'both' ? '<span class="fm-side both">Both sides</span>' : s === 'allies' ? '<span class="fm-side allies">Allies</span>' : s === 'soviets' ? '<span class="fm-side soviets">Soviets</span>' : s === 'rebels' ? '<span class="fm-side rebels">Rebels</span>' : '<span class="fm-side none">Special</span>';
  const cells = (px) => `${Math.round(px / CELL * 2) / 2} cells`;
  const speed = (d) => d.cls === 'inf' ? 'On foot' : d.fly === 'jet' ? 'Jet' : d.speed <= 32 ? 'Very slow' : d.speed <= 42 ? 'Slow' : d.speed <= 56 ? 'Medium' : d.speed <= 100 ? 'Fast' : d.speed <= 160 ? 'Very fast' : 'Jet';
  const armor = (d) => ({ inf: 'Infantry', light: 'Light', heavy: 'Heavy', air: 'Aircraft' }[d.armor] || 'Structure');
  const nameOf = (t, f) => { const d = defOf(t); return (f && d.names && d.names[f]) || d.name; };   // (a faction's own name: the Rebels' Vehicle Works)
  const req = (list, f) => list && list.length ? list.map((t) => nameOf(t, f)).join(', ') : '';
  const genName = (id) => { for (const l of Object.values(GEN_TREE)) { const n = l.find((x) => x.id === id); if (n) return n.name; } return id; };
  const pic = (type, faction) => {
    try { return `<img class="fm-pic" alt="" src="${cameoURL(type, faction)}">`; } catch (e) { return '<div class="fm-pic"></div>'; }
  };
  const stat = (k, v) => (v === '' || v === undefined ? '' : `<dt>${k}</dt><dd>${v}</dd>`);

  function entry(type) {
    const B = BUILD_DEFS[type], d = B || UNIT_DEFS[type], s = side(d), t = TEXT[type] || ['', '', ''];
    const faction = FACTIONS[s] ? s : (window.__fmFaction || 'allies');
    const w = d.weapon, w2 = d.weapon2;
    let rows = stat('Cost', d.cost ? `$${d.cost}` : 'Free') + stat(B ? 'Strength' : 'Armour', B ? `${d.hp}` : `${armor(d)}, ${d.hp}`);
    if (B) {
      rows += stat('Power', d.power > 0 ? `+${d.power}` : d.power < 0 ? `${d.power}` : '0');
      rows += stat('Size', `${d.w} x ${d.h}`);
      rows += stat('Needs', req(d.req.filter((r) => r !== 'cy'), s === 'rebels' ? 'rebels' : null) || (type === 'cy' ? '' : 'Construction Yard'));
    } else {
      rows += stat('Speed', speed(d));
      const f = s === 'rebels' ? 'rebels' : null;
      rows += stat('Built at', d.producer ? nameOf(d.producer, f) : '');
      rows += stat('Needs', [d.upgrade ? `${UPGRADES[d.upgrade].name} (Tech Center upgrade)` : req(d.req, f), d.gen ? `General Rank: ${genName(d.gen)}` : ''].filter(Boolean).join('; '));
    }
    if (w || WEAPON[type]) {
      rows += stat('Weapon', WEAPON[type] || '');
      if (w) rows += stat('Range', w2 && w2.range > w.range ? `${cells(w.range)}, ${w2.tanksOnly ? 'missiles' : 'air'} ${cells(w2.range)}` : cells(w.range));
    }
    const strong = t[1] ? `<p class="fm-vs"><b>Strong against:</b> ${t[1]}</p>` : '', weak = t[2] ? `<p class="fm-vs"><b>Weak against:</b> ${t[2]}</p>` : '';
    return `<article class="fm-entry">
      <div class="fm-head">${pic(type, faction)}<div><h3>${d.name}</h3>${badge(s)}</div></div>
      <dl class="fm-stats">${rows}</dl>
      <p>${t[0]}</p>${strong}${weak}
    </article>`;
  }
  const entries = (types) => `<div class="fm-grid">${types.filter((t) => defOf(t)).map(entry).join('')}</div>`;
  function powers() {
    const f = window.__fmFaction || 'allies';
    // (who has it: the Airfield powers for the Allies and Soviets, General Rank powers by faction, Radar Sweep by research)
    const who = (k, p) => { const fac = p.fac || p.rfac; return fac ? badge(fac).replace('</span>', p.rfac ? ' research' : ' General Rank') + '</span>' : '<span class="fm-side both">Airfield power</span>'; };
    const base = (p) => p.needs === 'route' ? 'A Tunnel Network' : p.needs === 'radar' ? 'A Radar Truck' : p.needs ? nameOf(p.needs, p.fac === 'rebels' ? 'rebels' : null) : p.fac ? '' : 'Airfield';
    const node = (k) => { for (const l of Object.values(GEN_TREE)) { const n = l.find((x) => x.power === k && !x.base); if (n) return `General Rank ${n.rank}: ${n.name}`; } return ''; };
    return `<div class="fm-grid">${Object.entries(POWERS).filter(([k]) => POWER_TEXT[k]).map(([k, p]) => `<article class="fm-entry">
      <div class="fm-head">${pic('pw:' + k, f)}<div><h3>${p.name}</h3>${who(k, p)}</div></div>
      <dl class="fm-stats">${stat('Recharge', `${p.charge} s`)}${stat('Charges with', base(p))}${p.upgrade ? stat('Needs', `${UPGRADES[p.upgrade].name} (${p.rfac ? 'Vehicle Works research' : 'Tech Center upgrade'})`) : stat('Unlock', p.fac ? node(k) : '')}</dl><p>${POWER_TEXT[k]}</p></article>`).join('')}
      ${TRANSPORTS ? `<article class="fm-entry"><div class="fm-head">${pic('as:assault', f)}<div><h3>Air Assault</h3><span class="fm-side both">Transport helicopter</span></div></div>
      <dl class="fm-stats">${stat('Needs', 'A free Chinook or Halo, 4+ idle infantry by a Barracks')}</dl><p>Shows in the sidebar once you have a transport helicopter. Tap it, then tap where the troops should land. A free transport flies to your Barracks, picks up to 8 idle infantry from beside it (as even a mix of kinds as you have, no Engineers), lands them where you tapped and flies home. No recharge: it is ready again as soon as a transport is free. The computer uses it too on Normal and Hard.</p></article>` : ''}</div>
      <p>Each power charges only while you have what it charges with (an Airfield, a Radar Dome, a Vehicle Works, a Tunnel Network, a Radar Truck), at half speed on low power. General Rank powers appear once you spend a point on them. Tap one when it shows READY, then tap the target (on touch screens tap again or press LAUNCH to confirm). The planes reveal nothing along their way in. AA Guns and SAM sites can shoot them down, but every gun or missile site that fires at one shows up on your map.</p>`;
  }

  // --- The pages ---------------------------------------------------------------------
  const PAGES = [
    { ch: 'Contents', title: '', html: () => `
      <div class="fm-cover">
        <p class="fm-stamp">Restricted</p>
        <h2>Red Horizon</h2>
        <p class="fm-sub">Field Manual for Allied, Soviet and Rebel Commanders</p>
        <ol class="fm-toc">${CHAPTERS.slice(1).map((c) => `<li><button type="button" data-goto="${c.page}">${c.name}</button><span>${c.page + 1}</span></li>`).join('')}</ol>
      </div>` },
    { ch: 'Basics', title: 'Your Mission', html: () => `
      <p>Destroy every enemy <b>production building</b> on the island to win: each Construction Yard, Barracks, War Factory, Helicopter Base and Airfield. A Mobile Construction Yard still on the move keeps its side in the fight too, so hunt it down. Lose all of yours and the mission is over. Refineries, power, defences, Service Depots and Outposts do not count.</p>
      <h4>Building a base</h4>
      <p>You start with a <b>Mobile Construction Yard</b> and a small escort (four infantry and two tanks). It is selected when the battle begins: tap DEPLOY to set up your base where it stands, or drive it somewhere better first. Nothing can be built until it is deployed.</p>
      <p>The left column of the sidebar builds structures, the right column builds units. When a structure is READY, tap the map to place it (it must touch your base: within 6 cells of your buildings, or 8 of an Outpost, and stand on level ground: a hilltop is fine if it is flat, a slope is not; the outline turns red where the ground is not level). Mobile Outposts and Construction Yards unpack only on level ground too. A good start: <b>Power Plant</b>, then <b>Ore Refinery</b>, then <b>Barracks</b> and <b>War Factory</b>.</p>
      <h4>Money</h4>
      <p>Credits come from ore. Every refinery brings an Ore Truck that works on its own; ore fields grow back slowly and spread onto open ground beside them, so fields left alone slowly get bigger. In team games ground that has just been mined rests for 40 seconds before it grows back, so the fields by your base run down and it pays to send trucks further out. Purple <b>gems</b> are worth twice as much but never regrow. Far-off fields are best worked from an <b>Outpost</b>: drive a Mobile Outpost there and deploy it.</p>
      <p><b>Secondary income</b> pays beside your ore, with no limit on how many you build: the Allies' <b>Supply Drop Pad</b> ($500 every 50 s by cargo plane), the Soviets' <b>Signals Bureau</b> (Signals Operators earn $2.50 a second each while standing still) and the Rebels' <b>Trade Depot</b> ($250 every 25 s).</p>
      <h4>Power</h4>
      <p>Each structure draws power. If demand passes supply your base runs on low power: production slows, the radar goes offline and every defence except the Pillbox and Flame Tower goes dark (Gun Turrets, AA Guns, Tesla Coils, SAM Sites). Build more Power Plants before that happens.</p>
      <h4>Radar</h4>
      <p>You start without radar. Build a <b>Radar Dome</b> to switch on the minimap, then tap it to jump the view. The Rebels have no Radar Dome: a living <b>Radar Truck</b> gives them the minimap, and they need no power at all.</p>` },
    { ch: 'Basics', title: 'Team Battles', html: () => `
      <p>A <b>2 v 2</b> skirmish puts you and a computer ally against two computer commanders. Online, the room's leader picks <b>1 v 1</b>, <b>2 v 2</b> (four players) or <b>2 v AI</b> (the two of you against two computer commanders), and friends join with the room code.</p>
      <h4>Allies</h4>
      <p>Your ally's units and structures show on your map and your minimap, and you see whatever they have uncovered. You cannot command your ally's forces, and your units never fire on them.</p>
      <h4>Winning</h4>
      <p>The <b>ALLY</b> button, next to Auto Attack, sends every idle ground unit to guard an ally's base, and new units follow. When that base is attacked they go for the raiders. Press ALLY again to stop sending new units (the ones already there stay and defend), and <b>RETURN</b> to bring them all home, with every unit and aircraft out attacking (Auto Attack goes off). A computer ally helps defend your base on its own (Normal and Hard).</p>
      <p>The <b>GIVE</b> button sends credits to an ally: pick 500, 1000 or 2500, or type another amount (more than you have sends everything you have). Only allies still in the battle can receive them, and a computer ally never gives or asks.</p>
      <p>If two teammates play the same faction, the second one's units and buildings are drawn in a second colour (green Allies, amber Soviets).</p>
      <p>A side that loses every production building and Mobile Construction Yard is out; its remaining units fight on. The battle ends when only one team has a side still in it. If a player leaves an online team battle, the computer takes over their side.</p>` },
    { ch: 'Basics', title: 'Controls', html: () => `
      <table class="fm-table">
        <tr><th></th><th>Touch</th><th>Mouse and keyboard</th></tr>
        <tr><td>Select</td><td>Tap a unit; double-tap for all of that type on screen</td><td>Click; double click</td></tr>
        <tr><td>Select a group</td><td>Hold, then drag (or toggle the box button and drag)</td><td>Drag a box</td></tr>
        <tr><td>Move / attack</td><td>Tap the ground / an enemy</td><td>Right click the ground / an enemy (a transport, depot, ore field or building for its own action). Options, Mouse: legacy puts orders back on the left button</td></tr>
        <tr><td>Orders</td><td colspan="2">ATTACK, GUARD and STOP on the bar that shows your selection (see Your Army in Battle)</td></tr>
        <tr><td>Deselect</td><td>The ✕ button</td><td>Left click empty ground or ${KB('cancel')} (legacy mouse: right click)</td></tr>
        <tr><td>Smart Area Attack: the selected units share out the enemies in a box, each on what it hits hardest</td><td>(computers only)</td><td>Drag with the right button over the enemies; ${KB('cancel')} while dragging calls it off</td></tr>
        <tr><td>Build</td><td>Tap an icon; when READY tap the map, then tap the ghost again</td><td>Click the icon, then the map</td></tr>
        <tr><td>Veterancy</td><td colspan="2">A unit is promoted when it has destroyed 2, 4, 8 and 16 times its own cost (gold chevrons beside it). Each rank hits harder (+5, 10, 20, 30%), takes less damage (-5, 10, 15, 25%), reloads faster (5, 10, 15, 25%) and moves faster on the ground (+5, 10, 20, 40%) and shoots further (+5, 10, 15, 20%). The Missile Battleship stays at 16 cells. The fourth rank is Elite (a gold star): it also repairs itself when out of the fight. Structures and Ore Trucks earn no ranks</td></tr>
        <tr><td>Rally point</td><td colspan="2">Select a Barracks or War Factory, tap RALLY, then tap the map: its new units go there (NO RALLY clears it). Without one, new units wait beside the base that made them, so an Outpost's units stay at the Outpost</td></tr>
        <tr><td>Primary building</td><td>Double-tap a Barracks or War Factory, or select it and tap PRIMARY</td><td>Double click, or PRIMARY</td></tr>
        <tr><td>Cancel production</td><td>Hold the icon</td><td>Right click the icon</td></tr>
        <tr><td>Scroll</td><td>Drag, or tap the radar</td><td>${KB('panUp')}, ${KB('panLeft')}, ${KB('panDown')}, ${KB('panRight')} (up, left, down, right; Scroll speed in Options: Slow, Normal, Fast; ${KB('speed')} switches it); rest the pointer at the edge of the battlefield (Edge scroll in Options); hold the middle mouse button and drag; click or drag on the radar</td></tr>
        <tr><td>Zoom</td><td>Pinch</td><td>Mouse wheel (zooms toward the pointer)</td></tr>
        <tr><td>Home</td><td></td><td>${KB('home')} centres the view on your Construction Yard</td></tr>${typeof Keys === 'object' && Keys.NEW ? `
        <tr><td>Order keys</td><td></td><td>${KB('stop')} Stop, ${KB('guard')} Guard, ${KB('amove')} Attack move (the selected units, or every unit with none selected), ${KB('span')} Attack ground, ${KB('dropat')} Unload at, ${KB('selScreen')} selects every unit on screen. Stop, Guard, Attack ground and Unload at work when that button is on the selection bar</td></tr>
        <tr><td>Control groups</td><td></td><td>Ctrl + 1 to 9 keeps the selection as that group; 1 to 9 selects it again (units lost since are left out); press it twice quickly to go to the group</td></tr>
        <tr><td>Attack alerts</td><td></td><td>${KB('alert')} goes to the latest attack on your base or forces; press it again to go round the others still going on (with none, the last losses). Click an attack's ping on the radar to go there</td></tr>
        <tr><td>Change keys</td><td></td><td>Options → Controls: every key, and the mouse. Signed in, your keys go with your account</td></tr>` : ''}
        <tr><td>Cursor</td><td></td><td>Over the battlefield the pointer shows what a click will do: an arrow (select), green chevrons (move), a red crosshair (attack), an Ore Truck (harvest that ore), a crosshair laid flat on the ground (attack ground), a green arrow onto the ground (unload there) or a crossed circle (that order cannot be given). ATTACK, ATTACK GROUND and UNLOAD AT carry the same pictures, and stay lit while they wait for your click. Orders flash on the map: green chevrons for a move, red brackets on what you attack</td></tr>${PCT ? `
        <tr><td>Test fight</td><td></td><td>PC test build: ${KB('testFight')} starts a battle of 20 against 20 in the middle of the screen</td></tr>` : ''}
        <tr><td>Pause</td><td>The Options tab</td><td>${KB('pause')}</td></tr>
        <tr><td>Quit a mission</td><td colspan="2">Pause, then tap Quit mission twice</td></tr>
      </table>
      <p>Select one of your structures to <b>repair</b> it (costs credits and takes about a minute; a quarter of the speed while under fire) or <b>sell</b> it. Select a Mobile Outpost and tap <b>DEPLOY</b> to unpack it.</p>` },
    { ch: 'Basics', title: 'Your Army in Battle', html: () => `
      <h4>Auto Attack</h4>
      <p>New units spread out to open ground around your base and guard it: where they stand is up to chance, so move them to cover the approaches you care about. <b>Auto Attack</b> starts off, and can only be switched on once you have uncovered an enemy building: units sent to attack only go after buildings you have found, so scout first. Switch it on and every idle unit heads out at once, each at its own top speed, fighting whatever it meets on the way; after that, new units go out 10 at a time. The AUTO button shows how many are waiting.</p>
      <p>In a team battle, AUTO opens a list of the enemy sides by name and colour: pick which one to attack (only those whose base you have found), or <b>Nearest enemy</b> to leave it to your units. A stripe in that enemy's colour shows on the button. Units still fight anyone they meet on the way. On Normal and Hard the computer picks its target too: near, weak, and whoever its allies are already attacking.</p>
      <p>On Normal and Hard each computer opponent has its own style, which it keeps for the whole battle: a <b>rusher</b> attacks early and often with smaller waves, a <b>turtle</b> builds more defences, walls its base in concrete with a gate on each side and waits for one big push, a <b>raider</b> splits into squads, goes for refineries and power and sends more air strikes, and a <b>balanced</b> one does a bit of everything (and walls its base in later, once it is rich). Computers on the same team never share a style, so their attacks come at different times. Later in the battle most of them (rushers less often) send a Mobile Construction Yard to a rich ore field on their side of the map and build a second base there: refineries, power, a Barracks, a War Factory and guns. You are not told which is which.</p>
      <h4>Orders</h4>
      <p><b>ATTACK</b> sends ground units after the nearest enemy building you have found, fighting whatever they meet; aircraft fly one strike and come home. <b>GUARD</b>: tap it, then the area to hold. The ring shows how far your units will go after enemies (Artillery and V2 launchers fire as far as they can shoot at anything in view), and they hold the area until you give another order, ignoring Auto Attack and calls for help. <b>STOP</b> drops every order: units go back to waiting around the base, aircraft to their pad.</p>
      <p>Tapping an enemy is a direct order: your units go for that target and nothing else, even if they come under fire on the way. Units guarding or attacking on their own turn on whoever shoots at them.</p>
      <p><b>Walls and gates</b> are at the end of the structures column once you have a Barracks (Sandbags for the Allies, Barbed Wire for the Soviets; the Rebels build no walls: $${WALLS.sandbag.cost} and $${WALLS.wire.cost} a piece) or a War Factory (Concrete Wall, $${WALLS.concrete.cost} a piece, and the Gate, $${WALLS.gate.cost}). Tap one, tap where the line starts and where it ends near your base, then <b>BUILD</b>: you pay for each piece that can stand, up to ${WALL_LINE_MAX} in a line. Sandbags and concrete stop everything on the ground. Infantry right behind your side's Sandbags take a third less damage from fire coming over them, and infantry defending the base go behind any Sandbags in reach of the raiders. Barbed Wire stops infantry only; vehicles drive through and flatten it. A Gate is three cells wide, bought as one: tap where its middle goes (it turns to fit a gap in your wall; tap the same spot again to turn it). You can also put it straight onto your own wall: it lies along the wall and replaces those pieces, giving back half their price. Its barrier sinks into the ground for you and your allies and nobody else, and the whole Gate has one health. Nothing shoots a wall unless ordered to: select your units and tap an enemy wall or gate (or use ATTACK GROUND). Units on Auto Attack that find the way walled off, or only a long way round, shoot their own way through. To take down a piece of your own, tap it twice with nothing selected; you get half its price back.</p>
      <p><b>ATTACK GROUND</b>: tap it, then a spot. Your units fire at that spot until you give another order. On some maps (Twin Lakes) the bridges can be destroyed this way: tap a bridge and they fire on that span until it falls, taking whatever stands on it into the water. Nothing shoots a bridge unless ordered to. To rebuild one, select an <b>Engineer</b> and tap the destroyed span.</p>
      <p><b>Village houses</b> (Crossroads Village): a new village every battle. Houses belong to nobody and block the way like any building. Shells, rockets and blasts landing beside them wear them down, and ATTACK GROUND on a house brings it down on purpose. A fallen house leaves rubble anyone can cross, opening a new way through.</p>
      <p><b>Garrisons</b>: select infantry and tap a house to send them in (3 to 6 soldiers, 10 in the church; one side at a time). Inside they fire from the windows a cell further than usual, and the house takes the hits: they suffer only a third. Tap a house you hold to select its garrison; EXIT, or any other order, brings them out. When a house falls its garrison is thrown into the street, hurt. Grenadiers, artillery, V2s and tanks are the answer to a held house. The computer holds two or three houses on Normal and Hard.</p>
      <h4>Defending</h4>
      <p>Units waiting near your base turn on any raiders inside it, paratroopers included, or on anything shooting your Ore Trucks, then go back to their posts when it is quiet again. Only as many go as the fight needs, and jets and helicopters go first; ground units make up the rest.</p>
      <h4>Aircraft</h4>
      <p>New helicopters and jets wait on their pad; with Auto Attack on, helicopters take off as soon as they are built, attack on their own and fly home to rearm. Helicopters pick what their weapon is made for when it is in sight: Hinds go for infantry, Apache helicopters for tanks and vehicles, and they switch as soon as one turns up. Jets fly one wave each time you switch Auto Attack on: they strike, fly home and wait on their pad until you switch it on again (jets built meanwhile wait too). An aircraft that is shot at turns on the shooter, and one parked on its pad takes off to fight. Badly damaged aircraft come home and wait on their pad until repaired. Jets drop flares when a missile closes in, which can pull it off course. Fighters waiting on the Airfield scramble on their own when enemy aircraft come over your base, and jets with nothing left to hit fly home. A pilot shot down bails out and runs home; get them back to any of your structures for a $100 bonus.</p>
      <h4>Infantry under fire</h4>
      <p>Soldiers go prone when shot at: they take half damage, shoot from the ground and crawl (slower than walking) if they have to move. A few seconds after the shooting stops they get back up.</p>
      <h4>Expansions</h4>
      <p>Outposts and outlying refineries are fair game: one auto-attack wave in three raids the ones you have found, and the computer raids yours.</p>` },
    { ch: 'Structures', title: 'Base and Economy', html: () => entries(['cy', 'power', 'apower', 'refinery', 'outpost', 'dome', 'tech', 'supplypad', 'sigbureau']) },
    { ch: 'Structures', title: 'Production', html: () => entries(['barracks', 'factory', 'depot', 'helipad', 'airfield', 'navyard', 'subpen']) },
    { ch: 'Structures', title: 'Defences', html: () => entries(['pillbox', 'turret', 'aagun', 'ftur', 'tesla', 'sam']) },
    { ch: 'Infantry', title: 'Infantry', html: () => entries(['rifle', 'grenadier', 'rocket', 'hmg', 'sniper', 'flamer', 'spec', 'engineer', 'technician', 'pilot', 'sigop']) },
    { ch: 'Vehicles', title: 'Armour', html: () => entries(['ranger', 'apc', 'btr', 'ltank', 'mtank', 'tdest', 'htank', 'ttank', 'mammoth', 'msam', 'ccar']) },
    { ch: 'Vehicles', title: 'Support Vehicles', html: () => entries(['arty', 'v2rl', 'rbat', 'harv', 'fob', 'mcv']) },
    { ch: 'Aircraft', title: 'Aircraft', html: () => entries(['heli', 'comanche', 'hind'].concat(TRANSPORTS ? ['chinook', 'halo'] : [], ['jet', 'mig'])) },
    { ch: 'Ships', title: 'Ships', html: () => `<p>Ships move only on open water: lakes and rivers, and under bridges. Ordered onto land, a ship goes to the nearest water. Gunboats, Destroyers and Missile Battleships fire on targets within reach of the water. Aircraft Carrier jets can fly inland. Send a spotter to keep enemy units in sight. You can also order a strike on a structure you have seen before. Select the carrier to see how many jets are ready.</p>` + entries(['lst', 'lcu', 'gunboat', 'destroyer', 'cvship', 'sub', 'mbship']) },
    { ch: 'Powers', title: 'Support Powers', html: powers },
    { ch: 'Rebels', title: 'The Rebels', html: () => `
      <p>The third faction: cheap, fast forces that move out of sight. Pick them in Skirmish, or online on the game server (a phone-to-phone room offers the Allies and Soviets only).</p>
      <h4>No power, no Radar Dome</h4>
      <p>Rebel structures and defences run without power, and their Ore Yard and Barracks need only the Field Headquarters. Their radar is the <b>Radar Truck</b>, built at the Vehicle Works: while one is alive you have the minimap. Militia standing still see further.</p>
      <h4>Tech: the Operations Compound</h4>
      <p>With a Vehicle Works, build the <b>Operations Compound</b> ($${BUILD_DEFS.ops.cost}). It opens the Mortar Truck, the Trade Depot and the Vehicle Works research (Workshop Reinforcement, Salvage Repairs, Radar Sweep, Auxiliary Rocket Rack).</p>
      <h4>Tunnel Network</h4>
      <p>Every <b>Tunnel Network</b> you build opens on one shared network underground. Select infantry or vehicles and click a tunnel to send them in; select any tunnel and open its panel (TUNNEL n/10) to bring them out there, one by one or all at once. 10 places (infantry 1, vehicles 2, Scrapjaws and Sandstorm Launchers 3). Tunnels stand anywhere you have uncovered, away from enemy structures, and each has a machine gun on its roof for infantry and light vehicles. Keep at least one standing: when the last tunnel falls, everyone underground is lost. General Rank adds <b>Rapid Deployment</b>, <b>Underground Repairs</b>, <b>Tunnel Reinforcements</b> (Militia out of a tunnel) and the <b>Forward Exit</b> (a temporary tunnel where you choose).</p>
      <h4>Defence</h4>
      <p>The Rebels' one defence is the camouflaged <b>Rocket Emplacement</b>, crewed by three Rocket Crews, for ground targets and aircraft.</p>` },
    { ch: 'Rebels', title: 'Rebel Forces', html: () => entries(['ops', 'route', 'tradedepot', 'remp', 'militia', 'rcrew'].concat(GEN_SCENARIO.wrecks ? ['salvager'] : [], ['mob', 'skirm', 'scrapjaw', 'sentinel', 'mortar', 'sandstorm', 'rtruck'])) },
    { ch: 'Command', title: 'Research', html: () => {
      const fac = ['allies', 'soviets', 'rebels'];
      return `<p>Buy upgrades at the building that offers them: select it and pick from its research list. Each building works on one at a time, and research you finish is kept for the battle even if the building is lost later. Upgrades that change units work on the ones you already have too.</p>` +
        fac.map((f) => { const list = Object.entries(UPGRADES).filter(([, u]) => u.factions.includes(f) && !u.test); return `<h4>${badge(f)}</h4><table class="fm-table"><tr><th>Research</th><th>Where</th><th>Cost</th><th>What it does</th></tr>${list.map(([, u]) => `<tr><td>${u.name}</td><td>${nameOf(u.at || 'tech', f)}${(u.req || []).length ? `<br><small>needs ${req(u.req, f)}</small>` : ''}</td><td>$${u.cost}, ${u.time} s</td><td>${u.desc || ''}</td></tr>`).join('')}</table>`; }).join('');
    } },
    { ch: 'Command', title: 'General Rank', html: () => `
      <p>Every side earns a General Rank during the battle. You start at rank 1 with one point. You gain experience for every $100 of enemy units and structures you destroy (not for kills by command powers, nor for units that powers brought in). Ranks 2, 3 and 4 come at ${GEN.xp.slice(0, 3).join(', ')} experience and give a point each; rank 5 at ${GEN.xp[3]} gives three. Click the star button at the top of the screen to open the General's Command board: a band for each rank, the dossier of the choice you select on the right.</p>
      <p>Spend points on your faction's tree: every rank opens new choices (about thirteen in all), and some have tiers (tier II needs tier I). Seven points in a battle: you will take about half, so pick your doctrine. Points can be kept for later, but spending is final. A power you unlock appears in your powers and charges from then on.</p>` +
      ['allies', 'soviets', 'rebels'].map((f) => `<h4>${badge(f)}</h4><table class="fm-table"><tr><th>Rank</th><th>Choice</th><th>What it does</th></tr>${(GEN_TREE[f] || []).filter((n) => !n.scenario || GEN_SCENARIO[n.scenario]).map((n) => `<tr><td>${n.rank}</td><td>${n.name}${n.tiers ? ` <small>(${n.tiers} tier${n.tiers > 1 ? 's' : ''})</small>` : ''}</td><td>${n.desc}</td></tr>`).join('')}</table>`).join('') },
    { ch: 'Intel', title: 'The Enemy Commander', html: () => `
      <p>The computer plays by your rules: the same buildings, costs and units. How it fights depends on the difficulty.</p>
      <table class="fm-table">
        <tr><th></th><th>Easy</th><th>Normal</th><th>Hard</th></tr>
        <tr><td>Finding you</td><td colspan="3">It knows only what it has seen, like you: when its first-attack time comes it scouts for your base with a Spy Plane, a helicopter or its fastest unit, and attacks once it has found you</td></tr>
        <tr><td>First attack</td>${['easy', 'normal', 'hard'].map((k) => `<td>After ${DIFFICULTY[k].ai.firstWave / 60} minutes</td>`).join('')}</tr>
        <tr><td>Attack waves</td><td>4 to 7 units</td><td>6 to 11, big pushes of 11 to 14</td><td>6 to 12, big pushes of 12 to 16</td></tr>
        <tr><td>Targets</td><td>Your Construction Yard</td><td colspan="2">Your weakest valuable buildings</td></tr>
        <tr><td>Raids</td><td>Rare, from about 7 minutes</td><td>From about 6½ minutes</td><td>Once it has found you</td></tr>
        <tr><td>Defences</td>${['easy', 'normal', 'hard'].map((k) => `<td>Up to ${DIFFICULTY[k].ai.defMax}${k === 'easy' ? '' : ', plus AA'}</td>`).join('')}</tr>
        <tr><td>Largest army</td>${['easy', 'normal', 'hard'].map((k) => `<td>$${(DIFFICULTY[k].ai.armyWorth || 28000).toLocaleString('en-US')} worth, ${DIFFICULTY[k].ai.armyUnits || 100} units</td>`).join('')}</tr>
        <tr><td>Rebels</td><td colspan="3">It plays the Rebels too: a home tunnel and a forward one, groups sent through the network, hurt units brought home underground and everyone called back when its base is attacked; Radar Trucks, Sentinels, Sandstorm Launchers, Uprising squads and their research</td></tr>
        <tr><td>Against aircraft</td><td>No special answer</td><td>More anti-air troops and fighters, AA where you strike</td><td>The same, in greater numbers</td></tr>
        <tr><td>Two-pronged attacks</td><td>No</td><td>Half its waves split, gather on both sides of the target and strike together</td><td>Most of its waves</td></tr>
        <tr><td>Answering your army</td><td>No</td><td colspan="2">More anti-armour against tanks, more anti-infantry against troops, and more Artillery or V2s against a fortified base</td></tr>
        <tr><td>Airfield powers</td><td>Used as soon as they are ready</td><td colspan="2">Paratroopers and bombing runs saved to land with its big pushes</td></tr>
      </table>` },
    { ch: 'Intel', title: 'Field Tips', html: () => `
      <ul class="fm-tips">
        <li>Build a second refinery early, and keep two Ore Trucks per refinery: extra trucks come from the War Factory. The computer does this, and it is most of why its economy pulls ahead.</li>
        <li>Scout before you attack: Auto Attack and ATTACK only go after enemy buildings you have found. A Spy Plane, a Ranger or a single soldier will do.</li>
        <li>Put an Outpost and refinery by a distant ore field instead of making trucks drive across the map, then guard it.</li>
        <li>Rocket Soldiers are cheap insurance against aircraft. So are AA Guns and SAM sites placed by your refineries.</li>
        <li>Artillery and V2 launchers outrange every defence. Park them behind your tanks and let them break a fortified line, or GUARD a chokepoint with them: on guard they fire as far as they can shoot.</li>
        <li>Fast units like Rangers make good raiders: Ore Trucks are slow, expensive and unarmed.</li>
        <li>Never let your power run short just before a fight: Tesla Coils go dark and production crawls.</li>
        <li>A Radar Dome early lets you see raids coming on the minimap.</li>
        <li>Rebels: put one tunnel at home and one far forward. Fill the network at home, then bring everyone out at the front at once. Keep a tunnel standing at home: if the last one falls, everyone underground is lost.</li>
        <li>Rebels: keep your Radar Truck out of sight. Lose the last one and your minimap goes dark until you build another.</li>
        <li>Damaged structures can be repaired while you fight, but only at a quarter of the speed under fire: pull back and fix them between waves.</li>
      </ul>
      <p class="fm-end">End of manual. Good luck, Commander.</p>` },
  ];
  const CHAPTERS = [];
  PAGES.forEach((p, i) => { if (!CHAPTERS.some((c) => c.name === p.ch)) CHAPTERS.push({ name: p.ch, page: i }); });

  // --- The booklet ------------------------------------------------------------------
  let root = null, page = 0;
  function build() {
    root = document.createElement('div');
    root.id = 'manual';
    root.hidden = true;
    root.innerHTML = `<div class="fm-book" role="dialog" aria-modal="true" aria-labelledby="fmTitle">
      <header class="fm-top">
        <nav class="fm-tabs">${CHAPTERS.map((c) => `<button type="button" data-goto="${c.page}">${c.name}</button>`).join('')}</nav>
        <button type="button" class="fm-close" aria-label="Close the manual">✕</button>
      </header>
      <div class="fm-page"><h2 id="fmTitle"></h2><div class="fm-body"></div></div>
      <footer class="fm-foot">
        <button type="button" class="fm-prev">◀ Prev</button>
        <span class="fm-num"></span>
        <button type="button" class="fm-next">Next ▶</button>
      </footer>
    </div>`;
    document.body.appendChild(root);
    root.addEventListener('click', (e) => {
      const g = e.target.closest('[data-goto]');
      if (g) show(+g.dataset.goto);
      else if (e.target.closest('.fm-prev')) show(page - 1);
      else if (e.target.closest('.fm-next')) show(page + 1);
      else if (e.target.closest('.fm-close') || e.target === root) close();
    });
    document.addEventListener('keydown', (e) => {
      if (root.hidden) return;
      if (e.key === 'Escape') { close(); e.stopPropagation(); }
      else if (e.key === 'ArrowRight') show(page + 1);
      else if (e.key === 'ArrowLeft') show(page - 1);
    }, true);
  }
  function show(i) {
    page = Math.max(0, Math.min(PAGES.length - 1, i));
    const p = PAGES[page];
    root.querySelector('#fmTitle').textContent = p.title;
    root.querySelector('.fm-body').innerHTML = p.html();
    root.querySelector('.fm-page').scrollTop = 0;
    root.querySelector('.fm-num').textContent = `Page ${page + 1} of ${PAGES.length}`;
    root.querySelector('.fm-prev').disabled = page === 0;
    root.querySelector('.fm-next').disabled = page === PAGES.length - 1;
    for (const b of root.querySelectorAll('.fm-tabs button')) b.setAttribute('aria-current', +b.dataset.goto <= page && CHAPTERS.find((c) => c.page === +b.dataset.goto).name === p.ch ? 'true' : 'false');
    // On a narrow screen the tabs scroll sideways: keep the current chapter's tab in view.
    const cur = root.querySelector('.fm-tabs button[aria-current="true"]'), nav = root.querySelector('.fm-tabs');
    if (cur) nav.scrollLeft = Math.max(0, cur.offsetLeft - nav.offsetLeft - (nav.clientWidth - cur.offsetWidth) / 2);
  }
  function open(faction) {
    if (!root) build();
    window.__fmFaction = faction;
    root.hidden = false;
    show(page);
    root.querySelector('.fm-close').focus();
  }
  function close() { if (root) root.hidden = true; }
  return { open, close, get pages() { return PAGES.length; } };
})();

// What's New: every release, newest first, in the same frame as the Field Manual.
const News = (() => {
  let root = null;
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  function build() {
    root = document.createElement('div');
    root.id = 'news';
    root.hidden = true;
    const body = RELEASES.map((r, i) => `<section class="fm-release">
        <h3>${esc(r.title)}</h3>
        <p class="fm-when">${r.date} · version ${r.v}${i === 0 ? ' · <b>this version</b>' : ''}</p>
        ${r.groups.map(([head, items]) => `${head ? `<h4>${esc(head)}</h4>` : ''}<ul>${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`).join('')}
      </section>`).join('');
    root.innerHTML = `<div class="fm-book" role="dialog" aria-modal="true" aria-labelledby="newsTitle">
      <header class="fm-top"><span class="fm-brand">Dispatches</span><span style="flex:1"></span>
        <button type="button" class="fm-close" aria-label="Close What's New">✕</button></header>
      <div class="fm-page"><h2 id="newsTitle">What's New</h2>${body}</div>
    </div>`;
    document.body.appendChild(root);
    root.addEventListener('click', (e) => { if (e.target.closest('.fm-close') || e.target === root) close(); });
    document.addEventListener('keydown', (e) => { if (!root.hidden && e.key === 'Escape') { close(); e.stopPropagation(); } }, true);
  }
  function open() { if (!root) build(); root.hidden = false; root.querySelector('.fm-page').scrollTop = 0; root.querySelector('.fm-close').focus(); }
  function close() { if (root) root.hidden = true; }
  return { open, close };
})();
