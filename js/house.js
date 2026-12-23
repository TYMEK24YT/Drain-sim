// House: ground floor with a living room, kitchen and bathroom, stairs and an attic. A pipe burst in the bathroom.
import * as THREE from 'three';
import { N, L, lerp, smooth } from './core.js';
import { G, MAT } from './gfx.js';
import { Kit, uvBox, bush, house, lampPost, rnd } from './props.js';
import { noise, steps } from './build.js';

const F = 0.25,
  H = 2.9,
  T = 0.3,
  YW = F + H + 0.12,
  SL = 0.6,
  RIDGE = YW + 5.15 * SL; // floor, wall height, thickness, top of the ceiling, roof slope, ridge
export const DOM = {
  id: 'dom',
  name: 'House',
  sub: 'A burst pipe in the bathroom',
  reward: 700,
  goal: 0.06,
  time: 'day',
  limit: 420,
  n0: 1,
  calm: true,
  orb: [14, 5.5, 0, 0],
  abs: [0.38, 0.15, 0.13],
  sc: [0.016, 0.034, 0.036],
  spawn: [-3, 10.5, 0],
  intro: 'A pipe burst in the bathroom. Close the valve in the bathroom or on the east wall, open the doors and pump out what is left in the rooms.',
  build(B) {
    const K = B.K;
    B.field((x, z) => {
      const ax = Math.abs(x),
        az = Math.abs(z);
      if (ax < 7.1 && az < 5.1) return [F, x < 1 ? MAT.wood : MAT.tile];
      if (z > 16.6) return [lerp(-0.32, -0.108, smooth(20.5, 25.2, ax)), z < 17 ? MAT.concrete : MAT.asphalt];
      if (z > 14.6) return [-0.17, MAT.paver];
      if (Math.abs(x + 3) < 0.9 && z > 0) return [lerp(0.14, -0.12, smooth(5, 14, z)), MAT.paver];
      if (ax < 7.8 && az < 5.8) return [0.13, MAT.concrete];
      if (x < -7 && x > -11.5 && Math.abs(z + 2) < 3) return [0.13, MAT.paver];
      return [lerp(0.12 + noise(x, z, 6) * 0.16, -0.1, smooth(6, 14, z)), MAT.grass];
    });
    B.water(-7.1, -5.1, 7.1, 5.1, F + 0.78);
    B.mask(0, -6.8, -4.8, 6.8, 4.8);
    B.mask(2, -25.6, 24.4, 25.6, 25.6);
    B.mask(2, -25.6, 16.6, -24.6, 25.6);
    B.mask(2, 24.6, 16.6, 25.6, 25.6);
    walls(B);
    roof(B);
    stairs(B);
    rooms(B);
    // light
    G.uRoom.value.set(-6.99, -4.99, 6.99, 4.99);
    G.uRoomY.value = F + H + 0.02;
    [
      [-3.0, -2.4, 6.0],
      [-2.6, 2.4, 6.0],
      [4, -2.5, 5.5],
      [4, 2.5, 5],
    ].forEach(([x, z, w], i) => {
      G.uLamp.value[i].set(x, F + H - 0.5, z, w);
      K.nc = true;
      K.cyl('metal', 0.015, 0.015, 0.3, x, F + H - 0.15, z, 0x333333, 8);
      K.cyl('paint', 0.1, 0.24, 0.18, x, F + H - 0.36, z, 0xf6e3bf, 28);
      K.nc = false;
      K.add('glow', new THREE.SphereGeometry(0.07, 16, 10), 0xffffff, x, F + H - 0.45, z);
    });
    // burst pipe and valves
    K.tube(
      'metal',
      [
        [4.4, F, 0.22],
        [4.4, F + 0.9, 0.22],
        [4.4, F + 1.15, 0.24],
      ],
      0.028,
      0xb87333,
      12,
      10
    );
    K.tube(
      'metal',
      [
        [4.4, F + 1.28, 0.24],
        [4.4, F + 1.7, 0.22],
        [4.4, F + 2.9, 0.22],
      ],
      0.028,
      0xb87333,
      12,
      10
    );
    B.jets.push({ x: 4.4, y: F + 1.18, z: 0.3, vx: 0.5, vy: 1.8, vz: 2.6, q: 0.14, on: true, r: 0.012 });
    const off = () => {
      B.jets[0].on = false;
      B.taskDone('valve');
    };
    B.valve(5.7, 0.42, 0, 'shut off the water', off, { id: 'w', y: F, mark: 'Valve' });
    B.valve(7.65, 2.4, Math.PI / 2, 'shut off the water', off, { id: 'w', mark: 'Main valve' });
    for (const [x, z] of [
      [6.3, -1.0],
      [-1.6, -4.4],
      [-5.2, -1.0],
      [0.4, 3.0 - 1.6],
      [2.0, 4.2],
    ])
      B.leak(x, z, { y: F });
    door(B, -3.55, 5, 0, 0);
    door(B, -7, -2.55, 1, 1);
    garden(B);
    B.tasks.push({ id: 'valve', t: 'Shut off the water with a valve' }, { id: 'door', t: 'Open the doors and let the water out' });
  },
};

