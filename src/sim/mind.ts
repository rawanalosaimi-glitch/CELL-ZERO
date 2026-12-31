/**
 * The Adaptive Tumor AI: a contextual bandit (LinUCB) that learns how to be a fair opponent for one player.
 *
 * At every section of a mission it looks at how the player has been flying (the context), picks one tactic (the action), and after
 * the section it learns from how hard that section really was (the reward). It only uses + - * / and square roots, so a run with a
 * learning tumor still replays bit for bit. It is a game opponent. It is not a model of how cancer behaves.
 */
import { clamp } from './math';
import { rand, rng } from './rng';
import { PRIOR } from './mindPrior';
import type { State } from './types';

export const TACTICS = ['calm', 'weave', 'rush', 'shield', 'cover', 'split', 'rest'] as const;
export type Tactic = (typeof TACTICS)[number];
/** What the learner sees. Every value lies between 0 and 1. */
export const FEATURES = ['bias', 'aim', 'thrift', 'care', 'pain', 'tempo', 'motion', 'photon', 'force', 'boss'] as const;
const D = FEATURES.length,
  RIDGE = 1,
  FORGET = 0.97,
  /** How much an uncertain tactic is worth trying. */
  EXPLORE = 0.22;
/** Limits of the force, whatever happens. */
export const FORCE = [0.2, 2] as const;
/** The pressure a section should put on the player. 0 is a walk, 1 is a defeat. */
export const TARGET = 0.35;

/** One linear model per tactic: A is the ridge matrix, row by row, and b the reward-weighted sum of contexts. */
export interface Learner {
  A: number[][];
  b: number[][];
  /** Sections learned from, per tactic. */
  n: number[];
  /** The player's habits, a running mean of the features. */
  x: number[];
  /** Sections this player has flown under the learner's eyes. */
  seen: number;
  /** How hard tactics are played. A plain feedback rule, not learning: up after an easy section, down after a hard one. */
  force: number;
}
export interface Choice {
  section: number;
  tactic: number;
  /** The feature that spoke most for this tactic, and its value. */
  why: number;
  value: number;
  /** Chosen to learn more, not because it looked best. */
  trial: boolean;
  /** Safety rule: the player was in trouble, so the tumor holds back. */
  held: boolean;
  expected: number;
  pressure: number;
  reward: number;
}
/** `learn` is the game. The other two exist only to compare against, in tools/tumor-ai.ts. */
export type Policy = 'learn' | 'calm' | 'random';
export interface Mind extends Learner {
  policy: Policy;
  tactic: Tactic;
  /** The context the tactic was chosen in. */
  ctx: number[];
  /** The most force this mission allows. It grows as the same mission is flown again. */
  strength: number;
  log: Choice[];
  /** Counters at the start of the section. */
  from: { shots: number; hitShots: number; kills: number; hits: number; cells: number; tissue: number; dose: number; time: number };
  photon: number;
  shots: number;
  moved: number;
  /** Seconds times the share of a full wave alive in front of the ship: how busy the player was. */
  busy: number;
  /** Dose the tumor's own groups brought with them. It must not hide what was spent. */
  given: number;
  /** Seconds until the tumor sends its next group. */
  next: number;
}
const copy = (l: Learner): Learner => ({
  A: l.A.map(r => [...r]),
  b: l.b.map(r => [...r]),
  n: [...l.n],
  x: [...l.x],
  seen: l.seen,
  force: l.force,
});
export const newLearner = (): Learner => copy(PRIOR);
export const blankLearner = (): Learner => ({
  A: TACTICS.map(() => Array.from({ length: D * D }, (_, i) => (i % (D + 1) === 0 ? RIDGE : 0))),
  b: TACTICS.map(() => FEATURES.map(() => 0)),
  n: TACTICS.map(() => 0),
  x: [1, 0.6, 0.6, 0.8, 0.3, 0.5, 0.3, 0.6, 0.25, 0],
  seen: 0,
  force: 0.5,
});
/** Accepts only a learner this version could have written. Anything else starts again from the trained prior. */
export function repairLearner(raw: unknown): Learner {
  const o = raw as Learner | null,
    row = (r: unknown, n: number) => Array.isArray(r) && r.length === n && r.every(v => typeof v === 'number' && Math.abs(v) < 1e4),
    rows = (m: unknown, n: number) => Array.isArray(m) && m.length === TACTICS.length && m.every(r => row(r, n));
  if (!o || typeof o !== 'object' || !rows(o.A, D * D) || !rows(o.b, D) || !row(o.n, TACTICS.length) || !row(o.x, D)) return newLearner();
  const l = copy({ ...o, seen: Math.max(0, Math.floor(Number(o.seen) || 0)), force: clamp(Number(o.force) || 0.5, FORCE[0], FORCE[1]) });
  return TACTICS.some((_, a) => !factor(l.A[a])) ? newLearner() : l;
}
/** Kept in the save: the learner alone, rounded to six places so it stays small. */
export function learnerOf(m: Learner): Learner {
  const r = (v: number) => Math.round(v * 1e6) / 1e6;
  return { A: m.A.map(a => a.map(r)), b: m.b.map(a => a.map(r)), n: [...m.n], x: m.x.map(r), seen: m.seen, force: r(m.force) };
}

