# Test scripts (`tools/sim/`)

`tools/sim/` holds headless Playwright scripts, all run as `node tools/sim/<script> <repo path> ...`.
They load `index.html` from disk and drive `update()` directly. File copies never report to
Supabase.

| Script | What it does |
|---|---|
| `air-and-army.js` | Computer-vs-computer games. Counts MiG losses, helicopter kills and army mix |
| `production.js` | Builds every unit from every producer for one faction, plus stress cases |
| `scouting.js` | When the computer finds the player and first attacks |
| `jet-rush.js` | Three jets against the Soviet Construction Yard |
| `lost-touch.js` | Regression check for the stuck-pinch touch bug |
| `profile-ui.js` | The sign-in flow, with Supabase faked |
| `either-side.js` | Plays as side 1 against the computer, swaps the view, checks the win and debrief |
| `pvp.js` | Two pages meet with a room code (real Supabase Realtime) and play over WebRTC. `node tools/sim/pvp.js <repo> 30 50` adds a 50-second full-battle stress test with snapshot sizes |
| `save-load.js` | Plays a while, saves, reloads the page, continues and checks the battle is identical and carries on |
| `save-match.js` | A skirmish saved and continued twice stays one match on the stats page (fake Supabase, game served from a fake website so it reports) |
| `cloud-saves.js` | Saved games in the account: a phone autosaves and saves to slot 2, a computer on the same account lists both and continues slot 2 at the same moment, winning clears the autosave everywhere, deleting a slot deletes it in the account (fake Supabase, about 1 min) |
| `jet-defense.js` | MiGs defending a Soviet base against a raid with anti-air (`<repo> <seeds>`). Counts MiG losses and raiders killed; logs each MiG's state every 10 s |
| `aa-missiles.js` | A Rocket Soldier's missile against a MiG flying away or landing: how far it chases, and whether it hits |
| `infantry-spread.js` | How bunched a marching infantry wave is (most units inside one V2 blast). `<repo> <runs>` |
| `pvp-air-inf.js` | Online battle with MiGs, SAMs, rocket soldiers and infantry waves on the host, run fast. `<repo> <seconds>`: use 180 for a long one. Checks the guest's copy follows the host (nothing missing or extra, no errors). Expect up to about 100 px offset on moving units |
| `server.js` | The dedicated server in-process: two pages host and join through it, play, one drops and comes back, the battle ends; and the fallback to phone to phone |
| `server-teams.js` | Four pages play a 2 v 2 through the server (own side, shared sight, a surrender handed to the computer, the right winners), then two pages play co-op |
| `teams.js` | Headless (no browser): the computer plays every side of a 2 v 2 (`<repo> <games> <minutes> <map> [1v1]`), with CPU time per game minute |
| `team-beaten.js` | A beaten side in a team game: the defeat card, Keep watching and Debrief, in a 2 v 2 skirmish and online co-op |
| `replay-rate.js` | Replay size at 10, 5 and 2 snapshots a second: one AI battle recorded three ways at once as the game server records (gzipped), plus the 10-a-second recording in one-minute pieces (the biggest piece against the storage's 50 MB per-file limit). `node tools/sim/replay-rate.js <repo> [map] [players] [minutes] [seed]` |
| `server-replay-chunks.js` | A long 3 v 3 recorded on the game server (10 snapshots a second, one-minute chunks), then Save replay against a local stand-in for Supabase: the first save interrupted (one chunk's answer lost, later chunks refused) must fail and list nothing; the retry (two players at once) must send only the missing chunks and list once; a third changes nothing. Writes the chunks for the browser tests. `node tools/sim/server-replay-chunks.js <repo> <out dir> [minutes] [speed]` (needs `npm install` in server/) |
| `../look/replay-record.js` | A skirmish recorded in the browser as a player's copy records it (`desktop`: 10 a second; `phone`: iPhone 13 emulation, 5 a second, CPU slowed 4x); writes the chunks and the recorder's cost. `node tools/look/replay-record.js <out dir> [map] [players] [minutes] [desktop\|phone] [seed]` (serve the repo on 8765) |
| `../look/replay-save-retry.js` | Save replay on a player's copy, interrupted then retried, against a stand-in for Supabase: one listing, only missing chunks resent |
| `../look/replay-chunk-seek.js` | A chunked replay reached three ways (watched, jumped, scrubbed back): same build history, Compare and battle, across chunk boundaries; memory held |
| `../look/replay-play-cost.js` | Opening, jumping and playing a chunked replay (desktop or phone emulation): time to the picture and per jump, the replay's own work a frame, waits for chunks, memory |
| `../look/replay-audio-ab.js` | 1x sound A/B from one battle: the battle, the new replay, the old format spread and as released; each sound's timing error and an MP4 (`replay-audio-mp4.py`) |
| `server-spectate.js` | Spectators and replays on the server (raw WebSocket): two spectators in a 1 v 1, a third refused, a late spectator joining mid-battle, whole-map snapshots, orders ignored, the replay kept once when asked (REPLAY_STORE=mem) and its contents. Needs `npm install` in `server/` |
| `spectate-late-ui.js` | A spectator joining an online battle already under way, in a browser page (server in process): the "in battle" row, Watch, the whole battle in step with the server, players never held (`<repo> [shot.png]`). Needs `npm install` in `server/` |
| `server-rating.js` | Online 1 v 1 ratings: a finished 1 v 1 on the server sends `rate_1v1` once with winner and loser ids; co-op sends none (fetch caught, no database). Needs `npm install` in `server/` |
| `server-3v3.js` | Raw WebSocket players on the server: 3 v AI refused on a 2 v 2 map; with `ANY_BATTLE=1`, 3 v AI and 3 v 3 start with six sides. Needs `npm install` in `server/` |
| `ground-tiles.js` | The ground in tiles: every kind of mark in a staged battle, live vs repainted tiles and tile sizes pixel for pixel, save and continue, an old save's scars. `<repo> [maps] [old checkout]` |
| `give-credits.js` | Giving credits to an ally: the rule headless, the GIVE card in a 2 v 2 skirmish, online co-op through the server and forged orders |
| `server-coop-mate.js` | Co-op with a computer teammate: two players in a 3 v AI, the leader adds the computer, the battle starts with it on the players' team |
| `server-coop-save.js` | Saved co-op battles on the server: Save and leave, listing by player, loading with another leader and a missing player, autosave, saved when everyone leaves, deleted when the battle ends |
| `coop-save-ui.js` | Saved co-op battles in two browser pages: Save and leave from the pause menu, the note, the lobby's list, Continue battle |
| `bunching.js` | Headless staged fight: how many friends stand inside one V2 blast of each fighting unit, attack and defence, and how the fight went. `<repo> [runs] [seconds]` |
| `sniper-flamer.js` | Headless: Sniper research, the 5-Sniper cap, one-shot at range; Flamethrower needs a Tech Center, death blast rate, burning on both sides, a small fight |
| `specialist.js` | Headless: the Specialist needs a Tech Center (both sides), the 2 cap, a charge destroys a structure 5 s after planting with him clear of it, smoke blocks shots (not lobbed, not point-blank), smoke thrown under fire |
| `veterancy.js` | Headless: ranks at 2, 4, 8, 16 times own cost destroyed, firepower, armour, speed, reload, elite self-heal, no ranks for Ore Trucks or structures, a staged fight |
| `bridges.js` | Headless: attack ground, destroyable bridge spans on Twin Lakes (hurt only by an ordered attack, collapse, routes go round), Engineers rebuilding a span and repairing a structure, online snapshot and orders, the computer training and sending an Engineer |
| `walls.js` | Headless: walls and gates: laying a line (rules, prices), what each kind stops, gates and alliances, wire under tracks, ordered fire only, selling, Auto Attack units shooting a way through, online snapshot and orders |
| `rally.js` | Headless: units from an Outpost Barracks stay there, PRIMARY picks the Barracks, a rally point gathers new units, fallback when the primary is lost |
| `village.js` | Headless: Crossroads Village houses: seeded layout, blocking, blast and ordered damage, collapse, online snapshot, a computer 2 v 2 |
| `naval.js` | Headless: ships (`<repo> [map] [minutes]`, default Twin Lakes): yards only in open water and after a Power Plant, ships stay on the water, a Gunboat spots and sinks a submerged Submarine, torpedo and depth-charge targets, out-of-reach targets, the Transport carrying 2 tanks and 3 soldiers ashore (refused at sea), a forged order, sunk with cargo, a Destroyer under a bridge through an opening between its piers; then a computer 1 v 1 that builds yards and fleets. Ends PASS or FAIL |
| `isle-outpost.js` | Headless: the raider's Outposts across the sea (`<repo> [minutes] [difficulty] [seed]`, default 30, hard, 7): on Twin Isles a raider ferries a Mobile Outpost and escorts to the enemy's island, sets it up and builds a refinery beside it; a turtle never does. Prints each step; ends PASS or FAIL |
| `mg-team.js` | Headless: the MG Team sets up before firing, packs before moving, is dug in once set up, and a staged fight against riflemen |
| `tesla-tank.js` | Headless: the Tesla Tank's upgrade, bolt, damage, and no shots at aircraft |
| `tank-destroyer.js` | Headless: the Tank Destroyer needs a Tech Center, turns its hull to aim, out-ranges a tank, little to infantry, no shots at aircraft, a duel with a Heavy Tank |
| `mobile-sam.js` | Headless: the Mobile SAM needs a War Factory, never fires at ground units, shoots down a helicopter |
| `comanche.js` | Headless: Tech Center research (cost, refund, kept, one at a time), the Comanche's pads, bays, lock-on, missiles for tanks only, gun after, stand-off, staged fights |
| `ai-lift.js` | Headless: a Normal 1 v 1 per personality (first air assault, how many, kind, soldiers landed and alive 60 s later), and a turtle reinforcing an outlying refinery |
| `transport.js` | Headless: transport helicopters (board, drop, park, UNLOAD HERE), Air Assault's balanced pick, shot down with troops aboard, a forged online order, the computer's air assault |
| `cas.js` | Headless: Close Air Support tiers (needs Tech Center, Airfield, the tier before), the power, strikes by 1-3 planes on a tank column |
| `apc.js` | Headless: APCs: boarding (5 of 6), unloading, a forged online order, about half escape a destroyed APC at half health; Engineer capture; a computer 1 v 1 with APCs and Engineer raids |
| `pvp-hardening.js` | A dropped connection (hold, reconnect, resync), a phone going to sleep, surrender, rematch, and an opponent who never returns |

| `aa-avoid.js` | Headless: aircraft on Auto Attack steer round anti-air their side has found, still attack when everything is covered, ignore undiscovered anti-air. `<repo> [seed]` |
| `ai-starved.js` | Headless: a computer with no ore near its refineries buys a Mobile Outpost first and holds army production until it is out |
| `ai-timing.js` | Headless 1 v 1 of two computers: when each side sends waves, how many squads retreat or turn home. `<repo> [games] [minutes] [difficulty] [map]` |
| `ally-defend.js` | Headless 3 v 3: Defend ally goes to the picked ally, switches, answers raiders at its base and just outside. `<repo> [map]` |
| `pc-controls.js` | Browser (Playwright): W A S D pans move the view 875 screen px a second (within 15%) at zoom 2 and 4, straight and diagonal, at full speed and with the CPU slowed 6x, and a short tap moves 875 x the time held; production cursors match `resolveTap` and the click gives that order; with `?pcproto=1`, through the real mouse and buttons: move, attack, Ore Truck harvest, mixed tank and truck over ore (move), enemy wall (attack ground), own wall (arrow), ATTACK GROUND and UNLOAD AT (button lit, cursor, order); edge scrolling at the edge and by the sidebar, and still in the middle, over the sidebar, with the menu open and with the window in the background. Ends PASS or FAIL |
| `motion.js` | Browser (Playwright), diagnostics: the `?motion` probe's per-frame record of where the camera and one tank are drawn (device px) in four scenes (WASD pan, one tank, a group with the camera panning, the same in a test fight), on a virtual clock (perfectly even frames at the given Hz) or the browser's own. `node tools/sim/motion.js <repo> [hz] [dpr] [virtual\|real] [scenes] [query] [out.json]`, then `motion-stats.js <out.json>` |
| `motion-stats.js` | Prints a `motion.js` / `motion-online.js` recording: frame gap, update and draw ms (median, p95, p99, worst), steps per frame, and for the camera and the unit how evenly the drawn positions move (repeat frames, error against the unrounded step, a short timeline) |
| `motion-online.js` | The same drive watched by a guest of the game server (in this process) and in a local skirmish, browser frames. Third argument: a query for the guest, e.g. `glide=lin`. Needs `npm install` in `server/` |
| `glide-model.js` | Headless model of the online guest's drawing (ease against the steady glide and two candidates) on the real simulation: five drives (straight, 90 degree turn, U-turn, halt, start) over four networks (perfect, jitter, late, loss); speed CV, stalls, lag, start and stop response. `node tools/sim/glide-model.js <repo> [hz]` |
| `path-pockets.js` | Headless: path finding round sealed pockets (two one-cell pockets side by side: the route ends outside both after a short search) and remembered dead ends (one search, then the memo; after it expires one search renews it; once a way opens the unit drives in). `node tools/sim/path-pockets.js <repo>` |
| `motion-card.js` | Browser: runs one in-game motion test link (`motiontest`, `motiontest-default-late`, `motiontest-default-hdunits`...), prints the card and the slowest frames. `BASE=http://127.0.0.1:8123` (a local `python3 -m http.server`) to use the baked sheets. `node tools/sim/motion-card.js <repo> <hash> [w] [h] [dpr] [out.json]` |
| `engineer-capture.js` | Headless: an Engineer captures an enemy Power Plant (at once) and Construction Yard (after `CAPTURE_CY` s) on open ground with no armed unit on the map; health kept, Engineers used up (bridges.js's capture check has armed units about, which can kill the Engineer first). `node tools/sim/engineer-capture.js <repo>` |
| `attack-move.js` | Headless: Attack move (AUTO picker): every armed ground unit goes to the spot, kills what it meets on the way, then holds it; Auto Attack stays off; armed aircraft go too; Mobile SAMs keep behind the tanks on an Attack move and an Auto Attack |
| `manual-override.js` | Headless: a direct order (move, guard, attack) takes a unit out of Auto Attack and base defence until Stop |
| `ore-econ.js` | Headless team game of computers: ore left on the map and each side's income every 5 minutes. `<repo> [sides 4\|6] [minutes] [map] [seed]` |
| `pop-cap.js` | Headless 2 v 2 of computers: each army against its cap, once a minute. `<repo> [minutes] [difficulty] [map] [seed]` |
| `rebuild.js` | Headless: a broke Normal computer that lost its War Factory or refinery sells buildings to rebuild. `<repo> [diff] [factory\|refinery\|both]` |
| `evac.js` | Headless 2 v 2: a computer about to be beaten (forced) sends an MCV to its ally's base and unpacks it there. `<repo> [diff] [map] [seed]` |
| `stuck.js` | Finds computer units sitting still with an order, and Ore Trucks not mining or unloading. `<repo> [minutes] [map] [1v1\|2v2] [seed]` |
| `truck-queue.js` | Headless: 8 full trucks sent to one refinery queue at the dock; how long until all are unloaded. `<repo> [trucks]` |
| `ore-islands.js` | Headless: Ore Trucks only use a refinery they can drive to: on Twin Isles a full truck by the strait unloads at home though a refinery across the water is nearer as the crow flies, waits (and says so) with only that one, a truck on the far island uses the refinery there; on Rivergate City a truck crosses a bridge to its only refinery, waits once every span is down, crosses again when one is rebuilt. Ends PASS or FAIL |
| `wipe-out.js` | A defeated side in a team game loses everything it has left |
| `editor.js` | The map editor end to end (`<repo> [out dir]`, about 30 s): paints a map through the pointer handlers, checks and saves it, plays it from the skirmish screen, reloads, explores it; prints what the battle built (houses, ore fields, plateau height) and any page errors |
| `map-check.js` | Every map's ground, no battle played (`<repo> [seeds for the generated map]`, about a minute): starts reach each other (also with breakable bridges down, and not only through one-cell gaps), every ore and gem cell open and reachable, the nearest field to each start, unreachable pockets, and the drawn cliffs (look.js crags) against the blocked cells |
| `cas-careful.js` | Close Air Support shot down: losing every plane of a strike adds 120 s to the recharge (one plane lost does not); the computer holds a strike where known anti-air covers the target or the way in |
