import * as THREE from 'three';
import { N, L, DX, clamp, lerp, smooth, val } from './core.js';
import { Flow } from './flow.js';
import { Sky, TIMES } from './sky.js';
import { G, wet, buildArrays, Terrain, Gfx, MAT } from './gfx.js';
import { Spray } from './spray.js';
import { Vehicles, VT, VCOL } from './vehicles.js';
import { People } from './people.js';
import {
  Ice,
  Sponges,
  blow,
  crack,
  shovelModel,
  bucketModel,
  blowerModel,
  freezerModel,
  hammerModel,
  spongeModel,
  SHOVELS,
  BUCKETS,
} from './gear.js';
import { tr, lang, useLang, allLanguages, importLang, template } from './i18n.js';
import { THUMBS } from './thumbs.js';
import { THING_EN } from './objects.js';
import { Spawner } from './spawner.js';
import { Editor, WATERS, blank, customList, importFile, removeCustom, toSpec, clean } from './editor.js';
import { Console, COMMANDS } from './console.js';
import { Tablet } from './tablet.js';
import { Kit, mats, pumpModel, squeegeeModel, vacModel, rakeModel, barrierGeo, tntModel, sandbag, grate, reseed } from './props.js';
import { Build } from './build.js';
import { LEVELS } from './levels.js';
import { Player, Floaters, Pumps, Bags, Bombs, Leaves, grassField } from './things.js';
import { Sound } from './audio.js';

const $ = i => document.getElementById(i),
  R = Math.random,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
TIMES.storm = { name: 'Storm', el: 40, az: 128, sunE: 15, cloud: 1, exposure: 1.2, block: 0.1 };
TIMES.day.exposure = 0.3;
TIMES.sunset.el = 12;
TIMES.sunset.exposure = 0.5;
// ---------- saved progress ----------
const KEY = location.search.includes('test') ? 'drainsim-test' : 'drainsim-v1',
  S = {
    fov: 80,
    gui: 1.15,
    sens: 1,
    bright: 1,
    vol: 0.7,
    marks: true,
    full: false,
    diff: 0,
    cash: 150,
    pumps: 1,
    power: 0,
    shovel: 0,
    carry: 0,
    bags: 0,
    boots: 0,
    vac: 0,
    sq: 0,
    pS: 1,
    pL: 0,
    fps: 0,
    bar2: 1,
    bar: 0,
    tnt: 0,
    inf: false,
    stop: false,
    done: {},
    bk: 0,
    blow: 0,
    ice: 0,
    hammer: 0,
    torch: 0,
    sp: 0,
    pd: 0,
    sy: 0,
    fins: 0,
    hl: 0,
    pay: 0,
    lang: 'auto',
    snd: true,
    q: 'auto',
  };
try {
  Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}'));
} catch {}
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch {}
};
// difficulty: reward multiplier, extra bursts at the start, seconds between new bursts, time until a drain clogs, time limit,
// hold = how long a drain resists, net = sewers: seconds to swallow the whole flood, size of the tank (share of the flood), seconds between eruptions
const DIF = [
    { n: 'Easy', s: 'No time limit and no floating leaves', m: 1, leak: 0, every: 0, clog: 0, lim: 0, q: 1, hold: 1, net: [120, 0.4, 0] },
    {
      n: 'Hard',
      s: 'Time limit, new bursts, leaves clog the drains, the sewers fill up fast. Reward ×2',
      m: 2,
      lf: 90,
      leak: 2,
      every: 45,
      clog: 110,
      lim: 1,
      q: 1.8,
      hold: 1.7,
      net: [230, 0.15, 9],
    },
    {
      n: 'Nightmare',
      s: '30% less time, pipes burst all the time, full sewers throw the water back. Reward ×4',
      m: 4,
      lf: 190,
      leak: 3,
      every: 26,
      clog: 60,
      lim: 0.7,
      q: 2.6,
      hold: 2.4,
      net: [330, 0.09, 4],
    },
  ],
  dif = () => (B?.spec.free ? DIF[0] : DIF[S.diff]);
const st = () => ({
  Q: 0.3 * Math.pow(1.45, S.power),
  dig: 0.085 * (1 + 0.6 * S.shovel),
  cap: 8 + 6 * S.carry,
  pumps: B?.spec.free || S.inf ? 12 : S.pumps,
  vac: 0.32 * Math.pow(1.4, S.vac),
  tank: 1.5 + 0.75 * S.vac,
  sq: 1 + 0.35 * S.sq,
  bk: 0.1 * Math.pow(2.1, S.bk),
  hose: 15 + 8 * S.hl,
});

let IGPU = false;
const canvas = $('c'),
  r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
