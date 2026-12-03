# Vehicle tools: previews, approval comparisons, checks

The standard and the workflow these serve: `docs/vehicle-art-template.md`.

Set up once per session (Blender as a Python module, outside the repo):

    python3 -m venv /tmp/bvenv && /tmp/bvenv/bin/pip install -q bpy pillow

Render (from the repo root):

    /tmp/bvenv/bin/python -I tools/blender/mtank.py <out> preview          # 8 directions + concept view, game res (~3 min)
    /tmp/bvenv/bin/python -I tools/blender/mtank.py <out> preview --hi     # the same at 3x (~12 min; run in the background)
    /tmp/bvenv/bin/python -I tools/blender/mtank.py <out> concept --hi     # only the concept's view (look tuning, ~1.5 min)
    MT_STYLE=A|B|C before any of these picks the look (default B); compare looks:
    /tmp/bvenv/bin/python tools/blender/preview/styles.py voxels/mtank/approved_concept.png sheet.png "A=<hi dir>,<game dir>" "B=..." "C=..."
    (look tuning without editing: MT_KEY, MT_WORLD, MT_L="x,y,z", MT_EXPO, MT_VT, MT_LOOK, MT_SHADOW, MT_SHARP, MT_SAMPLES)

Previews:

    /tmp/bvenv/bin/python tools/blender/preview/sheet8.py <out> sheet.png 1          # 8 directions with shadows (3 for game res)
    /tmp/bvenv/bin/python tools/blender/preview/compare.py voxels/mtank/approved_concept.png <out> cmp.png "label" lanczos
        # concept | model at the concept's view, size and grass ("nearest" for the game-res sprite)
    node tools/blender/preview/scene.js . <out> shot        # the game-res renders as the Medium Tank in a real battle
        # beside the Allied buildings and riflemen, PC and iPhone (test harness only: hullSprite wrapped in the page)

The look, light, camera, shadow and finishing live in `tools/blender/rh_vehicle.py`, the Red Horizon vehicle art template
(docs/vehicle-art-template.md); `mtank.py` holds only the tank's model.

    /tmp/bvenv/bin/python tools/blender/preview/canvas_check.py <out> 4          # clipping, picture offsets, texture memory

