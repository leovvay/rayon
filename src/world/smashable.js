import * as THREE from 'three';
import { relief } from './terrain.js';

// Лавки, урны, забор садика и низкие оградки: всё слито в большие сетки ради скорости,
// поэтому помним, какие вершины чьи. Сломали: прячем кусок и роняем вместо него настоящие обломки.
const C = 8, // клетка поиска, м
  KIND = { // tough: с какой скорости машина сносит, keep: сколько скорости остаётся, hp: сколько ударов держит
    bench: { tough: 3, keep: 0.86, hp: 3, snd: 'snap', R: 1.05, m: 0.5 },
    urn: { tough: 2.2, keep: 0.94, hp: 4, snd: 'thump', R: 0.3, m: 1.4 },
    fence: { tough: 5, keep: 0.76, hp: 9, snd: 'crash', R: 1.25, m: 2.2 },
    rail: { tough: 4, keep: 0.86, hp: 6, snd: 'crash', R: 1.45, m: 1.2 },
    low: { tough: 2.4, keep: 0.95, hp: 5, snd: 'clink', R: 1, m: 0.6 },
  };

// список частей, которые строитель мира кладёт в общие сетки
export function smashList(world) {
  const all = [];
  return {
    all,
    // arr: куда складывали, i0: с какого места, s0: сколько стен было до этого
    mark(kind, arr, i0, s0, o) {
      all.push({ kind, arr, i0, i1: arr.length, segs: world.segs.slice(s0), hp: KIND[kind].hp, ...o });
    },
    // детали одной вещи должны попасть в один кусок сетки: вся вещь идёт за своей первой деталью
    glue(arr) {
      const lead = new Int32Array(arr.length).fill(-1);
      for (const e of all) if (e.arr === arr) lead.fill(e.i0, e.i0, e.i1);
      return lead;
    },
    // кусок сетки готов: переводим номера частей в номера вершин. at: с какой вершины куска начинается деталь
    bake(arr, mesh, at) {
      for (const e of all) {
        if (e.arr !== arr || !(e.i0 < e.i1 ? at.has(e.i0) : !e.mesh)) continue;
        e.mesh = mesh;
        e.cuts = [];
        for (let i = e.i0; i < e.i1; i++) e.cuts.push(at.get(i));
        const last = e.i1 - 1;
        e.cuts.push(e.i0 < e.i1 ? at.get(last) + arr[last].attributes.position.count : 0);
      }
    },
    // все куски готовы: исходные детали больше не держим
    done(arr) {
      for (const e of all) if (e.arr === arr) delete e.arr;
    },
  };
}

