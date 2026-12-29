import * as THREE from 'three';
import { cfg } from '../ui/settings.js';
import { bake, meatMap, split } from './slicing.js';

// Мачете отрубает руку или ногу: кусок улетает вместе с рукавом или штаниной, на теле остаётся культя.
// Одежда сшита одной сеткой на все кости, поэтому кусок берёт из неё только свои треугольники, а позу запоминает.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), GONE = 0.0001;
// где рубить: кость, радиус среза, половины размеров куска, сколько здоровья уносит
const CUT = {
  el: { r: 0.044, h: [0.05, 0.17, 0.05], hurt: 0.45 },
  arms: { r: 0.06, h: [0.06, 0.29, 0.06], hurt: 0.55 },
  kn: { r: 0.058, h: [0.07, 0.24, 0.09], hurt: 2 },
  l: { r: 0.088, h: [0.08, 0.44, 0.1], hurt: 2 },
  body: { r: 0.15, h: [0.2, 0.39, 0.13], hurt: 9, up: 1, flat: 0.68 }, // пополам в поясе: сустав внизу куска
};
const joint = (f, k, i) => (k === 'body' ? f.body : f[k]?.[i]);
const capG = new THREE.SphereGeometry(1, 12, 6, 0, 6.2832, 0, 1.45).scale(1, 0.4, 1),
  boneG = new THREE.CylinderGeometry(0.22, 0.26, 0.7, 8).translate(0, 0.32, 0),
  meat = new THREE.MeshStandardMaterial({ color: '#c9a0a0', roughness: 0.35, map: meatMap(), side: THREE.DoubleSide }),
  bone = new THREE.MeshStandardMaterial({ color: '#d8c9a8', roughness: 0.7 });
