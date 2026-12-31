// Дом на две семьи, в который можно зайти. Снаружи стены с настоящими проёмами, внутри комнаты с мебелью.
// Комнаты собираются, когда подошёл к дому, и убираются из памяти, когда ушёл.
import * as THREE from 'three';
import { box, merge, rng } from '../core/utils.js';
import { reach } from '../render/geometry.js';
import { N } from './daytime.js';
import { ITEMS } from './furniture.js';
import { fragmentShader, K as P, Kit, vertexShader } from './homes.js';
import { K } from './town-kit.js';

const H = 2.62, B = 0.55; // потолок и пол над землёй
const HU = 9.2, HV = 7.25, IN = 0.33; // полразмеры дома снаружи и толщина стены
const X1 = HU - IN, Z1 = HV - IN;
// проёмы одной половины, вторая зеркально: [ось стены, где стена, от, до, низ, верх, окно]
const HOLES = [
  ['z', Z1, 2.95, 3.85, 0, 2.1, 0, 'front'],
  ['z', Z1, 0.75, 1.45, 1.35, 2.2, 1],
  ['z', Z1, 5.75, 7.35, 0.85, 2.3, 1],
  ['x', X1, 3.4, 4.9, 0.85, 2.3, 1],
  ['x', X1, -1.5, 0.3, 0.85, 2.3, 1],
  ['x', X1, -5.9, -4.5, 0.85, 2.3, 1],
  ['z', -Z1, 1.4, 3.0, 0.85, 2.3, 1],
  ['z', -Z1, 5.9, 7.5, 0.85, 2.3, 1],
  ['z', 4.2, 2.95, 3.85, 0, 2.1],
  ['z', 4.2, 0.95, 1.7, 0, 2.05],
  ['x', 4.75, 2.3, 3.2, 0, 2.1],
  ['x', 4.75, -1.6, -0.2, 0, 2.15],
  ['z', -2.4, 2.9, 3.75, 0, 2.1],
  ['z', -2.95, 5.2, 6.05, 0, 2.1],
];
const PAINTED = '#7a4128', TULLE = '#d9dadb';
const ROOMS = [
  { kit: 0, id: 0, n: 'сени', b: [2.3, 4.7, 4.25, Z1], wall: ['#5f7f63', P.plank], floor: [PAINTED, P.plank] },
  { kit: 0, id: 1, n: 'ванная', b: [0.1, 2.2, 4.25, Z1], wall: ['#b7c2bd', P.tile], floor: ['#7d7468', P.tile] },
  { kit: 0, id: 2, n: 'прихожая', b: [0.1, 4.7, -2.35, 4.15], wall: ['#a3a583', P.flower], floor: [PAINTED, P.plank] },
  { kit: 0, id: 3, n: 'кухня', b: [4.8, X1, 1.7, Z1], wall: ['#b3a58c', P.tile], floor: ['#8a4a2c', P.plank], win: 2 },
  {
    kit: 1,
    id: 0,
    n: 'зал',
    b: [4.8, X1, -2.9, 1.6],
    wall: ['#a9b09c', P.flower],
    floor: [PAINTED, P.plank],
    ceil: ['#c8c6bc', P.tile],
    win: 1,
  },
  { kit: 1, id: 1, n: 'спальня', b: [0.1, 4.35, -Z1, -2.45], wall: ['#a8a98c', P.damask], floor: ['#94683c', P.plank] },
  { kit: 1, id: 2, n: 'детская', b: [4.45, X1, -Z1, -3.0], wall: ['#9fb0b4', P.flower], floor: ['#94683c', P.plank] },
];
// у соседей за стеной те же комнаты, но обои, шторы и диван свои
const OTHER = {
  сени: ['#4f7f95', P.plank],
  прихожая: ['#a08e76', P.damask],
  кухня: ['#9db0a6', P.tile],
  зал: ['#b09a80', P.damask],
  спальня: ['#9a9fb0', P.flower],
  детская: ['#a9a27e', P.stripe],
};
const LOOKS = [
  { sofa: '#1d6a3f', curtain: '#b5487a', rug: '#6a1c1c', wood: '#5a2c1a', hang: '#5c1a22' },
  { sofa: '#6b4030', curtain: '#a8703a', rug: '#2f4a3a', wood: '#6d4526', hang: '#4a2a18' },
];

