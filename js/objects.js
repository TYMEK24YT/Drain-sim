// Everything that can be placed in the sandbox and in the level editor. One entry = one button.
// put(B, x, z, a, o): B is the level builder, a the rotation, o extra options saved with the level.
import * as THREE from 'three';
import { N, L, DX, clamp, fb } from './core.js';
import { Kit, bush, lampPost, palm, pine, rnd, leafPile } from './props.js';
import { MAT } from './gfx.js';
import { VT, VCOL } from './vehicles.js';
import { NAMES } from './things.js';
const pick = a => a[(Math.random() * a.length) | 0],
  COLS = [0xe9d3a8, 0xc9d6cf, 0xe6b9a0, 0xd9dcd6, 0xcdbfa6, 0xb9c9dc],
  ROOF = [0xffffff, 0x9aa5ad, 0xd8a890];
const wall = (B, x, z, a, w, h, d, mat, col, uv = 2) => {
  const y = B.y(x, z);
  B.K.at(x, y, z, a, () => B.K.box(mat, w, h + 0.3, d, 0, h / 2 - 0.15, 0, col, uv));
  B.obstR(x, z, w / 2, d / 2, a, y + h);
};

export const OBJ = {
  // ---------- buildings
  cottage: {
    cat: 'Buildings',
    name: 'Cottage',
    r: 7,
    put: (B, x, z, a, o) => B.house(x, z, 8.5, 6.4, 2.9, a, (o.col ??= pick(COLS)), (o.roof ??= pick(ROOF))),
  },
  house: {
    cat: 'Buildings',
    name: 'House with a floor',
    r: 8,
    put: (B, x, z, a, o) => B.house(x, z, 9.5, 7.5, 5.7, a, (o.col ??= pick(COLS)), (o.roof ??= pick(ROOF))),
  },
  block: {
    cat: 'Buildings',
    name: 'Block of flats',
    r: 9,
    put: (B, x, z, a, o) => B.house(x, z, 13, 8, 11.3, a, (o.col ??= pick(COLS)), (o.roof ??= pick(ROOF))),
  },
  brick: {
    cat: 'Buildings',
    name: 'Brick house',
    r: 8,
    put: (B, x, z, a, o) => B.house(x, z, 9, 7.5, 5.7, a, 0xffffff, (o.roof ??= pick(ROOF)), true),
  },
  shed: {
    cat: 'Buildings',
    name: 'Shed',
    r: 4,
    put(B, x, z, a) {
      const K = B.K,
        y = B.y(x, z);
      K.at(x, y, z, a, () => {
        K.box('wood', 2.6, 2.1, 2.1, 0, 1.05, 0, 0x9b6a40, 1);
        K.nc = true;
        for (const s of [-1, 1]) {
          const g = new THREE.BoxGeometry(3, 0.07, 1.45);
          K.add('roof', g, 0x9aa5ad, 0, 2.42, s * 0.62, s * 0.5);
        }
        K.box('wood', 0.9, 1.8, 0.05, 0, 0.92, 1.07, 0x6d4526, 1);
        K.box('metal', 0.03, 0.12, 0.04, 0.33, 0.95, 1.11, 0xd8d8d8);
        K.nc = false;
      });
      B.obstR(x, z, 1.3, 1.05, a, y + 2.1);
    },
  },
  wall: { cat: 'Buildings', name: 'Concrete wall', r: 3.5, put: (B, x, z, a) => wall(B, x, z, a, 4, 1.6, 0.3, 'conc', 0xc9c4bb) },
  bricks: { cat: 'Buildings', name: 'Brick wall', r: 3.5, put: (B, x, z, a) => wall(B, x, z, a, 4, 1.6, 0.28, 'brick', 0xffffff, 1.4) },
  slab: { cat: 'Buildings', name: 'Concrete block', r: 2, put: (B, x, z, a) => wall(B, x, z, a, 1.2, 0.8, 1.2, 'conc', 0xbdb8ad, 1.4) },
  fence: {
    cat: 'Buildings',
    name: 'Wooden fence',
    r: 3,
    put(B, x, z, a) {
      const K = B.K,
        y = B.y(x, z);
      K.at(x, y, z, a, () => {
        K.nc = true;
        for (let i = 0; i < 9; i++) K.box('wood', 0.18, 1.15, 0.03, -1.4 + i * 0.35, 0.62, 0, 0xc79257, 1);
        for (const h of [0.35, 0.95]) K.box('wood', 3, 0.09, 0.05, 0, h, -0.04, 0xa8733f, 1);
        for (const s of [-1.45, 0, 1.45]) K.box('wood', 0.1, 1.3, 0.1, s, 0.62, -0.1, 0x8a5a30, 1);
        K.nc = false;
        K.solid(3, 1.2, 0.12, 0, 0.6, -0.03);
      });
    },
  },
  rail: {
    cat: 'Buildings',
    name: 'Metal railing',
    r: 3,
    put: (B, x, z, a) => {
      const c = Math.cos(a) * 1.8,
        s = Math.sin(a) * 1.8;
      B.rail(x - c, z + s, x + c, z - s, B.y(x, z));
    },
  },
  sign: {
    cat: 'Buildings',
    name: 'Sign with text',
    r: 2,
    ask: 'Text on the sign',
    put: (B, x, z, a, o) => {
      const y = B.y(x, z),
        K = B.K;
      for (const s of [-1, 1]) K.cyl('metal', 0.03, 0.03, 1.7, x + Math.cos(a) * s * 0.7, y + 0.85, z - Math.sin(a) * s * 0.7, 0x4a5054, 12);
      for (const s of [0, Math.PI])
        B.sign(o.text || 'DRAIN SIM', x + Math.sin(a + s) * 0.035, y + 1.45, z + Math.cos(a + s) * 0.035, a + s, 1.7, 0.46, '#1f5f8f');
    },
  },
  // ---------- nature
  tree: { cat: 'Nature', name: 'Tree', r: 4, put: (B, x, z, a, o) => B.tree(x, z, (o.h ??= 5.5 + Math.random() * 3), 1) },
  pine: {
    cat: 'Nature',
    name: 'Pine',
    r: 4,
    put: (B, x, z, a, o) => {
      const y = B.y(x, z);
      pine(B.K, x, y, z, (o.h ??= 6 + Math.random() * 4));
      B.obstR(x, z, 0.2, 0.2, 0, y + 3);
    },
  },
  palm: {
    cat: 'Nature',
    name: 'Palm',
    r: 4,
    put: (B, x, z, a) => {
      palm(B.K, x, B.y(x, z), z, 4.8, 0.7 * Math.cos(a));
      B.obstR(x, z, 0.15, 0.15, 0, B.y(x, z) + 3);
    },
  },
  bush: { cat: 'Nature', name: 'Bush', r: 2, put: (B, x, z) => bush(B.K, x, B.y(x, z), z, 0.65) },
  rock: {
    cat: 'Nature',
    name: 'Rock',
    r: 2,
    put: (B, x, z, a, o) => {
      const s = (o.s ??= 0.4 + Math.random() * 0.5),
        y = B.y(x, z),
        g = new THREE.IcosahedronGeometry(s, 3),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const n = 0.72 + 0.55 * fb((p.getX(i) / s) * 1.4 + 9 + s * 40, (p.getY(i) / s) * 1.4 + p.getZ(i) / s + 9, 9973, 3, 3);
        p.setXYZ(i, p.getX(i) * n * 1.2, p.getY(i) * n * 0.8, p.getZ(i) * n);
      }
      g.computeVertexNormals();
      B.K.add('conc', g, 0x9a958b, x, y + s * 0.15, z, 0, a);
      B.obstR(x, z, s * 0.75, s * 0.6, a, y + s * 0.62);
    },
  },
  // ---------- street
  lamp: {
    cat: 'Street',
    name: 'Street lamp',
    r: 2,
    put: (B, x, z, a) => {
      const y = B.y(x, z);
      lampPost(B.K, x, y, z, a);
      B.obstR(x, z, 0.1, 0.1, 0, y + 3);
    },
  },
  bench: { cat: 'Street', name: 'Bench', r: 2, put: (B, x, z, a) => B.bench(x, z, a) },
  bin: { cat: 'Street', name: 'Litter bin', r: 1.5, put: (B, x, z) => B.bin(x, z) },
  parked: {
    cat: 'Street',
    name: 'Parked car',
    r: 3.5,
    put: (B, x, z, a, o) => B.car(x, z, a, (o.col ??= pick(VCOL)), (o.type ??= pick(['sedan', 'sedan', 'suv', 'van']))),
  },
  barrier: {
    cat: 'Street',
    name: 'Road barrier',
    r: 2,
    put: (B, x, z, a) => {
      const K = B.K;
      K.at(x, B.y(x, z), z, a, () => {
        K.box('wood', 1.7, 0.22, 0.05, 0, 0.85, 0, 0xffffff);
        for (let i = -3; i <= 3; i++) K.box('paint', 0.14, 0.225, 0.055, i * 0.25, 0.85, 0, 0xc21a12);
        for (const s of [-1, 1]) K.box('wood', 0.06, 1, 0.06, s * 0.65, 0.5, 0, 0xbb8a55);
      });
    },
  },
  // ---------- plumbing: what makes the level playable
  drain: {
    cat: 'Plumbing',
    name: 'Clogged drain',
    r: 2,
    put: (B, x, z) => {
      if (B.drains.length < 12) B.drain(x, z, 1.6, 0.4);
    },
  },
  sewer: { cat: 'Plumbing', name: 'Sewer (for hoses)', r: 2.5, put: (B, x, z) => B.sewer(x, z) },
  leak: {
    cat: 'Plumbing',
    name: 'Burst pipe',
    r: 1.5,
    put: (B, x, z) => {
      const l = B.leak(x, z);
      B.auto = (B.auto || []).concat(l);
    },
  },
  valve: {
    cat: 'Plumbing',
    name: 'Valve for springs and geysers',
    r: 1.5,
    put: (B, x, z, a) => {
      B.valve(
        x,
        z,
        a,
        'close the valve',
        () => {
          for (const s of B.springs) if (!s.keep) s.off = true;
          B.taskDone?.('springs');
        },
        { id: 'springs' }
      );
    },
  },
  spring: {
    cat: 'Plumbing',
    name: 'Spring',
    r: 2,
    put: (B, x, z, a, o) => {
      const y = B.y(x, z),
        K = B.K;
      for (let i = 0; i < 9; i++)
        K.add(
          'conc',
          new THREE.IcosahedronGeometry(0.13 + rnd() * 0.1, 1),
          0x8a867e,
          x + Math.cos(i * 0.7) * 0.62,
          y + 0.03,
          z + Math.sin(i * 0.7) * 0.62
        );
      B.springs.push({ x, z, y, q: (o.q ??= 0.35) });
    },
  },
  geyser: {
    cat: 'Plumbing',
    name: 'Geyser',
    r: 2,
    put: (B, x, z, a, o) => {
      const y = B.y(x, z);
      B.K.cyl('metal', 0.16, 0.22, 0.18, x, y + 0.06, z, 0x7a7f83, 22);
      B.springs.push({ x, z, y, q: (o.q ??= 0.5), jet: 8 });
    },
  },
  riverin: {
    cat: 'Plumbing',
    name: 'River inflow',
    r: 3,
    put: (B, x, z) => {
      B.mask(1, x - 1.5, z - 1.5, x + 1.5, z + 1.5);
      B.flow.srcLevel = B.y(x, z) + 0.7;
    },
  },
  riverout: {
    cat: 'Plumbing',
    name: 'River outflow',
    r: 3,
    put: (B, x, z) => {
      B.mask(2, x - 1.5, z - 1.5, x + 1.5, z + 1.5);
      B.flow.sinkLevel = B.y(x, z) + 0.1;
    },
  },
  stash: { cat: 'Plumbing', name: 'Hidden money', r: 1.5, put: (B, x, z) => B.stash(x, B.y(x, z), z, 150) },
};
// vehicles, people and floating things are alive: they are added to their own systems
for (const k in VT)
  OBJ['v:' + k] = {
    cat: 'Vehicles',
    name: VT[k].name,
    live: 'cars',
    r: 2.6,
    make: (x, z, a, o) => [k, x, z, a, { col: k === 'duck' ? undefined : (o.col ??= Math.random() < 0.4 ? VT[k].col : pick(VCOL)) }],
  };
