import * as THREE from 'three';
import { clamp, rng } from '../core/utils.js';
import { GEO, GUN } from './arsenal.js';

// Всё, что рвётся само: граната скачет, C4 липнет и ждёт кнопку, динамит горит фитилём, ракета летит по прямой.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const MAX = 8; // сколько C4 держит один игрок

export function makeCharges({ scene, M, world, autos, life, audio, boom, trace, cast, mateRay, api }) {
  const r = rng(515), L = [], geo = {}, up = V(0, 1, 0), d1 = V(), d2 = V(), q1 = new THREE.Quaternion();
  const mesh = (k) => {
      const m = new THREE.Mesh(geo[k] ||= GEO[k](), M);
      m.castShadow = true;
      m.userData.live = true;
      scene.add(m);
      return m;
    },
    lampG = new THREE.SphereGeometry(0.009, 8, 6),
    lampM = new THREE.MeshBasicMaterial({ color: '#ff2a1c', fog: false });
  // дуга броска: точки, по которым полетит граната
  const N = 26,
    dots = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.03, 8, 6),
      new THREE.MeshBasicMaterial({
        color: '#f1efe6',
        transparent: true,
        opacity: 0.75,
        fog: false,
        depthWrite: false,
      }),
      N,
    ),
    m4 = new THREE.Matrix4();
  dots.frustumCulled = false;
  dots.visible = false;
  dots.userData.live = true;
  scene.add(dots);

  const out = (o) => {
    const i = L.indexOf(o);
    if (i >= 0) L.splice(i, 1);
    o.m.removeFromParent();
  };
  const blow = (o, direct = o.car || null, air = false) => {
    if (o.gone) return;
    o.gone = true;
    out(o);
    const g = GUN[o.k], T = g.toss || { R: 8, k: 1.05 };
    boom.burst(o.p.clone(), { R: T.R, k: T.k, mine: o.mine, direct, air, set: o.k === 17 || o.k === 18 });
    if (o.mine) api.crime?.('boom', o.p);
    else if (Math.hypot(api.p.x - o.p.x, api.p.z - o.p.z) < T.R * 0.7 && Math.abs(api.p.y - o.p.y) < 4) {
      api.slain?.(o.who);
    }
    // чужие и свои заряды рядом рвутся следом
    for (const e of [...L]) {
      if (e.k !== 15 && e.p.distanceTo(o.p) < T.R * 0.6) setTimeout(() => blow(e), 120 + r() * 180);
    }
  };
  const add = (k, p, v, mine, who) => {
    if (L.length > 40) blow(L[0]);
    if (k === 17) {
      const own = L.filter((e) => e.k === 17 && e.who === who && e.mine === mine);
      if (own.length >= MAX) out(own[0]);
    }
    const T = GUN[k].toss || {}, m = mesh(k === 15 ? '15r' : k);
    const o = {
      k,
      m,
      p: p.clone(),
      v: v.clone(),
      t: 0,
      fuse: T.fuse || 0,
      mine,
      who,
      w: V(r.range(-9, 9), 0, r.range(-9, 9)),
    };
    o.skip = mine ? life.ride : null;
    m.position.copy(p);
    if (k === 17) {
      o.lamp = new THREE.Mesh(lampG, lampM);
      o.lamp.position.set(0.0145, 0.033, 0.008);
      m.add(o.lamp);
    }
    L.push(o);
    return o;
  };
  // прилепить к стене, земле или машине
  const stick = (o, at, n, car = null) => {
    o.still = true;
    o.v.set(0, 0, 0);
    o.p.copy(at).addScaledVector(n, 0.02);
    q1.setFromUnitVectors(up, n);
    o.m.quaternion.copy(q1).multiply(new THREE.Quaternion().setFromAxisAngle(up, r() * 6.28));
    if (car) {
      const [u, w] = autos.L(car, o.p.x, o.p.z);
      o.car = car;
      o.at = [u, o.p.y - car.pos.y, w];
      o.q = new THREE.Quaternion().setFromAxisAngle(up, car.a).invert().multiply(o.m.quaternion);
    }
    audio.hit('clack', o.p);
  };
  const bounce = (o, n, e, mu) => {
    const c = o.v.dot(n);
    if (c < -1.2) audio.hit('clack', o.p);
    o.v.addScaledVector(n, -(1 + e) * c).multiplyScalar(mu);
    o.w.multiplyScalar(0.6);
  };
  const rocket = (o, dt) => {
    let left = 62 * Math.min(1, 0.45 + o.t * 1.6) * dt;
    const at = V();
    o.t += dt;
    const h = cast(o.p, o.dir, left, { power: 0 }), pm = o.mine ? mateRay(o.p, o.dir, h.t) : null;
    if (o.t > 0.12 && r() < 0.95) {
      const b = d1.copy(o.p).addScaledVector(o.dir, -0.3);
      boom.puff(
        boom.kinds.SMOKE,
        b.x,
        b.y,
        b.z,
        r.range(-0.3, 0.3),
        0.25,
        r.range(-0.3, 0.3),
        0.14,
        0.9,
        r.range(0.8, 1.7),
      );
      boom.puff(boom.kinds.FIRE, b.x, b.y, b.z, -o.dir.x * 4, -o.dir.y * 4, -o.dir.z * 4, 0.16, 0.07, 0.12);
    }
    if (pm || h.kind) {
      o.p.copy(pm ? pm.at : h.at).addScaledVector(o.dir, -0.12);
      blow(o, h.kind === 'car' && !pm ? h.o : null, true);
      return;
    }
    o.p.copy(at.copy(h.at));
    o.flown += left;
    if (o.flown > 260) blow(o, null, true);
    o.off.multiplyScalar(Math.exp(-dt * 9));
    o.m.position.copy(o.p).add(o.off);
    o.m.quaternion.setFromUnitVectors(d2.set(0, 0, -1), o.dir);
    o.m.rotateZ(o.t * 9);
  };
  const S = {
    L,
    get placed() {
      return L.filter((o) => o.k === 17 && o.mine).length;
    },
    // бросить: граната, C4, динамит
    toss(k, p, v, mine = true, who = null) {
      const o = add(k, p, v, mine, who);
      if (mine) api.event([17, k, p.x, p.y, p.z, v.x, v.y, v.z]);
      return o;
    },
    launch(p, dir, muzzle, mine = true, who = null) {
      const o = add(15, p, V(), mine, who);
      o.dir = dir.clone().normalize();
      o.off = muzzle ? muzzle.clone().sub(p) : V();
      o.flown = 0;
      if (mine) api.event([18, 0, p.x, p.y, p.z, o.dir.x * 10, o.dir.y * 10, o.dir.z * 10]);
      return o;
    },
    // кнопка: рвануть всё своё
    fire(mine = true, who = null) {
      const Q = L.filter((o) => o.k === 17 && o.mine === mine && o.who === who);
      if (!Q.length) return 0;
      if (mine) api.event([19, 0]);
      Q.forEach((o, i) => setTimeout(() => blow(o), 60 + i * 170));
      return Q.length;
    },
    remote(e, who) {
      if (e[0] === 19) {
        S.fire(false, who);
        return;
      }
      if (e.length < 8 || !e.slice(2, 8).every(Number.isFinite) || L.filter((o) => o.who === who).length > 14) return;
      const p = V(e[2], e[3], e[4]), v = V(e[5], e[6], e[7]);
      if (e[0] === 18) {
        if (v.lengthSq() > 1) S.launch(p, v, null, false, who);
      } else if (GUN[e[1]]?.toss) S.toss(e[1], p, v, false, who);
    },
    // дуга под прицелом; null прячет
    arc(p, v) {
      dots.visible = !!p;
      if (!p) return;
      const a = p.clone(), w = v.clone();
      let n = 0;
      for (; n < N; n++) {
        for (let i = 0; i < 4; i++) {
          w.y -= 9.8 * 0.018;
          a.addScaledVector(w, 0.018);
        }
        if (a.y < world.height(a.x, a.z, a.y + 0.2)) break;
        m4.makeScale(1 - n / 40, 1 - n / 40, 1 - n / 40).setPosition(a);
        dots.setMatrixAt(n, m4);
      }
      dots.count = n;
      dots.instanceMatrix.needsUpdate = true;
    },
    update(dt, t) {
      for (const o of [...L]) {
        if (o.gone) continue;
        if (o.k === 15) {
          rocket(o, dt);
          continue;
        }
        o.t += dt;
        const T = GUN[o.k].toss;
        if (o.lamp) {
          const on = (o.t * 1.3) % 1 < 0.16;
          o.lamp.visible = on;
          if (on && !o.lit && Math.hypot(api.p.x - o.p.x, api.p.z - o.p.z) < 9) audio.hit('beep', o.p);
          o.lit = on;
        }
        if (o.k === 18 && r() < dt * 40) {
          const b = d1.set(0.022, 0.15, -0.006).applyQuaternion(o.m.quaternion).add(o.m.position);
          boom.puff(
            boom.kinds.SPARK,
            b.x,
            b.y,
            b.z,
            r.range(-1, 1),
            r.range(0.4, 2),
            r.range(-1, 1),
            0.02,
            0.006,
            0.3,
            5,
          );
          if (r() < 0.3) boom.puff(boom.kinds.SMOKE, b.x, b.y, b.z, 0, 0.5, 0, 0.04, 0.3, 0.9);
        }
        if (o.fuse && o.t > o.fuse) {
          blow(o);
          continue;
        }
        if (o.car && o.still) { // едет вместе с машиной
          autos.W(o.car, ...o.at, o.p);
          o.m.position.copy(o.p);
          o.m.quaternion.setFromAxisAngle(up, o.car.a).multiply(o.q);
          if (o.car.wreck) blow(o, null);
          continue;
        }
        if (o.still) continue;
        const n = Math.max(1, Math.ceil((o.v.length() * dt) / 0.18)), h = dt / n;
        for (let i = 0; i < n && !o.still; i++) {
          o.v.y -= 9.8 * h;
          const a = d2.copy(o.p).clone(), l = o.v.length();
          o.p.addScaledVector(o.v, h);
          if (l > 0.3) {
            d1.copy(o.v).divideScalar(l);
            const f0 = a.clone().addScaledVector(d1, -0.1), c = autos.hit(f0, d1, 0.12 + l * h, 0);
            if (c?.o && !(c.o === o.skip && o.t < 0.5)) {
              const [u, w] = autos.L(c.o, c.at.x, c.at.z), S1 = c.o.S;
              // чем ближе к какому краю кузова, туда и смотрит грань
              const e = [[S1.f - u, 1, 0], [u - S1.r, -1, 0], [S1.W - w, 0, 1], [w + S1.W, 0, -1]].sort((x, y) =>
                x[0] - y[0]
              )[0];
              const s = Math.sin(c.o.a), k = Math.cos(c.o.a), side = c.at.y - c.o.pos.y < 0.95 && e[0] < 0.35;
              const nr = side ? V(e[1] * s - e[2] * k, 0, e[1] * k + e[2] * s) : V(0, 1, 0);
              if (T.stick) {
                stick(o, c.at, nr, c.o);
              } else {
                o.p.copy(c.at).addScaledVector(nr, 0.05);
                bounce(o, nr, 0.3, 0.6);
              }
              break;
            }
          }
          const g = trace(a, o.p);
          if (!g) continue;
          if (g.kind === 'man' || g.kind === 'beast') {
            o.p.copy(a);
            o.v.multiplyScalar(-0.18);
            continue;
          }
          if (T.stick) stick(o, g.at, g.n);
          else {
            o.p.copy(g.at).addScaledVector(g.n, 0.035);
            bounce(o, g.n, T.heavy ? 0.12 : 0.38, T.heavy ? 0.5 : 0.72);
            if (g.n.y > 0.5) {
              const s = world.grad(o.p.x, o.p.z); // под горку катится
              if (!T.heavy) {
                o.v.x -= s[0] * 0.5;
                o.v.z -= s[1] * 0.5;
              }
              if (o.v.length() < 0.35 && Math.hypot(...s) < 0.12) {
                o.still = true;
                o.v.set(0, 0, 0);
              }
            }
          }
        }
        o.m.position.copy(o.p);
        if (!o.still) {
          const k = clamp(o.v.length() / 6, 0, 1);
          o.m.rotation.x += o.w.x * dt * k;
          o.m.rotation.z += o.w.z * dt * k;
        }
        if (o.p.y < -9) out(o);
      }
    },
    clear() {
      for (const o of [...L]) out(o);
    },
  };
  return S;
}
