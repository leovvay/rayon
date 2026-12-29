// Разметка стоянок большой карты. Земля рисует по этому плану полосы, а машины встают в те же места.
// План считаем по самим линиям карты, поэтому у всех игроков он одинаковый.
export const SLANT = 0.7; // наклон мест в узком кармане: на метр вглубь линия уходит на столько вбок
export const STALL = { along: 6.2, slant: 3.17, one: 2.7, many: 2.7 }; // шаг мест вдоль ряда

// p: контур стоянки, road(x, z): есть ли тут проезжая часть
export function parkPlan(p, road) {
  let e = null;
  for (let i = 0; i < p.length; i++) { // самый тесный прямоугольник вокруг контура
    const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 3) continue;
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const s = p.map((q) => q[0] * u[0] + q[1] * u[1]), t = p.map((q) => q[1] * u[0] - q[0] * u[1]);
    const s0 = Math.min(...s), t0 = Math.min(...t), w = Math.max(...s) - s0, d = Math.max(...t) - t0;
    if (!e || w * d < e.w * e.d) e = { u, s0, t0, w, d };
  }
  if (!e || Math.min(e.w, e.d) < 2.2 || Math.max(e.w, e.d) < 6) return null;
  let { u, w, d } = e, v = [-u[1], u[0]];
  let o = [u[0] * e.s0 + v[0] * e.t0, u[1] * e.s0 + v[1] * e.t0];
  if (w < d) [u, v, w, d] = [v, u, d, w]; // u всегда вдоль длинной стороны
  const kind = d < 4 ? 'along' : d < 5.6 ? 'slant' : d < 13 ? 'one' : 'many';
  if (kind !== 'many') { // ряд стоит у той стороны, где нет улицы
    let k = 0;
    for (let s = 1.5; s < w; s += 3) {
      const x = o[0] + u[0] * s, z = o[1] + u[1] * s;
      for (const out of [0.8, 2.2]) {
        k += road(x - v[0] * out, z - v[1] * out) - road(x + v[0] * (d + out), z + v[1] * (d + out));
      }
    }
    if (k > 0) o = [o[0] + v[0] * d, o[1] + v[1] * d], v = [-v[0], -v[1]];
  }
  const n = Math.max(1, Math.round(d / 16));
  return { o, u, v, w, d, kind, n, step: STALL[kind], code: { along: -3, slant: -2, one: -1 }[kind] ?? -10 - d / n };
}

// место точки на стоянке: сколько вдоль ряда и сколько вглубь
export const onPlan = ({ o, u, v }, x, z) => [
  (x - o[0]) * u[0] + (z - o[1]) * u[1],
  (x - o[0]) * v[0] + (z - o[1]) * v[1],
];

// середины всех мест и куда смотрит машина
export function stalls(e) {
  const T = [], M = e.d / e.n, out = [], k = e.kind;
  if (k === 'many') { for (let i = 0; i < e.n; i++) T.push(i * M + 2.6, (i + 1) * M - 2.6); }
  else T.push(Math.min(k === 'along' ? 1.15 : k === 'slant' ? 2.25 : 2.6, e.d / 2));
  const lean = k === 'slant' ? SLANT : 0;
  const f = k === 'along' ? e.u : [e.v[0] - e.u[0] * lean, e.v[1] - e.u[1] * lean];
  for (const t of T) {
    for (let i = Math.ceil((lean * t) / e.step);; i++) {
      const s = (i + 0.5) * e.step - lean * t;
      if (s > e.w - (k === 'along' ? 2.8 : 1.3)) break;
      if (s < 1.2) continue;
      out.push({
        x: e.o[0] + e.u[0] * s + e.v[0] * t,
        z: e.o[1] + e.u[1] * s + e.v[1] * t,
        a: Math.atan2(-f[1], f[0]),
      });
    }
  }
  return out;
}
