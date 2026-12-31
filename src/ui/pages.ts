/** The hangar pages: lobby, campaign, briefing, Radiation Lab, codex. Each function turns the save into markup and nothing else. */
import { CAMPAIGN, levelAt, LEVELS } from '../content/campaign';
import { inspect, TACTIC } from '../game/tumor';
import type { State } from '../sim/types';
import { BRIEFINGS, CODEX, type Briefing } from '../content/medical';
import { daily, dayOf, weekOf } from '../game/challenge';
import {
  ARM_NAME,
  canPlay,
  earnTips,
  goalOf,
  MEDALS,
  needOf,
  NEED,
  powerOf,
  priceOf,
  RANKS,
  rankOf,
  recordOf,
  RPS,
  seasonTiers,
  SHIPS,
  soloRank,
  statusOf,
  TRAILS,
  UPGRADES,
  weaponsOf,
  WEEKLY,
  type Item,
  type Progress,
} from '../game/progress';
import { PAINTS } from '../render/models';
import { GEAR, WEAPONS } from '../sim/weapons';
import { avatar, cr, curve, icon, num, safe, stars, TINT } from './parts';

export const ORGAN_IDS = ['skin', 'lung', 'brain', 'liver', 'bone', 'heart', 'lymph', 'origin'] as const;
/** Buttons and numbers at the top of every hangar page. */
export const bar = (p: Progress, title = '', back = 'home') => {
  const r = rankOf(p.xp),
    a = NEED(r),
    b = NEED(r + 1);
  return `<header class="topbar">${title ? `<button class="back" data-a="${back}">Back</button><h2>${title}</h2>` : '<div class="mark"><b>CELL <i>ZERO</i></b><span>Precision Is Survival</span></div>'}<div class="purse" title="CELL Credits. Earned by playing, never sold">${cr(p.credits)}</div>${title ? '' : `<button class="round" data-a="settings" aria-label="Settings">${icon('gear')}</button>`}<button class="chip" data-a="pilot">${avatar(p.avatar)}<span><b>${safe(p.name) || 'Pilot'}</b><small>${RANKS[r]}, rank ${r + 1}</small><span class="bar2"><i style="--w:${r > 8 ? 100 : ((p.xp - a) / (b - a)) * 100}%"></i></span></span></button></header>`;
};
export const powerLine = (p: Progress, level: number) => {
  const n = needOf(p, level),
    w = WEAPONS[n.weapon];
  return `<div class="rq ${n.ok ? 'ok' : ''}"><i style="--c:${TINT[n.weapon]}"></i><b>${w.name} ${num(n.need)} RPS</b><span>${n.ok ? `You have ${num(n.have)}` : n.owned ? `You have ${num(n.have)}. ${num(n.missing)} missing` : `Not found yet`}</span></div>`;
};

export function home(p: Progress, now: number, social: string): string {
  const g = goalOf(p),
    c = CAMPAIGN[g.level],
    day = dayOf(now),
    d = daily(day),
    dailyDone = p.paid.includes('daily:' + day),
    wins = p.week.n === weekOf(day) ? Math.min(WEEKLY.wins, p.week.wins) : 0,
    solo = soloRank(p),
    duels = p.duels.won + p.duels.lost + p.duels.drawn;
  const item = (act: string, ic: string, name: string, line: string) =>
    `<button data-a="${act}">${icon(ic)}<span><b>${name}</b><small>${line}</small></span></button>`;
  const next =
    g.kind === 'power'
      ? `<p class="want">Upgrade ${WEAPONS[g.need.weapon].name} to open this mission</p>${powerLine(p, g.level)}<button class="go2" data-a="hangar" data-level="${g.need.weapon}">Radiation Lab</button>`
      : `<p>${g.kind === 'stars' ? `${stars(recordOf(p, g.level).stars)} Three stars are possible` : c.story}</p>${powerLine(p, g.level)}`;
  return `${bar(p)}<aside class="deck">${item('hangar', 'atom', 'Radiation Lab', `${WEAPONS[p.loadout[0]].name} ${num(powerOf(p, p.loadout[0]))} RPS`)}${item('daily', 'sun', 'Daily challenge', dailyDone ? 'Done. New one tomorrow' : `${CAMPAIGN[d.level].organ}. ${canPlay(p, d.level) ? 'Pays 800 credits' : 'Reach it first'}`)}${item('campaign', 'week', 'Weekly challenge', wins >= WEEKLY.wins ? 'Done. Well flown' : `Win ${WEEKLY.wins} missions: ${wins} of ${WEEKLY.wins}`)}${item('ranks', 'cup', 'Leaderboards', `${seasonTiers[solo.tier]} in Solo`)}${item('medals', 'star', 'Achievements', `${p.medals.length} of ${Object.keys(MEDALS).length}`)}${item('codex', 'book', 'Medical Codex', 'The real science')}${social}</aside>
<section class="next"><span class="tagline">${g.kind === 'stars' ? 'Improve' : 'Next mission'}</span><h3>${c.organ}: ${c.title}</h3>${next}</section>
<footer class="modes"><button class="mode solo" data-a="campaign"><b>Solo Campaign</b><small>${LEVELS.filter((_, i) => recordOf(p, i).clears).length} of ${LEVELS.length} missions won</small></button><button class="mode versus1" data-a="duel"><b>Radiation Duel</b><small>${duels ? `${p.duels.won} won of ${duels}` : 'One against one'}</small></button><button class="mode squad" data-a="squad"><b>Squad Campaign</b><small>Two to four pilots, one tumor</small></button><button class="play go" data-a="${g.kind === 'power' ? 'campaign' : 'brief'}" data-level="${g.level}"><b>Play</b><small>Level ${g.level + 1}: ${c.organ}</small></button></footer>`;
}

