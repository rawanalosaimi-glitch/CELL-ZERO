/** Dose Vision in the world: the beam's path before it is fired, coloured and widened by the energy it would leave at each depth. */
import * as THREE from 'three';
import { energyAt, rangeBand, rate, type Shot, type Verdict } from '../sim/beam';
import { BENDGLSL, G } from './flesh';

const N = 48;
/** Energy to colour, low to high. The same steps are used by the chart in the HUD. */
export const RAMP = ['#2b4dff', '#23c8ff', '#4dffa1', '#ffe14d', '#ff8a2b', '#ff2f4e'];
const ramp = `vec3 ramp(float e){e=clamp(e,0.,1.)*5.;${RAMP.slice(1)
  .map((_, i) => `${i < 4 ? `if(e<${i + 1}.)` : ''}return mix(R[${i}],R[${i + 1}],e-${i}.);`)
  .join('')}}`;

/** Dose Vision's three answers. */
export const VERDICT: Record<Verdict, string> = { good: '#4dffa1', check: '#ffd257', risk: '#ff3b57' };
const MARKS = 12,
  TUMOR = new THREE.Color('#c76bff'),
  HARM = new THREE.Color('#ffb02b');
/** Drawn over the finished picture, so the colours stay true to the chart. */
export class VisionPath {
  readonly scene = new THREE.Scene();
  private mesh: THREE.Mesh;
  private rings: THREE.Points;
  private u;
  private on = 0;
  private high = { value: 800 };
  constructor() {
    const SEG = 72,
      g = new THREE.BufferGeometry(),
      p = new Float32Array((SEG + 1) * 6),
      idx: number[] = [];
    for (let i = 0; i <= SEG; i++) {
      p.set([i / SEG, -1, 0, i / SEG, 1, 0], i * 6);
      if (i < SEG) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setIndex(idx);
    this.u = {
      ...G,
      A: { value: new THREE.Vector3() },
      B: { value: new THREE.Vector3() },
      E: { value: new Float32Array(N) },
      R: { value: RAMP.map(c => new THREE.Color(c)) },
      k: { value: 0 },
      cone: { value: 0 },
      V: { value: new THREE.Color() },
      band: { value: new THREE.Vector2(9, 9) },
    };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        uniforms: this.u,
        vertexShader:
          BENDGLSL +
          `uniform vec3 A,B;uniform float E[${N}],k,cone;varying vec2 u;varying float e,L;
float en(float t){float q=clamp(t,0.,1.)*${N - 1}.;int i=int(q);return mix(E[i],E[min(i+1,${N - 1})],q-float(i));}
vec3 at(float t){return (viewMatrix*vec4(bendW(mix(A,B,t)),1.)).xyz;}
void main(){float t=position.x*k;u=vec2(position.x,position.y);L=length(A-B);e=en(t);vec3 a=at(t),b=at(t+.01);vec3 s=normalize(cross(b-a,normalize(-a))+vec3(1e-5));
 float w=mix(.16+1.05*e*e,.3+t*L*.2,cone);gl_Position=projectionMatrix*vec4(a+s*position.y*w,1.);}`,
        fragmentShader: `uniform vec3 R[6];uniform float uT,k,cone;uniform vec3 V;uniform vec2 band;varying vec2 u;varying float e,L;${ramp}
void main(){float r=abs(u.y),edge=smoothstep(1.,.86,r)*smoothstep(.62,.9,r),body=(1.-r*r)*.5,d=u.x*k*L;
 float tick=smoothstep(.93,1.,cos(d*1.2566)*.5+.5)*.35,flow=.75+.25*sin(d*1.6-uT*16.);
 float f=(body*flow*1.1+edge*.95+tick)*mix(.4+.75*e,.3*(.5+e),cone)*step(.02,e)*smoothstep(0.,.08,u.x)*(1.-smoothstep(.96,1.,u.x)*.7);
 float in_=step(band.x,u.x)*step(u.x,band.y);f+=in_*(1.-r)*(.35+.4*step(.5,fract(d*1.1+u.y)));
 vec3 c=mix(ramp(e),vec3(1.),in_*.45);gl_FragColor=vec4(mix(c,V,clamp(edge*1.3,0.,.9)),clamp(f*k,0.,.92));}`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    // rings around everything the beam would touch: violet for tumor, amber for healthy cells
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MARKS * 3), 3));
    q.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(MARKS * 3), 3));
    q.setAttribute('aR', new THREE.BufferAttribute(new Float32Array(MARKS), 1));
    this.rings = new THREE.Points(
      q,
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: { ...G, uH: this.high, k: this.u.k },
        vertexShader:
          BENDGLSL +
          'uniform float uH,k;attribute vec3 aCol;attribute float aR;varying vec3 c;void main(){c=aCol;vec4 m=viewMatrix*vec4(bendW(position),1.);gl_Position=projectionMatrix*m;gl_PointSize=min(aR*(2.-k)*uH*projectionMatrix[1][1]/max(1.,-m.z),uH*.6);}',
        fragmentShader:
          'uniform float uT,k;varying vec3 c;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p),a=atan(p.y,p.x)+uT*1.5,g=smoothstep(.2,.5,abs(sin(a*2.)));float f=(1.-smoothstep(.03,.07,abs(r-.88)))*g+(1.-smoothstep(.5,.88,r))*.18;gl_FragColor=vec4(c,f*k);}',
      }),
    );
    this.rings.frustumCulled = false;
    this.scene.add(this.mesh, this.rings);
  }
  /** How open Dose Vision is, 0 to 1. */
  get open() {
    return this.on;
  }
  update(dt: number, shot: Shot | null, shipZ: number, height: number) {
    this.high.value = height;
    this.on = Math.max(0, Math.min(1, this.on + dt * (shot ? 4.5 : -6)));
    const show = this.on > 0.001;
    this.mesh.visible = show;
    if (!show) return;
    const k = 1 - this.on;
    this.u.k.value = 1 - k * k * k;
    const marks = shot
      ? [
          ...shot.healthy.map(h => [h.cell, HARM] as const),
          ...shot.tumor.filter(h => h.foe.type !== 'core').map(h => [h.foe, TUMOR] as const),
        ]
      : [];
    this.rings.geometry.setDrawRange(0, Math.min(MARKS, marks.length));
    if (!shot) return;
    const { position, aCol, aR } = this.rings.geometry.attributes as Record<string, THREE.BufferAttribute>;
    marks.slice(0, MARKS).forEach(([o, c], i) => {
      position.setXYZ(i, o.x, o.y, shipZ - o.z);
      aCol.setXYZ(i, c.r, c.g, c.b);
      aR.setX(i, o.r * 1.35);
    });
    position.needsUpdate = aCol.needsUpdate = aR.needsUpdate = true;
    const len = pathLength(shot),
      [x, y, z] = shot.from,
      [dx, dy, dz] = shot.dir;
    this.u.A.value.set(x, y, shipZ - z);
    this.u.B.value.set(x + dx * len, y + dy * len, shipZ - z - dz * len);
    const b = rangeBand(shot);
    this.u.band.value.set(b ? b[0] / len : 9, b ? b[1] / len : 9);
    this.u.V.value.set(VERDICT[rate(shot).verdict]);
    this.u.cone.value = shot.weapon === 1 ? 1 : 0;
    for (let i = 0; i < N; i++) this.u.E.value[i] = energyAt(shot, (len * i) / (N - 1));
  }
}
/** Far enough to show where each beam stops: photons run on, protons end, carbon leaves a short tail. */
export const pathLength = (s: Shot) => [90, 34, Math.min(100, s.target + 12), Math.min(100, s.target + 24)][s.weapon];
