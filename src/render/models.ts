/** Original procedural geometry: ship, creatures, boss. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flesh, type FleshOptions } from './flesh';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const C = (h: string, k = 1) => new THREE.Color(h).multiplyScalar(k);
export const ico = (r: number, d: number) => new THREE.IcosahedronGeometry(r, d);
let R = 7;
export const rnd = (a = 1, b?: number) => {
  R = (Math.imul(R, 48271) >>> 0) % 2147483647;
  const x = R / 2147483647;
  return b === undefined ? x * a : a + x * (b - a);
};
const attr = (g: THREE.BufferGeometry, name: string, size: number, fn: (i: number) => number[] | number) => {
  const n = g.attributes.position.count,
    a = new Float32Array(n * size);
  for (let i = 0; i < n; i++) {
    const v = fn(i);
    if (typeof v === 'number') a[i] = v;
    else a.set(v, i * size);
  }
  g.setAttribute(name, new THREE.BufferAttribute(a, size));
  return g;
};

export const rbc = () => {
  const p: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI,
      r = Math.sin(a);
    p.push(new THREE.Vector2(Math.max(0.0001, r), -Math.cos(a) * (0.16 + 0.26 * r * r)));
  }
  return new THREE.LatheGeometry(p, 20);
};
export const tube = (pts: THREE.Vector3[], r0: number, r1: number, seg = 60, rad = 12, bulge = 0) => {
  const c = new THREE.CatmullRomCurve3(pts),
    g = new THREE.TubeGeometry(c, seg, 1, rad),
    P = g.attributes.position,
    v = V(),
    o = V();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    c.getPointAt(t, o);
    const r = r0 + (r1 - r0) * t + bulge * Math.sin(t * Math.PI);
    for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j;
      v.fromBufferAttribute(P, k).sub(o).multiplyScalar(r).add(o);
      P.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return g;
};
const flat = (g: THREE.BufferGeometry) => {
  const h = g.index ? g.toNonIndexed() : g;
  h.deleteAttribute('uv');
  return h;
};

export const TUMOR: FleshOptions = {
  colA: '#6a2a7c',
  colB: '#12041c',
  colV: '#ff4fa8',
  colR: '#b04cff',
  colG: '#ff2f8e',
  dA: 0.34,
  dF: 1.5,
  bA: 0.18,
  bF: 3,
  cA: 0.5,
  cF: 2.4,
  vA: 0.3,
  vF: 0.8,
  gl: 0.9,
  wet: 1.1,
  rim: 0.5,
  rimP: 2.4,
  pulse: 0.1,
  sway: 0.5,
};
/** Unit tumor creature: lumpy body with arms trailing away from the player (-z is away). */
export function foeBody(detail: number) {
  const parts = [attr(flat(ico(1, detail)), 'aArm', 1, () => 0)];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283,
      b = V(Math.cos(a), Math.sin(a), 0),
      l = 1.5 + ((i * 37) % 10) / 9,
      k = 1.15 + ((i * 53) % 10) / 24;
    const t = tube(
      [
        b.clone().multiplyScalar(0.55),
        b
          .clone()
          .multiplyScalar(1.35)
          .add(V(0, 0, -0.35)),
        b
          .clone()
          .multiplyScalar(1.45 * k)
          .add(V(0, 0, -l * 0.6)),
        b
          .clone()
          .multiplyScalar(1.05 * k)
          .add(V(0.2, 0.1, -l)),
      ],
      0.27,
      0.03,
      12,
      6,
    );
    attr(t, 'aArm', 1, j => Math.floor(j / 7) / 12);
    parts.push(flat(t));
  }
  return mergeGeometries(parts);
}
export function foeEyes() {
  const parts: THREE.BufferGeometry[] = [],
    ball = (x: number, y: number, z: number, r: number, c: THREE.Color, s = [1, 1, 0.55]) => {
      const g = flat(new THREE.SphereGeometry(r, 14, 10));
      g.scale(s[0], s[1], s[2]);
      g.translate(x, y, z);
      parts.push(attr(g, 'aCol', 3, () => [c.r, c.g, c.b]));
    };
  for (const [x, y, r] of [
    [0, 0.05, 0.4],
    [-0.52, 0.34, 0.17],
    [0.5, -0.32, 0.15],
  ]) {
    const z = 1.12 - r * 0.45;
    ball(x, y, z, r, C('#ffd23a', 1.5));
    ball(x, y, z + r * 0.42, r * 0.4, C('#2a0212'), [0.5, 1.4, 0.5]);
  }
  return mergeGeometries(parts);
}
export const pearl = () => {
  const parts = [-0.24, 0.24].map(d => {
    const g = flat(new THREE.SphereGeometry(0.36, 14, 10));
    g.translate(d, d * 0.35, 0);
    return attr(g, 'aCol', 3, i => {
      const n = g.attributes.normal,
        k = 0.5 + 0.5 * n.getY(i);
      return [0.12 + 0.5 * k * k, 0.7 + 0.8 * k, 1.1 + 0.7 * k];
    });
  });
  return mergeGeometries(parts);
};
export const cross = () => {
  const parts = [
    [0.9, 0.3],
    [0.3, 0.9],
  ].map(([a, b]) => {
    const g = flat(new THREE.BoxGeometry(a * 1.5, b * 1.5, 0.45));
    return attr(g, 'aCol', 3, i => {
      const k = 0.6 + 0.5 * g.attributes.normal.getZ(i);
      return [0.5 * k, 1.7 * k, 0.8 * k];
    });
  });
  return mergeGeometries(parts);
};

