import * as THREE from 'three';
import { box, clamp, merge, paint, rod, smooth } from '../core/utils.js';
import { interp } from './car-models.js';
import { bender, bendGeo } from './car-lines.js';
import { wing } from './sports-cars.js';

// Тюнинг: что можно поставить, сколько стоит и как это выглядит на любом кузове.
// Настройка машины это строка из номеров по порядку MENU, 0 это как с завода. Она же едет в сеть и в память.
export const HUE = [
  ['чёрный', '#0b0c0e'],
  ['белый', '#e9ebec'],
  ['серебро', '#a9aeb2'],
  ['мокрый асфальт', '#3b4045'],
  ['красный', '#a5120f'],
  ['вишня', '#4a0d14'],
  ['оранжевый', '#d4560c'],
  ['жёлтый', '#e3ab00'],
  ['салатовый', '#6fae1c'],
  ['тёмно-зелёный', '#143d28'],
  ['бирюза', '#0f8f8a'],
  ['голубой', '#4f97c9'],
  ['синий', '#143c9c'],
  ['ночной синий', '#111c3d'],
  ['фиолетовый', '#4b1f86'],
  ['розовый', '#d6568e'],
  ['бежевый', '#b9a883'],
  ['хаки', '#4f5b3f'],
];
export const RIMS = [
  ['серебро', '#b4b8bb'],
  ['чёрные', '#17181a'],
  ['золото', '#b98a2e'],
  ['белые', '#e6e8e9'],
  ['бронза', '#7a5633'],
  ['красные', '#a5120f'],
  ['графит', '#54585c'],
];
export const NEON = ['#ffffff', '#ff2b2b', '#2b6bff', '#2bff6a', '#c02bff', '#ff8a1f', '#22e0ff'];
const no = 'нет', st = 'сток';
export const MENU = [
  { k: 'c', t: 'цвет', o: ['заводской', ...HUE.map((q) => q[0])], p: [0, ...HUE.map(() => 120)], v: 'side' },
  { k: 'f', t: 'покрытие', o: ['глянец', 'мат', 'металлик', 'хром'], p: [0, 150, 180, 900], v: 'side' },
  { k: 'h', t: 'подвеска', o: [st, 'ниже', 'в пол', 'выше', 'лифт'], p: [0, 140, 260, 140, 260], v: 'low' },
  { k: 'w', t: 'ширина колёс', o: [st, 'уже', 'шире', 'совсем широкие'], p: [0, 60, 160, 280], v: 'wheel' },
  { k: 'd', t: 'размер дисков', o: [st, 'маленькие', 'большие', 'огромные'], p: [0, 80, 190, 320], v: 'wheel' },
  {
    k: 's',
    t: 'диски',
    o: [st, 'пять лучей', 'сетка', 'спицы', 'штамповка', 'турбина', 'тарелки'],
    p: [0, 180, 260, 240, 60, 220, 300],
    v: 'wheel',
  },
  { k: 'r', t: 'цвет дисков', o: [st, ...RIMS.map((q) => q[0])], p: [0, ...RIMS.map(() => 70)], v: 'wheel' },
  { k: 'k', t: 'развал', o: [st, 'немного', 'домиком'], p: [0, 90, 150], v: 'back' },
  {
    k: 'a',
    t: 'передний обвес',
    o: [st, 'губа', 'бампер', 'гоночный бампер'],
    p: [0, 130, 320, 520],
    v: 'front',
    b: 1,
  },
  { k: 'b', t: 'задний обвес', o: [st, 'диффузор', 'бампер', 'гоночный'], p: [0, 130, 300, 480], v: 'back', b: 1 },
  { k: 'q', t: 'пороги', o: [st, 'накладки', 'широкие'], p: [0, 90, 220], v: 'low', b: 1 },
  { k: 'l', t: 'арки', o: [st, 'накладки', 'расширение'], p: [0, 110, 340], v: 'wheel', b: 1 },
  {
    k: 'z',
    t: 'спойлер',
    o: [no, 'губа', 'спойлер', 'антикрыло', 'огромное антикрыло'],
    p: [0, 80, 170, 380, 560],
    v: 'back',
    b: 2,
  },
  { k: 't', t: 'тонировка', o: [no, 'в круг', 'в круг и лобовое'], p: [0, 90, 150], v: 'side' },
  {
    k: 'n',
    t: 'неон снизу',
    o: [no, 'белый', 'красный', 'синий', 'зелёный', 'фиолетовый', 'оранжевый', 'бирюза'],
    p: [0, ...NEON.map(() => 200)],
    v: 'low',
  },
  { k: 'e', t: 'мотор', o: [st, 'чип', 'турбина', 'большая турбина'], p: [0, 250, 600, 1200], v: 'front' },
  { k: 'o', t: 'нитро', o: [no, 'баллон', 'два баллона'], p: [0, 350, 620], v: 'back' },
];
export const RISE = [0, -0.045, -0.085, 0.06, 0.13];
export const CAMB = [0, 0.055, 0.12];
export const POWER = [[1, 1], [1.12, 1.05], [1.28, 1.12], [1.5, 1.22]];
const WIDE = [0.17, 0.125, 0.225, 0.285], DISC = [0.72, 0.56, 0.79, 0.87];
export const hold = (t) => [1, 0.88, 1.14, 1.26][t[3]] * [1, 1.05, 1.08, 0.97, 0.9][t[2]];

