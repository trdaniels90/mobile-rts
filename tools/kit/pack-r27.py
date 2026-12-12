#!/usr/bin/env python3
"""Round 27 private iPhone kit package (PRIVATE: never published; served from a computer on the same Wi-Fi).
Usage: python3 tools/kit/pack-r27.py <repo> <outDir> <late-save.json>
Builds the single-file game (scripts/build-single-file.py) as <outDir>/index.html, the kit page <outDir>/kit27.html (the same build
with tools/kit/kit-r27.js added last), copies the asset folders the page loads, and the Round 25 save to <outDir>/r27-saves/."""
import os, shutil, subprocess, sys

root, out, save = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
subprocess.run([sys.executable, os.path.join(root, 'scripts/build-single-file.py'), os.path.join(out, 'index.html')], check=True, cwd=root)
html = open(os.path.join(out, 'index.html'), encoding='utf-8').read()
kit = open(os.path.join(root, 'tools/kit/kit-r27.js'), encoding='utf-8').read()
i = html.rfind('</body>')   # (the build has no closing tags: then the kit goes last)
if i < 0: i = len(html)
open(os.path.join(out, 'kit27.html'), 'w', encoding='utf-8').write(html[:i] + '\n<script>\n' + kit + '\n</script>\n' + html[i:])
ASSETS = ['cliffs', 'cliffs-hd', 'grounds', 'grounds-hd', 'icons', 'images', 'maps', 'normals', 'normals-hd', 'normals-rm', 'pics', 'sprites', 'sprites-hd', 'sprites-rm', 'textures', 'tpack']
for d in ASSETS:
    src, dst = os.path.join(root, d), os.path.join(out, d)
    if os.path.isdir(src):
        if os.path.exists(dst): shutil.rmtree(dst)
        shutil.copytree(src, dst)
os.makedirs(os.path.join(out, 'r27-saves'), exist_ok=True)
shutil.copy(save, os.path.join(out, 'r27-saves', 'late-bluffs-1-soviets-rebels-100.json'))
print('package:', out)
