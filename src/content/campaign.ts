/** The eight-level campaign. Only entries with a `level` exist; the rest are plans and can never be started. */
import type { Level } from './level';
import { TWIN } from './arena';
import { PANCREAS } from './twins';
import { BONE } from './bone';
import { LIVER } from './liver';
import { BRAIN } from './brain';
import { LUNG } from './lung';
import { RANGE, SCHOOL } from './school';
import { SKIN } from './skin';

export interface Stage {
  organ: string;
  title: string;
  story: string;
  goal: string;
  boss: string;
  bossLine: string;
  news: readonly [string, string][];
  level: Level | null;
  /** Weapon and Radiation Power Score this mission asks for. A fictional equipment rating, not a dose. */
  needs: readonly [weapon: number, rps: number];
}
export const CAMPAIGN: readonly Stage[] = [
  {
    organ: 'Skin',
    title: 'First Contact',
    story: 'A shell is growing under the skin, and it is sending out seeds.',
    goal: 'Stop the green seeds. If eight escape, the mission is lost.',
    boss: 'KRUST',
    bossLine: 'The first shell',
    news: [
      ['Green seeds', 'run for the bloodstream. Shoot them before they get away.'],
      ['Shelled ones', 'shrug off body shots. Aim for the center eye.'],
      ['Hairs', 'cross the canyon. Fly around them.'],
    ],
    level: SKIN,
    needs: [0, 1000],
  },
  {
    organ: 'Lung',
    title: 'Breathless',
    story: 'Something has rooted itself in the lung and is stealing its breath.',
    goal: 'Save the clusters of gold cells. Lose four and the mission is lost.',
    boss: 'TIDE',
    bossLine: 'Thief of breath',
    news: [
      ['Gnawers', 'chew on healthy cells. Kill every one in a cluster to save it.'],
      ['Valves', 'open and close. Fly through the gap.'],
      ['Dark ones', 'resist most beams. Charge HADRON.'],
    ],
    level: LUNG,
    needs: [0, 2000],
  },
  {
    organ: 'Brain',
    title: 'Neural War',
    story: 'It has learned to use the nerves. A seizure is building.',
    goal: 'Kill to calm the seizure. If it peaks, the mission is lost.',
    boss: 'STATIC',
    bossLine: 'The thought that is not yours',
    news: [
      ['Linked ones', 'wake each other. Drop the whole group together.'],
      ['Lightning', 'blinks or turns. A shock feeds the seizure.'],
      ['Pale ones', 'jump to a new place after every shot.'],
    ],
    level: BRAIN,
    needs: [2, 5000],
  },
  {
    organ: 'Liver',
    title: 'Deep Core',
    story: 'Slow golden rivers, and something heavy at the bottom.',
    goal: 'Break the clots before you pass them. If seven stay behind, the river stops.',
    boss: 'ANCHOR',
    bossLine: 'The weight in the deep',
    news: [
      ['Clots', 'block the river. Shoot each one before you fly past.'],
      ['Dark cores', 'are everywhere. HADRON loses the least of its effect.'],
      ['ANCHOR', 'crushes whatever is right below it. Keep to the side.'],
    ],
    level: LIVER,
    needs: [3, 4000],
  },
  {
    organ: 'Bone',
    title: 'Bone Fortress',
    story: 'Pale halls with walls that grow back.',
    goal: 'Save the clusters of marrow cells. Lose four and the mission is lost.',
    boss: 'RAMPART',
    bossLine: 'It builds as fast as you break',
    news: [
      ['Walls', 'grow back within seconds. Fly through the gap, or break every block at once.'],
      ['Dense bone', 'weakens photons and stops electrons sooner. Watch Dose Vision.'],
      ['Shelled ones', 'come in groups. Aim for the center eye.'],
    ],
    level: BONE,
    needs: [3, 5500],
  },
  {
    organ: 'Heart',
    title: 'Heartbeat',
    story: 'Everything here moves on the beat.',
    goal: '',
    boss: '',
    bossLine: '',
    news: [],
    level: null,
    needs: [2, 7500],
  },
  {
    organ: 'Lymphatic system',
    title: 'The Invasion',
    story: "The body's roads, all of them under attack.",
    goal: '',
    boss: '',
    bossLine: '',
    news: [],
    level: null,
    needs: [1, 4200],
  },
  {
    organ: 'Origin',
    title: 'CELL ZERO',
    story: 'The first cell. It remembers every shot you fired.',
    goal: '',
    boss: '',
    bossLine: '',
    news: [],
    level: null,
    needs: [0, 6000],
  },
];
export const LEVELS: readonly Level[] = CAMPAIGN.flatMap(s => s.level ?? []);

/** Duel arenas are numbered from 100, so no campaign rule can ever mistake one for a level. */
export const ARENA = 100,
  FLIGHT_SCHOOL = 101,
  TEST_RANGE = 102;
const drill = (organ: string, level: Level): Stage => ({
  organ,
  title: organ,
  story: '',
  goal: '',
  boss: '',
  bossLine: '',
  news: [],
  level,
  needs: [0, 0],
});
/** Training flights: always open, and they never touch records. */
export const isDrill = (level: number) => level === FLIGHT_SCHOOL || level === TEST_RANGE;
const ARENAS: readonly Stage[] = [
  {
    organ: 'Twin Chamber',
    title: 'Radiation Duel',
    story: '',
    goal: '',
    boss: 'TIDE',
    bossLine: 'Two copies. One winner',
    news: [],
    level: TWIN,
    needs: [0, 0],
  },
  drill('Flight School', SCHOOL),
  drill('Test Range', RANGE),
  {
    organ: 'Pancreas',
    title: 'The Twin Gate',
    story: 'A narrow organ behind the stomach, with healthy tissue on every side. No single pilot can reach both gates.',
    goal: 'Save the clusters of healthy cells. Losing four ends the mission.',
    boss: 'GEMINI',
    bossLine: 'Two gates. One heart',
    news: [
      ['Crossfire', 'Two pilots on one tumor within a second: both hit 50% harder.'],
      ['Rescue', 'A fallen ship drifts to the middle. Fly close to bring it back.'],
      ['Twin gates', 'open only if both fall within nine seconds of each other.'],
    ],
    level: PANCREAS,
    needs: [0, 2000],
  },
];
export const stageOf = (level: number): Stage => (level < ARENA ? CAMPAIGN[level] : ARENAS[level - ARENA]);
export const levelAt = (level: number): Level => stageOf(level).level!;
