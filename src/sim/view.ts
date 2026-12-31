/** What the player sees, as numbers the rules can use: the curve of the vessel, the camera and where things appear. */
import { dcos, dsin } from './math';
import type { Foe, State } from './types';

export const CAM_BACK = 9.5,
  CAM_UP = 2.7,
  CAM_FOLLOW = 0.8;

/** The vessel curves. Everything is simulated straight and bent the same way here and in the shaders. */
export const BEND = { ax: 150, kx: 0.0091, ay: 95, ky: 0.0067, py: 1.1 };
export function bendAt(s: number, d: number, amp: number): [number, number] {
  if (d <= 0 || amp === 0) return [0, 0];
  const b = BEND,
    x0 = s * b.kx,
    y0 = s * b.ky + b.py;
  return [
    amp * b.ax * (dsin(x0 + d * b.kx) - dsin(x0) - dcos(x0) * b.kx * d),
    amp * b.ay * (dsin(y0 + d * b.ky) - dsin(y0) - dcos(y0) * b.ky * d),
  ];
}

/** With a stick the camera swings around the ship, so the reticle can stay in the middle of the screen. */
export const ORBIT = { x: 4.5, y: 2.4 };
export const camera = (s: State) => {
  const k = s.stick ? 1 : 0;
  return {
    x: s.ship.x * CAM_FOLLOW - k * s.ax * ORBIT.x,
    y: s.ship.y * CAM_FOLLOW + CAM_UP - k * s.ay * ORBIT.y,
    z: s.ship.z - CAM_BACK,
  };
};
/** Screen tangent of a point as the player sees it, bend included. */
export function seen(s: State, x: number, y: number, z: number): [number, number, number] {
  const c = camera(s),
    [bx, by] = bendAt(s.ship.z, z - s.ship.z, s.bend),
    d = Math.max(0.1, z - c.z);
  return [(x + bx - c.x) / d, (y + by - c.y) / d, d];
}
export const targetable = (s: State, f: Foe) =>
  f.hp > 0 &&
  f.mode !== 'down' &&
  f.z > s.ship.z + 3 &&
  f.z < s.ship.z + (s.boss || f.type === 'clot' ? 105 : f.mode === 'flee' ? 82 : 54) &&
  !(f.type === 'core' && s.boss?.phase === 1);
