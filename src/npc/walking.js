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

// Походка. Длина шага растёт со скоростью, нога на земле идёт назад ровно с той же скоростью,
// с какой идёт человек: подошвы не скользят.
const stride = (f) => 1.38 * f.h * (Math.max(f.v, 0.3) / 1.3) ** 0.45,
  hill = (p, c, w) => Math.exp(-(((p - c) / w) ** 2));
export const pace = (f) => (Math.PI * 2 * f.v * f.m) / stride(f);
export const swing = (f) => Math.asin(Math.min(0.6, stride(f) / 4 / (0.9 * f.h))) * f.m;
export const hip = (q, A) => -(Math.sin(q) - 0.07 * Math.sin(3 * q)) * A;
// колено: чуть пружинит, когда вес лёг на ногу, и сгибается, когда нога летит вперёд
export function knee(q) {
  let p = (q / (Math.PI * 2) - 0.25) % 1;
  if (p < 0) p += 1;
  return 0.07 + 0.2 * hill(p, 0.13, 0.08) + 0.98 * hill(p, 0.7, 0.115);
}

// стопа: ставим с пятки, потом она лежит плашмя, в конце шага пятка поднимается, а носок остаётся на земле
const ANKLE = -0.425;
export function foot(m, q, leg, on) {
  let p = (q / (Math.PI * 2) - 0.25) % 1;
  if (p < 0) p += 1;
  const flat = -0.3 * hill(p, 0, 0.07) - 0.3 * hill(p, 1, 0.09) + 0.75 * hill(p, 0.62, 0.13),
    a = Math.max(-0.45, Math.min(0.4, (flat - leg) * on));
  m.rotation.x = a;
  m.position.set(0, ANKLE * (1 - Math.cos(a)), -ANKLE * Math.sin(a));
}
