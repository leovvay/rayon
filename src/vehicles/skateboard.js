// Скейты и рампа. Своя доска всегда с собой: олли с зарядом, флипы, шовиты, грайнды по любым граням
// (их собирает grind.js), прыжки через лестницы, пауэрслайд, очки и рекорд на всех.
// p.y везде считается от земли, поэтому в полёте прибавляем разницу рельефа.
import * as THREE from 'three';
import { box, clamp, merge, paint, rod } from '../core/utils.js';
import { rigid } from '../world/terrain.js';
import { makeEdges } from './grind.js';

export const SPOT = { x: -110, z: 236, hu: 17.6, hv: 6 };
const HH = 1.45,
  RR = 2.1,
  TT = Math.sqrt(RR * RR - (RR - HH) ** 2),
  LIP = 14.6,
  DECK = 16.2,
  WV = 4.4,
  BASE = 0.07,
  F = { a: -3.6, b: -1.4, c: 1.4, d: 3.6, v0: -3.4, v1: -0.2, h: 0.62 },
  RAIL = { v: 2.4, u: 2.7, y: 0.4 },
  G0 = 10;
export const PARK = {
  X: SPOT.x,
  Z: SPOT.z,
  LIP,
  FLAT: LIP - TT,
  HH,
  BASE,
  RAIL: { u: RAIL.u, y: RAIL.y + BASE + 0.03 },
  BOX: F,
};
// высота фигур над плитой, null за её краем
export function rampAt(x, z) {
  const u = x - SPOT.x, v = z - SPOT.z, au = Math.abs(u);
  if (au > SPOT.hu || Math.abs(v) > SPOT.hv) return null;
  if (au > LIP - TT && Math.abs(v) < WV) {
    if (au >= DECK) return 0;
    if (au >= LIP) return HH;
    const k = au - (LIP - TT);
    return RR - Math.sqrt(RR * RR - k * k);
  }
  if (v > F.v0 && v < F.v1 && u > F.a && u < F.d) {
    return F.h * Math.min(1, (u - F.a) / (F.b - F.a), (F.d - u) / (F.d - F.c));
  }
  return 0;
}
const top = (x, z) => {
  const h = rampAt(x, z);
  return h === null ? null : h + BASE;
};
export const padRing = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((
  [a, b],
) => [SPOT.x + a * SPOT.hu, SPOT.z + b * SPOT.hv]);

function buildSpot(scene, world) {
  const L = [],
    S = [],
    at = (g) => g.translate(SPOT.x, 0, SPOT.z),
    ply = '#8a6f4c',
    ply2 = '#775d3e',
    steel = '#8b9093';
  const slab = new THREE.BoxGeometry(SPOT.hu * 2, 0.5, SPOT.hv * 2, 36, 1, 12).translate(0, BASE - 0.25, 0);
  S.push(paint(slab, '#7d7d7a'));
  // лента поверхности: профиль [u, y] на ширину v0..v1
  const strip = (P, v0, v1, col, n = 6) => {
    const V = [], I = [];
    for (let j = 0; j <= n; j++) for (const [u, y] of P) V.push(u, y + BASE, v0 + ((v1 - v0) * j) / n);
    const m = P.length;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < m - 1; i++) {
        const a = j * m + i, b = a + 1, c = a + m, d = c + 1;
        if (P[0][0] < P.at(-1)[0]) I.push(a, c, b, b, c, d);
        else I.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((V.length / 3) * 2), 2));
    g.setIndex(I);
    g.computeVertexNormals();
    return paint(g, col);
  };
  const side = (P, v, col) => {
    const s = new THREE.Shape();
    P.forEach(([u, y], i) => (i ? s.lineTo(u, y + BASE) : s.moveTo(u, y + BASE)));
    const g = new THREE.ShapeGeometry(s);
    g.translate(0, 0, v);
    const g2 = g.clone(), I = g2.index.array;
    for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]];
    g2.attributes.normal.array.forEach((q, i, a) => {
      a[i] = -q;
    });
    return [paint(g, col), paint(g2, col)];
  };
  for (const k of [-1, 1]) {
    const P = [];
    for (let i = 0; i <= 14; i++) {
      const q = (TT * i) / 14;
      P.push([k * (LIP - TT + q), RR - Math.sqrt(RR * RR - q * q)]);
    }
    L.push(
      strip(P, -WV, WV, ply),
      strip([[k * LIP, HH], [k * DECK, HH]], -WV, WV, ply2),
      strip([[k * DECK, HH], [k * (DECK + 0.001), 0]], -WV, WV, ply2),
    );
    const out = [...P, [k * DECK, HH], [k * DECK, 0]];
    for (const v of [-WV, WV]) L.push(...side(out, v, '#5f4c35'));
    S.push(rod([k * LIP, HH + BASE, -WV], [k * LIP, HH + BASE, WV], 0.03, steel));
    for (const v of [-WV, -WV / 3, WV / 3, WV]) {
      S.push(rod([k * (DECK - 0.05), HH, v], [k * (DECK - 0.05), HH + 1.05, v], 0.024, steel));
    }
    for (const y of [0.55, 1.02]) {
      S.push(rod([k * (DECK - 0.05), HH + BASE + y, -WV], [k * (DECK - 0.05), HH + BASE + y, WV], 0.022, steel));
    }
    for (let j = 1; j < 4; j++) {
      const v = -WV + (WV * 2 * j) / 4;
      for (let i = 0; i < 14; i++) {
        L.push(
          rod(
            [P[i][0], P[i][1] + BASE + 0.001, v],
            [P[i + 1][0], P[i + 1][1] + BASE + 0.001, v],
            0.004,
            '#4a3a27',
            0.004,
            4,
          ),
        );
      }
    }
    world.seg([SPOT.x + k * DECK, SPOT.z - WV], [SPOT.x + k * DECK, SPOT.z + WV], -5, HH + 1.1, false);
    for (const v of [-WV, WV]) {
      world.seg([SPOT.x + k * (LIP - 0.9), SPOT.z + v], [SPOT.x + k * DECK, SPOT.z + v], -5, HH - 0.3, false);
    }
  }
  const B = [[F.a, 0], [F.b, F.h], [F.c, F.h], [F.d, 0]];
  for (let i = 0; i < 3; i++) L.push(strip([B[i], B[i + 1]], F.v0, F.v1, i === 1 ? ply2 : ply, 3));
  for (const v of [F.v0, F.v1]) {
    L.push(...side(B, v, '#5f4c35'));
    S.push(rod([F.b, F.h + BASE, v], [F.c, F.h + BASE, v], 0.022, steel));
  }
  S.push(rod([-RAIL.u, RAIL.y + BASE, RAIL.v], [RAIL.u, RAIL.y + BASE, RAIL.v], 0.03, '#a33327'));
  for (const u of [-RAIL.u + 0.2, 0, RAIL.u - 0.2]) {
    S.push(
      rod([u, BASE, RAIL.v], [u, RAIL.y + BASE, RAIL.v], 0.022, '#a33327'),
      box(0.2, 0.012, 0.2, u, BASE + 0.006, RAIL.v, '#6d2a22'),
    );
  }
  // лавка для зрителей
  for (const v of [5.55, 5.72, 5.89]) S.push(box(2.2, 0.035, 0.13, -8, 0.5, v - 0.15, '#5a4630'));
  for (const u of [-8.9, -7.1]) S.push(box(0.09, 0.42, 0.45, u, 0.28, 5.57, '#6f706d'));
  world.obb(SPOT.x - 8, SPOT.z + 5.57, 1.1, 0.24, 0, 0.5);
  // чужие фигуры на фанере: просто цветные пятна и полосы
  const clean = (g) => {
    const q = g.index ? g.toNonIndexed() : g;
    for (const n of Object.keys(q.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(n)) q.deleteAttribute(n);
    }
    return q;
  };
  const wood = new THREE.Mesh(
      at(merge(L.map(clean))),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }),
    ),
    hard = new THREE.Mesh(
      at(merge(S.map(clean))),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.08 }),
    );
  for (const m of [wood, hard]) {
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
}

