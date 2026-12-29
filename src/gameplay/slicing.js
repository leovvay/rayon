import * as THREE from 'three';
import { canvas, rng, tex } from '../core/utils.js';

// Разрез сетки плоскостью: по обе стороны остаётся своё, срез закрыт мясом с костью.
// Работает с любым куском: сначала снимаем позу (bake), потом делим треугольники (split).
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ID = new THREE.Matrix4();

export function meatMap() {
  const r = rng(913), [c, g] = canvas(128);
  g.fillStyle = '#7c1414';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    const x = r() * 128, y = r() * 128, a = r() * 6.3, l = r.range(3, 16);
    g.strokeStyle = r() < 0.16 ? `rgba(214,170,140,${r.range(0.15, 0.5)})` : `rgba(${r.range(60, 150) | 0},12,14,.55)`;
    g.lineWidth = r.range(0.6, 3.4);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + r.range(-6, 6), y + r.range(-6, 6), x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  return tex(c, { repeat: true });
}

// все сетки куска в его собственных осях, без костей
export function bake(ball) {
  const out = [], inv = ball.matrixWorld.clone().invert(), m = new THREE.Matrix4(), e = new THREE.Matrix4();
  ball.traverse((o) => {
    const g = o.geometry, P = g?.attributes.position;
    if (!o.isMesh || !P?.array) return;
    const ix = g.index, N = ix ? ix.count : P.count, map = new Map(), I = [], from = [];
    for (let i = 0; i < N; i++) {
      const k = ix ? ix.getX(i) : i;
      if (!map.has(k)) {
        map.set(k, from.length);
        from.push(k);
      }
      I.push(map.get(k));
    }
    const n = from.length, A = {}, p = V(), q = V(), nm = new THREE.Matrix3();
    for (const [k, a] of Object.entries(g.attributes)) {
      if (k === 'skinIndex' || k === 'skinWeight' || a.isInstancedBufferAttribute) continue;
      const s = a.itemSize, B = new Float32Array(n * s);
      for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) B[i * s + j] = a.getComponent(from[i], j);
      A[k] = { s, a: Array.from(B) };
    }
    const skin = o.isSkinnedMesh, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const rel = m.multiplyMatrices(inv, o.matrixWorld).clone();
    const M = skin &&
      o.skeleton.bones.map((b, i) =>
        new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld).multiply(o.skeleton.boneInverses[i]).multiply(
          o.bindMatrix,
        )
      );
    for (let i = 0; i < n; i++) {
      let T = rel;
      if (skin) {
        const E = e.elements.fill(0);
        for (let k = 0; k < 4; k++) {
          const w = sw.getComponent(from[i], k), q = w && M[si.getComponent(from[i], k)]?.elements;
          if (q) { for (let j = 0; j < 16; j++) E[j] += q[j] * w; }
        }
        T = e;
      }
      p.fromArray(A.position.a, i * 3).applyMatrix4(T).toArray(A.position.a, i * 3);
      if (A.normal) {
        nm.setFromMatrix4(T);
        q.fromArray(A.normal.a, i * 3).applyMatrix3(nm).normalize().toArray(A.normal.a, i * 3);
      }
    }
    out.push({ o, A, I, n, skin });
  });
  return out;
}

