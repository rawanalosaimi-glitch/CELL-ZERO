/** Building blocks of the rules: creating things, chain, damage, winning and losing. */
import { levelAt } from '../content/campaign';
import { radiusAt, type Ev } from '../content/level';
import { dcos, dsin, TAU } from './math';
import { bent, type Mind } from './mind';
import { rand, range } from './rng';
import { CELL_HP, darkFactor, WEAPONS } from './weapons';
import type { Cell, Foe, FoeType, State, Why } from './types';

export const square = (x: number) => x * x; // exact on every machine, unlike a power function
export const MULTS = [1, 2, 4, 8, 12, 16],
  STEPS = [0, 4, 10, 20, 34, 50],
  CHAIN_TIME = 5;
export const HP: Record<FoeType, number> = {
  mini: 24,
  drifter: 70,
  lunger: 80,
  spitter: 105,
  splitter: 130,
  dark: 420,
  gnawer: 95,
  crust: 190,
  seed: 60,
  blinker: 100,
  twin: 120,
  echo: 160,
  clot: 260,
  node: 1250,
  core: 2600,
};
const SIZE: Record<FoeType, number> = {
  mini: 1.2,
  drifter: 2.1,
  lunger: 2.15,
  spitter: 2.5,
  splitter: 2.8,
  dark: 3.5,
  gnawer: 2.1,
  crust: 2.8,
  seed: 1.7,
  blinker: 2.2,
  twin: 2.3,
  echo: 3,
  clot: 3.2,
  node: 2.6,
  core: 3.6,
};
export const VALUE: Record<FoeType, number> = {
  mini: 50,
  drifter: 100,
  lunger: 150,
  spitter: 200,
  splitter: 200,
  dark: 600,
  gnawer: 300,
  crust: 350,
  seed: 200,
  blinker: 250,
  twin: 250,
  echo: 0,
  clot: 100,
  node: 1000,
  core: 10000,
};
export const levelOf = (s: State) => levelAt(s.level);

/** Creatures the tumor can thicken. Never seeds, linked groups or the boss itself. */
const THICK: ReadonlySet<FoeType> = new Set(['drifter', 'lunger', 'spitter', 'splitter', 'crust', 'node']);
export function foe(s: State, type: FoeType, x: number, y: number, z: number, o: Partial<Foe> = {}): Foe {
  const f: Foe = {
    id: s.nextId++,
    type,
    x,
    y,
    z,
    px: x,
    py: y,
    pz: z,
    hp: HP[type],
    max: HP[type],
    r: SIZE[type],
    t: 0,
    ax: x,
    ay: y,
    az: 27,
    fixed: false,
    mode: 'fly',
    cd: 60 + Math.floor(rand(s.rng) * 90),
    flash: 0,
    cluster: -1,
    shield: type === 'dark',
    seed: rand(s.rng),
    link: -1,
    counted: !s.boss && type !== 'clot',
    by: -1,
    at: 0,
    ...o,
  };
  const thick = bent(s, 'shield');
  if (thick && THICK.has(type)) {
    f.hp = f.max = Math.round(f.max * (1 + 0.5 * thick));
    if (s.unlocked > 3 && f.id % 2 === 0) f.shield = true;
  }
  if (s.tough !== 1 && type !== 'echo') f.hp = f.max = f.max * s.tough;
  if (f.counted) s.stats.foesTotal++;
  s.foes.push(f);
  return f;
}
export function orb(s: State, x: number, y: number, z: number, vx: number, vy: number, vz: number, r = 0.75) {
  s.orbs.push({ id: s.nextId++, x, y, z, px: x, py: y, pz: z, vx, vy, vz, r, dead: false });
}
export function pickup(s: State, kind: 'energy' | 'repair', x: number, y: number, z: number) {
  s.pickups.push({ id: s.nextId++, kind, x, y, z, px: x, py: y, pz: z, dead: false });
}
export function guardCells(s: State, x: number, y: number, z: number, n: number) {
  const id = s.nextId++;
  s.clusters.push({ id, z, x, y, done: true });
  for (let i = 0; i < n; i++) {
    const a = i * (TAU / n);
    s.cells.push({
      id: s.nextId++,
      x: x + dcos(a) * 1.9,
      y: y + dsin(a) * 1.9,
      z,
      r: 1.2,
      hp: CELL_HP,
      cluster: id,
      flash: 0,
      hurt: false,
    });
    s.stats.cellsTotal++;
  }
}

