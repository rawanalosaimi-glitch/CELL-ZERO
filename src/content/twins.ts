/** Squad Campaign, mission 1. Two sides of every room, so that a crew has to split up and come together again. */
import { byDistance, type Level } from './level';

export const PANCREAS: Level = {
  id: 'pancreas',
  boss: 'gemini',
  phases: 3,
  bossStop: 2580,
  bossAhead: 56,
  goal: { kind: 'clusters', max: 4 },
  arms: [3, 4, 4, 4],
  dose: 2100,
  harm: 1,
  starScore: 0,
  sections: [
    {
      name: 'The Duct',
      line: 'Stay together. Two beams on one tumor hit harder',
      from: 0,
      radius: 17,
      speed: 27,
      bend: 0.8,
      look: 14,
      flow: 'pulse',
    },
    {
      name: 'Islands',
      line: 'Healthy cells on both sides. Split up',
      from: 900,
      radius: 24,
      speed: 26,
      bend: 0.5,
      look: 15,
      flow: 'breath',
    },
    { name: 'The Fork', line: 'Cover each other', from: 1720, radius: 17, speed: 33, bend: 1, look: 16, flow: 'rush' },
    { name: 'The Twin Gate', line: 'Both gates. At the same time', from: 2440, radius: 44, speed: 26, bend: 0, look: 17, flow: 'hall' },
  ],
  events: byDistance([
    { z: 40, do: 'line', n: 5, x: -5, y: 2 },
    { z: 60, do: 'line', n: 5, x: 5, y: 2 },
    { z: 130, do: 'hint', text: 'Hit the same tumor as a teammate: Crossfire' },
    { z: 150, do: 'wave', type: 'crust', at: [[0, 2]] },
    { z: 260, do: 'twins', at: [[-8, 1], [8, 1]] }, // prettier-ignore
    { z: 275, do: 'hint', text: 'Linked pair. Drop both together' },
    { z: 380, do: 'cluster', angle: 0.3, cells: 8, gnawers: 2 },
    { z: 440, do: 'swarm', n: 16 },
    { z: 520, do: 'energy', n: 8, x: -4, y: -3, dx: 1, dy: 0.7 },
    { z: 560, do: 'cluster', angle: 2.9, cells: 8, gnawers: 2 },
    { z: 630, do: 'wave', type: 'spitter', at: [[-7, 3], [7, 3], [0, -5]] }, // prettier-ignore
    { z: 740, do: 'repair', x: -3, y: 0 },
    { z: 745, do: 'repair', x: 3, y: 0 },
    { z: 780, do: 'snake', n: 14, turn: 1 },
    { z: 930, do: 'unlock', weapon: 3 },
    { z: 960, do: 'cluster', angle: 0.1, cells: 10, gnawers: 3 },
    { z: 965, do: 'cluster', angle: 3.1, cells: 10, gnawers: 3 },
    { z: 970, do: 'hint', text: 'Two groups of cells. One pilot each' },
    { z: 1080, do: 'wave', type: 'dark', at: [[-9, 2], [9, 2]] }, // prettier-ignore
    { z: 1190, do: 'swarm', n: 22 },
    { z: 1260, do: 'energy', n: 10, x: 8, y: 4, dx: -1.8, dy: -0.8 },
    { z: 1320, do: 'twins', at: [[-10, 4], [0, -6], [10, 4]] }, // prettier-ignore
    { z: 1430, do: 'cluster', angle: 1.2, cells: 10, gnawers: 3 },
    { z: 1440, do: 'cluster', angle: 4.4, cells: 10, gnawers: 3 },
    { z: 1520, do: 'wave', type: 'lunger', at: [[-10, 0], [-4, 6], [4, 6], [10, 0]] }, // prettier-ignore
    { z: 1610, do: 'repair', x: -4, y: 1 },
    { z: 1615, do: 'repair', x: 4, y: 1 },
    { z: 1790, do: 'clot', at: [[-7, 0], [7, 3]] }, // prettier-ignore
    { z: 1850, do: 'wave', type: 'blinker', at: [[-7, 2], [7, 2]] }, // prettier-ignore
    { z: 1930, do: 'energy', n: 9, x: -4, y: 3, dx: 0.9, dy: -0.8 },
    { z: 2010, do: 'clot', at: [[0, 5], [0, -5]] }, // prettier-ignore
    { z: 2080, do: 'swarm', n: 20 },
    { z: 2170, do: 'wave', type: 'crust', at: [[-7, 2], [7, 2]] }, // prettier-ignore
    { z: 2290, do: 'repair', x: -3, y: 2 },
    { z: 2300, do: 'repair', x: 3, y: 2 },
  ]),
};
