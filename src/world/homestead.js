import * as THREE from 'three';
import { box, paint, rod } from '../core/utils.js';

// Частный двор: огород, теплица, сарай, поленница, колодец. Рисует это city-details, один вызов на вид;
// белое красится в цвет экземпляра. Расставляет placeFarm: за каждым домом своё, у всех игроков одинаково.
const SOIL = '#3b2c20', PLANK = '#6f6250', OLD = '#5d5346', IRON = '#7b8284';
const dots = (seed) => {
  let q = seed;
  return () => (q = (q * 16807) % 2147483647) / 2147483647;
};
// листья: узкие ромбы веером, видны с обеих сторон
const leaves = (list, c) => {
  const P = [], N = [];
  for (const [x, y, z, a, len, rise, w] of list) {
    const s = Math.sin(a), k = Math.cos(a), at = (u, v, h) => [x + s * u + k * v, y + h, z + k * u - s * v];
    const A = at(0, 0, 0), B = at(len * 0.5, w, rise), C = at(len, 0, rise * 0.8), D = at(len * 0.5, -w, rise);
    P.push(...A, ...B, ...C, ...A, ...C, ...D, ...A, ...C, ...B, ...A, ...D, ...C);
    for (let i = 0; i < 12; i++) N.push(0, 1, 0);
  }
  const g = new THREE.BufferGeometry(), n = P.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(n * 2).fill(0), 2));
  g.setIndex(Array.from({ length: n }, (_, i) => i));
  return paint(g, c);
};
const ball = (r, x, y, z, c, sy = 1, seg = 7) =>
  paint(new THREE.SphereGeometry(r, seg, 5).scale(1, sy, 1).translate(x, y, z), c);
const can = (r0, r1, h, x, y, z, c, seg = 10) =>
  paint(new THREE.CylinderGeometry(r1, r0, h, seg, 1).translate(x, y, z), c);
// двускатная крыша: два ската и доски торцов
const roof = (w, d, y, up, c, over = 0.25) => {
  const a = Math.atan2(up, w / 2), l = Math.hypot(w / 2, up) + over;
  return [-1, 1].map((s) =>
    box(l, 0.05, d + over * 2, 0, 0, 0, c).rotateZ(-s * a).translate(
      s * (w / 4 + Math.cos(a) * over * 0.5),
      y + up / 2 - Math.sin(a) * over * 0.5,
      0,
    )
  );
};
const ridge = (x, d, w = 0.5) =>
  // гряда: трапеция из двух скатов
  [-1, 1].map((s) => box(w * 0.62, 0.05, d, 0, 0, 0, SOIL).rotateZ(-s * 0.62).translate(x + s * w * 0.24, 0.05, 0));

const rows = (far, green) => {
  const r = dots(31), L = [box(4.5, 0.3, 8, 0, -0.14, 0, '#46362a')];
  for (let i = 0; i < 6; i++) L.push(...ridge(-1.9 + i * 0.76, 7.8));
  if (!green) return L;
  const A = [[], []];
  for (let i = 0; i < 6; i++) {
    for (let j = 0, n = far ? 9 : 15; j < n; j++) {
      const x = -1.9 + i * 0.76 + (r() - 0.5) * 0.1, z = -3.7 + (7.4 * j) / (n - 1), h = 0.2 + r() * 0.16;
      for (let k = 0, m = far ? 5 : 9; k < m; k++) {
        A[k % 2].push([x, 0.12, z, k * 2.4 + r(), 0.14 + r() * 0.12, h * (0.4 + (k % 4) * 0.25), 0.032 + r() * 0.022]);
      }
    }
  }
  return [...L, leaves(A[0], '#22351a'), leaves(A[1], '#30481f')];
};
const greens = (far, full) => {
  const r = dots(77), L = [], T = [];
  [-1.45, 0, 1.45].forEach((x, b) => {
    L.push(box(1.06, 0.34, 4.6, x, -0.05, 0, SOIL));
    for (const s of [-0.55, 0.55]) L.push(box(0.05, 0.3, 4.7, x + s, 0.02, 0, OLD));
    for (const s of [-2.33, 2.33]) L.push(box(1.1, 0.3, 0.05, x, 0.02, s, OLD));
    if (!full) return;
    for (let j = 0, n = b === 0 ? 8 : 14; j < n; j++) {
      for (const s of [-0.26, 0.26]) {
        const z = -2.05 + (4.1 * j) / (n - 1), X = x + s;
        if (!b) { // капуста
          L.push(ball(0.13 + r() * 0.03, X, 0.23, z, '#6d8a4c', 0.85, far ? 5 : 7));
          for (let k = 0; k < (far ? 3 : 6); k++) T.push([X, 0.13, z, k * 1.05, 0.26, 0.13, 0.11]);
        } else { // морковь и лук
          for (let k = 0; k < (far ? 2 : 5); k++) {
            T.push([X, 0.12, z, k * 2.4 + j, b === 1 ? 0.14 : 0.05, 0.2 + r() * 0.12, b === 1 ? 0.04 : 0.014]);
          }
        }
      }
    }
  });
  if (full) L.push(leaves(T, '#2f5022'));
  return L;
};

