/**
 * Squad Campaign: two to four pilots in one world. The same rules as a solo mission, except that the controls, the flight
 * and the guns run once for each pilot, and a ship that is shot down waits for a teammate instead of ending the mission.
 * Pure and repeatable like everything here: the server flies the same inputs again to work out the score.
 */
import { square } from './core';
import { controls, creatures, createRun, current, finalScore, fly, guns, world } from './step';
import { STANDARD, type Hands, type Input, type Mate, type Mods, type State } from './types';

export const SQUAD = 103,
  /** Distance and seconds needed to bring a fallen teammate back. Repair skill makes it quicker. */
  RESCUE = { near: 4.5, seconds: 2.6, hull: 0.5 },
  /** Tumor health and dose budget for one to four pilots. */
  TOUGH = [1, 1.5, 2.05, 2.6];

const HANDS = [
  'mods',
  'ship',
  'ax',
  'ay',
  'weapon',
  'cd',
  'charge',
  'focus',
  'focusing',
  'stick',
  'vision',
  'visionCd',
  'depth',
  'lock',
  'lockCrit',
] as const satisfies readonly (keyof Hands)[];
const copy = <K extends keyof Hands>(from: Hands, to: Hands, k: K) => {
  to[k] = from[k];
};
/** Gives the rules the hands of pilot `n`. The page also uses it to look through one pilot's eyes. */
export function take(s: State, n: number) {
  s.hand = n;
  for (const k of HANDS) copy(s.crew![n], s, k);
}
const put = (s: State) => {
  for (const k of HANDS) copy(s, s.crew![s.hand], k);
};
/** Does something as one pilot, and marks what happened as theirs. */
function as(s: State, n: number, act: () => void) {
  const from = s.events.length;
  take(s, n);
  act();
  put(s);
  for (let e = from; e < s.events.length; e++) s.events[e].by ??= n;
}

export function createSquad(seed: number, mods: readonly Mods[], level = SQUAD): State {
  const n = mods.length,
    tough = TOUGH[n - 1],
    s = createRun({ level, seed, mods: { ...STANDARD, tough, dose: tough } });
  s.crew = mods.map((m, i): Mate => ({
    mods: m,
    ship: { ...s.ship, x: (i - (n - 1) / 2) * 3.4, px: (i - (n - 1) / 2) * 3.4, hull: m.hull },
    ax: 0,
    ay: 0,
    weapon: m.first < s.unlocked ? m.first : 0,
    cd: 0,
    charge: 0,
    focus: 1,
    focusing: false,
    stick: false,
    vision: 0,
    visionCd: 0,
    depth: 0,
    lock: -1,
    lockCrit: false,
    shots: 0,
    hitShots: 0,
    kills: 0,
    damage: 0,
    cellsLost: 0,
    hits: 0,
    rescues: 0,
    crossfires: 0,
  }));
  take(s, 0);
  return s;
}

const flying = (s: State) => s.crew!.flatMap((m, i) => (m.ship.down ? [] : i));
/** One tick for everyone. `inputs[n]` belongs to pilot n. */
export function stepSquad(s: State, inputs: readonly Input[]): void {
  s.events = [];
  if (s.outcome !== 'playing') return;
  s.tick++;
  const crew = s.crew!,
    dt = 1 / 60;
  crew.forEach((m, n) => !m.ship.down && as(s, n, () => controls(s, inputs[n])));
  // The current carries everyone at the same speed, so all ships are always side by side.
  const lead = flying(s)[0];
  take(s, lead);
  const dash = s.ship.dash;
  s.ship.dash = 0; // one pilot's dash must not push the whole squad
  const hall = current(s, dt);
  s.ship.dash = dash;
  put(s);
  const { z, pz } = crew[lead].ship;
  crew.forEach((m, n) => {
    m.ship.z = z;
    m.ship.pz = pz;
    if (!m.ship.down) return as(s, n, () => fly(s, inputs[n], 1, dt));
    drift(s, m, dt);
  });
  // The tumor turns to a different pilot every two seconds.
  const up = flying(s);
  take(s, up[Math.floor(s.tick / 120) % up.length]);
  creatures(s, 1, dt, hall);
  put(s);
  for (const n of up)
    if (!crew[n].ship.down && s.outcome === 'playing')
      as(s, n, () => {
        const { shots, hitShots } = s.stats;
        guns(s, inputs[n], 1);
        crew[n].shots += s.stats.shots - shots;
        crew[n].hitShots += s.stats.hitShots - hitShots;
      });
  take(s, flying(s)[0] ?? 0);
  world(s, 1, dt, hall);
  put(s);
  rescue(s, dt);
}
/** A fallen ship floats back to the middle, where the others can reach it. */
function drift(s: State, m: Mate, dt: number) {
  const p = m.ship;
  p.px = p.x;
  p.py = p.y;
  p.vx = -p.x * 0.35;
  p.vy = -p.y * 0.35;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.dash = 0;
  m.charge = 0;
  m.lock = -1;
  m.vision = 0;
  m.focusing = false;
  s.focusing = false;
}
function rescue(s: State, dt: number) {
  if (s.outcome !== 'playing') return;
  const crew = s.crew!;
  crew.forEach((m, who) => {
    if (!m.ship.down) return;
    const by = crew.findIndex(o => !o.ship.down && square(o.ship.x - m.ship.x) + square(o.ship.y - m.ship.y) < square(RESCUE.near));
    if (by < 0) {
      m.ship.down = Math.max(0.001, m.ship.down - dt * 0.15);
      return;
    }
    m.ship.down += (dt / RESCUE.seconds) * (crew[by].mods.mend / STANDARD.mend);
    if (m.ship.down < 1) return;
    m.ship.down = 0;
    m.ship.hull = m.mods.hull * RESCUE.hull;
    m.ship.inv = 120;
    crew[by].rescues++;
    s.events.push({ t: 'revive', who, by });
  });
}

export interface SquadScore {
  won: boolean;
  why: State['why'];
  total: number;
  stars: number;
  kept: number;
  seconds: number;
  crew: {
    shots: number;
    hits: number;
    kills: number;
    damage: number;
    cellsLost: number;
    taken: number;
    rescues: number;
    crossfires: number;
  }[];
}
/** Crossfires per pilot for the third star. */
export const CROSSFIRE_STAR = 100;
/** The team's score is the solo score of the shared mission, plus what only a team can do. */
export function squadScore(s: State): SquadScore {
  const f = finalScore(s),
    crew = s.crew!,
    sum = (k: 'rescues' | 'crossfires') => crew.reduce((n, m) => n + m[k], 0),
    won = s.outcome === 'won',
    each = sum('crossfires') / crew.length,
    alive = crew.filter(m => !m.ship.down).length / crew.length,
    total = f.total + (won ? sum('rescues') * 3000 + Math.round(Math.min(300, each) * 60) + Math.round(alive * 10000) : 0);
  return {
    won,
    why: s.why,
    total,
    stars: won ? 1 + Number(f.kept >= 0.95) + Number(alive === 1 && each >= CROSSFIRE_STAR) : 0,
    kept: f.kept,
    seconds: f.seconds,
    crew: crew.map(m => ({
      shots: m.shots,
      hits: m.hitShots,
      kills: m.kills,
      damage: Math.round(m.damage),
      cellsLost: m.cellsLost,
      taken: m.hits,
      rescues: m.rescues,
      crossfires: m.crossfires,
    })),
  };
}
