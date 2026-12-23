// Metro station under the street: water pours from both tunnels. Lower two floodgates, unclog the drains and repair the pipes.
import * as THREE from 'three';
import { tr } from './i18n.js';
import { G, MAT } from './gfx.js';
import { lerp, smooth } from './core.js';
import { house, lampPost, rnd } from './props.js';
import { CARS } from './build.js';
const P = -4,
  D = -5.1,
  C = -0.45; // platform, track, ceiling
export const METRO = {
  id: 'metro',
  name: 'Metro station',
  sub: 'Hard: two tunnels full of water',
  reward: 2200,
  goal: 0.06,
  time: 'day',
  limit: 780,
  n0: 2,
  calm: true,
  abs: [0.5, 0.23, 0.2],
  sc: [0.03, 0.055, 0.05],
  spawn: [-1.2, 9.4, -Math.PI / 2],
  intro:
    'Water pours in from both tunnels. Go down the stairs, lower two floodgates (one crank is under water on the tracks), unclog the drains and repair the pipes.',
  build(B) {
    const K = B.K;
    B.field((x, z) => {
      const ax = Math.abs(x);
      if (z > -7.6 && z < -3.5 && ax >= 21.9) return [D, MAT.concrete];
      if (ax < 22 && z > -8 && z < 7.6) return z < -3.5 ? [D, MAT.concrete] : [P, MAT.tile];
      if (x > 10 && x < 12.8 && z >= 7.6 && z < 10.6) return [P, MAT.tile];
      if (x > 2 && x <= 10 && z > 8 && z < 10.6) return [-(Math.floor((x - 2) / 0.4) + 1) * 0.2, MAT.concrete];
      if (z > 14 && z < 20) return [lerp(-0.14, 0.012, smooth(21.5, 25.2, ax)), MAT.asphalt];
      if (Math.abs(z) < 24) return [0, MAT.paver];
      return [0.03, MAT.grass];
    });
    B.water(-25.6, -8, 25.6, 10.6, -3.5);
    B.mask(0, -21.8, -7.9, 21.8, 7.5);
    B.mask(1, -25.6, -7.6, -24.8, -3.5);
    B.mask(1, 24.8, -7.6, 25.6, -3.5);
    B.flow.srcLevel = -3.45;
    // ceiling under the street and underground walls
    K.box('conc', 51.4, 0.47, 5.2, 0, C + 0.235, -5.6, 0xc4bfb5, 3);
    K.box('conc', 44.4, 0.47, 10.8, 0, C + 0.235, 2.4, 0xc4bfb5, 3);
    K.box('conc', 3.4, 0.47, 3.2, 11.4, C + 0.235, 9.4, 0xc4bfb5, 3);
    const tile = (x0, z0, x1, z1, y0, y1, c = 0xf3efe4) =>
      K.box('tiles', x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, c, 1.8);
    tile(-22, -8.05, 22, -7.93, D, C);
    K.nc = true;
    tile(-22, -7.93, 22, -7.91, -2.1, -1.7, 0x1f6fb2);
    K.nc = false;
    tile(-22, 7.5, 10, 7.62, P, C);
    tile(12.8, 7.5, 22, 7.62, P, C);
    tile(10, 7.5, 12.8, 7.62, -1.55, C, 0x1f6fb2);
    for (const s of [-1, 1]) {
      tile(s * 21.97 - 0.06, -3.5, s * 21.97 + 0.06, 7.6, P, C);
      tile(s * 21.97 - 0.06, -8, s * 21.97 + 0.06, -7.5, D, C);
      tile(s * 21.97 - 0.06, -7.5, s * 21.97 + 0.06, -3.5, -1.9, C, 0x55595c);
      K.box('conc', 3.6, 4.7, 0.1, s * 23.8, -2.75, -7.62, 0x7d7a74, 2);
      K.box('conc', 3.6, 4.7, 0.1, s * 23.8, -2.75, -3.46, 0x7d7a74, 2);
      K.box('rubber', 0.2, 5, 4.4, s * 25.55, -2.8, -5.5, 0x050607);
    }
    tile(12.74, 7.6, 12.86, 10.7, P, 0);
    tile(2, 10.56, 12.8, 10.68, P, 0);
    tile(2, 7.92, 10, 8.04, P, 0);
    tile(9.94, 7.62, 10.06, 8.04, P, C);
    // stairs from the street, railings and the sign
    for (let i = 0; i < 20; i++) {
      K.nc = true;
      K.box('conc', 0.42, 0.06, 2.5, 2.2 + i * 0.4, -(i + 1) * 0.2 - 0.01, 9.3, 0xd6d1c7, 1);
      K.box('paint', 0.05, 0.064, 2.5, 2.03 + i * 0.4, -(i + 1) * 0.2 - 0.008, 9.3, 0xe5a800);
      K.nc = false;
    }
    B.rail(1.9, 10.75, 13, 10.75, 0);
    B.rail(1.9, 7.85, 9.7, 7.85, 0);
    B.rail(9.7, 7.85, 9.7, 10.75, 0);
    K.tube(
      'metal',
      [
        [2, 0.9, 10.45],
        [10, -3.1, 10.45],
      ],
      0.03,
      0xd4d9dc,
      4,
      8
    );
    K.tube(
      'metal',
      [
        [2, 0.9, 8.15],
        [10, -3.1, 8.15],
      ],
      0.03,
      0xd4d9dc,
      4,
      8
    );
    K.cyl('metal', 0.06, 0.06, 3.2, 0.9, 1.6, 11, 0x40474b);
    B.sign('M', 0.9, 3.2, 11.07, 0, 0.9, 0.9, '#c4161c');
    B.sign('M', 0.9, 3.2, 10.93, Math.PI, 0.9, 0.9, '#c4161c');
    // platform: pillars, edge, benches, machines, station name
    for (let i = -3; i <= 3; i++) {
      const x = i * 6;
      tile(x - 0.35, 1.15, x + 0.35, 1.85, P, C, 0xf6f2e8);
      B.obst(x - 0.35, 1.15, x + 0.35, 1.85, C);
      K.nc = true;
      tile(x - 0.36, 1.14, x + 0.36, 1.86, -1.7, -1.4, 0x1f6fb2);
      K.nc = false;
    }
    K.box('conc', 44, 0.12, 0.35, 0, P - 0.055, -3.42, 0xd9d5cb, 1.5);
    K.nc = true;
    for (let i = 0; i < 88; i++) K.box('paint', 0.42, 0.012, 0.16, -21.75 + i * 0.5, P + 0.012, -2.75, 0xf2b200);
    K.nc = false;
    for (const x of [-15, -9, 3, 15]) B.bench(x, 6.9, Math.PI, P);
    for (const x of [-12, 9.3, 18.6]) B.bin(x, 6.9, 0x2a5d8f, P);
    for (const [x, c] of [
      [-18.5, 0xc4161c],
      [-17.3, 0x1f6fb2],
    ]) {
      K.box('gloss', 1, 1.9, 0.75, x, P + 0.95, 7.05, c, 1, 0.03);
      K.box('glass', 0.62, 1.2, 0.02, x - 0.12, P + 1.15, 6.66, 0x20333d);
      B.obst(x - 0.5, 6.68, x + 0.5, 7.5, P + 1.9);
    }
    for (const x of [-12, 0, 17]) B.sign(tr('CENTRAL'), x, -2.0, 7.48, Math.PI, 3.6, 0.62, '#1f6fb2');
    for (const x of [-12, 0, 12]) B.sign(tr('CENTRAL'), x, -1.9, -7.89, 0, 3.6, 0.55, '#f3efe4', '#1f3f63');
    B.sign(tr('WAY OUT'), 11.4, -1.05, 7.48, Math.PI, 2.2, 0.42, '#167a3a');
    // tracks and the train
    K.nc = true;
    for (const z of [-6.2, -4.8]) K.box('metal', 51, 0.12, 0.07, 0, D + 0.16, z, 0x8f8a85);
    for (let i = 0; i < 70; i++) K.box('wood', 0.22, 0.1, 2.3, -25 + i * 0.72, D + 0.05, -5.5, 0x5b4634);
    K.nc = false;
    train(B, -14.5, 2.5);
    // light
    G.uRoom.value.set(-25.7, -8.1, 25.7, 10.7);
    G.uRoomY.value = C + 0.02;
    [-18.5, -11.1, -3.7, 3.7, 11.1, 18.5].forEach((x, i) => {
      G.uLamp.value[i].set(x, C - 0.5, 0.2, 11);
      K.nc = true;
      K.box('metal', 3.4, 0.08, 0.34, x, C - 0.05, 0.2, 0xb9bec2);
      K.nc = false;
      for (const z of [0.12, 0.28]) K.add('glow', new THREE.BoxGeometry(3.2, 0.04, 0.05), 0xffffff, x, C - 0.11, z);
    });
    // floodgates in the tunnels
    const w = B.gate(-22.2, -7.5, -3.5, D, -1.9, true),
      e = B.gate(22.2, -7.5, -3.5, D, -1.9, true);
    let n = 0;
    const shut = q => () => {
      q.move(-1 / 2.6);
      if (++n === 2) B.flow.srcOn = 0;
      B.taskDone(q === w ? 'west' : 'east');
    };
    B.valve(-21.3, -2.7, Math.PI / 2, 'lower the floodgate', shut(w), {
      mark: 'West floodgate',
      hold: 2.4,
      msg: 'The floodgate is going down',
      col: 0xe0a100,
    });
    B.valve(21.4, -7.0, -Math.PI / 2, 'lower the floodgate', shut(e), {
      mark: 'East floodgate (under water)',
      hold: 2.4,
      msg: 'The floodgate is going down',
      col: 0xe0a100,
    });
    B.tasks.push({ id: 'west', t: 'Lower the west floodgate' }, { id: 'east', t: 'Lower the east floodgate' });
    for (const [x, z] of [
      [-14, -5.5],
      [8, -5.5],
      [-6, 4.2],
      [14, 4.2],
    ])
      B.drain(x, z, 1.5, 0.42);
    for (const [x, z] of [
      [-19.5, 5.4],
      [-3, 6.2],
      [7, 6],
      [19.5, 2.5],
      [-9, -2.2],
      [16, -0.6],
    ])
      B.leak(x, z, { q: 0.13 });
    B.bags = 6;
    B.bars = 2;
    B.stash(20.8, P, 6.6, 250);
    // street
    B.sewer(8, 13);
    for (const [x, z, c, r] of [
      [-15, 14.9, 1, 0.02],
      [15, 14.9, 4, 0],
    ])
      B.car(x, z, r, CARS[c]);
    for (let i = -12; i < 12; i++) if (i % 2 === 0) B.line(i * 2, 17, i * 2 + 2.2, 17, 0.13);
    for (const x of [-20, -8, 4.5, 17]) lampPost(K, x, 0, 13.3, -Math.PI / 2);
    for (const x of [-16, -11, 17, 21]) B.bench(x, 11.8, Math.PI, 0);
    for (const [x, z, h] of [
      [-22, 11, 6],
      [-14, 11.4, 5.5],
      [20, 11.2, 6],
    ])
      B.tree(x, z, h, 0.9);
    K.box('gloss', 3, 2.5, 2, -6, 1.27, 10.4, 0x1c6b57, 1, 0.05);
    K.box('glass', 2.4, 1.1, 0.1, -6, 1.6, 11.42, 0x24343c);
    K.box('paint', 3.3, 0.14, 2.5, -6, 2.6, 10.6, 0xf1ede2);
    B.sign(tr('KIOSK'), -6, 2.38, 11.6, 0, 1.8, 0.34, '#f2b200', '#201500');
    B.obst(-7.5, 9.4, -4.5, 11.4, 2.5);
    const Cc = [0xe9d3a8, 0xc9d6cf, 0xe6b9a0, 0xd9dcd6];
    for (const [x, z, w2, r] of [
      [-20, 27, 11, Math.PI],
      [-7, 27, 12, Math.PI],
      [7, 27.5, 12, Math.PI],
      [21, 27, 12, Math.PI],
      [-20, -17, 12, 0],
      [-6, -17.5, 12, 0],
      [8, -17, 12, 0],
      [22, -17.5, 11, 0],
    ])
      house(K, w2, 8, z > 0 ? 8.5 : 5.7, x, 0, z, r, Cc[(rnd() * 4) | 0], [0xffffff, 0x9aa5ad][(rnd() * 2) | 0], rnd() < 0.3);
    for (const x of [-20, -6, 8, 22]) B.obst(x - 6, -21.5, x + 6, -13.2, 6);
    B.plane(0.0, MAT.grass);
    for (const s of [-1, 1]) B.strip(s < 0 ? -130 : 25.55, 14, s < 0 ? -25.55 : 130, 20, 0.013, MAT.asphalt);
    {
      const a = [
          [-60, 18.8],
          [60, 18.8],
        ],
        b = [
          [60, 16.4],
          [-60, 16.4],
        ];
      B.cars = [
        ['sedan', -20, 18.8, 0, { path: a, sp: 6 }],
        ['van', -48, 18.8, 0, { path: a, sp: 6 }],
        ['suv', 18, 16.4, Math.PI, { path: b, sp: 5.5 }],
      ];
    }
    B.people = [
      [
        -12,
        12.6,
        {
          path: [
            [-23, 12.7],
            [21, 12.7],
          ],
        },
      ],
      [
        15,
        12.4,
        {
          path: [
            [-23, 12.7],
            [21, 12.7],
          ],
        },
      ],
      [
        2,
        22,
        {
          path: [
            [-24, 22],
            [24, 22],
          ],
        },
      ],
      [
        -10,
        22.4,
        {
          path: [
            [-24, 22],
            [24, 22],
          ],
        },
      ],
      [-15, 6, { stuck: true }],
      [15, 6, { stuck: true }],
    ];
    B.hills();
    B.forest(46, 46, 90, 0, (x, z) => Math.abs(z) < 34 && Math.abs(x) < 50);
    for (const [k, x, z] of [
      ['bag', -10, 3],
      ['box', 5, 2],
      ['bottle', 2, 4],
      ['ball', -16, 0],
      ['chair', 12, 2],
      ['barrel', 17, -6],
      ['book', -4, 5],
    ])
      B.floaters.push([k, x, z]);
  },
};
export function train(B, x0, x1, z = -5.5, D = -5.1) {
  const K = B.K,
    m = (x0 + x1) / 2,
    l = x1 - x0,
    y = D + 0.55,
    h = 2.75,
    w = 2.5;
  K.box('gloss', l, h, w, m, y + h / 2, z, 0xe9e6dc, 1, 0.16);
  K.nc = true;
  K.box('gloss', l + 0.01, 0.55, w + 0.02, m, y + 0.42, z, 0xd01f26, 1, 0.1);
  K.box('gloss', l + 0.01, 0.16, w + 0.02, m, y + 0.85, z, 0xf2b200, 1, 0.05);
  for (const s of [-1, 1]) {
    const Z = z + s * (w / 2 + 0.005);
    for (let i = 0; i < 4; i++) {
      const d = x0 + (l * (i + 0.5)) / 4;
      for (const q of [-0.42, 0.42]) {
        K.box('gloss', 0.8, 2.1, 0.03, d + q, y + 1.2, Z, 0xf2b200, 1, 0.01);
        K.box('glass', 0.5, 0.85, 0.035, d + q, y + 1.65, Z, 0x16232a);
      }
    }
    for (let i = 0; i < 5; i++) {
      const d = x0 + (l * i) / 4;
      if (i === 0 || i === 4) continue;
      K.box('glass', 2.1, 0.95, 0.03, d, y + 1.65, Z, 0x16232a);
    }
  }
  for (const s of [-1, 1]) {
    K.box('glass', 0.03, 1.1, 1.9, s > 0 ? x1 : x0, y + 1.75, z, 0x10191e);
    for (const q of [-0.8, 0.8]) K.box('paint', 0.06, 0.14, 0.24, s > 0 ? x1 : x0, y + 0.55, z + q, 0xfff6da);
  }
  for (let i = 0; i < 4; i++)
    for (const s of [-0.7, 0.7])
      for (const o of [-0.9, 0.9]) K.cyl('metal', 0.4, 0.4, 0.12, x0 + (l * (i + 0.5)) / 4 + o, D + 0.5, z + s, 0x3c4043, 24, Math.PI / 2);
  K.nc = false;
  B.obst(x0, z - w / 2, x1, z + w / 2, y + h);
}
