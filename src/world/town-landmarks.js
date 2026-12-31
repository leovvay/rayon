// Здания и места, которые в других городах одни такие: дворец с парком, набережная, мост, дома на своих улицах.
// Всё нарисовано вручную по виду с улицы. Место узнаём по точке внутри контура дома.
import { FLOOR, HU, HV, makeRooms, ROOM } from './town-rooms.js';
import * as THREE from 'three';
import { PLACE, PLACES } from './area.js';
import { inside } from './collision.js';
import { LAMPS } from './daytime.js';
import { K, makeSite } from './town-kit.js';
import { logHouse } from './log-house.js';
import { AXIS, HOME, inPlot } from './village-plot.js';
import { riverBend } from './village-river.js';
import { plotYard } from './village-yard.js';
import { OLD, OLD_BUILD, OLD_OPEN, OLD_TREES, oldStreet } from './town-old.js';
import { frameOf, FRONT, HOUSES, inShed, onStreet, SHEDS, spotAt, usedUp, YARDS } from './town-street.js';

const KEY = PLACES[PLACE].of || PLACE;
// [город, точка внутри контура, высота стен, цвет обломков, что строим, где крыша, если внутри есть второй уровень]
const LIST = [
  ['gomel', 6147, -133, 13.2, '#d9b56a', 'palace'],
  ['gomel', 6165, -124, 1.6, '#b7b1a5', 'grotto'],
  ['gomel', 6358, -690, 9, '#dcc48a', 'riverside'],
  ['gomel', 5560, -462, 42, '#6d7f92', 'office'],
  ['gomel', 5505, -470, 8.4, '#c4beb1', 'podium'],
  ['gomel', 4709, -1195, 16.2, '#e4e3dc', 'avenue'],
  ['gomel', 6315, -2289, 5.4, '#2a2c2e', 'hangar'],
  ['gomel', 3740, 2022, 27.4, '#8b8a86', 'panels'],
  ['gomel', 3702.7, 1983.7, 27.4, '#8b8a86', 'panels'],
  ['gomel', 3777, 2062, 27.4, '#8b8a86', 'panels'],
  ...OLD.map((q) => ['gomel', ...q]),
  ['hoiniki', 6339, -949, 10.2, '#d9d2c2', 'lowrise'],
  ['hoiniki', 7755, -1769, 3.1, '#a9a69c', 'greyhouse'],
  ['hoiniki', 7571, -1597, 3.4, '#e2dccb', 'bighouse'],
  ['hoiniki', 7614.3, -1579.1, 3.4, '#cfc4ae', 'nextdoor'],
  ['hoiniki', 7564.9, -1555.6, 3.3, '#b9ad97', 'oldlong'],
  ['buhalovka', 2939, -285, 3.4, '#3d444b', 'cabin', 6.1],
].filter((q) => q[0] === KEY);
// где лес и аллеи не сажаем: вид на здание открыт, площадки свободны [x, z, радиус]
const OPEN = {
  gomel: [
    [6118, -150, 17],
    [6101, -166, 9],
    [6088, -177, 11],
    [6097, -128, 9],
    [6134, -178, 9],
    [6187, -343, 25],
    [6235, -335, 8],
    [6380, -688, 19],
    [6309, -508, 9],
    [6318, -505, 7],
    [6328, -504, 7],
    [6338, -502, 7],
    [6303, -2300, 11],
    [6292, -2281, 11],
    ...OLD_OPEN,
  ],
  hoiniki: [
    [7571, -1597, 15],
    [7560, -1583, 13],
    [7576, -1580, 11],
    [7549, -1592, 8],
    [7592, -1589, 9],
    [7568, -1627, 9],
    [7578, -1621, 9],
    [7587, -1614, 9],
    [7597, -1608, 9],
    [7605, -1603, 7],
    [7575, -1637, 12],
    [7590, -1630, 12],
    [7604, -1621, 12],
    [7614, -1579, 13],
  ],
}[KEY] || [];
// посажено руками: садик между домами и старые деревья через улицу [x, z, порода, размер]
export const GROVE = {
  gomel: OLD_TREES,
  hoiniki: [
    [7587.6, -1595.4, 'apple', 0.95],
    [7592.4, -1592.6, 'apple', 1.1],
    [7597.8, -1590.8, 'apple', 0.85],
    [7585.8, -1589.2, 'apple', 1.05],
    [7591.2, -1586.4, 'apple', 0.9],
    [7596.4, -1583.8, 'apple', 1],
    [7534.5, -1607.5, 'linden', 1.1],
    [7540.2, -1617.6, 'maple', 1.05],
    [7528.6, -1599.4, 'birch', 1.1],
    [7546.4, -1628.6, 'linden', 0.95],
  ],
}[KEY] || [];
// огороды за сараями и мелочи во дворе [вид, x, z, куда смотрит, цвет]
export const PLOTS = {
  hoiniki: [
    ['potato', 7571.4, -1637.2],
    ['potato', 7576.0, -1634.2],
    ['potato', 7580.6, -1631.2],
    ['greens', 7585.6, -1628.4],
    ['potato', 7590.6, -1624.8],
    ['potato', 7595.2, -1621.8],
    ['greens', 7600.4, -1618.8],
    ['hothouse', 7606.6, -1614.6],
    ['privy', 7577.4, -1625.6, '#7d8a78'],
    ['well', 7556.4, -1604.6],
    ['tub', 7583.8, -1604.4, '#3f5f7f'],
  ],
}[KEY] || [];
// тут своя плитка: трава сквозь неё не растёт [x, z, радиус]
export const TILED = { gomel: OLD_OPEN }[KEY] || [];
export const openGround = (x, z) =>
  usedUp(x, z) || inPlot(x, z) || OPEN.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2]);
export function special(P) {
  const q = LIST.find((q) => inside(q[1], q[2], P));
  if (q) {
    return {
      top: q[3],
      tone: q[4],
      kind: q[5],
      x: q[1],
      z: q[2],
      open: q[5] === 'bighouse' || q[5] === 'cabin',
      roof: q[6],
      bare: Object.hasOwn(OLD_BUILD, q[5]), // фасад по снимкам: киоски на него не лепим
    };
  }
  const look = HOUSES.find((q) => inside(q[0], q[1], P)); // дом на улице Новой
  return look ? { top: 3.2, tone: look[4], kind: 'rowhouse', x: look[0], z: look[1], look, ring: P } : null;
}
const near = (x, z, L, d) => L.some((q) => Math.hypot(q[0] - x, q[1] - z) < d);
// эти церкви и памятник рисуем сами
export const ownChurch = (P) => KEY === 'gomel' && [[6187, -343], [6234.8, -335]].some((q) => inside(q[0], q[1], P));
export const ownMemo = (x, z) => KEY === 'gomel' && near(x, z, [[6101, -166]], 6);
// ограды у воды: вместо простого забора чугунная решётка с тумбами
export const quay = (P) =>
  KEY === 'gomel' && [[6403.5, -681], [6234.8, -99.9]].some((q) => Math.hypot(q[0] - P[0][0], q[1] - P[0][1]) < 3);

const WHITE = '#efece3', OCHRE = '#d8ba82', BROWN = '#6f4335', TRIM = '#f3f0e8';

// ── общие детали ──
const spot = (dir, at, t, off = 0) =>
  dir === 0 ? [t, at + off] : dir === 1 ? [at + off, t] : dir === 2 ? [t, at - off] : [at - off, t];
// ряд окон или колонн по стене: dir куда смотрит, at где стена, от a до b, n штук
const row = (dir, at, a, b, n, f, off = 0.05) => {
  for (let i = 0; i < n; i++) f(...spot(dir, at, a + ((i + 0.5) * (b - a)) / n, off), i);
};
const flush = (s, dir, x, z, w, h, d, y, color, kind = 0) =>
  // брусок на стене
  s.box(dir % 2 ? d : w, h, dir % 2 ? w : d, x, y, z, color, kind);
function parapet(s, x0, x1, z0, z1, y, h = 1, skip = []) { // балюстрада по краю крыши
  const side = [[0, z1, x0, x1], [1, x1, z0, z1], [2, z0, x0, x1], [3, x0, z0, z1]];
  for (const [dir, at, a, b] of side) {
    if (skip.includes(dir)) continue;
    const n = Math.max(1, Math.round((b - a) / 2.6)), w = (b - a) / n;
    row(dir, at, a, b, n, (x, z) => s.pic('balusters', x, y + h / 2, z, w - 0.36, h, dir), -0.18);
    for (let i = 0; i <= n; i++) {
      const [x, z] = spot(dir, at, a + i * w, -0.18);
      s.box(0.4, h + 0.08, 0.4, x, y + h / 2, z, WHITE);
    }
  }
}
// объём с цоколем и карнизом
function volume(
  s,
  x0,
  x1,
  z0,
  z1,
  base,
  h,
  { wall = OCHRE, plinth = BROWN, eave = 0.45, cap = 0.7, deck = true } = {},
) {
  s.slab(x0 - 0.12, x1 + 0.12, -1.6, base, z0 - 0.12, z1 + 0.12, plinth);
  s.slab(x0, x1, base, h, z0, z1, wall);
  s.slab(x0 - 0.2, x1 + 0.2, base - 0.02, base + 0.22, z0 - 0.2, z1 + 0.2, WHITE);
  s.slab(x0 - 0.16, x1 + 0.16, h - cap * 1.7, h - cap, z0 - 0.16, z1 + 0.16, TRIM);
  s.slab(x0 - eave, x1 + eave, h - cap * 0.45, h, z0 - eave, z1 + eave, WHITE);
  s.slab(x0 - eave * 0.6, x1 + eave * 0.6, h - cap * 0.8, h - cap * 0.4, z0 - eave * 0.6, z1 + eave * 0.6, '#dcd7ca');
  if (deck) s.slab(x0 + 0.1, x1 - 0.1, h, h + 0.06, z0 + 0.1, z1 - 0.1, '#6a6d6a', K.seam);
}
function pilaster(s, dir, x, z, y0, y1, w = 1) {
  const m = (y0 + y1) / 2;
  flush(s, dir, x, z, w, y1 - y0, 0.3, m, TRIM);
  flush(s, dir, x, z, w + 0.28, 0.5, 0.44, y0 + 0.25, WHITE);
  flush(s, dir, x, z, w + 0.18, 0.28, 0.42, y1 - 1, WHITE);
  flush(s, dir, x, z, w + 0.4, 0.75, 0.52, y1 - 0.42, WHITE);
}
function column(s, x, z, y0, y1, R = 0.5) {
  const h = y1 - y0;
  s.box(R * 2.7, 0.3, R * 2.7, x, y0 + 0.15, z, WHITE);
  s.lathe(x, y0 + 0.3, z, [
    [R * 1.3, 0],
    [R * 1.32, 0.14],
    [R * 1.05, 0.3],
    [R, 0.5],
    [R * 0.98, h * 0.4],
    [R * 0.84, h - 1.5],
    [R * 0.95, h - 1.4],
    [R * 0.86, h - 1.3],
    [R * 1.1, h - 0.75],
    [R * 1.35, h - 0.55],
  ], TRIM);
  s.box(R * 2.8, 0.26, R * 2.8, x, y1 - 0.13, z, WHITE);
}
function statue(s, x, y, z, k = 1) { // белая фигура в складках на парапете
  s.box(0.6 * k, 0.5 * k, 0.6 * k, x, y + 0.25 * k, z, WHITE);
  s.lathe(
    x,
    y + 0.5 * k,
    z,
    [
      [0.3 * k, 0],
      [0.26 * k, 0.5 * k],
      [0.2 * k, 0.95 * k],
      [0.27 * k, 1.35 * k],
      [0.1 * k, 1.55 * k],
      [0.09 * k, 1.6 * k],
    ],
    '#f1eee6',
    0,
    9,
  );
  s.ball(x, y + 2.22 * k, z, 0.14 * k, '#f1eee6', 0, 1.2);
  s.rod([x + 0.2 * k, y + 1.75 * k, z], [x + 0.42 * k, y + 1.25 * k, z + 0.12 * k], 0.07 * k, '#f1eee6');
}
function lantern(s, x, z, h = 3.7) { // чёрный четырёхгранный фонарь на толстой тумбе
  const C = '#1d1f20';
  s.rod([x, -0.3, z], [x, 1.35, z], 0.17, C, 0.14, 8);
  s.rod([x, 1.35, z], [x, 1.5, z], 0.19, C, 0.12, 8);
  s.rod([x, 1.5, z], [x, h, z], 0.075, C, 0.055, 6);
  for (const d of [0, 1, 2, 3]) {
    const [a, b] = spot(d, d % 2 ? x : z, d % 2 ? z : x, 0.16);
    s.pic('lantern', a, h + 0.28, b, 0.32, 0.5, d, { lit: -1 });
  }
  s.rod([x, h + 0.53, z], [x, h + 0.78, z], 0.3, C, 0.05, 4);
  s.box(0.24, 0.06, 0.24, x, h, z, C);
  s.post(x, z, 0.17);
  LAMPS.push([...s.W(x, z), h + 0.3, 1]);
}
function globes(s, x, z, dir = 0) { // парковый фонарь: два белых шара
  const C = '#2c3a33', cx = Math.cos(dir), cz = Math.sin(dir), h = 3.5;
  s.rod([x, -0.3, z], [x, 0.9, z], 0.11, C, 0.09, 7);
  s.rod([x, 0.9, z], [x, h, z], 0.055, C, 0.045, 6);
  s.rod([x - cx * 0.42, h - 0.1, z - cz * 0.42], [x + cx * 0.42, h - 0.1, z + cz * 0.42], 0.03, C, 0.03, 5);
  for (const e of [-0.42, 0.42]) s.ball(x + cx * e, h + 0.14, z + cz * e, 0.23, '#f4f2ea', K.glow);
  s.post(x, z, 0.12);
  LAMPS.push([...s.W(x, z), h + 0.15, 1]);
}
function bench(s, x, z, a, wood = '#3a3b3c') { // чёрная чугунная скамья с рейками; сидят лицом туда, куда смотрит a
  const co = Math.cos(a), si = Math.sin(a), P = (u, v) => [x + u * co + v * si, z - u * si + v * co];
  for (const v of [-0.12, 0.05, 0.22]) {
    const [i, j] = P(0, v);
    s.box(1.8, 0.05, 0.13, i, 0.46, j, wood, 0, a);
  }
  for (const y of [0.62, 0.78, 0.94]) {
    const [i, j] = P(0, -0.24 - (y - 0.6) * 0.25);
    s.box(1.8, 0.11, 0.04, i, y, j, wood, 0, a);
  }
  for (const u of [-0.84, 0.84]) {
    const [i, j] = P(u, 0);
    s.box(0.06, 0.46, 0.5, i, 0.22, j, '#1b1c1d', 0, a);
    const [m, n] = P(u, -0.27);
    s.box(0.06, 0.62, 0.06, m, 0.7, n, '#1b1c1d', 0, a);
  }
}
const urn = (s, x, z) => { // урна
  s.rod([x, 0, z], [x, 0.62, z], 0.2, '#26282a', 0.24, 10);
  s.rod([x, 0.62, z], [x, 0.66, z], 0.26, '#3b3e40', 0.26, 10);
};
const hedge = (s, x0, x1, z0, z1, h = 0.75) => s.slab(x0, x1, -0.3, h, z0, z1, '#3c5a2c', K.leaf);
const sphereBush = (s, x, z, R) => s.ball(x, R * 0.75, z, R, '#4a6b33', K.leaf, 0.95);
// идём по ломаной шагом step: f(x, z, ux, uz)
const along = (P, step, f, from = step / 2) => {
  let s = from;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
    for (; s < l; s += step) {
      f(a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l, (b[0] - a[0]) / l, (b[1] - a[1]) / l);
    }
    s -= l;
  }
};