export function makeSmash({ scene, world, list, loose, fx, api }) {
  const cells = new Map(), lost = [], V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const e of list) {
    if (!e.mesh) continue;
    const k = Math.floor(e.x / C) + ',' + Math.floor(e.z / C);
    (cells.get(k) || cells.set(k, []).get(k)).push(e);
  }
  const around = (x, z, R, f) => {
    for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) {
      for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) {
        for (const e of cells.get(i + ',' + j) || []) if (!e.gone) f(e);
      }
    }
  };
  const touch = (e, from, to) => {
    const A = e.mesh.geometry.attributes.position;
    A.addUpdateRange(from * 3, (to - from) * 3);
    A.needsUpdate = true;
  };
  // обломок: вершины частей a..b, повёрнутые в свои оси, чтобы коробка физики легла точно
  const piece = (e, a, b) => {
    const s = e.mesh.geometry.attributes,
      from = e.cuts[a],
      n = e.cuts[b] - from,
      g = new THREE.BufferGeometry(),
      cut = (q) => new THREE.BufferAttribute(q.array.slice(from * q.itemSize, (from + n) * q.itemSize), q.itemSize);
    for (const k in s) g.setAttribute(k, cut(s[k]));
    g.translate(-e.x, 0, -e.z).rotateY(-e.a);
    g.computeBoundingBox();
    const c = g.boundingBox.getCenter(V()), h = g.boundingBox.getSize(V()).multiplyScalar(0.5);
    g.translate(-c.x, -c.y, -c.z);
    const m = new THREE.Mesh(g, e.mesh.material);
    m.position.copy(c).applyAxisAngle(V(0, 1, 0), e.a).add(V(e.x, 0, e.z));
    m.rotation.y = e.a;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return { m, h: [Math.max(0.03, h.x), Math.max(0.03, h.y), Math.max(0.03, h.z)] };
  };
  // dx, dz: куда ударили, v: с какой силой (м/с)
  const smash = (e, dx, dz, v = 5) => {
    if (e.gone || (e.bench && api.taken?.(e))) return false; // под бабками лавку не ломаем
    const K = KIND[e.kind], n = e.cuts.length - 1, l = Math.hypot(dx, dz) || 1, A = e.mesh.geometry.attributes.position;
    dx /= l;
    dz /= l;
    e.gone = true;
    e.age = 0;
    const cuts = e.pieces || [[0, n]], from = e.cuts[0], to = e.cuts[n];
    for (const [a, b] of cuts) {
      const { m, h } = piece(e, a, b), P = m.position.clone(), M = K.m / Math.sqrt(cuts.length);
      const o = loose.add(m, { h, m: M, ttl: 150, snd: K.snd === 'snap' ? 'thump' : 'clink', mu: 0.55, e: 0.2 }),
        F = Math.min(9, v * 0.75) * M,
        r = () => Math.random() - 0.5;
      m.addEventListener('removed', () => m.geometry.dispose());
      loose.push(o, P.add(V(r() * 0.5, h[1] * 0.7, r() * 0.5)), dx * F + r() * M, F * 0.28 + M * 0.8, dz * F + r() * M);
    }
    e.save = A.array.slice(from * 3, to * 3);
    for (let i = from; i < to; i++) A.setXYZ(i, e.x, -60, e.z);
    touch(e, from, to);
    for (const s of e.segs) {
      s.gone = true;
      world.removeSeg(s);
    }
    if (e.c) world.removeCircle(e.c);
    if (e.bench) e.bench.gone = true;
    lost.push(e);
    api.broke?.(e, K.R);
    api.tell?.(0, e.x, e.z, dx, dz, Math.min(20, v));
    const at = { x: e.x, y: world.height(e.x, e.z, 1), z: e.z };
    api.sound(K.snd, at);
    if (e.kind === 'fence' || e.kind === 'rail') api.sound('clink', at);
    fx.burst(V(e.x, at.y + 0.5, e.z), e.kind === 'bench' ? 16 : 8, {
      color: e.kind === 'bench' ? '#a07a58' : '#6b6a66',
      vel: [dx * 1.5, 1.2, dz * 1.5],
      spread: [0.5, 0.2, 0.5],
      kick: 1.4,
      size: 0.04,
    });
    api.shadows();
    return true;
  };
  return {
    list,
    smash,
    // сломал другой игрок: ищем ту же вещь по месту
    take(x, z, dx, dz, v) {
      let best = null, d = 0.35;
      around(x, z, 1, (e) => {
        const l = Math.hypot(e.x - x, e.z - z);
        if (l < d) [best, d] = [e, l];
      });
      return !!best && smash(best, dx, dz, Math.max(2, v));
    },
    // машина: спереди и сзади по ходу; возвращает долю оставшейся скорости
    plow(o) {
      const v = Math.abs(o.v);
      if (v < 2) return 1;
      const s = Math.sin(o.a), c = Math.cos(o.a), D = o.S.f + 0.3 + v * 0.03, k = Math.sign(o.v);
      let keep = 1;
      around(o.pos.x, o.pos.z, 5, (e) => {
        const K = KIND[e.kind];
        if (v < K.tough || Math.abs((e.y || 0) - o.pos.y) > 1.6) return;
        // кусок длинный: меряем по трём точкам вдоль него
        const ux = Math.cos(e.a) * K.R * 0.8, uz = -Math.sin(e.a) * K.R * 0.8;
        const hit = [-1, 0, 1].some((q) => {
          const dx = e.x + ux * q - o.pos.x,
            dz = e.z + uz * q - o.pos.z,
            u = (dx * s + dz * c) * k,
            w = dz * s - dx * c;
          return u > 0 && u < (k > 0 ? D : -o.S.r + 0.3 + v * 0.03) && Math.abs(w) < o.S.W + 0.2;
        });
        if (!hit) return;
        if (smash(e, s * k, c * k, v)) keep *= K.keep;
      });
      return keep;
    },
    blast(c, R) {
      around(c.x, c.z, R, (e) => {
        const d = Math.hypot(e.x - c.x, e.z - c.z);
        if (d < R * (e.kind === 'fence' ? 0.5 : 0.65)) smash(e, e.x - c.x, e.z - c.z, 11 * (1 - d / R) + 2);
      });
    },
    // удар рукой, битой, ножом: расстояние, если во что-то попали
    hit(eye, dir, len, power) {
      let best = null;
      const l = Math.hypot(dir.x, dir.z), e0 = relief.at(eye.x, eye.z);
      around(eye.x, eye.z, len + 1.5, (e) => {
        // издалека (пуля) сразу отбрасываем всё, что не на линии огня
        const px = e.x - eye.x, pz = e.z - eye.z, up = relief.at(e.x, e.z) - e0;
        if (Math.abs(px * dir.z - pz * dir.x) > (l || 1) * 1.7 || px * dir.x + pz * dir.z < -1.7) return;
        const K = KIND[e.kind], c = Math.cos(e.a), s = Math.sin(e.a), top = e.top || 0.6;
        for (let d = 0.3; d < len; d += 0.12) {
          const x = eye.x + dir.x * d - e.x, z = eye.z + dir.z * d - e.z, y = eye.y + dir.y * d - (e.y || 0) - up;
          if (Math.abs(x * c - z * s) > K.R || Math.abs(x * s + z * c) > (e.kind === 'bench' ? 0.4 : 0.22)) continue;
          if (y > top + 0.12 || y < 0) continue;
          if (!best || d < best.d) best = { d, e, up };
          break;
        }
      });
      if (!best) return false;
      const e = best.e, at = V(eye.x + dir.x * best.d, eye.y + dir.y * best.d - best.up, eye.z + dir.z * best.d);
      e.hp -= power;
      if (e.hp <= 0) smash(e, dir.x / (l || 1), dir.z / (l || 1), 3.4);
      else {
        api.sound(e.kind === 'bench' ? 'thump' : 'clink', at);
        fx.burst(at, 5, { color: e.kind === 'bench' ? '#a07a58' : '#7a7a76', kick: 0.8, size: 0.02 });
      }
      return best.d;
    },
    // чинят, когда давно и далеко ушёл
    update(dt, p) {
      for (let i = lost.length - 1; i >= 0; i--) {
        const e = lost[i];
        if ((e.age += dt) < 260 || Math.hypot(e.x - p.x, e.z - p.z) < 170) continue;
        lost.splice(i, 1);
        const from = e.cuts[0], to = e.cuts.at(-1);
        e.mesh.geometry.attributes.position.array.set(e.save, from * 3);
        touch(e, from, to);
        e.save = null;
        e.gone = false;
        e.hp = KIND[e.kind].hp;
        for (const s of e.segs) {
          s.gone = false;
          world.segs.push(s);
        }
        if (e.c) world.circles.push(e.c);
        if (e.bench) e.bench.gone = false;
      }
    },
  };
}