// parts от bake, n и p: плоскость в осях куска. Вернёт две половины или null, если делить нечего
export function split(parts, n, p, meat, bone) {
  const D = n.dot(p), edge = [], S = [[], []], box = [new THREE.Box3(), new THREE.Box3()], v = V();
  for (const { o, A, I, n: N, skin } of parts) {
    const P = A.position.a, d = new Float32Array(N);
    for (let i = 0; i < N; i++) d[i] = P[i * 3] * n.x + P[i * 3 + 1] * n.y + P[i * 3 + 2] * n.z - D;
    const K = Object.entries(A), side = [[], []], mids = new Map();
    let last = N;
    const solid = !o.material.transparent && !o.userData.cap;
    const mid = (a, b) => { // точка на ребре, общая для соседних треугольников
      const key = a < b ? a * 1e6 + b : b * 1e6 + a;
      if (mids.has(key)) return mids.get(key);
      const t = d[a] / (d[a] - d[b]);
      for (const [, q] of K) for (let j = 0; j < q.s; j++) q.a.push(q.a[a * q.s + j] * (1 - t) + q.a[b * q.s + j] * t);
      mids.set(key, last);
      return last++;
    };
    for (let i = 0; i < I.length; i += 3) {
      const T = [I[i], I[i + 1], I[i + 2]], up = T.map((k) => d[k] >= 0), c = up[0] + up[1] + up[2];
      if (c === 3 || c === 0) {
        side[c ? 0 : 1].push(...T);
        continue;
      }
      const lone = up.indexOf(c === 1), a = T[lone], b = T[(lone + 1) % 3], e = T[(lone + 2) % 3];
      const x = mid(a, b), y = mid(a, e), s = c === 1 ? 0 : 1;
      side[s].push(a, x, y);
      side[1 - s].push(x, b, e, x, e, y);
      if (solid) edge.push(V().fromArray(P, x * 3), V().fromArray(P, y * 3));
    }
    side.forEach((L, s) => {
      if (!L.length) return;
      for (const k of L) box[s].expandByPoint(v.fromArray(P, k * 3));
      S[s].push({ o, K, L, skin });
    });
  }
  if (!edge.length || box.some((b) => b.isEmpty() || b.getSize(v).length() < 0.075)) return null;
  // срез: веер от середины
  const C = V();
  for (const q of edge) C.add(q);
  C.divideScalar(edge.length);
  const u = V(0, 1, 0).cross(n);
  if (u.lengthSq() < 0.01) u.set(1, 0, 0).cross(n);
  u.normalize();
  const w = V().crossVectors(n, u);
  let R = 0;
  for (const q of edge) R += q.distanceTo(C) / edge.length;
  return S.map((L, s) => {
    const o = new THREE.Group(), c = box[s].getCenter(V()), own = [], f = s ? 1 : -1;
    for (const q of L) {
      const g = new THREE.BufferGeometry(), map = new Map(), from = [];
      const I = q.L.map((k) => {
        if (!map.has(k)) {
          map.set(k, from.length);
          from.push(k);
        }
        return map.get(k);
      });
      for (const [k, a] of q.K) {
        const B = new Float32Array(from.length * a.s);
        from.forEach((e, i) => {
          for (let j = 0; j < a.s; j++) B[i * a.s + j] = a.a[e * a.s + j];
        });
        if (k === 'position') {
          for (let i = 0; i < B.length; i += 3) {
            B[i] -= c.x;
            B[i + 1] -= c.y;
            B[i + 2] -= c.z;
          }
        }
        g.setAttribute(k, new THREE.BufferAttribute(B, a.s));
      }
      g.setIndex(I);
      own.push(g);
      let e;
      if (q.skin) { // та же программа на видеокарте, что у живой одежды: без новой сборки шейдера
        const b = new THREE.Bone();
        b.userData.live = true;
        g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(from.length * 4), 4));
        g.setAttribute(
          'skinWeight',
          new THREE.BufferAttribute(Float32Array.from({ length: from.length * 4 }, (_, i) => +!(i % 4)), 4),
        );
        e = new THREE.SkinnedMesh(g, q.o.material);
        e.add(b);
        e.bind(new THREE.Skeleton([b], [ID.clone()]), ID.clone());
        e.boundingSphere = new THREE.Sphere(V(), box[s].getSize(v).length() / 2 + 0.05);
      } else e = new THREE.Mesh(g, q.o.material);
      e.castShadow = q.o.castShadow;
      e.receiveShadow = q.o.receiveShadow;
      e.renderOrder = q.o.renderOrder;
      e.userData.cap = q.o.userData.cap;
      o.add(e);
    }
    const g = new THREE.BufferGeometry(), P = [], N = [], U = [];
    for (let i = 0; i < edge.length; i += 2) {
      // все треугольники среза смотрят наружу, иначе половина окажется тёмной
      const turn = V().subVectors(edge[i], C).cross(v.subVectors(edge[i + 1], C)).dot(n) * f < 0;
      for (const q of turn ? [C, edge[i + 1], edge[i]] : [C, edge[i], edge[i + 1]]) {
        v.subVectors(q, C);
        P.push(q.x - c.x, q.y - c.y, q.z - c.z);
        N.push(n.x * f, n.y * f, n.z * f);
        U.push(v.dot(u) * 5, v.dot(w) * 5);
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    own.push(g);
    const cap = new THREE.Mesh(g, meat), b = Math.min(0.022, R * 0.28);
    const k = new THREE.Mesh(boneG, bone);
    k.scale.set(b, b * 0.5, b);
    k.position.copy(C).sub(c);
    k.quaternion.setFromUnitVectors(V(0, 1, 0), v.copy(n).multiplyScalar(f));
    cap.userData.cap = k.userData.cap = true;
    o.add(cap, k);
    o.traverse((e) => (e.userData.live = true));
    const h = box[s].getSize(V()).multiplyScalar(0.5);
    return { o, c, own, h: [Math.max(0.025, h.x), Math.max(0.025, h.y), Math.max(0.025, h.z)] };
  });
}
const boneG = new THREE.CylinderGeometry(1, 1, 1, 10);
