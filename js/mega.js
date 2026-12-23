// Places with a huge amount of water: a three-level underground car park, a drowned valley and a harbour hit by a tsunami.
// Units are metres, the middle of the map is (0, 0), the map reaches 25.6 m in every direction.
import * as THREE from 'three';
import { tr } from './i18n.js';
import { G, MAT } from './gfx.js';
import { L, N, lerp, smooth } from './core.js';
import { bush, house, lampPost, rnd } from './props.js';
import { noise, steps, CARS } from './build.js';
const COL = [0xe9d3a8, 0xc9d6cf, 0xe6b9a0, 0xd9dcd6, 0xcdbfa6, 0xb9c9dc],
  RF = [0xffffff, 0x9aa5ad, 0xd8a890],
  cell = v => Math.round((v / L + 0.5) * N);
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

// ---------- UNDERGROUND CAR PARK, THREE LEVELS ----------
const F = [-3.2, -5.8, -8.4],
  CE = -0.5,
  X0 = -24,
  X1 = 24,
  Z0 = -21,
  Z1 = 12.6;
export const DEEP = {
  id: 'deep',
  name: 'Car park, level −3',
  sub: 'Very hard: three levels under water',
  reward: 5200,
  goal: 0.05,
  time: 'night',
  limit: 1400,
  net: false,
  n0: 2,
  calm: true,
  torch: true,
  abs: [0.42, 0.2, 0.18],
  sc: [0.03, 0.05, 0.046],
  spawn: [-20.2, 23.6, 0],
  orb: [24, 9, -8, 8],
  intro:
    'Three burst water mains have flooded all three levels of the car park up to the ceiling. Switch on the power by the ramp, close the mains, each one a level deeper, and start the four big pumps. The water runs down to the lowest level, so that is where it has to be pumped from.',
  build(B) {
    const K = B.K;
    // half-levels side by side; two ramps join them
    const floor = (x, z) => {
      if (z > 8.4) return x < -13 ? F[0] : x < -3 ? lerp(F[0], F[1], (x + 13) / 10) : x < 8 ? F[1] : F[2];
      if (z < -16.4) return x < -8 ? F[0] : x < 3 ? F[1] : x < 13 ? lerp(F[1], F[2], (x - 3) / 10) : F[2];
      return x < -8 ? F[0] : x < 8 ? F[1] : F[2];
    };
    const R0 = -22.6,
      R1 = -17.8; // the ramp from the street
    B.field((x, z, k) => {
      if (x > X0 && x < X1 && z > Z0 && z < Z1) return [floor(x, z), MAT.concrete];
      if (x > R0 && x < R1 && z >= Z1 && z < 22.4) return [lerp(F[0], 0, smooth(0, 1, (z - Z1) / 9.8) * 0.3 + ((z - Z1) / 9.8) * 0.7), MAT.concrete];
      if (z > 22.4 && z < 25.5) return [0, MAT.asphalt];
      if (Math.abs(x) < 24.8 && z > -14) return [0.03, MAT.paver];
      return [0.05 + noise(x, z, 6) * 0.3, MAT.grass];
    });
    // the ground stays low behind the walls so its slope never shows inside; the rock itself is an obstacle
    B.each((x, z, k) => {
      const e = 0.6,
        hall = x > X0 && x < X1 && z > Z0 && z < Z1,
        ramp = x > R0 && x < R1 && z >= Z1 && z < 22.4;
      if (hall || ramp) return;
      if (x > X0 - e && x < X1 + e && z > Z0 - e && z < Z1 + e) {
        B.flow.ground[k] = floor(Math.max(X0 + 0.1, Math.min(X1 - 0.1, x)), Math.max(Z0 + 0.1, Math.min(Z1 - 0.1, z)));
        B.flow.obst[k] = 0;
      }
    });
    const LV = -1.35;
    B.each((x, z, k) => {
      if (Math.max(B.flow.ground[k], B.flow.obst[k]) < LV) {
        B.lv[k] = LV;
        if (z < Z1) B.flow.md[k * 4] = 255;
      }
    });
    // ceiling, walls, ledges between the levels
    const slab = (a, b, c, d) => K.box('conc', c - a, 0.5, d - b, (a + c) / 2, CE + 0.27, (b + d) / 2, 0xb7b2a8, 3);
    slab(X0 - 0.62, Z0 - 0.62, X1 + 0.62, Z1);
    slab(X0 - 0.62, Z1, R0, Z1 + 0.62);
    slab(R1, Z1, X1 + 0.62, Z1 + 0.62);
    const wall = (a, b, c, d, y0, y1 = CE, col = 0xd8d5cc) => K.box('conc', c - a, y1 - y0, d - b, (a + c) / 2, (y0 + y1) / 2, (b + d) / 2, col, 3);
    for (const [a, b, y] of [
      [X0, -8, F[0]],
      [-8, 3, F[1]],
      [3, X1, F[2]],
    ])
      wall(a, Z0 - 0.14, b, Z0 + 0.02, y);
    wall(X0 - 0.14, Z0, X0 + 0.02, Z1, F[0]);
    wall(X1 - 0.02, Z0, X1 + 0.14, Z1, F[2]);
    wall(X0, Z1 - 0.02, R0, Z1 + 0.14, F[0]);
    wall(R1, Z1 - 0.02, -13, Z1 + 0.14, F[0]);
    wall(-13, Z1 - 0.02, 8, Z1 + 0.14, F[1]);
    wall(8, Z1 - 0.02, X1, Z1 + 0.14, F[2]);
    const cut = (x0, z0, x1, z1, y0, y1) => {
      K.nc = true;
      wall(x0, z0, x1, z1, y0, y1, 0xc4bfb4);
      K.nc = false;
    };
    cut(-8.02, -16.4, -7.78, 8.4, F[1], F[0]);
    cut(-8.02, Z0, -7.78, -16.4, F[1], F[0]);
    cut(7.98, -16.4, 8.22, 8.4, F[2], F[1]);
    cut(7.98, 8.4, 8.22, Z1, F[2], F[1]);
    cut(-13, 8.28, -8, 8.52, F[1], F[0]);
    cut(-8, 8.28, -3, 8.52, F[1], F[0]);
    cut(3, -16.52, 8, -16.28, F[2], F[1]);
    cut(8, -16.52, 13, -16.28, F[2], F[1]);
    for (const [a, b, c, d, y] of [
      [-8.25, -20.6, -8.25, 8.1, F[0]],
      [7.75, -16, 7.75, 12.2, F[1]],
      [-13, 8.15, -8.3, 8.15, F[0]],
      [3, -16.15, 7.7, -16.15, F[1]],
    ])
      B.rail(a, b, c, d, y);
    for (const x of [R0 - 0.07, R1 + 0.07]) {
      wall(x - 0.08, Z1, x + 0.08, 22.4, F[0], 0.03, 0xb7b2a8);
      B.rail(x, Z1 + 0.6, x, 22.4, 0.03);
    }
    B.rail(R0, Z1 + 0.4, R1, Z1 + 0.4, 0.03);
    // pillars with a colour for every level
    const lc = [0x2f9e44, 0xe0a100, 0xc4161c];
    for (const x of [-20, -12, -3.6, 3.6, 12, 20])
      for (const z of [-11.4, -4, 3.6]) {
        const y = floor(x, z),
          i = F.indexOf(y);
        K.box('conc', 0.62, CE - y, 0.62, x, (CE + y) / 2, z, 0xc9c5bb, 2);
        B.obst(x - 0.3, z - 0.3, x + 0.3, z + 0.3, CE);
        K.nc = true;
        K.box('paint', 0.64, 0.9, 0.64, x, y + 0.55, z, 0x15181a, 1);
        for (let j = 0; j < 3; j++) K.box('paint', 0.65, 0.13, 0.65, x, y + 0.28 + j * 0.28, z, lc[i], 1);
        K.nc = false;
        B.sign('−' + (i + 1), x, y + 1.75, z + 0.325, 0, 0.56, 0.5, ['#2f9e44', '#c98a00', '#c4161c'][i]);
        B.sign('−' + (i + 1), x, y + 1.75, z - 0.325, Math.PI, 0.56, 0.5, ['#2f9e44', '#c98a00', '#c4161c'][i]);
      }
    for (const [x0, x1] of [
      [-23, -9.5],
      [-6.6, 6.4],
      [9.4, 23],
    ])
      for (let x = x0; x <= x1 + 0.1; x += 2.7) {
        B.line(x, -16, x, -11.8, 0.1, 0xe8d9a0);
        B.line(x, 3.9, x, 7.9, 0.1, 0xe8d9a0);
      }
    [
      [-21.6, -13.9],
      [-16.2, -13.8],
      [-13.5, 6],
      [-18.9, 6.1],
      [-5.2, -13.8],
      [0.2, -13.9],
      [2.9, 6],
      [-2.5, 6.1],
      [10.8, -13.8],
      [16.2, -13.9],
      [21.6, -13.8],
      [13.5, 6],
      [18.9, 6.1],
    ].forEach(([x, z], i) => B.car(x, z, ((i % 2 ? 1 : -1) * Math.PI) / 2, CARS[(i * 3) % 8], ['sedan', 'suv', 'sedan', 'van'][i % 4]));
    // ---------- light: six lamps, brighter over the deep levels ----------
    G.uRoom.value.set(X0 - 0.1, Z0 - 0.1, X1 + 0.1, Z1 + 0.1);
    G.uRoomY.value = CE + 0.08;
    G.uDark.value = 0.1;
    const tubes = new THREE.Group(),
      tm = new THREE.MeshBasicMaterial({ color: 0x22262a }),
      lw = [13, 13, 24, 24, 42, 42];
    [
      [-16, -7.6],
      [-16, 6.2],
      [0, -7.6],
      [0, 6.2],
      [16, -7.6],
      [16, 4.6],
    ].forEach(([x, z], i) => {
      G.uLamp.value[i].set(x, CE - 0.35, z, 0);
      K.nc = true;
      K.box('metal', 3, 0.07, 0.3, x, CE + 0.0, z, 0xaab0b4);
      K.nc = false;
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.05, 0.12), tm);
      m.position.set(x, CE - 0.06, z);
      tubes.add(m);
    });
    B.g.add(tubes);
    let pw = 0,
      trip = 1e9;
    const need = () => (pw ? null : 'There is no power. Find the main switch by the ramp first.');
    K.box('paint', 0.3, 1.7, 1.2, X0 + 0.18, F[0] + 1.25, 5, 0x2f6b45, 1, 0.02);
    const sw = B.valve(
      X0 + 0.75,
      6.4,
      Math.PI / 2,
      'switch on the power',
      () => {
        pw = 0.01;
        trip = B.hard ? (B.hard > 1 ? 100 : 160) * (0.8 + Math.random() * 0.4) : 1e9;
        B.taskDone('power');
      },
      { mark: 'Main switch', hold: 2.2, col: 0xe0a100, msg: 'The light is back' }
    );
    B.tasks.push({ id: 'power', t: 'Switch on the power' });
    // ---------- three water mains that gush out of the walls ----------
    [
      [X0 + 0.15, -9, 1, 0, -22.4, -18.6, 0],
      [-1, Z0 + 0.15, 0, 1, -6.6, -5, 1],
      [X1 - 0.15, -1, -1, 0, 22.6, 10.4, 2],
    ].forEach(([x, z, dx, dz, vx, vz, i]) => {
      const y = [-1.05, -1.3, -2.6][i],
        j = { x: x + dx * 0.35, y, z: z + dz * 0.35, vx: dx * 4.2, vy: 0.4, vz: dz * 4.2, q: 0.95, on: true, r: 0.028, w: 0.24 };
      B.jets.push(j);
      K.nc = true;
      K.cyl('metal', 0.3, 0.3, 0.7, x, y, z, 0x7a7f83, 24, dz ? Math.PI / 2 : 0, dx ? Math.PI / 2 : 0);
      K.cyl('metal', 0.4, 0.4, 0.08, x + dx * 0.3, y, z + dz * 0.3, 0x5a5f63, 24, dz ? Math.PI / 2 : 0, dx ? Math.PI / 2 : 0);
      K.nc = false;
      B.valve(
        vx,
        vz,
        i === 2 ? Math.PI : 0,
        'shut off the water main',
        () => {
          j.on = false;
          B.taskDone('m' + i);
        },
        { mark: ['Water main valve, level −1', 'Water main valve, level −2', 'Water main valve, level −3'][i], hold: 2.4 }
      );
      B.tasks.push({ id: 'm' + i, t: ['Close the main on level −1', 'Close the main on level −2', 'Close the main on level −3'][i] });
    });
    B.tasks.push({ id: 'pumps', t: 'Start the big pumps', n: () => [B.motors.filter(m => m.on).length, B.motors.length] });
    [
      [11, -2.6, 10, -2.6, 3.6, [-4, 17.4]],
      [18.4, 1.4, 18.4, 2.6, 3.6, [4, 17.4]],
      [15.6, -10.2, 15.6, -9.2, 3.6, [12, 17.4]],
      [0, -1.6, 0, -0.4, 2.4, [20, 17.4]],
    ].forEach(([x, z, px, pz, q, out]) => B.motor(x, z, { px, pz, q, top: CE, out, need, run: () => pw > 0 }));
    B.live = dt => {
      if (pw && (pw += dt) > trip) {
        pw = 0;
        sw.done = false;
        B.tasks.find(q => q.id === 'power').ok = false;
        B.say('The fuse has blown! Switch the power back on.');
      }
      const f = pw > 1.8 ? 1 : pw && Math.sin(pw * 31) * Math.sin(pw * 17) > 0.1 ? 1 : 0;
      G.uLamp.value.forEach((l, i) => (l.w = lw[i] * f));
      G.uDark.value = lerp(0.1, 1, f);
      tm.color.setRGB(7 * f + 0.1, 7 * f + 0.1, 6.4 * f + 0.1);
    };
    for (const [x, z] of [
      [-23.2, -3],
      [-10, 7.6],
      [5.6, 11.8],
      [-6.8, 1],
      [23.2, -18],
      [9.2, 2],
      [14, 11.8],
    ])
      B.leak(x, z, { q: 0.18 });
    for (const [x, z] of [
      [21.4, 9.4],
      [9.6, -19],
    ])
      B.drain(x, z, 0.5, 0.42);
    B.sewer(8, 20);
    B.bags = 12;
    B.bars = 3;
    B.stash(23.2, F[2], 11.6, 400);
    B.stash(-23, F[0], -20, 200);
    B.sign(tr('PARKING'), (R0 + R1) / 2, -0.24, Z1 + 0.65, 0, 3.4, 0.5, '#1f4fb2');
    B.sign(tr('WAY OUT'), (R0 + R1) / 2, -1.0, Z1 - 0.06, Math.PI, 1.9, 0.4, '#0f7a35');
    // ---------- the street ----------
    for (const [x, z] of [
      [-10, 15],
      [3, -8],
      [14, -4],
      [22, 19.4],
      [-12, -5],
    ]) {
      K.box('conc', 1.6, 0.55, 1.6, x, 0.3, z, 0xcfcac0, 1);
      bush(K, x - 0.3, 0.5, z, 0.45);
      bush(K, x + 0.3, 0.5, z + 0.2, 0.45);
    }
    for (const x of [-12, 0, 12]) {
      lampPost(K, x, 0.03, 21.2, -Math.PI / 2);
      B.obst(x - 0.1, 21.1, x + 0.1, 21.3, 3);
      B.bench(x + 3, 19.6, 0);
    }
    for (const [x, z, w, d, h, r, c] of [
      [-16, -31, 16, 9, 11.3, 0, 3],
      [2, -31, 17, 9, 14.1, 0, 1],
      [20, -31, 16, 9, 8.5, 0, 0],
      [36, -8, 14, 9, 11.3, -Math.PI / 2, 2],
      [36, 10, 14, 9, 8.5, -Math.PI / 2, 5],
      [-36, -8, 14, 9, 8.5, Math.PI / 2, 4],
      [-36, 10, 14, 9, 11.3, Math.PI / 2, 1],
      [-16, 36, 15, 9, 8.5, Math.PI, 0],
      [2, 36, 15, 9, 11.3, Math.PI, 5],
      [20, 36, 15, 9, 8.5, Math.PI, 2],
    ])
      house(K, w, d, h, x, 0.02, z, r, COL[c], RF[(rnd() * 3) | 0], rnd() < 0.3);
    B.cars = [['sedan', -34, 24.4, 0, { path: lane(24.4, 1), sp: 6 }]];
    B.people = [
      [
        -2,
        20.4,
        {
          path: [
            [-14, 20.4],
            [23, 20.4],
          ],
        },
      ],
      [-14, 2, { stuck: true }],
      [-21.6, -13.9, { stuck: true }],
      [2.9, 6, { stuck: true }],
    ];
    B.plane(0.02, MAT.grass);
    for (const s of [-1, 1]) B.strip(s < 0 ? -130 : 25.55, 22.4, s < 0 ? -25.55 : 130, 25.5, 0.023, MAT.asphalt);
    B.hills();
    B.forest(36, 52, 95, 0, (x, z) => Math.abs(z - 23) < 8);
    for (const [k, x, z] of [
      ['box', -14, 0],
      ['cone', -4, 2],
      ['cone', 5, -8],
      ['tire', 12, 0],
      ['canister', 17, -6],
      ['suitcase', 0, 3],
      ['drum', 20, 4],
      ['pallet', -18, -6],
    ])
      B.floaters.push([k, x, z]);
  },
};

