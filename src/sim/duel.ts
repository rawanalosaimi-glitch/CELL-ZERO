/**
 * Radiation Duel: how two runs of the same arena are scored and compared. The server, the browser and the tests all use this file.
 * Weights: tumor 35, healthy tissue 35, dose 15, accuracy 10, time 5. Everything except the tumor part counts only in proportion
 * to the tumor destroyed. Without that, a pilot who never fires would collect 60 of the 100 points.
 */
import { ARENA, levelAt } from '../content/campaign';
import type { Level } from '../content/level';
import { HP } from './core';
import { clamp } from './math';
import { createRun } from './step';
import { STANDARD, type State, type Why } from './types';

export const WEIGHTS = { tumor: 35, tissue: 35, dose: 15, accuracy: 10, time: 5 } as const;
export type Part = keyof typeof WEIGHTS;
export const PARTS = Object.keys(WEIGHTS) as Part[];
/** Share of the tumor that is the boss. */
const BOSS = 0.4,
  /** Finishing this fast, in ticks, earns all the time points. */
  PAR = 100 * 60;

/** Health of every tumor a level sends before its boss. */
export function massOf(L: Level): number {
  return L.events.reduce((n, e) => {
    switch (e.do) {
      case 'wave':
        return n + e.at.length * HP[e.type];
      case 'seeds':
        return n + e.at.length * HP.seed;
      case 'twins':
        return n + e.at.length * HP.twin;
      case 'line':
        return n + e.n * 40;
      case 'snake':
        return n + e.n * 34;
      case 'swarm':
        return n + e.n * HP.mini;
      case 'cluster':
        return n + e.gnawers * HP.gnawer;
      default:
        return n;
    }
  }, 0);
}
const mass = massOf(levelAt(ARENA));
/** Same seed, same ship, same budget. Upgrades have no way in. Odd seeds mirror the arena. */
export const duelRun = (seed: number): State => createRun({ level: ARENA, seed, mods: { ...STANDARD, mirror: seed % 2 === 1 } });

export interface Tally {
  /** 0 to 1 for each part, before weights. */
  raw: Record<Part, number>;
  /** Points for each part. 10,000 in all is perfect. */
  points: Record<Part, number>;
  total: number;
  won: boolean;
  why: Why;
  ticks: number;
}
export function tally(s: State): Tally {
  const L = levelAt(s.level),
    b = s.boss,
    won = s.outcome === 'won' || !!b?.dying,
    fight = won ? 1 : b ? (b.phase - 1 + clamp(1 - b.hp / b.max)) / L.phases : 0,
    raw: Record<Part, number> = {
      tumor: clamp((1 - BOSS) * (s.stats.mass / mass) + BOSS * fight),
      tissue: clamp(s.tissue / 100),
      dose: clamp(s.dose / s.doseMax),
      accuracy: s.stats.shots ? s.stats.hitShots / s.stats.shots : 0,
      time: won ? clamp((L.limit! - s.tick) / (L.limit! - PAR)) : 0,
    },
    points = {} as Record<Part, number>;
  for (const k of PARTS) points[k] = Math.round(100 * WEIGHTS[k] * raw[k] * (k === 'tumor' ? 1 : raw.tumor));
  return { raw, points, total: PARTS.reduce((n, k) => n + points[k], 0), won, why: s.why, ticks: s.tick };
}
/** Ship lost, dose spent or too much healthy tissue destroyed. Running out of time is not a failure. */
export const failed = (s: State) => s.outcome === 'lost' && s.why !== 'time';

export interface Flight {
  state: State;
  /** Gave up, or was away too long. */
  quit: boolean;
}
/**
 * 0 or 1 is the winner, -1 a draw, null not decided yet. Whoever fails first loses, measured in match time, so a slow
 * connection cannot change who that was. If nobody fails, points decide.
 */
export function judge(a: Flight, b: Flight): 0 | 1 | -1 | null {
  const f = [a, b].map(x => x.quit || failed(x.state)),
    t = [a.state.tick, b.state.tick],
    over = [a, b].map(x => x.quit || x.state.outcome !== 'playing');
  const points = () => {
    const d = tally(a.state).total - tally(b.state).total;
    return d > 0 ? 0 : d < 0 ? 1 : -1;
  };
  if (f[0] && f[1]) return t[0] === t[1] ? points() : t[0] > t[1] ? 0 : 1;
  for (const i of [0, 1] as const)
    if (f[i]) {
      const o = i ? 0 : 1; // the other one wins, once it has been seen to survive at least as long
      return [a, b][i].quit || over[o] || t[o] >= t[i] ? o : null;
    }
  return over[0] && over[1] ? points() : null;
}
