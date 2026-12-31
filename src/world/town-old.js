// Старая улица в центре Гомеля: у каждого дома свой фасад, рядом сквер с фонтаном.
// Стены идём по контуру дома, поэтому окна, пилястры и карниз встают на настоящие места.
import * as THREE from 'three';
import { inside } from './collision.js';
import { LAMPS } from './daytime.js';
import { K, makeSite } from './town-kit.js';

// [точка внутри контура, верх крыши, цвет обломков, что строим]
export const OLD = [
  [6156, -642, 11.3, '#b9bdc6', 'merchant'],
  [6182, -680, 12.6, '#dda545', 'yellow'],
  [6208, -712, 13.4, '#a79f92', 'grey'],
  [6112, -642, 10.4, '#dfc07a', 'yard10'],
  [6066, -588, 11.6, '#dcc3b8', 'college'],
  [6050, -581, 9.7, '#dd9a43', 'orange'],
  [6020, -567, 14.2, '#dfccc2', 'pink'],
  [6026, -520, 15, '#b79a78', 'duma'],
  [6120, -560, 14.2, '#e4bd97', 'peach'],
  [6150, -605, 5.3, '#e8e5dc', 'low'],
  [6166, -627, 13.6, '#ded6be', 'cream'],
  [6070, -777, 25, '#e4d6a6', 'tall'],
];
// где не сажаем деревья: фонтан, ступени, вход
export const OLD_OPEN = [[6058, -547, 10], [6160, -716, 13], [6170, -711, 7], [6121, -652, 6]].concat(
  Array.from({ length: 13 }, (_, i) => [5992 + i * 7.6, -545.5 - i * 3.35, 6]),
);
// молодые деревца на газоне у бордюра, ели в сквере
export const OLD_TREES = [
  [6140.9, -637.3, 0.4],
  [6149.0, -649.0, 0.36],
  [6163.4, -668.3, 0.62],
  [6168.6, -675.7, 0.6],
  [6173.8, -683.1, 0.58],
  [6186.7, -702.0, 0.42],
  [6191.9, -709.0, 0.36],
  [6197.1, -716.2, 0.4],
  [6202.3, -723.4, 0.36],
].map(([x, z, s]) => [x, z, 'maple', s, true]).concat([
  [6143, -712, 'spruce', 0.9],
  [6149, -729, 'spruce', 0.75],
  [6135, -690, 'linden', 1.15],
  [6124, -684, 'linden', 1.1],
  [6140, -699, 'linden', 1.05],
]);

const WHITE = '#efece5', RED = '#7b2f2a', PAVE = '#8f8c88';

// ── дом по контуру ──
function shell(E, h, far = 520) {
  const c = [h.x, h.z], s = makeSite(E, c, [1, 0], far), R = h.p.map((p) => [p[0] - c[0], p[1] - c[1]]);
  const n = R.length, area = R.reduce((q, p, i) => q + p[0] * R[(i + 1) % n][1] - R[(i + 1) % n][0] * p[1], 0);
  const sg = area > 0 ? 1 : -1, near = E.city.B.filter((b) => b !== h && Math.hypot(b.x - h.x, b.z - h.z) < 90);
  const W = R.map((p, i) => {
    const q = R[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6;
    const u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], out = [sg * u[1], -sg * u[0]];
    const yaw = Math.atan2(-u[1], u[0]), turn = Math.atan2(out[0], out[1]);
    const at = (t, d = 0) => [p[0] + u[0] * t + out[0] * d, p[1] + u[1] * t + out[1] * d];
    const m = at(l / 2, 0.8), next = near.find((b) => inside(m[0] + c[0], m[1] + c[1], b.p)); // к стене прижат сосед
    const e = {
      i,
      l,
      at,
      yaw,
      turn,
      next: next ? next.top : 0,
      deg: ((Math.atan2(out[0], -out[1]) * 180) / Math.PI + 360) % 360,
      bar(a, b, y0, y1, d0, d1, color, kind = 0) { // брус вдоль стены: от a до b, от стены на d0..d1
        const [x, z] = at((a + b) / 2, (d0 + d1) / 2);
        s.box(b - a, y1 - y0, d1 - d0, x, (y0 + y1) / 2, z, color, kind, yaw);
      },
      pic(name, t, y, w, hh, d = 0.05, o = {}) {
        const [x, z] = at(t, d);
        s.pic(name, x, y, z, w, hh, 0, { turn, ...o });
      },
      tri(t, w, y, k, d, color) { // треугольный верх: над окном или над всем входом
        const P = (a, yy, dd) => {
          const [x, z] = at(a, dd);
          return [x, yy, z];
        };
        const A = [t - w / 2, t + w / 2], F = (dd) => [P(A[0], y, dd), P(A[1], y, dd), P(t, y + k, dd)];
        s.faces([F(d)], color);
        for (const a of A) s.faces([[P(a, y, 0), P(a, y, d), P(t, y + k, d), P(t, y + k, 0)]], color);
        s.faces([[P(A[0], y, 0), P(A[1], y, 0), P(A[1], y, d), P(A[0], y, d)]], color);
      },
    };
    return e;
  });
  // углы: контур, сдвинутый внутрь
  const inset = (d) =>
    R.map((p, i) => {
      const a = W[(i + n - 1) % n], b = W[i], x = a.at(a.l, -d), y = b.at(0, -d), z = [x[0] + y[0], x[1] + y[1]];
      return [z[0] / 2, z[1] / 2, p];
    });
  const cap = (ring, y, color, kind) => {
    const T = THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), []);
    s.faces(T.map((t) => t.map((i) => [ring[i][0], y, ring[i][1]])), color, kind);
  };
  return {
    s,
    W,
    // стены полосами: [низ, верх, цвет, фактура]
    walls(list) {
      for (const e of W) {
        const P = (t, y) => {
          const [x, z] = e.at(t, 0);
          return [x, y, z];
        };
        for (const [a, b, color, kind = 0] of list) {
          if (b <= e.next - 1.2) continue; // за соседней стеной не видно
          s.faces([[P(0, a), P(e.l, a), P(e.l, b), P(0, b)]], color, kind);
        }
      }
    },
    belt(y0, y1, d, color, kind = 0, on = () => true) { // пояс вокруг дома
      for (const e of W) if (e.l > 0.5 && e.next < y0 && on(e)) e.bar(-d, e.l + d, y0, y1, -0.05, d, color, kind);
    },
    roof(H, up, color, kind = K.seam, over = 0.55, d = 2.6, edge = '#d9d5ca') { // низкая крыша: скат от карниза и плоский верх
      const A = inset(-over), B = inset(d);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        s.faces(
          [[[A[i][0], H, A[i][1]], [A[j][0], H, A[j][1]], [B[j][0], H + up, B[j][1]], [B[i][0], H + up, B[i][1]]]],
          color,
          kind,
        );
        s.faces([[[A[i][0], H - 0.04, A[i][1]], [A[j][0], H - 0.04, A[j][1]], [R[j][0], H - 0.04, R[j][1]], [
          R[i][0],
          H - 0.04,
          R[i][1],
        ]]], edge);
        if (W[i].l > 1.5) W[i].bar(-over, W[i].l + over, H - 0.14, H + 0.05, over - 0.08, over + 0.04, color);
      }
      cap(B, H + up, color, kind);
    },
    // труба по углу
    pipe(e, t, H, color, d = 0.14) {
      const [x, z] = e.at(t, d), [i, j] = e.at(t, d + 0.35);
      s.rod([x, 0.25, z], [x, H - 0.5, z], 0.065, color, 0.065, 6);
      s.rod([x, 0.25, z], [i, 0.1, j], 0.065, color, 0.065, 6);
      s.rod([x, H - 0.5, z], [i, H - 0.1, j], 0.07, color, 0.1, 6);
    },
  };
}
// Окно w × h, центр t, y. tone красит раму, case это наличник: ширина и цвет
function win(e, t, y, w, h, { tone = '#fff', m = 0.16, color = WHITE, sill = true, head = '', d = 0.09 } = {}) {
  e.pic('flat2', t, y - 0.02 * h, w / 0.516, h / 0.625, 0.03, { tone });
  if (m) {
    for (const k of [-1, 1]) {
      const a = t + k * (w / 2 + m / 2);
      e.bar(a - m / 2, a + m / 2, y - h / 2, y + h / 2, 0, d, color);
    }
    e.bar(t - w / 2 - m, t + w / 2 + m, y + h / 2, y + h / 2 + m, 0, d, color);
  }
  if (sill) e.bar(t - w / 2 - m - 0.06, t + w / 2 + m + 0.06, y - h / 2 - 0.12, y - h / 2, 0, d + 0.09, color);
  const top = y + h / 2 + m, W = w / 2 + m;
  if (head === 'flat' || head === 'tri') {
    e.bar(t - W - 0.05, t + W + 0.05, top, top + 0.26, 0, d + 0.02, color);
    e.bar(t - W - 0.2, t + W + 0.2, top + 0.26, top + 0.38, 0, d + 0.2, color);
  }
  if (head === 'tri') e.tri(t, 2 * W + 0.4, top + 0.38, 0.42, d + 0.18, color);
  if (head === 'key') { // замковый камень веером
    for (const [k, a] of [[0, 0.62], [-1, 0.46], [1, 0.46]]) {
      const q = t + k * w * 0.36;
      e.bar(q - w * 0.17, q + w * 0.17, y + h / 2 - 0.02, y + h / 2 + a, 0, d + (k ? 0.03 : 0.1), color);
    }
  }
}
// n окон вдоль стены от a до b: f(середина, номер)
const bays = (e, step, f, a = 0, b = e.l) => {
  const n = Math.max(1, Math.round((b - a) / step)), w = (b - a) / n;
  for (let i = 0; i < n; i++) f(a + (i + 0.5) * w, i, n, w);
};
const seen = (e, y) => e.l > 2.4 && e.next < y; // стена на виду
const street = (e, deg, d = 25) => Math.abs(((e.deg - deg + 540) % 360) - 180) < d;
const dentils = (e, y, h, d, color, step = 0.62) =>
  bays(e, step, (t, i, n, w) => e.bar(t - w * 0.27, t + w * 0.27, y, y + h, 0, d, color));
