// Cars, boats and street traffic. Everything pushes the water and the water pushes everything back.
import * as THREE from 'three';
import { L, clamp, lerp, smooth } from './core.js';
import { Kit } from './props.js';
import { CARS_SPEC, carBody, wheel, MODELS } from './models.js';
const R = Math.random,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  turn = d => d - Math.round(d / 6.28318) * 6.28318;

export const VT = {
  sedan: { kind: 'car', name: 'Car', top: 15, acc: 7.5, len: 2.2, w: 0.88, h: 1.45, flo: 0.62, col: 0xb01018 },
  suv: { kind: 'car', name: 'Off-road car', top: 13, acc: 8.5, len: 2.25, w: 0.9, h: 1.78, flo: 0.95, col: 0x2f5d3a },
  van: { kind: 'car', name: 'Van', top: 12, acc: 5.5, len: 2.45, w: 0.9, h: 2.1, flo: 0.8, col: 0xf1f1ec },
  amphi: { kind: 'car', body: 'suv', name: 'Amphibious car', top: 12, acc: 8, len: 2.25, w: 0.9, h: 1.78, flo: 0.72, swim: 1, col: 0xf0a500 },
  boat: {
    kind: 'boat',
    name: 'Motorboat',
    top: 13,
    acc: 8,
    len: 2.3,
    w: 0.95,
    h: 1.0,
    draft: 0.28,
    turn: 1.5,
    wake: 1,
    eye: [-0.35, 1.25, -0.4],
    col: 0x1f6fd0,
  },
  jet: {
    kind: 'boat',
    name: 'Jet ski',
    top: 15,
    acc: 11,
    len: 1.35,
    w: 0.5,
    h: 0.9,
    draft: 0.18,
    turn: 2.5,
    wake: 0.62,
    eye: [-0.4, 1.35, 0],
    col: 0xe6352b,
  },
  duck: {
    kind: 'boat',
    name: 'Giant duck',
    top: 6,
    acc: 4.5,
    len: 1.3,
    w: 0.95,
    h: 1.9,
    draft: 0.22,
    turn: 2.0,
    wake: 0.8,
    eye: [-0.4, 1.8, 0],
    col: 0xffc107,
  },
};
export const VCOL = [0x9c1016, 0x1b3f7a, 0xd9dcdf, 0x17191c, 0x2f5d3a, 0xc98a12, 0x6d7479, 0x7a1d4a, 0x2a8fa8, 0xf1f1ec];

// used for the pictures on the tablet
export const carBody_ = (K, id, col) => {
    const b = VT[id].body || id;
    carBody(K, b, col);
    for (const X of CARS_SPEC[b].wheels) for (const s of [-1, 1]) wheel(K, CARS_SPEC[b].R, X, CARS_SPEC[b].R, s * 0.77, s);
    if (VT[id].swim) for (const s of [-1, 1]) K.box('gloss', 3.2, 0.24, 0.22, 0, 0.42, s * 0.98, 0x24282b, 1, 0.1);
  },
  MODEL_ = (K, id, col) => MODELS[id](K, col);
