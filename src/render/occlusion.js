import { relief } from '../world/terrain.js';
import { cityWalls } from './occluders.js';
import { makePortals } from './portals.js';

const PAD = 4;
const key = (i, j) => i * 4096 + j;

// PVS для соседних клеток. Ноль — возможно видно. Иначе записан номер
// стены, за которой ВСЯ целевая клетка с запасом PAD для любой точки
// исходной клетки. Высота и видимость самой стены проверяются в кадре.
function cover(cell, id, w, u, depth, extent, size, reach) {
  if (w.floor || depth <= extent + 1 || w.w <= extent || id > 65535) return;
  // В осях стены проекция клетки лежит в квадрате ±extent.
  // Минимальный наклон от любой точки глаза к каждому из двух торцов.
  const slope = (edge) => edge / (depth + (edge > 0 ? extent : -extent));
  const left = slope(w.w + u - extent), right = slope(w.w - u - extent), r = extent + PAD;
  const l = w.w - r * (1 + Math.abs(left)), h = w.w - r * (1 + Math.abs(right));
  const side = 2 * reach + 1;
  for (let j = -reach; j <= reach; j++) {
    for (let i = -reach; i <= reach; i++) {
      const d = -depth - size * (w.nx * i + w.nz * j);
      if (d <= r) continue;
      const x = u + size * (w.nz * i - w.nx * j);
      if (l + x + left * d <= 0 || h - x + right * d <= 0) continue;
      cell.pvs ??= new Uint16Array(side * side);
      cell.pvs[(j + reach) * side + i + reach] = id;
    }
  }
}

function bake(walls) {
  // Внутри двора глухой торец дома бывает всего 10 м. Во внешнем городе
  // целые кварталы закрыты длинными стенами, и хватает крупной сетки.
  const district = { cells: new Map(), size: 6, reach: 10 }, city = { cells: new Map(), size: 24, reach: 5 };
  for (let n = 0; n < walls.length; n++) {
    const w = walls[n];
    const { cells, size, reach } = w.owner ? city : district;
    const dx = Math.abs(w.nz) * w.w + 100, dz = Math.abs(w.nx) * w.w + 100;
    const extent = (Math.abs(w.nx) + Math.abs(w.nz)) * size / 2;
    for (let j = Math.floor((w.z - dz) / size); j <= Math.floor((w.z + dz) / size); j++) {
      for (let i = Math.floor((w.x - dx) / size); i <= Math.floor((w.x + dx) / size); i++) {
        const x = (i + 0.5) * size - w.x, z = (j + 0.5) * size - w.z;
        const depth = w.nx * x + w.nz * z, u = w.nz * x - w.nx * z;
        if (depth < -extent || depth > 80 || Math.abs(u) > w.w + 48) continue;
        const k = key(i, j);
        let cell = cells.get(k);
        if (!cell) cells.set(k, cell = { walls: [], pvs: null, i, j, size, reach });
        cell.walls.push(w);
        cover(cell, n + 1, w, u, depth, extent, size, reach);
      }
    }
  }
  return [district, city];
}

// Четыре плоскости тени от прямоугольника. Проверяем расстояние
// до каждой всей сферой, а не только луч к её центру.
function project(w, eye, y, near) {
  const x = eye.x - w.x, z = eye.z - w.z;
  const depth = w.nx * x + w.nz * z, u = w.nz * x - w.nx * z;
  if (depth <= near) return false;
  w.depth = depth;
  w.left = (w.w + u) / depth;
  w.right = (w.w - u) / depth;
  w.leftNorm = Math.sqrt(1 + w.left * w.left);
  w.rightNorm = Math.sqrt(1 + w.right * w.right);
  w.low = (y - w.bottom) / depth;
  w.high = (w.top - y) / depth;
  w.lowNorm = Math.sqrt(1 + w.low * w.low);
  w.highNorm = Math.sqrt(1 + w.high * w.high);
  return true;
}

function behind(w, c, r, eyeY) {
  const x = w.x - c.x, z = w.z - c.z;
  const d = w.nx * x + w.nz * z;
  if (d <= r) return false;
  const u = w.nx * z - w.nz * x;
  if (
    w.w + u + w.left * d <= w.leftNorm * r || w.w - u + w.right * d <= w.rightNorm * r ||
    c.y - w.bottom + w.low * d <= w.lowNorm * r || w.top - c.y + w.high * d <= w.highNorm * r
  ) return false;
  if (!w.floor) return true;
  // Дом с проёмами. Вся проекция должна поместиться в одну глухую
  // полосу. Верхняя оценка радиуса учитывает наклон и ближний край сферы.
  const span = d + w.depth, dy = c.y - eyeY;
  const y = eyeY + dy * w.depth / span - w.bottom;
  const pad = (w.depth + Math.abs(dy) * w.depth / span) * r / (span - r) + 0.03;
  const row = Math.floor((y - w.lintel) / w.floor);
  return (row < 0 || y - pad > row * w.floor + w.lintel) &&
    ((row + 1) * w.floor >= w.top - w.bottom - 0.01 || y + pad < (row + 1) * w.floor + w.sill);
}

export function makeOcclusion({ city, stair, flat, flat2 }, facades) {
  const walls = facades?.walls ? facades.walls.slice() : [];
  if (city) cityWalls(city, walls);
  const grids = bake(walls), active = [], portals = makePortals(stair, flat, flat2);
  let cell, y, interior;
  const occluded = ({ center: c, radius }) => {
    const r = radius + 0.15;
    if (radius < 0 || !Number.isFinite(c.x + c.y + c.z + r)) return false;
    if (interior && interior(c, r)) return true;
    if (r <= PAD && cell) {
      const { i, j, size, reach } = cell;
      const a = Math.floor(c.x / size) - i, b = Math.floor(c.z / size) - j;
      if (Math.abs(a) <= reach && Math.abs(b) <= reach) {
        const id = cell.pvs[(b + reach) * (2 * reach + 1) + a + reach];
        if (id) {
          const w = walls[id - 1];
          if (w.active && y > w.bottom && y < w.top && c.y - r > w.bottom && c.y + r < w.top) return true;
        }
      }
    }
    for (let k = 0; k < active.length; k++) if (behind(active[k], c, r, y)) return true;
    return false;
  };
  return {
    walls,
    // Кусок города может выключиться при смене тумана даже у неподвижной камеры.
    changed: () => active.some((w) => w.owner && !w.owner.visible) || portals.changed(),
    prepare(cam, frustum) {
      for (const w of active) w.active = false;
      active.length = 0;
      const eye = cam.position, m = cam.projectionMatrix.elements;
      const near = cam.near * Math.sqrt(1 + ((1 + Math.abs(m[8])) / m[0]) ** 2 + ((1 + Math.abs(m[9])) / m[5]) ** 2);
      if (!cam.isPerspectiveCamera || !(near < 1)) return null;
      y = eye.y + relief.e0;
      cell = null;
      for (const { cells, size } of grids) {
        const here = cells.get(key(Math.floor(eye.x / size), Math.floor(eye.z / size)));
        if (!here) continue;
        if (here.pvs && !cell) cell = here;
        for (const w of here.walls) {
          if ((w.owner && !w.owner.visible) || !frustum.intersectsSphere(w.bounds)) continue;
          if (!project(w, eye, y, Math.max(near, 0.4))) continue;
          w.active = true;
          active.push(w);
        }
      }
      interior = portals.prepare(eye, y, near, frustum);
      return active.length || interior ? occluded : null;
    },
  };
}