const COL = ['#b23a2c', '#1f1f22', '#3f6f8f', '#c7a53a', '#4e7a48', '#7b4b86', '#c9c4b6'];
function deckMesh(i) {
  const L = [],
    c = COL[i % COL.length],
    g = box(0.205, 0.016, 0.56, 0, 0, 0, '#161617'),
    under = box(0.2, 0.004, 0.555, 0, -0.011, 0, c);
  L.push(g, under);
  for (const k of [-1, 1]) {
    const n = new THREE.CylinderGeometry(0.1025, 0.1025, 0.016, 14, 1, false, 0, Math.PI).rotateY(-Math.PI / 2)
        .translate(0, 0, 0.07),
      q = box(0.205, 0.016, 0.075, 0, 0, 0.0355, '#161617');
    const u = new THREE.CylinderGeometry(0.1, 0.1, 0.004, 14, 1, false, 0, Math.PI).rotateY(-Math.PI / 2).translate(
      0,
      -0.011,
      0.07,
    );
    for (const [m, col] of [[paint(n, '#161617')], [q], [paint(u, c)]]) {
      m.rotateX(-0.36).translate(0, 0, 0.278);
      if (k < 0) m.rotateY(Math.PI);
      L.push(m);
    }
    L.push(
      box(0.05, 0.035, 0.05, 0, -0.026, k * 0.205, '#9a9da0'),
      rod([-0.085, -0.042, k * 0.205], [0.085, -0.042, k * 0.205], 0.009, '#9a9da0'),
    );
    for (const s of [-1, 1]) {
      L.push(
        paint(
          new THREE.CylinderGeometry(0.027, 0.027, 0.034, 14).rotateZ(Math.PI / 2).translate(
            s * 0.088,
            -0.042,
            k * 0.205,
          ),
          '#ddd8c8',
        ),
      );
    }
  }
  return merge(L.map((q) => {
    const m = q.index ? q.toNonIndexed() : q;
    for (const n of Object.keys(m.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(n)) m.deleteAttribute(n);
    }
    return m;
  }));
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), dummy = () => ({ rotation: { x: 0, y: 0, z: 0 } });
const GRIP = 0.8, // насколько резко должен уйти склон, чтобы доска оторвалась
  FLIP = 0.42;

