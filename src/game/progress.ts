/** Everything a pilot keeps between sessions. Stored in this browser only; no account and no server needed. */
export { SHIPS } from './ships';
import { TIERS } from './ranks';
import { SHIPS } from './ships';
import { CAMPAIGN, LEVELS, stageOf } from '../content/campaign';
import type { Final } from '../sim/step';
import { STANDARD, type Mods, type State } from '../sim/types';
import { weekOf, type Mission } from './challenge';
import { cleanName } from './names';
import { TOUCH, type TouchSettings } from './settings';

export interface LevelRecord {
  clears: number;
  best: number;
  stars: number;
  time: number;
  accuracy: number;
  chain: number;
}
export interface Progress {
  xp: number;
  levels: Record<string, LevelRecord>;
  upgrades: Record<string, number>;
  /** CELL Credits. Earned by playing, never sold. */
  credits: number;
  /** Rewards already paid, so none is paid twice. */
  paid: string[];
  /** Level of each weapon, 1 to 5. */
  arms: number[];
  /** Primary and secondary weapon. */
  loadout: number[];
  avatar: number;
  ship: number;
  ships: number[];
  trail: number;
  trails: number[];
  /** Missions won in the current week. */
  week: { n: number; wins: number };
  /** Briefings already read. */
  seen: string[];
  /** What the Adaptive Tumor AI has learned on this device. Checked by src/ai before use. */
  ai: unknown;
  medals: string[];
  /** Personal rankings: best results first, for "ranked:<level>" and "daily". */
  boards: Record<string, { score: number; day: number }[]>;
  /** Finished online duels on this device. Private matches, so they are a memory and not a rank. */
  duels: { won: number; lost: number; drawn: number };
  name: string;
  paint: number;
  sound: number;
  music: number;
  assist: boolean;
  calm: boolean;
  quality: number;
  touch: TouchSettings;
}
const KEY = 'cell-zero-3',
  OLD = 'cell-zero-2';
export const fresh = (): Progress => ({
  xp: 0,
  levels: {},
  upgrades: {},
  credits: 0,
  paid: [],
  arms: [1, 1, 1, 1],
  loadout: [0, 1],
  avatar: 0,
  ship: 0,
  ships: [0],
  trail: 0,
  trails: [0],
  week: { n: 0, wins: 0 },
  seen: [],
  ai: null,
  medals: [],
  boards: {},
  name: '',
  paint: 0,
  sound: 0.7,
  music: 0.7,
  assist: true,
  calm: false,
  quality: -1,
  touch: { ...TOUCH },
  duels: { won: 0, lost: 0, drawn: 0 },
});
const EMPTY: LevelRecord = { clears: 0, best: 0, stars: 0, time: 0, accuracy: 0, chain: 0 };