export function campaign(p: Progress): string {
  const row = CAMPAIGN.map((c, i) => {
    const st = statusOf(p, i),
      r = recordOf(p, i),
      n = needOf(p, i),
      head = `<i class="n">${i + 1}</i><b>${c.organ}</b><span>${c.title}</span>`,
      open = st === 'done' || st === 'open' || st === 'power',
      note =
        st === 'done'
          ? `${stars(r.stars)}${num(r.best)}`
          : st === 'open'
            ? 'Ready'
            : st === 'power'
              ? `Needs ${WEAPONS[n.weapon].name} ${num(n.need)}. You have ${num(n.have)}`
              : st === 'locked'
                ? `Locked. Complete ${CAMPAIGN[i - 1].organ} first`
                : 'In development';
    return `<li class="${st}">${open ? `<button ${st === 'open' ? 'class="go"' : ''} data-a="brief" data-level="${i}" data-organ="${ORGAN_IDS[i]}">` : '<div>'}${head}<em>${note}</em>${open ? '</button>' : '</div>'}</li>`;
  }).join('');
  const s = soloRank(p);
  return `${bar(p, 'Solo Campaign')}<ol class="map">${row}</ol><section class="next"><span class="tagline">Solo rank</span><h3>${seasonTiers[s.tier]}</h3><p>${s.points} points from ranked runs on ${s.flown} of ${LEVELS.length} missions. Only your score counts, never your equipment.</p><button class="go2" data-a="ranks">Leaderboards</button></section>`;
}

const row = (a: string, b: string) => `<dt>${a}<dd>${b}`;
export const facts = (m: Briefing) =>
  `<dl class="facts">${row('Symptoms', m.symptoms)}${row('Risk factors', m.risks)}${row('How it spreads', m.spread)}${row('Usual treatment', m.treatment)}${row('Outlook', m.severity)}</dl><p class="fine">The patient is invented. General education, not medical advice.</p>`;
