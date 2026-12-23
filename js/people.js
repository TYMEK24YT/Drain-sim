// People on the street: they walk, wade, run from the water, float and call for help, and can be carried to dry ground.
import * as THREE from 'three';
import { clamp, smooth, L } from './core.js';
import { makeHuman, N_LOOKS } from './human.js';
const R = Math.random,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  PI = Math.PI,
  pick = a => a[(R() * a.length) | 0];
const SKIN = [0xd9a07a, 0xcf9168, 0xb57a50, 0x8a5636, 0x5f3822, 0xe0ae8a],
  HAIR = [0x20160f, 0x4a2f1b, 0x8a5a2b, 0xc9a05a, 0x15151a, 0x7b7b80, 0x9c3f1c],
  SHIRT = [0x9c3a34, 0x3d6184, 0x4b7356, 0xb8923f, 0xcfcac0, 0x5c5278, 0x2b3136, 0xa9623f, 0x4a8583, 0xa8708a, 0x6b7076],
  PANTS = [0x23324a, 0x2c2f33, 0x5a4a3a, 0x7d8288, 0x1d2b20, 0x8a7a5c];
export class People {
  constructor(o) {
    Object.assign(this, o);
    this.list = [];
    this.MAX = 40;
    this.held = null;
    this.w = {};
  }
  clear() {
    for (const q of this.list) this.drop3(q);
    this.list = [];
    this.held = null;
  }
  drop3(q) {
    this.scene.remove(q.h.m);
    q.h.m.geometry.deleteAttribute('color');
    q.h.m.skeleton.dispose();
  }
  // o: { path: [[x,z],...] walking route, stuck: waits on a roof or an island to be carried out }
  add(x, z, o = {}) {
    if (this.list.length >= this.MAX) return null;
    const kid = o.kid ?? R() < 0.15,
      q = {
        x,
        z,
        y: o.y ?? this.flow.solidAt(x, z),
        vx: 0,
        vy: 0,
        vz: 0,
        a: R() * 6,
        ph: R() * 6,
        s: kid ? 0.68 : 0.93 + R() * 0.13,
        sp: 1.1 + R() * 0.5,
        path: o.path || null,
        i: 0,
        dir: 1,
        wait: R() * 2,
        st: o.stuck ? 'stuck' : 'walk',
        t: R() * 9,
        am: 0,
        tilt: 0,
        saved: false,
        home: [x, z],
        sw: 0,
      };
    if (o.stuck) q.y = Math.max(q.y, this.player.sol.floor(x, z, 9));
    const sk = (R() * SKIN.length) | 0;
    q.h = makeHuman(o.look ?? (R() * N_LOOKS) | 0, {
      skin: SKIN[sk],
      hair: pick(sk > 1 && sk < 5 ? [0x15110e, 0x20160f, 0x0e0e11, 0x3a2416] : HAIR),
      bag: pick([0x2b3b4a, 0x7a2d26, 0x3b5a3a, 0x24262b, 0xb8742a]),
      top: pick(SHIRT),
      legs: pick(PANTS),
      shoe: pick([0x1a1c20, 0xf1eee6, 0x5a3a22, 0xb0202a]),
      iris: pick([0x4a2f1b, 0x3c6e8f, 0x4f7a45]),
    });
    q.h.m.scale.setScalar(q.s);
    if (kid) q.h.b.head.scale.setScalar(1.28);
    this.scene.add(q.h.m);
    if (q.path) q.i = (R() * q.path.length) | 0;
    this.list.push(q);
    return q;
  }
  remove(q) {
    this.drop3(q);
    this.list = this.list.filter(p => p !== q);
    if (this.held === q) this.held = null;
  }
  near(o, d) {
    let b = null,
      bt = 3;
    for (const q of this.list) {
      if (q === this.held) continue;
      const v = V(q.x - o.x, q.y + 0.9 * q.s - o.y, q.z - o.z),
        t = v.dot(d);
      if (t > 0.2 && t < bt && v.addScaledVector(d, -t).length() < 0.75) {
        b = q;
        bt = t;
      }
    }
    return b;
  }
  help() {
    return this.list.filter(q => !q.saved && (q.st === 'help' || q.st === 'stuck'));
  }
  update(dt, dt0) {
    const { flow, w, player } = this,
      sol = player.sol;
    for (const q of this.list) {
      q.t += dt;
      flow.sample(q.x, q.z, w);
      const top = q.y + 0.55,
        gs = flow.solidAt(q.x, q.z),
        g = Math.max(gs <= top + 0.1 ? gs : -99, sol.floor(q.x, q.z, top)),
        gr = g < -50 ? gs : g,
        dep = w.y > -50 ? w.y - gr : 0;
      q.dep = dep;
      const H = q.s;
      if (q === this.held) {
        const t = this.target;
        q.x += (t.x - q.x) * Math.min(1, dt * 14);
        q.y += (t.y - q.y) * Math.min(1, dt * 14);
        q.z += (t.z - q.z) * Math.min(1, dt * 14);
        q.a = player.yaw + PI / 2;
        q.vx = q.vz = q.vy = 0;
        q.pose = 'held';
        continue;
      }
      const deep = dep > 1.05 * H;
      if (deep && q.st !== 'help') {
        q.st = 'help';
        q.fl = 0;
      }
      if (!deep && q.st === 'help' && dep < 0.5 * H) {
        q.st = q.saved ? 'safe' : 'walk';
      }
      let tx = 0,
        tz = 0,
        sp = 0;
      if (q.st === 'walk') {
        let P = q.path;
        if (P) {
          const t = P[q.i],
            dx = t[0] - q.x,
            dz = t[1] - q.z,
            d = Math.hypot(dx, dz);
          if (d < 0.7) {
            q.i += q.dir;
            if (q.i >= P.length || q.i < 0) {
              if (P.loop) q.i = (q.i + P.length) % P.length;
              else {
                q.dir *= -1;
                q.i += q.dir * 2;
                q.i = clamp(q.i, 0, P.length - 1);
              }
            }
            if (R() < 0.25) q.wait = 1 + R() * 3;
          }
          tx = dx / (d || 1);
          tz = dz / (d || 1);
          sp = q.sp;
        }
        if (q.wait > 0) {
          q.wait -= dt;
          sp = 0;
        }
        if (dep > 0.3 * H) {
          // look for higher ground
          let best = gr,
            bx = 0,
            bz = 0;
          for (let i = 0; i < 8; i++) {
            const a = i * 0.785 + q.t * 0.1,
              X = q.x + Math.sin(a) * 3,
              Z = q.z + Math.cos(a) * 3,
              y = flow.solidAt(X, Z);
            if (y > best + 0.04 && y < q.y + 1.2) {
              best = y;
              bx = Math.sin(a);
              bz = Math.cos(a);
            }
          }
          if (bx || bz) {
            tx = bx;
            tz = bz;
          }
          sp = Math.max(sp, 2.4);
          q.panic = 1.5;
        }
      }
      q.panic = Math.max(0, (q.panic || 0) - dt);
      if (q.panic > 0 && q.st === 'walk') sp = Math.max(sp, 2.6);
      sp *= 1 - 0.6 * smooth(0.15, 0.9, dep / H);
      // step aside: other people, vehicles, the player
      for (const v of this.cars()) {
        const X = q.x - v.p.x,
          Z = q.z - v.p.z,
          d = Math.hypot(X, Z),
          s = v.v.length();
        if (d < 4.5 && s > 1.5 && X * v.v.x + Z * v.v.z > 0) {
          const c = Math.sign(X * -v.v.z + Z * v.v.x) || 1;
          tx += (-v.v.z / s) * c * 1.6;
          tz += (v.v.x / s) * c * 1.6;
          sp = Math.max(sp, 3.6);
          q.panic = 0.8;
        }
      }
      {
        const X = q.x - player.p.x,
          Z = q.z - player.p.z,
          d = Math.hypot(X, Z);
        if (d < 0.75 && d > 0.01) {
          q.vx += (X / d) * dt * 9;
          q.vz += (Z / d) * dt * 9;
        }
      }
      const k = Math.min(1, dt * (deep ? 1.2 : 7)),
        n = Math.hypot(tx, tz) || 1,
        fu = smooth(0.3, 1, dep / H);
      q.vx += ((tx / n) * sp + w.u * fu - q.vx) * k;
      q.vz += ((tz / n) * sp + w.w * fu - q.vz) * k;
      const nx = q.x + q.vx * dt,
        nz = q.z + q.vz * dt,
        ok = (x, z) =>
          Math.abs(x) < L / 2 - 0.4 && Math.abs(z) < L / 2 - 0.4 && flow.solidAt(x, z) < q.y + 0.5 && !sol.hit(x, z, 0.2, q.y + 0.5, q.y + 1.6 * H);
      if (ok(nx, q.z)) q.x = nx;
      else {
        q.vx *= -0.2;
        q.blk = (q.blk || 0) + dt;
      }
      if (ok(q.x, nz)) q.z = nz;
      else {
        q.vz *= -0.2;
        q.blk = (q.blk || 0) + dt;
      }
      if (q.blk > 1.2) {
        q.blk = 0;
        q.dir *= -1;
        if (q.path) q.i = clamp(q.i + q.dir, 0, q.path.length - 1);
      }
      if (deep) {
        const ty = w.y - 1.32 * H + Math.sin(q.t * 2.2) * 0.05;
        q.vy += ((ty - q.y) * 18 - q.vy * 5) * dt;
        q.y += q.vy * dt;
        if (R() < dt * 2) {
          this.spray.splash(q.x, q.z, 0.1, 1.7);
          if (R() < 0.4) this.audio.splash(0.14, q, 0.1);
        }
      } else {
        if (q.y > gr + 0.04) {
          q.vy -= 9.81 * dt;
          q.y = Math.max(gr, q.y + q.vy * dt);
          if (q.y === gr) {
            if (q.vy < -2 && dep > 0.1) this.spray.splash(q.x, q.z, 0.2, -q.vy * 0.7);
            q.vy = 0;
          }
        } else {
          q.vy = 0;
          q.y += (gr - q.y) * Math.min(1, dt * 12);
        }
      }
      const s = Math.hypot(q.vx, q.vz);
      q.am += (Math.min(1, s / 1.6) - q.am) * Math.min(1, dt * 8);
      q.ph += dt * (2.6 + s * 3.6) * (s > 0.1 ? 1 : 0);
      if (s > 0.25 && !deep) {
        let d = Math.atan2(q.vx, q.vz) - q.a;
        d -= Math.round(d / 6.2832) * 6.2832;
        q.a += d * Math.min(1, dt * 8);
      }
      if (dep > 0.05 && !deep && s > 0.4) {
        const c = Math.min(2, dt * 60);
        flow.splat(q.x + q.vx * 0.12, q.z + q.vz * 0.12, 0.3, 0.004 * s * c, q.vx * 0.04 * c, q.vz * 0.04 * c, 0.006 * c);
        flow.splat(q.x - q.vx * 0.12, q.z - q.vz * 0.12, 0.3, -0.004 * s * c);
      }
      q.pose = deep ? 'float' : q.st === 'stuck' ? 'wave' : q.panic > 0 ? 'run' : 'walk';
      if (q.saved && q.cheer > 0) {
        q.cheer -= dt;
        q.pose = 'wave';
      }
      if (q.drop && !deep && dep < 0.25 && q.y - gr < 0.1) {
        q.drop = false;
        if (!q.saved) {
          q.saved = true;
          q.cheer = 3;
          q.st = 'safe';
          this.onSave?.(q);
        }
      }
    }
    this.draw();
  }
  // carry and put down
  take(q) {
    this.held = q;
    q.st = 'walk';
  }
  put() {
    const q = this.held;
    if (!q) return;
    this.held = null;
    q.drop = true;
    q.vy = 0;
    q.path = null;
    q.y = Math.max(q.y, this.flow.solidAt(q.x, q.z));
  }
  draw() {
    for (const q of this.list) {
      {
        const dx = q.x - this.player.cam.position.x,
          dz = q.z - this.player.cam.position.z;
        q.h.m.castShadow = dx * dx + dz * dz < 260;
      }
      const { m, b } = q.h,
        wk = q.am,
        s = Math.sin(q.ph),
        run = q.pose === 'run' ? 1 : 0,
        f = q.pose === 'float',
        h = q.pose === 'held',
        wv = q.pose === 'wave' || f,
        idle = 1 - wk,
        br = Math.sin(q.t * 1.5) * 0.012;
      m.position.set(q.x, q.y + (Math.abs(Math.cos(q.ph)) * 0.034 - 0.012) * wk * q.s, q.z);
      m.rotation.set(h ? -1.25 : f ? -0.12 + Math.sin(q.t * 1.3) * 0.08 : run * 0.13, q.a, f ? Math.sin(q.t * 1.7) * 0.1 : 0, 'YXZ');
      b.hips.rotation.set(0, -s * 0.1 * wk, Math.cos(q.ph) * 0.035 * wk + Math.sin(q.t * 0.37) * 0.02 * idle);
      b.spine.rotation.set(0.03 + run * 0.05 + br, s * 0.08 * wk, -Math.cos(q.ph) * 0.03 * wk);
      b.chest.rotation.set(br, s * 0.12 * wk, 0);
      b.head.rotation.set(Math.sin(q.t * 0.7) * 0.07 - run * 0.12 + (h ? 0.5 : 0), Math.sin(q.t * 0.43) * 0.5 * idle - s * 0.08 * wk, 0);
      for (const o of [-1, 1]) {
        const L = o > 0 ? 'L' : 'R',
          w = s * o,
          g = f ? Math.sin(q.t * 5 + o) * 0.45 : h ? 0.7 + o * 0.1 : w * (0.5 + run * 0.32) * wk,
          kn = f
            ? 0.5 + 0.3 * Math.sin(q.t * 5 + o + 1)
            : h
              ? 0.9
              : 0.04 + Math.max(0, Math.sin(q.ph + (o > 0 ? 0 : PI) - 1.15)) * (0.8 + run * 0.6) * wk;
        b['leg' + L].rotation.set(-g, 0, o * 0.02);
        b['shin' + L].rotation.x = kn;
        b['foot' + L].rotation.x = f ? 0.7 : clamp(g - kn, -0.45, 0.35) * 0.75 * wk;
        const up = wv ? -2.5 + Math.sin(q.t * 7 + o * 0.8) * 0.35 : h ? -0.45 : w * (0.42 + run * 0.4) * wk + 0.04,
          el = wv ? -0.45 + Math.sin(q.t * 7 + o) * 0.2 : h ? -0.9 : -(0.16 + run * 1.15 + wk * 0.16) - Math.max(0, -w) * 0.35 * wk;
        b['arm' + L].rotation.set(up, 0, wv ? o * 0.05 : -o * (0.325 - run * 0.06));
        b['fore' + L].rotation.set(el, 0, -o * 0.05);
      }
    }
  }
}
