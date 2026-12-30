import * as THREE from 'three';
import { box, canvas, lighter, merge, paint, rng, rod, smooth, tex } from '../core/utils.js';
import { rigid } from './terrain.js';
import { LAMPS } from './daytime.js';

// Угловой магазин у леса, где всегда гуляют: ступеньки, афиши во всю стену, мачта за домом и тарелка над соснами.
// Фасад смотрит на проезд. s: метры слева направо вдоль фасада, n: наружу от стены.
const A = [209.3, 44.6], U = [0.6315, -0.7754];
export const LANDING = 1.28;
export const partyAt = (s, n) => [A[0] + U[0] * s - U[1] * n, A[1] + U[1] * s + U[0] * n];
export const PARTY = { yaw: Math.atan2(-U[1], U[0]), mid: partyAt(-1, 8.6) };
// ровная земля под гулянкой и вытоптанный пятак через дорогу
export const partyFlat = [[-15, 0.4], [21, 0.4], [21, 17], [-15, 17]].map((q) => partyAt(...q));
export const partyTrod = [
  ...[[[-14, 15.4], [-7, 15], [-1, 14.6], [6, 13.6]], [[-14, 17.4], [-8, 16.8], [-2, 16.2], [3, 15.4]], [[-14, 19.4], [
    -9,
    18.6,
  ], [-4, 17.6]]]
    .map((L) => ({ p: L.map((q) => partyAt(...q)), w: 3.4 })),
  ...[[2, 5, 3.6], [6, 3.4, 3.4]].map(([a, b, r]) => ({ p: [partyAt(a, b)], r })),
];
// деревьям тут не место: иначе не видно ни магазина, ни людей
export const partyClear = (x, z) => {
  const dx = x - A[0], dz = z - A[1], s = dx * U[0] + dz * U[1], n = -dx * U[1] + dz * U[0];
  return s > -13 && s < 20 && n > 0 && n < 18.5;
};
// тарелка, динамики и зайчики на асфальте: этим двигает npc/party.js
export const stage = { cones: [], ufo: null, spots: [], lights: [], table: null };

