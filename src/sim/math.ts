/**
 * Deterministic maths for the simulation.
 * Math.sin / Math.exp may differ between browsers (the spec allows approximation),
 * which would break replays. These use only + - * / and Math.sqrt, which are exact.
 */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a: Vec3) => Math.sqrt(dot(a, a));
export const dist = (a: Vec3, b: Vec3) => {
  const x = a.x - b.x,
    y = a.y - b.y,
    z = a.z - b.z;
  return Math.sqrt(x * x + y * y + z * z);
};
export const clamp = (x: number, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x);

export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
const LN2 = 0.6931471805599453;

export function dsin(x: number): number {
  x -= TAU * Math.floor(x / TAU + 0.5);
  const x2 = x * x;
  let term = x,
    sum = x;
  for (let n = 1; n <= 11; n++) {
    term *= -x2 / (2 * n * (2 * n + 1));
    sum += term;
  }
  return sum;
}
export const dcos = (x: number) => dsin(x + PI / 2);

export function dexp(x: number): number {
  if (x < -60) return 0;
  const k = Math.round(x / LN2);
  const r = x - k * LN2;
  let term = 1,
    sum = 1;
  for (let n = 1; n <= 12; n++) {
    term *= r / n;
    sum += term;
  }
  for (let i = 0; i < k; i++) sum *= 2;
  for (let i = 0; i > k; i--) sum *= 0.5;
  return sum;
}

/** Forward vector for a yaw/pitch pair. yaw 0 looks along -z. */
export function forward(yaw: number, pitch: number): Vec3 {
  const c = dcos(pitch);
  return { x: -dsin(yaw) * c, y: dsin(pitch), z: -dcos(yaw) * c };
}
