import * as THREE from 'three';
import { canvas, rng, tex } from '../core/utils.js';
import { rigid } from './terrain.js';

// Стёкла района: окна домов (во дворе и в городе), остановки, витрины. И дорожные знаки, которые можно снести.
// Окно не вырезаем: поверх него ложится картинка с дырой и трещинами. Остановка и витрина меняют вид целиком.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), HEAL = 260, FAR = 170;

function holeTex() {
  const n = 256, [c, g] = canvas(n * 2, n), r = rng(505);
  for (const o of [0, n]) {
    const cx = o + n / 2, cy = n / 2, K = 15, edge = [];
    g.save();
    g.beginPath();
    g.rect(o + 1, 1, n - 2, n - 2);
    g.clip();
    for (let i = 0; i < K; i++) {
      const a = ((i + r.range(-0.3, 0.3)) / K) * 6.283, l = n * (i % 2 ? r.range(0.13, 0.2) : r.range(0.25, 0.36));
      edge.push([Math.cos(a) * l, Math.sin(a) * l, a]);
    }
    // мутное стекло вокруг, дальше от дыры прозрачнее
    const q = g.createRadialGradient(cx, cy, n * 0.1, cx, cy, n * 0.5);
    q.addColorStop(0, 'rgba(190,205,210,.5)');
    q.addColorStop(1, 'rgba(190,205,210,0)');
    g.fillStyle = q;
    g.fillRect(o, 0, n, n);
    for (const [x, y, a] of edge) { // трещины от острых углов к раме
      for (let k = 0; k < 2; k++) {
        g.strokeStyle = `rgba(232,240,243,${r.range(0.5, 0.95)})`;
        g.lineWidth = r.range(0.8, 2.2);
        g.beginPath();
        let px = cx + x * 0.9, py = cy + y * 0.9, b = a + r.range(-0.3, 0.3);
        g.moveTo(px, py);
        for (let i = 0; i < 4; i++) {
          px += Math.cos(b) * n * 0.07;
          py += Math.sin(b) * n * 0.07;
          b += r.range(-0.35, 0.35);
          g.lineTo(px, py);
        }
        g.stroke();
      }
    }
    g.beginPath();
    edge.forEach(([x, y], i) => i ? g.lineTo(cx + x, cy + y) : g.moveTo(cx + x, cy + y));
    g.closePath();
    g.fillStyle = 'rgba(9,10,12,.97)';
    g.fill();
    g.strokeStyle = 'rgba(225,238,242,.95)';
    g.lineWidth = 2.4;
    g.stroke();
    g.restore();
  }
  return tex(c, { repeat: false });
}

