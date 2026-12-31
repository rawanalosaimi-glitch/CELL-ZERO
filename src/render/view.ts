/** Draws the state. Never changes it. Ship sits at z = 0 and the world flows past, bent by the same curve the rules use. */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { levelAt } from '../content/campaign';
import { radiusAt as radiusOf, sectionAt, type Level } from '../content/level';
import { trace, type Shot } from '../sim/beam';
import { bendAt, CAM_BACK, CAM_FOLLOW, CAM_UP, ORBIT } from '../sim/view';
import type { FoeType, SimEvent, State } from '../sim/types';
import { BENDGLSL, flesh, G, glowMat, initVolumes } from './flesh';
import { BEAM, createFx } from './fx';
import { buildBosses, lobe, plateLook, plates } from './bosses';
import { Ribbons } from './lightning';
import { LOOKS, ORGANS } from './looks';
import { buildEmitter, dropEmitter, type Emitter } from './emitters';
import { Lobby } from './lobby';
import { VisionPath } from './vision';
import { buildShip, type Ship, C, cross, envMap, foeBody, foeEyes, ico, pearl, rbc, rnd, tube, TUMOR, V } from './models';

const RED = C('#ff4d7e'),
  GOLD = C('#ffc24a'),
  CYAN = C('#6fe9ff'),
  WHITE = C('#ffffff'),
  GREEN = C('#7dffb0');
const RINGS = 150,
  AROUND = 96,
  STEP = 1.7;
const attrless = (g: THREE.BufferGeometry) => {
  const q = g.toNonIndexed();
  q.deleteAttribute('uv');
  return q;
};
/** Lies along x, long enough to cross any vessel. */
const hair = () => {
  const g = new THREE.CylinderGeometry(1.35, 1.6, 72, 14, 60);
  g.rotateZ(Math.PI / 2);
  return attrless(g);
};
const echo = () => {
  const g = mergeGeometries([lobe(-1, 12), lobe(1, 12)]);
  g.scale(1.9, 1.9, 1.9);
  return g;
};
/** Added to the violet body colour, so each kind of enemy reads at a glance. */
const TINTS: Partial<Record<FoeType, number[]>> = {
  dark: [-0.72, -0.72, -0.5],
  spitter: [0.1, 0.5, -0.4],
  splitter: [0.7, -0.1, 0.4],
  gnawer: [0.2, 0.8, 0.1],
  lunger: [0.9, -0.3, -0.5],
  crust: [0.4, 0.6, -0.6],
  seed: [-0.55, 13, -0.6],
  blinker: [1.3, 9, 0.9],
  twin: [2.6, 2.2, -0.7],
};
const ASLEEP = [-0.82, -0.6, -0.8],
  LINK = C('#ff7a3c'),
  BOLT = C('#8cd4ff'),
  SEED = C('#7dff7a');
export type Quality = 0 | 1 | 2;

