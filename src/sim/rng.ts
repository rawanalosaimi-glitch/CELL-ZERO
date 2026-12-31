/** Seeded generator (mulberry32). State lives in the sim state so runs can be replayed. */
export interface Rng {
  s: number;
}
export const rng = (seed: number): Rng => ({ s: seed | 0 });
export function rand(r: Rng): number {
  r.s = (r.s + 0x6d2b79f5) | 0;
  let t = Math.imul(r.s ^ (r.s >>> 15), 1 | r.s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const range = (r: Rng, lo: number, hi: number) => lo + (hi - lo) * rand(r);
