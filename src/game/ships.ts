/** The ship classes. Each trades one strength for another, so none is simply better. */
import type { Mods } from '../sim/types';

export interface ShipClass {
  name: string;
  role: string;
  text: string;
  cost: number;
  /** For the bars in the Lab: speed, armor, precision, support. */
  bars: readonly [number, number, number, number];
  apply: (m: Mods) => void;
}
export const SHIPS: readonly ShipClass[] = [
  { name: 'AEGIS', role: 'Balanced', text: 'Good at everything. Yours from the start.', cost: 0, bars: [3, 3, 3, 3], apply: () => {} },
  {
    name: 'SCOUT',
    role: 'Speed',
    text: 'Moves 20% faster and bursts more often. 15 less hull.',
    cost: 2500,
    bars: [5, 2, 3, 2],
    apply: m => {
      m.agile = 1.2;
      m.burst = 45;
      m.hull -= 15;
    },
  },
  {
    name: 'TITAN',
    role: 'Armor',
    text: '50 more hull. Moves 10% slower.',
    cost: 2500,
    bars: [2, 5, 3, 3],
    apply: m => {
      m.hull += 50;
      m.agile = 0.9;
    },
  },
  {
    name: 'PHANTOM',
    role: 'Precision',
    text: 'Critical hits are easier, and Dose Vision lasts 30% longer. 10 less hull.',
    cost: 3000,
    bars: [3, 2, 5, 2],
    apply: m => {
      m.sharp = 0.54;
      m.scan = 1.3;
      m.hull -= 10;
    },
  },
  {
    name: 'GUARDIAN',
    role: 'Support',
    text: 'Saving cells repairs twice as much, and fallen teammates come back twice as fast.',
    cost: 3000,
    bars: [3, 4, 2, 5],
    apply: m => {
      m.mend = 24;
      m.agile = 0.95;
    },
  },
];
