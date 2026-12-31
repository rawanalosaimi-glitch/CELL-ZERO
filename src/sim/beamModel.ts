/**
 * SIMPLIFIED COMPUTATIONAL MODEL of how beams deposit energy with depth.
 * This file holds NO balance numbers. Gameplay modifiers live in weapons.ts.
 *
 * What is established physics (qualitatively):
 *   photon   - dose builds up below the surface, then falls roughly exponentially
 *   electron - high dose near the surface, then a rapid fall to a finite range
 *   proton   - low entrance dose, Bragg peak near end of range, ~nothing beyond
 *   carbon   - sharper peak, higher biological effect at the peak, and a
 *              fragmentation tail beyond it
 *
 * What is simplified: smooth 1-D formulas, no scatter, neutrons, range straggling,
 * energy spectra or spread-out peaks. Peaks are widened so they can be hit by hand.
 * All constants are UNVALIDATED. Curve shapes were sanity-checked with a nominal
 * mapping of 1 depth unit ~ 0.5 cm of water; the game never displays centimetres.
 */
import { clamp, dexp } from './math';

export type BeamType = 'photon' | 'electron' | 'proton' | 'carbon';

const gauss = (x: number, w: number) => dexp(-(x / w) * (x / w));

/** Relative physical dose, 1 = maximum. `d` = density-weighted depth, `R` = selected range. */
export function physicalDose(beam: BeamType, d: number, R: number): number {
  if (d < 0) return 0;
  switch (beam) {
    case 'photon':
      return d < 3 ? 0.4 + 0.2 * d : dexp(-0.022 * (d - 3));
    case 'electron': {
      const shoulder = R * 0.65;
      return d <= shoulder ? 0.92 : clamp((0.92 * (R - d)) / (R - shoulder));
    }
    case 'proton':
      return d > R + 2 ? 0 : 0.28 + 0.72 * gauss(d - R, 1.7);
    case 'carbon':
      return d > R + 1.6 ? (d < R + 10 ? 0.15 : 0) : 0.3 + 0.7 * gauss(d - R, 1.35);
  }
}

/**
 * Relative biological effectiveness, simplified.
 * Protons: the fixed 1.1 commonly used in treatment planning.
 * Carbon: rises toward the end of range; published values vary widely (about 2-4 in
 * the peak region depending on tissue and endpoint). 2.8 is an illustrative pick.
 */
export function rbe(beam: BeamType, d: number, R: number): number {
  if (beam === 'proton') return 1.1;
  if (beam === 'carbon') return d > R + 1.6 ? 1.5 : 1.2 + 1.6 * gauss(d - R, 3);
  return 1;
}

const PEAK_RBE: Record<BeamType, number> = { photon: 1, electron: 1, proton: 1.1, carbon: 2.8 };

/** Biological effect relative to this beam's own maximum (0..1). */
export const relativeEffect = (beam: BeamType, d: number, R: number) => (physicalDose(beam, d, R) * rbe(beam, d, R)) / PEAK_RBE[beam];

/**
 * Oxygen enhancement ratio used against hypoxic cells. Low oxygen makes cells more
 * resistant; the effect is smaller for carbon. Studies disagree on how much smaller.
 * Protons behave like photons here (they are not a "hypoxia weapon").
 */
export const OER: Record<BeamType, number> = { photon: 2.5, electron: 2.5, proton: 2.5, carbon: 1.7 };

export interface DensityZone {
  x: number;
  y: number;
  z: number;
  r: number;
  density: number;
}

/** Density-weighted depth after travelling `t` along a ray. Background density is 1. */
export function weightedDepth(
  o: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  t: number,
  zones: readonly DensityZone[],
): number {
  let d = t;
  for (const z of zones) {
    const ox = o.x - z.x,
      oy = o.y - z.y,
      oz = o.z - z.z;
    const b = ox * dir.x + oy * dir.y + oz * dir.z;
    const disc = b * b - (ox * ox + oy * oy + oz * oz - z.r * z.r);
    if (disc <= 0) continue;
    const s = Math.sqrt(disc);
    const inside = Math.min(t, -b + s) - Math.max(0, -b - s);
    if (inside > 0) d += (z.density - 1) * inside;
  }
  return d;
}

/** Inverse of weightedDepth: how far along the ray the beam has reached depth `R`. */
export function distanceAtDepth(
  o: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  R: number,
  zones: readonly DensityZone[],
): number {
  let lo = 0,
    hi = 140;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (weightedDepth(o, dir, m, zones) < R) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