// ---------- linear algebra ----------
/** Cholesky factor of a symmetric matrix, or null when it is not positive definite. */
function factor(A: number[]): number[] | null {
  const L = A.map(() => 0);
  for (let i = 0; i < D; i++)
    for (let j = 0; j <= i; j++) {
      let v = A[i * D + j];
      for (let k = 0; k < j; k++) v -= L[i * D + k] * L[j * D + k];
      if (i !== j) L[i * D + j] = v / L[j * D + j];
      else if (v > 1e-9) L[i * D + i] = Math.sqrt(v);
      else return null;
    }
  return L;
}
function solve(L: number[], v: readonly number[]): number[] {
  const y = [...v];
  for (let i = 0; i < D; i++) {
    for (let k = 0; k < i; k++) y[i] -= L[i * D + k] * y[k];
    y[i] /= L[i * D + i];
  }
  for (let i = D - 1; i >= 0; i--) {
    for (let k = i + 1; k < D; k++) y[i] -= L[k * D + i] * y[k];
    y[i] /= L[i * D + i];
  }
  return y;
}
const dot = (a: readonly number[], b: readonly number[]) => a.reduce((n, v, i) => n + v * b[i], 0);

/** What the learner believes about one tactic for a player like x. */
export function judge(l: Learner, a: number, x: readonly number[]) {
  const L = factor(l.A[a])!,
    weights = solve(L, l.b[a]);
  return { weights, mean: dot(weights, x), doubt: Math.sqrt(Math.max(0, dot(x, solve(L, x)))) };
}
export function learn(l: Learner, a: number, x: readonly number[], reward: number) {
  const A = l.A[a],
    b = l.b[a];
  for (let i = 0; i < D; i++) {
    for (let j = 0; j < D; j++) A[i * D + j] = A[i * D + j] * FORGET + (i === j ? RIDGE * (1 - FORGET) : 0) + x[i] * x[j];
    b[i] = b[i] * FORGET + reward * x[i];
  }
  l.n[a]++;
}
/** Highest upper confidence bound among the tactics allowed here. */
export function choose(l: Learner, x: readonly number[], allowed: readonly number[], explore = EXPLORE) {
  let best = allowed[0],
    top = -1e9,
    greedy = allowed[0],
    high = -1e9;
  const views = allowed.map(a => ({ a, ...judge(l, a, x) }));
  for (const v of views) {
    if (v.mean + explore * v.doubt > top) {
      top = v.mean + explore * v.doubt;
      best = v.a;
    }
    if (v.mean > high) {
      high = v.mean;
      greedy = v.a;
    }
  }
  const mine = views.find(v => v.a === best)!,
    base = views[0].weights;
  let why = 1;
  for (let i = 1; i < D - 2; i++) if ((mine.weights[i] - base[i]) * x[i] > (mine.weights[why] - base[why]) * x[why]) why = i;
  return { tactic: best, why, expected: mine.mean, trial: best !== greedy };
}

// ---------- in a mission ----------
/** Tactics that change something in the boss hall. Weaving does not: the boss stands still. */
const ALL = [0, 1, 2, 3, 4, 5, 6],
  HALL = [0, 2, 3, 4, 5, 6];
