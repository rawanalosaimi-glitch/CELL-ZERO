/**
 * One squad room: who is in it, and the single list of inputs that everybody's mission is made of. No network code here,
 * so the server runs exactly what the tests test.
 *
 * Time is cut into turns of a few ticks. A turn is closed as soon as every connected pilot has sent it, or when it is
 * overdue; then a missing pilot's ship flies on without firing. A closed turn never changes, so all pilots, and the
 * server's own replay at the end, fly the same mission.
 */
import { createSquad, squadScore, stepSquad, type SquadScore } from '../sim/squad';
import { IDLE, STANDARD, type Input, type Mods } from '../sim/types';
import { cleanName } from './names';
import { SHIPS } from './ships';
import { BYTES, pack, unpack } from './tape';

export const SEATS = 4,
  TURN = 4,
  /** How long a late input is waited for, in ms. */
  GRACE = 260,
  /** A pilot who says nothing for this long has lost the line, even if the socket has not noticed. */
  SILENT = 2500,
  /** Twelve minutes. */
  LONGEST = 12 * 60 * 60,
  COUNTDOWN = 5000;
export interface Kit {
  ship: number;
  paint: number;
  arms: number[];
  first: number;
}
export interface Seat {
  id: string;
  name: string;
  kit: Kit;
  here: boolean;
  ready: boolean;
}
export type Phase = 'lobby' | 'play' | 'done';
export const kitOf = (q: unknown): Kit => {
  const o = Object(q) as Record<string, unknown>,
    int = (v: unknown, lo: number, hi: number, d: number) =>
      Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : d,
    arms = Array.isArray(o.arms) ? o.arms : [];
  return {
    ship: int(o.ship, 0, 4, 0),
    paint: int(o.paint, 0, 3, 0),
    arms: [0, 1, 2, 3].map(i => int(arms[i], 1, 5, 1)),
    first: int(o.first, 0, 3, 0),
  };
};
/** Ship class and weapon levels count in a squad. Small personal upgrades do not. */
export const modsOfKit = (k: Kit): Mods => {
  const m = { ...STANDARD, arms: k.arms, first: k.first };
  SHIPS[k.ship].apply(m);
  return m;
};
/** How long a trigger stays held when inputs are late, in ticks. Without this one lost packet would empty a charging HADRON. */
export const HOLD = 30;
const coast = (i: Input, held: boolean): Input => ({ ...IDLE, ax: i.ax, ay: i.ay, stick: i.stick, fire: i.fire && held });

export class Crew {
  phase: Phase = 'lobby';
  round = 0;
  seed = 0;
  startAt = 0;
  seats: Seat[] = [];
  /** Closed ticks, all pilots after each other in every tick. */
  log: Uint8Array = new Uint8Array(0);
  ticks = 0;
  result: SquadScore | null = null;
  private waiting: Map<number, Input>[] = [];
  private last: Input[] = [];
  /** Ticks in a row without an input, for each pilot. */
  private gap: number[] = [];
  private heard: number[] = [];

