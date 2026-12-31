/** What a level is made of. Levels are data; the rules in src/sim read them. z is distance flown. */
import { clamp } from '../sim/math';

/** How the current moves the ship: a heartbeat, breathing, plain drift, a fast rush, or the boss hall where it stops. */
export type Flow = 'pulse' | 'breath' | 'drift' | 'rush' | 'hall';
export interface Section {
  name: string;
  line: string;
  from: number;
  radius: number;
  speed: number;
  bend: number;
  look: number;
  flow: Flow;
}
export type WaveType = 'drifter' | 'lunger' | 'spitter' | 'splitter' | 'dark' | 'crust' | 'blinker';
export type Ev =
  | { z: number; do: 'wave'; type: WaveType; at: [number, number][]; ahead?: number }
  | { z: number; do: 'line'; n: number; x: number; y: number; ahead?: number } // a column flying one behind another
  | { z: number; do: 'snake'; n: number; turn: 1 | -1 }
  | { z: number; do: 'swarm'; n: number }
  | { z: number; do: 'seeds'; at: [number, number][] } // run for the bloodstream if left alone
  | { z: number; do: 'twins'; at: [number, number][] } // linked: all must go down together
  | { z: number; do: 'cluster'; angle: number; cells: number; gnawers: number }
  | { z: number; do: 'energy'; n: number; x: number; y: number; dx?: number; dy?: number }
  | { z: number; do: 'repair'; x: number; y: number }
  | { z: number; do: 'valve'; r: number; phase: number }
  | { z: number; do: 'clot'; at: [number, number][] }
  | { z: number; do: 'wall'; at: [number, number][] } // clots that grow back unless all are broken together
  | { z: number; do: 'bar'; kind: 'hair' | 'bolt'; ang: number; off: number; spin?: number; period?: number }
  | { z: number; do: 'unlock'; weapon: number }
  | { z: number; do: 'hint'; text: string };

/** Mission objective that can be failed. v counts up to max, then the mission is lost. */
export type GoalKind = 'escape' | 'clusters' | 'seizure' | 'clots' | 'none';
export interface Level {
  id: string;
  sections: readonly Section[];
  bossStop: number;
  bossAhead: number;
  events: readonly Ev[];
  boss: 'krust' | 'tide' | 'static' | 'gemini' | 'anchor' | 'rampart';
  phases: number;
  goal: { kind: GoalKind; max: number };
  /** Weapons available at the start of each section, so a checkpoint gives back what was earned. */
  arms: readonly number[];
  dose: number;
  harm: number;
  /** How much denser than soft tissue the way is. Beams weaken or stop sooner by the same factor. */
  density?: number;
  starScore: number;
  /** Training only: the flight is over at this distance, without a boss. */
  end?: number;
  /** Duel only: ticks until time is up. */
  limit?: number;
  /** Duel only: how much healthy-cell health may be destroyed in all, before the mission fails. Healing does not undo it. */
  spare?: number;
}

export const sectionAt = (L: Level, z: number) => {
  let i = 0;
  while (i < L.sections.length - 1 && z >= L.sections[i + 1].from) i++;
  return i;
};
/** Vessel radius, blended over 90 units at each doorway. */
export function radiusAt(L: Level, z: number): number {
  const i = sectionAt(L, z),
    s = L.sections[i];
  if (i === 0) return s.radius;
  const k = clamp((z - s.from) / 90),
    before = L.sections[i - 1].radius;
  return before + (s.radius - before) * k * k * (3 - 2 * k);
}
export const byDistance = (events: Ev[]) => events.sort((a, b) => a.z - b.z);
