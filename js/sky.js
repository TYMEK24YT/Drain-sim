// Sky: physical scattering of the atmosphere and volumetric clouds, baked once into an HDR cube map.
import * as THREE from 'three';
import { Pass } from './core.js';

export const TIMES = {
  day: { name: 'Day', el: 46, az: 38, sunE: 20, cloud: 0.33, exposure: 0.33, night: 0, lamps: 0, amb: 1 },
  sunset: { name: 'Sunset', el: 7.5, az: 70, sunE: 20, cloud: 0.44, exposure: 0.62, night: 0, lamps: 0.7, amb: 1 },
  night: { name: 'Night', el: 38, az: 140, sunE: 0.16, cloud: 0.33, exposure: 2.0, night: 1, lamps: 1.5, amb: 1 },
};

export const ATMO = `
#define RE 6371e3
#define RA 6431e3
const vec3 BR = vec3(5.8e-6,13.5e-6,33.1e-6); const float BM = 7e-6;
vec2 rsi(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
vec3 trans(vec3 p, vec3 s){
  float t=rsi(p,s,RA).y/6.; vec2 od=vec2(0.);
  for(int i=0;i<6;i++){ float h=max(length(p+s*(float(i)+.5)*t)-RE,0.); od+=exp(-h/vec2(8000.,1200.))*t; }
  return exp(-(BR*od.x + BM*1.1*od.y + vec3(.30e-6,.75e-6,.03e-6)*od.x));
}
vec3 atmosphere(vec3 d, vec3 s, float E){
  vec3 p=vec3(0.,RE+60.,0.); float t=rsi(p,d,RA).y; float ds=t/18.; vec2 od=vec2(0.); vec3 R=vec3(0.), M=vec3(0.);
  float mu=dot(d,s), g=.77;
  float pr=.0596831*(1.+mu*mu), pm=.1193662*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
  float prev=0.;
  for(int i=0;i<18;i++){
    float x=(float(i)+1.)/18.; float tt=t*x*x; float dd=tt-prev; vec3 q=p+d*(tt+prev)*.5; prev=tt;
    vec2 de=exp(-max(length(q)-RE,0.)/vec2(8000.,1200.))*dd; od+=de*.5;
    float vis = rsi(q,s,RE-3000.).x>0. && rsi(q,s,RE-3000.).x<1e8 ? 0. : 1.;
    vec3 a=trans(q,s)*exp(-(BR*od.x+BM*1.1*od.y))*vis; od+=de*.5;
    R+=de.x*a; M+=de.y*a;
  }
  return E*(R*BR*pr + M*BM*pm) + E*R*BR*.045;
}`;

const NOISE = `
float hh(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hh(i),hh(i+vec3(1.,0.,0.)),f.x),mix(hh(i+vec3(0.,1.,0.)),hh(i+vec3(1.,1.,0.)),f.x),f.y),
             mix(mix(hh(i+vec3(0.,0.,1.)),hh(i+vec3(1.,0.,1.)),f.x),mix(hh(i+vec3(0.,1.,1.)),hh(i+1.),f.x),f.y),f.z); }
float fbm(vec3 p,int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }`;

const FACE = `
uniform int uFace; in vec2 vUv; out vec4 o;
vec3 dirOf(){ vec2 c=vUv*2.-1.;
  if(uFace==0) return vec3(1.,-c.y,-c.x); if(uFace==1) return vec3(-1.,-c.y,c.x);
  if(uFace==2) return vec3(c.x,1.,c.y); if(uFace==3) return vec3(c.x,-1.,-c.y);
  if(uFace==4) return vec3(c.x,-c.y,1.); return vec3(-c.x,-c.y,-1.); }`;