const OUT = 0xecdcb9,
  room = (x, z) => (x < 1 ? ['plaster', 0xf1ebdd] : z > 0 ? ['tiles', 0xdcebee] : ['plaster', 0xf4e7c9]);
function walls(B) {
  const K = B.K,
    win = (a, b) => [a, b, 0.95, 2.25, 'win'],
    dr = a => [a, a + 1.1, 0, 2.15, 'door'];
  // wall: axis (0 = along x, 1 = along z), constant, from, to, openings [from, to, bottom, top, kind], outer side (-1, 0, 1)
  const wall = (ax, c, a, b, holes, ext) => {
    const top = ext ? H + 0.12 : H,
      put = (p, q, y0, y1) => {
        if (q - p < 0.01 || y1 - y0 < 0.01) return;
        const m = (p + q) / 2,
          w = q - p;
        K.box('plaster', ax ? T : w, y1 - y0, ax ? w : T, ax ? c : m, F + (y0 + y1) / 2, ax ? m : c, ext ? OUT : 0xf4efe4, 2);
        if (y0 < 0.1) B.obst(ax ? c - T / 2 : p, ax ? p : c - T / 2, ax ? c + T / 2 : q, ax ? q : c + T / 2, F + y1);
        K.nc = true;
        for (const s of [-1, 1]) {
          if (s === ext) continue;
          const cut = ax ? 0 : 1,
            parts =
              p < cut && q > cut
                ? [
                    [p, cut],
                    [cut, q],
                  ]
                : [[p, q]];
          for (const [i, j] of parts) {
            const M = (i + j) / 2,
              off = c + s * (T / 2 + 0.008),
              [k, col] = room(ax ? c + s * 0.5 : M, ax ? M : c + s * 0.5),
              yt = Math.min(y1, H);
            if (yt > y0)
              K.box(k, ax ? 0.016 : j - i, yt - y0, ax ? j - i : 0.016, ax ? off : M, F + (y0 + yt) / 2, ax ? M : off, col, k === 'tiles' ? 1.6 : 2);
            if (y0 < 0.1 && y1 > 0.5 && k !== 'tiles')
              K.box('paint', ax ? 0.03 : j - i, 0.11, ax ? j - i : 0.03, ax ? off + s * 0.015 : M, F + 0.055, ax ? M : off + s * 0.015, 0xffffff);
          }
        }
        K.nc = false;
      };
    let p = a;
    for (const [h0, h1, lo, hi, kind] of holes) {
      put(p, h0, 0, top);
      put(h0, h1, 0, lo);
      put(h0, h1, hi, top);
      const m = (h0 + h1) / 2,
        w = h1 - h0,
        bx = (k, l, h, t, o, y, d, col) => K.box(k, ax ? t : l, h, ax ? l : t, ax ? c + d : m + o, F + y, ax ? m + o : c + d, col);
      if (kind === 'win') {
        const cy = (lo + hi) / 2,
          hh = hi - lo;
        K.nc = true;
        for (const [o, l, y, h] of [
          [0, w, lo + 0.035, 0.07],
          [0, w, hi - 0.035, 0.07],
          [-w / 2 + 0.035, 0.07, cy, hh],
          [w / 2 - 0.035, 0.07, cy, hh],
          [0, 0.06, cy, hh],
        ])
          bx('paint', l, h, 0.09, o, y, 0, 0xffffff);
        K.nc = false;
        bx('pane', w - 0.1, hh - 0.1, 0.012, 0, cy, 0, 0xbfe0ea);
        if (ext) {
          bx('conc', w + 0.16, 0.05, 0.16, 0, lo - 0.02, ext * (T / 2 + 0.06), 0xd9d5cc);
          bx('paint', w + 0.1, 0.04, 0.16, 0, lo - 0.015, -ext * (T / 2 + 0.06), 0xffffff);
          K.nc = true;
          for (const [o, l, y, h] of [
            [0, w + 0.2, hi + 0.05, 0.1],
            [-w / 2 - 0.05, 0.1, cy, hh],
            [w / 2 + 0.05, 0.1, cy, hh],
          ])
            bx('paint', l, h, 0.03, o, y, ext * (T / 2 + 0.012), 0xffffff);
          K.nc = false;
        }
      } else {
        K.nc = true;
        for (const [o, l, y, h] of [
          [0, w + 0.16, hi + 0.04, 0.09],
          [-w / 2 - 0.04, 0.08, hi / 2, hi],
          [w / 2 + 0.04, 0.08, hi / 2, hi],
        ])
          bx('paint', l, h, T + 0.06, o, y, 0, 0xffffff);
        K.nc = false;
      }
      p = h1;
    }
    put(p, b, 0, top);
  };
  wall(0, -5, -7.15, 7.15, [win(-5.6, -3.6), win(-2, 0.0), win(2.4, 4.4)], -1);
  wall(0, 5, -7.15, 7.15, [win(-5.4, -4.2), dr(-3.55), win(-1.6, 0.4), win(4.2, 5.4)], 1);
  wall(1, -7, -4.85, 4.85, [dr(-2.55)], -1);
  wall(1, 7, -4.85, 4.85, [win(-3.4, -1.6)], 1);
  wall(1, 1, -4.85, 4.85, [dr(-3.2), dr(2.0)], 0);
  wall(0, 0, 1.15, 6.85, [dr(1.4)], 0);
  for (const [x0, z0, x1, z1] of [
    [-7.2, -5.2, 7.2, -5.14],
    [-7.2, 5.14, -3.62, 5.2],
    [-2.38, 5.14, 7.2, 5.2],
    [-7.2, -5.2, -7.14, -2.62],
    [-7.2, -1.38, -7.14, 5.2],
    [7.14, -5.2, 7.2, 5.2],
  ])
    K.box('conc', x1 - x0, 0.5, z1 - z0, (x0 + x1) / 2, 0.17, (z0 + z1) / 2, 0x8f8a82, 2); // plinth
}
function roof(B) {
  const K = B.K,
    a = Math.atan(SL),
    c = Math.cos(a),
    s0 = Math.sin(a),
    run = 5.8,
    len = run / c,
    W = 15.4;
  for (const s of [-1, 1]) {
    const lay = (k, t, off, ln, sh, col, uv, tiles) => {
      const g = uvBox(new THREE.BoxGeometry(W - (tiles ? 0 : 0.04), t, ln), uv);
      if (tiles) {
        const u = g.attributes.uv,
          n = g.attributes.normal,
          p = g.attributes.position;
        for (let i = 0; i < u.count; i++) if (Math.abs(n.getY(i)) > 0.5) u.setXY(i, p.getX(i) / 2.2, (p.getZ(i) * -s) / 2.2);
      }
      const mid = run / 2 + sh * c;
      K.add(k, g, col, 0, RIDGE - mid * SL + off * c, s * (mid + off * s0), s * a, 0, 0);
    };
    lay('wood', 0.03, 0.015, len, 0, 0xe7d3b1, 1);
    lay('roof', 0.11, 0.085, len + 0.1, -0.03, 0xffffff, 2.2, true);
    // eaves board and gutter with downpipes
    const ey = RIDGE - run * SL,
      ez = s * run;
    K.nc = true;
    K.box('paint', W, 0.2, 0.035, 0, ey + 0.02, ez + s * 0.03, 0xffffff);
    K.add('metal', new THREE.CylinderGeometry(0.075, 0.075, W, 14, 1, true, 0, Math.PI), 0xb9c0c5, 0, ey - 0.02, ez + s * 0.12, 0, 0, Math.PI / 2);
    for (const x of [-6.9, 6.9])
      K.tube(
        'metal',
        [
          [x, ey - 0.06, ez + s * 0.1],
          [x, ey - 0.3, ez - s * 0.2],
          [x, ey - 0.45, s * 5.24],
          [x, 1, s * 5.24],
          [x, 0.2, s * 5.24],
          [x, 0.14, s * 5.5],
        ],
        0.04,
        0xb9c0c5,
        30,
        10
      );
    K.nc = false;
    // gable with a window, flush with the wall
    const sh = new THREE.Shape();
    sh.moveTo(-5.15, 0);
    sh.lineTo(5.15, 0);
    sh.lineTo(0, RIDGE - YW);
    const ho = new THREE.Path();
    ho.moveTo(-0.55, 0.75);
    ho.lineTo(-0.55, 1.85);
    ho.lineTo(0.55, 1.85);
    ho.lineTo(0.55, 0.75);
    ho.closePath();
    sh.holes.push(ho);
    const g = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false });
    uvBox(g, 2);
    K.add('plaster', g, OUT, s * 7 - 0.15, YW, 0, 0, Math.PI / 2, 0);
    K.solid(T, 3, 10, s * 7, YW + 1.5, 0);
    K.nc = true;
    const x = s * 7;
    for (const [w, h, z, y] of [
      [1.1, 0.07, 0, 0.785],
      [1.1, 0.07, 0, 1.815],
      [0.07, 1.1, -0.515, 1.3],
      [0.07, 1.1, 0.515, 1.3],
      [0.05, 1.1, 0, 1.3],
      [1.1, 0.05, 0, 1.3],
    ])
      K.box('paint', 0.1, h, w, x, YW + y, z, 0xffffff);
    K.box('pane', 0.012, 1, 1, x, YW + 1.3, 0, 0xbfe0ea);
    K.box('conc', 0.16, 0.05, 1.26, x + s * 0.2, YW + 0.73, 0, 0xd9d5cc);
    for (const q of [-1, 1]) {
      const g2 = new THREE.BoxGeometry(0.04, 0.2, len + 0.08);
      K.add('paint', g2, 0xffffff, s * (W / 2 + 0.02), RIDGE - (run / 2) * SL + 0.06, (q * run) / 2, q * a, 0, 0);
    }
    K.nc = false;
  }
  K.cyl('roof', 0.11, 0.11, W, 0, RIDGE + 0.12, 0, 0xd8b0a0, 14, 0, Math.PI / 2);
  K.box('brick', 0.7, 2.2, 0.6, 3.2, RIDGE + 0.2, -1.1, 0xffffff, 2);
  K.box('conc', 0.86, 0.1, 0.76, 3.2, RIDGE + 1.33, -1.1, 0xb8b4ae);
  K.cyl('rubber', 0.13, 0.13, 0.3, 3.2, RIDGE + 1.5, -1.1, 0x8a4a30, 16);
}
function stairs(B) {
  const K = B.K,
    X0 = -6.83,
    X1 = -5.85,
    Z = 4.0,
    n = 15,
    run = 0.26,
    end = Z - n * run;
  steps(B, X0, X1, end, Z, F, n, 0.2, run, -1, 'wood', 0xcf9a62);
  // ceiling with an opening above the stairs, attic boards on top
  for (const [x0, z0, x1, z1] of [
    [-5.75, -5, 7, 5],
    [-7, -5, -5.75, end],
    [-7, 3.25, -5.75, 5],
  ]) {
    K.box('plaster', x1 - x0, 0.1, z1 - z0, (x0 + x1) / 2, F + H + 0.05, (z0 + z1) / 2, 0xffffff, 3);
    K.box('wood', x1 - x0, 0.02, z1 - z0, (x0 + x1) / 2, YW - 0.01, (z0 + z1) / 2, 0xd2a36e, 1.4);
  }
  K.box('paint', 0.04, 0.16, 3.15, -5.75, F + H + 0.05, 1.67, 0xffffff);
  B.rail(-5.7, end + 0.05, -5.7, 3.3, YW, 0.95, 0xb98a55);
  B.rail(-6.8, 3.3, -5.7, 3.3, YW, 0.95, 0xb98a55);
  for (let i = 0; i < 6; i++) {
    const z = Z - 0.15 - i * 0.72,
      y = F + ((Z - z) / run) * 0.2;
    K.box('wood', 0.05, 0.95, 0.05, X1 - 0.04, y + 0.5, z, 0xb98a55);
  }
  K.tube(
    'wood',
    [
      [X1 - 0.04, F + 1.05, Z - 0.1],
      [X1 - 0.04, F + 1.05 + 2.75, Z - 0.1 - 3.6],
    ],
    0.03,
    0xb98a55,
    4,
    8
  );
  // attic: knee walls, sloped ceiling, junk
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? -5.7 : -6.85;
    K.box('wood', 6.85 - x0, 0.92, 0.05, (6.85 + x0) / 2, YW + 0.46, s * 3.62, 0xe2c79f, 1.2);
    K.solid(13.7, 1, 1.3, 0, YW + 1.85, s * 3.05);
  }
  const box = (x, z, w, h, d, y = 0, c = 0xc79a63) => {
    K.box('cloth', w, h, d, x, YW + y + h / 2, z, c, 1, 0.01);
    K.nc = true;
    K.box('paint', w + 0.01, 0.02, 0.07, x, YW + y + h - 0.005, z, 0xe8dcbc);
    K.nc = false;
  };
  box(3.4, 1.6, 0.7, 0.5, 0.5);
  box(4.2, 1.5, 0.6, 0.45, 0.6);
  box(3.7, 1.55, 0.5, 0.4, 0.4, 0.5);
  box(5.8, -1.4, 0.8, 0.55, 0.6);
  box(-1.5, -1.7, 0.6, 0.5, 0.6);
  K.box('wood', 1.2, 0.55, 0.6, 1.2, YW + 0.28, 1.7, 0x7a4a2a, 1, 0.04);
  K.box('metal', 1.22, 0.04, 0.62, 1.2, YW + 0.42, 1.7, 0xb08d3a, 1, 0.01);
  K.box('cloth', 1.9, 0.2, 0.95, -2.6, YW + 0.28, 1.6, 0x5a7d9a, 1, 0.06);
  K.box('wood', 2.0, 0.2, 1.05, -2.6, YW + 0.1, 1.6, 0x8d5f38, 1, 0.02);
  K.box('cloth', 0.4, 0.12, 0.6, -3.3, YW + 0.42, 1.6, 0xffffff, 1, 0.05);
  K.cyl('cloth', 1.0, 1.0, 0.015, 0, YW + 0.008, -0.2, 0x9c3b36, 40);
  K.box('wood', 0.5, 1.6, 0.5, 6.3, YW + 0.8, 1.2, 0x8d5f38, 1, 0.01);
  B.stash(6.2, YW, -0.4, 150);
}
function rooms(B) {
  const K = B.K,
    ob = (x, z, w, d, h) => B.obst(x - w / 2, z - d / 2, x + w / 2, z + d / 2, F + h);
  K.at(-4.6, F, -4.25, 0, () => {
    K.box('cloth', 2.4, 0.42, 0.95, 0, 0.26, 0, 0x3f6d8a, 1, 0.08);
    K.box('cloth', 2.4, 0.5, 0.25, 0, 0.62, -0.38, 0x3f6d8a, 1, 0.08);
    for (const s of [-1, 1]) {
      K.box('cloth', 0.24, 0.34, 0.95, s * 1.14, 0.56, 0, 0x35607b, 1, 0.07);
      K.box('cloth', 1.05, 0.16, 0.68, s * 0.53, 0.52, 0.06, 0x4a7b99, 1, 0.06);
    }
    K.box('cloth', 0.42, 0.42, 0.14, -0.8, 0.74, -0.18, 0xe0a83c, 1, 0.06);
  });
  ob(-4.6, -4.25, 2.4, 0.95, 0.5);
  K.at(-4.4, F, -2.5, 0, () => {
    K.box('wood', 1.2, 0.05, 0.65, 0, 0.42, 0, 0xc08a52, 1, 0.015);
    for (const a of [-0.52, 0.52]) for (const b of [-0.26, 0.26]) K.box('wood', 0.05, 0.4, 0.05, a, 0.2, b, 0xa87440);
    K.box('paint', 0.26, 0.04, 0.19, 0.2, 0.465, 0.05, 0x8a2b2b, 1, 0.01);
  });
  K.at(0.62, F, -0.9, -Math.PI / 2, () => {
    K.box('wood', 1.7, 0.45, 0.4, 0, 0.25, 0, 0xe4dccd, 1, 0.015);
    K.box('glass', 1.35, 0.78, 0.05, 0, 1.0, 0.02, 0x07090b);
    K.box('rubber', 1.4, 0.83, 0.04, 0, 1.0, 0, 0x101214);
  });
  ob(0.62, -0.9, 0.4, 1.7, 0.5);
  K.at(0.64, F, 4.0, -Math.PI / 2, () => {
    K.box('wood', 1.5, 2.1, 0.36, 0, 1.05, 0, 0x9c6a40, 1);
    K.nc = true;
    for (let i = 0; i < 4; i++) {
      K.box('rubber', 1.36, 0.42, 0.02, 0, 0.32 + i * 0.5, 0.185, 0x2a1b10);
      let x = -0.64;
      while (x < 0.58) {
        const w = 0.03 + rnd() * 0.05,
          h = 0.25 + rnd() * 0.13;
        K.box(
          'paint',
          w,
          h,
          0.2,
          x + w / 2,
          0.12 + i * 0.5 + h / 2,
          0.16,
          [0x8a2b2b, 0x274f73, 0xc79b3b, 0x3c6b45, 0xe0d9ca, 0x54316b][(rnd() * 6) | 0]
        );
        x += w + 0.004 + (rnd() < 0.1 ? 0.1 : 0);
      }
    }
    K.nc = false;
  });
  ob(0.66, 4.0, 0.38, 1.5, 2.1);
  K.at(-3.0, F, 1.7, 0, () => {
    K.box('wood', 1.7, 0.05, 0.95, 0, 0.75, 0, 0xc99a63, 1, 0.015);
    for (const a of [-0.75, 0.75]) for (const b of [-0.38, 0.38]) K.box('wood', 0.06, 0.74, 0.06, a, 0.37, b, 0xa87440);
  });
  K.nc = true;
  K.box('cloth', 2.6, 0.012, 1.7, -4.4, F + 0.012, -2.5, 0xb4564a);
  for (const [x, z, w, h, r, c] of [
    [-2.8, -4.82, 0.7, 0.5, 0, 0x3a7aa0],
    [0.83, 1.2, 0.8, 0.6, Math.PI / 2, 0xc77b3a],
  ])
    K.at(x, F + 1.65, z, r, () => {
      K.box('wood', w, h, 0.03, 0, 0, 0, 0x6b4527);
      K.box('paint', w - 0.1, h - 0.1, 0.036, 0, 0, 0, c);
    });
  K.nc = false;
  // kitchen
  K.box('paint', 4.9, 0.86, 0.62, 4.35, F + 0.43, -4.5, 0xf2f4f3);
  K.box('conc', 4.95, 0.045, 0.66, 4.35, F + 0.88, -4.49, 0x55585c, 1);
  K.nc = true;
  for (let i = 0; i < 8; i++) {
    K.box('metal', 0.16, 0.015, 0.02, 2.2 + i * 0.6, F + 0.74, -4.17, 0xcccccc);
    K.box('rubber', 0.006, 0.8, 0.01, 2.5 + i * 0.6, F + 0.44, -4.185, 0x555555);
  }
  K.nc = false;
  K.box('metal', 0.62, 0.05, 0.45, 3.4, F + 0.895, -4.5, 0xc8cdd1);
  K.tube(
    'metal',
    [
      [3.4, F + 0.9, -4.7],
      [3.4, F + 1.2, -4.7],
      [3.4, F + 1.25, -4.6],
      [3.4, F + 1.12, -4.5],
    ],
    0.014,
    0xdde1e4,
    20,
    10
  );
  K.box('glass', 0.58, 0.01, 0.5, 5.2, F + 0.91, -4.5, 0x0a0b0c);
  K.box('paint', 0.9, 0.7, 0.34, 1.85, F + 1.9, -4.66, 0xf2f4f3);
  K.box('paint', 1.9, 0.7, 0.34, 5.5, F + 1.9, -4.66, 0xf2f4f3);
  K.box('metal', 0.72, 1.9, 0.68, 6.45, F + 0.95, -3.75, 0xd6dade, 1, 0.03);
  K.box('rubber', 0.01, 1.8, 0.01, 6.08, F + 1, -3.75, 0x222222);
  ob(4.35, -4.5, 4.9, 0.62, 0.9);
  ob(6.45, -3.75, 0.72, 0.68, 1.9);
  // bathroom
  K.at(5.8, F, 4.4, 0, () => {
    K.box('gloss', 1.8, 0.56, 0.8, -0.1, 0.28, 0, 0xfafafa, 1, 0.1);
    K.box('gloss', 1.55, 0.02, 0.56, -0.1, 0.565, 0, 0xd5dde0, 1, 0.01);
  });
  ob(5.7, 4.4, 1.8, 0.8, 0.56);
  K.at(6.5, F, 1.9, -Math.PI / 2, () => {
    K.cyl('gloss', 0.19, 0.14, 0.4, 0, 0.2, 0.1, 0xfafafa, 24);
    K.box('gloss', 0.4, 0.06, 0.48, 0, 0.42, 0.08, 0xf4f4f4, 1, 0.03);
    K.box('gloss', 0.42, 0.42, 0.18, 0, 0.62, -0.2, 0xfafafa, 1, 0.03);
  });
  K.box('gloss', 0.6, 0.14, 0.45, 2.6, F + 0.85, 4.58, 0xfafafa, 1, 0.05);
  K.cyl('gloss', 0.08, 0.11, 0.8, 2.6, F + 0.4, 4.65, 0xfafafa, 20);
  K.box('glass', 0.7, 0.9, 0.03, 2.6, F + 1.6, 4.83, 0xaab8bd);
  for (const [k, x, z] of [
    ['duck', 4.6, 2],
    ['chair', -2.4, 2.9],
    ['chair', -4.4, 1.2],
    ['box', -1.5, -2.5],
    ['ball', -3.6, -0.4],
    ['book', -3, -1],
    ['book', -5.4, -2.2],
    ['bottle', 3, -2],
  ])
    B.floaters.push([k, x, z]);
}
function door(B, x, z, ax, n) {
  const p = new THREE.Group(),
    k = new Kit();
  k.box('wood', 1.08, 2.12, 0.07, 0.54, 1.06, 0, n ? 0x7a4f2f : 0xa3482b, 1);
  for (const y of [0.55, 1.5]) k.box('wood', 0.74, 0.66, 0.09, 0.54, y, 0, n ? 0x6b4428 : 0x8f3c22, 1);
  for (const s of [-1, 1]) k.cyl('metal', 0.02, 0.02, 0.12, 0.97, 1.02, s * 0.075, 0xd9c17a, 10, Math.PI / 2);
  k.done(p);
  p.position.set(x, F, z);
  p.rotation.y = ax ? -Math.PI / 2 : 0;
  B.g.add(p);
  const a = ax ? [x - T / 2, z, x + T / 2, z + 1.1] : [x, z - T / 2, x + 1.1, z + T / 2],
    keep = [];
  B.rect(...a, q => keep.push(q));
  for (const q of keep) B.flow.obst[q] = F + 2.1;
  const it = {
    p: new THREE.Vector3(x + (ax ? 0 : 0.55), F + 1, z + (ax ? 0.55 : 0)),
    r: 2.1,
    mark: 'Door',
    label: 'open the door',
    hold: 0,
    open: false,
    gone: () => it.open,
    kind: 'door',
    fn: () => {
      it.open = true;
      for (const q of keep) B.flow.obst[q] = -99;
      B.flow.touch(keep[0] % N, (keep[0] / N) | 0, keep.at(-1) % N, (keep.at(-1) / N) | 0);
      it.t = p.rotation.y;
      it.anim = r => {
        p.rotation.y = it.t + r * (ax ? 1.75 : -1.75);
      };
      B.taskDone('door');
    },
  };
  B.items.push(it);
}
function garden(B) {
  const K = B.K;
  K.box('conc', 1.8, 0.1, 0.9, -3, 0.2, 5.66, 0xcfcac0, 2);
  K.box('roof', 1.9, 0.08, 1.1, -3, F + 2.45, 5.6, 0xffffff, 2);
  for (const s of [-0.85, 0.85]) K.box('wood', 0.07, 0.07, 0.9, -3 + s, F + 2.36, 5.55, 0xffffff);
  K.box('conc', 0.9, 0.1, 1.5, -7.6, 0.2, -2, 0xcfcac0, 2);
  for (const [x, z, h] of [
    [-13, 8, 7],
    [14, 6, 6.5],
    [-16, -8, 8],
    [13, -11, 7.5],
    [-5, -14, 7],
    [20, -3, 8],
    [-21, 2, 7],
  ])
    B.tree(x, z, h, 1);
  for (let i = 0; i < 16; i++) {
    const x = -22 + i * 3,
      z = 13.6;
    if (Math.abs(x + 3) < 1.6) continue;
    bush(K, x, B.y(x, z), z, 0.62);
  }
  for (const [a, b] of [
    [-24.5, -4.2],
    [-1.8, 24.5],
  ]) {
    const n = Math.round((b - a) / 0.16),
      y = -0.12;
    K.nc = true;
    for (let i = 0; i < n; i++) K.box('wood', 0.1, 0.95, 0.025, a + ((i + 0.5) * (b - a)) / n, y + 0.5, 14.4, 0xffffff);
    for (const h of [0.25, 0.75]) K.box('wood', b - a, 0.07, 0.03, (a + b) / 2, y + h, 14.42, 0xffffff);
    K.nc = false;
    K.solid(b - a, 1.1, 0.1, (a + b) / 2, y + 0.5, 14.4);
  }
  for (const [x, z] of [
    [-7.6, 5.9],
    [2.5, 6.1],
    [5.5, 6.1],
  ]) {
    K.box('wood', 1.1, 0.35, 0.4, x, 0.3, z, 0x9c6a40, 1);
    bush(K, x, 0.42, z, 0.36);
  }
  B.bench(-10, 1.6, Math.PI / 2);
  K.cyl('wood', 0.6, 0.6, 0.05, 10.5, B.y(10.5, -3) + 0.72, -3, 0xc79257, 30);
  K.cyl('metal', 0.04, 0.04, 0.7, 10.5, B.y(10.5, -3) + 0.36, -3, 0x33383b);
  B.bin(-1.2, 14.0);
  B.sewer(6, 19);
  B.car(12, 19.5, 0.02, 0x2f7d4d);
  lampPost(K, -10, -0.17, 15.6, -Math.PI / 2);
  for (const [x, z, w, r] of [
    [-20, 32, 11, Math.PI],
    [0, 33, 10, Math.PI],
    [19, 32, 12, Math.PI],
    [38, -2, 11, -Math.PI / 2],
    [-38, 0, 11, Math.PI / 2],
  ])
    house(K, w, 8, 2.9, x, -0.1, z, r, [0xe7ddc8, 0xd8c3a5, 0xcfd8d3, 0xe5cbb0][(rnd() * 4) | 0], [0xffffff, 0x8f9ba3][(rnd() * 2) | 0]);
  B.plane(-0.12, MAT.grass);
  for (const s of [-1, 1]) B.strip(s < 0 ? -130 : 25.55, 17, s < 0 ? -25.55 : 130, 25.5, -0.106, MAT.asphalt);
  {
    const a = [
        [-60, 23.7],
        [60, 23.7],
      ],
      b = [
        [60, 21.4],
        [-60, 21.4],
      ];
    B.cars = [
      ['sedan', -20, 23.7, 0, { path: a, sp: 6 }],
      ['suv', 34, 21.4, Math.PI, { path: b, sp: 5.4 }],
      ['van', -52, 23.7, 0, { path: a, sp: 6 }],
    ];
  }
  B.people = [
    [
      6,
      15.6,
      {
        path: [
          [-23, 15.6],
          [23, 15.6],
        ],
      },
    ],
    [
      -14,
      15.8,
      {
        path: [
          [-23, 15.6],
          [23, 15.6],
        ],
      },
    ],
  ];
  B.hills();
  B.forest(50, 46, 90, -0.1);
}