r.autoClear = false;
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFSoftShadowMap;
r.shadowMap.autoUpdate = false;
r.toneMapping = THREE.NoToneMapping;
{
  const gl = r.getContext(),
    e = gl.getExtension('WEBGL_debug_renderer_info'),
    n = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '';
  IGPU = /Intel|UHD|Iris|SwiftShader|Basic Render|Radeon\(TM\) Graphics/i.test(n) && !/Arc/i.test(n);
  $('gpu').hidden = !IGPU;
  $('gpun').textContent = (n.match(/(Intel[^(]*\([^)]*\)[^(,]*|SwiftShader|AMD[^(,]*)/) || [n])[0].replace(/\(R\)|\(TM\)/g, '').trim();
}
const scene = new THREE.Scene(),
  cam = new THREE.PerspectiveCamera(72, 1, 0.05, 400),
  flow = new Flow(r),
  sky = new Sky(r, 768);
G.tSky.value = sky.cube.texture;
const gfx = new Gfx(r, flow, scene, cam),
  spray = new Spray(gfx, flow),
  audio = new Sound(),
  player = new Player(cam, flow, spray, audio),
  floats = new Floaters(scene, flow, spray, audio),
  pumps = new Pumps(scene, flow, spray),
  vehicles = new Vehicles({ scene, flow, spray, audio, player, say: t => toast(tr(t), 4) }),
  people = new People({ scene, flow, spray, audio, player, cars: () => vehicles.list }),
  sponges = new Sponges({ scene, flow });
vehicles.crowd = () => people.list;
people.onSave = q => {
  pay(75);
  toast(tr('Person rescued: +{n}', { n: money(75) }));
  audio.fan?.();
  tasks();
};
const money = n => Math.floor(n).toLocaleString() + ' $';
let ice;
audio.on = S.snd;
setTimeout(() => audio.prepare(), 50);
gfx.postFx = c => spray.render(c);
const sun = new THREE.DirectionalLight(0xffffff, 1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 90 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.045;
sun.shadow.radius = 1.6;
scene.add(sun, sun.target);
const skyM = new THREE.Mesh(
  new THREE.SphereGeometry(100, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { ...G, uDisc: val(1) },
    vertexShader: `varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `uniform samplerCube tSky; uniform vec3 uSunDir,uSunCol; uniform float uDisc; varying vec3 d; void main(){ vec3 n=normalize(d); vec3 c=textureCube(tSky,vec3(n.x,max(n.y,.004),n.z)).rgb; float a=dot(n,uSunDir); c+=uSunCol*uDisc*(smoothstep(.99994,.99998,a)*30.+pow(max(a,0.),1400.)*.6+pow(max(a,0.),90.)*.03); gl_FragColor=vec4(c,1.); }`,
  })
);
skyM.frustumCulled = false;
skyM.renderOrder = 10;
scene.add(skyM);
let terrain,
  bags,
  bars,
  bombs,
  leaves,
  pt = 'M',
  grass,
  B = null,
  orig,
  playing = false,
  expo = 0.3,
  vol = 0,
  time = 0,
  earned = 0,
  winT = 0,
  won = false,
  busy = true,
  shake = 0,
  wv = 0;

// ---------- tools ----------
const SV = {
  hand: '<path d="M8 13V5.500a1.500 1.500 0 0 1 3 0V12M11 11V4a1.500 1.500 0 0 1 3 0v7.500M14 11.500V5.500a1.500 1.500 0 0 1 3 0V14c0 4-2 7-5.500 7-3 0-4.200-1.400-5.700-4L4 13.700c-.8-1.500 1-2.600 2-1.400l2 2.200"/>',
  hose: '<path d="M12 3c3.500 4.500 6 7.500 6 11a6 6 0 0 1-12 0c0-3.500 2.500-6.500 6-11zM9.500 14.500a2.700 2.700 0 0 0 2.500 2.700"/>',
};
const TOOLS = [
  ['hand', 'Hand'],
  ['shovel', 'Shovel'],
  ['bucket', 'Water bucket'],
  ['squeegee', 'Squeegee'],
  ['vac', 'Water vacuum'],
  ['rake', 'Rake'],
  ['pump', 'Pump'],
  ['blow', 'x'],
  ['ice', 'x'],
  ['hammer', 'x'],
  ['sponge', 'x'],
  ['pdrain', 'x'],
  ['bag', 'Sandbags'],
  ['bar', 'Flood barrier'],
  ['tnt', 'Explosive charge'],
  ['hose', 'Water hose'],
  ['spawn', 'x'],
];
let cur = 1,
  dirt = 0,
  water = 0,
  thumbs = {},
  bagN = 0,
  barN = 0,
  tntN = 0,
  tank = 0;
const PN = { S: ['small', 'Small pump'], M: ['medium', 'Medium pump'], L: ['big', 'Big pump'], Y: ['siphon', 'Siphon'] },
  left = t => (inf() ? 12 : { S: S.pS, M: S.pumps, L: S.pL, Y: S.sy }[t]) - pumps.list.filter(p => p.ty === t).length;
const inf = () => B?.spec.free || S.inf;
let spN = 0,
  pdN = 0;
const has = k => {
  if (editor?.on) return k === 'spawn' || k === 'hand';
  switch (k) {
    case 'hose':
    case 'spawn':
      return inf();
    case 'blow':
    case 'ice':
    case 'hammer':
      return S[k] || inf();
    case 'sponge':
      return spN > 0 || S.sp > 0 || inf();
    case 'pdrain':
      return pdN > 0 || S.pd > 0 || inf();
    case 'bar':
      return barN > 0 || S.bar > 0 || inf();
    case 'tnt':
      return tntN > 0 || S.tnt > 0 || inf();
  }
  return true;
};
const tools = () => TOOLS.filter(t => has(t[0])),
  tool = () => tools()[cur]?.[0] || 'hand';
const held = new THREE.Group();
scene.add(held);
const HM = {};
let anim = 0,
  animK = '',
  ghost = null,
  hosing = null,
  LMB = false,
  RMB = false,
  l1 = true,
  r1 = true,
  cool = 0,
  look = {},
  holdT = 0,
  holdI = null,
  slosh = 0;
// after buying an upgrade the tool in hand changes its look
function reheld(k, m) {
  const v = HM[k]?.visible;
  if (HM[k]) held.remove(HM[k]);
  HM[k] = m;
  m.traverse(o => {
    if (o.isMesh) o.castShadow = false;
    o.layers.set(1);
  });
  m.visible = !!v;
  held.add(m);
}
function newBucket() {
  const b = bucketModel(S.bk),
    w = new THREE.Mesh(
      new THREE.CircleGeometry(0.122, 32),
      wet(new THREE.MeshStandardMaterial({ color: 0x5f7d7a, roughness: 0.06, metalness: 0.2 }), { key: 'bw' })
    );
  w.rotation.x = -Math.PI / 2;
  w.position.y = 0.2;
  b.add(w);
  b.userData.w = w;
  return b;
}
function buildHeld() {
  HM.shovel = shovelModel(S.shovel);
  HM.bucket = bucketModel(S.bk);
  HM.blow = blowerModel();
  HM.ice = freezerModel();
  HM.hammer = hammerModel();
  HM.sponge = spongeModel();
  HM.spawn = tablet.model();
  {
    const q = new THREE.Group(),
      z = grate(0.3);
    z.rotation.x = 1.1;
    q.add(z);
    HM.pdrain = q;
  }
  const w = new THREE.Mesh(
    new THREE.CircleGeometry(0.118, 32),
    wet(new THREE.MeshStandardMaterial({ color: 0x5f7d7a, roughness: 0.06, metalness: 0.2 }), { key: 'bw' })
  );
  w.rotation.x = -Math.PI / 2;
  w.position.y = 0.2;
  HM.bucket.add(w);
  HM.bucket.userData.w = w;
  HM.pump = pumpModel();
  HM.pump.scale.setScalar(0.34);
  const b = new THREE.Group(),
    m = new THREE.Mesh(bagGeo(), mats().bag);
  b.add(m);
  b.scale.setScalar(0.5);
  HM.bag = b;
  HM.squeegee = squeegeeModel();
  HM.rake = rakeModel();
  HM.vac = vacModel();
  HM.tnt = tntModel();
  {
    const q = new THREE.Group(),
      z = new THREE.Mesh(barrierGeo(), mats().gloss);
    z.scale.setScalar(0.34);
    q.add(z);
    HM.bar = q;
  }
  HM.hand = new THREE.Group();
  const K = new Kit(),
    g = new THREE.Group();
  K.cyl('metal', 0.022, 0.03, 0.26, 0, 0, 0, 0xc79a3c, 20, Math.PI / 2);
  K.tube(
    'paint',
    [
      [0, 0, 0.12],
      [0, -0.04, 0.25],
      [0.05, -0.2, 0.4],
      [0.15, -0.45, 0.6],
    ],
    0.02,
    0x1f7a3d,
    20,
    10
  );
  K.done(g);
  HM.hose = g;
  for (const k in HM) {
    HM[k].traverse(o => {
      if (o.isMesh) o.castShadow = false;
    });
    HM[k].visible = false;
    held.add(HM[k]);
  }
  held.traverse(o => o.layers.set(1));
  sun.layers.enable(1);
  gfx.held = held;
}
const bagGeo = () => {
  const g = sandbag(),
    n = g.attributes.position.count;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  return g;
};
function thumb(k) {
  if (SV[k]) {
    const d = document.createElement('div');
    d.innerHTML = `<svg viewBox="0 0 24 24">${SV[k]}</svg>`;
    return d.firstChild;
  }
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  if (thumbs[k]) c.getContext('2d').drawImage(thumbs[k], 0, 0);
  return c;
}
function bar() {
  $('bar').innerHTML = '';
  tools().forEach(([k], i) => {
    const d = document.createElement('div');
    d.className = 'slot' + (i === cur ? ' on' : '');
    const b = document.createElement('b');
    b.textContent = i + 1;
    d.append(b, thumb(k));
    const e = document.createElement('em');
    e.id = 'n-' + k;
    d.append(e);
    $('bar').append(d);
  });
  counts();
}
function counts() {
  const s = st(),
    t = {
      shovel: `${dirt}/${s.cap}`,
      bucket: Math.round(water * 100) + '%',
      pump: tr(PN[pt][0]) + ' ' + left(pt),
      bag: inf() ? '∞' : bagN,
      bar: inf() ? '∞' : barN,
      tnt: inf() ? '∞' : tntN,
      vac: Math.round((tank / s.tank) * 100) + '%',
      sponge: inf() ? '∞' : spN,
      pdrain: inf() ? '∞' : pdN,
    };
  for (const k in t) {
    const e = $('n-' + k);
    if (e) e.textContent = t[k];
  }
  $('cash').textContent = money(S.cash);
}
function showBar() {
  $('bar').classList.remove('off');
  clearTimeout(showBar.t);
  if (S.bar2) showBar.t = setTimeout(() => $('bar').classList.add('off'), 2600);
}
function select(i) {
  showBar();
  const n = tools().length;
  cur = (i + n) % n;
  hosing = null;
  bar();
  $('name').textContent = tr(
    {
      hand: 'Hand',
      shovel: 'Shovel and soil bucket',
      bucket: 'Water bucket',
      squeegee: 'Squeegee',
      rake: 'Leaf rake',
      vac: 'Water vacuum',
      bar: 'Flood barrier',
      tnt: 'Explosive charge',
      pump: tr(PN[pt][1]) + ' ' + tr('(right button changes it)'),
      bag: 'Sandbags',
      hose: 'Water hose',
      blow: tr('Leaf blower'),
      ice: tr('Freezer'),
      hammer: tr('Jackhammer'),
      sponge: tr('Giant sponge'),
      pdrain: tr('Portable drain'),
      spawn: tr('Tablet (Q opens the list)'),
    }[tool()]
  );
  clearTimeout(select.t);
  $('name').style.opacity = 1;
  select.t = setTimeout(() => ($('name').style.opacity = 0), 1500);
}
const toast = (t, s = 2.6) => {
  const e = $('toast');
  e.textContent = tr(t);
  e.style.opacity = 1;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (e.style.opacity = 0), s * 1000);
};

// ---------- aiming ----------
const ray = new THREE.Raycaster();
function hitGround(max = 4) {
  const o = cam.position,
    d = V(0, 0, -1).applyQuaternion(cam.quaternion);
  let pt = 0;
  for (let t = 0.25; t < max; t += 0.06) {
    const x = o.x + d.x * t,
      y = o.y + d.y * t,
      z = o.z + d.z * t;
    if (Math.abs(x) > L / 2 - 0.3 || Math.abs(z) > L / 2 - 0.3) return null;
    const sb = player.sol.hit(x, z, 0.01, y, y);
    if (sb && sb.y1 > flow.solidAt(x, z) + 0.12) return null;
    if (y < flow.solidAt(x, z)) {
      let a = pt,
        b = t;
      for (let i = 0; i < 6; i++) {
        const m = (a + b) / 2;
        if (o.y + d.y * m < flow.solidAt(o.x + d.x * m, o.z + d.z * m)) b = m;
        else a = m;
      }
      const p = V(o.x + d.x * b, 0, o.z + d.z * b),
        k = flow.idx(p.x, p.z);
      p.y = flow.solid[k];
      p.t = b;
      p.obst = flow.obst[k] > flow.ground[k] + 0.01;
      p.mat = terrain.mat[k];
      return p;
    }
    pt = t;
  }
  return null;
}
let vacOn = 0;
function hitWater(max = 3.2, hm = 0.02) {
  const o = cam.position,
    d = V(0, 0, -1).applyQuaternion(cam.quaternion),
    w = {};
  for (let t = 0.2; t < max; t += 0.08) {
    const x = o.x + d.x * t,
      y = o.y + d.y * t,
      z = o.z + d.z * t;
    flow.sample(x, z, w);
    if (w.y > -50 && y < w.y + (hm < 0.02 ? 0.05 : 0) && w.h > hm) return V(x, w.y, z);
  }
  return null;
}
const SOFT = m => m === MAT.grass || m === MAT.dirt || m === MAT.sand;
// explosion: crater, wave, spray and blast
function boom(p) {
  const w = flow.sample(p.x, p.z, {}),
    wet = w.h > 0.1;
  edit(p.x, p.z, -2.6, 1.75);
  flow.splat(p.x, p.z, 1.9, wet ? -Math.min(w.h * 0.4, 0.35) : 0);
  flow.ring(p.x, p.z, 2.6, 3.5, 0.8);
  for (let i = 0; i < (wet ? 900 : 120); i++) {
    const a = R() * 6.283,
      q = Math.pow(R(), 0.5),
      up = 5 + 9 * R();
    spray.add(
      0,
      p.x + Math.cos(a) * q,
      (wet ? w.y : p.y) + 0.1,
      p.z + Math.sin(a) * q,
      0.012 + R() * 0.035,
      Math.cos(a) * q * 4.5,
      up * (1.15 - q * 0.6),
      Math.sin(a) * q * 4.5
    );
  }
  for (let i = 0; i < 40; i++)
    spray.add(
      1,
      p.x + (R() - 0.5) * 1.6,
      p.y + 0.3 + R(),
      p.z + (R() - 0.5) * 1.6,
      0.5 + R() * 0.7,
      (R() - 0.5) * 3,
      2 + R() * 4,
      (R() - 0.5) * 3,
      2
    );
  if (SOFT(terrain.mat[flow.idx(p.x, p.z)]))
    for (let i = 0; i < 150; i++)
      spray.bit(
        p.x + (R() - 0.5),
        p.y + 0.2,
        p.z + (R() - 0.5),
        0.03 + R() * 0.09,
        (R() - 0.5) * 9,
        4 + R() * 8,
        (R() - 0.5) * 9,
        R() < 0.5 ? 0x4a3322 : 0x5f4630
      );
  audio.boom(1, true);
  shake = 1;
  for (const o of [...floats.list.map(f => [f.p, f.v, 11]), [player.p, player.v, 8]]) {
    const d = o[0].clone().sub(p);
    d.y += 0.5;
    const l = d.length();
    if (l < 6) o[1].addScaledVector(d.normalize(), o[2] * (1 - l / 6));
  }
}
// digging and filling: changes the ground, loose slopes slide to their natural angle
function edit(x, z, vol, rad = 0.52 + 0.07 * S.shovel) {
  const amp = Math.abs(vol) / ((Math.PI * rad * rad) / 3),
    a = v => clamp(Math.round((v / L + 0.5) * N), 1, N - 2),
    i0 = a(x - rad - 0.7),
    i1 = a(x + rad + 0.7),
    j0 = a(z - rad - 0.7),
    j1 = a(z + rad + 0.7),
    g = flow.ground;
  let sum = 0;
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const k = j * N + i,
        X = (i + 0.5) * DX - L / 2 - x,
        Z = (j + 0.5) * DX - L / 2 - z,
        q = 1 - (X * X + Z * Z) / (rad * rad);
      if (q <= 0 || flow.obst[k] > g[k] + 0.01) continue;
      if (vol < 0 && !SOFT(terrain.mat[k]) && S.shovel < 4) continue;
      const h = amp * q * q * (0.85 + 0.3 * R());
      if (vol < 0) {
        const m = Math.min(h, Math.max(0, g[k] - (orig[k] - 1.7)));
        g[k] -= m;
        sum += m;
      } else {
        g[k] += h;
        sum += h;
      }
      if (q > 0.12) terrain.mat[k] = MAT.dirt;
    }
  const T = 0.088;
  for (let it = 0; it < 7; it++)
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * N + i;
        if (terrain.mat[k] !== MAT.dirt) continue;
        for (const o of [1, -1, N, -N]) {
          const d = g[k] - g[k + o];
          if (d > T && flow.obst[k + o] < g[k]) {
            const m = (d - T) * 0.22;
            g[k] -= m;
            g[k + o] += m;
            if (g[k + o] > orig[k + o] + 0.012 || SOFT(terrain.mat[k + o])) terrain.mat[k + o] = MAT.dirt;
          }
        }
      }
  flow.touch(i0 - 1, j0 - 1, i1 + 1, j1 + 1);
  terrain.tM.needsUpdate = true;
  return sum * DX * DX;
}
function useTool(dt) {
  const k = tool(),
    s = st(),
    d = V(0, 0, -1).applyQuaternion(cam.quaternion),
    o = cam.position;
  cool -= dt;
  anim = Math.max(0, anim - dt * 2.7);
  if (ghost) ghost.visible = false;
  const lp = LMB && l1,
    rp = RMB && r1;
  l1 = !LMB;
  r1 = !RMB;
  if (people.held) {
    people.target = o
      .clone()
      .addScaledVector(d, 1.0)
      .add(V(0, -1.05, 0));
    people.target.y = Math.max(people.target.y, flow.solidAt(people.target.x, people.target.z) + 0.05);
    if (lp) people.put();
    return;
  }
  if (floats.held) {
    floats.target = o.clone().addScaledVector(d, 0.95 + floats.held.r);
    if (lp) {
      const f = floats.held;
      floats.held = null;
      f.v.copy(d).multiplyScalar(7).add(player.v);
      f.v.y += 1.2;
    }
    return;
  }
  if (k === 'shovel' && cool <= 0 && (LMB || RMB)) {
    const p = hitGround(3.7);
    if (p) {
      if (LMB) {
        if (dirt >= s.cap) {
          if (lp) toast('The soil bucket is full. Empty it with the right button.');
        } else if (p.obst || (!SOFT(p.mat) && S.shovel < 4)) {
          if (lp) {
            toast('The shovel does not go in here. Look for grass, sand or soil.');
            audio.knock?.('brick', 0.5, 0.2);
          }
          cool = 0.3;
        } else if (edit(p.x, p.z, -s.dig) > 0.004) {
          dirt++;
          anim = 1;
          animK = 'dig';
          cool = 0.36 / (1 + 0.16 * S.shovel);
          HM.shovel.userData.dirt.visible = true;
          for (let i = 0; i < 12; i++)
            spray.bit(
              p.x + (R() - 0.5) * 0.3,
              p.y + 0.1,
              p.z + (R() - 0.5) * 0.3,
              0.014 + R() * 0.03,
              (R() - 0.5) * 2 - d.x,
              1.4 + R() * 1.6,
              (R() - 0.5) * 2 - d.z,
              R() < 0.5 ? 0x4a3322 : 0x5f4630
            );
          audio.dig?.();
          counts();
        } else {
          cool = 0.3;
          if (lp) toast('You cannot dig deeper.');
        }
      } else if (dirt > 0) {
        if (p.obst && flow.obst[flow.idx(p.x, p.z)] > flow.ground[flow.idx(p.x, p.z)] + 0.4) {
          if (rp) toast('You cannot put soil here.');
          cool = 0.3;
        } else {
          edit(p.x, p.z, s.dig);
          dirt--;
          anim = 1;
          animK = 'put';
          cool = 0.27;
          const w = flow.sample(p.x, p.z, {});
          if (w.h > 0.05) {
            flow.ring(p.x, p.z, 0.7, 1.6, 0.3);
            audio.splash(0.3, p, 0.2);
          }
          for (let i = 0; i < 22; i++)
            spray.bit(
              p.x + (R() - 0.5) * 0.5,
              Math.max(p.y, w.y) + 0.35 + R() * 0.35,
              p.z + (R() - 0.5) * 0.5,
              0.016 + R() * 0.04,
              (R() - 0.5) * 0.8,
              -R(),
              (R() - 0.5) * 0.8,
              R() < 0.5 ? 0x4a3322 : 0x5f4630
            );
          audio.dig?.(1);
          counts();
        }
      } else if (rp) toast('You have no soil. Dig with the left button first.');
    }
  }
  if (k === 'bucket') {
    if (RMB && cool <= 0) {
      const p = hitWater();
      if (p && water < 1) {
        water = Math.min(1, water + 0.5);
        const h = flow.sample(p.x, p.z, {}).h,
          r2 = 0.45 + 0.14 * S.bk;
        flow.volume(p.x, p.z, r2, -Math.min(s.bk * 0.5, h * r2 * r2 * 0.8));
        flow.ring(p.x, p.z, 0.5, 1, 0.1);
        audio.splash(0.25, p, 0.2);
        cool = 0.28;
        anim = 1;
        animK = 'scoop';
        counts();
      }
    }
    if (LMB && water > 0) {
      const q = Math.min(water, dt * 1.7);
      water -= q;
      if (water < 0.01) water = 0;
      anim = Math.max(anim, 0.6);
      animK = 'pour';
      const nb = 9 + 7 * S.bk,
        pw = 4 + 1.2 * S.bk;
      for (let i = 0; i < nb; i++)
        spray.add(
          0,
          held.position.x + d.x * 0.3 + (R() - 0.5) * 0.14,
          held.position.y + 0.1,
          held.position.z + d.z * 0.3 + (R() - 0.5) * 0.14,
          0.012 + R() * (0.016 + 0.006 * S.bk),
          d.x * pw + (R() - 0.5) * 0.9,
          d.y * 3 + 1.4 + R() * 0.7,
          d.z * pw + (R() - 0.5) * 0.9,
          4,
          (q * s.bk) / nb
        );
      if (lp) audio.splash(0.3, o, 0.2);
      counts();
    }
  }
  if (k === 'squeegee' && (LMB || RMB)) {
    const p = hitGround(3.1);
    anim = 0.5;
    animK = LMB ? 'push' : 'pull';
    if (p) {
      const s0 = LMB ? 1 : -1,
        fx = -Math.sin(player.yaw) * s0,
        fz = -Math.cos(player.yaw) * s0,
        W = s.sq,
        n = Math.round(W / 0.16),
        w = {},
        k2 = Math.min(1.5, dt * 60),
        PW = 4.6 + 0.7 * S.sq;
      let got = 0;
      for (let i = 0; i <= n; i++) {
        const o2 = (i / n - 0.5) * 2 * W;
        for (const back of [0, 0.45]) {
          const x = p.x + fz * o2 * 0.95 - fx * back,
            z = p.z - fx * o2 * 0.95 - fz * back;
          flow.sample(x, z, w);
          if (w.h < 0.003) continue;
          if (!back) got++;
          const sp = w.u * fx + w.w * fz,
            tx = x + fx * 0.62,
            tz = z + fz * 0.62;
          if (flow.solidAt(tx, tz) > w.y + 0.3) continue;
          const a = Math.min(w.h * 0.42, 0.06 + 0.01 * S.sq) * k2,
            dv = Math.max(0, PW - sp) * 0.24 * k2;
          flow.splat(x, z, 0.3, -a, fx * dv, fz * dv, 0);
          flow.splat(tx, tz, 0.3, a, fx * dv, fz * dv, 0.01);
        }
      }
      if (got && R() < dt * 26) {
        spray.add(
          0,
          p.x + fx * 0.3 + fz * (R() - 0.5) * W * 2,
          p.y + 0.06,
          p.z + fz * 0.3 - fx * (R() - 0.5) * W * 2,
          0.006 + R() * 0.01,
          fx * 2.4 + (R() - 0.5),
          0.8 + R(),
          fz * 2.4 + (R() - 0.5)
        );
      }
      if (got && R() < dt * 5) audio.splash(0.12, null, 0.1);
    }
  }
  if (k === 'vac') {
    if (LMB && !RMB) {
      const p = hitWater(3.8, 0.006);
      if (tank >= s.tank) {
        if (lp) toast('The tank is full. Empty it into a drain or a sewer with the right button.');
      } else if (p) {
        const h = flow.sample(p.x, p.z, {}).h,
          q = Math.min(s.vac * dt, s.tank - tank, h * 0.12) * smooth(0.003, 0.08, h);
        tank += q;
        flow.volume(p.x, p.z, 0.55, -q);
        for (let i = 0; i < 6; i++) {
          const a = i * 1.047 + R(),
            e = 0.6;
          flow.splat(p.x + Math.cos(a) * e, p.z + Math.sin(a) * e, 0.3, 0, -Math.cos(a) * 0.9 * dt, -Math.sin(a) * 0.9 * dt);
        }
        vacOn = 0.15;
        const n = held.position.clone().addScaledVector(d, 0.42),
          t = n.sub(p),
          l = t.length() || 1;
        for (let i = 0; i < 4; i++) {
          const v = 7,
            a = R() * 6.283,
            e = R() * 0.22;
          spray.add(
            0,
            p.x + Math.cos(a) * e,
            p.y + 0.02,
            p.z + Math.sin(a) * e,
            0.006 + R() * 0.012,
            (t.x / l) * v - Math.cos(a) * e * 4,
            (t.y / l) * v + (l / v) * 4.9,
            (t.z / l) * v - Math.sin(a) * e * 4,
            (l / v) * 0.92
          );
        }
        counts();
      }
    }
    if (RMB && tank > 0) {
      const q = Math.min(tank, dt * 1.4),
        n = Math.max(1, Math.round(dt * 480));
      tank -= q;
      if (tank < 0.004) tank = 0;
      vacOn = 0.15;
      for (let i = 0; i < n; i++) {
        const f = R() * dt;
        spray.add(
          0,
          held.position.x + d.x * (0.4 + 8 * f),
          held.position.y + d.y * (0.4 + 8 * f),
          held.position.z + d.z * (0.4 + 8 * f),
          0.009 + R() * 0.012,
          d.x * 8 + (R() - 0.5) * 0.6,
          d.y * 8 + 0.8 + (R() - 0.5) * 0.6,
          d.z * 8 + (R() - 0.5) * 0.6,
          5,
          q / n
        );
      }
      counts();
    } else if (rp && tank <= 0) toast('The tank is empty');
  }
  if (k === 'rake' && (LMB || RMB)) {
    const p = hitGround(3.4) || hitWater(3.4, 0.006);
    anim = 0.5;
    if (p) {
      const n = leaves.rake(p, player.p, dt);
      if (n) {
        S.cash += n * 2;
        earned += n * 2;
        if (R() < 0.3) audio.dig?.(1);
        counts();
      }
      for (const q of B.drains)
        if (!q.open && Math.hypot(q.x - p.x, q.z - p.z) < 1.1) {
          q.rk = (q.rk || 0) + dt;
          if (R() < dt * 16)
            spray.bit(
              q.x + (R() - 0.5) * 0.8,
              q.y + 0.1,
              q.z + (R() - 0.5) * 0.8,
              0.05 + R() * 0.04,
              (R() - 0.5) * 1.4,
              1 + R(),
              (R() - 0.5) * 1.4,
              0x8a5a1c,
              1
            );
          if (q.rk > 0.7) {
            q.rk = 0;
            openDrain(q);
          }
        }
    }
  }
  if (k === 'tnt' && lp) {
    if (tntN > 0 || inf()) {
      if (!inf()) tntN--;
      bombs.throw(
        o.clone().addScaledVector(d, 0.5),
        d
          .clone()
          .multiplyScalar(6.5)
          .add(player.v)
          .add(V(0, 1.6, 0))
      );
      audio.knock?.('crate', 0.5, 0.1);
      toast('Watch out, 2.5 seconds!', 2);
      counts();
    } else toast('You have no charges. Buy them in the shop (Esc).');
  }
  if (k === 'blow' && LMB) {
    blow({ flow, cam, floats, leaves, spray, p: player.p, yaw: player.yaw }, dt);
    vacOn = 0.15;
    anim = 0.3;
  }
  if (k === 'ice' && LMB) {
    const p = hitWater(7, 0.05);
    vacOn = 0.1;
    if (R() < dt * 60)
      spray.add(
        1,
        held.position.x + d.x * 0.4,
        held.position.y + d.y * 0.4,
        held.position.z + d.z * 0.4,
        0.05 + R() * 0.05,
        d.x * 9,
        d.y * 9,
        d.z * 9,
        0.5
      );
    if (p && cool <= 0) {
      if (ice.freeze(p.x, p.z, flow.sample(p.x, p.z, {}))) {
        cool = 0.16;
        audio.knock?.('ice', 0.5, 0.2);
      }
    } else if (!p && lp) toast(tr('Aim at water to freeze it'));
  }
  if (k === 'hammer' && LMB) {
    const p = hitGround(3.2);
    anim = 0.5;
    animK = 'drill';
    if (p) {
      hamT += dt;
      if (R() < dt * 22) {
        audio.knock?.('steel', 0.35, 0.3);
        spray.bit(p.x, p.y + 0.05, p.z, 0.02 + R() * 0.03, (R() - 0.5) * 3, 1.5 + R(), (R() - 0.5) * 3, 0x8d8a84);
      }
      if (hamT > 0.55) {
        hamT = 0;
        if (!p.obst) {
          if (!crack({ flow, terrain, spray }, p) && lp) toast(tr('This ground is already soft, dig it with the shovel'));
        }
      }
    }
  } else hamT = 0;
  if (k === 'sponge' && lp) {
    const p = hitGround(4.5);
    if (p) {
      if (spN > 0 || inf()) {
        if (!inf()) spN--;
        sponges.put(p);
        audio.dig?.(1);
        counts();
      } else toast(tr('You have no more sponges. Buy them in the shop.'));
    }
  }
  if (k === 'pdrain') {
    const p = hitGround(4.5);
    if (p) {
      if (!ghost || ghost.k !== 'p') {
        if (ghost) scene.remove(ghost);
        ghost = mark('p');
      }
      ghost.position.copy(p);
      ghost.position.y += 0.03;
      ghost.visible = true;
      if (lp) putDrain(p);
    }
  }
  if (k === 'spawn') spawner?.tool({ lp, rp, LMB, RMB, dt, d, o });
  if (k === 'hose' && LMB) {
    const n = Math.max(1, Math.round(dt * 420));
    for (let i = 0; i < n; i++) {
      const f = R() * dt;
      spray.add(
        0,
        held.position.x + d.x * (0.2 + 11 * f),
        held.position.y + d.y * (0.2 + 11 * f),
        held.position.z + d.z * (0.2 + 11 * f),
        0.008 + R() * 0.009,
        d.x * 11 + (R() - 0.5) * 0.4,
        d.y * 11 + 1 + (R() - 0.5) * 0.4,
        d.z * 11 + (R() - 0.5) * 0.4,
        5,
        (0.55 * dt) / n
      );
    }
  }
  if (k === 'pump') {
    const p = hitGround(hosing ? s.hose : 4.2);
    if (hosing) {
      if (p) {
        const D = Math.hypot(p.x - hosing.p.x, p.z - hosing.p.z),
          ok = D < s.hose && D > 0.8;
        if (!ghost || ghost.k !== 'o') {
          if (ghost) scene.remove(ghost.g ?? ghost);
          ghost = mark('o');
        }
        ghost.position.copy(p);
        ghost.position.y += 0.03;
        ghost.visible = true;
        ghost.children[0].material.color.set(ok ? 0xffb300 : 0xd02010);
        if (lp) {
          if (ok) {
            pumps.outlet(hosing, p);
            hosing = null;
            audio.knock?.('barrel', 0.5, 0.2);
            toast(B.sewers.some(s => Math.hypot(s.x - p.x, s.z - p.z) < 2.6) ? 'It pumps straight into the sewer' : 'The pump is running');
          } else toast(tr('The hose is {n} m long', { n: s.hose }));
        }
      }
      if (rp) {
        pumps.remove(hosing);
        hosing = null;
        counts();
      }
    } else if (rp) {
      pt = { S: 'M', M: 'L', L: 'Y', Y: 'S' }[pt];
      const q = HM.pump.visible;
      held.remove(HM.pump);
      HM.pump = pumpModel(pt);
      HM.pump.traverse(o => o.isMesh && (o.castShadow = false));
      HM.pump.traverse(o => o.layers.set(1));
      held.add(HM.pump);
      toast(
        tr('{a}: {n} l/s, you have {m}', { a: tr(PN[pt][1]), n: Math.round(s.Q * { S: 0.5, M: 1, L: 3.2, Y: 1.4 }[pt] * 1000), m: left(pt) }),
        2.4
      );
      counts();
    } else if (p) {
      if (!ghost || ghost.k !== 'p') {
        if (ghost) scene.remove(ghost);
        ghost = mark('p');
      }
      ghost.position.copy(p);
      ghost.position.y += 0.03;
      ghost.visible = true;
      if (lp) {
        if (left(pt) <= 0) toast(tr('{a}: none left. The right button changes the kind, the shop (Esc) sells more.', { a: tr(PN[pt][1]) }), 3.5);
        else if (p.t < 4.2) {
          hosing = pumps.place(p, player.yaw + Math.PI / 2, pt);
          audio.knock?.('barrel', 0.8, 0.3);
          toast('Now point where the hose should pour', 4);
          counts();
        }
      }
    }
  }
  if (k === 'bag' || k === 'bar') {
    const p = hitGround(4),
      bk = k === 'bag',
      bs = bk ? bags : bars;
    if (p) {
      if (!ghost || ghost.k !== (bk ? 'b' : 'z')) {
        if (ghost) scene.remove(ghost);
        ghost = mark(bk ? 'b' : 'z');
      }
      const y = bs.heightAt(p.x, p.z, player.yaw);
      ghost.position.set(p.x, y + bs.o.off, p.z);
      ghost.rotation.y = player.yaw;
      ghost.visible = true;
      if (LMB && cool <= 0) {
        if ((bk ? bagN : barN) > 0 || inf()) {
          bs.put(p.x, p.z, player.yaw);
          if (!inf()) bk ? bagN-- : barN--;
          cool = 0.26;
          anim = 1;
          animK = 'put';
          audio.dig?.(1);
          const w = flow.sample(p.x, p.z, {});
          if (w.h > 0.04) flow.ring(p.x, p.z, 0.6, 1.3, 0.2);
          counts();
        } else if (lp) toast(bk ? 'No more sandbags. Buy some in the shop (Esc) or use soil.' : 'No more barriers. Buy them in the shop (Esc).');
      }
      if (RMB && cool <= 0) {
        const b = bs.near(p, bk ? 0.75 : 1);
        if (b) {
          bs.take(b);
          bk ? bagN++ : barN++;
          cool = 0.25;
          audio.dig?.(1);
          counts();
        }
      }
    }
  }
}
let hamT = 0,
  spawner = null,
  editor = null,
  tablet = null,
  con = null,
  G_ = null,
  tscale = 1;
function putDrain(p) {
  if (B.drains.length >= 12) return toast(tr('Too many drains here'));
  if (p.obst) return toast(tr('A drain needs open ground'));
  if (!(pdN > 0 || inf())) return toast(tr('You have no more portable drains'));
  if (!inf()) pdN--;
  const d = B.drain(p.x, p.z, 1.5, 0.36);
  d.open = true;
  d.t = 0;
  d.life = 1e9;
  d.free = true;
  d.pile.visible = false;
  audio.knock?.('steel', 0.7, 0.3);
  toast(tr('Drain placed'));
  counts();
  tasks();
}
function mark(k) {
  const g = new THREE.Group(),
    m = new THREE.MeshBasicMaterial({ color: 0xffb300, transparent: true, opacity: 0.55, depthWrite: false });
  const q = new THREE.Mesh(
    k === 'z' ? barrierGeo() : k === 'b' ? bagGeo() : new THREE.RingGeometry(k === 'p' ? 0.52 : 0.24, k === 'p' ? 0.6 : 0.32, 40),
    m
  );
  if (k !== 'b' && k !== 'z') q.rotation.x = -Math.PI / 2;
  g.add(q);
  g.k = k;
  scene.add(g);
  return g;
}
function interact(dt) {
  look = { it: null, f: null, pump: null };
  const o = cam.position,
    d = V(0, 0, -1).applyQuaternion(cam.quaternion);
  let best = 9;
  for (const it of B.items) {
    if (it.gone()) continue;
    const v = it.p.clone().sub(o),
      t = v.dot(d),
      l = v.length();
    if (l > it.r + 1.4 || t < 0) continue;
    const off = v.addScaledVector(d, -t).length();
    if (off < (it.kind === 'drain' || it.kind === 'ride' ? 0.9 : 0.7) && l < best) {
      best = l;
      look.it = it;
    }
  }
  if (!look.it) {
    for (const f of floats.list) {
      const v = f.p.clone().sub(o),
        t = v.dot(d);
      if (t > 0 && t < 2.7 && v.addScaledVector(d, -t).length() < f.r + 0.14 && t < best) {
        best = t;
        look.f = f;
      }
    }
    for (const p of pumps.list) {
      const v = p.p
          .clone()
          .add(V(0, 0.3, 0))
          .sub(o),
        t = v.dot(d);
      if (p !== hosing && t > 0 && t < 3 && v.addScaledVector(d, -t).length() < 0.5 && t < best) {
        best = t;
        look.pump = p;
        look.f = null;
      }
    }
  }
  if (!look.it) {
    const q = people.near(o, d),
      v = vehicles.near(o, d);
    if (q && (q.st === 'help' || q.st === 'stuck' || q.dep > 0.3)) {
      look.person = q;
      look.f = look.pump = null;
    } else if (v && !look.pump && !look.f) look.car = v;
  }
  let it = look.it;
  if (it?.need?.() && K.KeyE) {
    if (!(it.said > time)) toast(it.need(), 3);
    it.said = time + 3;
    it = null;
  }
  if (it && it.hold && K.KeyE) {
    if (holdI !== it) {
      holdI = it;
      holdT = 0;
    }
    holdT += dt;
    if (it.wheel) it.wheel.rotation.z -= dt * 5;
    if (it.kind === 'drain' && R() < dt * 20)
      spray.bit(
        it.p.x + (R() - 0.5) * 0.7,
        it.p.y + 0.1,
        it.p.z + (R() - 0.5) * 0.7,
        0.05 + R() * 0.04,
        (R() - 0.5) * 1.4,
        1 + R(),
        (R() - 0.5) * 1.4,
        [0x8a5a1c, 0x5c3412, 0x6f6a20][(R() * 3) | 0],
        1
      );
    if (holdT >= it.hold) {
      if (it.kind === 'drain') openDrain(it.d);
      else {
        it.fn();
        audio.step(true);
        audio.knock?.('barrel', 0.5, 0.2);
        toast(it.kind === 'leak' ? 'Pipe repaired' : it.msg || 'Closed');
        tasks();
        if (it.kind === 'leak') pay(30);
      }
      holdI = null;
      holdT = 0;
    }
  } else {
    holdI = null;
    holdT = 0;
  }
  $('ring').style.opacity = holdT > 0 ? 1 : 0;
  $('ring').style.setProperty('--p', (holdT / (it?.hold || 1)) * 100 + '%');
}
function openDrain(d) {
  d.open = true;
  d.t = 0;
  d.life = dif().clog * (0.75 + R() * 0.6);
  d.pile.visible = false;
  for (let i = 0; i < 46; i++)
    spray.bit(
      d.x + (R() - 0.5) * 0.9,
      d.y + 0.12,
      d.z + (R() - 0.5) * 0.9,
      0.05 + R() * 0.06,
      (R() - 0.5) * 2.6,
      0.8 + R() * 1.6,
      (R() - 0.5) * 2.6,
      [0x8a5a1c, 0x5c3412, 0x6f6a20, 0x9a4a12][(R() * 4) | 0],
      1
    );
  audio.splash(0.6, d, 0.3);
  audio.glug?.(1.4, d);
  flow.ring(d.x, d.z, 0.8, 2.4, 0.5);
  const l = B.drains.filter(q => !q.open).length;
  toast(l ? tr('Drain open, left: {n}', { n: l }) : 'All drains are open!');
  pay(25);
  tasks();
}
function useE() {
  if (vehicles.drive) {
    vehicles.leave();
    return;
  }
  if (people.held) {
    people.put();
    return;
  }
  if (look.person && !look.it) {
    people.take(look.person);
    toast(tr('Carry them to dry ground and put them down'), 3);
    return;
  }
  if (look.car && !look.it) {
    vehicles.enter(look.car);
    toast(
      tr(
        look.car.T.kind === 'car'
          ? 'W S A D drives, Space brakes, V changes the camera, E gets out'
          : 'W S A D steers the boat, V changes the camera, E gets out'
      ),
      5
    );
    return;
  }
  if (floats.held) {
    floats.held = null;
    return;
  }
  const it = look.it;
  if (it?.need?.()) return;
  if (it && !it.hold) {
    it.fn();
    audio.knock?.('crate', 0.7, 0.3);
    if (it.anim) doors.push({ it, t: 0 });
    return;
  }
  if (it) return;
  if (look.pump) {
    pumps.remove(look.pump);
    audio.knock?.('barrel', 0.5, 0.3);
    counts();
    toast('Pump taken back');
    return;
  }
  if (look.f) floats.held = look.f;
}
// after placing things: what the bags restore when picked up, and how deep one can dig
function bagsBase() {
  const c = new Uint8Array(N * N);
  for (const q of [bags, bars, ice])
    for (const b of q.list)
      q.cells(b, k => {
        c[k] = 1;
      });
  for (const q of [bags, bars, ice]) {
    q.base ||= new Float32Array(N * N);
    for (let k = 0; k < N * N; k++) if (!c[k]) q.base[k] = flow.obst[k];
  }
}
const doors = [],
  pay = n => {
    S.cash += n;
    earned += n;
    save();
    counts();
  };
function tip() {
  let h = [];
  const k = tool(),
    it = look.it;
  if (vehicles.drive) h = [];
  else if (people.held) h = [`<kbd>E</kbd>${tr('put down on dry ground')}`];
  else if (floats.held) h = [`<kbd>${tr('Left')}</kbd>${tr('throw')}`, `<kbd>E</kbd>${tr('put down')}`];
  else {
    if (it?.need?.()) h.push(tr(it.need()));
    else if (it) h.push(`<kbd>E</kbd>${tr(it.label)}${it.hold ? ' ' + tr('(hold)') : ''}`);
    else if (look.pump) h.push(`<kbd>E</kbd>${tr('take the pump')}${look.pump.out && look.pump.q < 0.01 ? ', ' + tr('it runs dry') : ''}`);
    else if (look.person) h.push(`<kbd>E</kbd>${tr('pick up and rescue')}`);
    else if (look.car) h.push(`<kbd>E</kbd>${tr(look.car.T.name)}: ${tr('get in')}`);
    else if (look.f) h.push(`<kbd>E</kbd>${tr('pick up')}: ${tr(THING_EN[look.f.k] || look.f.k)}`);
    if (hosing) h = [`<kbd>${tr('Left')}</kbd>${tr('the hose pours here')}`, `<kbd>${tr('Right')}</kbd>${tr('cancel')}`];
  }
  const t = h.map(x => `<span>${x}</span>`).join('');
  if (t !== tip.l) $('tip').innerHTML = tip.l = t;
}
function heldPose(dt) {
  const k = tool();
  held.visible = playing && !floats.held && !people.held && !vehicles.drive && !player.fly2;
  for (const q in HM) HM[q].visible = q === k;
  if (!held.visible) return;
  slosh += dt * Math.hypot(player.v.x, player.v.z) * 2.6;
  const a = Math.sin(Math.min(1, anim) * Math.PI),
    P = {
      shovel: V(0.27, -0.36, -0.6),
      bucket: V(0.32, -0.52, -0.66),
      pump: V(0.34, -0.38, -0.72),
      bag: V(0.32, -0.32, -0.62),
      hand: V(),
      hose: V(0.24, -0.2, -0.5),
      squeegee: V(0.24, -0.52, -0.95),
      rake: V(0.24, -0.52, -0.95),
      vac: V(0.24, -0.27, -0.52),
      bar: V(0.34, -0.42, -0.85),
      tnt: V(0.26, -0.26, -0.52),
      blow: V(0.24, -0.25, -0.42),
      ice: V(0.22, -0.23, -0.44),
      hammer: V(0.2, -0.62, -0.8),
      sponge: V(0.32, -0.34, -0.75),
      pdrain: V(0.34, -0.36, -0.85),
      spawn: V(0.155, -0.115, -0.37),
    }[k],
    E = new THREE.Euler(0, 0, 0);
  P.x += Math.sin(slosh) * 0.008;
  P.y += Math.abs(Math.cos(slosh)) * 0.009;
  if (k === 'shovel') {
    E.set(1.78, Math.PI + 0.12, 0.12);
    if (animK === 'dig') {
      E.x -= a * 0.95;
      P.z -= a * 0.22;
      P.y -= a * 0.06;
    } else {
      E.y += a * 1.9;
      P.z -= a * 0.26;
      P.y += a * 0.12;
    }
    HM.shovel.userData.dirt.visible = dirt > 0 && !(animK === 'dig' && anim > 0.55);
  }
  if (k === 'bucket') {
    E.set(0, 0.4, 0);
    if (animK === 'pour') {
      E.x = -a * 1.4;
      P.z -= a * 0.15;
      P.y += a * 0.2;
    } else if (animK === 'scoop') {
      E.x = -a * 0.9;
      P.z -= a * 0.3;
      P.y -= a * 0.16;
    }
    HM.bucket.userData.w.visible = water > 0.02;
    HM.bucket.userData.w.position.y = 0.03 + 0.2 * water;
    HM.bucket.userData.w.scale.setScalar(0.9 + 0.22 * water);
  }
  if (k === 'squeegee' || k === 'rake') {
    E.set(1.12, 0, 0.1);
    if (LMB || RMB) {
      P.z -= 0.1 + 0.12 * Math.sin(time * 9);
      P.y -= 0.1;
    }
  }
  if (k === 'vac') {
    E.set(-0.12, 0.1, 0);
    if (vacOn > 0) {
      P.x += (R() - 0.5) * 0.004;
      P.y += (R() - 0.5) * 0.004;
    }
  }
  if (k === 'blow') E.set(-0.05, 0.08, 0);
  if (k === 'ice') E.set(0, 0.1, 0);
  if (k === 'hammer') {
    E.set(0.1, 0.2, 0);
    if (LMB) P.y += Math.sin(time * 95) * 0.012;
  }
  if (k === 'spawn') {
    E.set(-0.1, -0.3, -0.05);
    tablet.light(gfx.exposure);
    tablet.now || spawner.show();
    HM.spawn.visible &&= !spawner.open;
  }
  if (k === 'sponge') E.set(0.3, 0.4, 0);
  if (k === 'bar') E.set(0.05, 0.5, 0);
  if (k === 'tnt') E.set(0.3, 0.4, 0.25);
  HM.bar.visible &&= barN > 0 || !!inf();
  HM.tnt.visible &&= tntN > 0 || !!inf();
  if (k === 'pump') E.set(0.15, 0.7, 0);
  if (k === 'bag') {
    E.set(0.1, 0.5, 0);
    P.y -= a * 0.1;
  }
  HM.pump.visible &&= left(pt) > 0;
  HM.pump.scale.setScalar(0.34 * { S: 0.8, M: 1, L: 1.35, Y: 1 }[pt]);
  HM.bag.visible &&= bagN > 0 || !!inf();
  held.position.copy(P.applyQuaternion(cam.quaternion).add(cam.position));
  held.quaternion.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromEuler(E));
  held.updateMatrixWorld(true);
}

// ---------- place ----------
let levId = LEVELS[0].id;
const specOf = async id => {
  const l = LEVELS.find(q => q.id === id);
  if (l) return l;
  const c = customList().find(q => q.id === id);
  return c ? toSpec(clean(c)) : LEVELS[0];
};
async function load(id) {
  if (editor?.on) editor.stop();
  return loadSpec(await specOf(id));
}
async function loadSpec(spec) {
  busy = true;
  $('go').disabled = true;
  $('go').textContent = tr('Loading…');
  await new Promise(q => setTimeout(q, 30));
  levId = spec.id;
  flow.frozen = false;
  player.fly = false;
  G_.testing = null;
  spawner.reset();
  tscale = 1;
  B?.dispose();
  pumps.clear();
  vehicles.clear();
  people.clear();
  sponges.clear();
  floats.clear();
  spray.n = 0;
  spray.bits = [];
  doors.length = 0;
  hosing = null;
  player.sol.set([]);
  G.uRoom.value.set(0, 0, 0, 0);
  G.uDark.value = 1;
  for (const l of G.uLamp.value) l.w = 0;
  reseed(LEVELS.indexOf(spec) * 971 + 7);
  B = new Build(scene, flow, terrain);
  B.spec = spec;
  B.sol = player.sol;
  B.spray = spray;
  B.bub = gfx.bub;
  B.ride = c => {
    player.slide(c, c.getLength());
    audio.splash(0.5, null, 0.3);
  };
  B.found = n => {
    S.cash += n;
    earned += n;
    save();
    counts();
    toast(tr('Hidden money: +{n}', { n: money(n) }));
  };
  B.leakFixed = () => tasks();
  B.taskDone = t => {
    const q = B.tasks.find(x => x.id === t);
    if (q && !q.ok) {
      q.ok = true;
      pay(60);
    }
    tasks();
  };
  B.hard = spec.free ? 0 : S.diff;
  B.say = t => {
    toast(t, 4);
    audio.siren?.(0.3);
    tasks();
  };
  spec.build(B);
  if (B.drains.length) B.tasks.push({ id: 'drains', t: 'Unclog the drains' });
  B.finish();
  orig = Float32Array.from(flow.ground);
  bags.reset();
  bars.reset();
  ice.reset();
  bombs.clear();
  leaves.clear();
  player.sol.set(B.K.col);
  flow.calm = !!spec.calm;
  const D = dif(),
    first = [...B.leaks].sort(() => R() - 0.5).slice(0, (spec.n0 || 0) + (B.leaks.length ? D.leak : 0));
  for (const j of B.jets) j.q *= D.q;
  for (const q of B.springs) q.q *= 1 + (D.q - 1) * 0.5;
  for (const it of B.items) if (it.kind === 'drain') it.hold *= D.hold;
  B.net =
    B.station && spec.net !== false && !spec.free
      ? { v: 0, cap: B.v0 * D.net[1], out: (spec.net || B.v0) / D.net[0], burp: D.net[2], t: 5, boost: 0, cool: 0, full: false }
      : null;
  $('net').hidden = !B.net;
  for (const l of first) l.on = true;
  nextLeak = D.every;
  limit = D.lim * (spec.limit || 0);
  player.spawn(...spec.spawn);
  for (const f of B.floaters) floats.add(...f);
  G.uAbs.value.set(...spec.abs);
  G.uScat.value.set(...spec.sc).multiplyScalar(0.62); // cleaner, darker water: less milk in it
  flow.wind = spec.time === 'storm' ? 0.85 : spec.calm ? 0.12 : 0.42;
  flow.rain = spec.time === 'storm' ? 0.00002 : 0;
  dirt = 0;
  water = 0;
  bagN = B.bags + S.bags;
  barN = (B.bars || 0) + S.bar;
  tntN = S.tnt;
  spN = S.sp + (B.sponges || 0);
  pdN = S.pd;
  for (const q of B.cars || []) vehicles.add(q[0], q[1], q[2], q[3] || 0, { col: VCOL[(R() * VCOL.length) | 0], ...q[4] });
  for (const q of B.people || []) people.add(q[0], q[1], q[2]);
  tank = 0;
  scatter(spec);
  for (let i = 0, n = 0; i < 9000 && n < (dif().lf || 0); i++) {
    const c = (R() * N * N) | 0;
    if (flow.md[c * 4] && B.lv[c] > flow.solid[c] + 0.05) {
      leaves.add(((c % N) + 0.5) * DX - L / 2, B.lv[c] + 0.02, (((c / N) | 0) + 0.5) * DX - L / 2);
      n++;
    }
  }
  vol = B.v0;
  time = 0;
  earned = 0;
  winT = 0;
  won = lost = seen = false;
  cur = 1;
  document.body.classList.remove('won');
  grass.visible = true;
  $('intro').textContent = tr(spec.intro);
  $('mg').style.left = (spec.goal || 0) * 100 + '%';
  $('meter').style.display = spec.free ? 'none' : '';
  $('tasks').style.display = spec.free ? 'none' : '';
  $('time').hidden = !limit;
  torchOn = !!spec.torch;
  vehicles.red = i => B.red?.[i];
  if (spec.fuse) B.fuse = spec.fuse * [1, 0.8, 0.62][S.diff];
  if (people.list.some(q => q.st === 'stuck')) B.tasks.push({ id: 'people', t: 'Carry the people to dry ground' });
  bagsBase();
  await setSky(spec.time);
  bar();
  tasks();
  menus();
  gfx.frame = 0;
  for (let i = 0; i < 3; i++) tick(1 / 60);
  busy = false;
  $('go').disabled = false;
  $('go').textContent = tr('Play: {n}', { n: tr(spec.name) });
}
// extra floating things scattered over the flooded place
const STUFF = {
  parking: ['cone', 'cone', 'basket', 'basket', 'melon', 'suitcase', 'canister', 'cooler', 'sign', 'pallet'],
  dom: ['bear', 'pillow', 'pillow', 'pot', 'tv', 'umbrella', 'basketball', 'suitcase'],
  aqua: ['cooler', 'umbrella', 'basketball', 'canoe', 'melon', 'bear', 'pillow', 'ring'],
  miasto: ['cone', 'pallet', 'plank', 'suitcase', 'umbrella', 'drum', 'toolbox', 'canister', 'pot', 'sign'],
  rzeka: ['canoe', 'cooler', 'plank', 'pallet', 'canister', 'pillow', 'toolbox'],
  metro: ['suitcase', 'umbrella', 'basketball', 'bear', 'cone', 'drum', 'pillow', 'basket', 'toolbox'],
  zapora: ['canoe', 'plank', 'plank', 'pallet', 'drum', 'pot', 'tv', 'canister', 'cooler', 'bear'],
  linia: ['suitcase', 'umbrella', 'basketball', 'bear', 'cone', 'drum', 'pillow', 'basket', 'toolbox', 'suitcase', 'bear', 'plank'],
  pole: ['canoe', 'plank', 'pallet', 'cone', 'melon', 'basketball', 'bear', 'cooler', 'tv', 'suitcase', 'drum', 'umbrella'],
};
function scatter(spec) {
  for (const k of STUFF[spec.id] || [])
    for (let t = 0; t < 60; t++) {
      const i = (R() * N * N) | 0,
        x = ((i % N) + 0.5) * DX - L / 2,
        z = (((i / N) | 0) + 0.5) * DX - L / 2,
        big = k === 'canoe' ? 1.5 : 0.6;
      if (Math.abs(x) > 22 || Math.abs(z) > 22 || (!flow.zm[(((z / L + 0.5) * flow.PN) << 0) | 0] && 0)) continue;
      if (B.lv[i] < flow.solid[i] + 0.12 && !(spec.free && Math.hypot(x, z) < 14)) continue;
      if (spec.id !== 'rzeka' && !spec.free && !flow.md[i * 4]) continue;
      if (
        player.sol.hit(x, z, big, flow.solid[i], B.lv[i] + 1) ||
        (flow.solidAt(x + big, z) > B.lv[i] && !spec.free) ||
        (flow.solidAt(x - big, z) > B.lv[i] && !spec.free) ||
        (flow.solidAt(x, z + big) > B.lv[i] && !spec.free)
      )
        continue;
      floats.add(k, x, z, Math.max(B.lv[i], flow.solid[i]) + 0.3);
      break;
    }
}
// falling water sprays, running water washes away fresh soil
let eroT = 0;
const _p = V();
function flowFx(dt) {
  const m = flow.map,
    P = flow.PN,
    C = L / P,
    cx = Math.floor((cam.position.x / L + 0.5) * P),
    cz = Math.floor((cam.position.z / L + 0.5) * P),
    n = flow.lite ? 70 : 220;
  let loud = 0;
  for (let t = 0; t < n; t++) {
    const i = cx + (((R() - 0.5) * 70) | 0),
      j = cz + (((R() - 0.5) * 70) | 0);
    if (i < 1 || j < 1 || i > P - 2 || j > P - 2) continue;
    const k = (j * P + i) * 4;
    if (m[k] < 0.012) continue;
    const u = m[k + 2],
      w = m[k + 3],
      s = Math.hypot(u, w);
    if (s < 0.5) continue;
    const a = Math.round(u / s),
      b = Math.round(w / s),
      q = ((j + b) * P + i + a) * 4;
    if (m[q + 1] < -50) continue;
    const drop = m[k + 1] - m[q + 1];
    if (drop < 0.22) continue;
    loud += (drop * 1.6) / (1 + ((i - cx) ** 2 + (j - cz) ** 2) * C * C * 0.03);
    const x = (i + 0.5 + a * 0.5 + (R() - 0.5)) * C - L / 2,
      z = (j + 0.5 + b * 0.5 + (R() - 0.5)) * C - L / 2;
    for (let c = 0; c < 3; c++)
      spray.add(
        0,
        x + (R() - 0.5) * 0.3,
        m[q + 1] + 0.05 + R() * drop * 0.5,
        z + (R() - 0.5) * 0.3,
        0.005 + R() * 0.014,
        u * 0.6 + (R() - 0.5) * 1.6,
        0.6 + R() * 1.8 * Math.min(1.5, drop),
        w * 0.6 + (R() - 0.5) * 1.6,
        1.6
      );
    if (R() < 0.1 * Math.min(1.5, drop)) spray.add(1, x, m[q + 1] + 0.15, z, 0.22 + R() * 0.3, u * 0.3, 0.4, w * 0.3, 1);
  }
  fall += (Math.min(1, loud * 0.25) - fall) * Math.min(1, dt * 4);
  if ((eroT += dt) > 0.16) {
    eroT = 0;
    let x0 = N,
      z0 = N,
      x1 = 0,
      z1 = 0;
    for (let t = 0; t < 260; t++) {
      const i = (R() * P) | 0,
        j = (R() * P) | 0,
        k = (j * P + i) * 4,
        s = Math.hypot(m[k + 2], m[k + 3]);
      if (m[k] < 0.03 || s < 1.15) continue;
      for (let b = 0; b < 4; b++)
        for (let a = 0; a < 4; a++) {
          const X = i * 4 + a,
            Z = j * 4 + b,
            c = Z * N + X;
          if (terrain.mat[c] !== MAT.dirt || flow.ground[c] < orig[c] + 0.04 || flow.obst[c] > flow.ground[c]) continue;
          flow.ground[c] -= Math.min(0.05, 0.018 * (s - 1.1));
          x0 = Math.min(x0, X);
          z0 = Math.min(z0, Z);
          x1 = Math.max(x1, X);
          z1 = Math.max(z1, Z);
        }
    }
    if (x1 >= x0) flow.touch(x0, z0, x1, z1);
  }
}
let fall = 0;
let skyK = '';
async function setSky(k) {
  const T = TIMES[k];
  if (skyK !== k) {
    await sky.set(k, p => {
      $('load').style.width = p < 1 ? p * 100 + '%' : 0;
    });
    skyK = k;
  }
  const c = sky.sunCol.clone().multiplyScalar(T.block ?? 1),
    s = sky.sun;
  G.uSunDir.value.copy(s);
  G.uSunCol.value.copy(c);
  G.uAmb.value.copy(sky.amb);
  const sn = Math.sqrt(1 - s.y * s.y) / 1.333,
    h = Math.hypot(s.x, s.z) || 1;
  G.uSunT.value.set((-s.x / h) * sn, -Math.sqrt(1 - sn * sn), (-s.z / h) * sn);
  scene.environment = sky.env.texture;
  const m = Math.max(c.x, c.y, c.z, 1e-4);
  sun.color.setRGB(c.x / m, c.y / m, c.z / m);
  sun.intensity = m;
  // under storm clouds the light comes from the whole sky: shadows stay faint
  sun.shadow.intensity = T.block ? 0.35 : 1;
  gfx.S.uSoft.value = T.block ? 0.8 : 0;
  expo = T.exposure;
  skyM.material.uniforms.uDisc.value = T.block ? 0 : 1;
}
function tasks() {
  const e = $('tasks');
  e.innerHTML = '';
  const lk = B.leaks.filter(l => l.was),
    on = lk.filter(l => l.on).length;
  let lq = null;
  if (lk.length) {
    lq = document.createElement('span');
    lq.textContent = on ? tr('Repair the burst pipes: {n}', { n: on }) : tr('Pipes repaired');
    lq.className = on ? '' : 'ok';
  }
  for (const t of B.tasks) {
    let ok = t.ok,
      s = tr(t.t);
    if (t.n) {
      const [a, b] = t.n();
      ok = a === b;
      s += ` ${a}/${b}`;
    }
    if (t.id === 'drains') {
      const n = B.drains.filter(d => d.open).length;
      ok = n === B.drains.length;
      s += ` ${n}/${B.drains.length}`;
    }
    if (t.id === 'people') {
      const a = people.list.filter(q => q.saved).length,
        b = a + people.list.filter(q => q.st === 'stuck' || (q.st === 'help' && !q.saved)).length;
      ok = a > 0 && a === b;
      s += ` ${a}/${b}`;
    }
    const q = document.createElement('span');
    q.textContent = s;
    q.className = ok ? 'ok' : '';
    e.append(q);
  }
  if (lq) e.append(lq);
  const q = document.createElement('span');
  q.textContent = tr('Get below {n}% of the water', { n: Math.round(B.spec.goal * 100) });
  q.className = won ? 'ok' : '';
  e.append(q);
}
// does the dam hold: flood fill over the lowest cells
function damCheck() {
  const D = B.dam;
  if (!D) return;
  const a = v => clamp(Math.round((v / L + 0.5) * N), 0, N - 1),
    x0 = a(Math.min(D.x0, D.from[0], D.to[0]) - 0.4),
    x1 = a(Math.max(D.x1, D.from[0], D.to[0]) + 0.4),
    z0 = a(Math.min(D.z0, D.from[1], D.to[1]) - 0.4),
    z1 = a(Math.max(D.z1, D.from[1], D.to[1]) + 0.4),
    W = x1 - x0 + 1,
    Hh = z1 - z0 + 1,
    seen = new Uint8Array(W * Hh),
    q = [(a(D.from[1]) - z0) * W + a(D.from[0]) - x0],
    end = (a(D.to[1]) - z0) * W + a(D.to[0]) - x0;
  seen[q[0]] = 1;
  let open = false;
  while (q.length) {
    const c = q.pop();
    if (c === end) {
      open = true;
      break;
    }
    const i = c % W,
      j = (c / W) | 0;
    for (const [p, o] of [
      [i + 1, j],
      [i - 1, j],
      [i, j + 1],
      [i, j - 1],
    ]) {
      if (p < 0 || o < 0 || p >= W || o >= Hh) continue;
      const k = o * W + p;
      if (seen[k] || flow.solid[(o + z0) * N + p + x0] >= D.y) continue;
      seen[k] = 1;
      q.push(k);
    }
  }
  const t = B.tasks.find(x => x.id === 'dam');
  if (!open && !t.ok) {
    t.ok = true;
    if (!t.paid) {
      t.paid = 1;
      pay(200);
    }
    toast(D.ok || 'The dam holds!', 3.5);
    audio.boom(0.12, false);
    tasks();
  } else if (open && t.ok) {
    t.ok = false;
    toast('The water found a way through!');
    tasks();
  }
}

// ---------- menu ----------
const UI = {
  bolt: '<path d="M13 2 4.500 13.500H11L9.500 22 19 9.500h-6.500z"/>',
  hose: '<path d="M4 7a5 5 0 1 1 5 5h6a5 5 0 1 1-5 5"/><path d="M3 5h3v4H3z"/>',
  boot: '<path d="M8 3h6v9l5 3.500V20H8zM8 16.500h11"/>',
  fin: '<path d="M9 3h5v7l5 9c-5 2.500-11 2.500-15 0l5-9zM11.500 11v8M8.500 13l-2 6M14.500 13l2 6"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M15 9.200c-.8-1-5.500-1.500-5.500 1s5.500 1.200 5.500 3.700-4.700 2-5.700.6"/>',
  torch: '<path d="M5 9.500 9.500 5l9.500 9.500-4.500 4.500zM8 12l4-4M3 7l2 2M7 3l2 2"/>',
  dirt: '<path d="M5 8h14l-2 12H7zM7 8c1-4 9-5 10 0"/>',
  cash: '<circle cx="12" cy="12" r="9"/><path d="M8.500 12h7M12 8.500v7"/>',
  pow: '<path d="M4 12h4l2-6 4 12 2-6h4"/>',
};
const nOf = (a, b, n) => a * Math.pow(b, n),
  have = k => tr('You have: {n}', { n: S[k] }),
  start_ = k => tr('At the start of every place: +{n}', { n: S[k] });
const SHOP = [
  // key, name, what it does, price, how many, step, icon, group
  ['pS', 'Small pump', () => have('pS'), () => 90 + 50 * S.pS, 6, 1, 'pumpS', 'Pumps'],
  ['pumps', 'Medium pump', () => have('pumps'), () => 220 * S.pumps, 6, 1, 'pump', 'Pumps'],
  ['pL', 'Big pump', () => tr('Three times faster than the medium one') + '. ' + have('pL'), () => 700 + 500 * S.pL, 4, 1, 'pumpL', 'Pumps'],
  ['sy', 'Siphon', () => tr('No engine, runs downhill by itself') + '. ' + have('sy'), () => 140 + 90 * S.sy, 4, 1, 'siphon', 'Pumps'],
  [
    'power',
    'Stronger engines',
    () => tr('Now {n} l/s', { n: Math.round(nOf(300, 1.45, S.power)) }),
    () => 260 + 240 * S.power,
    6,
    1,
    'bolt',
    'Pumps',
  ],
  ['hl', 'Longer hoses', () => tr('Now {n} m', { n: 15 + 8 * S.hl }), () => 120 + 120 * S.hl, 3, 1, 'hose', 'Pumps'],
  [
    'shovel',
    () => SHOVELS[Math.min(4, S.shovel + 1)][0],
    () =>
      S.shovel >= 4 ? tr('Digs even through asphalt') : tr('Digs faster and more') + (S.shovel === 3 ? '. ' + tr('Digs even through asphalt') : ''),
    () => nOf(160, 2, S.shovel),
    4,
    1,
    'shovel',
    'Tools',
  ],
  [
    'bk',
    () => BUCKETS[Math.min(3, S.bk + 1)][0],
    () => tr('Holds {n} litres', { n: Math.round(nOf(100, 2.1, S.bk)) }),
    () => nOf(180, 2.2, S.bk),
    3,
    1,
    'bucket',
    'Tools',
  ],
  ['carry', 'Bigger soil bucket', () => tr('Holds {n} shovels of soil', { n: 8 + 6 * S.carry }), () => 100 + 110 * S.carry, 5, 1, 'dirt', 'Tools'],
  [
    'sq',
    'Wider squeegee',
    () => tr('{n} cm wide, pushes harder', { n: Math.round((1 + 0.35 * S.sq) * 200) }),
    () => 90 + 110 * S.sq,
    5,
    1,
    'squeegee',
    'Tools',
  ],
  ['vac', 'Stronger water vacuum', () => tr('Now {n} l/s', { n: Math.round(nOf(320, 1.4, S.vac)) }), () => 180 + 190 * S.vac, 6, 1, 'vac', 'Tools'],
  ['blow', 'Leaf blower', () => tr('Blows away leaves, puddles and light things'), () => 350, 1, 1, 'blow', 'Tools'],
  ['hammer', 'Jackhammer', () => tr('Breaks asphalt and concrete so you can dig'), () => 600, 1, 1, 'hammer', 'Tools'],
  ['ice', 'Freezer', () => tr('Turns water into ice you can walk on'), () => 900, 1, 1, 'ice', 'Tools'],
  ['torch', 'Flashlight', () => tr('Key L turns it on'), () => 120, 1, 1, 'torch', 'Tools'],
  ['bags', '10 sandbags', () => start_('bags'), () => 90, 200, 10, 'bag', 'Supplies'],
  ['bar', '2 flood barriers', () => start_('bar'), () => 160, 24, 2, 'bar', 'Supplies'],
  ['sp', '2 giant sponges', () => tr('Each one drinks 6 m³ of water') + '. ' + start_('sp'), () => 220, 20, 2, 'sponge', 'Supplies'],
  ['pd', 'Portable drain', () => tr('Place it on any ground') + '. ' + start_('pd'), () => 650 + 250 * S.pd, 6, 1, 'pdrain', 'Supplies'],
  ['tnt', '2 explosive charges', () => tr('Make a crater and a big wave') + '. ' + start_('tnt'), () => 200, 20, 2, 'tnt', 'Supplies'],
  ['boots', 'Better boots', () => tr('Walking speed +{n}%', { n: S.boots * 15 }), () => 160 + 140 * S.boots, 4, 1, 'boot', 'You'],
  ['fins', 'Swimming fins', () => tr('Swimming speed +{n}%', { n: S.fins * 28 }), () => 140 + 140 * S.fins, 3, 1, 'fin', 'You'],
  ['pay', 'Better contract', () => tr('Earnings +{n}%', { n: S.pay * 10 }), () => 800 + 900 * S.pay, 5, 1, 'coin', 'You'],
];
const el = (t, c, x) => {
  const e = document.createElement(t);
  if (c) e.className = c;
  if (x !== undefined) e.textContent = x;
  return e;
};
const row = (p, t, s, e, f, on, dis) => {
  const b = el('button', on ? 'on' : ''),
    n = el('span', '', tr(t)),
    q = el('small', '', s ? tr(s) : ''),
    m = el('em', '', e === undefined ? '' : tr(String(e)));
  b.append(n, q, m);
  b.disabled = !!dis;
  b.onclick = () => {
    audio.start();
    f();
  };
  $(p).append(b);
  return b;
};
const slide = (t, k, a, b, s, f, fn) => {
  const l = el('label', 'sl'),
    e = el('em', '', f(S[k])),
    i = el('input');
  i.type = 'range';
  i.min = a;
  i.max = b;
  i.step = s;
  i.value = S[k];
  i.oninput = () => {
    S[k] = +i.value;
    e.textContent = f(S[k]);
    fn?.();
    save();
  };
  l.append(el('span', '', tr(t)), e, i);
  $('opt').append(l);
};
const head = (p, t) => $(p).append(el('h3', '', tr(t)));
const full = on => {
  try {
    if (on && !document.fullscreenElement)
      document.documentElement
        .requestFullscreen({ navigationUI: 'hide' })
        ?.then?.(() => navigator.keyboard?.lock?.(['Escape'])?.catch?.(() => {}))
        ?.catch?.(() => toast('The browser blocked full screen, use F11'));
    else if (!on && document.fullscreenElement) document.exitFullscreen();
  } catch {}
};
const view = () => {
  cam.fov = S.fov;
  document.documentElement.style.setProperty('--z', (S.gui * Math.max(1, innerHeight / 900)).toFixed(3));
  audio.vol = S.vol;
  audio.set(S.snd);
  $('fps').hidden = !S.showFps;
  size();
};
function difs() {
  const e = $('dif');
  e.textContent = '';
  DIF.forEach((d, i) => {
    const b = el('button', i === S.diff ? 'on' : '', tr(d.n));
    b.onclick = () => {
      if (busy || i === S.diff) return;
      S.diff = i;
      save();
      load(levId);
    };
    e.append(b);
  });
  $('difs').textContent = tr(DIF[S.diff].s);
}
const flag = v => (v ? 'on' : 'off');
function maxAll() {
  for (const [k, , , , mx] of SHOP) S[k] = Math.max(S[k], { bags: 40, bar: 8, tnt: 6, sp: 6, pd: 2 }[k] ?? mx);
  player.boost = 1 + S.boots * 0.15;
  player.fins = S.fins;
  bagN += 40;
  barN += 8;
  tntN += 6;
  spN += 5;
  pdN += 2;
  upgraded();
  save();
  menus();
  bar();
  counts();
}
function fixAll() {
  for (const d of B.drains) if (!d.open) openDrain(d);
  for (const l of B.leaks) l.on = false;
  for (const q of B.items) if (q.kind === 'valve' && !q.done) q.fn();
  tasks();
}
function upgraded() {
  reheld('shovel', shovelModel(S.shovel));
  reheld('bucket', newBucket());
  icons();
  bar();
}
function admin() {
  const e = $('adm');
  e.textContent = '';
  const f = el('div'),
    i = el('input'),
    b = el('button', '', tr('Add money'));
  f.id = 'give';
  i.type = 'number';
  i.min = 1;
  i.value = 5000;
  i.setAttribute('aria-label', tr('How much money to add'));
  b.onclick = () => {
    S.cash = clamp(S.cash + Math.max(0, +i.value || 0), 0, 1e12);
    save();
    audio.knock?.('gold', 0.8, 0.1, null, true);
    menus();
    counts();
  };
  i.onkeydown = q => {
    q.stopPropagation();
    if (q.key === 'Enter') b.click();
  };
  f.append(i, b);
  e.append(f);
  row(
    'adm',
    'Fly mode',
    'Key G turns flying on and off, also through walls',
    flag(S.flyOn),
    () => {
      S.flyOn = !S.flyOn;
      if (!S.flyOn) player.fly = false;
      save();
      menus();
    },
    S.flyOn
  );
  row(
    'adm',
    'Endless items',
    'All tools, 12 pumps and the tablet that creates things (Q)',
    flag(S.inf),
    () => {
      S.inf = !S.inf;
      save();
      cur = Math.min(cur, tools().length - 1);
      bar();
      menus();
    },
    S.inf
  );
  row(
    'adm',
    'Stop the clock and failures',
    'No time limit, nothing new breaks',
    flag(S.stop),
    () => {
      S.stop = !S.stop;
      save();
      menus();
    },
    S.stop
  );
  row('adm', 'Buy every upgrade', 'Pumps, engines, tools and supplies', '', maxAll);
  row('adm', 'Reset money', '', money(0), () => {
    S.cash = 0;
    save();
    menus();
    counts();
  });
  head('adm', 'This place');
  row('adm', 'Repair everything', 'Drains, pipes and valves', '', fixAll);
  row('adm', 'Raise the water', 'By half a metre in 8 seconds', '', () => {
    flow.pour = 8;
    play(true);
  });
  row('adm', 'Dry this place', 'Removes all water', '', () => {
    flow.fill(new Float32Array(N * N).fill(-99));
    play(true);
  });
  row('adm', 'Tsunami', 'A wall of water from where you stand', '', () => {
    play(true);
    setTimeout(() => G_.water('tsunami'), 400);
  });
  head('adm', 'World');
  const w = el('div', 'seg');
  for (const [k, n] of [
    ['day', 'Day'],
    ['sunset', 'Sunset'],
    ['night', 'Night'],
    ['storm', 'Storm'],
  ]) {
    const q = el('button', skyK === k ? 'on' : '', tr(n));
    q.onclick = () => setSky(k).then(menus);
    w.append(q);
  }
  e.append(w);
  const t = el('div', 'seg');
  for (const v of [0.25, 0.5, 1, 2]) {
    const q = el('button', tscale === v ? 'on' : '', '×' + v);
    q.onclick = () => {
      tscale = v;
      menus();
    };
    t.append(q);
  }
  e.append(el('p', 'note', tr('Speed of the world')), t);
  head('adm', 'Console');
  e.append(el('p', 'note', tr('In the game press ` or / and type help. There are {n} commands.', { n: COMMANDS.length })));
}
function iconOf(k) {
  if (UI[k]) {
    const d = el('div');
    d.innerHTML = `<svg viewBox="0 0 24 24">${UI[k]}</svg>`;
    return d.firstChild;
  }
  return thumb(k);
}
function shop() {
  $('shop').textContent = '';
  let g = '';
  for (const [k, n, d, c, mx, step, ic, gr] of SHOP) {
    if (gr !== g) {
      head('shop', (g = gr));
    }
    const full = S[k] >= mx,
      pr = Math.round(c()),
      b = el('button', 'card' + (full ? ' full' : '')),
      i = el('i');
    i.append(iconOf(ic));
    b.append(
      i,
      el('span', '', tr(typeof n === 'function' ? n() : n)),
      el('small', '', d()),
      el('em', '', full ? tr(mx === 1 ? 'owned' : 'max') : money(pr))
    );
    b.disabled = full || S.cash < pr;
    b.onclick = () => {
      audio.start();
      S.cash -= pr;
      S[k] += step;
      if (k === 'bags') bagN += 10;
      if (k === 'bar') barN += 2;
      if (k === 'tnt') tntN += 2;
      if (k === 'sp') spN += 2;
      if (k === 'pd') pdN++;
      player.boost = 1 + S.boots * 0.15;
      player.fins = S.fins;
      save();
      audio.knock?.('gold', 0.8, 0.1, null, true);
      if (k === 'shovel' || k === 'bk') upgraded();
      bar();
      menus();
      counts();
    };
    $('shop').append(b);
  }
}
function places() {
  $('lev').textContent = '';
  for (const l of LEVELS) {
    const b = el('button', 'place' + (l.id === levId ? ' on' : '')),
      i = el('i');
    i.style.backgroundImage = THUMBS[l.id] ? `url(${THUMBS[l.id]})` : '';
    if (S.done[l.id + S.diff]) i.append(el('u', '', '✓ ' + mmss(S.done[l.id + S.diff])));
    b.append(i, el('span', '', tr(l.name)), el('small', '', tr(l.sub)), el('em', '', l.free ? '' : money(l.reward * DIF[S.diff].m)));
    b.onclick = () => {
      audio.start();
      if (!busy && l.id !== levId) load(l.id);
    };
    $('lev').append(b);
  }
}
function editTab() {
  $('edt').textContent = '';
  row('edt', 'New level', 'Shape the ground, pour water, place houses, cars and people', '', () => {
    if (!busy) editor.start(blank());
  });
  const inp = el('input');
  inp.type = 'file';
  inp.accept = '.json,application/json';
  inp.hidden = true;
  inp.onchange = async () => {
    try {
      const j = await importFile(inp.files[0]);
      toastMenu(tr('Level added: {n}', { n: j.name }));
    } catch (e) {
      toastMenu(
        tr(e.message === 'full' ? 'The browser has no room left for levels. Export this one to a file.' : 'This file is not a Drain Sim level')
      );
    }
    menus();
  };
  row('edt', 'Import a level from a file', 'Files ending with .drain.json', '', () => inp.click());
  $('edt').append(inp);
  const L_ = customList();
  if (L_.length) head('edt', 'Your levels');
  for (const j of L_) {
    const d = el('div', 'mine');
    d.append(el('b', '', j.name));
    for (const [t, f] of [
      ['Play', () => load(j.id).then(() => play(true))],
      ['Edit', () => editor.start(clean(j))],
      [
        'Delete',
        ev => {
          const q = ev.currentTarget;
          if (q.dataset.sure) {
            removeCustom(j.id);
            menus();
          } else {
            q.dataset.sure = 1;
            q.textContent = tr('Really delete?');
          }
        },
      ],
    ]) {
      const q = el('button', '', tr(t));
      q.onclick = ev => {
        if (!busy) f(ev);
      };
      d.append(q);
    }
    $('edt').append(d);
  }
}
const toastMenu = t => {
  $('msg').textContent = t;
  clearTimeout(toastMenu.t);
  toastMenu.t = setTimeout(() => ($('msg').textContent = ''), 6000);
};
function langs() {
  const e = $('lan');
  e.textContent = '';
  const q = el('input', 'find');
  q.type = 'search';
  q.placeholder = tr('Search for a language');
  q.value = langs.q || '';
  q.onkeydown = ev => ev.stopPropagation();
  const box = el('div', 'grid2');
  const draw = () => {
    box.textContent = '';
    const f = (langs.q || '').toLowerCase();
    for (const l of allLanguages()) {
      if (f && !(l.native + ' ' + l.english + ' ' + l.code).toLowerCase().includes(f)) continue;
      const b = el('button', lang.code === l.code ? 'on' : '');
      b.lang = l.code;
      b.append(el('span', '', l.native), el('small', '', l.ready ? l.english : `${l.english}, ${tr('automatic')}`));
      b.onclick = () => setLang(l.code, true);
      box.append(b);
    }
  };
  q.oninput = () => {
    langs.q = q.value;
    draw();
  };
  draw();
  const inp = el('input');
  inp.type = 'file';
  inp.accept = '.json,application/json';
  inp.hidden = true;
  inp.onchange = async () => {
    try {
      const n = importLang(JSON.parse(await inp.files[0].text()));
      setLang(n);
    } catch {
      toastMenu(tr('This file is not a translation'));
    }
  };
  const a = el('div', 'acts'),
    b1 = el('button', '', tr('Load a translation from a file')),
    b2 = el('button', '', tr('Save a template to translate'));
  b1.onclick = () => inp.click();
  b2.onclick = () => {
    const l = el('a');
    l.href = URL.createObjectURL(new Blob([JSON.stringify(template(lang.code), null, 1)], { type: 'application/json' }));
    l.download = lang.code + '.json';
    l.click();
  };
  a.append(b1, b2, inp);
  e.append(
    q,
    box,
    el('p', 'note', tr('Languages marked as automatic are translated on your computer by the browser (Chrome 138 or newer) and may have mistakes.')),
    a
  );
}
async function setLang(c, click = false) {
  S.lang = c;
  save();
  const ok = await useLang(c, t => toastMenu(t), click);
  if (!ok) toastMenu(tr('This browser cannot translate into that language yet. You can load a translation file below.'));
  document.documentElement.lang = lang.code;
  document.documentElement.dir = lang.rtl ? 'rtl' : 'ltr';
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = tr(e.dataset.t);
  if (B) {
    $('intro').textContent = tr(B.spec.intro);
    $('go').textContent = time > 0.5 ? tr('Continue') : tr('Play: {n}', { n: tr(B.spec.name) });
    tasks();
    bar();
  }
  menus();
}
function menus() {
  difs();
  places();
  shop();
  editTab();
  langs();
  admin();
  $('purse').textContent = money(S.cash);
  $('fs').textContent = tr(document.fullscreenElement ? 'Exit full screen' : 'Full screen');
  $('opt').textContent = '';
  const pc = v => Math.round(v * 100) + '%';
  head('opt', 'Picture');
  slide('Field of view', 'fov', 60, 115, 1, v => v + '°', view);
  slide('Size of text and icons', 'gui', 0.8, 2, 0.05, pc, view);
  slide('Brightness', 'bright', 0.6, 1.8, 0.05, pc);
  row('opt', 'Picture quality', 'Automatic keeps the game smooth', { auto: 'automatic', hi: 'highest', lo: 'low' }[S.q], () => {
    S.q = { auto: 'hi', hi: 'lo', lo: 'auto' }[S.q];
    setQ(S.q === 'lo' ? 5 : IGPU ? 4 : 0);
    save();
    menus();
  });
  row('opt', 'FPS limit', 'Without a limit the game runs as fast as the monitor', S.fps ? S.fps : 'no limit', () => {
    S.fps = { 0: 60, 60: 120, 120: 0 }[S.fps] ?? 0;
    save();
    menus();
  });
  row('opt', 'FPS counter', '', flag(S.showFps), () => {
    S.showFps = !S.showFps;
    save();
    view();
    menus();
  });
  row('opt', 'Full screen at start', 'Key F switches it during the game', flag(S.full), () => {
    S.full = !S.full;
    save();
    full(S.full);
    menus();
  });
  head('opt', 'Game');
  slide('Mouse sensitivity', 'sens', 0.3, 2.5, 0.05, pc);
  slide('Volume', 'vol', 0, 1, 0.05, pc, view);
  row('opt', 'Sound', '', flag(S.snd), () => {
    S.snd = !S.snd;
    audio.set(S.snd);
    save();
    menus();
  });
  row('opt', 'Tool bar', 'A hidden bar shows for a moment when you change the tool', S.bar2 ? 'hides itself' : 'always visible', () => {
    S.bar2 = S.bar2 ? 0 : 1;
    save();
    showBar();
    menus();
  });
  row('opt', 'Target markers', 'Show drains, valves and burst pipes from a distance', flag(S.marks), () => {
    S.marks = !S.marks;
    save();
    menus();
  });
  row('opt', 'Start this place again', 'Water and ground go back to the beginning', '', () => load(levId));
}
$('fs').onclick = () => {
  full(!document.fullscreenElement);
};
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) navigator.keyboard?.unlock?.();
  size();
  $('fs').textContent = tr(document.fullscreenElement ? 'Exit full screen' : 'Full screen');
});
for (const b of $('tabs').children)
  b.onclick = () => {
    $('body').scrollTop = 0;
    for (const q of $('tabs').children) q.classList.toggle('on', q === b);
    for (const k of ['lv', 'shop', 'edt', 'lan', 'keys', 'opt', 'adm']) $(k).hidden = k !== b.dataset.t2;
  };
const K = player.k,
  lock = () => {
    try {
      canvas.focus();
      canvas.requestPointerLock()?.catch?.(() => {});
    } catch {}
  },
  free = () => document.pointerLockElement !== canvas;
function play(on) {
  if (on && busy) return;
  playing = on;
  document.body.classList.toggle('menu', !on);
  LMB = RMB = false;
  for (const k in K) K[k] = 0;
  if (on) {
    audio.start();
    if (S.full) full(true);
    seen = true;
    lock();
    select(cur);
    if (time < 0.5)
      toast(B.spec.free && !editor.on ? 'Q opens the list of things to create. Play with the water!' : editor.on ? '' : B.tasks[0]?.t || '', 4);
    if (limit && time < 0.5) toast(tr('You have {t} to dry this place', { t: mmss(limit) }), 4);
    $('go').textContent = tr('Continue');
  } else {
    document.exitPointerLock?.();
    $('go').textContent = tr('Continue');
    menus();
  }
}
// what the tablet, the editor and the console may touch
G_ = {
  flow,
  player,
  vehicles,
  people,
  floats,
  spray,
  audio,
  cam,
  scene,
  S,
  get B() {
    return B;
  },
  get terrain() {
    return terrain;
  },
  toast,
  tasks: () => tasks(),
  putDrain,
  load,
  loadSpec,
  play,
  setSky,
  boom,
  rebase: () => {
    orig = Float32Array.from(flow.ground);
    bagsBase();
  },
  lock: () => {
    for (const k in K) K[k] = 0;
    LMB = RMB = false;
    if (playing) lock();
  },
  unlock: () => {
    for (const k in K) K[k] = 0;
    LMB = RMB = false;
    document.exitPointerLock?.();
  },
  tint: w => {
    G.uAbs.value.set(...w[1]);
    G.uScat.value.set(...w[2]);
  },
  useTablet: () => select(tools().findIndex(t => t[0] === 'spawn')),
  cash: n => {
    S.cash = clamp(S.cash + n, 0, 1e12);
    save();
    counts();
  },
  refresh: () => {
    save();
    bar();
    menus();
  },
  maxAll,
  fixAll,
  levels: () => [...LEVELS, ...customList()],
  restart: () => {
    load(levId).then(() => play(true));
  },
  win: () => {
    if (!B.spec.free) win();
  },
  setTime: v => {
    tscale = v;
  },
  addTime: v => {
    if (limit) limit += v;
  },
  front: d => {
    const f = V(0, 0, -1).applyQuaternion(cam.quaternion),
      x = clamp(cam.position.x + f.x * d, -24.5, 24.5),
      z = clamp(cam.position.z + f.z * d, -24.5, 24.5);
    return V(x, Math.max(flow.solidAt(x, z), flow.sample(x, z, {}).y), z);
  },
  water: k => spawner.water(k, player.p, V(0, 0, -1).applyQuaternion(cam.quaternion), 1 / 60, true),
  leaves: n => {
    for (let i = 0; i < n; i++) {
      const x = (R() - 0.5) * 46,
        z = (R() - 0.5) * 46;
      leaves.add(x, flow.solidAt(x, z) + 3 + R() * 2, z);
    }
  },
  view: () => {
    save();
    view();
  },
  setLang: c => setLang(c),
};
G_.snap = (m, k) => snap(m, [0, 0, 0], k, 256);
G_.tablet = tablet = new Tablet(G_);
spawner = new Spawner(G_);
editor = new Editor(G_);
G_.spawner = spawner;
G_.editor = editor;
con = new Console(G_);
$('go').onclick = () => play(true);
$('wn').onclick = async () => {
  document.body.classList.remove('won');
  if (lost) {
    await load(levId);
    play(true);
    return;
  }
  const i = LEVELS.findIndex(l => l.id === levId),
    n = LEVELS[(i + 1) % LEVELS.length];
  await load(n.id);
  play(true);
};
$('ws').onclick = () => {
  document.body.classList.remove('won');
  if (lost) {
    play(false);
    return;
  }
  lock();
};
let torchOn = false,
  wasLock = false;
document.addEventListener('pointerlockchange', () => {
  const l = !free();
  if (wasLock && !l && playing && !spawner.open && !con.open && !document.body.classList.contains('won')) play(false);
  wasLock = l;
});
canvas.addEventListener('pointerdown', e => {
  if (!playing) return;
  if (free() && e.pointerType === 'mouse') lock();
  if (e.button === 0) LMB = true;
  if (e.button === 2) RMB = true;
});
addEventListener('pointerup', e => {
  if (e.button === 0) LMB = false;
  if (e.button === 2) RMB = false;
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointermove', e => {
  if (!playing || (free() && !e.buttons) || Math.abs(e.movementX) > 180 || Math.abs(e.movementY) > 180) return;
  const s = 0.0021 * S.sens * Math.min(1, S.fov / 80);
  player.yaw -= e.movementX * s;
  player.pit = clamp(player.pit - e.movementY * s, -1.53, 1.53);
});
canvas.addEventListener(
  'wheel',
  e => {
    if (playing) {
      e.preventDefault();
      if (editor?.on) editor.wheel(Math.sign(e.deltaY));
      else select(cur + Math.sign(e.deltaY));
    }
  },
  { passive: false }
);
addEventListener('keydown', e => {
  if (con?.open || /INPUT|SELECT/.test(e.target?.tagName || '')) return;
  if (spawner?.open) {
    if (e.code === 'KeyQ' || e.code === 'Escape') {
      e.preventDefault();
      spawner.toggle(false);
    }
    return;
  }
  if ((e.code === 'Backquote' || e.code === 'Slash') && playing) {
    e.preventDefault();
    con.toggle(true);
    return;
  }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!playing) {
    if (e.code === 'Escape' && !busy) play(true);
    return;
  }
  K[e.code] = 1;
  if (e.repeat) return;
  if (e.code === 'Escape') {
    play(false);
    return;
  }
  if (e.code === 'KeyF') full(!document.fullscreenElement);
  if (e.code === 'KeyE') useE();
  if (e.code === 'KeyV' && vehicles.drive) vehicles.fp = !vehicles.fp;
  if (e.code === 'KeyL') {
    if (S.torch || inf() || B.spec.torch) {
      torchOn = !torchOn;
      audio.knock?.('steel', 0.15, 0.1);
    } else toast(tr('You can buy a flashlight in the shop'));
  }
  if (e.code === 'KeyR') {
    play(false);
    load(levId).then(() => play(true));
  }
  if (e.code === 'KeyQ' && tools().some(t => t[0] === 'spawn')) spawner.toggle(true);
  if (e.code === 'KeyT') {
    spawner.rot = (spawner.rot + Math.PI / 8) % 6.28319;
  }
  if (e.code === 'KeyG' && (S.flyOn || inf())) {
    player.fly = !player.fly;
    toast(tr(player.fly ? 'Flying: W S A D, Space up, C down, Shift faster' : 'Flying off'), 2.5);
  }
  if (e.code === 'KeyP' && G_.testing) {
    const j = G_.testing;
    editor.start(j);
    return;
  }
  if (e.code === 'KeyH') document.body.classList.toggle('clean');
  if (/^Digit[1-9]$/.test(e.code) && +e.code[5] <= tools().length) select(+e.code[5] - 1);
});
addEventListener('keyup', e => {
  K[e.code] = 0;
});
addEventListener('blur', () => {
  for (const k in K) K[k] = 0;
  LMB = RMB = false;
});

