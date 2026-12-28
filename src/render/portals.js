import { relief } from '../world/terrain.js';

// Оси каждой комнаты совпадают с осями фасада. Уступаем у стен и
// расширяем проёмы: на пороге, при смене комнаты и около стекла не режем.
const EDGE = 0.22;

function roomInWorld(g, room) {
  const m = g.matrix.elements;
  const ox = m[12], oz = m[14], ux = m[0], uz = m[2], nx = m[8], nz = m[10];
  const X = (x, z) => ox + x * ux + z * nx, Z = (x, z) => oz + x * uz + z * nz;
  const { x0, x1, z0, z1 } = room;
  // Стены поднимаются вершинным шейдером. Не используем комнаты
  // с заметным перепадом рельефа как ровную коробку.
  const y = relief.at(X(x0, z0), Z(x0, z0));
  for (const x of [x0, (x0 + x1) / 2, x1]) {
    for (const z of [z0, (z0 + z1) / 2, z1]) {
      if (Math.abs(relief.at(X(x, z), Z(x, z)) - y) > 0.08) return null;
    }
  }
  const openings = [];
  function side(list, alongX, sign, plane) {
    if (!list) return;
    for (const [a, b, low, high] of list) {
      const x = alongX ? (a + b) / 2 : plane, z = alongX ? plane : (a + b) / 2;
      openings.push({
        alongX,
        sign,
        plane,
        a: a - EDGE,
        b: b + EDGE,
        low: low + y - EDGE,
        high: high + y + EDGE,
        bounds: {
          center: { x: X(x, z), y: (low + high) / 2 + y, z: Z(x, z) },
          radius: Math.hypot((b - a) / 2 + EDGE, (high - low) / 2 + EDGE),
        },
      });
    }
  }
  side(room.front, true, 1, z1);
  side(room.back, true, -1, z0);
  side(room.left, false, -1, x0);
  side(room.right, false, 1, x1);
  return { g, ox, oz, ux, uz, nx, nz, x0, x1, z0, z1, y0: room.y0 + y, y1: room.y1 + y, openings };
}

export function makePortals(...interiors) {
  const rooms = [], visible = [];
  for (const o of interiors) {
    if (!o?.g) continue;
    for (const room of o.g.userData.rooms || []) {
      const q = roomInWorld(o.g, room);
      if (q) rooms.push(q);
    }
  }
  let room;
  const hidden = (c, r) => {
    const q = room, dx = c.x - q.ox, dz = c.z - q.oz;
    const x = dx * q.ux + dz * q.uz, z = dx * q.nx + dz * q.nz;
    if (
      x + r >= q.x0 && x - r <= q.x1 && z + r >= q.z0 && z - r <= q.z1 &&
      c.y + r >= q.y0 && c.y - r <= q.y1
    ) return false;
    // Снаружи достаточно пересечь хотя бы одну пирамиду проёма.
    for (let k = 0; k < visible.length; k++) {
      const p = visible[k], d = p.sign * ((p.alongX ? z : x) - p.plane);
      if (d < -r) continue;
      const u = p.alongX ? x : z;
      if (
        u - p.a + d * p.left < -r * p.leftNorm || p.b - u + d * p.right < -r * p.rightNorm ||
        c.y - p.low + d * p.down < -r * p.downNorm || p.high - c.y + d * p.up < -r * p.upNorm
      ) continue;
      return false;
    }
    return true;
  };
  return {
    changed: () => room && !room.g.visible,
    prepare(eye, y, near, frustum) {
      visible.length = 0;
      room = null;
      const margin = Math.max(EDGE, near + 0.1);
      for (const q of rooms) {
        if (!q.g.visible || y <= q.y0 + margin || y >= q.y1 - margin) continue;
        const dx = eye.x - q.ox, dz = eye.z - q.oz;
        const x = dx * q.ux + dz * q.uz, z = dx * q.nx + dz * q.nz;
        if (x <= q.x0 + margin || x >= q.x1 - margin || z <= q.z0 + margin || z >= q.z1 - margin) continue;
        room = q;
        for (const p of q.openings) {
          if (!frustum.intersectsSphere(p.bounds)) continue;
          const d = p.sign * (p.plane - (p.alongX ? z : x)), u = p.alongX ? x : z;
          p.left = (u - p.a) / d;
          p.right = (p.b - u) / d;
          p.down = (y - p.low) / d;
          p.up = (p.high - y) / d;
          p.leftNorm = Math.sqrt(1 + p.left * p.left);
          p.rightNorm = Math.sqrt(1 + p.right * p.right);
          p.downNorm = Math.sqrt(1 + p.down * p.down);
          p.upNorm = Math.sqrt(1 + p.up * p.up);
          visible.push(p);
        }
        return hidden;
      }
      return null;
    },
  };
}