const AHEAD = 125;
/** The tumor's own move between the scripted waves: a group that fits its tactic. A little dose comes with it, so it never starves the ship. */
export function reinforce(s: State, m: Mind) {
  const far = s.ship.z + AHEAD * 0.8,
    n = Math.round(1 + 1.6 * m.force),
    side = rand(s.rng) < 0.5 ? -1 : 1,
    turn = rand(s.rng) * TAU,
    // Places on a ring, so a group never lands on one spot.
    each = (count: number, R: number, put: (x: number, y: number, i: number) => void) => {
      for (let i = 0; i < count; i++) put(dcos(turn + (i * TAU) / count) * R, dsin(turn + (i * TAU) / count) * R * 0.7, i);
    };
  switch (m.tactic) {
    case 'weave':
      each(n, 7, (x, y, i) =>
        foe(s, i % 2 ? 'spitter' : 'blinker', x * 2, y * 2, far + i * 4, { ax: x, ay: y, az: 27 + i * 2, cd: 50 + i * 20 }),
      );
      break;
    case 'rush':
      each(n + 1, 8, (x, y, i) => foe(s, 'lunger', x * 2, y * 2, far + i * 3, { ax: x, ay: y, az: 24 + i * 2, cd: 30 + i * 22 }));
      break;
    case 'shield':
      each(Math.max(1, n - 1), 6, (x, y, i) =>
        foe(s, 'crust', x * 2, y * 2, far + i * 4, { ax: x, ay: y, az: 27 + i * 2, cd: 60 + i * 30 }),
      );
      break;
    case 'cover':
      guardCells(s, side * 4, 1, far - 14, 6);
      each(n, 5, (x, y, i) =>
        foe(s, 'spitter', x + side * 4, y, far + i * 3, { ax: x * 0.6 + side * 4, ay: y * 0.6 + 1, az: 30 + i * 2, cd: 50 + i * 25 }),
      );
      break;
    case 'split':
      each(n * 2 + 1, 8, (x, y, i) => foe(s, 'mini', x * 1.5, y * 1.5, far + i * 3, { ax: x, ay: y, az: 18 + i * 1.5, cd: 70 + i * 24 }));
  }
  const gift = Math.min(s.doseMax - s.dose, s.doseMax * 0.008 * n);
  s.dose += gift;
  m.given += gift / s.doseMax;
}
/** Turns one line of a level script into things in the world. `mirror` flips the layout for daily challenges. */
export function spawn(s: State, e: Ev) {
  const far = s.ship.z + AHEAD,
    S = s.rng,
    m = s.mods.mirror ? -1 : 1,
    R0 = radiusAt(levelOf(s), far);
  switch (e.do) {
    case 'wave':
      e.at.forEach(([x, y], i) =>
        foe(s, e.type, x * 2 * m, y * 2, far + i * 5, {
          ax: x * m,
          ay: y,
          az: (e.ahead ?? 40) * 0.7 + (e.type === 'dark' ? 4 : 0) + i * 2,
        }),
      );
      break;
    case 'seeds':
      e.at.forEach(([x, y], i) => foe(s, 'seed', x * 2 * m, y * 2, far + i * 4, { ax: x * m, ay: y, az: 30 + i * 2, cd: 250 + i * 25 }));
      break;
    case 'twins': {
      const link = s.nextId++;
      e.at.forEach(([x, y]) => foe(s, 'twin', x * 2 * m, y * 2, far, { ax: x * m, ay: y, az: 29, link }));
      break;
    }
    case 'line':
      for (let i = 0; i < e.n; i++)
        foe(s, 'mini', e.x * m, e.y, far + i * 4.5, { ax: e.x * m, ay: e.y, az: (e.ahead ?? 26) * 0.85 + i * 5, r: 1.5, hp: 40, max: 40 });
      break;
    case 'snake':
      for (let i = 0; i < e.n; i++)
        foe(s, 'mini', 0, 0, far + i * 3.6, { mode: 'snake', ax: e.turn * m, ay: i * 0.33, az: 42 + i * 4, r: 1.45, hp: 34, max: 34 });
      break;
    case 'swarm':
      for (let i = 0; i < e.n; i++) {
        const a = rand(S) * TAU,
          r = range(S, 2, 8);
        foe(s, 'mini', dcos(a) * r * 1.4, dsin(a) * r * 1.4, far + range(S, 0, 24), {
          ax: dcos(a) * r,
          ay: dsin(a) * r * 0.8,
          az: range(S, 15, 25),
          cd: 200 + Math.floor(rand(S) * 260),
        });
      }
      break;
    case 'cluster': {
      const id = s.nextId++,
        angle = m > 0 ? e.angle : TAU / 2 - e.angle,
        R = R0 * 0.6,
        cx = dcos(angle) * R,
        cy = dsin(angle) * R;
      s.clusters.push({ id, z: far, x: cx, y: cy, done: false });
      s.stats.clustersTotal++;
      for (let i = 0; i < e.cells; i++) {
        const a = (i / e.cells) * TAU + angle,
          r = i === 0 ? 0 : 1.6 + 1.5 * rand(S);
        s.cells.push({
          id: s.nextId++,
          x: cx + dcos(a) * r,
          y: cy + dsin(a) * r,
          z: far + range(S, -2, 2),
          r: range(S, 0.9, 1.35),
          hp: CELL_HP,
          cluster: id,
          flash: 0,
          hurt: false,
        });
        s.stats.cellsTotal++;
      }
      for (let i = 0; i < e.gnawers; i++) {
        const a = angle + 1 + (i / Math.max(1, e.gnawers)) * TAU,
          r = e.gnawers > 1 ? 1.9 : 0.4;
        foe(s, 'gnawer', cx + dcos(a) * r, cy + dsin(a) * r, far + 8.5, { fixed: true, cluster: id });
      }
      break;
    }
    case 'energy':
      for (let i = 0; i < e.n; i++) pickup(s, 'energy', (e.x + (e.dx ?? 0) * i) * m, e.y + (e.dy ?? 0) * i, far + i * 7);
      break;
    case 'repair':
      pickup(s, 'repair', e.x * m, e.y, far);
      break;
    case 'valve':
      s.valves.push({ id: s.nextId++, z: far, r: R0, phase: e.phase, hx: 0, hy: 0, hr: e.r, done: false });
      break;
    case 'clot':
      e.at.forEach(([x, y]) => foe(s, 'clot', x * m, y, far, { fixed: true }));
      break;
    case 'wall': {
      const link = s.nextId++;
      e.at.forEach(([x, y]) => foe(s, 'clot', x * m, y, far, { fixed: true, link, hp: 130, max: 130 }));
      break;
    }
    case 'bar':
      s.bars.push({
        id: s.nextId++,
        kind: e.kind,
        z: far,
        ang: m > 0 ? e.ang : TAU / 2 - e.ang,
        off: e.off * m,
        half: e.kind === 'hair' ? 1.5 : 1.1,
        spin: (e.spin ?? 0) * m,
        period: e.period ?? 0,
        on: true,
        done: false,
      });
      break;
    case 'unlock':
      if (s.unlocked <= e.weapon) {
        s.unlocked = e.weapon + 1;
        s.weapon = e.weapon;
        s.charge = 0;
        s.events.push({ t: 'unlock', weapon: e.weapon });
      }
      break;
    case 'hint':
      s.events.push({ t: 'hint', text: e.text });
  }
}

