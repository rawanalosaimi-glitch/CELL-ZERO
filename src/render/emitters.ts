/**
 * The four accelerator modules, built from simple shapes. Each has its own silhouette and grows with its level.
 * They are fictional ship parts, loosely inspired by accelerator hardware: waveguides, bending magnets and rings.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C, V } from './models';

export const EMITTER_TINT = ['#55e6ff', '#ffc933', '#4d9bff', '#b47bff'];
export interface Emitter {
  group: THREE.Group;
  /** Parts that turn: speed in radians a second. */
  spin: [THREE.Object3D, number][];
  glow: THREE.MeshBasicMaterial;
}
const steel = new THREE.MeshStandardMaterial({ color: '#c9d3de', roughness: 0.28, metalness: 0.9 }),
  dark = new THREE.MeshStandardMaterial({ color: '#1d2632', roughness: 0.42, metalness: 0.85 }),
  copper = new THREE.MeshStandardMaterial({ color: '#d98a4e', roughness: 0.3, metalness: 0.95 }),
  red = new THREE.MeshStandardMaterial({ color: '#c8243c', roughness: 0.35, metalness: 0.4 });

type P = [number, number, number];
const at = (g: THREE.BufferGeometry, p: P = [0, 0, 0], r: P = [0, 0, 0]) => {
  g.rotateX(r[0]);
  g.rotateY(r[1]);
  g.rotateZ(r[2]);
  g.translate(...p);
  const q = g.index ? g.toNonIndexed() : g;
  q.deleteAttribute('uv');
  return q;
};
/** A tube along z, from z0 (front, negative) to z1. */
const barrel = (r0: number, r1: number, z0: number, z1: number, n = 28) =>
  at(new THREE.CylinderGeometry(r1, r0, z1 - z0, n), [0, 0, (z0 + z1) / 2], [Math.PI / 2, 0, 0]);
const ring = (R: number, r: number, z: number, n = 40) => at(new THREE.TorusGeometry(R, r, 10, n), [0, 0, z]);
const box = (w: number, h: number, d: number, p: P, r: P = [0, 0, 0]) => at(new THREE.BoxGeometry(w, h, d), p, r);
const around = (n: number, f: (a: number) => THREE.BufferGeometry[]) =>
  Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2)).flat();

