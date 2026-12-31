/** Why a mission was lost, and one useful thing to try next. Based only on what happened in the run. */
import { levelAt } from '../content/campaign';
import type { State } from '../sim/types';

const REASONS: Record<string, string> = {
  escape: 'Eight seeds reached the bloodstream.',
  clusters: 'Four clusters of healthy cells were lost.',
  clots: 'Too many clots were left behind, and the river stopped.',
  seizure: 'The seizure peaked.',
};
export function whyLost(s: State): string {
  const L = levelAt(s.level);
  switch (s.why) {
    case 'hull':
      return 'Your ship was destroyed.';
    case 'tissue':
      return 'Too much healthy tissue was lost.';
    case 'dose':
      return 'The dose budget ran out before the mission was done.';
    case 'time':
      return 'Time ran out.';
    default:
      return REASONS[L.goal.kind];
  }
}
export function advice(s: State): string {
  const L = levelAt(s.level),
    n = s.stats,
    missed = n.shots ? Math.round((1 - n.hitShots / n.shots) * 100) : 0;
  if (s.why === 'tissue')
    return s.unlocked > 2
      ? 'Switch to BRAGG when gold cells are in the way. It passes through them gently and lands behind.'
      : 'Wait for a clear line. Gold cells recover if you stop hitting them.';
  if (s.why === 'dose' && n.shots && missed < 20)
    return 'You hit well but spent too much. HELIOS and ARC are the cheapest beams. HADRON costs eight times as much, so save it for dark ones and bosses.';
  if (s.why === 'dose')
    return n.shots
      ? `${missed}% of your shots hit nothing, and a miss costs double. Let go of the trigger until the reticle closes.`
      : 'Fire only when the reticle closes on a target.';
  if (s.why === 'goal') {
    if (L.goal.kind === 'escape') return 'Green seeds turn and run after a few seconds. Shoot them first, before anything else.';
    if (L.goal.kind === 'clusters')
      return 'A cluster counts as saved when every gnawer on it is dead. Aim for the gnawers as soon as you see gold.';
    if (L.goal.kind === 'clots') return 'Clots block the river. Shoot each one before you pass it. HELIOS reaches them from far away.';
    return 'Every kill calms the seizure, and every lightning shock feeds it. Clear the small ones quickly to bring it down.';
  }
  if (s.boss)
    return s.boss.phase === 1
      ? 'The boss marks a red lane before it strikes. Leave the lane, then shoot.'
      : 'Attack while it is open. When it closes, stop firing and dodge.';
  if (n.shots < 40) return 'The ship flies where you aim. Sweep the reticle over enemies and hold fire when it closes.';
  return 'Nothing can hurt you during a burst. Save it for when something is about to hit.';
}
