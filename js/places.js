// More places: downtown with traffic, a dam that bursts in ten minutes, a sinking ship, a castle moat, a dark garage and a lake with boats.
// Units are metres, the middle of the map is (0, 0), the map reaches 25.6 m in every direction.
import * as THREE from 'three';
import { L, N, fb, clamp, lerp, smooth } from './core.js';
import { G, MAT } from './gfx.js';
import { bush, house, lampPost, rnd } from './props.js';
import { noise, steps, CARS } from './build.js';
import { tr } from './i18n.js';
const COL = [0xe9d3a8, 0xc9d6cf, 0xe6b9a0, 0xd9dcd6, 0xcdbfa6, 0xb9c9dc],
  RF = [0xffffff, 0x9aa5ad, 0xd8a890],
  V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const loop = p => {
  p.loop = true;
  return p;
};

// ---------- DOWNTOWN ----------
export const DOWNTOWN = {
  id: 'downtown',
  name: 'Downtown',
  sub: 'Three water mains burst in the rush hour',
  reward: 1800,
  goal: 0.1,
  time: 'day',
  limit: 540,
  n0: 0,
  abs: [0.62, 0.34, 0.32],
  sc: [0.075, 0.098, 0.09],
  spawn: [9.6, 6.2, 1.02],
  orb: [19, 9, 0, 0],
  intro:
    'Three water mains burst under the crossing. Cars stall and people wade. Close the three valves, unclog the drains and carry anyone who cannot stand to dry ground.',
  build(B) {
    const K = B.K,
      D = [
        [-9, -3.3],
        [9.5, -3.3],
        [-9.5, 3.3],
        [9, 3.3],
        [-3.3, -13],
        [3.3, 13],
        [-3.3, 14],
        [3.3, -14],
      ];
    B.field((x, z) => {
      const ax = Math.abs(x),
        az = Math.abs(z),
        m = az < 4,
        c = ax < 4;
      if (m || c) {
        let d = 9;
        for (const q of D) d = Math.min(d, Math.hypot(x - q[0], z - q[1]));
        return [lerp(-0.24 + Math.min(d, 6) * 0.019, 0.012, smooth(21.5, 25.2, Math.max(m ? ax : 0, c ? az : 0))), MAT.asphalt];
      }
      if (ax < 4.2 || az < 4.2) return [0.05, MAT.concrete];
      if (ax < 7 || az < 7) return [0.05, MAT.paver];
      if (x < 0 && z < 0) {
        const p = Math.hypot(x + 16, z + 16);
        return p < 3.6
          ? [-0.55 + smooth(2.4, 3.6, p) * 0.65, MAT.pool]
          : Math.min(Math.abs(x + z), Math.abs(p - 5.2)) < 0.9
            ? [0.07, MAT.paver]
            : [0.1 + noise(x, z, 6) * 0.28, MAT.grass];
      }
      return [0.06, x > 0 && z > 0 ? MAT.tile : MAT.paver];
    });
    B.each((x, z, k) => {
      if (B.flow.ground[k] < 0.13 && Math.abs(x) < 25.2 && Math.abs(z) < 25.2 && !(x < -7 && z < -7)) B.lv[k] = 0.13;
      if (Math.hypot(x + 16, z + 16) < 3.4) B.lv[k] = -0.04;
    });
    B.mask(0, -25, -7, 25, 7);
    B.mask(0, -7, -25, 7, 25);
    B.mask(0, 7, -25, 25, 25);
    B.mask(0, -25, 7, 7, 25);
    for (const d of D) B.drain(d[0], d[1], 1.35, 0.38);
    B.sewer(-5.6, 5.7);
    B.sewer(5.6, -5.8);
    [
      [-12, -2.6, -11, -5.6, 'a'],
      [11.5, 2.4, 12.5, 5.6, 'b'],
      [-2.4, 11, -5.6, 12.2, 'c'],
    ].forEach(([x, z, vx, vz, id], i) => {
      const s = { x, z, y: B.y(x, z), q: 0.42, jet: 6.2 };
      B.springs.push(s);
      for (let j = 0; j < 14; j++) {
        const a = j * 0.45,
          r = 0.25 + rnd() * 0.5;
        K.add(
          'conc',
          new THREE.IcosahedronGeometry(0.07 + rnd() * 0.12, 0),
          0x55534f,
          x + Math.cos(a) * r,
          B.y(x, z) + 0.03,
          z + Math.sin(a) * r,
          rnd() * 6,
          rnd() * 6
        );
      }
      B.valve(
        vx,
        vz,
        i === 2 ? -Math.PI / 2 : i ? Math.PI : 0,
        'shut off the water main',
        () => {
          s.off = true;
          B.taskDone('main' + id);
        },
        { mark: 'Water main valve', hold: 2 }
      );
      B.tasks.push({ id: 'main' + id, t: ['Close the west water main', 'Close the east water main', 'Close the south water main'][i] });
    });
    // crossing: lanes, zebra, traffic lights
    for (let i = -12; i < 12; i++)
      if (Math.abs(i * 2 + 1) > 6) {
        if (i % 2 === 0) {
          B.line(i * 2, 0, i * 2 + 2.1, 0, 0.13);
          B.line(0, i * 2, 0, i * 2 + 2.1, 0.13);
        }
      }
    for (const s of [-1, 1])
      for (let i = -3; i <= 3; i++) {
        B.line(s * 5.1 - 0.9, i * 1.1, s * 5.1 + 0.9, i * 1.1, 0.5);
        B.line(i * 1.1, s * 5.1 - 0.9, i * 1.1, s * 5.1 + 0.9, 0.5);
      }
    const lens = [0, 1].map(() => [0, 1].map(() => new THREE.MeshBasicMaterial({ color: 0x111111 }))),
      geo = new THREE.SphereGeometry(0.085, 14, 10);
    for (const [x, z, r, ph] of [
      [4.8, 4.8, Math.PI / 2, 0],
      [-4.8, -4.8, -Math.PI / 2, 0],
      [-4.8, 4.8, 0, 1],
      [4.8, -4.8, Math.PI, 1],
    ])
      K.at(x, 0.05, z, r, () => {
        K.cyl('metal', 0.05, 0.06, 3, 0, 1.5, 0, 0x2a3034);
        K.box('gloss', 0.3, 0.86, 0.24, 0, 3.1, 0, 0x15191b, 1, 0.05);
        for (const [j, y] of [
          [0, 3.34],
          [1, 2.86],
        ])
          for (const s of [-1, 1]) {
            const m = new THREE.Mesh(geo, lens[ph][j]),
              p = V3(0, y, s * 0.12).applyMatrix4(K.st.at(-1));
            m.position.copy(p);
            B.g.add(m);
          }
      });
    B.red = [false, true];
    let lt = 0;
    B.live = dt => {
      lt = (lt + dt) % 18;
      B.red[0] = lt > 8;
      B.red[1] = lt < 9 || lt > 17;
      for (const p of [0, 1]) {
        lens[p][0].color.set(B.red[p] ? 0xff2a18 : 0x2a0805).multiplyScalar(B.red[p] ? 4 : 1);
        lens[p][1].color.set(B.red[p] ? 0x05240c : 0x22ff66).multiplyScalar(B.red[p] ? 1 : 3);
      }
    };
    const E = 62,
      P1 = [
        [-E, 2],
        [E, 2],
      ],
      P2 = [
        [E, -2],
        [-E, -2],
      ],
      P3 = [
        [-2, -E],
        [-2, E],
      ],
      P4 = [
        [2, E],
        [2, -E],
      ];
    P1.light = { ph: 0, x: -6.2, z: 2 };
    P2.light = { ph: 0, x: 6.2, z: -2 };
    P3.light = { ph: 1, x: -2, z: -6.2 };
    P4.light = { ph: 1, x: 2, z: 6.2 };
    B.cars = [
      ['sedan', -32, 2, 0, { path: P1, sp: 6 }],
      ['van', -17, 2, 0, { path: P1, sp: 5.4 }],
      ['suv', 30, -2, Math.PI, { path: P2, sp: 6 }],
      ['sedan', 15, -2, Math.PI, { path: P2, sp: 5.6, col: 0xf0b400 }],
      ['sedan', -2, -30, -Math.PI / 2, { path: P3, sp: 5 }],
      ['suv', 2, 22, Math.PI / 2, { path: P4, sp: 5 }],
    ];
    const walk = [
      [
        [-24, 5.6],
        [-7.2, 5.6],
      ],
      [
        [7.2, 5.7],
        [24, 5.7],
      ],
      [
        [-24, -5.7],
        [-7.2, -5.7],
      ],
      [
        [7, -5.6],
        [24, -5.6],
      ],
      [
        [5.8, 7.5],
        [5.8, 24],
      ],
      [
        [-5.8, -24],
        [-5.8, -7.4],
      ],
      [
        [-5.7, 7.5],
        [-5.7, 24],
      ],
      loop([
        [-16, -10.6],
        [-11, -16],
        [-16, -21.2],
        [-21.2, -16],
      ]),
    ];
    B.people = [];
    walk.forEach((p, i) => {
      for (let j = 0; j < (i === 7 ? 3 : 2); j++) {
        const t = rnd(),
          a = p[0],
          b = p[1];
        B.people.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), { path: p }]);
      }
    });
    // buildings with shops
    B.house(16.4, -13.6, 15, 9, 11.3, 0, COL[1], RF[1]);
    B.house(16.6, 14.4, 14, 9, 8.5, Math.PI, 0xffffff, RF[0], true);
    B.house(-16.4, 14.2, 15, 9, 8.5, Math.PI, COL[0], RF[2]);
    for (const [t, x, z, r, w, c] of [
      ['BANK', 12, -9.02, 0, 2.6, '#1f3f63'],
      ['CINEMA', 20.6, -9.02, 0, 3.4, '#8a1420'],
      ['CAFÉ', -13.4, 9.62, Math.PI, 2.6, '#6b3d1a'],
      ['BAKERY', -20.4, 9.62, Math.PI, 3.2, '#8a4b1c'],
      ['HOTEL', 16.6, 9.82, Math.PI, 3, '#17503a'],
    ])
      B.sign(tr(t), x, 2.78, z, r, w, 0.46, c);
    for (const [x, z, w, r, h] of [
      [36, -13, 12, 0, 8.5],
      [36, 14, 12, Math.PI, 5.7],
      [-37, 14, 13, Math.PI, 8.5],
      [-37, -13, 12, 0, 5.7],
      [15, 34, 14, Math.PI, 8.5],
      [-15, 34, 14, Math.PI, 11.3],
      [15, -34, 14, 0, 8.5],
      [-15, -34, 14, 0, 5.7],
      [54, -13, 14, 0, 11.3],
      [54, 14, 14, Math.PI, 8.5],
      [-55, 14, 14, Math.PI, 5.7],
      [-55, -13, 14, 0, 8.5],
    ])
      house(K, w, 8.5, h, x, 0.02, z, r, COL[(rnd() * 6) | 0], RF[(rnd() * 3) | 0], rnd() < 0.3);
    // café terrace, park, street furniture
    for (let i = 0; i < 4; i++) {
      const x = -18.5 + i * 3.1;
      K.cyl('metal', 0.03, 0.03, 0.74, x, 0.43, 8.3, 0x33383b, 12);
      K.cyl('wood', 0.42, 0.42, 0.04, x, 0.82, 8.3, 0xc79257, 26);
      K.cyl('metal', 0.02, 0.02, 2.3, x, 1.2, 8.3, 0xe8ecee, 10);
      K.add('cloth', new THREE.ConeGeometry(1.15, 0.42, 8, 1, true), i % 2 ? 0xf1ede2 : 0xa8323a, x, 2.35, 8.3);
    }
    K.cyl('conc', 0.5, 0.75, 0.8, -16, -0.15, -16, 0xcfcac0, 26);
    B.springs.push({ x: -16, z: -16, y: 0.3, q: 0.02, jet: 4.6, keep: 1 });
    for (const [x, z, h] of [
      [-10, -11, 6.5],
      [-21.8, -10, 7],
      [-10.4, -21.8, 7],
      [-22, -22, 7.5],
      [-22.5, -15.5, 6],
    ])
      B.tree(x, z, h, 1);
    for (const [x, z, r] of [
      [-16, -9.2, 0],
      [-9.3, -16, Math.PI / 2],
    ])
      B.bench(x, z, r);
    for (const [x, z, r] of [
      [8, 5, -Math.PI / 2],
      [-8, -5, Math.PI / 2],
      [20, -5, Math.PI / 2],
      [-20, 5, -Math.PI / 2],
      [5, 18, 0],
      [-5, -18, Math.PI],
    ]) {
      lampPost(K, x, 0.05, z, r);
      B.obst(x - 0.1, z - 0.1, x + 0.1, z + 0.1, 3);
    }
    for (const [x, z] of [
      [9.5, 6.4],
      [-9.5, 6.4],
      [14, -6.3],
      [6.4, 16],
    ])
      B.bin(x, z);
    B.stash(23.8, B.y(23.8, 23.8), 23.8, 250);
    B.plane(0.0, MAT.grass);
    for (const [a, b, c, d] of [
      [25.55, -4, 130, 4],
      [-130, -4, -25.55, 4],
      [-4, 25.55, 4, 130],
      [-4, -130, 4, -25.55],
    ])
      B.strip(a, b, c, d, 0.013, MAT.asphalt);
    B.hills();
    B.forest(44, 62, 95, 0, (x, z) => Math.abs(x) < 9 || Math.abs(z) < 20);
    for (const [k, x, z] of [
      ['bag', -8, 1],
      ['box', 8, 6],
      ['suitcase', -6, 9],
      ['ball', 6.5, -9],
      ['umbrella', 12, 7],
    ])
      B.floaters.push([k, x, z]);
  },
};

