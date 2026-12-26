import { inside } from './collision.js';

// Тропинки, которых нет на карте, но которые протаптывают ноги: вокруг торцов домов,
// от конца каждой оборванной дорожки до ближайшей другой, напрямик к ларькам и лавкам.
const ROOM = 270; // дальше земля уже городская
const REACH = 42;
const HALF = 300;
const WALLS = [[-151, -1.8], [-149.8, 1.7], [-115.6, 86.2], [-101.5, 104.4]]; // каменные стенки и ограды, которых нет в данных карты

const nearest = (line, x, z) => {
  let best = [1e9, 0, 0];
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best[0]) best = [d, px, pz];
  }
  return best;
};

// Тропы через горки. Люди срезают там, где в обход по дорожкам намного дальше, чем напрямик по склону.
// Берём точки на дорожках у склонов, считаем путь в обход и оставляем самые выгодные прямые.
function slopeTrails(roads, relief, houses, blocked, add) {
  const shops = houses.filter((h) => h.levels < 5);
  const STEP = 5, X = [], Z = [], link = [], grid = new Map(), at = relief.at;
  const cell = (x, z) => Math.floor(x / STEP) * 4096 + Math.floor(z / STEP);
  const join = (a, b) => {
    const d = Math.hypot(X[a] - X[b], Z[a] - Z[b]);
    link[a].push([b, d]);
    link[b].push([a, d]);
  };
  const around = (x, z, R, f) => {
    const n = Math.ceil(R / STEP);
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j <= n; j++) for (const k of grid.get(cell(x + i * STEP, z + j * STEP)) || []) f(k);
    }
  };
  for (const r of roads) {
    if (r.k === 'secondary' || r.k === 'residential') continue; // с проезжей части тропа не начинается
    let prev = -1;
    for (let i = 0; i < r.p.length; i++) {
      const a = r.p[Math.max(0, i - 1)],
        b = r.p[i],
        n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP));
      for (let k = i ? 1 : n; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n;
        if (Math.abs(x) > ROOM || Math.abs(z) > ROOM) {
          prev = -1;
          continue;
        }
        const me = X.push(x) - 1;
        Z.push(z);
        link.push([]);
        if (prev >= 0) join(prev, me);
        around(x, z, 3.2, (o) => o !== prev && Math.hypot(X[o] - x, Z[o] - z) < 3.2 && join(o, me));
        const c = cell(x, z);
        if (!grid.has(c)) grid.set(c, []);
        grid.get(c).push(me);
        prev = me;
      }
    }
  }
  // сколько идти в обход, дальше LIMIT не ищем
  const LIMIT = 150,
    walk = (from) => {
      const D = new Map([[from, 0]]), ring = Array.from({ length: LIMIT + 1 }, () => []);
      ring[0].push(from);
      for (let d = 0; d <= LIMIT; d++) {
        for (let q = 0; q < ring[d].length; q++) {
          const a = ring[d][q], da = D.get(a);
          if (Math.floor(da) < d) continue;
          for (const [b, l] of link[a]) {
            const v = da + l;
            if (v < LIMIT && v < (D.get(b) ?? 1e9)) {
              D.set(b, v);
              ring[Math.floor(v)].push(b);
            }
          }
        }
      }
      return D;
    };
  const cars = roads.filter((r) => r.k === 'secondary' || r.k === 'residential');
  const overRoad = (a, b) =>
    cars.some((r) => r.p.some((q, i) => i && cross([X[a], Z[a]], [X[b], Z[b]], r.p[i - 1], q)));
  const found = [];
  for (let a = 0; a < X.length; a++) {
    const [gx, gz] = relief.grad(X[a], Z[a]);
    let steep = Math.hypot(gx, gz) > 0.07;
    for (const [i, j] of [[7, 0], [-7, 0], [0, 7], [0, -7]]) {
      steep ||= Math.hypot(...relief.grad(X[a] + i, Z[a] + j)) > 0.12;
    }
    if (!steep) continue;
    let D = null;
    around(X[a], Z[a], 46, (b) => {
      if (b <= a) return;
      const l = Math.hypot(X[b] - X[a], Z[b] - Z[a]);
      if (l < 9 || l > 46) return;
      const dh = Math.abs(at(X[a], Z[a]) - at(X[b], Z[b]));
      if (dh < 1.1 || dh / l < 0.07) return;
      D ||= walk(a);
      const gain = (D.get(b) ?? LIMIT) - l;
      if (gain < 14 || gain < l * 0.6) return;
      found.push([gain - l * 0.4 + dh * 3, a, b, l]);
    });
  }
  found.sort((p, q) => q[0] - p[0]);
  const taken = [];
  for (const [, a, b, l] of found) {
    if (taken.length >= 26) break;
    const mx = (X[a] + X[b]) / 2, mz = (Z[a] + Z[b]) / 2;
    if (
      shops.some((h) => nearest(h.p, mx, mz)[0] < 16) ||
      taken.some((t) =>
        Math.hypot(t[0] - mx, t[1] - mz) < 25 || Math.hypot(t[2] - X[a], t[3] - Z[a]) < 7 ||
        Math.hypot(t[4] - X[b], t[5] - Z[b]) < 7
      )
    ) continue;
    // не вдоль готовой дорожки и не поперёк нескольких
    let close = 0;
    for (let t = 4; t < l - 4; t += 2) {
      const x = X[a] + ((X[b] - X[a]) * t) / l, z = Z[a] + ((Z[b] - Z[a]) * t) / l;
      let d = 9;
      around(x, z, 4, (k) => d = Math.min(d, Math.hypot(X[k] - x, Z[k] - z)));
      if (d < 3.4) close++;
    }
    if (close > 1 || overRoad(a, b) || blocked([X[a], Z[a]], [X[b], Z[b]])) continue;
    taken.push([mx, mz, X[a], Z[a], X[b], Z[b]]);
    add([[X[a], Z[a]], [X[b], Z[b]]], true);
  }
  // рядом с длинной лестницей всегда есть голая полоса: с коляской, на велике и просто бегом
  for (const r of roads) {
    if (r.k !== 'steps') continue;
    const a = r.p[0], b = r.p.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (
      l < 7 || shops.some((h) => nearest(h.p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)[0] < 13) || Math.abs(a[0]) > ROOM ||
      Math.abs(a[1]) > ROOM || r.p.length > 3
    ) continue;
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    for (const s of [1, -1]) {
      const P = [[-2.5, 0.6], [1, 3], [l / 2, 3.5], [l - 1, 3], [l + 2.5, 0.6]].map((
        [t, o],
      ) => [a[0] + u[0] * t - u[1] * o * s, a[1] + u[1] * t + u[0] * o * s]);
      if (P.slice(1).some((q, i) => blocked(P[i], q)) || houses.some((h) => nearest(h.p, ...P[2])[0] < 6)) continue;
      if (roads.some((q) => q !== r && nearest(q.p, ...P[2])[0] < 2.6)) continue;
      add(P, true);
      break;
    }
  }
}

