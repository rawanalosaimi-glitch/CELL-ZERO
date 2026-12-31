/**
 * The World: one Durable Object with every pilot's record. Each open game keeps one socket to it for friends, invitations,
 * matchmaking and leaderboards. The socket may sleep, so a pilot who only sits in the lobby uses no quota.
 */
import { DurableObject } from 'cloudflare:workers';
import { isCode, newCode } from '../src/game/names';
import { readGoogle, type Key } from './auth';
import { Book, No, type Sql } from './book';
import type { Env } from './worker';

/** Kept on the socket itself, so it survives when the World sleeps. */
interface Tag {
  id: string;
  key: string;
  /** Looking for a ranked duel since then. 0 when not. */
  seek: number;
}
type Ask = Record<string, unknown> & { n?: number; op?: string };
/** Requests one pilot may send in ten seconds. */
const BUDGET = 40;

export class World extends DurableObject<Env> {
  private book: Book;
  private spent = new Map<WebSocket, { since: number; n: number }>();
  private keys: { at: number; list: Key[] } = { at: 0, list: [] };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.book = new Book(((q, ...v) => ctx.storage.sql.exec(q, ...v).toArray()) as Sql);
  }
  async fetch(): Promise<Response> {
    const [client, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    return new Response(null, { status: 101, webSocket: client });
  }
  // ---------- called by the rooms and by the worker ----------
  async whois(key: string) {
    const id = await this.book.whois(key);
    return id ? this.book.pilot(id) : null;
  }
  duel(match: string, a: string, b: string, winner: 0 | 1 | -1, points: [number, number]) {
    return this.book.duel(match, a, b, winner, points, Date.now());
  }
  squad(match: string, crew: string[], won: boolean, score: number) {
    return this.book.squad(match, crew, won, score, Date.now());
  }
  /** Stores a score the Judge has worked out. */
  record(pilot: string, tape: string, board: string, score: number): { place: number } | { no: string } {
    try {
      this.book.stamp(tape, pilot);
      this.book.score(pilot, board, score, Date.now());
      return { place: this.book.board(board, Date.now()).find(r => r.id === pilot)?.place ?? 0 };
    } catch (e) {
      if (e instanceof No) return { no: e.message };
      throw e;
    }
  }
  // ---------- sockets ----------
  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const now = Date.now(),
      spent = this.spent.get(ws) ?? { since: now, n: 0 };
    if (now - spent.since > 10_000) Object.assign(spent, { since: now, n: 0 });
    this.spent.set(ws, spent);
    if (++spent.n > BUDGET) return ws.close(4008, 'too many requests');
    let q: Ask;
    try {
      if (typeof data !== 'string' || data.length > 70_000) throw 0;
      q = Object(JSON.parse(data));
    } catch {
      return ws.close(4001, 'bad message');
    }
    try {
      say(ws, { n: q.n, ok: (await this.answer(ws, q, now)) ?? null });
    } catch (e) {
      if (!(e instanceof No)) console.error(e);
      say(ws, { n: q.n, no: e instanceof No ? e.message : 'something went wrong' });
    }
  }
  private async answer(ws: WebSocket, q: Ask, now: number): Promise<unknown> {
    const b = this.book,
      text = (k: string) => (typeof q[k] === 'string' ? (q[k] as string) : '');
    if (q.op === 'enter') {
      const { id, made } = await b.enter(text('key'), text('name'), Number(q.avatar), now);
      ws.serializeAttachment({ id, key: text('key'), seek: 0 } satisfies Tag);
      this.nudge(id);
      return { me: b.pilot(id), made, save: b.saved(id), google: this.env.GOOGLE_CLIENT_ID || '', ...this.circle(id) };
    }
    const tag = tagOf(ws);
    if (!tag) throw new No('enter first');
    const me = tag.id,
      other = text('id').toUpperCase();
    switch (q.op) {
      case 'name':
        b.rename(me, text('name'), Number(q.avatar));
        this.nudge(me);
        return b.pilot(me);
      case 'save':
        return b.keep(me, text('save'));
      case 'friends':
        return this.circle(me);
      case 'add': {
        const how = b.befriend(me, other);
        this.push(other, { push: 'friends' });
        return { how, ...this.circle(me) };
      }
      case 'drop':
        b.unfriend(me, other);
        this.push(other, { push: 'friends' });
        return this.circle(me);
      case 'block':
        b.block(me, other, q.report === true);
        this.push(other, { push: 'friends' });
        return this.circle(me);
      case 'invite': {
        const code = text('code'),
          kind = q.kind === 'squad' ? 'squad' : 'duel';
        if (!isCode(code) || !b.areFriends(me, other)) throw new No('only friends can be invited');
        if (!this.push(other, { push: 'invite', kind, code, from: b.pilot(me).name })) throw new No('your friend is not online');
        return null;
      }
      case 'seek':
        ws.serializeAttachment({ ...tag, seek: now });
        return this.pair(ws, me);
      case 'stop':
        ws.serializeAttachment({ ...tag, seek: 0 });
        return null;
      case 'board':
        return b.board(text('board'), now, q.near === true ? me : undefined);
      case 'history':
        return b.history(me);
      case 'google': {
        const who = this.env.GOOGLE_CLIENT_ID
          ? await readGoogle(text('token'), await this.certs(now), this.env.GOOGLE_CLIENT_ID, now)
          : null;
        if (!who) throw new No('Google sign-in was not accepted');
        const id = await b.google(tag.key, me, who);
        ws.serializeAttachment({ ...tag, id });
        return { me: b.pilot(id), save: b.saved(id), ...this.circle(id) };
      }
      case 'erase':
        b.erase(me);
        ws.serializeAttachment(null);
        return null;
    }
    throw new No('unknown request');
  }
  webSocketClose(ws: WebSocket) {
    this.left(ws);
  }
  webSocketError(ws: WebSocket) {
    this.left(ws);
  }
  private left(ws: WebSocket) {
    const tag = tagOf(ws);
    this.spent.delete(ws);
    ws.serializeAttachment(null);
    if (tag) this.nudge(tag.id);
  }
  /** Friends, with who is here now. */
  private circle(id: string) {
    const c = this.book.friends(id),
      here = new Set(this.ctx.getWebSockets().map(w => tagOf(w)?.id));
    return { ...c, friends: c.friends.map(f => ({ ...f, here: here.has(f.id) })) };
  }
  /** Tells the friends of a pilot to look again. */
  private nudge(id: string) {
    let list: { id: string }[] = [];
    try {
      list = this.book.friends(id).friends;
    } catch {
      /* the pilot was erased */
    }
    for (const f of list) this.push(f.id, { push: 'friends' });
  }
  private push(id: string, m: object): boolean {
    const to = this.ctx.getWebSockets().filter(w => tagOf(w)?.id === id);
    for (const w of to) say(w, m);
    return to.length > 0;
  }
  /** Takes the waiting pilot with the nearest rating. With few players online, any fair opponent beats no opponent. */
  private async pair(ws: WebSocket, me: string) {
    const mine = this.book.pilot(me).duel;
    let best: WebSocket | null = null,
      gap = Infinity;
    for (const w of this.ctx.getWebSockets()) {
      const t = tagOf(w);
      if (w === ws || !t?.seek || t.id === me || this.book.blocked(me, t.id)) continue;
      const d = Math.abs(this.book.pilot(t.id).duel - mine);
      if (d < gap) {
        gap = d;
        best = w;
      }
    }
    if (!best) return { waiting: true };
    const rival = tagOf(best)!,
      code = newCode();
    best.serializeAttachment({ ...rival, seek: 0 });
    ws.serializeAttachment({ ...tagOf(ws)!, seek: 0 });
    await this.env.ROOMS.get(this.env.ROOMS.idFromName(code)).book([me, rival.id]);
    for (const w of [ws, best]) say(w, { push: 'match', code });
    return { waiting: false };
  }
  /** Google's public signing keys, looked up at most once an hour. */
  private async certs(now: number): Promise<Key[]> {
    if (now - this.keys.at > 3_600_000) {
      const r = await fetch('https://www.googleapis.com/oauth2/v3/certs');
      if (r.ok) this.keys = { at: now, list: ((await r.json()) as { keys: Key[] }).keys };
    }
    return this.keys.list;
  }
}
const tagOf = (ws: WebSocket) => ws.deserializeAttachment() as Tag | null;
function say(ws: WebSocket, m: object) {
  try {
    ws.send(JSON.stringify(m));
  } catch {
    /* closing */
  }
}
