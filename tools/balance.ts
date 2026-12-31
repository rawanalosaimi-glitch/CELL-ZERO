import { LEVELS } from '../src/content/campaign';
import { createBot } from '../src/sim/bot';
import { createRun, finalScore, step } from '../src/sim/step';
import { IDLE, type Input, type State } from '../src/sim/types';

const holdFire = () => {
  const b = createBot(0.4, 3);
  return (s: State): Input => ({ ...b(s), fire: true, weapon: -1 });
};
const pilots: [string, (seed: number) => (s: State) => Input][] = [
  ['expert', n => createBot(1, n)],
  ['average', n => createBot(0.4, n)],
  ['beginner', n => createBot(0.1, n)],
  ['HELIOS only', n => createBot(1, n, 0)],
  ['ARC only', n => createBot(1, n, 1)],
  ['never lets go of fire', holdFire],
  ['does nothing', () => () => IDLE],
];
const only = process.argv[2];
for (const [level, L] of LEVELS.entries()) {
  if (only && L.id !== only) continue;
  console.log(
    `\n### ${L.id}\n\n| pilot | result | time | score | stars | hull | healthy | destroyed | accuracy | dose left | goal | hits | phases |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|`,
  );
  for (const [name, make] of pilots)
    for (const seed of [1, 2]) {
      const s = createRun({ level, seed }),
        pilot = make(seed * 3),
        marks: string[] = [];
      let peak = 0;
      while (s.outcome === 'playing' && s.tick < 60 * 600) {
        step(s, pilot(s));
        peak = Math.max(peak, s.goal);
        for (const e of s.events) {
          if (e.t === 'section') marks.push(`s${e.n}@${Math.round(s.time)}`);
          if (e.t === 'phase') marks.push(`p${e.n}@${Math.round(s.time)}`);
        }
      }
      const f = finalScore(s),
        pc = (x: number) => `${Math.round(x * 100)}%`;
      console.log(
        `| ${name} ${seed} | ${s.outcome} ${s.why} | ${Math.round(s.time)}s | ${f.total} | ${f.stars} | ${Math.round(s.ship.hull)} | ${pc(f.kept)} | ${pc(f.destroyed)} | ${pc(f.accuracy)} | ${pc(s.dose / s.doseMax)} | ${Math.round(peak)}/${L.goal.max} | ${s.stats.hits} | ${marks.join(' ')} |`,
      );
    }
}
