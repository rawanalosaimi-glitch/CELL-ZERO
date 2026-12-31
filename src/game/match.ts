/**
 * One private duel, as the server sees it. No network code and no clock of its own, so it can be tested directly.
 * Players send only their inputs. The scores come from playing those inputs through the same rules here.
 */
import { duelRun, judge, tally, type Tally } from '../sim/duel';
import { step } from '../sim/step';
import type { State } from '../sim/types';
import { cleanName } from './names';
import { BYTES, unpack } from './tape';

/** Milliseconds from "both ready" to the first tick. */
export const COUNTDOWN = 4000;
/** Ticks a player may be ahead of the clock before it counts as running the game faster than time. */
const AHEAD = 90;
/** Milliseconds a player may be behind, or gone, before the match is given to the other one. */
export const PATIENCE = 30_000,
  /** The same while the other one is still flying, who then has nothing to wait for. Enough to reopen the page on a slow phone. */
  LONG_PATIENCE = 75_000;
/** A pilot in flight who sends nothing for this long has lost the line, even if the socket has not noticed. */
const SILENT = 3000;
/** Most ticks one message may carry, and most messages in a match (two a second, with plenty of room). */
export const CHUNK = 1200,
  MESSAGES = 1500;

export interface Seat {
  id: string;
  name: string;
  here: boolean;
  ready: boolean;
  wins: number;
  quit: boolean;
  state: State | null;
  have: number;
  tape: Uint8Array[];
  count: number;
}
export interface Side {
  name: string;
  here: boolean;
  ready: boolean;
  wins: number;
}
export interface Live {
  seat: number;
  have: number;
  total: number;
  tumor: number;
  tissue: number;
  dose: number;
  over: boolean;
}
export interface Result {
  /** 0 or 1, or -1 for a draw. */
  winner: number;
  /** Someone left or lost the connection. */
  quit: number;
  tallies: [Tally, Tally];
}
export type Phase = 'lobby' | 'play' | 'done';
type Kept = Pick<Match, 'phase' | 'seed' | 'startAt' | 'round' | 'result'> & {
  seats: Pick<Seat, 'id' | 'name' | 'wins' | 'ready' | 'quit'>[];
};

export class Match {
  seats: Seat[] = [];
  phase: Phase = 'lobby';
  seed = 0;
  startAt = 0;
  round = 0;
  result: Result | null = null;
  /** Until then, being behind is not held against anyone. */
  private mercy = 0;
  /** When each pilot last sent something, and who has gone quiet. */
  private heard = [0, 0];
  private silent = [false, false];

