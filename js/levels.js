// Places in the game: ground, buildings, water and tasks. Metres, the middle of the map is (0,0), range ±25.6.
import * as THREE from 'three';
import { tr } from './i18n.js';
import { L, fb, clamp, smooth, lerp } from './core.js';
import { G, MAT, wet } from './gfx.js';
import { mats, uvBox, tree, bush, house, lampPost, palm, rnd } from './props.js';
import { noise, CARS } from './build.js';
import { DOM } from './house.js';
import { METRO } from './metro.js';
import { ZAPORA } from './dam.js';
import { LINE } from './line.js';
import { DEEP, VALLEY, TSUNAMI } from './mega.js';
import { DOWNTOWN, TENMIN, SHIP, CASTLE, GARAGE, LAKE_ } from './places.js';

export const LEVELS = [
  {
    id: 'parking',
    name: 'Car park',
    sub: 'Clogged drains by the supermarket',
    reward: 450,
    goal: 0.05,
    time: 'day',
    limit: 300,
    n0: 0,
    abs: [0.6, 0.3, 0.27],
    sc: [0.055, 0.085, 0.078],
    spawn: [-5.6, 14.3, 0.1],
    intro: 'Leaves clogged four drains and the whole car park is under water. Unclog them and pump the rest into the sewer.',
    build(B) {
      const D = [
        [-9, -5],
        [9, -5],
        [-9, 5.5],
        [9, 5.5],
      ];
      B.field((x, z) => {
        const e = Math.max(Math.abs(x) - 18, Math.abs(z) - 11.5);
        if (e < 0) {
          let d = 9;
          for (const q of D) d = Math.min(d, Math.hypot(x - q[0], z - q[1]));
          return [-0.3 + Math.min(d, 7) * 0.032 + noise(x, z, 5) * 0.05, MAT.asphalt];
        }
        if (e < 0.2) return [0.25, MAT.concrete];
        if (e < 2.4) return [0.24, MAT.paver];
        if (z < -13.8 && Math.abs(x) < 22) return [0.15, MAT.paver];
        const k = smooth(2.4, 9, e);
        return [0.22 + k * (0.35 + noise(x, z, 7) * 0.9), MAT.grass];
      });
      B.water(-18.3, -11.8, 18.3, 11.8, 0.125);
      B.mask(0, -18, -11.5, 18, 11.5);
      for (const d of D) B.drain(d[0], d[1], 1.6, 0.4);
      B.sewer(-14.5, 13.0);
      for (const [x, z] of [
        [-16.4, -1],
        [0, -9.6],
        [16.6, 3],
        [5, 9.8],
        [-6.3, 9.8],
      ])
        B.leak(x, z);
      B.K.at(-16.2, B.y(-16.2, 2.4), 2.4, 0, () => {
        const K = B.K;
        for (const a of [-1.1, 1.1]) for (const b of [-2, 2]) K.cyl('metal', 0.04, 0.04, 2.2, a, 1.1, b, 0xcfd4d8);
        K.box('paint', 2.6, 0.08, 4.4, 0, 2.24, 0, 0xc4161c);
        K.box('pane', 0.02, 1.5, 3.9, -1.1, 1.1, 0, 0xbfe0ea);
        for (let i = 0; i < 5; i++) {
          const z = -1.4 + i * 0.42;
          K.nc = true;
          for (const y of [0.42, 0.62, 0.82, 1.0]) {
            K.box('metal', 0.62, 0.02, 0.02, 0, y, z, 0xd8dcdf);
            for (const s of [-0.3, 0.3]) K.box('metal', 0.02, 0.02, 0.8, s, y, z + 0.4, 0xd8dcdf);
          }
          K.nc = false;
          K.box('paint', 0.64, 0.04, 0.04, 0, 1.06, z, 0xc4161c);
        }
        K.solid(0.64, 1, 2.6, 0, 0.55, -0.2);
      });
      for (const x of [-15, -9, 9, 15]) {
        B.bench(x, -14.4, 0);
        B.bin(x + 1.4, -14.4);
      }
      for (const x of [-6, 6]) {
        B.K.box('conc', 2, 0.5, 0.8, x, B.y(x, -14.4) + 0.25, -14.4, 0xcfcac0, 1);
        bush(B.K, x - 0.4, B.y(x, -14.4) + 0.4, -14.4, 0.42);
        bush(B.K, x + 0.4, B.y(x, -14.4) + 0.4, -14.4, 0.42);
      }
      B.stash(21.5, B.y(21.5, 13), 13, 120);
      B.people = [
        [
          -8,
          13.4,
          {
            path: [
              [-19.4, 13.4],
              [18, 13.5],
            ],
          },
        ],
        [
          6,
          13.7,
          {
            path: [
              [-19.4, 13.4],
              [18, 13.5],
            ],
          },
        ],
        [
          -4,
          -13.6,
          {
            path: [
              [-19, -13.6],
              [19, -13.6],
            ],
          },
        ],
        [
          10,
          -13.4,
          {
            path: [
              [-19, -13.6],
              [19, -13.6],
            ],
          },
        ],
        [2, 1, { stuck: true }],
        [
          20.4,
          0,
          {
            path: [
              [19.4, -11],
              [19.6, 13],
            ],
          },
        ],
      ];
      for (let i = 0; i <= 12; i++) {
        const x = -15 + i * 2.5;
        B.line(x, -10.8, x, -6.4);
        B.line(x, 7.0, x, 11.2);
      }
      B.line(-15, -6.4, 15, -6.4);
      B.line(-15, 7, 15, 7);
      [
        [-13.75, -8.8, 0],
        [-8.75, -8.9, 1],
        [-3.75, -8.7, 2],
        [3.75, -8.8, 3],
        [6.25, -8.9, 4],
        [13.75, -8.8, 5],
        [-11.25, 9.2, 6],
        [-3.75, 9.3, 7],
        [1.25, 9.1, 1],
        [11.25, 9.2, 2],
      ].forEach(([x, z, c], i) => B.car(x, z, ((i % 3 ? 1 : -1) * Math.PI) / 2 + (rnd() - 0.5) * 0.07, CARS[c]));
      B.car(2, 1.0, 0.16, 0x9c1016);
      const K = B.K;
      K.box('plaster', 40, 6.2, 9, 0, 3.2, -19.6, 0xe9e4da, 3);
      K.box('plaster', 41, 1.5, 9.4, 0, 6.1, -19.6, 0xb3161d, 3);
      K.box('conc', 40.1, 0.5, 9.1, 0, 0.3, -19.6, 0x9b9791, 3);
      for (let i = -7; i <= 7; i++) {
        if (Math.abs(i) < 2) continue;
        K.box('glass', 2.1, 2.5, 0.1, i * 2.5, 2.0, -15.08, 0x24343c);
        K.box('metal', 2.25, 0.08, 0.16, i * 2.5, 0.72, -15.06, 0xcfd4d8);
        K.box('metal', 0.08, 2.6, 0.16, i * 2.5 + 1.1, 2, -15.06, 0xcfd4d8);
      }
      K.box('glass', 5.2, 3.1, 0.1, 0, 1.75, -15.02, 0x2f434d);
      for (const a of [-2.6, -1.3, 0, 1.3, 2.6]) K.box('metal', 0.09, 3.1, 0.2, a, 1.75, -15, 0xe3e6e8);
      K.box('conc', 8, 0.3, 3, 0, 3.6, -13.9, 0xdcd8d0, 2);
      for (const a of [-3.7, 3.7]) K.cyl('metal', 0.11, 0.11, 3.4, a, 1.85, -12.8, 0xd8dcdf);
      B.obst(-20, -24, 20, -15.1, 6);
      const T = 'MARKET',
        cw = 1.15;
      [...T].forEach((c, i) => {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 64;
        const q = cv.getContext('2d');
        q.font = '800 60px Figtree,Arial';
        q.textAlign = 'center';
        q.textBaseline = 'middle';
        q.fillText(c, 32, 34);
        const d = q.getImageData(0, 0, 64, 64).data;
        for (let y = 0; y < 64; y += 4)
          for (let x = 0; x < 64; x += 4)
            if (d[(y * 64 + x) * 4 + 3] > 110)
              K.box('paint', 0.082, 0.082, 0.1, (i - 2.5) * cw + (x - 32) * 0.0195, 6.12 - (y - 32) * 0.0195, -14.86, 0xffffff);
      });
      for (const x of [-12, 0, 12]) {
        lampPost(K, x, 0.15, 12.6, Math.PI / 2);
        B.obst(x - 0.1, 12.5, x + 0.1, 12.7, 3);
      }
      for (const [x, z] of [
        [-21.5, 6],
        [21.8, 3],
        [-22, -6],
        [22.4, -8],
        [-17, 19],
        [15, 20],
        [3, 22],
      ])
        B.tree(x, z, 6 + rnd() * 2.5, 1);
      for (let i = 0; i < 9; i++) {
        const x = -20 + i * 5,
          z = 15.6 + rnd();
        bush(K, x, B.y(x, z), z, 0.6);
      }
      B.plane(0.5, MAT.grass);
      B.hills(0.5);
      B.forest(60, 34, 80, 0.5, (x, z) => z < -20 && Math.abs(x) < 30);
      for (const [k, x, z] of [
        ['box', 4, 3],
        ['ball', -4, 0],
        ['tire', 6, 6],
        ['bag', -6, 3],
        ['bag', 12, 0],
        ['duck', -1, 5],
      ])
        B.floaters.push([k, x, z]);
    },
  },
  DOM,
  {
    id: 'aqua',
    name: 'Water park',
    sub: 'Empty the big pool',
    reward: 1000,
    goal: 0.05,
    time: 'day',
    limit: 480,
    n0: 1,
    abs: [0.3, 0.055, 0.042],
    sc: [0.01, 0.02, 0.024],
    spawn: [6.5, 11, 0.55],
    intro:
      'The pool has to be emptied for repairs. Shut off the slides, dive and unclog the three drains at the bottom, or pump the water into the canal.',
    build(B) {
      const K = B.K,
        X0 = -14,
        X1 = 5,
        Z0 = -7.5,
        Z1 = 7.5;
      B.field((x, z) => {
        if (Math.abs(z) < 2 && x < X1 && x > X1 - 1.44) return [-0.25 - 0.25 * Math.floor((X1 - x) / 0.36), MAT.pool];
        if (x > X0 && x < X1 && z > Z0 && z < Z1) return [lerp(-1.95, -1.05, smooth(-6, 3.5, x)), MAT.pool];
        if (Math.hypot(x - 14, z + 4) < 4.6) return [-0.45, MAT.pool];
        if (z > 15 && z < 17.5) return [-2.2, MAT.concrete];
        if (Math.abs(x) > 23.5 || z < -20 || z > 21) return [0.12 + noise(x, z, 6) * 0.5, MAT.grass];
        return [0.02, MAT.paver];
      });
      B.water(X0 - 0.05, Z0 - 0.05, X1 + 0.05, Z1 + 0.05, -0.1);
      B.water(9, -9, 19, 1, -0.1);
      B.mask(0, X0, Z0, X1, Z1);
      B.water(-25.6, 15, 25.6, 17.5, -1.75);
      B.mask(1, -25.6, 15, -24.6, 17.5);
      B.mask(2, 24.6, 15, 25.6, 17.5);
      B.flow.srcLevel = -1.6;
      B.flow.sinkLevel = -1.85;
      for (const [x, z] of [
        [-10.5, -3.5],
        [-10.5, 3.8],
        [-4.5, 0],
      ])
        B.drain(x, z, 1.7, 0.42);
      for (const z of [-2.05, 2.05])
        K.tube(
          'metal',
          [
            [X1 + 0.5, 0.05, z],
            [X1 + 0.4, 0.85, z],
            [X1 - 0.2, 0.75, z],
            [X1 - 1.5, -0.35, z],
            [X1 - 1.6, -1.0, z],
          ],
          0.025,
          0xe2e6e9,
          20,
          8
        );
      for (const [x, z] of [
        [8.5, 11],
        [-17, 9],
        [8, -12],
        [18.5, 5.5],
        [-19, -6],
      ])
        B.leak(x, z);
      B.stash(-10.5, 5.7, -16.3, 200);
      const cop = (x, z, w, d) => K.box('conc', w, 0.1, d, x, 0.045, z, 0xf2efe8, 1.2, 0.03);
      const n = 19;
      for (let i = 0; i < n; i++) {
        const x = X0 + i + 0.5;
        cop(x, Z0 - 0.2, 0.985, 0.5);
        cop(x, Z1 + 0.2, 0.985, 0.5);
      }
      for (let i = 0; i < 15; i++) {
        cop(X0 - 0.2, Z0 + i + 0.5, 0.5, 0.985);
        cop(X1 + 0.2, Z0 + i + 0.5, 0.5, 0.985);
      }
      for (const [x, z, s] of [
        [-14.02, 0, 1],
        [5.02, 0, -1],
      ]) {
        const w = uvBox(new THREE.PlaneGeometry(15, 2.1), 1.5);
        w.rotateY((s * Math.PI) / 2);
      } // walls of the pool: the same tiles as the bottom
      const wm = wet(new THREE.MeshStandardMaterial({ roughness: 0.3 }), {
        key: 'pw',
        uniforms: { aC: B.terrain.U.aC },
        nomap: true,
        pars: 'uniform highp sampler2DArray aC;',
        map: '{ vec2 u=vec2(vWP.x+vWP.z,vWP.y)/1.5; diffuseColor.rgb*=texture(aC,vec3(u,7.)).rgb*mix(vec3(1.),vec3(.12,.35,.62),smoothstep(-.32,-.30,vWP.y)); }',
      });
      const wl = (w, x, z, r) => {
        const g = new THREE.PlaneGeometry(w, 2.1, 1, 1);
        const m = new THREE.Mesh(g, wm);
        m.position.set(x, -1.0, z);
        m.rotation.y = r;
        m.receiveShadow = true;
        B.g.add(m);
      };
      wl(19, -4.5, Z0 + 0.08, 0);
      wl(19, -4.5, Z1 - 0.08, Math.PI);
      wl(15, X0 + 0.08, 0, Math.PI / 2);
      wl(15, X1 - 0.08, 0, -Math.PI / 2);
      for (const z of [15.05, 17.45]) K.box('conc', 51, 2.3, 0.16, 0, -1.12, z, 0xb7b2a9, 3);
      for (const x of [-9, 9]) {
        K.box('conc', 3, 0.2, 3.4, x, 0.0, 16.25, 0xcfcac1, 2);
      }
      for (let i = 0; i < 26; i++) {
        const x = -25 + i * 2;
        if (Math.abs(Math.abs(x) - 9) < 2) continue;
        for (const z of [14.7, 17.8]) {
          K.cyl('metal', 0.025, 0.025, 1, x, 0.5, z, 0xd4d9dc, 10);
          K.box('metal', 2, 0.035, 0.035, x + 1, 1, z, 0xd4d9dc);
          K.box('metal', 2, 0.025, 0.025, x + 1, 0.55, z, 0xd4d9dc);
        }
      }
      // tower and two slides
      const tw = [-10.5, -15];
      for (const a of [-1.6, 1.6])
        for (const b of [-1.6, 1.6]) {
          K.cyl('metal', 0.12, 0.12, 6, tw[0] + a, 3, tw[1] + b, 0xe8ecee, 16);
          B.obst(tw[0] + a - 0.15, tw[1] + b - 0.15, tw[0] + a + 0.15, tw[1] + b + 0.15, 3);
        }
      K.box('wood', 3.8, 0.16, 3.8, tw[0], 5.6, tw[1], 0xd6b384, 1);
      K.box('gloss', 4.6, 0.12, 4.6, tw[0], 8.3, tw[1], 0xffb400, 1, 0.04);
      for (const a of [-1.7, 1.7]) for (const b of [-1.7, 1.7]) K.cyl('metal', 0.05, 0.05, 2.7, tw[0] + a, 6.95, tw[1] + b, 0xe8ecee, 10);
      for (let i = 0; i < 20; i++) K.box('metal', 0.31, 0.08, 1, tw[0] - 2.05 - i * 0.28, 5.46 - i * 0.29, tw[1], 0xbfc5c9);
      {
        const a = tw[0],
          b = tw[1],
          y = 5.68;
        B.rail(a - 1.8, b + 1.8, a - 0.75, b + 1.8, y);
        B.rail(a + 0.75, b + 1.8, a + 1.8, b + 1.8, y);
        B.rail(a - 1.8, b - 1.8, a + 1.8, b - 1.8, y);
        B.rail(a - 1.8, b - 1.8, a - 1.8, b - 0.6, y);
        B.rail(a - 1.8, b + 0.6, a - 1.8, b + 1.8, y);
        B.rail(a + 1.8, b - 1.8, a + 1.8, b - 0.75, y);
        B.rail(a + 1.8, b + 0.75, a + 1.8, b + 1.8, y);
      }
      for (const s of [-0.5, 0.5])
        K.tube(
          'metal',
          [
            [tw[0] - 1.9, 6.5, tw[1] + s],
            [tw[0] - 7.5, 0.95, tw[1] + s],
          ],
          0.03,
          0xe8ecee,
          10,
          8
        );
      const slide = (pts, col) => {
        const c = new THREE.CatmullRomCurve3(
            pts.map(p => new THREE.Vector3(...p)),
            false,
            'catmullrom',
            0.5
          ),
          S = 130,
          A = 14,
          R = 0.62,
          p = [],
          ix = [],
          up = new THREE.Vector3(0, 1, 0);
        for (let i = 0; i <= S; i++) {
          const q = c.getPointAt(i / S),
            t = c.getTangentAt(i / S),
            s = new THREE.Vector3().crossVectors(t, up).normalize(),
            u = new THREE.Vector3().crossVectors(s, t).normalize();
          for (const [rr, dir] of [
            [R, 1],
            [R + 0.05, -1],
          ])
            for (let j = 0; j <= A; j++) {
              const a = (dir > 0 ? j / A : 1 - j / A) * Math.PI * 1.16 - Math.PI * 0.08;
              p.push(
                q.x - s.x * Math.cos(a) * rr - u.x * (Math.sin(a) * rr - 0.1),
                q.y - u.y * (Math.sin(a) * rr - 0.1),
                q.z - s.z * Math.cos(a) * rr - u.z * (Math.sin(a) * rr - 0.1)
              );
            }
        }
        const W = (A + 1) * 2;
        for (let i = 0; i < S; i++)
          for (let j = 0; j < W; j++) {
            const a = i * W + j,
              b = i * W + ((j + 1) % W),
              d = a + W,
              e = b + W;
            ix.push(a, d, b, b, d, e);
          }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        g.setIndex(ix);
        g.computeVertexNormals();
        K.add('gloss', g, col);
        for (let i = 1; i < 7; i++) {
          const q = c.getPointAt(i / 7);
          if (q.y > 1.4 && !(q.x > X0 && q.x < X1 && q.z > Z0 && q.z < Z1)) {
            K.cyl('metal', 0.07, 0.07, q.y - 0.6, q.x, (q.y - 0.6) / 2, q.z, 0xe8ecee, 12);
            B.obst(q.x - 0.1, q.z - 0.1, q.x + 0.1, q.z + 0.1, 3);
          }
        }
        const wp = [],
          wu = [],
          wi = [];
        for (let i = 0; i <= S; i++) {
          const q = c.getPointAt(i / S),
            t = c.getTangentAt(i / S),
            s = new THREE.Vector3().crossVectors(t, up).normalize(),
            u = new THREE.Vector3().crossVectors(s, t).normalize();
          for (const k of [-1, -0.5, 0, 0.5, 1]) {
            const d = -0.44 + k * k * 0.06;
            wp.push(q.x + s.x * k * 0.33 + u.x * d, q.y + u.y * d, q.z + s.z * k * 0.33 + u.z * d);
            wu.push(k, (i / S) * c.getLength());
          }
        }
        for (let i = 0; i < S; i++)
          for (let j = 0; j < 4; j++) {
            const a = i * 5 + j;
            wi.push(a, a + 5, a + 1, a + 1, a + 5, a + 6);
          }
        const wg = new THREE.BufferGeometry();
        wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
        wg.setAttribute('uv', new THREE.Float32BufferAttribute(wu, 2));
        wg.setIndex(wi);
        const wm2 = new THREE.Mesh(
          wg,
          new THREE.ShaderMaterial({
            side: THREE.DoubleSide,
            transparent: true,
            depthWrite: false,
            uniforms: { ...G, tB: { value: B.bub } },
            vertexShader: 'varying vec2 q; void main(){ q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
            fragmentShader:
              'uniform sampler2D tB; uniform float uTime; uniform vec3 uAmb,uSunCol; varying vec2 q; void main(){ float a=texture2D(tB,vec2(q.x*.18,q.y*.16-uTime*.75)).b, b=texture2D(tB,vec2(q.x*.4+.3,q.y*.35-uTime*1.5)).b; float f=smoothstep(.42,.72,a*.6+b*.5); gl_FragColor=vec4((uAmb+uSunCol*.2)*mix(vec3(.35,.62,.72),vec3(.9),f),(.35+.5*f)*smoothstep(1.,.8,abs(q.x))); }',
          })
        );
        B.g.add(wm2);
        B.flows.push(wm2);
        return c;
      };
      B.flows = [];
      const s1 = slide(
        [
          [-10.5, 6.0, -13.2],
          [-10.5, 5.6, -11.5],
          [-7.5, 4.8, -10.2],
          [-3, 3.9, -11.5],
          [-1.5, 3.1, -15],
          [-4.5, 2.4, -17],
          [-6.8, 1.8, -14],
          [-6.3, 1.0, -10],
          [-6.2, 0.55, -7.3],
          [-6.2, 0.45, -6.3],
        ],
        0x0b7fd0
      );
      const s2 = slide(
        [
          [-8.8, 6.0, -15],
          [-6, 5.4, -15.5],
          [1, 4.2, -16],
          [5.5, 3.2, -13.5],
          [4, 2.2, -10.8],
          [1.2, 1.2, -9.6],
          [0.4, 0.6, -7.4],
          [0.3, 0.45, -6.4],
        ],
        0xe6352b
      );
      B.jets.push(
        { x: -6.2, y: 0.32, z: -6.2, vx: 0, vy: 0.1, vz: 2.6, q: 0.1, on: true, r: 0.016, w: 0.4 },
        { x: 0.3, y: 0.32, z: -6.3, vx: 0, vy: 0.1, vz: 2.6, q: 0.1, on: true, r: 0.016, w: 0.4 }
      );
      for (const [c, x, z] of [
        [s1, -10.5, -12.7],
        [s2, -8.3, -15],
      ])
        B.items.push({
          p: new THREE.Vector3(x, 6.7, z),
          r: 2.4,
          label: 'ride the slide',
          hold: 0,
          gone: () => false,
          kind: 'ride',
          fn: () => B.ride(c),
        });
      const off = () => {
          B.jets.slice(-2).forEach(j => (j.on = false));
          B.flows.forEach(m => (m.visible = false));
          B.taskDone('slides');
        },
        so = { id: 's', col: 0x0b7fd0, mark: 'Slide valve', msg: 'The slides are off' };
      B.valve(7.6, -8.8, 0, 'shut off the slides', off, so);
      B.valve(-13.2, -12.4, 0, 'shut off the slides', off, so);
      // lifeguard chair, diving board, cabins, bar
      K.at(-16.2, 0.02, 1.5, Math.PI / 2, () => {
        for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) K.box('wood', 0.08, 1.9, 0.08, a, 0.95, b, 0xf4f1ea);
        K.box('wood', 1.2, 0.08, 1.2, 0, 1.9, 0, 0xd6b384, 1);
        K.box('gloss', 1.0, 0.1, 0.5, 0, 2.3, -0.2, 0xc4161c, 1, 0.03);
        K.box('gloss', 1.0, 0.7, 0.08, 0, 2.7, -0.5, 0xc4161c, 1, 0.03);
        for (let i = 0; i < 6; i++) K.box('wood', 0.8, 0.06, 0.22, 0, 0.3 + i * 0.3, 1.75 - i * 0.2, 0xe6d6b8);
      });
      K.box('conc', 0.9, 0.85, 0.9, -15.4, 0.44, -3.4, 0xf2efe8, 1, 0.04);
      K.box('gloss', 3.1, 0.07, 0.55, -14.2, 0.92, -3.4, 0x0b7fd0, 1, 0.02);
      for (let i = 0; i < 5; i++) {
        const x = 21.4,
          z = -5 + i * 1.75,
          c = [0xff7a2f, 0x0b7fd0, 0xffc400, 0x2f9e44, 0xe6352b][i];
        K.box('paint', 1.5, 2.2, 1.6, x, 1.12, z, 0xf5f3ec, 1);
        K.nc = true;
        K.box('paint', 0.04, 1.8, 0.8, x - 0.76, 1.05, z, c);
        K.box('metal', 0.05, 0.12, 0.04, x - 0.79, 1.05, z + 0.3, 0xdddddd);
        K.box('paint', 1.8, 0.1, 1.8, x, 2.27, z, c);
        K.nc = false;
      }
      B.obst(20.65, -5.85, 22.15, 2.85, 2.2);
      K.box('wood', 4, 1.1, 0.7, 17, 0.57, 10.6, 0xb98a55, 1);
      K.box('conc', 4.2, 0.06, 0.9, 17, 1.14, 10.6, 0xf2efe8, 1);
      for (const a of [-1.9, 1.9]) K.cyl('wood', 0.06, 0.06, 2.7, 17 + a, 1.35, 11.4, 0xb98a55);
      for (const a of [-1.9, 1.9]) K.cyl('wood', 0.06, 0.06, 2.7, 17 + a, 1.35, 10.2, 0xb98a55);
      K.box('cloth', 4.6, 0.08, 2.2, 17, 2.75, 10.8, 0xff7a2f, 1);
      B.sign('BAR', 17, 2.55, 9.69, Math.PI, 1.5, 0.36, '#fff', '#e6352b');
      for (let i = 0; i < 4; i++) {
        K.cyl('metal', 0.03, 0.03, 0.7, 15.6 + i * 0.95, 0.37, 9.7, 0xd4d9dc);
        K.cyl('gloss', 0.19, 0.19, 0.07, 15.6 + i * 0.95, 0.75, 9.7, 0xe6352b, 24);
      }
      B.tasks.push({ id: 'slides', t: 'Shut off the water in the slides' });
      const lng = (x, z) => {
        const y = 0.02;
        K.box('paint', 0.7, 0.05, 1.9, x, y + 0.3, z, 0xf5f5f2, 1, 0.02);
        K.add('cloth', new THREE.BoxGeometry(0.64, 0.06, 0.75), 0x1f86c4, x, y + 0.55, z - 0.72, 0.7);
        K.box('cloth', 0.64, 0.06, 1.2, x, y + 0.35, z + 0.3, 0x1f86c4, 1, 0.02);
        for (const a of [-0.28, 0.28]) for (const b of [-0.8, 0.8]) K.box('metal', 0.04, 0.3, 0.04, x + a, y + 0.15, z + b, 0xdddddd);
        B.obst(x - 0.35, z - 0.95, x + 0.35, z + 0.95, 0.38);
      };
      for (let i = 0; i < 6; i++) lng(-13 + i * 3, 10.6);
      const par = (x, z, c) => {
        K.cyl('metal', 0.03, 0.03, 2.5, x, 1.25, z, 0xf0f0f0, 12);
        const g = new THREE.ConeGeometry(1.45, 0.55, 8, 1, true);
        K.add('cloth', g, c, x, 2.5, z);
        mats().cloth.side = THREE.DoubleSide;
      };
      par(-11.5, 10.8, 0xff7a2f);
      par(-5.5, 10.8, 0xffffff);
      par(0.5, 10.8, 0xff7a2f);
      par(17, 3, 0xffffff);
      K.cyl('gloss', 0.55, 0.7, 0.25, 14, -0.35, -4, 0xffb400, 30);
      K.cyl('gloss', 0.12, 0.12, 2.2, 14, 0.7, -4, 0x0b7fd0, 20);
      K.add('gloss', new THREE.SphereGeometry(1.2, 32, 12, 0, 6.283, 0, 1.2), 0xe6352b, 14, 1.15, -4);
      B.obst(13.5, -4.5, 14.5, -3.5, 0.4);
      K.box('plaster', 16, 4.4, 5, 13, 2.2, 23.6, 0xeef4f5, 3);
      K.box('plaster', 16.6, 0.5, 5.6, 13, 4.5, 23.6, 0x0b7fd0, 3);
      for (let i = 0; i < 6; i++) K.box('glass', 1.9, 2.4, 0.1, 6.5 + i * 2.6, 1.7, 21.08, 0x2c4650);
      B.obst(5, 21.1, 21, 25.6, 4);
      B.people = [
        [
          -6,
          9.2,
          {
            path: [
              [-19, 9.1],
              [6, 9.1],
            ],
          },
        ],
        [
          2,
          12.6,
          {
            path: [
              [-20, 12.4],
              [15, 12.6],
            ],
          },
        ],
        [
          7.4,
          -3,
          {
            path: [
              [7.3, -8],
              [7.3, 8],
            ],
          },
        ],
        [
          16,
          8,
          {
            path: [
              [10, 7],
              [19, 8],
            ],
          },
        ],
        [
          -17.6,
          -4,
          {
            path: [
              [-17.8, -9],
              [-17.8, 8],
            ],
          },
        ],
        [
          11,
          9.4,
          {
            kid: true,
            path: [
              [8, 9],
              [14, 9],
            ],
          },
        ],
      ];
      for (const [x, z, h, l] of [
        [-18, -12, 5, 0.8],
        [-18.5, 6, 4.5, 0.7],
        [9.5, 8.5, 4.6, -0.7],
        [19.8, -10.5, 5.2, -0.8],
        [20, 7, 4.4, -0.6],
        [-21, -3, 5.4, 0.6],
      ]) {
        palm(K, x, 0, z, h, l);
        B.obst(x - 0.15, z - 0.15, x + 0.15, z + 0.15, 3);
      }
      B.sewer(9, 12.6);
      B.plane(0.1, MAT.grass);
      B.hills();
      B.forest(56, 38, 85, 0.1);
      for (const [k, x, z] of [
        ['ring', -3, 2],
        ['ball', 1, -3],
        ['duck', -8, 4],
        ['ring', -10, -2],
        ['ball', 13, -2],
        ['mat', 2, 4],
      ])
        B.floaters.push([k, x, z]);
    },
  },
  {
    id: 'miasto',
    name: 'Riverside town',
    sub: 'The river broke the levee',
    reward: 1500,
    goal: 0.07,
    time: 'storm',
    limit: 600,
    n0: 1,
    abs: [0.8, 0.5, 0.5],
    sc: [0.14, 0.16, 0.13],
    spawn: [6, 7.5, 0.5],
    intro: 'The river broke the levee and flooded the street. Fill the gap with soil and sandbags first, then unclog the drains and pump.',
    build(B) {
      const K = B.K,
        D = [
          [-14, 2.4],
          [-3, 2.4],
          [8, 2.4],
          [18, 2.4],
        ];
      B.field((x, z) => {
        const c = -20.6 + Math.sin(x * 0.12) * 0.5;
        if (z < -16) {
          const d = Math.abs(z - c);
          const bed = -1.9 + noise(x, z, 4) * 0.4;
          const y = lerp(bed, 0.85, smooth(3.4, 5.2, d));
          return [z < c ? Math.max(y, bed) : y, y > 0.3 ? MAT.grass : MAT.sand];
        }
        if (z < -11.6) {
          const br = smooth(3.0, 1.9, Math.abs(x + 2)),
            crest = 0.85 * smooth(-11.6, -13.4, z) + 0.08;
          return [lerp(crest, -0.12 + noise(x, z, 2) * 0.14, br), br > 0.3 ? MAT.dirt : MAT.grass];
        }
        const pile = 1.5 * Math.exp(-((x - 5.5) ** 2 / 3 + (z + 9) ** 2 / 1.7));
        if (z < -4.6) return [0.05 + noise(x, z, 5) * 0.16 + pile, pile > 0.1 || Math.hypot(x + 2, z + 11) < 2.6 ? MAT.dirt : MAT.grass];
        if (z < -2.6 || (z > 5 && z < 7)) return [-0.02, MAT.paver];
        if (z <= 5) {
          let d = 9;
          for (const q of D) d = Math.min(d, Math.hypot(x - q[0], (z - q[1]) * 0.8));
          return [-0.36 + Math.min(d, 6) * 0.026, MAT.asphalt];
        }
        return [0.1 + noise(x, z, 6) * 0.12, MAT.grass];
      });
      B.water(-25.6, -25.6, 25.6, -11.8, 0.36);
      B.water(-25.6, -12, 25.6, 25.6, 0.2);
      B.mask(0, -25.6, -9.5, 25.6, 25.6);
      B.mask(1, -25.6, -25.6, -24.4, -15.6);
      B.mask(2, 24.4, -25.6, 25.6, -15.6);
      B.flow.srcLevel = 0.42;
      B.flow.sinkLevel = 0.3;
      for (const d of D) B.drain(d[0], d[1], 1.6, 0.4);
      B.sewer(1.5, 6.1);
      for (const [x, z] of [
        [-9, 6.1],
        [5, 0.4],
        [16.5, 6],
        [-18.5, 6.1],
        [20, -3],
      ])
        B.leak(x, z, { q: 0.13 });
      B.stash(-23.8, B.y(-23.8, 9), 9, 200);
      for (const [t, x, y, w, c] of [
        [tr('BAKERY'), -19, 2.62, 3.4, '#8a4b1c'],
        [tr('PHARMACY'), 3.6, 2.62, 2.8, '#17803a'],
        [tr('BOOKSHOP'), 15.4, 2.62, 3.6, '#1f4f8f'],
      ])
        B.sign(t, x, y, 8.72, Math.PI, w, 0.42, c);
      for (const x of [-15.4, -5, 6, 19]) {
        B.bench(x, 6.4, Math.PI);
        B.bin(x + 1.3, 6.4);
      }
      B.K.at(-1.8, -0.02, -3.4, 0, () => {
        const K = B.K;
        for (const a of [-1.8, 1.8]) for (const b of [-0.5, 0.4]) K.cyl('metal', 0.04, 0.04, 2.3, a, 1.15, b, 0x4a5054);
        K.box('paint', 4, 0.08, 1.3, 0, 2.34, -0.05, 0x1f4f8f);
        K.box('pane', 3.6, 1.7, 0.02, 0, 1.2, -0.5, 0xbfe0ea);
        K.box('wood', 2.6, 0.06, 0.35, 0, 0.5, -0.28, 0xc79257, 1);
      });
      const C = [0xe9d3a8, 0xc9d6cf, 0xe6b9a0, 0xd9dcd6, 0xcdbfa6],
        Rf = [0xffffff, 0x9aa5ad, 0xffffff];
      [
        [-19, 12.5, 9, 7.5, 5.7, 0, 0],
        [-8, 12.6, 10, 7.5, 2.9, 1, 1],
        [3.6, 12.8, 9, 7.5, 5.7, 2, 0],
        [15.4, 12.6, 10, 7.5, 5.7, 3, 1],
      ].forEach(([x, z, w, d, h, c, rf], i) => B.house(x, z, w, d, h, Math.PI, C[c], Rf[rf], i === 2));
      for (const [x, z, w] of [
        [-20, 31, 10],
        [-6, 32, 12],
        [9, 31, 10],
        [23, 32, 11],
        [36, 14, 10],
        [-37, 12, 10],
        [36, 0, 9],
        [-37, -2, 9],
      ])
        house(
          K,
          w,
          8,
          5.7,
          x,
          0.1,
          z,
          Math.abs(x) > 30 ? (-Math.sign(x) * Math.PI) / 2 : Math.PI,
          C[(rnd() * 5) | 0],
          Rf[(rnd() * 3) | 0],
          rnd() < 0.3
        );
      for (let i = -12; i < 12; i++) if (i % 2 === 0) B.line(i * 2, 1.2, i * 2 + 2.4, 1.2, 0.13);
      B.car(-17, -1.4, 0.02, CARS[1]);
      B.car(-7, -1.35, Math.PI, CARS[2]);
      B.car(12.5, -1.4, 0.03, CARS[0]);
      B.car(2.4, 3.8, Math.PI + 0.3, CARS[6]);
      for (const x of [-20, -9, 2, 13, 23]) {
        lampPost(K, x, -0.02, -3.4, -Math.PI / 2);
        B.obst(x - 0.1, -3.5, x + 0.1, -3.3, 3);
      }
      for (const [x, z, h] of [
        [-21, -7.5, 7],
        [-13, -8, 6.5],
        [13, -8, 7],
        [21, -7, 7.5],
        [-13.5, 8, 5.5],
        [9.4, 9, 5],
      ])
        B.tree(x, z, h, 1);
      for (let i = 0; i < 12; i++) {
        const x = -23 + i * 4.1,
          z = 7.9;
        bush(K, x, B.y(x, z), z, 0.55);
      }
      for (const [x, z, r] of [
        [-3.8, -7.4, 0.3],
        [-0.4, -7.2, -0.4],
      ]) {
        K.at(x, B.y(x, z), z, r, () => {
          K.box('wood', 1.7, 0.22, 0.05, 0, 0.85, 0, 0xffffff);
          for (let i = -3; i <= 3; i++) K.box('paint', 0.14, 0.225, 0.055, i * 0.25, 0.85, 0, 0xc21a12);
          for (const s of [-1, 1]) K.box('wood', 0.06, 1, 0.06, s * 0.65, 0.5, 0, 0xbb8a55);
        });
      }
      B.plane(0.08, MAT.grass);
      B.hills();
      B.forest(50, 46, 95, 0.1, (x, z) => z > -30 && z < 26 && Math.abs(x) < 45);
      B.bags = 14;
      B.dam = { x0: -8, x1: 6, z0: -17.5, z1: -8, y: 0.4, from: [-2, -19], to: [-2, -8.2] };
      B.damMark = [[-2, 0.9, -12.6, 'Gap in the levee']];
      B.people = [
        [12.5, -1.4, { stuck: true }],
        [2.4, 3.8, { stuck: true }],
        [-1.4, -3.4, { stuck: true, y: 0.5 }],
        [
          21,
          9,
          {
            path: [
              [22, 8],
              [22, 14],
            ],
          },
        ],
      ];
      B.tasks.push({ id: 'dam', t: 'Block the gap in the levee' });
      for (const [k, x, z] of [
        ['tire', -11, 3],
        ['bag', 5, 1],
        ['box', -4, 0],
        ['barrel', 10, 3],
        ['bag', 16, 0],
        ['chair', -14, 6],
        ['log', -2, -6],
      ])
        B.floaters.push([k, x, z]);
    },
  },
  {
    id: 'rzeka',
    name: 'River',
    sub: 'Build a dam out of soil',
    reward: 1200,
    goal: 0.12,
    time: 'sunset',
    limit: 540,
    n0: 0,
    abs: [0.7, 0.36, 0.36],
    sc: [0.075, 0.095, 0.07],
    spawn: [-1, 6.4, 0.25],
    intro: 'The river floods the camp below. Dig, carry the soil and block the river bed at its narrowest point.',
    build(B) {
      const K = B.K,
        cz = x => Math.sin(x * 0.16) * 3.2 - 1.5;
      B.field((x, z) => {
        const d = Math.abs(z - cz(x)),
          nar = Math.exp(-((x + 5) ** 2) / 14),
          w = 2.6 - 1.15 * nar,
          camp = smooth(5.5, 9, x) * smooth(9.5, 5, Math.abs(z - 4));
        const bed = -1.05 - 0.018 * (x + 25) + noise(x, z, 3) * 0.25;
        const bank = 0.42 - 0.012 * (x + 25) + noise(x, z, 7) * 0.7 + 0.5 * smooth(9, 24, d) * (1 + noise(x, z, 11, 9) * 2.4) + nar * 0.28;
        let y = lerp(bed, bank, smooth(w * 0.62, w * 1.55, d));
        y = lerp(y, Math.min(y, -0.62), camp * smooth(w * 1.2, w * 1.6, d));
        return [y, y < -0.35 && camp < 0.4 ? MAT.sand : camp > 0.55 && Math.hypot(x - 14, z - 5) < 3.2 ? MAT.dirt : MAT.grass];
      });
      B.each((x, z, k) => {
        const g = B.flow.ground[k],
          y = lerp(-0.12, -0.42, smooth(-8, 10, x));
        if (g < y && (Math.abs(z - cz(x)) < 4 || (x > 3 && Math.abs(z - 4) < 11))) B.lv[k] = y;
      });
      B.mask(0, 1.5, -25.6, 23.5, 25.6);
      B.mask(1, -25.6, cz(-25) - 4, -24.4, cz(-25) + 4);
      B.mask(2, 24.2, cz(25) - 5, 25.6, cz(25) + 5);
      B.flow.srcLevel = -0.1;
      B.flow.sinkLevel = -1.55;
      const tent = (x, z, ry, c) => {
        const y = B.y(x, z);
        K.at(x, y, z, ry, () => {
          const s = new THREE.Shape();
          s.moveTo(-1.1, 0);
          s.quadraticCurveTo(-0.5, 0.85, 0, 1.45);
          s.quadraticCurveTo(0.5, 0.85, 1.1, 0);
          s.closePath();
          K.add('cloth', new THREE.ExtrudeGeometry(s, { depth: 2.4, bevelEnabled: false, steps: 1 }), c, 0, 0, -1.2);
          const f = new THREE.Shape();
          f.moveTo(-0.42, 0);
          f.lineTo(0, 1.15);
          f.lineTo(0.42, 0);
          K.add('cloth', new THREE.ShapeGeometry(f), 0x1a1c1e, 0, 0.01, 1.215);
          K.cyl('metal', 0.015, 0.015, 1.5, 0, 0.75, 1.24, 0xcccccc, 8);
          K.solid(1.5, 1.2, 2.3, 0, 0.6, 0);
        });
      };
      tent(12, 8.4, -2.6, 0xd9682a);
      tent(16.4, 7.6, 2.5, 0x2e7f6f);
      tent(17.6, 3.4, 1.4, 0x3a5f9e);
      {
        const y = B.y(14, 5);
        for (let i = 0; i < 10; i++) {
          const a = i * 0.628;
          K.add('conc', new THREE.IcosahedronGeometry(0.16, 1), 0x8a867e, 14 + Math.cos(a) * 0.55, y + 0.05, 5 + Math.sin(a) * 0.55);
        }
        for (let i = 0; i < 4; i++) K.cyl('bark', 0.05, 0.06, 0.8, 14, y + 0.14, 5, 0xffffff, 8, 1.35, i * 0.8);
        for (const [a, b, r] of [
          [12.4, 4.6, 0.3],
          [14.4, 3.3, 1.5],
          [15.6, 5.4, 0.2],
        ])
          K.at(a, B.y(a, b), b, r, () => K.cyl('bark', 0.2, 0.22, 1.5, 0, 0.2, 0, 0xffffff, 14, Math.PI / 2));
      }
      for (let i = 0; i < 26; i++) {
        const x = -23 + rnd() * 46,
          z = -23 + rnd() * 46;
        if (Math.abs(z - cz(x)) < 5.5 || (x > 4 && Math.abs(z - 4) < 9) || Math.hypot(x + 1, z - 6.4) < 5) continue;
        B.tree(x, z, 6 + rnd() * 4, 0.8);
      }
      for (let i = 0; i < 34; i++) {
        const x = -24 + rnd() * 48,
          d = (rnd() < 0.5 ? -1 : 1) * (2.6 + rnd() * 1.8),
          z = cz(x) + d,
          s = 0.2 + rnd() * 0.5,
          g = new THREE.IcosahedronGeometry(s, 2),
          p = g.attributes.position;
        for (let j = 0; j < p.count; j++) {
          const n = 0.75 + 0.5 * fb((p.getX(j) / s) * 1.4 + 9 + i, (p.getY(j) / s) * 1.4 + p.getZ(j) / s + 9, 9973, 3, 3);
          p.setXYZ(j, p.getX(j) * n * 1.2, p.getY(j) * n * 0.7, p.getZ(j) * n);
        }
        g.computeVertexNormals();
        K.add('conc', g, 0x9a958b, x, B.y(x, z) + s * 0.1, z, 0, rnd() * 6);
        K.solid(s * 1.6, s * 1.1, s * 1.4, x, B.y(x, z) + s * 0.1, z);
      }
      B.plane(0.35, MAT.grass);
      B.hills(0.3);
      B.forest(90, 30, 80, 0.35, (x, z) => Math.abs(z - cz(x)) < 6);
      B.dam = { x0: -13, x1: 5, z0: -14, z1: 12, y: -0.14, from: [-14.5, cz(-14.5)], to: [4.6, cz(4.6)], river: true };
      B.damMark = [[-5, 0.3, cz(-5), 'Build the dam here']];
      B.stash(-21, B.y(-21, 14), 14, 180);
      B.people = [
        [14.6, 6.4, {}],
        [12.6, 5.6, {}],
        [
          18,
          6,
          {
            path: [
              [17, 6],
              [11, 9.6],
            ],
          },
        ],
        [16, 2.6, { kid: true }],
      ];
      B.bags = 8;
      B.tasks.push({ id: 'dam', t: 'Block the river with a dam' });
      for (const [k, x, z] of [
        ['log', -10, cz(-10)],
        ['barrel', 12, 2],
        ['box', 15, 6],
        ['ball', 10, 5],
      ])
        B.floaters.push([k, x, z]);
    },
  },
  CASTLE,
  DOWNTOWN,
  GARAGE,
  METRO,
  SHIP,
  ZAPORA,
  DEEP,
  VALLEY,
  TSUNAMI,
  LINE,
  TENMIN,
  LAKE_,
  {
    id: 'pole',
    name: 'Water sandbox',
    sub: 'No tasks, everything unlocked',
    free: true,
    time: 'day',
    abs: [0.55, 0.22, 0.2],
    sc: [0.035, 0.062, 0.058],
    spawn: [3, 13, 0.2],
    intro: 'Create water, cars, boats and people with the tablet (Q). Dig canals, build dams, make a tsunami.',
    build(B) {
      const K = B.K;
      B.field((x, z) => {
        const h = 2.3 * Math.exp(-((x + 9) ** 2 + (z + 8) ** 2) / 95),
          l = Math.hypot(x + 9, z + 8),
          y = 0.1 + noise(x, z, 8) * 0.8 + h - 1.5 * smooth(5.2, 3.2, l) - 1.3 * Math.exp(-((x - 11) ** 2 + (z - 6) ** 2) / 22);
        return [y, l < 5 ? MAT.sand : y < -0.4 ? MAT.sand : noise(x, z, 4, 7) > 0.2 ? MAT.dirt : MAT.grass];
      });
      B.each((x, z, k) => {
        if (Math.hypot(x + 9, z + 8) < 5.4 && B.flow.ground[k] < 1.62) B.lv[k] = 1.62;
      });
      for (const [x, z, h] of [
        [-20, 10, 7],
        [-14, 18, 8],
        [20, -14, 7],
        [6, -20, 8],
        [21, 16, 6.5],
        [-22, -18, 8],
      ])
        B.tree(x, z, h, 1);
      B.plane(0.15, MAT.grass);
      B.hills();
      B.forest(80, 32, 85, 0.15);
      B.bags = 999;
      B.cars = [
        ['suv', 8, 14, 2.6, {}],
        ['amphi', -2, 16, 0.6, { col: 0xf0a500 }],
        ['jet', -9, -8, 0.4, {}],
      ];
      B.people = [
        [
          6,
          17,
          {
            path: [
              [0, 18],
              [14, 16],
            ],
          },
        ],
        [
          14,
          14,
          {
            path: [
              [0, 18],
              [14, 16],
            ],
          },
        ],
        [-14, 10, { kid: true }],
      ];
      for (const [k, x, z] of [
        ['duck', -9, -8],
        ['ball', -8, -6],
        ['barrel', 5, 5],
        ['log', 8, 8],
        ['ring', -10, -9],
      ])
        B.floaters.push([k, x, z]);
    },
  },
];