function sheetSign(e, t, y, w, h, bg) { // доска над входом без надписи, светится по краю
  e.bar(t - w / 2, t + w / 2, y - h / 2, y + h / 2, 0, 0.16, bg);
  e.bar(t - w / 2 + 0.1, t + w / 2 - 0.1, y - 0.05, y + 0.05, 0.16, 0.19, '#e9dfc4');
}

const BUILD = {
  // дом купца: снизу кремовый кирпич, сверху сиреневый, парные окна под плоскими арками
  merchant(E, h) {
    const A = shell(E, h), { s, W } = A, H = 10.2, LOW = '#e2d3aa', UP = '#b4b3ba', DARK = '#6a665f';
    A.walls([[-1.5, 0.95, RED], [0.95, 4.9, LOW, K.brick], [4.9, H, UP, K.brick]]);
    A.belt(0.85, 0.98, 0.12, '#8c3a34');
    A.belt(4.75, 5, 0.16, WHITE);
    A.belt(H - 0.75, H - 0.35, 0.2, WHITE);
    A.belt(H - 0.35, H, 0.45, WHITE);
    for (const e of W) {
      if (!seen(e, 5)) continue;
      const front = street(e, 306) || street(e, 216);
      dentils(e, H - 0.62, 0.2, 0.32, '#d9d5cb', 0.5);
      if (!front) {
        bays(e, 3.4, (t) => {
          win(e, t, 2.9, 1, 1.7, { tone: '#8d8a84', m: 0.1, color: LOW });
          win(e, t, 7.2, 1, 1.9, { tone: '#8d8a84', m: 0.1, color: '#c9c8cd' });
        });
        continue;
      }
      const main = street(e, 306);
      bays(e, main ? 3.65 : 3.9, (t, i, n, w) => {
        const blind = main && i === n - 1, two = !(main && i === 2);
        // верх: пара окон, над ней плоская арка с узором, под ней полка и зубчики
        for (const k of two ? [-0.66, 0.66] : [0]) {
          if (blind) e.bar(t + k - 0.55, t + k + 0.55, 6.1, 8.3, 0, 0.03, '#a6a5ae', K.brick);
          else win(e, t + k, 7.2, two ? 1.02 : 1.2, 2.2, { tone: DARK, m: 0, sill: false });
        }
        e.bar(t - w * 0.42, t + w * 0.42, 5.72, 6.02, 0, 0.17, WHITE);
        for (const k of [-1, 1]) e.bar(t + k * w * 0.42 - 0.09, t + k * w * 0.42 + 0.09, 5.5, 6.02, 0, 0.2, WHITE);
        for (let q = -5; q < 5; q++) {
          const a = t + (q + 0.5) * w * 0.082;
          e.bar(a - 0.07, a + 0.07, 5.2, 5.36, 0, 0.07, DARK);
        }
        for (let q = 0; q < 7; q++) { // арка из семи камней
          const g = Math.PI * (0.16 + 0.68 * (q / 6)), x = Math.cos(g) * w * 0.44, y = 7.75 + Math.sin(g) * 1.35;
          e.bar(t + x - 0.23, t + x + 0.23, y - 0.14, y + 0.14, 0, 0.14, WHITE);
        }
        e.bar(t - w * 0.24, t + w * 0.24, 8.62, 8.78, 0, 0.08, DARK);
        // низ
        const door = main && (i === n - 2 || i === 1);
        if (door) {
          e.pic('door', t, 2.35, 2.3, 4.2, 0.06, { tone: '#a59a90' });
          e.bar(t - 1.35, t + 1.35, -0.3, 0.2, 0, 0.9, '#77736d');
          if (i === n - 2) {
            const [x, z] = e.at(t + 1.7, 0.75);
            s.rod([x, 3.55, z], [x, 3.55, z + 0.01], 0.5, '#1b1c1e', 0.5, 14);
            const [a, b] = e.at(t + 1.7, 0.1);
            s.rod([a, 4.02, b], [x, 4.02, z], 0.03, '#1b1c1e', 0.03, 5);
          }
        } else {
          for (const k of two ? [-0.62, 0.62] : [0]) {
            if (blind) e.bar(t + k - 0.5, t + k + 0.5, 1.9, 4, 0, 0.03, '#cfc4a0', K.brick);
            else win(e, t + k, 2.95, 0.95, 2.1, { tone: '#e9e6dc', m: 0, sill: false });
          }
          e.bar(t - w * 0.4, t + w * 0.4, 1.72, 1.88, 0, 0.1, WHITE);
          e.bar(t - w * 0.4, t + w * 0.4, 4.05, 4.2, 0, 0.09, WHITE);
          e.bar(t - 0.5, t + 0.5, 0.95, 1.5, 0, 0.06, RED);
        }
      });
      for (const t of [0.25, e.l - 0.25]) { // угловые тумбы на крыше
        e.bar(t - 0.45, t + 0.45, H, H + 1.05, -0.6, 0.35, UP, K.brick);
        e.bar(t - 0.55, t + 0.55, H + 1.05, H + 1.2, -0.7, 0.45, WHITE);
        A.pipe(e, t < 1 ? 0.12 : e.l - 0.12, H, '#9aa0a8');
      }
      for (let t = 0.6; t < e.l; t += 0.9) { // решётка по краю крыши
        const [x, z] = e.at(t, -0.2);
        s.rod([x, H, z], [x, H + 0.75, z], 0.014, '#5f666c', 0.014, 4);
      }
      for (const y of [H + 0.45, H + 0.75]) e.bar(0.5, e.l - 0.5, y, y + 0.03, -0.215, -0.185, '#5f666c');
    }
    A.roof(H, 1.1, '#54575c');
    s.done();
  },
  // длинный жёлтый дом
  yellow(E, h) {
    const A = shell(E, h), { s, W } = A, H = 11.5, Y = '#e0a647';
    A.walls([[-1.5, 1.1, '#77787c'], [1.1, H, Y]]);
    A.belt(4.35, 4.5, 0.12, '#efe6cf');
    A.belt(4.5, 4.62, 0.2, '#f4f0e4');
    A.belt(H - 0.7, H - 0.3, 0.18, '#efe9dc');
    A.belt(H - 0.3, H, 0.42, WHITE);
    for (const e of W) {
      if (!seen(e, 4)) continue;
      const main = street(e, 305);
      bays(e, 2.95, (t, i, n) => {
        const door = main && i === n - 3;
        if (door) {
          e.pic('door', t, 1.9, 1.9, 3.4, 0.06, { tone: '#b7a998' });
          e.bar(t - 1.2, t + 1.2, 3.75, 3.92, 0, 1.15, '#5a5d60');
          e.bar(t - 1.2, t + 1.2, -0.3, 0.2, 0, 1, '#77736d');
        } else {
          win(e, t, 2.75, 1.25, 1.95, { m: 0.13 });
          e.bar(t - 0.86, t + 0.86, 3.86, 4, 0, 0.17, '#e9e5da');
        }
        win(e, t, 6.45, 1.15, 1.7, { m: 0.08 });
        win(e, t, 9.55, 1.15, 1.8, { m: 0.08 });
      });
      if (e.l > 20) { for (const k of [0.02, 0.34, 0.67, 0.98]) A.pipe(e, e.l * k, H, '#a9abad'); }
      if (main) { // буквы на стене нечитаемые: видно, что вывеска, а чья, неважно
        for (let i = 0; i < 9; i++) {
          e.bar(e.l * 0.72 + i * 0.48, e.l * 0.72 + i * 0.48 + 0.34, 8.05, 8.55, 0, 0.12, '#f6edc9');
        }
      }
    }
    A.roof(H, 1.1, '#5d6064');
    s.done();
  },
  // серый дом: руст внизу, белые пилястры на два этажа, посередине фронтон
  grey(E, h) {
    const A = shell(E, h), { s, W } = A, H = 12.2, G = '#a89f92', D = '#5b5a5b', P = '#eceae6';
    A.walls([[-1.5, 0.55, '#4f4f51', K.pebble], [0.55, 4, D], [4, H, G]]);
    A.belt(4, 4.35, 0.2, P);
    A.belt(4.35, 4.45, 0.3, '#54565a');
    A.belt(H - 1.35, H - 0.55, 0.16, '#dcd9d2');
    A.belt(H - 0.55, H - 0.1, 0.34, P);
    A.belt(H - 0.1, H, 0.5, '#5d6165');
    for (const e of W) {
      if (!seen(e, 4)) continue;
      for (let y = 0.95; y < 4; y += 0.42) e.bar(0, e.l, y, y + 0.045, 0, 0.012, '#3f3f41'); // швы камня
      for (let j = 0; j < 8; j++) {
        for (let t = 0.4 + (j % 2) * 0.5; t < e.l; t += 1) {
          e.bar(t, t + 0.04, 0.58 + j * 0.42, 0.95 + j * 0.42, 0, 0.012, '#3f3f41');
        }
      }
      const main = street(e, 305), mid = main ? [e.l * 0.38, e.l * 0.62] : [-9, -9];
      bays(e, 2.75, (t, i, n, w) => {
        const inMid = t > mid[0] && t < mid[1], d = inMid ? 0.3 : 0, door = main && i === (n >> 1);
        if (door) {
          e.bar(t - 1.15, t + 1.15, 0.2, 3.5, 0, 0.42, '#3c3f43');
          e.pic('flat2', t, 1.55, 3.1, 4.2, 0.45, { tone: '#6a6e74' });
          e.bar(t - 1.6, t + 1.6, -0.3, 0.2, 0, 1.6, '#8a8782');
        } else win(e, t, 2.2, 1.05, 1.25, { tone: '#565b62', m: 0.08, color: '#4a4c50' });
        for (const y of [6, 9]) win(e, t, y, 1.25, 1.95, { tone: '#565b62', m: 0.07, color: '#54575b', d: 0.07 + d });
        if (inMid) e.pic('attic', t, 7.5, 0.7, 0.7, 0.34, { tone: '#fff' });
        const a = t - w / 2;
        e.bar(a - 0.3, a + 0.3, 4.4, H - 1.35, 0, 0.17 + d, P);
        e.bar(a - 0.38, a + 0.38, H - 1.7, H - 1.35, 0, 0.26 + d, P);
      });
      e.bar(e.l - 0.55, e.l, 4.4, H - 1.35, 0, 0.18, P);
      e.bar(0, 0.55, 4.4, H - 1.35, 0, 0.18, P);
      for (const t of [0.7, e.l - 0.7, ...(main ? [mid[0] - 0.5, mid[1] + 0.5] : [])]) A.pipe(e, t, H, '#33383d', 0.28);
      if (main) {
        const t = (mid[0] + mid[1]) / 2, w = mid[1] - mid[0] + 1.6;
        e.bar(t - w / 2, t + w / 2, H - 0.55, H + 0.1, 0, 0.6, P);
        e.tri(t, w, H + 0.1, 1.9, 0.5, G);
        e.tri(t, w + 0.5, H + 0.42, 1.95, 0.42, P);
        e.pic('wreath', t, H + 0.95, 1.1, 1.1, 0.62);
      }
    }
    A.roof(H, 1.2, '#565a5e');
    s.done();
  },
  // двухэтажный дом у сквера: колонны, балясины под окнами, фронтон во весь вход
  yard10(E, h) {
    const A = shell(E, h), { s, W } = A, H = 9.2, Y = '#e3c98e', LOW = '#dfb262';
    A.walls([[-1.5, 0.9, '#6f7177'], [0.9, 4.5, LOW], [4.5, H, Y]]);
    A.belt(0.82, 0.95, 0.12, '#8b8d92');
    A.belt(4.4, 4.75, 0.3, WHITE);
    A.belt(4.75, 5.05, 0.12, '#f0e2b9');
    A.belt(H - 0.6, H - 0.3, 0.22, WHITE);
    A.belt(H - 0.3, H, 0.5, WHITE);
    for (const e of W) {
      if (!seen(e, 4)) continue;
      for (const y of [1.5, 2.1, 2.7, 3.3, 3.9]) e.bar(0, e.l, y, y + 0.04, 0, 0.012, '#c99c50'); // руст
      dentils(e, H - 0.5, 0.18, 0.36, '#dcd7ca', 0.55);
      const main = street(e, 126) && e.l > 20;
      bays(e, main ? 2.85 : 2.95, (t, i, n, w) => {
        const door = main && i === n >> 1, tri = (i + (n >> 1)) % 2 === 0;
        if (door) {
          e.bar(t - 0.95, t + 0.95, 3.1, 3.9, 0, 0.5, '#6f2430');
          e.pic('flat2', t, 1.6, 3, 3.9, 0.08, { tone: '#7a5238' });
          e.bar(t - 1.3, t + 1.3, -0.3, 0.3, 0, 1.1, '#85878b');
          for (const k of [-1.75, 1.75]) { // туи в белых кадках
            const [x, z] = e.at(t + k, 1.25);
            s.box(0.85, 0.8, 0.85, x, 0.4, z, '#e2dcd6', 0, e.yaw);
            s.lathe(x, 0.78, z, [[0.36, 0], [0.4, 0.35], [0.24, 1.2], [0.02, 2.05]], '#2f4a26', K.leaf, 9);
            s.post(x, z, 0.5);
          }
        } else win(e, t, 2.45, 1.05, 1.75, { m: 0.12, head: 'key' });
        win(e, t, 6.65, 1, 1.95, { m: 0.2, head: tri ? 'tri' : 'flat' });
        if (tri) e.pic('balusters', t, 5.2, 1.3, 0.56, 0.16);
        else e.bar(t - 0.6, t + 0.6, 5, 5.42, 0.1, 0.14, '#e0b45e');
        if (!main) return;
        for (const a of i === n - 1 ? [t - w / 2, t + w / 2] : [t - w / 2]) { // полуколонны
          const [x, z] = e.at(Math.min(e.l - 0.35, Math.max(0.35, a)), 0.2);
          s.rod([x, 0.75, z], [x, 4.05, z], 0.4, WHITE, 0.34, 12);
          s.box(1, 0.16, 0.9, x, 4.14, z, WHITE, 0, e.yaw);
          s.box(1.15, 0.2, 1, x, 4.32, z, WHITE, 0, e.yaw);
        }
      });
      if (main) {
        const t = e.l / 2;
        e.tri(t, 19, H, 3.1, 0.3, Y);
        for (const k of [-1, 1]) { // белые скаты фронтона
          const a = e.at(t + k * 9.9, 0.3), b = e.at(t, 0.3), l = Math.hypot(9.9, 3.25), q = Math.atan2(3.25, 9.9) * -k;
          const g = new THREE.BoxGeometry(l, 0.34, 0.7).rotateZ(q).rotateY(e.yaw);
          s.add(g.translate((a[0] + b[0]) / 2, H + 1.72, (a[1] + b[1]) / 2), WHITE);
        }
        e.pic('wreath', t, H + 1.25, 1.3, 1.3, 0.36, { tone: '#8f8778' });
        const f = e.at(t, -7);
        s.faces(
          [[
            ...[-9.6, 0].map((k) => {
              const p = e.at(t + k, 0.6);
              return [p[0], k ? H : H + 3.4, p[1]];
            }),
            [f[0], H + 3.4, f[1]],
          ], [
            ...[9.6, 0].map((k) => {
              const p = e.at(t + k, 0.6);
              return [p[0], k ? H : H + 3.4, p[1]];
            }),
            [f[0], H + 3.4, f[1]],
          ]],
          '#7a3230',
          K.seam,
        );
      }
    }
    A.roof(H, 1.2, '#8a3a34');
    s.done();
  },
  // колледж: розовый камень, портик с двумя круглыми и двумя квадратными колоннами
  college(E, h) {
    const A = shell(E, h, 620), { s, W } = A, H = 10.4, Q = '#dcc4b9';
    A.walls([[-1.5, 0.9, '#7a2a28'], [0.9, H - 1.5, Q], [H - 1.5, H, WHITE]]);
    A.belt(0.8, 0.95, 0.12, '#8b3531');
    A.belt(H - 1.55, H - 1.4, 0.14, '#dad5cb');
    A.belt(H - 0.35, H, 0.6, WHITE);
    for (const e of W) {
      if (!seen(e, 4)) continue;
      for (let y = 1.5; y < H - 1.6; y += 0.62) e.bar(0, e.l, y, y + 0.03, 0, 0.01, '#c2a79c');
      const main = street(e, 158) && e.l > 18, show = main || (e.i >= 5 && e.i <= 9);
      if (show) {
        bays(e, 1.5, (t) => e.pic('wreath', t, H - 0.9, 0.74, 0.74, 0.05));
        dentils(e, H - 0.5, 0.15, 0.5, '#dad5cb', 0.9);
      }
      if (!main) {
        bays(e, 3.3, (t) => {
          win(e, t, 2.7, 1.15, 1.9, { m: 0.1 });
          win(e, t, 6.5, 1.15, 2, { m: 0.1 });
        });
        continue;
      }
      // вход посередине, по два окна с боков
      const m = e.l / 2;
      for (const k of [-1, 1]) {
        for (const q of [6, 8.2]) {
          win(e, m + k * q, 2.35, 1.05, 1.9, { m: 0 });
          win(e, m + k * q, 4.3, 1.05, 0.95, { m: 0, head: 'key', sill: false });
          win(e, m + k * q, 7.05, 1.1, 2.6, { m: 0.06 });
        }
        const [x, z] = e.at(m + k * 4.5, 0.85), [a, b] = e.at(m + k * 2, 0.85); // колонны
        s.rod([x, 0.8, z], [x, H - 1.75, z], 0.56, WHITE, 0.48, 16);
        s.box(1.4, 0.3, 1.4, x, H - 1.65, z, WHITE, 0, e.yaw);
        s.box(1.3, H - 2.4, 0.9, a, 0.8 + (H - 2.4) / 2, b, WHITE, 0, e.yaw);
        e.pic('wreath', m + k * 2, 6.6, 1, 1.25, 1.32, { tone: '#d8d3c8' });
        for (const q of [x, a]) s.post(q, q === x ? z : b, 0.7);
        win(e, m + k * 3.25, 7.05, 0.95, 2.3, { m: 0.05 });
        win(e, m + k * 3.25, 3, 0.95, 2.2, { m: 0.05 });
        const [f, g] = e.at(m + k * 1.15, 1.7); // фонари у двери
        s.box(0.24, 0.4, 0.24, f, 2.9, g, '#fff1cf', K.glow, e.yaw);
        s.box(0.3, 0.08, 0.3, f, 3.14, g, '#1c1d1f', 0, e.yaw);
        e.bar(m + k * 3.25 - 2.2, m + k * 3.25 + 2.2, -0.5, 0.8, 0, 1.6, '#7a2a28');
      }
      e.pic('door', m, 2.3, 2.5, 4.2, 0.07);
      win(e, m, 7.05, 1.2, 2.3, { m: 0.08 });
      for (let i = 0; i < 3; i++) e.bar(m - 1.4, m + 1.4, -0.3, 0.12 + i * 0.14, 0, 1.9 - i * 0.34, '#8d8882');
      e.bar(m - 5.4, m + 5.4, H - 1.5, H - 0.35, 0, 1.55, WHITE);
      for (let q = -4.5; q <= 4.6; q += 1.5) e.pic('wreath', m + q, H - 0.92, 0.74, 0.74, 1.6);
      e.bar(m - 5.8, m + 5.8, H - 0.35, H, 0, 1.95, WHITE);
      e.tri(m, 11.4, H, 2.2, 1.75, WHITE);
      e.pic('wreath', m, H + 0.85, 1.25, 1.25, 1.82, { tone: '#cfc9bd' });
      for (const k of [-1, 1]) {
        const p = [m + k * 6, H + 0.05], q = [m, H + 2.35];
        const P = (v, d) => {
          const [x, z] = e.at(v[0], d);
          return [x, v[1], z];
        };
        s.faces([[P(p, -3), P(p, 2.05), P(q, 2.05), P(q, -3)]], '#8c2434', K.seam);
      }
      e.bar(m - 5, m + 5, H, H + 3.4, -9, -3, Q); // высокая часть за фронтоном
      e.bar(m - 5.3, m + 5.3, H + 3.4, H + 3.7, -9.3, -2.7, '#7a2a28');
      A.pipe(e, m - 5.9, H, '#e6e2da');
      A.pipe(e, m + 5.9, H, '#e6e2da');
    }
    A.roof(H, 1.2, '#8c3230');
    s.done();
  },
  // оранжевый дом с белыми пилястрами
  orange(E, h) {
    const A = shell(E, h), { s, W } = A, H = 8.6, O = '#d98f35', LOW = '#dc9f5e';
    A.walls([[-1.5, 0.45, '#6d3038'], [0.45, 4.2, LOW], [4.2, H, O]]);
    A.belt(4.05, 4.2, 0.2, '#d9d5cb');
    A.belt(4.2, 4.45, 0.12, WHITE);
    A.belt(H - 0.85, H - 0.3, 0.16, WHITE);
    A.belt(H - 0.3, H, 0.4, WHITE);
    for (const e of W) {
      if (!seen(e, 4)) continue;
      const main = street(e, 155);
      if (!main) {
        bays(e, 3.4, (t) => (win(e, t, 2.3, 1, 1.8), win(e, t, 6.1, 1, 1.9)));
        continue;
      }
      const L = [[2.4, 2], [5.75, 1], [8.75, 1], [12, 2]]; // пара, окно, окно, пара
      for (const [t, two] of L) {
        for (const k of two > 1 ? [-0.62, 0.62] : [0]) {
          win(e, t + k, 2.2, 0.98, 1.95, { m: 0.14 });
          win(e, t + k, 6, 0.98, 2, { m: 0.14 });
        }
        const w = two > 1 ? 1.45 : 0.85;
        e.bar(t - w, t + w, 7.2, 7.5, 0, 0.05, '#b5651f');
        e.bar(t - w - 0.12, t + w + 0.12, 7.5, 7.62, 0, 0.2, WHITE);
      }
      for (const t of [0.35, 4.25, 7.25, 10.2, e.l - 0.35]) {
        e.bar(t - 0.34, t + 0.34, 4.45, H - 0.85, 0, 0.13, WHITE);
        for (let y = 0.5; y < 4; y += 0.44) e.bar(t - 0.34, t + 0.34, y, y + 0.38, 0, 0.14, WHITE);
      }
      for (const t of [0.02, e.l - 0.02]) A.pipe(e, t, H, '#a1303a');
      e.bar(e.l - 6.4, e.l - 0.4, -0.3, 0.62, 1.1, 1.55, '#7c3440'); // низкая стенка, на ней сидят
      e.bar(e.l - 6.5, e.l - 0.3, 0.62, 0.7, 1.04, 1.61, '#5c5a5c');
      const [a, b] = [e.at(e.l - 6.4, 1.32), e.at(e.l - 0.4, 1.32)];
      s.wall(a[0], a[1], b[0], b[1], 0.7);
      e.bar(e.l - 6, e.l - 0.6, 3.72, 3.76, 0.05, 1.5, '#a9c3c0'); // стеклянный козырёк
      e.pic('lantern', 1.5, 0.35, 1.1, 0.5, 0.06, { tone: '#6b2a30', lit: 9 });
    }
    A.roof(H, 1.1, '#7a2f36');
    s.done();
  },
  // жилой дом: светло-розовый, бордовые балконы, торец из жёлтого кирпича
  pink(E, h) {
    const A = shell(E, h), { s, W } = A, H = 13, F = 3, U = 1.15;
    A.walls([[-1.5, U, '#8a2f2b'], [U, H, '#e3cfc6']]);
    A.belt(U - 0.1, U + 0.06, 0.1, '#9a3a34');
    A.belt(H - 0.4, H, 0.4, '#d8cdc4');
    for (const e of W) {
      if (!seen(e, 11)) continue;
      const main = street(e, 157), side = e.l < 14;
      if (side) {
        e.bar(0.02, e.l - 0.02, U + 0.06, H - 0.4, 0, 0.012, '#cbb588', K.brick);
        for (let k = 1; k < 4; k++) e.bar(0, e.l, U + k * F - 0.2, U + k * F - 0.05, 0, 0.08, '#e2dccb');
      }
      bays(e, side ? 5.4 : 2.9, (t, i) => {
        for (let k = 0; k < 4; k++) {
          const y = U + k * F + 1.45, loggia = !side && k && i % 4 === 1;
          if (!loggia) {
            win(e, t, y, i % 4 === 2 ? 1.6 : 1.25, 1.45, { m: 0.05 });
            continue;
          }
          e.pic('flat2', t - 0.35, y - 0.3, 2.3, 3.2, 0.04);
          e.bar(t - 1.35, t + 1.35, y - 1.45, y - 1.3, 0, 1.05, '#c9bfb7');
          const glass = (i * 3 + k * 5) % 7 < 3, c = '#7c2f35';
          for (const [a, b, d0, d1] of [[-1.35, 1.35, 1, 1.05], [-1.35, -1.3, 0, 1.05], [1.3, 1.35, 0, 1.05]]) {
            e.bar(t + a, t + b, y - 1.3, y - 0.3, d0, d1, c, K.sheet);
          }
          if (glass) {
            e.pic('hatch', t - 0.68, y + 0.4, 1.4, 1.4, 1.04);
            e.pic('hatch', t + 0.68, y + 0.4, 1.4, 1.4, 1.04);
            e.bar(t - 1.35, t + 1.35, y + 1.05, y + 1.15, 0, 1.08, '#d9d5cd');
          }
        }
      });
      if (main) sheetSign(e, e.l * 0.32, 3.95, 4.2, 0.6, '#3a4148');
      A.pipe(e, 0.2, H, side ? '#b9bcc0' : '#8c4a46');
      A.pipe(e, e.l - 0.2, H, side ? '#b9bcc0' : '#8c4a46');
    }
    A.roof(H, 1.2, '#5a5b5e', K.seam, 0.7);
    s.done();
  },
  // бывшая дума: кирпич и белые рустованные пилястры, внизу арочные витрины
  duma(E, h) {
    const A = shell(E, h, 620), { s, W } = A, H = 13.8, B = '#b08f6b', P = '#e6e2da';
    A.walls([[-1.5, 1.1, '#d9d5cc'], [1.1, H, B, K.brick]]);
    A.belt(1, 1.2, 0.2, P);
    A.belt(5, 5.3, 0.3, P);
    A.belt(4.6, 5, 0.12, P);
    A.belt(9.1, 9.35, 0.18, P);
    A.belt(H - 1.1, H - 0.4, 0.2, P);
    A.belt(H - 0.4, H, 0.55, P);
    for (const e of W) {
      if (!seen(e, 5)) continue;
      const front = street(e, 337) || street(e, 246, 12), step = front ? 5.6 : 4.4;
      if (front) dentils(e, 4.72, 0.2, 0.24, '#cfcabf', 0.44), dentils(e, H - 0.75, 0.3, 0.42, '#cfcabf', 0.7);
      bays(e, step, (t, i, n, w) => {
        if (!front) {
          for (const y of [2.8, 7, 11]) {
            for (const k of [-0.85, 0.85]) win(e, t + k, y, 1, 1.9, { tone: '#ddd8cc', m: 0.1, color: P });
          }
          return;
        }
        const door = i === n - 2 && e.l > 30;
        if (door) {
          e.pic('door', t, 2.3, 2.6, 4.4, 0.08);
          e.bar(t - 1.9, t + 1.9, 4.5, 4.72, 0, 1.5, P);
          e.bar(t - 1.6, t + 1.6, -0.3, 0.24, 0, 1.2, '#8d8982');
        } else { // большая белая арка, в ней два окна
          e.bar(t - 2, t + 2, 1.2, 3.9, 0, 0.06, P);
          e.bar(t - 1.55, t + 1.55, 3.9, 4.35, 0, 0.06, P);
          for (const k of [-0.85, 0.85]) e.pic('arch', t + k, 2.75, 1.65, 3, 0.1);
          e.bar(t - 0.14, t + 0.14, 1.3, 4, 0, 0.2, P);
        }
        for (const [y, hh, head] of [[7.1, 2.3, i % 2 ? 'tri' : 'flat'], [11.1, 1.9, '']]) {
          for (const k of [-0.72, 0.72]) {
            win(e, t + k, y, 1.02, hh, { tone: '#d9d4c9', m: 0.1, color: P, d: 0.12, sill: false });
          }
          e.bar(t - 1.5, t + 1.5, y - hh / 2 - 0.2, y - hh / 2, 0, 0.24, P);
          if (head) {
            e.bar(t - 1.55, t + 1.55, y + hh / 2 + 0.1, y + hh / 2 + 0.34, 0, 0.18, P);
            e.bar(t - 1.7, t + 1.7, y + hh / 2 + 0.34, y + hh / 2 + 0.46, 0, 0.32, P);
          }
          if (head === 'tri') e.tri(t, 3.3, y + hh / 2 + 0.46, 0.5, 0.26, P);
        }
        for (let q = -4; q < 4; q++) e.bar(t + (q + 0.2) * 0.36, t + (q + 0.75) * 0.36, 9.4, 9.75, 0, 0.12, P);
        for (const a of i === n - 1 ? [t - w / 2, t + w / 2] : [t - w / 2]) {
          const c = Math.min(e.l - 0.45, Math.max(0.45, a));
          for (let y = 1.2; y < H - 1.2; y += 0.6) e.bar(c - 0.45, c + 0.45, y, y + 0.52, 0, 0.24, P);
          e.bar(c - 0.36, c + 0.36, 1.2, H - 1.1, 0, 0.17, '#cfcac0');
        }
      });
      if (front) { for (let t = 5.6; t < e.l - 3; t += 11.2) A.pipe(e, t + 0.62, H, '#7f97a3', 0.3); }
    }
    A.roof(H, 1.2, '#66696c');
    s.done();
  },
  // большой персиковый дом с портиком, перед ним чёрная ограда
  peach(E, h) {
    const A = shell(E, h, 620), { s, W } = A, H = 13, LOW = '#e2ad79', UP = '#ead0bd', D = '#6a4c40';
    A.walls([[-1.5, 0.95, '#93302c'], [0.95, 4.4, LOW], [4.4, H, UP]]);
    A.belt(0.85, 1, 0.12, '#a33c36');
    A.belt(4.4, 4.6, 0.2, WHITE);
    A.belt(4.6, 5.3, 0.1, '#efe2d5');
    A.belt(H - 0.8, H - 0.4, 0.2, WHITE);
    A.belt(H - 0.4, H, 0.6, WHITE);
    for (const e of W) {
      if (!seen(e, 5)) continue;
      const front = street(e, 250, 14) || street(e, 305), porch = e.i === 2;
      for (let y = 1.6; y < 4.3; y += 0.56) e.bar(0, e.l, y, y + 0.045, 0, 0.012, '#c08a58');
      if (front) dentils(e, H - 0.62, 0.22, 0.46, '#dcd6cc', 0.62);
      bays(e, front ? 2.85 : 3.3, (t, i, n) => {
        const big = i % 2 === 0, door = porch && (i === n >> 1 || i === (n >> 1) - 1);
        if (door) {
          e.pic('door', t, 2.35, 2.1, 3.9, 0.06);
          e.pic('tall', t, 7.2, 2, 3.4, 0.05);
        } else {
          win(e, t, 2.75, 1.15, 1.95, { tone: D, m: 0, sill: false, head: front ? 'key' : '' });
          win(e, t, 6.85, 1.15, 2, { tone: D, m: big && front ? 0.24 : 0.04, head: big && front ? 'flat' : '' });
          if (big && front) e.pic('balusters', t, 5, 1.35, 0.6, 0.12);
        }
        win(e, t, 10.4, 1.1, 1.6, { tone: D, m: front ? 0.12 : 0.04 });
      });
      if (front) { for (let t = 0.2; t <= e.l; t += e.l - 0.4) A.pipe(e, t, H, '#e6e2da'); }
      if (!porch) continue;
      const m = e.l / 2; // портик: шесть белых колонн, над ними тяжёлый верх
      for (const k of [-6.6, -4, -1.4, 1.4, 4, 6.6]) {
        const [x, z] = e.at(m + k, 2.2);
        s.box(1.25, 1, 1.25, x, 0.5, z, '#d9d3c9', 0, e.yaw);
        s.rod([x, 1, z], [x, H - 1.1, z], 0.5, WHITE, 0.42, 14);
        s.box(1.2, 0.35, 1.2, x, H - 1, z, WHITE, 0, e.yaw);
        s.post(x, z, 0.7);
      }
      e.bar(0, e.l, -0.5, 0.35, 0, 3, '#b8b1a6');
      e.bar(0.6, e.l - 0.6, -0.5, 0.18, 3, 3.5, '#a59e93');
      e.bar(0, e.l, H - 0.85, H + 0.5, 0, 2.95, WHITE);
      e.bar(-0.3, e.l + 0.3, H + 0.5, H + 0.75, -0.2, 3.3, WHITE);
      e.bar(0.4, e.l - 0.4, H + 0.75, H + 2.4, 0, 2.6, UP);
      e.bar(0.2, e.l - 0.2, H + 2.4, H + 2.65, -0.2, 2.8, WHITE);
      e.pic('wreath', m, H + 1.6, 1.5, 1.5, 2.66, { tone: '#d8d2c6' });
    }
    for (const i of [0, 4]) { // ограда вдоль аллеи: столбы и дуги
      const e = W[i], C = '#1f2124';
      bays(e, 2.6, (t, k, n, w) => {
        const [x, z] = e.at(t - w / 2, 2.7);
        s.rod([x, -0.4, z], [x, 2, z], 0.055, C, 0.055, 6);
        s.ball(x, 2.05, z, 0.08, C);
        e.pic('fence', t, 0.95, w - 0.1, 1.5, 2.7, { nx: 2, tone: C });
        for (let q = 0; q < 6; q++) {
          const a = -0.5 + q / 6, y = (v) => 1.72 + Math.cos(v * Math.PI) * 0.42;
          const [x0, z0] = e.at(t + a * w, 2.7), [x1, z1] = e.at(t + (a + 1 / 6) * w, 2.7);
          s.rod([x0, y(a), z0], [x1, y(a + 1 / 6), z1], 0.024, C, 0.024, 4);
          s.rod([x0, 1.6, z0], [x0, y(a) + 0.1, z0], 0.014, C, 0.014, 4);
        }
      });
      const [a, b] = [e.at(0, 2.7), e.at(e.l, 2.7)];
      s.wall(a[0], a[1], b[0], b[1], 2);
    }
    A.roof(H, 1.2, '#6b6e70');
    s.done();
  },
  // белый одноэтажный дом под красной крышей
  low(E, h) {
    const A = shell(E, h), { s, W } = A, H = 3.9;
    A.walls([[-1.5, 0.6, '#8b8880'], [0.6, H, '#e9e6de']]);
    A.belt(H - 0.3, H, 0.24, '#8c2a28');
    for (const e of W) {
      if (!seen(e, 1)) continue;
      bays(e, 3.6, (t, i, n) => {
        if (e.l > 30 && i % 5 === 2 && i < n - 1) {
          e.pic('plank', t, 1.35, 1.5, 2.5, 0.05, { tone: '#b9a58e' });
          e.bar(t - 0.9, t + 0.9, 2.7, 2.8, 0, 0.9, '#8c2a28', K.seam);
        } else win(e, t, 2.15, 1.2, 1.35, { m: 0.05 });
      });
    }
    const [x, z] = W[0].at(2.2, 0.9); // тарелка на углу
    s.lathe(x, 2.8, z, [[0.02, 0], [0.3, 0.05], [0.5, 0.17]], '#b9bcbd', 0, 14);
    A.roof(H, 1.4, '#a5322e', K.seam, 0.8, 3.2, '#8c2a28');
    s.done();
  },
  // сталинка за домом купца
  cream(E, h) {
    const A = shell(E, h), { s, W } = A, H = 12.4;
    A.walls([[-1.5, 0.9, '#8a7f72'], [0.9, H, '#e0d6b8']]);
    A.belt(3.9, 4.05, 0.12, WHITE);
    A.belt(H - 0.4, H, 0.45, WHITE);
    for (const e of W) {
      if (!seen(e, 9)) continue;
      const main = street(e, 217);
      bays(e, 3, (t, i, n) => {
        for (let k = 0; k < 4; k++) {
          const y = 2.4 + k * 2.95;
          if (main && k === 0 && i === n >> 1) {
            e.pic('plank', t, 1.4, 1.7, 2.8, 0.05, { tone: '#a88f76' });
            e.bar(t - 1.1, t + 1.1, 2.95, 3.08, 0, 1.1, '#6d6a66');
            continue;
          }
          win(e, t, y, 1.2, 1.6, { m: 0.1 });
          if (main && k && i % 3 === 1) { // балкон с белыми балясинами
            e.bar(t - 1.2, t + 1.2, y - 1.3, y - 1.15, 0, 0.95, WHITE);
            e.pic('balusters', t, y - 0.7, 2.4, 0.9, 0.93);
            e.bar(t - 1.22, t - 1.12, y - 1.2, y - 0.25, 0, 0.95, WHITE);
            e.bar(t + 1.12, t + 1.22, y - 1.2, y - 0.25, 0, 0.95, WHITE);
          }
        }
      });
    }
    A.roof(H, 1.2, '#6a4038');
    s.done();
  },
  // семь этажей через сквер: светлые стены, кирпичные вставки между окнами
  tall(E, h) {
    const A = shell(E, h, 900), { s, W } = A, F = 3.35, U = 0.9, H = U + 7 * F + 0.4;
    A.walls([[-1.5, U, '#6d6862'], [U, H, '#e6d9ab']]);
    A.belt(H - 0.5, H, 0.35, '#efe7cd');
    for (const e of W) {
      if (!seen(e, 9)) continue;
      const long = e.l > 30;
      bays(e, long ? 3.1 : 4.4, (t, i, n, w) => {
        for (let k = 0; k < 7; k++) {
          const y = U + k * F + 1.8;
          e.pic('flat2', t, y, 2.9, 2.9, 0.05);
          if (long && k) e.bar(t - 0.8, t + 0.8, y - 2.3, y - 1.05, 0, 0.05, '#a2503a', K.brick);
        }
        if (long) e.bar(t - w / 2 - 0.22, t - w / 2 + 0.22, U, H - 0.5, 0, 0.2, '#efe3bb');
      });
      if (!long || !street(e, 157)) continue;
      const m = e.l / 2;
      e.pic('shop', m, 1.9, 7, 3, 0.1, { nx: 3 });
      e.bar(m - 4.5, m + 4.5, 3.7, 4, 0, 3, '#dcd2ae');
      for (const k of [-4, 4]) {
        const [x, z] = e.at(m + k, 2.7);
        s.box(0.45, 4, 0.45, x, 1.7, z, '#e6d9ab', 0, e.yaw);
        s.post(x, z, 0.35);
      }
    }
    A.roof(H, 0.7, '#77756f', K.pebble, 0.35, 1.2);
    s.done();
  },
};