// ---------- TEN MINUTES ----------
const DX0 = -7,
  TOP = 3.3,
  LAKE = 2.55;
export const TENMIN = {
  id: 'tenmin',
  name: 'Ten minutes',
  sub: 'The dam will burst in ten minutes',
  reward: 3800,
  goal: 0.12,
  time: 'sunset',
  fuse: 600,
  n0: 0,
  abs: [0.66, 0.38, 0.38],
  sc: [0.08, 0.105, 0.085],
  spawn: [3, 9, 1.2],
  orb: [17, 9, 3, 0],
  intro:
    'The old dam is cracking and will burst in ten minutes. Open the spillway on top and dive for the bottom outlet to empty the lake, patch the cracks to win time, and dry the village. If you make it before the burst, the reward is doubled.',
  build(B) {
    const K = B.K,
      X = DX0;
    B.field((x, z) => {
      const az = Math.abs(z);
      if (x < X) {
        const s = Math.max(smooth(15.8, 21, az), smooth(-21.5, -24.6, x)) * 4.4;
        return [-0.1 + s + noise(x, z, 5) * 0.35 * (1 - smooth(-9.4, -8.2, x)), s > 2.9 ? MAT.grass : MAT.dirt];
      }
      if (z > 11.4 && z < 15.2) return [lerp(-0.9, -1.7, smooth(-7, 25, x)), MAT.concrete];
      const hill = smooth(z > 0 ? 16 : 12, z > 0 ? 22 : 19, az) * 3.4 * (1 + noise(x, z, 9) * 0.8),
        road = Math.abs(z - 0.4 + Math.sin(x * 0.18) * 0.7) < 1.8 && x < 20;
      return [0.02 + noise(x, z, 6) * 0.16 * (road ? 0.25 : 1) + hill + smooth(19.5, 24, x) * 0.9, road ? MAT.paver : MAT.grass];
    });
    B.water(-25.6, -25.6, X - 0.5, 25.6, LAKE);
    B.water(X + 0.5, -11.4, 22, 11, 0.3);
    B.water(X, 11.4, 25.6, 15.2, -1.35);
    B.mask(0, -25, -24, X - 0.7, 24);
    B.mask(0, X + 0.7, -11, 22.6, 10.8);
    B.mask(2, 24.4, 11.4, 25.6, 15.2);
    B.flow.sinkLevel = -1.5;
    // the dam: solid ends, a weak middle that will go, two outlets into the canal
    const W = 1.3,
      wall = (z0, z1, y0, y1, k = K) => {
        if (z1 > z0) k.box('conc', W, y1 - y0, z1 - z0, X, (y0 + y1) / 2, (z0 + z1) / 2, 0xb3ada2, 3);
      },
      E = 21;
    for (const [a, b] of [
      [-E, -4.6],
      [4.2, 11.6],
      [13, 13.6],
      [15, E],
    ]) {
      wall(a, b, -1.8, TOP);
      B.obst(X - W / 2, a, X + W / 2, b, TOP);
    }
    wall(11.6, 13, -1.8, -0.55);
    wall(11.6, 13, 1.1, TOP);
    wall(13.6, 15, -1.8, 1.25);
    B.obst(X - W / 2, 11.6, X + W / 2, 13, -0.55);
    B.obst(X - W / 2, 13.6, X + W / 2, 15, 1.25);
    const weak = new THREE.Group(),
      K2 = new K.constructor();
    K2.col = null;
    wall(-4.6, 4.2, -1, TOP, K2);
    for (let i = 0; i < 9; i++) {
      let y = 0.2 + rnd() * 0.6,
        z = -4.1 + i * 0.98,
        p = [[X + W / 2 + 0.012, y, z]];
      for (let j = 0; j < 6; j++) {
        y += 0.22 + rnd() * 0.3;
        z += (rnd() - 0.5) * 0.7;
        p.push([X + W / 2 + 0.012, Math.min(y, TOP), z]);
      }
      K2.tube('rubber', p, 0.018 + rnd() * 0.014, 0x14110e, 18, 5);
    }
    K2.done(weak);
    B.g.add(weak);
    B.obst(X - W / 2, -4.6, X + W / 2, 4.2, TOP);
    const wc = { x: X, z: -0.2, c: 1, s: 0, hx: W / 2, hz: 4.4, y0: -1, y1: TOP };
    K.col.push(wc);
    K.nc = true;
    for (const [a, b] of [
      [-E, -4.6],
      [4.2, E],
    ])
      K.box('conc', 1.6, 0.14, b - a, X, TOP + 0.02, (a + b) / 2, 0xd3cec4, 2);
    K.nc = false;
    for (const [a, b] of [
      [-E, -4.7],
      [4.3, 5.9],
      [7.4, E],
    ])
      B.rail(X + 0.72, a, X + 0.72, b, TOP + 0.08);
    steps(B, X + W / 2, X + W / 2 + 1.2, 6, 10.8, 0, 17, 0.194, 0.27, -1);
    B.obst(X + 0.65, 5.9, X + 1.85, 6.05, TOP);
    // canal
    for (const z of [11.2, 15.4]) {
      K.box('conc', 32.4, 2.7, 0.34, 9.3, -0.45, z, 0xbdb8ad, 3);
      B.obst(X + 0.65, z - 0.17, 25.6, z + 0.17, 0.9);
    }
    K.box('wood', 1.8, 0.12, 4.8, 4, 0.98, 13.3, 0xb98a55, 1);
    K.box('conc', 1.8, 0.45, 0.9, 4, 0.45, 10.7, 0xc9c4bb, 1);
    K.box('conc', 1.8, 0.22, 0.5, 4, 0.22, 10.1, 0xc9c4bb, 1);
    const up = B.sluice(X - W / 2, 13.6, X + W / 2, 15, 1.25, 3.1, false),
      low = B.sluice(X - W / 2, 11.6, X + W / 2, 13, -0.55, 1.1, false, 0x8d969c, TOP); // the wall goes on above this gate
    B.valve(
      X,
      16.2,
      Math.PI / 2,
      'open the spillway',
      () => {
        up.move(1 / 4);
        B.taskDone('up');
      },
      { y: TOP + 0.1, mark: 'Spillway crank', hold: 2.4, col: 0xe0a100, msg: 'The spillway is open, the lake is dropping' }
    );
    B.valve(
      X - 2.2,
      10.2,
      -Math.PI / 2,
      'open the bottom outlet',
      () => {
        low.move(1 / 5);
        B.taskDone('low');
      },
      { mark: 'Bottom outlet (dive)', hold: 2.6, col: 0xe0a100, msg: 'The bottom outlet is open' }
    );
    B.tasks.push({ id: 'up', t: 'Open the spillway on the dam' }, { id: 'low', t: 'Dive and open the bottom outlet' });
    // cracks appear one after another; every patched one wins half a minute
    const cr = [
      [-3.4, 1.1],
      [2.6, 0.8],
      [-0.6, 1.5],
      [3.6, 1.7],
      [-2.2, 0.6],
      [1.2, 1.2],
    ].map(([z, y]) => {
      const j = { x: X + W / 2 + 0.05, y, z, vx: 3.4, vy: 0.6, vz: 0, q: 0.1, on: false, r: 0.016, w: 0.08 };
      B.jets.push(j);
      const it = {
        p: V3(X + W / 2 + 0.1, y, z),
        r: 2.4,
        mark: 'Crack in the dam',
        label: 'patch the crack',
        hold: 2,
        gone: () => !j.on || B.blown,
        kind: 'leak',
        fn: () => {
          j.on = false;
          B.fuse += 30;
          it.plate.visible = true;
        },
      };
      const k = new K.constructor(),
        g = new THREE.Group();
      k.col = null;
      k.box('metal', 0.05, 0.6, 0.6, 0, 0, 0, 0x7f8a92, 1, 0.02);
      for (const a of [-0.24, 0.24]) for (const b of [-0.24, 0.24]) k.cyl('metal', 0.03, 0.03, 0.04, 0.035, a, b, 0xc9ced2, 10, 0, Math.PI / 2);
      k.done(g);
      g.position.set(X + W / 2 + 0.02, y, z);
      g.visible = false;
      B.g.add(g);
      it.plate = g;
      B.items.push(it);
      return j;
    });
    const beac = [-4.9, 4.5].map(z => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff3010 }));
      m.position.set(X, TOP + 1.35, z);
      K.cyl('metal', 0.03, 0.03, 1.2, X, TOP + 0.65, z, 0x33383b, 10);
      B.g.add(m);
      return m;
    });
    let t = 0,
      n = 0,
      q = 0;
    B.live = dt => {
      t += dt;
      for (const m of beac) m.material.color.setRGB(Math.sin(t * 7) > 0 ? 9 : 0.6, 0.3, 0.1);
      if (B.blown) return;
      if ((q -= dt) < 0) {
        q = 55;
        if (n < cr.length) {
          if (!cr[n].on) {
            cr[n].on = true;
          }
          n++;
        } else for (const c of cr) if (!c.on && Math.random() < 0.3) c.on = true;
      }
      if (B.fuse < 25 && Math.random() < dt * 14)
        B.spray.bit(
          X + W / 2 + 0.1,
          1 + Math.random() * 2.2,
          -4 + Math.random() * 8,
          0.04 + Math.random() * 0.08,
          1 + Math.random() * 2,
          Math.random(),
          Math.random() - 0.5,
          0x9d988e
        );
    };
    B.burst = () => {
      weak.visible = false;
      for (const c of cr) c.on = false;
      const i = K.col.indexOf(wc);
      if (i >= 0) K.col.splice(i, 1);
      B.sol?.del(wc);
      const a = v => Math.round((v / L + 0.5) * N);
      B.rect(X - W / 2, -4.6, X + W / 2, 4.2, (k, x, z) => {
        B.flow.obst[k] = -99;
        B.flow.ground[k] = Math.max(B.flow.ground[k], -0.1 + 0.35 * Math.abs(Math.sin(z * 2.7 + x)));
      });
      B.flow.touch(a(X - W) - 2, a(-5) - 2, a(X + W) + 2, a(4.6) + 2);
      for (let j = 0; j < 160; j++)
        B.spray.bit(
          X + Math.random(),
          0.5 + Math.random() * 2.7,
          -4.4 + Math.random() * 8.4,
          0.08 + Math.random() * 0.22,
          3 + Math.random() * 6,
          1 + Math.random() * 4,
          (Math.random() - 0.5) * 3,
          Math.random() < 0.5 ? 0x9d988e : 0x7c776e
        );
      for (let j = 0; j < 90; j++)
        B.spray.add(
          1,
          X + 1 + Math.random() * 2,
          0.5 + Math.random() * 2,
          -4 + Math.random() * 8,
          0.5 + Math.random() * 0.8,
          4,
          1.5,
          Math.random() - 0.5,
          2.4
        );
      for (let j = -4; j <= 4; j++) B.flow.splat(X + 1, j, 1.2, 0.3, 5.5, 0, 0.7);
    };
    // village
    [
      [3.4, -7, 8.5, 6.4, 2.9, 0],
      [14, -7, 8.8, 6.4, 5.7, 3],
      [13.4, 7, 8.5, 6, 2.9, 2],
    ].forEach(([x, z, w, d, h, c], i) => B.house(x, z, w, d, h, z > 0 ? Math.PI : 0, COL[c], RF[i % 3], i === 1));
    for (const [x, z, r] of [
      [34, -8, -Math.PI / 2],
      [35, 5, -Math.PI / 2],
    ])
      house(K, 10, 8, 5.7, x, 1, z, r, COL[(rnd() * 4) | 0]);
    for (const [x, z] of [
      [-1, 3.2],
      [8, 3.1],
      [17, 3],
    ])
      lampPost(K, x, B.y(x, z), z, Math.PI / 2);
    for (const [x, z] of [
      [-3, -1.4],
      [6, -1.5],
      [16.5, -1.4],
      [4, 6],
    ])
      B.drain(x, z, 1.4, 0.4);
    B.sewer(-3, 8.6);
    B.bench(5.4, 3.4, Math.PI);
    B.bin(6.8, 3.4);
    for (const [x, z, h] of [
      [-3.4, -9.6, 6],
      [8.9, -9.8, 6.5],
      [20, -9.6, 7],
      [19.8, 9, 6],
      [0, 19, 8],
      [11, 20, 8],
      [21, 19, 8],
      [-14, 21, 8],
      [-20, -20, 8],
      [4, -18, 8],
      [15, -18, 7.5],
      [-3, -17.6, 7.5],
    ])
      B.tree(x, z, h, 0.9);
    B.cars = [
      ['suv', 1, 1, 0.1, {}],
      ['sedan', 10.6, 0.2, 3.2, {}],
    ];
    B.people = [
      [
        2,
        2.6,
        {
          path: [
            [-3, 2.4],
            [18, 2.6],
          ],
        },
      ],
      [
        8,
        -2.2,
        {
          path: [
            [-2, -2.6],
            [18, -2.6],
          ],
        },
      ],
      [
        12,
        2.8,
        {
          path: [
            [-3, 2.4],
            [18, 2.6],
          ],
        },
      ],
      [17, 3.6, {}],
      [
        -1,
        -2.6,
        {
          path: [
            [-2, -2.6],
            [18, -2.6],
          ],
        },
      ],
      [6.2, 4.2, { kid: true }],
    ];
    B.bags = 20;
    B.bars = 4;
    B.stash(X, TOP + 0.1, -19, 300);
    B.plane(1.0, MAT.grass);
    B.hills(1);
    B.forest(80, 33, 85, 1, (x, z) => x < 0 && Math.abs(z) < 30 && x > -40);
    for (const [k, x, z] of [
      ['barrel', 2, 4],
      ['log', -14, 3],
      ['box', 9, 4],
      ['chair', 0, -2],
      ['canoe', -13, -4],
    ])
      B.floaters.push([k, x, z]);
  },
};