const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
const cross = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

// общая дорожка пешеходов и велосипедов: длинная, асфальтовая и всю дорогу рядом с большой улицей
export function besideStreet(p, D) {
  const big = D.roads.filter((r) => r.k === 'secondary');
  const own = p.filter((q) => Math.abs(q[0]) < HALF && Math.abs(q[1]) < HALF);
  let l = 0;
  for (let i = 1; i < own.length; i++) l += Math.hypot(own[i][0] - own[i - 1][0], own[i][1] - own[i - 1][1]);
  return l > 300 && own.every((q) => big.some((r) => nearest(r.p, ...q)[0] < 20));
}

export function findShortcuts(D, places = [], relief = null) {
  const near = (p) => Math.abs(p[0]) < ROOM && Math.abs(p[1]) < ROOM;
  const houses = D.buildings.filter((b) => b.p.some(near));
  const boxes = houses.map((h) => {
    const x = h.p.map((q) => q[0]), z = h.p.map((q) => q[1]);
    return [h.p, Math.min(...x) - 1.2, Math.max(...x) + 1.2, Math.min(...z) - 1.2, Math.max(...z) + 1.2];
  });
  const blocked = (a, b) => {
    for (const f of D.fences) for (let i = 1; i < f.p.length; i++) if (cross(a, b, f.p[i - 1], f.p[i])) return true;
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8);
    for (let i = 0; i <= n; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n;
      if (WALLS.some((w) => Math.hypot(w[0] - x, w[1] - z) < 1.6)) return true;
      for (const [ring, x0, x1, z0, z1] of boxes) {
        if (x < x0 || x > x1 || z < z0 || z > z1) continue;
        for (const [dx, dz] of [[0, 0], [1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]]) {
          if (inside(x + dx, z + dz, ring)) return true;
        }
      }
    }
    return false;
  };
  const lines = D.roads.map((r) => r.p), made = [];
  const add = (p, slope = false) => {
    // чуть изгибаем: по линейке никто не ходит
    const o = [p[0]];
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], l = Math.hypot(bx - ax, bz - az);
      if (l > 9) {
        const k = Math.sin(ax * 3.1 + bz * 1.7) * Math.min(1.1, l * 0.05), nx = -(bz - az) / l, nz = (bx - ax) / l;
        const q = [(ax + bx) / 2 + nx * k, (az + bz) / 2 + nz * k];
        if (!blocked(p[i - 1], q) && !blocked(q, p[i])) o.push(q);
      }
      o.push(p[i]);
    }
    const line = o.map((q) => q.map((v) => Math.round(v * 10) / 10));
    lines.push(line);
    made.push({ k: 'path', p: line, trodden: true, slope });
  };
  // от точки до ближайших дорожек, до двух штук в разные стороны
  const reach = (p, count, own = null) => {
    const list = lines.filter((l) => l !== own).map((l) => nearest(l, ...p)).sort((a, b) => a[0] - b[0]);
    if (!list.length || (count === 1 && list[0][0] < 2.5)) return;
    const taken = [];
    for (const [d, x, z] of list) {
      if (d > REACH || taken.length >= count) break;
      if (d < 2.5) {
        taken.push([x, z]);
        continue;
      }
      const u = [(x - p[0]) / d, (z - p[1]) / d];
      if (
        taken.some((t) => {
          const l = Math.hypot(t[0] - p[0], t[1] - p[1]) || 1;
          return Math.hypot(t[0] - x, t[1] - z) < 14 || ((t[0] - p[0]) * u[0] + (t[1] - p[1]) * u[1]) / l > 0.3;
        }) || blocked(p, [x, z])
      ) continue;
      taken.push([x, z]);
      add([p, [x, z]]);
    }
  };

  // торцы жилых домов: вдоль стены и дальше к дорожкам с обеих сторон
  for (const h of houses) {
    if (h.levels < 5) continue;
    const n = h.p.length - (String(h.p[0]) === String(h.p.at(-1)) ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const a = h.p[i], b = h.p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 9 || l > 19 || !near(a) || !near(b)) continue;
      const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      const s = inside(mx - uz * 1.5, mz + ux * 1.5, h.p) ? 1 : -1, out = 3.4;
      const at = (t) => [a[0] + ux * t + uz * s * out, a[1] + uz * t - ux * s * out];
      const A = at(-2), B = at(l + 2);
      if (blocked(A, B) || lines.some((q) => nearest(q, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2)[0] < 5)) continue;
      add([A, B]);
      const own = lines.at(-1);
      reach(A, 1, own);
      reach(B, 1, own);
    }
  }
  for (const p of places) if (near(p)) reach(p, 2);
  // оборванные дорожки
  for (const r of D.roads) {
    if (r.k !== 'footway' && r.k !== 'path' && r.k !== 'service') continue;
    for (const p of [r.p[0], r.p.at(-1)]) if (near(p)) reach(p, 1, r.p);
  }
  if (relief) slopeTrails([...D.roads, ...made], relief, houses, blocked, add);
  return made;
}
