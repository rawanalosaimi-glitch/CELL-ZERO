/** In-flight display. Reads the state, writes to the page only when a value changed. */
import { TACTIC } from '../game/tumor';
import type { Choice } from '../sim/mind';
import { stageOf } from '../content/campaign';
import { STEPS } from '../sim/core';
import type { State } from '../sim/types';
import { WEAPONS } from '../sim/weapons';
import { energyAt, energyShare, kinder, rangeBand, rate, type Rating, type Shot } from '../sim/beam';
import { VISION } from '../sim/step';
import { readiness } from '../game/input';
import { pathLength, RAMP, VERDICT } from '../render/vision';
import type { Duel } from '../game/duel';
import { tally } from '../sim/duel';
import { levelAt } from '../content/campaign';
import { $, clock, curve, num, TINT } from './parts';
import { CELL_HP } from '../sim/weapons';

/** One short reason for a yellow or red answer. */
const WHY: Record<Rating['why'], string> = {
  '': '',
  lost: 'Kills healthy cells',
  harm: 'Hits healthy cells',
  miss: 'No tumor in the way',
  weak: 'Weak at this depth',
  dark: 'Dark core resists',
  edge: 'Too close to call',
  graze: 'Grazes healthy cells',
  part: 'Covers only a part',
};
export class Hud {
  private pops: { el: HTMLElement; x: number; y: number; z: number; t: number }[] = [];
  private pi = 0;
  private banners: [string, string, string][] = [];
  private bannerT = 0;
  private hintT = 0;
  private shown = 0;
  private tags: HTMLElement[] = [];
  private c: Record<string, string> = {};
  private tipT = 0;
  constructor() {
    $('ramp').innerHTML = RAMP.map((c, i) => `<stop offset="${i / (RAMP.length - 1)}" stop-color="${c}"/>`).join('');
    for (let i = 0; i < 6; i++) {
      const el = document.createElement('div');
      el.hidden = true;
      $('tags').append(el);
      this.tags.push(el);
    }
    for (let i = 0; i < 18; i++) {
      const el = document.createElement('div');
      el.className = 'pop';
      el.hidden = true;
      $('pops').append(el);
      this.pops.push({ el, x: 0, y: 0, z: 0, t: 0 });
    }
  }
  private html(id: string, v: string) {
    if (this.c[id + '<'] === v) return;
    this.c[id + '<'] = v;
    $(id).innerHTML = v;
  }
  private set(id: string, v: string, prop?: string) {
    const k = id + (prop ?? '');
    if (this.c[k] === v) return;
    this.c[k] = v;
    if (prop) $(id).style.setProperty(prop, v);
    else $(id).textContent = v;
  }
  private flag(id: string, cls: string, on: boolean) {
    const k = id + '.' + cls,
      v = String(on);
    if (this.c[k] === v) return;
    this.c[k] = v;
    $(id).classList.toggle(cls, on);
  }
  reset() {
    for (const p of this.pops) {
      p.t = 0;
      p.el.hidden = true;
    }
    this.banners = [];
    this.bannerT = 0;
    $('banner').className = '';
    $('hint').className = '';
    this.shown = 0;
    this.hintT = 0;
  }
  pop(x: number, y: number, z: number, text: string, cls = '', small = '') {
    const p = this.pops[(this.pi = (this.pi + 1) % this.pops.length)];
    Object.assign(p, { x, y, z, t: 1 });
    p.el.className = 'pop ' + cls;
    p.el.textContent = text;
    if (small) {
      const s = document.createElement('small');
      s.textContent = small;
      p.el.append(s);
    }
    p.el.hidden = false;
  }
  banner(a: string, b: string, color = '#fff') {
    this.banners.push([a, b, color]);
  }
  hint(t: string, sec = 4.5) {
    $('hint').textContent = t;
    $('hint').className = 'on';
    this.hintT = sec;
  }
  /** Boss name and objective label for the level about to start. */
  begin(level: number) {
    this.crew([]);
    this.tumor(null);
    const c = stageOf(level);
    $('bossname').textContent = c.boss;
    $('bossline').textContent = c.bossLine;
    $('goalboss').textContent = 'Destroy ' + c.boss;
    $('b3').parentElement!.hidden = c.level!.phases < 3;
    $('goalbox').hidden = c.level!.goal.kind === 'none';
    $('goalname').textContent = {
      escape: 'Seeds escaped',
      clusters: 'Clusters lost',
      seizure: 'Seizure',
      clots: 'Clots left behind',
      none: '',
    }[c.level!.goal.kind];
  }
  /** What the Adaptive Tumor AI is doing in this section. */
  tumor(c: Choice | null) {
    $('tumorbox').hidden = !c;
    if (c) $('tumorn').textContent = TACTIC[c.tactic].name;
  }
  private rows: HTMLElement[] = [];
  /** The squad: one row and one name tag for every teammate. */
  crew(names: readonly string[]) {
    $('crew').replaceChildren(
      ...(this.rows = names.map(n => {
        const el = document.createElement('div');
        el.innerHTML = '<b></b><i></i><em></em>';
        el.children[0].textContent = n;
        return el;
      })),
    );
  }
  mates(s: State, me: number, project: (x: number, y: number, z: number) => { x: number; y: number; ok: boolean }) {
    s.crew?.forEach((m, n) => {
      const el = this.rows[n],
        down = m.ship.down;
      if (!el) return;
      const p = project(m.ship.x, m.ship.y + 1.5, m.ship.z);
      el.className = `${n === me ? 'me' : ''} ${down ? 'down' : ''}`;
      el.style.setProperty('--w', `${((down || m.ship.hull / m.mods.hull) * 100).toFixed(0)}%`);
      el.style.setProperty('--x', `${p.x.toFixed(1)}px`);
      el.style.setProperty('--y', `${p.y.toFixed(1)}px`);
      const text = down ? (down > 0.01 ? 'Coming back' : 'Needs rescue') : '';
      if (el.children[2].textContent !== text) el.children[2].textContent = text;
    });
  }
  /** Set while a duel is flown. */
  duel: Duel | null = null;
  /** Both scores, side by side. The rival's comes from the server, up to half a second old. */
  private versus(s: State, d: Duel) {
    const mine = tally(s).total,
      r = d.rival,
      theirs = r?.total ?? 0,
      side = d.sides[1 - d.me];
    this.set('vme', num(mine));
    this.set('vthem', num(theirs));
    this.set('tug', (mine + theirs ? Math.min(92, Math.max(8, (mine / (mine + theirs)) * 100)) : 50).toFixed(0) + '%', '--w');
    this.flag('versus', 'ahead', mine > theirs);
    this.set('vname', d.lost ? 'You: reconnecting' : 'You');
    this.set(
      'vrival',
      `${s.outcome === 'playing' ? '' : 'Waiting for '}${side?.name ?? ''}: ${!side?.here ? 'connection lost' : r?.over ? 'finished' : r ? `tumor ${r.tumor}%, tissue ${r.tissue}%` : 'starting'}`,
    );
  }
  /** 3, 2, 1. Empty text hides it. */
  count(text: string) {
    this.set('count', text);
  }
  private objective(s: State) {
    const { kind, max } = stageOf(s.level).level!.goal,
      k = s.goal / max;
    this.set('goaln', kind === 'seizure' ? Math.round(s.goal) + '%' : `${s.goal}/${max}`);
    this.set('goal', (k * 100).toFixed(0) + '%', '--w');
    this.flag('goalbox', 'low', k >= 0.6);
    this.set('tissue', s.tissue.toFixed(0) + '%', '--w');
    this.set('tissuen', Math.ceil(s.tissue) + '%');
    this.flag('tissuebox', 'low', s.tissue < 40);
    this.flag('obboss', 'done', !!s.boss?.dying);
  }
  private buttons(s: State) {
    const w = WEAPONS[s.weapon],
      many = s.unlocked > 1;
    this.html(
      'bswap',
      `<span class="gun"><b>${w.name}</b><small>${w.particle}</small>${
        many
          ? `<i class="dots">${WEAPONS.slice(0, s.unlocked)
              .map((_, i) => `<i class="${i === s.weapon ? 'on' : ''}"></i>`)
              .join('')}</i>`
          : ''
      }</span><span class="face">${curve(s.weapon)}</span>${many ? '<kbd>1–' + s.unlocked + '</kbd>' : ''}`,
    );
    $('bswap').style.setProperty('--t', TINT[s.weapon]);
    this.flag('bswap', 'only', !many);
    this.set('bfire', readiness(s).toFixed(3), '--c');
    this.flag('bfire', 'charging', s.charge > 0);
    const on = s.vision > 0;
    this.set('bvision', (on ? s.vision / VISION.on : 1 - s.visionCd / VISION.rest).toFixed(3), '--c');
    this.flag('bvision', 'on', on);
    this.flag('bvision', 'wait', s.visionCd > 0);
    this.set('visionn', s.visionCd > 0 ? String(Math.ceil(s.visionCd / 60)) : '');
  }
  /** Dose Vision readout: what the next shot would do, from the same numbers the shot will use. */
  private scan(
    s: State,
    shot: Shot | null,
    dt: number,
    project: (x: number, y: number, z: number) => { x: number; y: number; ok: boolean },
  ) {
    this.flag('hud', 'seeing', !!shot);
    if (!shot) {
      this.tipT = 0;
      for (const t of this.tags) t.hidden = true;
      return;
    }
    const w = WEAPONS[s.weapon],
      len = pathLength(shot),
      X = (d: number) => ((Math.min(len, Math.max(0, d)) / len) * 200).toFixed(0);
    this.set('scanname', `${w.particle} beam`);
    let d = 'M0 66';
    for (let i = 0; i <= 50; i++) d += `L${i * 4} ${(66 - 60 * energyAt(shot, (len * i) / 50)).toFixed(1)}`;
    if (this.c.curve !== d) $('curve').setAttribute('d', (this.c.curve = d + 'L200 66Z'));
    this.html(
      'marks',
      shot.tumor.map(h => `<path class="t" d="M${X(h.at)} 2V66"/>`).join('') +
        shot.healthy.map(h => `<path class="h" d="M${X(h.at)} 2V66"/>`).join(''),
    );
    const kills = shot.tumor.filter(h => h.loss >= h.foe.hp).length,
      best = shot.tumor.reduce((m, h) => Math.max(m, h.loss / h.foe.max), 0),
      harm = shot.healthy.reduce((n, h) => n + h.loss / CELL_HP, 0),
      lost = shot.healthy.filter(h => h.loss >= h.cell.hp).length;
    this.set(
      'scantumor',
      !shot.tumor.length
        ? 'no hit'
        : kills
          ? `${kills} destroyed`
          : `${best < 0.1 ? '−' + (best * 100).toFixed(1) : '−' + Math.round(best * 100)}%`,
    );
    this.set('scanhealthy', !shot.healthy.length ? 'spared' : lost ? `${lost} lost` : `−${Math.round(harm * 100)}%`);
    this.flag('scancells', 'harm', shot.healthy.length > 0);
    const r = rate(shot),
      band = rangeBand(shot),
      energy = (reach: number) => Math.round(energyShare(reach, Math.pow) * 100);
    this.set('scancover', shot.tumor.length ? `${Math.round(r.coverage * 100)}%` : 'none');
    this.set('verdict', r.verdict === 'good' ? 'Good shot' : WHY[r.why]);
    this.set('scan', VERDICT[r.verdict], '--v');
    this.set('ret', VERDICT[r.verdict], '--v');
    if (band) {
      $('band').setAttribute('x', X(band[0]));
      $('band').setAttribute('width', String(+X(band[1]) - +X(band[0])));
    } else $('band').setAttribute('width', '0');
    this.set(
      'scandepth',
      w.beam === 'photon'
        ? 'Passes right through'
        : w.beam === 'electron'
          ? 'Shallow, stops early'
          : s.depth !== 0
            ? `Energy ${energy(shot.reach)}%, advised ${energy(shot.target * shot.scale)}%`
            : `Energy ${energy(shot.reach)}%${shot.locked ? ', matched to target' : ''}`,
    );
    if ((this.tipT -= dt) <= 0) {
      const k = kinder(s, shot);
      this.tipT = 0.25;
      this.set('scantip', k >= 0 ? `${WEAPONS[k].name} is gentler here` : '');
    }
    let n = 0;
    const used: { x: number; y: number }[] = [];
    const tag = (o: { x: number; y: number; z: number; r: number }, text: string, cls: string) => {
      const t = this.tags[n],
        p = project(o.x, o.y - o.r * 1.3, o.z);
      if (!t || !p.ok || used.some(u => Math.abs(u.x - p.x) < 62 && Math.abs(u.y - p.y) < 24)) return;
      used.push(p);
      n++;
      t.hidden = false;
      if (t.textContent !== text) t.textContent = text;
      if (t.className !== cls) t.className = cls;
      t.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,0)`;
    };
    for (const h of shot.healthy.slice(0, 3)) tag(h.cell, `−${Math.round((h.loss / CELL_HP) * 100)}%`, 'harm');
    for (const h of shot.tumor.slice(0, 4)) {
      const q = (h.loss / h.foe.max) * 100;
      if (h.foe.type !== 'core')
        tag(h.foe, h.loss >= h.foe.hp ? 'Destroys' : `−${q < 1 ? q.toFixed(1) : Math.round(q)}%`, h.crit ? 'crit' : '');
    }
    for (; n < this.tags.length; n++) this.tags[n].hidden = true;
  }
  update(
    s: State,
    dt: number,
    project: (x: number, y: number, z: number) => { x: number; y: number; ok: boolean },
    cx: number,
    cy: number,
    shot: Shot | null,
  ) {
    this.shown += (s.score - this.shown) * Math.min(1, dt * 10);
    if (Math.abs(this.shown - s.score) < 5) this.shown = s.score;
    this.set('score', num(this.shown));
    this.set('mult', '×' + s.mult);
    this.flag('combo', 'hot', s.mult >= 8);
    this.flag('combo', 'off', s.chain === 0);
    this.set('chain', s.chain === 1 ? '1 clean kill' : s.chain + ' clean kills');
    this.set('chainbar', ((Math.max(0, s.chainT) / 5) * 100).toFixed(0) + '%', '--w');
    const next = STEPS.find(n => n > s.chain);
    this.set('nextm', next ? `${next - s.chain} to go` : 'Maximum');
    this.set('hull', Math.max(0, (s.ship.hull / s.mods.hull) * 100).toFixed(0) + '%', '--w');
    this.flag('hull', 'low', s.ship.hull < s.mods.hull * 0.35);
    this.set('hulln', Math.max(0, Math.ceil((s.ship.hull / s.mods.hull) * 100)) + '%');
    this.set('energyn', Math.floor(s.energy) + '%');
    const limit = levelAt(s.level).limit;
    this.set('clock', clock(limit ? Math.ceil((limit - s.tick) / 60) : s.tick / 60));
    this.flag('clock', 'low', !!limit && limit - s.tick < 1200);
    this.set('energy', s.energy.toFixed(0) + '%', '--w');
    this.flag('energy', 'full', s.surge > 0);
    const left = s.dose / s.doseMax;
    this.set('dose', (left * 100).toFixed(1) + '%', '--w');
    this.flag('dose', 'low', left < 0.3);
    this.set('dosen', Math.ceil(left * 100) + '%');
    this.objective(s);
    this.buttons(s);
    this.scan(s, shot, dt, project);
    const f = s.foes.find(o => o.id === s.lock),
      r = $('ret');
    r.style.transform = `translate(${cx}px,${cy}px)`;
    const peak = WEAPONS[s.weapon].blast > 0,
      dead = peak && s.depth === 2;
    this.flag('ret', 'on', !!f);
    this.flag('ret', 'crit', !!f && (s.lockCrit || dead));
    this.set('ret', String(s.charge / 42), '--c');
    const b = $('box');
    if (f) {
      const p = project(f.x, f.y, f.z),
        e = project(f.x + f.r * 1.25, f.y, f.z),
        k = Math.max(18, Math.abs(e.x - p.x));
      b.style.transform = `translate(${p.x}px,${p.y}px)`;
      b.style.setProperty('--r', k + 'px');
      b.hidden = !p.ok;
      this.set('foehp', ((Math.max(0, f.hp) / f.max) * 100).toFixed(0) + '%', '--w');
      this.flag('box', 'crit', s.lockCrit || dead);
    } else b.hidden = true;
    const slide = peak && (s.focusing || s.depth !== 0);
    this.flag('depth', 'on', slide);
    if (slide) this.set('depth', s.depth === 2 ? 'Dead center' : `Depth ${s.depth > 0 ? '+' : ''}${s.depth}`);
    const B = s.boss;
    this.flag('boss', 'on', !!B && !B.dying);
    if (B)
      for (const n of [1, 2, 3]) this.set('b' + n, (B.phase > n ? 0 : B.phase === n ? (B.hp / B.max) * 100 : 100).toFixed(1) + '%', '--w');
    for (const p of this.pops)
      if (p.t > 0) {
        p.t -= dt * 1.15;
        if (p.t <= 0) {
          p.el.hidden = true;
          continue;
        }
        const q = project(p.x, p.y, Math.max(p.z, s.ship.z + 4));
        p.el.style.transform = `translate(${q.x}px,${q.y - (1 - p.t) * 70}px) translate(-50%,-50%) scale(${1 + Math.max(0, p.t - 0.85) * 4})`;
        p.el.style.opacity = String(Math.min(1, p.t * 2.5));
      }
    this.bannerT -= dt;
    if (this.bannerT <= 0.3) $('banner').className = '';
    if (this.bannerT <= 0 && this.banners.length) {
      const [a, t, c] = this.banners.shift()!;
      $('banner').innerHTML = '<b></b><span></span>';
      $('banner').children[0].textContent = a;
      $('banner').children[1].textContent = t;
      $('banner').style.color = c;
      $('banner').className = 'on';
      this.bannerT = 2.6;
    }
    if (this.duel) this.versus(s, this.duel);
    this.hintT -= dt;
    if (this.hintT <= 0) $('hint').className = '';
  }
}
