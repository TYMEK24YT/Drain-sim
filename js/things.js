// The player, floating things, pumps with hoses, sandbags, leaves and explosives.
import * as THREE from 'three';
import { N, L, DX, clamp, lerp, smooth } from './core.js';
import { Kit, mats, pumpModel, sandbag, tntModel, rnd } from './props.js';
import { MAT } from './gfx.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  R = Math.random;

// ---------- solid boxes (walls, furniture, steps) in a one metre grid ----------
export class Solids {
  constructor() {
    this.dyn = [];
    this.set([]);
  } // dyn: moving boxes (vehicles), checked on top of the grid
  set(list) {
    this.g = new Map();
    this.list = [];
    for (const b of list) this.add(b);
  }
  add(b) {
    this.list.push(b);
    const r = Math.abs(b.hx * b.c) + Math.abs(b.hz * b.s) + 0.3,
      q = Math.abs(b.hx * b.s) + Math.abs(b.hz * b.c) + 0.3;
    for (let j = Math.floor(b.z - q); j <= Math.floor(b.z + q); j++)
      for (let i = Math.floor(b.x - r); i <= Math.floor(b.x + r); i++) {
        const k = j * 256 + i;
        let a = this.g.get(k);
        if (!a) this.g.set(k, (a = []));
        a.push(b);
      }
    return b;
  }
  del(b) {
    for (const a of this.g.values()) {
      const i = a.indexOf(b);
      if (i >= 0) a.splice(i, 1);
    }
  }
  at(x, z) {
    return this.g.get(Math.floor(z) * 256 + Math.floor(x)) || NONE;
  }
  dist(b, x, z) {
    const X = x - b.x,
      Z = z - b.z,
      u = Math.max(0, Math.abs(X * b.c - Z * b.s) - b.hx),
      v = Math.max(0, Math.abs(X * b.s + Z * b.c) - b.hz);
    return Math.hypot(u, v);
  }
  floor(x, z, top) {
    let f = -99;
    for (const b of this.at(x, z)) if (b.y1 <= top && b.y1 > f && this.dist(b, x, z) < 0.17) f = b.y1;
    for (const b of this.dyn) if (b.y1 <= top && b.y1 > f && this.dist(b, x, z) < 0.1) f = b.y1;
    return f;
  }
  hit(x, z, r, y0, y1, own) {
    for (const b of this.at(x, z)) if (b.y1 > y0 && b.y0 < y1 && this.dist(b, x, z) < r) return b;
    for (const b of this.dyn) if (b.own !== own && b.y1 > y0 && b.y0 < y1 && this.dist(b, x, z) < r) return b;
    return null;
  }
  // shortest push out of a solid
  push(x, z, r, y0, y1, o) {
    const b = this.hit(x, z, r, y0, y1);
    if (!b) return false;
    const X = x - b.x,
      Z = z - b.z,
      u = X * b.c - Z * b.s,
      v = X * b.s + Z * b.c,
      du = b.hx + r - Math.abs(u),
      dv = b.hz + r - Math.abs(v);
    let mu = 0,
      mv = 0;
    if (du < dv) mu = Math.sign(u || 1) * Math.min(du, 0.06);
    else mv = Math.sign(v || 1) * Math.min(dv, 0.06);
    o.x += mu * b.c + mv * b.s;
    o.z += -mu * b.s + mv * b.c;
    return true;
  }
}
const NONE = [];
export class Player {
  constructor(cam, flow, spray, audio) {
    Object.assign(this, { cam, flow, spray, audio });
    this.p = V(0, 2, 0);
    this.v = V();
    this.yaw = 0;
    this.pit = -0.1;
    this.k = {};
    this.w = {};
    this.bob = 0;
    this.eye = 1.66;
    this.sm = 0;
    this.sw = 0;
    this.under = false;
    this.boost = 1;
    this.sol = new Solids();
    this.ride = null;
  }
  spawn(x, z, yaw) {
    this.yaw = yaw;
    this.pit = -0.14;
    this.ride = null;
    this.v.set(0, 0, 0);
    this.p.set(x, this.flow.solidAt(x, z) + this.eye, z);
    this.sm = 0;
  }
  floor(x, z, feet) {
    let f = -99;
    for (const [a, b] of [
      [0, 0],
      [0.2, 0],
      [-0.2, 0],
      [0, 0.2],
      [0, -0.2],
    ]) {
      const s = this.flow.solidAt(x + a, z + b);
      if (s <= feet + 0.47 && s > f) f = s;
    }
    if (f < -50) f = this.flow.solidAt(x, z);
    return Math.max(f, this.sol.floor(x, z, feet + 0.47));
  }
  blocked(x, z, feet) {
    const r = 0.25;
    for (let i = 0; i < 8; i++) {
      const a = i * 0.7854,
        X = x + Math.cos(a) * r,
        Z = z + Math.sin(a) * r;
      if (this.flow.solidAt(X, Z) > feet + 0.47) return true;
    }
    return !!this.sol.hit(x, z, 0.243, feet + 0.47, feet + 1.7);
  }
  // riding a slide
  slide(c, ln) {
    this.ride = { c, ln, t: 0, v: 2, y: null };
  }
  update(dt) {
    const { p, v, k, flow, w, eye } = this;
    if (this.fly) {
      const f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0),
        s = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0),
        u = (k.Space ? 1 : 0) - (k.KeyC || k.ControlLeft ? 1 : 0),
        sp = (k.ShiftLeft ? 20 : 8) * (this.flyS || 1),
        c = Math.cos(this.pit),
        a = Math.min(1, dt * 7);
      v.x += ((-Math.sin(this.yaw) * c * f + Math.cos(this.yaw) * s) * sp - v.x) * a;
      v.z += ((-Math.cos(this.yaw) * c * f - Math.sin(this.yaw) * s) * sp - v.z) * a;
      v.y += ((Math.sin(this.pit) * f + u) * sp - v.y) * a;
      p.addScaledVector(v, dt);
      p.x = clamp(p.x, -60, 60);
      p.z = clamp(p.z, -60, 60);
      p.y = clamp(p.y, -7, 45);
      if (Math.abs(p.x) < L / 2 && Math.abs(p.z) < L / 2) {
        p.y = Math.max(p.y, flow.groundAt(p.x, p.z) + 0.15);
        flow.sample(p.x, p.z, w);
      } else w.y = -99;
      this.under = w.y > -50 && p.y < w.y;
      this.dep = 0;
      this.swim = false;
      this.ride = null;
      this.cam.position.copy(p);
      this.cam.rotation.order = 'YXZ';
      this.cam.rotation.set(this.pit, this.yaw, 0);
      return;
    }
    if (this.ride) {
      const q = this.ride,
        a = q.c.getPointAt(Math.min(1, q.t)),
        t = q.c.getTangentAt(Math.min(1, q.t)),
        y = Math.atan2(-t.x, -t.z);
      q.v += (-t.y * 9.81 * 0.75 - q.v * 0.16 + 0.6) * dt;
      q.t += (q.v * dt) / q.ln;
      if (q.y !== null) {
        let d = y - q.y;
        d -= Math.round(d / 6.2832) * 6.2832;
        this.yaw += d;
      } else this.yaw = y;
      q.y = y;
      p.set(a.x, a.y + 0.95, a.z);
      this.dep = 0;
      this.under = false;
      if (R() < dt * 50)
        this.spray.add(
          0,
          a.x + t.x * 0.6 + (R() - 0.5) * 0.5,
          a.y + 0.15,
          a.z + t.z * 0.6 + (R() - 0.5) * 0.5,
          0.012,
          t.x * q.v + (R() - 0.5) * 2,
          1.4 + R() * 1.5,
          t.z * q.v + (R() - 0.5) * 2
        );
      if (q.t >= 1) {
        v.copy(t).multiplyScalar(Math.min(8, q.v));
        v.y = Math.min(v.y, 0.5);
        this.wasIn = false;
        this.ride = null;
      }
      this.cam.position.copy(p);
      this.cam.rotation.order = 'YXZ';
      this.cam.rotation.set(this.pit, this.yaw, Math.sin(q.t * 30) * 0.02);
      return;
    }
    flow.sample(p.x, p.z, w);
    const dep = w.y > -50 ? w.y - (p.y - eye) : 0,
      sub = clamp((dep - 0.55) / 0.8, 0, 1),
      swim = (this.swim = dep > 1.22);
    this.dep = dep;
    const fx = -Math.sin(this.yaw),
      fz = -Math.cos(this.yaw),
      mf = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0),
      ms = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0),
      run = (k.ShiftLeft ? 1.65 : 1) * this.boost,
      n = Math.hypot(mf, ms) || 1;
    let wx = (fx * mf - fz * ms) / n,
      wz = (fz * mf + fx * ms) / n,
      wy = 0;
    let feet = p.y - eye;
    const gr = this.floor(p.x, p.z, feet),
      onG = feet < gr + 0.03;
    if (swim) {
      const c = Math.cos(this.pit);
      if (mf) {
        wx = (fx * mf * c - fz * ms) / n;
        wz = (fz * mf * c + fx * ms) / n;
        wy = (Math.sin(this.pit) * mf) / n;
        if (!this.under && this.pit > -0.45) wy = 0;
      }
      if (k.Space) wy += 0.9;
      if (k.KeyC || k.ControlLeft) wy -= 1;
      const a = 6 * run * (1 + 0.28 * (this.fins || 0)),
        dr = Math.exp(-dt * 2.3),
        gx = w.u * 0.8,
        gz = w.w * 0.8;
      v.x = gx + (v.x - gx + wx * a * dt) * dr;
      v.z = gz + (v.z - gz + wz * a * dt) * dr;
      const s2 = clamp((dep - 0.1) / 1.6, 0, 1);
      v.y += wy * a * dt + 9.81 * (s2 < 0.9 ? s2 * 1.11 - 1 : 0.04) * dt;
      v.y *= Math.exp(-dt * 2.6);
      if ((mf || ms) && !this.under) {
        this.st = (this.st || 0) + dt * 1.8;
        if (this.st > 1) {
          this.st = 0;
          this.sd = -(this.sd || 1);
          this.spray.splash(p.x + fx * 0.6 - fz * 0.3 * this.sd, p.z + fz * 0.6 + fx * 0.3 * this.sd, 0.08, 1.7);
          this.audio.wade(1);
        }
      }
    } else {
      const wade = 1 - 0.55 * smooth(0.1, 1.1, dep),
        sp = 3.3 * run * wade,
        a = onG ? 12 : 2.5;
      v.x += (wx * sp + w.u * smooth(0.25, 0.9, dep) * 0.55 - v.x) * Math.min(1, a * dt);
      v.z += (wz * sp + w.w * smooth(0.25, 0.9, dep) * 0.55 - v.z) * Math.min(1, a * dt);
      v.y -= 9.81 * (this.grav || 1) * (1 - sub * 0.5) * dt;
      if (onG && k.Space && v.y <= 0.1) {
        v.y = 4.2 * Math.sqrt(this.jump || 1);
        this.audio.step(false);
      }
      if (onG && (mf || ms)) {
        const b0 = Math.floor(this.bob / Math.PI);
        this.bob += dt * 8 * Math.sqrt(run * wade);
        if (Math.floor(this.bob / Math.PI) !== b0) {
          this.audio.step(dep > 0.02 && dep < 0.3);
          if (dep > 0.12) this.audio.wade(Math.min(1, 0.35 + dep) * Math.min(1.2, run));
          if (dep > 0.04) {
            const s = (this.sd = -(this.sd || 1)) * 0.16;
            flow.drop(p.x + fx * 0.75 - fz * s, p.z + fz * 0.75 + fx * s, 0.17, 0.05 * Math.min(1, 0.4 + dep) * run);
          }
          if (dep > 0.05) this.spray.splash(p.x + fx * 0.25, p.z + fz * 0.25, 0.06 + dep * 0.06, 1.3 + 0.5 * run);
        }
      }
    }
    // movement separately along each axis: sliding along walls
    feet = p.y - eye;
    for (let i = 0; i < 3 && this.sol.push(p.x, p.z, 0.25, feet + 0.47, feet + 1.7, p); i++);
    if (v.y > 0 && this.sol.hit(p.x, p.z, 0.2, feet + 1.68, feet + 1.8 + v.y * dt)) v.y = 0;
    const nx = p.x + v.x * dt,
      nz = p.z + v.z * dt;
    let hit = false;
    if (!this.blocked(nx, p.z, feet)) p.x = nx;
    else {
      v.x = 0;
      hit = true;
    }
    if (!this.blocked(p.x, nz, feet)) p.z = nz;
    else {
      v.z = 0;
      hit = true;
    }
    p.y += v.y * dt;
    if (hit && dep > 0.35 && (mf > 0 || k.Space)) {
      v.y = Math.min(3.4, v.y + 32 * dt);
    }
    const lim = L / 2 - 0.5;
    p.x = clamp(p.x, -lim, lim);
    p.z = clamp(p.z, -lim, lim);
    const g2 = this.floor(p.x, p.z, p.y - eye);
    feet = p.y - eye;
    if (swim && !onG && dep > 1.5) {
      if (p.y < g2 + 0.4) {
        p.y = g2 + 0.4;
        v.y = Math.max(0, v.y);
      }
    } else if (feet < g2) {
      const up = g2 - feet;
      if (up > 0.04 && up < 0.6) this.sm += up;
      if (v.y < -4) {
        this.audio.step(false);
      }
      p.y = g2 + eye;
      v.y = Math.max(0, v.y);
    }
    if (dep > 0.3 && !this.wasIn && v.y < -1.6) {
      this.spray.splash(p.x, p.z, 0.3, -v.y * 1.1);
      this.audio.splash(Math.min(1, -v.y / 6), null, 0.45);
    }
    this.wasIn = dep > 0.15;
    const sp = Math.hypot(v.x - w.u, v.z - w.w);
    if (dep > 0.06 && sp > 0.2) {
      const q = Math.min(1, dep * 2.2) * dt * 60;
      const e = swim ? 0.3 : 1; // a swimmer slides, a wading person ploughs
      flow.splat(
        p.x + v.x * 0.16,
        p.z + v.z * 0.16,
        0.6,
        0.0075 * sp * q * e,
        v.x * 0.075 * q * e,
        v.z * 0.075 * q * e,
        sp > 2.4 ? 0.014 * q : 0.002 * q
      );
      flow.splat(p.x - v.x * 0.14, p.z - v.z * 0.14, 0.6, -0.0075 * sp * q * e);
      flow.wake(p.x, p.z, v.x - w.u, v.z - w.w, dep > 0.8 ? 0.3 : 0.2, Math.min(1, 0.35 + dep) * dt * 60);
    } else if (dep > 0.06 && Math.random() < dt * 2.2) flow.drop(p.x + (Math.random() - 0.5) * 0.3, p.z + (Math.random() - 0.5) * 0.3, 0.2, 0.005);
    const wu = this.under;
    let ey = p.y;
    {
      // the eye never rests exactly on the surface: it snaps a few cm above or below
      const s = flow.sample(p.x, p.z, w).y,
        q = 0.085;
      if (s > -50 && Math.abs(p.y - s) < q * 1.6) {
        const up = wu ? p.y > s + 0.05 : p.y > s - 0.05;
        ey = up ? Math.max(p.y, s + q) : Math.min(p.y, s - q);
        this.under = !up;
      } else this.under = s > -50 && p.y < s;
    }
    this.ey = (this.ey ?? 0) + (ey - p.y - (this.ey ?? 0)) * Math.min(1, dt * 14);
    if (wu && !this.under) this.onEmerge?.();
    this.sm *= Math.exp(-dt * 13);
    this.sw += ((swim ? 1 : 0) - this.sw) * Math.min(1, dt * 5);
    this.cam.position.set(
      p.x,
      p.y + this.ey - this.sm + Math.sin(this.bob * 2) * 0.022 * (1 - this.sw) + Math.sin(flow.time * 1.6) * 0.015 * this.sw,
      p.z
    );
    this.cam.rotation.order = 'YXZ';
    this.cam.rotation.set(this.pit, this.yaw, 0);
  }
}

