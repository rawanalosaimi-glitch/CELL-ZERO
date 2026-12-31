/** Holograms: organs drawn as clouds of light, shaped by simple formulas. Stylized, not anatomical models. */
import * as THREE from 'three';
import { C } from './models';

type P3 = [number, number, number];
const TAU = Math.PI * 2,
  r = Math.random,
  ball = (): P3 => {
    const u = r() * 2 - 1,
      a = r() * TAU,
      k = Math.sqrt(1 - u * u);
    return [k * Math.cos(a), u, k * Math.sin(a)];
  };
const tubes = (paths: P3[][], wide: number) => (): P3 => {
  const p = paths[Math.floor(r() * paths.length)],
    curve = new THREE.CatmullRomCurve3(p.map(v => new THREE.Vector3(...v))),
    v = curve.getPoint(r()),
    b = ball();
  return [v.x + b[0] * wide, v.y + b[1] * wide, v.z + b[2] * wide];
};
/** One random point on the surface of each organ, inside a box of about 2 units. */
const SHAPE: Record<string, () => P3> = {
  skin: () => {
    // three stacked layers with a follicle
    const layer = Math.floor(r() * 3),
      x = r() * 2.4 - 1.2,
      z = r() * 1.6 - 0.8;
    if (r() < 0.12) return [0.35 + (r() - 0.5) * 0.12, r() * 2 - 0.6, (r() - 0.5) * 0.12];
    return [x, 0.55 - layer * 0.55 + 0.1 * Math.sin(x * 6 + layer * 2) * Math.cos(z * 5), z];
  },
  lung: () => {
    if (r() < 0.16) {
      const t = r();
      return t < 0.5
        ? [(r() - 0.5) * 0.16, 0.5 + t * 1.5, (r() - 0.5) * 0.16]
        : [(r() < 0.5 ? -1 : 1) * (t - 0.5) * 1.1, 0.5 - (t - 0.5) * 0.9, 0];
    }
    const s = r() < 0.5 ? -1 : 1,
      [x, y, z] = ball(),
      taper = 0.62 + 0.3 * (0.5 - y * 0.5);
    return [s * 0.66 + x * 0.52 * taper * (x * s < 0 ? 0.7 : 1), y * 1.05 - 0.1, z * 0.48 * taper];
  },
  brain: () => {
    const [x, y, z] = ball(),
      fold = 1 + 0.07 * Math.sin(x * 14 + Math.sin(y * 11) * 2) * Math.cos(z * 12);
    if (r() < 0.1) return [x * 0.18, -0.95 + y * 0.35, -0.3 + z * 0.18];
    return [x * 0.86 * fold + Math.sign(x) * 0.06, y * 0.74 * fold * (y < 0 ? 0.72 : 1), z * 1.08 * fold];
  },
  liver: () => {
    const [x, y, z] = ball(),
      k = x > 0 ? 1 - x * 0.5 : 1;
    return [x * 1.25, y * 0.68 * k + 0.12 * x, z * 0.5 * k];
  },
  bone: () => {
    if (r() < 0.45) {
      const [x, y, z] = ball(),
        up = r() < 0.5 ? 1 : -1,
        s = r() < 0.5 ? 1 : -1;
      return [s * 0.24 + x * 0.32, up * 1.05 + y * 0.3, z * 0.32];
    }
    const a = r() * TAU,
      y = r() * 1.9 - 0.95,
      q = 0.2 + 0.12 * y * y;
    return [Math.cos(a) * q, y, Math.sin(a) * q];
  },
  heart: () => {
    if (r() < 0.14)
      return tubes(
        [
          [
            [0.05, 0.5, 0],
            [0.1, 1.05, 0],
            [0.5, 1.15, 0],
          ],
          [
            [-0.3, 0.5, 0],
            [-0.32, 1.2, 0],
          ],
        ],
        0.13,
      )();
    const [x, y, z] = ball(),
      k = y < 0 ? 1 + y * 0.62 : 1;
    return [x * 0.82 * k + (y < 0 ? -y * 0.16 : 0), y * 1.02 + (y > 0 ? -0.18 * (1 - Math.abs(x)) : 0), z * 0.62 * k];
  },
  lymph: () => {
    const nodes: P3[] = [
      [0, 1, 0],
      [-0.5, 0.5, 0.1],
      [0.5, 0.5, -0.1],
      [0, 0, 0],
      [-0.6, -0.6, 0],
      [0.6, -0.6, 0.1],
    ];
    if (r() < 0.6) {
      const n = nodes[Math.floor(r() * nodes.length)],
        b = ball();
      return [n[0] + b[0] * 0.17, n[1] + b[1] * 0.24, n[2] + b[2] * 0.17];
    }
    return tubes(
      [
        [nodes[0], nodes[1], nodes[3]],
        [nodes[0], nodes[2], nodes[3]],
        [nodes[3], nodes[4]],
        [nodes[3], nodes[5]],
      ],
      0.035,
    )();
  },
  tumor: () => {
    const [x, y, z] = ball(),
      k = 0.82 + 0.16 * Math.sin(x * 9 + 1) * Math.sin(y * 8 + 2) * Math.sin(z * 9) + 0.06 * Math.sin(x * 19);
    return [x * k, y * k, z * k];
  },
};
/** Where the tumor sits in each organ. */
const SPOT: Record<string, P3> = {
  skin: [-0.35, 0.55, 0.3],
  lung: [0.72, 0.15, 0.28],
  brain: [0.42, 0.22, 0.5],
  liver: [-0.4, 0.1, 0.3],
  bone: [0.1, 0.5, 0.2],
  heart: [0.3, 0.25, 0.4],
  lymph: [0, 0, 0],
};
const cloud = (n: number, at: () => P3, color: string, size: number) => {
  const p = new Float32Array(n * 3),
    s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    p.set(at(), i * 3);
    s[i] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  return new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, c: { value: C(color) }, size: { value: size }, px: { value: 1 } },
      vertexShader:
        'attribute float seed;uniform float t,size,px;varying float a;void main(){vec3 q=position*(1.+.015*sin(t*2.4));vec4 v=modelViewMatrix*vec4(q,1.);float scan=smoothstep(.12,0.,abs(fract(t*.16)*3.2-1.6-position.y));a=.28+.35*fract(seed*7.+t*.25)+scan*.9;gl_PointSize=size*(1.+scan)*px*66./-v.z;gl_Position=projectionMatrix*v;}',
      fragmentShader:
        'uniform vec3 c;varying float a;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(c*a*smoothstep(.5,.1,d),1.);}',
    }),
  );
};
export function hologram(id: string): THREE.Points[] {
  const spot = SPOT[id],
    all = [cloud(2600, SHAPE[id] ?? SHAPE.tumor, id === 'tumor' ? '#ff3b62' : '#ff5a72', 0.75)];
  if (spot)
    all.push(
      cloud(
        320,
        () => {
          const b = SHAPE.tumor();
          return [spot[0] + b[0] * 0.2, spot[1] + b[1] * 0.2, spot[2] + b[2] * 0.2];
        },
        '#ffd36a',
        1,
      ),
    );
  for (const o of all) o.scale.setScalar(1.25);
  return all;
}
