import * as THREE from 'three';
import { Q } from './quality.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function rng(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a0, b) => a0 + f() * (b - a0);
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.sign = () => (f() < 0.5 ? -1 : 1);
  return f;
}

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// бесшовный fbm-шум, значения около 0..1
export function tileNoise(size, cells, octaves, seed, gain = 0.5) {
  const out = new Float32Array(size * size),
    cell = new Int32Array(size),
    next = new Int32Array(size),
    weight = new Float64Array(size);
  let amp = 1, sum = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    const r = rng(seed + o * 101);
    const grid = new Float32Array(n * n);
    for (let i = 0; i < grid.length; i++) grid[i] = r();
    // У всех строк одна сетка. Тот же набор весов подходит и по вертикали.
    for (let i = 0; i < size; i++) {
      const f = (i / size) * n, c = Math.floor(f), t = f - c;
      cell[i] = c;
      next[i] = (c + 1) % n;
      weight[i] = t * t * (3 - 2 * t);
    }
    for (let y = 0; y < size; y++) {
      const sy = weight[y], a = cell[y] * n, b = next[y] * n;
      for (let x = 0; x < size; x++) {
        const sx = weight[x], c = cell[x], d = next[x];
        const top = grid[a + c] + (grid[a + d] - grid[a + c]) * sx;
        const bot = grid[b + c] + (grid[b + d] - grid[b + c]) * sx;
        out[y * size + x] += (top + (bot - top) * sy) * amp;
      }
    }
    sum += amp;
    amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

// Холст для рисования. read: его точки потом читают обратно (getImageData) или им рисуют по такому же холсту.
// Такой холст рисует процессор: иначе каждое чтение ждёт видеокарту. Остальные на настольной машине рисует
// видеокарта, и делает это в своём процессе, пока двор собирается дальше: процессору рисовать карту земли
// 4096×4096 полсекунды, и всё это время загрузка стояла. На телефоне по-старому: там память видеокарты дороже.
export function canvas(w, h = w, read = false) {
  // в фоновом потоке (core/remote.js) страницы нет, холст там свой; рисует его сам поток, и точки он всегда читает
  if (typeof document === 'undefined') {
    const c = new globalThis.OffscreenCanvas(w, h);
    return [c, c.getContext('2d', { willReadFrequently: true })];
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', read || Q.touch ? { willReadFrequently: true } : undefined)];
}

// картинка уже на видеокарте: копию в памяти отпускаем, иначе телефону не хватает места.
// Кто дорисовывает свой холст, держит его сам: по needsUpdate картинка возвращается на место.
// крошечная копия для дальних фигур: цвет ткани без самой картинки. Ставит mini = 1 тот, кому она нужна
let pen = null;
function shrink(im) {
  const S = 96, W = im.width, H = im.height, d = new Uint8Array(S * S * 3);
  let q = im.data, w = W, h = H;
  if (!q) {
    pen ||= canvas(S, S, true)[1];
    pen.clearRect(0, 0, S, S);
    pen.drawImage(im, 0, 0, S, S);
    q = pen.getImageData(0, 0, S, S).data;
    w = h = S;
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (Math.floor(((y + 0.5) * h) / S) * w + Math.floor(((x + 0.5) * w) / S)) * 4;
      for (let k = 0; k < 3; k++) d[(y * S + x) * 3 + k] = q[i + k];
    }
  }
  return { w: S, h: S, d, k: 3 };
}
export const mini = (t) => {
  t.mini ||= 1;
  return t;
};
// копия нужна прямо сейчас: снимаем её, не дожидаясь видеокарты
export const small = (t) => {
  if (!t) return null;
  if (t.mini?.d) return t.mini;
  const im = t.source?.data;
  if (!im || im.gone || !im.width || (im.data && im.data.length !== im.width * im.height * 4)) return null;
  return t.mini = shrink(im);
};
let blank = null;
export function thin(t) {
  let ref = null;
  t.isThin = true;
  // Картинку выбросили, а материал теней в three ещё помнит её с прошлого предмета и отправит на видеокарту снова.
  // Исходника уже нет, поэтому подставляем пустую точку: тень от этой картинки не зависит.
  t.addEventListener('dispose', () => {
    const q = t.source.data;
    if (q?.gone && !q.arr) t.source.data = ref?.deref() || (blank ||= canvas(1, 1)[0]);
  });
  t.onUpdate = () => {
    const im = t.source.data;
    if (!im || im.gone || im === blank) return;
    if (t.mini === 1) t.mini = shrink(im);
    if (!globalThis.WeakRef) return;
    ref = new WeakRef(im.data || im);
    if (t.once && im.getContext) {
      im.width = im.height = 0;
      ref = null;
    }
    t.source.data = { gone: true, arr: !!im.data, width: im.width, height: im.height, depth: im.depth };
  };
  Object.defineProperty(t, 'needsUpdate', {
    configurable: true,
    set(v) {
      if (v !== true) return;
      const q = t.source.data;
      if (q?.gone) {
        const c = ref?.deref();
        if (!c) return;
        t.source.data = q.arr ? { data: c, width: q.width, height: q.height, depth: q.depth } : c;
      }
      t.version++;
      t.source.needsUpdate = true;
    },
  });
  return t;
}
// на телефоне крупные картинки вдвое меньше: на таком экране разницы не видно, а памяти вчетверо меньше
export function halve(t, from = 1024) {
  const im = t.image;
  if (!im || im.gone || Math.min(im.width, im.height) < from / 2 || Math.max(im.width, im.height) < from) return t;
  const w = im.width >> 1, h = im.height >> 1;
  if (im.data) {
    const a = im.data, o = new Uint8Array(w * h * 4), W = im.width * 4;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (let k = 0; k < 4; k++) {
          const i = y * 2 * W + x * 8 + k;
          o[(y * w + x) * 4 + k] = (a[i] + a[i + 4] + a[i + W] + a[i + W + 4] + 2) >> 2;
        }
      }
    }
    t.source.data = { data: o, width: w, height: h };
  } else {
    const [c, g] = canvas(w, h);
    // ровно вдвое: обычное сглаживание и так усредняет четыре точки в одну, а «high» на слабом телефоне
    // считает втрое дольше, и картинок таких сотня
    g.imageSmoothingQuality = Q.weak ? 'low' : 'high';
    g.drawImage(im, 0, 0, w, h);
    t.source.data = c;
    t.once = true;
    im.width = im.height = 0;
  }
  return t;
}