export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.3, 420);
  readonly fx = createFx();
  quality: Quality = 2;
  calm = false;
  private scene = new THREE.Scene();
  private comp!: EffectComposer;
  private bloom!: UnrealBloomPass;
  private seer = new VisionPath();
  private over!: RenderPass;
  private lens!: ShaderPass;
  ship = buildShip();
  readonly lobby: Lobby;
  /** True while the menus are open: the hangar is drawn instead of the mission. */
  docked = true;
  /** Take-off: 0 standing, 1 gone. Below 0 there is none. */
  private leaving = -1;
  private base!: RenderPass;
  private module: Emitter | null = null;
  private moduleKey = '';
  private wallM = flesh({
    side: THREE.BackSide,
    dA: 2.6,
    dF: 0.085,
    bA: 0.1,
    bF: 0.5,
    cA: 0.3,
    cF: 0.3,
    vA: 0.85,
    vF: 0.1,
    wet: 0.55,
    rim: 0.25,
    ribs: -0.9,
    scroll: 1,
  });
  private wall: THREE.Mesh;
  private wallAt = -1e9;
  private pools: Record<string, { m: THREE.InstancedMesh; fx: Float32Array; tint: Float32Array; seed: Float32Array }> = {};
  private o = new THREE.Object3D();
  private strands: THREE.Mesh[] = [];
  private valves: THREE.Mesh[] = [];
  private bands: THREE.Mesh[] = [];
  private bosses = buildBosses();
  private bolts = new Ribbons(18);
  private key = new THREE.DirectionalLight('#ffd8b8', 2.2);
  private L: Level = levelAt(0);
  private level = -1;
  private far: THREE.Sprite;
  private motes: THREE.Points;
  private decor = Array.from({ length: 130 }, () => ({
    a: rnd(6.283),
    r: rnd(0.45, 0.86),
    z: rnd(170),
    s: rnd(0.6, 1.1),
    w: rnd(0.3, 1.2),
    v: rnd(6, 15),
    p: rnd(6),
  }));
  private bubbles = Array.from({ length: 90 }, () => ({ a: rnd(6.283), z: rnd(190), s: rnd(0.09, 0.2), k: rnd(0.86, 1.02) }));
  private mix = { colA: C('#000'), colB: C('#000'), colV: C('#000'), colR: C('#000'), l1: C('#000'), l2: C('#000') };
  private lookAt = 0;
  private t = 0;
  shake = 0;
  private kick = 0;
  private boom = { x: 0, y: 0, z: 0, k: 0, c: C('#fff') };
  roll = 0;
  menu = 1;
  private white = 0;
  private redness = 0;
  private z = 0;
  private size = { w: 0, h: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    initVolumes();
    const s = this.scene;
    s.background = G.fogA.value;
    s.environment = envMap(this.renderer, '#ff9a78', '#5a1020', '#ffe0b8');
    this.key.position.set(4, 9, 6);
    s.add(this.key);
    const fill = new THREE.DirectionalLight('#ff5a70', 1);
    fill.position.set(-6, -3, 4);
    s.add(fill);
    s.add(this.ship.group);
    this.lobby = new Lobby(this.renderer);
    const wg = new THREE.BufferGeometry(),
      n = (RINGS + 1) * (AROUND + 1),
      idx: number[] = [];
    wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    wg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    for (let i = 0; i < RINGS; i++)
      for (let j = 0; j < AROUND; j++) {
        const a = i * (AROUND + 1) + j,
          b = a + AROUND + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    wg.setIndex(idx);
    this.wall = new THREE.Mesh(wg, this.wallM);
    this.wall.frustumCulled = false;
    this.wallM.side = THREE.DoubleSide;
    s.add(this.wall);
    this.pool('foe', foeBody(9), flesh({ ...TUMOR, arms: true, lift: 0.5, haze: 0.35, rim: 0.9, colA: '#8a35a8' }), 64);
    this.pool('eye', foeEyes(), glowMat(1.15), 64);
    this.pool(
      'nuc',
      ico(0.42, 5),
      flesh({
        colA: '#ffd27a',
        colB: '#b5561a',
        colR: '#ffe6a8',
        colG: '#ffb23e',
        dA: 0.1,
        dF: 1.6,
        gl: 0.8,
        core: 1.5,
        vA: 0.2,
        rim: 1,
        lift: 0.6,
        haze: 0.3,
      }),
      70,
    );
    this.pool(
      'mem',
      ico(1, 7),
      flesh({
        colA: '#ffc9a0',
        colB: '#d9784e',
        colR: '#ffe0b0',
        dA: 0.07,
        dF: 1.2,
        bA: 0.03,
        alpha: 0.12,
        rimP: 2,
        rim: 1.1,
        vA: 0,
        wet: 1.6,
        haze: 0.4,
      }),
      70,
    );
    this.pool(
      'rbc',
      rbc(),
      flesh({
        colA: '#e8343a',
        colB: '#7d0a1a',
        colR: '#ff9a78',
        rim: 0.55,
        dA: 0.03,
        dF: 1.5,
        bA: 0.04,
        vA: 0,
        wet: 1,
        sss: 0.8,
        lift: 0.4,
      }),
      130,
    );
    this.pool(
      'bub',
      ico(1, 7),
      flesh({
        colA: '#f08a80',
        colB: '#7a1f3a',
        colV: '#a01840',
        colR: '#ffc0a0',
        rim: 0.6,
        rimP: 2.4,
        dA: 0.1,
        dF: 1,
        bA: 0.05,
        vA: 0.75,
        vF: 1.1,
        wet: 1.1,
        sss: 0.7,
        pulse: 0.05,
      }),
      90,
    );
    // Skin: loose scales, wall domes shared with the lung, hairs, shelled enemies
    this.pool(
      'flake',
      attrless(new THREE.CylinderGeometry(1, 0.86, 0.16, 6, 1)),
      flesh({ dA: 0.05, dF: 1, bA: 0.12, bF: 2, vA: 0, wet: 0.6, rim: 0.35, lift: 0.35 }),
      130,
    );
    this.pool(
      'hair',
      hair(),
      flesh({
        colA: '#8a4a22',
        colB: '#1e0c08',
        colV: '#ffb060',
        colR: '#ffcf90',
        rim: 0.7,
        dA: 0.12,
        dF: 0.5,
        bA: 0.2,
        bF: 1.6,
        vA: 0.25,
        vF: 0.6,
        wet: 1.3,
      }),
      8,
    );
    this.pool(
      'shell',
      plates(1, 0.2, 0.05, n => n.z < 0.62),
      flesh({ ...plateLook, lift: 0.4, haze: 0.4 }),
      14,
    );
    // Brain: sparks, nerve cells on the walls, echoes of the boss
    this.pool('spark', ico(0.5, 2), flesh({ colG: '#9ae8ff', gl: 1, core: 1.6, dA: 0.2, dF: 2, vA: 0.2, rim: 0.8, lift: 0.4 }), 130);
    this.pool(
      'neuron',
      foeBody(6),
      flesh({
        colG: '#3cb4ff',
        colR: '#5a80e0',
        arms: true,
        sway: 0.25,
        gl: 0.25,
        core: 0,
        dA: 0.3,
        dF: 1.2,
        bA: 0.12,
        vA: 0.6,
        vF: 0.9,
        rim: 0.4,
        wet: 0.9,
      }),
      40,
    );
    this.pool(
      'echo',
      echo(),
      flesh({
        colA: '#a08cff',
        colB: '#3040a0',
        colR: '#c0d8ff',
        colG: '#a8e0ff',
        alpha: 0.2,
        rim: 1.3,
        rimP: 1.6,
        dA: 0.12,
        dF: 2.4,
        cA: 0.5,
        cF: 3,
        gl: 0.6,
        haze: 0.4,
      }),
      4,
    );
    this.pool(
      'clot',
      ico(1, 10),
      flesh({
        colA: '#7a1626',
        colB: '#1c040a',
        colV: '#e03a3a',
        colR: '#ff6a50',
        dA: 0.3,
        dF: 1.4,
        cA: 0.7,
        cF: 1.8,
        gl: 0.35,
        colG: '#ff3a1a',
        wet: 0.9,
      }),
      12,
    );
    this.pool(
      'node',
      ico(1, 14),
      flesh({ ...TUMOR, colA: '#ff9a4a', colB: '#8a1440', colG: '#ffb03a', gl: 1.7, core: 1.4, pulse: 0.14 }),
      5,
    );
    this.pool('o2', pearl(), glowMat(1), 60);
    this.pool('fix', cross(), glowMat(1), 8);
    this.pool(
      'orb',
      ico(1, 5),
      flesh({
        colA: '#ff2f6a',
        colB: '#7a0440',
        colG: '#ff2460',
        colR: '#ff8ad0',
        dA: 0.2,
        dF: 1.6,
        bA: 0.05,
        vA: 0.2,
        gl: 1.1,
        core: 1.6,
        pulse: 0.25,
        wet: 1.1,
      }),
      130,
    );
    const sm = flesh({
      colA: '#e06058',
      colB: '#5a0e24',
      colV: '#ff7868',
      colR: '#ffb090',
      rim: 0.5,
      dA: 0.05,
      dF: 3,
      bA: 0.08,
      bF: 9,
      vA: 0.6,
      vF: 5,
      sss: 0.6,
    });
    for (let i = 0; i < 8; i++) {
      const a = rnd(6.283),
        w = rnd(0.55, 0.9),
        A = V(Math.cos(a - w), Math.sin(a - w), 0).multiplyScalar(1.45),
        B = V(Math.cos(a + w), Math.sin(a + w), rnd(-0.4, 0.4)).multiplyScalar(1.45),
        M = A.clone().lerp(B, 0.5);
      M.setLength(Math.max(0.8, M.length()));
      const m = new THREE.Mesh(tube([A, A.clone().lerp(M, 0.55), M, B.clone().lerp(M, 0.55), B], 0.3, 0.3, 48, 12, -0.25), sm);
      m.frustumCulled = false;
      this.strands.push(m);
      s.add(m);
    }
    const vm = flesh({
      side: THREE.DoubleSide,
      colA: '#f08070',
      colB: '#6a1030',
      colV: '#ffc0a0',
      colR: '#ffd0b0',
      rim: 0.8,
      dA: 0.3,
      dF: 0.4,
      bA: 0.12,
      bF: 1.2,
      vA: 0.6,
      vF: 0.4,
      sss: 0.7,
      wet: 1,
    });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 64, 9), vm);
      m.frustumCulled = false;
      m.visible = false;
      this.valves.push(m);
      s.add(m);
    }
    for (let i = 0; i < 4; i++) {
      const g = new THREE.PlaneGeometry(1, 1),
        m = new THREE.Mesh(
          g,
          new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            depthTest: false,
            blending: THREE.AdditiveBlending,
            uniforms: { uT: G.uT, k: { value: 0 } },
            vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
            fragmentShader:
              'uniform float k,uT;varying vec2 u;void main(){float e=pow(min(1.,abs(u.x*2.-1.)),6.),s=.5+.5*sin(u.y*60.-uT*14.);float a=k<1.?(.10+e*.9+s*.10)*(.45+.55*sin(uT*22.)*.5+.3):(1.-abs(u.x*2.-1.))*3.*(2.-k);gl_FragColor=vec4(vec3(1.,.16,.32)*max(0.,a)*max(0.,sin(u.y*3.1416)),1.);}',
          }),
        );
      m.visible = false;
      m.renderOrder = 6;
      this.bands.push(m);
      s.add(m);
    }
    s.add(...Object.values(this.bosses).map(b => b.group), ...this.bolts.objects);
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const x = cv.getContext('2d')!,
      gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.3, 'rgba(255,255,255,.35)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 128);
    this.far = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(cv),
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.far.scale.setScalar(55);
    s.add(this.far);
    const mp = new Float32Array(420 * 3);
    for (let i = 0; i < 420; i++) {
      const a = rnd(6.283),
        r = Math.sqrt(rnd()) * 1.1;
      mp.set([Math.cos(a) * r, Math.sin(a) * r, rnd(110)], i * 3);
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    this.motes = new THREE.Points(
      mg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { ...G, R: { value: 13 }, c: { value: C('#ffc49a') }, wind: { value: 0 }, H: { value: 800 } },
        vertexShader:
          BENDGLSL +
          'uniform float R,uT,wind,H;varying float a;void main(){float z=mod(position.z-uS-wind,110.);vec3 p=vec3(position.xy*R*.85+vec2(sin(uT*.7+position.z),cos(uT*.9+position.x*9.))*.5,6.-z);vec4 m=viewMatrix*vec4(bendW(p),1.);gl_Position=projectionMatrix*m;gl_PointSize=min(.17*H/max(1.,-m.z),14.);a=(1.-smoothstep(50.,110.,z))*smoothstep(0.,7.,-m.z);}',
        fragmentShader:
          'uniform vec3 c;varying float a;void main(){float r=length(gl_PointCoord*2.-1.);gl_FragColor=vec4(c*max(0.,1.-r)*a*.75,1.);}',
      }),
    );
    this.motes.frustumCulled = false;
    s.add(this.motes);
    s.add(...this.fx.objects);
    this.setQuality(2);
  }
  private pool(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, n: number) {
    const m = new THREE.InstancedMesh(geo, mat, n),
      fx = new Float32Array(n * 2),
      tint = new Float32Array(n * 3),
      seed = new Float32Array(n);
    geo.setAttribute('aFx', new THREE.InstancedBufferAttribute(fx, 2));
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
    m.frustumCulled = false;
    m.count = 0;
    this.pools[name] = { m, fx, tint, seed };
    this.scene.add(m);
  }
  private put(
    name: string,
    x: number,
    y: number,
    z: number,
    s: number,
    seed = 0,
    flash = 0,
    warn = 0,
    tint?: number[],
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const p = this.pools[name],
      i = p.m.count;
    if (i >= p.seed.length) return;
    const o = this.o;
    o.position.set(x, y, this.z - z);
    o.rotation.set(rx, ry, rz);
    o.scale.setScalar(s);
    o.updateMatrix();
    p.m.setMatrixAt(i, o.matrix);
    p.fx[i * 2] = flash;
    p.fx[i * 2 + 1] = warn;
    p.seed[i] = seed;
    p.tint.set(tint ?? [0, 0, 0], i * 3);
    p.m.count = i + 1;
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.comp?.dispose();
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q === 2 ? 4 : q === 1 ? 2 : 0 });
    this.comp = new EffectComposer(this.renderer, rt);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.7, 0.95);
    this.bloom.enabled = q > 0;
    this.lens = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uT: G.uT,
        hurt: { value: 0 },
        white: { value: 0 },
        rush: { value: 0 },
        o2: { value: 0 },
        foc: { value: 0 },
        vis: { value: 0 },
      },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:
        'uniform sampler2D tDiffuse;uniform float uT,hurt,white,rush,o2,foc,vis;varying vec2 v;void main(){vec2 d=v-.5;float r=dot(d,d);float s=.018+rush*.05+hurt*.05;vec3 c=vec3(texture2D(tDiffuse,v-d*r*s).r,texture2D(tDiffuse,v).g,texture2D(tDiffuse,v+d*r*s).b);if(rush>.01){for(int i=1;i<4;i++)c+=texture2D(tDiffuse,v-d*r*rush*.16*float(i)).rgb;c*=.25;}c*=1.-(1.05+foc*.9)*r;float l=dot(c,vec3(.3,.6,.1));c=max(vec3(0.),mix(vec3(l),c,1.14-foc*.45));c+=vec3(.9,.02,.08)*hurt*r*2.6+vec3(.0,.14,.2)*o2*r*(1.1+.3*sin(uT*7.));if(vis>.001){float g=dot(c,vec3(.3,.6,.1)),w=vis*1.1-sqrt(r)*1.35;float on=smoothstep(0.,.12,w);vec3 cool=mix(c*.62,g*vec3(.16,.42,.8),.72);c=mix(c,cool,on);c+=vec3(.1,.7,1.)*exp(-w*w*500.)*(1.-vis)*1.6;}c*=1.+.04*(fract(sin(dot(v+fract(uT),vec2(12.9898,78.233)))*43758.5)-.5);c=mix(c,vec3(1.25,1.2,1.1),white);gl_FragColor=vec4(c,1.);}',
    });
    this.over = new RenderPass(this.seer.scene, this.cam);
    this.over.clear = false;
    this.base = new RenderPass(this.scene, this.cam);
    for (const p of [this.base, this.bloom, this.lens, this.over, new OutputPass()]) this.comp.addPass(p);
    this.size.w = 0;
    this.resize();
  }
  resize() {
    const w = innerWidth,
      h = innerHeight;
    if (w === this.size.w && h === this.size.h) return;
    this.size = { w, h };
    const px = w * h,
      cap = this.quality === 2 ? 2.4e6 : this.quality === 1 ? 1.2e6 : 0.5e6,
      r = Math.min(devicePixelRatio, Math.sqrt(cap / px));
    this.renderer.setPixelRatio(r);
    this.renderer.setSize(w, h, false);
    this.comp.setPixelRatio(r);
    this.comp.setSize(w, h);
    this.cam.aspect = w / h;
    (this.motes.material as THREE.ShaderMaterial).uniforms.H.value = h * r;
  }
  /** Mission point to screen pixels. */
  project(s: State, x: number, y: number, z: number): { x: number; y: number; ok: boolean } {
    const [bx, by] = bendAt(this.z, z - this.z, s.bend),
      v = V(x + bx, y + by, this.z - z).project(this.cam);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, ok: v.z < 1 };
  }
  /** What the next shot would do. Set while Dose Vision is on. */
  shot: Shot | null = null;
  resetLook(section: number) {
    this.lookAt = section;
  }
  /** Fireworks around the ship for the victory screen. */
  celebrate(s: State) {
    const a = Math.random() * 6.283,
      x = s.ship.x + Math.cos(a) * 9,
      y = s.ship.y + 2 + Math.sin(a) * 6,
      z = this.z + 6 + Math.random() * 26,
      c = [GOLD, CYAN, GREEN, RED][Math.floor(Math.random() * 4)];
    this.fx.flash(x, y, z, WHITE, 5, 0.2);
    this.fx.ring(x, y, z, c, 9, 0.8);
    this.fx.burst(x, y, z, c, 34, 14, 0.6, 1.5);
    this.light(x, y, z, c, 5);
  }

  event(e: SimEvent, s: State) {
    const f = this.fx,
      sp = s.speed;
    switch (e.t) {
      case 'shot': {
        const c = BEAM[e.weapon];
        if (e.arcs) {
          for (const a of e.arcs) f.beam(1, [e.ax, e.ay, e.az], [...a], true);
          if (!e.arcs.length) f.beam(1, [e.ax, e.ay, e.az], [e.bx, e.by, e.bz], false);
        } else f.beam(e.weapon, [e.ax, e.ay, e.az], [e.bx, e.by, e.bz], e.hit);
        f.flash(e.ax, e.ay, e.az, c, [1.3, 1.8, 2.2, 5][e.weapon], 0.09);
        this.kick = Math.max(this.kick, [0.05, 0.08, 0.22, 1][e.weapon]);
        if (e.weapon === 3) this.addShake(0.35);
        if (e.weapon > 1 && e.hit) {
          f.ring(e.bx, e.by, e.bz, c, e.weapon === 3 ? 13 : 7, 0.4);
          f.flash(e.bx, e.by, e.bz, c, e.weapon === 3 ? 15 : 6, 0.2);
          this.light(e.bx, e.by, e.bz, c, e.weapon === 3 ? 9 : 4);
        }
        break;
      }
      case 'hit':
        f.burst(e.x, e.y, e.z, e.shielded ? WHITE : e.crit ? GOLD : BEAM[e.weapon], e.crit ? 9 : e.dmg > 40 ? 7 : 3, 11, 0.5, 0.35);
        break;
      case 'kill': {
        const big = e.r > 2,
          k = e.type === 'core' ? 6 : 1;
        f.flash(e.x, e.y, e.z, WHITE, e.r * 3.6 * k, 0.16);
        f.flash(e.x, e.y, e.z, RED, e.r * 6.5 * k, 0.34);
        f.ring(e.x, e.y, e.z, e.crit ? GOLD : RED, e.r * 6 * k, 0.5);
        f.burst(e.x, e.y, e.z, RED, big ? 26 : 13, 15, 0.8, 0.8);
        f.burst(e.x, e.y, e.z, GOLD, big ? 12 : 5, 22, 0.45, 0.6);
        f.gibs(e.x, e.y, e.z, big ? 16 : e.r > 1.2 ? 9 : 5, e.r, sp);
        this.light(e.x, e.y, e.z, RED, big ? 9 : 5);
        const d = Math.max(0, 1 - (e.z - s.ship.z) / 80);
        this.addShake((big ? 0.42 : 0.2) * d + (k > 1 ? 1 : 0));
        break;
      }
      case 'cellLost':
        f.burst(e.x, e.y, e.z, GOLD, 22, 9, 0.8, 1);
        f.ring(e.x, e.y, e.z, GOLD, 6, 0.7);
        break;
      case 'cellHurt':
        f.ring(e.x, e.y, e.z, GOLD, 5, 0.5);
        break;
      case 'pickup': {
        const c = e.kind === 'energy' ? CYAN : GREEN;
        f.ring(e.x, e.y, e.z, c, 4, 0.3);
        f.burst(e.x, e.y, e.z, c, 7, 7, 0.4, 0.4);
        break;
      }
      case 'rescue':
        f.ring(e.x, e.y, e.z, GOLD, 16, 0.9);
        f.burst(e.x, e.y, e.z, GOLD, 36, 12, 0.7, 1.2);
        this.light(e.x, e.y, e.z, GOLD, 7);
        break;
      case 'shipHit':
        this.redness = 1;
        this.addShake(0.75);
        f.burst(e.x, e.y, s.ship.z + 1, C('#ff8a4a'), 18, 12, 0.5, 0.5);
        break;
      case 'surge':
        f.ring(s.ship.x, s.ship.y, s.ship.z + 10, C('#2f8fb0'), 26, 0.7);
        this.addShake(0.3);
        break;
      case 'gate':
        f.ring(s.ship.x, s.ship.y, s.ship.z + 6, GREEN, 14, 0.5);
        break;
      case 'bandHit':
        this.addShake(0.4);
        break;
      case 'zap':
        this.white = 0.35;
        f.burst(s.ship.x, s.ship.y, s.ship.z + 1, BOLT, 26, 16, 0.5, 0.5);
        break;
      case 'blink':
        f.flash(e.x, e.y, e.z, BOLT, 7, 0.25);
        f.ring(e.x, e.y, e.z, CYAN, 7, 0.35);
        break;
      case 'relink':
        this.addShake(0.15);
        break;
      case 'dash':
        this.kick = 1;
        break;
      case 'phase':
        this.addShake(1);
        f.ring(0, 1, this.L.bossStop + this.L.bossAhead - 6, RED, 60, 1.4);
        break;
      case 'bossIn':
        this.addShake(0.8);
        break;
      case 'bossDying':
        this.addShake(1);
        this.white = 0.7;
        break;
    }
  }
  addShake(k: number) {
    this.shake = Math.min(1, this.shake + k * (this.calm ? 0.25 : 1));
  }
  private light(x: number, y: number, z: number, c: THREE.Color, k: number) {
    this.boom = { x, y, z, k, c };
  }

  /** Hangs a weapon module under the ship. */
  equip(weapon: number, level: number) {
    const k = weapon + ':' + level;
    if (k === this.moduleKey) return;
    this.moduleKey = k;
    if (this.module) dropEmitter(this.module);
    this.module = buildEmitter(weapon, level);
    this.ship.mount.add(this.module.group);
  }
  /** The ship leaves the hangar. The mission waits until `departing` is false. */
  depart() {
    if (this.docked) this.leaving = 0;
    this.docked = false;
  }
  get departing() {
    return this.leaving >= 0;
  }
  /** Straight to the mission. */
  arrive() {
    this.leaving = -1;
    this.docked = false;
    this.menu = 0;
  }
  private dock(dt: number) {
    if (this.leaving >= 0) {
      this.leaving += dt / (this.calm ? 0.25 : 0.85);
      if (this.leaving >= 1) {
        this.leaving = -1;
        this.white = this.calm ? 0 : 0.9;
        this.menu = 1;
        return false;
      }
    } else if (!this.docked) return false;
    const away = Math.max(0, this.leaving);
    this.base.scene = this.lobby.scene;
    this.over.enabled = false;
    if (this.module) for (const [o, v] of this.module.spin) o.rotateZ(v * dt);
    this.lobby.render(this.ship, this.cam, dt, this.t, this.calm, away, this.size.h * this.renderer.getPixelRatio());
    const lu = this.lens.uniforms;
    this.white = Math.max(0, this.white - dt * 1.6);
    lu.hurt.value = lu.o2.value = lu.vis.value = lu.foc.value = 0;
    lu.rush.value = this.calm ? 0 : away * away;
    lu.white.value = this.white + (this.calm ? 0 : Math.max(0, away - 0.8) * 4);
    this.comp.render();
    return true;
  }
  render(s: State, alpha: number, dt: number, fire: boolean, surge: number) {
    this.resize();
    this.t += dt;
    if (this.dock(dt)) return;
    if (this.base.scene !== this.scene) {
      this.base.scene = this.scene;
      this.scene.add(this.ship.group);
      this.ship.group.visible = true;
      this.ship.group.scale.setScalar(1);
    }
    this.equip(s.weapon, s.mods.arms[s.weapon]);
    if (this.module) for (const [o, v] of this.module.spin) o.rotateZ(v * dt * (fire ? 6 : 1));
    if (s.level !== this.level) {
      this.enter(s.level);
      this.lookAt = s.section;
    }
    const secs = this.L.sections,
      hall = secs[sectionAt(this.L, s.ship.z)].flow === 'hall',
      skin = this.L.id === 'skin',
      brain = this.L.id === 'brain';
    const L = (a: number, b: number) => a + (b - a) * alpha,
      p = s.ship,
      live = s.outcome === 'playing' ? 1 : 0;
    this.z = live ? L(p.pz, p.z) : p.z;
    const sx = L(p.px, p.x),
      sy = L(p.py, p.y),
      Z = this.z,
      bossZ = this.L.bossStop + this.L.bossAhead,
      radiusAt = (q: number) => radiusOf(this.L, q);
    G.uT.value = this.t;
    this.shot = live && s.vision > 0 && !s.boss?.dying ? trace(s) : null;
    this.seer.update(dt, this.shot, Z, this.size.h * this.renderer.getPixelRatio());
    this.over.enabled = this.seer.open > 0;
    const beat = 0.14 + 0.1 * Math.sin(this.t * 9),
      inBeam = new Set<object>(this.shot ? [...this.shot.tumor.map(h => h.foe), ...this.shot.healthy.map(h => h.cell)] : []);
    G.uS.value = Z;
    G.uBend.value = s.bend;
    const R = radiusAt(Z);
    // palette
    this.lookAt += (s.section - this.lookAt) * Math.min(1, dt * 0.9);
    const i = Math.max(0, Math.min(secs.length - 2, Math.floor(this.lookAt))),
      k = this.lookAt - i,
      A = LOOKS[secs[i].look],
      B = LOOKS[secs[Math.min(i + 1, secs.length - 1)].look],
      mx = (n: 'colA' | 'colB' | 'colV' | 'colR' | 'fogA' | 'fogB' | 'amb' | 'l1' | 'l2', to: THREE.Color) => to.set(A[n]).lerp(C(B[n]), k),
      u = this.wallM.uniforms;
    mx('colA', u.colA.value);
    mx('colB', u.colB.value);
    mx('colV', u.colV.value);
    mx('colR', u.colR.value).multiplyScalar(0.25);
    mx('fogA', G.fogA.value);
    mx('fogB', G.fogB.value);
    mx('amb', G.amb.value);
    mx('l1', this.mix.l1);
    mx('l2', this.mix.l2);
    G.fogD.value = A.d + (B.d - A.d) * k;
    u.gl.value = A.glow + (B.glow - A.glow) * k;
    u.colG.value.copy(u.colV.value);
    const cells = A.cells + (B.cells - A.cells) * k;
    const dark = s.boss?.phase === 3 ? s.boss.squeeze : 0;
    if (dark) {
      G.fogB.value.lerp(C('#ff3a5a'), dark * 0.6);
      G.amb.value.lerp(C('#3a1030'), dark * 0.6);
    }
    if (s.boss?.dying) {
      const w = Math.min(1, s.boss.dying / 4);
      G.fogB.value.lerp(C('#fff0d8'), w);
      G.amb.value.lerp(C('#c8b0a0'), w);
    }
    const [fx, fy] = bendAt(Z, 120, s.bend);
    G.sun.value.set(fx, fy, -120).normalize();
    if (s.boss) G.sun.value.set(-0.25, 0.5, -1).normalize();
    this.far.position.set(...((s.boss ? [-24, 44, -95] : [fx * 1.05, fy * 1.05, -128]) as [number, number, number]));
    (this.far.material as THREE.SpriteMaterial).color.copy(G.fogB.value).multiplyScalar(s.boss ? 0.5 : 0.75);
    this.far.scale.setScalar(s.boss ? 70 : R * 3.4);
    // lights pass by with the walls
    const set = (n: number, x: number, y: number, z: number, c: THREE.Color, q: number, r: number) => {
      const [bx, by] = bendAt(Z, z, s.bend);
      G.Lp.value[n].set(x + bx, y + by, -z);
      G.Lc.value[n].set(c.r * q, c.g * q, c.b * q);
      G.Lr.value[n] = r;
    };
    if (hall && Z > secs[s.section].from + 40) {
      const q = bossZ - Z;
      set(0, -30, 38, q + 25, this.mix.l1, 4.5, 38);
      set(1, 0, 4, q - 13, this.mix.l2, 4 + (s.boss?.open ?? 0) * 4, 15);
      set(2, 30, -16, q - 8, skin ? C('#ff9a3a') : C('#3a68ff'), 3, 24);
      set(3, -26, -14, q - 20, skin ? C('#48c868') : brain ? C('#6a4cff') : C('#25b0a8'), 3, 20);
    } else
      for (let n = 0; n < 4; n++) {
        const z = ((((n * 42 - Z) % 168) + 168) % 168) - 14,
          a = n * 2.4 + Math.floor((Z + z) / 168) * 1.7,
          fade = Math.min(1, (z + 14) / 14, (154 - z) / 40);
        set(n, Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6, z, n % 2 ? this.mix.l2 : this.mix.l1, 3.6 * fade, R * 0.95);
      }
    set(4, sx * 0.8, sy + 4, -3, C('#ffe0d0'), 1.5 + (surge > 0 ? 1.5 : 0), 10);
    this.boom.k *= Math.exp(-7 * dt);
    set(5, this.boom.x, this.boom.y, this.boom.z - Z - 2, this.boom.c, this.boom.k, 11);
    // vessel
    const snap = Math.floor(Z / STEP) * STEP;
    if (snap !== this.wallAt || this.menu > 0.002) {
      this.wallAt = this.menu > 0.002 ? -1 : snap;
      const P = this.wall.geometry.attributes.position.array as Float32Array,
        N = this.wall.geometry.attributes.normal.array as Float32Array;
      let q = 0;
      for (let r = 0; r <= RINGS; r++) {
        const g = r < 80 ? r : 80 + (r - 80) * 1.0,
          z = snap - 95 * this.menu - 20 + g * STEP * (1 + 0.5 * this.menu),
          end = z > bossZ - 5 ? Math.sqrt(Math.max(0, 1 - ((z - bossZ + 5) / 48) ** 2)) : 1,
          rad = Math.max(0.01, (radiusAt(z) + 1) * end),
          slope =
            Math.max(0.01, (radiusAt(z + 1) + 1) * (z + 1 > bossZ - 5 ? Math.sqrt(Math.max(0, 1 - ((z + 1 - bossZ + 5) / 48) ** 2)) : 1)) -
            rad;
        for (let a = 0; a <= AROUND; a++, q += 3) {
          const t = (a / AROUND) * 6.28318530718,
            c = Math.cos(t),
            d = Math.sin(t);
          P[q] = c * rad;
          P[q + 1] = d * rad * (rad > 30 ? 0.8 : 1);
          P[q + 2] = -z;
          const l = Math.hypot(1, slope);
          N[q] = -c / l;
          N[q + 1] = -d / l;
          N[q + 2] = -slope / l;
        }
      }
      this.wall.geometry.attributes.position.needsUpdate = true;
      this.wall.geometry.attributes.normal.needsUpdate = true;
    }
    this.wall.position.z = Z;
    u.scroll.value = 0;
    u.dA.value = 2.6 + Math.max(0, R - 20) * 0.06;
    u.cF.value = 0.3 - Math.min(1, Math.max(0, R - 14) / 20) * 0.12;
    u.cA.value = 0.3 + Math.min(1, Math.max(0, R - 14) / 12) * 0.35;
    u.cA.value *= cells;
    if (skin) u.cF.value *= 0.62;
    // instanced life
    for (const n in this.pools) this.pools[n].m.count = 0;
    const T = this.t,
      span = 170;
    for (const d of this.decor) {
      const z = ((((d.z + d.v * T - Z) % span) + span) % span) - 12 - 75 * this.menu,
        w = Z + z;
      const r = d.r * radiusAt(w) * 0.92,
        a = d.a + Math.sin(T * 0.2 + d.p) * 0.15;
      if (hall && r < 17) continue;
      if (skin && d.p > 4) continue;
      this.put(
        skin ? 'flake' : brain ? 'spark' : 'rbc',
        Math.cos(a) * r,
        Math.sin(a) * r,
        w,
        d.s * (R > 18 ? 1.25 : 1) * (skin ? 0.62 : brain ? 0.5 + 0.35 * Math.sin(T * 3 + d.p * 5) : 1),
        d.p,
        0,
        0,
        undefined,
        T * d.w + d.p,
        d.p * 2,
        T * d.w * 0.6,
      );
    }
    const domes = skin ? 0.75 * (hall ? 0 : 1) : brain ? 0 : Math.max(0, 1 - Math.abs(this.lookAt - 1) * 1.6);
    if (domes > 0.02)
      for (const b of this.bubbles) {
        const z = ((((b.z - Z) % 190) + 190) % 190) - 14,
          w = Z + z,
          r = radiusAt(w);
        if (skin && b.k < 0.94) continue;
        this.put('bub', Math.cos(b.a) * r * b.k, Math.sin(b.a) * r * b.k, w, r * b.s * domes * (1 + 0.07 * Math.sin(T * 1.1 + b.a)), b.a);
      }
    if (brain && !hall)
      this.bubbles.forEach((b, n) => {
        if (n % 3) return;
        const z = ((((b.z - Z) % 190) + 190) % 190) - 14,
          w = Z + z,
          r = radiusAt(w);
        this.put(
          'neuron',
          Math.cos(b.a) * r * 1.03,
          Math.sin(b.a) * r * 1.03,
          w,
          r * b.s * 0.7,
          b.a,
          0,
          0,
          undefined,
          Math.sin(b.a) * 1.57,
          -Math.cos(b.a) * 1.57,
        );
      });
    this.strands.forEach((m, n) => {
      const z = ((((n * 23 - Z) % 184) + 184) % 184) - 14,
        w = Z + z,
        r = radiusAt(w);
      m.visible = !hall;
      m.position.set(0, 0, -z);
      const thin = m.userData.thin as number;
      m.scale.set(r, r, r * thin);
    });
    const mu = (this.motes.material as THREE.ShaderMaterial).uniforms;
    mu.R.value = Math.min(R, 26);
    if (s.boss) mu.wind.value += dt * 30 * s.boss.breath;
    (mu.c.value as THREE.Color).copy(this.mix.l1);
    this.bolts.begin();
    // creatures
    const E = (o: { x: number; y: number; z: number; px: number; py: number; pz: number }): [number, number, number] =>
      live ? [L(o.px, o.x), L(o.py, o.y), L(o.pz, o.z)] : [o.x, o.y, o.z];
    for (const f of s.foes) {
      const [x, y, z] = E(f),
        asleep = f.mode === 'down',
        glow = Math.max(f.flash, inBeam.has(f) ? beat : 0);
      if (f.type === 'core') continue;
      if (f.type === 'node' || f.type === 'clot') {
        this.put(f.type, x, y, z, f.r * (asleep ? 0.8 : 1), f.seed, glow, 0, asleep ? ASLEEP : undefined);
        continue;
      }
      if (f.type === 'echo') {
        this.put('echo', x, y, z, f.r * Math.min(1, f.t * 4) * 1.15, f.seed, glow, 0, undefined, 0, 0, 0.08 * Math.sin(T * 0.9));
        continue;
      }
      const winding = f.mode === 'warn',
        warn = winding ? 0.5 + 0.5 * Math.sin(T * 26) : 0,
        size = f.r * 1.12 * Math.min(1, f.t * 2.5) * (winding ? 1.12 : asleep ? 0.75 : 1) * (1 + f.flash * 0.12);
      const [bx, by] = bendAt(Z, z - Z, s.bend),
        away = f.mode === 'flee' ? Math.PI : 0,
        yaw = Math.atan2(sx - x - bx, Math.max(4, z - Z)) + away,
        pitch = -Math.atan2(sy - y - by, Math.max(4, z - Z)),
        spin = f.mode === 'lunge' ? T * 9 : asleep ? 0 : Math.sin(T + f.seed * 9) * 0.25;
      this.put('foe', x, y, z, size, f.seed, glow, warn, asleep ? ASLEEP : TINTS[f.type], pitch, yaw, spin);
      if (!asleep) this.put('eye', x, y, z, size, f.seed, 0, warn, undefined, pitch, yaw, spin);
      if (f.type === 'crust') this.put('shell', x, y, z, size * 1.12, f.seed, glow, warn, undefined, pitch, yaw, spin);
      if (f.mode === 'flee' && Math.random() < 0.6)
        this.fx.add({ x: x + (Math.random() - 0.5), y: y + (Math.random() - 0.5), z, span: 0.6, s0: 1.1, r: SEED.r, g: SEED.g, b: SEED.b });
    }
    this.drawLinks(s);
    this.drawBars(s, Z);
    for (const c of s.cells) {
      const w = 1 - c.hp / 60,
        aimed = inBeam.has(c) ? beat * 2 : 0,
        tint = [-0.1 * w + aimed * 2, -0.55 * w - aimed, -0.6 * w - aimed],
        bob = Math.sin(T * 1.6 + c.id) * 0.12;
      this.put('nuc', c.x, c.y + bob, c.z, c.r * 1.2, c.id * 0.31, c.flash, 0, tint);
      this.put('mem', c.x, c.y + bob, c.z, c.r * 1.2 * (1 + c.flash * 0.1), c.id * 0.31, c.flash, 0, tint);
    }
    for (const o of s.orbs) {
      const [x, y, z] = E(o);
      this.put('orb', x, y, z, o.r, o.id * 0.17, 0, 1, undefined, T * 5, T * 3);
    }
    for (const o of s.pickups) {
      const [x, y, z] = E(o);
      this.put(o.kind === 'energy' ? 'o2' : 'fix', x, y, z, o.kind === 'energy' ? 1.15 : 1, 0, 0, 0, undefined, 0, T * 2.4 + o.id, 0.3);
    }
    for (const n in this.pools) {
      const q = this.pools[n];
      if (!q.m.count) {
        q.m.visible = false;
        continue;
      }
      q.m.visible = true;
      q.m.instanceMatrix.needsUpdate = true;
      for (const a of ['aFx', 'aTint', 'aSeed']) q.m.geometry.attributes[a].needsUpdate = true;
    }
    // valves: skin stretched between the wall and the moving hole
    this.bolts.end();
    this.valves.forEach((m, n) => {
      const v = s.valves[n];
      m.visible = !!v;
      if (!v) return;
      m.position.set(0, 0, Z - v.z);
      const P = m.geometry.attributes.position,
        N = m.geometry.attributes.normal;
      for (let q = 0; q < P.count; q++) {
        const c = q % 65,
          r = Math.floor(q / 65) / 9,
          a = (c / 64) * 6.28318,
          w = v.hr * (1 + 0.05 * Math.sin(a * 6 + T * 3)),
          ix = v.hx + Math.cos(a) * w,
          iy = v.hy + Math.sin(a) * w,
          ox = Math.cos(a) * (v.r + 3),
          oy = Math.sin(a) * (v.r + 3),
          e = r;
        P.setXYZ(q, ix + (ox - ix) * e, iy + (oy - iy) * e, 2.6 * Math.sin(r * 3.1) * (1 + 0.25 * Math.sin(a * 9)));
        N.setXYZ(q, -Math.cos(a) * Math.cos(r * 3.1) * 0.6, -Math.sin(a) * Math.cos(r * 3.1) * 0.6, 0.8);
      }
      P.needsUpdate = true;
      N.needsUpdate = true;
    });
    this.bands.forEach((m, n) => {
      const b = s.bands[n];
      m.visible = !!b;
      if (!b) return;
      const spoke = b.axis === 'spoke',
        k = (m.material as THREE.ShaderMaterial).uniforms.k;
      k.value = b.t < 0 ? 0.5 : spoke ? (b.t < b.len ? 1.62 + 0.05 * Math.sin(T * 30) : 2) : 1 + Math.min(1, b.t * 2.4);
      m.position.set(b.axis === 'x' ? b.pos : 0, b.axis === 'y' ? b.pos : spoke ? 1 : 0, -1.5);
      m.rotation.z = b.axis === 'x' ? 0 : spoke ? b.pos - Math.PI / 2 : Math.PI / 2;
      m.scale.set(b.half * 2 * (spoke ? 1.2 : 1), 60, 1);
    });
    this.drawBoss(s, Z, bossZ, dt, hall);
    // ship
    const g = this.ship.group,
      focus = s.focusing ? 1 : 0;
    this.roll += (-p.vx * 0.034 - this.roll) * Math.min(1, dt * 9);
    g.visible = !(p.inv > 0 && s.stats.hits > 0 && Math.sin(T * 45) > 0.4 && s.outcome === 'playing') && !(s.outcome === 'lost');
    g.position.set(sx, sy, 0);
    g.rotation.set(
      p.vy * 0.018 + s.ay * 0.35,
      -s.ax * 0.42 - p.vx * 0.008,
      this.roll + (p.dash > 0 ? Math.sign(p.dx || 1) * -(1 - p.dash / 14) * 6.283 : 0),
    );
    g.scale.setScalar(0.86);
    for (const m of this.ship.trails) m.scale.set(1, (p.dash > 0 ? 5 : 1.7 + s.speed * 0.035) * (0.9 + Math.random() * 0.2), 1);
    const ch = s.charge / 42;
    this.ship.charge.scale.setScalar(1 + ch * 4.5 + (fire ? 0.3 : 0));
    (this.ship.charge.material as THREE.MeshBasicMaterial).color.copy(BEAM[s.weapon]).multiplyScalar(2.2 + ch * 2);
    if (s.charge > 0 && Math.random() < 0.6) {
      const a = Math.random() * 6.28;
      this.fx.add({
        x: sx + Math.cos(a) * 2.4,
        y: sy + Math.sin(a) * 2.4,
        z: Z + 2.6,
        vx: -Math.cos(a) * 9,
        vy: -Math.sin(a) * 9,
        vz: s.speed,
        span: 0.25,
        s0: 0.5,
        r: 0.8,
        g: 0.5,
        b: 1.2,
        drag: 0,
      });
    }
    if (surge > 0 && Math.random() < 0.8)
      this.fx.add({ x: sx + (Math.random() - 0.5) * 3, y: sy + (Math.random() - 0.5) * 1, z: Z, span: 0.5, s0: 0.5, r: 0.3, g: 1, b: 1.3 });
    this.drawCrew(s, alpha, dt, Z);
    // camera
    const m = this.menu,
      stick = s.stick ? 1 - m : 0, // with a stick the camera swings, so the reticle stays in the middle
      cx = sx * CAM_FOLLOW - stick * s.ax * ORBIT.x,
      cy = sy * CAM_FOLLOW + CAM_UP - stick * s.ay * ORBIT.y;
    this.kick *= Math.exp(-6 * dt);
    this.shake = Math.max(0, this.shake - dt * 1.7);
    this.cam.position.set(cx, cy, CAM_BACK);
    this.cam.rotation.set(0, 0, 0);
    if (stick) this.cam.lookAt(cx + s.ax * stick, cy + s.ay * stick, CAM_BACK - 1);
    const rush = p.dash > 0 ? 1 : Math.max(0, (s.speed - 32) / 14);
    this.cam.fov = 62;
    if (m > 0.001) {
      const e = m * m * (3 - 2 * m),
        a = 2.5 + Math.sin(T * 0.23) * 0.12,
        side = innerWidth > innerHeight ? 1 : 0;
      const mp = V(sx + Math.sin(a) * 9.5, sy + 1.9 + Math.sin(T * 0.3) * 0.4, Math.cos(a) * 9.5);
      this.cam.position.lerp(mp, e);
      const look = V(sx * (1 - e), 0, 0)
        .lerp(V(sx, sy, 0), e)
        .lerp(V(cx, cy, -40), 1 - e);
      this.cam.lookAt(look);
      if (e > 0.5) this.cam.translateX(-2.3 * side * e);
      this.cam.fov = 62 - 14 * e + (innerWidth < innerHeight ? 22 * e : 0);
    }
    const q = this.shake * this.shake * (s.boss?.dying ? 0.5 : 0.9);
    this.cam.position.x += q * Math.sin(T * 61) * 0.7;
    this.cam.position.y += q * Math.sin(T * 53 + 1) * 0.7;
    this.cam.rotation.z += -this.roll * 0.05 * (1 - m) + q * Math.sin(T * 47) * 0.03;
    this.cam.position.z += this.kick * 0.25;
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    this.redness = Math.max(0, this.redness - dt * 2.2);
    this.white = Math.max(0, this.white - dt * 1.6);
    const lu = this.lens.uniforms;
    lu.hurt.value = this.redness + (p.hull < 30 && live && m < 0.5 ? 0.25 + 0.15 * Math.sin(T * 6) : 0);
    lu.white.value = this.white + (live && s.boss?.dying ? Math.max(0, s.boss.dying - 3) * 0.55 : 0);
    lu.rush.value += ((this.calm ? 0 : Math.min(1, rush) * (p.dash > 0 ? 0.9 : 0.4)) - lu.rush.value) * Math.min(1, dt * 6);
    lu.o2.value = surge > 0 ? 1 : 0;
    lu.vis.value = this.seer.open;
    lu.foc.value += (focus - lu.foc.value) * Math.min(1, dt * 10);
    this.fx.update(dt, Z, 0);
    this.comp.render();
  }
  /** Threads between linked enemies: shoot them all down before one wakes. */
  private drawLinks(s: State) {
    const groups = new Map<number, State['foes']>();
    for (const f of s.foes) if (f.link >= 0 && f.hp > 0) groups.set(f.link, [...(groups.get(f.link) ?? []), f]);
    for (const g of groups.values())
      g.forEach((a, i) => {
        const b = g[(i + 1) % g.length];
        if (a === b || (g.length === 2 && i)) return;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          alive = Number(a.mode !== 'down') + Number(b.mode !== 'down');
        this.bolts.put(
          (a.x + b.x) / 2,
          (a.y + b.y) / 2,
          this.z - (a.z + b.z) / 2,
          Math.atan2(dy, dx),
          Math.hypot(dx, dy),
          1,
          LINK,
          0.25 + 0.35 * alive,
        );
      });
  }
  /** Hairs are solid. Bolts flash on and off, or turn. */
  private drawBars(s: State, Z: number) {
    for (const b of s.bars) {
      const x = Math.sin(b.ang) * b.off,
        y = -Math.cos(b.ang) * b.off;
      if (b.kind === 'hair') {
        this.put('hair', x, y, b.z, 1, b.id * 0.37, 0, 0, undefined, 0, 0, b.ang);
        continue;
      }
      this.bolts.put(x, y, Z - b.z, b.ang, 72, b.on ? 2.4 : 1.1, BOLT, b.on ? 0.85 : 0.2);
    }
  }
  private wings: { ship: Ship; gun: Emitter | null; key: string; x: number; y: number }[] = [];
  /** Teammates. Their places are partly guessed, so a correction is eased in instead of shown as a jump. */
  private drawCrew(s: State, alpha: number, dt: number, Z: number) {
    const crew = s.outcome === 'playing' ? s.crew : null;
    crew?.forEach((m, n) => {
      const w = (this.wings[n] ??= { ship: buildShip(), gun: null, key: '', x: m.ship.x, y: m.ship.y }),
        g = w.ship.group,
        q = m.ship,
        key = `${m.weapon}:${m.mods.arms[m.weapon]}`;
      if (!g.parent) this.scene.add(g);
      g.visible = n !== s.hand;
      if (!g.visible) return;
      if (w.key !== key) {
        if (w.gun) dropEmitter(w.gun);
        w.key = key;
        w.ship.mount.add((w.gun = buildEmitter(m.weapon, m.mods.arms[m.weapon])).group);
        w.ship.paint(n % 4, ['#59c8ff', '#ffd257', '#5dffb0', '#ff7ad1'][n]);
      }
      const k = Math.min(1, dt * 14);
      w.x += (q.px + (q.x - q.px) * alpha - w.x) * k;
      w.y += (q.py + (q.y - q.py) * alpha - w.y) * k;
      g.position.set(w.x, w.y, 0);
      g.scale.setScalar(0.86);
      if (q.down) {
        g.rotation.set(0.5 + 0.2 * Math.sin(this.t * 1.3), this.t * 0.4, 0.6 * Math.sin(this.t));
        if (Math.random() < 0.3) this.fx.ring(q.x, q.y, Z, q.down > 0.01 ? GOLD : RED, 5, 0.6);
      } else g.rotation.set(q.vy * 0.018 + m.ay * 0.35, -m.ax * 0.42, -q.vx * 0.034);
      for (const t of w.ship.trails) t.scale.set(1, q.down ? 0.01 : q.dash > 0 ? 5 : 2.6, 1);
    });
    for (let n = crew?.length ?? 0; n < this.wings.length; n++) this.wings[n].ship.group.visible = false;
  }
  private drawBoss(s: State, Z: number, bossZ: number, dt: number, on: boolean) {
    const kind = this.L.boss,
      die = s.boss?.dying ?? 0,
      T = this.t;
    for (const [k, b] of Object.entries(this.bosses)) b.group.visible = on && k === kind;
    if (!on) return;
    const b = this.bosses[kind];
    b.group.position.set(0, 1, Z - bossZ);
    b.group.scale.setScalar(die ? Math.max(0.01, 1 - Math.max(0, die - 2.6) * 0.7) * (1 + 0.03 * Math.sin(T * 60)) : 1);
    b.pose(s, T, dt, die);
    if (die && Math.random() < 0.35) {
      const x = (Math.random() - 0.5) * 22,
        y = (Math.random() - 0.5) * 18;
      this.fx.flash(x, y, bossZ - 8, C('#ffb070'), 14, 0.3);
      this.fx.ring(x, y, bossZ - 8, RED, 14, 0.5);
      this.fx.burst(x, y, bossZ - 8, GOLD, 10, 20, 1, 0.8);
      this.fx.gibs(x, y, bossZ - 8, 3, 3, 0);
      this.addShake(0.15);
    }
    if (kind === 'tide' && s.boss && !die && s.boss.breath > 0 && Math.random() < 0.5) {
      const a = Math.random() * 6.28;
      this.fx.add({
        x: Math.cos(a) * 20,
        y: Math.sin(a) * 14,
        z: Z + 12,
        vx: -Math.cos(a) * 12,
        vy: -Math.sin(a) * 8,
        vz: 28,
        span: 1.4,
        s0: 0.5,
        s1: 0.2,
        r: 0.4,
        g: 0.9,
        b: 0.8,
        drag: 0,
      });
    }
  }
  /** Repaints the shared materials when another organ is entered. */
  private enter(level: number) {
    this.level = level;
    this.L = levelAt(level);
    this.wallAt = -1e9;
    const o = ORGANS[this.L.id] ?? ORGANS.skin;
    const paint = (m: THREE.ShaderMaterial, c: Record<string, string>) => {
      for (const k in c) (m.uniforms[k].value as THREE.Color).set(c[k]);
    };
    for (const n of ['rbc', 'flake', 'spark']) paint(this.pools[n].m.material as THREE.ShaderMaterial, { colA: o.floatA, colB: o.floatB });
    for (const n of ['bub', 'neuron'])
      paint(this.pools[n].m.material as THREE.ShaderMaterial, { colA: o.knobA, colB: o.knobB, colV: o.knobV });
    const cord = this.strands[0].material as THREE.ShaderMaterial;
    paint(cord, { colA: o.cordA, colB: o.cordB, colV: o.cordV, colG: o.cordV });
    cord.uniforms.gl.value = o.cordGlow;
    this.strands.forEach(m => {
      m.userData.thin = o.cordThin;
    });
    this.key.color.set(o.key);
  }
}
