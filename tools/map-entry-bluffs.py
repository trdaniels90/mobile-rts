#!/usr/bin/env python3
"""Write Copper Bluffs' MAPS entry into src/maps.js from tools/map-from-picture.py's output (replacing it if there).
    python3 tools/map-from-picture.py <repo> > out.json && python3 tools/map-entry-bluffs.py <repo> out.json"""
import json, sys
repo, out = sys.argv[1], json.load(open(sys.argv[2]))
J = lambda v: json.dumps(v, separators=(',', ':'))
ramps = out['ramps']
mesas = ',\n      '.join("{ mask: '%s', top: 0, r: 1.6, h: 1, ramps: %s }" % (k, J([[round(v, 3) for v in r] for r in ramps[k]])) for k in 'abc')
entry = f"""  bluffs: {{
    name: 'Copper Bluffs',
    img: 'maps/bluffs.png',
    blurb: 'A river winds through green country under copper-red bluffs, crossed by one steel bridge. Each side has an ore field up on a plateau, reached by its own ramp, and a field of gems. The north holds the shelf over the river.',
    info: '120 × 120 cells · 2 start positions',
    teamSize: 1,
    size: 120,
    // Traced from the owner's ChatGPT picture (maps/designs/bluffs.png, 2026-11-29; branch claude/ra2-models) by
    // python3 tools/map-from-picture.py <repo> > out.json && python3 tools/map-entry-bluffs.py <repo> out.json
    // The picture fills the middle of the map's diamond; past its edges the edge band is mirrored (no ore, gems or pads).
    flat: true,          // no rolling hills: level low ground, as in the picture (world.js makeHeights)
    outcrops: false,     // its rock piles and woods are traced; none added (world.js addOutcrops)
    roadLamps: false,    // no street lamps along its tracks (look.js poolLampsFor), as in the picture
    // Its ore and gem fields cut from the picture itself (tools/pics/map-fields.py; art.js mapFieldSprite), rich to their edges
    // as drawn there (world.js genLayoutMap `oreFull`).
    fields: {{ ore: 'ore-bluffs', gems: 'gems-pack2', N: 8, NG: 8 }},   // (gems: the terrain pack V2's, tools/tpack/fields.py; its ore tested orange and thin, so the picture's own)
    oreFull: true,
    hillDraw: 1.8,    // drawn hills 1.8x their height (maps.js mapHillDraw; the owner's pick, 2026-11-30, V5 Phase 3)
    v6Art: true,      // the V6 shoreline and water package (tpack/v6_art.js, src/tpack.js tpackV6Load; ?v6art=0 for Phase 2)
    hdV11: true,      // V11 HD rendering: a frame of the screen's own size, mipmapped sprite sampling (src/gl.js; ?v11p2=0 for before)
    bridgeV11: true,  // V11 Phase 4A: the modular HD bridge (tpack.js tpackV11Bridge; ?v11bridge=0 for the old picture)
    resV10: true,     // V10 gold ore and gems from single pieces (pics/res-v10.webp; src/tpack.js tpackV10For; ?v10=0 for the field pictures)
    rockV9: true,     // V9 rocks (pics/rocks-v9.webp; src/tpack.js tpackV9For; ?v9=0 for V8 Phase 3's rocks, ?v9cat= to test kinds)
    groundV8Art: true,   // V8 Phase 2: the supplied grass, worn grass and track earth (textures/v8/; ?v8p2=0 for Phase 1)
    groundV8: true,   // V8 grass and dirt tracks (src/tpack.js tpackV8For; ?v8=0 for V7 Phase 3's ground)
    vegArt: true,     // V7 Phase 2: the supplied vegetation pieces (pics/veg-v7.webp; src/tpack.js tpackV7P2; ?v7p2=0 for Phase 1, ?v7cat= to test kinds)
    vegV7: true,      // V7 vegetation: woods as clusters, undergrowth in the ground (src/tpack.js tpackV7For; ?v7=0 for V6 Phase 4's)
    shoreV6: true,    // V6 shorelines and water (src/tpack.js tpackV6For; ?v6=0 for before)
    cliffV5: true,    // V5 cliff geometry, Phase 1 (look.js v5Height; src/tpack.js tpackV5For; ?v5=0 for V4 alone)
    cliffTex: 'v4',   // the V4 cliff face (src/tpack.js tpackCliffFor; a test on this map only, 2026-11-29)
    smoothGrass: true,   // no rough patches in its grass (art.js groundPixels), as in the picture
    // Concrete pads [x, y, w, h] (art.js groundPixels): a start position on each end one, one by the bridge.
    pads: {J(out['pads'])},
    // Its tracks (cells), with wheel ruts (G.road); the last runs up on the shelf.
    roads: {J(out['roads'])},
    // Plateaus traced from the picture (maps.js mesaField): a, the north-west ore plateau, ramp east toward the north
    // base; b, the south-east ore plateau, ramp west toward the south base; c, the shelf over the river, open (a slope) to the west.
    mesas: [
      {mesas},
    ],
    gems: {J(out['gems'])},
    spawns: {J(out['spawns'])},
    high: [
{chr(10).join("      '" + r + "'," for r in out['high'])}
    ],
    rows: [
{chr(10).join("      '" + r + "'," for r in out['rows'])}
    ],
  }},
"""
p = repo + '/src/maps.js'; s = open(p).read()
if '  bluffs: {' in s:
    a = s.index('  bluffs: {'); b = s.index('\n  },\n', a) + 5; s = s[:a] + s[b:]
anchor = '};\n// Plateaus of any shape'
s = s.replace(anchor, entry + anchor, 1)
open(p, 'w').write(s)