// ── дворец ──
function palace(E) {
  const s = makeSite(E, [6147, -133], [-0.5216, 0.8532], 900);
  const facade = (dir, at, a, b, n, base, two, big = 1) => { // ряды окон: высокие внизу, пониже вверху
    row(dir, at, a, b, n, (x, z) => {
      s.pic('tall', x, base + 3.1, z, 2.2 * big, 3.5, dir);
      if (two) s.pic('half', x, base + 7.7, z, 2.2 * big, 2.7, dir);
      flush(s, dir, x, z, 1.1, 0.6, 0.1, base - 0.95, '#2b2422');
    });
  };
  // главный корпус
  const B = 2, H = 13;
  volume(s, -22.4, 21, -12.2, 19.4, B, H, { cap: 1.1, eave: 0.7 });
  volume(s, -10.1, 9.6, -15.8, -12, B, H, { cap: 1.1, eave: 0.7 });
  parapet(s, -22.4, 21, -12.2, 19.4, H, 1.05);
  parapet(s, -10.1, 9.6, -15.8, -12.2, H, 1.05, [0]);
  facade(0, 19.4, -21.6, -5.6, 4, B, true);
  facade(0, 19.4, 4.2, 20.2, 4, B, true);
  facade(1, 21, -2.5, 18.6, 5, B, true);
  facade(1, 21, -11.4, -10, 1, B, true, 0.8);
  facade(3, -22.4, -2.5, 18.6, 5, B, true);
  facade(2, -12.2, -21.6, -10.9, 3, B, true);
  facade(2, -12.2, 10.4, 20.2, 3, B, true);
  row(2, -15.8, -9.4, 8.9, 5, (x, z) => {
    s.pic('arch', x, B + 3.2, z, 2.6, 4.6, 2);
    s.pic('half', x, B + 7.9, z, 2, 2.4, 2);
  });
  for (const x of [-22, -18, -14, -10, -6.2, 4.8, 8.6, 12.6, 16.6, 20.6]) pilaster(s, 0, x, 19.5, B, H - 1.8);
  for (const x of [-22, -17.6, -14, 14, 17.4, 20.6]) pilaster(s, 2, x, -12.3, B, H - 1.8);
  for (const x of [-9.7, -6, -2.3, 1.4, 5.1, 9.2]) pilaster(s, 2, x, -15.9, B, H - 1.8, 0.8);
  for (const z of [-1.6, 2.6, 6.9, 11.1, 15.3, 19]) {
    pilaster(s, 1, 21.1, z, B, H - 1.8);
    pilaster(s, 3, -22.5, z, B, H - 1.8);
  }
  // портик: четыре пары колонн по две, за ними высокая арка входа
  const m = -0.7;
  s.slab(m - 6.4, m + 6.4, -1.6, B, 19.4, 24, BROWN);
  s.slab(m - 6.6, m + 6.6, B - 0.05, B + 0.1, 19.4, 24.2, '#b8aa98', K.paving);
  for (const x of [m - 5.5, m - 3.9, m + 3.9, m + 5.5]) column(s, x, 23, B + 0.05, H - 1.7, 0.56);
  for (const x of [m - 5.5, m + 5.5]) pilaster(s, 0, x, 19.5, B, H - 1.8);
  s.slab(m - 6.5, m + 6.5, H - 1.8, H - 0.7, 19.4, 23.9, TRIM);
  s.slab(m - 7, m + 7, H - 0.7, H, 19.4, 24.4, WHITE);
  s.slab(m - 6.3, m + 6.3, H - 1.86, H - 1.8, 19.4, 23.8, '#e6e0d2');
  s.slab(m - 6.2, m + 6.2, H, H + 1.05, 23.3, 23.9, WHITE);
  for (const x of [m - 5.9, m - 2, m + 2, m + 5.9]) statue(s, x, H + 1.05, 23.6, 1.15);
  for (const x of [-22, 20.6]) for (const z of [19, -11.8]) statue(s, x, H + 1.05, z, 1.05);
  s.pic('door', m, B + 3.4, 19.5, 4, 6.8, 0);
  s.pic('tall', m - 4.6, B + 3, 19.46, 1.5, 3.2, 0);
  s.pic('tall', m + 4.6, B + 3, 19.46, 1.5, 3.2, 0);
  // пандус в обе стороны от портика, с гранитным бортом
  for (const e of [-1, 1]) {
    const x0 = m + e * 6.5, x1 = m + e * 21, z0 = 20.4, z1 = 24;
    s.faces([[[x0, B + 0.1, z0], [x0, B + 0.1, z1], [x1, 0.02, z1], [x1, 0.02, z0]]], '#b8aa98', K.paving);
    for (const z of [z0, z1]) {
      s.faces([[[x0, -1, z], [x1, -1, z], [x1, 0.35, z], [x0, B + 0.45, z]]], '#8f8d86', K.rubble);
      s.faces(
        [[[x0, B + 0.45, z - 0.22], [x1, 0.35, z - 0.22], [x1, 0.35, z + 0.22], [x0, B + 0.45, z + 0.22]]],
        '#a7a49c',
      );
      s.wall(x0, z, x1, z, B + 0.5);
    }
    s.floor(Math.min(x0, x1), Math.max(x0, x1), z0, z1, e > 0 ? [B + 0.1, 0] : [0, B + 0.1]);
  }
  s.floor(m - 6.6, m + 6.6, 19.3, 24.1, B + 0.1);
  s.wall(m - 6.6, 24.1, m + 6.6, 24.1, B + 0.05);
  s.slab(m - 6.6, m + 6.6, B + 0.05, B + 0.4, 23.95, 24.15, '#a7a49c');
  // бельведер: квадратный барабан, низкий купол, шпиль
  const by = H + 0.05, bz = 3;
  volume(s, m - 7, m + 7, bz - 7, bz + 7, by + 0.6, by + 6.2, { plinth: WHITE, eave: 0.55, cap: 0.7 });
  for (const d of [0, 1, 2, 3]) {
    row(
      d,
      d === 0 ? bz + 7 : d === 1 ? m + 7 : d === 2 ? -(7 - bz) : m - 7,
      (d % 2 ? bz : m) - 6,
      (d % 2 ? bz : m) + 6,
      3,
      (x, z) => s.pic('arch', x, by + 2.9, z, 2.3, 3.6, d),
    );
  }
  parapet(s, m - 7, m + 7, bz - 7, bz + 7, by + 6.2, 0.9);
  s.lathe(
    m,
    by + 6.2,
    bz,
    [[5.6, 0], [5.6, 1.3], [5.9, 1.4], [5.5, 1.6], [4.9, 2.6], [3.5, 3.6], [1.7, 4.2], [0.5, 4.4], [0.35, 5.2], [
      0.06,
      5.4,
    ]],
    '#6f8478',
    K.seam,
    28,
  );
  s.rod([m, by + 11.4, bz], [m, by + 15.4, bz], 0.05, '#c9c6bd', 0.03, 5);
  // галереи: колонны, между ними стекло и жёлтые шторы
  for (const [x0, x1, z0, z1] of [[-49.7, -22.4, -8.6, -3.3], [21, 48.5, -9.2, -3.6]]) {
    volume(s, x0, x1, z0, z1, 1.6, 7.2, { eave: 0.4, cap: 0.6 });
    parapet(s, x0, x1, z0, z1, 7.2, 0.95, [1, 3]);
    const n = 9, w = (x1 - x0) / n;
    for (const [d, at] of [[0, z1], [2, z0]]) {
      row(d, at, x0, x1, n, (x, z) => {
        s.pic('drapes', x, 3.9, z, w - 0.5, 4, d);
        flush(s, d, x, z, 0.9, 0.45, 0.1, 0.85, '#2b2422');
      });
      for (let i = 0; i <= n; i++) {
        const [x, z] = spot(d, at, x0 + i * w, 0.1);
        s.rod([x, 1.75, z], [x, 5.9, z], 0.27, TRIM, 0.23, 12);
        s.box(0.66, 0.24, 0.66, x, 5.95, z, WHITE);
        s.box(0.7, 0.22, 0.7, x, 1.8, z, WHITE);
      }
    }
    for (const t of [0.2, 0.5, 0.8]) statue(s, x0 + (x1 - x0) * t, 8.15, z1 - 0.2, 0.9);
  }
  // северный флигель: три этажа, зелёная крыша
  const wing = (x0, x1, z0, z1, h, rows, count) => {
    volume(s, x0, x1, z0, z1, 1.4, h, { eave: 0.5, cap: 0.7, deck: false });
    const a = 0.55, y = h, r = Math.min(x1 - x0, z1 - z0) / 2, long = x1 - x0 > z1 - z0, t = y + r * 0.42;
    const c = [[x0 - a, y, z0 - a], [x1 + a, y, z0 - a], [x1 + a, y, z1 + a], [x0 - a, y, z1 + a]];
    const p = long ? [x0 + r, t, (z0 + z1) / 2] : [(x0 + x1) / 2, t, z0 + r],
      q = long ? [x1 - r, t, (z0 + z1) / 2] : [(x0 + x1) / 2, t, z1 - r];
    s.faces(
      long
        ? [[c[0], c[1], q, p], [c[2], c[3], p, q], [c[1], c[2], q], [c[3], c[0], p]]
        : [[c[1], c[2], q, p], [c[3], c[0], p, q], [c[0], c[1], p], [c[2], c[3], q]],
      '#5d7d68',
      K.seam,
    );
    for (const d of [0, 1, 2, 3]) {
      const l = d % 2 ? z1 - z0 : x1 - x0, at = [z1, x1, z0, x0][d], n = Math.max(1, Math.round(l / count));
      row(d, at, d % 2 ? z0 : x0, d % 2 ? z1 : x1, n, (x, z) => {
        for (const [yy, hh] of rows) s.pic(hh > 2.2 ? 'tall' : 'half', x, yy, z, 1.6, hh, d);
      });
    }
  };
  wing(-62, -49.7, -9.6, 19.9, 11.4, [[3.2, 2.3], [6.2, 2.3], [9, 1.7]], 3.2);
  wing(-73, -62, 7.2, 19.9, 11.4, [[3.2, 2.3], [6.2, 2.3], [9, 1.7]], 3.2);
  // южный флигель: рустованная стена с большой аркой, полукруглый эркер, над ним башня с часами
  volume(s, 48.5, 59.9, -12.1, 7, 1.6, 8.8, { eave: 0.5 });
  volume(s, 57.3, 71.3, 6.4, 20.3, 1.6, 8.8, { eave: 0.5 });
  volume(s, 59.9, 63.5, -1.7, 7, 1.6, 7.4, { eave: 0.4 });
  parapet(s, 48.5, 59.9, -12.1, 7, 8.8, 0.9);
  parapet(s, 57.3, 71.3, 6.4, 20.3, 8.8, 0.9);
  for (let y = 2.2; y < 7.6; y += 0.62) { // швы руста
    s.slab(57.26, 71.34, y, y + 0.05, 6.36, 20.34, '#b98f4a');
    s.slab(48.46, 59.94, y, y + 0.05, -12.14, 7.04, '#b98f4a');
  }
  s.pic('arch', 64.3, 4.6, 20.38, 5, 5.6, 0);
  for (const x of [59.4, 69.2]) s.pic('tall', x, 4.2, 20.38, 1.7, 3, 0);
  row(1, 71.3, 7.4, 19.4, 3, (x, z) => s.pic('arch', x, 4.6, z, 2.6, 4.6, 1));
  row(3, 57.3, 8, 19.6, 3, (x, z) => s.pic('arch', x, 4.6, z, 2.4, 4.4, 3));
  row(2, -12.1, 49, 59.4, 3, (x, z) => s.pic('tall', x, 4.4, z, 1.8, 3.2, 2));
  row(1, 59.9, -11.6, -2.4, 3, (x, z) => s.pic('tall', x, 4.4, z, 1.8, 3.2, 1));
  row(0, 7, 49.3, 56.6, 2, (x, z) => s.pic('tall', x, 4.2, z, 1.7, 3, 0));
  s.add(cylinder(53, 9, 6.4, 2.9, 3.4), OCHRE);
  s.add(cylinder(53, 12.5, 6.4, 3.2, 0.35), WHITE);
  s.add(cylinder(53, 13, 6.4, 2.7, 0.7), '#5d7d68', K.seam);
  for (let i = -2; i <= 2; i++) {
    const t = i * 0.5;
    s.pic('arch', 53 + Math.sin(t) * 2.95, 10.7, 6.4 + Math.cos(t) * 2.95, 1.15, 2.7, 0, { turn: t });
  }
  tower(s, 50, 59, -4, 5);
  // зелень у стен
  hedge(s, 23, 46, 1.2, 2, 0.8);
  hedge(s, 23, 46, 5.4, 6.2, 0.8);
  hedge(s, -46, -25, 1.2, 2, 0.8);
  hedge(s, -46, -25, 5.4, 6.2, 0.8);
  for (let i = 0; i < 6; i++) for (const k of [24, -45]) sphereBush(s, k + i * 4, 3.7, 0.62);
  s.done();
}
const cylinder = (x, y, z, R, h, seg = 20) => new THREE.CylinderGeometry(R, R, h, seg).translate(x, y + h / 2, z);
function tower(s, x0, x1, z0, z1) {
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, L = [[8.8, 13.2], [13.2, 17.6], [17.6, 22], [22, 26.8]];
  for (const [a, b] of L) {
    s.slab(x0, x1, a, b, z0, z1, OCHRE);
    s.slab(x0 - 0.35, x1 + 0.35, b - 0.4, b, z0 - 0.35, z1 + 0.35, WHITE);
    s.slab(x0 - 0.18, x1 + 0.18, b - 0.85, b - 0.4, z0 - 0.18, z1 + 0.18, TRIM);
    for (const d of [0, 1, 2, 3]) {
      const at = [z1, x1, z0, x0][d], c = d % 2 ? mz : mx;
      const top = b > 26;
      for (const e of top ? [-2.7, 2.7] : [-2.2, 2.2]) {
        s.pic('tower', ...put3(spot(d, at, c + e, 0.05), a + (top ? 1.7 : 1.9)), top ? 2.3 : 3, 2.6, d);
      }
      for (const e of [-4.1, 0, 4.1]) {
        if (top && !e) continue;
        const [x, z] = spot(d, at, c + e, 0.02);
        flush(s, d, x, z, 0.62, b - a - 0.8, 0.26, (a + b) / 2 - 0.4, TRIM);
      }
      if (top) {
        s.pic('clock', ...put3(spot(d, at, c, 0.2), a + 2.9), 2.3, 2.3, d, { lit: 2 });
        const [x, z] = spot(d, at, c, 0.5);
        flush(s, d, x, z, 2.6, 0.16, 1, a + 0.7, WHITE);
        s.pic('fence', ...put3(spot(d, at, c, 0.95), a + 1.15), 2.5, 0.8, d);
      }
    }
  }
  parapet(s, x0, x1, z0, z1, 26.8, 1.1);
  for (const x of [x0 + 0.2, x1 - 0.2]) {
    for (const z of [z0 + 0.2, z1 - 0.2]) {
      s.box(0.7, 1.5, 0.7, x, 27.5, z, WHITE);
      s.rod([x, 28.2, z], [x, 29.4, z], 0.3, WHITE, 0.03, 8);
    }
  }
}
const put3 = ([x, z], y) => [x, y, z];

function grotto(E) { // полукруглая терраса под дворцом: камень и балюстрада
  const s = makeSite(E, [6160.6, -125], [-0.5216, 0.8532], 400), R = 9.6;
  s.add(cylinder(0, -2.4, 0.4, R, 4, 28), '#a9a294', K.rubble);
  s.add(cylinder(0, 1.5, 0.4, R + 0.25, 0.2, 28), '#c9c3b5');
  for (let i = -5; i <= 5; i++) {
    const t = Math.PI + i * 0.27;
    s.pic('balusters', Math.sin(t) * R, 2.1, 0.4 + Math.cos(t) * R, 2.3, 0.85, 0, { turn: t });
    const k = t + 0.135;
    s.box(0.34, 0.95, 0.34, Math.sin(k) * R, 2.1, 0.4 + Math.cos(k) * R, WHITE, 0, k);
  }
  s.done();
}