  /** Takes a seat, or comes back to it. -1 when there is none. */
  join(id: string, name: string, kit: Kit, now = 0): number {
    const n = this.seats.findIndex(s => s.id === id);
    if (n >= 0) {
      Object.assign(this.seats[n], { here: true, name: cleanName(name) || this.seats[n].name });
      if (now) this.heard[n] = now;
      if (this.phase !== 'play') this.seats[n].kit = kit;
      return n;
    }
    if (this.phase === 'play' || this.seats.length >= SEATS) return -1;
    this.seats.push({ id, name: cleanName(name) || `Pilot ${this.seats.length + 1}`, kit, here: true, ready: false });
    return this.seats.length - 1;
  }
  /** Before a mission an empty seat is free again. During one it is kept. */
  gone(n: number): boolean {
    const s = this.seats[n];
    if (!s) return false;
    s.here = false;
    s.ready = false;
    this.heard[n] = 0;
    if (this.phase === 'play') return false;
    this.seats.splice(n, 1);
    return true;
  }
  ready(n: number, on: boolean, kit: Kit, seed: number, now: number): boolean {
    if (this.phase === 'play' || !this.seats[n]) return false;
    Object.assign(this.seats[n], { ready: on, kit });
    if (this.seats.length < 2 || !this.seats.every(s => s.ready)) return false;
    this.phase = 'play';
    this.round++;
    this.seed = seed;
    this.startAt = now + COUNTDOWN;
    this.log = new Uint8Array(0);
    this.ticks = 0;
    this.result = null;
    this.open();
    for (const s of this.seats) s.ready = false;
    return true;
  }
  private open() {
    this.waiting = this.seats.map(() => new Map());
    this.last = this.seats.map(() => IDLE);
    this.gap = this.seats.map(() => 0);
    this.heard = this.seats.map(() => this.startAt);
  }
  /** A pilot's inputs from tick `from` on. Returns why they are refused, or nothing. */
  inputs(n: number, from: number, bytes: Uint8Array, now: number): string {
    if (this.phase !== 'play' || !this.seats[n]) return '';
    let got: Input[];
    try {
      got = unpack(bytes);
    } catch {
      return 'impossible input';
    }
    const limit = this.clock(now) + 60; // a pilot cannot send the future
    if (got.length > 240 || !Number.isInteger(from) || from < 0 || from + got.length > limit + 60) return 'too far ahead';
    this.heard[n] = Math.max(this.heard[n], now);
    got.forEach((i, k) => from + k >= this.ticks && from + k < LONGEST && this.waiting[n].set(from + k, i));
    return '';
  }
  /** Updates who can be heard. True when somebody went silent or came back. */
  listen(now: number): boolean {
    if (this.phase !== 'play') return false;
    let news = false;
    this.seats.forEach((s, n) => {
      const here = now - this.heard[n] < SILENT;
      news ||= here !== s.here;
      s.here = here;
    });
    return news;
  }
  private clock(now: number) {
    return Math.floor((now - this.startAt) * 0.06);
  }
  /** Closes every turn that is complete or overdue, and returns the new bytes with the tick they start at. */
  close(now: number): { from: number; bytes: Uint8Array } | null {
    if (this.phase !== 'play') return null;
    const from = this.ticks,
      due = this.clock(now - GRACE),
      out: Input[] = [];
    while (this.ticks < LONGEST && this.ticks - from < 600) {
      const complete = this.seats.every((s, n) => !s.here || this.waiting[n].has(this.ticks + TURN - 1));
      if (this.ticks + TURN > due && !(complete && this.seats.some(s => s.here))) break;
      if (this.ticks + TURN > this.clock(now) + 60) break;
      for (let t = 0; t < TURN; t++) {
        this.seats.forEach((_, n) => {
          const i = this.waiting[n].get(this.ticks);
          this.waiting[n].delete(this.ticks);
          this.gap[n] = i ? 0 : (this.gap[n] ?? 0) + 1;
          out.push((this.last[n] = i ?? coast(this.last[n], this.gap[n] <= HOLD)));
        });
        this.ticks++;
      }
    }
    if (!out.length) return null;
    const bytes = pack(out);
    this.append(bytes);
    return { from, bytes };
  }
  private append(b: Uint8Array) {
    const n = new Uint8Array(this.log.length + b.length);
    n.set(this.log);
    n.set(b, this.log.length);
    this.log = n;
  }
  /** Bytes one tick takes. */
  get wide() {
    return BYTES * this.seats.length;
  }
  /** After a restart the room may have forgotten its newest turns. The first pilot who has them hands them back. */
  refill(from: number, bytes: Uint8Array): boolean {
    if (this.phase !== 'play' || from !== this.ticks || bytes.length % (this.wide * TURN) || bytes.length > 3600 * this.wide) return false;
    try {
      this.last = unpack(bytes).slice(-this.seats.length);
    } catch {
      return false;
    }
    this.append(bytes);
    this.ticks += bytes.length / this.wide;
    return true;
  }
  /** Flies the whole mission again. Null while it is not over. */
  judge(): SquadScore | null {
    if (this.phase !== 'play') return this.result;
    const s = replaySquad(
      this.seed,
      this.seats.map(k => k.kit),
      this.log,
    );
    if (s.outcome === 'playing' && this.ticks < LONGEST) return null;
    this.phase = 'done';
    this.seats = this.seats.filter(k => k.here);
    return (this.result = squadScore(s));
  }
  keep() {
    const { phase, round, seed, startAt, seats, result } = this;
    return { phase, round, seed, startAt, seats, result };
  }
  static from(k: ReturnType<Crew['keep']>, log: Uint8Array): Crew {
    const c = Object.assign(new Crew(), k);
    c.log = log;
    c.ticks = log.length / (BYTES * Math.max(1, k.seats.length));
    c.open();
    for (const s of c.seats) s.here = false;
    return c;
  }
}
export function replaySquad(seed: number, kits: readonly Kit[], log: Uint8Array) {
  const s = createSquad(seed, kits.map(modsOfKit)),
    all = unpack(log),
    n = kits.length;
  for (let t = 0; t < all.length && s.outcome === 'playing'; t += n) stepSquad(s, all.slice(t, t + n));
  return s;
}
