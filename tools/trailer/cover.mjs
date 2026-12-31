/** Cover and video thumbnail from one screenshot of the game (HUD hidden): node cover.mjs <out folder> */
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
const out = process.argv[2],
  font = (f, w) => `@font-face{font-family:F${w};src:url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/${f}/files/${f}-latin-${w}-normal.woff2`).toString('base64')})}`, // prettier-ignore
  shot = `data:image/png;base64,${readFileSync('tools/trailer/cover-shot.png').toString('base64')}`;
const page = (w, h, big, extra) => `<style>${font('saira-extra-condensed', 800)}${font('saira-condensed', 600)}
*{margin:0}body{width:${w}px;height:${h}px;position:relative;overflow:hidden;color:#fff;background:#120604}
img{position:absolute;width:${w * 1.3}px;left:${-w * 0.01}px;top:${-h * 0.15}px}
i{position:absolute;inset:0;background:linear-gradient(90deg,#0b0308f2 0,#0b0308b8 30%,#0b030800 58%),linear-gradient(0deg,#0b0308b0 0,#0b030800 30%)}
div{position:absolute;left:${w * 0.055}px;top:${h * 0.24}px;font:800 ${big}px/.84 F800;letter-spacing:-2px;text-shadow:0 6px 50px #000}b{color:#ff3b57;display:block}
p{font:600 ${big * 0.235}px/1.2 F600;letter-spacing:0;margin-top:${big * 0.16}px}</style><img src="${shot}"><i></i><div>CELL<b>ZERO</b><p>${extra}</p></div>`;
const b = await chromium.launch(),
  p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.setContent(page(1920, 1080, 330, 'Precision Is Survival'));
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: `${out}/CELL-ZERO-COVER.png` });
await p.setViewportSize({ width: 1280, height: 720 });
await p.setContent(page(1280, 720, 230, 'Radiation is your weapon'));
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: `${out}/CELL-ZERO-YOUTUBE-THUMBNAIL.png` });
await b.close();
