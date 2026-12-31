/** Every full-screen page: menu, campaign map, briefing, victory, defeat and the rest. Plain markup, no state of its own. */
import { BRIEFINGS } from '../content/medical';
import { CAMPAIGN, LEVELS, stageOf } from '../content/campaign';
import { advice, whyLost } from '../game/advice';
import { inviteUrl, online, type Duel } from '../game/duel';
import { PILOTS } from '../sim/bot';
import { PARTS, WEIGHTS, type Part, type Tally } from '../sim/duel';
import { daily, dayOf, type Mission } from '../game/challenge';
import {
  buy,
  canPlay,
  earnTips,
  goalOf,
  MEDALS,
  NEED,
  RANKS,
  rankOf,
  recordOf,
  seasonTiers,
  soloRank,
  type Item,
  type Progress,
  type Reward,
  needOf,
  SHIPS,
  type Paid,
} from '../game/progress';
import { cleanName } from '../game/names';
import type { Final } from '../sim/step';
import type { State } from '../sim/types';
import { WEAPONS } from '../sim/weapons';
import { CROSSFIRE_STAR } from '../sim/squad';
import { avatar, badge, clock, cr, $, num, pct, safe, stars } from './parts';
import * as pages from './pages';
import type { Social } from './social';
import type { SquadLink } from '../game/squad';
import { SQUAD } from '../sim/squad';
import { ORGAN_IDS, type LabState, type LabTab } from './pages';

export type Act =
  | 'home'
  | 'campaign'
  | 'brief'
  | 'launch'
  | 'ranked'
  | 'daily'
  | 'launch-daily'
  | 'ranks'
  | 'hangar'
  | 'pilot'
  | 'medals'
  | 'codex'
  | 'school'
  | 'tumor'
  | 'friends'
  | 'squad'
  | 'squad-create'
  | 'squad-join'
  | 'squad-ready'
  | 'squad-share'
  | 'squad-leave'
  | 'squad-resume'
  | 'settings'
  | 'resume'
  | 'retry'
  | 'restart'
  | 'pause'
  | 'duel'
  | 'duel-create'
  | 'duel-join'
  | 'duel-practice'
  | 'duel-ready'
  | 'duel-share'
  | 'duel-resume'
  | 'duel-leave';
/** Name, how to earn it, and what to show beside the points. */
const PART: Record<Part, [string, string, (t: Tally) => string]> = {
  tumor: ['Tumor', 'Destroy the tumor', t => pct(t.raw.tumor)],
  tissue: ['Healthy tissue', 'Spare healthy cells', t => pct(t.raw.tissue)],
  dose: ['Dose left', 'Use little dose', t => pct(t.raw.dose)],
  accuracy: ['Accuracy', 'Make shots count', t => pct(t.raw.accuracy)],
  time: ['Time', 'Finish fast', t => (t.won ? clock(t.ticks / 60) : 'not finished')],
};

