// Вырезалка: пробивает рваную дыру в любой неподвижной сетке, будь то стена, крыша или асфальт.
// Дыра это многоугольник вокруг точки удара. Каждый задетый треугольник режем по нему точно,
// все его свойства (картинка, цвет, номер окна) на новых углах получаются сами.
// Пока ничего не сломано, вырезалка не стоит ничего: шейдеры и обычные сетки не меняются.
import * as THREE from 'three';
import { raw } from '../render/geometry.js';
import { relief } from '../world/terrain.js';
import { rng } from '../core/utils.js';

const MAT = ['instanceMatrix', 16], COL = ['instanceColor', 3], TILE = ['aTile', 1];

// ── дыра ──
// c: точка на поверхности, u v n: оси (вдоль, вверх, наружу), box: [a0, a1, b0, b1] куда нельзя вылезти
// длинный список в push(...) не помещается: стек кончается
const add = (to, L) => {
  for (const q of L) to.push(q);
};
export function makeHole({ c, u, v, n, R, din = 0.55, dout = 1.75, box = null, seed = 1, rag = 0.34 }) {
  const N = R < 0.6 ? 11 : R < 1.7 ? 19 : 26, r = rng(seed), poly = [];
  for (let i = 0; i < N; i++) {
    const a = ((i + r.range(-0.28, 0.28)) / N) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
    let l = R * (1 - rag / 2 + rag * r()), edge = false;
    if (box) {
      const k = Math.min(
        x > 1e-6 ? box[1] / x : x < -1e-6 ? box[0] / x : 1e9,
        y > 1e-6 ? box[3] / y : y < -1e-6 ? box[2] / y : 1e9,
      );
      if (k < l) [l, edge] = [Math.max(0.02, k), true];
    }
    poly.push([x * l, y * l, edge]);
  }
  const A = poly.map((p) => p[0]), B = poly.map((p) => p[1]);
  const h = {
    c,
    u,
    v,
    n,
    R,
    din,
    dout,
    poly,
    a0: Math.min(...A),
    a1: Math.max(...A),
    b0: Math.min(...B),
    b1: Math.max(...B),
  };
  h.min = [1e9, 1e9, 1e9];
  h.max = [-1e9, -1e9, -1e9];
  for (const a of [h.a0, h.a1]) {
    for (const b of [h.b0, h.b1]) {
      for (const d of [-din, dout]) {
        for (let k = 0; k < 3; k++) {
          const q = c[k] + u[k] * a + v[k] * b + n[k] * d;
          h.min[k] = Math.min(h.min[k], q);
          h.max[k] = Math.max(h.max[k], q);
        }
      }
    }
  }
  return h;
}
// точка (a, b) внутри дыры? k сжимает или раздувает её
export function within(h, a, b, k = 1) {
  a /= k;
  b /= k;
  if (a < h.a0 || a > h.a1 || b < h.b0 || b > h.b1) return false;
  const P = h.poly, N = P.length;
  for (let i = 0; i < N; i++) {
    const p = P[i], q = P[(i + 1) % N];
    if (p[0] * b - p[1] * a < 0 || a * q[1] - b * q[0] < 0) continue;
    return (q[0] - p[0]) * (b - p[1]) - (q[1] - p[1]) * (a - p[0]) >= 0;
  }
  return false;
}

