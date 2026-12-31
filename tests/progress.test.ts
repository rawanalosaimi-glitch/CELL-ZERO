import { expect, it } from 'vitest';
import { LEVELS } from '../src/content/campaign';
import { ranked, type Mission } from '../src/game/challenge';
import { advice, whyLost } from '../src/game/advice';
import { cleanName } from '../src/game/names';
import { award, buy, canPlay, fresh, goalOf, modsOf, needOf, recordWin, repair, RPS, statusOf } from '../src/game/progress';
import { createRun, finalScore } from '../src/sim/step';
import { STANDARD } from '../src/sim/types';

const mission = (level: number): Mission => ({ mode: 'campaign', level, seed: 1, mods: STANDARD, day: 0, twist: '' });
const win = (level: number, score = 300000, lost = 0) => {
  const s = createRun({ level });
  s.score = score;
  s.outcome = 'won';
  s.stats.shots = 100;
  s.stats.hitShots = 70;
  s.stats.cellsTotal = 20;
  s.stats.cellsLost = lost;
  return s;
};
const finish = (p: ReturnType<typeof fresh>, level: number, score?: number, lost?: number, m = mission(level)) => {
  const s = win(level, score, lost);
  return recordWin(p, m, s, finalScore(s), 100);
};

/** Rich enough to buy whatever a test needs. */
const arm = (p: ReturnType<typeof fresh>, weapon: number, level: number) => {
  p.credits = 1e6;
  while (p.arms[weapon] < level) expect(buy(p, { kind: 'arm', id: String(weapon) })).toBe(true);
};
it('each mission needs the one before it and enough weapon power', () => {
  const p = fresh();
  expect([0, 1, 2, 4, 5].map(i => statusOf(p, i))).toEqual(['open', 'locked', 'locked', 'locked', 'planned']);
  finish(p, 0);
  expect(statusOf(p, 1)).toBe('power');
  expect(canPlay(p, 1)).toBe(false);
  arm(p, 0, 2);
  expect([0, 1, 2].map(i => canPlay(p, i))).toEqual([true, true, false]);
  finish(p, 1);
  // The rule from the design document: proton 5,000 is needed, 3,500 is not enough.
  arm(p, 2, 2);
  expect(needOf(p, 2)).toMatchObject({ weapon: 2, need: 5000, have: 3500, missing: 1500, cost: 2500, ok: false });
  expect(canPlay(p, 2)).toBe(false);
  expect(goalOf(p)).toMatchObject({ kind: 'power', level: 2 });
  arm(p, 2, 3);
  expect(canPlay(p, 2)).toBe(true);
  finish(p, 2);
  expect([-1, 3, 99, 101].map(i => canPlay(p, i))).toEqual([false, false, false, false]);
});
it('no amount of XP or credits opens a mission without the power', () => {
  const p = fresh();
  finish(p, 0);
  p.xp = 1e9;
  p.credits = 1e6;
  expect(canPlay(p, 1)).toBe(false);
});
it('a weapon that has not been found has no power and cannot be bought', () => {
  const p = fresh();
  p.credits = 1e6;
  expect(buy(p, { kind: 'arm', id: '2' })).toBe(false);
  for (const id of ['-1', '9', 'x', '__proto__'])
    for (const kind of ['arm', 'ship', 'trail', 'upgrade'] as const) expect(buy(p, { kind, id })).toBe(false);
  expect(p.credits).toBe(1e6);
});
it('missions already completed stay open in an older save, and are paid once', () => {
  const old = {
      levels: { skin: { clears: 2, best: 250000, stars: 3 }, lung: { clears: 1, best: 200000, stars: 1 } },
      upgrades: { hull: 1 },
    },
    p = repair(old);
  expect([0, 1, 2].map(i => statusOf(p, i))).toEqual(['done', 'done', 'power']);
  expect(p.credits).toBe(1000 + 300 + 900 + 1400 + 300 + 300);
  expect(p.upgrades).toEqual({ hull: 1 });
  expect(repair(JSON.parse(JSON.stringify(p)))).toEqual(p);
});
it('every weapon power rises with its level', () => {
  for (const r of RPS) expect([...r].sort((a, b) => a - b)).toEqual([...r]);
});
it('a defeat can never be written as progress', () => {
  const p = fresh(),
    s = win(0);
  s.outcome = 'lost';
  expect(() => recordWin(p, mission(0), s, finalScore(s), 1)).toThrow();
  expect(p).toEqual(fresh());
});
it('replays keep the best of everything and report new records', () => {
  const p = fresh();
  finish(p, 0, 200000);
  const r = finish(p, 0, 100000, 5);
  expect(r.records).toEqual([]);
  expect(p.levels.skin.best).toBeGreaterThan(200000);
  expect(p.levels.skin.stars).toBe(3);
  expect(finish(p, 0, 400000).records).toContain('Best score');
});
it('repeating an easy level pays almost no XP', () => {
  const p = fresh(),
    first = finish(p, 0).xp,
    again = finish(p, 0).xp;
  expect(again).toBeLessThan(first * 0.06);
});
it('credits are spent once and never go below zero', () => {
  const p = fresh();
  expect(buy(p, { kind: 'upgrade', id: 'hull' })).toBe(false);
  p.credits = 3300;
  expect([0, 0, 0].map(() => buy(p, { kind: 'upgrade', id: 'hull' }))).toEqual([true, true, false]);
  expect(p.credits).toBe(100);
  expect(modsOf(p).hull).toBe(140);
  expect(buy(p, { kind: 'ship', id: '1' })).toBe(false);
  p.credits = 5000;
  expect([buy(p, { kind: 'ship', id: '1' }), buy(p, { kind: 'ship', id: '1' })]).toEqual([true, false]);
  expect(modsOf(p)).toMatchObject({ hull: 125, agile: 1.2 });
});
it('one-time rewards are paid once, and replays pay less but never nothing', () => {
  const p = fresh(),
    pays: number[] = [];
  for (let i = 0; i < 8; i++) {
    const before = p.credits,
      r = finish(p, 0);
    pays.push(p.credits - before);
    expect(r.credits.reduce((n, [, v]) => n + v, 0)).toBe(p.credits - before);
    for (const name of ['First victory', 'KRUST defeated', 'New stars']) expect(r.credits.some(([n]) => n === name)).toBe(i === 0);
  }
  expect(pays[1]).toBeLessThan(pays[0] / 2);
  expect(Math.min(...pays)).toBeGreaterThanOrEqual(400);
  expect(award(p, 'x', 50, 'once')).toEqual([['x', 50]]);
  expect(award(p, 'x', 50, 'once')).toEqual([]);
});
it('the daily and weekly rewards are paid once each', () => {
  const p = fresh(),
    m: Mission = { ...mission(0), mode: 'daily', day: 100 };
  const lines = Array.from({ length: 12 }, () => finish(p, 0, undefined, 0, m).credits.map(c => c[0])).flat();
  expect(lines.filter(n => n === 'Daily challenge')).toHaveLength(1);
  expect(lines.filter(n => n === 'Weekly challenge')).toHaveLength(1);
});
it('upgrades never reach a ranked run', () => {
  const p = fresh();
  finish(p, 0);
  arm(p, 0, 5);
  buy(p, { kind: 'upgrade', id: 'hull' });
  expect(ranked(0).mods).toEqual(STANDARD);
});
it('a ranked win does not unlock or change the campaign', () => {
  const p = fresh();
  finish(p, 0);
  const before = structuredClone(p.levels);
  const r = finish(p, 0, 900000, 0, ranked(0));
  expect(p.levels).toEqual(before);
  expect(r.place).toBe(1);
  expect(p.boards['ranked:skin']).toHaveLength(1);
});
it('progress survives saving and loading', () => {
  const p = fresh();
  finish(p, 0);
  finish(p, 1);
  arm(p, 3, 4);
  buy(p, { kind: 'upgrade', id: 'dose' });
  buy(p, { kind: 'ship', id: '2' });
  p.name = 'Nova 7';
  expect(repair(JSON.parse(JSON.stringify(p)))).toEqual(p);
});
it.each([
  null,
  7,
  'x',
  [],
  { levels: 3 },
  { levels: { brain: { clears: 9, best: 1, stars: 3 } } },
  { xp: 'NaN', upgrades: { hull: 99 }, medals: [1, 'fake'] },
  { levels: { skin: { clears: -4 } } },
  { arms: [9, 'x', -1, 5], loadout: [2, 2], ships: [7, 'a'], ship: 4, trail: 99, paid: [1, {}], credits: -50, week: 3 },
])('a damaged or edited save cannot open a locked level: %j', raw => {
  const p = repair(raw);
  expect([0, 1, 2].map(i => canPlay(p, i))).toEqual([true, false, false]);
  expect(p.upgrades.hull ?? 0).toBeLessThanOrEqual(2);
  expect(p.medals).toEqual([]);
  expect([p.credits, p.ship, p.trail]).toEqual([0, 0, 0]);
  expect(p.arms.slice(1)).toEqual([1, 1, 1]);
});
it('achievements are earned once', () => {
  const p = fresh();
  expect(finish(p, 0).medals).toContain('skin');
  expect(finish(p, 0).medals).toEqual([]);
});
it('every defeat has a reason and advice', () => {
  for (let level = 0; level < LEVELS.length; level++)
    for (const why of ['hull', 'tissue', 'dose', 'goal'] as const) {
      const s = createRun({ level });
      s.why = why;
      expect(whyLost(s).length).toBeGreaterThan(10);
      expect(advice(s).length).toBeGreaterThan(20);
    }
});
it('call signs are cleaned', () => {
  expect(cleanName('  <b>روان</b>  7! ')).toBe('bروانb 7');
  expect(cleanName('x'.repeat(50))).toHaveLength(16);
});
it('touch settings are kept, limited to sensible values, and added to older saves', () => {
  const p = fresh();
  p.touch = { look: 1.6, stick: 0.8, haptics: false, lefty: true, size: 1.2, opacity: 0.5, depth: true };
  expect(repair(JSON.parse(JSON.stringify(p))).touch).toEqual(p.touch);
  expect(repair({ xp: 5 }).touch).toEqual(fresh().touch);
  expect(repair({ touch: { look: 99, size: -4, opacity: 0, stick: 'fast' } }).touch).toMatchObject({
    look: 2.5,
    size: 0.8,
    opacity: 0.35,
    stick: 1,
  });
});