// ---------- winning, losing, objective ----------
export function lose(s: State, why: Why) {
  if (s.outcome !== 'playing' || s.boss?.dying) return;
  s.outcome = 'lost';
  s.why = why;
  s.events.push({ t: 'end', won: false });
}
export function addGoal(s: State, n: number) {
  s.goal = Math.max(0, s.goal + n);
  if (s.goal >= levelOf(s).goal.max) lose(s, 'goal');
}

// ---------- chain and damage ----------
const tier = (chain: number) => {
  let i = 0;
  while (i < 5 && chain >= STEPS[i + 1]) i++;
  return i;
};
function addChain(s: State, n: number) {
  s.chain += n;
  s.chainT = CHAIN_TIME;
  const m = MULTS[tier(s.chain)];
  if (m > s.mult) s.events.push({ t: 'chainUp', mult: m });
  s.mult = m;
  s.stats.bestMult = Math.max(s.stats.bestMult, m);
  s.stats.bestChain = Math.max(s.stats.bestChain, s.chain);
}
export function dropChain(s: State, all: boolean) {
  const was = s.mult,
    i = tier(s.chain);
  s.chain = all || i === 0 ? 0 : STEPS[i - 1];
  s.mult = MULTS[tier(s.chain)];
  s.chainT = s.chain ? CHAIN_TIME : 0;
  if (all && was > 1) s.events.push({ t: 'chainBreak', mult: was });
}
/** Small kills stop paying if a boss phase drags on, so nobody can farm it. */
export const pays = (s: State) => (s.boss && s.boss.t > 75 ? 0 : s.mult);