// ── собор и часовня-усыпальница в парке ──
function cathedral(E) {
  const s = makeSite(E, [6187.2, -342.8], [0.916, 0.401], 900), W = '#efeee6', D = '#7f9aa0', R = '#6c8784';
  const arm = (x0, x1, z0, z1, h) =>
    volume(s, x0, x1, z0, z1, 0.9, h, { wall: W, plinth: '#a9a59a', eave: 0.6, cap: 0.9 });
  arm(-20, 19.6, -6.9, 6.9, 11);
  arm(-6.8, 6.8, -17.6, 17.6, 11);
  const gable = (x, z, dir, w) => { // фронтон
    const a = 1.2, up = 11 + w * 0.36, d = dir % 2 === 0;
    const V = [-1, 1].map((e) => (d ? [x + e * (w + 0.6), 11, z] : [x, 11, z + e * (w + 0.6)])), T = [x, up, z];
    const back = ([i, j, k]) => (d ? [i, j, k + (dir ? a : -a) * 5] : [i + (dir === 1 ? -a : a) * 5, j, k]);
    s.faces([[V[0], V[1], T]], W);
    s.faces([[V[0], T, back(T), back(V[0])], [V[1], T, back(T), back(V[1])]], R, K.seam);
  };
  gable(-25.4, 0, 3, 6.9);
  gable(20.2, 0, 1, 6.9);
  gable(0, 18.2, 0, 6.8);
  gable(0, -18.2, 2, 6.8);
  // западный портик на шести колоннах
  s.slab(-26, -20, -1.4, 0.9, -7.6, 7.6, '#a9a59a');
  for (let i = 0; i < 3; i++) s.slab(-26.4 - i * 0.4, -26, -1.4, 0.7 - i * 0.24, -7.6, 7.6, '#b9b5aa');
  for (let i = 0; i < 6; i++) column(s, -25, -6 + i * 2.4, 0.9, 9.6, 0.5);
  s.slab(-25.8, -20, 9.6, 11, -7.3, 7.3, W);
  s.floor(-26, -20, -7.6, 7.6, 0.9);
  s.floor(-27.6, -26, -7.6, 7.6, [0, 0.9]);
  s.pic('door', -20.06, 3.6, 0, 3, 5.4, 3);
  for (const z of [-4.4, 4.4]) s.pic('arch', -20.06, 4, z, 1.9, 3.9, 3);
  for (
    const [d, at, a, b, n] of [
      [0, 6.9, -19.4, -7.4, 3],
      [2, -6.9, -19.4, -7.4, 3],
      [0, 6.9, 7.4, 19, 3],
      [2, -6.9, 7.4, 19, 3],
      [0, 17.6, -6, 6, 3],
      [2, -17.6, -6, 6, 3],
      [1, 19.6, -6, 6, 3],
      [1, 6.8, 7.4, 17, 2],
      [3, -6.8, 7.4, 17, 2],
      [1, 6.8, -17, -7.4, 2],
      [3, -6.8, -17, -7.4, 2],
    ]
  ) {
    row(d, at, a, b, n, (x, z) => s.pic('arch', x, 5.2, z, 2, 4.6, d));
  }
  // барабан с окнами и большой купол
  s.add(cylinder(0, 11, 0, 7.6, 1.4, 32), W);
  s.add(cylinder(0, 12.4, 0, 6.6, 6.4, 32), W);
  for (let i = 0; i < 12; i++) {
    const t = (i * Math.PI) / 6, k = t + Math.PI / 12;
    s.pic('arch', Math.sin(t) * 6.64, 15.6, Math.cos(t) * 6.64, 1.8, 4.4, 0, { turn: t });
    s.rod(
      [Math.sin(k) * 6.8, 12.6, Math.cos(k) * 6.8],
      [Math.sin(k) * 6.8, 18, Math.cos(k) * 6.8],
      0.24,
      TRIM,
      0.21,
      8,
    );
  }
  s.lathe(
    0,
    18.2,
    0,
    [
      [6.7, 0],
      [7.4, 0.3],
      [7.4, 0.8],
      [6.9, 0.9],
      [6.8, 2],
      [6.3, 3.8],
      [5.2, 5.6],
      [3.6, 7],
      [1.9, 7.8],
      [1.3, 8],
      [1.3, 9.8],
      [1.6, 10],
      [1.2, 10.6],
      [0.5, 11.3],
      [0.12, 11.7],
    ],
    D,
    K.seam,
    32,
  );
  s.rod([0, 29.8, 0], [0, 32.4, 0], 0.09, '#d3a945', 0.07, 6);
  s.box(0.12, 0.14, 1.5, 0, 31.5, 0, '#d3a945');
  s.box(0.12, 0.12, 0.8, 0, 32, 0, '#d3a945');
  // колокольня над входом
  s.slab(-20.5, -15.5, 11, 17.4, -2.5, 2.5, W);
  s.slab(-20.9, -15.1, 16.9, 17.4, -2.9, 2.9, WHITE);
  for (const d of [0, 1, 2, 3]) {
    s.pic('arch', ...put3(spot(d, [2.5, -15.5, -2.5, -20.5][d], d % 2 ? 0 : -18, 0.05), 14.2), 2.4, 4.4, d);
  }
  s.lathe(-18, 17.4, 0, [[2.7, 0], [2.5, 1], [1.8, 2.2], [0.8, 3], [0.3, 3.4], [0.05, 3.6]], D, K.seam, 20);
  s.rod([-18, 21, 0], [-18, 22.8, 0], 0.07, '#d3a945', 0.05, 5);
  s.box(0.1, 0.1, 1, -18, 22.2, 0, '#d3a945');
  s.done();
}
function chapel(E) { // нарядная часовня: терракота, белая резьба, шатёр и золотые главки
  const s = makeSite(E, [6234.8, -335.1], [0.89, 0.456], 600), T = '#b4674a', G = '#d3a945', h = 6.2;
  s.slab(-3.6, 3.6, -2.4, 0.8, -3.6, 3.6, '#8f8a80', K.rubble);
  s.slab(-3.2, 3.2, 0.8, h, -3.2, 3.2, T);
  s.slab(-3.5, 3.5, h - 0.4, h, -3.5, 3.5, WHITE);
  for (const d of [0, 1, 2, 3]) {
    const at = [3.2, 3.2, -3.2, -3.2][d];
    s.pic(d ? 'chapel' : 'door', ...put3(spot(d, at, 0, 0.05), 2.9), 2, 4, d);
    for (const e of [-2.1, 2.1]) s.pic('icon', ...put3(spot(d, at, e, 0.05), 3.4), 1, 2, d);
    for (const e of [-3, -1.3, 1.3, 3]) {
      const [x, z] = spot(d, at, e, 0.08);
      flush(s, d, x, z, 0.26, h - 1.2, 0.24, 3.4, WHITE);
    }
    for (const e of [-2, 0, 2]) { // кокошники
      const [x, z] = spot(d, at, e, 0.1);
      s.pic('wreath', x, h + 0.7, z, 1.7, 1.7, d);
    }
  }
  s.lathe(0, h, 0, [[2.5, 0], [2.4, 1.6], [2.7, 1.8], [2.2, 2.4], [0.7, 8.4], [0.6, 8.6]], '#7a4a3a', K.tile, 8);
  const onion = (x, y, z, R) => {
    s.rod([x, y, z], [x, y + R * 2, z], R * 0.7, WHITE, R * 0.7, 10);
    s.lathe(
      x,
      y + R * 2,
      z,
      [[0.75, 0], [1.1, 0.35], [1.18, 0.7], [0.95, 1.1], [0.5, 1.5], [0.15, 1.95], [0.02, 2.2]].map((
        [a, b],
      ) => [a * R, b * R]),
      G,
    );
    s.rod([x, y + R * 4.1, z], [x, y + R * 4.1 + 1.2, z], 0.04, G, 0.04, 5);
    s.box(0.5, 0.06, 0.06, x, y + R * 4.1 + 0.85, z, G);
  };
  onion(0, h + 8.4, 0, 0.75);
  for (const x of [-2.3, 2.3]) for (const z of [-2.3, 2.3]) onion(x, h, z, 0.6);
  for (let i = 0; i < 4; i++) city4(s, i, 3.6, 5);
  s.done();
}
const city4 = (s, i, R, h) => {
  const K4 = [[-R, -R], [R, -R], [R, R], [-R, R]], a = K4[i], b = K4[(i + 1) % 4];
  s.wall(...a, ...b, h);
};

// ── площадь перед дворцом и парк ──
function park(E) {
  const { city } = E, s = makeSite(E, [6094, -170], [1, 0], 420);
  // памятник: бронзовая фигура на гранитном постаменте
  s.slab(4.6, 9.4, -0.3, 0.3, 1.6, 6.4, '#8d8780');
  s.slab(5.6, 8.4, 0.3, 0.7, 2.6, 5.4, '#6e5a53');
  s.slab(6.1, 7.9, 0.7, 3.4, 3.1, 4.9, '#7a5a50');
  s.slab(5.95, 8.05, 3.3, 3.55, 2.95, 5.05, '#6e5a53');
  s.lathe(7, 3.55, 4, [[0.42, 0], [0.34, 0.9], [0.4, 1.5], [0.46, 1.95], [0.2, 2.2], [0.1, 2.3]], '#4a4a3c', 0, 10);
  s.ball(7, 6, 4, 0.2, '#4a4a3c', 0, 1.25);
  s.rod([7.4, 5.4, 4], [7.75, 4.7, 4.3], 0.1, '#4a4a3c');
  s.rod([6.6, 5.4, 4], [6.5, 4.6, 4.35], 0.1, '#4a4a3c');
  s.wall(5.6, 2.6, 8.4, 5.4, 3.4);
  s.wall(8.4, 2.6, 5.6, 5.4, 3.4);
  // фонтан: гранитный борт, струи
  const fx = -5.9, fz = -6.7, R = 6.2;
  for (let i = 0; i < 24; i++) {
    const t = (i * Math.PI) / 12;
    s.box(1.75, 0.62, 0.5, fx + Math.sin(t) * R, 0.2, fz + Math.cos(t) * R, '#9a948b', 0, t);
    if (i % 2) {
      s.wall(
        fx + Math.sin(t - 0.26) * R,
        fz + Math.cos(t - 0.26) * R,
        fx + Math.sin(t + 0.26) * R,
        fz + Math.cos(t + 0.26) * R,
        0.6,
      );
    }
  }
  for (let i = 0; i < 9; i++) { // струи: тонкие нити вверх и дугой наружу, внизу пена
    const t = (i * Math.PI) / 4, q = i === 8 ? 0 : 3, h = i === 8 ? 3.1 : 1.6;
    const x = fx + Math.sin(t) * q, z = fz + Math.cos(t) * q;
    s.rod([x, -0.5, z], [x, h * 0.92, z], 0.035, '#e8f0f3', 0.02, 5, K.jet);
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9 + i,
        e = 0.2 + h * 0.13,
        P = (m) => [x + Math.cos(a) * e * m, h * (0.92 + 0.3 * m - 0.62 * m * m), z + Math.sin(a) * e * m];
      for (let m = 0; m < 1.5; m += 0.5) s.rod(P(m), P(m + 0.5), 0.016, '#e8f0f3', 0.012, 3, K.jet);
    }
  }
  // фонари, скамейки и урны вдоль дорожек из плитки
  let k = 0;
  const used = [];
  for (const q of city.roads) {
    if (q.c !== 3 || !q.ln) continue;
    along(q.p, 13, (x, z, ux, uz) => {
      if (x < 5960 || x > 6232 || z < -480 || z > 90 || used.some((o) => Math.hypot(o[0] - x, o[1] - z) < 11)) return;
      const d = q.w / 2 + 0.75, e = k++ % 4 < 2 ? 1 : -1, X = x - uz * d * e, Z = z + ux * d * e;
      if (
        city.walkAt(X, Z) > 0.5 && city.roadAt(X, Z) > 0.2 || city.wet(X, Z) ||
        city.B.some((h) => Math.abs(h.x - X) < 90 && inside(X, Z, h.p))
      ) return;
      used.push([x, z]);
      if (k % 2) globes(s, X - 6094, Z + 170, Math.atan2(uz, ux));
      else {
        bench(s, X - 6094, Z + 170, Math.atan2(uz * e, -ux * e), '#6b4a33');
        urn(s, X - 6094 + ux * 1.4, Z + 170 + uz * 1.4);
      }
    });
  }
  // клумбы у площади
  for (const [x, z] of [[-14, 12], [16, -22], [-18, -26]]) {
    s.add(cylinder(x, -0.3, z, 2.6, 0.5, 18), '#8f8a80');
    for (let i = 0; i < 26; i++) {
      const t = i * 2.4, q = 0.45 * Math.sqrt(i);
      s.ball(x + Math.cos(t) * q, 0.34, z + Math.sin(t) * q, 0.22, ['#c23b4a', '#e9e4da', '#d98a2e'][i % 3], K.leaf);
    }
  }
  s.done();
}

// ── набережная ──
function embankment(E) {
  const { city, fences } = E;
  const cut = new Map(),
    site = (x, z) => {
      const k = Math.floor((z + 3000) / 130), c = [6320, k * 130 - 2935];
      if (!cut.has(k)) cut.set(k, { s: makeSite(E, c, [1, 0], 330), c });
      return cut.get(k);
    };
  // решётка между светлыми тумбами
  for (const P of fences) {
    let last = null;
    const pillar = (x, z, ux, uz) => {
      const { s, c } = site(x, z), a = Math.atan2(-uz, ux), X = x - c[0], Z = z - c[1];
      s.box(0.46, 1.5, 0.46, X, 0.42, Z, '#c9c6bc', 0, a);
      s.box(0.6, 0.14, 0.6, X, 1.22, Z, '#dedbd1', 0, a);
      if (last) {
        const d = Math.hypot(x - last[0], z - last[1]), mx = (x + last[0]) / 2 - c[0], mz = (z + last[1]) / 2 - c[1];
        s.pic('iron', mx, 0.6, mz, d - 0.4, 0.95, 0, { turn: Math.atan2(-(z - last[1]), x - last[0]), nx: 2 });
      }
      last = [x, z];
    };
    along(P, 3.6, pillar, 0.1);
    for (let i = 1; i < P.length; i++) city.block(P[i - 1], P[i], 1.15);
  }
  // чёрные фонари и скамейки вдоль проезда у воды и вдоль прогулочной дорожки
  const has = (q, x, z) => [q.p[0], q.p.at(-1)].some((p) => Math.hypot(p[0] - x, p[1] - z) < 2);
  const line = (a, b) => city.roads.find((q) => q.c === 3 && has(q, ...a) && has(q, ...b));
  let n = 0;
  for (
    const [a, b, side] of [
      [[6399.8, -842], [6301.4, -395.1], 1],
      [[6293.9, -370.4], [6128.6, 61.3], 1],
      [[6339.7, -370.4], [6405.2, -696.2], -1],
      [[6339.7, -370.4], [6292.8, -205.1], 1],
    ]
  ) {
    const q = line(a, b);
    if (!q) continue;
    along(q.p, 14, (x, z, ux, uz) => {
      const d = (q.w / 2 + 0.9) * side, X = x + uz * d, Z = z - ux * d, { s, c } = site(X, Z);
      if (city.roadAt(X, Z) > 0.3 || city.wet(X, Z)) return;
      if (n++ % 2 === 0) lantern(s, X - c[0], Z - c[1]);
      else {
        bench(s, X - c[0], Z - c[1], Math.atan2(uz, -ux) + (side > 0 ? 0 : Math.PI));
        urn(s, X - c[0] + ux * 1.4, Z - c[1] + uz * 1.4);
      }
    });
  }
  // подпорная стенка из дикого камня под склоном парка
  for (
    const P of [[[6286, -352], [6277, -300], [6266, -255], [6255.5, -221]], [[6369, -655], [6363, -625], [6354, -562], [
      6346,
      -515,
    ]]]
  ) {
    along(P, 3, (x, z, ux, uz) => {
      const { s, c } = site(x, z), a = Math.atan2(-uz, ux);
      s.box(3.2, 1.9, 0.6, x - c[0], 0.2, z - c[1], '#8d877c', K.rubble, a);
      s.box(3.2, 0.14, 0.8, x - c[0], 1.2, z - c[1], '#a7a196', 0, a);
    });
    for (let i = 1; i < P.length; i++) city.block(P[i - 1], P[i], 1.25);
  }
  for (const { s } of cut.values()) s.done();
}