// ---------- SINKING SHIP ----------
const HW = x => (x > 9 ? 5.6 * Math.sqrt(Math.max(0, 1 - ((x - 9) / 12) ** 2)) : x < -17 ? 5.6 * (1 - 0.12 * ((-17 - x) / 3)) : 5.6),
  RIM = 1.75,
  HOLD = -2.3;
export const SHIP = {
  id: 'ship',
  name: 'Sinking ship',
  sub: 'Three holes in the hull, open sea around',
  reward: 2600,
  goal: 0.07,
  time: 'storm',
  limit: 660,
  n0: 0,
  abs: [0.42, 0.13, 0.1],
  sc: [0.012, 0.034, 0.042],
  spawn: [-14.4, 3.6, -1.5],
  orb: [27, 9, 0, 0],
  intro:
    'The ship has three holes in the hull and the sea pours into the hold. Go down the stairs, weld the holes, clean the three bilge pumps and pour the rest overboard.',
  build(B) {
    const K = B.K,
      ins = (x, z, o = 0) => x > -20 && x < 21 && Math.abs(z) < HW(x) - o;
    B.field((x, z) => {
      if (!ins(x, z)) return [-4.4 + noise(x, z, 7) * 0.8, MAT.sand];
      if (x > -12.4 && x < 10.4) return [ins(x, z, 0.5) ? HOLD : 0.85, MAT.concrete];
      return [0.85, MAT.wood];
    });
    B.each((x, z, k) => {
      if (ins(x, z) && !ins(x, z, 0.42)) B.flow.obst[k] = RIM;
      if (!ins(x, z)) B.lv[k] = 0;
      else if (x > -12.4 && x < 10.4 && ins(x, z, 0.5)) {
        B.lv[k] = -0.6;
        B.flow.md[k * 4] = 255;
      }
    });
    B.mask(1, -25.6, -25.6, 25.6, -24.2);
    B.mask(1, -25.6, 24.2, 25.6, 25.6);
    B.mask(1, -25.6, -25.6, -24.2, 25.6);
    B.mask(1, 24.2, -25.6, 25.6, 25.6);
    B.flow.srcLevel = 0;
    // plating of the hull, outside and inside, follows the outline
    const KI = new K.constructor();
    KI.col = null;
    const out = [];
    for (let i = 0; i <= 90; i++) {
      const x = lerp(-20, 21, Math.pow(i / 90, 0.8));
      out.push([x, HW(x)]);
    }
    const band = (off, y0, y1, col, mat, flip, a = -99, b = 99) => {
      for (const s of [-1, 1]) {
        const p = [],
          ix = [],
          u = [];
        let l = 0;
        out
          .filter(q => q[0] >= a && q[0] <= b)
          .forEach(([x, w], i, A) => {
            const z = s * Math.max(0, w - off);
            if (i) l += Math.hypot(x - A[i - 1][0], w - A[i - 1][1]);
            p.push(x, y0, z, x, y1, z);
            u.push(l / 2, y0 / 2, l / 2, y1 / 2);
            if (i) {
              const c = i * 2;
              s > 0 !== flip ? ix.push(c - 2, c, c - 1, c - 1, c, c + 1) : ix.push(c - 2, c - 1, c, c - 1, c + 1, c);
            }
          });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
        g.setIndex(ix);
        g.computeVertexNormals();
        (flip ? KI : K).add(mat, g, col);
      }
    };
    band(-0.06, -4.2, 0.28, 0x8e1f1a, 'paint', false);
    band(-0.065, 0.28, 0.46, 0xf1ede2, 'paint', false);
    band(-0.06, 0.46, RIM + 0.06, 0x17324a, 'paint', false);
    band(0.44, HOLD - 0.1, RIM + 0.06, 0x7d858b, 'paint', true);
    band(0.44, 0.85, RIM + 0.06, 0xe8e5dc, 'paint', true);
    {
      const ig = new THREE.Group();
      KI.done(ig, false);
      B.g.add(ig);
    }
    K.box('paint', 0.1, 6, 10.6, -20.05, -1.2, 0, 0x17324a, 1);
    K.box('paint', 0.1, 0.92, 9.9, -19.52, 1.3, 0, 0xe8e5dc, 1);
    for (const s of [-1, 1])
      K.tube(
        'wood',
        out.filter((q, i) => i % 6 === 0 || i === 90).map(([x, w]) => [x, RIM + 0.09, s * Math.max(0.02, w - 0.19)]),
        0.1,
        0x9c6a3c,
        140,
        8
      );
    K.box('wood', 0.26, 0.2, 10.6, -19.8, RIM + 0.09, 0, 0x9c6a3c, 1);
    B.obst(-20.1, -5.4, -19.5, 5.4, RIM);
    for (const x of [-12.4, 10.4]) K.box('paint', 0.1, 3.15, 10.4, x + (x < 0 ? -0.02 : 0.02), HOLD + 1.55, 0, 0x6d757b, 1);
    K.nc = true;
    for (let i = 0; i < 12; i++)
      for (const s of [-1, 1]) {
        const x = -11.5 + i * 1.95,
          z = s * (Math.min(HW(x), 5.6) - 0.5);
        K.box('paint', 0.12, 3.9, 0.16, x, -0.35, z, 0x5d656a, 1);
      }
    K.nc = false;
    // bulkhead with an opening, stairs, bridge
    for (const [a, b] of [
      [-5.2, -1.4],
      [1.4, 5.2],
    ]) {
      K.box('paint', 0.16, 3, b - a, -1.2, HOLD + 1.5, (a + b) / 2, 0x8a9298, 1);
      B.obst(-1.3, a, -1.1, b, HOLD + 3);
    }
    steps(B, -12.35, -11.1, -4.9, -0.7, HOLD, 16, 0.197, 0.26, -1, 'paint', 0xb0a24a);
    B.rail(-12.45, -0.6, -12.45, 5, 0.85);
    B.rail(10.45, -4.4, 10.45, 4.4, 0.85);
    B.rail(-11, -4.8, -11, -1.8, 0.85 - 1.6, 1.9);
    K.box('paint', 4.2, 2.7, 6.4, -17, 2.2, 0, 0xf1ede2, 1);
    K.box('paint', 4.8, 0.14, 7.2, -17, 3.62, 0, 0x17324a, 1);
    K.nc = true;
    for (let i = 0; i < 5; i++) K.box('glass', 0.06, 0.8, 1.05, -14.88, 2.65, -2.4 + i * 1.2, 0x1c2c34);
    for (const s of [-1, 1]) for (const x of [-18.2, -16.6]) K.cyl('glass', 0.26, 0.26, 0.06, x, 2.3, s * 3.21, 0x1c2c34, 24, Math.PI / 2);
    K.box('wood', 0.07, 1.9, 0.85, -14.87, 1.8, 0, 0x7a4a2a, 1);
    K.nc = false;
    B.obst(-19.1, -3.2, -14.9, 3.2, 3.6);
    K.cyl('paint', 0.5, 0.6, 2.2, -17.6, 4.7, 0, 0xc4161c, 24);
    K.cyl('paint', 0.52, 0.52, 0.4, -17.6, 5.4, 0, 0x15181a, 24);
    K.cyl('metal', 0.04, 0.06, 4.2, -15.6, 5.6, 0, 0xd8dcdf, 10);
    K.cyl('metal', 0.07, 0.1, 3.4, 14.5, 2.5, 0, 0xd8dcdf, 12);
    for (const s of [-1, 1])
      K.tube(
        'metal',
        [
          [14.5, 4.1, 0],
          [17.4, 2.2, s * 2.6],
        ],
        0.012,
        0x33383b,
        3,
        5
      );
    // holes in the hull; a welded plate closes them
    const holes = [
      [-8, 1],
      [2.6, -1],
      [7.4, 1],
    ].map(([x, s], i) => {
      const w = HW(x),
        z0 = s > 0 ? w - 0.62 : -w - 0.12,
        z1 = s > 0 ? w + 0.12 : -w + 0.62,
        a = v => Math.round((v / L + 0.5) * N);
      B.rect(x - 0.6, z0, x + 0.6, z1, k => {
        if (B.flow.obst[k] > -50) B.flow.obst[k] = -1.35;
        B.flow.ground[k] = Math.min(B.flow.ground[k], -1.35);
      });
      const g = new THREE.Group(),
        k = new K.constructor();
      k.col = null;
      k.box('metal', 1.5, 1.7, 0.07, 0, 0, 0, 0x9aa3aa, 1, 0.02);
      for (let j = -3; j <= 3; j++)
        for (const y of [-0.76, 0.76]) k.cyl('metal', 0.03, 0.03, 0.04, j * 0.22, y, -s * 0.05, 0xd8dde0, 10, Math.PI / 2);
      k.done(g);
      g.position.set(x, -0.75, s * (w - 0.5));
      g.visible = false;
      B.g.add(g);
      const jag = new K.constructor();
      jag.col = null;
      for (let j = 0; j < 11; j++) {
        const t = (j / 11) * 6.283;
        jag.add(
          'metal',
          new THREE.ConeGeometry(0.12, 0.42, 3),
          0x3c3330,
          x + Math.cos(t) * 0.62,
          -0.72 + Math.sin(t) * 0.6,
          s * (w - 0.52),
          0.6 * s,
          0,
          t + 1.57 + 3.14
        );
      }
      jag.add('rubber', new THREE.CircleGeometry(0.6, 20), 0x04080a, x, -0.72, s * (w - 0.455), 0, s > 0 ? Math.PI : 0);
      const jg = new THREE.Group();
      jag.done(jg);
      B.g.add(jg);
      const it = {
        p: V3(x, -0.7, s * (w - 0.6)),
        r: 2.3,
        mark: 'Hole in the hull',
        label: 'weld the hole',
        hold: 3,
        done: false,
        gone: () => it.done,
        kind: 'leak',
        msg: 'The hole is welded',
        fn: () => {
          it.done = true;
          g.visible = true;
          jg.visible = false;
          B.rect(x - 0.7, z0, x + 0.7, z1, (q, X, Z) => {
            if (Math.abs(Z) > HW(X) - 0.5 && Math.abs(Z) < HW(X) + 0.1) B.flow.obst[q] = RIM;
          });
          B.flow.touch(a(x - 0.8), a(z0) - 1, a(x + 0.8), a(z1) + 1);
          B.taskDone('hole' + i);
        },
      };
      B.items.push(it);
      B.tasks.push({ id: 'hole' + i, t: ['Weld the hole at the stern', 'Weld the hole on the left side', 'Weld the hole at the bow'][i] });
      return it;
    });
    B.live = dt => {
      const w = {};
      for (const h of holes)
        if (!h.done && Math.random() < dt * 30) {
          B.flow.sample(h.p.x, h.p.z * 0.9, w);
          const s = Math.sign(h.p.z);
          for (let i = 0; i < 3; i++)
            B.spray.add(
              0,
              h.p.x + (Math.random() - 0.5),
              Math.max(w.y, -1) + 0.1 + Math.random() * 0.2,
              h.p.z,
              0.01 + Math.random() * 0.016,
              (Math.random() - 0.5) * 1.4,
              Math.random() * 1.6,
              -s * (1.4 + Math.random() * 1.6),
              2
            );
        }
    };
    for (const [x, z] of [
      [-8.6, -2],
      [3.2, 1.6],
      [8.2, -1.4],
    ]) {
      const d = B.drain(x, z, 1.3, 0.42);
      B.items.at(-1).mark = 'Bilge pump';
      B.items.at(-1).label = 'clean the bilge pump';
    }
    B.jets.push({ x: -13.2, y: 1.5, z: 5.75, vx: 0, vy: 0.5, vz: 2.6, q: 0, on: true, r: 0.02, w: 0.1 });
    // cargo
    for (const [x, z, c, r] of [
      [6.4, -3.2, 0x2f6fb5, 0],
      [-5.4, 3.0, 0xc4612b, 0.05],
    ]) {
      K.at(x, HOLD, z, r, () => {
        K.box('paint', 4.4, 2.1, 2, 0, 1.05, 0, c, 1);
        K.nc = true;
        for (let i = 0; i < 14; i++) for (const s of [-1, 1]) K.box('paint', 0.12, 1.9, 0.05, -2 + i * 0.31, 1.05, s * 1.01, c, 1);
        K.nc = false;
      });
      B.obstR(x, z, 2.2, 1, r, HOLD + 2.1);
    }
    B.sewers.push({ x: -13.4, z: 8.4 });
    for (const s of [-1, 1]) {
      K.cyl('metal', 0.12, 0.14, 0.5, 13, 1.1, s * 2, 0x33383b, 18);
      K.add('gloss', new THREE.TorusGeometry(0.34, 0.09, 14, 30), 0xe0461c, -14.84, 2.1, s * 2.6, 0, Math.PI / 2);
    }
    // swimming ladder so nobody is stuck in the sea
    for (let i = 0; i < 9; i++) {
      K.box('wood', 1.2, 0.08, 0.42, -9.4 - i * 0.0, -0.62 + i * 0.28, 5.95 + (8 - i) * 0.34, 0xb98a55, 1);
      B.obst(-10, 5.75 + (8 - i) * 0.34, -8.8, 6.15 + (8 - i) * 0.34, -0.58 + i * 0.28);
    }
    B.bags = 6;
    B.sponges = 2;
    B.stash(18.6, 0.9, 0, 300);
    B.people = [
      [-13.2, 4.2, {}],
      [
        12.6,
        1.4,
        {
          path: [
            [11.4, -2],
            [14, 2],
          ],
        },
      ],
      [5.8, -3.1, { stuck: true }],
    ];
    B.sea(0);
    for (const [k, x, z] of [
      ['barrel', -4, -2],
      ['box', 0, 2],
      ['pallet', 5, 1.8],
      ['ring', -10, 1],
      ['drum', 8, 2],
      ['suitcase', -7, -3],
    ])
      B.floaters.push([k, x, z]);
  },
};