/** Points along -z. About 3 units long. `level` 1 to 5 adds collimators, coils, cooling and rings. */
export function buildEmitter(weapon: number, level: number): Emitter {
  const group = new THREE.Group(),
    glow = new THREE.MeshBasicMaterial({ color: C(EMITTER_TINT[weapon], 2.4) }),
    spin: Emitter['spin'] = [],
    n = Math.max(1, Math.min(5, level));
  const put = (m: THREE.Material, parts: THREE.BufferGeometry[], to: THREE.Object3D = group) => {
    if (!parts.length) return;
    to.add(new THREE.Mesh(mergeGeometries(parts), m));
  };
  const turning = (speed: number) => {
    const g = new THREE.Group();
    group.add(g);
    spin.push([g, speed]);
    return g;
  };
  if (weapon === 0) {
    // HELIOS: a straight waveguide that ends in a square collimator
    put(
      steel,
      Array.from({ length: 5 + n }, (_, i) => ring(0.34, 0.055, -0.7 + i * (1.7 / (4 + n)))),
    );
    put(dark, [barrel(0.27, 0.27, -0.9, 1.15), barrel(0.46, 0.4, 1.05, 1.5), box(0.95, 0.95, 0.24, [0, 0, -1.02])]);
    put(glow, [barrel(0.13, 0.13, -1.62, 1.2), box(0.5, 0.5, 0.06, [0, 0, -1.16]), ring(0.42, 0.03, 1.28)]);
    const leaves = around(4, a => [box(0.34 + n * 0.03, 0.14, 0.5 + n * 0.05, [Math.cos(a) * 0.42, Math.sin(a) * 0.42, -1.35], [0, 0, a])]);
    put(steel, leaves);
    if (n > 1)
      put(
        red,
        around(4, a => [box(0.1, 0.34, 1.5, [Math.cos(a + 0.785) * 0.5, Math.sin(a + 0.785) * 0.5, 0.2], [0, 0, a + 0.785])]),
      );
    if (n > 2) put(copper, [ring(0.56, 0.07, 0.25), ring(0.56, 0.07, 0.65)]);
    if (n > 3) put(glow, [ring(0.66, 0.025, 0.45), ring(0.66, 0.025, -0.35)]);
    if (n > 4)
      put(
        steel,
        around(8, a => [box(0.06, 0.26, 0.6, [Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0.45], [0, 0, a - 1.57])]),
        turning(0.8),
      );
  } else if (weapon === 1) {
    // ARC: a short, wide applicator with a crown of prongs
    const prongs = 4 + n;
    put(dark, [barrel(0.78, 0.36, -0.75, 0.35, 36), barrel(0.42, 0.42, 0.3, 1.1)]);
    put(steel, [ring(0.79, 0.07, -0.75), ring(0.44, 0.06, 0.95), ring(0.44, 0.06, 0.6)]);
    put(
      copper,
      Array.from({ length: 3 + n }, (_, i) => ring(0.74 - i * 0.075, 0.045, -0.55 + i * 0.13)),
    );
    const crown = turning(0.5);
    put(
      steel,
      around(prongs, a => {
        const c = Math.cos(a),
          s = Math.sin(a);
        return [
          at(
            new THREE.TubeGeometry(
              new THREE.CatmullRomCurve3([
                V(c * 0.8, s * 0.8, -0.7),
                V(c * 0.98, s * 0.98, -1.15),
                V(c * 0.8, s * 0.8, -1.55),
                V(c * 0.52, s * 0.52, -1.8),
              ]),
              14,
              0.055,
              8,
            ),
          ),
        ];
      }),
      crown,
    );
    put(
      glow,
      around(prongs, a => [at(new THREE.SphereGeometry(0.09, 12, 8), [Math.cos(a) * 0.5, Math.sin(a) * 0.5, -1.84])]),
      crown,
    );
    put(glow, [at(new THREE.SphereGeometry(0.26, 20, 14), [0, 0, -0.85])]);
    if (n > 2) put(red, [barrel(0.6, 0.52, 1.0, 1.35)]);
    if (n > 3) put(glow, [ring(1.02, 0.028, -1.12)]);
    if (n > 4) put(copper, [ring(1.16, 0.08, -0.4), ring(1.0, 0.08, -0.1)]);
  } else if (weapon === 2) {
    // BRAGG: one synchrotron ring standing around a slim nozzle
    const R = 0.98,
      mags = 6 + n * 2;
    put(dark, [ring(R, 0.1, 0.35, 64), barrel(0.17, 0.3, -1.7, 1.2)]);
    put(glow, [ring(R, 0.05, 0.24, 64), barrel(0.08, 0.08, -1.95, -1.6), ring(0.3, 0.025, -0.8)]);
    put(
      steel,
      around(mags, a => [box(0.2, 0.32, 0.42, [Math.cos(a) * R, Math.sin(a) * R, 0.35], [0, 0, a])]),
      turning(0.35),
    );
    put(
      steel,
      around(3, a => [box(0.86, 0.07, 0.16, [Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.35], [0, 0, a])]),
    );
    if (n > 1) put(red, [barrel(0.36, 0.36, 0.7, 1.3)]);
    if (n > 2)
      put(
        copper,
        Array.from({ length: 5 }, (_, i) => ring(0.27, 0.045, -0.4 - i * 0.2)),
      );
    if (n > 3) put(dark, [ring(0.72, 0.06, -0.35, 48)]);
    if (n > 3) put(glow, [ring(0.72, 0.028, -0.43, 48)]);
    if (n > 4)
      put(
        steel,
        around(12, a => [box(0.05, 0.3, 0.34, [Math.cos(a) * 1.24, Math.sin(a) * 1.24, 0.35], [0, 0, a - 1.57])]),
        turning(-0.7),
      );
  } else {
    // HADRON: two crossed rings and a heavy cooled barrel
    const one = turning(0.9),
      two = turning(-0.6);
    put(dark, [barrel(0.42, 0.5, -1.35, 1.2, 8), barrel(0.62, 0.62, 0.7, 1.4, 8)]);
    put(steel, [ring(0.95, 0.12, 0, 56)], one);
    put(
      copper,
      around(4 + n, a => [box(0.3, 0.3, 0.34, [Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0])]),
      one,
    );
    put(steel, [ring(1.22, 0.08, 0, 64)], two);
    put(
      red,
      around(3 + n, a => [box(0.22, 0.24, 0.3, [Math.cos(a) * 1.22, Math.sin(a) * 1.22, 0])]),
      two,
    );
    one.rotation.y = 0.5;
    two.rotation.y = -0.5;
    put(glow, [at(new THREE.IcosahedronGeometry(0.3, 2), [0, 0, -1.55]), ring(0.47, 0.035, -1.1), ring(0.54, 0.035, 0.35)]);
    put(
      steel,
      around(4, a => [box(0.12, 0.5, 0.8, [Math.cos(a + 0.785) * 0.52, Math.sin(a + 0.785) * 0.52, -1.35], [0, 0, a - 0.785])]),
    );
    if (n > 1)
      put(
        steel,
        Array.from({ length: 3 + n }, (_, i) => ring(0.68, 0.05, 0.78 + i * 0.1)),
      );
    if (n > 3) put(glow, [ring(0.95, 0.03, 0.14, 56), ring(0.95, 0.03, -0.14, 56)], one);
    if (n > 4) put(glow, [ring(1.38, 0.03, 0, 64)], two);
  }
  return { group, spin, glow };
}
/** Frees the shapes of a module that is being replaced. Shared metals stay. */
export function dropEmitter(e: Emitter) {
  e.group.removeFromParent();
  e.group.traverse(o => o instanceof THREE.Mesh && o.geometry.dispose());
  e.glow.dispose();
}
