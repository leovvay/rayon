// Бревенчатый дом у леса: веранда, гостиная с кухней до самой крыши, спальня, ванная и второй уровень под коньком.
// Снаружи брёвна тёмные, внутри свои, светлые. Комнаты собираются, когда подошёл, и уходят из памяти, когда ушёл.
import * as THREE from 'three';
import { box, merge, rng } from '../core/utils.js';
import { reach } from '../render/geometry.js';
import { LAMPS, N } from './daytime.js';
import { ITEMS } from './furniture.js';
import { fragmentShader, K as P, Kit, vertexShader } from './homes.js';
import { K, makeSite } from './town-kit.js';

const B = 0.55, TOP = 2.55, SLOPE = 0.58, LOFT = 2.62; // пол над землёй, верх низкой стены, скат, пол наверху
const X0 = -4.6, X1 = 3, Z0 = -4.3, Z1 = 2.4, MID = -1.2, PORCH = 4.6, FRONT = 4.9;
const EAVE = 5.2, BACK = -4.9, NOSE = 5.4; // свесы крыши
const ROW = 0.222, R = 0.128; // шаг и радиус брёвен
const under = (x) => TOP + (PORCH - Math.abs(x)) * SLOPE; // низ крыши над полом
// проёмы: [ось стены, где стена, от, до, низ, верх, окно ли]
const HOLES = [
  ['z', Z1, -0.95, -0.05, 0, 2.08, 0],
  ['z', Z1, 0.6, 2.5, 0.95, 2.1, 1],
  ['z', Z1, -3.7, -2.2, 0.75, 2.1, 1],
  ['x', X1, -0.35, 1.55, 0.95, 2.1, 1],
  ['x', X0, 0.1, 1.4, 0.75, 2.1, 1],
  ['x', X0, -3.45, -2.15, 0.75, 2.1, 1],
  ['z', Z0, -3.6, -2.3, 0.75, 2.1, 1],
  ['z', Z0, 1.5, 2.2, 1.3, 1.95, 1],
  ['z', Z0, -0.6, 0.6, 3.15, 4.05, 1],
  ['z', MID, -3.3, -1.9, 0, 2.1, 0],
  ['z', MID, 1.05, 1.85, 0, 2.05, 0],
];
// куски брёвен одной стены: [от, до, высота середины], вырезаны проёмы и скаты крыши
function rows(axis, at, half = 0) {
  const out = [], side = axis === 'z' ? [X0, X1] : [Z0, Z1], top = axis === 'x' ? under(at) : at === MID ? LOFT : 5.1;
  const holes = HOLES.filter((h) => h[0] === axis && h[1] === at).sort((a, b) => a[2] - b[2]);
  for (let y = R * 0.8 + half * ROW * 0.5; y < top - 0.04; y += ROW) {
    let [lo, hi] = side;
    if (axis === 'z' && at !== MID) { // фронтон сужается к коньку
      const w = PORCH - (y + 0.1 - TOP) / SLOPE;
      lo = Math.max(lo, -w);
      hi = Math.min(hi, w);
    }
    if (hi - lo < 0.3) break;
    let from = lo;
    for (const h of holes) {
      if (y < h[4] - 0.04 || y > h[5] + 0.04) continue;
      if (h[2] > from) out.push([from, Math.min(h[2], hi), y]);
      from = Math.max(from, h[3]);
    }
    if (hi - from > 0.05) out.push([from, hi, y]);
  }
  return out;
}
const WALLS = [['z', Z1, 0], ['z', Z0, 0], ['x', X0, 1], ['x', X1, 1]];

const DARK = '#363a3e', WHITE = '#e6e6e1', ENDS = '#b08a58', ROOF = '#3b4249', BLACK = '#17181a';
const mat0 = new THREE.Matrix4(), TURN = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };

