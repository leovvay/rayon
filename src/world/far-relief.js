import * as THREE from 'three';
import { distSeg, inside } from './collision.js';

// Холмы, берега и насыпи за пределами двора. Двор снят подробно (data/relief.json), а здесь высоты примерные:
// низина идёт вдоль воды, дальше земля поднимается, под домами ровно, дороги через воду лежат на насыпи.
// w: карта шире, чем высока. На видеокарте она лежит двумя плитками 1024 на 1024, вторая начинается со столбца 1020
export const FAR = { n: 1024, w: 2044, split: 1020, cell: 4, x0: -2450, z0: -1200, level: -8 };
const HILLS = [ // x, z, высота, радиус
  [628, -300, 8.5, 135], // горка к старой школе за большой улицей
  [-900, 520, 5, 210],
  [-1400, 150, 6, 260],
  [-620, 1050, 4.5, 190],
  [150, 1250, 5, 230],
  [-1650, 1200, 6, 280],
  [-420, -480, 3.5, 160],
  [780, 1650, 4, 200],
  [1500, 300, 5, 260],
  [2300, -250, 4, 230],
  [2650, 1250, 6, 260],
  [3300, 300, 5, 300],
  [3900, 1500, 7, 320],
  [4600, 500, 5, 280],
  [5200, 1300, 6, 260],
];
const ss = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const unpack = (q, s = 0) => {
  const o = [];
  let x = 0, y = 0;
  for (let i = s; i < q.length; i += 2) o.push([(x += q[i]) / 10, (y += q[i + 1]) / 10]);
  return o;
};

