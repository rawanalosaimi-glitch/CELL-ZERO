/**
 * What one shot does. `trace` only reads the state, so the same calculation serves two purposes:
 * a real shot applies its result, and Dose Vision draws it. The preview can never disagree with the shot.
 */
import { relativeEffect } from './beamModel';
import { foeDamage, levelOf, square } from './core';
import { bendAt, CAM_BACK, camera, seen, targetable } from './view';
import type { Cell, Foe, Orb, State } from './types';
import { CELL_HP, DEPTH_SCALE, gear, HEALTHY_FACTOR, WEAPONS } from './weapons';

/** Distance the peak moves per step of depth. */
const SLIDE = 1.5;

type Vec = [number, number, number];
/** `effect` is 0..1 of the beam's own maximum, `raw` goes to hurtFoe, `loss` is the health it will take away. */
export interface TumorHit {
  foe: Foe;
  effect: number;
  raw: number;
  crit: boolean;
  loss: number;
  at: number;
}
export interface CellHit {
  cell: Cell;
  effect: number;
  loss: number;
  at: number;
}
export interface Shot {
  weapon: number;
  from: Vec;
  dir: Vec;
  /** Where the visible beam ends, and how far away the target is. */
  end: number;
  target: number;
  /** Range chosen for the beam, in model depth. */
  reach: number;
  /** Model depth per unit of distance here. Denser tissue, more depth. */
  scale: number;
  locked: boolean;
  tumor: TumorHit[];
  healthy: CellHit[];
  orbs: Orb[];
}

export function trace(s: State, weapon = s.weapon): Shot {
  const w = WEAPONS[weapon],
    level = s.mods.arms[weapon],
    power = w.damage * gear('power', level),
    harm = gear('harm', level),
    p = s.ship,
    f = s.foes.find(o => o.id === s.lock),
    c = camera(s);
  let tx: number, ty: number, tz: number;
  if (f) {
    tx = f.x;
    ty = f.y;
    tz = f.z;
  } else {
    const d = w.range * 0.7,
      [bx, by] = bendAt(p.z, d, s.bend);
    tx = c.x + s.ax * (d + CAM_BACK) - bx;
    ty = c.y + s.ay * (d + CAM_BACK) - by;
    tz = p.z + d;
  }
  const ox = p.x,
    oy = p.y - 0.1,
    oz = p.z + 2.6;
  let dx = tx - ox,
    dy = ty - oy,
    dz = tz - oz;
  const L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  dx /= L;
  dy /= L;
  dz /= L;
  const scale = DEPTH_SCALE * (levelOf(s).density ?? 1);
  const pierce = w.beam === 'photon',
    electron = w.beam === 'electron',
    // Expert touch, for beams that stop: slide the peak by hand. At +2 it sits on the exact centre of the target.
    byHand = !pierce && !electron && sliding(s) && s.depth !== 0,
    slide = byHand ? (s.depth - 2) * SLIDE : 0,
    out: Shot = {
      weapon,
      from: [ox, oy, oz],
      dir: [dx, dy, dz],
      end: electron ? 20 : pierce ? w.range : L + slide,
      target: L,
      reach: electron || pierce ? w.range * DEPTH_SCALE : (L + slide) * scale,
      scale,
      locked: !!f,
      tumor: [],
      healthy: [],
      orbs: [],
    };
  const tumor = (foe: Foe, effect: number, raw: number, crit: boolean, at: number) =>
    out.tumor.push({ foe, effect, raw, crit, at, loss: foeDamage(s, foe, raw, weapon, crit) });

  if (electron) {
    // a wide, shallow spray: reaches the nearest things and stops there
    const near = s.foes
      .filter(o => targetable(s, o) && (o.z - p.z) * scale < w.range * DEPTH_SCALE)
      .map(o => {
        const [ax, ay, d] = seen(s, o.x, o.y, o.z);
        return { o, m: Math.sqrt(square(ax - s.ax) + square(ay - s.ay)) - o.r / d, d };
      })
      .filter(k => k.m < 0.3)
      .sort((a, b) => a.d + a.m * 40 - b.d - b.m * 40)
      .slice(0, 5);
    for (const { o } of near) {
      const e = relativeEffect('electron', (o.z - p.z) * scale, w.range * DEPTH_SCALE);
      tumor(o, e, (power * e) / 0.92, o === f && s.lockCrit, o.z - p.z);
    }
    for (const o of s.orbs)
      if (!o.dead && o.z - p.z < w.range && o.z > p.z) {
        const [ax, ay] = seen(s, o.x, o.y, o.z);
        if (square(ax - s.ax) + square(ay - s.ay) < 0.05) out.orbs.push(o);
      }
    for (const k of s.cells)
      if (k.hp > 0 && (k.z - p.z) * scale < w.range * DEPTH_SCALE * 0.8 && k.z > p.z) {
        const [ax, ay] = seen(s, k.x, k.y, k.z);
        if (square(ax - s.ax) + square(ay - s.ay) < 0.02)
          out.healthy.push({ cell: k, effect: 0.4, loss: w.damage * 0.4 * HEALTHY_FACTOR * harm, at: k.z - p.z });
      }
    return out;
  }

  const crit = s.lockCrit || (byHand && s.depth === 2);
  const along = (x: number, y: number, z: number): [number, number] => {
    const rx = x - ox,
      ry = y - oy,
      rz = z - oz,
      t = rx * dx + ry * dy + rz * dz;
    return [t, Math.sqrt(Math.max(0, rx * rx + ry * ry + rz * rz - t * t))];
  };
  for (const o of s.foes) {
    if (o.hp <= 0 || o.mode === 'down' || (o.type === 'core' && s.boss?.phase === 1)) continue;
    const [t, m] = along(o.x, o.y, o.z);
    if (t < 0 || t > w.range) continue;
    let e = 0;
    if (m < o.r + w.width) e = relativeEffect(w.beam, t * scale, out.reach);
    if (o === f) e = pierce ? Math.max(e, 0.5) : byHand ? e : 1;
    else if (!pierce) {
      const b = Math.sqrt(square(o.x - tx) + square(o.y - ty) + square(o.z - tz)) - o.r;
      if (b < w.blast) e = Math.max(e, 0.75 * (1 - b / w.blast) + 0.2);
    }
    if (e > 0) tumor(o, e, power * e, o === f && crit, t);
  }
  for (const k of s.cells) {
    if (k.hp <= 0) continue;
    const [t, m] = along(k.x, k.y, k.z);
    let e = 0;
    if (t > 0 && t < w.range && m < k.r + w.width * 0.6) e = relativeEffect(w.beam, t * scale, out.reach);
    if (e > 0)
      out.healthy.push({
        cell: k,
        effect: e,
        at: t,
        loss: Math.min(w.damage, 90) * e * HEALTHY_FACTOR * harm * (w.beam === 'photon' ? 1 : 0.75),
      });
  }
  for (const o of s.orbs) {
    if (o.dead) continue;
    const [t, m] = along(o.x, o.y, o.z);
    if ((t > 0 && t < out.end && m < 1.5) || (!pierce && square(o.x - tx) + square(o.y - ty) + square(o.z - tz) < square(w.blast)))
      out.orbs.push(o);
  }
  return out;
}
/** Beam depth can be adjusted by hand in Focus and in Dose Vision. */
export const sliding = (s: State) => s.focusing || s.vision > 0;