/** Damaged or hand-edited saves must never break the game or open a level out of order. */
export function repair(raw: unknown): Progress {
  const p = fresh(),
    r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>,
    num = (v: unknown, lo: number, hi: number, d: number) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  p.xp = num(r.xp, 0, 1e9, 0);
  p.paint = Math.floor(num(r.paint, 0, 9, 0));
  p.sound = num(r.sound, 0, 1, 0.7);
  p.music = num(r.music, 0, 1, 0.7);
  p.quality = Math.round(num(r.quality, -1, 2, -1));
  p.assist = r.assist !== false;
  p.calm = r.calm === true;
  const t = (r.touch && typeof r.touch === 'object' ? r.touch : {}) as Record<string, unknown>;
  p.touch = {
    look: num(t.look, 0.3, 2.5, 1),
    stick: num(t.stick, 0.5, 2, 1),
    size: num(t.size, 0.8, 1.3, 1),
    opacity: num(t.opacity, 0.35, 1, TOUCH.opacity),
    haptics: t.haptics !== false,
    lefty: t.lefty === true,
    depth: t.depth === true,
  };
  const d = (r.duels && typeof r.duels === 'object' ? r.duels : {}) as Record<string, unknown>;
  for (const k of ['won', 'lost', 'drawn'] as const) p.duels[k] = Math.floor(num(d[k], 0, 1e6, 0));
  p.name = typeof r.name === 'string' ? cleanName(r.name) : '';
  if (Array.isArray(r.medals)) p.medals = [...new Set(r.medals.filter((m): m is string => typeof m === 'string' && m in MEDALS))];
  const levels = (r.levels ?? {}) as Record<string, Partial<LevelRecord>>;
  let open = true;
  for (const L of LEVELS) {
    const q = levels[L.id];
    if (!open || !q || typeof q !== 'object') {
      open = false;
      continue;
    }
    const k = {
      clears: Math.floor(num(q.clears, 0, 1e6, 0)),
      best: num(q.best, 0, 1e8, 0),
      stars: Math.floor(num(q.stars, 0, 3, 0)),
      time: num(q.time, 0, 1e5, 0),
      accuracy: num(q.accuracy, 0, 1, 0),
      chain: num(q.chain, 0, 1e5, 0),
    };
    if (k.clears) p.levels[L.id] = k;
    else open = false;
  }
  const up = (r.upgrades ?? {}) as Record<string, unknown>;
  for (const [k, u] of Object.entries(UPGRADES)) {
    const n = Math.floor(num(up[k], 0, u.cost.length, 0));
    if (n) p.upgrades[k] = n;
  }
  const words = (v: unknown, max: number) =>
      Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length < 40))].slice(-max) : [],
    picks = (v: unknown, n: number) => [
      ...new Set([0, ...(Array.isArray(v) ? v.filter(x => Number.isInteger(x) && x >= 0 && x < n) : [])]),
    ],
    list = (v: unknown) => (Array.isArray(v) ? v : []);
  p.credits = Math.floor(num(r.credits, 0, 1e7, 0));
  p.paid = words(r.paid, 2000);
  p.seen = words(r.seen, 60);
  p.arms = p.arms.map((_, i) => (i < weaponsOf(p) ? Math.floor(num(list(r.arms)[i], 1, 5, 1)) : 1));
  p.loadout = [0, 1].map(i => Math.floor(num(list(r.loadout)[i], 0, 3, i)));
  if (p.loadout[0] === p.loadout[1]) p.loadout = [0, 1];
  p.avatar = Math.floor(num(r.avatar, 0, 7, 0));
  p.ships = picks(r.ships, SHIPS.length);
  p.trails = picks(r.trails, TRAILS.length);
  p.ship = p.ships.includes(r.ship as number) ? (r.ship as number) : 0;
  p.trail = p.trails.includes(r.trail as number) ? (r.trail as number) : 0;
  const w = (r.week && typeof r.week === 'object' ? r.week : {}) as Record<string, unknown>;
  p.week = { n: Math.floor(num(w.n, 0, 1e6, 0)), wins: Math.floor(num(w.wins, 0, 1e4, 0)) };
  p.ai = r.ai ?? null;
  // Saves from before CELL Credits: pay once for what was already won.
  if (r.credits === undefined)
    LEVELS.forEach((L, i) => {
      const k = p.levels[L.id];
      if (k) for (const [id, n] of firstPay(i, k.stars)) pay(p, id, n);
    });
  const boards = (r.boards ?? {}) as Record<string, unknown>;
  for (const k of ['daily', ...LEVELS.map(L => 'ranked:' + L.id)]) {
    const b = boards[k];
    if (Array.isArray(b))
      p.boards[k] = b
        .filter(e => e && Number.isFinite(e.score) && Number.isFinite(e.day))
        .map(e => ({ score: e.score, day: e.day }))
        .sort((a, c) => c.score - a.score)
        .slice(0, 10);
  }
  return p;
}
export function load(): Progress {
  try {
    const now = localStorage.getItem(KEY);
    if (now) return repair(JSON.parse(now));
    const old = JSON.parse(localStorage.getItem(OLD) ?? 'null'); // the one-level build: keep rank, paint and settings
    return old
      ? repair({
          xp: old.xp,
          paint: old.paint,
          sound: old.sound,
          music: old.music,
          assist: old.assist,
          calm: old.calm,
          quality: old.quality,
        })
      : fresh();
  } catch {
    return fresh();
  }
}
let saved = () => {};
/** Called after every save, for the copy on the server. */
export const onSaved = (f: () => void) => (saved = f);
export function save(p: Progress) {
  saved();
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* private window: progress lasts until the page closes */
  }
}