// takes a picture of a model on a transparent background
let SN = null;
function snap(m, e, k = 1.08, size = 128) {
  if (!SN) {
    const s = new THREE.Scene(),
      c = new THREE.PerspectiveCamera(28, 1, 0.1, 20),
      l = new THREE.DirectionalLight(0xffffff, 8);
    l.position.set(103, 54, 104);
    l.target.position.set(100, 50, 100);
    s.add(l, l.target);
    s.environmentIntensity = 1.5;
    c.position.set(100.9, 50.85, 101.75);
    c.lookAt(100, 50, 100);
    SN = { s, c, t: {} };
  }
  const { s, c } = SN,
    M = size * 2,
    t = (SN.t[M] ||= new THREE.WebGLRenderTarget(M, M, { type: THREE.FloatType, samples: 4 }));
  s.environment = sky.env.texture;
  const b = new Float32Array(M * M * 4);
  const g = new THREE.Group(),
    h = new THREE.Group();
  m.rotation.x += e[0];
  m.rotation.y += e[1];
  m.rotation.z += e[2];
  h.add(m);
  g.add(h);
  m.updateMatrixWorld(true);
  const x = new THREE.Box3().setFromObject(m, true),
    z = x.getSize(V()).length();
  h.position.copy(x.getCenter(V())).negate();
  g.scale.setScalar(k / z);
  g.position.set(100, 50, 100);
  s.add(g);
  const keep = G.uTorch.value.w;
  G.uTorch.value.w = 0;
  r.setRenderTarget(t);
  r.setClearColor(0, 0);
  r.clear();
  r.render(s, c);
  r.readRenderTargetPixels(t, 0, 0, M, M, b);
  r.setRenderTarget(null);
  G.uTorch.value.w = keep;
  s.remove(g);
  const q = document.createElement('canvas');
  q.width = q.height = size;
  const C = q.getContext('2d'),
    im = C.createImageData(size, size),
    f = v => {
      v *= 0.36;
      v = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14);
      return 255 * Math.pow(clamp(v, 0, 1), 1 / 2.2);
    };
  for (let y = 0; y < size; y++)
    for (let u = 0; u < size; u++) {
      let A = 0,
        Q = [0, 0, 0];
      for (const [dx, dy] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        const i = ((M - 1 - y * 2 - dy) * M + u * 2 + dx) * 4;
        for (let j = 0; j < 3; j++) Q[j] += b[i + j] / 4;
        A += Math.min(1, b[i + 3]) / 4;
      }
      const o = (y * size + u) * 4;
      for (let j = 0; j < 3; j++) im.data[o + j] = f(Q[j] / Math.max(A, 0.01));
      im.data[o + 3] = A * 255;
    }
  C.putImageData(im, 0, 0);
  if (size < 200) return q; // pictures on the tablet fill the whole card
  let x0 = size,
    y0 = size,
    x1 = 0,
    y1 = 0;
  for (let y = 0; y < size; y++)
    for (let u = 0; u < size; u++)
      if (im.data[(y * size + u) * 4 + 3] > 24) {
        x0 = Math.min(x0, u);
        x1 = Math.max(x1, u);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 <= x0) return q;
  const w = Math.max(x1 - x0, y1 - y0) + 1,
    p = document.createElement('canvas');
  p.width = p.height = size;
  const D = p.getContext('2d'),
    a = (size * 0.94) / w;
  D.imageSmoothingQuality = 'high';
  D.drawImage(
    q,
    x0,
    y0,
    x1 - x0 + 1,
    y1 - y0 + 1,
    (size - (x1 - x0 + 1) * a) / 2,
    (size - (y1 - y0 + 1) * a) / 2,
    (x1 - x0 + 1) * a,
    (y1 - y0 + 1) * a
  );
  return p;
}
function icons() {
  const bg = new THREE.Group();
  bg.add(new THREE.Mesh(bagGeo(), mats().bag));
  for (const [k, m, e] of [
    ['shovel', shovelModel(S.shovel), [0.25, 0.5, -0.75]],
    ['bucket', bucketModel(S.bk), [0, 0.4, 0]],
    ['pump', pumpModel(), [0, 0.55, 0]],
    ['bag', bg, [0, 0.5, 0]],
    ['squeegee', squeegeeModel(), [0.3, 0.5, -0.7]],
    ['vac', vacModel(), [0.5, 0.9, 0]],
    ['rake', rakeModel(), [0.3, 0.5, -0.7]],
    ['bar', new THREE.Group().add(new THREE.Mesh(barrierGeo(), mats().gloss)), [0.1, 0.5, 0]],
    ['tnt', tntModel(), [0.3, 0.4, 0.5]],
    ['blow', blowerModel(), [0.35, 0.9, 0]],
    ['ice', freezerModel(), [0.35, 0.9, 0]],
    ['hammer', hammerModel(), [0.2, 0.5, -0.5]],
    ['sponge', spongeModel(), [0.4, 0.5, 0]],
    ['pdrain', new THREE.Group().add(grate(0.3)), [0.8, 0.4, 0]],
    ['spawn', tablet.model(), [-0.1, 0.35, 0]],
    ['pumpS', pumpModel('S'), [0, 0.55, 0]],
    ['pumpL', pumpModel('L'), [0, 0.55, 0]],
    ['siphon', pumpModel('Y'), [0, 0.55, 0]],
  ])
    thumbs[k] = snap(m, e, k === 'shovel' ? 1.12 : 1.08);
}