// из строки в номера. Строка может прийти от чужого игрока, поэтому всё сверяется
export const read = (s) => {
  const L = String(s || '').slice(0, 60).split('.');
  return MENU.map((m, i) => clamp(Math.floor(+L[i]) || 0, 0, m.o.length - 1));
};
export const write = (t) => (t.some(Boolean) ? t.join('.') : '');
// кузов протянут сечениями: только на такой лепится обвес. На гоночных антикрыло уже с завода
export const fits = (S, m) => !m.b || (!!S.top && !S.med && (m.b < 2 || !S.kind || S.kind === 'bmw'));

const cost = {
  lada: 420,
  audi: 700,
  octavia: 1900,
  sedan: 1100,
  hatch: 900,
  wagon: 950,
  suv: 1500,
  van: 1200,
  geely: 1700,
  taxi: 1200,
  pickup: 1800,
  cargo: 1600,
  buhg: 700,
  uazik: 600,
  gelik: 4200,
  p911: 5200,
  skyline: 3600,
  rally: 3000,
  silvia: 2400,
  bmw: 2000,
  lambo: 6800,
  tractor: 800,
  uaz: 900,
  buh: 900,
  buhv: 1500,
  tigr: 3500,
  med: 1000,
};
export const worth = (o) => {
  const t = o.tune || read(''), extra = MENU.reduce((s, m, i) => s + m.p[t[i]], 0);
  return Math.round(
    ((cost[o.type] || 900) * (0.35 + 0.65 * clamp(o.hp / 100, 0, 1)) - 25 * o.broken.size + extra * 0.4) / 10,
  ) * 10;
};
export const fixCost = (o) =>
  Math.round(
    ((100 - o.hp) * 2.2 + o.broken.size * 25 + o.lost.size * 60 + (o.flat?.size || 0) * 30 + (o.dent ? 60 : 0)) / 10,
  ) * 10;

