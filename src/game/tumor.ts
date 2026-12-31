/** Between the Adaptive Tumor AI and the game: when it is awake, what is kept in the save, and what the player is told about it. */
import { FEATURES, judge, learnerOf, repairLearner, TACTICS, type Choice } from '../sim/mind';
import type { State } from '../sim/types';
import { isDrill } from '../content/campaign';
import type { Mission } from './challenge';
import { modsOf, recordOf, type Progress } from './progress';

/** What each tactic is called, and what it does in the game. In the order of TACTICS. */
export const TACTIC: readonly { name: string; does: string }[] = [
  { name: 'Watching', does: 'Changes nothing. Learns how you fly.' },
  { name: 'Evasive', does: 'Tumor cells weave wider and jump away.' },
  { name: 'Aggressive', does: 'More divers. Attacks come faster.' },
  { name: 'Armored', does: 'Thicker cells, some in shells.' },
  { name: 'Infiltrating', does: 'Hides behind healthy cells.' },
  { name: 'Proliferating', does: 'Sends many small cells at once.' },
  { name: 'Exhausted', does: 'Attacks more slowly. You get room to breathe.' },
];
const pct = (v: number) => Math.round(v * 100) + '%';
/** The signal in the player's own flying that spoke most for the choice. In the order of FEATURES. */
const SIGNAL: readonly ((v: number) => string)[] = [
  () => '',
  v => `your accuracy, ${pct(v)}`,
  v => (v > 0.5 ? 'how little dose you spend' : 'how much dose you spend'),
  v => (v > 0.5 ? 'how well you spare healthy cells' : 'the healthy cells you hit'),
  v => (v > 0.4 ? 'the hits you took' : 'how few hits you took'),
  v => (v > 0.5 ? 'how fast you kill' : 'how slowly you kill'),
  v => (v > 0.4 ? 'how much you move' : 'how little you move'),
  v => `HELIOS, ${pct(v)} of your shots`,
  () => 'how the last sections went',
  () => 'the boss hall',
];
export function say(c: Choice): string {
  const t = TACTIC[c.tactic];
  if (c.held) return `The tumor is exhausted. ${t.does}`;
  if (c.tactic === 0) return '';
  return `The tumor adapts: ${t.name.toLowerCase()}. ${t.does} ${c.trial ? 'It is trying this out on you.' : `It noticed ${SIGNAL[c.why](c.value)}.`}`;
}
/** A solo mission. The tumor is awake in all of them. The first time through it only probes, and it may press harder each time after. */
export function campaignMission(p: Progress, level: number): Mission {
  const mods = modsOf(p);
  if (isDrill(level)) return { mode: 'campaign', level, seed: 1, mods, day: 0, twist: '' };
  const evolved = Math.min(4, recordOf(p, level).clears);
  return {
    mode: 'campaign',
    level,
    seed: 1,
    mods: { ...mods, mind: { learner: repairLearner(p.ai), strength: evolved ? 1 + evolved * 0.25 : 0.4 } },
    day: 0,
    twist: '',
    evolved,
  };
}
/** After every mission, won or lost, what was learned goes into the save. */
export function remember(p: Progress, s: State) {
  if (s.mind) p.ai = learnerOf(s.mind);
}
/** Everything the Tumor AI page shows. */
export function inspect(p: Progress) {
  const l = repairLearner(p.ai);
  return {
    seen: l.seen,
    force: l.force,
    habits: FEATURES.map((f, i) => ({ f, v: l.x[i] })).filter(h => !['bias', 'force', 'boss'].includes(h.f)),
    tactics: TACTICS.map((_, a) => {
      const j = judge(l, a, l.x);
      return { ...TACTIC[a], mean: Math.min(1, Math.max(0, j.mean)), doubt: j.doubt, n: l.n[a] };
    }),
  };
}
