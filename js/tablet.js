// The tablet: a 3D model with a live screen and small 3D pictures of everything it can create.
import * as THREE from 'three';
import { clamp } from './core.js';
import { Kit, mats } from './props.js';
import { Build } from './build.js';
import { OBJ } from './objects.js';
import { VT, carBody_, MODEL_ } from './vehicles.js';
import { FM_ } from './things.js';
import { makeHuman } from './human.js';
import { tr } from './i18n.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// line icons, 24x24
export const ICONS = {
  Water: '<path d="M12 3c4 5 6.500 8 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 11 8 8 12 3zM9 15a3 3 0 0 0 3 3"/>',
  Vehicles: '<path d="M3 16v-4l2-5h11l4 5 1 1v3zM3 12h17M10 7v5"/><circle cx="7.500" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
  People: '<circle cx="12" cy="6.500" r="3.500"/><path d="M5 21c0-5 3-8 7-8s7 3 7 8"/>',
  Things: '<path d="m12 3 8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>',
  Buildings: '<path d="M4 21V10l8-6 8 6v11zM10 21v-6h4v6"/>',
  Nature: '<path d="M12 21v-7M12 3 6 11h3l-4 5h14l-4-5h3z"/>',
  Street: '<path d="M8 21V5a3 3 0 0 1 3-3h4M13 2h5v2.500h-5zM5 21h6"/>',
  Plumbing: '<path d="M3 9h7v6H3M10 10h4a4 4 0 0 1 4 4v7M14 21h8M7 9V5M4 5h6"/>',
  Ground: '<path d="m2 19 7-11 4 6 3-4 6 9z"/>',
  'Water level': '<path d="M3 8c3-3 6 3 9 0s6 3 9 0M3 14c3-3 6 3 9 0s6 3 9 0M3 20c3-3 6 3 9 0s6 3 9 0"/>',
  'w:pour': '<path d="M5 3h9a4 4 0 0 1 4 4v2M15 9h6M18 12v2M18 17v1M15.500 13v5M20.500 13v6"/>',
  'w:ball': '<circle cx="12" cy="12" r="7"/><path d="M8.500 12a3.500 3.500 0 0 1 3.500-3.500"/>',
  'w:big': '<circle cx="12" cy="12" r="10"/><path d="M6.500 12A5.500 5.500 0 0 1 12 6.500"/>',
  'w:wave': '<path d="M2 18c4 0 5-9 11-9 4 0 5 3 4 5-1-2-4-1-4 1 0 3 5 3 9 3"/>',
  'w:tsunami': '<path d="M2 20C6 20 6 4 14 4c6 0 8 5 6 8-1-3-6-3-6 1 0 5 5 7 8 7zM2 8l3 1M3 13l2 0"/>',
  'w:suck': '<circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500"/>',
  'w:whirl': '<path d="M12 12a2 2 0 0 1 2 2 4 4 0 0 1-7-2.500 6 6 0 0 1 10-3.500 8 8 0 0 1 1 10M4 6a10 10 0 0 1 12-3"/>',
  'w:rise': '<path d="M3 20c3-3 6 3 9 0s6 3 9 0M12 15V4M7.500 8.500 12 4l4.500 4.500"/>',
  'w:rain': '<path d="M7 14a4 4 0 1 1 1-7.900A5 5 0 0 1 17.500 8 3 3 0 0 1 17 14M8 17l-1 3M12.500 17l-1 3M17 17l-1 3"/>',
  'w:drainhere': '<circle cx="12" cy="12" r="9"/><path d="M8 5v14M12 3v18M16 5v14"/>',
  'w:dry': '<circle cx="12" cy="12" r="4.500"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  'b:raise': '<path d="M2 20c5 0 6-9 10-9s5 9 10 9M12 8V2M9.500 4.500 12 2l2.500 2.500"/>',
  'b:lower': '<path d="M2 9c5 0 6 9 10 9s5-9 10-9M12 3v9M9.500 9.500 12 12l2.500-2.500"/>',
  'b:smooth': '<path d="M2 15c4-5 7-5 10-2.500S18 15 22 12M2 20h20"/>',
  'b:flat': '<path d="M2 16h20M12 4v8M9 9l3 3 3-3M2 20h20"/>',
  'b:bumps': '<path d="M2 17c2-6 4-6 5 0 2-9 5-9 6 0 1-5 3-5 4 0 1-3 3-3 5 0"/>',
  'b:spawn': '<path d="M12 22s7-6.500 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12z"/><circle cx="12" cy="10" r="2.500"/>',
  'l:fill': '<path d="M3 8v9c0 2 1 3 3 3h12c2 0 3-1 3-3V8M3 13c3-3 6 3 9 0s6 3 9 0M12 2v5"/>',
  'l:level': '<path d="M3 13c3-3 6 3 9 0s6 3 9 0M12 3v5M8 21h8"/>',
  'l:none': '<path d="M12 3c4 5 6.500 8 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 11 8 8 12 3zM4 4l16 16"/>',
};
const LAYER = { grass: 1, dirt: 2, sand: 6, paver: 3, asphalt: 0, concrete: 8, tile: 4, pool: 7, wood: 5 };