// ---------- campaign ----------
export const recordOf = (p: Progress, level: number): LevelRecord => p.levels[LEVELS[level]?.id ?? ''] ?? EMPTY;
export type Status = 'done' | 'open' | 'power' | 'locked' | 'planned';
/** The single place that decides whether a level may be played: the mission before it, and the weapon power it asks for. */
export function statusOf(p: Progress, level: number): Status {
  if (!CAMPAIGN[level]?.level) return 'planned';
  if (recordOf(p, level).clears) return 'done';
  if (level > 0 && !recordOf(p, level - 1).clears) return 'locked';
  return needOf(p, level).ok ? 'open' : 'power';
}
export const canPlay = (p: Progress, level: number) => {
  const s = statusOf(p, level);
  return s === 'done' || s === 'open';
};
export const starsOf = (p: Progress) => LEVELS.reduce((n, L) => n + (p.levels[L.id]?.stars ?? 0), 0);

// ---------- ranks ----------
export const RANKS = [
  'Cadet',
  'Operator',
  'Specialist',
  'Navigator',
  'Precisionist',
  'Beam Master',
  'Vanguard',
  'Sentinel',
  'Luminary',
  'Zero',
];
export const NEED = (r: number) => Math.round(90000 * r + 45000 * r * r);
export const rankOf = (xp: number) => {
  let r = 0;
  while (r < 9 && xp >= NEED(r + 1)) r++;
  return r;
};

// ---------- equipment: bought with CELL Credits. Never used in ranked, daily or duel runs. ----------
export const UPGRADES: Record<string, { name: string; text: string[]; cost: number[]; apply: (m: Mods, n: number) => void }> = {
  hull: {
    name: 'Shield plating',
    text: ['+20 hull', '+40 hull'],
    cost: [1000, 2200],
    apply: (m, n) => {
      m.hull += 20 * n;
    },
  },
  dose: {
    name: 'Emitter cooling',
    text: ['+12% dose budget', '+24% dose budget'],
    cost: [1200, 2600],
    apply: (m, n) => {
      m.dose += 0.12 * n;
    },
  },
  burst: {
    name: 'Quick burst',
    text: ['Burst recharges 20% faster', 'Burst recharges 40% faster'],
    cost: [800, 1800],
    apply: (m, n) => {
      m.burst *= 1 - 0.2 * n;
    },
  },
  focus: {
    name: 'Motion tracking',
    text: ['Focus lasts 40% longer'],
    cost: [1400],
    apply: m => {
      m.focus = 1.4;
    },
  },
  magnet: {
    name: 'Collector',
    text: ['Energy is pulled in from further away'],
    cost: [900],
    apply: m => {
      m.magnet = Math.max(m.magnet, 11);
    },
  },
  scan: {
    name: 'Imaging array',
    text: ['Dose Vision lasts 25% longer', 'Dose Vision lasts 50% longer'],
    cost: [1100, 2400],
    apply: (m, n) => {
      m.scan += 0.25 * n;
    },
  },
};
export const TRAILS = [
  { name: 'Standard', color: '#59c8ff', cost: 0 },
  { name: 'Ember', color: '#ff7a3c', cost: 600 },
  { name: 'Violet', color: '#b06cff', cost: 600 },
  { name: 'Aurora', color: '#5dffb0', cost: 900 },
  { name: 'Gold', color: '#ffd257', cost: 1500 },
] as const;

// ---------- weapon power ----------
/** Radiation Power Score by weapon and level. A fictional equipment rating: not Gy, MeV or a particle count. */
export const RPS: readonly (readonly number[])[] = [
  [1000, 2000, 3500, 6000, 10000],
  [1500, 2800, 4200, 6500, 10000],
  [2000, 3500, 5000, 7500, 10000],
  [2500, 4000, 5500, 7800, 10000],
];
/** Price of levels 2 to 5. */
export const ARM_COST = [1500, 2500, 4500, 7500] as const;
export const ARM_NAME = ['Basic emitter', 'Beam collimation', 'Energy control', 'Beam modulation', 'High-capacity delivery'] as const;
/** Weapons are found during the campaign, at level 1. */
export const weaponsOf = (p: Progress) => (recordOf(p, 1).clears ? 4 : recordOf(p, 0).clears ? 2 : 1);
export const powerOf = (p: Progress, w: number) => (w < weaponsOf(p) ? RPS[w][p.arms[w] - 1] : 0);

export interface Need {
  weapon: number;
  need: number;
  have: number;
  owned: boolean;
  missing: number;
  /** Credits for every level still to buy. */
  cost: number;
  ok: boolean;
}
export function needOf(p: Progress, level: number): Need {
  const [weapon, need] = stageOf(level).needs,
    have = powerOf(p, weapon),
    from = p.arms[weapon] - 1,
    to = RPS[weapon].findIndex(r => r >= need);
  return {
    weapon,
    need,
    have,
    owned: weapon < weaponsOf(p),
    missing: Math.max(0, need - have),
    cost: ARM_COST.slice(from, Math.max(from, to)).reduce((a, b) => a + b, 0),
    ok: have >= need,
  };
}