  /** What must survive if the server restarts. The runs themselves are sent again by the players. */
  keep(): Kept {
    const { phase, seed, startAt, round, result } = this;
    return {
      phase,
      seed,
      startAt,
      round,
      result,
      seats: this.seats.map(({ id, name, wins, ready, quit }) => ({ id, name, wins, ready, quit })),
    };
  }
  /** After a restart the players need a moment to come back and send their runs again, so nobody counts as gone yet. */
  static from(k: Kept, now: number): Match {
    const m = new Match();
    m.mercy = now + PATIENCE;
    m.heard = [now, now];
    Object.assign(m, k);
    m.seats = k.seats.map(s => ({ ...blank(s.id, s.name), wins: s.wins, ready: s.ready, quit: s.quit }));
    if (m.phase === 'play') for (const s of m.seats) s.state = duelRun(m.seed);
    return m;
  }
  /** Seat number, or -1 when the room is full. An empty seat can be taken over between matches, never during one. */
  join(id: string, name: string): number {
    let n = this.seats.findIndex(s => s.id === id);
    if (n < 0) {
      if (this.seats.length < 2) n = this.seats.push(blank(id, name)) - 1;
      else if (this.phase === 'play') return -1;
      else {
        n = this.seats.findIndex(s => !s.here);
        if (n < 0) return -1;
        this.seats[n] = blank(id, name);
        this.phase = 'lobby';
        this.result = null;
      }
    }
    const s = this.seats[n];
    s.here = true;
    s.name = cleanName(name) || 'Pilot ' + (n + 1);
    return n;
  }
  gone(n: number) {
    const s = this.seats[n];
    s.here = false;
    if (this.phase !== 'play') s.ready = false;
  }
  sides(): Side[] {
    return this.seats.map(({ name, here, ready, wins }, n) => ({ name, here: here && !this.silent[n], ready, wins }));
  }
  /** Updates who can be heard. True when somebody went silent or came back. A finished pilot has nothing more to send. */
  listen(now: number): boolean {
    const was = this.silent;
    this.silent = this.seats.map((s, n) => this.phase === 'play' && s.state?.outcome === 'playing' && now - this.heard[n] > SILENT);
    return this.silent.some((x, n) => x !== was[n]);
  }
  /** True when this starts a match. */
  ready(n: number, on: boolean, seed: number, now: number): boolean {
    if (this.phase === 'play') return false;
    this.seats[n].ready = on;
    if (this.seats.length < 2 || !this.seats.every(s => s.ready && s.here)) return false;
    this.phase = 'play';
    this.seed = seed;
    this.startAt = now + COUNTDOWN;
    this.heard = [this.startAt, this.startAt];
    this.round++;
    this.result = null;
    for (const s of this.seats) Object.assign(s, { ready: false, quit: false, state: duelRun(seed), have: 0, tape: [], count: 0 });
    return true;
  }
  /** Ticks the match clock has reached. */
  due(now: number) {
    return Math.floor(((now - this.startAt) * 60) / 1000);
  }
  /**
   * First four bytes: the tick these inputs start at. Repeats are skipped. A gap is not filled in, the answer says
   * how far the server has come and the player sends the rest again.
   */
  inputs(n: number, b: Uint8Array, now: number): 'ok' | 'gap' | { refuse: string } {
    const s = this.seats[n];
    if (this.phase !== 'play' || !s.state || s.quit) return 'ok'; // late mail from a finished match
    this.heard[n] = Math.max(this.heard[n], now);
    if (++s.count > MESSAGES) return { refuse: 'too many messages' };
    if (b.length < 4 + BYTES || b.length > 4 + BYTES * CHUNK) return { refuse: 'bad message' };
    const from = new DataView(b.buffer, b.byteOffset).getUint32(0);
    if (from > s.have) return 'gap';
    const fresh = b.slice(4 + (s.have - from) * BYTES);
    if (!fresh.length) return 'ok';
    let list;
    try {
      list = unpack(fresh);
    } catch {
      return { refuse: 'impossible input' };
    }
    if (s.have + list.length > this.due(now) + AHEAD) return { refuse: 'faster than time' };
    let used = 0;
    for (const i of list) {
      if (s.state.outcome !== 'playing') break;
      step(s.state, i);
      used++;
    }
    s.have += used;
    s.tape.push(fresh.slice(0, used * BYTES));
    return 'ok';
  }
  live(n: number): Live | null {
    const s = this.seats[n];
    if (!s?.state) return null;
    const t = tally(s.state);
    return {
      seat: n,
      have: s.have,
      total: t.total,
      tumor: Math.round(t.raw.tumor * 100),
      tissue: Math.round(t.raw.tissue * 100),
      dose: Math.round(t.raw.dose * 100),
      over: s.quit || s.state.outcome !== 'playing',
    };
  }
  /** Ends the match if it can be decided. Also gives up on players who stopped sending. */
  settle(now: number): Result | null {
    if (this.phase !== 'play') return null;
    const [a, b] = this.seats;
    const flying = (s: Seat) => !s.quit && s.state!.outcome === 'playing',
      behind = (s: Seat, ms: number) => flying(s) && s.have < this.due(now) - (ms * 60) / 1000 && now > this.mercy,
      waits = [a, b].map((s, i) => {
        const o = i ? a : b;
        return behind(s, flying(o) && !behind(o, PATIENCE) ? LONG_PATIENCE : PATIENCE);
      });
    if (waits[0] && waits[1]) (a.have <= b.have ? a : b).quit = true;
    else [a, b].forEach((s, i) => (s.quit ||= waits[i]));
    const w = judge({ state: a.state!, quit: a.quit }, { state: b.state!, quit: b.quit });
    if (w === null) return null;
    this.phase = 'done';
    if (w >= 0) this.seats[w].wins++;
    this.result = { winner: w, quit: a.quit ? 0 : b.quit ? 1 : -1, tallies: [tally(a.state!), tally(b.state!)] };
    return this.result;
  }
  quit(n: number) {
    this.seats[n].quit = true;
  }
  tape(n: number): Uint8Array {
    const parts = this.seats[n].tape,
      out = new Uint8Array(parts.reduce((k, p) => k + p.length, 0));
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }
}
const blank = (id: string, name: string): Seat => ({
  id,
  name,
  here: false,
  ready: false,
  wins: 0,
  quit: false,
  state: null,
  have: 0,
  tape: [],
  count: 0,
});