const mix = (p, q, t) => {
  const n = p.r.length, r = new Array(n);
  for (let i = 0; i < n; i++) r[i] = p.r[i] + (q.r[i] - p.r[i]) * t;
  return { r, a: p.a + (q.a - p.a) * t, b: p.b + (q.b - p.b) * t, d: p.d + (q.d - p.d) * t };
};
// оставить часть многоугольника, где f >= 0
function side(P, f) {
  const out = [];
  let q = P[P.length - 1], y = f(q);
  for (const p of P) {
    const x = f(p);
    if ((x >= 0) !== (y >= 0)) out.push(mix(q, p, y / (y - x)));
    if (x >= 0) out.push(p);
    q = p;
    y = x;
  }
  return out.length > 2 ? out : null;
}
// откусить от треугольника дыру. null: не задело; иначе список уцелевших кусков
export function bite(T, h, tops = null) {
  let P = T.map((r) => {
    const x = r[0] - h.c[0], y = r[1] - h.c[1], z = r[2] - h.c[2];
    return {
      r,
      a: x * h.u[0] + y * h.u[1] + z * h.u[2],
      b: x * h.v[0] + y * h.v[1] + z * h.v[2],
      d: x * h.n[0] + y * h.n[1] + z * h.n[2],
    };
  });
  const lo = (k) => Math.min(P[0][k], P[1][k], P[2][k]), hi = (k) => Math.max(P[0][k], P[1][k], P[2][k]);
  if (
    lo('a') >= h.a1 || hi('a') <= h.a0 || lo('b') >= h.b1 || hi('b') <= h.b0 || lo('d') >= h.dout || hi('d') <= -h.din
  ) return null;
  if (tops) { // высота земли в углах дыры: по ней ляжет край ямы
    const [p, q, s] = P, D = (q.a - p.a) * (s.b - p.b) - (s.a - p.a) * (q.b - p.b);
    if (Math.abs(D) > 1e-9) {
      h.poly.forEach(([a, b], i) => {
        const k = ((a - p.a) * (s.b - p.b) - (s.a - p.a) * (b - p.b)) / D,
          l = ((q.a - p.a) * (b - p.b) - (a - p.a) * (q.b - p.b)) / D;
        if (k < -1e-3 || l < -1e-3 || k + l > 1.001) return;
        const y = p.r[1] + p.r[3] + (q.r[1] + q.r[3] - p.r[1] - p.r[3]) * k + (s.r[1] + s.r[3] - p.r[1] - p.r[3]) * l;
        tops[i] = Math.max(tops[i] ?? -1e9, y);
      });
    }
  }
  const keep = [];
  for (
    const f of [
      (p) => h.dout - p.d,
      (p) => p.d + h.din,
      (p) => h.a1 - p.a,
      (p) => p.a - h.a0,
      (p) => h.b1 - p.b,
      (p) => p.b - h.b0,
    ]
  ) {
    const o = side(P, (p) => -f(p));
    if (o) keep.push(o);
    P = side(P, f);
    if (!P) return null;
  }
  const L = h.poly, N = L.length;
  let gone = false;
  for (let i = 0; i < N; i++) {
    const [x0, y0] = L[i], [x1, y1] = L[(i + 1) % N];
    let s = side(P, (p) => x0 * p.b - y0 * p.a);
    s &&= side(s, (p) => p.a * y1 - p.b * x1);
    if (!s) continue;
    const f = (p) => (x1 - x0) * (p.b - y0) - (y1 - y0) * (p.a - x0), o = side(s, (p) => -f(p));
    if (o) keep.push(o);
    if (side(s, f)) gone = true;
  }
  return gone ? keep : null;
}
const area = (a, b, c) => {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2];
  return Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u);
};
const fan = (P, out) => {
  for (let i = 2; i < P.length; i++) {
    if (area(P[0].r, P[i - 1].r, P[i].r) > 1e-6) out.push([P[0].r, P[i - 1].r, P[i].r]);
  }
};
const outside = (T, h) => {
  for (let k = 0; k < 3; k++) {
    if (
      (T[0][k] < h.min[k] && T[1][k] < h.min[k] && T[2][k] < h.min[k]) ||
      (T[0][k] > h.max[k] && T[1][k] > h.max[k] && T[2][k] > h.max[k])
    ) return true;
  }
  return false;
};

