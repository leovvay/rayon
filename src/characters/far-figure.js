import * as THREE from 'three';
import { clamp, small } from '../core/utils.js';

// Человек издалека: вся одежда, лицо и руки сшиты в одну лёгкую сетку на тех же костях.
// Вблизи одиннадцать отдельных кусков, вдали один: видеокарта столько людей тянет без рывков.
const v = new THREE.Vector3(),
  n = new THREE.Vector3(),
  c = new THREE.Color(),
  m = new THREE.Matrix4(),
  nm = new THREE.Matrix3();
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
const wrap = (x) => x - Math.floor(x);

// top: группа со всеми костями фигуры, она лежит в person
function* sew(top, cell) {
  const person = top.parent, bones = [], keep = [];
  top.traverse((o) => {
    if (o.isBone) {
      bones.push(o);
      keep.push(o.quaternion.clone());
    }
  });
  // позу снимаем один раз и сразу возвращаем: дальше считаем по копиям матриц
  bones.forEach((b) => b.quaternion.identity());
  const parts = [],
    inTop = (o, out) => {
      out.identity();
      for (let q = o; q && q !== person; q = q.parent) {
        m.compose(q.position, q.quaternion, q.scale);
        out.premultiply(m);
      }
      return out;
    };
  const rest = bones.map((b) => inTop(b, new THREE.Matrix4())), inv = rest.map((q) => q.clone().invert());
  top.traverse((o) => {
    if (!o.isMesh || !o.visible || o.userData.far || o.userData.skin || o.material.transparent || !o.material.color) {
      return;
    }
    let b = o;
    while (b && !b.isBone) b = b.parent;
    const at = inTop(o, new THREE.Matrix4());
    parts.push({
      o,
      at,
      b: Math.max(0, bones.indexOf(b)),
      // мягкая одежда: где окажется точка, если кости в покое
      sk: o.isSkinnedMesh
        ? o.skeleton.bones.map((q, i) => {
          const k = bones.indexOf(q);
          return [
            Math.max(0, k),
            new THREE.Matrix4().multiplyMatrices(rest[Math.max(0, k)], o.skeleton.boneInverses[i]).multiply(
              o.bindMatrix,
            ),
          ];
        })
        : null,
    });
  });
  bones.forEach((b, i) => b.quaternion.copy(keep[i]));
  const P = [], N = [], C = [], I = [], W = [], K = [], T = [];
  let work = 0;
  for (const { o, at, b, sk } of parts) {
    const g = o.geometry,
      p = g.attributes.position,
      q = g.attributes.normal,
      uv = g.attributes.uv,
      col = o.material.vertexColors ? g.attributes.color : null,
      si = g.attributes.skinIndex,
      sw = g.attributes.skinWeight,
      tx = small(o.material.map),
      t = o.material.map,
      cells = new Map(),
      wp = o.material.userData.wrap,
      p0 = wp && g.attributes.pos0,
      to = new Uint32Array(p.count);
    nm.getNormalMatrix(at);
    const step = cell * (o.parent?.isBone && !sk && p.count > 300 ? 0.62 : 1);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      n.fromBufferAttribute(q, i);
      let i1 = b, i2 = 0, w1 = 1;
      if (sk) {
        let a = 0, d = -1;
        for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, a)) a = k;
        for (let k = 0; k < 4; k++) if (k !== a && (d < 0 || sw.getComponent(i, k) > sw.getComponent(i, d))) d = k;
        const A = sk[si.getComponent(i, a)],
          D = sk[si.getComponent(i, d)],
          wa = sw.getComponent(i, a),
          wd = sw.getComponent(i, d);
        i1 = A[0];
        i2 = D[0];
        w1 = wa / (wa + wd || 1);
        n.transformDirection(A[1]);
        v.applyMatrix4(A[1]);
      } else {
        v.applyMatrix4(at);
        n.applyMatrix3(nm).normalize();
      }
      const key = `${Math.round(v.x / step)},${Math.round(v.y / step)},${Math.round(v.z / step)},${i1}`;
      let e = cells.get(key);
      if (e === undefined) {
        cells.set(key, e = K.length);
        P.push(0, 0, 0);
        N.push(0, 0, 0);
        C.push(0, 0, 0);
        I.push(i1, i2, 0, 0);
        W.push(w1, 1 - w1, 0, 0);
        K.push(0);
      }
      to[i] = e;
      c.copy(o.material.color);
      if (tx && (wp || uv)) {
        let u, z;
        if (wp) { // ткань ложится по метрам тела, перед и спина на разных половинах картинки
          const src = p0 && Math.abs(p0.getX(i)) + Math.abs(p0.getY(i)) + Math.abs(p0.getZ(i)) > 0 ? p0 : p,
            [R, O] = wp,
            back = q.getZ(i) <= 0;
          u = wrap(0.5 + ((src.getX(i) + O[0]) * (back ? -1 : 1)) / R[0]);
          z = clamp((R[1] - src.getY(i) - O[1]) / R[2], 0.002, 0.998) * 0.5 + (back ? 0.5 : 0);
        } else {
          u = wrap(uv.getX(i) * t.repeat.x + t.offset.x);
          z = wrap(uv.getY(i) * t.repeat.y + t.offset.y);
          if (t.flipY) z = 1 - z;
        }
        const x = Math.min(tx.w - 1, Math.floor(u * tx.w)), y = Math.min(tx.h - 1, Math.floor(z * tx.h));
        const a = (y * tx.w + x) * tx.k, L = (s) => (s / 255) ** (t.colorSpace === THREE.SRGBColorSpace ? 2.2 : 1);
        c.r *= L(tx.d[a]);
        c.g *= L(tx.d[a + (tx.k > 2 ? 1 : 0)]);
        c.b *= L(tx.d[a + (tx.k > 2 ? 2 : 0)]);
      }
      if (col) {
        c.r *= col.getX(i);
        c.g *= col.getY(i);
        c.b *= col.getZ(i);
      }
      for (const [A, x, y, z] of [[P, v.x, v.y, v.z], [N, n.x, n.y, n.z], [C, c.r, c.g, c.b]]) {
        A[e * 3] += x;
        A[e * 3 + 1] += y;
        A[e * 3 + 2] += z;
      }
      K[e]++;
      if (++work % 250 === 0) yield;
    }
    const ix = g.index, cnt = ix ? ix.count : p.count, seen = new Set();
    for (let i = 0; i < cnt; i += 3) {
      const [x, y, z] = [0, 1, 2].map((k) => to[ix ? ix.getX(i + k) : i + k]);
      if (x === y || y === z || x === z) continue;
      const k = [x, y, z].sort((a, d) => a - d).join();
      if (seen.has(k)) continue;
      seen.add(k);
      T.push(x, y, z);
      if (++work % 500 === 0) yield;
    }
  }
  const g = new THREE.BufferGeometry(),
    E = K.length,
    l = (A, s, f = 1) => A.map((x, i) => (x / K[Math.floor(i / s)]) * f);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(l(P, 3)), 3));
  const Q = new Int8Array(E * 4), R = new Uint8Array(E * 4);
  for (let i = 0; i < E; i++) {
    n.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).normalize();
    Q.set([n.x * 127, n.y * 127, n.z * 127, 0], i * 4);
    // в байтах тёмное рвётся на ступени, поэтому храним корень
    R.set([0, 1, 2].map((k) => Math.min(255, (C[i * 3 + k] / K[i]) * 255 + 0.5)).concat(255), i * 4);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(Q, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(R, 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(I), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(W.map((x) => Math.round(x * 255))), 4, true));
  g.setIndex(T);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
  const far = new THREE.SkinnedMesh(g, mat);
  far.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
  far.boundingSphere = g.boundingSphere;
  far.userData.far = true;
  far.userData.live = true;
  far.castShadow = parts.some((q) => q.o.castShadow);
  far.visible = false;
  person.add(far);
  return far;
}

