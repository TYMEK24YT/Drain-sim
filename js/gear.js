// Extra tools: leaf blower, freezer, jackhammer, sponges, portable drains. Also the models of upgraded shovels and buckets.
import * as THREE from 'three';
import { N, L, DX, clamp, smooth } from './core.js';
import { Kit, mats } from './props.js';
import { MAT, std } from './gfx.js';
import { Bags } from './things.js';
const R = Math.random,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const SHOVELS = [
  ['Shovel', 0xaeb7bd, 0xa37a4c, 0x6e4a2a],
  ['Steel shovel', 0x6f8fb0, 0x24282b, 0xc4161c],
  ['Titanium shovel', 0xdfe6ea, 0x1f6fd0, 0x15181a],
  ['Golden shovel', 0xffc23a, 0x5a2d16, 0xffc23a],
  ['Diamond shovel', 0x6fe6ff, 0x1c2030, 0x6fe6ff],
];
export const BUCKETS = [
  ['Bucket', 0xaab2b8, 0xa0683a],
  ['Blue barrel bucket', 0x1f6fd0, 0x15181a],
  ['Golden bucket', 0xffc23a, 0x5a2d16],
  ['Bottomless bucket', 0x7a4fe0, 0x101018],
];
export function shovelModel(t = 0) {
  const [, blade, wood, grip] = SHOVELS[clamp(t, 0, 4)],
    g = new THREE.Group(),
    K = new Kit(),
    m = t > 2 ? 'gloss' : 'metal';
  // the grain runs along the handle
  const pole = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([V(0, -0.25, 0.012), V(0, 0.1, 0.004), V(0, 0.5, 0), V(0, 0.74, 0)]),
      20,
      0.0165,
      14
    ),
    pu = pole.attributes.uv;
  for (let i = 0; i < pu.count; i++) pu.setXY(i, 0.03 + pu.getY(i) * 0.19, pu.getX(i) * 0.9);
  K.add(t === 1 || t === 2 ? 'gloss' : 'wood', pole, wood);
  K.tube(
    'gloss',
    [
      [0, 0.73, 0],
      [-0.045, 0.77, 0],
      [-0.066, 0.83, 0],
      [-0.06, 0.872, 0],
    ],
    0.0125,
    grip,
    14,
    10
  );
  K.tube(
    'gloss',
    [
      [0, 0.73, 0],
      [0.045, 0.77, 0],
      [0.066, 0.83, 0],
      [0.06, 0.872, 0],
    ],
    0.0125,
    grip,
    14,
    10
  );
  K.cyl('rubber', 0.0165, 0.0165, 0.135, 0, 0.872, 0, 0x15181a, 16, 0, Math.PI / 2);
  // blade: flat shoulders with a rolled step, a central rib and a pointed tip
  const nu = 18,
    nv = 26,
    p = [],
    ix = [],
    wd = 0.118 + t * 0.006;
  for (const o of [0, -0.006])
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const v = j / nv,
          u = (i / nu) * 2 - 1,
          w = wd * (v < 0.52 ? 0.97 + 0.05 * v : Math.pow(Math.max(0, 1 - Math.pow((v - 0.52) / 0.48, 2.1)), 0.62)) * Math.min(1, 0.9 + v * 3),
          x = u * w,
          y = 0.015 - v * 0.345;
        p.push(x, y, o + x * x * 4.2 + (y + 0.12) ** 2 * 1.1 - 0.017 * Math.exp(-x * x * 4200) * Math.max(0, 1 - v * 1.35));
      }
  const nn = (nu + 1) * (nv + 1);
  for (let k = 0; k < 2; k++)
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const q = k * nn + j * (nu + 1) + i,
          r = q + nu + 1;
        k ? ix.push(q, q + 1, r, q + 1, r + 1, r) : ix.push(q, r, q + 1, q + 1, r, r + 1);
      }
  const b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  b.setIndex(ix);
  b.computeVertexNormals();
  K.add(m, b, blade, 0, -0.27, 0);
  for (const s of [-1, 1])
    K.tube(
      m,
      [
        [s * 0.022, -0.262, -0.002],
        [s * wd * 0.5, -0.257, 0.006],
        [s * wd * 0.92, -0.262, 0.05],
      ],
      0.0065,
      blade,
      10,
      8
    );
  K.add(m, new THREE.CylinderGeometry(0.021, 0.027, 0.15, 16), blade, 0, -0.225, 0.004);
  K.done(g);
  const d = new THREE.IcosahedronGeometry(0.1, 3),
    q = d.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const n = 0.8 + 0.3 * Math.sin(q.getX(i) * 50 + q.getZ(i) * 38) * Math.cos(q.getY(i) * 44);
    q.setXYZ(i, q.getX(i) * n * 1.05, q.getY(i) * n * 1.35, Math.max(0, q.getZ(i)) * n * 0.85);
  }
  d.computeVertexNormals();
  const e = new THREE.Mesh(d, std({ color: 0x4a3322, roughness: 1 }, { key: 'dt' }));
  e.position.set(0, -0.41, 0.012);
  e.visible = false;
  g.add(e);
  g.userData.dirt = e;
  g.traverse(o => {
    if (o.isMesh && o.material === mats()[m]) {
      o.material = o.material.clone();
      o.material.onBeforeCompile = mats()[m].onBeforeCompile;
      o.material.customProgramCacheKey = mats()[m].customProgramCacheKey;
      o.material.side = THREE.DoubleSide;
    }
  });
  return g;
}
export function bucketModel(t = 0) {
  const [, c, h] = BUCKETS[clamp(t, 0, 3)],
    g = new THREE.Group(),
    K = new Kit(),
    m = t ? 'gloss' : 'metal',
    v = a => a.map(p => new THREE.Vector2(...p));
  K.add(
    m,
    new THREE.LatheGeometry(
      v([
        [0, 0.008],
        [0.108, 0.008],
        [0.11, 0],
        [0.115, 0.008],
        [0.121, 0.06],
        [0.124, 0.062],
        [0.124, 0.072],
        [0.122, 0.075],
        [0.136, 0.19],
        [0.139, 0.192],
        [0.139, 0.202],
        [0.137, 0.205],
        [0.146, 0.266],
        [0.153, 0.27],
        [0.154, 0.278],
        [0.146, 0.281],
        [0.107, 0.014],
        [0, 0.014],
      ]),
      44
    ),
    c
  );
  for (const s of [-1, 1]) {
    K.box('metal', 0.012, 0.05, 0.045, s * 0.149, 0.235, 0, 0x7d858b, 1, 0.004);
    K.cyl('metal', 0.012, 0.012, 0.02, s * 0.156, 0.245, 0, 0xc9ced2, 12, 0, Math.PI / 2);
  }
  K.tube(
    'metal',
    [
      [-0.157, 0.245, 0],
      [-0.15, 0.33, 0.05],
      [-0.08, 0.395, 0.1],
      [0, 0.41, 0.115],
      [0.08, 0.395, 0.1],
      [0.15, 0.33, 0.05],
      [0.157, 0.245, 0],
    ],
    0.0038,
    0x8a9095,
    44,
    8
  );
  K.cyl(t ? 'rubber' : 'wood', 0.0125, 0.0125, 0.11, 0, 0.408, 0.114, h, 14, 0, Math.PI / 2);
  K.done(g);
  return g;
}
export function blowerModel() {
  const K = new Kit(),
    g = new THREE.Group();
  K.cyl('gloss', 0.085, 0.085, 0.13, 0, 0, 0.12, 0xff7a1a, 26, 0, Math.PI / 2);
  K.cyl('rubber', 0.062, 0.062, 0.136, 0, 0, 0.12, 0x15181a, 22, 0, Math.PI / 2);
  K.add('gloss', new THREE.CylinderGeometry(0.036, 0.058, 0.2, 22), 0x24282b, 0, 0, -0.03, Math.PI / 2);
  K.add('gloss', new THREE.CylinderGeometry(0.034, 0.036, 0.44, 22), 0x24282b, 0, 0, -0.33, Math.PI / 2);
  K.box('gloss', 0.085, 0.035, 0.06, 0, 0, -0.55, 0xff7a1a, 1, 0.012);
  K.tube(
    'rubber',
    [
      [0, 0.07, 0.2],
      [0, 0.13, 0.16],
      [0, 0.135, 0.05],
      [0, 0.06, 0.0],
    ],
    0.014,
    0x15181a,
    14,
    10
  );
  K.done(g);
  return g;
}
export function freezerModel() {
  const K = new Kit(),
    g = new THREE.Group();
  K.cyl('gloss', 0.055, 0.055, 0.26, 0, 0.02, 0.1, 0xe8f4fa, 26, Math.PI / 2);
  K.cyl('metal', 0.057, 0.057, 0.02, 0, 0.02, 0.0, 0x9fd6ee, 26, Math.PI / 2);
  K.cyl('metal', 0.057, 0.057, 0.02, 0, 0.02, 0.2, 0x9fd6ee, 26, Math.PI / 2);
  K.cyl('metal', 0.018, 0.026, 0.3, 0, 0.02, -0.18, 0xb9c6ce, 18, Math.PI / 2);
  for (let i = 0; i < 3; i++) K.add('gloss', new THREE.TorusGeometry(0.03 + i * 0.006, 0.005, 8, 22), 0x39b6ea, 0, 0.02, -0.1 - i * 0.055);
  K.add('gloss', new THREE.CylinderGeometry(0.045, 0.022, 0.07, 20, 1, true), 0x39b6ea, 0, 0.02, -0.36, -Math.PI / 2);
  K.box('rubber', 0.035, 0.13, 0.05, 0, -0.07, 0.12, 0x1c2328, 1, 0.012);
  K.done(g);
  return g;
}
export function hammerModel() {
  const K = new Kit(),
    g = new THREE.Group();
  K.box('gloss', 0.13, 0.28, 0.12, 0, 0.28, 0, 0xf0a500, 1, 0.03);
  K.box('gloss', 0.135, 0.05, 0.125, 0, 0.26, 0, 0x1c2023, 1, 0.012);
  K.cyl('metal', 0.042, 0.042, 0.18, 0, 0.06, 0, 0x8f979c, 20);
  for (let i = 0; i < 5; i++) K.add('metal', new THREE.TorusGeometry(0.044, 0.006, 8, 22), 0x6d7479, 0, -0.01 + i * 0.03, 0, Math.PI / 2);
  K.cyl('metal', 0.016, 0.016, 0.3, 0, -0.17, 0, 0xc9ced2, 14);
  K.add('metal', new THREE.CylinderGeometry(0.016, 0.002, 0.1, 12), 0xc9ced2, 0, -0.37, 0);
  K.cyl('rubber', 0.017, 0.017, 0.42, 0, 0.44, 0, 0x15181a, 14, 0, Math.PI / 2);
  K.done(g);
  return g;
}
export function spongeGeo(s = 1) {
  const g = new THREE.SphereGeometry(0.26 * s, 30, 20),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / s,
      y = p.getY(i) / s,
      z = p.getZ(i) / s,
      q = 0.92 + 0.1 * Math.sin(x * 47 + z * 31) * Math.cos(y * 41 + x * 19),
      b = Math.pow(Math.pow(Math.abs(x / 0.26), 4) + Math.pow(Math.abs(y / 0.26), 4) + Math.pow(Math.abs(z / 0.26), 4), -0.25) * 0.8 + 0.2;
    p.setXYZ(i, x * q * b * 1.25 * s, y * q * b * 0.62 * s, z * q * b * 0.85 * s);
  }
  g.computeVertexNormals();
  return g;
}
export function spongeModel() {
  const g = new THREE.Group(),
    K = new Kit();
  K.add('cloth', spongeGeo(), 0xffd23c);
  K.done(g);
  return g;
}
export function siphonModel() {
  const K = new Kit(),
    g = new THREE.Group();
  K.cyl('metal', 0.1, 0.12, 0.2, 0, 0.12, 0, 0xb9c0c5, 24);
  for (let i = 0; i < 4; i++) K.cyl('rubber', 0.122, 0.124, 0.014, 0, 0.055 + i * 0.04, 0, 0x15181a, 24);
  K.tube(
    'gloss',
    [
      [0, 0.2, 0],
      [0, 0.42, 0],
      [-0.05, 0.52, 0],
      [-0.17, 0.46, 0],
    ],
    0.045,
    0x7a4fe0,
    22,
    14
  );
  K.box('metal', 0.34, 0.03, 0.34, 0, 0.015, 0, 0x5a6166, 1, 0.01);
  K.done(g);
  return g;
}

