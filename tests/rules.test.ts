import { expect, it } from 'vitest';
import { createBot } from '../src/sim/bot';
import { rng, rand } from '../src/sim/rng';
import { hitShip, hurtFoe, kill, lose, MULTS, STEPS } from '../src/sim/core';
import { createRun, finalScore, hashState, replay, step } from '../src/sim/step';
import { LEVELS } from '../src/content/campaign';
import { IDLE, STANDARD, type Foe, type Input, type SimEvent, type State } from '../src/sim/types';

/** An empty stretch of vessel with one enemy straight ahead of the reticle. */
function arena(o: Partial<Foe> = {}, weapon = 0): State {
  const s = createRun({ level: 1, seed: 7 });
  s.cursor = 1e6;
  s.unlocked = 4;
  s.weapon = weapon as State['weapon'];
  s.bend = 0;
  s.foes = [
    {
      id: 900,
      type: 'drifter',
      x: 0,
      y: 0,
      z: 30,
      px: 0,
      py: 0,
      pz: 30,
      hp: 100,
      max: 100,
      r: 2,
      t: 9,
      ax: 0,
      ay: 0,
      az: 30,
      fixed: false,
      mode: 'fly',
      cd: 1e6,
      flash: 0,
      cluster: -1,
      shield: false,
      seed: 0.5,
      link: -1,
      counted: true,
      by: -1,
      at: 0,
      ...o,
    },
  ];
  return s;
}
const aimAt = (s: State): Input => {
  const f = s.foes[0],
    c = { x: s.ship.x * 0.8, y: s.ship.y * 0.8 + 2.7, z: s.ship.z - 9.5 },
    d = f.z - c.z;
  return { ...IDLE, ax: Math.round(((f.x - c.x) / d) * 1000), ay: Math.round(((f.y - c.y) / d) * 1000), fire: true };
};
const run = (s: State, n: number, i: (s: State) => Input = () => IDLE) => {
  const ev: SimEvent[] = [];
  for (let t = 0; t < n && s.outcome === 'playing'; t++) {
    step(s, i(s));
    ev.push(...s.events);
  }
  return ev;
};
const cell = (z: number) => ({ id: 901, x: 0, y: 0, z, r: 1.2, hp: 60, cluster: -1, flash: 0, hurt: false });