/** Does something once for the ship, or for every flying ship of a squad. */
export function everyone(s: State, act: () => void) {
  if (!s.crew) return act();
  const held = s.ship;
  s.crew.forEach((m, n) => {
    if (m.ship.down) return;
    s.ship = m.ship;
    const from = s.events.length;
    act();
    for (let e = from; e < s.events.length; e++) s.events[e].by = n;
  });
  s.ship = held;
}
export function hitShip(s: State, dmg: number) {
  const p = s.ship;
  if (p.down || p.inv > 0 || p.dash > 0 || s.outcome !== 'playing' || s.boss?.dying) return;
  p.hull -= dmg * levelOf(s).harm;
  p.inv = 55;
  s.stats.hits++;
  dropChain(s, false);
  s.events.push({ t: 'shipHit', dmg, x: p.x, y: p.y });
  if (s.crew) s.crew.find(m => m.ship === p)!.hits++;
  if (p.hull > 0) return;
  p.hull = 0;
  if (!s.crew) return lose(s, 'hull');
  p.down = 0.001;
  s.events.push({ t: 'down', who: s.crew.findIndex(m => m.ship === p) });
  if (s.crew.every(m => m.ship.down)) lose(s, 'hull');
}
export function hurtCell(s: State, c: Cell, dmg: number) {
  if (c.hp <= 0) return;
  const spare = levelOf(s).spare;
  if (spare) s.tissue = Math.max(0, s.tissue - (Math.min(dmg, c.hp) / spare) * 100);
  c.hp -= dmg;
  c.flash = 1;
  if (spare && s.tissue <= 0) lose(s, 'tissue');
  if (c.hp <= 0) {
    if (!spare) s.tissue = Math.max(0, s.tissue - 4);
    s.stats.cellsLost++;
    if (s.crew) s.crew[s.hand].cellsLost++;
    s.events.push({ t: 'cellLost', x: c.x, y: c.y, z: c.z });
    dropChain(s, true);
    if (s.tissue <= 0) lose(s, 'tissue');
  } else if (c.hp < CELL_HP / 2 && !c.hurt) {
    c.hurt = true;
    s.events.push({ t: 'cellHurt', x: c.x, y: c.y, z: c.z });
    dropChain(s, true);
  }
}
/** Why a hit counts for less: a closed boss, a shell, or dark (hypoxic) tumor. */
function guards(s: State, f: Foe, crit: boolean) {
  return {
    shut: f.type === 'core' && s.boss !== null && s.boss.open < 0.35,
    shell: f.type === 'crust' && !crit,
    dark: f.shield && s.surge <= 0,
  };
}
/** Squad: two beams from different directions meet in one tumor within a second. Each adds to it, the healthy tissue around it shares the load. */
export const CROSS = { ticks: 60, bonus: 1.5 };
export const crossing = (s: State, f: Foe) => s.crew !== null && f.by >= 0 && f.by !== s.hand && s.tick - f.at <= CROSS.ticks;
/** Health one hit takes from a tumor. Used by real shots and by Dose Vision. */
export function foeDamage(s: State, f: Foe, raw: number, w: number, crit: boolean): number {
  if (f.hp <= 0 || f.mode === 'down') return 0;
  const g = guards(s, f, crit);
  let dmg = raw * (crit ? 1.6 : 1) * (s.surge > 0 ? 1.5 : 1);
  if (g.dark) dmg *= darkFactor(WEAPONS[w]) * (w === 3 ? 1 : 0.6);
  if (g.shell) dmg *= 0.35;
  if (g.shut) dmg *= 0.08;
  if (crossing(s, f)) dmg *= CROSS.bonus;
  return dmg;
}
export function hurtFoe(s: State, f: Foe, raw: number, w: number, crit: boolean) {
  if (f.hp <= 0 || f.mode === 'down') return;
  const dmg = foeDamage(s, f, raw, w, crit),
    { shut, shell, dark } = guards(s, f, crit);
  if (s.crew) {
    const m = s.crew[s.hand];
    m.damage += Math.min(dmg, f.hp);
    if (crossing(s, f)) {
      m.crossfires++;
      if (f.flash < 0.4) s.events.push({ t: 'crossfire', x: f.x, y: f.y, z: f.z });
    }
    f.by = s.hand;
    f.at = s.tick;
  }
  f.hp -= dmg;
  f.flash = 1;
  s.events.push({ t: 'hit', x: f.x, y: f.y, z: f.z, dmg, crit, shielded: shut || shell || (dark && w !== 3), weapon: w });
  if (f.type === 'core') {
    s.score += Math.round(dmg * 0.4) * s.mult;
    s.chainT = CHAIN_TIME;
  }
  if (f.hp > 0 || f.type === 'core') return;
  if (f.link < 0) {
    kill(s, f, crit);
    return;
  }
  // Linked foes only stay down if the whole group is down before the first one wakes.
  f.hp = 1;
  f.mode = 'down';
  f.cd = f.type === 'node' ? 540 : 260;
  s.chainT = CHAIN_TIME;
  s.events.push({ t: 'linkDown' });
  const group = s.foes.filter(o => o.link === f.link);
  if (group.every(o => o.mode === 'down')) for (const o of group) kill(s, o, crit);
}
export function kill(s: State, f: Foe, crit: boolean) {
  f.hp = 0;
  addChain(s, crit ? 2 : 1);
  s.stats.kills++;
  if (s.crew) s.crew[s.hand].kills++;
  if (f.counted) {
    s.stats.foesKilled++;
    s.stats.mass += f.max;
  }
  if (crit) s.stats.crits++;
  const score = Math.round(VALUE[f.type] * (crit ? 1.5 : 1)) * pays(s);
  s.score += score;
  s.events.push({ t: 'kill', type: f.type, x: f.x, y: f.y, z: f.z, r: f.r, score, crit });
  if (levelOf(s).goal.kind === 'seizure') addGoal(s, f.type === 'mini' ? -0.55 : -2.2);
  if (f.type === 'splitter')
    for (let i = 0; i < 3; i++) {
      const a = f.seed * 6 + i * 2.1;
      foe(s, 'mini', f.x, f.y, f.z, { ax: f.ax + dcos(a) * 4, ay: f.ay + dsin(a) * 4, az: 24, cd: 110 + i * 25 });
    }
  if (f.type === 'dark') for (let i = 0; i < 4; i++) pickup(s, 'energy', f.x + dcos(i * 1.57) * 1.5, f.y + dsin(i * 1.57) * 1.5, f.z);
  if (f.cluster < 0 || s.foes.some(o => o.cluster === f.cluster && o.hp > 0)) return;
  const c = s.clusters.find(k => k.id === f.cluster);
  if (c && !c.done && s.cells.some(k => k.cluster === c.id && k.hp > 0)) {
    c.done = true;
    const paid = 500 * pays(s);
    s.score += paid;
    s.stats.rescued++;
    if (!s.ship.down) s.ship.hull = Math.min(s.mods.hull, s.ship.hull + s.mods.mend);
    s.events.push({ t: 'rescue', x: c.x, y: c.y, z: c.z, score: paid });
  }
}
export function popOrb(s: State, o: State['orbs'][number]) {
  o.dead = true;
  s.score += 10 * pays(s);
  s.chainT = Math.max(s.chainT, 2);
  s.events.push({ t: 'hit', x: o.x, y: o.y, z: o.z, dmg: 0, crit: false, shielded: false, weapon: s.weapon });
}
