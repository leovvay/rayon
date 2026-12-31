// Все квартиры подъезда, кроме своей: по четыре на этаже. Комнаты и мебель собираются в тот миг, когда открыли дверь,
// и убираются из памяти, когда ушёл. Планировка по окнам дома, а жильцы, обои и вещи у каждой квартиры свои.
import * as THREE from 'three';
import { HOME } from '../core/config.js';
import { rng } from '../core/utils.js';
import { N } from './daytime.js';
import { TENANTS } from './tenants.js';
import { ITEMS } from './furniture.js';

const H = 2.62, Zf = -0.3, Zb = -7, Zc = -5.75, Zk = -3.6, BACK = -14.2;
// рисунок поверхности: номер читает шейдер
export const K = {
  plain: 0,
  stripe: 1,
  damask: 2,
  flower: 3,
  disco: 4,
  tile: 5,
  plank: 6,
  parquet: 7,
  raw: 8,
  brick: 9,
  cloth: 10,
  tv: 11,
  lamp: 12,
  gloss: 13,
  rug: 14,
  leaf: 15,
  poster: 16,
  led: 17,
  code: 18,
  icon: 19,
};
const SQUARE = new Set([K.tv, K.rug, K.poster, K.code, K.icon]); // этим нужны координаты от края до края

// ── сборщик: всё летит в один список треугольников ──
const FACES = [
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
  [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
  [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
];
const TRI = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]],
  v = new THREE.Vector3(),
  n = new THREE.Vector3(),
  col = new THREE.Color(),
  m0 = new THREE.Matrix4(),
  eu = new THREE.Euler();
export class Kit {
  constructor() {
    this.P = [];
    this.N = [];
    this.C = [];
    this.Q = [];
    this.m = new THREE.Matrix4();
    this.room = 0;
  }
  put(x, y, z, nx, ny, nz, c, k, a, b) {
    v.set(x, y, z).applyMatrix4(this.m);
    n.set(nx, ny, nz).transformDirection(this.m);
    this.P.push(v.x, v.y, v.z);
    this.N.push(n.x, n.y, n.z);
    this.C.push(c.r, c.g, c.b);
    this.Q.push(k, this.room, a, b);
  }
  // коробка: размеры, середина, цвет, рисунок, поворот
  box(w, h, d, x, y, z, c, k = 0, rx = 0, ry = 0, rz = 0) {
    const S = [w / 2, h / 2, d / 2], turn = rx || ry || rz, sq = SQUARE.has(k);
    if (turn) m0.makeRotationFromEuler(eu.set(rx, ry, rz, 'YXZ'));
    col.set(c);
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    for (const [f, a, b] of FACES) {
      const la = Math.abs(a[0]) * S[0] + Math.abs(a[1]) * S[1] + Math.abs(a[2]) * S[2],
        lb = Math.abs(b[0]) * S[0] + Math.abs(b[1]) * S[1] + Math.abs(b[2]) * S[2];
      for (const [s, t] of TRI) {
        p.set(...[0, 1, 2].map((i) => (f[i] + a[i] * s + b[i] * t) * S[i]));
        q.set(...f);
        if (turn) {
          p.applyMatrix4(m0);
          q.applyMatrix4(m0);
        }
        this.put(p.x + x, p.y + y, p.z + z, q.x, q.y, q.z, col, k, sq ? s : s * la, sq ? t : t * lb);
      }
    }
  }
  // круглое: r0 внизу, r1 вверху
  cyl(r0, r1, h, x, y, z, c, k = 0, seg = 12, rx = 0, rz = 0) {
    col.set(c);
    const turn = rx || rz, p = new THREE.Vector3(), q = new THREE.Vector3();
    if (turn) m0.makeRotationFromEuler(eu.set(rx, 0, rz));
    const e = (a, r, yy, nx, ny, nz) => {
      p.set(Math.sin(a) * r, yy, Math.cos(a) * r);
      q.set(nx, ny, nz);
      if (turn) {
        p.applyMatrix4(m0);
        q.applyMatrix4(m0);
      }
      this.put(p.x + x, p.y + y, p.z + z, q.x, q.y, q.z, col, k, a * Math.max(r0, r1), yy);
    };
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * 6.2832, b = ((i + 1) / seg) * 6.2832;
      for (
        const [t, r, yy] of [[a, r0, -h / 2], [b, r0, -h / 2], [b, r1, h / 2], [a, r0, -h / 2], [b, r1, h / 2], [
          a,
          r1,
          h / 2,
        ]]
      ) e(t, r, yy, Math.sin(t), 0, Math.cos(t));
      if (r1 > 0.004) { for (const [t, r] of [[a, r1], [b, r1], [0, 0]]) e(t, r, h / 2, 0, 1, 0); }
      if (r0 > 0.004) { for (const [t, r] of [[b, r0], [a, r0], [0, 0]]) e(t, r, -h / 2, 0, -1, 0); }
    }
  }
  // шар, приплюснутый по вкусу
  ball(r, x, y, z, c, k = 0, sx = 1, sy = 1, sz = 1, seg = 9) {
    col.set(c);
    const at = (i, j) => {
      const a = (i / seg) * 6.2832, b = (j / (seg - 3)) * Math.PI;
      return [Math.sin(b) * Math.sin(a), Math.cos(b), Math.sin(b) * Math.cos(a)];
    };
    for (let j = 0; j < seg - 3; j++) {
      for (let i = 0; i < seg; i++) {
        for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
          const [X, Y, Z] = at(i + a, j + b);
          this.put(x + X * r * sx, y + Y * r * sy, z + Z * r * sz, X / sx, Y / sy, Z / sz, col, k, (i + a) * r, Y * r);
        }
      }
    }
  }
  // кусок стены, пола или потолка: угол, две стороны
  quad(o, a, b, nn, c, k, u0 = 0, v0 = 0) {
    col.set(c);
    const la = Math.hypot(...a), lb = Math.hypot(...b);
    if (la < 0.005 || lb < 0.005) return;
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      this.put(...[0, 1, 2].map((i) => o[i] + a[i] * s + b[i] * t), ...nn, col, k, u0 + s * la, v0 + t * lb);
    }
  }
  geometry(q) {
    const { P, N: M } = this;
    if (q < 0) { // левая половина дома: зеркально, и треугольники выворачиваем обратно
      for (let i = 0; i < P.length; i += 9) {
        for (const A of [P, M]) {
          A[i] *= -1;
          A[i + 3] *= -1;
          A[i + 6] *= -1;
          for (let k = 0; k < 3; k++) [A[i + 3 + k], A[i + 6 + k]] = [A[i + 6 + k], A[i + 3 + k]];
        }
        const j = i / 3;
        for (let k = 0; k < 3; k++) [this.C[i + 3 + k], this.C[i + 6 + k]] = [this.C[i + 6 + k], this.C[i + 3 + k]];
        for (let k = 0; k < 4; k++) {
          const a = j * 4 + 4 + k, b = j * 4 + 8 + k;
          [this.Q[a], this.Q[b]] = [this.Q[b], this.Q[a]];
        }
      }
    }
    const g = new THREE.BufferGeometry(), f = (A, s) => new THREE.BufferAttribute(new Float32Array(A), s);
    g.setAttribute('position', f(P, 3));
    g.setAttribute('normal', f(M, 3));
    g.setAttribute('color', f(this.C, 3));
    g.setAttribute('q', f(this.Q, 4));
    return g;
  }
}

