// Разрушения: дыры в домах с комнатами внутри, ямы на дорогах, дом, который складывается от взрывчатки.
// Режет сетки gameplay/carve.js. Здесь решаем, что, где и насколько ломается, и что видно в проломе.
import * as THREE from 'three';
import { distSeg, inside } from '../world/collision.js';
import { EXTRA, LOOK } from '../core/config.js';
import { relief } from '../world/terrain.js';
import { box, merge, rng } from '../core/utils.js';
import { halve, makeCarver, makeHole, within } from './carve.js';

const HEAL = 260, // чинится, когда прошло столько секунд
  FAR = 170, // и до всех следов столько метров
  CAP = 150, // дыр на весь район
  SIZE = [0.38, 0.8, 1.25, 1.75, 2.3, 3], // по сети идёт номер размера
  PIT = [0.7, 1.1, 1.6, 2.2],
  WALL = 0.28; // толщина панели
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  round = (x) => Math.round(x * 10) / 10,
  seedOf = (x, y, z) => Math.abs(Math.round(x * 10) * 7 + Math.round(y * 10) * 131 + Math.round(z * 10) * 17) + 1,
  nearest = (L, R) => L.reduce((b, q, i) => Math.abs(q - R) < Math.abs(L[b] - R) ? i : b, 0);

// a: метры вдоль стены, y: высота. Пуля и взгляд проходят сквозь дыру
export const holed = (s, a, y) =>
  s.holes.some((h) => h.all ? a > h.all[0] && a < h.all[1] : within(h, a - h.s, y - h.c[1], 0.94));

const PAPER = ['#b9a27c', '#8fa08a', '#a9b0b4', '#b58f7a', '#9c8f6d', '#a8b7c2', '#c2b48f', '#93807a'],
  RUG = ['#6e1f1c', '#7a2d22', '#3d2b45', '#5c1a24'],
  SOFA = ['#5a4636', '#4c5a4a', '#6b3b34', '#3f4a5c'],
  GRAY = ['#8f8a82', '#9a958c', '#7d7972', '#a39d92', '#85807a'];

// что из построенного может разлететься на детали. deep: заодно и сетки внутри групп (потом в группах уже машины и люди)
export function markJunk(scene, deep = false) {
  const one = (o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material)) return;
    if (o.userData.wreck || o.userData.live || !o.material.isMeshStandardMaterial) return;
    o.userData.junk = true;
  };
  if (deep) scene.traverse(one);
  else scene.children.forEach(one);
}

