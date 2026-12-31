/**
 * Films the real game, frame by frame, with its own sound. The page runs on a made-up clock, so a slow computer still gets
 * smooth 1080p footage. The ship is flown by the scripted test pilot. Nothing is drawn or added that the game does not show.
 *
 *   node tools/film.mjs <shot.json> <out folder> [url]
 *
 * A shot: { level, skip, seconds, skill, save, menu: [[second, selector]], keys: [[second, code]], evals: [[second, js]], css, stills: [frame], audioOnly }
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [, , file, out, url = 'http://localhost:4173/'] = process.argv;
const shot = JSON.parse(readFileSync(file, 'utf8')),
  FPS = shot.fps ?? 24,
  RATE = 44100;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: shot.width ?? 1920, height: shot.height ?? 1080 } });
page.on('pageerror', e => console.log('page error:', e.message));
await page.addInitScript(
  ([save, seconds, rate]) => {
    if (!localStorage.getItem('cell-zero-3')) localStorage.setItem('cell-zero-3', save);
    let t = 0,
      raf = [],
      id = 1,
      timers = [],
      ctx = null,
      done = null,
      wake = null;
    const day = Date.now();
    performance.now = () => t;
    Date.now = () => day + Math.round(t);
    window.requestAnimationFrame = f => (raf.push(f), id++);
    window.setTimeout = (f, ms = 0, ...a) => (timers.push([t + ms, f, a, ++id]), id);
    window.clearTimeout = n => (timers = timers.filter(q => q[3] !== n));
    document.hasFocus = () => true;
    // the game's own synthesiser, rendered into a file instead of a loudspeaker
    const Off = window.OfflineAudioContext;
    window.AudioContext = class {
      constructor() {
        ctx = new Off(2, Math.ceil((seconds + 1) * rate), rate);
        ctx.resumeReal = ctx.resume.bind(ctx);
        ctx.resume = () => Promise.resolve();
        return ctx;
      }
    };
    let started = false,
      at = 0;
    window.__film = async (ms, record) => {
      t += ms;
      const due = timers.filter(q => q[0] <= t);
      timers = timers.filter(q => q[0] > t);
      for (const q of due) q[1](...q[2]);
      const now = raf;
      raf = [];
      for (const f of now) f(t);
      for (const a of document.getAnimations()) {
        a.pause();
        a.currentTime = Number(a.currentTime ?? 0) + ms;
        const end = a.effect?.getComputedTiming().endTime;
        if (a.currentTime >= end) a.finish();
      }
      if (!record || !ctx) return;
      at += ms / 1000;
      const stop = ctx.suspend(at);
      if (!started) {
        started = true;
        done = ctx.startRendering();
      } else void ctx.resumeReal();
      await stop;
    };
    window.__sound = async () => {
      if (!ctx || !started) return '';
      void ctx.resumeReal();
      const b = await done,
        n = Math.round(at * rate),
        o = new Int16Array(n * 2);
      for (const c of [0, 1]) {
        const d = b.getChannelData(Math.min(c, b.numberOfChannels - 1));
        for (let i = 0; i < n; i++) o[i * 2 + c] = Math.max(-1, Math.min(1, d[i])) * 32767;
      }
      let s = '';
      const u = new Uint8Array(o.buffer);
      for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
      return btoa(s);
    };
  },
  [JSON.stringify({ quality: 1, name: 'Nova', ...shot.save }), shot.seconds, RATE],
);
await page.goto(url);
const run = (n, rec = false) => page.evaluate(async ([n, r, ms]) => { for (let i = 0; i < n; i++) await window.__film(ms, r); }, [n, rec, 1000 / FPS]); // prettier-ignore
for (let i = 0; i < 400 && !(await page.evaluate(() => !!window.__cz)); i++) await run(1);
await run(10);
await page.evaluate(() => dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); // sound may start now
await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
if (shot.level !== undefined) {
  await page.evaluate(([l, k]) => { __cz.launch(l); __cz.auto(true, k); }, [shot.level, shot.skill ?? 0.9]); // prettier-ignore
  await run(3);
  if (shot.skip) await page.evaluate(n => __cz.skip(n), shot.skip);
  await run(shot.settle ?? 20);
}
// Clicks and waiting before the camera starts, on a small page because every picture costs time.
if (shot.before) {
  await page.setViewportSize({ width: 480, height: 270 });
  for (const q of shot.before) {
    if (q.click) await page.evaluate(([sel, text]) => [...document.querySelectorAll(sel)].find(e => e.textContent.includes(text)).click(), q.click); // prettier-ignore
    if (q.eval) await page.evaluate(q.eval);
    await run(Math.round((q.wait ?? 0.2) * FPS));
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  await run(5);
}
if (shot.css) await page.addStyleTag({ content: shot.css });
const cdp = await page.context().newCDPSession(page),
  ff = spawn('ffmpeg', ['-y', '-loglevel', shot.audioOnly ? 'quiet' : 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', `${out}/v.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] }); // prettier-ignore
const todo = [...(shot.menu ?? []).map(q => ['click', ...q]), ...(shot.keys ?? []).map(q => ['key', ...q]), ...(shot.evals ?? []).map(q => ['eval', ...q])].sort((a, b) => a[1] - b[1]); // prettier-ignore
const t0 = Date.now(),
  frames = Math.round(shot.seconds * FPS);
for (let f = 0; f < frames; f++) {
  while (todo.length && todo[0][1] * FPS <= f) {
    const [kind, , what] = todo.shift();
    if (kind === 'click') await page.evaluate(q => { const e = [...document.querySelectorAll(q.split('>>')[0])].find(e => !q.includes('>>') || e.textContent.includes(q.split('>>')[1])); if (e) e.click(); else console.error('nothing at', q); }, what); // prettier-ignore
    if (kind === 'key') await page.evaluate(c => { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code: c, key: c, bubbles: true })); }, what); // prettier-ignore
    if (kind === 'eval') await page.evaluate(what);
  }
  await run(1, true);
  if (shot.audioOnly) continue;
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93, optimizeForSpeed: true }),
    b = Buffer.from(data, 'base64');
  if (shot.stills?.includes(f)) writeFileSync(`${out}/still-${f}.jpg`, b);
  if (!ff.stdin.write(b)) await new Promise(r => ff.stdin.once('drain', r));
}
ff.stdin.end();
if (!shot.audioOnly) await new Promise(r => ff.on('close', r));
writeFileSync(`${out}/a.raw`, Buffer.from(await page.evaluate(() => window.__sound()), 'base64'));
console.log(out, frames, 'frames', ((Date.now() - t0) / frames).toFixed(0), 'ms each');
await browser.close();
