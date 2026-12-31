/** The bosses. Each is a small state machine over the shared creatures, orbs and sweeps. */
import { foe, guardCells, kill, levelOf, orb, pickup } from './core';
import { bent, pace } from './mind';
import { dcos, dsin, TAU } from './math';
import { rand, range } from './rng';
import type { Boss, Foe, State } from './types';

/** Weak points around each boss: x, y, z offset, and whether healthy cells stand in front. */
export type Node = readonly [number, number, number, boolean];
export const NODES: Record<Boss['kind'], readonly Node[]> = {
  krust: [
    [10, 1, -3, false],
    [0, 11, -3, false],
    [-10, 1, -3, false],
    [0, -9, -3, false],
  ],
  tide: [
    [-19, 11, -9, false],
    [19, 10, -7, true],
    [-18, -10, -6, true],
    [18, -11, -8, false],
    [2, 19, -11, false],
  ],
  static: [
    [-17, 9, -8, true],
    [17, 9, -8, false],
    [0, -12, -8, true],
  ],
  gemini: [
    [-19, 9, -8, false],
    [19, 9, -8, true],
    [-19, -8, -8, true],
    [19, -8, -8, false],
  ],
  anchor: [
    [-15, 13, -8, false],
    [0, 17, -9, true],
    [15, 13, -8, false],
  ],
  rampart: [0, 1, 2, 3, 4, 5].map((i): Node => [dcos((i / 6) * TAU) * 12, 1 + dsin((i / 6) * TAU) * 10, -5, i === 1 || i === 4]),
};
const CORE_HP: Record<Boss['kind'], readonly number[]> = {
  krust: [0, 3000],
  tide: [0, 4200, 5200],
  static: [0, 4600, 5000],
  gemini: [0, 4200, 4800],
  anchor: [0, 3600, 4000],
  rampart: [0, 3800, 4200],
};
/** Places STATIC can be. */
const SEATS = [
  [-14, 5],
  [0, 9],
  [14, 5],
  [0, -5],
] as const;

export function startBoss(s: State) {
  const L = levelOf(s),
    z = L.bossStop + L.bossAhead,
    nodes = NODES[L.boss];
  s.boss = {
    kind: L.boss,
    phase: 1,
    t: 0,
    hp: nodes.length,
    max: nodes.length,
    z,
    breath: 0,
    open: 0,
    dying: 0,
    nextBand: 5,
    nextOrbs: 3,
    nextEnergy: 9,
    gate: 0,
    squeeze: 0,
  };
  s.foes = s.foes.filter(f => f.type === 'mini' && f.hp > 0).slice(0, 6);
  s.events.push({ t: 'bossIn' });
  const link = L.boss === 'static' || L.boss === 'gemini' ? s.nextId++ : -1,
    hp = L.boss === 'krust' ? 520 : L.boss === 'static' ? 900 : L.boss === 'gemini' ? 760 : L.boss === 'rampart' ? 640 : 1250;
  for (const [i, [x, y, dz, guard]] of nodes.entries()) {
    foe(s, 'node', x, y, z + dz, { fixed: true, hp, max: hp, link, cluster: i });
    if (guard || bent(s, 'cover') > 0) guardCells(s, x * 0.86, y * 0.86, z + dz - 9, 6);
  }
  foe(s, 'core', 0, 1, z - 5, { fixed: true, hp: 1, max: 1 });
}

