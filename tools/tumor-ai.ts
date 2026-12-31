/**
 * Trains and tests the Adaptive Tumor AI on scripted pilots.
 *   npx vite-node tools/tumor-ai.ts train            writes src/sim/mindPrior.ts
 *   npx vite-node tools/tumor-ai.ts test [part/of]   compares policies on pilots and seeds the training never saw
 */
import { writeFileSync } from 'node:fs';
import { LEVELS } from '../src/content/campaign';
import { createBot } from '../src/sim/bot';
import { blankLearner, FEATURES, learn, learnerOf, newLearner, TACTICS, type Choice, type Learner, type Policy } from '../src/sim/mind';
import { createRun, step } from '../src/sim/step';
import { STANDARD } from '../src/sim/types';

export interface Pilot {
  skill: number;
  only: number;
  seed: number;
}
const ARMS = [
  [1, 1, 1, 1],
  [2, 2, 2, 2],
  [2, 2, 3, 2],
  [2, 2, 3, 2],
  [2, 2, 3, 3],
];
/** One player's career: several missions, each starting from what the tumor learned before. */
export function career(p: Pilot, policy: Policy, from: Learner, missions: number, contexts?: (x: number[], c: Choice) => void) {
  let l = from,
    won = 0;
  const log: Choice[] = [];
  for (let i = 0; i < missions; i++) {
    const level = i % LEVELS.length,
      s = createRun({ level, seed: p.seed * 31 + i, mods: { ...STANDARD, arms: ARMS[level], mind: { learner: l, strength: 2, policy } } }),
      fly = createBot(p.skill, p.seed + i, p.only);
    let n = 0;
    while (s.outcome === 'playing' && s.tick < 60 * 600) {
      const x = s.mind!.ctx;
      step(s, fly(s));
      const c = s.mind!.log[n];
      if (c?.reward) {
        contexts?.(x, c);
        n++;
      }
    }
    if (s.outcome === 'won') won++;
    log.push(...s.mind!.log.filter(c => c.reward || c.pressure));
    l = learnerOf(s.mind!);
  }
  return { log, won, l };
}
const pilots = (n: number, seed: number): Pilot[] =>
  Array.from({ length: n }, (_, i) => ({ skill: [0.1, 0.3, 0.5, 0.7, 0.85, 1][i % 6], only: i % 4 === 3 ? 0 : -1, seed: seed + i * 17 }));

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
if (process.argv[2] === 'train') {
  // Every tactic is tried at random, so the prior is not fooled by the learner's own habits.
  const l = blankLearner(),
    all: number[][] = [];
  for (const p of pilots(Number(process.argv[3] ?? 60), 1000))
    career(p, 'random', blankLearner(), 6, (x, c) => {
      learn(l, c.tactic, x, c.reward);
      all.push(x);
    });
  l.x = l.x.map((_, i) => mean(all.map(x => x[i])));
  // The prior counts as about eight sections per tactic, so a real player soon outweighs it.
  const W = 0.25;
  l.A = l.A.map(a => a.map((v, i) => v * W + (i % (FEATURES.length + 1) === 0 ? 1 - W : 0)));
  l.b = l.b.map(b => b.map(v => v * W));
  const out = learnerOf({ ...l, n: TACTICS.map(() => 0), seen: 0 });
  writeFileSync(
    'src/sim/mindPrior.ts',
    `/** Written by tools/tumor-ai.ts: what the tumor knows before it meets a player. Learned from ${all.length} sections flown by scripted pilots. */\nimport type { Learner } from './mind';\nexport const PRIOR: Learner = ${JSON.stringify(out)};\n`,
  );
  console.log(all.length, 'sections', 'tries', l.n);
} else if (process.argv[2] === 'test') {
  const [part, of] = (process.argv[3] ?? '0/1').split('/').map(Number),
    group = pilots(24, 900_000).filter((_, i) => i % of === part),
    ways: [string, Policy, () => Learner][] = [
      ['fixed', 'calm', newLearner],
      ['random', 'random', newLearner],
      ['blank', 'learn', blankLearner],
      ['prior', 'learn', newLearner],
    ];
  for (const [name, policy, make] of ways)
    for (const p of group) {
      const r = career(p, policy, make(), 10),
        half = Math.floor(r.log.length / 2);
      console.log(
        JSON.stringify({
          name,
          skill: p.skill,
          only: p.only,
          won: r.won,
          first: mean(r.log.slice(0, half).map(c => c.reward)),
          late: mean(r.log.slice(half).map(c => c.reward)),
          pressure: mean(r.log.map(c => c.pressure)),
          used: TACTICS.map((_, a) => r.log.filter(c => c.tactic === a).length),
        }),
      );
    }
}
