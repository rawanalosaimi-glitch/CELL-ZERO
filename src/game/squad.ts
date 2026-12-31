/**
 * A squad mission in one browser. Two copies of the mission are kept: `sure` has only turns the server has closed, `ahead` is
 * what the player sees. `ahead` runs on the player's own inputs at once and guesses that teammates go on as they were; when a
 * turn arrives it is flown again from `sure`. So the own ship answers without delay, and guesses never last.
 */
import { createSquad, stepSquad, take, type SquadScore } from '../sim/squad';
import { IDLE, type Input, type SimEvent, type State } from '../sim/types';
import { modsOfKit, TURN, type Kit, type Phase, type Seat } from './crew';
import { Link } from './link';
import { BYTES, pack, unpack } from './tape';

/** What the player hears and sees at once. Everything else waits until it is certain. */
const MINE: ReadonlySet<SimEvent['t']> = new Set(['shot', 'dash', 'charge', 'vision']);
/** Without news for this many ticks the picture stands still. */
const BLIND = 150,
  FAR = 24;
export type Mate = Pick<Seat, 'name' | 'kit' | 'here' | 'ready'>;

export class SquadLink extends Link {
  me = 0;
  phase: Phase | 'joining' = 'joining';
  round = 0;
  seats: Mate[] = [];
  result: SquadScore | null = null;
  /** Rank points for the last mission. */
  gain = 0;
  startAt = 0;
  sure: State | null = null;
  ahead: State | null = null;
  private seed = 0;
  private kits: Kit[] = [];
  private mine: Input[] = [];
  private latest: Input[] = [];
  /** Closed turns, kept to give them back if the server restarts. */
  private log: Uint8Array[] = [];
  private dirty = false;
  private sent = 0;
  /** Ticks this pilot flies ahead of the clock, so that inputs reach the server in time. Grows on slow connections. */
  private lead = 0;
  private news: SimEvent[] = [];
  private told = false;

