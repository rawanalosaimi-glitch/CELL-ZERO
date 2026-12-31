/** One squad room on the server: it relays inputs, closes turns, and flies the finished mission again to work out the score. */
import { DurableObject } from 'cloudflare:workers';
import { Crew, kitOf, type Kit } from '../src/game/crew';
import type { Env } from './worker';
import { say, seatOf, world } from './room';

const HOUR = 3_600_000,
  /** Ticks between two copies on disk. A restart in between is healed by the pilots' own copies. */
  PAGE = 300;

export class Squad extends DurableObject<Env> {
  private c: Crew | null = null;
  private saved = 0;
  private gain = 0;
  private judged = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    void ctx.blockConcurrencyWhile(async () => {
      const kept = await ctx.storage.get<ReturnType<Crew['keep']>>('crew');
      if (!kept) return;
      const pages = [...(await ctx.storage.list<Uint8Array>({ prefix: 'log:' })).values()],
        log = new Uint8Array(pages.reduce((n, p) => n + p.length, 0));
      let at = 0;
      for (const p of pages) {
        log.set(p, at);
        at += p.length;
      }
      this.c = Crew.from(kept, log);
      this.saved = this.c.ticks;
      this.gain = (await ctx.storage.get<number>('gain')) ?? 0;
      for (const ws of ctx.getWebSockets()) if (this.c.seats[seatOf(ws)]) this.c.seats[seatOf(ws)].here = true;
    });
  }
  async fetch(): Promise<Response> {
    if (this.ctx.getWebSockets().length > 10) return new Response('room is busy', { status: 429 });
    const [client, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const n = seatOf(ws),
      now = Date.now(),
      c = this.c;
    if (typeof data !== 'string') {
      if (n < 0 || !c) return this.refuse(ws, 'say hello first');
      if (data.byteLength < 4) return this.refuse(ws, 'bad message');
      const from = new DataView(data).getUint32(0),
        body = new Uint8Array(data, 4);
      if (from >= 0x80000000) {
        c.refill(from - 0x80000000, body);
        return;
      }
      const bad = c.inputs(n, from, body, now);
      if (bad) return this.refuse(ws, bad);
      return this.relay(now);
    }
    let q: Record<string, unknown>;
    try {
      if (data.length > 600) throw 0;
      q = Object(JSON.parse(data));
    } catch {
      return this.refuse(ws, 'bad message');
    }
    if (q.t === 'hello') return this.hello(ws, q);
    if (n < 0 || !c) return this.refuse(ws, 'say hello first');
    if (q.t === 'ready') {
      const started = c.ready(n, q.on === true, kitOf(q.kit), crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000, now);
      if (started) {
        this.saved = this.judged = this.gain = 0;
        const old = await this.ctx.storage.list({ prefix: 'log:' });
        await this.ctx.storage.delete([...old.keys()]);
        await this.ctx.storage.setAlarm(now + HOUR);
      }
      await this.save();
      this.tellAll();
    } else if (q.t === 'over') await this.settle();
    else if (q.t === 'leave') {
      ws.serializeAttachment(null);
      ws.close(1000, 'left');
      this.left(n);
    }
  }
  private relay(now: number) {
    const c = this.c!;
    if (c.listen(now)) this.tellAll();
    const t = c.close(now);
    if (!t) return;
    this.broadcast(t.from, t.bytes);
    if (c.ticks - this.saved >= PAGE) {
      const wide = c.wide;
      void this.ctx.storage.put('log:' + String(this.saved).padStart(6, '0'), c.log.slice(this.saved * wide, c.ticks * wide));
      this.saved = c.ticks;
    }
  }
  private broadcast(from: number, bytes: Uint8Array, only?: WebSocket) {
    const b = new Uint8Array(4 + bytes.length);
    new DataView(b.buffer).setUint32(0, from);
    b.set(bytes, 4);
    for (const ws of only ? [only] : this.ctx.getWebSockets())
      if (seatOf(ws) >= 0)
        try {
          ws.send(b);
        } catch {
          /* closing */
        }
  }
  private async hello(ws: WebSocket, q: Record<string, unknown>) {
    if (seatOf(ws) >= 0 || typeof q.key !== 'string') return this.refuse(ws, 'bad message');
    const me = await world(this.env).whois(q.key);
    if (!me) return this.refuse(ws, 'unknown pilot');
    if (!this.c) {
      if (q.host !== true) return this.refuse(ws, 'no such squad');
      this.c = new Crew();
      await this.ctx.storage.setAlarm(Date.now() + 2 * HOUR);
    }
    const c = this.c,
      n = c.join(me.id, me.name, kitOf(q.kit), Date.now());
    if (n < 0) return this.refuse(ws, 'squad is full');
    for (const o of this.ctx.getWebSockets())
      if (o !== ws && seatOf(o) === n) {
        o.serializeAttachment(null);
        o.close(4000, 'opened somewhere else');
      }
    ws.serializeAttachment(n);
    await this.save();
    this.tellAll();
    if (c.phase !== 'play') return;
    const have = q.round === c.round && Number.isInteger(q.have) ? Number(q.have) : 0;
    if (have > c.ticks) say(ws, { t: 'fill', from: c.ticks });
    else if (have < c.ticks) this.broadcast(have, c.log.slice(have * c.wide), ws);
  }
  /** Once a pilot says it is over, the server looks for itself. */
  private async settle() {
    const c = this.c!;
    if (c.phase !== 'play' || ++this.judged > 12) return;
    const round = c.round,
      ids = c.seats.map(s => s.id),
      r = c.judge();
    if (!r) return;
    this.reseat(ids);
    this.gain = await world(this.env).squad(`${this.ctx.id}:${round}:${c.seed}`, ids, r.won, r.total);
    await this.ctx.storage.put('gain', this.gain);
    await this.save();
    this.tellAll();
  }
  /** Seats move up when somebody has gone. Every socket must follow its pilot. */
  private reseat(before: string[]) {
    for (const ws of this.ctx.getWebSockets()) {
      const n = seatOf(ws);
      if (n >= 0) ws.serializeAttachment(this.c!.seats.findIndex(s => s.id === before[n]));
    }
  }
  private left(n: number) {
    const c = this.c;
    if (n < 0 || !c) return;
    const before = c.seats.map(s => s.id);
    if (c.gone(n)) this.reseat(before);
    void this.save();
    this.tellAll();
  }
  webSocketClose(ws: WebSocket) {
    const n = seatOf(ws);
    ws.serializeAttachment(null);
    this.left(n);
  }
  webSocketError(ws: WebSocket) {
    this.webSocketClose(ws);
  }
  async alarm() {
    if (this.ctx.getWebSockets().length) return this.ctx.storage.setAlarm(Date.now() + 2 * HOUR);
    this.c = null;
    await this.ctx.storage.deleteAll();
  }
  private save() {
    return this.ctx.storage.put('crew', this.c!.keep());
  }
  private tellAll() {
    const c = this.c!,
      seats = c.seats.map(({ name, kit, here, ready }: { name: string; kit: Kit; here: boolean; ready: boolean }) => ({
        name,
        kit,
        here,
        ready,
      }));
    for (const ws of this.ctx.getWebSockets()) {
      const you = seatOf(ws);
      if (you < 0) continue;
      const { phase, round, seed, startAt, result } = c;
      say(ws, { t: 'room', you, phase, round, seed, startAt, now: Date.now(), seats, result, gain: this.gain });
    }
  }
  private refuse(ws: WebSocket, why: string) {
    const n = seatOf(ws);
    ws.serializeAttachment(null);
    say(ws, { t: 'no', why });
    ws.close(4001, why);
    this.left(n);
  }
}