export function makeGlass({ scene, world, details, panes, loose, fx, lite, api }) {
  const N = lite ? 60 : 140,
    pg = new THREE.PlaneGeometry(1, 1),
    kind = new THREE.InstancedBufferAttribute(new Float32Array(N), 1),
    mat = new THREE.MeshStandardMaterial({
      map: holeTex(),
      transparent: true,
      depthWrite: false,
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float aV;\n' + s.vertexShader.replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv = vec2((vMapUv.x + aV) * .5, vMapUv.y);',
    );
  };
  mat.customProgramCacheKey = () => 'brokenpane';
  pg.setAttribute('aV', kind);
  const im = new THREE.InstancedMesh(pg, mat, N), o = rigid(new THREE.Object3D()), Z = V(0, 0, 1), r = rng(31);
  im.count = 0;
  im.frustumCulled = false;
  im.userData.live = true;
  im.renderOrder = 1;
  scene.add(im);
  const holes = [], lost = [], dirM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  let next = 0, quiet = 0;
  const ring = (at, big, n) => {
    fx.burst(at, big ? 60 : 16, {
      color: '#b9cdd2',
      spread: big ? [1.1, 0.7, 1.1] : [0.22, 0.25, 0.22],
      vel: [n.x * 1.3, 0.3, n.z * 1.3],
      kick: big ? 1.9 : 1.3,
      size: big ? 0.05 : 0.035,
    });
    const t = performance.now();
    if (t - quiet > 60) api.sound('glass', at);
    quiet = t;
  };
  // дыра в окне: win {x0, x1, y0, y1} границы стекла вдоль стены, x и y куда пришлось
  function pane(at, n, w, out = 0) {
    const lx = w.x1 - w.x0, ly = w.y1 - w.y0;
    if (lx < 0.25 || ly < 0.25) return false;
    const s = Math.min(lx, ly, 1.15) * r.range(0.86, 1);
    for (const h of holes) if (h.p.distanceToSquared(at) < 0.9) return true; // сюда уже попали: стекла тут нет
    const x = Math.min(w.x1 - s / 2, Math.max(w.x0 + s / 2, w.x)),
      y = Math.min(w.y1 - s / 2, Math.max(w.y0 + s / 2, w.y));
    // вдоль стены: смещаем точку удара так, чтобы дыра осталась внутри рамы
    o.position.copy(at).add(V(w.ux * (x - w.x), y - w.y, w.uz * (x - w.x))).addScaledVector(n, 0.02 + out);
    o.quaternion.setFromUnitVectors(Z, n);
    o.scale.setScalar(s);
    o.updateMatrix();
    im.setMatrixAt(next, o.matrix);
    kind.array[next] = r() < 0.5 ? 0 : 1;
    kind.needsUpdate = true;
    holes[next] = { p: at.clone() };
    next = (next + 1) % N;
    im.count = Math.max(im.count, holes.length);
    im.instanceMatrix.needsUpdate = true;
    ring(at.clone().addScaledVector(n, 0.08 + out), false, n);
    api.tell?.(6, at.x, at.z, n.x, n.z, at.y);
    return true;
  }
  // окно дома: по стене знаем, где у неё стекло
  function house(h) {
    const s = h.o, n = h.n, at = h.at;
    if (s?.win) { // город: окна нарисованы сеткой
      const [u0, u1, fh, lv, st] = s.win, dx = s.bx - s.ax, dz = s.bz - s.az, L = Math.hypot(dx, dz) || 1;
      const ux = dx / L, uz = dz / L, x = (at.x - s.ax) * ux + (at.z - s.az) * uz, k = (u1 - u0) / L;
      const u = u0 + x * k, i = Math.floor(u), f = Math.floor(at.y / fh), fu = u - i, fv = at.y / fh - f;
      if (f < 0 || f >= lv || fu < 0.16 || fu > 0.84 || fv < 0.2 || fv > 0.84) return false;
      if (!f && st !== 3 && st < 5 && ((i % 4) + 4) % 4 === (st < 2 ? 2 : 3)) return false; // это дверь подъезда
      return pane(at, n, {
        x,
        y: at.y,
        x0: Math.max(0, (i + 0.18 - u0) / k),
        x1: Math.min(L, (i + 0.82 - u0) / k),
        y0: (f + 0.26) * fh,
        y1: (f + 0.82) * fh,
        ux,
        uz,
      });
    }
    for (const w of panes) {
      const dx = at.x - w.a[0], dz = at.z - w.a[1], x = dx * w.ux + dz * w.uz;
      if (x < 0 || x > w.L || Math.abs(dz * w.ux - dx * w.uz) > 0.4) continue;
      const y = at.y - w.base, f = Math.floor(y / w.fh);
      if (f < 0 || f >= w.floors) continue;
      const q = w.bays.find((b) => x >= b.s && x < b.s + b.w);
      if (!q || (q.k === 'stair' && !f)) return false;
      const fy = y - f * w.fh, fx1 = (x - q.s) / q.sc;
      for (const e of q.o) {
        if (fx1 < e[0] || fx1 > e[2] || fy < e[1] || fy > e[3]) continue;
        return pane(at, n, {
          x,
          y: at.y,
          x0: q.s + e[0] * q.sc,
          x1: q.s + e[2] * q.sc,
          y0: w.base + f * w.fh + e[1],
          y1: w.base + f * w.fh + e[3],
          ux: w.ux,
          uz: w.uz,
        }, q.k === 'log' ? w.log : w.flat ? 0 : -0.1);
      }
    }
    return false;
  }
  // остановка или витрина: стекло высыпается целиком
  function shatter(e) {
    const [x, y, z] = e.at, [nx, nz] = e.n;
    details.turn(e, e.kind + 'x');
    if (e.kind === 'stop') {
      e.segs = world.segs.filter((s) => s.stop && Math.hypot(s.x - x, s.z - z) < 3.6);
      for (const s of e.segs) {
        s.y1 = -4; // рама осталась, но сквозь неё пройдёшь
        s.cam = false;
      }
    }
    if (e.kind === 'metro') {
      e.segs = world.segs.filter((s) => s.metro && Math.hypot(s.x - x, s.z - z) < 5);
      for (const s of e.segs) s.y1 = 1.1; // гранит остался
      for (const [u, d] of [[-2.4, -2], [-2.4, 1.5], [2.4, -2], [2.4, 1.5], [0, -3.95]]) {
        ring(V(x + nz * u + nx * d, y + 1.9, z - nx * u + nz * d), true, { x: nx, z: nz });
      }
    }
    for (const u of e.kind === 'metro' ? [] : [-1.9, 0, 1.9]) {
      const d = e.kind === 'stop' ? -0.85 : 0.2;
      ring(V(x + nz * u + nx * d, y + 1.4, z - nx * u + nz * d), true, { x: nx, z: nz });
    }
    e.age = 0;
    lost.push(e);
    api.tell?.(1, x, z);
    return true;
  }
  const local = (e, p) => {
    const dx = p.x - e.at[0], dz = p.z - e.at[2];
    return [dx * e.n[1] - dz * e.n[0], p.y - e.at[1], dx * e.n[0] + dz * e.n[1]];
  };
  const inGlass = (e, p, k = 0) => {
    const [u, y, v] = local(e, p);
    if (e.kind === 'metro') {
      return y > 1.1 - k && y < 2.65 + k &&
        ((Math.abs(Math.abs(u) - 2.4) < 0.3 + k && v > -4 - k && v < 3.4 + k) ||
          (Math.abs(v + 3.95) < 0.3 + k && Math.abs(u) < 2.4 + k));
    }
    return e.kind === 'shop'
      ? Math.abs(u) < 2.75 + k && y > 0.35 - k && y < 2.42 + k && Math.abs(v) < 0.5 + k
      : e.kind === 'stop' && y > 0.45 - k && y < 2.35 + k &&
        ((Math.abs(v + 0.85) < 0.3 + k && Math.abs(u) < 3 + k) ||
          (Math.abs(Math.abs(u) - 3) < 0.3 + k && v > -0.9 - k && v < 0.6 + k));
  };
  // знак или столбик остановки: летит от удара и лежит
  function knock(e, dx, dz, v) {
    const l = Math.hypot(dx, dz) || 1, g = details.geo(e.kind).clone(), m = new THREE.Mesh(g, dirM), M = 0.8;
    details.turn(e, null);
    if (e.kind === 'signal') { // сбитый светофор погас
      const a = g.attributes.color;
      for (let i = 0; i < a.count; i++) if (Math.max(a.getX(i), a.getY(i)) > 5) a.setXYZ(i, 0.05, 0.05, 0.05);
    }
    g.translate(0, -1.5, 0);
    m.position.set(e.at[0], e.at[1] + 1.52, e.at[2]);
    m.rotation.y = Math.atan2(e.n[0], e.n[1]);
    m.castShadow = true;
    scene.add(m);
    m.addEventListener('removed', () => g.dispose());
    const b = loose.add(m, { h: [0.3, 1.5, 0.05], m: M, ttl: 200, snd: 'clink', mu: 0.6, e: 0.2 }),
      F = Math.min(8, v * 0.7) * M;
    loose.push(b, V(e.at[0], e.at[1] + 0.5, e.at[2]), (dx / l) * F, F * 0.22 + 0.5, (dz / l) * F);
    for (const c of world.circles) {
      if (Math.abs(c[0] - e.at[0]) > 0.02 || Math.abs(c[1] - e.at[2]) > 0.02 || c.loose) continue;
      c.off = true;
      e.c = c;
      world.removeCircle(c);
      break;
    }
    api.sound('clink', m.position);
    api.sound('crash', m.position, 3);
    api.tell?.(1, e.at[0], e.at[2], dx, dz, Math.min(20, v));
    e.age = 0;
    lost.push(e);
  }
  const post = (e) => e.kind === 'sign' || e.kind === 'pole' || e.kind === 'signal';
  return {
    // сломал другой игрок: остановка, витрина, метро или знак
    take(x, z, dx, dz, v) {
      let best = null, d = 0.35;
      details.near(x, z, 1, (e) => {
        const l = Math.hypot(e.at[0] - x, e.at[2] - z);
        if (l < d && !e.kind.endsWith('x')) [best, d] = [e, l];
      });
      if (!best) return false;
      if (post(best)) knock(best, dx, dz, Math.max(3, v));
      else shatter(best);
      return true;
    },
    // дыра в окне от другого игрока: сами находим эту стену коротким лучом
    window(x, z, nx, nz, y, cast) {
      const n = V(nx, 0, nz),
        h = cast(V(x, y, z).addScaledVector(n, 0.8), n.clone().negate(), 1.6, { folk: false, cars: false });
      return h.kind === 'wall' && !h.o?.room && house(h);
    },
    // пуля пришла в стену: true, если там было стекло
    shot(h) {
      if (h.kind !== 'wall' || h.o?.room) return false;
      let hit = false;
      details.near(h.at.x, h.at.z, 6, (e) => {
        if (!hit && inGlass(e, h.at)) hit = shatter(e);
      });
      return hit || house(h);
    },
    // бита, кулак: дотянулся до стекла
    hit(eye, dir, len, power) {
      if (power < 0.6) return false;
      let hit = false;
      details.near(eye.x, eye.z, 6, (e) => {
        for (let d = 0.3; d < len && !hit; d += 0.15) {
          if (inGlass(e, V(eye.x + dir.x * d, eye.y + dir.y * d, eye.z + dir.z * d))) hit = shatter(e);
        }
      });
      return hit;
    },
    plow(q) {
      const v = Math.abs(q.v);
      if (v < 2.5) return 1;
      const k = Math.sign(q.v),
        s = Math.sin(q.a) * k,
        c = Math.cos(q.a) * k,
        D = (k > 0 ? q.S.f : -q.S.r) + 0.3 + v * 0.03;
      let keep = 1;
      details.near(q.pos.x, q.pos.z, 9, (e) => {
        if (post(e)) {
          const dx = e.at[0] - q.pos.x, dz = e.at[2] - q.pos.z, u = dx * s + dz * c;
          if (u < 0 || u > D || Math.abs(dz * s - dx * c) > q.S.W + 0.15) return;
          knock(e, s, c, v);
          keep *= 0.93;
        } else if (v > 4) {
          for (const w of [-q.S.W, 0, q.S.W]) {
            const p = V(q.pos.x + s * D + c * w, e.at[1] + 1.2, q.pos.z + c * D - s * w);
            if (!inGlass(e, p, 0.25)) continue;
            shatter(e);
            keep *= 0.8;
            break;
          }
        }
      });
      return keep;
    },
    // взрыв: всё ближнее стекло и знаки, а окна домов ловят осколки
    blast(c, R, cast) {
      details.near(c.x, c.z, R * 1.5, (e) => {
        const dx = e.at[0] - c.x, dz = e.at[2] - c.z, d = Math.hypot(dx, dz);
        if (!post(e)) {
          if (!e.kind.endsWith('x')) shatter(e);
        } else if (d < R * 0.75) knock(e, dx, dz, 12 * (1 - d / R));
      });
      const a = V(c.x, c.y + 0.8, c.z);
      for (let i = 0; i < 18; i++) {
        const g = (i / 18) * 6.283 + r() * 0.3, y = r.range(0.05, 0.75);
        const h = cast(a, V(Math.cos(g), y, Math.sin(g)).normalize(), R * 2, { folk: false, cars: false });
        if (h.kind === 'wall' && !h.o?.room) house(h);
      }
    },
    // чинят, когда давно и далеко ушёл
    update(dt, p) {
      for (let i = lost.length - 1; i >= 0; i--) {
        const e = lost[i];
        if ((e.age += dt) < HEAL || Math.hypot(e.at[0] - p.x, e.at[2] - p.z) < FAR) continue;
        lost.splice(i, 1);
        details.turn(e, e.kind);
        for (const s of e.segs || []) {
          s.y1 = s.metro ? 3 : 2.7;
          s.cam = true;
        }
        if (e.c) e.c.off = false;
      }
    },
    get count() {
      return [holes.length, lost.length];
    },
  };
}