OBJ['p:person'] = {
  cat: 'People',
  name: 'Person',
  live: 'people',
  r: 1,
  make: (x, z, a, o) => [x, z, { look: (o.look ??= (Math.random() * 8) | 0), kid: false, path: ring(x, z) }],
};
OBJ['p:kid'] = {
  cat: 'People',
  name: 'Child',
  live: 'people',
  r: 1,
  make: (x, z, a, o) => [x, z, { look: (o.look ??= (Math.random() * 8) | 0), kid: true, path: ring(x, z) }],
};
OBJ['p:stuck'] = {
  cat: 'People',
  name: 'Person to rescue',
  live: 'people',
  r: 1,
  make: (x, z, a, o) => [x, z, { look: (o.look ??= (Math.random() * 8) | 0), stuck: true }],
};
const ring = (x, z) => {
  const p = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283,
      r = 3 + Math.random() * 3;
    p.push([clamp(x + Math.cos(a) * r, -24, 24), clamp(z + Math.sin(a) * r, -24, 24)]);
  }
  p.loop = true;
  return p;
};
export const THING_EN = {
  plank: 'Plank',
  pallet: 'Pallet',
  cone: 'Traffic cone',
  suitcase: 'Suitcase',
  toolbox: 'Toolbox',
  canister: 'Canister',
  pillow: 'Pillow',
  umbrella: 'Umbrella',
  basket: 'Basket',
  melon: 'Watermelon',
  bear: 'Teddy bear',
  basketball: 'Basketball',
  cooler: 'Cooler',
  pot: 'Flower pot',
  sign: 'Stop sign',
  canoe: 'Canoe',
  tv: 'TV set',
  drum: 'Steel drum',
  box: 'Box',
  ball: 'Ball',
  tire: 'Tyre',
  bag: 'Rubbish bag',
  duck: 'Rubber duck',
  chair: 'Chair',
  book: 'Book',
  bottle: 'Bottle',
  ring: 'Lifebuoy',
  mat: 'Air mattress',
  barrel: 'Barrel',
  log: 'Log',
};
for (const k in NAMES) OBJ['f:' + k] = { cat: 'Things', name: THING_EN[k] || k, live: 'floaters', r: 1, make: (x, z) => [k, x, z] };