// ── пешеходный мост ──
function bridge(E) {
  const { relief, city } = E, A = [6310.1, -507.5], u = [0.9842, 0.1773], L = 243.6, HW = 3;
  const s = makeSite(E, A, u, 1400), g = '#8e979b', dk = '#6b7478', n0 = relief.at(...A) + 0.06, low = -9.2;
  const Y = (
    x,
  ) => (x < 64 ? n0 + (low - n0) * (Math.max(0, x) / 64) : x < 170 ? low : low - ((x - 170) / (L - 170)) * 2.6);
  const step = 4;
  for (let x = 0; x < L - 0.1; x += step) {
    const x1 = Math.min(L, x + step), a = Y(x), b = Y(x1);
    s.faces([[[x, a, -HW], [x1, b, -HW], [x1, b, HW], [x, a, HW]]], '#86837c');
    for (const e of [-1, 1]) {
      const z = e * HW;
      s.faces([[[x, a + 0.12, z], [x1, b + 0.12, z], [x1, b - 1.5, z], [x, a - 1.5, z]]], g);
      s.faces([[[x, a - 1.5, z], [x1, b - 1.5, z], [x1, b - 1.5, z - e * 0.5], [x, a - 1.5, z - e * 0.5]]], dk);
      s.rod([x, a + 1.1, z], [x1, b + 1.1, z], 0.05, '#a04a3c', 0.05, 5);
      s.rod([x, a + 0.6, z], [x1, b + 0.6, z], 0.025, '#a04a3c', 0.025, 4);
      s.rod([x, a, z], [x, a + 1.1, z], 0.045, '#a04a3c', 0.045, 4);
      s.rod([x + step / 2, (a + b) / 2, z], [x + step / 2, (a + b) / 2 + 1.1, z], 0.025, '#a04a3c', 0.025, 4);
      const P = s.W(x, z), Q = s.W(x1, z), f = Math.min(a - relief.at(...P), b - relief.at(...Q));
      const t = Math.max(a - relief.at(...P), b - relief.at(...Q));
      city.block(P, Q, t + 1.2, f - 0.4);
    }
    s.rod([x, a - 1.2, -HW], [x1, b - 1.2, HW], 0.07, dk, 0.07, 4);
    s.box(0.3, 0.5, HW * 2, x, a - 0.8, 0, dk);
    const ring = [[x - 0.02, -HW], [x1 + 0.02, -HW], [x1 + 0.02, HW], [x - 0.02, HW]].map((q) => s.W(...q));
    city.floor(ring, 40, (X, Z) => Y((X - A[0]) * u[0] + (Z - A[1]) * u[1]) - relief.at(X, Z));
  }
  // арочная ферма над руслом
  const X0 = 52, X1 = 148, up = 15, seg = 16, arc = (t, h) => Y(X0 + (X1 - X0) * t) + 0.3 + 4 * t * (1 - t) * h;
  for (let i = 0; i < seg; i++) {
    const t0 = i / seg, t1 = (i + 1) / seg, x0 = X0 + (X1 - X0) * t0, x1 = X0 + (X1 - X0) * t1;
    for (const e of [-1, 1]) {
      const z = e * (HW + 0.35), p = (x, y) => [x, y, z];
      s.rod(p(x0, arc(t0, up)), p(x1, arc(t1, up)), 0.24, g, 0.24, 6);
      s.rod(p(x0, arc(t0, up - 2.6)), p(x1, arc(t1, up - 2.6)), 0.17, g, 0.17, 6);
      s.rod(p(x1, arc(t1, up - 2.6)), p(x1, arc(t1, up)), 0.08, g, 0.08, 4);
      s.rod(p(x0, arc(t0, up)), p(x1, arc(t1, up - 2.6)), 0.08, g, 0.08, 4);
      if (i < seg - 1) s.rod(p(x1, Y(x1) - 0.2), p(x1, arc(t1, up - 2.6)), 0.09, g, 0.09, 5);
    }
    if (i > 2 && i < seg - 2) {
      const w = HW + 0.35;
      s.rod([x0, arc(t0, up), -w], [x0, arc(t0, up), w], 0.09, g, 0.09, 4);
      s.rod([x0, arc(t0, up), -w], [x1, arc(t1, up), w], 0.05, g, 0.05, 4);
    }
  }
  // опоры: две колонны, ригель, широкий низ в воде
  for (const x of [X0 - 2, X1 + 2, 192, 232]) {
    const top = Y(x) - 1.5;
    s.box(2.4, 1.2, 8.6, x, top - 0.6, 0, '#b5b0a4');
    for (const z of [-2.7, 2.7]) {
      s.rod([x, -21, z], [x, top - 1, z], 0.95, '#aaa599', 0.95, 14);
      const P = s.W(x, z);
      city.post(...P, 1);
    }
    s.box(4, 6.5, 9.4, x, -22.6, 0, '#8f959a');
  }
  // спуск на другом берегу
  const g1 = relief.at(...s.W(L + 26, 0)), d = Y(L) - g1, run = d * 1.75;
  for (let i = 0; i < Math.ceil(d / 0.34); i++) {
    const m = Math.ceil(d / 0.34), x = L + (i * run) / m, y = Y(L) - ((i + 1) * d) / m;
    s.box(run / m + 0.05, 0.36, 4, x + run / m / 2, y - 0.16, 0, '#9a968c');
  }
  for (const z of [-2, 2]) {
    s.rod([L, Y(L) + 1, z], [L + run, g1 + 1, z], 0.05, '#a04a3c', 0.05, 5);
    for (let i = 0; i <= 8; i++) {
      s.rod(
        [L + (run * i) / 8, Y(L) - (d * i) / 8 - 0.4, z],
        [L + (run * i) / 8, Y(L) - (d * i) / 8 + 1, z],
        0.035,
        '#a04a3c',
        0.035,
        4,
      );
    }
    s.faces([[[L, Y(L) - 0.2, z], [L + run, g1 - 0.2, z], [L + run, g1 - 0.7, z], [L, Y(L) - 0.9, z]]], g);
  }
  for (const t of [0.35, 0.7]) {
    s.rod([L + run * t, g1 - 1, 0], [L + run * t, Y(L) - d * t - 0.3, 0], 0.4, '#aaa599', 0.4, 10);
  }
  const ring = [[L - 0.02, -2], [L + run, -2], [L + run, 2], [L - 0.02, 2]].map((q) => s.W(...q));
  city.floor(ring, 40, (X, Z) => {
    const x = (X - A[0]) * u[0] + (Z - A[1]) * u[1] - L;
    return Y(L) - Math.max(0, Math.min(1, x / run)) * d - relief.at(X, Z) + 0.02;
  });
  s.done((x, y, z) => y - relief.at(x, z));
}

// ── ресторан у реки ──
function riverside(E) {
  const s = makeSite(E, [6358, -689], [1, 0], 700), n = 12, dark = '#5a4b41', Y = '#dcc48a';
  const at = (R, i, y) => [Math.cos((i * Math.PI) / 6 + 0.26) * R, y, Math.sin((i * Math.PI) / 6 + 0.26) * R];
  const ringWall = (R, y0, y1, color, kind = 0, R1 = R) => {
    for (let i = 0; i < n; i++) {
      s.faces([[at(R, i, y0), at(R, i + 1, y0), at(R1, i + 1, y1), at(R1, i, y1)]], color, kind);
    }
  };
  const side = (R, i, y, w, h, name, o = {}) => {
    const t = ((i + 0.5) * Math.PI) / 6 + 0.26, q = R * Math.cos(Math.PI / 12);
    s.pic(name, Math.cos(t) * q, y, Math.sin(t) * q, w, h, 0, { turn: Math.PI / 2 - t, ...o });
  };
  // низ: тёмные стены с росписью, стекло на реку
  ringWall(10.6, -2.5, 3.7, dark);
  for (let i = 0; i < n; i++) side(10.68, i, 1.7, 5, 3, i % 3 === 1 ? 'shop' : i % 3 ? 'mural' : 'mural2');
  // крыло в склон
  s.box(17, 6.4, 13, -15.5, 0.5, 2, dark, 0, -0.3);
  s.box(17.3, 0.3, 13.3, -15.5, 3.8, 2, WHITE, 0, -0.3);
  s.box(15.5, 3.3, 11.4, -15.5, 5.5, 2, Y, 0, -0.3);
  for (const e of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const u = -6 + i * 4, v = e * 5.76, c = Math.cos(-0.3), q = Math.sin(-0.3);
      s.pic('arch', -15.5 + u * c + v * q, 5.6, 2 - u * q + v * c, 1.9, 2.7, 0, { turn: -0.3 + (e < 0 ? Math.PI : 0) });
    }
  }
  // балкон с белой балюстрадой
  s.add(cylinder(0, 3.7, 0, 11.6, 0.35, 12).rotateY(0), WHITE);
  for (let i = 0; i < n; i++) {
    side(11.4, i, 4.55, 5.5, 0.95, 'balusters', { nx: 2 });
    const [x, , z] = at(11.35, i, 0);
    s.box(0.4, 1.1, 0.4, x, 4.6, z, WHITE);
  }
  // верх: жёлтые стены, арочные окна с белым переплётом
  ringWall(8.8, 4, 8, Y);
  for (let i = 0; i < n; i++) {
    for (const e of [-1.05, 1.05]) {
      const t = ((i + 0.5) * Math.PI) / 6 + 0.26, q = 8.8 * Math.cos(Math.PI / 12) + 0.06;
      s.pic('arch', Math.cos(t) * q - Math.sin(t) * e, 5.8, Math.sin(t) * q + Math.cos(t) * e, 1.85, 3, 0, {
        turn: Math.PI / 2 - t,
      });
    }
    const [x, , z] = at(8.9, i, 0);
    s.rod([x, 4, z], [x, 7.9, z], 0.2, WHITE, 0.17, 8);
  }
  // широкая гранёная крыша с тёмным краем
  ringWall(13, 7.9, 8.35, '#3a2f2a');
  ringWall(13.05, 8.35, 11.4, '#7b4034', K.tile, 1.6);
  s.faces(
    Array.from({ length: n }, (_, i) => [at(13, i, 7.92), at(13, i + 1, 7.92), at(8.6, i + 1, 7.92), at(8.6, i, 7.92)]),
    '#d9cfb8',
  );
  s.lathe(0, 11.3, 0, [[1.7, 0], [1.6, 1.3], [2, 1.5], [0.4, 2.7], [0.05, 3.8]], '#7b4034', K.seam, 12);
  // терраса под навесом с фестонами, белый штакетник
  for (let i = -3; i < 3; i++) {
    const j = (i + 12) % 12;
    s.faces([[at(10.8, j, 3.6), at(10.8, j + 1, 3.6), at(16, j + 1, 2.75), at(16, j, 2.75)]], '#a08d7c', K.seam);
    const a = at(16, j, 2.75), b = at(16, j + 1, 2.75);
    for (let k = 0; k < 14; k++) { // фестоны
      const p = (t, y) => [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t];
      s.faces(
        [[p(k / 14, 2.76), p((k + 1) / 14, 2.76), p((k + 1) / 14, 2.5), p((k + 0.5) / 14, 2.36), p(k / 14, 2.5)]],
        k % 2 ? '#a08d7c' : '#b9a895',
      );
    }
    s.rod([a[0], -0.3, a[2]], [a[0], 2.75, a[2]], 0.07, WHITE, 0.07, 7);
    const t = ((j + 0.5) * Math.PI) / 6 + 0.26;
    s.pic('picket', Math.cos(t) * 15.4, 0.5, Math.sin(t) * 15.4, 7.6, 1, 0, { turn: Math.PI / 2 - t, nx: 4 });
    if (i !== 0) s.wall(a[0] * 0.98, a[2] * 0.98, b[0] * 0.98, b[2] * 0.98, 1);
    // столики
    for (const q of [12.2, 14]) {
      const T = t + (q > 13 ? 0.13 : -0.13), x = Math.cos(T) * q, z = Math.sin(T) * q;
      s.rod([x, 0, z], [x, 0.74, z], 0.04, '#2a2a2b', 0.04, 5);
      s.rod([x, 0.74, z], [x, 0.78, z], 0.42, '#6b4a33', 0.42, 12);
      for (const e of [0, 2.1, 4.2]) {
        const X = x + Math.cos(e + i) * 0.72, Z = z + Math.sin(e + i) * 0.72;
        s.box(0.4, 0.05, 0.4, X, 0.45, Z, '#8d8f8c', 0, -e - i);
        s.box(0.05, 0.42, 0.4, X + Math.cos(e + i) * 0.2, 0.68, Z + Math.sin(e + i) * 0.2, '#8d8f8c', 0, -e - i);
        s.rod([X, 0, Z], [X, 0.44, Z], 0.03, '#55585a', 0.16, 5);
      }
    }
  }
  s.pic('eatery', Math.cos(0.26 + Math.PI / 12 * 0) * 13.2, 8.2, 3.5, 6, 1.1, 1, { lit: -1 });
  s.pic('menu', 10.9, 1.5, 4.4, 1, 1.4, 1);
  for (let i = 0; i < 4; i++) lantern(s, 19 - i * 0.6, -16 + i * 10.5);
  s.done();
}

// ── стеклянная башня на длинном двухэтажном низе ──
function skin(s, dir, at, a, b, y0, rows, h, name, w) { // стена из одинаковых клеток
  const n = Math.max(1, Math.round((b - a) / w)), k = (b - a) / n;
  for (let j = 0; j < rows; j++) {
    row(dir, at, a, b, n, (x, z) => s.pic(name, x, y0 + (j + 0.5) * h, z, k, h, dir), 0.03);
  }
}
function office(E) {
  const s = makeSite(E, [5555.1, -449.4], [0.851, 0.526], 1500), X = 19.8, Z = 10.6, H = 41.6, G = '#c9ccca';
  s.slab(-X, X, -1.5, H, -Z, Z, G);
  for (const [d, at, a, b] of [[0, Z, -X, X], [2, -Z, -X, X]]) skin(s, d, at, a, b, 5, 11, 3.3, 'office', 1.9);
  for (const [d, at] of [[1, X], [3, -X]]) {
    skin(s, d, at, -3, 3, 5, 11, 3.3, 'office', 2);
    s.slab(at - 0.12, at + 0.12, -1, H, -Z, -3.2, '#dcdcd6', K.pebble);
    s.slab(at - 0.12, at + 0.12, -1, H, 3.2, Z, '#dcdcd6', K.pebble);
  }
  for (let i = 0; i <= 21; i++) { // светлые рёбра во всю высоту
    const x = -X + (i * 2 * X) / 21;
    for (const e of [-1, 1]) s.box(0.16, H - 4.4, 0.42, x, 4.6 + (H - 4.4) / 2, e * (Z + 0.2), '#e4e5e1');
  }
  for (const [d, at] of [[0, Z], [2, -Z]]) skin(s, d, at, -X, X, 0.2, 1, 3.9, 'shop', 3.3);
  s.slab(-X - 0.5, X + 0.5, 4.2, 5, -Z - 0.5, Z + 0.5, '#e4e5e1');
  s.slab(-X - 0.3, X + 0.3, H, H + 1.1, -Z - 0.3, Z + 0.3, '#dfe0dc');
  s.slab(-9, 7, H + 1, H + 4.6, -5, 5, '#b9bcba', K.sheet);
  for (const x of [-12, 11, 14]) s.rod([x, H, 2], [x, H + 7, 2], 0.05, '#8a8f92', 0.02, 4);
  // низкая часть во двор
  s.slab(-2, 13, -1.5, 8.4, Z, Z + 17, '#d5d2c8', K.pebble);
  skin(s, 0, Z + 17, -2, 13, 0.3, 2, 3.8, 'shop', 3.2);
  skin(s, 1, 13, Z, Z + 17, 0.3, 2, 3.8, 'shop', 3.2);
  skin(s, 3, -2, Z, Z + 17, 0.3, 2, 3.8, 'shop', 3.2);
  s.done();
}
function podium(E, h) { // контур сложный, поэтому стены идём по нему
  const s = makeSite(E, [5505, -470], [1, 0], 900), P = h.p;
  const ring = P.map((p) => [p[0] - 5505, p[1] + 470]);
  s.faces(tri(ring).map((t) => t.map((i) => [ring[i][0], 8.1, ring[i][1]])), '#6a6c6a');
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 0.4) return;
    const nx = (q[1] - p[1]) / l,
      nz = -(q[0] - p[0]) / l,
      turn = Math.atan2(nx, nz),
      n = Math.max(1, Math.round(l / 3.4)),
      w = l / n;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = p[0] + (q[0] - p[0]) * t + nx * 0.02, z = p[1] + (q[1] - p[1]) * t + nz * 0.02;
      s.pic('shop', x, 1.95, z, w, 3.7, 0, { turn });
      s.pic('stone', x, 6.35, z, w, 3.8, 0, { turn });
      if (l > 5) s.pic('flat2', x + nx * 0.03, 6.4, z + nz * 0.03, 2.3, 2.6, 0, { turn });
    }
    const m = [(p[0] + q[0]) / 2 + nx * 0.25, (p[1] + q[1]) / 2 + nz * 0.25],
      a = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
    s.box(l + 0.4, 0.75, 0.4, m[0], 4.15, m[1], '#8e2422', 0, a);
    s.box(l + 0.5, 0.4, 0.7, m[0], 8.35, m[1], '#c4beb1', 0, a);
    s.box(l, 1.6, 0.1, m[0] - nx * 0.23, -0.6, m[1] - nz * 0.23, '#55534e', 0, a);
    if (l > 16) {
      for (const t of [0.28, 0.72]) {
        s.pic('stores', p[0] + (q[0] - p[0]) * t + nx * 0.5, 4.15, p[1] + (q[1] - p[1]) * t + nz * 0.5, 6, 0.72, 0, {
          turn,
          lit: -1,
        });
      }
    }
  });
  s.done();
}
const tri = (R) => THREE.ShapeUtils.triangulateShape(R.map((p) => new THREE.Vector2(...p)), []);