// ---------- rain ----------
const rg = new THREE.InstancedBufferGeometry();
rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
rg.setAttribute('aR', new THREE.InstancedBufferAttribute(Float32Array.from({ length: 1800 * 4 }, R), 4));
rg.instanceCount = 1800;
const rainM = new THREE.Mesh(
  rg,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { ...G, uCam: gfx.S.uCam },
    vertexShader: `attribute vec4 aR; uniform vec3 uCam; uniform float uTime; varying vec2 q; varying float a; void main(){ vec3 b=vec3(15.,9.,15.); vec3 v=vec3(1.6,-8.5-aR.w*1.5,.8); vec3 p=mod(aR.xyz*b+v*uTime-uCam,b)-b*.5+uCam; vec3 d=normalize(v); vec3 s=normalize(cross(d,uCam-p)); float l=length(uCam-p); p+=d*(position.y-.5)*-.17+s*position.x*(.0011+l*.00035); q=position.xy; a=smoothstep(.4,1.5,l)*smoothstep(8.,4.5,l); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform vec3 uAmb; varying vec2 q; varying float a; void main(){ gl_FragColor=vec4(uAmb*1.6,a*.32*(1.-abs(q.x))*sin(q.y*3.1416)); }`,
  })
);
rainM.frustumCulled = false;
rainM.renderOrder = 3;
rainM.visible = false;
spray.over.add(rainM);

