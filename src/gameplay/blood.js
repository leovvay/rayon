import { skinRay } from './skin-ray.js';
import * as THREE from 'three';
import { canvas, clamp, rng, tex } from '../core/utils.js';
import { cfg } from '../ui/settings.js';

// Кровь: брызги на стене за спиной, капли и лужи на земле, пятна на одежде.
// Все пятна мира лежат в одной сетке и рисуются одним вызовом: старые уступают место новым.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SPOT = 0, SPRAY = 1, DROP = 2, POOL = 3; // клетки картинки 2×2

function paint(r) {
  const C = 256, [c, g] = canvas(C * 2);
  const ink = (a) => (g.fillStyle = `rgba(${88 + r() * 34 | 0},${3 + r() * 4 | 0},${4 + r() * 3 | 0},${a})`);
  const dot = (x, y, s, a = 0.94) => {
    ink(a);
    g.beginPath();
    g.ellipse(x, y, s, s * r.range(0.75, 1.1), r() * 3, 0, 7);
    g.fill();
  };
  const cell = (i, f) => {
    g.save();
    g.beginPath();
    g.rect((i % 2) * C + 3, (i >> 1) * C + 3, C - 6, C - 6);
    g.clip();
    g.translate((i % 2) * C + C / 2, (i >> 1) * C + C / 2);
    f();
    g.restore();
  };
  // неровная лужица: круг с волной по краю
  const blob = (R, w, a) => {
    const n = 44, p = [r() * 6, r() * 6, r() * 6];
    ink(a);
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const t = (i / n) * 6.2832,
        l = R * (1 + w * (Math.sin(t * 3 + p[0]) + 0.6 * Math.sin(t * 5 + p[1]) + 0.35 * Math.sin(t * 9 + p[2])));
      g.lineTo(Math.cos(t) * l, Math.sin(t) * l);
    }
    g.fill();
  };
  cell(SPOT, () => {
    blob(34, 0.16, 0.95);
    for (let i = 0; i < 70; i++) {
      const a = r() * 6.283, l = 26 + r() ** 1.7 * 92, s = r.range(1, 8) * (1.15 - l / 125);
      dot(Math.cos(a) * l, Math.sin(a) * l, Math.max(0.8, s));
    }
  });
  // веер: летит вверх картинки, капли вытянуты по полёту
  cell(SPRAY, () => {
    for (let i = 0; i < 130; i++) {
      const l = r() ** 0.8 * 215, a = (r() - 0.5) * 0.95 * (0.35 + l / 260), s = r.range(0.8, 6.5) * (1.1 - l / 260);
      ink(0.93);
      g.save();
      g.translate(Math.sin(a) * l, 108 - Math.cos(a) * l);
      g.rotate(a);
      g.beginPath();
      g.ellipse(0, 0, Math.max(0.7, s * 0.6), Math.max(1.2, s * r.range(1.2, 3.2)), 0, 0, 7);
      g.fill();
      g.restore();
    }
  });
  cell(DROP, () => {
    blob(46, 0.07, 0.95);
    for (let i = 0; i < 16; i++) {
      const a = r() * 6.283, l = r.range(58, 105);
      dot(Math.cos(a) * l, Math.sin(a) * l, r.range(1.5, 6));
    }
  });
  cell(POOL, () => {
    blob(88, 0.07, 0.96);
    blob(70, 0.09, 0.6);
    blob(48, 0.12, 0.45);
  });
  return tex(c, { repeat: false });
}