export type Item = { kind: 'arm' | 'upgrade' | 'ship' | 'trail'; id: string };
/** Price of the next step of an item, or -1 when there is nothing to buy. */
export function priceOf(p: Progress, i: Item): number {
  const n = Number(i.id);
  switch (i.kind) {
    case 'arm':
      return n >= 0 && n < weaponsOf(p) ? (ARM_COST[p.arms[n] - 1] ?? -1) : -1;
    case 'upgrade':
      return !Object.hasOwn(UPGRADES, i.id) ? -1 : (UPGRADES[i.id].cost[p.upgrades[i.id] ?? 0] ?? -1);
    case 'ship':
      return SHIPS[n] && !p.ships.includes(n) ? SHIPS[n].cost : -1;
    case 'trail':
      return TRAILS[n] && !p.trails.includes(n) ? TRAILS[n].cost : -1;
  }
}
/** The only way credits are spent. */
export function buy(p: Progress, i: Item): boolean {
  const cost = priceOf(p, i),
    n = Number(i.id);
  if (cost < 0 || p.credits < cost) return false;
  p.credits -= cost;
  if (i.kind === 'arm') p.arms[n]++;
  else if (i.kind === 'upgrade') p.upgrades[i.id] = (p.upgrades[i.id] ?? 0) + 1;
  else if (i.kind === 'ship') p.ships.push((p.ship = n));
  else p.trails.push((p.trail = n));
  return true;
}
export function modsOf(p: Progress): Mods {
  const m = { ...STANDARD, arms: [...p.arms], first: p.loadout[0] };
  SHIPS[p.ship].apply(m);
  for (const [k, u] of Object.entries(UPGRADES)) {
    const n = p.upgrades[k] ?? 0;
    if (n) u.apply(m, n);
  }
  return m;
}

// ---------- achievements ----------
export const MEDALS: Record<string, [string, string]> = {
  skin: ['First contact', 'Defeat KRUST'],
  lung: ['Breath returned', 'Defeat TIDE'],
  brain: ['Quiet mind', 'Defeat STATIC'],
  clean: ['Not one lost', 'Win with every healthy cell alive'],
  untouched: ['Untouchable', 'Win without taking a hit'],
  chain: ['Sixteen', 'Reach a ×16 chain'],
  sharp: ['Dead center', '40 critical kills in one win'],
  precise: ['Every shot counts', 'Win with 85% accuracy or better'],
  thrifty: ['Light touch', 'Win with 60% of the dose unspent'],
  sealed: ['Nothing escapes', 'Win on Skin with no seeds escaped'],
  guardian: ['Guardian', 'Save six clusters in one win'],
  stars: ['Nine stars', 'Earn every star on Skin, Lung and Brain'],
  daily: ['Daily pilot', 'Win a daily challenge'],
};
function earned(p: Progress, m: Mission, s: State, f: Final): string[] {
  const n = s.stats,
    once = !n.retries,
    id = LEVELS[m.level].id;
  const tests: Record<string, boolean> = {
    [id]: true,
    clean: once && n.cellsTotal > 0 && !n.cellsLost,
    untouched: once && !n.hits,
    chain: n.bestMult >= 16,
    sharp: n.crits >= 40,
    precise: once && f.accuracy >= 0.85,
    thrifty: once && s.dose / s.doseMax >= 0.6,
    sealed: id === 'skin' && once && s.goal === 0,
    guardian: n.rescued >= 6,
    stars: starsOf(p) >= LEVELS.length * 3,
    daily: m.mode === 'daily',
  };
  return Object.keys(tests).filter(k => tests[k] && !p.medals.includes(k));
}

