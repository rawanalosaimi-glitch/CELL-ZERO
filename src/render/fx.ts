/** Beams, sparks, shockwaves and flying pieces. Positions are in mission space (z = distance flown). */
import * as THREE from 'three';
import { BENDGLSL, flesh, G } from './flesh';
import { C, ico, TUMOR } from './models';

const MAX = 900;
interface P {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  span: number;
  s0: number;
  s1: number;
  r: number;
  g: number;
  b: number;
  kind: number;
  drag: number;
}
export interface Fx {
  points: THREE.Points;
  add(p: Partial<P>): void;
  burst(x: number, y: number, z: number, color: THREE.Color, n: number, speed: number, size: number, span: number): void;
  flash(x: number, y: number, z: number, color: THREE.Color, size: number, span: number): void;
  ring(x: number, y: number, z: number, color: THREE.Color, size: number, span: number): void;
  beam(w: number, a: number[], b: number[], hit: boolean): void;
  gibs(x: number, y: number, z: number, n: number, r: number, carry: number): void;
  update(dt: number, shipZ: number, follow: number): void;
  objects: THREE.Object3D[];
  clear(): void;
}
export const BEAM = [C('#7ff0ff'), C('#ffd257'), C('#5aa6ff'), C('#c08aff')];
export function createFx(): Fx {
  const ps: P[] = Array.from({ length: MAX }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    span: 1,
    s0: 1,
    s1: 0,
    r: 1,
    g: 1,
    b: 1,
    kind: 0,
    drag: 1,
  }));
  let head = 0;
  const geo = new THREE.BufferGeometry(),
    pos = new Float32Array(MAX * 3),
    col = new Float32Array(MAX * 3),
    dat = new Float32Array(MAX * 2);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aD', new THREE.BufferAttribute(dat, 2));
  const uH = { value: 800 };
  const points = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { ...G, uH },
      vertexShader:
        BENDGLSL +
        'uniform float uH;attribute vec3 aCol;attribute vec2 aD;varying vec3 c;varying float k;void main(){c=aCol;k=aD.y;vec4 m=viewMatrix*vec4(bendW(position),1.);gl_Position=projectionMatrix*m;gl_PointSize=min(aD.x*uH*projectionMatrix[1][1]*.5/max(.5,-m.z),uH*1.4);if(aD.x<=0.)gl_Position=vec4(9.,9.,9.,1.);}',
      fragmentShader:
        'varying vec3 c;varying float k;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p),a;if(k<.5){a=max(0.,1.-r);a=a*a*a*1.6;}else if(k<1.5){a=1.-smoothstep(0.,.12,abs(r-.84))+.12*(1.-smoothstep(.2,1.,r))*step(r,.84);}else{float s=max(0.,1.-abs(p.x)*9.)*max(0.,1.-abs(p.y))+max(0.,1.-abs(p.y)*9.)*max(0.,1.-abs(p.x));a=max(0.,1.-r);a=a*a*2.+s*.9;}if(a<.004)discard;gl_FragColor=vec4(c*a,1.);}',
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 5;
  points.onBeforeRender = r => {
    uH.value = r.getDrawingBufferSize(new THREE.Vector2()).y;
  };
  const add = (q: Partial<P>) => {
    const p = ps[head];
    head = (head + 1) % MAX;
    Object.assign(p, { vx: 0, vy: 0, vz: 0, span: 0.4, s0: 1, s1: 0, r: 1, g: 1, b: 1, kind: 0, drag: 1 }, q);
    p.life = p.span;
  };
  // beams: camera-facing ribbons that swell where the energy lands
  const SEG = 40,
    rg = new THREE.BufferGeometry(),
    rp = new Float32Array((SEG + 1) * 6),
    ri: number[] = [];
  for (let i = 0; i <= SEG; i++) {
    rp.set([i / SEG, -1, 0, i / SEG, 1, 0], i * 6);
    if (i < SEG) ri.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  rg.setIndex(ri);
  const beams = Array.from({ length: 16 }, () => {
    const m = new THREE.Mesh(
      rg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          ...G,
          A: { value: new THREE.Vector3() },
          B: { value: new THREE.Vector3() },
          c: { value: new THREE.Color() },
          W: { value: new THREE.Vector4() },
          k: { value: 1 },
        },
        vertexShader:
          BENDGLSL +
          'uniform vec3 A,B;uniform vec4 W;uniform float uT;varying vec2 u;varying float L;vec3 at(float t){vec3 p=mix(A,B,t);if(W.z>0.)p+=vec3(sin(t*37.+uT*91.)+sin(t*71.-uT*133.),cos(t*43.+uT*117.)+cos(t*83.-uT*77.),0.)*W.z*sin(t*3.14159);return (viewMatrix*vec4(bendW(p),1.)).xyz;}void main(){float t=position.x;u=vec2(t,position.y);L=length(A-B);vec3 a=at(t),b=at(min(t,.985)+.015),q=at(min(t,.985));vec3 s=normalize(cross(b-q,normalize(-a))+vec3(1e-5));float e=(t-.985)*L/3.2,w=W.x*(.6+.4*t)+W.y*exp(-e*e);gl_Position=projectionMatrix*vec4(a+s*position.y*w,1.);}',
        fragmentShader:
          'uniform vec3 c;uniform vec4 W;uniform float k,uT;varying vec2 u;varying float L;void main(){float r=min(1.,abs(u.y)),core=1.-smoothstep(.05,.34,r),halo=pow(max(0.,1.-r),2.5);float f=halo*(.8+.35*sin(u.x*L*1.4-uT*70.))+core*2.2;f*=mix(1.,1.-u.x*.72,W.w);vec3 q=mix(c,vec3(1.),core*.75);gl_FragColor=vec4(q*f*k*k*smoothstep(0.,.02,u.x),1.);}',
      }),
    );
    m.frustumCulled = false;
    m.visible = false;
    m.renderOrder = 4;
    return { m, life: 0, span: 1, a: [0, 0, 0], b: [0, 0, 0] };
  });
  let bh = 0;
  // gibs
  const GN = 110,
    gg = ico(0.5, 2),
    gm = new THREE.InstancedMesh(gg, flesh({ ...TUMOR, dF: 3, gl: 1.6, cA: 0 }), GN);
  gg.setAttribute(
    'aSeed',
    new THREE.InstancedBufferAttribute(
      Float32Array.from({ length: GN }, (_, i) => i * 0.13),
      1,
    ),
  );
  gg.setAttribute('aFx', new THREE.InstancedBufferAttribute(new Float32Array(GN * 2), 2));
  gg.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(GN * 3), 3));
  gm.frustumCulled = false;
  const gs = Array.from({ length: GN }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, s: 1, r: 0 }));
  let gh = 0;
  const o = new THREE.Object3D();
  return {
    points,
    objects: [points, gm, ...beams.map(b => b.m)],
    add,
    burst(x, y, z, c, n, speed, size, span) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283,
          u = Math.random() * 2 - 1,
          q = Math.sqrt(1 - u * u),
          v = speed * (0.25 + Math.random());
        add({
          x,
          y,
          z,
          vx: Math.cos(a) * q * v,
          vy: Math.sin(a) * q * v,
          vz: u * v,
          s0: size * (0.5 + Math.random()),
          s1: 0,
          span: span * (0.5 + Math.random() * 0.8),
          r: c.r,
          g: c.g,
          b: c.b,
          drag: 3,
        });
      }
    },
    flash(x, y, z, c, size, span) {
      add({ x, y, z, s0: size, s1: size * 0.4, span, r: c.r, g: c.g, b: c.b, kind: 2, drag: 0 });
    },
    ring(x, y, z, c, size, span) {
      add({ x, y, z, s0: size * 0.2, s1: size, span, r: c.r, g: c.g, b: c.b, kind: 1, drag: 0 });
    },
    beam(w, a, b, hit) {
      const q = beams[(bh = (bh + 1) % beams.length)],
        u = (q.m.material as THREE.ShaderMaterial).uniforms;
      q.a = a;
      q.b = b;
      q.span = q.life = [0.1, 0.12, 0.2, 0.42][w];
      (u.c.value as THREE.Color).copy(BEAM[w]);
      (u.W.value as THREE.Vector4).set(
        [0.3, 0.34, 0.2, 0.6][w],
        hit ? [0, 0.3, 1.5, 3][w] : 0,
        w === 1 ? 0.55 : w === 3 ? 0.08 : 0,
        w === 0 ? 1 : 0,
      );
      q.m.visible = true;
    },
    gibs(x, y, z, n, r, carry) {
      for (let i = 0; i < n; i++) {
        const g = gs[(gh = (gh + 1) % GN)],
          a = Math.random() * 6.283,
          v = 5 + Math.random() * 12;
        Object.assign(g, {
          x,
          y,
          z,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          vz: carry * 0.6 + (Math.random() - 0.7) * 16,
          life: 1.1,
          s: r * (0.25 + Math.random() * 0.5),
          r: Math.random() * 6,
        });
      }
    },
    update(dt, shipZ, follow) {
      for (let i = 0; i < MAX; i++) {
        const p = ps[i];
        if (p.life <= 0) {
          dat[i * 2] = 0;
          continue;
        }
        p.life -= dt;
        const d = Math.exp(-p.drag * dt);
        p.vx *= d;
        p.vy *= d;
        p.vz *= d;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt + follow * dt;
        const k = Math.max(0, p.life / p.span),
          e = p.kind === 1 ? 1 - k * k : 1 - k;
        pos[i * 3] = p.x;
        pos[i * 3 + 1] = p.y;
        pos[i * 3 + 2] = shipZ - p.z;
        const f = p.kind === 1 ? k * k : Math.min(1, k * 1.6);
        col[i * 3] = p.r * f;
        col[i * 3 + 1] = p.g * f;
        col[i * 3 + 2] = p.b * f;
        dat[i * 2] = p.life > 0 ? p.s0 + (p.s1 - p.s0) * e : 0;
        dat[i * 2 + 1] = p.kind;
      }
      for (const n of ['position', 'aCol', 'aD']) geo.attributes[n].needsUpdate = true;
      for (const q of beams) {
        if (q.life <= 0) {
          q.m.visible = false;
          continue;
        }
        q.life -= dt;
        const u = (q.m.material as THREE.ShaderMaterial).uniforms;
        q.a[2] += follow * dt;
        q.b[2] += follow * dt;
        (u.A.value as THREE.Vector3).set(q.a[0], q.a[1], shipZ - q.a[2]);
        (u.B.value as THREE.Vector3).set(q.b[0], q.b[1], shipZ - q.b[2]);
        u.k.value = Math.max(0, q.life / q.span) ** 0.5;
      }
      gs.forEach((g, i) => {
        if (g.life > 0) {
          g.life -= dt;
          g.x += g.vx * dt;
          g.y += g.vy * dt;
          g.z += g.vz * dt;
          g.r += dt * 5;
        }
        o.position.set(g.x, g.y, shipZ - g.z);
        o.rotation.set(g.r, g.r * 0.7, 0);
        o.scale.setScalar(g.life > 0 ? g.s * Math.min(1, g.life * 1.6) : 0);
        o.updateMatrix();
        gm.setMatrixAt(i, o.matrix);
      });
      gm.instanceMatrix.needsUpdate = true;
    },
    clear() {
      for (const p of ps) p.life = 0;
      for (const g of gs) g.life = 0;
      for (const b of beams) b.life = 0;
    },
  };
}