// ---------- CASTLE ----------
export const CASTLE = {
  id: 'castle',
  name: 'Castle moat',
  sub: 'Drain the moat and find the treasure',
  reward: 1700,
  goal: 0.08,
  time: 'sunset',
  limit: 560,
  n0: 0,
  abs: [0.74, 0.4, 0.46],
  sc: [0.085, 0.11, 0.07],
  spawn: [0, 21.5, 0],
  orb: [27, 13, 0, 0],
  intro:
    'There is a treasure at the bottom of the moat. Lower the sluice that lets the river in, raise the one that lets the water out, and clean two old drains.',
  build(B) {
    const K = B.K,
      C = Math.max,
      STONE = 0xf2ead8;
    B.field((x, z) => {
      const m = C(Math.abs(x), Math.abs(z));
      if (Math.abs(x) < 2 && z < -16) return [-1.5, MAT.sand];
      if (x > 16.2 && z > 5.6 && z < 8.4) return [lerp(-2.25, -2.6, smooth(17, 25, x)), MAT.concrete];
      if (m > 11.6 && m < 16.9) return [lerp(-2.2, 0.12, C(smooth(15.7, 16.9, m), smooth(12.4, 11.6, m))) + noise(x, z, 4) * 0.14, MAT.sand];
      if (m <= 11.6)
        return [0.25, (Math.abs(x) < 1.6 && z > 0) || Math.hypot(x, z - 3) < 3.4 ? MAT.paver : noise(x, z, 5) > 0.1 ? MAT.dirt : MAT.grass];
      return [0.14 + noise(x, z, 7) * 0.5 * smooth(17, 20, m), Math.abs(x) < 1.7 && z > 16 ? MAT.paver : MAT.grass];
    });
    B.each((x, z, k) => {
      const m = C(Math.abs(x), Math.abs(z));
      if (m > 11.6 && m < 17.4 && B.flow.ground[k] < -0.22) B.lv[k] = -0.22;
      if (Math.abs(x) < 2 && z < -16) B.lv[k] = -0.12;
      if (x > 17.9 && z > 5.6 && z < 8.4) B.lv[k] = -2.3;
      if (m > 11.7 && m < 16.8 && !(x > 16.2 && z > 5.6 && z < 8.4)) B.flow.md[k * 4] = 255;
    });
    B.mask(1, -2, -25.6, 2, -24.4);
    B.mask(2, 24.4, 5.6, 25.6, 8.4);
    B.flow.srcLevel = -0.12;
    B.flow.sinkLevel = -2.45;
    // sluices
    for (const s of [-1, 1]) {
      K.box('conc', 0.5, 2.4, 1, s * 2.2, -0.35, -18, 0xa39a88, 2);
      B.obst(s * 2.2 - 0.3, -18.5, s * 2.2 + 0.3, -17.5, 0.85);
      K.box('conc', 9.4, 2.9, 0.3, 21, -1.25, 7 + s * 1.55, 0xa39a88, 2);
      B.obst(16.4, 7 + s * 1.55 - 0.15, 25.6, 7 + s * 1.55 + 0.15, 0.2);
    }
    const inn = B.sluice(-2, -18.15, 2, -17.85, -1.6, 0.5, true, 0x6b4a2c),
      outg = B.sluice(17.3, 5.6, 17.6, 8.4, -2.6, 0.4, false, 0x6b4a2c);
    B.valve(
      3.2,
      -18,
      -Math.PI / 2,
      'lower the sluice',
      () => {
        inn.move(-1 / 3);
        B.flow.srcOn = 1;
        B.taskDone('in');
      },
      { mark: 'River sluice', hold: 2.2, col: 0x8a5a30, msg: 'The river is cut off' }
    );
    B.valve(
      17.4,
      9.6,
      Math.PI,
      'raise the sluice',
      () => {
        outg.move(1 / 4);
        B.taskDone('out');
      },
      { mark: 'Outflow sluice', hold: 2.2, col: 0x8a5a30, msg: 'The moat is emptying' }
    );
    B.tasks.push({ id: 'in', t: 'Lower the river sluice' }, { id: 'out', t: 'Raise the outflow sluice' });
    // walls with battlements, towers, gate, keep
    const seg = (x0, z0, x1, z1, h = 4.4) => {
      K.box('stone', x1 - x0, h + 2.4, z1 - z0, (x0 + x1) / 2, h / 2 - 1.2, (z0 + z1) / 2, STONE, 2.4);
      B.obst(x0, z0, x1, z1, h);
      K.nc = true;
      const ax = x1 - x0 > z1 - z0,
        l = ax ? x1 - x0 : z1 - z0,
        n = Math.floor(l / 1.3);
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) / n) * l;
        for (const s of [-1, 1])
          ax
            ? K.box('stone', 0.62, 0.62, 0.26, x0 + t, h + 0.3, s < 0 ? z0 + 0.13 : z1 - 0.13, STONE, 2.4)
            : K.box('stone', 0.26, 0.62, 0.62, s < 0 ? x0 + 0.13 : x1 - 0.13, h + 0.3, z0 + t, STONE, 2.4);
      }
      K.nc = false;
    };
    const q = 11.2,
      t = 0.9;
    seg(-q, -q, q, -q + t);
    seg(-q, -q + t, -q + t, q - t);
    seg(q - t, -q + t, q, q - t);
    seg(-q, q - t, -1.7, q);
    seg(1.7, q - t, q, q);
    K.box('stone', 3.4, 1.5, t, 0, 3.65, q - t / 2, STONE, 2.4);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const x = a * (q - 0.3),
          z = b * (q - 0.3);
        K.drum('stone', 2, 2.25, 9, x, 2.6, z, STONE, 2.4, 34);
        B.obstR(x, z, 1.9, 1.9, 0, 7);
        K.add('roof', new THREE.ConeGeometry(2.5, 3.4, 30), 0x8a94a8, x, 8.7, z);
        K.nc = true;
        for (let i = 0; i < 4; i++)
          K.box('rubber', 0.14, 0.9, 0.14, x + Math.cos(i * 1.57 + 0.6) * 2.02, 3.8, z + Math.sin(i * 1.57 + 0.6) * 2.02, 0x07090a);
        K.cyl('metal', 0.03, 0.03, 1.6, x, 11, z, 0x33383b, 8);
        K.box('cloth', 0.9, 0.5, 0.02, x + 0.46, 11.5, z, a * b > 0 ? 0xb3161d : 0xe0a100);
        K.nc = false;
      }
    K.box('stone', 7.4, 9.4, 6.4, -2.4, 4.6, -5.4, STONE, 2.4);
    B.obst(-6.1, -8.6, 1.3, -2.2, 9);
    K.nc = true;
    for (let i = 0; i < 6; i++)
      for (const s of [-1, 1]) {
        K.box('stone', 0.7, 0.7, 0.3, -5.7 + i * 1.32, 9.65, -5.4 + s * 3.05, STONE, 2.4);
      }
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 2; j++) {
        K.box('conc', 0.95, 1.6, 0.1, -4.6 + i * 2.2, 3.6 + j * 3, -2.18, 0xd8d0bd, 1);
        K.box('glass', 0.7, 1.35, 0.12, -4.6 + i * 2.2, 3.6 + j * 3, -2.17, 0x24343c);
      }
    K.box('wood', 1.4, 2.3, 0.14, -2.4, 1.4, -2.16, 0x5a3a22, 1);
    K.nc = false;
    B.house(6.2, -5.2, 5.2, 5, 2.9, 0, COL[4], RF[0]);
    K.drum('stone', 0.9, 0.95, 0.8, 5.6, 0.6, 3, STONE, 1.4, 28);
    K.cyl('rubber', 0.72, 0.72, 0.02, 5.6, 1.01, 3, 0x05090b, 24);
    for (const s of [-1, 1]) K.box('wood', 0.1, 1.8, 0.1, 5.6 + s * 0.8, 1.8, 3, 0x7a4f2c);
    K.box('wood', 2, 0.1, 0.1, 5.6, 2.7, 3, 0x7a4f2c);
    // wooden bridge
    K.box('wood', 3.2, 0.16, 6.8, 0, 0.12, 14.2, 0x9c6a3c, 1);
    for (const s of [-1, 1]) {
      B.rail(s * 1.55, 11.2, s * 1.55, 17.4, 0.2, 0.95, 0x6b4a2c);
      for (const z of [12.6, 14.4, 16]) {
        K.cyl('wood', 0.14, 0.16, 2.6, s * 1.3, -1.1, z, 0x7a4f2c, 12);
        B.obst(s * 1.3 - 0.15, z - 0.15, s * 1.3 + 0.15, z + 0.15, -0.05);
      }
    }
    for (const [x, z] of [
      [-14.2, 8],
      [14.2, -9],
    ])
      B.drain(x, z, 1.6, 0.42);
    B.sewer(-7, 20.5);
    B.stash(-14.2, B.y(-14.2, -13.8), -13.8, 900);
    B.stash(7.8, 0.25, 8, 150);
    B.bags = 10;
    B.people = [
      [
        0,
        19,
        {
          path: [
            [0, 23],
            [0, 9],
            [3, 4],
            [-3, 6],
          ],
        },
      ],
      [
        1,
        14,
        {
          path: [
            [0.6, 23],
            [0.6, 9],
          ],
        },
      ],
      [
        -5,
        6,
        {
          path: loop([
            [-7, 7],
            [7, 7],
            [8, 0],
            [2.4, 1],
            [-7.5, 0],
          ]),
        },
      ],
      [
        6,
        7,
        {
          path: loop([
            [-7, 7],
            [7, 7],
            [8, 0],
            [2.4, 1],
            [-7.5, 0],
          ]),
        },
      ],
      [-6, 20, { kid: true }],
    ];
    for (const [x, z, h] of [
      [-21, 12, 7],
      [-22, -6, 8],
      [22, -12, 8],
      [21.5, 15, 7],
      [8, 21.5, 6.5],
      [-14, 22, 7],
      [-12, -22, 8],
      [12, -21.5, 7.5],
    ])
      B.tree(x, z, h, 1);
    for (let i = 0; i < 6; i++) bush(K, -19 + i * 7.4, B.y(-19 + i * 7.4, 18.6), 18.6 + (i % 2), 0.55);
    B.plane(0.25, MAT.grass);
    B.hills(0.25);
    B.forest(80, 33, 85, 0.25, (x, z) => (Math.abs(x) < 5 && z < 0) || (Math.abs(x) < 4 && z > 0));
    B.strip(-1.7, 25.5, 1.7, 90, 0.256, MAT.paver);
    for (const [k, x, z] of [
      ['log', -14, 0],
      ['barrel', 13, 13],
      ['canoe', 14, 2],
      ['plank', -13, 13],
      ['duck', 3, -14],
    ])
      B.floaters.push([k, x, z]);
  },
};

