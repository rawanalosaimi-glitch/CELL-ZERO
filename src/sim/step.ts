/** The whole game rule set. Pure and repeatable: same start + same inputs = same run, bit for bit. */
import { sliding, trace } from './beam';
import { levelAt } from '../content/campaign';
import { radiusAt, sectionAt } from '../content/level';
import { startBoss, stepBoss } from './boss';
import {
  addGoal,
  CHAIN_TIME,
  dropChain,
  everyone,
  hitShip,
  hurtCell,
  hurtFoe,
  levelOf,
  lose,
  orb,
  pays,
  popOrb,
  reinforce,
  spawn,
  square,
} from './core';
import { clamp, dcos, dsin } from './math';
import { bent, close, due, open, pace, wake, watch } from './mind';
import { range, rng } from './rng';
import { seen, targetable } from './view';
import { CELL_HP, gear, MISS_COST, WEAPONS } from './weapons';
import { STANDARD, type Foe, type Hands, type Input, type Mods, type State, type Stats } from './types';

export { bendAt, BEND, CAM_BACK, CAM_FOLLOW, CAM_UP, camera, seen, targetable } from './view';

/** Dose Vision, in ticks: how long it lasts and how long it recharges. Time runs a little slower while it is on. */
export const VISION = { on: 360, rest: 720, pace: 0.75 };

const FRESH: Stats = {
  shots: 0,
  hitShots: 0,
  foesTotal: 0,
  foesKilled: 0,
  mass: 0,
  clustersTotal: 0,
  kills: 0,
  crits: 0,
  bestMult: 1,
  bestChain: 0,
  cellsLost: 0,
  cellsTotal: 0,
  rescued: 0,
  hits: 0,
  surges: 0,
  visions: 0,
  retries: 0,
};
/** A run is fully described by these options plus the recorded inputs. */
export interface RunOptions {
  level: number;
  seed?: number;
  from?: number;
  mods?: Mods;
  carry?: State;
}
export function createRun({ level, seed = 1, from = 0, mods = STANDARD, carry }: RunOptions): State {
  const L = levelAt(level),
    sec = L.sections[from],
    z = sec.from + (from ? 30 : 0),
    doseMax = Math.round(L.dose * mods.dose);
  // A retry goes back to what was true at the checkpoint, so replaying a section can never pay twice.
  const kept = carry ? (carry.mark ?? { score: 0, tissue: 100, goal: 0, stats: FRESH }) : null;
  const s: State = {
    level,
    mods,
    crew: null,
    hand: 0,
    tough: mods.tough,
    mind: null,
    dose: doseMax,
    doseMax,
    goal: kept ? Math.min(kept.goal, Math.floor(L.goal.max / 2)) : 0,
    mark: null,
    bars: [],
    why: '',
    tick: 0,
    time: 0,
    rng: rng(seed * 7919 + from),
    nextId: 1,
    section: from,
    cursor: 0,
    speed: sec.speed,
    bend: sec.bend,
    ship: { x: 0, y: 0, z, px: 0, py: 0, pz: z, vx: 0, vy: 0, hull: mods.hull, inv: 90, dash: 0, dashCd: 0, dx: 0, dy: 0, down: 0 },
    ax: 0,
    ay: 0,
    weapon: mods.first < L.arms[from] ? mods.first : 0,
    unlocked: L.arms[from],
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
    energy: 0,
    surge: 0,
    chain: 0,
    chainT: 0,
    mult: 1,
    score: kept?.score ?? 0,
    tissue: Math.max(60, kept?.tissue ?? 100),
    foes: [],
    cells: [],
    orbs: [],
    pickups: [],
    valves: [],
    bands: [],
    clusters: [],
    boss: null,
    stats: { ...(kept?.stats ?? FRESH), retries: carry ? carry.stats.retries + 1 : 0 },
    events: [],
    outcome: 'playing',
  };
  if (kept) s.mark = { ...kept, stats: { ...kept.stats } };
  while (s.cursor < L.events.length && L.events[s.cursor].z < z - 60) s.cursor++;
  if (mods.mind) s.mind = wake(s, carry?.mind ?? mods.mind.learner, mods.mind.strength, carry?.mind?.log, mods.mind.policy);
  return s;
}