// ---------- floating things ----------
const FM = {
  box: K => {
    K.box('wood', 0.5, 0.4, 0.4, 0, 0, 0, 0xb98a55, 0.5, 0.01);
    K.box('paint', 0.52, 0.05, 0.1, 0, 0.06, 0.16, 0x8a5a30);
    return [0.26, 0.5];
  },
  ball: K => {
    K.add('gloss', new THREE.SphereGeometry(0.18, 28, 18), 0xf4f4f4);
    for (let i = 0; i < 3; i++) K.add('gloss', new THREE.SphereGeometry(0.1815, 10, 18, i * 2.094, 0.75), [0xd3121a, 0x1463c7, 0xf5b400][i]);
    return [0.18, 0.15];
  },
  tire: K => {
    K.add('rubber', new THREE.TorusGeometry(0.25, 0.1, 14, 36), 0x17181a, 0, 0, 0, Math.PI / 2);
    return [0.2, 0.8];
  },
  bag: K => {
    const g = new THREE.IcosahedronGeometry(0.26, 3),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        n = 1 + 0.1 * Math.sin(x * 40 + z * 23) * Math.cos(y * 31),
        t = y > 0.12 ? 1 - (y - 0.12) * 2.6 : 1;
      p.setXYZ(i, x * n * t, y * n + (y > 0.18 ? 0.05 : 0), z * n * t);
    }
    g.computeVertexNormals();
    K.add('gloss', g, 0x111315);
    return [0.23, 0.3];
  },
  duck: K => {
    const b = new THREE.SphereGeometry(0.13, 28, 20),
      p = b.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i),
        t = Math.max(0, -z - 0.04);
      p.setXYZ(i, p.getX(i) * 0.8, p.getY(i) * 0.68 + t * t * 9, z * 1.1);
    }
    b.computeVertexNormals();
    K.add('gloss', b, 0xffc107);
    K.add('gloss', new THREE.SphereGeometry(0.072, 24, 16), 0xffc107, 0, 0.115, 0.065);
    K.box('gloss', 0.05, 0.018, 0.06, 0, 0.105, 0.145, 0xf2590c, 1, 0.008);
    for (const s of [-1, 1]) K.add('rubber', new THREE.SphereGeometry(0.011, 10, 8), 0x080808, s * 0.035, 0.135, 0.122);
    return [0.12, 0.25];
  },
  chair: K => {
    K.box('wood', 0.42, 0.04, 0.42, 0, 0, 0, 0xb98652, 0.5, 0.01);
    for (const a of [-0.18, 0.18]) for (const b of [-0.18, 0.18]) K.box('wood', 0.04, 0.44, 0.04, a, -0.22, b, 0xa87440, 0.5);
    for (const a of [-0.18, 0.18]) K.box('wood', 0.04, 0.5, 0.035, a, 0.26, -0.19, 0xa87440, 0.5);
    K.box('wood', 0.4, 0.14, 0.025, 0, 0.42, -0.19, 0xb98652, 0.5);
    return [0.3, 0.6];
  },
  book: K => {
    K.box('paint', 0.22, 0.035, 0.3, 0, 0, 0, 0x274f73, 1, 0.008);
    K.box('paint', 0.205, 0.028, 0.29, 0.012, 0, 0, 0xf1eadb);
    return [0.1, 0.7];
  },
  bottle: K => {
    K.add(
      'glass',
      new THREE.LatheGeometry(
        [
          [0, 0],
          [0.04, 0],
          [0.042, 0.02],
          [0.042, 0.17],
          [0.016, 0.23],
          [0.015, 0.29],
          [0, 0.29],
        ].map(p => new THREE.Vector2(...p)),
        20
      ),
      0x2c6b3a,
      0,
      0,
      -0.15,
      Math.PI / 2
    );
    return [0.06, 0.5];
  },
  ring: K => {
    K.add('gloss', new THREE.TorusGeometry(0.33, 0.1, 16, 44), 0xf6f4ee, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 4; i++) K.add('gloss', new THREE.TorusGeometry(0.33, 0.102, 16, 12, 0.45), 0xcf1420, 0, 0, 0, Math.PI / 2, 0, i * 1.571);
    return [0.2, 0.15];
  },
  mat: K => {
    for (let i = 0; i < 5; i++)
      K.add('gloss', new THREE.CapsuleGeometry(0.085, 1.5, 6, 14), i % 2 ? 0xffffff : 0xf2668f, (i - 2) * 0.15, 0, 0, Math.PI / 2);
    K.add('gloss', new THREE.CapsuleGeometry(0.1, 0.55, 6, 14), 0xf2668f, 0, 0.08, -0.68, 0, 0, Math.PI / 2);
    return [0.3, 0.1];
  },
  barrel: K => {
    K.cyl('gloss', 0.28, 0.28, 0.85, 0, 0, 0, 0x1b5a94, 32);
    for (const y of [-0.4, -0.14, 0.14, 0.4]) K.cyl('gloss', 0.29, 0.29, 0.03, 0, y, 0, 0x174e80, 32);
    return [0.36, 0.35];
  },
  log: K => {
    K.cyl('bark', 0.15, 0.17, 1.7, 0, 0, 0, 0xffffff, 14, 0, Math.PI / 2);
    for (const s of [-1, 1]) K.cyl('wood', 0.145, 0.145, 0.01, s * 0.855, 0, 0, 0xe0bd8a, 14, 0, Math.PI / 2);
    return [0.18, 0.6];
  },
  plank: K => {
    K.box('wood', 2.0, 0.05, 0.24, 0, 0, 0, 0xd9a866, 0.6, 0.008);
    return [0.14, 0.55];
  },
  pallet: K => {
    for (let i = 0; i < 5; i++) K.box('wood', 1.1, 0.025, 0.14, 0, 0.055, -0.36 + i * 0.18, 0xd2a36e, 0.6);
    for (const x of [-0.48, 0, 0.48]) K.box('wood', 0.1, 0.08, 0.86, x, 0, 0, 0xb98a55, 0.6);
    return [0.32, 0.5];
  },
  cone: K => {
    K.add('gloss', new THREE.ConeGeometry(0.13, 0.46, 28), 0xff5a10, 0, 0.04, 0);
    K.cyl('paint', 0.073, 0.095, 0.09, 0, 0.08, 0, 0xffffff, 28);
    K.box('rubber', 0.34, 0.03, 0.34, 0, -0.2, 0, 0x1a1c1e, 1, 0.01);
    return [0.2, 0.4];
  },
  suitcase: K => {
    K.box('cloth', 0.56, 0.38, 0.18, 0, 0, 0, 0x7b3f2a, 1, 0.04);
    for (const x of [-0.17, 0.17]) K.box('rubber', 0.035, 0.385, 0.185, x, 0, 0, 0x2b1a12, 1, 0.01);
    K.tube(
      'rubber',
      [
        [-0.07, 0.19, 0],
        [-0.06, 0.24, 0],
        [0.06, 0.24, 0],
        [0.07, 0.19, 0],
      ],
      0.012,
      0x2b1a12,
      14,
      8
    );
    for (const x of [-0.17, 0.17]) K.box('metal', 0.04, 0.05, 0.02, x, 0.08, 0.095, 0xd4b45a);
    return [0.22, 0.45];
  },
  toolbox: K => {
    K.box('gloss', 0.48, 0.2, 0.22, 0, -0.02, 0, 0xc4161c, 1, 0.02);
    K.box('gloss', 0.5, 0.06, 0.24, 0, 0.1, 0, 0x24282b, 1, 0.015);
    K.tube(
      'metal',
      [
        [-0.13, 0.12, 0],
        [-0.12, 0.19, 0],
        [0.12, 0.19, 0],
        [0.13, 0.12, 0],
      ],
      0.011,
      0xb9c0c5,
      14,
      8
    );
    for (const x of [-0.14, 0.14]) K.box('metal', 0.04, 0.06, 0.02, x, 0.06, 0.12, 0xd0d5d8);
    return [0.18, 0.95];
  },
  canister: K => {
    K.box('gloss', 0.28, 0.36, 0.16, 0, 0, 0, 0xd0281e, 1, 0.035);
    K.box('gloss', 0.2, 0.22, 0.165, 0, -0.02, 0, 0xb01e16, 1, 0.02);
    K.cyl('rubber', 0.025, 0.025, 0.05, 0.09, 0.2, 0, 0x16181a, 16);
    K.tube(
      'gloss',
      [
        [-0.09, 0.17, 0],
        [-0.07, 0.23, 0],
        [0.02, 0.23, 0],
        [0.04, 0.17, 0],
      ],
      0.014,
      0xd0281e,
      12,
      8
    );
    return [0.19, 0.35];
  },
  pillow: K => {
    const g = new THREE.SphereGeometry(0.3, 28, 18),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / 0.3,
        z = p.getZ(i) / 0.3,
        q = Math.max(Math.abs(x), Math.abs(z), 0.2) / Math.max(Math.hypot(x, z), 0.01);
      p.setXYZ(i, x * 0.32 * (1 / Math.max(0.75, q > 1 ? 1 : q)), p.getY(i) * 0.35, z * 0.24 * (1 / Math.max(0.75, q > 1 ? 1 : q)));
    }
    g.computeVertexNormals();
    K.add('cloth', g, 0xe8edf2);
    return [0.2, 0.4];
  },
  umbrella: K => {
    K.add('cloth', new THREE.ConeGeometry(0.48, 0.22, 8, 1, true), 0x1f7fd0, 0, 0.12, 0);
    K.add('cloth', new THREE.ConeGeometry(0.475, 0.215, 8, 1, true).scale(1, 1, 1), 0x14558c, 0, 0.115, 0);
    K.cyl('metal', 0.009, 0.009, 0.75, 0, -0.12, 0, 0xc9ced2, 10);
    K.tube(
      'wood',
      [
        [0, -0.48, 0],
        [0, -0.55, 0],
        [0.04, -0.59, 0],
        [0.08, -0.55, 0],
      ],
      0.014,
      0xa86b3a,
      14,
      8
    );
    return [0.3, 0.35];
  },
  basket: K => {
    K.nc = true;
    for (const y of [-0.12, -0.04, 0.04, 0.12]) {
      for (const s of [-1, 1]) {
        K.box('gloss', 0.46, 0.018, 0.016, 0, y, s * 0.15, 0xc4161c);
        K.box('gloss', 0.016, 0.018, 0.3, s * 0.23, y, 0, 0xc4161c);
      }
    }
    for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) K.box('gloss', 0.014, 0.26, 0.014, i * 0.055, 0, s * 0.15, 0xa81218);
    K.box('gloss', 0.46, 0.014, 0.3, 0, -0.13, 0, 0xa81218);
    K.tube(
      'metal',
      [
        [-0.2, 0.12, 0],
        [-0.17, 0.27, 0],
        [0.17, 0.27, 0],
        [0.2, 0.12, 0],
      ],
      0.007,
      0xb9c0c5,
      14,
      6
    );
    return [0.2, 0.55];
  },
  melon: K => {
    const g = new THREE.SphereGeometry(0.19, 36, 24),
      n = g.attributes.position.count,
      c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(g.attributes.position.getZ(i), g.attributes.position.getX(i)),
        t = Math.sin(a * 9 + Math.sin(g.attributes.position.getY(i) * 40) * 0.5) > 0.1;
      c.set(t ? [0.1, 0.32, 0.06] : [0.02, 0.12, 0.02], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.scale(1.2, 1, 1);
    K.add('gloss', g);
    return [0.19, 0.6];
  },
  bear: K => {
    const c = 0x9a6535,
      d = 0xd0a068;
    K.add('cloth', new THREE.SphereGeometry(0.13, 22, 16), c, 0, 0, 0);
    K.add('cloth', new THREE.SphereGeometry(0.095, 22, 16), c, 0, 0.18, 0.01);
    for (const s of [-1, 1]) {
      K.add('cloth', new THREE.SphereGeometry(0.036, 14, 10), c, s * 0.07, 0.26, 0);
      K.add('cloth', new THREE.CapsuleGeometry(0.04, 0.1, 6, 12), c, s * 0.15, 0.04, 0.03, 0, 0, s * 0.9);
      K.add('cloth', new THREE.CapsuleGeometry(0.05, 0.09, 6, 12), c, s * 0.07, -0.11, 0.09, 1.3);
      K.add('rubber', new THREE.SphereGeometry(0.01, 8, 6), 0x080808, s * 0.035, 0.2, 0.095);
    }
    K.add('cloth', new THREE.SphereGeometry(0.04, 14, 10), d, 0, 0.16, 0.085);
    K.add('rubber', new THREE.SphereGeometry(0.013, 8, 6), 0x080808, 0, 0.175, 0.125);
    return [0.17, 0.4];
  },
  basketball: K => {
    K.add('rubber', new THREE.SphereGeometry(0.17, 30, 20), 0xd9661a);
    for (const [x, y] of [
      [0, 0],
      [Math.PI / 2, 0],
      [0, Math.PI / 2],
    ])
      K.add('rubber', new THREE.TorusGeometry(0.17, 0.0035, 6, 40), 0x15100c, 0, 0, 0, x, y);
    return [0.17, 0.12];
  },
  cooler: K => {
    K.box('gloss', 0.52, 0.3, 0.32, 0, -0.02, 0, 0x1f7fd0, 1, 0.03);
    K.box('gloss', 0.54, 0.07, 0.34, 0, 0.15, 0, 0xf4f6f7, 1, 0.025);
    K.tube(
      'gloss',
      [
        [-0.27, 0.1, 0],
        [-0.26, 0.28, 0],
        [0.26, 0.28, 0],
        [0.27, 0.1, 0],
      ],
      0.013,
      0xf4f6f7,
      18,
      8
    );
    return [0.24, 0.25];
  },
  pot: K => {
    K.add(
      'conc',
      new THREE.LatheGeometry(
        [
          [0, -0.14],
          [0.11, -0.14],
          [0.16, 0.1],
          [0.18, 0.1],
          [0.18, 0.14],
          [0.15, 0.14],
          [0.14, 0.1],
          [0, 0.1],
        ].map(p => new THREE.Vector2(...p)),
        26
      ),
      0xc4673a
    );
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7;
      K.add(
        'leaf',
        new THREE.ConeGeometry(0.028, 0.34, 5),
        i % 2 ? 0x3f8f35 : 0x2f7a2c,
        Math.cos(a) * 0.06,
        0.25,
        Math.sin(a) * 0.06,
        Math.sin(a) * 0.45,
        0,
        -Math.cos(a) * 0.45
      );
    }
    return [0.2, 0.7];
  },
  sign: K => {
    K.cyl('metal', 0.02, 0.02, 0.9, 0, -0.1, 0, 0xb9c0c5, 12);
    K.cyl('gloss', 0.21, 0.21, 0.015, 0, 0.28, 0, 0xc4161c, 8, Math.PI / 2);
    K.box('paint', 0.28, 0.05, 0.02, 0, 0.28, 0, 0xffffff);
    return [0.22, 0.75];
  },
  canoe: K => {
    const p = [],
      ix = [],
      n = 24,
      m = 10;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= m; j++) {
        const t = (i / n) * 2 - 1,
          w = 0.36 * Math.pow(1 - t * t, 0.6),
          a = (j / m - 0.5) * Math.PI;
        p.push(t * 1.45, 0.16 - Math.cos(a) * (0.34 - 0.1 * t * t) + Math.pow(Math.abs(t), 4) * 0.16, Math.sin(a) * w);
      }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const a = i * (m + 1) + j;
        ix.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex([...ix, ...ix.slice().reverse()]);
    g.computeVertexNormals();
    const h = g.clone();
    h.computeVertexNormals();
    const u = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 3) {
      const t = p[i] / 1.45,
        L = Math.hypot(p[i + 1] - 0.3, p[i + 2]) || 1;
      u[i] = t * 0.4;
      u[i + 1] = (p[i + 1] - 0.3) / L;
      u[i + 2] = p[i + 2] / L;
    }
    g.setAttribute('normal', new THREE.BufferAttribute(u, 3));
    K.add('gloss', g, 0x1f8f5f);
    for (const x of [-0.5, 0.5]) K.box('wood', 0.18, 0.025, 0.6, x, 0.1, 0, 0xd2a36e, 1, 0.008);
    return [0.42, 0.3];
  },
  tv: K => {
    K.box('rubber', 0.62, 0.46, 0.3, 0, 0, 0, 0x26292c, 1, 0.03);
    K.box('glass', 0.48, 0.34, 0.02, -0.03, 0.02, 0.15, 0x0b1114, 1, 0.008);
    for (const y of [0.1, 0.02]) K.cyl('metal', 0.018, 0.018, 0.02, 0.26, y, 0.155, 0xaab0b4, 12, Math.PI / 2);
    for (const s of [-1, 1])
      K.tube(
        'metal',
        [
          [0, 0.23, 0],
          [s * 0.2, 0.55, -0.03],
        ],
        0.005,
        0xc9ced2,
        3,
        6
      );
    return [0.3, 0.85];
  },
  drum: K => {
    K.cyl('metal', 0.26, 0.26, 0.5, 0, 0, 0, 0xc9ced2, 32);
    for (const y of [-0.2, 0, 0.2]) K.cyl('metal', 0.268, 0.268, 0.02, 0, y, 0, 0xaab0b4, 32);
    K.cyl('metal', 0.24, 0.24, 0.02, 0, 0.255, 0, 0x8f979c, 32);
    return [0.28, 0.5];
  },
};
export const NAMES = FM,
  FM_ = FM;
