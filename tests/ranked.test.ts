import { expect, it } from 'vitest';
import { LEVELS } from '../src/content/campaign';
import { daily, dayOf, ranked, start, verify, weekOf, type Mission } from '../src/game/challenge';
import { pack, unpack } from '../src/game/tape';
import { createBot } from '../src/sim/bot';
import { finalScore, step } from '../src/sim/step';
import { IDLE, type Input } from '../src/sim/types';

function fly(m: Mission, skill = 1) {
  const s = start(m),
    b = createBot(skill, 1),
    inputs: Input[] = [];
  while (s.outcome === 'playing' && s.tick < 30000) {
    const i = b(s);
    inputs.push(i);
    step(s, i);
  }
  return { s, inputs };
}
const good = fly(ranked(0));

it('a tape survives packing, 8 bytes a tick', () => {
  const b = pack(good.inputs);
  expect(b.length).toBe(good.inputs.length * 8);
  expect(unpack(b)).toEqual(good.inputs.map(i => ({ ...i, ax: i.ax + 0, ay: i.ay + 0 })));
  const thumbs = [{ ...IDLE, ax: -850, mx: -0.37, my: 1, fire: true, vision: true, stick: true, weapon: 3 as const, wheel: -1 }];
  expect(unpack(pack(thumbs))).toEqual(thumbs);
});
it('impossible inputs are refused', () => {
  const bad = (at: number, v: number) => {
    const b = pack([IDLE]);
    b[at] = v;
    return () => unpack(b);
  };
  expect(() => unpack(pack([{ ...IDLE, ax: 9000 }]))).toThrow();
  expect(() => unpack(new Uint8Array(7))).toThrow();
  for (const [at, v] of [
    [4, 101], // a stick pushed past its edge
    [5, 128],
    [6, 64],
    [7, 255],
  ])
    expect(bad(at, v)).toThrow('impossible');
});
it('verification reproduces the score exactly', () => {
  expect(verify(ranked(0), good.inputs)).toMatchObject({ ok: true, score: finalScore(good.s).total });
});
it('an unfinished, extended or foreign run is refused', () => {
  expect(verify(ranked(0), good.inputs.slice(0, -200)).ok).toBe(false);
  expect(verify(ranked(0), [...good.inputs, IDLE]).ok).toBe(false);
  expect(verify(ranked(1), good.inputs).ok).toBe(false);
  expect(verify(ranked(7), good.inputs).ok).toBe(false);
});
it('the daily challenge is the same all day, changes between days, and uses every level', () => {
  const noon = 20816 * 86_400_000 + 43_200_000;
  expect(daily(dayOf(noon))).toEqual(daily(dayOf(noon + 3_600_000)));
  const month = Array.from({ length: 30 }, (_, i) => daily(20816 + i));
  expect(new Set(month.map(m => m.level)).size).toBe(LEVELS.length);
  expect(new Set(month.map(m => m.twist)).size).toBeGreaterThan(2);
});
it('weeks turn on Monday', () => {
  const monday = dayOf(Date.UTC(2026, 11, 28));
  expect(weekOf(monday)).toBe(weekOf(monday + 6));
  expect(weekOf(monday - 1)).toBe(weekOf(monday) - 1);
});
it.each(Array.from({ length: 12 }, (_, i) => i))('daily challenge %i can be won', i => {
  expect(fly(daily(20816 + i)).s.outcome).toBe('won');
});
