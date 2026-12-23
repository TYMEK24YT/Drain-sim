// Shared helpers: full screen passes, textures, noise.
import * as THREE from 'three';
export const N = 512,
  L = 51.2,
  DX = L / N; // water grid: 512×512 cells of 10 cm
const VERT = `out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }`;
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const scene = new THREE.Scene(),
  quad = new THREE.Mesh(tri);
quad.frustumCulled = false;
scene.add(quad);
export const quadCam = new THREE.Camera(),
  triGeo = tri;
export class Pass {
  constructor(frag, uniforms = {}, opts = {}) {
    this.u = uniforms;
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT,
      fragmentShader: 'precision highp float; precision highp int; precision highp sampler2D;\n' + frag,
      uniforms,
      depthTest: false,
      depthWrite: false,
      ...opts,
    });
  }
  render(r, target, face = 0) {
    quad.material = this.mat;
    r.setRenderTarget(target, face);
    r.render(scene, quadCam);
  }
}
export const makeRT = (w, h, type = THREE.HalfFloatType, o = {}) =>
  new THREE.WebGLRenderTarget(w, h, {
    type,
    format: THREE.RGBAFormat,
    depthBuffer: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    ...o,
  });
export const val = v => ({ value: v }),
  clamp = (x, a, b) => (x < a ? a : x > b ? b : x),
  lerp = (a, b, t) => a + (b - a) * t,
  smooth = (a, b, x) => {
    x = clamp((x - a) / (b - a), 0, 1);
    return x * x * (3 - 2 * x);
  };
export const H = (x, y, s) => {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
export function pn(x, y, p, s = 1) {
  const i = Math.floor(x),
    j = Math.floor(y);
  let u = x - i,
    w = y - j;
  u = u * u * (3 - 2 * u);
  w = w * w * (3 - 2 * w);
  const q = a => ((a % p) + p) % p,
    a = H(q(i), q(j), s),
    b = H(q(i + 1), q(j), s),
    c = H(q(i), q(j + 1), s),
    d = H(q(i + 1), q(j + 1), s);
  return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
}
export const fb = (x, y, p, s, n = 4) => {
  let a = 0.5,
    r = 0;
  for (let i = 0; i < n; i++) {
    r += a * pn(x, y, p, s + i);
    x *= 2;
    y *= 2;
    p *= 2;
    a *= 0.5;
  }
  return r;
};
export const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
// returns bytes: colour + roughness and normals
export function bake(w, h, fn, bump = 1) {
  const c = new Uint8Array(w * h * 4),
    n = new Uint8Array(w * h * 4),
    he = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        o = fn(x / w, y / h);
      for (let k = 0; k < 3; k++) c[i * 4 + k] = clamp(o[k] * 255, 0, 255);
      c[i * 4 + 3] = clamp(o[4] * 255, 0, 255);
      he[i] = o[3];
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        dx = (he[y * w + ((x + 1) % w)] - he[y * w + ((x + w - 1) % w)]) * bump,
        dy = (he[((y + 1) % h) * w + x] - he[((y + h - 1) % h) * w + x]) * bump,
        l = 1 / Math.hypot(dx, dy, 1);
      n[i * 4] = (-dx * l * 0.5 + 0.5) * 255;
      n[i * 4 + 1] = (-dy * l * 0.5 + 0.5) * 255;
      n[i * 4 + 2] = (l * 0.5 + 0.5) * 255;
      n[i * 4 + 3] = clamp(he[i] * 128 + 64, 0, 255);
    }
  return { c, n };
}
export function makeTex(w, h, fn, bump = 1, aniso = 8) {
  const { c, n } = bake(w, h, fn, bump),
    rg = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rg[i * 4 + 1] = c[i * 4 + 3];
    rg[i * 4 + 3] = c[i * 4 + 3] = 255;
  }
  const mk = (d, s) => {
    const t = new THREE.DataTexture(d, w, h);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = aniso;
    if (s) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: mk(c, true), normalMap: mk(n), roughnessMap: mk(rg) };
}
