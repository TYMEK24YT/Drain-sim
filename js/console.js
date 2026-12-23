// Command console (key ` or /). Every command is one entry: name, arguments, help text, function.
import { N, clamp } from './core.js';
import { OBJ, place } from './objects.js';
import { tr } from './i18n.js';
const num = (v, d) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : d;
  },
  onoff = (v, now) => (v === undefined ? !now : /^(1|on|yes|tak|true)$/i.test(v));
export const COMMANDS = [
  [
    'help',
    '[command]',
    'Lists the commands',
    (G, a) => {
      const c = a[0] && COMMANDS.find(q => q[0] === a[0]);
      return c ? `${c[0]} ${c[1]}: ${tr(c[2])}` : COMMANDS.map(q => q[0]).join(', ');
    },
  ],
  [
    'give',
    '<amount>',
    'Adds money',
    (G, a) => {
      G.cash(num(a[0], 5000));
      return tr('Money added');
    },
  ],
  [
    'max',
    '',
    'Buys every upgrade',
    G => {
      G.maxAll();
      return tr('Everything is upgraded');
    },
  ],
  [
    'inf',
    '[on|off]',
    'Endless items and all tools',
    (G, a) => {
      G.S.inf = onoff(a[0], G.S.inf);
      G.refresh();
      return G.S.inf ? 'on' : 'off';
    },
  ],
  [
    'fly',
    '[on|off]',
    'Fly through everything (key G)',
    (G, a) => {
      G.player.fly = onoff(a[0], G.player.fly);
      return G.player.fly ? 'on' : 'off';
    },
  ],
  [
    'flyspeed',
    '<x>',
    'Flying speed, 1 is normal',
    (G, a) => {
      G.player.flyS = clamp(num(a[0], 1), 0.1, 10);
      return 'x' + G.player.flyS;
    },
  ],
  [
    'speed',
    '<x>',
    'Walking speed, 1 is normal',
    (G, a) => {
      G.player.boost = clamp(num(a[0], 1), 0.2, 8);
      return 'x' + G.player.boost;
    },
  ],
  [
    'jump',
    '<x>',
    'Jump height, 1 is normal',
    (G, a) => {
      G.player.jump = clamp(num(a[0], 1), 0.2, 8);
      return 'x' + G.player.jump;
    },
  ],
  [
    'gravity',
    '<x>',
    'Gravity, 1 is normal',
    (G, a) => {
      G.player.grav = clamp(num(a[0], 1), 0.05, 5);
      return 'x' + G.player.grav;
    },
  ],
  [
    'slowmo',
    '<x>',
    'Speed of the whole world, 1 is normal',
    (G, a) => {
      G.setTime(clamp(num(a[0], 1), 0.05, 3));
      return 'x' + clamp(num(a[0], 1), 0.05, 3);
    },
  ],
  [
    'tp',
    '<x> <z>',
    'Teleports to a place on the map',
    (G, a) => {
      const x = clamp(num(a[0], 0), -24.5, 24.5),
        z = clamp(num(a[1], 0), -24.5, 24.5);
      G.player.p.set(x, G.flow.solidAt(x, z) + 1.7, z);
      G.player.v.set(0, 0, 0);
      return `${x} ${z}`;
    },
  ],
  [
    'pos',
    '',
    'Shows where you are',
    G => {
      const p = G.player.p;
      return `${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`;
    },
  ],
  [
    'level',
    '<id>',
    'Starts a level',
    (G, a) => {
      const l = G.levels().find(q => q.id === a[0]);
      if (!l)
        return G.levels()
          .map(q => q.id)
          .join(', ');
      G.load(l.id).then(() => G.play(true));
      return tr(l.name);
    },
  ],
  [
    'restart',
    '',
    'Starts this level again',
    G => {
      G.restart();
      return 'ok';
    },
  ],
  [
    'win',
    '',
    'Finishes the level',
    G => {
      G.win();
      return 'ok';
    },
  ],
  [
    'difficulty',
    '<0|1|2>',
    'Easy, hard or nightmare',
    (G, a) => {
      G.S.diff = clamp(num(a[0], 0) | 0, 0, 2);
      G.restart();
      return '' + G.S.diff;
    },
  ],
  [
    'stoptime',
    '[on|off]',
    'Stops the clock and new failures',
    (G, a) => {
      G.S.stop = onoff(a[0], G.S.stop);
      return G.S.stop ? 'on' : 'off';
    },
  ],
  [
    'time',
    '<seconds>',
    'Adds seconds to the clock',
    (G, a) => {
      G.addTime(num(a[0], 60));
      return '+' + num(a[0], 60) + ' s';
    },
  ],
  [
    'weather',
    '<day|sunset|night|storm>',
    'Changes the weather',
    (G, a) => {
      if (!['day', 'sunset', 'night', 'storm'].includes(a[0])) return 'day, sunset, night, storm';
      G.setSky(a[0]);
      G.flow.rain = a[0] === 'storm' ? 0.00002 : 0;
      return a[0];
    },
  ],
  [
    'rain',
    '[on|off]',
    'A downpour that really fills the map',
    (G, a) => {
      G.B.storm = onoff(a[0], G.B.storm);
      return G.B.storm ? 'on' : 'off';
    },
  ],
  [
    'wind',
    '<0-3>',
    'Strength of the wind',
    (G, a) => {
      G.flow.wind = clamp(num(a[0], 0.4), 0, 3);
      return '' + G.flow.wind;
    },
  ],
  [
    'water',
    '<m>',
    'Raises the water by so many metres',
    (G, a) => {
      G.flow.pour = clamp(num(a[0], 0.5), 0.05, 4) / 0.06;
      return '+' + clamp(num(a[0], 0.5), 0.05, 4) + ' m';
    },
  ],
  [
    'dry',
    '',
    'Removes all water',
    G => {
      G.flow.fill(new Float32Array(N * N).fill(-99));
      return 'ok';
    },
  ],
  [
    'wave',
    '',
    'A big wave from you',
    G => {
      G.water('wave');
      return 'ok';
    },
  ],
  [
    'tsunami',
    '',
    'A tsunami from you',
    G => {
      G.water('tsunami');
      return 'ok';
    },
  ],
  [
    'ball',
    '<m3>',
    'Drops a ball of water in front of you',
    (G, a) => {
      const p = G.front(5);
      G.spawner.blob(p, clamp(num(a[0], 10), 0.2, 200), 5);
      return clamp(num(a[0], 10), 0.2, 200) + ' m³';
    },
  ],
  [
    'boom',
    '',
    'Explosion in front of you',
    G => {
      G.boom(G.front(5));
      return 'ok';
    },
  ],
  [
    'fix',
    '',
    'Opens drains, repairs pipes, closes valves',
    G => {
      G.fixAll();
      return 'ok';
    },
  ],
  [
    'break',
    '[n]',
    'Bursts pipes',
    (G, a) => {
      let n = num(a[0], 1);
      for (const l of G.B.leaks) if (!l.on && n-- > 0) l.on = true;
      G.tasks();
      return 'ok';
    },
  ],
  [
    'spawn',
    '<what> [n]',
    'Creates a thing, vehicle or person',
    (G, a) => {
      const k = Object.keys(OBJ).find(q => q === a[0] || q.slice(2) === a[0]);
      if (!k)
        return Object.keys(OBJ)
          .map(q => q.replace(/^.:/, ''))
          .join(', ');
      const n = clamp(num(a[1], 1) | 0, 1, 30);
      for (let i = 0; i < n; i++) {
        const p = G.front(4 + Math.random() * 3);
        const r = place(
          G,
          k,
          clamp(p.x + (Math.random() - 0.5) * n * 0.5, -24, 24),
          clamp(p.z + (Math.random() - 0.5) * n * 0.5, -24, 24),
          Math.random() * 6,
          {}
        );
        if (r) G.spawner.recs.push(r);
      }
      return `${n} × ${a[0]}`;
    },
  ],
  [
    'clear',
    '',
    'Removes everything you placed',
    G => {
      for (const r of [...G.spawner.recs].reverse()) r.undo();
      G.spawner.recs = [];
      return 'ok';
    },
  ],
  [
    'leaves',
    '<n>',
    'Drops leaves on the map',
    (G, a) => {
      G.leaves(clamp(num(a[0], 100) | 0, 1, 300));
      return 'ok';
    },
  ],
  [
    'fov',
    '<60-115>',
    'Field of view',
    (G, a) => {
      G.S.fov = clamp(num(a[0], 80), 60, 115);
      G.view();
      return '' + G.S.fov;
    },
  ],
  [
    'fps',
    '',
    'Shows the frame rate',
    G => {
      G.S.showFps = !G.S.showFps;
      G.view();
      return G.S.showFps ? 'on' : 'off';
    },
  ],
  [
    'lang',
    '<code>',
    'Changes the language',
    (G, a) => {
      G.setLang(a[0] || 'auto');
      return a[0] || 'auto';
    },
  ],
];
export class Console {
  constructor(G) {
    this.G = G;
    this.el = document.getElementById('con');
    this.i = this.el.querySelector('input');
    this.out = this.el.querySelector('div');
    this.sug = this.el.querySelector('p');
    this.h = [];
    this.hi = 0;
    this.open = false;
    this.i.addEventListener('keydown', e => this.key(e));
    this.i.addEventListener('input', () => this.hint());
  }
  toggle(on = !this.open) {
    this.open = on;
    this.el.hidden = !on;
    if (on) {
      this.G.unlock();
      this.i.value = '';
      this.hint();
      setTimeout(() => this.i.focus(), 0);
    } else {
      this.i.blur();
      this.G.lock();
    }
  }
  hint() {
    const v = this.i.value.trim().split(/\s+/),
      c = COMMANDS.filter(q => q[0].startsWith(v[0] || ''));
    this.sug.textContent =
      v.length > 1 || c.length === 1
        ? c[0]
          ? `${c[0][0]} ${c[0][1]}  ${tr(c[0][2])}`
          : ''
        : c
            .slice(0, 9)
            .map(q => q[0])
            .join('   ');
  }
  print(t) {
    const p = document.createElement('span');
    p.textContent = t;
    this.out.append(p);
    while (this.out.children.length > 60) this.out.firstChild.remove();
    this.out.scrollTop = 1e6;
  }
  run(t) {
    const a = t.trim().replace(/^\//, '').split(/\s+/),
      c = COMMANDS.find(q => q[0] === a[0].toLowerCase());
    if (!a[0]) return;
    this.print('> ' + t);
    if (!c) {
      this.print(tr('Unknown command. Type help.'));
      return;
    }
    try {
      this.print(String(c[3](this.G, a.slice(1)) ?? 'ok'));
    } catch (e) {
      this.print(tr('That did not work'));
      console.error(e);
    }
  }
  key(e) {
    e.stopPropagation();
    if (e.key === 'Enter') {
      const t = this.i.value;
      if (!t.trim()) {
        this.toggle(false);
        return;
      }
      this.h.push(t);
      this.hi = this.h.length;
      this.i.value = '';
      this.run(t);
      this.hint();
    } else if (e.key === 'Escape' || e.code === 'Backquote') {
      e.preventDefault();
      this.toggle(false);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const v = this.i.value.split(' '),
        c = COMMANDS.find(q => q[0].startsWith(v[0]));
      if (c && v.length === 1) this.i.value = c[0] + ' ';
      this.hint();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      this.hi = clamp(this.hi + (e.key === 'ArrowUp' ? -1 : 1), 0, this.h.length);
      this.i.value = this.h[this.hi] || '';
    }
  }
}