export function makeWreck(
  { scene, world, G, city, D, facades, visibility, loose, boom, fx, audio, life, lite, home, api },
) {
  const carver = makeCarver({
      scene,
      facades,
      shadows: () => {
        visibility.dirty(); // тени пересчитываем только после обвала: дыра в стене на тени почти не видна
      },
    }),
    C = new THREE.Color(),
    events = [], // всё сломанное: { x, z, t }
    pits = [],
    falls = [],
    soft = new Map(), // стена, которую долбят пулями
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
    pitM = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });

  // битый бетон: крупные пятна пыли и мелкая крошка, вдали крошка гаснет
  for (const m of [mat, pitM]) {
    m.onBeforeCompile = (q) => {
      q.vertexShader = 'varying vec3 vCr;\n' + q.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vCr = (modelMatrix * vec4(position, 1.)).xyz;',
      );
      q.fragmentShader = `varying vec3 vCr;
        float crH(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float crN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(crH(i), crH(i + vec3(1,0,0)), f.x), mix(crH(i + vec3(0,1,0)), crH(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(crH(i + vec3(0,0,1)), crH(i + vec3(1,0,1)), f.x), mix(crH(i + vec3(0,1,1)), crH(i + vec3(1,1,1)), f.x), f.y), f.z); }
      ` + q.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float crW = clamp(1. - fwidth(vCr.x + vCr.z) * 14., 0., 1.);
        diffuseColor.rgb *= mix(.62, 1.12, crN(vCr * 1.7)) * mix(1., mix(.6, 1.35, crN(vCr * 23.)), crW);`,
      );
    };
    m.customProgramCacheKey = () => 'rubble';
  }

  // ── дома ──
  let houses = null;
  const list = () => {
    if (houses) return houses;
    houses = [];
    const add = (ring, o) => {
      const X = ring.map((p) => p[0]), Z = ring.map((p) => p[1]);
      const x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z);
      let S = 0;
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length];
        S += p[0] * q[1] - q[0] * p[1];
      });
      houses.push({
        ring,
        x0,
        x1,
        z0,
        z1,
        x: (x0 + x1) / 2,
        z: (z0 + z1) / 2,
        area: Math.abs(S / 2),
        holes: [],
        rooms: new Map(),
        dmg: 0,
        ...o,
      });
    };
    for (const h of city.B) {
      if (!h.surf) continue;
      const fh = h.st === 3 ? 3.4 : h.st === 5 && h.lv === 1 ? 2.7 : 2.8;
      add(h.p, { city: true, base: 0, fh, lv: h.lv, top: h.top, tone: h.tone, surf: h.surf, bare: h.st > 2 });
    }
    home.rings.forEach((r, i) =>
      add(r, {
        base: LOOK.plinthH,
        fh: LOOK.floorH,
        lv: home.floors[home.floors.length - 1 - i],
        tone: new THREE.Color(LOOK.byNumber.home),
        // в подъезде героя настоящие квартиры и лифт: стены бьются, но сам он стоит
        main: inside(home.at.x - home.n.x * 3, home.at.z - home.n.z * 3, r),
      })
    );
    for (const b of D.buildings) {
      if (['garages', 'service', 'warehouse', 'roof'].includes(b.kind) || b.id === EXTRA.garageId) continue; // разлетаются на детали
      if (b.id === home.id || Math.hypot(b.p[0][0], b.p[0][1]) > 420) continue;
      const big = b.kind === 'apartments' || b.kind === 'dormitory' || b.levels > 2;
      add(b.p, {
        base: big ? LOOK.plinthH : 0,
        fh: big ? LOOK.floorH : 3,
        lv: Math.max(1, b.levels || 1),
        tone: new THREE.Color('#a9a294'),
        bare: !big,
      });
    }
    for (const h of houses) if (!h.top) h.top = h.base + h.lv * h.fh + 0.9;
    return houses;
  };
  const edge = (h, x, z) => {
    let d = 1e9;
    h.ring.forEach((p, i) => d = Math.min(d, distSeg(x, z, p, h.ring[(i + 1) % h.ring.length])));
    return d;
  };
  const near = (x, z, R) => list().filter((h) => x > h.x0 - R && x < h.x1 + R && z > h.z0 - R && z < h.z1 + R);
  // чья это стена; заборы, машины и остановки не считаются
  const owner = (s) => {
    if (s.house !== undefined) return s.house;
    if (!s.cam || s.stop || s.metro || s.car || s.moving || s.room || s.y1 - Math.max(0, s.y0) < 1.8) {
      return s.house = null;
    }
    const x = (s.ax + s.bx) / 2, z = (s.az + s.bz) / 2;
    if (s.arch) return s.house = near(x, z, 0).find((h) => inside(x, z, h.ring)) || null; // стенка проезда сквозь дом
    return s.house =
      near(x, z, 0.5).find((h) => edge(h, x, z) < 0.4 && edge(h, s.ax, s.az) < 0.5 && edge(h, s.bx, s.bz) < 0.5) ||
      null;
  };
  const frame = (s, h) => { // оси стены: вдоль и наружу
    if (s.fr) return s.fr;
    const L = Math.hypot(s.bx - s.ax, s.bz - s.az), ux = (s.bx - s.ax) / L, uz = (s.bz - s.az) / L;
    let n = [uz, 0, -ux];
    const x = (s.ax + s.bx) / 2, z = (s.az + s.bz) / 2;
    if (
      s.arch ? (s.arch[0] - x) * n[0] + (s.arch[1] - z) * n[2] < 0 : inside(x + n[0] * 0.35, z + n[2] * 0.35, h.ring)
    ) n = [-n[0], 0, -n[2]];
    return s.fr = { L, u: [ux, 0, uz], n };
  };
  // сколько метров от стены до противоположной
  const deep = (s, f, a, y) => {
    const x = s.ax + f.u[0] * a - f.n[0] * 0.4, z = s.az + f.u[2] * a - f.n[2] * 0.4, R = 24;
    return world.ray(x, z, x - f.n[0] * R, z - f.n[2] * R, y) * R;
  };

  // ── сетка из плоских кусков ──
  const pen = () => {
    const P = [], K = [];
    const col = (c, k = 1) => {
      C.set(c);
      return [C.r * k, C.g * k, C.b * k];
    };
    return {
      P,
      K,
      col,
      quad(a, b, c, d, k1, k2 = k1) { // k1 у a и b, k2 у c и d
        P.push(...a, ...b, ...c, ...a, ...c, ...d);
        K.push(...k1, ...k1, ...k2, ...k1, ...k2, ...k2);
      },
      tri(a, b, c, k) {
        P.push(...a, ...b, ...c);
        K.push(...k, ...k, ...k);
      },
      mesh(m) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
        g.computeVertexNormals();
        g.computeBoundingSphere();
        const o = new THREE.Mesh(g, m);
        o.receiveShadow = true;
        o.matrixAutoUpdate = false;
        o.userData.carved = true;
        scene.add(o);
        return o;
      },
    };
  };
  const wipe = (o) => {
    if (!o) return;
    o.removeFromParent();
    o.geometry.dispose();
  };

  // ── что видно в проломе: торец панели, арматура и комната ──
  function rim(pn, h, all) {
    const { c, u, v, n, poly } = h, N = poly.length, r = rng(seedOf(c[0], c[1], c[2]) + 5);
    const at = (a, b, d) => [0, 1, 2].map((k) => c[k] + u[k] * a + v[k] * b + n[k] * d);
    const other = all.filter((q) => q !== h && q.seg === h.seg && Math.hypot(q.s - h.s, q.c[1] - c[1]) < q.R + h.R + 1);
    const lost = (a, b) => other.some((q) => within(q, a + h.s - q.s, b + c[1] - q.c[1]));
    const inn = poly.map(([a, b]) => {
      const k = r.range(0.86, 0.98);
      return [a * k, b * k];
    });
    for (let i = 0; i < N; i++) {
      const p = poly[i], q = poly[(i + 1) % N], p1 = inn[i], q1 = inn[(i + 1) % N];
      if (p[2] && q[2]) continue; // край стены или земля
      for (let k = 0; k < 2; k++) {
        const t = k / 2,
          e = t + 0.5,
          m = t + 0.25,
          L = (x, y, w) => [x[0] + (y[0] - x[0]) * w, x[1] + (y[1] - x[1]) * w];
        if (lost(...L(p, q, m))) continue;
        const a = L(p, q, t), b = L(p, q, e), a1 = L(p1, q1, t), b1 = L(p1, q1, e), g = r.pick(GRAY);
        pn.quad(
          at(...a, 0.012),
          at(...b, 0.012),
          at(...b1, -WALL * 0.45),
          at(...a1, -WALL * 0.45),
          pn.col(g, 0.95),
          pn.col(g, 0.72),
        );
        pn.quad(
          at(...a1, -WALL * 0.45),
          at(...b1, -WALL * 0.45),
          at(...b, -WALL),
          at(...a, -WALL),
          pn.col(g, 0.72),
          pn.col(g, 0.5),
        );
      }
      if (h.R > 0.7 && r() < (lite ? 0.25 : 0.5) && !lost(p[0] * 0.95, p[1] * 0.95)) { // прут торчит и гнётся
        const l = r.range(0.2, 0.55),
          k = 1 - l / Math.hypot(p[0], p[1]),
          w = 0.012,
          d = r.range(-0.2, -0.08),
          o = d + r.range(-0.1, 0.3);
        const A = at(p[0], p[1], d),
          B = at(p[0] * k + r.range(-0.1, 0.1), p[1] * k - r.range(0, 0.16), o),
          c1 = pn.col('#4a2f22');
        for (const [x, y] of [[w, 0], [0, w]]) {
          const s = [u[0] * x + v[0] * y, u[1] * x + v[1] * y, u[2] * x + v[2] * y];
          pn.quad(
            A.map((q2, j) => q2 - s[j]),
            A.map((q2, j) => q2 + s[j]),
            B.map((q2, j) => q2 + s[j]),
            B.map((q2, j) => q2 - s[j]),
            c1,
          );
        }
      }
    }
  }
  function room(pn, H, s, f, w, i, j, D1) {
    const r = rng(seedOf(s.ax + i * 3.1, j * 2.7, s.az + i * 1.3) + 91),
      y0 = H.base + j * H.fh + 0.1,
      y1 = y0 + H.fh - 0.22;
    const s0 = i * w, s1 = s0 + w, d0 = -WALL + 0.02, d1 = -D1;
    const at = (a, y, d) => [s.ax + f.u[0] * a + f.n[0] * d, y, s.az + f.u[2] * a + f.n[2] * d];
    const wall = H.bare ? r.pick(['#a7a49c', '#9aa19c', '#b0a897']) : r.pick(PAPER), front = 0.62, back = 0.3;
    const a0 = s0 + (i ? 0.07 : 0.34),
      a1 = s1 - (s1 < f.L - 0.1 ? 0.07 : 0.34), // у угла дома отступаем: там окна соседней стены
      k0 = pn.col(wall, front),
      k1 = pn.col(wall, back);
    pn.quad(at(a0, y0, d0), at(a0, y1, d0), at(a0, y1, d1), at(a0, y0, d1), k0, k1);
    pn.quad(at(a1, y1, d0), at(a1, y0, d0), at(a1, y0, d1), at(a1, y1, d1), k0, k1);
    pn.quad(at(a0, y0, d1), at(a1, y0, d1), at(a1, y1, d1), at(a0, y1, d1), k1, pn.col(wall, back * 0.8));
    const fl = r.pick(['#6b4a30', '#7a5a3c', '#54402f', '#7c7468']);
    pn.quad(at(a1, y0, d0), at(a0, y0, d0), at(a0, y0, d1), at(a1, y0, d1), pn.col(fl, 0.7), pn.col(fl, 0.34));
    pn.quad(
      at(a0, y1, d0),
      at(a1, y1, d0),
      at(a1, y1, d1),
      at(a0, y1, d1),
      pn.col('#c9c6bd', 0.55),
      pn.col('#c9c6bd', 0.3),
    );
    // торцы перекрытий и перегородок
    const g = pn.col(GRAY[(i + j * 3 + 90) % 5], 0.7);
    pn.quad(at(s0, y0 - 0.22, d0), at(s1, y0 - 0.22, d0), at(s1, y0, d0), at(s0, y0, d0), g);
    if (!j && y0 > 0.5) { // под полом первого этажа фундамент, а не трава насквозь
      const e = pn.col('#4c473f', 0.7), lo = pn.col('#2e2a25', 0.6);
      pn.quad(
        at(s0, -1, d0 - 0.05),
        at(s1, -1, d0 - 0.05),
        at(s1, y0 - 0.2, d0 - 0.05),
        at(s0, y0 - 0.2, d0 - 0.05),
        lo,
        e,
      );
    }
    pn.quad(at(s0, y1, d0), at(s1, y1, d0), at(s1, y1 + 0.22, d0), at(s0, y1 + 0.22, d0), g);
    pn.quad(at(s0 - 0.07, y0, d0), at(a0, y0, d0), at(a0, y1, d0), at(s0 - 0.07, y1, d0), g);
    pn.quad(at(a1, y0, d0), at(s1 + 0.07, y0, d0), at(s1 + 0.07, y1, d0), at(a1, y1, d0), g);
    if (H.bare || D1 < 2.4) return;
    const cube = (x0, x1, h0, h1, z0, z1, c, k = 0.42) => { // мебель: видно перед, верх и бока
      const F0 = pn.col(c, k), F1 = pn.col(c, k * 1.35), F2 = pn.col(c, k * 0.7);
      pn.quad(at(x0, h0, z0), at(x1, h0, z0), at(x1, h1, z0), at(x0, h1, z0), F0);
      pn.quad(at(x0, h1, z0), at(x1, h1, z0), at(x1, h1, z1), at(x0, h1, z1), F1);
      pn.quad(at(x0, h0, z1), at(x0, h0, z0), at(x0, h1, z0), at(x0, h1, z1), F2);
      pn.quad(at(x1, h0, z0), at(x1, h0, z1), at(x1, h1, z1), at(x1, h1, z0), F2);
    };
    const m = (a0 + a1) / 2, q = r();
    if (q < 0.55) { // диван и ковёр над ним
      cube(m - 0.95, m + 0.95, y0, y0 + 0.42, d1 + 0.9, d1 + 0.05, r.pick(SOFA));
      cube(m - 0.95, m + 0.95, y0 + 0.42, y0 + 0.85, d1 + 0.28, d1 + 0.05, r.pick(SOFA));
      const c = r.pick(RUG);
      cube(m - 1.05, m + 1.05, y0 + 1, y0 + 2.2, d1 + 0.04, d1, c, 0.5);
      cube(m - 0.85, m + 0.85, y0 + 1.15, y0 + 2.05, d1 + 0.05, d1, '#b08d4a', 0.4);
      cube(m - 0.7, m + 0.7, y0 + 1.27, y0 + 1.93, d1 + 0.06, d1, c, 0.6);
    } else if (q < 0.85) { // стенка с посудой и телевизор
      cube(m - 1.2, m + 1.2, y0, y0 + 2.1, d1 + 0.45, d1 + 0.02, '#5a3520');
      cube(m - 0.4, m + 0.4, y0 + 0.8, y0 + 1.35, d1 + 0.5, d1 + 0.44, '#14161a');
    } else cube(a0 + 0.05, a0 + 0.65, y0, y0 + 2, d1 + 1.4, d1 + 0.1, '#6b4a30');
    if (r() < 0.6) cube(a1 - 0.75, a1 - 0.1, y0, y0 + 0.74, -1.5, -2.2, '#7a5a3c', 0.55);
    cube(m - 0.014, m + 0.014, y1 - 0.45, y1, d1 / 2, d1 / 2 - 0.02, '#1c1c1c');
    cube(
      m - 0.12,
      m + 0.12,
      y1 - 0.62,
      y1 - 0.45,
      d1 / 2 + 0.12,
      d1 / 2 - 0.12,
      r.pick(['#c9b58a', '#a8452f', '#7f9a8a']),
      0.9,
    );
  }
  const redraw = (H) => {
    wipe(H.mesh);
    H.mesh = null;
    if (H.down || !H.holes.length) return;
    const pn = pen();
    for (const h of H.holes) rim(pn, h, H.holes);
    for (const q of H.rooms.values()) room(pn, H, ...q);
    H.mesh = pn.mesh(mat);
  };
  // комнаты, в которые смотрит дыра
  function open(H, h) {
    const s = h.seg, f = s.fr, n = Math.max(1, Math.round(f.L / 3.3)), w = f.L / n;
    if (H.main) return; // там настоящие лестница и квартиры
    const j0 = Math.max(0, Math.floor((h.c[1] + h.b0 - H.base) / H.fh)),
      j1 = Math.min(H.lv - 1, Math.floor((h.c[1] + h.b1 - H.base) / H.fh));
    for (let i = Math.max(0, Math.floor((h.s + h.a0) / w)); i <= Math.min(n - 1, Math.floor((h.s + h.a1) / w)); i++) {
      for (let j = j0; j <= j1; j++) {
        const k = (s.id ||= ++serial) + ':' + i + ':' + j;
        if (H.rooms.has(k)) continue;
        const y = H.base + (j + 0.5) * H.fh, D1 = clamp(deep(s, f, (i + 0.5) * w, y) * 0.46, 1.2, 4.2);
        H.rooms.set(k, [s, f, w, i, j, D1]);
        if (!j) floor(H, s, f, w, i, D1);
      }
    }
    // пролом до пола первого этажа: внутрь можно войти
    if (h.R > 1 && h.c[1] + h.b0 < H.base + 0.75 && h.c[1] + h.b1 > H.base + 1.5) {
      (s.gaps ||= []).push([h.s + h.a0 * 0.8 + 0.2, h.s + h.a1 * 0.8 - 0.2, -5, h.c[1] + h.b1]);
    }
  }
  let serial = 0;
  const inner = []; // пол и стены комнат первого этажа
  function floor(H, s, f, w, i, D1) {
    const at = (a, d) => [s.ax + f.u[0] * a - f.n[0] * d, s.az + f.u[2] * a - f.n[2] * d];
    const [a0, a1] = [i * w, (i + 1) * w], y = H.base + 0.1, top = y + H.fh - 0.3;
    for (const [p, q] of [[at(a0, 0.2), at(a0, D1)], [at(a1, 0.2), at(a1, D1)], [at(a0, D1), at(a1, D1)]]) {
      world.seg(p, q, -5, top);
      world.segs.at(-1).room = true;
      inner.push(world.segs.at(-1));
    }
    const [x, z] = at((a0 + a1) / 2, D1 / 2), an = Math.atan2(-f.u[2], f.u[0]);
    const plate = { x, z, hx: w / 2, hz: D1 / 2, c: Math.cos(an), s: Math.sin(an), y, wreck: true };
    world.plats.push(plate);
    if (y > 0.6) { // к высокому полу ведёт куча битого бетона
      const [x1, z1] = at((a0 + a1) / 2, -0.5);
      world.plats.push({ ...plate, x: x1, z: z1, hz: 0.75, y: y / 2 });
    }
  }

  // ── обломки ──
  const bits = [0, 1, 2, 3, 4].map((i) => {
    const r = rng(700 + i),
      g = box(1, r.range(0.5, 0.8), r.range(0.3, 0.6), 0, 0, 0, GRAY[i]),
      A = g.attributes.position;
    const m = new Map();
    for (let k = 0; k < A.count; k++) {
      const key = [A.getX(k), A.getY(k), A.getZ(k)].map((q) => Math.round(q * 50)).join();
      if (!m.has(key)) m.set(key, [r.range(-0.22, 0.22), r.range(-0.14, 0.14), r.range(-0.1, 0.1)]);
      const o = m.get(key);
      A.setXYZ(k, A.getX(k) + o[0], A.getY(k) + o[1], A.getZ(k) + o[2]);
    }
    g.computeVertexNormals();
    return g;
  });
  const R0 = (a) => (Math.random() - 0.5) * 2 * a;
  function rubble(at, n, R, k, tone) {
    const N = Math.min(lite ? 5 : 14, Math.round(2 + R * 5));
    for (let i = 0; i < N; i++) {
      const m = new THREE.Mesh(bits[i % 5], mat), s = R * (0.08 + Math.random() ** 2 * 0.3);
      m.scale.setScalar(s);
      m.castShadow = s > 0.3;
      m.position.set(
        at.x + R0(R * 0.6) * Math.abs(n.z) + n.x * 0.3,
        at.y + R0(R * 0.6),
        at.z + R0(R * 0.6) * Math.abs(n.x) + n.z * 0.3,
      );
      m.rotation.set(R0(3), R0(3), R0(3));
      const b = loose.add(m, {
        h: [s * 0.5, s * 0.33, s * 0.22],
        m: 0.2 + s * 2,
        ttl: 45 + Math.random() * 45,
        mu: 0.75,
        e: 0.12,
        snd: 'thump',
      });
      b.v.set(
        n.x * (1 + Math.random() * 4) * k + R0(1.6),
        Math.random() * 3 * k,
        n.z * (1 + Math.random() * 4) * k + R0(1.6),
      );
      b.w.set(R0(8), R0(8), R0(8));
      b.sleep = false;
      b.still = 0;
    }
    fx.burst(at, Math.round(20 + R * 16), {
      color: '#a39c90',
      spread: [R * 0.5, R * 0.5, R * 0.5],
      vel: [n.x * 2.5, 0.6, n.z * 2.5],
      kick: 2.2,
      size: 0.05,
    });
    if (tone) {
      fx.burst(at, Math.round(8 + R * 8), {
        color: '#' + tone.getHexString(),
        spread: [R * 0.5, R * 0.5, R * 0.5],
        vel: [n.x * 2, 0.6, n.z * 2],
        kick: 2,
        size: 0.045,
      });
    }
    for (let i = 0; i < R * (lite ? 3 : 6); i++) {
      boom.puff(
        boom.kinds.DUST,
        at.x + R0(R * 0.5),
        at.y + R0(R * 0.5),
        at.z + R0(R * 0.5),
        n.x * 1.6 + R0(0.8),
        0.5 + R0(0.5),
        n.z * 1.6 + R0(0.8),
        0.4,
        1 + R * 0.7,
        1.2 + Math.random() * 1.6,
      );
    }
  }

  const note = (x, z) => {
    events.push({ x, z, t: 0 });
  };
  // ── дыра в стене ── at: точка на стене, s: отрезок стены, R: радиус. Вернёт дыру или null
  function hole(s, x, y, z, R, { mine = true, quiet = false, k = 1 } = {}) {
    const H = owner(s);
    if (!H || H.down || events.length > CAP) return null;
    const f = frame(s, H), i = nearest(SIZE, R);
    [x, y, z, R] = [round(x), round(y), round(z), SIZE[i]];
    const a = clamp((x - s.ax) * f.u[0] + (z - s.az) * f.u[2], 0.05, f.L - 0.05),
      y0 = Math.max(s.y0, 0),
      y1 = Math.min(s.y1, H.top);
    if (y < y0 + 0.05 || y > y1 - 0.05 || f.L < 0.5) return null;
    if (H.holes.some((h) => h.seg === s && Math.hypot(h.s - a, h.c[1] - y) < Math.max(0.2, h.R - R * 0.75))) {
      return null;
    }
    const h = makeHole({
      c: [s.ax + f.u[0] * a, y, s.az + f.u[2] * a],
      u: f.u,
      v: [0, 1, 0],
      n: f.n,
      R,
      box: [-a, f.L - a, y0 + 0.06 - y, y1 - y],
      seed: seedOf(x, y, z),
    });
    h.seg = s;
    h.s = a;
    carver.cut(h);
    (s.holes ||= []).push(h);
    H.holes.push(h);
    open(H, h);
    redraw(H);
    note(x, z);
    // балконы и решётки в проломе
    city.extra.every(x, z, R + 1.2, (F, q) => {
      const dx = F[q + 1] - h.c[0], dz = F[q + 3] - h.c[2], d = dx * f.n[0] + dz * f.n[2];
      if (Math.abs(d) < 1.6 && within(h, dx * f.u[0] + dz * f.u[2], F[q + 2] + 0.8 - y, 1.1)) off(F, q);
    });
    api.wiped?.((p) => {
      const dx = p.x - h.c[0], dz = p.z - h.c[2];
      return Math.abs(dx * f.n[0] + dz * f.n[2]) < 0.4 && within(h, dx * f.u[0] + dz * f.u[2], p.y - y, 1.08);
    });
    if (!quiet) {
      rubble(V(...h.c).add(V(...f.n).multiplyScalar(0.2)), V(...f.n), R, k, H.tone);
      audio.hit('crash', V(...h.c), 3 + R * 3);
    }
    if (mine) api.tell(20 + i, x, z, f.n[0], f.n[2], y);
    return h;
  }
  const extras = []; // что убрали из мелочей: вернём при починке
  const off = (F, q) => {
    extras.push([F, q, F[q]]);
    F[q] = -1;
    city.extra.redo();
  };

  // ── яма ──
  const dip = (x, z) => {
    let d = 0;
    for (const p of pits) {
      const l = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (l < p.r2) d = Math.max(d, p.d * (1 - l / p.r2));
    }
    return d;
  };
  const H0 = G.height;
  api.lawn.bare = (x, z) =>
    events.length > 0 && (pits.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < p.r2 * 1.5) ||
      (houses || []).some((h) =>
        h.down && x > h.x0 - 3 && x < h.x1 + 3 && z > h.z0 - 3 && z < h.z1 + 3 && edge(h, x, z) < 2.4
      ));
  G.height = (x, z) => pits.length ? H0(x, z) - dip(x, z) : H0(x, z);
  world.ground = G.height;
  function pit(x, z, R, { mine = true, quiet = false } = {}) {
    const i = nearest(PIT, R);
    [x, z, R] = [round(x), round(z), PIT[i]];
    if (
      pits.length > 60 || relief.depth(x, z) > 0.05 ||
      near(x, z, 0.4).some((h) => !h.down && (inside(x, z, h.ring) || edge(h, x, z) < 0.6))
    ) return false;
    if (pits.some((p) => Math.hypot(p.x - x, p.z - z) < Math.max(0.5, p.R * 0.7))) return false;
    if (world.platformsAt(x, z).some((p) => Math.hypot(p.x - x, p.z - z) < 1 && p.y > 0.1)) return false;
    const y = H0(x, z),
      h = makeHole({
        c: [x, y, z],
        u: [1, 0, 0],
        v: [0, 0, 1],
        n: [0, 1, 0],
        R,
        din: 1.5,
        dout: 0.5,
        rag: 0.24,
        seed: seedOf(x, 0, z),
      }),
      tops = [];
    if (!carver.cut(h, true, tops)) return false;
    const P = h.poly, N = P.length, r = rng(seedOf(x, 1, z)), deep1 = R * 0.38, E = (a, b) => relief.at(x + a, z + b);
    const known = tops.filter((q) => q !== undefined);
    if (!known.length) return false;
    const mean = known.reduce((s, q) => s + q, 0) / known.length, hard = Math.max(G.roadAt(x, z), G.walkAt(x, z)) > 0.4;
    // точка чаши: k доля радиуса; край ложится ровно на срез асфальта
    const ring = (k, f) =>
      P.map(([a, b], j) => {
        const q = k > 1 ? k * r.range(0.93, 1.1) : k * (k < 1 ? r.range(0.9, 1.08) : 1), A = a * q, B = b * q;
        return [
          x + A,
          (tops[j] ?? mean) * Math.min(1, k * 1.2) + mean * (1 - Math.min(1, k * 1.2)) + f() - E(A, B),
          z + B,
        ];
      });
    const pn = pen(),
      L = [
        [ring(hard ? 1.24 : 1.42, () => 0.012), hard ? '#454340' : '#4d3f2f'],
        [ring(hard ? 1.08 : 1.14, () => 0.02 + r() * 0.06 * R), hard ? '#3f3a34' : '#5d4c39'],
        [ring(1, () => 0.004), hard ? '#2b2a29' : '#4a3725'],
        [ring(0.97, () => -0.09), hard ? '#35332f' : '#46331f'],
        [ring(0.86, () => -deep1 * 0.42), hard ? '#7b7263' : '#4f3a25'],
        [ring(0.6, () => -deep1 * (0.8 + r() * 0.12)), hard ? '#574b3e' : '#4f3c29'],
        [ring(0.28, () => -deep1 * (0.95 + r() * 0.1)), hard ? '#40372d' : '#3a2c1f'],
      ];
    for (let m = 1; m < L.length; m++) {
      const [A, ca] = L[m - 1], [B, cb] = L[m];
      for (let j = 0; j < N; j++) {
        const q = (j + 1) % N, k = r.range(0.8, 1.15);
        pn.quad(A[j], A[q], B[q], B[j], pn.col(ca, k), pn.col(cb, k));
      }
    }
    const last = L.at(-1)[0], mid = [x, mean - deep1 - E(0, 0), z];
    for (let j = 0; j < N; j++) pn.tri(last[j], last[(j + 1) % N], mid, pn.col('#33251a', r.range(0.85, 1.1)));
    const mesh = pn.mesh(pitM), stones = [];
    for (let j = 0; j < (lite ? 6 : 16) * R; j++) { // куски асфальта и земли вокруг
      const a = r() * 6.283,
        l = R * r.range(0.75, 2.1),
        s = r.range(0.06, 0.24) * (l < R * 1.3 ? 1.4 : 0.8),
        X = Math.cos(a) * l,
        Z = Math.sin(a) * l;
      if (l < R * 0.98) continue;
      const g = bits[j % 5].clone().scale(s, s * 0.7, s).rotateX(r.range(-0.5, 0.5)).rotateY(r() * 6).translate(
        x + X,
        mean - E(X, Z) + s * 0.12,
        z + Z,
      );
      const c = g.attributes.color, t = pn.col(hard && r() < 0.7 ? '#383736' : '#5a4632', r.range(0.8, 1.2));
      for (let q = 0; q < c.count; q++) c.setXYZ(q, ...t);
      stones.push(g);
    }
    if (hard) { // край ломается плитами: одни встали дыбом, другие съехали в яму
      for (let j = 0; j < N; j++) {
        const [a, b] = P[j], l = Math.hypot(a, b), out = r() < 0.6, k = out ? r.range(1.02, 1.22) : r.range(0.72, 0.9);
        const w1 = R * r.range(0.2, 0.42),
          an = Math.atan2(b / l, a / l),
          X = a * k,
          Z = b * k,
          tilt = out ? r.range(0.15, 0.6) : r.range(-0.9, -0.5);
        const g = box(w1, 0.09, w1 * r.range(0.8, 1.5), 0, 0, 0, '#3a3938').rotateY(r.range(-0.4, 0.4)).rotateZ(tilt)
          .rotateY(-an)
          .translate(x + X, mean - E(X, Z) + (out ? Math.sin(tilt) * w1 * 0.4 + 0.03 : -deep1 * (1 - k) * 2.2), z + Z);
        const c = g.attributes.color, t = pn.col('#403f3d', r.range(0.8, 1.15));
        for (let q = 0; q < c.count; q++) c.setXYZ(q, ...t);
        stones.push(g);
      }
    }
    let dirt = null;
    if (stones.length) {
      dirt = new THREE.Mesh(merge(stones), mat);
      dirt.receiveShadow = true;
      dirt.matrixAutoUpdate = false;
      scene.add(dirt);
    }
    api.lawn.redo(x, z, R * 1.3);
    pits.push({ x, z, R, r2: (R * 0.98) ** 2, d: deep1, mesh, dirt });
    note(x, z);
    if (!quiet) {
      const c = V(x, y, z);
      fx.burst(c, Math.round(30 * R), {
        color: hard ? '#3a3835' : '#5a4632',
        spread: [R * 0.4, 0.1, R * 0.4],
        vel: [0, 5, 0],
        kick: 3.4,
        size: 0.09,
      });
      for (let j = 0; j < R * 8; j++) {
        boom.puff(
          boom.kinds.DUST,
          x + R0(R * 0.5),
          y + 0.3,
          z + R0(R * 0.5),
          R0(2),
          1.5 + Math.random() * 3,
          R0(2),
          0.4,
          1.4 + R * 0.5,
          1 + Math.random() * 1.4,
        );
      }
    }
    if (mine) api.tell(30, x, z, 0, 1, R);
    return true;
  }

  // ── всё остальное: гаражи, заборы, площадки, киоски, остановки ──
  const bare = []; // стены, крыши и столбы, которых больше нет
  // заборы и гаражи склеены в одну сетку с домами: у самих домов ничего не берём, их режет hole
  const inHouse = (x, z, junk = true) =>
    near(x, z, junk ? 0 : 1.6).some((h) => {
      if (h.down) return false;
      const e = edge(h, x, z), i = inside(x, z, h.ring);
      return junk ? i && e > 0.45 : i || e < 1.6;
    });
  function sweep(x, y, z, r, { mine = true, quiet = false } = {}) {
    [x, z, r] = [round(x), round(z), round(r)];
    const c = V(x, y, z), L = carver.shatter(c, r, inHouse, H0).sort((a, b) => b.tris.length - a.tris.length);
    let n = L.length;
    city.extra.every(x, z, r * 0.85, (F, q) => { // городская мелочь лежит карточками
      if (Math.abs(F[q + 2] - y) > 3 || inHouse(F[q + 1], F[q + 3])) return;
      n++;
      off(F, q);
      if (!quiet) {
        fx.burst(V(F[q + 1], y + 0.5, F[q + 3]), 14, {
          color: '#77736b',
          spread: [0.5, 0.4, 0.5],
          vel: [0, 2, 0],
          kick: 2.4,
          size: 0.07,
        });
      }
    });
    if (!n) return 0;
    const size = (e) => Math.hypot(...[0, 1, 2].map((k) => e.max[k] - e.min[k]));
    const hit = (px, pz, m) =>
      L.some((e) => px > e.min[0] - m && px < e.max[0] + m && pz > e.min[2] - m && pz < e.max[2] + m);
    for (const i of world.wallsAlong(x - r, z - r, x + r, z + r).slice()) {
      const s = world.segs[i];
      if (
        !s || s.car || s.moving || s.room || s.y0 > y + 5 || owner(s) || inHouse((s.ax + s.bx) / 2, (s.az + s.bz) / 2)
      ) continue;
      const l = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1,
        ux = (s.bx - s.ax) / l,
        uz = (s.bz - s.az) / l,
        t = (x - s.ax) * ux + (z - s.az) * uz,
        d = Math.hypot(x - s.ax - ux * t, z - s.az - uz * t);
      if (d > r) continue;
      const w = Math.sqrt(r * r - d * d), a0 = Math.max(0, t - w), a1 = Math.min(l, t + w);
      if (a1 <= a0 || !hit(s.ax + ux * (a0 + a1) / 2, s.az + uz * (a0 + a1) / 2, 0.6)) continue;
      if (a1 - a0 > l * 0.6) {
        bare.push([s, s.y1, s.cam]);
        s.y1 = -9;
        s.cam = false;
      } else {
        bare.push([s, s.y1, s.cam]);
        (s.gaps ||= []).push([a0, a1, -9, 99]);
        (s.holes ||= []).push({ s: (a0 + a1) / 2, c: [0, 0, 0], R: 9, poly: [], all: [a0, a1] });
      }
    }
    for (const o of world.circles.slice()) {
      if (o.off || o.loose || o[2] > 0.4 || Math.hypot(o[0] - x, o[1] - z) > r || !hit(o[0], o[1], 0.08)) continue;
      bare.push([o, 0, 'post']);
      world.removeCircle(o);
    }
    for (const s of world.surfs) {
      if (
        s.at || s.y < 0.5 || s.y > y + 9 || (s.x1 - s.x0) * (s.z1 - s.z0) > 45 ||
        !hit((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, 0.5) ||
        inHouse((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2)
      ) continue;
      bare.push([s, s.y, 'roof']);
      s.y = -9;
    }
    note(x, z);
    if (!quiet) {
      let left = lite ? 9 : 26;
      for (const e of L.sort((a, b) => size(b) - size(a))) {
        if (!left-- || size(e) < 0.12) break;
        const m = carver.chip(e),
          h = [0, 1, 2].map((k) => Math.max(0.03, (e.max[k] - e.min[k]) / 2)),
          M = clamp(size(e) * 0.7, 0.15, 3),
          p = m.position,
          dx = p.x - x,
          dz = p.z - z,
          l = Math.hypot(dx, dz) || 1,
          F = (2 + Math.random() * 5) * clamp(r / 2, 0.4, 1.4) * (1.2 - clamp(l / r, 0, 1) * 0.6);
        m.castShadow = size(e) > 0.7;
        const b = loose.add(m, { h, m: M, ttl: 40 + Math.random() * 50, mu: 0.6, e: 0.18, snd: 'thump' });
        b.v.set((dx / l) * F + R0(1), 1.5 + Math.random() * F * 0.8, (dz / l) * F + R0(1));
        b.w.set(R0(7), R0(7), R0(7));
        b.sleep = false;
        b.still = 0;
      }
      for (let i = 0; i < r * (lite ? 3 : 6); i++) {
        boom.puff(
          boom.kinds.DUST,
          x + R0(r * 0.6),
          y + 0.3 + Math.random(),
          z + R0(r * 0.6),
          R0(1.6),
          0.8 + Math.random(),
          R0(1.6),
          0.4,
          1.4 + r * 0.4,
          1 + Math.random() * 1.4,
        );
      }
      audio.hit('crash', c, 3 + r * 2);
    }
    if (mine) api.tell(32, x, z, 0, 1, r);
    return n;
  }

  // ── дом складывается ──
  const need = (H) => clamp(Math.round((H.area * H.lv) / 1500) + (H.lv > 2 ? 2 : 1), 1, 7);
  function collapse(H, x, z, { mine = true, quiet = false } = {}) {
    if (H.down || H.main) return false;
    H.down = true;
    const mid = V(H.x, 0, H.z),
      rad = Math.hypot(H.x1 - H.x0, H.z1 - H.z0) / 2,
      by = near(H.x, H.z, rad + 4).filter((o) => o !== H && Math.hypot(o.x - H.x, o.z - H.z) < 200);
    // точка этого дома: внутри контура или снаружи не дальше балкона, и ближе, чем к соседу
    const own = (a, b, m = 1.9) => {
      if (inside(a, b, H.ring)) return true;
      const d = edge(H, a, b);
      return d < m && !by.some((o) => inside(a, b, o.ring) || edge(o, a, b) < d);
    };
    const B = {
        x: H.x,
        z: H.z,
        r: rad + 2,
        min: [H.x0 - 2.5, -3, H.z0 - 2.5],
        max: [H.x1 + 2.5, H.top + 9, H.z1 + 2.5],
      },
      sec = H.city ? new Set() : carver.sections((a, b) => edge(H, a, b) < 0.3),
      parts = carver.take(B, own, sec);
    for (const h of H.holes) h.seg.gaps = null;
    H.holes = [];
    H.rooms.clear();
    redraw(H);
    city.extra.every(H.x, H.z, rad + 3, (F, q) => own(F[q + 1], F[q + 3], 2.6) && off(F, q));
    // стен больше нет
    H.segs = [];
    for (const s of new Set([...world.segs, ...(city.hard || [])])) {
      if (s.car || s.moving || s.room) continue;
      if (
        Math.max(s.ax, s.bx) < H.x0 - 3 || Math.min(s.ax, s.bx) > H.x1 + 3 || Math.max(s.az, s.bz) < H.z0 - 3 ||
        Math.min(s.az, s.bz) > H.z1 + 3
      ) continue;
      if (!own(s.ax, s.az, 2.6) || !own(s.bx, s.bz, 2.6)) continue;
      if (owner(s) && owner(s) !== H) continue;
      H.segs.push([s, s.y1, s.cam]);
      s.y1 = -9;
      s.cam = false;
    }
    H.tops = [];
    for (const s of new Set([...world.surfs, ...(H.surf ? [H.surf] : [])])) {
      if (s.at || !inside((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, H.ring) && s !== H.surf && s.ring !== H.ring) continue;
      H.tops.push([s, s.y]);
      s.y = -9;
    }
    for (const w of visibility.walls) {
      if (edge(H, w.x, w.z) < 0.6 && w.top > 0) {
        H.segs.push([w, w.top, null]);
        w.top = -1e4;
      }
    }
    // куча
    const r = rng(seedOf(H.x, H.lv, H.z)),
      hi = clamp(0.8 + H.lv * 0.3, 0.9, 3.6) * clamp(Math.sqrt(H.area) / 12, 0.6, 1.15),
      ph = [r() * 6, r() * 6, r() * 6];
    const pile = (a, b) => {
      const d = edge(H, a, b), e = inside(a, b, H.ring) ? d + 2.4 : 2.4 - d;
      if (e <= 0) return 0;
      const t = Math.min(1, e / (hi * 1.9)),
        w = 0.72 + 0.2 * Math.sin(a * 0.55 + ph[0]) * Math.cos(b * 0.6 + ph[1]) +
          0.13 * Math.sin(a * 1.7 + b * 1.3 + ph[2]);
      return hi * (1 - (1 - t) ** 2) * w;
    };
    const ground = (a, b) => (city.inn(a, b) ? H0(a, b) : city.sag(a, b));
    const step = clamp(Math.sqrt(H.area) / 26, 1, 2.6),
      nx = Math.ceil((H.x1 - H.x0 + 6) / step),
      nz = Math.ceil((H.z1 - H.z0 + 6) / step),
      pn = pen(),
      Y = [];
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const a = H.x0 - 3 + i * step, b = H.z0 - 3 + j * step, h = pile(a, b);
        Y.push([a, h > 0 ? h + ground(a, b) + (h > 0.3 ? r.range(-0.12, 0.12) : 0) : -0.25, b, h]);
      }
    }
    // основа: пыль, кирпичная крошка и земля, цвет плавно гуляет от точки к точке
    const dust = ['#7f776b', '#8b8478', '#736a5d', '#80705f', '#948d82', '#6b6358'],
      N = nx + 1,
      tint = Y.map(() => pn.col(r.pick(dust), r.range(0.55, 0.85))),
      up = Y.map((e, k) => {
        const x0 = Y[k % N ? k - 1 : k], x1 = Y[k % N < nx ? k + 1 : k], z0 = Y[k - N] || e, z1 = Y[k + N] || e;
        const q = V(-(x1[1] - x0[1]) / (x1[0] - x0[0]), 1, -(z1[1] - z0[1]) / (z1[2] - z0[2])).normalize();
        return [q.x, q.y, q.z];
      }),
      normals = [];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * N + i;
        if (![k, k + 1, k + N, k + N + 1].some((e) => Y[e][3] > 0)) continue;
        for (const e of [k, k + N, k + N + 1, k, k + N + 1, k + 1]) {
          pn.P.push(Y[e][0], Y[e][1], Y[e][2]);
          pn.K.push(...tint[e]);
          normals.push(...up[e]);
        }
      }
    }
    H.pile = [pn.mesh(mat)];
    H.pile[0].geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    // куски панелей, плит и труб. Крупные лежат внахлёст, мелочь засыпает щели
    const slabs = [],
      n = Math.min(lite ? 110 : 900, Math.round(H.area / (lite ? 5 : 0.9))),
      paint = [0.62, 0.78, 0.9].map((k) =>
        '#' + H.tone.clone().multiplyScalar(k).lerp(C.set('#7d766b'), 0.3).getHexString()
      ),
      raw = ['#8b867d', '#79746b', '#9a958b', '#6d675e', '#827a6e'];
    for (let i = 0; i < n * 4 && slabs.length < n; i++) {
      const a = r.range(H.x0 - 2.4, H.x1 + 2.4), b = r.range(H.z0 - 2.4, H.z1 + 2.4), h = pile(a, b);
      if (h < 0.1) continue;
      const k = r(), y = h + ground(a, b), big = k < 0.26 && h > 0.6;
      if (k > 0.95) {
        slabs.push(
          box(0.05, r.range(1, 2.6), 0.05, a, y + 0.4, b, '#4a2f22', r.range(-1.2, 1.2), r() * 6, r.range(-1.2, 1.2)),
        );
        continue;
      }
      const w = big ? r.range(1.4, 3.2) : r.range(0.22, 0.95), t = big ? 0.42 : 0.8;
      slabs.push(
        box(
          w,
          big ? r.range(0.18, 0.26) : w * r.range(0.25, 0.6),
          w * r.range(0.45, 0.9),
          a,
          y + (big ? 0.12 : 0),
          b,
          r() < (big ? 0.5 : 0.25) ? r.pick(paint) : r.pick(raw),
          r.range(-t, t),
          r() * 6,
          r.range(-t, t),
        ),
      );
    }
    if (slabs.length) {
      const m = new THREE.Mesh(merge(slabs), mat);
      m.castShadow = m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      scene.add(m);
      H.pile.push(m);
    }
    const g = 2.6,
      big = H.ring.map((p) => {
        const l = Math.hypot(p[0] - H.x, p[1] - H.z) || 1;
        return [p[0] + ((p[0] - H.x) / l) * g, p[1] + ((p[1] - H.z) / l) * g];
      });
    world.surf(big, 0);
    H.heap = world.surfs.at(-1);
    H.heap.at = (a, b) => {
      const h = pile(a, b);
      return h > 0 ? h + ground(a, b) : -9;
    };
    note(H.x, H.z);
    api.lawn.redo(H.x, H.z, rad + 3);
    if (mine) api.tell(31, x, z, 0, 1, 0);
    if (quiet) {
      for (const [, L] of parts) L.length = 0;
      return true;
    }
    // падает кусками: дом режем поперёк, части идут вниз одна за другой, начиная от взрыва
    let e = [1, 0], best = 0;
    H.ring.forEach((p, i) => {
      const q = H.ring[(i + 1) % H.ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l > best) [best, e] = [l, [(q[0] - p[0]) / l, (q[1] - p[1]) / l]];
    });
    const U = H.ring.map((p) => p[0] * e[0] + p[1] * e[1]),
      u0 = Math.min(...U) - 2,
      u1 = Math.max(...U) + 2,
      K = clamp(Math.round((u1 - u0) / 13), 1, lite ? 4 : 8),
      S = Array.from({ length: K }, () => []);
    const slot = (a, b) => clamp(Math.floor(((a * e[0] + b * e[1] - u0) / (u1 - u0)) * K), 0, K - 1);
    for (const [s, L] of parts) {
      const P = Array.from({ length: K }, () => []);
      for (const T of L) {
        if (s.b) { // пролёт целиком: место его матрицы лежит в хвосте ряда
          const o = 6 + s.names.reduce((n, q) => n + q[1], 0);
          P[slot(T[0][o + 12], T[0][o + 14])].push(T);
          continue;
        }
        const i = T.map((q) => slot(q[0], q[2]));
        if (i[0] === i[1] && i[1] === i[2]) P[i[0]].push(T);
        else split(T, e, u0, (u1 - u0) / K, K, P);
      }
      P.forEach((Q, i) => Q.length && S[i].push(carver.mesh(s, Q)));
    }
    const from = slot(x, z);
    S.forEach((M, i) => {
      const uc = u0 + ((i + 0.5) * (u1 - u0)) / K, um = H.x * e[0] + H.z * e[1];
      falls.push({
        H,
        M,
        t: -0.25 - Math.abs(i - from) * 0.42,
        c: V(H.x + e[0] * (uc - um), 0, H.z + e[1] * (uc - um)),
        ax: V(r.range(-1, 1), 0, r.range(-1, 1)).normalize(),
        w: r.range(0.05, 0.13) * r.sign(),
        r: (u1 - u0) / K,
      });
    });
    for (const m of H.pile) {
      m.scale.y = 0.02;
      m.updateMatrix();
    }
    H.grow = -0.6;
    H.fell = 0.5 + K * 0.42;
    audio.hit('collapse', mid.set(x, 2, z));
    api.shake(2);
    crush(H, own);
    return true;
  }
  // треугольник через несколько частей дома: режем по границам
  function split(T, e, u0, w, K, P) {
    let L = [T];
    for (let i = 0; i < K && L.length; i++) {
      const u = u0 + (i + 1) * w, rest = [];
      for (const t of L) {
        const [a, b] = i === K - 1 ? [[t], []] : halve(t, (q) => u - q[0] * e[0] - q[2] * e[1]);
        for (const q of a) P[i].push(q);
        for (const q of b) rest.push(q);
      }
      L = rest;
    }
  }
  function crush(H, own) { // кто был внутри или под стеной
    for (const f of life.folk) {
      const q = f.g.position;
      if (q.x < H.x0 - 5 || q.x > H.x1 + 5 || q.z < H.z0 - 5 || q.z > H.z1 + 5 || !own(q.x, q.z, 4.5)) continue;
      const dx = q.x - H.x, dz = q.z - H.z, l = Math.hypot(dx, dz) || 1;
      life.knock(f, (dx / l) * 6, (dz / l) * 6, 'boom');
    }
    for (const o of api.cars()) if (own(o.pos.x, o.pos.z, 3)) boom.hurt(o, 60);
    if (own(api.p.x, api.p.z, 4)) {
      const dx = api.p.x - H.x, dz = api.p.z - H.z, l = Math.hypot(dx, dz) || 1;
      api.floor((dx / l) * 8, (dz / l) * 8, 'дом сложился на голову');
    }
  }

  const S = {
    carver,
    pits,
    events,
    get houses() {
      return list();
    },
    hole,
    pit,
    sweeping: sweep,
    collapse,
    owner,
    dip,
    // взрыв: k сила, set: заложен на месте (C4, динамит)
    blast(c, R, k, { mine = true, set = false } = {}) {
      if (!mine) return; // чужой взрыв ломает у себя и расскажет нам сам
      const E = clamp(R * k * 0.32, 1, 3.6), hit = new Map();
      for (const i of world.wallsAlong(c.x - E, c.z - E, c.x + E, c.z + E).slice()) {
        const s = world.segs[i], H = s && owner(s);
        if (!H || H.down) continue;
        const f = frame(s, H), a = clamp((c.x - s.ax) * f.u[0] + (c.z - s.az) * f.u[2], 0.1, f.L - 0.1);
        const x = s.ax + f.u[0] * a, z = s.az + f.u[2] * a, y = clamp(c.y + 0.35, Math.max(0, s.y0) + 0.1, s.y1 - 0.1);
        const d = Math.hypot(x - c.x, y - c.y - 0.35, z - c.z);
        if (d > E * 0.92) continue;
        const e = hit.get(H);
        hit.set(H, Math.min(e ?? 9, d));
        hole(s, x, y, z, Math.sqrt(E * E - d * d), { mine, k });
      }
      // внутри дома: под плитами заряд работает ещё лучше
      for (const H of near(c.x, c.z, 0)) {
        if (!H.down && !hit.has(H) && inside(c.x, c.z, H.ring) && c.y < H.top) hit.set(H, 0);
      }
      for (const [H] of hit) {
        if (!set && k < 1) continue;
        const n = need(H);
        H.dmg += set ? 1 : 0.5;
        if (H.main) {
          if (set) api.say('твой подъезд держится. несущие стены, братан');
        } else if (H.dmg >= n) setTimeout(() => collapse(H, c.x, c.z, { mine }), 350);
        else if (set) api.say(`дом трещит: ${Math.floor(H.dmg)} из ${n}`);
      }
      const y = G.height(c.x, c.z);
      if (c.y - y < 0.9) pit(c.x, c.z, clamp(R * k * 0.19, 0.7, 2.2), { mine });
    },
    // после взрыва, когда лавки и фонари уже сломались сами
    sweep(c, R, k, { mine = true } = {}) {
      if (mine && c.y - H0(c.x, c.z) < 3.5) sweep(c.x, c.y, c.z, clamp(R * k * 0.3, 0.8, 3.4));
    },
    takeSweep(x, z, _, __, r) {
      sweep(x, H0(x, z) + 0.6, z, Math.min(r, 3.4), { mine: false, quiet: api.quiet() });
      return true;
    },
    // пуля в стену: от нескольких попаданий рядом выламывает кусок
    shot(h, dmg) {
      const s = h.o;
      if (h.kind !== 'wall' || !s || s.room || owner(s)?.down) return;
      const key = Math.round(h.at.x * 1.6) + ',' + Math.round(h.at.y * 1.6) + ',' + Math.round(h.at.z * 1.6),
        q = soft.get(key) || { n: 0 };
      q.n += dmg;
      soft.delete(key);
      if (q.n < 95) {
        soft.set(key, q);
        if (soft.size > 60) soft.delete(soft.keys().next().value);
        return;
      }
      if (!owner(s)) { // забор, киоск, гараж
        if (h.at.y - H0(h.at.x, h.at.z) < 3.5) sweep(h.at.x, h.at.y, h.at.z, 0.5);
        return;
      }
      const f = frame(s, owner(s)),
        a = (h.at.x - s.ax) * f.u[0] + (h.at.z - s.az) * f.u[2],
        many = (s.holes || []).filter((e) => e.R < 1 && Math.hypot(e.s - a, e.c[1] - h.at.y) < 1.1).length;
      hole(s, h.at.x, h.at.y, h.at.z, many > 6 ? 1.25 : many > 2 ? 0.8 : dmg > 90 ? 0.8 : 0.38, { k: 0.5 });
    },
    // сломал другой игрок
    takeHole: (i) => (x, z, nx, nz, y) => {
      for (const j of world.wallsAlong(x - 0.6, z - 0.6, x + 0.6, z + 0.6).slice()) {
        const s = world.segs[j], H = s && owner(s);
        if (!H) continue;
        if (H.down) return true;
        const f = frame(s, H);
        if (f.n[0] * nx + f.n[2] * nz < 0.9 || y < Math.max(0, s.y0) || y > s.y1) continue;
        if (distSeg(x, z, [s.ax, s.az], [s.bx, s.bz]) > 0.5) continue;
        hole(s, x, y, z, SIZE[i], { mine: false, quiet: api.quiet() });
        return true;
      }
      return false;
    },
    takePit(x, z, _, __, R) {
      pit(x, z, R, { mine: false, quiet: api.quiet() });
      return true;
    },
    takeHouse(x, z) {
      const L = near(x, z, 3).filter((h) => !h.main).sort((a, b) =>
        (inside(x, z, a.ring) ? 0 : edge(a, x, z)) - (inside(x, z, b.ring) ? 0 : edge(b, x, z))
      );
      if (!L.length) return false;
      collapse(L[0], x, z, { mine: false, quiet: api.quiet() });
      return true;
    },
    heal() {
      if (!events.length) return;
      carver.heal();
      for (const [F, q, k] of extras.splice(0)) F[q] = k;
      city.extra.redo();
      for (const f of falls.splice(0)) f.M.forEach(wipe);
      for (const p of pits.splice(0)) {
        wipe(p.mesh);
        wipe(p.dirt);
      }
      for (const H of list()) {
        for (const h of H.holes) h.seg.holes = h.seg.gaps = null;
        for (const [s, y, cam] of H.segs || []) {
          if (cam === null) s.top = y;
          else {
            s.y1 = y;
            s.cam = cam;
            s.holes = s.gaps = null;
          }
        }
        for (const [s, y] of H.tops || []) s.y = y;
        H.pile?.forEach(wipe);
        H.pile = H.segs = H.tops = null;
        H.holes = [];
        H.rooms.clear();
        H.dmg = 0;
        H.down = false;
        redraw(H);
      }
      for (const [s, y, how] of bare.splice(0).reverse()) {
        if (how === 'post') world.circles.push(s);
        else if (how === 'roof') s.y = y;
        else {
          s.y1 = y;
          s.cam = how;
          s.gaps = s.holes = null;
        }
      }
      for (const s of inner.splice(0)) world.removeSeg(s);
      world.plats = world.plats.filter((q) => !q.wreck);
      world.surfs = world.surfs.filter((s) => !s.at || s.keep); // пандус и мост остаются
      for (const e of events.splice(0)) api.lawn.redo(e.x, e.z, 3);
      soft.clear();
      visibility.dirty();
    },
    update(dt) {
      if (!events.length) return;
      carver.update();
      for (let i = falls.length - 1; i >= 0; i--) {
        const f = falls[i], { H } = f;
        f.t += dt;
        const t = Math.max(0, f.t), y = 0.6 * t + 3.1 * t * t, k = Math.min(1, t / 2), sh = f.t < 0 ? 0.03 : 0.08;
        q0.setFromAxisAngle(f.ax, f.w * k * k);
        m0.makeRotationFromQuaternion(q0).setPosition(f.c.x + R0(sh), -y, f.c.z + R0(sh)).multiply(
          m1.makeTranslation(-f.c.x, 0, -f.c.z),
        );
        for (const m of f.M) {
          m.matrix.copy(m0);
          m.matrixWorldNeedsUpdate = true;
          m.frustumCulled = false;
        }
        if (Math.random() < dt * (lite ? 14 : 34)) {
          const a = Math.random() * 6.283,
            l = f.r * (0.4 + Math.random() * 0.5),
            h = t > 0.3 ? Math.random() * 3 : Math.random() * H.top * 0.6;
          boom.puff(
            boom.kinds.DUST,
            f.c.x + Math.cos(a) * l,
            h,
            f.c.z + Math.sin(a) * l,
            Math.cos(a) * 5,
            0.8 + Math.random() * 1.6,
            Math.sin(a) * 5,
            1.6,
            6.5,
            3 + Math.random() * 3,
          );
        }
        if (y > H.top + 6) {
          f.M.forEach(wipe);
          falls.splice(i, 1);
          api.shake(clamp(2.4 - Math.hypot(api.p.x - f.c.x, api.p.z - f.c.z) * 0.02, 0, 2));
          api.shadows();
        }
      }
      for (const H of list()) {
        if (H.grow === undefined || !H.pile) continue;
        H.grow += dt;
        const k = clamp(H.grow / (H.fell + 1.2), 0.02, 1);
        for (const m of H.pile) {
          m.scale.y = 1 - (1 - k) ** 2;
          m.updateMatrix();
          m.matrixWorldNeedsUpdate = true;
        }
        if (k === 1) {
          H.grow = undefined;
          api.shadows();
        }
      }
      let all = true;
      for (const e of events) {
        e.t += dt;
        if (e.t < HEAL || Math.hypot(e.x - api.p.x, e.z - api.p.z) < FAR) all = false;
      }
      if (all) S.heal();
    },
    stat: () => ({ ...carver.stat(), events: events.length, falls: falls.length }),
  };
  const q0 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4();
  return S;
}
