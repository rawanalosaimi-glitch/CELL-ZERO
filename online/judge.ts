/** Replays ranked runs. One object per pilot, so a slow replay never holds up anybody else. */
import { DurableObject } from 'cloudflare:workers';
import { LEVELS } from '../src/content/campaign';
import { daily, dayOf, ranked, verify, type Verdict } from '../src/game/challenge';
import { unpack } from '../src/game/tape';
import type { Env } from './worker';

export class Judge extends DurableObject<Env> {
  /** The board a run belongs to and the score it really earned. The page never tells its score, only its inputs. */
  verdict(mode: string, level: string, day: number, tape: Uint8Array): Verdict & { board: string } {
    const no = (reason: string) => ({ ok: false, reason, score: 0, stars: 0, seconds: 0, board: '' }),
      n = LEVELS.findIndex(l => l.id === level),
      today = dayOf(Date.now());
    if (mode !== 'ranked' && mode !== 'daily') return no('only ranked and daily runs count');
    if (mode === 'ranked' && n < 0) return no('unknown level');
    if (mode === 'daily' && (day > today || day < today - 1)) return no('that day is over');
    try {
      return {
        ...verify(mode === 'daily' ? daily(day) : ranked(n), unpack(tape)),
        board: mode === 'daily' ? `daily:${day}` : `level:${level}`,
      };
    } catch (e) {
      return no(e instanceof Error ? e.message : 'bad recording');
    }
  }
}