// Готовая картинка, которую больше не перерисовывают (витрины, вывески, росписи на стенах: их десятки).
// На слабом устройстве она уходит на видеокарту сразу, не дожидаясь, пока попадёт в кадр: там она не больше
// предела видеокарты, а холст в памяти (до 4 МБ каждый) освобождается. Иначе всё, мимо чего игрок
// ещё не прошёл, лежит в памяти целиком, и телефону с гигабайтом её не хватает.
const soon = new Set();
export const still = (t) => {
  if (Q.weak && t.image?.getContext) {
    t.once = true;
    soon.add(t);
  }
  return t;
};
// то же, и на слабом устройстве вдвое меньше: каждая такая картинка с половину экрана телефона
export const lighter = (t) => still(Q.weak ? halve(t, 512) : t);
// отправить готовые картинки на видеокарту: зовётся в паузах загрузки и понемногу из кадра
export function drain(R, ms = 2) {
  const t0 = performance.now();
  for (const t of soon) {
    soon.delete(t);
    if (!t.source.data?.gone) R.initTexture(t);
    if (performance.now() - t0 > ms) break;
  }
}

export function tex(src, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(src);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = Math.min(aniso, Q.aniso);
  return thin(t);
}

// карта нормалей из бесшовной карты высот
export function normalTex(height, size, strength) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = height[y * size + ((x + size - 1) % size)], r = height[y * size + ((x + 1) % size)];
      const u = height[((y + size - 1) % size) * size + x], d = height[((y + 1) % size) * size + x];
      const nx = (l - r) * strength,
        ny = (u - d) * strength,
        k = 1 / Math.sqrt(nx * nx + ny * ny + 1),
        i = (y * size + x) * 4;
      data[i] = (nx * k * 0.5 + 0.5) * 255;
      data[i + 1] = (ny * k * 0.5 + 0.5) * 255;
      data[i + 2] = (k * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  return dataTex(data, size, size);
}

