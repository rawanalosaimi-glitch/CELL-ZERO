/** Packs a run's inputs into 8 bytes a tick, and refuses anything a real controller could not produce. */
import type { Input } from '../sim/types';

export const BYTES = 8;
const LIMIT = 4000;
export function pack(inputs: readonly Input[]): Uint8Array {
  const out = new Uint8Array(inputs.length * BYTES),
    v = new DataView(out.buffer);
  inputs.forEach((i, n) => {
    const o = n * BYTES;
    v.setInt16(o, i.ax);
    v.setInt16(o + 2, i.ay);
    v.setInt8(o + 4, Math.round(i.mx * 100));
    v.setInt8(o + 5, Math.round(i.my * 100));
    v.setUint8(
      o + 6,
      [i.fire, i.focus, i.dash, i.assist, i.vision, i.stick].reduce((b, on, k) => b | (Number(on) << k), 0),
    );
    v.setUint8(o + 7, (i.weapon + 1) | ((i.wheel + 1) << 3));
  });
  return out;
}
export function unpack(b: Uint8Array): Input[] {
  if (b.length % BYTES) throw new Error('bad tape length');
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength),
    out: Input[] = [];
  for (let o = 0; o < b.length; o += BYTES) {
    const ax = v.getInt16(o),
      ay = v.getInt16(o + 2),
      mx = v.getInt8(o + 4),
      my = v.getInt8(o + 5),
      f = v.getUint8(o + 6),
      g = v.getUint8(o + 7),
      weapon = (g & 7) - 1,
      wheel = (g >> 3) - 1;
    if (Math.abs(ax) > LIMIT || Math.abs(ay) > LIMIT || Math.abs(mx) > 100 || Math.abs(my) > 100 || f > 63 || weapon > 3 || wheel > 1)
      throw new Error('impossible input');
    out.push({
      ax,
      ay,
      mx: mx / 100,
      my: my / 100,
      fire: !!(f & 1),
      focus: !!(f & 2),
      dash: !!(f & 4),
      assist: !!(f & 8),
      vision: !!(f & 16),
      stick: !!(f & 32),
      weapon: weapon as Input['weapon'],
      wheel,
    });
  }
  return out;
}
