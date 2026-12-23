// Human bodies grown from signed distance functions (smooth skin, face, hair, clothes) and skinned to 14 bones.
import * as THREE from 'three';
import { clamp, lerp } from './core.js';
import { wet } from './gfx.js';

export const REG = { skin: 0, top: 1, legs: 2, shoe: 3, hair: 4, lips: 5, sole: 6, white: 7, iris: 8, dark: 9 };
// bone: [parent, x, y, z] in the bind pose (metres, feet at 0, facing +z)
const J = {
  hips: [-1, 0, 0.95, 0],
  spine: [0, 0, 1.08, 0],
  chest: [1, 0, 1.24, 0],
  head: [2, 0, 1.5, -0.005],
  armL: [2, 0.182, 1.415, -0.012],
  armR: [2, -0.182, 1.415, -0.012],
  foreL: [4, 0.3, 1.155, -0.02],
  foreR: [5, -0.3, 1.155, -0.02],
  legL: [0, 0.092, 0.92, 0],
  legR: [0, -0.092, 0.92, 0],
  shinL: [8, 0.102, 0.5, 0.008],
  shinR: [9, -0.102, 0.5, 0.008],
  footL: [10, 0.108, 0.085, -0.018],
  footR: [11, -0.108, 0.085, -0.018],
};
export const BONES = Object.keys(J),
  BI = Object.fromEntries(BONES.map((k, i) => [k, i]));

const hyp = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c); // Math.hypot is far too slow here
// ---- distance functions
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const cone = (x, y, z, a, b, r0, r1) => {
  const X = x - a[0],
    Y = y - a[1],
    Z = z - a[2],
    bx = b[0] - a[0],
    by = b[1] - a[1],
    bz = b[2] - a[2],
    h = clamp((X * bx + Y * by + Z * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return hyp(X - bx * h, Y - by * h, Z - bz * h) - (r0 + (r1 - r0) * h);
};
const ell = (x, y, z, c, r) => {
  const X = (x - c[0]) / r[0],
    Y = (y - c[1]) / r[1],
    Z = (z - c[2]) / r[2],
    k0 = hyp(X, Y, Z),
    k1 = hyp(X / r[0], Y / r[1], Z / r[2]);
  return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};
// naive surface nets: a smooth mesh of f = 0
function nets(f, lo, hi, h) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / h) + 1),
    [nx, ny, nz] = n,
    g = new Float32Array(nx * ny * nz),
    id = new Int32Array(nx * ny * nz).fill(-1),
    pos = [],
    ix = [],
    at = (i, j, k) => (k * ny + j) * nx + i;
  // blocks of 4x4x4 that are clearly inside or outside are filled without evaluating every point
  const B = 4,
    far = h * B * 1.45;
  for (let K = 0; K < nz; K += B)
    for (let Q = 0; Q < ny; Q += B)
      for (let I = 0; I < nx; I += B) {
        const c = f(lo[0] + (I + 1.5) * h, lo[1] + (Q + 1.5) * h, lo[2] + (K + 1.5) * h),
          s = Math.abs(c) > far;
        for (let k = K; k < Math.min(nz, K + B); k++)
          for (let j = Q; j < Math.min(ny, Q + B); j++)
            for (let i = I; i < Math.min(nx, I + B); i++) g[at(i, j, k)] = s ? c : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
      }
  const C = [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [0, 0, 1],
      [1, 0, 1],
      [0, 1, 1],
      [1, 1, 1],
    ],
    E = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [0, 2],
      [1, 3],
      [4, 6],
      [5, 7],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = at(i, j, k);
        let m = 0;
        for (let q = 0; q < 8; q++) if ((v[q] = g[o + (q & 1) + ((q >> 1) & 1) * nx + (q >> 2) * nx * ny]) < 0) m++;
        if (m === 0 || m === 8) continue;
        let x = 0,
          y = 0,
          z = 0,
          c = 0;
        for (const [a, b] of E)
          if (v[a] < 0 !== v[b] < 0) {
            const t = v[a] / (v[a] - v[b]);
            x += lerp(C[a][0], C[b][0], t);
            y += lerp(C[a][1], C[b][1], t);
            z += lerp(C[a][2], C[b][2], t);
            c++;
          }
        id[at(i, j, k)] = pos.length / 3;
        pos.push(lo[0] + (i + x / c) * h, lo[1] + (j + y / c) * h, lo[2] + (k + z / c) * h);
      }
  const quad = (a, b, c, d, s) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    s ? ix.push(a, b, c, a, c, d) : ix.push(a, c, b, a, d, c);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const s = g[at(i, j, k)] < 0;
        if (s !== g[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s);
        if (s !== g[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], s);
        if (s !== g[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s);
      }
  const nr = new Float32Array(pos.length),
    e = h * 0.45;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i],
      y = pos[i + 1],
      z = pos[i + 2],
      a = f(x + e, y, z) - f(x - e, y, z),
      b = f(x, y + e, z) - f(x, y - e, z),
      c = f(x, y, z + e) - f(x, y, z - e),
      l = hyp(a, b, c) || 1;
    nr[i] = a / l;
    nr[i + 1] = b / l;
    nr[i + 2] = c / l;
  }
  return { pos, ix, nr };
}

