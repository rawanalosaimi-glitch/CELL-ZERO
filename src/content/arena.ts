/** Radiation Duel, arena 1. Two pilots fly identical copies of this place, each alone. All four beams from the first second. */
import { byDistance, type Level } from './level';

export const TWIN: Level = {
  id: 'twin',
  boss: 'tide',
  phases: 2,
  bossStop: 1930,
  bossAhead: 56,
  goal: { kind: 'none', max: 1e9 },
  arms: [4, 4, 4],
  dose: 1000,
  harm: 1,
  starScore: 0,
  limit: 170 * 60,
  spare: 600,
  sections: [
    { name: 'Twin Chamber', line: 'Same tumor. Same dose. Two pilots', from: 0, radius: 15, speed: 28, bend: 0.9, look: 11, flow: 'pulse' },
    {
      name: 'The Nursery',
      line: 'Healthy cells everywhere. Aim with care',
      from: 860,
      radius: 21,
      speed: 27,
      bend: 0.5,
      look: 12,
      flow: 'breath',
    },
    {
      name: 'The Heart of It',
      line: 'Finish it first, and finish it clean',
      from: 1790,
      radius: 44,
      speed: 26,
      bend: 0,
      look: 13,
      flow: 'hall',
    },
  ],
  events: byDistance([
    { z: 40, do: 'line', n: 5, x: -3, y: 2 },
    { z: 110, do: 'swarm', n: 12 },
    { z: 190, do: 'cluster', angle: 0.4, cells: 8, gnawers: 2 },
    { z: 230, do: 'wave', type: 'drifter', at: [[-5, 3], [5, 3], [0, -3]] }, // prettier-ignore
    { z: 330, do: 'wave', type: 'dark', at: [[0, 3]] },
    { z: 400, do: 'energy', n: 8, x: -4, y: -3, dx: 1, dy: 0.7 },
    { z: 420, do: 'cluster', angle: 2.7, cells: 9, gnawers: 3 },
    { z: 480, do: 'wave', type: 'spitter', at: [[-6, 2], [6, 2]] }, // prettier-ignore
    { z: 540, do: 'snake', n: 12, turn: 1 },
    { z: 640, do: 'twins', at: [[-6, 2], [0, -4], [6, 2]] }, // prettier-ignore
    { z: 730, do: 'repair', x: 3, y: -2 },
    { z: 740, do: 'swarm', n: 14 },
    { z: 900, do: 'cluster', angle: 4.6, cells: 10, gnawers: 3 },
    { z: 940, do: 'wave', type: 'crust', at: [[-7, 3], [7, 3]] }, // prettier-ignore
    { z: 1040, do: 'cluster', angle: 1.2, cells: 9, gnawers: 3 },
    { z: 1080, do: 'energy', n: 9, x: 7, y: 4, dx: -1.6, dy: -0.8 },
    { z: 1130, do: 'wave', type: 'blinker', at: [[-7, 0], [7, 3]] }, // prettier-ignore
    { z: 1230, do: 'wave', type: 'dark', at: [[-7, 2], [7, 2]] }, // prettier-ignore
    { z: 1300, do: 'cluster', angle: 3.3, cells: 10, gnawers: 4 },
    { z: 1370, do: 'swarm', n: 18 },
    { z: 1450, do: 'wave', type: 'lunger', at: [[-8, 0], [0, 6], [8, 0]] }, // prettier-ignore
    { z: 1530, do: 'cluster', angle: 5.6, cells: 9, gnawers: 3 },
    { z: 1590, do: 'line', n: 8, x: 0, y: 0 },
    { z: 1660, do: 'repair', x: 0, y: 2 },
  ]),
};
