import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { bender, bendGeo, bendPoints, corner } from './car-lines.js';
import { sportParts, SPORTS } from './sports-cars.js';
import { ARMY, armyGeometry, letters } from './army-cars.js';
import { uazGeometry } from './uaz.js';
import { box, clamp, lerp, merge, paint, rod, smooth } from '../core/utils.js';

// Кузова протяжкой сечений. x вперёд, y вверх, +z направо, руль слева. Крыша со стойками и дырами под стёкла, внутри салон.
// top: линия капота и багажника, gh: силуэт крыши, B: средняя стойка, C: задний край боковых стёкол, ws/rs: где лобовое и заднее
export const SPECS = {
  lada: {
    r: -2.02,
    f: 2.02,
    W: 0.795,
    wx: [-1.212, 1.212],
    R: 0.3,
    belt: 0.92,
    wr: 0.61,
    B: -0.2,
    C: -0.94,
    ws: [0.27, 0.8],
    rs: [-1.25, -0.95],
    face: 'lada',
    chrome: 1,
    top: [[-2.02, 0.84], [-1.96, 0.9], [-1.2, 0.93], [-0.9, 0.93], [0.8, 0.9], [1.7, 0.85], [1.98, 0.82], [2.02, 0.78]],
    gh: [[-1.3, 0.93], [-0.93, 1.33], [-0.8, 1.41], [-0.25, 1.44], [0.18, 1.41], [0.27, 1.37], [0.86, 0.91]],
  },
  wagon: {
    r: -2.02,
    f: 2.02,
    W: 0.795,
    wx: [-1.212, 1.212],
    R: 0.3,
    belt: 0.92,
    wr: 0.61,
    B: -0.2,
    C: -1.72,
    D: -0.98,
    ws: [0.2, 0.8],
    rs: [-1.93, -1.77],
    face: 'lada',
    chrome: 0,
    top: [[-2.02, 0.84], [-1.96, 0.9], [-1.2, 0.93], [-0.9, 0.93], [0.8, 0.9], [1.7, 0.85], [1.98, 0.82], [2.02, 0.78]],
    gh: [[-1.95, 0.92], [-1.78, 1.36], [-1.6, 1.425], [-0.2, 1.44], [0.2, 1.41], [0.86, 0.91]],
  },
  audi: {
    r: -2.18,
    f: 2.18,
    W: 0.845,
    wx: [-1.27, 1.29],
    R: 0.305,
    belt: 0.93,
    wr: 0.6,
    B: -0.14,
    C: -1.12,
    ws: [0.24, 0.99],
    rs: [-1.55, -1.02],
    face: 'audi',
    chrome: 0,
    round: 0.075,
    top: [[-2.18, 0.78], [-2.12, 0.92], [-1.95, 0.95], [-1.3, 0.96], [0.9, 0.93], [1.55, 0.85], [2.0, 0.74], [
      2.14,
      0.69,
    ], [2.18, 0.63]],
    gh: [[-1.62, 0.95], [-1.02, 1.29], [-0.78, 1.365], [-0.4, 1.39], [-0.05, 1.39], [0.2, 1.35], [1.05, 0.92]],
  },
  hatch: {
    r: -1.92,
    f: 2.05,
    W: 0.865,
    wx: [-1.25, 1.28],
    R: 0.315,
    belt: 0.98,
    wr: 0.62,
    B: -0.12,
    C: -1.36,
    ws: [0.3, 1.1],
    rs: [-1.88, -1.5],
    face: 'modern',
    grille: 'slim',
    tail: 1,
    round: 0.09,
    top: [[-1.92, 0.9], [-1.87, 0.98], [0.95, 0.99], [1.55, 0.935], [1.9, 0.85], [2.02, 0.785], [2.05, 0.735]],
    gh: [[-1.9, 0.98], [-1.62, 1.36], [-1.3, 1.46], [-0.4, 1.5], [0.0, 1.49], [0.3, 1.44], [1.16, 0.99]],
  },
  sedan: {
    r: -2.3,
    f: 2.3,
    W: 0.9,
    wx: [-1.36, 1.38],
    R: 0.325,
    belt: 0.98,
    wr: 0.63,
    B: -0.1,
    C: -1.22,
    ws: [0.36, 1.2],
    rs: [-1.86, -1.12],
    face: 'modern',
    grille: 'wide',
    round: 0.09,
    top: [[-2.3, 0.86], [-2.24, 0.99], [-1.9, 1.03], [1.05, 0.98], [1.7, 0.925], [2.13, 0.84], [2.27, 0.775], [
      2.3,
      0.725,
    ]],
    gh: [[-1.95, 1.0], [-1.1, 1.34], [-0.8, 1.42], [-0.35, 1.45], [0.05, 1.44], [0.36, 1.39], [1.26, 0.98]],
  },
  suv: {
    r: -2.18,
    f: 2.22,
    W: 0.915,
    wx: [-1.33, 1.34],
    R: 0.36,
    belt: 1.1,
    wr: 0.66,
    B: -0.12,
    C: -1.5,
    ws: [0.34, 1.05],
    rs: [-2.1, -1.74],
    face: 'modern',
    grille: 'tall',
    round: 0.09,
    top: [[-2.18, 1.0], [-2.12, 1.1], [0.9, 1.11], [1.6, 1.075], [2.05, 1.0], [2.19, 0.93], [2.22, 0.875]],
    gh: [[-2.14, 1.1], [-1.86, 1.5], [-1.55, 1.6], [-0.5, 1.65], [0.05, 1.64], [0.34, 1.57], [1.12, 1.1]],
  },
  van: {
    r: -2.18,
    f: 2.16,
    W: 0.905,
    wx: [-1.38, 1.36],
    R: 0.325,
    belt: 1.03,
    wr: 0.7,
    B: -0.05,
    C: -1.86,
    D: -1.05,
    ws: [0.5, 1.42],
    rs: [-2.14, -1.99],
    face: 'modern',
    grille: 'slim',
    tail: 1,
    round: 0.08,
    top: [[-2.18, 0.95], [-2.12, 1.03], [1.3, 1.04], [1.75, 0.955], [2.02, 0.87], [2.13, 0.8], [2.16, 0.745]],
    gh: [[-2.15, 1.03], [-2.03, 1.58], [-1.86, 1.71], [-0.4, 1.77], [0.2, 1.74], [0.5, 1.66], [1.5, 1.04]],
  },
};
// УАЗ патруля: коробка на высоких колёсах, оранжевая полоса, маячок, запаска сзади
SPECS.uaz = {
  r: -2.12,
  f: 2.08,
  W: 0.86,
  wx: [-1.2, 1.18],
  R: 0.375,
  belt: 1.27,
  wr: 0.78,
  B: -0.14,
  C: -1.85,
  D: -0.95,
  face: 'uaz',
  wb: 1,
  lamp: [0.3, 2.08, 0.4],
  max: 17,
  fast: 23,
};
// скорая: высокий белый фургон, красная полоса, 103, синие маячки
SPECS.med = {
  r: -2.62,
  f: 2.5,
  W: 0.99,
  wx: [-1.62, 1.6],
  R: 0.345,
  belt: 1.17,
  wr: 0.93,
  B: 0.36,
  C: -0.42,
  ws: [1.02, 1.86],
  rs: [-2.6, -2.55],
  face: 'modern',
  round: 0.08,
  max: 20,
  fast: 27,
  ey: 1.5,
  med: 1,
  wb: 1,
  lamp: [0.5, 2.5, 0.42],
  top: [[-2.62, 1.14], [-2.57, 1.17], [1.6, 1.21], [1.98, 1.185], [2.32, 1.03], [2.5, 0.78]],
  gh: [[-2.6, 1.17], [-2.57, 1.95], [-2.45, 2.06], [0.7, 2.08], [1.02, 2.0], [1.95, 1.18]],
};
// новая «Октавия» бати: 4,69 × 1,83, лифтбек с длинной покатой кормой
SPECS.octavia = {
  r: -2.34,
  f: 2.34,
  W: 0.914,
  wx: [-1.215, 1.47],
  R: 0.325,
  belt: 1.0,
  wr: 0.625,
  B: 0.02,
  C: -1.42,
  D: -0.98,
  ws: [0.5, 1.36],
  rs: [-2.06, -1.32],
  face: 'octavia',
  round: 0.07,
  max: 23,
  fast: 30,
  top: [[-2.34, 0.93], [-2.29, 1.045], [-2.05, 1.075], [1.2, 1.01], [1.75, 0.93], [2.15, 0.83], [2.29, 0.775], [
    2.34,
    0.73,
  ]],
  gh: [[-2.16, 1.06], [-1.62, 1.29], [-1.2, 1.4], [-0.75, 1.455], [-0.2, 1.47], [0.2, 1.46], [0.5, 1.415], [1.42, 1.0]],
};
Object.assign(SPECS, SPORTS);
Object.assign(SPECS, ARMY);
SPECS.taxi = { ...SPECS.sedan, grille: 'geely', taxi: 1 };
// Geely: паркетник с решёткой «водопадом»
SPECS.geely = {
  r: -2.16,
  f: 2.18,
  W: 0.9,
  wx: [-1.28, 1.3],
  R: 0.35,
  belt: 1.06,
  wr: 0.645,
  B: -0.1,
  C: -1.42,
  ws: [0.4, 1.14],
  rs: [-2.0, -1.52],
  face: 'modern',
  grille: 'geely',
  tail: 1,
  round: 0.1,
  max: 22,
  fast: 31,
  top: [[-2.16, 0.98], [-2.1, 1.08], [0.95, 1.07], [1.6, 1.03], [2.02, 0.95], [2.15, 0.875], [2.18, 0.82]],
  gh: [[-2.08, 1.08], [-1.66, 1.42], [-1.3, 1.53], [-0.5, 1.6], [0, 1.59], [0.4, 1.52], [1.22, 1.06]],
};
// пикап: кабина на четверых и открытый кузов
SPECS.pickup = {
  r: -2.6,
  f: 2.4,
  W: 0.93,
  wx: [-1.58, 1.5],
  R: 0.38,
  belt: 1.12,
  wr: 0.7,
  B: 0.12,
  C: -0.72,
  ws: [0.66, 1.3],
  rs: [-0.9, -0.76],
  face: 'modern',
  grille: 'tall',
  round: 0.07,
  up: 0.05,
  bed: [-2.5, -1.02],
  base: 3,
  max: 21,
  fast: 29,
  top: [[-2.6, 1.06], [-2.54, 1.13], [1.2, 1.13], [1.8, 1.1], [2.26, 1.02], [2.37, 0.955], [2.4, 0.9]],
  gh: [[-0.98, 1.12], [-0.8, 1.56], [-0.5, 1.67], [0.2, 1.7], [0.45, 1.68], [0.66, 1.61], [1.38, 1.12]],
};
// грузовой фургон: кузов как у скорой, без креста и полос
SPECS.cargo = { ...SPECS.med, wb: 0, lamp: null, cargo: 1 };
SPECS.buhg = { ...ARMY.buh, wb: 0, lamp: null, civ: 1 };
SPECS.uazik = { ...SPECS.uaz, wb: 0, lamp: null, civ: 1 };
SPECS.gelik = { ...ARMY.tigr, khaki: 0, civ: 1, R: 0.42, max: 24, fast: 35, acc: 1.25 };
SPECS.tractor = {
  r: -1.95,
  f: 2.12,
  W: 0.98,
  belt: 1.5,
  wr: 0.66,
  B: -0.62,
  C: -1.36,
  R: 0.78,
  max: 8,
  fast: 12,
  tractor: 1,
};
// высота кузова сверху в точке u: капот, крыша, багажник. По ней ходят ногами
for (const [k, q] of Object.entries(SPECS)) {
  if (!q.top || !q.gh || k === 'gelik' || !['modern', 'octavia', 'sport'].includes(q.face) || q.med) continue;
  curve(q.top);
  curve(q.gh);
}
export function deck(S, u) {
  if (S.tractor) return u > 0.1 ? 1.5 : 2.45;
  if (!S.top) return u > 0.75 ? 1.12 : 1.9;
  const y = interp(S.top, u);
  return S.gh && u > S.gh[0][0] && u < S.gh.at(-1)[0] ? Math.max(y, interp(S.gh, u)) : y;
}
export function interp(tab, x) {
  if (x <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) {
    if (x > tab[i][0]) continue;
    const [x0, y0] = tab[i - 1], [x1, y1] = tab[i], h = x1 - x0, t = (x - x0) / h, m = tab.m;
    if (!m) return lerp(y0, y1, t);
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m[i - 1] + (3 * t2 - 2 * t3) * y1 +
      (t3 - t2) * h * m[i];
  }
  return tab.at(-1)[1];
}
// Наклоны для плавной линии через те же точки: без перегибов и выбросов за них (монотонный кубический сплайн).
// Кузов перестаёт быть гранёным, а точки в таблицах остаются прежними.
function curve(tab) {
  const n = tab.length - 1, d = [];
  for (let i = 0; i < n; i++) d.push((tab[i + 1][1] - tab[i][1]) / (tab[i + 1][0] - tab[i][0]));
  tab.m = tab.map((_, i) => {
    if (!i) return d[0];
    if (i === n) return d[n - 1];
    const a = d[i - 1], b = d[i];
    if (a * b <= 0) return 0;
    const h0 = tab[i][0] - tab[i - 1][0], h1 = tab[i + 1][0] - tab[i][0], u = 2 * h1 + h0, v = h1 + 2 * h0;
    return (u + v) / (u / a + v / b);
  });
}
function grid(stations, section, move) {
  const P = [], I = [], S = stations.map(section), m = S[0].length;
  S.forEach((s, i) =>
    s.forEach((p, k) => {
      P.push(stations[i].x, p[0], p[1]);
      if (i && k) {
        const q = i * m + k;
        I.push(q - m - 1, q, q - m, q - m - 1, q - 1, q);
      }
    })
  );
  if (move) bendPoints(P, move);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  const N = g.attributes.normal.array;
  return (pred) => {
    const a = [], b = [];
    for (let i = 1; i < S.length; i++) {
      for (let k = 1; k < m; k++) {
        if (pred((stations[i].x + stations[i - 1].x) / 2, k)) {
          const q = i * m + k;
          for (const v of [q - m - 1, q, q - m, q - m - 1, q - 1, q]) {
            a.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
            b.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]);
          }
        }
      }
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    o.setAttribute('normal', new THREE.Float32BufferAttribute(b, 3));
    return paint(o, '#fff');
  };
}
// диски современных машин по характеру решётки
const CAST = {
  slim: { n: 7, w: 0.036 },
  wide: { n: 5, w: 0.026, dbl: 1 },
  tall: { n: 6, w: 0.058, dark: 1 },
  geely: { n: 10, w: 0.024 },
};
export function wheelGeo(R, style, rim = '#8d9093') {
  const cy = (r0, r1, w, z, c, n = 28) =>
      paint(new THREE.CylinderGeometry(r1, r0, w, n).rotateX(Math.PI / 2).translate(0, 0, z), c),
    L = [cy(R, R, 0.17, 0, '#0f0f10'), cy(R * 0.9, R * 0.97, 0.03, 0.09, '#141415')];
  if (style === 'modern' || (style === 'sport' && rim.n)) { // литьё: тёмный колодец, диск тормоза, сужающиеся лучи. n лучей, dbl: двойные
    const { n, w, dbl, dark, c = '#a3a7aa', c0 = '#8a8e91', cal = '#2a2c2e' } = rim.n ? rim : { n: 5, w: 0.05 },
      c1 = c,
      c2 = '#5d6164',
      r0 = 0.045,
      r1 = R * 0.7;
    // шина кольцом, а не блином: за лучами видно глубину
    const ring = (L2, c, seg = 30) =>
      paint(
        new THREE.LatheGeometry(L2.map(([r, z]) => new THREE.Vector2(r * R, z)), seg).rotateX(Math.PI / 2),
        c,
      );
    L.length = 0;
    L.push(
      ring([[0.8, -0.1], [0.96, -0.09], [1, -0.06], [1, 0.055], [0.985, 0.075], [0.93, 0.095], [0.84, 0.101], [
        0.75,
        0.094,
      ]], '#121213'),
      ring([[0.75, 0.096], [0.715, 0.1], [0.69, 0.092], [0.66, 0.0]], dark ? '#2b2d2f' : '#54575a'),
      cy(R * 0.67, R * 0.67, 0.02, -0.012, '#08080a', 24),
      cy(R * 0.5, R * 0.5, 0.014, 0.012, '#4c5053', 24),
      cy(R * 0.24, R * 0.24, 0.05, 0.02, '#26282a', 16),
      box(R * 0.2, R * 0.42, 0.05, R * 0.45, 0, 0.022, cal),
    );
    const spoke = (a, w0, w1, sh, z, c) => { // трапеция от ступицы к ободу, к середине утоплена
      const g = box(1, 1, 0.022, 0, 0, 0, c), P = g.attributes.position.array;
      for (let i = 0; i < P.length; i += 3) {
        const t = P[i + 1] + 0.5;
        P[i] = P[i] * lerp(w0, w1, t) + sh * t;
        P[i + 1] = lerp(r0, r1, t);
        P[i + 2] += z + 0.03 * t * t;
      }
      g.rotateZ(a);
      return g;
    };
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.2832;
      if (dbl) { for (const s of [1, -1]) L.push(spoke(a + s * 0.1, w, w * 0.8, s * 0.022, 0.062, dark ? c2 : c1)); }
      else {L.push(
          spoke(a, w * 1.25, w * 0.85, 0, 0.062, dark ? c2 : c1),
          spoke(a, w * 0.5, w * 0.36, 0, 0.0655, dark ? '#44474a' : c0),
        );}
    }
    L.push(
      cy(0.052, 0.046, 0.03, 0.07, dark ? c2 : c1, 20),
      cy(0.026, 0.024, 0.008, 0.088, '#1b1c1e', 14),
    );
  } else if (style === 'sport') { // десять тонких лучей, за ними тормозной диск
    L.push(
      cy(R * 0.8, R * 0.8, 0.02, 0.07, '#0c0c0d'),
      cy(R * 0.6, R * 0.6, 0.02, 0.076, '#6f7376'),
      cy(R * 0.3, R * 0.3, 0.02, 0.082, '#1d1f21'),
    );
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * 6.2832;
      L.push(box(0.024, R * 0.66, 0.026, 0, R * 0.44, 0.1, rim, 0, 0, k % 2 ? 0.1 : -0.1).rotateZ(a));
    }
    L.push(
      paint(new THREE.TorusGeometry(R * 0.785, 0.013, 7, 38).translate(0, 0, 0.098), rim),
      cy(0.05, 0.042, 0.04, 0.115, rim),
      cy(0.026, 0.026, 0.02, 0.135, '#1b1c1e'),
    );
  } else if (style === 'octavia') { // двухцветное литьё: пять двойных лучей
    L.push(cy(R * 0.75, R * 0.75, 0.02, 0.082, '#0b0b0c'), cy(R * 0.42, R * 0.42, 0.012, 0.088, '#3a3c3e'));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * 6.2832;
      for (const s of [1, -1]) {
        L.push(
          box(0.026, R * 0.64, 0.024, s * 0.038, R * 0.4, 0.101, '#b9bcbe', 0, 0, s * -0.13).rotateZ(a),
          box(0.014, R * 0.6, 0.03, s * 0.055, R * 0.4, 0.093, '#1b1c1e', 0, 0, s * -0.13).rotateZ(a),
        );
      }
    }
    L.push(
      paint(new THREE.TorusGeometry(R * 0.745, 0.011, 6, 36).translate(0, 0, 0.097), '#b9bcbe'),
      cy(0.058, 0.05, 0.03, 0.106, '#a9acae'),
      cy(0.028, 0.028, 0.008, 0.124, '#1b1c1e'),
    );
  } else {
    L.push(
      cy(R * 0.62, R * 0.62, 0.02, 0.1, style === 'audi' ? '#7d8083' : '#54565a'),
      cy(0.09, 0.075, 0.03, 0.102, '#8b8e90'),
    );
    for (let k = 0; k < 8; k++) {
      L.push(
        cy(style === 'audi' ? 0.027 : 0.02, 0.02, 0.012, 0.106, '#0a0a0a', 8).translate(
          Math.cos(k * 0.785) * R * 0.43,
          Math.sin(k * 0.785) * R * 0.43,
          0,
        ),
      );
    }
    if (style === 'audi') {
      L.push(paint(new THREE.TorusGeometry(R * 0.62, 0.012, 6, 30).translate(0, 0, 0.095), '#94979a'));
    }
  }
  return merge(L);
}

