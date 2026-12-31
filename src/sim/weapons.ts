/**
 * FICTIONAL GAMEPLAY PARAMETERS. The shape of each beam comes from beamModel.ts; the numbers here
 * exist only to make the game fun, and none of them describes a real treatment.
 */
import { OER, type BeamType } from './beamModel';
export interface Weapon {
  name: string;
  particle: string;
  beam: BeamType;
  damage: number;
  cooldown: number;
  width: number;
  blast: number;
  range: number;
  charge: number;
  coreBreaker: number;
  dose: number;
  line: string;
}
export const WEAPONS: readonly Weapon[] = [
  {
    name: 'HELIOS',
    particle: 'photon',
    beam: 'photon',
    damage: 24,
    cooldown: 6,
    width: 0.55,
    blast: 0,
    range: 95,
    charge: 0,
    coreBreaker: 1,
    dose: 1,
    line: 'Goes through everything. Line them up',
  },
  {
    name: 'ARC',
    particle: 'electron',
    beam: 'electron',
    damage: 30,
    cooldown: 7,
    width: 0,
    blast: 0,
    range: 34,
    charge: 0,
    coreBreaker: 1,
    dose: 1.1,
    line: 'Wide and short. Shreds a swarm',
  },
  {
    name: 'BRAGG',
    particle: 'proton',
    beam: 'proton',
    damage: 60,
    cooldown: 15,
    width: 0.4,
    blast: 4.2,
    range: 95,
    charge: 0,
    coreBreaker: 1,
    dose: 2.4,
    line: 'Passes gently, bursts inside the target',
  },
  {
    name: 'HADRON',
    particle: 'carbon',
    beam: 'carbon',
    damage: 320,
    cooldown: 20,
    width: 0.7,
    blast: 6,
    range: 95,
    charge: 42,
    coreBreaker: 1.6,
    dose: 8,
    line: 'Charge it. Breaks dark cores',
  },
];
/**
 * What a better emitter does, by level. It delivers more per shot (capacity), sprays less to the side (collimation) and
 * wastes less (efficiency). LET, RBE and the oxygen effect belong to the particle and are never upgraded.
 */
export const GEAR = {
  power: [1, 1.12, 1.26, 1.42, 1.6],
  harm: [1, 0.92, 0.84, 0.76, 0.68],
  cost: [1, 0.95, 0.9, 0.85, 0.8],
} as const;
export const gear = (kind: keyof typeof GEAR, level: number) => GEAR[kind][level - 1];
/** World units to model depth: keeps the photon useful across a long vessel. */
export const DEPTH_SCALE = 0.45;
/** Damage kept against oxygen-starved (dark) tumor. Overcharge, a fictional ship ability, removes the penalty. */
export const darkFactor = (w: Weapon) => Math.min(1, w.coreBreaker / OER[w.beam]);
/** Fictional: healthy cells shrug off part of a dose so that light grazes are forgiven. */
export const HEALTHY_FACTOR = 0.6;
export const CELL_HP = 60;
/** Fictional budget units, not Gy. A shot that hits nothing costs this many times more. */
export const MISS_COST = 2;