// ── колесо: шина, полка, диск. Наружу смотрит +z, внутренний край там же, где у заводского ──
const cache = {};
export function tunedWheel(R, t) {
  const key = [R, t[3], t[4], t[5], t[6]].join();
  if (cache[key]) return cache[key];
  const w = WIDE[t[3]],
    q = R * DISC[t[4]],
    a = -0.085 - (w - 0.17) * 0.6,
    z = a + w,
    c = t[6] ? RIMS[t[6] - 1][1] : '#a4a8ab',
    s = t[5] || 1;
  const e = Math.min(0.03, (R - q) * 0.45), P = [], L = [];
  for (
    const [r, y] of [
      [q, a + 0.012],
      [R - e, a + 0.002],
      [R - e * 0.3, a + 0.012],
      [R, a + 0.032],
      [R, z - 0.032],
      [R - e * 0.3, z - 0.012],
      [R - e, z - 0.002],
      [q + 0.004, z - 0.008],
      [q, z - 0.016],
    ]
  ) P.push(new THREE.Vector2(r, y));
  const lathe = (p, col, n = 44) => paint(new THREE.LatheGeometry(p, n).rotateX(Math.PI / 2).scale(1, 1, 1), col),
    disc = (r0, r1, d, at, col, n = 32) =>
      paint(new THREE.CylinderGeometry(r1, r0, d, n).rotateX(Math.PI / 2).translate(0, 0, at), col),
    ring = (r, d, at, col) => paint(new THREE.TorusGeometry(r, d, 7, 44).translate(0, 0, at), col);
  const deep = (s === 6 ? 0.075 : 0.022) + (w - 0.125) * 0.35, f = z - deep; // насколько диск утоплен внутрь
  L.push(
    lathe(P, '#101011'),
    lathe([new THREE.Vector2(q - 0.004, a + 0.02), new THREE.Vector2(q - 0.008, z - 0.014)], c),
    ring(q - 0.004, 0.009, z - 0.012, c),
    disc(q * 0.98, q * 0.98, 0.01, a + 0.03, '#0a0a0b'),
    disc(q * 0.74, q * 0.74, 0.02, a + 0.05, '#7b7f82'),
    disc(q * 0.3, q * 0.3, 0.02, a + 0.062, '#1d1f21'),
    box(0.05, q * 0.5, 0.05, q * 0.6, 0, a + 0.062, '#a5120f'),
  );
  for (let i = 0; i < 16; i++) { // рисунок протектора
    L.push(box(0.012, 0.006, w * 0.8, R - 0.001, 0, a + w / 2, '#050505').rotateZ((i / 16) * 6.2832));
  }
  const ray = (n, wd, th, twist = 0, bow = 0) => {
    for (let k = 0; k < n; k++) {
      L.push(box(wd, q * 0.93, th, 0, q * 0.5, f, c, bow, 0, twist).rotateZ((k / n) * 6.2832));
    }
  };
  if (s === 1) {
    ray(5, 0.062, 0.026, 0, 0.05);
    for (let k = 0; k < 5; k++) {
      L.push(box(0.02, q * 0.9, 0.028, 0, q * 0.5, f + 0.005, '#1b1c1e', 0.05).rotateZ((k / 5) * 6.2832));
    }
  } else if (s === 2) {
    ray(14, 0.013, 0.018, 0.3);
    ray(14, 0.013, 0.018, -0.3);
    ring(q * 0.86, 0.008, f + 0.006, c);
  } else if (s === 3) {
    ray(24, 0.01, 0.014);
  } else if (s === 4) {
    L.push(disc(q * 0.97, q * 0.86, 0.03, f - 0.01, c), disc(q * 0.42, q * 0.34, 0.03, f + 0.012, c));
    for (let k = 0; k < 12; k++) {
      L.push(
        disc(0.021, 0.021, 0.034, 0, '#0a0a0b', 12).translate(
          Math.cos(k * 0.5236) * q * 0.68,
          Math.sin(k * 0.5236) * q * 0.68,
          f - 0.008,
        ),
      );
    }
  } else if (s === 5) {
    L.push(disc(q * 0.95, q * 0.95, 0.012, f - 0.014, '#1b1c1e'));
    for (let k = 0; k < 18; k++) {
      L.push(box(0.03, q * 0.62, 0.012, 0, q * 0.62, f, c, 0, 0.6, 0.16).rotateZ((k / 18) * 6.2832));
    }
    L.push(disc(q * 0.36, q * 0.3, 0.03, f + 0.002, c));
  } else {
    L.push(
      disc(q * 0.95, q * 0.8, 0.02, f - 0.004, c),
      disc(q * 0.8, q * 0.2, 0.05, f - 0.02, c),
      disc(q * 0.26, q * 0.22, 0.04, f + 0.01, '#1b1c1e'),
    );
    for (let k = 0; k < 30; k++) {
      L.push(
        disc(0.0055, 0.0055, 0.01, 0, '#d5d8da', 6).translate(
          Math.cos(k * 0.2094) * q * 0.89,
          Math.sin(k * 0.2094) * q * 0.89,
          f + 0.008,
        ),
      );
    }
  }
  L.push(disc(0.045, 0.036, 0.03, f + 0.012, c), disc(0.022, 0.022, 0.008, f + 0.03, '#1b1c1e'));
  return cache[key] = merge(L.map((g) => (g.index ? g.toNonIndexed() : g)));
}

