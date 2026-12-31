import * as THREE from 'three';
import { canvas, rng, tex } from '../core/utils.js';
import { N } from './daytime.js';

// Магазины за двором: витрина, дверь, козырёк и вывеска. Внутрь зайти нельзя.
// Сами витрины рисует city-details (вид shop), здесь выбираем место и печатаем вывески.
const NAMES = [
  ['ПРОДУКТЫ', '#b3261e'],
  ['АПТЕКА', '#1d7a46'],
  ['ЦВЕТЫ', '#8a2f6b'],
  ['ПАРИКМАХЕРСКАЯ', '#3a3f73'],
  ['ХЛЕБ', '#8a5a22'],
  ['МЯСО', '#8e2020'],
  ['ВЕТКЛИНИКА', '#c4601a'],
  ['СТОМАТОЛОГИЯ', '#1f6d8c'],
  ['ХОЗТОВАРЫ', '#2f5597'],
  ['РЕМОНТ ОБУВИ', '#4a4a48'],
  ['ОПТИКА', '#23527c'],
  ['ОВОЩИ ФРУКТЫ', '#3c7a2a'],
  ['КАФЕ', '#5b3a29'],
  ['ЗООТОВАРЫ', '#c07a12'],
  ['КАНЦТОВАРЫ', '#2a6f97'],
  ['РЕМОНТ ТЕЛЕФОНОВ', '#2b2f33'],
];
export const CAFE = NAMES.findIndex((e) => e[0] === 'КАФЕ');
const HOTEL = [574, 618]; // у гостиницы свой вход и вывеска
const W = 5.6, H = 0.62, Y = 2.86;

// список мест: стена магазина или длинного дома, которая смотрит на дорогу или стоянку
export function shopSpots(B, doors, hit, shut) { // shut: перед дверью сразу проезд или стена соседнего дома
  const r = rng(771), out = [], by = new Map(), key = (x, z) => Math.floor(x / 6) * 4096 + Math.floor(z / 6);
  for (const o of doors) (by.get(key(o[0], o[1])) || by.set(key(o[0], o[1]), []).get(key(o[0], o[1]))).push(o);
  const taken = (x, z) => {
    for (const i of [-6, 0, 6]) {
      for (const j of [-6, 0, 6]) {
        if (by.get(key(x + i, z + j))?.some((o) => Math.hypot(o[0] - x, o[1] - z) < 5.2)) return true;
      }
    }
    return false;
  };
  B.forEach((h) => {
    if (!h.surf || h.own?.bare) return;
    const store = h.st === 3 && h.lv < 5, house = h.st < 2 && h.lv > 4 && r() < 0.34;
    const hut = !!h.hut;
    if (!store && !house && !hut) return;
    if (Math.hypot(h.x - HOTEL[0], h.z - HOTEL[1]) < 60) return;
    const n = h.p.length, walls = [];
    h.p.forEach((p, i) => {
      const q = h.p[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < (house ? 18 : 7)) return;
      const nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l, d = hit((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, nx, nz);
      if (d < (hut ? 14 : house ? 24 : 32)) walls.push({ p, q, l, nx, nz, d });
    });
    walls.sort((a, b) => a.d - b.d);
    let left = hut ? 1 : house ? 2 : Math.min(6, 1 + Math.floor(h.p.length / 6) + h.lv);
    for (const w of walls.slice(0, house ? 1 : 2)) {
      const c = Math.max(1, Math.floor((w.l - 1) / (house ? 11 : 8.2)));
      for (let i = 0; i < c && left; i++) {
        const k = (i + 0.5) / c, x = w.p[0] + (w.q[0] - w.p[0]) * k, z = w.p[1] + (w.q[1] - w.p[1]) * k;
        if (taken(x, z) || shut(x, z, w.nx, w.nz, h)) continue;
        // на жилом доме ниже, чтобы вывеску не закрывал балкон второго этажа
        const own = hut || (store && h.lv === 1 && !i && Math.abs(Math.round(x * 7 + z * 3)) % 5 < 2);
        const k0 = h.shop !== undefined && !i ? h.shop : own ? CAFE : Math.floor(r() * NAMES.length);
        out.push({ x, y: house ? -0.42 : 0, z, nx: w.nx, nz: w.nz, k: k0 });
        left--;
      }
    }
  });
  // рядом две одинаковые вывески не вешаем
  out.forEach((o, i) => {
    const near = out.slice(Math.max(0, i - 6), i).filter((q) => Math.hypot(q.x - o.x, q.z - o.z) < 60).map((q) => q.k);
    for (let g = 0; g < NAMES.length && near.includes(o.k); g++) o.k = (o.k + 5) % NAMES.length;
    o.color = NAMES[o.k][1];
  });
  return out;
}

export function buildSigns(scene, spots, lite) {
  if (!spots.length) return null;
  const w = lite ? 512 : 1024, h = w / 2, row = h / 8, [c, g] = canvas(w, h);
  NAMES.forEach(([t, col], i) => {
    const x = (i % 2) * (w / 2), y = Math.floor(i / 2) * row;
    g.fillStyle = col;
    g.fillRect(x, y, w / 2, row);
    g.fillStyle = 'rgba(255,255,255,.12)';
    g.fillRect(x, y, w / 2, row * 0.12);
    g.fillStyle = '#f3f1ea';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let s = row * 0.74;
    do g.font = `800 ${s}px "Helvetica Neue", Arial, sans-serif`; while (g.measureText(t).width > w * 0.45 && (s -= 1));
    g.fillText(t, x + w / 4, y + row * 0.54);
  });
  const P = [], U = [], I = [], Q = [];
  spots.forEach((o, n) => {
    const x = o.x + o.nx * 0.24, z = o.z + o.nz * 0.24, u0 = (o.k % 2) / 2, v1 = 1 - Math.floor(o.k / 2) / 8;
    for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      P.push(x + o.nz * s * W / 2, Y + o.y + (t - 0.5) * H, z - o.nx * s * W / 2);
      Q.push(o.nx, 0, o.nz);
      U.push(u0 + (s + 1) / 4 * 0.996 + 0.001, v1 - (1 - t) / 8 * 0.98 - 0.001);
    }
    I.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3);
  });
  const e = new THREE.BufferGeometry();
  e.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  e.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3));
  e.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  e.setIndex(I);
  const map = tex(c, { repeat: false });
  const m = new THREE.MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: '#ffffff',
    emissiveIntensity: 0,
    roughness: 0.55,
  });
  const o = new THREE.Mesh(e, m);
  o.frustumCulled = false;
  scene.add(o);
  return { update: () => (m.emissiveIntensity = N.n.value * 0.85) };
}

// Одноэтажные домики у дороги на карте без подписи. Чаще всего это кафе: даём им витрины вместо глухой стены
export function markHuts(B, road) {
  for (const h of B) {
    const n = h.p.length;
    if (h.st !== 5 || h.lv !== 1 || n > 8) continue;
    const X = h.p.map((q) => q[0]), Z = h.p.map((q) => q[1]);
    if (Math.max(...X) - Math.min(...X) > 34 || Math.max(...Z) - Math.min(...Z) > 34) continue;
    h.hut = h.p.some((p, i) => {
      const q = h.p[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < 7) return false;
      const nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l;
      for (let d = 3; d < 14; d += 1.5) if (road((p[0] + q[0]) / 2 + nx * d, (p[1] + q[1]) / 2 + nz * d)) return true;
      return false;
    });
    if (h.hut) h.st = 3;
  }
}