// list: кого смотреть; reach(): с какого расстояния хватает лёгкой фигуры
export function makeFarFolk({ list, reach, lite }) {
  const made = new WeakMap(), wait = [];
  let work = null, stat = 0;
  const topOf = (f) => {
    let q = f.body || f.head;
    while (q?.parent?.isBone) q = q.parent;
    return q?.parent;
  };
  const look = (f, cam, R) => {
    if (!f.g?.visible || !f.head) return;
    const top = topOf(f);
    if (!top?.parent) return;
    const d = (f.car?.pos || f.g.position).distanceTo(cam), e = made.get(top);
    if (e === undefined && d < R * 5) {
      made.set(top, null);
      wait.push(top);
    }
    if (!e) return;
    const far = d > (e.visible ? R - 1.5 : R);
    if (e.visible === far) return;
    e.visible = far;
    top.visible = !far;
  };
  const api = {
    get stat() {
      return { made: stat, wait: wait.length };
    },
    update(cam) {
      const R = reach();
      for (const from of list) {
        for (const f of from()) look(f, cam, R);
      }
      if (!work && wait.length) {
        const top = wait.shift();
        if (top.parent) work = { top, it: sew(top, lite ? 0.066 : 0.05) };
      }
      if (!work) return;
      const t = performance.now();
      try {
        while (performance.now() - t < 1.2) {
          const q = work.it.next();
          if (!q.done) continue;
          if (q.value) {
            made.set(work.top, q.value);
            stat++;
          } else made.delete(work.top);
          work = null;
          break;
        }
      } catch (e) { // не сшилась: останется обычной
        console.warn('дальняя фигура:', e);
        work = null;
      }
    },
  };
  return api;
}