function outside(s, glass) {
  const r = s.r;
  // цоколь под кирпич, пол веранды плиткой
  s.slab(X0 - 0.1, PORCH + 0.1, -1.2, B - 0.05, Z1, FRONT, '#a3917a', K.brick);
  s.slab(X0 - 0.1, X1 + 0.1, -1.2, B - 0.02, Z0 - 0.1, Z1 + 0.05, '#a3917a', K.brick);
  s.slab(X1, PORCH + 0.1, -1.2, B - 0.05, -1.6, Z1, '#a3917a', K.brick);
  s.slab(X0 - 0.16, PORCH + 0.16, B - 0.05, B, Z1, FRONT + 0.06, '#b9b2a6', K.paving);
  s.slab(X1, PORCH + 0.16, B - 0.05, B, -1.66, Z1, '#b9b2a6', K.paving);
  // стены: бревно за бревном, на углах светлые торцы
  for (const [axis, at, half] of WALLS) {
    const L = axis === 'z' ? [X0, X1] : [Z0, Z1];
    const p3 = (e, y) => axis === 'z' ? [e, B + y, at] : [at, B + y, e];
    for (const [a, b, y] of rows(axis, at, half)) {
      const c = '#' + new THREE.Color(DARK).multiplyScalar(0.88 + r() * 0.24).getHexString();
      const wide = axis === 'z' && y > TOP - 0.2 ? 0.17 : 0; // во фронтоне бревно уходит под скат
      s.rod(p3(a - (a < 0 && wide), y), p3(b + (b > 0 && b !== X1 && wide), y), R, c, R, 8);
      if (y > TOP + (axis === 'x' && at === X1 ? 0.8 : 0)) continue;
      for (const [e, d] of [[a, -1], [b, 1]]) {
        if (!L.includes(e)) continue;
        s.rod(p3(e + d * 0.1, y), p3(e + d * (0.3 + r() * 0.03), y), R * 1.02, r() < 0.5 ? ENDS : '#a37d4e', R, 9);
      }
    }
  }
  // торцы внутренней стены выходят на бока
  for (let y = R * 0.8; y < TOP; y += ROW) {
    for (const [x, d] of [[X0, -1], [X1, 1]]) {
      s.rod([x + d * 0.08, B + y, MID], [x + d * 0.32, B + y, MID], R, ENDS, R, 9);
    }
  }
  // окна: белые наличники, рама, ящики с цветами
  for (const [axis, at, a, b, y0, y1, win] of HOLES) {
    if (at === MID) continue;
    const d = at === Z1 || at === X1 ? 1 : -1, m = (a + b) / 2, w = b - a, h = y1 - y0, y = (y0 + y1) / 2;
    const bar = (e, ww, yy, hh, dd, off, col = WHITE, kind = 0) =>
      axis === 'z'
        ? s.box(ww, hh, dd, e, B + yy, at + d * off, col, kind)
        : s.box(dd, hh, ww, at + d * off, B + yy, e, col, kind);
    for (const e of [a - 0.06, b + 0.06]) bar(e, 0.14, y + 0.02, h + 0.16, 0.05, 0.15);
    bar(m, w + 0.34, y1 + 0.09, 0.16, 0.07, 0.16);
    bar(m, w + 0.42, y1 + 0.185, 0.035, 0.14, 0.18);
    for (const e of [a, b]) bar(e, 0.03, y, h, 0.3, 0);
    bar(m, w, y1, 0.03, 0.3, 0);
    if (!win) continue;
    bar(m, w + 0.34, y0 - 0.05, 0.05, 0.16, 0.18);
    const n = w > 1.7 ? 3 : w > 1 ? 2 : 1;
    for (let i = 0; i <= n; i++) bar(a + 0.04 + ((w - 0.08) * i) / n, 0.08, y, h, 0.07, 0.02);
    for (const e of [y0 + 0.04, y1 - 0.04]) bar(m, w, e, 0.08, 0.07, 0.02);
    glass.push(axis === 'z' ? box(w, h, 0.012, m, B + y, at) : box(0.012, h, w, at, B + y, m));
    if (axis === 'z' && at === Z1) {
      bar(m, w * 0.92, y0 - 0.12, 0.17, 0.2, 0.3, '#d9d6cc');
      for (let i = 0; i < w * 9; i++) {
        const x = a + 0.12 + r() * (w - 0.24), f = ['#c23a2c', '#d9662c', '#e8e2d4', '#c23a2c'][i % 4];
        s.ball(x, B + y0 + 0.02 + r() * 0.05, at + 0.3 + r() * 0.1 - 0.05, 0.075, '#4c7034', K.jet, 0.8);
        s.ball(x, B + y0 + 0.08 + r() * 0.06, at + 0.33 + r() * 0.08, 0.035, f, K.jet);
      }
    }
  }
  // крыша: черепица, под ней серые доски, белые желоба
  const up = B + 0.17, y = (x) => up + under(x);
  for (const e of [-1, 1]) {
    const E0 = e * EAVE, q = (x, z, d = 0) => [x, y(x) + d, z];
    s.faces([[q(E0, BACK), q(E0, NOSE), q(0, NOSE), q(0, BACK)]], ROOF, K.tile);
    s.faces(
      [[q(E0, BACK, -0.14), q(E0, NOSE, -0.14), q(0, NOSE, -0.14), q(0, BACK, -0.14)]],
      '#8f8c86',
      K.plank,
    );
    for (const z of [BACK, NOSE]) {
      s.faces([[q(E0, z, 0.04), q(0, z, 0.04), q(0, z, -0.2), q(E0, z, -0.2)]], '#2d3238');
    }
    s.rod([E0, y(E0) - 0.09, BACK], [E0, y(E0) - 0.09, NOSE], 0.065, WHITE, 0.065, 7);
    s.rod([e * 4.72, y(E0) - 0.14, NOSE - 0.6], [e * 4.72, 0.15, NOSE - 0.6], 0.045, WHITE, 0.045, 7);
    s.rod([E0, y(E0) - 0.1, NOSE - 0.6], [e * 4.72, y(E0) - 0.32, NOSE - 0.6], 0.045, WHITE, 0.045, 6);
  }
  s.rod([0, y(0) + 0.02, BACK], [0, y(0) + 0.02, NOSE], 0.1, '#2f353b', 0.1, 8);
  // стальная труба печи
  s.rod([0.36, y(0.36) - 0.2, -0.78], [0.36, y(0) + 0.75, -0.78], 0.13, '#a9adaf', 0.13, 12);
  s.lathe(0.36, y(0) + 0.8, -0.78, [[0.21, 0], [0.2, 0.05], [0.02, 0.16]], '#8d9294');
  // столбы веранды с белыми шапками и балка поверху
  const post = (x, z) => {
    const h = B + under(x) - 0.04;
    s.rod([x, B, z], [x, h, z], 0.12, '#59626b', 0.12, 10);
    s.box(0.32, 0.12, 0.32, x, h - 0.12, z, WHITE);
    s.box(0.3, 0.14, 0.3, x, B + 0.07, z, '#454d55');
    s.post(x, z, 0.14);
  };
  for (const x of [-4.4, -1.5, 1.7, 4.4]) post(x, FRONT - 0.2);
  post(4.4, -1.4);
  for (const z of [Z0, Z1]) { // под скатами между брёвнами доска, чтобы не светились щели
    s.faces(
      [[X0, 0], [0, X1]].map(([a, b]) => {
        const h = (x, d) => B + Math.min(under(x), under(0)) - d;
        return [[a, h(a, 0.02), z], [b, h(b, 0.02), z], [b, h(b, 0.42), z], [a, h(a, 0.42), z]];
      }),
      '#8f7b5c',
    );
  }
  s.rod([4.4, B + under(4.4) - 0.02, -1.6], [4.4, B + under(4.4) - 0.02, FRONT], 0.1, '#4a525a', 0.1, 8);
  s.rod([-4.4, B + under(4.4) - 0.02, Z1], [-4.4, B + under(4.4) - 0.02, FRONT], 0.1, '#4a525a', 0.1, 8);
  // перила: белые, тонкие балясины
  const rail = (ax, az, bx, bz) => {
    const l = Math.hypot(bx - ax, bz - az), a = -Math.atan2(bz - az, bx - ax), n = Math.round(l / 0.13);
    for (const h of [0.12, 0.92]) s.box(l, 0.06, 0.08, (ax + bx) / 2, B + h, (az + bz) / 2, WHITE, 0, a);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      s.box(0.045, 0.78, 0.045, ax + (bx - ax) * t, B + 0.52, az + (bz - az) * t, WHITE, 0, a);
    }
    s.wall(ax, az, bx, bz, B + 1, 0).cam = false;
  };
  const f = FRONT - 0.2;
  rail(-4.4, f, -1.5, f);
  rail(-1.5, f, 1.7, f);
  rail(-4.4, Z1 + 0.1, -4.4, f);
  rail(4.4, -1.4, 4.4, f);
  rail(X1 + 0.1, -1.5, 4.4, -1.4);
  // ступени справа: светлая плитка, белые боковые перила, горшки
  for (const [i, h] of [[0, 0.37], [1, 0.185]]) {
    const z = FRONT + i * 0.42;
    s.slab(1.9, 4.2, -0.6, h, z, z + 0.42, '#c2bcb1', K.paving);
    s.floor(1.9, 4.2, z, z + 0.42, h);
  }
  for (const x of [1.95, 4.15]) {
    s.box(0.1, 1, 0.1, x, 0.5, FRONT + 0.78, WHITE);
    s.rod([x, B + 0.92, f], [x, 0.95, FRONT + 0.78], 0.035, WHITE, 0.035, 5);
    for (let i = 1; i < 6; i++) s.box(0.04, 0.8, 0.04, x, 0.95 - i * 0.02, f + i * 0.16, WHITE);
    s.wall(x, f, x, FRONT + 0.8, 1.1, 0).cam = false;
  }
  const pot = (x, y0, z, c, k = 1) => {
    s.lathe(x, y0, z, [[0.1 * k, 0], [0.15 * k, 0.24 * k], [0.13 * k, 0.24 * k], [0, 0.22 * k]], '#a9603c');
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05, d = i ? 0.1 * k : 0;
      s.ball(x + Math.cos(a) * d, y0 + 0.31 * k, z + Math.sin(a) * d, 0.09 * k, '#4f7336', K.jet, 0.8);
      s.ball(x + Math.cos(a + 0.5) * d * 1.2, y0 + 0.39 * k, z + Math.sin(a + 0.5) * d * 1.2, 0.045 * k, c, K.jet);
    }
  };
  pot(1.6, 0, FRONT + 0.4, '#c7352a', 1.2);
  pot(1.6, 0, FRONT + 0.85, '#d9702c');
  pot(4.5, 0, FRONT + 0.4, '#d9702c', 1.2);
  pot(4.5, 0, FRONT + 0.85, '#c7352a');
  pot(4.1, B, FRONT - 0.5, '#c7352a');
  // веранда: диван из чёрной трубы, кресло, столик, соломенные зеркала, лампы у двери, венок
  const CUSH = '#4c4b50', wall = Z1 + 0.15;
  const seat = (x, z, w, turn = 0) => {
    const co = Math.cos(turn), si = Math.sin(turn), at = (a, b) => [x + a * co + b * si, z - a * si + b * co];
    const bx = (ww, h, d, a, yy, b, c, k = 0) => {
      const [X, Z] = at(a, b);
      s.box(ww, h, d, X, B + yy, Z, c, k, turn);
    };
    bx(w, 0.14, 0.62, 0, 0.42, 0, CUSH);
    bx(w, 0.42, 0.14, 0, 0.68, -0.28, CUSH);
    for (const e of [-1, 1]) {
      bx(0.05, 0.05, 0.66, e * (w / 2 + 0.03), 0.66, 0, '#a5703d');
      for (const b of [-0.3, 0.3]) bx(0.035, 0.66, 0.035, e * (w / 2 + 0.03), 0.33, b, BLACK);
    }
    bx(w + 0.06, 0.035, 0.035, 0, 0.33, 0.3, BLACK);
    for (let i = 0; i < Math.round(w / 0.7); i++) {
      const a = -w / 2 + 0.35 + i * 0.7;
      bx(0.4, 0.36, 0.1, a, 0.68, -0.14, '#ded9c6');
      for (const [p, q] of [[-0.09, 0.05], [0.08, 0.08], [0.02, -0.08], [-0.1, -0.07], [0.11, -0.04]]) {
        bx(0.07, 0.055, 0.012, a + p, 0.69 + q, -0.085, '#d3a920');
      }
    }
    const c = [at(-w / 2, -0.35), at(w / 2, -0.35), at(w / 2, 0.33), at(-w / 2, 0.33)];
    c.forEach((v, i) => s.wall(...v, ...c[(i + 1) % 4], B + 0.6, 0.2).cam = false);
  };
  seat(-3, wall + 0.45, 1.5);
  seat(-4, wall + 1.55, 0.75, Math.PI / 2);
  seat(3.75, 0.9, 1.4, Math.PI / 2 + Math.PI);
  s.lathe(-2.7, B, wall + 1.35, [[0.3, 0], [0.33, 0.2], [0.3, 0.4], [0, 0.42]], '#a98d62', 0, 16);
  s.post(-2.7, wall + 1.35, 0.3);
  const mirror = (x, yy, z, side) => {
    for (let i = 0; i < 26; i++) {
      const a = i * 0.2417,
        l = 0.23 + r() * 0.03,
        u = Math.cos(a),
        v = Math.sin(a),
        p = (d) => side ? [x, B + yy + v * d, z + u * d] : [x + u * d, B + yy + v * d, z];
      s.rod(p(0.12), p(l), 0.017, '#b3925c', 0.009, 4);
    }
    s.box(...(side ? [0.02, 0.24, 0.24] : [0.24, 0.24, 0.02]), x, B + yy, z, '#87979f');
  };
  mirror(-1.55, 1.85, wall + 0.03);
  mirror(-1.55, 1.25, wall + 0.03);
  mirror(X1 + 0.18, 1.6, 2.02, 1);
  for (const x of [-1.12, 0.12]) {
    s.box(0.12, 0.3, 0.12, x, B + 1.95, wall + 0.07, BLACK);
    s.ball(x, B + 1.93, wall + 0.15, 0.06, '#fff0d0', K.glow);
  }
  // гирлянда вдоль свеса и по фронтону
  for (let i = 0; i <= 46; i++) {
    const x = -EAVE + (i * 2 * EAVE) / 46;
    s.ball(x, y(x) - 0.24 - (i % 3) * 0.07, NOSE - 0.03, 0.022, '#ffe2a8', K.glow);
  }
  const lamp = s.W(-0.5, 3.6);
  LAMPS.push([lamp[0], lamp[1], 2.9, 2]);
}