// ---------- GARAGE ----------
const FL = -3.1,
  CE = -0.42;
export const GARAGE = {
  id: 'garage',
  name: 'Underground garage',
  sub: 'No light, water runs down the ramp',
  reward: 2000,
  goal: 0.06,
  time: 'night',
  limit: 600,
  n0: 3,
  calm: true,
  torch: true,
  abs: [0.55, 0.26, 0.24],
  sc: [0.03, 0.05, 0.046],
  spawn: [10, 21.4, 0],
  orb: [16, 6, 6, 17],
  intro:
    'The power is out and the garage is filling up. Take the flashlight (L), unclog the drain at the top of the ramp, start the generator, repair the pipes and pump the water out.',
  build(B) {
    const K = B.K,
      x0 = -18,
      x1 = 18,
      z0 = -10.5,
      z1 = 9.5,
      R0 = 8,
      R1 = 12.4;
    B.field((x, z) => {
      if (x > x0 && x < x1 && z > z0 && z < z1) return [FL, MAT.concrete];
      if (x > R0 && x < R1 && z >= z1 && z < 20.6)
        return [lerp(FL, 0.0, smooth(0, 1, (z - z1) / 11) * 0.35 + ((z - z1) / 11.1) * 0.65), MAT.concrete];
      if (z > 20.6 && z < 25.4) return [z > 24.9 ? 0.02 : -0.1, MAT.asphalt];
      if (Math.abs(x) < 24 && z > -14) return [0.03, MAT.paver];
      return [0.05 + noise(x, z, 6) * 0.3, MAT.grass];
    });
    B.water(x0, z0, x1, z1 + 5, -1.75);
    B.mask(0, x0 + 0.2, z0 + 0.2, x1 - 0.2, z1 - 0.1);
    const sp = { x: 10.2, z: 24, y: -0.1, q: 0.34 };
    B.springs.push(sp);
    // slab over the garage is the square above; walls and ramp
    for (const [a, b, c, d] of [
      [x0 - 0.3, z0 - 0.3, x1 + 0.3, z1],
      [x0 - 0.3, z1, R0, z1 + 0.3],
      [R1, z1, x1 + 0.3, z1 + 0.3],
    ])
      K.box('conc', c - a, 0.44, d - b, (a + c) / 2, CE + 0.24, (b + d) / 2, 0xb7b2a8, 3);
    const wl = (a, b, c, d, col = 0xd8d5cc) => {
      K.box('conc', c - a, CE - FL + 0.1, d - b, (a + c) / 2, (CE + FL) / 2, (b + d) / 2, col, 3);
      K.nc = true;
      K.box('paint', c - a + (d - b > c - a ? 0.02 : 0), 0.45, d - b + (d - b > c - a ? 0 : 0.02), (a + c) / 2, FL + 1.1, (b + d) / 2, 0xe0a100, 1);
      K.nc = false;
    };
    wl(x0 - 0.1, z0 - 0.12, x1 + 0.1, z0);
    wl(x0 - 0.12, z0, x0, z1);
    wl(x1, z0, x1 + 0.12, z1);
    wl(x0, z1, R0, z1 + 0.12);
    wl(R1, z1, x1, z1 + 0.12);
    for (const x of [R0 - 0.06, R1 + 0.06]) {
      K.box('conc', 0.14, 3.4, 11.4, x, -1.5, 15.2, 0xb7b2a8, 3);
      K.nc = true;
      K.nc = false;
      B.rail(x, 9.8, x, 20.6, 0.03);
    }
    B.rail(R0, 9.75, R1, 9.75, 0.03);
    for (let i = -2; i <= 2; i++)
      for (const z of [-4.2, 3.4]) {
        const x = i * 6.6;
        K.box('conc', 0.6, CE - FL, 0.6, x, (CE + FL) / 2, z, 0xc9c5bb, 2);
        K.nc = true;
        K.box('paint', 0.62, 0.9, 0.62, x, FL + 0.55, z, 0x15181a, 1);
        for (let j = 0; j < 3; j++) K.box('paint', 0.63, 0.13, 0.63, x, FL + 0.28 + j * 0.28, z, 0xe0a100, 1);
        K.nc = false;
        B.obst(x - 0.3, z - 0.3, x + 0.3, z + 0.3, CE);
      }
    for (let i = -6; i <= 6; i++) {
      B.line(i * 2.75, -10.3, i * 2.75, -5.6, 0.1, 0xe8d9a0);
      if (i < 3) B.line(i * 2.75 - 1, 4.9, i * 2.75 - 1, 9.2, 0.1, 0xe8d9a0);
    }
    [
      [-15.1, -8, 1],
      [-9.6, -7.9, 4],
      [-4.1, -8.1, 0],
      [4.1, -7.9, 2],
      [9.7, -8, 5],
      [15.2, -8, 6],
      [-16.2, 7, 3],
      [-10.6, 7.1, 7],
      [-2.4, 7, 1],
    ].forEach(([x, z, c], i) => B.car(x, z, ((i % 2 ? 1 : -1) * Math.PI) / 2, CARS[c], ['sedan', 'suv', 'sedan', 'van'][i % 4]));
    for (const [t, x, z, r] of [
      ['WAY OUT', 10.2, 9.36, Math.PI],
      ['WAY OUT', 17.94, 0, -Math.PI / 2],
    ]) {
      const m = B.sign(tr(t), x, CE - 0.34, z, r, 1.7, 0.34, '#0f7a35');
      m.material = new THREE.MeshBasicMaterial({ map: m.material.map, color: new THREE.Color(2.4, 2.6, 2.4) });
    }
    // light comes back with the generator
    G.uRoom.value.set(x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1);
    G.uRoomY.value = CE + 0.07;
    G.uDark.value = 0.1;
    const tubes = new THREE.Group(),
      tm = new THREE.MeshBasicMaterial({ color: 0x22262a });
    [
      [-13.2, -6.6],
      [0, -6.6],
      [13.2, -6.6],
      [-13.2, 6],
      [0, 6],
      [12, 4],
    ].forEach(([x, z], i) => {
      G.uLamp.value[i].set(x, CE - 0.35, z, 0);
      K.nc = true;
      K.box('metal', 2.6, 0.07, 0.3, x, CE - 0.04, z, 0xaab0b4);
      K.nc = false;
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.05, 0.12), tm);
      m.position.set(x, CE - 0.1, z);
      tubes.add(m);
    });
    B.g.add(tubes);
    let pw = 0;
    K.box('paint', 1.7, 1.25, 0.8, -16.8, FL + 0.95, 3.2, 0x2f6b45, 1);
    K.box('metal', 1.8, 0.3, 0.9, -16.8, FL + 0.15, 3.2, 0x2a2f33, 1);
    B.obst(-17.7, 2.7, -15.9, 3.7, FL + 1.5);
    B.valve(
      -15.5,
      3.2,
      Math.PI / 2,
      'start the generator',
      () => {
        pw = 0.01;
        B.taskDone('gen');
      },
      { mark: 'Generator', hold: 2.6, col: 0xe0a100, msg: 'The light is back' }
    );
    B.tasks.push({ id: 'gen', t: 'Start the generator' });
    let ft = 0;
    B.live = dt => {
      if (!pw || pw > 3) return;
      pw += dt;
      const f = pw > 1.8 || Math.sin(pw * 31) * Math.sin(pw * 17) > 0.1 ? 1 : 0.05;
      for (const l of G.uLamp.value) l.w = 10 * f;
      G.uDark.value = lerp(0.1, 1, f);
      tm.color.setRGB(7 * f + 0.1, 7 * f + 0.1, 6.4 * f + 0.1);
    };
    for (const [x, z] of [
      [-8, -1],
      [2, -0.6],
      [12, -2],
    ])
      B.drain(x, z, 1.35, 0.42);
    B.drain(10.2, 21.6, 1.6, 0.5);
    for (const [x, z] of [
      [-17.2, -3],
      [6.6, 8.6],
      [17.3, -4],
      [-5.4, 8.8],
      [0, -10],
    ])
      B.leak(x, z, { q: 0.1 });
    B.sewer(3.5, 18.5);
    B.bags = 12;
    B.bars = 2;
    B.stash(17.2, FL, 8.6, 300);
    // street above
    for (const [x, z, r] of [
      [-14, 14, 0],
      [0, 14.2, 0],
      [17, 14, 0],
    ]) {
      B.tree(x, z, 6, 1);
      B.bench(x + 2.2, z, r);
    }
    for (const x of [-18, -4, 6.2, 20]) {
      lampPost(K, x, 0.03, 19.8, -Math.PI / 2);
      B.obst(x - 0.1, 19.7, x + 0.1, 19.9, 3);
    }
    K.box('gloss', 0.7, 1.5, 0.6, 7.2, 0.78, 19.4, 0x1f6fb2, 1, 0.04);
    K.box('glow', 0.4, 0.3, 0.02, 7.2, 1.15, 19.71, 0xffffff);
    B.house(-13, -18.5, 16, 8, 8.5, 0, COL[3], RF[1]);
    B.house(7, -18.5, 18, 8, 11.3, 0, COL[1], RF[1]);
    const pa = [
        [-60, 24.2],
        [60, 24.2],
      ],
      pb = [
        [60, 21.9],
        [-60, 21.9],
      ];
    B.cars = [
      ['sedan', -30, 24.2, 0, { path: pa, sp: 6 }],
      ['van', 36, 21.9, Math.PI, { path: pb, sp: 5 }],
    ];
    B.people = [
      [
        -8,
        18.4,
        {
          path: [
            [-22, 18.4],
            [5, 18.4],
          ],
        },
      ],
      [
        16,
        18.4,
        {
          path: [
            [14, 18.4],
            [23, 18.4],
          ],
        },
      ],
      [-12.5, -2, { stuck: true }],
      [3.9, -8, { stuck: true }],
    ];
    B.plane(0.02, MAT.grass);
    for (const s of [-1, 1]) B.strip(s < 0 ? -130 : 25.55, 20.6, s < 0 ? -25.55 : 130, 25.4, 0.023, MAT.asphalt);
    for (const [x, z, w, r] of [
      [-20, 36, 13, Math.PI],
      [-4, 36, 14, Math.PI],
      [12, 36, 13, Math.PI],
      [28, 36, 14, Math.PI],
      [38, 12, 12, -Math.PI / 2],
      [-38, 10, 12, Math.PI / 2],
    ])
      house(K, w, 8, [5.7, 8.5, 11.3][(rnd() * 3) | 0], x, 0.02, z, r, COL[(rnd() * 6) | 0], RF[(rnd() * 3) | 0], rnd() < 0.3);
    B.hills();
    B.forest(40, 52, 95, 0, (x, z) => Math.abs(z - 23) < 8);
    for (const [k, x, z] of [
      ['box', -4, 0],
      ['cone', 5, 2],
      ['cone', -11, 1],
      ['bag', 13, 2],
      ['tire', 1, 4],
      ['canister', -14, -2],
    ])
      B.floaters.push([k, x, z]);
  },
};