const mat0 = new THREE.Matrix4();
const TURN = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };

function furnish(room, at, seed) {
  const { side, mid, k, own } = at, L = LOOKS[seed];
  if (room.n === 'сени') {
    side('coats', 'w', 5.4);
    side('shoes', 'w', 6.4);
    side('bucket', 'e', 5.1);
    side('jars', 'e', 6.3);
  } else if (room.n === 'ванная') {
    side('tub', 'w', 5.05);
    side('washer', 's', 0.5);
    side('basin', 'e', 5.1);
    side('toilet', 'e', 6.3);
    // цветная шторка у ванны
    own((q) => {
      for (let i = 0; i < 9; i++) {
        q.box(0.03, 1.55, 0.075, 0.86 + (i % 2) * 0.03, 1.3, 4.4 + i * 0.08, i % 3 ? '#d6d8d2' : '#c98a3a', P.cloth);
      }
    });
  } else if (room.n === 'прихожая') {
    // кирпичная печь посреди дома: топка, поддувало, плита, труба уходит в потолок
    own((q) => {
      const x = 0.72, z = -0.35, c = '#8c4a30';
      q.box(1.22, H, 1.0, x, H / 2, z, c, P.brick);
      q.box(1.3, 0.1, 1.1, x, 2.2, z, '#7a3f28', P.brick);
      q.box(0.95, 0.76, 1.3, x + 0.02, 0.38, z + 1.12, c, P.brick);
      q.box(1.0, 0.03, 1.36, x + 0.02, 0.775, z + 1.12, '#1b1b1c', P.gloss);
      for (const d of [-0.3, 0.3]) q.cyl(0.17, 0.17, 0.012, x, 0.797, z + 1.12 + d, '#2c2c2e', P.gloss, 16);
      q.box(0.03, 0.26, 0.3, x + 0.5, 0.45, z + 1.2, '#161617', P.gloss);
      q.box(0.03, 0.13, 0.26, x + 0.5, 0.15, z + 1.2, '#161617', P.gloss);
      q.box(0.03, 0.14, 0.2, x + 0.62, 1.95, z, '#161617', P.gloss);
      q.cyl(0.13, 0.12, 0.17, x - 0.02, 0.89, z + 1.42, '#c9c4b4', P.gloss, 12);
      q.box(0.62, 0.012, 0.7, x + 0.85, 0.008, z + 1.2, '#6d7072', P.gloss); // жесть перед топкой
      for (let i = 0; i < 7; i++) {
        q.cyl(
          0.055,
          0.055,
          0.42,
          x + 0.1 + (i % 4) * 0.12,
          0.07 + (i >> 2) * 0.11,
          z + 1.98,
          '#8a6a44',
          0,
          7,
          0,
          Math.PI / 2,
        );
      }
    }, [0.1, -0.86, 1.36, 2.1, 2]);
    side('round', 'e', 1.0, 0.75);
    side('stools', 'e', 0.05, 0.1);
    side('wardrobe', 'w', -1.65, 0, { c: L.wood });
    side('mirror', 'e', 3.7);
    side('clock', 'n', 1.9);
    side('picture', 's', 2.35);
    mid('mat', 2.9, 2.6, 1);
  } else if (room.n === 'кухня') {
    side('unit', 'n', 8.0);
    side('stove', 'n', 6.85);
    side('fridge', 'w', 5.0);
    side('ktable', 's', 6.6);
    side('samovar', 'w', 6.2);
    side('washer', 'n', 6.1);
    side('clock', 'n', 5.4);
    side('chest', 'e', 5.75, 0, { c: L.wood });
    mid('mat', 6.7, 4.4, 1);
    side('icons', 'w', 4.2);
  } else if (room.n === 'зал') {
    side('sofa', 'n', 7.6, 0, { c: L.sofa });
    side('wall', 's', 6.6, 0, { c: L.wood });
    side('armchair', 's', 8.4, 0.02, { c: L.sofa });
    side('plant', 'e', -2.55);
    mid('coffee', 7.0, -0.75, 0, { c: L.wood });
    mid('rug', 6.8, -0.6, 1, { c: L.rug });
    side('picture', 'n', 6.7);
    // ковёр на стене над диваном
    own((q) => q.box(1.9, 1.25, 0.02, 7.95, 1.62, -2.88, L.hang, P.rug));
  } else if (room.n === 'спальня') {
    side('bed2', 'w', -4.8, 0, { c: '#5a3140' });
    side('wardrobe', 'e', -5.9, 0, { c: L.wood });
    side('chest', 'e', -4.4, 0, { c: L.wood });
    side('mirror', 'e', -3.5);
    side('sewing', 's', 1.0);
    mid('mat', 2.9, -4.6, 1);
    own((q) => q.box(0.02, 1.2, 1.8, 0.12, 1.75, -4.8, L.hang, P.rug));
  } else {
    side('bed', 'w', -5.6, 0, { c: '#7a2f34' });
    side('bed', 'n', 8.75 - 1.05, 0, { c: '#31507a' });
    side('desk', 'e', -3.75);
    side('shelf', 's', 7.0);
    side('picture', 'w', -5.6);
    side('bike', 'w', -3.85);
    mid('mat', 6.6, -4.9, 0);
  }
  return k;
}