export function brief(p: Progress, level: number, more: boolean, touch: boolean): string {
  const c = CAMPAIGN[level],
    L = c.level!,
    st = statusOf(p, level),
    n = needOf(p, level),
    m = BRIEFINGS[ORGAN_IDS[level]],
    ready = canPlay(p, level),
    r = recordOf(p, level);
  const tips = ready
    ? ''
    : `<div class="lack"><b>${n.owned ? `${WEAPONS[n.weapon].name} is ${num(n.missing)} RPS short` : `${WEAPONS[n.weapon].name} has not been found yet`}</b><p>${n.owned ? `The upgrade costs ${cr(n.cost)}. You have ${cr(p.credits)}.` : 'Complete the mission before this one.'}</p>${
        p.credits < n.cost
          ? `<p>Earn more:</p><ul class="tips">${earnTips(p, dayOf(Date.now()))
              .map(t => `<li><button data-a="${t.act}" data-level="${t.level}">${t.text}<em>about ${cr(t.pays)}</em></button></li>`)
              .join('')}</ul>`
          : ''
      }</div>`;
  return `${bar(p, `Level ${level + 1}: ${c.title}`, 'campaign')}<div class="file"><section><span class="tagline">Patient file</span><h3>${m.cancer}</h3><p class="who2">${m.patient}. ${m.stage}.</p><p>${m.about} ${m.role}</p>${more ? facts(m) : `<button class="link" data-more="${level}">Learn more</button>`}</section>
<section><span class="tagline">Mission</span><p class="mission">${c.goal} Then destroy ${c.boss}.</p><ul class="news">${c.news.map(([a, b]) => `<li><b>${a}</b> ${b}</li>`).join('')}</ul><p class="protect"><b>Protect</b> ${m.protect}</p><p class="nova"><b>NOVA</b> ${m.nova}</p>${powerLine(p, level)}${tips}</section></div>
<div class="row dock">${ready ? `<button class="go" data-a="launch" data-level="${level}">Launch</button>` : `<button class="go" data-a="hangar" data-level="${n.weapon}">Radiation Lab</button>`}${st === 'done' ? `<button data-a="ranked" data-level="${level}">Ranked run</button>` : ''}${level === 0 && !r.clears ? '<button data-a="school">Flight school</button>' : ''}<div class="threestars">${stars(r.stars)}<span>Win. Save 95% of healthy cells without a continue. Reach ${num(L.starScore)} points.</span></div>${level === 0 && !r.clears ? `<p class="keys2">${touch ? 'Left thumb flies. Right thumb aims. The radiation button fires.' : 'Mouse aims and flies. Left button fires. E opens Dose Vision.'}</p>` : ''}</div>`;
}

export type LabTab = 'weapons' | 'ships' | 'systems' | 'style';
export interface LabState {
  tab: LabTab;
  weapon: number;
  ship: number;
}
const bars = (rows: [string, number][]) =>
  `<div class="bars">${rows.map(([n, v]) => `<span>${n}</span><span class="bar2"><i style="--w:${Math.max(4, Math.min(100, v * 100))}%"></i></span>`).join('')}</div>`;
