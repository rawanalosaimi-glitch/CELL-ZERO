/** The boss models. Each one builds itself once and is then posed every frame from the rules' state (read only). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NODES } from '../sim/boss';
import type { Boss, State } from '../sim/types';
import { flesh } from './flesh';
import { buildBoss, C, ico, rnd, TUMOR, tube, V } from './models';

const TAU = Math.PI * 2,
  ease = THREE.MathUtils.lerp;
export interface BossView {
  group: THREE.Group;
  /** t = clock, dt = frame time, die = seconds since the killing blow */
  pose(s: State, t: number, dt: number, die: number): void;
}

const eyeMaterial = () =>
  flesh({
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
  });
/** Glowing eye with a slit that follows the ship. */
function eye(size: number) {
  const g = new THREE.Group(),
    mat = eyeMaterial(),
    ball = new THREE.Mesh(ico(size, 28), mat),
    iris = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: '#1c0010' }));
  iris.position.z = size;
  g.add(ball, iris);
  return {
    g,
    mat,
    look(s: State, open: number, dt: number) {
      iris.position.x = ease(iris.position.x, s.ship.x * 0.06, dt * 4);
      iris.position.y = ease(iris.position.y, s.ship.y * 0.06, dt * 4);
      iris.scale.set((0.35 + 0.5 * open) * (size / 3.5), 2.2 * (size / 3.5), 0.5);
    },
  };
}
const coreFlash = (s: State, die: number, t: number) =>
  die ? 0.35 + 0.35 * Math.sin(t * 40) : (s.foes.find(f => f.type === 'core')?.flash ?? 0) * 0.35;

/** Bony plates around a unit sphere. `keep` chooses which ones, by the direction they face. */
export function plates(detail: number, thick: number, gap: number, keep: (n: THREE.Vector3) => boolean): THREE.BufferGeometry {
  const src = new THREE.IcosahedronGeometry(1, detail),
    P = src.attributes.position,
    out: number[] = [];
  for (let i = 0; i < P.count; i += 3) {
    const v = [0, 1, 2].map(k => V().fromBufferAttribute(P, i + k)),
      m = V().add(v[0]).add(v[1]).add(v[2]).divideScalar(3);
    if (!keep(m.clone().normalize())) continue;
    const top = v.map(q =>
        q
          .clone()
          .lerp(m, gap + 0.12)
          .multiplyScalar(1 + thick),
      ),
      low = v.map(q => q.clone().lerp(m, gap)),
      peak = m.clone().multiplyScalar(1 + thick * 1.8);
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3;
      for (const q of [top[a], top[b], peak, low[a], low[b], top[b], low[a], top[b], top[a]]) out.push(q.x, q.y, q.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}
export const plateLook = {
  colA: '#e8b878',
  colB: '#5a2c18',
  colV: '#8a4420',
  colR: '#ffe0a8',
  dA: 0.03,
  dF: 1.2,
  bA: 0.22,
  bF: 1.6,
  vA: 0.5,
  vF: 0.5,
  wet: 0.7,
  rim: 0.4,
  sss: 0.15,
};

/** KRUST: an eye inside a turning ball of shell. Six front plates slide apart when it opens. */
function krust(): BossView {
  const g = new THREE.Group(),
    e = eye(3.7),
    R = 9.5;
  const shell = flesh({ ...plateLook, colA: '#f4cc90', colG: '#ff9a3a', gl: 0.1, lift: 0.3, dF: 0.3, bF: 0.6, vF: 0.2 }),
    meat = flesh({
      ...TUMOR,
      colA: '#6a2a3c',
      colB: '#14040c',
      colG: '#7aff6a',
      colV: '#4a9a3a',
      dA: 0.9,
      dF: 0.3,
      cF: 0.5,
      bF: 0.7,
      vF: 0.2,
      gl: 0.35,
    });
  const body = new THREE.Mesh(ico(7.6, 32), meat);
  body.position.z = -5.2;
  const back = new THREE.Mesh(
    plates(2, 0.16, 0.06, n => n.z < 0.35),
    shell,
  );
  back.scale.setScalar(R);
  back.position.z = -3;
  const front = Array.from({ length: 6 }, (_, i) => {
    const m = new THREE.Mesh(
      plates(2, 0.16, 0.06, n => n.z >= 0.35 && Math.floor((((Math.atan2(n.y, n.x) + TAU) % TAU) / TAU) * 6) === i),
      shell,
    );
    m.scale.setScalar(R);
    m.position.z = -3;
    m.userData.a = ((i + 0.5) / 6) * TAU;
    g.add(m);
    return m;
  });
  e.g.position.z = 3.2;
  const roots = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * TAU + 0.2,
      x = Math.cos(a),
      y = Math.sin(a),
      l = rnd(26, 36);
    const m = new THREE.Mesh(
      tube(
        [V(x * 5, y * 5, -5), V(x * 13, y * 12, -9), V(x * l * 0.7, y * l * 0.6, rnd(-6, 6)), V(x * l * 1.7, y * l * 1.5, rnd(8, 20))],
        2.1,
        0.08,
        40,
        10,
      ),
      meat,
    );
    g.add(m);
    return m;
  });
  g.add(body, back, e.g);
  return {
    group: g,
    pose(s, t, dt, die) {
      const open = die ? 1 : (s.boss?.open ?? 0);
      e.look(s, open, dt);
      e.g.scale.setScalar(0.75 + 0.25 * open + 0.03 * Math.sin(t * 4));
      e.mat.uniforms.uFlash.value = open > 0.3 ? coreFlash(s, die, t) : 0;
      shell.uniforms.uFlash.value = open <= 0.3 ? coreFlash(s, die, t) * 0.5 : 0;
      back.rotation.z = t * 0.12;
      for (const m of front) {
        const k = open * 5.4 + (die ? Math.min(14, die * 5) : 0) + 0.15 * Math.sin(t * 2 + m.userData.a);
        m.position.x = ease(m.position.x, Math.cos(m.userData.a) * k, Math.min(1, dt * 6));
        m.position.y = ease(m.position.y, Math.sin(m.userData.a) * k, Math.min(1, dt * 6));
        m.position.z = -3 + open * 1.5;
      }
      roots.forEach((m, i) => {
        m.rotation.z = Math.sin(t * 0.6 + i) * 0.05;
      });
    },
  };
}

