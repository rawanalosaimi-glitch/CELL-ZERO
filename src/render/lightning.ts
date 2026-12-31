/** Flat ribbons of electricity: vessel-wide bolts and the threads between linked enemies. */
import * as THREE from 'three';
import { BENDGLSL, G } from './flesh';

const VS =
  BENDGLSL +
  'varying vec2 u;void main(){u=uv;vec4 w=modelMatrix*vec4(position,1.);w.xyz=bendW(w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}';
const FS = `uniform vec3 c;uniform float k,uT,seed,len;varying vec2 u;
float h(float x){return fract(sin(x*127.1+seed)*43758.5);}
float n(float x){float i=floor(x),f=fract(x);return mix(h(i),h(i+1.),f)*2.-1.;}
void main(){float x=u.x*len,t=floor(uT*18.),e=min(1.,min(u.x,1.-u.x)*14.),y=(u.y-.5)*2.;
 float a=(n(x*.35+t*3.1)*.5+n(x*1.1+t*7.7)*.28)*e,b=(n(x*.5-t*5.3)*.7)*e;
 float l=.055/(abs(y-a)+.03)+.02/(abs(y-b)+.03)*step(.4,h(floor(x*.2)+t));
 float glow=exp(-y*y*5.);float f=(l*1.15+glow*.45)*(1.-smoothstep(.75,1.,abs(y)));
 gl_FragColor=vec4(mix(c,vec3(1.),min(1.,l*.45))*f*k,1.);}`;

export class Ribbons {
  readonly objects: THREE.Mesh[];
  private used = 0;
  constructor(count: number) {
    const geo = new THREE.PlaneGeometry(1, 1, 24, 1);
    this.objects = Array.from({ length: count }, (_, i) => {
      const m = new THREE.Mesh(
        geo,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { ...G, c: { value: new THREE.Color() }, k: { value: 1 }, seed: { value: i * 7.3 }, len: { value: 20 } },
          vertexShader: VS,
          fragmentShader: FS,
        }),
      );
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 4;
      return m;
    });
  }
  begin() {
    this.used = 0;
  }
  /** centre, angle, length and half-width of one ribbon; `power` 0..1 is how alive it is */
  put(x: number, y: number, z: number, angle: number, length: number, half: number, color: THREE.Color, power: number) {
    const m = this.objects[this.used];
    if (!m) return;
    this.used++;
    m.visible = true;
    m.position.set(x, y, z);
    m.rotation.z = angle;
    m.scale.set(length, half * 2, 1);
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    (u.c.value as THREE.Color).copy(color);
    u.k.value = power;
    u.len.value = length;
  }
  end() {
    for (let i = this.used; i < this.objects.length; i++) this.objects[i].visible = false;
  }
}