const counters = (s: State) => ({
  shots: s.stats.shots,
  hitShots: s.stats.hitShots,
  kills: s.stats.kills,
  hits: s.stats.hits,
  cells: s.stats.cellsLost,
  tissue: s.tissue,
  dose: s.dose / s.doseMax,
  time: s.time,
});
export function wake(s: State, l: Learner, strength: number, log: Choice[] = [], policy: Policy = 'learn'): Mind {
  return {
    ...copy(l),
    force: Math.min(l.force, strength),
    policy,
    tactic: 'calm',
    ctx: [...l.x],
    strength,
    log: log.map(c => ({ ...c })),
    from: counters(s),
    photon: 0,
    shots: 0,
    moved: 0,
    next: 6,
    busy: 0,
    given: 0,
  };
}
/** The safety rule. It does not wait for the next section. */
const inTrouble = (s: State) => s.ship.hull < s.mods.hull * 0.35 || s.tissue < 45 || s.dose < s.doseMax * 0.25;
export function watch(s: State, m: Mind, dt: number) {
  if (m.tactic !== 'rest' && m.tactic !== 'calm' && inTrouble(s)) m.tactic = 'rest';
  let n = 0;
  for (const f of s.foes) if (f.hp > 0 && f.type !== 'clot' && f.type !== 'echo' && f.z - s.ship.z < 60 && f.z > s.ship.z) n++;
  m.busy += Math.min(1, n / 7) * dt;
  m.moved += Math.sqrt(s.ship.vx * s.ship.vx + s.ship.vy * s.ship.vy) * dt;
}
/** True when it is time for the tumor to send a group of its own. The stronger the force, the sooner the next one. */
export function due(m: Mind, dt: number): boolean {
  if (m.tactic === 'calm' || m.tactic === 'rest') return false;
  m.next -= dt;
  if (m.next > 0) return false;
  m.next = 11 / (0.7 + m.force);
  return true;
}
/** How hard the section just flown was: damage taken, healthy tissue lost, dose spent, and how crowded it was. */
function pressure(s: State, m: Mind): number {
  if (s.outcome === 'lost') return 1;
  const n = counters(s),
    f = m.from,
    time = Math.max(10, n.time - f.time),
    span = time / 45;
  return clamp(
    0.45 * clamp((n.hits - f.hits) / 4 / span) +
      0.2 * clamp((f.tissue - n.tissue + (n.cells - f.cells) * 4) / 30 / span) +
      0.15 * clamp((f.dose - n.dose + m.given) / 0.3 / span) +
      0.35 * clamp(m.busy / time),
  );
}
/** 1 when the pressure was right, less the further it was off. A defeat pays nothing. */
export const rewardOf = (p: number) => (p >= 1 ? 0 : 1 - (p < TARGET ? (TARGET - p) / TARGET : (p - TARGET) / (1 - TARGET)) * 0.9);

/** Closes the section: updates the habits and teaches the tactic that was used. */
export function close(s: State, m: Mind) {
  const n = counters(s),
    f = m.from,
    span = n.time - f.time,
    last = m.log[m.log.length - 1];
  if (span < 8) return; // too short to mean anything
  if (last && last.section === s.section && !last.reward) {
    last.pressure = pressure(s, m);
    last.reward = rewardOf(last.pressure);
    learn(m, last.tactic, m.ctx, last.reward);
  }
  if (last?.reward || s.outcome === 'lost')
    m.force = clamp(m.force + (TARGET - pressure(s, m)) * 0.9, FORCE[0], Math.min(m.strength, FORCE[1]));
  const now = [
    1,
    m.shots ? clamp((n.hitShots - f.hitShots) / Math.max(1, n.shots - f.shots)) : m.x[1],
    clamp(1 - (f.dose - n.dose + m.given) / 0.35),
    clamp(1 - (n.cells - f.cells) / 6),
    clamp((n.hits - f.hits) / 5),
    clamp((n.kills - f.kills) / span / 1.2),
    clamp(m.moved / span / 16),
    m.shots ? m.photon / m.shots : m.x[7],
    0,
    0,
  ];
  m.x = m.x.map((v, i) => (i ? v + (now[i] - v) * (m.seen < 2 ? 0.6 : 0.35) : 1));
  m.seen++;
}

/** Picks the tactic for a section. Called when the section starts, and returns the choice so the game can say what the tumor does. */
export function open(s: State, m: Mind, hall: boolean): Choice {
  const held = inTrouble(s),
    x = [...m.x.slice(0, D - 2), m.force / FORCE[1], hall ? 1 : 0],
    was = m.log.length ? m.log[m.log.length - 1].tactic : 0,
    // The same attack never comes twice in a row: a fair fight should not be a dull one.
    free = (hall ? HALL : ALL).filter(a => a !== was || a === 0 || a === 6),
    die = free[Math.floor(rand(rng(s.rng.s ^ s.section)) * free.length)],
    c = choose(m, x, m.policy === 'calm' || !m.seen ? [0] : held ? [6] : m.policy === 'random' ? [die] : free);
  const choice: Choice = { section: s.section, ...c, value: x[c.why], held, pressure: 0, reward: 0 };
  m.tactic = TACTICS[c.tactic];
  m.ctx = x;
  m.log.push(choice);
  m.from = counters(s);
  m.photon = m.shots = m.moved = m.busy = m.given = 0;
  m.next = 4;
  return choice;
}
/** Strength of a tactic right now, 0 when it is not in use. Every rule the tumor may bend asks here. */
export const bent = (s: State, t: Tactic) => (s.mind && s.mind.tactic === t ? s.mind.force : 0);

/** A tired tumor attacks more slowly. This is how it goes easy on a player in trouble. */
export const pace = (s: State) => (s.mind?.tactic === 'rest' ? 0.6 : 1);