/** TIDE: a flower that breathes. */
function tide(): BossView {
  const b = buildBoss(NODES.tide);
  return {
    group: b.group,
    pose(s, T, dt, die) {
      const B: Boss | null = s.boss,
        open = B?.open ?? 0,
        flash = s.foes.find(f => f.type === 'core')?.flash ?? 0;
      b.petals.forEach((p, i) => {
        const inner = p.userData.inner as boolean,
          close = 1 - open,
          to = (inner ? 0.25 + close * 0.95 : 0.05 + close * 0.35) + 0.05 * Math.sin(T * 1.3 + i) + (die ? Math.sin(T * 30 + i) * 0.15 : 0);
        p.rotation.x += (to - p.rotation.x) * Math.min(1, dt * 5);
      });
      for (const m of b.mats) m.uniforms.uFlash.value = die ? 0.35 + 0.35 * Math.sin(T * 40) : 0;
      b.mats[2].uniforms.uFlash.value = Math.max(b.mats[2].uniforms.uFlash.value, open > 0.3 ? flash * 0.7 : 0);
      b.skin.uniforms.uFlash.value = Math.max(b.skin.uniforms.uFlash.value, open <= 0.3 ? flash * 0.4 : 0);
      (b.skin.uniforms.colA.value as THREE.Color).lerp(C(B?.phase === 3 ? '#4a1a5a' : '#e0567e'), dt * 1.5);
      b.core.scale.setScalar(1 + 0.05 * Math.sin(T * 4));
      b.iris.position.x = ease(b.iris.position.x, s.ship.x * 0.06, dt * 4);
      b.iris.position.y = ease(b.iris.position.y, s.ship.y * 0.06, dt * 4);
      b.iris.scale.x = 0.35 + 0.5 * open;
      b.feeders.forEach((m, i) => {
        const [x, y] = NODES.tide[i],
          alive = !B || s.foes.some(f => f.type === 'node' && Math.abs(f.x - x) < 0.1 && Math.abs(f.y - y) < 0.1);
        m.scale.setScalar(ease(m.scale.x, alive ? 1 : 0, dt * 2.5));
        m.visible = m.scale.x > 0.05;
      });
      const reach = s.bands.some(v => v.t > -0.3) ? 1.9 : 1;
      b.arms.forEach((m, i) => {
        m.rotation.z = (i / 9) * TAU + 0.3 + Math.sin(T * 0.8 + i * 1.7) * 0.16;
        m.scale.z = ease(m.scale.z, reach, dt * 7);
      });
    },
  };
}