// ---------- CELL Credits ----------
export const SCHOOL_PAY = 400;
/** Pays a one-time reward. Returns what was really paid. */
function pay(p: Progress, id: string, amount: number): number {
  if (p.paid.includes(id)) return 0;
  p.paid.push(id);
  // Old dated rewards can never come back, so only the recent ones have to be remembered.
  const dated = p.paid.filter(x => /^(daily|week|ranked|duel|squad):/.test(x));
  if (dated.length > 120) p.paid = p.paid.filter(x => !dated.slice(0, 40).includes(x));
  p.credits += amount;
  return amount;
}
const BASE = (level: number) => 1000 + 400 * level;
const firstPay = (level: number, stars: number): [string, number][] => {
  const id = LEVELS[level].id;
  return [
    ['clear:' + id, BASE(level)],
    ['boss:' + id, 300],
    ...Array.from({ length: stars }, (_, n): [string, number] => [`star:${id}:${n + 1}`, 300]),
  ];
};
/** Replays always pay at least this share of the first win, so credits spent badly can never lock anyone out. */
export const REPLAY = 0.4;
export const replayPay = (level: number, clears: number) => Math.round((BASE(level) * Math.max(REPLAY, 0.7 - 0.1 * clears)) / 10) * 10;
export const WEEKLY = { wins: 5, credits: 1500 },
  DAILY = 800;
export type Paid = [label: string, amount: number][];
/** Extra ways to earn, for modes that are decided elsewhere. `once` ids are paid a single time. */
export function award(p: Progress, label: string, amount: number, once = ''): Paid {
  if (once) return pay(p, once, amount) ? [[label, amount]] : [];
  p.credits += amount;
  return [[label, amount]];
}
/** Every won mission counts toward the weekly challenge. */
export function countWeek(p: Progress, day: number): Paid {
  const n = weekOf(day);
  if (p.week.n !== n) p.week = { n, wins: 0 };
  return ++p.week.wins === WEEKLY.wins ? award(p, 'Weekly challenge', WEEKLY.credits, 'week:' + n) : [];
}
/** Wins with and against real people. Only the first few of a day pay, so two friends cannot farm each other. */
export const TEAM_PAY = { duel: { pays: 200, max: 5 }, squad: { pays: 450, max: 6 } } as const;
export function payTeam(p: Progress, kind: keyof typeof TEAM_PAY, day: number): Paid {
  const { pays, max } = TEAM_PAY[kind];
  for (let n = 1; n <= max; n++)
    if (!p.paid.includes(`${kind}:${day}:${n}`))
      return award(p, kind === 'duel' ? 'Duel won' : 'Squad mission won', pays, `${kind}:${day}:${n}`);
  return [];
}
export const seasonTiers = TIERS;
const SOLO_STEP = [0, 0.5, 0.75, 0.95, 1.1, 1.25, 1.4];
/** Solo rank: your best ranked score on every mission, compared with its three-star score. Skill only: XP and credits do not count. */
export function soloRank(p: Progress): { tier: number; points: number; flown: number } {
  let sum = 0,
    flown = 0;
  for (const L of LEVELS) {
    const b = p.boards['ranked:' + L.id]?.[0]?.score ?? 0;
    if (b) flown++;
    sum += b / L.starScore;
  }
  const k = sum / LEVELS.length;
  return { tier: SOLO_STEP.filter(x => k >= x).length - 1, points: Math.round(k * 1000), flown };
}

/** Ways to earn right now, best first. Every one can really be done. */
export function earnTips(p: Progress, day: number): { text: string; act: string; level: number; pays: number }[] {
  const tips: { text: string; act: string; level: number; pays: number }[] = [];
  if (!p.paid.includes('daily:' + day)) tips.push({ text: "Today's daily challenge", act: 'daily', level: 0, pays: DAILY });
  LEVELS.forEach((_, i) => {
    const r = recordOf(p, i);
    if (!r.clears) return;
    const pays = replayPay(i, r.clears) + (3 - r.stars) * 300;
    tips.push({
      text: `Replay ${CAMPAIGN[i].organ}${r.stars < 3 ? ` for ${3 - r.stars} more ${r.stars === 2 ? 'star' : 'stars'}` : ''}`,
      act: 'brief',
      level: i,
      pays,
    });
  });
  return tips.sort((a, b) => b.pays - a.pays).slice(0, 3);
}
/** What to do next. There is always something. */
export interface Goal {
  kind: 'play' | 'power' | 'stars';
  level: number;
  need: Need;
}
export function goalOf(p: Progress): Goal {
  const i = LEVELS.findIndex((_, n) => !recordOf(p, n).clears),
    level = i < 0 ? LEVELS.findIndex((_, n) => recordOf(p, n).stars < 3) : i;
  if (i < 0) return { kind: 'stars', level: Math.max(0, level), need: needOf(p, Math.max(0, level)) };
  const need = needOf(p, i);
  return { kind: need.ok ? 'play' : 'power', level: i, need };
}

