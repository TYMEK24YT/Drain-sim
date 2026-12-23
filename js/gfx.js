// Graphics: wet and underwater materials, ground from a texture array, water surface and post processing.
import * as THREE from 'three';
import { Pass, makeRT, val, bake, fb, H, pn, mix, clamp, N, L, DX } from './core.js';

export const G = {
  tR: val(null),
  tN: val(null),
  tS: val(null),
  tDet: val(null),
  tBig: val(null),
  tRip: val(null),
  uRipC: val(new THREE.Vector4(0, 0, 0, 0)),
  uTorch: val(new THREE.Vector4(0, 0, 0, 0)),
  uTorchD: val(new THREE.Vector3(0, 0, -1)),
  uRain: val(0),
  tWet: val(null),
  tSky: val(null),
  uTime: val(0),
  uWind: val(0.4),
  uSunDir: val(new THREE.Vector3(0, 1, 0)),
  uSunT: val(new THREE.Vector3(0, -1, 0)),
  uSunCol: val(new THREE.Vector3(1, 1, 1)),
  uAmb: val(new THREE.Vector3(1, 1, 1)),
  uAbs: val(new THREE.Vector3(0.5, 0.3, 0.35)),
  uScat: val(new THREE.Vector3(0.1, 0.12, 0.08)),
  uRoom: val(new THREE.Vector4(0, 0, 0, 0)),
  uRoomY: val(3),
  uDark: val(1),
  uLamp: val(Array.from({ length: 6 }, () => new THREE.Vector4())),
  uLampCol: val(new THREE.Vector3(1, 0.82, 0.6)),
};
export const LIB = `
uniform sampler2D tR,tN,tDet,tBig,tRip; uniform vec4 uRipC,uTorch; uniform vec3 uTorchD; uniform float uTime,uWind,uRoomY,uRain,uDark; uniform vec3 uSunDir,uSunT,uSunCol,uAmb,uAbs,uScat,uLampCol; uniform vec4 uRoom,uLamp[6];
const float LL=${L.toFixed(1)};
vec4 wR(vec2 x){ vec2 u=x/LL+.5; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) return vec4(-99.,0.,0.,0.); return textureLod(tR,u,0.); }
// ripples: h in a 12.8 m window that follows the player (texture repeats, edges fade out)
float ripK(vec2 x){ vec2 e=abs(x-uRipC.xy); return uRipC.z*smoothstep(6.3,4.6,max(e.x,e.y)); }
vec3 ripN(vec2 x){ float k=ripK(x); if(k<=0.) return vec3(0.); vec2 u=x/12.8; const float e=1./512.; float c=textureLod(tRip,u,0.).x,l=textureLod(tRip,u-vec2(e,0.),0.).x,r=textureLod(tRip,u+vec2(e,0.),0.).x,b=textureLod(tRip,u-vec2(0.,e),0.).x,t=textureLod(tRip,u+vec2(0.,e),0.).x; return vec3((r-l)*20.,(t-b)*20.,(l+r+b+t-4.*c)*1600.)*k; }
float caus(vec3 p,float d){ vec2 x=p.xz-uSunT.xz*(d/max(-uSunT.y,.3)); float a=.55+uWind; float l=textureLod(tN,x/LL+.5,1.5).w*.9+textureLod(tDet,x/6.4+.1,0.).z*2.6*a+textureLod(tDet,x.yx/3.1+.4,1.).z*1.5*a+textureLod(tBig,x/25.6,0.).z*smoothstep(.1,1.2,d)*2.2+clamp(ripN(x).z*.55,-6.,6.); float k=1.+min(d,1.8)*.25*l; float c=.80/max(abs(k),.17); return mix(1.,min(c,4.2),smoothstep(.02,.35,d)); }
bool room(vec3 p){ return uRoom.z>uRoom.x&&p.x>uRoom.x&&p.z>uRoom.y&&p.x<uRoom.z&&p.z<uRoom.w&&p.y<uRoomY; }
vec3 torch(vec3 p,vec3 n){ if(uTorch.w<=0.) return vec3(0.); vec3 l=uTorch.xyz-p; float r=dot(l,l); vec3 q=l/sqrt(r); float sp=smoothstep(.80,.97,dot(-q,uTorchD)); return vec3(1.,.93,.80)*uTorch.w*sp*max(dot(n,q)*.85+.15,0.)*smoothstep(.1,2.2,r)/(r+1.2); }
vec3 lamp0(vec3 p,vec3 n){ vec3 s=vec3(0.); for(int i=0;i<6;i++){ if(uLamp[i].w<=0.) continue; vec3 l=uLamp[i].xyz-p; float r=dot(l,l); s+=uLampCol*uLamp[i].w*max(dot(n,l)/sqrt(r)*.8+.2,0.)/(r+.6); } return s; }
vec3 lamps(vec3 p,vec3 n){ return torch(p,n)+lamp0(p,n); }`;

export function wet(m, o = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, o.uniforms || {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\n' + (o.vpars || ''))
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (o.vnorm || ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vert || ''))
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\n{ vec4 wp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n wp=instanceMatrix*wp;\n#endif\n vWP=(modelMatrix*wp).xyz; }`
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\n' + LIB + (o.pars || ''))
      .replace('#include <map_fragment>', (o.nomap ? '' : '#include <map_fragment>\n') + (o.map || ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.cmap || ''))
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\nvec4 wq=wR(vWP.xz); float wD=wq.y>.003||wq.w>.5?wq.x-vWP.y:-9.; bool wU=wD>0.&&wq.w>.5;\n${o.rough || '{ float w=smoothstep(-.10,-.01,wD); diffuseColor.rgb*=1.-.3*w; roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.18),w); }'}`
      )
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.nrm || ''))
      .replace(
        '#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin
          .replace(
            /getShadow\( directionalShadowMap\[ i \]([^;]*?)vDirectionalShadowCoord\[ i \] \)/,
            m => `mix(${m},1.,smoothstep(.40,.49,max(abs(vDirectionalShadowCoord[i].x-.5),abs(vDirectionalShadowCoord[i].y-.5))))`
          )
          .replace(
            'getDirectionalLightInfo( directionalLight, directLight );',
            `getDirectionalLightInfo( directionalLight, directLight );\n if(wU){ directLight.color*=caus(vWP,wD)*exp(-(uAbs+uScat*.6)*wD*1.15); }`
          )
      )
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>\n vec3 wN=inverseTransformDirection(normal,viewMatrix); { vec3 a=wU?exp(-(uAbs+uScat*.5)*wD*1.2):vec3(1.); if(!room(vWP)&&uTorch.w>0.) reflectedLight.directDiffuse+=torch(vWP,wN)*diffuseColor.rgb*.3183*a*(wU?mix(1.,caus(vWP,wD),.6):1.); if(room(vWP)){ a*=vec3(.46,.455,.45)*uDark; reflectedLight.directDiffuse+=lamps(vWP,wN)*diffuseColor.rgb*.3183*(wU?exp(-(uAbs+uScat*.5)*wD*1.2)*mix(1.,caus(vWP,wD),.65):vec3(1.)); irradiance=vec3(dot(irradiance,vec3(.34))); iblIrradiance=mix(vec3(dot(iblIrradiance,vec3(.34))),uAmb*2.4,.55); } irradiance*=a; iblIrradiance*=a;\n #if defined( RE_IndirectSpecular )\n radiance*=a*(wU?.3:1.);\n #endif\n }`
      );
  };
  m.customProgramCacheKey = () => 'w' + (o.key || '');
  return m;
}
export const std = (o, w) => wet(new THREE.MeshStandardMaterial(o), w);

