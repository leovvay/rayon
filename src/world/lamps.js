import * as THREE from 'three';
import { relief } from './terrain.js';

// Уличные фонари: лампу гасит пуля или взрыв, а лёгкий столб вдоль городской улицы машина сносит, и он падает.
// Столбы с проводами держат троллейбусную линию: они остаются стоять, бьётся только лампа.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  C = 16, // клетка поиска, м
  TOUGH = 6, // с какой скорости машина сносит столб, м/с
  HEAL = 260,
  FAR = 170,
  ARM = 1.9, // вылет кронштейна
  TOP = 8.8;

const grid = () => {
  const cells = new Map();
  return {
    add(x, z, v) {
      const k = Math.floor(x / C) + ',' + Math.floor(z / C);
      (cells.get(k) || cells.set(k, []).get(k)).push(v);
    },
    around(x, z, R, f) {
      for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) {
        for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) {
          for (const v of cells.get(i + ',' + j) || []) f(v);
        }
      }
    },
  };
};

export function makeLamps({ scene, world, night, renderer, parked, fx, api }) {
  const bulbs = grid(), posts = grid(), dark = [], down = [];
  night.lamps.forEach((l, i) =>
    l[3] < 3 && bulbs.add(l[0], l[1], { i, x: l[0], z: l[1], y: l[2], r: l[3] ? 0.3 : 0.42 })
  );
  for (const p of night.poles) {
    const e = { p, x: p[0], z: p[1], c: null };
    // столб твёрдый, но не там, где впритык стоит машина: из него она не выедет
    if (Math.max(Math.abs(e.x), Math.abs(e.z)) < 300) {
      e.c = world.circles.find((c) => Math.abs(c[0] - e.x) < 0.02 && Math.abs(c[1] - e.z) < 0.02);
    } else if (!parked.some((o) => Math.hypot(o.pos.x - e.x, o.pos.z - e.z) < 3)) {
      world.circle(e.x, e.z, 0.14);
      e.c = world.circles.at(-1);
    }
    posts.add(e.x, e.z, e);
  }
  const put = (i, on) => {
    night.lamps[i].off = !on;
    night.relight(renderer, i);
  };
  function out(b) {
    if (night.lamps[b.i].off) return false;
    put(b.i, false);
    dark.push({ i: b.i, x: b.x, z: b.z, age: 0 });
    const at = V(b.x, b.y, b.z);
    fx.burst(at, 14, { color: '#d5dfe0', spread: [0.2, 0.08, 0.2], vel: [0, 0.2, 0], kick: 1.2, size: 0.03 });
    fx.burst(at, 12, { color: '#ffd48a', spread: [0.1, 0.05, 0.1], vel: [0, 0.6, 0], kick: 2.2, size: 0.012 });
    api.sound('glass', at);
    api.tell?.(3, b.x, b.z);
    return true;
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
    stubG = new THREE.CylinderGeometry(0.125, 0.14, 0.26, 7),
    stubM = new THREE.MeshStandardMaterial({ color: '#77776f', roughness: 0.8 });
  function fell(e, dx, dz, v) {
    const l = Math.hypot(dx, dz) || 1, a = e.p[2], b = night.lamps[e.p[3]];
    dx /= l;
    dz /= l;
    e.p.down = true;
    night.recount();
    if (e.c) world.removeCircle(e.c);
    bulbs.around(b[0], b[1], 1, (q) => q.i === e.p[3] && out(q));
    const g = new THREE.Group(), m = new THREE.Mesh(night.pole, mat), stub = new THREE.Mesh(stubG, stubM);
    m.rotation.y = a;
    m.castShadow = true;
    g.add(m);
    g.position.set(e.x, 0.1, e.z);
    stub.position.set(e.x, 0.13, e.z);
    scene.add(g, stub);
    // падает в сторону кронштейна: ложится на него, а не сквозь землю
    const c = Math.max(0.12, ARM * (dx * Math.sin(a) + dz * Math.cos(a)));
    down.push({
      e,
      g,
      stub,
      a: 0.03,
      w: Math.min(1.7, 0.3 + v * 0.07),
      lie: Math.atan2(TOP, c),
      axis: V(dz, 0, -dx),
      push: [dx, dz],
      off: 0,
      age: 0,
      still: false,
    });
    const at = V(e.x, 0.6, e.z);
    fx.burst(at, 16, { color: '#ffd48a', vel: [dx * 2, 1.4, dz * 2], spread: [0.1, 0.2, 0.1], kick: 2, size: 0.012 });
    api.sound('crash', at);
    api.shadows();
    api.tell?.(4, e.x, e.z, dx, dz, Math.min(20, v));
    if (down.length > 12) heal(down.shift());
  }
  function heal(o) {
    o.g.removeFromParent();
    o.stub.removeFromParent();
    o.e.p.down = false;
    if (o.e.c) world.circles.push(o.e.c);
    night.recount();
  }
  return {
    // лампу или столб сломал другой игрок
    take(x, z) {
      let hit = false;
      bulbs.around(x, z, 1, (b) => {
        if (!hit && Math.hypot(b.x - x, b.z - z) < 0.35) hit = out(b);
      });
      return hit;
    },
    takePost(x, z, dx, dz, v) {
      let best = null;
      posts.around(x, z, 1, (e) => {
        if (!e.p.down && Math.hypot(e.x - x, e.z - z) < 0.35) best = e;
      });
      if (best) fell(best, dx, dz, Math.max(6, v));
      return !!best;
    },
    // пуля: погасла ли лампа на её пути
    shot(from, dir, len) {
      const l = Math.hypot(dir.x, dir.z), e0 = relief.at(from.x, from.z);
      let best = null;
      const seen = (b) => {
        if (night.lamps[b.i].off) return;
        const x = b.x - from.x, z = b.z - from.z, y = b.y + relief.at(b.x, b.z) - e0 - from.y;
        const t = x * dir.x + y * dir.y + z * dir.z;
        if (t < 0 || t > len + 0.3 || x * x + y * y + z * z - t * t > b.r * b.r || (best && best.t < t)) return;
        best = { t, b };
      };
      for (let d = 0; d <= len; d += C) bulbs.around(from.x + dir.x * d, from.z + dir.z * d, l ? C / 2 + 1 : 1, seen);
      return best ? out(best.b) : false;
    },
    // машина: сносит лёгкий столб, возвращает долю оставшейся скорости
    plow(o) {
      const v = Math.abs(o.v);
      if (v < TOUGH) return 1;
      const k = Math.sign(o.v),
        s = Math.sin(o.a) * k,
        c = Math.cos(o.a) * k,
        D = (k > 0 ? o.S.f : -o.S.r) + 0.35 + v * 0.03;
      let keep = 1;
      posts.around(o.pos.x, o.pos.z, D + 0.5, (e) => {
        if (e.p.down || Math.abs(o.pos.y) > 1.6) return;
        const dx = e.x - o.pos.x, dz = e.z - o.pos.z, u = dx * s + dz * c;
        if (u < 0 || u > D || Math.abs(dz * s - dx * c) > o.S.W + 0.18) return;
        fell(e, s, c, v);
        keep *= 0.7;
      });
      return keep;
    },
    blast(c, R) {
      bulbs.around(c.x, c.z, R * 1.5, (b) => {
        if (Math.hypot(b.x - c.x, b.z - c.z, b.y - c.y) < R * 1.5) out(b);
      });
      posts.around(c.x, c.z, R, (e) => {
        const d = Math.hypot(e.x - c.x, e.z - c.z);
        if (!e.p.down && d < R * 0.6 && c.y < 3) fell(e, e.x - c.x, e.z - c.z, 14 * (1 - d / R));
      });
    },
    update(dt, p) {
      for (let i = down.length - 1; i >= 0; i--) {
        const o = down[i];
        o.age += dt;
        if (o.age > HEAL && Math.hypot(o.e.x - p.x, o.e.z - p.z) > FAR) {
          down.splice(i, 1);
          heal(o);
          continue;
        }
        if (o.still) continue;
        o.w += ((9.8 * 1.5) / TOP) * Math.sin(o.a) * dt;
        o.a += o.w * dt;
        o.off = Math.min(0.45, o.off + dt * 0.9);
        if (o.a > o.lie) {
          o.a = o.lie;
          if (o.w > 0.5) {
            const at = V(o.e.x + o.push[0] * 6, 0.2, o.e.z + o.push[1] * 6);
            if (o.w > 1) {
              api.sound('crash', at);
              fx.burst(at, 20, { color: '#8d8a80', spread: [1.2, 0.05, 1.2], vel: [0, 0.8, 0], kick: 1.1, size: 0.04 });
            }
            o.w *= -0.2;
          } else {
            o.still = true;
            api.shadows();
          }
        }
        o.g.quaternion.setFromAxisAngle(o.axis, o.a);
        o.g.position.set(o.e.x + o.push[0] * o.off, 0.1, o.e.z + o.push[1] * o.off);
      }
      // лампу меняют, когда давно и далеко ушёл, а столб уже стоит
      for (let i = dark.length - 1; i >= 0; i--) {
        const o = dark[i];
        if ((o.age += dt) < HEAL || Math.hypot(o.x - p.x, o.z - p.z) < FAR) continue;
        if (down.some((q) => q.e.p[3] === o.i)) continue;
        dark.splice(i, 1);
        put(o.i, true);
      }
    },
    get count() {
      return [dark.length, down.length];
    },
  };
}
