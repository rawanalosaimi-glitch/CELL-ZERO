/**
 * Cloudflare Worker for the online game. It serves the page and gives every invitation code its own room (a Durable Object).
 * The match rules are in src/game/match.ts; this file only moves messages and keeps the room alive across restarts.
 */
import { DurableObject } from 'cloudflare:workers';
import { Judge } from './judge';
import { say, seatOf, world } from './room';
import { Squad } from './squad';
import { World } from './world';
import { Match, PATIENCE } from '../src/game/match';
import { isCode } from '../src/game/names';

export interface Env {
  ROOMS: DurableObjectNamespace<Room>;
  WORLD: DurableObjectNamespace<World>;
  JUDGE: DurableObjectNamespace<Judge>;
  SQUADS: DurableObjectNamespace<Squad>;
  ASSETS: Fetcher;
  /** Public. Empty until Google sign-in has been set up. */
  GOOGLE_CLIENT_ID?: string;
}
export { Judge, Squad, World };
const HOUR = 3_600_000,
  /** Twelve minutes of inputs at 8 bytes a tick, and a little more. */
  MAX_TAPE = 12 * 60 * 60 * 8 + 1000;

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url),
      [, where, code] = url.pathname.split('/');
    if (!['duel', 'squad', 'world', 'run'].includes(where)) return env.ASSETS.fetch(req);
    // Only this game's own page may use the server, so another site cannot spend the free quota from its visitors' browsers.
    const from = req.headers.get('origin');
    if (!from || new URL(from).host !== url.host) return new Response('wrong origin', { status: 403 });
    if (where === 'run') return run(req, url, env);
    if (where !== 'world' && !isCode(code ?? '')) return new Response('no such room', { status: 404 });
    if (req.headers.get('upgrade') !== 'websocket') return new Response('expected a websocket', { status: 426 });
    if (where === 'squad') return env.SQUADS.get(env.SQUADS.idFromName(code)).fetch(req);
    return where === 'world' ? world(env).fetch(req) : env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
  },
};
/** A finished ranked or daily run: replayed by the Judge, then written down by the World. */
async function run(req: Request, url: URL, env: Env): Promise<Response> {
  const no = (error: string, status = 422) => Response.json({ error }, { status });
  if (req.method !== 'POST') return no('send a run', 405);
  if (Number(req.headers.get('content-length') ?? 0) > MAX_TAPE) return no('run too long', 413);
  const me = await world(env).whois((req.headers.get('authorization') ?? '').replace('Bearer ', ''));
  if (!me) return no('unknown pilot', 401);
  const tape = new Uint8Array(await req.arrayBuffer());
  if (tape.length > MAX_TAPE) return no('run too long', 413);
  const q = url.searchParams,
    v = await env.JUDGE.get(env.JUDGE.idFromName(me.id)).verdict(q.get('mode') ?? '', q.get('level') ?? '', Number(q.get('day')), tape);
  if (!v.ok) return no(v.reason);
  const mark = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', tape)), x => x.toString(16).padStart(2, '0')).join(''),
    r = await world(env).record(me.id, mark, v.board, v.score);
  return 'no' in r ? no(r.no, 409) : Response.json({ score: v.score, place: r.place });
}