export class Sky {
  constructor(renderer, size = 1024) {
    this.r = renderer;
    this.cube = new THREE.WebGLCubeRenderTarget(size, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      depthBuffer: false,
    });
    this.size = size;
    const v = x => ({ value: x });
    this.bake = new Pass(
      ATMO +
        NOISE +
        FACE +
        `
uniform vec3 uSun; uniform float uE, uCloud, uNight;
float dens(vec3 p, int n){
  float h=(p.y-1300.)/1900.; if(h<0.||h>1.) return 0.;
  float big=fbm(p*vec3(.00036,.00050,.00036)+4.7, 3);
  float sh=smoothstep(0.,.12,h)*smoothstep(1.,.35,h);
  float b=(big*1.12-(1.-uCloud)*.98+sh*.12)*1.25; if(b<=0.||sh<=0.) return 0.;
  float e=fbm(p*.0017+vec3(0.,2.,0.), n);
  return clamp((b*sh*3.4-(1.-e)*.62),0.,1.);
}
void main(){
  vec3 d=normalize(dirOf()); vec3 s=normalize(uSun), c;
  if(d.y>-.002){
    vec3 sd=normalize(vec3(d.x,max(d.y,.004),d.z));
    c=atmosphere(sd,s,uE);
    if(uNight>.5){
      vec3 q=d*170.; vec3 id=floor(q); float r=hh(id);
      if(r>.984){ vec3 ctr=id+.5+(vec3(hh(id+3.),hh(id+7.),hh(id+11.))-.5)*.6; float m=pow(hh(id+19.),6.)*1.6+.05; c+=m*exp(-dot(q-ctr,q-ctr)*26.)*mix(vec3(.7,.8,1.),vec3(1.,.85,.7),hh(id+5.)); }
      float mw=fbm(d*3.+vec3(2.),5)*exp(-pow(dot(d,normalize(vec3(.6,.35,-.5)))*2.6,2.)); c+=vec3(.018,.02,.03)*mw*mw*2.;
      c+=vec3(.004,.0065,.013);
    }
    if(d.y>.015){
      float t0=1300./d.y, t1=3200./d.y; t1=min(t1,t0+9000.); int S=44; float dt=(t1-t0)/float(S);
      float t=t0+dt*hh(vec3(gl_FragCoord.xy,float(uFace))); float T=1.; vec3 L=vec3(0.);
      vec3 sunc=uE*trans(vec3(0.,RE+2500.,0.),s); vec3 amb=atmosphere(normalize(vec3(s.x*.2,1.,s.z*.2)),s,uE)*1.7+vec3(.006,.008,.013)*uNight;
      float mu=dot(d,s); float ph=mix(.0796*(1.-.64)/pow(1.64-1.6*mu,1.5), .0796*(1.-.04)/pow(1.04+.4*mu,1.5), .45)*2.2;
      for(int i=0;i<S;i++){
        vec3 p=d*t+vec3(3000.,0.,1200.); float de=dens(p,4);
        if(de>.002){
          float od=0.; float ls=70.; vec3 lp=p; for(int j=0;j<5;j++){ lp+=s*ls; od+=dens(lp,2)*ls; ls*=1.7; }
          float sh=max(exp(-od*.010),.62*exp(-od*.0016)); float pw=1.-exp(-de*9.);
          float h=(p.y-1300.)/1900.;
          vec3 e=sunc*(ph+.03)*sh*(.45+.55*pw)*1.7+amb*(1.05+.75*h);
          float a=exp(-de*dt*.013); L+=T*(1.-a)*e; T*=a; if(T<.01) break;
        }
        t+=dt;
      }
      float far=exp(-t0*.000035); c=mix(c, c*T+L, far*smoothstep(.015,.08,d.y));
    }
    if(uCloud>.95){ vec2 q=d.xz/(d.y+.16); float n=fbm(vec3(q*1.1+3.,2.),6), m=fbm(vec3(q*3.1+n*2.,7.),5); float k=smoothstep(.22,.78,n*.7+m*.3); c=mix(vec3(.052,.062,.078),vec3(.36,.40,.45),k*k)*mix(1.5,1.,smoothstep(0.,.35,d.y)); c=mix(vec3(.30,.35,.40),c,smoothstep(0.,.12,d.y)); }
  } else {
    // ground below the horizon: matt, lit by the sun and the sky
    float k=1.-exp(d.y*8.); if(uCloud>.95) c=mix(vec3(.30,.35,.40),vec3(.032,.033,.027),k);
    else { vec3 sc=uE*trans(vec3(0.,RE+60.,0.),s), hz=atmosphere(normalize(vec3(d.x,.012,d.z)),s,uE)+vec3(.004,.0065,.013)*uNight, am=atmosphere(normalize(vec3(s.x*.3,.8,s.z*.3)),s,uE)*1.6; c=mix(hz,vec3(.15,.15,.115)*(sc*max(s.y,.02)*.3183*1.5+am),k); }
  }
  o=vec4(min(c,vec3(60.)),1.);
}`,
      { uFace: v(0), uSun: v(new THREE.Vector3(0, 1, 0)), uE: v(20), uCloud: v(0.5), uNight: v(0) }
    );

