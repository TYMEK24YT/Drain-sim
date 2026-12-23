// Props: buildings, cars, trees, furniture, pumps, drains. Static solids are merged into a few meshes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeTex, fb, H, pn, mix, clamp } from './core.js';
import { wet } from './gfx.js';
import { carBody, carWheels } from './models.js';
import { siphonModel } from './gear.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let M = null,
  seed = 1;
export const rnd = () => H(seed++, 5, 91);
export const reseed = s => (seed = s);
const cell = (u, w, nx, ny, off = 0) => {
  const y = w * ny,
    j = Math.floor(y),
    x = u * nx + (j % 2) * off,
    i = Math.floor(x);
  return [((i % nx) + nx) % nx, j, x - i, y - j];
};
// texture of a twig with leaves (with transparency), so tree crowns are dense and not made of squares
function leafTex() {
  const S = 512,
    c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'),
    leaf = (x, y, a, l, w, col) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(l * 0.45, -w, l, 0);
      g.quadraticCurveTo(l * 0.45, w, 0, 0);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,.22)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(2, 0);
      g.lineTo(l * 0.92, 0);
      g.stroke();
      g.restore();
    };
  let s = 3;
  const R = () => H(s++, 17, 5);
  for (let b = 0; b < 9; b++) {
    const a = (b / 9) * 6.283 + R() * 0.5,
      L = S * (0.26 + R() * 0.16);
    g.strokeStyle = '#6b6a4a';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(S / 2, S / 2);
    g.lineTo(S / 2 + Math.cos(a) * L, S / 2 + Math.sin(a) * L);
    g.stroke();
    for (let i = 1; i < 9; i++) {
      const t = i / 8,
        x = S / 2 + Math.cos(a) * L * t,
        y = S / 2 + Math.sin(a) * L * t;
      for (const q of [-1, 1]) {
        const v = (150 + R() * 105) | 0;
        leaf(x, y, a + q * (0.5 + R() * 0.6), 44 + R() * 34, 11 + R() * 8, `rgb(${v},${v},${(v * 0.9) | 0})`);
      }
    }
  }
  const im = g.getImageData(0, 0, S, S),
    d = im.data,
    o = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    const a = d[i * 4 + 3];
    for (let k = 0; k < 3; k++) o[i * 4 + k] = a > 20 ? d[i * 4 + k] : 175;
    o[i * 4 + 3] = a;
  }
  const t = new THREE.DataTexture(o, S, S);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