export class Floaters {
  constructor(scene, flow, spray, audio) {
    Object.assign(this, { scene, flow, spray, audio });
    this.list = [];
    this.w = {};
    this.held = null;
  }
  add(k, x, z, y) {
    const K = new Kit(),
      g = new THREE.Group(),
      [r, d] = FM[k](K);
    K.done(g);
    this.scene.add(g);
    const s = this.flow.sample(x, z, this.w);
    const o = {
      k,
      g,
      r,
      d,
      p: V(x, y ?? Math.max(s.y, this.flow.solidAt(x, z)) + r, z),
      v: V(),
      yaw: R() * 6,
      sp: (R() - 0.5) * 0.3,
      tx: 0,
      tz: 0,
      roll: 0,
    };
    g.userData.f = o;
    this.list.push(o);
    return o;
  }
  clear() {
    for (const o of this.list) this.scene.remove(o.g);
    this.list = [];
    this.held = null;
  }
  drop(o) {
    this.scene.remove(o.g);
    this.list = this.list.filter(q => q !== o);
    if (this.held === o) this.held = null;
  }
  update(dt, pl) {
    const { flow, w } = this;
    for (const o of this.list) {
      const { p, v } = o;
      flow.sample(p.x, p.z, w);
      const g = Math.max(flow.solidAt(p.x, p.z), pl.sol.floor(p.x, p.z, p.y - o.r * 0.2));
      if (o === this.held) {
        const t = this.target;
        v.set((t.x - p.x) * 14, (t.y - p.y) * 14, (t.z - p.z) * 14);
        p.addScaledVector(v, dt);
        if (p.y < g + o.r * 0.6) p.y = g + o.r * 0.6;
      } else {
        const sub = w.y > -50 ? clamp((w.y - (p.y - o.r)) / (2 * o.r), 0, 1) : 0;
        if (sub > 0 && !o.in && v.y < -1.2) {
          this.spray.splash(p.x, p.z, o.r, -v.y);
          this.audio.splash(Math.min(0.8, -v.y / 8), p, o.r);
        }
        o.in = sub > 0.03;
        const c = ((sub * 3.2) / o.d) * 0.5 + 0.1;
        v.x += (w.u - v.x) * Math.min(1, c * dt) * (sub > 0 ? 1 : 0.2);
        v.z += (w.w - v.z) * Math.min(1, c * dt) * (sub > 0 ? 1 : 0.2);
        v.y += 9.81 * (Math.min(sub / o.d, 3.2) - 1) * dt;
        if (sub > 0) v.y *= Math.exp(-dt * 5);
        p.y += v.y * dt;
        const nx = p.x + v.x * dt,
          nz = p.z + v.z * dt,
          low = p.y - o.r * 0.5;
        const sl = pl.sol,
          y0 = p.y - o.r * 0.5,
          y1 = p.y + o.r * 0.5;
        if (flow.solidAt(nx + Math.sign(v.x) * o.r, p.z) < low + 0.12 && (!sl.hit(nx, p.z, o.r * 0.8, y0, y1) || sl.hit(p.x, p.z, o.r * 0.7, y0, y1)))
          p.x = nx;
        else v.x *= -0.4;
        if (flow.solidAt(p.x, nz + Math.sign(v.z) * o.r) < low + 0.12 && (!sl.hit(p.x, nz, o.r * 0.8, y0, y1) || sl.hit(p.x, p.z, o.r * 0.7, y0, y1)))
          p.z = nz;
        else v.z *= -0.4;
        const b = g + o.r * 0.75;
        if (p.y < b) {
          p.y = b;
          if (v.y < -1.5) {
            v.y *= -0.35;
            this.audio.knock?.('crate', Math.min(1, -v.y / 3), 0.2, p);
          } else v.y = 0;
          const f = Math.exp(-dt * (o.k.includes('ball') || o.k === 'melon' ? 0.8 : 5));
          v.x *= f;
          v.z *= f;
        }
        const dx = p.x - pl.p.x,
          dz = p.z - pl.p.z,
          dd = Math.hypot(dx, dz),
          m = o.r + 0.28;
        if (dd < m && Math.abs(p.y - (pl.p.y - 0.9)) < 1.1) {
          const q = (m - dd) / (dd + 0.01);
          p.x += dx * q * 0.5;
          p.z += dz * q * 0.5;
          v.x += dx * q * 4;
          v.z += dz * q * 4;
        }
      }
      if (o.in) {
        flow.sample(p.x, p.z, w);
        const rx = v.x - w.u,
          rz = v.z - w.w,
          q = Math.hypot(rx, rz),
          k = Math.min(1, o.r * 3) * dt * 60;
        if (q > 0.3 && w.h > 0.05) {
          flow.splat(p.x + (rx / q) * o.r, p.z + (rz / q) * o.r, o.r * 1.3, 0.004 * q * k, rx * 0.04 * k, rz * 0.04 * k, q > 1.6 ? 0.02 * k : 0);
          flow.splat(p.x - (rx / q) * o.r, p.z - (rz / q) * o.r, o.r * 1.3, -0.004 * q * k);
        }
        if (v.y < -0.4) flow.ring(p.x, p.z, o.r * 1.5, Math.min(2.5, -v.y) * o.r * 1.6 * dt * 20, 0);
        const e = o.r + 0.2,
          u1 = flow.sample(p.x, p.z + e, w).u,
          u2 = flow.sample(p.x, p.z - e, w).u,
          w1 = flow.sample(p.x + e, p.z, w).w,
          w2 = flow.sample(p.x - e, p.z, w).w;
        o.sp += ((u1 - u2 - (w1 - w2)) / (4 * e) - o.sp) * Math.min(1, dt * 2.5);
      }
      const S = o.k === 'canoe' || o.k === 'plank' ? 0.6 : 0.25,
        a = flow.sample(p.x + S, p.z, w).y,
        b = flow.sample(p.x - S, p.z, w).y,
        c = flow.sample(p.x, p.z + S, w).y,
        d = flow.sample(p.x, p.z - S, w).y;
      const sx = o.in && a > -50 && b > -50 ? clamp((a - b) / (2 * S), -0.5, 0.5) : 0,
        sz = o.in && c > -50 && d > -50 ? clamp((c - d) / (2 * S), -0.5, 0.5) : 0;
      const q = Math.min(1, dt * 7);
      o.tx += (sx - o.tx) * q;
      o.tz += (sz - o.tz) * q;
      o.yaw += (o.sp + v.x * 0.1) * dt;
      if (o.k.includes('ball') || o.k === 'melon') o.roll += (Math.hypot(v.x, v.z) / o.r) * dt;
      o.g.position.copy(p);
      o.g.rotation.set(o.tz + o.roll, o.yaw, -o.tx, 'XZY');
    }
    for (let i = 0; i < this.list.length; i++)
      for (let j = i + 1; j < this.list.length; j++) {
        const a = this.list[i],
          b = this.list[j],
          dx = a.p.x - b.p.x,
          dz = a.p.z - b.p.z,
          m = (a.r + b.r) * 0.95,
          d2 = dx * dx + dz * dz;
        if (d2 < m * m && d2 > 1e-5 && Math.abs(a.p.y - b.p.y) < m) {
          const d = Math.sqrt(d2),
            q = ((m - d) * 0.5) / d;
          a.p.x += dx * q;
          a.p.z += dz * q;
          b.p.x -= dx * q;
          b.p.z -= dz * q;
        }
      }
  }
}