/** One half of a folded brain. */
export const lobe = (side: number, detail: number) => {
  const g = ico(1, detail);
  g.scale(0.72, 1, 0.95);
  g.translate(side * 0.6, 0, 0);
  return g;
};
/** STATIC: a stolen brain. The halves part to show the eye; it can jump between four seats. */
function staticMind(): BossView {
  const g = new THREE.Group(),
    head = new THREE.Group(),
    e = eye(3.2);
  const folds = flesh({
    colA: '#ff8cc4',
    colB: '#5a1048',
    colV: '#ffc8f0',
    colR: '#ffb0e8',
    colG: '#ff5ab8',
    dA: 0.8,
    dF: 0.4,
    bA: 0.12,
    bF: 1.1,
    cA: 0.7,
    cF: 0.4,
    vA: 0.2,
    vF: 0.4,
    gl: 0.45,
    wet: 1.2,
    rim: 0.6,
    sss: 0.5,
    pulse: 0.12,
    lift: 0.5,
    haze: 0.5,
  });
  const halves = [-1, 1].map(k => {
    const q = lobe(k, 34);
    q.scale(7.6, 7.6, 7.6);
    const m = new THREE.Mesh(q, folds);
    head.add(m);
    return m;
  });
  e.g.position.z = 2.6;
  const nerve = flesh({
    colA: '#34408c',
    colB: '#080824',
    colV: '#58c0f0',
    colG: '#4cb8ff',
    gl: 0.8,
    vA: 0.8,
    vF: 0.5,
    dA: 0.2,
    dF: 0.5,
    rim: 0.7,
    colR: '#8cc4ff',
  });
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + rnd(-0.1, 0.1),
      x = Math.cos(a),
      y = Math.sin(a),
      l = rnd(30, 42);
    parts.push(
      tube(
        [
          V(0, 0, -13),
          V(x * 8, y * 7, -12 + rnd(-3, 3)),
          V(x * 19 + rnd(-4, 4), y * 15 + rnd(-4, 4), -7),
          V(x * l * 1.5, y * l * 1.3, rnd(-2, 14)),
        ],
        1.6,
        0.05,
        44,
        7,
      ),
    );
  }
  const web = new THREE.Mesh(mergeGeometries(parts), nerve),
    hub = new THREE.Mesh(ico(4, 14), nerve);
  hub.position.z = -13;
  const stem = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * TAU,
      m = new THREE.Mesh(
        tube(
          [
            V(Math.cos(a) * 2, Math.sin(a) * 2, -3),
            V(Math.cos(a) * 6, Math.sin(a) * 6 - 3, -6),
            V(Math.cos(a) * 4, Math.sin(a) * 4 - 10, -3),
            V(Math.cos(a) * 7, -15 + Math.sin(a) * 3, 3),
          ],
          0.7,
          0.08,
          34,
          7,
        ),
        nerve,
      );
    head.add(m);
    return m;
  });
  head.add(e.g);
  g.add(web, hub, head);
  return {
    group: g,
    pose(s, t, dt, die) {
      const core = s.foes.find(f => f.type === 'core'),
        open = die ? 1 : (s.boss?.open ?? 0),
        x = core?.x ?? 0,
        y = (core?.y ?? 1) - 1,
        far = Math.abs(head.position.x - x) + Math.abs(head.position.y - y) > 4;
      // a jump is instant, with a short pop back to full size
      if (far) {
        head.position.set(x, y, 0);
        head.scale.setScalar(0.2);
      }
      head.scale.setScalar(ease(head.scale.x, 1, Math.min(1, dt * 7)));
      head.position.y = y + 0.4 * Math.sin(t * 1.4);
      head.rotation.z = 0.08 * Math.sin(t * 0.9) + (die ? Math.sin(t * 34) * 0.08 : 0);
      halves.forEach((m, i) => {
        const k = i ? 1 : -1;
        m.position.x = k * (0.2 + open * 4.2 + die * 1.5);
        m.rotation.z = -k * open * 0.22;
      });
      e.look(s, open, dt);
      e.g.scale.setScalar(0.55 + 0.45 * open);
      e.mat.uniforms.uFlash.value = open > 0.3 ? coreFlash(s, die, t) : 0;
      folds.uniforms.uFlash.value = open <= 0.3 || die ? coreFlash(s, die, t) * 0.5 : 0;
      nerve.uniforms.gl.value = 0.5 + 0.9 * Math.max(0, Math.sin(t * (s.boss?.phase === 3 ? 9 : 3)));
      stem.forEach((m, i) => {
        m.rotation.z = Math.sin(t * 1.6 + i) * 0.12;
      });
    },
  };
}
/** GEMINI: two sealed halves on one cord. When both gates are down they swing apart and the heart between them shows. */
function gemini(): BossView {
  const g = new THREE.Group(),
    e = eye(3.4),
    shell = flesh({ ...plateLook, colA: '#d7a45c', colG: '#ffcf5a', gl: 0.16, lift: 0.3, dF: 0.4, bF: 0.7 }),
    meat = flesh({ ...TUMOR, colA: '#b8652e', colB: '#2a0a10', colG: '#ffb040', colV: '#ffd070', dA: 1.1, dF: 0.45, cF: 0.6, gl: 0.4 });
  const twins = [-1, 1].map(k => {
    const t = new THREE.Group(),
      body = new THREE.Mesh(ico(6.2, 30), meat),
      crown = new THREE.Mesh(
        plates(2, 0.18, 0.07, n => n.x * k > -0.1),
        shell,
      );
    crown.scale.setScalar(7.4);
    t.add(body, crown);
    for (let i = 0; i < 6; i++) {
      const a = (i / 5 - 0.5) * 2.6,
        x = Math.cos(a) * k,
        y = Math.sin(a);
      t.add(
        new THREE.Mesh(
          tube(
            [V(x * 3, y * 3, -3), V(x * 12, y * 10, -8), V(x * 24, y * 18, rnd(-6, 4)), V(x * 46, y * 34, rnd(6, 16))],
            1.7,
            0.08,
            40,
            9,
          ),
          meat,
        ),
      );
    }
    g.add(t);
    return t;
  });
  const cords = Array.from({ length: 5 }, (_, i) => {
    const y = (i - 2) * 2.2,
      m = new THREE.Mesh(
        tube([V(-9, y, -2), V(-3, y + rnd(-1.5, 1.5), 1), V(3, y + rnd(-1.5, 1.5), 1), V(9, y, -2)], 0.6, 0.6, 30, 8),
        meat,
      );
    g.add(m);
    return m;
  });
  e.g.position.z = 1;
  g.add(e.g);
  return {
    group: g,
    pose(s, t, dt, die) {
      const open = die ? 1 : (s.boss?.open ?? 0),
        flash = coreFlash(s, die, t);
      twins.forEach((m, i) => {
        const k = i ? 1 : -1;
        m.position.set(k * (5 + open * 6 + die * 2), 0.5 * Math.sin(t * 1.1 + i * 2), -4);
        m.rotation.y = -k * open * 0.5;
        m.rotation.z = k * 0.12 * Math.sin(t * 0.7) + (die ? Math.sin(t * 36) * 0.06 : 0);
        m.scale.setScalar(1 + 0.03 * Math.sin(t * 2.2 + i));
      });
      cords.forEach((m, i) => {
        m.scale.set(1 + open * 0.7, 1 + 0.15 * Math.sin(t * 3 + i), 1);
        m.visible = die < 1;
      });
      e.look(s, open, dt);
      e.g.scale.setScalar(0.35 + 0.65 * open);
      e.mat.uniforms.uFlash.value = open > 0.3 ? flash : 0;
      meat.uniforms.uFlash.value = open <= 0.3 || die ? flash * 0.5 : 0;
      shell.uniforms.uFlash.value = meat.uniforms.uFlash.value;
    },
  };
}
/** ANCHOR: a dark weight on chains, with a lid that lifts from one eye. */
function anchor(): BossView {
  const g = new THREE.Group(),
    head = new THREE.Group(),
    e = eye(3.3),
    iron = flesh({
      ...plateLook,
      colA: '#9c86b4',
      colB: '#0c0814',
      colV: '#ffb03c',
      colG: '#ffa030',
      gl: 0.35,
      vA: 0.8,
      vF: 0.35,
      rim: 0.7,
      colR: '#c8a0ff',
    }),
    meat = flesh({ ...TUMOR, colA: '#3c2048', colB: '#08040e', colG: '#ffb040', colV: '#e08a28', dA: 0.8, dF: 0.4, cF: 0.5, gl: 0.45 });
  const body = new THREE.Mesh(ico(7.4, 32), meat);
  body.scale.set(1, 1.18, 0.9);
  body.position.z = -5;
  // two flukes and a shank give the outline of an anchor
  for (const k of [-1, 1])
    head.add(new THREE.Mesh(tube([V(0, -7, -4), V(k * 7, -10, -3), V(k * 13, -6, -2), V(k * 15.5, 0.5, 0)], 2.3, 0.16, 40, 10), iron));
  head.add(new THREE.Mesh(tube([V(0, 4, -5), V(0, 10, -5), V(0, 15, -6), V(0, 20, -7)], 2.2, 0.7, 30, 10), iron));
  const lids = [-1, 1].map(k => {
    const m = new THREE.Mesh(
      plates(2, 0.18, 0.05, n => n.z > 0.1 && n.y * k > 0),
      iron,
    );
    m.scale.setScalar(6.6);
    m.position.z = -1.4;
    head.add(m);
    return m;
  });
  e.g.position.z = 2.4;
  head.add(body, e.g);
  const chains = NODES.anchor.map(([x]) => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const link = new THREE.TorusGeometry(1.5, 0.45, 8, 16);
      link.scale(1, 1.45, 1);
      if (i % 2) link.rotateY(Math.PI / 2);
      link.translate(0, i * 3.1, 0);
      parts.push(link);
    }
    const m = new THREE.Mesh(mergeGeometries(parts), iron);
    m.position.set(x * 0.55, 7, -6);
    m.rotation.z = -x * 0.025;
    g.add(m);
    return m;
  });
  g.add(head);
  return {
    group: g,
    pose(s, t, dt, die) {
      const core = s.foes.find(f => f.type === 'core'),
        open = die ? 1 : (s.boss?.open ?? 0),
        x = core?.x ?? 0,
        y = (core?.y ?? 1) - 1,
        k = Math.min(1, dt * 9);
      head.position.x = ease(head.position.x, x, k);
      head.position.y = ease(head.position.y, y - die * die * 1.6, k);
      head.rotation.z = x * 0.03 + (die ? Math.sin(t * 34) * 0.07 : 0);
      lids.forEach((m, i) => {
        m.position.y = (i ? 1 : -1) * open * 4.6;
        m.rotation.x = (i ? -1 : 1) * open * 0.55;
      });
      chains.forEach((m, i) => {
        const [nx, ny] = NODES.anchor[i],
          held =
            !s.boss || (s.boss.phase === 1 && s.foes.some(f => f.type === 'node' && Math.abs(f.x - nx) < 0.1 && Math.abs(f.y - ny) < 0.1));
        m.position.y = ease(m.position.y, held ? 7 : 60, dt * 1.6);
        m.visible = m.position.y < 55;
      });
      e.look(s, open, dt);
      e.g.scale.setScalar(0.5 + 0.5 * open);
      e.mat.uniforms.uFlash.value = open > 0.3 ? coreFlash(s, die, t) : 0;
      meat.uniforms.uFlash.value = open <= 0.3 || die ? coreFlash(s, die, t) * 0.5 : 0;
    },
  };
}
/** RAMPART: a keep of bone. Its walls part when too few plates are left to hold them. */
function rampart(): BossView {
  const g = new THREE.Group(),
    e = eye(3.5),
    bone = flesh({
      ...plateLook,
      colA: '#f6ecd6',
      colB: '#7a6450',
      colV: '#c8a888',
      colR: '#ffffff',
      colG: '#ff6a50',
      gl: 0.06,
      lift: 0.35,
      dF: 0.4,
      bF: 0.8,
    }),
    meat = flesh({ ...TUMOR, colA: '#a82c38', colB: '#1c0408', colG: '#ff5040', colV: '#ff9080', dA: 0.9, dF: 0.4, cF: 0.5, gl: 0.4 });
  const body = new THREE.Mesh(ico(7, 32), meat);
  body.position.z = -5;
  // crooked towers behind it
  const towers: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU,
      x = Math.cos(a),
      y = Math.sin(a),
      l = rnd(20, 30);
    towers.push(
      tube(
        [V(x * 6, y * 6, -8), V(x * 14, y * 13, -11), V(x * l, y * l * 0.9, -9), V(x * l * 1.9, y * l * 1.6, rnd(-4, 10))],
        2.4,
        0.5,
        30,
        6,
      ),
    );
  }
  g.add(new THREE.Mesh(mergeGeometries(towers), bone));
  const walls = Array.from({ length: 4 }, (_, i) => {
    const m = new THREE.Mesh(
      plates(2, 0.24, 0.03, n => n.z > -0.2 && Math.floor((((Math.atan2(n.y, n.x) + TAU) % TAU) / TAU) * 4) === i),
      bone,
    );
    m.scale.setScalar(8.4);
    m.position.z = -3;
    m.userData.a = ((i + 0.5) / 4) * TAU;
    g.add(m);
    return m;
  });
  e.g.position.z = 2.8;
  g.add(body, e.g);
  return {
    group: g,
    pose(s, t, dt, die) {
      const open = die ? 1 : (s.boss?.open ?? 0);
      for (const m of walls) {
        const k = open * 6 + (die ? Math.min(16, die * 5) : 0);
        m.position.x = ease(m.position.x, Math.cos(m.userData.a) * k, Math.min(1, dt * 6));
        m.position.y = ease(m.position.y, Math.sin(m.userData.a) * k, Math.min(1, dt * 6));
        m.rotation.z = die ? Math.sin(t * 30 + m.userData.a) * 0.06 : 0;
      }
      e.look(s, open, dt);
      e.g.scale.setScalar(0.6 + 0.4 * open + 0.02 * Math.sin(t * 4));
      e.mat.uniforms.uFlash.value = open > 0.3 ? coreFlash(s, die, t) : 0;
      bone.uniforms.uFlash.value = open <= 0.3 ? coreFlash(s, die, t) * 0.5 : 0;
      meat.uniforms.uFlash.value = die ? coreFlash(s, die, t) : 0;
    },
  };
}
export const buildBosses = (): Record<Boss['kind'], BossView> => {
  const all = { krust: krust(), tide: tide(), static: staticMind(), gemini: gemini(), anchor: anchor(), rampart: rampart() };
  for (const b of Object.values(all)) {
    b.group.visible = false;
    b.group.traverse(o => {
      o.frustumCulled = false;
    });
  }
  return all;
};