// ---------- ground materials (layers of the texture array) ----------
export const MAT = { asphalt: 0, grass: 1, dirt: 2, paver: 3, tile: 4, wood: 5, sand: 6, pool: 7, concrete: 8 };
const SC = [3.2, 2.6, 2.4, 1.6, 1.2, 1.6, 2.2, 1.5, 3]; // tile size in metres
const cell = (u, w, nx, ny, off = 0) => {
  const y = w * ny,
    j = Math.floor(y),
    x = u * nx + (j % 2) * off,
    i = Math.floor(x);
  return [((i % nx) + nx) % nx, j, x - i, y - j];
};
// thousands of tiny blades painted in random directions, so the lawn has no grain and no seams
let BL = null;
function blades() {
  if (BL) return BL;
  const S = 512,
    h = new Float32Array(S * S),
    t = new Float32Array(S * S);
  let s = 1;
  const R = () => H(s++, 7, 77);
  for (let k = 0; k < 21000; k++) {
    let x = R() * S,
      y = R() * S,
      a = R() * 6.2832;
    const n = 9 + R() * 17,
      v = 0.25 + R() * 0.75,
      b = (R() - 0.5) * 0.09,
      z = 0.35 + (0.65 * k) / 21000;
    for (let i = 0; i < n; i++) {
      const q = i / n,
        w = q < 0.7 ? 1 : 0;
      for (let e = 0; e <= w; e++) {
        const j = (((y + e * Math.cos(a)) | 0) & 511) * S + (((x - e * Math.sin(a)) | 0) & 511),
          l = z * (0.45 + 0.55 * q);
        if (l > h[j]) {
          h[j] = l;
          t[j] = v * (0.55 + 0.45 * q);
        }
      }
      x += Math.cos(a);
      y += Math.sin(a);
      a += b;
    }
  }
  return (BL = { h, t });
}
const GM = [
  (u, w) => {
    const a = fb(u * 90, w * 90, 90, 3, 3),
      b = fb(u * 6, w * 6, 6, 9, 4),
      s = pn(u * 150, w * 150, 150, 31),
      cr = Math.abs(fb(u * 5, w * 5, 5, 50, 5) - 0.5),
      k = cr < 0.006 ? 0.45 : 1;
    const g = (0.13 + a * 0.1 + b * 0.05 + (s > 0.8 ? 0.1 : 0)) * k;
    return [g, g * 1.005, g * 1.02, a * 0.9 + s * 0.5 - (k < 1 ? 0.8 : 0), 0.86];
  },
  (u, w) => {
    const q = blades(),
      i = (((w * 512) | 0) & 511) * 512 + (((u * 512) | 0) & 511),
      h = q.h[i],
      t = q.t[i],
      b = fb(u * 5, w * 5, 5, 15, 4),
      a = fb(u * 16, w * 16, 16, 5, 3);
    const c = mix(mix([0.085, 0.15, 0.03], [0.2, 0.31, 0.075], clamp(t * 0.75 + a * 0.4, 0, 1)), [0.33, 0.3, 0.13], Math.max(0, b - 0.5) * 1.5);
    return [...c.map(x => x * (0.42 + h * 0.72)), h * 1.7, 0.95];
  },
  (u, w) => {
    const a = fb(u * 9, w * 9, 9, 7, 6),
      b = fb(u * 60, w * 60, 60, 17, 3),
      st = pn(u * 34, w * 34, 34, 27);
    const c = mix([0.15, 0.095, 0.055], [0.34, 0.235, 0.15], a * 0.8 + b * 0.35);
    return [...(st > 0.87 ? mix(c, [0.42, 0.38, 0.33], 0.7) : c), a * 1.6 + b * 0.8 + (st > 0.87 ? 0.6 : 0), 0.97];
  },
  (u, w) => {
    const [i, j, x, y] = cell(u, w, 8, 16, 0.5),
      e = Math.min(Math.min(x, 1 - x) * 2, Math.min(y, 1 - y)),
      g = clamp((e - 0.04) / 0.1, 0, 1),
      t = H(i, j, 3),
      n = fb(u * 70, w * 70, 70, 4, 3);
    return [...mix([0.13, 0.12, 0.11], mix([0.4, 0.385, 0.37], [0.56, 0.53, 0.5], t * 0.7 + n * 0.5), g), g * 1.3 + n * 0.4, 0.88];
  },
  (u, w) => {
    const [i, j, x, y] = cell(u, w, 4, 4),
      e = Math.min(x, 1 - x, y, 1 - y),
      g = clamp((e - 0.012) / 0.012, 0, 1),
      t = H(i, j, 3),
      v = Math.pow(1 - Math.abs(fb(u * 4 + i * 3, w * 4 + j * 5, 9973, 8, 5) * 2 - 1), 9);
    return [
      ...mix([0.42, 0.41, 0.39], mix(mix([0.74, 0.73, 0.7], [0.82, 0.81, 0.78], t), [0.52, 0.51, 0.5], v * 0.5), g),
      g * 0.8,
      g > 0.5 ? 0.22 : 0.8,
    ];
  },
  (u, w) => {
    const [i, j, x, y] = cell(w, u, 2, 10, 0.5),
      e = Math.min(Math.min(x, 1 - x) * 8, Math.min(y, 1 - y)),
      g = clamp((e - 0.02) / 0.03, 0, 1),
      t = H(i, j, 9),
      gr = fb(y * 9 + i * 7 + j * 3, w * 7, 9973, 11 + j, 5);
    return [...mix([0.06, 0.035, 0.02], mix([0.3, 0.165, 0.075], [0.54, 0.34, 0.175], gr * 0.85 + t * 0.35 - 0.1), g), g + gr * 0.15, 0.42];
  },
  (u, w) => {
    const a = fb(u * 7, w * 7, 7, 3, 5),
      s = pn(u * 60, w * 60, 60, 13),
      b = pn(u * 120, w * 120, 120, 14);
    const g = mix([0.4, 0.35, 0.27], [0.63, 0.57, 0.46], a * 0.6 + s * 0.5);
    return [...g.map(x => x * (0.75 + b * 0.4)), s * 1.6 + b * 0.7, 0.93];
  },
  (u, w) => {
    const [i, j, x, y] = cell(u, w, 10, 10),
      e = Math.min(x, 1 - x, y, 1 - y),
      g = clamp((e - 0.02) / 0.016, 0, 1),
      t = H(i, j, 5);
    return [...mix([0.45, 0.55, 0.57], mix([0.5, 0.72, 0.78], [0.66, 0.82, 0.86], t), g), g * 0.8, g > 0.5 ? 0.18 : 0.8];
  },
  (u, w) => {
    const a = fb(u * 7, w * 7, 7, 3, 6),
      b = pn(u * 140, w * 140, 140, 9),
      [i, j, x, y] = cell(u, w, 1, 1),
      e = Math.min(x, 1 - x, y, 1 - y),
      k = e < 0.0025 ? 0.84 : 1;
    const g = (0.4 + a * 0.22 + b * 0.05) * k;
    return [g, g * 0.985, g * 0.95, a * 0.5 + b * 0.3 - (k < 1 ? 0.4 : 0), 0.84];
  },
];
export function buildArrays(onP) {
  const S = 512,
    n = GM.length,
    c = new Uint8Array(S * S * 4 * n),
    m = new Uint8Array(S * S * 4 * n);
  const step = i => {
    const r = bake(S, S, GM[i], [1.3, 2.2, 1.6, 1.5, 1.1, 1.2, 1.4, 1, 1.1][i]);
    c.set(r.c, S * S * 4 * i);
    m.set(r.n, S * S * 4 * i);
    onP?.((i + 1) / n);
  };
  const mk = (d, s) => {
    const t = new THREE.DataArrayTexture(d, S, S, n);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (s) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return (async () => {
    for (let i = 0; i < n; i++) {
      step(i);
      await new Promise(r => setTimeout(r, 0));
    }
    return { col: mk(c, true), nrm: mk(m) };
  })();
}
const PATCH = 64,
  PS = PATCH * DX;
function patchGeo(n) {
  const p = [],
    ix = [],
    q = n + 1;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push((i / n) * PS, 0, (j / n) * PS);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = j * q + i;
      ix.push(a, a + q, a + 1, a + 1, a + q, a + q + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      new Float32Array(p.length).map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3
    )
  );
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
  g.setIndex(ix);
  return g;
}

