// Level editor: fly around, shape the ground, pour water, place objects, test, save, share.
import { N, L, DX, clamp, smooth, fb } from './core.js';
import { MAT } from './gfx.js';
import { OBJ, place } from './objects.js';
import { tr } from './i18n.js';
const KEY = 'drainsim-levels',
  MATS = {
    grass: 'Grass',
    dirt: 'Soil',
    sand: 'Sand',
    paver: 'Paving stones',
    asphalt: 'Asphalt',
    concrete: 'Concrete',
    tile: 'White tiles',
    pool: 'Pool tiles',
    wood: 'Wooden floor',
  };
const BRUSH = { raise: 'Raise the ground', lower: 'Lower the ground', smooth: 'Smooth', flat: 'Flatten to the first point', bumps: 'Random bumps' },
  WAT = { fill: 'Fill the hollow with water', level: 'Paint water at this level', none: 'Remove water' };
export const WATERS = {
  clear: ['Clear pool', [0.3, 0.055, 0.042], [0.01, 0.02, 0.024]],
  rain: ['Rain water', [0.6, 0.3, 0.27], [0.055, 0.085, 0.078]],
  river: ['Green river', [0.7, 0.36, 0.36], [0.075, 0.095, 0.07]],
  mud: ['Muddy flood', [0.95, 0.75, 0.8], [0.22, 0.16, 0.09]],
  sea: ['Deep sea', [0.42, 0.12, 0.09], [0.01, 0.035, 0.045]],
  toxic: ['Toxic', [0.9, 0.18, 0.8], [0.05, 0.32, 0.04]],
};
const pack = async a => {
  const s = new Blob([a]).stream().pipeThrough(new CompressionStream('deflate-raw')),
    b = new Uint8Array(await new Response(s).arrayBuffer());
  let t = '';
  for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(t);
};
const unpack = async t => {
  const s = Uint8Array.from(atob(t), c => c.charCodeAt(0));
  return new Response(new Blob([s]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
};
const delta = f => {
    const o = new Int16Array(N * N);
    let p = 0;
    for (let i = 0; i < N * N; i++) {
      const v = f(i);
      o[i] = v - p;
      p = v;
    }
    return o;
  },
  undelta = b => {
    const d = new Int16Array(b),
      o = new Float32Array(N * N);
    let p = 0;
    for (let i = 0; i < N * N; i++) {
      p = ((p + d[i]) << 16) >> 16;
      o[i] = p;
    }
    return o;
  };

export const customList = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
};
const store = l => {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
    return true;
  } catch {
    return false;
  }
};
export const removeCustom = id => store(customList().filter(l => l.id !== id));
export const blank = () => ({
  v: 1,
  id: 'c' + Date.now().toString(36),
  name: tr('My level'),
  time: 'day',
  goal: 0.06,
  limit: 0,
  reward: 500,
  water: 'rain',
  spawn: [0, 12, 0],
  objs: [],
});
const okNum = (v, a, b, d) => (Number.isFinite(+v) ? clamp(+v, a, b) : d);
// files come from other people: keep only what we know, in safe ranges
export function clean(j) {
  if (!j || j.v !== 1 || !Array.isArray(j.objs)) throw new Error('format');
  const b = blank(),
    s = Array.isArray(j.spawn) ? j.spawn : b.spawn;
  return {
    v: 1,
    id: /^c[a-z0-9]{1,20}$/.test(j.id) ? j.id : b.id,
    name: String(j.name || b.name).slice(0, 40),
    time: ['day', 'sunset', 'night', 'storm'].includes(j.time) ? j.time : 'day',
    goal: okNum(j.goal, 0.01, 0.9, 0.06),
    limit: okNum(j.limit, 0, 3600, 0),
    reward: okNum(j.reward, 0, 20000, 500),
    water: WATERS[j.water] ? j.water : 'rain',
    spawn: [okNum(s[0], -24, 24, 0), okNum(s[1], -24, 24, 12), okNum(s[2], -7, 7, 0)],
    ground: typeof j.ground === 'string' ? j.ground : null,
    mat: typeof j.mat === 'string' ? j.mat : null,
    lv: typeof j.lv === 'string' ? j.lv : null,
    objs: j.objs
      .slice(0, 600)
      .filter(o => Array.isArray(o) && OBJ[o[0]])
      .map(o => [o[0], okNum(o[1], -25, 25, 0), okNum(o[2], -25, 25, 0), okNum(o[3], -7, 7, 0), safeOpt(o[4])]),
  };
}
const safeOpt = o => {
  const r = {};
  if (o && typeof o === 'object') for (const k of ['col', 'roof', 'h', 's', 'q', 'look']) if (Number.isFinite(o[k])) r[k] = o[k];
  if (o && ['sedan', 'suv', 'van'].includes(o.type)) r.type = o.type;
  if (o && typeof o.text === 'string') r.text = o.text.slice(0, 24);
  return r;
};