// ---------- finishing a run ----------
export interface Reward {
  xp: number;
  before: number;
  records: string[];
  medals: string[];
  unlocked: number;
  place: number;
  /** What was paid, line by line. */
  credits: Paid;
  /** A weapon found for the first time. */
  found: number[];
  tier: [before: number, after: number];
}
/** Writes a win into the save. Repeat wins pay full XP only for beating your best, so easy levels cannot be farmed. */
export function recordWin(p: Progress, m: Mission, s: State, f: Final, day: number): Reward {
  if (s.outcome !== 'won') throw new Error('only a win can be recorded');
  const out: Reward = {
    xp: 0,
    before: p.xp,
    records: [],
    medals: [],
    unlocked: -1,
    place: 0,
    credits: [],
    found: [],
    tier: [soloRank(p).tier, 0],
  };
  if (m.mode === 'campaign') {
    const id = LEVELS[m.level].id,
      old = recordOf(p, m.level),
      first = !old.clears,
      next = m.level + 1,
      guns = weaponsOf(p),
      wasOpen = canPlay(p, next);
    if (!first && f.total > old.best) out.records.push('Best score');
    if (!first && f.stars > old.stars) out.records.push('Most stars');
    if (!first && f.seconds < old.time) out.records.push('Fastest time');
    if (!first && f.accuracy > old.accuracy + 0.005) out.records.push('Best accuracy');
    if (!first && s.stats.bestChain > old.chain) out.records.push('Longest chain');
    out.xp = first ? f.total : Math.round(Math.max(0, f.total - old.best) + f.total * 0.05);
    p.levels[id] = {
      clears: old.clears + 1,
      best: Math.max(old.best, f.total),
      stars: Math.max(old.stars, f.stars),
      time: first ? f.seconds : Math.min(old.time, f.seconds),
      accuracy: Math.max(old.accuracy, f.accuracy),
      chain: Math.max(old.chain, s.stats.bestChain),
    };
    if (!wasOpen && canPlay(p, next)) out.unlocked = next;
    for (let w = guns; w < weaponsOf(p); w++) out.found.push(w);
    const paid = firstPay(m.level, f.stars),
      sum = (x: typeof paid) => x.reduce((n, [k, v]) => n + pay(p, k, v), 0),
      won = sum(paid.slice(0, 2)),
      forStars = sum(paid.slice(2));
    if (won) out.credits.push(['First victory', won - 300], [CAMPAIGN[m.level].boss + ' defeated', 300]);
    else {
      const better = Math.min(400, Math.round((Math.max(0, f.total - old.best) / Math.max(1, old.best)) * 200) * 10);
      out.credits.push(...award(p, 'Mission replayed', replayPay(m.level, old.clears)));
      if (better) out.credits.push(...award(p, 'Score improved', better));
      if (m.evolved) out.credits.push(...award(p, 'Evolved tumor', Math.round(BASE(m.level) * 0.03) * 10));
    }
    if (forStars > 0) out.credits.push([forStars > 300 ? 'New stars' : 'New star', forStars]);
  } else {
    const key = m.mode === 'daily' ? 'daily' : 'ranked:' + LEVELS[m.level].id,
      b = (p.boards[key] ??= []),
      best = Math.max(0, ...b.filter(e => m.mode === 'ranked' || e.day === m.day).map(e => e.score)),
      entry = { score: f.total, day: m.mode === 'daily' ? m.day : day };
    if (f.total > best) out.records.push(m.mode === 'daily' ? 'Best today' : 'Best ranked score');
    out.xp = Math.round(Math.max(0, f.total - best) * 0.25);
    b.push(entry);
    b.sort((x, y) => y.score - x.score);
    out.place = b.indexOf(entry) + 1;
    b.length = Math.min(10, b.length);
    if (m.mode === 'daily') out.credits.push(...award(p, 'Daily challenge', DAILY, 'daily:' + m.day));
    else if (f.total > best) out.credits.push(...award(p, 'Ranked record', 250, `ranked:${LEVELS[m.level].id}:${day}`));
  }
  out.credits.push(...countWeek(p, day));
  p.xp += out.xp;
  out.medals = earned(p, m, s, f);
  p.medals.push(...out.medals);
  const forMedals = out.medals.reduce((n, k) => n + pay(p, 'medal:' + k, 100), 0);
  if (forMedals) out.credits.push([out.medals.length > 1 ? `${out.medals.length} achievements` : 'Achievement', forMedals]);
  out.tier[1] = soloRank(p).tier;
  return out;
}
