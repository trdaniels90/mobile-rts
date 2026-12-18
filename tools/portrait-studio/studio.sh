#!/bin/sh
# Render HUD portrait masters (revision 2) from the approved models, read-only: the RA2 branch's HD vehicle scripts come out
# of git with `git show` (no checkout, no merge); the normal game's .blend models are read from this checkout.
#   tools/portrait-studio/studio.sh <repo> <out dir> <faction/type>...     (subjects: SUBJECTS in studio.py)
# Env: REF (default origin/claude/ra2), SAMPLES (default 48), DRAFT (any value: 800 x 500, 16 samples), BPY (a python with the bpy module; default python3).
# Then, once approved: node tools/portraits.js <repo> add <out>/<faction>-<type>.png <faction>/<type>
set -e
repo=$(cd "$1" && pwd); out=$2; shift 2; ref=${REF:-origin/claude/ra2}; py=${BPY:-python3}
work=$(mktemp -d)
for f in rh_vehicle voxlib htank_hd mammoth_hd ranger_hd mtank harv_sov_hd harv_hd apc_hd btr_hd ltank_hd mcv_hd mcv_sov_hd; do
  git -C "$repo" show "$ref:tools/blender/$f.py" > "$work/$f.py" 2>/dev/null || rm -f "$work/$f.py"
done
for s in "$@"; do
  "$py" -I "$repo/tools/portrait-studio/studio.py" "$s" "$out" --src "$work" --repo "$repo" ${SAMPLES:+--samples $SAMPLES} ${DRAFT:+--draft} > "$out/log-$(echo $s | tr / -).txt" 2>&1 \
    && echo "done $s" || echo "FAILED $s (see $out/log-$(echo $s | tr / -).txt)"
  rm -rf "$out"/_studio_tmp_*
done
rm -rf "$work"