// ── многоэтажки: полосы окон и лоджий по пролётам ──
function flats(E, c, u, hu, hv, o) {
  const s = makeSite(E, c, u, o.far || 900),
    n = Math.round((2 * hu) / o.bay),
    b = (2 * hu) / n,
    H = o.base + o.floors * o.fh;
  s.slab(-hu, hu, -1.6, o.base, -hv, hv, o.plinth);
  s.slab(-hu, hu, o.base, H, -hv, hv, o.wall, o.kind || 0);
  for (const [d, at, e] of [[0, hv, 1], [2, -hv, -1]]) {
    for (let i = 0; i < n; i++) {
      const x = -hu + (i + 0.5) * b, q = o.look(i, d, n);
      for (let f = d === 0 && o.shops ? 1 : 0; f < o.floors; f++) {
        const y = o.base + (f + 0.5) * o.fh;
        if (q === 'l' && f >= (o.first ?? 1)) { // лоджия: коробка наружу, стекло спереди и с боков
          const k = 1.05, w = b * 0.94;
          s.slab(
            x - w / 2,
            x + w / 2,
            y - o.fh / 2,
            y - o.fh / 2 + 0.16,
            Math.min(at, at + e * k),
            Math.max(at, at + e * k),
            '#a9a8a2',
          );
          s.pic((i * 7 + f * 3) % 5 ? 'loggia' : 'loggia2', x, y + 0.06, at + e * k, w, o.fh - 0.12, d);
          for (const z of [-1, 1]) {
            s.pic('loggia', x + (z * w) / 2, y + 0.06, at + (e * k) / 2, k, o.fh - 0.12, z > 0 ? 1 : 3);
          }
        } else if (q === 'b' && f > 0) { // балкончик с плитой и перилами
          s.pic('flat2', x, y + 0.05, at + e * 0.03, b * 0.78, o.fh * 0.92, d);
          s.box(b * 0.72, 0.12, 0.85, x, y - o.fh * 0.42, at + e * 0.42, '#b9b6ad');
          s.pic('fence', x, y - o.fh * 0.42 + 0.55, at + e * 0.84, b * 0.72, 1, d);
          for (const z of [-1, 1]) {
            s.pic('fence', x + z * b * 0.36, y - o.fh * 0.42 + 0.55, at + e * 0.42, 0.84, 1, z > 0 ? 1 : 3);
          }
        } else s.pic(q === 's' ? 'flat2' : 'flat', x, y + 0.05, at + e * 0.03, b * 0.86, o.fh * 0.96, d);
      }
      if (o.stripe?.(i, d)) {
        s.slab(
          x - b / 2 + 0.05,
          x + b / 2 - 0.05,
          o.base + (o.shops ? o.fh : 0),
          H,
          at - 0.02,
          at + e * 0.02 + 0.02 * (e > 0),
          o.stripe(i, d),
        );
      }
    }
    // подъезды
    if (d === (o.doors ?? 2)) {
      for (let i = o.sec >> 1; i < n; i += o.sec) {
        const x = -hu + (i + 0.5) * b, z = at + e * 0.06;
        s.pic('gate', x, 1.15, z, 1.7, 2.3, d);
        s.box(3, 0.16, 1.9, x, 2.75, at + e * 0.95, '#8f8d86');
        s.box(3, 0.3, 1.9, x, 0.05, at + e * 0.95, '#9c9a93');
        for (const k of [-1.35, 1.35]) {
          s.rod([x + k, 0, at + e * 1.75], [x + k, 2.7, at + e * 1.75], 0.05, '#6d7276', 0.05, 5);
        }
        const k = d ? 0 : Math.PI;
        bench(s, x + 2.9, at + e * 2.4, k ? 0 : Math.PI, '#5b7a68');
        LAMPS.push([...s.W(x, at + e * 1.4), 2.6, 2]);
      }
    }
  }
  return { s, H, n, b };
}
const flatRoof = (s, hu, hv, H, tone) => {
  s.slab(-hu - 0.15, hu + 0.15, H, H + 0.85, -hv - 0.15, hv + 0.15, tone);
  s.slab(-hu + 0.3, hu - 0.3, H + 0.86, H + 0.88, -hv + 0.3, hv - 0.3, '#4f5052');
};
function hipRoof(s, hu, hv, H, k, color, kind, over = 0.7) {
  const a = hu + over, b = hv + over, t = H + b * k, r = Math.max(0.01, a - b);
  s.faces(
    [[[-a, H, b], [a, H, b], [r, t, 0], [-r, t, 0]], [[a, H, -b], [-a, H, -b], [-r, t, 0], [r, t, 0]], [[a, H, b], [
      a,
      H,
      -b,
    ], [r, t, 0]], [[-a, H, -b], [-a, H, b], [-r, t, 0]]],
    color,
    kind,
  );
  s.slab(-a, a, H - 0.18, H + 0.02, -b, b, '#d6d2c6');
  return t;
}
function panels(E, h) { // серые панели с крошкой, белые лоджии, бурый цоколь
  const q = { x: 3740, z: 2022, ...h.own };
  const c =
    [[3739.9, 2022.4], [3702.7, 1983.7], [3777.05, 2062.2]].sort((a, b) =>
      Math.hypot(a[0] - q.x, a[1] - q.z) - Math.hypot(b[0] - q.x, b[1] - q.z)
    )[0];
  const { s, H } = flats(E, c, [0.519, 0.855], 25.2, 6.8, {
    base: 1,
    floors: 9,
    fh: 2.8,
    bay: 3.15,
    wall: '#7f7d7a',
    kind: K.pebble,
    plinth: '#6b4a3f',
    sec: 8,
    look: (i, d) => (d ? 'fflffslf' : 'lfflflff')[i % 8],
  });
  flatRoof(s, 25.2, 6.8, H, '#8d8b87');
  for (const x of [-12.6, 12.6]) {
    s.slab(x - 2.4, x + 2.4, H + 0.8, H + 3.2, -2.2, 2.2, '#86847f');
    s.rod([x + 4, H, 1], [x + 4, H + 5, 1], 0.04, '#7c8184', 0.02, 4);
  }
  s.done();
}
function avenue(E) { // дом на проспекте: белая штукатурка с зелёными полосами, чёрная лента витрин, черепица
  const { s, H, n, b } = flats(E, [4708.5, -1195.3], [-0.909, 0.417], 36.3, 6.3, {
    base: 0.5,
    floors: 5,
    fh: 3.05,
    bay: 3.3,
    wall: '#eceae2',
    plinth: '#54524e',
    sec: 6,
    shops: true,
    look: (i, d) => (d ? 'sffsbf' : 'sbfsfs')[i % 6],
    stripe: (i) => (i % 6 === 1 || i % 6 === 4 ? '#b9c7ae' : null),
  });
  const hu = 36.3, hv = 6.3;
  skin(s, 0, hv, -hu, hu, 0.1, 1, 3.2, 'shop', 3.3);
  s.slab(-hu - 0.1, hu + 0.1, 3.2, 4.1, hv - 0.1, hv + 0.35, '#17181a');
  s.slab(-hu - 0.2, hu + 0.2, 4.1, 4.3, hv - 0.1, hv + 0.55, '#d9d6cc');
  for (const x of [-24, 2, 25]) s.pic('stores', x, 3.66, hv + 0.38, 6.4, 0.74, 0, { lit: -1 });
  s.slab(-hu - 0.3, hu + 0.3, H - 0.1, H + 0.35, -hv - 0.3, hv + 0.3, '#e0ddd2');
  const t = hipRoof(s, hu, hv, H + 0.35, 0.52, '#7d4a3e', K.tile);
  for (let i = 0; i < n; i += 4) {
    const x = -hu + (i + 1) * b;
    s.slab(x - 0.5, x + 0.5, H + 1, t + 0.5, -1.9, -0.9, '#8a5442', K.paving);
    s.slab(x - 0.6, x + 0.6, t + 0.5, t + 0.62, -2, -0.8, '#6d6a64');
  }
  // бульвар: низкая ограда между гранитными столбиками с шарами, стриженые кусты
  for (let x = -hu; x < hu; x += 5) {
    if (E.city.roadAt(...s.W(x + 2.5, hv + 6.2)) > 0.2) continue;
    s.box(0.42, 0.95, 0.42, x, 0.35, hv + 6.2, '#8c8078');
    s.ball(x, 0.98, hv + 6.2, 0.22, '#8c8078');
    s.pic('fence', x + 2.5, 0.42, hv + 6.2, 4.6, 0.62, 0, { nx: 3 });
    hedge(s, x + 0.6, x + 4.4, hv + 7, hv + 7.8, 0.7);
  }
  s.done();
}
function lowrise(E) { // длинный трёхэтажный дом с плоской крышей
  const { s, H } = flats(E, [6339.2, -949.2], [0.903, -0.429], 33.6, 6.1, {
    base: 0.9,
    floors: 3,
    fh: 2.9,
    bay: 3.05,
    wall: '#d8cbb0',
    plinth: '#8b857a',
    kind: K.brick,
    sec: 7,
    look: (i, d) => (d ? 'fsffsff' : 'fbffbfs')[i % 7],
  });
  flatRoof(s, 33.6, 6.1, H, '#b9b3a4');
  for (const x of [-20, 0, 20]) s.slab(x - 0.5, x + 0.5, H + 0.8, H + 1.9, -0.6, 0.6, '#9a7a68', K.paving);
  // газон перед домом: молодые деревца на кольях, стриженый куст, скамейки
  for (let x = -30; x < 32; x += 7.5) {
    if (E.city.walkAt(...s.W(x, 10.5)) > 0.2 || E.city.roadAt(...s.W(x, 10.5)) > 0.2) continue;
    s.rod([x, -0.2, 10.5], [x, 2, 10.5], 0.05, '#d9d5ca', 0.04, 6);
    for (let i = 0; i < 9; i++) { // крона из комков
      const a = i * 2.4 + x, q = 0.25 + (i % 3) * 0.22;
      s.ball(
        x + Math.cos(a) * q,
        2.2 + i * 0.19,
        10.5 + Math.sin(a) * q,
        0.62 - i * 0.035,
        i % 2 ? '#4f7636' : '#5d8440',
        K.leaf,
        0.8,
      );
    }
    s.rod([x + 0.35, -0.2, 10.5], [x + 0.35, 1.4, 10.5], 0.03, '#a08a6a', 0.03, 4);
    s.post(x, 10.5, 0.12);
  }
  hedge(s, -32, -14, 8.6, 9.2, 0.6);
  hedge(s, 4, 26, 8.6, 9.2, 0.6);
  s.done();
}

// ── чёрный ангар ──
function hangar(E) {
  const s = makeSite(E, [6318.7, -2287.95], [-0.456, 0.89], 700), X = 15.45, Z = 6.8, H = 5.4, C = '#26282a';
  s.slab(-X - 0.1, X + 0.1, -1.6, 0.25, -Z - 0.1, Z + 0.1, '#77746d');
  s.slab(-X, X, 0.25, H, -Z, Z, C, K.sheet);
  for (const e of [-1, 1]) {
    s.faces([[[e * X, H, -Z], [e * X, H, Z], [e * X, H + 2.1, 0]]], C, K.sheet);
    s.faces(
      [[[-X - 0.4, H - 0.1, e * (Z + 0.35)], [X + 0.4, H - 0.1, e * (Z + 0.35)], [X + 0.4, H + 2.16, 0], [
        -X - 0.4,
        H + 2.16,
        0,
      ]]],
      '#3a3d3f',
      K.seam,
    );
  }
  s.slab(-7.35, X, 0, 3.7, -13.2, -Z, C, K.sheet);
  s.faces([[[-7.6, 3.7, -13.5], [X + 0.2, 3.7, -13.5], [X + 0.2, 4.7, -Z], [-7.6, 4.7, -Z]]], '#3a3d3f', K.seam);
  row(0, Z, -13, 13, 7, (x, z, i) => i !== 3 && s.pic('hatch', x, 3.1, z, 1.7, 1.7, 0));
  row(2, -13.2, -6, 14, 5, (x, z) => s.pic('hatch', x, 2.2, z, 1.4, 1.4, 2));
  s.pic('gate', 0, 1.7, Z + 0.05, 2.6, 2.9, 0);
  s.pic('gate', -X - 0.05, 1.8, 0, 3.4, 3.1, 3);
  s.pic('brewery', -X - 0.08, 4.8, 0, 7.4, 1.2, 3, { lit: -1 });
  s.pic('brewery', 0, 4.55, Z + 0.08, 6.4, 1, 0, { lit: -1 });
  // терраса под навесом
  s.slab(3, 15, -0.4, 0.3, Z, Z + 5.4, '#8a6a4a', K.plank);
  s.floor(3, 15, Z, Z + 5.4, 0.3);
  s.faces([[[2.8, 3.5, Z], [15.2, 3.5, Z], [15.2, 2.75, Z + 5.6], [2.8, 2.75, Z + 5.6]]], '#2f3133', K.seam);
  for (const x of [3.1, 7, 11, 14.9]) s.rod([x, 0, Z + 5.3], [x, 2.8, Z + 5.3], 0.06, '#1c1d1e', 0.06, 6);
  const table = (x, z, a, y = 0) => {
    s.box(1.8, 0.06, 0.75, x, y + 0.76, z, '#9a7146', K.plank, a);
    const co = Math.cos(a), si = Math.sin(a);
    for (const e of [-0.72, 0.72]) s.box(1.8, 0.05, 0.28, x + e * si, y + 0.45, z + e * co, '#9a7146', K.plank, a);
    for (const e of [-0.7, 0.7]) s.box(0.07, 0.74, 1.5, x + e * co, y + 0.37, z - e * si, '#6f5233', 0, a);
  };
  for (const x of [5, 9, 13]) table(x, Z + 2.7, 0, 0.3);
  for (const [x, z] of [[-4, 10], [-8, 12.5], [-12, 9.5]]) table(x, z, 0.4 + x);
  // чёрный забор и низкая красная стенка у дороги
  for (let x = -15; x < 15; x += 2.5) s.slab(x, x + 2.45, -0.2, 1.7, -19.05, -19, C, K.sheet);
  s.wall(-15, -19, 15, -19, 1.7);
  for (let x = -14; x < 0; x += 2) s.slab(x, x + 1.9, -0.2, 0.7, 16, 16.35, '#9a3a30');
  s.wall(-14, 16.2, 0, 16.2, 0.7);
  for (const x of [-15, 3.2]) lantern(s, x, 14.4, 3.2);
  s.done();
}
function court(E) { // площадка с кольцами рядом: сетка вокруг, стена с граффити
  const { city } = E,
    P = city.A.pitch.map((p) => [p, Math.hypot(p[0][0] - 6320, p[0][1] + 2288)]).sort((a, b) => a[1] - b[1])[0];
  if (!P || P[1] > 130) return;
  const s = makeSite(E, [6320, -2288], [1, 0], 420), R = P[0].map((p) => [p[0] - 6320, p[1] + 2288]);
  const m = [R.reduce((a, p) => a + p[0], 0) / R.length, R.reduce((a, p) => a + p[1], 0) / R.length];
  let best = 0;
  R.forEach((p, i) => {
    const q = R[(i + 1) % R.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 3) return;
    if (l > best) best = l;
    const n = Math.max(1, Math.round(l / 3)), turn = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
    for (let k = 0; k < n; k++) {
      if (i === 0 && k === 1) continue; // вход
      const f = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t],
        c = f((k + 0.5) / n),
        a = f(k / n),
        b = f((k + 1) / n);
      s.pic('net', c[0], 1.8, c[1], l / n, 3.6, 0, { turn });
      s.rod([a[0], -0.3, a[1]], [a[0], 3.7, a[1]], 0.05, '#3d5a4a', 0.05, 6);
      s.wall(...a, ...b, 3.6);
    }
    if (l < best * 0.8) { // щит на короткой стороне
      const c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
        d = Math.hypot(m[0] - c[0], m[1] - c[1]),
        v = [(m[0] - c[0]) / d, (m[1] - c[1]) / d];
      const g = [c[0] + v[0] * 1.4, c[1] + v[1] * 1.4], h = [c[0] + v[0] * 2.3, c[1] + v[1] * 2.3];
      s.rod([...g.slice(0, 1), -0.3, g[1]], [g[0], 3.4, g[1]], 0.09, '#4c5256', 0.09, 8);
      s.rod([g[0], 3.2, g[1]], [h[0], 3.3, h[1]], 0.06, '#4c5256', 0.06, 6);
      s.box(1.8, 1.05, 0.05, h[0], 3.4, h[1], '#e9e7e0', 0, Math.atan2(v[0], v[1]));
      s.lathe(h[0] + v[0] * 0.3, 3.03, h[1] + v[1] * 0.3, [[0.23, 0], [0.25, 0.02], [0.23, 0.04]], '#d0562a', 0, 14);
      s.post(...g, 0.12);
    }
  });
  s.done();
}