export function farRelief(C, yard, HALF) {
  const { n: N, w: W, cell, x0, z0, level: low } = FAR, n = N / 2, w2 = W / 2, c = cell * 2;
  const water = [
    ...C.a.water.map((q) => ({ p: unpack(q), area: true })),
    ...(C.a.canal || []).map((q) => ({ p: unpack(q) })),
  ];
  // ── расстояние до воды на сетке 8 м ──
  const dist = new Float32Array(w2 * n).fill(1e4), ponds = [];
  const seed = (x, z, r) => {
    const i0 = Math.round((x - x0) / c), j0 = Math.round((z - z0) / c);
    for (let j = j0 - 2; j <= j0 + 2; j++) {
      for (let i = i0 - 2; i <= i0 + 2; i++) {
        if (i < 0 || j < 0 || i >= w2 || j >= n) continue;
        const d = Math.max(0, Math.hypot(x0 + i * c - x, z0 + j * c - z) - r), k = j * w2 + i;
        if (d < dist[k]) dist[k] = d;
      }
    }
  };
  for (const w of water) {
    const X = w.p.map((p) => p[0]), Z = w.p.map((p) => p[1]);
    Object.assign(w, { x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z), y: low });
    if (w.area && w.x1 - w.x0 < 60) { // прудик сам по себе, со своим уровнем
      const x = (w.x0 + w.x1) / 2, z = (w.z0 + w.z1) / 2;
      w.y = yard(x, z) - 0.7;
      w.r = Math.max(w.x1 - w.x0, w.z1 - w.z0) / 2;
      ponds.push({ x, z, ...w });
      continue;
    }
    const L = w.area ? [...w.p, w.p[0]] : w.p;
    for (let i = 1; i < L.length; i++) {
      const [ax, az] = L[i - 1], [bx, bz] = L[i], m = Math.ceil(Math.hypot(bx - ax, bz - az) / 5) || 1;
      for (let k = 0; k <= m; k++) seed(ax + ((bx - ax) * k) / m, az + ((bz - az) * k) / m, w.area ? 0 : 3.5);
    }
    if (!w.area) continue;
    for (let j = Math.max(0, Math.ceil((w.z0 - z0) / c)); j < n && z0 + j * c < w.z1; j++) {
      for (let i = Math.max(0, Math.ceil((w.x0 - x0) / c)); i < w2 && x0 + i * c < w.x1; i++) {
        if (dist[j * w2 + i] > 0 && inside(x0 + i * c, z0 + j * c, w.p)) dist[j * w2 + i] = 0;
      }
    }
  }
  const D1 = c, D2 = c * Math.SQRT2;
  for (let j = 1; j < n; j++) {
    for (let i = 1; i < w2 - 1; i++) {
      const k = j * w2 + i;
      dist[k] = Math.min(dist[k], dist[k - 1] + D1, dist[k - w2] + D1, dist[k - w2 - 1] + D2, dist[k - w2 + 1] + D2);
    }
  }
  for (let j = n - 2; j >= 0; j--) {
    for (let i = w2 - 2; i > 0; i--) {
      const k = j * w2 + i;
      dist[k] = Math.min(dist[k], dist[k + 1] + D1, dist[k + w2] + D1, dist[k + w2 + 1] + D2, dist[k + w2 - 1] + D2);
    }
  }
  // ── земля без воды и с водой ──
  const land = new Float32Array(w2 * n), wet = new Float32Array(w2 * n);
  for (let j = 0; j < n; j++) {
    const z = z0 + j * c;
    for (let i = 0; i < w2; i++) {
      const x = x0 + i * c, k = j * w2 + i, d = dist[k];
      let h = -5.4 + 5.2 * ss(20, 330, d) + 1.5 * Math.sin(x * 0.0113 + 1.7) * Math.cos(z * 0.0097 + 0.4) +
        0.9 * Math.sin(x * 0.021 - z * 0.017 + 2.1);
      for (const q of HILLS) {
        const r2 = ((x - q[0]) ** 2 + (z - q[1]) ** 2) / (q[3] * q[3]);
        if (r2 < 6) h += q[2] * Math.exp(-r2);
      }
      const m = Math.max(Math.abs(x), Math.abs(z)) - HALF + 4;
      if (m < 170) {
        const cl = (v) => Math.min(HALF - 4, Math.max(4 - HALF, v));
        h = m <= 0 ? yard(x, z) : yard(cl(x), cl(z)) + (h - yard(cl(x), cl(z))) * ss(0, 170, m);
      }
      land[k] = h;
      wet[k] = low + (Math.max(h, low + 0.8) - low) * ss(3, m < 60 ? 26 : 62, d);
    }
  }
  const F = new Float32Array(W * N),
    up = (A, x, z) => {
      const u = Math.min(w2 - 1.001, Math.max(0, x)), v = Math.min(n - 1.001, Math.max(0, z)), i = u | 0, j = v | 0;
      const a = u - i, b = v - j, k = j * w2 + i;
      return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + w2] * (1 - a) + A[k + w2 + 1] * a) * b;
    };
  for (let j = 0; j < N; j++) for (let i = 0; i < W; i++) F[j * W + i] = up(wet, i / 2, j / 2);
  const each = (ax, bx, az, bz, f) => {
    const i1 = Math.min(W - 1, Math.floor((bx - x0) / cell)), j1 = Math.min(N - 1, Math.floor((bz - z0) / cell));
    for (let j = Math.max(0, Math.ceil((az - z0) / cell)); j <= j1; j++) {
      for (let i = Math.max(0, Math.ceil((ax - x0) / cell)); i <= i1; i++) f(j * W + i, x0 + i * cell, z0 + j * cell);
    }
  };
  for (const q of ponds) {
    each(q.x0 - 9, q.x1 + 9, q.z0 - 9, q.z1 + 9, (k, x, z) => {
      let d = 0;
      if (!inside(x, z, q.p)) d = Math.min(...q.p.map((p, i) => distSeg(x, z, p, q.p[(i + 1) % q.p.length])));
      F[k] += (q.y - F[k]) * (1 - ss(2, 9, d));
    });
  }
  // ── насыпи: улица через воду не ныряет ──
  const lift = new Map();
  for (const r of C.r) {
    const foot = r[0] > 2, p = unpack(r, 3), hw = r[1] / 20 + 2.5, fade = foot ? 5 : r[0] < 2 ? 20 : 15;
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(l / 24) || 1;
      for (let s = 0; s < m; s++) {
        const A = [0, 1].map((q) => a[q] + ((b[q] - a[q]) * s) / m),
          B = [0, 1].map((q) => a[q] + ((b[q] - a[q]) * (s + 1)) / m);
        if (up(dist, (A[0] - x0) / c, (A[1] - z0) / c) > (foot ? 14 : 70)) continue;
        const R = hw + fade;
        each(
          Math.min(A[0], B[0]) - R,
          Math.max(A[0], B[0]) + R,
          Math.min(A[1], B[1]) - R,
          Math.max(A[1], B[1]) + R,
          (k, x, z) => {
            const d = distSeg(x, z, A, B);
            if (d >= R) return;
            const w = 1 - ss(hw, R, d), h = up(land, (k % W) / 2, (k / W | 0) / 2);
            // тропинка идёт по низкой дамбе
            lift.set(k, Math.max(lift.get(k) ?? -99, F[k] + (Math.min(h, foot ? low + 1.1 : 99) - F[k]) * w));
          },
        );
      }
    }
  }
  for (const [k, h] of lift) F[k] = Math.max(F[k], h);
  // ── под домом ровно ──
  for (const q of C.b) {
    const p = unpack(q, 2), X = p.map((v) => v[0]), Z = p.map((v) => v[1]);
    const ax = Math.min(...X), bx = Math.max(...X), az = Math.min(...Z), bz = Math.max(...Z);
    if (Math.max(Math.abs(ax + bx), Math.abs(az + bz)) / 2 < 298) continue;
    let s = 0, m = 0;
    const L = [];
    each(ax - 14, bx + 14, az - 14, bz + 14, (k, x, z) => {
      let d = 0;
      if (!inside(x, z, p)) {
        d = 99;
        for (let i = 0; i < p.length; i++) d = Math.min(d, distSeg(x, z, p[i], p[(i + 1) % p.length]));
      }
      if (d < 5) {
        s += F[k];
        m++;
      }
      if (d < 14) L.push(k, d);
    });
    if (!m) continue;
    s /= m;
    for (let i = 0; i < L.length; i += 2) F[L[i]] += (s - F[L[i]]) * (1 - ss(5.7, 14, L[i + 1]));
  }
  const O = new Uint16Array(W * N), hf = THREE.DataUtils;
  for (let k = 0; k < W * N; k++) F[k] = hf.fromHalfFloat(O[k] = hf.toHalfFloat(F[k]));
  const at = (x, z) => {
    const u = Math.min(W - 1.001, Math.max(0, (x - x0) / cell)), v = Math.min(N - 1.001, Math.max(0, (z - z0) / cell));
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * W + i;
    return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + W] * (1 - a) + F[k + W + 1] * a) * b;
  };
  const level = (p) => water.find((w) => p && w.p[0][0] === p[0][0] && w.p[0][1] === p[0][1])?.y ?? FAR.level;
  // насколько глубоко в этой точке: 0 это берег или мост
  const depth = (x, z) => {
    if (Math.max(Math.abs(x), Math.abs(z)) < 300) return 0;
    const e = at(x, z);
    let best = 0;
    for (const w of water) {
      if (e > w.y + 0.35 || x < w.x0 - 4 || x > w.x1 + 4 || z < w.z0 - 4 || z > w.z1 + 4) continue;
      const L = w.p, m = w.area ? L.length : L.length - 1;
      let d = 1e9;
      for (let i = 0; i < m; i++) d = Math.min(d, distSeg(x, z, L[i], L[(i + 1) % L.length]));
      const t = w.area ? (inside(x, z, L) ? d : 0) : 3.25 - d;
      if (t <= 0) continue;
      best = Math.max(best, t);
    }
    return Math.min(1.25, best * 0.5);
  };
  // высота для точки k плитки t: так её ждёт общая картинка в terrain.js
  const half = (k, t) => O[(k / N | 0) * W + (k % N) + t * FAR.split];
  return { half, at, depth, level };
}
