#!/bin/sh
# Render one HUD portrait master from an approved HD model on the RA2 branch, read-only (no checkout, no merge).
#   tools/portrait-studio/studio.sh <repo> <unit script, e.g. htank_hd> <faction> <out.png> [ref, default origin/claude/ra2]
# Needs Blender as a Python module in a scratch venv (pip install bpy pillow). Then:
#   node tools/portraits.js <repo> add <out.png> <faction>/<type>
set -e
repo=$1; unit=$2; fac=$3; out=$4; ref=${5:-origin/claude/ra2}; py=${BPY:-python3}
work=$(mktemp -d)
for f in rh_vehicle voxlib $unit; do git -C "$repo" show "$ref:tools/blender/$f.py" > "$work/$f.py" 2>/dev/null || true; done
"$py" -I "$repo/tools/portrait-studio/studio.py" "$work/$unit.py" "$out" "$fac" ${SAMPLES:+--samples $SAMPLES} ${FACE:+--face $FACE}
rm -rf "$work" "$(dirname "$out")/_studio_tmp"
