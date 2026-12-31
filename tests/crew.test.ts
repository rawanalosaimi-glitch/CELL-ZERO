/** The squad room and its prediction, over a simulated network with delay, jitter and a broken line. No browser, no server. */
import { expect, it } from 'vitest';
import { Crew, GRACE, HOLD, kitOf, modsOfKit, replaySquad, TURN } from '../src/game/crew';
import { pack } from '../src/game/tape';
import { wingman } from '../src/sim/bot';
import { hashState } from '../src/sim/step';
import { createSquad, stepSquad, take } from '../src/sim/squad';
import { IDLE, type Input, type State } from '../src/sim/types';
import { unpack } from '../src/game/tape';

const KIT = kitOf({ arms: [2, 1, 1, 1] });
const room = (n: number) => {
  const c = new Crew();
  for (let k = 0; k < n; k++) c.join('p' + k, 'Pilot ' + k, KIT);
  for (let k = 0; k < n; k++) c.ready(k, true, KIT, 7, 0);
  return c;
};
it('needs two pilots, all ready, and has four seats', () => {
  const c = new Crew();
  expect(c.join('a', 'A', KIT)).toBe(0);
  expect(c.ready(0, true, KIT, 1, 0)).toBe(false);
  for (const id of ['b', 'c', 'd']) c.join(id, id, KIT);
  expect(c.join('e', 'E', KIT)).toBe(-1);
  expect(c.join('b', 'B again', KIT)).toBe(1);
  expect([0, 1, 2].map(n => c.ready(n, true, KIT, 1, 0))).toEqual([false, false, false]);
  expect(c.ready(3, true, KIT, 1, 0)).toBe(true);
  expect(c.join('f', 'F', KIT)).toBe(-1);
});
it('a kit from the network is cut to what the game knows', () => {
  expect(kitOf({ ship: 99, arms: [9, -1, 2.5, 3], first: 'x', hull: 1e9 })).toEqual({ ship: 0, paint: 0, arms: [1, 1, 1, 3], first: 0 });
  expect(kitOf(null).arms).toEqual([1, 1, 1, 1]);
});
it('pilots on slow, uneven lines all fly the mission the server judges', () => {
  const N = 3,
    c = room(N),
    pilots = Array.from({ length: N }, (_, k) => ({
      s: createSquad(7, Array(N).fill(modsOfKit(KIT))),
      fly: wingman(0.8, k + 1),
      delay: [30, 90, 160][k],
      mine: [] as Input[],
    })),
    toServer: { at: number; n: number; from: number; b: Uint8Array }[] = [],
    toPilot: { at: number; n: number; from: number; b: Uint8Array }[] = [];
  let seen = 0;
  const start = c.startAt;
  for (let now = start; now < start + 420_000 && pilots.some(p => p.s.outcome === 'playing'); now += 1000 / 60) {
    const tick = Math.floor((now - start) * 0.06);
    pilots.forEach((p, n) => {
      take(p.s, n);
      p.mine[tick] = p.fly(p.s); // sees the last certain picture, like a player with a delay
      if (tick % TURN === TURN - 1 && !(n === 2 && tick > 600 && tick < 900)) {
        const from = tick - TURN + 1,
          jitter = ((tick * 7 + n * 13) % 11) * 4;
        toServer.push({ at: now + p.delay + jitter, n, from, b: pack(p.mine.slice(from, tick + 1).map(i => i ?? IDLE)) });
      }
    });
    for (const m of toServer.splice(0).filter(m => (m.at > now ? (toServer.push(m), false) : true))) {
      expect(c.inputs(m.n, m.from, m.b, now)).toBe('');
      const t = c.close(now);
      if (t) pilots.forEach((p, n) => toPilot.push({ at: now + p.delay, n, from: t.from, b: t.bytes }));
    }
    for (const m of toPilot.splice(0).filter(m => (m.at > now ? (toPilot.push(m), false) : true))) {
      const all = unpack(m.b),
        s = pilots[m.n].s;
      if (s.outcome !== 'playing') continue; // it ended in the middle of a turn
      expect(m.from).toBe(s.tick);
      for (let t = 0; t < all.length && s.outcome === 'playing'; t += N) stepSquad(s, all.slice(t, t + N));
      seen++;
    }
  }
  const print = (s: State) => s.crew!.map((_, k) => (take(s, k), hashState(s))).join();
  expect(seen).toBeGreaterThan(1000);
  expect(pilots.map(p => p.s.outcome)).not.toContain('playing');
  expect(new Set(pilots.map(p => print(p.s))).size).toBe(1);
  expect(print(replaySquad(7, [KIT, KIT, KIT], c.log))).toBe(print(pilots[0].s));
  const r = c.judge()!;
  expect(r.won).toBe(pilots[0].s.outcome === 'won');
  expect(c.phase).toBe('done');
});
it('a silent pilot is waited for, but not for long, and then drifts without firing', () => {
  const c = room(2),
    fire = Array(TURN).fill({ ...IDLE, fire: true, ax: 50 }),
    at = (t: number) => c.startAt + (t * 1000) / 60;
  c.inputs(0, 0, pack(fire), at(4));
  c.inputs(1, 0, pack(fire), at(4));
  expect(c.close(at(4))!.bytes.length).toBe(TURN * 2 * 8);
  c.inputs(0, 4, pack(fire), at(8));
  expect(c.close(at(8))).toBeNull();
  const late = c.close(at(8) + GRACE + 40)!,
    all = unpack(late.bytes);
  expect(all[0].fire).toBe(true);
  // One late packet does not let go of the trigger: a charging HADRON would start again from nothing.
  expect([all[1].fire, all[1].ax]).toEqual([true, 50]);
  c.inputs(0, 8, pack(Array(80).fill(fire[0])), at(90));
  const rest = unpack(c.close(at(88) + GRACE)!.bytes).filter((_, k) => k % 2);
  expect(rest.length).toBeGreaterThan(HOLD);
  expect(rest.findIndex(i => !i.fire)).toBe(HOLD - TURN); // half a second in all
  expect(rest.at(-1)).toMatchObject({ fire: false, ax: 50 });
  expect(c.listen(at(150))).toBe(false);
  c.inputs(0, c.ticks, pack(fire), at(200));
  expect(c.listen(at(200))).toBe(true); // nothing from the second pilot for more than two seconds
  expect(c.seats.map(s => s.here)).toEqual([true, false]);
  c.join('p1', 'Pilot 1', KIT, at(210));
  c.inputs(0, c.ticks, pack(fire), at(210));
  expect(c.seats[1].here).toBe(true);
});
it('the future, nonsense and other rooms are refused; a restarted room takes back its turns', () => {
  const c = room(2),
    idle = pack(Array(TURN).fill(IDLE));
  expect(c.inputs(0, 5000, idle, c.startAt)).toBe('too far ahead');
  expect(c.inputs(0, -4, idle, c.startAt)).toBe('too far ahead');
  expect(c.inputs(0, 0, new Uint8Array(8).fill(255), c.startAt)).toBe('impossible input');
  for (let t = 0; t < 40; t += TURN) {
    for (const n of [0, 1]) c.inputs(n, t, idle, c.startAt + t * 17 + 70);
    c.close(c.startAt + t * 17 + 70);
  }
  expect(c.ticks).toBe(40);
  const back = Crew.from(structuredClone(c.keep()), c.log.slice(0, 20 * c.wide));
  expect(back.ticks).toBe(20);
  expect(back.refill(24, c.log.slice(24 * c.wide))).toBe(false);
  expect(back.refill(20, c.log.slice(20 * c.wide))).toBe(true);
  expect(back.ticks).toBe(40);
  expect(back.judge()).toBeNull(); // not over yet
});
