import * as THREE from 'three';

// Рэгдолл: тринадцать точек, связанных костями. Падает по физике, потом поза тела снимается с точек.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), H = 1 / 90, DOWN = V(0, -1, 0), UP = V(0, 1, 0);
// 0 голова, 1-2 плечи, 3-4 бёдра, 5-6 локти, 7-8 кисти, 9-10 колени, 11-12 стопы
const RAD = [0.11, 0.1, 0.1, 0.12, 0.12, 0.05, 0.05, 0.045, 0.045, 0.07, 0.07, 0.06, 0.06],
  INV = [1, 0.7, 0.7, 0.6, 0.6, 1.3, 1.3, 1.7, 1.7, 1, 1, 1.4, 1.4];
const BONES = [
    [1, 2],
    [3, 4],
    [1, 3],
    [2, 4],
    [1, 4],
    [2, 3],
    [0, 1],
    [0, 2],
    [1, 5],
    [2, 6],
    [5, 7],
    [6, 8],
    [3, 9],
    [4, 10],
    [9, 11],
    [10, 12],
  ],
  PUSH = { // доля удара каждой точке: в лицо, машиной, взрывом
    punch: [1.9, 1.15, 1.15, 0.55, 0.55, 1.3, 1.3, 1.5, 1.5, 0.15, 0.15, -0.1, -0.1],
    car: [0.5, 0.7, 0.7, 1.05, 1.05, 0.8, 0.8, 0.9, 0.9, 1.25, 1.25, 1.1, 1.1],
    boom: [1.1, 1, 1, 1, 1, 1.3, 1.3, 1.5, 1.5, 1.2, 1.2, 1.4, 1.4],
  };
const a = V(),
  b = V(),
  c = V(),
  x = V(),
  y = V(),
  z = V(),
  m = new THREE.Matrix4(),
  q = new THREE.Quaternion(),
  q2 = new THREE.Quaternion(),
  e = new THREE.Euler();