// «Беларус» 82-й: красный капот, большие колёса сзади, кабина
function tractor(o) {
  const red = '#ffffff', P = [], D = [], I = [], k = '#141516', fr = '#1d1e20';
  P.push(
    box(1.7, 0.56, 0.62, 1.05, 1.28, 0, red),
    box(1.6, 0.06, 0.5, 1.02, 1.58, 0, red),
    box(1.62, 0.1, 1.5, -0.72, 2.66, 0, red),
    box(1.45, 0.05, 1.32, -0.72, 2.73, 0, red),
  );
  for (const z of [1, -1]) {
    for (let i = 0; i < 7; i++) {
      const a = 0.35 + (i / 6) * 2.1;
      P.push(
        box(
          0.36,
          0.03,
          0.44,
          -1.12 + Math.cos(a) * 0.9,
          0.78 + Math.sin(a) * 0.9,
          z * 0.78,
          red,
          0,
          0,
          a + Math.PI / 2,
        ),
      );
    }
    P.push(box(0.62, 0.5, 0.05, -0.32, 1.22, z * 0.6, red));
  }
  D.push(
    box(1.9, 0.34, 0.44, 0.75, 0.86, 0, k),
    box(1.3, 0.5, 0.5, -0.9, 0.85, 0, k),
    box(0.03, 0.46, 0.5, 1.915, 1.24, 0, '#101112'),
    box(0.16, 0.12, 1.3, 1.3, 0.5, 0, k),
    box(0.34, 0.3, 0.42, 2.0, 0.78, 0, fr),
  );
  for (let i = 0; i < 7; i++) D.push(box(0.035, 0.014, 0.5, 1.92, 1.06 + i * 0.06, 0, '#6d7072'));
  for (const z of [1, -1]) {
    D.push(
      box(0.05, 0.15, 0.17, 1.92, 1.47, z * 0.16, '#cfd5d7'),
      box(0.02, 0.3, 0.02, 0.35 + 0.5, 1.25, z * 0.315, k),
      box(0.7, 0.28, 0.014, 1.0, 1.2, z * 0.314, '#0d0e0f'),
      box(0.4, 0.04, 0.3, -0.1, 0.62, z * 0.62, k),
      box(0.4, 0.04, 0.3, -0.05, 0.92, z * 0.66, k),
    );
  }
  D.push(
    rod([0.95, 1.5, 0.2], [0.95, 2.35, 0.2], 0.045, '#4a2c22'),
    rod([0.95, 2.33, 0.2], [0.86, 2.62, 0.2], 0.03, '#241c1a'),
    rod([1.35, 1.55, -0.18], [1.35, 1.95, -0.18], 0.05, k),
    paint(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 14).translate(1.35, 2.0, -0.18), k),
    box(0.6, 0.12, 0.1, -1.95, 0.6, 0, k),
    rod([-1.5, 0.55, 0.32], [-2.05, 0.45, 0.32], 0.03, k),
    rod([-1.5, 0.55, -0.32], [-2.05, 0.45, -0.32], 0.03, k),
    box(0.02, 0.12, 0.5, -1.5, 1.3, 0.5, '#8f8f8a'),
  );
  const X0 = -1.38, X1 = 0.0, y0 = 1.1, y1 = 2.62, zz = 0.66;
  for (const x of [X0, X1, -0.62]) for (const z of [zz, -zz]) D.push(box(0.06, y1 - y0, 0.06, x, (y0 + y1) / 2, z, fr));
  D.push(box(0.05, 0.42, 1.3, X0, 1.3, 0, fr), box(0.05, 0.4, 1.3, X1, 1.3, 0, fr));
  for (const z of [1, -1]) {
    D.push(
      box(0.74, 0.42, 0.05, -1.0, 1.3, z * zz, fr),
      box(0.1, 0.2, 0.14, 0.12, 2.15, z * 0.85, k),
      rod([0, 2.3, z * zz], [0.12, 2.2, z * 0.84], 0.01, k),
    );
  }
  I.push(
    box(1.36, 0.04, 1.28, -0.69, 1.08, 0, '#1a1a1a'),
    box(0.44, 0.12, 0.46, -0.86, 1.3, 0, '#26221e'),
    box(0.1, 0.46, 0.44, -1.1, 1.55, 0, '#26221e', 0, 0, 0.12),
    box(0.2, 0.5, 0.7, -0.12, 1.38, 0, '#1c1d1f', 0, 0, 0.2),
    box(1.3, 0.03, 1.24, -0.69, 2.58, 0, '#2a2825'),
    rod([-0.45, 1.1, 0.3], [-0.5, 1.6, 0.34], 0.01, '#8d9092'),
    paint(new THREE.SphereGeometry(0.03, 10, 8).translate(-0.5, 1.61, 0.34), '#111'),
  );
  for (const z of [-0.14, 0.02, 0.18]) {
    I.push(
      paint(
        new THREE.CylinderGeometry(0.045, 0.045, 0.01, 18).rotateZ(Math.PI / 2).translate(-0.2, 1.58, z),
        '#b9b49f',
      ),
    );
  }
  const pane = (id, w, h, d, x, y, z) => {
    const geo = box(w, h, d, x, y, z, '#fff');
    geo.computeBoundingBox();
    return {
      id,
      geo,
      c: geo.boundingBox.getCenter(new THREE.Vector3()),
      s: geo.boundingBox.getSize(new THREE.Vector3()),
    };
  };
  const panes = [
    pane('ws', 0.012, 1.08, 1.26, X1, 2.05, 0),
    pane('rs', 0.012, 1.08, 1.26, X0, 2.05, 0),
    pane('fl', 0.56, 1.1, 0.012, -0.31, 2.03, -zz),
    pane('fr', 0.56, 1.1, 0.012, -0.31, 2.03, zz),
    pane('bl', 0.7, 1.08, 0.012, -1.0, 2.05, -zz),
    pane('br', 0.7, 1.08, 0.012, -1.0, 2.05, zz),
  ];
  const tyre = (() => {
    const L = [
      paint(new THREE.TorusGeometry(0.6, 0.19, 10, 32).scale(1, 1, 1.15), '#131313'),
      paint(new THREE.CylinderGeometry(0.46, 0.46, 0.1, 26).rotateX(Math.PI / 2).translate(0, 0, 0.02), '#a3271f'),
      paint(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 14).rotateX(Math.PI / 2).translate(0, 0, 0.07), '#b7b2a4'),
    ];
    for (let i = 0; i < 22; i++) {
      for (const s of [1, -1]) {
        L.push(
          box(0.05, 0.1, 0.24, 0, 0.77, s * 0.1, '#0f0f0f', 0, s * 0.7, 0).rotateZ(
            ((i + (s > 0 ? 0 : 0.5)) / 22) * 6.2832,
          ),
        );
      }
    }
    return merge(L);
  })();
  const at = [];
  for (const z of [1, -1]) at.push([-1.12, 0.8, z * 0.78, z, 1], [1.3, 0.5, z * 0.74, z, 0.62]);
  const steer = merge([
    paint(new THREE.TorusGeometry(0.2, 0.014, 8, 30), '#101010'),
    paint(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 14).rotateX(Math.PI / 2), '#101010'),
    box(0.38, 0.02, 0.012, 0, 0, 0, '#101010'),
    box(0.02, 0.2, 0.012, 0, -0.1, 0, '#101010'),
  ]).rotateY(-Math.PI / 2);
  const detail = merge(D), lights = merge([1, -1].map((z) => box(0.04, 0.1, 0.16, -1.6, 1.62, z * 0.8, '#ffffff')));
  return {
    spec: o,
    paint: merge(P),
    panes,
    glass: merge(panes.map((q) => q.geo)),
    detail,
    lights,
    inside: merge(I),
    steer,
    steerAt: [-0.32, 1.72, 0],
    wheel: tyre,
    wheelsAt: at,
    eye: [-0.78, 2.1, 0],
    roof: 2.74,
    whole: merge([
      detail,
      ...at.map(([x, y, z, s, k]) => {
        const g = tyre.clone();
        if (s < 0) g.rotateY(Math.PI);
        return g.scale(k, k, k).translate(x, y, z);
      }),
    ]),
  };
}
export function carGeometry(o) {
  if (o.tractor) return tractor(o);
  if (o.face === 'uaz') return uazGeometry(o);
  if (o.face === 'buh' || o.face === 'tigr') return armyGeometry(o);
  const { r, f, W, wx, R, belt, wr, B, C, D: DD, ws, rs, top, gh, face } = o,
    okt = face === 'octavia',
    race = face === 'sport',
    mod = face === 'modern' || okt || race,
    old = face === 'lada',
    st = [],
    rd = o.round || 0.045,
    Ra = R + (race ? 0.05 : 0.07), // у гоночных колесо сидит в арке плотнее
    up0 = o.up || 0;
  const y0 = 0.36 + up0, T0 = interp(top, r), T1 = interp(top, f), N = Math.round((f - r) / 0.04);
  for (const y of [y0, 0.5, 0.64, T0 - 0.04]) st.push({ x: r - (y > y0 && y < T0 - 0.05 ? 0.014 : 0), top: y, e: 1 });
  for (let i = 0; i <= N; i++) {
    const x = r + ((f - r) * i) / N;
    st.push({ x, top: interp(top, x), e: 0 });
  }
  for (const y of [T1 - 0.04, 0.55, 0.45, y0]) st.push({ x: f + 0.01, top: Math.max(y, y0), e: 1 });
  const tp = o.med ? 0.07 : o.tp ? o.tp : mod ? (race ? 0.17 : 0.09) : old ? 0.045 : 0.09,
    // борт идёт ровно почти до бампера и закругляется уже за колесом, иначе колёса торчат из крыльев
    // rc: скруглённый угол бампера на последних 26 сантиметрах
    rc = o.rc ?? (mod && !race && !o.med ? 0.1 : 0),
    hw = (x) => {
      const e = x < 0 ? -r : f, u = clamp((Math.abs(x) - e + 0.26) / 0.26, 0, 1);
      return W - (x < 0 && o.tr ? o.tr : tp) *
          Math.pow(smooth(mod ? 1.3 : 1.5, Math.max(f, -r), Math.abs(x)), race ? 2.2 : mod ? 1.9 : 1) -
        rc * (1 - Math.sqrt(1 - u * u * 0.98));
    };
  // полоса по борту между xa и xb: короткими кусками огибает угол
  const strip = (xa, xb, z, y, h, w, c, n = 9) =>
    [...Array(n).keys()].map((i) => {
      const a = lerp(xa, xb, i / n), b = lerp(xa, xb, (i + 1) / n), k = Math.sign(a - b), dz = hw(b) - hw(a);
      return box(
        Math.hypot(a - b, dz) + 0.006,
        h,
        w,
        (a + b) / 2,
        y,
        z * (hw(a) + hw(b)) / 2,
        c,
        0,
        z * Math.atan2(dz * k, Math.abs(a - b)),
      );
    });
  const bot = (x) => {
    let b = 0.25 + up0 + 0.06 * smooth(1.6, 2, Math.abs(x));
    for (const c of wx) {
      const d = Math.abs(x - c);
      if (d < Ra) b = Math.max(b, R + Math.sqrt(Ra * Ra - d * d));
    }
    return b;
  };
  // раздутые крылья над колёсами у гоночных
  const flare = (x) =>
    !o.hip ? 0 : o.hip * Math.exp(-(((x - wx[0]) / 0.42) ** 2)) + o.hip * 0.6 * Math.exp(-(((x - wx[1]) / 0.38) ** 2));
  // во сколько раз борт уже на высоте y: внизу подобран, сверху завален внутрь, под окнами плечо
  const move = bender(o),
    sf = (y) =>
      1 - 0.035 * Math.pow(clamp((0.62 - y) / 0.37, 0, 1), 2) - (mod ? 0.05 : 0.02) * smooth(0.72, belt + 0.03, y) +
      (move && !race
        ? 0.014 * Math.exp(-(((y - belt + 0.13) / 0.055) ** 2)) - 0.008 * Math.exp(-(((y - 0.55) / 0.09) ** 2))
        : 0),
    side = (x, y) => hw(x) * sf(y);
  const xi0 = gh[0][0] + 0.12, xi1 = gh.at(-1)[0] - 0.05;
  const body = grid(st, (s) => {
    const w = hw(s.x), b = s.e ? 0.34 + up0 : bot(s.x), t = Math.max(s.top, b + 0.01), c = Math.min(rd, (t - b) / 2);
    const rib = (move ? [0, 0.25, 0.5, 0.74, 0.88, 1] : [0, 0.25, 0.5, 0.72, 0.9, 1]).map((q) => {
      const y = lerp(b, t - c, q);
      return [
        y,
        w * sf(y) +
        flare(s.x) * (1 - smooth(0.62, belt - 0.02, y)),
      ];
    });
    const e = rib[5][1],
      half = [
        ...rib,
        ...[0.35, 0.7, 1].map((
          q,
        ) => [t - c + c * Math.sin((q * Math.PI) / 2), e - c + c * Math.cos((q * Math.PI) / 2)]),
      ];
    half.push(
      ...[0.66, 0.33, 0].map((q) => [
        t +
        (o.kind === 'p911' && s.x > 1.1
          ? lerp(0.012, -0.085, smooth(1.0, 1.6, s.x) * (1 - 0.6 * smooth(1.95, 2.2, s.x))) * (1 - q * q * q)
          : 0.012 * (1 - q * q)),
        (e - c) * q,
      ]),
    );
    return [...half, ...half.slice(0, -1).reverse().map(([y, z]) => [y, -z])];
  }, move);
  const wb = belt + 0.045,
    wBelt = hw(0) * 0.965,
    roof = Math.max(...gh.map((q) => q[1])),
    wY = (y) => lerp(wBelt, wr, clamp((y - belt) / (roof - belt), 0, 1)),
    gs = [];
  for (let i = 0, n = Math.round((gh.at(-1)[0] - gh[0][0]) / 0.03); i <= n; i++) {
    const x = lerp(gh[0][0], gh.at(-1)[0], i / n);
    gs.push({ x, T: Math.max(interp(gh, x), belt - 0.01) });
  }
  // у самого носа и кормы кабина сужается вместе с кузовом, иначе угол заднего стекла торчит козырьком
  const nip = (x) => (move ? Math.min(1, (hw(x) * 0.952) / wBelt) : 1);
  const cabin = grid(gs, ({ x, T }) => {
    const c = Math.min(0.055, Math.max(0.002, (T - belt) / 2)),
      lo = Math.min(wb, T - 0.004),
      hi = Math.max(lo, Math.min(T - 0.075, roof - 0.085)),
      w = wY(Math.max(T - c, hi)),
      half = [[belt - 0.04, wY(belt)], [lo, wY(lo)], [hi, wY(hi)]];
    for (const q of [0.4, 0.75, 1]) {
      half.push([Math.max(hi, T - c + c * Math.sin((q * Math.PI) / 2)), w - c + c * Math.cos((q * Math.PI) / 2)]);
    }
    half.push([T, (w - c) * 0.93], [T + 0.004, (w - c) * 0.5], [T + 0.006, 0]);
    const q = nip(x);
    for (const v of half) v[1] *= q;
    return [...half, ...half.slice(0, -1).reverse().map(([y, z]) => [y, -z])];
  }, move);
  // задняя дверь кончается у колёсной арки, стекло за ней отдельная форточка
  const door = move && !o.bed ? Math.max(C - 0.05, wx[0] + Ra * 0.5) : C - 0.05,
    vent = !!move && !DD && !o.coupe && !race && door > C + 0.16;
  // стойки между боковыми стёклами чёрные, окна читаются одной лентой
  const post = (x, k) =>
    !!move && (k === 2 || k === 15) && x > C && x < ws[1] - 0.3 &&
    Math.min(interp(gh, x) - 0.075, roof - 0.085) >= wb + 0.03 &&
    (Math.abs(x - B) < 0.045 || (!!DD && Math.abs(x - DD) < 0.045) || (vent && Math.abs(x - door) < 0.03));
  const pane = (x, k) => {
    const c = k <= 8 ? k : 17 - k, s = k <= 8 ? 'r' : 'l';
    if (c === 2) {
      const T = interp(gh, x);
      if (
        Math.min(T - 0.075, roof - 0.085) < wb + 0.03 || x < C || Math.abs(x - B) < 0.045 ||
        (DD && Math.abs(x - DD) < 0.045) || (vent && Math.abs(x - door) < 0.03)
      ) return '';
      return (x > B ? 'f' : DD && x < DD ? 'q' : 'b') + s;
    }
    if (c >= 7) {
      if (x > ws[0] && x < ws[1]) return 'ws';
      if (x > rs[0] && x < rs[1]) return 'rs';
    }
    return '';
  };
  const panes = ['ws', 'rs', 'fl', 'fr', 'bl', 'br', ...(DD ? ['ql', 'qr'] : [])].map((id) => {
    const geo = cabin((x, k) => pane(x, k) === id);
    geo.computeBoundingBox();
    return {
      id,
      geo,
      c: geo.boundingBox.getCenter(new THREE.Vector3()),
      s: geo.boundingBox.getSize(new THREE.Vector3()),
    };
  });
  const hat = [];
  if (o.med) {
    const s = new THREE.Shape();
    s.moveTo(-2.5, 1.98);
    s.lineTo(-2.5, 2.36);
    s.quadraticCurveTo(-2.48, 2.48, -2.34, 2.48);
    s.lineTo(0.1, 2.48);
    s.quadraticCurveTo(0.62, 2.46, 0.98, 2.0);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 1.6,
      bevelThickness: 0.07,
      bevelSize: 0.05,
      bevelSegments: 3,
      curveSegments: 8,
    }).translate(0, 0, -0.8);
    hat.push(paint(g, '#ffffff'));
  }
  const TW = mod && !o.med, capX = ws[1] - 0.2;
  if (TW) { // корпуса зеркал в цвет кузова: обтекаемые спереди, срезаны сзади
    for (const z of [1, -1]) {
      const g = new THREE.SphereGeometry(1, 16, 12), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const X = P.getX(i), Y = P.getY(i), Z = P.getZ(i), q = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.6);
        P.setXYZ(i, X < 0 ? X * 0.022 : X * 0.085, q(Y) * 0.068 + 0.012 * Z * z, q(Z) * 0.108);
      }
      g.computeVertexNormals();
      hat.push(paint(g.translate(capX, belt + 0.115, z * (wBelt + 0.135)), '#ffffff'));
    }
  }

  const D = [], D0 = DD ?? C, cr = o.chrome ? '#74787b' : '#2a2b2c', blk = '#121314', low = [];
  const X = f, low911 = o.kind === 'p911' || o.kind === 'lambo'; // нос. У этих двоих он низкий, мотор сзади
  let tail = null, // где задние огни у гоночных
    glow = null; // стоп-сигналы по форме фонаря
  D.push(
    box(wx[1] - wx[0] - 2 * R - 0.1, 0.14, W * 1.7, (wx[0] + wx[1]) / 2, 0.29, 0, '#060606'),
    box(
      X - 0.78 - 0.1,
      low911 ? 0.1 : race ? 0.18 : 0.36,
      W * 1.2,
      (X + 0.9) / 2 - 0.06,
      low911 ? 0.35 : race ? 0.4 : 0.5,
      0,
      '#050505',
    ),
    box(0.75, race ? 0.24 : 0.36, W * 1.2, r + 0.5, 0.52, 0, '#050505'),
  );
  if (old) {
    D.push(
      box(0.1, 0.085, 1.62, X + 0.08, 0.455, 0, cr),
      box(0.1, 0.085, 1.62, r - 0.08, 0.475, 0, cr),
      box(0.06, 0.05, 1.5, X + 0.15, 0.45, 0, blk),
      box(0.06, 0.05, 1.5, r - 0.15, 0.47, 0, blk),
      box(0.05, 0.2, 0.66, X + 0.01, 0.69, 0, '#141516'),
      box(0.07, 0.25, 0.08, X + 0.02, 0.7, 0.33, cr),
      box(0.07, 0.25, 0.08, X + 0.02, 0.7, -0.33, cr),
      box(0.07, 0.03, 0.74, X + 0.02, 0.82, 0, cr),
    );
    for (let i = 0; i < 9; i++) D.push(box(0.06, 0.012, 0.64, X + 0.015, 0.61 + i * 0.02, 0, cr));
    for (const z of [1, -1]) {
      D.push(
        box(0.42, 0.085, 0.05, X - 0.1, 0.455, z * 0.8, cr),
        box(0.42, 0.085, 0.05, r + 0.1, 0.475, z * 0.8, cr),
        box(0.05, 0.2, 0.42, X + 0.01, 0.69, z * 0.54, '#6f7678'),
        box(0.06, 0.17, 0.17, X + 0.025, 0.69, z * 0.64, '#98a2a7'),
        box(0.06, 0.17, 0.17, X + 0.025, 0.69, z * 0.44, '#8b959a'),
        ...[0.38, 0.41, 0.44, 0.47, 0.5, 0.58, 0.61, 0.64, 0.67, 0.7].map((q) =>
          box(0.004, 0.16, 0.004, X + 0.056, 0.69, z * q, '#c5cdd1')
        ),
        box(0.05, 0.2, 0.1, X, 0.69, z * 0.76, '#8f5a24'),
        box(1.72, 0.03, 0.016, -0.02, 0.6, z * 0.8, cr),
      );
    }
  } else if (face === 'audi') {
    for (const [x, s] of [[X, 1], [r, -1]]) {
      D.push(
        box(0.14, 0.19, W * 1.86, x + s * 0.035, 0.47, 0, '#33363a'),
        box(0.05, 0.05, W * 1.88, x + s * 0.105, 0.5, 0, '#101113'),
        box(0.02, 0.012, W * 1.8, x + s * 0.125, 0.53, 0, '#8d9092'),
        box(0.1, 0.07, W * 1.78, x + s * 0.02, 0.35, 0, '#141516'),
      );
    }
    D.push(
      box(0.05, 0.115, 0.62, X + 0.015, 0.638, 0, '#0c0d0e'),
      box(0.055, 0.012, 0.64, X + 0.018, 0.7, 0, '#8d9092'),
    );
    for (let i = 0; i < 5; i++) D.push(box(0.055, 0.008, 0.6, X + 0.018, 0.595 + i * 0.02, 0, '#3b3d3f'));
    for (let i = 0; i < 4; i++) {
      for (const [x, s] of [[X + 0.05, 1], [r - 0.03, 0.9]]) {
        D.push(
          paint(
            new THREE.TorusGeometry(0.03 * s, 0.0045, 6, 20).rotateY(Math.PI / 2).translate(
              x,
              x > 0 ? 0.645 : 0.83,
              (i - 1.5) * 0.045 * s,
            ),
            '#c3c6c8',
          ),
        );
      }
    }
    for (const z of [1, -1]) {
      D.push(
        box(0.06, 0.125, 0.33, X + 0.002, 0.638, z * 0.49, '#b8bfc2'),
        box(0.065, 0.1, 0.13, X + 0.008, 0.638, z * 0.42, '#dfe4e6'),
        box(0.065, 0.1, 0.13, X + 0.008, 0.638, z * 0.56, '#ccd2d4'),
        box(0.12, 0.12, 0.1, X - 0.05, 0.638, z * 0.7, '#a8622a'),
        box(2.9, 0.06, 0.02, 0.02, 0.56, z * (W + 0.002), '#1a1b1c'),
      );
      for (const x of [B + 0.22, B - 0.72]) D.push(box(0.17, 0.045, 0.02, x, 0.82, z * (W * 0.985), '#17181a'));
      // стойка у задней форточки, водосток над дверями, бамперы заходят на крылья
      D.push(
        rod([-0.86, belt + 0.01, z * wY(belt)], [-0.86, roof - 0.1, z * wY(roof - 0.1)], 0.012, '#121314'),
        rod(
          [ws[1] - 0.16, belt + 0.03, z * (wY(belt) + 0.004)],
          [0.1, roof - 0.07, z * (wY(roof - 0.07) + 0.012)],
          0.009,
          '#16181a',
        ),
        rod(
          [0.1, roof - 0.07, z * (wY(roof - 0.07) + 0.012)],
          [-0.78, roof - 0.085, z * (wY(roof - 0.08) + 0.012)],
          0.009,
          '#16181a',
        ),
        rod(
          [-0.78, roof - 0.085, z * (wY(roof - 0.08) + 0.012)],
          [-1.36, belt + 0.12, z * (wY(belt + 0.12) + 0.006)],
          0.009,
          '#16181a',
        ),
        box(0.34, 0.17, 0.05, X - 0.14, 0.47, z * (W * 0.955), '#33363a', 0, z * -0.06),
        box(0.34, 0.17, 0.05, r + 0.14, 0.47, z * (W * 0.955), '#33363a', 0, z * 0.06),
        box(0.22, 0.08, 0.02, X - 0.42, 0.62, z * (hw(X - 0.42) + 0.001), '#a8622a'),
      );
    }
    D.push(
      box(0.04, 0.17, W * 1.74, r - 0.005, 0.71, 0, '#3a0c0b'),
      box(0.045, 0.1, 0.5, r - 0.012, 0.7, 0, '#1b1c1d'),
    );
  } else if (okt) {
    const cm = '#c4c7c9',
      gl = '#0b0c0e',
      H = hw(X),
      fz = (x, y, z) => z * (hw(x) * (1 - 0.05 * smooth(0.72, belt + 0.03, y)) + 0.001);
    // решётка: хромированная рамка, чёрные вертикальные рёбра, выступ капота с кружком посередине
    D.push(
      box(0.03, 0.17, 1.02, X + 0.005, 0.635, 0, gl),
      box(0.045, 0.014, 1.08, X + 0.012, 0.726, 0, cm),
      box(0.045, 0.012, 0.9, X + 0.012, 0.545, 0, cm),
      box(0.05, 0.03, 0.12, X + 0.014, 0.722, 0, cm),
      paint(
        new THREE.CylinderGeometry(0.036, 0.036, 0.012, 20).rotateZ(Math.PI / 2).translate(X + 0.02, 0.765, 0),
        '#a8abad',
      ),
      box(0.03, 0.13, 1.16, X + 0.004, 0.42, 0, gl),
      box(0.04, 0.012, 1.3, X + 0.012, 0.35, 0, cm),
      box(0.14, 0.05, W * 1.7, X - 0.05, 0.315, 0, '#17181a'),
    );
    for (let i = -11; i <= 11; i++) {
      if (i) D.push(box(0.035, 0.155, 0.011, X + 0.016, 0.635, i * 0.043, '#33363a'));
    }
    for (let i = 0; i < 4; i++) D.push(box(0.032, 0.008, 1.12, X + 0.012, 0.38 + i * 0.028, 0, '#26282b'));
    // узкая фара от решётки на крыло: тёмный корпус, линзы, белая полоска ходовых огней снизу
    const oy = (x) => 0.55 * (interp(top, Math.min(x, X)) - T1),
      lamp = (e, c, a, b, p = 0, q = 1) =>
        D.push(
          corner(
            o,
            side,
            1,
            0.53,
            0.44,
            (s, x) => a + oy(x) + 0.03 * s * s,
            (s, x) => b + oy(x) - 0.02 * s * s,
            e,
            c,
            p,
            q,
          ),
        );
    lamp(0.014, gl, 0.624, 0.732);
    lamp(0.02, '#3d474e', 0.65, 0.716, 0.03, 0.8);
    lamp(0.024, '#f3f7fa', 0.63, 0.644, 0.02, 0.92);
    lamp(0.022, '#8d9498', 0.722, 0.731, 0.02, 0.9);
    for (const z of [1, -1]) {
      D.push(
        box(0.02, 0.046, 0.075, X + 0.026, 0.69, z * 0.6, '#cfd9df'),
        box(0.02, 0.046, 0.075, X + 0.026, 0.69, z * 0.695, '#cfd9df'),
        box(0.02, 0.1, 0.16, X + 0.004, 0.43, z * 0.72, '#1b1c1e'),
        box(0.018, 0.016, 0.13, X + 0.016, 0.45, z * 0.72, cm),
      );
      // молдинг вокруг боковых стёкол
      const T = roof - 0.082;
      D.push(
        rod(
          [-1.46, belt + 0.05, z * (wY(belt + 0.05) + 0.006)],
          [1.2, belt + 0.05, z * (wY(belt + 0.05) + 0.006)],
          0.008,
          cm,
        ),
        rod([0.5, T - 0.03, z * (wY(T - 0.03) + 0.008)], [-0.5, T + 0.004, z * (wY(T) + 0.008)], 0.007, cm),
        rod([-0.5, T + 0.004, z * (wY(T) + 0.008)], [-1.1, T - 0.05, z * (wY(T - 0.05) + 0.008)], 0.007, cm),
        rod(
          [-1.1, T - 0.05, z * (wY(T - 0.05) + 0.008)],
          [-1.46, belt + 0.05, z * (wY(belt + 0.05) + 0.006)],
          0.007,
          cm,
        ),
        // острая грань по борту: свет сверху, тень под ней
        rod([1.05, 0.845, fz(1.05, 0.845, z)], [-1.2, 0.865, fz(-1.2, 0.865, z)], 0.0045, '#3f3a31'),
        rod([1.0, 0.33, z * (W - 0.03)], [-0.8, 0.33, z * (W - 0.03)], 0.02, '#17181a'),
      );
      // задний фонарь буквой С: красный, внутри светлая грань
      const rz = hw(r);
      D.push(
        box(0.03, 0.15, 0.3, r - 0.018, 0.885, z * (rz - 0.15), '#3b0808'),
        box(0.036, 0.022, 0.29, r - 0.022, 0.945, z * (rz - 0.15), '#a3161a'),
        box(0.036, 0.022, 0.2, r - 0.022, 0.83, z * (rz - 0.1), '#a3161a'),
        box(0.036, 0.13, 0.022, r - 0.022, 0.885, z * (rz - 0.02), '#a3161a'),
        box(0.02, 0.05, 0.22, r - 0.03, 0.42, z * 0.66, '#4a0a0a'),
      );
    }
    D.push(
      corner(o, side, -1, hw(r) - 0.3, 0.36, (s) => 0.812 + 0.05 * s, (s) => 0.962 - 0.012 * s, 0.006, '#3b0808'),
      corner(
        o,
        side,
        -1,
        hw(r) - 0.3,
        0.36,
        (s) => 0.93 - 0.004 * s,
        (s) => 0.95 - 0.008 * s,
        0.012,
        '#a3161a',
        0.02,
        0.93,
      ),
    );
    // корма: буквы по крышке, чёрный низ бампера, хром под ним, плавник на крыше
    D.push(
      box(0.05, 0.17, W * 1.5, r - 0.005, 0.38, 0, '#17181a'),
      box(0.055, 0.014, W * 1.2, r - 0.012, 0.42, 0, cm),
      box(0.02, 0.02, 0.5, r - 0.02, 0.78, 0, '#1b1c1e'),
      box(0.15, 0.05, 0.03, -1.05, interp(gh, -1.05) + 0.018, 0, '#17181a', 0, 0, -0.3),
    );
    const G5 = [
      [[1, 2, 0, 2], [0, 2, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]],
      [[0, 0, 0, 2], [0, 1, 1, 2], [0, 1, 1, 0]],
      [[0, 0, 0, 2], [0, 2, 1, 2], [1, 2, 1, 0], [1, 0, 0, 0]],
      [[0, 0, 0, 2], [0, 2, 0.6, 2], [0.6, 2, 1, 1], [1, 1, 0.6, 0], [0.6, 0, 0, 0]],
      [[0, 0, 0.5, 2], [0.5, 2, 1, 0], [0.25, 1, 0.75, 1]],
    ];
    G5.forEach((l, i) => {
      for (const [a, b, c, d] of l) {
        const q = (u, v) => [r - 0.022, 0.885 + v * 0.022, -0.21 + i * 0.09 + u * 0.05];
        D.push(rod(q(a, b), q(c, d), 0.0055, cm));
      }
    });
  } else if (race) {
    tail = sportParts(o, { D, hat, hw, strip, top: (x) => interp(top, x), gh: (x) => interp(gh, x) });
  } else if (o.med) {
    D.push(
      box(0.14, 0.2, W * 1.84, X, 0.42, 0, '#26282b'),
      box(0.05, 0.17, 0.86, X + 0.012, 0.64, 0, '#111214'),
      box(0.14, 0.2, W * 1.9, r, 0.42, 0, '#26282b'),
    );
    for (let i = 0; i < 4; i++) D.push(box(0.055, 0.012, 0.84, X + 0.018, 0.585 + i * 0.037, 0, '#83868a'));
    for (const z of [1, -1]) {
      D.push(
        box(0.07, 0.17, 0.32, X - 0.012, 0.655, z * 0.63, '#20242a'),
        box(0.075, 0.13, 0.17, X - 0.006, 0.66, z * 0.57, '#dfe5e8'),
        box(0.075, 0.09, 0.09, X - 0.006, 0.65, z * 0.72, '#b9742a'),
      );
      for (const c of wx) {
        D.push(
          paint(
            new THREE.TorusGeometry(Ra + 0.01, 0.02, 6, 24, Math.PI).translate(c, R, z * (hw(c) - 0.004)),
            '#17181a',
          ),
        );
      }
      D.push(box(wx[1] - wx[0] - 2 * Ra, 0.09, 0.03, 0.01, 0.31, z * (W - 0.02), '#17181a'));
    }
  } else {
    // обычная современная машина: фара идёт с носа на крыло по форме кузова, между фарами решётка
    const cm = '#a9adb0',
      gl = '#0d0e10',
      H = hw(X),
      tall = o.grille === 'tall',
      gee = o.grille === 'geely',
      wide = o.grille === 'wide',
      yF = T1 - 0.075,
      rz = hw(r),
      yR = T0 - (tall || o.tail ? 0.15 : 0.11),
      hR = tall || o.tail ? 0.2 : 0.13;
    // фара: одно тёмное стекло от решётки до крыла, под ним линзы, полоска ходовых огней и поворотник
    const z0 = H - (wide ? 0.25 : 0.29),
      hL = tall ? 0.135 : o.grille === 'slim' ? 0.12 : 0.11,
      hi = (s, x) => interp(top, Math.min(x, X)) - 0.042 - 0.012 * s,
      lo = (s, x) => hi(s, x) - hL * (1 - 0.72 * smooth(0.35, 1.05, s)) * (0.8 + 0.2 * smooth(0, 0.12, s)),
      lamp = (e, c, p, q, a = 0, b = 1) =>
        D.push(
          corner(
            o,
            side,
            1,
            z0,
            0.4,
            (s, x) => lerp(lo(s, x), hi(s, x), p),
            (s, x) => lerp(lo(s, x), hi(s, x), q),
            e,
            c,
            a,
            b,
          ),
        ),
      lens = (z, y, R0) => {
        for (const m of [1, -1]) {
          for (const [k, d, c] of [[1, 0.018, '#59636a'], [0.82, 0.021, '#dfe8ed'], [0.45, 0.024, '#9fb0ba']]) {
            D.push(
              paint(
                new THREE.CylinderGeometry(R0 * k, R0 * k, 0.01, 18).rotateZ(Math.PI / 2).translate(X + d, y, m * z),
                c,
              ),
            );
          }
        }
      };
    lamp(0.01, '#15191d', 0, 1);
    lamp(0.016, '#48525a', 0.2, 0.86, 0.04, 0.72);
    lamp(0.021, '#f6fafc', 0.02, 0.13, 0.02, 0.86);
    lamp(0.019, '#b3702c', 0.3, 0.75, 0.74, 0.9);
    lens(H - 0.075, yF - 0.018, hL * 0.34);
    lens(H - 0.178, yF - 0.018, hL * 0.34);
    for (const z of [1, -1]) {
      D.push(
        // ниша противотуманки в бампере
        box(0.03, 0.085, 0.19, X + 0.004, 0.44, z * (H - 0.13), '#15161a'),
        box(0.018, 0.04, 0.075, X + 0.02, 0.44, z * (H - 0.12), '#aeb9bf'),
      );
    }
    const gw = 2 * (H - (wide ? 0.27 : 0.31));
    if (gee) { // «водопад»: высокий чёрный щит с частыми светлыми рёбрами
      const h = T1 - 0.43, y = 0.43 + h / 2 - 0.02;
      D.push(
        box(0.03, h, gw * 0.98, X + 0.006, y, 0, gl),
        box(0.042, 0.012, gw, X + 0.014, y + h / 2, 0, cm),
      );
      for (let i = -10; i <= 10; i++) {
        const u = i / 10, q = h * (1 - 0.35 * u * u);
        D.push(box(0.04, q, 0.011, X + 0.012, y + (h - q) / 2 - 0.01, u * gw * 0.46, '#8d9296'));
      }
      D.push(
        box(0.05, 0.075, 0.13, X + 0.018, y + 0.03, 0, '#1b1d20'),
        box(0.054, 0.055, 0.1, X + 0.019, y + 0.03, 0, cm),
      );
      D.push(
        box(0.056, 0.04, 0.036, X + 0.02, y + 0.03, 0.025, '#27466f'),
        box(0.056, 0.04, 0.036, X + 0.02, y + 0.03, -0.025, '#27466f'),
      );
    } else if (tall) { // внедорожник: высокая решётка в хромированной рамке и светлая защита снизу
      D.push(
        box(0.03, 0.2, gw, X + 0.006, T1 - 0.125, 0, gl),
        box(0.045, 0.018, gw + 0.03, X + 0.014, T1 - 0.026, 0, cm),
        box(0.045, 0.016, gw * 0.9, X + 0.014, T1 - 0.228, 0, cm),
        box(0.06, 0.05, W * 1.2, X - 0.005, 0.31 + up0, 0, '#9a9ea1'),
      );
      for (let i = 0; i < 4; i++) D.push(box(0.036, 0.013, gw * 0.96, X + 0.014, T1 - 0.066 - i * 0.04, 0, '#4a4e52'));
    } else {
      D.push(
        box(0.03, wide ? 0.105 : 0.06, gw, X + 0.006, yF - (wide ? 0.004 : 0), 0, gl),
        box(0.042, 0.012, gw, X + 0.014, yF + (wide ? 0.05 : 0.031), 0, cm),
      );
      if (wide) {
        for (let i = 0; i < 3; i++) {
          D.push(box(0.036, 0.009, gw * 0.97, X + 0.013, yF + 0.022 - i * 0.027, 0, '#6d7276'));
        }
      } else D.push(box(0.038, 0.009, gw * 0.98, X + 0.012, yF, 0, '#5a5e62'));
    }
    D.push(
      // эмблема без марки, нижний воздухозаборник с сеткой, губа
      ...(gee ? [] : [paint(
        new THREE.CylinderGeometry(0.042, 0.042, 0.014, 20).rotateZ(Math.PI / 2).translate(
          X + 0.03,
          tall ? T1 - 0.11 : yF + 0.004,
          0,
        ),
        cm,
      )]),
      box(0.03, tall ? 0.07 : 0.11, W * 0.98, X + 0.004, tall ? 0.42 : 0.42, 0, gl),
      box(0.12, 0.05, W * 1.62, X - 0.04, 0.325 + up0 * 0.5, 0, '#17181a'),
    );
    for (let i = 0; i < 3; i++) D.push(box(0.032, 0.007, W * 0.95, X + 0.01, 0.39 + i * 0.028, 0, '#2b2e31'));
    // корма: фонари заходят на крыло, чёрный низ бампера с отражателями, ручка багажника
    // задний фонарь тоже одним стеклом через угол
    const Lr = tall ? 0.16 : 0.27,
      zr = rz - 0.3,
      top2 = (s, x) => (tall || o.tail ? T0 : interp(top, Math.max(x, r))) - 0.045,
      low2 = (s, x) => top2(s, x) - hR * (1 - 0.45 * smooth(0.45, 1, s)),
      rear = (e, c, p, q, a = 0, b = 1) =>
        corner(
          o,
          side,
          -1,
          zr,
          Lr,
          (s, x) => lerp(low2(s, x), top2(s, x), p),
          (s, x) => lerp(low2(s, x), top2(s, x), q),
          e,
          c,
          a,
          b,
        );
    D.push(
      rear(0.008, '#3a0809', 0, 1),
      rear(0.014, '#c3c8ca', 0.12, 0.34, 0.05, 0.3),
      rear(0.014, '#a05a22', 0.12, 0.34, 0.36, 0.56),
    );
    glow = [rear(0.017, '#ffffff', 0.46, 0.64, 0.04, 0.95), rear(0.017, '#ffffff', 0.8, 0.92, 0.04, 0.95)];
    if (gee || o.grille === 'slim') { // перемычка между фонарями
      D.push(box(0.02, 0.045, 2 * zr + 0.02, r - 0.02, T0 - 0.075, 0, '#4a0b0c'));
    }
    for (const z of [1, -1]) {
      D.push(
        box(0.02, 0.035, 0.2, r - 0.02, 0.47, z * (rz - 0.16), '#6d0f10'),
        box(0.02, 0.028, 0.09, r - 0.04, 0.3, z * 0.5, '#7d8184'),
      );
      if (tall) {
        for (const c of wx) {
          D.push(
            paint(
              new THREE.TorusGeometry(Ra + 0.01, 0.026, 6, 24, Math.PI).translate(c, R, z * (hw(c) - 0.006)),
              '#17181a',
            ),
          );
        }
      }
      D.push(
        box(wx[1] - wx[0] - 2 * Ra, 0.09, 0.03, 0.01, 0.31, z * (W - 0.02), '#17181a'),
        // грань по борту
        rod([1.0, belt - 0.13, z * hw(1) * 0.979], [-1.15, belt - 0.115, z * hw(-1.15) * 0.979], 0.004, '#1c1d1f'),
      );
    }
    D.push(
      box(0.05, 0.16, W * 1.5, r - 0.004, 0.37, 0, '#17181a'),
      box(0.03, 0.026, 0.56, r - 0.018, yR + 0.02 + 0.05, 0, cm),
      box(0.14, 0.045, 0.03, C + 0.25, interp(gh, C + 0.25) + 0.018, 0, '#17181a', 0, 0, -0.3),
    );
  }
  for (const z of [1, -1]) {
    const Cb = move ? Math.max(C, r + 0.5) : C;
    if (!okt) {
      D.push(
        box(
          ws[0] + 0.5 - Cb,
          0.018,
          0.02,
          (Cb + ws[0]) / 2 + 0.22,
          belt + 0.012,
          z * (wBelt + 0.006),
          mod ? '#1a1b1c' : cr,
        ),
      );
    }
    for (const x of o.coupe ? [ws[1] - 0.04, B] : [ws[1] - 0.04, B, door]) {
      const y0 = move ? Math.max(0.36, bot(x) + 0.03) : 0.34, y1 = belt - 0.02;
      if (move) { // щель идёт по выпуклому борту
        for (let q = 0; q < 4; q++) {
          const a = lerp(y0, y1, q / 4), b = lerp(y0, y1, (q + 1) / 4);
          D.push(
            rod([x, a, z * (side(x, a) + 0.0025)], [x, b, z * (side(x, b) + 0.0025)], 0.0045, '#020202', 0.0045, 5),
          );
        }
      } else D.push(box(0.01, belt - 0.36, 0.012, x, (belt + 0.34) / 2, z * (hw(x) * 0.992), '#020202'));
    }
    if (face !== 'audi') {
      for (const x of o.coupe ? [B + 0.2] : [B + 0.2, move ? door + 0.17 : C + 0.1]) {
        D.push(
          box(0.15, 0.03, 0.03, x, belt - 0.14, z * (hw(x) * 0.985 + 0.008), okt ? '#665f50' : mod ? '#33363a' : cr),
        );
      }
    }
    if (TW) {
      const u = z * (wBelt + 0.135);
      D.push(
        box(0.05, 0.03, 0.12, capX + 0.015, belt + 0.045, z * (wBelt + 0.03), blk, z * -0.25),
        box(0.012, 0.112, 0.19, capX - 0.02, belt + 0.115, u, blk),
        box(0.008, 0.094, 0.17, capX - 0.027, belt + 0.115, u, '#93a3ad'),
        box(0.03, 0.014, 0.07, capX + 0.066, belt + 0.112, z * (wBelt + 0.19), '#c98a3a', 0, z * 0.45),
      );
    } else D.push(box(0.09, 0.11, 0.18, ws[1] - 0.2, belt + 0.09, z * (wBelt + 0.1), blk));
  }
  D.push(
    box(0.02, 0.11, 0.5, X + (old ? 0.165 : mod && !o.med ? 0.035 : 0.13), okt ? 0.49 : 0.46, 0, '#8f8f8a'),
    box(
      0.02,
      0.11,
      0.5,
      r - (old ? 0.06 : 0.03),
      old ? 0.66 : race ? 0.53 : mod ? (okt || o.med ? 0.78 : T0 - 0.13) : 0.7,
      0,
      '#8f8f8a',
    ),
    rod([r + 0.12, 0.27, -0.5], [r - 0.14, 0.26, -0.5], 0.024, '#3a3a3a'),
  );
  if (TW) { // чёрная кайма вокруг лобового и заднего стекла, стоп-сигнал и дворник
    const at = (x, k) => {
      const T = interp(gh, x),
        c = Math.min(0.055, Math.max(0.002, (T - belt) / 2)),
        w = wY(Math.max(T - c, Math.max(Math.min(wb, T - 0.004), Math.min(T - 0.075, roof - 0.085))));
      return [x, T + 0.005 - 0.004 * Math.abs(k), (w - c) * 0.925 * k * nip(x)];
    };
    const inn = (q) => [Math.max(q[0], gh[0][0] + 0.02), Math.min(q[1], gh.at(-1)[0] - 0.02)];
    for (const [q, e] of [[inn(ws), 1], [inn(rs), -1]]) {
      const n = 8,
        cut = gh.map((v) => v[0]).filter((x) => x > q[0] && x < q[1]),
        xs = [...new Set([...Array(n + 1).keys()].map((i) => lerp(q[0], q[1], i / n)).concat(cut))].sort((a, b) =>
          a - b
        );
      for (let i = 1; i < xs.length; i++) {
        for (const k of [1, -1]) D.push(rod(at(xs[i - 1], k), at(xs[i], k), 0.013, blk));
      }
      for (const x of q) {
        for (const [a, b] of [[-1, -0.5], [-0.5, 0], [0, 0.5], [0.5, 1]]) D.push(rod(at(x, a), at(x, b), 0.013, blk));
      }
      if (e < 0) {
        const t = at(q[1] - 0.03, 0);
        D.push(box(0.03, 0.018, 0.26, t[0], t[1] + 0.012, 0, '#5a0f10'));
        if (o.tail) {
          const a = at(q[0] + 0.02, 0.05), b = at(lerp(q[0], q[1], 0.32), 0.6);
          a[0] -= 0.02;
          b[0] -= 0.02;
          D.push(rod(a, b, 0.008, blk), box(0.04, 0.04, 0.05, ...a, blk));
        }
      }
    }
  }
  if (move) {
    const dip = (x, z) =>
      // у 911 капот лежит между крыльями
      o.kind === 'p911' && x > 1.1
        ? lerp(0.012, -0.085, smooth(1.0, 1.6, x) * (1 - 0.6 * smooth(1.95, 2.2, x))) *
          (1 - Math.abs(z / (hw(x) * 0.95 - rd)) ** 3)
        : 0.0135 * (1 - (z / W) ** 2);
    const on = (x, z) => [x, interp(top, x) + dip(x, z) - 0.001, z], ln = '#0b0c0d';
    const seam = (L, r0 = 0.0035) => {
      for (let i = 1; i < L.length; i++) D.push(rod(L[i - 1], L[i], r0, ln, r0, 5));
    };
    const xa = ws[1] - 0.02,
      xb = f - 0.16,
      zw = (x) => (o.kind === 'p911' ? lerp(0.6, 0.4, smooth(1, 2, x)) : hw(x) * 0.95 - rd - 0.03);
    for (const z of [1, -1]) seam([0, 0.2, 0.4, 0.6, 0.8, 1].map((q) => on(lerp(xa, xb, q), z * zw(lerp(xa, xb, q)))));
    seam([-1, -0.6, -0.2, 0.2, 0.6, 1].map((q) => on(xb, q * zw(xb))));
    if (rs[0] - r > 0.4 && !o.bed && !low911) { // крышка багажника
      const xc = Math.max(gh[0][0] - 0.02, r + 0.2);
      for (const z of [1, -1]) seam([0, 0.5, 1].map((q) => on(lerp(xc, r + 0.03, q), z * zw(lerp(xc, r + 0.03, q)))));
    }
    // лючок бака
    const fx = wx[0] - 0.16, fy = belt - 0.075;
    for (
      const [a, b] of low911 ? [] : [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]]
    ) {
      const q = ([u, v]) => [fx + u * 0.075, fy + v * 0.055 - 0.02, side(fx, fy + v * 0.055 - 0.02) + 0.001];
      D.push(rod(q(a), q(b), 0.003, ln, 0.003, 5));
    }
  }
  const wsx = ws[1] + 0.03;
  D.push(
    rod([wsx, belt + 0.03, 0.1], [wsx - 0.25, belt + 0.19, 0.5], 0.007, blk),
    rod([wsx, belt + 0.03, -0.5], [wsx - 0.25, belt + 0.19, -0.1], 0.007, blk),
  );
  if (old) D.push(rod([0.55, 0.95, 0.76], [0.35, 1.9, 0.8], 0.004, '#333'));

  if (o.bed) { // кузов: дно, борта изнутри, поручни и дуга за кабиной
    const [a, b] = o.bed, m = (a + b) / 2, l = b - a, q = '#141517', y = belt + 0.01;
    D.push(box(l, 0.03, W * 1.62, m, 0.74, 0, '#1d1f21'));
    for (let i = 0; i < 9; i++) D.push(box(l, 0.014, 0.05, m, 0.76, -0.6 + i * 0.15, '#26282b'));
    for (const z of [1, -1]) {
      D.push(
        box(l - 0.2, y - 0.74, 0.03, m + 0.1, (y + 0.74) / 2, z * (W - 0.14), q),
        box(l - 0.1, 0.035, 0.09, m + 0.07, y + 0.012, z * (W - 0.11), q),
        box(0.62, 0.3, 0.2, wx[0], 0.88, z * (W - 0.22), '#191b1d'),
        rod([b - 0.06, y, z * 0.72], [b - 0.02, 1.6, z * 0.6], 0.03, '#1b1c1e'),
        rod([b - 0.02, 1.58, z * 0.6], [a + 0.75, y + 0.03, z * 0.78], 0.024, '#1b1c1e'),
      );
    }
    D.push(
      box(0.03, y - 0.74, W * 1.5, a + 0.04, (y + 0.74) / 2, 0, q),
      box(0.03, y - 0.74, W * 1.6, b - 0.02, (y + 0.74) / 2, 0, q),
      rod([b - 0.02, 1.59, -0.61], [b - 0.02, 1.59, 0.61], 0.03, '#1b1c1e'),
      box(0.4, 0.26, 0.3, b - 0.35, 0.9, 0.35, '#5b4630'),
      box(0.3, 0.2, 0.36, b - 0.3, 0.87, -0.3, '#3e5a6a'),
    );
  }
  if (o.taxi) {
    D.push(box(0.2, 0.13, 0.56, -0.1, 1.53, 0, '#f4c21a'), box(0.205, 0.06, 0.34, -0.1, 1.53, 0, '#1a1a1a'));
    letters('ТАКСИ', 0.2, 0.12, 0.72, 0.006, '#161616', D, (x, y) => hw(x) * (1 - 0.05 * smooth(0.72, belt + 0.03, y)));
    for (const z of [1, -1]) {
      for (let i = 0; i < 22; i++) {
        D.push(box(0.05, 0.05, 0.016, -1.1 + i * 0.105, 0.5 + (i % 2 ? 0.025 : -0.025), z * (W + 0.001), '#141414'));
      }
    }
  }

  if (o.med && !o.cargo) {
    const RD = '#c3201c',
      S7 = { 1: 'bc', 0: 'abcdef', 3: 'abgcd' },
      seg = {
        a: [0, 1, 1, 0],
        b: [1, 0.5, 0, 1],
        c: [1, -0.5, 0, 1],
        d: [0, -1, 1, 0],
        e: [-1, -0.5, 0, 1],
        f: [-1, 0.5, 0, 1],
        g: [0, 0, 1, 0],
      };
    for (const z of [1, -1]) {
      D.push(box(0.62, 0.62, 0.012, -2.29, 1.03, z * (W * 0.976), '#e9ecec'));
      D.push(
        box(3.0, 0.17, 0.012, -0.95, 0.86, z * (W * 0.984), RD),
        box(0.62, 0.17, 0.012, 1.26, 0.86, z * (W * 0.982), RD),
        box(2.2, 0.05, 0.012, -1.45, 1.36, z * (wY(1.36) + 0.004), '#1f4fa8'),
      );
      [1, 0, 3].forEach((n, i) => {
        for (const c of S7[n]) {
          const [x, y, h] = seg[c];
          D.push(
            box(
              h ? 0.17 : 0.045,
              h ? 0.045 : 0.2,
              0.012,
              z * ((i - 1) * 0.3 + x * 0.085) - 1.5,
              1.68 + y * 0.18,
              z * (wY(1.68) + 0.004),
              RD,
            ),
          );
        }
      });
      D.push(
        box(0.3, 0.09, 0.012, -2.15, 2.27, z * 0.872, RD),
        box(0.09, 0.3, 0.012, -2.15, 2.27, z * 0.873, RD),
        box(0.16, 0.13, 0.2, 0.5, 2.47, z * 0.42, '#1d45c8'),
        box(0.012, 1.0, 0.03, -2.625, 1.6, z * 0.02, '#1a1b1c'),
      );
    }
    D.push(
      box(0.2, 0.05, 1.2, 0.5, 2.42, 0, '#dfe2e4'),
      box(0.02, 0.84, 1.78, -2.612, 1.58, 0, '#e4e7e8'),
      box(0.012, 0.36, 0.56, -2.626, 1.7, 0.42, '#14171a'),
      box(0.012, 0.36, 0.56, -2.626, 1.7, -0.42, '#14171a'),
      box(0.012, 0.12, 1.7, -2.625, 0.86, 0, RD),
    );
  }

  const shell = merge([
    ...hat,
    body((x, k) => !((k >= 9 && k <= 14) && ((x > xi0 && x < xi1) || (o.bed && x > o.bed[0] && x < o.bed[1])))),
    cabin((x, k) => !pane(x, k) && !post(x, k)),
  ]);
  if (move) D.push(paint(cabin(post), '#101113'));

  // салон
  const I = [],
    up = mod ? '#26282b' : face === 'audi' ? '#2b2e33' : '#4a3a2c',
    hard = mod ? '#17181a' : face === 'audi' ? '#1a1c1f' : '#1c1916',
    dy = belt - 0.92,
    dx = Math.min(ws[1] - 0.8, 0.45),
    ex = o.ex ?? B + 0.13,
    ey = o.ey ?? roof - 0.235,
    rf = o.ey ? o.ey + 0.235 : roof;
  I.push(box(xi1 - xi0, 0.03, W * 1.66, (xi0 + xi1) / 2, 0.375, 0, '#131211'));
  I.push(
    box(0.34, 0.2, W * 1.72, 0.72 + dx, 0.82 + dy, 0, hard, 0, 0, 0.1),
    box(0.2, 0.3, W * 1.68, 0.8 + dx, 0.62 + dy, 0, hard),
    box(0.16, 0.1, 0.42, 0.6 + dx, 0.945 + dy, -0.36, hard),
    box(0.012, 0.075, 0.36, 0.516 + dx, 0.94 + dy, -0.36, '#07080a'),
  );
  for (const z of [-0.45, -0.3]) {
    I.push(
      paint(
        new THREE.CylinderGeometry(0.034, 0.034, 0.01, 20).rotateZ(Math.PI / 2).translate(0.508 + dx, 0.942 + dy, z),
        '#c9c4b0',
      ),
      box(0.006, 0.026, 0.004, 0.5 + dx, 0.952 + dy, z, '#a02018', 0.5),
    );
  }
  I.push(
    box(0.03, 0.05, 0.2, 0.545 + dx, 0.79 + dy, 0.02, '#3c4a44'),
    box(0.03, 0.035, 0.2, 0.55 + dx, 0.72 + dy, 0.02, '#0a0a0a'),
    box(0.02, 0.1, 0.34, 0.545 + dx, 0.77 + dy, 0.4, '#0f0f10'),
  );
  for (const z of [-0.69, 0.02, 0.16, 0.66]) {
    I.push(box(0.012, 0.062, 0.12, 0.53 + dx, 0.872 + dy, z, '#050505'));
    for (let i = 0; i < 4; i++) I.push(box(0.016, 0.005, 0.114, 0.527 + dx, 0.85 + i * 0.015 + dy, z, '#3c3f42'));
  }
  for (let i = 0; i < 4; i++) {
    I.push(box(0.014, 0.02, 0.034, 0.53 + dx, 0.675 + dy, -0.05 + i * 0.048, i === 1 ? '#7a2018' : '#4a4d50'));
  }
  for (let i = 0; i < 3; i++) {
    I.push(
      paint(
        new THREE.CylinderGeometry(0.017, 0.019, 0.02, 14).rotateZ(Math.PI / 2).translate(
          0.525 + dx,
          0.735 + dy,
          -0.04 + i * 0.06,
        ),
        '#77797b',
      ),
    );
  }
  for (const z of [-0.45, -0.3]) {
    for (let i = 0; i < 9; i++) {
      const a = -2.2 + i * 0.55;
      I.push(
        box(0.004, 0.009, 0.003, 0.501 + dx, 0.942 + dy + Math.cos(a) * 0.027, z + Math.sin(a) * 0.027, '#15120e', -a),
      );
    }
  }
  I.push(
    rod([0.45 + dx, 0.9 + dy, -0.3], [0.44 + dx, 0.93 + dy, -0.17], 0.007, '#111'),
    rod([0.45 + dx, 0.9 + dy, -0.42], [0.44 + dx, 0.93 + dy, -0.56], 0.007, '#111'),
  );
  for (const z of [-0.36, 0.36]) {
    I.push(
      box(0.5, 0.13, 0.48, ex + 0.02, 0.475 + dy * 0.6, z, up),
      box(0.13, 0.56, 0.46, ex - 0.27, 0.77 + dy * 0.7, z, up, 0, 0, 0.22),
      box(0.08, 0.14, 0.25, ex - 0.375, 1.1 + dy * 0.8, z, up, 0, 0, 0.2),
    );
  }
  const bx = Math.max(ex - 1.08, xi0 + 0.34),
    pz0 = mod ? Math.max(xi0, -1.32) : xi0; // дальше кузов сужается, обшивка вылезла бы сквозь крыло
  I.push(
    box(0.48, 0.15, W * 1.55, bx + 0.06, 0.49 + dy * 0.6, 0, up),
    box(0.14, 0.52, W * 1.52, bx - 0.22, 0.76 + dy * 0.7, 0, up, 0, 0, 0.26),
    box(Math.max(0.1, bx - 0.28 - xi0), 0.03, W * 1.6, (bx - 0.28 + xi0) / 2, belt - 0.03, 0, hard),
  );
  for (const z of [1, -1]) {
    I.push(
      box(
        ws[1] - pz0 - 0.1,
        belt - 0.42,
        0.03,
        (ws[1] + pz0) / 2 - 0.05,
        (belt + 0.42) / 2 - 0.01,
        z * (wBelt - 0.035),
        up,
      ),
      box(0.36, 0.045, 0.06, ex + 0.16, belt - 0.2, z * (wBelt - 0.07), hard),
      box(0.1, 0.02, 0.02, ex + 0.36, belt - 0.12, z * (wBelt - 0.065), '#8d9092'),
    );
  }
  I.push(
    rod([0.24 + dx, 0.4, 0], [0.18 + dx, 0.66 + dy, 0], 0.009, '#7a7d80'),
    paint(new THREE.SphereGeometry(0.026, 12, 10).translate(0.18 + dx, 0.675 + dy, 0), '#111'),
    box(0.6, 0.12, 0.16, 0.12 + dx, 0.42, 0, hard),
    box(0.012, 0.012, W * 1.6, 0.53 + dx, 0.8 + dy, 0, '#5a5d60'),
    box(0.03, 0.055, 0.2, ws[0] + 0.09, rf - 0.13, 0, blk),
    rod([ws[0] + 0.09, rf - 0.1, 0], [ws[0] + 0.03, rf + (o.ey ? 0.3 : -0.05), 0], 0.006, blk),
  );
  if (old) {
    I.push(
      rod([ws[0] + 0.09, roof - 0.15, 0], [ws[0] + 0.09, roof - 0.25, 0], 0.0015, '#111'),
      box(0.004, 0.06, 0.045, ws[0] + 0.09, roof - 0.28, 0, '#3f5a35'),
    ); // ёлочка
  }
  const wheelL = [
    paint(new THREE.TorusGeometry(0.185, 0.013, 8, 36), '#131313'),
    paint(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 18).rotateX(Math.PI / 2), '#1b1b1c'),
  ];
  for (const a of [0.1, Math.PI - 0.1, -Math.PI / 2]) {
    wheelL.push(box(0.15, 0.028, 0.012, 0.1, 0, 0, '#1b1b1c').rotateZ(a));
  }
  const steer = merge(wheelL).rotateY(-Math.PI / 2); // лицом к водителю
  const lh = old ? 0.19 : okt ? 0.06 : o.med ? 0.2 : mod ? 0.05 : 0.13,
    ly = old
      ? 0.7
      : okt
      ? 0.885
      : o.med
      ? belt - 0.12
      : mod
      ? T0 - (o.grille === 'tall' || o.tail ? 0.11 : 0.085)
      : 0.71,
    lz = old ? 0.56 : okt ? W - 0.33 : o.med ? W - 0.2 : mod ? hw(r) - 0.15 : W - 0.29,
    lw = old ? 0.36 : mod ? 0.26 : 0.46;
  const lights = glow
    ? merge(glow)
    : tail
    ? merge([1, -1].map((z) => box(0.03, tail.h, tail.w, r - 0.02, tail.y, tail.z * z, '#ffffff')))
    : merge([
      box(0.05, lh, lw, r - (old ? 0.01 : mod && !okt && !o.med ? 0.006 : 0.012), ly, lz, '#ffffff'),
      box(0.05, lh, lw, r - (old ? 0.01 : mod && !okt && !o.med ? 0.006 : 0.012), ly, -lz, '#ffffff'),
    ]);
  if (move) {
    for (const L of [D, I]) L.splice(0, L.length, bendGeo(merge(L), move));
  }
  const wheel = wheelGeo(R, face, o.rim || (face === 'modern' && !o.med && !o.cargo && CAST[o.grille]) || undefined),
    at = [];
  for (const x of wx) for (const z of [1, -1]) at.push([x, R, z * (W - (mod ? 0.125 : 0.105)), z]);
  const whole = merge([
    ...D,
    ...at.map(([x, y, z, s]) => {
      const g = wheel.clone();
      if (s < 0) g.rotateY(Math.PI);
      return g.translate(x, y, z);
    }),
  ]);
  return {
    spec: o,
    paint: shell,
    panes,
    glass: merge(panes.map((q) => q.geo)),
    detail: merge(D),
    whole,
    lights: bendGeo(lights, move),
    inside: merge(I),
    steer,
    steerAt: [0.42 + dx, 0.9 + dy, -0.36],
    wheel,
    wheelsAt: at,
    eye: [ex, ey, -0.36],
    roof,
  };
}

