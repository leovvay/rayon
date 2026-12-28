import * as THREE from 'three';
import { canvas, clamp, tex } from '../core/utils.js';

// Краска не на стене: асфальт, машины, люди, крыши, деревья. Мазок это полоска по поверхности,
// она висит на той детали, куда попала: на кузове едет вместе с машиной, на рукаве машет вместе с рукой.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const WORLD = 0, CAR = 1, MAN = 2, MATE = 3, THING = 4, HEAD = 9, PTS = 24, CELL = 8, KEY = 'rayon.skin', KEEP = 900;
const DOT = 0, BAND = 1; // клетки картинки: верхний ряд мягкий, нижний плотный

function atlas() {
  const C = 64, [c, g] = canvas(C * 2);
  const im = g.createImageData(C * 2, C * 2);
  for (let y = 0; y < C * 2; y++) {
    for (let x = 0; x < C * 2; x++) {
      const u = (x % C + 0.5) / C * 2 - 1, v = (y % C + 0.5) / C * 2 - 1, band = x >= C, hard = y >= C;
      const d = band ? Math.abs(u) : Math.hypot(u, v),
        n = Math.sin(x * 12.9 + y * 78.2) * 43758.5,
        z = n - Math.floor(n);
      let a = hard ? clamp((0.93 - d) * 14, 0, 1) : clamp(1 - (d - 0.32) / 0.55, 0, 1) ** 1.5;
      if (!hard && d > 0.55 && d < 0.96 && z > 0.9) a = Math.max(a, 0.5); // пыль по краю
      const i = (y * C * 2 + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = 255;
      im.data[i + 3] = a * 255;
    }
  }
  g.putImageData(im, 0, 0);
  return tex(c, { repeat: false });
}
// нормаль в одно число и обратно
const packN = (n) => {
  const s = Math.abs(n.x) + Math.abs(n.y) + Math.abs(n.z) || 1;
  let x = n.x / s, y = n.z / s;
  if (n.y < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
  return Math.round((x + 1) * 60) * 121 + Math.round((y + 1) * 60);
};
const openN = (k) => {
  let x = Math.floor(k / 121) / 60 - 1, z = (k % 121) / 60 - 1;
  const y = 1 - Math.abs(x) - Math.abs(z);
  if (y < 0) [x, z] = [(1 - Math.abs(z)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (z < 0 ? -1 : 1)];
  return V(x, y, z).normalize();
};
const hash = (s) => {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 2147483629;
  return h;
};

export function makeSkin({ scene, world, autos, tools, api, lite, me }) {
  const mat = new THREE.MeshStandardMaterial({
    map: atlas(),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -6,
    roughness: 0.55,
    metalness: 0,
  });
  const layers = new Map(),
    store = [],
    ray = new THREE.Raycaster(),
    inv = new THREE.Matrix4(),
    mn = new THREE.Matrix3();
  const seen = new Set();
  // ── кто это и какая деталь ──
  const carKey = (
      o,
    ) => (o.flow || !o.home
      ? -1 - autos.cars.indexOf(o)
      : hash(`${o.type}@${Math.round(o.home.x)},${Math.round(o.home.z)}`)),
    ids = new Map();
  const carOf = (k) => {
    if (k < 0) return autos.cars[-1 - k];
    if (!ids.has(k)) { for (const o of autos.cars) if (!o.flow) ids.set(carKey(o), o); }
    return ids.get(k);
  };
  const manKey = (f) => (f.no ?? 0) * 10 + Math.min(9, api.folk().filter((q) => q.no === f.no).indexOf(f)),
    manOf = (k) => api.folk().filter((q) => q.no === Math.floor(k / 10))[k % 10];
  // мусорки, мячи, обломки, автобусы. Обломки у каждого свои: их номер отрицательный, другим не шлём
  const thingKey = (q) => (q.id < 0 ? q.id : hash(q.id)),
    thingOf = (k) => api.things?.().find((q) => thingKey(q) === k)?.root;
  const alive = (c) => c[2] === MAN || c[2] === MATE;
  const bones = (r) => (r ? [r.body, r.head, ...(r.arms || []), ...(r.el || []), ...(r.l || []), ...(r.kn || [])] : []);
  const rigOf = (
    k,
    ref,
  ) => (k === MAN
    ? manOf(ref)
    : ref === api.mine()
    ? api.self()
    : api.others().find((o) => o.j % 1e9 === ref)?.hero?.rig);
  const node = (L) =>
    L.kind === WORLD
      ? scene
      : L.kind === CAR
      ? carOf(L.ref)?.live?.root
      : L.kind === THING
      ? thingOf(L.ref)
      : bones(rigOf(L.kind, L.ref))[L.part];
  const shown = (o, top) => {
    for (; o; o = o.parent) {
      if (!o.visible) return false;
      if (o === top) return true;
    }
    return true;
  };

  // ── полоски ──
  const layer = (kind, ref, part, x, z) => {
    const key = kind === WORLD ? `0:${Math.floor(x / CELL)}:${Math.floor(z / CELL)}` : `${kind}:${ref}:${part}`;
    let L = layers.get(key);
    if (!L) layers.set(key, L = { key, kind, ref, part, x, z, list: [], n: 0, cap: 0, mesh: null });
    return L;
  };
  const room = (L, n) => {
    if (n <= L.cap) return;
    const cap = Math.max(96, L.cap * 2, n), g = new THREE.BufferGeometry(), old = L.mesh?.geometry;
    const at = (k, T, s, norm) => {
      const a = new THREE.BufferAttribute(new T(cap * 4 * s), s, norm).setUsage(THREE.DynamicDrawUsage);
      if (old) a.array.set(old.attributes[k].array);
      g.setAttribute(k, a);
    };
    at('position', Float32Array, 3);
    at('normal', Float32Array, 3);
    at('uv', Float32Array, 2);
    at('color', Float32Array, 4);
    const I = new Uint32Array(cap * 6);
    for (let i = 0; i < cap; i++) I.set([0, 1, 2, 0, 2, 3].map((q) => i * 4 + q), i * 6);
    g.setIndex(new THREE.BufferAttribute(I, 1));
    if (!L.mesh) {
      const m = L.mesh = new THREE.Mesh(g, mat);
      m.frustumCulled = false;
      m.renderOrder = 3; // поверх стёкол
      m.receiveShadow = true;
      m.userData.live = true;
      m.userData.skin = true;
      m.raycast = () => {};
    } else {
      old.dispose();
      L.mesh.geometry = g;
    }
    L.cap = cap;
  };
  const c3 = new THREE.Color(), P4 = [V(), V(), V(), V()], sx = V(), sy = V();
  const quad = (L, cell, hard, n, a) => {
    room(L, L.n + 1);
    const g = L.mesh.geometry.attributes, i = L.n++ * 4;
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], k) => {
      P4[k].toArray(g.position.array, (i + k) * 3);
      n.toArray(g.normal.array, (i + k) * 3);
      g.uv.array[(i + k) * 2] = (cell + 0.02 + u * 0.96) / 2;
      g.uv.array[(i + k) * 2 + 1] = 1 - (hard + 0.02 + v * 0.96) / 2;
      g.color.array.set([c3.r, c3.g, c3.b, a], (i + k) * 4);
    });
  };
  const size = (c) => {
    const T = tools[c[5]], k = alive(c) ? 0.6 : 1;
    return T.r * (c[6] / 100) * (T.pen ? 1.08 : 1.75) * k;
  };
  // точки → полоски. from: с какой точки дорисовать
  const draw = (o, from) => {
    const L = o.L, T = tools[o.c[5]], hard = T.pen ? 1 : 0, R = size(o.c), a = T.pen ? 0.96 : 0.8, H = T.fan ? 0.4 : 1;
    c3.set(o.c[7]);
    for (let i = from; i < o.p.length; i++) {
      const p = o.p[i], n = o.n[i], q = o.p[i - 1], up = 0.004 + (L.n % 7) * 0.0002;
      if (Math.abs(n.y) < 0.9) sx.set(0, 1, 0).cross(n).normalize();
      else sx.set(1, 0, 0).cross(n).normalize().negate();
      sy.crossVectors(n, sx).multiplyScalar(R * H);
      sx.multiplyScalar(R);
      for (const [k, x, y] of [[0, -1, -1], [1, 1, -1], [2, 1, 1], [3, -1, 1]]) {
        P4[k].copy(p).addScaledVector(n, up).addScaledVector(sx, x).addScaledVector(sy, y);
      }
      quad(L, DOT, hard, n, a);
      // c[8]: отдельные чёрточки по две точки (прутья забора), между ними пусто
      if (!q || (o.c[8] && i % 2 === 0) || o.n[i - 1].dot(n) < 0.2) continue;
      const d = sy.copy(p).sub(q), l = d.length();
      if (l < 0.002 || l > 0.45) continue;
      const w0 = sx.crossVectors(o.n[i - 1], d).normalize().multiplyScalar(-R).clone(),
        w1 = sx.crossVectors(n, d).normalize().multiplyScalar(-R);
      P4[0].copy(q).addScaledVector(o.n[i - 1], up).sub(w0);
      P4[1].copy(q).addScaledVector(o.n[i - 1], up).add(w0);
      P4[2].copy(p).addScaledVector(n, up).add(w1);
      P4[3].copy(p).addScaledVector(n, up).sub(w1);
      quad(L, BAND, hard, n, a);
    }
    if (!L.mesh) return;
    for (const g of Object.values(L.mesh.geometry.attributes)) g.needsUpdate = true;
    L.mesh.geometry.setDrawRange(0, L.n * 6);
  };
  const redo = (L) => {
    L.n = 0;
    for (const o of L.list) draw(o, 0);
    L.mesh?.geometry.setDrawRange(0, L.n * 6);
  };
  const hang = (L) => {
    const to = L.list.length || L === cur?.L ? node(L) : null, m = L.mesh;
    if (m && m.parent !== (to || null)) {
      if (to) {
        to.add(m);
        m.updateMatrixWorld(true);
      } else m.removeFromParent();
    }
  };
  // ── линии ──
  const open = (c) => {
    const o = { c, id: -c[0], by: c[1], p: [], n: [], x: 0, y: 0, z: 0 };
    for (let i = HEAD; i + 3 < c.length; i += 4) grow(o, c[i], c[i + 1], c[i + 2], c[i + 3]);
    o.L = layer(c[2], c[3], c[4], o.p[0].x, o.p[0].z);
    return o;
  };
  const grow = (o, x, y, z, n) => {
    o.x += x;
    o.y += y;
    o.z += z;
    o.p.push(V(o.x / 1000, o.y / 1000, o.z / 1000));
    o.n.push(openN(n));
  };
  // сколько полосок держим на одной вещи или клетке земли; старые смываются
  const LIM = (L) => (L.kind === MAN || L.kind === MATE ? 700 : 2400) * (lite ? 0.6 : 1);
  let dirty = 0;
  const put = (o) => {
    seen.add(o.by + ':' + o.id);
    o.L.list.push(o);
    store.push(o);
    dirty = 3;
    if (o.L.n > LIM(o.L)) forget(o.L.list.slice(0, Math.ceil(o.L.list.length / 8)));
    if (store.length > 1600) forget(store.slice(0, 80));
  };
  const forget = (G) => {
    const gone = new Set(G), T = new Set(G.map((o) => o.L));
    for (let i = store.length - 1; i >= 0; i--) if (gone.has(store[i])) store.splice(i, 1);
    for (const L of T) {
      L.list = L.list.filter((o) => !gone.has(o));
      redo(L);
      if (cur?.L === L) draw(cur, 0);
      hang(L);
    }
    dirty = 1;
  };
  const good = (c) =>
    Array.isArray(c) && c.length >= HEAD + 4 && c.length <= HEAD + (PTS + 2) * 4 && (c.length - HEAD) % 4 === 0 &&
    c.every((v) => Number.isSafeInteger(v)) && c[0] < 0 && c[0] > -1e13 && c[1] > 0 && c[1] < 2e9 &&
    c[2] >= 0 && c[2] <= THING && c[3] >= 0 && c[3] < 2147483647 && c[4] >= 0 && c[4] < 12 && c[5] >= 0 &&
    c[5] < tools.length &&
    c[6] >= 10 && c[6] <= 220 && c[7] >= 0 && c[7] <= 0xffffff && (c[8] === 0 || c[8] === 1) &&
    [0, 1, 2].every((k) => Math.abs(c[HEAD + k]) < (c[2] ? 14000 : 7e6)) &&
    c.every((v, i) => i < HEAD + 4 || (i - HEAD) % 4 === 3 || Math.abs(v) < 2500) &&
    c.every((v, i) => i < HEAD || (i - HEAD) % 4 !== 3 || (v >= 0 && v < 14641));
  try {
    for (const c of JSON.parse(localStorage.getItem(KEY) || '[]').slice(-KEEP)) {
      if (good(c) && !alive(c)) {
        const o = open(c);
        put(o);
        draw(o, 0);
      }
    }
  } catch { /* хранилища нет или там мусор */ }
  dirty = 0;
  const save = () => {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify(store.filter((o) => !alive(o.c) && o.c[3] >= 0).slice(-KEEP).map((o) => o.c)),
      );
    } catch { /* память полна */ }
  };

  // ── куда попала струя ──
  const at = V(), n0 = V(), d0 = V(), man = { t: -1e3, q: null };
  const touch = (top, from, dir, far) => {
    ray.set(from, dir);
    ray.near = 0;
    ray.far = far;
    const hits = [];
    top.traverseVisible((o) => { // сетки без копии в памяти лучом не прощупать
      if (
        o.isMesh && !o.userData.skin && o.geometry.attributes.position?.array && o.geometry.index?.array !== null
      ) {
        ray.intersectObject(o, false, hits);
      }
    });
    return hits.sort((a, b) => a.distance - b.distance).find((o) =>
      o.object.isMesh && o.face && !o.object.userData.skin && shown(o.object, top)
    );
  };
  const bone = (r, h, top) => { // ближайшая кость вверх по дереву
    const B = bones(r);
    for (let o = h.object; o && o !== top.parent; o = o.parent) {
      const i = B.indexOf(o);
      if (i >= 0) return i;
    }
    return 0;
  };
  const face = (h, dir, soft) => {
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
    if (n.dot(dir) > 0) n.negate();
    return soft ? n.addScaledVector(dir, -0.8).normalize() : n;
  };
  // под ноги, на ступени, крыши и рампу: шагаем по лучу и смотрим высоту
  const down = (from, dir, far) => {
    let was = 0;
    for (let t = 0.12; t <= far; was = t, t += 0.12) {
      const y = from.y + dir.y * t,
        g = world.height(from.x + dir.x * t, from.z + dir.z * t, from.y + dir.y * was + 0.05);
      if (y > g) continue;
      let a = was, b = t;
      for (let i = 0; i < 7; i++) {
        const m = (a + b) / 2;
        from.y + dir.y * m > world.height(from.x + dir.x * m, from.z + dir.z * m, from.y + dir.y * was + 0.05)
          ? a = m
          : b = m;
      }
      const x = from.x + dir.x * b,
        z = from.z + dir.z * b,
        H = (u, v) => world.height(x + u, z + v, from.y + dir.y * was + 0.05);
      const h = H(0, 0), gx = (H(0.06, 0) - H(-0.06, 0)) / 0.12, gz = (H(0, 0.06) - H(0, -0.06)) / 0.12;
      const flat = Math.abs(gx) > 2 || Math.abs(gz) > 2;
      return { t: b, at: V(x, h, z), n: flat ? V(0, 1, 0) : V(-gx, 1, -gz).normalize() };
    }
    return null;
  };
  let cur = null, last = null, age = 0, idN = Math.floor(Date.now() / 100), hey = 0;
  const skin = {
    good,
    store,
    layers,
    get on() {
      return !!cur;
    },
    // h: что увидела пуля (стена, пол, человек). Вернёт ближайшее, на чём рисуем не плиткой, или null
    find(from, dir, far, h) {
      const d = h.kind && h.t > 0.05 ? d0.copy(h.at).sub(from).normalize() : d0.copy(dir);
      let best = null, t = h.kind && h.kind !== 'man' ? h.t : far;
      const take = (q, o) => {
        if (q && q.distance < t) {
          t = q.distance;
          best = { t, at: q.point.clone(), ...o(q) };
        }
      };
      // луч проходит рядом с человеком? иначе незачем щупать всю фигуру
      const l = Math.hypot(d.x, d.z);
      const past = (p) => l > 0.2 && Math.abs((p.x - from.x) * d.z - (p.z - from.z) * d.x) / l > 1.1;
      const miss = (r) =>
        bones(r).every((b) => {
          if (!b) return true;
          const p = at.setFromMatrixPosition(b.matrixWorld).sub(from), k = clamp(p.dot(d), 0, t);
          return p.addScaledVector(d, -k).lengthSq() > 0.2;
        });
      // фигура это тысячи треугольников на костях: щупаем её не каждый кадр
      const now = performance.now(), rest = now - man.t < (lite ? 90 : 45);
      if (rest && man.q && man.q.t < t) {
        best = man.q;
        t = best.t;
      }
      for (const f of rest ? [] : api.folk()) {
        if (
          f.gone || f.o?.safe || !f.g?.visible || f.g.position.distanceToSquared(from) > (far + 1.9) ** 2 ||
          past(f.g.position) || (!f.down && miss(f))
        ) continue;
        take(
          touch(f.g, from, d, t),
          (q) => ({ kind: MAN, ref: manKey(f), part: bone(f, q, f.g), n: face(q, d, 1), f }),
        );
      }
      for (const o of rest ? [] : api.others()) {
        const r = o.hero?.rig, g = o.hero?.obj;
        if (
          !r || !g?.visible || !Number.isFinite(o.j) || g.position.distanceToSquared(from) > (far + 1.9) ** 2 ||
          past(g.position) || miss(r)
        ) {
          continue;
        }
        take(touch(g, from, d, t), (q) => ({ kind: MATE, ref: o.j % 1e9, part: bone(r, q, g), n: face(q, d, 1) }));
      }
      if (!rest) Object.assign(man, { t: now, q: best });
      for (const o of autos.cars) {
        if (api.surface && !api.surface.dead) break; // машины видит видеокарта: точнее и дешевле
        if (!o.live?.root || o === api.ride() || o.pos.distanceToSquared(from) > (far + 4.5) ** 2) continue;
        take(touch(o.live.root, from, d, t), (q) => ({ kind: CAR, ref: carKey(o), part: 0, n: face(q, d), o }));
      }
      for (const o of api.things?.() || []) {
        if (o.root.parent && o.root.position.distanceToSquared(from) < (far + o.R) ** 2) {
          take(
            touch(o.root, from, d, t),
            (q) => ({ kind: THING, ref: thingKey(o), part: 0, n: face(q, d) }),
          );
        }
      }
      if (h.kind !== 'wall' || best) {
        const q = down(from, d, t);
        if (q && q.t < t - 0.01 + (h.kind === 'floor' ? 0.4 : 0) && !best) {
          return { ...q, kind: WORLD, ref: 0, part: 0 };
        }
      }
      if (!best && h.kind === 'floor') best = { t: h.t, at: h.at, n: h.n, kind: WORLD, ref: 0, part: 0 };
      return best;
    },
    // машины рядом и где они стоят прямо сейчас: ответ видеокарты придёт, когда они уже отъедут
    cars: (from) =>
      autos.cars.filter((o) => o.live?.root && o !== api.ride() && o.pos.distanceToSquared(from) < 60).map((o) => ({
        o,
        m: o.live.root.matrixWorld.clone(),
      })),
    // точка на кузове? тогда краска поедет вместе с машиной
    onCar(g, L) {
      for (const { o, m } of L) {
        inv.copy(m).invert();
        at.copy(g.at).applyMatrix4(inv);
        const S = o.S;
        if (Math.abs(at.z) > S.W + 0.12 || at.x > S.f + 0.12 || at.x < S.r - 0.12 || at.y < 0.06 || at.y > 3.2) {
          continue;
        }
        const n = g.n.clone().applyMatrix3(mn.setFromMatrix4(inv)).normalize();
        return { o, at: at.clone(), n };
      }
      return null;
    },
    ride(c, t) {
      const M = c.o.live?.root?.matrixWorld;
      if (!M) return null;
      const n = c.n.clone().applyMatrix3(mn.setFromMatrix4(M)).normalize();
      return { t, at: c.at.clone().applyMatrix4(M), n, kind: CAR, ref: carKey(c.o), part: 0, o: c.o };
    },
    // стена, которую плиткой не взять: косая, ствол дерева
    odd: (h) => ({ t: h.t, at: h.at, n: h.n.clone(), kind: WORLD, ref: 0, part: 0 }),
    // узкая вещь: чёрточка вдоль неё. a: куда она тянется, len: половина длины пятна
    dash(q, t, wide, col, dt, a, len) {
      const key = [q.kind, q.ref, q.part, 'd'].join(), to = node({ kind: q.kind, ref: q.ref, part: q.part });
      if (!to) return;
      if (q.kind) {
        to.updateWorldMatrix(true, false);
        inv.copy(to.matrixWorld).invert();
        mn.setFromMatrix4(inv);
      }
      const [A, M, B] = [-len, 0, len].map((k) => {
        at.copy(q.at).addScaledVector(a, k);
        if (q.kind) at.applyMatrix4(inv);
        return [at.x, at.y, at.z].map((v) => Math.round(v * 1000));
      });
      n0.copy(q.n);
      if (q.kind) n0.applyMatrix3(mn).normalize();
      const N = packN(n0), T = tools[t], from = (P, Q) => P.map((v, i) => v - Q[i]);
      age += dt;
      if (last?.key === key && Math.hypot(...from(M, last.I)) / 1000 < Math.max(0.01, T.r * 0.9)) return;
      if (
        cur && (cur.key !== key || cur.c[5] !== t || cur.c[6] !== wide || cur.c[7] !== col || cur.p.length > PTS - 2 ||
          age > 0.8 || from(A, [cur.x, cur.y, cur.z]).some((v) => Math.abs(v) > 2000))
      ) skin.close();
      let i = 0;
      const add = (P) => {
        const D = from(P, [cur.x, cur.y, cur.z]);
        cur.c.push(...D, N);
        grow(cur, ...D, N);
      };
      if (!cur) {
        idN = Math.max(idN + 1, Math.floor(Date.now() / 100));
        cur = open([-idN, me(), q.kind, q.ref, q.part, t, wide, col, 1, ...A, N]);
        cur.key = key;
        age = 0;
      } else {
        i = cur.p.length;
        add(A);
      }
      add(B);
      last = { key, base: key.slice(0, -2), I: M, N };
      draw(cur, i);
      hang(cur.L);
    },
    spray(q, t, wide, col, dt) {
      const key = [q.kind, q.ref, q.part].join(), to = node({ kind: q.kind, ref: q.ref, part: q.part });
      if (!to) return;
      at.copy(q.at);
      n0.copy(q.n);
      if (q.kind) {
        to.updateWorldMatrix(true, false);
        at.applyMatrix4(inv.copy(to.matrixWorld).invert());
        n0.applyMatrix3(mn.setFromMatrix4(inv)).normalize();
      }
      const N = packN(n0), I = [at.x, at.y, at.z].map((v) => Math.round(v * 1000));
      const T = tools[t],
        same = last?.base === key,
        far = same ? Math.hypot(...I.map((v, i) => v - last.I[i])) / 1000 : 9;
      age += dt;
      if (
        cur &&
        (cur.key !== key || cur.c[5] !== t || cur.c[6] !== wide || cur.c[7] !== col || cur.p.length >= PTS || age > 0.9)
      ) {
        skin.close();
      }
      if (cur && far < Math.max(0.004, T.r * 0.4)) return;
      const join = same && far < 0.45;
      if (cur && !join) skin.close();
      let from = 0;
      if (!cur) {
        const A = join ? last : { I, N };
        cur = open([
          -(idN = Math.max(idN + 1, Math.floor(Date.now() / 100))),
          me(),
          q.kind,
          q.ref,
          q.part,
          t,
          wide,
          col,
          0,
          ...A.I,
          A.N,
        ]);
        cur.key = key;
        age = 0;
        if (join) from = 1;
      } else from = cur.p.length;
      if (join) {
        const D = I.map((v, i) => v - last.I[i]);
        cur.c.push(...D, N);
        grow(cur, ...D, N);
      }
      last = { key, base: key, I, N };
      draw(cur, from);
      hang(cur.L);
      if (q.f && (hey -= dt) <= 0) {
        hey = 1.6;
        api.tagged?.(q.f);
      }
    },
    close() {
      if (!cur) return;
      const o = cur;
      cur = null;
      put(o);
      if (o.c[3] >= 0) api.send([o.c]);
    },
    lift() {
      man.t = -1e3;
      skin.close();
      last = null;
    },
    read(c) {
      if (!good(c) || seen.has(c[1] + ':' + -c[0]) || (c[2] === MATE && c[4] > 11)) return;
      const o = open(c);
      put(o);
      draw(o, 0);
      hang(o.L);
      return o;
    },
    // вещь сломали: краска с неё не должна остаться висеть в воздухе
    rub(on) {
      const G = store.filter((o) => o.c[2] === WORLD && o.p.some((p, i) => on(p, o.n[i])));
      if (G.length) forget(G);
    },
    wipe(by, till = Infinity) {
      const G = store.filter((o) => o.by === by && o.id <= till);
      if (G.length) forget(G);
      return G.length;
    },
    tell: () => store.filter((o) => !alive(o.c) && o.c[3] >= 0).slice(-300).map((o) => o.c),
    update(dt, cam) {
      if (dirty && (dirty -= dt) <= 0) {
        dirty = 0;
        save();
      }
      if ((tick -= dt) > 0) return;
      tick = 0.3;
      for (const L of layers.values()) {
        if (L.kind === WORLD && L.mesh) L.mesh.visible = Math.hypot(L.x - cam.x, L.z - cam.z) < (lite ? 45 : 90);
        hang(L);
      }
    },
  };
  let tick = 0;
  return skin;
}
