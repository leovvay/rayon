// Буханка (патруля и военная) и военный джип. Кузов: лист, обёрнутый вокруг скруглённой коробки,
// с вырезами под окна и колёса. x вперёд, y вверх, +z направо.
import * as THREE from 'three';
import { box, lerp, merge, paint, rod, smooth } from '../core/utils.js';
import { bend, flip, hole, poly, rbox, rect, slab, tess, uazWheel } from './uaz.js';

const V3 = THREE.Vector3, BK = '#141516';

// коробка: xf, xr, w зависят от высоты, r: радиус углов в плане. Лист меряем от середины носа до середины кормы
function wrapper({ xf, xr, w, rf, rr, y0 = 1.1 }) {
  const f0 = xf(y0),
    r0 = xr(y0),
    w0 = w(y0),
    A = w0 - rf,
    B = A + (Math.PI / 2) * rf,
    C = B + (f0 - rf - r0 - rr),
    D = C + (Math.PI / 2) * rr,
    E = D + w0 - rr;
  const at = (u, y, d = 0) => {
    const s = -u, F = xf(y), R = xr(y), W = w(y);
    let x, z, nx, nz;
    if (s <= A) [x, z, nx, nz] = [F, (s / A) * (W - rf), 1, 0];
    else if (s <= B) {
      const a = (s - A) / rf;
      [nx, nz] = [Math.cos(a), Math.sin(a)];
      [x, z] = [F - rf + nx * rf, W - rf + nz * rf];
    } else if (s <= C) [x, z, nx, nz] = [lerp(F - rf, R + rr, (s - B) / (C - B)), W, 0, 1];
    else if (s <= D) {
      const a = (s - C) / rr;
      [nx, nz] = [-Math.sin(a), Math.cos(a)];
      [x, z] = [R + rr + nx * rr, W - rr + nz * rr];
    } else [x, z, nx, nz] = [R, ((E - s) / (E - D)) * (W - rr), -1, 0];
    return [x + nx * d, y, z + nz * d];
  };
  // на борту: из x в развёртку
  return { at, U: (x) => -(B + (f0 - rf - x)), E: -E, front: (z) => -(z / (w0 - rf)) * A, back: (z) => -E + z };
}
const arch = (c, rx, ry, y) =>
  Array.from({ length: 15 }, (_, i) => {
    const a = (i / 14) * Math.PI;
    return [c + Math.cos(a) * rx, y + Math.pow(Math.sin(a), 0.82) * ry];
  });
const pack = (id, geo) => {
  geo.computeBoundingBox();
  return { id, geo, c: geo.boundingBox.getCenter(new V3()), s: geo.boundingBox.getSize(new V3()) };
};
// литьё на высокой резине
const wheelOf = (R) => {
  const L = [uazWheel(R, '#0f1011')];
  for (let k = 0; k < 5; k++) {
    for (const d of [0.13, -0.13]) {
      L.push(box(0.045, R * 0.5, 0.03, 0, R * 0.34, 0.1, '#a9adb0').rotateZ((k / 5) * 6.2832 + d));
    }
  }
  L.push(
    paint(new THREE.TorusGeometry(R * 0.6, 0.016, 7, 36).translate(0, 0, 0.1), '#b9bcbe'),
    paint(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 20).rotateX(Math.PI / 2).translate(0, 0, 0.11), '#b9bcbe'),
  );
  return merge(L);
};
const steerG = () => {
  const W = [
    paint(new THREE.TorusGeometry(0.2, 0.013, 8, 36), '#131313'),
    paint(new THREE.CylinderGeometry(0.045, 0.055, 0.03, 18).rotateX(Math.PI / 2), '#1b1b1c'),
  ];
  for (const a of [0.1, Math.PI - 0.1, -Math.PI / 2]) W.push(box(0.16, 0.026, 0.012, 0.11, 0, 0, '#1b1b1c').rotateZ(a));
  return merge(W).rotateY(-Math.PI / 2);
};
const disc = (r, h, x, y, z, c, n = 26) =>
  paint(new THREE.CylinderGeometry(r, r, h, n).rotateZ(Math.PI / 2).translate(x, y, z), c);
const lens = (r, x, y, z, c) =>
  paint(
    new THREE.SphereGeometry(r, 22, 10, 0, 6.2832, 0, 1.35).rotateZ(-Math.PI / 2).scale(0.36, 1, 1).translate(x, y, z),
    c,
  );
