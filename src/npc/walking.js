import { interval, tick } from './cadence.js';

export function inView(f, cam, far, x, z) {
  return (cam.x - x) ** 2 + (cam.z - z) ** 2 < far ** 2 &&
    Math.abs(cam.y - (f.stand?.y ?? 0)) < (f.stand?.y ? 4 : 45);
}

// Между решениями прохожий идёт по уже выбранному отрезку. Координаты для выстрелов,
// транспорта и круга столкновений совпадают с фигурой даже в пропущенном кадре.
export function walkingStep(f, api, far, dt) {
  const p = f.g.position, c = f.cadence, period = interval(api, p);
  if (
    !period || f.talking || f.med || f.back || (c && f.head !== c.head) ||
    f.g.visible !== inView(f, api.cam, far, p.x, p.z)
  ) {
    return tick(f, 0, dt);
  }
  if (f.path && c && period !== Infinity) {
    // Угол, разворот или пересадка на другую дорожку требуют новой касательной.
    const next = f.s + f.d * f.v * f.m * dt;
    if (f.path !== c.path || f.s < c.start || f.s > c.end || f.d !== c.dir || next < 0.1 || next > f.path.L - 0.1) {
      return tick(f, 0, dt);
    }
  }
  const step = tick(f, period, dt);
  if (step && f.cadence) f.cadence.head = f.head;
  if (!step && f.path && period !== Infinity) {
    const ds = f.s - c.s;
    f.c[0] = p.x += c.ux * ds;
    f.c[1] = p.z += c.uz * ds;
    c.s = f.s;
    f.s += f.d * f.v * f.m * dt;
  }
  return step;
}

export function rememberLeg(f, i, ux, uz) {
  const c = f.cadence;
  c.path = f.path;
  c.start = Math.max(0.1, f.path.S[i - 1]);
  c.end = Math.min(f.path.L - 0.1, f.path.S[i]);
  c.dir = f.d;
  c.s = f.s;
  c.ux = ux;
  c.uz = uz;
}
