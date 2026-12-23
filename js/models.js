// Vehicle models: car bodies and boat hulls are lofted from a few profile curves, so they are smooth from every side.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smooth } from './core.js';

// smooth curve through [x, value] points
const curve = pts => x => {
  if (x <= pts[0][0]) return pts[0][1];
  const n = pts.length;
  if (x >= pts[n - 1][0]) return pts[n - 1][1];
  let i = 0;
  while (x > pts[i + 1][0]) i++;
  const [x0, y0] = pts[i],
    [x1, y1] = pts[i + 1],
    t = (x - x0) / (x1 - x0),
    sl = j => (j <= 0 || j >= n - 1 ? 0 : (pts[j + 1][1] - pts[j - 1][1]) / (pts[j + 1][0] - pts[j - 1][0]));
  const m0 = sl(i) * (x1 - x0),
    m1 = sl(i + 1) * (x1 - x0),
    t2 = t * t,
    t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1;
};
const steps = (marks, max) => {
  const m = [...new Set(marks)].sort((a, b) => a - b),
    o = [m[0]];
  for (let i = 1; i < m.length; i++) {
    const n = Math.max(1, Math.ceil((m[i] - m[i - 1]) / max));
    for (let k = 1; k <= n; k++) o.push(lerp(m[i - 1], m[i], k / n));
  }
  return o;
};

