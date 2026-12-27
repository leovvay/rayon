import * as THREE from 'three';
import { cfg } from '../ui/settings.js';

// Мачете отрубает руку или ногу: кусок улетает вместе с рукавом или штаниной, на теле остаётся культя.
// Одежда сшита одной сеткой на все кости, поэтому кусок берёт из неё только свои треугольники, а позу запоминает.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), GONE = 0.0001;
// где рубить: кость, радиус среза, половины размеров куска, сколько здоровья уносит
const CUT = {
  el: { r: 0.044, h: [0.05, 0.17, 0.05], hurt: 0.45 },
  arms: { r: 0.06, h: [0.06, 0.29, 0.06], hurt: 0.55 },
  kn: { r: 0.058, h: [0.07, 0.24, 0.09], hurt: 2 },
  l: { r: 0.088, h: [0.08, 0.44, 0.1], hurt: 2 },
};
const capG = new THREE.SphereGeometry(1, 12, 6, 0, 6.2832, 0, 1.45).scale(1, 0.4, 1),
  boneG = new THREE.CylinderGeometry(0.22, 0.26, 0.7, 8).translate(0, 0.32, 0),
  meat = new THREE.MeshStandardMaterial({ color: '#5a0c0c', roughness: 0.35 }),
  bone = new THREE.MeshStandardMaterial({ color: '#d8c9a8', roughness: 0.7 });
const stump = (r, up) => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(capG, meat), new THREE.Mesh(boneG, bone));
  g.scale.set(r, up ? r : -r, r);
  g.traverse((o) => (o.userData.live = o.userData.far = true));
  return g;
};
// расстояние от луча a + v·t до отрезка p…q и где именно
const w0 = V(), u0 = V();
const gap = (a, v, p, q) => {
  u0.subVectors(q, p);
  w0.subVectors(a, p);
  const B = v.dot(u0), C = u0.lengthSq(), D = v.dot(w0), E = u0.dot(w0), k = C - B * B;
  const s = Math.min(1, Math.max(0, k > 1e-6 ? (E - B * D) / k : 0)), t = Math.max(0, s * B - D);
  return [Math.sqrt(w0.addScaledVector(v, t).addScaledVector(u0, -s).lengthSq()), s, t];
};

