/** Dose Vision must never promise something the shot does not do. */
import { describe, expect, it } from 'vitest';
import { coverage, energyAt, energyShare, kinder, rangeBand, rate, trace } from '../src/sim/beam';
import { createBot } from '../src/sim/bot';
import { createRun, fire, hashState, step, VISION } from '../src/sim/step';
import { IDLE, type Input, type State } from '../src/sim/types';
import { WEAPONS } from '../src/sim/weapons';

const press = (o: Partial<Input>): Input => ({ ...IDLE, ...o });
/** Many real combat situations, on every level. */
function* moments(every = 97): Generator<State> {
  for (const level of [0, 1, 2, 3, 4]) {
    const s = createRun({ level, seed: 4 }),
      b = createBot(0.8, 3);
    while (s.outcome === 'playing' && s.tick < 13000) {
      step(s, b(s));
      if (s.tick % every === 0 && s.outcome === 'playing') yield s;
    }
  }
}

describe('prediction and damage are one calculation', () => {
  for (const [w, W] of WEAPONS.entries())
    it(`${W.name}: what is shown is what happens`, () => {
      let tumors = 0,
        cells = 0;
      for (const live of moments(w === 1 ? 31 : 97)) {
        const s = structuredClone(live);
        s.weapon = w;
        const shown = trace(s),
          foes = new Map(s.foes.map(f => [f.id, f.hp])),
          tissue = new Map(s.cells.map(c => [c.id, c.hp])),
          loss = new Map(shown.tumor.map(h => [h.foe.id, h.loss])),
          harm = new Map(shown.healthy.map(h => [h.cell.id, h.loss])),
          all = [...s.foes],
          healthy = [...s.cells];
        fire(s);
        for (const f of all.filter(f => foes.has(f.id) && f.type !== 'core')) {
          // a dying tumor can take its link partners with it, and nothing goes below zero twice
          const now = foes.get(f.id)! - f.hp,
            said = loss.get(f.id) ?? 0;
          if (f.link < 0 && f.hp > 0) expect(now).toBeCloseTo(said, 9);
          else if (f.link < 0) expect(said).toBeGreaterThanOrEqual(foes.get(f.id)!);
          if (said > 0) tumors++;
        }
        for (const c of healthy) {
          expect(tissue.get(c.id)! - c.hp).toBeCloseTo(harm.get(c.id) ?? 0, 9);
          if (harm.has(c.id)) cells++;
        }
      }
      expect(tumors).toBeGreaterThan(50);
      if (w !== 1) expect(cells).toBeGreaterThan(0);
    });
  it('looking changes nothing', () => {
    for (const s of moments(301)) {
      const before = hashState(s);
      for (const w of [0, 1, 2, 3]) trace(s, w);
      expect(hashState(s)).toBe(before);
      const k = kinder(s, trace(s));
      expect(k).toBeLessThan(s.unlocked);
    }
  });
  it('the drawn curve is the one that sets the damage, and each beam has its own shape', () => {
    const s = createRun({ level: 1, seed: 1 }),
      at = (w: number, d: number) => energyAt({ ...trace(s, w), reach: 30 * 0.45, target: 30 }, d);
    expect(at(0, 20)).toBeGreaterThan(at(0, 80)); // photon: fades but goes on
    expect(at(0, 80)).toBeGreaterThan(0.3);
    expect(at(1, 5)).toBeGreaterThan(0.9); // electron: full at the surface, then nothing
    expect(at(1, 34)).toBe(0);
    expect(at(2, 30)).toBeGreaterThan(at(2, 5) * 3); // proton: peaks, then stops
    expect(at(2, 40)).toBe(0);
    expect(at(3, 30)).toBeGreaterThan(at(3, 5) * 5); // carbon: sharper, with a small tail
    expect(at(3, 40)).toBeGreaterThan(0);
  });
});

