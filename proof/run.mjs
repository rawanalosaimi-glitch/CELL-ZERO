/** node run.mjs: starts the real Cloudflare runtime (workerd) on this machine and plays matches between separate browsers. */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';
const { chromium } = createRequire('/')('playwright');
const out = o => build({ bundle: true, format: 'esm', write: false, target: 'es2023', ...o }).then(r => r.outputFiles[0].text);
const [worker, client] = await Promise.all([out({ entryPoints: ['worker.ts'], external: ['cloudflare:workers'] }), out({ entryPoints: ['client.ts'] })]);
const page = `<!DOCTYPE html><meta charset=utf-8><script type=module>${client.replaceAll('</script', '<\\/script')}</script>`;
const mf = new Miniflare({ port: 8799,
  modules: [{ type: 'ESModule', path: 'main.js', contents: `import w,{Room} from './worker.js';export{Room};const P=${JSON.stringify(page)};export default{fetch(q,e){return new URL(q.url).pathname==='/play'?new Response(P,{headers:{'content-type':'text/html'}}):w.fetch(q,e)}}` }, { type: 'ESModule', path: 'worker.js', contents: worker }],
  modulesRoot: '.', compatibilityDate: '2026-08-01', durableObjects: { ROOMS: { className: 'Room', useSQLite: true } }, bindings: { SECRET: 'local-test-only' }, });
const only = process.argv[2]?.split(',');
const at = String(await mf.ready).replace(/\/$/, ''), browser = await chromium.launch(), results = {}, stat = a => { a = [...a].sort((x, y) => x - y); const p = k => Math.round(a[Math.floor((a.length - 1) * k)] * 10) / 10; return a.length ? { n: a.length, median: p(0.5), p95: p(0.95), max: p(1) } : null; };
const player = async qs => { const p = await (await browser.newContext()).newPage(); p.on('pageerror', e => console.log('page error', e.message)); await p.goto(`${at}/play?${qs}`); return p; };
const done = p => p.waitForFunction(() => window.log.result, null, { timeout: 85000 }).then(() => p.evaluate(() => window.log));
const tell = (name, a, b) => { const r = a.result.players; return (results[name] = { sameResultOnBoth: JSON.stringify(a.result) === JSON.stringify(b.result), localMatchesServer: a.hash === r[a.seat].hash && b.hash === r[b.seat].hash, players: r, roundTripMs: [stat(a.rtt), stat(b.rtt)], opponentUpdateGapMs: [stat(a.stale), stat(b.stale)], reconnects: [a.reconnects, b.reconnects], ticksResent: [a.resent, b.resent], restoredTicks: b.restored ?? 0 }); };
await Promise.all(Object.entries({
  good: async () => { const [a, b] = await Promise.all([player('room=good&skill=1'), player('room=good&skill=0.6')]); tell('duel, good connection', ...(await Promise.all([done(a), done(b)]))); },
  bad: async () => { const [a, b] = await Promise.all([player('room=bad&lag=100'), player('room=bad&lag=150&cut=600&skill=0.6')]); tell('duel, 100 and 150 ms each way, one player offline for 3 s', ...(await Promise.all([done(a), done(b)]))); },
  back: async () => { const [a, b] = await Promise.all([player('room=back&lag=40'), player('room=back&lag=40&skill=0.6')]); await b.waitForFunction(() => window.log.acked > 500).catch(async e => { console.log(JSON.stringify(await b.evaluate(() => window.log))); throw e; }); await b.reload(); tell('duel, one player reloads the page', ...(await Promise.all([done(a), done(b)]))); },
  relay: async () => { const [a, b] = await Promise.all([player('room=team&mode=relay&n=2&of=4'), player('room=team&mode=relay&n=2&of=4')]); const t = await Promise.all([a, b].map(p => p.waitForFunction(() => window.log.relay, null, { timeout: 40000 }).then(() => p.evaluate(() => window.log.relay)))); results['squad relay, 4 players'] = { delivered: t.flat().length, expected: 1200, deliveryMs: stat(t.flat()) }; },
  cheat: async () => {
    const no = {}, tok = async () => (await fetch(at + '/guest')).text(), open = (room, t) => new Promise(r => { const w = new WebSocket(`${at.replace('http', 'ws')}/${room}?token=${t}`); w.binaryType = 'arraybuffer'; w.got = []; w.onmessage = e => w.got.push(typeof e.data === 'string' ? JSON.parse(e.data) : e.data); w.onopen = () => r(w); w.onerror = () => r(null); }), wait = ms => new Promise(r => setTimeout(r, ms));
    const msg = (from, n, bad) => { const b = new Uint8Array(4 + n * 8); new DataView(b.buffer).setUint32(0, from); for (let i = 0; i < n; i++) b[4 + i * 8 + 7] = 8; if (bad) b[8] = 101; return b; };
    const t = await tok(); no['forged sign-in'] = (await fetch(`${at}/x?token=${t.slice(0, -3)}AAA`)).status; no['no sign-in'] = (await fetch(`${at}/x`)).status;
    for (const [name, m] of [['faster than time', msg(0, 1200)], ['impossible input', msg(0, 6, true)]]) { const room = 'c' + m.length, a = await open(room, await tok()), b = await open(room, await tok()); await wait(500); a.send(m); await wait(300); no[name] = a.got.find(x => x.t === 'refused')?.why ?? 'ACCEPTED'; if (name[0] === 'f') no['third player'] = (await open(room, await tok())) ? 'LET IN' : 'refused'; b.close(); }
    results['cheating and access'] = no;
  },
  direct: async () => { const p = await Promise.all([0, 1].map(i => player(`room=p2p&mode=direct&seat=${i}`))); const t = await Promise.all(p.map(p => p.waitForFunction(() => window.log.relay, null, { timeout: 30000 }).then(() => p.evaluate(() => window.log.relay)))); results['squad, device to device (WebRTC)'] = { delivered: t.flat().length, expected: 200, deliveryMs: stat(t.flat()) }; },
}).filter(([k]) => !only || only.includes(k)).map(([k, f]) => f().catch(e => (results[k] = 'FAILED: ' + e.message.split('\n')[0]))));
console.log(JSON.stringify(results, null, 1)); writeFileSync('result.json', JSON.stringify(results, null, 1)); await browser.close(); await mf.dispose();