export function makeRooms({ scene, city, T }, s, c, far) {
  const q0 = new THREE.Matrix4().makeRotationY(s.a).setPosition(c[0], 0, c[1]), clock = { value: 0 };
  const local = (x, z) => {
    const u = Math.cos(s.a), v = -Math.sin(s.a), dx = x - c[0], dz = z - c[1];
    return [dx * u + dz * v, -dx * v + dz * u];
  };
  // ── снаружи: тонкая кирпичная стена с проёмами, рамы и подоконники ──
  const out = (axis, at, sign, color, kind) => {
    const L = axis === 'z' ? HU : HV, E = axis === 'z' ? HV : HU, list = [];
    for (const m of axis === 'z' ? [-1, 1] : [1]) {
      for (const h of HOLES) {
        if (h[0] !== axis || Math.abs(h[1] - at) > 0.01) continue;
        list.push(m > 0 ? [h[2], h[3], h[4], h[5], h[6]] : [-h[3], -h[2], h[4], h[5], h[6]]);
      }
    }
    list.sort((a, b) => a[0] - b[0]);
    const put = (a, b, y0, y1) => {
      if (b - a < 0.01 || y1 - y0 < 0.01) return;
      const e = sign * E, i = sign * (E - 0.1), lo = Math.min(e, i), hi = Math.max(e, i);
      if (axis === 'z') s.slab(a, b, B + y0, B + y1, lo, hi, color, kind);
      else s.slab(lo, hi, B + y0, B + y1, a, b, color, kind);
    };
    const bar = (m, w, y, h, d, off, col) => {
      const e = sign * (E + off);
      if (axis === 'z') s.box(w, h, d, m, B + y, e, col);
      else s.box(d, h, w, e, B + y, m, col);
    };
    let from = -L;
    for (const [a, b, y0, y1, win] of list) {
      put(from, a, 0, H + 0.24);
      put(a, b, 0, y0);
      put(a, b, y1, H + 0.24);
      from = b;
      if (!win) continue;
      const m = (a + b) / 2, w = b - a, h = y1 - y0, y = (y0 + y1) / 2, n = w > 1.2 ? 3 : 2, W = '#e9e8e2';
      bar(m, w + 0.16, y0 - 0.03, 0.05, 0.2, 0.05, '#c3c7c7'); // отлив
      for (const e of [y0 + 0.035, y1 - 0.035]) bar(m, w, e, 0.07, 0.07, -0.16, W);
      for (let i = 0; i <= n; i++) bar(a + 0.035 + ((w - 0.07) * i) / n, 0.07, y, h, 0.07, -0.16, W);
      if (w > 1.2) bar(m, w, y1 - 0.42, 0.05, 0.06, -0.16, W);
      glass.push(
        axis === 'z' ? box(w, h, 0.012, m, B + y, sign * (E - 0.17)) : box(0.012, h, w, sign * (E - 0.17), B + y, m),
      );
    }
    put(from, L, 0, H + 0.24);
  };
  const glass = [];
  const shell = (color, kind) => {
    out('z', Z1, 1, color, kind);
    out('z', -Z1, -1, color, kind);
    out('x', X1, 1, color, kind);
    out('x', X1, -1, color, kind);
  };
  const doors = [], halves = [];
  function finish() {
    // стёкла: издали тёмные, вечером тёплые, а рядом с домом сквозь них видно комнату
    const pane = new THREE.MeshStandardMaterial({
      color: '#10171c',
      roughness: 0.07,
      transparent: true,
      emissive: '#ffb46a',
      emissiveIntensity: 0,
    });
    const g = merge(glass).applyMatrix4(q0);
    const M = reach(new THREE.Mesh(g, pane), far);
    M.userData.home = c;
    scene.add(M);
    // входные двери: сами открываются, когда подходишь
    const leaf = merge([
      box(0.9, 2.08, 0.05, 0.45, 1.04, 0, '#5a3320'),
      ...[0.23, 0.67].map((x) => box(0.3, 0.72, 0.02, x, 0.5, 0.03, '#6b4029')),
      ...[0.23, 0.67].map((x) => box(0.3, 0.72, 0.02, x, 1.45, 0.03, '#6b4029')),
      box(0.03, 0.03, 0.12, 0.83, 1.02, 0.03, '#b9b4a6'),
    ]);
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    for (const q of [-1, 1]) {
      const root = new THREE.Group(), o = new THREE.Mesh(leaf, paint);
      o.castShadow = true;
      o.userData.live = true;
      root.applyMatrix4(q0);
      o.position.set(q > 0 ? 2.95 : -3.85, B, HV - 0.12);
      root.add(o);
      scene.add(root);
      const w = [[2.95, 3.85].map((x) => s.W(x * q, HV - 0.12))][0];
      doors.push({ o, root, k: 0, at: s.W(3.4 * q, HV), seg: city.block(w[0], w[1], B + 2.1, B - 0.4) });
    }
    solid();
    return { pane, M };
  }
  // стены для столкновений: одни на все времена, они ничего не весят
  function solid() {
    const cut = (axis, at, lo, hi) => {
      let from = lo;
      const go = (a, b) => {
        if (b - a < 0.02) return;
        for (const q of [-1, 1]) {
          const [u, v] = axis === 'z' ? [s.W(a * q, at), s.W(b * q, at)] : [s.W(at * q, a), s.W(at * q, b)];
          city.block(u, v, B + H, B - 0.6);
        }
      };
      for (
        const h of HOLES.filter((h) => h[0] === axis && !h[6] && Math.abs(h[1] - at) < 0.01).sort((a, b) => a[2] - b[2])
      ) {
        go(from, h[2]);
        from = h[3];
      }
      go(from, hi);
    };
    cut('z', Z1, 0, HU);
    cut('z', -Z1, 0, HU);
    cut('x', X1, -HV, HV);
    cut('x', 0, -HV, HV);
    cut('z', 4.2, 0, 4.75);
    cut('x', 2.25, 4.2, HV);
    cut('x', 4.75, -2.95, HV);
    cut('z', 1.65, 4.75, HU);
    cut('z', -2.4, 0, 4.4);
    cut('z', -2.95, 4.4, HU);
    cut('x', 4.4, -HV, -2.4);
    s.floor(-HU, HU, -HV, HV, B);
    for (const q of [-1, 1]) {
      for (const r of ROOMS) {
        furnish(r, {
          own: (_, a) => a && ring(a, q),
          side: (n, d, at, off = 0) => {
            const f = foot(r, n, d, at, off);
            if (f) ring(f, q);
          },
          mid: (n, x, z, t) => {
            const [w, d, , mode] = ITEMS[n].size, a = t ? [d, w] : [w, d];
            if (mode !== 'rug') ring([x - a[0] / 2, z - a[1] / 2, x + a[0] / 2, z + a[1] / 2, ITEMS[n].size[2]], q);
          },
        }, q > 0 ? 0 : 1);
      }
    }
  }
  const ring = ([a, b, d, e, h], q) => {
    if (h < 0.3) return;
    const L = [[a, b], [d, b], [d, e], [a, e]].map(([x, z]) => s.W(x * q, z));
    L.forEach((v, i) => {
      const w = city.block(v, L[(i + 1) % 4], B + Math.min(1.6, h), B - 0.4);
      w.cam = false;
    });
  };
  const foot = (r, n, d, at, off) => {
    const [w, t, h, mode] = ITEMS[n].size, [x0, x1, z0, z1] = r.b;
    if (mode === 'hang') return null;
    if (d === 'n') return [at - w / 2, z0 + off, at + w / 2, z0 + off + t, h];
    if (d === 's') return [at - w / 2, z1 - off - t, at + w / 2, z1 - off, h];
    if (d === 'w') return [x0 + off, at - w / 2, x0 + off + t, at + w / 2, h];
    return [x1 - off - t, at - w / 2, x1 - off, at + w / 2, h];
  };

  function build(q) {
    const seed = q > 0 ? 0 : 1,
      L = LOOKS[seed],
      r = rng(40 + seed * 17),
      out = [],
      veil = [],
      tone = [],
      base = new THREE.Matrix4().makeTranslation(0, B, 0);
    for (const n of [0, 1]) {
      const kit = new Kit(),
        v4 = (y) => [0, 1, 2, 3].map(() => new THREE.Vector4(0, B + y, 0, 0)),
        win = v4(1.5),
        lamp = v4(2.3);
      for (const R of ROOMS.filter((e) => e.kit === n)) {
        const [x0, x1, z0, z1] = R.b, wall = (seed && OTHER[R.n]) || R.wall, wet = R.n === 'ванная';
        kit.room = R.id;
        kit.m.copy(base);
        kit.quad([x0, 0, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], [0, 1, 0], ...R.floor, x0, z1);
        kit.quad([x0, H, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, -1, 0], ...(R.ceil || ['#cbc8bd', 0]));
        const sides = [
          ['x', x0, z0, z1, [1, 0, 0], (e, y) => [x0, y, e], -1],
          ['x', x1, z0, z1, [-1, 0, 0], (e, y) => [x1, y, e], 1],
          ['z', z0, x0, x1, [0, 0, 1], (e, y) => [e, y, z0], 1],
          ['z', z1, x0, x1, [0, 0, -1], (e, y) => [e, y, z1], -1],
        ];
        for (const [axis, at, lo, hi, nn, P3, dir] of sides) {
          const list = HOLES.filter((h) =>
            h[0] === axis && Math.abs(h[1] - at) < 0.12 && h[2] > lo - 0.1 && h[3] < hi + 0.1
          )
            .sort((a, b) => a[2] - b[2]);
          const strip = (a, b, y0, y1) => {
            if (b - a < 0.01 || y1 - y0 < 0.01) return;
            const o = dir > 0 ? P3(a, y0) : P3(b, y0), e = dir > 0 ? P3(b, y0) : P3(a, y0);
            kit.quad(o, [e[0] - o[0], 0, e[2] - o[2]], [0, y1 - y0, 0], nn, ...wall, dir > 0 ? a : -b, y0);
            if (y0 === 0 && !wet) {
              const m = P3((a + b) / 2, 0.04);
              kit.box(
                axis === 'x' ? 0.02 : b - a,
                0.08,
                axis === 'x' ? b - a : 0.02,
                m[0] + nn[0] * 0.01,
                0.04,
                m[2] + nn[2] * 0.01,
                '#5f3420',
              );
            }
          };
          const slab = (a, b, y0, y1, off, d, col, kind = 0) => { // брусок у стены: off от стены в комнату
            const m = P3((a + b) / 2, 0);
            kit.box(
              axis === 'x' ? d : b - a,
              y1 - y0,
              axis === 'x' ? b - a : d,
              m[0] + nn[0] * off,
              (y0 + y1) / 2,
              m[2] + nn[2] * off,
              col,
              kind,
            );
          };
          let from = lo;
          for (const [, , a, b, y0, y1, w, front] of list) {
            strip(from, a, 0, H);
            strip(a, b, 0, y0);
            strip(a, b, y1, H);
            from = b;
            if (w) {
              const m = P3((a + b) / 2, 0), deep = IN - 0.12;
              if (!R.win || (R.win === 2 ? axis === 'z' : axis === 'x') || R.n === 'детская') {
                win[R.id].set((m[0] - nn[0] * deep) * q, B + (y0 + y1) / 2, m[2] - nn[2] * deep, axis === 'x' ? 2 : 1);
              }
              // откосы, подоконник, батарея
              slab(a - 0.08, b + 0.08, y0 - 0.04, y0, 0.06, 0.36, '#e2e0d8', P.gloss);
              for (const e of [a, b]) slab(e - 0.012, e + 0.012, y0, y1, -deep / 2, deep, '#cfcdc4');
              slab(a, b, y1 - 0.012, y1 + 0.012, -deep / 2, deep, '#cfcdc4');
              if (wet) continue;
              for (let j = 0, k = Math.floor((b - a) / 0.1); j < k; j++) {
                slab(a + j * 0.1 + 0.02, a + j * 0.1 + 0.08, 0.16, 0.7, 0.08, 0.09, '#d0cdc2', P.gloss);
              }
              // шторы по бокам, тюль редкими складками, карниз
              for (const e of [-1, 1]) {
                const u = e < 0 ? a : b;
                for (let j = 0; j < 6; j++) {
                  const x = u + e * (0.2 - j * 0.065);
                  slab(
                    x - 0.035,
                    x + 0.035,
                    0.12,
                    2.42,
                    0.17 + (j % 2) * 0.03,
                    0.045,
                    R.n === 'кухня' ? '#c98a4a' : L.curtain,
                    P.cloth,
                  );
                }
              }
              const F = [];
              for (let j = 0, k = Math.round((b - a) / 0.07); j <= k; j++) {
                const e = P3(a + ((b - a) * j) / k, 0), o = 0.12 + (j % 2) * 0.035;
                F.push([(e[0] + nn[0] * o) * q, e[2] + nn[2] * o]);
              }
              for (let j = 1; j < F.length; j++) {
                const [x, z] = F[j - 1], [X, Z] = F[j], lo = B + 0.5, hi = B + 2.41;
                veil.push(x, lo, z, X, lo, Z, X, hi, Z, x, lo, z, X, hi, Z, x, hi, z);
                const c = j % 2 ? 1 : 0.86;
                for (let v = 0; v < 18; v++) tone.push(c);
              }
              slab(a - 0.35, b + 0.35, 2.42, 2.45, 0.17, 0.03, '#6d5238');
              continue;
            }
            // дверной проём: косяки, порог, притолока; межкомнатные двери распахнуты
            const J = front ? '#5a3320' : '#d3d0c6', d = front ? IN : 0.12;
            for (const e of [a, b]) slab(e - 0.04, e + 0.04, 0, y1, -d / 2 + 0.03, d + 0.06, J);
            slab(a - 0.04, b + 0.04, y1 - 0.03, y1 + 0.06, -d / 2 + 0.03, d + 0.06, J);
            slab(a, b, 0, 0.02, -d / 2, d, '#5f3420');
          }
          strip(from, hi, 0, H);
        }
        // лампа
        const mx = R.n === 'прихожая' ? 3.0 : (x0 + x1) / 2, mz = (z0 + z1) / 2;
        lamp[R.id].set(mx * q, B + 2.2, mz, 1);
        if (R.n === 'зал' || R.n === 'спальня') {
          kit.cyl(0.012, 0.012, 0.28, mx, H - 0.14, mz, '#8a7440', P.gloss, 6);
          for (let j = 0; j < 6; j++) {
            const a = j * 1.047;
            kit.box(
              0.018,
              0.018,
              0.2,
              mx + Math.sin(a) * 0.1,
              H - 0.29,
              mz + Math.cos(a) * 0.1,
              '#8a7440',
              P.gloss,
              0,
              a,
            );
            kit.cyl(
              0.075,
              0.035,
              0.1,
              mx + Math.sin(a) * 0.21,
              H - 0.31,
              mz + Math.cos(a) * 0.21,
              '#fff0d0',
              P.lamp,
              9,
            );
          }
        } else if (R.n === 'сени') {
          kit.cyl(0.006, 0.006, 0.3, mx, H - 0.15, mz, '#1a1a1a', 0, 5);
          kit.ball(0.045, mx, H - 0.33, mz, '#fff2cf', P.lamp);
        } else kit.cyl(0.13, 0.17, 0.07, mx, H - 0.035, mz, '#fff2cf', P.lamp, 14);
        const t = { euro: 0 };
        furnish(R, {
          own: (f) => {
            kit.m.copy(base);
            f(kit);
          },
          side: (name, d, e, off = 0, o = {}) => {
            const px = d === 'w' ? x0 + off : d === 'e' ? x1 - off : e,
              pz = d === 'n' ? z0 + off : d === 's' ? z1 - off : e;
            kit.m.copy(base).multiply(mat0.makeRotationY(TURN[d]).setPosition(px, 0, pz));
            ITEMS[name].make(kit, r, { ...o, t });
          },
          mid: (name, x, z, turn, o = {}) => {
            kit.m.copy(base).multiply(mat0.makeRotationY(turn ? Math.PI / 2 : 0).setPosition(x, 0, z));
            ITEMS[name].make(kit, r, { ...o, t });
          },
        }, seed);
      }
      const mat = new THREE.ShaderMaterial({
        vertexColors: true,
        vertexShader,
        fragmentShader,
        uniforms: {
          tN: { value: T.noise },
          uSky: N.sky,
          uT: clock,
          uF: { value: B },
          uW: { value: win },
          uL: { value: lamp },
          uC: { value: win.map(() => new THREE.Color('#ffd09a')) },
        },
      });
      const mesh = new THREE.Mesh(kit.geometry(q), mat);
      out.push({ mesh, lamp });
    }
    const g = new THREE.Group();
    for (const e of out) g.add(e.mesh);
    const lace = new THREE.BufferGeometry();
    lace.setAttribute('position', new THREE.Float32BufferAttribute(veil, 3));
    lace.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
    const veilM = new THREE.MeshBasicMaterial({
      color: TULLE,
      vertexColors: true,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    g.add(new THREE.Mesh(lace, veilM));
    g.applyMatrix4(q0);
    scene.add(g);
    g.updateMatrixWorld(true);
    return { g, veil: veilM, lamps: out.flatMap((e) => e.lamp.filter((l) => l.w)) };
  }

  let end = null, dead = false;
  const api = {
    at: c,
    shell,
    finish: () => (end = finish()),
    built: null,
    gone: null,
    get open() {
      return halves;
    },
    inside(x, z, y) {
      if (dead || y < B - 0.3 || y > B + H) return false;
      const [u, v] = local(x, z);
      return Math.abs(u) < X1 && Math.abs(v) < Z1;
    },
    update(p, dt) {
      const d = Math.hypot(p.x - c[0], p.z - c[1]), near = d < 34 && p.y < 30;
      dead = !!api.fallen?.();
      end.M.visible = !dead;
      if ((near && !dead) !== !!halves.length) {
        if (halves.length) {
          if (dead || d > 48 || p.y > 40) {
            for (const h of halves.splice(0)) {
              api.gone?.(h.g);
              for (const m of h.g.children) m.geometry.dispose(), m.material.dispose();
              h.g.removeFromParent();
            }
          }
        } else {
          for (const q of [1, -1]) {
            const h = build(q);
            halves.push(h);
            api.built?.(h.g);
          }
        }
      }
      if (halves.length) clock.value += dt;
      const dark = N.n.value;
      for (const h of halves) {
        for (const l of h.lamps) l.w = 0.5 + 0.5 * dark;
        h.veil.color.set(TULLE).multiplyScalar(0.85 - 0.6 * dark);
      }
      end.pane.opacity = halves.length ? 0.22 : 1;
      end.pane.emissiveIntensity = halves.length ? 0 : dark * 0.55;
      for (const o of doors) {
        o.root.visible = !dead && d < 160;
        const e = Math.hypot(p.x - o.at[0], p.z - o.at[1]) < 2.1 && Math.abs(p.y - B) < 1.6 ? 1 : 0;
        if (o.k !== e) {
          if ((o.k === 0 && e) || (o.k === 1 && !e)) api.sound?.(e ? 'creak' : 'slam', o.at);
          o.k += Math.sign(e - o.k) * Math.min(Math.abs(e - o.k), dt * 2.6);
          const t = o.k * o.k * (3 - 2 * o.k);
          o.o.rotation.y = t * 1.75; // внутрь, к стене
          o.seg.y1 = o.k > 0.45 || dead ? -99 : B + 2.1;
        }
      }
    },
  };
  return api;
}
export const FLOOR = B;
export const ROOM = H;
export { HU, HV };
