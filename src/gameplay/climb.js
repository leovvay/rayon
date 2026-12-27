// Лазание: запрыгнуть на капот, перемахнуть забор, подтянуться на гараж. Всё на кнопке прыжка.
import { inside } from '../world/collision.js';
import { deck } from '../vehicles/car-models.js';

const LOW = 1.35, // до этой высоты запрыгивает махом, выше цепляется руками
  HIGH = 3.05,
  ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

export function makeClimb({ world, autos, closed }) {
  let on = null, last = null;
  // верх машины под точкой
  const car = (x, z, y0, y1) => {
    let b = null;
    for (const o of autos.cars) {
      if (Math.abs(o.pos.x - x) > 3.4 || Math.abs(o.pos.z - z) > 3.4 || Math.abs(o.pos.y - y1) > 5) continue;
      const [u, w] = autos.L(o, x, z);
      if (u < o.S.r || u > o.S.f || Math.abs(w) > o.S.W) continue;
      const y = o.pos.y + deck(o.S, u);
      if (y > y0 && y <= y1 && (!b || y > b.y)) b = { y, o };
    }
    return b;
  };
  const floor = (x, z, y) => {
    const h = world.height(x, z, y), c = car(x, z, h, y + 0.36);
    return c ? c.y : h;
  };
  const free = (x, z, y) => {
    const q = { x, y: y + 0.08, z };
    world.resolve(q, 0.26);
    return Math.hypot(q.x - x, q.z - z) < 0.12;
  };
  // крыша или машина в точке: самая низкая из тех, до которых дотянется
  const ledge = (x, z, y0, y1) => {
    let b = car(x, z, y0, y1);
    for (const s of world.surfs) {
      if (s.y <= y0 || s.y > y1 || (b && s.y > b.y) || x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
      if (inside(x, z, s.ring)) b = { y: s.y, o: null };
    }
    return b;
  };
  function seek(p, dx, dz, far) {
    if (closed(p)) return null;
    for (let d = 0.1; d <= far; d += 0.07) {
      const b = ledge(p.x + dx * d, p.z + dz * d, p.y + 0.42, p.y + HIGH);
      if (!b) continue;
      const x = p.x + dx * (d + 0.42), z = p.z + dz * (d + 0.42), y = b.o ? (car(x, z, p.y, b.y + 0.7)?.y ?? b.y) : b.y;
      if (!free(x, z, Math.max(y, b.y)) && !b.o) return null;
      return { x, z, y, edge: d, h: y - p.y, car: b.o };
    }
    // забор: тонкая стенка, за которой можно встать
    let F = null;
    for (const s of world.segs) {
      if (s.car || s.y1 < p.y + 0.42 || s.y1 > p.y + 2.55 || s.y0 > p.y + 0.6) continue;
      const sx = s.bx - s.ax, sz = s.bz - s.az, den = dx * sz - dz * sx;
      if (Math.abs(den) < 1e-6) continue;
      const t = ((s.ax - p.x) * sz - (s.az - p.z) * sx) / den, u = ((s.ax - p.x) * dz - (s.az - p.z) * dx) / den;
      if (t > 0 && t < far && u > -0.02 && u < 1.02 && (!F || t < F.t)) F = { t, y: s.y1 };
    }
    if (!F) return null;
    for (const d of [0.5, 0.8, 1.2]) {
      const x = p.x + dx * (F.t + d), z = p.z + dz * (F.t + d), g = floor(x, z, F.y);
      if (F.y - g > 3.2) return null;
      if (world.ray(p.x + dx * (F.t + 0.05), p.z + dz * (F.t + 0.05), x, z, F.y + 0.3) < 1) return null;
      if (free(x, z, g)) return { x, z, y: g, top: F.y, edge: F.t, h: F.y - p.y, over: true };
    }
    return null;
  }
  const C = {
    get on() {
      return on;
    },
    floor,
    seek,
    // пробуем залезть; dx, dz: куда смотрим или идём
    go(p, dx, dz, air = false) {
      if (on) return false;
      const q = seek(p, dx, dz, air ? 0.62 : 0.85);
      if (!q) return false;
      const low = q.h <= LOW;
      on = {
        ...q,
        low,
        dx,
        dz,
        t: 0,
        T: low ? 0.42 + q.h * 0.16 : 1.15 + Math.max(0, q.h - 2) * 0.2,
        x0: p.x,
        y0: p.y,
        z0: p.z,
        k: 0,
      };
      if (q.car) on.rel = [...autos.L(q.car, q.x, q.z), q.y - q.car.pos.y];
      return true;
    },
    stop() {
      on = null;
    },
    // двигает игрока; true, пока лезет
    step(p, dt) {
      if (!on) return false;
      const o = on;
      o.t += dt;
      const k = o.k = Math.min(1, o.t / o.T), top = o.top ?? o.y;
      if (o.car) { // машина могла поехать
        const q = autos.W(o.car, o.rel[0], o.rel[2], o.rel[1]);
        o.x = q.x;
        o.y = q.y;
        o.z = q.z;
      }
      const near = Math.max(0, o.edge - 0.3);
      let f, y;
      if (o.low) {
        f = ease((k - 0.12) / 0.88);
        y = k < 0.55
          ? o.y0 + (top + 0.1 - o.y0) * ease(k / 0.55)
          : top + 0.1 + (o.y - top - 0.1) * ease((k - 0.55) / 0.45);
        p.x = o.x0 + (o.x - o.x0) * f;
        p.z = o.z0 + (o.z - o.z0) * f;
      } else {
        // прыжок к краю, повис, подтянулся, перенёс тело
        const hang = Math.max(o.y0, top - 1.98), a = ease(k / 0.24), up = ease((k - 0.36) / 0.44);
        f = ease((k - 0.66) / 0.34);
        y = o.y0 + (hang - o.y0) * a + (top + 0.05 - hang) * up;
        if (f > 0) y += (o.y - top - 0.05) * f;
        const nx = o.x0 + o.dx * near, nz = o.z0 + o.dz * near;
        p.x = o.x0 + (nx - o.x0) * a + (o.x - nx) * f;
        p.z = o.z0 + (nz - o.z0) * a + (o.z - nz) * f;
      }
      p.y = y;
      if (k < 1) return true;
      p.y = floor(p.x, p.z, o.y + 0.3);
      on = null;
      last = null;
      return true;
    },
    // стоим на машине: едем вместе с ней. Возвращает её скорость
    ride(p) {
      const c = car(p.x, p.z, p.y - 0.3, p.y + 0.3);
      if (!c) {
        last = null;
        return 0;
      }
      const o = c.o;
      if (last?.o === o) {
        const q = autos.W(o, last.u, 0, last.w);
        p.x += q.x - last.x;
        p.z += q.z - last.z;
        p.y += o.pos.y - last.y;
      }
      const [u, w] = autos.L(o, p.x, p.z);
      last = { o, u, w, x: p.x, y: o.pos.y, z: p.z };
      return Math.hypot(o.vx, o.vz);
    },
  };
  return C;
}
