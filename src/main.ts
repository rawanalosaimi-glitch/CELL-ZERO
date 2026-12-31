/** Wires everything together: page flow, the fixed-step loop, and what each event looks and sounds like. */
import './ui/style.css';
import './ui/menu.css';
import { Audio } from './audio/audio';
import { ARENA, FLIGHT_SCHOOL, isDrill, levelAt, stageOf, TEST_RANGE } from './content/campaign';
import { newCode, isCode } from './game/names';
import { inviteUrl, online, OnlineDuel, PracticeDuel, type Duel } from './game/duel';
import { duelRun } from './sim/duel';
import { SquadLink } from './game/squad';
import { SQUAD } from './sim/squad';
import { kitOf } from './game/crew';
import { deviceKey, Net, submit } from './game/net';
import { Social } from './ui/social';
import { daily, dayOf, ranked, type Mission } from './game/challenge';
import { pack } from './game/tape';
import { Controls } from './game/input';
import type { TouchSettings } from './game/settings';
import {
  award,
  needOf,
  payTeam,
  type Paid,
  canPlay,
  load,
  onSaved,
  repair,
  rankOf,
  recordWin,
  save,
  SCHOOL_PAY,
  statusOf,
  TRAILS,
} from './game/progress';
import { PAINTS } from './render/models';
import { View, type Quality } from './render/view';
import { createBot } from './sim/bot';
import { campaignMission, remember, say } from './game/tumor';
import { createRun, finalScore, hashState, replay, step, type RunOptions } from './sim/step';
import { IDLE, STANDARD, type Input, type SimEvent, type State } from './sim/types';
import { WEAPONS } from './sim/weapons';
import { Hud } from './ui/hud';
import { $, num } from './ui/parts';
import { Screens, type Act } from './ui/screens';

const TICK = 1 / 60,
  loading = $('load');
function noGraphics() {
  loading.classList.remove('done');
  loading.innerHTML =
    '<b>3D graphics are off</b><span>This browser could not start WebGL 2. Try Chrome, Edge, Firefox or Safari 15 or newer.</span>';
}

/** Button size, opacity and side, from the settings. */
function layout(t: TouchSettings) {
  const b = document.body;
  b.style.setProperty('--size', String(t.size));
  b.style.setProperty('--alpha', String(t.opacity));
  b.classList.toggle('lefty', t.lefty);
  b.classList.toggle('depths', t.depth);
}

