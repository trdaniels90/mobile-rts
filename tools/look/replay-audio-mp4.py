#!/usr/bin/env python3
"""MP4s from tools/look/replay-audio-ab.js: one per clip (live, new, old-spread, old-burst), the screencast frames with the
clip's sound lined up by wall time, a label in the corner; and ab.mp4, the four one after another.
   python3 tools/look/replay-audio-mp4.py <out dir of replay-audio-ab.js>"""
import json, os, subprocess, sys
out = sys.argv[1]
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
LABEL = {'live': 'The battle itself', 'new': 'New replay: 10 a second, sounds at their times',
         'old-spread': 'Old replay (2 a second), sounds spread', 'old-burst': 'Old replay (2 a second), as released: sounds in bursts'}
made = []
for name in ['live', 'new', 'old-spread', 'old-burst']:
    d = os.path.join(out, name)
    if not os.path.isdir(d): continue
    sync = json.load(open(os.path.join(d, 'sync.json')))
    off = sync['audioWall0'] - sync['videoWall0']   # the sound starts this long after the first frame
    mp4 = os.path.join(out, name + '.mp4')
    dur = float(json.load(open(os.path.join(out, 'timing.json')))['clip'])
    vf = ("scale=1280:-2,format=yuv420p,drawtext=fontfile=%s:text='%s':x=24:y=24:fontsize=30:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=10"
          % (FONT, LABEL[name].replace(':', '\\:')))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', os.path.join(d, 'frames.txt'),
                    '-itsoffset', '%.3f' % off, '-i', os.path.join(d, 'audio.webm'),
                    '-ss', '%.3f' % max(0, off), '-t', '%.2f' % dur, '-map', '0:v', '-map', '1:a', '-vf', vf, '-r', '30',
                    '-c:v', 'libx264', '-crf', '23', '-preset', 'veryfast', '-c:a', 'aac', '-b:a', '160k', mp4], check=True)
    made.append(mp4)
lst = os.path.join(out, 'ab.txt')
open(lst, 'w').write(''.join("file '%s'\n" % os.path.abspath(m) for m in made))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', os.path.join(out, 'ab.mp4')], check=True)
print('\n'.join(made + [os.path.join(out, 'ab.mp4')]))