// раны на теле: пуля, разрез, ожог с копотью, брызги. Клетки 2×2
export const SHOT = 0;
export const GASH = 1;
export const BURN = 2;
export const SPLAT = 3;
function sores(r) {
  const C = 128, [c, g] = canvas(C * 2);
  const cell = (i, f) => {
    g.save();
    g.beginPath();
    g.rect((i % 2) * C + 1, (i >> 1) * C + 1, C - 2, C - 2);
    g.clip();
    g.translate((i % 2) * C + C / 2, (i >> 1) * C + C / 2);
    f();
    g.restore();
  };
  const red = (a, k = 1) => `rgba(${(78 + r() * 34) * k | 0},${3 + r() * 5 | 0},${4 + r() * 4 | 0},${a})`;
  const blob = (x, y, rx, ry, col, w = 0.3) => {
    g.fillStyle = col;
    g.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.2832, l = 1 + (r() - 0.5) * w;
      g.lineTo(x + Math.cos(a) * rx * l, y + Math.sin(a) * ry * l);
    }
    g.fill();
  };
  const drops = (n, R) => {
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, l = R * r.range(0.6, 1.25), s = r.range(1, 4);
      blob(Math.cos(a) * l, Math.sin(a) * l, s, s, red(0.9));
    }
  };
  cell(SHOT, () => {
    blob(0, 4, 33, 38, red(0.75), 0.35);
    blob(0, 2, 22, 25, red(0.92), 0.3);
    drops(16, 42);
    blob(0, 0, 10, 10, 'rgba(150,40,34,1)', 0.35);
    blob(0, 0, 6.5, 6.5, 'rgba(8,2,2,1)', 0.25);
  });
  cell(GASH, () => {
    blob(0, 6, 55, 24, red(0.72), 0.4);
    drops(18, 46);
    blob(0, 0, 52, 9, 'rgba(168,58,48,1)', 0.25);
    blob(0, 0, 47, 5.5, 'rgba(52,4,5,1)', 0.3);
    for (let i = 0; i < 6; i++) blob(r.range(-36, 36), r.range(-1, 2), 4, 1.4, 'rgba(206,164,132,.85)');
  });
  cell(BURN, () => {
    for (let i = 0; i < 90; i++) {
      const a = r() * 6.28, l = r() ** 0.7 * 44, R = r.range(5, 16), x = Math.cos(a) * l, y = Math.sin(a) * l;
      const f = g.createRadialGradient(x, y, 0, x, y, R);
      f.addColorStop(0, 'rgba(13,10,9,.34)');
      f.addColorStop(1, 'rgba(13,10,9,0)');
      g.fillStyle = f;
      g.fillRect(x - R, y - R, R * 2, R * 2);
    }
    for (let i = 0; i < 9; i++) blob(r.range(-24, 24), r.range(-24, 24), r.range(3, 9), r.range(2, 6), red(0.85), 0.6);
  });
  cell(SPLAT, () => {
    blob(0, 0, 26, 30, red(0.85), 0.5);
    drops(34, 38);
  });
  return tex(c, { repeat: false });
}

