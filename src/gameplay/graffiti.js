import * as THREE from 'three';
import { box, canvas, clamp, merge, paint, tex } from '../core/utils.js';
import { extent } from '../render/surface.js';
import { makeSkin } from './skin-paint.js';

// Граффити: баллоны и маркеры. Линия хранится точками в плоскости стены, а не картинкой:
// её легко сохранить, послать другим и перерисовать, когда подошёл ближе.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export const CAN = 19;
export const PEN = 20;
export const paints = (m) => m === CAN || m === PEN;
// r радиус в метрах, a плотность одного пшика, gap шаг, drip сколько держать на месте до потёка
export const TOOLS = [
  { t: 'тонкий', r: 0.011, core: 0.55, a: 0.62, gap: 0.3, drip: 12 },
  { t: 'обычный', r: 0.027, core: 0.35, a: 0.42, gap: 0.26, drip: 9 },
  { t: 'толстый', r: 0.056, core: 0.42, a: 0.44, gap: 0.22, drip: 6 },
  { t: 'широкий', r: 0.12, core: 0.3, a: 0.34, gap: 0.16, drip: 14, fan: 0.34 },
  { t: 'тонкий', r: 0.006, pen: 1 },
  { t: 'толстый', r: 0.026, pen: 2 },
  { t: 'сквизер', r: 0.021, pen: 1, drip: 2 },
];
export const CAPS = { [CAN]: [0, 1, 2, 3], [PEN]: [4, 5, 6] };
export const COLORS = [
  ['чёрный', '#111214'],
  ['серый', '#6f7477'],
  ['хром', '#c4cacd'],
  ['белый', '#f2f1ec'],
  ['бордо', '#5e1420'],
  ['красный', '#c8201c'],
  ['оранжевый', '#ee6a12'],
  ['жёлтый', '#f6c90e'],
  ['лимонный', '#e4ee2e'],
  ['салатовый', '#8fd12a'],
  ['зелёный', '#1f8a3a'],
  ['хаки', '#59603a'],
  ['мятный', '#7fd8b8'],
  ['бирюза', '#0f9da3'],
  ['голубой', '#4db4ee'],
  ['синий', '#1746b8'],
  ['тёмно-синий', '#16224f'],
  ['фиолетовый', '#5b2a9c'],
  ['сирень', '#b58ae0'],
  ['розовый', '#f77fb4'],
  ['маджента', '#d3137c'],
  ['персик', '#f5b48a'],
  ['коричневый', '#6a3f22'],
  ['золото', '#b8912f'],
];
const KEY = 'rayon.graffiti', HEAD = 13, MAX = 1400, PTS = 38;
const hash = (a, b, c) => {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

// ── сами вещи: баллон и маркер ──
export const paintModel = (m) => {
  const lathe = (P, n = 18) => new THREE.LatheGeometry(P.map((q) => new THREE.Vector2(...q)), n);
  const tint = new THREE.MeshStandardMaterial({ color: '#c8201c', roughness: 0.35, metalness: 0.15 }),
    body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.35 });
  const g = new THREE.Group();
  if (m === CAN) {
    g.add(
      new THREE.Mesh(
        lathe([[0.0325, 0.03], [0.0325, 0.128], [0.0325, 0.128], [0.0305, 0.138], [0.0245, 0.147]]),
        tint,
      ),
      new THREE.Mesh(
        merge([
          paint(
            lathe([[0, 0], [0.031, 0], [0.0335, 0.003], [0.0335, 0.007], [0.0325, 0.009], [0.0325, 0.03]]),
            '#b9bec1',
          ),
          paint(lathe([[0.0327, 0.058], [0.0329, 0.059], [0.0329, 0.096], [0.0327, 0.097]]), '#ece9e0'),
          paint(
            lathe([[0.0245, 0.147], [0.0255, 0.149], [0.0245, 0.152], [0.013, 0.153], [0.007, 0.157], [0, 0.157]]),
            '#aeb4b8',
          ),
          paint(lathe([[0, 0.155], [0.0085, 0.155], [0.0085, 0.171], [0.0072, 0.174], [0, 0.174]], 14), '#f4f2ec'),
          box(0.004, 0.004, 0.003, 0, 0.167, -0.0085, '#16181a'),
          box(0.03, 0.006, 0.0008, 0, 0.084, -0.0329, '#16181a'),
          box(0.021, 0.004, 0.0008, 0, 0.074, -0.0329, '#7b7f82'),
        ]),
        body,
      ),
    );
  } else {
    g.add(
      new THREE.Mesh(lathe([[0.0118, 0.012], [0.0118, 0.088]], 14), tint),
      new THREE.Mesh(
        merge([
          paint(lathe([[0, 0], [0.0108, 0], [0.0118, 0.002], [0.0118, 0.012]], 14), '#16181a'),
          paint(lathe([[0.0118, 0.088], [0.0112, 0.098], [0.0078, 0.106], [0.0078, 0.114], [0, 0.114]], 14), '#e9e7df'),
          box(0.0052, 0.013, 0.011, 0, 0.119, 0, '#2a2320'),
        ]),
        body,
      ),
    );
  }
  g.userData.tint = tint;
  g.traverse((o) => {
    o.castShadow = true;
    o.frustumCulled = false;
  });
  return g;
};