// ---------- pumps ----------
export class Pumps {
  constructor(scene, flow, spray) {
    Object.assign(this, { scene, flow, spray });
    this.list = [];
    this.w = {};
    this.hm = null;
  }
  hoseMat() {
    return (this.hm ||= (() => {
      const m = mats().gloss;
      return m;
    })());
  }
  hose(a, b, col = 0x1c62b5, hr = 0.055) {
    // a hose laid over the ground
    const n = Math.max(4, Math.round(a.distanceTo(b) / 0.45)),
      pts = [a.clone()],
      dx = b.x - a.x,
      dz = b.z - a.z,
      l = Math.hypot(dx, dz) || 1;
    for (let i = 1; i < n; i++) {
      const t = i / n,
        s = Math.sin(t * Math.PI * 2.2) * Math.min(0.5, l * 0.06) * Math.sin(t * Math.PI),
        x = a.x + dx * t - (dz / l) * s,
        z = a.z + dz * t + (dx / l) * s;
      let y = -99;
      for (const [p, q] of [
        [0, 0],
        [0.12, 0],
        [-0.12, 0],
        [0, 0.12],
        [0, -0.12],
      ])
        y = Math.max(y, this.flow.solidAt(x + p, z + q));
      pts.push(V(x, y + 0.06, z));
    }
    pts.push(b.clone());
    const K = new Kit(),
      g = new THREE.Group();
    K.add('gloss', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.3), n * 5, hr, 10), col);
    K.at(b.x, b.y, b.z, Math.atan2(dx, dz), () => {
      K.cyl('metal', 0.06, 0.075, 0.24, 0, 0.03, 0.08, 0xb5babf, 20, 1.15);
      for (const s of [-1, 1])
        K.tube(
          'metal',
          [
            [s * 0.06, 0, 0],
            [s * 0.22, -0.3, 0.14],
          ],
          0.012,
          0x333638,
          4,
          6
        );
      K.tube(
        'metal',
        [
          [0, 0, 0],
          [0, -0.3, -0.24],
        ],
        0.012,
        0x333638,
        4,
        6
      );
    });
    K.done(g);
    return g;
  }
  place(p, yaw, ty = 'M') {
    const m = pumpModel(ty),
      sc = { S: 0.72, M: 1, L: 1.55, Y: 1 }[ty];
    m.position.copy(p);
    m.rotation.y = yaw;
    this.scene.add(m);
    const o = {
      m,
      p: p.clone(),
      yaw,
      ty,
      mul: { S: 0.5, M: 1, L: 3.2, Y: 1.5 }[ty],
      inlet: V(ty === 'Y' ? 0 : -0.55 * sc, 0, 0)
        .applyAxisAngle(V(0, 1, 0), yaw)
        .add(p),
      port: V(-0.17 * sc, 0.46 * sc, 0)
        .applyAxisAngle(V(0, 1, 0), yaw)
        .add(p),
      out: null,
      acc: 0,
      q: 0,
    };
    this.list.push(o);
    return o;
  }
  outlet(o, p) {
    const y = Math.max(p.y, -9) + 0.34;
    o.out = V(p.x, y, p.z);
    o.dir = V(p.x - o.p.x, 0, p.z - o.p.z).normalize();
    if (o.h) this.scene.remove(o.h);
    o.h = this.hose(o.port, o.out, { S: 0x2f9e44, M: 0x1c62b5, L: 0xc4161c, Y: 0x7a4fe0 }[o.ty], { S: 0.038, M: 0.055, L: 0.095, Y: 0.05 }[o.ty]);
    this.scene.add(o.h);
  }
  remove(o) {
    this.scene.remove(o.m);
    if (o.h) this.scene.remove(o.h);
    this.list = this.list.filter(q => q !== o);
  }
  clear() {
    for (const o of [...this.list]) this.remove(o);
  }
  // a siphon has no engine: it runs only when its outlet lies lower than the water at the inlet
  head(o) {
    if (!o.out) return 0;
    const a = this.flow.sample(o.inlet.x, o.inlet.z, this.w).y,
      b = this.flow.sample(o.out.x, o.out.z, this.w).y,
      y = Math.max(b, this.flow.solidAt(o.out.x, o.out.z));
    return a < -50 ? 0 : clamp(Math.sqrt(Math.max(0, a - y - 0.02)) * 0.42, 0, 0.8);
  }
  update(dt, Q, sewers) {
    let on = 0;
    for (const o of this.list) {
      this.flow.sample(o.inlet.x, o.inlet.z, this.w);
      const h = (o.h0 = this.w.h),
        rr0 = { S: 0.6, M: 0.8, L: 1.25, Y: 0.8 }[o.ty],
        full = o.ty === 'Y' ? this.head(o) : Q * o.mul,
        want = o.out && h > 0.012 ? Math.min(full * smooth(0.008, 0.24, h), ((h * rr0 * rr0 * 1.05) / 3) * 6) : 0;
      o.q = (o.q || 0) + (want - (o.q || 0)) * Math.min(1, dt * (want < o.q ? 5 : 2));
      if ((h <= 0.012 && o.q < 0.03) || !o.out) o.q = 0;
      const run = o.q > 0.004,
        pw = Math.min(1, o.q / Math.max(full, 0.02));
      if (run) {
        on++;
        this.flow.volume(o.inlet.x, o.inlet.z, rr0, -Math.min(o.q * dt, h * rr0 * rr0 * 0.12));
        o.total = (o.total || 0) + o.q * dt;
      }
      o.m.position.y = o.p.y + (o.out && o.ty !== 'Y' ? Math.sin(this.flow.time * 90) * 0.0022 * (run ? 1 : 0.4) : 0);
      if (run) {
        const rate = 230 * (0.18 + 0.82 * pw);
        o.acc += dt * rate;
        const n = o.acc | 0;
        o.acc -= n;
        let d = o.dir,
          into = false,
          sp = (0.7 + 3.6 * pw) * { S: 0.85, M: 1, L: 1.35, Y: 0.8 }[o.ty],
          up = 0.15 + 1.1 * pw;
        for (const s of sewers) {
          const D = Math.hypot(s.x - o.out.x, s.z - o.out.z);
          if (D < 2.6) {
            d = V(s.x - o.out.x, 0, s.z - o.out.z).normalize();
            sp = Math.max(0.4, (D - 0.2) / 0.47);
            up = 1.25;
            into = true;
          }
        }
        for (let i = 0; i < n; i++) {
          const f = R() * dt,
            j = 0.22,
            vx = d.x * sp + (R() - 0.5) * j,
            vy = up + (R() - 0.5) * j,
            vz = d.z * sp + (R() - 0.5) * j,
            a = R() * 6.28,
            rr = Math.sqrt(R()) * 0.05;
          this.spray.add(
            0,
            o.out.x + d.x * 0.2 + Math.cos(a) * rr * d.z + vx * f,
            o.out.y + 0.08 + Math.sin(a) * rr + vy * f,
            o.out.z + d.z * 0.2 - Math.cos(a) * rr * d.x + vz * f,
            0.013 + R() * 0.012,
            vx * (into ? 0.97 + R() * 0.06 : 1),
            vy,
            vz,
            into ? 0.6 : 4,
            into ? 0 : o.q / rate
          );
        }
      }
    }
    return on;
  }
}