function aim(s: State, assist: boolean) {
  let best = 1e9;
  s.lock = -1;
  s.lockCrit = false;
  const reach = WEAPONS[s.weapon].range + 6;
  for (const f of s.foes) {
    if (!targetable(s, f) || f.z - s.ship.z > reach) continue;
    const [tx, ty, d] = seen(s, f.x, f.y, f.z),
      a = f.r / d,
      m = Math.sqrt(square(tx - s.ax) + square(ty - s.ay));
    if (m > a * 1.15 + (assist ? 0.075 : 0)) continue;
    const k = m - a + (f.type === 'clot' ? 0.05 : 0) + d * 0.0004;
    if (k < best) {
      best = k;
      s.lock = f.id;
      s.lockCrit = m < a * s.mods.sharp;
    }
  }
}
export function fire(s: State) {
  const w = WEAPONS[s.weapon],
    shot = trace(s),
    [ax, ay, az] = shot.from,
    [dx, dy, dz] = shot.dir,
    end = shot.end;
  s.stats.shots++;
  if (s.mind) {
    s.mind.shots++;
    if (s.weapon === 0) s.mind.photon++;
  }
  s.cd = w.cooldown;
  const before = s.events.length;
  s.events.push({
    t: 'shot',
    weapon: s.weapon,
    ax,
    ay,
    az,
    bx: ax + dx * end,
    by: ay + dy * end,
    bz: az + dz * end,
    hit: w.beam === 'electron' ? shot.tumor.length > 0 : shot.locked,
    arcs: w.beam === 'electron' ? [...shot.tumor.map(h => h.foe), ...shot.orbs].map(o => [o.x, o.y, o.z]) : undefined,
  });
  for (const h of shot.tumor) hurtFoe(s, h.foe, h.raw, s.weapon, h.crit);
  for (const h of shot.healthy) hurtCell(s, h.cell, h.loss);
  for (const o of shot.orbs) popOrb(s, o);
  spend(s, w.dose * gear('cost', s.mods.arms[s.weapon]), before);
}
/** Every shot spends dose. One that hits nothing went into the patient, so it costs more. */
function spend(s: State, cost: number, before: number) {
  const hit = s.events.slice(before).some(e => e.t === 'hit'),
    was = s.dose / s.doseMax;
  if (hit) s.stats.hitShots++;
  s.dose = Math.max(0, s.dose - cost * (hit ? 1 : MISS_COST));
  const now = s.dose / s.doseMax;
  for (const mark of [0.3, 0.1]) if (was > mark && now <= mark) s.events.push({ t: 'dose', left: Math.round(mark * 100) });
}

