import * as THREE from 'three';
import { relief } from '../world/terrain.js';

// Лес пересобирает уровни по расстоянию раз в несколько метров. Между этими
// обновлениями камера может повернуться или заглянуть за угол. Храним исходные
// матрицы только для отобранных деревьев, чтобы вернуть их без пересборки леса.
const matrix = new THREE.Matrix4(), ball = new THREE.Sphere();

function remember(batch, prev) {
  const { im, buffers, n } = batch;
  if (!prev || prev.ids.length < n) {
    const cap = Math.min(im.instanceMatrix.count, Math.max(8, n * 2));
    prev = {
      ids: new Uint32Array(cap),
      bounds: new Float32Array(4 * cap),
      data: buffers.map((a) => new Float32Array(cap * a.itemSize)),
    };
  }
  for (let k = 0; k < buffers.length; k++) {
    const a = buffers[k];
    prev.data[k].set(a.array.subarray(0, n * a.itemSize));
  }
  const [transforms, cards] = prev.data;
  if (!cards && !im.geometry.boundingSphere) im.geometry.computeBoundingSphere();
  for (let i = 0; i < n; i++) {
    prev.ids[i] = i;
    matrix.fromArray(transforms, i * 16);
    const j = 4 * i;
    if (cards) {
      // Карточка вращается вокруг ствола. Сфера покрывает любой угол поворота.
      ball.center.set(0, cards[j + 2] + cards[j + 1] / 2, 0);
      ball.radius = Math.hypot(cards[j], cards[j + 1]) / 2;
    } else ball.copy(im.geometry.boundingSphere);
    ball.applyMatrix4(matrix);
    ball.center.y += relief.at(transforms[16 * i + 12], transforms[16 * i + 14]);
    ball.center.toArray(prev.bounds, j);
    prev.bounds[j + 3] = ball.radius + 0.3;
  }
  return prev;
}

function filter({ im, buffers, n }, { ids, bounds, data }, view) {
  // Хвост после сокращения пачки мог не попасть на GPU. При росте посылаем его вновь.
  let count = 0, first = im.count;
  for (let i = 0; i < n; i++) {
    ball.center.fromArray(bounds, i * 4);
    ball.radius = bounds[i * 4 + 3];
    if (view.eye && (!view.frustum.intersectsSphere(ball) || view.occluded?.(ball))) continue;
    if (ids[count] !== i) {
      first = Math.min(first, count);
      ids[count] = i;
      for (let k = 0; k < buffers.length; k++) {
        const { array, itemSize } = buffers[k], source = data[k];
        for (let j = 0; j < itemSize; j++) array[count * itemSize + j] = source[i * itemSize + j];
      }
    }
    count++;
  }
  im.visible = count > 0;
  im.count = count;
  if (first < count) {
    for (const a of buffers) {
      const start = Math.min(first * a.itemSize, a.updateRanges[0]?.start ?? Infinity);
      a.clearUpdateRanges();
      a.addUpdateRange(start, count * a.itemSize - start);
      a.needsUpdate = true;
    }
  }
  return count;
}

export function makeTreeFilter(forest) {
  const cache = new Map(), stats = { candidates: 0, visible: 0 };
  const enabled = new URLSearchParams(location.search).get('advanced') !== '0';
  let last = -1;
  function select(view) {
    if (!enabled) return;
    const fresh = last !== forest.see.revision;
    last = forest.see.revision;
    stats.candidates = stats.visible = 0;
    for (const batch of forest.batches) {
      if (!batch.n) continue;
      if (fresh) cache.set(batch, remember(batch, cache.get(batch)));
      stats.candidates += batch.n;
      stats.visible += filter(batch, cache.get(batch), view);
    }
  }
  return {
    select,
    stats,
    refresh(view) {
      // Дерево сломалось или сменился сезон при неподвижной камере.
      if (last !== forest.see.revision) select(view);
    },
  };
}
