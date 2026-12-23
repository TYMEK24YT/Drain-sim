// Water flowing over the ground: shallow water equations on the GPU.
// Every cell keeps the DEPTH of the water and its speed; the ground can be dug and filled during the game.
import * as THREE from 'three';
import { Pass, makeRT, val, clamp, smooth, N, L, DX, quadCam } from './core.js';

const COM = `const int NN=${N}; const float DX=${DX.toFixed(5)};
uniform sampler2D tS,tB; vec4 S(ivec2 p){ return texelFetch(tS,clamp(p,ivec2(0),ivec2(NN-1)),0); } float B(ivec2 p){ return texelFetch(tB,clamp(p,ivec2(0),ivec2(NN-1)),0).r; }
const ivec2 X=ivec2(1,0),Y=ivec2(0,1); in vec2 vUv; out vec4 o;
// share of the current that is carried by the momentum-keeping scheme in pVel (fast water) instead of the smooth one in pAdv
float FQ(float v){ return smoothstep(.9,1.9,v); }`;

const dt1 = () => ({ value: 1 / 60 });
export class Flow {
  constructor(r) {
    this.r = r;
    this.time = 0;
    this.wind = 0.4;
    this.drains = Array.from({ length: 12 }, () => new THREE.Vector4());
    this.srcOn = 1;
    this.rain = 0;
    const F = THREE.FloatType;
    this.a = makeRT(N, N, F);
    this.b = makeRT(N, N, F);
    this.R = makeRT(N, N, F);
    this.force = makeRT(N, N);
    this.nrm = makeRT(N, N, THREE.HalfFloatType, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
    this.wA = makeRT(256, 256);
    this.wB = makeRT(256, 256);
    this.PN = 128;
    this.probe = makeRT(this.PN, this.PN, F, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.map = new Float32Array(this.PN * this.PN * 4);
    this.pbos = [];
    this.pi = 0;
    // bottom: r = obstacles and ground together, g = ground alone
    this.ground = new Float32Array(N * N);
    this.obst = new Float32Array(N * N).fill(-99);
    this.solid = new Float32Array(N * N);
    this.bd = new Float32Array(N * N * 2);
    this.tB = new THREE.DataTexture(this.bd, N, N, THREE.RGFormat, F);
    this.tB.minFilter = this.tB.magFilter = THREE.LinearFilter;
    this.md = new Uint8Array(N * N * 4);
    this.tM = new THREE.DataTexture(this.md, N, N);
    this.tM.minFilter = this.tM.magFilter = THREE.NearestFilter; // r zone that counts, g inflow, b outflow
    this.srcLevel = 0;
    this.sinkLevel = -9;
    this.det = makeRT(256, 256, THREE.HalfFloatType, {
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      anisotropy: 4,
    });
    this.big = makeRT(128, 128, THREE.HalfFloatType, {
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    // fine ripples: wave equation in a 12.8 m window (2.5 cm cells) around the camera
    const RP = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping };
    this.ripA = makeRT(512, 512, F, RP);
    this.ripB = makeRT(512, 512, F, RP);
    this.ripF = makeRT(512, 512, THREE.HalfFloatType);
    this.rc = new THREE.Vector2();
    this.ripOn = true;
    this.hist = [];
    this.ev = [];
    this.fullN = 8;
    this.lite = false;
    this.passes();
    this.splats();
  }
  passes() {
    const S = val(null),
      T = val(this.tB),
      dt = val(1 / 120),
      D = val(this.drains),
      M = val(this.tM);
    this.uS = S;
    this.uDt = dt;
    this.pAdv = new Pass(
      COM +
        `uniform sampler2D tF; uniform float uDt,uT,uWind,uRain,uLite; uniform vec4 uD[12];
float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
vec2 CR(vec2 x){ // cubic sample of u,w in 5 reads, clamped to the neighbours
 vec2 c=floor(x-.5)+.5,f=x-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,I=vec2(1./float(NN)); vec2 a=(c-1.)*I,b=(c+w2/w)*I,d=(c+2.)*I;
 vec2 m=texture(tS,b).yz; float k0=w.x*w.y,k1=w.x*w0.y,k2=w.x*w3.y,k3=w0.x*w.y,k4=w3.x*w.y; vec2 p1=texture(tS,vec2(b.x,a.y)).yz,p2=texture(tS,vec2(b.x,d.y)).yz,p3=texture(tS,vec2(a.x,b.y)).yz,p4=texture(tS,vec2(d.x,b.y)).yz; vec2 r=(m*k0+p1*k1+p2*k2+p3*k3+p4*k4)/(k0+k1+k2+k3+k4);
 vec2 lo=min(m,min(min(p1,p2),min(p3,p4))),hi=max(m,max(max(p1,p2),max(p3,p4))); return clamp(r,lo,hi); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y)*2.-1.; }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 s=S(p), r=S(p+X), t=S(p+Y), l=S(p-X), d=S(p-Y); vec2 c=vec2(p)+.5; float k=uDt/DX, I=1./float(NN);
 float wa=.25*(s.z+r.z+d.z+S(p+X-Y).z), ua=.25*(s.y+t.y+l.y+S(p-X+Y).y);
 float g1=1.-FQ(length(vec2(s.y,wa))),g2=1.-FQ(length(vec2(ua,s.z))); vec2 cu=c-vec2(s.y,wa)*k*g1, cw=c-vec2(ua,s.z)*k*g2; float u,w; bool dp0=min(min(s.x,min(r.x,t.x)),min(l.x,d.x))>.02&&uLite<.5; if(dp0){ u=CR(cu).x; w=CR(cw).y; } else { u=texture(tS,cu*I).y; w=texture(tS,cw*I).z; } vec2 v=vec2(s.y+l.y,s.z+d.z)*.5; float f=texture(tS,(c-v*k)*I).w;
 vec4 q=texelFetch(tF,p,0); float h=max(s.x+q.x+uRain*uDt*(uRain>.0005?1.:step(.004,s.x)),0.); u+=q.y; w+=q.z;
 vec2 x=c*DX-${(L / 2).toFixed(2)}; float swirl=0.;
 for(int i=0;i<12;i++){ vec4 a=uD[i]; if(a.w<=0.) continue; vec2 e=x-a.xy; float R=length(e); if(R>2.4) continue; vec2 tn=vec2(-e.y,e.x)/(R+.12); float g=smoothstep(2.4,.2,R)*min(h*3.,1.)*min(a.w,1.)*uDt*1.6; u+=(tn.x*1.-e.x/(R+.2)*.35)*g; w+=(tn.y*1.-e.y/(R+.2)*.35)*g; swirl+=smoothstep(.5,.1,R)*min(a.w,1.)*.5; }
 if(dp0){ vec4 a1=S(p+X+Y),a2=S(p+X-Y),a3=S(p-X+Y); float o0=(r.z-s.z)-(t.y-s.y),oL=abs((s.z-l.z)-(a3.y-l.y)),oR=abs((r.z*2.-s.z-r.z)-(a1.y-r.y)),oD=abs((a2.z-d.z)-(s.y-d.y)),oT=abs((a1.z-t.z)-(t.y-s.y)); vec2 g=vec2(oR-oL,oT-oD); g/=length(g)+.02; float e=min(abs(o0),1.)*sign(o0)*uDt*1.1; u+=g.y*e; w-=g.x*e; }
  float dp=smoothstep(.15,.9,h); if(dp>0.&&uWind>0.){ vec2 y=x-vec2(.9,.55)*uT*(1.+uWind); float g=(n2(y*.9)+.6*n2(y*2.1+uT*.5)+.3*n2(y*4.3-uT))*uWind*dp*uDt*.16; u+=g; w+=g*.6; }
 float sp=length(v), hf=max(.5*(h+r.x),.004), hg=max(.5*(h+t.x),.004); u/=1.+9.81*.00055*sp*uDt/pow(hf,1.333); w/=1.+9.81*.00055*sp*uDt/pow(hg,1.333); { float q=1./(1.+uDt*(.05+.12*smoothstep(.3,1.5,h))); u*=q; w*=q; } if(h<.004&&r.x<.004) u*=.6; if(h<.004&&t.x<.004) w*=.6;
 // foam where the water piles up or falls suddenly
 float e0=h+B(p), jump=max(max(abs(r.x+B(p+X)-e0)*step(.01,r.x),abs(t.x+B(p+Y)-e0)*step(.01,t.x)),max(abs(l.x+B(p-X)-e0)*step(.01,l.x),abs(d.x+B(p-Y)-e0)*step(.01,d.x))); float conv=max(-(s.y-l.y+s.z-d.z)/DX,0.);
 f+=(smoothstep(.09,.26,jump)*1.1+smoothstep(3.2,9.,conv)*.9+smoothstep(3.2,6.5,sp)*.22+min(swirl,1.)*.25)*uDt*step(.012,h)*max(1.-f,0.)+q.w*max(1.-f,0.); f=max(f*exp(-uDt*1.05)-uDt*.03,0.);
 o=vec4(h,u,w,min(f,1.)); }`,
      { tS: S, tB: T, tF: val(this.force.texture), uDt: dt, uT: val(0), uWind: val(0), uRain: val(0), uLite: val(0), uD: D }
    );
    this.pVel = new Pass(
      COM +
        `uniform float uDt; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 s=S(p); float b=B(p), e=s.x+b; vec4 r=S(p+X),t=S(p+Y),l=S(p-X),d=S(p-Y); float br=B(p+X), bt=B(p+Y), er=r.x+br, et=t.x+bt; float k=9.81*uDt/DX, m=.36*DX/uDt;
 float u=s.y-k*(er-e), w=s.z-k*(et-e); const float E=.0015;
 // fast water: the flow of momentum is counted from the flow of water, so jumps and chutes stay smooth instead of jagged
 { vec4 a=S(p+X-Y),c=S(p-X+Y); float wa=.25*(s.z+r.z+d.z+a.z), ua=.25*(s.y+t.y+l.y+c.y), g1=FQ(length(vec2(s.y,wa))), g2=FQ(length(vec2(ua,s.z))), q=uDt/DX, LM=.35*DX/uDt*max(max(abs(s.y),abs(s.z)),.5); // a deep cell pouring onto a shallow one must not turn the flow over in one step
 if(g1>0.&&min(s.x,r.x)>E){ float h=max(.5*(s.x+r.x),.01), qs=s.y*(s.y>0.?s.x:r.x), A; if(s.y>0.) A=max(.5*(qs+l.y*(l.y>0.?l.x:s.x)),0.)*(s.y-l.y); else A=min(.5*(qs+r.y*(r.y>0.?r.x:S(p+X*2).x)),0.)*(r.y-s.y); u-=g1*q*(clamp(A/h,-LM,LM)+wa*(wa>0.?(d.x>E?s.y-d.y:0.):(t.x>E?t.y-s.y:0.))); }
 if(g2>0.&&min(s.x,t.x)>E){ float h=max(.5*(s.x+t.x),.01), qs=s.z*(s.z>0.?s.x:t.x), A; if(s.z>0.) A=max(.5*(qs+d.z*(d.z>0.?d.x:s.x)),0.)*(s.z-d.z); else A=min(.5*(qs+t.z*(t.z>0.?t.x:S(p+Y*2).x)),0.)*(t.z-s.z); w-=g2*q*(clamp(A/h,-LM,LM)+ua*(ua>0.?(l.x>E?s.z-l.z:0.):(r.x>E?r.z-s.z:0.))); } }
 if((s.x<E&&b>=er-.0005)||(r.x<E&&br>=e-.0005)||p.x>=NN-1) u=0.; if((s.x<E&&b>=et-.0005)||(t.x<E&&bt>=e-.0005)||p.y>=NN-1) w=0.;
 if(!(abs(u)<99.)) u=0.; if(!(abs(w)<99.)) w=0.; o=vec4(s.x,clamp(u,-m,m),clamp(w,-m,m),s.w); }`,
      { tS: S, tB: T, uDt: dt }
    );
    this.pH = new Pass(
      COM +
        `uniform sampler2D tM; uniform float uDt,uSrc,uSL,uKL,uAdd; uniform vec4 uD[12];
// too steep a surface spills onto the neighbour (volume is kept), so no walls of water grow
float DP(float h); float Z(float e,float h,float e2,float h2){ if(h<.02||h2<.02) return 0.; float d=e2-e, a=max(abs(d)-.022,0.)*.09*DP(max(h,h2)); return sign(d)*min(a,.08*(d>0.?h2:h)); } float F(float v,float a,float b){ return v*(v>0.?a:b); }
// deep water carries fast waves, so the smoothing has to give way there or the step would become unstable
float DP(float h){ return clamp(1.-44.*h*uDt*uDt/(DX*DX),0.,1.); }
// waves only a few cells long are a product of the grid: this evens them out and moves water only between neighbours, so the volume stays
float T4(ivec2 p,ivec2 q){ float a=S(p-q).x,b=S(p).x,c=S(p+q).x,d=S(p+q*2).x; float m=min(min(a,b),min(c,d)); if(m<.03) return 0.; float t=(d+B(p+q*2))-3.*(c+B(p+q))+3.*(b+B(p))-(a+B(p-q)); return clamp(t*min(uDt*3.8,.022)*DP(max(max(a,b),max(c,d))),-.1*m,.1*m); }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 s=S(p),l=p.x>0?S(p-X):vec4(s.x,0.,0.,0.),d=p.y>0?S(p-Y):vec4(s.x,0.,0.,0.); float r=S(p+X).x,t=S(p+Y).x; float k=uDt/DX;
 float h=s.x-k*(F(s.y,s.x,r)-F(l.y,l.x,s.x)+F(s.z,s.x,t)-F(d.z,d.x,s.x)); float b=B(p); vec3 m=texelFetch(tM,p,0).rgb; float e0=s.x+b; h+=Z(e0,s.x,l.x+B(p-X),l.x)*(p.x>0?1.:0.)+Z(e0,s.x,r+B(p+X),r)*(p.x<NN-1?1.:0.)+Z(e0,s.x,d.x+B(p-Y),d.x)*(p.y>0?1.:0.)+Z(e0,s.x,t+B(p+Y),t)*(p.y<NN-1?1.:0.); if(s.x>.03) h-=T4(p,X)-T4(p-X,X)+T4(p,Y)-T4(p-Y,Y); if(m.r>.5&&h>.004) h+=uAdd*uDt;
 if(m.g>.5){ float T=max(uSL-b,0.); h+=(T-h)*min(uDt*5.,1.)*uSrc; } if(m.b>.5){ float T=max(uKL-b,0.); h+=min(T-h,0.)*min(uDt*20.,1.); }
 vec2 x=(vec2(p)+.5)*DX-${(L / 2).toFixed(2)}; for(int i=0;i<12;i++){ vec4 a=uD[i]; if(a.w<=0.) continue; float R=length(x-a.xy); if(R<a.z) h-=min(a.w*sqrt(clamp(h,0.,1.6)*1.4+.02)*uDt/(3.14*a.z*a.z)*1.5*(1.-R*R/(a.z*a.z)*.67),h*.12); }
 h=h>=0.&&h<25.?h:0.; o=vec4(h,s.yzw); }`,
      { tS: S, tB: T, tM: M, uDt: dt, uSrc: val(1), uSL: val(0), uKL: val(-9), uAdd: val(0), uD: D }
    );
    // surface for drawing: dry cells at the shore take the level of their neighbours, so the surface runs into the shore
    this.pR = new Pass(
      COM +
        `uniform sampler2D tPr; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 s=S(p); vec2 bb=texelFetch(tB,p,0).rg; const float E=.005;
 if(s.x>E){ float e=s.x+bb.r, a=e*4., w=4.; for(int i=0;i<4;i++){ ivec2 q=i==0?X:i==1?-X:i==2?Y:-Y; float h=S(p+q).x; if(h>E){ float g=h+B(p+q); if(abs(g-e)<.12){ a+=g; w+=1.; } } } o=vec4(a/w,s.x,s.w,1.); return; }
 { ivec2 a=(p-3)/4,b=(p+3)/4; if(texelFetch(tPr,max(a,ivec2(0)),0).x+texelFetch(tPr,min(b,ivec2(127)),0).x+texelFetch(tPr,ivec2(max(a.x,0),min(b.y,127)),0).x+texelFetch(tPr,ivec2(min(b.x,127),max(a.y,0)),0).x<=0.){ o=vec4(bb.g-.4,0.,0.,0.); return; } }
 float a=0.,w=0.; int M=bb.r-bb.g>.05?2:3; for(int y=-3;y<=3;y++) for(int x=-3;x<=3;x++){ if(max(abs(x),abs(y))>M) continue; float h=S(p+ivec2(x,y)).x; if(h>E){ float d=float(x*x+y*y); float g=1./(d*d); a+=(h+B(p+ivec2(x,y)))*g; w+=g; } }
 o=w>0.?vec4(min(a/w,bb.r+.0),0.,0.,1.):vec4(bb.g-.4,0.,0.,0.); }`,
      { tS: S, tB: T, tPr: val(this.probe.texture) }
    );
    this.pN = new Pass(
      `uniform sampler2D tR; out vec4 o; vec4 R(ivec2 p){ return texelFetch(tR,clamp(p,ivec2(0),ivec2(${N - 1})),0); }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 c=R(p),l=R(p-ivec2(1,0)),r=R(p+ivec2(1,0)),d=R(p-ivec2(0,1)),t=R(p+ivec2(0,1)); if(c.w<.5){ o=vec4(0.); return; } float a=l.w>.5?l.x:c.x,b=r.w>.5?r.x:c.x,e=d.w>.5?d.x:c.x,f=t.w>.5?t.x:c.x;
 vec2 s=clamp(vec2(b-a,f-e)/${(2 * DX).toFixed(4)},-1.6,1.6); float lap=clamp((a+b+e+f-4.*c.x)/${(DX * DX).toFixed(5)},-14.,14.); o=vec4(s,dot(s,s),lap); }`,
      { tR: val(this.R.texture) }
    );
    this.pW = new Pass(
      `uniform sampler2D tR,tW; uniform float uK; in vec2 vUv; out vec4 o; void main(){ vec2 q=textureLod(tR,vUv,0.).yz; float w=texture(tW,vUv).r; o=vec4(max(w-uK,smoothstep(.002,.008,q.x)),0.,0.,1.); }`,
      { tR: val(this.R.texture), tW: val(null), uK: val(0) }
    );
    this.pP = new Pass(
      COM +
        `void main(){ ivec2 p=ivec2(gl_FragCoord.xy)*${N / this.PN}; float h=0.; for(int y=0;y<4;y++) for(int x=0;x<4;x++) h+=S(p+ivec2(x,y)).x; vec4 s=S(p+2), a=S(p+1); o=vec4(h/16.,s.x+B(p+2),.5*(s.y+a.y),.5*(s.z+a.z)); if(s.x<.004) o.y=-99.; }`,
      { tS: S, tB: T }
    );
    this.pCl = new Pass(
      `uniform sampler2D tI,tB; in vec2 vUv; out vec4 o; void main(){ o=vec4(max(texture(tI,vUv).r-texelFetch(tB,ivec2(gl_FragCoord.xy),0).r,0.),0.,0.,0.); }`,
      { tI: val(null), tB: T }
    );
    this.pCut = new Pass(
      COM +
        `uniform sampler2D tC; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 s=S(p); float c=texelFetch(tC,p,0).r; o=c>0.?vec4(max(s.x-c,0.),0.,0.,s.w):s; }`,
      { tS: S, tB: T, tC: val(null) }
    );
    this.pCp = new Pass(
      `uniform sampler2D tI; uniform float uV; out vec4 o; void main(){ vec4 s=texelFetch(tI,ivec2(gl_FragCoord.xy),0); o=vec4(s.x,s.yz*uV,s.w); }`,
      { tI: val(null), uV: val(0) }
    );
    // small ripples: periodic sum of 44 gravity-capillary waves
    this.wv = Array.from({ length: 44 }, () => new THREE.Vector4());
    let s = 11;
    const rr = () => (s = (s * 16807) % 2147483647) / 2147483647;
    this.wr = this.wv.map((_, i) => {
      const m = 3 * Math.pow(9, i / 43),
        a = 0.6 + (rr() + rr() - 1) * 2.1;
      return [(Math.round(Math.cos(a) * m) * 2 * Math.PI) / 6.4, ((Math.round(Math.sin(a) * m) || 1) * 2 * Math.PI) / 6.4, rr() * 6.283];
    });
    this.pRip = new Pass(
      `uniform sampler2D tA,tF,tR,tV; uniform vec2 uC; uniform float uDt,uK; in vec2 vUv; out vec4 o; vec2 q0; vec2 A(vec2 p){ return textureLod(tA,q0+p/512.,0.).xy; }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec2 tx=(vec2(p)+.5)/512.*12.8; vec2 x=uC+mod(tx-uC+6.4,12.8)-6.4; vec2 e=abs(x-uC); float ed=smoothstep(6.4,5.6,max(e.x,e.y)); vec2 gu=x/${L.toFixed(1)}+.5; vec4 w=textureLod(tR,gu,0.); if(w.y<.004||ed<=0.||gu.x<0.||gu.y<0.||gu.x>1.||gu.y>1.){ o=vec4(0.); return; }
 vec2 v=textureLod(tV,gu,0.).yz; // the whole neighbourhood has to travel with the current: mixing moved and unmoved cells feeds energy into the ripples
 float sp=length(v); q0=(tx-(sp>.12?v*uDt:vec2(0.)))/12.8; vec2 s=A(vec2(0.)),l=A(vec2(-1.,0.)),r=A(vec2(1.,0.)),d=A(vec2(0.,-1.)),t=A(vec2(0.,1.)),a1=A(vec2(1.)),a2=A(vec2(-1.)),a3=A(vec2(1.,-1.)),a4=A(vec2(-1.,1.));
 float lap=(l.x+r.x+d.x+t.x)*.6667+(a1.x+a2.x+a3.x+a4.x)*.16667-s.x*3.3333; float c=min(min(sqrt(9.81*w.y)*.85+.15,2.4),.6*.025/uDt); float vv=(s.y+c*c*lap/(.025*.025)*uDt)*exp(-uDt*.75); float h=(s.x+vv*uDt)*exp(-uDt*(.45+min(sp,3.)*.5)); h+=uK*textureLod(tF,(x-uC)/12.8+.5,0.).x; h=mix(h,(l.x+r.x+d.x+t.x)*.25,min(uDt*.7,.012)); if(!(abs(h)<1.)) h=0.; o=vec4(clamp(h,-.075,.075)*ed,clamp(vv,-2.,2.)*ed,0.,1.); }`,
      { tA: val(null), tF: val(this.ripF.texture), tR: val(null), tV: val(null), uC: val(new THREE.Vector2()), uDt: dt1(), uK: val(1) }
    );
    // long waves (1.4-8.5 m) that really lift the surface; the same sum is computed on the CPU for the player and floating things
    this.bv = Array.from({ length: 20 }, () => new THREE.Vector4());
    this.br = this.bv.map((_, i) => {
      const m = 3 * Math.pow(6, i / 19),
        a = 0.6 + (rr() + rr() - 1) * 1.7;
      return [(Math.round(Math.cos(a) * m) * 2 * Math.PI) / 25.6, ((Math.round(Math.sin(a) * m) || 1) * 2 * Math.PI) / 25.6, rr() * 6.283];
    });
    this.pB = new Pass(
      `uniform vec4 W[20]; in vec2 vUv; out vec4 o; void main(){ vec2 x=vUv*25.6; vec4 r=vec4(0.); for(int i=0;i<20;i++){ vec4 w=W[i]; float p=dot(w.xy,x)+w.w, c=cos(p)*w.z, k=dot(w.xy,w.xy); r.xy-=w.xy*w.z*sin(p); r.z-=k*c; r.w+=c; } o=r; }`,
      { W: val(this.bv) }
    );
    this.pD = new Pass(
      `uniform vec4 W[44]; in vec2 vUv; out vec4 o; void main(){ vec2 x=vUv*6.4; vec4 r=vec4(0.); for(int i=0;i<44;i++){ vec4 w=W[i]; float p=dot(w.xy,x)+w.w, c=cos(p)*w.z, k=dot(w.xy,w.xy); r.xy-=w.xy*w.z*sin(p); r.z-=k*c; r.w+=c; } o=r; }`,
      { W: val(this.wv) }
    );
  }
  ripples(dt) {
    const r = this.r;
    if (!this.ripOn) {
      this.nq = 0;
      return;
    }
    const n = Math.max(1, Math.min(5, Math.ceil(dt / (this.lite ? 0.0168 : 0.0072)))),
      u = this.pRip.u;
    this.ig.instanceCount = this.nq;
    if (this.nq) {
      this.iq.clearUpdateRanges();
      this.iq.addUpdateRange(0, this.nq * 4);
      this.iq.needsUpdate = true;
    }
    this.ic.value.copy(this.rc);
    r.setRenderTarget(this.ripF);
    r.setClearColor(0, 0);
    r.clear();
    if (this.nq) r.render(this.is, quadCam);
    this.nq = 0;
    u.uC.value.copy(this.rc);
    u.uDt.value = dt / n;
    for (let i = 0; i < n; i++) {
      u.uK.value = i ? 0 : 1;
      u.tA.value = this.ripA.texture;
      u.tR.value = this.R.texture;
      u.tV.value = this.a.texture;
      this.pRip.render(r, this.ripB);
      [this.ripA, this.ripB] = [this.ripB, this.ripA];
    }
  }
  // a small drop on the surface: radius r (m), height a (m); only the ripple layer feels it
  drop(x, z, r, a) {
    if (this.nq >= this.MQ || Math.abs(x - this.rc.x) > 6.4 || Math.abs(z - this.rc.y) > 6.4) return;
    const i = this.nq++ * 4;
    this.fq[i] = x;
    this.fq[i + 1] = z;
    this.fq[i + 2] = Math.max(r, 0.05);
    this.fq[i + 3] = a;
  }
  splats() {
    this.MQ = 700;
    this.nq = 0;
    this.fq = new Float32Array(this.MQ * 4);
    {
      const g = (this.ig = new THREE.InstancedBufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
      this.iq = new THREE.InstancedBufferAttribute(this.fq, 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aA', this.iq);
      this.ic = val(new THREE.Vector2());
      const m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          depthTest: false,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneFactor,
          uniforms: { uC: this.ic },
          vertexShader:
            'in vec4 aA; uniform vec2 uC; out vec2 q; flat out float a; void main(){ q=position.xy; a=aA.w; gl_Position=vec4((aA.xy+position.xy*aA.z-uC)/6.4,0.,1.); }',
          fragmentShader:
            'precision highp float; in vec2 q; flat in float a; out vec4 o; void main(){ float r=dot(q,q); if(r>1.) discard; float k=(1.-r)*(1.-r); o=vec4(a*k*(1.-4.*r),0.,0.,1.); }',
        })
      );
      m.frustumCulled = false;
      this.is = new THREE.Scene();
      this.is.add(m);
    }
    this.MF = 900;
    this.fa = new Float32Array(this.MF * 4);
    this.fb = new Float32Array(this.MF * 4);
    this.nf = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.ia = new THREE.InstancedBufferAttribute(this.fa, 4).setUsage(THREE.DynamicDrawUsage);
    this.ib = new THREE.InstancedBufferAttribute(this.fb, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', this.ia);
    g.setAttribute('aB', this.ib);
    this.fg = g;
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        vertexShader: `in vec4 aA,aB; out vec2 q; flat out vec4 B; flat out float t; void main(){ q=position.xy; B=aB; t=aA.w; gl_Position=vec4((aA.xy+position.xy*aA.z)/${(L / 2).toFixed(2)},0.,1.); }`,
        fragmentShader: `precision highp float; in vec2 q; flat in vec4 B; flat in float t; out vec4 o; void main(){ float r=dot(q,q); if(r>1.) discard; float k=(1.-r)*(1.-r); if(t>.5) o=vec4(B.x*k*(1.-4.*r),q*B.y*k,B.w*k); else o=B*k; }`,
      })
    );
    m.frustumCulled = false;
    this.fs = new THREE.Scene();
    this.fs.add(m);
  }
  // changes depth (m), speed (m/s) and foam within radius r
  splat(x, z, r, dh, du = 0, dw = 0, foam = 0, type = 0) {
    if (!type && r < 1.1) {
      const a = clamp(dh * 0.5 + Math.hypot(du, dw) * 0.004, -0.012, 0.012);
      if (Math.abs(a) > 1e-4) this.drop(x, z, Math.min(r * 0.55, 0.3), a);
    }
    if (this.nf >= this.MF) return;
    const i = this.nf++ * 4;
    r = Math.max(r, 0.16);
    this.fa[i] = x;
    this.fa[i + 1] = z;
    this.fa[i + 2] = r;
    this.fa[i + 3] = type;
    this.fb[i] = dh;
    this.fb[i + 1] = du;
    this.fb[i + 2] = dw;
    this.fb[i + 3] = foam;
  }
  // a body moving through the water: it pushes a bow wave ahead, leaves a trough behind and rolls waves off to both sides
  wake(x, z, vx, vz, r, k) {
    const s = Math.hypot(vx, vz);
    if (s < 0.05) return;
    const a = Math.min(0.024, 0.008 * s) * k,
      ux = vx / s,
      uz = vz / s;
    this.drop(x + ux * r * 2.4, z + uz * r * 2.4, r * 1.5, a);
    this.drop(x - ux * r * 0.9, z - uz * r * 0.9, r * 1.2, -a);
    // legs and arms shake the surface: trains of short waves run out of the wake
    const o = Math.sin(this.time * 24) * Math.min(0.016, 0.007 * s) * k;
    for (const q of [-1, 1]) this.drop(x + ux * 0.3 - uz * r * q, z + uz * 0.3 + ux * r * q, 0.13, a * 0.3 + o * q);
  }
  // adds or removes a volume in m³
  volume(x, z, r, v, du = 0, dw = 0, foam = 0) {
    r = Math.max(r, 0.16);
    this.splat(x, z, r, v / ((Math.PI * r * r) / 3), du, dw, foam);
  }
  // impact: a ring of waves (energy ~ e)
  ring(x, z, r, e, foam = 0) {
    this.drop(x, z, Math.min(r * 0.4, 0.35), -Math.min(0.04, e * 0.014));
    this.splat(x, z, r, -Math.min(0.35, e * 0.05), Math.min(2.4, e * 0.5), 0, foam, 1);
  }

