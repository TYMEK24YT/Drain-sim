// Sound made live, without any recordings. Water is built from what really makes the noise in it: thousands of ringing
// air bubbles (Minnaert resonance) over soft noise. Loops and splashes are computed once at the start, then only mixed.
// Every sound has a place in the world: it gets quieter with distance and moves between the ears when you turn your head.
const R = Math.random,
  PI2 = Math.PI * 2,
  SR = 44100;
export class Sound {
  constructor() {
    this.on = true;
    this.vol = 0.7;
    this.ear = { x: 0, z: 0, a: 0 };
    this.live = 0;
    this.quiet = 0;
    this.b = {};
    this.jobs = this.plan();
  }
  // the sounds are computed in small pieces while the game loads
  prepare() {
    const j = this.jobs.shift();
    if (!j) return;
    j();
    setTimeout(() => this.prepare(), 8);
  }
  start() {
    if (this.c) {
      if (this.c.state !== 'running') this.c.resume?.().catch?.(() => {});
      return;
    }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    this.init(new C({ latencyHint: 'interactive' }));
    // the system can stop the sound (unplugged headphones, a call): the next click or key brings it back
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => this.c.state !== 'running' && this.c.resume?.().catch?.(() => {}), true);
  }
  init(c) {
    this.c = c;
    const gain = (v, to) => {
      const g = c.createGain();
      g.gain.value = v;
      if (to) g.connect(to);
      return g;
    };
    // everything → volume → limiter, so many splashes at once never crackle
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -9;
    lim.knee.value = 6;
    lim.ratio.value = 14;
    lim.attack.value = 0.002;
    lim.release.value = 0.16;
    lim.connect(c.destination);
    this.out = gain(this.on ? this.vol : 0, lim);
    this.ui = gain(1, this.out); // menu sounds: they do not stop with the world
    this.world = gain(1, this.out);
    this.lp = c.createBiquadFilter(); // under water everything is dull
    this.lp.type = 'lowpass';
    this.lp.frequency.value = 19000;
    this.lp.connect(this.world);
    this.bus = gain(1, this.lp);
    // echo of a closed room
    const rev = c.createConvolver(),
      n = (c.sampleRate * 1.7) | 0,
      ir = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const d = ir.getChannelData(k);
      let y = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        y += (R() * 2 - 1 - y) * (0.75 - 0.6 * t);
        d[i] = y * Math.pow(1 - t, 3.2) * (i < 300 ? i / 300 : 1);
      }
    }
    rev.buffer = ir;
    this.wet = gain(0, rev);
    rev.connect(this.lp);
    this.bus.connect(this.wet);
    for (const j of this.jobs.splice(0)) j();
    const loop = (b, f) => {
      const s = c.createBufferSource(),
        g = gain(0, this.bus);
      s.buffer = b;
      s.loop = true;
      let q = null;
      if (f) {
        q = c.createBiquadFilter();
        q.type = f[0];
        q.frequency.value = f[1];
        q.Q.value = f[2];
        s.connect(q).connect(g);
      } else s.connect(g);
      s.start(0, R() * b.duration);
      return { g: g.gain, f: q?.frequency, r: s.playbackRate };
    };
    this.l = {
      calm: loop(this.b.calm),
      brook: loop(this.b.brook),
      roar: loop(this.b.roar),
      rain: loop(this.b.rain),
      jet: loop(this.b.jet),
      wind: loop(this.b.brown, ['bandpass', 260, 0.8]),
      deep: loop(this.b.deep),
      pump: loop(this.b.pump),
      boat: loop(this.b.boat, ['lowpass', 900, 0.6]),
    };
  }
  // ---------- synthesis ----------
  // a bubble of radius r (m) at sample i: frequency 3.26/r, damping after van den Doel, the pitch rises while it nears the surface
  bubble(d, i, r, g, wrap) {
    const sr = SR,
      f = 3.26 / r,
      k = 0.13 / r + 0.0072 * Math.pow(r, -1.5),
      up = R() < 0.35 ? 0.1 * k * R() : 0,
      n = Math.min((sr * 5.5) / k, sr * 0.6) | 0,
      N = d.length;
    // the phase turns by complex multiplication, that is many times faster than sin() for every sample
    const e = Math.exp(-k / sr);
    let w = (PI2 * f) / sr,
      cw = Math.cos(w),
      sw = Math.sin(w),
      x = 1,
      y = 0,
      a = 1;
    for (let j = 0; j < n; j++) {
      if (up && !(j & 63)) {
        w = (PI2 * f * (1 + (up * j) / sr)) / sr;
        cw = Math.cos(w);
        sw = Math.sin(w);
      }
      const X = x * cw - y * sw;
      y = x * sw + y * cw;
      x = X;
      a *= e;
      let q = i + j;
      if (q >= N) {
        if (!wrap) return;
        q -= N;
      }
      d[q] += y * a * (j < 24 ? j / 24 : 1) * g;
    }
  }
  // small bubbles are many, big ones are rare
  cloud(d, n, r0, r1, g, wrap, at) {
    for (let i = 0; i < n; i++) {
      const u = R(),
        r = Math.pow(Math.pow(r0, -1.6) * (1 - u) + Math.pow(r1, -1.6) * u, -1 / 1.6);
      this.bubble(d, ((at ? at() : R()) * d.length) | 0, r, g * (0.25 + 0.75 * R()) * Math.pow(r / r1, 0.45), wrap);
    }
  }
  pink(n, bright = 1) {
    const d = new Float32Array(n);
    let a = 0,
      b = 0,
      c = 0;
    for (let i = 0; i < n; i++) {
      const w = R() * 2 - 1;
      a = 0.99765 * a + w * 0.099046;
      b = 0.963 * b + w * 0.2965164;
      c = 0.57 * c + w * 1.0526913;
      d[i] = (a + b + (c + w * 0.1848) * bright) * 0.16;
    }
    return d;
  }
  brown(n) {
    const d = new Float32Array(n);
    let y = 0;
    for (let i = 0; i < n; i++) {
      y = (y + 0.02 * (R() * 2 - 1)) / 1.02;
      d[i] = y * 3.4;
    }
    return d;
  }
  // slow random swell between 0 and 1 that also closes into a loop
  swell(n, k) {
    const p = Array.from({ length: k }, () => R());
    return i => {
      const x = (i / n) * k,
        a = x | 0,
        t = x - a,
        s = t * t * (3 - 2 * t);
      return p[a % k] * (1 - s) + p[(a + 1) % k] * s;
    };
  }
  // stereo buffer; a loop is computed a bit longer and its end is mixed into its beginning, so there is no click
  buf(sec, f, loop) {
    const n = (sec * SR) | 0,
      x = loop ? (0.25 * SR) | 0 : 0,
      b = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: SR });
    for (let k = 0; k < 2; k++) {
      const s = f(n + x),
        d = b.getChannelData(k);
      for (let i = 0; i < n; i++) {
        const t = i / x;
        d[i] = i < x ? s[i] * Math.sqrt(t) + s[n + i] * Math.sqrt(1 - t) : s[i];
      }
    }
    return b;
  }
  norm(b, rms) {
    let s = 0,
      m = 0;
    for (let k = 0; k < b.numberOfChannels; k++) for (const v of b.getChannelData(k)) s += v * v;
    s = rms / (Math.sqrt(s / b.length / b.numberOfChannels) + 1e-9);
    for (let k = 0; k < b.numberOfChannels; k++) for (const v of b.getChannelData(k)) m = Math.max(m, Math.abs(v * s));
    if (m > 0.95) s *= 0.95 / m;
    for (let k = 0; k < b.numberOfChannels; k++) {
      const d = b.getChannelData(k);
      for (let i = 0; i < d.length; i++) d[i] *= s;
    }
    return b;
  }
  plan() {
    const sr = SR,
      jobs = [],
      b = this.b,
      job = (k, f) => jobs.push(() => (b[k] = f())),
      add = (d, e, g) => {
        for (let i = 0; i < d.length; i++) d[i] += e[i] * (typeof g === 'function' ? g(i) : g);
        return d;
      },
      many = (n, f) => Array.from({ length: n }, f),
      loop = (sec, rms, f) => this.norm(this.buf(sec, f, true), rms);
    // water lapping at a wall: rare soft gulps
    job('calm', () =>
      loop(7, 0.07, n => {
        const d = new Float32Array(n),
          w = this.swell(n, 9);
        add(d, this.pink(n, 0.15), i => 0.1 * w(i) ** 2);
        this.cloud(d, 90, 0.003, 0.016, 0.5, false);
        return d;
      })
    );
    job('brook', () =>
      loop(5, 0.11, n => {
        const d = new Float32Array(n),
          w = this.swell(n, 14);
        add(d, this.pink(n, 0.4), i => 0.1 + 0.1 * w(i));
        this.cloud(d, 1500, 0.0011, 0.012, 0.5, false);
        return d;
      })
    );
    job('roar', () =>
      loop(5, 0.14, n => {
        const d = this.brown(n),
          w = this.swell(n, 22);
        for (let i = 0; i < n; i++) d[i] *= 0.7 + 0.5 * w(i);
        add(d, this.pink(n, 0.7), 0.55);
        this.cloud(d, 1700, 0.0014, 0.022, 0.3, false);
        return d;
      })
    );
    job('rain', () =>
      loop(4, 0.09, n => {
        const d = new Float32Array(n);
        add(d, this.pink(n, 1), 0.1);
        this.cloud(d, 2600, 0.0005, 0.0024, 0.35, false);
        return d;
      })
    );
    job('jet', () =>
      loop(3, 0.1, n => {
        const d = this.pink(n, 1.1),
          w = this.swell(n, 30);
        for (let i = 0; i < n; i++) d[i] *= 0.45 + 0.2 * w(i);
        this.cloud(d, 1100, 0.0008, 0.005, 0.32, false);
        return d;
      })
    );
    job('brown', () => loop(6, 0.16, n => this.brown(n)));
    job('deep', () =>
      loop(6, 0.12, n => {
        const d = this.brown(n);
        this.cloud(d, 26, 0.006, 0.022, 0.5, false);
        return d;
      })
    );
    // electric motor with a turning wheel, and a boat engine: a row of small explosions with uneven strength
    job('pump', () =>
      loop(2, 0.1, n => {
        const d = this.pink(n, 0.4);
        for (let i = 0; i < n; i++) {
          const t = i / sr;
          d[i] =
            d[i] * 0.22 * (0.75 + 0.25 * Math.sin(PI2 * 25 * t)) +
            0.2 * Math.sin(PI2 * 50 * t) +
            0.13 * Math.sin(PI2 * 100 * t) +
            0.05 * Math.sin(PI2 * 150 * t) +
            0.03 * Math.sin(PI2 * 300 * t + Math.sin(PI2 * 25 * t));
        }
        return d;
      })
    );
    job('boat', () =>
      loop(2, 0.13, n => {
        const d = new Float32Array(n),
          T = sr / 30;
        for (let k = 0; k * T < n; k++) {
          const g = 0.75 + 0.25 * [1, 0.8, 0.95, 0.7][k % 4] + R() * 0.12,
            i0 = (k * T) | 0;
          let y = 0;
          for (let j = 0; j < T * 1.6 && i0 + j < n; j++) {
            const t = j / sr;
            y += (R() * 2 - 1 - y) * 0.2;
            d[i0 + j] += g * Math.exp(-t * 70) * (Math.sin(PI2 * 82 * t) + 0.5 * Math.sin(PI2 * 171 * t) + y * 0.9);
          }
        }
        return d;
      })
    );
    // splashes in four sizes: slap, the gulp of the closing hole, a cloud of bubbles, drops falling back
    job('splash', () =>
      [0.12, 0.35, 0.65, 1].map(e =>
        many(4, () =>
          this.norm(
            this.buf(0.35 + 1.5 * e, n => {
              const d = this.pink(n, 1 - 0.5 * e),
                a = 0.012 + 0.02 * e,
                s = 26 - 20 * e;
              for (let i = 0; i < n; i++) {
                const t = i / sr;
                d[i] *= 0.9 * Math.min(1, t / a) * Math.exp(-t * s) + 0.22 * e * Math.exp(-Math.pow((t - 0.28 * e - 0.05) / (0.1 + 0.2 * e), 2));
              }
              this.cloud(d, 16 + 150 * e, 0.0014, 0.005 + 0.016 * e, 0.34, false, () => (0.02 + Math.pow(R(), 2.2) * 0.85) * 0.95);
              if (e > 0.3)
                for (let i = 0; i < 3; i++) this.bubble(d, (sr * (0.03 + R() * 0.12)) | 0, 0.015 + 0.03 * e * (0.6 + R() * 0.5), 0.6, false);
              return d;
            }),
            0.09
          )
        )
      )
    );
    // a leg pushed through water, an arm stroke
    job('wade', () =>
      many(5, () =>
        this.norm(
          this.buf(0.55, n => {
            const d = this.pink(n, 0.35);
            for (let i = 0; i < n; i++) d[i] *= Math.pow(Math.sin((Math.PI * i) / n), 2) * 0.55;
            this.cloud(d, 34, 0.0018, 0.009, 0.4, false, () => 0.12 + 0.6 * R());
            return d;
          }),
          0.07
        )
      )
    );
    job('step', () =>
      many(4, () =>
        this.norm(
          this.buf(0.16, n => {
            const d = this.pink(n, 0.6);
            for (let i = 0; i < n; i++) {
              const t = i / sr;
              d[i] =
                d[i] * (0.7 * Math.exp(-t * 60) + 0.35 * Math.exp(-Math.pow((t - 0.06) / 0.018, 2))) +
                0.35 * Math.sin(PI2 * 78 * t) * Math.exp(-t * 55);
            }
            return d;
          }),
          0.07
        )
      )
    );
    job('dig', () =>
      [0, 1].map(dry =>
        many(3, () =>
          this.norm(
            this.buf(0.32, n => {
              const d = this.pink(n, dry ? 0.5 : 1.2);
              for (let i = 0; i < n; i++) d[i] *= Math.exp((-i / sr) * (dry ? 15 : 11)) * (0.6 + 0.4 * R());
              for (let k = 0; k < (dry ? 14 : 60); k++) {
                const i = (R() * n * 0.7) | 0;
                for (let j = 0; j < 70 && i + j < n; j++) d[i + j] += (R() * 2 - 1) * Math.exp(-j / 14) * 0.4 * R();
              }
              return d;
            }),
            0.09
          )
        )
      )
    );
    return jobs;
  }
  // ---------- playing ----------
  place(x, z, yaw) {
    this.ear.x = x;
    this.ear.z = z;
    this.ear.a = yaw;
  }
  // volume and side of a sound at a point of the world ([x, z] or something with x and z); without a point it is at the player
  dest(p, near = 1.5) {
    if (!p) return { o: this.bus, k: 1 };
    const dx = (p.x ?? p[0]) - this.ear.x,
      dz = (p.z ?? p[1]) - this.ear.z,
      l = Math.hypot(dx, dz),
      k = near / Math.max(near, l * (0.55 + l * 0.02)),
      s = this.c.createStereoPanner();
    s.pan.value = (0.8 * (dx * Math.cos(this.ear.a) - dz * Math.sin(this.ear.a))) / Math.max(1.2, l);
    s.connect(this.bus);
    return { o: s, k };
  }
  play(b, g, p, rate = 1, near) {
    if (!this.c || !this.on || this.quiet || this.live > 40) return;
    const { o, k } = this.dest(p, near);
    if (g * k < 0.004) return;
    const s = this.c.createBufferSource(),
      a = this.c.createGain();
    s.buffer = Array.isArray(b) ? b[(R() * b.length) | 0] : b;
    s.playbackRate.value = rate * (0.92 + R() * 0.16);
    a.gain.value = g * k;
    s.connect(a).connect(o);
    this.live++;
    s.onended = () => {
      this.live--;
      a.disconnect();
      if (o !== this.bus) o.disconnect();
    };
    s.start();
  }
  // a tone with a hard start and a soft end; parts are [frequency, strength, seconds]
  tone(parts, g, o, type = 'sine', at = 0) {
    const t = this.c.currentTime + at;
    for (const [f, a, d, f2] of parts) {
      const q = this.c.createOscillator(),
        e = this.c.createGain();
      q.type = type;
      q.frequency.setValueAtTime(f, t);
      if (f2) q.frequency.exponentialRampToValueAtTime(f2, t + d);
      e.gain.setValueAtTime(0.0001, t);
      e.gain.linearRampToValueAtTime(g * a, t + 0.004);
      e.gain.exponentialRampToValueAtTime(0.0002, t + d);
      q.connect(e).connect(o);
      q.start(t);
      q.stop(t + d + 0.02);
    }
  }
  ok() {
    return this.c && this.on && !this.quiet;
  }
  // e = strength 0..1, p = place, s = size of the thing (m)
  splash(e, p, s = 0.15) {
    if (!this.ok()) return;
    const q = Math.min(1, e * (0.65 + s)),
      i = q < 0.2 ? 0 : q < 0.45 ? 1 : q < 0.75 ? 2 : 3;
    this.play(this.b.splash[i], 0.5 + 1.1 * e, p, 1.25 - 0.45 * Math.min(1, s * 1.6), 2 + 3 * e);
  }
  wade(k = 1, p) {
    this.play(this.b.wade, 0.75 * k, p, 0.85 + 0.3 * R());
  }
  glug(k, p) {
    if (!this.ok()) return;
    const { o, k: v } = this.dest(p);
    if (v < 0.06) return;
    const f = (230 + R() * 170) / (0.6 + k * 0.5);
    this.tone([[f, 1, 0.12, f * 1.9]], 0.13 * v * Math.min(1, k), o);
  }
  step(wet) {
    if (wet) this.play(this.b.splash[0], 0.55, null, 1.1);
    this.play(this.b.step, wet ? 0.35 : 0.8);
  }
  dig(dry) {
    this.play(this.b.dig[dry ? 1 : 0], dry ? 0.8 : 0.9);
  }
  shatter(p) {
    if (!this.ok()) return;
    this.play(this.b.jet, 0, p);
    const { o, k } = this.dest(p, 5);
    for (let i = 0; i < 26; i++) this.tone([[2200 + R() * 5200, 1, 0.1 + R() * 0.25]], 0.05 * k, o, 'sine', R() * R() * 0.9);
    this.play(this.b.dig[0], 1.4, p, 2.2, 5);
  }
  // short melody after a win; the menu bus, so it also plays when the world is paused
  fan() {
    if (!this.c || !this.on) return;
    [523, 659, 784, 1047].forEach((f, i) =>
      this.tone(
        [
          [f, 1, 0.8],
          [f * 2, 0.25, 0.4],
        ],
        0.13,
        this.ui,
        'triangle',
        i * 0.11
      )
    );
  }
  horn(p) {
    if (!this.ok()) return;
    const { o, k } = this.dest(p, 4);
    if (k < 0.1) return;
    const l = this.c.createBiquadFilter();
    l.type = 'lowpass';
    l.frequency.value = 1500;
    l.connect(o);
    this.tone(
      [
        [392, 1, 0.4],
        [494, 1, 0.4],
      ],
      0.07 * k,
      l,
      'square'
    );
  }
  siren(k, p) {
    if (!this.ok()) return;
    const t = this.c.currentTime,
      o = this.c.createOscillator(),
      g = this.c.createGain(),
      l = this.c.createBiquadFilter();
    l.type = 'lowpass';
    l.frequency.value = 1100;
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(300, t);
    o.frequency.linearRampToValueAtTime(560, t + 1.4);
    o.frequency.linearRampToValueAtTime(300, t + 2.8);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05 * k, t + 0.4);
    g.gain.setValueAtTime(0.05 * k, t + 2.3);
    g.gain.linearRampToValueAtTime(0, t + 2.8);
    o.connect(l).connect(g).connect(this.dest(p, 12).o);
    o.start(t);
    o.stop(t + 2.9);
  }
  drop(p) {
    if (!this.ok()) return;
    const { o, k } = this.dest(p),
      f = 900 + R() * 1100;
    this.tone([[f, 1, 0.05, f * 1.4]], 0.07 * k, o);
  }
  // things hitting things: a few resonances of the material; ui = true for clicks in the menu
  knock(m, e, s, p, ui) {
    if (!this.c || !this.on || (!ui && this.quiet)) return;
    const q = {
        steel: [820, 0.5, [1, 2.76, 5.4]],
        gold: [1250, 0.45, [1, 1.5, 2.98]],
        glass: [2100, 0.3, [1, 2.3, 4.1]],
        ice: [1500, 0.1, [1, 2.1]],
        wood: [330, 0.08, [1, 2.4, 4.2]],
        crate: [190, 0.1, [1, 1.9, 3.6]],
        barrel: [140, 0.24, [1, 1.6, 2.7, 4.3]],
        brick: [260, 0.05, [1, 2.7]],
      }[m] || [160, 0.08, [1, 2.2]],
      { o, k } = ui ? { o: this.ui, k: 1 } : this.dest(p, 2.5),
      f = q[0] * Math.pow(0.15 / Math.max(0.05, s || 0.15), 0.35) * (0.94 + R() * 0.12);
    if (k < 0.03) return;
    this.tone(
      q[2].map((h, i) => [f * h, 1 / (1 + i * 1.3), q[1] / (1 + i * 0.7)]),
      0.13 * e * k,
      o
    );
    if (!ui) this.play(this.b.step, 0.8 * e, p, 1.5);
  }
  boom(e, wet, p) {
    if (!this.ok()) return;
    const { o, k } = this.dest(p, 9);
    this.tone([[92, 1, 1.1, 27]], 0.75 * e * k, o);
    this.play(this.b.splash[3], 1.5 * e, p, 0.5, 9);
    this.play(this.b.dig[1], 1.6 * e, p, 0.35, 9);
    if (wet) for (let i = 0; i < 3; i++) setTimeout(() => this.play(this.b.splash[2], 0.8 * e, p, 0.8, 9), 300 + i * 260);
  }
  set(on) {
    this.on = on;
    if (this.c) this.out.gain.setTargetAtTime(on ? this.vol : 0, this.c.currentTime, 0.05);
  }
  // pause and menu: the world fades away
  hush(k) {
    if (this.quiet === k) return;
    this.quiet = k;
    if (this.c) this.world.gain.setTargetAtTime(k ? 0 : 1, this.c.currentTime, 0.12);
  }
  // levels 0..1 of what sounds around the player right now
  update(s) {
    if (!this.c) return;
    const t = this.c.currentTime,
      L = this.l,
      c1 = v => Math.max(0, Math.min(1, v)),
      k = (p, v, q = 0.18) => p.setTargetAtTime(v, t, q);
    k(L.calm.g, c1(s.shore) * 0.55 * (1 - 0.6 * c1(s.flow)));
    k(L.brook.g, Math.pow(c1(s.flow), 1.2) * 0.75);
    k(L.brook.r, 0.86 + 0.25 * c1(s.flow), 0.5);
    k(L.roar.g, c1(s.fall) * 0.95);
    k(L.rain.g, c1(s.rain) * (s.room ? 0.12 : 0.5));
    k(L.wind.g, s.room ? 0.02 : 0.05 + s.wind * s.wind * 0.6, 0.6);
    k(L.wind.f, 220 + s.wind * 240 + 90 * Math.sin(t * 0.43) * Math.sin(t * 0.91), 0.4);
    k(L.jet.g, c1(s.jet) * 0.7, 0.08);
    k(L.deep.g, s.under ? 0.85 : 0);
    k(this.lp.frequency, s.under ? 480 : 19000, 0.06);
    k(this.wet.gain, s.under ? 0 : s.room ? 0.42 : 0.03, 0.3);
    k(L.pump.g, c1(s.pump) * 0.42);
    k(L.boat.g, s.boat == null ? 0 : 0.35 + 0.4 * c1(s.boat), 0.1);
    k(L.boat.r, 0.7 + 1.9 * c1(s.boat || 0), 0.12);
    k(L.boat.f, 420 + 1900 * c1(s.boat || 0), 0.12);
  }
}
