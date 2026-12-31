/** Names and limits of the competitive ranks. Each mode has its own rating. Shared by the page and the server. */
export const TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Legend'] as const;
/** Duel rating needed for each tier. Everyone starts at 1000. */
export const DUEL_AT = [0, 1040, 1120, 1220, 1340, 1480, 1650] as const;
/** Squad points needed for each tier. */
export const SQUAD_AT = [0, 300, 800, 1600, 3000, 5000, 8000] as const;
export const tierOf = (points: number, at: readonly number[]) => {
  let i = 0;
  while (i < at.length - 1 && points >= at[i + 1]) i++;
  return i;
};
/** Elo with K = 32. `won` is 1, 0.5 or 0. */
export const elo = (mine: number, theirs: number, won: number) => Math.round(32 * (won - 1 / (1 + 10 ** ((theirs - mine) / 400))));
/** Points in the weekly Global Physics Championship. */
export const CUP = { win: 3, draw: 1, loss: 0 } as const;