export const PAINTS = [
  { name: 'Ivory', rank: 0, hull: '#e9eef2', lit: '#5fe9ff' },
  { name: 'Coral', rank: 1, hull: '#ff7d62', lit: '#ffe08a' },
  { name: 'Midnight', rank: 2, hull: '#27345e', lit: '#8cb4ff' },
  { name: 'Gold', rank: 4, hull: '#f0b84a', lit: '#fff2c0' },
];
export interface Ship {
  group: THREE.Group;
  paint(i: number, trail?: string): void;
  /** Hull shape of a ship class: an index into SHIPS. */
  shape(i: number): void;
  /** Where the weapon module hangs. */
  mount: THREE.Group;
  trails: THREE.Mesh[];
  muzzle: THREE.Vector3;
  lit: THREE.MeshBasicMaterial;
  charge: THREE.Mesh;
}
export function buildShip(): Ship {
  const g = new THREE.Group(),
    hull = new THREE.MeshPhysicalMaterial({
      color: '#e9eef2',
      roughness: 0.32,
      metalness: 0.15,
      clearcoat: 1,
      clearcoatRoughness: 0.15,
      side: THREE.DoubleSide,
    }),
    dark = new THREE.MeshStandardMaterial({ color: '#1b2733', roughness: 0.38, metalness: 0.85 }),
    lit = new THREE.MeshBasicMaterial({ color: C('#5fe9ff', 2.6) }),
    trails: THREE.Mesh[] = [],
    wings: THREE.Group[] = [],
    body = new THREE.Group(),
    mount = new THREE.Group(),
    kits: THREE.Group[] = [];
  g.add(body, mount);
  mount.position.set(0, -0.42, -0.9);
  mount.scale.setScalar(0.34);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], to: THREE.Object3D = body) => {
    const x = new THREE.Mesh(geo, m);
    x.position.set(p[0], p[1], p[2]);
    x.rotation.set(r[0], r[1], r[2]);
    x.scale.set(s[0], s[1], s[2]);
    to.add(x);
    return x;
  };
  const prof = new THREE.SplineCurve(
    [
      [0, -2.3],
      [0.14, -2.15],
      [0.3, -1.7],
      [0.47, -1],
      [0.56, -0.2],
      [0.55, 0.5],
      [0.44, 1.1],
      [0.3, 1.5],
      [0, 1.55],
    ].map(([r, z]) => new THREE.Vector2(r, z)),
  )
    .getPoints(40)
    .map(p => new THREE.Vector2(Math.max(p.x, 0), p.y));
  add(new THREE.LatheGeometry(prof, 32), hull, [0, 0, 0], [Math.PI / 2, 0, 0], [1.05, 1, 0.62]);
  add(new THREE.LatheGeometry(prof, 32), dark, [0, -0.1, 0.1], [Math.PI / 2, 0, 0], [0.92, 0.93, 0.6]);
  add(
    new THREE.SphereGeometry(1, 28, 18),
    new THREE.MeshPhysicalMaterial({
      color: '#07202b',
      roughness: 0.06,
      metalness: 0.3,
      clearcoat: 1,
      emissive: '#0a5a70',
      emissiveIntensity: 0.5,
    }),
    [0, 0.2, -0.75],
    [0.1, 0, 0],
    [0.27, 0.22, 0.8],
  );
  add(new THREE.CapsuleGeometry(0.06, 1.1, 4, 10), dark, [0, 0.36, 0.62], [Math.PI / 2 + 0.1, 0, 0]);
  add(new THREE.CapsuleGeometry(0.026, 0.8, 4, 8), lit, [0, 0.425, 0.6], [Math.PI / 2 + 0.1, 0, 0]);
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    body.add(w);
    wings.push(w);
    w.scale.x = s;
    const sh = new THREE.Shape();
    sh.moveTo(0.3, 0.75);
    sh.bezierCurveTo(1, 0.55, 1.75, 0.35, 2.35, -0.75);
    sh.bezierCurveTo(2.42, -0.35, 2.32, 0.35, 1.75, 0.95);
    sh.bezierCurveTo(1.3, 1.35, 0.75, 1.3, 0.3, 1.35);
    const wg = new THREE.ExtrudeGeometry(sh, {
      depth: 0.05,
      bevelEnabled: true,
      bevelSize: 0.06,
      bevelThickness: 0.045,
      bevelSegments: 3,
      curveSegments: 20,
    });
    wg.rotateX(Math.PI / 2);
    const P = wg.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i);
      P.setY(i, P.getY(i) + 0.34 * Math.sin(Math.min(1, x / 2.4) * 2.6) - 0.1 * x);
    }
    wg.computeVertexNormals();
    add(wg, hull, [0, 0.02, -0.1], [0, 0, 0], [1, 1, 1], w);
    add(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([V(0.75, 0.13, 0.5), V(1.25, 0.16, 0.25), V(1.75, 0.05, -0.12), V(2.2, -0.12, -0.62)]),
        24,
        0.024,
        6,
      ),
      lit,
      [0, 0.045, 0],
      [0, 0, 0],
      [1, 1, 1],
      w,
    );
    add(
      tube([V(0.3, -0.06, -1.1), V(0.52, -0.1, -1.8), V(0.42, -0.1, -2.55), V(0.17, -0.08, -2.95)], 0.1, 0.03, 24, 8),
      dark,
      [0, 0, 0],
      [0, 0, 0],
      [1, 1, 1],
      w,
    );
    add(new THREE.CapsuleGeometry(0.2, 0.75, 6, 16), dark, [0.62, 0.02, 1], [Math.PI / 2, 0, 0], [1, 1, 1], w);
    add(new THREE.TorusGeometry(0.19, 0.045, 8, 22), hull, [0.62, 0.02, 1.52], [0, 0, 0], [1, 1, 1], w);
    add(new THREE.SphereGeometry(0.16, 16, 10), lit, [0.62, 0.02, 1.5], [0, 0, 0], [1, 1, 0.5], w);
    const cone = new THREE.ConeGeometry(0.17, 1, 16, 1, true);
    cone.translate(0, 0.5, 0);
    const tr = add(
      cone,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { c: { value: C('#5fe9ff', 1.5) } },
        vertexShader: 'varying float h;void main(){h=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'uniform vec3 c;varying float h;void main(){gl_FragColor=vec4(c*pow(1.-h,1.8),1.);}',
      }),
      [0.62, 0.02, 1.55],
      [Math.PI / 2, 0, 0],
      [1, 2.4, 1],
      w,
    );
    trails.push(tr);
    const fin = new THREE.Shape();
    fin.moveTo(0, 0);
    fin.quadraticCurveTo(0.1, 0.4, 0.42, 0.62);
    fin.quadraticCurveTo(0.5, 0.2, 0.55, 0);
    const fm = add(
      new THREE.ExtrudeGeometry(fin, { depth: 0.03, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.02, bevelSegments: 2 }),
      hull,
      [0.62, 0.16, 0.8],
      [0, -Math.PI / 2, 0],
      [1, 1, 1],
      w,
    );
    fm.rotateX(-0.4);
  }
  // ---------- ship classes: parts added to the same hull ----------
  const kit = () => {
    const k = new THREE.Group();
    k.visible = false;
    body.add(k);
    kits.push(k);
    return k;
  };
  const one: [number, number, number] = [1, 1, 1];
  kit(); // AEGIS has no extras
  const scout = kit(),
    titan = kit(),
    phantom = kit(),
    guardian = kit();
  for (const s of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.11, 1.5, 6, 14), hull, [s * 0.95, -0.12, 0.55], [Math.PI / 2, 0, 0], one, scout);
    add(new THREE.SphereGeometry(0.1, 14, 10), lit, [s * 0.95, -0.12, 1.36], [0, 0, 0], one, scout);
    add(new THREE.ConeGeometry(0.1, 0.7, 14), dark, [s * 0.95, -0.12, -0.6], [-Math.PI / 2, 0, 0], one, scout);
    // heavy plates over the wings and shoulders
    for (let i = 0; i < 3; i++)
      add(
        new THREE.BoxGeometry(0.62 - i * 0.08, 0.12, 0.8 - i * 0.12),
        i % 2 ? dark : hull,
        [s * (0.72 + i * 0.52), 0.24 - i * 0.05, 0.25 + i * 0.08],
        [0, s * 0.12, s * -0.12],
        one,
        titan,
      );
    add(new THREE.CapsuleGeometry(0.26, 0.9, 6, 16), dark, [s * 1.5, -0.1, 0.4], [Math.PI / 2, 0, 0], one, titan);
    add(new THREE.BoxGeometry(0.04, 0.04, 0.9), lit, [s * 1.5, 0.17, 0.4], [0, 0, 0], one, titan);
    // thin blades and a targeting mast
    const blade = new THREE.Shape();
    blade.moveTo(0, 0);
    blade.lineTo(1.35, -1.5);
    blade.lineTo(1.2, -0.5);
    blade.lineTo(0, 0.7);
    const bg = new THREE.ExtrudeGeometry(blade, {
      depth: 0.03,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.02,
      bevelSegments: 1,
    });
    bg.rotateX(Math.PI / 2);
    add(bg, dark, [s * 0.35, 0.02, -0.7], [0, 0, 0], [s, 1, 1], phantom);
    add(new THREE.BoxGeometry(0.03, 0.03, 1.7), lit, [s * 1.0, 0.03, -1.45], [0, s * -0.75, 0], one, phantom);
    add(new THREE.CapsuleGeometry(0.16, 0.6, 6, 14), hull, [s * 0.42, 0.3, 0.7], [Math.PI / 2, 0, 0], one, guardian);
  }
  add(new THREE.SphereGeometry(0.13, 18, 12), lit, [0, 0.48, -0.1], [0, 0, 0], [1, 1, 1.6], phantom);
  add(new THREE.TorusGeometry(1.35, 0.075, 10, 60), hull, [0, 0.1, 0.55], [0.12, 0, 0], one, guardian);
  add(new THREE.TorusGeometry(1.35, 0.03, 8, 60), lit, [0, 0.1, 0.45], [0.12, 0, 0], one, guardian);
  const SHAPES = [
    [1, 1, 1],
    [0.82, 0.95, 1.12],
    [1.06, 1.18, 0.95],
    [0.9, 0.86, 1.1],
    [0.98, 1.05, 1],
  ];
  const charge = add(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshBasicMaterial({ color: C('#6fe9ff', 2.2) }), [0, -0.08, -2.75]);
  return {
    group: g,
    trails,
    muzzle: V(0, -0.08, -2.8),
    lit,
    charge,
    mount,
    shape(i) {
      kits.forEach((k, n) => (k.visible = n === i));
      const [w, h, l] = SHAPES[i] ?? SHAPES[0];
      body.scale.set(w, h, l);
      for (const x of wings) x.scale.y = i === 2 ? 1.3 : 1;
    },
    paint(i, trail = PAINTS[i].lit) {
      hull.color.set(PAINTS[i].hull);
      lit.color.copy(C(PAINTS[i].lit, 2.6));
      for (const t of trails) ((t.material as THREE.ShaderMaterial).uniforms.c.value as THREE.Color).copy(C(trail, 1.5));
    },
  };
}

