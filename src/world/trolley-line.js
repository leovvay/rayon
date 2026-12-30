import * as THREE from 'three';
import { box, merge, rod } from '../core/utils.js';
import { streetLines } from '../vehicles/traffic.js';
import { AREA } from './area.js';
import { LAMPS } from './daytime.js';
import { makeRoadway } from './roadway.js';

// Столбы, фонари и троллейбусные провода большой улицы за двором.
// Столбы стоят по обеим сторонам, провода держат длинные кронштейны.
const H = 8.8, WIRE = 5.9, INNER = 294, CHUNK = 12;

export function buildTrolleyLine({ scene, world, city, ends, lite }) {
  const onRoad = makeRoadway(city.roads.filter((r) => r.c < 3), []);
  const masts = [], step = lite ? 38 : 32, seg = lite ? 4 : 7;
  for (const { P, wire } of streetLines(city).filter((q) => q.wire)) {
    let s = 6, cut = true; // cut: новая улица, с прошлым столбом проводов нет
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.05) continue;
      const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      for (; s < l; s += step) {
        if (wire !== true && a[0] + u[0] * s > wire) {
          cut = true;
          continue;
        }
        // h: у дороги с газоном посередине столько метров до середины своей половины
        const h = a[3] ? a[3] - 2 : 0;
        masts.push({ x: a[0] + u[0] * s, z: a[1] + u[1] * s, u, w: Math.min(a[2], b[2]), h, half: a[3] || 0, cut });
        cut = false;
      }
      s -= l;
    }
  }
  const town = (m) => m.x > AREA.x0 + 20 && m.x < AREA.x1 - 20 && m.z > AREA.z0 + 20 && m.z < AREA.z1 - 20;
  const at = (m, o, y) => [m.x - m.u[1] * o, y, m.z + m.u[0] * o];
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  let L = [], n = 0, prev = null;
  const flush = () => {
    if (!L.length) return;
    const g = merge(L);
    g.computeBoundingSphere();
    g.boundingSphere.radius += 25; // высоту земли добавляет видеокарта
    const e = new THREE.Mesh(g, mat);
    scene.add(e);
    L = [];
  };
  const wires = (a, b) => {
    // направление у соседнего куска улицы может быть обратным
    const f = a.u[0] * b.u[0] + a.u[1] * b.u[1] < 0 ? -1 : 1;
    for (const o of lite ? [-3.6, 3.6] : [-3.9, -3.3, 3.3, 3.9]) {
      const e = Math.sign(o);
      L.push(rod(at(a, (o + e * (a.h || 0)) * f, WIRE), at(b, o + e * (b.h || 0), WIRE), 0.014, '#17181a', 0.014, 3));
    }
  };
  const nearest = (m) => ends.reduce((q, e) => (!q || dist(e, m) < dist(q, m) ? e : q), null);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  for (const m of masts) {
    if (m.cut) prev = null;
    const inner = Math.hypot(m.x, m.z) < INNER;
    if (inner || !town(m)) {
      if (inner && prev && !prev.end) { // дошли до двора: дотягиваем до его крайнего столба
        const e = nearest(prev);
        if (e && dist(e, prev) < 60) wires(prev, e);
      }
      prev = inner ? { end: true } : null;
      continue;
    }
    if (prev?.end) {
      const e = nearest(m);
      if (e && dist(e, m) < 60) wires(e, m);
    } else if (prev) wires(prev, m);
    const o = m.w / 2 + 1.3 + m.half;
    for (const k of [-1, 1]) {
      const foot = at(m, o * k, 0);
      // на перекрёстке столб посреди дороги не ставим
      if (city.roadAt(foot[0], foot[2]) > 0.4 || onRoad(foot[0], foot[2])) continue;
      L.push(
        rod(foot, at(m, o * k, H), 0.15, '#8f8f8a', 0.09, seg),
        rod(at(m, o * k, H - 0.05), at(m, (o - 2) * k, H + 0.45), 0.045, '#8f8f8a', 0.04, 4),
        box(0.6, 0.12, 0.26, 0, 0, 0, '#3a3d40').rotateY(-Math.atan2(m.u[0] * k, -m.u[1] * k))
          .translate(...at(m, (o - 2.2) * k, H + 0.47)),
        rod(at(m, o * k, WIRE + 0.35), at(m, (3 + m.h) * k, WIRE + 0.35), 0.04, '#6f7274', 0.03, 4),
        rod(at(m, o * k, WIRE + 1.7), at(m, (4.4 + m.h) * k, WIRE + 0.37), 0.012, '#1c1d1f', 0.012, 3),
      );
      for (const w of [3.3, 3.9]) {
        L.push(rod(at(m, (w + m.h) * k, WIRE + 0.35), at(m, (w + m.h) * k, WIRE), 0.02, '#2c2e30', 0.02, 3));
      }
      world.circle(foot[0], foot[2], 0.17);
      const lamp = at(m, (o - 2.2) * k, H + 0.4);
      LAMPS.push([lamp[0], lamp[2], H + 0.4, 0]);
    }
    prev = m;
    if (++n % CHUNK === 0) flush();
  }
  flush();
  const line = masts.filter((m) => Math.hypot(m.x, m.z) >= INNER && town(m));
  // здесь обычные уличные фонари уже не нужны
  return { count: n, covers: (x, z) => line.some((m) => Math.hypot(m.x - x, m.z - z) < step * 0.6 + m.w / 2 + m.half) };
}