export const FARM = {
  potato: (far) => rows(far, true),
  soil: (far) => rows(far, false),
  greens: (far) => greens(far, true),
  greensw: (far) => greens(far, false),
  // теплица из поликарбоната: дуги, дверь в торце, внутри темнеет ботва
  hothouse: (far) => {
    const n = far ? 6 : 9,
      W = 1.5,
      H = 2.05,
      arc = (i, k = 1) => [Math.cos((i / n) * Math.PI) * W * k, Math.sin((i / n) * Math.PI) * H * k],
      L = [];
    for (let i = 0; i < n; i++) {
      const [ax, ay] = arc(i), [bx, by] = arc(i + 1), l = Math.hypot(bx - ax, by - ay);
      L.push(
        box(l + 0.02, 0.02, 6, 0, 0, 0, i % 2 ? '#8fa09d' : '#9aaaa6').rotateZ(Math.atan2(by - ay, bx - ax))
          .translate((ax + bx) / 2, (ay + by) / 2, 0),
      );
      for (const z of far ? [-3, 3] : [-3, -2, -1, 0, 1, 2, 3]) {
        const [x0, y0] = arc(i, 1.012), [x1, y1] = arc(i + 1, 1.012);
        L.push(rod([x0, y0, z], [x1, y1, z], 0.018, '#59615f', 0.018, 4));
      }
    }
    // торцы ступенями: столбики разной высоты
    for (const z of [-2.99, 2.99]) {
      for (let i = 0; i < 8; i++) {
        const x = -W + (i + 0.5) * (W / 4), h = H * Math.sqrt(1 - (x / W) ** 2);
        L.push(box(W / 4, h, 0.02, x, h / 2, z, i % 2 ? '#94a5a1' : '#a0b0ac'));
      }
    }
    L.push(
      box(0.86, 1.72, 0.03, 0, 0.88, 3.02, '#7f918d'),
      ...[-0.44, 0.44].map((x) => box(0.05, 1.8, 0.05, x, 0.9, 3.03, '#59615f')),
      ...[0.05, 0.9, 1.78].map((y) => box(0.9, 0.05, 0.05, 0, y, 3.03, '#59615f')),
      ...[-W, W].map((x) => box(0.12, 0.24, 6.1, x, 0.02, 0, OLD)),
      box(0.05, 0.12, 0.06, 0.32, 0.95, 3.06, '#2f3433'),
    );
    return L;
  },
  // сарай из досок, крыша в шифере, рядом с дверью прислонены лопата и грабли
  barn: (far) => {
    const r = dots(5),
      L = [box(3.9, 0.4, 2.9, 0, 0, 0, '#5a564e')],
      board = (l, x0, z0, turn) => {
        const n = Math.round(l / (far ? 0.5 : 0.24));
        for (let i = 0; i < n; i++) {
          const u = -l / 2 + ((i + 0.5) * l) / n, c = [PLANK, '#66594a', '#776a57', '#5f5547'][Math.floor(r() * 4)];
          const g = box(l / n - 0.012, 2.1, 0.04, u, 1.22, 0, c);
          L.push((turn ? g.rotateY(Math.PI / 2) : g).translate(x0, 0, z0));
        }
      };
    board(3.8, 0, 1.4);
    board(3.8, 0, -1.4);
    board(2.8, 1.9, 0, 1);
    board(2.8, -1.9, 0, 1);
    L.push(box(3.74, 2, 2.74, 0, 1.2, 0, '#1f1b17'));
    // фронтоны и крыша: конёк вдоль длинной стороны
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const w = 2.7 - i * 0.45;
        L.push(box(0.05, 0.16, w, s * 1.9, 2.34 + i * 0.15, 0, i % 2 ? '#66594a' : PLANK));
      }
    }
    L.push(...roof(2.9, 3.9, 2.27, 0.95, '#757a78').map((g) => g.rotateY(Math.PI / 2)));
    L.push(
      box(0.95, 1.85, 0.05, -0.7, 1.12, 1.44, '#4d4337'),
      ...[0.5, 1.75].map((y) => box(0.95, 0.11, 0.03, -0.7, y, 1.48, '#3f372d')),
      box(0.1, 1.5, 0.03, -0.7, 1.12, 1.48, '#3f372d', 0, 0, 0.6),
      box(0.09, 0.12, 0.05, -0.28, 1.15, 1.5, '#23262a'),
      box(0.5, 0.42, 0.05, 1, 1.5, 1.44, '#2c363b'),
      box(0.6, 0.05, 0.07, 1, 1.73, 1.45, '#c9c6ba'),
      box(0.6, 0.05, 0.07, 1, 1.27, 1.45, '#c9c6ba'),
      box(0.04, 0.46, 0.07, 1, 1.5, 1.455, '#c9c6ba'),
    );
    if (!far) {
      L.push(
        rod([0.15, 0.2, 1.72], [0.08, 1.6, 1.48], 0.017, '#a58a60', 0.017, 5),
        box(0.2, 0.28, 0.02, 0.16, 0.3, 1.71, IRON, -0.16),
        rod([0.42, 0.24, 1.7], [0.5, 1.7, 1.48], 0.015, '#9a7f58', 0.015, 5),
        box(0.36, 0.03, 0.03, 0.42, 0.25, 1.7, IRON),
      );
      for (let i = 0; i < 7; i++) L.push(box(0.012, 0.09, 0.012, 0.27 + i * 0.05, 0.2, 1.71, IRON));
    }
    return L;
  },
  // поленница под листом железа
  logs: (far) => {
    const r = dots(19), L = [], n = far ? 7 : 11, m = far ? 4 : 6, s = 2.6 / n;
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < n; i++) {
        const x = -1.3 + (i + 0.5 + (j % 2) * 0.35) * s,
          y = 0.12 + j * (1.25 / m),
          q = s * 0.46,
          z = (r() - 0.5) * 0.07;
        L.push(
          rod([x, y, z - 0.21], [x, y, z + 0.21], q, ['#8a6b45', '#6b5338', '#a3865c'][Math.floor(r() * 3)], q, 5),
        );
        L.push(
          rod([x, y, z + 0.205], [x, y, z + 0.218], q * 0.86, ['#c6a878', '#b89766'][Math.floor(r() * 2)], q * 0.86, 5),
        );
      }
    }
    L.push(
      ...[-1.42, 1.5].map((x) => box(0.07, 1.5, 0.07, x, 0.72, 0, OLD)),
      box(3.2, 0.03, 0.72, 0.04, 1.5, 0.02, '#7d8486', 0.08),
    );
    return L;
  },
  // колодец: сруб, домик, ворот с цепью и ведром
  well: (far) => {
    const L = [], S = 0.52;
    for (let i = 0; i < 6; i++) {
      const y = 0.08 + i * 0.15, e = i % 2 ? 0.07 : 0;
      for (const s of [-1, 1]) {
        L.push(
          rod([-S - 0.1, y + e, s * S], [S + 0.1, y + e, s * S], 0.075, i % 2 ? PLANK : '#7d6e59', 0.075, far ? 5 : 7),
          rod([s * S, y + 0.07 - e, -S - 0.1], [s * S, y + 0.07 - e, S + 0.1], 0.075, '#75674f', 0.075, far ? 5 : 7),
        );
      }
    }
    L.push(
      box(0.92, 0.02, 0.92, 0, 0.72, 0, '#0b0e10'),
      ...[-1, 1].map((s) => box(0.1, 1.9, 0.1, s * 0.62, 0.95, 0, OLD)),
      ...roof(1.5, 1.5, 1.82, 0.5, '#8a3e2f', 0.12).map((g) => g.rotateY(Math.PI / 2)),
      rod([-0.62, 1.42, 0], [0.62, 1.42, 0], 0.085, '#8b7859', 0.085, 8),
      rod([0.62, 1.42, 0], [0.86, 1.42, 0], 0.016, IRON, 0.016, 5),
      rod([0.86, 1.42, 0], [0.86, 1.14, 0.1], 0.016, IRON, 0.016, 5),
      rod([0.1, 1.36, 0.08], [0.1, 1.12, 0.3], 0.008, IRON, 0.008, 4),
      can(0.1, 0.135, 0.24, 0.1, 1.05, 0.42, '#9aa1a3', far ? 7 : 11),
      box(0.9, 0.06, 0.34, 0, 0.96, 0.62, PLANK),
    );
    return L;
  },
  // будочка в конце огорода, с сердечком
  privy: () => [
    box(1.1, 0.24, 1.1, 0, 0.02, 0, '#58544c'),
    box(1.0, 1.95, 1.0, 0, 1.05, 0, '#ffffff'),
    box(1.25, 0.05, 1.35, 0, 2.13, 0.03, '#6b7072', 0.13),
    box(0.7, 1.68, 0.04, 0, 1, 0.52, '#8b7a60'),
    ...[-0.18, 0, 0.18].map((x) => box(0.012, 1.68, 0.045, x, 1, 0.522, '#5d5140')),
    ...[0.42, 1.52].map((y) => box(0.7, 0.09, 0.05, 0, y, 0.53, '#6f6049')),
    box(0.07, 0.07, 0.05, -0.028, 1.71, 0.53, '#14110e', 0, 0, 0.785),
    box(0.07, 0.07, 0.05, 0.028, 1.71, 0.53, '#14110e', 0, 0, 0.785),
    box(0.075, 0.075, 0.05, 0, 1.68, 0.53, '#14110e', 0, 0, 0.785),
    box(0.04, 0.12, 0.05, 0.28, 1.02, 0.56, '#2d2a26'),
  ],
  kennel: () => [
    box(0.8, 0.66, 1, 0, 0.36, 0, '#ffffff'),
    ...roof(0.8, 1, 0.69, 0.3, '#6e3b2e', 0.12),
    ...[-1, 1].flatMap((s) =>
      [0, 1, 2].map((i) => box(0.6 - i * 0.2, 0.09, 0.03, 0, 0.74 + i * 0.09, s * 0.48, PLANK))
    ),
    box(0.36, 0.42, 0.03, 0, 0.3, 0.5, '#100d0b'),
    can(0.17, 0.14, 0.08, 0.62, 0.06, 0.7, '#8d9698'),
    can(0.12, 0.12, 0.01, 0.62, 0.09, 0.7, '#6b4a2f'),
  ],
  // стог на жердях
  hay: (far) => {
    const r = dots(3), L = [], n = far ? 8 : 13;
    const S = [[0, 1.25], [0.5, 1.5], [1.1, 1.42], [1.7, 1.05], [2.2, 0.55], [2.6, 0.08]];
    for (let i = 1; i < S.length; i++) {
      const [y0, a] = S[i - 1], [y1, b] = S[i];
      L.push(can(a, b, y1 - y0 + 0.02, 0, (y0 + y1) / 2, 0, i % 2 ? '#a08a4c' : '#93803f', n));
    }
    const T = [];
    for (let i = 0; i < (far ? 40 : 130); i++) {
      const k = r() * 0.92,
        y = k * 2.5,
        a = r() * 6.28,
        j = S.findIndex((q) => q[0] >= y) || 1,
        [y0, R0] = S[j - 1],
        [y1, R1] = S[j],
        R = R0 + ((R1 - R0) * (y - y0)) / (y1 - y0) - 0.04;
      T.push([Math.sin(a) * R, y, Math.cos(a) * R, a + (r() - 0.5), 0.2, -0.12, 0.02]);
    }
    L.push(leaves(T, '#b8a25f'), rod([0, 2.3, 0], [0.06, 3, 0.04], 0.03, OLD, 0.025, 5));
    for (const a of [0.4, 2.3, 4.4]) {
      L.push(
        rod(
          [Math.sin(a) * 1.62, 0, Math.cos(a) * 1.62],
          [Math.sin(a) * 0.3, 2.5, Math.cos(a) * 0.3],
          0.028,
          OLD,
          0.02,
          5,
        ),
      );
    }
    return L;
  },
  // пугало в старом пиджаке и ведре
  scare: () => [
    rod([0, -0.2, 0], [0, 1.95, 0], 0.032, OLD, 0.028, 5),
    rod([-0.72, 1.42, 0], [0.72, 1.46, 0], 0.026, OLD, 0.026, 5),
    box(0.5, 0.68, 0.2, 0, 1.16, 0, '#ffffff'),
    box(0.52, 0.2, 0.17, -0.44, 1.42, 0, '#ffffff', 0, 0, 0.05),
    box(0.52, 0.2, 0.17, 0.44, 1.44, 0, '#ffffff', 0, 0, 0.02),
    box(0.03, 0.6, 0.02, 0, 1.14, 0.105, '#1d1b19'),
    ball(0.15, 0, 1.76, 0, '#b9a67e', 1.12, 9),
    can(0.18, 0.13, 0.24, 0.02, 1.98, 0, '#8d9496'),
    ...[-0.055, 0.055].map((x) => ball(0.02, x, 1.79, 0.135, '#17130f', 1, 5)),
    box(0.1, 0.014, 0.02, 0, 1.7, 0.135, '#6b1f18'),
  ],
  // бочка с водой, лейка и вёдра у водостока
  tub: (far) => [
    can(0.29, 0.29, 0.86, 0, 0.43, 0, '#ffffff', far ? 8 : 14),
    ...[0.02, 0.3, 0.58, 0.85].map((y) => can(0.302, 0.302, 0.03, 0, y, 0, '#4b4f50', far ? 8 : 14)),
    can(0.265, 0.265, 0.01, 0, 0.83, 0, '#25343b', far ? 8 : 14),
    can(0.1, 0.135, 0.24, 0.55, 0.12, 0.12, '#9aa1a3'),
    can(0.12, 0.12, 0.24, 0.5, 0.12, -0.3, '#3f6b4e'),
    rod([0.6, 0.1, -0.34], [0.84, 0.3, -0.44], 0.02, '#3f6b4e', 0.016, 5),
  ],
};
export const FARM_COLD = { potato: 'soil', greens: 'greensw' };
export const FARM_NEAR = new Set(['potato', 'soil', 'greens', 'greensw', 'logs', 'tub', 'scare', 'kennel']);