// ---- body: skin, top, legs and shoes are separate closed meshes that overlap, so every hem and collar has a clean edge
// a primitive is { g: garment, b: bone, d: distance, k: how softly it melts into the others }
function bodyPrims(o) {
  const w = o.woman ? 1 : 0,
    f = o.fat || 0,
    P = [],
    T = REG.top,
    S = REG.skin,
    Q = REG.legs,
    add = (g, bone, d, k = 0.016) => P.push({ g, b: BI[bone], d, k }),
    C = (a, b, r0, r1) => (x, y, z) => cone(x, y, z, a, b, r0, r1),
    L = (c, r) => (x, y, z) => ell(x, y, z, c, r),
    sh = w ? 0.16 : 0.186,
    loose = o.coat || o.pat?.includes(3) ? 0.01 : 0.004;
  // tube with flat ends, for sleeves and trouser legs; t1 is where it is cut (1 = at b)
  const tube = (a, b, r0, r1, t1) => {
    const v = b.map((q, i) => q - a[i]),
      l = hyp(...v);
    return (x, y, z) => {
      const t = ((x - a[0]) * v[0] + (y - a[1]) * v[1] + (z - a[2]) * v[2]) / (l * l);
      return Math.max(cone(x, y, z, a, b, r0, r1), (t - t1) * l);
    };
  };
  // torso
  add(T, 'chest', L([0, 1.29, -0.004], [(w ? 0.138 : 0.166) + f * 0.3 + loose, 0.178, 0.108 + f * 0.5 + loose]), 0.05);
  add(T, 'chest', C([-sh * 0.68, 1.398, -0.014], [sh * 0.68, 1.398, -0.014], 0.05 + loose, 0.05 + loose), 0.05);
  for (const q of [-1, 1]) add(T, 'chest', C([q * 0.055, 1.462, -0.02], [q * sh * 0.8, 1.408, -0.016], 0.03, 0.04), 0.05);
  add(T, 'spine', L([0, 1.1, 0], [(w ? 0.116 : 0.142) + f + loose, 0.18, 0.094 + f * 1.25 + loose]), 0.06);
  if (w) for (const q of [-1, 1]) add(T, 'chest', L([q * 0.06, 1.283, 0.066], [0.056, 0.058, 0.05]), 0.035);
  else for (const q of [-1, 1]) add(T, 'chest', L([q * 0.07, 1.32, 0.062], [0.074, 0.06, 0.04]), 0.05);
  const hem = o.coat ? 0.69 : o.dress ? 0.5 : 0.872,
    hr = (w ? 0.15 : 0.152) + loose;
  add(
    T,
    'hips',
    (x, y, z) => {
      const t = clamp((1.06 - y) / (1.06 - hem), 0, 1),
        r =
          hr +
          f * 0.9 +
          t * (o.dress ? 0.08 : o.coat ? 0.03 : 0.008) -
          Math.max(0, y - 1) * 0.3 +
          (o.dress ? 0.008 * Math.sin(Math.atan2(x, z) * 9) * t : 0);
      return Math.max((hyp(x / 1.14, z / 0.75) - r) * 0.82, hem - y, y - 1.18);
    },
    0.05
  );
  for (const [q, k] of [
    [1, 'L'],
    [-1, 'R'],
  ]) {
    const F = J['fore' + k].slice(1),
      W = [q * 0.378, 0.925, 0.022],
      Sx = q * sh,
      A = [Sx * 0.98, 1.386, -0.014],
      H = J['leg' + k].slice(1),
      N = J['shin' + k].slice(1),
      G = J['foot' + k].slice(1),
      an = [G[0], G[1] + 0.018, G[2]];
    if (o.sleeve === 0) {
      add(T, 'arm' + k, tube(A, F, w ? 0.047 : 0.056, w ? 0.049 : 0.057, 0.66), 0.045);
      add(S, 'arm' + k, C(A, F, w ? 0.034 : 0.04, w ? 0.031 : 0.036));
      add(S, 'arm' + k, L([lerp(A[0], F[0], 0.45), lerp(A[1], F[1], 0.45), -0.004], w ? [0.03, 0.06, 0.033] : [0.038, 0.075, 0.042]), 0.02);
      add(S, 'fore' + k, C(F, W, 0.0365, 0.025), 0.012);
      add(S, 'fore' + k, L([lerp(F[0], W[0], 0.28), lerp(F[1], W[1], 0.28), -0.004], [0.036, 0.07, 0.038]), 0.02);
    } else {
      const a = loose;
      add(T, 'arm' + k, C(A, F, (w ? 0.043 : 0.052) + a, (w ? 0.037 : 0.043) + a), 0.045);
      add(T, 'fore' + k, tube(F, W, (w ? 0.037 : 0.042) + a, 0.034 + a * 0.6, 0.94), 0.01);
      if (o.pat?.includes(3) || o.coat)
        add(T, 'fore' + k, tube([lerp(F[0], W[0], 0.84), lerp(F[1], W[1], 0.84), lerp(F[2], W[2], 0.84)], W, 0.039, 0.037, 0.96), 0.004);
      add(S, 'fore' + k, C([lerp(F[0], W[0], 0.6), lerp(F[1], W[1], 0.6), 0], W, 0.03, 0.025));
    }
    add(S, 'fore' + k, C(W, [q * 0.402, 0.868, 0.036], 0.025, 0.02), 0.012);
    const th = (w ? 0.083 : 0.081) + f * 0.4;
    if (o.bare || o.shorts) {
      add(S, 'leg' + k, C(H, N, th - 0.008, 0.05));
      add(S, 'leg' + k, L([N[0], N[1] + 0.005, 0.012], [0.047, 0.055, 0.05]), 0.02);
      add(S, 'shin' + k, C(N, an, 0.046, 0.034), 0.012);
      add(S, 'shin' + k, L([N[0], 0.355, -0.024], [0.043, 0.105, 0.046]), 0.025);
    }
    if (o.shorts) add(Q, 'leg' + k, tube(H, N, th + 0.01, 0.08, 0.84), 0.03);
    else if (!o.bare) {
      add(Q, 'leg' + k, C([H[0], H[1], -0.004], N, th + 0.002, 0.061), 0.03);
      add(Q, 'shin' + k, tube(N, an, 0.06, 0.054, 0.99), 0.01);
      add(Q, 'leg' + k, L([H[0] * 0.92, 0.905, -0.05], [0.08, 0.085, 0.062]), 0.04);
    }
    // trainers: thick sole, toe box, tongue
    add(REG.shoe, 'foot' + k, (x, y, z) =>
      Math.max(
        smin(
          smin(
            cone(x, y, z, [q * 0.107, 0.052, -0.05], [q * 0.117, 0.044, 0.07], 0.042, 0.041),
            ell(x, y, z, [q * 0.121, 0.038, 0.118], [0.045, 0.036, 0.062]),
            0.03
          ),
          cone(x, y, z, [q * 0.108, 0.06, -0.032], [q * 0.11, 0.112, -0.024], 0.043, 0.045),
          0.03
        ),
        0.016 - y
      )
    );
    add(REG.sole, 'foot' + k, (x, y, z) => {
      const t = clamp((z + 0.09) / 0.27, 0, 1),
        cx = q * lerp(0.106, 0.122, t),
        r = 0.046 + 0.007 * Math.sin(t * 5.4 + 0.4);
      const X = Math.abs(x - cx) - r + 0.02,
        Z = Math.abs(z - 0.045) - 0.125;
      return Math.max(hyp(Math.max(X, 0), Math.max(Z, 0)) - 0.02 + Math.min(Math.max(X, Z), 0) * 0.1, Math.abs(y - 0.013) - 0.0135);
    });
  }
  if (!o.bare) add(Q, 'hips', L([0, 0.955, -0.006], [(w ? 0.152 : 0.14) + f * 0.8, 0.1, 0.1 + f * 0.8]), 0.04);
  add(S, 'chest', C([0, 1.4, -0.016], [0, 1.555, -0.004], w ? 0.046 : 0.055, w ? 0.042 : 0.05));
  const col = o.pat?.includes(3) || o.coat ? 2 : o.pat?.some(q => q === 2 || q === 4) ? 1 : 0,
    nk = w ? 0.054 : 0.062;
  return { P, nk, col, hem };
}
// hand: palm, four fingers with knuckles slightly bent, thumb
function handField(s, w) {
  const c = [s * 0.402, 0.86, 0.036],
    q = w ? 0.88 : 1,
    F = [
      [-0.026, -0.074, 0.92],
      [-0.009, -0.084, 1],
      [0.008, -0.079, 0.96],
      [0.0235, -0.064, 0.82],
    ];
  return (x, y, z) => {
    const X = ((x - c[0]) * s) / q,
      Y = (y - c[1]) / q,
      Z = (z - c[2]) / q;
    let d = ell(X, Y, Z, [0, -0.012, 0], [0.0165, 0.046, 0.037]);
    d = smin(d, cone(X, Y, Z, [-0.004, 0.05, -0.004], [0, 0.012, 0], 0.0225, 0.022), 0.02);
    for (const [fz, fy, k] of F) {
      d = smin(d, cone(X, Y, Z, [0.001, -0.04, -fz], [-0.003, lerp(-0.04, fy, 0.55) - 0.006, -fz * 1.08], 0.009 * k, 0.0082 * k), 0.007);
      d = Math.min(
        d,
        smin(cone(X, Y, Z, [-0.003, lerp(-0.04, fy, 0.55) - 0.006, -fz * 1.08], [-0.012, fy - 0.02, -fz * 1.06], 0.0082 * k, 0.0068 * k), d, 0.004)
      );
    }
    d = smin(d, cone(X, Y, Z, [-0.004, 0.004, 0.026], [-0.013, -0.026, 0.046], 0.0125, 0.0098), 0.012);
    d = smin(d, cone(X, Y, Z, [-0.013, -0.026, 0.046], [-0.018, -0.05, 0.05], 0.0098, 0.0076), 0.004);
    return d * q;
  };
}
function headField(o) {
  const w = o.woman ? 1 : 0,
    y0 = 1.632,
    K = 0.022;
  return (x, Y, z) => {
    const y = Y - y0,
      a = Math.abs(x);
    let d = ell(x, y, z, [0, 0.034, -0.014], [0.0755, 0.087, 0.0945]);
    d = smin(d, ell(x, y, z, [0, -0.034, 0.02], [w ? 0.054 : 0.06, 0.076, 0.066]), 0.03);
    d = smin(d, ell(x, y, z, [0, -0.094, 0.05], [w ? 0.018 : 0.024, 0.02, 0.02]), 0.03);
    d = smin(d, ell(a, y, z, [0.036, -0.018, 0.056], [0.026, 0.026, 0.024]), 0.02);
    d = smin(d, cone(a, y, z, [0, 0.032, 0.079], [0.036, 0.034, 0.066], 0.01, 0.009), 0.014);
    d = -smin(-d, ell(a, y, z, [0.0305, 0.01, 0.094], [0.017, 0.0115, 0.017]), 0.01);
    d = smin(d, cone(x, y, z, [0, 0.018, 0.083], [0, -0.02, w ? 0.099 : 0.104], 0.0065, 0.0115), 0.011);
    d = smin(d, ell(a, y, z, [0.009, -0.024, 0.092], [0.0075, 0.0065, 0.009]), 0.006);
    d = smin(d, cone(a, y, z, [0, -0.0505, 0.0845], [0.017, -0.0525, 0.077], 0.0062, 0.0038), 0.006);
    d = smin(d, cone(a, y, z, [0, -0.061, 0.0825], [0.014, -0.059, 0.077], 0.0068, 0.004), 0.006);
    d = smin(d, ell(a, y, z, [0.0785, 0.0, -0.01], [0.0085, 0.028, 0.0175]), 0.008);
    return smin(d, cone(x, y, z, [0, -0.06, -0.01], [0, -0.16, -0.012], w ? 0.044 : 0.052, w ? 0.045 : 0.053), K);
  };
}
// hair: a shell over the skull, thicker on top, cut along a hairline with temples and sideburns
function hairField(o) {
  const st = o.hair,
    y0 = 1.632,
    sm = (p, q, v) => {
      v = clamp((v - p) / (q - p), 0, 1);
      return v * v * (3 - 2 * v);
    };
  return (x, Y, z) => {
    const y = Y - y0,
      a = Math.abs(x),
      top = sm(-0.005, 0.075, y),
      sd = Math.sin(x * 330 + Math.sin(z * 55 + y * 20) * 2.4 + y * 40) * 0.0011 + Math.sin(x * 120 + z * 70 + Math.sin(y * 60) * 2) * 0.0013;
    let skull = ell(x, y, z, [0, 0.034, -0.014], [0.0755, 0.087, 0.0945]);
    let th =
      st === 3
        ? lerp(0.0035, 0.0075, top)
        : st === 1 || st === 2
          ? lerp(0.009, 0.017, top)
          : lerp(0.0045, 0.02, top) + 0.015 * Math.exp(-(((z - 0.062) / 0.04) ** 2)) * top * (0.75 + 0.5 * sm(-0.05, 0.05, x));
    if (st === 1 || st === 0) th -= 0.006 * Math.exp(-(((x - (st ? 0 : 0.03)) / 0.0065) ** 2)) * top;
    let d = skull - th + sd * (st === 3 ? 0.4 : 1);
    const hl = 0.0605 + 0.008 * sm(0.02, 0.045, a) - 0.055 * sm(0.05, 0.068, a),
      zf = st === 1 || st === 2 ? 0.04 : 0.026;
    d = Math.max(d, Math.min(hl - y, z - zf));
    const low = z > -0.012 ? (st === 1 ? -0.05 : -0.022) : lerp(-0.022, -0.068, sm(-0.012, -0.055, z));
    d = Math.max(d, (low - y) * 0.9);
    if (st !== 1) d = Math.max(d, -ell(a, y, z, [0.082, -0.004, -0.006], [0.014, 0.033, 0.0205]));
    if (st === 1) {
      const g = Math.atan2(x, -(z + 0.03)),
        t = clamp((0.05 - y) / 0.3, 0, 1),
        cl = 0.0035 * Math.sin(g * 17 + Math.sin(y * 18) * 1.6) + 0.002 * Math.sin(g * 41 + y * 25);
      let q = Math.max(
        (hyp(x / 1.12, (z + 0.03) * 1.22 - t * 0.01) - (0.0865 + 0.016 * Math.sin(t * 3.0) - t * t * 0.012)) * 0.8 - cl,
        y - 0.07,
        -0.262 + 0.018 * Math.sin(g * 9) - y,
        z - 0.01 - Math.max(0, a - 0.05) * 0.55 + t * 0.012
      );
      d = smin(d, q, 0.018);
    }
    if (st === 2) {
      const X = x,
        Yb = y - 0.088,
        Zb = z + 0.098,
        r = hyp(X, Yb, Zb);
      d = smin(d, r - 0.036 + 0.003 * Math.sin(Math.atan2(X, Yb) * 5 + r * 120 + Zb * 60), 0.01);
    }
    if (st === 4) {
      d = Math.max(
        ell(x, y, z, [0, 0.04, -0.012], [0.0885, 0.094, 0.1065]) +
          0.0012 * Math.min(1, Math.abs(Math.sin(Math.atan2(x, z + 0.012) * 3)) * 8) -
          0.0012,
        0.046 - y + z * 0.06
      );
      d = Math.min(d, hyp(x, y - 0.135, z + 0.012) - 0.007);
    }
    return d;
  };
}
const cache = {};
function build(key, o) {
  if (cache[key]) return cache[key];
  const pos = [],
    nr = [],
    ix = [],
    reg = [],
    sh = [],
    si = [],
    sw = [],
    put = (m, fn) => {
      const b = pos.length / 3;
      for (let i = 0; i < m.pos.length; i += 3) {
        const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]],
          n = [m.nr[i], m.nr[i + 1], m.nr[i + 2]],
          q = fn(p, n);
        pos.push(...p);
        nr.push(...n);
        reg.push(q.r);
        sh.push(q.s ?? 1);
        si.push(...q.i);
        sw.push(...q.w);
      }
      for (const v of m.ix) ix.push(v + b);
    };
  const { P, nk, col, hem } = bodyPrims(o),
    D = new Float32Array(P.length),
    fold = (x, y, z) =>
      0.003 *
      Math.sin(y * 41 + Math.sin(x * 19 + z * 11) * 2.4) *
      Math.sin(x * 23 + z * 27 + y * 13) *
      (0.35 +
        Math.exp(-(((y - 1.02) / 0.07) ** 2)) +
        Math.exp(-(((y - 1.16) / 0.06) ** 2)) * (Math.abs(x) > 0.2 ? 1 : 0) +
        Math.exp(-(((y - 0.5) / 0.07) ** 2)) +
        Math.exp(-(((y - 0.17) / 0.05) ** 2))) *
      (Math.abs(x) < 0.23 && y > 0.6
        ? clamp((y - hem - 0.012) / 0.05, 0, 1) * clamp((1.45 - y) / 0.05, 0, 1)
        : y > 0.6
          ? clamp(Math.abs(y - (o.sleeve === 0 ? 1.225 : 0.95)) / 0.04 - 0.3, 0, 1)
          : clamp((y - 0.125) / 0.04, 0, 1));
  const layer = g => {
    const all = P.map((p, i) => [p, i]).filter(q => q[0].g === g),
      top = g === REG.top,
      cloth = top || g === REG.legs;
    return (x, y, z) => {
      let m = 9;
      for (const [p, i] of all) {
        const d = (D[i] = p.d(x, y, z));
        m = m > 8 ? d : smin(m, d, p.k);
      }
      if (cloth) m += fold(x, y, z);
      return top ? Math.max(m, (y + (z + 0.012) * 0.4 - 1.468) * 0.9) : m;
    };
  };
  // bands (collar, straps, peak of a cap): a closed outline moved along a path, sharp at any distance
  const sweep = (n, m, f, info) => {
    const pos = [],
      ix = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) pos.push(...f(i / n, j));
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const a = i * m + j,
          b = i * m + ((j + 1) % m);
        ix.push(a, a + m, b, b, a + m, b + m);
      }
    for (const [o0, fl] of [
      [0, 0],
      [n * m, 1],
    ])
      for (let j = 1; j < m - 1; j++) fl ? ix.push(o0, o0 + j + 1, o0 + j) : ix.push(o0, o0 + j, o0 + j + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    let c = 0;
    const na = g.attributes.normal.array;
    put({ pos, nr: [...na], ix }, info);
    return c;
  };
  const chest = r => () => ({ r, i: [BI.chest, 0, 0, 0], w: [1, 0, 0, 0] });
  {
    // profile of the collar: [distance from the neck, height]
    const pr =
        col === 0
          ? [
              [-0.004, -0.012],
              [0.004, -0.014],
              [0.01, -0.008],
              [0.011, 0.001],
              [0.006, 0.008],
              [-0.001, 0.008],
              [-0.005, 0.002],
            ]
          : col === 1
            ? [
                [-0.002, -0.018],
                [0.006, -0.018],
                [0.015, -0.012],
                [0.013, 0.01],
                [0.004, 0.027],
                [-0.002, 0.027],
                [-0.003, 0.008],
              ]
            : [
                [-0.003, -0.02],
                [0.007, -0.02],
                [0.01, 0.01],
                [0.01, 0.04],
                [0.005, 0.045],
                [0.001, 0.042],
                [0.0, 0.01],
              ],
      gap = col === 0 ? 0 : col === 1 ? 0.2 : 0.1;
    sweep(
      56,
      7,
      (t, j) => {
        const a = gap + t * (6.28318 - gap * 2),
          f = Math.cos(a),
          [d, h] = pr[j],
          open = col === 1 ? Math.max(0, f) ** 3 * Math.max(0, h) * 0.45 : col === 2 ? Math.max(0, f) ** 6 * Math.max(0, h) * 0.35 : 0,
          R = nk + d + open,
          z = R * f * 1.03 - 0.012;
        return [R * Math.sin(a), 1.462 + h - (z + 0.012) * 0.4 - (col === 1 ? Math.max(0, f) ** 8 * Math.max(0, 0.012 + h * 0.2) : 0), z];
      },
      chest(REG.top)
    );
  }
  const box = {
    [REG.skin]: [[-0.42, 0.06, -0.1], [0.42, 1.575, 0.1], 0.018],
    [REG.top]: [[-0.44, o.dress ? 0.47 : o.coat ? 0.66 : 0.84, -0.2], [0.44, 1.535, 0.2], 0.018],
    [REG.legs]: [[-0.24, 0.06, -0.17], [0.24, 1.08, 0.16], 0.02],
    [REG.shoe]: [[-0.2, 0.0, -0.11], [0.2, 0.175, 0.2], 0.011],
    [REG.sole]: [[-0.2, -0.012, -0.11], [0.2, 0.04, 0.2], 0.01],
  };
  for (const g of [REG.skin, REG.top, REG.legs, REG.shoe, REG.sole]) {
    const own = P.map((p, i) => [p, i]).filter(q => q[0].g === g);
    if (!own.length) continue;
    const f = layer(g),
      [lo, hi, h] = box[g];
    put(nets(f, lo, hi, h), p => {
      f(...p);
      let dm = 9;
      for (const [, i] of own) dm = Math.min(dm, D[i]);
      const W = {};
      for (const [q, i] of own) {
        const e = Math.exp(-(D[i] - dm) * 62);
        if (e > 0.02) W[q.b] = Math.max(W[q.b] || 0, e);
      }
      const l = Object.entries(W)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);
      while (l.length < 4) l.push([0, 0]);
      const t = l.reduce((a, b) => a + b[1], 0);
      return { r: g, i: l.map(q => +q[0]), w: l.map(q => q[1] / t), s: 1 + (g === REG.top || g === REG.legs ? fold(...p) * 26 : 0) };
    });
  }
  const hd = p => {
    const k = clamp((p[1] - 1.44) / 0.09, 0, 1);
    return { i: [BI.head, BI.chest, 0, 0], w: [k, 1 - k, 0, 0] };
  };
  for (const [s, k] of [
    [1, 'L'],
    [-1, 'R'],
  ]) {
    const x0 = s * 0.402;
    put(nets(handField(s, o.woman), [x0 - 0.045, 0.735, -0.03], [x0 + 0.045, 0.925, 0.11], 0.0066), p => ({
      r: 0,
      s: 1 - 0.1 * clamp((0.8 - p[1]) * 14, 0, 1),
      i: [BI['fore' + k], 0, 0, 0],
      w: [1, 0, 0, 0],
    }));
  }
  if (o.glasses) {
    const T = [];
    for (const s of [-1, 1]) {
      T.push(new THREE.TorusGeometry(0.0185, 0.0016, 6, 26).scale(1.15, 0.9, 1).translate(s * 0.0315, 1.641, 0.0945));
      T.push(
        new THREE.CylinderGeometry(0.0014, 0.0014, 0.098, 6)
          .rotateX(Math.PI / 2 - 0.06)
          .rotateY(s * 0.13)
          .translate(s * 0.0635, 1.645, 0.046)
      );
    }
    T.push(new THREE.CylinderGeometry(0.0014, 0.0014, 0.022, 6).rotateZ(Math.PI / 2).translate(0, 1.644, 0.0965));
    for (const g of T)
      put({ pos: [...g.attributes.position.array], nr: [...g.attributes.normal.array], ix: [...g.index.array] }, p => ({ r: REG.dark, ...hd(p) }));
  }
  if (o.pack) {
    put(
      nets(
        (x, y, z) => {
          const X = Math.max(Math.abs(x) - 0.1, 0),
            Z = Math.max(Math.abs(z + 0.172) - 0.03, 0),
            Y = Math.max(Math.abs(y - 1.215) - 0.15, 0);
          return smin(hyp(X, Y, Z) - 0.036, ell(x, y, z, [0, 1.13, -0.236], [0.1, 0.078, 0.036]), 0.01);
        },
        [-0.17, 0.98, -0.3],
        [0.17, 1.45, -0.08],
        0.0125
      ),
      p => ({
        r: REG.lips,
        s: Math.abs(p[1] - 1.225) < 0.007 && p[2] < -0.18 ? 0.55 : 1,
        i: [BI.chest, BI.spine, 0, 0],
        w: [clamp((p[1] - 1.02) * 5, 0.15, 1), 1 - clamp((p[1] - 1.02) * 5, 0.15, 1), 0, 0],
      })
    );
    const tf = layer(REG.top);
    for (const q of [-1, 1])
      sweep(
        40,
        4,
        (t, j) => {
          const a = lerp(-1.02, 3.35, t),
            cx = q * lerp(0.108, 0.088, Math.min(1, t * 2)),
            cy = 1.27,
            u = Math.cos(a),
            v = Math.sin(a);
          let r = 0.03;
          while (r < 0.32 && tf(cx, cy + v * r, -0.01 + u * r) < 0) r += 0.0025;
          const e = [0.004, 0.013, 0.013, 0.004][j],
            w = [-0.019, -0.019, 0.019, 0.019][j];
          return [cx + w * (q > 0 ? 1 : 1), cy + v * (r + e), -0.01 + u * (r + e)];
        },
        p => ({
          r: REG.lips,
          s: 0.82,
          i: [BI.chest, BI.spine, 0, 0],
          w: [clamp((p[1] - 1.02) * 5, 0.2, 1), 1 - clamp((p[1] - 1.02) * 5, 0.2, 1), 0, 0],
        })
      );
  }
  const hf = headField(o);
  put(nets(hf, [-0.105, 1.475, -0.135], [0.105, 1.775, 0.135], 0.0082), p => {
    const y = p[1] - 1.632,
      a = Math.abs(p[0]),
      lip = p[2] > 0.072 && a < 0.0205 && y < -0.0462 && y > -0.0632,
      brow = p[2] > 0.06 && a > 0.013 && a < 0.05 && Math.abs(y - 0.0355 + Math.max(0, a - 0.034) * 0.35) < 0.0055;
    return { r: 0, s: (y < -0.04 && p[2] < 0.03 ? 0.93 : 1) * (p[2] > 0.05 && a > 0.02 && Math.abs(y + 0.015) < 0.02 ? 1.03 : 1), ...hd(p) };
  });
  if (o.hair === 4)
    sweep(
      30,
      4,
      (t, j) => {
        const a = lerp(-1.18, 1.18, t),
          k = [0, 1, 1, 0][j],
          x = Math.sin(a) * lerp(0.09, 0.096, k),
          z = Math.cos(a) * lerp(0.1, 0.118, k) + k * 0.058 * Math.cos(a) ** 0.6 - 0.008,
          y = 1.632 + 0.051 - k * 0.016 - x * x * 3.4 * (0.4 + k * 0.6) + [0.0022, 0.0022, -0.0022, -0.0022][j];
        return [x, y, z];
      },
      p => ({ r: REG.top, s: 0.84, ...hd(p) })
    );
  if (o.hair !== 5)
    put(nets(hairField(o), [-0.13, 1.36, -0.19], [0.13, 1.8, 0.19], 0.0092), p => ({
      r: o.hair === 4 ? REG.top : REG.hair,
      s: 0.82 + 0.3 * Math.abs(Math.sin(p[0] * 160 + p[2] * 90)),
      ...hd(p),
    }));
  for (const s of [-1, 1])
    for (const [r, z, R] of [
      [0.0122, 0.0738, REG.white],
      [0.008, 0.0796, REG.iris],
      [0.0044, 0.0838, REG.dark],
      [0.0137, 0.0734, REG.skin],
    ]) {
      const g = R ? new THREE.SphereGeometry(r, 12, 9) : new THREE.SphereGeometry(r, 14, 6, 0, 6.2832, 0, 1.12).rotateX(0.28);
      g.translate(s * 0.0305, 1.632 + 0.0105, z);
      put({ pos: [...g.attributes.position.array], nr: [...g.attributes.normal.array], ix: [...g.index.array] }, p => ({ r: R, ...hd(p) }));
    }
  return (cache[key] = {
    rg: Float32Array.from(reg),
    position: new THREE.Float32BufferAttribute(pos, 3),
    normal: new THREE.Float32BufferAttribute(nr, 3),
    skinIndex: new THREE.Uint16BufferAttribute(si, 4),
    skinWeight: new THREE.Float32BufferAttribute(sw, 4),
    ix: new THREE.Uint32BufferAttribute(ix, 1),
    reg,
    sh,
  });
}
// pat: 0 knit, 1 stripes, 2 buttoned shirt, 3 zipped jacket, 4 plaid; beard 0..1
const LOOKS = [
  { sleeve: 2, hair: 0, pat: [3, 0], beard: 0.8, pack: 1 },
  { sleeve: 1, hair: 0, shorts: 1, pat: [1, 0], beard: 0 },
  { sleeve: 2, hair: 4, fat: 0.022, pat: [4, 2], beard: 1 },
  { sleeve: 1, hair: 3, fat: 0.012, pat: [2, 1], beard: 0.4, glasses: 1 },
  { woman: 1, sleeve: 2, hair: 1, pat: [0, 3] },
  { woman: 1, sleeve: 1, hair: 2, pat: [1, 0], glasses: 1 },
  { woman: 1, sleeve: 1, hair: 1, dress: 1, bare: 1, pat: [0, 1] },
  { sleeve: 2, hair: 5, coat: 1, pat: [3, 2], beard: 0.5 },
];
// cloth, seams, buttons, brows and lips are drawn per pixel in the bind pose, so they stay sharp up close
const SKIN_GLSL = `{ vec3 p=vB; float a=abs(p.x), R=floor(aR2+.5), y=p.y-1.632; vec3 c=diffuseColor.rgb; float px=length(fwidth(p)); float fd=1.-smoothstep(.0012,.0045,px), nz=vnh(p*340.)*.6+vnh(p*120.)*.4; float pat=floor(aP2.x+.5), brd=aP2.y;
 if(R==0.){ float blush=exp(-(pow((a-.040)/.020,2.)+pow((y+.020)/.016,2.)))*step(.04,p.z)+exp(-(p.x*p.x/.0003+pow((y+.022)/.012,2.)))*step(.09,p.z)*.8; c=mix(c,c*vec3(1.10,.72,.66),blush*.5); c*=.95+.10*nz; if(y>-.13&&y<.09&&p.z>.02){ float lx=p.x/.0225, up=-.0505+.0022*cos(p.x*190.)-.0035*lx*lx, mid=-.0555-.0012*lx*lx, lo=-.0640+.0060*lx*lx; float li=smoothstep(lo-.0012,lo+.0012,y)*(1.-smoothstep(up-.0012,up+.0012,y))*step(.066,p.z)*step(a,.0225); c=mix(c,c*vec3(.86,.50,.48),li*(.55+aP2.z*.4)); c*=1.-.55*exp(-pow((y-mid)/.0011,2.))*step(a,.0205)*step(.066,p.z);
   float bw=.0375-max(0.,a-.030)*.42, br=smoothstep(.0052,.0022,abs(y-bw))*smoothstep(.0105,.0150,a)*smoothstep(.050,.043,a)*step(.052,p.z)*(.65+.5*vnh(vec3(p.x*900.,p.y*300.,1.))); c=mix(c,aH2*.55,clamp(br,0.,.92)); float ey=length(vec2((a-.0305)/.0150,(y-.0112)/.0082)); c*=1.-.42*smoothstep(1.5,1.02,ey)*step(.05,p.z); float nost=exp(-(pow((a-.0068)/.0026,2.)+pow((y+.0305)/.0022,2.)))*step(.080,p.z); c*=1.-.65*nost; }
   if(brd>0.&&p.y>1.50){ float b=smoothstep(-.022,-.040,y+max(0.,a-.045)*-1.4)*step(-.012,p.z)*smoothstep(-.115,-.085,y)+smoothstep(.0075,.0035,abs(y+.0400))*step(.075,p.z)*step(a,.024); float li=step(a,.021)*step(-.0645,y)*step(y,-.0485); c=mix(c,aH2*.75,clamp(b*(1.-li),0.,1.)*brd*(.35+.6*nz)); } if(p.y<.775&&a>.37) c*=1.03; }
 else if(R==1.){ float wv=sin(p.y*1500.)*sin((p.x+p.z)*1500.); c*=1.+.08*wv*fd; if(p.y>1.450&&length(p.xz+vec2(0.,.012))<.085) c*=pat==0.||pat==1.?.80+.14*sin(atan(p.x,p.z)*90.)*fd:.90; c*=.93+.13*nz; float fr=step(0.,p.z), arm=step(.215,a); if(pat==1.) c=mix(c,c*.34+.02,smoothstep(.45,.55,fract(p.y*17.))*(1.-smoothstep(.95,1.,fract(p.y*17.)))); if(pat==4.){ float g1=smoothstep(.35,.45,abs(fract(p.y*13.)-.5)), g2=smoothstep(.35,.45,abs(fract((p.x*.9+p.z*.4)*13.)-.5)); c=mix(c,c*.30,g1*.55); c=mix(c,c*.30,g2*.55); c=mix(c,vec3(.75,.70,.55),smoothstep(.012,.0,abs(fract(p.y*13.+.5)-.5))*.5); }
   if((pat==2.||pat==4.)&&arm<.5&&fr>.5){ c*=1.-.35*exp(-pow((p.x-.016)/.0016,2.)); vec2 b=vec2(p.x,(fract(p.y*11.)-.5)/11.); float r=length(b); c=mix(c,vec3(.80,.78,.72),smoothstep(.0068,.0052,r)*step(.93,p.y)); c*=1.-.6*smoothstep(.0014,.0008,abs(r-.0066)); if(p.x>.045&&p.x<.115){ float pk=min(abs(p.y-1.30),min(abs(p.y-1.205)+step(1.31,p.y),min(abs(p.x-.048),abs(p.x-.112))+step(1.302,p.y)+step(p.y,1.203))); c*=1.-.35*smoothstep(.0022,.0008,pk); } }
   if(pat==3.&&arm<.5&&fr>.5){ float z=exp(-pow(p.x/.0042,2.)); float th=.5+.5*sin(p.y*1100.); c=mix(c,vec3(.55,.57,.60)*(.55+.6*th),z); c*=1.-.4*exp(-pow((a-.0085)/.0016,2.)); float sl=abs((p.y-1.02)-(a-.085)*2.4); c*=1.-.5*smoothstep(.0032,.0012,sl)*step(.055,a)*step(a,.118); } if(pat==3.) c*=1.-.32*smoothstep(.0030,.0012,abs(p.y-1.335))*(1.-arm);  if(arm>.5) c*=1.-.25*smoothstep(.0035,.0015,abs(fract((p.y-.95)*8.)-.02)/8.)*step(p.y,.99); }
 else if(R==2.){ float tw=sin((p.y*1.+p.x*1.6+p.z*1.6)*1300.); c*=1.+.13*tw*fd; c*=.88+.22*nz; c*=1.+.14*smoothstep(.45,.75,vnh(p*vec3(9.,4.,9.)))-.05; c*=1.-.38*smoothstep(.0026,.0010,abs(p.z-.004))*step(.12,a); if(p.y>.925){ c=mix(c,vec3(.035,.026,.020),.92); if(p.z>0.&&a<.020&&abs(p.y-.945)<.013) c=vec3(.60,.56,.45); } else if(p.z>0.){ c*=1.-.4*smoothstep(.0028,.0010,abs(length(vec2(a-.150,p.y-.925))-.070)); c*=1.-.35*smoothstep(.0022,.0009,abs(p.x-.004))*step(.82,p.y); } else c*=1.-.4*smoothstep(.0028,.0011,min(max(abs(a-.075)-.040,abs(p.y-.845)-.045)+1.,abs(max(abs(a-.075)-.040,abs(p.y-.845)-.045)))); }
 else if(R==3.){ float lc=step(.02,p.z)*step(p.z,.085)*step(.055,p.y); c=mix(c,vec3(.72),lc*smoothstep(.55,.75,sin(p.z*420.)*.5+.5)*smoothstep(.022,.016,abs(a-.114))); c*=1.-.45*smoothstep(.003,.001,abs(p.y-.026)); c*=.92+.12*nz; }
 else if(R==4.){ float an=atan(p.x,p.z+.02), st=vnh(vec3(an*70.+p.z*60.,y*14.,3.))*.5+vnh(vec3(an*190.+p.z*150.,y*30.,7.))*.5; c*=.62+.76*st; c*=.80+.35*smoothstep(-.02,.10,y); c+=aH2*.35*pow(max(0.,1.-abs(y-.085+.012*sin(an*9.))/.030),3.)*st; }
 diffuseColor.rgb=c; }`;
