/** npm run squad: scripted pilots fly the co-op mission in crews of one to four, to balance it. */
import { wingman } from '../src/sim/bot';
import { hashState } from '../src/sim/step';
import { createSquad, squadScore, stepSquad, take } from '../src/sim/squad';
import { STANDARD } from '../src/sim/types';

const N = Number(process.argv[2] ?? 6);
console.log('| crew | skill | won | lost to | minutes | tissue | dose left | rescues | crossfires | score |\n|' + '---|'.repeat(10));
for (const n of [1, 2, 3, 4])
  for (const skill of [0.2, 0.5, 0.9]) {
    const runs = Array.from({ length: N }, (_, seed) => {
      const s = createSquad(
          seed + 1,
          Array.from({ length: n }, () => ({ ...STANDARD, arms: [2, 1, 1, 1] })),
        ),
        fly = Array.from({ length: n }, (_, k) => wingman(skill, seed * 9 + k));
      while (s.outcome === 'playing' && s.tick < 30000)
        stepSquad(
          s,
          fly.map((f, k) => {
            take(s, k);
            return f(s);
          }),
        );
      hashState(s);
      return { s, r: squadScore(s) };
    });
    const avg = (f: (x: (typeof runs)[0]) => number) => runs.reduce((a, x) => a + f(x), 0) / N,
      why = runs.filter(x => !x.r.won).map(x => x.s.why || 'stuck');
    console.log(
      `| ${n} | ${skill} | ${avg(x => +x.r.won).toFixed(2)} | ${why.join(' ')} | ${(avg(x => x.s.tick) / 3600).toFixed(1)} | ${Math.round(avg(x => x.r.kept * 100))}% | ${Math.round(avg(x => (x.s.dose / x.s.doseMax) * 100))}% | ${avg(x => x.r.crew.reduce((a, c) => a + c.rescues, 0)).toFixed(1)} | ${Math.round(avg(x => x.r.crew.reduce((a, c) => a + c.crossfires, 0)))} | ${Math.round(avg(x => x.r.total))} |`,
    );
  }
