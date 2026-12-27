import * as THREE from 'three';

// Дальним людям столько треугольников не нужно. Вершины остаются общими, меняется только список треугольников:
// всё, что попало в одну клетку сетки, сливается в одну точку, а схлопнувшиеся треугольники выбрасываются.
// done: полная модель → грубые по ступеням, fineOf: грубая → полная. На самой фигуре ничего не храним: при копировании
// тела userData превращается в обычный текст, и модель теряется
const done = new WeakMap(), fineOf = new WeakMap(), queue = [];
const CELL = [0, 0.017, 0.034]; // ступени: 1 с нескольких метров, 2 вдали

export function coarse(geo, size = CELL[2]) {
  const P = geo.attributes.position, n = P.count, src = geo.index?.array;
  const cell = new Map(), to = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const k = (Math.round(P.getX(i) / size) + 512) * 1048576 + (Math.round(P.getY(i) / size) + 512) * 1024 +
      Math.round(P.getZ(i) / size) + 512;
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

// переключить фигуру: 0 полная, 1 полегче, 2 грубая. Грубая считается по одной детали за кадр
export function detail(group, far) {
  const step = +far;
  let ready = true;
  group.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || m.geometry.groups.length || m.geometry.morphAttributes.position) return;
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
export function lodStep() {
  const [g, step] = queue.shift() || [];
  if (!g || done.get(g)?.[step]) return;
  // лицо и маска с рисунком: вблизи клетка мельче, иначе рисунок смажется
  const q = coarse(g, step === 1 && g.attributes.uv ? 0.01 : CELL[step]);
  if (!done.has(g)) done.set(g, []);
  done.get(g)[step] = q;
  if (q !== g) fineOf.set(q, g);
}
