/** Two short flights without a boss: a guided first flight, and a range for trying every beam. Neither can be lost by accident. */
import { byDistance, type Ev, type Level } from './level';

const calm = {
  boss: 'krust',
  phases: 2,
  bossStop: 1e7,
  bossAhead: 50,
  goal: { kind: 'none', max: 1e9 },
  harm: 0.35,
  starScore: 0,
} as const;
const say = (z: number, text: string): Ev => ({ z, do: 'hint', text });

export const SCHOOL: Level = {
  ...calm,
  id: 'school',
  arms: [1],
  dose: 3000,
  end: 1500,
  sections: [
    { name: 'Flight School', line: 'NOVA will talk you through it', from: 0, radius: 17, speed: 25, bend: 0.5, look: 0, flow: 'drift' },
  ],
  events: byDistance([
    say(5, 'Aim with the mouse. The ship follows'),
    { z: 60, do: 'energy', n: 5, x: -6, y: 2, dx: 1 },
    { z: 120, do: 'energy', n: 5, x: 6, y: -2, dx: -1 },
    say(190, 'Hold the left button to fire'),
    { z: 210, do: 'line', n: 5, x: -2, y: 1 },
    { z: 300, do: 'wave', type: 'drifter', at: [[-4, 2], [4, 2]] }, // prettier-ignore
    say(380, 'Gold cells are healthy. Shoot only the violet ones on them'),
    { z: 390, do: 'cluster', angle: 0.6, cells: 7, gnawers: 2 },
    say(520, 'Press E for Dose Vision'),
    { z: 530, do: 'cluster', angle: 2.6, cells: 8, gnawers: 2 },
    { z: 560, do: 'wave', type: 'drifter', at: [[0, 3]] },
    say(660, 'Dose is your ammunition. A miss costs double'),
    { z: 700, do: 'swarm', n: 10 },
    { z: 800, do: 'unlock', weapon: 1 },
    say(815, 'ARC reaches five at once, but only up close'),
    { z: 830, do: 'swarm', n: 16 },
    { z: 960, do: 'unlock', weapon: 2 },
    say(975, 'BRAGG stops at its target. Healthy cells in front are safer'),
    { z: 990, do: 'cluster', angle: 4.4, cells: 9, gnawers: 3 },
    { z: 1080, do: 'wave', type: 'crust', at: [[0, 2]] },
    { z: 1160, do: 'unlock', weapon: 3 },
    say(1175, 'HADRON has to charge. Keep it on a dark one'),
    { z: 1190, do: 'wave', type: 'dark', at: [[-3, 2]] },
    say(1300, 'Dodge with W A S D'),
    { z: 1310, do: 'wave', type: 'lunger', at: [[-5, 2], [5, 2]] }, // prettier-ignore
    say(1440, 'Well flown. Your first patient is waiting'),
  ]),
};
export const RANGE: Level = {
  ...calm,
  id: 'range',
  arms: [4],
  dose: 9000,
  end: 1700,
  sections: [
    { name: 'Test Range', line: 'Try every beam. Nothing here counts', from: 0, radius: 18, speed: 22, bend: 0.3, look: 11, flow: 'drift' },
  ],
  events: byDistance(
    [0, 400, 800, 1200].flatMap((z, i): Ev[] => [
      { z: z + 20, do: 'line', n: 6, x: -3 + i, y: 1 },
      { z: z + 90, do: 'swarm', n: 14 },
      { z: z + 170, do: 'cluster', angle: 0.5 + i * 1.6, cells: 8, gnawers: 3 },
      { z: z + 240, do: 'wave', type: 'dark', at: [[-4, 3], [4, 3]] }, // prettier-ignore
      { z: z + 320, do: 'wave', type: 'drifter', at: [[-6, 2], [0, 5], [6, 2]] }, // prettier-ignore
    ]),
  ),
};
