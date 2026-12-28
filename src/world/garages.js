import { relief } from './terrain.js';
import * as THREE from 'three';
import { box, canvas, lighter, merge, paint, rng, rod, tex } from '../core/utils.js';

// Гаражи у стоянки: как на панораме 2026 года.
const spots = (g, r, n, w, h, c, a0 = 0.05, a1 = 0.25, s0 = 1, s1 = 14) => {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = r.range(a0, a1);
    g.fillStyle = Array.isArray(c) ? r.pick(c) : c;
    g.beginPath();
    g.ellipse(r() * w, r() * h, r.range(s0, s1), r.range(s0, s1) * r.range(0.4, 1.6), r() * 3, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
};
const drips = (g, r, n, w, y0, h, c) => {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = y0 + r() * h * 0.5, l = r.range(12, h * 0.6), q = g.createLinearGradient(0, y, 0, y + l);
    q.addColorStop(0, c);
    q.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = q;
    g.globalAlpha = r.range(0.15, 0.5);
    g.fillRect(x, y, r.range(1, 5), l);
  }
  g.globalAlpha = 1;
};
function leaves(base, draw, seed) { // ворота: две створки
  const W = 512, H = 400, [c, g] = canvas(W, H), r = rng(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  spots(g, r, 240, W, H, ['#ffffff', '#000000'], 0.01, 0.05, 6, 60);
  draw(g, r, W, H);
  drips(g, r, 26, W, 0, H, 'rgba(60,34,20,.7)');
  spots(g, r, 60, W, H, ['#4d2a18', '#6b3b20'], 0.08, 0.4, 0.6, 3);
  const q = g.createLinearGradient(0, H * 0.78, 0, H);
  q.addColorStop(0, 'rgba(40,36,30,0)');
  q.addColorStop(1, 'rgba(40,36,30,.6)');
  g.fillStyle = q;
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(10,10,10,.85)';
  g.fillRect(W / 2 - 1.5, 0, 3, H);
  g.strokeStyle = 'rgba(10,10,10,.6)';
  g.lineWidth = 5;
  g.strokeRect(0, 0, W, H);
  for (const x of [6, W - 16]) {
    for (const y of [50, 200, 345]) {
      g.fillStyle = 'rgba(20,20,20,.8)';
      g.fillRect(x, y, 10, 26);
    }
  }
  return lighter(tex(c, { repeat: false }));
}
const door1 = () =>
  leaves('#565d66', (g, r, W, H) => {
    g.fillStyle = '#17181a';
    g.fillRect(W * 0.52, H * 0.42, 16, 20);
    g.strokeStyle = '#8b8e90';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(W * 0.52 + 8, H * 0.42, 7, Math.PI, 0);
    g.stroke();
    g.fillStyle = '#a89b80';
    g.fillRect(W * 0.54, H * 0.665, 86, 9);
    g.fillStyle = '#2a2b2d';
    g.fillRect(W * 0.52, H * 0.65, 18, 20);
    g.fillStyle = '#d9a81c';
    g.beginPath();
    g.moveTo(8, H * 0.55);
    g.lineTo(56, H * 0.48);
    g.lineTo(52, H * 0.55);
    g.lineTo(14, H * 0.63);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.fillRect(16, H * 0.56, 18, 3);
  }, 11);
const door2 = () =>
  leaves('#a8a69c', (g, r, W, H) => {
    spots(g, r, 260, W, H * 0.6, ['#c9c7bd', '#7d6a58', '#8d8a80'], 0.08, 0.4, 3, 26);
    drips(g, r, 40, W, 0, H * 0.6, 'rgba(110,55,25,.9)');
    g.fillStyle = '#7d2a22';
    g.fillRect(W * 0.17, H * 0.52, W * 0.66, H * 0.48);
    const q = g.createLinearGradient(W * 0.5, 0, W * 0.83, 0);
    q.addColorStop(0, 'rgba(120,78,48,.9)');
    q.addColorStop(1, 'rgba(150,128,100,.95)');
    g.fillStyle = q;
    g.fillRect(W * 0.5, H * 0.55, W * 0.33, H * 0.45);
    spots(g, r, 1, 1, 1, '#000');
    for (let i = 0; i < 190; i++) {
      g.globalAlpha = r.range(0.1, 0.55);
      g.fillStyle = r.pick(['#5a2f1c', '#8a5a35', '#3c2016', '#a08a6c']);
      g.beginPath();
      g.ellipse(r.range(W * 0.18, W * 0.82), r.range(H * 0.5, H), r.range(2, 14), r.range(3, 24), 0, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = '#b3b4ae';
    g.fillRect(0, H * 0.54, W * 0.17, H * 0.46);
    g.fillRect(W * 0.83, H * 0.54, W * 0.17, H * 0.46);
  }, 12);
const door3 = () =>
  leaves('#535c65', (g, r, W, H) => {
    g.fillStyle = 'rgba(130,132,124,.35)';
    g.fillRect(W * 0.52, H * 0.55, W * 0.46, H * 0.43);
    g.fillStyle = 'rgba(30,36,44,.35)';
    g.fillRect(8, 8, W * 0.46, H * 0.5);
    g.fillStyle = '#6b4a2c';
    g.fillRect(W * 0.535, H * 0.42, 12, 16);
  }, 13);
const door4 = () =>
  leaves('#7b8589', (g, r, W, H) => {
    g.fillStyle = 'rgba(120,136,132,.55)';
    g.fillRect(8, H * 0.52, W - 16, H * 0.46);
  }, 14);
// три выгоревших листка на воротах родителей, как на панораме; что на них, с дороги не прочесть, текст со слов хозяина
function notes() {
  const [c, g] = canvas(640, 300), r = rng(31);
  const sheet = (x, y, w, h, a, bg, f) => {
    g.save();
    g.translate(x + w / 2, y + h / 2);
    g.rotate(a);
    g.fillStyle = bg;
    g.fillRect(-w / 2, -h / 2, w, h);
    f(w, h);
    for (let i = 0; i < 40; i++) {
      g.globalAlpha = r.range(0.05, 0.22);
      g.fillStyle = r.pick(['#6b5a3c', '#ffffff', '#7a6a52']);
      g.beginPath();
      g.ellipse(r.range(-w / 2, w / 2), r.range(-h / 2, h / 2), r.range(1, 9), r.range(1, 14), 0, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    g.restore();
  };
  const words = (L, s, col) => {
    g.fillStyle = col;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `800 ${s}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
    L.forEach((t, i) => g.fillText(t, 0, (i - (L.length - 1) / 2) * s * 1.12, 190));
  };
  sheet(12, 30, 176, 236, 0.03, '#d9d8cd', () => { // «остановка запрещена», распечатка
    g.lineWidth = 16;
    g.fillStyle = '#3d5a94';
    g.strokeStyle = '#a8382f';
    g.beginPath();
    g.arc(0, 0, 66, 0, 7);
    g.fill();
    g.stroke();
    for (const s of [1, -1]) {
      g.beginPath();
      g.moveTo(-46 * s, -46);
      g.lineTo(46 * s, 46);
      g.stroke();
    }
  });
  sheet(216, 22, 208, 240, -0.02, '#e0dccb', () => words(['МАШИНЫ', 'НЕ', 'СТАВИТЬ'], 50, '#8e2a22'));
  sheet(452, 34, 176, 230, 0.025, '#d5d6cf', () => words(['ВЫЕЗД', 'ИЗ ГАРАЖА'], 38, '#33383c'));
  return lighter(tex(c, { repeat: false }));
}
function brick() {
  const [c, g] = canvas(256, 256), r = rng(21);
  g.fillStyle = '#4d483c';
  g.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 2; i++) {
      const x = i * 128 + 2, y = j * 64 + 2;
      g.fillStyle = r.pick(['#c2b184', '#b7a679', '#cbbb8f', '#ad9d74']);
      g.fillRect(x, y, 124, 59);
      for (let k = 0; k < 11; k++) {
        g.fillStyle = 'rgba(60,48,28,.4)';
        g.fillRect(x + 4 + k * 11.2, y, 4, 59);
        g.fillStyle = 'rgba(255,250,225,.16)';
        g.fillRect(x + 9 + k * 11.2, y, 3, 59);
      }
    }
  }
  spots(g, r, 60, 256, 256, ['#3c3526', '#5b523c'], 0.03, 0.14, 4, 26);
  return lighter(tex(c));
}
// железный гараж с краю: мастерская и скупка. Заезжаешь носом внутрь. x от A до B, z от улицы Z0 до задней стенки Z1
const A = -1.62, B = 3.78, Z0 = 0.3, Z1 = -6.5, HB = 2.95, DA = -1.1, DB = 3.26, DH = 2.62;
const board = () => {
  const [c, g] = canvas(1024, 176), r = rng(31);
  g.fillStyle = '#16181b';
  g.fillRect(0, 0, 1024, 176);
  g.strokeStyle = '#d8a43a';
  g.lineWidth = 7;
  g.strokeRect(12, 12, 1000, 152);
  g.fillStyle = '#e9e6dc';
  g.font = '900 104px "Arial Black", Impact, sans-serif';
  g.textBaseline = 'middle';
  g.fillText('ТЮНИНГ', 44, 94, 530);
  g.fillStyle = '#d8a43a';
  g.font = '800 46px Arial, sans-serif';
  g.fillText('СКУПКА АВТО', 612, 62, 370);
  g.fillStyle = '#b9bdbf';
  g.font = '700 36px Arial, sans-serif';
  g.fillText('без лишних вопросов', 612, 118, 370);
  spots(g, r, 160, 1024, 176, ['#000000', '#5b3a22'], 0.03, 0.14, 1, 9);
  drips(g, r, 30, 1024, 0, 176, '#3a2a1c');
  return lighter(tex(c, { repeat: false }));
};
const ribs = (base, low) => { // профлист изнутри: понизу крашеная полоса
  const [c, g] = canvas(512, 256), r = rng(77);
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = low;
  g.fillRect(0, 158, 512, 98);
  g.fillStyle = '#d8a43a';
  g.fillRect(0, 150, 512, 8);
  for (let x = 0; x < 512; x += 32) {
    g.fillStyle = 'rgba(0,0,0,.2)';
    g.fillRect(x, 0, 5, 256);
    g.fillStyle = 'rgba(255,255,255,.12)';
    g.fillRect(x + 6, 0, 4, 256);
  }
  spots(g, r, 130, 512, 256, ['#000000', '#5b3a22'], 0.02, 0.1, 1, 12);
  drips(g, r, 16, 512, 0, 200, '#3a2a1c');
  return lighter(tex(c, { repeat: false }));
};
const slab = () => { // наливной пол: пятна масла, следы шин, разметка
  const [c, g] = canvas(512, 640), r = rng(12);
  g.fillStyle = '#77797a';
  g.fillRect(0, 0, 512, 640);
  spots(g, r, 300, 512, 640, ['#ffffff', '#000000'], 0.01, 0.05, 4, 46);
  spots(g, r, 26, 512, 640, '#0b0b0b', 0.12, 0.4, 5, 34);
  g.strokeStyle = 'rgba(10,10,10,.32)';
  for (const x of [172, 330]) {
    g.lineWidth = 19;
    g.beginPath();
    g.moveTo(x, 640);
    g.bezierCurveTo(x + 6, 460, x - 8, 300, x, 120);
    g.stroke();
  }
  g.strokeStyle = '#d8a43a';
  g.lineWidth = 7;
  g.strokeRect(74, 48, 364, 560);
  spots(g, r, 120, 512, 640, '#6d6f70', 0.2, 0.6, 1, 8);
  return lighter(tex(c, { repeat: false }));
};
function bay(g, { G, P, seg, mesh, world, u, n }) {
  const w = B - A, l = Z0 - Z1, cx = (A + B) / 2, cz = (Z0 + Z1) / 2, k = '#1c1f23', k2 = '#2a2e33', S = [];
  const wall = (len, X, y, Z, turn, hh) => { // снаружи: лист и рёбра
    S.push(box(turn ? 0.03 : len, hh, turn ? len : 0.03, X, y, Z, k));
    const N = Math.max(1, Math.round(len / 0.55));
    for (let i = 0; i <= N; i++) {
      const o = -len / 2 + (i * len) / N;
      S.push(box(0.05, hh, 0.05, turn ? X : X + o, y, turn ? Z + o : Z, k2));
    }
  };
  wall(l, A, HB / 2, cz, 1, HB);
  wall(l, B, HB / 2, cz, 1, HB);
  wall(w, cx, HB / 2, Z1, 0, HB);
  wall(DA - A, (A + DA) / 2, HB / 2, Z0, 0, HB);
  wall(B - DB, (B + DB) / 2, HB / 2, Z0, 0, HB);
  wall(DB - DA, (DA + DB) / 2, (HB + DH) / 2, Z0, 0, HB - DH);
  S.push(
    box(w + 0.3, 0.06, l + 0.4, cx, HB + 0.05, cz, '#26282a', 0, 0, 0.012),
    box(DB - DA + 0.2, 0.34, 0.3, (DA + DB) / 2, DH + 0.1, Z0 - 0.2, '#6f7477'), // короб рольставни
    box(DB - DA, 0.09, 0.05, (DA + DB) / 2, DH - 0.09, Z0 - 0.16, '#d8a43a'),
    box(w - 0.3, 0.74, 0.05, cx, HB + 0.46, Z0 + 0.06, '#101214'),
    box(0.06, 0.6, 0.6, A + 0.5, HB + 0.3, Z0 - 0.3, k2, 0.7),
    box(0.06, 0.6, 0.6, B - 0.5, HB + 0.3, Z0 - 0.3, k2, 0.7),
  );
  for (const x of [DA, DB]) S.push(box(0.07, DH, 0.12, x, DH / 2, Z0 - 0.08, '#d8a43a'));
  const iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.15 });
  const out = mesh(merge(S), iron);
  const sign = mesh(
    new THREE.PlaneGeometry(w - 0.36, 0.68).translate(cx, HB + 0.46, Z0 + 0.09),
    new THREE.MeshStandardMaterial({ map: board(), roughness: 0.8 }),
    false,
  );
  // изнутри: стенки видны только с внутренней стороны, поэтому в мастерской камера смотрит сквозь ближнюю
  const plate = (len, hh, X, y, Z, ry, m) =>
      mesh(new THREE.PlaneGeometry(len, hh).rotateY(ry).translate(X, y, Z), m, false),
    wm = new THREE.MeshStandardMaterial({ map: ribs('#c9c7bd', '#3f5a63'), roughness: 0.75, metalness: 0.1 }),
    e = 0.03;
  plate(l, HB, A + e, HB / 2, cz, Math.PI / 2, wm);
  plate(l, HB, B - e, HB / 2, cz, -Math.PI / 2, wm);
  plate(w, HB, cx, HB / 2, Z1 + e, 0, wm);
  mesh(
    new THREE.PlaneGeometry(w, l).rotateX(Math.PI / 2).translate(cx, HB - e, cz),
    new THREE.MeshStandardMaterial({ color: '#8d9091', roughness: 0.9 }),
    false,
  );
  mesh(
    new THREE.PlaneGeometry(w - 0.04, l, 12, 16).rotateX(-Math.PI / 2).translate(cx, 0.105, cz),
    new THREE.MeshStandardMaterial({ map: slab(), roughness: 0.38, metalness: 0.05 }),
    false,
  );
  G.push(
    box(DB - DA, 0.02, 0.5, (DA + DB) / 2, 0.055, Z0 + 0.22, '#7b7d7e', 0.16),
  );
  // лампы под потолком
  const L = [];
  for (const z of [-1.2, -3.2, -5.2]) {
    for (const x of [cx - 1.35, cx + 1.35]) L.push(box(0.12, 0.05, 1.5, x, HB - 0.09, z, '#ffffff'));
  }
  mesh(merge(L), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.52, 1.45) }), false);
  // вещи у стен: каждая стенка своей группой, чтобы не загораживали машину
  const tyre = (R, x, y, z, c = '#b4b8bb') => [
    paint(new THREE.TorusGeometry(R * 0.78, R * 0.24, 10, 28).rotateY(Math.PI / 2).translate(x, y, z), '#131314'),
    paint(new THREE.CylinderGeometry(R * 0.56, R * 0.56, 0.08, 24).rotateZ(Math.PI / 2).translate(x, y, z), c),
    paint(new THREE.CylinderGeometry(R * 0.16, R * 0.16, 0.1, 12).rotateZ(Math.PI / 2).translate(x, y, z), '#17181a'),
  ];
  const left = [], right = [], rear = [], T = ['#a5120f', '#d8a43a', '#3e5a6a', '#6b6d6e'];
  for (const [y, zs] of [[1.35, [-1.0, -1.72, -2.44]], [2.15, [-1.0, -1.72, -2.44]]]) {
    left.push(
      box(0.05, 0.04, 2.4, A + 0.3, y - 0.36, -1.72, k2),
      box(0.3, 0.04, 0.04, A + 0.16, y - 0.36, -0.6, k2),
      box(0.3, 0.04, 0.04, A + 0.16, y - 0.36, -2.84, k2),
    );
    zs.forEach((z, i) =>
      left.push(...tyre(0.33, A + 0.2, y, z, ['#b98a2e', '#b4b8bb', '#1b1c1e', '#e6e8e9'][(i + (y > 2 ? 2 : 0)) % 4]))
    );
  }
  for (let i = 0; i < 4; i++) {
    left.push(
      paint(
        new THREE.TorusGeometry(0.24, 0.09, 10, 24).rotateX(Math.PI / 2).translate(A + 0.42, 0.14 + i * 0.18, -5.6),
        '#151515',
      ),
    );
  }
  // компрессор и баллоны
  right.push(
    paint(new THREE.CapsuleGeometry(0.2, 0.7, 6, 18).rotateX(Math.PI / 2).translate(B - 0.32, 0.42, -5.3), '#a5120f'),
    box(0.26, 0.24, 0.32, B - 0.32, 0.72, -5.25, '#1b1c1e'),
    paint(new THREE.CylinderGeometry(0.12, 0.12, 1.3, 16).translate(B - 0.22, 0.68, -4.35), '#2c5f8a'),
    paint(new THREE.CylinderGeometry(0.12, 0.12, 1.3, 16).translate(B - 0.22, 0.68, -4.08), '#7a7d80'),
    box(0.05, 0.95, 2.1, B - 0.07, 1.75, -2.1, '#5b4630'), // щит с ключами
  );
  for (let i = 0; i < 11; i++) {
    const z = -1.18 - i * 0.18, h = 0.2 + ((i * 7) % 5) * 0.05;
    right.push(
      box(0.02, h, 0.035, B - 0.11, 1.95 - h / 2 + 0.18, z, '#a9adb0'),
      box(0.02, 0.05, 0.06, B - 0.11, 2.15, z, i % 3 ? '#a9adb0' : T[i % 4]),
    );
  }
  // задняя стенка: верстак, красный ящик с инструментом, краски
  rear.push(
    box(2.4, 0.06, 0.55, A + 1.55, 0.92, Z1 + 0.36, '#6a5236'),
    box(2.2, 0.05, 0.45, A + 1.55, 0.3, Z1 + 0.36, '#4a3a28'),
    box(2.6, 0.04, 0.26, A + 1.6, 1.62, Z1 + 0.18, '#5b4630'),
    box(0.95, 0.95, 0.48, B - 0.85, 0.53, Z1 + 0.34, '#a5120f'),
    box(0.99, 0.04, 0.52, B - 0.85, 1.02, Z1 + 0.34, '#17181a'),
    box(0.16, 0.22, 0.2, A + 0.85, 1.06, Z1 + 0.4, '#3e5a6a'),
    rod([A + 1.3, 0.97, Z1 + 0.3], [A + 1.85, 0.97, Z1 + 0.45], 0.018, '#8d9092'),
  );
  for (const x of [A + 0.42, A + 2.68]) {
    for (const z of [Z1 + 0.14, Z1 + 0.58]) rear.push(box(0.06, 0.9, 0.06, x, 0.46, z, '#3a3d40'));
  }
  for (let i = 0; i < 5; i++) rear.push(box(0.9, 0.012, 0.01, B - 0.85, 0.24 + i * 0.16, Z1 + 0.585, '#d5d8da'));
  for (let i = 0; i < 13; i++) {
    rear.push(
      paint(
        new THREE.CylinderGeometry(0.034, 0.034, 0.2, 14).translate(A + 0.45 + i * 0.18, 1.74, Z1 + 0.18),
        ['#a5120f', '#143c9c', '#e3ab00', '#e9ebec', '#0f8f8a', '#d6568e', '#17181a'][i % 7],
      ),
    );
    rear.push(
      paint(
        new THREE.CylinderGeometry(0.018, 0.03, 0.03, 12).translate(A + 0.45 + i * 0.18, 1.855, Z1 + 0.18),
        '#d5d8da',
      ),
    );
  }
  const [mL, mR, mB] = [left, right, rear].map((q) =>
    mesh(merge(q.map((e) => (e.index ? e.toNonIndexed() : e))), iron)
  );
  seg(A, Z0, A, Z1);
  seg(B, Z0, B, Z1);
  seg(A, Z1, B, Z1);
  seg(A, Z0, DA, Z0);
  seg(DB, Z0, B, Z0);
  world.surf([P(A, Z1), P(B, Z1), P(B, Z0), P(A, Z0)], HB + 0.09);
  world.surf([P(A, Z1), P(B, Z1), P(B, Z0 + 0.1), P(A, Z0 + 0.1)], 0.105);
  // подставка под мастерской: видна только из меню, когда земля перед камерой срезана
  const base = mesh(box(w + 16, 5, l + 6, cx, -2.56, cz, '#1a1d20'), iron, false);
  base.visible = false;
  relief.cut([P(A, Z1), P(B, Z1), P(B, Z0), P(A, Z0)]);
  const c = P(cx, cz);
  world.bay = {
    x: c[0],
    z: c[1],
    a: Math.atan2(-n.x, -n.z), // носом внутрь
    path: [P(cx, Z1 + 0.1), P(cx, Z0 + 1.6)], // под полом асфальт, без травы
    half: [w / 2, l / 2],
    // где точка внутри мастерской: вдоль ряда и к улице от середины
    at: (x, z) => [(x - c[0]) * u.x + (z - c[1]) * u.z, (x - c[0]) * n.x + (z - c[1]) * n.z],
    // меню открыто: крыша и внешние стены не мешают камере. dx, dz: где камера
    open(on, dx = 0, dz = 0) {
      out.visible = sign.visible = !on;
      base.visible = on;
      mL.visible = !on || dx > -w / 2;
      mR.visible = !on || dx < w / 2;
      mB.visible = !on || dz > -l / 2;
    },
  };
}
export function buildGarages(scene, ring, M, world) {
  const [b, a] = ring,
    L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    u = new THREE.Vector3((b[0] - a[0]) / L, 0, (b[1] - a[1]) / L),
    n = new THREE.Vector3(-u.z, 0, u.x),
    D = 4.4,
    g = new THREE.Group(); // x вдоль ряда от улицы, z к стоянке
  g.matrixAutoUpdate = false;
  g.matrix.makeBasis(u, new THREE.Vector3(0, 1, 0), n).setPosition(a[0], 0, a[1]);
  scene.add(g);
  const P = (x, z) => [a[0] + u.x * x + n.x * z, a[1] + u.z * x + n.z * z],
    seg = (x0, z0, x1, z1) => world.seg(P(x0, z0), P(x1, z1), -5, 3);
  const mesh = (q, m, sh = true) => {
      const e = new THREE.Mesh(q, m);
      e.castShadow = sh;
      e.receiveShadow = true;
      g.add(e);
      return e;
    },
    bm = new THREE.MeshStandardMaterial({ map: brick(), roughness: 0.9 });
  const plane = (w, h, x, y, z, ry = 0, S = 1.6) => {
    const q = new THREE.PlaneGeometry(w, h), U = q.attributes.uv;
    for (let i = 0; i < U.count; i++) U.setXY(i, (U.getX(i) * w) / S + x, (U.getY(i) * h) / S);
    return q.rotateY(ry).translate(x, y, z);
  };
  const x0 = 3.9,
    doors = [[5.0, 8.0, door1], [9.1, 11.3, door2], [12.0, 14.9, door3], [15.5, 18.5, door4]],
    H = 2.8,
    dh = 2.3,
    W = [];
  let x = x0;
  for (const [p, q] of [...doors, [L, L]]) {
    if (p > x) W.push(plane(p - x, H, (p + x) / 2, H / 2, 0));
    if (q > p) W.push(plane(q - p, H - dh, (p + q) / 2, (H + dh) / 2, 0));
    x = q;
  }
  W.push(
    plane(D, H, x0, H / 2, -D / 2, -Math.PI / 2),
    plane(D, H, L, H / 2, -D / 2, Math.PI / 2),
    plane(L - x0, H, (x0 + L) / 2, H / 2, -D, Math.PI),
  );
  // куски стены одним мешем: по отдельности это была дюжина вызовов отрисовки на ряд гаражей
  mesh(merge(W.map((q) => (q.index ? q.toNonIndexed() : q))), bm);
  for (const [p, q, f] of doors) {
    mesh(
      new THREE.PlaneGeometry(q - p, dh).translate((p + q) / 2, dh / 2, -0.06),
      new THREE.MeshStandardMaterial({ map: f(), roughness: 0.6, metalness: 0.25 }),
    );
  }
  mesh(
    new THREE.PlaneGeometry(0.75, 0.35).translate(16.35, 1.93, -0.045),
    new THREE.MeshStandardMaterial({ map: notes(), roughness: 0.9, transparent: true, alphaTest: 0.3 }),
    false,
  );
  const G = [
    box(L - x0 + 0.35, 0.16, D + 0.5, (L + x0) / 2, H + 0.08, -D / 2 + 0.02, '#2d2c2b'),
    box(L - x0 + 0.4, 0.05, 0.1, (L + x0) / 2, H + 0.17, 0.24, '#8b8d8e'),
    box(0.95, 0.86, 0.02, 8.55, 1.75, 0.012, '#80868b'),
  ];
  for (let y = 1.42; y < 2.1; y += 0.21) G.push(box(0.95, 0.012, 0.026, 8.55, y, 0.012, '#555b60'));
  for (const [p, q] of doors) {
    G.push(
      box(q - p + 0.1, 0.07, 0.1, (p + q) / 2, dh + 0.02, -0.02, '#3a3d40'),
      box(q - p + 0.3, 0.08, 0.7, (p + q) / 2, 0.03, 0.2, '#8f8d86'),
    );
  }
  bay(g, { G, P, seg, mesh, world, u, n });
  // за последними воротами: ржавый железный ящик и белая труба
  for (let i = 0; i < 9; i++) {
    G.push(
      box(0.27, 2.25, 0.05, L + 0.45 + i * 0.27, 1.13, -0.5 + (i % 2) * 0.03, i % 3 ? '#7c7a72' : '#6d6257'),
      box(0.27, 2.25, 0.05, L + 0.45 + i * 0.27, 1.13, -3.2, '#6d6a62'),
    );
  }
  for (const X of [L + 0.32, L + 2.75]) G.push(box(0.05, 2.25, 2.75, X, 1.13, -1.85, '#77746b'));
  G.push(
    box(2.6, 0.06, 2.9, L + 1.53, 2.28, -1.85, '#4b4640', 0, 0, 0.02),
    box(0.9, 0.5, 0.02, L + 0.9, 0.35, -0.44, '#5a3322'),
    box(0.5, 0.34, 0.02, L + 2.0, 1.75, -0.44, '#6b3f28'),
    rod([L + 0.15, 0, 0.1], [L + 0.15, 2.9, 0.1], 0.05, '#c9c9c4'),
  );
  mesh(merge(G), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.15 }));
  {
    const q = new THREE.SphereGeometry(1, 22, 12), A = q.attributes.position, r = rng(5);
    for (let i = 0; i < A.count; i++) {
      const f = 0.86 + Math.sin(A.getX(i) * 9) * 0.05 + Math.cos(A.getZ(i) * 11) * 0.06;
      A.setXYZ(i, A.getX(i) * 1.5 * f, A.getY(i) * 0.42 * f, A.getZ(i) * 3.1 * f);
    }
    q.computeVertexNormals();
    mesh(paint(q.translate(-3.6, -0.05, -3.4), '#3a2f26'), M.prop);
  }
  seg(L + 0.3, -0.45, L + 2.8, -0.45);
  seg(L + 2.8, -0.45, L + 2.8, -3.2);
  seg(x0, -4.5, L, -4.5);
  seg(x0, 0, L, 0);
  seg(L, 0, L, -4.5);
}