// ---------- sandbags ----------
export class Bags {
  constructor(scene, flow, o = {}) {
    this.flow = flow;
    this.list = [];
    this.o = { hw: 0.39, hd: 0.235, h: 0.2, off: 0.1, R: 0.5, jit: 0.12, ...o };
    this.peers = [this];
    this.m = new THREE.InstancedMesh(o.geo || sandbag(), mats()[o.mat || 'bag'], o.n || 1200);
    this.m.count = 0;
    this.m.castShadow = this.m.receiveShadow = true;
    this.m.frustumCulled = false;
    const g = this.m.geometry,
      n = g.attributes.position.count;
    if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    scene.add(this.m);
  }
  reset() {
    this.list = [];
    this.m.count = 0;
    this.base = Float32Array.from(this.flow.obst);
  }
  cells(b, f) {
    const c = Math.cos(b.ry),
      s = Math.sin(b.ry),
      a = v => clamp(Math.round((v / L + 0.5) * N), 0, N - 1),
      Q = this.o.R;
    for (let j = a(b.z - Q); j <= a(b.z + Q); j++)
      for (let i = a(b.x - Q); i <= a(b.x + Q); i++) {
        const X = (i + 0.5) * DX - L / 2 - b.x,
          Z = (j + 0.5) * DX - L / 2 - b.z,
          u = X * c - Z * s,
          v = X * s + Z * c;
        if (Math.abs(u) < this.o.hw && Math.abs(v) < this.o.hd) f(j * N + i);
      }
    return [a(b.x - Q), a(b.z - Q), a(b.x + Q), a(b.z + Q)];
  }
  heightAt(x, z, ry) {
    let s = 0,
      n = 0;
    this.cells({ x, z, ry }, k => {
      s += this.flow.solid[k];
      n++;
    });
    return n ? s / n : 0;
  }
  put(x, z, ry) {
    const y = this.heightAt(x, z, ry),
      b = { x, z, ry: ry + (R() - 0.5) * this.o.jit, y, top: y + this.o.h };
    this.list.push(b);
    this.flow.touch(
      ...this.cells(b, k => {
        this.flow.obst[k] = Math.max(this.flow.obst[k], b.top);
      })
    );
    this.draw();
  }
  near(p, r) {
    let q = null,
      d = r;
    for (const b of this.list) {
      const e = Math.hypot(b.x - p.x, b.z - p.z) - b.y * 0.3;
      if (Math.hypot(b.x - p.x, b.z - p.z) < r && e < d) {
        d = e;
        q = b;
      }
    }
    return q;
  }
  take(b) {
    this.list = this.list.filter(q => q !== b);
    const box = this.cells(b, k => {
      this.flow.obst[k] = this.base[k];
    });
    for (const q of this.peers)
      for (const o of q.list)
        if (Math.hypot(o.x - b.x, o.z - b.z) < 2.6)
          q.cells(o, k => {
            this.flow.obst[k] = Math.max(this.flow.obst[k], o.top);
          });
    this.flow.touch(...box);
    this.draw();
  }
  draw() {
    const o = new THREE.Object3D();
    this.list.forEach((b, i) => {
      o.position.set(b.x, b.y + this.o.off, b.z);
      o.rotation.set(0, b.ry, 0);
      o.updateMatrix();
      this.m.setMatrixAt(i, o.matrix);
    });
    this.m.count = this.list.length;
    this.m.instanceMatrix.needsUpdate = true;
  }
}

