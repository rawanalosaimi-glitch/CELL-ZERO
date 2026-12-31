/** Procedural living-tissue material. All texture detail comes from two small noise volumes computed at start-up. */
import * as THREE from 'three';
import { BEND } from '../sim/step';

const N = 64,
  CELLS = 8;
function lattice() {
  const g = new Float32Array(CELLS ** 3 * 3);
  let s = 12345;
  const r = () => ((s = Math.imul(s, 48271) >>> 0) % 65536) / 32768 - 1;
  for (let i = 0; i < g.length; i++) g[i] = r();
  return g;
}
function volume(fill: (x: number, y: number, z: number, out: number[]) => void): THREE.Data3DTexture {
  const d = new Uint16Array(N ** 3 * 4),
    o = [0, 0, 0, 0];
  let k = 0;
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        fill(((x + 0.5) / N) * CELLS, ((y + 0.5) / N) * CELLS, ((z + 0.5) / N) * CELLS, o);
        for (let c = 0; c < 4; c++) d[k++] = THREE.DataUtils.toHalfFloat(o[c]);
      }
  const t = new THREE.Data3DTexture(d, N, N, N);
  t.format = THREE.RGBAFormat;
  t.type = THREE.HalfFloatType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
/** value + gradient of tiling gradient noise */
function noiseVolume() {
  const G = lattice(),
    at = (x: number, y: number, z: number) => (((z & 7) * CELLS + (y & 7)) * CELLS + (x & 7)) * 3;
  const val = (x: number, y: number, z: number) => {
    const ix = Math.floor(x),
      iy = Math.floor(y),
      iz = Math.floor(z),
      fx = x - ix,
      fy = y - iy,
      fz = z - iz,
      f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10),
      ux = f(fx),
      uy = f(fy),
      uz = f(fz);
    let s = 0;
    for (let c = 0; c < 8; c++) {
      const a = c & 1,
        b = (c >> 1) & 1,
        e = c >> 2,
        g = at(ix + a, iy + b, iz + e);
      s += (G[g] * (fx - a) + G[g + 1] * (fy - b) + G[g + 2] * (fz - e)) * (a ? ux : 1 - ux) * (b ? uy : 1 - uy) * (e ? uz : 1 - uz);
    }
    return s;
  };
  const grid = new Float32Array(N ** 3);
  for (let i = 0; i < grid.length; i++)
    grid[i] = val(((i % N) + 0.5) / 8, ((Math.floor(i / N) % N) + 0.5) / 8, (Math.floor(i / N / N) + 0.5) / 8);
  const g = (x: number, y: number, z: number) => grid[(((z + N) % N) * N + ((y + N) % N)) * N + ((x + N) % N)];
  return volume((x, y, z, o) => {
    const i = Math.floor(x * 8),
      j = Math.floor(y * 8),
      k = Math.floor(z * 8);
    o[0] = g(i, j, k);
    o[1] = (g(i + 1, j, k) - g(i - 1, j, k)) * 4;
    o[2] = (g(i, j + 1, k) - g(i, j - 1, k)) * 4;
    o[3] = (g(i, j, k + 1) - g(i, j, k - 1)) * 4;
  });
}
/** direction away from the nearest cell seed + distance to the cell border */
function cellVolume() {
  const G = lattice();
  return volume((x, y, z, o) => {
    const ix = Math.floor(x),
      iy = Math.floor(y),
      iz = Math.floor(z);
    let a = 9,
      b = 9;
    for (let c = 0; c < 27; c++) {
      const cx = ix + (c % 3) - 1,
        cy = iy + (Math.floor(c / 3) % 3) - 1,
        cz = iz + Math.floor(c / 9) - 1,
        g = (((cz & 7) * CELLS + (cy & 7)) * CELLS + (cx & 7)) * 3,
        rx = cx + 0.5 + G[g] * 0.5 - x,
        ry = cy + 0.5 + G[g + 1] * 0.5 - y,
        rz = cz + 0.5 + G[g + 2] * 0.5 - z,
        d = rx * rx + ry * ry + rz * rz;
      if (d < a) {
        b = a;
        a = d;
        o[0] = -rx;
        o[1] = -ry;
        o[2] = -rz;
      } else if (d < b) b = d;
    }
    o[3] = Math.sqrt(b) - Math.sqrt(a);
  });
}

export const LIGHTS = 6;
const v3s = () => Array.from({ length: LIGHTS }, () => new THREE.Vector3());
export const G = {
  uT: { value: 0 },
  uS: { value: 0 },
  uBend: { value: 1 },
  tN: { value: null as THREE.Data3DTexture | null },
  tC: { value: null as THREE.Data3DTexture | null },
  Lp: { value: v3s() },
  Lc: { value: v3s() },
  Lr: { value: new Array<number>(LIGHTS).fill(12) },
  fogA: { value: new THREE.Color('#3a0a1c') },
  fogB: { value: new THREE.Color('#d9603c') },
  fogD: { value: 0.0095 },
  sun: { value: new THREE.Vector3(0, 0, -1) },
  amb: { value: new THREE.Color('#452028') },
};
export function initVolumes() {
  G.tN.value = noiseVolume();
  G.tC.value = cellVolume();
}

