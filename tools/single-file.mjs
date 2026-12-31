// Folds the build into one self-contained HTML file: dist/cell-zero.html (opens by double-click).
const dir = process.argv[2] ?? 'dist', out = process.argv[3] ?? 'cell-zero.html';
import { readFileSync, writeFileSync } from 'node:fs';
let html = readFileSync(`${dir}/index.html`, 'utf8');
html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g, (_, f) => `<style>${readFileSync(`${dir}/` + f, 'utf8')}</style>`);
let js = '';
html = html.replace(/<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g, (_, f) => { js += readFileSync(`${dir}/` + f, 'utf8'); return ''; });
html = html.replace('</body>', () => `<script type="module">${js.replace(/<\/script/g, '<\\/script')}</script>\n</body>`);
writeFileSync(`${dir}/${out}`, html);
console.log(`${dir}/${out} ${(html.length / 1024).toFixed(0)} KB`);
