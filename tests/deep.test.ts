/** Liver and Bone: clots that must not be left behind, walls that grow back, dense bone, and their two bosses. */
import { expect, it } from 'vitest';
import { energyAt, trace } from '../src/sim/beam';
import { createBot } from '../src/sim/bot';
import { spawn } from '../src/sim/core';
import { createRun, step } from '../src/sim/step';
import { IDLE, type State } from '../src/sim/types';

const idle = (s: State, seconds: number) => {
  for (let i = 0; i < seconds * 60 && s.outcome === 'playing'; i++) {
    s.ship.hull = 100;
    step(s, IDLE);
  }
};
it('a clot counts once when it is left behind, and too many end the mission', () => {
  const s = createRun({ level: 3, seed: 1 });
  spawn(s, { z: 0, do: 'clot', at: [[9, 9]] });
  const far = s.foes[0].z;
  while (s.ship.z < far + 10) idle(s, 0.1);
  expect(s.goal).toBeGreaterThanOrEqual(1);
  const before = s.goal;
  idle(s, 0.5);
  expect(s.goal).toBe(before);
  idle(s, 60);
  expect([s.outcome, s.why]).toEqual(['lost', 'goal']);
});
it('a wall grows back unless every block is down together', () => {
  const s = createRun({ level: 4, seed: 1 });
  spawn(s, { z: 0, do: 'wall', at: [[-5, 0], [5, 0]] }); // prettier-ignore
  const [a, b] = s.foes;
  expect(a.link).toBe(b.link);
  a.hp = 1;
  a.mode = 'down';
  a.cd = 30;
  idle(s, 1);
  expect([a.mode, a.hp]).toEqual(['fly', a.max * 0.6]);
});
it('dense bone shortens electrons and weakens photons, while a matched proton still peaks on the target', () => {
  const soft = createRun({ level: 1, seed: 1 }),
    bone = createRun({ level: 4, seed: 1 });
  expect(energyAt(trace(bone, 0), 60)).toBeLessThan(energyAt(trace(soft, 0), 60));
  expect(energyAt(trace(soft, 1), 30)).toBeGreaterThan(0);
  expect(energyAt(trace(bone, 1), 30)).toBe(0);
  const p = trace(bone, 2);
  expect(energyAt(p, p.end)).toBeCloseTo(1, 9);
});
it.each([
  [3, 'anchor'],
  [4, 'rampart'],
])('level %i: %s swings or rebuilds, and can be beaten', (level, kind) => {
  const s = createRun({ level, seed: 2 }),
    b = createBot(0.8, 5),
    xs = new Set<number>();
  let grown = 0,
    nodes = 0;
  while (s.outcome === 'playing' && s.tick < 60 * 400) {
    step(s, b(s));
    if (s.boss && s.boss.phase > 1) {
      xs.add(Math.round(s.foes.find(f => f.type === 'core')?.x ?? 0));
      const n = s.foes.filter(f => f.type === 'node').length;
      if (n > nodes) grown++;
      nodes = n;
    }
  }
  expect([s.boss?.kind, s.outcome]).toEqual([kind, 'won']);
  if (kind === 'anchor') expect(xs.size).toBeGreaterThan(8);
  else expect(grown).toBeGreaterThan(1);
});
