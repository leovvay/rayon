import * as THREE from 'three';

// Дальним людям столько треугольников не нужно. Вершины остаются общими, меняется только список треугольников:
// всё, что попало в одну клетку сетки, сливается в одну точку, а схлопнувшиеся треугольники выбрасываются.
// done: полная модель → грубые по ступеням, fineOf: грубая → полная. На самой фигуре ничего не храним: при копировании
// тела userData превращается в обычный текст, и модель теряется
const done = new WeakMap(), fineOf = new WeakMap(), queue = [];
const CELL = [0, 0.017, 0.034, 0.07]; // ступени: 1 с нескольких метров, 2 вдали, 3 совсем далеко

// tint: сливать только вершины одного цвета. Иначе у вещи из тонких слоёв (стекло фары, под ним линза, под ней корпус)
// слои перемешаются и фара «оплывёт»
export function coarse(geo, size = CELL[2], tint = false) {
  const P = geo.attributes.position, n = P.count, src = geo.index?.array, C = tint && geo.attributes.color;
  const cell = new Map(), to = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let k = (Math.round(P.getX(i) / size) + 512) * 1048576 + (Math.round(P.getY(i) / size) + 512) * 1024 +
      Math.round(P.getZ(i) / size) + 512;
    if (C) {
      const c = Math.round(C.getX(i) * 127) * 16384 + Math.round(C.getY(i) * 127) * 128 + Math.round(C.getZ(i) * 127);
      k += c * 2147483648;
    }
    const first = cell.get(k);
    if (first === undefined) cell.set(k, i);
    to[i] = first ?? i;
  }
  const total = src ? src.length : n, limit = Math.floor(total * 0.7);
  const out = n > 65535 ? new Uint32Array(limit) : new Uint16Array(limit);
  let count = 0;
  for (let i = 0; i < total; i += 3) {
    const a = to[src ? src[i] : i], b = to[src ? src[i + 1] : i + 1], c = to[src ? src[i + 2] : i + 2];
    if (a === b || b === c || a === c) continue;
    if (count + 3 > limit) return geo;
    out[count++] = a;
    out[count++] = b;
    out[count++] = c;
  }
  const g = new THREE.BufferGeometry();
  for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  g.setIndex(new THREE.BufferAttribute(out.slice(0, count), 1));
  g.boundingSphere = geo.boundingSphere;
  g.boundingBox = geo.boundingBox;
  return g;
}
export const fine = (g) => fineOf.get(g) || g;

// Грубая сетка из coarse() делит вершины с полной: треугольников меньше, а памяти столько же.
// Здесь оставляем только те вершины, на которые ссылаются треугольники: слабому устройству полная модель не нужна вовсе.
export function compact(geo) {
  const src = geo.index?.array;
  if (!src) return geo;
  const n = geo.attributes.position.count, to = new Int32Array(n).fill(-1), from = [];
  for (let i = 0; i < src.length; i++) {
    if (to[src[i]] < 0) {
      to[src[i]] = from.length;
      from.push(src[i]);
    }
  }
  if (from.length > n * 0.9) return geo;
  const g = new THREE.BufferGeometry(), m = from.length;
  for (const k in geo.attributes) {
    const a = geo.attributes[k], s = a.itemSize, data = new a.array.constructor(m * s);
    for (let i = 0; i < m; i++) for (let j = 0; j < s; j++) data[i * s + j] = a.array[from[i] * s + j];
    g.setAttribute(k, new THREE.BufferAttribute(data, s, a.normalized));
  }
  const index = m > 65535 ? new Uint32Array(src.length) : new Uint16Array(src.length);
  for (let i = 0; i < src.length; i++) index[i] = to[src[i]];
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.userData = geo.userData;
  return g;
}

// переключить фигуру: 0 полная, 1 полегче, 2 грубая, 3 болванчик. Грубая считается по одной детали за кадр
export function detail(group, far) {
  const step = +far;
  let ready = true;
  group.traverse((m) => {
    if (!m.isMesh) return;
    // кисти и ботинки на самой дальней ступени не рисуем вовсе: это точка-другая экрана и четыре вызова на человека.
    // Прячем слоем, а не visible: видимостью кулака и ствола распоряжается сама игра
    if (m.userData.small) m.layers.set(step === 3 ? 5 : 0);
    if (m.isInstancedMesh || m.geometry.groups.length || m.geometry.morphAttributes.position) return;
    const full = fine(m.geometry);
    if (!step) {
      m.geometry = full;
      return;
    }
    if (full.attributes.position.count < 900) return;
    const g = done.get(full)?.[step];
    if (g) m.geometry = g;
    else {
      ready = false;
      if (!queue.some((q) => q[0] === full && q[1] === step)) queue.push([full, step]);
    }
  });
  return ready;
}
// Фигура, которая всегда в кадре (свой персонаж): на слабом устройстве держим её на ступени step,
// а когда её разглядывают вблизи (on = false), возвращаем полную. Вызывать каждый кадр: дёшево, пока ничего не менялось.
export function slimmer(step) {
  let obj = null, now = -1;
  return (group, on) => {
    if (!step) return;
    const want = on ? step : 0;
    if (obj === group && now === want) return;
    if (detail(group, want)) [obj, now] = [group, want];
  };
}
export function lodStep() {
  const [g, step] = queue.shift() || [];
  if (!g || done.get(g)?.[step]) return;
  // лицо и маска с рисунком: вблизи клетка мельче, иначе рисунок смажется
  const q = coarse(g, step === 1 && g.attributes.uv ? 0.01 : CELL[step]);
  if (!done.has(g)) done.set(g, []);
  done.get(g)[step] = q;
  if (q !== g) fineOf.set(q, g);
}
