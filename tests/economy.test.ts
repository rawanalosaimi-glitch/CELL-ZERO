/** Whole careers, flown by scripted pilots through the real rules, from an empty save to the last finished mission. */
import { expect, it } from 'vitest';
import { LEVELS } from '../src/content/campaign';
import { daily, start, type Mission } from '../src/game/challenge';
import { buy, canPlay, earnTips, fresh, goalOf, recordWin, SHIPS, UPGRADES, type Progress } from '../src/game/progress';
import { campaignMission, remember } from '../src/game/tumor';
import { createBot } from '../src/sim/bot';
import { finalScore, step } from '../src/sim/step';

const DAY = 20800;
function career(skill: number, waste: boolean) {
  const p: Progress = fresh(),
    extra = LEVELS.map(() => 0),
    log: string[] = [];
  let flights = 0,
    lost = 0;
  const fly = (m: Mission) => {
    const s = start(m),
      b = createBot(skill, ++flights);
    while (s.outcome === 'playing') step(s, b(s));
    remember(p, s);
    if (s.outcome === 'won') recordWin(p, m, s, finalScore(s), DAY);
    else lost++;
  };
  const mission = (level: number): Mission => ({ ...campaignMission(p, level), seed: flights + 1 });
  while (flights < (waste ? 100 : 40)) {
    const g = goalOf(p);
    if (g.kind === 'stars') break;
    if (waste) {
      for (let i = 1; i < SHIPS.length; i++) buy(p, { kind: 'ship', id: String(i) });
      for (const id of Object.keys(UPGRADES)) while (buy(p, { kind: 'upgrade', id }));
      for (let i = 1; i < 5; i++) buy(p, { kind: 'trail', id: String(i) });
    }
    if (g.kind === 'power') while (!goalOf(p).need.ok && buy(p, { kind: 'arm', id: String(g.need.weapon) }));
    if (canPlay(p, g.level)) {
      fly(mission(g.level));
      log.push(`L${g.level + 1}`);
      continue;
    }
    extra[g.level]++;
    const t = earnTips(p, DAY)[0];
    log.push(t.text);
    fly(t.act === 'daily' && canPlay(p, daily(DAY).level) ? daily(DAY) : mission(t.act === 'daily' ? 0 : t.level));
  }
  return { p, extra, flights, lost, log };
}
it.each([0.4, 0.7, 1])('a new player of skill %f reaches every mission without grinding', { timeout: 60_000 }, skill => {
  const c = career(skill, false);
  console.log(skill, c.flights, 'flights', c.lost, 'lost, extra per level', c.extra, c.log.join(' > '));
  expect(goalOf(c.p).kind).toBe('stars');
  expect(Math.max(...c.extra)).toBeLessThanOrEqual(3);
});
it('a player who buys everything else first is never locked out', { timeout: 60_000 }, () => {
  const c = career(0.7, true);
  console.log('waste', c.flights, c.extra);
  expect(goalOf(c.p).kind).toBe('stars');
});
