import * as THREE from 'three';
import { S } from '../core/seasons.js';

// Молодые деревца и кусты: машина валит и мнёт, взрыв ломает. Большое дерево стоит насмерть.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  C = 8, // клетка поиска, м
  TALL = 8.3, // выше этого дерево уже большое
  LEAF = { summer: '#4f7a35', spring: '#7fa04a', autumn: '#b8772a', winter: '#5b4a3c' };

export function makeBreakable({ scene, world, forest, trees, fx, api }) {
  const cells = new Map(),
    down = [],
    lost = [],
    q = new THREE.Quaternion(),
    A = new THREE.Matrix4(),
    B = new THREE.Matrix4();
  for (const t of trees) {
    const soft = t.k === 'bush';
    t.big = !soft && t.k !== 'thuja' && t.h > TALL; // такое берёт только взрыв или долгая стрельба
    const k = Math.floor(t.x / C) + ',' + Math.floor(t.z / C);
    (cells.get(k) || cells.set(k, []).get(k)).push(t);
  }
  const around = (x, z, R, f) => {
    for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) {
      for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) {
        const L = cells.get(i + ',' + j);
        if (L) { for (const t of L) if (!t.broken) f(t, Math.hypot(t.x - x, t.z - z)); }
      }
    }
    forest.at(x, z, R, (t, d) => {
      if (t.broken) return;
      if (!t.e.m) {
        t.e.m = new THREE.Matrix4().fromArray(t.e.matrix);
        t.e.matrix = t.e.m.elements;
        t.big = t.k !== 'bush' && t.k !== 'thuja' && t.h > TALL;
      }
      f(t, d);
    });
  };
  const barkM = new THREE.MeshStandardMaterial({ color: '#4d4139', roughness: 1 }),
    woodM = new THREE.MeshStandardMaterial({ color: '#c9a878', roughness: 0.9 });
  const leaves = (t, y, n) =>
    fx.burst(V(t.x, t.y + y, t.z), n, {
      color: LEAF[S.k] || LEAF.summer,
      spread: [0.6, 0.5, 0.6],
      kick: 1.5,
      size: 0.07,
    });
  // куст: ложится под колёса и таким остаётся
  const crush = (t, a) => {
    t.broken = 1;
    t.m0 = t.e.m.clone();
    q.setFromAxisAngle(V(Math.cos(a), 0, -Math.sin(a)), 0.5);
    t.e.m.premultiply(A.makeTranslation(-t.x, -t.y, -t.z)).premultiply(B.makeRotationFromQuaternion(q))
      .premultiply(A.makeScale(1.18, 0.2, 1.18)).premultiply(A.makeTranslation(t.x, t.y, t.z));
    forest.shade(t, t.e.m);
    forest.fresh();
    leaves(t, 0.5, 16);
    api.sound('rustle', t);
    lost.push({ t, age: 0 });
    api.tell?.(5, t.x, t.z, Math.sin(a), Math.cos(a), 5);
  };
  // деревце: ствол переламывается у земли и падает от удара
  const fell = (t, dx, dz, v = 5) => {
    t.broken = 1;
    t.m0 = t.e.m.clone();
    forest.hide(t);
    if (t.city && !t.c) t.c = world.circles.find((c) => Math.abs(c[0] - t.x) < 0.05 && Math.abs(c[1] - t.z) < 0.05);
    if (t.c) {
      t.c.off = true;
      world.removeCircle(t.c);
    }
    const L = forest.parts(t), l = Math.hypot(dx, dz) || 1, r = Math.max(0.05, t.r * (t.k === 'thuja' ? 0.4 : 1));
    for (const im of L) scene.add(im);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.95, r * 1.15, 0.36, 9, 1, true), barkM),
      top = new THREE.Mesh(new THREE.ConeGeometry(r * 0.95, 0.12, 7), woodM);
    top.position.y = 0.22;
    st.add(top);
    st.position.set(t.x, t.y + 0.16, t.z);
    st.rotation.set((dz / l) * 0.12, 0, (-dx / l) * 0.12);
    scene.add(st);
    const o = {
      t,
      L,
      st,
      axis: V(dz / l, 0, -dx / l),
      a: 0.04,
      w: Math.min(2.6, 0.35 + v * 0.14),
      push: V(dx / l, 0, dz / l),
      off: 0,
      age: 0,
      still: false,
    };
    down.push(o);
    lost.push({ t, age: 0 });
    leaves(t, t.h * 0.35, 40);
    fx.burst(V(t.x, t.y + 0.4, t.z), 14, { color: '#c9a878', vel: [dx / l, 1, dz / l], kick: 1.6, size: 0.06 });
    api.sound('snap', t);
    api.sound('rustle', t);
    api.felled?.(t);
    api.tell?.(5, t.x, t.z, dx, dz, Math.min(20, v));
    if (down.length > 14) drop(down[0]);
    return o;
  };
  const drop = (o) => {
    down.splice(down.indexOf(o), 1);
    for (const im of o.L) {
      im.removeFromParent();
      im.dispose();
    }
    o.st.removeFromParent();
  };
  const LIE = 1.46;
  return {
    down,
    count: () => [...cells.values()].reduce((n, L) => n + L.length, 0),
    // машина едет сквозь мелочь; возвращает, сколько скорости осталось
    plow(o) {
      const v = Math.abs(o.v);
      if (v < 1.2) return 1;
      const s = Math.sin(o.a), c = Math.cos(o.a), D = o.S.f + 0.2, k0 = Math.sign(o.v);
      let keep = 1;
      around(o.pos.x, o.pos.z, 4.5, (t) => {
        const dx = t.x - o.pos.x, dz = t.z - o.pos.z, u = dx * s + dz * c, w = dz * s - dx * c;
        if (u > D || u < o.S.r - 0.2 || Math.abs(w) > o.S.W + (t.k === 'bush' ? 0.25 : t.r + 0.06)) return;
        if (Math.abs(t.y - o.pos.y) > 1.6) return;
        if (t.k === 'bush') {
          crush(t, o.a);
          keep *= 0.97;
          return;
        }
        if (t.big || v < (t.k === 'thuja' ? 2.4 : 4.6)) return;
        fell(t, s * k0 + -c * w * 0.25, c * k0 + s * w * 0.25, v);
        keep *= t.k === 'thuja' ? 0.94 : 0.8;
      });
      return keep;
    },
    blast(c, R, k = 1) {
      around(c.x, c.z, R, (t, d) => {
        if (t.big && d > R * k * 0.34) return;
        if (d > R * (t.k === 'bush' ? 0.7 : 0.55) || Math.abs(t.y - c.y) > 4) return;
        if (t.k === 'bush') crush(t, Math.atan2(t.x - c.x, t.z - c.z));
        else fell(t, t.x - c.x, t.z - c.z, 12);
      });
    },
    fell,
    // пули в ствол: тонкое ломается быстро, старое дерево с десятков попаданий
    shot(at, dir, dmg) {
      around(at.x, at.z, 1.2, (t, d) => {
        if (t.k === 'bush' || d > t.r + 0.25) return;
        t.hurt = (t.hurt || 0) + dmg;
        if (t.hurt < Math.min(1300, 5200 * t.r ** 1.3 + 60)) return;
        t.hurt = 0;
        fell(t, dir.x, dir.z, 7);
      });
    },
    // сломал другой игрок
    take(x, z, dx, dz, v) {
      let best = null, d = 0.35;
      around(x, z, 1, (t, l) => {
        if (l < d) [best, d] = [t, l];
      });
      if (!best) return false;
      if (best.k === 'bush') crush(best, Math.atan2(dx, dz));
      else fell(best, dx, dz, Math.max(2, v));
      return true;
    },
    update(dt, p) {
      for (let i = down.length - 1; i >= 0; i--) {
        const o = down[i];
        o.age += dt;
        if (o.age > 90 && Math.hypot(o.t.x - p.x, o.t.z - p.z) > 45) {
          drop(o);
          continue;
        }
        if (o.still) continue;
        const h = o.t.h, g = world.grad(o.t.x, o.t.z), lie = LIE + (g[0] * o.push.x + g[1] * o.push.z) * -0.8;
        o.w += ((9.8 * 1.4) / h) * Math.sin(Math.max(0.05, o.a)) * dt;
        o.w *= Math.exp(-dt * 0.5);
        o.a += o.w * dt;
        o.off = Math.min(0.5, o.off + dt * 0.9);
        if (o.a > lie) {
          o.a = lie;
          if (o.w > 0.55) {
            if (o.w > 1.1) {
              api.sound('fall', o.t);
              api.sound('rustle', o.t);
              const e = { x: o.t.x + o.push.x * h * 0.6, y: o.t.y, z: o.t.z + o.push.z * h * 0.6 };
              leaves(e, 0.5, 34);
            }
            o.w *= -0.24;
          } else {
            o.still = true;
            api.shadows();
          }
        }
        const y = o.t.y + 0.34 - o.off * 0.36;
        A.makeRotationFromQuaternion(q.setFromAxisAngle(o.axis, o.a));
        B.copy(o.t.m0).premultiply(new THREE.Matrix4().makeTranslation(-o.t.x, -o.t.y - 0.3, -o.t.z)).premultiply(A)
          .premultiply(new THREE.Matrix4().makeTranslation(
            o.t.x + o.push.x * o.off,
            y,
            o.t.z + o.push.z * o.off,
          ));
        for (const im of o.L) {
          im.setMatrixAt(0, B);
          im.instanceMatrix.needsUpdate = true;
        }
      }
      // отрастают, когда давно и далеко ушёл
      for (let i = lost.length - 1; i >= 0; i--) {
        const o = lost[i], t = o.t;
        if ((o.age += dt) < 260 || Math.hypot(t.x - p.x, t.z - p.z) < 170) continue;
        lost.splice(i, 1);
        t.broken = 0;
        t.e.m.copy(t.m0);
        forest.back(t);
        if (t.c) {
          t.c.off = false;
          if (!t.city && !world.circles.includes(t.c)) world.circles.push(t.c);
        }
      }
    },
  };
}
