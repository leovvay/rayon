// Общий список сломанного: что разнёс один, то же ломается у всех, кто на серваке.
// Посылки могут теряться, поэтому свежая поломка висит в них секунду с лишним, а всё моё целое время напоминаем
// небольшими кусками: так его увидит и тот, кто зашёл позже. Вещь ищем по месту: списки на разных устройствах разные.
// Строка: [вид, x, z, куда, сила или высота, свежая ли], всё в десятых долях.
const HOLD = 1300, // сколько поломка висит в посылках, мс
  AGAIN = 7000, // как часто напоминаем, мс
  PAGE = 12, // строк в одной посылке
  LIFE = 240000, // чуть меньше, чем чинится само
  SEEN = 20000;

export function makeBroken({ kinds, poke, crowd }) {
  const mine = new Map(), seen = new Map(), queue = [];
  let out = [], last = 0, next = 0, turn = 0, busy = false, quiet = false, known = 0;
  const id = (r) => r[0] + ',' + r[1] + ',' + r[2] + (r[0] === 6 ? ',' + r[4] : '');
  return {
    // чужую старую поломку показываем молча, без звона и осколков
    get quiet() {
      return quiet;
    },
    get count() {
      return [mine.size, queue.length, out.length];
    },
    // сломалось у меня: dx, dz куда ударили, v сила удара (у окна высота)
    tell(kind, x, z, dx = 0, dz = 0, v = 0) {
      if (busy) return;
      const r = [kind, x, z, Math.atan2(dx, dz), v].map((q, i) => i ? Math.round(q * 10) : q);
      mine.set(id(r), { r, at: performance.now() });
      if (mine.size > 90) mine.delete(mine.keys().next().value);
      if (crowd()) queue.push([...r, 1]);
    },
    // что положить в посылку; null значит нечего
    get rows() {
      return out.length ? out.map((q) => q.r) : null;
    },
    update() {
      const n = performance.now(), gap = n - last, many = crowd(), was = out.length;
      last = n;
      if (gap > 200) { for (const q of out) q.end += gap; } // игра подвисла: посылки тоже ждали
      out = out.filter((q) => n < q.end);
      if (!many) {
        queue.length = 0;
        known = 0;
        return;
      }
      if (many > known) next = Math.min(next, n + 1500); // кто-то зашёл: покажем ему всё поскорее
      known = many;
      let more = false;
      if (!queue.length && !out.length && n > next) {
        for (const [k, q] of mine) if (n - q.at > LIFE) mine.delete(k);
        const L = [...mine.values()];
        if (turn >= L.length) turn = 0;
        queue.push(...L.slice(turn, turn + PAGE).map((q) => [...q.r, 0]));
        turn += PAGE;
        next = n + (turn < L.length ? HOLD : AGAIN);
      }
      while (queue.length && out.length < PAGE) {
        out.push({ r: queue.shift(), end: n + HOLD });
        more = true;
      }
      if (more || out.length !== was) poke();
    },
    // посылка от другого игрока
    read(L) {
      if (!Array.isArray(L) || L.length > PAGE) return;
      const n = performance.now();
      for (const r of L) {
        if (!Array.isArray(r) || r.length !== 6 || !r.every((q) => Number.isInteger(q) && Math.abs(q) < 1e6)) continue;
        const k = id(r), t = seen.get(k), f = kinds[r[0]];
        if (!f || (t && n - t < SEEN)) continue;
        seen.delete(k);
        seen.set(k, n);
        if (seen.size > 500) seen.delete(seen.keys().next().value);
        busy = true;
        quiet = !r[5];
        try {
          const a = r[3] / 10;
          // далеко от меня стен ещё нет: попробуем при следующем напоминании
          if (!f(r[1] / 10, r[2] / 10, Math.sin(a), Math.cos(a), Math.max(-30, Math.min(120, r[4] / 10)))) {
            seen.delete(k);
          }
        } finally {
          busy = quiet = false;
        }
      }
    },
  };
}
