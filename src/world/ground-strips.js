import * as THREE from 'three';
import { relief } from './terrain.js';
import { lean } from '../render/geometry.js';
import { Q } from '../core/quality.js';

// Вершины общие для всех полос, индексы внутри полосы идут с запада на восток.
// При повороте камеры сдвигаются границы drawRange, сами буферы остаются на GPU.
// глубина полосы в метрах: каждая видимая полоса это вызов отрисовки, слабому устройству их нужно меньше
const DEEP = Q.by(24, 36, 36, 48);
export function groundStrips(scene, geo, mat) {
  const pos = geo.attributes.position, idx = geo.index.array, rows = new Map(), strips = [];
  const Y = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) Y[i] = pos.getY(i) + relief.at(pos.getX(i), pos.getZ(i));
  for (let i = 0; i < idx.length; i += 3) {
    const x = Math.floor(pos.getX(idx[i]) / 12), z = Math.floor(pos.getZ(idx[i]) / DEEP);
    let row = rows.get(z);
    if (!row) rows.set(z, row = new Map());
    let tile = row.get(x);
    if (!tile) row.set(x, tile = []);
    tile.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const v = new THREE.Vector3();
  for (const row of rows.values()) {
    const tiles = [], g = new THREE.BufferGeometry(), box = new THREE.Box3();
    for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]);
    const indices = new Uint32Array([...row.values()].reduce((s, t) => s + t.length, 0));
    let offset = 0;
    for (const x of [...row.keys()].sort((a, b) => a - b)) {
      const t = row.get(x), bounds = new THREE.Box3();
      for (const i of t) bounds.expandByPoint(v.set(pos.getX(i), Y[i], pos.getZ(i)));
      box.union(bounds);
      indices.set(t, offset);
      tiles.push({
        bounds,
        sphere: bounds.getBoundingSphere(new THREE.Sphere()),
        start: offset,
        end: offset + t.length,
      });
      offset += t.length;
    }
    g.setIndex(new THREE.BufferAttribute(indices, 1));
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    g.boundingBox = box;
    lean(g); // сетка земли неподвижна: после загрузки на видеокарту копия в памяти не нужна
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    mesh.userData.wreck = 'ground';
    scene.add(mesh);
    strips.push({ mesh, tiles });
  }
  // В одной полосе можно задать лишь непрерывный диапазон индексов.
  // Достаточно найти две крайние видимые плитки, середину не проверяем.
  const visible = (t, view) =>
    !view.eye || view.shadow?.intersectsBox(t.bounds) ||
    (view.frustum.intersectsBox(t.bounds) && !view.occluded?.(t.sphere));
  return (view) => {
    for (const { mesh, tiles } of strips) {
      let left = 0, right = tiles.length - 1;
      while (left <= right && !visible(tiles[left], view)) left++;
      mesh.visible = left <= right;
      if (!mesh.visible) continue;
      while (right > left && !visible(tiles[right], view)) right--;
      const start = tiles[left].start;
      mesh.geometry.setDrawRange(start, tiles[right].end - start);
    }
  };
}
