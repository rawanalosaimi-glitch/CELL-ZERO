/**
 * Feasibility test, not shipped. One Durable Object is one match.
 * Duel: each player sends inputs; the server runs the same rules on them, so every score is the server's own.
 * Relay: each player's inputs are passed to the others, which is what a shared Squad mission would need.
 */
import { DurableObject } from 'cloudflare:workers';
import { BYTES, unpack } from '../src/game/tape';
import { createRun, finalScore, hashState, step } from '../src/sim/step';
import type { State } from '../src/sim/types';
import { guestToken, readGuest } from '../online/auth';

interface Env {
  ROOMS: DurableObjectNamespace<Room>;
  SECRET: string;
}
const RUN = { level: 0, seed: 7, from: 2 }, // the last stretch and the boss, so one match fits in a minute
  AHEAD = 90; // ticks a player may be ahead of the clock before it counts as a speed hack
interface Seat {
  id: string;
  ws: WebSocket | null;
  sim: State;
  have: number;
  tape: Uint8Array[];
  told: number;
}
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/guest') return new Response(await guestToken(env.SECRET), { headers: { 'access-control-allow-origin': '*' } });
    const id = await readGuest(env.SECRET, url.searchParams.get('token') ?? '');
    if (!id) return new Response('sign in first', { status: 401 });
    const room = env.ROOMS.get(env.ROOMS.idFromName(url.pathname));
    url.searchParams.set('id', id);
    return room.fetch(new Request(url, req));
  },
};
export class Room extends DurableObject<Env> {
  private seats: Seat[] = [];
  private startAt = 0;
  private count = { in: 0, out: 0 };

  async fetch(req: Request): Promise<Response> {
    const q = new URL(req.url).searchParams,
      id = q.get('id')!,
      relay = q.get('mode') === 'relay';
    let seat = this.seats.find(s => s.id === id);
    if (!seat) {
      if (this.seats.length >= (relay ? 4 : 2)) return new Response('room is full', { status: 409 });
      seat = { id, ws: null, sim: createRun(RUN), have: 0, tape: [], told: 0 };
      this.seats.push(seat);
    }
    const [client, ws] = Object.values(new WebSocketPair()),
      me = seat;
    ws.accept();
    ws.binaryType = 'arraybuffer';
    me.ws?.close(4000, 'replaced');
    me.ws = ws;
    ws.addEventListener('message', e => {
      this.count.in++;
      if (typeof e.data === 'string') {
        if (e.data === 'count') this.say(me, { t: 'count', ...this.count });
        return;
      }
      const b = new Uint8Array(e.data as ArrayBuffer);
      if (relay) {
        for (const o of this.seats)
          if (o !== me) {
            this.count.out++;
            o.ws?.send(b);
          }
      } else this.inputs(me, b);
    });
    ws.addEventListener('close', () => {
      if (me.ws === ws) me.ws = null;
      this.all({ t: 'left', seat: this.seats.indexOf(me) });
    });
    this.say(me, { t: 'welcome', seat: this.seats.indexOf(me), run: RUN, have: me.have, startAt: this.startAt, now: Date.now() });
    if (q.get('fresh') === '1' && me.have) for (const part of me.tape) me.ws.send(part); // a reloaded page gets its own run back
    if (!this.startAt && this.seats.length === (relay ? Number(q.get('n') ?? 4) : 2)) {
      this.startAt = Date.now() + 400;
      this.all({ t: 'go', startAt: this.startAt, now: Date.now() });
    }
    return new Response(null, { status: 101, webSocket: client });
  }
  private say(s: Seat, m: object) {
    this.count.out++;
    try {
      s.ws?.send(JSON.stringify(m));
    } catch {
      s.ws = null;
    }
  }
  private all(m: object) {
    for (const s of this.seats) this.say(s, m);
  }
  private refuse(s: Seat, why: string) {
    this.say(s, { t: 'refused', why });
    s.ws?.close(4001, why);
    s.ws = null;
  }
  /** First four bytes: the tick these inputs start at. Repeats are skipped and gaps asked for again. */
  private inputs(me: Seat, b: Uint8Array) {
    if (!this.startAt || b.length < 4 + BYTES || b.length > 4 + BYTES * 1200) return this.refuse(me, 'bad message');
    const from = new DataView(b.buffer).getUint32(0);
    if (from > me.have) return this.say(me, { t: 'resend', have: me.have });
    const fresh = b.slice(4 + (me.have - from) * BYTES);
    if (!fresh.length) return this.say(me, { t: 'ack', have: me.have });
    let list;
    try {
      list = unpack(fresh);
    } catch {
      return this.refuse(me, 'impossible input');
    }
    if (me.have + list.length > ((Date.now() - this.startAt) * 60) / 1000 + AHEAD) return this.refuse(me, 'faster than time');
    for (const i of list) {
      if (me.sim.outcome !== 'playing') break;
      step(me.sim, i);
      me.have++;
    }
    me.tape.push(fresh);
    const s = me.sim,
      over = s.outcome !== 'playing';
    if (over || me.have - me.told >= 15) {
      me.told = me.have;
      this.all({
        t: 'live',
        seat: this.seats.indexOf(me),
        have: me.have,
        score: Math.round(s.score),
        tissue: Math.round(s.tissue),
        dose: Math.round((s.dose / s.doseMax) * 100),
        outcome: s.outcome,
      });
    }
    if (over && this.seats.every(x => x.sim.outcome !== 'playing'))
      this.all({
        t: 'result',
        players: this.seats.map(x => ({ outcome: x.sim.outcome, score: finalScore(x.sim).total, ticks: x.have, hash: hashState(x.sim) })),
      });
  }
}