/** Relative energy deposited at a distance along this shot, 0..1. The damage above uses the same curve. */
export const energyAt = (shot: Shot, distance: number) => relativeEffect(WEAPONS[shot.weapon].beam, distance * shot.scale, shot.reach);

/** If this shot would hurt healthy cells, the first other weapon on board that hits the tumor and spares them, or -1. */
export function kinder(s: State, shot: Shot): number {
  if (!shot.healthy.length) return -1;
  for (const w of [2, 0, 3, 1]) {
    if (w === shot.weapon || w >= s.unlocked) continue;
    const o = trace(s, w),
      harm = (q: Shot) => q.healthy.reduce((n, k) => n + k.loss, 0) / WEAPONS[q.weapon].cooldown;
    if (o.tumor.length && harm(o) < harm(shot) * 0.5) return w;
  }
  return -1;
}

/**
 * Range uncertainty. Real teams often allow about 3.5% of the range plus a millimetre or so for protons. The same rule in
 * model depth, where one unit stands for roughly half a centimetre of water. Photons and electrons get no band here.
 */
export const RANGE_MARGIN = { share: 0.035, fixed: 0.3 } as const;
export function rangeBand(shot: Shot): [number, number] | null {
  if (shot.weapon < 2) return null;
  const m = (shot.reach * RANGE_MARGIN.share + RANGE_MARGIN.fixed) / shot.scale;
  return [shot.end - m, shot.end + m];
}
/** Share of the target's own depth that gets at least half of the beam's full effect. One peak does not cover a large tumor. */
export function coverage(shot: Shot, h: TumorHit): number {
  let n = 0;
  for (let i = 0; i < 21; i++) if (energyAt(shot, h.at + h.foe.r * (i / 10 - 1)) >= 0.5) n++;
  return n / 21;
}
export type Verdict = 'good' | 'check' | 'risk';
export interface Rating {
  verdict: Verdict;
  why: '' | 'lost' | 'harm' | 'miss' | 'weak' | 'dark' | 'edge' | 'graze' | 'part';
  coverage: number;
}
/** Green, yellow or red for a predicted shot. It reads the prediction and nothing else, so it cannot disagree with it. */
export function rate(shot: Shot): Rating {
  const main = shot.tumor.reduce<TumorHit | null>((a, b) => (!a || b.loss > a.loss ? b : a), null),
    covered = main ? coverage(shot, main) : 0,
    harm = shot.healthy.reduce((n, h) => n + h.loss, 0) / CELL_HP,
    band = rangeBand(shot),
    say = (verdict: Verdict, why: Rating['why']): Rating => ({ verdict, why, coverage: covered });
  if (shot.healthy.some(h => h.loss >= h.cell.hp)) return say('risk', 'lost');
  if (harm > 0.12) return say('risk', 'harm');
  if (!main) return say('check', 'miss');
  if (band && shot.healthy.some(h => h.at + h.cell.r > band[0] && h.at - h.cell.r < band[1])) return say('check', 'edge');
  if (harm > 0) return say('check', 'graze');
  if (main.effect < 0.5) return say('check', 'weak');
  if (main.foe.shield && WEAPONS[shot.weapon].coreBreaker === 1) return say('check', 'dark');
  if (covered < 0.5 && main.loss < main.foe.hp) return say('check', 'part');
  return say('good', '');
}
/** Beam energy as a share of the ship's maximum, from the Bragg-Kleeman rule (range grows with energy to the power 1.77). For display only. */
export const energyShare = (reach: number, power: (x: number, y: number) => number) =>
  power(Math.min(1, reach / (95 * DEPTH_SCALE)), 1 / 1.77);