// ---------- LAKE ----------
export const LAKE_ = {
  id: 'lake',
  name: 'Lake with boats',
  sub: 'Free play: motorboats, jet skis and a jump',
  free: true,
  time: 'day',
  abs: [0.4, 0.15, 0.13],
  sc: [0.018, 0.042, 0.044],
  spawn: [2.6, 21.6, 0.15],
  orb: [26, 9, 0, 0],
  intro:
    'Get into a motorboat, a jet ski, an amphibious car or a giant duck and make waves. There is a jump on the lake. The tablet (Q) creates anything else.',
  build(B) {
    const K = B.K,
      isl = [
        [-11, -9, 5.2, 1.5],
        [13, -13, 3.6, 1.0],
      ];
    B.field((x, z) => {
      const e = Math.hypot(Math.max(0, Math.abs(x) - 14) / 1.05, Math.max(0, Math.abs(z + 2) - 13)),
        s = smooth(3.6, 7.6, e);
      let y = lerp(-2.4 + noise(x, z, 6) * 0.5, 0.55 + noise(x, z, 7) * 0.5, s);
      for (const [a, b, r, h] of isl) y = Math.max(y, h - 3.8 * smooth(r * 0.35, r * 1.25, Math.hypot(x - a, z - b)));
      const u = (x - 3) / 5;
      if (u > 0 && u < 1 && Math.abs(z - 1) < 1.5) y = Math.max(y, -0.55 + u * 1.55);
      return [y, y > 0.32 && !(u > 0 && u < 1 && Math.abs(z - 1) < 1.5) ? MAT.grass : u > 0 && u < 1 && Math.abs(z - 1) < 1.5 ? MAT.wood : MAT.sand];
    });
    B.each((x, z, k) => {
      if (B.flow.ground[k] < 0) B.lv[k] = 0;
    });
    // jetty with collisions, but the water flows under it
    K.box('wood', 2, 0.12, 9.4, -2, 0.34, 14.4, 0xb98a55, 1);
    K.box('wood', 6, 0.12, 1.8, 0, 0.34, 10.4, 0xb98a55, 1);
    for (const [x, z] of [
      [-2.9, 10],
      [-1.1, 12.5],
      [-2.9, 14.5],
      [-1.1, 17],
      [2.8, 9.7],
      [2.8, 11.1],
    ]) {
      K.cyl('wood', 0.11, 0.12, 3.4, x, -0.9, z, 0x7a4f2c, 12);
      B.obst(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 0.2);
    }
    for (const s of [-1.55, 1.55]) K.box('paint', 5, 0.1, 0.12, 5.5, 0.22, 1 + s, 0xe6352b, 1);
    for (const [x, z, h] of [
      [-12, -9.5, 5],
      [-9.6, -7.6, 4.4],
      [13.2, -13.4, 4.6],
    ])
      B.K.at(0, 0, 0, 0, () => {
        B.tree(x, z, h, 1);
      });
    for (const [x, z, h] of [
      [-22, 14, 7],
      [-20, 21, 7.5],
      [21, 19, 7],
      [23, 5, 7],
      [-23.4, 1, 7],
      [9, 23, 6.5],
      [-9, 23.4, 7],
    ])
      B.tree(x, z, h, 1);
    for (let i = 0; i < 4; i++) {
      const x = 5 + i * 2.6,
        z = 19.4,
        y = B.y(x, z);
      K.cyl('metal', 0.025, 0.025, 2.2, x, y + 1.1, z, 0xf0f0f0, 10);
      K.add('cloth', new THREE.ConeGeometry(1.15, 0.44, 8, 1, true), [0xff7a2f, 0xffffff, 0x1f86c4, 0xffc400][i], x, y + 2.2, z);
      K.box('cloth', 0.8, 0.03, 1.9, x + 0.9, y + 0.06, z + 0.4, [0x1f86c4, 0xe6352b, 0xffc400, 0x2f9e55][i], 1);
    }
    B.cars = [
      ['boat', -4.7, 12.4, Math.PI / 2, {}],
      ['jet', 1.2, 8.4, Math.PI / 2, { col: 0xe6352b }],
      ['jet', 3.6, 8.2, Math.PI / 2, { col: 0x2f9e55 }],
      ['duck', -6, 7, 1, {}],
      ['amphi', -8.6, 19.4, 0.7, { col: 0xf0a500 }],
      ['suv', -13.4, 21, 0.5, {}],
    ];
    B.people = [
      [
        6,
        20.6,
        {
          path: [
            [3.6, 20.8],
            [15, 20.2],
          ],
        },
      ],
      [
        9,
        18,
        {
          path: [
            [4, 18.2],
            [14, 18],
          ],
        },
      ],
      [
        12,
        20.8,
        {
          path: [
            [3.6, 20.8],
            [15, 20.2],
          ],
        },
      ],
      [
        -2,
        15,
        {
          path: [
            [-2, 19],
            [-2, 11],
          ],
        },
      ],
      [
        7.4,
        21.6,
        {
          kid: true,
          path: [
            [4, 21.6],
            [12, 21.2],
          ],
        },
      ],
      [-11, -8.2, { stuck: true }],
    ];
    B.plane(0.55, MAT.grass);
    B.hills(0.55);
    B.forest(90, 32, 85, 0.55);
    B.bags = 999;
    for (const [k, x, z] of [
      ['ring', 0, 6],
      ['ball', 5, 13],
      ['mat', 8, 9],
      ['canoe', -8, 2],
      ['duck', 1, 12],
    ])
      B.floaters.push([k, x, z]);
  },
};
