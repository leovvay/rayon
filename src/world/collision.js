import { ObstacleGrid, SurfaceGrid } from './obstacles.js';

// столкновения: стены отрезками, стволы и столбы кругами
export class World {
  constructor() {
    this.segs = [];
    this.circles = [];
    this.wallGrid = new ObstacleGrid(true);
    this.circleGrid = new ObstacleGrid(false);
    this.stairs = null;
    this.ground = () => 0;
    this.plats = [];
    this.surfs = [];
    this.platforms = new SurfaceGrid();
    this.roofs = new SurfaceGrid();
    this.grad = () => [0, 0];
  }
  seg(a, b, y0 = -5, y1 = 99, cam = true) {
    this.segs.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1], y0, y1, cam });
  }
  ring(r, y0, y1) {
    r.forEach((p, i) => this.seg(p, r[(i + 1) % r.length], y0, y1));
  }
  circle(x, z, r) {
    this.circles.push([x, z, r]);
  }
  removeSeg(s) {
    this.wallGrid.remove(this.segs, s);
  }
  removeCircle(c) {
    this.circleGrid.remove(this.circles, c);
  }
  platformsAt(x, z) {
    return this.platforms.at(this.plats, x, z);
  }
  // Результат живёт до следующего запроса к той же сетке.
  wallsAlong(x0, z0, x1, z1) {
    return this.wallGrid.query(this.segs, Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
  }
  trunksAlong(x0, z0, x1, z1) {
    return this.circleGrid.query(this.circles, Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
  }
  obb(x, z, hx, hz, a, y1 = 99) { // повёрнутый прямоугольник
    const c = Math.cos(a),
      s = Math.sin(a),
      P = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]);
    P.forEach((p, i) => {
      this.seg(p, P[(i + 1) % 4], -5, y1, false);
      this.segs.at(-1).mid = [x, z];
    });
  }
  resolve(p, r, wheels = false) {
    for (let k = 0; k < 3; k++) {
      let hit = false;
      let walls = this.wallGrid.near(this.segs, p, r, wheels);
      for (let i = 0; i < walls.length;) {
        const index = walls[i++], s = this.segs[index];
        if (p.y < s.y0 || p.y > s.y1 - (s.low || 0) || (wheels && s.car)) continue;
        const dx = s.bx - s.ax, dz = s.bz - s.az, L = dx * dx + dz * dz;
        let t = ((p.x - s.ax) * dx + (p.z - s.az) * dz) / L;
        if (s.gaps && through(s, t * Math.sqrt(L), p.y)) continue;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = p.x - s.ax - dx * t, ez = p.z - s.az - dz * t, d = Math.hypot(ex, ez);
        if (d < r && d > 1e-6) {
          p.x += (ex / d) * (r - d);
          p.z += (ez / d) * (r - d);
          hit = true;
          walls = this.wallGrid.near(this.segs, p, r, wheels, index);
          i = 0;
        }
      }
      let circles = this.circleGrid.near(this.circles, p, r, wheels);
      for (let i = 0; i < circles.length;) {
        const index = circles[i++], c = this.circles[index];
        const ex = p.x - c[0], ez = p.z - c[1], R = r + c[2];
        if (wheels && (c.man || c.loose)) continue;
        if (Math.abs(ex) > R || Math.abs(ez) > R) continue;
        const d = Math.hypot(ex, ez);
        if (d < R && d > 1e-6) {
          p.x += (ex / d) * (R - d);
          p.z += (ez / d) * (R - d);
          hit = true;
          circles = this.circleGrid.near(this.circles, p, r, wheels, index);
          i = 0;
        }
      }
      if (!hit) break;
    }
  }
  // доля пути камеры до первой стены
  ray(x0, z0, x1, z1, y) {
    let best = 1;
    const rx = x1 - x0, rz = z1 - z0;
    const walls = this.wallsAlong(x0, z0, x1, z1);
    for (const i of walls) {
      const s = this.segs[i];
      if (!s.cam || y < s.y0 || y > s.y1) continue;
      const sx = s.bx - s.ax, sz = s.bz - s.az, den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((s.ax - x0) * sz - (s.az - z0) * sx) / den, u = ((s.ax - x0) * rz - (s.az - z0) * rx) / den;
      if (t > 0 && t < best && u >= 0 && u <= 1) best = t;
    }
    return best;
  }
  surf(ring, y) {
    const X = ring.map((p) => p[0]), Z = ring.map((p) => p[1]);
    this.surfs.push({ ring, y, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) });
  }
  height(x, z, y) {
    if (this.stairs) {
      const h = this.stairs(x, z, y);
      if (h !== null) return h;
    }
    let h = this.ground(x, z);
    for (const p of this.platformsAt(x, z)) {
      const dx = x - p.x, dz = z - p.z, u = Math.abs(dx * p.c - dz * p.s), v = Math.abs(dx * p.s + dz * p.c);
      if (u < p.hx && v < p.hz) h = Math.max(h, p.y);
    }
    for (const s of this.roofs.at(this.surfs, x, z)) {
      const top = s.at ? s.at(x, z) : s.y; // at: куча обломков, высота своя в каждой точке
      if (top > h && top <= y + 0.62 && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && inside(x, z, s.ring)) h = top;
    }
    return h;
  }
}
// дыра в стене до самого пола: в неё можно войти
const through = (s, a, y) => {
  for (const g of s.gaps) if (a > g[0] && a < g[1] && y > g[2] && y < g[3]) return true;
  return false;
};
export function distSeg(x, z, a, b) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
export function inside(x, z, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], zi = ring[i][1], xj = ring[j][0], zj = ring[j][1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