const GOOD: [string, string][] = [
  ['Hits everything in line. Fast and cheap.', 'Healthy cells in the line are hit too. Weaker with depth.'],
  ['Hits up to five targets at once. Easy to aim.', 'Reaches only a third as far as the others.'],
  ['Gentle on the way in, strong at the target. Almost nothing beyond.', 'Slower, and each shot costs more dose.'],
  ['The hardest hit in the game, and the best against dark cores.', 'Has to charge, and one shot costs eight times the dose.'],
];
export function lab(p: Progress, t: LabState): string {
  const tabs: [LabTab, string][] = [
      ['weapons', 'Weapons'],
      ['ships', 'Ships'],
      ['systems', 'Systems'],
      ['style', 'Style'],
    ],
    buy = (i: Item, label: string) => {
      const c = priceOf(p, i),
        ok = c >= 0 && p.credits >= c;
      return `<button class="go2" data-buy="${i.kind}:${i.id}" ${ok ? '' : 'disabled'}>${label} ${cr(c)}</button>${ok ? '' : `<small class="short">${num(c - p.credits)} credits missing</small>`}`;
    };
  let main = '';
  if (t.tab === 'weapons') {
    const w = t.weapon,
      W = WEAPONS[w],
      own = w < weaponsOf(p),
      n = p.arms[w],
      top = n > 4,
      dps = (k: number, lv: number) => ((WEAPONS[k].damage * GEAR.power[lv - 1]) / (WEAPONS[k].cooldown + WEAPONS[k].charge)) * 60;
    main = `<ul class="rack">${WEAPONS.map(
      (x, i) =>
        `<li><button data-weapon="${i}" aria-pressed="${i === w}" class="${i < weaponsOf(p) ? '' : 'shut'}" style="--c:${TINT[i]}"><b>${x.name}</b><small>${i < weaponsOf(p) ? `${num(powerOf(p, i))} RPS` : `Found in ${i === 1 ? 'Skin' : 'Lung'}`}</small>${p.loadout[0] === i ? '<em>1</em>' : p.loadout[1] === i ? '<em>2</em>' : ''}</button></li>`,
    ).join(
      '',
    )}</ul><section class="sheet" style="--c:${TINT[w]}"><h3>${W.name}</h3><p class="kind">${W.particle[0].toUpperCase() + W.particle.slice(1)} beam. ${own ? ARM_NAME[n - 1] : 'Not found yet'}</p><div class="pips" role="img" aria-label="Level ${n} of 5">${[1, 2, 3, 4, 5].map(i => `<i class="${own && i <= n ? 'on' : ''}"></i>`).join('')}</div><div class="rps"><b>${num(own ? RPS[w][n - 1] : 0)}</b>${own && !top ? `<span>next</span><b class="then">${num(RPS[w][n])}</b>` : ''}<small>Radiation Power Score. A game rating, not a dose</small></div>${curve(w)}<p class="plus">${GOOD[w][0]}</p><p class="minus">${GOOD[w][1]}</p>${bars(
      [
        ['Damage', dps(w, n) / 480],
        ['Reach', W.range / 95],
        ['Economy', 1 / (((W.dose * GEAR.cost[n - 1]) / W.damage) * 26 * 1.05)],
        ['Tissue safety', (1.32 - GEAR.harm[n - 1]) * [0.62, 0.8, 1.1, 1][w]],
      ],
    )}${
      !own
        ? `<p class="want">Complete ${w === 1 ? 'Skin' : 'Lung'} to find it. Level 1 is free.</p>`
        : top
          ? '<p class="want">Fully upgraded</p>'
          : `<p class="gain"><b>${ARM_NAME[n]}</b> ${pc(GEAR.power[n] / GEAR.power[n - 1])} damage, ${pc(GEAR.harm[n] / GEAR.harm[n - 1])} harm to healthy cells, ${pc(GEAR.cost[n] / GEAR.cost[n - 1])} dose per shot</p>${buy({ kind: 'arm', id: String(w) }, 'Upgrade')}`
    }${own ? `<div class="slots"><button data-slot="0" aria-pressed="${p.loadout[0] === w}">Primary</button><button data-slot="1" aria-pressed="${p.loadout[1] === w}">Secondary</button><button data-a="school">Test range</button></div>` : ''}</section>`;
  } else if (t.tab === 'ships') {
    const S = SHIPS[t.ship],
      own = p.ships.includes(t.ship);
    main = `<ul class="rack">${SHIPS.map((x, i) => `<li><button data-ship="${i}" aria-pressed="${i === t.ship}" class="${p.ships.includes(i) ? '' : 'shut'}"><b>${x.name}</b><small>${x.role}</small>${p.ship === i ? '<em>●</em>' : ''}</button></li>`).join('')}</ul><section class="sheet"><h3>${S.name}</h3><p class="kind">${S.role}</p><p>${S.text}</p>${bars(['Speed', 'Armor', 'Precision', 'Support'].map((n, i) => [n, S.bars[i] / 5]))}${own ? (p.ship === t.ship ? '<p class="want">Equipped</p>' : `<button class="go2" data-equip="${t.ship}">Equip</button>`) : buy({ kind: 'ship', id: String(t.ship) }, 'Buy')}<p class="fine">Ranked runs and duels use the same standard ship for everyone.</p></section>`;
  } else if (t.tab === 'systems')
    main = `<section class="sheet broad"><p>These work in the campaign only.</p><div class="ups">${Object.entries(UPGRADES)
      .map(([k, u]) => {
        const n = p.upgrades[k] ?? 0,
          full = n >= u.cost.length,
          c = u.cost[n];
        return `<button data-buy="upgrade:${k}" ${full || p.credits < c ? 'disabled' : ''} class="${n ? 'got' : ''}"><b>${u.name}</b><span>${u.text[Math.min(n, u.text.length - 1)]}</span><small>${full ? 'Complete' : cr(c)}</small></button>`;
      })
      .join('')}</div></section>`;
  else {
    const r = rankOf(p.xp);
    main = `<section class="sheet broad"><h3>Paint</h3><p>Earned with pilot rank.</p><div class="paints">${PAINTS.map((q, i) => `<button data-paint="${i}" ${r < q.rank ? 'disabled' : ''} aria-pressed="${p.paint === i}"><i style="background:linear-gradient(135deg,${q.hull} 60%,${q.lit} 60%)"></i>${q.name}<small>${r < q.rank ? `Rank ${q.rank + 1}` : p.paint === i ? 'Equipped' : 'Unlocked'}</small></button>`).join('')}</div><h3>Engine trails</h3><div class="paints">${TRAILS.map(
      (q, i) => {
        const own = p.trails.includes(i);
        return `<button ${own ? `data-trail="${i}"` : `data-buy="trail:${i}"`} ${own || p.credits >= q.cost ? '' : 'disabled'} aria-pressed="${p.trail === i}"><i style="background:linear-gradient(90deg,${q.color},transparent)"></i>${q.name}<small>${own ? (p.trail === i ? 'Equipped' : 'Owned') : cr(q.cost)}</small></button>`;
      },
    ).join('')}</div></section>`;
  }
  return `${bar(p, 'Radiation Lab')}<div class="tabs">${tabs.map(([k, n]) => `<button data-tab="${k}" aria-pressed="${k === t.tab}">${n}</button>`).join('')}</div>${main}`;
}
const pc = (k: number) => (k >= 1 ? '+' : '−') + Math.round(Math.abs(k - 1) * 100) + '%';

