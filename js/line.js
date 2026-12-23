// Flooded metro line: five stations on one winding track, every tunnel under water, only two drains.
// The track is a path; the ground, the walls, the rails and the lamps all follow it. Metres, map ±25.6.
import * as THREE from 'three';
import { tr } from './i18n.js';
import { G, MAT } from './gfx.js';
import { L, N, clamp, lerp, smooth } from './core.js';
import { house, lampPost, rnd, pumpModel } from './props.js';
import { CARS } from './build.js';
import { train } from './metro.js';
const P = -4,
  D = -5.1,
  C = -0.45, // platform, track, ceiling
  LV = -1.45, // the flood
  W = 2; // half of the width of a tunnel
// stations: x from, x to, z of the track, side of the platform, x where the stairs start, name, colour
const ST = [
  [-21.5, -6.5, -18.5, 1, -20, 'OLD TOWN', 0xc4161c],
  [1.5, 16.5, -18.5, 1, 3.4, 'HARBOUR', 0x1f6fb2],
  [-8, 8, -1, 1, -6.4, 'UNIVERSITY', 0x167a3a],
  [-15.5, -0.5, 16.5, -1, -14.6, 'PARK', 0xe08a00],
  [6, 21, 16.5, -1, 7.2, 'STADIUM', 0x7a3fb0],
];
const PW = 4.5; // width of a platform
// ---------- the path: three straight rows joined by two bends ----------
const path = (() => {
  const p = [],
    line = (x0, z0, x1, z1) => {
      const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.2);
      for (let i = 0; i < n; i++) p.push([lerp(x0, x1, i / n), lerp(z0, z1, i / n)]);
    },
    arc = (cx, cz, r, a0, a1) => {
      const n = Math.ceil((Math.abs(a1 - a0) * r) / 0.2);
      for (let i = 0; i < n; i++) {
        const a = lerp(a0, a1, i / n);
        p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
      }
    },
    q = Math.PI / 2;
  line(-25.6, -18.5, 17.3, -18.5);
  arc(17.3, -13.5, 5, -q, 0);
  line(22.3, -13.5, 22.3, -6);
  arc(17.3, -6, 5, 0, q);
  line(17.3, -1, -17.3, -1);
  arc(-17.3, 4, 5, -q, -2 * q);
  line(-22.3, 4, -22.3, 11.5);
  arc(-17.3, 11.5, 5, 2 * q, q);
  line(-17.3, 16.5, 25.6, 16.5);
  p.push([25.6, 16.5]);
  let s = 0;
  return p.map((a, i) => {
    if (i) s += Math.hypot(a[0] - p[i - 1][0], a[1] - p[i - 1][1]);
    const b = p[Math.min(i + 1, p.length - 1)],
      c = p[Math.max(i - 1, 0)],
      l = Math.hypot(b[0] - c[0], b[1] - c[1]);
    return { x: a[0], z: a[1], s, tx: (b[0] - c[0]) / l, tz: (b[1] - c[1]) / l };
  });
})();
// the track sinks between the stations: water stays there and has to be pumped out by hand
const at = (x, z) => path.reduce((a, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(a.x - x, a.z - z) ? q : a)),
  stops = ST.map(q => [at(q[0], q[2]).s, at(q[1], q[2]).s].sort((a, b) => a - b)),
  dips = stops.slice(1).map((q, i) => [stops[i][1], q[0]]);