// ---------- leaves: float with the current and clog open drains ----------
export class Leaves {
  constructor(scene, flow) {
    this.flow = flow;
    this.MAX = 320;
    this.list = [];
    const p = [],
      ix = [];
    for (const [x, z] of [
      [0, 0.115],
      [0.032, 0.07],
      [0.052, 0.02],
      [0.046, -0.035],
      [0.02, -0.08],
      [0.004, -0.13],
      [-0.018, -0.08],
      [-0.044, -0.035],
      [-0.05, 0.02],
      [-0.03, 0.07],
    ])
      p.push(x, 0.014 * Math.abs(x) * 20, z);
    p.push(0, 0.012, 0);
    for (let i = 0; i < 10; i++) ix.push(10, i, (i + 1) % 10, 10, (i + 1) % 10, i);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(33).fill(1), 3));
    this.m = new THREE.InstancedMesh(g, mats().leaf, this.MAX);
    this.m.count = 0;
    this.m.frustumCulled = false;
    this.m.receiveShadow = true;
    this.m.setColorAt(0, new THREE.Color());
    scene.add(this.m);
    this.o = new THREE.Object3D();
    this.c = new THREE.Color();
    this.w = {};
  }
  clear() {
    this.list = [];
    this.m.count = 0;
  }
  add(x, y, z) {
    if (this.list.length < this.MAX)
      this.list.push({
        x,
        y,
        z,
        u: 0,
        v: 0,
        a: R() * 6,
        s: 0.8 + R() * 0.7,
        c: [0xc9861f, 0xa85a18, 0xd9a92e, 0x8a4a14, 0x9c9a2a][(R() * 5) | 0],
        f: 1,
        n: R() * 9,
      });
  }
  // rake: pulls leaves near the point towards the player, returns how many were collected
  rake(p, pl, dt) {
    let n = 0;
    for (const l of this.list) {
      const d = Math.hypot(l.x - p.x, l.z - p.z),
        e = Math.hypot(l.x - pl.x, l.z - pl.z);
      if (d < 1.0 || (l.rk > 0 && e < 3.4)) {
        const k = Math.min(1, dt * 6);
        l.rk = 0.25;
        l.u += (((pl.x - l.x) / (e + 0.01)) * 2.4 - l.u) * k;
        l.v += (((pl.z - l.z) / (e + 0.01)) * 2.4 - l.v) * k;
        if (e < 1.15) {
          l.dead = true;
          n++;
        }
      }
    }
    return n;
  }
  update(dt, drains, clog) {
    const { flow, w } = this;
    for (const l of this.list) {
      flow.sample(l.x, l.z, w);
      const g = flow.solidAt(l.x, l.z),
        on = w.y > -50 && w.h > 0.012,
        t = on ? w.y + 0.012 : g + 0.012;
      l.rk = (l.rk || 0) - dt;
      if (l.y > t + 0.02) {
        l.y -= dt * 0.9;
        l.x += Math.sin(flow.time * 2 + l.n) * dt * 0.5;
        l.z += Math.cos(flow.time * 1.7 + l.n) * dt * 0.4;
        l.a += dt * 2;
      } else l.y += (t - l.y) * Math.min(1, dt * 12);
      const k = Math.min(1, dt * 3);
      if (l.rk <= 0) {
        l.u += ((on ? w.u : 0) - l.u) * k;
        l.v += ((on ? w.w : 0) - l.v) * k;
        if (on)
          for (const d of drains) {
            if (!d.open) continue;
            const D = Math.hypot(d.x - l.x, d.z - l.z);
            if (D < 3.2) {
              l.u += ((d.x - l.x) / (D + 0.1)) * dt * 1.6;
              l.v += ((d.z - l.z) / (D + 0.1)) * dt * 1.6;
              if (D < d.r + 0.12) {
                l.dead = true;
                d.lf = (d.lf || 0) + 1;
                if (d.lf >= 16) {
                  d.lf = 0;
                  clog(d);
                }
              }
            }
          }
      }
      const nx = l.x + l.u * dt,
        nz = l.z + l.v * dt;
      if (flow.solidAt(nx, l.z) < l.y + 0.1) l.x = clamp(nx, -25.3, 25.3);
      else l.u *= -0.3;
      if (flow.solidAt(l.x, nz) < l.y + 0.1) l.z = clamp(nz, -25.3, 25.3);
      else l.v *= -0.3;
      l.a += (l.u - l.v) * dt * 0.6;
    }
    if (this.list.some(l => l.dead)) this.list = this.list.filter(l => !l.dead);
    const o = this.o;
    this.list.forEach((l, i) => {
      o.position.set(l.x, l.y, l.z);
      o.rotation.set(Math.sin(l.n) * 0.12, l.a, Math.cos(l.n) * 0.12);
      o.scale.setScalar(l.s);
      o.updateMatrix();
      this.m.setMatrixAt(i, o.matrix);
      this.m.setColorAt(i, this.c.set(l.c));
    });
    this.m.count = this.list.length;
    this.m.instanceMatrix.needsUpdate = this.m.instanceColor.needsUpdate = true;
  }
}