  setTerrain() {
    for (let i = 0; i < N * N; i++) {
      const s = (this.solid[i] = Math.max(this.ground[i], this.obst[i]));
      this.bd[i * 2] = s;
      this.bd[i * 2 + 1] = this.ground[i];
    }
    this.tB.needsUpdate = true;
  }
  touch(x0, z0, x1, z1) {
    x0 = clamp(x0, 0, N - 1);
    x1 = clamp(x1, 0, N - 1);
    z0 = clamp(z0, 0, N - 1);
    z1 = clamp(z1, 0, N - 1);
    for (let j = z0; j <= z1; j++)
      for (let i = x0; i <= x1; i++) {
        const k = j * N + i,
          old = this.solid[k],
          s = (this.solid[k] = Math.max(this.ground[k], this.obst[k]));
        // a wall that suddenly stands in the water must not lift the water up on its top
        if (s - old > 0.2 && old > -50) {
          this.cut ||= new Float32Array(N * N);
          this.cut[k] += s - old;
          this.cutOn = true;
        }
        this.bd[k * 2] = s;
        this.bd[k * 2 + 1] = this.ground[k];
      }
    this.tB.needsUpdate = true;
    this.ev.push([x0 - 6, z0 - 6, x1 + 6, z1 + 6, this.time]);
  }
  fill(levels) {
    // Float32Array with the water level (-99 = dry)
    this.clip(null);
    const t = new THREE.DataTexture(levels, N, N, THREE.RedFormat, THREE.FloatType);
    t.needsUpdate = true;
    this.pCl.u.tI.value = t;
    this.pCl.render(this.r, this.a);
    t.dispose();
    for (const w of [this.wA, this.wB]) {
      this.r.setRenderTarget(w);
      this.r.setClearColor(0, 0);
      this.r.clear();
    }
    for (let j = 0; j < this.PN; j++)
      for (let i = 0; i < this.PN; i++) {
        const k = (j * 4 + 2) * N + i * 4 + 2,
          h = Math.max(0, levels[k] - this.solid[k]),
          m = (j * this.PN + i) * 4;
        this.map[m] = h;
        this.map[m + 1] = h > 0.004 ? levels[k] : -99;
        this.map[m + 2] = this.map[m + 3] = 0;
      }
    for (const w of [this.ripA, this.ripB]) {
      this.r.setRenderTarget(w);
      this.r.clear();
    }
    for (const p of this.pbos)
      if (p.s) {
        this.r.getContext().deleteSync(p.s);
        p.s = null;
      }
    this.nf = 0;
    this.pour = 0;
    this.hist = [];
    this.ev = [];
    this.fullN = 10;
    this.deep = 0;
    this.kept = 0;
    this.cutOn = false;
    this.cut?.fill(0);
    this.gt = 0;
    this.top0 = this.srcLevel;
    for (let k = 0; k < N * N; k += 3) if (levels[k] > this.solid[k]) this.top0 = Math.max(this.top0, levels[k]);
    for (let k = 0; k < N * N; k += 3) this.deep = Math.max(this.deep, levels[k] - this.solid[k]);
    this.clip(null);
    this.r.setRenderTarget(this.b);
    this.r.clear();
    this.derive(0);
  }
  // rectangle with water (with a margin) from the last readings: the rest of the map costs nothing
  region() {
    if (this.fullN > 0) {
      this.fullN--;
      return [0, 0, N, N];
    }
    const P = this.PN,
      m = this.map;
    if (this.fresh2) {
      this.fresh2 = false;
      let a = P,
        b = P,
        c = -1,
        d = -1,
        mx = 0;
      for (let j = 0; j < P; j++)
        for (let i = 0; i < P; i++)
          if (m[(j * P + i) * 4] > 0.0002) {
            if (m[(j * P + i) * 4] > mx) mx = m[(j * P + i) * 4];
            if (i < a) a = i;
            if (i > c) c = i;
            if (j < b) b = j;
            if (j > d) d = j;
          }
      this.deep = mx;
      this.hist.push(c < 0 ? null : [a * 4 - 14, b * 4 - 14, c * 4 + 18, d * 4 + 18]);
      if (this.hist.length > 6) this.hist.shift();
    }
    let q = [N, N, 0, 0];
    const add = (a, b, c, d) => {
      q[0] = Math.min(q[0], a);
      q[1] = Math.min(q[1], b);
      q[2] = Math.max(q[2], c);
      q[3] = Math.max(q[3], d);
    };
    for (const h of this.hist) if (h) add(...h);
    for (const t of this.ev) if (this.time - t[4] < 0.35) add(t[0], t[1], t[2], t[3]);
    this.ev = this.ev.filter(t => this.time - t[4] < 0.35);
    if (q[2] <= q[0]) q = [0, 0, 8, 8];
    return [clamp(q[0], 0, N - 1), clamp(q[1], 0, N - 1), clamp(q[2], 1, N), clamp(q[3], 1, N)].map(Math.round);
  }
  clip(b) {
    for (const t of [this.a, this.b, this.R, this.nrm, this.force]) {
      t.scissorTest = !!b;
      if (b) t.scissor.set(b[0], b[1], b[2] - b[0], b[3] - b[1]);
    }
  }
  step(dt) {
    if (this.frozen) {
      this.time += dt;
      this.nf = 0;
      this.derive(dt);
      this.ripples(dt);
      return;
    }
    if (this.rain > 0.0005) this.fullN = Math.max(this.fullN, 2);
    if (this.nf) {
      let a = 1e9,
        b = 1e9,
        c = -1e9,
        d = -1e9;
      for (let i = 0; i < this.nf; i++) {
        const x = this.fa[i * 4],
          z = this.fa[i * 4 + 1],
          R = this.fa[i * 4 + 2] + 1;
        a = Math.min(a, x - R);
        b = Math.min(b, z - R);
        c = Math.max(c, x + R);
        d = Math.max(d, z + R);
      }
      const g = v => (v / L + 0.5) * N;
      this.ev.push([g(a), g(b), g(c), g(d), this.time]);
    }
    const box = (this.box = this.region());
    this.clip(box);
    const r = this.r,
      go = p => {
        this.uS.value = this.a.texture;
        p.render(r, this.b);
        [this.a, this.b] = [this.b, this.a];
      };
    this.time += dt;
    this.fg.instanceCount = this.nf;
    if (this.nf)
      for (const a of [this.ia, this.ib]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.nf * 4);
        a.needsUpdate = true;
      }
    r.setRenderTarget(this.force);
    r.setClearColor(0, 0);
    r.clear();
    if (this.nf) r.render(this.fs, quadCam);
    this.nf = 0;
    const u = this.pAdv.u,
      v = this.pH.u;
    u.uT.value = this.time;
    u.uWind.value = this.wind;
    u.uRain.value = this.rain;
    v.uSrc.value = this.srcOn;
    v.uSL.value = this.srcLevel;
    v.uKL.value = this.sinkLevel;
    this.pour = Math.max(0, (this.pour || 0) - dt);
    v.uAdd.value = this.pour > 0 ? 0.06 : 0;
    this.uDt.value = dt;
    if (this.cutOn) {
      this.cutOn = false;
      this.tC ||= new THREE.DataTexture(this.cut, N, N, THREE.RedFormat, THREE.FloatType);
      this.tC.needsUpdate = true;
      this.pCut.u.tC.value = this.tC;
      go(this.pCut);
      r.initTexture?.(this.tC);
      this.cut.fill(0);
    }
    go(this.pAdv);
    // waves run faster in deep water: a step must be shorter than the time a wave needs to cross a cell, at any quality and frame rate.
    // When even eight steps are too few, the water runs a little slower instead of breaking up.
    const most = Math.min(this.lite ? 0.0095 : 0.0062, (0.4 * DX) / Math.sqrt(9.81 * Math.max(0.8, (this.deep || 1) * 1.15))),
      n = clamp(Math.ceil(dt / most - 0.01), 1, 8);
    u.uLite.value = this.lite ? 1 : 0;
    this.uDt.value = Math.min(dt / n, most);
    for (let i = 0; i < n; i++) {
      go(this.pVel);
      go(this.pH);
    }
    this.guard(dt);
    this.derive(dt);
    this.ripples(dt);
  }
  // last line of defence: a copy of the healthy water is kept, and if the surface ever breaks up into spikes, the copy comes back calm
  guard(dt) {
    this.gt = (this.gt || 0) + dt;
    if (!this.fresh3 || this.gt < 0.15) return;
    this.fresh3 = false;
    const P = this.PN,
      m = this.map;
    let c = 0,
      n = 0,
      sum = 0;
    for (let k = 0; k < P * P * 4; k += 4) {
      const y = m[k + 1];
      if (y < -50 || m[k] < 0.05) continue;
      n++;
      sum += y;
      if (!(y < this.top0 + 5)) c++;
    }
    this.spikes = c;
    const g = (this.good ||= [makeRT(N, N, THREE.FloatType), makeRT(N, N, THREE.FloatType)]);
    if (this.kept && c > 7) {
      this.rescued = (this.rescued || 0) + 1;
      this.clip(null);
      this.pCp.u.tI.value = g[this.kept > 1 ? this.gi ^ 1 : this.gi].texture;
      this.pCp.render(this.r, this.a);
      this.fullN = 8;
      this.gt = -0.5;
      return;
    }
    if (this.gt > 1.5 || !this.kept) {
      this.gt = 0.15;
      this.gi = (this.gi || 0) ^ 1;
      const t = g[this.gi];
      this.pCp.u.tI.value = this.a.texture;
      this.pCp.u.uV.value = 1;
      this.pCp.render(this.r, t);
      this.pCp.u.uV.value = 0;
      this.kept = Math.min(2, (this.kept || 0) + 1);
      if (n) this.top0 = Math.max(this.top0, sum / n); // a place that is being filled on purpose
    }
  }
  derive(dt) {
    const r = this.r;
    this.uS.value = this.a.texture;
    this.pR.render(r, this.R);
    this.pN.render(r, this.nrm);
    const amp = 0.5 + this.wind * 1.1;
    this.wr.forEach((w, i) => {
      const k = Math.hypot(w[0], w[1]);
      this.wv[i].set(w[0], w[1], (0.02 * amp) / k, w[2] - Math.sqrt(9.81 * k + 7.3e-5 * k * k * k) * this.time);
    });
    if (!this.lite || this.fr % 2) this.pD.render(r, this.det);
    const ab = this.calm ? 0.1 : 0.2 + this.wind * 0.42;
    this.br.forEach((w, i) => {
      const k = Math.hypot(w[0], w[1]);
      this.bv[i].set(w[0], w[1], (0.036 * ab) / k, w[2] - Math.sqrt(9.81 * k) * this.time);
    });
    if (!this.lite || !(this.fr % 2)) this.pB.render(r, this.big);
    this.fr = (this.fr || 0) + 1;
    this.wd = (this.wd || 0) + dt;
    if (this.fr % 4 === 0) {
      this.pW.u.tW.value = this.wA.texture;
      this.pW.u.uK.value = this.wd * 0.012;
      this.wd = 0;
      this.pW.render(r, this.wB);
      [this.wA, this.wB] = [this.wB, this.wA];
    }
    // read back to the CPU at most 50 times a second: more only stalls the GPU
    this.rd = (this.rd || 0) + dt;
    if (!dt || this.rd > 0.02 || this.fullN > 0) {
      this.rd = 0;
      this.pP.render(r, this.probe);
      this.read();
    }
  }
  read() {
    const gl = this.r.getContext(),
      n = this.map.byteLength;
    if (!this.pbos.length)
      for (let i = 0; i < 3; i++) {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b);
        gl.bufferData(gl.PIXEL_PACK_BUFFER, n, gl.STREAM_READ);
        this.pbos.push({ b, s: null });
      }
    for (let i = 0; i < 3; i++) {
      const p = this.pbos[(this.pi + i) % 3];
      if (!p.s) continue;
      const st = gl.clientWaitSync(p.s, 0, 0);
      if (st === gl.ALREADY_SIGNALED || st === gl.CONDITION_SATISFIED) {
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, p.b);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.map);
        gl.deleteSync(p.s);
        p.s = null;
        this.fresh = this.fresh2 = this.fresh3 = true;
      }
    }
    const p = this.pbos[this.pi];
    if (!p.s) {
      this.r.setRenderTarget(this.probe);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, p.b);
      gl.readPixels(0, 0, this.PN, this.PN, gl.RGBA, gl.FLOAT, 0);
      p.s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      this.pi = (this.pi + 1) % 3;
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  }
  // CPU: water level y (-99 when dry), depth h, speed
  sample(x, z, o) {
    const P = this.PN,
      fx = clamp((x / L + 0.5) * P - 0.5, 0, P - 1.001),
      fz = clamp((z / L + 0.5) * P - 0.5, 0, P - 1.001),
      ix = fx | 0,
      iz = fz | 0,
      tx = fx - ix,
      tz = fz - iz,
      m = this.map,
      i = (iz * P + ix) * 4;
    let w = 0,
      y = 0,
      u = 0,
      v = 0;
    const g = this.solidAt(x, z);
    for (let k = 0; k < 4; k++) {
      const j = i + (k & 1 ? 4 : 0) + (k & 2 ? P * 4 : 0),
        a = (k & 1 ? tx : 1 - tx) * (k & 2 ? tz : 1 - tz) + 0.0001;
      if (m[j + 1] > -50) {
        w += a;
        y += m[j + 1] * a;
        u += m[j + 2] * a;
        v += m[j + 3] * a;
      }
    }
    if (w < 0.02) {
      o.y = -99;
      o.h = o.u = o.w = 0;
      return o;
    }
    o.y = y / w;
    o.h = Math.max(0, o.y - g);
    if (o.h < 0.004) {
      o.y = -99;
    } else if (o.h > 0.1) {
      let b = 0;
      for (const q of this.bv) b += q.z * Math.cos(q.x * x + q.y * z + q.w);
      o.y += b * smooth(0.08, 1.2, o.h);
    }
    o.u = u / w;
    o.w = v / w;
    return o;
  }
  // mean level without ripples (for reflections)
  level(x, z) {
    const P = this.PN,
      i = clamp(((x / L + 0.5) * P) | 0, 1, P - 2),
      j = clamp(((z / L + 0.5) * P) | 0, 1, P - 2),
      m = this.map;
    let s = 0,
      n = 0;
    for (let b = -1; b < 2; b++)
      for (let a = -1; a < 2; a++) {
        const y = m[((j + b) * P + i + a) * 4 + 1];
        if (y > -50) {
          s += y;
          n++;
        }
      }
    return n ? s / n : -99;
  }
  idx(x, z) {
    return clamp(((z / L + 0.5) * N) | 0, 0, N - 1) * N + clamp(((x / L + 0.5) * N) | 0, 0, N - 1);
  }
  solidAt(x, z) {
    return this.solid[this.idx(x, z)];
  }
  groundAt(x, z) {
    const fx = clamp((x / L + 0.5) * N - 0.5, 0, N - 1.001),
      fz = clamp((z / L + 0.5) * N - 0.5, 0, N - 1.001),
      i = fx | 0,
      j = fz | 0,
      a = fx - i,
      b = fz - j,
      g = this.ground,
      k = j * N + i;
    return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + N] * (1 - a) + g[k + N + 1] * a) * b;
  }
  // volume in the zone of the task (m³)
  zone() {
    let v = 0;
    const P = this.PN,
      A = (L / P) ** 2;
    for (let i = 0; i < P * P; i++) if (this.zm[i]) v += this.map[i * 4];
    return v * A;
  }
}