export class Terrain {
  constructor(scene, flow, arr) {
    this.flow = flow;
    this.mat = new Uint8Array(N * N);
    this.tM = new THREE.DataTexture(this.mat, N, N, THREE.RedFormat);
    this.tM.minFilter = this.tM.magFilter = THREE.NearestFilter;
    const U = (this.U = { tG: val(flow.tB), tMt: val(this.tM), aC: val(arr.col), aN: val(arr.nrm), uSc: val(SC), tWet: G.tWet });
    const m = wet(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), {
      key: 'terrain',
      uniforms: U,
      nomap: true,
      vpars: 'uniform sampler2D tG;',
      vert: `{ vec2 x=(instanceMatrix*vec4(transformed,1.)).xz/${L.toFixed(1)}+.5; transformed.y=textureLod(tG,x,0.).g; }`,
      pars: `uniform sampler2D tG,tMt,tWet; uniform highp sampler2DArray aC,aN; uniform float uSc[9]; vec3 tnS; float hh(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1.,0.)),f.x),mix(hh(i+vec2(0.,1.)),hh(i+1.),f.x),f.y); }
 int mt(vec2 x){ return int(texelFetch(tMt,clamp(ivec2((x/LL+.5)*${N}.),ivec2(0),ivec2(${N - 1})),0).r*255.+.5); } bool nat(int m){ return m==1||m==2||m==6; }`,
      map: `vec2 gx=vWP.xz; int m0=mt(gx); if(nat(m0)){ vec2 nz=vec2(vn(gx*3.1),vn(gx*3.1+9.))-.5; nz+=(vec2(vn(gx*9.),vn(gx*9.+4.))-.5)*.5; int m1=mt(gx+nz*.55); if(nat(m1)) m0=m1; } float sc=uSc[m0]; vec2 gu=gx/sc; float e1=dot(dFdx(gx),dFdx(gx))+dot(dFdy(gx),dFdy(gx));
 vec2 dX=dFdx(gx)/sc,dY=dFdy(gx)/sc; vec4 gc=textureGrad(aC,vec3(gu,float(m0)),dX,dY); vec4 gn=textureGrad(aN,vec3(gu,float(m0)),dX,dY); if(nat(m0)){ vec2 g2=gx.yx/(sc*3.7)+.37; vec4 c2=textureGrad(aC,vec3(g2,float(m0)),dX.yx*.27,dY.yx*.27); gc.rgb=mix(gc.rgb,c2.rgb,.45)*(.78+.44*vn(gx*.35)); } else gc.rgb*=.88+.24*vn(gx*.45); diffuseColor.rgb*=gc.rgb;`,
      rough: `roughnessFactor=gc.a; float wv=texture2D(tWet,vWP.xz/LL+.5).r; float ww=smoothstep(.02,.5,wv); float por=nat(m0)?1.:m0==4||m0==7?.25:.75; diffuseColor.rgb*=1.-.50*ww*por; roughnessFactor=mix(roughnessFactor,nat(m0)?.45:.13,ww*.9);`,
      nrm: `{ vec2 u=vWP.xz/LL+.5; float t=1./${N}.; float a=textureLod(tG,u-vec2(t,0.),0.).g,b=textureLod(tG,u+vec2(t,0.),0.).g,c=textureLod(tG,u-vec2(0.,t),0.).g,d=textureLod(tG,u+vec2(0.,t),0.).g; vec3 n=normalize(vec3(a-b,${(2 * DX).toFixed(3)},c-d)); vec2 k=(gn.xy*2.-1.)*(1.-.5*ww); n=normalize(vec3(n.x*1.+k.x*n.y,n.y,n.z+k.y*n.y)); normal=normalize((viewMatrix*vec4(n,0.)).xyz); }`,
    });
    this.mesh = new THREE.InstancedMesh(patchGeo(PATCH), m, 64);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.fr = new THREE.Frustum();
    this.mm = new THREE.Matrix4();
    this.bx = new THREE.Box3();
  }
  // visible pieces of ground and water
  cull(cam, water) {
    this.fr.setFromProjectionMatrix(this.mm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let n = 0,
      a = 0,
      b = 0;
    const M = new THREE.Matrix4(),
      mp = this.flow.map,
      P = this.flow.PN,
      c = P / 8,
      cp = cam.position;
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 8; i++) {
        const x = i * PS - L / 2,
          z = j * PS - L / 2;
        this.bx.min.set(x, -7, z);
        this.bx.max.set(x + PS, 5, z + PS);
        if (!this.fr.intersectsBox(this.bx)) continue;
        M.makeTranslation(x, 0, z);
        this.mesh.setMatrixAt(n++, M);
        if (!water) continue;
        let w = false;
        for (let q = Math.max(0, j * c - 1); q < Math.min(P, (j + 1) * c + 1) && !w; q++)
          for (let p = Math.max(0, i * c - 1); p < Math.min(P, (i + 1) * c + 1); p++)
            if (mp[(q * P + p) * 4] > 0.002) {
              w = true;
              break;
            }
        if (!w) continue;
        const d = Math.hypot(x + PS / 2 - cp.x, z + PS / 2 - cp.z);
        if (d < 13) water.near.setMatrixAt(a++, M);
        else water.far.setMatrixAt(b++, M);
      }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (!water) return;
    water.near.count = a;
    water.far.count = b;
    for (const m of [this.mesh, water.near, water.far]) m.instanceMatrix.needsUpdate = true;
  }
}

