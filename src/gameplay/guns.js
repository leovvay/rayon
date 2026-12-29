import { holdGun } from '../characters/grip.js';
import * as THREE from 'three';
import { rigid } from '../world/terrain.js';
import { canvas, clamp, rng, tex } from '../core/utils.js';
import { makeBlood } from './blood.js';
import { GEO, GUN, gunMaterial, HURT, part } from './arsenal.js';

// Стволы в деле. Пуля летит сразу до первого препятствия: стены, деревья, машины, люди, земля.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function makeGuns({ scene, world, G, relief, stair, shops, fx, audio, autos, life, api }) {
  const r = rng(909),
    M = gunMaterial(),
    geo = {},
    model = (k) => {
      const m = new THREE.Mesh(geo[k] ||= GEO[k](), M);
      m.castShadow = true;
      return m;
    };
  // вспышка, трассер, дырка
  const flashT = (() => {
    const [c, g] = canvas(128), q = g.createRadialGradient(64, 64, 0, 64, 64, 60);
    q.addColorStop(0, 'rgba(255,250,225,1)');
    q.addColorStop(0.18, 'rgba(255,215,120,.95)');
    q.addColorStop(0.45, 'rgba(255,140,40,.35)');
    q.addColorStop(1, 'rgba(255,90,10,0)');
    g.fillStyle = q;
    g.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283, l = i % 2 ? 24 : 62;
      g.lineTo(64 + Math.cos(a) * l, 64 + Math.sin(a) * l);
    }
    g.fill();
    g.beginPath();
    g.arc(64, 64, 26, 0, 7);
    g.fill();
    return tex(c, { repeat: false });
  })();
  const holeT = (() => {
    const [c, g] = canvas(64), q = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    q.addColorStop(0, 'rgba(5,5,5,1)');
    q.addColorStop(0.2, 'rgba(12,11,10,.95)');
    q.addColorStop(0.3, 'rgba(150,144,134,.75)');
    q.addColorStop(0.55, 'rgba(120,115,106,.3)');
    q.addColorStop(1, 'rgba(110,105,96,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, 64, 64);
    return tex(c, { repeat: false });
  })();
  const pool = (n, make) => {
    const L = Array.from({ length: n }, () => {
      const m = make();
      m.visible = false;
      m.frustumCulled = false;
      m.userData.live = true;
      scene.add(rigid(m));
      return { m, t: 0 };
    });
    let i = 0;
    return {
      L,
      next() {
        const o = L[i++ % n];
        o.m.visible = true;
        o.t = 0;
        return o;
      },
    };
  };
  const beam = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5),
    tr = pool(
      28,
      () =>
        new THREE.Mesh(
          beam,
          new THREE.MeshBasicMaterial({
            color: '#ffd58a',
            transparent: true,
            opacity: 0.8,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            fog: false,
          }),
        ),
    ),
    fl = pool(
      10,
      () =>
        new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: flashT,
            transparent: true,
            depthWrite: false,
            fog: false,
            blending: THREE.AdditiveBlending,
          }),
        ),
    );
  const pg = new THREE.PlaneGeometry(1, 1),
    flat = (map) =>
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
    holeM = flat(holeT),
    HN = 70,
    holes = new THREE.InstancedMesh(pg, holeM, HN),
    hole = rigid(new THREE.Object3D());
  let holeI = 0;
  holes.count = 0;
  holes.frustumCulled = false;
  holes.userData.live = true;
  scene.add(holes);
  const Z = V(0, 0, 1), d1 = V(), a1 = V(), ray = new THREE.Raycaster();
  function streak(from, dir, len) {
    if (len < 2) return;
    const o = tr.next(), l = Math.min(len * 0.6, 9 + r() * 6), s = Math.min(len - l, len * (0.15 + r() * 0.3));
    o.m.position.copy(from).addScaledVector(dir, s);
    o.m.position.y -= relief.at(o.m.position.x, o.m.position.z) - relief.at(from.x, from.z);
    o.m.quaternion.setFromUnitVectors(Z, dir);
    o.m.scale.set(0.014, 0.014, l);
    o.v = dir.clone().multiplyScalar(130);
    o.left = Math.max(0, len - s - l);
  }
  function flash(at, s = 0.5) {
    const o = fl.next();
    o.m.position.copy(at);
    o.m.scale.setScalar(s * r.range(0.8, 1.25));
    o.m.material.rotation = r() * 6;
  }

  // куда пришла пуля. dir задан в том виде, в каком его видит глаз; рельеф вычитаем по дороге
  function cast(from, dir, range, { folk = true, cars = true, power = 1 } = {}) {
    const e0 = relief.at(from.x, from.z),
      h = Math.hypot(dir.x, dir.z) || 1e-6,
      Y = (t) => from.y + dir.y * t - (relief.at(from.x + dir.x * t, from.z + dir.z * t) - e0),
      P = (t) => V(from.x + dir.x * t, Y(t), from.z + dir.z * t);
    let best = { t: range, kind: null, n: V(0, 1, 0) };
    const take = (t, n, kind, o) => {
      if (t > 0.05 && t < best.t) best = { t, n, kind, o };
    };
    const near = Math.hypot(...stair.local(from.x, from.z)) < 18 || api.den(from), rooms = shops.near(from);
    if (near || rooms.length) {
      ray.set(from, dir);
      ray.near = 0;
      ray.far = Math.min(range, 30);
      for (const q of ray.intersectObjects([...(near ? api.solids : []), ...rooms], true)) {
        if (!q.face || !q.object.visible || q.object.isSprite) continue;
        const n = q.face.normal.clone().transformDirection(q.object.matrixWorld);
        if (n.dot(dir) > 0) n.negate();
        take(q.distance, n, 'wall', { room: true });
        break;
      }
    }
    const X1 = from.x + dir.x * range, Z1 = from.z + dir.z * range, rx = X1 - from.x, rz = Z1 - from.z;
    for (const i of world.wallsAlong(from.x, from.z, X1, Z1)) {
      const s = world.segs[i];
      if (!s.cam) continue;
      const sx = s.bx - s.ax, sz = s.bz - s.az, den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((s.ax - from.x) * sz - (s.az - from.z) * sx) / den,
        u = ((s.ax - from.x) * rz - (s.az - from.z) * rx) / den;
      if (t <= 0 || t * range >= best.t || u < 0 || u > 1) continue;
      const y = Y(t * range);
      if (y < s.y0 || y > s.y1) continue;
      const l = Math.hypot(sx, sz) || 1, n = V(sz / l, 0, -sx / l);
      if (n.dot(dir) > 0) n.negate();
      take(t * range, n, 'wall', s);
    }
    const disc = (cx, cz, R) => {
      const ox = cx - from.x, oz = cz - from.z, b = (ox * dir.x + oz * dir.z) / h, c = ox * ox + oz * oz - b * b;
      if (b < -R || c > R * R) return -1;
      const t = (b - Math.sqrt(R * R - c)) / h;
      return t > 0 ? t : -1;
    };
    for (const i of world.trunksAlong(from.x, from.z, from.x + dir.x * best.t, from.z + dir.z * best.t)) {
      const c = world.circles[i];
      if (c.man || c.loose) continue;
      const t = disc(c[0], c[1], c[2]);
      if (t < 0 || t >= best.t) continue;
      const y = Y(t), g = G.height(c[0], c[1]);
      if (y < g || y > g + 5) continue;
      const p = P(t);
      take(t, V(p.x - c[0], 0, p.z - c[1]).normalize(), 'wall');
    }
    // земля: ступаем по лучу; внутри домов пол и потолок уже нашли
    if (!life.inside(from.x, from.z, from.y)) {
      for (let t = 0.4, was = 0; t < best.t; was = t, t += 0.35 + t * 0.012) {
        const x = from.x + dir.x * t, z = from.z + dir.z * t, g = G.height(x, z), y = Y(t);
        if (y < g) {
          const yb = Y(was) - G.height(from.x + dir.x * was, from.z + dir.z * was),
            k = yb / Math.max(1e-3, yb - (y - g));
          take(was + (t - was) * clamp(k, 0, 1), V(0, 1, 0), 'floor');
          break;
        }
        if (dir.y > 0.02 && y > g + 45) break;
      }
    }
    if (folk) {
      for (const f of [...life.folk, ...life.sitters]) {
        if (f.gone || f.o.safe) continue;
        const p = f.g.position;
        if (f.down) {
          for (const q of f.down.p ? [0, 3, 6] : []) {
            const w = f.down.p[q];
            if (!w) continue;
            const t = disc(w.x, w.z, 0.24);
            if (t > 0 && t < best.t && Math.abs(Y(t) - w.y) < 0.28) take(t, dir.clone().negate(), 'man', f);
          }
          continue;
        }
        const t = disc(p.x, p.z, 0.27);
        if (t < 0 || t >= best.t) continue;
        const y = Y(t) - p.y, top = (f.sit ? 1.5 : 1.78) * f.h;
        if (y > 0 && y < top) {
          take(t, dir.clone().negate(), 'man', f);
          best.part = part(y / top, Math.abs((p.x - from.x) * dir.z - (p.z - from.z) * dir.x) / h);
        }
      }
    }
    if (folk) {
      api.zoo?.()?.ray(disc, Y, take, dir, () => best.t);
      api.birds?.()?.ray(from, dir, take, () => best.t);
    }
    if (cars) {
      let C = null;
      for (const o of autos.cars) {
        if (folk && o === life.ride) continue; // из своей машины стреляем наружу
        const t = disc(o.pos.x, o.pos.z, 2.6),
          i = t < 0 && Math.hypot(o.pos.x - from.x, o.pos.z - from.z) < 2.6 ? 0 : t;
        if (i >= 0 && i < best.t && Math.abs(Y(i + 1) - o.pos.y - 0.8) < 2.4) (C ||= []).push([i, o]);
      }
      if (C) {
        C.sort((p, q) => p[0] - q[0]);
        for (const [i, o] of C.slice(0, 3)) {
          const s = Math.max(0, i - 0.2),
            A = P(s),
            y1 = P(s + 5.4),
            q = autos.hit(A, d1.copy(y1).sub(A).normalize(), Math.min(5.6, best.t - s), power, true),
            m = folk && api.rider?.(o, from, dir);
          if (m && m.t < best.t && (!q || q.glass || q.o !== o || s + q.at.distanceTo(A) > m.t)) {
            best = { t: m.t, n: dir.clone().negate(), kind: 'rider', o, k: m.k, part: m.part };
            break;
          }
          if (q) {
            best = { t: s + q.at.distanceTo(A), n: dir.clone().negate(), kind: 'car', o: q.o, glass: q.glass };
            break;
          }
          if (i > best.t) break;
        }
      }
    }
    best.at = P(best.t);
    return best;
  }
  const mark = (h) => {
    if (h.kind !== 'wall' && h.kind !== 'floor') return;
    hole.position.copy(h.at).addScaledVector(h.n, 0.006);
    hole.quaternion.setFromUnitVectors(Z, h.n);
    hole.scale.setScalar(r.range(0.07, 0.11));
    hole.updateMatrix();
    holes.setMatrixAt(holeI++ % HN, hole.matrix);
    holes.instanceMatrix.needsUpdate = true;
    holes.count = Math.min(HN, holeI);
  };
  function splash(h, dir) {
    if (api.glass?.(h)) return;
    if (h.kind === 'wall') {
      fx.burst(h.at, 8, {
        color: '#a89f92',
        spread: [0.02, 0.02, 0.02],
        vel: [h.n.x * 1.8, 0.7, h.n.z * 1.8],
        kick: 1.1,
        size: 0.013,
      });
      mark(h);
      if (r() < 0.5) audio.hit('chip', h.at);
    } else if (h.kind === 'floor') {
      fx.burst(h.at, 9, {
        color: api.snow() ? '#eef1f4' : '#6b6152',
        spread: [0.03, 0.01, 0.03],
        vel: [0, 2.2, 0],
        kick: 0.8,
        size: 0.014,
      });
      mark(h);
      if (r() < 0.4) audio.hit('chip', h.at);
    } else if (h.kind === 'car' && !h.glass) {
      fx.burst(h.at, 9, {
        color: '#ffd48a',
        spread: [0.02, 0.02, 0.02],
        vel: [-dir.x * 2, 1.2, -dir.z * 2],
        kick: 2,
        size: 0.007,
      });
      audio.hit('steel', h.at);
    } else if (h.kind === 'man' || h.kind === 'rider' || h.kind === 'beast' || h.kind === 'bird') {
      blood.hit(h.at, dir, h.part === 'head' ? 1.5 : 1, {
        f: h.kind === 'man' ? h.o : null,
        wall: h.kind !== 'rider',
        size: h.kind === 'bird' ? 0.45 : 1,
      });
    }
  }
  const blood = makeBlood({ scene, world, relief, fx, cast, lite: api.lite });
  // человека ранило: патрульный держит несколько пуль, прохожий валится сразу. Убитый остаётся лежать
  function wound(f, dmg, dir, where = 'body', mine = true, push = 0) {
    const head = where === 'head';
    if (f.sit) {
      life.granny(f);
      return;
    }
    const p = f.g.position;
    f.max = f.o.hp || (f.o.riot ? 100 : f.o.gear ? 64 : 40);
    if (f.hp === undefined || f.hp <= 0) f.hp = f.max;
    if (f.down) {
      if (f.down.up < 0) life.rag.kick(f.down, dir.x * 1.2, 0.5, dir.z * 1.2, 'punch');
      if (f.dead || f.o.safe) return;
      f.hp -= dmg * (head ? 2.6 : 1.4);
      if (f.hp <= 0) die(f, p, mine);
      return;
    }
    f.hp -= dmg * HURT[where];
    if (mine && (!f.o.gear || api.calm())) api.crime(f.o.gear ? 'cop' : 'gun', p, f);
    if (f.hp > 0) {
      f.stag = where === 'arm' ? 0.95 : 0.28;
      if (where === 'leg') { // нога подломилась: упал, полежал, встал
        f.hits = 0;
        life.knock(f, dir.x * 0.9, dir.z * 0.9, 'punch');
        f.hits = 0;
      }
      if (r() < 0.4) life.talk(f, 'hit');
      if (!f.o.gear) life.mood(f, 'fear', 9);
      return;
    }
    const k = (head ? 3.2 : 2.3) + push;
    if (!life.knock(f, dir.x * k, dir.z * k, 'punch')) return;
    die(f, p, mine);
  }
  function die(f, p, mine) {
    life.kill(f);
    if (!f.dead) return;
    f.fell = 0;
    f.hp = f.max;
    if (f.gun) f.gun.visible = false;
    if (mine) api.down(f);
    if (f.o.gear) drop(p, f.o.riot || r() < 0.35 ? 8 : 7);
  }
  // упавший ствол: подбирается сам, когда пройдёшь рядом
  const items = [];
  function drop(p, k, n = k === 7 ? 16 : 45, ttl = 75) {
    const m = model(k), g = new THREE.Group();
    m.rotation.set(0, r() * 6, Math.PI / 2);
    m.scale.setScalar(1.15);
    m.position.y = 0.03;
    g.add(m);
    g.position.set(p.x + r.range(-0.6, 0.6), 0, p.z + r.range(-0.6, 0.6));
    g.position.y = world.height(g.position.x, g.position.z, p.y + 0.4);
    g.userData.live = true;
    scene.add(rigid(g));
    items.push({ g, k, n, t: 0, ttl });
    if (items.length > 14) items.shift().g.removeFromParent();
  }

  // ── патрульный с оружием: держит дистанцию, ходит боком, целится и стреляет ──
  function arm(f) {
    const k = f.o.riot ? 8 : 7;
    if (f.gun?.parent !== f.body) {
      f.gun?.removeFromParent();
      f.gun = model(k);
      f.body.add(f.gun);
      f.aimK = 0;
    }
    f.gun.visible = true;
    f.grip?.(true, true);
    return k;
  }
  const holster = (f) => {
      if (f.gun) f.gun.visible = false;
    },
    eyeF = V(),
    tgt = V();
  function aim(f, on, pit = 0, dt = 0.016) {
    const k = f.o.riot ? 8 : 7;
    f.aimK = clamp((f.aimK || 0) + (on ? dt * 6 : -dt * 4), 0, 1);
    f.kickK = Math.max(0, (f.kickK || 0) - dt * 9);
    holdGun(f.hold3, f.gun, k, f.aimK, pit + f.body.rotation.x, 0, f.kickK);
  }
  function sees(f, P) {
    const p = f.g.position;
    return Math.abs(p.y - P.y) < 12 && Math.hypot(p.x - P.x, p.z - P.z) < 60 &&
      world.ray(p.x, p.z, P.x, P.z, Math.max(p.y, P.y) + 1.45) > 0.985;
  }
  function shootAt(f, dt, D) { // темп и точность
    const k = f.o.riot ? 8 : 7, m = f.mood;
    m.fire = (m.fire ?? r.range(0.5, 1.1)) - dt;
    if (m.fire > 0) return;
    if (k === 8) {
      m.n = (m.n || 0) + 1;
      m.fire = m.n % 4 ? 0.11 : r.range(0.9, 1.7);
    } else m.fire = r.range(0.55, 1.05);
    const P = api.target(), p = f.g.position;
    eyeF.set(p.x + Math.sin(f.a) * 0.62, p.y + 1.38 * f.h, p.z + Math.cos(f.a) * 0.62);
    const hit = r() <
      (k === 8 ? 0.2 : 0.32) * clamp(1.3 - D / 42, 0.15, 1) * (P.speed > 3.4 ? 0.5 : 1) * (P.low > 0.5 ? 0.6 : 1) *
        (P.car ? 0.55 : 1);
    tgt.set(P.x, P.y + relief.at(P.x, P.z) - relief.at(p.x, p.z) + 1.15 - P.low * 0.5, P.z);
    d1.copy(tgt).sub(eyeF).normalize();
    if (!hit) {
      const s = 0.02 + 0.5 / Math.max(3, D);
      d1.x += r.range(-s, s) + Math.cos(f.a) * 0.4 / D * (r() < 0.5 ? -1 : 1);
      d1.y += r.range(-0.4, 1) * s;
      d1.z += r.range(-s, s) - Math.sin(f.a) * 0.4 / D;
      d1.normalize();
    }
    f.kickK = 1;
    const dir = d1.clone(), from = eyeF.clone();
    flash(from, k === 8 ? 0.62 : 0.45);
    audio.hit(GUN[k].snd, from);
    const h = cast(from, dir, 75, { folk: false, power: 0.5 }), L = Math.min(h.t, hit ? D : 75);
    streak(from, dir, L);
    if (hit && h.t > D - (P.car ? 3.2 : 0.8)) api.shot(k === 8 ? 6 : 9, dir.x, dir.z);
    else {
      if (h.kind === 'car') autos.api.hurt(h.o, 0.7);
      splash(h, dir);
      if (r() < 0.35 && D > 4) audio.hit('whiz', { x: P.x, y: P.y + 1, z: P.z });
    }
  }
  // true: ведём его сами, false: пусть бежит как обычно
  function fight(f, dt, t, step) {
    const m = f.mood, P = api.target(), p = f.g.position, D = Math.hypot(P.x - p.x, P.z - p.z);
    if (P.lying || !(f.o.riot || api.armed())) {
      holster(f);
      return false;
    }
    arm(f);
    if (!sees(f, P) || D > 46) {
      m.fire = r.range(0.4, 0.9);
      m.aimed = false;
      return false;
    }
    m.far ??= f.o.riot ? r.range(8, 17) : r.range(7, 14);
    m.turn = (m.turn ?? 0) - dt;
    if (m.turn <= 0) {
      m.turn = r.range(0.9, 2.4);
      m.dir = r() < 0.3 ? 0 : r() < 0.5 ? 1 : -1;
    }
    const a = Math.atan2(P.x - p.x, P.z - p.z), run = D > m.far + 7;
    let da = a - f.a;
    f.a += Math.atan2(Math.sin(da), Math.cos(da)) * Math.min(1, dt * 9);
    const u = D > m.far + 2 ? (run ? 4.6 : 2) : D < m.far - 3 ? -1.7 : 0,
      s = run ? 0 : (m.dir || 0) * 1.7,
      st = (f.stag = Math.max(0, (f.stag || 0) - dt)) > 0 ? 0.15 : 1;
    const moved = step(
      f,
      (Math.sin(f.a) * u + Math.cos(f.a) * s) * st,
      (Math.cos(f.a) * u - Math.sin(f.a) * s) * st,
      dt,
    );
    if (moved < 0.3 && (u || s)) m.turn = Math.min(m.turn, 0.15);
    aim(f, !run, clamp((P.y + 1.1 - p.y - 1.35) / Math.max(D, 2), -0.6, 0.6), dt);
    if (f.stag > 0) {
      f.g.rotation.x = -0.18;
      f.arms[1].rotation.x += 0.5;
    }
    if (!run && !f.stag) shootAt(f, dt, D);
    m.aimed = !run;
    return true;
  }
  return {
    geo,
    M,
    model,
    shape: (k) => geo[k] ||= GEO[k](),
    cast,
    streak,
    flash,
    splash,
    blood,
    wound,
    drop,
    items,
    fight,
    holster,
    sees,
    mark,
    shake: r,
    // выстрел другого игрока: звук, трассер и попал ли в меня
    remote(k, a, b, hits = 0, who = null, top = false) {
      const g = GUN[k] || GUN[7];
      d1.copy(b).sub(a);
      const L = d1.length();
      if (L < 0.1) return;
      const dir = d1.clone().divideScalar(L);
      flash(a, g.pel || g.back ? 0.95 : 0.5);
      audio.hit(g.snd, a);
      streak(a, dir, L);
      if (hits) api.shot(Math.min(130, g.dmg * 0.4 * hits), dir.x, dir.z, who || true, top);
    },
    update(dt, p, cam) {
      for (const o of tr.L) {
        if (o.m.visible) {
          o.t += dt;
          const s = Math.min(o.left, 130 * dt);
          o.left -= s;
          o.m.position.addScaledVector(o.v, s / 130);
          o.m.material.opacity = 0.75 * Math.max(0, 1 - o.t / 0.11);
          if (o.t > 0.11) o.m.visible = false;
        }
      }
      for (const o of fl.L) if (o.m.visible && (o.t += dt) > 0.045) o.m.visible = false;
      blood.update(dt, 0, life.folk);
      for (let i = items.length - 1; i >= 0; i--) {
        const o = items[i];
        o.t += dt;
        if (o.t > o.ttl) {
          o.g.removeFromParent();
          items.splice(i, 1);
          continue;
        }
        o.g.visible = o.t < o.ttl - 6 || Math.sin(o.t * 12) > 0;
        if (
          o.t > 0.7 && Math.hypot(o.g.position.x - p.x, o.g.position.z - p.z) < 1.15 &&
          Math.abs(o.g.position.y - p.y) < 1.4 && api.take(o.k, o.n)
        ) {
          o.g.removeFromParent();
          items.splice(i, 1);
        }
      }
    },
    clear() {
      for (const o of items.splice(0)) o.g.removeFromParent();
    },
  };
}
