import * as THREE from 'three';

// Только для готовых неподвижных сеток. В разрушаемых предметах номера
// исходных вершин ещё нужны, чтобы извлекать обломки.
// У соседних треугольников часто общее ребро. Объединяем вершины только
// при полном совпадении всех атрибутов, сохраняя швы, цвет и жёсткие рёбра.
export function indexed(geo) {
  const pos = geo.attributes.position, attrs = Object.values(geo.attributes);
  if (
    geo.index || pos.count < 24 || !(pos.array instanceof Float32Array) ||
    attrs.some((a) => a.isInstancedBufferAttribute || a.isInterleavedBufferAttribute)
  ) {
    return geo;
  }
  const n = pos.count, ids = new Uint32Array(n), unique = new Uint32Array(n);
  const recent = new Int32Array(Math.min(4096, 2 ** Math.ceil(Math.log2(n)))).fill(-1);
  const xyz = new Uint32Array(pos.array.buffer, pos.array.byteOffset, pos.array.length);
  let count = 0;
  for (let i = 0; i < n; i++) {
    // Маленькая таблица последних вершин. Совпадение ключей лишь повод сравнить.
    const h = Math.imul(xyz[i * 3], 31) + Math.imul(xyz[i * 3 + 1], 17) + xyz[i * 3 + 2];
    const k = (h ^ h >>> 12 ^ h >>> 24) & (recent.length - 1), prev = recent[k];
    recent[k] = i;
    if (prev >= 0) {
      let same = true;
      for (const a of attrs) {
        const s = a.itemSize;
        for (let j = 0; j < s; j++) {
          if (a.array[i * s + j] !== a.array[prev * s + j]) {
            same = false;
            break;
          }
        }
        if (!same) break;
      }
      if (same) {
        ids[i] = ids[prev];
        continue;
      }
    }
    ids[i] = count;
    unique[count++] = i;
  }
  if (count > n * 0.9) return geo;
  for (const [name, a] of Object.entries(geo.attributes)) {
    const s = a.itemSize, src = a.array, data = new src.constructor(count * s);
    for (let i = 0; i < count; i++) {
      const start = unique[i] * s;
      for (let j = 0; j < s; j++) data[i * s + j] = src[start + j];
    }
    geo.setAttribute(name, new THREE.BufferAttribute(data, s, a.normalized));
  }
  return geo.setIndex(new THREE.BufferAttribute(count < 65535 ? new Uint16Array(ids) : ids, 1));
}
