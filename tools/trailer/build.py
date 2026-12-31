"""
Cuts the trailer from clips filmed in the game (tools/film.mjs), screenshots and title cards.
  python3 tools/trailer/build.py <film folder> <out folder>
Writes the video, the subtitles and the script from one list, so they always match.
"""
import json, os, subprocess, sys
F, OUT = sys.argv[1].rstrip('/'), sys.argv[2].rstrip('/')
HERE = os.path.dirname(os.path.abspath(__file__))
W = F + '/work'
os.makedirs(W, exist_ok=True); os.makedirs(OUT, exist_ok=True)
FPS = 24
# (chapter, source, start in clip, seconds, headline, caption). source: a clip name, 'card:NAME' or 'still:PATH'
CUT = json.load(open(HERE + '/cut.json'))
# A third argument 'join' only puts the finished parts and music together again. Numbers after it are parts to make anew, as in: join 27 30
JOIN, REDO = 'join' in sys.argv[3:], {int(x) for x in sys.argv[3:] if x.isdigit()}
def sh(*a, part=False):
    if not (part and JOIN): subprocess.run(a, check=True)
def clock(t, sep=','):
    ms = round(t * 1000); return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02}{sep}{ms%1000:03}'
# 1. overlays and cards, drawn by the browser with the game's own typeface
json.dump(CUT, open(W + '/cut.json', 'w'))
sh('node', HERE + '/cards.mjs', W + '/cut.json', W, part=not REDO)
# 2. every segment as its own file with sound
t, srt, rows, parts = 0, [], [], []
for i, (chapter, src, a, d, head, text) in enumerate(CUT):
    o = f'{W}/s{i:02}.mp4'; cap = f'{W}/c{i:02}.png'
    n = round(d * FPS)
    fade = f'fade=t=in:st=0:d=0.25,fade=t=out:st={d-0.25}:d=0.25' if src.startswith(('card', 'still')) else 'null'
    if src.startswith('card:') or src.startswith('still:'):
        img = f"{W}/{src[5:]}.png" if src.startswith('card:') else src[6:]
        zoom = '1' if src.startswith('card:') else "1+0.035*on/%d" % n
        vin = ['-loop', '1', '-framerate', str(FPS), '-t', str(d), '-i', img]
        base = f"[0:v]scale=3840:2160,zoompan=z='{zoom}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1920x1080:fps={FPS},{fade}[b]"
        aud = ['-f', 'lavfi', '-t', str(d), '-i', 'anullsrc=r=44100:cl=stereo']
        af = '[1:a]anull[a]'
    else:
        vin = ['-ss', str(a), '-t', str(d), '-i', f'{F}/{src}/v.mp4']
        base = f'[0:v]fps={FPS},scale=1920:1080,{fade}[b]'
        aud = ['-f', 's16le', '-ar', '44100', '-ac', '2', '-ss', str(a), '-t', str(d), '-i', f'{F}/{src}/a.raw']
        af = f'[1:a]volume=0.9,afade=t=in:d=0.15,afade=t=out:st={d-0.3}:d=0.3,apad=whole_dur={d}[a]'
    capin = f"[2:v]format=rgba,fade=t=in:st=0.15:d=0.3:alpha=1,fade=t=out:st={d-0.35}:d=0.3:alpha=1[c];[b][c]overlay=0:0,format=yuv420p[v]"
    sh('ffmpeg', '-y', '-loglevel', 'error', *vin, *aud, '-loop', '1', '-framerate', str(FPS), '-t', str(d), '-i', cap, '-filter_complex', f'{base};{af};{capin}',
       '-map', '[v]', '-map', '[a]', '-frames:v', str(n), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-c:a', 'pcm_s16le', o.replace('.mp4', '.mov'), part=i not in REDO)
    parts.append(o.replace('.mp4', '.mov'))
    if text: srt.append((t + 0.1, t + d - 0.1, (head + '. ' if head else '') + text))
    rows.append((t, chapter, src, head, text)); t += n / FPS
open(W + '/list.txt', 'w').write(''.join(f"file '{p}'\n" for p in parts))
# 3. music: the game's own engine. One plan entry per stretch: seconds, level, intensity, boss
plan, left = json.load(open(HERE + '/music.json')), t
plan[-1][0] = max(4, round(t - sum(q[0] for q in plan[:-1]), 2))
sh('node', HERE + '/music.mjs', W + '/music.raw', json.dumps(plan), part=True)
name = OUT + '/CELL-ZERO-TRAILER.mp4'
sh('ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', W + '/list.txt', '-f', 's16le', '-ar', '44100', '-ac', '2', '-i', W + '/music.raw', '-filter_complex',
   f'[0:a]volume=0.8[x];[1:a]volume=1.1,afade=t=in:d=1,afade=t=out:st={t-3}:d=3[m];[x][m]amix=inputs=2:normalize=0,loudnorm=I=-15:TP=-1.5:LRA=11,aresample=48000[a]',
   '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-maxrate', '14M', '-bufsize', '28M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-t', str(t), name)
open(OUT + '/CELL-ZERO-SUBTITLES.srt', 'w').write('\n'.join(f'{i+1}\n{clock(a)} --> {clock(b)}\n{x}\n' for i, (a, b, x) in enumerate(srt)))
md = ['# CELL ZERO trailer: script', '', f'Length {int(t//60)}:{int(t%60):02}. 1920×1080, 24 frames per second. Text on screen instead of a voice, with music and effects from the game\'s own sound engine.', '',
      'Every moving picture was filmed in the game with `tools/film.mjs`. **The ship is flown by a scripted test pilot, not by a person.** The computer that filmed it is slow, so each frame was drawn at its own pace and then played at normal speed. Squad pictures are screenshots of two browsers playing together through the server on one computer.', '',
      '| Time | Chapter | Picture | On screen |', '|---|---|---|---|']
md += [f'| {int(a//60)}:{int(a%60):02} | {c} | {s.split("/")[-1]} | {("**"+h+".** ") if h else ""}{x} |' for a, c, s, h, x in rows]
open(OUT + '/CELL-ZERO-VIDEO-SCRIPT.md', 'w').write('\n'.join(md) + '\n')
print('length', round(t, 1), 's', os.path.getsize(name) // 1000000, 'MB')