  constructor(
    readonly code: string,
    private host: boolean,
    private key: string,
    private kit: () => Kit,
  ) {
    super('/squad/' + code);
    this.connect();
  }
  protected hello() {
    return {
      t: 'hello',
      key: this.key,
      host: this.host,
      kit: this.kit(),
      have: this.phase === 'play' ? this.sure!.tick : 0,
      round: this.round,
    };
  }
  protected busy() {
    return this.phase === 'play' && this.sure?.outcome === 'playing' && Date.now() > this.startAt + 3000;
  }
  protected why(code: string) {
    return WHY[code] ?? super.why(code);
  }
  ready(on: boolean) {
    this.say({ t: 'ready', on, kit: this.kit() });
  }
  protected hear(data: string | ArrayBuffer) {
    if (typeof data !== 'string') return this.turn(new DataView(data).getUint32(0), new Uint8Array(data, 4));
    const m = JSON.parse(data);
    if (m.t === 'fill') {
      const all = join(this.log);
      this.sendFill(m.from, all.slice(m.from * this.wide));
      return;
    }
    if (m.t !== 'room') return;
    this.lost = false;
    this.tries = 0;
    this.host = false;
    this.me = m.you;
    this.seats = m.seats;
    this.result = m.result;
    this.gain = m.gain;
    if (m.phase === 'play' && m.round !== this.round) this.begin(m);
    this.round = m.round;
    this.phase = m.phase;
    this.onChange();
  }
  private begin(m: { seed: number; startAt: number; now: number }) {
    this.seed = m.seed;
    this.startAt = m.startAt - m.now + Date.now();
    this.kits = this.seats.map(s => s.kit);
    this.sure = createSquad(this.seed, this.kits.map(modsOfKit));
    this.ahead = structuredClone(this.sure);
    take(this.ahead, this.me);
    this.latest = this.kits.map(() => IDLE);
    this.mine = [];
    this.log = [];
    this.news = [];
    this.sent = 0;
    this.lead = 0;
    this.told = false;
  }
  private get wide() {
    return BYTES * this.kits.length;
  }
  /** A closed turn, or after a reload all of them. */
  private turn(from: number, bytes: Uint8Array) {
    const s = this.sure;
    if (!s || from > s.tick) return;
    const all = unpack(bytes.slice((s.tick - from) * this.wide)),
      n = this.kits.length,
      many = all.length > 600 * n;
    this.log.push(bytes.slice((s.tick - from) * this.wide));
    for (let t = 0; t < all.length; t += n) {
      const now = all.slice(t, t + n),
        own = this.mine[s.tick];
      if (own && s.tick >= 60 && (own.ax !== now[this.me].ax || own.fire !== now[this.me].fire || own.mx !== now[this.me].mx))
        this.lead = Math.min(FAR, this.lead + 1); // it came too late: the server flew on without it
      if (s.outcome === 'playing') stepSquad(s, now);
      else break;
      if (!many) this.news.push(...s.events.filter(e => !(e.by === this.me && MINE.has(e.t))));
      this.latest = now;
    }
    this.dirty = true;
    if (s.outcome !== 'playing' && !this.told) {
      this.told = true;
      this.say({ t: 'over' });
    }
  }
  private sendFill(from: number, bytes: Uint8Array) {
    for (let k = 0; k < bytes.length; k += 1200 * this.wide)
      this.send(0x80000000 + from + k / this.wide, bytes.slice(k, k + 1200 * this.wide));
  }
  /** Guess for one tick: everybody goes on as they were. */
  private guess(own: Input): Input[] {
    return this.latest.map((i, n) => (n === this.me ? own : { ...i, weapon: -1, wheel: 0, vision: false, dash: false }));
  }
  /** Brings the picture up to now. `sample` reads the controls for one tick. Returns how far into the next tick we are. */
  run(sample: (s: State) => Input): number {
    const at = (Date.now() - this.startAt) * 0.06 + this.lead;
    let a = this.ahead!;
    const sure = this.sure!;
    if (at < 0 || this.phase !== 'play') return 0;
    if (this.dirty) {
      this.dirty = false;
      const upto = Math.max(a.tick, sure.tick);
      a = this.ahead = structuredClone(sure);
      while (a.tick < upto && a.outcome === 'playing') stepSquad(a, this.guess((this.mine[a.tick] ??= this.rest(a))));
      take(a, this.me);
    }
    const stop = Math.min(Math.floor(at), sure.tick + BLIND);
    let left = 30;
    while (a.tick < stop && a.outcome === 'playing' && left-- > 0) {
      const i = sample(a);
      this.mine[a.tick] = i;
      stepSquad(a, this.guess(i));
      take(a, this.me);
      this.news.push(...a.events.filter(e => e.by === this.me && MINE.has(e.t)));
      if (a.tick % TURN === 0) this.push(a.tick);
    }
    // A long gap, such as a hidden tab, is not caught up tick by tick: the server has already flown on.
    if (stop - a.tick > 90) {
      while (a.tick < stop && a.outcome === 'playing') {
        this.mine[a.tick] = this.rest(a);
        stepSquad(a, this.guess(this.mine[a.tick]));
      }
      take(a, this.me);
      this.push(a.tick);
    }
    return Math.max(0, Math.min(1, at - Math.floor(at)));
  }
  private rest(s: State): Input {
    const me = s.crew![this.me];
    return { ...IDLE, ax: Math.round(me.ax * 1000), ay: Math.round(me.ay * 1000), stick: me.stick };
  }
  private push(upto: number) {
    const from = Math.max(this.sent, this.sure!.tick, upto - 200);
    if (upto > from) this.send(from, pack(this.mine.slice(from, upto)));
    this.sent = upto;
  }
  /** What happened since the last call. */
  events(): SimEvent[] {
    const n = this.news;
    this.news = [];
    return n;
  }
  /** No turn has come for a while. */
  get blind() {
    return this.phase === 'play' && (this.lost || (this.ahead?.tick ?? 0) >= (this.sure?.tick ?? 0) + BLIND);
  }
}
const join = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const WHY: Record<string, string> = {
  'no such squad': 'This squad does not exist or has expired. Ask for a new code.',
  'squad is full': 'This squad is full, or its mission has already started.',
  'room is busy': 'Too many devices are trying to join this squad.',
  'unknown pilot': 'The server does not know this pilot yet. Go back to the hangar and try again.',
};