// ---------- DROWNED VALLEY ----------
const DX_ = 17.4,
  TOP = 1.5; // the dam: its axis and top; the water stands at 0
export const VALLEY = {
  id: 'valley',
  name: 'Drowned valley',
  sub: 'Gigantic: a whole village on the bottom of a lake',
  reward: 5600,
  goal: 0.06,
  time: 'storm',
  limit: 1200,
  net: false,
  n0: 0,
  orb: [30, 13, 0, 0],
  abs: [0.4, 0.22, 0.2],
  sc: [0.04, 0.066, 0.058],
  spawn: [13, -17.6, 1.1],
  intro:
    'The village lies on the bottom of the lake, only the church tower and a few roofs stick out. Take the motorboat, open the three gates in the dam from the top one down to the bottom one, clear the logs that block the lowest gate, and close the two streams that keep filling the valley.',
  build(B) {
    const K = B.K;
    const H = (x, z) => {
      const s = Math.max(smooth(11, 21.5, Math.abs(z) + noise(x, z, 7) * 3), smooth(-13, -24, x + noise(x, z, 6) * 3));
      return lerp(-5.5 + noise(x, z, 6) * 0.35, 4.2, s) - smooth(8, 16, x) * 0.5 * (1 - s);
    };
    B.field((x, z) => {
      if (x > DX_ + 0.7)
        return Math.abs(z) < 9.6 ? [lerp(-6.9, -7.8, smooth(DX_, 25, x)), MAT.concrete] : [4.2 - 0.6 * smooth(12, 9.6, Math.abs(z)), MAT.grass];
      const h = H(x, z),
        road = Math.abs(z + 0.4 + Math.sin(x * 0.2) * 0.9) < 1.7 && x > -15;
      return [road ? -5.42 : h, road ? MAT.paver : h > 0.2 ? MAT.grass : noise(x, z, 5) > 0.05 ? MAT.dirt : MAT.grass];
    });
    B.each((x, z, k) => {
      if (x < DX_ && B.flow.ground[k] < 0) {
        B.lv[k] = 0;
        B.flow.md[k * 4] = 255;
      }
    });
    B.mask(2, 24.2, -9.6, 25.6, 9.6);
    B.flow.sinkLevel = -7.6;
    // ---------- the dam with three gates ----------
    const wall = (z0, z1, y0, y1) => {
        if (z1 > z0) K.box('conc', 1.4, y1 - y0, z1 - z0, DX_, (y0 + y1) / 2, (z0 + z1) / 2, 0xbdb8ad, 3);
      },
      E = 21,
      g = [
        { a: -8.4, b: -4.4, lo: -1.7, hi: TOP - 0.2 },
        { a: -2, b: 2, lo: -3.7, hi: -0.9 },
        { a: 5, b: 8, lo: -5.95, hi: -3 },
      ];
    let p = -E;
    for (const q of g) {
      wall(p, q.a, -8, TOP);
      B.obst(DX_ - 0.7, p, DX_ + 0.7, q.a, TOP);
      wall(q.a, q.b, -8, q.lo);
      if (q.hi < TOP - 0.3) wall(q.a, q.b, q.hi, TOP);
      q.s = B.sluice(DX_ - 0.7, q.a, DX_ + 0.7, q.b, q.lo, q.hi, false, 0x8d969c, TOP);
      p = q.b;
    }
    wall(p, E, -8, TOP);
    B.obst(DX_ - 0.7, p, DX_ + 0.7, E, TOP);
    K.box('conc', 1.8, 0.16, E * 2, DX_, TOP + 0.06, 0, 0xd3cec4, 2);
    B.rail(DX_ - 0.8, -E, DX_ - 0.8, E, TOP + 0.14);
    B.rail(DX_ + 0.8, -E, DX_ + 0.8, E, TOP + 0.14);
    for (let i = 0; i < 7; i++) {
      const z = [-15, -11, -3.2, 3.5, 9.4, 13, 17][i];
      K.box('conc', 1.6, 7.6, 0.7, DX_ + 1.3, -3.4, z, 0xaaa59b, 2);
      B.obst(DX_ + 0.6, z - 0.35, DX_ + 2.1, z + 0.35, 0.4);
    }
    // the river goes into a gallery at the edge of the map
    K.box('conc', 0.5, 9, 20, 25.5, -3.4, 0, 0x8f8b82, 3);
    K.nc = true;
    for (const z of [-6, 0, 6]) K.box('rubber', 0.1, 3.4, 4.4, 25.22, -6.2, z, 0x030405);
    K.nc = false;
    for (const s of [-1, 1]) K.box('conc', 7.6, 11.6, 0.4, 21.8, -2.4, s * 9.7, 0xb3ada2, 3);
    B.valve(
      DX_,
      -10.4,
      Math.PI / 2,
      'open the top gate',
      () => {
        g[0].s.move(1 / 5);
        B.taskDone('g0');
      },
      { y: TOP + 0.14, mark: 'Top gate', hold: 2.6, col: 0xe0a100, msg: 'The top gate is opening' }
    );
    // ledges with cranks on the wet side of the dam
    const ledge = (z, y) => {
      K.box('conc', 1.6, 0.25, 2, DX_ - 1.5, y - 0.13, z, 0xd3cec4, 2);
      K.box('metal', 0.1, y + 6, 0.1, DX_ - 2.1, (y - 6) / 2, z - 0.8, 0x5a6266);
      K.box('metal', 0.1, y + 6, 0.1, DX_ - 2.1, (y - 6) / 2, z + 0.8, 0x5a6266);
    };
    ledge(3.6, -2.2);
    B.valve(
      DX_ - 1.5,
      3.6,
      -Math.PI / 2,
      'open the middle gate',
      () => {
        g[1].s.move(1 / 5);
        B.taskDone('g1');
      },
      { y: -2.2, mark: 'Middle gate (dive)', hold: 2.8, col: 0xe0a100, msg: 'The middle gate is opening' }
    );
    let jam = 3;
    B.valve(
      DX_ - 1.6,
      9.9,
      -Math.PI / 2,
      'open the bottom gate',
      () => {
        g[2].s.move(1 / 6);
        B.taskDone('g2');
      },
      {
        mark: 'Bottom gate',
        hold: 3,
        col: 0xe0a100,
        msg: 'The bottom gate is opening',
        need: () =>
          jam ? 'Logs block this gate. Clear them first.' : g[1].s.t < 0.5 ? 'The water presses too hard. Open the middle gate first.' : null,
      }
    );
    B.tasks.push(
      { id: 'g0', t: 'Open the top gate' },
      { id: 'g1', t: 'Dive and open the middle gate' },
      { id: 'logs', t: 'Clear the logs from the bottom gate' },
      { id: 'g2', t: 'Open the bottom gate' }
    );
    [5.5, 6.5, 7.5].forEach((z, i) => {
      const q = new THREE.Group(),
        k = new K.constructor();
      k.col = null;
      for (let j = 0; j < 4; j++)
        k.cyl(
          'bark',
          0.17,
          0.2,
          2.6 + rnd(),
          (rnd() - 0.5) * 0.5,
          0.25 + j * 0.42,
          (rnd() - 0.5) * 0.6,
          0xffffff,
          12,
          rnd() * 0.8 - 0.4 + (j % 2 ? 1.2 : 0),
          0.5 - rnd()
        );
      k.done(q);
      const y = B.y(DX_ - 1.4, z);
      q.position.set(DX_ - 1.4, y, z);
      B.g.add(q);
      const it = {
        p: new THREE.Vector3(DX_ - 1.7, y + 0.8, z),
        r: 2.4,
        mark: 'Logs',
        label: 'clear the logs',
        msg: 'The logs are gone',
        hold: 2.6,
        kind: 'valve',
        done: false,
        gone: () => it.done,
        fn: () => {
          it.done = true;
          q.visible = false;
          for (let j = 0; j < 30; j++)
            B.spray.bit(
              DX_ - 1.5 + Math.random() - 0.5,
              y + Math.random() * 1.6,
              z + Math.random() - 0.5,
              0.05 + Math.random() * 0.12,
              -2 * Math.random(),
              Math.random() * 2,
              Math.random() - 0.5,
              0x6b4a2c
            );
          if (!--jam) B.taskDone('logs');
        },
      };
      B.items.push(it);
    });
    // ---------- two streams ----------
    [
      [-20.6, -7.5, -22.4, -4.6],
      [2.5, 19.4, 5.4, 20.4],
    ].forEach(([x, z, vx, vz], i) => {
      const s = { x, z, y: B.y(x, z), q: 2.1 };
      B.springs.push(s);
      for (let j = 0; j < 16; j++) {
        const a = j * 0.39;
        K.add(
          'conc',
          new THREE.IcosahedronGeometry(0.22 + rnd() * 0.3, 0),
          0x86827a,
          x + Math.cos(a) * (1.1 + rnd() * 0.5),
          s.y + 0.08,
          z + Math.sin(a) * (1.1 + rnd() * 0.5),
          rnd() * 6,
          rnd() * 6
        );
      }
      K.box('conc', 1.9, 1.5, 0.9, x + (i ? 0 : -1.5), s.y + 0.5, z + (i ? 1.5 : 0), 0xb7b2a8, 2);
      B.valve(
        vx,
        vz,
        i ? Math.PI : Math.PI / 2,
        'close the stream',
        () => {
          s.off = true;
          B.taskDone('s' + i);
        },
        { mark: 'Stream', hold: 2.4, msg: 'The stream is closed' }
      );
      B.tasks.push({ id: 's' + i, t: ['Close the west stream', 'Close the south stream'][i] });
    });
    // ---------- the village ----------
    [
      [-9.6, -5.6, 8, 6, 2.9, 0, 0],
      [0.6, -6.4, 8.4, 6.2, 5.7, 0, 1],
      [10.2, -5.8, 7.4, 6, 2.9, 0, 2],
      [-8.8, 5.6, 8, 6, 5.7, Math.PI, 3],
      [10.6, 5.6, 7, 5.6, 2.9, Math.PI, 4],
    ].forEach(([x, z, w, d, h, r, c], i) => B.house(x, z, w, d, h, r, COL[c], RF[i % 3], i === 3));
    // church: nave and a tower that sticks out of the water
    {
      const x = 1,
        z = 6.2,
        y = B.y(x, z);
      K.box('plaster', 7, 4.2, 4.6, x + 1.4, y + 2.1, z, 0xf0eadb, 2.4);
      const r = new THREE.CylinderGeometry(0.01, 3.5, 2.4, 4, 1);
      r.rotateY(Math.PI / 4);
      r.scale(1.5, 1, 1);
      K.add('roof', r, 0xc8b0a4, x + 1.4, y + 5.4, z);
      K.box('plaster', 2.8, 8.2, 2.8, x - 3.2, y + 4.1, z, 0xf6f1e4, 2.4);
      const q = new THREE.ConeGeometry(2.3, 3.4, 4, 1);
      q.rotateY(Math.PI / 4);
      K.add('roof', q, 0x9aa5ad, x - 3.2, y + 9.9, z);
      K.box('metal', 0.07, 1.1, 0.07, x - 3.2, y + 12, z, 0xd4a017);
      K.box('metal', 0.6, 0.07, 0.07, x - 3.2, y + 12.15, z, 0xd4a017);
      K.nc = true;
      for (const [dx, dz, ry] of [
        [1.42, 0, 1],
        [-1.42, 0, 1],
        [0, 1.42, 0],
        [0, -1.42, 0],
      ]) {
        K.box('rubber', ry ? 0.04 : 0.8, 1.4, ry ? 0.8 : 0.04, x - 3.2 + dx, y + 6.9, z + dz, 0x101416);
        K.add(
          'paint',
          new THREE.CylinderGeometry(0.52, 0.52, 0.05, 32),
          0xf6f1e4,
          x - 3.2 + dx * 1.01,
          y + 5.2,
          z + dz * 1.01,
          ry ? 0 : Math.PI / 2,
          0,
          ry ? Math.PI / 2 : 0
        );
      }
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) K.box('glass', 0.7, 1.9, 0.05, x + i * 2 - 0.2, y + 2.3, z + s * 2.32, 0x24405a);
      K.nc = false;
      B.obst(x - 2.1, z - 2.3, x + 4.9, z + 2.3, y + 4.2);
      B.obst(x - 4.6, z - 1.4, x - 1.8, z + 1.4, y + 8.2);
    }
    B.car(-3.6, -1.2, 0.2, CARS[5], 'suv');
    B.car(6.4, 0.2, 3.3, CARS[1]);
    B.car(-12.4, 0.6, 1.4, CARS[0]);
    for (const x of [-10, -1, 8]) {
      lampPost(K, x, B.y(x, 1.9), 1.9, Math.PI / 2);
      B.bench(x + 2.4, 2.1, Math.PI);
    }
    for (const [x, z, h] of [
      [-14.6, -3.4, 6],
      [-4.6, -9.6, 6.5],
      [6, -9.8, 6],
      [14.2, 1.6, 5.5],
      [6.2, 9.9, 6],
      [-14.6, 7.8, 6.5],
      [-22, 9, 8],
      [-23, -15, 8],
      [-10, 20.4, 8],
      [-2, -21.6, 8],
      [8, -21.8, 7.5],
      [12, 21.6, 8],
      [-14, -20.6, 8],
    ])
      B.tree(x, z, h, 0.9);
    // one drain in the lowest street, a landing stage, a boat
    B.drain(12.6, -0.4, 0.7, 0.45);
    for (let i = 0; i < 6; i++) K.box('wood', 1.7, 0.09, 0.62, 12.4, 0.32, -15.4 + i * 0.64, 0xb98a55, 1);
    for (const x of [11.7, 13.1]) for (const z of [-15.2, -12.4]) K.cyl('wood', 0.09, 0.09, 4.4, x, -1.5, z, 0x8a6238, 12);
    B.cars = [
      ['boat', 10.6, -12.6, 2.2, {}],
      ['jet', 14.8, -11.6, 2.4, {}],
    ];
    B.people = [
      [-9.6, -5.6, { stuck: true }],
      [0.6, -6.4, { stuck: true }],
      [-8.8, 5.6, { stuck: true }],
      [2.6, 6.2, { stuck: true }],
      [15, -18, {}],
      [12, -18.6, {}],
    ];
    B.bags = 10;
    B.bars = 2;
    B.stash(-2.4, B.y(-2.4, 9.4), 9.4, 400);
    B.stash(DX_, TOP + 0.14, 19.5, 200);
    B.plane(4.2, MAT.grass);
    B.hills(4.2);
    B.forest(90, 31, 85, 4.2, () => false);
    for (const [k, x, z] of [
      ['log', -6, 0],
      ['log', 4, 1],
      ['barrel', 8, -2],
      ['chair', -12, 3],
      ['plank', 2, -11],
      ['canoe', -14, -1],
      ['box', 13, 4],
      ['ring', 9, 9],
      ['cooler', -3, 10],
      ['tv', 5, -10],
      ['pallet', 12, -8],
    ])
      B.floaters.push([k, x, z]);
  },
};

