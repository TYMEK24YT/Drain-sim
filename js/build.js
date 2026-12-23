// Builder of places: ground, obstacles, drains, valves, leaks and props. Metres, the middle of the map is (0,0), range ±25.6.
import * as THREE from 'three';
import { N, L, DX, fb, clamp, smooth, lerp, val } from './core.js';
import { G, MAT, wet, std } from './gfx.js';
import { Kit, mats, uvBox, car, tree, bush, house, lampPost, palm, grate, leafPile, valveModel, rnd, reseed } from './props.js';

export class Build {
  constructor(scene, flow, terrain) {
    Object.assign(this, { scene, flow, terrain });
    this.g = new THREE.Group();
    scene.add(this.g);
    this.K = new Kit();
    this.K.col = [];
    this.leaks = [];
    this.rides = [];
    this.gates = [];
    this.lv = new Float32Array(N * N).fill(-99);
    this.items = [];
    this.drains = [];
    this.sewers = [];
    this.jets = [];
    this.floaters = [];
    this.springs = [];
    this.tasks = [];
    this.bags = 0;
    this.dam = null;
    flow.obst.fill(-99);
    flow.md.fill(0);
    flow.srcOn = 1;
    flow.srcLevel = 0;
    flow.sinkLevel = -9;
    flow.rain = 0;
  }
  each(f) {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) f((i + 0.5) * DX - L / 2, (j + 0.5) * DX - L / 2, j * N + i);
  }
  field(f) {
    this.each((x, z, k) => {
      const [h, m] = f(x, z);
      this.flow.ground[k] = h;
      this.terrain.mat[k] = m;
    });
    this.terrain.tM.needsUpdate = true;
  }
  rect(x0, z0, x1, z1, f) {
    const a = i => Math.round((i / L + 0.5) * N);
    for (let j = Math.max(0, a(z0)); j < Math.min(N, a(z1)); j++)
      for (let i = Math.max(0, a(x0)); i < Math.min(N, a(x1)); i++) f(j * N + i, (i + 0.5) * DX - L / 2, (j + 0.5) * DX - L / 2);
  }
  obst(x0, z0, x1, z1, top) {
    this.rect(x0, z0, x1, z1, k => {
      this.flow.obst[k] = Math.max(this.flow.obst[k], top);
    });
  }
  obstR(x, z, hw, hd, ry, top) {
    const c = Math.cos(ry),
      s = Math.sin(ry),
      r = Math.hypot(hw, hd);
    this.rect(x - r, z - r, x + r, z + r, (k, X, Z) => {
      const a = X - x,
        b = Z - z,
        u = a * c - b * s,
        v = a * s + b * c;
      if (Math.abs(u) < hw && Math.abs(v) < hd) this.flow.obst[k] = Math.max(this.flow.obst[k], top);
    });
  }
  mask(ch, x0, z0, x1, z1) {
    this.rect(x0, z0, x1, z1, k => {
      this.flow.md[k * 4 + ch] = 255;
    });
  }
  water(x0, z0, x1, z1, y) {
    this.rect(x0, z0, x1, z1, k => {
      this.lv[k] = y;
    });
  }
  y(x, z) {
    return this.flow.groundAt(x, z);
  }
  car(x, z, ry, col, type) {
    const y = this.y(x, z);
    car(this.K, x, y, z, ry, col, type);
    this.obstR(x, z, 2.05, 0.82, ry, y + 0.95);
    this.obstR(x - 0.3 * Math.cos(ry), z + 0.3 * Math.sin(ry), 1.2, 0.75, ry, y + 1.45);
  }
  house(x, z, w, d, h, ry, col, roof, br) {
    const y = this.y(x, z);
    house(this.K, w, d, h, x, y, z, ry, col, roof, br);
    this.obstR(x, z, w / 2, d / 2, ry, y + h);
  }
  tree(x, z, h, q) {
    const y = this.y(x, z);
    tree(this.K, x, y, z, h, q);
    if (Math.abs(x) < 25 && Math.abs(z) < 25) this.obstR(x, z, 0.2, 0.2, 0, y + 3);
  }
  drain(x, z, q = 0.8, r = 0.34) {
    const y = this.y(x, z),
      g = new THREE.Group();
    g.position.set(x, y + 0.02, z);
    const gr = grate(r),
      lp = leafPile(r * 1.7);
    g.add(gr, lp);
    this.g.add(g);
    const d = { x, z, y, r, q, open: false, pile: lp };
    this.drains.push(d);
    this.items.push({
      get p() {
        return new THREE.Vector3(x, y, z);
      },
      r: 2.7,
      mark: 'Drain',
      label: 'unclog the drain',
      hold: 1.3,
      gone: () => d.open,
      kind: 'drain',
      d,
    });
    return d;
  }
  sewer(x, z) {
    const y = this.y(x, z),
      K = new Kit(),
      g = new THREE.Group();
    this.rect(x - 0.7, z - 0.7, x + 0.7, z + 0.7, (k, X, Z) => {
      if (Math.hypot(X - x, Z - z) < 0.62) {
        this.flow.ground[k] = y - 1.2;
        this.flow.md[k * 4 + 2] = 255;
        this.terrain.mat[k] = MAT.concrete;
      }
    });
    K.add('metal', new THREE.TorusGeometry(0.5, 0.045, 10, 48), 0x4d5256, 0, 0.05, 0, Math.PI / 2);
    K.add('conc', new THREE.RingGeometry(0.47, 0.86, 48, 1), 0xa8a399, 0, 0.035, 0, -Math.PI / 2);
    K.add('conc', new THREE.CylinderGeometry(0.86, 0.88, 0.12, 48, 1, true), 0xa8a399, 0, -0.025, 0);
    K.cyl('metal', 0.5, 0.5, 0.06, 1.25, 0.05, 0.7, 0x565c60, 32);
    for (let i = -2; i <= 2; i++) K.box('metal', 0.7 - Math.abs(i) * 0.12, 0.02, 0.05, 1.25, 0.085, 0.7 + i * 0.16, 0x747b80);
    K.cyl('rubber', 0.56, 0.56, 0.02, 0, -1.15, 0, 0x020303, 30);
    K.add('conc', new THREE.CylinderGeometry(0.48, 0.48, 1.2, 30, 1, true), 0x55524d, 0, -0.6, 0);
    for (const s of [-1, 1]) {
      K.box('metal', 0.04, 0.9, 0.04, s * 0.8, 0.45, -1.05, 0xffb300);
    }
    K.box('paint', 1.7, 0.14, 0.03, 0, 0.78, -1.05, 0xf08a00);
    K.box('paint', 0.3, 0.145, 0.035, -0.45, 0.78, -1.05, 0xffffff);
    K.box('paint', 0.3, 0.145, 0.035, 0.35, 0.78, -1.05, 0xffffff);
    // control box of the sewer station
    K.box('paint', 0.56, 1.0, 0.36, -1.3, 0.62, -0.5, 0x2f6b45, 1, 0.03);
    K.box('metal', 0.4, 0.3, 0.02, -1.3, 0.86, -0.31, 0x15191b);
    K.cyl('gloss', 0.05, 0.05, 0.05, -1.3, 0.58, -0.31, 0xc4161c, 18, Math.PI / 2);
    K.box('conc', 0.7, 0.14, 0.5, -1.3, 0.07, -0.5, 0xa8a399, 1);
    K.done(g);
    this.K.solid(0.6, 1.1, 0.4, x - 1.3, y + 0.55, z - 0.5);
    this.station = true;
    this.items.push({
      p: new THREE.Vector3(x - 1.3, y + 0.75, z - 0.3),
      r: 2.2,
      mark: 'Sewer station',
      label: 'start the sewer pumps',
      msg: 'The station is pumping the sewers out!',
      hold: 1.8,
      kind: 'station',
      gone: () => !this.net || this.net.boost > 0 || this.net.cool > 0 || this.net.v < this.net.cap * 0.4,
      fn: () => {
        this.net.boost = 26;
      },
    });
    g.traverse(m => {
      if (m.isMesh && m.material === mats().conc) m.material.side = THREE.DoubleSide;
    });
    g.position.set(x, y, z);
    this.g.add(g);
    this.sewers.push({ x, z });
  }
  // a valve; valves with the same id close the same thing
  valve(x, z, ry, label, fn, o = {}) {
    const y = o.y ?? this.y(x, z),
      m = valveModel(o.col);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    this.g.add(m);
    this.K.solid(0.22, 1.1, 0.22, x, y + 0.55, z);
    const it = {
      p: new THREE.Vector3(x + Math.sin(ry) * 0.13, y + 1, z + Math.cos(ry) * 0.13),
      r: 2,
      mark: o.mark || 'Valve',
      label,
      hold: o.hold || 1.4,
      done: false,
      gone: () => it.done,
      kind: 'valve',
      wheel: m.userData.wheel,
      msg: o.msg,
      need: o.need,
      fn: () => {
        for (const q of this.items) if (q === it || (o.id && q.id === o.id)) q.done = true;
        fn();
      },
    };
    it.id = o.id;
    this.items.push(it);
    return it;
  }
  // a spot where a pipe can burst; repaired by holding E
  leak(x, z, o = {}) {
    const y = o.y ?? this.y(x, z),
      K = new Kit(),
      g = new THREE.Group();
    K.cyl('metal', 0.06, 0.06, 0.34, 0, 0.17, 0, 0x8b5a2f, 16);
    K.cyl('metal', 0.1, 0.1, 0.05, 0, 0.33, 0, 0x7a7f83, 16);
    K.cyl('metal', 0.12, 0.14, 0.04, 0, 0.02, 0, 0x6b7074, 16);
    K.done(g);
    const c = new THREE.Group(),
      K2 = new Kit();
    K2.cyl('gloss', 0.13, 0.13, 0.16, 0, 0.3, 0, 0x2f9e44, 20);
    K2.box('metal', 0.3, 0.05, 0.05, 0, 0.3, 0.1, 0xc9ced2);
    K2.done(c);
    c.visible = false;
    g.add(c);
    g.position.set(x, y, z);
    this.g.add(g);
    this.K.solid(0.2, 0.36, 0.2, x, y + 0.18, z);
    const a = o.a ?? rnd() * 6.283,
      j = { x, y: y + 0.38, z, vx: Math.cos(a) * 0.7, vy: 3.1, vz: Math.sin(a) * 0.7, q: o.q || 0.11, on: false, r: 0.014, w: 0.06 },
      l = {
        x,
        z,
        j,
        get on() {
          return j.on;
        },
        set on(v) {
          j.on = v;
          c.visible = !v && l.was;
          if (v) l.was = true;
        },
      };
    this.jets.push(j);
    this.leaks.push(l);
    this.items.push({
      p: new THREE.Vector3(x, y + 0.3, z),
      r: 2.3,
      mark: 'Burst pipe',
      label: 'repair the pipe',
      hold: 1.8,
      gone: () => !j.on,
      kind: 'leak',
      fn: () => {
        l.on = false;
        this.leakFixed?.();
      },
    });
    return l;
  }
  // floodgate: a plate that slides down or up and changes the flow
  gate(x, z0, z1, lo, hi, open, th = 0.3) {
    const K = new Kit(),
      g = new THREE.Group(),
      w = z1 - z0,
      h = hi - lo;
    K.box('metal', 0.14, h, w, 0, h / 2, 0, 0x8d969c, 1);
    for (let i = 1; i < 5; i++) K.box('metal', 0.24, 0.1, w, 0, (h * i) / 5, 0, 0x727b81, 1);
    K.box('paint', 0.15, 0.25, w, 0, 0.14, 0, 0xe0a100, 1);
    K.done(g);
    this.g.add(g);
    const G0 = {
      g,
      x,
      set: t => {
        G0.t = t;
        g.position.set(x, lo + t * (h - 0.15), (z0 + z1) / 2);
        const top = t > 0.5 ? -99 : hi;
        this.rect(x - th / 2, z0, x + th / 2, z1, k => {
          this.flow.obst[k] = top;
        });
        if (this.done) {
          const a = v => Math.round((v / L + 0.5) * N);
          this.flow.touch(a(x - th) - 1, a(z0) - 1, a(x + th) + 1, a(z1) + 1);
        }
      },
      v: 0,
      move: v => {
        G0.v = v;
      },
    };
    G0.set(open ? 1 : 0);
    this.gates.push(G0);
    return G0;
  }
  // a big electric pump that belongs to the place: intake at (x, z), body at (o.px, o.pz), pipe through the ceiling o.top to the street at o.out.
  // It has to be started by hand; on the harder levels it stops from time to time and has to be started again.
  motor(x, z, o) {
    const y = this.y(x, z),
      by = this.y(o.px, o.pz),
      K = this.K,
      col = 0xd8641a,
      up = o.top ?? by + 2;
    K.nc = true;
    K.cyl('metal', 0.34, 0.4, 0.34, x, y + 0.17, z, 0x4d5256, 24);
    for (let i = 0; i < 10; i++)
      K.cyl('metal', 0.02, 0.02, 0.34, x + Math.cos(i * 0.628) * 0.42, y + 0.17, z + Math.sin(i * 0.628) * 0.42, 0x9aa3aa, 8);
    K.tube(
      'gloss',
      [
        [x, y + 0.3, z],
        [x, by + 0.35, z],
        [lerp(x, o.px, 0.5), by + 0.5, lerp(z, o.pz, 0.5)],
        [o.px, by + 0.55, o.pz],
      ],
      0.13,
      col,
      30,
      12
    );
    K.nc = false;
    K.box('metal', 1.1, 0.12, 0.7, o.px, by + 0.06, o.pz, 0x2a2f33, 1);
    K.cyl('gloss', 0.27, 0.27, 0.7, o.px, by + 0.46, o.pz, col, 28, 0, Math.PI / 2);
    for (const s of [-0.36, 0.36]) K.cyl('metal', 0.3, 0.3, 0.05, o.px + s, by + 0.46, o.pz, 0x8d969c, 28, 0, Math.PI / 2);
    K.box('paint', 0.34, 0.5, 0.16, o.px + 0.1, by + 1.05, o.pz, 0x2a2f33, 1, 0.02);
    K.nc = true;
    K.tube(
      'gloss',
      [
        [o.px - 0.3, by + 0.6, o.pz],
        [o.px - 0.42, by + 1.2, o.pz],
        [o.px - 0.42, up, o.pz],
      ],
      0.11,
      col,
      24,
      12
    );
    const lm = new THREE.MeshBasicMaterial({ color: 0x400000 }),
      led = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), lm);
    led.position.set(o.px + 0.1, by + 1.36, o.pz);
    this.g.add(led);
    let j = null;
    if (o.out) {
      const [ox, oz] = o.out,
        oy = this.y(ox, oz);
      K.cyl('gloss', 0.12, 0.12, 0.75, ox, oy + 0.37, oz, col, 18);
      K.cyl('gloss', 0.12, 0.12, 0.5, ox + 0.2, oy + 0.72, oz, col, 18, 0, Math.PI / 2);
      K.cyl('metal', 0.42, 0.46, 0.05, ox + 1.05, oy + 0.03, oz, 0x33383b, 28);
      j = { x: ox + 0.45, y: oy + 0.72, z: oz, vx: 1.9, vy: 0.2, vz: 0, q: 0, on: false, r: 0.03, w: 0.13, vis: true };
      this.jets.push(j);
    }
    K.nc = false;
    const m = { x, z, p: new THREE.Vector3(o.px, by + 0.5, o.pz), q: o.q, on: false, flow: 0, t: 0, jet: j, run: o.run, lm };
    (this.motors ||= []).push(m);
    this.items.push({
      p: new THREE.Vector3(o.px + 0.1, by + 1.05, o.pz),
      r: 2.4,
      mark: o.mark || 'Big pump',
      label: 'start the pump',
      msg: 'The pump is running',
      hold: 2,
      kind: 'motor',
      need: o.need,
      gone: () => m.on,
      fn: () => {
        m.on = true;
        m.t = this.hard ? (this.hard > 1 ? 75 : 130) * (0.7 + Math.random() * 0.6) : 1e9;
      },
    });
    return m;
  }
  // called every frame
  drive(dt) {
    const w = {};
    for (const m of this.motors || []) {
      const live = m.on && (!m.run || m.run());
      let q = 0;
      if (live) {
        const h = this.flow.sample(m.x, m.z, w).h;
        q = m.q * smooth(0.04, 0.4, h);
        if (h > 0.02) this.flow.volume(m.x, m.z, 1.2, -Math.min(q * dt, h * 0.35));
        if ((m.t -= dt) < 0) {
          m.on = false;
          this.say?.('A big pump has stopped! Start it again.');
        }
      }
      m.flow += (q - m.flow) * Math.min(1, dt * 2);
      if (m.jet) {
        m.jet.on = m.flow > 0.05;
        m.jet.vx = 0.7 + 1.4 * Math.min(1, m.flow / m.q);
      }
      m.lm.color.setRGB(live ? 0.1 : 3.5, live ? 3 : 0.1, 0.1);
    }
  }
  // a plate in any direction that closes or opens a rectangular gap: lo..hi are its heights
  sluice(x0, z0, x1, z1, lo, hi, open, col = 0x8d969c, top = hi) {
    const K = new Kit(),
      g = new THREE.Group(),
      w = x1 - x0,
      d = z1 - z0,
      h = hi - lo,
      ax = w > d,
      a = v => Math.round((v / L + 0.5) * N);
    K.box('metal', ax ? w : 0.14, h, ax ? 0.14 : d, 0, h / 2, 0, col, 1);
    for (let i = 1; i < 5; i++) K.box('metal', ax ? w : 0.22, 0.1, ax ? 0.22 : d, 0, (h * i) / 5, 0, 0x727b81, 1);
    K.done(g);
    this.g.add(g);
    const G0 = {
      g,
      v: 0,
      set: t => {
        G0.t = t;
        g.position.set((x0 + x1) / 2, lo + t * (h - 0.15), (z0 + z1) / 2);
        this.rect(x0, z0, x1, z1, k => {
          this.flow.obst[k] = t > 0.5 ? lo - 0.01 : top;
        });
        if (this.done) this.flow.touch(a(x0) - 2, a(z0) - 2, a(x1) + 2, a(z1) + 2);
      },
      move: v => {
        G0.v = v;
      },
    };
    G0.set(open ? 1 : 0);
    this.gates.push(G0);
    return G0;
  }
  // road or pavement that goes on beyond the edge of the map
  strip(x0, z0, x1, z1, y, mat) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const sc = [3.2, 2.6, 2.4, 1.6, 1.2, 1.6, 2.2, 1.5, 3][mat],
      m = new THREE.Mesh(
        g,
        wet(new THREE.MeshStandardMaterial({ roughness: 1 }), {
          key: 'st' + mat,
          uniforms: { aC: this.terrain.U.aC },
          nomap: true,
          pars: 'uniform highp sampler2DArray aC;',
          map: `diffuseColor.rgb*=texture(aC,vec3(vWP.xz/${sc.toFixed(1)},${mat}.)).rgb*.95;`,
        })
      );
    m.receiveShadow = true;
    this.g.add(m);
    return m;
  }
  // open sea around the map, same waves as the simulated water
  sea(y, R = 420, east = null) {
    const h = L / 2 - 0.05,
      S = new THREE.ShaderMaterial({
        uniforms: { ...G },
        vertexShader: 'varying vec3 w; void main(){ w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
        fragmentShader:
          'uniform sampler2D tDet,tBig; uniform samplerCube tSky; uniform vec3 uAmb,uSunCol,uSunDir,uAbs,uScat; uniform float uWind; varying vec3 w; void main(){ vec3 V=cameraPosition-w; float D=length(V); V/=D; vec2 s=texture2D(tBig,w.xz/25.6).xy*1.0+texture2D(tDet,w.xz/6.4).xy*(.45+uWind)+texture2D(tDet,w.zx/2.6).xy*(.22+uWind*.35); s*=mix(1.,.10,smoothstep(12.,110.,D)); vec3 N=normalize(vec3(-s.x,1.,-s.y)); float c=max(dot(N,V),.02), F=.02+.98*pow(1.-c,5.); vec3 R=reflect(-V,N); R.y=abs(R.y)+.01; vec3 sky=textureCube(tSky,normalize(R),2.+3.*smoothstep(10.,150.,D)).rgb; vec3 A=uAbs+uScat; vec3 deep=uScat/A*(uSunCol*.22+uAmb*.95); vec3 H=normalize(V+uSunDir); vec3 col=mix(deep,sky,F)+uSunCol*pow(max(dot(N,H),0.),420.)*1.6; vec3 hz=textureCube(tSky,normalize(vec3(-V.x,.02,-V.z)),3.).rgb; gl_FragColor=vec4(mix(min(col,vec3(40.)),hz,smoothstep(120.,400.,D)),1.); }',
      });
    // with east given the sea lies only to the west of that line
    for (const [x0, z0, x1, z1] of [[-R, -R, east ?? R, -h], [-R, h, east ?? R, R], [-R, -h, -h, h], ...(east === null ? [[h, -h, R, h]] : [])]) {
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1);
      g.rotateX(-Math.PI / 2);
      g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
      const m = new THREE.Mesh(g, S);
      this.g.add(m);
      (this.seaM ||= []).push(m);
    }
  }
  // hidden money
  stash(x, y, z, n) {
    const K = new Kit(),
      g = new THREE.Group();
    K.box('metal', 0.34, 0.2, 0.24, 0, 0.1, 0, 0xd9a11c, 1, 0.02);
    K.box('metal', 0.35, 0.07, 0.25, 0, 0.22, 0, 0xb98412, 1, 0.02);
    K.box('metal', 0.06, 0.07, 0.02, 0, 0.15, 0.13, 0x333333);
    K.done(g);
    g.position.set(x, y, z);
    g.rotation.y = rnd() * 6;
    this.g.add(g);
    const it = {
      p: new THREE.Vector3(x, y + 0.15, z),
      r: 1.6,
      label: 'take the hidden money',
      hold: 0,
      gone: () => it.got,
      kind: 'stash',
      fn: () => {
        it.got = true;
        g.visible = false;
        this.found?.(n);
      },
    };
    this.items.push(it);
  }
  sign(t, x, y, z, ry, w, h, bg = '#b3161d', fg = '#fff') {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = Math.round((1024 * h) / w);
    const q = c.getContext('2d');
    q.fillStyle = bg;
    q.fillRect(0, 0, c.width, c.height);
    q.fillStyle = fg;
    q.textAlign = 'center';
    q.textBaseline = 'middle';
    let s = c.height * 0.66;
    q.font = `800 ${s}px Figtree,Arial`;
    const m = q.measureText(t).width;
    if (m > 930) {
      s *= 930 / m;
      q.font = `800 ${s}px Figtree,Arial`;
    }
    q.fillText(t, 512, c.height * 0.53);
    const T = new THREE.CanvasTexture(c);
    T.colorSpace = THREE.SRGBColorSpace;
    T.anisotropy = 8;
    const M = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: T, roughness: 0.5 }, { key: 'sg' }));
    M.position.set(x, y, z);
    M.rotation.y = ry;
    M.receiveShadow = true;
    this.g.add(M);
    return M;
  }
  bench(x, z, ry, y = this.y(x, z)) {
    const K = this.K;
    K.at(x, y, z, ry, () => {
      for (const a of [-0.16, 0, 0.16]) K.box('wood', 1.7, 0.04, 0.13, 0, 0.45, a, 0xc79257, 1, 0.01);
      for (const b of [0.62, 0.8]) K.box('wood', 1.7, 0.12, 0.035, 0, b, -0.25, 0xc79257, 1, 0.01);
      for (const s of [-0.7, 0.7]) {
        K.box('metal', 0.05, 0.45, 0.42, s, 0.22, 0, 0x33383b);
        K.box('metal', 0.05, 0.5, 0.05, s, 0.66, -0.22, 0x33383b);
      }
    });
  }
  bin(x, z, col = 0x2f6b45, y = this.y(x, z)) {
    const K = this.K;
    K.cyl('gloss', 0.23, 0.19, 0.75, x, y + 0.42, z, col, 24);
    K.cyl('metal', 0.245, 0.245, 0.04, x, y + 0.8, z, 0x30363a, 24);
    K.cyl('rubber', 0.19, 0.19, 0.02, x, y + 0.815, z, 0x050606, 24);
  }
  // railing with collision: posts and two rails
  rail(x0, z0, x1, z1, y, h = 1.05, col = 0xd4d9dc) {
    const K = this.K,
      l = Math.hypot(x1 - x0, z1 - z0),
      n = Math.max(1, Math.round(l / 1.2)),
      a = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i <= n; i++) K.cyl('metal', 0.025, 0.025, h, lerp(x0, x1, i / n), y + h / 2, lerp(z0, z1, i / n), col, 10);
    K.at((x0 + x1) / 2, y, (z0 + z1) / 2, a, () => {
      K.box('metal', l, 0.05, 0.05, 0, h, 0, col, 1, 0.02);
      K.box('metal', l, 0.03, 0.03, 0, h * 0.5, 0, col);
      K.solid(l, h, 0.06, 0, h / 2, 0);
    });
  }
  // distant hills in several layers, so the horizon is not an empty line
  hills(y = 0) {
    for (const [r, h, f, hz, s] of [
      [172, 25, 6, 0.72, 3],
      [150, 14, 11, 0.56, 11],
      [124, 7.5, 17, 0.4, 23],
      [102, 5.2, 37, 0.2, 29],
    ]) {
      const n = r < 130 ? 900 : 420,
        p = [],
        q = [],
        ix = [];
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * 6.28319,
          k = fb((i / n) * f, 0.5, f, s, 5);
        const top = h * (0.25 + k * 1.25) + (r < 130 ? fb((i / n) * 260, 0.5, 260, 7, 2) * (r < 110 ? 5 : 3) + (rnd() - 0.4) * 1.1 + 0 : 0);
        p.push(Math.cos(a) * r, y - 1, Math.sin(a) * r, Math.cos(a) * r, y + top, Math.sin(a) * r);
        q.push(0, 1);
        if (i < n) {
          const b = i * 2;
          ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('t', new THREE.Float32BufferAttribute(q, 1));
      g.setIndex(ix);
      const m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms: { ...G, uH: val(hz), uTr: val(r < 130 ? 1 : 0), r0: val(r) },
          vertexShader:
            'attribute float t; varying float v; varying vec3 w; void main(){ v=t; w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
          fragmentShader:
            'uniform samplerCube tSky; uniform vec3 uAmb,uSunCol,uSunDir; uniform float uH,uTr; varying float v; varying vec3 w; uniform float r0; float hh(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1.,0.)),f.x),mix(hh(i+vec2(0.,1.)),hh(i+1.),f.x),f.y); } void main(){ vec3 d=normalize(w-cameraPosition); vec3 sky=textureCube(tSky,normalize(vec3(d.x,.05,d.z)),4.).rgb;  float n=.5+.5*sin(w.x*.21+sin(w.z*.17)*2.)*sin(w.y*.55+w.z*.13+sin(w.x*.31)); vec2 nu=vec2(atan(w.z,w.x)*r0,w.y); float ht=(vn(nu*.55)-.5)*1.3+(vn(nu*1.7)-.5)*.9; vec3 c=mix(vec3(.085,.115,.065),vec3(.035,.070,.030)*(1.+.55*ht),uTr)*(.7+.5*n)*(.55+.45*smoothstep(0.,.7,v))*(uAmb*.95+uSunCol*.3183*(.25+.45*max(uSunDir.y,0.))); gl_FragColor=vec4(mix(c,sky*vec3(.60,.72,.86),uH*(1.-.12*v)),1.); }',
        })
      );
      m.frustumCulled = false;
      this.g.add(m);
    }
  }
  line(x0, z0, x1, z1, w = 0.11, col = 0xdedcd2) {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.5)),
      a = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n,
        x = lerp(x0, x1, t),
        z = lerp(z0, z1, t),
        l = Math.hypot(x1 - x0, z1 - z0) / n + 0.01,
        g = new THREE.PlaneGeometry(w, l);
      g.rotateX(-Math.PI / 2);
      const e = 0.25,
        sl = (this.y(x + Math.sin(a) * e, z + Math.cos(a) * e) - this.y(x - Math.sin(a) * e, z - Math.cos(a) * e)) / (2 * e);
      this.K.add('paint', g, col, x, this.y(x, z) + 0.012, z, 0, a, 0);
    }
  }
  plane(y, mat, R = 170, west = null) {
    // surroundings outside the map, joined to the edge of the ground without gaps
    this.each((x, z, k) => {
      const e = Math.max(Math.abs(x), Math.abs(z));
      if (e > 23.6 && this.terrain.mat[k] === MAT.grass && this.flow.obst[k] < -50)
        this.flow.ground[k] = lerp(this.flow.ground[k], y, smooth(23.6, 25.5, e));
    });
    {
      const p = [],
        ix = [],
        q = L / 2,
        f = (x, z) => {
          const a = this.y(clamp(x, -q + 0.06, q - 0.06), clamp(z, -q + 0.06, q - 0.06));
          p.push(x, Math.min(a, y) - 0.1, z, x, Math.max(a, y) + 0.004, z);
        };
      for (const [x0, z0, x1, z1] of [[west ?? -q, -q, q, -q], [q, -q, q, q], [q, q, west ?? -q, q], ...(west === null ? [[-q, q, -q, -q]] : [])])
        for (let i = 0; i <= 128; i++) {
          f(lerp(x0, x1, i / 128), lerp(z0, z1, i / 128));
          if (i < 128) {
            const b = p.length / 3 - 2;
            ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          }
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setIndex(ix);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, std({ color: 0x24330f, roughness: 1, side: THREE.DoubleSide }, { key: 'sk' }));
      this.g.add(m);
    }
    const h = L / 2,
      U = { aC: this.terrain.U.aC, aN: this.terrain.U.aN };
    for (const [x0, z0, x1, z1] of [[west ?? -R, -R, R, -h], [west ?? -R, h, R, R], ...(west === null ? [[-R, -h, -h, h]] : []), [h, -h, R, h]]) {
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1);
      g.rotateX(-Math.PI / 2);
      g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
      const sc = [3.2, 2.6, 2.4, 1.6, 1.2, 1.6, 2.2, 1.5, 3][mat];
      const m = new THREE.Mesh(
        g,
        wet(new THREE.MeshStandardMaterial({ roughness: 1 }), {
          key: 'pl' + mat,
          uniforms: U,
          nomap: true,
          pars: 'uniform highp sampler2DArray aC;',
          map: `{ vec2 u=vWP.xz/${sc.toFixed(1)}; vec3 a=texture(aC,vec3(u,${mat}.)).rgb,b=texture(aC,vec3(u.yx*.27+.37,${mat}.)).rgb; diffuseColor.rgb*=mix(a,b,.45)*.95; }`,
        })
      );
      m.receiveShadow = true;
      this.g.add(m);
    }
  }
  forest(n, r0, r1, y = 0, skip = () => false) {
    n = (n * 1.7) | 0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + rnd() * 0.1,
        r = r0 + rnd() * (r1 - r0),
        x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      if ((Math.abs(x) < 27 && Math.abs(z) < 27) || skip(x, z)) continue;
      tree(this.K, x, y, z, 7 + rnd() * 6, 0.34);
    }
  }
  finish() {
    this.done = true;
    this.meshes = this.K.done(this.g);
    this.flow.setTerrain();
    this.flow.fill(this.lv);
    const f = this.flow,
      P = f.PN;
    f.zm = new Uint8Array(P * P);
    for (let j = 0; j < P; j++)
      for (let i = 0; i < P; i++) {
        let c = 0;
        for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) c += f.md[((j * 4 + b) * N + i * 4 + a) * 4] ? 1 : 0;
        f.zm[j * P + i] = c > 7 ? 1 : 0;
      }
    f.tM.needsUpdate = true;
    this.v0 = Math.max(1, f.zone());
  }
  dispose() {
    this.scene.remove(this.g);
    this.g.traverse(m => {
      if (m.isMesh) m.geometry.dispose();
    });
  }
}
export const steps = (B, x0, x1, z0, z1, y0, n, rise, run, dir, mat = 'conc', col = 0xc9c4bb) => {
  // stairs along z (dir = ±1), every step is a solid block
  for (let i = 0; i < n; i++) {
    const h = rise * (i + 1),
      a = dir > 0 ? z0 + run * i : z1 - run * (i + 1);
    B.K.box(mat, x1 - x0, h + 0.3, run + 0.01, (x0 + x1) / 2, y0 + h / 2 - 0.15, a + run / 2, col, 1);
    B.obst(x0, a, x1, a + run, y0 + h);
  }
};
export const noise = (x, z, s = 8, k = 1) => fb((x + 60) / s, (z + 60) / s, 9973, k, 4) - 0.47;
export const CARS = [0x9c1016, 0x1b3f7a, 0xd9dcdf, 0x17191c, 0x2f5d3a, 0xc98a12, 0x6d7479, 0x7a1d4a];