export function makeRagdoll(world) {
  const kick = (d, vx, vy, vz, how = 'punch', first = false) => {
    const K = PUSH[how], side = (Math.random() - 0.5) * 1.6;
    d.p.forEach((p, i) => {
      const k = K[i],
        tw = i < 9 ? (i % 2 ? 1 : -1) * side * 0.35 : 0,
        wx = vx * k - vz * tw * 0.4 + (Math.random() - 0.5) * 0.9,
        wy = vy * (how === 'car' ? 1 : i < 3 ? 1.1 : 0.55),
        wz = vz * k + vx * tw * 0.4 + (Math.random() - 0.5) * 0.9;
      if (first) d.o[i].copy(p);
      d.o[i].x -= wx * H;
      d.o[i].y -= wy * H;
      d.o[i].z -= wz * H;
    });
    d.calm = 0;
  };
  function begin(rig, vx, vy, vz, how) {
    rig.g.updateMatrixWorld(true);
    const at = (g, X, Y, Z) => g.localToWorld(V(X, Y, Z)), p = [at(rig.head, 0, 0.1, 0.01)];
    for (const L of [rig.arms, rig.l]) for (const g of L) p.push(at(g, 0, 0, 0));
    for (const g of rig.el) p.push(at(g, 0, 0, 0));
    for (const g of rig.el) p.push(at(g, 0, -0.28, 0));
    for (const g of rig.kn) p.push(at(g, 0, 0, 0));
    for (const g of rig.kn) p.push(at(g, 0, -0.42, 0.02));
    const s = rig.g.getWorldScale(V()).y,
      hip = rig.l[0].position.y * s,
      d = {
        rig,
        p,
        o: p.map((v) => v.clone()),
        len: BONES.map(([i, j]) => p[i].distanceTo(p[j])),
        neck: [p[0].distanceTo(p[3]), p[0].distanceTo(p[4])],
        hip,
        s,
        t: 0,
        calm: 0,
        acc: 0,
        up: -1,
        h: p.map((v) => v.y - 2),
        hit: 0,
      };
    kick(d, vx, vy, vz, how, true);
    return d;
  }
  const link = (d, i, j, L, k = 1, mode = 0) => {
    const A = d.p[i], B = d.p[j];
    a.subVectors(B, A);
    const l = a.length() || 1e-6;
    if (mode === 1 && l > L) return;
    if (mode === 2 && l < L) return;
    const w = INV[i] + INV[j], f = ((l - L) / l / w) * k;
    A.addScaledVector(a, f * INV[i]);
    B.addScaledVector(a, -f * INV[j]);
  };
  // колено гнётся только вперёд, локоть только назад
  const hinge = (d, i, j, k, dir) => {
    a.addVectors(d.p[i], d.p[k]).multiplyScalar(0.5);
    b.subVectors(d.p[j], a);
    const t = b.dot(z) * dir;
    if (t < 0) {
      d.p[j].addScaledVector(z, -t * dir * 0.5);
      d.p[i].addScaledVector(z, t * dir * 0.2);
      d.p[k].addScaledVector(z, t * dir * 0.2);
    }
  };
  const axes = (d) => {
    const P = d.p;
    y.addVectors(P[1], P[2]).sub(P[3]).sub(P[4]).normalize();
    x.subVectors(P[2], P[1]).add(P[4]).sub(P[3]);
    x.addScaledVector(y, -x.dot(y)).normalize();
    z.crossVectors(x, y);
  };
  function solve(d) {
    d.p.forEach((p, i) => {
      const o = d.o[i];
      b.subVectors(p, o).multiplyScalar(0.9965);
      if (b.lengthSq() > 0.09) b.setLength(0.3);
      o.copy(p);
      p.add(b);
      p.y -= (d.grav || 9.8) * H * H;
    });
    const N = d.pin;
    for (let n = 0; n < 7; n++) {
      if (N) {
        for (const [i, v] of N) {
          d.p[i].copy(v);
          d.o[i].copy(v);
        }
      }
      BONES.forEach(([i, j], k) => link(d, i, j, d.len[k]));
      link(d, 0, 3, d.neck[0] * 0.9, 1, 1);
      link(d, 0, 4, d.neck[1] * 0.9, 1, 1);
      link(d, 7, 1, 0.2 * d.s, 1, 1);
      link(d, 8, 2, 0.2 * d.s, 1, 1);
      link(d, 11, 3, 0.36 * d.s, 1, 1);
      link(d, 12, 4, 0.36 * d.s, 1, 1);
      link(d, 9, 10, 0.13, 1, 1);
      link(d, 11, 12, 0.13, 1, 1);
      link(d, 9, 10, 0.46 * d.s, 0.6, 2);
      link(d, 11, 12, 0.72 * d.s, 0.5, 2);
      link(d, 5, 3, 0.2, 1, 1);
      link(d, 6, 4, 0.2, 1, 1);
      if (n % 3 === 0) {
        axes(d);
        for (const s of [0, 1]) {
          hinge(d, 3 + s, 9 + s, 11 + s, 1);
          hinge(d, 1 + s, 5 + s, 7 + s, -1);
        }
      }
      d.p.forEach((p, i) => {
        const f = d.h[i] + RAD[i];
        if (p.y < f) {
          const o = d.o[i], v = o.y - p.y;
          if (v > 0.03) d.hit = Math.max(d.hit, v / H);
          p.y = f;
          const gr = world.grad(p.x, p.z);
          if (gr[0] || gr[1]) {
            o.x += gr[0] * 9.8 * H * H * 0.62;
            o.z += gr[1] * 9.8 * H * H * 0.62;
          }
          o.x += (p.x - o.x) * 0.16;
          o.z += (p.z - o.z) * 0.16;
          o.y = Math.max(o.y, f - 0) + Math.min(0, -v * 0.12);
        }
      });
    }
  }
  // снять позу с точек
  function pose(d) {
    const { g, arms, el, l, kn, head } = d.rig, P = d.p;
    axes(d);
    q.setFromRotationMatrix(m.makeBasis(x, y, z));
    g.quaternion.copy(q);
    a.addVectors(P[3], P[4]).multiplyScalar(0.5);
    g.position.copy(a).addScaledVector(y, -d.hip);
    q2.copy(q).invert();
    d.rig.body?.rotation.set(0, 0, 0);
    const bend = (j, i, k, o) => {
      b.subVectors(P[k], P[i]).normalize().applyQuaternion(q2);
      j.quaternion.setFromUnitVectors(DOWN, b);
      c.subVectors(P[o], P[k]).normalize().applyQuaternion(q2).applyQuaternion(j.quaternion.clone().invert());
      return c;
    };
    for (const s of [0, 1]) {
      el[s].quaternion.setFromUnitVectors(DOWN, bend(arms[s], 1 + s, 5 + s, 7 + s));
      kn[s].quaternion.setFromUnitVectors(DOWN, bend(l[s], 3 + s, 9 + s, 11 + s));
    }
    a.addVectors(P[1], P[2]).multiplyScalar(0.5);
    b.subVectors(P[0], a).normalize().applyQuaternion(q2);
    head.quaternion.setFromUnitVectors(UP, b);
    head.quaternion.slerp(q.identity(), 0.25);
  }
  // ── мышцы: живой не падает мешком. В воздухе машет руками, перед землёй выставляет ладони, катясь, прикрывает голову ──
  const vc = V(), tg = V(), un = V();
  function muscles(d) {
    if (d.pin || d.limp) return;
    const P = d.p,
      O = d.o,
      acc = (i, k, lim) => {
        a.subVectors(tg, P[i]).multiplyScalar(k);
        if (a.length() > lim) a.setLength(lim);
        P[i].addScaledVector(a, H * H);
        un.sub(a);
      };
    vc.set(0, 0, 0);
    un.set(0, 0, 0);
    for (let i = 1; i < 5; i++) vc.add(P[i]).sub(O[i]);
    vc.multiplyScalar(0.25 / H);
    axes(d);
    const h = (P[1].y + P[2].y) / 2 - Math.max(d.h[1], d.h[2]), flat = Math.hypot(vc.x, vc.z), T = d.t + d.acc;
    if (h > 0.55 && (h > 1.35 || vc.y < -1)) {
      if (vc.y < -0.8 && h / -vc.y < 0.42) { // ладони к земле, туда, куда летит
        for (const s of [0, 1]) {
          tg.copy(P[1 + s]).add(b.set(vc.x, 0, vc.z).multiplyScalar(0.09)).addScaledVector(x, (s ? 1 : -1) * 0.12);
          tg.y -= 0.6;
          acc(7 + s, 420, 130);
          tg.copy(P[3 + s]).addScaledVector(z, 0.3);
          tg.y -= 0.25;
          acc(9 + s, 160, 45);
        }
        tg.copy(P[0]).addScaledVector(z, -0.2);
        acc(0, 120, 30);
      } else {
        for (const s of [0, 1]) {
          const w = T * 9 + s * Math.PI;
          tg.copy(P[1 + s]).addScaledVector(x, (s ? 1 : -1) * 0.38).addScaledVector(z, Math.cos(w) * 0.42)
            .addScaledVector(y, Math.sin(w) * 0.42);
          acc(7 + s, 260, 85);
          tg.copy(P[3 + s]).addScaledVector(y, -0.55).addScaledVector(z, Math.sin(w) * 0.45);
          acc(11 + s, 150, 45);
        }
      }
    } else if (h < 0.75 && flat > 1.5) { // катится: сжался, руки к голове
      const k = Math.min(1, flat / 5);
      for (const s of [0, 1]) {
        tg.copy(P[0]).addScaledVector(z, 0.13).addScaledVector(x, (s ? 1 : -1) * 0.07);
        acc(7 + s, 260 * k, 70);
        tg.copy(P[3 + s]).addScaledVector(z, 0.36).addScaledVector(y, 0.12);
        acc(9 + s, 200 * k, 55);
      }
    } else if (d.calm > 0.15 && d.t < 9) { // очухивается: рука к голове, нога подтягивается
      const k = 0.5 + 0.5 * Math.sin(T * 2.2);
      tg.copy(P[0]).addScaledVector(z, 0.14);
      acc(8, 34 * k, 14);
      tg.copy(P[3]).addScaledVector(z, 0.2).addScaledVector(y, -0.3);
      acc(9, 26 * (1 - k), 11);
    }
    for (let i = 1; i < 5; i++) P[i].addScaledVector(un, 0.1 * H * H);
  }
  // ── подъём: из лица вниз через руки и колено, со спины через сидя. [доля времени, наклон, руки, руки вбок, локти, бёдра, колени, голова]
  const LAST = [1, 0, [0.03, 0.03], 0.1, [-0.2, -0.2], [0, 0], [0, 0], 0],
    BENT = [0.8, 0.52, [-0.75, -0.3], 0.14, [-0.55, -0.35], [-1.15, -0.72], [0.85, 0.95], -0.25],
    FACE = [
      [0.3, 1.18, [-1.2, -1.22], 0.16, [-0.22, -0.2], [-0.75, -1.15], [0.75, 1.42], -0.45],
      [0.56, 0.78, [-1.25, -0.8], 0.14, [-0.6, -0.08], [-1.7, -0.78], [1.05, 1.5], -0.4],
      BENT,
      LAST,
    ],
    BACK = [
      [0.3, -0.42, [0.95, 0.9], 0.34, [-0.12, -0.12], [-1.45, -1.2], [1.62, 1.2], 0.35],
      [0.58, 0.72, [-1.2, -0.72], 0.18, [-0.6, -0.06], [-1.95, -1.0], [1.75, 1.85], -0.3],
      BENT,
      LAST,
    ];
  // на какой высоте таз, чтобы колено или стопа стояли на земле
  const hips = (d, p, h, k) => {
    let m = 0.14 * d.s;
    for (const s of [0, 1]) {
      const A = Math.cos(p + h[s]) * 0.49 * d.hip;
      m = Math.max(m, A + 0.05 * d.s, A + Math.cos(p + h[s] + k[s]) * 0.51 * d.hip);
    }
    return m;
  };
  function rise(d) {
    pose(d);
    const { g, arms, el, l, kn, head } = d.rig, back = z.y > 0, dx = back ? -y.x : y.x, dz = back ? -y.z : y.z;
    d.up = 0;
    d.yaw = Math.atan2(dx, dz);
    d.keys = back ? BACK : FACE;
    const h = V().addVectors(d.p[3], d.p[4]).multiplyScalar(0.5), to = h.clone(), sh = back ? 0.4 : -0.12;
    to.x += Math.sin(d.yaw) * sh;
    to.z += Math.cos(d.yaw) * sh;
    world.resolve(to, 0.32);
    d.at = h.clone();
    d.from = {
      q: g.quaternion.clone(),
      h,
      to,
      L: [...arms, ...el, ...l, ...kn, head].map((o) => [o, o.quaternion.clone()]),
    };
  }
  const RISE = 2.1;
  const ease = (k) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
  return {
    begin,
    kick,
    // сорвался с высоты: падает уже с набранной скоростью
    plunge(d, vx, vy, vz) {
      d.grav = 15;
      d.p.forEach((p, i) => d.o[i].set(p.x - vx * H, p.y - vy * H, p.z - vz * H));
    },
    rise,
    RISE,
    toss(d, v) {
      d.pin = null;
      d.calm = 0;
      const s = (Math.random() - 0.5) * 3;
      d.p.forEach((p, i) => {
        const k = i < 3 ? 1.12 : i > 8 ? 0.88 : 1;
        d.o[i].set(p.x - (v.x * k + v.z * s * 0.06) * H, p.y - v.y * k * H, p.z - (v.z * k - v.x * s * 0.06) * H);
      });
    },
    step(d, dt) {
      d.t += dt;
      d.hit = 0;
      if (d.up < 0) {
        if (d.pin) d.hold = d.t + 2.4;
        d.p.forEach((p, i) => {
          if (!d.pin && (i < 5 || i > 10)) {
            const k = { x: p.x, y: p.y, z: p.z };
            world.resolve(k, RAD[i]);
            p.x = k.x;
            p.z = k.z;
          }
          d.h[i] = world.height(p.x, p.z, p.y + 0.15);
        });
        d.acc = Math.min(d.acc + dt, 0.07);
        while (d.acc >= H) {
          d.acc -= H;
          muscles(d);
          solve(d);
        }
        pose(d);
        let v = 0;
        for (let i = 0; i < 5; i++) v = Math.max(v, d.p[i].distanceTo(d.o[i]) / H);
        d.calm = v < 0.35 ? d.calm + dt : 0;
        d.v = v;
        return d;
      }
      // встаёт по ключевым позам
      d.up = Math.min(1, d.up + (dt * (d.brisk || 1)) / RISE);
      const k = d.up, { g } = d.rig, f = d.from, K = d.keys;
      let n = 0;
      while (n < K.length - 1 && k > K[n][0]) n++;
      const B = K[n],
        A = n ? K[n - 1] : null,
        w = ease((k - (A ? A[0] : 0)) / (B[0] - (A ? A[0] : 0))),
        mix = (p, q) => (A ? p + (q - p) * w : q),
        pit = mix(A?.[1], B[1]),
        two = (i) => [mix(A?.[i][0], B[i][0]), mix(A?.[i][1], B[i][1])],
        ar = two(2),
        out = mix(A?.[3], B[3]),
        eb = two(4),
        hp = two(5),
        kn = two(6),
        hd = mix(A?.[7], B[7]);
      const go = ease((k - 0.15) / 0.65);
      d.at.lerpVectors(f.h, f.to, go);
      const h = world.height(d.at.x, d.at.z, f.h.y + 0.5), up = hips(d, pit, hp, kn);
      q.setFromEuler(e.set(pit, d.yaw, Math.sin(k * Math.PI) * 0.07, 'YXZ'));
      if (A) g.quaternion.copy(q);
      else g.quaternion.slerpQuaternions(f.q, q, w);
      y.set(0, 1, 0).applyQuaternion(g.quaternion);
      g.position.set(d.at.x, A ? h + up : f.h.y + (h + up - f.h.y) * w, d.at.z).addScaledVector(y, -d.hip);
      e.order = 'XYZ';
      f.L.forEach(([o, o0], i) => {
        const s = i % 2, ang = i < 2 ? ar[s] : i < 4 ? eb[s] : i < 6 ? hp[s] : i < 8 ? kn[s] : hd;
        q2.setFromEuler(e.set(ang, 0, i < 2 ? (s ? 1 : -1) * out : 0));
        if (A) o.quaternion.copy(q2);
        else o.quaternion.slerpQuaternions(o0, q2, w);
      });
      d.done = k >= 1;
      return d;
    },
  };
}