export const CARS_SPEC = {
  sedan: {
    len: 2.2,
    wheels: [-1.32, 1.34],
    R: 0.335,
    belt: 0.93,
    top: [
      [-2.2, 0.78],
      [-2.12, 0.93],
      [-1.6, 0.99],
      [-1.28, 1.02],
      [-0.78, 1.36],
      [-0.3, 1.46],
      [0.2, 1.455],
      [0.52, 1.37],
      [1.06, 0.99],
      [1.3, 0.955],
      [1.85, 0.86],
      [2.1, 0.73],
      [2.2, 0.6],
    ],
    wind: [0.54, 1.05],
    back: [-1.27, -0.79],
    win: [
      [-1.02, -0.2],
      [-0.1, 0.74],
    ],
    doors: [-1.0, -0.15, 0.84],
  },
  suv: {
    len: 2.25,
    wheels: [-1.34, 1.38],
    R: 0.38,
    belt: 1.08,
    top: [
      [-2.25, 0.95],
      [-2.18, 1.12],
      [-2.02, 1.5],
      [-1.75, 1.72],
      [-0.9, 1.79],
      [0.1, 1.77],
      [0.45, 1.68],
      [1.0, 1.18],
      [1.3, 1.13],
      [1.9, 1.03],
      [2.15, 0.88],
      [2.25, 0.68],
    ],
    wind: [0.47, 0.98],
    back: [-2.13, -1.8],
    win: [
      [-1.62, -1.02],
      [-0.92, -0.12],
      [-0.02, 0.72],
    ],
    doors: [-0.97, -0.07, 0.84],
  },
  van: {
    len: 2.45,
    wheels: [-1.45, 1.55],
    R: 0.36,
    belt: 1.12,
    top: [
      [-2.45, 1.0],
      [-2.4, 1.95],
      [-2.25, 2.06],
      [-1, 2.12],
      [0.4, 2.1],
      [0.85, 1.98],
      [1.55, 1.26],
      [1.8, 1.16],
      [2.2, 1.02],
      [2.38, 0.82],
      [2.45, 0.62],
    ],
    wind: [0.92, 1.52],
    back: null,
    win: [[0.18, 1.12]],
    doors: [0.08, 1.18],
  },
};
export function carBody(K, type = 'sedan', col = 0xffffff) {
  const S = CARS_SPEC[type] || CARS_SPEC.sedan,
    L = S.len,
    top = curve(S.top),
    wid = curve([
      [-L, 0.68],
      [-L + 0.1, 0.8],
      [-L + 0.55, 0.87],
      [0, 0.895],
      [L - 0.75, 0.875],
      [L - 0.2, 0.79],
      [L, 0.64],
    ]),
    bot = curve([
      [-L, 0.44],
      [-L + 0.25, 0.29],
      [-L + 0.8, 0.235],
      [L - 0.8, 0.235],
      [L - 0.25, 0.27],
      [L, 0.4],
    ]);
  const xs = steps(
      [-L, -L + 0.03, -L + 0.1, L - 0.1, L - 0.03, L, ...S.win.flat(), ...S.wind, ...(S.back || []), ...S.wheels.flatMap(w => [w - 0.4, w, w + 0.4])],
      0.075
    ),
    SIDE = 9,
    ring = [];
  for (const x of xs) {
    const t = top(x),
      b = Math.min(S.belt, t - 0.05),
      y0 = Math.min(bot(x), b - 0.12),
      w = wid(x),
      g = t - b,
      wg = y => w * 0.965 - Math.max(0, y - b) * 0.36,
      q = [
        [0, y0],
        [w * 0.8, y0],
        [w - 0.03, y0 + 0.03],
      ];
    for (let i = 0; i < SIDE; i++) {
      const f = (i + 1) / SIDE,
        y = lerp(y0 + 0.03, b, f);
      q.push([w * (0.975 + 0.025 * Math.sin(f * 3.0)), y]);
    }
    const y1 = b + Math.min(0.045, g * 0.3),
      y2 = t - Math.min(0.075, g * 0.35),
      y3 = t - Math.min(0.022, g * 0.15);
    q.push([wg(y1), y1], [wg(y2), y2], [wg(y2) - Math.min(0.07, w * 0.1), y3], [wg(y2) * 0.55, t], [0, t + 0.012]);
    ring.push(q);
  }
  const V = ring[0].length,
    W = V * 2 - 2,
    pos = [],
    paint = [],
    glass = [],
    hole = [];
  ring.forEach((q, i) => {
    for (let j = 0; j < W; j++) {
      const s = j < V ? 1 : -1,
        [z, y] = q[j < V ? j : W - j];
      let X = xs[i],
        Y = y;
      const k = j < V ? j : W - j;
      if (k >= 2 && k <= 2 + SIDE)
        for (const c of S.wheels) {
          const dx = X - c,
            dy = Y - S.R,
            d = Math.hypot(dx, dy);
          if (d > S.R + 0.005 && d < S.R + 0.115) {
            const R = S.R + 0.06;
            X = c + (dx / d) * R;
            Y = Math.max(y * 0.2, S.R + (dy / d) * R);
          }
        }
      pos.push(X, Y, z * s);
    }
  });
  const inR = (x, r) => r && x > r[0] && x < r[1];
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < W; j++) {
      const a = i * W + j,
        b = i * W + ((j + 1) % W),
        c = a + W,
        d = b + W,
        k = j < V - 1 ? j : W - 1 - j,
        x = (xs[i] + xs[i + 1]) / 2,
        tri = [a, c, b, b, c, d];
      const cy = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1] + pos[d * 3 + 1]) / 4,
        cx = (pos[a * 3] + pos[b * 3] + pos[c * 3] + pos[d * 3]) / 4;
      if (k >= 1 && k <= 1 + SIDE && S.wheels.some(w => Math.hypot(cx - w, cy - S.R) < S.R + 0.05)) {
        hole.push(1);
        continue;
      }
      if ((k === 3 + SIDE && S.win.some(r => inR(x, r))) || (k >= 5 + SIDE && (inR(x, S.wind) || inR(x, S.back)))) glass.push(...tri);
      else paint.push(...tri);
    }
  const cap = (i, f) => {
    const o = i * W;
    for (let j = 1; j < V - 1; j++) {
      const a = o + j,
        b = o + j + 1,
        c = o + ((W - j) % W),
        d = o + ((W - j - 1) % W);
      paint.push(...(f ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
    }
  };
  cap(0, false);
  cap(xs.length - 1, true);
  const mk = ix => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(ix);
    const f = toCreasedNormals(g, 0.62);
    return f;
  };
  K.add('gloss', mk(paint), col);
  K.add('glass', mk(glass), 0x10181c);
  const nc = K.nc;
  K.nc = true;
  const F = L,
    w0 = wid(L - 0.12),
    T = type === 'van' ? 0.16 : type === 'suv' ? 0.12 : 0;
  for (const c of S.wheels)
    for (const s of [-1, 1]) {
      const g = new THREE.CylinderGeometry(S.R + 0.065, S.R + 0.065, 0.3, 26, 1, true, Math.PI * 0.44, Math.PI * 1.12);
      K.add('rubber', g, 0x060708, c, S.R, s * 0.72, Math.PI / 2);
      const f = new THREE.TorusGeometry(S.R + 0.062, 0.016, 6, 28, Math.PI * 1.12);
      K.add('rubber', f, 0x15181a, c, S.R, s * (wid(c) - 0.008), 0, 0, -0.19);
    }
  for (const s of [-1, 1]) {
    K.box('glass', 0.16, 0.115, 0.34, F - 0.115, 0.7 + T, s * (w0 - 0.15), 0xe9f2ff, 1, 0.045);
    K.box('metal', 0.02, 0.05, 0.22, F - 0.02, 0.7 + T, s * (w0 - 0.2), 0xffffff, 1, 0.01);
    K.box('gloss', 0.1, 0.13, 0.32, -F + 0.055, 0.8 + T, s * (w0 - 0.12), 0xb00610, 1, 0.035);
    K.box('gloss', 0.03, 0.035, 0.16, -F - 0.004, 0.755 + T, s * (w0 - 0.16), 0xffb060, 1, 0.01);
    K.box('gloss', 0.13, 0.11, 0.19, S.wind[1] - 0.28, S.belt + 0.06, s * 1.0, col, 1, 0.04);
    K.box('rubber', 0.05, 0.03, 0.12, S.wind[1] - 0.28, S.belt + 0.02, s * 0.9, 0x101214);
    for (const d of S.doors) K.box('rubber', 0.01, S.belt - 0.36, 0.006, d, (S.belt + 0.34) / 2, s * (wid(d) * 1.0 + 0.001), 0x0b0d0e);
    K.box('rubber', 1.95, 0.035, 0.02, 0, 0.265, s * 0.885, 0x141618);
    for (const d of S.doors.slice(0, -1)) K.box('metal', 0.16, 0.028, 0.022, d + 0.12, S.belt - 0.1, s * (wid(d) + 0.004), 0xc9ced2, 1, 0.008);
  }
  K.box('rubber', 0.04, 0.1, 0.78, F - 0.03, 0.52 + T * 0.4, 0, 0x0a0c0d, 1, 0.015);
  for (let i = 0; i < 4; i++) K.box('metal', 0.012, 0.012, 0.74, F - 0.006, 0.485 + i * 0.022 + T * 0.4, 0, 0x8d9499);
  K.box('paint', 0.015, 0.11, 0.5, F + 0.004, 0.39, 0, 0xf4f4ee, 1);
  K.box('paint', 0.015, 0.11, 0.5, -F - 0.004, 0.56, 0, 0xf4f4ee, 1);
  K.box('rubber', 0.05, 0.07, 1.2, -F + 0.02, 0.42, 0, 0x15181a, 1, 0.02);
  if (type === 'suv')
    for (const s of [-1, 1])
      K.tube(
        'metal',
        [
          [-1.7, 1.8, s * 0.55],
          [-1.4, 1.84, s * 0.56],
          [0.0, 1.84, s * 0.56],
          [0.25, 1.79, s * 0.55],
        ],
        0.018,
        0x33383b,
        14,
        8
      );
  K.nc = nc;
  K.solid(L * 2, S.belt, 1.76, 0, S.belt / 2 + 0.05, 0);
  K.solid(L * 1.05, top(0) - 0.2, 1.5, S.wind[0] - L * 0.5, top(0) / 2 + 0.1, 0);
}
export function wheel(K, R = 0.335, x = 0, y = 0, z = 0, s = 1) {
  const nc = K.nc;
  K.nc = true;
  const t = new THREE.TorusGeometry(R - 0.065, 0.068, 12, 32);
  K.add('rubber', t, 0x16181a, x, y, z);
  K.cyl('rubber', R - 0.07, R - 0.07, 0.12, x, y, z, 0x101214, 26, Math.PI / 2);
  K.cyl('metal', R - 0.1, R - 0.1, 0.02, x, y, z + s * 0.066, 0x9aa1a7, 24, Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.2566;
    K.add(
      'metal',
      new THREE.BoxGeometry(0.045, R - 0.12, 0.022),
      0xdfe4e8,
      x + (Math.sin(a) * (R - 0.12)) / 2,
      y + (Math.cos(a) * (R - 0.12)) / 2,
      z + s * 0.082,
      0,
      0,
      -a
    );
  }
  K.cyl('metal', 0.045, 0.05, 0.03, x, y, z + s * 0.085, 0xe8ecef, 14, Math.PI / 2);
  K.nc = nc;
}
export function carWheels(K, type = 'sedan') {
  const S = CARS_SPEC[type] || CARS_SPEC.sedan;
  for (const x of S.wheels) for (const s of [-1, 1]) wheel(K, S.R, x, S.R, s * 0.77, s);
}