export class Screens {
  onAct: (a: Act, level: number) => void = () => {};
  onChange: () => void = () => {};
  current = '';
  /** A page opened. The hangar moves its camera to suit it. */
  onPage: (name: string) => void = () => {};
  organ = 'skin';
  readonly lab: LabState = { tab: 'weapons', weapon: 0, ship: 0 };
  touch = false;
  constructor(
    private p: Progress,
    readonly people: Social,
  ) {
    const root = $('screen');
    root.addEventListener('click', e => {
      const at = (sel: string) => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>(sel);
        return b && !b.disabled ? b.dataset : null;
      };
      const act = at('[data-a]'),
        board = at('[data-board]'),
        spot = (e.target as HTMLElement).closest<HTMLElement>(
          '[data-weapon],[data-ship],[data-tab],[data-buy],[data-equip],[data-slot],[data-paint],[data-trail],[data-avatar],[data-more],[data-forget]',
        ),
        d = spot && !(spot as HTMLButtonElement).disabled ? spot.dataset : null;
      if (act) this.onAct(act.a as Act, Number(act.level ?? 0));
      if (d) this.choose(d);
      if (board) {
        this.people.board = board.board!;
        this.ranks();
      }
    });
    // The hologram shows the organ under the pointer.
    root.addEventListener('pointerover', e => {
      const o = (e.target as HTMLElement).closest<HTMLElement>('[data-organ]')?.dataset.organ;
      if (o && o !== this.organ) {
        this.organ = o;
        this.onPage(this.current);
      }
    });
    root.addEventListener('input', () => {
      for (const i of root.querySelectorAll('input')) {
        const [group, key] = i.name.split('.'),
          into = (key ? this.p.touch : this.p) as unknown as Record<string, unknown>;
        if (i.name === 'code') continue;
        if (i.name === 'name') this.p.name = cleanName(i.value);
        else into[key ?? group] = i.type === 'checkbox' ? i.checked : Number(i.value);
      }
      for (const i of root.querySelectorAll('select')) this.p.quality = Number(i.value);
      this.onChange();
    });
  }
  /** Everything that changes the loadout or the look of the ship. */
  private choose(d: DOMStringMap) {
    const p = this.p;
    if (d.more !== undefined) return this.brief(Number(d.more), true);
    if (d.forget) {
      p.ai = null;
      this.onChange();
      return this.tumor();
    }
    if (d.avatar !== undefined) {
      p.avatar = Number(d.avatar);
      this.onChange();
      return this.pilot();
    }
    if (d.tab) this.lab.tab = d.tab as LabTab;
    if (d.weapon) this.lab.weapon = Number(d.weapon);
    if (d.ship) this.lab.ship = Number(d.ship);
    if (d.equip && p.ships.includes(Number(d.equip))) p.ship = Number(d.equip);
    if (d.paint) p.paint = Number(d.paint);
    if (d.trail && p.trails.includes(Number(d.trail))) p.trail = Number(d.trail);
    if (d.slot) {
      const n = Number(d.slot),
        w = this.lab.weapon;
      if (p.loadout[1 - n] === w) p.loadout[1 - n] = p.loadout[n];
      p.loadout[n] = w;
    }
    if (d.buy) {
      const [kind, id] = d.buy.split(':');
      if (buy(p, { kind, id } as Item)) this.onBuy(kind);
    }
    this.onChange();
    this.hangar();
  }
  onBuy: (kind: string) => void = () => {};
  private show(name: string, html: string) {
    this.current = name;
    const s = $('screen');
    s.className = name;
    s.innerHTML = html;
    s.hidden = false;
    s.scrollTop = 0;
    this.onPage(name);
    if (navigator.userActivation?.hasBeenActive && !matchMedia('(pointer:coarse)').matches)
      s.querySelector<HTMLElement>('.go')?.focus({ preventScroll: true });
  }
  hide() {
    this.current = '';
    $('screen').hidden = true;
    $('screen').innerHTML = '';
  }
  private who() {
    const r = rankOf(this.p.xp),
      a = NEED(r),
      b = NEED(r + 1);
    return `<div class="who">${badge(r)}<div><b>${RANKS[r]}</b>Rank ${r + 1}. ${num(this.p.xp)} XP<span class="bar2"><i style="--w:${r > 8 ? 100 : ((this.p.xp - a) / (b - a)) * 100}%"></i></span></div></div>`;
  }
  home() {
    this.organ = ORGAN_IDS[goalOf(this.p).level];
    this.show('hangarpage home', pages.home(this.p, Date.now(), this.people.item()));
  }
  campaign() {
    this.organ = ORGAN_IDS[goalOf(this.p).level];
    this.show('hangarpage panelled campaign', pages.campaign(this.p));
  }
  brief(level: number, more = false) {
    this.organ = ORGAN_IDS[level];
    if (!this.p.seen.includes('brief:' + level)) {
      this.p.seen.push('brief:' + level);
      this.onChange();
    }
    this.show('hangarpage panelled brief', pages.brief(this.p, level, more, this.touch));
  }
  tumor() {
    this.show('hangarpage panelled codexpage', pages.tumor(this.p));
  }
  codex() {
    this.show('hangarpage panelled codexpage', pages.codex(this.p));
  }
  medals() {
    this.show('hangarpage panelled medalpage', pages.medals(this.p));
  }
  daily(now: number) {
    const m = daily(dayOf(now)),
      c = CAMPAIGN[m.level],
      open = canPlay(this.p, m.level),
      mine = (this.p.boards.daily ?? []).filter(e => e.day === m.day),
      left = 86_400_000 - (now % 86_400_000);
    this.show(
      'hangarpage panelled dailypage',
      `${pages.bar(this.p, 'Daily challenge')}<p class="big">${c.organ}: ${c.title}${m.mods.mirror ? ', mirrored' : ''}</p><p class="mission"><b>Today</b>${m.twist}.</p><p>Everyone gets the same mission and the same standard ship. Upgrades are off. No continues.</p><p>Your best today: <b class="inline">${mine.length ? num(mine[0].score) : 'none yet'}</b>. A new one starts in ${Math.floor(left / 3_600_000)} h ${Math.floor((left / 60_000) % 60)} min. The first win each day pays ${cr(800)}.</p><div class="row">${open ? '<button class="go" data-a="launch-daily">Launch</button>' : `<p class="new">Reach ${c.organ} in the campaign to fly this one.</p>`}</div>`,
    );
  }
  ranks() {
    this.show('hangarpage panelled ranks', this.people.ranks());
  }
  friends() {
    this.show('hangarpage panelled friendspage', this.people.friends());
  }
  hangar() {
    this.show('hangarpage panelled lab', pages.lab(this.p, this.lab));
  }
  pilot() {
    const p = this.p,
      solo = soloRank(p),
      rows = LEVELS.map((_, i) => {
        const r = recordOf(p, i);
        return `<tr><td><b>${CAMPAIGN[i].organ}</b><td>${r.clears ? `${stars(r.stars)}<td>${num(r.best)}<td>${clock(r.time)}<td>${pct(r.accuracy)}<td>${r.chain}` : '<td colspan="4">Not completed'}`;
      }).join('');
    this.show(
      'hangarpage panelled pilotpage',
      `${pages.bar(p, 'Pilot')}${this.who()}<label class="sign">Call sign <input name="name" maxlength="16" value="${safe(p.name)}" autocomplete="off" placeholder="Pilot"></label><div class="avatars">${Array.from({ length: 8 }, (_, i) => `<button data-avatar="${i}" aria-pressed="${p.avatar === i}" aria-label="Avatar ${i + 1}">${avatar(i)}</button>`).join('')}</div>${this.people.account()}<h3>Personal records</h3><p>Solo rank: ${seasonTiers[solo.tier]}, ${solo.points} points.</p><div class="wide"><table class="records"><tr><th>Level<th>Stars<th>Best score<th>Fastest<th>Accuracy<th>Chain</tr>${rows}</table></div>`,
    );
  }
  settings(paused = false) {
    const p = this.p,
      c = (n: keyof Progress, l: string) => `<label><input type="checkbox" name="${n}" ${p[n] ? 'checked' : ''}>${l}</label>`,
      r = (n: keyof Progress, l: string) =>
        `<label>${l}<input type="range" name="${n}" min="0" max="1" step="0.05" value="${p[n]}"></label>`;
    const t = p.touch,
      tr = (n: 'look' | 'stick' | 'size' | 'opacity', l: string, lo: number, hi: number) =>
        `<label>${l}<input type="range" name="touch.${n}" min="${lo}" max="${hi}" step="0.05" value="${t[n]}"></label>`,
      tc = (n: 'haptics' | 'lefty' | 'depth', l: string) =>
        `<label><input type="checkbox" name="touch.${n}" ${t[n] ? 'checked' : ''}>${l}</label>`,
      thumbs = `<div class="thumbs"><h3>Touch controls</h3>${tr('look', 'Camera sensitivity', 0.3, 2.5)}${tr('stick', 'Joystick sensitivity', 0.5, 2)}${tr('size', 'Button size', 0.8, 1.3)}${tr('opacity', 'Button opacity', 0.35, 1)}${tc('haptics', 'Vibration')}${tc('lefty', 'Left-handed layout')}${tc('depth', 'Beam depth buttons in Dose Vision')}</div>`;
    this.show(
      'settings',
      `<div class="cols"><div><h2>Settings</h2>${r('sound', 'Volume')}${r('music', 'Music')}${c('assist', 'Aim assist')}${c('calm', 'Less camera movement')}<label>Picture quality<select name="quality">${[
        ['-1', 'Automatic'],
        ['2', 'High'],
        ['1', 'Medium'],
        ['0', 'Low'],
      ]
        .map(([v, n]) => `<option value="${v}" ${String(p.quality) === v ? 'selected' : ''}>${n}</option>`)
        .join(
          '',
        )}</select></label></div>${thumbs}</div><div class="corner"><button class="back" data-a="${paused ? 'pause' : 'home'}">Back</button></div>`,
    );
  }
  // ---------- Radiation Duel ----------
  private name() {
    return `<label class="sign">Call sign <input name="name" maxlength="16" value="${safe(this.p.name)}" autocomplete="off" placeholder="Pilot"></label>`;
  }
  /** `code` is set when the player opened an invitation link. */
  duel(code = '', error = '') {
    const d = this.p.duels,
      n = d.won + d.lost + d.drawn,
      bad = error ? `<p class="bad" role="alert">${safe(error)}</p>` : '';
    if (code && !error)
      return this.show(
        'hangarpage panelled duels invited', // a name of its own: news from the server must not replace an open invitation
        `<h2>You are invited</h2><p class="big">Radiation Duel, one against one. Same tumor, same dose, two separate worlds.</p>${this.name()}<div class="row"><button class="go" data-a="duel-join">Join duel ${safe(code)}</button><button data-a="duel">Not now</button></div><input name="code" type="hidden" value="${safe(code)}">`,
      );
    const real = online()
      ? `${this.name()}${this.people.ranked()}<div class="row"><button data-a="duel-create">Invite a friend</button></div><div class="code"><label>Have a code? <input name="code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC234"></label><button data-a="duel-join">Join</button></div>${n ? `<p class="fine">Your duels on this device: ${d.won} won, ${d.lost} lost, ${d.drawn} drawn.</p>` : ''}`
      : '<p class="note">Two players need the online version of the game. This copy has practice matches only.</p>';
    this.show(
      'hangarpage panelled duels',
      `${pages.bar(this.p, 'Radiation Duel')}<div class="cols"><div><p class="big">Two pilots. Two copies of one tumor. You never shoot each other.</p>${bad}${real}</div><div><h3>How you win</h3><ul class="weights">${PARTS.map(k => `<li><b>${WEIGHTS[k]}%</b> ${PART[k][1]}</li>`).join('')}</ul><p>Points count only as far as the tumor is destroyed. Lose your ship, your dose or too much healthy tissue, and you lose. Upgrades are off for both.</p></div></div><h3>Practice</h3><p>A scripted pilot flies the other copy on your device. It is not a person, and it is not an AI.</p><div class="row">${PILOTS.map((q, i) => `<button data-a="duel-practice" data-level="${i}">${q.name}</button>`).join('')}</div>`,
    );
  }
  lobby(d: Duel) {
    if (d.phase === 'joining') {
      this.show(
        'hangarpage panelled duels',
        `<h2>${d.lost ? 'Trying again' : 'Connecting'}</h2><div class="row"><button data-a="duel-leave">Cancel</button></div>`,
      );
      return;
    }
    const other = d.sides[1 - d.me],
      me = d.sides[d.me],
      seat = (s: Duel['sides'][0] | undefined, you: boolean) =>
        `<li class="${s?.ready ? 'ok' : ''}"><b>${s ? safe(s.name) : 'Waiting for your rival'}</b><span>${!s ? 'Send the link' : !s.here ? 'Connection lost' : s.ready ? 'Ready' : you ? 'You' : 'Not ready yet'}</span></li>`;
    this.show(
      'hangarpage panelled duels',
      `<h2>Radiation Duel</h2><ul class="seats">${seat(me, true)}<li class="vs">VS</li>${seat(other, false)}</ul>${d.ranked ? '<p class="big">Ranked. This match changes your rating.</p>' : ''}${other?.here || d.ranked ? '' : `<p>Invitation code</p><p class="bigcode">${d.code}</p>`}${d.lost ? '<p class="bad">Connection lost. Trying again.</p>' : ''}<div class="row">${other?.here ? `<button class="go" data-a="duel-ready">${me.ready ? 'Wait, not ready' : 'Ready'}</button>` : d.ranked ? '' : '<button class="go" data-a="duel-share">Share invitation</button>'}<button data-a="duel-leave">Leave</button></div><p class="fine" id="sendnote">${other?.here ? 'The duel starts when both pilots are ready.' : d.ranked ? 'Your rival is on the way.' : 'Keep this page open. The link works for one other person.'}</p>`,
    );
  }
  // ---------- squad ----------
  squad(code = '', error = '') {
    const p = this.p,
      c = stageOf(SQUAD),
      n = needOf(p, SQUAD),
      bad = error ? `<p class="bad" role="alert">${safe(error)}</p>` : '',
      gate = n.ok ? '' : '<div class="row"><button class="go" data-a="hangar" data-level="0">Upgrade in the Radiation Lab</button></div>';
    if (code && !error && n.ok)
      return this.show(
        'hangarpage panelled duels squads',
        `<h2>Your squad is waiting</h2><p class="big">${c.organ}: ${c.title}. Two to four pilots, one tumor.</p>${this.name()}<div class="row"><button class="go" data-a="squad-join">Join squad ${safe(code)}</button><button data-a="squad">Not now</button></div><input name="code" type="hidden" value="${safe(code)}">`,
      );
    const real = !online()
      ? '<p class="note">A squad is made of real people, so it needs the online version of the game. This copy runs without a server.</p>'
      : n.ok
        ? `${this.name()}<div class="row"><button class="go" data-a="squad-create">Open a squad room</button><button data-a="friends">Invite friends</button></div><div class="code"><label>Have a code? <input name="code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC234"></label><button data-a="squad-join">Join</button></div>`
        : gate;
    this.show(
      'hangarpage panelled duels squads',
      `${pages.bar(p, 'Squad Campaign')}<div class="cols"><div><h3>Mission 1: ${c.organ}, ${c.title}</h3><p>${c.story}</p><details><summary>Patient file: ${BRIEFINGS.pancreas.cancer}</summary><p>${BRIEFINGS.pancreas.patient}. ${BRIEFINGS.pancreas.about} ${BRIEFINGS.pancreas.role}</p>${pages.facts(BRIEFINGS.pancreas)}</details>${pages.powerLine(p, SQUAD)}${bad}${real}</div><div><h3>What only a squad can do</h3><ul class="weights">${c.news.map(([a, b]) => `<li><b>${a}</b> ${b}</li>`).join('')}</ul><p>${c.goal} The mission is lost when every ship is down.</p><p>${stars(3)} One star for winning, one for saving 95% of the healthy tissue, one for bringing every ship home with ${CROSSFIRE_STAR} crossfires each.</p></div></div>`,
    );
  }
  crew(q: SquadLink) {
    if (q.phase === 'joining') {
      this.show(
        'hangarpage panelled duels squads',
        `<h2>${q.lost ? 'Trying again' : 'Connecting'}</h2><div class="row"><button data-a="squad-leave">Cancel</button></div>`,
      );
      return;
    }
    const seat = (n: number) => {
      const s = q.seats[n];
      return s
        ? `<li class="${s.ready ? 'ok' : ''}"><i>${n + 1}</i><b>${safe(s.name)}${n === q.me ? ' (you)' : ''}</b><small>${SHIPS[s.kit.ship].name}, ${WEAPONS[s.kit.first].name}</small><span>${s.ready ? 'Ready' : 'Not ready'}</span></li>`
        : `<li class="free"><i>${n + 1}</i><b>Free seat</b><small>Send the code</small><span></span></li>`;
    };
    this.show(
      'hangarpage panelled crewroom',
      `<h2>Squad room</h2><ul class="crewlist">${[0, 1, 2, 3].map(seat).join('')}</ul><p>Squad code <b class="bigcode">${q.code}</b></p>${q.lost ? '<p class="bad">Connection lost. Trying again.</p>' : ''}<div class="row">${q.seats.length > 1 ? `<button class="go" data-a="squad-ready">${q.seats[q.me]?.ready ? 'Wait, not ready' : 'Ready'}</button>` : ''}<button class="${q.seats.length > 1 ? '' : 'go'}" data-a="squad-share">Share invitation</button><button data-a="squad-leave">Leave</button></div><p class="fine" id="sendnote">${q.seats.length > 1 ? 'The mission starts when everyone is ready.' : 'A squad needs at least two pilots.'}</p>`,
    );
  }
  squadMenu() {
    this.show(
      'pause',
      '<h2>The mission goes on</h2><p>Your squad is still flying.</p><nav><button class="go" data-a="squad-resume">Back to the squad</button><button data-a="squad-leave">Leave the mission</button></nav>',
    );
  }
  squadDone(q: SquadLink, names: readonly string[], paid: Paid) {
    const r = q.result!,
      top = (k: 'damage' | 'rescues' | 'crossfires') => Math.max(...r.crew.map(c => c[k]));
    this.show(
      `versus ${r.won ? 'victory' : 'defeat'}`,
      `<div class="head"><h2>${r.won ? 'MISSION COMPLETE' : 'SQUAD LOST'}</h2>${r.won ? stars(r.stars) : ''}<p class="big">${r.won ? `${pct(r.kept)} of the healthy tissue saved in ${clock(r.seconds)}.` : r.why === 'hull' ? 'Every ship is down. Stay close enough to rescue each other.' : r.why === 'dose' ? 'The dose budget ran out. Crossfire makes every shot count more.' : 'Too many clusters were lost. Split up to reach both sides.'}</p>${r.won ? `<p class="total small">${num(r.total)}</p>` : ''}<div class="row"><button class="go" data-a="squad-ready">${q.seats[q.me]?.ready ? 'Waiting for the others' : r.won ? 'Fly again' : 'Try again'}</button><button data-a="squad-leave">Leave</button></div><p class="fine">${q.lost ? 'Connection lost. Trying again.' : 'The server flew the mission again to work out this score.'}${q.gain ? ` Squad rank +${q.gain}.` : ''}</p>${paid.length ? `<ul class="payout">${paid.map(([n, v]) => `<li><span>${n}</span>${cr(v)}</li>`).join('')}</ul>` : ''}</div>
<table class="duelres crewres"><tr><th scope="col">Pilot<th scope="col">Tumor damage<th scope="col">Accuracy<th scope="col">Crossfires<th scope="col">Rescues<th scope="col">Cells lost</tr>${r.crew
        .map(
          (c, n) =>
            `<tr><th scope="row">${safe(names[n] ?? '')}<td class="${c.damage === top('damage') ? 'best' : ''}">${num(c.damage)}<td>${pct(c.shots ? c.hits / c.shots : 0)}<td class="${c.crossfires && c.crossfires === top('crossfires') ? 'best' : ''}">${c.crossfires}<td class="${c.rescues && c.rescues === top('rescues') ? 'best' : ''}">${c.rescues}<td>${c.cellsLost}</tr>`,
        )
        .join('')}</table>`,
    );
  }
  /** The link, for when sharing and copying are both blocked. */
  link(code: string, copied: boolean, kind: 'duel' | 'squad' = 'duel') {
    const el = document.getElementById('sendnote');
    if (el) el.innerHTML = `${copied ? 'Link copied. ' : ''}<span class="link select">${safe(inviteUrl(code, kind))}</span>`;
  }
  duelMenu() {
    this.show(
      'pause',
      '<h2>The duel goes on</h2><p>Your ship is flying without you.</p><nav><button class="go" data-a="duel-resume">Back to the fight</button><button data-a="duel-leave">Leave and lose</button></nav>',
    );
  }
  versus(d: Duel) {
    const r = d.result!,
      i = d.me,
      o = 1 - i,
      won = r.winner === i,
      a = r.tallies[i],
      b = r.tallies[o],
      me = d.sides[i],
      them = d.sides[o],
      why = (t: typeof a, who: string, quit: boolean) =>
        quit
          ? `${who} left the duel or lost the connection.`
          : t.why === 'tissue'
            ? `${who} destroyed too much healthy tissue.`
            : t.why === 'dose'
              ? `${who} ran out of dose.`
              : t.why === 'hull'
                ? `${who} lost the ship.`
                : '',
      fall = r.winner < 0 ? null : won ? why(b, safe(them.name), r.quit === o) : why(a, 'You', r.quit === i),
      gap = Math.abs(a.total - b.total);
    this.show(
      `versus ${r.winner < 0 ? 'draw' : won ? 'victory' : 'defeat'}`,
      `<div class="head"><h2>${r.winner < 0 ? 'DRAW' : won ? 'VICTORY' : 'DEFEAT'}</h2><p class="big">${r.winner < 0 ? 'Not a single point between you.' : fall || `${won ? 'You win' : 'You lose'} by ${num(gap)} ${gap === 1 ? 'point' : 'points'}.`}</p><div class="row"><button class="go" data-a="duel-ready">${me.ready ? 'Waiting for rival' : 'Rematch'}</button><button data-a="duel-leave">Leave</button><p class="fine">${d.practice ? 'Practice against a scripted pilot. It does not count.' : d.lost ? 'Connection lost. Trying again.' : !them.here ? `${safe(them.name)} has left.` : them.ready ? `${safe(them.name)} wants a rematch.` : 'Both scores were calculated by the server.'}${d.change ? ` Rating ${d.change > 0 ? '+' : ''}${d.change}.` : ''}</p></div></div>
<table class="duelres"><tr><th scope="col">${me.wins} ${me.wins === 1 ? 'win' : 'wins'}<th><th scope="col">${them.wins} ${them.wins === 1 ? 'win' : 'wins'}</tr><tr class="names"><td>${d.practice ? safe(this.p.name || 'You') : safe(me.name)}<td><td>${safe(them.name)}</tr><tr class="sumrow"><td>${num(a.total)}<td>of 10,000<td>${num(b.total)}</tr>${PARTS.map(
        k =>
          `<tr><td class="${a.points[k] > b.points[k] ? 'best' : ''}">${num(a.points[k])}<small>${PART[k][2](a)}</small><td><b>${PART[k][0]}</b><span class="tug"><i style="--w:${a.points[k] + b.points[k] ? (a.points[k] / (a.points[k] + b.points[k])) * 100 : 50}%"></i></span><td class="${b.points[k] > a.points[k] ? 'best' : ''}">${num(b.points[k])}<small>${PART[k][2](b)}</small></tr>`,
      ).join('')}</table>`,
    );
  }
  pause() {
    this.show(
      'pause',
      '<h2>Paused</h2><nav><button class="go" data-a="resume">Resume</button><button data-a="settings">Settings</button><button data-a="restart">Restart level</button><button data-a="home">Main menu</button></nav>',
    );
  }

  private stats(f: Final, s: State) {
    return `<dl><dt>Accuracy<dd>${pct(f.accuracy)}<dt>Tumor destroyed<dd>${pct(f.destroyed)}<dt>Healthy tissue saved<dd>${pct(f.kept)}<dt>Dose left<dd>${pct(s.dose / s.doseMax)}<dt>Longest chain<dd>${s.stats.bestChain}, ×${s.stats.bestMult}<dt>Time<dd>${clock(f.seconds)}</dl>`;
  }
  lost(s: State, m: Mission, f: Final) {
    const again = m.mode === 'campaign' && s.mark !== null;
    this.show(
      'lost',
      `<div class="sum"><h2>MISSION FAILED</h2><p class="big">${whyLost(s)}</p><p class="mission"><b>Try this</b>${advice(s)}</p><div class="row"><button class="go" data-a="${again ? 'retry' : 'restart'}">Try Again</button>${again ? '<button data-a="restart">From the start</button>' : ''}<button data-a="home">Main Menu</button></div><p class="fine">${again ? 'Try Again continues from the last checkpoint and costs 10% of the final score. ' : ''}Your completed levels and records are safe.</p></div><div class="side"><p class="total small">${num(f.total)}</p>${this.stats(f, s)}</div>`,
    );
  }
  /** What to do next, with a way to get there. */
  private aim() {
    const p = this.p,
      g = goalOf(p),
      c = CAMPAIGN[g.level],
      n = g.need,
      w = WEAPONS[n.weapon].name;
    if (g.kind === 'play')
      return `<div class="card aim"><b>Next mission is open</b><strong>${c.organ}: ${c.title}</strong>${c.story}</div>`;
    if (g.kind === 'stars')
      return `<div class="card aim"><b>Next goal</b><strong>Three stars on ${c.organ}</strong>Then climb the ranked table.</div>`;
    const tip = earnTips(p, dayOf(Date.now()))[0];
    return `<div class="card aim"><b>Next goal: ${c.organ}</b><strong>${w} at ${num(n.need)} RPS</strong>You have ${num(n.have)}. ${p.credits >= n.cost ? `You can afford it: ${cr(n.cost)}` : `${cr(p.credits)} of ${cr(n.cost)}`}<span class="bar2"><i style="--w:${Math.min(100, (p.credits / n.cost) * 100)}%"></i></span>${p.credits < n.cost && tip ? `<small>${tip.text}: about ${cr(tip.pays)}</small>` : ''}</div>`;
  }
  drill(name: string, first: number) {
    this.show(
      'won drill',
      `<div class="sum"><h2>${name.toUpperCase()}</h2><p class="big">${first ? 'You are cleared to fly.' : 'Nothing here counts toward your records.'}</p>${first ? `<p class="new">${cr(first)} for finishing your training</p>` : ''}<div class="row"><button class="go" data-a="${this.lab.tab && !first ? 'hangar' : 'brief'}" data-level="0">Continue</button><button data-a="restart">Again</button><button data-a="home">Main Menu</button></div></div>`,
    );
  }
  won(f: Final, s: State, m: Mission, r: Reward) {
    const p = this.p,
      a = rankOf(r.before),
      b = rankOf(p.xp),
      g = goalOf(p),
      total = r.credits.reduce((n, [, v]) => n + v, 0),
      camp = m.mode === 'campaign',
      go =
        m.mode === 'daily'
          ? ['daily', 0, 'See results']
          : m.mode === 'ranked'
            ? ['ranks', 0, 'See results']
            : g.kind === 'power'
              ? ['hangar', g.need.weapon, 'Radiation Lab']
              : g.kind === 'play'
                ? ['brief', g.level, 'Next Level']
                : ['campaign', 0, 'Campaign Map'];
    this.show(
      'won',
      `<div class="sum"><h2>LEVEL COMPLETE!</h2><p class="big">Congratulations, Commander!</p>${stars(f.stars)}<ul class="goals">${f.goals.map(([t, ok]) => `<li class="${ok ? 'ok' : ''}">${t}</li>`).join('')}</ul><p class="total" data-n="${f.total}">0</p><p class="new">+${num(r.xp)} XP${b > a ? `. Promoted to ${RANKS[b]}` : ''}</p>
<div class="row"><button class="go" data-a="${go[0]}" data-level="${go[1]}">${go[2]}</button><button data-a="restart">Replay</button><button data-a="home">Main Menu</button></div></div>
<div class="side">${r.found.map(w => `<div class="card gold"><b>Weapon found</b><strong>${WEAPONS[w].name}</strong>${WEAPONS[w].line}</div>`).join('')}${r.tier[1] > r.tier[0] ? `<div class="card gold"><b>Solo rank up</b><strong>${seasonTiers[r.tier[1]]}</strong></div>` : ''}<ul class="payout">${r.credits.map(([n, v]) => `<li><span>${n}</span>${cr(v)}</li>`).join('')}<li><span>Credits earned</span>${cr(total)}</li></ul>${camp ? this.aim() : ''}${this.stats(f, s)}${pages.lessons(s)}${r.records.length ? `<div class="card gold"><b>New record</b>${r.records.join(', ')}</div>` : ''}${r.medals.length ? `<div class="card gold"><b>${r.medals.length > 1 ? `${r.medals.length} achievements` : 'Achievement'}</b>${r.medals.map(k => MEDALS[k][0]).join(', ')}</div>` : ''}${!camp && online() ? '<div class="card" id="send"><b>World rankings</b><p id="sendnote" role="status">Sending your run</p></div>' : ''}</div>`,
    );
    const el = $('screen').querySelector<HTMLElement>('.total')!,
      t0 = performance.now();
    const run = () => {
      if (!el.isConnected) return;
      const k = Math.max(0, Math.min(1, (performance.now() - t0 - 700) / 1500));
      el.textContent = num(f.total * (1 - (1 - k) ** 3));
      if (k < 1) requestAnimationFrame(run);
    };
    run();
  }
  note(text: string) {
    const el = document.getElementById('sendnote');
    if (el) el.textContent = text;
  }
  sent(text: string) {
    const el = document.getElementById('send');
    if (el) el.innerHTML = `<p>${safe(text)}</p>`;
  }
}
