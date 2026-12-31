// Двор бревенчатого дома: мощёный заезд, пруд с водопадом и мостиком, кострище, беседка, бассейн, гамак.
import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { merge } from '../core/utils.js';
import { reach } from '../render/geometry.js';
import { LAMPS } from './daytime.js';
import { K, makeSite } from './town-kit.js';
import { AXIS, DRIVE, FENCE, HOME, PATH, PEN, POND, PUDDLE } from './village-plot.js';

const STONE = ['#8d8b86', '#7c7b78', '#a19c93', '#6f706f'], DARK = '#33373b', LINEN = '#d9d6cc';
const oval = (q, k, n = 26) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 6.2832, u = Math.cos(a) * q.a * k, v = Math.sin(a) * q.b * k;
    return [q.x + u * Math.cos(q.turn) - v * Math.sin(q.turn), q.z + u * Math.sin(q.turn) + v * Math.cos(q.turn)];
  });

export function plotYard(E) {
  const { scene, T } = E, D = 9, c = [HOME[0] - D, HOME[1] - D], s = makeSite(E, c, [1, 0], 260), r = s.r;
  const X = (x) => x + D, pick = (L) => L[Math.floor(r() * L.length)];
  // дальше координаты от середины дома, X() переводит в оси площадки
  const bx = (w, h, d, x, y, z, col, k = 0, ry = 0, rx = 0, rz = 0) =>
    s.box(w, h, d, X(x), y, X(z), col, k, ry, rx, rz);
  const rod = (p, q, R, col, R1 = R, seg = 6, k = 0) =>
    s.rod([X(p[0]), p[1], X(p[2])], [X(q[0]), q[1], X(q[2])], R, col, R1, seg, k);
  const ball = (x, y, z, R, col, k = 0, f = 1) => s.ball(X(x), y, X(z), R, col, k, f);
  const wall = (a, b, h, low = -1) => (s.wall(X(a[0]), X(a[1]), X(b[0]), X(b[1]), h, low).cam = false);
  const post = (x, z, R) => s.post(X(x), X(z), R);
  // мощение: режем многоугольник на клетки, чтобы оно ложилось по земле
  const pave = (P, y, col, kind) => {
    const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), G = 1.5, list = [];
    for (let x = Math.min(...xs); x < Math.max(...xs); x += G) {
      for (let z = Math.min(...zs); z < Math.max(...zs); z += G) {
        let Q = P;
        for (const [i, v, e] of [[0, x, 1], [0, x + G, -1], [1, z, 1], [1, z + G, -1]]) {
          const O = [];
          Q.forEach((a, n) => {
            const b = Q[(n + 1) % Q.length], ia = (a[i] - v) * e >= 0, ib = (b[i] - v) * e >= 0;
            if (ia) O.push(a);
            if (ia !== ib) {
              const t = (v - a[i]) / (b[i] - a[i]);
              O.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
            }
          });
          Q = O;
          if (Q.length < 3) break;
        }
        if (Q.length > 2) list.push(Q.map((p) => [X(p[0]), y, X(p[1])]).reverse());
      }
    }
    if (list.length) s.faces(list, col, kind);
  };
  pave(DRIVE, 0.05, '#8f8d88', K.paving);
  for (let i = 0; i < DRIVE.length; i++) { // бордюр
    const a = DRIVE[i], b = DRIVE[(i + 1) % DRIVE.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (i === 0 || i === 4) continue;
    bx(l, 0.1, 0.08, (a[0] + b[0]) / 2, 0.04, (a[1] + b[1]) / 2, '#a5a39c', 0, -Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  // каменные плиты через лужайку
  for (let i = 1; i < PATH.length; i++) {
    const a = PATH[i - 1], b = PATH[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 0.78);
    for (let k = 0; k < n; k++) {
      const t = k / n;
      bx(
        0.5 + r() * 0.12,
        0.07,
        0.62,
        a[0] + (b[0] - a[0]) * t + r() * 0.1,
        0.03,
        a[1] + (b[1] - a[1]) * t,
        pick(STONE),
        0,
        -Math.atan2(b[1] - a[1], b[0] - a[0]) + r() * 0.2,
      );
    }
  }
  // забор: бетонные секции доской, столбы; у заезда ворота нараспашку
  const n = FENCE.length;
  for (let i = 0; i < n - 1; i++) {
    const a = FENCE[i],
      b = FENCE[i + 1],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      m = Math.max(1, Math.round(l / 2.1));
    const yaw = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let k = 0; k < m; k++) {
      const t = (k + 0.5) / m, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      bx(l / m, 1.7, 0.05, x, 0.8, z, k % 2 ? '#a19f98' : '#9a9891', K.plank, yaw);
      bx(l / m, 0.05, 0.09, x, 1.67, z, '#aeaca5', 0, yaw);
      const p = k / m;
      bx(0.16, 2.1, 0.16, a[0] + (b[0] - a[0]) * p, 0.75, a[1] + (b[1] - a[1]) * p, '#a8a69f', 0, yaw);
    }
    wall(a, b, 1.75);
  }
  const ga = FENCE[n - 1], gb = FENCE[0];
  for (const [p, e] of [[ga, 1], [gb, -1]]) {
    bx(0.22, 2.3, 0.22, p[0], 0.9, p[1], '#4a4e52');
    const q = [p[0] + (e > 0 ? 1.45 : 1.1), p[1] - (e > 0 ? 1.1 : 1.45)];
    bx(
      1.85,
      1.7,
      0.05,
      (p[0] + q[0]) / 2,
      0.98,
      (p[1] + q[1]) / 2,
      '#4d5357',
      K.sheet,
      -Math.atan2(q[1] - p[1], q[0] - p[0]),
    );
    wall(p, q, 1.8);
  }

  // ── пруд: плоские камни, горка с водопадом, мостик, кувшинки ──
  const rim = oval(POND, 1.14, 20);
  rim.forEach(([x, z], i) => {
    const a = (i / 20) * 6.2832 + POND.turn;
    bx(0.62 + r() * 0.3, 0.16 + r() * 0.06, 0.5 + r() * 0.2, x, 0.08, z, pick(STONE), K.rubble, -a + 1.57 + r() * 0.3);
  });
  const [hx, hz] = oval(POND, 1.35)[2];
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, d = r() * 1.15, h = Math.max(0, 0.95 - d * 0.75) * (0.7 + r() * 0.4);
    ball(hx + Math.cos(a) * d, h * 0.75 + 0.05, hz + Math.sin(a) * d, 0.24 + r() * 0.17, pick(STONE), 0, 0.72);
  }
  post(hx, hz, 0.9);
  const [fx, fz] = oval(POND, 0.86)[2];
  { // вода падает с камней тонкими струями, внизу пена
    const dx = fx - hx, dz = fz - hz, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l;
    for (let i = 0; i < 17; i++) {
      const o = (i - 8) * 0.034 + (r() - 0.5) * 0.02,
        w = 0.011 + r() * 0.012,
        C = pick(['#b9cccf', '#9fb8bd', '#d3dfe0']);
      const p = (t, y, k) => [hx + dx * t + nx * o * k, y, hz + dz * t + nz * o * k];
      const a = p(0.3, 0.8, 0.5),
        b = p(0.62 + r() * 0.03, 0.72, 0.9),
        c = p(0.76 + r() * 0.04, 0.42, 1),
        d = p(0.8 + r() * 0.05, 0.14, 1.1);
      rod(a, b, w, C, w, 4, K.jet), rod(b, c, w, C, w, 4, K.jet), rod(c, d, w, C, w * 1.4, 4, K.jet);
    }
    for (let i = 0; i < 14; i++) {
      const a = r() * 6.28, e = r() * 0.34;
      ball(
        hx + dx * 0.86 + Math.cos(a) * e,
        0.15,
        hz + dz * 0.86 + Math.sin(a) * e,
        0.05 + r() * 0.05,
        '#c9d6d7',
        K.jet,
        0.3,
      );
    }
    ball(hx + dx * 0.42, 0.62, hz + dz * 0.42, 0.34, STONE[1], 0, 0.5);
  }
  for (
    const [u, v, f] of [[-0.45, 0.35, 1], [-0.2, -0.45, 0], [0.15, 0.4, 1], [-0.62, -0.1, 0], [0.3, -0.35, 1], [
      -0.35,
      0,
      0,
    ]]
  ) {
    const co = Math.cos(POND.turn), si = Math.sin(POND.turn), a = u * POND.a, b = v * POND.b;
    const x = POND.x + a * co - b * si, z = POND.z + a * si + b * co;
    for (let k = 0; k < 3; k++) {
      s.lathe(
        X(x + Math.cos(k * 2.1) * 0.2),
        0.165,
        X(z + Math.sin(k * 2.1) * 0.2),
        [[0.17, 0], [0, 0.012]],
        '#4c7a3a',
        K.jet,
        9,
      );
    }
    if (f) {
      for (let k = 0; k < 6; k++) {
        ball(x + Math.cos(k) * 0.05, 0.22, z + Math.sin(k) * 0.05, 0.035, '#d98aa6', K.jet, 1.6);
      }
    }
  }
  const reed = (x, z, m) => {
    for (let i = 0; i < m; i++) {
      const a = r() * 6.28, d = r() * 0.35, h = 0.6 + r() * 0.7, l = r() * 0.3 - 0.15;
      rod(
        [x + Math.cos(a) * d, 0, z + Math.sin(a) * d],
        [x + Math.cos(a) * d + l, h, z + Math.sin(a) * d + l],
        0.014,
        pick(['#5f7d3c', '#77904a', '#4d6b34']),
        0.003,
        3,
        K.jet,
      );
    }
  };
  for (const i of [5, 7, 8, 13, 15]) reed(...oval(POND, 1.2, 20)[i], 14);
  { // мостик дугой
    const a = POND.turn + 1.5708, co = Math.cos(a), si = Math.sin(a), L = 2.6, N = 13;
    const p = (
      t,
      o,
    ) => [POND.x - 0.5 * Math.cos(POND.turn) + co * t - si * o, POND.z - 0.5 * Math.sin(POND.turn) + si * t + co * o];
    for (let i = 0; i < N; i++) {
      const t = -L + (2 * L * (i + 0.5)) / N, h = 0.16 + 0.3 * Math.cos((t / L) * 1.4), [x, z] = p(t, 0);
      bx(0.36, 0.05, 1, x, h, z, pick(['#8a7a62', '#7d6e58', '#94846b']), 0, -a);
      const Q = [[t - 0.22, -0.55], [t + 0.22, -0.55], [t + 0.22, 0.55], [t - 0.22, 0.55]].map(([u, v]) => p(u, v));
      E.city.floor(Q.map(([u, v]) => [HOME[0] + u, HOME[1] + v]), h + 0.02);
    }
  }
  // цветники: ирисы, бархатцы, хосты, туи и круглый куст
  const flowers = (x, z, w, d, m, C, h = 0.3) => {
    for (let i = 0; i < m; i++) {
      const a = x + (r() - 0.5) * w, b = z + (r() - 0.5) * d, y = h * (0.7 + r() * 0.5);
      ball(a, y * 0.45, b, 0.11 + r() * 0.05, pick(['#4a6f34', '#5b7f3e', '#3f6230']), K.jet, 1.2);
      ball(a + 0.02, y, b, 0.045 + r() * 0.02, pick(C), K.jet);
    }
  };
  flowers(-5.4, 3.2, 1.3, 1.2, 26, ['#e39a1f', '#d9741c', '#e6b52c']);
  flowers(-7.4, -1.2, 0.8, 3.4, 30, ['#6d5fb0', '#8a74c4', '#e8e4da'], 0.5);
  flowers(1.6, 7.6, 2.4, 0.8, 26, ['#c2382c', '#e8e4da', '#d9741c']);
  flowers(2.2, -12.8, 1.8, 0.9, 20, ['#d98aa6', '#e8e4da'], 0.4);
  const thuja = (x, z, h) => {
    s.lathe(
      X(x),
      0,
      X(z),
      [[0.06, 0], [0.36, 0.14 * h], [0.4, 0.4 * h], [0.22, 0.76 * h], [0, h]],
      '#3f5f34',
      K.leaf,
      11,
    );
    post(x, z, 0.25);
  };
  for (const [x, z, h] of [[-9.2, 5.2, 2.1], [-10.6, 6.4, 1.8], [3.1, 8.4, 2.2], [4.6, 7.8, 1.9], [-3, -9, 1.6]]) {
    thuja(x, z, h);
  }
  ball(-6.4, 0.55, 4.6, 0.62, '#4a6b33', K.leaf, 0.95);
  // каменная голова среди хост
  s.lathe(
    X(3.4),
    0,
    X(-13.6),
    [[0.16, 0], [0.2, 0.05], [0.1, 0.14], [0.17, 0.26], [0.18, 0.4], [0.12, 0.53], [0.06, 0.6], [0, 0.63]],
    '#8f8d86',
    0,
    14,
  );

  // ── кострище: мощёный круг, камни кольцом, поленья, четыре складных кресла ──
  const F = [-3.4, -20.2];
  s.lathe(X(F[0]), 0, X(F[1]), [[2.1, 0], [2.05, 0.05], [0, 0.055]], '#9a958c', K.paving, 26);
  for (let i = 0; i < 12; i++) {
    ball(F[0] + Math.cos(i * 0.524) * 0.55, 0.12, F[1] + Math.sin(i * 0.524) * 0.55, 0.15, pick(STONE), 0, 0.8);
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257;
    rod([F[0] + Math.cos(a) * 0.36, 0.08, F[1] + Math.sin(a) * 0.36], [F[0], 0.42, F[1]], 0.05, '#4a3829', 0.04, 6);
  }
  ball(F[0], 0.1, F[1], 0.2, '#ff9a3c', K.glow, 0.4);
  post(...F, 0.6);
  const chair = (x, z, a, cloth, frame = '#b08a5a') => { // складное кресло с тканью
    const co = Math.cos(a), si = Math.sin(a), p = (u, y, v) => [x + u * co + v * si, y, z - u * si + v * co];
    for (const e of [-0.3, 0.3]) {
      rod(p(e, 0.02, 0.45), p(e, 0.95, -0.45), 0.02, frame);
      rod(p(e, 0.02, -0.4), p(e, 0.42, 0.45), 0.02, frame);
    }
    s.faces(
      [[p(-0.27, 0.36, 0.42), p(0.27, 0.36, 0.42), p(0.27, 0.26, 0.05), p(-0.27, 0.26, 0.05)], [
        p(-0.27, 0.26, 0.05),
        p(0.27, 0.26, 0.05),
        p(0.27, 0.93, -0.43),
        p(-0.27, 0.93, -0.43),
      ]].map((f) => f.map(([u, y, v]) => [X(u), y, X(v)])),
      cloth,
    );
    post(x, z, 0.32);
  };
  for (const a of [0.5, 1.7, 3.6, 4.8]) {
    chair(F[0] + Math.sin(a) * 1.65, F[1] + Math.cos(a) * 1.65, a + Math.PI, '#77797a');
  }
  for (const [x, z, a] of [[-6.9, -20.4, 0.6], [-6.2, -19.4, 0.6]]) { // лавка из бревна
    if (x < -6.5) rod([x - 0.7, 0.4, z + 0.5], [x + 0.9, 0.4, z - 0.6], 0.2, '#a98d66', 0.2, 9);
  }

  // ── бассейн, зонт с бахромой и шезлонги ──
  const P0 = [-13.4, -0.4];
  s.lathe(X(P0[0]), 0, X(P0[1]), [[1.95, 0], [1.98, 0.86], [1.9, 0.88], [1.88, 0.74]], '#3f7fa8', 0, 30);
  for (let i = 0; i < 12; i++) {
    const a = i * 0.5236;
    rod(
      [P0[0] + Math.cos(a) * 2.02, 0, P0[1] + Math.sin(a) * 2.02],
      [P0[0] + Math.cos(a) * 2, 0.9, P0[1] + Math.sin(a) * 2],
      0.028,
      '#d5d9db',
    );
  }
  for (let i = 0; i < 12; i++) {
    const p = (k) => [P0[0] + Math.cos(k * 0.5236) * 2, P0[1] + Math.sin(k * 0.5236) * 2];
    wall(p(i), p(i + 1), 0.9);
  }
  const U = [-16.2, -4.4];
  rod([U[0], 0, U[1]], [U[0], 2.35, U[1]], 0.025, '#b08a5a');
  s.lathe(X(U[0]), 2.05, X(U[1]), [[1.12, 0], [0.6, 0.22], [0, 0.36]], '#dedbd2', 0, 12);
  s.lathe(X(U[0]), 1.92, X(U[1]), [[1.12, 0], [1.13, 0.14]], '#cfcabd', 0, 24);
  s.lathe(X(U[0] + 0.5), 0, X(U[1] + 0.5), [[0.2, 0], [0.09, 0.22], [0.2, 0.45], [0, 0.46]], '#c4772b', 0, 14);
  chair(U[0] - 0.7, U[1] + 0.8, 0.9, '#8fa68c', '#8fa68c');
  chair(U[0] + 1.2, U[1] + 0.2, 0.3, '#8fa68c', '#8fa68c');

  // ── гамак под яблоней, подвесное плетёное кресло, фонарики на ветках ──
  const h0 = [-5.6, 1.35, -10.4], h1 = [-9.6, 1.35, -10.9];
  rod([h1[0], 0, h1[2]], [h1[0], 1.7, h1[2]], 0.07, '#7d6a50');
  post(h1[0], h1[2], 0.1);
  for (let i = 0; i < 10; i++) {
    const y = (t) => 1.35 - Math.sin(t * Math.PI) * 0.75,
      p = (
        t,
        o,
      ) => [
        X(h0[0] + (h1[0] - h0[0]) * t),
        y(t) + Math.abs(o) * 0.25,
        X(h0[2] + (h1[2] - h0[2]) * t + o * Math.sin(t * Math.PI)),
      ];
    const a = i / 10, b = (i + 1) / 10;
    s.faces(
      [[p(a, -0.5), p(b, -0.5), p(b, 0), p(a, 0)], [p(a, 0), p(b, 0), p(b, 0.5), p(a, 0.5)]],
      i % 2 ? '#d5cfbe' : '#8fa0a0',
    );
  }
  const eg = [-3.6, -8.2];
  rod([eg[0], 1.7, eg[1]], [eg[0], 2.9, eg[1]], 0.012, '#4a4034');
  rod([eg[0], 2.9, eg[1]], [-5.2, 3.1, -10.2], 0.07, '#5a4a38', 0.09);
  for (let i = 0; i < 13; i++) {
    const a = 0.7 + i * 0.4, q = (y, d) => [eg[0] + Math.sin(a) * d, y, eg[1] + Math.cos(a) * d];
    const L = [q(0.45, 0.2), q(0.75, 0.46), q(1.15, 0.48), q(1.55, 0.3), q(1.7, 0.02)];
    for (let k = 1; k < 5; k++) rod(L[k - 1], L[k], 0.014, '#a98455', 0.014, 4);
  }
  s.lathe(X(eg[0]), 0.5, X(eg[1]), [[0.02, 0], [0.4, 0.08], [0.38, 0.18], [0, 0.2]], '#cfc9b8', 0, 14);
  post(eg[0], eg[1], 0.4);
  for (const [x, y, z] of [[-4.4, 2.1, -9.4], [-6.8, 2.3, -11.2], [-5.2, 2, -12.6], [-15, 2, -8.6], [6, 2, 3.6]]) {
    rod([x, y, z], [x, y + 0.7, z], 0.005, '#3a332a', 0.005, 3);
    s.lathe(X(x), y - 0.3, X(z), [[0.08, 0], [0.16, 0.1], [0.16, 0.2], [0.07, 0.3]], '#b3925c', 0, 10);
    ball(x, y - 0.15, z, 0.07, '#ffdf9e', K.glow);
  }

  // ── сарай, дровник, компост и мангальная под навесом ──
  const hut = (x, z, w, d, h, col, roof, yaw, kind = K.plank) => {
    const co = Math.cos(yaw), si = Math.sin(yaw), p = (u, v) => [x + u * co + v * si, z - u * si + v * co];
    bx(w, h + 0.3, d, x, h / 2 - 0.15, z, col, kind, yaw);
    const e = w / 2 + 0.25, f = d / 2 + 0.3, P = (u, v, y) => [X(p(u, v)[0]), y, X(p(u, v)[1])];
    s.faces(
      [[P(-e, f, h - 0.02), P(e, f, h - 0.02), P(e, 0, h + d * 0.3), P(-e, 0, h + d * 0.3)], [
        P(-e, -f, h - 0.02),
        P(e, -f, h - 0.02),
        P(e, 0, h + d * 0.3),
        P(-e, 0, h + d * 0.3),
      ]],
      roof,
      K.seam,
    );
    for (const q of [-w / 2, w / 2]) s.faces([[P(q, d / 2, h), P(q, -d / 2, h), P(q, 0, h + d * 0.27)]], col, kind);
    const dh = Math.min(1.95, h - 0.12), [ex, ez] = p(0, d / 2 + 0.03);
    s.pic('plank', X(ex), dh / 2 + 0.03, X(ez), Math.min(0.9, dh * 0.7), dh, 0, { turn: yaw });
    const C = [p(-w / 2, -d / 2), p(w / 2, -d / 2), p(w / 2, d / 2), p(-w / 2, d / 2)];
    C.forEach((v, i) => wall(v, C[(i + 1) % 4], h + 0.4));
  };
  const yaw = -Math.atan2(AXIS[1], AXIS[0]) + Math.PI / 2;
  hut(-20.8, -10.6, 4.6, 2.8, 2.2, '#5b6065', '#6d7276', yaw - 0.1);
  hut(1.2, 10.2, 2.4, 1.7, 2, '#8a8f92', '#d3d5d3', 0.32, K.sheet);
  hut(8.6, 1.6, 1.4, 1.3, 1.9, '#a49a86', '#8b9092', -1.45);
  for (let i = 0; i < 34; i++) { // поленница у забора
    const a = i % 9, y = Math.floor(i / 9);
    rod(
      [-17.8 + a * 0.2, 0.12 + y * 0.19, -15.6 - a * 0.09],
      [-17.5 + a * 0.2, 0.12 + y * 0.19, -15 - a * 0.09],
      0.095,
      pick(['#a98a5f', '#94774f', '#b89a6c']),
      0.095,
      7,
    );
  }
  { // летняя кухня: чёрный навес, кирпичный мангал с вытяжкой, светлая столешница
    const O = [3.6, -18.2],
      t = 0.3,
      co = Math.cos(t),
      si = Math.sin(t),
      p = (u, v) => [O[0] + u * co + v * si, O[1] - u * si + v * co];
    const b = (w, h, d, u, y, v, col, k = 0) => bx(w, h, d, p(u, v)[0], y, p(u, v)[1], col, k, t);
    for (const u of [-1.85, 1.85]) {
      for (const v of [-0.85, 0.85]) b(0.11, 2.4, 0.11, u, 1.15, v, DARK), post(...p(u, v), 0.1);
    }
    b(4.2, 0.09, 2.2, 0, 2.38, 0, '#26292c', K.seam);
    b(4, 2.2, 0.05, 0, 1.15, -0.9, '#4a4d50', K.plank);
    b(1.3, 0.82, 0.75, -1, 0.41, -0.45, '#a3785a', K.brick);
    b(1.2, 0.06, 0.66, -1, 0.83, -0.45, '#1c1d1e');
    b(2, 0.82, 0.7, 0.75, 0.41, -0.45, '#8c8880', K.rubble);
    b(2.06, 0.06, 0.76, 0.75, 0.85, -0.45, '#cfc6b4');
    b(1.2, 0.5, 0.7, -1, 1.72, -0.45, '#1f2224');
    b(0.3, 1.3, 0.3, -1, 2.5, -0.5, '#1f2224');
    const C = [p(-1.7, -0.85), p(1.8, -0.85), p(1.8, -0.05), p(-1.7, -0.05)];
    C.forEach((v, i) => wall(v, C[(i + 1) % 4], 1));
  }

  // ── загон для свиней: жерди, корыто, грязь, будка ──
  const [x0, z0, x1, z1] = PEN, Q = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  Q.forEach((a, i) => {
    const b = Q[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.round(l / 2.2);
    for (let k = 0; k < m; k++) {
      const u = [0, 1].map((e) => [a[0] + ((b[0] - a[0]) * (k + e)) / m, a[1] + ((b[1] - a[1]) * (k + e)) / m]);
      rod([u[0][0], -0.3, u[0][1]], [u[0][0], 1.12, u[0][1]], 0.06, '#6f6250');
      for (const y of [0.25, 0.55, 0.85]) {
        rod([u[0][0], y + r() * 0.04, u[0][1]], [u[1][0], y + r() * 0.04, u[1][1]], 0.04, '#8b7f6a', 0.032, 5);
      }
    }
    wall(a, b, 1);
  });
  pave(
    [[x0 + 0.4, z0 + 0.5], [x1 - 1, z0 + 0.3], [x1 - 0.3, z1 - 2], [x1 - 2, z1 - 0.4], [x0 + 1.4, z1 - 0.3], [
      x0 + 0.3,
      z1 - 2.4,
    ]],
    0.045,
    '#4b3b2b',
    0,
  );
  bx(1.7, 0.24, 0.42, x0 + 1.6, 0.14, z0 + 0.7, '#75674f');
  bx(1.5, 0.02, 0.3, x0 + 1.6, 0.25, z0 + 0.7, '#a58f5e');
  hut(x1 - 1.3, z1 - 1.1, 2, 1.7, 1.15, '#7a6c56', '#8b9092', 3.3);
  // грязный берег гусиной лужи
  pave(oval(PUDDLE, 1.35, 16), 0.04, '#4b3b2b', 0);
  s.done();
  gazebo(E);
  LAMPS.push([HOME[0] + F[0], HOME[1] + F[1], 0.7, 2], [HOME[0] - 12, HOME[1] - 14, 2.5, 2], [
    HOME[0] - 5,
    HOME[1] - 9.6,
    2.4,
    2,
  ]);

  // ── вода: пруд, бассейн и гусиная лужа одной сеткой. Зимой лёд ──
  const time = { value: 0 }, parts = [];
  for (
    const [q, y, k, col] of [[POND, 0.15, 1.08, '#27352f'], [
      { x: P0[0], z: P0[1], a: 1.9, b: 1.9, turn: 0 },
      0.72,
      1,
      '#4f9dbb',
    ], [PUDDLE, 0.06, 1, '#2e271d']]
  ) {
    const O = oval(q, k), V = [];
    O.forEach((a, i) => {
      const b = O[(i + 1) % O.length];
      V.push(HOME[0] + q.x, y, HOME[1] + q.z, HOME[0] + b[0], y, HOME[1] + b[1], HOME[0] + a[0], y, HOME[1] + a[1]);
    });
    const g = new THREE.BufferGeometry(), t = new THREE.Color(col);
    g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(V.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(V.map((_, i) => [t.r, t.g, t.b][i % 3]), 3));
    parts.push(g);
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06 });
  m.onBeforeCompile = (o) => {
    Object.assign(o.uniforms, { tN: { value: T.noise }, uT: time, uWin: S.win });
    o.vertexShader = 'varying vec2 vP;\n' +
      o.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;');
    o.fragmentShader = 'varying vec2 vP; uniform sampler2D tN; uniform float uT, uWin;\n' + o.fragmentShader
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .68, .72) * (.8 + .3 * texture2D(tN, vP * .3).g), uWin);',
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .42, uWin);')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec2 q1 = texture2D(tN, vP * .35 + uT * vec2(.03, .021)).rg - .5, q2 = texture2D(tN, vP * .8 - uT * vec2(.024, .04)).ga - .5;
        normal = normalize(normal + mat3(viewMatrix) * vec3(q1.x + q2.x, 0., q1.y + q2.y) * .16 * (1. - uWin));`,
      );
  };
  const water = reach(new THREE.Mesh(merge(parts), m), 200);
  water.receiveShadow = true;
  scene.add(water);
  return { at: c, inside: () => false, update: (_, dt) => (time.value += dt) };
}

// беседка: тёмные столбы, реечная стена, белые занавески, овальный стол и гамак-кресло
function gazebo(E) {
  const c = [HOME[0] - 12, HOME[1] - 14], s = makeSite(E, c, AXIS, 260), r = s.r, W = 2.4, L = 2.8, H = 2.45;
  s.slab(-W - 0.1, W + 0.1, -0.4, 0.12, -L - 0.1, L + 0.1, '#8d8578', K.paving);
  s.floor(-W - 0.1, W + 0.1, -L - 0.1, L + 0.1, 0.12);
  for (const x of [-W, W]) {
    for (const z of [-L, 0, L]) {
      s.box(0.15, H, 0.15, x, H / 2 + 0.1, z, DARK);
      s.post(x, z, 0.12);
    }
    s.box(0.12, 0.16, 2 * L + 0.6, x, H + 0.1, 0, DARK);
  }
  for (const z of [-L, 0, L]) s.box(2 * W + 0.4, 0.14, 0.1, 0, H + 0.1, z, DARK);
  for (const e of [-1, 1]) {
    const q = (x, z, d = 0) => [x, H + 0.2 + (W + 0.45 - Math.abs(x)) * 0.42 + d, z];
    s.faces(
      [[q(e * (W + 0.45), -L - 0.5), q(e * (W + 0.45), L + 0.5), q(0, L + 0.5), q(0, -L - 0.5)]],
      '#5c6166',
      K.seam,
    );
    s.faces(
      [[
        q(e * (W + 0.45), -L - 0.5, -0.07),
        q(e * (W + 0.45), L + 0.5, -0.07),
        q(0, L + 0.5, -0.07),
        q(0, -L - 0.5, -0.07),
      ]],
      '#6d6457',
      K.plank,
    );
  }
  for (let i = 0; i < 17; i++) s.box(2 * W, 0.09, 0.03, 0, 0.3 + i * 0.13, -L, '#3d3f42');
  s.wall(-W, -L, W, -L, H).cam = false;
  for (const x of [-W, W]) { // занавески подобраны к столбам
    for (const z of [-L + 0.2, L - 0.2]) {
      for (let i = 0; i < 6; i++) {
        s.box(0.05, H - 0.2, 0.07, x + (i % 2) * 0.04, H / 2 + 0.1, z + (z > 0 ? -1 : 1) * i * 0.075, LINEN);
      }
    }
  }
  // стол под скатертью и складные стулья
  s.add(new THREE.CylinderGeometry(1, 1.02, 0.62, 26).scale(0.55, 1, 1.05).translate(0, 0.6, -0.5), '#dcd9cf');
  s.rod([0, 0.12, -0.5], [0, 0.4, -0.5], 0.3, '#6d5a42', 0.3, 10);
  const ringed = [[-0.5, -1.4], [0.5, -1.4], [0.5, 0.4], [-0.5, 0.4]];
  ringed.forEach((v, i) => (s.wall(...v, ...ringed[(i + 1) % 4], 0.95, 0).cam = false));
  for (const [x, z, a] of [[-0.95, -1, 1.57], [-0.95, 0, 1.57], [0.95, -1, -1.57], [0.95, 0, -1.57]]) {
    const co = Math.cos(a), si = Math.sin(a), p = (u, v) => [x + u * co + v * si, z - u * si + v * co];
    s.box(0.42, 0.04, 0.4, x, 0.57, z, '#b58f5c', 0, a);
    s.box(0.42, 0.34, 0.03, p(0, -0.2)[0], 0.95, p(0, -0.2)[1], '#b58f5c', 0, a);
    for (const u of [-0.18, 0.18]) {
      s.rod([p(u, -0.2)[0], 0.12, p(u, -0.2)[1]], [p(u, -0.2)[0], 1.12, p(u, -0.2)[1]], 0.018, '#a27d4d', 0.018, 5);
      s.rod([p(u, 0.18)[0], 0.12, p(u, 0.18)[1]], [p(u, 0.18)[0], 0.56, p(u, 0.18)[1]], 0.018, '#a27d4d', 0.018, 5);
    }
  }
  for (let i = 0; i < 5; i++) {
    s.lathe(i % 2 ? 0.2 : -0.2, 0.91, -1.2 + i * 0.35, [[0.1, 0], [0.11, 0.015], [0, 0.012]], '#c9ccc9', 0, 12);
    s.rod(
      [i % 2 ? 0.05 : -0.02, 0.91, -1.05 + i * 0.3],
      [i % 2 ? 0.05 : -0.02, 1.05, -1.05 + i * 0.3],
      0.03,
      ['#a9b7b5', '#8a4a30', '#c9a227'][i % 3],
      0.035,
      8,
    );
  }
  // плетёные лампы и гирлянда
  for (const z of [-1, 0.1]) {
    s.rod([0, H + 0.1, z], [0, H - 0.35, z], 0.006, '#2a2a2a', 0.006, 4);
    s.lathe(0, H - 0.65, z, [[0.24, 0], [0.2, 0.18], [0.05, 0.3]], '#b3925c', 0, 14);
    s.ball(0, H - 0.52, z, 0.07, '#ffe0a0', K.glow);
  }
  for (const x of [-W, W]) {
    for (let i = 0; i < 18; i++) {
      s.ball(x * 1.03, H - 0.05 - Math.sin((i % 6) * 0.63) * 0.14, -L + (i * 2 * L) / 17, 0.022, '#ffe2a8', K.glow);
    }
  }
  // подвесное кресло из белой ткани
  const p0 = [1.5, 2];
  s.rod([p0[0], H, p0[1]], [p0[0], 1.8, p0[1]], 0.012, LINEN, 0.012, 4);
  s.box(0.95, 0.05, 0.05, p0[0], 1.8, p0[1], '#a27d4d');
  for (const e of [-0.45, 0.45]) {
    s.rod([p0[0] + e, 1.8, p0[1]], [p0[0] + e * 0.75, 0.7, p0[1] + 0.12], 0.012, LINEN, 0.012, 4);
  }
  s.faces([[[p0[0] - 0.44, 1.6, p0[1] - 0.12], [p0[0] + 0.44, 1.6, p0[1] - 0.12], [p0[0] + 0.36, 0.62, p0[1] - 0.05], [
    p0[0] - 0.36,
    0.62,
    p0[1] - 0.05,
  ]], [
    [p0[0] - 0.36, 0.62, p0[1] - 0.05],
    [p0[0] + 0.36, 0.62, p0[1] - 0.05],
    [p0[0] + 0.36, 0.72, p0[1] + 0.42],
    [p0[0] - 0.36, 0.72, p0[1] + 0.42],
  ]], LINEN);
  s.post(...p0, 0.35);
  s.done();
}
