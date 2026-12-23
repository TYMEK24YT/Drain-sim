// The magic tablet: a list of things (Q) and placing them with the mouse. Used by the sandbox and by the level editor.
import * as THREE from 'three';
import { L, N, clamp, smooth } from './core.js';
import { OBJ, place } from './objects.js';
import { tr } from './i18n.js';
import { ICONS } from './tablet.js';
const R = Math.random,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const WATER = {
  pour: 'Stream of water (hold)',
  ball: 'Water ball, 6 m³',
  big: 'Giant water ball, 30 m³',
  wave: 'Big wave',
  tsunami: 'Tsunami',
  suck: 'Vacuum hole (hold)',
  whirl: 'Whirlpool (hold)',
  rise: 'Raise the water by 50 cm',
  rain: 'Downpour on or off',
  drainhere: 'Open drain',
  dry: 'Dry everything',
};
const CATS = ['Water', 'Vehicles', 'People', 'Things', 'Buildings', 'Nature', 'Street', 'Plumbing'];
export class Spawner {
  constructor(G) {
    Object.assign(this, { G, cur: 'w:pour', cat: 'Water', rot: 0, recs: [], open: false, cool: 0 });
    this.el = document.getElementById('pal');
  }
  reset() {
    this.recs = [];
    if (this.ghost) this.ghost.visible = false;
  }
  cats() {
    return this.G.editor?.on ? this.G.editor.cats(CATS) : CATS;
  }
  list(c) {
    if (c === 'Water') return Object.entries(WATER).map(([k, n]) => ['w:' + k, n]);
    if (this.G.editor?.on) {
      const e = this.G.editor.list(c);
      if (e) return e;
    }
    return Object.entries(OBJ)
      .filter(([, o]) => o.cat === c)
      .map(([k, o]) => [k, o.name]);
  }
  toggle(on = !this.open) {
    this.open = on;
    this.el.hidden = !on;
    if (on) {
      this.find = '';
      this.draw();
      this.G.unlock();
    } else {
      this.G.tablet.job = null;
      this.show();
      this.G.lock();
    }
  }
  // what the 3D tablet shows
  show() {
    const k = this.cur,
      ed = this.G.editor,
      c = k.startsWith('w:') ? 'Water' : OBJ[k]?.cat || (k[0] === 'l' ? 'Water level' : 'Ground');
    this.G.tablet.paint(k, this.name(), c, ed?.on && 'bml'.includes(k[0]) && k[1] === ':' ? tr('Brush: {n} m', { n: ed.r.toFixed(1) }) : '');
  }
  draw() {
    const e = this.el,
      mk = (t, c, x) => {
        const n = document.createElement(t);
        if (c) n.className = c;
        if (x !== undefined) n.textContent = x;
        return n;
      },
      svg = k => {
        const i = mk('i');
        i.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[k] || ICONS.Things}</svg>`;
        return i;
      };
    e.textContent = '';
    const cats = this.cats();
    if (!cats.includes(this.cat)) this.cat = cats[0];
    const ed = this.G.editor?.on;
    e.classList.toggle('ed', !!ed);
    const top = mk('header'),
      ti = mk('b', '', tr(ed ? 'Editor' : 'Create')),
      f = mk('input'),
      x = mk('button', 'x', '×');
    f.type = 'search';
    f.placeholder = tr('Search');
    f.setAttribute('aria-label', tr('Search'));
    f.value = this.find || '';
    x.setAttribute('aria-label', tr('Close'));
    x.onclick = () => this.toggle(false);
    top.append(ti, f, x);
    const nav = mk('nav'),
      grid = mk('div', 'cards');
    for (const c of cats) {
      const b = mk('button');
      b.append(svg(c), mk('span', '', tr(c)));
      b.onclick = () => {
        this.cat = c;
        this.find = f.value = '';
        fill();
      };
      b.c = c;
      nav.append(b);
    }
    const fill = () => {
      for (const b of nav.children) b.className = !this.find && b.c === this.cat ? 'on' : '';
      grid.textContent = '';
      const q = (this.find || '').toLowerCase(),
        all = q
          ? cats.flatMap(c => this.list(c)).filter(([, n]) => tr(n).toLowerCase().includes(q) || n.toLowerCase().includes(q))
          : this.list(this.cat);
      for (const [k, n] of all) {
        const b = mk('button', k === this.cur ? 'on' : ''),
          c = mk('canvas');
        c.width = c.height = 192;
        c.dataset.k = k;
        b.append(c, mk('span', '', tr(n)));
        b.onclick = () => this.pick(k);
        grid.append(b);
      }
      if (!all.length) grid.append(mk('p', '', tr('Nothing found')));
      grid.scrollTop = 0;
      this.G.tablet.fill(grid);
    };
    f.oninput = () => {
      this.find = f.value.trim();
      fill();
    };
    f.onkeydown = q => {
      if (q.key === 'Escape') return;
      q.stopPropagation();
      if (q.key === 'Enter') grid.querySelector('button')?.click();
    };
    const foot = mk('footer');
    for (const [k, t] of [
      [tr('Left'), 'places'],
      [tr('Right'), 'removes'],
      ['T', 'turns'],
      ['Q', 'closes'],
    ]) {
      const s = mk('span');
      s.append(mk('kbd', '', k), document.createTextNode(tr(t)));
      foot.append(s);
    }
    const main = mk('div', 'main');
    main.append(nav, grid);
    if (ed) {
      const s = mk('aside');
      this.G.editor.panel(s);
      main.append(s);
    }
    e.append(top, main, foot);
    fill();
  }
  pick(k) {
    this.cur = k;
    const o = OBJ[k];
    if (o?.ask) {
      this.text = (prompt(tr(o.ask), this.text || 'DRAIN SIM') || 'DRAIN SIM').slice(0, 24);
    }
    this.toggle(false);
    this.G.useTablet();
    this.G.toast(tr(this.name()));
    if (k === 'w:rise' || k === 'w:rain' || k === 'w:dry') this.instant(k.slice(2));
  }
  name() {
    const k = this.cur;
    return k.startsWith('w:') ? WATER[k.slice(2)] : OBJ[k]?.name || this.G.editor?.label(k) || k;
  }
  instant(k) {
    const f = this.G.flow;
    if (k === 'rise') f.pour = 8;
    if (k === 'rain') {
      this.G.B.storm = !this.G.B.storm;
    }
    if (k === 'dry') {
      f.fill(new Float32Array(N * N).fill(-99));
    }
  }
  aim(max = 18) {
    const { cam, flow, player } = this.G,
      o = cam.position,
      d = V(0, 0, -1).applyQuaternion(cam.quaternion),
      w = {};
    for (let t = 0.4; t < max; t += 0.08) {
      const x = o.x + d.x * t,
        y = o.y + d.y * t,
        z = o.z + d.z * t;
      if (Math.abs(x) > L / 2 - 0.6 || Math.abs(z) > L / 2 - 0.6) return null;
      if (y < flow.solidAt(x, z)) return V(x, flow.solidAt(x, z), z);
      if (this.cur.startsWith('w:') || this.cur.startsWith('v:') || this.cur.startsWith('f:')) {
        flow.sample(x, z, w);
        if (w.y > -50 && y < w.y) return V(x, w.y, z);
      }
    }
    return null;
  }
  mark(p, r) {
    if (!this.ghost) {
      this.ghost = new THREE.Group();
      const m = new THREE.MeshBasicMaterial({ color: 0xffb300, transparent: true, opacity: 0.7, depthWrite: false }),
        a = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 56), m),
        b = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.5), m);
      a.rotation.x = b.rotation.x = -Math.PI / 2;
      b.position.z = 0.75;
      this.ghost.add(a, b);
      this.G.scene.add(this.ghost);
    }
    this.ghost.visible = true;
    this.ghost.position.set(p.x, p.y + 0.06, p.z);
    this.ghost.rotation.y = this.rot;
    this.ghost.scale.setScalar(r);
  }
  tool({ lp, rp, LMB, RMB, dt, d }) {
    const G = this.G,
      k = this.cur,
      p = this.aim();
    this.cool -= dt;
    if (!p) {
      if (this.ghost) this.ghost.visible = false;
      return;
    }
    const T = OBJ[k];
    this.mark(p, T ? Math.max(0.5, T.r * 0.8) : 1);
    if (G.editor?.on && G.editor.tool(k, p, { lp, rp, LMB, RMB, dt })) return;
    if (k.startsWith('w:')) {
      if (LMB) this.water(k.slice(2), p, d, dt, lp);
      if (rp) this.remove(p);
      return;
    }
    if (lp && T) {
      const o = T.ask ? { text: this.text } : {};
      const r = place(G, k, p.x, p.z, this.rot, o);
      if (r) {
        this.recs.push(r);
        G.audio.knock?.('crate', 0.5, 0.3);
        G.tasks();
        G.editor?.on && G.editor.dirty();
      }
    }
    if (rp) this.remove(p);
  }
  remove(p) {
    let b = null,
      m = 3.2;
    for (const r of this.recs) {
      const q = r.at?.() || r,
        d = Math.hypot(q.x - p.x, q.z - p.z) - (OBJ[r.type].r > 5 ? 2.5 : 0);
      if (d < m) {
        m = d;
        b = r;
      }
    }
    if (b) {
      b.undo();
      this.recs = this.recs.filter(r => r !== b);
      this.G.audio.dig?.(1);
      this.G.tasks();
      this.G.editor?.on && this.G.editor.dirty();
      return true;
    }
    const v = this.G.vehicles.list.find(q => Math.hypot(q.p.x - p.x, q.p.z - p.z) < 2.4);
    if (v) this.G.vehicles.remove(v);
  }
  blob(p, vol, h, vel = V()) {
    const { spray } = this.G,
      n = Math.min(1400, (260 + vol * 40) | 0),
      r = Math.cbrt(vol * 0.24);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283,
        u = R() * 2 - 1,
        q = Math.cbrt(R()) * r,
        s = Math.sqrt(1 - u * u);
      spray.add(
        0,
        p.x + Math.cos(a) * s * q,
        p.y + h + u * q,
        p.z + Math.sin(a) * s * q,
        0.02 + R() * 0.05,
        vel.x + (R() - 0.5) * 0.7,
        vel.y + (R() - 0.5) * 0.7,
        vel.z + (R() - 0.5) * 0.7,
        6,
        vol / n
      );
    }
  }
  water(k, p, d, dt, lp) {
    const G = this.G,
      { flow, spray } = G,
      fx = d.x / (Math.hypot(d.x, d.z) || 1),
      fz = d.z / (Math.hypot(d.x, d.z) || 1);
    if (k === 'pour') {
      const q = 2.5 * dt;
      flow.volume(p.x, p.z, 0.9, q * 0.75, 0, 0, 0.05);
      for (let i = 0; i < 9; i++)
        spray.add(
          0,
          p.x + (R() - 0.5) * 0.5,
          p.y + 3 + R() * 0.6,
          p.z + (R() - 0.5) * 0.5,
          0.016 + R() * 0.03,
          (R() - 0.5) * 0.4,
          -2,
          (R() - 0.5) * 0.4,
          3,
          (q * 0.25) / 9
        );
    }
    if (k === 'suck') {
      const h = flow.sample(p.x, p.z, {}).h;
      flow.volume(p.x, p.z, 1.6, -Math.min(6 * dt, h * 0.5));
    }
    if (k === 'whirl')
      for (let i = 0; i < 10; i++) {
        const a = i * 0.628 + flow.time,
          r = 1.2 + (i % 2) * 0.8;
        flow.splat(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, 0.8, 0, -Math.sin(a) * dt * 14, Math.cos(a) * dt * 14, 0.02);
      }
    if (!lp) return;
    if (k === 'ball') this.blob(p, 6, 3.5);
    if (k === 'big') this.blob(p, 30, 5);
    if (k === 'drainhere') G.putDrain(p);
    if (k === 'dry' || k === 'rise' || k === 'rain') this.instant(k);
    if (k === 'wave' || k === 'tsunami') {
      const big = k === 'tsunami',
        W = big ? 13 : 5,
        H = big ? 1.7 : 0.8,
        sp = big ? 6.5 : 4.2,
        o = G.player.p;
      for (let i = -W; i <= W; i += 0.8)
        for (let b = 0; b < (big ? 5 : 3); b++) {
          const x = o.x + fx * (3.2 + b * 0.7) - fz * i,
            z = o.z + fz * (3.2 + b * 0.7) + fx * i;
          if (Math.abs(x) > 25 || Math.abs(z) > 25) continue;
          flow.splat(x, z, 1.1, H * 0.55, fx * sp, fz * sp, 0.4);
        }
      for (let i = 0; i < (big ? 700 : 260); i++) {
        const s = (R() * 2 - 1) * W,
          x = o.x + fx * 3.5 - fz * s,
          z = o.z + fz * 3.5 + fx * s;
        spray.add(
          0,
          x,
          flow.solidAt(x, z) + H * R() + 0.2,
          z,
          0.012 + R() * 0.03,
          fx * sp * (0.7 + R() * 0.6),
          1 + R() * 3,
          fz * sp * (0.7 + R() * 0.6),
          4
        );
      }
      G.audio.boom(0.6, true);
    }
  }
}