export class Vehicles {
  constructor(o) {
    Object.assign(this, o);
    this.list = [];
    this.w = {};
    this.drive = null;
    this.fp = false;
    this.rpm = 0;
    this.orb = 0;
  }
  clear() {
    for (const v of this.list) this.scene.remove(v.g);
    this.list = [];
    this.drive = null;
    this.player.sol.dyn = [];
  }
  add(type, x, z, a = 0, o = {}) {
    const T = VT[type],
      K = new Kit(),
      g = new THREE.Group(),
      col = o.col ?? T.col,
      wh = [];
    if (T.kind === 'car') {
      const S = CARS_SPEC[T.body || type];
      carBody(K, T.body || type, col);
      if (T.swim) {
        K.nc = true;
        for (const s of [-1, 1]) K.box('gloss', 3.2, 0.24, 0.22, 0, 0.42, s * 0.98, 0x24282b, 1, 0.1);
        K.nc = false;
      }
      K.done(g);
      for (const X of S.wheels)
        for (const s of [-1, 1]) {
          const q = new Kit(),
            m = new THREE.Group(),
            p = new THREE.Group();
          wheel(q, S.R, 0, 0, 0, s);
          q.done(m);
          p.add(m);
          p.position.set(X, S.R, s * 0.77);
          g.add(p);
          wh.push({ p, m, front: X > 0, R: S.R });
        }
    } else {
      MODELS[type](K, col);
      K.done(g);
    }
    const y = o.y ?? this.ground(x, z, 99),
      v = {
        type,
        T,
        g,
        wh,
        p: V(x, y, z),
        v: V(),
        a,
        w: 0,
        st: 0,
        pit: 0,
        rol: 0,
        vy: 0,
        wet: 0,
        dead: false,
        path: o.path || null,
        i: 0,
        sp: o.sp || 5,
        thr: 0,
        box: null,
        t: R() * 9,
        fr: 0,
      };
    v.box = { own: v, x, z, c: 1, s: 0, hx: T.len, hz: T.w, y0: 0, y1: 0 };
    if (v.path) v.i = o.i || 1;
    this.scene.add(g);
    g.userData.v = v;
    this.list.push(v);
    this.player.sol.dyn.push(v.box);
    this.pose(v, 0);
    return v;
  }
  remove(v) {
    if (this.drive === v) this.leave();
    this.scene.remove(v.g);
    this.list = this.list.filter(q => q !== v);
    this.player.sol.dyn = this.player.sol.dyn.filter(b => b !== v.box);
  }
  ground(x, z, top) {
    const s = this.flow.solidAt(x, z),
      f = this.player.sol,
      b = top > 90 ? s : Math.max(s <= top ? s : -99, floorNoDyn(f, x, z, top));
    return b < -50 ? s : b;
  }
  near(o, d, max = 3.4) {
    let best = null,
      bt = max;
    for (const v of this.list) {
      if (v.path && !v.dead && v.v.length() > 1) continue;
      const c = v.box,
        y = v.p.y + v.T.h * 0.5;
      for (let t = 0.3; t < bt; t += 0.15) {
        const x = o.x + d.x * t,
          z = o.z + d.z * t,
          Y = o.y + d.y * t;
        if (Math.abs(Y - y) < v.T.h * 0.75 && this.player.sol.dist(c, x, z) < 0.12) {
          best = v;
          bt = t;
          break;
        }
      }
    }
    return best;
  }
  enter(v) {
    this.drive = v;
    v.path = null;
    this.player.ride = null;
    this.player.yaw = v.a - Math.PI / 2;
    this.player.pit = -0.16;
    this.orb = 0;
    v.dead = v.dead && v.wet > 0.1;
    this.audio.knock?.('crate', 0.6, 0.3);
  }
  leave() {
    const v = this.drive;
    if (!v) return;
    this.drive = null;
    const p = this.player,
      f = [Math.cos(v.a), -Math.sin(v.a)],
      s = [-f[1], f[0]];
    for (const [a, b] of [
      [0, -1],
      [0, 1],
      [-1.5, 0],
      [1.5, 0],
    ]) {
      const x = v.p.x + s[0] * b * (v.T.w + 0.55) + f[0] * a * (v.T.len + 0.5),
        z = v.p.z + s[1] * b * (v.T.w + 0.55) + f[1] * a * (v.T.len + 0.5),
        y = this.ground(x, z, v.p.y + 1.2);
      if (Math.abs(x) < 25 && Math.abs(z) < 25 && !p.sol.hit(x, z, 0.28, y + 0.5, y + 1.7)) {
        p.p.set(x, y + p.eye + 0.05, z);
        break;
      }
    }
    if (v.T.kind === 'boat') p.p.y = Math.max(p.p.y, v.p.y + 0.9);
    p.v.set(v.v.x * 0.4, 0, v.v.z * 0.4);
  }
  // one step for every vehicle
  update(dt, k, playing) {
    const n = Math.max(1, Math.ceil(dt / 0.02)),
      h = dt / n;
    this.rpm = 0;
    for (const v of this.list) {
      v.t += dt;
      let thr = 0,
        st = 0,
        br = 0;
      if (v === this.drive && playing) {
        thr = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
        st = (k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0);
        br = k.Space ? 1 : 0;
      } else if (v.path) [thr, st, br] = this.pilot(v, dt);
      else br = v.T.kind === 'car' ? 0.35 : 0;
      v.st += (st - v.st) * Math.min(1, dt * 5);
      for (let i = 0; i < n; i++) v.T.kind === 'car' ? this.car(v, h, thr, br) : this.boat(v, h, thr);
      v.thr = thr;
      this.pose(v, dt);
      this.fx(v, dt);
      if (v === this.drive) this.rpm = Math.min(1, Math.abs(thr) * 0.5 + (v.v.length() / v.T.top) * 0.6);
    }
    for (let i = 0; i < this.list.length; i++) for (let j = i + 1; j < this.list.length; j++) this.bump(this.list[i], this.list[j]);
    if (this.drive) this.camera(dt);
  }
  bump(a, b) {
    if (Math.abs(a.p.y - b.p.y) > 1.6) return;
    const fa = [Math.cos(a.a), -Math.sin(a.a)],
      fb = [Math.cos(b.a), -Math.sin(b.a)];
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1]) {
        const dx = a.p.x + fa[0] * i * a.T.len * 0.62 - b.p.x - fb[0] * j * b.T.len * 0.62,
          dz = a.p.z + fa[1] * i * a.T.len * 0.62 - b.p.z - fb[1] * j * b.T.len * 0.62,
          m = a.T.w + b.T.w,
          d = Math.hypot(dx, dz);
        if (d < m && d > 0.01) {
          const q = ((m - d) * 0.5) / d,
            rv = ((a.v.x - b.v.x) * dx) / d + ((a.v.z - b.v.z) * dz) / d;
          a.p.x += dx * q;
          a.p.z += dz * q;
          b.p.x -= dx * q;
          b.p.z -= dz * q;
          if (rv < 0) {
            const J = rv * 0.62;
            a.v.x -= (dx / d) * J;
            a.v.z -= (dz / d) * J;
            b.v.x += (dx / d) * J;
            b.v.z += (dz / d) * J;
            if (rv < -2) this.audio.knock?.('barrel', Math.min(1, -rv / 8), 0.4, a.p);
          }
          return;
        }
      }
  }
  wall(v, x, z) {
    const f = [Math.cos(v.a), -Math.sin(v.a)],
      r = v.T.w * 0.9,
      y = v.p.y;
    for (const i of [-1, 0, 1]) {
      const X = x + f[0] * i * (v.T.len - r),
        Z = z + f[1] * i * (v.T.len - r);
      if (!v.path && (Math.abs(X) > L / 2 - 0.4 || Math.abs(Z) > L / 2 - 0.4)) return true;
      if (Math.abs(X) > L / 2 || Math.abs(Z) > L / 2) continue;
      const lim = y + (v.T.kind === 'car' ? 0.42 : 0.22);
      for (const [a, b] of [
        [r, 0],
        [-r, 0],
        [0, r],
        [0, -r],
        [0, 0],
      ])
        if (this.flow.solidAt(X + a, Z + b) > lim) return true;
      if (this.player.sol.hit(X, Z, r, lim, y + v.T.h, v)) return true;
    }
    return false;
  }
  move(v, dt) {
    const x = v.p.x + v.v.x * dt,
      z = v.p.z + v.v.z * dt;
    if (!this.wall(v, x, z) || (this.wall(v, v.p.x, v.p.z) && v.stuck++ < 40)) {
      v.p.x = x;
      v.p.z = z;
      if (!this.wall(v, x, z)) v.stuck = 0;
    } else {
      const s = v.v.length();
      if (s > 1.6) {
        this.audio.knock?.('barrel', Math.min(1, s / 9), 0.5, v.p);
        this.hit?.(v, s);
      }
      if (!this.wall(v, x, v.p.z)) {
        v.p.x = x;
        v.v.z *= -0.25;
        v.v.x *= 0.8;
      } else if (!this.wall(v, v.p.x, z)) {
        v.p.z = z;
        v.v.x *= -0.25;
        v.v.z *= 0.8;
      } else {
        v.v.multiplyScalar(-0.28);
        v.w *= 0.3;
      }
    }
  }
  car(v, dt, thr, br) {
    const { T, p, w: _w } = v,
      W = this.w,
      f = V(Math.cos(v.a), 0, -Math.sin(v.a)),
      s = V(Math.sin(v.a), 0, Math.cos(v.a));
    let g = 0,
      gf = 0,
      gr = 0,
      gl = 0,
      gg = 0;
    const X = v.T.body ? 1.35 : 1.33;
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const x = p.x + f.x * a * X + s.x * b * 0.75,
          z = p.z + f.z * a * X + s.z * b * 0.75;
        let y = this.ground(x, z, p.y + 0.5);
        if (y < p.y - 3) y = Math.max(y, p.y - 3);
        g += y / 4;
        if (a > 0) gf += y / 2;
        else gr += y / 2;
        if (b > 0) gl += y / 2;
        else gg += y / 2;
      }
    this.flow.sample(p.x, p.z, W);
    const d = W.y > -50 ? W.y - p.y : 0,
      flo = W.y > -50 && W.y - T.flo > g;
    v.wet = Math.max(0, W.y > -50 ? W.y - g : 0);
    v.flo = flo;
    let ty = g,
      sx = 0,
      sz = 0;
    if (flo) {
      ty = W.y - T.flo;
      sx = -v.bx * 0.5 || 0;
    }
    const air = p.y > ty + 0.06;
    if (air) {
      v.vy -= 9.81 * dt * (d > 0.2 ? 0.4 : 1);
      p.y = Math.max(ty, p.y + v.vy * dt);
    } else {
      if (v.vy < -3) {
        this.audio.knock?.('barrel', 0.6, 0.5, v.p);
        if (d > 0.1) this.splash(v, -v.vy);
      }
      const dy = (ty - p.y) * Math.min(1, dt * (flo ? 5 : 13));
      p.y += dy;
      v.vy = flo ? 0 : clamp(dy / dt, 0, 5.5) * smooth(2, 6, Math.abs(v.vf || 0));
    }
    v.pit += ((flo ? this.slope(f, W) : Math.atan2(gf - gr, 2 * X)) - (flo ? 0 : clamp(thr * 0.025, -0.03, 0.03)) - v.pit) * Math.min(1, dt * 8);
    v.rol += ((flo ? this.slope(s, W) : Math.atan2(gl - gg, 1.5)) - v.rol) * Math.min(1, dt * 8);
    // a car without air intake dies in deep water and starts again when it stands dry for a moment
    if (!T.swim) {
      v.drown = clamp((v.drown || 0) + (v.wet > T.flo * 0.92 ? dt : v.wet < 0.25 ? -dt * 0.7 : 0), 0, 2.2);
      if (v.drown >= 2.2 && !v.dead) {
        v.dead = true;
        if (v === this.drive) this.say?.('The engine is flooded. Drain the water around the car!');
      }
      if (v.dead && v.drown <= 0.6) v.dead = false;
    }
    const grip = air ? 0.05 : flo ? 0 : 1 - 0.45 * smooth(0.2, 0.7, v.wet),
      e = v.dead ? 0 : thr;
    let vf = v.v.dot(f),
      vs = v.v.dot(s);
    const top = e < 0 ? T.top * 0.4 : T.top;
    vf +=
      e *
      T.acc *
      (T.swim && flo ? 0.42 : grip) *
      Math.max(0, 1 - (Math.abs(vf) / (T.swim && flo ? 4.5 : top)) * (Math.sign(e) === Math.sign(vf) ? 1 : -0.6)) *
      dt;
    const cd = v.wet > 0.03 ? Math.min(1, v.wet) : 0,
      uf = W.u * f.x + W.w * f.z || 0,
      us = W.u * s.x + W.w * s.z || 0;
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), (br * 11 * grip + 0.35 * grip) * dt);
    if (cd) {
      const q = Math.min(1, cd * (1.1 + Math.abs(vf - uf) * 0.55) * dt);
      vf += (uf - vf) * q * (flo ? 1 : 0.8);
      vs += (us - vs) * Math.min(1, cd * (flo ? 2.2 : 0.5) * dt);
    }
    vs *= Math.exp(-dt * 9 * grip);
    v.w +=
      ((flo && !T.swim ? 0 : ((((v.st * clamp(vf, -9, 9)) / 3.1) * 0.62) / (1 + Math.abs(vf) * 0.045)) * (flo ? 0.8 : Math.max(grip, 0.1))) - v.w) *
      Math.min(1, dt * (flo ? 1.5 : 9));
    v.a += v.w * dt;
    v.v.set(f.x * vf + s.x * vs, 0, f.z * vf + s.z * vs);
    v.vf = vf;
    this.move(v, dt);
  }
  slope(d, W) {
    return 0;
  }
  boat(v, dt, thr) {
    const { T, p } = v,
      W = this.w,
      f = V(Math.cos(v.a), 0, -Math.sin(v.a)),
      s = V(Math.sin(v.a), 0, Math.cos(v.a)),
      q = [];
    let n = 0,
      y = 0,
      u = 0,
      w = 0,
      hm = 0,
      g = -99;
    for (const [a, b] of [
      [0, 0],
      [0.85, 0],
      [-0.85, 0],
      [0, 0.8],
      [0, -0.8],
    ]) {
      const x = p.x + f.x * a * T.len + s.x * b * T.w,
        z = p.z + f.z * a * T.len + s.z * b * T.w;
      this.flow.sample(x, z, W);
      const gy = this.ground(x, z, p.y + 0.5);
      g = Math.max(g, gy);
      const Y = W.y > -50 ? W.y : gy;
      q.push(Y);
      if (W.y > -50) {
        n++;
        y += Y;
        u += W.u;
        w += W.w;
        hm += W.h;
      }
    }
    const fl = n >= 3 && hm / n > T.draft * 0.45;
    v.flo = fl;
    let vf = v.v.dot(f),
      vs = v.v.dot(s);
    v.wet = fl ? hm / n : 0;
    if (fl) {
      y /= n;
      u /= n;
      w /= n;
      const pl = smooth(3, 9, vf);
      v.vy += ((y + 0.02 + pl * 0.1 - p.y) * 34 - v.vy * 6.5) * dt;
      p.y += v.vy * dt;
      const uf = u * f.x + w * f.z,
        us = u * s.x + w * s.z,
        ah = this.flow.sample(p.x - f.x * T.len, p.z - f.z * T.len, W).h;
      if (ah > 0.1) vf += thr * T.acc * (thr < 0 ? 0.5 : 1) * Math.max(0, 1 - Math.abs(vf - uf) / T.top) * dt;
      vf += (uf - vf) * Math.min(1, (0.22 + Math.abs(vf - uf) * 0.022) * dt);
      vs += (us - vs) * Math.min(1, 2.6 * dt);
      v.pit +=
        (Math.atan2(q[1] - q[2], T.len * 1.7) +
          clamp(thr, 0, 1) * 0.09 * smooth(0.5, 5, vf) * (1 - pl * 0.45) +
          Math.sin(v.t * 2.3) * 0.012 -
          v.pit) *
        Math.min(1, dt * 5);
      v.rol += (Math.atan2(q[3] - q[4], T.w * 1.6) - v.st * clamp(vf, 0, 9) * 0.03 + Math.sin(v.t * 1.7) * 0.014 - v.rol) * Math.min(1, dt * 5);
      v.w += (v.st * T.turn * clamp(vf / 4, -1, 1) + v.st * thr * 0.5 - v.w) * Math.min(1, dt * 3.2);
    } else {
      v.vy -= 9.81 * dt;
      p.y += v.vy * dt;
      vf *= Math.exp(-dt * 2.6);
      vs *= Math.exp(-dt * 5);
      v.w *= Math.exp(-dt * 5);
      v.rol += (0.1 - v.rol) * Math.min(1, dt * 2);
      v.pit *= Math.exp(-dt * 4);
    }
    if (p.y < g + T.draft * 0.9) {
      if (v.vy < -2.5) this.audio.knock?.('crate', 0.7, 0.4, v.p);
      const up = (g + T.draft * 0.9 - p.y) / dt;
      p.y = g + T.draft * 0.9;
      v.vy = Math.max(clamp(up, 0, 5) * smooth(2, 6, Math.abs(vf)), Math.min(v.vy, 0) * -0.1);
      vf *= Math.exp(-dt * (fl ? 1.2 : 0));
    }
    v.a += v.w * dt;
    v.v.set(f.x * vf + s.x * vs, 0, f.z * vf + s.z * vs);
    v.vf = vf;
    this.move(v, dt);
  }
  pose(v, dt) {
    const b = v.box;
    b.x = v.p.x;
    b.z = v.p.z;
    b.c = Math.cos(v.a);
    b.s = Math.sin(v.a);
    const car = v.T.kind === 'car';
    b.y0 = v.p.y + (car ? 0.2 : -0.2);
    b.y1 = v.p.y + (car ? CARS_SPEC[v.T.body || v.type].belt + 0.06 : v.type === 'duck' ? 0.95 : 0.34);
    v.g.position.copy(v.p);
    v.g.rotation.set(-v.rol, v.a, v.pit, 'YZX');
    for (const w of v.wh) {
      if (w.front) w.p.rotation.y = v.st * 0.5;
      w.m.rotation.z -= ((v.vf || 0) * dt) / w.R;
    }
  }
  splash(v, e) {
    this.spray.splash(v.p.x, v.p.z, 0.9, Math.min(5, e));
    this.audio.splash(Math.min(1, e / 6), v.p, 0.6);
  }
  // bow wave, wake, foam and spray
  fx(v, dt) {
    const sp = v.vf || 0,
      s0 = Math.abs(sp),
      T = v.T,
      d = v.wet,
      F = this.flow,
      W = this.w;
    if (d < 0.03) {
      v.in = false;
      return;
    }
    if (!v.in) {
      v.in = true;
      if (s0 > 2.5) this.splash(v, s0 * 0.6);
    }
    F.sample(v.p.x, v.p.z, W);
    const rv = Math.hypot(v.v.x - W.u, v.v.z - W.w);
    if (rv < 0.25) return;
    const q = Math.min(2, dt * 60),
      dr = Math.sign(sp) || 1,
      fx = Math.cos(v.a) * dr,
      fz = -Math.sin(v.a) * dr,
      sx = Math.sin(v.a),
      sz = Math.cos(v.a),
      k = (T.wake ?? 0.9) * Math.min(1, d * 3),
      e = Math.min(rv, 12),
      P = v.p,
      Ln = T.len,
      car = T.kind === 'car';
    const dh = Math.min(0.0052 * e * k * q, d * 0.1),
      pu = Math.min(e * 0.055 * k * q, 1.1);
    F.splat(P.x + fx * Ln, P.z + fz * Ln, T.w * 1.05, dh, fx * pu, fz * pu, e > 3 ? 0.03 * q : 0.006 * q);
    F.splat(P.x - fx * Ln * 0.75, P.z - fz * Ln * 0.75, T.w * 1.05, -dh, fx * pu * 0.35, fz * pu * 0.35, e > 2 ? 0.035 * q : 0);
    for (const s of [-1, 1])
      F.splat(
        P.x + fx * Ln * 0.35 + sx * s * (T.w + 0.25),
        P.z + fz * Ln * 0.35 + sz * s * (T.w + 0.25),
        0.45,
        dh * 0.35,
        sx * s * pu * 0.75,
        sz * s * pu * 0.75,
        e > 4 ? 0.03 * q : 0
      );
    if (!car && v.thr && v.flo) {
      F.splat(P.x - fx * (Ln + 0.4), P.z - fz * (Ln + 0.4), 0.5, 0, -fx * v.thr * 0.35 * q * k, -fz * v.thr * 0.35 * q * k, 0.06 * q);
    }
    const m = smooth(1.8, 9, e) * k * (car ? 1.2 : 1);
    let n = m * dt * 420;
    n = Math.floor(n) + (R() < n % 1 ? 1 : 0);
    for (let i = 0; i < Math.min(n, 30); i++) {
      const s = R() < 0.5 ? -1 : 1,
        a = car ? (R() < 0.5 ? 0.6 : -0.6) : 0.75 - R() * 1.0,
        o = 1.4 + e * 0.26 * R(),
        up = (car ? 1.2 : 0.9) + e * (car ? 0.26 : 0.2) * R();
      this.spray.add(
        0,
        P.x + fx * Ln * a + sx * s * T.w * (car ? 0.9 : 0.8),
        W.y + 0.03,
        P.z + fz * Ln * a + sz * s * T.w * (car ? 0.9 : 0.8),
        0.006 + R() * 0.018,
        v.v.x * 0.45 + sx * s * o,
        up,
        v.v.z * 0.45 + sz * s * o,
        2.5
      );
    }
    if (m > 0.25 && R() < dt * 16 * m)
      this.spray.add(1, P.x - fx * Ln, W.y + 0.2, P.z - fz * Ln, 0.3 + R() * 0.4, v.v.x * 0.2, 0.7, v.v.z * 0.2, 1.1);
  }
  camera(dt) {
    const v = this.drive,
      p = this.player,
      c = p.cam,
      T = v.T;
    p.p.set(v.p.x, v.p.y + 1.1, v.p.z);
    p.v.copy(v.v);
    p.under = false;
    p.dep = 0;
    c.rotation.order = 'YXZ';
    const w0 = v.a - Math.PI / 2;
    if (this.fp) {
      if (!this.orb) this.orb = 1;
      p.yaw += v.w * dt;
      const e = V(...(T.eye || [-0.1, T.h * 0.8 - 0.05, -0.36]))
        .applyEuler(v.g.rotation)
        .add(v.p);
      c.position.copy(e);
      c.rotation.set(p.pit + v.pit * 0.5, p.yaw, -v.rol * 0.6);
      return;
    }
    this.still = (this.still || 0) + dt;
    if (Math.abs(p.yaw - (this.ly ?? p.yaw)) > 0.002) this.still = 0;
    if (this.still > 0.9 && Math.abs(v.vf) > 1) p.yaw += turn(w0 - p.yaw) * Math.min(1, dt * 2.2);
    this.ly = p.yaw;
    const D = T.len * 1.7 + 2.6 + Math.min(1.6, Math.abs(v.vf || 0) * 0.1),
      py = clamp(p.pit, -1.2, 0.35),
      t = V(v.p.x, v.p.y + T.h * 0.7 + 0.35, v.p.z),
      o = V(Math.sin(p.yaw) * Math.cos(py), -Math.sin(py) + 0.1, Math.cos(p.yaw) * Math.cos(py));
    let r = D;
    for (let q = 0.8; q < D; q += 0.3) {
      const x = t.x + o.x * q,
        y = t.y + o.y * q,
        z = t.z + o.z * q;
      if ((this.flow.solidAt(x, z) > y - 0.15 && Math.abs(x) < L / 2 && Math.abs(z) < L / 2) || p.sol.hit(x, z, 0.15, y - 0.1, y + 0.1, v)) {
        r = Math.max(1.2, q - 0.3);
        break;
      }
    }
    this.cd = Math.min(r, lerp(this.cd ?? r, r, Math.min(1, dt * 5)));
    c.position.copy(t).addScaledVector(o, this.cd);
    this.flow.sample(c.position.x, c.position.z, this.w);
    if (this.w.y > -50) c.position.y = Math.max(c.position.y, this.w.y + 0.22);
    c.lookAt(t);
  }
  // traffic: follow the path, keep distance, slow down in water
  pilot(v, dt) {
    if (v.dead) return [0, 0, 1];
    const P = v.path,
      t = P[v.i],
      dx = t[0] - v.p.x,
      dz = t[1] - v.p.z;
    if (Math.hypot(dx, dz) < 2.4) {
      v.i++;
      if (v.i >= P.length) {
        if (P.loop) v.i = 0;
        else {
          v.i = 1;
          v.p.x = P[0][0];
          v.p.z = P[0][1];
          v.p.y = this.ground(P[0][0], P[0][1], 99);
          v.a = Math.atan2(-(P[1][1] - P[0][1]), P[1][0] - P[0][0]);
          v.v.multiplyScalar(0.5);
        }
      }
    }
    const e = turn(Math.atan2(-dz, dx) - v.a),
      f = [Math.cos(v.a), -Math.sin(v.a)];
    let gap = 99;
    const see = (x, z, r) => {
      const X = x - v.p.x,
        Z = z - v.p.z,
        a = X * f[0] + Z * f[1],
        b = Math.abs(-X * f[1] + Z * f[0]);
      if (a > 0 && a < 11 && b < r) gap = Math.min(gap, a);
    };
    for (const o of this.list) if (o !== v) see(o.p.x, o.p.z, 1.6);
    if (!this.drive) see(this.player.p.x, this.player.p.z, 1.4);
    for (const o of this.crowd?.() || []) see(o.x, o.z, 1.1);
    const vm = v.sp * (1 - 0.75 * smooth(0.08, 0.4, v.wet)) * (1 - 0.6 * Math.min(1, Math.abs(e))) * clamp((gap - 4.2) / 4, 0, 1),
      c = v.vf || 0;
    if (P.light && this.red?.(P.light.ph)) {
      const a = (P.light.x - v.p.x) * f[0] + (P.light.z - v.p.z) * f[1];
      if (a > -0.5 && a < 12) gap = Math.min(gap, a + 2.6);
    }
    if (gap < 5 && c < 0.3 && !(P.light && this.red?.(P.light.ph))) {
      v.wait = (v.wait || 0) + dt;
      if (v.wait > 4) {
        v.wait = 0;
        this.audio.horn?.(v.p);
      }
    }
    return [clamp((vm - c) * 0.8, -0.2, 0.7), clamp(e * 2.2, -1, 1), c > vm + 1 ? 0.8 : 0];
  }
}
function floorNoDyn(sol, x, z, top) {
  let f = -99;
  for (const b of sol.at(x, z)) if (b.y1 <= top && b.y1 > f && sol.dist(b, x, z) < 0.17) f = b.y1;
  return f;
}