export const vertexShader = `attribute vec4 q; varying vec3 p, n, c, e; varying vec4 o;
  void main() { p = position; n = normal; c = color; o = q; vec4 mv = relV(modelMatrix * vec4(position, 1.));
    e = transpose(mat3(viewMatrix * modelMatrix)) * -mv.xyz; gl_Position = projectionMatrix * mv; }`;
export const fragmentShader =
  `varying vec3 p, n, c, e; varying vec4 o; uniform sampler2D tN; uniform vec3 uSky; uniform float uT, uF;
  uniform vec4 uW[4], uL[4]; uniform vec3 uC[4];
  float h1(vec2 a) { return fract(sin(dot(a, vec2(12.99, 78.23))) * 43758.5); }
  void main() {
    int K = int(o.x + .5), R = int(o.y + .5); vec2 u = o.zw; vec3 k = c; vec3 nn = normalize(n); float gl = 0.;
    vec3 an = abs(nn); vec2 w = an.y > .6 ? p.xz : an.x > an.z ? p.zy : p.xy;
    float g1 = texture2D(tN, w * .45).g, g2 = texture2D(tN, w * 2.6).b;
    if (K == 1) { float s = abs(fract(u.x / .16) - .5); k *= mix(.84, 1.06, smoothstep(.22, .25, s)); k *= 1. - .25 * smoothstep(.03, .01, abs(s - .29)); }
    else if (K == 2 || K == 3) {
      vec2 g = u / (K == 2 ? .34 : .2); g.x += .5 * mod(floor(g.y), 2.); vec2 id = floor(g), f = fract(g) - .5; float a = atan(f.y, f.x), r = length(f);
      float b = K == 2 ? r - .3 * (.62 + .38 * abs(cos(a * 2.))) : r - .2 * (.7 + .3 * cos(a * 5.));
      k = mix(k, K == 2 ? c * 1.28 : mix(c, vec3(.55, .16, .14), .55), smoothstep(.02, -.02, b));
      k = mix(k, c * .8, smoothstep(.02, 0., abs(b + .07)) * .7);
      if (K == 3) k = mix(k, vec3(.18, .28, .13), .5 * smoothstep(.03, 0., abs(f.x + f.y * .4) - .01) * step(r, .42) * step(.2, r));
    } else if (K == 4) { vec2 f = fract(u / .42) - .5; float r = length(f); k = mix(k, c * vec3(1.25, .8, .5), step(.18, r) * step(r, .3)); k = mix(k, c * .55, step(r, .1)); k = mix(k, c * 1.25, step(.38, r) * step(r, .44)); }
    else if (K == 5) { vec2 g = u / .152, f = abs(fract(g) - .5); k *= .93 + .14 * h1(floor(g)); k = mix(k, vec3(.42, .4, .36), smoothstep(.475, .488, max(f.x, f.y))); gl = .5; }
    else if (K == 6) { float r = floor(u.y / .19); float x = u.x / 1.25 + h1(vec2(r, 3.)); k *= .82 + .3 * h1(vec2(floor(x), r)); k *= .86 + .26 * texture2D(tN, vec2(u.x * .35, u.y * 5.)).g; k *= 1. - .5 * max(smoothstep(.485, .5, abs(fract(u.y / .19) - .5)), smoothstep(.496, .5, abs(fract(x) - .5))); gl = .35; }
    else if (K == 7) { vec2 g = u / .36; vec2 id = floor(g); vec2 f = fract(g); if (mod(id.x + id.y, 2.) > .5) f = f.yx; float s = f.x * 5.; k *= .8 + .34 * h1(id * 7. + floor(s)); k *= .88 + .2 * texture2D(tN, f * vec2(3., .5) + id * .37).g; k *= 1. - .45 * max(smoothstep(.44, .5, abs(fract(s) - .5)), smoothstep(.485, .5, abs(f.y - .5))); gl = .28; }
    else if (K == 8) { k *= .55 + .6 * g1 * .8 + .3 * g2; k *= 1. - .3 * smoothstep(.012, .0, abs(fract(w.y / 1.31) - .5) * 1.31); }
    else if (K == 9) { vec2 g = u / vec2(.26, .075); g.x += .5 * mod(floor(g.y), 2.); vec2 f = abs(fract(g) - .5); k *= .75 + .5 * h1(floor(g)); k = mix(k, vec3(.4, .38, .34), max(smoothstep(.46, .49, f.x), smoothstep(.4, .46, f.y))); }
    else if (K == 10) k *= .72 + .3 * texture2D(tN, u * 9.).r + .26 * g2;
    else if (K == 13) gl = .9;
    else if (K == 14) {
      vec2 a = abs(u); float b = max(a.x, a.y * .98); vec3 c2 = c * vec3(1.9, 2.1, 1.7) + .05, c3 = c * .28;
      if (b > .93) k = c2 * .8; else if (b > .88) k = c3; else if (b > .7) { float s = fract((a.x > a.y ? u.y : u.x) * 7.) - .5; k = length(vec2(s, (b - .79) * 5.)) < .32 ? c2 : c * .8; }
      else if (b > .66) k = c3; else { float r = length(u * vec2(1., 1.1)); float t = atan(u.y, u.x); float q = r - .5 - .05 * cos(t * 12.); k = q < 0. ? (q > -.05 ? c2 : r < .2 ? c2 * .8 : r < .25 ? c3 : c * 1.25) : h1(floor(u * 26.)) > .78 ? c2 : c * .7; }
      k *= .75 + .35 * texture2D(tN, w * 11.).r;
    } else if (K == 15) k *= .6 + .7 * h1(floor(w * 40.)) * .5 + .35 * g2;
    else if (K == 16) { vec2 a = abs(u); float s = h1(c.rg * 31. + c.b); if (max(a.x, a.y) > .94) k = vec3(.75); else if (s < .33) { float r = length(u - vec2(0., .2)); k = r < .45 ? c * .25 : c; if (u.y < -.55 && a.x < .7 && fract(u.x * 5.) > .25) k = vec3(.8); } else if (s < .66) { k = mix(c, c.gbr * .7, step(0., u.x * .7 + u.y)); if (a.y < .16) k = vec3(.08); } else { k = c * (.4 + .6 * step(.5, fract((u.x + u.y) * 3.))); if (length(u) < .38) k = vec3(.78, .74, .66); } }
    else if (K == 19) { float r = length(u - vec2(0., .22)); k = vec3(.42, .29, .08); if (r < .42) k = vec3(.75, .55, .16); if (r < .24) k = vec3(.4, .23, .14); if (u.y < -.1 && abs(u.x) < .5 - u.y * -.1) k = c; if (max(abs(u.x), abs(u.y)) > .86) k = vec3(.32, .2, .08); }
    if (K == 11) { float s = floor(uT * .4), z = h1(vec2(s, 2.)); vec2 g = floor(u * vec2(5., 3.) + z * 4.); vec3 t = .35 + .65 * cos(6.28 * (z + vec3(.0, .33, .6)) + h1(g + s) * 2.); if (nn.z * 0. + length(u - vec2(z - .5, -.2)) < .4) t *= vec3(.95, .7, .55); gl_FragColor = vec4(t * (.85 + .15 * sin(u.y * 190. + uT * 30.)) * .8, 1.); return; }
    if (K == 18) { float l = floor(u.y * 13.), z = h1(vec2(l, floor(uT * .5 + l * .2))); float t = step(abs(fract(u.y * 13.) - .5), .28) * step(u.x + 1., z * 1.7) * step(-.9, u.x) * step(.3, fract(u.x * 9. + z * 5.)); gl_FragColor = vec4(mix(vec3(.02, .03, .05), mix(vec3(.2, .9, .4), vec3(.3, .6, 1.), z), t), 1.); return; }
    if (K == 17) { gl_FragColor = vec4((.55 + .45 * cos(uT * .7 + u.x * 2. + vec3(0., 2.1, 4.2))) * 1.6, 1.); return; }
    vec4 W = uW[R], L = uL[R]; vec3 C = uC[R];
    if (K == 12) { gl_FragColor = vec4(L.w > .01 || c.r < .5 ? c * mix(vec3(1.), C, .4) * 1.55 : c * .5, 1.); return; }
    k *= mix(.86, 1.1, g1 * .6 + g2 * .4);
    float y = p.y - uF, up = 1. - an.y; float ao = mix(1., mix(.7, 1., smoothstep(0., .3, y)) * mix(.82, 1., smoothstep(0., .4, ${H} - y)), up);
    vec3 l = W.xyz - p; float d = dot(l, l); l = normalize(l); float f = max(dot(l, nn), 0.), S = W.w > 1.5 ? abs(l.x) : abs(l.z);
    vec3 day = W.w > .5 ? uSky * (.13 + (f * .9 + .22) * max(S + .25, .15) * 3.6 / (1.4 + d * .62)) : uSky * .05;
    vec3 a = L.xyz - p; float d2 = dot(a, a); a = normalize(a); vec3 lamp = C * L.w * (max(dot(a, nn), 0.) + .2) / (.9 + d2 * .5);
    vec3 r = reflect(-normalize(e), nn); vec3 sp = gl * (uSky * pow(max(dot(r, l), 0.), 26.) * min(W.w, 1.) * 1.4 + C * L.w * pow(max(dot(r, a), 0.), 40.) * .6);
    gl_FragColor = vec4((k * (day + lamp) + sp * .35) * ao * 1.35, 1.); }`;

