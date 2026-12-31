/** Call signs and invitation codes. Used by the browser and the server. */
export const cleanName = (n: string) =>
  n
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);

/** No 0, 1, I, L or O, so a code can be read aloud. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const isCode = (c: string) => c.length === 6 && [...c].every(x => LETTERS.includes(x));
export const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), n => LETTERS[n % LETTERS.length]).join('');
/** A device's secret: 256 random bits. It proves who a guest is, so it never leaves the device except to this game's own server. */
export const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