    this.info = new THREE.WebGLRenderTarget(4, 1, { type: THREE.FloatType, depthBuffer: false });
    this.infoPass = new Pass(
      ATMO +
        `
uniform samplerCube uSky; uniform vec3 uSun; uniform float uE; out vec4 o;
void main(){ int i=int(gl_FragCoord.x);
  if(i==0){ o=vec4(uE*trans(vec3(0.,RE+60.,0.),normalize(uSun)),1.); return; }
  vec3 s=vec3(0.); float w=0.;
  for(int a=0;a<16;a++) for(int b=0;b<8;b++){ float ph=(float(a)+.5)*.3927, ct=(float(b)+.5)/8., st=sqrt(1.-ct*ct);
    vec3 d=vec3(cos(ph)*st, i==1?ct:-ct, sin(ph)*st); s+=min(textureLod(uSky,d,4.).rgb,vec3(20.))*ct; w+=ct; }
  o=vec4(s/w,1.); }`,
      { uSky: v(this.cube.texture), uSun: this.bake.u.uSun, uE: this.bake.u.uE }
    );
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sun = new THREE.Vector3();
    this.sunCol = new THREE.Vector3();
    this.amb = new THREE.Vector3();
    this.ground = new THREE.Vector3();
    this.queue = 0;
  }
  // baked in tiles, so a weaker GPU does not hang
  async set(key, onProgress) {
    const T = TIMES[key],
      id = ++this.queue,
      el = (T.el * Math.PI) / 180,
      az = (T.az * Math.PI) / 180;
    const u = this.bake.u;
    this.sun.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    u.uSun.value.copy(this.sun);
    u.uE.value = T.sunE;
    u.uCloud.value = T.cloud;
    u.uNight.value = T.night;
    const n = 2,
      s = this.size / n;
    let k = 0;
    this.cube.texture.generateMipmaps = false;
    this.cube.scissorTest = true;
    for (let f = 0; f < 6; f++)
      for (let j = 0; j < n * n; j++) {
        if (id !== this.queue) return false;
        u.uFace.value = f;
        this.cube.scissor.set((j % n) * s, ((j / n) | 0) * s, s, s);
        const last = f === 5 && j === n * n - 1;
        if (last) this.cube.texture.generateMipmaps = true;
        this.bake.render(this.r, this.cube, f);
        onProgress?.(++k / (6 * n * n));
        await new Promise(r => setTimeout(r, 0));
      }
    this.cube.scissorTest = false;
    if (id !== this.queue) return false;
    this.infoPass.render(this.r, this.info);
    const b = new Float32Array(16);
    this.r.readRenderTargetPixels(this.info, 0, 0, 4, 1, b);
    this.sunCol.set(b[0], b[1], b[2]);
    this.amb.set(b[4], b[5], b[6]);
    this.ground.set(b[8], b[9], b[10]);
    this.r.setRenderTarget(null);
    this.env?.dispose();
    this.env = this.pmrem.fromCubemap(this.cube.texture);
    this.time = T;
    return true;
  }
}
