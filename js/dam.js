// Broken dam: a lake 2.7 m above the village pours through two holes. Lower the lake with the spillway first, then plug the holes.
import * as THREE from 'three';
import { lerp, smooth } from './core.js';
import { MAT } from './gfx.js';
import { bush, house, lampPost, rnd } from './props.js';
import { noise, steps, CARS } from './build.js';
const X = -8,
  TOP = 3.4,
  LAKE = 2.7,
  A = [-7.2, -5.6, 1.05],
  C = [3.4, 4.7, 0.5],
  GZ = [11.4, 13.0]; // axis of the dam, top, lake level, holes [from, to, sill], spillway
export const ZAPORA = {
  id: 'zapora',
  name: 'Broken dam',
  sub: 'Very hard: a lake above the village',
  reward: 3200,
  goal: 0.08,
  time: 'storm',
  limit: 900,
  n0: 0,
  orb: [15, 9, 6, 0],
  abs: [0.8, 0.48, 0.48],
  sc: [0.14, 0.165, 0.135],
  spawn: [6, 8.6, 1.25],
  intro:
    'The dam broke in two places and the lake pours onto the village. Climb the stairs to the top, open the spillway with the crank, and when the lake drops, plug the holes with sandbags and soil.',
  build(B) {
    const K = B.K;
    B.field((x, z) => {
      const az = Math.abs(z);
      if (x < X) {
        const s = Math.max(smooth(12.8, 18, az), smooth(-21.5, -24.5, x)) * 4.6;
        return [-0.6 + s + noise(x, z, 5) * 0.4 * (1 - smooth(-10, -9, x)), s > 3 ? MAT.grass : MAT.dirt];
      }
      if (z > 11.2 && z < 13.2) return [lerp(-0.5, -1.5, smooth(-8, 25, x)), MAT.concrete];
      const hill = smooth(z > 0 ? 14 : 11.5, z > 0 ? 21 : 19, az) * 3.6 * (1 + noise(x, z, 9) * 0.8),
        e = smooth(18.5, 23, x) * 1.0,
        road = Math.abs(z + 0.6 + Math.sin(x * 0.16) * 0.8) < 1.7 && x > -5.5 && x < 19;
      return [
        0.02 + noise(x, z, 6) * 0.16 * (road ? 0.3 : 1) + hill + Math.max(e, 0),
        road ? MAT.paver : x < -5.4 && Math.min(Math.abs(z - 4), Math.abs(z + 6.4)) < 2.6 ? MAT.dirt : MAT.grass,
      ];
    });
    B.water(-25.6, -25.6, X - 0.5, 25.6, LAKE);
    B.water(X + 0.5, -11, 22, 10.9, 0.52);
    B.water(X, 11.2, 25.6, 13.2, -1.2);
    B.mask(0, -6.6, -10.5, 23, 10.6);
    B.mask(1, -21.4, -12, -20.4, 12);
    B.mask(2, 24.6, 11.2, 25.6, 13.2);
    B.flow.srcLevel = LAKE;
    B.flow.sinkLevel = -1.3;
    // the dam with two holes and the spillway
    const wall = (z0, z1, y0, y1, w = 1.2) => {
        if (z1 - z0 > 0.01) K.box('conc', w, y1 - y0, z1 - z0, X, (y0 + y1) / 2, (z0 + z1) / 2, 0xbdb8ad, 3);
      },
      ends = 19;
    let p = -ends;
    for (const [a, b, h, t] of [
      [...A, 2.85],
      [...C, 2.85],
      [...GZ, -0.5, 2.85],
    ]) {
      wall(p, a, -1.5, TOP);
      B.obst(X - 0.6, p, X + 0.6, a, TOP);
      wall(a, b, -1.5, h);
      wall(a, b, t, TOP);
      if (h > 0) B.obst(X - 0.6, a, X + 0.6, b, h);
      p = b;
    }
    wall(p, ends, -1.5, TOP);
    B.obst(X - 0.6, p, X + 0.6, ends, TOP);
    K.box('conc', 1.5, 0.16, ends * 2, X, TOP + 0.02, 0, 0xd3cec4, 2);
    for (let i = 0; i < 9; i++) {
      const z = -17 + i * 4.3;
      if (Math.abs(z - 4) < 1.6 || Math.abs(z + 6.4) < 1.5 || Math.abs(z - 12.2) < 1.5 || (z > -4.8 && z < 1.4)) continue;
      const s = new THREE.BoxGeometry(1.1, 3.6, 0.5);
      K.add('conc', s, 0xaaa59b, X + 0.85, 1.5, z, 0, 0, 0.22);
      K.solid(1.2, 3, 0.5, X + 1.0, 1.5, z);
      B.obst(X + 0.5, z - 0.25, X + 1.5, z + 0.25, 1.6);
    }
    for (const [a, b, h] of [A, C])
      for (let i = 0; i < 26; i++) {
        const s = 0.12 + rnd() * 0.3,
          g = new THREE.IcosahedronGeometry(s, 0),
          e = i < 14,
          z = e ? (i % 2 ? a - 0.03 : b + 0.03) : (a + b) / 2 + (rnd() - 0.5) * 3,
          x = e ? X + (rnd() - 0.5) * 1.2 : X + 1 + rnd() * 2.6;
        K.add('conc', g, 0x9d988e, x, e ? h + rnd() * (2.85 - h) : B.y(x, z) + s * 0.3, z, rnd() * 6, rnd() * 6);
      }
    // stairs to the top
    steps(B, X + 0.6, X + 1.8, -4.3, 0.8, 0, 17, 0.2, 0.3, 1);
    const y = TOP + 0.1;
    B.rail(X + 0.68, -ends, X + 0.68, -0.35, y);
    B.rail(X + 0.68, 0.9, X + 0.68, ends, y);
    B.rail(X - 0.68, -ends, X - 0.68, ends, y);
    K.tube(
      'metal',
      [
        [X + 1.75, 0.9, -4.3],
        [X + 1.75, 4.3, 0.8],
      ],
      0.03,
      0xd4d9dc,
      4,
      8
    );
    for (let i = 0; i < 5; i++) K.box('metal', 0.04, 0.95, 0.04, X + 1.75, 0.5 + i * 0.8, -4.1 + i * 1.2, 0xd4d9dc);
    // spillway canal and its gate
    for (const z of [11.05, 13.35]) {
      K.box('conc', 33.2, 2.8, 0.3, 9.0, -0.4, z, 0xbdb8ad, 3);
      B.obst(X + 0.6, z - 0.15, 25.6, z + 0.15, 1.0);
    }
    K.box('conc', 3, 0.2, 2.7, 9, 1.0, 12.2, 0xd3cec4, 2);
    K.box('conc', 1, 0.5, 1.2, 9, 0.55, 10.4, 0xc9c4bb, 1);
    K.box('conc', 1, 0.5, 1.2, 9, 0.55, 14, 0xc9c4bb, 1);
    const g = B.gate(X, GZ[0], GZ[1], -0.5, 2.85, false, 1.2);
    B.valve(
      X,
      14.2,
      Math.PI / 2,
      'open the spillway',
      () => {
        g.move(1 / 5);
        B.flow.srcLevel = 0.95;
        B.taskDone('spill');
      },
      { y: TOP + 0.1, mark: 'Spillway crank', hold: 3, col: 0xe0a100, msg: 'The spillway is open, the lake is dropping' }
    );
    B.dam = { x0: -11, x1: -4, z0: -9, z1: 8, y: 0.98, from: [-10.5, -1], to: [-4.5, 1.8], ok: 'The holes are plugged!' };
    B.damMark = [
      [X + 1.2, C[2] + 0.6, 4.05, 'Hole'],
      [X + 1.2, A[2] + 0.5, -6.4, 'Hole'],
    ];
    B.tasks.push({ id: 'spill', t: 'Open the spillway on the dam' }, { id: 'dam', t: 'Plug the holes in the dam' });
    B.bags = 24;
    B.bars = 2;
    B.live = dt => {
      const f = B.flow,
        w = {};
      for (const [a, b, h] of [A, C]) {
        f.sample(X - 1.1, (a + b) / 2, w);
        const top = w.y,
          o = f.solidAt(X, (a + b) / 2),
          head = top - Math.max(o, h);
        if (head < 0.12) continue;
        const v = Math.sqrt(2 * 9.81 * head);
        for (let i = 0; i < 5; i++)
          if (Math.random() < dt * 60 * Math.min(1, head))
            B.spray.add(
              0,
              X + 0.65,
              Math.max(o, h) + Math.random() * head * 0.7,
              a + 0.1 + Math.random() * (b - a - 0.2),
              0.016 + Math.random() * 0.02,
              v * (0.6 + Math.random() * 0.4),
              Math.random() * 0.8,
              (Math.random() - 0.5) * 0.9,
              3
            );
        if (Math.random() < dt * 14)
          B.spray.add(
            1,
            X + 1.6 + Math.random() * 1.6,
            0.7 + Math.random() * 0.6,
            a + Math.random() * (b - a),
            0.4 + Math.random() * 0.4,
            1.2,
            0.5,
            Math.random() - 0.5,
            1.3
          );
      }
    };
    // the village
    const Cc = [0xe9d3a8, 0xc9d6cf, 0xe6b9a0, 0xd9dcd6];
    [
      [4, -6.6, 8.5, 6.4, 2.9, 0],
      [14.4, -6.4, 8.5, 6.4, 5.7, 1],
      [12.5, 6.0, 8.5, 6.2, 2.9, 2],
    ].forEach(([x, z, w, d, h, c], i) => B.house(x, z, w, d, h, z > 0 ? Math.PI : 0, Cc[c], [0xffffff, 0x9aa5ad][i % 2], i === 1));
    for (const [x, z, r] of [
      [34, -8, -Math.PI / 2],
      [35, 5, -Math.PI / 2],
    ])
      house(K, 10, 8, 5.7, x, 1, z, r, Cc[(rnd() * 4) | 0]);
    B.car(1.2, 0.6, 0.1, CARS[5]);
    B.car(10.5, -1.0, 3.2, CARS[1]);
    for (const [x, z] of [
      [-1, 2.6],
      [8.5, 1.9],
      [17.5, 1.6],
    ])
      lampPost(K, x, B.y(x, z), z, Math.PI / 2);
    B.bench(4.5, 2.6, Math.PI);
    B.bench(6.7, 2.6, Math.PI);
    B.bin(5.6, 2.6);
    for (const [x, z, h] of [
      [-3.5, -9.2, 6],
      [9.3, -9.5, 6.5],
      [20, -9.5, 7],
      [19.5, 7.5, 6],
      [1.5, 9.4, 5.5],
      [-14, 19, 8],
      [-19, -19, 8],
      [3, 18, 8],
      [14, 18.5, 7.5],
      [22, 17, 8],
      [6, -17.5, 8],
      [-3, -17, 7.5],
      [18, -18, 8],
    ])
      B.tree(x, z, h, 0.9);
    for (let i = 0; i < 8; i++) {
      const x = -0.5 + i * 2.6,
        z = 9.8;
      bush(K, x, B.y(x, z), z, 0.5);
    }
    for (const [x, z] of [
      [-2.5, -1.2],
      [6, -0.6],
      [16.5, -1.6],
      [3, 5.4],
    ])
      B.drain(x, z, 1.5, 0.42);
    B.sewer(-3, 8.2);
    B.stash(X, TOP + 0.1, -17.5, 300);
    B.people = [
      [1.2, 0.6, { stuck: true }],
      [10.5, -1, { stuck: true }],
      [
        17,
        3,
        {
          path: [
            [12, 2.6],
            [21, 2.8],
          ],
        },
      ],
      [-1, 3.4, {}],
    ];
    B.plane(1.0, MAT.grass);
    B.hills(1);
    B.forest(80, 32, 85, 1, (x, z) => x < 0 && Math.abs(z) < 30 && x > -40);
    for (const [k, x, z] of [
      ['barrel', 2, 3],
      ['log', -4, 3],
      ['tire', 8, 0.8],
      ['box', 7, 4],
      ['bag', 17, 1],
      ['chair', 0, -1.5],
      ['log', -14, 2],
      ['barrel', -13, -5],
    ])
      B.floaters.push([k, x, z]);
  },
};