export function makeGraffiti({ scene, world, autos, cast, audio, fx, lite, api }) {
  const TS = 1.6, PX = lite ? 384 : 512, LIVE = lite ? 14 : 40, SEE = lite ? 42 : 85, K = PX / TS;
  // ── чем рисую сейчас ──
  const now = { [CAN]: { cap: 2, color: 5, own: '#c8201c' }, [PEN]: { cap: 1, color: 0, own: '#111214' } };
  let me = 0;
  try {
    const q = JSON.parse(localStorage.getItem('rayon.paint') || 'null');
    for (const m of [CAN, PEN]) {
      const o = q?.[m];
      if (!o) continue;
      now[m].cap = clamp(o.cap | 0, 0, CAPS[m].length - 1);
      now[m].color = clamp(o.color | 0, -1, COLORS.length - 1);
      if (/^#[0-9a-f]{6}$/i.test(o.own)) now[m].own = o.own;
    }
    me = +localStorage.getItem('rayon.tagger') || 0;
  } catch { /* хранилища нет */ }
  if (!Number.isInteger(me) || me < 1) me = 1 + Math.floor(Math.random() * 1e9);
  const keep = () => {
    try {
      localStorage.setItem('rayon.paint', JSON.stringify(now));
      localStorage.setItem('rayon.tagger', me);
    } catch { /* хранилища нет */ }
  };
  keep();
  const hex = (m) => (now[m].color < 0 ? now[m].own : COLORS[now[m].color][1]);

  // ── краска ложится на прозрачные плитки 1.6 × 1.6 м; живут только ближние ──
  const geo = new THREE.PlaneGeometry(TS, TS);
  const cover = (map) => {
    const m = new THREE.MeshStandardMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      roughness: 0.62,
      metalness: 0,
    });
    // цвет в картинке умножен на прозрачность: делим обратно, иначе у линий чёрная кайма
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <map_fragment>',
        `vec4 inkT = texture2D(map, vMapUv);
        if (inkT.a < .006) discard;
        vec3 inkC = min(inkT.rgb / inkT.a, 1.);
        inkC = mix(inkC / 12.92, pow((inkC + .055) / 1.055, vec3(2.4)), step(.04045, inkC));
        diffuseColor.rgb *= inkC;
        diffuseColor.a *= inkT.a * .9;`,
      );
    };
    m.customProgramCacheKey = () => 'graffiti';
    return m;
  };
  { // невидимая плитка: материал готовится на загрузке, и первый пшик не подвисает
    const m = new THREE.Mesh(geo, cover(tex(canvas(4)[0], { srgb: false, repeat: false })));
    m.visible = false;
    m.receiveShadow = true;
    scene.add(m);
  }
  const planes = new Map(), store = [], seen = new Set(), live = [];
  const num = (v) => Math.round(v);
  const plane = (c) => {
    const k = c.slice(2, 9).join();
    let P = planes.get(k);
    if (P) return P;
    const a = c[4] / 1000 * Math.PI / 180, n = V(Math.sin(a), 0, Math.cos(a));
    P = {
      k,
      n,
      x: V(n.z, 0, -n.x),
      A: V(c[2] / 1000, 0, c[3] / 1000),
      u0: c[5] / 1000,
      u1: c[6] / 1000,
      y0: c[7] / 1000,
      y1: c[8] / 1000,
      room: c[5] === -4000 && c[6] === 4000,
      list: [],
      cells: new Map(),
    };
    planes.set(k, P);
    return P;
  };
  const mid = V(), m4 = new THREE.Matrix4();
  const tile = (P, cell) => {
    const [ca, g] = canvas(PX), map = tex(ca, { srgb: false, repeat: false, aniso: 4 });
    map.premultiplyAlpha = true;
    const mesh = new THREE.Mesh(geo, cover(map));
    mesh.position.copy(P.A).addScaledVector(P.x, (cell.i + 0.5) * TS).addScaledVector(P.n, P.room ? 0.006 : 0.021);
    mesh.position.y = (cell.j + 0.5) * TS;
    mesh.quaternion.setFromRotationMatrix(m4.makeBasis(P.x, UP, P.n));
    mesh.renderOrder = 1;
    mesh.receiveShadow = true;
    mesh.userData.live = true;
    scene.add(mesh);
    const T = { P, cell, g, map, mesh };
    cell.T = T;
    live.push(T);
    g.setTransform(K, 0, 0, -K, -cell.i * PX, (cell.j + 1) * PX);
    for (const c of P.list) draw(c, 0, [T]);
    return T;
  };
  const drop = (T) => {
    T.cell.T = null;
    T.mesh.removeFromParent();
    T.mesh.material.dispose();
    T.map.dispose();
    T.g.canvas.width = 1;
    live.splice(live.indexOf(T), 1);
  };
  const dabs = new Map();
  // пятно от кэпа: плотная середина, мягкий край и пыль вокруг
  const dab = (t, col) => {
    const k = t + col;
    let s = dabs.get(k);
    if (s) return s;
    const o = TOOLS[t],
      [c, g] = canvas(96),
      R = 48 / 1.6,
      rgb = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16));
    const q = g.createRadialGradient(48, 48, R * o.core, 48, 48, R * 1.12);
    q.addColorStop(0, `rgba(${rgb},1)`);
    q.addColorStop(0.55, `rgba(${rgb},.5)`);
    q.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = q;
    g.fillRect(0, 0, 96, 96);
    g.fillStyle = col;
    for (let i = 0; i < 46; i++) {
      const a = hash(i, 1, t) * 6.283, l = R * (0.75 + hash(i, 2, t) ** 1.6 * 0.8);
      g.globalAlpha = 0.25 + hash(i, 3, t) * 0.5;
      g.fillRect(48 + Math.cos(a) * l, 48 + Math.sin(a) * l, 1.4, 1.4);
    }
    if (dabs.size > 60) dabs.delete(dabs.keys().next().value);
    dabs.set(k, s = c);
    return s;
  };
  // точки → метры, где стоял на месте, какие плитки задеты
  const open = (c) => {
    const o = {
      c,
      id: c[0],
      by: c[1],
      t: c[9],
      w: c[10] / 100,
      col: '#' + c[11].toString(16).padStart(6, '0'),
      q: [],
      st: [],
      an: [],
      P: plane(c),
      u: 0,
      v: 0,
    };
    for (let i = HEAD; i + 1 < c.length; i += 2) grow(o, c[i], c[i + 1]);
    return o;
  };
  const grow = (o, du, dv) => {
    o.u += du;
    o.v += dv;
    const u = o.u / 1000, v = o.v / 1000, l = o.q.at(-1), T = TOOLS[o.t], R = T.r * o.w * 1.6 + 0.01;
    // стоит на месте, пока не отошёл от точки, где остановился
    const an = o.an.at(-1), stay = an && Math.hypot(u - an[0], v - an[1]) < T.r * 0.5;
    o.st.push(l ? (stay ? o.st.at(-1) + 1 : 0) : o.c[12]);
    o.an.push(stay ? an : [u, v]);
    o.q.push([u, v]);
    const cells = o.P.cells;
    for (let i = Math.floor((u - R) / TS); i <= Math.floor((u + R) / TS); i++) {
      for (let j = Math.floor((v - R - (T.drip ? 0.42 : 0)) / TS); j <= Math.floor((v + R) / TS); j++) {
        const k = i + ',' + j;
        if (!cells.has(k)) cells.set(k, { i, j, T: null });
      }
    }
  };
  const near = (T, u, v, R, dn) => {
    const x = T.cell.i * TS, y = T.cell.j * TS;
    return u + R > x && u - R < x + TS && v + R > y && v - R - dn < y + TS;
  };
  function draw(o, from, tiles) {
    const T = TOOLS[o.t], r = T.r * o.w, P = o.P;
    for (const L of tiles) {
      const g = L.g;
      let hot = false;
      for (let i = from; i < o.q.length; i++) {
        const [u, v] = o.q[i], [a, b] = o.q[Math.max(0, i - 1)], far = Math.hypot(u - a, v - b);
        if (!near(L, (u + a) / 2, (v + b) / 2, far / 2 + r * 1.7 + 0.01, T.drip ? 0.42 : 0)) continue;
        if (!hot) {
          hot = true;
          g.save();
          g.beginPath();
          g.rect(P.u0, P.y0, P.u1 - P.u0, P.y1 - P.y0);
          g.clip();
          g.fillStyle = g.strokeStyle = o.col;
          g.lineCap = g.lineJoin = 'round';
        }
        if (T.pen) {
          g.globalAlpha = 0.97;
          if (T.pen === 2) { // скошенное перо под 45°: буквы сами выходят с нажимом
            const w = r * 0.7071, e = r * 0.12;
            g.lineWidth = e * 2;
            g.beginPath();
            g.moveTo(a - w, b - w);
            g.lineTo(a + w, b + w);
            g.lineTo(u + w, v + w);
            g.lineTo(u - w, v - w);
            g.closePath();
            g.fill();
            g.stroke();
          } else {
            g.lineWidth = r * 2;
            g.beginPath();
            g.moveTo(a, b);
            g.lineTo(u + 1e-5, v);
            g.stroke();
          }
        } else {
          const s = dab(o.t, o.col), R = r * 1.6, H = R * (T.fan || 1), n = Math.max(1, Math.ceil(far / (r * T.gap)));
          g.globalAlpha = T.a;
          for (let j = i && far ? 1 : n; j <= n; j++) {
            const k = j / n, h = (hash(o.id % 997, i, j) - 0.5) * r * 0.14;
            g.drawImage(s, a + (u - a) * k - R + h, b + (v - b) * k - H - h, R * 2, H * 2);
          }
        }
        if (T.drip) { // держал на месте или густо налил: потекло
          const st = o.st[i] - T.drip, z = hash(o.id % 997, i, 5), mop = T.pen && z < 0.07 && far > 0;
          if (st > 0 || mop) {
            const top = mop ? 0 : Math.min(0.36, (st - 1) * 0.016),
              end = mop ? 0.04 + z * 2.4 : Math.min(0.36, st * 0.016),
              [au, av] = mop ? [u, v] : o.an[i],
              x = au + (mop ? 0 : (hash(Math.round(au * 50), Math.round(av * 50), 7) - 0.5) * r * 0.5),
              y = av - r * 0.3;
            g.globalAlpha = 0.95;
            g.lineWidth = clamp(r * 0.24, 0.0045, 0.009);
            g.beginPath();
            g.moveTo(x, y - top);
            g.lineTo(x, y - end - 1e-5);
            g.stroke();
          }
        }
      }
      if (hot) {
        g.restore();
        L.map.needsUpdate = true;
      }
    }
  }
  const lit = (P) => live.filter((T) => T.P === P);

  // ── память ──
  let dirty = 0;
  const put = (o) => {
    seen.add(o.by + ':' + o.id);
    o.P.list.push(o);
    store.push(o);
    dirty = 3;
    if (store.length > MAX) forget(store.slice(0, 60));
  };
  const forget = (L) => {
    const gone = new Set(L), P0 = new Set(L.map((o) => o.P));
    for (let i = store.length - 1; i >= 0; i--) if (gone.has(store[i])) store.splice(i, 1);
    for (const P of P0) {
      for (const T of lit(P)) drop(T);
      P.list = P.list.filter((o) => !gone.has(o));
      if (!P.list.length && cur?.P !== P) planes.delete(P.k);
    }
    dirty = 1;
  };
  const save = () => {
    let L = store.map((o) => o.c);
    for (let i = 0; i < 4; i++) {
      try {
        localStorage.setItem(KEY, JSON.stringify(L));
        return;
      } catch {
        L = L.slice(L.length >> 1);
      }
    }
  };
  // чужое и сохранённое проверяем одинаково: только числа и только разумные
  const good = (c) =>
    Array.isArray(c) && c.length >= HEAD + 2 && c.length <= HEAD + PTS * 2 + 4 && c.length % 2 === 1 &&
    c.every((v) => Number.isSafeInteger(v)) && c[0] > 0 && c[0] < 1e13 && c[1] > 0 && c[1] < 2e9 &&
    Math.abs(c[2]) < 7e6 && Math.abs(c[3]) < 7e6 && c[4] >= 0 && c[4] <= 360000 &&
    c[6] > c[5] && c[6] - c[5] < 4e5 && Math.abs(c[5]) < 4e5 && c[8] > c[7] && c[7] >= -2e4 && c[8] <= 2e5 &&
    c[9] >= 0 && c[9] < TOOLS.length && c[10] >= 40 && c[10] <= 220 && c[11] >= 0 && c[11] <= 0xffffff &&
    c[12] >= 0 && c[12] < 60 && Math.abs(c[13]) < 5e5 && Math.abs(c[14]) < 2e5 &&
    c.slice(HEAD + 2).every((v) => Math.abs(v) < 2500);
  try {
    for (const c of JSON.parse(localStorage.getItem(KEY) || '[]').slice(-MAX)) if (good(c)) put(open(c));
  } catch { /* хранилища нет или там мусор */ }
  dirty = 0;

  // ── стена под струёй ──
  const runs = new WeakMap();
  // соседние куски одной стены склеиваем, чтобы линия не рвалась на стыках
  const run = (s) => {
    let q = runs.get(s);
    if (q) return q;
    let A = [s.ax, s.az], B = [s.bx, s.bz];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1,
      dx = (B[0] - A[0]) / L,
      dz = (B[1] - A[1]) / L,
      used = new Set([s]);
    const like = world.segs.filter((o) => {
      if (o === s || !o.cam || Math.abs(o.y0 - s.y0) > 0.4 || Math.abs(o.y1 - s.y1) > 0.4) return false;
      const l = Math.hypot(o.bx - o.ax, o.bz - o.az);
      return l > 0.01 && Math.abs((o.bx - o.ax) * dz - (o.bz - o.az) * dx) / l < 0.004 &&
        Math.abs((o.ax - s.ax) * dz - (o.az - s.az) * dx) < 0.03;
    });
    for (let more = true; more;) {
      more = false;
      for (const o of like) {
        if (used.has(o)) continue;
        for (const [p, r] of [[[o.ax, o.az], [o.bx, o.bz]], [[o.bx, o.bz], [o.ax, o.az]]]) {
          const on = (e) => Math.hypot(p[0] - e[0], p[1] - e[1]) < 0.06, out = (r[0] - p[0]) * dx + (r[1] - p[1]) * dz;
          if (on(B) && out > 0) B = r;
          else if (on(A) && out < 0) A = r;
          else continue;
          used.add(o);
          more = true;
          break;
        }
      }
    }
    if (A[0] > B[0] || (A[0] === B[0] && A[1] > B[1])) [A, B] = [B, A];
    q = { A, B, y0: s.y0, y1: s.y1 };
    for (const o of used) runs.set(o, q);
    return q;
  };
  const turn = (n) => {
    const a = Math.atan2(n.x, n.z) * 180 / Math.PI;
    return a < 0 ? a + 360 : a;
  };
  // → [ax, az, угол, u0, u1, y0, y1] и точка на стене
  const wall = (h) => {
    if (h.kind !== 'wall' || !h.o || Math.abs(h.n.y) > 0.12) return null;
    let head, n;
    if (h.o.room) {
      const a = Math.round(turn(h.n) * 10) / 10 % 360, r = a * Math.PI / 180;
      n = V(Math.sin(r), 0, Math.cos(r));
      const gx = Math.round(h.at.x / 4) * 4,
        gz = Math.round(h.at.z / 4) * 4,
        d = Math.round(((h.at.x - gx) * n.x + (h.at.z - gz) * n.z) * 200) / 200,
        y = Math.round(h.at.y / 4) * 4;
      head = [
        num((gx + n.x * d) * 1000),
        num((gz + n.z * d) * 1000),
        num(a * 1000),
        -4000,
        4000,
        (y - 4) * 1000,
        (y + 4) * 1000,
      ];
    } else {
      const q = run(h.o), l = Math.hypot(q.B[0] - q.A[0], q.B[1] - q.A[1]);
      if (l < 0.05 || l > 390) return null;
      n = V((q.B[1] - q.A[1]) / l, 0, -(q.B[0] - q.A[0]) / l);
      if (n.dot(h.n) < 0) n.negate();
      const s = n.z * (q.B[0] - q.A[0]) - n.x * (q.B[1] - q.A[1]) > 0;
      head = [
        num(q.A[0] * 1000),
        num(q.A[1] * 1000),
        num(turn(n) * 1000),
        s ? 0 : -num(l * 1000),
        s ? num(l * 1000) : 0,
        num(clamp(q.y0, -20, 199) * 1000),
        num(clamp(q.y1, -19, 200) * 1000),
      ];
    }
    const u = (h.at.x - head[0] / 1000) * n.z - (h.at.z - head[1] / 1000) * n.x;
    return { head, u: num(u * 1000), v: num(h.at.y * 1000) };
  };

  // ── рисую ──
  const skin = makeSkin({ scene, world, autos, tools: TOOLS, api, lite, me: () => me });
  const puff = (m, h) => {
    if (m !== CAN) return;
    fx.burst(h.at, 1, {
      color: hex(m),
      spread: [0.03, 0.03, 0.03],
      vel: [h.n.x * 0.35, 0.05, h.n.z * 0.35],
      kick: 0.25,
      size: 0.006,
    });
  };
  // Что рука нащупала на самом деле. Коробка столкновений часто больше или меньше вещи, а у мелочи её нет вовсе
  let drawn = 0, fat = 0, seen3 = null, asked = -9, began = -9, tock = 0;
  const feel = (eye, dir, R, sure) => {
    const S = api.surface;
    if (!S || S.dead) return null;
    tock = performance.now();
    if (began < 0) {
      began = tock;
      seen3 = null;
    }
    if (!S.busy && tock - asked > (lite ? 60 : 33)) {
      const near = skin.cars(eye), t0 = asked = tock, z = seen3?.g?.t || Math.min(sure.t, 2.5);
      S.look(eye, dir, clamp(R * 1.3, 0.035, 0.15), Math.max(0.3, z), R).then((g) => {
        if (g !== undefined) seen3 = { g, sure, time: t0, fresh: true, car: g && skin.onCar(g, near) };
      });
    }
    return seen3 && tock - seen3.time < 500 ? seen3 : null;
  };
  // 1: красим то, что видно; 0: верим ровной стене, человеку, мусорке; -1: там пусто, коробка больше самой вещи
  const trust = ({ g, sure, car }, far) => {
    if (!g || g.t > far) return sure.own || sure.flat ? 0 : -1;
    const d = g.t - sure.t;
    if (car && !(sure.own && d > 0)) return 1;
    if (d < 0) return -d * Math.max(0.25, sure.k) > 0.022 ? 1 : 0;
    if (sure.own) return 0; // машина, человек, мусорка: их в том кадре не было
    return d * Math.max(0.25, sure.k) > 0.05 && (!sure.flat || d < 0.6) ? 1 : 0;
  };
  const ax = V(), ay = V();
  const thin = (g, t, wide) => { // мазок не шире самой вещи
    if (Math.abs(g.n.y) < 0.9) ax.set(0, 1, 0).cross(g.n).normalize();
    else ax.set(1, 0, 0);
    ay.crossVectors(g.n, ax).normalize();
    const k = TOOLS[t].r * (TOOLS[t].pen ? 1.08 : 1.75) / 100, R = k * wide, e = extent(g, ax, ay, R);
    const u = (e[0] + e[1]) / 2, v = (e[2] + e[3]) / 2, w = Math.max(Math.min(u, v), g.px * 0.6);
    if (w > R * 0.8) return { wide };
    const q = { wide: clamp(num(w / k / 10) * 10, 10, wide) };
    if (Math.max(u, v) > w * 1.8) Object.assign(q, { a: u > v ? ax : ay, len: Math.max(u, v) - w }); // прут, труба, кромка доски
    return q;
  };
  let cur = null, last = null, still = 0, age = 0, snd = 0, idN = Math.floor(Date.now() / 100), told = 0;
  const close = () => {
    if (!cur) return;
    put(cur);
    api.send([cur.c]);
    cur = null;
  };
  const graf = {
    now,
    hex,
    TOOLS,
    CAPS,
    cap: (m) => TOOLS[CAPS[m][now[m].cap]],
    set(m, o) {
      Object.assign(now[m], o);
      keep();
    },
    next(m) {
      now[m].cap = (now[m].cap + 1) % CAPS[m].length;
      keep();
    },
    get mine() {
      return store.some((o) => o.by === me) || skin.store.some((o) => o.by === me);
    },
    // струя из глаз; вернёт, куда попала
    spray(m, eye, dir, dt) {
      const far = m === CAN ? 2.7 : 1.9, h = cast(eye, dir, far, { folk: false, cars: false, power: 0 });
      let q = skin.find(eye, dir, far, h);
      const w = q ? null : wall(h);
      if (!q && !w && h.kind === 'wall') q = skin.odd(h);
      const on = q || (w ? h : null),
        look = feel(eye, dir, TOOLS[CAPS[m][now[m].cap]].r * 1.75, {
          t: on ? on.t : 9,
          k: on ? Math.abs(on.n.dot(dir)) : 1,
          own: !!q?.kind,
          flat: !!w,
        });
      audioTick(m, eye, dt, !!w || !!q || !!look?.g);
      if (!look && api.surface && !api.surface.dead && tock - began < 500) return on; // первый ответ вот-вот придёт
      const real = look ? trust(look, far) : 0;
      if (real < 0) {
        if (cur) close();
        last = null;
        skin.lift();
        return null;
      }
      if (real) {
        if (cur) close();
        last = null;
        if (look.fresh) {
          look.fresh = false;
          const g = look.g,
            pass = Math.min(0.3, (tock - drawn) / 1000),
            t = CAPS[m][now[m].cap],
            wide = m === CAN ? num(clamp(0.5 + g.t * 0.42, 0.62, 1.7) * 20) * 5 : 100;
          const to = (look.car && skin.ride(look.car, g.t)) ||
              { t: g.t, at: g.at, n: g.n, kind: 0, ref: 0, part: 0 },
            rgb = parseInt(hex(m).slice(1), 16),
            fit = thin(g, t, wide);
          // самый край столба или ствола: струя уходит мимо
          if (Math.abs(g.n.dot(g.dir)) < 0.3 && fit.wide < wide) return g;
          // ширину без нужды не дёргаем: каждая смена начинает новую линию
          if (Math.abs(fit.wide - fat) <= Math.max(10, fat * 0.2)) fit.wide = fat;
          else fat = fit.wide;
          if (fit.a) skin.dash(to, t, fit.wide, rgb, pass, fit.a, fit.len);
          else skin.spray(to, t, fit.wide, rgb, pass);
          drawn = tock;
          puff(m, g);
        }
        return look.g;
      }
      if (q) { // не ровная стена: мазок липнет к самой поверхности
        if (cur) close();
        last = null;
        const wide = m === CAN ? num(clamp(0.5 + q.t * 0.42, 0.62, 1.7) * 20) * 5 : 100;
        skin.spray(q, CAPS[m][now[m].cap], wide, parseInt(hex(m).slice(1), 16), dt);
        puff(m, q);
        return q;
      }
      skin.lift();
      if (!w) {
        graf.lift();
        if (h.kind && h.t < 2.6 && api.clock() > told) {
          told = api.clock() + 9;
          api.say('сюда краска не ляжет');
        }
        return h.kind ? h : null;
      }
      const t = CAPS[m][now[m].cap],
        T = TOOLS[t],
        wide = m === CAN ? num(clamp(0.5 + h.t * 0.42, 0.62, 1.7) * 20) * 5 : 100,
        col = parseInt(hex(m).slice(1), 16),
        key = w.head.join();
      const same = last && last.key === key, moved = same ? Math.hypot(w.u - last.u, w.v - last.v) / 1000 : 1e9;
      still += dt;
      age += dt;
      if (
        cur &&
        (cur.key !== key || cur.t !== t || cur.c[11] !== col || cur.c[10] !== wide || cur.q.length >= PTS || age > 0.4)
      ) {
        close();
      }
      if (cur && moved < Math.max(0.0035, T.r * 0.22) && still < 0.07) return h;
      if (cur && T.pen && !T.drip && moved < 0.002) return h; // маркер на месте не мажет
      still = 0;
      const go = (u, v) => {
        cur.c.push(u - cur.u, v - cur.v);
        grow(cur, u - cur.u, v - cur.v);
      };
      let from = 0;
      if (!cur) {
        const join = same && moved < 2.4;
        cur = open([
          idN = Math.max(idN + 1, Math.floor(Date.now() / 100)),
          me,
          ...w.head,
          t,
          wide,
          col,
          join ? Math.min(59, last.st) : 0,
          join ? last.u : w.u,
          join ? last.v : w.v,
        ]);
        cur.key = key;
        age = 0;
        if (join) {
          go(w.u, w.v);
          from = 1;
        }
      } else {
        from = cur.q.length;
        if (moved < 2.4) go(w.u, w.v);
        else {
          close();
          last = null;
          return h;
        }
      }
      last = { key, u: w.u, v: w.v, st: cur.st.at(-1) };
      // плитки под струёй нужны сразу
      const L = cur.q.at(-1), R = T.r * cur.w * 1.7 + 0.01;
      for (const cell of cur.P.cells.values()) {
        const x = cell.i * TS, y = cell.j * TS;
        if (!cell.T && L[0] + R > x && L[0] - R < x + TS && L[1] + R > y && L[1] - R - 0.4 < y + TS) tile(cur.P, cell);
      }
      draw(cur, from, lit(cur.P));
      puff(m, h);
      return h;
    },
    lift() {
      skin.lift();
      close();
      last = null;
      began = -9;
      fat = 0;
      seen3 = null;
    },
    warm: () => api.surface?.warm(),
    // сломали лавку или забор: e стоит в x, z под углом a, R половина длины
    broke(e, R) {
      const c = Math.cos(e.a), s = Math.sin(e.a), y0 = e.y || 0;
      skin.rub((p, n) => {
        const x = p.x - e.x, z = p.z - e.z;
        return Math.abs(x * c - z * s) < R + 0.15 && Math.abs(x * s + z * c) < 0.5 && p.y < y0 + 3 &&
          p.y > y0 + (n.y > 0.9 ? 0.12 : -0.1);
      });
    },
    // линии другого игрока
    read(L, o) {
      if (!Array.isArray(L) || L.length > 24) return;
      for (const c of L) {
        if (Array.isArray(c) && c[0] < 0) {
          const q = c[1] === me ? null : skin.read(c);
          if (q && o && Date.now() / 100 - q.id < 100) audio.hit(TOOLS[c[5]].pen ? 'marker' : 'spray', o);
          continue;
        }
        if (Array.isArray(c) && c.length === 3 && c[2] === -1 && c.every(Number.isSafeInteger)) {
          const k = 'x' + c[1] + ':' + c[0];
          if (seen.has(k) || c[1] === me) continue;
          seen.add(k);
          skin.wipe(c[1], c[0]);
          const gone = store.filter((q) => q.by === c[1] && q.id <= c[0]);
          if (gone.length) forget(gone);
          continue;
        }
        if (!good(c) || seen.has(c[1] + ':' + c[0])) continue;
        const q = open(c);
        put(q);
        draw(q, 0, lit(q.P));
        const [u, v] = q.q.at(-1), at = mid.copy(q.P.A).addScaledVector(q.P.x, u);
        if (o && Math.hypot(at.x - o.x, at.z - o.z) < 4 && Date.now() / 100 - c[0] < 100) { // рисует прямо сейчас
          if (o.hero) {
            o.hero.auto = true;
            o.hero.arm = 0.9;
            o.hero.toy?.userData.tint?.color.set(q.col);
          }
          audio.hit(TOOLS[q.t].pen ? 'marker' : 'spray', at.setY(v));
        }
      }
    },
    // стереть всё своё, у всех
    wipe() {
      graf.lift();
      const L = store.filter((o) => o.by === me), n = skin.wipe(me);
      if (!L.length && !n) return 0;
      if (L.length) forget(L);
      api.send([[Math.floor(Date.now() / 100), me, -1]]);
      idN = Math.max(idN, Math.floor(Date.now() / 100)) + 1;
      return L.length + n;
    },
    skin,
    update(dt, cam) {
      skin.update(dt, cam);
      if (dirty && (dirty -= dt) <= 0) {
        dirty = 0;
        save();
      }
      share(dt);
      if ((tick -= dt) > 0) return;
      tick = 0.22;
      // ближние плитки рисуем по одной за раз, дальние отпускаем
      const L = [];
      for (const P of planes.values()) {
        const side = (cam.x - P.A.x) * P.n.x + (cam.z - P.A.z) * P.n.z;
        for (const c of P.cells.values()) {
          const u = (c.i + 0.5) * TS,
            d = Math.hypot(P.A.x + P.x.x * u - cam.x, (c.j + 0.5) * TS - cam.y, P.A.z + P.x.z * u - cam.z);
          if (d < SEE && (side > -0.05 || c.T)) L.push([d, P, c]);
        }
      }
      L.sort((a, b) => a[0] - b[0]);
      const want = new Set(L.slice(0, LIVE).map((q) => q[2]));
      for (const T of [...live]) if (!want.has(T.cell) && T.P !== cur?.P) drop(T);
      let made = 0;
      for (const [d, P, c] of L.slice(0, LIVE)) {
        if (c.T) continue;
        tile(P, c);
        if (++made >= (d < 8 ? 3 : 1)) break;
      }
    },
    stat: () => ({ lines: store.length, planes: planes.size, tiles: live.length, me, wait: tell.length }),
    store,
    live,
  };
  let tick = 0;
  const audioTick = (m, at, dt, on) => {
    if ((snd -= dt) > 0) return;
    snd = m === CAN ? 0.09 : 0.16;
    if (m === CAN) audio.hit('spray', at);
    else if (on && still < 0.05) audio.hit('marker', at);
  };
  // новенький зашёл: старший в районе понемногу пересказывает ему, что нарисовано на стенах
  const tell = [];
  let crowd = 0, wait = 0;
  const share = (dt) => {
    if ((wait -= dt) > 0) return;
    wait = 0.5;
    const o = api.others(), n = o.length;
    if (n > crowd && o.every((q) => (q.j || 0) > api.born())) {
      tell.length = 0;
      tell.push(...skin.tell(), ...store.slice(-420).map((q) => q.c));
    }
    crowd = n;
    if (!n) tell.length = 0;
    if (tell.length && !cur) api.send(tell.splice(0, 3));
  };
  return graf;
}