// окно: дырка в листе, чёрная резинка и стекло
function windows(L, w, { D, panes, gum = 0.03 }) {
  const by = {};
  for (const [id, P] of L) {
    const big = P.map(([x, y, r], i) => {
      const cx = P.reduce((s, q) => s + q[0], 0) / P.length, cy = P.reduce((s, q) => s + q[1], 0) / P.length;
      void i;
      return [x + Math.sign(x - cx) * gum * 0.6, y + Math.sign(y - cy) * gum * 0.6, (r || 0) + gum * 0.6];
    });
    const small = P.map(([x, y, r]) => {
      const cx = P.reduce((s, q) => s + q[0], 0) / P.length, cy = P.reduce((s, q) => s + q[1], 0) / P.length;
      return [x - Math.sign(x - cx) * gum * 0.4, y - Math.sign(y - cy) * gum * 0.4, r || 0];
    });
    const r = slab(hole(poly(big), small), 0.022, 0.006, (x, y, z) => w.at(x, y, z - 0.008), BK, 0.2);
    D.push(r, flip(r));
    const g = bend(tess(new THREE.ShapeGeometry(poly(P), 8), 0.2), (x, y) => w.at(x, y, -0.008), '#fff'), l = flip(g);
    if (id === 'ws' || id === 'rs') (by[id] ||= []).push(g, l);
    else {
      (by[id + 'r'] ||= []).push(g);
      (by[id + 'l'] ||= []).push(l);
    }
  }
  for (const id of ['ws', 'rs', 'fl', 'fr', 'bl', 'br', 'ql', 'qr']) if (by[id]) panes.push(pack(id, merge(by[id])));
}
const seam = (w, P, D, c = '#0c0d0e') => {
  for (let i = 1; i < P.length; i++) {
    const [a, b] = [P[i - 1], P[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25));
    for (let k = 0; k < n; k++) {
      const p = w.at(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), 0.001),
        q = w.at(lerp(a[0], b[0], (k + 1) / n), lerp(a[1], b[1], (k + 1) / n), 0.001);
      D.push(rod(p, q, 0.0045, c), rod([p[0], p[1], -p[2]], [q[0], q[1], -q[2]], 0.0045, c));
    }
  }
};
// полоса по кузову вокруг: лента чуть выше железа
const band = (w, a, b, y0, y1, c, D) => {
  const g = slab(poly(rect(a, b, y0, y1, 0)), 0.004, 0, (x, y, z) => w.at(x, y, z + 0.001), c, 0.12);
  D.push(g, flip(g));
};
export const letters = (t, h, xc, yc, z0, c, D, at) => {
  const cv = document.createElement('canvas'), N = 56;
  cv.width = 460;
  cv.height = N;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.font = `600 ${N}px "Arial Narrow", Arial, sans-serif`;
  g.fillText(t, 2, N * 0.86);
  const d = g.getImageData(0, 0, 460, N).data, k = h / (N * 0.72), w = g.measureText(t).width;
  for (const s of [1, -1]) {
    const A = [], Q = [];
    for (let j = 0; j < N; j += 1) {
      for (let i = 0, a = -1; i <= 460; i++) {
        const on = i < 460 && d[(j * 460 + i) * 4 + 3] > 120;
        if (on && a < 0) a = i;
        if (on || a < 0) continue;
        const [u0, u1] = [xc + s * (a - w / 2) * k, xc + s * (i - w / 2) * k].sort((p, q) => p - q),
          y = yc + (N * 0.5 - j) * k,
          T = [[u0, y - k], [u1, y - k], [u1, y], [u0, y - k], [u1, y], [u0, y]];
        for (const [x, v] of s > 0 ? T : T.reverse()) {
          A.push(x, v, s * (at(x, v) + z0));
          Q.push(0, 0, s);
        }
        a = -1;
      }
    }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(A, 3));
    q.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3));
    D.push(paint(q, c));
  }
};
const finish = (o, { P, D, I, panes, lights, wheel, at, steerAt, eye, roof }) => {
  const detail = merge(D);
  return {
    spec: o,
    paint: merge(P),
    panes,
    glass: merge(panes.map((q) => q.geo)),
    detail,
    whole: merge([
      detail,
      ...at.map(([x, y, z, s]) => {
        const g = wheel.clone();
        if (s < 0) g.rotateY(Math.PI);
        return g.translate(x, y, z);
      }),
    ]),
    lights: merge(lights),
    inside: merge(I),
    steer: steerG(),
    steerAt,
    wheel,
    wheelsAt: at,
    eye,
    roof,
  };
};