const WALL = { // коробки, сквозь которые не пройти: полширины, полглубины, высота
  hothouse: [1.5, 3, 2],
  barn: [1.95, 1.45, 3],
  logs: [1.45, 0.25, 1.4],
  privy: [0.52, 0.52, 2.1],
};
const POST = { well: 0.72, kennel: 0.55, hay: 1.4, scare: 0.1, tub: 0.32 };
const PAINT = ['#8a7a5e', '#6f7f6a', '#7f8c94', '#94806a', '#a59a83'];

// houses: частные дома {p, x, z}; free(x, z) пусто; near(x, z) чей это двор; lie высота земли; road рядом проезд
export function placeFarm({ houses, add, pin, wall, free, lie, mark, road, near, tree }) {
  const spots = { dig: [], gate: [], hens: [], graze: [], bench: [], pigs: [] };
  // занятое место помним своими клетками, а не картой города: та на телефоне крупнее, и дворы вышли бы разными
  const taken = new Set(), cell = (x, z) => Math.round(x / 0.8) * 65536 + Math.round(z / 0.8);
  let made = 0;
  for (const h of houses) {
    if (h.p.some((q) => Math.hypot(q[0] - h.x, q[1] - h.z) > 13)) continue; // барак или контора
    let s = (Math.imul(Math.round(h.x * 4), 73856093) ^ Math.imul(Math.round(h.z * 4), 19349663)) | 0;
    const r = () => {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      pick = (L) => L[Math.floor(r() * L.length)];
    // рамка дома: длинная сторона и середина
    let e = null;
    h.p.forEach((a, i) => {
      const b = h.p[(i + 1) % h.p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!e || l > e.l) e = { l, u: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
    });
    // куда смотрит дом: на ближайшую улицу
    let front = null;
    for (const n of [e.u, [-e.u[1], e.u[0]], [-e.u[0], -e.u[1]], [e.u[1], -e.u[0]]]) {
      for (let d = 5; d < 46; d += 2) {
        if (!road(h.x + n[0] * d, h.z + n[1] * d)) continue;
        if (!front || d < front.d) front = { d, n };
        break;
      }
    }
    const N = front?.n || [-e.u[1], e.u[0]], T = [-N[1], N[0]];
    let ht = 0, hn = 0;
    for (const [x, z] of h.p) {
      ht = Math.max(ht, Math.abs((x - h.x) * T[0] + (z - h.z) * T[1]));
      hn = Math.max(hn, Math.abs((x - h.x) * N[0] + (z - h.z) * N[1]));
    }
    const at = (t, n) => [h.x + T[0] * t + N[0] * n, h.z + T[1] * t + N[1] * n];
    // место a×b (полразмеры вдоль улицы и вглубь) свободно, ровное и во дворе этого же дома
    const fits = (t, n, a, b, slope) => {
      const kt = Math.max(1, Math.ceil(a / 0.9)), kn = Math.max(1, Math.ceil(b / 0.9));
      let lo = 1e9, hi = -1e9;
      for (let i = -kt; i <= kt; i++) {
        for (let j = -kn; j <= kn; j++) {
          const [x, z] = at(t + (a * i) / kt, n + (b * j) / kn);
          if (!free(x, z) || taken.has(cell(x, z)) || near(x, z) !== h) return false;
          const y = lie(x, z);
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
      }
      return hi - lo < slope;
    };
    // t0..t1 вдоль улицы, n0..n1 вглубь: пробуем несколько мест и берём первое, что подошло
    const place = (kind, a, b, [t0, t1, n0, n1], { turn = 1, color = '#e9e6dc', slope = 0.4, tries = 12 } = {}) => {
      for (let i = 0; i < tries; i++) {
        const t = t0 + (t1 - t0) * r(), n = n0 + (n1 - n0) * r();
        if (!fits(t, n, a + 0.35, b + 0.35, slope)) continue;
        const [x, z] = at(t, n), [nx, nz] = [N[0] * turn, N[1] * turn];
        add(kind, x, z, nx, nz, 1, color);
        const q = (u, v) => [x + nz * u + nx * v, z - nx * u + nz * v];
        for (let u = -a; u <= a + 0.4; u += 0.4) {
          for (let v = -b; v <= b + 0.4; v += 0.4) {
            const g = at(t + u, n + v);
            mark(...g);
            taken.add(cell(...g));
          }
        }
        if (POST[kind]) pin(x, z, POST[kind]);
        if (WALL[kind]) {
          const [A, B, H] = WALL[kind], C = [q(-A, -B), q(A, -B), q(A, B), q(-A, B)];
          C.forEach((c, k) => wall(...c, ...C[(k + 1) % 4], H));
        }
        made++;
        return { x, z, q, nx, nz };
      }
      return null;
    };
    const back = [-ht - 6, ht + 6, -hn - 20, -hn - 3], side = [-ht - 8, ht + 8, -hn - 5, hn];
    const field = r() < 0.86 && place('potato', 2.25, 4, back, { slope: 0.7 });
    if (field) {
      const k = r() < 0.5 ? -1 : 1, [x, z] = field.q(k * 2.6, r() * 6 - 3);
      spots.dig.push({ x, z, a: Math.atan2(field.nz * -k, -field.nx * -k) });
      if (r() < 0.16) { // пугало прямо в картошке
        const [u, v] = field.q(0.38, -1.5);
        add('scare', u, v, field.nx, field.nz, 1, pick(['#3f4656', '#5a4a3a', '#6b3f3a', '#4a5a48']));
        pin(u, v, 0.1);
      }
    }
    if (field && r() < 0.4) place('potato', 2.25, 4, back, { slope: 0.7 });
    if (r() < 0.72) place('greens', 2.1, 2.4, back, { slope: 0.5 });
    if (r() < 0.78) place('barn', 2, 1.5, r() < 0.5 ? side : back, { slope: 0.6 });
    if (r() < 0.46) place('hothouse', 1.6, 3.1, back);
    if (r() < 0.45) place('logs', 1.6, 0.4, side, { turn: r() < 0.5 ? 1 : -1 });
    if (r() < 0.5) place('privy', 0.6, 0.6, [-ht - 7, ht + 7, -hn - 21, -hn - 8], { color: pick(PAINT) });
    if (r() < 0.2) place('well', 0.8, 0.8, [-ht - 4, ht + 4, hn + 2.4, hn + 7]);
    if (r() < 0.34) place('kennel', 0.6, 0.7, [-ht - 3, ht + 3, -hn - 5, hn + 5], { color: pick(PAINT) });
    if (r() < 0.4) place('tub', 0.7, 0.5, side, { color: pick(['#3f5f7f', '#4a6a4e', '#7a4a3a', '#8a8f90']) });
    if (r() < 0.12) place('hay', 1.5, 1.5, [-ht - 8, ht + 8, -hn - 24, -hn - 8], { slope: 0.8 });
    if (r() < 0.42) {
      const b = place('seat', 0.8, 0.4, [-ht, ht, hn + 2.4, hn + 5], {
        color: pick(['#6b7f5a', '#7a5a3a', '#4f6f8a']),
      });
      if (b) spots.bench.push({ x: b.x, z: b.z, a: Math.atan2(N[0], N[1]), t: T });
    }
    // луг за огородом: сюда выводят корову
    if (r() < 0.3) {
      const [x, z] = at((r() * 2 - 1) * (ht + 6), -hn - 23 - r() * 8);
      if (
        [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([u, v]) =>
          free(x + u, z + v) && !taken.has(cell(x + u, z + v))
        )
      ) {
        spots.graze.push({ x, z });
      }
    }
    // двор у крыльца: сюда выходят куры и хозяева
    for (let i = 0; i < 5; i++) {
      const [x, z] = at((r() * 2 - 1) * (ht + 3), hn + 2.6 + r() * 3);
      if (!free(x, z) || near(x, z) !== h) continue;
      (i % 2 ? spots.gate : spots.hens).push({ x, z, a: Math.atan2(N[0], N[1]) });
      if (i > 2) break;
    }
    // яблони за домом
    for (let i = 0, n = Math.floor(r() * 4); i < n; i++) {
      const [x, z] = at((r() * 2 - 1) * (ht + 8), -hn - 3 - r() * 16);
      if (free(x, z) && near(x, z) === h) tree(x, z, 0.8 + r() * 0.35);
    }
  }
  return { spots, made };
}
