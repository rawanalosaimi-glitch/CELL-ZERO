/** Small shared pieces of markup. */
export const $ = (id: string) => document.getElementById(id)!;
export const num = (n: number) => Math.round(n).toLocaleString('en-US');
export const pct = (x: number) => Math.round(x * 100) + '%';
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** For anything a person typed. */
export const safe = (t: string) => t.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const star = (on: boolean, i: number) =>
  `<svg class="star ${on ? 'on' : ''}" style="--i:${i}" viewBox="-50 -50 100 100" aria-hidden="true"><path d="M0-46 13-16 45-14 20 7 28 39 0 21-28 39-20 7-45-14-13-16Z"/></svg>`;
export const stars = (n: number) =>
  `<span class="stars" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => star(i < n, i)).join('')}</span>`;
export const TINT = ['#7ff0ff', '#ffd257', '#6fb4ff', '#c79bff'];
/** Little dose-with-depth curve, one per weapon. */
export function curve(w: number) {
  let d = 'M0 46';
  for (let i = 0; i <= 100; i += 1) {
    const t = i / 100,
      g = (c: number, k: number) => Math.exp(-(((t - c) / k) ** 2));
    const y =
      w === 0
        ? 0.55 + 0.35 * Math.min(1, t * 7) - 0.55 * Math.max(0, t - 0.14)
        : w === 1
          ? t < 0.32
            ? 0.85
            : Math.max(0, 0.85 - (t - 0.32) * 5)
          : w === 2
            ? (t < 0.8 ? 0.24 : 0) * (t < 0.76 ? 1 : 0) + 0.7 * g(0.74, 0.05)
            : (t < 0.75 ? 0.16 : t < 0.95 ? 0.1 : 0) + 0.8 * g(0.74, 0.03);
    d += `L${i} ${(46 - 42 * y).toFixed(1)}`;
  }
  return `<svg viewBox="0 0 100 48" aria-hidden="true"><path d="${d}L100 46Z" fill="${TINT[w]}"/></svg>`;
}
export const LOGO =
  '<svg class="logo" viewBox="0 0 720 370" fill="#fff" role="img" aria-label="CELL ZERO"><g font-family="Saira Extra Condensed" font-weight="800" font-size="235"><text x="-6" y="168" letter-spacing="2">CELL</text><text x="-6" y="352" letter-spacing="2">ZER</text></g><g transform="translate(362 268)"><ellipse rx="62" ry="84" fill="none" stroke="#fff" stroke-width="27"/><path d="M0-58V58M-36 0H36" stroke="#7ff0ff" stroke-width="3" opacity=".7"/><circle r="17" fill="#ff3f86"/><circle r="28" fill="none" stroke="#ff3f86" stroke-width="3"/></g></svg>';
export const badge = (r: number) =>
  `<svg class="badge" viewBox="-50 -50 100 100" aria-hidden="true"><path d="M0-46 40-23V23L0 46-40 23V-23Z" fill="#2a0c22cc" stroke="#ffd257" stroke-width="4"/>${Array.from({ length: Math.min(4, 1 + Math.floor(r / 2)) }, (_, i) => `<path d="M0 ${-24 + i * 11} 24 ${2 + i * 11} 0 ${-6 + i * 11}-24 ${2 + i * 11}Z" fill="#7ff0ff" opacity="${1 - i * 0.2}"/>`).join('')}</svg>`;
export const cr = (n: number) =>
  `<span class="cr"><svg viewBox="-12 -12 24 24" aria-label="credits" role="img"><circle r="10" fill="none" stroke="currentColor" stroke-width="2.4"/><circle r="3.6" fill="currentColor"/></svg>${num(n)}</span>`;
const ICONS: Record<string, string> = {
  gear: '<circle r="7"/><path d="M0-19V-12M0 19V12M-19 0H-12M19 0H12M-13.5-13.5-8.6-8.6M13.5 13.5 8.6 8.6M-13.5 13.5-8.6 8.6M13.5-13.5 8.6-8.6"/>',
  atom: '<circle r="3.5" fill="currentColor"/><ellipse rx="19" ry="7.5"/><ellipse rx="19" ry="7.5" transform="rotate(60)"/><ellipse rx="19" ry="7.5" transform="rotate(120)"/>',
  sun: '<rect x="-16" y="-14" width="32" height="31" rx="4"/><path d="M-16-4H16M-8-19V-10M8-19V-10M-6 6-1 11 8 1"/>',
  week: '<path d="M-17 13-6 0 2 7 17-12M17-12H6M17-12V-1"/>',
  cup: '<path d="M-10-16H10V-4A10 10 0 0 1-10-4ZM-10-11H-18A8 9 0 0 0-9-1M10-11H18A8 9 0 0 1 9-1M0 6V14M-8 16H8"/>',
  star: '<path d="M0-18 5-6 18-5 8 4 11 16 0 9-11 16-8 4-18-5-5-6Z"/>',
  book: '<path d="M0-12C-6-17-13-17-18-15V13C-13 11-6 11 0 16 6 11 13 11 18 13V-15C13-17 6-17 0-12ZM0-12V16"/>',
  friends: '<circle cx="-6" cy="-7" r="6.5"/><path d="M-19 14C-18 3 6 3 7 14M8-13A6 6 0 0 1 8-1M12 4C17 6 19 9 19 14"/>',
  mic: '<rect x="-5" y="-18" width="10" height="20" rx="5"/><path d="M-11-3A11 11 0 0 0 11-3M0 8V16"/>',
};
export const icon = (n: string) => `<svg class="ic" viewBox="-22 -22 44 44" aria-hidden="true">${ICONS[n]}</svg>`;
const FACES = ['#6fd6ff', '#ff5a72', '#ffd257', '#b47bff', '#5dffb0', '#ff9a4d', '#e9eef2', '#ff7ad1'];
/** Eight helmets, told apart by color and visor. */
export const avatar = (i: number) =>
  `<svg class="face2" viewBox="-50 -50 100 100" aria-hidden="true"><rect x="-50" y="-50" width="100" height="100" rx="16" fill="#0e1120"/><path d="M-32 46C-32 26-22 22 0 22S32 26 32 46Z" fill="#2a3146"/><path d="M0-36C22-36 29-20 28 0 27 18 14 27 0 27S-27 18-28 0C-29-20-22-36 0-36Z" fill="#cfd7e4"/><path d="${['M-21-8C-10-15 10-15 21-8 21 6 12 12 0 12S-21 6-21-8Z', 'M-22-10H22L16 8H-16Z', 'M-22-4 0-14 22-4 14 10H-14Z', 'M-20-12H-4V8H-14ZM20-12H4V8H14Z'][i % 4]}" fill="${FACES[i]}"/><path d="M-4-36H4V-20H-4Z" fill="${FACES[i]}"/></svg>`;