export const ARMY = {
  // УАЗ-452: 4,36 × 1,94 × 2,1
  buh: {
    r: -2.16,
    f: 2.16,
    W: 0.95,
    wx: [-1.18, 1.12],
    R: 0.375,
    belt: 1.3,
    B: 0.7, // стойка за водительской дверью
    wr: 0.86,
    max: 17,
    fast: 23,
    face: 'buh',
    wb: 1,
    ws: [1.9, 2.1],
    lamp: [1.35, 2.3, 0.36],
    top: [[-2.16, 1.9], [-2.0, 2.06], [1.8, 2.08], [2.02, 1.98], [2.16, 1.2]],
  },
  tigr: {
    r: -2.28,
    f: 2.3,
    W: 1.0,
    B: -0.3,
    wx: [-1.32, 1.38],
    R: 0.45,
    belt: 1.42,
    wr: 0.86,
    max: 21,
    fast: 29,
    face: 'tigr',
    khaki: 1,
    ws: [0.6, 0.95],
    top: [[-2.28, 1.95], [-2.15, 2.1], [0.55, 2.12], [0.72, 2.0], [0.98, 1.44], [2.2, 1.32], [2.3, 1.1]],
  },
};
ARMY.buhv = { ...ARMY.buh, wb: 0, khaki: 1, lamp: null };

