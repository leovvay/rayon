import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { rng } from '../core/utils.js';

// Яблоки в саду за почтой: висят на ветках, лежат в траве, сыплются, если дерево сбить
const RIPE = { summer: '#8fa53a', autumn: '#a8321f' };
export function makeOrchard({ scene, world, garden, life, loose, give, sound, model }) {
  const r = rng(4242),
    g = new THREE.SphereGeometry(0.056, 9, 7),
    m = new THREE.MeshStandardMaterial({ roughness: 0.45 });
  const HANG = 34,
    FLOOR = 9,
    up = new THREE.InstancedMesh(g, m, garden.length * HANG),
    low = new THREE.InstancedMesh(g, m, garden.length * FLOOR),
    M = new THREE.Matrix4(),
    zero = new THREE.Matrix4().makeScale(0, 0, 0),
    c = new THREE.Color();
  const place = (im, i, x, y, z) => {
    im.setMatrixAt(i, M.makeTranslation(x, y, z));
    im.setColorAt(i, c.setHSL(0, 0, r.range(0.72, 1)));
  };
  const piles = [];
  garden.forEach((t, i) => {
    for (let k = 0; k < HANG; k++) {
      const a = r() * 6.28, d = r.range(0.5, 1.6) * (t.h / 4.6), y = t.h * r.range(0.5, 0.86);
      place(up, i * HANG + k, t.x + Math.cos(a) * d, t.y + y, t.z + Math.sin(a) * d);
    }
    const a0 = r() * 6.28, X = t.x + Math.cos(a0) * 1.1, Z = t.z + Math.sin(a0) * 1.1, L = [];
    for (let k = 0; k < FLOOR; k++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * 0.75, x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d;
      place(low, i * FLOOR + k, x, world.height(x, z, t.y + 0.5) + 0.12, z);
      L.push(i * FLOOR + k);
    }
    piles.push({ t, x: X, z: Z, L, n: 3, back: 0 });
  });
  for (const im of [up, low]) {
    im.computeBoundingSphere();
    im.receiveShadow = true;
    scene.add(im);
  }
  up.userData.lod = [0, 70];
  low.userData.lod = [0, 45];
  const on = () => !!RIPE[S.k];
  S.on(() => {
    const k = RIPE[S.k];
    up.count = k ? garden.length * HANG : 0;
    low.count = k ? garden.length * FLOOR : 0;
    if (k) m.color.set(k);
  });
  const M0 = new THREE.Matrix4(),
    hide = (p, show) => {
      const third = FLOOR / 3;
      p.L.forEach((i, k) => {
        if (Math.floor(k / third) !== p.n - (show ? 1 : 0)) return;
        if (!show) {
          low.getMatrixAt(i, M0);
          (p.was ||= {})[i] = M0.clone();
        }
        low.setMatrixAt(i, show ? p.was[i] : zero);
      });
      low.instanceMatrix.needsUpdate = true;
    };
  for (const p of piles) {
    life.spots.push({
      x: p.x,
      z: p.z,
      y: () => world.height(p.x, p.z, p.t.y + 0.5),
      rad: 1.1,
      label: () => 'поднять яблоки',
      test: () => on() && p.n > 0 && !life.ride,
      act: () => {
        p.n--;
        hide(p, false);
        p.back = 150;
        give(2);
      },
    });
  }
  return {
    // дерево упало: висевшие яблоки сыплются на землю
    felled(t) {
      const i = garden.indexOf(t);
      if (i < 0) return;
      if (!t.fruit) t.fruit = Array.from({ length: HANG }, (_, k) => (up.getMatrixAt(i * HANG + k, M), M.clone()));
      for (let k = 0; k < HANG; k++) up.setMatrixAt(i * HANG + k, zero);
      up.instanceMatrix.needsUpdate = true;
      if (!on()) return;
      for (let k = 0; k < 8; k++) {
        const o = model();
        o.position.setFromMatrixPosition(t.fruit[k * 3]);
        o.scale.setScalar(0.75);
        const b = loose.add(o, {
          h: [0.045, 0.045, 0.045],
          m: 0.05,
          round: true,
          e: 0.3,
          mu: 0.7,
          snd: 'step',
          ttl: 60,
        });
        b?.v?.set(r.range(-1, 1), 0.4, r.range(-1, 1));
        if (b) b.sleep = false;
      }
      sound('fall', t);
    },
    update(dt) {
      for (const p of piles) {
        if (p.n < 3 && (p.back -= dt) <= 0) {
          p.n++;
          hide(p, true);
          p.back = 150;
        }
      }
      garden.forEach((t, i) => {
        if (t.fruit && !t.broken) {
          t.fruit.forEach((q, k) => up.setMatrixAt(i * HANG + k, q));
          up.instanceMatrix.needsUpdate = true;
          t.fruit = null;
        }
      });
    },
  };
}