// ── обвес ──
export function bodyKit(S, t) {
  const B = [], D = [], blk = '#0d0e10', dk = '#1a1c1e', up = S.up || 0, X = S.wx, R = S.R;
  if (!S.top || S.med) return { body: null, detail: null };
  const mod = ['modern', 'octavia', 'sport'].includes(S.face),
    tp = S.tp || (mod ? 0.17 : S.face === 'lada' ? 0.045 : 0.09),
    hw = (x) => S.W * 0.985 - tp * Math.pow(smooth(mod ? 1.2 : 1.5, Math.max(S.f, -S.r), Math.abs(x)), mod ? 1.6 : 1);
  // юбка по контуру бампера сверху: d вбок, e вперёд, от y0 до y1. Перед и зад одинаково, зад потом разворачивается
  const skirt = (L, front, d, e, y0, y1, c, from = 0.1) => {
    const E = front ? S.f : -S.r, x0 = (front ? X[1] : -X[0]) + R + from, P = [], sg = front ? 1 : -1;
    for (let i = 0; i <= 5; i++) {
      const x = x0 + ((E - 0.1 - x0) * i) / 5;
      P.push([x, hw(sg * x) + d]);
    }
    const H = hw(sg * E) + d;
    for (const [u, v] of [[-0.03, 0], [0.4, 0.035], [0.75, 0.09], [0.94, 0.18], [1, 0.32]]) {
      P.push([E - 0.03 + (e + 0.03) * u, H - v]);
    }
    const s = new THREE.Shape();
    P.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z)));
    for (const [x, z] of [...P].reverse()) s.lineTo(x, -z);
    s.closePath();
    const h = y1 - y0,
      bev = Math.min(0.012, h * 0.3),
      g = new THREE.ExtrudeGeometry(s, {
        depth: h - 2 * bev,
        bevelThickness: bev,
        bevelSize: bev,
        bevelOffset: -bev,
        bevelSegments: 2,
      });
    g.rotateX(-Math.PI / 2).translate(0, y0 + bev + up, 0);
    if (!front) g.rotateY(Math.PI);
    L.push(paint(g, c));
  };
  const disc = (r, d, x, y, z, c) =>
    paint(new THREE.CylinderGeometry(r, r, d, 22).rotateZ(Math.PI / 2).translate(x, y + up, z), c);
  const [fa, rb, sk, ar, sp] = [t[8], t[9], t[10], t[11], t[12]], hf = hw(S.f), hr = hw(S.r);
  if (fa === 1) skirt(D, true, 0.02, 0.07, 0.2, 0.228, blk);
  if (fa > 1) {
    const big = fa === 3, e = big ? 0.1 : 0.075, x = S.f + e;
    skirt(B, true, big ? 0.035 : 0.022, e, big ? 0.225 : 0.215, 0.4, '#ffffff');
    skirt(D, true, big ? 0.06 : 0.03, big ? 0.17 : 0.1, 0.185, 0.21, blk);
    D.push(box(0.03, 0.105, hf * (big ? 1.15 : 0.9), x, 0.31 + up, 0, blk));
    for (let i = 0; i < 4; i++) {
      D.push(box(0.036, 0.006, hf * (big ? 1.12 : 0.88), x, 0.275 + i * 0.024 + up, 0, '#3a3d40'));
    }
    for (const z of [1, -1]) {
      if (big) {
        D.push(
          box(0.2, 0.012, 0.09, S.f - 0.05, 0.36 + up, z * (hf + 0.045), blk, z * 0.2, 0, 0.25),
          box(0.18, 0.012, 0.08, S.f - 0.07, 0.28 + up, z * (hf + 0.05), blk, z * 0.2, 0, 0.25),
          rod([x - 0.02, 0.33 + up, z * 0.36], [x + 0.05, 0.2 + up, z * 0.36], 0.007, '#a9adb0'),
          box(0.032, 0.09, 0.11, x - 0.012, 0.31 + up, z * (hf - 0.19), blk),
        );
      } else {
        D.push(
          disc(0.047, 0.04, x - 0.012, 0.31, z * (hf - 0.24), blk),
          disc(0.037, 0.046, x - 0.01, 0.31, z * (hf - 0.24), '#e8ecd8'),
        );
      }
    }
  }
  const pipe = (z, r = 0.045) => {
    const x = S.r - (rb > 1 ? 0.1 : 0.03);
    D.push(disc(r, 0.16, x, 0.285, z, '#b4b8ba'), disc(r * 0.82, 0.164, x - 0.002, 0.285, z, '#060606'));
  };
  if (rb === 1) skirt(D, false, 0.012, 0.045, 0.21, 0.3, blk);
  if (rb > 1) {
    const big = rb === 3;
    skirt(B, false, big ? 0.035 : 0.022, 0.08, 0.27, 0.42, '#ffffff');
    skirt(D, false, 0.005, 0.06, 0.2, 0.28, blk);
    for (const z of big ? [0.5, 0.38, -0.38, -0.5] : [0.46, -0.46]) pipe(z * (hr / 0.75));
  }
  if (rb) {
    for (let i = -3; i <= 3; i++) D.push(box(rb > 2 ? 0.3 : 0.18, 0.1, 0.012, S.r - 0.03, 0.235 + up, i * 0.1, dk));
  }
  if (sk) {
    const a = X[0] + R + 0.09, b = X[1] - R - 0.09, l = b - a, m = (a + b) / 2;
    for (const z of [1, -1]) {
      if (sk === 2) B.push(paint(box(l, 0.12, 0.07, m, 0.3 + up, z * (S.W + 0.005), '#ffffff', z * -0.12), '#ffffff'));
      D.push(
        box(l + 0.04, 0.02, sk === 2 ? 0.16 : 0.1, m, 0.225 + up, z * (S.W - (sk === 2 ? 0 : 0.02)), blk),
        box(0.1, 0.07, 0.014, a + 0.05, 0.255 + up, z * (S.W + (sk === 2 ? 0.07 : 0.025)), blk),
      );
    }
  }
  if (ar) {
    for (const c of X) {
      for (const z of [1, -1]) {
        const w = ar === 2 ? 0.055 : 0.028, r = R + 0.075 + w * 0.6;
        (ar === 2 ? B : D).push(
          paint(
            new THREE.TorusGeometry(r, w, 8, 28, Math.PI * 1.06).rotateZ(-0.09).scale(1, 1, 1.25).translate(
              c,
              R,
              z * (hw(c) + 0.012),
            ),
            ar === 2 ? '#ffffff' : dk,
          ),
        );
        if (ar === 2) {
          for (let i = 0; i < 7; i++) {
            const g = 0.3 + i * 0.424;
            D.push(
              paint(
                new THREE.CylinderGeometry(0.009, 0.009, 0.02, 8).rotateX(Math.PI / 2).translate(
                  c + Math.cos(g) * (r + 0.01),
                  R + Math.sin(g) * (r + 0.01),
                  z * (hw(c) + 0.078),
                ),
                '#b4b8ba',
              ),
            );
          }
        }
      }
    }
  }
  if (sp) {
    const roof = S.gh && S.gh[0][0] - S.r < 0.22, // хэтч и универсал: крепится на крышу
      x = roof ? S.rs[0] + 0.22 : S.r + 0.16,
      y = roof ? interp(S.gh, x) : interp(S.top, x),
      W = roof ? S.wr * 2 - 0.06 : hw(S.r) * 2 - 0.16;
    const add = (L, g, c) => L.push(paint(g.index ? g.toNonIndexed() : g, c));
    if (sp === 1) add(B, wing(x - 0.1, y - 0.002, W, 0.22), '#ffffff');
    if (sp === 2) {
      add(B, wing(x - 0.1, y + 0.1, W, 0.24), '#ffffff');
      for (const z of [1, -1]) B.push(box(0.14, 0.12, 0.05, x - 0.04, y + 0.045, z * W * 0.42, '#ffffff', 0, 0, 0.2));
    }
    if (sp > 2) {
      const big = sp === 4, h = big ? 0.46 : 0.27, w = big ? S.W * 2.06 : S.W * 1.78, xw = x - (big ? 0.22 : 0.14);
      add(D, wing(xw, y + h, w, big ? 0.36 : 0.27), blk);
      if (big) add(D, wing(xw - 0.14, y + h + 0.09, w - 0.05, 0.16), blk);
      for (const z of [1, -1]) {
        D.push(
          rod([x + 0.05, y - 0.02, z * W * 0.33], [xw + 0.03, y + h + 0.02, z * W * 0.33], 0.014, dk),
          rod([x - 0.1, y - 0.02, z * W * 0.33], [xw - 0.06, y + h + 0.03, z * W * 0.33], 0.014, dk),
          box(big ? 0.44 : 0.32, big ? 0.22 : 0.14, 0.012, xw - 0.02, y + h + 0.02, z * w / 2, dk),
        );
      }
    }
  }
  const all = (L) => (L.length ? merge(L.map((g) => (g.index ? g.toNonIndexed() : g))) : null);
  const move = bender(S);
  return { body: bendGeo(all(B), move), detail: bendGeo(all(D), move) };
}
