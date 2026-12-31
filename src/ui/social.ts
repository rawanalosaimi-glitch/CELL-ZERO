/** Everything that involves other people: friends, invitations, ranked search, leaderboards, match history and the account. */
import { CAMPAIGN, LEVELS } from '../content/campaign';
import { dayOf } from '../game/challenge';
import { online } from '../game/duel';
import type { Friend, Invite, Net, Played, Row } from '../game/net';
import type { Progress } from '../game/progress';
import { DUEL_AT, SQUAD_AT, TIERS, tierOf } from '../game/ranks';
import * as pages from './pages';
import { avatar, icon, num, safe } from './parts';

const OFFLINE =
  '<p class="note">This copy of the game runs without a server. Accounts, friends and world rankings need the online version.</p>';
const tier = (points: number, at: readonly number[]) => TIERS[tierOf(points, at)];
/** The World rankings, by mode. */
const BOARDS: readonly { mode: string; name: string; list: readonly (readonly [string, string])[] }[] = [
  {
    mode: 'solo',
    name: 'Solo Campaign',
    list: [
      ['global', 'All levels'],
      ['weekly', 'This week'],
      ...LEVELS.map((L, i) => [`level:${L.id}`, CAMPAIGN[i].organ] as const),
      ['daily', 'Daily'],
    ],
  },
  {
    mode: 'duel',
    name: 'Radiation Duel',
    list: [
      ['duel', 'Rating'],
      ['cup', 'Physics Championship'],
    ],
  },
  { mode: 'squad', name: 'Squad Campaign', list: [['squad', 'Best mission']] },
];
export class Social {
  board = 'level:skin';
  near = false;
  /** Draws whatever page is open again, from the caller. */
  redraw: () => void = () => {};
  onInvite: (friend: string, kind: Invite['kind']) => void = () => {};
  onJoin: (i: Invite) => void = () => {};
  private said = '';
  private rows: { key: string; rows: Row[] | string } = { key: '', rows: [] };
  private past: Played[] | null = null;
  constructor(
    private net: Net,
    private p: Progress,
  ) {
    document.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-s]');
      if (b && !b.disabled) void this.act(b.dataset.s!, b.dataset.id ?? '');
    });
  }
  private async act(what: string, id: string) {
    const n = this.net;
    try {
      this.said = '';
      if (what === 'add') {
        const typed = (id || document.querySelector<HTMLInputElement>('#friendid')!.value).trim().toUpperCase();
        this.said = await n.social('add', typed);
      } else if (what === 'drop' || what === 'block') await n.social(what, id);
      else if (what === 'report') await n.social('block', id, true);
      else if (what === 'duel' || what === 'squad') return this.onInvite(id, what);
      else if (what === 'copy') {
        await navigator.clipboard.writeText(n.me!.id);
        this.said = 'Copied.';
      } else if (what === 'near') this.near = id === '1';
      else if (what === 'seek') return void n.seek(!n.seeking);
      else if (what === 'google') return void (await this.google());
      else if (what === 'erase') {
        if (!confirm('Delete your online account, friends, ratings and scores? Progress on this device stays.')) return;
        await n.erase();
      } else if (what === 'join' || what === 'later') {
        const i = n.invites.find(v => v.code === id);
        n.invites = n.invites.filter(v => v.code !== id);
        this.toast();
        if (what === 'join' && i) this.onJoin(i);
        return;
      }
    } catch (e) {
      this.said = e instanceof Error ? e.message[0].toUpperCase() + e.message.slice(1) + '.' : 'That did not work.';
    }
    this.redraw();
  }
  // ---------- friends ----------
  /** Row in the lobby. */
  item(): string {
    if (!online()) return '';
    const c = this.net.circle,
      here = c.friends.filter(f => f.here).length;
    return `<button data-a="friends">${icon('friends')}<span><b>Friends</b><small>${!this.net.up ? 'Connecting' : c.asked.length ? `${c.asked.length} new request${c.asked.length > 1 ? 's' : ''}` : `${here} online`}</small></span></button>`;
  }
  friends(): string {
    const head = pages.bar(this.p, 'Friends');
    if (!online()) return head + OFFLINE;
    const n = this.net;
    if (!n.me) return `${head}<p>Connecting to the server.</p>`;
    const row = (f: Friend, buttons: string, line = '') =>
        `<li class="${f.here ? 'here' : ''}">${avatar(f.avatar)}<div><b>${safe(f.name)}</b><small>${line || (f.here ? 'Online' : 'Offline')}. ${tier(f.duel, DUEL_AT)} in Duel</small></div><span>${buttons}</span></li>`,
      b = (s: string, f: Friend, t: string, go = '') => `<button data-s="${s}" data-id="${f.id}" class="${go}">${t}</button>`,
      c = n.circle,
      list = (title: string, all: Friend[], f: (x: Friend) => string) =>
        all.length ? `<h3>${title}</h3><ul class="people">${all.map(f).join('')}</ul>` : '';
    return `${head}<div class="mine"><p>Your player ID</p><p class="bigcode select">${n.me.id}</p><button data-s="copy">Copy</button><label>Add a friend by player ID <input id="friendid" name="code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD2345"></label><button class="go" data-s="add">Send request</button></div><p class="said" role="status">${safe(this.said)}</p>
${list('Requests', c.asked, f => row(f, b('add', f, 'Accept', 'go') + b('drop', f, 'Ignore') + b('report', f, 'Block and report'), 'Wants to be your friend'))}
${
  c.friends.length
    ? list('Friends', c.friends, f =>
        row(f, (f.here ? b('squad', f, 'Squad', 'go') + b('duel', f, 'Duel', 'go') : '') + b('drop', f, 'Remove') + b('block', f, 'Block')),
      )
    : '<p>No friends yet. Send your player ID to someone, or type theirs.</p>'
}
${list('Waiting for an answer', c.waiting, f => row(f, b('drop', f, 'Cancel'), 'Request sent'))}${list('Blocked', c.blocked, f => row(f, b('add', f, 'Unblock'), 'Blocked'))}`;
  }
  /** Invitations float over every page, and wait at the edge during a mission. */
  toast() {
    let el = document.getElementById('invites');
    if (!el) {
      el = document.createElement('div');
      el.id = 'invites';
      el.setAttribute('role', 'status');
      document.body.append(el);
    }
    el.innerHTML = this.net.invites
      .slice(0, 1)
      .map(
        i =>
          `<p><b>${safe(i.from)}</b> invites you to ${i.kind === 'squad' ? 'a squad mission' : 'a duel'}.</p><button class="go" data-s="join" data-id="${i.code}">Join</button><button data-s="later" data-id="${i.code}">Not now</button>`,
      )
      .join('');
  }
  // ---------- ranked duels ----------
  ranked(): string {
    const n = this.net;
    if (!n.me) return '<p>Connecting to the server.</p>';
    const m = n.me,
      t = tierOf(m.duel, DUEL_AT),
      next = DUEL_AT[t + 1];
    return `<div class="card rankcard"><b>Ranked</b><strong>${TIERS[t]}, ${m.duel}</strong><p>${m.won} won, ${m.lost} lost, ${m.drawn} drawn.${next ? ` ${TIERS[t + 1]} starts at ${next}.` : ''}</p>${n.seeking ? '<p class="new" role="status">Looking for a pilot near your rating. You can keep this page open and wait, or practice below.</p>' : ''}<button class="${n.seeking ? '' : 'go'}" data-s="seek">${n.seeking ? 'Stop looking' : 'Find a ranked duel'}</button></div>`;
  }
  // ---------- leaderboards ----------
  ranks(): string {
    const today = dayOf(Date.now()),
      group = BOARDS.find(g => g.list.some(([k]) => k === this.board))!,
      name = this.board === 'daily' ? `daily:${today}` : this.board,
      own = this.board.startsWith('level:')
        ? this.p.boards['ranked:' + this.board.slice(6)]
        : this.board === 'daily'
          ? this.p.boards.daily?.filter(e => e.day === today)
          : undefined;
    const tabs = `<div class="tabs">${BOARDS.map(g => `<button data-board="${g.list[0][0]}" aria-pressed="${g === group}">${g.name}</button>`).join('')}</div><div class="tabs small">${group.list.map(([k, n]) => `<button data-board="${k}" aria-pressed="${k === this.board}">${n}</button>`).join('')}</div>`;
    const mine = own?.length
      ? `<ol class="table">${own.map((e, i) => `<li><i>${i + 1}</i><span>${new Date(e.day * 86_400_000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</span><b>${num(e.score)}</b></li>`).join('')}</ol>`
      : this.board.startsWith('level:')
        ? '<p>No ranked runs here yet. Complete the level, then choose Ranked run in its briefing.</p>'
        : this.board === 'daily'
          ? "<p>You have not finished today's challenge yet.</p>"
          : '';
    let world = '<p class="note">World rankings are not connected in this copy, so nobody else\'s scores are shown.</p>';
    if (online()) {
      const key = name + this.near;
      if (!this.net.up) this.rows = { key: '', rows: 'Connecting to the server.' };
      else if (this.rows.key !== key) {
        this.rows = { key, rows: 'Loading.' };
        void this.net
          .ask<Row[]>('board', { board: name, near: this.near })
          .catch((e: Error) => `The server did not answer: ${e.message}.`)
          .then(rows => {
            if (this.rows.key !== key) return;
            this.rows.rows = rows;
            this.redraw();
          });
      }
      const r = this.rows.rows;
      world = `<div class="tabs small"><button data-s="near" data-id="0" aria-pressed="${!this.near}">Everyone</button><button data-s="near" data-id="1" aria-pressed="${this.near}">Friends</button></div>${
        typeof r === 'string'
          ? `<p>${r}</p>`
          : r.length
            ? `<ol class="table">${r.map(e => `<li class="${e.id === this.net.me?.id ? 'me' : ''}"><i>${e.place}</i><span>${safe(e.name)}</span><b>${num(e.score)}</b></li>`).join('')}</ol>`
            : '<p>No results yet. Be the first.</p>'
      }`;
    }
    const about =
      this.board === 'cup'
        ? '<p>The Global Physics Championship restarts every Monday. A ranked win gives 3 points, a draw 1.</p>'
        : this.board === 'duel'
          ? '<p>Ratings change only in ranked duels, where the server flies both runs again.</p>'
          : this.board === 'squad'
            ? '<p>The best score of each pilot in a won squad mission.</p>'
            : '';
    return `${pages.bar(this.p, 'Leaderboards')}${tabs}${about}<div class="cols boards"><div><h3>All pilots</h3>${world}</div>${mine ? `<div><h3>Your results on this device</h3>${mine}</div>` : ''}</div>`;
  }
  /** Asks again next time, because something was just played. */
  stale() {
    this.rows = { key: '', rows: [] };
    this.past = null;
  }
  // ---------- account ----------
  account(): string {
    if (!online()) return OFFLINE;
    const n = this.net,
      m = n.me;
    if (!m) return '<p>Connecting to the server.</p>';
    if (!this.past) {
      this.past = [];
      void n
        .ask<Played[]>('history')
        .then(h => {
          this.past = h;
          if (h.length) this.redraw();
        })
        .catch(() => (this.past = null));
    }
    const past = this.past ?? [];
    return `<h3>Online account</h3><dl class="account"><dt>Player ID</dt><dd class="select">${m.id}</dd><dt>Radiation Duel</dt><dd>${tier(m.duel, DUEL_AT)}, ${m.duel}</dd><dt>Squad Campaign</dt><dd>${tier(m.squad, SQUAD_AT)}, ${num(m.squad)} points</dd><dt>Signed in as</dt><dd>${m.google ? 'Google account' : 'Guest. This device is your key'}</dd></dl><div class="row">${m.google ? '' : n.google ? '<button data-s="google">Continue with Google</button>' : '<p class="fine">Google sign-in is not set up on this server yet.</p>'}<button data-s="erase">Delete online account</button></div><div id="gbutton"></div><p class="said" role="status">${safe(this.said)}</p>${past.length ? `<h3>Recent matches</h3><ul class="past">${past.map(h => `<li class="${h.result}"><b>${{ won: 'Won', lost: 'Lost', drawn: 'Draw' }[h.result]}</b><span>${h.mode === 'squad' ? 'Squad mission' : `Duel against ${safe(h.rival) || 'a pilot who left'}`}</span><span>${num(h.score)}${h.mode === 'duel' ? ` to ${num(h.theirs)}` : ''}</span><em>${h.change > 0 ? '+' : ''}${h.change}</em></li>`).join('')}</ul>` : ''}`;
  }
  /** Google's own button. Its script loads only when a player asks for it. */
  private async google() {
    type Gis = { accounts: { id: { initialize(o: object): void; renderButton(el: HTMLElement, o: object): void } } };
    const w = window as unknown as { google?: Gis };
    if (!w.google?.accounts)
      await new Promise<void>((ok, no) => {
        const s = document.createElement('script');
        s.src = 'https://accounts.google.com/gsi/client';
        s.onload = () => ok();
        s.onerror = () => no(new Error('Google could not be reached'));
        document.head.append(s);
      });
    w.google!.accounts.id.initialize({
      client_id: this.net.google,
      callback: (r: { credential: string }) =>
        void this.net.signIn(r.credential).then(
          () => this.redraw(),
          e => {
            this.said = String(e.message);
            this.redraw();
          },
        ),
    });
    const el = document.getElementById('gbutton');
    if (el) w.google!.accounts.id.renderButton(el, { theme: 'filled_black', size: 'large' });
  }
}