Approval (workflow steps 4-5) and checks (step 11; serve the repo over http first: `python3 -m http.server 8765 --bind 127.0.0.1`):

    python3 tools/blender/preview/scale_compare.py <preview dir> . out.png [--dir 1] [--concept <png>]
        # the new vehicle beside the approved Medium Tank at identical world scale and facing: enlarged, iPhone and PC size
    python3 tools/blender/preview/verify_layers.py <layers> . <type> [<8-direction preview> <sheet.png>]
        # production layers: clipping, pivots, layers put together against the whole renders, muzzle against the gun's tip
    node tools/blender/preview/ingame.js <out> ; node tools/blender/preview/combat.js ...
        # in play on PC and iPhone: movement, turret, firing, recoil, shadows, team colours, wrecks
    node tools/blender/preview/fidelity.js <run> [regress] ; python3 tools/blender/preview/fidelity_check.py . <run> [--type t] [--check]
        # in-game image quality against the vehicle's own masters (detail kept, colour difference; pair pictures);
        # `regress` + `--check`: the Medium Tank against tools/blender/reference/mtank/ (fails on any loss)
    vehicle_compose.py   # (module) a packed vehicle put together at a facing as the game draws it (sheet='mask' for its mask)
    python3 tools/blender/preview/production_sheet.py . <type> directions|team|turret <out.png>
        # production previews from the packed sheets: eight directions beside the approved tanks (PC, iPhone); every side's
        # colours through the mask (and any blue left outside it); the turret turning on the hull (pivot alignment)
    node tools/blender/preview/battle.js <out> --mine ltank --theirs htank ; node tools/blender/preview/overlap.js <out> --types ltank,mtank --faction allies
        # any vehicle types in a fight (PC and iPhone, MP4s, wrecks) and in a group (packing, selection, build-menu picture)
    python3 tools/blender/preview/stage1_sheet.py . model|compare|silhouette|revisions|iso <out.png> ...
        # stage-1 approval sheets for a new vehicle (see its docstring)
    /tmp/bvenv/bin/python -I tools/blender/preview/parts_render.py <vehicle script> <out> [--hi] [--canvas N] name:facing:parts:camera[:clay][:shadow] ...
        # inspection renders of any vehicle script, run unchanged: elevations (front/rear/side/top), clay, chassis only (parts hull),
        # turret or guns alone - e.g. an approved vehicle's chassis for a comparison without touching its source (see its docstring)
    python3 tools/blender/preview/gate2_sheet.py . <in dir> <out dir>
        # Gate 2 (initial model) sheets A-E: main previews, chassis only against the Heavy Tank, the four tanks at one scale,
        # gameplay readability (battle shots and native-pixel crops), geometry inspection (made for the Mammoth)
    node tools/blender/preview/twin_guns.js [<out prefix>]
        # twin-gun vehicles (Heavy Tank, Mammoth): every gun frame the game draws against its packed frame, 32 facings x 3 turret
        # angles, two colours (regression for the 2026-12-01 frame-key fix); with a prefix, both at the eight directions in a battle
    python3 tools/blender/preview/gate3_sheet.py . <R4 dir> <out dir> --layers <dir> --battle "<label>=<png>;..."
        # Gate 3 (lightweight): eight directions, a layering check, gameplay scale against the Heavy Tank (see its docstring)
    python3 tools/blender/preview/revision_sheet.py . <rev A dir> <rev B dir> <out dir> --battle <dir> --team <txt>
        # revision against revision (Gate 2 refinements): the six views, turret, chassis, clay, against the approved tanks, gameplay
    scene_pair.js ... --refs ltank,mtank,htank --spacing 36 --pc pc1 --steady --y0 150 [--x0 -40] [--lift 46] [--map village --clock 0.5]
        # several game-drawn references (Soviet ones in their own red), a 1x PC, steady frame times (the emulated iPhone keeps its
        # normal canvas), rows placed from the base (--lift: a map's hills raise the units on screen; Village at noon: --lift 46);
        # prints each device's measured scale and the base's position

    python3 tools/blender/preview/team_check32.py <repo> <type> [<out.png>]
        # every facing in all six sides' colours at 4, 2 and 1 px a game px (rhveh.js's recolour): blue left outside the mask,
        # masked pixels that are not team colour; contact sheet (made for the Ranger, works for any packed vehicle)
    python3 tools/blender/preview/directions_ref.py <repo> <type>
        # the regression reference's directions.png: the eight directions from the packed sheets
    node tools/blender/preview/ranger_check.js <out> [lineup] [fire] [wreck] [perf]
        # the Ranger in the RA2 build: line-ups beside the Light and Medium Tanks at normal and furthest zoom (PC, emulated
        # iPhone), tracers against the gun tip, wreck, pre-rendered against ?veh=voxel frame times
    ranger_gate2_sheet.py, ranger_rev2_sheet.py, ranger_gate4_sheet.py   # the Ranger's review sheets (see their docstrings)
    apc_gate1_sheet.py <repo> <board> <out dir>   # the APC's Gate 1 sheet: the concept board fitted to 22 x 14 beside the approved vehicles
    apc_gate2_sheet.py <repo> <in dir> <out dir>  # the APC's Gate 2 sheets A-C (see its docstring)
    apc_check.js <out> [lineup] [fire] [wreck] [perf] ; apc_gate4_sheet.py <repo> <out dir> ...   # the APC's Gate 4 checks and sheets
    btr_gate2_sheet.py <repo> <in dir> <out dir>  # the Soviet btr's Gate 2 sheets A-C, against the locked Allied APC (see its docstring)
    btr_check.js <out> [lineup] [fire] [wreck] [perf] ; btr_gate4_sheet.py <repo> <out dir> ...   # the btr's Gate 4 checks and sheets
    harv_gate1_sheet.py <repo> <concept board> <out dir>   # the Allied Ore Truck's Gate 1 sheet: proposed envelope (2D, no model) beside the locked Ranger, btr, Medium Tank; PC and iPhone normal zoom
    harv_capture.js <out> ; harv_gate1_ref.py <repo> <capture dir> <out.png>   # the Ore Truck's Gate 1 reference (current voxel truck beside the locked Ranger and btr)
    harv_gate2_sheet.py <repo> <in dir> <out dir>   # the Ore Truck's Gate 2 sheets A-C (model close-ups, gameplay scale, geometry)
    harv_check.js <out> [lineup] [dock] [video] [wreck] [night] ; harv_gate4_sheet.py <repo> <out> <layers> <gate2 r4_l> <ingame> [<team log>]   # the Ore Truck's Gate 4 checks and sheets A-D
    harv_sov_gate1_sheet.py <repo> <concept> <out dir>   # the Soviet tracked Ore Truck's Gate 1 sheet: envelope empty and loaded beside the finished Allied truck, ore-path diagram
    harv_sov_gate2_sheet.py <repo> <render dir> <out dir>  # the Soviet tracked Ore Truck's Gate 2 sheets (A close-ups, B gameplay scale beside the btr and the Allied truck, C geometry) from harv_sov_hd.py concept renders
    harv_sov_gate3_sheet.py <repo> <out dir> <layers dir> <packed root> [<team log>]  # the Soviet tracked Ore Truck's Gate 3 production review (A inventory and the 32-facing overlay check against loadref, B 32 facings empty and loaded, C the Refinery angle and team colours)
    harv_sov_check.js <out dir> [lineup] [dock] [cycle]          # the Soviet tracked Ore Truck in game beside the Allied truck: lineups, docked at the 30% threshold, a full harvest cycle (trace and MP4s)
    harv_sov_gate4_sheet.py <in-game dir> <out.png> [<regressions.txt>]  # its Gate 4 in-game review sheet
    mcv_gate2_sheet.py <repo> <in dir> <out dir> <cy_allies.webp>  # both Mobile Construction Yards' Gate 2 sheets (A close-ups, B same-scale lineup beside both Ore Trucks and the painted Allied Yard at PC and iPhone normal zoom, C elevations, plan, clay, sizes)
    mcv_gate3_sheet.py <repo> <out dir> <allied R4> <soviet R4> <before R12> <after R12>  # both MCVs' Gate 3 sheets (A eight directions with clipping and ground-contact checks, B the Allied cassettes' finish before and after, C lineup beside both Ore Trucks empty and loaded at PC and iPhone normal zoom, with silhouettes)
    prod_layers_render.py <script> <out> [--dirs ..]   # h/t/g/a layer renders made as production makes them, for gate3_sheet.py --layers
    apc_rev2_sheet.py <repo> <rev 1> <rev 2> <out.png> [--battle <png>]   # the APC's Revision 2 before-and-after sheet (rear views)

Benchmarks (`bench.js`, `clarity.js`, fidelity.js's frame times) are for milestones, not every vehicle.
