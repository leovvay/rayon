// Излучина речки под Бухаловкой: песчаная круча, коряги, мостки со старым столбом, высокая трава у воды.
// Сама вода и песок на земле нарисованы в city.js, деревья и кусты лежат в village-plot.js.
import * as THREE from 'three';
import { Q } from '../core/quality.js';
import { distSeg } from './collision.js';
import { K, makeSite } from './town-kit.js';
import { BLUFF } from './village-plot.js';

const C = [2962, -55];
const WOOD = ['#6d6256', '#7c7164', '#5b5148'];
// какой высоты круча в стороне от воды: крутой обрыв, ровный верх, пологий спуск в лес
const SHAPE = [[-0.3, -0.12], [0.35, 0.2], [0.75, 0.78], [1.1, 0.97], [1.8, 1], [4.6, 0.94], [7, 0.5], [9.6, -0.04]];
const shape = (u) => {
  if (u <= SHAPE[0][0] || u >= 9.6) return 0;
  const i = SHAPE.findIndex((q) => q[0] > u), [a, p] = SHAPE[i - 1], [b, q] = SHAPE[i];
  return Math.max(0, p + ((q - p) * (u - a)) / (b - a));
};
const NORM = BLUFF.map((_, i) => { // от воды
  const a = BLUFF[Math.max(0, i - 1)], b = BLUFF[Math.min(BLUFF.length - 1, i + 1)];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[1] - a[1]) / l * -1, (b[0] - a[0]) / l];
}).map(([x, z]) => (x > 0.5 ? [-x, -z] : [x, z]));