// a saved level as a level the game can load
export async function toSpec(j, edit = false) {
  const g = j.ground ? undelta(await unpack(j.ground)) : null,
    m = j.mat ? new Uint8Array(await unpack(j.mat)) : null,
    w = j.lv ? undelta(await unpack(j.lv)) : null,
    W = WATERS[j.water];
  return {
    id: j.id,
    name: j.name,
    sub: tr('Your own level'),
    custom: j,
    edit,
    free: edit,
    reward: j.reward,
    goal: j.goal,
    limit: j.limit,
    time: j.time,
    n0: 99,
    abs: W[1],
    sc: W[2],
    spawn: j.spawn,
    intro: tr('A level made in the editor.'),
    build(B) {
      B.each((x, z, k) => {
        B.flow.ground[k] = g ? g[k] / 200 : 0.1 + (fb((x + 60) / 9, (z + 60) / 9, 9973, 1, 4) - 0.47) * 0.5;
        B.terrain.mat[k] = m ? m[k] : MAT.grass;
        if (w && w[k] > -9000) B.lv[k] = w[k] / 200;
      });
      B.terrain.tM.needsUpdate = true;
      if (!edit) {
        B.cars = [];
        B.people = [];
        for (const [t, x, z, a, o] of j.objs) {
          const T = OBJ[t],
            q = { ...o };
          if (T.live) {
            const e = T.make(x, z, a, q);
            (T.live === 'floaters' ? B.floaters : B[T.live]).push(e);
          } else T.put(B, x, z, a, q);
        }
      }
      B.each((x, z, k) => {
        if (B.lv[k] > B.flow.ground[k]) B.flow.md[k * 4] = 255;
      });
      B.plane(0.1, MAT.grass);
      B.hills(0.1);
      B.forest(60, 33, 85, 0.1);
      if (!edit && B.springs.some(s => !s.keep) && B.items.some(i => i.id === 'springs')) B.tasks.push({ id: 'springs', t: 'Shut off the springs' });
    },
  };
}
export class Editor {
  constructor(G) {
    this.G = G;
    this.on = false;
    this.r = 2.5;
    this.pow = 1;
    this.lvl = 0.3;
    this.first = null;
  }
  cats(c) {
    return ['Ground', 'Water level', 'Buildings', 'Nature', 'Street', 'Plumbing', 'Vehicles', 'People', 'Things'];
  }
  list(c) {
    if (c === 'Ground')
      return [
        ...Object.entries(BRUSH).map(([k, n]) => ['b:' + k, n]),
        ...Object.entries(MATS).map(([k, n]) => ['m:' + k, n]),
        ['b:spawn', 'Player start'],
      ];
    if (c === 'Water level') return Object.entries(WAT).map(([k, n]) => ['l:' + k, n]);
    return null;
  }
  label(k) {
    return BRUSH[k.slice(2)] || MATS[k.slice(2)] || WAT[k.slice(2)] || (k === 'b:spawn' ? 'Player start' : '');
  }
  dirty() {
    this.changed = true;
  }
  async start(j) {
    this.j = j;
    this.on = true;
    await this.G.loadSpec(await toSpec(j, true));
    const G = this.G;
    G.flow.frozen = true;
    for (const [t, x, z, a, o] of j.objs) {
      const r = place(G, t, x, z, a, { ...o });
      if (r) G.spawner.recs.push(r);
    }
    G.player.fly = true;
    G.player.p.y += 5;
    G.spawner.cat = 'Ground';
    G.spawner.cur = 'b:raise';
    this.changed = false;
    this.wet();
    G.play(true);
    G.useTablet();
    G.toast(tr('Editor: Q opens the tools, the mouse wheel changes the brush size'), 6);
  }
  stop() {
    this.on = false;
    this.G.flow.frozen = false;
    this.G.player.fly = false;
  }
  wet() {
    const B = this.G.B;
    this.G.flow.fill(B.lv);
  }
  cells(p, r, f) {
    const a = v => clamp(Math.round((v / L + 0.5) * N), 1, N - 2),
      b = [a(p.x - r), a(p.z - r), a(p.x + r), a(p.z + r)];
    for (let j = b[1]; j <= b[3]; j++)
      for (let i = b[0]; i <= b[2]; i++) {
        const d = Math.hypot((i + 0.5) * DX - L / 2 - p.x, (j + 0.5) * DX - L / 2 - p.z) / r;
        if (d < 1) f(j * N + i, d, i, j);
      }
    return b;
  }
  tool(k, p, { lp, LMB, RMB, dt }) {
    const G = this.G,
      { flow, terrain, B } = G,
      c = k[0],
      id = k.slice(2);
    if (k[1] !== ':' || !'bml'.includes(c)) return false;
    G.spawner.mark(p, k === 'b:spawn' ? 0.5 : this.r);
    if (!LMB) {
      this.first = null;
      if (this.edited) {
        this.edited = false;
        this.wet();
        G.rebase();
      }
      return true;
    }
    this.changed = true;
    let b = null;
    const g = flow.ground;
    if (k === 'b:spawn') {
      if (lp) {
        this.j.spawn = [+p.x.toFixed(2), +p.z.toFixed(2), +(G.player.yaw % 6.2832).toFixed(2)];
        G.toast(tr('The player will start here'));
      }
      return true;
    }
    if (c === 'b') {
      if (lp || this.first === null) this.first = p.y;
      const s = this.pow * dt;
      if (id === 'smooth') {
        const t = new Map();
        b = this.cells(p, this.r, k => {
          t.set(k, (g[k - 1] + g[k + 1] + g[k - N] + g[k + N]) / 4);
        });
        this.cells(p, this.r, (k, d) => {
          g[k] += (t.get(k) - g[k]) * Math.min(1, (1 - d) * 3);
        });
      } else
        b = this.cells(p, this.r, (k, d, i, j) => {
          const q = (1 - d * d) ** 2;
          if (id === 'raise') g[k] = Math.min(4.8, g[k] + q * s * 1.6);
          if (id === 'lower') g[k] = Math.max(-5, g[k] - q * s * 1.6);
          if (id === 'flat') g[k] += (this.first - g[k]) * Math.min(1, dt * 9 * smooth(1, 0.7, d));
          if (id === 'bumps') g[k] = clamp(g[k] + (fb(i * 0.13, j * 0.13, 9973, 5, 3) - 0.45) * q * s * 3, -5, 4.8);
        });
    }
    if (c === 'm') {
      b = this.cells(p, this.r, k => {
        terrain.mat[k] = MAT[id];
      });
      terrain.tM.needsUpdate = true;
    }
    if (c === 'l') {
      if (id === 'fill') {
        if (lp) this.flood(p);
        return true;
      }
      this.cells(p, this.r, k => {
        if (id === 'none') B.lv[k] = -99;
        else if (g[k] < this.lvl) B.lv[k] = this.lvl;
      });
      this.edited = true;
      if ((this.wt = (this.wt || 0) + dt) > 0.15) {
        this.wt = 0;
        this.wet();
      }
      return true;
    }
    if (b) {
      flow.touch(...b);
      this.edited = true;
    }
    return true;
  }
  // fills the hollow under the cursor up to the lowest edge (or to the chosen level when it is lower)
  flood(p) {
    const { flow, B } = this.G,
      g = flow.solid,
      s = flow.idx(p.x, p.z),
      top = this.lvl,
      seen = new Uint8Array(N * N),
      q = [s];
    if (g[s] >= top) {
      this.G.toast(tr('The ground is above the chosen water level'));
      return;
    }
    seen[s] = 1;
    while (q.length) {
      const c = q.pop();
      B.lv[c] = top;
      const i = c % N,
        j = (c / N) | 0;
      if (i > 0 && !seen[c - 1] && g[c - 1] < top) {
        seen[c - 1] = 1;
        q.push(c - 1);
      }
      if (i < N - 1 && !seen[c + 1] && g[c + 1] < top) {
        seen[c + 1] = 1;
        q.push(c + 1);
      }
      if (j > 0 && !seen[c - N] && g[c - N] < top) {
        seen[c - N] = 1;
        q.push(c - N);
      }
      if (j < N - 1 && !seen[c + N] && g[c + N] < top) {
        seen[c + N] = 1;
        q.push(c + N);
      }
    }
    this.wet();
  }
  wheel(s) {
    this.r = clamp(this.r * (s > 0 ? 0.85 : 1.18), 0.3, 9);
    this.G.spawner.show();
  }
  // settings under the list of tools
  panel(e) {
    const j = this.j,
      box = document.createElement('div');
    box.className = 'set';
    const add = (t, el) => {
        const l = document.createElement('label'),
          s = document.createElement('span');
        s.textContent = tr(t);
        l.append(s, el);
        box.append(l);
        return el;
      },
      inp = (t, v, f, o = {}) => {
        const i = document.createElement('input');
        Object.assign(i, { type: 'number', value: v, ...o });
        i.oninput = () => {
          f(o.type === 'text' ? i.value : +i.value);
          this.changed = true;
        };
        i.onkeydown = q => q.stopPropagation();
        return add(t, i);
      },
      sel = (t, v, opts, f) => {
        const i = document.createElement('select');
        for (const [k, n] of opts) {
          const q = document.createElement('option');
          q.value = k;
          q.textContent = tr(n);
          q.selected = k === v;
          i.append(q);
        }
        i.onchange = () => {
          f(i.value);
          this.changed = true;
        };
        return add(t, i);
      };
    inp('Name', j.name, v => (j.name = v.slice(0, 40)), { type: 'text', maxLength: 40 });
    inp('Water level (m)', this.lvl, v => (this.lvl = clamp(v || 0, -5, 4.5)), { step: 0.05 });
    inp('Brush strength', this.pow, v => (this.pow = clamp(v || 0.1, 0.1, 5)), { step: 0.1, min: 0.1, max: 5 });
    sel(
      'Weather',
      j.time,
      [
        ['day', 'Day'],
        ['sunset', 'Sunset'],
        ['night', 'Night'],
        ['storm', 'Storm'],
      ],
      v => {
        j.time = v;
        this.G.setSky(v);
      }
    );
    sel(
      'Kind of water',
      j.water,
      Object.entries(WATERS).map(([k, v]) => [k, v[0]]),
      v => {
        j.water = v;
        this.G.tint(WATERS[v]);
      }
    );
    inp('Dry below (%)', Math.round(j.goal * 100), v => (j.goal = clamp(v / 100, 0.01, 0.9)), { min: 1, max: 90 });
    inp('Time limit (s, 0 = none)', j.limit, v => (j.limit = clamp(v || 0, 0, 3600)), { min: 0 });
    inp('Reward', j.reward, v => (j.reward = clamp(v || 0, 0, 20000)), { min: 0 });
    const row = document.createElement('div');
    row.className = 'acts';
    for (const [t, f] of [
      ['Save', () => this.save()],
      ['Test', () => this.test()],
      ['Export to a file', () => this.export()],
      ['Exit the editor', () => this.exit()],
    ]) {
      const b = document.createElement('button');
      b.textContent = tr(t);
      b.onclick = f;
      row.append(b);
    }
    e.append(box, row);
  }
  async collect() {
    const { flow, terrain, B, spawner } = this.G,
      j = this.j;
    const G0 = new Float32Array(flow.ground),
      recs = spawner.recs.filter(r => !OBJ[r.type].live); // ground without the holes made by sewers
    for (const r of [...recs].reverse()) r.undo();
    j.ground = await pack(delta(k => Math.round(clamp(flow.ground[k], -80, 80) * 200)));
    j.mat = await pack(terrain.mat);
    j.lv = await pack(delta(k => (B.lv[k] > flow.ground[k] ? Math.round(B.lv[k] * 200) : -10000)));
    const live = spawner.recs.filter(r => OBJ[r.type].live);
    spawner.recs = live;
    for (const r of recs) {
      const q = place(this.G, r.type, r.x, r.z, r.a, r.o);
      if (q) spawner.recs.push(q);
    }
    j.objs = spawner.recs.map(r => [r.type, r.x, r.z, r.a, safeOpt(r.o)]);
    return j;
  }
  async save(quiet) {
    await this.collect();
    const l = customList().filter(q => q.id !== this.j.id);
    l.push(structuredClone(this.j));
    const ok = store(l);
    this.changed = false;
    if (!quiet || !ok) this.G.toast(tr(ok ? 'Level saved' : 'The browser has no room left for levels. Export this one to a file.'), 4);
    return ok;
  }
  async test() {
    await this.save(true);
    const j = this.j;
    this.stop();
    this.G.spawner.toggle(false);
    await this.G.loadSpec(await toSpec(clean(j)));
    this.G.testing = j;
    this.G.play(true);
    this.G.toast(tr('Testing. P goes back to the editor.'), 5);
  }
  async export() {
    await this.save(true);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(this.j)], { type: 'application/json' }));
    a.download = (this.j.name.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40) || 'level') + '.drain.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async exit() {
    await this.save(true);
    this.stop();
    this.G.spawner.toggle(false);
    await this.G.load('parking');
    this.G.play(false);
  }
}
export async function importFile(f) {
  const j = clean(JSON.parse(await f.text()));
  const l = customList();
  if (l.some(q => q.id === j.id)) j.id = 'c' + Date.now().toString(36);
  l.push(j);
  if (!store(l)) throw new Error('full');
  return j;
}
