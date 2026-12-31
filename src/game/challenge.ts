/** Fair, repeatable setups for ranked play. The browser and the score server both use this file, so they always agree. */
import { CAMPAIGN, LEVELS } from '../content/campaign';
import { rand, rng } from '../sim/rng';
import { createRun, finalScore, step } from '../sim/step';
import { STANDARD, type Input, type Mods, type State } from '../sim/types';

export type Mode = 'campaign' | 'ranked' | 'daily';
export interface Mission {
  mode: Mode;
  level: number;
  seed: number;
  mods: Mods;
  day: number;
  twist: string;
  /** Changed by the Adaptive Tumor AI. Campaign replays only. */
  evolved?: number;
}
export const RANKED_SEED = 2027,
  MAX_TICKS = 60 * 60 * 12;

/** Whole days since 1970, UTC: the same challenge for everyone on Earth. */
export const dayOf = (ms: number) => Math.floor(ms / 86_400_000);
/** Weeks start on Monday. */
export const weekOf = (day: number) => Math.floor((day + 3) / 7);

const TWISTS: readonly { text: string; mods: Partial<Mods> }[] = [
  { text: 'Fast current: everything comes at you 15% quicker', mods: { haste: 1.15 } },
  { text: 'Glass hull: half the usual hull', mods: { hull: 50 } },
  { text: 'Thin budget: 40% less dose to spend', mods: { dose: 0.6 } },
  { text: 'Short breath: Focus drains twice as fast', mods: { focus: 0.5 } },
];
/** Ranked runs use a fixed seed and the standard ship. Upgrades never apply. */
export const ranked = (level: number): Mission => ({ mode: 'ranked', level, seed: RANKED_SEED, mods: STANDARD, day: 0, twist: '' });
export function daily(day: number): Mission {
  const r = rng(day * 2654435 + 17),
    level = Math.floor(rand(r) * LEVELS.length),
    t = TWISTS[Math.floor(rand(r) * TWISTS.length)];
  return { mode: 'daily', level, seed: 10_000 + day, mods: { ...STANDARD, ...t.mods, mirror: rand(r) < 0.5 }, day, twist: t.text };
}
export const start = (m: Mission): State => createRun({ level: m.level, seed: m.seed, mods: m.mods });

export interface Verdict {
  ok: boolean;
  reason: string;
  score: number;
  stars: number;
  seconds: number;
}
/** Plays the recorded inputs through the real rules. The score comes from here, never from what a client claims. */
export function verify(m: Mission, inputs: readonly Input[]): Verdict {
  const no = (reason: string): Verdict => ({ ok: false, reason, score: 0, stars: 0, seconds: 0 });
  if (!CAMPAIGN[m.level]?.level) return no('unknown level');
  if (inputs.length > MAX_TICKS) return no('run too long');
  const s = start(m);
  for (const i of inputs) {
    if (s.outcome !== 'playing') return no('inputs after the end');
    step(s, i);
  }
  if (s.outcome !== 'won') return no('mission not completed');
  const f = finalScore(s);
  return { ok: true, reason: '', score: f.total, stars: f.stars, seconds: f.seconds };
}