/** One room. Sockets are "hibernatable": while people only wait in the lobby, the room sleeps and uses no quota. */
export class Room extends DurableObject<Env> {
  private m: Match | null = null;
  /** Set by matchmaking: the two pilots this room is for. Their first match counts for the rating. */
  private booked: string[] | null = null;
  /** Rating points won or lost in the match just decided, by seat. */
  private change: [number, number] | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // answered without waking the room
    void ctx.blockConcurrencyWhile(async () => {
      this.booked = (await ctx.storage.get<string[]>('booked')) ?? null;
      this.change = (await ctx.storage.get<[number, number]>('change')) ?? null;
      const kept = await ctx.storage.get<ReturnType<Match['keep']>>('match');
      if (kept) {
        this.m = Match.from(kept, Date.now());
        for (const ws of ctx.getWebSockets()) {
          const n = seatOf(ws);
          if (n >= 0) this.m.seats[n].here = true;
        }
      }
    });
  }
  async book(pair: string[]) {
    this.booked = pair;
    this.m = new Match();
    await this.ctx.storage.put({ booked: pair, match: this.m.keep() });
    await this.ctx.storage.setAlarm(Date.now() + HOUR);
  }
  async fetch(): Promise<Response> {
    if (this.ctx.getWebSockets().length > 8) return new Response('room is busy', { status: 429 });
    const [client, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const n = seatOf(ws),
      now = Date.now();
    if (typeof data !== 'string') {
      if (n < 0 || !this.m) return this.refuse(ws, 'say hello first');
      const r = this.m.inputs(n, new Uint8Array(data), now);
      if (typeof r === 'object') return this.refuse(ws, r.refuse);
      if (this.m.listen(now)) this.tellAll();
      const live = this.m.live(n);
      if (live)
        for (const o of this.ctx.getWebSockets()) if (seatOf(o) >= 0) say(o, { t: r === 'gap' && o === ws ? 'gap' : 'live', ...live });
      return this.settle(now);
    }
    let q: Record<string, unknown>;
    try {
      if (data.length > 300) throw 0;
      q = Object(JSON.parse(data));
    } catch {
      return this.refuse(ws, 'bad message');
    }
    if (q.t === 'hello') return this.hello(ws, q);
    if (n < 0 || !this.m) return this.refuse(ws, 'say hello first');
    const m = this.m;
    switch (q.t) {
      case 'ready': {
        const started = m.ready(n, q.on === true, crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000, now);
        await this.save();
        if (started) await this.ctx.storage.setAlarm(m.startAt + PATIENCE + 2000);
        this.tellAll();
        break;
      }
      case 'restore':
        if (m.phase === 'play') ws.send(m.tape(n));
        break;
      case 'leave':
        if (m.phase === 'play') m.quit(n);
        m.gone(n);
        ws.serializeAttachment(null);
        ws.close(1000, 'left');
        await this.settle(now);
        this.tellAll();
    }
  }
  /** `id` is a secret random number made by the player's browser. It is what proves that a returning player is the same one. */
  private async hello(ws: WebSocket, q: Record<string, unknown>) {
    if (typeof q.id !== 'string' || !/^[0-9a-f]{32}$/.test(q.id) || seatOf(ws) >= 0) return this.refuse(ws, 'bad message');
    if (!this.m) {
      if (q.host !== true) return this.refuse(ws, 'no such invitation');
      this.m = new Match();
      await this.ctx.storage.setAlarm(Date.now() + 2 * HOUR);
    }
    // A closed page that comes back without its tab memory may name the seat it had, but only while that seat is empty.
    const m = this.m,
      was = typeof q.was === 'string' ? m.seats.find(s => s.id === q.was && !s.here) : undefined,
      known = m.seats.some(s => s.id === q.id),
      id = was && !known ? was.id : q.id,
      who = this.booked && typeof q.key === 'string' ? await world(this.env).whois(q.key) : null;
    if (this.booked && (!who || !this.booked.includes(who.id))) return this.refuse(ws, 'room is full');
    // In a ranked room the seat belongs to the pilot, whatever device or tab they come back with.
    const n = m.join(who?.id ?? id, who?.name ?? (typeof q.name === 'string' ? q.name : ''));
    if (n < 0) return this.refuse(ws, 'room is full');
    for (const o of this.ctx.getWebSockets())
      if (o !== ws && seatOf(o) === n) {
        o.serializeAttachment(null);
        o.close(4000, 'opened somewhere else');
      }
    ws.serializeAttachment(n);
    await this.save();
    this.tellAll(ws, id);
  }
  webSocketClose(ws: WebSocket) {
    return this.away(ws);
  }
  webSocketError(ws: WebSocket) {
    return this.away(ws);
  }
  private async away(ws: WebSocket) {
    const n = seatOf(ws);
    if (n < 0 || !this.m) return;
    ws.serializeAttachment(null);
    this.m.gone(n);
    this.tellAll();
  }
  /** Runs every 15 s during a match to notice players who are gone, and later clears an abandoned room. */
  async alarm() {
    const m = this.m;
    if (!m) return;
    if (m.phase === 'play') {
      await this.settle(Date.now());
      await this.ctx.storage.setAlarm(Date.now() + ((m.phase as string) === 'play' ? 15_000 : 2 * HOUR));
    } else if (this.ctx.getWebSockets().length) await this.ctx.storage.setAlarm(Date.now() + 2 * HOUR);
    else {
      this.m = null;
      await this.ctx.storage.deleteAll();
    }
  }
  private async settle(now: number) {
    const r = this.m?.settle(now);
    if (!r) return;
    this.change = null;
    if (this.booked && this.m!.round === 1) {
      const [a, b] = this.m!.seats;
      const [up, down] = await world(this.env).duel(`${this.ctx.id}`, a.id, b.id, r.winner as 0 | 1 | -1, [
        r.tallies[0].total,
        r.tallies[1].total,
      ]);
      this.change = [up, down];
      await this.ctx.storage.put('change', this.change);
    }
    await this.save();
    this.tellAll();
  }
  private save() {
    return this.ctx.storage.put('match', this.m!.keep());
  }
  /** The whole state of the room, to everyone or first to a newcomer. Small, and only sent when something changed. */
  private tellAll(newcomer?: WebSocket, id?: string) {
    const m = this.m!;
    for (const ws of this.ctx.getWebSockets()) {
      const n = seatOf(ws);
      if (n < 0) continue;
      say(ws, {
        t: 'room',
        you: n,
        id: ws === newcomer && !this.booked ? id : undefined,
        phase: m.phase,
        round: m.round,
        seed: m.seed,
        startAt: m.startAt,
        now: Date.now(),
        have: m.seats[n].have,
        sides: m.sides(),
        live: m.phase === 'play' ? m.live(1 - n) : null,
        result: m.result,
        ranked: !!this.booked && m.round <= 1,
        change: this.change,
      });
    }
  }
  private refuse(ws: WebSocket, why: string) {
    say(ws, { t: 'no', why });
    const n = seatOf(ws);
    ws.close(4001, why);
    if (n >= 0) return this.away(ws);
  }
}