it.each([0, 1, 2, 3])('weapon %i can kill what the reticle is on', w => {
  const s = arena({ z: 24, az: 24 }, w),
    ev = run(s, 260, q => (q.foes.length ? aimAt(q) : IDLE));
  expect(ev.some(e => e.t === 'kill')).toBe(true);
  expect(s.score).toBeGreaterThan(0);
});
it('ARC cannot reach a distant enemy, HELIOS can', () => {
  const far = { z: 50, az: 50 };
  expect(run(arena(far, 1), 120, q => (q.foes.length ? aimAt(q) : IDLE)).some(e => e.t === 'kill')).toBe(false);
  expect(run(arena(far, 0), 120, q => (q.foes.length ? aimAt(q) : IDLE)).some(e => e.t === 'kill')).toBe(true);
});
it('a proton spares a healthy cell in front better than a photon', () => {
  const left = [0, 2].map(w => {
    const s = arena({ hp: 1e6, max: 1e6, z: 34, az: 34 }, w);
    s.cells = [cell(16)];
    run(s, 20, q => {
      q.cells.forEach(c => {
        c.z = q.ship.z + 14;
        const f = q.foes[0];
        if (f) {
          c.x = q.ship.x + (f.x - q.ship.x) * 0.41;
          c.y = q.ship.y + (f.y - q.ship.y) * 0.41;
        }
      });
      return aimAt(q);
    });
    return s.cells[0]?.hp ?? 0;
  });
  expect(left[0]).toBeLessThan(60);
  expect(left[1]).toBeGreaterThan(left[0]);
});
it('hurting a healthy cell breaks the chain', () => {
  const s = arena({ hp: 1e6, max: 1e6 });
  s.chain = 25;
  s.chainT = 5;
  s.mult = 8;
  s.cells = [cell(14)];
  const ev = run(s, 40, q => {
    if (q.cells[0]) {
      q.cells[0].z = q.ship.z + 13;
      const f = q.foes[0];
      q.cells[0].x = q.ship.x + (f.x - q.ship.x) * 0.43;
      q.cells[0].y = q.ship.y + (f.y - q.ship.y) * 0.43;
    }
    return aimAt(q);
  });
  expect(ev.some(e => e.t === 'chainBreak')).toBe(true);
  expect(s.mult).toBeLessThan(8);
});
it('the multiplier climbs with clean kills and fades with time', () => {
  const s = arena();
  for (let i = 0; i < STEPS[2]; i++) {
    s.foes.push({ ...s.foes[0], id: 1000 + i, hp: 1 });
    hurtFoe(s, s.foes[s.foes.length - 1], 50, 0, false);
  }
  expect(s.mult).toBe(MULTS[2]);
  run(s, 60 * 14);
  expect(s.mult).toBeLessThan(MULTS[2]);
});
it('dark cores resist everything but HADRON until Overcharge', () => {
  const loss = (w: number, surge: number) => {
    const s = arena({ type: 'dark', shield: true, hp: 1000, max: 1000 });
    s.surge = surge;
    hurtFoe(s, s.foes[0], 100, w, false);
    return 1000 - s.foes[0].hp;
  };
  expect(loss(3, 0)).toBeGreaterThan(loss(0, 0) * 1.8);
  expect(loss(0, 5)).toBeGreaterThan(loss(0, 0) * 1.8);
});
it('a hit gives a moment of safety', () => {
  const s = arena();
  hitShip(s, 10);
  const h = s.ship.hull;
  hitShip(s, 10);
  expect(s.ship.hull).toBe(h);
});
it('losing all hull ends the run and a checkpoint retry keeps score at a cost', () => {
  const s = arena();
  s.score = 5000;
  s.ship.hull = 1;
  s.ship.inv = 0;
  hitShip(s, 50);
  run(s, 2);
  expect(s.outcome).toBe('lost');
  s.section = 2;
  s.mark = { score: 5000, tissue: 100, goal: 0, stats: { ...s.stats } };
  s.score = 9000;
  const r = createRun({ level: 1, seed: 2, from: 2, carry: s });
  expect(r.section).toBe(2);
  expect(r.score).toBe(5000);
  expect(r.stats.retries).toBe(1);
  expect(r.unlocked).toBe(4);
  const w = (n: number) => {
    const q = createRun({ level: 1, seed: 3 });
    q.score = 100000;
    q.stats.retries = n;
    return finalScore(q).total;
  };
  expect(w(1)).toBeLessThan(w(0));
});
it('waiting at the boss stops paying', () => {
  const s = createRun({ level: 1, from: 3 }),
    b = createBot(1, 1, 1);
  run(s, 60 * 110, b);
  const a = s.score;
  run(s, 60 * 20, b);
  expect(s.score).toBe(a);
});
it('Focus slows the world, then runs out', () => {
  const a = arena(),
    b = arena();
  run(a, 60);
  run(b, 60, () => ({ ...IDLE, focus: true }));
  expect(b.ship.z).toBeLessThan(a.ship.z);
  run(b, 600, () => ({ ...IDLE, focus: true }));
  expect(b.focus).toBeLessThan(0.2);
});
it.each([
  [0, 1, 1],
  [0, 0.4, 2],
  [1, 1, 1],
  [1, 0.7, 2],
  [2, 1, 1],
  [2, 0.8, 2],
])('level %i can be won by a pilot of skill %f', (level, k, seed) => {
  const s = createRun({ level, seed }),
    ev = run(s, 60 * 420, createBot(k, seed)),
    n = LEVELS[level].phases;
  expect(s.outcome).toBe('won');
  expect(s.time).toBeGreaterThan(110);
  expect(s.time).toBeLessThan(360);
  expect(ev.filter(e => e.t === 'phase').map(e => (e as { n: number }).n)).toEqual([2, 3].slice(0, n - 1));
});
it('each level is harder than the last for the same pilot', () => {
  const hits = [0, 1, 2, 3, 4].map(level =>
    [1, 2, 3].reduce((n, seed) => {
      const s = createRun({ level, seed, mods: { ...STANDARD, hull: 1e5, dose: 9 } });
      run(s, 60 * 420, createBot(0.4, seed));
      return n + s.stats.hits;
    }, 0),
  );
  expect(hits[2]).toBeGreaterThan(hits[1]);
  expect(hits[1]).toBeGreaterThanOrEqual(hits[0]);
});
it.each([0, 1, 2, 3, 4])('doing nothing on level %i loses', level => {
  const s = createRun({ level });
  run(s, 60 * 400);
  expect(s.outcome).toBe('lost');
});
it('the same input gives exactly the same run', () => {
  const s = createRun({ level: 2, seed: 4 }),
    b = createBot(0.6, 9),
    log: Input[] = [];
  run(s, 60 * 90, q => {
    const i = b(q);
    log.push(i);
    return i;
  });
  expect(hashState(replay(createRun({ level: 2, seed: 4 }), log))).toBe(hashState(s));
  expect(hashState(replay(createRun({ level: 2, seed: 5 }), log))).not.toBe(hashState(s));
});