// ---------- boats: origin at the water line, bow towards +x ----------
export function boatHull(K, o) {
  const { L0, L1, beam, col, deck, floor = 0.1, bowDeck = 0.9 } = o,
    pos = [],
    ix = [],
    ox = [],
    n = 44,
    hb = x => beam * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (x - o.mid) / (L1 - o.mid)), 2.2)), 0.62) * (1 - 0.1 * smooth(o.mid, -L0, x)),
    kl = x => -o.draft + Math.pow(Math.max(0, (x - o.mid) / (L1 - o.mid)), 2.4) * (o.draft + o.side * 0.82),
    gw = x => o.side * (1 + 0.28 * Math.pow(clamp((x + L0) / (L1 + L0), 0, 1), 2.4));
  const M = 9;
  for (let i = 0; i <= n; i++) {
    const x = lerp(-L0, L1, 1 - Math.pow(1 - i / n, 1.35)),
      b = Math.max(hb(x), 0.004),
      k = Math.min(kl(x), gw(x) - 0.02),
      g = gw(x),
      c = lerp(k, g, 0.36),
      open = x < bowDeck,
      fl = open ? floor : g + 0.035 * Math.sin(Math.PI * clamp((x - bowDeck) / (L1 - bowDeck), 0, 1));
    for (const [z, y] of [
      [0, k],
      [b * 0.5, lerp(k, c, 0.42)],
      [b * 0.88, c],
      [b * 0.93, c + 0.02],
      [b * 1.0, g],
      [b * 1.03, g + 0.03],
      [Math.max(b - 0.08, 0), g + 0.035],
      [Math.max(b - 0.11, 0), open ? fl : g + 0.03],
      [0, fl],
    ])
      pos.push(x, y, z);
  }
  const V = M * 2 - 2,
    P = [];
  for (let i = 0; i <= n; i++)
    for (let j = 0; j < V; j++) {
      const k = j < M ? j : V - j,
        s = j < M ? 1 : -1,
        q = (i * M + k) * 3;
      P.push(pos[q], pos[q + 1], pos[q + 2] * s);
    }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < V; j++) {
      const a = i * V + j,
        b = i * V + ((j + 1) % V),
        c = a + V,
        d = b + V,
        k = j < M - 1 ? j : V - 1 - j;
      (k < 4 ? ix : ox).push(a, c, b, b, c, d);
    }
  for (let j = 0; j < M - 1; j++) {
    const a = j,
      b = j + 1,
      c = (V - j) % V,
      d = (V - j - 1) % V;
    ix.push(a, b, c, b, d, c);
  }
  const mk = I => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    return toCreasedNormals(g, 0.5);
  };
  K.add('gloss', mk(ix), col);
  K.add('gloss', mk(ox), deck);
}
const seat = (K, x, z, c) => {
  K.box('cloth', 0.46, 0.16, 0.48, x, 0.3, z, c, 1, 0.05);
  K.box('cloth', 0.12, 0.46, 0.48, x - 0.24, 0.52, z, c, 1, 0.05);
};
export const MODELS = {
  boat(K, c) {
    K.nc = true;
    boatHull(K, { L0: 2.15, L1: 2.55, mid: 0.1, beam: 0.92, draft: 0.34, side: 0.48, col: c, deck: 0xf4f1ea, floor: 0.1, bowDeck: 0.75 });
    K.box('gloss', 3.6, 0.05, 0.02, -0.25, 0.3, 0.915, 0xffffff, 1);
    K.box('gloss', 3.6, 0.05, 0.02, -0.25, 0.3, -0.915, 0xffffff, 1);
    seat(K, -0.35, 0.4, 0xf4f1ea);
    seat(K, -0.35, -0.4, 0xf4f1ea);
    K.box('cloth', 0.5, 0.2, 1.45, -1.45, 0.28, 0, 0xe8e2d4, 1, 0.06);
    K.box('gloss', 0.35, 0.42, 0.62, 0.52, 0.36, -0.4, 0xf4f1ea, 1, 0.08);
    K.add('metal', new THREE.TorusGeometry(0.15, 0.016, 8, 26), 0x20262a, 0.3, 0.62, -0.4, 0, Math.PI / 2 - 0.35, 0);
    const w = new THREE.CylinderGeometry(0.95, 1.02, 0.4, 26, 1, true, Math.PI * 0.5 - 0.95, 1.9);
    K.add('pane', w, 0xbfe0ea, 0.05, 0.76, 0);
    K.tube(
      'metal',
      [
        [0.62, 0.97, -0.74],
        [0.92, 0.98, -0.35],
        [1.0, 0.985, 0],
        [0.92, 0.98, 0.35],
        [0.62, 0.97, 0.74],
      ],
      0.014,
      0xd9dee2,
      24,
      8
    );
    K.box('gloss', 0.34, 0.46, 0.34, -2.36, 0.62, 0, 0x1a1e21, 1, 0.09);
    K.box('gloss', 0.345, 0.06, 0.345, -2.36, 0.64, 0, c, 1, 0.02);
    K.box('metal', 0.14, 0.85, 0.1, -2.33, 0.05, 0, 0x2a2f33, 1, 0.03);
    K.cyl('metal', 0.05, 0.03, 0.34, -2.4, -0.38, 0, 0x2a2f33, 14, 0, Math.PI / 2);
    for (let i = 0; i < 3; i++)
      K.add(
        'metal',
        new THREE.BoxGeometry(0.02, 0.2, 0.07),
        0xb9c0c5,
        -2.58,
        -0.38 + Math.cos(i * 2.094) * 0.1,
        Math.sin(i * 2.094) * 0.1,
        i * 2.094,
        0.5,
        0
      );
    for (const s of [-1, 1])
      K.tube(
        'metal',
        [
          [0.95, 0.55, s * 0.74],
          [1.1, 0.8, s * 0.68],
          [1.8, 0.86, s * 0.44],
          [2.4, 0.84, 0],
        ],
        0.014,
        0xe3e7ea,
        20,
        8
      );
    K.nc = false;
  },
  jet(K, c) {
    K.nc = true;
    boatHull(K, { L0: 1.25, L1: 1.55, mid: -0.1, beam: 0.48, draft: 0.22, side: 0.24, col: c, deck: 0x1c2023, floor: 0.26, bowDeck: -9 });
    K.box('gloss', 1.5, 0.3, 0.4, 0.28, 0.4, 0, c, 1, 0.13);
    K.box('rubber', 1.15, 0.16, 0.34, -0.45, 0.56, 0, 0x121416, 1, 0.07);
    K.box('gloss', 0.5, 0.2, 0.34, 0.72, 0.56, 0, 0xf4f1ea, 1, 0.08);
    K.tube(
      'rubber',
      [
        [0.42, 0.86, -0.36],
        [0.5, 0.88, -0.12],
        [0.5, 0.88, 0.12],
        [0.42, 0.86, 0.36],
      ],
      0.018,
      0x15181a,
      12,
      8
    );
    K.box('gloss', 0.16, 0.22, 0.16, 0.52, 0.76, 0, 0x1c2023, 1, 0.04);
    K.add('pane', new THREE.CylinderGeometry(0.26, 0.3, 0.2, 16, 1, true, 0.7, 1.75), 0x20303a, 0.56, 0.86, 0);
    K.nc = false;
  },
  duck(K) {
    K.nc = true;
    const b = new THREE.SphereGeometry(1.15, 40, 28),
      p = b.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        t = Math.max(0, -x - 0.35);
      p.setXYZ(i, x * 1.15, p.getY(i) * 0.68 + t * t * 1.05, p.getZ(i) * 0.85);
    }
    b.computeVertexNormals();
    K.add('gloss', b, 0xffc107, 0, 0.22, 0);
    K.add('gloss', new THREE.SphereGeometry(0.62, 32, 22), 0xffc107, 0.72, 1.42, 0);
    const k = new THREE.SphereGeometry(0.24, 20, 12);
    k.scale(1.3, 0.42, 1.1);
    K.add('gloss', k, 0xf2590c, 1.36, 1.34, 0);
    for (const s of [-1, 1]) {
      K.add('rubber', new THREE.SphereGeometry(0.085, 14, 10), 0x080808, 1.16, 1.6, s * 0.3);
      K.add('gloss', new THREE.SphereGeometry(0.026, 8, 6), 0xffffff, 1.235, 1.635, s * 0.3);
      const w = new THREE.SphereGeometry(0.55, 20, 14);
      w.scale(1.1, 0.62, 0.22);
      K.add('gloss', w, 0xf0ae00, -0.2, 0.42, s * 0.95);
    }
    K.box('rubber', 0.8, 0.1, 0.55, -0.3, 0.99, 0, 0x2a2f33, 1, 0.04);
    K.nc = false;
  },
};
