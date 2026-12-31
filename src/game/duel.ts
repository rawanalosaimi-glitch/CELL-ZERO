/** The player's side of a Radiation Duel: an online room, or a practice match against a scripted pilot on this device. */
import { Link } from './link';
import { PILOTS } from '../sim/bot';
import { duelRun, judge, tally } from '../sim/duel';
import { step } from '../sim/step';
import type { Input, State } from '../sim/types';
import { CHUNK, COUNTDOWN, type Live, type Phase, type Result, type Side } from './match';
import { pack, unpack } from './tape';

export interface Duel {
  readonly code: string;
  readonly practice: boolean;
  me: 0 | 1;
  phase: Phase | 'joining';
  sides: Side[];
  rival: Live | null;
  round: number;
  seed: number;
  /** On this device's clock, in ms. */
  startAt: number;
  result: Result | null;
  /** A match found by the server. Its first round changes the rating by `change`. */
  ranked: boolean;
  change: number;
  /** Why the room cannot be used any more. */
  error: string;
  /** The connection is down and being tried again. */
  lost: boolean;
  /** Inputs of this round given back by the server after the page was reloaded. */
  restored: Input[] | null;
  onChange: () => void;
  ready(on: boolean): void;
  /** Called once for every tick this player has flown. */
  flown(inputs: readonly Input[], s: State): void;
  leave(): void;
}

/** Whether this copy of the game was built for, and is served by, the online server. */
export const online = () => import.meta.env.VITE_ONLINE === '1';
export const inviteUrl = (code: string, kind: 'duel' | 'squad' = 'duel') => `${location.origin}/?${kind}=${code}`;

/** Inputs go out twice a second: often enough to follow a match, rare enough for a free server. */
const EVERY = 30;
const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
const memory = (s: () => Storage) => ({
  get(k: string) {
    try {
      return s().getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      s().setItem(k, v);
    } catch {
      /* private window: a reload cannot be recovered, everything else works */
    }
  },
});
const tab = memory(() => sessionStorage),
  device = memory(() => localStorage);

export class OnlineDuel extends Link implements Duel {
  readonly practice = false;
  ranked = false;
  change = 0;
  me: 0 | 1 = 0;
  phase: Phase | 'joining' = 'joining';
  sides: Side[] = [];
  rival: Live | null = null;
  round = 0;
  seed = 0;
  startAt = 0;
  result: Result | null = null;
  restored: Input[] | null = null;
  private id: string;
  private sent: readonly Input[] = [];
  private round0 = -1;
  private over = false;
  private asked = 0;

