/** The hangar: a dark platform inside the command ship, with the player's ship, its weapon and a hologram of the next organ. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildEmitter, dropEmitter, EMITTER_TINT, type Emitter } from './emitters';
import { C, envMap, rnd, V, type Ship } from './models';
import { hologram } from './organs';

export type Pose = 'home' | 'left' | 'weapon' | 'ship' | 'organ' | 'wide';
/** Camera place, what it looks at, field of view. Panels cover the left side on most pages, so the subject sits to the right. */
const POSES: Record<Pose, [THREE.Vector3, THREE.Vector3, number]> = {
  home: [V(3.6, 1.75, 8.6), V(0.1, 0.75, 0), 38],
  left: [V(1.2, 2.1, 9.4), V(-2.6, 0.9, 0), 40],
  weapon: [V(2.6, 1.7, 7.2), V(-1.4, 1.0, 0), 36],
  ship: [V(4.4, 2.4, 7.4), V(-1.3, 0.75, 0), 38],
  organ: [V(1.8, 1.8, 6.2), V(2.4, 1.9, -5), 40],
  wide: [V(0, 2.6, 12), V(0, 1.5, -2), 46],
};
const strip = (w: number, h: number, d: number, p: THREE.Vector3, ry = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.rotateY(ry);
  g.translate(p.x, p.y, p.z);
  g.deleteAttribute('uv');
  return g;
};

export class Lobby {
  readonly scene = new THREE.Scene();
  pose: Pose = 'home';
  /** Turned by dragging. */
  yaw = 0;
  private idle = 0;
  private eye = POSES.home[0].clone();
  private look = POSES.home[1].clone();
  private fov = 38;
  private ring: THREE.Mesh;
  private holo = new THREE.Group();
  private organ = '';
  private stand = new THREE.Group();
  private gun: Emitter | null = null;
  private gunKey = '';
  private motes: THREE.Points;
  private rimL = new THREE.PointLight('#ff2f55', 34, 26, 1.7);
  private rimR = new THREE.PointLight('#5ab8ff', 46, 26, 1.7);
  private flash = 0;
  private mirror = new THREE.Group();
  private beam: THREE.Mesh;