// ── комнаты ──
const LIGHT = ['#b7a383', '#ae9a79', '#c0ad8e', '#a69170'];
const ROOMS = [
  { id: 0, n: 'гостиная', b: [X0 + 0.16, X1 - 0.16, MID + 0.13, Z1 - 0.16], floor: ['#6c645b', P.plank] },
  { id: 1, n: 'спальня', b: [X0 + 0.16, -0.05, Z0 + 0.16, MID - 0.13], floor: ['#6c645b', P.plank] },
  { id: 2, n: 'ванная', b: [0.13, X1 - 0.16, Z0 + 0.16, MID - 0.13], floor: ['#77756f', P.tile] },
];
const LADDER = [-1.6, -0.95, 1.05, 9]; // от, до, где нижняя ступень, сколько их
function furnish(id, { side, mid, own }) {
  if (id === 0) {
    side('sofa', 's', -2.95, 0.05, { c: '#b98a1e' });
    side('armchair', 'w', -0.35, 0.05, { c: '#23543c' });
    side('clock', 'w', -0.6);
    side('fridge', 'n', 2.45);
    own((q) => { // чугунная печка на железном листе, за ней серая плитка
      q.box(1.05, 1.5, 0.04, 0.42, 0.75, MID + 0.16, '#6d7072', P.tile);
      q.box(0.95, 0.015, 0.95, 0.42, 0.01, MID + 0.6, '#45484a', P.tile);
      q.box(0.56, 0.6, 0.42, 0.36, 0.52, MID + 0.42, '#161718', P.gloss);
      q.box(0.62, 0.04, 0.48, 0.36, 0.84, MID + 0.42, '#1d1f20', P.gloss);
      q.box(0.36, 0.3, 0.02, 0.36, 0.54, MID + 0.64, '#070708', P.gloss);
      q.box(0.28, 0.1, 0.012, 0.36, 0.46, MID + 0.652, '#ff8a2c', P.lamp);
      for (const x of [0.12, 0.6]) {
        for (const z of [0.26, 0.58]) q.box(0.04, 0.24, 0.04, x, 0.12, MID + z, '#161718', P.gloss);
      }
      q.cyl(0.075, 0.075, 4.3, 0.36, 3, MID + 0.42, '#161718', P.gloss, 10);
      for (let i = 0; i < 6; i++) {
        q.cyl(0.05, 0.05, 0.34, 0.84, 0.07 + (i >> 1) * 0.1, MID + 0.36 + (i % 2) * 0.11, '#b59063', 0, 7, Math.PI / 2);
      }
    }, [0.05, MID + 0.16, 0.7, MID + 0.66, 0.9]);
    own((q) => { // лестница наверх
      const [a, b, z0, n] = LADDER, run = (z0 - MID) / n, l = Math.hypot(LOFT, z0 - MID);
      for (const x of [a, b]) {
        q.box(0.06, 0.16, l + 0.1, x, LOFT / 2 - 0.05, (z0 + MID) / 2, '#a57f4e', 0, Math.atan2(LOFT, z0 - MID));
      }
      for (let i = 0; i < n - 1; i++) {
        q.box(b - a, 0.045, 0.2, (a + b) / 2, ((i + 1) * LOFT) / n - 0.02, z0 - (i + 0.5) * run, '#b98f5a');
      }
    });
    own((q) => { // кухня вдоль окна: серо-зелёные шкафы, столешница из дерева
      const x0 = 0.32, x1 = X1 - 0.18, z = Z1 - 0.46, w = x1 - x0;
      q.box(w, 0.8, 0.54, (x0 + x1) / 2, 0.44, z, '#6f7f74', P.gloss);
      for (let i = 0; i < 4; i++) {
        q.box(w / 4 - 0.03, 0.7, 0.015, x0 + (w * (i + 0.5)) / 4, 0.46, z - 0.278, '#7b8b80', P.gloss);
        q.box(0.1, 0.018, 0.02, x0 + (w * (i + 0.5)) / 4, 0.74, z - 0.295, '#b3925c', P.gloss);
      }
      q.box(w + 0.03, 0.045, 0.6, (x0 + x1) / 2, 0.865, z, '#a8774a', P.plank);
      q.box(0.5, 0.012, 0.38, 1.05, 0.89, z, '#2a2c2e', P.gloss);
      q.cyl(0.014, 0.014, 0.3, 1.05, 1.03, z + 0.2, '#101112', P.gloss, 6);
      q.box(0.02, 0.02, 0.18, 1.05, 1.18, z + 0.12, '#101112', P.gloss);
      q.box(0.2, 0.32, 0.24, 2.55, 1.05, z + 0.05, '#141516', P.gloss); // кофеварка
      q.cyl(0.055, 0.055, 0.12, 2.55, 0.96, z - 0.12, '#30363a', P.gloss, 10);
      q.box(0.02, 0.34, 0.24, 1.98, 1.06, z + 0.2, '#b98a55', 0, 0, 0, 0.12);
      q.cyl(0.12, 0.07, 0.07, 1.6, 0.925, z - 0.06, '#d2cfc4', P.gloss, 12);
      for (let i = 0; i < 5; i++) {
        q.ball(0.04, 1.56 + (i % 3) * 0.05, 0.98, z - 0.1 + (i >> 1) * 0.05, ['#c9a227', '#b8402c', '#7f9a3a'][i % 3]);
      }
    }, [0.3, Z1 - 0.74, X1 - 0.16, Z1 - 0.16, 0.9]);
    own((q) => { // лавка с подушками под боковым окном
      q.box(0.46, 0.44, 1.65, X1 - 0.42, 0.22, 0.52, '#c9c8c0', P.gloss);
      q.box(0.48, 0.07, 1.67, X1 - 0.42, 0.475, 0.52, '#8b8880', P.cloth);
      for (const [z, c] of [[-0.1, '#6a6f52'], [0.5, '#c5bda8'], [1.1, '#6a6f52']]) {
        q.box(0.12, 0.34, 0.38, X1 - 0.27, 0.68, z, c, P.cloth, 0, 0, 0.2);
      }
    }, [X1 - 0.68, -0.32, X1 - 0.16, 1.36, 0.5]);
    own((q) => { // круглый стол и три бирюзовых стула
      const x = 1.42, z = 0.52, T = '#1d5f5c';
      q.cyl(0.5, 0.5, 0.035, x, 0.75, z, '#77756d', P.gloss, 26);
      q.cyl(0.05, 0.05, 0.72, x, 0.37, z, '#5d5f5e', P.gloss, 10);
      q.cyl(0.28, 0.1, 0.05, x, 0.03, z, '#5d5f5e', P.gloss, 14);
      q.cyl(0.04, 0.06, 0.2, x, 0.87, z, '#d0cbbd', P.gloss, 10);
      for (let i = 0; i < 9; i++) {
        q.ball(
          0.05,
          x + Math.sin(i * 2.4) * 0.09,
          1.02 + (i % 3) * 0.05,
          z + Math.cos(i * 2.4) * 0.09,
          [
            '#6b7f8e',
            '#5b7047',
            '#a9a596',
          ][i % 3],
          P.leaf,
        );
      }
      for (const a of [2.5, 3.9, 5.3]) {
        const c = Math.sin(a), d = Math.cos(a), X = x + c * 0.66, Z = z + d * 0.66;
        q.box(0.38, 0.03, 0.36, X, 0.45, Z, T, P.gloss, 0, a);
        q.box(0.34, 0.05, 0.32, X, 0.49, Z, '#4a4644', P.cloth, 0, a);
        q.box(0.38, 0.26, 0.025, X + c * 0.17, 0.78, Z + d * 0.17, T, P.gloss, 0, a);
        for (const e of [-0.17, 0.17]) {
          q.box(0.025, 0.9, 0.025, X + c * 0.17 + d * e, 0.45, Z + d * 0.17 - c * e, T, P.gloss, 0, a);
          q.box(0.025, 0.46, 0.025, X - c * 0.15 + d * e, 0.23, Z - d * 0.15 - c * e, T, P.gloss, 0, a);
        }
      }
      // абажуры из бахромы
      for (const [dx, dz, y] of [[0, 0, 2.05], [-0.55, 0.45, 2.3]]) {
        q.cyl(0.006, 0.006, 1.6, x + dx, y + 1, z + dz, '#2a2a2a', 0, 5);
        for (const [w, h, u] of [[0.24, 0.16, 0], [0.18, 0.16, -0.12], [0.12, 0.14, -0.23]]) {
          q.cyl(w * 0.96, w, h, x + dx, y + u, z + dz, '#c4b799', P.cloth, 18);
        }
        q.ball(0.05, x + dx, y - 0.32, z + dz, '#ffe9c0', P.lamp);
      }
    }, [1.05, 0.15, 1.79, 0.89, 0.8]);
    own((q) => { // круглый ковёр, пуф сотами, бумажная звезда, медный торшер
      q.cyl(1.05, 1.05, 0.016, -2.75, 0.012, 0.42, '#bdb5a3', P.cloth, 34);
      q.cyl(0.8, 0.8, 0.018, -2.75, 0.014, 0.42, '#c9c2b2', P.cloth, 34);
      q.cyl(0.27, 0.27, 0.36, -2.35, 0.19, 0.3, '#c79a25', P.cloth, 20);
      for (let i = 0; i < 20; i++) {
        q.box(0.035, 0.3, 0.02, -2.35 + Math.sin(i * 0.314) * 0.27, 0.19, 0.3 + Math.cos(i * 0.314) * 0.27, '#a97f18');
      }
      for (let i = 0; i < 9; i++) q.box(0.8, 0.012, 0.09, -0.5, 0.012, 1.3 + i * 0.09, i % 2 ? '#cfccc2' : '#1c1c1e');
      q.cyl(0.006, 0.006, 1.6, -2.75, 3.1, 0.6, '#2a2a2a', 0, 5);
      for (let i = 0; i < 9; i++) {
        const a = i * 0.698, y = 2.3;
        q.box(
          0.2,
          0.34,
          0.2,
          -2.75 + Math.sin(a) * 0.12,
          y + Math.cos(a) * 0.12,
          0.6,
          '#f3e4c4',
          P.lamp,
          a,
          a * 0.7,
          a,
        );
      }
      q.cyl(0.13, 0.13, 0.02, -4.1, 0.02, 1.95, '#a8843f', P.gloss, 14);
      q.cyl(0.012, 0.012, 1.45, -4.1, 0.74, 1.95, '#a8843f', P.gloss, 7);
      q.cyl(0.16, 0.03, 0.24, -4.1, 1.5, 1.95, '#b58f45', P.gloss, 16);
    });
  } else if (id === 1) {
    side('bed2', 'e', -2.85, 0, { c: '#1b1b1e' });
    side('wardrobe', 'w', -1.95 + 0.15, 0, { c: '#cbc9c1' });
    side('chest', 'n', -1.05, 0, { c: '#cfcdc5' });
    mid('mat', -2.6, -2.8, 1);
    own((q) => {
      for (const z of [-3.25, -2.45]) q.box(0.12, 0.34, 0.5, -0.42, 0.72, z, '#c79a25', P.cloth, 0, 0, 0.3);
      for (const [z, a, b] of [[-3.3, '#b9ae97', '#8c4a35'], [-2.4, '#a9a58c', '#4b5f45']]) {
        q.box(0.02, 1.15, 0.72, -0.09, 1.75, z, a, P.cloth);
        q.box(0.025, 0.7, 0.36, -0.1, 1.68, z, b, P.leaf);
        q.ball(0.13, -0.1, 2.08, z, '#6b4433', 0, 0.12, 1.2, 0.9);
      }
      q.box(0.5, 0.68, 0.02, -1.05, 1.62, Z0 + 0.18, '#d2ab2c');
      q.box(0.3, 0.42, 0.025, -1.05, 1.62, Z0 + 0.185, '#c46f86', P.leaf);
      q.cyl(0.05, 0.07, 0.2, -1.36, 0.95, Z0 + 0.36, '#c9a227', P.gloss, 12);
      for (let i = 0; i < 9; i++) q.box(0.008, 0.34, 0.008, -1.36, 1.2, Z0 + 0.36, '#c08a8f', 0, (i - 4) * 0.09, i, 0);
    });
  } else {
    side('tub', 'e', -3.3);
    side('basin', 'n', 0.75);
    side('toilet', 'w', -2.3);
    side('washer', 'w', -3.1);
  }
}

