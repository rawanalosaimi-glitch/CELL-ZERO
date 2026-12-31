/** The page's line to the World: account, friends, invitations, matchmaking and leaderboards. Offline copies never open it. */
import type { Pilot, Played, Row } from '../../online/book';
import { online } from './duel';
import type { Mission } from './challenge';
import { LEVELS } from '../content/campaign';
import type { Input } from '../sim/types';
import { newKey } from './names';
import { pack } from './tape';

export type { Pilot, Played, Row };
export type Friend = Pick<Pilot, 'id' | 'name' | 'avatar' | 'duel' | 'squad'> & { here?: boolean };
export interface Circle {
  friends: Friend[];
  asked: Friend[];
  waiting: Friend[];
  blocked: Friend[];
}
export interface Invite {
  kind: 'duel' | 'squad';
  code: string;
  from: string;
}
const KEY = 'cell-zero-key';
/** The device's secret. Without storage it lasts as long as the page, and the pilot is a passing guest. */
let secret = '';
export function deviceKey(): string {
  if (secret) return secret;
  try {
    secret = localStorage.getItem(KEY) ?? '';
    if (!/^[0-9a-f]{64}$/.test(secret)) localStorage.setItem(KEY, (secret = newKey()));
  } catch {
    secret = newKey();
  }
  return secret;
}
const NONE: Circle = { friends: [], asked: [], waiting: [], blocked: [] };

export class Net {
  me: Pilot | null = null;
  circle: Circle = NONE;
  invites: Invite[] = [];
  /** Looking for a ranked duel since then, in ms. 0 when not. */
  seeking = 0;
  /** Google client id, when the server has sign-in set up. */
  google = '';
  /** Anything above changed. */
  onChange: () => void = () => {};
  onMatch: (code: string) => void = () => {};
  onInvite: (i: Invite) => void = () => {};
  /** The pilot's save on the server, when one comes in. */
  onSave: (json: string) => void = () => {};
  private ws: WebSocket | null = null;
  private wait = new Map<number, { ok: (v: never) => void; no: (e: Error) => void }>();
  private n = 0;
  private tries = 0;
  private name = '';
  private avatar = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private heard = 0;
  private closed = false;

  get up() {
    return this.me !== null && this.ws?.readyState === 1;
  }
  start(name: string, avatar: number) {
    if (!online()) return;
    this.name = name;
    this.avatar = avatar;
    this.connect();
    setInterval(() => {
      if (this.ws?.readyState !== 1) return;
      if (performance.now() - this.heard > 45_000) this.ws.close();
      else this.ws.send('ping');
    }, 20_000);
    window.addEventListener('online', () => this.connect());
  }
  private connect() {
    if (this.closed || (this.ws && this.ws.readyState < 2)) return;
    clearTimeout(this.timer);
    const ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/world`);
    this.ws = ws;
    this.heard = performance.now();
    ws.onopen = async () => {
      try {
        const r = await this.ask<{ me: Pilot; save: string | null; google: string } & Circle>('enter', {
          key: deviceKey(),
          name: this.name,
          avatar: this.avatar,
        });
        this.tries = 0;
        this.google = r.google;
        this.entered(r);
      } catch {
        ws.close();
      }
    };
    ws.onmessage = e => ws === this.ws && this.hear(String(e.data));
    ws.onclose = () => {
      if (ws !== this.ws) return;
      this.ws = null;
      for (const w of this.wait.values()) w.no(new Error('connection lost'));
      this.wait.clear();
      this.seeking = 0;
      this.timer = setTimeout(() => this.connect(), Math.min(30_000, 1000 * 2 ** this.tries++));
      this.onChange();
    };
  }
  private entered(r: { me: Pilot; save: string | null } & Circle) {
    this.me = r.me;
    this.circle = r;
    if (r.save) this.onSave(r.save);
    this.onChange();
  }
  private hear(data: string) {
    this.heard = performance.now();
    if (data === 'pong') return;
    const m = JSON.parse(data);
    if (m.n) {
      const w = this.wait.get(m.n);
      this.wait.delete(m.n);
      if (m.no) w?.no(new Error(m.no));
      else w?.ok(m.ok as never);
      return;
    }
    if (m.push === 'friends') void this.friends();
    if (m.push === 'match') {
      this.seeking = 0;
      this.onMatch(m.code);
    }
    if (m.push === 'invite') {
      this.invites = [m, ...this.invites.filter(i => i.code !== m.code)].slice(0, 5);
      this.onInvite(m);
      this.onChange();
    }
  }
  ask<T>(op: string, args: object = {}): Promise<T> {
    if (this.ws?.readyState !== 1) return Promise.reject(new Error('not connected'));
    const n = ++this.n;
    this.ws.send(JSON.stringify({ n, op, ...args }));
    return new Promise<T>((ok, no) => {
      this.wait.set(n, { ok: ok as (v: never) => void, no });
      setTimeout(() => this.wait.delete(n) && no(new Error('no answer')), 10_000);
    });
  }
  async friends() {
    this.circle = await this.ask<Circle>('friends');
    this.onChange();
  }
  /** Add, accept, remove or block. Returns what happened, for the player to read. */
  async social(op: 'add' | 'drop' | 'block', id: string, report = false): Promise<string> {
    const r = await this.ask<Circle & { how?: string }>(op, { id, report });
    this.circle = r;
    this.onChange();
    return op === 'add' ? (r.how === 'friend' ? 'You are friends now.' : 'Request sent.') : '';
  }
  private naming: ReturnType<typeof setTimeout> | undefined;
  /** Sent once the player has stopped typing. */
  rename(name: string, avatar: number) {
    if (this.name === name && this.avatar === avatar) return;
    this.name = name;
    this.avatar = avatar;
    clearTimeout(this.naming);
    this.naming = setTimeout(() => {
      if (this.up)
        void this.ask<Pilot>('name', { name, avatar }).then(
          me => (this.me = me),
          () => {},
        );
    }, 800);
  }
  private saving: ReturnType<typeof setTimeout> | undefined;
  /** Copies the save to the server a moment after the last change. */
  keep(json: () => string) {
    clearTimeout(this.saving);
    this.saving = setTimeout(() => this.up && void this.ask('save', { save: json() }).catch(() => {}), 4000);
  }
  async seek(on: boolean) {
    this.seeking = on ? Date.now() : 0;
    this.onChange();
    await this.ask(on ? 'seek' : 'stop').catch(() => {
      this.seeking = 0;
    });
    this.onChange();
  }
  async signIn(token: string) {
    this.entered(await this.ask('google', { token }));
  }
  /** Deletes the account and forgets this device's secret. */
  async erase() {
    await this.ask('erase');
    this.closed = true;
    this.me = null;
    this.circle = NONE;
    this.ws?.close();
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* nothing was stored */
    }
    this.onChange();
  }
}
/** Hands in a ranked or daily run. Only the inputs are sent, the server works out the score. */
export async function submit(m: Mission, inputs: readonly Input[]): Promise<{ score: number; place: number }> {
  const q = new URLSearchParams({ mode: m.mode, level: LEVELS[m.level].id, day: String(m.day) }),
    r = await fetch(`/run?${q}`, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream', authorization: 'Bearer ' + deviceKey() },
      body: pack(inputs) as BodyInit,
      signal: AbortSignal.timeout(30_000),
    }),
    j = (await r.json()) as { score: number; place: number; error?: string };
  if (!r.ok) throw new Error(j.error ?? 'not accepted');
  return j;
}
