// Проезды сквозь дома. На карте дорога в таком месте идёт прямо через контур дома:
// значит, в жизни там арка. Находим оба её торца, ширину и высоту.
import { inside } from './collision.js';

const near = (x, z, P) => { // ближайшая стена: [номер, расстояние вдоль неё, расстояние до неё, длина]
  let best = null;
  P.forEach((p, i) => {
    const q = P[(i + 1) % P.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1;
    const s = Math.max(0, Math.min(l, ((x - p[0]) * dx + (z - p[1]) * dz) / l));
    const d = Math.hypot(x - p[0] - (dx * s) / l, z - p[1] - (dz * s) / l);
    if (!best || d < best[2]) best = [i, s, d, l];
  });
  return best;
};

// возвращает дом → [{ a, b: торцы { i: стена, s: середина }, w, H }]
export function findArches(B, roads) {
  const size = 80, grid = new Map(), out = new Map();
  for (const h of B) {
    if (h.lv < 3 || h.st > 3) continue;
    const X = h.p.map((p) => p[0]),
      Z = h.p.map((p) => p[1]),
      o = { h, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) };
    for (let i = Math.floor(o.x0 / size); i <= Math.floor(o.x1 / size); i++) {
      for (let j = Math.floor(o.z0 / size); j <= Math.floor(o.z1 / size); j++) {
        const k = i * 4096 + j;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(o);
      }
    }
  }
  const add = (h, c, w, A, Z, len) => {
    const l = Math.hypot(Z[0] - A[0], Z[1] - A[1]);
    if (len < 5 || len > 45 || l < len * 0.93) return;
    const a = near(...A, h.p), b = near(...Z, h.p), ux = (Z[0] - A[0]) / l, uz = (Z[1] - A[1]) / l;
    if (a[0] === b[0] || a[2] > 2 || b[2] > 2) return;
    const wide = c < 3 ? Math.min(5, Math.max(3.8, w * 0.8)) : 2.8;
    const end = ([i, s, , L], sign) => {
      const p = h.p[i], q = h.p[(i + 1) % h.p.length];
      // стена должна стоять поперёк проезда, и проём целиком помещаться в ней
      const nx = (q[1] - p[1]) / L, nz = -(q[0] - p[0]) / L;
      if ((ux * nx + uz * nz) * sign < 0.8 || L < wide + 1.4) return null;
      return { i, s: Math.max(wide / 2 + 0.7, Math.min(L - wide / 2 - 0.7, s)) };
    };
    const e = end(a, -1), f = end(b, 1);
    if (!e || !f) return;
    const L = out.get(h) || out.set(h, []).get(h);
    const clash = (u, v) => u.i === v.i && Math.abs(u.s - v.s) < 9;
    if (L.some((o) => clash(o.a, e) || clash(o.b, f) || clash(o.a, f) || clash(o.b, e))) return;
    L.push({ a: e, b: f, w: wide, H: c < 3 ? 4.4 : 2.55 });
  };
  for (const q of [...roads].sort((x, y) => x.c - y.c)) {
    if (q.c > 3) continue;
    const seen = new Set();
    q.p.forEach((p, i) => {
      const a = q.p[Math.max(0, i - 1)], n = Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 30) || 1;
      for (let k = 1; k <= n; k++) {
        const x = a[0] + ((p[0] - a[0]) * k) / n, z = a[1] + ((p[1] - a[1]) * k) / n;
        for (const o of grid.get(Math.floor(x / size) * 4096 + Math.floor(z / size)) || []) seen.add(o);
      }
    });
    for (const { h, x0, x1, z0, z1 } of seen) {
      let run = null, len = 0;
      const stop = () => {
        if (run) add(h, q.c, q.w, run[0], run[1], len);
        run = null;
        len = 0;
      };
      for (let i = 1; i < q.p.length; i++) {
        const a = q.p[i - 1], b = q.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 0.5));
        for (let k = 0; k <= n; k++) {
          const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n;
          if (x < x0 || x > x1 || z < z0 || z > z1 || !inside(x, z, h.p)) {
            stop();
            continue;
          }
          if (run) len += Math.hypot(x - run[1][0], z - run[1][1]), run[1] = [x, z];
          else run = [[x, z], [x, z]];
        }
      }
      stop();
    }
  }
  return out;
}

// точка под сводом?
export const underArch = (h, x, z) => !!h.arch?.some((r) => inside(x, z, r));