const NOISE = `float h3(vec3 p) { return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
  float ns(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
// грязь понизу, снег сверху, изнутри металл тёмный. dirt и snow от 0 до 1 у каждой машины свои
export function carPaint(color, { dirt = 0.7, snow = 0.7, wb = 0, ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.24,
    metalness: 0.1,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
    ...o,
  });
  m.userData.u = { uDirt: { value: dirt }, uSnow: { value: snow }, uChar: { value: 0 }, uWb: { value: wb } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.u, { uWin: S.win });
    s.vertexShader = 'uniform float uSnow, uWin; varying vec3 vL; varying vec3 vLn;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        'vec3 transformed = position; vL = position; vLn = normal; transformed.y += smoothstep(.45, .9, normal.y) * step(.75, position.y) * smoothstep(.35, .7, uSnow) * .05 * uWin;',
      );
    s.fragmentShader =
      `uniform float uDirt, uSnow, uWin, uChar, uWb; varying vec3 vL; varying vec3 vLn;\n${NOISE}\nfloat dq;\n` +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(1.), vec3(.98, 1.13, 1.42), uWb * (1. - uWin)) * mix(mix(.6, .86, uWin), 1., uWb); // чисто белый и под тёплым солнцем, остальные не пересвечены
        float a = ns(vL * 5.) * .6 + ns(vL * 23.) * .4;
        dq = smoothstep(.72, .28, vL.y + (a - .5) * .34) * uDirt * mix(.45, 1., uWin) + smoothstep(.55, .8, a) * uDirt * .08;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .26, .245), dq);
        float sn = smoothstep(1.12 - uSnow * .75, 1.3 - uSnow * .65, vLn.y + (a - .5) * .55) * step(.72, vL.y) * step(.01, uSnow) * uWin; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .73, .75), sn); dq = max(dq, sn);
        if (uChar > 0.) { float cb = smoothstep(0., .35, uChar * 1.5 - .25 + (a - .5) * .7 + (vL.x - .3) * .22 * (1. - uChar)); vec3 ash = mix(vec3(.017, .015, .014), mix(vec3(.095, .042, .02), vec3(.085, .08, .075), smoothstep(.4, .6, ns(vL * 13.))), smoothstep(.5, .85, ns(vL * 5.3 + 7.) * .78 + ns(vL * 31.) * .22)); diffuseColor.rgb = mix(diffuseColor.rgb, ash, cb); dq = max(dq, cb); }
        if (!gl_FrontFacing) { diffuseColor.rgb = vec3(.045, .043, .04); dq = 1.; }`,
      )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, dq);',
        )
        // в лаке отражается двор: полоса деревьев и тёмный асфальт под ней
        .replace(
          '#include <opaque_fragment>',
          `{ vec3 ev = normalize(vViewPosition), rd = inverseTransformDirection(reflect(-ev, normal), viewMatrix);
          float fr = pow(1. - clamp(dot(ev, normal), 0., 1.), 3.),
            tl = .1 + .26 * ns(vec3(normalize(rd.xz + 1e-4) * 5., 3.)) + .08 * ns(vec3(normalize(rd.xz + 1e-4) * 19., 1.)),
            bd = smoothstep(tl + .05, tl - .03, rd.y) * smoothstep(-.75, -.05, rd.y);
          outgoingLight *= 1. - bd * (.2 + .5 * fr) * (1. - dq);
          outgoingLight += vec3(.9, .95, 1.) * .1 * (1. - .93 * uNi) * fr * (1. - bd) * step(0., rd.y) * (1. - dq); }
          #include <opaque_fragment>`,
        );
  };
  m.customProgramCacheKey = () => 'carpaint';
  return m;
}
