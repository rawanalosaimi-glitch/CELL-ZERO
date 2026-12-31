import { expect, it } from 'vitest';
import { ARENA, levelAt } from '../src/content/campaign';
import { COUNTDOWN, LONG_PATIENCE, Match, MESSAGES, PATIENCE } from '../src/game/match';
import { isCode, newCode } from '../src/game/names';
import { canPlay, fresh } from '../src/game/progress';
import { pack } from '../src/game/tape';
import { createBot, PILOTS } from '../src/sim/bot';
import { duelRun, failed, judge, PARTS, tally, WEIGHTS } from '../src/sim/duel';
import { hashState, step } from '../src/sim/step';
import { IDLE, STANDARD, type Input, type State } from '../src/sim/types';

const id = (n: number) => String(n).repeat(32).slice(0, 32);
const fly = (seed: number, pilot: (s: State) => Input, max = 1e9) => {
  const s = duelRun(seed),
    inputs: Input[] = [];
  while (s.outcome === 'playing' && inputs.length < max) {
    const i = pilot(s);
    inputs.push(i);
    step(s, i);
  }
  return { s, inputs };
};
const message = (inputs: Input[], from: number, to: number) => {
  const body = pack(inputs.slice(from, to)),
    b = new Uint8Array(4 + body.length);
  new DataView(b.buffer).setUint32(0, from);
  b.set(body, 4);
  return b;
};
const T0 = 1_000_000;
/** Two seated players, match started. */
const started = (seed = 3) => {
  const m = new Match();
  m.join(id(1), 'Noor');
  m.join(id(2), 'Sami');
  m.ready(0, true, seed, T0);
  expect(m.ready(1, true, seed, T0)).toBe(true);
  return m;
};
const at = (tick: number) => T0 + COUNTDOWN + (tick * 1000) / 60;
/** Sends a run half a second at a time, as the game does. */
const play = (m: Match, n: number, inputs: Input[], from = 0, to = inputs.length) => {
  for (let k = from; k < to; k += 30) expect(m.inputs(n, message(inputs, k, Math.min(to, k + 30)), at(k + 30))).toBe('ok');
};

