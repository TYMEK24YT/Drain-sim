// Drops and streams (one coherent liquid in screen space), mist, clods of soil and leaves.
import * as THREE from 'three';
import { Pass, makeRT, val, L } from './core.js';
import { G, wet } from './gfx.js';
const R = Math.random,
  TAU = 6.28318,
  Q = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]);
export class Spray {
  constructor(gfx, flow) {
    this.gfx = gfx;
    this.flow = flow;
    this.MAX = 5000;
    this.n = 0;
    this.p = new Float32Array(this.MAX * 9);
    this.w = {};
    const mk = () => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(Q, 3));
      const a = new THREE.InstancedBufferAttribute(new Float32Array(this.MAX * 4), 4).setUsage(THREE.DynamicDrawUsage),
        b = new THREE.InstancedBufferAttribute(new Float32Array(this.MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aA', a);
      g.setAttribute('aB', b);
      g.instanceCount = 0;
      return { g, a, b, n: 0 };
    };
    this.Lq = mk();
    this.M = mk();
    const VS = `in vec4 aA,aB; out vec2 q; out vec3 vp; flat out float r; flat out vec4 b; uniform float uSt; void main(){ vec4 c=viewMatrix*vec4(aA.xyz,1.); vec3 ve=(viewMatrix*vec4(aB.xyz,0.)).xyz; float s=length(ve.xy); vec2 d=s>.05?ve.xy/s:vec2(0.,1.); float st=1.+min(s*uSt/aA.w,2.4); vec2 o=vec2(-d.y,d.x)*position.x/sqrt(sqrt(st))+d*position.y*st; q=position.xy; r=aA.w; b=aB; vp=c.xyz+vec3(o*aA.w,0.); gl_Position=projectionMatrix*vec4(vp,1.); }`;
    this.ds = new THREE.Scene();
    const dm = new THREE.Mesh(
      this.Lq.g,
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        side: THREE.DoubleSide,
        uniforms: { uSt: val(0.0055) },
        vertexShader: VS,
        fragmentShader: `precision highp float; in vec2 q; in vec3 vp; flat in float r; flat in vec4 b; out vec4 o; uniform mat4 projectionMatrix; void main(){ float l=dot(q,q); if(l>1.) discard; float z=vp.z+sqrt(1.-l)*r; vec4 c=projectionMatrix*vec4(vp.xy,z,1.); gl_FragDepth=c.z/c.w*.5+.5; o=vec4(-z,r,0.,1.); }`,
      })
    );
    dm.frustumCulled = false;
    this.ds.add(dm);
    this.blur = new Pass(
      `uniform sampler2D a; uniform vec2 d; uniform float k; in vec2 vUv; out vec4 o; void main(){ vec4 c=textureLod(a,vUv,0.); if(c.w<.5){ o=vec4(0.); return; } vec2 t=d/vec2(textureSize(a,0)); float R=clamp(c.y*k*.6/c.x,1.,9.),s=0.,w=0.,rr=c.y*1.8; for(int i=-5;i<=5;i++){ float x=float(i)/5.; vec4 q=textureLod(a,vUv+t*x*R,0.); if(q.w<.5) continue; float z=(q.x-c.x)/rr,g=exp(-x*x*3.-z*z*1.5); s+=q.x*g; w+=g; } o=vec4(s/w,c.y,0.,1.); }`,
      { a: val(null), d: val(new THREE.Vector2()), k: val(900) }
    );
    this.U = { ...G, ...gfx.S, tF: val(null), uP: val(new THREE.Vector4()), uCW: val(new THREE.Matrix4()) };
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.comp = new THREE.Mesh(
      tri,
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        uniforms: this.U,
        vertexShader: `out vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`,
        fragmentShader: `precision highp float; uniform sampler2D tBehind,tF; uniform samplerCube tSky; uniform vec4 uP; uniform mat4 uCW; uniform vec3 uSunDir,uSunCol,uAmb,uScat; in vec2 u; out vec4 o; vec3 vp(vec2 x,float z){ return vec3((x*2.-1.)*uP.xy*z,-z); }
void main(){ vec4 c=textureLod(tF,u,0.); if(c.w<.5) discard; vec2 t=1./vec2(textureSize(tF,0)); vec3 p=vp(u,c.x); vec4 e=textureLod(tF,u+vec2(t.x,0.),0.),w=textureLod(tF,u-vec2(t.x,0.),0.),n=textureLod(tF,u+vec2(0.,t.y),0.),s=textureLod(tF,u-vec2(0.,t.y),0.); vec3 dx=e.w>.5&&(w.w<.5||abs(e.x-c.x)<abs(w.x-c.x))?vp(u+vec2(t.x,0.),e.x)-p:w.w>.5?p-vp(u-vec2(t.x,0.),w.x):vec3(1.,0.,0.); vec3 dy=n.w>.5&&(s.w<.5||abs(n.x-c.x)<abs(s.x-c.x))?vp(u+vec2(0.,t.y),n.x)-p:s.w>.5?p-vp(u-vec2(0.,t.y),s.x):vec3(0.,1.,0.);
 vec3 N=normalize(cross(dx,dy)),V=normalize(-p); if(dot(N,V)<0.) N=normalize(N-V*dot(N,V)*1.1); mat3 M=mat3(uCW); vec3 Nw=M*N,Vw=M*V; float cs=max(dot(N,V),0.),F=.02+.98*pow(1.-cs,5.); vec3 R=reflect(-Vw,Nw),rf=textureLod(tSky,R,1.).rgb; if(R.y<0.) rf=mix(rf,uAmb*.6,.6); vec3 bg=textureLod(tBehind,u-N.xy*min(.06/c.x,.05)*(1.2-cs*.4),0.).rgb*.96; vec3 h=normalize(Vw+uSunDir); float sp=pow(max(dot(Nw,h),0.),500.)*50.+pow(max(dot(Nw,h),0.),50.)*.5; vec3 mk=(uSunCol*.17+uAmb)*mix(vec3(.93,.97,1.),normalize(uScat+.05)*1.5,.35); vec3 col=mix(bg,rf,F)+uSunCol*sp*.1; col=mix(col,mk,.16+.26*smoothstep(.012,.03,c.y)); o=vec4(col,1.); }`,
      })
    );
    this.comp.frustumCulled = false;
    const mist = new THREE.Mesh(
      this.M.g,
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { ...G, uSt: val(0.002), tN: val(gfx.bub) },
        vertexShader: VS,
        fragmentShader: `precision highp float; uniform vec3 uSunCol,uAmb; uniform sampler2D tN; in vec2 q; in vec3 vp; flat in float r; flat in vec4 b; out vec4 o; void main(){ float l=1.-dot(q,q); if(l<0.) discard; float n=texture(tN,q*.13+vec2(b.w*7.3,b.w*3.1)).b; float a=l*l*smoothstep(.2,.75,n+l*.35)*clamp(b.w,0.,1.)*.15; o=vec4((uSunCol*.11+uAmb*.75)*a,a); }`,
      })
    );
    mist.frustumCulled = false;
    this.over = new THREE.Scene();
    this.comp.renderOrder = 0;
    mist.renderOrder = 1;
    this.over.add(this.comp, mist);
    // clods and leaves: plain small solids
    this.BM = 420;
    this.bits = [];
    const cg = new THREE.IcosahedronGeometry(1, 0),
      cp = cg.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const k = 0.75 + 0.45 * Math.abs(Math.sin(cp.getX(i) * 9 + cp.getY(i) * 5 + cp.getZ(i) * 7));
      cp.setXYZ(i, cp.getX(i) * k, cp.getY(i) * k * 0.8, cp.getZ(i) * k);
    }
    cg.computeVertexNormals();
    this.bm = new THREE.InstancedMesh(cg, wet(new THREE.MeshStandardMaterial({ roughness: 0.95 }), { key: 'bit' }), this.BM);
    this.bm.frustumCulled = false;
    this.bm.count = 0;
    this.bm.castShadow = true;
    this.bm.setColorAt(0, new THREE.Color(1, 1, 1));
    gfx.scene.add(this.bm);
    this.o3 = new THREE.Object3D();
    this.cc = new THREE.Color();
  }
  add(type, x, y, z, r, vx, vy, vz, life = 5, vol = 0) {
    const i = this.n < this.MAX ? this.n++ : (R() * this.MAX) | 0,
      k = i * 9,
      p = this.p;
    p[k] = x;
    p[k + 1] = y;
    p[k + 2] = z;
    p[k + 3] = type ? -r : r;
    p[k + 4] = vx;
    p[k + 5] = vy;
    p[k + 6] = vz;
    p[k + 7] = life;
    p[k + 8] = vol;
  }
  bit(x, y, z, s, vx, vy, vz, col, flat = 0) {
    if (this.bits.length >= this.BM) this.bits.shift();
    this.bits.push({ x, y, z, s, vx, vy, vz, a: R() * 6, b: R() * 6, w: (R() - 0.5) * 14, col, flat, t: 0 });
  }
  splash(x, z, r, e) {
    const y = this.flow.sample(x, z, this.w).y;
    if (y < -50) return;
    const n = Math.min(420, (30 + 380 * r) * Math.pow(e / 3, 1.3)) | 0;
    for (let i = 0; i < n; i++) {
      const a = R() * TAU,
        u = R(),
        k = 0.6 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(a * 9 + r * 50), 2),
        up = e * (0.2 + 0.5 * u) * k,
        o = e * (0.15 + 0.25 * (1 - u)) * k;
      this.add(0, x + Math.cos(a) * r, y + 0.02, z + Math.sin(a) * r, 0.005 + 0.013 * R() * R(), Math.cos(a) * o, up, Math.sin(a) * o);
    }
    if (e > 3) for (let i = 0; i < 8; i++) this.add(1, x + (R() - 0.5) * r, y + 0.1, z + (R() - 0.5) * r, 0.1 + r * 0.4, 0, e * 0.25 * R(), 0, 1);
    this.flow.ring(x, z, Math.max(0.3, r * 1.8), e * Math.min(1.4, 0.3 + r * 2), 0.5);
  }
  update(dt) {
    const { p, flow, w } = this;
    let rip = 0;
    this.Lq.n = this.M.n = 0;
    const dr = Math.exp(-dt * 0.25),
      md = Math.exp(-dt * 2);
    for (let i = 0; i < this.n; i++) {
      const k = i * 9,
        mist = p[k + 3] < 0;
      let dead = (p[k + 7] -= dt) <= 0;
      if (mist) {
        p[k + 4] = 0.5 + (p[k + 4] - 0.5) * md;
        p[k + 6] *= md;
        p[k + 5] = (p[k + 5] + 0.4) * md - 0.4;
        p[k + 3] -= dt * 0.35;
      } else {
        p[k + 5] -= 9.81 * dt;
        p[k + 4] *= dr;
        p[k + 6] *= dr;
        const x = p[k],
          z = p[k + 2];
        if (p[k + 5] < 0) {
          flow.sample(x, z, w);
          const g = flow.solidAt(x, z);
          if (w.y > -50 && p[k + 1] < w.y) {
            dead = true;
            flow.drop(x, z, 0.05 + p[k + 3] * 2.2, -Math.min(0.03, 0.004 + p[k + 3] * 0.55));
            if (rip++ < 130) {
              const v = p[k + 8];
              if (v > 0) flow.volume(x, z, 0.3, v, p[k + 4] * 0.1, p[k + 6] * 0.1, 0.05);
              else if (R() < 0.35) flow.splat(x, z, 0.2, 0.004, 0, 0, 0.02);
              if (v > 0 && R() < 0.22)
                this.add(
                  0,
                  x,
                  w.y + 0.01,
                  z,
                  0.003 + R() * 0.006,
                  p[k + 4] * 0.2 + (R() - 0.5) * 1.4,
                  1 + R() * 1.6,
                  p[k + 6] * 0.2 + (R() - 0.5) * 1.4,
                  0.9
                );
            }
          } else if (p[k + 1] < g + 0.01) {
            dead = true;
            if (p[k + 8] > 0) flow.volume(x, z, 0.3, p[k + 8], p[k + 4] * 0.12, p[k + 6] * 0.12, 0.03);
            if (R() < 0.15) this.add(0, x, g + 0.02, z, 0.003, (R() - 0.5) * 1.6, 0.8 + R(), (R() - 0.5) * 1.6, 0.7);
          }
        }
      }
      if (dead) {
        const l = --this.n;
        if (l !== i) {
          p.copyWithin(k, l * 9, l * 9 + 9);
          i--;
        }
        continue;
      }
      p[k] += p[k + 4] * dt;
      p[k + 1] += p[k + 5] * dt;
      p[k + 2] += p[k + 6] * dt;
      const b = mist ? this.M : this.Lq,
        q = b.n++ * 4;
      b.a.array[q] = p[k];
      b.a.array[q + 1] = p[k + 1];
      b.a.array[q + 2] = p[k + 2];
      b.a.array[q + 3] = Math.abs(p[k + 3]);
      b.b.array[q] = p[k + 4];
      b.b.array[q + 1] = p[k + 5];
      b.b.array[q + 2] = p[k + 6];
      b.b.array[q + 3] = p[k + 7];
    }
    for (const b of [this.Lq, this.M]) {
      b.g.instanceCount = b.n;
      if (b.n)
        for (const a of [b.a, b.b]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, b.n * 4);
          a.needsUpdate = true;
        }
    }
    if (this.bits.length || this.bm.count) {
      const o = this.o3;
      this.bits = this.bits.filter(b => (b.t += dt) < 3.5);
      this.bits.forEach((b, i) => {
        if (!b.r) {
          b.vy -= 9.81 * dt * (b.flat ? 0.35 : 1);
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.z += b.vz * dt;
          b.a += b.w * dt;
          b.b += b.w * 0.7 * dt;
          const g = flow.solidAt(b.x, b.z);
          flow.sample(b.x, b.z, w);
          if (b.y < g + b.s * 0.4) {
            b.y = g + b.s * 0.4;
            b.r = 1;
          } else if (w.y > -50 && b.y < w.y) {
            if (!b.wet) {
              b.wet = 1;
              flow.splat(b.x, b.z, 0.2, -0.01, 0, 0, 0.05);
            }
            b.vx *= 0.9;
            b.vz *= 0.9;
            b.vy = b.flat ? 0 : Math.max(b.vy, -1);
            if (b.flat) {
              b.y = w.y;
              b.x += w.u * dt;
              b.z += w.w * dt;
            }
          }
        }
        o.position.set(b.x, b.y, b.z);
        o.rotation.set(b.a, b.b, 0);
        const f = b.s * Math.min(1, (3.5 - b.t) * 2);
        o.scale.set(f, b.flat ? f * 0.12 : f, f);
        if (b.flat && b.r) o.rotation.set(0, b.b, 0);
        o.updateMatrix();
        this.bm.setMatrixAt(i, o.matrix);
        this.bm.setColorAt(i, this.cc.set(b.col));
      });
      this.bm.count = this.bits.length;
      this.bm.instanceMatrix.needsUpdate = true;
      this.bm.instanceColor.needsUpdate = true;
    }
  }
  render(cam) {
    const r = this.gfx.r,
      h = this.gfx.hdr;
    if (!this.Lq.n && !this.M.n && !this.extra) return;
    const f0 = this.gfx.planar ? 1 : 0.75,
      w = (h.width * f0) | 0,
      q = (h.height * f0) | 0;
    if (!this.fa || this.fa.width !== w || this.fa.height !== q) {
      this.fa?.dispose();
      this.fb?.dispose();
      const o = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
      this.fa = makeRT(w, q, THREE.FloatType, { ...o, depthBuffer: true });
      this.fb = makeRT(w, q, THREE.FloatType, o);
      this.occ ||= new Pass(
        `uniform sampler2D d; in vec2 vUv; out vec4 o; void main(){ o=vec4(0.); gl_FragDepth=texture(d,vUv).r; }`,
        { d: val(null) },
        { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth }
      );
    }
    this.comp.visible = this.Lq.n > 0;
    if (this.Lq.n) {
      this.gfx.pBlit.u.a.value = h.texture;
      this.gfx.pBlit.render(r, this.gfx.behind);
      r.setRenderTarget(this.fa);
      r.setClearColor(0, 0);
      r.clear();
      this.occ.u.d.value = h.depthTexture;
      this.occ.render(r, this.fa);
      r.render(this.ds, cam);
      const f = cam.projectionMatrix.elements;
      this.U.uP.value.set(1 / f[0], 1 / f[5], 0, 0);
      this.U.uCW.value.copy(cam.matrixWorld);
      const u = this.blur.u;
      u.k.value = q * f[5];
      u.a.value = this.fa.texture;
      u.d.value.set(1, 0);
      this.blur.render(r, this.fb);
      u.a.value = this.fb.texture;
      u.d.value.set(0, 1);
      this.blur.render(r, this.fa);
      this.U.tF.value = this.fa.texture;
    }
    r.setRenderTarget(h);
    r.render(this.over, cam);
  }
}
