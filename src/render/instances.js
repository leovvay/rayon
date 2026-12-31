// Одна пачка на тип детали во всём районе. У секций дома и участков леса остаётся
// своя дальность детализации, а внутри них отсекаем куски за пределами кадра и за дальностью.
// У детали может быть грубая копия для дали: { geo, far, swap }. Куски у обеих общие,
// поэтому на границе деталь не двоится и не пропадает.
import * as THREE from 'three';
import { Q } from '../core/quality.js';
import { indexed, lean } from './geometry.js';
import { flavor, relief } from '../world/terrain.js';
import { facadeWalls } from './occluders.js';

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
      k.bounds = k.geo.boundingSphere;
      if (Q.advanced && k.far) {
        if (!k.far.boundingSphere) k.far.computeBoundingSphere();
        k.bounds = k.bounds.clone().union(k.far.boundingSphere);
      }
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
    ball.copy(k.bounds).applyMatrix4(matrix);
    block.bounds.union(ball);
    // Вершинный шейдер поднимает весь экземпляр на высоту его начала.
    ball.center.y += relief.at(matrix.elements[12], matrix.elements[14]);
    block.lifted.union(ball);
    let part = block.parts.at(-1);
    if (!part || part.bounds.center.distanceToSquared(ball.center) > 64) {
      part = { bounds: new THREE.Sphere(), from: n, count: 0, offset: n, level: 0 };
      block.parts.push(part);
    }
    part.bounds.union(ball);
    part.count++;
  }
  build(scene) {
    const batches = [];
    const walls = Q.advanced && this.kinds.has('plinth') ? facadeWalls(this.kinds) : null;
    for (const [key, k] of this.kinds) {
      const n = k.matrices.length / 16, data = [];
      const keep = (src, size) => {
        const q = { data: new Float32Array(src), size };
        data.push(q);
        return q;
      };
      const mats = keep(k.matrices, 16),
        cols = k.colors.length ? keep(k.colors, 3) : null,
        tiles = k.tiles.length ? keep(k.tiles, 1) : null;
      // уровень: своя сетка и свои буферы экземпляров, исходные числа общие
      const level = (geo, name) => {
        const g = new THREE.BufferGeometry();
        indexed(geo);
        for (const a in geo.attributes) g.setAttribute(a, geo.attributes[a]);
        g.setIndex(geo.index);
        lean(geo); // сама деталь неподвижна; буферы экземпляров ниже остаются, их переписывает select
        // границы берём готовые: считать их по вершинам будет уже не из чего
        g.boundingSphere = geo.boundingSphere;
        g.boundingBox = geo.boundingBox;
        const mat = flavor(k.mat, 'i' + (cols ? 'c' : '') + (k.receive ? 'r' : ''));
        const mesh = new THREE.InstancedMesh(g, mat, n), buffers = [];
        const channel = (
          src,
          attr = new THREE.InstancedBufferAttribute(new Float32Array(src.data.length), src.size),
        ) => {
          attr.setUsage(THREE.DynamicDrawUsage);
          attr.array.set(src.data);
          buffers.push({ attr, data: src.data, size: src.size });
          return attr;
        };
        channel(mats, mesh.instanceMatrix);
        if (cols) mesh.instanceColor = channel(cols);
        if (tiles) g.setAttribute('aTile', channel(tiles));
        mesh.name = name;
        mesh.castShadow = !!k.cast;
        mesh.receiveShadow = !!k.receive;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        scene.add(mesh);
        k.created?.(mesh);
        return { mesh, buffers, count: 0, first: Infinity };
      };
      const levels = [level(k.geo, key)];
      if (k.far) levels.push(level(k.far, key + '~'));
      batches.push({
        key,
        mats,
        cols,
        tiles,
        proxy: !!k.proxy,
        bounds: k.geo.boundingSphere,
        all: k.blocks.slice(), // k.blocks дальше сокращают до видимых
        levels,
        blocks: k.blocks,
        lod: k.lod,
        // keep: деталь крупная, без неё дом не тот: на слабом железе её дальность не режем
        detail: k.keep ? 1 : Q.detail,
        swap: k.far ? (k.swap || 50) * Q.swap : 0,
      });
    }
    this.kinds.clear();
    const cull = (view) => select(batches, view);
    cull.walls = walls;
    cull.batches = batches;
    return cull;
  }
}

function select(batches, { eye, frustum, range, shadow, occluded }) {
  for (const b of batches) {
    const L = b.levels, top = L[0].mesh;
    for (const l of L) {
      l.count = 0;
      l.first = Infinity;
    }
    const far = (b.lod > 100 ? b.lod * range : b.lod) * b.detail;
    const light = (top.castShadow || top.receiveShadow) && shadow;
    for (const block of b.blocks) {
      const { center, radius } = block.bounds;
      const distant = eye && far && (center.x - eye.x) ** 2 + (center.z - eye.z) ** 2 >= (radius + far) ** 2;
      const outside = eye && (distant || !frustum.intersectsSphere(block.lifted) || occluded?.(block.lifted));
      if (outside && !(light && light.intersectsSphere(block.lifted))) {
        block.hidden = true;
        continue;
      }
      const many = block.parts.length > 1;
      for (const part of block.parts) {
        const c = part.bounds.center, r = part.bounds.radius;
        const d2 = eye ? (c.x - eye.x) ** 2 + (c.z - eye.z) ** 2 : 0;
        if (
          eye && many &&
          (outside || (far && d2 >= (r + far) ** 2) || !frustum.intersectsSphere(part.bounds) ||
            occluded?.(part.bounds)) &&
          !(light && light.intersectsSphere(part.bounds))
        ) {
          part.offset = -1;
          continue;
        }
        const level = b.swap && eye && d2 > (b.swap + r) ** 2 ? 1 : 0, l = L[level];
        if (block.hidden || part.offset !== l.count || part.level !== level) {
          l.first = Math.min(l.first, l.count);
          part.offset = l.count;
          part.level = level;
          for (const { attr, data, size } of l.buffers) {
            attr.array.set(data.subarray(part.from * size, (part.from + part.count) * size), l.count * size);
          }
        }
        l.count += part.count;
      }
      block.hidden = false;
    }
    for (const l of L) {
      l.mesh.count = l.count;
      l.mesh.visible = l.count > 0;
      if (l.first === Infinity) continue;
      for (const { attr, size } of l.buffers) {
        // Зимой слой папоротников выключен. Предыдущий диапазон мог ещё не попасть на GPU.
        const start = Math.min(l.first * size, attr.updateRanges[0]?.start ?? Infinity);
        attr.clearUpdateRanges();
        attr.addUpdateRange(start, l.count * size - start);
        attr.needsUpdate = true;
      }
    }
  }
}