function bubbles() {
  const S = 256,
    d = new Uint8Array(S * S * 4),
    a = new Float32Array(S * S),
    b = new Float32Array(S * S);
  let s = 1;
  const R = () => H(s++, 11, 5);
  for (const [c, r0, r1] of [
    [90, 7, 12],
    [500, 3, 7],
    [3200, 1.2, 3],
  ])
    for (let i = 0; i < c; i++) {
      const cx = R() * S,
        cy = R() * S,
        r = r0 + (r1 - r0) * R() * R(),
        q = Math.ceil(r),
        t = 0.55 + 0.45 * R();
      for (let y = -q; y <= q; y++)
        for (let x = -q; x <= q; x++) {
          const l = Math.hypot(x, y) / r;
          if (l > 1) continue;
          const k = (((((cy + y) | 0) % S) + S) % S) * S + (((((cx + x) | 0) % S) + S) % S);
          a[k] = Math.min(1, (Math.pow(l, 5) * 0.75 + 0.3 + 0.5 * Math.max(0, 1 - Math.hypot(x / r + 0.35, y / r + 0.35) * 3.4)) * t + 0.1);
          b[k] = 1;
        }
    }
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      d[i * 4] = a[i] * 255;
      d[i * 4 + 1] = b[i] * 255;
      d[i * 4 + 2] = clamp(fb((x / S) * 5, (y / S) * 5, 5, 40, 5) * 265, 0, 255);
      d[i * 4 + 3] = 255;
    }
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export class Gfx {
  constructor(r, flow, scene, cam) {
    Object.assign(this, { r, flow, scene, cam });
    this.fx = new THREE.Scene();
    this.exposure = 0.3;
    this.lens = 0;
    this.frame = 0;
    this.msaa = 4;
    this.bub = bubbles();
    this.S = {
      tScene: val(null),
      tDepth: val(null),
      tBehind: val(null),
      tBub: val(this.bub),
      tSh: val(null),
      uSM: val(new THREE.Matrix4()),
      uVP: val(new THREE.Matrix4()),
      uIVP: val(new THREE.Matrix4()),
      uCam: val(new THREE.Vector3()),
      uUnder: val(0),
      uFrame: val(0),
      uRes: val(new THREE.Vector2()),
      uSteps: val(14),
      tRf: val(null),
      uRfM: val(new THREE.Matrix4()),
      uRfY: val(0),
      uRfOn: val(0),
      uSoft: val(0), // 0 = sun, near 1 = clouds: no sharp shadows on the water
    };
    this.rc = new THREE.PerspectiveCamera();
    this.planar = true;
    this.rfY = -99;
    this.hide = [];
    this.water();
    this.post();
  }
  water() {
    const m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      side: THREE.DoubleSide,
      uniforms: { ...G, ...this.S },
      vertexShader: `uniform sampler2D tR,tBig,tRip; uniform vec4 uRipC; out vec3 P; out vec2 U; void main(){ vec3 p=(instanceMatrix*vec4(position,1.)).xyz; U=p.xz/${L.toFixed(1)}+.5; vec4 q=textureLod(tR,U,0.); p.y=q.x+textureLod(tBig,p.xz/25.6,0.).w*smoothstep(.08,1.2,q.y); { vec2 e=abs(p.xz-uRipC.xy); p.y+=textureLod(tRip,p.xz/12.8,0.).x*uRipC.z*smoothstep(6.3,4.6,max(e.x,e.y)); } P=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader:
        `precision highp float; ` +
        LIB +
        `
#include <packing>
uniform sampler2D tS,tScene,tDepth,tBub,tSh,tRf; uniform mat4 uRfM; uniform float uRfY,uRfOn,uSoft; uniform samplerCube tSky; uniform mat4 uVP,uIVP,uSM; uniform vec3 uCam; uniform float uUnder; uniform vec2 uRes; uniform int uSteps; in vec3 P; in vec2 U; out vec4 o;
vec3 wp(vec2 u,float z){ vec4 q=uIVP*vec4(vec3(u,z)*2.-1.,1.); return q.xyz/q.w; }
vec2 hash2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
// rings from rain drops
vec2 rip(vec2 x){ vec2 s=vec2(0.); for(int k=0;k<3;k++){ vec2 g=x*(2.6+float(k)*1.3)+float(k)*7.3, id=floor(g); float t=uTime*1.7+hash2(id).x, c=floor(t), f=t-c; vec2 d=g-id-(hash2(id+c*3.1)*.5+.25); float l=length(d), w=(l-f*.42)*24.; s+=d/(l+.01)*sin(w)*exp(-w*w*.10)*(1.-f)*(1.-f)*smoothstep(.5,.35,l); } return s; }
float fres(float c){ c=clamp(c,0.,1.); float g=sqrt(.7769+c*c); float a=(g-c)/(g+c),b=(c*(g+c)-1.)/(c*(g-c)+1.); return .5*a*a*(1.+b*b); }
float shad(vec3 p){ vec4 q=uSM*vec4(p,1.); if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) return 1.; vec2 z=vec2(textureSize(tSh,0)),g=q.xy*z-.5,f=fract(g); ivec2 b=ivec2(floor(g)); float s=0.; for(int j=-1;j<=2;j++) for(int i=-1;i<=2;i++){ float a=(i==-1?1.-f.x:i==2?f.x:1.)*(j==-1?1.-f.y:j==2?f.y:1.); s+=a*step(q.z-.0014,unpackRGBAToDepth(texelFetch(tSh,b+ivec2(i,j),0))); } return mix(s/9.,1.,uSoft); }
void main(){
  vec4 w=texture(tR,U); if(w.w<.02) discard; float h=w.y; vec4 nm=texture(tN,U); vec2 vel=texture(tS,U).yz; float sp=length(vel);
  vec3 V=uCam-P; float dist=length(V); V/=dist; bool in_=room(P); float sh=in_?0.:shad(vec3(P.x,w.x,P.z)); vec3 sun=uSunCol*sh, amb=in_?uAmb*.4*uDark+lamp0(P,vec3(0.,1.,0.))*.3183+torch(P,vec3(0.,1.,0.))*.05:uAmb+torch(P,vec3(0.,1.,0.))*.06;
  // ripples carried by the current (two phases, so the pattern flows without jumps)
  float t=uTime*.8,f1=fract(t),f2=fract(t+.5),m=abs(f1*2.-1.); vec2 x=P.xz, a1=x-vel*(f1-.5)*1.25, a2=x-vel*(f2-.5)*1.25; vec4 d1=mix(texture(tDet,a1/2.6),texture(tDet,a2/2.6+.37),m), d2=mix(texture(tDet,a1.yx/1.05+.2),texture(tDet,a2.yx/1.05+.6),m), d0=texture(tDet,x/6.4);
  float am=smoothstep(.0,.30,h)*(in_?.35:1.); vec4 bg4=texture(tBig,x/25.6); float dk=smoothstep(.08,1.2,h); vec3 rp=ripN(x); vec2 s=nm.xy+bg4.xy*dk+clamp(rp.xy*1.7,-1.1,1.1)*smoothstep(0.,.02,h)+(uRain>0.?rip(x)*.4*smoothstep(18.,7.,dist)*(1.-ripK(x))*smoothstep(0.,.03,h):vec2(0.))+(d0.xy*(.45+uWind)+d1.xy*(.22+uWind*.35+min(sp,2.)*.34)+d2.yx*(.05+min(sp,2.)*.17))*am;
  float var=max(nm.z-dot(nm.xy,nm.xy),0.)+dist*.0004*(1.+sp); vec3 N=normalize(vec3(-s.x,1.,-s.y)); vec3 gN=cross(dFdx(P),dFdy(P)); if(gN.y<0.) gN=-gN; bool under=dot(gN,V)<0.; float rough=clamp(sqrt(var*.4+3e-5),.0055,.35); vec3 col; vec2 uv=gl_FragCoord.xy/uRes; float z0=texture(tDepth,uv).r;
  if(!under){
    if(dot(N,V)<0.) N=normalize(N-V*dot(N,V)*1.05); float c=max(dot(N,V),0.), F=fres(c)*smoothstep(0.,.012,h);
    // refraction: one well aimed read of the scene instead of long tracing
    vec3 S0=wp(uv,z0); float dv=max(P.y-S0.y,0.); vec3 T=refract(-V,N,.75); vec3 E=P+T*(min(dv,3.)/max(-T.y,.35)); vec4 q=uVP*vec4(E,1.); vec2 u1=q.xy/q.w*.5+.5; { vec2 du=u1-uv; float kk=1.; if(u1.x<0.) kk=min(kk,uv.x/max(-du.x,1e-5)); if(u1.x>1.) kk=min(kk,(1.-uv.x)/max(du.x,1e-5)); if(u1.y<0.) kk=min(kk,uv.y/max(-du.y,1e-5)); if(u1.y>1.) kk=min(kk,(1.-uv.y)/max(du.y,1e-5)); du*=smoothstep(-.03,.34,uv.y)*smoothstep(-.02,.14,uv.x)*smoothstep(-.02,.14,1.-uv.x); u1=clamp(uv+du*min(kk,1.),.0005,.9995); } vec3 S1=S0; vec2 us=uv; if(u1.x>0.&&u1.y>0.&&u1.x<1.&&u1.y<1.){ float z1=texture(tDepth,u1).r; vec3 e=wp(u1,z1); if(e.y<P.y+.01&&length(e-uCam)>dist-.02){ S1=e; us=u1; } }
    float len=max(length(S1-P),0.); vec3 bg=textureLod(tScene,us,0.).rgb; vec3 A=uAbs+uScat, Tr=exp(-A*len); vec3 L0=(sun*max(uSunDir.y,.15)*.26+amb*.95); col=bg*Tr+uScat/A*(1.-Tr)*L0;
    float mk=w.z*smoothstep(.02,.3,h); col=mix(col,(sun*.16+amb*.6)*vec3(.74,.82,.80),mk*.22);
    col+=sun*vec3(.05,.13,.10)*pow(max(dot(V,-uSunDir)*.5+.5,0.),3.)*clamp(length(nm.xy)*.7,0.,.6)*min(h*2.,1.);
    // reflections: a short march over the screen, then the sky
    vec3 R=reflect(-V,N); R.y=abs(R.y)+.004; R=normalize(R); vec3 rf=in_?amb*vec3(.55,.52,.48)+uLampCol*pow(max(R.y,0.),14.)*.35*step(.5,uDark):textureLod(tSky,R,clamp(log2(rough*300.),0.,6.)).rgb;
    float rw=uRfOn*smoothstep(.55,.2,abs(P.y-uRfY)); if(rw>0.){ vec2 k2=N.xz*min(.4+dist*.22,2.6); vec4 q3=uRfM*vec4(P.x+k2.x,uRfY,P.z+k2.y,1.); vec2 u3=q3.xy/q3.w*.5+.5; vec2 e3=smoothstep(vec2(-.12),vec2(.02),u3)*smoothstep(vec2(1.12),vec2(.98),u3); rf=mix(rf,textureLod(tRf,clamp(u3,.002,.998),clamp(log2(1.+rough*60.),0.,4.)).rgb,rw*e3.x*e3.y); }
    if(rw<.5&&F>.022){ float tp=0.,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float tt=.08+.10*j; for(int i=0;i<uSteps;i++){ vec4 c4=uVP*vec4(P+R*tt,1.); vec3 k=c4.xyz/c4.w*.5+.5; if(c4.w<=0.||k.x<0.||k.y<0.||k.x>1.||k.y>1.) break; float zz=textureLod(tDepth,k.xy,0.).r; if(zz<k.z&&zz<.99999){ vec3 e=wp(k.xy,zz); float th=length(P+R*tt-uCam)-length(e-uCam); if(th<.25+(tt-tp)*1.2&&e.y>P.y-.02){ float a=tp,b=tt; for(int n=0;n<4;n++){ float mm=.5*(a+b); vec4 g=uVP*vec4(P+R*mm,1.); vec3 y=g.xyz/g.w*.5+.5; if(textureLod(tDepth,y.xy,0.).r<y.z){ b=mm; k=y; } else a=mm; } vec2 ed=min(k.xy,1.-k.xy); rf=mix(rf,textureLod(tScene,k.xy,0.).rgb,smoothstep(0.,.06,min(ed.x,ed.y))); break; } } tp=tt; tt=tt*1.42+.05; } }
    col=mix(col,rf,F); vec3 H_=normalize(V+uSunDir); float a2=max(rough*rough*2.,3e-5), nh=max(dot(N,H_),0.), k=nh*nh*(a2-1.)+1.; col+=min(sun*a2/(3.14159*k*k)*fres(max(dot(V,H_),0.))*.25/max(max(c,dot(N,uSunDir)),.1)*smoothstep(0.,.01,h),vec3(45.));
    // lamps glitter on the waves
    if(in_){ float a3=max(a2,.0035); for(int i=0;i<6;i++){ if(uLamp[i].w<=0.) continue; vec3 l=uLamp[i].xyz-P; float r=dot(l,l); l/=sqrt(r); vec3 h3=normalize(V+l); float n3=max(dot(N,h3),0.), k3=n3*n3*(a3-1.)+1.; col+=min(uLampCol*uLamp[i].w*a3/(3.14159*k3*k3)*fres(max(dot(V,h3),0.))*.25/max(max(c,dot(N,l)),.12)*max(dot(N,l),0.)/(r+.6),vec3(12.)); } }
  } else { // seen from below: Snell's window with the real scene in it, total reflection of the bottom around it
    vec3 n=-normalize(vec3(-s.x*.8,1.,-s.y*.8)); float c=dot(n,V); if(c<.03) n=normalize(n+V*(.03-c)); vec3 T=refract(-V,n,1.333), A=uAbs+uScat, murk=uScat/A*(in_?uAmb*.12*uDark+lamp0(P,vec3(0.,1.,0.))*.12:uSunCol*.17+uAmb*.8); float F=1.; vec3 up=murk;
    if(dot(T,T)>.01){ F=fres(max(dot(-n,T),0.)); up=in_?amb*.5:textureLod(tSky,vec3(T.x,max(T.y,.02),T.z),0.).rgb; vec4 q=uVP*vec4(P+T*7.,1.); vec2 u1=q.xy/q.w*.5+.5; vec2 e1=smoothstep(vec2(0.),vec2(.10),u1)*smoothstep(vec2(1.),vec2(.90),u1); float k1=q.w>0.?e1.x*e1.y:0.; if(k1>0.){ float z1=texture(tDepth,u1).r; vec3 e=wp(u1,z1); if(z1>.99999||e.y>P.y-.02) up=mix(up,textureLod(tScene,u1,0.).rgb,k1); } }
    vec3 rf=murk; if(F>.02){ vec3 R=reflect(-V,n); R.y=-abs(R.y)-.01; R=normalize(R); float tt=.12,tp=0.; for(int i=0;i<13;i++){ vec4 c4=uVP*vec4(P+R*tt,1.); vec3 k=c4.xyz/c4.w*.5+.5; if(c4.w<=0.||k.x<0.||k.y<0.||k.x>1.||k.y>1.) break; float zz=textureLod(tDepth,k.xy,0.).r; if(zz<k.z){ vec3 e=wp(k.xy,zz); if(e.y<P.y+.02&&length(e-(P+R*tt))<.35+(tt-tp)*1.5){ vec2 ed=min(k.xy,1.-k.xy); rf=mix(murk,textureLod(tScene,k.xy,1.).rgb*.9,smoothstep(0.,.08,min(ed.x,ed.y))*exp(-dot(A,vec3(.333))*tt)); break; } } tp=tt; tt=tt*1.38+.05; } }
    col=mix(up,rf,clamp(F,0.,1.)); }
  float f=w.z; if(f>.01){ vec3 b1=mix(texture(tBub,a1*1.1).rgb,texture(tBub,a2*1.1+.4).rgb,m), b2=mix(texture(tBub,a1.yx*3.3).rgb,texture(tBub,a2.yx*3.3+.2).rgb,m); float n=mix(texture(tBub,a1*.31).b,texture(tBub,a2*.31+.6).b,m); float cv=smoothstep(.10,.95,f+((n-.5)*.95+(b1.b-.5)*.5)*smoothstep(0.,.25,f)); float bb=b1.r*b1.g*.6+b2.r*b2.g*.5; float a=clamp(cv*smoothstep(.95-cv*.8,1.15-cv*.4,bb+cv*.18)*.62,0.,.6)*smoothstep(0.,.02,h);
    vec3 fc=vec3(.70,.73,.70)*(sun*.3183*(max(dot(N,uSunDir),0.)*.85+.1)+amb*.95); if(under) fc*=.4; col=mix(col,fc,a); }
  o=vec4(min(col,vec3(60.)),1.);
}`,
    });
    this.wm = m;
    this.near = new THREE.InstancedMesh(patchGeo(PATCH), m, 64);
    this.far = new THREE.InstancedMesh(patchGeo(24), m, 64);
    for (const q of [this.near, this.far]) {
      q.frustumCulled = false;
      q.count = 0;
      this.fx.add(q);
    }
  }
  post() {
    const S = this.S;
    this.pAO = new Pass(
      `uniform sampler2D d; uniform mat4 uIVP; uniform vec3 uCam; uniform float uK; in vec2 vUv; out vec4 o; vec3 W(vec2 u){ vec4 q=uIVP*vec4(vec3(u,textureLod(d,u,0.).r)*2.-1.,1.); return q.xyz/q.w; }
void main(){ float z=textureLod(d,vUv,0.).r; if(z>.99999){ o=vec4(1.); return; } vec2 t=1./vec2(textureSize(d,0)); vec3 p=W(vUv),a=W(vUv+vec2(t.x,0.)),b=W(vUv-vec2(t.x,0.)),c=W(vUv+vec2(0.,t.y)),e=W(vUv-vec2(0.,t.y)); vec3 dx=length(a-p)<length(b-p)?a-p:p-b,dy=length(c-p)<length(e-p)?c-p:p-e; vec3 n=normalize(cross(dx,dy)); float D=length(p-uCam),R=.55,asp=float(textureSize(d,0).x)/float(textureSize(d,0).y); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,s=0.,rr=min(R*uK/D,.2);
 for(int i=0;i<9;i++){ float f=(float(i)+.6)/9.,g=j+float(i)*2.39996; vec2 q=vUv+vec2(cos(g)/asp,sin(g))*rr*f; vec3 v=W(clamp(q,0.,1.))-p; float l=dot(v,v); s+=max(dot(n,v)-.005*D,0.)/(l+.002)*max(1.-l/(R*R),0.)*sqrt(l+.0001)*1.1; } o=vec4(mix(clamp(1.-s*2.3/9.,0.,1.),1.,smoothstep(16.,34.,D)),D,0.,1.); }`,
      { d: val(null), uIVP: S.uIVP, uCam: S.uCam, uK: val(1) }
    );
    this.pLit = new Pass(
      `uniform sampler2D a,t,d; uniform mat4 uIVP; uniform vec3 uCam; in vec2 vUv; out vec4 o; void main(){ vec2 p=1./vec2(textureSize(t,0)); vec4 c=texture(a,vUv); float z=textureLod(d,vUv,0.).r; if(z>.99999){ o=vec4(c.rgb,1.); return; } vec4 W=uIVP*vec4(vec3(vUv,z)*2.-1.,1.); vec2 m=vec2(1.,length(W.xyz/W.w-uCam)); float s=0.,w=0.; for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++){ vec2 q=textureLod(t,vUv+(vec2(x,y)-.5)*p,0.).rg; float g=exp(-abs(q.g-m.g)*14./(.3+m.g*.3)); s+=q.r*g; w+=g; } float k=(s+.02)/(w+.02); o=vec4(c.rgb*mix(vec3(k),vec3(1.),min(c.rgb*.18,vec3(.35))),1.); }`,
      { a: val(null), t: val(null), d: val(null), uIVP: S.uIVP, uCam: S.uCam }
    );
    this.pCopy = new Pass(
      `uniform sampler2D a,d; in vec2 vUv; out vec4 o; void main(){ o=texture(a,vUv); gl_FragDepth=texture(d,vUv).r; }`,
      { a: val(null), d: val(null) },
      { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth }
    );
    this.pBlit = new Pass(`uniform sampler2D a; in vec2 vUv; out vec4 o; void main(){ o=texture(a,vUv); }`, { a: val(null) });
    this.pDown = new Pass(
      `uniform sampler2D a; uniform vec2 t; uniform float first; in vec2 vUv; out vec4 o; vec3 g(vec2 d){ return min(texture(a,vUv+d*t).rgb,vec3(50.)); } void main(){ vec3 c=g(vec2(0.))*.25+(g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.1875; if(first>0.){ float l=max(c.r,max(c.g,c.b))*first; c*=smoothstep(.95,2.6,l); } o=vec4(c,1.); }`,
      { a: val(null), t: val(new THREE.Vector2()), first: val(0) }
    );
    this.pUp = new Pass(
      `uniform sampler2D a; uniform vec2 t; in vec2 vUv; out vec4 o; void main(){ vec3 c=vec3(0.); for(int y=0;y<2;y++) for(int x=0;x<2;x++) c+=texture(a,vUv+(vec2(x,y)*2.-1.)*t).rgb; o=vec4(c*.25,1.); }`,
      { a: val(null), t: val(new THREE.Vector2()) },
      { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }
    );
    this.pFinal = new Pass(
      LIB +
        `uniform sampler2D tH,tD,tB; uniform mat4 uIVP; uniform vec3 uCam; uniform float uUnder,uExp,uLens,uFrame,uWarm; uniform vec2 uRes; in vec2 vUv; out vec4 o; vec3 W0(vec2 u,float z){ vec4 q=uIVP*vec4(vec3(u,z)*2.-1.,1.); return q.xyz/q.w; } float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 aces(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
vec2 drops(vec2 u,float s,float k){ vec2 g=u*vec2(uRes.x/uRes.y,1.)*s; g.y+=uTime*.22*(.4+h2(vec2(floor(g.x),3.)))*(s<7.?1.:.12); vec2 id=floor(g),f=fract(g)-.5; if(h2(id)>k) return vec2(0.); vec2 q=f-(vec2(h2(id+7.),h2(id+13.))-.5)*.5; q.y*=.8; float R=.07+.13*h2(id+21.),l=length(q)/R; return l<1.?-q*(1.-l*l)*(1.-l*l)*2.6/s:vec2(0.); }
void main(){ vec2 u=vUv; if(uLens>.01) u+=(drops(u,5.,uLens*.7)+drops(u+.37,11.,uLens*.6))*min(uLens*2.,1.); // the near plane is cut by the real surface, so half of the screen can be under water
 vec3 Pn=W0(vUv,0.); vec4 wn=wR(Pn.xz); float wy=wn.w>.5&&wn.y>.02?wn.x+textureLod(tBig,Pn.xz/25.6,0.).w*smoothstep(.08,1.2,wn.y):-99.; float dn=wy-Pn.y; bool un=dn>0.; if(un) u+=vec2(sin(u.y*17.+uTime*1.7),cos(u.x*15.+uTime*1.4))*.0014; vec3 c=texture(tH,u).rgb;
 if(un){ float z=texture(tD,u).r; vec3 E=W0(u,z)-uCam; float t=min(length(E),30.); vec3 d=normalize(E),A=uAbs+uScat,T=exp(-A*t); vec3 li=room(uCam)?uAmb*.10*uDark+lamp0(uCam+vec3(0.,.4,0.),vec3(0.,1.,0.))*.10+vec3(.9,1.,.95)*min(uTorch.w,1.)*.06:(uSunCol*.17+uAmb*.8)*exp(-A*max(wy-uCam.y,0.)*.45); c=c*T+uScat/A*(1.-T)*li;
  float tm=min(t,9.),j=h2(gl_FragCoord.xy+uFrame*.7),sh=0.; for(int i=0;i<14;i++){ float tt=(float(i)+j)/14.*tm; vec3 p=uCam+d*tt; float dd=wy-p.y; if(dd<0.) continue; sh+=max(caus(p,dd+.45)-.85,0.)*exp(-dot(A,vec3(.333))*(tt+dd)*1.2); } if(uRoom.z<=uRoom.x||!room(uCam)) c+=uSunCol*uScat/A*sh/14.*tm*.034*(.35+pow(max(dot(d,uSunDir),0.),3.)*1.6); }
 c*=1.-.45*exp(-dn*dn*90000.);
 c+=texture(tB,u).rgb*.05; c*=uExp; c*=1.-.30*smoothstep(.4,.9,length((vUv-.5)*vec2(1.05,.95))); c=aces(c*1.28); float Y=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(Y),c,1.10),0.); c*=mix(vec3(.97,1.,1.03),vec3(1.025,1.,.965),smoothstep(.1,.8,Y)); c=mix(12.92*c,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c)); o=vec4(c+(h2(gl_FragCoord.xy+uFrame)-.5)/220.,dot(c,vec3(.299,.587,.114))); }`,
      {
        tH: val(null),
        tD: val(null),
        tB: val(null),
        uIVP: S.uIVP,
        uCam: S.uCam,
        uUnder: S.uUnder,
        uExp: val(0.3),
        uLens: val(0),
        uFrame: val(0),
        uWarm: val(0),
        uRes: S.uRes,
        ...G,
      }
    );
    this.pFxaa = new Pass(
      `uniform sampler2D a; in vec2 vUv; out vec4 o; vec4 T(vec2 d){ return textureLod(a,vUv+d,0.); } void main(){ vec2 t=1./vec2(textureSize(a,0)); vec4 m=T(vec2(0.)),n=T(vec2(0.,t.y)),s=T(vec2(0.,-t.y)),e=T(vec2(t.x,0.)),w=T(vec2(-t.x,0.)); float lo=min(m.a,min(min(n.a,s.a),min(e.a,w.a))),hi=max(m.a,max(max(n.a,s.a),max(e.a,w.a))); if(hi-lo<max(.05,hi*.13)){ vec3 v=.25*(n+s+e+w).rgb; o=vec4(clamp(m.rgb+(m.rgb-v)*.35,0.,1.),1.); return; }
 float nw=T(vec2(-t.x,t.y)).a,ne=T(t).a,sw=T(-t).a,se=T(vec2(t.x,-t.y)).a; vec2 d=vec2(-((nw+ne)-(sw+se)),((nw+sw)-(ne+se))); d=clamp(d/(min(abs(d.x),abs(d.y))+max((nw+ne+sw+se)*.03125,.0078)),-8.,8.)*t; vec3 A=.5*(T(d*(-.16667)).rgb+T(d*.16667).rgb),B=A*.5+.25*(T(d*-.5).rgb+T(d*.5).rgb); float l=dot(B,vec3(.299,.587,.114)); o=vec4(mix(m.rgb,l<lo||l>hi?A:B,.8),1.); }`,
      { a: val(null) }
    );
  }
  resize(w, h) {
    w = Math.max(64, Math.round(w));
    h = Math.max(64, Math.round(h));
    if (this.w === w && this.h === h && !this.force) return;
    this.force = false;
    this.w = w;
    this.h = h;
    for (const t of [this.rf, this.lit, this.ao, this.behind, this.sceneRT, this.hdr, this.ldr, ...(this.mips || [])]) {
      t?.depthTexture?.dispose();
      t?.dispose();
    }
    const dep = () => {
      const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      d.minFilter = d.magFilter = THREE.NearestFilter;
      return d;
    };
    this.sceneRT = makeRT(w, h, THREE.HalfFloatType, { depthBuffer: true, depthTexture: dep(), samples: this.msaa });
    this.hdr = makeRT(w, h, THREE.HalfFloatType, { depthBuffer: true, depthTexture: dep() });
    this.lit = makeRT(w, h);
    this.behind = makeRT(w, h);
    this.ao = makeRT(w >> 1, h >> 1);
    this.ldr = makeRT(w, h, THREE.UnsignedByteType);
    this.rf = makeRT(w >> 1, h >> 1, THREE.HalfFloatType, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.mips = [];
    let a = w,
      b = h;
    for (let i = 0; i < 5; i++) {
      a = Math.max(2, a >> 1);
      b = Math.max(2, b >> 1);
      this.mips.push(makeRT(a, b));
    }
    this.S.uRes.value.set(w, h);
  }
  sync() {
    const f = this.flow;
    G.tR.value = f.R.texture;
    G.tN.value = f.nrm.texture;
    G.tS.value = f.a.texture;
    G.tDet.value = f.det.texture;
    G.tBig.value = f.big.texture;
    G.tRip.value = f.ripA.texture;
    G.uRipC.value.set(f.rc.x, f.rc.y, f.ripOn ? 1 : 0, 0);
    G.uRain.value = f.rain ? 1 : 0;
    G.tWet.value = f.wA.texture;
    G.uTime.value = f.time;
    G.uWind.value = f.wind;
  }
  // a real mirror: the scene drawn again from under the surface, so reflections do not flicker and have no holes
  mirror(under) {
    const { r, scene, cam, S, rc } = this,
      y = this.rfY;
    S.uRfOn.value = 0;
    if (!this.planar || under || y < -50 || cam.position.y < y + 0.02) return;
    const e = cam.matrixWorld.elements,
      p = cam.position,
      f = new THREE.Vector3(-e[8], e[9], -e[10]);
    rc.position.set(p.x, 2 * y - p.y, p.z);
    rc.up.set(e[4], -e[5], e[6]);
    rc.lookAt(p.x + f.x, 2 * y - p.y + f.y, p.z + f.z);
    rc.near = cam.near;
    rc.far = cam.far;
    rc.projectionMatrix.copy(cam.projectionMatrix);
    rc.updateMatrixWorld();
    rc.matrixWorldInverse.copy(rc.matrixWorld).invert();
    S.uRfM.value.multiplyMatrices(rc.projectionMatrix, rc.matrixWorldInverse);
    this.terrain.cull(rc, null);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(y - 0.03)).applyMatrix4(rc.matrixWorldInverse),
      c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant),
      m = rc.projectionMatrix.elements,
      q = new THREE.Vector4((Math.sign(c.x) + m[8]) / m[0], (Math.sign(c.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
    c.multiplyScalar(2 / c.dot(q));
    m[2] = c.x;
    m[6] = c.y;
    m[10] = c.z + 1;
    m[14] = c.w;
    rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert();
    const v = this.hide.map(o => o.visible);
    this.hide.forEach(o => (o.visible = false));
    r.setRenderTarget(this.rf);
    r.setClearColor(0, 1);
    r.clear();
    r.render(scene, rc);
    this.hide.forEach((o, i) => (o.visible = v[i]));
    S.tRf.value = this.rf.texture;
    S.uRfY.value = y;
    S.uRfOn.value = 1;
  }
  render(under, sun) {
    const { r, scene, cam, S } = this;
    this.frame++;
    cam.updateMatrixWorld();
    S.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    S.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    S.uIVP.value.copy(S.uVP.value).invert();
    S.uUnder.value = under ? 1 : 0;
    S.uFrame.value = this.frame;
    this.sync();
    r.shadowMap.needsUpdate = this.frame % (this.shEvery || 2) === 1 || this.frame < 4;
    r.setRenderTarget(this.sceneRT);
    r.setClearColor(0, 1);
    r.clear();
    r.render(scene, cam);
    r.shadowMap.needsUpdate = false;
    S.tSh.value = sun.shadow.map?.texture || null;
    S.uSM.value.copy(sun.shadow.matrix);
    this.mirror(under);
    const d = this.sceneRT.depthTexture;
    if (this.aoOn !== false) {
      this.pAO.u.d.value = d;
      this.pAO.u.uK.value = cam.projectionMatrix.elements[5] * 0.5;
      this.pAO.render(r, this.ao);
      this.pLit.u.a.value = this.sceneRT.texture;
      this.pLit.u.d.value = d;
      this.pLit.u.t.value = this.ao.texture;
      this.pLit.render(r, this.lit);
    }
    const lit = this.aoOn !== false ? this.lit : this.sceneRT;
    S.tScene.value = lit.texture;
    S.tDepth.value = d;
    r.setRenderTarget(this.hdr);
    r.clear();
    this.pCopy.u.a.value = lit.texture;
    this.pCopy.u.d.value = d;
    this.pCopy.render(r, this.hdr);
    r.render(this.fx, cam);
    if (this.held?.visible) {
      cam.layers.set(1);
      r.render(scene, cam);
      cam.layers.set(0);
    }
    S.tBehind.value = this.behind.texture;
    this.postFx?.(cam);
    let src = this.hdr;
    this.mips.forEach((t, i) => {
      const u = this.pDown.u;
      u.a.value = src.texture;
      u.t.value.set(1 / src.width, 1 / src.height);
      u.first.value = i ? 0 : this.exposure;
      this.pDown.render(r, t);
      src = t;
    });
    for (let i = this.mips.length - 1; i > 0; i--) {
      const u = this.pUp.u;
      u.a.value = this.mips[i].texture;
      u.t.value.set(1 / this.mips[i].width, 1 / this.mips[i].height);
      this.pUp.render(r, this.mips[i - 1]);
    }
    const u = this.pFinal.u;
    u.tH.value = this.hdr.texture;
    u.tD.value = this.hdr.depthTexture;
    u.tB.value = this.mips[0].texture;
    u.uExp.value = this.exposure;
    u.uLens.value = this.lens;
    u.uFrame.value = this.frame;
    this.pFinal.render(r, this.ldr);
    this.pFxaa.u.a.value = this.ldr.texture;
    this.pFxaa.render(r, null);
  }
}
