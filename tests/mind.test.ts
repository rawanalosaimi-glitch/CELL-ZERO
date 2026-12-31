import { expect, it } from 'vitest';
import {
  blankLearner,
  choose,
  FEATURES,
  FORCE,
  judge,
  learn,
  learnerOf,
  newLearner,
  repairLearner,
  rewardOf,
  TACTICS,
  TARGET,
} from '../src/sim/mind';
import { createBot } from '../src/sim/bot';
import { createRun, hashState, replay, step } from '../src/sim/step';
import { STANDARD, type Input } from '../src/sim/types';
import { daily, ranked } from '../src/game/challenge';
import { duelRun } from '../src/sim/duel';
import { campaignMission, remember, say } from '../src/game/tumor';
import { fresh, repair } from '../src/game/progress';
import { FLIGHT_SCHOOL } from '../src/content/campaign';

const at = (o: Partial<Record<(typeof FEATURES)[number], number>>) => FEATURES.map(f => o[f] ?? (f === 'bias' ? 1 : 0.5));
const ALL = TACTICS.map((_, i) => i);

it('it learns: the same algorithm ends with different tactics for different players', () => {
  const sniper = at({ aim: 1, motion: 0 }),
    dodger = at({ aim: 0.2, motion: 1 }),
    l = blankLearner();
  // A made-up world: weaving is the fair fight for a sniper, aggression for a dodger, and everything else is dull.
  for (let i = 0; i < 160; i++) {
    const x = i % 2 ? sniper : dodger,
      { tactic } = choose(l, x, ALL);
    learn(l, tactic, x, (i % 2 ? tactic === 1 : tactic === 2) ? 0.9 : 0.2);
  }
  expect(TACTICS[choose(l, sniper, ALL, 0).tactic]).toBe('weave');
  expect(TACTICS[choose(l, dodger, ALL, 0).tactic]).toBe('rush');
});
it('it changes its mind when the player changes', () => {
  const l = blankLearner(),
    x = at({});
  for (let i = 0; i < 40; i++) learn(l, 1, x, 0.9);
  const before = judge(l, 1, x).mean;
  for (let i = 0; i < 40; i++) learn(l, 1, x, 0.1);
  expect(before).toBeGreaterThan(0.8);
  expect(judge(l, 1, x).mean).toBeLessThan(0.4);
});
it('less is known about a tactic that was tried less', () => {
  const l = blankLearner(),
    x = at({});
  for (let i = 0; i < 10; i++) learn(l, 1, x, 0.5);
  expect(judge(l, 1, x).doubt).toBeLessThan(judge(l, 2, x).doubt);
});
it('the reward is highest for a fair fight, and nothing for a defeat', () => {
  expect(rewardOf(TARGET)).toBe(1);
  expect(rewardOf(0)).toBeLessThan(0.2);
  expect(rewardOf(1)).toBe(0);
});
const fly = (level: number, skill: number, seed = 1) => {
  const options = { level, seed, mods: { ...STANDARD, arms: [2, 2, 3, 2], mind: { learner: newLearner(), strength: 2 } } },
    s = createRun(options),
    b = createBot(skill, seed),
    inputs: Input[] = [];
  while (s.outcome === 'playing') {
    inputs.push(b(s));
    step(s, inputs[inputs.length - 1]);
    expect(s.mind!.force).toBeGreaterThanOrEqual(FORCE[0]);
    expect(s.mind!.force).toBeLessThanOrEqual(FORCE[1]);
  }
  return { s, options, inputs };
};
it.each([0, 1, 2, 3, 4])('a mission with a learning tumor replays bit for bit, level %i', level => {
  const { s, options, inputs } = fly(level, 0.6),
    again = replay(createRun(options), inputs);
  expect(hashState(again)).toBe(hashState(s));
  expect(again.mind).toEqual(s.mind);
  expect(s.mind!.log.length).toBeGreaterThan(2);
  expect(s.mind!.log[0].tactic).toBe(0); // it watches a new player first
});
it('a player in trouble is given room, and the same attack never comes twice in a row', () => {
  const s = createRun({ level: 1, mods: { ...STANDARD, mind: { learner: { ...newLearner(), seen: 5 }, strength: 2 } } });
  s.ship.hull = 20;
  step(s, createBot(0)(s));
  expect(s.mind!.tactic).toBe('rest');
  for (const seed of [1, 2, 3, 4]) {
    const log = fly(1, 0.7, seed).s.mind!.log.map(c => c.tactic);
    log.forEach((t, i) => i && t !== 0 && t !== 6 && expect(t).not.toBe(log[i - 1]));
  }
});
it('ranked runs, daily challenges, duels and training have no learning tumor', () => {
  const p = fresh();
  expect([ranked(0).mods.mind, daily(5).mods.mind, duelRun(3).mods.mind, campaignMission(p, FLIGHT_SCHOOL).mods.mind]).toEqual([
    null,
    null,
    null,
    null,
  ]);
  expect(campaignMission(p, 0).mods.mind).not.toBeNull();
});
it('what was learned survives the save, and a damaged save starts again from the prior', () => {
  const p = fresh(),
    { s } = fly(0, 0.5);
  remember(p, s);
  const back = repair(JSON.parse(JSON.stringify(p)));
  expect(repairLearner(back.ai)).toEqual(learnerOf(s.mind!));
  for (const bad of [
    null,
    5,
    {},
    { A: [], b: [], n: [], x: [] },
    { ...newLearner(), A: newLearner().A.map(a => a.map(() => 0)) },
    { ...newLearner(), x: ['a'] },
  ])
    expect(repairLearner(bad)).toEqual(newLearner());
});
it('the game says why, and says when it is only trying something out', () => {
  const c = { section: 0, tactic: 2, why: 1, value: 0.84, trial: false, held: false, expected: 0, pressure: 0, reward: 0 };
  expect(say(c)).toContain('your accuracy, 84%');
  expect(say({ ...c, trial: true })).toContain('trying');
  expect(say({ ...c, tactic: 6, held: true })).toContain('exhausted');
});