// ── тротуар: серая плитка, на ней красно-белые квадраты ──
const WALKS = [ // [ломаная по середине, ширина]
  [[[6140.6, -633.2], [6152.6, -650.4]], 3.2],
  [[[6167.4, -667.6], [6183.9, -690.9], [6188, -699.1], [6212, -732]], 3.2],
  [[[5994, -545.4], [6034, -562.9]], 4.5],
  [[[6050, -570.2], [6078.4, -582.4]], 4.5],
];
function pavement(E) {
  for (const [P, w] of WALKS) {
    const c = P[P.length >> 1], s = makeSite(E, c, [1, 0], 150);
    const line = [];
    let sum = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1],
        b = P[i],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      line.push({ a, u, l, s: sum });
      sum += l;
    }
    const at = (t, o, y) => {
      const q = line.find((e) => t <= e.s + e.l) || line.at(-1), k = t - q.s;
      return [q.a[0] + q.u[0] * k - q.u[1] * o - c[0], y, q.a[1] + q.u[1] * k + q.u[0] * o - c[1]];
    };
    const strip = (t0, t1, o0, o1, y, color, kind = 0) => {
      const n = Math.max(1, Math.ceil((t1 - t0) / 1.5)), m = Math.max(1, Math.ceil((o1 - o0) / 1.7)), F = [];
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < m; j++) {
          const a = t0 + ((t1 - t0) * i) / n, b = t0 + ((t1 - t0) * (i + 1)) / n;
          const c = o0 + ((o1 - o0) * j) / m, d = o0 + ((o1 - o0) * (j + 1)) / m;
          F.push([at(a, c, y), at(a, d, y), at(b, d, y), at(b, c, y)]);
        }
      }
      s.faces(F, color, kind);
    };
    for (const q of line) {
      strip(q.s, q.s + q.l - 0.001, -w / 2, w / 2, 0.05, PAVE, K.paving);
      for (const e of [-1, 1]) {
        strip(q.s, q.s + q.l - 0.001, e * (w / 2 - 0.42) - 0.06, e * (w / 2 - 0.42) + 0.06, 0.062, '#8c5049');
      }
    }
    // квадрат в квадрате
    const ring = (t, o, r, col, b = 0.11) => {
      strip(t - r, t + r, o - r, o - r + b, 0.066, col);
      strip(t - r, t + r, o + r - b, o + r, 0.066, col);
      strip(t - r, t - r + b, o - r, o + r, 0.066, col);
      strip(t + r - b, t + r, o - r, o + r, 0.066, col);
    };
    const C = ['#8f4c45', '#cfc7bd'],
      small = (t, o) => (ring(t, o, 0.42, C[0]), ring(t, o, 0.3, C[1]), ring(t, o, 0.12, C[1]));
    for (let t = 1.6, i = 0; t < sum - 1.2; i++) {
      if (i % 4 === 0) { // крест из пяти
        for (const [a, b] of [[0, 0], [-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) small(t + a, b);
        t += 2.2;
      } else if (i % 4 === 2) {
        ring(t, 0, 0.95, C[0]), ring(t, 0, 0.8, C[1]), ring(t, 0, 0.52, C[0]), ring(t, 0, 0.38, C[1]);
        t += 1.9;
      } else small(t, 0), t += 1.7;
    }
    for (const o of s.done()) o.castShadow = false;
  }
  // брусчатка на западном конце
  const B = [[5997, -538.8], [6039, -557], [6046, -560], [6086, -577.2]], c = B[1], s = makeSite(E, c, [1, 0], 260);
  for (let i = 1; i < B.length; i++) {
    const a = B[i - 1], b = B[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    const p = (t, k) => [a[0] + (b[0] - a[0]) * t + n[0] * k - c[0], 0.1, a[1] + (b[1] - a[1]) * t + n[1] * k - c[1]];
    const F = [], N = Math.ceil(l / 1.7);
    for (let j = 0; j < N; j++) {
      for (let k = 0; k < 4; k++) {
        const x = -3.42 + k * 1.85, t = j / N, q = (j + 1) / N;
        F.push([p(t, x), p(t, x + 1.85), p(q, x + 1.85), p(q, x)]);
      }
    }
    s.faces(F, '#74767b', K.road);
  }
  for (const o of s.done()) o.castShadow = false;
}

// ── сквер: фонтан, ступени, белые шары на столбах ──
function square(E) {
  const c = [6160, -716], s = makeSite(E, c, [0.583, -0.812], 260), G = '#8d5f54', r = s.r; // +z смотрит на улицу
  const disc = (R, y, color, kind = 0) =>
    s.add(new THREE.CylinderGeometry(R, R, 0.04, 40).translate(0, y, 0), color, kind);
  disc(9.2, 0.03, '#9b7f76', K.paving);
  s.add(new THREE.CylinderGeometry(6, 6.1, 0.62, 40, 1, true).translate(0, 0.27, 0), G, K.seam);
  s.add(new THREE.CylinderGeometry(5.45, 5.45, 0.5, 40, 1, true).translate(0, 0.3, 0), '#77858a');
  s.add(new THREE.RingGeometry(5.42, 6.15, 40).rotateX(-Math.PI / 2).translate(0, 0.585, 0), '#a98378');
  disc(5.45, 0.36, '#5d8794');
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6, b = a + Math.PI / 6;
    s.wall(Math.cos(a) * 6, Math.sin(a) * 6, Math.cos(b) * 6, Math.sin(b) * 6, 0.6);
  }
  // каменная фигура: три плиты веером держат кольцо
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62;
    s.box(0.34, 3.1, 0.95, x, 1.75, z, '#8b8983', K.pebble, -a);
    s.box(0.44, 0.35, 1.15, x, 3.3, z, '#9c9a94', K.pebble, -a);
  }
  s.add(new THREE.TorusGeometry(0.75, 0.14, 8, 20).translate(0, 4.1, 0), '#8b8983', K.pebble);
  s.ball(0, 4.1, 0, 0.42, '#a4a29b', K.pebble);
  s.rod([0, 0.3, 0], [0, 0.75, 0], 1.7, '#77746e', 1.4, 14);
  for (let i = 0; i < 16; i++) { // струи внутрь
    const a = (i * Math.PI) / 8,
      P = (k) => [Math.cos(a) * (4.4 - k * 2.4), 0.4 + k * (1 - k) * 6.4, Math.sin(a) * (4.4 - k * 2.4)];
    for (let k = 0; k < 5; k++) {
      s.rod(P(k / 5), P((k + 1) / 5), 0.035 + k * 0.01, '#dfeaf0', 0.045 + k * 0.01, 4, K.jet);
    }
  }
  // широкие ступени к стоянке
  for (let i = 0; i < 3; i++) s.slab(-6.5, 6.5, -0.4, 0.05 + i * 0.03, 9.3 - i * 0.45, 9.8 - i * 0.45, '#b9b1a4');
  const lamp = (x, z, two) => {
    const C = '#d9dad8', h = 3.6;
    s.rod([x, -0.3, z], [x, h, z], 0.07, '#8f9496', 0.05, 7);
    for (const e of two ? [-0.36, 0.36] : [0]) s.ball(x + e, h + 0.18, z, 0.23, '#f6f5ef', K.glow);
    if (two) s.rod([x - 0.36, h, z], [x + 0.36, h, z], 0.035, C, 0.035, 5);
    s.post(x, z, 0.12);
    LAMPS.push([...s.W(x, z), h + 0.2, 1]);
  };
  for (const [x, z, t] of [[-10, 7, 0], [10, 7, 0], [-10, -7, 0], [10, -7, 0], [-30, 9, 0], [-52, 9, 1], [-74, 9, 1]]) {
    lamp(x, z, t);
  }
  for (const a of [0.5, 1.6, 2.7, 3.9, 5.1]) { // скамьи вокруг
    const x = Math.cos(a) * 8.6, z = Math.sin(a) * 8.6, b = Math.atan2(-x, -z), co = Math.cos(b), si = Math.sin(b);
    if (z > 6) continue;
    for (const v of [-0.14, 0.04, 0.22]) s.box(1.8, 0.05, 0.14, x + v * si, 0.47, z + v * co, '#7a5638', 0, b);
    for (const y of [0.66, 0.84]) s.box(1.8, 0.12, 0.04, x - 0.26 * si, y, z - 0.26 * co, '#7a5638', 0, b);
    for (const u of [-0.75, 0.75]) s.box(0.07, 0.85, 0.5, x + u * co, 0.42, z - u * si, '#2c2e30', 0, b);
    s.post(x, z, 0.75);
  }
  // розовый бортик у входа в сквер, за ним стриженые кусты и туи
  for (const [a, b] of [[-88, -79], [-72, -58]]) {
    s.slab(a, b, -0.4, 0.62, 9.2, 9.55, '#e9d3cd');
    s.slab(a - 0.06, b + 0.06, 0.62, 0.7, 9.14, 9.61, '#f0ebe6');
    s.wall(a, 9.4, b, 9.4, 0.7);
    s.slab(a + 0.4, b - 0.4, -0.3, 0.85, 7.1, 8.5, '#3f5f2c', K.leaf);
  }
  for (let i = 0; i < 3; i++) s.slab(-78.6, -72.4, -0.4, 0.05 + i * 0.03, 8.9 - i * 0.45, 9.4 - i * 0.45, '#c2b7a8');
  for (const [x, z, k] of [[-69, 5.6, 1], [-65.5, 6, 0.8], [-61, 5.4, 1.1], [-85, 5.6, 0.9]]) {
    s.lathe(x, 0, z, [[0.5 * k, 0], [0.66 * k, 0.5 * k], [0.4 * k, 1.9 * k], [0.03, 3 * k]], '#31502a', K.leaf, 10);
    s.post(x, z, 0.5 * k);
  }
  for (const x of [-80, -71]) { // вазы с цветами
    s.lathe(x, 0.7, 9.4, [[0.18, 0], [0.12, 0.14], [0.42, 0.4], [0.46, 0.5]], '#ded8ce', 0, 12);
    for (let i = 0; i < 9; i++) {
      const a = r() * 6.28, q = r() * 0.36;
      s.ball(
        x + Math.cos(a) * q,
        1.24 + r() * 0.1,
        9.4 + Math.sin(a) * q,
        0.11,
        ['#d8453f', '#e88a3a', '#f2ead8'][i % 3],
        K.leaf,
      );
    }
  }
  s.done();
}

export const OLD_BUILD = BUILD;
export function oldStreet(E) {
  pavement(E);
  square(E);
}