// ---------- creatures ----------
const near = (s: State, o: { x: number; y: number }, r: number) => square(s.ship.x - o.x) + square(s.ship.y - o.y) < square(r);
function shoot(s: State, f: Foe, base: number, spread = 0) {
  const p = s.ship,
    speed = base * (1 + 0.15 * bent(s, 'rush')),
    d = f.z - p.z,
    t = d / speed;
  orb(s, f.x, f.y, f.z, (p.x - f.x) / t + spread, (p.y - f.y) / t, s.speed - speed);
  s.events.push({ t: 'orb' });
}
function moveFoe(s: State, f: Foe, k: number, dt: number) {
  const p = s.ship;
  f.px = f.x;
  f.py = f.y;
  f.pz = f.z;
  f.t += dt;
  f.flash = Math.max(0, f.flash - 0.09 * k);
  if (f.mode === 'down') {
    f.cd -= k;
    if (f.cd <= 0) {
      f.mode = 'fly';
      f.hp = f.max * 0.6;
      f.cd = 90;
      s.events.push({ t: 'relink' });
    }
    if (f.fixed) return;
  }
  if (f.type === 'node' || f.type === 'core') return;
  if (f.type === 'echo') {
    f.cd -= k;
    if (f.cd <= 0) f.hp = -1;
    return;
  }
  if (f.type === 'seed' && f.mode === 'flee') {
    f.az += (6 + (f.t - f.ay) * 5) * dt;
    f.z = p.z + f.az;
    f.x += (0 - f.x) * dt * 0.5;
    if (f.az > 84) {
      f.hp = -1;
      if (levelOf(s).goal.kind === 'escape') {
        addGoal(s, 1);
        s.events.push({ t: 'escape', n: s.goal });
      }
    }
    return;
  }
  if (f.fixed) {
    if (f.type === 'gnawer' && f.z - p.z < 75) {
      f.cd -= k;
      if (f.cd <= 0) {
        f.cd = 75;
        const c = s.cells.find(o => o.cluster === f.cluster && o.hp > 12);
        if (c) {
          c.hp -= 6;
          c.flash = 0.6;
        }
      }
    }
    if (f.type === 'clot' && levelOf(s).goal.kind === 'clots' && !s.boss && f.z <= p.z - 2 && f.z > p.pz - 2) {
      addGoal(s, 1);
      s.events.push({ t: 'blocked', n: s.goal });
    }
    if (f.type === 'clot' && f.z - p.z < 2 && f.z - p.z > -2) everyone(s, () => near(s, f, f.r + 0.6) && hitShip(s, 16));
    return;
  }
  if (f.mode === 'snake') {
    // corkscrews toward the ship and past it
    f.az -= 13 * dt;
    const R = Math.min(9, radiusAt(levelOf(s), f.z) * 0.5),
      a = f.ax * (f.t * 1.5) - f.ay;
    f.x += (dcos(a) * R - f.x) * Math.min(1, 6 * dt);
    f.y += (dsin(a) * R * 0.8 - f.y) * Math.min(1, 6 * dt);
    f.z = p.z + f.az;
    if (f.az < 1.5 && f.az > -1.5) everyone(s, () => square(s.ship.x - f.x) + square(s.ship.y - f.y) < 2.6 && hitShip(s, 8));
    return;
  }
  if (f.mode === 'lunge') {
    f.x += f.ax * dt;
    f.y += f.ay * dt;
    f.z += (s.speed - 46) * dt;
    if (Math.abs(f.z - p.z) < 1.6)
      everyone(s, () => {
        if (f.hp <= 0 || !near(s, f, f.r + 0.9)) return;
        hitShip(s, f.type === 'mini' ? 8 : 14);
        if (f.type === 'mini') f.hp = -1;
      });
    return;
  }
  const wave = bent(s, 'weave'),
    e = Math.min(1, (2.4 + 1.5 * wave) * dt),
    wide = 1 + 0.8 * wave,
    wob = f.seed * 9;
  const gx = f.ax + dsin(f.t * 1.1 + wob) * 1.6 * wide,
    gy = f.ay + dsin(f.t * 1.5 + wob * 2) * 1.2 * wide;
  f.x += (gx - f.x) * e;
  f.y += (gy - f.y) * e;
  f.z += s.speed * dt + (p.z + f.az - f.z) * Math.min(1, 1.9 * dt);
  if (f.z - p.z > f.az + 12 || f.mode === 'down') return;
  // A warning always lasts as long as usual, however eager the tumor is.
  f.cd -= f.mode === 'warn' ? k : k * (1 + 0.6 * bent(s, 'rush')) * pace(s);
  if (f.mode === 'warn') {
    if (f.cd <= 0) {
      f.mode = 'lunge';
      const t = (f.z - p.z) / 46;
      f.ax = (p.x + p.vx * 0.25 - f.x) / t;
      f.ay = (p.y + p.vy * 0.25 - f.y) / t;
    }
    return;
  }
  if (f.cd > 0) return;
  switch (f.type) {
    case 'spitter':
      shoot(s, f, 30);
      f.cd = 95;
      break;
    case 'crust':
      shoot(s, f, 24, -4);
      shoot(s, f, 24, 4);
      f.cd = 130;
      break;
    case 'twin':
      shoot(s, f, 28);
      f.cd = 125;
      break;
    case 'seed':
      f.mode = 'flee';
      f.az = f.z - p.z;
      f.ay = f.t;
      s.events.push({ t: 'blink', x: f.x, y: f.y, z: f.z });
      break;
    case 'blinker':
      s.events.push({ t: 'blink', x: f.x, y: f.y, z: f.z });
      f.ax = range(s.rng, -8, 8);
      f.ay = range(s.rng, -5, 6);
      f.az = range(s.rng, 20, 32);
      f.x = f.px = f.ax;
      f.y = f.py = f.ay;
      f.z = f.pz = p.z + f.az;
      shoot(s, f, 30);
      f.cd = 105;
      break;
    case 'dark':
      for (const a of [-7, 0, 7]) shoot(s, f, 27, a);
      f.cd = 120;
      break;
    case 'drifter':
    case 'splitter':
      if (f.t > 9) {
        f.mode = 'warn';
        f.cd = 45;
      } else {
        shoot(s, f, 26);
        f.cd = 150;
      }
      break;
    default:
      f.mode = 'warn';
      f.cd = 42;
  }
}

