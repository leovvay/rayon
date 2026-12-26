import * as THREE from 'three';
import { merge, rng, rod } from '../core/utils.js';
import { relief } from './terrain.js';

// Мелочь на горках: камни по краям троп и на склонах, вылезшие корни. Два вызова отрисовки на весь район.
export function buildTrails(scene, G, D, mats, trees, blocked, small = false) {
  const r = rng(909), stones = [], roots = [];
  const free = (x, z) => G.roadAt(x, z) < 0.05 && !blocked(x, z);
  const steep = (x, z) => Math.hypot(...relief.grad(x, z, 1.2));
  const stone = (x, z, s) => free(x, z) && stones.push([x, z, s, r.range(0, 6.28), r.range(0.75, 1.15)]);
  for (const R of D.roads) {
    if (!R.slope) continue;
    for (let i = 1; i < R.p.length; i++) {
      const [ax, az] = R.p[i - 1], [bx, bz] = R.p[i], l = Math.hypot(bx - ax, bz - az) || 1;
      const ux = (bx - ax) / l, uz = (bz - az) / l;
      for (let t = 0; t < l; t += small ? 1.1 : 0.6) {
        const x = ax + ux * t, z = az + uz * t, o = r.range(-1, 1);
        const edge = Math.sign(o) * (0.42 + Math.abs(o) * 0.75);
        stone(x - uz * edge, z + ux * edge, r.range(0.03, 0.1) * (r() < 0.08 ? 2.1 : 1));
        // корни только там, где рядом есть дерево
        if (r() < 0.16 && trees.some((q) => q.k !== 'bush' && Math.hypot(q.x - x, q.z - z) < 4.5) && free(x, z)) {
          const n = 4, w = r.range(0.5, 1.1), turn = r.range(-0.5, 0.5), P = [];
          for (let k = 0; k <= n; k++) {
            const q = (k / n - 0.5) * 2 * w, b = turn * q + Math.sin(k * 2.1 + t) * 0.07;
            const X = x - uz * q + ux * b, Z = z + ux * q + uz * b;
            P.push([X, G.height(X, Z) + 0.022 - 0.05 * (k / n - 0.5) ** 2 * 4, Z]);
          }
          for (let k = 1; k <= n; k++) {
            roots.push(rod(P[k - 1], P[k], 0.022, r() < 0.5 ? '#5b4a38' : '#4b3d2f', 0.028, 5));
          }
        }
      }
    }
  }
  // сами склоны
  const step = small ? 4.2 : 2.6;
  for (let x = -285; x < 285; x += step) {
    for (let z = -285; z < 285; z += step) {
      const X = x + r.range(-1.2, 1.2), Z = z + r.range(-1.2, 1.2), q = r();
      const k = steep(X, Z);
      if (k < 0.13 || relief.near(X, Z) < 1.4 || G.walkAt(X, Z) > 0.1 || !free(X, Z)) continue;
      if (q < 0.1 + k * 0.3) stone(X, Z, r.range(0.05, 0.16));
    }
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  const at = (x, y, z) => new THREE.Vector3(x, y, z);
  const im = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ roughness: 0.95 }),
    stones.length,
  );
  im.receiveShadow = true;
  im.frustumCulled = false;
  scene.add(im);
  stones.forEach(([x, z, s, a, k], i) => {
    im.setMatrixAt(
      i,
      m.compose(at(x, G.height(x, z) - s * 0.05, z), q.setFromEuler(e.set(a, a * 1.7, 0)), at(s, s * 0.62, s * k)),
    );
    im.setColorAt(i, c.setRGB(0.15 * k, 0.138 * k, 0.118 * k));
  });
  if (roots.length) {
    const g = new THREE.Mesh(merge(roots), mats.bare);
    g.receiveShadow = true;
    scene.add(g);
  }
  return { stones: stones.length, roots: roots.length };
}