it('weights add up to 100, and a perfect run would be 10,000', () => {
  expect(PARTS.reduce((n, k) => n + WEIGHTS[k], 0)).toBe(100);
});
it('both pilots get the same world, the same budget and the standard ship', () => {
  const a = duelRun(77),
    b = duelRun(77);
  expect(hashState(a)).toBe(hashState(b));
  expect(a.mods).toEqual({ ...STANDARD, mirror: true });
  expect(a.unlocked).toBe(4);
  for (let n = 0; n < 900; n++) {
    step(a, IDLE);
    step(b, IDLE);
  }
  expect(hashState(a)).toBe(hashState(b));
  expect(hashState(duelRun(78))).not.toBe(hashState(duelRun(79)));
});
it('never firing earns nothing, spraying fails, and careful play beats both', () => {
  const bot = createBot(1, 4),
    idle = fly(3, () => IDLE).s,
    spray = fly(3, s => ({ ...bot(s), fire: true })).s,
    good = fly(3, createBot(1, 5)).s;
  expect(tally(idle).total).toBeLessThan(100);
  expect(failed(spray)).toBe(true);
  expect(tally(good).won).toBe(true);
  expect(tally(good).raw.tumor).toBeGreaterThan(0.95);
  expect(judge({ state: good, quit: false }, { state: spray, quit: false })).toBe(0);
  expect(judge({ state: spray, quit: false }, { state: good, quit: false })).toBe(1);
});
it('too much damage to healthy cells is a failure, and healing does not undo it', () => {
  const s = fly(3, createBot(1, 4, 0)).s;
  expect(s.why).toBe('tissue');
  expect(failed(s)).toBe(true);
  expect(levelAt(ARENA).spare).toBeGreaterThan(0);
});
it('whoever fails first loses, even if that news arrives late', () => {
  const lose = fly(3, s => ({ ...createBot(1, 4)(s), fire: true })).s,
    early = duelRun(3);
  for (let n = 0; n < lose.tick - 1; n++) step(early, IDLE);
  early.outcome = 'playing';
  expect(judge({ state: lose, quit: false }, { state: early, quit: false })).toBeNull(); // could still have failed on an earlier tick
  early.tick = lose.tick;
  expect(judge({ state: lose, quit: false }, { state: early, quit: false })).toBe(1);
  expect(judge({ state: early, quit: false }, { state: lose, quit: false })).toBe(0);
});
it('an arena can never be opened as a campaign level', () => {
  expect(canPlay(fresh(), ARENA)).toBe(false);
});
it('the server reaches the same result as both players, from their inputs alone', () => {
  const m = started(),
    a = fly(3, createBot(1, 1)),
    b = fly(3, createBot(0.5, 2));
  play(m, 0, a.inputs);
  expect(m.settle(at(10))).toBeNull();
  play(m, 1, b.inputs);
  const r = m.settle(at(9000))!;
  expect(m.seats.map(s => hashState(s.state!))).toEqual([hashState(a.s), hashState(b.s)]);
  expect(r.tallies).toEqual([tally(a.s), tally(b.s)]);
  expect(r.winner).toBe(judge({ state: a.s, quit: false }, { state: b.s, quit: false }));
  expect(m.seats[r.winner].wins).toBe(1);
  // rematch: a new world, wins kept, old inputs forgotten
  expect(m.ready(1, true, 9, at(9100))).toBe(false);
  expect(m.ready(0, true, 9, at(9100))).toBe(true);
  expect([m.round, m.seed, m.seats[0].have, m.seats[r.winner].wins]).toEqual([2, 9, 0, 1]);
});
it('refuses inputs that are too early, impossible, malformed or too many', () => {
  const { inputs } = fly(3, createBot(1, 1), 1500),
    refused = (b: Uint8Array, now: number) => started().inputs(0, b, now);
  expect(refused(message(inputs, 0, 600), at(30))).toEqual({ refuse: 'faster than time' });
  expect(refused(message(inputs, 0, 1300), at(1500))).toEqual({ refuse: 'bad message' });
  expect(refused(new Uint8Array(3), at(30))).toEqual({ refuse: 'bad message' });
  const bad = message(inputs, 0, 30);
  bad[8] = 101; // a stick pushed further than it can go
  expect(refused(bad, at(30))).toEqual({ refuse: 'impossible input' });
  const m = started();
  let last: unknown;
  for (let n = 0; n <= MESSAGES; n++) last = m.inputs(0, message(inputs, 0, 30), at(30));
  expect(last).toEqual({ refuse: 'too many messages' });
});
it('lost messages are asked for again, and repeats change nothing', () => {
  const m = started(),
    { s, inputs } = fly(3, createBot(1, 1), 1200);
  play(m, 0, inputs, 0, 300);
  expect(m.inputs(0, message(inputs, 420, 450), at(450))).toBe('gap');
  expect(m.live(0)!.have).toBe(300);
  play(m, 0, inputs, 240); // overlaps what arrived before
  expect(hashState(m.seats[0].state!)).toBe(hashState(s));
  expect(m.tape(0)).toEqual(pack(inputs));
});
it('a restarted server lets both players send their runs again', () => {
  const a = fly(3, createBot(1, 1)),
    b = fly(3, createBot(0.5, 2)),
    m = started();
  play(m, 0, a.inputs, 0, 3000);
  const now = at(3000),
    again = Match.from(JSON.parse(JSON.stringify(m.keep())), now);
  expect(again.settle(now + 1000)).toBeNull();
  expect([again.join(id(1), 'Noor'), again.join(id(2), 'Sami')]).toEqual([0, 1]);
  for (const [n, x] of [a, b].entries())
    for (let k = 0; k < x.inputs.length; k += 1200) expect(again.inputs(n, message(x.inputs, k, k + 1200), at(9000))).toBe('ok');
  expect(again.settle(at(9000))!.tallies).toEqual([tally(a.s), tally(b.s)]);
});
it('a player who disappears loses after a while, and one who leaves loses at once', () => {
  // The rival is still flying: the seat is kept longer, and a pilot who comes back in that time plays on.
  const { inputs } = fly(3, createBot(1, 1), 4000),
    m = started();
  expect(inputs.length).toBeGreaterThan(3500);
  play(m, 0, inputs);
  expect(m.settle(at(0) + PATIENCE + 10_000)).toBeNull();
  expect(m.settle(at(0) + LONG_PATIENCE - 1000)).toBeNull();
  expect(m.settle(at(0) + LONG_PATIENCE + 1000)).toMatchObject({ winner: 0, quit: 1 });
  // The rival has finished and would only be waiting.
  const w = started();
  play(w, 0, fly(3, createBot(1, 1)).inputs);
  expect(w.settle(at(0) + PATIENCE - 1000)).toBeNull();
  expect(w.settle(at(0) + PATIENCE + 1000)).toMatchObject({ winner: 0, quit: 1 });
  const q = started();
  q.quit(0);
  expect(q.settle(at(10))).toMatchObject({ winner: 1, quit: 0 });
});
it('a third player is kept out, but an empty seat can be used between matches', () => {
  const m = started();
  m.gone(1);
  expect(m.join(id(3), 'Third')).toBe(-1);
  expect(m.join(id(2), 'Sami')).toBe(1);
  m.quit(1);
  m.settle(at(10));
  expect(m.join(id(3), 'Third')).toBe(-1);
  m.gone(1);
  expect(m.join(id(3), '<b>Third</b>')).toBe(1);
  expect(m.sides()[1]).toMatchObject({ name: 'bThirdb', wins: 0 });
});
it('codes are easy to read aloud', () => {
  for (let n = 0; n < 200; n++) expect(isCode(newCode())).toBe(true);
  for (const c of ['', 'abcdef', 'ABCDE1', 'ABCDEFG', '../../x']) expect(isCode(c)).toBe(false);
});
it('the three practice rivals really differ', () => {
  const mean = PILOTS.map(p => [1, 2, 3, 4, 5, 6].reduce((n, seed) => n + tally(fly(seed, p.fly(seed)).s).total, 0) / 6);
  expect(mean[1]).toBeGreaterThan(mean[0] + 500);
  expect(mean[2]).toBeGreaterThan(mean[1] + 500);
});
it('a line that dies without a word is noticed within seconds, and so is its return', () => {
  const { inputs } = fly(3, createBot(1, 1), 1200),
    m = started();
  play(m, 0, inputs, 0, 600);
  play(m, 1, inputs, 0, 120);
  expect(m.listen(at(120))).toBe(false);
  expect(m.listen(at(600))).toBe(true); // eight seconds of silence, although no socket was closed
  expect(m.sides().map(s => s.here)).toEqual([true, false]);
  expect(m.listen(at(601))).toBe(false); // told once
  play(m, 1, inputs, 120, 660);
  expect(m.listen(at(660))).toBe(true);
  expect(m.sides()[1].here).toBe(true);
});
