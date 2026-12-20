#!/usr/bin/env bash
# The private Windows diagnostics package (owner only; Phase 2.10). Never published or deployed: a folder to copy to the owner's PC.
#   tools/windows-diag/make-package.sh <repo> <outdir>
# <outdir>/game/       the diagnostics build (build-single-file.py --diag) and every asset folder a computer loads at run time
# <outdir>/launcher/   serve.ps1 (built-in Windows PowerShell web server, localhost only) and serve.py (fallback, Python)
# <outdir>/Start Red Horizon Diagnostics.bat, README.txt
# Left out: the phones' compressed ground (*.etc: a computer loads the .webp pictures, art.js GROUND_ROOMY / gl.js RES_RGBA),
# .git, server/, source art (art/), the docs. Check the result with tools/windows-diag/test-package.js (every request answered).
set -euo pipefail
repo=$(cd "${1:?usage: make-package.sh <repo> <outdir>}" && pwd)
out=${2:?usage: make-package.sh <repo> <outdir>}
here=$(cd "$(dirname "$0")" && pwd)
case "$out" in /|"$repo"|"$repo"/*) echo "refusing to write into $out" >&2; exit 1;; esac
rm -rf "$out"; mkdir -p "$out/game" "$out/launcher"
python3 "$repo/scripts/build-single-file.py" "$out/game/index.html" --diag
# Asset folders the page fetches (sprites, HD sheets, normal maps, ground, crags, portraits, terrain pack, textures, map
# previews, fonts, icons). hud/ and images/loading.jpg are inlined in the page but copied anyway (small).
for d in portraits sprites sprites-hd sprites-rm normals normals-hd normals-rm grounds grounds-hd cliffs cliffs-hd textures tpack pics maps fonts icons hud images; do
  [ -d "$repo/$d" ] || continue
  (cd "$repo" && find "$d" -type f ! -name '*.etc' ! -name '*.md' ! -name '.*' -print0) | (cd "$repo" && xargs -0 cp --parents -t "$out/game")
done
cp "$here/launcher/serve.ps1" "$here/launcher/serve.py" "$out/launcher/"
cp "$here/Start Red Horizon Diagnostics.bat" "$here/README.txt" "$out/"
# Windows line endings for the files the owner opens or Windows runs.
for f in "$out/Start Red Horizon Diagnostics.bat" "$out/README.txt" "$out/launcher/serve.ps1"; do sed -i 's/\r$//; s/$/\r/' "$f"; done
echo "{\"built\":\"$(date -u +%Y-%m-%dT%H:%MZ)\",\"commit\":\"$(git -C "$repo" rev-parse --short HEAD)\",\"branch\":\"$(git -C "$repo" rev-parse --abbrev-ref HEAD)\"}" > "$out/game/package-info.json"
du -sh "$out" | sed 's/^/package size: /'