const stump = (r, up, flat = 1) => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(capG, meat), new THREE.Mesh(boneG, bone));
  g.scale.set(r, up ? r : -r, r * flat);
  g.traverse((o) => (o.userData.live = o.userData.far = o.userData.cap = true));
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
    MAX = lite ? 8 : 24,
    BITS = lite ? 16 : 44,
    cuts = new WeakMap(),
    at = V(),
    d0 = V(),
    a0 = V(),
    b0 = V(),
    m = new THREE.Matrix4();
  const whole = (f) => !f.body || f.body.scale.x > 0.01, // верхняя половина на месте
    has = (f, k, i) => joint(f, k, i)?.scale.x > 0.01 && (k === 'l' || k === 'kn' || whole(f));
  const bits = []; // куски мяса на земле: их можно рубить дальше
  const flesh = (b) => {
    b.meat = true;
    bits.push(b);
    if (bits.length > BITS) loose.kill(bits.shift());
    return b;
  };
  // треугольники, которые держатся на костях куска
  const slice = (g, S, key) => {
    let C = cuts.get(g);
    if (!C) cuts.set(g, C = new Map());
    if (C.has(key)) return C.get(key);
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = si.count, mine = new Uint8Array(n), out = [];
    // вершин десятки тысяч: берём числа прямо из массивов
    const A = si.array, W = sw.array, own = new Uint8Array(256), half = sw.normalized ? 127.5 : 0.5;
    const plain = !si.isInterleavedBufferAttribute && !sw.isInterleavedBufferAttribute && si.itemSize === 4 &&
      sw.itemSize === 4 && (!sw.normalized || W instanceof Uint8Array);
    for (const b of S) own[b] = 1;
    for (let i = 0; i < n; i++) {
      let w = 0;
      if (plain) {
        const j = i * 4;
        w = own[A[j]] * W[j] + own[A[j + 1]] * W[j + 1] + own[A[j + 2]] * W[j + 2] + own[A[j + 3]] * W[j + 3];
        mine[i] = w > half ? 1 : 0;
        continue;
      }
      for (let k = 0; k < 4; k++) if (S.has(si.getComponent(i, k))) w += sw.getComponent(i, k);
      mine[i] = w > 0.5 ? 1 : 0;
    }
    const ix = g.index, N = ix ? ix.count : n, X = ix?.array;
    for (let i = 0; i < N; i += 3) {
      const a = X ? X[i] : i, b = X ? X[i + 1] : i + 1, c = X ? X[i + 2] : i + 2;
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
  const piece = (joint, box, c) => {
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
      if (!o.isMesh || !o.visible || (o.userData.far && !o.userData.cap) || !o.material.color) return;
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
    const j = joint(o.f, o.k, o.i);
    if (j !== o.joint) { // человек сменил фигуру: старой вернуть, новой отрубить
      o.joint.scale.setScalar(1);
      o.joint = j;
    }
    j.scale.setScalar(GONE);
    if (o.cap.parent !== j.parent) j.parent.add(o.cap);
    o.cap.position.copy(j.position);
    o.cap.position.y += CUT[o.k].up ? 0.015 : CUT[o.k].r * 0.25;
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
      if (f.body && whole(f)) {
        a0.set(0, 0.06, 0).applyMatrix4(f.body.matrixWorld);
        b0.set(0, 0.4, 0).applyMatrix4(f.body.matrixWorld);
        see(a0, b0, 'body', 0, 0.62);
      }
      if (f.head && f.head.scale.x > 0.01 && whole(f)) {
        f.head.getWorldPosition(a0);
        b0.set(0, 0.2, 0).applyMatrix4(f.head.matrixWorld);
        see(a0, b0, 'head', 0, 0.75);
      }
      return b;
    },
    // pow: во сколько раз сильнее обычного отбрасывает (взрыв)
    off(f, k, i, dir, pow = 1) {
      if (!(cfg.gore > 0) || f.o?.safe || f.o?.kid || !has(f, k, i)) return false;
      const q = CUT[k], j = joint(f, k, i), up = q.up ? 1 : -1;
      j.updateWorldMatrix(true, true);
      const c = V(0, up * q.h[1], 0).applyMatrix4(j.matrixWorld), ball = piece(j, q.h, c);
      if (!ball.children.length) return false;
      const cap = stump(q.r * 0.96, !q.up, q.flat);
      cap.position.y = -up * (q.h[1] - q.r * 0.2);
      ball.add(cap);
      const big = k === 'body', M = big ? 1.6 : 0.4;
      const b = flesh(loose.add(ball, { h: q.h, m: M, e: 0.2, mu: 0.75, snd: 'flesh', ttl: 120 })),
        l = Math.hypot(dir.x, dir.z) || 1,
        s = (0.55 + Math.random() * 0.4) * pow * (big ? 2 : 1);
      loose.push(
        b,
        at.set(0, q.h[1] * 0.7, 0).applyQuaternion(ball.quaternion).add(c).clone(),
        ((dir.x + (dir.z * (i ? 1 : -1)) / 2) / l) * s,
        (0.75 + Math.random() * 0.35) * (big ? 1.4 : 1) * Math.sqrt(pow),
        ((dir.z - (dir.x * (i ? 1 : -1)) / 2) / l) * s,
      );
      // что было отрублено раньше выше по телу, уходит вместе с половиной
      if (big) {
        for (let n = list.length - 1; n >= 0; n--) {
          const o = list[n];
          if (o.f !== f || (o.k !== 'el' && o.k !== 'arms')) continue;
          o.cap.removeFromParent();
          list.splice(n, 1);
        }
      }
      // отрубили плечо, где раньше отрубили кисть: старая культя уходит вместе с куском
      const deep = { arms: 'el', l: 'kn' }[k], old = list.findIndex((o) => o.f === f && o.i === i && o.k === deep);
      if (old >= 0) {
        drop(list[old]);
        list.splice(old, 1);
      }
      const o = { f, k, i, joint: j, cap: stump(q.r, !!q.up, q.flat), t: 0, sp: 0, b, dead: !!f.dead };
      f.maim = (f.maim || 0) + 1;
      fit(o);
      list.push(o);
      if (list.length > MAX) drop(list.shift());
      audio.hit('chop', c);
      return q.hurt;
    },
    // кусок под лезвием: ближайший на луче
    bit(eye, dir, far) {
      let best = null;
      const v = d0.copy(dir).normalize();
      for (const b of bits) {
        if (b.gone || b.p.distanceTo(eye) > far + 0.5) continue;
        const Q = b.q.clone().invert(), a = a0.copy(eye).sub(b.p).applyQuaternion(Q), w = b0.copy(v).applyQuaternion(Q);
        let t0 = 0, t1 = far;
        for (const [p, u, h] of [[a.x, w.x, b.h[0]], [a.y, w.y, b.h[1]], [a.z, w.z, b.h[2]]]) {
          const H = h + 0.05;
          if (Math.abs(u) < 1e-5) {
            if (Math.abs(p) > H) t1 = -1;
            continue;
          }
          const A = (-H - p) / u, B = (H - p) / u;
          t0 = Math.max(t0, Math.min(A, B));
          t1 = Math.min(t1, Math.max(A, B));
        }
        if (t0 <= t1 && t0 < (best?.t ?? 1e9)) best = { t: t0, b, at: V().copy(eye).addScaledVector(v, (t0 + t1) / 2) };
      }
      return best;
    },
    // перерубить кусок поперёк. Слишком мелкий уже не делится
    chop({ b, at: p }, dir) {
      const o = b.o;
      o.updateMatrixWorld(true);
      const ax = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)][b.h.indexOf(Math.max(...b.h))].applyQuaternion(b.q),
        n = ax.addScaledVector(dir, -ax.dot(dir));
      if (n.length() < 0.35) n.set(-dir.z, 0, dir.x);
      n.normalize().add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.5))
        .normalize();
      const Q = b.q.clone().invert(),
        halves = split(bake(o), n.clone().applyQuaternion(Q), p.clone().sub(o.position).applyQuaternion(Q), meat, bone);
      audio.hit('chop', b.p);
      if (!halves) {
        loose.push(b, p.clone(), dir.x * 0.3 * b.m, 0.6 * b.m, dir.z * 0.3 * b.m);
        return false;
      }
      const vol = halves.map((q) => q.h[0] * q.h[1] * q.h[2]), sum = vol[0] + vol[1];
      halves.forEach((q, i) => {
        q.o.quaternion.copy(b.q);
        q.o.position.copy(q.c).applyQuaternion(b.q).add(o.position);
        const e = flesh(
          loose.add(q.o, { h: q.h, m: Math.max(0.12, b.m * vol[i] / sum), e: 0.15, mu: 0.8, snd: 'flesh', ttl: 120 }),
        );
        e.own = q.own;
        e.v.copy(b.v);
        const s = (i ? -1 : 1) * (0.55 + Math.random() * 0.5) * e.m;
        loose.push(e, e.p.clone().add(V(0, 0.03, 0)), n.x * s, (0.7 + Math.random() * 0.5) * e.m, n.z * s);
      });
      loose.kill(b);
      return true;
    },
    bits,
    flesh,
    update(dt) {
      for (let n = bits.length - 1; n >= 0; n--) {
        if (!bits[n].gone) continue;
        bits[n].own?.forEach((g) => g.dispose());
        bits.splice(n, 1);
      }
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