export function riverBend(E) {
  const s = makeSite(E, C, [1, 0], 240), r = s.r, X = (x) => x - C[0], Z = (z) => z - C[1];
  const pick = (L) => L[Math.floor(r() * L.length)];

  // ── круча ──
  const N = 4, line = []; // точка подошвы, наружу, высота
  for (let i = 1; i < BLUFF.length; i++) {
    for (let k = i > 1 ? 1 : 0; k <= N; k++) {
      const t = k / N, m = (a, b) => a + (b - a) * t, a = BLUFF[i - 1], b = BLUFF[i], p = NORM[i - 1], q = NORM[i];
      const n = [m(p[0], q[0]), m(p[1], q[1])], l = Math.hypot(...n);
      line.push([m(a[0], b[0]), m(a[1], b[1]), n[0] / l, n[1] / l, m(a[2], b[2])]);
    }
  }
  const P = line.map(([x, z, nx, nz, h]) =>
    SHAPE.map(([u, y], j) => {
      const rough = j && j < 5 ? (r() - 0.5) * 0.34 : 0;
      return [X(x + nx * (u + rough)), y * h + (j > 1 && j < 4 ? (r() - 0.5) * 0.12 * h : 0), Z(z + nz * (u + rough))];
    })
  );
  // одна гладкая сетка: обрыв из песка, сверху дёрн
  const skin = (j0, j1, color, kind) => {
    const g = new THREE.BufferGeometry(), V = [], I = [], w = j1 - j0 + 1;
    P.forEach((L) => L.slice(j0, j1 + 1).forEach((v) => V.push(...v)));
    for (let i = 1; i < P.length; i++) {
      for (let j = 1; j < w; j++) {
        const a = (i - 1) * w + j - 1, b = i * w + j - 1;
        I.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    g.setIndex(I).setAttribute('position', new THREE.Float32BufferAttribute(V, 3));
    g.computeVertexNormals();
    const n = g.attributes.normal;
    let up = 0;
    for (let i = 0; i < n.count; i++) up += n.getY(i);
    if (up < 0) { // обход в другую сторону
      for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]];
      g.setIndex(I);
      g.computeVertexNormals();
    }
    s.add(g.toNonIndexed(), color, kind);
  };
  skin(0, 4, '#94815f', K.plaster);
  skin(4, 7, '#465330', K.leaf);
  for (let i = 1; i < P.length; i++) {
    if (i % 2 && line[i][4] > 0.8) { // корни торчат из обрыва
      const [x, z, nx, nz, h] = line[i], y = h * 0.8, k = r() * 0.8 - 0.4;
      s.rod(
        [X(x + nx), y, Z(z + nz)],
        [X(x + nx * 0.2 + nz * k), y - 0.35 - r() * 0.3, Z(z + nz * 0.2 - nx * k)],
        0.035,
        WOOD[2],
        0.01,
        5,
      );
    }
  }
  const hill = (x, z) => {
    let d = 1e9, h = 0;
    for (let i = 1; i < BLUFF.length; i++) {
      const a = BLUFF[i - 1], b = BLUFF[i], q = distSeg(x, z, a, b);
      if (q >= d) continue;
      const vx = b[0] - a[0], vz = b[1] - a[1];
      const t = Math.min(1, Math.max(0, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz)));
      d = q, h = a[2] + (b[2] - a[2]) * t;
    }
    return shape(d) * h;
  };
  const edge = (u) => line.map(([x, z, nx, nz]) => [x + nx * u, z + nz * u]);
  E.city.floor([...edge(0), ...edge(9.4).reverse()], 1.95, hill);

  // ── коряги: ствол, сучья и сухие ветки ──
  const log = (x0, z0, x1, z1, R, y0 = R * 0.8, y1 = R * 0.7, m = 7) => {
    const col = pick(WOOD),
      dx = x1 - x0,
      dz = z1 - z0,
      l = Math.hypot(dx, dz),
      at = (t) => [
        X(x0 + dx * t + Math.sin(t * 5) * 0.12 * (dz / l)),
        y0 + (y1 - y0) * t + Math.sin(t * 7) * 0.05,
        Z(z0 + dz * t - Math.sin(t * 5) * 0.12 * (dx / l)),
      ];
    for (let i = 0; i < 6; i++) s.rod(at(i / 6), at((i + 1) / 6), R * (1 - i * 0.1), col, R * (0.9 - i * 0.1), 9);
    for (let i = 0; i < m; i++) {
      const p = at(0.3 + (0.68 * i) / m),
        a = Math.atan2(dz, dx) + (i % 2 ? 1 : -1) * (0.5 + r() * 0.8),
        L = 0.6 + r() * 1.3;
      const q = [p[0] + Math.cos(a) * L, Math.max(0.06, p[1] + r() * 0.8 - 0.05), p[2] + Math.sin(a) * L];
      s.rod(p, q, R * 0.38, col, R * 0.16, 6);
      for (let k = 0; k < 3; k++) {
        const b = a + r() * 1.8 - 0.9, w = 0.3 + r() * 0.6, t = 0.5 + k * 0.24;
        const o = p.map((v, n) => v + (q[n] - v) * t);
        s.rod(
          o,
          [o[0] + Math.cos(b) * w, Math.max(0.03, o[1] + r() * 0.5 - 0.15), o[2] + Math.sin(b) * w],
          R * 0.16,
          col,
          0.006,
          4,
        );
      }
    }
    s.wall(X(x0), Z(z0), X(x1), Z(z1), Math.max(0.35, R * 2), -0.5).cam = false;
  };
  log(2963.4, -65.8, 2969.6, -60.2, 0.24, 0.36, 0.12, 8);
  log(2982.6, -66.6, 2978.8, -63.9, 0.15, 0.14, 0.32, 9);
  log(2984.4, -64.6, 2981, -65.8, 0.11, 0.1, 0.4, 7);
  log(2949.4, -53.8, 2953.6, -49.8, 0.17, 0.5, 0.05, 6);
  log(2957.6, -40.4, 2954.6, -43.8, 0.13, 0.12, 0.1, 5);
  for (let i = 0; i < 26; i++) { // щепки и прутики на песке
    const x = 2964 + r() * 20, z = -62 - r() * 5, a = r() * 6.28, l = 0.12 + r() * 0.35;
    s.rod([X(x), 0.02, Z(z)], [X(x + Math.cos(a) * l), 0.03, Z(z + Math.sin(a) * l)], 0.009, pick(WOOD), 0.004, 4);
  }

  // ── мостки: доски спускаются к воде, рядом старый столб с жердью ──
  const mx = 2974.4;
  for (let i = 0; i < 9; i++) {
    const z = -62.2 + i * 0.36, h = 0.12 + (i > 4 ? 0.16 : i * 0.03);
    s.box(
      1.15 + r() * 0.12,
      0.05,
      0.31,
      X(mx) + r() * 0.05,
      h,
      Z(z),
      pick(['#8d8374', '#7d7365', '#988e7e']),
      0,
      r() * 0.07 - 0.035,
    );
  }
  s.floor(X(mx) - 0.6, X(mx) + 0.6, Z(-62.4), Z(-59.1), 0.26);
  for (const [x, z] of [[-0.5, -60.4], [0.5, -60.4], [-0.5, -59.3], [0.5, -59.3]]) {
    s.rod([X(mx + x), -0.7, Z(z)], [X(mx + x), 0.24, Z(z)], 0.05, WOOD[2], 0.05, 7);
  }
  s.rod([X(mx + 1.25), -0.4, Z(-61.8)], [X(mx + 1.2), 1.15, Z(-61.8)], 0.17, '#8b867c', 0.15, 11);
  s.rod([X(mx + 1.2), 1.02, Z(-61.8)], [X(mx + 0.6), 1.12, Z(-60.7)], 0.05, WOOD[0], 0.045, 7);
  s.rod([X(mx + 0.6), 1.12, Z(-60.7)], [X(mx + 0.72), 0.98, Z(-59.4)], 0.045, WOOD[0], 0.035, 7);
  s.rod([X(mx + 0.72), 1, Z(-59.4)], [X(mx + 0.66), -0.6, Z(-59.3)], 0.04, WOOD[2], 0.045, 7);
  s.post(X(mx + 1.22), Z(-61.8), 0.18);

  // ── высокая трава по кромке ──
  const tuft = (x, z, m, tall = 1, y = 0) => {
    const col = pick(['#5d7f35', '#6f9040', '#52722f']);
    for (let i = 0; i < m; i++) {
      const a = r() * 6.28, d = r() * 0.34, h = (0.35 + r() * 0.5) * tall, l = 0.08 + r() * 0.24;
      const p = [X(x) + Math.cos(a) * d, y - 0.02, Z(z) + Math.sin(a) * d];
      s.rod(p, [p[0] + Math.cos(a) * l, y + h, p[2] + Math.sin(a) * l], 0.012, col, 0.002, 3, K.jet);
    }
  };
  const M = Q.by(16, 13, 9, 7);
  const bank = (P, step, tall) => {
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let k = 0; k < n; k++) {
        const t = (k + r() * 0.8) / n;
        tuft(a[0] + (b[0] - a[0]) * t + r() * 0.5 - 0.25, a[1] + (b[1] - a[1]) * t + r() * 0.5 - 0.25, M, tall);
      }
    }
  };
  bank([[2998, -54], [2983, -53.2], [2966, -51.8]], 0.95, 1);
  bank([[2976, -61.4], [2981, -61.7], [2989, -62.2], [2998, -62.4]], 0.7, 1.1);
  for (let i = 0; i < line.length; i++) { // трава свисает с края обрыва
    const [x, z, nx, nz, h] = line[i];
    if (h > 0.5) { for (const u of [1.2, 2.2]) tuft(x + nx * u, z + nz * u + r() * 0.6, M, 0.8, h * 0.97); }
  }
  bank([[2971, -61.2], [2973.4, -61.5]], 0.5, 1);
  bank([[2957.4, -34.6], [2964.8, -25.2], [2971.8, -8]], 0.95, 1);
  bank([[2954.6, -25.6], [2961.4, -16.6], [2965.6, 0]], 0.95, 1);
  for (let i = 0; i < 16; i++) { // розовые цветочки у мостков
    const x = mx + (i % 2 ? 1 : -1) * (0.8 + r() * 1.3), z = -61.4 - r() * 0.9;
    s.ball(X(x), 0.22 + r() * 0.2, Z(z), 0.03, pick(['#b887b4', '#c79bbd', '#a5749f']), K.jet, 1.4);
  }
  s.done();
}