  constructor(r: THREE.WebGLRenderer) {
    const s = this.scene;
    s.background = C('#05060d');
    s.fog = new THREE.Fog('#070812', 14, 46);
    s.environment = envMap(r, '#7f9ccf', '#140a1c', '#e8f2ff');
    s.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight('#dfeaff', 1.9);
    key.position.set(3, 9, 5);
    this.rimL.position.set(-7, 4.6, -5);
    this.rimR.position.set(6.5, 4, 2.5);
    s.add(key, this.rimL, this.rimR);

    const metal = new THREE.MeshStandardMaterial({ color: '#232a3a', roughness: 0.5, metalness: 0.75 }),
      panel = new THREE.MeshStandardMaterial({ color: '#11151f', roughness: 0.62, metalness: 0.6 }),
      crimson = new THREE.MeshBasicMaterial({ color: C('#ff2e50', 1.9) }),
      cold = new THREE.MeshBasicMaterial({ color: C('#6fc4ff', 1.25) }),
      faint = new THREE.MeshBasicMaterial({ color: C('#27456c', 1) });
    const metals: THREE.BufferGeometry[] = [],
      panels: THREE.BufferGeometry[] = [],
      reds: THREE.BufferGeometry[] = [],
      blues: THREE.BufferGeometry[] = [],
      dims: THREE.BufferGeometry[] = [];
    // Ribs around a round room, open toward the camera.
    const R = 13,
      ribs = 13;
    for (let i = 0; i < ribs; i++) {
      const a = Math.PI * (-0.12 + (1.24 * i) / (ribs - 1)),
        x = Math.cos(a) * R,
        z = -Math.sin(a) * R + 1,
        ry = a - Math.PI / 2;
      metals.push(strip(0.9, 7.4, 0.9, V(x, 3.6, z), ry), strip(0.5, 0.5, 5.2, V(x * 0.82, 7.4, z * 0.82), ry));
      (i % 2 ? reds : blues).push(strip(0.07, 5.2, 0.07, V(x * 0.955, 3.7, z * 0.955), ry));
      if (i === ribs - 1) continue;
      const b = a + (Math.PI * 1.24) / (ribs - 1) / 2,
        px = Math.cos(b) * (R + 0.3),
        pz = -Math.sin(b) * (R + 0.3) + 1,
        pr = b - Math.PI / 2;
      panels.push(strip(3.4, 7.6, 0.3, V(px, 3.6, pz), pr));
      metals.push(strip(2.5, 0.22, 0.5, V(px * 0.975, 1.5, pz * 0.975), pr), strip(2.5, 0.16, 0.4, V(px * 0.975, 5.4, pz * 0.975), pr));
      for (let k = 0; k < 4; k++) dims.push(strip(rnd(0.5, 1.7), 0.05, 0.05, V(px * 0.962, 2.1 + k * 0.42, pz * 0.962), pr));
      dims.push(strip(2.3, 0.05, 0.05, V(px * 0.95, 0.35, pz * 0.95), pr));
    }
    // Consoles on both sides of the platform.
    for (const sx of [-1, 1])
      for (let i = 0; i < 2; i++) {
        const p = V(sx * (6.4 + i * 1.5), 0.55, -2.4 - i * 2.2),
          ry = sx * -0.75;
        metals.push(strip(1.9, 1.1, 0.9, p, ry));
        dims.push(strip(1.5, 0.05, 0.5, p.clone().add(V(0, 0.58, 0)), ry));
        blues.push(strip(1.6, 0.03, 0.03, p.clone().add(V(0, 0.62, 0.3)), ry));
      }
    const join = (g: THREE.BufferGeometry[], m: THREE.Material) => s.add(new THREE.Mesh(mergeGeometries(g), m));
    join(metals, metal);
    join(panels, panel);
    join(reds, crimson);
    join(blues, cold);
    join(dims, faint);
    // The light ring overhead and its glow.
    const hoop = (r0: number, t: number, y: number, m: THREE.Material) => {
      const x = new THREE.Mesh(new THREE.TorusGeometry(r0, t, 10, 96), m);
      x.rotation.x = Math.PI / 2;
      x.position.y = y;
      s.add(x);
      return x;
    };
    hoop(5.2, 0.42, 7.2, metal);
    hoop(4.7, 0.09, 6.95, cold);
    hoop(3.2, 0.05, 7.1, crimson);
    // Platform: steps, a turning ring of ticks, and a floor that mirrors the ship.
    for (const [r0, h, y] of [
      [4.4, 0.16, -0.08],
      [3.7, 0.2, 0.08],
    ]) {
      const d = new THREE.Mesh(new THREE.CylinderGeometry(r0, r0 + 0.16, h, 96, 1, true), metal);
      d.position.y = y - h / 2;
      s.add(d);
    }
    const floorM = new THREE.MeshStandardMaterial({
      color: '#0b0e17',
      roughness: 0.24,
      metalness: 0.85,
      transparent: true,
      opacity: 0.86,
    });
    const top = new THREE.Mesh(new THREE.CircleGeometry(3.7, 96), floorM);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.08;
    const ground = new THREE.Mesh(
      new THREE.RingGeometry(4.4, 40, 96),
      new THREE.MeshStandardMaterial({ color: '#0a0c14', roughness: 0.38, metalness: 0.7 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.16;
    s.add(ground, top);
    hoop(3.72, 0.035, 0.1, crimson);
    hoop(4.42, 0.025, -0.06, cold);
    const ticks: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * 6.2832,
        g = new THREE.BoxGeometry(i % 4 ? 0.16 : 0.36, 0.01, 0.035);
      g.rotateY(-a);
      g.translate(Math.cos(a) * 3.3, 0, Math.sin(a) * 3.3);
      ticks.push(g);
    }
    this.ring = new THREE.Mesh(mergeGeometries(ticks), new THREE.MeshBasicMaterial({ color: C('#ff4a66', 1.1) }));
    this.ring.position.y = 0.1;
    s.add(this.ring);
    // A soft column of light under the ring.
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.6, 7, 48, 1, true),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { k: { value: 1 } },
        vertexShader:
          'varying float h;varying vec3 n,e;void main(){h=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-p.xyz;gl_Position=projectionMatrix*p;}',
        fragmentShader:
          'uniform float k;varying float h;varying vec3 n,e;void main(){float f=abs(dot(normalize(n),normalize(e)));gl_FragColor=vec4(vec3(.16,.3,.5)*pow(h,1.6)*f*f*.32*k+vec3(.9,.1,.2)*pow(1.-h,9.)*f*.25*k,1.);}',
      }),
    );
    this.beam.position.y = 3.6;
    s.add(this.beam);
    // Dust
    const dust = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) dust.set([rnd(-9, 9), rnd(0, 7), rnd(-9, 6)], i * 3);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(dust, 3));
    this.motes = new THREE.Points(
      dg,
      new THREE.PointsMaterial({ color: '#ff9fae', size: 0.028, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    s.add(this.motes, this.holo, this.stand, this.mirror);
    this.holo.position.set(4.1, 2.5, -5);
    this.stand.position.set(0, 1.35, 0);
    this.mirror.scale.y = -1;
    this.mirror.position.y = 0.16;
  }
  /** Shows a weapon on the platform instead of the ship, or the ship again with -1. */
  show(weapon: number, level: number) {
    const k = weapon + ':' + level;
    if (k === this.gunKey) return;
    const grew = this.gunKey.split(':')[0] === String(weapon) && this.gun !== null;
    this.gunKey = k;
    if (this.gun) dropEmitter(this.gun);
    this.gun = weapon < 0 ? null : buildEmitter(weapon, level);
    if (this.gun) {
      this.stand.add(this.gun.group);
      this.rimR.color.set(EMITTER_TINT[weapon]);
      if (grew) this.flash = 1;
    } else this.rimR.color.set('#5ab8ff');
  }
  cheer() {
    this.flash = 1;
  }
  setOrgan(id: string) {
    if (id === this.organ) return;
    this.organ = id;
    for (const o of [...this.holo.children] as THREE.Points[]) {
      this.holo.remove(o);
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
    this.holo.add(...hologram(id));
  }
  render(ship: Ship, cam: THREE.PerspectiveCamera, dt: number, t: number, calm: boolean, away: number, height: number) {
    if (ship.group.parent !== this.scene) this.scene.add(ship.group);
    this.idle += dt * 0.16;
    this.flash = Math.max(0, this.flash - dt * 1.3);
    const hero = !this.gun,
      sway = calm ? 0 : Math.sin(t * 0.8) * 0.05,
      turn = this.yaw + 2.55 + (calm ? 0 : Math.sin(this.idle) * 0.4);
    ship.group.visible = hero;
    ship.group.position.set(0, 1.12 + sway + away * away * 1.2, -away * away * 26);
    ship.group.rotation.set(0.02 + away * 0.1, away ? turn * (1 - away) : turn, sway * 0.4);
    ship.group.scale.setScalar(1.12);
    for (const tr of ship.trails) tr.scale.y = 0.5 + 0.12 * Math.sin(t * 23) + away * 5;
    ship.charge.scale.setScalar(0.5);
    if (this.gun) {
      this.gun.group.rotation.set(0.16, this.yaw + 0.9 + (calm ? 0 : t * 0.22), 0);
      this.gun.group.position.y = sway;
      this.gun.group.scale.setScalar(1.02 + this.flash * 0.16);
      for (const [o, v] of this.gun.spin) o.rotateZ(v * dt * (1 + this.flash * 12));
      this.gun.glow.color.copy(C(EMITTER_TINT[Number(this.gunKey.split(':')[0])], 2 + Math.sin(t * 3) * 0.35 + this.flash * 9));
    }
    this.ring.rotation.y = t * 0.12;
    ((this.beam as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.k.value = 1 + this.flash * 4;
    this.holo.rotation.y = t * 0.35;
    for (const o of this.holo.children as THREE.Points[]) {
      const u = (o.material as THREE.ShaderMaterial).uniforms;
      if (u?.t) {
        u.t.value = t;
        u.px.value = height / 900;
      }
    }
    this.motes.rotation.y = t * 0.012;
    this.motes.position.y = Math.sin(t * 0.1) * 0.3;
    this.rimL.intensity = 34 + Math.sin(t * 1.7) * 3;
    // camera
    const narrow = cam.aspect < 1,
      [eye, look, fov] = POSES[narrow ? 'wide' : this.pose],
      k = Math.min(1, dt * 3.4);
    this.eye.lerp(eye, k);
    this.look.lerp(look, k);
    this.fov += (fov + (cam.aspect < 1.5 ? 6 : 0) - this.fov) * k;
    cam.position.copy(this.eye);
    if (!calm) cam.position.add(V(Math.sin(t * 0.21) * 0.16, Math.sin(t * 0.27) * 0.08, 0));
    cam.fov = this.fov + away * 26;
    cam.lookAt(this.look);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  /** Skips the camera glide, for the first frame. */
  snap() {
    const [eye, look, fov] = POSES[this.pose];
    this.eye.copy(eye);
    this.look.copy(look);
    this.fov = fov;
  }
}