const G2 = (g, x, y, R, a, b, sx = 1, sy = 1, rot = 0) => {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(sx, sy);
  const q = g.createRadialGradient(-R * 0.3, -R * 0.45, R * 0.05, 0, 0, R);
  q.addColorStop(0, a[0]);
  q.addColorStop(0.5, a[1]);
  q.addColorStop(1, a[2]);
  g.fillStyle = q;
  g.beginPath();
  g.arc(0, 0, R, 0, 7);
  g.fill();
  b?.(g, R);
  g.restore();
};
const CRUST = ['#f3c98a', '#c9843c', '#6b3413'], ROLL = ['#ffe0a6', '#dc9a4a', '#8a4a1c'];
const script = (g, L, x, y, px, c) => {
  g.fillStyle = c;
  g.textAlign = 'left';
  g.font = `italic 700 ${px}px Georgia, "Times New Roman", serif`;
  L.forEach((t, i) => g.fillText(t, x, y + i * px * 1.05));
};
// три афиши на одном листе: пиво, хлеб, колбаса
function posters() {
  const [c, g] = canvas(2048, 512), r = rng(46);
  const part = (x, w, bg, fn) => {
    g.save();
    g.beginPath();
    g.rect(x, 0, w, 512);
    g.clip();
    g.translate(x, 0);
    const q = g.createLinearGradient(0, 0, w * 0.4, 512);
    bg.forEach((k, i) => q.addColorStop(i / (bg.length - 1), k));
    g.fillStyle = q;
    g.fillRect(0, 0, w, 512);
    fn(w);
    g.restore();
  };
  part(0, 416, ['#1c120b', '#4a2a12', '#170e08'], () => {
    for (let i = 0; i < 26; i++) {
      G2(g, r() * 416, r() * 190, r.range(14, 40), ['rgba(255,190,90,.16)', 'rgba(220,140,50,.08)', 'rgba(0,0,0,0)']);
    }
    const mug = (x, y, w, h, col, tall) => {
      const q = g.createLinearGradient(x, 0, x + w, 0);
      q.addColorStop(0, '#5a2c05');
      q.addColorStop(0.18, col);
      q.addColorStop(0.42, '#ffd36a');
      q.addColorStop(0.7, col);
      q.addColorStop(1, '#4a2203');
      if (!tall) { // ручка
        g.strokeStyle = 'rgba(235,225,205,.62)';
        g.lineWidth = 15;
        g.beginPath();
        g.ellipse(x + w + 5, y + h * 0.55, 27, h * 0.27, 0, -1.5, 1.5);
        g.stroke();
      }
      g.fillStyle = q;
      g.beginPath();
      g.moveTo(x + (tall ? -5 : 0), y);
      g.lineTo(x + w + (tall ? 5 : 0), y);
      g.lineTo(x + w - (tall ? 14 : 3), y + h);
      g.lineTo(x + (tall ? 14 : 3), y + h);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.28)';
      if (!tall) { for (let i = 0; i < 4; i++) g.fillRect(x + 9 + (i * w) / 4, y + 34, 6, h - 52); }
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(255,246,214,${r.range(0.2, 0.7)})`;
        g.beginPath();
        g.arc(x + r.range(10, w - 10), y + r.range(20, h - 8), r.range(1, 2.6), 0, 7);
        g.fill();
      }
      for (let i = 0; i < 26; i++) {
        G2(g, x + r.range(-6, w + 6), y + r.range(-24, 14), r.range(10, 20), ['#fffdf4', '#f3e7c8', '#cdb98d']);
      }
      g.fillStyle = 'rgba(210,216,220,.6)';
      g.fillRect(x + 4, y + h, w - 8, 9);
    };
    mug(48, 176, 84, 246, '#d98a14', true);
    mug(160, 150, 96, 276, '#e39a1c', true);
    mug(276, 262, 92, 162, '#b5620d', false);
    const wood = g.createLinearGradient(0, 426, 0, 512);
    wood.addColorStop(0, '#6b3f1c');
    wood.addColorStop(1, '#2a1507');
    g.fillStyle = wood;
    g.fillRect(0, 432, 416, 80);
    for (let i = 0; i < 11; i++) { // орешки и сухарики
      G2(g, 40 + i * 34 + r.range(-8, 8), 456 + r.range(-6, 14), r.range(12, 19), CRUST, null, 1.3, 0.8, r() * 3);
    }
    script(g, ['холодное', 'пиво, квас'], 26, 44, 40, '#f6d79a');
  });
  part(416, 824, ['#e9c78c', '#c98d48', '#6e3c16'], (w) => {
    for (let i = 0; i < 20; i++) {
      G2(g, r() * w, r() * 260, r.range(40, 120), ['rgba(255,240,200,.2)', 'rgba(255,220,160,.1)', 'rgba(0,0,0,0)']);
    }
    const loaf = (x, y, R, sx, sy, rot, cuts) =>
      G2(
        g,
        x,
        y,
        R,
        CRUST,
        (q, k) => {
          for (let i = 0; i < cuts; i++) {
            q.strokeStyle = 'rgba(255,232,186,.85)';
            q.lineWidth = k * 0.11;
            q.beginPath();
            const X = ((i + 0.5) / cuts - 0.5) * k * 1.4;
            q.moveTo(X - k * 0.14, -k * 0.5);
            q.quadraticCurveTo(X + k * 0.2, 0, X + k * 0.04, k * 0.42);
            q.stroke();
          }
        },
        sx,
        sy,
        rot,
      );
    loaf(610, 200, 120, 1.9, 0.72, -0.24, 5);
    loaf(330, 178, 128, 1.45, 0.95, 0.1, 4);
    loaf(120, 226, 104, 1.3, 1, -0.2, 3);
    loaf(470, 316, 96, 1.7, 0.74, 0.16, 4);
    for (const [x, y, R] of [[96, 398, 62], [214, 372, 66], [700, 346, 74], [330, 424, 58], [590, 424, 60]]) {
      G2(
        g,
        x,
        y,
        R,
        ROLL,
        (q, k) => { // улитка с маком
          q.strokeStyle = 'rgba(60,28,10,.72)';
          q.lineWidth = k * 0.13;
          q.beginPath();
          for (let a = 0; a < 15; a += 0.2) q.lineTo(Math.cos(a) * a * k * 0.057, Math.sin(a) * a * k * 0.057);
          q.stroke();
        },
        1.12,
        0.86,
        r.range(-0.3, 0.3),
      );
    }
    g.lineCap = 'round';
    for (const [x, y, k] of [[462, 420, 1], [734, 452, 0.86]]) { // крендель
      for (const [lw, col] of [[34 * k, '#7a3c12'], [25 * k, '#c97c30'], [9 * k, 'rgba(255,224,160,.75)']]) {
        g.strokeStyle = col;
        g.lineWidth = lw;
        g.beginPath();
        g.ellipse(x - 34 * k, y, 40 * k, 34 * k, 0.3, 0, 6.3);
        g.moveTo(x + 76 * k, y);
        g.ellipse(x + 34 * k, y, 40 * k, 34 * k, -0.3, 0, 6.3);
        g.stroke();
      }
    }
    g.strokeStyle = '#d9a648';
    for (let i = 0; i < 9; i++) { // колоски
      const x = 20 + i * 17, y = 500 - i * 5;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, 512);
      g.lineTo(x + 34, y - 110);
      g.stroke();
      for (let k = 0; k < 9; k++) {
        G2(
          g,
          x + 34 + (k % 2 ? 6 : -6),
          y - 112 - k * 7,
          7,
          ['#ffe9ac', '#dba944', '#8f6420'],
          null,
          0.6,
          1.2,
          k % 2 ? 0.5 : -0.5,
        );
      }
    }
    script(g, ['свежая', 'выпечка'], 24, 50, 46, '#5a2508');
  });
  part(1240, 808, ['#d9a469', '#a5642c', '#4d220c'], () => {
    const stick = (x0, y0, x1, y1, R, col, cut) => {
      for (const [k, c1] of [[1, col[2]], [0.82, col[1]], [0.34, col[0]]]) {
        g.strokeStyle = c1;
        g.lineCap = 'round';
        g.lineWidth = R * 2 * k;
        g.beginPath();
        const o = (1 - k) * R * 0.55;
        g.moveTo(x0 - o * 0.4, y0 - o);
        g.quadraticCurveTo((x0 + x1) / 2 - o, (y0 + y1) / 2 + R * 0.7 - o, x1 - o * 0.4, y1 - o);
        g.stroke();
      }
      if (!cut) return;
      G2(
        g,
        x1,
        y1,
        R,
        ['#f7b7a4', '#d97a68', '#8f3328'],
        (q, k) => {
          for (let i = 0; i < 26; i++) {
            q.fillStyle = 'rgba(255,240,228,.85)';
            q.beginPath();
            q.arc(r.range(-0.72, 0.72) * k, r.range(-0.66, 0.66) * k, r.range(1.6, 5), 0, 7);
            q.fill();
          }
        },
        0.72,
        1.02,
        0.2,
      );
    };
    const RED = ['#ff9f7a', '#b23a22', '#4d0f08'],
      BR = ['#e8a878', '#93451f', '#3a1508'],
      PK = ['#ffd0bd', '#de8a70', '#8a3c2a'];
    stick(120, 90, 330, 300, 48, BR, 1);
    stick(330, 60, 520, 270, 56, RED, 1);
    stick(560, 70, 720, 290, 50, PK, 1);
    stick(40, 250, 230, 420, 44, RED, 1);
    stick(300, 330, 470, 440, 40, PK, 0);
    stick(420, 360, 640, 452, 44, BR, 1);
    for (let i = 0; i < 9; i++) stick(610 + i * 22, 330 + i * 9, 660 + i * 16, 470, 13, i % 2 ? RED : BR, 0); // охотничьи
    for (let i = 0; i < 40; i++) {
      G2(
        g,
        r.range(20, 330),
        r.range(444, 505),
        r.range(9, 22),
        ['#a9d25a', '#4f8a2a', '#1d3d10'],
        null,
        1.4,
        0.6,
        r() * 3,
      );
    }
    for (const [x, y] of [[60, 452], [150, 470], [250, 456], [350, 480]]) {
      G2(g, x, y, 30, ['#ff9b84', '#d1301c', '#6b0d08']);
    }
    script(g, ['мясные', 'деликатесы'], 24, 50, 44, '#ffe7b8');
  });
  for (let i = 0; i < 900; i++) { // выгорело и запылилось
    g.fillStyle = `rgba(${r() < 0.5 ? '255,244,220' : '50,36,22'},${r.range(0.02, 0.08)})`;
    const s = r.range(4, 60);
    g.fillRect(r() * 2048, r() * 512, s, r.range(1, 5));
  }
  for (const x of [205, 620, 830, 1035, 1440, 1645, 1850]) { // стыки листов
    g.fillStyle = 'rgba(20,12,6,.35)';
    g.fillRect(x, 0, 2, 512);
  }
  return lighter(tex(c, { repeat: false }));
}
function sign() {
  const [c, g] = canvas(2048, 150), r = rng(462), q = g.createLinearGradient(0, 0, 2048, 0);
  q.addColorStop(0, '#e9e2d6');
  q.addColorStop(0.3, '#e4dcdd');
  q.addColorStop(1, '#c9b6d6');
  g.fillStyle = q;
  g.fillRect(0, 0, 2048, 150);
  g.font = '700 116px "Playfair Display", Georgia, "Times New Roman", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [...'ПРОДУКТЫ'].forEach((t, i) => {
    const x = 520 + i * 150;
    g.fillStyle = 'rgba(40,20,60,.35)';
    g.fillText(t, x + 4, 82);
    g.fillStyle = '#6d3f8f';
    g.fillText(t, x, 78);
  });
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(70,56,44,${r.range(0.02, 0.09)})`;
    g.fillRect(r() * 2048, r() < 0.6 ? 0 : r() * 90, r.range(1, 3), r.range(20, 110));
  }
  return lighter(tex(c, { repeat: false }));
}
// плитка: лист 1,2 на 1,2 метра
function tiles(base, w, h, off, seed) {
  const [c, g] = canvas(512),
    r = rng(seed),
    K = new THREE.Color(base),
    q = new THREE.Color(),
    nx = Math.round(1.2 / w),
    ny = Math.round(1.2 / h);
  g.fillStyle = '#7d6a4c';
  g.fillRect(0, 0, 512, 512);
  const tw = 512 / nx, th = 512 / ny;
  for (let j = 0; j < ny; j++) {
    for (let i = -1; i <= nx; i++) {
      const v = r.range(0.86, 1.08);
      g.fillStyle = q.copy(K).multiplyScalar(v).getStyle();
      const x = i * tw + (off && j % 2 ? tw / 2 : 0);
      g.fillRect(x + 1.6, j * th + 1.6, tw - 3.2, th - 3.2);
      g.fillStyle = 'rgba(255,255,255,.13)';
      g.fillRect(x + 2, j * th + 2, tw - 4, 2);
      g.fillStyle = 'rgba(40,22,8,.2)';
      g.fillRect(x + 2, (j + 1) * th - 4, tw - 4, 2);
      if (r() < 0.08) {
        g.fillStyle = `rgba(60,40,22,${r.range(0.1, 0.3)})`;
        g.fillRect(x + 2, j * th + 2, tw - 4, th - 4);
      }
    }
  }
  return lighter(tex(c));
}

// S: { F, L, P, put, rodF, panes, solid, frame } из buildCustom
export function cornerShop({ scene, F, Fl, put, rodF, panes, solid, world, G }) {
  const r = rng(4646),
    L = F.l,
    std = (map, rough = 0.8, more) => new THREE.MeshStandardMaterial({ map, roughness: rough, ...more }),
    cream = std(tiles('#d9c596', 0.3, 0.15, 0, 61), 0.55),
    ochre = std(tiles('#b88a4a', 0.24, 0.08, 1, 62), 0.75),
    art = posters(),
    artM = std(art, 0.5, { emissive: '#ffffff', emissiveMap: art, emissiveIntensity: 0.1 }),
    signT = sign(),
    signM = std(signT, 0.7, { emissive: '#ffffff', emissiveMap: signT, emissiveIntensity: 0.12 }),
    glass = new THREE.MeshStandardMaterial({ color: '#22282b', roughness: 0.1, metalness: 0.3, envMapIntensity: 1.5 }),
    add = (m, g) => (panes.get(m) || panes.set(m, []).get(m)).push(g),
    // плоскость с плиткой в настоящем размере
    wall = (Q, m, s0, s1, y0, y1, n) => {
      const g = new THREE.PlaneGeometry(s1 - s0, y1 - y0), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, (s0 + uv.getX(i) * (s1 - s0)) / 1.2, (y0 + uv.getY(i) * (y1 - y0)) / 1.2);
      }
      add(m, g.translate((s0 + s1) / 2, (y0 + y1) / 2, n).applyMatrix4(Q.m));
    },
    pane = (Q, m, s0, s1, y0, y1, n, u = [0, 1]) => {
      const g = new THREE.PlaneGeometry(s1 - s0, y1 - y0), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, u[0] + uv.getX(i) * (u[1] - u[0]));
      add(m, g.translate((s0 + s1) / 2, (y0 + y1) / 2, n).applyMatrix4(Q.m));
    };
  // ── фасад ──
  const violet = '#4a4596', edge = '#8f7c62';
  put(F, L + 0.1, 1.32, 0.16, L / 2, 0.66, 0.1, '#b58a52');
  wall(F, ochre, 3.6, L, 0.02, 1.3, 0.185);
  wall(F, cream, 0, 0.62, LANDING, 4.35, 0.05);
  wall(F, cream, 2.02, 3.42, LANDING, 4.35, 0.05);
  wall(F, cream, 0.62, 2.02, 3.42, 4.35, 0.05);
  put(F, 0.32, 3.1, 0.3, 3.5, 2.85, 0.15, '#cdb98f');
  for (const [s, w] of [[3.86, 0.34], [6.27, 0.5], [12.5, 0.56], [18.42, 0.6]]) {
    put(F, w, 2.72, 0.14, s, 2.95, 0.1, violet);
  }
  put(F, L - 3.4, 2.72, 0.04, L / 2 + 1.7, 2.95, 0.05, '#2a211a');
  pane(F, artM, 4.04, 6.01, 1.7, 4.26, 0.085, [0, 416 / 2048]);
  pane(F, artM, 6.53, 12.21, 1.7, 4.26, 0.085, [416 / 2048, 1240 / 2048]);
  pane(F, artM, 12.79, 18.11, 1.7, 4.26, 0.085, [1240 / 2048, 1]);
  put(F, L - 3.3, 0.14, 0.42, L / 2 + 1.75, 1.55, 0.25, '#ddd6c6'); // белый отлив под афишами
  // козырёк, пояс с буквами, край крыши
  put(F, L - 2.9, 0.16, 1.15, L / 2 + 1.65, 4.38, 0.55, '#d8cdb4');
  put(F, L - 2.86, 0.05, 1.2, L / 2 + 1.65, 4.48, 0.57, edge);
  put(F, 3.2, 0.12, 0.7, 1.55, 4.42, 0.35, '#d8cdb4');
  put(F, 3.24, 0.04, 0.74, 1.55, 4.5, 0.37, edge);
  put(F, L + 0.1, 1.2, 0.3, L / 2, 5.08, 0.1, '#ded5c4');
  pane(F, signM, 3.3, L + 0.04, 4.52, 5.6, 0.26);
  pane(F, signM, -0.04, 3.3, 4.52, 5.6, 0.26, [0, 0.06]);
  put(F, L + 0.5, 0.14, 0.7, L / 2, 5.7, 0.1, '#6d5a42');
  put(F, L + 0.56, 0.05, 0.76, L / 2, 5.79, 0.1, '#a8946f');
  for (let k = 0; k < 9; k++) put(F, 0.05, r.range(0.1, 0.5), 0.01, r.range(0.4, 3.1), 4.1, 0.056, '#8a7a58'); // подтёки
  // дверь нараспашку, внутри свет
  put(F, 1.5, 2.2, 0.05, 1.32, LANDING + 1.1, 0.045, '#2b1f16');
  put(F, 1.3, 2.05, 0.02, 1.32, LANDING + 1.03, 0.07, '#15110d');
  put(F, 0.42, 1.4, 0.01, 1.55, LANDING + 1.15, 0.082, '#5f4a2a');
  put(F, 0.34, 0.12, 0.01, 1.5, LANDING + 1.75, 0.09, '#e8c98a');
  for (let k = 0; k < 4; k++) {
    put(F, 0.3, 0.05, 0.01, 1.55, LANDING + 0.6 + k * 0.28, 0.09, ['#a5432c', '#c9a24a', '#4f7a4a', '#b9b2a0'][k]);
  }
  put(F, 0.92, 2.1, 0.06, 2.55, LANDING + 1.06, 0.12, '#231c22');
  put(F, 0.8, 0.9, 0.02, 2.55, LANDING + 0.6, 0.16, '#2e262e');
  put(F, 0.8, 0.86, 0.02, 2.55, LANDING + 1.56, 0.16, '#2e262e');
  rodF(F, [2.9, LANDING + 0.95, 0.2], [2.9, LANDING + 1.25, 0.2], 0.014, '#a8acae');
  pane(F, new THREE.MeshStandardMaterial({ color: '#e6c22e', roughness: 0.6 }), 0.2, 0.52, 3.0, 3.3, 0.075);
  put(F, 0.3, 0.42, 0.01, 0.36, 2.6, 0.07, '#e9e6da');
  solid.push(paint(new THREE.SphereGeometry(0.1, 14, 10).translate(1.95, 3.98, 0.17).applyMatrix4(F.m), '#f3e6c2'));
  put(F, 0.12, 0.12, 0.12, 1.95, 4.1, 0.1, '#4c4a46');
  // кондиционеры
  const ac = (Q, s, y, n) => {
    put(Q, 0.86, 0.58, 0.3, s, y, n, '#d9d6cc');
    solid.push(
      paint(new THREE.CircleGeometry(0.22, 22).translate(s - 0.14, y, n + 0.152).applyMatrix4(Q.m), '#2a2c2d'),
    );
    solid.push(
      paint(new THREE.TorusGeometry(0.22, 0.012, 6, 22).translate(s - 0.14, y, n + 0.155).applyMatrix4(Q.m), '#b8b5ab'),
    );
    for (let k = 0; k < 4; k++) put(Q, 0.43, 0.01, 0.01, s - 0.14, y - 0.15 + k * 0.1, n + 0.156, '#b8b5ab');
    for (const e of [-0.3, 0.3]) put(Q, 0.04, 0.04, 0.36, s + e, y - 0.31, n - 0.05, '#77797a');
    rodF(Q, [s + 0.4, y - 0.1, n - 0.1], [s + 0.5, y - 1.2, n - 0.14], 0.018, '#cfccc2');
  };
  ac(F, 12.46, 3.9, 0.36);
  // ── крыльцо: площадка, восемь ступеней к дороге, перила ──
  const grey = '#98948b', lip = '#b3afa4';
  put(F, 3.6, LANDING, 1.9, 1.95, LANDING / 2, 1.05, '#a8854f');
  put(F, 3.7, 0.08, 1.98, 1.95, LANDING - 0.04, 1.05, lip);
  const plat = (s0, s1, n0, n1, y) => {
    const [x, z] = F.at((s0 + s1) / 2, (n0 + n1) / 2);
    world.plats.push({ x, z, hx: (s1 - s0) / 2, hz: (n1 - n0) / 2, c: F.ux, s: -F.uz, y });
  };
  plat(0.1, 3.8, -0.1, 2.02, LANDING);
  for (let k = 0; k < 7; k++) {
    const y = LANDING - (k + 1) * 0.16, n = 2.02 + k * 0.31;
    put(F, 2.7, y, 0.32, 1.95, y / 2, n + 0.155, grey);
    put(F, 2.74, 0.04, 0.05, 1.95, y - 0.02, n + 0.3, lip);
    plat(0.6, 3.3, n, n + 0.32, y);
  }
  const wallS = (a, b) => world.seg(F.at(...a), F.at(...b), -5, 2.2, false), iron = '#3b4a56';
  wallS([0.1, 0.1], [0.1, 2.02]);
  wallS([3.8, 0.1], [3.8, 2.02]);
  wallS([0.1, 2.02], [0.6, 2.02]);
  wallS([3.8, 2.02], [3.3, 2.02]);
  wallS([0.6, 2.02], [0.6, 4.15]);
  wallS([3.3, 2.02], [3.3, 4.15]);
  for (const s of [0.6, 3.3]) {
    for (let k = 0; k < 4; k++) {
      const n = 2.02 + k * 0.72, y = Math.max(0, LANDING - ((n - 2.02) / 0.31) * 0.16);
      rodF(F, [s, y - 0.1, n], [s, y + 0.92, n], 0.018, iron);
    }
    for (const h of [0.5, 0.92]) rodF(F, [s, LANDING + h, 2.02], [s, LANDING + h - 1.115, 4.18], 0.02, iron);
  }
  for (const s of [0.14, 3.76]) {
    for (const h of [0.5, 0.92]) rodF(F, [s, LANDING + h, 0.1], [s, LANDING + h, 2.02], 0.02, iron);
    for (const n of [0.15, 1.05, 2.02]) rodF(F, [s, LANDING, n], [s, LANDING + 0.92, n], 0.018, iron);
    for (const h of [0.5, 0.92]) rodF(F, [s, LANDING + h, 2.02], [s < 1 ? 0.6 : 3.3, LANDING + h, 2.02], 0.02, iron);
  }
  // ── клумба с круглым кустом ──
  put(F, 3.1, 0.92, 1.25, 11.4, 0.46, 2.75, '#b98d4c');
  put(F, 3.2, 0.1, 1.35, 11.4, 0.95, 2.75, '#cdb78c');
  world.obb(...F.at(11.4, 2.75), 1.6, 0.66, -Math.atan2(F.uz, F.ux), 1);
  world.surf([F.at(9.8, 2.1), F.at(13, 2.1), F.at(13, 3.4), F.at(9.8, 3.4)], 1);
  // ── левая стена: щели окон, кондиционер, труба ──
  wall(Fl, ochre, 0, Fl.l, 0.02, 5.55, 0.05);
  put(Fl, Fl.l + 0.3, 0.14, 0.5, Fl.l / 2, 5.7, 0.1, '#6d5a42');
  for (let k = 0; k < 5; k++) {
    const s = Fl.l - 2.6 - k * 2.2;
    put(Fl, 0.46, 2.7, 0.06, s, 3.6, 0.06, '#8f6c3a');
    pane(Fl, glass, s - 0.17, s + 0.17, 2.3, 4.9, 0.1);
  }
  ac(Fl, Fl.l - 1.5, 3.75, 0.36);
  rodF(Fl, [Fl.l - 3.7, 2.7, 0.3], [Fl.l - 3.7, 7.3, 0.3], 0.1, '#8a8f92', 0.1, 14);
  rodF(Fl, [Fl.l - 3.7, 7.3, 0.3], [Fl.l - 3.7, 7.5, 0.3], 0.16, '#6c7174', 0.05, 14);
  rodF(Fl, [Fl.l - 3.7, 2.8, 0.3], [Fl.l - 3.7, 2.8, -0.1], 0.1, '#8a8f92', 0.1, 14);
  for (const y of [3.4, 5.2]) put(Fl, 0.26, 0.05, 0.36, Fl.l - 3.7, y, 0.18, '#55595c');
  // ── крыша: вытяжка под шатром и синяя коробка ──
  put(F, 2.0, 0.55, 1.5, 4.6, 5.95, -4.2, '#3a3a3c');
  solid.push(
    paint(
      new THREE.CylinderGeometry(0.5, 1.9, 0.5, 4).rotateY(Math.PI / 4).scale(1, 1, 0.75).translate(4.6, 6.55, -4.2)
        .applyMatrix4(F.m),
      '#26272a',
    ),
  );
  put(F, 3.0, 1.15, 2.1, 13.2, 6.2, -3.6, '#2a4aa5');
  put(F, 3.2, 0.1, 2.3, 13.2, 6.8, -3.6, '#1f387f');
  for (let k = 0; k < 6; k++) put(F, 0.05, 1.1, 0.04, 11.95 + k * 0.5, 6.2, -2.53, '#1f387f');
  rodF(F, [3, 5.7, -7], [3, 8.4, -7], 0.02, '#55595c');
  for (let k = 0; k < 4; k++) {
    rodF(F, [2.5 + k * 0.08, 8.2 - k * 0.25, -7], [3.5 - k * 0.08, 8.2 - k * 0.25, -7], 0.01, '#6c7174');
  }

  // ── мачта связи за домом: решётка, растяжки, красные огни ──
  {
    const H = 46, B = [], w = 0.42, at = (a, y) => [Math.cos(a) * w, y, Math.sin(a) * w], T = 2.094, c = '#3d3a3a';
    for (let k = 0; k < 3; k++) B.push(rod(at(k * T, 0), at(k * T, H), 0.038, c, 0.038, 5));
    for (let y = 0; y < H - 0.5; y += 0.95) {
      for (let k = 0; k < 3; k++) {
        B.push(rod(at(k * T, y), at((k + 1) * T, y + 0.95), 0.015, c, 0.015, 3));
        B.push(rod(at(k * T, y), at((k + 1) * T, y), 0.013, c, 0.013, 3));
      }
    }
    for (const h of [15, 29, 43]) {
      for (let k = 0; k < 3; k++) {
        const a = k * T + 0.5, R = h * 0.42 + 4;
        B.push(rod(at(k * T, h), [Math.cos(a) * R, 0, Math.sin(a) * R], 0.011, '#5a5c5e', 0.011, 3));
      }
    }
    B.push(box(1.3, 0.5, 1.3, 0, 0.2, 0, '#8f8c84'));
    for (const y of [24, 45.8]) B.push(paint(new THREE.SphereGeometry(0.14, 10, 8).translate(0.3, y, 0.3), '#ff2d1f'));
    const m = new THREE.Mesh(merge(B), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })),
      [x, z] = F.at(10.5, -16.2);
    m.position.set(x, G.height(x, z), z);
    m.castShadow = false;
    scene.add(rigid(m));
    world.circle(x, z, 0.9);
  }

  // ночью: прожектор на углу крыши в сторону дороги и светлые витрины
  for (
    const [s, n, y, k] of [[-0.2, 1.1, 5.95, 0], [5, 1.7, 3, 3], [8, 1.7, 3, 3], [11, 1.7, 3, 3], [1.9, 1.4, 3.6, 3]]
  ) {
    LAMPS.push([...F.at(s, n), y, k]);
  }
  put(F, 0.42, 0.3, 0.16, -0.2, 6.0, 0.55, '#3a3d40');

  // ── фонарь справа: бетонный столб с гусиной шеей ──
  {
    const [x, z] = F.at(21.6, 4.6),
      [lx, lz] = F.at(21.2, 6.4),
      ex = lx - x,
      ez = lz - z,
      m = new THREE.Mesh(
        merge([
          rod([0, 0, 0], [0, 7.6, 0], 0.13, '#a39f95', 0.075, 10),
          rod([0, 7.5, 0], [ex * 0.6, 8.5, ez * 0.6], 0.035, '#8b8f91'),
          rod([ex * 0.6, 8.5, ez * 0.6], [ex, 8.6, ez], 0.035, '#8b8f91'),
          box(0.28, 0.12, 0.62, 0, 0, 0, '#c9ccce').rotateY(Math.atan2(ex, ez)).translate(ex * 1.12, 8.6, ez * 1.12),
          box(0.34, 0.5, 0.2, 0, 1.4, 0.2, '#2f6ab0'),
        ]),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
      );
    m.position.set(x, G.height(x, z), z);
    m.castShadow = true;
    scene.add(rigid(m));
    world.circle(x, z, 0.16);
    LAMPS.push([lx, lz, 8.6, 0]);
  }

  // ── техно: две стопки колонок, стол с пультом, бутылки ──
  {
    const B = [],
      coneG = [],
      stack = (s, n, a) => {
        const M4 = new THREE.Matrix4().makeRotationY(a).setPosition(s, 0, n).premultiply(F.m),
          one = (g) => B.push(g.applyMatrix4(M4));
        one(box(0.78, 0.86, 0.66, 0, 0.44, 0, '#161618'));
        one(box(0.66, 0.62, 0.52, 0, 1.19, 0, '#1b1b1d'));
        for (const e of [-0.4, 0.4]) one(box(0.03, 0.88, 0.68, e, 0.44, 0, '#0b0b0c'));
        for (const [y, R] of [[0.44, 0.32], [1.1, 0.19], [1.38, 0.08]]) {
          const z = y > 1 ? 0.262 : 0.332;
          one(paint(new THREE.TorusGeometry(R, 0.018, 8, 34).translate(0, y, z), '#8d9093'));
          if (R > 0.1) {
            const g = new THREE.Mesh(
              merge([
                paint(
                  new THREE.ConeGeometry(R * 0.95, 0.1, 32, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.03),
                  '#2a2b2e',
                ),
                paint(new THREE.SphereGeometry(R * 0.34, 18, 10).scale(1, 1, 0.5), '#c9a21e'),
              ]),
              new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }),
            );
            g.position.set(0, y, z + 0.004);
            g.applyMatrix4(M4);
            coneG.push(g);
          }
        }
        one(box(0.2, 0.012, 0.01, 0, 0.83, 0.336, '#e23b2a'));
        world.obb(...F.at(s, n), 0.42, 0.36, Math.atan2(-F.uz, F.ux) + a, 1.5);
      };
    stack(4.75, 1.15, 0);
    stack(8.55, 1.15, 0);
    const put2 = (...a) => B.push(box(...a).applyMatrix4(F.m));
    // стол: пульт, ноутбук, бутылки, стаканчики
    put2(2.0, 0.05, 0.7, 6.65, 0.84, 1.35, '#6b4a2c');
    for (const e of [5.75, 7.55]) for (const n of [1.06, 1.64]) put2(0.05, 0.84, 0.05, e, 0.42, n, '#3a3b3d');
    put2(0.62, 0.07, 0.36, 6.35, 0.9, 1.32, '#101113');
    for (const e of [-0.19, 0.19]) {
      B.push(
        paint(
          new THREE.CylinderGeometry(0.12, 0.12, 0.02, 26).translate(6.35 + e, 0.945, 1.32).applyMatrix4(F.m),
          '#3d4044',
        ),
      );
    }
    for (let k = 0; k < 4; k++) {
      put2(0.012, 0.02, 0.05, 6.32 + k * 0.02, 0.945, 1.44, ['#e23b2a', '#e9b92a', '#3fae4a', '#dfe3e6'][k]);
    }
    put2(0.36, 0.015, 0.25, 6.95, 0.875, 1.3, '#77797c');
    B.push(box(0.36, 0.24, 0.012, 0, 0, 0, '#5b86a5', -0.25).translate(6.95, 0.99, 1.46).applyMatrix4(F.m));
    const btl = (s, n, y, col, k = 1) => {
      B.push(
        paint(
          new THREE.CylinderGeometry(0.034 * k, 0.034 * k, 0.17 * k, 12).translate(s, y + 0.085 * k, n).applyMatrix4(
            F.m,
          ),
          col,
        ),
        paint(
          new THREE.CylinderGeometry(0.012 * k, 0.026 * k, 0.09 * k, 10).translate(s, y + 0.215 * k, n).applyMatrix4(
            F.m,
          ),
          col,
        ),
        paint(
          new THREE.CylinderGeometry(0.0348 * k, 0.0348 * k, 0.06 * k, 12).translate(s, y + 0.09 * k, n).applyMatrix4(
            F.m,
          ),
          '#e4dcc4',
        ),
      );
    };
    for (
      const [s, n, c, k] of [[7.3, 1.2, '#4a2f12', 1], [7.42, 1.36, '#2f4f22', 1], [7.36, 1.55, '#4a2f12', 1], [
        5.86,
        1.25,
        '#c9d6da',
        1.25,
      ], [
        5.95,
        1.5,
        '#c98a1c',
        1.7,
      ]]
    ) btl(s, n, 0.865, c, k);
    for (const [s, n] of [[6.05, 1.58], [6.72, 1.62], [7.18, 1.6]]) {
      B.push(
        paint(new THREE.CylinderGeometry(0.036, 0.026, 0.09, 12).translate(s, 0.91, n).applyMatrix4(F.m), '#efeee9'),
      );
    }
    // пустые под ногами и ящик
    for (let k = 0; k < 9; k++) {
      const s = r.range(-6, 8), n = r.range(5.3, 9.5);
      B.push(
        paint(
          new THREE.CylinderGeometry(0.033, 0.033, 0.18, 10).rotateZ(Math.PI / 2).rotateY(r() * 6).translate(
            s,
            0.036,
            n,
          ).applyMatrix4(F.m),
          r.pick(['#4a2f12', '#2f4f22', '#b9c6ca']),
        ),
      );
    }
    put2(0.42, 0.28, 0.32, 9.5, 0.14, 1.5, '#8a2f26');
    for (const e of [-0.12, 0, 0.12]) for (const n of [1.42, 1.58]) btl(9.5 + e, n, 0.06, '#4a2f12');
    world.obb(...F.at(6.65, 1.35), 1.0, 0.36, Math.atan2(-F.uz, F.ux), 0.95);
    const m = new THREE.Mesh(merge(B), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    for (const g of coneG) {
      scene.add(g);
      stage.cones.push(g);
    }
    stage.table = F.at(6.65, 2.4);
  }
  // цветные прожекторы под козырьком и пятна от них на асфальте
  {
    const [c, g] = canvas(128), q = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    q.addColorStop(0, 'rgba(255,255,255,1)');
    q.addColorStop(0.5, 'rgba(255,255,255,.42)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, 128, 128);
    const map = tex(c, { repeat: false });
    [[4.4, '#ff2a55'], [7.2, '#2a7bff'], [9.8, '#30ff7a']].forEach(([s, col], i) => {
      const M1 = new THREE.MeshBasicMaterial({
          map,
          color: col,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          polygonOffset: true,
          polygonOffsetFactor: -3,
        }),
        o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 8).rotateX(-Math.PI / 2), M1);
      o.renderOrder = 2;
      o.visible = false;
      scene.add(o);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), new THREE.MeshBasicMaterial({ color: col }));
      b.position.set(...((p) => [p[0], 4.22, p[1]])(F.at(s, 0.95)));
      scene.add(b);
      stage.spots.push({ o, b, col: new THREE.Color(col), k: i });
      put(F, 0.13, 0.12, 0.13, s, 4.26, 0.86, '#17181a');
    });
  }

  // ── та самая тарелка с фотки ──
  {
    const prof = [
        [0.01, -0.62],
        [1.4, -0.6],
        [2.6, -0.42],
        [4.3, -0.12],
        [5.2, 0.02],
        [5.25, 0.1],
        [4.4, 0.28],
        [2.9, 0.62],
        [2.75, 0.68],
        [2.6, 0.98],
        [
          1.7,
          1.3,
        ],
        [0.01, 1.38],
      ].map((p) => new THREE.Vector2(...p)),
      hull = new THREE.LatheGeometry(prof, 72),
      col = new Float32Array(hull.attributes.position.count * 3),
      P = hull.attributes.position,
      a = new THREE.Color('#1c4f86'),
      b = new THREE.Color('#3f8fb5'),
      d = new THREE.Color('#0f2c52'),
      q = new THREE.Color();
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i);
      q.copy(a).lerp(b, smooth(0.6, 1.1, y)).lerp(d, smooth(0.05, -0.2, y));
      q.toArray(col, i * 3);
    }
    hull.setAttribute('color', new THREE.BufferAttribute(col, 3));
    hull.deleteAttribute('uv');
    const plates = [];
    for (let k = 0; k < 14; k++) {
      const t = (k / 14) * 6.283;
      plates.push(
        box(1.0, 0.05, 0.62, 0, 0, 0, k % 3 ? '#2a659c' : '#4aa0c4', 0, 0, 0).rotateX(0.235).rotateY(0).translate(
          0,
          0.5,
          3.6,
        ).rotateY(t),
      );
      plates.push(box(0.05, 0.05, 2.0, 0, 0, 0, '#0f2c52').rotateX(0.235).translate(0.62, 0.47, 3.75).rotateY(t));
    }
    const ship = new THREE.Group(),
      body = new THREE.Mesh(
        hull,
        new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.32, envMapIntensity: 1.6 }),
      ),
      deck = new THREE.Mesh(
        merge(plates),
        new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.4 }),
      ),
      glow = new THREE.Mesh(
        merge([
          paint(new THREE.TorusGeometry(4.75, 0.09, 8, 72).rotateX(Math.PI / 2).translate(0, -0.08, 0), '#9fb4ff'),
          paint(new THREE.CircleGeometry(1.5, 36).rotateX(Math.PI / 2).translate(0, -0.63, 0), '#b9c9ff'),
        ]),
        new THREE.MeshBasicMaterial({ vertexColors: true }),
      ),
      [x, z] = F.at(31, -27);
    ship.add(body, deck, glow);
    ship.position.set(x, 19.5, z);
    ship.scale.setScalar(1.7);
    ship.rotation.order = 'YXZ';
    ship.rotation.y = PARTY.yaw - 0.62;
    ship.userData.home = [x, 19.5, z];
    scene.add(ship);
    stage.ufo = ship;
  }
  G.thaw(...F.at(1.95, 4.6), 2.4, 0.5);
  G.thaw(...F.at(6, 3), 4, 0.35);
}