// ---------- TSUNAMI HARBOUR ----------
const WX = -11.5,
  WT = 2.7,
  TF = -2.8; // sea wall: axis and top; floor of the town, which lies lower than the sea
export const TSUNAMI = {
  id: 'tsunami',
  name: 'Tsunami harbour',
  sub: 'Gigantic: new waves keep coming over the wall',
  reward: 6000,
  goal: 0.06,
  time: 'sunset',
  limit: 1150,
  net: 900,
  n0: 0,
  orb: [30, 13, 4, 0],
  abs: [0.4, 0.17, 0.14],
  sc: [0.024, 0.052, 0.056],
  spawn: [-8.6, 21.4, -0.9],
  intro:
    'The sea has flooded the harbour town, which lies lower than the sea, and big waves keep coming. Close the three floodgates in the sea wall between two waves, start the drainage pumps and dry the town. When the siren sounds, get away from the wall.',
  build(B) {
    const K = B.K,
      gz = [
        [-13, -9.4],
        [-1.8, 1.8],
        [9.4, 13],
      ];
    B.field((x, z) => {
      if (x < WX) return [-4.4 + noise(x, z, 7) * 0.7 + smooth(WX - 5, WX, x) * 1.5, MAT.sand];
      const e = Math.max(smooth(18.4, 23, Math.abs(z)), smooth(20.6, 24.8, x)),
        road = Math.abs(z) < 2.4 || Math.abs(x - 3.6) < 2.2;
      return [lerp(TF + noise(x, z, 7) * 0.1, WT, e), e > 0.35 ? MAT.grass : x < -7.4 ? MAT.concrete : road ? MAT.asphalt : MAT.paver];
    });
    B.each((x, z, k) => {
      if (x < WX) B.lv[k] = 0;
      else if (B.flow.ground[k] < -0.12) {
        B.lv[k] = -0.12;
        B.flow.md[k * 4] = 255;
      }
    });
    B.mask(1, -25.6, -25.6, -24.2, 25.6);
    B.flow.srcLevel = 0;
    // ---------- sea wall with three gaps ----------
    let p = -25.6;
    const gates = gz.map(([a, b], i) => {
      K.box('conc', 1.5, WT + 5, a - p, WX, (WT - 5) / 2, (a + p) / 2, 0xbdb8ad, 3);
      B.obst(WX - 0.75, p, WX + 0.75, a, WT);
      p = b;
      B.rect(WX - 0.8, a, WX + 0.8, b, k => {
        B.flow.ground[k] = TF;
        B.terrain.mat[k] = MAT.concrete;
      });
      K.box('conc', 1.9, 0.2, b - a + 0.6, WX, WT + 0.1, (a + b) / 2, 0xd3cec4, 2);
      const s = B.sluice(WX - 0.3, a, WX + 0.3, b, TF, WT, true, 0xd8641a),
        s0 = s.set;
      // a gate that comes down from the bridge
      s.set = t => {
        s0(t);
        s.g.scale.y = Math.max(0.03, 1 - t);
        s.g.position.y = TF + t * (WT - TF);
      };
      s.set(1);
      B.valve(
        WX + 0.15,
        b + 1.4,
        Math.PI / 2,
        'close the floodgate',
        () => {
          s.move(-1 / 4);
          B.taskDone('f' + i);
        },
        {
          y: WT + 0.02,
          mark: ['North floodgate', 'Middle floodgate', 'South floodgate'][i],
          hold: 3,
          col: 0xe0a100,
          msg: 'The floodgate is going down',
        }
      );
      B.tasks.push({ id: 'f' + i, t: ['Close the north floodgate', 'Close the middle floodgate', 'Close the south floodgate'][i] });
      return s;
    });
    K.box('conc', 1.5, WT + 5, 25.6 - p, WX, (WT - 5) / 2, (25.6 + p) / 2, 0xbdb8ad, 3);
    B.obst(WX - 0.75, p, WX + 0.75, 25.6, WT);
    // stairs from the town to the wall
    for (const [z, d] of [
      [-8.4, 1],
      [3.2, 1],
    ])
      steps(B, WX + 0.75, WX + 2.05, z, z + 8.1, TF, 27, (WT - TF) / 27, 0.3, d);
    // ---------- drainage pumps and drains ----------
    B.tasks.push({ id: 'pumps', t: 'Start the drainage pumps', n: () => [B.motors.filter(m => m.on).length, B.motors.length] });
    for (const [x, z, px, pz, oz] of [
      [-8.4, -15.4, -8.4, -16.4, -17.4],
      [-8.4, 16, -8.4, 17, 17.4],
      [18.6, -3.4, 19.6, -3.4, 0],
    ])
      B.motor(x, z, { px, pz, q: 2.6, top: 3.1, out: null, mark: 'Drainage pump' });
    for (const [x, z] of [
      [3.6, -9.6],
      [3.6, 9.6],
      [12.4, 0.8],
    ])
      B.drain(x, z, 1.3, 0.45);
    B.sewer(8.2, 4.4);
    // ---------- the waves ----------
    const T = [95, 72, 54][B.hard || 0],
      amp = [2.5, 3, 3.5][B.hard || 0];
    let t = 34,
      sy = 0;
    const lamps = [-20, 6.2, 21].map(z => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshBasicMaterial({ color: 0x501008 }));
      K.cyl('metal', 0.05, 0.06, 2.6, WX, WT + 1.3, z, 0x33383b, 12);
      m.position.set(WX, WT + 2.75, z);
      B.g.add(m);
      return m;
    });
    B.live = dt => {
      const t0 = t;
      t -= dt;
      if (t0 > 9 && t <= 9) B.say('Siren! A big wave is coming, get away from the wall!');
      // first the sea draws back, then the wall of water comes
      let y = 0.12 * Math.sin(B.flow.time * 0.5);
      if (t < 8 && t > 3) y = -1.5 * smooth(8, 6, t);
      else if (t <= 3 && t > -5) y = amp * 1.25 * smooth(3, 1.4, t) * smooth(-5, -2.6, t);
      else if (t <= -5) t = T * (0.85 + Math.random() * 0.3);
      B.flow.srcLevel = y;
      sy += (y - sy) * Math.min(1, dt * 1.6);
      for (const m of B.seaM || []) m.position.y = Math.min(sy, 1.4) - 0.04; // the open sea rises and falls together with the bay
      const on = t < 9 && t > -4;
      for (const m of lamps) m.material.color.setRGB(on && Math.sin(B.flow.time * 9) > 0 ? 9 : 0.4, on ? 0.4 : 0.05, 0.05);
    };
    // ---------- the harbour ----------
    const crane = (x, z) => {
      for (const a of [-1.6, 1.6]) for (const b of [-1.6, 1.6]) K.box('paint', 0.3, 9, 0.3, x + a, TF + 4.5, z + b, 0xe0461c, 1);
      K.nc = true;
      for (const y of [2.4, 5.4, 8.8]) {
        for (const s of [-1.6, 1.6]) {
          K.box('paint', 3.4, 0.22, 0.22, x, TF + y, z + s, 0xe0461c, 1);
          K.box('paint', 0.22, 0.22, 3.4, x + s, TF + y, z, 0xe0461c, 1);
        }
      }
      K.box('paint', 15, 0.6, 0.7, x - 3, TF + 9.4, z, 0xe0461c, 1);
      K.box('paint', 2.2, 1.6, 1.7, x + 2.2, TF + 10.2, z, 0xf1ede2, 1);
      K.box('glass', 0.05, 0.7, 1.4, x + 1.08, TF + 10.4, z, 0x1c2c34);
      K.cyl('metal', 0.02, 0.02, 4.6, x - 7.4, TF + 7, z, 0x222222, 8);
      K.box('metal', 1.8, 0.25, 0.8, x - 7.4, TF + 4.7, z, 0x33383b);
      K.nc = false;
      for (const a of [-1.6, 1.6]) for (const b of [-1.6, 1.6]) B.obst(x + a - 0.2, z + b - 0.2, x + a + 0.2, z + b + 0.2, 6);
    };
    crane(-7.6, 7.6);
    const box = (x, z, r, c, y = 0) => {
      K.at(x, TF + y, z, r, () => {
        K.box('paint', 4.4, 2.1, 2, 0, 1.05, 0, c, 1);
        K.nc = true;
        for (let i = 0; i < 14; i++) for (const s of [-1, 1]) K.box('paint', 0.12, 1.9, 0.05, -2 + i * 0.31, 1.05, s * 1.01, c, 1);
        K.nc = false;
      });
      B.obstR(x, z, 2.2, 1, r, TF + y + 2.1);
    };
    box(-3.4, 14.4, 0, 0x2f6fb5);
    box(-3.4, 16.6, 0.02, 0xc4612b);
    box(-3.4, 15.4, 0.03, 0x2f9e44, 2.12);
    box(-3.6, -15.6, 0, 0xb3161d);
    [
      [11, -8.6, 9, 6.4, 5.7, 0, 0, 1],
      [11.6, -16, 9, 6, 8.5, 0, 3, 0],
      [-3, -8.2, 7, 6.2, 5.7, 0, 2, 2],
      [12, 9.6, 9, 6.4, 8.5, Math.PI, 1, 0],
      [-3.2, 7.6, 6.4, 5.6, 5.7, Math.PI, 4, 1],
      [11.4, 16.4, 9, 5, 5.7, Math.PI, 5, 2],
    ].forEach(([x, z, w, d, h, r, c, f], i) => B.house(x, z, w, d, h, r, COL[c], RF[f], i === 1));
    // lighthouse
    {
      const x = -17.4,
        z = -19;
      K.drum('conc', 2.2, 3, 5.6, x, -2, z, 0x8f8b82, 2, 28);
      K.drum('plaster', 1.05, 1.5, 7, x, 4.2, z, 0xf6f1e4, 2, 32);
      K.drum('paint', 1.2, 1.32, 1.6, x, 3.6, z, 0xc4161c, 2, 32);
      K.drum('paint', 1.09, 1.17, 1.4, x, 6.6, z, 0xc4161c, 2, 32);
      K.cyl('metal', 1.5, 1.5, 0.14, x, 7.76, z, 0x33383b, 28);
      K.cyl('glow', 0.5, 0.5, 1, x, 8.4, z, 0xffffff, 20);
      K.cyl('glass', 0.85, 0.85, 1.3, x, 8.45, z, 0x5a7480, 20);
      K.add('paint', new THREE.ConeGeometry(1.15, 0.9, 28), 0xc4161c, x, 9.5, z);
      B.obstR(x, z, 2, 2, 0, 0.8);
    }
    for (const [x, z] of [
      [8.2, -3.2],
      [16.4, 3.2],
      [0, 3.2],
      [0, -3.2],
    ])
      lampPost(K, x, B.y(x, z), z, z > 0 ? Math.PI / 2 : -Math.PI / 2);
    for (const [x, z, h] of [
      [7.4, 13.2, 6],
      [17.8, -12, 6],
      [18.4, 6.4, 6],
      [21.6, -19.4, 7],
      [22.6, 18.6, 7],
      [4, 22.8, 6.5],
      [6, -23, 6.5],
    ])
      B.tree(x, z, h, 0.9);
    for (let i = -4; i < 10; i++) if (i % 2 === 0) B.line(i * 2, 0, i * 2 + 2.1, 0, 0.13);
    B.bench(8, 3, Math.PI);
    B.bench(16, -3, 0);
    B.cars = [
      ['boat', -19, 6, 0.6, {}],
      ['jet', -8.6, -4.6, 1.6, {}],
      ['duck', -17.4, 14, 0.4, {}],
      ['sedan', 6.4, 1.1, 0, {}],
      ['van', 14.6, -1.2, 3.1, {}],
      ['suv', 3, -6.4, 1.6, {}],
    ];
    B.people = [
      [-3, -8.2, { stuck: true }],
      [11, -8.6, { stuck: true }],
      [-3.4, 15.4, { stuck: true }],
      [-3.2, 7.6, { stuck: true }],
      [-6, 22, {}],
      [2, 22.4, {}],
    ];
    B.bags = 16;
    B.bars = 4;
    B.stash(-19, -4, 0, 400);
    B.stash(23, B.y(23, 0), 0, 200);
    B.sea(0, 420, WX - 0.8);
    B.plane(WT, MAT.grass, 170, WX - 0.8);
    B.hills(1);
    B.forest(70, 34, 85, WT, (x, z) => x < 8);
    for (const [k, x, z] of [
      ['barrel', -6, 2],
      ['box', 1, -4],
      ['pallet', 6, 5],
      ['ring', -15, 2],
      ['drum', 15, 5],
      ['suitcase', 9, -4],
      ['plank', 1, 11],
      ['canoe', -16, -8],
      ['cooler', 17, -8],
      ['chair', 6, -12],
      ['tv', 16, 12.6],
    ])
      B.floaters.push([k, x, z]);
  },
};