// ---------- losing ----------
it('hull at zero loses', () => {
  const s = arena();
  s.ship.inv = 0;
  hitShip(s, 500);
  expect([s.outcome, s.why]).toEqual(['lost', 'hull']);
});
it('killing too many healthy cells loses', () => {
  const s = arena({ hp: 1e6, max: 1e6 });
  s.tissue = 4;
  s.cells = [{ ...cell(14), hp: 1 }];
  run(s, 60, q => {
    if (q.cells[0]) {
      q.cells[0].z = q.ship.z + 13;
      const f = q.foes[0];
      q.cells[0].x = q.ship.x + (f.x - q.ship.x) * 0.43;
      q.cells[0].y = q.ship.y + (f.y - q.ship.y) * 0.43;
    }
    return aimAt(q);
  });
  expect([s.outcome, s.why]).toEqual(['lost', 'tissue']);
});
it('spending the whole dose budget loses, and a miss costs double', () => {
  const miss = arena(),
    hit = arena({ hp: 1e6, max: 1e6 });
  miss.foes = [];
  run(miss, 1, () => ({ ...IDLE, fire: true }));
  run(hit, 1, aimAt);
  expect(miss.doseMax - miss.dose).toBe(2 * (hit.doseMax - hit.dose));
  miss.dose = 3;
  run(miss, 120, () => ({ ...IDLE, fire: true }));
  expect([miss.outcome, miss.why]).toEqual(['lost', 'dose']);
});
it('winning with the last shot counts as a win, not as dose lost', () => {
  const s = arena();
  s.boss = {
    kind: 'tide',
    phase: 3,
    t: 1,
    hp: 0,
    max: 1,
    z: 60,
    breath: 0,
    open: 1,
    dying: 1,
    nextBand: 9,
    nextOrbs: 9,
    nextEnergy: 9,
    gate: 0,
    squeeze: 0,
  };
  lose(s, 'dose');
  expect(s.outcome).toBe('playing');
});
it('seeds that get away fail the Skin mission', () => {
  const s = createRun({ level: 0 });
  s.cursor = 1e6;
  for (let i = 0; i < 8; i++) s.foes.push({ ...arena({ type: 'seed', mode: 'flee', az: 80, z: 80, ay: 0 }).foes[0], id: 100 + i });
  run(s, 120);
  expect([s.goal, s.why]).toEqual([8, 'goal']);
});
it('clusters left behind fail the Lung mission', () => {
  const s = arena();
  s.foes = [];
  s.clusters = [0, 1, 2, 3].map(id => ({ id, z: 5, x: 0, y: 0, done: false }));
  run(s, 120);
  expect([s.goal, s.why]).toEqual([4, 'goal']);
});
it('the seizure rises, falls with kills, and fails the Brain mission at 100', () => {
  const s = createRun({ level: 2 });
  s.cursor = 1e6;
  run(s, 300);
  const a = s.goal;
  expect(a).toBeGreaterThan(3);
  s.foes.push({ ...arena().foes[0] });
  kill(s, s.foes[0], false);
  expect(s.goal).toBeLessThan(a);
  s.goal = 99.9;
  run(s, 60);
  expect([s.outcome, s.why]).toEqual(['lost', 'goal']);
});

