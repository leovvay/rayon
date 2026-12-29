// Куда луч попал на одетом человеке. Обычная проверка three.js заново гнёт по костям каждую вершину одежды
// и на один луч тратит полтора десятка миллисекунд. Здесь наоборот: луч переносим в исходную позу каждой кости
// и смотрим только на вершины, которые за ней ходят. Точность до пары сантиметров, для крови хватает.
import * as THREE from 'three';

const packs = new WeakMap(), m = new THREE.Matrix4(), o = new THREE.Vector3(), d = new THREE.Vector3();
const NEAR = 0.03;

// вершины, разложенные по главной кости
function pack(g) {
  let L = packs.get(g);
  if (L) return L;
  const P = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, by = new Map();
  for (let i = 0; i < P.count; i++) {
    let b = 0, w = -1;
    for (let k = 0; k < 4; k++) {
      const q = sw.getComponent(i, k);
      if (q > w) [w, b] = [q, si.getComponent(i, k)];
    }
    let A = by.get(b);
    if (!A) by.set(b, A = []);
    A.push(P.getX(i), P.getY(i), P.getZ(i));
  }
  packs.set(g, L = [...by].map(([b, A]) => [b, new Float32Array(A)]));
  return L;
}

// расстояние от начала луча до одежды или Infinity
export function skinRay(mesh, ray, far) {
  let best = far;
  const S = mesh.skeleton;
  for (const [b, A] of pack(mesh.geometry)) {
    const bone = S.bones[b];
    if (!bone) continue;
    m.multiplyMatrices(bone.matrixWorld, S.boneInverses[b]).multiply(mesh.bindMatrix);
    if (Math.abs(m.determinant()) < 1e-9) continue; // отрубленное сжато в точку
    m.invert();
    o.copy(ray.origin).applyMatrix4(m);
    d.copy(ray.direction).transformDirection(m);
    for (let i = 0; i < A.length; i += 3) {
      const x = A[i] - o.x, y = A[i + 1] - o.y, z = A[i + 2] - o.z, t = x * d.x + y * d.y + z * d.z;
      if (t > 0 && t < best && x * x + y * y + z * z - t * t < NEAR * NEAR) best = t;
    }
  }
  return best < far ? best : Infinity;
}