const f = (n: number) => n.toFixed(6);
/** Same curve as bendAt() in the rules. World space: ship at z = 0, forward = -z. */
export const BENDGLSL = `uniform float uS,uBend;vec3 bendW(vec3 w){float d=-w.z;if(d<=0.||uBend==0.)return w;float x0=uS*${f(BEND.kx)},y0=uS*${f(BEND.ky)}+${f(BEND.py)};
 w.x+=uBend*${f(BEND.ax)}*(sin(x0+d*${f(BEND.kx)})-sin(x0)-cos(x0)*${f(BEND.kx)}*d);w.y+=uBend*${f(BEND.ay)}*(sin(y0+d*${f(BEND.ky)})-sin(y0)-cos(y0)*${f(BEND.ky)}*d);return w;}`;
const NOISE = `precision highp sampler3D;uniform sampler3D tN,tC;
vec4 nd(vec3 x){return texture(tN,x*.125);}
vec4 fb(vec3 p,int o){vec4 s=.5*nd(p);if(o>1)s+=vec4(.25,vec3(.5))*nd(p*2.03+7.3);if(o>2)s+=vec4(.125,vec3(.5))*nd(p*4.1+14.6);return s;}`;
const VS =
  NOISE +
  BENDGLSL +
  `
uniform float uT,dA,dF,pulse,ribs,scroll,sway;varying vec3 vO,vN,vW;varying float vI,vFl;varying vec3 vTi;
#ifdef USE_INSTANCING
attribute float aSeed;attribute vec2 aFx;attribute vec3 aTint;
#else
const float aSeed=0.;const vec2 aFx=vec2(0.);const vec3 aTint=vec3(0.);
#endif
#ifdef ARMS
attribute float aArm;
#else
const float aArm=0.;
#endif
void main(){vI=aSeed;vFl=aFx.x;vTi=aTint;vec3 p=position,n=normal;vO=p+aSeed*13.;vO.z-=scroll*uS;
 vec4 k=fb(vO*dF,3);float d=dA*k.x*2.+ribs*pow(max(0.,.5+.5*sin(vO.z*.55+k.x*4.)),3.);
 d*=1.-.8*aArm;p+=n*d+n*pulse*(.5+.5*sin(uT*(3.+aFx.y*6.)+aSeed*20.))*(1.-aArm);
 if(aArm>0.){float a=uT*2.6+aSeed*20.+aArm*4.+p.x*2.;p+=vec3(sin(a),cos(a*.8+p.y),0.)*aArm*aArm*sway;}
 vec4 w=vec4(p,1.);
 #ifdef USE_INSTANCING
 w=instanceMatrix*w;n=mat3(instanceMatrix)*n;
 #endif
 w=modelMatrix*w;w.xyz=bendW(w.xyz);vW=w.xyz;vN=mat3(modelMatrix)*n;gl_Position=projectionMatrix*viewMatrix*w;}`;