export interface BossModel {
  group: THREE.Group;
  petals: THREE.Object3D[];
  core: THREE.Mesh;
  iris: THREE.Mesh;
  mats: THREE.ShaderMaterial[];
  feeders: THREE.Mesh[];
  arms: THREE.Mesh[];
  skin: THREE.ShaderMaterial;
}
/** TIDE. Group origin = centre of the flower, facing +z (toward the player). */
export function buildBoss(nodes: readonly (readonly [number, number, number, boolean])[]): BossModel {
  R = 37;
  const g = new THREE.Group(),
    skin: FleshOptions = { ...TUMOR, dF: 0.16, dA: 1.7, cF: 0.34, bF: 0.5, bA: 0.1, vF: 0.13, gl: 0.8, pulse: 0.25 };
  const bodyM = flesh({ ...skin, colA: '#3c1450', colB: '#0a0214', gl: 0.45, rim: 0.3 }),
    petalM = flesh({
      ...skin,
      side: THREE.DoubleSide,
      dA: 0.4,
      dF: 0.35,
      cA: 0.12,
      cF: 0.5,
      bA: 0.08,
      colA: '#e0567e',
      colB: '#3a0a3c',
      colV: '#ffd0c0',
      colR: '#ffa0d8',
      colG: '#ff5aa0',
      vA: 0.45,
      vF: 0.2,
      gl: 0.3,
      rim: 1,
      sss: 0.7,
      wet: 1,
    });
  const body = new THREE.Mesh(ico(8.5, 40), bodyM);
  body.scale.set(1.15, 1, 0.7);
  body.position.z = -6;
  g.add(body);
  const petal = (len: number, wid: number, curl: number) => {
    const q = new THREE.PlaneGeometry(1, 1, 18, 30),
      P = q.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i) * 2,
        v = P.getY(i) + 0.5,
        w = wid * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.86)) ** 0.65 * (1 + 0.09 * Math.sin(v * 24) * Math.abs(u));
      P.setXYZ(
        i,
        u * w,
        v * len,
        curl * Math.sin(v * 2.5) - u * u * wid * 0.45 * (0.5 + v) - v * v * v * 5 + 0.25 * Math.sin(v * 17 + u * 4),
      );
    }
    q.computeVertexNormals();
    return q;
  };
  const petals: THREE.Object3D[] = [];
  for (const [n, l, w, c, off, z] of [
    [9, 12.5, 3.7, 2.4, 0, 1],
    [7, 7.6, 2.6, 3.4, 0.35, 3],
  ])
    for (let i = 0; i < n; i++) {
      const hinge = new THREE.Group(),
        spin = new THREE.Group();
      spin.rotation.z = (i / n) * 6.283 + off;
      hinge.position.set(0, 3.9, z);
      hinge.add(new THREE.Mesh(petal(l * rnd(0.88, 1.12), w, c), petalM));
      spin.add(hinge);
      hinge.userData.inner = n === 7;
      petals.push(hinge);
      g.add(spin);
    }
  const tooth = mergeGeometries(
    Array.from({ length: 26 }, (_, i) => {
      const a = (i / 26) * 6.283,
        q = new THREE.ConeGeometry(0.28, 2 * rnd(0.8, 1.25), 6, 4);
      q.rotateX(0.55);
      q.rotateZ(a + Math.PI / 2);
      q.translate(Math.cos(a) * 4.7, Math.sin(a) * 4.7, 4.2);
      return q;
    }),
  );
  const toothM = flesh({ colA: '#ffd9c8', colB: '#9a4a70', colR: '#ffc0e0', dA: 0.05, dF: 2, bA: 0.05, vA: 0.1, wet: 1.3, sss: 0.5 });
  g.add(new THREE.Mesh(tooth, toothM));
  const coreM = flesh({
      colA: '#ffb04a',
      colB: '#a01840',
      colV: '#ffe9a0',
      colR: '#ffd070',
      colG: '#ff7a30',
      dA: 0.35,
      dF: 0.7,
      bA: 0.2,
      bF: 1.6,
      cA: 0.5,
      cF: 1,
      gl: 1.7,
      core: 1.3,
      vA: 0.6,
      vF: 0.6,
      rim: 1,
      pulse: 0.12,
    }),
    core = new THREE.Mesh(ico(3.5, 28), coreM);
  core.position.z = 3.2;
  g.add(core);
  const iris = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: '#1c0010' }));
  iris.scale.set(0.6, 2.2, 0.5);
  iris.position.z = 6.7;
  g.add(iris);
  const feedM = flesh({
    colA: '#b02456',
    colB: '#300420',
    colV: '#ff7ab0',
    colR: '#ff80b8',
    colG: '#ff3f8e',
    dA: 0.5,
    dF: 0.3,
    bA: 0.08,
    vA: 0.6,
    vF: 0.3,
    gl: 0.9,
    rim: 0.5,
    pulse: 0.3,
  });
  const feeders = nodes.map(([x, y, dz]) => {
    const N = V(x, y - 1, -dz + 2),
      E = V(x * 4.6, y * 4.2, 16);
    const m = new THREE.Mesh(
      tube(
        [
          V(x * 0.14, y * 0.14, -3),
          N.clone()
            .multiplyScalar(0.55)
            .add(V(0, 1, 3)),
          N,
          E,
        ],
        1.6,
        3.2,
        40,
        10,
      ),
      feedM,
    );
    g.add(m);
    return m;
  });
  const armM = flesh({ ...skin, dA: 0.3, dF: 0.5, cA: 0, gl: 1 });
  const arms = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * 6.283 + 0.3,
      l = rnd(8, 13),
      geo = tube([V(5, 0, -1), V(11, 0, -1), V(l + 6, rnd(-3, 3), 9), V(l + 3, rnd(-4, 4), 19), V(l, rnd(-3, 3), 24)], 1.2, 0.08, 40, 8);
    const m = new THREE.Mesh(geo, armM);
    m.rotation.z = a;
    g.add(m);
    return m;
  });
  return { group: g, petals, core, iris, mats: [bodyM, petalM, coreM, feedM, armM, toothM], feeders, arms, skin: petalM };
}
export function envMap(r: THREE.WebGLRenderer, sky: string, floor: string, key: string) {
  const s = new THREE.Scene(),
    b = (c: string, k: number, p: [number, number, number], q: number) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(q, 16, 12),
        new THREE.MeshBasicMaterial({ color: C(c, k), side: THREE.DoubleSide }),
      );
      m.position.set(...p);
      s.add(m);
    };
  b(floor, 0.5, [0, 0, 0], 50);
  b(sky, 2.2, [0, 34, -10], 20);
  b(key, 5, [22, 12, 24], 7);
  b(sky, 2.5, [-28, 4, 12], 8);
  b(floor, 1.5, [0, -36, 0], 22);
  const p = new THREE.PMREMGenerator(r),
    t = p.fromScene(s, 0.03).texture;
  p.dispose();
  return t;
}