export function makeLimbs({ loose, blood, audio, lite }) {
  const list = [],
    MAX = lite ? 6 : 16,
    cuts = new WeakMap(),
    at = V(),
    d0 = V(),
    a0 = V(),
    b0 = V(),
    m = new THREE.Matrix4();
  const has = (f, k, i) => f[k]?.[i] && f[k][i].scale.x > 0.01;
  // треугольники, которые держатся на костях куска
  const slice = (g, S, key) => {
    let C = cuts.get(g);
    if (!C) cuts.set(g, C = new Map());
    if (C.has(key)) return C.get(key);
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = si.count, mine = new Uint8Array(n), out = [];
    for (let i = 0; i < n; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (S.has(si.getComponent(i, k))) w += sw.getComponent(i, k);
      mine[i] = w > 0.5 ? 1 : 0;
    }
    const ix = g.index, N = ix ? ix.count : n;
    for (let i = 0; i < N; i += 3) {
      const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2;
      if (mine[a] && mine[b] && mine[c]) out.push(a, b, c);
    }
    let q = null;
    if (out.length) {
      q = new THREE.BufferGeometry();
      for (const [k, v] of Object.entries(g.attributes)) q.setAttribute(k, v);
      q.setIndex(out);
    }
    C.set(key, q);
    return q;
  };
  const piece = (f, joint, box, c) => {
    const own = new Set();
    joint.traverse((o) => own.add(o));
    joint.updateWorldMatrix(true, true);
    const ball = new THREE.Group(), s = V();
    joint.matrixWorld.decompose(ball.position, ball.quaternion, s);
    ball.position.copy(c);
    ball.updateMatrix();
    const inv = ball.matrix.clone().invert(),
      put = (e, o) => {
        e.castShadow = o.castShadow;
        e.receiveShadow = o.receiveShadow;
        e.matrixAutoUpdate = false;
        e.userData.live = true;
        ball.add(e);
      };
    let top = joint;
    while (top.parent?.isBone) top = top.parent;
    top = top.parent;
    top.updateWorldMatrix(true, true);
    // дальняя фигура прячет ближнюю целиком, но сами куски одежды при этом включены
    top.traverse((o) => {
      if (!o.isMesh || !o.visible || o.userData.far || !o.material.color) return;
      if (o.isSkinnedMesh) {
        const B = o.skeleton.bones, S = new Set(B.map((b, i) => (own.has(b) ? i : -1)).filter((i) => i >= 0));
        if (!S.size) return;
        const g = slice(o.geometry, S, [...S].join());
        if (!g) return;
        const e = new THREE.SkinnedMesh(g, o.material),
          L = B.map((b) => {
            const q = new THREE.Bone();
            q.matrixAutoUpdate = false;
            q.userData.live = true;
            q.matrix.multiplyMatrices(inv, b.matrixWorld);
            e.add(q);
            return q;
          });
        e.bind(new THREE.Skeleton(L, o.skeleton.boneInverses), o.bindMatrix);
        e.boundingSphere = new THREE.Sphere(V(), box[1] + 0.3);
        e.renderOrder = o.renderOrder;
        put(e, o);
      } else {
        let q = o;
        while (q && !q.isBone) q = q.parent;
        if (!own.has(q)) return;
        const e = new THREE.Mesh(o.geometry, o.material);
        e.matrix.multiplyMatrices(inv, m.copy(o.matrixWorld));
        put(e, o);
      }
    });
    return ball;
  };
  const drop = (o) => {
    o.cap.removeFromParent();
    if (o.joint.scale.x < 0.01) o.joint.scale.setScalar(1);
    if (o.f.maim) o.f.maim--;
  };
  const fit = (o) => {
    const j = o.f[o.k][o.i];
    if (j !== o.joint) { // человек сменил фигуру: старой вернуть, новой отрубить
      o.joint.scale.setScalar(1);
      o.joint = j;
    }
    j.scale.setScalar(GONE);
    if (o.cap.parent !== j.parent) j.parent.add(o.cap);
    o.cap.position.copy(j.position);
    o.cap.position.y += CUT[o.k].r * 0.25;
  };
  return {
    list,
    // куда пришёлся удар: ближайший к взгляду сустав. По корпусу рубим ту руку, что ближе
    aim(f, eye, dir) {
      let b = null;
      const v = d0.copy(dir).normalize();
      const see = (p, q, k, i, r) => {
        const [d, s, t] = gap(eye, v, p, q);
        if (d / r < (b?.d ?? 9)) b = { d: d / r, s, t, k, i };
      };
      for (const i of [0, 1]) {
        for (const [k, k2, len] of [['arms', 'el', 0.3], ['l', 'kn', 0.46]]) {
          if (!has(f, k, i)) continue;
          f[k][i].getWorldPosition(a0);
          f[k2][i].getWorldPosition(b0);
          see(a0, b0, k, i, 0.9);
          if (!has(f, k2, i)) continue;
          a0.set(0, -len, 0).applyMatrix4(f[k2][i].matrixWorld);
          see(b0, a0, k2, i, 1);
        }
      }
      if (f.head && f.head.scale.x > 0.01) {
        f.head.getWorldPosition(a0);
        b0.set(0, 0.2, 0).applyMatrix4(f.head.matrixWorld);
        see(a0, b0, 'head', 0, 0.75);
      }
      return b;
    },
    off(f, k, i, dir) {
      if (!(cfg.gore > 0) || f.o?.safe || f.o?.kid || !has(f, k, i)) return false;
      const q = CUT[k], j = f[k][i];
      j.updateWorldMatrix(true, true);
      const c = V(0, -q.h[1], 0).applyMatrix4(j.matrixWorld), ball = piece(f, j, q.h, c);
      if (!ball.children.length) return false;
      const cap = stump(q.r * 0.96, true);
      cap.position.y = q.h[1] - q.r * 0.2;
      ball.add(cap);
      const b = loose.add(ball, { h: q.h, m: 0.4, e: 0.2, mu: 0.75, snd: 'flesh', ttl: 75 }),
        l = Math.hypot(dir.x, dir.z) || 1,
        s = 0.55 + Math.random() * 0.4;
      loose.push(
        b,
        at.set(0, q.h[1] * 0.7, 0).applyQuaternion(ball.quaternion).add(c).clone(),
        ((dir.x + (dir.z * (i ? 1 : -1)) / 2) / l) * s,
        0.75 + Math.random() * 0.35,
        ((dir.z - (dir.x * (i ? 1 : -1)) / 2) / l) * s,
      );
      // отрубили плечо, где раньше отрубили кисть: старая культя уходит вместе с куском
      const deep = { arms: 'el', l: 'kn' }[k], old = list.findIndex((o) => o.f === f && o.i === i && o.k === deep);
      if (old >= 0) {
        drop(list[old]);
        list.splice(old, 1);
      }
      const o = { f, k, i, joint: j, cap: stump(q.r, false), t: 0, sp: 0, b, dead: !!f.dead };
      f.maim = (f.maim || 0) + 1;
      fit(o);
      list.push(o);
      if (list.length > MAX) drop(list.shift());
      audio.hit('chop', c);
      return q.hurt;
    },
    update(dt) {
      for (let n = list.length - 1; n >= 0; n--) {
        const o = list[n];
        o.dead ||= !!o.f.dead;
        if (o.f.gone || (o.dead && !o.f.dead)) { // вместо него вышел новый человек
          drop(o);
          list.splice(n, 1);
          continue;
        }
        fit(o);
        if ((o.t += dt) > 5 || (o.sp -= dt) > 0) continue;
        o.sp = 0.18 + o.t * 0.1;
        o.cap.getWorldPosition(at);
        d0.set(0, 1, 0).transformDirection(o.cap.matrixWorld);
        blood.spurt(at, d0, (1 - o.t / 6) * 0.8);
        if (o.t < 1.5 && !o.b.gone) blood.drip(o.b.p, 1.3);
      }
    },
  };
}
