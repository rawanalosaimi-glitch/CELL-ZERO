import { expect, it } from 'vitest';
import { trace } from '../src/sim/beam';
import { wingman } from '../src/sim/bot';
import { foe } from '../src/sim/core';
import { hashState } from '../src/sim/step';
import { createSquad, RESCUE, squadScore, stepSquad, take } from '../src/sim/squad';
import { IDLE, STANDARD, type Input, type State } from '../src/sim/types';

const crew = (n: number) => Array.from({ length: n }, () => STANDARD);
function flight(n: number, seed: number, skill = 0.9, alike = false) {
  const s = createSquad(seed, crew(n)),
    fly = crew(n).map((_, k) => wingman(skill, alike ? 5 : k + 1)),
    tape: Input[][] = [];
  while (s.outcome === 'playing' && s.tick < 25000) {
    const now = fly.map((f, k) => {
      take(s, k);
      return f(s);
    });
    tape.push(now);
    stepSquad(s, now);
  }
  return { s, tape };
}
const print = (s: State) => {
  const all = s.crew!.map((_, k) => {
    take(s, k);
    return hashState(s);
  });
  return all.join();
};
it('the same inputs give the same mission, whoever is looking', () => {
  const { s, tape } = flight(3, 2),
    again = createSquad(2, crew(3));
  tape.forEach((now, t) => {
    take(again, t % 3); // each page holds its own pilot between ticks
    stepSquad(again, now);
  });
  expect(print(again)).toBe(print(s));
  expect(squadScore(again)).toEqual(squadScore(s));
});
it('a snapshot flown on from the middle ends the same: the basis of prediction', () => {
  const { s, tape } = flight(2, 4),
    a = createSquad(4, crew(2));
  let b: State | null = null;
  tape.forEach((now, t) => {
    if (t === 900) b = structuredClone(a);
    stepSquad(a, now);
    if (b) stepSquad(b, now);
  });
  expect(print(b!)).toBe(print(s));
});
it('a fallen pilot is brought back by a teammate nearby, and only then', () => {
  const s = createSquad(1, crew(2)),
    [a, b] = s.crew!;
  a.ship.hull = 0;
  a.ship.down = 0.001;
  b.ship.x = 12;
  a.ship.x = 0;
  const rest = [IDLE, { ...IDLE, stick: true }];
  for (let t = 0; t < 60; t++) stepSquad(s, rest);
  expect(a.ship.down).toBe(0.001);
  b.ship.x = 1;
  for (let t = 0; t < RESCUE.seconds * 60 + 5; t++) stepSquad(s, rest);
  expect(a.ship.down).toBe(0);
  expect(a.ship.hull).toBeGreaterThan(40);
  expect(b.rescues).toBe(1);
  expect(s.outcome).toBe('playing');
});
it('the mission is lost only when every ship is down', () => {
  const s = createSquad(1, crew(3));
  for (const m of s.crew!) m.ship.inv = 0;
  const hit = (n: number) => {
    foe(s, 'mini', s.crew![n].ship.x, s.crew![n].ship.y, s.crew![n].ship.z + 0.5, { mode: 'lunge', ax: 0, ay: 0 });
    s.crew![n].ship.hull = 1;
    s.crew![n].ship.inv = 0;
    stepSquad(s, [IDLE, IDLE, IDLE]);
  };
  hit(0);
  expect(s.crew![0].ship.down).toBeGreaterThan(0);
  expect(s.outcome).toBe('playing');
  hit(1);
  expect(s.outcome).toBe('playing');
  // Something to collect is in the air at that moment, and nobody is left to collect it.
  const { x, y, z } = s.crew![2].ship;
  s.pickups.push({ id: 9999, kind: 'repair', x: x + 9, y, z: z + 8, px: x + 9, py: y, pz: z + 8, dead: false });
  hit(2);
  expect([s.outcome, s.why]).toEqual(['lost', 'hull']);
});
it('Crossfire: the second pilot hits harder, the preview knows it, and the beam itself is unchanged', () => {
  const s = createSquad(1, crew(2)),
    f = foe(s, 'crust', 0, 1, s.ship.z + 30, { fixed: true });
  take(s, 0);
  s.lock = f.id;
  const alone = trace(s).tumor[0];
  f.by = 1;
  f.at = s.tick;
  const both = trace(s).tumor[0];
  expect(both.loss).toBeCloseTo(alone.loss * 1.5, 6);
  expect(both.effect).toBe(alone.effect);
  f.by = 0; // the same pilot twice is no crossfire
  expect(trace(s).tumor[0].loss).toBe(alone.loss);
});
it('two decent pilots can win, and one alone cannot open the gates by accident', () => {
  const won = [1, 2, 3, 5, 6, 8].filter(seed => flight(2, seed).s.outcome === 'won');
  expect(won.length).toBeGreaterThan(1);
  // Pilots who think alike once waited forever for the closed core instead of shooting the gates.
  for (const seed of [1, 2, 4]) expect(flight(2, seed, 0.9, true).s.outcome).toBe('won');
});
