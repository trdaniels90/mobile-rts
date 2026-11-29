# Blender tank previews (approval stage)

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
