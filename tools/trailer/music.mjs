/** Renders the music of the game to a file, without effects. Needs `npm run dev`. Used by build.py. */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const PLAN = JSON.parse(process.argv[3]);
const b = await chromium.launch(),
  p = await b.newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.route('**/blank', r => r.fulfill({ contentType: 'text/html', body: '<html></html>' }));
await p.goto('http://localhost:5173/blank');
const o = await p.evaluate(async plan => {
  const total = plan.reduce((n, q) => n + q[0], 0),
    R = 44100,
    Off = window.OfflineAudioContext;
  let ctx;
  window.AudioContext = class {
    constructor() {
      ctx = new Off(2, Math.ceil((total + 1) * R), R);
      Object.defineProperty(ctx, 'state', { get: () => 'running' });
      ctx.go = Off.prototype.resume.bind(ctx);
      ctx.resume = () => Promise.resolve();
      return ctx;
    }
  };
  const m = await import('/src/audio/audio.ts'),
    { createRun } = await import('/src/sim/step.ts');
  const A = Object.values(m).find(v => typeof v === 'function' && v.prototype?.tick),
    a = new A();
  a.volume(1, 1);
  (a.start ?? a.unlock ?? a.wake).call(a);
  let t = 0,
    done;
  const runs = plan.map(q => {
    const s = createRun({ level: q[1], seed: 1 });
    s.mult = q[2];
    if (q[3]) s.boss = { phase: 1 };
    return s;
  });
  for (let i = 0; i < total * 20; i++) {
    const at = (i + 1) / 20;
    let k = 0,
      e = plan[0][0];
    while (at > e && k < plan.length - 1) e += plan[++k][0];
    a.tick(runs[k], true);
    const st = ctx.suspend(at);
    if (!done) done = ctx.startRendering();
    else ctx.go();
    await st;
  }
  ctx.go();
  const buf = await done,
    n = Math.round(total * R),
    out = new Int16Array(n * 2);
  for (const c of [0, 1]) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) out[i * 2 + c] = Math.max(-1, Math.min(1, d[i])) * 32767;
  }
  let s = '';
  const u = new Uint8Array(out.buffer);
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
}, PLAN);
writeFileSync(process.argv[2], Buffer.from(o, 'base64'));
await b.close();