/** What the tumor tried in this mission, and how hard each section really was. */
export function lessons(s: State): string {
  const log = s.mind?.log.filter(c => c.reward || c.pressure) ?? [];
  if (!log.length) return '';
  return `<div class="card lessons"><b>What the tumor learned</b><ul>${log.map(c => `<li><span>${levelAt(s.level).sections[c.section].name}</span><em>${TACTIC[c.tactic].name}</em>${bar3(c.pressure)}</li>`).join('')}</ul><small>The bar shows how hard each section pressed you. It aims for the middle.</small></div>`;
}
const bar3 = (v: number) => `<i class="bar2" style="--w:${Math.round(v * 100)}%"><i></i></i>`;
const HABIT: Record<string, string> = {
  aim: 'Accuracy',
  thrift: 'Dose saved',
  care: 'Healthy cells spared',
  pain: 'Hits taken',
  tempo: 'Killing speed',
  motion: 'Movement',
  photon: 'Shots with HELIOS',
};
export function tumor(p: Progress): string {
  const t = inspect(p),
    top = Math.max(...t.tactics.map(k => k.mean));
  return `${bar(p, 'Adaptive Tumor AI')}<div class="codex mindpage"><article><h3>What it knows about you</h3><p>${t.seen ? `Learned from ${t.seen} section${t.seen > 1 ? 's' : ''} you flew.` : 'It has not met you yet. Fly a mission.'}</p><ul>${t.habits.map(h => `<li><span>${HABIT[h.f]}</span>${bar3(h.v)}</li>`).join('')}</ul></article>
<article><h3>How well it expects each tactic to work</h3><p>A full bar means a fair fight: hard, but not hopeless.</p><ul>${t.tactics.map(k => `<li class="${k.mean === top ? 'top' : ''}"><span title="${k.does}">${k.name}</span>${bar3(k.mean)}<em>${k.n} tried</em></li>`).join('')}</ul></article>
<article><h3>How it learns</h3><p>This is machine learning on your device: a contextual bandit called LinUCB. It looks at how you fly, picks a tactic, and checks afterwards how hard the section was. It is rewarded for a fair fight, not for beating you.</p><p>When your hull, dose or healthy tissue runs low, a fixed rule makes it ease off. It sleeps in ranked runs, daily challenges and duels, so those are the same for everyone.</p><p class="ingame"><b>Not real biology</b> Real tumors do not learn a pilot's habits. This is a game opponent.</p>${t.seen ? '<button data-forget="1">Make it forget me</button>' : ''}</article></div>`;
}
export const codex = (p: Progress) =>
  `${bar(p, 'Medical Codex')}<p><button class="link" data-a="tumor">See what the Adaptive Tumor AI has learned about you</button></p><div class="codex">${CODEX.map(e => `<article><h3>${e.title}</h3><p>${e.real}</p><p class="ingame"><b>In the game</b> ${e.game}</p></article>`).join('')}</div>`;
export const medals = (p: Progress) =>
  `${bar(p, 'Achievements')}<p>Each one pays 100 credits, once.</p><div class="medals">${Object.entries(MEDALS)
    .map(([k, [n, d]]) => `<div class="${p.medals.includes(k) ? 'got' : ''}"><b>${n}</b>${d}</div>`)
    .join('')}</div>`;