const deep = s => {
  for (const [a, b] of dips) if (s > a && s < b) return D - 1.25 * Math.sin(((s - a) / (b - a)) * Math.PI) ** 2;
  return D;
};
export const LINE = {
  id: 'linia',
  name: 'Flooded metro line',
  sub: 'Mega hard: 5 stations, flooded tunnels, 2 drains',
  reward: 6500,
  goal: 0.05,
  time: 'day',
  limit: 1200,
  net: 420,
  n0: 2,
  calm: true,
  torch: true,
  abs: [0.42, 0.2, 0.18],
  sc: [0.03, 0.055, 0.052],
  spawn: [-22.3, -10.8, -Math.PI / 2],
  orb: [30, 16, 0, 0],
  intro:
    'The whole metro line is under water: five stations and all the tunnels, and there are only two drains. Switch on the power, dive to the floodgates at both ends, start the track pump at every station and pump the tunnels between them dry with your own pumps.',
  build(B) {
    const K = B.K,
      id = (x, z) => clamp(((z / L + 0.5) * N) | 0, 0, N - 1) * N + clamp(((x / L + 0.5) * N) | 0, 0, N - 1),
      near = new Float32Array(N * N).fill(9),
      py = new Float32Array(N * N);
    for (const q of path)
      B.rect(q.x - W - 0.7, q.z - W - 0.7, q.x + W + 0.7, q.z + W + 0.7, (k, x, z) => {
        const d = Math.hypot(x - q.x, z - q.z);
        if (d < near[k]) {
          near[k] = d;
          py[k] = deep(q.s);
        }
      });
    // platform, stairs and landing of a station: [x0, z0, x1, z1]
    const box = ([x0, x1, z, s, xs]) => {
      const a = z + s * W,
        b = z + s * (W + PW),
        c = b + s * 2.4;
      return {
        plat: [x0, Math.min(a, b), x1, Math.max(a, b)],
        stair: [xs, Math.min(b, c), xs + 8, Math.max(b, c)],
        land: [xs + 8, Math.min(b, c), xs + 10.5, Math.max(b, c)],
      };
    };
    const S = ST.map(box),
      inn = (r, x, z) => x >= r[0] && x < r[2] && z >= r[1] && z < r[3];
    B.field((x, z) => {
      const k = id(x, z);
      for (const q of S) {
        if (inn(q.stair, x, z)) {
          B.flow.obst[k] = -(Math.floor((x - q.stair[0]) / 0.4) + 1) * 0.2;
          return [P, MAT.concrete];
        }
        if (inn(q.land, x, z) || inn(q.plat, x, z)) return [P, MAT.tile];
      }
      if (near[k] < W) return [py[k], MAT.concrete];
      // the ground stays low half a metre behind every wall, so its slope never shows inside; the rock itself is an obstacle
      const rim =
        near[k] < W + 0.6
          ? py[k]
          : S.some(q => [q.plat, q.stair, q.land].some(r => x > r[0] - 0.6 && x < r[2] + 0.6 && z > r[1] - 0.6 && z < r[3] + 0.6))
            ? P
            : 0;
      if (rim) {
        B.flow.obst[k] = 0;
        return [rim, MAT.concrete];
      }
      if (z > -8.8 && z < -4.2) return [0, MAT.asphalt];
      if (z > 20.6 && z < 25.2) return [0, MAT.asphalt];
      if ((z > 5 && z < 13 && x > 22) || (z > -9 && z < -4 && Math.abs(x) > 25)) return [0.03, MAT.grass];
      return [0, MAT.paver];
    });
    B.each((x, z, k) => {
      if (Math.max(B.flow.ground[k], B.flow.obst[k]) < LV) {
        B.lv[k] = LV;
        B.flow.md[k * 4] = 255;
      }
    });
    const ends = [-24.6, 24.6];
    B.mask(1, -25.6, -20.5, -24.8, -16.5);
    B.mask(1, 24.8, 14.5, 25.6, 18.5);
    B.flow.srcLevel = LV + 0.04;
    // ---------- ceilings ----------
    const slab = (x0, z0, x1, z1) => K.box('conc', x1 - x0, 0.47, z1 - z0, (x0 + x1) / 2, C + 0.235, (z0 + z1) / 2, 0xc4bfb5, 3);
    slab(-25.6, -21.3, 16.4, -16.4);
    slab(16.4, -21.3, 25.2, -12.4);
    slab(19.5, -12.4, 25.2, -7);
    slab(16.4, -7, 25.2, 1.8);
    slab(-16.4, -3.8, 16.4, 1.1);
    slab(-25.2, -3.8, -16.4, 5);
    slab(-25.2, 5, -19.5, 10.4);
    slab(-25.2, 10.4, -16.4, 19.3);
    slab(-16.4, 14.4, 25.6, 19.3);
    // ---------- walls of the tunnels ----------
    const open = q => ST.some(([x0, x1, z, s]) => Math.abs(q.z - z) < 0.05 && q.x > x0 && q.x < x1 && s),
      ribbon = (side, y0, y1, col, mat, off, skip) => {
        let p = [],
          u = [],
          ix = [];
        const flush = () => {
          if (ix.length) {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
            g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
            g.setIndex(ix);
            g.computeVertexNormals();
            K.add(mat, g, col);
          }
          p = [];
          u = [];
          ix = [];
        };
        for (let i = 0; i < path.length; i += 2) {
          const q = path[i],
            st = ST.find(([x0, x1, z]) => Math.abs(q.z - z) < 0.05 && q.x > x0 && q.x < x1);
          // row one and three run to the east, row two to the west: the side of the platform in the direction of travel changes
          if (skip && st && Math.sign(st[3]) === Math.sign(side * q.tx)) {
            flush();
            continue;
          }
          const o = W + off,
            x = q.x - q.tz * side * o,
            z = q.z + q.tx * side * o,
            lo = y0 === null ? deep(q.s) - 0.05 : y0;
          p.push(x, lo, z, x, y1, z);
          u.push(q.s / 2.4, lo / 2.4, q.s / 2.4, y1 / 2.4);
          const n = p.length / 3;
          if (n > 2) side > 0 ? ix.push(n - 4, n - 3, n - 2, n - 3, n - 1, n - 2) : ix.push(n - 4, n - 2, n - 3, n - 3, n - 2, n - 1);
        }
        flush();
      };
    for (const s of [-1, 1]) {
      ribbon(s, null, C, 0xa9a59b, 'conc', -0.02, true);
      ribbon(s, -2.55, -2.42, 0x23282b, 'rubber', -0.1, true); // cables
      ribbon(s, -2.8, -2.72, 0x8a3a12, 'rubber', -0.1, true);
    }
    // ribs of the tunnel and red lights between them
    K.nc = true;
    for (let i = 0; i < path.length; i += 16) {
      const q = path[i];
      if (open(q)) continue;
      for (const s of [-1, 1])
        K.at(q.x - q.tz * s * (W - 0.06), 0, q.z + q.tx * s * (W - 0.06), Math.atan2(-q.tz, q.tx), () =>
          K.box('conc', 0.34, C - deep(q.s), 0.14, 0, (C + deep(q.s)) / 2, 0, 0x8f8b82, 2)
        );
      K.at(q.x, 0, q.z, Math.atan2(-q.tz, q.tx), () => K.box('conc', 0.34, 0.16, 4, 0, C - 0.08, 0, 0x8f8b82, 2));
    }
    // ---------- rails ----------
    for (const s of [-0.72, 0.72])
      K.tube(
        'metal',
        path.filter((q, i) => i % 5 === 0).map(q => [q.x - q.tz * s, deep(q.s) + 0.16, q.z + q.tx * s]),
        0.055,
        0x8f8a85,
        420,
        6
      );
    for (let i = 2; i < path.length; i += 4) {
      const q = path[i];
      K.at(q.x, deep(q.s) + 0.05, q.z, Math.atan2(-q.tz, q.tx), () => K.box('wood', 0.22, 0.1, 2.3, 0, 0, 0, 0x5b4634));
    }
    K.nc = false;
    // ---------- stations ----------
    const tile = (x0, z0, x1, z1, y0, y1, c = 0xf3efe4) =>
        K.box('tiles', x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, c, 1.8),
      lights = [];
    const glow = new THREE.MeshBasicMaterial({ color: 0x22262a }),
      tubes = new THREE.Group();
    B.g.add(tubes);
    const lamp = (x, z, w, len = 3) => {
      lights.push({ x, y: C - 0.5, z, w });
      K.nc = true;
      K.box('metal', len + 0.2, 0.08, 0.34, x, C - 0.04, z, 0xb9bec2);
      K.nc = false;
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.14), glow);
      m.position.set(x, C - 0.1, z);
      tubes.add(m);
    };
    ST.forEach(([x0, x1, z, s, xs, name, col], i) => {
      const { plat: a, stair: t, land: l } = S[i],
        far = z + s * (W + PW), // the wall behind the platform
        edge = z + s * W,
        zz = (u, v) => [Math.min(u, v), Math.max(u, v)],
        [f0, f1] = zz(far, far + s * 0.12),
        ry = s > 0 ? Math.PI : 0;
      const o0 = s > 0 ? 0 : 0.62,
        o1 = s > 0 ? 0.62 : 0; // the outer side of the staircase
      slab(a[0] - 0.62, a[1], a[2] + 0.62, a[3]);
      slab(l[0], l[1] - o0, l[2] + 0.62, l[3] + o1);
      slab(t[0] - 0.62, s > 0 ? t[3] : t[1] - 0.62, t[2], s > 0 ? t[3] + 0.62 : t[1]);
      slab(t[0] - 0.62, t[1], t[0], t[3]);
      slab(a[0] - 0.62, s > 0 ? a[3] : a[1] - 0.62, t[0] - 0.62, s > 0 ? a[3] + 0.62 : a[1]);
      slab(l[2] + 0.62, s > 0 ? a[3] : a[1] - 0.62, a[2] + 0.62, s > 0 ? a[3] + 0.62 : a[1]);
      tile(x0, f0, l[0], f1, P, C);
      tile(l[2], f0, x1, f1, P, C);
      tile(l[0], f0, l[2], f1, -1.55, C, col);
      for (const x of [x0 - 0.06, x1 + 0.06]) {
        const [p0, p1] = zz(edge, far);
        tile(x - 0.06, p0, x + 0.06, p1, P, C);
      }
      // the wall across the track
      {
        const [p0, p1] = zz(z - s * W, z - s * (W - 0.07));
        tile(x0, p0, x1, p1, D, C);
        K.nc = true;
        const [r0, r1] = zz(z - s * W, z - s * (W - 0.09));
        tile(x0, r0, x1, r1, -2.2, -1.75, col);
        K.nc = false;
      }
      // staircase
      const [w0, w1] = zz(far + s * 2.4, far + s * 2.52),
        [v0, v1] = zz(far, far + s * 0.12);
      tile(t[0], w0, l[2] + 0.12, w1, P, 0);
      tile(t[0], v0, l[0], v1, P, 0);
      tile(l[2], t[1], l[2] + 0.12, t[3], P, 0);
      K.nc = true;
      for (let j = 0; j < 20; j++) {
        K.box(
          'conc',
          0.41,
          P * -1 - (j + 1) * 0.2 + 0.02,
          2.24,
          t[0] + 0.2 + j * 0.4,
          (P - (j + 1) * 0.2) / 2 - 0.01,
          (t[1] + t[3]) / 2 + s * 0.02,
          0xd6d1c7,
          1
        );
        K.box('paint', 0.05, 0.064, 2.34, t[0] + 0.03 + j * 0.4, -(j + 1) * 0.2 - 0.008, (t[1] + t[3]) / 2, 0xe5a800);
      }
      K.nc = false;
      B.rail(t[0] - 0.05, t[1] - 0.06, l[0], t[1] - 0.06, 0);
      B.rail(t[0] - 0.05, t[3] + 0.06, l[0], t[3] + 0.06, 0);
      B.rail(l[0] + 0.05, t[1], l[0] + 0.05, t[3], 0);
      const hz = s > 0 ? t[3] + 0.5 : t[1] - 0.5;
      K.cyl('metal', 0.06, 0.06, 3.2, t[0] - 0.8, 1.6, hz, 0x40474b);
      B.sign('M', t[0] - 0.8, 3.2, hz + 0.07, 0, 0.9, 0.9, '#c4161c');
      B.sign('M', t[0] - 0.8, 3.2, hz - 0.07, Math.PI, 0.9, 0.9, '#c4161c');
      const hex = '#' + col.toString(16).padStart(6, '0'),
        nm = tr(name);
      B.sign(nm, t[0] - 0.8, 2.45, hz + 0.05, 0, 1.9, 0.36, hex);
      B.sign(nm, t[0] - 0.8, 2.45, hz - 0.05, Math.PI, 1.9, 0.36, hex);
      // platform: edge, yellow line, pillars, benches, names
      K.box('conc', x1 - x0, 0.12, 0.35, (x0 + x1) / 2, P - 0.055, edge + s * 0.1, 0xd9d5cb, 1.5);
      K.nc = true;
      for (let x = x0 + 0.25; x < x1; x += 0.5) K.box('paint', 0.42, 0.012, 0.14, x, P + 0.012, edge + s * 0.75, 0xf2b200);
      K.nc = false;
      for (let j = 0; j < 3; j++) {
        const x = lerp(x0, x1, (j + 0.5) / 3),
          pz = edge + s * 2.3;
        tile(x - 0.3, pz - 0.3, x + 0.3, pz + 0.3, P, C, 0xf6f2e8);
        B.obst(x - 0.3, pz - 0.3, x + 0.3, pz + 0.3, C);
        K.nc = true;
        tile(x - 0.31, pz - 0.31, x + 0.31, pz + 0.31, -1.75, -1.4, col);
        K.nc = false;
      }
      for (const u of [0.12, 0.9]) {
        const x = lerp(x0, x1, u);
        if (x < l[0] - 1.2 || x > l[2] + 1.2) B.bench(x, far - s * 0.5, ry, P);
      }
      for (const u of [0.2, 0.5, 0.8]) B.sign(nm, lerp(x0, x1, u), -1.97, z - s * (W - 0.1), s > 0 ? 0 : Math.PI, 3.2, 0.42, hex);
      B.sign(tr('WAY OUT'), (l[0] + l[2]) / 2, -1.05, far - s * 0.02, ry, 1.9, 0.38, '#167a3a');
      for (const u of [0.18, 0.5, 0.82]) lamp(lerp(x0, x1, u), edge + s * 1.2, 11);
    });
    // lamps in the tunnels
    for (const [a, b] of dips)
      for (const u of [0.3, 0.7]) {
        const q = path.find(p => p.s >= lerp(a, b, u));
        lamp(q.x, q.z, 6, 1.1);
      }
    // only six lamps can shine at once: always the ones nearest to the player
    G.uRoom.value.set(-25.7, -25.7, 25.7, 25.7);
    G.uRoomY.value = C + 0.06;
    G.uDark.value = 0.1;
    // ---------- trains ----------
    train(B, 3.5, 15, -18.5, D);
    train(B, -14, -3.5, 16.5, D);
    // ---------- floodgates at both ends ----------
    const shut = [0, 1].map(i => {
      const x = [-22.9, 22.6][i],
        z = [-18.5, 16.5][i],
        g = B.gate(x, z - W, z + W, D, -0.9, true),
        s0 = g.set,
        h = -0.9 - D;
      // the plate comes down from the ceiling
      g.set = t => {
        s0(t);
        g.g.scale.y = Math.max(0.02, 1 - t);
        g.g.position.y = D + t * h;
      };
      g.set(1);
      return g;
    });
    let n = 0;
    const crank = i => () => {
      shut[i].move(-1 / 2.6);
      if (++n === 2) B.flow.srcOn = 0;
      B.taskDone(['west', 'east'][i]);
    };
    const need = () => (pw ? null : 'There is no power. Start the generator on the street first.');
    B.valve(-20.6, -15.9, Math.PI / 2, 'lower the floodgate', crank(0), {
      mark: 'West floodgate (dive)',
      hold: 2.6,
      msg: 'The floodgate is going down',
      col: 0xe0a100,
      need,
    });
    B.valve(20.3, 13.9, -Math.PI / 2, 'lower the floodgate', crank(1), {
      mark: 'East floodgate (dive)',
      hold: 2.6,
      msg: 'The floodgate is going down',
      col: 0xe0a100,
      need,
    });
    // ---------- power ----------
    let pw = 0,
      trip = 0;
    K.box('paint', 2.2, 1.35, 1, -23.6, 0.95, -13.6, 0x2f6b45, 1);
    K.box('metal', 2.3, 0.3, 1.1, -23.6, 0.15, -13.6, 0x2a2f33, 1);
    K.cyl('metal', 0.06, 0.06, 0.7, -24.3, 1.9, -13.6, 0x33383b, 12);
    B.obst(-24.8, -14.2, -22.4, -13, 1.6);
    const gen = B.valve(
      -21.9,
      -13.6 + 0.9,
      Math.PI / 2,
      'start the generator',
      () => {
        pw = 0.01;
        trip = B.hard ? (B.hard > 1 ? 130 : 190) * (0.8 + Math.random() * 0.4) : 1e9;
        B.taskDone('gen');
      },
      { mark: 'Generator', hold: 2.6, col: 0xe0a100, msg: 'The light is back' }
    );
    B.tasks.push(
      { id: 'gen', t: 'Start the generator' },
      { id: 'west', t: 'Lower the west floodgate' },
      { id: 'east', t: 'Lower the east floodgate' },
      { id: 'pumps', t: 'Start the pumps on the tracks', n: () => [B.motors.filter(m => m.on).length, B.motors.length] }
    );
    // ---------- a big pump on the track of every station ----------
    ST.forEach(([x0, x1, z, s], i) =>
      B.motor([x1 - 1.4, x1 - 1.2, x0 + 1.4, x1 - 1.6, x0 + 1.4][i], z + s * 0.3, {
        q: 1.5,
        px: [x1 - 1.4, x1 - 1.2, x0 + 1.4, x1 - 1.6, x0 + 1.4][i],
        pz: z + s * (W + 0.75),
        top: C,
        out: [
          [-5, -10.6],
          [18.5, -10.6],
          [-10.2, 4.6],
          [1.2, 12.8],
          [4.2, 12.8],
        ][i],
        need,
        run: () => pw > 0,
      })
    );
    let lt = 0;
    B.live = dt => {
      const e = B.ear;
      if (pw) {
        pw += dt;
        if (pw > trip) {
          pw = 0;
          gen.done = false;
          const t = B.tasks.find(q => q.id === 'gen');
          t.ok = false;
          B.say('The generator went out! Run up and start it again.');
        }
      }
      lt += ((pw > 1.8 || (pw && Math.sin(pw * 31) * Math.sin(pw * 17) > 0.1) ? 1 : 0) - lt) * Math.min(1, dt * 30);
      G.uDark.value = lerp(0.1, 1, lt);
      glow.color.setRGB(7 * lt + 0.1, 7 * lt + 0.1, 6.4 * lt + 0.1);
      if (!e) return;
      for (const q of lights) q.d = Math.hypot(q.x - e.x, q.z - e.z);
      lights.sort((a, b) => a.d - b.d);
      G.uLamp.value.forEach((l, i) => {
        const q = lights[i];
        l.set(q.x, q.y, q.z, q.w * lt * smooth(26, 13, q.d));
      });
    };
    // ---------- two drains, burst pipes ----------
    for (const i of [0, 3]) {
      const q = path.find(p => p.s >= (dips[i][0] + dips[i][1]) / 2);
      B.drain(q.x, q.z, 0.9, 0.42);
    }
    for (const [x, z] of [
      [-14, -12.6],
      [1.9, -14],
      [7.6, 4],
      [-15.1, 11],
      [20.6, 11.4],
      [21.4, -8],
      [-21.4, 9],
    ])
      B.leak(x, z, { q: 0.16 });
    B.bags = 10;
    B.bars = 3;
    B.stash(-7, P, -12.6, 300);
    B.stash(12, D, 18.1, 300);
    // ---------- the street ----------
    B.sewer(-1.6, -10.6);
    B.sewer(14.6, 6.2);
    B.sewer(-19.4, -8 + 15.4);
    for (let i = -12; i < 12; i++)
      if (i % 2 === 0) {
        B.line(i * 2, -6.5, i * 2 + 2.2, -6.5, 0.13);
        B.line(i * 2, 22.9, i * 2 + 2.2, 22.9, 0.13);
      }
    for (const x of [-16, -4, 8, 18]) lampPost(K, x, 0, -3.8, -Math.PI / 2);
    for (const x of [-20, -8, 4, 17]) lampPost(K, x, 0, 20, Math.PI / 2);
    for (const [x, z, h] of [
      [-11, 3.4, 6],
      [10.6, 3.6, 6.5],
      [12.4, 10.8, 5.5],
      [-17.6, 20, 6],
      [24, 9, 7],
      [-24.4, -23, 6],
      [8, -23.4, 6.5],
    ])
      if (near[id(x, z)] > 8) B.tree(x, z, h, 0.9);
    K.box('gloss', 3, 2.5, 2, 15.4, 1.27, 2.9, 0x1c6b57, 1, 0.05);
    K.box('glass', 2.4, 1.1, 0.1, 15.4, 1.6, 3.92, 0x24343c);
    K.box('paint', 3.3, 0.14, 2.5, 15.4, 2.6, 3.1, 0xf1ede2);
    B.sign(tr('KIOSK'), 15.4, 2.38, 4.1, 0, 1.8, 0.34, '#f2b200', '#201500');
    B.obst(13.9, 1.9, 16.9, 3.9, 2.5);
    const Cc = [0xe9d3a8, 0xc9d6cf, 0xe6b9a0, 0xd9dcd6];
    for (const [x, z, w2, r, h] of [
      [-20, -31, 12, 0, 8.5],
      [-6, -31, 13, 0, 11.3],
      [9, -31, 13, 0, 8.5],
      [23, -31, 12, 0, 5.7],
      [-21, 31, 12, Math.PI, 8.5],
      [-7, 31, 13, Math.PI, 8.5],
      [8, 31, 13, Math.PI, 11.3],
      [22, 31, 12, Math.PI, 8.5],
      [33, 6, 14, -Math.PI / 2, 8.5],
      [-33, 7, 14, Math.PI / 2, 11.3],
      [33, -17, 13, -Math.PI / 2, 8.5],
      [-33, -18, 13, Math.PI / 2, 5.7],
    ])
      house(K, w2, 8, h, x, 0, z, r, Cc[(rnd() * 4) | 0], [0xffffff, 0x9aa5ad][(rnd() * 2) | 0], rnd() < 0.3);
    B.plane(0, MAT.grass);
    for (const s of [-1, 1]) {
      B.strip(s < 0 ? -130 : 25.55, -8.8, s < 0 ? -25.55 : 130, -4.2, 0.013, MAT.asphalt);
      B.strip(s < 0 ? -130 : 25.55, 20.6, s < 0 ? -25.55 : 130, 25.2, 0.013, MAT.asphalt);
    }
    const lane = (z, d) =>
      d > 0
        ? [
            [-60, z],
            [60, z],
          ]
        : [
            [60, z],
            [-60, z],
          ];
    B.cars = [
      ['sedan', -20, -5.4, 0, { path: lane(-5.4, 1), sp: 6 }],
      ['van', 18, -7.6, Math.PI, { path: lane(-7.6, -1), sp: 5.5 }],
      ['suv', 30, 21.8, Math.PI, { path: lane(21.8, -1), sp: 6 }],
      ['sedan', -40, 24, 0, { path: lane(24, 1), sp: 6.5 }],
    ];
    const walk = z => ({
      path: [
        [-23, z],
        [23, z],
      ],
    });
    B.people = [
      [-12, -3.6, walk(-3.7)],
      [9, -3.6, walk(-3.6)],
      [0, 19.7, walk(19.7)],
      [-8, 19.6, walk(19.6)],
      [-12, -14, { stuck: true }],
      [3, 3.2, { stuck: true }],
      [16, 12.2, { stuck: true }],
    ];
    B.hills();
    B.forest(46, 48, 90, 0, (x, z) => Math.abs(z) < 38 && Math.abs(x) < 50);
    for (const [k, x, z] of [
      ['bag', -14, -14],
      ['suitcase', 9, -14],
      ['bottle', 0, 3],
      ['chair', -6, 12],
      ['basketball', 12, 12],
      ['umbrella', 22, -10],
      ['box', -22, 7],
      ['book', 17, 16],
    ])
      B.floaters.push([k, x, z]);
  },
};