// ---------- loop ----------
let scale = 1,
  last = 0,
  orb = 0,
  chk = 0,
  hud = 0;
function size() {
  const pr = Math.min(devicePixelRatio || 1, 2) * scale,
    w = innerWidth,
    h = innerHeight;
  r.setSize(Math.round(w * pr), Math.round(h * pr), false);
  gfx.resize(w * pr, h * pr);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
}
addEventListener('resize', () => view());
const inRoom2 = (x, z) => {
    const q = G.uRoom.value;
    return q.z > q.x && x > q.x && x < q.z && z > q.y && z < q.w;
  },
  clogged = d => {
    d.open = false;
    d.pile.visible = true;
    toast('Leaves clogged a drain! Take the rake.', 3);
    tasks();
  };
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let nextLeak = 0,
  limit = 0,
  lost = false,
  seen = false,
  hurry = 0;
function hard(dt) {
  // events of the harder levels
  const D = dif();
  if (won || lost) return;
  if (B.fuse !== undefined && !B.blown) {
    if (!S.stop) B.fuse -= dt;
    const l = Math.max(0, B.fuse);
    $('time').hidden = false;
    $('time').textContent = mmss(l);
    $('time').className = l < 60 ? 'hot' : '';
    if ((B.sir = (B.sir || 0) - dt) < 0) {
      B.sir = l < 60 ? 3.2 : l < 180 ? 9 : 25;
      audio.siren?.(l < 60 ? 1 : 0.5);
    }
    if (l <= 0) {
      B.blown = true;
      $('time').hidden = true;
      B.burst();
      shake = 1.6;
      audio.boom(1, true);
      toast('The dam has burst! Save the people and drain everything.', 6);
    }
  }
  if (S.stop) {
    limit && (limit += dt);
    return;
  }
  if (D.every && (nextLeak -= dt) < 0) {
    nextLeak = D.every * (0.8 + R() * 0.5);
    const l = B.leaks.filter(q => !q.on && Math.hypot(q.x - player.p.x, q.z - player.p.z) > 2);
    if (l.length) {
      l[(R() * l.length) | 0].on = true;
      toast('Another pipe has burst!', 3.5);
      audio.splash(
        0.8,
        B.leaks.findLast(q => q.on),
        0.4
      );
      tasks();
    }
  }
  if (D.lf && leaves.list.length < D.lf * 1.2 && R() < dt * (S.diff > 1 ? 1.6 : 0.7)) {
    const x = (R() - 0.5) * 44,
      z = (R() - 0.5) * 44;
    if (!inRoom2(x, z)) leaves.add(x, flow.solidAt(x, z) + 3.5, z);
  }
  if (limit) {
    const l = Math.max(0, limit - time);
    $('time').textContent = mmss(l);
    $('time').className = l < 45 ? 'hot' : '';
    if (l <= 0) lose();
  }
}
function lose() {
  lost = true;
  $('wh').textContent = tr('Flooded!');
  $('wt').textContent = tr('Time is up, {n} m³ of water left', { n: Math.round(vol) });
  $('wm').textContent = '+' + money(earned);
  $('wn').textContent = tr('Try again');
  $('ws').textContent = tr('Menu and shop');
  document.body.classList.add('won');
  LMB = RMB = false;
  for (const k in K) K[k] = 0;
  document.exitPointerLock?.();
}
// target markers on the screen
const mk = [];
function marks() {
  const on = playing && S.marks && !document.body.classList.contains('won'),
    out = [];
  if (on) {
    const p = player.p,
      k = tool();
    for (const it of B.items) if (it.mark && !it.gone()) out.push([it.p.x, it.p.y + (it.kind === 'drain' ? 0.5 : 0.55), it.p.z, it.mark, it.kind]);
    const dt = B.tasks.find(t => t.id === 'dam');
    if (dt && !dt.ok && B.damMark) for (const m of B.damMark) out.push([...m, 'dam']);
    if (k === 'pump') for (const s of B.sewers) out.push([s.x, B.y(s.x, s.z) + 1.4, s.z, 'Sewer', 'sewer']);
    for (const q of people.help()) out.push([q.x, q.y + 2.1 * q.s, q.z, tr('Help!'), 'help']);
    for (const o of out) o.d = Math.hypot(o[0] - p.x, o[1] - p.y, o[2] - p.z);
    out.sort((a, b) => a.d - b.d);
    const seenId = {};
    for (let i = 0; i < out.length; i++) {
      const n = out[i][3];
      seenId[n] = (seenId[n] || 0) + 1;
      if (out[i].d < 2.3 || (out[i][4] === 'drain' && seenId[n] > 3) || i > 8) {
        out.splice(i--, 1);
        if (seenId[n] > 90) break;
      }
    }
  }
  while (mk.length < out.length) {
    const d = document.createElement('div');
    d.append(document.createElement('i'), document.createElement('b'), document.createElement('small'));
    $('marks').append(d);
    mk.push(d);
  }
  const W = innerWidth,
    Hh = innerHeight;
  mk.forEach((d, i) => {
    const o = out[i];
    if (!o) {
      d.style.display = 'none';
      return;
    }
    _v.set(o[0], o[1], o[2]).applyMatrix4(cam.matrixWorldInverse);
    const back = _v.z > -0.05;
    _v.applyMatrix4(cam.projectionMatrix);
    let x = _v.x,
      y = _v.y;
    if (back) {
      x = -x;
      y = -Math.abs(y) - 1;
      const m = Math.max(Math.abs(x), Math.abs(y), 0.01);
      x /= m;
      y /= m;
    }
    const edge = back || Math.abs(x) > 0.93 || Math.abs(y) > 0.8;
    x = clamp(x, -0.93, 0.93);
    y = clamp(y, -0.62, 0.8);
    d.style.display = '';
    d.style.transform = `translate(${((x * 0.5 + 0.5) * W).toFixed(1)}px,${((0.5 - y * 0.5) * Hh).toFixed(1)}px) scale(var(--z))`;
    d.className = o[4] + (edge ? ' edge' : '');
    if (d.t !== o[3]) {
      d.t = o[3];
      d.children[1].textContent = tr(o[3]);
    }
    const m = Math.round(o.d) + ' m';
    if (d.m !== m) {
      d.m = m;
      d.children[2].textContent = m;
    }
  });
}
const _v = V();
// the sewers take only so much: open drains fill them, and once they are full almost nothing goes down
// until they empty by themselves or somebody starts the pumps of the station next to a manhole
function sewers(dt) {
  const n = B.net,
    w = {};
  let q = 0;
  for (const d of B.drains) {
    d.k = d.pw ? d.pw() : 1;
    if (!n || !d.open) continue;
    if (n.full) d.k *= 0.1;
    if (flow.sample(d.x, d.z, w).h > 0.02) q += d.q * 2.3 * Math.sqrt(Math.min(w.h, 1.6) * 1.4 + 0.02) * d.k;
    if (d.burp > 0) {
      d.burp -= dt;
      d.k = 0;
      flow.volume(d.x, d.z, 0.6, 1.1 * dt, 0, 0, 0.1);
      for (let i = 0; i < 4; i++)
        spray.add(
          0,
          d.x + (R() - 0.5) * 0.4,
          Math.max(w.y, d.y) + 0.05,
          d.z + (R() - 0.5) * 0.4,
          0.014 + R() * 0.03,
          (R() - 0.5) * 1.6,
          2.5 + R() * 3.5,
          (R() - 0.5) * 1.6,
          3
        );
    }
  }
  if (!n) return;
  if (n.boost > 0 && (n.boost -= dt) <= 0) n.cool = 12;
  n.cool = Math.max(0, n.cool - dt);
  n.v = clamp(n.v + (q - n.out * (n.boost > 0 ? 3.5 : 1)) * dt, 0, n.cap);
  if (!n.full && n.v > n.cap * 0.995) {
    n.full = true;
    n.t = 3;
    toast('The sewers are full! Run to the station by the manhole and start its pumps.', 5);
    audio.siren?.(0.4);
  } else if (n.full && n.v < n.cap * 0.5) {
    n.full = false;
    toast('The drains swallow water again');
  }
  if (n.full && n.burp && (n.t -= dt) < 0) {
    n.t = n.burp * (0.7 + R() * 0.6);
    const l = B.drains.filter(d => d.open && !(d.burp > 0));
    if (l.length) {
      const d = l[(R() * l.length) | 0];
      d.burp = 1.5;
      flow.ring(d.x, d.z, 0.9, 3, 0.6);
      audio.splash(1, d, 0.5);
    }
  }
}
// on the harder levels being dry is not enough: the causes of the flood have to be fixed too
const undone = () => S.diff > 0 && (B.leaks.some(l => l.on) || B.tasks.some(t => !t.ok && !['drains', 'people', 'pumps'].includes(t.id)));
// a spring: water wells up from the ground, q m³/s; jet > 0 makes it a fountain
function spring(q, dt) {
  if (q.off) return;
  if (q.jet) {
    q.a = (q.a || 0) + dt * 220;
    const n = q.a | 0;
    q.a -= n;
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283,
        s = R() * 0.5;
      spray.add(
        0,
        q.x + (R() - 0.5) * 0.1,
        q.y + 0.1,
        q.z + (R() - 0.5) * 0.1,
        0.012 + R() * 0.018,
        Math.cos(a) * s,
        q.jet * (0.85 + R() * 0.3),
        Math.sin(a) * s,
        4,
        q.q / 220
      );
    }
  } else {
    flow.volume(q.x, q.z, 0.8, q.q * dt, 0, 0, 0.02);
    if (R() < dt * 14) flow.ring(q.x + (R() - 0.5) * 0.6, q.z + (R() - 0.5) * 0.6, 0.3, 0.5, 0.1);
  }
}
function tick(raw) {
  if (!playing && seen && time > 0) {
    still(raw);
    return;
  }
  const dt = Math.min(raw, 1 / 28) * tscale,
    w = {};
  flow.rain = B.storm ? 0.0018 : (B.spec.time === 'storm' && skyK === 'storm') || skyK === 'storm' ? 0.00002 : 0;
  if (playing) {
    time += dt;
    hard(dt);
    if (vehicles.drive) {
      look = {};
      if (ghost) ghost.visible = false;
    } else {
      interact(dt);
      useTool(dt);
      player.update(dt);
    }
    vehicles.update(dt, K, true);
    tip();
  } else vehicles.update(dt, K, false);
  people.update(dt);
  sponges.update(dt);
  ice.update(dt);
  for (const q of B.springs || []) spring(q, dt);
  heldPose(dt);
  floats.update(dt, player);
  B.ear = cam.position;
  B.drive(dt);
  sewers(dt);
  const on = pumps.update(dt, st().Q, B.sewers);
  let jet = 0;
  for (const j of B.jets)
    if (j.on) {
      jet = 1;
      j.a = (j.a || 0) + dt * 170;
      const n = j.a | 0;
      j.a -= n;
      for (let i = 0; i < n; i++) {
        const f = R() * dt,
          s = 0.35;
        spray.add(
          0,
          j.x + (R() - 0.5) * (j.w || 0.03) + j.vx * f,
          j.y + j.vy * f,
          j.z + j.vz * f,
          j.r * (0.6 + R() * 0.8),
          j.vx + (R() - 0.5) * s,
          j.vy + (R() - 0.5) * s,
          j.vz + (R() - 0.5) * s,
          3,
          j.q / 170
        );
      }
    }
  flow.drains.forEach((v, i) => {
    const d = B.drains[i];
    v.set(d?.x || 0, d?.z || 0, d ? Math.max(0.95, d.r * 2) : 0, d?.open ? d.q * 2.3 * (d.k ?? 1) : 0);
    if (d?.open && d.k !== 0 && R() < dt * 5) {
      flow.sample(d.x, d.z, w);
      if (w.h > 0.05) audio.glug?.(0.8, d);
    }
  });
  if (flow.rain && R() < dt * 40)
    for (let i = 0; i < 3; i++) flow.splat(player.p.x + (R() - 0.5) * 12, player.p.z + (R() - 0.5) * 12, 0.18, -0.006, 0, 0, 0);
  for (let i = doors.length - 1; i >= 0; i--) {
    const d = doors[i];
    d.t = Math.min(1, d.t + dt * 1.6);
    d.it.anim(d.t * d.t * (3 - 2 * d.t));
    if (d.t >= 1) doors.splice(i, 1);
  }
  for (const g of B.gates)
    if (g.v) {
      const t = clamp(g.t + g.v * dt, 0, 1);
      g.set(t);
      if (t === 0 || t === 1) {
        g.v = 0;
        audio.boom?.(0.2, false);
      }
    }
  B.live?.(dt);
  bombs.update(dt);
  leaves.update(dt, B.drains, clogged);
  flowFx(dt);
  vacOn = Math.max(0, vacOn - dt);
  flow.rc.set(cam.position.x, cam.position.z);
  if (flow.rain && flow.ripOn)
    for (let i = 0; i < 9; i++)
      if (R() < dt * 60) flow.drop(cam.position.x + (R() - 0.5) * 12, cam.position.z + (R() - 0.5) * 12, 0.05 + R() * 0.02, -0.006 - R() * 0.008);
  spray.update(dt);
  flow.step(dt);
  if (!playing) {
    orb += raw * 0.05;
    const [D, y, cx, cz] = B.spec.orb || [15, 5.2, 0, 0],
      a = B.spec.spawn[2] + 0.5 + Math.sin(orb) * 0.5;
    cam.position.set(cx + Math.sin(a) * D, y, cz + Math.cos(a) * D);
    cam.lookAt(cx - 2.5 * Math.cos(a), y * 0.5 - 3.2, cz + 2.5 * Math.sin(a));
    player.under = false;
  }
  audio.hush(0);
  draw(raw, on, jet);
}
// pause: the world stands still and the camera stays where you looked
function still(raw) {
  audio.hush(1);
  spray.extra = rainM.visible;
  gfx.render(player.under, sun);
  marks();
}
function draw(raw, on, jet) {
  const w = {};
  shake *= Math.exp(-raw * 4);
  gfx.lens = player.under ? 0 : Math.max(0, gfx.lens - raw * 0.4, flow.rain && playing ? 0.16 : 0);
  gfx.exposure = expo * (player.under ? 1.3 : 1) * (inRoom() ? 1.55 : 1);
  ex += (gfx.exposure - ex) * Math.min(1, raw * 3);
  gfx.exposure = ex * S.bright;
  rainM.visible = !!flow.rain && !player.under;
  spray.extra = rainM.visible;
  const tx = Math.round((cam.position.x * (playing ? 1 : 0)) / 1.5) * 1.5,
    tz = Math.round((cam.position.z * (playing ? 1 : 0)) / 1.5) * 1.5;
  sun.target.position.set(tx, 0, tz);
  sun.position.copy(sun.target.position).addScaledVector(sky.sun, 45);
  cam.updateMatrixWorld();
  {
    const f = V(0, 0, -1).applyQuaternion(cam.quaternion);
    G.uTorch.value.set(cam.position.x + f.z * -0.2, cam.position.y - 0.15, cam.position.z + f.x * 0.2, torchOn && playing ? 34 : 0);
    G.uTorchD.value.copy(f);
  }
  let ry = -99;
  {
    const e = cam.matrixWorld.elements,
      l = Math.hypot(e[8], e[10]) || 1;
    for (const d of [1, 3, 6, 10, 15, 21]) {
      const x = cam.position.x - (e[8] / l) * d,
        z = cam.position.z - (e[10] / l) * d;
      if (Math.abs(x) > 25 || Math.abs(z) > 25) break;
      flow.sample(x, z, w);
      if (w.h > 0.03) {
        ry = flow.level(x, z);
        break;
      }
    }
  }
  gfx.rfY = ry < -50 ? -99 : Math.abs(ry - gfx.rfY) > 0.3 ? ry : gfx.rfY + (ry - gfx.rfY) * 0.15;
  terrain.cull(cam, gfx);
  grass.userData.U.uC.value.copy(cam.position);
  gfx.render(player.under && playing, sun);
  marks();
  fpsN += (1 / Math.max(raw, 0.001) - fpsN) * 0.05;
  if ((chk += raw) > 0.2) {
    chk = 0;
    damCheck();
    const v = flow.zone();
    if (flow.fresh) {
      if (!B.spec.free && v < vol && playing) {
        const g = Math.min(vol - v, 30) * 1.5 * dif().m * (1 + 0.1 * S.pay);
        S.cash += g;
        earned += g;
      }
      vol = v;
    }
    const k = clamp(vol / B.v0, 0, 1.5);
    $('mv').textContent = tr('Water: {n} m³', { n: vol < 10 ? vol.toFixed(1) : Math.round(vol) });
    $('mt').textContent = Math.round(k * 100) + '%';
    if (S.showFps) $('fps').textContent = `${Math.round(fpsN)} FPS, GPU ${gpu.toFixed(1)} ms`;
    {
      const v = vehicles.drive,
        g = $('gauge');
      g.hidden = !v;
      if (v) {
        g.textContent = Math.round(Math.abs(v.vf || 0) * 3.6) + ' km/h';
        g.append(Object.assign(document.createElement('small'), { textContent: v.dead ? tr('engine flooded') : tr(v.T.name) }));
      }
    }
    $('mb').style.transform = `scaleX(${Math.min(1, k)})`;
    if (playing) counts();
    if (B.net) {
      const n = B.net;
      $('net').className = n.full ? 'hot' : n.boost > 0 ? 'go' : '';
      $('nt').textContent =
        tr(n.boost > 0 ? 'Sewer station is pumping' : n.full ? 'Sewers are full!' : 'Sewers') + ' ' + Math.round((n.v / n.cap) * 100) + '%';
      $('nb').style.transform = `scaleX(${n.v / n.cap})`;
    }
    if (playing && !won && !lost && !B.spec.free && time > 3 && k < B.spec.goal) {
      if (undone()) {
        if (winT >= 0) toast('Almost dry! Now finish the tasks from the list.', 4);
        winT = -40;
      } else if (winT < 0) winT = 0;
      else if (++winT > 6) win();
    } else winT = 0;
  }
  // what the water does within a few metres of the ears
  let e = 0,
    sh = 0;
  const cp = cam.position,
    far = (x, z, y = cp.y) => Math.hypot(x - cp.x, z - cp.z, (y - cp.y) * 1.5);
  for (let i = 0; i < 24; i++) {
    const a = R() * 6.283,
      d = 0.5 + R() ** 1.6 * 6.5,
      s = flow.sample(cp.x + Math.sin(a) * d, cp.z + Math.cos(a) * d, w);
    if (s.h < 0.02) continue;
    sh += 1 / 24;
    e += (Math.min(1, Math.max(0, Math.hypot(s.u, s.w) - 0.25) * 0.6) * Math.min(1, s.h * 4 + 0.3)) / (24 * (0.6 + d * 0.12));
  }
  wv += (Math.min(1, e * 2.6) - wv) * 0.08;
  shore += (sh - shore) * 0.05;
  let jt = vacOn > 0 || (LMB && tool() === 'hose' && playing) ? 0.75 : 0;
  for (const j of B.jets) if (j.on && (j.q || j.vis)) jt += (0.8 * Math.min(1.4, 0.5 + j.q * 3)) / (1 + far(j.x, j.z, j.y) ** 2 * 0.09);
  for (const q of B.springs || []) if (!q.off) jt += 0.9 / (1 + far(q.x, q.z, q.y) ** 2 * 0.06);
  for (const p of pumps.list) if (p.out && p.q > 0.01) jt += (0.35 * Math.min(1.5, p.q * 2)) / (1 + far(p.out.x, p.out.z, p.out.y) ** 2 * 0.12);
  let near = 0;
  for (const m of B.motors || []) if (m.flow > 0.05) near = Math.max(near, 1 / (1 + m.p.distanceTo(cam.position) * 0.2));
  for (const p of pumps.list) if (p.q > 0.01 && p.ty !== 'Y') near = Math.max(near, 1 / (1 + p.p.distanceTo(cam.position) * 0.28));
  audio.place(cp.x, cp.z, cam.rotation.order === 'YXZ' ? cam.rotation.y : Math.atan2(cam.matrixWorld.elements[8], cam.matrixWorld.elements[10]));
  audio.update({
    flow: wv,
    shore,
    fall,
    jet: jt,
    rain: flow.rain ? (B.storm ? 1 : 0.6) : 0,
    wind: flow.wind,
    room: inRoom(),
    under: player.under && playing,
    pump: playing ? near : near * 0.3,
    boat: vehicles.drive && !vehicles.drive.dead ? vehicles.rpm : null,
  });
}
let shore = 0,
  ex = 0.3,
  fpsN = 60;