export const N_LOOKS = LOOKS.length;
let MATR = null;
// one person: SkinnedMesh with its own colours, geometry shared between people of the same look
export function makeHuman(look, col) {
  const o = LOOKS[look % LOOKS.length],
    d = build('l' + (look % LOOKS.length), { ...o, sleeve: o.sleeve === 1 ? 0 : o.sleeve }),
    g = new THREE.BufferGeometry(),
    n = d.reg.length,
    c = new Float32Array(n * 3),
    C = new THREE.Color(),
    pal = [];
  const set = (r, h) => {
    C.set(h);
    pal[r] = [C.r, C.g, C.b];
  };
  set(0, col.skin);
  set(1, col.top);
  set(2, col.legs);
  set(3, col.shoe);
  set(4, col.hair);
  set(5, col.bag ?? 0x2b3b4a);
  set(6, 0xe4e0d8);
  set(7, 0xdedad2);
  set(8, col.iris);
  set(9, 0x060606);
  for (let i = 0; i < n; i++) {
    const p = pal[d.reg[i]],
      s = d.sh[i];
    c[i * 3] = p[0] * s;
    c[i * 3 + 1] = p[1] * s;
    c[i * 3 + 2] = p[2] * s;
  }
  for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(k, d[k]);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aR', new THREE.BufferAttribute(d.rg, 1));
  {
    const a = new Float32Array(n * 3),
      q = new Float32Array(n * 3),
      pt = (o.pat || [0])[(Math.random() * (o.pat || [0]).length) | 0],
      bd = (o.beard || 0) * (Math.random() < 0.6 ? 1 : 0.25),
      wm = o.woman ? 1 : 0;
    for (let i = 0; i < n; i++) {
      a[i * 3] = pt;
      a[i * 3 + 1] = bd;
      a[i * 3 + 2] = wm;
      q.set(pal[4], i * 3);
    }
    g.setAttribute('aP', new THREE.BufferAttribute(a, 3));
    g.setAttribute('aH', new THREE.BufferAttribute(q, 3));
  }
  g.setIndex(d.ix);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.4);
  MATR ||= wet(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }), {
    key: 'hum',
    vpars: 'attribute float aR; attribute vec3 aP,aH; varying vec3 vB; flat varying float aR2; flat varying vec3 aP2,aH2;',
    vert: 'vB=position; aR2=aR; aP2=aP; aH2=aH;',
    pars: 'varying vec3 vB; flat varying float aR2; flat varying vec3 aP2,aH2; float hsh(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); } float vnh(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hsh(i),hsh(i+vec3(1.,0.,0.)),f.x),mix(hsh(i+vec3(0.,1.,0.)),hsh(i+vec3(1.,1.,0.)),f.x),f.y),mix(mix(hsh(i+vec3(0.,0.,1.)),hsh(i+vec3(1.,0.,1.)),f.x),mix(hsh(i+vec3(0.,1.,1.)),hsh(i+1.),f.x),f.y),f.z); }',
    cmap: SKIN_GLSL,
    nrm: '{ float R=floor(aR2+.5); if(R==1.||R==2.){ vec3 q=vB*vec3(13.,24.,13.); float e=.35,a0=vnh(q),k=(R==1.?.55:.42); vec3 gr=vec3(vnh(q+vec3(e,0.,0.))-a0,vnh(q+vec3(0.,e,0.))-a0,vnh(q+vec3(0.,0.,e))-a0); vec3 q2=q*2.7+5.; float a1=vnh(q2); gr+=.45*vec3(vnh(q2+vec3(e,0.,0.))-a1,vnh(q2+vec3(0.,e,0.))-a1,vnh(q2+vec3(0.,0.,e))-a1); normal=normalize(normal-(viewMatrix*vec4(gr,0.)).xyz*k); } }',
    rough:
      'roughnessFactor=aR2<.5?.58:aR2>4.5&&aR2<5.5?.80:aR2>2.5&&aR2<3.5?.42:aR2>3.5&&aR2<4.5?.55:aR2>6.5?.14:.88; { float w=smoothstep(-.10,-.01,wD); diffuseColor.rgb*=1.-.3*w; roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.18),w); }',
  });
  const m = new THREE.SkinnedMesh(g, MATR),
    bs = [];
  for (const k of BONES) {
    const [p, x, y, z] = J[k],
      b = new THREE.Bone();
    const q = p < 0 ? [0, 0, 0] : J[BONES[p]].slice(1);
    b.position.set(x - q[0], y - q[1], z - q[2]);
    b.userData.p0 = b.position.clone();
    (p < 0 ? m : bs[p]).add(b);
    bs.push(b);
  }
  m.updateMatrixWorld(true);
  m.bind(new THREE.Skeleton(bs));
  m.castShadow = m.receiveShadow = true;
  m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
  return { m, b: Object.fromEntries(BONES.map((k, i) => [k, bs[i]])) };
}