function buh(o) {
  const cop = !o.khaki,
    law = cop && !o.civ,
    P = [],
    D = [],
    I = [],
    panes = [],
    WH = '#e9ecee',
    trim = cop ? WH : '#3d4232';
  const lean = (y) => smooth(1.25, 2.02, y),
    w = wrapper({
      xf: (y) => 2.15 - 0.16 * Math.pow(Math.max(0, (y - 1.22) / 0.8), 1.25) - 0.05 * smooth(0.9, 0.55, y),
      xr: (y) => -2.15 + 0.05 * lean(y),
      w: (y) => 0.94 - 0.085 * lean(y) - 0.02 * smooth(0.95, 0.6, y),
      rf: 0.3,
      rr: 0.2,
    }),
    { U, E } = w,
    top = 1.99,
    F = (z) => w.front(z);
  const W = [
    ['ws', [[F(0.05), 1.36, 0.06], [F(0.05), 1.8, 0.05], [U(1.98), 1.8, 0.1], [U(2.0), 1.36, 0.1]].reverse()],
    ['f', rect(U(0.98), U(1.62), 1.37, 1.79, 0.09)],
    ['b', rect(U(0.02), U(0.66), 1.37, 1.79, 0.09)],
    ['q', rect(U(-0.86), U(-0.14), 1.37, 1.79, 0.09)],
    ['q', rect(U(-1.78), U(-1.04), 1.37, 1.79, 0.09)],
    ['rs', rect(E + 0.1, E + 0.56, 1.37, 1.76, 0.08)],
  ];
  const outline = [
    [E, 0.6],
    [U(o.wx[0] - 0.5), 0.58, 0.04],
    ...arch(U(o.wx[0]), 0.47, 0.44, 0.44).reverse().slice(1, -1),
    [U(o.wx[0] + 0.48), 0.52, 0.03],
    [U(o.wx[1] - 0.48), 0.52, 0.03],
    ...arch(U(o.wx[1]), 0.47, 0.44, 0.44).reverse().slice(1, -1),
    [U(o.wx[1] + 0.5), 0.58, 0.04],
    [0, 0.6],
    [0, top],
    [E, top],
  ];
  const sheet = slab(
    hole(poly(outline), ...W.map((q) => q[1])),
    0.04,
    0.008,
    (x, y, z) => w.at(x, y, z - 0.04),
    '#fff',
    0.2,
  );
  P.push(sheet, flip(sheet));
  windows(W, w, { D, panes });
  // крыша: та же форма в плане, края скруглены
  {
    const N = 64, K = 9, A = [], X = [];
    const ring = (k) => {
      const a = (k / (K - 1)) * (Math.PI / 2), R = [];
      for (let i = 0; i <= N; i++) {
        const s = i / N, u = s < 0.5 ? E * s * 2 : E * (2 - s * 2), [x, , z] = w.at(u, top), sg = s < 0.5 ? 1 : -1;
        const q = 1 - (1 - Math.cos(a)) * 0.13 - (k === K - 1 ? 0.87 : 0);
        R.push([x * q, top - 0.004 + Math.sin(a) * 0.07 + (k === K - 1 ? 0.03 : 0), sg * z * q]);
      }
      return R;
    };
    for (let k = 0; k < K; k++) for (const p of ring(k)) A.push(...p);
    for (let k = 1; k < K; k++) {
      for (let i = 1; i <= N; i++) {
        const q = k * (N + 1) + i;
        X.push(q - N - 2, q, q - N - 1, q - N - 2, q - 1, q);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3));
    g.setIndex(X);
    g.computeVertexNormals();
    if (g.attributes.normal.getY((K - 2) * (N + 1) + 5) < 0) {
      X.reverse();
      g.setIndex(X);
      g.computeVertexNormals();
    }
    P.push(paint(g.toNonIndexed(), '#ffffff'));
    // водосток
    for (const s of [1, -1]) {
      for (let i = 0; i < 20; i++) {
        const a = w.at(E * (i / 20), top - 0.02, 0.012), b = w.at(E * ((i + 1) / 20), top - 0.02, 0.012);
        P.push(rod([a[0], a[1], a[2] * s], [b[0], b[1], b[2] * s], 0.012, '#ffffff'));
      }
    }
  }
  // двери: швы, петли, ручки
  const door = (a, b) => seam(w, [[U(a), 0.6], [U(a), 1.86], [U(b), 1.86], [U(b), 0.6]], D);
  door(0.9, 1.7);
  door(-0.04, 0.74);
  seam(w, [[E, 0.62], [E, 1.88]], D);
  seam(w, [[E + 0.66, 0.66], [E + 0.66, 1.88], [E, 1.88]], D);
  for (const s of [1, -1]) {
    const Z = (x, y, d = 0) => s * w.at(U(x), y, d)[2];
    for (const x of [1.0, 0.06]) D.push(rbox(0.16, 0.03, 0.03, x, 1.22, Z(x, 1.22, 0.012), BK, 0.01));
    for (const x of [1.72, 0.76]) {
      for (const y of [0.85, 1.24]) D.push(rbox(0.035, 0.08, 0.022, x, y, Z(Math.min(x, 1.7), y, 0.006), trim, 0.008));
    }
    // арки, подножка, брызговики, бампер
    for (const c of o.wx) {
      const A = arch(U(c), 0.5, 0.47, 0.44), B = arch(U(c), 0.455, 0.425, 0.44).reverse();
      const g = slab(poly([...A, ...B]), 0.045, 0.008, (x, y, z) => w.at(x, y, z - 0.012), '#191a1c', 0.3);
      D.push(s > 0 ? g : flip(g));
      D.push(rbox(0.014, 0.26, 0.22, c - 0.52, 0.44, s * 0.8, '#101112', 0.004));
    }
    D.push(rbox(1.2, 0.05, 0.12, -0.02, 0.5, s * 0.86, '#17181a', 0.015));
    // фара в круглой оправе, под ней поворотник; сзади столбик фонарей
    D.push(
      disc(0.128, 0.05, 2.13, 0.98, s * 0.6, trim),
      disc(0.112, 0.056, 2.133, 0.98, s * 0.6, '#5b6063'),
      lens(0.1, 2.15, 0.98, s * 0.6, '#dfe6e9'),
      disc(0.04, 0.03, 2.165, 1.2, s * 0.64, '#c56a1c', 18),
      disc(0.034, 0.03, 2.165, 1.2, s * 0.53, '#d9dfe2', 18),
      rbox(0.05, 0.1, 0.1, -2.16, 1.14, s * 0.74, '#d9771f', 0.012),
      rbox(0.05, 0.1, 0.1, -2.16, 0.88, s * 0.74, '#cfd3d5', 0.012),
      rbox(0.03, 0.045, 0.045, -2.18, 0.86, s * 0.6, BK, 0.008),
    );
    // зеркало на кронштейнах
    D.push(
      rbox(0.05, 0.26, 0.15, 1.86, 1.52, s * 1.08, BK, 0.02),
      box(0.006, 0.22, 0.12, 1.832, 1.52, s * 1.08, '#8b979d'),
      rod([1.74, 1.66, Z(1.7, 1.66)], [1.86, 1.62, s * 1.05], 0.008, BK),
      rod([1.74, 1.32, Z(1.7, 1.32)], [1.86, 1.42, s * 1.05], 0.008, BK),
    );
    D.push(rod([2.14, 1.34, s * 0.12], [2.07, 1.62, s * 0.4], 0.007, BK));
  }
  D.push(
    rbox(0.1, 0.13, 1.84, 2.2, 0.56, 0, '#1b1c1e', 0.03),
    rbox(0.1, 0.13, 1.7, -2.2, 0.56, 0, '#1b1c1e', 0.03),
    box(3.7, 0.1, 1.2, 0, 0.5, 0, '#070808'),
    box(3.9, 0.04, 1.66, -0.05, 0.62, 0, '#101112'),
    rbox(0.012, 0.118, 0.45, 2.255, 0.58, 0, '#e8e8e6', 0.004),
    rbox(0.012, 0.118, 0.45, -2.19, 0.76, -0.5, '#e8e8e6', 0.004),
    box(0.02, 0.05, 0.42, 2.115, 0.76, 0, '#0a0a0b'),
    box(0.02, 0.05, 0.42, 2.12, 0.83, 0, '#0a0a0b'),
    rbox(0.03, 0.22, 0.03, -2.17, 1.2, 0.05, BK, 0.01),
  );
  for (const c of o.wx) {
    D.push(
      box(0.12, 0.12, 1.46, c, o.R, 0, '#121212'),
      paint(new THREE.SphereGeometry(0.15, 14, 10).translate(c, o.R, 0.12), '#131414'),
    );
  }
  if (law) {
    band(w, E, 0, 1.08, 1.2, '#dd6f1c', D);
    const side = (x, y) => w.at(U(x), y)[2];
    letters('ПАТРУЛЬ', 0.09, -0.5, 1.14, 0.007, '#f4f6f7', D, side);
    letters('П-12', 0.24, -0.5, 0.88, 0.004, '#dd6f1c', D, side);
    const cap = (a, b, c) =>
      paint(
        new THREE.CapsuleGeometry(0.07, b - a, 6, 20).rotateX(Math.PI / 2).scale(1.5, 0.92, 1).translate(
          1.35,
          2.18,
          (a + b) / 2,
        ),
        c,
      );
    D.push(
      cap(-0.56, -0.2, '#1f4fe6'),
      cap(0.2, 0.56, '#1f4fe6'),
      cap(-0.15, 0.15, '#dce6f2'),
      rbox(0.2, 0.03, 1.2, 1.35, 2.1, 0, '#b9bec1', 0.01),
    );
  } else if (o.khaki) {
    // тент-ящик, канистра и лопата на крыше, красная звезда не нужна: номер на борту
    letters('0714', 0.15, 0.36, 0.95, 0.004, '#c9ccc0', D, (x, y) => w.at(U(x), y)[2]);
    for (const x of [-1.7, -0.9, -0.1, 0.7]) D.push(rbox(0.03, 0.04, 1.4, x, 2.1, 0, '#262a20', 0.008));
    for (const z of [0.7, -0.7]) D.push(rod([-1.8, 2.14, z], [0.85, 2.14, z], 0.014, '#262a20'));
    D.push(
      rbox(0.36, 0.3, 0.17, -1.35, 2.28, 0.4, '#5b6343', 0.03),
      rbox(0.36, 0.3, 0.17, -1.35, 2.28, 0.18, '#444a33', 0.03),
      rbox(0.9, 0.2, 0.5, -0.4, 2.24, -0.25, '#4f573b', 0.05),
      rod([-1.6, 2.17, -0.6], [0.5, 2.17, -0.6], 0.016, '#7a5f3e'),
    );
  }
  // салон
  const sb = cop ? '#2b2d31' : '#3c4030', hd = '#1a1b1d';
  I.push(
    box(3.9, 0.02, 1.66, -0.1, 0.66, 0, '#161615'),
    box(0.18, 0.24, 1.6, 1.86, 1.2, 0, hd),
    box(0.1, 0.12, 0.36, 1.78, 1.3, -0.45, hd),
    box(0.9, 0.42, 0.44, 1.3, 0.92, 0, hd),
    box(3.6, 0.012, 1.56, -0.1, 1.99, 0, '#b9bab6'),
  );
  for (const z of [-0.53, -0.38]) I.push(disc(0.04, 0.012, 1.725, 1.3, z, '#cfcabb', 20));
  for (const z of [-0.5, 0.5]) {
    I.push(
      rbox(0.46, 0.13, 0.46, 1.12, 0.98, z, sb, 0.05),
      rbox(0.12, 0.6, 0.46, 0.86, 1.28, z, sb, 0.05),
      box(0.3, 0.26, 0.36, 1.1, 0.78, z, '#101011'),
    );
  }
  I.push(
    rbox(0.46, 0.13, 1.5, 0.28, 0.98, 0, sb, 0.05),
    rbox(0.12, 0.55, 1.5, 0.02, 1.25, 0, sb, 0.05),
    rbox(1.7, 0.12, 0.4, -1.15, 0.98, 0.62, sb, 0.04),
    rbox(1.7, 0.12, 0.4, -1.15, 0.98, -0.62, sb, 0.04),
  );
  for (const s of [1, -1]) I.push(box(3.7, 0.68, 0.02, -0.15, 0.98, s * 0.885, '#34373a'));
  const at = [];
  for (const x of o.wx) for (const z of [1, -1]) at.push([x, o.R, z * 0.82, z]);
  return finish(o, {
    P,
    D,
    I,
    panes,
    lights: [1, -1].map((s) => rbox(0.05, 0.13, 0.1, -2.162, 1.01, s * 0.74, '#ffffff', 0.012)),
    wheel: uazWheel(o.R, cop ? undefined : '#5b6343'),
    at,
    steerAt: [1.6, 1.26, -0.5],
    eye: [1.08, 1.74, -0.5],
    roof: 2.08,
  });
}

