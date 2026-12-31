/** Draws captions and title cards for build.py: node cards.mjs <cut.json> <out folder> */
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
const [, , file, out] = process.argv,
  cut = JSON.parse(readFileSync(file, 'utf8')),
  font = (f, w) => `@font-face{font-family:${f.includes('extra') ? 'X' : 'S'};font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/${f}/files/${f}-latin-${w}-normal.woff2`).toString('base64')})}`; // prettier-ignore
const css = `${font('saira-condensed', 500)}${font('saira-condensed', 600)}${font('saira-extra-condensed', 800)}
*{box-sizing:border-box;margin:0}body{width:1920px;height:1080px;font:500 38px/1.3 S;color:#fff;overflow:hidden}
.cap{position:absolute;left:52px;bottom:40px;width:470px;background:#0a0612d9;border-radius:12px;padding:20px 24px 22px}
.cap h2{font:800 50px/1 X;color:#ff5a72;margin-bottom:8px}.cap p{font-size:33px;line-height:1.25}
.card{position:absolute;inset:0;background:radial-gradient(1500px 1000px at 72% 40%,#3a0c26 0,#12081a 55%,#08050d);padding:80px 130px;display:flex;flex-direction:column;justify-content:center;font-size:44px}
h1{font:800 124px/1 X;margin-bottom:52px}.zero{color:#ff3b57}
.grid{display:grid;gap:26px;grid-template-columns:1fr 1fr}.box{background:#ffffff0f;border-radius:16px;padding:36px 40px}.box b{display:block;font:800 64px/1.1 X;color:#7ff0ff;margin-bottom:6px}
.big{font:800 250px/.9 X;letter-spacing:4px}.tag{font:600 64px/1.2 S;margin-top:24px}
.bar{display:grid;grid-template-columns:420px 1fr 120px;align-items:center;gap:26px;margin:20px 0}.bar i{display:block;height:72px;border-radius:8px;background:#8d86a3}.bar.me i{background:#7ff0ff}
small{font-size:36px;color:#cfc8dc}.flow{display:flex;align-items:stretch;gap:0}.flow .box{flex:1}.flow span{align-self:center;font:800 70px/1 X;color:#ff5a72;padding:0 18px}`;
const bar = (n, v, me = '') => `<div class="bar ${me}"><span>${n}</span><i style="width:${v * 130}%"></i><b>${v.toFixed(2)}</b></div>`;
const CARDS = {
  title: `<div class="card mid"><div class="big">CELL <span class="zero">ZERO</span></div><div class="tag">Precision Is Survival</div></div>`,
  ai: `<div class="card"><h1>Does it learn? The measurements</h1><p style="margin-bottom:40px">Quality of the fight, from 0 to 1. 24 scripted pilots, 10 missions each.</p>${bar('Never adapts', 0.421)}${bar('Random attacks', 0.539)}${bar('The learning tumor', 0.583, 'me')}<p style="margin-top:44px"><small>The gain over random attacks is small but consistent (95% interval 0.02 to 0.07). Not yet tested with people.</small></p></div>`,
  arch: `<div class="card"><h1>A run is its button presses</h1><div class="flow"><div class="box"><b>Phone</b>Sends only what you pressed</div><span>›</span><div class="box"><b>Server</b>Flies the same run again</div><span>›</span><div class="box"><b>Score</b>Calculated, never trusted</div></div><p style="margin-top:56px">One set of rules runs in the browser, on the server and in the tests, and gives the same result every time.</p></div>`,
  science: `<div class="card"><h1>Physics you can feel</h1><div class="grid"><div class="box"><b>Photon</b>Fades slowly and goes through</div><div class="box"><b>Electron</b>Stops early</div><div class="box"><b>Proton</b>Peaks at one depth, then almost nothing</div><div class="box"><b>Carbon</b>Strong peak, small tail, loses less in low oxygen</div></div><p style="margin-top:44px"><small>Simplified models. A game, not a treatment planning tool.</small></p></div>`,
  build: `<div class="card"><h1>One developer, assisted by AI</h1><div class="grid"><div class="box"><b>Rawan Helal Alosaimi</b>Concept, scientific direction, game design decisions, review</div><div class="box"><b>Claude Code (AI)</b>Code, art and sound made by code, tests</div><div class="box"><b>171 automated tests</b>Rules, beams, economy, online rooms</div><div class="box"><b>No downloaded assets</b>Every creature, sound and note comes from code</div></div></div>`,
  end: `<div class="card mid"><div class="tag" style="font-size:58px;max-width:1500px;margin:0 0 50px">The strongest beam does not always win. The smartest radiation strategy wins.</div><div class="big" style="font-size:200px">CELL <span class="zero">ZERO</span></div><div style="font:600 56px/1.2 S;color:#7ff0ff;margin-top:18px">cell-zero.ronsug-1234.workers.dev</div><div class="tag">Rawan Helal Alosaimi</div><div style="font-size:40px;color:#cfc8dc;margin-top:14px">Solo Developer &amp; Medical Physics Student<br>Princess Nourah University</div></div>`,
};
const b = await chromium.launch(),
  p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
for (const k of new Set(cut.map(c => c[1]).filter(s => s.startsWith('card:')))) {
  await p.setContent(`<style>${css}</style>${CARDS[k.slice(5)]}`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: `${out}/${k.slice(5)}.png` });
}
for (const [i, c] of cut.entries()) {
  // Out of the way of the buttons that a menu shot is about.
  const at = { home: 'left:690px;top:36px;bottom:auto;width:540px', lab: 'left:auto;right:52px', win: 'left:900px' }[c[1]] ?? '';
  const show = c[5] && !c[1].startsWith('card:');
  await p.setContent(
    `<style>${css}</style>${show ? `<div class="cap" style="${at}">${c[4] ? `<h2>${c[4]}</h2>` : ''}<p>${c[5]}</p></div>` : ''}`,
  );
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: `${out}/c${String(i).padStart(2, '0')}.png`, omitBackground: true });
}
await b.close();
