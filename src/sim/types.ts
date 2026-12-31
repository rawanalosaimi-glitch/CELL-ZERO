import type { Choice, Learner, Mind, Policy } from './mind';
import type { Rng } from './rng';

/** One tick of player intent. ax/ay are the reticle as tangents from the camera, in 1/1000 steps. */
export interface Input {
  ax: number;
  ay: number;
  /** Movement, -1 to 1 in steps of 1/100. */
  mx: number;
  my: number;
  fire: boolean;
  focus: boolean;
  dash: boolean;
  weapon: -1 | 0 | 1 | 2 | 3;
  wheel: number;
  assist: boolean;
  /** Press Dose Vision. */
  vision: boolean;
  /** Flying with a stick: the ship holds its place when the stick rests, and the camera turns with the aim. */
  stick: boolean;
}
export const IDLE: Input = {
  ax: 0,
  ay: 0,
  mx: 0,
  my: 0,
  fire: false,
  focus: false,
  dash: false,
  weapon: -1,
  wheel: 0,
  assist: true,
  vision: false,
  stick: false,
};

export type FoeType =
  | 'mini'
  | 'drifter'
  | 'lunger'
  | 'spitter'
  | 'splitter'
  | 'dark'
  | 'gnawer'
  | 'crust'
  | 'seed'
  | 'blinker'
  | 'twin'
  | 'echo'
  | 'clot'
  | 'node'
  | 'core';
interface Pos {
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
}
/** `ax, ay, az`: where it wants to be. az is distance ahead of the ship, or an absolute place when `fixed`. */
export interface Foe extends Pos {
  id: number;
  type: FoeType;
  hp: number;
  max: number;
  r: number;
  t: number;
  ax: number;
  ay: number;
  az: number;
  fixed: boolean;
  mode: 'fly' | 'warn' | 'lunge' | 'snake' | 'flee' | 'down';
  cd: number;
  flash: number;
  cluster: number;
  shield: boolean;
  seed: number;
  link: number;
  counted: boolean;
  /** Squad: who hit it last, and in which tick. */
  by: number;
  at: number;
}
export interface Cell {
  id: number;
  x: number;
  y: number;
  z: number;
  r: number;
  hp: number;
  cluster: number;
  flash: number;
  hurt: boolean;
}
export interface Orb extends Pos {
  id: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  dead: boolean;
}
export interface Pickup extends Pos {
  id: number;
  kind: 'energy' | 'repair';
  dead: boolean;
}
/** A closing valve: a wall with one moving hole. */
export interface Valve {
  id: number;
  z: number;
  r: number;
  phase: number;
  hx: number;
  hy: number;
  hr: number;
  done: boolean;
}
/** Something lying across the vessel. Bolts blink (period) or turn (spin). */
export interface Bar {
  id: number;
  kind: 'hair' | 'bolt';
  z: number;
  ang: number;
  off: number;
  half: number;
  spin: number;
  period: number;
  on: boolean;
  done: boolean;
}
/** Boss arm sweeping a lane. t < 0 is the warning. */
export interface Band {
  id: number;
  axis: 'x' | 'y' | 'spoke';
  pos: number;
  half: number;
  t: number;
  hit: boolean;
  spin: number;
  len: number;
}
export interface Cluster {
  id: number;
  z: number;
  x: number;
  y: number;
  done: boolean;
}
export interface Boss {
  kind: 'krust' | 'tide' | 'static' | 'gemini' | 'anchor' | 'rampart';
  phase: 1 | 2 | 3;
  t: number;
  hp: number;
  max: number;
  z: number;
  breath: number;
  open: number;
  dying: number;
  nextBand: number;
  nextOrbs: number;
  nextEnergy: number;
  /** Seconds until GEMINI's gates or RAMPART's next plate grow back. */
  gate: number;
  squeeze: number;
}

/** `by` is the pilot who caused it, in a squad. */
export type SimEvent = Happened & { by?: number };
type Happened =
  | {
      t: 'shot';
      weapon: number;
      ax: number;
      ay: number;
      az: number;
      bx: number;
      by: number;
      bz: number;
      hit: boolean;
      arcs?: [number, number, number][];
    }
  | { t: 'hit'; x: number; y: number; z: number; dmg: number; crit: boolean; shielded: boolean; weapon: number }
  | { t: 'kill'; type: FoeType; x: number; y: number; z: number; r: number; score: number; crit: boolean }
  | { t: 'cellHurt' | 'cellLost'; x: number; y: number; z: number }
  | { t: 'pickup'; kind: 'energy' | 'repair'; x: number; y: number; z: number }
  | { t: 'rescue'; x: number; y: number; z: number; score: number }
  | { t: 'shipHit'; dmg: number; x: number; y: number }
  | { t: 'chainUp'; mult: number }
  | { t: 'chainBreak'; mult: number }
  | {
      t:
        | 'surge'
        | 'surgeEnd'
        | 'dash'
        | 'charge'
        | 'orb'
        | 'bandWarn'
        | 'bandHit'
        | 'inhale'
        | 'exhale'
        | 'bossIn'
        | 'bossDying'
        | 'gate'
        | 'zap'
        | 'relink'
        | 'linkDown';
    }
  | { t: 'down' | 'revive'; who: number }
  | { t: 'crossfire'; x: number; y: number; z: number }
  | { t: 'blink'; x: number; y: number; z: number }
  | { t: 'escape'; n: number }
  | { t: 'blocked'; n: number }
  | { t: 'missed'; n: number }
  | { t: 'dose'; left: number }
  | { t: 'vision'; on: boolean }
  | { t: 'phase'; n: number }
  | { t: 'unlock'; weapon: number }
  | { t: 'section'; n: number }
  | { t: 'hint'; text: string }
  | { t: 'adapt'; choice: Choice }
  | { t: 'end'; won: boolean };