// frozen patches: they turn the water under them into a slab you can walk on, then melt and give the water back
export class Ice extends Bags {
  constructor(scene, flow) {
    const g = new THREE.CylinderGeometry(0.8, 0.76, 0.16, 22, 1),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)),
        k = 1 + 0.06 * Math.sin(a * 5) + 0.04 * Math.sin(a * 11 + 1);
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    super(scene, flow, { geo: g, mat: 'ice', hw: 0.7, hd: 0.7, h: 0, off: -0.05, R: 0.8, jit: 0, n: 160 });
    this.life = 45;
  }
  cells(b, f) {
    const a = v => clamp(Math.round((v / L + 0.5) * N), 0, N - 1),
      Q = 0.74;
    for (let j = a(b.z - Q); j <= a(b.z + Q); j++)
      for (let i = a(b.x - Q); i <= a(b.x + Q); i++) {
        const X = (i + 0.5) * DX - L / 2 - b.x,
          Z = (j + 0.5) * DX - L / 2 - b.z;
        if (X * X + Z * Z < Q * Q) f(j * N + i);
      }
    return [a(b.x - Q), a(b.z - Q), a(b.x + Q), a(b.z + Q)];
  }
  freeze(x, z, w) {
    if (this.list.length >= 160 || this.list.some(b => Math.hypot(b.x - x, b.z - z) < 0.85)) return false;
    const vol = Math.min(w.h, 1.2) * Math.PI * 0.5,
      b = { x, z, ry: R() * 6, y: w.y + 0.03, top: w.y + 0.03, t: 0, vol };
    this.list.push(b);
    this.flow.splat(x, z, 1.05, -Math.min(w.h * 2.2, 3));
    this.flow.touch(
      ...this.cells(b, k => {
        this.flow.obst[k] = Math.max(this.flow.obst[k], b.top);
      })
    );
    this.draw();
    return true;
  }
  update(dt) {
    for (const b of [...this.list])
      if ((b.t += dt) > this.life) {
        this.take(b);
        this.flow.volume(b.x, b.z, 0.8, b.vol);
      }
  }
}
export class Sponges {
  constructor(o) {
    Object.assign(this, o);
    this.list = [];
    this.w = {};
    this.geo = spongeGeo();
    const n = this.geo.attributes.position.count;
    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  }
  clear() {
    for (const s of this.list) this.scene.remove(s.m);
    this.list = [];
  }
  put(p) {
    const m = new THREE.Mesh(this.geo, mats().cloth.clone());
    m.material.onBeforeCompile = mats().cloth.onBeforeCompile;
    m.material.customProgramCacheKey = mats().cloth.customProgramCacheKey;
    m.material.color.set(0xffd23c);
    m.castShadow = m.receiveShadow = true;
    this.scene.add(m);
    this.list.push({ m, x: p.x, z: p.z, v: 0, cap: 6, t: 0, a: R() * 6 });
  }
  update(dt) {
    for (const s of this.list) {
      this.flow.sample(s.x, s.z, this.w);
      const h = this.w.h;
      s.t += dt;
      if (s.v < s.cap && h > 0.004) {
        const q = Math.min(1.1 * dt * smooth(0.002, 0.12, h), h * 0.16 * 2);
        s.v += q;
        this.flow.volume(s.x, s.z, 1.1, -q);
        for (let i = 0; i < 4; i++) {
          const a = R() * 6.283;
          this.flow.splat(s.x + Math.cos(a), s.z + Math.sin(a), 0.4, 0, -Math.cos(a) * dt * 1.4, -Math.sin(a) * dt * 1.4);
        }
      }
      const k = s.v / s.cap,
        sc = 1 + k * 1.5,
        full = s.v >= s.cap;
      if (full) s.f = (s.f || 0) + dt;
      const o = s.f ? Math.max(0, 1 - Math.max(0, s.f - 1.5) * 1.4) : 1;
      s.m.scale.setScalar(sc * o * (1 + Math.sin(s.t * 6) * 0.02 * (full ? 0 : 1)));
      s.m.position.set(s.x, this.flow.solidAt(s.x, s.z) + 0.16 * sc * o, s.z);
      s.m.rotation.y = s.a;
      s.m.material.color.setRGB(1 - 0.35 * k, 0.62 - 0.22 * k, 0.05 + 0.02 * k);
      if (o <= 0) {
        s.dead = true;
        this.scene.remove(s.m);
      }
    }
    if (this.list.some(s => s.dead)) this.list = this.list.filter(s => !s.dead);
  }
}
// air stream: pushes water, leaves and floating things away
export function blow(c, dt) {
  const { flow, cam, floats, leaves, spray, p, yaw } = c,
    fx = -Math.sin(yaw),
    fz = -Math.cos(yaw),
    w = {},
    k = Math.min(1.6, dt * 60);
  for (let i = 1; i < 7; i++) {
    const t = 0.5 + i * 0.62,
      x = p.x + fx * t,
      z = p.z + fz * t,
      W = 0.3 + t * 0.16,
      h = flow.sample(x, z, w).h;
    if (h > 0.003) {
      const a = (Math.min(h * 0.1, 0.01) * k) / (1 + i * 0.15);
      flow.splat(x, z, W, -a, fx * 0.3 * k, fz * 0.3 * k, 0.006);
      flow.splat(x + fx * 0.5, z + fz * 0.5, W, a, fx * 0.22 * k, fz * 0.22 * k);
      if (R() < dt * 9) spray.add(0, x, w.y + 0.02, z, 0.004 + R() * 0.008, fx * 4 + (R() - 0.5) * 2, 0.8 + R(), fz * 4 + (R() - 0.5) * 2, 1.5);
    }
  }
  const cone = (x, z) => {
    const X = x - p.x,
      Z = z - p.z,
      t = X * fx + Z * fz,
      b = Math.abs(-X * fz + Z * fx);
    return t > 0.2 && t < 5 && b < 0.4 + t * 0.25 ? 1 - t / 6 : 0;
  };
  for (const l of leaves.list) {
    const q = cone(l.x, l.z);
    if (q) {
      l.u += fx * q * dt * 16;
      l.v += fz * q * dt * 16;
      l.y += dt * 0.4 * q;
    }
  }
  for (const f of floats.list) {
    const q = cone(f.p.x, f.p.z);
    if (q) {
      f.v.x += (fx * q * dt * 7) / (0.5 + f.r);
      f.v.z += (fz * q * dt * 7) / (0.5 + f.r);
    }
  }
  if (R() < dt * 30) spray.add(1, p.x + fx * 1.2, cam.position.y - 0.35, p.z + fz * 1.2, 0.05 + R() * 0.08, fx * 9, -0.6, fz * 9, 0.35);
}
// breaks asphalt, tiles and concrete into soil that can be dug
export function crack(c, p) {
  const { flow, terrain, spray } = c,
    r = 0.42,
    a = v => clamp(Math.round((v / L + 0.5) * N), 1, N - 2);
  let n = 0;
  for (let j = a(p.z - r); j <= a(p.z + r); j++)
    for (let i = a(p.x - r); i <= a(p.x + r); i++) {
      const k = j * N + i,
        X = (i + 0.5) * DX - L / 2 - p.x,
        Z = (j + 0.5) * DX - L / 2 - p.z;
      if (Math.hypot(X, Z) > r * (0.75 + R() * 0.35) || flow.obst[k] > flow.ground[k] + 0.01) continue;
      const m = terrain.mat[k];
      if (m !== MAT.dirt && m !== MAT.grass && m !== MAT.sand) {
        terrain.mat[k] = MAT.dirt;
        flow.ground[k] -= 0.015 * R();
        n++;
      }
    }
  if (n) {
    flow.touch(a(p.x - r) - 1, a(p.z - r) - 1, a(p.x + r) + 1, a(p.z + r) + 1);
    terrain.tM.needsUpdate = true;
    for (let i = 0; i < 26; i++)
      spray.bit(
        p.x + (R() - 0.5) * 0.6,
        p.y + 0.05,
        p.z + (R() - 0.5) * 0.6,
        0.02 + R() * 0.05,
        (R() - 0.5) * 3,
        1 + R() * 2.4,
        (R() - 0.5) * 3,
        [0x8d8a84, 0x6b6863, 0x55524d][(R() * 3) | 0]
      );
  }
  return n;
}