const FS =
  NOISE +
  `
uniform float uT,dA,dF,bA,bF,cA,cF,vA,vF,gl,wet,rimP,alpha,fogD,sss,core,uFlash,lift,haze;uniform vec3 colA,colB,colV,colR,colG,fogA,fogB,sun,amb;uniform vec3 Lp[${LIGHTS}],Lc[${LIGHTS}];uniform float Lr[${LIGHTS}];
varying vec3 vO,vN,vW,vTi;varying float vI,vFl;
void main(){vec3 V=normalize(cameraPosition-vW),n=normalize(vN);if(dot(n,V)<0.&&alpha>.99)n=-n;float D=length(cameraPosition-vW);
 vec4 k=fb(vO*dF,2),b=fb(vO*bF,3),wv=nd(vO*vF*1.7+9.);vec3 g=k.yzw*dA*dF*2.+b.yzw*bA,wp=wv.yzw*.16;float cav=clamp(.6+k.x*.9+b.x*.8,0.,1.3),edge=1.;
 if(cA>0.){vec4 c=texture(tC,(vO*cF+wp)*.125);edge=c.w;g+=c.xyz*-2.*cA;cav*=mix(1.,smoothstep(0.,.35,edge),min(1.,cA*1.1));}
 vec3 N=normalize(n-(g-dot(g,n)*n));vec3 q=vO*vF+wp*1.6;float r1=1.-abs(nd(q).x*2.2),r2=1.-abs(nd(q*2.3+4.).x*2.2),vein=smoothstep(.86,.985,r1)+.55*smoothstep(.88,.98,r2);
 vec3 base=mix(colB,colA,clamp(cav,0.,1.))*(1.+vTi);base*=1.+.35*wv.x;base=mix(base,colV,clamp(vein*vA,0.,1.));vec3 c=base*amb*(.9+.4*N.y)*cav;
 for(int i=0;i<${LIGHTS};i++){vec3 L=Lp[i]-vW;float d=length(L);L/=d;float a=1./(1.+d*d/(Lr[i]*Lr[i]));if(a<.004)continue;float w=max(0.,(dot(N,L)+sss)/(1.+sss)),h=max(0.,dot(N,normalize(L+V)));float h2=h*h;h2*=h2;h2*=h2;float s=(h2*.14+h2*h2*h2*h2*h2*h2*h2*h2)*wet;
  c+=Lc[i]*a*(base*w*w*cav+s*(.4+.6*cav));}
 c+=base*lift*(.35+.65*max(0.,dot(N,V)));float f=pow(max(0.,1.-max(0.,dot(N,V))),rimP);c+=colR*f*cav;float beat=.65+.35*sin(uT*2.4+vI*9.-length(vO)*1.3);
 c+=colG*gl*(vein*.9+core*pow(max(0.,dot(N,V)),3.)+(cA>0.?(1.-smoothstep(0.,.16,edge))*.9:0.))*beat;float fl=max(vFl,uFlash);c=mix(c,vec3(2.2,1.7,1.9),fl*.65);
 vec3 fc=mix(fogA,fogB,pow(max(0.,dot(-V,sun)),5.));float fa=1.-exp(-D*fogD*haze);c=mix(c,fc,fa);
 float al=alpha<1.?clamp(alpha+f*1.1+fl*.3,0.,1.)*(1.-fa):1.;gl_FragColor=vec4(clamp(c,0.,30.),al);}`;

export interface FleshOptions {
  colA?: string;
  colB?: string;
  colV?: string;
  colR?: string;
  colG?: string;
  rim?: number;
  dA?: number;
  dF?: number;
  bA?: number;
  bF?: number;
  cA?: number;
  cF?: number;
  vA?: number;
  vF?: number;
  gl?: number;
  wet?: number;
  rimP?: number;
  alpha?: number;
  sss?: number;
  core?: number;
  pulse?: number;
  ribs?: number;
  scroll?: number;
  sway?: number;
  arms?: boolean;
  lift?: number;
  haze?: number;
  side?: THREE.Side;
}
const DEF = {
  dA: 0.5,
  dF: 0.3,
  bA: 0.12,
  bF: 1.4,
  cA: 0,
  cF: 0.6,
  vA: 0.5,
  vF: 0.35,
  gl: 0,
  wet: 0.7,
  rimP: 3,
  alpha: 1,
  sss: 0.35,
  core: 0,
  pulse: 0,
  ribs: 0,
  scroll: 0,
  sway: 0,
  uFlash: 0,
  lift: 0,
  haze: 1,
};
export function flesh(o: FleshOptions): THREE.ShaderMaterial {
  const u: Record<string, THREE.IUniform> = { ...G };
  for (const k of Object.keys(DEF) as (keyof typeof DEF)[]) u[k] = { value: (o as Record<string, number>)[k] ?? DEF[k] };
  const c = { colA: '#c0404a', colB: '#3a0a18', colV: '#5a0c22', colG: '#ff2a8a', colR: '#ff7a66', ...o };
  for (const k of ['colA', 'colB', 'colV', 'colG', 'colR'] as const) u[k] = { value: new THREE.Color(c[k]) };
  (u.colR.value as THREE.Color).multiplyScalar(o.rim ?? 0.5);
  const see = (o.alpha ?? 1) < 1;
  return new THREE.ShaderMaterial({
    defines: o.arms ? { ARMS: 1 } : {},
    uniforms: u,
    vertexShader: VS,
    fragmentShader: FS,
    side: o.side ?? THREE.FrontSide,
    transparent: see,
    depthWrite: !see,
  });
}
/** Unlit glowing surface with vertex colors (eyes, pearls), bent like everything else. */
export const glowMat = (k = 1) =>
  new THREE.ShaderMaterial({
    uniforms: { ...G, k: { value: k } },
    vertexShader:
      BENDGLSL +
      'attribute vec3 aCol;attribute vec2 aFx;varying vec3 c;varying float D;void main(){c=aCol+aFx.y*vec3(2.,.1,0.);vec4 w=vec4(position,1.);\n#ifdef USE_INSTANCING\nw=instanceMatrix*w;\n#endif\nw=modelMatrix*w;w.xyz=bendW(w.xyz);D=length(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:
      'uniform float k,fogD;uniform vec3 fogA;varying vec3 c;varying float D;void main(){gl_FragColor=vec4(mix(c*k,fogA,1.-exp(-D*fogD*.6)),1.);}',
  });
