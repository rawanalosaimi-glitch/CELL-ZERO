import { expect, it } from 'vitest';
import { OER, relativeEffect, type BeamType } from '../src/sim/beamModel';
const peak = (b: BeamType, R: number) => {
  let best = 0,
    at = 0;
  for (let d = 0; d <= R * 1.3; d += R / 400) {
    const e = relativeEffect(b, d, R);
    if (e > best) {
      best = e;
      at = d;
    }
  }
  return at / R;
};
it('photons peak near the surface and keep going past the target', () => {
  expect(peak('photon', 20)).toBeLessThan(0.25);
  expect(relativeEffect('photon', 24, 20)).toBeGreaterThan(0.1);
});
it('electrons die out just past their range', () => {
  expect(relativeEffect('electron', 5, 15)).toBeGreaterThan(0.6);
  expect(relativeEffect('electron', 20, 15)).toBeLessThan(0.1);
});
it.each(['proton', 'carbon'] as const)('%s peaks at the end of its range with a low entrance', b => {
  expect(peak(b, 20)).toBeGreaterThan(0.9);
  expect(relativeEffect(b, 2, 20)).toBeLessThan(0.5 * relativeEffect(b, 20 * peak(b, 20), 20));
});
it('protons stop, carbon leaves a small tail', () => {
  expect(relativeEffect('proton', 25, 20)).toBeLessThan(0.02);
  expect(relativeEffect('carbon', 23, 20)).toBeGreaterThan(relativeEffect('proton', 23, 20));
});
it('carbon is least affected by low oxygen', () => {
  expect(OER.carbon).toBeLessThan(OER.proton);
});