// ---------- explosives ----------
export class Bombs {
  constructor(scene, flow, boom) {
    Object.assign(this, { scene, flow, boom });
    this.list = [];
    this.w = {};
  }
  throw(p, v) {
    const m = tntModel();
    this.scene.add(m);
    this.list.push({ m, p: p.clone(), v: v.clone(), t: 2.6, a: 0 });
  }
  clear() {
    for (const b of this.list) this.scene.remove(b.m);
    this.list = [];
  }
  update(dt) {
    for (const b of this.list) {
      this.flow.sample(b.p.x, b.p.z, this.w);
      const wet = this.w.y > -50 && b.p.y < this.w.y;
      b.v.y -= 9.81 * (wet ? 0.35 : 1) * dt;
      if (wet) b.v.multiplyScalar(Math.exp(-dt * 2.4));
      const x = b.p.x + b.v.x * dt,
        z = b.p.z + b.v.z * dt;
      if (this.flow.solidAt(x, z) > b.p.y + 0.25) {
        b.v.x *= -0.3;
        b.v.z *= -0.3;
      } else {
        b.p.x = clamp(x, -25, 25);
        b.p.z = clamp(z, -25, 25);
      }
      b.p.y += b.v.y * dt;
      const g = this.flow.solidAt(b.p.x, b.p.z) + 0.09;
      if (b.p.y < g) {
        b.p.y = g;
        b.v.y *= -0.3;
        b.v.x *= 0.7;
        b.v.z *= 0.7;
      }
      b.a += Math.hypot(b.v.x, b.v.z) * dt * 4;
      b.m.position.copy(b.p);
      b.m.rotation.set(Math.PI / 2, 0, b.a);
      b.m.scale.setScalar(1 + 0.08 * Math.max(0, Math.sin((2.6 - b.t) ** 2 * 9)));
      if ((b.t -= dt) <= 0) {
        b.dead = true;
        this.scene.remove(b.m);
        this.boom(b.p);
      }
    }
    if (this.list.some(b => b.dead)) this.list = this.list.filter(b => !b.dead);
  }
}