  constructor(
    readonly code: string,
    private name: string,
    private host: boolean,
    private key = '',
  ) {
    super('/duel/' + code);
    const k = 'cz-seat-' + code;
    this.id = tab.get(k) ?? secret();
    tab.set(k, this.id);
    this.connect();
  }
  protected hello() {
    const was = device.get('cz-last-' + this.code) ?? undefined;
    return { t: 'hello', key: this.key, id: this.id, was, name: this.name, host: this.host };
  }
  protected busy() {
    return this.phase === 'play' && !this.over && Date.now() > this.startAt + 3000;
  }
  protected why(code: string) {
    return WHY[code] ?? super.why(code);
  }
  protected hear(data: string | ArrayBuffer) {
    if (typeof data !== 'string') {
      if (!this.sent.length) this.restored = unpack(new Uint8Array(data));
      this.onChange();
      return;
    }
    const m = JSON.parse(data);
    if (m.t === 'live' || m.t === 'gap') {
      if (m.seat !== this.me) this.rival = m;
      else if (m.t === 'gap') this.push(m.have);
      return;
    }
    if (m.t !== 'room') return;
    const back = this.lost || this.phase === 'joining';
    this.lost = false;
    this.tries = 0;
    this.host = false; // from now on the room exists. If it is gone after a break, it has expired
    if (m.id) {
      this.id = m.id;
      tab.set('cz-seat-' + this.code, m.id);
      device.set('cz-last-' + this.code, m.id);
    }
    this.me = m.you;
    this.sides = m.sides;
    this.seed = m.seed;
    this.result = m.result;
    this.ranked = m.ranked === true;
    this.change = m.change?.[m.you] ?? 0;
    if (m.phase === 'play' && m.round !== this.round0) {
      this.round0 = m.round;
      this.sent = [];
      this.over = false;
      this.restored = null;
      this.startAt = m.startAt - m.now + Date.now();
      if (m.have) this.say({ t: 'restore' });
      else this.restored = [];
    } else if (m.phase === 'play' && back) this.push(m.have);
    this.rival = m.live ?? (m.phase === 'play' ? null : this.rival);
    this.round = m.round;
    this.phase = m.phase;
    this.onChange();
  }
  /** Sends everything from a tick on, in pieces the server accepts. */
  private push(from: number) {
    const now = performance.now();
    if (now - this.asked < 700 && this.sent.length - from > EVERY * 2) return; // one resend at a time
    if (this.sent.length - from > EVERY * 2) this.asked = now;
    for (let k = from; k < this.sent.length; k += CHUNK) this.send(k, pack(this.sent.slice(k, k + CHUNK)));
  }
  ready(on: boolean) {
    this.say({ t: 'ready', on });
  }
  flown(inputs: readonly Input[], s: State) {
    this.sent = inputs;
    const over = s.outcome !== 'playing';
    if (inputs.length % EVERY && !(over && !this.over)) return;
    this.over = over;
    this.push(Math.floor((inputs.length - 1) / EVERY) * EVERY);
  }
}
const WHY: Record<string, string> = {
  'no such invitation': 'This invitation does not exist or has expired. Ask for a new link.',
  'room is full': 'Two pilots are already in this duel.',
  'room is busy': 'Too many devices are trying to join this duel.',
};

/** No network. The rival is a scripted pilot, ordinary code, playing its own copy of the arena under the same rules. */
export class PracticeDuel implements Duel {
  readonly code = '';
  readonly practice = true;
  ranked = false;
  change = 0;
  me: 0 | 1 = 0;
  phase: Phase | 'joining' = 'lobby';
  sides: Side[];
  rival: Live | null = null;
  round = 0;
  seed = 0;
  startAt = 0;
  result: Result | null = null;
  error = '';
  lost = false;
  restored: Input[] | null = [];
  onChange = () => {};
  private other!: State;
  private bot!: (s: State) => Input;

  constructor(
    name: string,
    readonly level: number,
  ) {
    const side = (n: string): Side => ({ name: n, here: true, ready: false, wins: 0 });
    this.sides = [side(name || 'You'), side(`Scripted ${PILOTS[level].name}`)];
  }
  ready() {
    this.seed = Math.floor(Math.random() * 1e6);
    this.other = duelRun(this.seed);
    this.bot = PILOTS[this.level].fly(this.seed + 1);
    this.round++;
    this.result = null;
    this.rival = null;
    this.restored = [];
    this.startAt = Date.now() + COUNTDOWN;
    this.phase = 'play';
    this.onChange();
  }
  flown(inputs: readonly Input[], s: State) {
    const o = this.other,
      over = s.outcome !== 'playing';
    // Once the player is done there is nothing left to watch, so the rest of the scripted flight is worked out at once.
    while (o.outcome === 'playing' && (over || o.tick < inputs.length)) step(o, this.bot(o));
    if (inputs.length % EVERY === 0 || over) {
      const t = tally(o);
      this.rival = {
        seat: 1,
        have: o.tick,
        total: t.total,
        tumor: Math.round(t.raw.tumor * 100),
        tissue: Math.round(t.raw.tissue * 100),
        dose: Math.round(t.raw.dose * 100),
        over: o.outcome !== 'playing',
      };
    }
    const w = judge({ state: s, quit: false }, { state: o, quit: false });
    if (w === null || this.phase !== 'play') return;
    if (w >= 0) this.sides[w].wins++;
    this.result = { winner: w, quit: -1, tallies: [tally(s), tally(o)] };
    this.phase = 'done';
    this.onChange();
  }
  leave() {}
}