describe('green, yellow and red', () => {
  it('green never hides harm: no healthy loss, and the tumor really gets hit', () => {
    const seen = { good: 0, check: 0, risk: 0 };
    for (const s of moments(41))
      for (const w of [0, 1, 2, 3]) {
        const q = trace(s, w),
          r = rate(q),
          harm = q.healthy.reduce((n, h) => n + h.loss, 0);
        seen[r.verdict]++;
        if (r.verdict === 'good') {
          expect(harm).toBe(0);
          expect(q.tumor.length).toBeGreaterThan(0);
        }
        if (q.healthy.some(h => h.loss >= h.cell.hp)) expect(r.verdict).toBe('risk');
        expect(r.verdict === 'good').toBe(r.why === '');
      }
    expect(Math.min(seen.good, seen.check, seen.risk)).toBeGreaterThan(20);
  });
  it('only beams that stop have a range band, and it grows with range', () => {
    const s = createRun({ level: 1, seed: 1 }),
      q = (w: number, end: number) => rangeBand({ ...trace(s, w), end, reach: end * 0.45 })!;
    expect([rangeBand(trace(s, 0)), rangeBand(trace(s, 1))]).toEqual([null, null]);
    const [a, b] = [q(2, 20), q(2, 80)];
    expect((a[0] + a[1]) / 2).toBeCloseTo(20, 9);
    expect(b[1] - b[0]).toBeGreaterThan((a[1] - a[0]) * 1.8);
  });
  it('one Bragg peak covers a small target and only part of a large one', () => {
    const s = createRun({ level: 1, seed: 1 }),
      q = { ...trace(s, 2), reach: 40 * 0.45, target: 40, end: 40 },
      hit = (r: number) => coverage(q, { at: 40, foe: { r } } as never);
    expect(hit(1)).toBe(1);
    expect(hit(8)).toBeLessThan(0.6);
    expect(hit(8)).toBeGreaterThan(0.1);
  });
  it('energy rises more slowly than range', () => {
    expect(energyShare(95 * 0.45, Math.pow)).toBeCloseTo(1, 9);
    expect(energyShare(95 * 0.225, Math.pow)).toBeCloseTo(0.676, 2);
  });
});
describe('Dose Vision is limited', () => {
  it('lasts six seconds, then recharges for twelve', () => {
    const s = createRun({ level: 0, seed: 1 });
    s.ship.inv = 1e9;
    step(s, press({ vision: true }));
    let on = 0;
    while (s.vision > 0) {
      step(s, IDLE);
      on++;
    }
    expect(on).toBe(VISION.on);
    expect(on / 60).toBe(6);
    step(s, press({ vision: true }));
    expect(s.vision).toBe(0);
    let wait = 1;
    while (s.visionCd > 0) {
      step(s, IDLE);
      wait++;
    }
    expect(wait / 60).toBe(12);
    step(s, press({ vision: true }));
    expect(s.vision).toBeGreaterThan(0);
    expect(s.stats.visions).toBe(2);
  });
  it('a second press closes it, and it still recharges', () => {
    const s = createRun({ level: 0, seed: 1 });
    step(s, press({ vision: true }));
    for (let i = 0; i < 30; i++) step(s, IDLE);
    step(s, press({ vision: true }));
    step(s, IDLE);
    expect(s.vision).toBe(0);
    expect(s.visionCd).toBeGreaterThan(700);
  });
  it('action goes on: the ship still flies and fires at three quarters speed', () => {
    const a = createRun({ level: 0, seed: 1 }),
      b = createRun({ level: 0, seed: 1 });
    for (let i = 0; i < 300; i++) {
      step(a, press({ fire: true }));
      step(b, press({ fire: true, vision: i === 0 }));
    }
    expect(b.time / a.time).toBeCloseTo(VISION.pace, 1);
    expect(b.stats.shots).toBeGreaterThan(30);
  });
  it('the peak can be moved by hand: +2 is the centre, too far spares the target', () => {
    let tried = 0;
    for (const live of moments(53)) {
      const target = live.foes.find(f => f.id === live.lock);
      if (!target || live.lockCrit || target.z - live.ship.z > 90) continue;
      const s = structuredClone(live),
        on = (depth: number) => {
          Object.assign(s, { vision: 10, depth, weapon: 2 });
          return trace(s).tumor.find(h => h.foe.id === s.lock)!;
        };
      expect(on(2).crit).toBe(true);
      expect(on(2).effect).toBeGreaterThan(0.95);
      expect(on(6)?.effect ?? 0).toBeLessThan(0.7);
      if (++tried > 20) break;
    }
    expect(tried).toBeGreaterThan(5);
  });
});

describe('thumbs', () => {
  it('a resting stick holds the ship still while the view turns, and half a push is slower than a full one', () => {
    const fly = (mx: number) => {
      const s = createRun({ level: 0, seed: 1 });
      for (let i = 0; i < 25; i++) step(s, press({ stick: true, mx, ax: 600 }));
      return s.ship.x;
    };
    expect(fly(0)).toBe(0);
    expect(fly(0.4)).toBeGreaterThan(1);
    expect(fly(1)).toBeGreaterThan(fly(0.4) * 1.5);
  });
  it('no radiation without FIRE, whatever else is pressed', () => {
    const s = createRun({ level: 1, seed: 1 });
    s.ship.inv = 1e9;
    for (let i = 0; i < 3000; i++)
      step(
        s,
        press({
          stick: true,
          mx: (i % 200) / 100 - 1,
          my: 0.5,
          ax: (i % 900) - 450,
          weapon: ((i >> 6) % 4) as 0,
          vision: i % 90 === 0,
          dash: i % 70 === 0,
        }),
      );
    expect(s.stats.shots).toBe(0);
    expect(s.dose).toBe(s.doseMax);
  });
});