// ── частные дома ──
function house(E, c, u, hu, hv, o) {
  const s = makeSite(E, c, u, 420), H = o.h, B = 0.55;
  s.slab(-hu - 0.06, hu + 0.06, -1.2, B, -hv - 0.06, hv + 0.06, o.plinth || '#7d7a73', K.rubble);
  s.slab(-hu, hu, B, H, -hv, hv, o.wall, o.kind);
  let t;
  if (o.hip) {
    t = hipRoof(s, hu, hv, H, o.k, o.roof, o.sheet, 0.6);
    // маленькие фронтоны над окнами
    for (const [d, at, l] of o.plain ? [] : [[0, hv, hu], [2, -hv, hu], [1, hu, hv], [3, -hu, hv]]) {
      const w = 2.3, up = H + w * 0.75, p = (e, y, off) => put3(spot(d, at, e, off), y), back = -l * 0.42;
      s.faces([[p(-w, H, 0.45), p(w, H, 0.45), p(0, up, 0.45)]], o.wall, o.kind);
      for (const e of [-1, 1]) {
        s.faces(
          [[
            p(e * (w + 0.35), H - 0.1, 0.75),
            p(0, up + 0.12, 0.75),
            p(0, up + 0.12, back),
            p(e * (w + 0.35), H + 0.02, back),
          ]],
          o.roof,
          o.sheet,
        );
      }
      s.pic('attic', ...p(0, H + 0.72, 0.5), 0.9, 0.9, d);
    }
  } else {
    t = H + hv * o.k;
    for (const e of [-1, 1]) {
      s.faces(
        [[[-hu - 0.5, H - 0.24, e * (hv + 0.45)], [hu + 0.5, H - 0.24, e * (hv + 0.45)], [hu + 0.5, t, 0], [
          -hu - 0.5,
          t,
          0,
        ]]],
        o.roof,
        o.sheet,
      );
      s.faces([[[e * hu, H, -hv], [e * hu, H, hv], [e * hu, t - 0.1, 0]]], o.gable || o.wall, K.plank);
      s.pic('attic', e * (hu + 0.04), H + hv * o.k * 0.42, 0, 0.8, 0.8, e > 0 ? 1 : 3);
      for (const z of [-1, 1]) {
        s.rod([e * (hu + 0.5), H - 0.24, z * (hv + 0.45)], [e * (hu + 0.5), t, 0], 0.07, '#d9d5c8', 0.07, 4);
      }
    }
  }
  for (const [d, at, l] of [[0, hv, hu], [2, -hv, hu], [1, hu, hv], [3, -hu, hv]]) {
    const n = Math.max(1, Math.round((2 * l) / 3));
    row(d, at, -l, l, n, (x, z, i) => {
      if (d === (o.door ?? 0) && i === (n >> 1)) return;
      s.pic(o.win, x, (B + H) / 2 + 0.2, z, 1.55, 1.75, d);
    });
    if (d !== (o.door ?? 0)) continue;
    const n2 = n >> 1, e = -l + ((n2 + 0.5) * 2 * l) / n, [x, z] = spot(d, at, e, 0.05), [X, Z] = spot(d, at, e, 0.9);
    s.pic('plank', x, B + 1.1, z, 1.15, 2.2, d); // крыльцо с навесом
    flush(s, d, X, Z, 2.2, B, 1.7, B / 2, '#8f8b83');
    flush(s, d, ...spot(d, at, e, 1.95), 2.2, B / 2, 0.5, B / 4, '#8f8b83');
    flush(s, d, X, Z, 2.6, 0.1, 2, B + 2.55, o.roof, o.sheet);
    for (const k of [-1.1, 1.1]) {
      const [a, b] = spot(d, at, e + k, 1.7);
      s.rod([a, 0, b], [a, B + 2.5, b], 0.06, '#cfc9ba', 0.06, 5);
    }
    s.floor(Math.min(X - 1.1, X + 1.1), Math.max(X - 1.1, X + 1.1), Z - 0.85, Z + 0.85, B);
  }
  s.slab(hu * 0.3 - 0.3, hu * 0.3 + 0.3, H, t + 0.7, -0.9, -0.3, '#8a5442', K.paving); // труба
  s.slab(hu * 0.3 - 0.38, hu * 0.3 + 0.38, t + 0.7, t + 0.8, -0.98, -0.22, '#5d5a55');
  // водосток и бочка
  s.rod([hu + 0.1, 0.4, hv + 0.1], [hu + 0.1, H, hv + 0.1], 0.05, '#c9c8c2', 0.05, 6);
  s.rod([hu + 0.5, 0, hv + 0.5], [hu + 0.5, 0.85, hv + 0.5], 0.29, '#3f5f7a', 0.29, 12);
  return s;
}
const shed = (s, x, z, w, d, h, color, roof) => { // сарай с односкатной крышей
  s.slab(x - w / 2, x + w / 2, -0.4, h, z - d / 2, z + d / 2, color, K.plank);
  s.faces(
    [[[x - w / 2 - 0.2, h, z + d / 2 + 0.3], [x + w / 2 + 0.2, h, z + d / 2 + 0.3], [
      x + w / 2 + 0.2,
      h + 0.6,
      z - d / 2 - 0.2,
    ], [x - w / 2 - 0.2, h + 0.6, z - d / 2 - 0.2]]],
    roof,
    K.seam,
  );
  s.pic('gate', x, h * 0.47, z + d / 2 + 0.04, 1.2, h * 0.86, 0);
  for (let i = 0; i < 4; i++) {
    s.wall(
      ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].slice(i, i + 1).concat([[[1, -1], [1, 1], [-1, 1], [-1, -1]][i]]).flatMap(
        ([a, b]) => [x + (a * w) / 2, z + (b * d) / 2],
      ),
      h,
    );
  }
};
const logs = (s, x, z, l) => { // поленница
  for (let j = 0; j < 5; j++) {
    for (let i = 0; i < l * 4; i++) {
      s.rod(
        [x + i * 0.25 + (j % 2) * 0.12, 0.13 + j * 0.23, z - 0.25],
        [x + i * 0.25 + (j % 2) * 0.12, 0.13 + j * 0.23, z + 0.25],
        0.12,
        ['#b08a5c', '#9a7448', '#c09a6a'][(i + j) % 3],
        0.12,
        6,
      );
    }
  }
};
function greyhouse(E) {
  const s = house(E, [7755, -1768.8], [0.7475, 0.6643], 4.75, 4.35, {
    h: 3.1,
    wall: '#b9b3a4',
    kind: K.brick,
    roof: '#8b8f8f',
    sheet: K.seam,
    k: 0.85,
    win: 'village2',
    gable: '#8f8a7c',
  });
  shed(s, -11, -7, 5, 3.6, 2.3, '#6d5b45', '#8a8d8b');
  logs(s, -7.5, -5.4, 2.6);
  s.done();
}
// угловой дом на две семьи: светлая вальмовая крыша, два крыльца под бурыми дощатыми фронтонами, внутрь можно войти
export const open = []; // дома, куда можно зайти: их ведёт main.js
function bighouse(E) {
  const c = [7570.65, -1597.1], s = makeSite(E, c, [0.924, 0.383], 420), H = FLOOR + ROOM + 0.24;
  const rooms = makeRooms(E, s, c, 420), SEAM = '#a3abab', FELT = '#6b4327', CON = '#99968e';
  for (
    const [x0, x1, z0, z1] of [[-HU, HU, HV - 0.3, HV], [-HU, HU, -HV, 0.3 - HV], [HU - 0.3, HU, -HV, HV], [
      -HU,
      0.3 - HU,
      -HV,
      HV,
    ]]
  ) s.slab(x0 - 0.05, x1 + 0.05, -1.2, FLOOR, z0 - 0.05, z1 + 0.05, '#8f8b84', 0);
  rooms.shell('#c4c6c2', K.brick);
  // перемычки и пояс под карнизом
  for (const z of [-HV, HV]) s.slab(-HU - 0.04, HU + 0.04, H - 0.22, H, z - 0.04, z + 0.04, '#b0aea6', K.brick);
  for (const x of [-HU, HU]) s.slab(x - 0.04, x + 0.04, H - 0.22, H, -HV - 0.04, HV + 0.04, '#b0aea6', K.brick);
  const k = 0.52, t = hipRoof(s, HU, HV, H, k, SEAM, K.seam, 0.62);
  // коньки и рёбра
  const a = HU + 0.62, b = HV + 0.62, r = a - b;
  s.rod([-r, t + 0.03, 0], [r, t + 0.03, 0], 0.08, '#aeb5b5', 0.08, 6);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      s.rod([x * a, H + 0.03, z * b], [x * r, t + 0.03, 0], 0.06, '#aeb5b5', 0.06, 5);
      s.rod(
        [x * (HU + 0.09), 0.25, z * (HV + 0.09)],
        [x * (HU + 0.09), H - 0.1, z * (HV + 0.09)],
        0.05,
        '#b9bdbc',
        0.05,
        7,
      );
      s.rod(
        [x * (HU + 0.09), 0.25, z * (HV + 0.09)],
        [x * (HU + 0.09), 0.12, z * (HV + 0.36)],
        0.05,
        '#b9bdbc',
        0.05,
        7,
      );
    }
  }
  // желоба
  for (const z of [-b, b]) s.rod([-a, H - 0.03, z], [a, H - 0.03, z], 0.06, '#aab0b0', 0.06, 6);
  for (const x of [-a, a]) s.rod([x, H - 0.03, -b], [x, H - 0.03, b], 0.06, '#aab0b0', 0.06, 6);
  // труба на заднем скате, рядом вытяжки и антенна
  s.slab(-0.55, 0.35, H + 1.2, t + 0.55, -2.35, -1.75, '#9a5a42', K.paving);
  s.slab(-0.63, 0.43, t + 0.55, t + 0.67, -2.43, -1.67, '#77736c');
  s.faces([[[-0.6, t + 0.9, -2.4], [0.4, t + 0.9, -2.4], [0.4, t + 1.05, -2.05], [-0.6, t + 1.05, -2.05]], [
    [-0.6, t + 0.9, -1.7],
    [0.4, t + 0.9, -1.7],
    [0.4, t + 1.05, -2.05],
    [-0.6, t + 1.05, -2.05],
  ]], '#8b9192');
  for (const x of [-0.55, 0.35]) s.rod([x, t + 0.6, -2.05], [x, t + 1, -2.05], 0.02, '#6d7274', 0.02, 4);
  for (const x of [-1.6, 1.6]) s.rod([x, H + 1.5, -3.9], [x, H + 3, -3.9], 0.07, '#8e9496', 0.07, 8);
  s.rod([4.6, H + 1, -3.2], [4.6, H + 5.2, -3.2], 0.025, '#7c8184', 0.02, 5);
  s.rod([4, H + 5, -3.2], [5.3, H + 5, -3.2], 0.012, '#9aa0a2', 0.012, 4);
  for (let i = 0; i < 6; i++) {
    s.rod(
      [4.05 + i * 0.22, H + 5, -3.55 + i * 0.03],
      [4.05 + i * 0.22, H + 5, -2.85 - i * 0.03],
      0.008,
      '#9aa0a2',
      0.008,
      4,
    );
  }
  // тарелка на стене
  s.lathe(-HU - 0.3, 2.6, -6.2, [[0.02, 0], [0.2, 0.03], [0.36, 0.12]], '#c9ccca', 0, 14);
  s.rod([-HU, 2.5, -6.2], [-HU - 0.3, 2.6, -6.2], 0.02, '#8b9092', 0.02, 5);
  for (const q of [-1, 1]) { // крыльцо каждой семьи
    const x = 3.4 * q, w = 1.75, up = H + 1.2, z1 = HV + 1.55, back = 3.4;
    s.faces([[[x - w, H + 0.02, z1 - 0.25], [x + w, H + 0.02, z1 - 0.25], [x, up, z1 - 0.25]]], FELT, K.plank);
    s.box(0.5, 0.42, 0.05, x, H + 0.5, z1 - 0.21, '#e2ded2');
    s.box(0.4, 0.32, 0.06, x, H + 0.5, z1 - 0.2, '#1c242a');
    for (const e of [-1, 1]) {
      s.faces(
        [[[x + e * (w + 0.22), H - 0.1, z1], [x, up + 0.1, z1], [x, up + 0.1, back], [
          x + e * (w + 0.22),
          H - 0.1,
          HV - 0.2,
        ]]],
        SEAM,
        K.seam,
      );
      s.rod([x + e * (w + 0.22), H - 0.12, z1], [x, up + 0.08, z1], 0.06, '#8b5a36', 0.06, 4);
      s.box(0.11, H - FLOOR, 0.11, x + e * 1.4, (H + FLOOR) / 2, z1 - 0.3, '#7a4e30', K.plank);
      // перила и дощатый низ
      s.box(0.05, 0.08, 1.25, x + e * 1.4, FLOOR + 0.92, HV + 0.65, '#7a4e30');
      s.slab(x + e * 1.4 - 0.025, x + e * 1.4 + 0.025, FLOOR, FLOOR + 0.88, HV, HV + 1.28, '#87603f', K.plank);
      const [p, g] = [[x + e * 1.4, HV], [x + e * 1.4, HV + 1.3]];
      s.wall(...p, ...g, FLOOR + 1, 0).cam = false;
    }
    s.slab(x - w, x + w, H - 0.06, H + 0.02, HV, z1 - 0.2, '#9a7046', K.plank);
    s.slab(x - 1.5, x + 1.5, -0.5, FLOOR, HV, HV + 1.4, CON);
    s.slab(x - 1.1, x + 1.1, -0.5, FLOOR * 0.66, HV + 1.4, HV + 1.75, CON);
    s.slab(x - 1.1, x + 1.1, -0.5, FLOOR * 0.33, HV + 1.75, HV + 2.1, CON);
    s.floor(x - 1.5, x + 1.5, HV - 0.4, HV + 1.4, FLOOR);
    s.floor(x - 1.1, x + 1.1, HV + 1.4, HV + 1.75, FLOOR * 0.66);
    s.floor(x - 1.1, x + 1.1, HV + 1.75, HV + 2.1, FLOOR * 0.33);
    s.box(0.12, 0.2, 0.12, x + q * 0.75, 2.75, HV + 0.07, '#e9dcb8'); // лампа и счётчик у двери
    s.box(0.32, 0.42, 0.16, x - q * 0.95, 2.05, HV + 0.08, '#8d9292');
    s.box(1.5, 0.05, 0.36, x + q * 3.2, 0.48, HV + 0.45, '#7a5a3a', K.plank); // лавка под окном
    for (const e of [-0.55, 0.55]) s.box(0.08, 0.5, 0.3, x + q * 3.2 + e, 0.22, HV + 0.45, '#5f452d');
  }
  // газовая труба жёлтой ниткой вдоль стены
  const gas = '#c9a63a';
  s.rod([-HU, 2.95, -HV - 0.12], [HU, 2.95, -HV - 0.12], 0.028, gas, 0.028, 6);
  s.rod([HU + 0.4, 0, -HV - 0.12], [HU + 0.4, 2.95, -HV - 0.12], 0.03, gas, 0.03, 6);
  s.rod([HU, 2.95, -HV - 0.12], [HU + 0.4, 2.95, -HV - 0.12], 0.03, gas, 0.03, 6);
  // бочка под водостоком, бельё на верёвке, поленница у стены
  s.rod([HU + 0.55, 0, HV - 0.4], [HU + 0.55, 0.88, HV - 0.4], 0.29, '#3f5f7a', 0.29, 14);
  s.post(HU + 0.55, HV - 0.4, 0.3);
  logs(s, -HU - 0.6, -2.5, 2.6);
  for (const x of [-15.5, -10.8]) {
    s.rod([x, -0.3, -9.6], [x, 2.1, -9.6], 0.05, '#6d6a62', 0.05, 6), s.post(x, -9.6, 0.1);
  }
  s.rod([-15.5, 2, -9.6], [-10.8, 2, -9.6], 0.008, '#c9c7bf', 0.008, 4);
  ['#d8d9d6', '#7a8fae', '#c9c3a9', '#a14d44', '#dfe0dd'].forEach((q, i) =>
    s.box(0.62, i % 2 ? 0.75 : 1.05, 0.015, -14.9 + i * 0.86, i % 2 ? 1.62 : 1.47, -9.6, q)
  );
  s.done();
  open.push(rooms);
  rooms.finish();
  backyard(E);
}
// задний двор: ряд сараев вдоль травяного проезда, за ним огороды с тёмным забором
function backyard(E) {
  const s = makeSite(E, [7585.5, -1616], [0.838, 0.546], 360), r = s.r;
  const WALL = ['#5d5344', '#6f6656', '#7b7466', '#4f4a42', '#8a8375', '#66503a'],
    ROOF = ['#585b5a', '#666864', '#4a4c4c', '#6f6e67'];
  for (let x = -21, i = 0; x < 24; i++) {
    const w = 3 + r() * 2.2, d = 5.4 + r() * 2, h = 2.15 + r() * 0.45, z1 = 3.2 - r() * 0.7, z0 = z1 - d, m = x + w / 2;
    const wall = WALL[Math.floor(r() * 6)], roof = ROOF[Math.floor(r() * 4)], brick = i % 5 === 3;
    s.slab(x, x + w - 0.08, -0.6, h, z0, z1, brick ? '#b8ab8c' : wall, brick ? K.brick : K.plank);
    if (i % 3 === 1) { // двускатный
      const t = h + 1.1;
      for (const e of [z0 - 0.3, z1 + 0.35]) {
        s.faces(
          [[[x - 0.12, h - 0.12, e], [x + w + 0.05, h - 0.12, e], [x + w + 0.05, t, (z0 + z1) / 2], [
            x - 0.12,
            t,
            (z0 + z1) / 2,
          ]]],
          roof,
          K.sheet,
        );
      }
      for (const e of [x, x + w - 0.08]) {
        s.faces([[[e, h, z0], [e, h, z1], [e, t - 0.05, (z0 + z1) / 2]]], wall, K.plank);
      }
    } else {
      s.faces(
        [[[x - 0.12, h + 0.55, z1 + 0.4], [x + w + 0.05, h + 0.55, z1 + 0.4], [x + w + 0.05, h + 0.02, z0 - 0.3], [
          x - 0.12,
          h + 0.02,
          z0 - 0.3,
        ]]],
        roof,
        K.sheet,
      );
      s.faces([[[x, h, z1], [x + w - 0.08, h, z1], [x + w - 0.08, h + 0.5, z1], [x, h + 0.5, z1]]], wall, K.plank);
      for (const e of [x, x + w - 0.08]) s.faces([[[e, h, z0], [e, h, z1], [e, h + 0.5, z1]]], wall, K.plank);
    }
    // дверь на петлях с замком, у широких ворота
    const g = w > 4.3 ? 2.3 : 0.95, door = ['#5a6b5c', '#4f3f30', '#6a7680', '#74553a'][i % 4];
    s.box(g, 1.95, 0.05, m, 0.98, z1 + 0.03, door, K.plank);
    if (g > 2) s.box(0.03, 1.95, 0.06, m, 0.98, z1 + 0.035, '#2b2723');
    for (const y of [0.45, 1.55]) s.box(g * 0.9, 0.06, 0.03, m, y, z1 + 0.07, '#3b3a38');
    s.box(0.09, 0.11, 0.05, m + g * 0.36, 1.05, z1 + 0.09, '#8f8d86');
    s.wall(x, z1, x + w, z1, h, -1);
    s.wall(x, z0, x + w, z0, h, -1);
    s.wall(x, z0, x, z1, h, -1);
    s.wall(x + w, z0, x + w, z1, h, -1);
    s.floor(x, x + w, z0, z1, h + 0.25);
    x += w + (i % 4 === 2 ? 0.9 : 0.02);
  }
  logs(s, -23, 1, 2.2);
  // старая шина, корыто, лист шифера у стены
  s.add(new THREE.TorusGeometry(0.27, 0.1, 7, 16).rotateX(1.35).translate(-9.5, 0.28, 3.9), '#242526');
  s.box(1.1, 1.5, 0.03, 3.2, 0.72, 3.75, '#83857f', K.sheet, 0, -0.18);
  // забор огородов: тёмные доски разной высоты
  const run = (x0, z0, x1, z1) => {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / 0.15), a = -Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, h = 1.35 + r() * 0.16;
      if (r() < 0.03) continue;
      s.box(
        0.125,
        h,
        0.02,
        x0 + (x1 - x0) * t,
        h / 2 - 0.02,
        z0 + (z1 - z0) * t,
        WALL[Math.floor(r() * 4)],
        0,
        a,
        0,
        (r() - 0.5) * 0.05,
      );
    }
    for (const y of [0.4, 1.1]) s.box(l, 0.07, 0.04, (x0 + x1) / 2, y, (z0 + z1) / 2 - 0.03, '#4a4238', 0, a);
    s.wall(x0, z0, x1, z1, 1.4, -1).cam = false;
  };
  run(-24, -19.5, 25, -19.5);
  run(-24, -19.5, -24, -5);
  run(25, -19.5, 25, -5);
  s.done();
}
function nextdoor(E) { // соседний дом: такой же вальмовой, крыша старая, серая
  const s = house(E, [7614.3, -1579.1], [0.935, 0.354], 10, 7.6, {
    h: 3.4,
    wall: '#c2b69c',
    kind: K.brick,
    roof: '#6f7472',
    sheet: K.sheet,
    k: 0.52,
    win: 'village2',
    hip: true,
    plain: true,
    plinth: '#85817a',
  });
  s.done();
}
function oldlong(E) { // длинный одноэтажный дом через улицу: шифер в заплатах, штукатурка облезла
  const hu = 20.9, hv = 6.2, k = 0.42, H = 3.3;
  const s = house(E, [7564.85, -1555.65], [0.897, 0.441], hu, hv, {
    h: H,
    wall: '#b7ab94',
    kind: 0,
    roof: '#77766f',
    sheet: K.sheet,
    k,
    win: 'village2',
    door: 2,
    gable: '#6a5a48',
    plinth: '#7b776f',
  });
  const r = s.r;
  for (let i = 0; i < 26; i++) { // заплаты и тёмные листы на скатах
    const e = i % 2 ? 1 : -1,
      x = (r() - 0.5) * 2 * (hu - 1.5),
      w = 0.6 + Math.floor(r() * 3) * 0.55,
      a = 0.12 + r() * 0.6;
    const at = (q) => [e * hv * (1 - q), H + hv * k * q + 0.035];
    const [z0, y0] = at(a), [z1, y1] = at(Math.min(0.97, a + 0.24));
    s.faces(
      [[[x - w, y0, z0], [x + w, y0, z0], [x + w, y1, z1], [x - w, y1, z1]]],
      ['#5c5b56', '#8f8e86', '#4d4b47', '#9c9a90'][i % 4],
      K.sheet,
    );
  }
  for (const x of [-14, -3, 13]) {
    const t = H + hv * k;
    s.slab(x - 0.3, x + 0.3, H + 1, t + 0.6, -1, -0.45, '#85523f', K.paving);
    s.slab(x - 0.37, x + 0.37, t + 0.6, t + 0.7, -1.07, -0.38, '#5d5a55');
  }
  for (let i = 0; i < 9; i++) { // где отпала штукатурка, видно кирпич
    const x = (r() - 0.5) * 2 * (hu - 1);
    s.box(0.5 + r() * 0.9, 0.25 + r() * 0.4, 0.02, x, 0.75 + r() * 0.35, -hv - 0.006, '#94604a', K.paving);
  }
  s.done();
}
function cabin(E) { // бревенчатый дом с участком у самого леса
  riverBend(E);
  open.push(logHouse(E, HOME, AXIS), plotYard(E));
}