/** Changes to a run. The campaign ship is improved by upgrades; ranked runs always use STANDARD. */
export interface Mods {
  hull: number;
  dose: number;
  magnet: number;
  focus: number;
  burst: number;
  haste: number;
  mirror: boolean;
  /** Equipment level of each weapon, 1 to 5. */
  arms: readonly number[];
  /** Weapon in hand at the start. */
  first: number;
  /** Sideways speed. */
  agile: number;
  /** Length of Dose Vision. */
  scan: number;
  /** Size of the critical zone in the center of a target. */
  sharp: number;
  /** Hull repaired by saving a cluster, and how fast a fallen teammate is brought back. */
  mend: number;
  /** Health of tumors. Raised with the number of pilots in a squad. */
  tough: number;
  /** The Adaptive Tumor AI, with what it knows so far. Only the solo campaign has one. */
  mind: { learner: Learner; strength: number; policy?: Policy } | null;
}
export const STANDARD: Mods = {
  hull: 100,
  dose: 1,
  magnet: 7,
  focus: 1,
  burst: 60,
  haste: 1,
  mirror: false,
  arms: [1, 1, 1, 1],
  first: 0,
  agile: 1,
  scan: 1,
  sharp: 0.42,
  mend: 12,
  tough: 1,
  mind: null,
};
export type Why = '' | 'hull' | 'tissue' | 'dose' | 'goal' | 'time';

export interface Stats {
  hitShots: number;
  foesTotal: number;
  foesKilled: number;
  /** Health of all counted foes destroyed. */
  mass: number;
  clustersTotal: number;
  shots: number;
  kills: number;
  crits: number;
  bestMult: number;
  bestChain: number;
  cellsLost: number;
  cellsTotal: number;
  rescued: number;
  hits: number;
  surges: number;
  visions: number;
  retries: number;
}
export interface Ship extends Pos {
  vx: number;
  vy: number;
  hull: number;
  inv: number;
  dash: number;
  dashCd: number;
  dx: number;
  dy: number;
  /** Squad: 0 while flying. Once shot down, how far the rescue has come, 0 to 1 (never exactly 0). */
  down: number;
}
/** What belongs to one pilot and not to the world. In a squad the rules take these in hand one pilot after another. */
export interface Hands {
  mods: Mods;
  ship: Ship;
  ax: number;
  ay: number;
  weapon: number;
  cd: number;
  charge: number;
  focus: number;
  focusing: boolean;
  stick: boolean;
  /** Ticks of Dose Vision left, and ticks until it is ready again. */
  vision: number;
  visionCd: number;
  depth: number;
  lock: number;
  lockCrit: boolean;
}
export interface Mate extends Hands {
  shots: number;
  hitShots: number;
  kills: number;
  damage: number;
  cellsLost: number;
  hits: number;
  rescues: number;
  crossfires: number;
}
export interface State extends Hands {
  /** Every pilot of a squad mission. Null when flying alone. */
  crew: Mate[] | null;
  /** Whose hands these are now. */
  hand: number;
  /** Health of tumors here. Raised with the number of pilots. */
  tough: number;
  level: number;
  mind: Mind | null;
  dose: number;
  doseMax: number;
  goal: number;
  bars: Bar[];
  why: Why;
  /** What was true at the last checkpoint. */
  mark: { score: number; tissue: number; goal: number; stats: Stats } | null;
  tick: number;
  time: number;
  rng: Rng;
  nextId: number;
  section: number;
  cursor: number;
  speed: number;
  bend: number;
  unlocked: number;
  energy: number;
  surge: number;
  chain: number;
  chainT: number;
  mult: number;
  score: number;
  tissue: number;
  foes: Foe[];
  cells: Cell[];
  orbs: Orb[];
  pickups: Pickup[];
  valves: Valve[];
  bands: Band[];
  clusters: Cluster[];
  boss: Boss | null;
  stats: Stats;
  events: SimEvent[];
  outcome: 'playing' | 'won' | 'lost';
}
