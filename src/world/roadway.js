// Есть ли в точке дорога или стоянка. Считаем по самим линиям карты, а не по картинке: картинка на слабых телефонах
// крупнее, и от этого магазины вставали бы на разных устройствах в разные места.
const S = 40;

export function makeRoadway(roads, lots) {
  const grid = new Map(),
    put = (x0, z0, x1, z1, o) => {
      for (let i = Math.floor(x0 / S); i <= Math.floor(x1 / S); i++) {
        for (let j = Math.floor(z0 / S); j <= Math.floor(z1 / S); j++) {
          const k = i * 8192 + j;
          (grid.get(k) || grid.set(k, []).get(k)).push(o);
        }
      }
    };
  for (const q of roads) {
    const w = q.w / 2;
    for (let i = 1; i < q.p.length; i++) {
      const [ax, az] = q.p[i - 1], [bx, bz] = q.p[i];
      put(Math.min(ax, bx) - w, Math.min(az, bz) - w, Math.max(ax, bx) + w, Math.max(az, bz) + w, [
        ax,
        az,
        bx - ax,
        bz - az,
        w * w,
      ]);
    }
  }
  for (const p of lots) {
    const X = p.map((q) => q[0]), Z = p.map((q) => q[1]);
    put(Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z), { p });
  }
  return (x, z) =>
    !!grid.get(Math.floor(x / S) * 8192 + Math.floor(z / S))?.some((o) => {
      if (o.p) {
        let c = false;
        for (let i = 0, j = o.p.length - 1; i < o.p.length; j = i++) {
          const [ax, az] = o.p[i], [bx, bz] = o.p[j];
          if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c;
        }
        return c;
      }
      const [ax, az, dx, dz, ww] = o,
        k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))),
        u = x - ax - dx * k,
        v = z - az - dz * k;
      return u * u + v * v < ww;
    });
}