export function stepBoss(s: State, k: number, dt: number) {
  const b = s.boss!,
    core = s.foes.find(f => f.type === 'core')!;
  b.t += dt;
  if (b.dying > 0) {
    b.dying += dt;
    s.orbs.length = 0;
    s.bands.length = 0;
    for (const f of s.foes) if (f.type !== 'core') f.hp = -1;
    if (b.dying > 4.5) {
      s.outcome = 'won';
      s.events.push({ t: 'end', won: true });
    }
    return;
  }
  if (b.phase === 1) {
    b.hp = s.foes.filter(f => f.type === 'node' && f.hp > 0 && f.mode !== 'down').length;
    b.open = 0;
    if (!guarded(s)) {
      enter(s, b, core, 2);
      return;
    }
  } else {
    b.hp = Math.max(0, core.hp);
    if (core.hp <= 0) {
      if (b.phase < levelOf(s).phases) {
        enter(s, b, core, 3);
        for (let i = 0; i < 6; i++) pickup(s, 'energy', dcos(i) * 7, dsin(i) * 5, s.ship.z + 22 + i * 3);
      } else {
        b.dying = dt;
        kill(s, core, true);
        s.events.push({ t: 'bossDying' });
      }
      return;
    }
    breathe(s, b, dt);
  }
  const eager = dt * (1 + 0.4 * bent(s, 'rush')) * pace(s);
  if (b.kind === 'krust') krust(s, b, eager);
  else if (b.kind === 'tide') tide(s, b, eager);
  else if (b.kind === 'gemini') gemini(s, b, eager);
  else if (b.kind === 'anchor') anchor(s, b, core, eager);
  else if (b.kind === 'rampart') rampart(s, b, eager);
  else staticMind(s, b, core, eager);
  supplies(s, b, k, dt);
}
function enter(s: State, b: Boss, core: Foe, n: 2 | 3) {
  b.phase = n;
  b.t = 0;
  b.max = b.hp = CORE_HP[b.kind][n - 1];
  core.hp = core.max = b.max = b.hp = Math.round(b.max * (1 + 0.25 * bent(s, 'shield')) * s.tough);
  core.shield = b.kind === 'rampart' ? false : n === 3 || b.kind === 'anchor';
  core.x = 0;
  core.y = 1;
  b.breath = 0;
  b.nextOrbs = 3;
  b.nextBand = 4;
  s.orbs.length = 0;
  for (const f of s.foes) if (f.type === 'echo') f.hp = -1;
  s.events.push({ t: 'phase', n });
}
/** Open while it breathes in, shut while it attacks. */
const guarded = (s: State) => s.foes.some(f => f.type === 'node' && f.hp > 0);
function breathe(s: State, b: Boss, dt: number) {
  if (b.kind === 'gemini') return gates(s, b, dt);
  if (b.kind === 'rampart') return regrow(s, b, dt);
  const len = b.kind === 'krust' ? 6 : b.phase === 2 ? 6.4 : 5.4,
    was = b.breath,
    ph = b.t - len * Math.floor(b.t / len);
  b.breath = ph < len * (b.kind === 'krust' ? 0.62 : 0.55) ? 1 : -1;
  if (was !== b.breath) s.events.push({ t: b.breath > 0 ? 'inhale' : 'exhale' });
  b.open += ((b.breath > 0 ? 1 : 0) - b.open) * Math.min(1, 3.2 * dt);
  if (b.phase === 3) b.squeeze = Math.min(1, b.squeeze + dt / 40);
}
function fan(s: State, b: Boss, x: number, y: number, angles: number[], speed: number) {
  const p = s.ship;
  for (const a of angles) orb(s, x, y, b.z - 8, (p.x - x) / 1.6 + a, (p.y - y) / 1.6, -speed, 0.9);
  s.events.push({ t: 'orb' });
}
function ring(s: State, b: Boss, x: number, y: number, m: number, speed: number) {
  const rot = b.t * 1.3,
    gap = Math.floor(rand(s.rng) * m);
  for (let i = 0; i < m; i++)
    if (i !== gap && i !== (gap + 1) % m) {
      const a = (i / m) * TAU + rot;
      orb(s, x + dcos(a) * 3, y + dsin(a) * 3, b.z - 8, dcos(a) * 7.5, dsin(a) * 5.2, -speed, 0.8);
    }
  s.events.push({ t: 'orb' });
}
function sweep(s: State, every: number) {
  const b = s.boss!,
    axis = rand(s.rng) < 0.5 ? 'x' : 'y';
  b.nextBand = every;
  s.bands.push({ id: s.nextId++, axis, pos: axis === 'x' ? s.ship.x : s.ship.y, half: 2.7, t: -1.15, hit: false, spin: 0, len: 0.3 });
  s.events.push({ t: 'bandWarn' });
}

