// То, чего нет в большом городе, но есть в маленьком: частные дома с шифером и заборами, железная дорога с вокзалом,
// церкви, водонапорные башни, трубы, памятники, мосты, кладбища. Всё ставится по карте из data/places/<имя>.json.
import * as THREE from 'three';
import { Q } from '../core/quality.js';
import { box, canvas, merge, paint, rng, rod, tex } from '../core/utils.js';
import { chunks, reach } from '../render/geometry.js';
import { distSeg, inside } from './collision.js';
import { buildLandmarks, ownChurch, ownMemo, quay } from './town-landmarks.js';

const line = (q, s = 0) => {
  const o = [];
  let x = 0, z = 0;
  for (let i = s; i < q.length; i += 2) {
    x += q[i];
    z += q[i + 1];
    o.push([x / 10, z / 10]);
  }
  return o;
};
const mid = (P) => [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
const area = (P) => P.reduce((s, p, i) => s + p[0] * P[(i + 1) % P.length][1] - P[(i + 1) % P.length][0] * p[1], 0) / 2;

// ── частный дом ──
export const WALLS = {
  // крашеная доска
  wood: ['#4f7a5a', '#5d7f9a', '#c9a24a', '#8a5a34', '#a9793f', '#6d8f7a', '#b98d4d', '#7d4f38', '#d2c391', '#5b6f86'],
  // силикатный и красный кирпич, штукатурка
  brick: ['#ece6d8', '#e2dccd', '#f0ece2', '#cf9a84', '#c08a74', '#d9b98c', '#e8d7ae', '#cfd2cc'],
};
const ROOFS = ['#8d8f8c', '#9a9b97', '#7f827f', '#a09d95', '#8a8c8a', '#6d3a2a', '#4d5a4c', '#7a4a34', '#54616b'];
// прямоугольник вокруг дома вдоль его длинной стены: центр, направление, половины сторон
export function frameOf(P) {
  let b = null;
  P.forEach((p, i) => {
    const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!b || l > b.l) b = { l, u: [(q[0] - p[0]) / (l || 1), (q[1] - p[1]) / (l || 1)] };
  });
  let [ux, uz] = b.u;
  const A = P.map((p) => p[0] * ux + p[1] * uz), B = P.map((p) => -p[0] * uz + p[1] * ux);
  const a0 = Math.min(...A), a1 = Math.max(...A), b0 = Math.min(...B), b1 = Math.max(...B);
  let hu = (a1 - a0) / 2, hv = (b1 - b0) / 2;
  const cu = (a0 + a1) / 2, cv = (b0 + b1) / 2, c = [cu * ux - cv * uz, cu * uz + cv * ux];
  if (hv > hu) [hu, hv, ux, uz] = [hv, hu, -uz, ux];
  return { c, u: [ux, uz], hu, hv, fill: Math.abs(area(P)) / (4 * hu * hv || 1) };
}
// Крыша: двускатная со свесами, шифер волной. Если дом сложной формы, скаты сходятся к середине.
// quad(вершины, нормаль, uv, вид, краска); uv.y больше 0.5 значит «шифер»
export function houseRoof(P, top, quad, tone, r) {
  const col = new THREE.Color(r.pick(ROOFS)).multiplyScalar(r.range(0.85, 1.08)), F = frameOf(P);
  const slope = (V, U) => {
    const a = new THREE.Vector3(...V[0]),
      n = new THREE.Vector3(...V[1]).sub(a).cross(new THREE.Vector3(...V[2]).sub(a)).normalize();
    if (n.y < 0) n.negate();
    quad(V, [n.x, n.y, n.z], U, 6, col);
  };
  const { c, u, hu, hv } = F,
    v = [-u[1], u[0]],
    at = (a, y, b) => [c[0] + u[0] * a + v[0] * b, y, c[1] + u[1] * a + v[1] * b];
  if (F.fill < 0.7) {
    const m = mid(P);
    if (!inside(m[0], m[1], P)) return null;
    const rh = Math.min(2.6, hv * 0.7);
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      slope([[p[0], top, p[1]], [q[0], top, q[1]], [m[0], top + rh, m[1]]], [[1, 1], [1 + l, 1], [1 + l / 2, 1 + hv]]);
    });
    return [m[0], top + rh, m[1]];
  }
  const rh = Math.min(3.4, hv * r.range(0.62, 0.95)), e = 0.42, L = hu + 0.35, d = Math.hypot(hv + e, rh);
  const low = top - (rh * e) / hv;
  for (const s of [-1, 1]) {
    slope(
      [at(-L, low, s * (hv + e)), at(L, low, s * (hv + e)), at(L, top + rh, 0), at(-L, top + rh, 0)],
      [[1, 1], [1 + 2 * L, 1], [1 + 2 * L, 1 + d], [1, 1 + d]],
    );
    // фронтон
    quad(
      [at(s * hu, top, s * hv), at(s * hu, top, -s * hv), at(s * hu, top + rh, 0)],
      [u[0] * s, 0, u[1] * s],
      [
        [2, 0.4],
        [2, 0.4],
        [2, 0.4],
      ],
      14,
      tone,
    );
  }
  // труба
  if (hv > 2.4) {
    const a = hu * r.range(-0.5, 0.5), b = hv * 0.25, y0 = top + rh * 0.6, y1 = top + rh + 0.55, w = 0.26;
    const K = [[-w, -w], [w, -w], [w, w], [-w, w]].map(([i, j]) => at(a + i, 0, b + j)),
      brick = new THREE.Color('#8a5442');
    K.forEach((p, i) => {
      const q = K[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[2] - p[2]);
      quad(
        [[q[0], y0, q[2]], [p[0], y0, p[2]], [p[0], y1, p[2]], [q[0], y1, q[2]]],
        [(q[2] - p[2]) / l, 0, -(q[0] - p[0]) / l],
        [[0, 0], [0, 0], [0, 0], [0, 0]],
        6,
        brick,
      );
    });
    quad(K.map((p) => [p[0], y1, p[2]]), [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], 6, new THREE.Color('#2a2725'));
  }
  return at(0, top + rh, 0);
}