async function boot() {
  try {
    await Promise.race([
      Promise.all(["800 20px 'Saira Extra Condensed'", "500 20px 'Saira Condensed'"].map(f => document.fonts.load(f))),
      new Promise(r => setTimeout(r, 1500)),
    ]);
  } catch {
    /* fall back to system fonts */
  }
  await new Promise(r => setTimeout(r, 30));
  const canvas = $('gl') as HTMLCanvasElement;
  let view: View;
  try {
    view = new View(canvas);
  } catch (e) {
    console.error(e);
    noGraphics();
    return;
  }
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    noGraphics();
  });

  const p = load(),
    audio = new Audio(),
    ctl = new Controls(canvas),
    hud = new Hud(),
    net = new Net(),
    people = new Social(net, p),
    ui = new Screens(p, people);
  let mode: 'menu' | 'play' | 'pause' | 'won' | 'lost' = 'menu',
    s: State = attract();
  let mission: Mission = campaignMission(p, 0),
    options: RunOptions = { level: 0 },
    inputs: Input[] = [],
    bot: ReturnType<typeof createBot> | null = null,
    coach: ReturnType<typeof createBot> | null = null,
    wish: Input = IDLE;
  let acc = 0,
    last = performance.now(),
    freeze = 0,
    slow = 0,
    endT = 0,
    t = 0,
    party = 0,
    told = new Set<string>();
  let duel: Duel | null = null,
    squad: SquadLink | null = null,
    names: string[] = [],
    paidNow: Paid = [],
    settled = false,
    flownRound = -1,
    showing = false,
    autopilot = -1;

  // ---------- starting and leaving ----------
  function attract() {
    const a = createRun({ level: 0 });
    a.cursor = 1e6;
    a.goal = -1e9;
    a.ship.z = 300;
    return a;
  }
  const campaign = (level: number): Mission => campaignMission(p, level);
  function apply() {
    audio.volume(p.sound, p.music);
    ctl.assist = p.assist;
    ctl.set = p.touch;
    layout(p.touch);
    view.calm = p.calm;
    if (!PAINTS[p.paint] || PAINTS[p.paint].rank > rankOf(p.xp)) p.paint = 0;
    dress();
    if (p.quality >= 0 && view.quality !== p.quality) view.setQuality(p.quality as Quality);
    save(p);
  }
  /** The ship as the player set it up, or as they are looking at it in the Lab. */
  function dress(shape = p.ship) {
    view.ship.paint(p.paint, p.trail ? TRAILS[p.trail].color : undefined);
    view.ship.shape(shape);
    view.equip(p.loadout[0], p.arms[p.loadout[0]]);
  }
  /** Points the hangar camera at whatever the open page is about. */
  function pose(page: string) {
    if (mode !== 'menu') return;
    const l = view.lobby,
      at = (n: string) => page.includes(n);
    l.pose = at('home')
      ? 'home'
      : at('campaign') || at('brief') || at('daily')
        ? 'organ'
        : at('lab')
          ? ui.lab.tab === 'weapons'
            ? 'weapon'
            : 'ship'
          : 'left';
    const gun = at('lab') && ui.lab.tab === 'weapons' ? ui.lab.weapon : -1;
    l.show(gun, gun < 0 ? 1 : p.arms[gun]);
    l.setOrgan(ui.organ === 'origin' ? 'tumor' : ui.organ);
    dress(at('lab') && ui.lab.tab === 'ships' ? ui.lab.ship : p.ship);
  }
  function go(m: typeof mode) {
    mode = m;
    if (m === 'menu') view.docked = true;
    ctl.active = m === 'play';
    ctl.release();
    document.body.classList.toggle('playing', m === 'play');
    document.body.classList.toggle('duel', m === 'play' && !!duel);
    hud.duel = m === 'play' ? duel : null;
    audio.hush(m !== 'play' && m !== 'menu');
    audio.stopCharge();
    last = performance.now();
    acc = 0;
  }
  /** The only way into a level. Locked and unfinished levels are refused here, whatever the page asked for. */
  function begin(m: Mission, carry?: State): boolean {
    if (!isDrill(m.level) && !canPlay(p, m.level)) {
      ui.campaign();
      return false;
    }
    mission = m;
    options = {
      level: m.level,
      mods: m.mods,
      seed: m.seed + (carry ? carry.stats.retries + 1 : 0),
      from: carry ? carry.section : 0,
      carry,
    };
    s = createRun(options);
    inputs = [];
    bot = null;
    endT = 0;
    view.fx.clear();
    view.resetLook(s.section);
    hud.reset();
    hud.begin(m.level);
    if (!carry) told = new Set();
    ui.hide();
    dress();
    if (carry) view.docked = false;
    else view.depart();
    go('play');
    ctl.centre();
    place();
    return true;
  }
  function place() {
    const c = levelAt(s.level).sections[s.section];
    $('place').textContent = c.name;
    hud.banner(c.name, c.line, '#ffe2d0');
  }
  // ---------- Squad Campaign ----------
  function gather(q: SquadLink) {
    squad?.leave();
    squad = q;
    flownRound = 0;
    q.onChange = squadChanged;
    squadChanged();
  }
  function leaveSquad() {
    const q = squad;
    squad = null;
    hud.count('');
    q?.leave();
    if (online() && location.search) history.replaceState(null, '', location.pathname);
    menu();
  }
  function squadChanged() {
    const q = squad;
    if (!q) return;
    if (q.error) {
      const why = q.error;
      leaveSquad();
      ui.squad('', why);
    } else if (q.phase === 'play') {
      if (q.round === flownRound) return;
      flownRound = q.round;
      names = q.seats.map(x => x.name);
      paidNow = [];
      settled = false;
      s = q.ahead!;
      endT = freeze = slow = 0;
      view.fx.clear();
      view.resetLook(0);
      hud.reset();
      hud.begin(SQUAD);
      hud.crew(q.seats.map(x => x.name));
      told = new Set(['chain', 'energy', 'dose']);
      ui.hide();
      view.docked = false;
      go('play');
      ctl.centre();
      place();
    } else if (q.phase === 'done' && flownRound === q.round) {
      if (!settled) {
        settled = true;
        const won = q.result!.won;
        if (won) paidNow = payTeam(p, 'squad', dayOf(Date.now()));
        if (won) p.xp += 6000;
        save(p);
        people.stale();
        go(won ? 'won' : 'lost');
        party = 0;
        if (won) audio.victory(q.result!.stars);
        else audio.defeat();
      }
      ui.squadDone(q, names, paidNow);
    } else {
      if (mode !== 'menu') menu();
      ui.crew(q);
    }
  }
  /** Things that happen to one ship and need not shake everybody's screen. */
  const OWN: ReadonlySet<SimEvent['t']> = new Set(['shipHit', 'zap', 'gate', 'dash', 'charge', 'vision', 'cellHurt']);
  function squadTicks(q: SquadLink): number {
    const at = (Date.now() - q.startAt) * 0.06;
    hud.count(q.blind && at > 200 ? 'Reconnecting' : at < 0 ? String(Math.min(5, Math.ceil(-at / 60))) : at < 40 ? 'GO' : '');
    const alpha = q.run(now => {
      s = now;
      return bot ? bot(now) : ctl.sample(now);
    });
    s = q.ahead!;
    if (bot) {
      ctl.x = s.ax / 0.6009 / (innerWidth / innerHeight);
      ctl.y = s.ay / 0.6009;
    }
    for (const e of q.events()) if (e.by === undefined || e.by === q.me || !OWN.has(e.t)) react(e);
    return alpha;
  }
  // ---------- Radiation Duel ----------
  function enter(d: Duel) {
    duel?.leave();
    duel = d;
    flownRound = -1;
    d.onChange = duelChanged;
    duelChanged();
  }
  function leaveDuel() {
    const d = duel;
    duel = null;
    hud.count('');
    d?.leave();
    if (online() && location.search) history.replaceState(null, '', location.pathname);
    menu();
  }
  /** The room changed: someone came, went, got ready, or the server decided the match. */
  function duelChanged() {
    const d = duel;
    if (!d) return;
    if (d.error) {
      const why = d.error;
      leaveDuel();
      ui.duel('', why);
    } else if (d.phase === 'play' && d.round !== flownRound) {
      if (d.restored) startDuel(d);
    } else if (d.phase === 'done') {
      if (mode === 'play') {
        if (!showing) {
          showing = true;
          endT = 1.4;
          if (d.result!.winner === d.me && s.outcome === 'playing') hud.banner('Rival down', 'The duel is yours', '#7ff0ff');
        }
      } else ui.versus(d);
    } else if (d.phase !== 'play') {
      if (mode !== 'menu') menu();
      ui.lobby(d);
    }
  }
  function startDuel(d: Duel) {
    flownRound = d.round;
    showing = false;
    mission = { mode: 'campaign', level: ARENA, seed: d.seed, mods: STANDARD, day: 0, twist: '' };
    options = { level: ARENA, seed: d.seed, mods: duelRun(d.seed).mods };
    s = duelRun(d.seed);
    inputs = [];
    for (const i of d.restored ?? []) {
      if (s.outcome !== 'playing') break;
      inputs.push(i);
      step(s, i);
    }
    d.restored = null;
    bot = autopilot >= 0 ? createBot(autopilot, d.me + 3) : null;
    endT = freeze = slow = 0;
    view.fx.clear();
    view.resetLook(s.section);
    hud.reset();
    hud.begin(ARENA);
    told = new Set(['chain', 'energy', 'dose']);
    ui.hide();
    view.docked = false;
    go('play');
    ctl.centre();
    place();
  }
  /** Both worlds follow the match clock and never stop. After a gap the ship flies on without firing until it has caught up. */
  function duelTicks(d: Duel): number {
    const at = (Date.now() - d.startAt) * 0.06,
      left = Math.ceil(-at / 60);
    hud.count(at < 0 ? String(Math.min(3, left)) : at < 40 ? 'GO' : '');
    if (at < 0 || d.phase !== 'play') return 0;
    const behind = Math.floor(at) - inputs.length;
    for (let n = 0; n < Math.min(behind, 240) && s.outcome === 'playing'; n++) {
      if (behind > 90) {
        const i: Input = { ...IDLE, ax: Math.round(s.ax * 1000), ay: Math.round(s.ay * 1000), stick: s.stick };
        inputs.push(i);
        step(s, i);
      } else playTick();
      d.flown(inputs, s);
    }
    return at - Math.floor(at);
  }
  function showDuel(d: Duel) {
    const w = d.result!.winner;
    if (!d.practice) {
      p.duels[w === d.me ? 'won' : w < 0 ? 'drawn' : 'lost']++;
      if (w === d.me) payTeam(p, 'duel', dayOf(Date.now()));
      people.stale();
      save(p);
    }
    go(w === d.me ? 'won' : 'lost');
    party = 0;
    if (w === d.me) audio.victory(3);
    else audio.defeat();
    ui.versus(d);
  }
  async function share(code: string, kind: 'duel' | 'squad' = 'duel') {
    const url = inviteUrl(code, kind);
    if (navigator.share && touch()) {
      try {
        await navigator.share({ title: 'CELL ZERO', text: kind === 'duel' ? 'Duel me in CELL ZERO' : 'Join my squad in CELL ZERO', url });
        return;
      } catch {
        /* closed, or not allowed: show the link instead */
      }
    }
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      /* the link is shown and can be selected */
    }
    ui.link(code, ok, kind);
  }
  function menu() {
    if (mode !== 'menu' || s.level >= ARENA) {
      s = attract();
      view.fx.clear();
      view.resetLook(0);
    }
    go('menu');
  }

  ui.onChange = () => {
    apply();
    net.rename(p.name, p.avatar);
  };
  onSaved(() => net.keep(() => JSON.stringify(p)));
  net.start(p.name, p.avatar);
  ui.onPage = pose;
  ui.onBuy = () => {
    view.lobby.cheer();
    audio.upgrade();
  };
  ui.onAct = (a: Act, level: number) => {
    audio.unlock();
    audio.ui(a !== 'home');
    switch (a) {
      case 'home':
        menu();
        ui.home();
        break;
      case 'campaign':
        menu();
        ui.campaign();
        break;
      case 'brief':
        if (['done', 'open', 'power'].includes(statusOf(p, level))) {
          menu();
          ui.brief(level);
        } else ui.campaign();
        break;
      case 'daily':
        menu();
        ui.daily(Date.now());
        break;
      case 'ranks':
        menu();
        ui.ranks();
        break;
      case 'hangar':
        menu();
        ui.lab.tab = 'weapons';
        ui.lab.weapon = level || p.loadout[0];
        ui.lab.ship = p.ship;
        ui.hangar();
        break;
      case 'pilot':
        menu();
        ui.pilot();
        break;
      case 'medals':
        menu();
        ui.medals();
        break;
      case 'codex':
        menu();
        ui.codex();
        break;
      case 'squad':
        menu();
        ui.squad();
        break;
      case 'squad-create':
        save(p);
        gather(assemble(newCode(), true));
        break;
      case 'squad-join': {
        const code = (document.querySelector<HTMLInputElement>('#screen input[name="code"]')?.value ?? '').trim().toUpperCase();
        save(p);
        if (isCode(code)) gather(assemble(code, false));
        else ui.squad('', 'A code has six letters and digits.');
        break;
      }
      case 'squad-ready':
        squad?.ready(!squad.seats[squad.me].ready);
        break;
      case 'squad-share':
        if (squad) void share(squad.code, 'squad');
        break;
      case 'squad-resume':
        ui.hide();
        ctl.active = true;
        break;
      case 'squad-leave':
        leaveSquad();
        ui.squad();
        break;
      case 'friends':
        menu();
        ui.friends();
        break;
      case 'tumor':
        menu();
        ui.tumor();
        break;
      case 'school':
        begin(campaign(ui.current.includes('lab') ? TEST_RANGE : FLIGHT_SCHOOL));
        break;
      case 'settings':
        ui.settings(mode === 'pause');
        break;
      case 'pause':
        ui.pause();
        break;
      case 'resume':
        ui.hide();
        go('play');
        break;
      case 'launch':
        begin(campaign(level));
        break;
      case 'ranked':
        begin(ranked(level));
        break;
      case 'launch-daily':
        begin(daily(dayOf(Date.now())));
        break;
      case 'restart':
        begin(mission);
        break;
      case 'retry':
        if (mission.mode === 'campaign') begin(mission, s);
        break;
      case 'duel':
        menu();
        ui.duel();
        break;
      case 'duel-create':
        save(p);
        enter(invite(newCode()));
        break;
      case 'duel-join': {
        const code = (document.querySelector<HTMLInputElement>('#screen input[name="code"]')?.value ?? '').trim().toUpperCase();
        save(p);
        if (isCode(code)) enter(new OnlineDuel(code, p.name, false, deviceKey()));
        else ui.duel('', 'A code has six letters and digits.');
        break;
      }
      case 'duel-practice':
        enter(new PracticeDuel(p.name, level));
        duel!.ready(true);
        break;
      case 'duel-ready':
        duel?.ready(!duel.sides[duel.me].ready);
        break;
      case 'duel-share':
        if (duel) void share(duel.code);
        break;
      case 'duel-resume':
        ui.hide();
        ctl.active = true;
        break;
      case 'duel-leave':
        leaveDuel();
        ui.duel();
        break;
    }
  };
  /** Ranked and daily wins go to the server by themselves. It flies them again and works out the score. */
  async function send() {
    try {
      const r = await submit(mission, inputs);
      people.stale();
      ui.sent(`Verified by the server: ${num(r.score)} points, place ${r.place}.`);
    } catch (e) {
      ui.sent(`Not counted: ${e instanceof Error ? e.message : 'no answer'}.`);
    }
  }
  // ---------- other people ----------
  const assemble = (code: string, host: boolean) =>
    new SquadLink(code, host, deviceKey(), () => kitOf({ ship: p.ship, paint: p.paint, arms: p.arms, first: p.loadout[0] }));
  const invite = (code: string) => new OnlineDuel(code, p.name, true, deviceKey());
  net.onChange = () => {
    people.toast();
    redraw();
  };
  net.onInvite = () => audio.ui(true);
  net.onMatch = code => {
    if (mode !== 'menu') return;
    audio.ui(true);
    enter(new OnlineDuel(code, p.name, false, deviceKey()));
  };
  /** Another device may have come further. Whoever has more XP wins, and the other copy is overwritten. */
  net.onSave = json => {
    try {
      const theirs = repair(JSON.parse(json));
      if (theirs.xp > p.xp) {
        const { quality, touch, sound, music } = p;
        Object.assign(p, theirs, { quality, touch, sound, music });
        save(p);
        dress();
      }
    } catch {
      /* unreadable: this device's save stays */
    }
  };
  people.onInvite = (friend, kind) => {
    const code = newCode();
    if (kind === 'duel') enter(invite(code));
    else if (!needOf(p, SQUAD).ok) return ui.squad();
    else gather(assemble(code, true));
    void net.ask('invite', { id: friend, kind, code }).catch(() => ui.note('Your friend is not online.'));
  };
  people.onJoin = i => {
    if (duel) leaveDuel();
    if (squad) leaveSquad();
    if (i.kind === 'duel') enter(new OnlineDuel(i.code, p.name, false, deviceKey()));
    else if (needOf(p, SQUAD).ok) gather(assemble(i.code, false));
    else ui.squad();
  };
  /** News from the server redraws the open page, unless the player is typing on it. */
  function redraw() {
    if (mode !== 'menu' || (document.activeElement as HTMLElement | null)?.tagName === 'INPUT') return;
    const at = ui.current;
    if (at.endsWith(' home')) ui.home();
    else if (at.endsWith('friendspage')) ui.friends();
    else if (at.endsWith('ranks')) ui.ranks();
    else if (at.endsWith('pilotpage')) ui.pilot();
    else if (at.endsWith('duels') && !duel) ui.duel();
  }
  people.redraw = () => {
    (document.activeElement as HTMLElement | null)?.blur();
    redraw();
  };
  ctl.onPause = () => {
    if (mode === 'play' && (duel || squad)) {
      ctl.release();
      if (document.hidden || !document.hasFocus() || showing) return;
      ctl.active = false;
      if (squad) ui.squadMenu();
      else ui.duelMenu();
      return;
    }
    if (mode === 'play' && s.outcome === 'playing') {
      go('pause');
      ui.pause();
    }
  };
  ctl.onTouch = () => {
    ui.touch = true;
    document.body.classList.add('touch');
  };
  if (matchMedia('(pointer:coarse)').matches) {
    ctl.touch = ui.touch = true;
    document.body.classList.add('touch');
  }
  for (const b of ['fire', 'swap', 'vision', 'pause', 'deeper', 'nearer'] as const) ctl.bind($('b' + b), b);

  // ---------- what the player is told ----------
  const touch = () => ctl.touch || document.body.classList.contains('touch');
  const tip = (key: string, text: string, sec?: number) => {
    if (!told.has(key)) {
      told.add(key);
      hud.hint(text, sec);
    }
  };
  const forTouch = (text: string) =>
    touch()
      ? text
          .replace('Aim with the mouse. The ship follows', 'Left thumb flies. Drag on the right to aim')
          .replace('Hold the left button to fire', 'Hold the radiation button to fire')
          .replace('Press E for Dose Vision', 'Tap the scope for Dose Vision')
          .replace('Dodge with W A S D', 'Steer around it. Double tap the stick to burst')
      : text;
  const PHASE: Record<string, string[]> = {
    krust: ['', 'Break the four turning plates', 'It opens to spit seeds. Hit the eye'],
    tide: [
      '',
      'Cut the five glowing knots',
      'It opens when it breathes in. Hit the eye',
      'It is starving. Take the blue energy, or charge HADRON',
    ],
    gemini: [
      '',
      'Four linked guards, two on each side. Drop them all together',
      'Both gates down, then hit the eye',
      'The lightning turns. Gates first, then the eye',
    ],
    anchor: [
      '',
      'Cut the three chains that hold it up',
      'It swings, and its core is dark. Charge HADRON and hit it when it opens',
      'It swings faster now. Stay out from under it',
    ],
    rampart: [
      '',
      'Break the six plates',
      'Its plates grow back one by one. Keep the wall open',
      'It builds faster now. Break, then strike',
    ],
    static: [
      '',
      'Three linked minds. Drop them all together',
      'Only one is real. It is the one that opens',
      'The lightning turns. Move with the gap',
    ],
  };
  function react(e: SimEvent) {
    view.event(e, s);
    audio.event(e, s);
    const c = stageOf(s.level);
    switch (e.t) {
      case 'shot':
        if (!squad || e.by === squad.me) ctl.buzz([8, 6, 16, 60][e.weapon]);
        break;
      case 'shipHit':
        ctl.buzz(35);
        break;
      case 'vision':
        ctl.buzz(12);
        if (e.on) tip('vision', 'Violet is tumor, gold is healthy. The curve is the energy', 4);
        break;
      case 'kill':
        if (e.type === 'core') hud.pop(0, 0, e.z, duel ? c.boss : '+' + num(e.score), 'gold', duel ? 'destroyed' : c.boss + ' destroyed');
        else if (e.score && !duel) hud.pop(e.x, e.y, e.z, '+' + num(e.score), e.crit ? 'crit' : '', e.crit ? 'Critical' : '');
        freeze = Math.max(freeze, e.r > 2 ? 0.06 : e.crit ? 0.03 : 0);
        break;
      case 'rescue':
        hud.pop(e.x, e.y, e.z, duel ? 'Cells saved' : '+' + num(e.score), 'gold', duel ? '' : 'Cells saved');
        break;
      case 'cellHurt':
        hud.pop(e.x, e.y, e.z, 'Careful', 'bad');
        tip('gold', s.unlocked > 2 ? 'Healthy cell in the way. BRAGG (3) passes through gently' : 'Gold cells are alive. Do not hit them');
        break;
      case 'cellLost':
        hud.pop(e.x, e.y, e.z, 'Cell lost', 'bad');
        break;
      case 'pickup':
        hud.pop(e.x, e.y, e.z, e.kind === 'energy' ? '+ energy' : '+25 hull', 'o2');
        if (e.kind === 'energy') tip('energy', 'Fill the ship energy bar to trigger Overcharge');
        break;
      case 'down':
        hud.banner(
          e.who === squad?.me ? 'You are down' : `${names[e.who]} is down`,
          e.who === squad?.me ? 'A teammate can bring you back' : 'Fly close to bring them back',
          '#ff8a4a',
        );
        break;
      case 'revive':
        hud.banner(e.who === squad?.me ? 'Back in the fight' : `${names[e.who]} is back`, '', '#5dffb0');
        break;
      case 'crossfire':
        hud.pop(e.x, e.y, e.z, 'Crossfire', 'gold');
        break;
      case 'surge':
        hud.banner('Overcharge', 'Your ship is at full power', '#7ff0ff');
        break;
      case 'chainUp':
        if (e.mult >= 4 && !duel) hud.pop(s.ship.x, s.ship.y + 3, s.ship.z + 14, '×' + e.mult, 'gold');
        break;
      case 'chainBreak':
        tip('chain', 'Chain broken. Clean kills build it again');
        break;
      case 'unlock':
        hud.banner(WEAPONS[e.weapon].name, WEAPONS[e.weapon].line, ['#7ff0ff', '#ffd257', '#6fb4ff', '#c79bff'][e.weapon]);
        break;
      case 'section':
        place();
        break;
      case 'adapt': {
        hud.tumor(e.choice);
        const line = say(e.choice);
        if (line) hud.hint(line, 7);
        break;
      }
      case 'hint':
        hud.hint(forTouch(e.text));
        break;
      case 'escape':
        hud.pop(0, 3, s.ship.z + 40, 'Escaped', 'bad');
        if (e.n === levelAt(s.level).goal.max - 2) hud.hint('Two more escapes and the mission is lost', 5);
        break;
      case 'blocked':
        hud.hint(`Clot left behind: ${e.n} of ${levelAt(s.level).goal.max}`, 3);
        break;
      case 'missed':
        hud.hint(`Cluster lost: ${e.n} of ${levelAt(s.level).goal.max}`, 4);
        break;
      case 'dose':
        hud.hint(e.left > 20 ? 'Dose budget at 30%. Make every shot count' : 'Dose budget almost gone', 5);
        break;
      case 'zap':
        hud.pop(s.ship.x, s.ship.y + 2, s.ship.z + 12, 'Shock', 'bad');
        break;
      case 'bossIn':
        hud.banner(c.boss, c.bossLine, '#ff8ab8');
        hud.hint(PHASE[levelAt(s.level).boss][1], 6);
        break;
      case 'phase':
        freeze = 0.12;
        hud.hint(PHASE[levelAt(s.level).boss][e.n], 6);
        break;
      case 'bandWarn':
        if (s.bands.some(b => b.axis === 'spoke')) tip('spoke', 'Turning lightning: circle with the gap');
        else tip('band', 'Red lane: move out of it');
        break;
      case 'bossDying':
        slow = 1.6;
        break;
      case 'end':
        endT = e.won ? 0.8 : 1.6;
        if (duel)
          hud.banner(
            e.won ? 'Tumor destroyed' : s.why === 'time' ? 'Time' : 'Mission failed',
            'Waiting for your rival to finish',
            '#7ff0ff',
          );
        if (!e.won) {
          if (s.why === 'hull') view.fx.burst(s.ship.x, s.ship.y, s.ship.z, view.ship.lit.color, 40, 16, 1.2, 1.2);
          view.addShake(s.why === 'hull' ? 1 : 0.3);
          slow = 1;
        }
        break;
    }
  }
  function finish() {
    const f = finalScore(s);
    if (isDrill(s.level)) {
      const first = s.outcome === 'won' && s.level === FLIGHT_SCHOOL ? award(p, 'Flight school', SCHOOL_PAY, 'school') : [];
      save(p);
      go('won');
      ui.drill(stageOf(s.level).title, first[0]?.[1] ?? 0);
      return;
    }
    remember(p, s);
    if (s.outcome === 'lost') {
      save(p);
      go('lost');
      audio.defeat();
      ui.lost(s, mission, f);
      return;
    }
    const reward = recordWin(p, mission, s, f, dayOf(Date.now()));
    save(p);
    dress();
    go('won');
    party = 0;
    audio.victory(f.stars);
    ui.won(f, s, mission, reward);
    if (online() && mission.mode !== 'campaign') void send();
  }

  /** The stick rests in its corner, and jumps to wherever the thumb lands. */
  function drawStick() {
    if (!ctl.touch) return;
    const { on, x, y, dx, dy } = ctl.stick,
      el = $('stick');
    el.classList.toggle('on', on);
    el.style.translate = on ? `${x - el.offsetLeft - el.offsetWidth / 2}px ${y - el.offsetTop - el.offsetHeight / 2}px` : '';
    el.style.setProperty('--dx', String(dx));
    el.style.setProperty('--dy', String(dy));
  }

  // ---------- frame loop ----------
  // Lowers picture quality until the game is smooth.
  let sum = 0,
    frames = 0,
    warm = 0;
  function watch(dt: number) {
    if (p.quality >= 0 || document.hidden || dt > 0.4) return;
    warm += dt;
    if (warm < 1.5) return;
    sum += dt;
    if (++frames < 45) return;
    const avg = sum / frames;
    sum = frames = 0;
    if (avg > 0.0235 && view.quality > 0) {
      view.setQuality((view.quality - 1) as Quality);
      warm = 0;
    }
  }
  function playTick() {
    const i = bot ? bot(s) : ctl.sample(s);
    if (bot) {
      ctl.x = s.ax / 0.6009 / (innerWidth / innerHeight);
      ctl.y = s.ay / 0.6009;
    }
    if (coach) wish = coach(s);
    inputs.push(i);
    step(s, i);
    for (const e of s.events) react(e);
    if (s.vision > 0 && s.weapon > 1 && (!touch() || p.touch.depth))
      tip('slide', `${touch() ? 'Use + and −' : 'Scroll'} to move the peak. +2 is dead center`);
    if (s.dose < s.doseMax * 0.8) tip('dose', 'Shots spend your dose budget. A miss costs double');
  }
  function frame(now: number) {
    // A frame stamp can be older than `last` after a stall, so time never runs backwards.
    const raw = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = Math.max(last, now);
    t += raw;
    watch(raw);
    slow = Math.max(0, slow - raw);
    const speed = slow > 0 ? 0.3 : 1;
    let alpha = -1;
    if (mode === 'play' && squad) alpha = squadTicks(squad);
    else if (mode === 'play' && duel) alpha = duelTicks(duel);
    else if (freeze > 0) freeze -= raw;
    else if (mode === 'play' && !view.departing) acc += raw * speed;
    document.body.classList.toggle('departing', view.departing);
    let n = 0;
    while (acc >= TICK && n++ < 7) {
      acc -= TICK;
      if (mode === 'play' && s.outcome === 'playing') playTick();
      if (freeze > 0) {
        acc = 0;
        break;
      }
    }
    if (n >= 7) acc = 0;
    if (mode === 'play') {
      if (s.boss && s.weapon === 1 && s.lock < 0 && ctl.firing()) tip('short', 'ARC cannot reach that far. Try another beam');
      if (squad) hud.mates(s, squad.me, (x, y, z) => view.project(s, x, y, z));
      else if (duel) {
        if (showing && (endT -= raw) <= 0) showDuel(duel);
      } else if (s.outcome !== 'playing') {
        endT -= raw;
        if (endT <= 0) finish();
      }
    }
    if (mode === 'won' && !p.calm) {
      party -= raw;
      if (party <= 0) {
        party = 0.35 + Math.random() * 0.4;
        view.celebrate(s);
      }
    }
    const away = mode === 'menu' || mode === 'won' ? 1 : 0,
      still = mode === 'pause';
    view.menu += (away - view.menu) * Math.min(1, raw * (away ? 4 : 1.9));
    view.render(s, still ? 1 : alpha >= 0 ? alpha : acc * 60, still ? 0.0001 : raw * (duel || squad ? 1 : speed), ctl.firing(), s.surge);
    if (mode === 'play')
      hud.update(
        s,
        raw,
        (x, y, z) => view.project(s, x, y, z),
        s.stick ? innerWidth / 2 : ((ctl.x + 1) / 2) * innerWidth,
        s.stick ? innerHeight / 2 : ((1 - ctl.y) / 2) * innerHeight,
        view.shot,
      );
    drawStick();
    audio.tick(s, mode === 'play');
    requestAnimationFrame(frame);
  }
  // Dragging an empty part of a hangar page turns the ship or the weapon.
  let turning = 0;
  $('screen').addEventListener('pointerdown', e => {
    if (mode === 'menu' && !(e.target as HTMLElement).closest('button,input,select,section,aside,header')) turning = e.clientX;
  });
  addEventListener('pointermove', e => {
    if (!turning) return;
    view.lobby.yaw += (e.clientX - turning) * 0.008;
    turning = e.clientX;
  });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => (turning = 0));
  addEventListener('pointerdown', () => audio.unlock());
  addEventListener('keydown', () => audio.unlock());
  apply();
  const asked = new URLSearchParams(location.search),
    invited = asked.get('duel')?.toUpperCase() ?? '',
    called = asked.get('squad')?.toUpperCase() ?? '';
  if (online() && isCode(invited)) ui.duel(invited);
  else if (online() && isCode(called)) ui.squad(called);
  else ui.home();
  view.lobby.snap();
  view.render(s, 0, 0.016, false, 0);
  loading.classList.add('done');
  last = performance.now();
  requestAnimationFrame(frame);

  /** Hooks for the browser tests, on a developer's machine only: a scripted pilot must not be one console line away in a duel. They read the run and drive the test pilot; they cannot open a locked level or write progress. */
  if (!['localhost', '127.0.0.1', ''].includes(location.hostname)) return;
  Object.assign(window, {
    __cz: {
      get duel() {
        return duel;
      },
      get squad() {
        return squad;
      },
      /** Skill of a scripted pilot for this side of a duel, or -1 to fly by hand. */
      autoDuel(skill: number) {
        autopilot = skill;
      },
      get s() {
        return s;
      },
      get mode() {
        return mode;
      },
      view,
      ctl,
      launch: (level: number) => begin(campaign(level)),
      auto(on: boolean, skill = 1) {
        bot = on ? createBot(skill) : null;
      },
      /** What the test pilot would do now. It does not touch the game: a test has to do it with real fingers. */
      coach(on: boolean) {
        coach = on ? createBot(1) : null;
      },
      get wish() {
        return wish;
      },
      skip(ticks: number) {
        for (let i = 0; i < ticks && s.outcome === 'playing'; i++) {
          const q = bot ? bot(s) : IDLE;
          inputs.push(q);
          step(s, q);
        }
        view.resetLook(s.section);
        view.arrive();
        hud.reset();
        $('place').textContent = levelAt(s.level).sections[s.section].name;
      },
      check: () => ({ live: hashState(s), again: hashState(replay(createRun(options), inputs)) }),
      tape: () => ({ body: [...pack(inputs)], score: finalScore(s).total }),
      info() {
        const r = view.renderer;
        r.info.autoReset = false;
        r.info.reset();
        view.render(s, 0, 0.001, false, 0);
        const o = { ...r.info.render };
        r.info.autoReset = true;
        return o;
      },
    },
  });
}
void boot();