/** LEVEL 1. Plates turn around it. Then it opens to spit seeds, which must not escape. */
function krust(s: State, b: Boss, dt: number) {
  b.nextOrbs -= dt;
  b.nextBand -= dt;
  if (b.phase === 1)
    for (const f of s.foes)
      if (f.type === 'node') {
        const a = b.t * 0.55 + f.id * (TAU / 4);
        f.x = dcos(a) * 10;
        f.y = 1 + dsin(a) * 9;
      }
  if (b.nextOrbs <= 0) {
    if (b.phase === 1) {
      b.nextOrbs = 3;
      fan(s, b, 0, 1, [-8, 0, 8], 26);
    } else if (b.breath > 0) b.nextOrbs = 0.2;
    else {
      b.nextOrbs = 1.15;
      ring(s, b, 0, 1, 7, 26);
      if (s.foes.filter(f => f.type === 'seed').length < 2)
        for (const x of [-1, 1])
          foe(s, 'seed', x * 3, 1, b.z - 7, { ax: x * range(s.rng, 5, 11), ay: range(s.rng, -4, 7), az: 26, cd: 330 });
    }
  }
  if (b.nextBand <= 0) sweep(s, b.phase === 1 ? 6.5 : 5.5);
}
/** LEVEL 2. Cut the feeders, strike as it inhales, then finish it while the walls close in. */
function tide(s: State, b: Boss, dt: number) {
  b.nextOrbs -= dt;
  b.nextBand -= dt;
  if (b.nextOrbs <= 0) {
    if (b.phase === 1) {
      b.nextOrbs = 3.4;
      fan(s, b, 0, 1, [-9, 0, 9], 30);
    } else if (b.breath < 0) {
      b.nextOrbs = b.phase === 2 ? 0.62 : 0.5;
      ring(s, b, 0, 1, 9, 31);
    } else b.nextOrbs = 0.2;
  }
  if (b.nextBand <= 0) sweep(s, b.phase === 1 ? 5.2 : b.phase === 2 ? 6.4 : 3.6);
}
/** SQUAD. The core shows only while both gates are down, and they stand on opposite sides: one pilot for each. */
const GATES = [
  [-20, 2],
  [20, 2],
] as const;
const GATE_REST = 10;
function gates(s: State, b: Boss, dt: number) {
  const shut = guarded(s),
    was = b.breath;
  if (shut) b.gate = GATE_REST;
  else if ((b.gate -= dt) <= 0) {
    const link = s.nextId++;
    for (const [x, y] of GATES) foe(s, 'node', x, y, b.z - 9, { fixed: true, hp: 620, max: 620, link });
  }
  b.breath = guarded(s) ? -1 : 1;
  if (was !== b.breath) s.events.push({ t: b.breath > 0 ? 'inhale' : 'exhale' });
  b.open += ((b.breath > 0 ? 1 : 0) - b.open) * Math.min(1, 3.2 * dt);
  if (b.phase === 3) b.squeeze = Math.min(1, b.squeeze + dt / 40);
}
function gemini(s: State, b: Boss, dt: number) {
  b.nextOrbs -= dt;
  b.nextBand -= dt;
  if (b.nextOrbs <= 0) {
    if (b.phase === 1) {
      b.nextOrbs = 2.6;
      for (const x of [-8, 8]) fan(s, b, x, 1, [-6, 6], 28);
    } else {
      b.nextOrbs = b.breath < 0 ? 1.5 : 1.1;
      ring(s, b, b.t % 3 < 1.5 ? -8 : 8, 1, 7, 28);
    }
  }
  if (b.nextBand > 0) return;
  if (b.phase < 3) return sweep(s, 5.4);
  turning(s, b, 7);
}
/** LEVEL 4. A dark weight on three chains. Once they are cut it swings, and everything right under it is crushed. */
function anchor(s: State, b: Boss, core: Foe, dt: number) {
  b.nextOrbs -= dt;
  b.nextBand -= dt;
  if (b.phase > 1) {
    const a = b.t * (b.phase === 2 ? 0.62 : 0.9),
      x = dsin(a) * 13;
    core.x = x;
    core.y = 3 - 7 * dcos(a) * dcos(a);
  }
  if (b.nextOrbs <= 0) {
    if (b.phase === 1) {
      b.nextOrbs = 2.8;
      fan(s, b, 0, 1, [-10, -3, 3, 10], 29);
    } else if (b.breath < 0) {
      b.nextOrbs = b.phase === 2 ? 0.85 : 0.65;
      ring(s, b, core.x, core.y, 8, 29);
    } else b.nextOrbs = 0.3;
  }
  if (b.nextBand > 0) return;
  if (b.phase === 1) return sweep(s, 5.4);
  // the lane under the weight, a little ahead of its swing
  b.nextBand = b.phase === 2 ? 4.4 : 3.2;
  s.bands.push({ id: s.nextId++, axis: 'x', pos: core.x, half: 3.6, t: -1.15, hit: false, spin: 0, len: 0.4 });
  s.events.push({ t: 'bandWarn' });
}
/** LEVEL 5. Plates of new bone turn around it and grow back one at a time. It is open while at most two are standing. */
const plate = (b: Boss, i: number): [number, number] => {
  const a = b.t * 0.4 + (i / 6) * TAU;
  return [dcos(a) * 12, 1 + dsin(a) * 10];
};
function regrow(s: State, b: Boss, dt: number) {
  const up = s.foes.filter(f => f.type === 'node' && f.hp > 0),
    was = b.breath;
  if ((b.gate -= dt) <= 0) {
    b.gate = b.phase === 2 ? 4 : 3.2;
    const slot = [0, 1, 2, 3, 4, 5].find(i => !up.some(f => f.cluster === i));
    if (slot !== undefined && up.length < 4) {
      const [x, y] = plate(b, slot);
      foe(s, 'node', x, y, b.z - 5, { fixed: true, hp: 240, max: 240, cluster: slot });
      up.length++;
    }
  }
  b.breath = up.length > 2 ? -1 : 1;
  if (was < 1 && b.breath > 0) b.gate = b.phase === 2 ? 6.5 : 5.5; // time to strike
  if (was !== b.breath) s.events.push({ t: b.breath > 0 ? 'inhale' : 'exhale' });
  b.open += ((b.breath > 0 ? 1 : 0) - b.open) * Math.min(1, 3.2 * dt);
  if (b.phase === 3) b.squeeze = Math.min(1, b.squeeze + dt / 40);
}
function rampart(s: State, b: Boss, dt: number) {
  b.nextOrbs -= dt;
  b.nextBand -= dt;
  for (const f of s.foes) if (f.type === 'node') [f.x, f.y] = plate(b, f.cluster);
  if (b.nextOrbs <= 0) {
    b.nextOrbs = b.phase === 1 ? 2.8 : b.breath < 0 ? 1 : 1.6;
    if (b.phase === 1) fan(s, b, 0, 1, [-8, 0, 8], 29);
    else ring(s, b, 0, 1, 8, 29);
  }
  if (b.nextBand > 0) return;
  // a gate of two falling walls: the safe place is between them
  b.nextBand = b.phase === 3 ? 4.6 : 5.8;
  const x = Math.max(-9, Math.min(9, s.ship.x + range(s.rng, -4, 4)));
  for (const d of [-7, 7]) s.bands.push({ id: s.nextId++, axis: 'x', pos: x + d, half: 3, t: -1.3, hit: false, spin: 0, len: 0.4 });
  s.events.push({ t: 'bandWarn' });
}
/** LEVEL 3. Three linked minds, then a boss that jumps between seats among echoes, then turning lightning. */
function staticMind(s: State, b: Boss, core: Foe, dt: number) {
  b.nextOrbs -= dt;
  b.nextBand -= dt;
  if (b.phase === 2 && b.breath > 0 && b.open < 0.08 && !s.foes.some(f => f.type === 'echo' && f.hp > 0)) {
    const seat = Math.floor(rand(s.rng) * 4),
      hold = 6.4 * 0.95;
    core.x = SEATS[seat][0];
    core.y = SEATS[seat][1];
    core.px = core.x;
    core.py = core.y;
    s.events.push({ t: 'blink', x: core.x, y: core.y, z: core.z });
    SEATS.forEach(([x, y], i) => {
      if (i !== seat && i !== (seat + 2) % 4) foe(s, 'echo', x, y, b.z - 5, { fixed: true, cd: Math.round(hold * 60) });
    });
  }
  if (b.nextOrbs <= 0) {
    if (b.phase === 1) {
      b.nextOrbs = 3;
      fan(s, b, 0, 1, [-9, -3, 3, 9], 31);
    } else if (b.phase === 2) {
      if (b.breath < 0) {
        b.nextOrbs = 0.7;
        ring(s, b, core.x, core.y, 8, 32);
      } else {
        b.nextOrbs = 1.8;
        for (const f of s.foes) if (f.type === 'echo') fan(s, b, f.x, f.y, [0], 28);
      }
    } else {
      b.nextOrbs = b.breath < 0 ? 0.9 : 0.3;
      if (b.breath < 0) ring(s, b, 0, 1, 7, 30);
    }
  }
  if (b.nextBand > 0) return;
  if (b.phase < 3) {
    sweep(s, b.phase === 1 ? 4.6 : 5.6);
    return;
  }
  turning(s, b, 6.2);
}
/** A cross of lightning that turns. */
function turning(s: State, b: Boss, every: number) {
  b.nextBand = every;
  const ang = rand(s.rng) * TAU,
    spin = rand(s.rng) < 0.5 ? 0.75 : -0.75;
  for (const a of [0, TAU / 4])
    s.bands.push({ id: s.nextId++, axis: 'spoke', pos: ang + a, half: 0.9, t: -1.3, hit: false, spin, len: 3.4 });
  s.events.push({ t: 'bandWarn' });
}
function supplies(s: State, b: Boss, k: number, dt: number) {
  const n = b.phase,
    p = s.ship;
  b.nextEnergy -= dt;
  if (b.nextEnergy <= 0) {
    b.nextEnergy = n === 3 ? 6 : 13;
    for (let i = 0; i < (n === 3 ? 6 : 4); i++) pickup(s, 'energy', range(s.rng, -11, 11), range(s.rng, -6, 7), p.z + 30 + i * 2);
    if (rand(s.rng) < 0.55) pickup(s, 'repair', range(s.rng, -9, 9), range(s.rng, -5, 6), p.z + 34);
  }
  const growth = bent(s, 'split');
  if (
    (b.kind !== 'krust' || growth > 0) &&
    (n < 3 || growth > 0) &&
    b.t > 6 &&
    !s.foes.some(f => f.type === 'mini' && f.hp > 0) &&
    rand(s.rng) < (0.006 + 0.02 * growth) * k
  )
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      foe(s, 'mini', dcos(a) * 4, dsin(a) * 4, b.z - 6, { ax: dcos(a) * 9, ay: dsin(a) * 5.5, az: 22, cd: 120 + i * 30 });
    }
}
