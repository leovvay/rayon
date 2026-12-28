// Шаг обычной симуляции в секундах. И камера, и сам игрок могут оказаться рядом.
export const adaptive = new URLSearchParams(globalThis.location?.search).get('advanced') !== '0';
export function interval({ p, cam }, q) {
  const d2 = Math.min((p.x - q.x) ** 2 + (p.z - q.z) ** 2, (cam.x - q.x) ** 2 + (cam.z - q.z) ** 2);
  return d2 <= 30 ** 2 ? 0 : d2 <= 80 ** 2 ? 1 / 20 : d2 <= 150 ** 2 ? 1 / 5 : d2 <= 300 ** 2 ? 1 : Infinity;
}

// Первый кадр и смена пояса сразу дают ход. Начало следующего разносим по времени,
// не трогая генераторы игры. Остаток до срока и время с прошлого хода считаются отдельно.
let serial = 0;
export function tick(o, period, dt) {
  if (!period) {
    o.cadence = null;
    return dt;
  }
  const c = o.cadence ??= { phase: (++serial * 0.61803398875) % 1, elapsed: 0 };
  if (period !== c.period) {
    c.period = period;
    c.left = period * c.phase;
  } else {
    if (period === Infinity) return 0; // спит, долг не копится
    c.left -= dt;
    if (c.left > 1e-8) {
      c.elapsed += dt;
      return 0;
    }
    c.left = Math.max(0, c.left + period);
  }
  const step = c.elapsed + dt;
  c.elapsed = 0;
  return step;
}