// ── сетки, которые можно резать ──
// треугольник пополам: где f больше нуля и где меньше
export function halve(T, f) {
  const out = [[], []];
  for (const [k, s] of [[0, 1], [1, -1]]) {
    const Q = [];
    for (let i = 0; i < 3; i++) {
      const p = T[i], q = T[(i + 1) % 3], x = f(p) * s, y = f(q) * s;
      if (x >= 0) Q.push(p);
      if ((x >= 0) !== (y >= 0)) Q.push(p.map((c, j) => c + (q[j] - c) * (x / (x - y))));
    }
    for (let i = 2; i < Q.length; i++) out[k].push([Q[0], Q[i - 1], Q[i]]);
  }
  return out;
}
export function makeCarver({ scene, facades, shadows }) {
  const plain = [],
    packs = new Map(),
    hidden = [],
    batches = facades?.batches || [],
    v = new THREE.Vector3(),
    ball = new THREE.Sphere(),
    M = new THREE.Matrix4(),
    I4 = new THREE.Matrix4();
  let found = false;
  const find = () => {
    found = true;
    scene.updateMatrixWorld();
    scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !(o.userData.wreck || o.userData.junk) || Array.isArray(o.material)) return;
      const g = o.geometry, A = g.attributes;
      if (!A.position || Object.values(A).some((a) => a.isInterleavedBufferAttribute)) return;
      if (!g.boundingSphere) g.computeBoundingSphere();
      plain.push({
        o,
        junk: !o.userData.wreck, // гаражи, площадки, киоски: их не режут, они разлетаются на детали
        ground: o.userData.wreck ? o.userData.wreck === 'ground' : null,
        ball: g.boundingSphere.clone().applyMatrix4(o.matrixWorld),
        flat: o.matrixWorld.equals(I4),
        names: Object.keys(A).filter((n) => n !== 'position'),
        tris: [],
        cut: [],
        patch: null,
      });
    });
  };
  // вершины земли общие для двух десятков сеток: прочитали с видеокарты один раз и держим, пока ломают
  const held = new Map();
  let used = 0;
  const read = (a) => {
    used = performance.now();
    if (a.array) return a.array;
    if (!held.has(a)) held.set(a, raw(a));
    return held.get(a);
  };
  const num = (a) => {
    const d = read(a);
    if (!a.normalized) return d;
    const k = d instanceof Uint8Array
      ? 1 / 255
      : d instanceof Uint16Array
      ? 1 / 65535
      : d instanceof Int8Array
      ? 1 / 127
      : 1 / 32767;
    return Float32Array.from(d, (x) => x * k);
  };
  // перебрать треугольники рядом, ничего не меняя
  const look = (s, box, f) => {
    const g = s.o.geometry, P = read(g.attributes.position), I = g.index ? read(g.index) : null, m = s.o.matrixWorld;
    const at = (i) => {
      if (s.flat) return [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
      v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(m);
      return [v.x, v.y, v.z];
    };
    for (let t = 0, n = I ? I.length : g.attributes.position.count; t < n; t += 3) {
      const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2;
      if (a === b || b === c) continue;
      if (s.flat) {
        const x = P[a * 3], z = P[a * 3 + 2];
        if (x < box.min[0] - 9 || x > box.max[0] + 9 || z < box.min[2] - 9 || z > box.max[2] + 9) continue;
      }
      const T = [at(a), at(b), at(c)];
      if (!outside(T, box)) f(T, t);
    }
  };
  // вынуть из сетки треугольники, на которых test вернул true
  const lift = (s, box, test) => {
    const g = s.o.geometry, A = g.attributes, P = read(A.position);
    if (!g.index) {
      const n = A.position.count, I = n < 65536 ? new Uint16Array(n) : new Uint32Array(n);
      for (let i = 0; i < n; i++) I[i] = i;
      g.setIndex(new THREE.BufferAttribute(I, 1));
    }
    const I = raw(g.index), m = s.o.matrixWorld, F = [];
    let data = null, from = 1e9, to = -1;
    const at = (i) => {
      if (s.flat) return [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
      v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(m);
      return [v.x, v.y, v.z];
    };
    const row = (i, p) => {
      const r = [p[0], p[1], p[2], relief.at(p[0], p[2])];
      for (const [d, n, dir] of data) {
        if (dir && !s.flat) {
          v.set(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]).transformDirection(m);
          r.push(v.x, v.y, v.z);
        } else for (let k = 0; k < n; k++) r.push(d[i * n + k]);
      }
      return r;
    };
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2];
      if (a === b || b === c) continue;
      if (s.flat && box) { // быстрый отсев, пока ничего не создали
        const x0 = P[a * 3], x1 = P[b * 3], x2 = P[c * 3];
        if (
          (x0 < box.min[0] && x1 < box.min[0] && x2 < box.min[0]) ||
          (x0 > box.max[0] && x1 > box.max[0] && x2 > box.max[0])
        ) continue;
        const z0 = P[a * 3 + 2], z1 = P[b * 3 + 2], z2 = P[c * 3 + 2];
        if (
          (z0 < box.min[2] && z1 < box.min[2] && z2 < box.min[2]) ||
          (z0 > box.max[2] && z1 > box.max[2] && z2 > box.max[2])
        ) continue;
      }
      const T = [at(a), at(b), at(c)];
      if (box && outside(T, box)) continue;
      if (!test(T, t)) continue;
      data ||= s.names.map((n) => [num(A[n]), A[n].itemSize, n === 'normal']);
      F.push([row(a, T[0]), row(b, T[1]), row(c, T[2])]);
      s.cut.push([t, a, b, c]);
      I[t + 1] = I[t + 2] = a;
      from = Math.min(from, t);
      to = Math.max(to, t + 3);
    }
    if (to > 0) {
      g.index.array = I;
      g.index.addUpdateRange(from, to - from);
      g.index.needsUpdate = true;
    }
    return F;
  };
  // сетка из рядов; at: с какого числа в ряду начинается место, L: [имя, размер]
  const build = (tris, at, L) => {
    const n = tris.length * 3, g = new THREE.BufferGeometry(), size = [['position', 3, at], ...L];
    let k = at ? at + 3 : 4;
    for (const q of size) {
      if (q[2] === undefined) {
        q[2] = k;
        k += q[1];
      }
    }
    for (const [name, s, o] of size) {
      const A = new Float32Array(n * s);
      let i = 0;
      for (const T of tris) for (const r of T) for (let j = 0; j < s; j++) A[i++] = r[o + j];
      g.setAttribute(name, new THREE.BufferAttribute(A, s));
    }
    // место в мире стоит в начале ряда
    const b = new THREE.Box3();
    for (const T of tris) for (const r of T) b.expandByPoint(v.set(r[0], r[1], r[2]));
    g.boundingBox = b;
    g.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
    return g;
  };
  const drop = (q) => {
    if (!q.patch) return;
    q.patch.removeFromParent();
    q.patch.geometry.dispose();
    if (q.patch.isInstancedMesh) q.patch.dispose();
    q.patch = null;
  };
  const place = (m, like) => {
    m.castShadow = like.castShadow;
    m.receiveShadow = like.receiveShadow;
    m.renderOrder = like.renderOrder;
    m.matrixAutoUpdate = false;
    m.userData.carved = true;
    scene.add(m);
    return m;
  };
  const plainMesh = (s, tris) => {
    const A = s.o.geometry.attributes;
    return place(new THREE.Mesh(build(tris, 0, s.names.map((n) => [n, A[n].itemSize])), s.o.material), s.o);
  };
  const packMesh = (q, tris) => {
    const L = [...q.names, MAT];
    if (q.b.cols) L.push(COL);
    if (q.b.tiles) L.push(TILE);
    const like = q.b.levels[0].mesh,
      g = build(tris, 3, L.map((e) => [...e])),
      m = new THREE.InstancedMesh(g, like.material, 1);
    // номер, цвет и место панели записаны прямо в вершины: так одной сеткой рисуется сколько угодно разных кусков
    if (q.b.cols) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3);
    m.setMatrixAt(0, I4);
    m.boundingSphere = g.boundingSphere;
    return place(m, like);
  };
  const refresh = (q) => {
    drop(q);
    if (q.tris.length) q.patch = q.b ? packMesh(q, q.tris) : plainMesh(q, q.tris);
  };
  // резать готовые куски
  const recut = (L, h, tops, ground) => {
    const out = [];
    let hit = false;
    for (const T of L) {
      const K = outside(T, h) ? null : bite(T, h, tops);
      if (!K) {
        out.push(T);
        continue;
      }
      hit = true;
      const n = out.length;
      for (const P of K) fan(P, out);
      if (ground) { // новые углы встают ровно туда, где земля была нарисована
        for (let i = n; i < out.length; i++) {
          for (const r of out[i]) {
            const e = relief.at(r[0], r[2]);
            r[1] += r[3] - e;
            r[3] = e;
          }
        }
      }
    }
    return hit ? out : null;
  };
  // ── пачки панелей двора ──
  const tri = (b) => {
    if (b.tri) return b.tri;
    const g = b.levels[0].mesh.geometry, A = g.attributes, I = g.index ? raw(g.index) : null;
    const names = Object.keys(A).filter((n) => !['position', 'aTile', 'instanceMatrix', 'instanceColor'].includes(n))
      .map((n) => [n, A[n].itemSize]);
    const P = raw(A.position), D = names.map(([n, s]) => [num(A[n]), s]), n = I ? I.length : A.position.count, L = [];
    for (let i = 0; i < n; i++) {
      const k = I ? I[i] : i, r = [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]];
      for (const [d, s] of D) for (let j = 0; j < s; j++) r.push(d[k * s + j]);
      L.push(r);
    }
    return b.tri = { names, L };
  };
  const bake = (b, i) => { // одна панель рядами: место в мире, своё место, свойства, матрица, цвет, номер
    const { L } = tri(b), m = b.mats.data, out = [], tail = [];
    for (let k = 0; k < 16; k++) tail.push(m[i * 16 + k]);
    if (b.cols) tail.push(b.cols.data[i * 3], b.cols.data[i * 3 + 1], b.cols.data[i * 3 + 2]);
    if (b.tiles) tail.push(b.tiles.data[i]);
    M.fromArray(tail);
    const R = L.map((r) => {
      v.set(r[0], r[1], r[2]).applyMatrix4(M);
      return [v.x, v.y, v.z, ...r, ...tail];
    });
    for (let k = 0; k < R.length; k += 3) out.push([R[k], R[k + 1], R[k + 2]]);
    return out;
  };
  const hide = (b, block, i) => {
    const d = b.mats.data;
    hidden.push([b, block, i, d.slice(i * 16, i * 16 + 16)]);
    d.fill(0, i * 16, i * 16 + 16);
    block.hidden = true;
  };
  const pack = (b, section) => {
    const k = b.key + '#' + section;
    let q = packs.get(k);
    if (!q) packs.set(k, q = { b, section, names: tri(b).names, tris: [], patch: null });
    return q;
  };
  const each = (b, block, f) => {
    for (const p of block.parts) {
      for (let i = p.from; i < p.from + p.count; i++) if (b.mats.data[i * 16 + 15]) f(i);
    }
  };
  const carver = {
    // hs: дыры в одном месте; ground: режем землю, иначе дома. tops: сюда лягут высоты края
    cut(h, ground = false, tops = null) {
      if (!found) find();
      const mid = [0, 1, 2].map((k) => (h.min[k] + h.max[k]) / 2),
        R = Math.hypot(...[0, 1, 2].map((k) => h.max[k] - h.min[k])) / 2;
      let n = 0;
      for (const s of plain) {
        if (s.ground !== ground && (ground || !s.o.userData.home)) continue; // лепнина особого дома рвётся вместе со стеной
        const { center: c, radius } = s.ball;
        if (Math.hypot(c.x - mid[0], c.y - mid[1], c.z - mid[2]) > radius + R) continue;
        const fresh = lift(s, h, (T) => bite(T, h));
        if (!fresh.length && !s.tris.length) continue;
        const L = recut(fresh.length ? s.tris.concat(fresh) : s.tris, h, tops, true);
        if (!L) continue;
        s.tris = L;
        refresh(s);
        n++;
      }
      if (!ground) {
        for (const b of batches) {
          for (const block of b.all) {
            const { center: c, radius } = block.bounds;
            if (Math.hypot(c.x - mid[0], c.y - mid[1], c.z - mid[2]) > radius + R) continue;
            const add = [];
            each(b, block, (i) => {
              ball.copy(b.bounds).applyMatrix4(M.fromArray(b.mats.data, i * 16));
              if (ball.center.distanceTo(v.set(...mid)) > ball.radius + R) return;
              const T = bake(b, i);
              if (!T.some((t) => !outside(t, h) && bite(t, h))) return;
              hide(b, block, i);
              for (const t of T) add.push(t);
            });
            const q = packs.get(b.key + '#' + block.section);
            if (!add.length && !q?.tris.length) continue;
            const o = q || pack(b, block.section), L = recut(o.tris.concat(add), h, null, false);
            if (!L) continue;
            o.tris = L;
            refresh(o);
            n++;
          }
        }
      }
      if (n) shadows();
      return n;
    },
    // разнести на детали всё мелкое вокруг точки. skip(x, z): это не трогать. Вернёт куски с размерами
    shatter(c, r, skip, floor) {
      if (!found) find();
      const W = r + 5,
        box = { min: [c.x - W, -3, c.z - W], max: [c.x + W, 14, c.z + W] },
        out = [],
        cell = Math.min(1.7, Math.max(0.7, r));
      const far = (b) =>
        Math.hypot(...[c.x, c.y, c.z].map((q, k) => Math.max(b.min[k] - q, 0, q - b.max[k]) * (k === 1 ? 0.6 : 1)));
      const bounds = (L) => {
        const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
        for (const T of L) {
          for (const p of T) {
            for (let k = 0; k < 3; k++) {
              if (p[k] < min[k]) min[k] = p[k];
              if (p[k] > max[k]) max[k] = p[k];
            }
          }
        }
        return { min, max };
      };
      // детали: треугольники, у которых общие углы
      const parts = (L, pts) => {
        const up = L.map((_, i) => i), at = new Map();
        const root = (i) => {
          while (up[i] !== i) i = up[i] = up[up[i]];
          return i;
        };
        L.forEach((e, i) => {
          for (const p of pts(e)) {
            const k = Math.round(p[0] * 250) + ',' + Math.round(p[1] * 250) + ',' + Math.round(p[2] * 250),
              j = at.get(k);
            if (j === undefined) at.set(k, i);
            else up[root(i)] = root(j);
          }
        });
        const G = new Map();
        L.forEach((e, i) => {
          const k = root(i);
          (G.get(k) || G.set(k, []).get(k)).push(e);
        });
        return [...G.values()];
      };
      const wanted = (b, q) => {
        const s = [0, 1, 2].map((k) => b.max[k] - b.min[k]);
        return far(b) < r && b.max[1] > 0.08 && Math.max(...s) > 0.05 &&
          !skip((b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2, q.junk);
      };
      // что осталось без опоры, падает следом: крыша без столбов, полка без стойки
      const settle = (out) => {
        const N = [], B = { min: [c.x - r - 3, -3, c.z - r - 3], max: [c.x + r + 3, 14, c.z + r + 3] };
        for (const s of plain) {
          if (
            s.ground || !s.o.visible || Math.hypot(s.ball.center.x - c.x, s.ball.center.z - c.z) > s.ball.radius + r + 3
          ) continue;
          const seen = [];
          look(s, B, (T, t) => void seen.push([t, T]));
          for (const G of parts(seen, (e) => e[1])) N.push({ s, G, ...bounds(G.map((e) => e[1])) });
          if (s.tris.length) { for (const G of parts(s.tris, (T) => T)) N.push({ s, own: G, ...bounds(G) }); }
          if (N.length > 900) return;
        }
        const meet = (a, b, m) => [0, 1, 2].every((k) => a.min[k] - m < b.max[k] && a.max[k] + m > b.min[k]);
        const mid = (e, k) => (e.min[k] + e.max[k]) / 2;
        const line = N.filter((e) => {
          e.ok = e.min[1] < floor(mid(e, 0), mid(e, 2)) + 0.35 || skip(mid(e, 0), mid(e, 2), e.s.junk) ||
            [0, 2].some((k) => e.min[k] < B.min[k] || e.max[k] > B.max[k]);
          return e.ok;
        });
        for (let e; (e = line.pop());) {
          for (const q of N) if (!q.ok && meet(e, q, 0.05)) line.push(q), q.ok = true;
        }
        // падает только то, что касалось разбитого
        const gone = out.slice(), fall = new Set();
        for (let e; (e = gone.pop());) {
          for (const q of N) if (!q.ok && !fall.has(q) && meet(e, q, 0.12)) fall.add(q), gone.push(q);
        }
        const S = new Map();
        for (const e of fall) (S.get(e.s) || S.set(e.s, []).get(e.s)).push(e);
        for (const [s, L] of S) {
          const old = new Set(L.flatMap((e) => e.own || [])),
            ids = new Set(L.flatMap((e) => (e.G || []).map((q) => q[0])));
          const fresh = ids.size ? lift(s, B, (_, t) => ids.has(t)) : [];
          s.tris = s.tris.filter((T) => !old.has(T));
          for (const e of L) if (e.own) out.push({ s, tris: e.own, min: e.min, max: e.max });
          for (const G of parts(fresh, (T) => T)) out.push({ s, tris: G, ...bounds(G) });
          refresh(s);
        }
      };
      for (const s of plain) {
        if (s.ground || !s.o.visible) continue;
        const { center: q, radius } = s.ball;
        if (Math.hypot(q.x - c.x, q.z - c.z) > radius + r) continue;
        // сначала только смотрим, какие детали задело
        const seen = [];
        look(s, box, (T, t) => void seen.push([t, T]));
        const take = new Set();
        for (const G of parts(seen, (e) => e[1])) {
          if (wanted(bounds(G.map((e) => e[1])), s)) { for (const e of G) take.add(e[0]); }
        }
        const fresh = take.size ? lift(s, box, (_, t) => take.has(t)) : [], stay = [];
        let L = fresh;
        if (s.tris.length) {
          for (const G of parts(s.tris, (T) => T)) add(wanted(bounds(G), s) ? L : stay, G);
        }
        if (!L.length) continue;
        for (const G of parts(L, (T) => T)) {
          const b = bounds(G), size = Math.max(...[0, 1, 2].map((k) => b.max[k] - b.min[k]));
          if (size < cell * 1.8) {
            out.push({ s, tris: G, ...b });
            continue;
          }
          // длинное ломаем по клеткам: ближние куски летят, дальние остаются стоять
          let M = [G];
          for (let k = 0; k < 3; k++) {
            const n = Math.max(1, Math.round((b.max[k] - b.min[k]) / cell)), w = (b.max[k] - b.min[k]) / n;
            if (n < 2) continue;
            M = M.flatMap((Q) => {
              const P = [];
              let rest = Q;
              for (let i = 1; i < n && rest.length; i++) {
                const at = b.min[k] + i * w, a = [], z = [];
                for (const T of rest) {
                  const [x, y] = halve(T, (p) => at - p[k]);
                  a.push(...x);
                  z.push(...y);
                }
                P.push(a);
                rest = z;
              }
              P.push(rest);
              return P.filter((e) => e.length);
            });
          }
          for (const Q of M) {
            const e = bounds(Q);
            if (far(e) < r * 0.8) out.push({ s, tris: Q, ...e });
            else add(stay, Q);
          }
        }
        L = null;
        s.tris = stay;
        refresh(s);
      }
      if (out.length) settle(out);
      return out;
    },
    // отдельный обломок со своим центром
    chip(e) {
      const A = e.s.o.geometry.attributes,
        g = build(e.tris, 0, e.s.names.map((n) => [n, A[n].itemSize])),
        q = g.boundingBox.getCenter(new THREE.Vector3());
      g.translate(-q.x, -q.y, -q.z);
      const m = new THREE.Mesh(g, e.s.o.material);
      m.position.copy(q);
      m.receiveShadow = true;
      m.addEventListener('removed', () => g.dispose());
      return m;
    },
    // забрать дом целиком. own(x, z): точка этого дома; sections: его куски во дворе
    // вернёт [источник, треугольники], из них соберём падающие части
    take(box, own, sections) {
      if (!found) find();
      const out = [];
      for (const s of plain) {
        if (s.ground) continue;
        const { center: c, radius } = s.ball;
        if (Math.hypot(c.x - box.x, c.z - box.z) > radius + box.r) continue;
        // особое здание падает целиком, с портиком и башней; скамейки и забор рядом остаются
        const home = s.o.userData.home && own(...s.o.userData.home);
        const zone = home
          ? { ...box, min: box.min.map((v) => v - 9), max: box.max.map((v, k) => v + (k === 1 ? 60 : 9)) }
          : box;
        const mine = (T) =>
          home && Math.max(T[0][1], T[1][1], T[2][1]) > 3.2 ||
          (!s.junk || Math.max(T[0][1], T[1][1], T[2][1]) > 0.3) &&
            own((T[0][0] + T[1][0] + T[2][0]) / 3, (T[0][2] + T[1][2] + T[2][2]) / 3);
        const L = lift(s, zone, mine), rest = [];
        for (const T of s.tris) (mine(T) ? L : rest).push(T);
        if (rest.length !== s.tris.length) {
          s.tris = rest;
          refresh(s);
        }
        if (L.length) out.push([s, L]);
      }
      for (const b of batches) {
        const L = [];
        for (const block of b.all) {
          const whole = sections.has(block.section);
          if (!whole) {
            const { center: c, radius } = block.bounds;
            if (!b.key.startsWith('porch:') || Math.hypot(c.x - box.x, c.z - box.z) > radius + box.r) continue;
          }
          each(b, block, (i) => {
            const d = b.mats.data;
            if (!whole && !own(d[i * 16 + 12], d[i * 16 + 14])) return;
            if (b.proxy || !facades.far) { for (const T of bake(b, i)) L.push(T); }
            hide(b, block, i);
          });
        }
        for (const q of packs.values()) {
          if (q.b !== b || !sections.has(q.section)) continue;
          q.tris = [];
          drop(q);
        }
        if (L.length) out.push([pack(b, -1), L]);
      }
      shadows();
      return out;
    },
    mesh: (s, tris) => (s.b ? packMesh(s, tris) : plainMesh(s, tris)),
    // какие куски фасада стоят на этих стенах: длинный дом собран из нескольких секций
    sections(on) {
      const N = new Map();
      for (const b of batches) {
        if (!/^(plinth|para)/.test(b.key)) continue;
        for (const block of b.all) {
          each(b, block, (i) => {
            const q = N.get(block.section) || [0, 0];
            q[on(b.mats.data[i * 16 + 12], b.mats.data[i * 16 + 14]) ? 0 : 1]++;
            N.set(block.section, q);
          });
        }
      }
      return new Set([...N].filter(([, q]) => q[0] > q[1]).map(([k]) => k));
    },
    update() {
      if (held.size && performance.now() - used > 9000) held.clear();
      // вдали у домов двора другая, простая сетка: и куски показываем её
      if (!facades?.far) return;
      for (const q of packs.values()) if (q.patch) q.patch.visible = !!facades.far(q.section) === q.b.proxy;
    },
    heal() {
      for (const s of plain) {
        drop(s);
        s.tris = [];
        if (!s.cut.length) continue;
        const I = raw(s.o.geometry.index);
        for (const [t, a, b, c] of s.cut) {
          I[t] = a;
          I[t + 1] = b;
          I[t + 2] = c;
        }
        s.cut = [];
        s.o.geometry.index.array = I;
        s.o.geometry.index.clearUpdateRanges();
        s.o.geometry.index.needsUpdate = true;
      }
      for (const q of packs.values()) drop(q);
      packs.clear();
      for (const [b, block, i, d] of hidden) {
        b.mats.data.set(d, i * 16);
        block.hidden = true;
      }
      hidden.length = 0;
      shadows();
    },
    stat: () => ({
      plain: plain.length,
      hidden: hidden.length,
      tris: plain.reduce((n, s) => n + s.tris.length, 0) + [...packs.values()].reduce((n, q) => n + q.tris.length, 0),
      meshes: plain.filter((s) => s.patch).length + [...packs.values()].filter((q) => q.patch).length,
    }),
  };
  return carver;
}