export function logHouse(E, c, u) {
  const { scene, city, T } = E, s = makeSite(E, c, u, 420), glass = [];
  const q0 = new THREE.Matrix4().makeRotationY(s.a).setPosition(c[0], 0, c[1]), clock = { value: 0 };
  outside(s, glass);
  s.done();
  // стёкла и белая дверь
  const pane = new THREE.MeshStandardMaterial({
    color: '#10171c',
    roughness: 0.07,
    transparent: true,
    emissive: '#ffb46a',
    emissiveIntensity: 0,
  });
  const M = reach(new THREE.Mesh(merge(glass).applyMatrix4(q0), pane), 420);
  M.userData.home = c;
  scene.add(M);
  const [, , d0, d1] = HOLES[0], W = '#e3e2dc', leafG = [box(d1 - d0, 2.06, 0.05, (d1 - d0) / 2, 1.03, 0, W)];
  for (const x of [0.25, 0.65]) {
    for (const [y, h] of [[0.42, 0.55], [1.02, 0.42], [1.62, 0.55]]) {
      leafG.push(box(0.28, h, 0.02, x, y, 0.025, '#cfcec7'), box(0.2, h - 0.08, 0.025, x, y, 0.028, W));
    }
  }
  leafG.push(box(0.04, 0.03, 0.14, 0.83, 1.02, 0, '#1b1c1e'));
  for (let i = 0; i < 16; i++) { // венок
    const a = i * 0.393;
    leafG.push(
      box(
        0.11,
        0.05,
        0.05,
        0.45 + Math.cos(a) * 0.17,
        1.52 + Math.sin(a) * 0.17,
        0.06,
        i % 3 ? '#4f6a3c' : '#a8875a',
        0,
        0,
        a + 1,
      ),
    );
  }
  const leaf = new THREE.Mesh(merge(leafG), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
  const root = new THREE.Group();
  leaf.castShadow = true;
  leaf.userData.live = true;
  leaf.position.set(d0, B, Z1 - 0.02);
  root.applyMatrix4(q0);
  root.add(leaf);
  scene.add(root);
  const door = { k: 0, at: s.W((d0 + d1) / 2, Z1), seg: s.wall(d0, Z1, d1, Z1, B + 2.1, -0.05) };

  // ── столкновения: стены, пол, лестница, второй уровень ──
  const cut = (axis, at, lo, hi, top) => {
    let from = lo;
    const go = (a, b) =>
      b - a > 0.02 && (axis === 'z' ? s.wall(a, at, b, at, B + top, -0.05) : s.wall(at, a, at, b, B + top, -0.05));
    for (const h of HOLES.filter((h) => h[0] === axis && h[1] === at && !h[6]).sort((a, b) => a[2] - b[2])) {
      go(from, h[2]);
      from = h[3];
    }
    go(from, hi);
  };
  cut('z', Z1, X0, X1, 5.2);
  cut('z', Z0, X0, X1, 5.2);
  cut('x', X0, Z0, Z1, 5.2);
  cut('x', X1, Z0, Z1, 5.2);
  cut('z', MID, X0, X1, LOFT - 0.5); // ниже настила, иначе с последней ступеньки не шагнуть
  s.wall(0.04, Z0, 0.04, MID, B + LOFT - 0.1, -0.05);
  s.floor(X0, X1, Z0, Z1 + 0.1, B);
  s.floor(X0, PORCH, Z1, FRONT, B);
  s.floor(X1, PORCH, -1.6, Z1, B);
  const [la, lb, lz, ln] = LADDER, run = (lz - MID) / ln, KNEE = 2.9;
  for (let i = 0; i < ln - 1; i++) {
    s.floor(la, lb, lz - (i + 1) * run - 0.05, lz - i * run, B + ((i + 1) * LOFT) / ln);
  }
  s.floor(-KNEE - 0.2, X1, Z0, MID + run + 0.03, B + LOFT);
  const high = (ax, az, bx, bz, h = 1) => (s.wall(ax, az, bx, bz, B + LOFT + h, B + LOFT - 0.05).cam = false);
  high(-KNEE, Z0, -KNEE, MID, 1.6);
  high(2.75, Z0, 2.75, MID, 1.6);
  high(-KNEE, MID + 0.05, la, MID + 0.05);
  high(lb, MID + 0.05, X1, MID + 0.05);

  const ring = ([a, b, d, e, h]) => {
    if (h < 0.3) return;
    const L = [[a, b], [d, b], [d, e], [a, e]];
    L.forEach((v, i) => (s.wall(...v, ...L[(i + 1) % 4], B + Math.min(1.6, h), B - 0.4).cam = false));
  };
  for (const q of ROOMS) {
    const [x0, x1, z0, z1] = q.b;
    furnish(q.id, {
      own: (_, a) => a && ring(a),
      side: (n, d, at, off = 0) => {
        const [w, t, h, mode] = ITEMS[n].size;
        if (mode === 'hang') return;
        ring(
          d === 'n'
            ? [at - w / 2, z0 + off, at + w / 2, z0 + off + t, h]
            : d === 's'
            ? [at - w / 2, z1 - off - t, at + w / 2, z1 - off, h]
            : d === 'w'
            ? [x0 + off, at - w / 2, x0 + off + t, at + w / 2, h]
            : [x1 - off - t, at - w / 2, x1 - off, at + w / 2, h],
        );
      },
      mid: (n, x, z, t) => {
        const [w, d, h, mode] = ITEMS[n].size, a = t ? [d, w] : [w, d];
        if (mode !== 'rug') ring([x - a[0] / 2, z - a[1] / 2, x + a[0] / 2, z + a[1] / 2, h]);
      },
    });
  }

  function build() {
    const kit = new Kit(), r = rng(311), base = new THREE.Matrix4().makeTranslation(0, B, 0), t = { euro: 1 };
    const v4 = (L) => L.map((q) => new THREE.Vector4(q[0], B + q[1], q[2], q[3]));
    const win = v4([[-0.4, 1.5, Z1, 1], [-2.9, 1.4, Z0, 1], [1.85, 1.6, Z0, 1], [0, 3.6, Z0, 1]]);
    const lamp = v4([[-0.7, 2.35, 0.5, 1], [-2.4, 2.2, -2.8, 1], [1.4, 2.2, -2.8, 1], [0, 4.1, -2.8, 1]]);
    kit.m.copy(base);
    const log = (axis, at, a, b, y, off, id, k = 1) => {
      kit.room = id;
      const c = LIGHT[Math.floor(r() * 4)], m = (a + b) / 2;
      if (axis === 'z') kit.cyl(R * k, R * k, b - a, m, y, at + off, c, 0, 9, 0, Math.PI / 2);
      else kit.cyl(R * k, R * k, b - a, at + off, y, m, c, 0, 9, Math.PI / 2, 0);
    };
    // светлая сторона каждого бревна чуть выступает из тёмной
    for (const [axis, at, half] of WALLS) {
      const inn = (at === Z1 || at === X1 ? -1 : 1) * 0.045;
      for (const [a0, b0, y] of rows(axis, at, half)) {
        const w = axis === 'z' && y > TOP - 0.2 ? 0.15 : 0, a = a0 - (a0 < 0 && w), b = b0 + (b0 > 0 && b0 !== X1 && w);
        if (axis === 'x') {
          if (b > MID) log(axis, at, Math.max(a, MID), b, y, inn, 0);
          if (a < MID) log(axis, at, a, Math.min(b, MID), y, inn, y > LOFT ? 3 : at === X0 ? 1 : 2);
        } else if (at === Z1) log(axis, at, a, b, y, inn, 0);
        else if (y > LOFT) log(axis, at, a, b, y, inn, 3);
        else {
          if (a < 0) log(axis, at, a, Math.min(b, 0), y, inn, 1);
          if (b > 0) log(axis, at, Math.max(a, 0), b, y, inn, 2);
        }
      }
    }
    for (const [a, b, y] of rows('z', MID)) {
      log('z', MID, a, b, y, 0.03, 0);
      if (a < 0) log('z', MID, a, Math.min(b, 0), y, -0.03, 1);
      if (b > 0) log('z', MID, Math.max(a, 0), b, y, -0.03, 2);
    }
    // перегородка ванной
    kit.room = 1;
    kit.quad([-0.04, 0, Z0], [0, 0, MID - Z0], [0, LOFT, 0], [-1, 0, 0], '#bdb7a8', 0);
    kit.room = 2;
    kit.quad([0.12, 0, MID], [0, 0, Z0 - MID], [0, LOFT, 0], [1, 0, 0], '#a9b3b0', P.tile);
    for (const q of ROOMS) {
      const [x0, x1, z0, z1] = q.b;
      kit.room = q.id;
      kit.quad([x0 - 0.2, 0, z1 + 0.2], [x1 - x0 + 0.4, 0, 0], [0, 0, z0 - z1 - 0.4], [0, 1, 0], ...q.floor);
      if (q.id) {
        kit.quad(
          [x0 - 0.1, LOFT - 0.12, z0],
          [x1 - x0 + 0.2, 0, 0],
          [0, 0, z1 - z0 + 0.1],
          [0, -1, 0],
          '#b3a184',
          P.plank,
        );
      }
    }
    kit.room = 0; // под столом узорная плитка
    for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 8; j++) {
        const c = ['#8f9694', '#b5b1a5', '#5f7076', '#a08d74', '#c0bcb0'][Math.floor(r() * 5)];
        kit.box(0.27, 0.008, 0.27, 0.62 + i * 0.28, 0.006, -0.28 + j * 0.28, c, P.gloss);
        kit.box(
          0.15,
          0.01,
          0.15,
          0.62 + i * 0.28,
          0.006,
          -0.28 + j * 0.28,
          r() < 0.5 ? '#d0ccc0' : '#4b5a60',
          0,
          0,
          0.785,
        );
      }
    }
    // потолок: доски по скату, над вторым уровнем свой свет
    for (const [id, a, b] of [[0, MID, Z1], [3, Z0, MID]]) {
      kit.room = id;
      for (const e of [-1, 1]) {
        const w = e < 0 ? PORCH : X1, h = PORCH * SLOPE, l = Math.hypot(1, SLOPE), n = [-e * SLOPE / l, -1 / l, 0];
        const o = [0, TOP + h - 0.02, e < 0 ? a : b], A = [0, 0, e < 0 ? b - a : a - b];
        kit.quad(o, A, [e * w, -w * SLOPE, 0], n, '#b3a184', P.plank);
      }
      kit.cyl(0.13, 0.13, b - a, 0, TOP + PORCH * SLOPE - 0.16, (a + b) / 2, '#4b4e50', P.cloth, 10, Math.PI / 2);
    }
    kit.room = 3; // настил и перила второго уровня
    kit.quad([X0, LOFT, MID + 0.1], [X1 - X0, 0, 0], [0, 0, Z0 - MID - 0.1], [0, 1, 0], '#a58455', P.plank);
    kit.box(X1 - X0, 0.12, 0.05, (X0 + X1) / 2, LOFT - 0.05, MID + 0.12, '#a58455', P.plank);
    for (const [a, b] of [[-KNEE, la], [lb, 2.75]]) {
      kit.box(b - a, 0.06, 0.07, (a + b) / 2, LOFT + 0.9, MID + 0.06, '#8d6b41');
      for (let i = 0; i <= Math.round((b - a) / 0.16); i++) {
        kit.box(0.035, 0.9, 0.035, a + i * 0.16, LOFT + 0.45, MID + 0.06, '#a58455');
      }
    }
    // толстые серые балки
    kit.room = 0;
    kit.cyl(0.15, 0.15, X1 - X0, (X0 + X1) / 2, LOFT + 0.02, 1.35, '#45494b', P.cloth, 12, 0, Math.PI / 2);
    for (const x of [-2.1, 2]) {
      kit.cyl(0.13, 0.13, Z1 - MID, x, LOFT + 0.22, (MID + Z1) / 2, '#4b4e50', P.cloth, 12, Math.PI / 2);
    }
    // откосы, подоконники, шторы
    for (const [axis, at, a, b, y0, y1, w] of HOLES) {
      const d = at === Z1 || at === X1 ? -1 : 1, m = (a + b) / 2;
      const id = at === Z1 || (axis === 'x' && a > MID) || at === MID ? 0 : y0 > 3 ? 3 : axis === 'z' && a > 0 ? 2 : 1;
      kit.room = id;
      const bar = (e, ww, y, h, dd, off, c, k = 0) =>
        axis === 'z' ? kit.box(ww, h, dd, e, y, at + d * off, c, k) : kit.box(dd, h, ww, at + d * off, y, e, c, k);
      const F = at === MID && a < 0 ? '#1a1b1d' : '#d3d1c8';
      for (const e of [a - 0.09, b + 0.09]) bar(e, 0.2, (y0 + y1) / 2, y1 - y0 + 0.1, 0.04, 0.19, F, P.gloss);
      bar(m, b - a + 0.38, y1 + 0.08, 0.16, 0.04, 0.19, F, P.gloss);
      if (at === MID) {
        kit.room = a < 0 ? 1 : 2;
        for (const e of [a - 0.05, b + 0.05]) bar(e, 0.12, y1 / 2, y1 + 0.1, 0.04, -0.19, F, P.gloss);
        bar(m, b - a + 0.22, y1 + 0.06, 0.12, 0.04, -0.19, F, P.gloss);
        continue;
      }
      if (!w) continue;
      bar(m, b - a + 0.2, y0 - 0.02, 0.04, 0.3, 0.16, '#d6d4cb', P.gloss);
      if (id > 1) continue;
      const over = axis === 'z' && a > 0, C = over ? null : at === X1 ? '#5f6338' : id ? '#8a8c8e' : '#4c6072';
      if (!C) continue;
      const lo = at === X1 ? 0.6 : 0.06, hi = 2.34;
      for (const e of [-1, 1]) {
        for (let j = 0; j < 6; j++) {
          bar(
            (e < 0 ? a : b) + e * (0.22 - j * 0.065),
            0.07,
            (lo + hi) / 2,
            hi - lo,
            0.05,
            0.25 + (j % 2) * 0.03,
            C,
            P.cloth,
          );
        }
      }
      bar(m, b - a + 0.75, hi + 0.03, 0.03, 0.03, 0.26, '#1c1d1f', P.gloss);
    }
    // стеклянные створки спальни распахнуты, у ванной белая дверь
    for (const [x, e] of [[-3.3, -1], [-1.9, 1]]) {
      kit.room = 1;
      const z = MID - 0.2 - 0.34;
      for (const y of [0.05, 1.05, 2.03]) kit.box(0.04, 0.07, 0.68, x + e * 0.02, y, z, '#1a1b1d', P.gloss);
      for (const q of [-0.33, 0, 0.33]) kit.box(0.04, 2.02, 0.05, x + e * 0.02, 1.04, z + q, '#1a1b1d', P.gloss);
      for (let j = 0; j < 9; j++) {
        kit.box(0.03, 1.9, 0.06, x + e * (0.05 + (j % 2) * 0.02), 1.03, z - 0.28 + j * 0.07, '#85878a', P.cloth);
      }
    }
    kit.room = 2;
    kit.box(0.05, 2.02, 0.76, 1.87, 1.03, MID - 0.56, '#d3d1c8', P.gloss);
    kit.room = 3; // наверху два матраса, ковёр и лампа
    for (const [x, c] of [[-1.5, '#7f8a6a'], [1.5, '#b98a1e']]) {
      kit.box(1.2, 0.2, 1.95, x, LOFT + 0.11, -3.05, '#c4c0b2', P.cloth);
      kit.box(1.24, 0.09, 1.3, x, LOFT + 0.24, -2.72, c, P.cloth);
      for (const e of [-0.28, 0.28]) kit.box(0.46, 0.13, 0.34, x + e, LOFT + 0.28, -3.8, '#d2cec2', P.cloth, 0.15);
    }
    kit.box(1, 0.014, 1.6, 0, LOFT + 0.012, -2.7, '#8d8672', P.cloth);
    kit.cyl(0.14, 0.1, 0.2, 0, LOFT + 0.14, -3.75, '#ffe6b8', P.lamp, 12);
    kit.room = 1;
    kit.cyl(0.2, 0.13, 0.2, -2.4, 2.3, -2.8, '#ffe9c4', P.lamp, 16);
    kit.room = 2;
    kit.cyl(0.13, 0.17, 0.07, 1.4, 2.45, -2.8, '#fff2cf', P.lamp, 14);
    for (const q of ROOMS) {
      const [x0, x1, z0, z1] = q.b;
      kit.room = q.id;
      furnish(q.id, {
        own: (f) => {
          kit.m.copy(base);
          f(kit);
        },
        side: (name, d, e, off = 0, o = {}) => {
          const px = d === 'w' ? x0 + off : d === 'e' ? x1 - off : e,
            pz = d === 'n' ? z0 + off : d === 's' ? z1 - off : e;
          kit.m.copy(base).multiply(mat0.makeRotationY(TURN[d]).setPosition(px, 0, pz));
          ITEMS[name].make(kit, r, { ...o, t });
        },
        mid: (name, x, z, turn, o = {}) => {
          kit.m.copy(base).multiply(mat0.makeRotationY(turn ? Math.PI / 2 : 0).setPosition(x, 0, z));
          ITEMS[name].make(kit, r, { ...o, t });
        },
      });
    }
    const mesh = new THREE.Mesh(
      kit.geometry(1),
      new THREE.ShaderMaterial({
        vertexColors: true,
        vertexShader,
        fragmentShader,
        uniforms: {
          tN: { value: T.noise },
          uSky: N.sky,
          uT: clock,
          uF: { value: B },
          uW: { value: win },
          uL: { value: lamp },
          uC: { value: win.map(() => new THREE.Color('#ffdcb6')) },
        },
      }),
    );
    const g = new THREE.Group();
    g.add(mesh);
    g.applyMatrix4(q0);
    scene.add(g);
    g.updateMatrixWorld(true);
    return { g, lamp };
  }

  let dead = false, h = null;
  const api = {
    at: c,
    built: null,
    gone: null,
    inside(x, z, y) {
      if (dead || y < B - 0.3 || y > B + 5) return false;
      const dx = x - c[0], dz = z - c[1], a = dx * u[0] + dz * u[1], b = -dx * u[1] + dz * u[0];
      return a > X0 && a < X1 && b > Z0 && b < Z1;
    },
    update(p, dt) {
      const d = Math.hypot(p.x - c[0], p.z - c[1]);
      dead = !!api.fallen?.();
      M.visible = !dead;
      if (h && (dead || d > 48 || p.y > 40)) {
        api.gone?.(h.g);
        for (const m of h.g.children) m.geometry.dispose(), m.material.dispose();
        h.g.removeFromParent();
        h = null;
      } else if (!h && !dead && d < 34 && p.y < 30) {
        h = build();
        api.built?.(h.g);
      }
      const dark = N.n.value;
      if (h) {
        clock.value += dt;
        for (const l of h.lamp) l.w = 0.45 + 0.55 * dark;
      }
      pane.opacity = h ? 0.2 : 1;
      pane.emissiveIntensity = h ? 0 : dark * 0.55;
      root.visible = !dead && d < 160;
      const e = Math.hypot(p.x - door.at[0], p.z - door.at[1]) < 2 && Math.abs(p.y - B) < 1.6 ? 1 : 0;
      if (door.k !== e) {
        if (door.k === 0 || door.k === 1) api.sound?.(e ? 'creak' : 'slam', door.at);
        door.k += Math.sign(e - door.k) * Math.min(Math.abs(e - door.k), dt * 2.6);
        leaf.rotation.y = door.k * door.k * (3 - 2 * door.k) * 1.75;
      }
      door.seg.y1 = door.k > 0.45 || dead ? -99 : B + 2.1;
    },
  };
  return api;
}