// Places one object in a running level and remembers how to take it back.
export function place(G, type, x, z, a = 0, o = {}) {
  const T = OBJ[type];
  if (!T) return null;
  const rec = { type, x: +x.toFixed(2), z: +z.toFixed(2), a: +a.toFixed(2), o };
  if (T.live) {
    const q = T.make(x, z, a, o);
    let e;
    if (T.live === 'cars') {
      e = G.vehicles.add(...q);
      rec.undo = () => G.vehicles.remove(e);
    } else if (T.live === 'people') {
      e = G.people.add(...q);
      rec.undo = () => e && G.people.remove(e);
    } else {
      e = G.floats.add(...q);
      rec.undo = () => G.floats.drop(e);
    }
    rec.at = () => e?.p || e;
    return rec;
  }
  const B = G.B,
    { flow, terrain } = G,
    R = T.r + 1,
    c = v => clamp(Math.round((v / L + 0.5) * N), 0, N - 1),
    x0 = c(x - R),
    x1 = c(x + R),
    z0 = c(z - R),
    z1 = c(z + R),
    old = [],
    arrs = ['items', 'drains', 'sewers', 'leaks', 'jets', 'springs'],
    len = arrs.map(k => B[k].length),
    kids = B.g.children.length,
    nc = B.K.col.length,
    src = [flow.srcLevel, flow.sinkLevel];
  for (let j = z0; j <= z1; j++)
    for (let i = x0; i <= x1; i++) {
      const k = j * N + i;
      old.push(k, flow.ground[k], flow.obst[k], terrain.mat[k], flow.md[k * 4 + 1], flow.md[k * 4 + 2]);
    }
  T.put(B, x, z, a, o);
  const g = new THREE.Group();
  B.K.done(g);
  B.g.add(g);
  const cols = B.K.col.slice(nc);
  for (const q of cols) G.player.sol.add(q);
  const ups = () => {
    flow.touch(x0, z0, x1, z1);
    terrain.tM.needsUpdate = flow.tM.needsUpdate = true;
    G.rebase?.();
  };
  ups();
  const added = arrs.map((k, i) => B[k].slice(len[i])),
    nodes = B.g.children.slice(kids);
  rec.undo = () => {
    for (const n of nodes) {
      B.g.remove(n);
      n.traverse(m => m.isMesh && m.geometry.dispose());
    }
    arrs.forEach((k, i) => {
      for (const e of added[i]) {
        const j = B[k].indexOf(e);
        if (j >= 0) B[k].splice(j, 1);
      }
    });
    for (const q of cols) {
      G.player.sol.del(q);
      const j = B.K.col.indexOf(q);
      if (j >= 0) B.K.col.splice(j, 1);
    }
    for (let i = 0; i < old.length; i += 6) {
      const k = old[i];
      flow.ground[k] = old[i + 1];
      flow.obst[k] = old[i + 2];
      terrain.mat[k] = old[i + 3];
      flow.md[k * 4 + 1] = old[i + 4];
      flow.md[k * 4 + 2] = old[i + 5];
    }
    [flow.srcLevel, flow.sinkLevel] = src;
    ups();
  };
  return rec;
}
