import { relief } from '../world/terrain.js';

export const advanced = typeof location === 'undefined' || new URLSearchParams(location.search).get('advanced') !== '0';

// Берём панели, которые реально попали в пачки building.wall. Не замыкаем
// контур дома по карте: в нём нет ни арок, ни входа в подъезд.
export function facadeWalls(kinds) {
  const columns = [];
  for (const [key, { geo, matrices }] of kinds) {
    if (!/^p(blank|w[123])\|/.test(key)) continue;
    const { aS, aO, aRev } = geo.attributes;
    const width = aS.getX(0), floor = aS.getY(0);
    // У плоских панелей нет выреза, а у объёмных не полагаемся
    // на заглублённое стекло: закрыты только полосы между окнами.
    const windows = aRev.count > 6 && aO.getZ(0) > aO.getX(0);
    let c;
    for (let i = 0; i < matrices.length; i += 16) {
      const x = matrices[i + 12], y = matrices[i + 13], z = matrices[i + 14];
      if (c && x === c.ax && z === c.az && Math.abs(y - c.end) < 0.001) {
        c.end = y + floor;
        continue;
      }
      c = {
        ax: x,
        az: z,
        bx: x + matrices[i] * width,
        bz: z + matrices[i + 2] * width,
        start: y,
        end: y + floor,
        lift: relief.at(x, z),
        floor: windows ? floor : 0,
        sill: aO.getY(0),
        lintel: aO.getW(0),
      };
      columns.push(c);
    }
  }
  // Соседние пролёты одного фасада могут иметь разные типы панелей.
  const key = (x, z) => Math.round(x * 1000) + '/' + Math.round(z * 1000);
  const starts = new Map(), walls = [];
  for (const c of columns) {
    const k = key(c.ax, c.az);
    if (!starts.has(k)) starts.set(k, []);
    starts.get(k).push(c);
  }
  for (const c of columns) {
    const dx = c.bx - c.ax, dz = c.bz - c.az;
    c.next = starts.get(key(c.bx, c.bz))?.find((q) =>
      q.floor === c.floor && (!q.floor || (q.sill === c.sill && q.lintel === c.lintel)) &&
      q.start === c.start && q.end === c.end && Math.abs(q.lift - c.lift) < 0.000001 &&
      Math.abs(dx * (q.bz - q.az) - dz * (q.bx - q.ax)) < 0.00001 && dx * (q.bx - q.ax) + dz * (q.bz - q.az) > 0
    );
    if (c.next) c.next.joined = true;
  }
  for (const c of columns) {
    if (c.joined) continue;
    let q = c;
    while (q.next) q = q.next;
    const wall = rectangle(c.ax, c.az, q.bx, q.bz, c.lift + c.start, c.lift + c.end);
    if (!wall) continue;
    if (c.floor) {
      wall.floor = c.floor;
      wall.sill = c.sill;
      wall.lintel = c.lintel;
    }
    walls.push(wall);
  }
  return walls;
}

// Дальний город: до lean.onUpload доступны вершины настоящих стен.
// В city.js каждая стена — четыре вершины, нижнее ребро на отметке -1.2.
// Храним ссылку на кусок города: если его скрыли по дальности, он больше не закрывает обзор.
export function cityWalls(city, walls) {
  for (const { o } of city.parts) {
    if (o.material !== city.wall) continue;
    const p = o.geometry.attributes.position.array;
    if (!p) continue;
    for (let i = 0; i + 11 < p.length; i += 3) {
      if (
        Math.abs(p[i + 1] + 1.2) > 0.001 || p[i + 4] !== p[i + 1] || p[i + 7] < 6 ||
        p[i + 10] !== p[i + 7] || p[i + 6] !== p[i + 3] || p[i + 8] !== p[i + 5] ||
        p[i + 9] !== p[i] || p[i + 11] !== p[i + 2]
      ) continue;
      const ax = p[i], az = p[i + 2], bx = p[i + 3], bz = p[i + 5];
      if ((bx - ax) ** 2 + (bz - az) ** 2 < 144) continue;
      const a = relief.at(ax, az), b = relief.at(bx, bz);
      const wall = rectangle(ax, az, bx, bz, Math.max(a, b) + p[i + 1], Math.min(a, b) + p[i + 7], o);
      if (wall) walls.push(wall);
    }
  }
}

// Ось u идёт вдоль стены, n смотрит наружу. Уступаем края на стыках панелей.
function rectangle(ax, az, bx, bz, bottom, top, owner = null) {
  const dx = bx - ax, dz = bz - az, length = Math.sqrt(dx * dx + dz * dz);
  if (length < 5 || top - bottom < 2) return null;
  return {
    x: (ax + bx) / 2,
    z: (az + bz) / 2,
    nx: -dz / length,
    nz: dx / length,
    w: length / 2 - 0.15,
    bottom,
    top,
    floor: 0,
    owner,
    bounds: {
      center: { x: (ax + bx) / 2, y: (bottom + top) / 2, z: (az + bz) / 2 },
      radius: Math.hypot(length, top - bottom) / 2,
    },
  };
}