// ---------- one tick ----------
/** How fast time runs for this pilot. A squad shares one clock, so there it is always 1. */
export const paceOf = (s: State) => (s.crew ? 1 : s.focusing ? 0.35 : s.vision > 0 ? VISION.pace : 1);
export function step(s: State, i: Input): void {
  s.events = [];
  if (s.outcome !== 'playing') return;
  s.tick++;
  controls(s, i);
  const k = paceOf(s),
    dt = k / 60,
    hall = current(s, dt);
  fly(s, i, k, dt);
  creatures(s, k, dt, hall);
  guns(s, i, k);
  world(s, k, dt, hall);
}
/** Buttons: weapon, Focus, Dose Vision and beam depth. */
export function controls(s: State, i: Input) {
  if (i.weapon >= 0 && i.weapon < s.unlocked && i.weapon !== s.weapon) {
    s.weapon = i.weapon;
    s.charge = 0;
    s.cd = Math.min(s.cd, 4);
  }
  s.focusing = i.focus && s.focus > 0.02;
  s.focus = clamp(s.focus + (s.focusing ? -1 / (150 * s.mods.focus) : 1 / 420));
  s.stick = i.stick;
  if (s.vision > 0) {
    if (--s.vision === 0) {
      s.visionCd = VISION.rest;
      s.events.push({ t: 'vision', on: false });
    }
  } else if (s.visionCd > 0) s.visionCd--;
  if (i.vision) {
    if (s.vision > 0)
      s.vision = 1; // a second press puts it away early
    else if (s.visionCd <= 0) {
      s.vision = Math.round(VISION.on * s.mods.scan);
      s.stats.visions++;
      s.events.push({ t: 'vision', on: true });
    }
  }
  if (!sliding(s)) s.depth = 0;
  else s.depth = clamp(s.depth + i.wheel, -4, 6);
  s.ax = i.ax / 1000;
  s.ay = i.ay / 1000;
}
/** The vessel and its current: sections, speed and distance. Returns whether this is the boss hall. */
export function current(s: State, dt: number): boolean {
  const p = s.ship;
  s.time += dt;
  p.pz = p.z;
  let turned = false;
  const L = levelOf(s),
    sec = sectionAt(L, p.z);
  if (s.mind && (sec !== s.section || s.tick === 1)) {
    if (sec !== s.section) close(s, s.mind);
    turned = true;
  }
  if (sec !== s.section) {
    s.section = sec;
    s.mark = { score: s.score, tissue: s.tissue, goal: s.goal, stats: { ...s.stats } };
    s.events.push({ t: 'section', n: sec });
  }
  const S = L.sections[sec],
    hall = S.flow === 'hall';
  if (s.mind) {
    if (turned) s.events.push({ t: 'adapt', choice: open(s, s.mind, hall) });
    watch(s, s.mind, dt);
    if (!hall && due(s.mind, dt)) reinforce(s, s.mind);
  }
  let goal = S.speed;
  if (S.flow === 'breath') goal *= 1 + 0.18 * dsin(s.time * 1.1);
  if (S.flow === 'pulse') goal *= 1 + 0.1 * Math.max(0, dsin(s.time * 5.2));
  if (hall) goal = clamp((L.bossStop - p.z) * 0.6, 0, S.speed);
  if (p.dash > 0) goal *= hall ? 1 : 1.5;
  goal *= s.mods.haste;
  s.speed += (goal - s.speed) * Math.min(1, 2.5 * dt);
  s.bend += (S.bend - s.bend) * Math.min(1, 0.8 * dt);
  p.z += s.speed * dt;
  return hall;
}
/** Steering, dash and the walls. */
export function fly(s: State, i: Input, k: number, dt: number) {
  const p = s.ship,
    L = levelOf(s),
    S = L.sections[s.section],
    inHall = S.flow === 'hall' && p.pz > S.from + 60; // where it was before the current moved it
  p.px = p.x;
  p.py = p.y;
  const sq = 1 - 0.3 * (s.boss?.squeeze ?? 0),
    lx = inHall ? 15 * sq : radiusAt(L, p.z) * 0.6,
    ly = inHall ? 9.5 * sq : lx;
  // Keys and stick set a speed. With a mouse and no keys, the ship follows the reticle. A resting stick holds position.
  const max = 21 * s.mods.agile,
    follow = (goal: number, at: number, half: number) => (i.stick ? 0 : clamp((clamp(goal, -half, half) - at) * 3.4, -max, max));
  let wx = i.mx ? i.mx * max : follow(s.ax * lx * 1.25, p.x, lx),
    wy = i.my ? i.my * max : follow((s.ay + 0.05) * ly * 1.7, p.y, ly);
  if (S.flow === 'breath') wx += dsin(s.time * 1.1) * 3;
  if (s.boss?.kind === 'tide' && s.boss.breath > 0 && !s.boss.dying) {
    wx -= p.x * 0.5;
    wy -= p.y * 0.5;
  }
  if (i.dash && p.dashCd <= 0) {
    p.dash = 14;
    p.dashCd = s.mods.burst;
    const d = Math.sqrt(wx * wx + wy * wy);
    const has = i.mx !== 0 || i.my !== 0 || d > 6;
    p.dx = has ? wx / Math.max(1, d) : 0;
    p.dy = has ? wy / Math.max(1, d) : 0;
    s.events.push({ t: 'dash' });
  }
  if (p.dash > 0) {
    p.dash -= k;
    wx = p.dx * 42;
    wy = p.dy * 42;
  }
  p.dashCd -= k;
  p.inv -= k;
  const g = Math.min(1, (p.dash > 0 ? 20 : 7.5) * dt);
  p.vx += (wx - p.vx) * g;
  p.vy += (wy - p.vy) * g;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (inHall) {
    p.x = clamp(p.x, -lx, lx);
    p.y = clamp(p.y, -ly, ly);
  } else {
    const r = Math.sqrt(p.x * p.x + p.y * p.y);
    if (r > lx) {
      p.x *= lx / r;
      p.y *= lx / r;
    }
  }
}
/** The script of the level, and everything alive. */
export function creatures(s: State, k: number, dt: number, hall: boolean) {
  const p = s.ship,
    L = levelOf(s);
  while (s.cursor < L.events.length && L.events[s.cursor].z <= p.z) spawn(s, L.events[s.cursor++]);
  if (L.goal.kind === 'seizure' && !s.boss?.dying) addGoal(s, (s.boss ? 0.45 : 1.25) * dt);
  if (hall && !s.boss && p.z > L.bossStop - 45) startBoss(s);
  for (const f of [...s.foes]) if (f.hp > 0) moveFoe(s, f, k, dt);
  if (s.boss) stepBoss(s, k, dt);
}
export function guns(s: State, i: Input, k: number) {
  aim(s, i.assist);
  const w = WEAPONS[s.weapon];
  s.cd -= k * (s.focusing ? 1.6 : 1);
  if (i.fire && s.cd <= 0 && !s.boss?.dying) {
    if (w.charge) {
      if (s.charge === 0) s.events.push({ t: 'charge' });
      s.charge += k * (s.focusing ? 1.8 : 1);
      if (s.charge >= w.charge) {
        s.charge = 0;
        fire(s);
      }
    } else fire(s);
  } else if (!i.fire) s.charge = 0;
}
/** Whoever is nearest gets it. */
function closest(s: State, o: { x: number; y: number }): Hands {
  if (!s.crew) return s;
  const d = (m: Hands) => square(o.x - m.ship.x) + square(o.y - m.ship.y);
  const up = s.crew.filter(m => !m.ship.down);
  return up.reduce((a, m) => (d(m) < d(a) ? m : a), up[0] ?? s.crew[0]); // the last ship may have fallen in this very tick
}
/** Whatever is in the air or in the way, and the end of the mission. */
export function world(s: State, k: number, dt: number, hall: boolean) {
  const p = s.ship,
    L = levelOf(s);
  // things in the air
  for (const o of s.orbs) {
    o.px = o.x;
    o.py = o.y;
    o.pz = o.z;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.z += o.vz * dt;
    if (Math.abs(o.z - p.z) < 1.3)
      everyone(s, () => {
        if (o.dead || !near(s, o, o.r + 0.65)) return;
        if (s.ship.dash <= 0) o.dead = true;
        hitShip(s, 10);
      });
  }
  for (const o of s.pickups) {
    o.px = o.x;
    o.py = o.y;
    o.pz = o.z;
    if (hall) o.z -= 9 * dt;
    const to = closest(s, o),
      q = to.ship,
      d2 = square(o.x - q.x) + square(o.y - q.y),
      dz = o.z - q.z;
    if (dz < 16 && dz > -2 && d2 < square(to.mods.magnet)) {
      const m = Math.min(1, 7 * dt);
      o.x += (q.x - o.x) * m;
      o.y += (q.y - o.y) * m;
    }
    if (Math.abs(dz) < 1.8 && d2 < 6.5) {
      o.dead = true;
      s.events.push({ t: 'pickup', kind: o.kind, x: o.x, y: o.y, z: o.z });
      s.score += 20 * pays(s);
      if (o.kind === 'repair') q.hull = Math.min(to.mods.hull, q.hull + 25);
      else if (s.surge <= 0) {
        s.energy += 7;
        if (s.energy >= 100) {
          s.energy = 100;
          s.surge = 9;
          s.stats.surges++;
          s.events.push({ t: 'surge' });
        }
      }
    }
  }
  if (s.surge > 0) {
    s.surge -= dt;
    s.energy = Math.max(0, (s.surge / 9) * 100);
    if (s.surge <= 0) {
      s.surge = 0;
      s.energy = 0;
      s.events.push({ t: 'surgeEnd' });
    }
  }
  for (const v of s.valves) {
    const a = v.phase + s.time * 0.9,
      o = v.r * 0.6 - v.hr * 0.55;
    v.hx = dcos(a) * o;
    v.hy = dsin(a * 0.8) * o;
    if (!v.done && v.z <= p.z) {
      v.done = true;
      everyone(s, () => {
        const m = Math.sqrt(square(s.ship.x - v.hx) + square(s.ship.y - v.hy));
        if (m > v.hr) return hitShip(s, 15);
        s.score += 150 * s.mult;
        s.chainT = CHAIN_TIME;
        s.events.push({ t: 'gate' });
      });
    }
  }
  for (const b of s.bands) {
    const was = b.t;
    b.t += dt;
    if (was < 0 && b.t >= 0) s.events.push({ t: 'bandHit' });
    if (b.axis === 'spoke' && b.t > 0) b.pos += b.spin * dt;
    if (b.t < 0 || b.t >= b.len || b.hit) continue;
    everyone(s, () => {
      const q = s.ship,
        d = b.axis === 'spoke' ? q.x * dsin(b.pos) - (q.y - 1) * dcos(b.pos) : (b.axis === 'x' ? q.x : q.y) - b.pos;
      if (Math.abs(d) >= b.half) return;
      b.hit = b.axis !== 'spoke' && !s.crew; // a squad's ships keep their own short safety time after a hit
      hitShip(s, 16);
    });
  }
  for (const b of s.bars) {
    b.ang += b.spin * dt;
    b.on = b.period === 0 || s.time / b.period - Math.floor(s.time / b.period) < 0.55;
    if (b.done || b.z > p.z) continue;
    b.done = true;
    everyone(s, () => {
      const d = Math.abs(s.ship.x * dsin(b.ang) - s.ship.y * dcos(b.ang) - b.off);
      if (b.on && d < b.half + 0.5) {
        hitShip(s, 14);
        if (b.kind === 'bolt') {
          s.events.push({ t: 'zap' });
          if (L.goal.kind === 'seizure') addGoal(s, 5);
        }
      } else {
        s.score += 100 * s.mult;
        if (s.chain) s.chainT = CHAIN_TIME;
      }
    });
  }
  for (const c of s.cells) {
    c.flash = Math.max(0, c.flash - 0.06);
    if (c.hp > 0) c.hp = Math.min(CELL_HP, c.hp + 0.12 * k);
  }
  // The chain hardly fades while there is nothing to shoot, so clearing a wave quickly is never a mistake.
  if (s.chain > 0) {
    s.chainT -= dt * (s.boss ? 0.6 : s.foes.some(f => targetable(s, f) && f.type !== 'clot') ? 1 : 0.25);
    if (s.chainT <= 0) dropChain(s, false);
  }
  // tidy up
  const back = p.z - 12;
  s.foes = s.foes.filter(f => (f.hp > 0 || f.type === 'core') && f.z > back);
  s.orbs = s.orbs.filter(o => !o.dead && o.z > back);
  s.pickups = s.pickups.filter(o => !o.dead && o.z > back);
  s.cells = s.cells.filter(c => c.hp > 0 && c.z > back);
  s.valves = s.valves.filter(v => v.z > back);
  s.bands = s.bands.filter(b => b.t < b.len + 0.4);
  s.bars = s.bars.filter(b => b.z > back);
  for (const c of s.clusters)
    if (c.z <= back && !c.done && L.goal.kind === 'clusters') {
      addGoal(s, 1);
      s.events.push({ t: 'missed', n: s.goal });
    }
  s.clusters = s.clusters.filter(c => c.z > back);
  if (L.end && p.z >= L.end && s.outcome === 'playing') {
    s.outcome = 'won';
    s.events.push({ t: 'end', won: true });
  }
  if (s.dose <= 0) lose(s, 'dose');
  if (L.limit && s.tick >= L.limit) lose(s, 'time');
  if (s.mind && s.outcome !== 'playing') close(s, s.mind);
}