// ---------- new mechanics ----------
it('linked enemies wake up unless all go down together', () => {
  const s = arena({ type: 'twin', link: 5, hp: 50 });
  s.foes.push({ ...s.foes[0], id: 901, x: 5 });
  hurtFoe(s, s.foes[0], 99, 0, false);
  expect(s.foes[0].mode).toBe('down');
  expect(s.stats.kills).toBe(0);
  run(s, 300);
  expect(s.foes[0].mode).not.toBe('down');
  hurtFoe(s, s.foes[0], 999, 0, false);
  hurtFoe(s, s.foes[1], 999, 0, false);
  expect(s.stats.kills).toBe(2);
});
it('a shell shrugs off all but center hits', () => {
  const loss = (crit: boolean) => {
    const s = arena({ type: 'crust', hp: 1000, max: 1000 });
    hurtFoe(s, s.foes[0], 100, 0, crit);
    return 1000 - s.foes[0].hp;
  };
  expect(loss(true)).toBeGreaterThan(loss(false) * 4);
});
it('a lightning bolt hurts only while it is lit', () => {
  const shot = (time: number) => {
    const s = createRun({ level: 2 });
    s.cursor = 1e6;
    s.ship.inv = 0;
    s.time = time;
    s.bars = [{ id: 1, kind: 'bolt', z: s.ship.z + 1, ang: 0, off: 0, half: 2, spin: 0, period: 10, on: true, done: false }];
    run(s, 10);
    return s.stats.hits;
  };
  expect(shot(1)).toBe(1);
  expect(shot(7)).toBe(0);
});

// ---------- scoring ----------
it('stars need a win, healthy tissue and a score', () => {
  const s = createRun({ level: 0 });
  s.outcome = 'won';
  expect(finalScore(s).stars).toBe(2);
  s.score = 200000;
  expect(finalScore(s).stars).toBe(3);
  s.stats.cellsTotal = 10;
  s.stats.cellsLost = 3;
  expect(finalScore(s).stars).toBe(2);
  s.outcome = 'lost';
  expect(finalScore(s).stars).toBe(0);
});
it('unspent dose and saved tissue raise the score', () => {
  const total = (f: (s: State) => void) => {
      const s = createRun({ level: 0 });
      s.outcome = 'won';
      s.stats.cellsTotal = 10;
      f(s);
      return finalScore(s).total;
    },
    base = total(() => {});
  expect(
    total(s => {
      s.dose /= 2;
    }),
  ).toBeLessThan(base);
  expect(
    total(s => {
      s.stats.cellsLost = 2;
    }),
  ).toBeLessThan(base);
});
it('retrying a checkpoint again and again never adds points', () => {
  let s = createRun({ level: 1 });
  run(s, 60 * 90, createBot(1, 1));
  const mark = s.mark!.score;
  for (let i = 0; i < 3; i++) {
    s.outcome = 'lost';
    s = createRun({ level: 1, seed: i + 2, from: s.section, carry: s });
    expect(s.score).toBe(mark);
    run(s, 600, createBot(1, 1));
  }
});
it('random input never corrupts the state', () => {
  const r = rng(77);
  for (let k = 0; k < 6; k++) {
    const s = createRun({ level: k % 3, seed: k, from: k % 3 });
    run(s, 2400, () => ({
      ax: Math.floor(rand(r) * 3000 - 1500),
      ay: Math.floor(rand(r) * 2000 - 1000),
      mx: Math.floor(rand(r) * 201 - 100) / 100,
      my: Math.floor(rand(r) * 201 - 100) / 100,
      fire: rand(r) < 0.8,
      focus: rand(r) < 0.2,
      dash: rand(r) < 0.05,
      weapon: (Math.floor(rand(r) * 5) - 1) as 0,
      wheel: Math.floor(rand(r) * 3) - 1,
      assist: rand(r) < 0.5,
      vision: rand(r) < 0.02,
      stick: rand(r) < 0.5,
    }));
    for (const v of [s.score, s.ship.x, s.ship.y, s.ship.z, s.ship.hull, s.tissue, s.energy, s.dose, s.goal, s.focus])
      expect(Number.isFinite(v)).toBe(true);
    expect(s.tissue).toBeLessThanOrEqual(100);
    expect(s.foes.length).toBeLessThan(120);
  }
});