export function mats() {
  if (M) return M;
  const T = {
    brick: makeTex(
      512,
      512,
      (u, w) => {
        const [i, j, x, y] = cell(u, w, 6, 18, 0.5),
          e = Math.min(Math.min(x, 1 - x) * 2.6, Math.min(y, 1 - y)),
          g = clamp((e - 0.06) / 0.08, 0, 1),
          t = H(i, j, 4),
          n = fb(u * 60, w * 60, 60, 7, 3);
        return [...mix([0.5, 0.48, 0.44], mix([0.36, 0.13, 0.085], [0.6, 0.28, 0.19], t * 0.7 + n * 0.45), g), g * 1.2 + n * 0.6, 0.9];
      },
      1.6
    ),
    stone: makeTex(
      512,
      512,
      (u, w) => {
        const [i, j, x, y] = cell(u, w, 4, 8, 0.5),
          n = fb(u * 14, w * 14, 14, 6, 4),
          wob = (n - 0.47) * 0.1,
          e = Math.min(Math.min(x, 1 - x) * 2 + wob, Math.min(y, 1 - y) + wob),
          g = clamp((e - 0.035) / 0.075, 0, 1),
          t = H(i, j, 12),
          v = 0.56 + t * 0.26 + (n - 0.5) * 0.5,
          m = fb(u * 5, w * 5, 5, 23, 4);
        const c = [v, v * (0.96 + t * 0.03), v * (0.88 + t * 0.05)];
        return [...mix([0.3, 0.28, 0.24], mix(c, [0.36, 0.42, 0.24], clamp((m - 0.55) * 2.2, 0, 0.5)), g), g * 1.5 + n * 1.6, 0.92];
      },
      1.7
    ),
    plaster: makeTex(
      512,
      512,
      (u, w) => {
        const a = fb(u * 5, w * 5, 5, 3, 5),
          b = pn(u * 110, w * 110, 110, 7);
        const g = 0.84 + a * 0.14 + b * 0.05;
        return [g, g, g * 0.985, b * 0.9 + a, 0.9];
      },
      0.9
    ),
    roof: makeTex(
      512,
      512,
      (u, w) => {
        const [i, j, x, y] = cell(u, w, 8, 8, 0.5),
          arc = Math.sin(x * Math.PI),
          t = H(i, j, 2);
        const c = mix([0.3, 0.1, 0.065], [0.52, 0.21, 0.13], t * 0.6 + fb(u * 40, w * 40, 40, 3, 3) * 0.5);
        const s = y < 0.12 ? 0.45 : 1;
        return [...c.map(k => k * s * (0.6 + 0.4 * arc)), arc * 3 + y * 3, 0.85];
      },
      1.1
    ),
    wood: makeTex(
      512,
      512,
      (u, w) => {
        const x = u * 4,
          i = Math.floor(x),
          f = x - i,
          e = Math.min(f, 1 - f),
          g = clamp((e - 0.02) / 0.02, 0, 1),
          gr = fb(u * 80, w * 3 + i * 5.3, 9973, 40 + i, 4);
        return [...mix([0.22, 0.17, 0.13], mix([0.66, 0.56, 0.46], [1, 0.93, 0.84], gr), g), g + gr * 0.4, 0.7];
      },
      1.4
    ),
    tiles: makeTex(
      512,
      512,
      (u, w) => {
        const [i, j, x, y] = cell(u, w, 8, 16, 0.5),
          e = Math.min(Math.min(x, 1 - x) * 2, Math.min(y, 1 - y)),
          g = clamp((e - 0.035) / 0.05, 0, 1),
          t = H(i, j, 6),
          n = fb(u * 8, w * 8, 8, 3, 4);
        const v = 0.8 + t * 0.1 + n * 0.08;
        return [...mix([0.42, 0.41, 0.39], [v, v, v * 0.985], g), g * 1.2, g > 0.5 ? 0.16 + n * 0.15 : 0.85];
      },
      1.2
    ),
    conc: makeTex(
      512,
      512,
      (u, w) => {
        const a = fb(u * 6, w * 6, 6, 3, 6),
          b = pn(u * 140, w * 140, 140, 9);
        const g = 0.6 + a * 0.26 + b * 0.05;
        return [g, g * 0.985, g * 0.96, a * 0.8 + b * 0.4, 0.88];
      },
      1.2
    ),
    bark: makeTex(
      256,
      512,
      (u, w) => {
        const a = fb(u * 16, w * 5, 9973, 4, 5),
          g = mix([0.13, 0.095, 0.07], [0.36, 0.29, 0.22], a);
        return [...g, a * 3, 0.95];
      },
      1.4
    ),
    bag: makeTex(
      256,
      256,
      (u, w) => {
        const x = Math.sin(u * 201) * 0.5 + 0.5,
          y = Math.sin(w * 201) * 0.5 + 0.5,
          a = fb(u * 6, w * 6, 6, 4, 4);
        const g = 0.55 + 0.25 * a + 0.2 * x * y;
        return [0.72 * g + 0.1, 0.64 * g + 0.08, 0.46 * g + 0.05, x * y * 1.2, 0.95];
      },
      1.2
    ),
  };
  const S = (t, o = {}, k = '') =>
    wet(new THREE.MeshStandardMaterial({ map: t?.map, normalMap: t?.normalMap, roughnessMap: t?.roughnessMap, vertexColors: true, ...o }), {
      key: k,
      nrm: k === 'lf' ? 'normal=normalize(vNormal);' : '',
      map:
        k === 'lf' && o.map
          ? '{ vec3 fN=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); diffuseColor.a*=smoothstep(.06,.42,abs(dot(fN,normalize(vViewPosition)))); }'
          : '',
    });
  M = {
    brick: S(T.brick),
    stone: S(T.stone),
    plaster: S(T.plaster, { normalScale: new THREE.Vector2(0.35, 0.35) }),
    tiles: S(T.tiles),
    fol: S(null, { map: leafTex(), alphaTest: 0.32, roughness: 0.65, side: THREE.DoubleSide }, 'lf'),
    pane: S(null, { transparent: true, opacity: 0.16, roughness: 0.03, metalness: 0.2, depthWrite: false }),
    roof: S(T.roof),
    wood: S(T.wood),
    conc: S(T.conc),
    bark: S(T.bark),
    bag: S(T.bag),
    paint: S(null, { roughness: 0.55 }),
    cloth: S(null, { roughness: 0.95 }),
    metal: S(null, { metalness: 0.95, roughness: 0.28 }),
    rubber: S(null, { roughness: 0.75 }),
    gloss: wet(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04 }), {
      key: 'gl',
    }),
    ice: S(null, { color: 0xd4f1ff, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.86 }),
    glass: S(null, { roughness: 0.04, metalness: 0.55, envMapIntensity: 1.3 }),
    leaf: S(null, { roughness: 0.7, side: THREE.DoubleSide }, 'lf'),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 7.4, 5.4) }),
  };
  return M;
}
export function uvBox(g, s) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)),
      ay = Math.abs(n.getY(i));
    if (ay > 0.6) u.setXY(i, p.getX(i) / s, p.getZ(i) / s);
    else if (ax > 0.6) u.setXY(i, p.getZ(i) / s, p.getY(i) / s);
    else u.setXY(i, p.getX(i) / s, p.getY(i) / s);
  }
  return g;
}
export class Kit {
  // collects solids and merges them by material
  constructor() {
    this.b = {};
    this.m = new THREE.Matrix4();
    this.st = [new THREE.Matrix4()];
  }
  at(x, y, z, ry, f, sc = 1) {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(sc, sc, sc));
    this.st.push(this.st.at(-1).clone().multiply(m));
    f();
    this.st.pop();
  }
  add(k, g, col = 0xffffff, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (!g.index) {
      const n = g.attributes.position.count;
      g.setIndex([...Array(n).keys()]);
    }
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.color) {
      const c = new THREE.Color(col),
        n = g.attributes.position.count,
        a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        a[i * 3] = c.r;
        a[i * 3 + 1] = c.g;
        a[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
    for (const q of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(q)) g.deleteAttribute(q);
    g.applyMatrix4(this.m.compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1))).applyMatrix4(
      this.st.at(-1)
    );
    (this.b[k] ||= []).push(g);
  }
  // collision boxes: every box and post becomes solid when the kit collects collisions
  solid(w, h, d, x, y, z) {
    if (!this.col) return;
    const e = this.st.at(-1).elements,
      p = V(x, y, z).applyMatrix4(this.st.at(-1)),
      s = Math.hypot(e[0], e[1], e[2]),
      a = Math.atan2(-e[2], e[0]);
    if (Math.abs(p.x) > 27 || Math.abs(p.z) > 27) return;
    this.col.push({ x: p.x, z: p.z, c: Math.cos(a), s: Math.sin(a), hx: (w / 2) * s, hz: (d / 2) * s, y0: p.y - (h / 2) * s, y1: p.y + (h / 2) * s });
  }
  box(k, w, h, d, x, y, z, col, s = 1, r = 0) {
    if (!this.nc && k !== 'leaf' && k !== 'glow' && Math.max(w, h, d) > 0.22) this.solid(w, h, d, x, y, z);
    this.add(k, uvBox(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), s), col, x, y, z);
  }
  cyl(k, r0, r1, h, x, y, z, col, n = 20, rx = 0, rz = 0) {
    if (!this.nc && h > 0.22) {
      const q = (r0 + r1) * 0.92;
      if (!rx && !rz) this.solid(q, h, q, x, y, z);
      else if (Math.abs(rz - Math.PI / 2) < 0.01) this.solid(h, q, q, x, y, z);
      else if (Math.abs(rx - Math.PI / 2) < 0.01) this.solid(q, q, h, x, y, z);
    }
    this.add(k, new THREE.CylinderGeometry(r0, r1, h, n), col, x, y, z, rx, 0, rz);
  }
  // round tower: like cyl, but the texture keeps its size s in metres
  drum(k, r0, r1, h, x, y, z, col, s = 2, n = 32) {
    const g = new THREE.CylinderGeometry(r0, r1, h, n),
      u = g.attributes.uv,
      m = Math.max(1, Math.round(((r0 + r1) * Math.PI) / s));
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * m, (u.getY(i) * h) / s);
    this.add(k, g, col, x, y, z);
    const q = (r0 + r1) * 0.92;
    if (!this.nc) this.solid(q, h, q, x, y, z);
  }
  tube(k, pts, r, col, n = 40, s = 10, close = false) {
    this.add(
      k,
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          pts.map(p => V(...p)),
          close,
          'catmullrom',
          0.4
        ),
        n,
        r,
        s,
        close
      ),
      col
    );
  }
  merged(k) {
    const g = mergeGeometries(this.b[k]);
    this.b = {};
    return g;
  }
  done(parent, cast = true) {
    const m = mats(),
      out = [];
    for (const k in this.b) {
      const q = new THREE.Mesh(mergeGeometries(this.b[k]), m[k]);
      q.castShadow = cast && k !== 'glow' && k !== 'pane';
      q.receiveShadow = true;
      parent.add(q);
      out.push(q);
    }
    this.b = {};
    return out;
  }
}
const prof = (pts, w, bevel) => {
  const s = new THREE.Shape();
  s.moveTo(...pts[0]);
  for (const p of pts.slice(1)) p.length > 2 ? s.quadraticCurveTo(...p) : s.lineTo(...p);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: w - bevel * 2,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 4,
    curveSegments: 10,
  });
  g.translate(0, 0, -(w - bevel * 2) / 2);
  return g;
};
const sm = (...a) => toCreasedNormals(prof(...a), 0.6);
export function car(K, x, y, z, ry, col, type = 'sedan') {
  K.at(x, y, z, ry, () => {
    carBody(K, type, col);
    carWheels(K, type);
  });
}
const leaves = (K, n, cx, cy, cz, rx, ry, rz, s, cols) => {
  const uv = [],
    p = [],
    c = [],
    nn = [],
    ix = [],
    a = V(),
    b = V(),
    d = V();
  for (let i = 0; i < n; i++) {
    const th = rnd() * 6.283,
      u = rnd() * 2 - 1,
      r = Math.pow(rnd(), 0.34),
      q = Math.sqrt(1 - u * u);
    const lump = 0.8 + 0.3 * Math.sin(th * 3 + u * 4 + cx) * Math.cos(u * 5 + cz);
    d.set(Math.cos(th) * q, u, Math.sin(th) * q);
    const x = cx + d.x * r * rx * lump,
      y = cy + d.y * r * ry * lump,
      z = cz + d.z * r * rz * lump;
    a.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
    b.crossVectors(a, d).normalize();
    a.crossVectors(b, d)
      .normalize()
      .lerp(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), 0.45);
    const e = s * (0.6 + rnd() * 0.8),
      co = cols[(rnd() * cols.length) | 0],
      l = (0.35 + 0.65 * r) * (0.75 + 0.35 * (d.y * 0.5 + 0.5)) * (0.8 + 0.4 * rnd()),
      k = p.length / 3;
    p.push(
      x - a.x * e,
      y - a.y * e,
      z - a.z * e,
      x + b.x * e,
      y + b.y * e,
      z + b.z * e,
      x + a.x * e,
      y + a.y * e,
      z + a.z * e,
      x - b.x * e,
      y - b.y * e,
      z - b.z * e
    );
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let j = 0; j < 4; j++) {
      c.push(co[0] * l, co[1] * l, co[2] * l);
      nn.push(d.x, d.y * 0.8 + 0.35, d.z);
    }
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.normalizeNormals();
  return g;
};
const GR = [
  [0.13, 0.25, 0.045],
  [0.19, 0.33, 0.07],
  [0.27, 0.4, 0.1],
  [0.1, 0.2, 0.04],
];
export function tree(K, x, y, z, h = 6, q = 1) {
  const t = h * 0.42;
  K.tube(
    'bark',
    [
      [x, y - 0.2, z],
      [x + 0.06, y + t * 0.5, z - 0.05],
      [x - 0.05, y + t, z + 0.06],
      [x, y + h * 0.7, z],
    ],
    0.024 * h,
    0xffffff,
    14,
    9
  );
  const k = h * 0.3;
  for (const [a, b, c, s] of [
    [0, 0.72, 0, 1],
    [0.55, 0.58, 0.2, 0.72],
    [-0.5, 0.6, -0.3, 0.74],
    [0.1, 0.56, -0.6, 0.7],
    [-0.15, 0.62, 0.55, 0.7],
  ]) {
    K.add(
      'fol',
      leaves(
        K,
        (150 * s * Math.sqrt(q)) | 0,
        x + a * k,
        y + h * b,
        z + c * k,
        k * s * 1.05,
        k * 0.86 * s,
        k * s * 1.05,
        (0.4 * h) / 6 / Math.sqrt(q),
        GR
      )
    );
    if (q > 0.5 && s < 1)
      K.tube(
        'bark',
        [
          [x, y + t * 0.9, z],
          [x + a * k * 0.5, y + h * b * 0.9, z + c * k * 0.5],
          [x + a * k * 0.9, y + h * b, z + c * k * 0.9],
        ],
        0.011 * h,
        0xffffff,
        6,
        6
      );
  }
}
const PG = [
  [0.05, 0.13, 0.045],
  [0.075, 0.18, 0.06],
  [0.04, 0.1, 0.04],
  [0.1, 0.21, 0.075],
];
export function pine(K, x, y, z, h = 8) {
  K.tube(
    'bark',
    [
      [x, y - 0.2, z],
      [x + 0.03, y + h * 0.5, z],
      [x, y + h * 0.96, z],
    ],
    0.019 * h,
    0xffffff,
    10,
    8
  );
  const n = 7;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1),
      r = h * 0.23 * (1 - t * 0.86),
      v = y + h * (0.24 + 0.7 * t);
    K.add('fol', leaves(K, (58 * (1.15 - t * 0.7)) | 0, x, v, z, r, h * 0.075, r, ((0.33 * h) / 7) * (1 - t * 0.35), PG));
  }
}
export function bush(K, x, y, z, r = 0.7) {
  K.solid(r * 1.1, r * 1.1, r * 1.1, x, y + r * 0.5, z);
  K.add('fol', leaves(K, 90, x, y + r * 0.55, z, r, r * 0.72, r, 0.27, GR));
}
export function house(K, w, d, h, x, y, z, ry, col, roof = 0xffffff, br = false) {
  K.at(x, y, z, ry, () => {
    const s = br ? 'brick' : 'plaster',
      c = br ? 0xffffff : col;
    K.box(s, w, h + 0.6, d, 0, h / 2 - 0.3, 0, c, 2);
    K.box('conc', w + 0.12, 0.5, d + 0.12, 0, 0.1, 0, 0xb8b4ae, 2);
    const e = 0.5,
      rh = d * 0.42,
      L = Math.hypot(d / 2 + e, rh);
    for (const s2 of [-1, 1]) {
      const g = uvBox(new THREE.BoxGeometry(w + e * 2, 0.14, L), 2.2),
        u = g.attributes.uv,
        n = g.attributes.normal,
        p = g.attributes.position;
      for (let i = 0; i < u.count; i++) if (Math.abs(n.getY(i)) > 0.5) u.setXY(i, p.getX(i) / 2.2, (p.getZ(i) * -s2) / 2.2);
      K.add('roof', g, roof, 0, h + rh / 2 - 0.02, s2 * (d / 4 + e / 2), s2 * Math.atan2(rh, d / 2 + e), 0, 0);
    }
    const sh = new THREE.Shape();
    sh.moveTo(-d / 2, 0);
    sh.lineTo(d / 2, 0);
    sh.lineTo(0, (rh * (d / 2)) / (d / 2 + e));
    for (const s2 of [-1, 1]) {
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false });
      uvBox(g, 2);
      K.add(s, g, c, s2 * (w / 2 - 0.1) - 0.1, h - 0.02, 0, 0, Math.PI / 2, 0);
    }
    for (const s2 of [-1, 1]) {
      const a = Math.atan2(rh, d / 2 + e);
      K.add(
        'wood',
        uvBox(new THREE.BoxGeometry(w + e * 2 - 0.02, 0.03, L), 1),
        0xf1ece2,
        0,
        h + rh / 2 - 0.02 - 0.085 * Math.cos(a),
        s2 * (d / 4 + e / 2) - s2 * 0.085 * Math.sin(a),
        s2 * a,
        0,
        0
      );
      K.cyl('metal', 0.07, 0.07, w + e * 2, 0, h - 0.04, s2 * (d / 2 + e + 0.05), 0xb9bfc4, 12, 0, Math.PI / 2);
    }
    K.box('brick', 0.6, 1.6, 0.6, w * 0.25, h + rh * 0.8, d * 0.12, 0xffffff, 2);
    const win = (a, b, s2, side) => {
      const X = side ? s2 * (w / 2 + 0.01) : a,
        Z = side ? a : s2 * (d / 2 + 0.01),
        wx = side ? 0.06 : 1.1,
        wz = side ? 1.1 : 0.06;
      K.box('paint', wx + (side ? 0.04 : 0.16), 1.36, wz + (side ? 0.16 : 0.04), X, b, Z, 0xf4f3ee);
      K.box('glass', wx + (side ? 0.07 : 0), 1.2, wz + (side ? 0 : 0.07), X, b, Z, 0x26343b);
      K.box('paint', side ? wx + 0.1 : 0.05, 1.2, side ? 0.05 : wz + 0.1, X, b, Z, 0xf4f3ee);
      K.box('conc', side ? 0.18 : 1.3, 0.06, side ? 1.3 : 0.18, X, b - 0.7, Z, 0xd8d5cf);
    };
    const nf = Math.max(1, Math.round(h / 2.8));
    for (let f = 0; f < nf; f++) {
      const b = 1.55 + f * 2.8,
        nw = Math.max(2, Math.floor(w / 2.6));
      for (let i = 0; i < nw; i++) {
        const a = ((i + 0.5) / nw) * w - w / 2;
        if (!(f === 0 && i === nw >> 1)) win(a, b, 1, 0);
        win(a, b, -1, 0);
      }
      const ns = Math.max(1, Math.floor(d / 3));
      for (let i = 0; i < ns; i++) {
        const a = ((i + 0.5) / ns) * d - d / 2;
        win(a, b, 1, 1);
        win(a, b, -1, 1);
      }
    }
    const nw = Math.max(2, Math.floor(w / 2.6)),
      a = (((nw >> 1) + 0.5) / nw) * w - w / 2;
    K.box('wood', 1, 2.1, 0.1, a, 1.2, d / 2 + 0.03, 0x7a4a2a, 1);
    K.box('paint', 1.2, 2.25, 0.06, a, 1.22, d / 2 + 0.02, 0xf4f3ee);
    K.box('conc', 1.6, 0.18, 1, a, 0.16, d / 2 + 0.5, 0xc9c5bf, 2);
    K.box('metal', 0.04, 0.14, 0.05, a + 0.4, 1.15, d / 2 + 0.1, 0xd8d8d8);
    K.box('roof', 1.9, 0.08, 1.1, a, 2.55, d / 2 + 0.5, roof, 2);
  });
}
export function lampPost(K, x, y, z, ry = 0) {
  K.at(x, y, z, ry, () => {
    K.cyl('metal', 0.05, 0.08, 5, 0, 2.5, 0, 0x4a5054);
    K.cyl('metal', 0.13, 0.15, 0.5, 0, 0.25, 0, 0x3a4044);
    K.tube(
      'metal',
      [
        [0, 4.9, 0],
        [0.15, 5.25, 0],
        [0.6, 5.38, 0],
        [1.15, 5.36, 0],
      ],
      0.035,
      0x4a5054,
      14,
      8
    );
    K.box('metal', 0.55, 0.07, 0.2, 1.25, 5.34, 0, 0x4a5054, 1, 0.03);
    K.box('paint', 0.42, 0.02, 0.15, 1.26, 5.3, 0, 0xfff3d6);
  });
}
export function grate(r = 0.34) {
  const K = new Kit(),
    g = new THREE.Group();
  K.add('metal', new THREE.TorusGeometry(r, 0.035, 8, 36), 0x5b6064, 0, 0.01, 0, Math.PI / 2);
  for (let i = -4; i <= 4; i++) {
    const a = (i / 4.6) * r;
    K.box('metal', 0.028, 0.035, 2 * Math.sqrt(r * r - a * a), a, 0.005, 0, 0x6a7074);
  }
  K.box('metal', 2 * r, 0.03, 0.04, 0, 0.0, 0, 0x6a7074);
  K.cyl('rubber', r, r, 0.01, 0, -0.03, 0, 0x020303, 30);
  K.done(g, false);
  return g;
}
export function leafPile(r = 0.6) {
  const K = new Kit(),
    g = new THREE.Group(),
    p = [],
    c = [],
    ix = [],
    co = [
      [0.36, 0.2, 0.06],
      [0.46, 0.3, 0.08],
      [0.26, 0.14, 0.05],
      [0.3, 0.3, 0.09],
      [0.5, 0.22, 0.05],
    ];
  for (let i = 0; i < 190; i++) {
    const a = rnd() * 6.283,
      q = Math.sqrt(rnd()) * r,
      y = (1 - q / r) * 0.13 * rnd() + 0.02 + rnd() * 0.03,
      s = 0.05 + rnd() * 0.06,
      t = rnd() * 6.283,
      tl = (rnd() - 0.5) * 0.9,
      x = Math.cos(a) * q,
      z = Math.sin(a) * q,
      k = p.length / 3,
      cc = co[(rnd() * 5) | 0],
      l = 0.6 + rnd() * 0.6,
      cx = Math.cos(t) * s,
      sx = Math.sin(t) * s;
    p.push(x - cx, y - tl * s, z - sx, x - sx * 0.6, y + 0.01, z + cx * 0.6, x + cx, y + tl * s, z + sx, x + sx * 0.6, y + 0.01, z - cx * 0.6);
    for (let j = 0; j < 4; j++) c.push(...cc.map(v => v * l));
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const q = new THREE.BufferGeometry();
  q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  q.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  q.setIndex(ix);
  q.computeVertexNormals();
  K.add('leaf', q);
  K.tube(
    'bark',
    [
      [-r * 0.6, 0.08, -0.1],
      [0, 0.14, 0.05],
      [r * 0.7, 0.07, 0.1],
    ],
    0.012,
    0xffffff,
    8,
    5
  );
  K.box('paint', 0.1, 0.16, 0.1, r * 0.3, 0.1, -r * 0.25, 0x2a6fb8, 1, 0.03);
  K.done(g);
  return g;
}
export function rakeModel() {
  const K = new Kit(),
    g = new THREE.Group();
  K.cyl('wood', 0.013, 0.016, 1.75, 0, 0.59, 0, 0xe0b070, 14);
  K.cyl('metal', 0.02, 0.024, 0.1, 0, -0.29, 0, 0x2f7d4d, 14);
  for (let i = -6; i <= 6; i++) {
    const a = i * 0.085;
    K.tube(
      'gloss',
      [
        [0, -0.31, 0],
        [Math.sin(a) * 0.18, -0.31 - Math.cos(a) * 0.16, -0.01],
        [Math.sin(a) * 0.36, -0.31 - Math.cos(a) * 0.3, 0],
        [Math.sin(a) * 0.38, -0.31 - Math.cos(a) * 0.32, 0.045],
      ],
      0.0045,
      0x2f9e44,
      8,
      5
    );
  }
  K.box('gloss', 0.16, 0.012, 0.012, 0, -0.46, -0.01, 0x2f9e44);
  K.done(g);
  return g;
}
export function pumpModel(ty = 'M') {
  if (ty === 'Y') return siphonModel();
  const K = new Kit(),
    g = new THREE.Group(),
    Y = { S: 0x2f9e44, M: 0xf0a500, L: 0xd0281e }[ty],
    B = 0x24282b;
  if (ty === 'L') {
    for (const s of [-1, 1]) for (const x of [-0.22, 0.22]) K.cyl('rubber', 0.13, 0.13, 0.07, x, 0.06, s * 0.27, 0x111315, 24, Math.PI / 2);
    K.tube(
      'metal',
      [
        [0.34, 0.12, 0],
        [0.62, 0.12, 0],
        [0.72, 0.16, 0],
      ],
      0.018,
      B,
      8,
      8
    );
    K.cyl('metal', 0.02, 0.02, 0.22, 0.2, 0.62, 0.08, 0x8d9398, 12);
  }
  for (const s of [-1, 1])
    K.tube(
      'metal',
      [
        [-0.34, 0.06, s * 0.22],
        [-0.36, 0.3, s * 0.22],
        [-0.3, 0.52, s * 0.22],
        [0.3, 0.52, s * 0.22],
        [0.36, 0.3, s * 0.22],
        [0.34, 0.06, s * 0.22],
        [-0.34, 0.06, s * 0.22],
      ],
      0.017,
      B,
      60,
      8
    );
  for (const x of [-0.3, 0.3])
    K.tube(
      'metal',
      [
        [x, 0.52, -0.22],
        [x, 0.52, 0.22],
      ],
      0.017,
      B,
      4,
      8
    );
  K.box('paint', 0.64, 0.03, 0.4, 0, 0.08, 0, B, 1, 0.01);
  K.box('gloss', 0.3, 0.22, 0.28, 0.12, 0.22, 0, Y, 1, 0.05);
  K.box('gloss', 0.24, 0.11, 0.26, 0.12, 0.4, 0, 0xc21a12, 1, 0.04);
  for (let i = 0; i < 6; i++) K.box('metal', 0.29, 0.008, 0.3, 0.12, 0.14 + i * 0.03, 0, 0x9aa0a5);
  K.cyl('metal', 0.13, 0.13, 0.16, -0.17, 0.24, 0, 0xb9bec2, 28, 0, Math.PI / 2);
  K.cyl('metal', 0.09, 0.11, 0.08, -0.27, 0.24, 0, 0x8d9398, 28, 0, Math.PI / 2);
  K.cyl('metal', 0.045, 0.045, 0.14, -0.17, 0.4, 0, 0xb9bec2, 18);
  K.cyl('rubber', 0.05, 0.05, 0.16, -0.36, 0.24, 0, 0x101010, 18, 0, Math.PI / 2);
  K.cyl('metal', 0.035, 0.035, 0.1, 0.28, 0.33, 0.13, 0x555a5e, 14, Math.PI / 2);
  K.tube(
    'rubber',
    [
      [-0.36, 0.24, 0],
      [-0.5, 0.22, 0],
      [-0.56, 0.12, 0],
      [-0.55, 0.03, 0],
    ],
    0.045,
    0x15181a,
    20,
    12
  );
  K.cyl('metal', 0.075, 0.075, 0.1, -0.55, 0.03, 0, 0x7d8388, 18);
  K.done(g);
  g.children.forEach(m => m.geometry.scale(...Array(3).fill({ S: 0.72, M: 1, L: 1.55 }[ty])));
  return g;
}
export function valveModel(col = 0xc21a12) {
  const g = new THREE.Group(),
    K = new Kit();
  K.cyl('metal', 0.045, 0.045, 1.1, 0, 0.55, 0, 0x8a9095);
  K.box('metal', 0.14, 0.16, 0.14, 0, 1.0, 0, 0x6a7075, 1, 0.03);
  K.done(g);
  const w = new THREE.Group(),
    K2 = new Kit();
  K2.add('gloss', new THREE.TorusGeometry(0.17, 0.018, 10, 36), col);
  for (let i = 0; i < 3; i++) K2.at(0, 0, 0, 0, () => K2.add('gloss', new THREE.BoxGeometry(0.33, 0.02, 0.02), col, 0, 0, 0, 0, 0, i * 1.047));
  K2.cyl('metal', 0.02, 0.02, 0.1, 0, 0, -0.04, 0xaaaaaa, 10, Math.PI / 2);
  K2.done(w);
  w.position.set(0, 1.0, 0.13);
  g.add(w);
  g.userData.wheel = w;
  return g;
}
export function sandbag() {
  const g = new RoundedBoxGeometry(0.72, 0.22, 0.4, 6, 0.1),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      k = 1 - 0.12 * Math.pow(Math.abs(x) / 0.36, 3);
    p.setXYZ(i, x + Math.sin(z * 20) * 0.006, p.getY(i) * k + Math.sin(x * 16 + z * 9) * 0.006, z * k);
  }
  g.computeVertexNormals();
  uvBox(g, 0.5);
  return g;
}
// squeegee: a long pole and a wide rubber blade
export function squeegeeModel() {
  const K = new Kit(),
    g = new THREE.Group();
  K.cyl('gloss', 0.013, 0.013, 1.75, 0, 0.59, 0, 0x1f7fd0, 14);
  K.cyl('metal', 0.022, 0.03, 0.1, 0, -0.29, 0, 0xb9c0c5, 14);
  K.box('metal', 0.62, 0.035, 0.03, 0, -0.35, 0, 0xc9ced2, 1, 0.008);
  K.box('rubber', 0.64, 0.06, 0.012, 0, -0.385, 0, 0x0c0d0e, 1, 0.003);
  for (const s of [-1, 1])
    K.tube(
      'metal',
      [
        [0, -0.27, 0],
        [s * 0.1, -0.31, 0],
        [s * 0.2, -0.345, 0],
      ],
      0.008,
      0xb9c0c5,
      8,
      6
    );
  K.done(g);
  return g;
}
// water vacuum: a pipe with a wide nozzle
export function vacModel() {
  const K = new Kit(),
    g = new THREE.Group();
  K.cyl('metal', 0.026, 0.026, 0.62, 0, 0, -0.12, 0xc4cacf, 20, Math.PI / 2);
  K.box('gloss', 0.3, 0.05, 0.1, 0, -0.01, -0.47, 0xf0a500, 1, 0.02);
  K.box('rubber', 0.31, 0.02, 0.11, 0, -0.04, -0.47, 0x101214, 1, 0.006);
  K.cyl('gloss', 0.042, 0.042, 0.16, 0, 0, 0.22, 0xf0a500, 20, Math.PI / 2);
  K.box('gloss', 0.05, 0.1, 0.05, 0, -0.07, 0.18, 0x24282b, 1, 0.012);
  K.tube(
    'rubber',
    [
      [0, 0, 0.3],
      [0.02, -0.05, 0.42],
      [0.08, -0.2, 0.5],
      [0.16, -0.5, 0.55],
    ],
    0.032,
    0x24282b,
    26,
    12
  );
  for (let i = 0; i < 7; i++) K.add('rubber', new THREE.TorusGeometry(0.033, 0.005, 6, 18), 0x3a3f43, 0, 0, 0.3 + i * 0.008);
  K.done(g);
  return g;
}
// flood barrier: a 1.6 m panel with legs
export function barrierGeo() {
  const K = new Kit();
  K.box('gloss', 1.6, 0.78, 0.07, 0, 0.45, 0, 0xd8412f, 1, 0.02);
  for (const y of [0.25, 0.45, 0.65]) K.box('gloss', 1.58, 0.06, 0.1, 0, y, 0, 0xf4f1ea, 1, 0.015);
  K.box('gloss', 1.6, 0.08, 0.16, 0, 0.04, 0, 0x202427, 1, 0.02);
  for (const s of [-0.55, 0.55]) {
    K.box('gloss', 0.06, 0.05, 0.5, s, 0.03, 0.2, 0x202427, 1, 0.01);
    K.add('gloss', new THREE.BoxGeometry(0.05, 0.62, 0.04), 0x202427, s, 0.32, 0.22, 0.62);
  }
  return K.merged('gloss');
}
export function tntModel() {
  const K = new Kit(),
    g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a = i ? (i - 1) * 1.047 : 0,
      r = i ? 0.058 : 0;
    K.cyl('gloss', 0.027, 0.027, 0.3, Math.cos(a) * r, 0, Math.sin(a) * r, 0xc4161c, 16);
    K.cyl('paint', 0.0275, 0.0275, 0.02, Math.cos(a) * r, 0.15, Math.sin(a) * r, 0xe8d9b8, 16);
  }
  for (const y of [-0.08, 0.08]) K.cyl('rubber', 0.088, 0.088, 0.035, 0, y, 0, 0x15181a, 20);
  K.box('paint', 0.09, 0.07, 0.03, 0, 0, 0.09, 0x24282b, 1, 0.006);
  K.add('glow', new THREE.SphereGeometry(0.008, 8, 6), 0xffffff, 0.02, 0.02, 0.108);
  K.tube(
    'rubber',
    [
      [0, 0.15, 0],
      [0.03, 0.2, 0.02],
      [0.09, 0.15, 0.05],
      [0.07, 0.02, 0.08],
    ],
    0.005,
    0x222222,
    16,
    6
  );
  K.done(g);
  return g;
}
export function palm(K, x, y, z, h, lean) {
  const c = new THREE.CatmullRomCurve3([V(0, 0, 0), V(lean * 0.25, h * 0.4, lean * 0.1), V(lean, h, lean * 0.3)]),
    tg = new THREE.TubeGeometry(c, 50, 0.11, 10),
    tp = tg.attributes.position;
  for (let j = 0; j <= 50; j++) {
    const q = c.getPointAt(j / 50),
      k = (1.35 - (0.55 * j) / 50) * (j % 2 ? 1.07 : 0.95);
    for (let i = 0; i <= 10; i++) {
      const n = j * 11 + i;
      tp.setXYZ(n, q.x + (tp.getX(n) - q.x) * k, tp.getY(n), q.z + (tp.getZ(n) - q.z) * k);
    }
  }
  tg.computeVertexNormals();
  K.add('bark', tg, 0xffffff, x, y, z);
  const p = [],
    co = [],
    ix = [],
    up = V(0, 1, 0);
  const strip = (pts, wid, col) => {
    const b = p.length / 3;
    pts.forEach((q, i) => {
      const t = V()
          .subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])
          .normalize(),
        s = V().crossVectors(t, up).normalize(),
        w = wid(i / (pts.length - 1)),
        k = 0.7 + (0.4 * i) / pts.length;
      p.push(q.x - s.x * w, q.y + w * 0.3, q.z - s.z * w, q.x + s.x * w, q.y + w * 0.3, q.z + s.z * w);
      co.push(...col.map(v => v * k), ...col.map(v => v * k));
      if (i) {
        const a = b + i * 2 - 2;
        ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
  };
  const T = V(lean, h, lean * 0.3);
  for (let f = 0; f < 18; f++) {
    const a = f * 2.399,
      el = 0.95 - (f / 18) * 1.35,
      Ln = 1.9 + rnd() * 0.5,
      sp = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10,
        d = t * Ln,
        e = Math.cos(el * (1 - t * 0.5));
      sp.push(V(T.x + Math.cos(a) * d * e, T.y + Math.sin(el) * d - 0.52 * t * t * Ln, T.z + Math.sin(a) * d * e));
    }
    const col = f > 16 ? [0.42, 0.33, 0.16] : [0.09 + rnd() * 0.06, 0.22 + rnd() * 0.1, 0.05];
    strip(sp, t => 0.015 * (1 - t) + 0.004, [0.32, 0.36, 0.14]);
    const sd = V(-Math.sin(a), 0, Math.cos(a));
    for (let k = 3; k < 34; k++)
      for (const s of [-1, 1]) {
        const t = k / 34,
          i = Math.min(9, Math.floor(t * 10)),
          q = sp[i].clone().lerp(sp[i + 1], t * 10 - i),
          fw = sp[i + 1].clone().sub(sp[i]).normalize(),
          l = (0.5 * Math.sin(Math.PI * Math.pow(t, 0.7)) + 0.1) * (0.9 + rnd() * 0.2),
          d = sd
            .clone()
            .multiplyScalar(s * 0.8)
            .add(fw.multiplyScalar(0.62))
            .normalize(),
          e = q.clone().addScaledVector(d, l);
        e.y -= 0.32 * l;
        strip([q, q.clone().addScaledVector(d, l * 0.5), e], u => 0.028 * (1 - u * u) + 0.002, col);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(co, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  K.add('leaf', g, 0, x, y, z);
}
