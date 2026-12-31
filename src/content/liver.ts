/** LEVEL 4, "Deep Core". Clots block the golden river, and most of what lives here is dark. */
import { byDistance, type Level } from './level';

export const LIVER: Level = {
  id: 'liver',
  boss: 'anchor',
  phases: 3,
  bossStop: 3980,
  bossAhead: 56,
  goal: { kind: 'clots', max: 7 },
  arms: [4, 4, 4, 4],
  dose: 2300,
  harm: 1.15,
  starScore: 650000,
  sections: [
    { name: 'Golden River', line: 'Keep the river open', from: 0, radius: 15, speed: 26, bend: 0.9, look: 18, flow: 'pulse' },
    {
      name: 'The Lobules',
      line: 'Six-sided halls. Dark cores ahead',
      from: 1350,
      radius: 24,
      speed: 25,
      bend: 0.5,
      look: 19,
      flow: 'drift',
    },
    { name: 'The Sinusoid', line: 'Narrow, and full of clots', from: 2650, radius: 13.5, speed: 38, bend: 1.15, look: 20, flow: 'rush' },
    { name: 'The Deep', line: 'It hangs in the dark', from: 3840, radius: 44, speed: 26, bend: 0, look: 21, flow: 'hall' },
  ],
  events: byDistance([
    { z: 40, do: 'hint', text: 'Clots stop the river. Break them before you pass' },
    { z: 110, do: 'clot', at: [[0, 3]] },
    { z: 190, do: 'line', n: 6, x: 3, y: 1 },
    {
      z: 280,
      do: 'clot',
      at: [
        [-6, 0],
        [6, 2],
      ],
    },
    { z: 330, do: 'energy', n: 8, x: 4, y: -3, dx: -1, dy: 0.7 },
    { z: 410, do: 'wave', type: 'dark', at: [[0, 2]] },
    { z: 420, do: 'hint', text: 'Dark cores shrug off most beams. HADRON does not care' },
    { z: 530, do: 'swarm', n: 16 },
    { z: 610, do: 'cluster', angle: 0.4, cells: 9, gnawers: 2 },
    {
      z: 700,
      do: 'clot',
      at: [
        [-5, 4],
        [5, -3],
      ],
    },
    {
      z: 770,
      do: 'wave',
      type: 'splitter',
      at: [
        [-6, 1],
        [6, 1],
      ],
    },
    { z: 860, do: 'energy', n: 9, x: -4, y: 3, dx: 1, dy: -0.7 },
    { z: 930, do: 'snake', n: 13, turn: -1 },
    {
      z: 1040,
      do: 'clot',
      at: [
        [0, 5],
        [-6, -3],
        [6, -3],
      ],
    },
    {
      z: 1130,
      do: 'wave',
      type: 'dark',
      at: [
        [-6, 2],
        [6, 2],
      ],
    },
    { z: 1240, do: 'repair', x: 2, y: 2 },
    { z: 1430, do: 'cluster', angle: 2.8, cells: 10, gnawers: 3 },
    {
      z: 1470,
      do: 'wave',
      type: 'dark',
      at: [
        [-8, 3],
        [0, -5],
        [8, 3],
      ],
    },
    { z: 1570, do: 'energy', n: 10, x: -9, y: -3, dx: 1.8, dy: 0.6 },
    { z: 1650, do: 'swarm', n: 20 },
    {
      z: 1740,
      do: 'clot',
      at: [
        [-9, 0],
        [9, 0],
        [0, 7],
      ],
    },
    {
      z: 1830,
      do: 'wave',
      type: 'spitter',
      at: [
        [-9, 4],
        [9, 4],
        [0, -6],
      ],
    },
    { z: 1930, do: 'cluster', angle: 5, cells: 10, gnawers: 3 },
    {
      z: 1990,
      do: 'wave',
      type: 'lunger',
      at: [
        [-8, 0],
        [8, 0],
        [0, 6],
      ],
    },
    { z: 2080, do: 'repair', x: -4, y: 0 },
    { z: 2120, do: 'energy', n: 10, x: 8, y: 5, dx: -1.8, dy: -0.8 },
    {
      z: 2200,
      do: 'wave',
      type: 'dark',
      at: [
        [-10, -2],
        [-4, 5],
        [4, 5],
        [10, -2],
      ],
    },
    { z: 2320, do: 'snake', n: 16, turn: 1 },
    {
      z: 2420,
      do: 'clot',
      at: [
        [-7, 5],
        [7, 5],
      ],
    },
    { z: 2500, do: 'line', n: 9, x: 0, y: 0 },
    { z: 2590, do: 'repair', x: 0, y: 3 },
    {
      z: 2760,
      do: 'clot',
      at: [
        [-5, 0],
        [5, 4],
      ],
    },
    { z: 2850, do: 'energy', n: 10, x: 3, y: -4, dx: -0.7, dy: 0.8 },
    { z: 2920, do: 'swarm', n: 14 },
    {
      z: 3010,
      do: 'clot',
      at: [
        [0, 5],
        [0, -5],
      ],
    },
    {
      z: 3100,
      do: 'wave',
      type: 'lunger',
      at: [
        [-5, 3],
        [5, 3],
        [0, -4],
      ],
    },
    { z: 3200, do: 'line', n: 8, x: -2, y: 2 },
    {
      z: 3290,
      do: 'clot',
      at: [
        [-6, 2],
        [6, -2],
      ],
    },
    { z: 3390, do: 'energy', n: 10, x: -4, y: 3, dx: 0.8, dy: -0.8 },
    { z: 3450, do: 'snake', n: 14, turn: 1 },
    {
      z: 3550,
      do: 'clot',
      at: [
        [0, 0],
        [6, 5],
        [-6, 5],
      ],
    },
    { z: 3660, do: 'repair', x: 0, y: 0 },
    { z: 3700, do: 'repair', x: 2, y: 2 },
  ]),
};