function tigr(o) {
  const P = [], D = [], I = [], panes = [], civ = o.civ, dk = civ ? '#101113' : '#1c1e1a';
  // кабина: высокая коробка с наклонным стеклом. Нос отдельно
  const lean = (y) => smooth(1.35, 2.02, y),
    w = wrapper({
      xf: (y) => 0.98 - 0.42 * Math.max(0, (y - 1.42) / 0.6),
      xr: (y) => -2.26 + 0.12 * lean(y),
      w: (y) => 0.985 - 0.14 * lean(y) - 0.05 * smooth(0.9, 0.62, y),
      rf: 0.09,
      rr: 0.1,
      y0: 1.42,
    }),
    { U, E } = w,
    top = 2.03,
    F = (z) => w.front(z);
  const W = [
    ['ws', [[F(0.8), 1.5, 0.04], [F(0.05), 1.5, 0.04], [F(0.05), 1.93, 0.04], [F(0.78), 1.93, 0.04]]],
    ['f', [[U(0.02), 1.5, 0.05], [U(0.86), 1.5, 0.05], [U(0.72), 1.88, 0.06], [U(0.02), 1.88, 0.05]]],
    ['b', rect(U(-1.0), U(-0.22), 1.5, 1.88, 0.05)],
    ['q', rect(U(-1.98), U(-1.36), 1.54, 1.84, 0.05)],
    ['rs', rect(E + 0.14, E + 0.6, 1.5, 1.82, 0.05)],
  ];
  const outline = [
    [E, 0.72],
    [U(o.wx[0] - 0.58), 0.7, 0.04],
    ...arch(U(o.wx[0]), 0.55, 0.52, 0.55).reverse().slice(1, -1),
    [U(o.wx[0] + 0.57), 0.62, 0.03],
    [U(0.74), 0.62, 0.03],
    [U(0.86), 0.9, 0.05],
    [U(0.9), 1.0],
    [0, 1.0],
    [0, top],
    [E, top],
  ];
  const sheet = slab(
    hole(poly(outline), ...W.map((q) => q[1])),
    0.05,
    0.01,
    (x, y, z) => w.at(x, y, z - 0.05),
    '#fff',
    0.2,
  );
  P.push(sheet, flip(sheet));
  windows(W, w, { D, panes, gum: 0.05 });
  // крыша: плоская броня с фаской и люком
  P.push(
    slab(
      poly([[-2.13, -0.84, 0.08], [0.56, -0.84, 0.05], [0.56, 0.84, 0.05], [-2.13, 0.84, 0.08]]),
      0.09,
      0.045,
      (x, y, z) => [x, 2.01 + z, -y],
      '#fff',
      0.2,
    ),
    ...(civ ? [] : [rbox(0.72, 0.05, 0.72, -0.5, 2.12, 0, '#fff', 0.02)]),
  );
  // нос: два борта, капот с выштамповкой, морда
  const nz = (x, y) => 0.96 - 0.05 * smooth(1.4, 2.3, x) - 0.05 * smooth(0.95, 0.66, y),
    hood = (x) => 1.42 - 0.09 * smooth(0.95, 2.2, x) - 0.03 * smooth(2.0, 2.28, x),
    wing = poly([
      [0.84, 1.02],
      [0.84, 1.42],
      [1.6, 1.37],
      [2.24, 1.3, 0.06],
      [2.27, 0.76, 0.04],
      [1.98, 0.7],
      ...arch(o.wx[1], 0.57, 0.54, 0.55).slice(1, -1),
    ]),
    side = slab(wing, 0.05, 0.012, (x, y, z) => [x, y, nz(x, y) - 0.05 + z], '#fff', 0.2);
  P.push(side, flip(side));
  P.push(
    slab(
      poly([[0.82, -0.95], [2.22, -0.9, 0.07], [2.22, 0.9, 0.07], [0.82, 0.95]]),
      0.05,
      0.02,
      (x, y, z) => [
        x,
        hood(x) - 0.03 + z + 0.045 * smooth(0.52, 0.44, Math.abs(y)) * smooth(0.95, 1.1, x) * smooth(2.2, 2.05, x),
        -y,
      ],
      '#fff',
      0.1,
    ),
  );
  const face = poly([[-0.92, 0.78, 0.04], [0.92, 0.78, 0.04], [0.9, 1.31, 0.06], [-0.9, 1.31, 0.06]]);
  hole(face, rect(-0.42, 0.42, 0.92, 1.2, 0.03));
  for (const s of [1, -1]) {
    const h = new THREE.Path();
    h.absarc(s * 0.67, 1.06, 0.125, 0, Math.PI * 2, true);
    face.holes.push(h);
  }
  P.push(slab(face, 0.05, 0.012, (x, y, z) => [2.2 + z, y, -x], '#fff', 0.13));
  D.push(box(0.03, 0.34, 1.7, 2.2, 1.06, 0, '#070808'), box(1.2, 0.4, 1.5, 1.55, 1.05, 0, '#060606'));
  for (let i = 0; i < 6; i++) D.push(box(0.04, 0.016, 0.84, 2.225, 0.95 + i * 0.045, 0, '#33372a'));
  // бампер, лебёдка, крюки, дуга перед решёткой
  D.push(
    rbox(0.2, 0.24, 1.94, 2.26, 0.68, 0, dk, 0.04),
    ...(civ ? [] : [rbox(0.14, 0.13, 0.5, 2.36, 0.7, 0, '#33363a', 0.03)]),
    rbox(0.16, 0.2, 1.86, -2.3, 0.68, 0, dk, 0.04),
    box(4.0, 0.1, 1.2, 0, 0.6, 0, '#070808'),
    box(3.0, 0.04, 1.8, -0.65, 0.72, 0, '#101112'),
    rbox(0.012, 0.118, 0.45, 2.44, 0.6, 0, '#e8e8e6', 0.004),
    rbox(0.012, 0.118, 0.45, -2.39, 0.7, -0.5, '#e8e8e6', 0.004),
  );
  for (const s of [1, -1]) {
    D.push(
      disc(0.112, 0.03, 2.225, 1.06, s * 0.67, '#5b6063'),
      lens(0.104, 2.23, 1.06, s * 0.67, '#dfe6e9'),
      rbox(0.05, 0.06, 0.15, 2.245, 0.86, s * 0.67, '#c56a1c', 0.012),
      ...(civ ? [] : [
        rod([2.36, 0.72, s * 0.46], [2.36, 1.26, s * 0.46], 0.022, dk),
        rbox(0.09, 0.07, 0.04, 2.38, 0.6, s * 0.78, '#7d1f1a', 0.01),
        disc(0.075, 0.09, 0.6, 2.16, s * 0.6, dk),
        lens(0.066, 0.65, 2.16, s * 0.6, '#eef3f5'),
      ]),
      rbox(0.05, 0.1, 0.13, -2.27, 1.12, s * 0.83, '#d9771f', 0.012),
      rbox(0.05, 0.1, 0.13, -2.27, 0.88, s * 0.83, '#cfd3d5', 0.012),
      // подножка, арки, ручки, петли, поручень
      rbox(1.5, 0.06, 0.2, 0.0, 0.52, s * 0.93, dk, 0.015),
      rod([-0.6, 0.72, s * 0.86], [-0.6, 0.53, s * 0.93], 0.018, dk),
      rod([0.6, 0.72, s * 0.86], [0.6, 0.53, s * 0.93], 0.018, dk),
      // зеркала
      rbox(0.08, 0.3, 0.2, 0.92, 1.66, s * 1.13, dk, 0.03),
      box(0.006, 0.25, 0.16, 0.876, 1.66, s * 1.13, '#8b979d'),
      rod([0.8, 1.78, s * 0.9], [0.92, 1.76, s * 1.06], 0.012, dk),
      rod([0.86, 1.52, s * 0.94], [0.92, 1.54, s * 1.06], 0.012, dk),
      rod([0.94, 1.45, s * 0.2], [0.76, 1.74, s * 0.52], 0.008, dk),
    );
    const Z = (x, y, d = 0) => s * w.at(U(x), y, d)[2];
    for (const x of [0.12, -0.9]) D.push(rbox(0.17, 0.04, 0.04, x, 1.3, Z(x, 1.3, 0.016), dk, 0.012));
    for (const x of [0.8, -0.2]) {
      for (const y of [0.92, 1.3]) D.push(rbox(0.09, 0.05, 0.03, x, y, Z(x, y, 0.01), dk, 0.01));
    }
    for (const c of o.wx) {
      D.push(rbox(0.016, 0.3, 0.26, c - 0.6, 0.55, s * 0.84, '#101112', 0.004));
      const g = slab(
        poly([...arch(c, 0.61, 0.58, 0.55), ...arch(c, 0.545, 0.515, 0.55).reverse()]),
        0.07,
        0.014,
        (x, y, z) => [x, y, (c > 0 ? nz(x, y) : w.at(U(x), y)[2]) - 0.02 + z],
        dk,
        0.3,
      );
      D.push(s > 0 ? g : flip(g));
    }
  }
  if (!civ) {
    D.push(
      rod([2.36, 1.26, -0.46], [2.36, 1.26, 0.46], 0.022, dk),
      rod([2.36, 1.0, -0.46], [2.36, 1.0, 0.46], 0.016, dk),
      rod([-1.9, 2.08, -0.6], [-1.96, 3.1, -0.62], 0.007, '#1a1a1a'),
      uazWheel(o.R * 0.94, '#3f4531').rotateY(-Math.PI / 2).translate(-2.4, 1.2, 0.32),
      rbox(0.5, 0.18, 1.1, -1.6, 2.18, 0, '#4f573b', 0.05),
    );
  } else {
    // запаска в кожухе, хром, эмблема-круг
    D.push(
      paint(new THREE.CylinderGeometry(0.39, 0.39, 0.24, 36).rotateZ(Math.PI / 2).translate(-2.4, 1.2, 0.1), '#d5d8da'),
      paint(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 36).rotateZ(Math.PI / 2).translate(-2.4, 1.2, 0.1), '#17181a'),
      paint(new THREE.TorusGeometry(0.085, 0.012, 8, 30).rotateY(Math.PI / 2).translate(2.255, 1.06, 0), '#d5d8da'),
      box(0.03, 0.02, 0.86, 2.24, 1.2, 0, '#d5d8da'),
    );
    for (const z of [1, -1]) {
      D.push(
        box(3.0, 0.05, 0.02, -0.6, 1.16, z * 0.99, '#17181a'),
        box(1.1, 0.05, 0.02, 1.6, 1.16, z * 0.955, '#17181a'),
      );
    }
  }
  for (const [a, b] of [[0.0, 0.9], [-1.06, -0.12]]) {
    seam(w, [[U(a), 0.7], [U(a), 1.94], [U(b - (b > 0.5 ? 0.12 : 0)), 1.94], [U(b), 1.42], [U(b), 1.02]], D);
  }
  seam(w, [[E + 0.7, 0.8], [E + 0.7, 1.92], [E, 1.92]], D);
  if (!civ) letters('208', 0.2, -0.56, 1.12, 0.004, '#c9ccc0', D, (x, y) => w.at(U(x), y)[2]);
  for (const c of o.wx) D.push(box(0.14, 0.14, 1.5, c, o.R, 0, '#121212'));
  // салон
  const sb = '#3c4030', hd = '#1a1b1d';
  I.push(
    box(3.0, 0.02, 1.76, -0.65, 0.78, 0, '#161615'),
    box(0.24, 0.3, 1.7, 0.78, 1.32, 0, hd),
    box(0.1, 0.12, 0.4, 0.64, 1.44, -0.44, hd),
    box(0.7, 0.3, 0.4, 0.3, 0.95, 0, hd),
    box(2.6, 0.012, 1.6, -0.75, 2.01, 0, '#55594a'),
    box(0.1, 0.1, 0.24, 0.62, 1.36, 0.06, '#101112'),
    box(0.012, 0.05, 0.14, 0.565, 1.37, 0.06, '#2f5a46'),
  );
  for (const z of [-0.52, -0.36]) I.push(disc(0.04, 0.012, 0.585, 1.44, z, '#cfcabb', 20));
  for (const z of [-0.46, 0.46]) {
    I.push(
      rbox(0.48, 0.14, 0.5, 0.1, 1.08, z, sb, 0.05),
      rbox(0.13, 0.62, 0.5, -0.18, 1.38, z, sb, 0.05),
      box(0.3, 0.24, 0.4, 0.08, 0.9, z, '#101011'),
    );
  }
  I.push(rbox(0.46, 0.14, 1.5, -0.76, 1.08, 0, sb, 0.05), rbox(0.13, 0.55, 1.5, -1.02, 1.36, 0, sb, 0.05));
  for (const s of [1, -1]) I.push(box(3.0, 0.66, 0.02, -0.7, 1.12, s * 0.9, '#34372c'));
  const at = [];
  for (const x of o.wx) for (const z of [1, -1]) at.push([x, o.R, z * 0.83, z]);
  return finish(o, {
    P,
    D,
    I,
    panes,
    lights: [1, -1].map((s) => rbox(0.05, 0.13, 0.13, -2.272, 1.0, s * 0.83, '#ffffff', 0.012)),
    wheel: civ ? wheelOf(o.R) : uazWheel(o.R, '#5b6343'),
    at,
    steerAt: [0.48, 1.4, -0.44],
    eye: [0.06, 1.8, -0.44],
    roof: 2.12,
  });
}
export const armyGeometry = (o) => (o.face === 'tigr' ? tigr(o) : buh(o));