export function makeSkate({ scene, world, G, relief, places }) {
  buildSpot(scene, world);
  const old = world.height.bind(world);
  world.height = (x, z, y) => {
    const h = old(x, z, y), e = top(x, z);
    return e === null ? h : e <= y + 0.75 || y === undefined ? Math.max(h, e) : Math.max(h, BASE);
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), api = {}, best = { n: '', p: 0 };
  const X = SPOT.x, Z = SPOT.z, y0 = BASE;
  const edges = makeEdges(world, [
    [X - RAIL.u, Z + RAIL.v, RAIL.y + y0 + 0.03, X + RAIL.u, Z + RAIL.v, RAIL.y + y0 + 0.03, true],
    [X + F.b, Z + F.v0, F.h + y0, X + F.c, Z + F.v0, F.h + y0, true],
    [X + F.b, Z + F.v1, F.h + y0, X + F.c, Z + F.v1, F.h + y0, true],
  ]);
  const S = { api, best, top, boards: [], edges };
  const slope = (x, z, a, y) => {
    const e = 0.07, sx = Math.sin(a) * e, sz = Math.cos(a) * e, p = top(x + sx, z + sz), q = top(x - sx, z - sz);
    if (p !== null && q !== null) return clamp((p - q) / (2 * e), -3.2, 3.2);
    const g = world.grad(x, z);
    return clamp((g[0] * sx + g[1] * sz) / e, -0.8, 0.8);
  };
  const lay = (x, z) => relief.at(x, z);
  const hard = (x, z) => top(x, z) !== null || G.roadAt(x, z) > 0.3 || G.walkAt(x, z) > 0.35 || onSteps(x, z) !== null;
  // лестница под доской или null
  const onSteps = (x, z) => {
    for (const f of relief.flights) {
      if (Math.abs(x - f.x) + Math.abs(z - f.z) > f.l + 4) continue;
      const dx = f.b[0] - f.a[0], dz = f.b[1] - f.a[1], L = Math.hypot(dx, dz) || 1;
      const s = ((x - f.a[0]) * dx + (z - f.a[1]) * dz) / L, n = Math.abs((x - f.a[0]) * dz - (z - f.a[1]) * dx) / L;
      if (s > 0 && s < L && n < 2.2) return f;
    }
    return null;
  };
  const make = (i, x, z, a) => {
    const g = new THREE.Group(), d = new THREE.Mesh(deckMesh(i), mat);
    d.castShadow = true;
    d.position.y = 0.069;
    d.rotation.order = 'YXZ';
    g.add(d);
    g.rotation.order = 'YXZ';
    scene.add(rigid(g));
    const o = {
      kind: 'board',
      K: { seat: 0.1, back: 0, name: 'на скейт' },
      g,
      d,
      f: dummy(),
      fw: dummy(),
      rw: dummy(),
      R: 0.03,
      a,
      h: a,
      off: 0,
      v: 0,
      st: 0,
      pitch: 0,
      up: 0,
      push: 0,
      cam: 0,
      load: 0,
      bal: 0,
      lean: 0,
      air: false,
      vy: 0,
      vx: 0,
      vz: 0,
      ky: 0,
      fl: 0,
      shuv: 0,
      grind: null,
      by: null,
    };
    // st передаётся по сети: до 1 это наклон, дальше доля кикфлипа
    o.pose = (x, y, z, a, st) => {
      const gr = o.grind, hh = world.height(x, z, y);
      o.up = gr ? 0 : Math.max(0, y - hh);
      const want = gr
        ? gr.pitch
        : o.up > 0.12
        ? (o.load > 0 ? 0 : clamp(o.vy * 0.05, -0.16, 0.2))
        : Math.atan(slope(x, z, a, y));
      o.pitch += (want - o.pitch) * (o.up > 0.12 ? 0.14 : 0.45);
      g.position.set(x, y, z);
      const F1 = st > 1.02 ? (st - 1.02) / 0.95 : 0;
      g.rotation.set(-o.pitch - (o.pop || 0), a, F1 ? 0 : gr ? gr.roll + o.bal * 0.3 : -clamp(st, -1, 1) * 0.12);
      d.rotation.z = F1 * Math.PI * 2 * (o.heel ? -1 : 1);
      d.rotation.y = o.shuv ? o.shuv * o.shuvN : 0;
      d.position.y = 0.069 + Math.sin(Math.max(F1, o.shuv ? o.shuv / Math.PI : 0) * Math.PI) * 0.12;
    };
    o.drop = () => {
      const p = g.position;
      api.meter?.(null);
      api.roll?.(0, true);
      Object.assign(o, {
        v: 0,
        air: false,
        push: 0,
        pitch: 0,
        st: 0,
        load: 0,
        bal: 0,
        grind: null,
        fl: 0,
        shuv: 0,
        pop: 0,
      });
      const y = world.height(p.x, p.z, p.y);
      for (let i = 0; i < 12; i++) o.pose(p.x, y, p.z, o.a, 0);
    };
    o.start = () => {
      Object.assign(o, {
        h: o.a,
        off: 0,
        v: 0,
        vy: 0,
        ky: 0,
        air: false,
        fl: 0,
        shuv: 0,
        load: 0,
        coy: 0,
        ps: 0,
        bal: 0,
        grind: null,
        loose: null,
        cam: 0,
        was: true,
        at: performance.now(),
      });
      reset(o);
    };
    o.drive = (...q) => drive(o, ...q);
    g.position.set(x, world.height(x, z, 2), z);
    return o;
  };
  const reset = (o) => {
    o.spin = 0;
    o.flips = 0;
    o.shuvs = 0;
    o.grab = 0;
    o.slid = 0;
    o.names = [];
    o.peak = 0;
    o.gap = null;
    o.y0 = null;
  };
  S.boards = places.map(([x, z, a], i) => {
    const o = make(i, x, z, a);
    reset(o);
    o.drop();
    return o;
  });
  // своя доска: всегда в рюкзаке. у чужих игроков такая же своя
  const spare = (i) => {
    const o = make(i, 0, 0, 0);
    reset(o);
    o.g.visible = false;
    return o;
  };
  const mine = S.mine = spare(0);
  mine.own = true;
  S.deck = () => spare(1 + Math.floor(Math.random() * 6));
  S.toggle = (p, face, v, air, vy) => {
    if (api.riding() === mine) {
      api.leave();
      api.sound('tick', p);
      return;
    }
    mine.loose = null;
    mine.g.visible = true;
    mine.a = face;
    mine.g.position.copy(p);
    api.mount(mine);
    mine.v = clamp(v, 0, 7);
    if (air) {
      lift(mine, vy, p.y + lay(p.x, p.z));
      mine.vx = Math.sin(face) * mine.v;
      mine.vz = Math.cos(face) * mine.v;
    }
    api.sound('bat', p);
  };
  mine.stow = () => {
    if (!mine.loose) mine.g.visible = false;
  };
  const lift = (o, vy, Y) => {
    o.air = true;
    o.vy = vy;
    o.vert = false;
    if (o.y0 === null) o.y0 = Y;
    o.peakY = Math.max(o.peakY ?? -1e9, Y);
  };
  const bail = (o, t) => {
    const go = o.air
      ? [o.vx, o.vz]
      : o.grind
      ? [Math.sin(o.h) * o.gv, Math.cos(o.h) * o.gv]
      : [Math.sin(o.h) * o.v, Math.cos(o.h) * o.v];
    const [vx, vz] = go, vy = o.air ? o.vy : 0, y = o.g.position.y;
    o.loose = { vx: vx * 0.85, vz: vz * 0.85, vy: 1.6, w: (Math.random() - 0.5) * 9, r: 7 + Math.random() * 6, t: 0 };
    api.leave();
    o.g.position.y = y;
    api.floor(clamp(vx, -8, 8) * 0.8, clamp(vz, -8, 8) * 0.8, t, vy);
  };
  // доска без хозяина: катится, кувыркается, ложится
  S.update = (dt) => {
    for (const o of [mine, ...S.boards]) {
      const q = o.loose;
      if (!q) continue;
      q.t += dt;
      const p = o.g.position, e = lay(p.x, p.z);
      p.x += q.vx * dt;
      p.z += q.vz * dt;
      const x = p.x, z = p.z;
      world.resolve(p, 0.14);
      if (Math.hypot(p.x - x, p.z - z) > 0.01) {
        q.vx *= -0.35;
        q.vz *= -0.35;
      }
      p.y += e - lay(p.x, p.z);
      q.vy -= G0 * dt;
      p.y += q.vy * dt;
      const h = world.height(p.x, p.z, p.y + 0.2);
      if (p.y <= h) {
        p.y = h;
        if (q.vy < -1.4) api.sound('bat', p);
        q.vy = q.vy < -1.4 ? -q.vy * 0.32 : 0;
        const k = Math.exp(-dt * 0.9);
        q.vx *= k;
        q.vz *= k;
        q.w *= Math.exp(-dt * 3);
        q.r *= Math.exp(-dt * 9);
        o.d.rotation.z += wrap(-o.d.rotation.z) * Math.min(1, dt * 10);
      } else o.d.rotation.z += q.r * dt;
      o.a = o.g.rotation.y = wrap(o.g.rotation.y + q.w * dt);
      o.g.rotation.x = -Math.atan(slope(p.x, p.z, o.a, p.y));
      o.g.rotation.z = 0;
      if (q.t > 7 || (q.t > 1 && q.vx ** 2 + q.vz ** 2 < 0.02 && !q.vy)) {
        o.loose = null;
        o.d.rotation.z = 0;
        if (o === mine) q.end = true;
      }
    }
  };
  const score = (o) => {
    const L = [];
    let n = 0;
    const turns = Math.round(Math.abs(o.spin) / Math.PI);
    if (turns) {
      L.push(turns * 180 + '');
      n += turns * 120;
    }
    if (o.flips) {
      L.push(o.flips > 1 ? 'флип x' + o.flips : o.heel ? 'хилфлип' : 'кикфлип');
      n += o.flips * 180;
    }
    if (o.shuvs) {
      L.push(o.shuvs > 1 ? 'шовит x' + o.shuvs : 'шовит');
      n += o.shuvs * 140;
    }
    if (o.grab > 0.2) {
      L.push('грэб');
      n += Math.round(o.grab * 200);
    }
    if (o.slid > 0.12) {
      L.push(...o.names);
      n += Math.round(60 + o.slid * 260);
    }
    if (o.gap && o.gap.fall > 0.7) {
      L.push(`через лестницу, ${o.gap.fall.toFixed(1).replace('.', ',')} м`);
      n += Math.round(150 + o.gap.fall * 170);
    } else if (o.peak > 0.9) {
      L.push('вылет ' + o.peak.toFixed(1).replace('.', ',') + ' м');
      n += Math.round(o.peak * 110);
    }
    if (!n) return 0;
    n = Math.round((n * (1 + (L.length - 1) * 0.5)) / 10) * 10;
    const rec = n > best.p;
    if (rec) {
      best.p = n;
      best.n = 'ты';
    }
    api.say(L.join(' + ') + ': ' + n + (rec && n >= 150 ? ', рекорд' : ''));
    if (n >= 150) api.event([12, n]);
    S.last = { n, L };
    return n;
  };
  // чужой трюк: слышно всем рядом, рекорд общий
  S.heard = (e, o, p) => {
    const n = clamp(Math.round(+e[1] || 0), 0, 9990), who = o.name || 'кто-то';
    if (!n) return;
    const rec = n > best.p;
    if (rec) {
      best.p = n;
      best.n = who;
    }
    if (Math.hypot(o.x - p.x, o.z - p.z) < 70) api.say(who + ' сделал трюк на ' + n + (rec ? ', это рекорд' : ''));
  };
  function land(o, p, h) {
    const hs = Math.hypot(o.vx, o.vz);
    if (hs > 0.6 && !o.vert) { // куда летел, туда и катится
      const n = Math.atan2(o.vx, o.vz);
      o.off += wrap(o.h - n);
      o.h = n;
    }
    const sn0 = slope(p.x, p.z, o.h, p.y), c = 1 / Math.hypot(1, sn0), sn = sn0 * c;
    const hit = Math.max(0, (sn0 * hs - o.vy) * c); // удар поперёк земли: на склон мягко, на ровное жёстко
    p.y = h;
    o.air = false;
    const r = wrap(o.a - o.h), odd = Math.abs(r) > Math.PI / 2, err = Math.abs(odd ? wrap(r - Math.PI) : r);
    if (hs > 0.2 || o.vert) o.v = Math.max(0, hs * c + o.vy * sn * 0.96);
    o.vert = o.side = false;
    api.sound('bat', p);
    if (hit > 6) api.sound('thump', p);
    api.shake(clamp(hit * 0.05, 0, 0.45));
    o.ky = sn * o.v;
    o.squat = clamp(hit * 0.11, 0.2, 1);
    const raw = (o.fl > 0 && o.fl < 0.78) || (o.shuv > 0 && o.shuv < 2.4);
    // прощаем: неловкое приземление гасит ход, а падает он, если высоко и криво или совсем с размаху
    const drop = o.y0 !== null ? o.y0 - p.y - lay(p.x, p.z) : 0;
    const bad = (raw && drop > 1) || (err > 1.2 && hs > 6.5) || (err > 0.95 && drop > 1);
    if (bad || hit > 12.5) {
      bail(o, raw ? 'не докрутил доску' : err > 0.95 ? 'криво приземлился' : 'высоковато');
      return true;
    }
    if (o.fl > 0.55) o.flips++;
    if (o.shuv > 1.8) o.shuvs++;
    o.fl = o.shuv = 0;
    o.v *= 1 - clamp(err * 0.5 + (hit - 7) * 0.05 + (raw ? 0.2 : 0), 0, 0.75);
    o.off = odd ? Math.PI : 0;
    if (o.y0 !== null && o.gap) o.gap.fall = o.y0 - p.y - lay(p.x, p.z);
    score(o);
    reset(o);
    o.peakY = undefined;
    return false;
  }
  const pop = (o, p, up) => {
    o.side = false;
    lift(o, up, p.y + lay(p.x, p.z));
    o.load = 0;
    o.pop = 0.55;
    api.sound('bat', p);
  };
  const POP = (o) => 3.5 + o.load * 2.3; // тап: полметра, полный заряд: метр шестьдесят
  function lock(o, q, f, s, p) { // сел на грань
    const { e, dir } = q,
      h = Math.atan2(e.ux * dir, e.uz * dir),
      r = wrap(o.a - h),
      side = Math.abs(Math.sin(r)) > 0.62;
    o.gv = Math.max(1.6, Math.hypot(o.vx, o.vz) * (0.55 + 0.45 * q.along));
    const near = side ? Math.sign(Math.sin(r)) * Math.PI / 2 : Math.abs(r) > Math.PI / 2 ? Math.PI : 0;
    o.grind = { e, s: q.s, dir, near, pitch: 0, roll: 0, side };
    o.cam += wrap(h - o.h);
    o.h = h;
    o.air = false;
    if (o.fl > 0.5) o.flips++;
    if (o.shuv > 1.6) o.shuvs++;
    o.fl = o.shuv = 0;
    o.bal = clamp(wrap(r - near) * 0.35, -0.3, 0.3) || 0.06;
    o.bv = 0;
    const nm = side ? 'бордслайд' : f > 0.4 ? 'ноузграйнд' : f < -0.4 ? '5-0' : '50-50';
    o.grind.tip = side ? 0 : f > 0.4 ? -0.2 : f < -0.4 ? 0.2 : 0;
    if (!o.names.includes(nm)) o.names.push(nm);
    api.sound(e.steel ? 'steel' : 'bat', p);
    api.shake(0.12);
  }
  const at = new THREE.Vector3();
  function grind(o, dt, s, p, tap, rel) {
    const q = o.grind;
    let e = q.e;
    const H = (k) => {
      const w = clamp(k, 0, e.l);
      return e.ay + ((e.by - e.ay) * w) / e.l + lay(e.ax + e.ux * w, e.az + e.uz * w);
    };
    const sl = ((H(q.s + 0.2) - H(q.s - 0.2)) / 0.4) * q.dir, c = 1 / Math.hypot(1, sl);
    o.gv += (-9.8 * sl * c - (q.side ? 1 : 0.7) * (e.steel ? 0.5 : 1.5)) * dt;
    q.s += q.dir * o.gv * c * dt;
    o.slid += dt;
    // равновесие: чем дольше едешь, тем сильнее тянет, A и D держат
    const k = 1 + o.slid * 0.35;
    o.bv += (o.bal * k + (Math.random() - 0.5) * 1.2 - s * 6) * dt;
    o.bv *= Math.exp(-dt * 1.1);
    o.bal += o.bv * dt;
    api.meter(o.bal);
    let end = false;
    if (q.s < 0 || q.s > e.l) {
      const y = q.dir > 0 ? e.by : e.ay, n = edges.next(e, q.dir, y);
      if (n) {
        const over = q.s < 0 ? -q.s : q.s - e.l, h = Math.atan2(n.e.ux * n.dir, n.e.uz * n.dir);
        e = q.e = n.e;
        q.dir = n.dir;
        q.s = n.dir > 0 ? over : e.l - over;
        const da = wrap(h - o.h);
        o.h = h;
        o.a = wrap(o.a + da);
        o.cam += da;
      } else end = true;
    }
    const w = clamp(q.s, 0, e.l), ox = p.x, oz = p.z, eb = lay(ox, oz);
    const gx = e.ax + e.ux * w, gz = e.az + e.uz * w, m = Math.min(1, dt * 16);
    p.x = ox + Math.sin(o.h) * o.gv * c * dt;
    p.z = oz + Math.cos(o.h) * o.gv * c * dt;
    p.x += (gx - p.x) * m;
    p.z += (gz - p.z) * m;
    const Y = e.ay + ((e.by - e.ay) * w) / e.l - 0.028;
    p.y += eb - lay(p.x, p.z);
    p.y += (Y - p.y) * Math.min(1, dt * 26);
    q.pitch = q.side ? 0 : (Math.atan(sl) + q.tip) * Math.cos(q.near);
    q.roll = q.side ? -Math.atan(sl) * Math.sign(Math.sin(q.near)) : 0;
    o.a = wrap(o.a + wrap(o.h + q.near - o.a) * Math.min(1, dt * 14));
    if (Math.random() < dt * 26) api.sparks(p, o.h, o.gv, e.steel);
    // впереди стена или столб
    at.set(p.x + Math.sin(o.h) * 0.3, p.y + 0.08, p.z + Math.cos(o.h) * 0.3);
    const ax = at.x, az = at.z;
    world.resolve(at, 0.1);
    if (Math.hypot(at.x - ax, at.z - az) > 0.07) {
      if (o.gv > 7.5) return bail(o, 'влетел'), true;
      end = true;
    }
    const lost = Math.abs(o.bal) > 1; // не удержал: просто соскочил с грани, падает только с высокой
    if (lost && p.y - world.height(p.x + Math.cos(o.h) * 0.5, p.z - Math.sin(o.h) * 0.5, p.y) > 1.4) {
      return bail(o, 'потерял равновесие'), true;
    }
    if (lost || end || rel || tap || o.gv < 0.5) {
      const vy = o.gv * sl * c, jump = rel || tap;
      o.vx = Math.sin(o.h) * o.gv * c;
      o.vz = Math.cos(o.h) * o.gv * c;
      if (!end || s) { // в сторону: куда жмёшь, а если никуда, то куда клонит
        const k2 = s || Math.sign(o.bal), n = s ? 1.7 : 1;
        o.vx -= Math.cos(o.h) * k2 * n;
        o.vz += Math.sin(o.h) * k2 * n;
      }
      o.side = q.side;
      o.grind = null;
      lift(o, vy + (jump ? POP(o) : 0.5), p.y + lay(p.x, p.z));
      o.noGrab = jump ? 0.3 : 0.22;
      o.load = 0;
      api.meter(null);
      if (jump) {
        o.pop = 0.4;
        api.sound('bat', p);
      }
    }
    return false;
  }
  function roll(o, dt, f, s, run, p, low, rel) {
    const steps = onSteps(p.x, p.z), good = hard(p.x, p.z), M = good ? (run ? 8.6 : 6.2) : 2;
    const k0 = slope(p.x, p.z, o.h, p.y);
    let push = false;
    // толчки ногой: доска рвётся вперёд рывками, а не как машина
    if (f > 0 && o.v < M && Math.abs(k0) < 0.22 && !steps) {
      const beat = o.push > 0.12 && o.push < 0.5 ? 2.5 : 0.12;
      o.v = Math.min(M, o.v + (good ? (run ? 4.6 : 3.7) : 2.2) * beat * f * dt);
      push = true;
    } else if (f < 0) o.v -= Math.sign(o.v) * Math.min(Math.abs(o.v), 7 * dt);
    else o.v -= Math.sign(o.v) * Math.min(Math.abs(o.v), (0.1 + Math.abs(o.v) * 0.03) * dt);
    if (!good) o.v *= Math.exp(-dt * Math.max(0, Math.abs(o.v) - 1.6) * 0.9);
    // пауэрслайд: C на ходу, доска боком, резина визжит
    const slip = low && o.v > 1.8 && !steps;
    if (slip && !o.ps) o.psd = s ? -Math.sign(s) : 1;
    o.ps = clamp((o.ps || 0) + (slip ? 7 : -7) * dt, 0, 1);
    if (o.ps > 0.4) {
      o.v -= Math.min(o.v, 7.5 * o.ps * dt);
      if (Math.random() < dt * 14) api.dust(p);
    }
    o.st += (s - o.st) * Math.min(1, dt * 8);
    const sp = Math.abs(o.v);
    const da = -o.st * dt * clamp(sp / 1.5, 0.35, 1) * (2.8 - clamp(sp / 9, 0, 1) * 1.5) * (1 + o.ps * 0.8);
    o.h += da;
    api.turn(da);
    if (rel) {
      const vk = clamp(o.ky, -1.2, 3);
      o.vx = Math.sin(o.h) * o.v;
      o.vz = Math.cos(o.h) * o.v;
      pop(o, p, POP(o) + vk);
      return [push, false];
    }
    if (steps) { // по ступеням: трясёт, вверх не въехать
      const up = k0 * Math.sign(o.v) > 0.1;
      if (up && sp > 7) return bail(o, 'ступеньки'), [push, true];
      o.v *= Math.exp(-dt * (up ? 7 : 0.8));
      o.rat = (o.rat || 0) + sp * dt;
      if (o.rat > 0.34) {
        o.rat = 0;
        api.sound('bat', p);
        api.shake(0.28);
      }
      if (!up && sp > 9.5) return bail(o, 'разнесло на ступеньках'), [push, true];
    }
    const N = Math.max(1, Math.ceil((sp * dt) / 0.05)), e = dt / N;
    for (let i = 0; i < N && !o.air; i++) {
      const k = slope(p.x, p.z, o.h, p.y), c = 1 / Math.hypot(1, k), was = o.v;
      o.v -= 9.8 * k * c * e;
      const u0 = p.x - X, vv = p.z - Z, ox = p.x, oz = p.z;
      p.x += Math.sin(o.h) * o.v * c * e;
      p.z += Math.cos(o.h) * o.v * c * e;
      const u1 = p.x - X;
      if (was > 0 && o.v <= 0 && Math.abs(k) > 0.15) { // не доехал до верха: катится обратно
        o.h += Math.PI;
        o.off += Math.PI;
        o.v = -o.v;
        o.cam += Math.PI;
      }
      if (Math.abs(vv) < WV && Math.abs(u0) < LIP && Math.abs(u1) >= LIP && o.v > 1.6) { // вылет с кромки вверх и обратно в рампу
        const q = Math.sign(u1);
        lift(o, o.v * (TT / RR) + o.load * 1.2, HH + BASE + lay(p.x, p.z));
        o.load = 0;
        o.vert = true;
        o.vx = -q * 0.5;
        o.vz = Math.cos(o.h) * o.v * 0.4;
        p.x = X + q * (LIP - 0.03);
        p.y = HH + BASE;
        const n = Math.atan2(-q * Math.max(1.2, o.v * 0.5), o.vz);
        o.cam += wrap(n - o.h);
        o.h = n;
        api.sound('tick', p);
        break;
      }
      const wx = p.x, wz = p.z;
      world.resolve(p, 0.28, false);
      const d = Math.hypot(p.x - ox, p.z - oz), w = Math.abs(o.v) * c * e;
      if (w > 0.004 && d < w * 0.55) {
        if (Math.abs(o.v) > 7.5) return bail(o, 'влетел'), [push, true];
        o.v *= -0.2;
      } else if (Math.hypot(p.x - wx, p.z - wz) > 0.002 && w > 0.004) { // чиркнул по стене: едет вдоль неё
        const n = Math.atan2(p.x - ox, p.z - oz), t = wrap(n - o.h);
        if (Math.abs(t) < 0.8 && o.v > 0) {
          o.h += t * 0.25;
          o.v *= 0.995;
        }
      }
      const h = world.height(p.x, p.z, p.y + 0.3);
      if (h - p.y > 0.2 && top(p.x, p.z) === null) {
        if (Math.abs(o.v) > 8.5) return bail(o, 'споткнулся о ступеньку'), [push, true];
        o.v *= 0.5;
        o.squat = 0.5;
      }
      // земля ушла из-под колёс быстрее, чем доска успевает падать: полетел
      const on = onSteps(p.x, p.z), edge = on && !o.on && o.v > 3.4 && slope(p.x, p.z, o.h, p.y) < -0.08; // верхняя ступень: пол обрывается
      o.on = !!on;
      const k1 = slope(p.x, p.z, o.h, p.y),
        c1 = 1 / Math.hypot(1, k1),
        ky = k1 * c1 * o.v,
        spot = top(p.x, p.z) !== null;
      const kink = spot ? h < p.y + o.ky * e - 0.004 && o.ky > 0.5 : o.v > 2.4 && (o.ky - ky > GRIP || edge);
      if (kink || p.y - h > 0.1) {
        lift(o, Math.max(spot ? 0 : -0.4, o.ky), p.y + lay(ox, oz));
        o.coy = 0.16;
        p.y = Math.max(p.y, h);
        o.vx = Math.sin(o.h) * o.v * c;
        o.vz = Math.cos(o.h) * o.v * c;
      } else {
        o.ky = spot ? (h - p.y) / e : Math.max(ky, o.ky - 12 * e);
        p.y = h;
      }
    }
    o.a = wrap(o.a + wrap(o.h + o.off + o.ps * (o.psd || 0) * 1.4 - o.a) * Math.min(1, dt * 14));
    return [push, false];
  }
  function fly(o, dt, f, s, p, tap, rel, low) {
    if (o.coy > 0 && rel) { // опоздал с прыжком на кромке: засчитываем
      o.vy = Math.max(o.vy, 0) + POP(o);
      o.load = o.coy = 0;
      o.pop = 0.5;
      api.sound('bat', p);
    }
    o.coy = Math.max(0, (o.coy || 0) - dt);
    o.noGrab = Math.max(0, (o.noGrab || 0) - dt);
    const N = Math.max(1, Math.ceil(Math.max(Math.hypot(o.vx, o.vz), Math.abs(o.vy)) * dt / 0.07)), e = dt / N;
    const da = -s * 6.6 * dt;
    o.a = wrap(o.a + da);
    o.spin += da;
    // не крутишь: ноги сами доворачивают доску по ходу, после бордслайда быстрее
    const hv = Math.hypot(o.vx, o.vz);
    if (!s && (hv > 1 || o.vert)) {
      const r = wrap(o.a - (o.vert ? o.h : Math.atan2(o.vx, o.vz))),
        to = Math.abs(r) > Math.PI / 2 ? wrap(r - Math.PI) : r;
      if (o.side || (o.vy < 0 && Math.abs(to) < 1.25)) {
        o.a = wrap(o.a - Math.sign(to) * Math.min(Math.abs(to), dt * (o.side ? 7 : 2.6)));
      }
    }
    o.st = 0;
    if (tap && !o.fl && !o.shuv && !o.coy) {
      if (f < -0.4) o.shuv = 0.01, o.shuvN = s < 0 ? -1 : 1;
      else {
        o.fl = 0.02;
        o.heel = f > 0.4;
      }
      api.sound('swing', p);
    }
    if (o.fl && (o.fl += dt / FLIP) >= 1) {
      o.flips++;
      o.fl = 0;
      api.sound('tick', p);
    }
    if (o.shuv && (o.shuv += (dt / 0.4) * Math.PI) >= Math.PI) {
      o.shuvs++;
      o.shuv = 0;
      api.sound('tick', p);
    }
    if (low) o.grab += dt;
    const st = onSteps(p.x, p.z);
    if (st) o.gap ||= { fall: 0 };
    for (let i = 0; i < N; i++) {
      const e0 = lay(p.x, p.z);
      o.vy -= G0 * e;
      p.x += o.vx * e;
      p.z += o.vz * e;
      const wx = p.x, wz = p.z;
      world.resolve(p, 0.24, false);
      const px = p.x - wx, pz = p.z - wz, d = Math.hypot(px, pz);
      if (d > 0.004) { // стена гасит скорость поперёк себя
        const nx = px / d, nz = pz / d, vn = o.vx * nx + o.vz * nz;
        if (vn < -7.5) return bail(o, 'в стену'), true;
        if (vn < 0) {
          o.vx -= nx * vn * 1.15;
          o.vz -= nz * vn * 1.15;
        }
      }
      p.y += e0 - lay(p.x, p.z) + o.vy * e;
      const Y = p.y + lay(p.x, p.z);
      o.peak = Math.max(o.peak, Y - o.y0);
      const h = world.height(p.x, p.z, p.y + 0.3), hs = Math.hypot(o.vx, o.vz);
      if (!o.vert && !o.noGrab && !(o.fl && o.fl < 0.5) && o.vy < 1.2) {
        const q = edges.snap(p.x, p.y, p.z, o.vx, o.vz);
        if (q && q.e.ay > h + 0.1) return lock(o, q, f, s, p), false;
      }
      const kg = hs > 0.3 ? slope(p.x, p.z, Math.atan2(o.vx, o.vz), p.y) * hs : 0;
      if (p.y <= h && o.vy <= kg + 0.01) return land(o, p, h);
      if (p.y < h) p.y = h;
    }
    return false;
  }
  function drive(o, dt, f, s, run, p, space, low) {
    const tap = space && !o.was, rel = !space && o.was && o.load > 0;
    o.was = space;
    dt = Math.min(dt, 0.05);
    let push = false, out = false;
    if (space && (tap || o.load > 0) && (!o.air || o.coy > 0)) o.load = Math.min(1, Math.max(o.load, 0.01) + dt / 0.55);
    else if (o.air && !o.coy && !rel) o.load = 0;
    if (o.grind) out = grind(o, dt, s, p, false, rel);
    else if (o.air) out = fly(o, dt, f, s, p, tap, rel, low);
    else [push, out] = roll(o, dt, f, s, run, p, low, rel);
    if (out) {
      api.meter(null);
      api.roll(0, true);
      return 0;
    }
    if (o.cam) {
      const q = o.cam * Math.min(1, dt * 4.5);
      o.cam = Math.abs(o.cam) < 0.01 ? 0 : o.cam - q;
      api.turn(q);
    }
    o.push = push ? (o.push + dt / 0.95) % 1 : Math.max(0, o.push > 0.5 ? 0 : o.push - dt * 3);
    o.pop = Math.max(0, (o.pop || 0) - dt * 3.2);
    o.squat = Math.max(0, (o.squat || 0) - dt * 2.6);
    o.low = low && o.air;
    o.st = o.fl ? 1.02 + o.fl * 0.95 : clamp(o.st, -1, 1);
    o.pose(p.x, p.y, p.z, o.a, o.st);
    const sp = o.air ? Math.hypot(o.vx, o.vz) : Math.abs(o.grind ? o.gv : o.v);
    if (o.grind) api.roll(sp, true, o.grind.e.steel ? 1 : 2);
    else api.roll(o.air ? 0 : sp, hard(p.x, p.z), o.ps > 0.4 ? 2 : 0);
    return sp;
  }
  return S;
}
