// Одна пачка на тип детали во всём районе. У секций дома и участков леса остаётся
// своя дальность детализации, а внутри них отсекаем части за пределами кадра.
import * as THREE from 'three';
import { indexed } from './geometry.js';
import { relief } from '../world/terrain.js';

const ball = new THREE.Sphere();

export class StaticInstances {
  constructor() {
    this.kinds = new Map();
    this.section = 0;
  }
  next() {
    this.section++;
  }
  add(key, make, matrix, color = null, tile = null) {
    let k = this.kinds.get(key);
    if (!k) {
      k = { ...make(), blocks: [], matrices: [], colors: [], tiles: [] };
      this.kinds.set(key, k);
      if (!k.geo.boundingSphere) k.geo.computeBoundingSphere();
    }
    const n = k.matrices.length / 16;
    matrix.toArray(k.matrices, n * 16);
    if (color) {
      while (k.colors.length < 3 * n) k.colors.push(1, 1, 1);
      color.toArray(k.colors, n * 3);
    } else if (k.colors.length) k.colors.push(1, 1, 1);
    if (tile !== null || k.tiles.length) {
      while (k.tiles.length < n) k.tiles.push(0);
      k.tiles.push(tile ?? 0);
    }

    let block = k.blocks.at(-1);
    if (block?.section !== this.section) {
      block = { section: this.section, bounds: new THREE.Sphere(), lifted: new THREE.Sphere(), parts: [] };
      k.blocks.push(block);
    }
    ball.copy(k.geo.boundingSphere).applyMatrix4(matrix);
    block.bounds.union(ball);
    // Вершинный шейдер поднимает весь экземпляр на высоту его начала.
    ball.center.y += relief.at(matrix.elements[12], matrix.elements[14]);
    block.lifted.union(ball);
    let part = block.parts.at(-1);
    if (!part || part.bounds.center.distanceToSquared(ball.center) > 64) {
      part = { bounds: new THREE.Sphere(), from: n, count: 0, offset: n };
      block.parts.push(part);
    }
    part.bounds.union(ball);
    part.count++;
  }
  build(scene) {
    const batches = [];
    for (const k of this.kinds.values()) {
      const n = k.matrices.length / 16, g = new THREE.BufferGeometry();
      indexed(k.geo);
      for (const a in k.geo.attributes) g.setAttribute(a, k.geo.attributes[a]);
      g.setIndex(k.geo.index);
      const mesh = new THREE.InstancedMesh(g, k.mat, n), buffers = [];
      const channel = (src, size, attr = new THREE.InstancedBufferAttribute(new Float32Array(src.length), size)) => {
        attr.setUsage(THREE.DynamicDrawUsage);
        attr.array.set(src);
        buffers.push({ attr, data: new Float32Array(src), size });
        return attr;
      };
      channel(k.matrices, 16, mesh.instanceMatrix);
      if (k.colors.length) mesh.instanceColor = channel(k.colors, 3);
      if (k.tiles.length) g.setAttribute('aTile', channel(k.tiles, 1));
      mesh.castShadow = !!k.cast;
      mesh.receiveShadow = !!k.receive;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      k.created?.(mesh);
      batches.push({ mesh, buffers, blocks: k.blocks, lod: k.lod });
    }
    this.kinds.clear();
    return (view) => select(batches, view);
  }
}

function select(batches, { eye, frustum, range, shadow }) {
  for (const b of batches) {
    let count = 0, first = Infinity;
    const far = b.lod > 100 ? b.lod * range : b.lod;
    const light = (b.mesh.castShadow || b.mesh.receiveShadow) && shadow;
    for (const block of b.blocks) {
      const { center, radius } = block.bounds;
      const distant = eye && far && (center.x - eye.x) ** 2 + (center.z - eye.z) ** 2 >= (radius + far) ** 2;
      const outside = eye && (distant || !frustum.intersectsSphere(block.lifted));
      if (outside && !(light && light.intersectsSphere(block.lifted))) {
        block.hidden = true;
        continue;
      }
      for (const part of block.parts) {
        if (
          eye && block.parts.length > 1 && (outside || !frustum.intersectsSphere(part.bounds)) &&
          !(light && light.intersectsSphere(part.bounds))
        ) {
          part.offset = -1;
          continue;
        }
        if (block.hidden || part.offset !== count) {
          first = Math.min(first, count);
          part.offset = count;
          for (const { attr, data, size } of b.buffers) {
            attr.array.set(data.subarray(part.from * size, (part.from + part.count) * size), count * size);
          }
        }
        count += part.count;
      }
      block.hidden = false;
    }
    b.mesh.count = count;
    b.mesh.visible = count > 0;
    if (first === Infinity) continue;
    for (const { attr, size } of b.buffers) {
      // Зимой слой папоротников выключен. Предыдущий диапазон мог ещё не попасть на GPU.
      const start = Math.min(first * size, attr.updateRanges[0]?.start ?? Infinity);
      attr.clearUpdateRanges();
      attr.addUpdateRange(start, count * size - start);
      attr.needsUpdate = true;
    }
  }
}