export interface Final {
  play: number;
  tissue: number;
  hull: number;
  rescue: number;
  dose: number;
  kept: number;
  accuracy: number;
  destroyed: number;
  total: number;
  stars: number;
  goals: [string, boolean][];
  seconds: number;
}
/** Bonuses paid once, after a win. Tissue is squared: careful play is worth far more than nearly careful play. */
export function finalScore(s: State): Final {
  const L = levelOf(s),
    n = s.stats,
    won = s.outcome === 'won',
    kept = n.cellsTotal ? 1 - n.cellsLost / n.cellsTotal : 1,
    on = won ? 1 : 0;
  const tissue = on * Math.round(30000 * kept * kept),
    hull = on * Math.round((s.ship.hull / s.mods.hull) * 10000),
    rescue = on * n.rescued * 2000,
    dose = on * Math.round((s.dose / s.doseMax) * 20000);
  const total = Math.round((s.score + tissue + hull + rescue + dose) * Math.max(0.5, 1 - 0.1 * n.retries));
  const goals: [string, boolean][] = [
    ['Boss defeated', won],
    ['95% of healthy cells saved, no continues', won && kept >= 0.95 && !n.retries],
    [`${L.starScore.toLocaleString('en-US')} points`, won && total >= L.starScore],
  ];
  return {
    play: s.score,
    tissue,
    hull,
    rescue,
    dose,
    kept,
    accuracy: n.shots ? n.hitShots / n.shots : 0,
    destroyed: n.foesTotal ? n.foesKilled / n.foesTotal : 0,
    total,
    stars: goals.filter(g => g[1]).length,
    goals,
    seconds: Math.round(s.tick / 60),
  };
}
const f64 = new Float64Array(1),
  u32 = new Uint32Array(f64.buffer);
/** FNV-1a over exact float bits, so any numeric difference between machines is caught. */
export function hashState(s: State): string {
  let h = 0x811c9dc5;
  const put = (...a: number[]) => {
    for (const n of a) {
      f64[0] = n;
      for (const w of u32) {
        h ^= w;
        h = Math.imul(h, 0x01000193);
      }
    }
  };
  put(s.tick, s.rng.s, s.score, s.tissue, s.ship.x, s.ship.y, s.ship.z, s.ship.hull, s.chain, s.energy, s.dose, s.goal);
  for (const f of s.foes) put(f.id, f.hp, f.x, f.y, f.z);
  for (const c of s.cells) put(c.hp);
  for (const o of s.orbs) put(o.x, o.y, o.z);
  return (h >>> 0).toString(16).padStart(8, '0');
}
export function replay(start: State, inputs: readonly Input[]): State {
  for (const i of inputs) step(start, i);
  return start;
}