// ── улица Новая ──
function rowhouse(E, h) {
  const [x, z, roof, sheet, wall, kind, win, gable, , , o = {}] = h.own.look, F = frameOf(h.own.ring);
  const at = onStreet(x, z), Y = YARDS.find((q) => q.x === x && q.z === z), t = spotAt(at.s, 0);
  // крыльцо смотрит туда, где калитка: разворачиваем дом, если надо
  let u = F.u;
  if ((-u[1] * t.ux + u[0] * t.uz) * Y.up < 0) u = [-u[0], -u[1]];
  const H = 3.2, hu = F.hu, hv = F.hv, wood = kind === 'plank', k = o.barn ? 0.5 : 0.78;
  const s = house(E, F.c, u, hu, hv, {
      h: H,
      wall,
      kind: K[kind],
      roof,
      sheet: K[sheet],
      k: o.hip ? 0.62 : k,
      win,
      gable,
      hip: !!o.hip,
      plain: true,
      plinth: wood ? '#a49c90' : '#8a867d',
    }),
    r = s.r,
    w = 0.1;
  if (wood) { // углы сруба зашиты белой доской, под окнами пояс
    const trim = o.left ? '#77705f' : '#e6e2d6';
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) s.box(0.2, H - 0.55, 0.2, a * (hu - 0.04), (H + 0.55) / 2, b * (hv - 0.04), trim);
    }
    for (const b of [-1, 1]) s.box(2 * hu, 0.09, w, 0, 1.12, b * (hv + 0.01), trim);
    for (const a of [-1, 1]) s.box(w, 0.09, 2 * hv, a * (hu + 0.01), 1.12, 0, trim);
  }
  if (o.band) {
    for (const b of [-1, 1]) s.box(2 * hu + 0.04, 0.56, 0.06, 0, 0.84, b * (hv + 0.01), '#6d2f2a', K.plank);
    for (const a of [-1, 1]) s.box(0.06, 0.56, 2 * hv + 0.04, a * (hu + 0.01), 0.84, 0, '#6d2f2a', K.plank);
  }
  if (o.left) { // брошенный дом: окна забиты крест-накрест, листов не хватает
    for (const [d, a, l] of [[0, hv, hu], [2, -hv, hu], [1, hu, hv], [3, -hu, hv]]) {
      const n = Math.max(1, Math.round((2 * l) / 3));
      row(d, a, -l, l, n, (X, Z, i) => {
        if (d === 0 && i === n >> 1) return;
        for (const q of [0.62, -0.5, 0.08]) {
          s.box(
            d % 2 ? 0.05 : 1.9,
            0.17,
            d % 2 ? 1.9 : 0.05,
            X,
            2 + q * 0.7,
            Z,
            '#8a8172',
            0,
            0,
            d % 2 ? q * 0.4 : 0,
            d % 2 ? 0 : q * 0.4,
          );
        }
      }, 0.12);
    }
    for (let i = 0; i < 7; i++) {
      const X = (r() - 0.5) * 1.7 * hu, q = 0.15 + r() * 0.6, e = i % 2 ? 1 : -1, y = (v) => H + hv * k * v + 0.03;
      s.faces([[
        [X, y(q), e * hv * (1 - q)],
        [X + 1, y(q), e * hv * (1 - q)],
        [X + 1, y(q + 0.16), e * hv * (0.84 - q)],
        [
          X,
          y(q + 0.16),
          e * hv * (0.84 - q),
        ],
      ]], '#24211d');
    }
  } else if (sheet === 'sheet') { // шифер чинили: светлые и тёмные листы
    for (let i = 0; i < 5 && !o.hip; i++) {
      const X = (r() - 0.5) * 1.7 * hu, q = 0.1 + r() * 0.6, e = i % 2 ? 1 : -1, y = (v) => H + hv * k * v + 0.03;
      const m = 0.55 + r() * 0.5;
      s.faces(
        [[[X - m, y(q), e * hv * (1 - q)], [X + m, y(q), e * hv * (1 - q)], [X + m, y(q + 0.24), e * hv * (0.76 - q)], [
          X - m,
          y(q + 0.24),
          e * hv * (0.76 - q),
        ]]],
        ['#6b6a64', '#c2bfb2', '#8a877c'][i % 3],
        K.sheet,
      );
    }
  }
  if (!o.left) { // антенна на коньке, у половины домов тарелка
    const t = H + (o.hip ? hv * 0.62 : hv * k), X = -hu * 0.45;
    s.rod([X, t - 0.2, 0], [X, t + 2.6, 0], 0.022, '#7c8184', 0.018, 5);
    for (let i = 0; i < 5; i++) {
      s.rod(
        [X - 0.5 + i * 0.22, t + 2.45, -0.34 + i * 0.03],
        [X - 0.5 + i * 0.22, t + 2.45, 0.34 - i * 0.03],
        0.008,
        '#9aa0a2',
        0.008,
        4,
      );
    }
    s.rod([X - 0.55, t + 2.45, 0], [X + 0.45, t + 2.45, 0], 0.012, '#9aa0a2', 0.012, 4);
    if (r() < 0.5) s.lathe(hu * 0.7, 2.7, hv + 0.25, [[0.02, 0], [0.2, 0.03], [0.34, 0.11]], '#c9ccca', 0, 12);
    s.rod([-hu, 2.98, -hv - 0.1], [hu, 2.98, -hv - 0.1], 0.025, '#c9a63a', 0.025, 5); // газ
    s.rod([hu + 0.02, 0, -hv - 0.1], [hu + 0.02, 2.98, -hv - 0.1], 0.027, '#c9a63a', 0.027, 5);
  }
  s.done();
}
// заборы, калитки, сараи, столбы. Одна сетка на несколько дворов, и дом можно взорвать, не тронув соседский забор
function newstreet(E) {
  const { city } = E, dark = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
  const homes = city.B.filter((h) => Math.abs(h.x - 7680) < 180 && Math.abs(h.z + 1745) < 170);
  const taken = (x, z, m) => inShed(x, z, m) || homes.some((h) => inside(x, z, h.p));
  const list = [...YARDS].sort((a, b) => a.s - b.s), GROUP = 5;
  for (let g = 0; g < list.length; g += GROUP) {
    const part = list.slice(g, g + GROUP), c0 = spotAt(part[part.length >> 1].s, 0);
    const s = makeSite(E, [c0.x, c0.z], [1, 0], 300), r = s.r;
    const L = (a, o) => { // метры вдоль улицы и вбок → свои оси
      const p = spotAt(a, o);
      return [p.x - c0.x, p.z - c0.z];
    };
    const yaw = (p, q) => -Math.atan2(q[1] - p[1], q[0] - p[0]);
    const beam = (p, q, y, h, d, color, kind = 0) =>
      s.box(
        Math.hypot(q[0] - p[0], q[1] - p[1]),
        h,
        d,
        (p[0] + q[0]) / 2,
        y,
        (p[1] + q[1]) / 2,
        color,
        kind,
        yaw(p, q),
      );
    const post = (p, h, color, w = 0.11) => s.box(w, h + 0.3, w, p[0], h / 2 - 0.15, p[1], color);
    const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    // кусок забора от p до q
    const pane = (p, q, kind, color, k = 1) => {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]), wood = dark(color, 0.62);
      post(p, kind === 'mesh' ? 1.25 * k : 1.5 * k, kind === 'iron' ? '#4c4f50' : wood);
      if (kind === 'iron') {
        beam(p, q, 0.95 * k, 1.7 * k, 0.03, color, K.sheet);
        beam(p, q, 1.8 * k, 0.04, 0.07, dark(color, 0.8));
      } else if (kind === 'plank') {
        const n = Math.max(1, Math.round(l / 0.54));
        for (let i = 0; i < n; i++) {
          const h = (1.58 + r() * 0.12) * k;
          beam(
            mix(p, q, i / n),
            mix(p, q, (i + 1) / n),
            h / 2 + 0.03,
            h,
            0.025,
            dark(color, 0.88 + r() * 0.24),
            K.boards,
          );
        }
        for (const y of [0.45, 1.3]) beam(p, q, y * k, 0.07, 0.1, wood);
      } else if (kind === 'picket') {
        const n = Math.max(1, Math.round(l / 0.15)), a = yaw(p, q);
        for (let i = 0; i < n; i++) {
          const m = mix(p, q, (i + 0.5) / n), h = (1.2 + (i % 2) * 0.05) * k;
          s.box(0.075, h, 0.02, m[0], h / 2 + 0.08, m[1], dark(color, 0.88 + r() * 0.24), 0, a);
        }
        for (const y of [0.35, 0.98]) beam(p, q, y * k, 0.06, 0.07, wood);
      } else { // жерди
        for (const y of [0.4, 0.78, 1.14]) {
          s.rod([p[0], y * k + r() * 0.05, p[1]], [q[0], y * k + r() * 0.05, q[1]], 0.04, '#8b7f6a', 0.032, 5);
        }
      }
    };
    const line = (P, kind, color, k) => { // ломаная без кусков, где стоит дом, сарай или идёт дорога
      const wall = (p, q) =>
        s.wall(p[0], p[1], q[0], q[1], (kind === 'iron' || kind === 'plank' ? 1.7 : 1.2) * k, -1).cam = false;
      let from = null;
      for (let i = 1; i < P.length; i++) {
        const m = mix(P[i - 1], P[i], 0.5), X = m[0] + c0.x, Z = m[1] + c0.z;
        const ok = !taken(X, Z, 0.2) && city.roadAt(X, Z) < 0.2 && onStreet(X, Z).d > 5.2;
        if (ok) {
          pane(P[i - 1], P[i], kind, color, k);
          from ||= P[i - 1];
        }
        if (from && (!ok || i === P.length - 1)) {
          wall(from, P[ok ? i : i - 1]);
          from = null;
        }
      }
    };
    for (const h of part) {
      const [, , , , , , , , kind, color, o = {}] = h.q, e = h.side, F = FRONT;
      const run = (a, b, off = F) => {
        const n = Math.max(1, Math.round((b - a) / 2.4));
        return b - a < 0.3 ? [] : Array.from({ length: n + 1 }, (_, i) => L(a + ((b - a) * i) / n, off * e));
      };
      // спереди: забор, калитка метр шириной, ворота в две створки
      const D = [h.door - 0.55, h.door + 0.55], G = [h.drive - 1.6, h.drive + 1.6];
      const holes = h.shut ? [] : [D, G].sort((a, b) => a[0] - b[0]);
      let a = h.s0;
      for (const q of [...holes, [h.s1, h.s1]]) {
        line(run(a, q[0]), kind, color, 1);
        a = Math.max(a, q[1]);
      }
      if (!h.shut) {
        const top = kind === 'mesh' ? 1.4 : 1.75,
          paint = o.left ? '#6a6252' : kind === 'mesh' ? '#5b7a8c' : dark(color, 0.92);
        const leaf = (p, q, turn, w0 = 0) => { // створка: рама, доски, косая
          const l = Math.hypot(q[0] - p[0], q[1] - p[1]) - w0,
            A = yaw(p, q) + turn,
            co = Math.cos(A),
            si = -Math.sin(A);
          const at = (t) => [p[0] + co * l * t, p[1] + si * l * t], b = at(1);
          beam(p, b, top / 2 + 0.04, top - 0.1, 0.03, paint, kind === 'iron' ? K.sheet : K.boards);
          for (const y of [0.32, top - 0.3]) beam(p, b, y, 0.09, 0.07, dark(paint, 0.72));
          return b;
        };
        const P = [L(D[0], F * e), L(D[1], F * e)], T = [L(G[0], F * e), L(G[1], F * e)], M = mix(T[0], T[1], 0.5);
        for (const p of [...P, ...T]) {
          s.box(0.15, top + 0.5, 0.15, p[0], top / 2 + 0.02, p[1], dark(paint, 0.6));
          s.box(0.2, 0.05, 0.2, p[0], top + 0.29, p[1], dark(paint, 0.85));
        }
        leaf(P[0], P[1], e * (1.1 + r() * 0.5) * (o.left ? 1.2 : 1)); // калитка приоткрыта внутрь двора
        const wide = r() < 0.3 && !o.left;
        const b0 = leaf(T[0], M, wide ? e * 1.35 : 0, 0.02), b1 = leaf(T[1], M, wide ? -e * 1.35 : 0, 0.02);
        if (!wide) s.wall(T[0][0], T[0][1], T[1][0], T[1][1], top, -1).cam = false;
        else for (const [p, b] of [[T[0], b0], [T[1], b1]]) s.wall(p[0], p[1], b[0], b[1], top, -1).cam = false;
        // почтовый ящик на столбе калитки, лавка у забора
        if (!o.left) {
          const m = L(D[0] - 0.02, (F - 0.16) * e), A = yaw(P[0], P[1]);
          s.box(0.3, 0.36, 0.12, m[0], 1.2, m[1], ['#2f5f9a', '#3f6f58', '#8a3a30'][Math.floor(r() * 3)], 0, A);
          const B = h.s - h.up * 2.5;
          if (r() < 0.45) {
            const q0 = L(B - 0.8, (F - 0.45) * e), q1 = L(B + 0.8, (F - 0.45) * e);
            beam(q0, q1, 0.48, 0.05, 0.32, '#7d6a50');
            for (const t of [0.12, 0.88]) {
              s.box(0.1, 0.48, 0.26, ...[mix(q0, q1, t)].flatMap(([x, z]) => [x, 0.22, z]), '#5f5140', 0, A);
            }
          }
        }
      }
      // межа вглубь: у соседей один забор на двоих
      const deep = (at) => Array.from({ length: 12 }, (_, i) => L(at, (F + i * 2.4) * e));
      const next = list.some((q) => q !== h && q.side === e && Math.abs(q.s0 - h.s1) < 0.1);
      line(deep(h.s0), r() < 0.6 ? 'plank' : 'mesh', '#6b6150', 0.8);
      if (!next) line(deep(h.s1), 'plank', '#6b6150', 0.8);
    }
    // сараи этого куска улицы
    for (const q of SHEDS) {
      const near = list.reduce((a, b) => Math.hypot(a.x - q.x, a.z - q.z) < Math.hypot(b.x - q.x, b.z - q.z) ? a : b);
      if (!part.includes(near)) continue;
      const e = q.side, vx = -q.uz * e, vz = q.ux * e, hw = q.w / 2, hd = q.d / 2, h = q.h; // v смотрит от улицы
      const at = (a, b) => [q.x - c0.x + q.ux * a + vx * b, q.z - c0.z + q.uz * a + vz * b],
        p3 = (a, b, y) => put3(at(a, b), y);
      const A = Math.atan2(-q.uz, q.ux), R = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]], [mx, mz] = at(0, 0);
      const garage = q.kind === 'garage', face = -hd - 0.03; // ворота и дверь к улице
      if (q.kind === 'canopy') { // навес на столбах, под ним лавка
        for (const [a, b] of R) {
          const p = at(a, b);
          s.rod([p[0], -0.3, p[1]], [p[0], h + (b > 0 ? 0.3 : 0), p[1]], 0.05, '#9a9a94', 0.05, 6), s.post(...p, 0.1);
        }
        for (let i = 0; i < 6; i++) { // полосатый
          const a = -hw - 0.2 + (i * (q.w + 0.4)) / 6, b = a + (q.w + 0.4) / 6;
          s.faces(
            [[p3(a, -hd - 0.3, h), p3(b, -hd - 0.3, h), p3(b, hd + 0.3, h + 0.35), p3(a, hd + 0.3, h + 0.35)]],
            i % 2 ? '#e6e2d8' : q.roof,
          );
        }
        continue;
      }
      s.box(q.w, h + 0.5, q.d, mx, h / 2 - 0.25, mz, q.wall, garage ? K.brick : K.boards, A);
      if (q.kind === 'lean') {
        const up = h + 0.55;
        s.faces(
          [[
            p3(-hw - 0.2, -hd - 0.35, up),
            p3(hw + 0.2, -hd - 0.35, up),
            p3(hw + 0.2, hd + 0.2, h),
            p3(-hw - 0.2, hd + 0.2, h),
          ]],
          q.roof,
          K.sheet,
        );
        s.faces([[p3(-hw, -hd, h), p3(hw, -hd, h), p3(hw, -hd, up - 0.04), p3(-hw, -hd, up - 0.04)]], q.wall, K.boards);
        for (const a of [-hw, hw]) s.faces([[p3(a, -hd, h), p3(a, hd, h), p3(a, -hd, up - 0.04)]], q.wall, K.boards);
      } else {
        const t = h + hw * 0.62;
        for (const a of [-1, 1]) {
          s.faces(
            [[
              p3(a * (hw + 0.3), -hd - 0.3, h - 0.16),
              p3(a * (hw + 0.3), hd + 0.3, h - 0.16),
              p3(0, hd + 0.3, t),
              p3(0, -hd - 0.3, t),
            ]],
            q.roof,
            garage ? K.seam : K.sheet,
          );
          s.faces(
            [[p3(-hw, a * hd, h), p3(hw, a * hd, h), p3(0, a * hd, t - 0.05)]],
            q.wall,
            garage ? K.brick : K.boards,
          );
        }
      }
      const gate = garage ? Math.min(2.5, q.w - 0.7) : 1, [gx, gz] = at(garage ? 0 : -hw * 0.35, face);
      const tone = garage ? '#3f6f9a' : dark(q.wall, 0.7), tall = garage ? 2.1 : 1.85;
      s.box(gate, tall, 0.05, gx, tall / 2, gz, tone, garage ? K.sheet : K.boards, A);
      if (garage) s.box(0.03, tall, 0.07, gx, tall / 2, gz, '#22272b', 0, A);
      for (const y of [0.4, tall - 0.35]) s.box(gate * 0.92, 0.06, 0.08, gx, y, gz, '#34322f', 0, A);
      if (!garage && q.w > 4) {
        const [i, j] = at(hw * 0.5, face);
        s.box(0.7, 0.5, 0.05, i, 1.5, j, '#c9c5b8', 0, A), s.box(0.58, 0.38, 0.07, i, 1.5, j, '#20282d', 0, A);
      }
      R.forEach((a, i) => s.wall(...at(...a), ...at(...R[(i + 1) % 4]), h));
    }
    s.done();
  }
  // ── столбы и провода вдоль улицы, к домам отводы ──
  const mid = spotAt(230, 0), s = makeSite(E, [mid.x, mid.z], [1, 0], 420), H = 7.6, poles = [];
  const loc = (p) => [p.x - mid.x, p.z - mid.z];
  for (let a = 74, i = 0; a < 480; a += 33, i++) {
    const tries = [0, 3, -3, 6, -6].map((d) => a + d);
    const at = tries.find((q) => {
      const p = spotAt(q, -5.1);
      return YARDS.every((h) => h.side > 0 || (Math.abs(h.drive - q) > 2.1 && Math.abs(h.door - q) > 0.9)) &&
        onStreet(p.x, p.z).d > 4.6 &&
        city.roadAt(p.x, p.z) < 0.3;
    });
    if (at === undefined) continue;
    const p = spotAt(at, -5.1), [x, z] = loc(p), n = [-p.uz, p.ux]; // n смотрит на улицу
    s.rod([x, -0.6, z], [x, H + 0.4, z], 0.13, '#a3a199', 0.085, 7);
    s.box(1.5, 0.07, 0.07, x, H, z, '#6d6f6c', 0, Math.atan2(-n[1], n[0]));
    s.post(x, z, 0.15);
    const pins = [-0.68, -0.28, 0.28, 0.68].map((o) => [x + n[0] * o, H + 0.17, z + n[1] * o]);
    for (const q of pins) s.rod([q[0], H, q[2]], q, 0.035, '#ddd9cc', 0.03, 5);
    if (i % 2 === 0) {
      const q = [x + n[0] * 1.9, H - 0.35, z + n[1] * 1.9];
      s.rod([x, H - 1.1, z], q, 0.03, '#7b7e7c', 0.03, 5);
      s.box(0.55, 0.1, 0.2, q[0], q[1], q[2], '#8d908d', 0, Math.atan2(-n[1], n[0]));
      s.box(0.36, 0.03, 0.15, q[0], q[1] - 0.06, q[2], '#fff3d6', K.glow, Math.atan2(-n[1], n[0]));
      LAMPS.push([...s.W(q[0], q[2]), q[1] - 0.1, 0]);
    }
    poles.push({ pins, x, z, s: at });
  }
  const wire = (p, q, sag) => {
    let a = p;
    for (let i = 1; i <= 5; i++) {
      const t = i / 5,
        b = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - sag * 4 * t * (1 - t), p[2] + (q[2] - p[2]) * t];
      s.rod(a, b, 0.012, '#26282a', 0.012, 3);
      a = b;
    }
  };
  poles.forEach((p, i) => {
    const q = poles[i + 1];
    if (q && q.s - p.s < 48) p.pins.forEach((v, k) => wire(v, q.pins[k], 0.45));
  });
  for (const h of YARDS) {
    if (h.q[10]?.left || !poles.length) continue;
    const p = poles.reduce((a, b) => Math.abs(b.s - h.s) < Math.abs(a.s - h.s) ? b : a);
    if (Math.abs(p.s - h.s) > 24) continue;
    const t = spotAt(h.s, h.side * Math.max(8, h.d - 4.6)), [x, z] = loc(t);
    wire(p.pins[h.side > 0 ? 3 : 0], [x, 3.5, z], 0.35);
  }
  // колонка с водой, куча песка, штабель кирпича у забора
  const thing = (a, o) => loc(spotAt(a, o));
  {
    const [x, z] = thing(206, 5);
    s.rod([x, 0, z], [x, 0.95, z], 0.09, '#2f5f9a', 0.08, 9), s.ball(x, 0.97, z, 0.1, '#2f5f9a');
    s.rod([x, 0.72, z], [x - 0.3, 0.66, z + 0.08], 0.03, '#2f5f9a', 0.03, 6);
    s.rod([x, 0.9, z], [x + 0.12, 1.12, z], 0.014, '#7c8184', 0.014, 5);
    s.box(1.1, 0.1, 1.1, x - 0.2, 0.02, z, '#8f8d86'), s.post(x, z, 0.14);
  }
  for (const [a, o, R] of [[252, -5.1, 0.95], [395, 4.9, 1.1]]) {
    const [x, z] = thing(a, o);
    s.lathe(x, -0.03, z, [[0.02, R * 0.62], [R * 0.45, R * 0.42], [R, 0.05], [R * 1.12, 0]], '#8d7a55', 0, 14);
  }
  {
    const [x, z] = thing(150, 5.1);
    s.box(1, 0.66, 0.5, x, 0.33, z, '#c9c2b0', K.brick, 0.6);
    s.box(0.5, 0.13, 0.5, x + 0.1, 0.72, z, '#c9c2b0', K.brick, 0.6), s.post(x, z, 0.5);
  }
  s.done();
}
const BUILD = {
  ...OLD_BUILD,
  rowhouse,
  palace,
  grotto,
  riverside,
  office,
  podium,
  avenue,
  hangar,
  panels,
  lowrise,
  greyhouse,
  bighouse,
  nextdoor,
  oldlong,
  cabin,
};
export function buildLandmarks(E) {
  for (const h of E.city.B) if (h.own) BUILD[h.own.kind](E, h);
  const has = (k) => E.city.B.some((h) => h.own?.kind === k);
  if (has('palace')) cathedral(E), chapel(E), park(E), embankment(E), bridge(E);
  if (has('hangar')) court(E);
  if (has('merchant')) oldStreet(E);
  if (YARDS.length) newstreet(E);
}
