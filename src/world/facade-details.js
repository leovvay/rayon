// Мелочи на стенах: отмостка, продухи в цоколе, решётки на первом этаже, бельё и лыжи на лоджиях, кабели.
import * as THREE from 'three';
import { LOOK } from '../core/config.js';
import { box, merge, rod } from '../core/utils.js';

const PL = LOOK.plinthH, FH = LOOK.floorH;
const CLOTH = ['#d9d6cd', '#7f8fa3', '#a44b46', '#4d5a48', '#c9b27a', '#2f3440', '#b7a4b4', '#e3e1dc'];

// решётка на окно: прутья и «солнышко» в углу
const grate = (w, sun) => {
  const L = [], h = 1.5, c = '#ffffff', n = Math.round(w / 0.17);
  for (const y of [0, h]) L.push(box(w, 0.025, 0.02, w / 2, y, 0, c));
  if (sun) {
    for (let k = 0; k <= 8; k++) {
      const a = (k / 8) * (Math.PI / 2), m = Math.min(w / Math.max(Math.cos(a), 1e-3), h / Math.max(Math.sin(a), 1e-3));
      L.push(rod([Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], [Math.cos(a) * m, Math.sin(a) * m, 0], 0.008, c, 0.008, 4));
    }
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * (Math.PI / 2), b = ((k + 1) / 5) * (Math.PI / 2);
      L.push(
        rod([Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], [Math.cos(b) * 0.3, Math.sin(b) * 0.3, 0], 0.009, c, 0.009, 4),
      );
    }
    for (const x of [0, w]) L.push(box(0.025, h, 0.02, x, h / 2, 0, c));
  } else {
    for (let i = 0; i <= n; i++) L.push(box(0.014, h, 0.014, (w * i) / n, h / 2, 0, c));
    L.push(box(w, 0.018, 0.016, w / 2, h * 0.5, 0, c));
  }
  return merge(L);
};
const vent = () =>
  merge([
    box(0.52, 0.32, 0.04, 0, 0, 0, '#17181a'),
    ...[-0.18, -0.06, 0.06, 0.18].map((x) => box(0.018, 0.3, 0.03, x, 0, 0.025, '#6d6a64')),
    box(0.58, 0.03, 0.06, 0, 0.17, 0.01, '#8b8780'),
    box(0.58, 0.03, 0.06, 0, -0.17, 0.01, '#8b8780'),
  ]);
// верёвка за окном лоджии и пять вещей на ней
const line = () => merge([rod([0.2, 0, 0], [3.2, 0, 0], 0.006, '#55585a', 0.006, 3)]);
const rag = (w, h) => {
  const g = new THREE.PlaneGeometry(w, h, 4, 4).translate(0, -h / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 16) * 0.025 * (-p.getY(i) / h));
  g.computeVertexNormals();
  const c = new Float32Array(p.count * 3).fill(1);
  return g.setAttribute('color', new THREE.BufferAttribute(c, 3));
};

export function facadeDetails(B, w, M, r, { floors, back = false, shared = false }) {
  if (shared) return;
  const C = new THREE.Color(), L = w.L;
  // отмостка: бетонная полоса вдоль стены, с трещинами между кусками
  for (let s = 0; s < L; s += 2) {
    const n = Math.min(2, L - s);
    if (n < 0.4 || w.bays.some((b) => b.st && s + n > b.s - 0.6 && s < b.s + 3.6)) continue;
    B.add(
      'apron',
      () => ({ geo: box(1.98, 0.14, 0.95, 1, 0, 0.47, '#ffffff'), mat: M.concrete, lod: 90, receive: true }),
      w.at(s, r.range(-0.012, 0.012), 0, n / 2),
      C.set('#8f8c86').multiplyScalar(r.range(0.86, 1.08)),
    );
  }
  for (const b of w.bays) {
    const W = { w3: 3.4, w2: 3, w1: 3.2, log: 3.4, blank: 3.2 }[b.k];
    if (!W) continue;
    if (r() < 0.45) {
      B.add('vent', () => ({ geo: vent(), mat: M.prop, lod: 45 }), w.at(b.s + (W * b.sc) / 2, PL * 0.52, -0.03));
    }
    // решётки: первый этаж, у каждого хозяина своя
    if ((b.k === 'w3' || b.k === 'w2') && r() < 0.34) {
      const o = b.k === 'w3' ? 2.05 : 1.38, sun = r() < 0.45, x = (W - o) / 2;
      B.add(
        'grate' + b.k + sun,
        () => ({ geo: grate(o, sun), mat: M.bare, lod: 55 }),
        w.at(b.s + x * b.sc, PL + 0.82, 0.03, b.sc),
        C.set(r.pick(['#dcdcd8', '#2a2d30', '#dcdcd8', '#4c5a50'])),
      );
    }
    if (b.k !== 'log') continue;
    for (let f = 0; f < floors; f++) {
      if (r() > 0.3) continue;
      const y = PL + f * FH + 2.42, z = 1.32;
      B.add('rope', () => ({ geo: line(), mat: M.prop, lod: 60 }), w.at(b.s, y, z, b.sc));
      for (const x of [0.22, 3.18]) {
        B.add(
          'arm',
          () => ({ geo: box(0.025, 0.025, 0.34, 0, 0, -0.14, '#6b6e70'), mat: M.prop, lod: 45 }),
          w.at(b.s + x * b.sc, y, z),
        );
      }
      for (let k = 0, x = 0.45; k < 6 && x < 2.8; k++) {
        const t = r() < 0.3 ? 2 : r() < 0.5 ? 1 : 0, ww = [0.34, 0.52, 0.85][t], hh = [0.42, 0.62, 0.95][t];
        B.add(
          'rag' + t,
          () => ({ geo: rag(ww, hh), mat: M.cloth, lod: 75 }),
          w.at(b.s + (x + ww / 2) * b.sc, y, z),
          C.set(r.pick(CLOTH)).multiplyScalar(r.range(0.8, 1.05)),
        );
        x += ww + r.range(0.05, 0.5);
      }
    }
  }
  // кабель провайдера: по стене на уровне второго этажа, провисает от скобы к скобе
  if (!back && L > 12) {
    B.add(
      'wire',
      () => {
        const G = [];
        for (let k = 0; k < 6; k++) {
          const a = k / 6, b = (k + 1) / 6, y = (t) => -0.09 * 4 * t * (1 - t);
          G.push(rod([a, y(a), 0], [b, y(b), 0], 0.009, '#1c1d1f', 0.009, 3));
        }
        return { geo: merge(G), mat: M.prop, lod: 40 };
      },
      w.at(0, PL + FH - 0.13, 0.05, 0.001),
    );
    for (let s = 0.3; s + 3 < L; s += 3) B.add('wire', null, w.at(s, PL + FH - 0.13, 0.05, 3));
  }
}