const inRoom = () => {
  const q = G.uRoom.value,
    p = cam.position;
  return p.x > q.x && p.x < q.z && p.z > q.y && p.z < q.w && p.y < G.uRoomY.value;
};
function win() {
  won = true;
  const s = B.spec,
    bonus = Math.max(0, Math.round((420 - time) * 0.6)) + (B.fuse !== undefined && !B.blown ? s.reward : 0),
    m = Math.round((s.reward + bonus) * dif().m * (1 + 0.1 * S.pay));
  S.done[s.id + S.diff] = Math.min(S.done[s.id + S.diff] || 1e9, Math.round(time));
  $('wh').textContent = tr('All dry!');
  $('wn').textContent = tr('Next place');
  $('ws').textContent = tr('Stay here');
  S.cash += m;
  save();
  tasks();
  menus();
  audio.fan?.();
  $('wt').textContent = `${tr(s.name)}: ${mmss(time)}`;
  $('wm').textContent = '+' + money(m + earned);
  document.body.classList.add('won');
  LMB = RMB = false;
  for (const k in K) K[k] = 0;
  document.exitPointerLock?.();
}
// quality follows the real time of the GPU
const Q = [
    [1, 4, 14, 2, 1],
    [1, 2, 12, 3, 1],
    [0.85, 2, 10, 3, 1],
    [0.72, 0, 8, 4, 1],
    [0.62, 0, 6, 5, 0],
    [0.5, 0, 5, 8, 0],
  ],
  TQ = r.getContext().getExtension('EXT_disjoint_timer_query_webgl2'),
  tq = [];
