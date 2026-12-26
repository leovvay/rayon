// По чему можно скользить: перила, парапеты, лавки, низкие заборы, края плит и бортиков.
// Всё берём из стен и площадок мира, вручную перечислять не надо.
import { clamp } from '../core/utils.js';

const CELL = 6, key = (i, j) => i * 4096 + j;

export function makeEdges(world, extra = []) {
  let grid = null;
  const list = [];
  const add = (ax, az, ay, bx, bz, by, steel, of = null) => {
    const l = Math.hypot(bx - ax, bz - az);
    if (l < 0.7) return;
    const e = { ax, az, ay, bx, bz, by, l, ux: (bx - ax) / l, uz: (bz - az) / l, steel, of };
    list.push(e);
    const n = Math.ceil(l / (CELL / 2));
    let was = -1;
    for (let k = 0; k <= n; k++) {
      const q = key(
        Math.floor((ax + ((bx - ax) * k) / n) / CELL) + 2048,
        Math.floor((az + ((bz - az) * k) / n) / CELL) + 2048,
      );
      if (q === was) continue;
      was = q;
      grid.has(q) ? grid.get(q).push(e) : grid.set(q, [e]);
    }
  };
  const build = () => {
    grid = new Map();
    for (const s of world.segs) {
      if (s.car || s.man || s.loose || s.y1 < 0.25 || s.y1 > 1.25 || s.y0 > 0.3) continue;
      let nx = 0, nz = 0;
      if (s.mid && s.y1 < 0.6) { // лавка: доска идёт по сиденью, а не по воздуху перед ним
        const mx = s.mid[0] - (s.ax + s.bx) / 2, mz = s.mid[1] - (s.az + s.bz) / 2, d = Math.hypot(mx, mz) || 1;
        nx = (mx / d) * 0.13;
        nz = (mz / d) * 0.13;
      }
      add(s.ax + nx, s.az + nz, s.y1, s.bx + nx, s.bz + nz, s.y1, s.y1 > 0.82, s);
    }
    for (const p of world.plats) {
      const at = (u, v) => [p.x + u * p.c + v * p.s, p.z - u * p.s + v * p.c],
        P = [at(-p.hx, -p.hz), at(p.hx, -p.hz), at(p.hx, p.hz), at(-p.hx, p.hz)];
      P.forEach((a, i) => add(...a, p.y, ...P[(i + 1) % 4], p.y, false));
    }
    for (const s of world.surfs) {
      if (s.y < 0.14 || s.y > 1.6) continue;
      s.ring.forEach((a, i) => {
        const b = s.ring[(i + 1) % s.ring.length];
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1.6) add(a[0], a[1], s.y, b[0], b[1], s.y, false);
      });
    }
    for (const e of extra) add(...e);
  };
  const near = (x, z, fn) => {
    if (!grid) build();
    const I = Math.floor(x / CELL) + 2048, J = Math.floor(z / CELL) + 2048;
    for (let i = I - 1; i <= I + 1; i++) {
      for (let j = J - 1; j <= J + 1; j++) for (const e of grid.get(key(i, j)) || []) fn(e);
    }
  };
  return {
    list,
    build,
    // на какую грань сейчас можно запрыгнуть: x, y, z доски и её скорость
    snap(x, y, z, vx, vz, R = 0.5) {
      const v = Math.hypot(vx, vz);
      let best = null;
      if (v < 1.1) return null;
      near(x, z, (e) => {
        if (e.of?.gone) return;
        const s = (x - e.ax) * e.ux + (z - e.az) * e.uz;
        if (s < -0.15 || s > e.l + 0.15) return;
        const along = (vx * e.ux + vz * e.uz) / v;
        if (Math.abs(along) < 0.42) return; // летит поперёк: просто перепрыгивает
        const left = along > 0 ? e.l - s : s;
        if (left < 0.25) return;
        const px = x - e.ax - e.ux * s, pz = z - e.az - e.uz * s, d = Math.hypot(px, pz);
        const dy = y - (e.ay + ((e.by - e.ay) * s) / e.l);
        if (d > R || dy < -0.34 || dy > 0.2) return;
        const w = d + Math.abs(dy) * 0.7 - Math.abs(along) * 0.3;
        if (!best || w < best.w) best = { w, e, s: clamp(s, 0, e.l), dir: Math.sign(along), along: Math.abs(along) };
      });
      return best;
    },
    // перила сварены из кусков: где кончился один, едем по следующему
    next(e, dir, y) {
      const x = dir > 0 ? e.bx : e.ax, z = dir > 0 ? e.bz : e.az;
      let best = null;
      near(x, z, (q) => {
        if (q === e || q.of?.gone) return;
        for (const d of [1, -1]) {
          const X = d > 0 ? q.ax : q.bx, Z = d > 0 ? q.az : q.bz, Y = d > 0 ? q.ay : q.by;
          const gap = Math.hypot(X - x, Z - z), c = (q.ux * e.ux + q.uz * e.uz) * d * dir;
          if (gap > 0.4 || c < 0.72 || Math.abs(Y - y) > 0.3) continue;
          const w = gap + (1 - c);
          if (!best || w < best.w) best = { w, e: q, dir: d };
        }
      });
      return best;
    },
  };
}