// ---------- blades of grass around the player ----------
export function grassField(terrain, wet, val) {
  const g = new THREE.InstancedBufferGeometry(),
    S = 4,
    p = [],
    ix = [],
    c = [];
  for (let i = 0; i <= S; i++) {
    const t = i / S,
      w = 0.0075 * (1 - t * t) + 0.001;
    p.push(-w, t, t * t * 0.35, w, t, t * t * 0.35);
    const k = 0.35 + 0.85 * t;
    for (let j = 0; j < 2; j++) c.push(0.2 * k, 0.31 * k, 0.075 * k);
    if (i < S) {
      const a = i * 2;
      ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      p.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3
    )
  );
  g.setIndex(ix);
  const n = 52000;
  g.setAttribute('aO', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, R), 4));
  g.instanceCount = n;
  const U = { tG: terrain.U.tG, tMt: terrain.U.tMt, uC: val(new THREE.Vector3()) };
  const m = new THREE.Mesh(
    g,
    wet(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), {
      key: 'grass',
      nrm: 'normal=normalize(vNormal);',
      uniforms: U,
      vpars: `attribute vec4 aO; uniform sampler2D tG,tMt; uniform vec3 uC; uniform float uTime,uWind;`,
      vert: `{ const float T=20.; vec2 x=mod(aO.xy*T-uC.xz,T)-T*.5+uC.xz; float l=length(x-uC.xz); vec2 u=x/${L.toFixed(1)}+.5; float M=texelFetch(tMt,ivec2(clamp(u,0.,.999)*${N}.),0).r*255.; float clump=sin(x.x*1.7+sin(x.y*2.3))*sin(x.y*1.9)*.5+.5; float h=(.10+.17*aO.w*(.4+clump))*smoothstep(${'9.8,5.5'},l); if(abs(M-1.)>.5||u.x<0.||u.y<0.||u.x>1.||u.y>1.) h=0.; float a=aO.z*6.283,ca=cos(a),sa=sin(a); vec3 q=transformed*vec3(1.,h,h); q.z+=(sin(uTime*2.1+x.x*1.3+x.y*.7)*.5+.6)*uWind*.10*q.y/max(h,.01)*transformed.y*h*3.; transformed=vec3(q.x*ca+q.z*sa+x.x,q.y+textureLod(tG,u,0.).g-.005,q.z*ca-q.x*sa+x.y); if(h<=0.) transformed=vec3(0.,-50.,0.); }`,
    })
  );
  m.frustumCulled = false;
  m.receiveShadow = true;
  m.userData.U = U;
  m.userData.n = n;
  return m;
}