export function buildHomes(st, world, T, basis, bays) {
  const scene = st.g.parent, list = [], alive = [], { X, TX, D0, D1, Q0, F } = st, px = TX + 0.1;
  const DB = [2.24, 3.08], clock = { value: 0 };
  // ── планировка: комнаты прямоугольниками, проёмы в стенах ──
  const planFront = (q) => {
    const [A, B] = bays.front[q > 0 ? 1 : 0],
      x0 = X + 0.12,
      x1 = Math.min(Math.max(A.e, px + 0.92), B.o[0] - 0.06),
      x2 = B.e - 0.05,
      d2 = [x1 + 0.45, x1 + 1.35, 0, 2.1];
    return {
      door: [px, (D0 + D1) / 2],
      rooms: [
        { id: 0, u0: px, u1: x2, z0: Zb, z1: Zc, d: [[px, x1, 0, H], d2], kind: 'hall' },
        {
          id: 0,
          u0: px,
          u1: x1,
          z0: Zc,
          z1: Zk,
          a: [[D0, D1, 0, 2.1]],
          c: [[px, x1, 0, H]],
          d: [[px, x1, 0, H]],
          pass: 1,
        },
        { id: 1, u0: x0, u1: x1, z0: Zk, z1: Zf, c: [[px, x1, 0, H]], win: A.o, kind: 'kitchen' },
        { id: 2, u0: x1 + 0.1, u1: x2, z0: Zc + 0.1, z1: Zf, c: [d2], win: B.o, kind: 'room' },
      ],
    };
  };
  const planBack = (q) => {
    const L = bays.back[q > 0 ? 1 : 0],
      k1 = Math.max(L[0].e - 0.05, 3.32),
      r1 = L[1].e - 0.05,
      r2 = Math.min(L[2].e, 10) - 0.05,
      d0 = [2.3, 3.2, 0, 2.1],
      d1 = [-11.1, -10.2, 0, 2.1],
      bd = [-8.75, -7.95, 0, 2.1];
    return {
      door: [(DB[0] + DB[1]) / 2, Q0],
      rooms: [
        {
          id: 0,
          u0: X + 0.12,
          u1: px - 0.12,
          z0: Zb - 0.02,
          z1: Q0 - 0.07,
          c: [d0],
          d: [[...DB, 0, 2.1]],
          kind: 'entry',
        },
        { id: 1, u0: 0.15, u1: k1, z0: BACK, z1: Zb - 0.12, d: [d0], b: [d1], win: L[0].o, kind: 'kitchen', bath: 1 },
        { id: 2, u0: k1 + 0.1, u1: r1, z0: BACK, z1: -9.0, a: [d1], b: [d1], win: L[1].o, kind: 'room' },
        { id: 3, u0: r1 + 0.1, u1: r2, z0: BACK, z1: -9.0, a: [d1], win: L[2].o, kind: 'bed' },
        { id: 0, u0: 0.17, u1: 1.72, z0: -9.22, z1: Zb - 0.14, b: [bd], kind: 'bath' },
      ],
    };
  };

  // пройти от двери по полу: все ли комнаты доступны и достать ли до вещей
  function walkable(P, hard, from, stash) {
    const S = 0.15, R2 = 0.31 * 0.31, seen = new Map(), q = [[0, 0]], area = P.rooms.map(() => 0);
    const free = (x, z) =>
      hard.every(([ax, az, bx, bz]) => {
        const dx = bx - ax,
          dz = bz - az,
          t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        return (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 > R2;
      });
    let near = !stash;
    while (q.length) {
      const [a, b] = q.pop(), k = a * 1000 + b, x = from[0] + a * S, z = from[1] + b * S;
      if (seen.has(k) || seen.size > 6000) continue;
      seen.set(k, 1);
      if (!P.rooms.some((R) => x > R.u0 - 0.2 && x < R.u1 + 0.2 && z > R.z0 - 0.2 && z < R.z1 + 0.2) || !free(x, z)) {
        continue;
      }
      P.rooms.forEach((R, i) => {
        if (x > R.u0 && x < R.u1 && z > R.z0 && z < R.z1) area[i] += S * S;
      });
      near ||= Math.hypot((stash[0] + stash[2]) / 2 - x, (stash[1] + stash[3]) / 2 - z) < 1.2;
      q.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
    }
    return near && area.every((s, i) => s > (P.rooms[i].kind === 'bath' || P.rooms[i].pass ? 0.3 : 0.8));
  }
  function build(h, again = 0) {
    const { q, i, back } = h,
      f = F(i),
      t = TENANTS[h.who],
      r = rng(900 + h.no * 37 + again * 1009),
      P = (back ? planBack : planFront)(q);
    const kit = new Kit(),
      win = [0, 1, 2, 3].map(() => new THREE.Vector4(0, f + 1.5, -3, 0)),
      lamp = win.map(() => new THREE.Vector4(0, f + 2.3, -3, 0));
    const warm = win.map(() => new THREE.Color(t.light || '#ffc27a')),
      hard = [],
      pick = (a) => Array.isArray(a) ? r.pick(a) : a;
    const wallS = (u0, z0, u1, z1, y1 = 2) => hard.push([u0, z0, u1, z1, y1]);
    const tone = {}, look = (what) => (tone[what] ||= pick(t[what]));
    const base = new THREE.Matrix4().makeTranslation(0, f, 0);
    let stash = null;
    const skirt = look('trim') || '#6b4a30', white = '#c9c5b8';
    for (const R of P.rooms) {
      kit.room = R.id;
      kit.m.copy(base);
      const wet = R.kind === 'kitchen' || R.kind === 'bath',
        [wc, wk] = R.kind === 'bath'
          ? look('tiles') || ['#9fb0ae', K.tile]
          : wet
          ? look('kwall')
          : R.id === 0
          ? look('hwall') || look('wall')
          : R.id === 3 && t.bwall
          ? look('bwall')
          : look('wall'),
        [fc, fk] = R.kind === 'bath' ? ['#8c9490', K.tile] : wet && t.kfloor ? look('kfloor') : look('floor');
      const up = R.kind === 'bath' ? 0.012 : 0;
      kit.quad([R.u0, up, R.z1], [R.u1 - R.u0, 0, 0], [0, 0, R.z0 - R.z1], [0, 1, 0], fc, fk, R.u0, R.z1);
      kit.quad(
        [R.u0, H - up, R.z0],
        [R.u1 - R.u0, 0, 0],
        [0, 0, R.z1 - R.z0],
        [0, -1, 0],
        t.ceil || white,
        t.raw ? K.raw : 0,
      );
      const sides = {
        a: [R.u0, R.z0, R.z1, (s, y) => [R.u0, y, s], [1, 0, 0], -1],
        b: [R.u1, R.z0, R.z1, (s, y) => [R.u1, y, s], [-1, 0, 0], 1],
        c: [R.z0, R.u0, R.u1, (s, y) => [s, y, R.z0], [0, 0, 1], 1],
        d: [R.z1, R.u0, R.u1, (s, y) => [s, y, R.z1], [0, 0, -1], -1],
      };
      R.taken = [];
      const free = R.kind === 'bath' ? 0.76 : 0.95; // проход у двери держим пустым
      for (const [key, [, lo, hi, at, nn, dir]] of Object.entries(sides)) {
        const holes = (R[key] || []).slice(), out = back ? key === 'c' : key === 'd';
        if (R.win && out) holes.push([R.win[0], R.win[2], R.win[1], R.win[3], 1]);
        holes.sort((a, b) => a[0] - b[0]);
        const strip = (s0, s1, y0, y1) => {
          if (s1 - s0 < 0.01 || y1 - y0 < 0.01) return;
          const o = dir > 0 ? at(s0, y0) : at(s1, y0), e = dir > 0 ? at(s1, y0) : at(s0, y0);
          kit.quad(o, [e[0] - o[0], 0, e[2] - o[2]], [0, y1 - y0, 0], nn, wc, wk, dir > 0 ? s0 : -s1, y0);
          if (y0 === 0 && !t.raw && R.kind !== 'bath') {
            const m = (s0 + s1) / 2, c = at(m, 0.035), flat = key === 'a' || key === 'b';
            kit.box(
              flat ? 0.02 : s1 - s0,
              0.07,
              flat ? s1 - s0 : 0.02,
              c[0] + nn[0] * 0.01,
              0.035,
              c[2] + nn[2] * 0.01,
              skirt,
            );
          }
        };
        let s = lo;
        for (const [h0, h1, y0, y1, w] of holes) {
          strip(s, h0, 0, H);
          strip(h0, h1, 0, y0);
          strip(h0, h1, y1, H);
          const p0 = at(s, 0), p1 = at(w ? h1 : h0, 0);
          if (Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) > 0.02) wallS(p0[0], p0[2], p1[0], p1[2]);
          s = h1;
          const m = (h0 + h1) / 2;
          if (!w && y1 < H) { // косяк и свободное место перед дверью
            for (const e of [h0, h1]) {
              const c = at(e, 1.05), flat = key === 'a' || key === 'b';
              kit.box(
                flat ? 0.14 : 0.07,
                2.1,
                flat ? 0.07 : 0.14,
                c[0] - nn[0] * 0.05,
                1.05,
                c[2] - nn[2] * 0.05,
                t.jamb || '#b9b4a6',
              );
            }
            const c = at(m, 2.12), flat = key === 'a' || key === 'b';
            kit.box(
              flat ? 0.2 : h1 - h0,
              0.016,
              flat ? h1 - h0 : 0.2,
              c[0] - nn[0] * 0.05,
              0.007,
              c[2] - nn[2] * 0.05,
              skirt,
            );
            kit.box(
              flat ? 0.14 : h1 - h0 + 0.1,
              0.07,
              flat ? h1 - h0 + 0.1 : 0.14,
              c[0] - nn[0] * 0.05,
              2.12,
              c[2] - nn[2] * 0.05,
              t.jamb || '#b9b4a6',
            );
          }
          if (!w) {
            const c = at(m, 0), g = (h1 - h0) / 2 + 0.05;
            R.taken.push(
              nn[0]
                ? [Math.min(c[0], c[0] + nn[0] * free), c[2] - g, Math.max(c[0], c[0] + nn[0] * free), c[2] + g, 9]
                : [c[0] - g, Math.min(c[2], c[2] + nn[2] * free), c[0] + g, Math.max(c[2], c[2] + nn[2] * free), 9],
            );
          } else {
            const z = key === 'd' ? R.z1 : R.z0,
              o = nn[2],
              zo = key === 'd' ? -0.12 : BACK - 0.22,
              zm = (z + zo) / 2,
              zd = Math.abs(zo - z);
            win[R.id].set(m * q, f + (y0 + y1) / 2, zo, 1);
            kit.box(
              h1 - h0 + 0.16,
              0.04,
              zd + 0.24,
              m,
              y0 - 0.02,
              zm + o * 0.1,
              t.euro ? '#e0ded6' : '#cfcdc6',
              K.gloss,
            );
            for (const e of [h0, h1]) kit.box(0.04, y1 - y0, zd, e, (y0 + y1) / 2, zm, '#c4c2ba');
            kit.box(h1 - h0, 0.04, zd, m, y1, zm, '#c4c2ba');
            const cols = h1 - h0 > 1.7 ? 3 : 2, fr = t.euro ? '#dcdcd8' : pick(['#c9c6ba', '#a39d8e', '#8b7b68']);
            for (let j = 0; j <= cols; j++) {
              kit.box(0.06, y1 - y0, 0.05, h0 + ((h1 - h0) * j) / cols, (y0 + y1) / 2, zo + o * 0.03, fr);
            }
            for (const y of [y0 + 0.03, y1 - 0.03]) kit.box(h1 - h0, 0.06, 0.05, m, y, zo + o * 0.03, fr);
            if (!t.raw) {
              for (let j = 0; j < 11; j++) {
                kit.box(0.05, 0.5, 0.09, h0 + 0.1 + (j * (h1 - h0 - 0.2)) / 10, 0.42, z + o * 0.07, '#bdb9ad');
              }
            }
            R.view = { u: m, z, o, w: h1 - h0, y0, y1 };
          }
        }
        const p0 = at(s, 0), p1 = at(hi, 0);
        strip(s, hi, 0, H);
        if (hi - s > 0.02) wallS(p0[0], p0[2], p1[0], p1[2]);
      }
      if (R.bath) { // ванная выгорожена в углу кухни
        const [u, z] = [1.78, -9.28];
        kit.box(u - 0.15, H, 0.06, (u + 0.15) / 2, H / 2, z, wc, wk);
        for (const [a, b, y0] of [[z, -8.75, 0], [-7.95, R.z1, 0], [-8.75, -7.95, 2.1]]) {
          kit.box(0.06, H - y0, b - a, u, (H + y0) / 2, (a + b) / 2, wc, wk);
        }
        wallS(0.15, z, u, z);
        wallS(u, z, u, -8.75);
        wallS(u, -7.95, u, R.z1);
        R.taken.push([0.1, z - 0.05, u + 0.05, R.z1, 9], [u, -8.85, u + 0.9, -7.85, 9]);
        for (const e of [-8.75, -7.95]) kit.box(0.12, 2.1, 0.06, u, 1.05, e, t.jamb || '#b9b4a6');
      }
      const mu = (R.u0 + R.u1) / 2, mz = (R.z0 + R.z1) / 2;
      if (R.pass) continue;
      if (lamp[R.id].w === 0) {
        const lit = t.dark?.includes(R.id) ? 0 : t.watt || 1;
        lamp[R.id].set((R.kind === 'hall' ? (px + R.u1) / 2 : mu) * q, f + 2.22, mz, lit);
        if (t.glow?.[R.id]) warm[R.id].set(t.glow[R.id]);
      }
      const L = R.kind === 'hall' ? (px + R.u1) / 2 : mu;
      if (t.raw || t.bulb) {
        kit.cyl(0.006, 0.006, 0.3, L, H - 0.15, mz, '#1a1a1a', 0, 5);
        kit.ball(0.045, L, H - 0.33, mz, '#fff2cf', K.lamp);
      } else if (R.kind === 'room' && t.lustre !== 0) {
        kit.cyl(0.012, 0.012, 0.26, L, H - 0.13, mz, '#8a7440', K.gloss, 6);
        for (let j = 0; j < 5; j++) {
          const a = j * 1.2566;
          kit.box(0.02, 0.02, 0.2, L + Math.sin(a) * 0.1, H - 0.27, mz + Math.cos(a) * 0.1, '#8a7440', K.gloss, 0, a);
          kit.ball(0.05, L + Math.sin(a) * 0.21, H - 0.23, mz + Math.cos(a) * 0.21, '#fff2cf', K.lamp);
        }
      } else kit.cyl(0.13, 0.17, 0.06, L, H - 0.03, mz, '#fff2cf', K.lamp, 14);
      // ── мебель: каждая вещь ищет себе место у стены, двери и окна не загораживает ──
      const box = [],
        clash = (a, gap = 0) =>
          R.taken.some((b) => a[0] < b[2] + gap && a[2] > b[0] - gap && a[1] < b[3] + gap && a[3] > b[1] - gap);
      const turn = { a: Math.PI / 2, b: -Math.PI / 2, c: 0, d: Math.PI };
      const place = (name, o = {}) => {
        const it = ITEMS[name];
        if (!it) return console.warn('нет такой вещи', name);
        const [w, d, y, mode] = it.size;
        if (mode === 'mid' || mode === 'rug') {
          for (let j = 0; j < 40; j++) {
            const flip = r() < 0.5, W = flip ? d : w, D = flip ? w : d, pad = mode === 'rug' ? 0.25 : 0.62;
            if (R.u1 - R.u0 - W < 2 * pad * 0.6 || R.z1 - R.z0 - D < 2 * pad * 0.6) continue;
            const x = mode === 'rug'
                ? mu
                : r.range(R.u0 + pad + W / 2, Math.max(R.u0 + pad + W / 2, R.u1 - pad - W / 2)),
              z = mode === 'rug' ? mz : r.range(R.z0 + pad + D / 2, Math.max(R.z0 + pad + D / 2, R.z1 - pad - D / 2)),
              a = [x - W / 2, z - D / 2, x + W / 2, z + D / 2, y];
            if (mode !== 'rug' && clash(a, 0.55)) continue;
            kit.m.copy(base).multiply(m0.makeRotationY(flip ? Math.PI / 2 : 0).setPosition(x, 0, z));
            it.make(kit, r, { ...o, t, c: o.c });
            if (mode !== 'rug') {
              R.taken.push(a);
              box.push(a);
              if (R.kind === 'room') stash ||= a;
            }
            return true;
          }
          return false;
        }
        const order = o.at ? [o.at] : ['a', 'b', 'c', 'd'].sort(() => r() - 0.5);
        for (let j = 0; j < 90; j++) {
          const key = order[j % order.length], [pos, lo, hi, , nn] = sides[key], hang = mode === 'hang';
          if (hi - lo < w + 0.04) continue;
          const s = j < 12 && !hang
              ? (r() < 0.5 ? lo + w / 2 + 0.02 : hi - w / 2 - 0.02)
              : r.range(lo + w / 2 + 0.02, hi - w / 2 - 0.02),
            view = R.view && (back ? key === 'c' : key === 'd');
          if (view && (hang || y > 0.85) && Math.abs(s - R.view.u) < (w + R.view.w) / 2 + 0.05) continue;
          const e = pos + (nn[0] || nn[2]) * d,
            a = nn[0]
              ? [Math.min(pos, e), s - w / 2, Math.max(pos, e), s + w / 2, y]
              : [s - w / 2, Math.min(pos, e), s + w / 2, Math.max(pos, e), y];
          // висит: мешает только высокому и другим картинам
          if (
            hang
              ? R.taken.some((b) => (b[4] > 1.15 || b[5]) && a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1])
              : clash(a)
          ) continue;
          kit.m.copy(base).multiply(m0.makeRotationY(turn[key]).setPosition(nn[0] ? pos : s, 0, nn[0] ? s : pos));
          it.make(kit, r, { ...o, t, c: o.c });
          if (hang) a[5] = 1;
          R.taken.push(a);
          if (!hang && !it.soft) box.push(a);
          if (!hang && R.kind === 'room' && a[4] > 0.5) stash ||= a;
          return true;
        }
        return false;
      };
      const set = R.kind === 'bath'
        ? t.wash || ['tub', 'toilet', 'basin']
        : t[R.kind === 'entry' ? 'hall' : R.kind] || [];
      for (const s of set) {
        const [name, k] = s.split('*');
        for (let j = 0; j < (Number(k) || 1); j++) if (!place(name)) (h.miss ||= []).push(R.kind + ':' + name);
      }
      if (R.view && t.curtain !== 0) { // шторы по бокам окна
        kit.m.copy(base);
        const { u, z, o, w } = R.view, c = look('curtain') || '#7a6d55';
        for (const s of [-1, 1]) {
          for (let j = 0; j < 6; j++) {
            kit.box(
              0.075,
              2.25,
              0.045,
              u + s * (w / 2 + 0.08 + j * 0.062 - 0.1),
              1.32,
              z + o * (0.17 + (j % 2) * 0.035),
              c,
              K.cloth,
            );
          }
        }
        kit.cyl(0.013, 0.013, w + 0.8, u, 2.47, z + o * 0.19, '#6d5238', 0, 6, 0, Math.PI / 2);
      }
      for (const a of box) {
        for (
          const [x0, z0, x1, z1] of [[a[0], a[1], a[2], a[1]], [a[2], a[1], a[2], a[3]], [a[2], a[3], a[0], a[3]], [
            a[0],
            a[3],
            a[0],
            a[1],
          ]]
        ) wallS(x0, z0, x1, z1, Math.min(1.6, a[4]));
      }
    }
    // мебель перегородила проход: расставляем заново
    if (again < 14 && !walkable(P, hard, back ? [2.66, -6.05] : [px + 0.32, (D0 + D1) / 2], stash)) {
      return build(h, again + 1);
    }
    h.tries = again;
    const geo = kit.geometry(q),
      mat = new THREE.ShaderMaterial({
        vertexColors: true,
        vertexShader,
        fragmentShader,
        uniforms: {
          tN: { value: T.noise },
          uSky: N.sky,
          uT: clock,
          uF: { value: f },
          uW: { value: win },
          uL: { value: lamp },
          uC: { value: warm },
        },
      });
    const g = new THREE.Group(), mesh = new THREE.Mesh(geo, mat);
    g.add(mesh);
    g.applyMatrix4(basis);
    scene.add(g);
    g.updateMatrixWorld(true);
    if (!h.solid) { // стены и мебель для столкновений остаются навсегда: они ничего не весят
      h.solid = true;
      for (const [u0, z0, u1, z1, y1] of hard) st.s(u0 * q, z0, u1 * q, z1, f - 0.5, f + y1, y1 > 1.8);
    }
    h.g = g;
    h.stash = stash && st.W(((stash[0] + stash[2]) / 2) * q, (stash[1] + stash[3]) / 2);
    h.lamp = lamp;
    h.power = lamp.map((l) => l.w);
    h.rooms = P.rooms;
    api.built?.(h);
    light(h, h.lit ?? true);
    alive.push(h);
  }
  const light = (h, on) => {
    h.lit = on;
    h.lamp?.forEach((l, k) => (l.w = on ? h.power[k] : 0));
  };
  const drop = (h) => {
    api.gone?.(h);
    alive.splice(alive.indexOf(h), 1);
    h.g.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    h.g.removeFromParent();
    h.g = null;
  };
  // кто где живёт: соседние квартиры никогда не одинаковые
  const order = rng(77), deck = [];
  while (deck.length < st.floors * 4) {
    const a = TENANTS.map((_, k) => k);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(order() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    deck.push(...a);
  }
  let no = 0;
  for (let i = 0; i < st.floors; i++) {
    for (const q of [-1, 1]) {
      for (const back of [0, 1]) {
        if (i === HOME.flatFloor - 1 && q > 0 && !back) continue; // своя
        const h = { i, q, back, no: ++no, who: deck.shift(), k: 0, on: 0, y: F(i) };
        h.lamps = back ? [q * 2.66, -6.6] : [q * (px + 0.55), -6.3];
        h.at = back ? [q * (DB[0] + DB[1]) / 2, Q0] : [q * TX, (D0 + D1) / 2];
        h.seg = st.doorSeg(h);
        list.push(h);
        st.setLeaf(h);
      }
    }
  }
  const reach = (q) => [bays.front[q > 0 ? 1 : 0][1].e, Math.min(bays.back[q > 0 ? 1 : 0][2].e, 10)],
    far = { '-1': reach(-1), 1: reach(1) };
  const within = (a, b) => {
    if (b > Zf + 0.05 || b < BACK - 0.05) return false;
    const u = Math.abs(a), [ff, bb] = far[a < 0 ? -1 : 1];
    return b > Zb ? u > X && u < ff : u < bb;
  };
  const inside = (x, z, y) => {
    if (y < F(0) - 0.6 || y > st.top) return false;
    const [a, b] = st.local(x, z);
    return within(a, b);
  };
  st.within = within;
  const was = world.insideStairs;
  world.insideStairs = (x, z, y = 0) => was(x, z, y) || inside(x, z, y);
  const homeAt = (p) => {
    const [a, b] = st.local(p.x, p.z);
    if (!within(a, b)) return null;
    const back = b < Zb ? 1 : 0, q = a < 0 ? -1 : 1, u = Math.abs(a);
    if (!back && b > Q0 - 0.08 && u < TX && b < -4.1) return null; // это ещё тамбур
    const B = back || (u < px && b < Q0) ? 1 : 0;
    return list.find((h) => h.q === q && h.back === B && Math.abs(h.y - p.y) < 1) || null;
  };
  const api = {
    list,
    inside,
    homeAt,
    get here() {
      return alive;
    },
    tenant: (h) => TENANTS[h.who],
    light,
    flip(h) {
      h.on = h.on ? 0 : 1;
      if (h.on && !h.g) build(h);
      if (h.seg && h.on) h.seg.y1 = -99;
    },
    update(p, dt) {
      const home = world.insideStairs(p.x, p.z, p.y);
      if (alive.length) clock.value += dt;
      for (const h of list) {
        if (h.k !== h.on) {
          h.k += Math.sign(h.on - h.k) * Math.min(Math.abs(h.on - h.k), dt * 1.9);
          st.setLeaf(h);
          if (h.k === 0) h.seg.y1 = h.y + 2.24;
        }
      }
      for (const h of alive) h.g.visible = home && Math.abs(h.y - p.y) < 3.2 && (h.k > 0 || h === this.cur);
      this.cur = home ? homeAt(p) : null;
      if (this.cur && !this.cur.g) build(this.cur); // зашёл через открытую дверь, пока квартиру уже убрали
      // в памяти держим не больше трёх
      if (alive.length > 3) {
        const h = alive.find((e) => e !== this.cur && Math.abs(e.y - p.y) > 2) ||
          alive.find((e) => e !== this.cur && !e.on);
        if (h) {
          if (h.on) {
            h.on = h.k = 0;
            h.seg.y1 = h.y + 2.24;
            st.setLeaf(h);
          }
          drop(h);
        }
      }
    },
  };
  return api;
}