// a builder that only collects meshes, so that any object can be photographed
function fake() {
  const n = () => {},
    b = Object.create(Build.prototype);
  return Object.assign(b, {
    K: new Kit(),
    g: new THREE.Group(),
    y: () => 0,
    rect: n,
    obst: n,
    obstR: n,
    mask: n,
    flow: {},
    terrain: {},
    items: [],
    drains: [],
    sewers: [],
    leaks: [],
    jets: [],
    springs: [],
  });
}
export function modelOf(key) {
  const T = OBJ[key],
    g = new THREE.Group();
  if (!T) return null;
  const id = key.slice(2);
  if (key.startsWith('v:')) {
    const K = new Kit();
    if (VT[id].kind === 'car') carBody_(K, id, VT[id].col);
    else MODEL_(K, id, VT[id].col);
    K.done(g);
    g.rotation.y = -0.75;
    return g;
  }
  if (key.startsWith('f:')) {
    const K = new Kit();
    FM_[id](K);
    K.done(g);
    g.rotation.y = 0.6;
    return g;
  }
  if (key.startsWith('p:')) {
    const h = makeHuman({ person: 1, kid: 4, stuck: 0 }[id], {
      skin: 0xcf9168,
      hair: 0x4a2f1b,
      top: { person: 0x3d6184, kid: 0xb8923f, stuck: 0x9c3a34 }[id],
      legs: 0x2c2f33,
      shoe: 0x1a1c20,
      iris: 0x4a2f1b,
    });
    if (id === 'stuck') for (const s of ['L', 'R']) h.b['arm' + s].rotation.x = -2.5;
    if (id === 'kid') h.b.head.scale.setScalar(1.28);
    h.m.updateMatrixWorld(true);
    g.add(h.m);
    g.rotation.y = 0.45;
    return g;
  }
  const B = fake();
  T.put(B, 0, 0, 0, { col: 0xc9d6cf, roof: 0xffffff, type: 'sedan', text: 'ABC', h: key === 'pine' ? 8 : 6, s: 0.6, q: 0.3 });
  B.K.done(B.g);
  g.add(B.g);
  if (key === 'parked') g.rotation.y = -0.75;
  else if (['cottage', 'house', 'block', 'brick', 'shed'].includes(key)) g.rotation.y = -0.65;
  else if (['valve', 'sign', 'fence', 'wall', 'bricks', 'barrier', 'bench', 'rail'].includes(key)) g.rotation.y = -0.45;
  return g;
}