let ql = 0,
  gpu = 5,
  js = 4,
  slow = 0,
  fast = 0,
  fell = {},
  wait = 0,
  cn = 0;
function setQ(i) {
  ql = i;
  const [s, m, n, sh, ao] = Q[i];
  scale = s;
  gfx.msaa = m;
  gfx.S.uSteps.value = n;
  gfx.shEvery = sh;
  gfx.aoOn = !!ao;
  gfx.planar = i < 4;
  flow.lite = i > 2;
  gfx.force = true;
  if (grass) grass.geometry.instanceCount = i > 4 ? 6000 : i > 3 ? 11000 : i > 1 ? 26000 : 52000;
  flow.ripOn = i < 4;
  size();
}
function quality(t) {
  if (S.q !== 'auto' || t < wait) return;
  const c = Math.max(gpu, js);
  slow = c > 11 ? slow + 1 : 0;
  fast = c < 5.5 ? fast + 1 : 0;
  if (slow > 3 && ql < Q.length - 1) {
    fell[ql] = t;
    setQ(Math.min(Q.length - 1, ql + (c > 40 ? 3 : c > 26 ? 2 : 1)));
    slow = fast = 0;
    wait = t + 1200;
  } else if (fast > 16 && ql > 0 && t - (fell[ql - 1] || -1e9) > 40000) {
    setQ(ql - 1);
    slow = fast = 0;
    wait = t + 1500;
  }
}
function loop(t) {
  requestAnimationFrame(loop);
  if ((S.fps && t - last < 1000 / S.fps - 2) || document.hidden || busy || window.__stop) return;
  const raw = Math.min(0.1, (t - last) / 1000);
  last = t;
  const gl = r.getContext();
  let q = null;
  if (TQ && tq.length < 4) {
    q = gl.createQuery();
    gl.beginQuery(TQ.TIME_ELAPSED_EXT, q);
  }
  const j = performance.now();
  tick(raw);
  js += (performance.now() - j - js) * 0.08;
  if (q) {
    gl.endQuery(TQ.TIME_ELAPSED_EXT);
    tq.push(q);
  }
  while (tq.length && gl.getQueryParameter(tq[0], gl.QUERY_RESULT_AVAILABLE)) {
    const z = tq.shift(),
      ms = gl.getQueryParameter(z, gl.QUERY_RESULT) / 1e6;
    if (!gl.getParameter(TQ.GPU_DISJOINT_EXT) && ms > 0.05 && ms < 300) gpu += (ms - gpu) * 0.08;
    gl.deleteQuery(z);
  }
  if (++cn % 20 === 0) quality(performance.now());
}
window.__d = {
  audio,
  get game() {
    return G_;
  },
  get con() {
    return con;
  },
  spawner: () => spawner,
  editor: () => editor,
  vehicles,
  people,
  sponges,
  VT,
  tools,
  get ice() {
    return ice;
  },
  putDrain,
  get B() {
    return B;
  },
  flow,
  gfx,
  spray,
  player,
  pumps,
  floats,
  get bags() {
    return bags;
  },
  S,
  cam,
  K,
  load,
  sky,
  sun,
  G,
  scene,
  DIF,
  st,
  inRoom,
  marks,
  setDiff: i => {
    S.diff = i;
  },
  get time() {
    return time;
  },
  set time(v) {
    time = v;
  },
  get won() {
    return [won, lost];
  },
  seen: v => {
    seen = v;
  },
  load0: load,
  play,
  tick,
  select,
  edit,
  useE,
  openDrain,
  setQ,
  btn: (l, q) => {
    LMB = l;
    RMB = q;
  },
  q: () => [ql, gpu, js],
  get vol() {
    return vol;
  },
  leaves: () => leaves,
  get pt() {
    return pt;
  },
  get tank() {
    return tank;
  },
  bombs: () => bombs,
  get bars() {
    return bars;
  },
  boom,
  get dirt() {
    return dirt;
  },
  set dirt(v) {
    dirt = v;
  },
  look: () => look,
  LEVELS,
  THREE,
};
(async () => {
  if (!r.getContext().getExtension('EXT_color_buffer_float') || !r.getContext().getExtension('OES_texture_float_linear')) {
    $('go').textContent = 'You need a current Chrome, Edge or Firefox';
    return;
  }
  const arr = await buildArrays(p => {
    $('load').style.width = p * 60 + '%';
  });
  terrain = new Terrain(scene, flow, arr);
  bags = new Bags(scene, flow);
  bars = new Bags(scene, flow, { geo: barrierGeo(), mat: 'gloss', hw: 0.82, hd: 0.12, h: 0.86, off: 0, R: 0.95, jit: 0, n: 80 });
  ice = new Ice(scene, flow);
  bags.peers = bars.peers = ice.peers = [bags, bars, ice];
  bombs = new Bombs(scene, flow, boom);
  leaves = new Leaves(scene, flow);
  grass = grassField(terrain, wet, val);
  scene.add(grass);
  buildHeld();
  gfx.terrain = terrain;
  gfx.hide = [grass, held];
  view();
  player.boost = 1 + S.boots * 0.15;
  setQ(S.q === 'lo' ? 5 : IGPU ? 4 : 0);
  player.fins = S.fins;
  await setSky('day');
  icons();
  await setLang(S.lang || 'auto');
  await load('parking');
  requestAnimationFrame(loop);
})();
