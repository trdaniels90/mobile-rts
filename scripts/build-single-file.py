#!/usr/bin/env python3
"""Bundle the game into one self-contained HTML file (CSS and JS inlined).

Usage: python3 scripts/build-single-file.py [output.html] [--diag] [--pctest] [--replays=<list.json>]
Useful for hosts that serve a single page, such as a Claude artifact.
--diag: the diagnostics build (src/diag.js always on; no match reports to Supabase).
--pctest: the PC controls test build (ui.js PC_PROTO: prototype cursors and order markers, F6 scroll speed, F9 test fight).
--replays=<list.json>: a private preview with replays published beside the page (replay.js PREVIEW): the Replays page lists
  these instead of the public ones (a claude.ai artifact cannot reach Supabase). The list: rows as the `replays` table's, each
  with `file`, the .rhr's path beside the page (or the .rhr in base64 as `<name>.b64.txt`: an artifact serves no .rhr).
--offline: a private single-player preview (owner's phone evaluation): RH_BUILD.offline, no online play, no match reports, and a
  Content-Security-Policy that lets the page reach only its own address (no game server, no Supabase, no web fonts).
  With --diag too (Phase 2.15, the private phone evaluation): the diagnostics panel kept on the device (diag.js: no upload, not even
  to the artifact's database; Export (copy) and Save to file). Checked by tools/sim/offline-preview-check.js.
--portrait-pack=<out.json>: the PC HUD's portraits (portraits/, one file each) all in one file, to publish beside the page as
  portraits/pack.json: a claude.ai artifact holds at most 512 files. The page then reads that file instead of portraits/manifest.json
  and the single pictures. Only this build differs: src/ and the web app keep the separate files.
Every build carries window.RH_BUILD: the git commit and branch it was made from, and when.
"""
import json
import pathlib
import re
import sys
import subprocess
import datetime

root = pathlib.Path(__file__).resolve().parent.parent
args = [a for a in sys.argv[1:] if not a.startswith('--')]
diag = '--diag' in sys.argv
pctest = '--pctest' in sys.argv
offline = '--offline' in sys.argv
pack = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--portrait-pack=')), None)
rp = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--replays=')), None)
def git(*a):
    try: return subprocess.run(['git', *a], cwd=root, capture_output=True, text=True).stdout.strip()
    except Exception: return ''
dirty = bool(git('status', '--porcelain', '--', 'src', 'index.html', 'style.css'))
build = {'commit': git('rev-parse', '--short', 'HEAD') + ('+dirty' if dirty else ''), 'branch': git('rev-parse', '--abbrev-ref', 'HEAD'),
         'built': datetime.datetime.utcnow().strftime('%Y-%m-%dT%H:%MZ'), 'diag': diag, 'pctest': pctest}
if offline: build['offline'] = True
if rp: build['replays'] = json.loads(pathlib.Path(rp).read_text())
import json
html = (root / 'index.html').read_text()
body = re.search(r'<!-- BEGIN BODY -->(.*)<!-- END BODY -->', html, re.S).group(1)
fonts = re.search(r'<link rel="stylesheet" href="(https://fonts[^"]+)">', html).group(1)
# The loading screen's picture goes in the page itself, so it shows before anything else has loaded.
import base64
body = body.replace('src="images/loading.jpg"', 'src="data:image/jpeg;base64,' + base64.b64encode((root / 'images' / 'loading.jpg').read_bytes()).decode() + '"')
css = (root / 'style.css').read_text()
# The PC HUD's small pictures (hud/<faction>/*.webp, about 110 KB in all) go in the page as data URLs: a hosted copy then
# needs none of them as separate files (the owner's artifacts are near their file limit).
css = re.sub(r'url\((hud/[a-z]+/[a-z0-9-]+\.webp)\)', lambda m: 'url(data:image/webp;base64,' + base64.b64encode((root / m.group(1)).read_bytes()).decode() + ')', css)
scripts = re.findall(r'<script src="([^"]+)"></script>', html)
js = '\n'.join((root / src).read_text() for src in scripts)

if pack:
    man = json.loads((root / 'portraits' / 'manifest.json').read_text())
    pics = {f: base64.b64encode((root / 'portraits' / f).read_bytes()).decode() for f in sorted({e['file'] for e in man['items'].values()})}
    pathlib.Path(pack).write_text(json.dumps({'items': man['items'], 'pics': pics}, separators=(',', ':')))
    def swap(old, new, n):
        global js
        if js.count(old) != n: sys.exit(f'--portrait-pack: expected {n} of {old!r} in the scripts, found {js.count(old)}')
        js = js.replace(old, new)
    swap("'portraits/' + e.file + (e.v ? '?v=' + e.v : '')", "Portraits.packed[e.file]", 2)
    swap("fetch('portraits/manifest.json', { cache: 'no-cache' })", "fetch('portraits/pack.json', { cache: 'no-cache' })", 1)
    swap("if (j && j.items) { Portraits.map = j.items;", "if (j && j.items) { Portraits.packed = {}; for (const f in j.pics) Portraits.packed[f] = "
         "URL.createObjectURL(new Blob([Uint8Array.from(atob(j.pics[f]), (c) => c.charCodeAt(0))], { type: 'image/webp' })); Portraits.map = j.items;", 1)

csp = ('<meta http-equiv="Content-Security-Policy" content="default-src \'self\' data: blob: \'unsafe-inline\' \'unsafe-eval\'; connect-src \'self\' data: blob:">'
       if offline else f'<link rel="stylesheet" href="{fonts}">')
# A doctype and the character set first: the page has symbols (stars, arrows) that a server sending text/html with no charset
# would otherwise show garbled. (claude.ai sends UTF-8 itself; a plain web server, as for a local package, may not.)
out = f'''<!DOCTYPE html>
<meta charset="utf-8">
<title>Red Horizon</title>
<meta name="description" content="Allies versus Soviets real-time strategy for iPhone and web browsers.">
{csp}
<style>
{css}
</style>
{body.strip()}
<script>window.RH_BUILD = {json.dumps(build)};</script>
<script>
{js}
</script>
'''
dest = pathlib.Path(args[0]) if args else root / 'dist' / 'red-horizon.html'
dest.parent.mkdir(parents=True, exist_ok=True)
dest.write_text(out, encoding='utf-8')
print(f'Wrote {dest} ({len(out) // 1024} KB)')