export class Tablet {
  constructor(G) {
    this.G = G;
    this.pics = {};
    this.q = [];
    this.c = document.createElement('canvas');
    this.c.width = 560;
    this.c.height = 760;
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    this.scr = new THREE.MeshBasicMaterial({ map: this.tex });
  }
  // rugged tablet in a work glove
  model() {
    const K = new Kit(),
      g = new THREE.Group(),
      W = 0.222,
      H = 0.3;
    K.box('metal', W, H, 0.01, 0, 0, 0, 0x3a4348, 1, 0.0045);
    K.box('gloss', W - 0.008, H - 0.008, 0.0106, 0, 0, 0.0004, 0x07090a, 1, 0.004);
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        K.box('rubber', 0.046, 0.012, 0.0165, x * (W / 2 - 0.018), y * (H / 2 + 0.001), -0.001, 0xf08a00, 1, 0.0045);
        K.box('rubber', 0.012, 0.046, 0.0165, x * (W / 2 + 0.001), y * (H / 2 - 0.018), -0.001, 0xf08a00, 1, 0.0045);
      }
    for (const x of [-1, 1]) K.box('rubber', 0.007, H - 0.09, 0.0135, x * (W / 2 + 0.001), 0, -0.0008, 0x1a1f22, 1, 0.003);
    K.box('rubber', W - 0.09, 0.007, 0.0135, 0, H / 2 + 0.001, -0.0008, 0x1a1f22, 1, 0.003);
    K.box('rubber', W - 0.09, 0.007, 0.0135, 0, -H / 2 - 0.001, -0.0008, 0x1a1f22, 1, 0.003);
    K.box('metal', 0.003, 0.03, 0.005, W / 2 + 0.0055, 0.055, 0, 0xd8dde0, 1, 0.001);
    K.box('metal', 0.003, 0.014, 0.005, W / 2 + 0.0055, 0.022, 0, 0xe6352b, 1, 0.001);
    K.cyl('glass', 0.0026, 0.0026, 0.001, 0, H / 2 - 0.01, 0.006, 0x1f3a4a, 14, Math.PI / 2);
    K.cyl('metal', 0.0045, 0.0045, 0.15, -W / 2 - 0.0085, 0.01, -0.002, 0xe8ecee, 14);
    K.add('rubber', new THREE.ConeGeometry(0.0045, 0.012, 12), 0x15181a, -W / 2 - 0.0085, -0.071, -0.002, Math.PI);
    const gl = 0xd19a3a,
      cap = (r, l, x, y, z, a, b, c = gl) => K.add('cloth', new THREE.CapsuleGeometry(r, l, 6, 14), c, x, y, z, a, 0, b);
    cap(0.0135, 0.034, 0.098, -0.088, 0.0175, 0.25, 0.95);
    cap(0.015, 0.03, 0.126, -0.113, 0.006, 0.25, 0.75);
    cap(0.04, 0.05, 0.135, -0.135, -0.036, 0.5, 0.5);
    for (let i = 0; i < 4; i++) cap(0.0125, 0.05, 0.062 + i * 0.004, -0.05 - i * 0.026, -0.022, 0, 1.45 + i * 0.04);
    K.cyl('cloth', 0.04, 0.046, 0.07, 0.185, -0.2, -0.06, 0x24303a, 20, 0.5, 0.65);
    K.cyl('rubber', 0.0415, 0.0415, 0.014, 0.166, -0.176, -0.052, 0xf08a00, 20, 0.5, 0.65);
    K.done(g);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.196, 0.266), this.scr);
    s.position.z = 0.00625;
    g.add(s);
    this.paint();
    return g;
  }
  // keeps the screen equally bright by day and by night
  light(exposure) {
    this.scr.color.setScalar(clamp(1.35 / Math.max(exposure, 0.05), 0.3, 6));
  }
  paint(key, name, cat, info = '') {
    const c = this.c,
      g = c.getContext('2d'),
      W = c.width,
      H = c.height,
      F = 'Figtree,system-ui,"Segoe UI",sans-serif',
      rr = (x, y, w, h, r, f) => {
        g.fillStyle = f;
        g.beginPath();
        g.roundRect(x, y, w, h, r);
        g.fill();
      },
      fit = (t, s, w, max) => {
        do {
          g.font = `${w} ${s}px ${F}`;
          s -= 2;
        } while (g.measureText(t).width > max && s > 16);
      };
    g.fillStyle = '#0c1a1e';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#14272d';
    g.fillRect(0, 0, W, 64);
    g.fillStyle = '#f3f7f5';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = `800 28px ${F}`;
    g.fillText('Drain', 44, 36);
    const dw = g.measureText('Drain ').width;
    g.fillStyle = '#58c4e8';
    g.fillText('Sim', 44 + dw, 36);
    g.strokeStyle = '#a9bcb9';
    g.lineWidth = 2.5;
    g.strokeRect(W - 86, 26, 36, 19);
    g.fillStyle = '#9fd98b';
    g.fillRect(W - 82, 30, 24, 11);
    g.fillStyle = '#a9bcb9';
    g.fillRect(W - 49, 31, 4, 9);
    rr(24, 88, W - 48, 392, 26, '#1a3239');
    const p = key && this.picture(key, true);
    if (p) {
      const s = p.width > 200 ? 340 : 190;
      g.imageSmoothingQuality = 'high';
      g.drawImage(p, W / 2 - s / 2, 284 - s / 2, s, s);
    }
    g.fillStyle = '#a9bcb9';
    g.textAlign = 'left';
    g.font = `700 23px ${F}`;
    g.fillText(cat ? tr(cat) : '', 26, 516);
    g.fillStyle = '#f3f7f5';
    const t = name ? tr(name) : '';
    fit(t, 42, 800, W - 52);
    g.fillText(t, 26, 558);
    if (info) {
      g.fillStyle = '#ffb300';
      g.font = `700 25px ${F}`;
      g.fillText(info, 26, 602);
    }
    const keys = [
      ['Q', tr('list')],
      ['T', tr('turn')],
    ];
    let x = 26;
    g.font = `750 23px ${F}`;
    for (const [k, l] of keys) {
      rr(x, 648, 46, 46, 11, '#f3f7f5');
      g.fillStyle = '#17211f';
      g.textAlign = 'center';
      g.font = `800 25px ${F}`;
      g.fillText(k, x + 23, 673);
      g.textAlign = 'left';
      g.fillStyle = '#d3dedb';
      g.font = `650 23px ${F}`;
      g.fillText(l, x + 58, 673);
      x += 58 + g.measureText(l).width + 30;
    }
    this.tex.needsUpdate = true;
    this.now = [key, name, cat, info];
  }
  // picture of an object: drawn once, when it is first needed
  picture(key, now) {
    if (this.pics[key]) return this.pics[key];
    if (ICONS[key]) {
      const c = document.createElement('canvas');
      c.width = c.height = 192;
      const i = new Image();
      i.onload = () => {
        c.getContext('2d').drawImage(i, 0, 0, 192, 192);
        if (this.now?.[0] === key) this.paint(...this.now);
      };
      i.src =
        'data:image/svg+xml,' +
        encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 24 24" fill="none" stroke="#7fd6f2" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round">${ICONS[key]}</svg>`
        );
      return (this.pics[key] = c);
    }
    if (key.startsWith('m:')) {
      const l = LAYER[key.slice(2)],
        im = this.G.terrain.U.aC.value.image,
        c = document.createElement('canvas');
      c.width = c.height = 256;
      const g = c.getContext('2d'),
        d = g.createImageData(256, 256),
        o = 512 * 512 * 4 * l;
      for (let y = 0; y < 256; y++)
        for (let x = 0; x < 256; x++) {
          const a = o + (y * 2 * 512 + x * 2) * 4,
            b = (y * 256 + x) * 4,
            k = [0, 1, 2].map(q => (im.data[a + q] + im.data[a + 4 + q] + im.data[a + 2048 + q] + im.data[a + 2052 + q]) / 4);
          d.data[b] = k[0] * 1.25;
          d.data[b + 1] = k[1] * 1.25;
          d.data[b + 2] = k[2] * 1.25;
          d.data[b + 3] = 255;
        }
      g.putImageData(d, 0, 0);
      g.globalCompositeOperation = 'destination-in';
      g.beginPath();
      g.roundRect(18, 18, 220, 220, 40);
      g.fill();
      return (this.pics[key] = c);
    }
    if (!now) return null;
    const m = modelOf(key);
    if (!m) return null;
    const k = key === 'tree' || key === 'pine' || key === 'palm' || key === 'lamp' ? 1.0 : 1.06;
    return (this.pics[key] = this.G.snap(m, k));
  }
  // fills <canvas data-k> cards a few per frame
  fill(root) {
    const l = [...root.querySelectorAll('canvas[data-k]')],
      id = (this.job = {});
    const step = () => {
      if (this.job !== id || !root.isConnected) return;
      const t0 = performance.now();
      while (l.length && performance.now() - t0 < 14) {
        const c = l.shift(),
          p = this.picture(c.dataset.k, true);
        if (p) {
          const g = c.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.clearRect(0, 0, c.width, c.height);
          const draw = () => g.drawImage(p, 0, 0, c.width, c.height);
          draw();
          if (ICONS[c.dataset.k]) setTimeout(draw, 60);
        }
      }
      if (l.length) requestAnimationFrame(step);
    };
    step();
  }
}
