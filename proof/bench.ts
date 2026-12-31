/** npx vite-node proof/bench.ts: how much processor time the server needs to run a match itself. */
import { createBot } from '../src/sim/bot';
import { createRun, step } from '../src/sim/step';
import type { Input } from '../src/sim/types';
const p = (a: number[], k: number) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * k)].toFixed(3);
for (let round = 0; round < 2; round++)
  for (const level of [0, 1, 2]) {
    const tape: Input[] = [],
      s = createRun({ level, seed: 3 }),
      b = createBot(1, 2);
    while (s.outcome === 'playing') {
      const i = b(s);
      tape.push(i);
      step(s, i);
    }
    const r = createRun({ level, seed: 3 }),
      ms: number[] = [],
      all = performance.now();
    for (let k = 0; k < tape.length; k += 30) {
      const t = performance.now();
      for (const i of tape.slice(k, k + 30)) step(r, i);
      ms.push(performance.now() - t);
    }
    if (round)
      console.log(
        ['Skin', 'Lung', 'Brain'][level],
        tape.length,
        'ticks, whole run',
        (performance.now() - all).toFixed(0) + ' ms; one half-second message: median',
        p(ms, 0.5),
        'p99',
        p(ms, 0.99),
        'max',
        p(ms, 1),
        'ms',
      );
  }