// ── лист заборов: ряды сверху вниз. u повторяется каждые 2.4 м ──
const FENCE = ['picket', 'plank', 'green', 'brown', 'mesh', 'slab', 'iron', 'hedge'],
  FH = [1.15, 1.75, 1.8, 1.8, 1.5, 2.2, 1.6, 1.3];
function fenceSheet() {
  const R = Q.weak ? 64 : 128, W = R * 2, [c, g] = canvas(W, R * 8), r = rng(88), k = R / 128;
  const shade = (y, a) => {
    for (let i = 0; i < 240; i++) {
      g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${a * r()})` : `rgba(0,0,0,${a * r()})`;
      g.fillRect(r() * W, y + r() * R, r.range(1, 6) * k, r.range(3, 30) * k);
    }
  };
  FENCE.forEach((kind, n) => {
    const y = n * R;
    g.save();
    g.beginPath();
    g.rect(0, y, W, R);
    g.clip();
    if (kind === 'picket') {
      g.fillStyle = '#6f6552';
      for (const q of [34, 92]) g.fillRect(0, y + q * k, W, 9 * k);
      for (let i = 0; i < 16; i++) {
        const x = (i + 0.2) * 16 * k, h = r.range(0, 6) * k;
        g.fillStyle = ['#8c8470', '#7d7664', '#99907a', '#857a63'][Math.floor(r() * 4)];
        g.beginPath();
        g.moveTo(x, y + R);
        g.lineTo(x, y + 12 * k + h);
        g.lineTo(x + 5 * k, y + 3 * k + h);
        g.lineTo(x + 10 * k, y + 12 * k + h);
        g.lineTo(x + 10 * k, y + R);
        g.fill();
      }
    } else if (kind === 'plank') {
      for (let i = 0; i < 16; i++) {
        g.fillStyle = ['#6d6351', '#7c715d', '#62594a', '#857a66'][Math.floor(r() * 4)];
        g.fillRect(i * 16 * k, y + r.range(1, 5) * k, 15 * k, R);
        g.fillStyle = 'rgba(0,0,0,.45)';
        g.fillRect(i * 16 * k + 15 * k, y + 5 * k, k, R);
      }
      shade(y + 8 * k, 0.14);
    } else if (kind === 'green' || kind === 'brown') {
      g.fillStyle = kind === 'green' ? '#2f5a43' : '#5a3a2c';
      g.fillRect(0, y + 2 * k, W, R);
      for (let i = 0; i < 16; i++) {
        g.fillStyle = 'rgba(0,0,0,.28)';
        g.fillRect(i * 16 * k, y + 2 * k, 5 * k, R);
        g.fillStyle = 'rgba(255,255,255,.1)';
        g.fillRect(i * 16 * k + 6 * k, y + 2 * k, 3 * k, R);
      }
      shade(y + 8 * k, 0.05);
    } else if (kind === 'mesh') {
      g.strokeStyle = '#8d9493';
      g.lineWidth = Math.max(1, 1.6 * k);
      for (let i = -8; i < 24; i++) {
        g.beginPath();
        g.moveTo(i * 16 * k, y);
        g.lineTo(i * 16 * k + R, y + R);
        g.moveTo(i * 16 * k, y + R);
        g.lineTo(i * 16 * k + R, y);
        g.stroke();
      }
      g.fillStyle = '#5f6463';
      g.fillRect(0, y + k, W, 4 * k);
      g.fillRect(0, y, 7 * k, R);
    } else if (kind === 'slab') {
      g.fillStyle = '#9b9a93';
      g.fillRect(0, y + 2 * k, W, R);
      g.strokeStyle = 'rgba(0,0,0,.18)';
      g.lineWidth = 3 * k;
      for (let i = 0; i < 8; i++) {
        for (let j = 0; j < 3; j++) g.strokeRect((i * 32 + 6) * k, y + (14 + j * 32) * k, 20 * k, 20 * k);
      }
      g.fillStyle = 'rgba(0,0,0,.45)';
      g.fillRect(0, y, 3 * k, R);
      shade(y + 6 * k, 0.12);
    } else if (kind === 'iron') {
      g.fillStyle = '#34413b';
      for (const q of [10, 104]) g.fillRect(0, y + q * k, W, 5 * k);
      for (let i = 0; i < 16; i++) g.fillRect((i * 16 + 6) * k, y + 3 * k, 3.4 * k, R);
      g.fillRect(0, y, 8 * k, R);
    } else {
      for (let i = 0; i < 1500; i++) {
        g.fillStyle = ['#2f4a24', '#3d5c2c', '#26401f', '#4b6a35'][Math.floor(r() * 4)];
        g.fillRect(r() * W, y + 6 * k + r() ** 0.7 * R, 7 * k, 6 * k);
      }
    }
    g.restore();
  });
  const t = tex(c);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// полотно вдоль ломаной кусками не длиннее step: высоту земли добавляет видеокарта, поэтому режем мелко
const walk = (P, step, f) => {
  let s = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.05) continue;
    const n = Math.ceil(l / step), at = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
    for (let k = 0; k < n; k++) {
      f(at(k), at(k + 1), s + (l * k) / n, s + (l * (k + 1)) / n, [(b[0] - a[0]) / l, (b[1] - a[1]) / l]);
    }
    s += l;
  }
};
const sheets = () => {
  const cells = new Map();
  return {
    quad(V, n, U, size = 180) {
      const k = Math.floor(V[0][0] / size) * 512 + Math.floor(V[0][2] / size);
      const c = cells.get(k) || cells.set(k, { P: [], N: [], U: [], I: [] }).get(k), i = c.P.length / 3;
      V.forEach((v, j) => {
        c.P.push(...v);
        c.N.push(...n);
        c.U.push(...U[j]);
      });
      c.I.push(i, i + 1, i + 2, i, i + 2, i + 3);
    },
    build(scene, m, far) {
      for (const c of cells.values()) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(c.P, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(c.N, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(c.U, 2));
        g.setIndex(c.I);
        g.computeBoundingSphere();
        g.boundingSphere.radius += 20;
        const o = reach(new THREE.Mesh(g, m), far + g.boundingSphere.radius);
        o.receiveShadow = true;
        scene.add(o);
      }
      cells.clear();
    },
  };
};

function yards({ scene, city, T, lite }) {
  const map = fenceSheet(), S = sheets(), segs = [];
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 });
  const run = (P, kind) => {
    const h = FH[kind], v0 = 1 - (kind + 0.99) / 8, v1 = 1 - (kind + 0.01) / 8;
    walk(P, 7, (a, b, s0, s1, u) => {
      S.quad([[a[0], -0.05, a[1]], [b[0], -0.05, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]], [-u[1], 0, u[0]], [
        [s0 / 2.4, v0],
        [s1 / 2.4, v0],
        [s1 / 2.4, v1],
        [s0 / 2.4, v1],
      ]);
    });
    for (let i = 1; i < P.length; i++) segs.push([P[i - 1], P[i], h]);
  };
  // какие дома рядом
  const C = 40, grid = new Map(), key = (i, j) => i * 4096 + j;
  for (const h of city.B) {
    if (h.x < city.area.x0) continue;
    const k = key(Math.floor(h.x / C), Math.floor(h.z / C));
    (grid.get(k) || grid.set(k, []).get(k)).push(h);
  }
  const around = (x, z) => {
    const o = [], a = Math.floor(x / C), b = Math.floor(z / C);
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) o.push(...(grid.get(key(i, j)) || []));
    return o;
  };
  const gap = (x, z, h) =>
    Math.hypot(h.x - x, h.z - z) > 60 ? 60 : inside(x, z, h.p) ? 0 : Math.min(
      ...h.p.map((p, i) => distSeg(x, z, p, h.p[(i + 1) % h.p.length])),
    );
  const free = (x, z, L, d = 0.7) =>
    city.roadAt(x, z) < 0.3 && city.walkAt(x, z) < 0.3 && !city.wet(x, z) && L.every((h) => gap(x, z, h) > d);
  const STEP = lite ? 3.4 : 2.6, used = new Set(), KINDS = [0, 0, 1, 1, 2, 3, 3, 4, 5, 0];
  let made = 0;
  for (const q of city.roads) {
    if (q.c < 1 || q.c > 2 || q.door || q.p[0][0] < city.area.x0) continue;
    for (const side of [-1, 1]) {
      const o = (q.w / 2 + 2.6) * side;
      let cur = [], own = null;
      const flush = () => {
        if (cur.length > 2) {
          const r = rng(Math.round(own.x * 7 + own.z * 3)), kind = r.pick(KINDS);
          run(cur, kind);
          made++;
          // межа вглубь двора
          const [a, b] = cur, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const n = [(-(b[1] - a[1]) / l) * side, ((b[0] - a[0]) / l) * side], E = [a];
          for (let d = STEP; d < 26; d += STEP) {
            const x = a[0] + n[0] * d, z = a[1] + n[1] * d;
            if (!free(x, z, around(x, z), 0.5)) break;
            E.push([x, z]);
          }
          if (E.length > 3) run([E[0], E.at(-1)], r() < 0.5 ? 4 : r.pick([0, 1]));
        }
        cur = [];
      };
      for (let i = 1; i < q.p.length; i++) {
        const a = q.p[i - 1], b = q.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 0.5) continue;
        const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
        for (let s = 0; s <= l; s += STEP) {
          const x = a[0] + u[0] * s - u[1] * o, z = a[1] + u[1] * s + u[0] * o, L = around(x, z);
          let best = null;
          for (const h of L) {
            if (h.st !== 4 || h.own?.open || ((h.x - x) * -u[1] + (h.z - z) * u[0]) * side < 0) continue;
            const d = Math.hypot(h.x - x, h.z - z);
            if (d < 30 && (!best || d < best.d)) best = { d, h };
          }
          const c = Math.floor(x / 2) * 8192 + Math.floor(z / 2);
          if (!best || used.has(c) || !free(x, z, L)) {
            flush();
            own = null;
            continue;
          }
          used.add(c);
          if (own && own !== best.h) {
            const last = cur.at(-1);
            flush();
            if (last) cur.push(last);
          }
          own = best.h;
          cur.push([x, z]);
        }
      }
      flush();
    }
  }
  for (const q of T.x.fence) if (!quay(line(q, 1))) run(line(q, 1), q[0] === 1 ? 5 : q[0] === 2 ? 7 : 6);
  S.build(scene, m, 260);
  for (const [a, b, h] of segs) city.block(a, b, h);
  return made;
}

// ── железная дорога ──
function railway({ scene, city, T, parts }) {
  city.rails = T.x.rail.map((q) => line(q));
  if (!T.x.rail.length) return;
  const R = Q.weak ? 128 : 256, k = R / 128, [c, g] = canvas(R * 2, R), r = rng(12); // 5.4 м поперёк, 2.7 м вдоль: шпалы и щебень
  g.fillStyle = '#6d6962';
  g.fillRect(0, 0, R * 2, R);
  for (let i = 0; i < 5200 * k * k; i++) {
    const v = Math.floor(r.range(60, 150));
    g.fillStyle = `rgba(${v},${v - 5},${v - 14},.55)`;
    g.fillRect(r() * R * 2, r() * R, r.range(1, 4), r.range(1, 4));
  }
  for (let i = 0; i < 5; i++) {
    const y = (i + 0.28) * (R / 5);
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.fillRect(R - 63 * k, y - k, 126 * k, 13 * k);
    g.fillStyle = i % 3 ? '#8f8c85' : '#5b4d40';
    g.fillRect(R - 62 * k, y, 124 * k, 10 * k);
  }
  const map = tex(c), bed = sheets(), steel = sheets();
  const M = new THREE.MeshStandardMaterial({ map, roughness: 0.96 }),
    I = new THREE.MeshStandardMaterial({ color: '#7b716a', roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide });
  for (const q of T.x.rail) {
    const P = line(q);
    let last = null;
    walk(P, 6, (a, b, s0, s1, u) => {
      // на переезде полотно вровень с асфальтом
      const cross = city.roadAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) > 0.4, y = cross ? 0.05 : 0.24;
      const at = (p, o, h) => [p[0] - u[1] * o, h, p[1] + u[0] * o];
      const from = last && Math.hypot(last[0] - a[0], last[1] - a[1]) < 0.1
        ? [a[0] - u[0] * 0.12, a[1] - u[1] * 0.12]
        : a;
      if (!cross) {
        bed.quad([at(from, 1.7, y), at(b, 1.7, y), at(b, -1.7, y), at(from, -1.7, y)], [0, 1, 0], [
          [0.82, s0 / 2.7],
          [0.82, s1 / 2.7],
          [0.18, s1 / 2.7],
          [0.18, s0 / 2.7],
        ]);
        for (const e of [-1, 1]) {
          const V = [at(from, 1.7 * e, y), at(b, 1.7 * e, y), at(b, 2.7 * e, -0.08), at(from, 2.7 * e, -0.08)];
          const U = [[0.18, s0 / 2.7], [0.18, s1 / 2.7], [0, s1 / 2.7], [0, s0 / 2.7]];
          bed.quad(e > 0 ? V.reverse() : V, [-u[1] * e * 0.3, 0.95, u[0] * e * 0.3], e > 0 ? U.reverse() : U);
        }
      }
      for (const e of [-0.76, 0.76]) {
        const h = y + (cross ? 0.02 : 0.14);
        steel.quad([at(from, e + 0.036, h), at(b, e + 0.036, h), at(b, e - 0.036, h), at(from, e - 0.036, h)], [
          0,
          1,
          0,
        ], [
          [0, 0],
          [0, 0],
          [0, 0],
          [0, 0],
        ]);
        if (!cross) {
          for (const k of [-0.03, 0.03]) {
            steel.quad([at(from, e + k, y), at(b, e + k, y), at(b, e + k, h), at(from, e + k, h)], [
              -u[1] * Math.sign(k),
              0,
              u[0] * Math.sign(k),
            ], [[0, 0], [0, 0], [0, 0], [0, 0]]);
          }
        }
      }
      last = b;
    });
  }
  bed.build(scene, M, 420);
  steel.build(scene, I, 260);
  // товарные вагоны на боковых путях: самые короткие ветки у станции
  const yard = T.x.rail.map((q) => line(q)).filter((P) => {
    const l = Math.hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1]);
    return l > 90 && l < 420;
  }).slice(0, 7);
  yard.forEach((P, n) => {
    if (n % 2) return;
    let left = 34;
    walk(P, 15.2, (a, b, s0, s1, u) => {
      if (left-- < 28 || s1 - s0 < 12.5 || s0 < 16) return;
      const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
      if (city.roadAt(x, z) > 0.1 || city.roadAt(...a) > 0.1 || city.roadAt(...b) > 0.1) return;
      wagon(parts, x, z, Math.atan2(u[0], u[1]), (n + left) % 3);
      const w = 1.5,
        l = 6.6,
        K = [[-w, -l], [w, -l], [w, l], [-w, l]].map(([i, j]) => [
          x + u[1] * i + u[0] * j,
          z - u[0] * i + u[1] * j,
        ]);
      K.forEach((p, i) => city.block(p, K[(i + 1) % 4], 4.2));
    });
  });
}
function wagon(parts, x, z, a, k) {
  const c = ['#6b3f2c', '#4b5d55', '#6f6a60'][k],
    L = [
      box(2.8, 0.3, 13, 0, 1.25, 0, '#2a2a29'),
      box(0.4, 0.3, 14.2, 0, 1.2, 0, '#232322'),
    ];
  for (const e of [-4.6, 4.6]) {
    for (const o of [-0.95, 0.95]) {
      for (const s of [-0.76, 0.76]) {
        L.push(rod([s - 0.06, 0.84, e + o], [s + 0.06, 0.84, e + o], 0.46, '#1e1d1c', 0.46, 12));
      }
      L.push(box(1.6, 0.14, 0.14, 0, 0.84, e + o, '#2b2a28'));
    }
  }
  if (k === 1) { // цистерна
    L.push(paint(new THREE.CylinderGeometry(1.45, 1.45, 11.4, 18).rotateX(Math.PI / 2).translate(0, 2.8, 0), c));
    L.push(rod([0, 4, 0], [0, 4.55, 0], 0.45, '#3c4a44', 0.45, 10), box(0.7, 0.05, 6, 0, 4.32, 0, '#33403b'));
  } else {
    L.push(box(2.9, k ? 2 : 2.75, 12.8, 0, 1.4 + (k ? 1 : 1.375), 0, c));
    for (let i = -6; i <= 6; i++) {
      for (const s of [-1.48, 1.48]) L.push(box(0.09, k ? 2 : 2.7, 0.12, s, 1.4 + (k ? 1 : 1.35), i * 1.04, '#54382b'));
    }
    if (!k) {
      L.push(box(3, 0.2, 13, 0, 4.2, 0, '#55534e'));
      for (const s of [-1.52, 1.52]) L.push(box(0.05, 2.3, 2.1, s, 2.75, 0, '#7a4a35'));
    } else L.push(box(2.5, 0.05, 12.4, 0, 3.42, 0, '#3b3430'));
  }
  parts.push(merge(L).rotateY(a).translate(x, 0.02, z));
}

const wallsOf = (P, y0, y1, color) => { // стены по контуру и плоская крышка
  const V = [], N = [];
  P.forEach((p, i) => {
    const q = P[(i + 1) % P.length],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
      n = [(q[1] - p[1]) / l, 0, -(q[0] - p[0]) / l];
    for (const [a, y] of [[q, y0], [p, y0], [p, y1], [q, y0], [p, y1], [q, y1]]) {
      V.push(a[0], y, a[1]);
      N.push(...n);
    }
  });
  for (const t of THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(...p)), [])) {
    const T = t.map((i) => P[i]);
    if ((T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[2][0] - T[0][0]) * (T[1][1] - T[0][1]) > 0) T.reverse();
    for (const p of T) {
      V.push(p[0], y1, p[1]);
      N.push(0, 1, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return paint(g, color);
};

// ── церковь: корпус по контуру, двускатная крыша, купол или шпиль, кресты, окна ──
function church(parts, P, kind) {
  const F = frameOf(P), a = Math.atan2(F.u[0], F.u[1]), big = F.hv > 5, H = big ? 9 : 5.4, L = [];
  const wall = kind === 1 ? '#c9b08a' : big ? '#eae6da' : '#7f9bb0', roof = kind === 1 ? '#7a3f2e' : '#4b6b58';
  const { hu, hv } = F, gold = '#c99a35';
  parts.push(wallsOf(P, -0.4, H, wall));
  // дальше всё в осях дома: z вдоль
  const w = hv + 0.4, rh = hv * (kind === 1 ? 1.15 : 0.6), l = hu + 0.3;
  const tri = (V) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(V.flat(), 3));
    g.computeVertexNormals();
    return g;
  };
  const q = (A, B, C, D, c) => L.push(paint(tri([A, B, C, A, C, D]), c));
  q([w, H - 0.1, -l], [0, H + rh, -l], [0, H + rh, l], [w, H - 0.1, l], roof);
  q([-w, H - 0.1, l], [0, H + rh, l], [0, H + rh, -l], [-w, H - 0.1, -l], roof);
  L.push(paint(tri([[-hv, H, hu], [hv, H, hu], [0, H + rh, hu]]), wall));
  L.push(paint(tri([[hv, H, -hu], [-hv, H, -hu], [0, H + rh, -hu]]), wall));
  const cross = (x, y, z, s) => {
    L.push(
      box(0.09 * s, 1.5 * s, 0.09 * s, x, y + 0.75 * s, z, gold),
      box(0.8 * s, 0.09 * s, 0.09 * s, x, y + 1.05 * s, z, gold),
    );
    if (kind !== 1) {
      L.push(
        box(0.42 * s, 0.07 * s, 0.07 * s, x, y + 1.27 * s, z, gold),
        box(0.46 * s, 0.07 * s, 0.07 * s, x, y + 0.45 * s, z, gold, 0, 0, -0.4),
      );
    }
  };
  const dome = (x, y, z, r, s = 1) => { // барабан и луковица
    L.push(rod([x, y, z], [x, y + r * 1.7, z], r * 0.8, wall, r * 0.8, 14));
    for (let i = 0; i < 6; i++) {
      const b = (i * Math.PI) / 3;
      L.push(box(r * 0.22, r * 0.95, 0.06, 0, 0, r * 0.8, '#2a3036').rotateY(b).translate(x, y + r * 0.95, z));
    }
    const pts = [[0.8, 0], [1.08, 0.32], [1.16, 0.62], [1, 0.98], [0.62, 1.32], [0.26, 1.62], [0.08, 1.95], [
      0.02,
      2.1,
    ]];
    L.push(
      paint(
        new THREE.LatheGeometry(pts.map(([u, v]) => new THREE.Vector2(u * r, v * r)), 18).translate(x, y + r * 1.7, z),
        gold,
      ),
    );
    cross(x, y + r * 3.7, z, s);
  };
  const tower = Math.min(hv * 0.62, 3.1), T = H + (big ? 9 : 4.5), tz = hu - tower;
  L.push(
    box(tower * 2, T, tower * 2, 0, T / 2 - 0.2, tz, wall),
    box(tower * 2.12, 0.3, tower * 2.12, 0, T, tz, '#d8d2c2'),
  );
  for (const [i, j, r] of [[1, 0, Math.PI / 2], [-1, 0, Math.PI / 2], [0, 1, 0], [0, -1, 0]]) {
    L.push(
      box(
        tower * 0.75,
        tower * 1.4,
        0.08,
        i * (tower + 0.02),
        T - tower * 1.25,
        tz + j * (tower + 0.02),
        '#262c31',
        0,
        r,
      ),
    );
  }
  if (kind === 1) {
    L.push(
      paint(
        new THREE.ConeGeometry(tower * 1.42, tower * 4.2, 4).rotateY(Math.PI / 4).translate(0, T + tower * 2.1, tz),
        roof,
      ),
    );
    cross(0, T + tower * 4.1, tz, 1.1);
  } else {
    L.push(
      paint(
        new THREE.ConeGeometry(tower * 1.5, tower * 1.2, 4).rotateY(Math.PI / 4).translate(0, T + tower * 0.6, tz),
        roof,
      ),
    );
    dome(0, T + tower * 0.7, tz, tower * 0.55, 0.9);
    if (big) {
      dome(0, H + rh * 0.55, -hu * 0.25, Math.min(3, hv * 0.42), 1.3);
      for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        dome(i * hv * 0.55, H + rh * 0.2, -hu * 0.25 + j * hv * 0.55, 0.95, 0.7);
      }
    } else dome(0, H + rh * 0.7, -hu * 0.3, 0.9, 0.8);
  }
  // окна вдоль стен и дверь
  const n = Math.max(2, Math.round(hu / 2.4));
  for (let i = 0; i < n; i++) {
    const z = -hu + ((i + 0.5) * 2 * hu) / n;
    for (const s of [-1, 1]) {
      L.push(
        box(0.08, H * 0.42, 1, s * (hv + 0.03), H * 0.52, z, '#2c343a'),
        box(0.1, 0.16, 1.3, s * (hv + 0.05), H * 0.29, z, '#cfc8b6'),
      );
      L.push(
        paint(
          new THREE.CylinderGeometry(0.5, 0.5, 0.08, 12).rotateZ(Math.PI / 2).translate(s * (hv + 0.03), H * 0.73, z),
          '#2c343a',
        ),
      );
    }
  }
  L.push(
    box(1.7, 2.7, 0.14, 0, 1.3, hu + 0.04, '#4b3324'),
    box(2.6, 0.3, 1.8, 0, 0.05, hu + 0.9, '#8f8b82'),
    box(2.6, 0.16, 1.7, 0, 3.05, hu + 0.85, roof),
  );
  parts.push(merge(L).rotateY(a).translate(F.c[0], 0, F.c[1]));
  return P;
}

const MADE = {
  tower: (x, z, w) => { // водонапорная башня: кирпичная или стальная «рюмка»
    const L = [];
    if (w > 3.6) {
      L.push(
        rod([0, -0.4, 0], [0, 15, 0], w * 0.86, '#9c5a42', w * 0.78, 18),
        rod([0, 15, 0], [0, 15.4, 0], w * 1.1, '#7c4735', w * 1.12, 18),
      );
      L.push(
        rod([0, 15.4, 0], [0, 20.5, 0], w * 1.08, '#a8654b', w * 1.08, 18),
        rod([0, 20.5, 0], [0, 23, 0], w * 1.2, '#4c5a52', 0.3, 18),
      );
      for (let i = 0; i < 6; i++) {
        for (const y of [4, 9, 18]) {
          L.push(box(0.8, 1.5, 0.12, 0, y, w * (y > 15 ? 1.08 : 0.82), '#2a2f33').rotateY((i * Math.PI) / 3));
        }
      }
    } else {
      L.push(
        rod([0, -0.4, 0], [0, 12, 0], 0.62, '#8b9296', 0.62, 14),
        rod([0, 12, 0], [0, 13.6, 0], 0.62, '#8b9296', 1.6, 16),
      );
      L.push(
        rod([0, 13.6, 0], [0, 18.2, 0], 1.6, '#98a0a4', 1.6, 16),
        rod([0, 18.2, 0], [0, 19.2, 0], 1.65, '#6f777b', 0.12, 16),
      );
      for (const s of [-0.2, 0.2]) L.push(rod([s, 0.8, 0.95], [s, 18.6, 1.85], 0.025, '#5c6266', 0.025, 4));
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + 0.78;
        L.push(
          rod(
            [Math.cos(a) * 9, 0, Math.sin(a) * 9],
            [Math.cos(a) * 0.6, 12, Math.sin(a) * 0.6],
            0.02,
            '#4d5154',
            0.02,
            3,
          ),
        );
      }
    }
    return merge(L);
  },
  pipe: (x, z, w, h, kind) => {
    const L = [];
    if (kind === 2) { // силос или бак
      L.push(
        rod([0, -0.3, 0], [0, h, 0], w, '#b4b8b6', w, 22),
        rod([0, h, 0], [0, h + w * 0.45, 0], w * 1.02, '#9da2a1', 0.2, 22),
      );
      for (let y = 2; y < h; y += 2.4) L.push(rod([0, y, 0], [0, y + 0.1, 0], w * 1.012, '#8f9493', w * 1.012, 22));
    } else if (kind === 1) { // вышка связи
      const n = 9, W = (i) => 1.6 - (i / n) * 1.25;
      for (let i = 0; i < n; i++) {
        const y0 = (i * h) / n, y1 = ((i + 1) * h) / n, a = W(i), b = W(i + 1), c = i % 2 ? '#e6e4de' : '#b63a2c';
        for (const [u, v] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
          L.push(rod([u * a, y0, v * a], [u * b, y1, v * b], 0.06, c, 0.06, 4));
          L.push(rod([u * a, y0, v * a], [-v * b, y1, u * b], 0.03, c, 0.03, 3));
        }
      }
      for (const a of [0, 2.1, 4.2]) L.push(box(0.3, 1.8, 0.15, 0, h - 1.4, 0.6, '#e8e8e4').rotateY(a));
    } else {
      const n = 8;
      for (let i = 0; i < n; i++) {
        const k = (t) => w * (1 - 0.42 * t);
        L.push(
          rod(
            [0, (i * h) / n - (i ? 0 : 0.4), 0],
            [0, ((i + 1) * h) / n, 0],
            k(i / n),
            i < n - 3 ? '#8f5743' : i % 2 ? '#d9d5cb' : '#a5382b',
            k((i + 1) / n),
            16,
          ),
        );
      }
      L.push(rod([0, h, 0], [0, h + 0.05, 0], w * 0.5, '#171514', w * 0.5, 14));
    }
    return merge(L);
  },
  memo: (x, z, k) => {
    const L = [box(4.4, 0.3, 4.4, 0, 0.05, 0, '#8b8780'), box(3, 0.3, 3, 0, 0.33, 0, '#a19c92')],
      n = Math.abs(Math.round(x * 3 + z)) % 3;
    if (n === 0) {
      L.push(
        rod([0, 0.4, 0], [0, 6.4, 0], 0.75, '#b9b4a8', 0.42, 4),
        rod([0, 6.4, 0], [0, 7.1, 0], 0.42, '#b9b4a8', 0.02, 4),
        box(0.8, 0.5, 0.1, 0, 1.5, 0.62, '#4a4641'),
      );
    } else if (n === 1) {
      L.push(box(1.1, 1.9, 1.1, 0, 1.4, 0, '#7d5a4e'), box(1.3, 0.15, 1.3, 0, 2.4, 0, '#6b4c42'));
      L.push(
        rod([0, 2.45, 0], [0, 2.95, 0], 0.5, '#4f4a44', 0.3, 10),
        paint(new THREE.SphereGeometry(0.27, 12, 9).scale(1, 1.2, 1).translate(0, 3.2, 0), '#4f4a44'),
      );
    } else {
      L.push(box(3, 2, 0.45, 0, 1.45, 0, '#8d8a84'), box(2.7, 1.6, 0.04, 0, 1.5, 0.24, '#3a3835'));
      for (let i = 0; i < 6; i++) L.push(box(2.1, 0.05, 0.02, 0, 0.95 + i * 0.2, 0.265, '#a8996b'));
    }
    return merge(L);
  },
};

export function buildTown({ scene, city, D, lite, T: maps, relief }) {
  const T = D.town, X = T.x, parts = [], r = rng(414);
  const put = (g, x, z, a = 0) => parts.push(g.rotateY(a).translate(x, 0, z));
  const fences = X.fence.map((q) => line(q, 1)).filter(quay);
  yards({ scene, city, T, lite });
  buildLandmarks({ scene, city, T: maps, relief, lite, fences });
  railway({ scene, city, T, parts });
  for (const q of X.church) {
    const P = line(q, 1);
    if (!ownChurch(P)) church(parts, P, q[0]);
    P.forEach((p, i) => city.block(p, P[(i + 1) % P.length], 20));
  }
  for (const [x, z, w] of X.tower) {
    put(MADE.tower(x, z, w), x, z);
    city.post(x, z, w > 3.6 ? w * 0.86 : 0.7);
  }
  for (const [x, z, w, h, k] of X.pipe) {
    put(MADE.pipe(x, z, w, h, k), x, z);
    city.post(x, z, k === 1 ? 1.7 : w);
  }
  const seen = [];
  for (const [x, z, k] of X.memo) {
    if (seen.some((q) => Math.hypot(q[0] - x, q[1] - z) < 7) || city.roadAt(x, z) > 0.2 || ownMemo(x, z)) continue;
    if (city.B.some((h) => Math.abs(h.x - x) < 60 && inside(x, z, h.p))) continue;
    seen.push([x, z]);
    put(MADE.memo(x, z, k), x, z, r() * 6);
    city.post(x, z, 1.4);
  }
  // платформы: невысокие плиты вдоль путей
  for (const q of X.stand) {
    if (q[0] !== 2) continue;
    const P = line(q, 1);
    let R = P;
    if (P.length < 4 || Math.hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1]) > 6) { // на карте только линия
      const a = P[0],
        b = P.at(-1),
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        n = [(-(b[1] - a[1]) / l) * 1.8, ((b[0] - a[0]) / l) * 1.8];
      R = [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [
        a[0] + n[0],
        a[1] + n[1],
      ]];
    }
    if (area(R) < 0) R = R.slice().reverse();
    parts.push(wallsOf(R, -0.3, 0.32, '#8d8a83'));
    city.floor(R, 0.32);
  }
  // перила мостов
  for (const q of X.bridge) {
    const P = line(q, 1), w = q[0] / 20 + 0.5;
    walk(P, 3, (a, b, s0, s1, u) => {
      for (const e of [-w, w]) {
        const A = [a[0] - u[1] * e, a[1] + u[0] * e], B = [b[0] - u[1] * e, b[1] + u[0] * e];
        for (const y of [0.55, 1.05]) parts.push(rod([A[0], y, A[1]], [B[0], y, B[1]], 0.035, '#7f8b8d', 0.035, 4));
        parts.push(box(0.12, 1.2, 0.12, A[0], 0.5, A[1], '#6f7a7c'));
        city.block(A, B, 1.1);
      }
    });
  }
  // провода и опоры
  for (const q of X.wire) {
    const P = line(q, 1), big = q[0] === 1, H = big ? 21 : 8.6, W = big ? 3.4 : 0.8;
    walk(P, big ? 190 : 46, (a, b, s0, s1, u) => {
      const at = (p, o, y) => [p[0] - u[1] * o, y, p[1] + u[0] * o];
      if (big) {
        for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          parts.push(
            rod(
              [a[0] + i * 1.7, 0, a[1] + j * 1.7],
              [a[0] + i * 0.35, H + 3, a[1] + j * 0.35],
              0.07,
              '#7f8688',
              0.05,
              4,
            ),
          );
          for (let k = 0; k < 5; k++) {
            const w0 = 1.7 - k * 0.27, w1 = 1.7 - (k + 1) * 0.27, y = (k * H) / 5;
            parts.push(
              rod(
                [a[0] + i * w0, y, a[1] + j * w0],
                [a[0] - j * w1, y + H / 5, a[1] + i * w1],
                0.035,
                '#7f8688',
                0.035,
                3,
              ),
            );
          }
        }
      } else parts.push(rod([a[0], -0.3, a[1]], [a[0], H + 0.4, a[1]], 0.15, '#96948c', 0.1, 6));
      parts.push(rod(at(a, -W, H), at(a, W, H), 0.06, '#6f7577', 0.06, 4));
      city.post(a[0], a[1], big ? 1.8 : 0.16);
      for (const o of [-W, 0, W]) { // провисают тремя кусками
        const y = [H, H - (big ? 4 : 0.8), H - (big ? 4 : 0.8), H];
        for (let k = 0; k < 3; k++) {
          const p = (t) => [a[0] + ((b[0] - a[0]) * t) / 3, a[1] + ((b[1] - a[1]) * t) / 3];
          parts.push(rod(at(p(k), o, y[k]), at(p(k + 1), o, y[k + 1]), 0.014, '#26282a', 0.014, 3));
        }
      }
    });
  }
  // кладбища: ряды крестов и плит
  for (const q of X.grave) {
    const P = line(q),
      F = frameOf(P),
      v = [-F.u[1], F.u[0]],
      step = Math.max(3.4, Math.sqrt((4 * F.hu * F.hv) / (lite ? 350 : 900)));
    for (let i = -F.hu + 2; i < F.hu; i += step) {
      for (let j = -F.hv + 2; j < F.hv; j += step) {
        const x = F.c[0] + F.u[0] * i + v[0] * j + r.range(-0.4, 0.4),
          z = F.c[1] + F.u[1] * i + v[1] * j + r.range(-0.4, 0.4),
          k = r();
        if (!inside(x, z, P) || city.walkAt(x, z) > 0.2 || city.roadAt(x, z) > 0.2 || r() < 0.18) continue;
        const L = [box(1, 0.16, 1.9, 0, 0.04, 0.6, '#8d8a80')],
          c = r.pick(['#3c5a72', '#5c5a55', '#7b7a74', '#2e2e30']);
        if (k < 0.55) L.push(box(0.7, 1, 0.14, 0, 0.6, -0.4, c));
        else {L.push(
            box(0.07, 1.5, 0.07, 0, 0.75, -0.4, c),
            box(0.6, 0.07, 0.07, 0, 1.15, -0.4, c),
            box(0.32, 0.05, 0.05, 0, 1.33, -0.4, c),
          );}
        put(merge(L), x, z, Math.atan2(F.u[0], F.u[1]));
      }
    }
  }
  // вывески вокзалов
  for (const [k, x, z] of X.stand) {
    if (k === 2) continue;
    const h = city.B.find((b) => Math.hypot(b.x - x, b.z - z) < 3);
    if (h) boardOn(scene, h, k ? 'АВТОВОКЗАЛ' : 'ВОКЗАЛ', city);
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });
  for (const { geo } of chunks(parts, { cell: 160 })) {
    geo.boundingSphere.radius += 20;
    const o = reach(new THREE.Mesh(geo, mat), 520 + geo.boundingSphere.radius);
    o.castShadow = o.receiveShadow = true;
    scene.add(o);
  }
}
function boardOn(scene, h, text, city) {
  let best = null;
  h.p.forEach((p, i) => {
    const q = h.p[(i + 1) % h.p.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 7) return;
    const n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let d = 60;
    for (let s = 3; s < 60; s += 2) {
      if (city.roadAt(m[0] + n[0] * s, m[1] + n[1] * s) > 0.4) {
        d = s;
        break;
      }
    }
    if (!best || d - l * 0.4 < best.k) best = { k: d - l * 0.4, m, n, l };
  });
  if (!best) return;
  const [c, g] = canvas(512, 80);
  g.fillStyle = '#23374f';
  g.fillRect(0, 0, 512, 80);
  g.fillStyle = '#f1efe6';
  g.font = '800 58px "Helvetica Neue", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 43, 480);
  const w = Math.min(best.l * 0.7, 9),
    o = new THREE.Mesh(
      new THREE.PlaneGeometry(w, w * 0.156).rotateY(Math.atan2(best.n[0], best.n[1])).translate(
        best.m[0] + best.n[0] * 0.3,
        h.top - 0.1 + w * 0.06,
        best.m[1] + best.n[1] * 0.3,
      ),
      new THREE.MeshStandardMaterial({ map: tex(c, { repeat: false }), roughness: 0.6 }),
    );
  o.geometry.computeBoundingSphere();
  scene.add(reach(o, 300));
}

// метки большой карты в другом городе
export function townPlaces(T, city) {
  const far = (L, d) => L.filter((q, i) => L.slice(0, i).every((e) => Math.hypot(e.x - q.x, e.z - q.z) > d));
  return [
    { x: T.spawn[0], z: T.spawn[1], kind: 'home' },
    ...T.x.stand.filter((q) => q[0] < 2).map((q) => ({ x: q[1], z: q[2], kind: q[0] ? 'bus' : 'rail' })),
    ...city.metro.map((L) => ({ x: L[0].x, z: L[0].z, kind: 'metro' })),
    ...far(city.stores.map((q) => ({ x: q.x, z: q.z, kind: 'shop' })), 90),
  ];
}
