// Нос и корма легковой машины: выгнуты в плане и в профиль, а фары одним стеклом огибают угол.
// Кузов, бамперы, решётка и стёкла гнутся одной и той же формулой, поэтому ничего не отходит и не проваливается.
import * as THREE from 'three';
import { clamp, lerp, merge, paint, smooth } from '../core/utils.js';

const END = 0.5; // на последних пятидесяти сантиметрах
// на сколько закруглён нос и насколько круто, то же у кормы, и как сильно завален назад край капота
const PLAN = {
  city: [0.15, 2.3, 0.1, 2.5, 0.055],
  race: [0.11, 2.3, 0.07, 2.5, 0.055],
  p911: [0.23, 2.3, 0.15, 2.4, 0.05],
  lambo: [0.24, 1.5, 0.07, 2.2, 0.02],
};
export function bender(o) {
  const race = o.face === 'sport', [na, np, ra, rp, back] = PLAN[race ? o.kind : 'city'] || PLAN.race;
  if (!(['modern', 'octavia'].includes(o.face) || race) || o.med || !o.top) return null;
  const { r, f, W } = o, up = o.up || 0, T1 = o.top.at(-1)[1], T0 = o.top[0][1], a0 = f - END, b0 = r + END;
  // на сколько точка уходит внутрь: углы сильнее всего, край капота чуть назад, низ бампера подобран
  const move = (x, y, z) => {
    const u = clamp(Math.abs(z) / W, 0, 1);
    if (x > a0) {
      return -smooth(a0, f, x) *
        (na * Math.pow(u, np) + back * smooth(T1 - 0.26, T1 + 0.02, y) +
          0.045 * smooth(0.46, 0.27, y - up));
    }
    if (x < b0) {
      return smooth(b0, r, x) *
        (ra * Math.pow(u, rp) + 0.05 * smooth(T0 - 0.34, T0, y) + 0.04 * smooth(0.44, 0.27, y - up));
    }
    return 0;
  };
  move.near = (x) => x > a0 || x < b0;
  return move;
}
// Гнёт готовую сетку. Широкие плоские детали сначала режет поперёк, иначе решётка осталась бы доской
export function bendGeo(g, move, step = 0.17) {
  if (!g || !move) return g;
  if (g.index) g = g.toNonIndexed();
  const names = Object.keys(g.attributes), A = names.map((k) => g.attributes[k].array), P = g.attributes.position.array;
  const out = names.map(() => []), W = names.map((k) => g.attributes[k].itemSize), ip = names.indexOf('position');
  const get = (i) => A.map((a, k) => [...a.subarray(i * W[k], i * W[k] + W[k])]);
  const mid = (p, q) => p.map((v, k) => v.map((e, i) => (e + q[k][i]) / 2));
  const put = (T) => {
    for (const v of T) for (let k = 0; k < v.length; k++) for (const e of v[k]) out[k].push(e);
  };
  const cut = (T, n) => {
    const ex = (k) => Math.max(T[0][ip][k], T[1][ip][k], T[2][ip][k]) - Math.min(T[0][ip][k], T[1][ip][k], T[2][ip][k]);
    const sz = ex(2) / step, sy = ex(1) / 0.13;
    if (!n || Math.max(sz, sy) < 1) return put(T);
    // режем самое длинное ребро вдоль той стороны, где деталь шире допустимого
    const c = sz > sy ? 2 : 1, z = T.map((v) => v[ip][c]);
    let b = 0;
    for (let i = 1; i < 3; i++) if (Math.abs(z[i] - z[(i + 1) % 3]) > Math.abs(z[b] - z[(b + 1) % 3])) b = i;
    const p = T[b], q = T[(b + 1) % 3], s = T[(b + 2) % 3], m = mid(p, q);
    cut([p, m, s], n - 1);
    cut([m, q, s], n - 1);
  };
  for (let i = 0; i < P.length / 3; i += 3) {
    const T = [get(i), get(i + 1), get(i + 2)];
    if (T.some((v) => move.near(v[ip][0]))) cut(T, 9);
    else put(T);
  }
  const e = new THREE.BufferGeometry();
  names.forEach((k, i) => e.setAttribute(k, new THREE.Float32BufferAttribute(out[i], W[i])));
  bendPoints(e.attributes.position.array, move, e.attributes.normal?.array);
  return e;
}
export function bendPoints(P, move, N) {
  const h = 0.004;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    if (!move.near(x)) continue;
    const d = move(x, y, z);
    if (N) { // нормаль поворачивается вместе с поверхностью
      const k = N[i] / (1 + (move(x + h, y, z) - d) / h),
        ny = N[i + 1] - k * (move(x, y + h, z) - d) / h,
        nz = N[i + 2] - k * (move(x, y, z + h) - d) / h,
        l = Math.hypot(k, ny, nz) || 1;
      N[i] = k / l;
      N[i + 1] = ny / l;
      N[i + 2] = nz / l;
    }
    P[i] = x + d;
  }
}
// Лента вокруг угла машины: s от 0 (ближе к середине носа) до 1 (на крыле).
// z0: где начинается от середины, L: сколько заходит на крыло, lo и hi: низ и верх по ходу ленты
export function corner(o, side, end, z0, L, lo, hi, e, color, from = 0, to = 1) {
  const X = end > 0 ? o.f + 0.01 : o.r - 0.014, H = side(end > 0 ? o.f : o.r, 0.6), Q = [], n = 16;
  // сначала сама дуга: поперёк носа, потом по крылу, у самого угла точки чаще
  const at = (s) => {
    const k = (H - z0) / (H - z0 + L);
    if (s <= k) return [X + end * e, z0 + (H - z0) * (s / k), 0];
    const v = Math.pow((s - k) / (1 - k), 1.35);
    return [X - end * L * v, 0, 1];
  };
  for (let i = 0; i <= n; i++) {
    const s = lerp(from, to, i / n), [x, z, w] = at(s), a = lo(s, x), b = hi(s, x);
    Q.push([x, a, w ? side(x, a) + e : z], [x, b, w ? side(x, b) + e : z]);
  }
  const L2 = [];
  for (const m of [1, -1]) {
    const P = [],
      N = [],
      nor = (i) => {
        const a = Q[Math.max(0, i - 1) * 2],
          b = Q[Math.min(n, i + 1) * 2],
          dx = b[0] - a[0],
          dz = b[2] - a[2],
          l = Math.hypot(dx, dz) || 1;
        let nx = dz / l, nz = -dx / l;
        if (nx * end + nz < 0) [nx, nz] = [-nx, -nz];
        return [nx, 0, nz * m];
      };
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [Q[i * 2], Q[i * 2 + 1], Q[i * 2 + 2], Q[i * 2 + 3]],
        T = [[a, i], [b, i], [c, i + 1], [c, i + 1], [b, i], [d, i + 1]];
      if (m * end < 0) [T[1], T[2], T[4], T[5]] = [T[2], T[1], T[5], T[4]];
      for (const [p, j] of T) {
        P.push(p[0], p[1], p[2] * m);
        N.push(...nor(j));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    L2.push(paint(g, color));
  }
  return merge(L2);
}