export function makeBlood({ scene, world, relief, fx, cast, lite }) {
  const r = rng(4177), map = paint(r), N = lite ? 90 : 260, on = () => cfg.gore > 0;
  const geo = new THREE.PlaneGeometry(1, 1),
    kind = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aK', kind);
  const wet = (o) =>
    new THREE.MeshStandardMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      roughness: 0.32,
      metalness: 0,
      ...o,
    });
  const mat = wet();
  mat.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float aK;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n vMapUv = (uv + vec2(mod(aK, 2.), 1. - floor(aK * .5))) * .5;',
      );
  };
  const im = new THREE.InstancedMesh(geo, mat, N);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  im.userData.live = im.userData.air = true;
  im.renderOrder = 2;
  im.count = 0;
  im.visible = false;
  scene.add(im);

  const Z = V(0, 0, 1),
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    q2 = new THREE.Quaternion(),
    s3 = V(),
    n1 = V(),
    d1 = V(),
    u1 = V(),
    x1 = V();
  let next = 0;
  const grow = [], queue = [];
  const write = (o, s) => {
    im.setMatrixAt(o.i, m.compose(o.run ? u1.copy(o.p).setY(o.p.y - s * o.k * 0.18) : o.p, o.q, s3.set(s, s * o.k, 1)));
    im.instanceMatrix.needsUpdate = true;
  };
  // up: куда смотрит верх картинки (веер летит туда)
  function put(k, at, n, size, { up = null, long = 1, slow = 0, run = false } = {}) {
    const i = next++ % N, g = grow.findIndex((o) => o.i === i);
    if (g >= 0) grow.splice(g, 1);
    if (up && Math.abs(up.dot(n)) < 0.95) {
      x1.crossVectors(up, n).normalize();
      u1.crossVectors(n, x1);
      q.setFromRotationMatrix(m.makeBasis(x1, u1, n));
    } else q.setFromUnitVectors(Z, n).multiply(q2.setFromAxisAngle(Z, r() * 6.283));
    const o = {
      i,
      p: at.clone().addScaledVector(n, (Math.abs(n.y) < 0.3 ? 0.021 : 0.008) + (i % 9) * 0.0006),
      q: q.clone(),
      k: long,
      s: size,
      t: 0,
      slow,
      run,
    };
    kind.array[i] = k;
    kind.needsUpdate = true;
    im.count = Math.min(N, next);
    im.visible = on();
    write(o, slow ? size * 0.12 : size);
    if (slow) grow.push(o);
  }
  // на землю под точкой, с наклоном по склону
  function floor(k, x, y, z, size, o) {
    const h = world.height(x, z, y + 0.3);
    if (y - h > 5) return;
    const [gx, gz] = relief.grad(x, z);
    put(k, s3.set(x, h, z).clone(), n1.set(-gx, 1, -gz).normalize().clone(), size, o);
  }

  // пятна на одежде: лоскут чуть изогнут по телу и висит на ближайшей кости
  const rag = [0, 1, 2, 3].map((k) => {
      const q = new THREE.PlaneGeometry(1, 1, 5, 5), P = q.attributes.position, U = q.attributes.uv;
      for (let i = 0; i < P.count; i++) {
        P.setZ(i, -0.42 * (P.getX(i) ** 2 + P.getY(i) ** 2));
        U.setXY(i, (k % 2 + 0.01 + U.getX(i) * 0.98) / 2, 1 - ((k >> 1) + 1 - 0.01 - U.getY(i) * 0.98) / 2);
      }
      q.computeVertexNormals();
      return q;
    }),
    rags = [],
    RN = lite ? 26 : 110,
    ragM = wet({ map: sores(rng(611)), roughness: 0.5, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }),
    ray = new THREE.Raycaster();
  const seen = (o, top) => {
    for (; o && o !== top; o = o.parent) {
      if (o.scale.x < 0.01) return false; // отрублено
      // издалека вместо фигуры стоит лёгкая копия: раны всё равно вешаем на настоящую
      if (!o.visible && !o.parent?.children.some((q) => q.userData.far && q.visible)) return false;
    }
    return true;
  };
  function stain(f, at, dir, size, k = SHOT) {
    if (!f?.g || !f.body || (lite && rags.length > 0 && r() < 0.25)) return;
    ray.set(d1.copy(at).addScaledVector(dir, -0.7), n1.copy(dir).normalize());
    ray.far = 1.6;
    // только одежда и тело: подпись над игроком луч не понимает и роняет кадр
    const L = [], h = { distance: Infinity, point: V() };
    f.g.traverse((o) => {
      if (!o.isMesh || o.userData.far || o.userData.rag || o.userData.skin || !seen(o, f.g)) return;
      if (o.isSkinnedMesh) h.distance = Math.min(h.distance, skinRay(o, ray.ray, ray.far));
      else ray.intersectObject(o, false, L);
    });
    for (const q of L) if (q.face) h.distance = Math.min(h.distance, q.distance);
    if (h.distance === Infinity) return;
    ray.ray.at(h.distance, h.point);
    let to = f.body.scale.x > 0.01 ? f.body : f.g, best = 1e9;
    for (const b of [f.head, ...(f.arms || []), ...(f.el || []), ...(f.l || []), ...(f.kn || [])]) {
      if (!b || !seen(b, f.g)) continue;
      b.getWorldPosition(u1);
      const d = u1.distanceTo(h.point), lim = b === f.head ? 0.26 : 0.3;
      if (d < lim && d < best) {
        best = d;
        to = b;
      }
    }
    if (to === f.g) return; // держаться уже не на чем
    const e = new THREE.Mesh(rag[k], ragM);
    e.userData.rag = true;
    e.userData.live = true;
    e.renderOrder = 3;
    const n = n1.clone().negate(); // к стрелявшему: грань сетки на складках скачет
    e.position.copy(h.point).addScaledVector(n, 0.006);
    e.quaternion.setFromUnitVectors(Z, n).multiply(
      q2.setFromAxisAngle(Z, k === SHOT ? r.range(-0.5, 0.5) : r() * 6.283),
    );
    e.scale.setScalar(size);
    to.updateWorldMatrix(true, false);
    e.matrix.compose(e.position, e.quaternion, e.scale).premultiply(m.copy(to.matrixWorld).invert());
    e.matrix.decompose(e.position, e.quaternion, e.scale);
    to.add(e);
    e.updateMatrixWorld(true);
    rags.push({ e, f, t: 0, hp: f.hp !== undefined });
    if (rags.length > RN) rags.shift().e.removeFromParent();
  }

  let tick = 0, look = -1;
  const blood = {
    // попали: k сила (1 пуля, 0.4 кулак), wall: летит ли веер назад
    hit(at, dir, k = 1, { f = null, wall = true, size = 1, sore = k < 0.5 ? SPLAT : SHOT } = {}) {
      if (!on()) return;
      const M = cfg.gore > 1 ? 1.7 : 1, l = Math.hypot(dir.x, dir.z) || 1, dx = dir.x / l, dz = dir.z / l;
      fx.burst(at, Math.round((5 + 9 * k) * M), {
        color: '#5e0a0a',
        spread: [0.03, 0.04, 0.03],
        vel: [dx * 1.9 * k, 0.5 + 0.4 * k, dz * 1.9 * k],
        kick: 0.7 + 0.5 * k,
        size: 0.009 + 0.004 * k,
      });
      const g = Math.round((1 + 2 * k) * M);
      for (let i = 0; i < g; i++) {
        const u = r.range(0.1, 0.5 + 1.1 * k), w = r.range(-0.35, 0.35);
        floor(
          r() < 0.35 ? SPOT : DROP,
          at.x + dx * u - dz * w,
          at.y,
          at.z + dz * u + dx * w,
          r.range(0.07, 0.24) * size,
        );
      }
      if (wall) {
        d1.set(dx, r.range(-0.12, 0.05), dz).normalize();
        const h = cast(at, d1.clone(), 2.6 + k * 0.8, { folk: false, cars: false, power: 0 });
        if (h.kind === 'wall') {
          const a = 1 - h.t / 5;
          put(SPOT, h.at, h.n, r.range(0.75, 1.15) * a * M ** 0.5 * size);
          if (k > 0.8) {
            put(SPRAY, h.at.clone().add(u1.set(0, 0.12, 0)), h.n, r.range(0.85, 1.35) * a * size, {
              up: V(r.range(-0.4, 0.4), 1, r.range(-0.4, 0.4)).normalize(),
            });
          }
          // потёки вниз по стене
          for (let i = 0; i < (k > 0.8 ? 2 : 1); i++) {
            put(
              DROP,
              h.at.clone().add(u1.set(h.n.z * r.range(-0.07, 0.07), -0.02, h.n.x * r.range(-0.07, 0.07))),
              h.n,
              r.range(0.05, 0.1),
              {
                up: V(0, 1, 0),
                long: r.range(5, 11),
                slow: r.range(3, 7),
                run: true,
              },
            );
          }
        } else if (k > 0.8) {
          floor(SPRAY, at.x + dx * 1.1, at.y, at.z + dz * 1.1, r.range(0.7, 1.15) * size, {
            up: V(dx, 0, dz),
            long: 1.35,
          });
        }
      }
      if (f) stain(f, at, dir, r.range(0.2, 0.29) * (0.7 + 0.3 * Math.min(k, 1.6)) * M ** 0.4, sore);
    },
    stain: (...a) => on() && stain(...a),
    // толчок из раны вдоль d
    spurt(at, d, k = 1) {
      if (!on()) return;
      fx.burst(at, Math.round(7 * k) + 2, {
        color: '#6a0a0a',
        spread: [0.02, 0.02, 0.02],
        vel: [d.x * 2.4 * k, d.y * 2.4 * k + 0.4, d.z * 2.4 * k],
        kick: 0.35,
        size: 0.011,
      });
      floor(
        r() < 0.5 ? DROP : SPOT,
        at.x + d.x * 0.5 + r.range(-0.2, 0.2),
        at.y,
        at.z + d.z * 0.5 + r.range(-0.2, 0.2),
        r.range(0.1, 0.24),
      );
    },
    // капнуло под ноги
    drip(p, s = 1) {
      if (on()) floor(DROP, p.x + r.range(-0.12, 0.12), p.y + 0.3, p.z + r.range(-0.12, 0.12), r.range(0.05, 0.13) * s);
    },
    // лужа растекается под телом, когда оно улеглось
    pool(f, wait = 1.5, size = 1) {
      if (on()) queue.push({ f, t: wait, size });
    },
    update(dt, t, folk) {
      if (look !== cfg.gore) {
        look = cfg.gore;
        im.visible = on() && im.count > 0;
        for (const o of rags) o.e.visible = on();
      }
      if (!on()) return;
      for (let i = grow.length - 1; i >= 0; i--) {
        const o = grow[i];
        o.t += dt;
        const k = clamp(o.t / o.slow, 0, 1);
        write(o, o.s * (0.12 + 0.88 * (1 - (1 - k) ** 2.4)));
        if (k >= 1) grow.splice(i, 1);
      }
      for (let i = queue.length - 1; i >= 0; i--) {
        const o = queue[i];
        if ((o.t -= dt) > 0) continue;
        queue.splice(i, 1);
        const g = o.f.g?.position, p = o.f.down?.p?.[0] || g;
        if (!g || (!o.f.down && !o.f.pos)) continue;
        floor(POOL, p.x, g.y + 0.4, p.z, r.range(1, 1.45) * o.size * (cfg.gore > 1 ? 1.35 : 1), {
          slow: r.range(9, 15),
          long: r.range(0.75, 1),
        });
      }
      if ((tick -= dt) > 0) return;
      tick = 0.45;
      for (let i = rags.length - 1; i >= 0; i--) {
        const o = rags[i];
        o.t += 0.45;
        if (o.t < (o.f.dead ? 1200 : 150) && !(o.hp && o.f.hp === undefined)) continue;
        o.e.removeFromParent();
        rags.splice(i, 1);
      }
      // подстреленный, но живой оставляет дорожку
      for (const f of folk) {
        if (!(f.hp > 0) || f.hp >= f.max * 0.8 || f.down || f.gone || f.dead) continue;
        const p = f.g.position, a = (f.drip ||= { x: p.x, z: p.z });
        if (Math.hypot(p.x - a.x, p.z - a.z) < 0.8) continue;
        a.x = p.x;
        a.z = p.z;
        blood.drip(p);
      }
    },
    stat: () => ({ put: next, grow: grow.length, rags: rags.length, N }),
  };
  return blood;
}