export function dataTex(data, w, h, repeat = true) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = Math.min(8, Q.aniso);
  t.needsUpdate = true;
  return thin(t);
}

// ── геометрия: всё сводится к position/normal/color, чтобы склеивать в один меш ──
const _c = new THREE.Color();
export function paint(geo, color = '#888') {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  _c.set(color);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = _c.r;
    a[i * 3 + 1] = _c.g;
    a[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
// Коробок при сборке двора тысячи. Раньше каждая шла через BoxGeometry → toNonIndexed → paint: восемь массивов на штуку,
// и на слабом телефоне это полсекунды загрузки. Пишем три массива сразу, порядок вершин тот же, что давал three.js.
let BOX = null;
const _m = new THREE.Matrix4();
export function box(w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0) {
  if (!BOX) {
    const t = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    BOX = [t.attributes.position.array, t.attributes.normal.array];
  }
  const [P0, N0] = BOX, n = P0.length, P = new Float32Array(n), N = new Float32Array(N0), C = new Float32Array(n);
  for (let i = 0; i < n; i += 3) {
    P[i] = P0[i] * w;
    P[i + 1] = P0[i + 1] * h;
    P[i + 2] = P0[i + 2] * d;
  }
  // повороты по очереди, как rotateX → rotateY → rotateZ у геометрии
  for (const [a, axis] of rx || ry || rz ? [[rx, 'X'], [ry, 'Y'], [rz, 'Z']] : []) {
    if (!a) continue;
    const e = _m['makeRotation' + axis](a).elements;
    for (const A of [P, N]) {
      for (let i = 0; i < n; i += 3) {
        const X = A[i], Y = A[i + 1], Z = A[i + 2];
        A[i] = e[0] * X + e[4] * Y + e[8] * Z;
        A[i + 1] = e[1] * X + e[5] * Y + e[9] * Z;
        A[i + 2] = e[2] * X + e[6] * Y + e[10] * Z;
      }
    }
  }
  _c.set(color === undefined ? '#888' : color);
  for (let i = 0; i < n; i += 3) {
    P[i] += x;
    P[i + 1] += y;
    P[i + 2] += z;
    C[i] = _c.r;
    C[i + 1] = _c.g;
    C[i + 2] = _c.b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return g;
}
const _up = new THREE.Vector3(0, 1, 0);
export function rod(a, b, r0, color, r1 = r0, seg = 7) {
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), len = D.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  g.translate(0, len / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_up, D.normalize()));
  return paint(g.translate(A.x, A.y, A.z), color);
}
export const merge = (list) => mergeGeometries(list, false);

// тело вращения с мятым сечением: [y, полуширина x, полуширина z, сдвиг x, сдвиг z]
export function loft(S, seg = 24, wr = 0, seed = 1, open = false) {
  const P = [], U = [], I = [], n = S.length, r = rng(seed), ph = [r() * 6, r() * 6, r() * 6];
  S.forEach(([y, a, b, cx = 0, cz = 0], i) => {
    for (let k = 0; k <= seg; k++) {
      const u = k / seg, t = (u - 0.5) * 6.28318, e = 2.15, c = Math.cos(t), s = Math.sin(t);
      const q = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), -1 / e);
      const w = 1 +
        wr *
          (Math.sin(y * 46 + t * 2 + ph[0]) * 0.5 + Math.sin(y * 27 - t * 3 + ph[1]) * 0.6 +
            Math.sin(t * 5 + y * 13 + ph[2]) * 0.3);
      P.push(cx + s * q * a * w, y, cz + c * q * b * w);
      U.push(u, i / (n - 1));
      if (i && k) {
        const m = i * (seg + 1) + k;
        I.push(m - seg - 2, m - 1, m, m - seg - 2, m, m - seg - 1);
      }
    }
  });
  if (S[0][0] > S[n - 1][0]) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; }
  // I ориентирован для y вверх; при спуске вниз перевёрнут выше
  for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
