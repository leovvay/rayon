// Набор для зданий, которые в городе одни такие: краска с фактурой, лист окон и вывесок, сборка одного места.
import * as THREE from 'three';
import { Q } from '../core/quality.js';
import { S } from '../core/seasons.js';
import { box, canvas, merge, paint, rng, rod, tex } from '../core/utils.js';
import { indexed, lean, reach } from '../render/geometry.js';
import { N } from './daytime.js';

// из чего сделано: по этому числу шейдер рисует фактуру
export const K = {
  plaster: 0,
  sheet: 1,
  pebble: 2,
  paving: 3,
  rubble: 4,
  seam: 5,
  plank: 6,
  tile: 7,
  leaf: 8,
  glow: 9,
  brick: 10,
  jet: 11,
  road: 3.3, // та же плитка, но наезженная: снег лежит пятнами
  boards: 12,
};

// ── лист: окна, двери, решётки, вывески. 6 × 6 клеток ──
const NX = 6,
  CELLS = [
    'tall',
    'half',
    'arch',
    'tower',
    'clock',
    'balusters',
    'iron',
    'picket',
    'flat',
    'loggia',
    'shop',
    'office',
    'door',
    'mural',
    'drapes',
    'net',
    'village',
    'plank',
    'lantern',
    'eatery',
    'brewery',
    'stores',
    'hatch',
    'gate',
    'band',
    'loggia2',
    'flat2',
    'chapel',
    'mural2',
    'menu',
    'fence',
    'village2',
    'icon',
    'wreath',
    'attic',
    'stone',
  ];
const at = (name) => {
  const i = CELLS.indexOf(name);
  return [i % NX, (i / NX) | 0];
};
function sheet() {
  const R = Q.by(256, 256, 128, 96), [c, g] = canvas(R * NX, R * NX), r = rng(77), k = R / 256;
  g.scale(k, k);
  const F = (col, x, y, w, h) => {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  };
  const glass = (x, y, w, h, dark = 0) => {
    const q = g.createLinearGradient(x, y, x + w * 0.4, y + h);
    q.addColorStop(0, dark ? '#1c2730' : '#2c3a45');
    q.addColorStop(0.5, '#151b20');
    q.addColorStop(1, '#0e1215');
    g.fillStyle = q;
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(170,195,215,.10)';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + w * 0.7, y);
    g.lineTo(x, y + h * 0.6);
    g.fill();
  };
  // переплёт: n стёкол в ширину, строки задаём долями высоты
  const sash = (x, y, w, h, n, rows, frame, t = 7) => {
    F(frame, x, y, w, h);
    let Y = y + t;
    const H = h - t * (rows.length + 1), sum = rows.reduce((a, b) => a + b, 0);
    for (const q of rows) {
      const hh = (H * q) / sum;
      for (let i = 0; i < n; i++) {
        const ww = (w - t * (n + 1)) / n;
        glass(x + t + i * (ww + t), Y, ww, hh);
      }
      Y += hh + t;
    }
  };
  const casing = (x, y, w, h, m, col = '#ece9df') => { // наличник с тенью и подоконником
    F('rgba(0,0,0,.28)', x - m + 3, y - m + 5, w + 2 * m, h + 2 * m);
    F(col, x - m, y - m, w + 2 * m, h + 2 * m);
    F('rgba(0,0,0,.22)', x - 3, y - 3, w + 6, 4);
    F('rgba(0,0,0,.16)', x - 3, y, 3, h);
    F('#f6f4ec', x - m - 6, y + h + m - 6, w + 2 * m + 12, 10);
    F('rgba(0,0,0,.3)', x - m - 6, y + h + m + 4, w + 2 * m + 12, 4);
  };
  const dome = (x, y, w, h) => { // проём с полукруглым верхом
    g.beginPath();
    g.moveTo(x, y + h);
    g.lineTo(x, y + w / 2);
    g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
    g.lineTo(x + w, y + h);
    g.closePath();
  };
  const sign = (text, bg, fg, font = '800 62px') => { // надпись вытянута по высоте: доска широкая, клетка квадратная
    F(bg, 0, 0, 256, 256);
    F('rgba(255,255,255,.12)', 0, 0, 256, 10);
    F('rgba(0,0,0,.25)', 0, 244, 256, 12);
    g.save();
    g.translate(128, 134);
    g.scale(1, 3.1);
    g.fillStyle = fg;
    g.font = font + ' "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 0, 0, 236);
    g.restore();
  };
  const DRAW = {
    tall() {
      casing(56, 26, 144, 200, 20);
      sash(56, 26, 144, 200, 2, [1, 1, 1.25, 1.25], '#5a4030');
    },
    half() {
      casing(50, 40, 156, 172, 20);
      sash(50, 40, 156, 172, 2, [1, 1.2, 1.2], '#5a4030');
    },
    arch() {
      g.fillStyle = '#efece2';
      dome(28, 8, 200, 248);
      g.fill();
      g.save();
      dome(48, 28, 160, 228);
      g.clip();
      glass(48, 28, 160, 228);
      g.strokeStyle = '#f3f1ea';
      g.lineWidth = 8;
      for (const x of [88, 128, 168]) g.strokeRect(x, 108, 0.1, 150);
      for (const y of [108, 160, 212]) g.strokeRect(48, y, 160, 0.1);
      for (const a of [-2.35, -1.57, -0.79]) {
        g.beginPath();
        g.moveTo(128, 108);
        g.lineTo(128 + Math.cos(a) * 90, 108 + Math.sin(a) * 90);
        g.stroke();
      }
      g.restore();
      g.lineWidth = 8;
      g.strokeStyle = '#d9d4c6';
      dome(48, 28, 160, 226);
      g.stroke();
    },
    tower() { // тройное окно с полукруглым верхом, за стеклом красные шторы
      for (const x of [6, 90, 174]) {
        g.fillStyle = '#efece2';
        dome(x, 14, 76, 236);
        g.fill();
        g.save();
        dome(x + 11, 28, 54, 214);
        g.clip();
        F('#5d1518', x, 0, 80, 256);
        for (let i = 0; i < 7; i++) F(i % 2 ? 'rgba(0,0,0,.35)' : 'rgba(255,120,110,.12)', x + 11 + i * 8, 20, 5, 230);
        F('#e9e6dc', x + 35, 20, 5, 230);
        for (const y of [60, 122, 184]) F('#e9e6dc', x, y, 80, 5);
        g.restore();
      }
    },
    clock() {
      g.fillStyle = '#e9e5d8';
      g.beginPath();
      g.arc(128, 128, 122, 0, 7);
      g.fill();
      g.fillStyle = '#20242a';
      g.beginPath();
      g.arc(128, 128, 104, 0, 7);
      g.fill();
      g.strokeStyle = '#e2c98a';
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        g.lineWidth = i % 3 ? 7 : 12;
        g.beginPath();
        g.moveTo(128 + Math.cos(a) * 76, 128 + Math.sin(a) * 76);
        g.lineTo(128 + Math.cos(a) * 95, 128 + Math.sin(a) * 95);
        g.stroke();
      }
      g.lineCap = 'round';
      for (const [a, l, w] of [[-2.2, 48, 12], [-0.5, 74, 8]]) {
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(128, 128);
        g.lineTo(128 + Math.cos(a) * l, 128 + Math.sin(a) * l);
        g.stroke();
      }
    },
    balusters() {
      F('#efece3', 0, 0, 256, 44);
      F('rgba(0,0,0,.25)', 0, 38, 256, 7);
      F('#e2ded2', 0, 212, 256, 44);
      for (let i = 0; i < 6; i++) {
        const x = 21 + i * 42.67;
        g.fillStyle = '#ebe8de';
        g.beginPath();
        g.moveTo(x - 8, 44);
        g.quadraticCurveTo(x - 5, 90, x - 15, 140);
        g.quadraticCurveTo(x - 17, 176, x - 8, 212);
        g.lineTo(x + 8, 212);
        g.quadraticCurveTo(x + 17, 176, x + 15, 140);
        g.quadraticCurveTo(x + 5, 90, x + 8, 44);
        g.fill();
        F('rgba(0,0,0,.2)', x + 4, 60, 6, 150);
      }
    },
    iron() { // чугунная решётка набережной
      g.strokeStyle = '#2c2f31';
      g.lineWidth = 15;
      for (const y of [16, 58, 236]) g.strokeRect(0, y, 256, 0.1);
      g.lineWidth = 9;
      for (let i = 0; i < 8; i++) {
        const x = i * 32;
        g.beginPath();
        g.moveTo(x, 58);
        g.quadraticCurveTo(x + 34, 146, x, 236);
        g.moveTo(x + 32, 58);
        g.quadraticCurveTo(x - 2, 146, x + 32, 236);
        g.stroke();
        g.beginPath();
        g.arc(x + 16, 37, 11, 0, 7);
        g.stroke();
      }
    },
    picket() {
      F('#e9e7e0', 0, 60, 256, 20);
      F('#e9e7e0', 0, 190, 256, 20);
      for (let i = 0; i < 8; i++) {
        F('#f1efe9', i * 32 + 4, 14, 22, 242);
        F('rgba(0,0,0,.14)', i * 32 + 22, 14, 4, 242);
      }
      g.lineWidth = 9;
      ['#2f6fb5', '#d34a4a', '#2b2b2f', '#3f9a5a', '#d9a11e'].forEach((q, i) => {
        g.strokeStyle = q;
        g.beginPath();
        for (let j = 0; j < 6; j++) g.lineTo(18 + i * 44 + r() * 46, 96 + r() * 88);
        g.stroke();
      });
    },
    flat() {
      F('rgba(0,0,0,.3)', 38, 44, 180, 162);
      sash(42, 48, 172, 150, 3, [1], '#e9eaea', 8);
      F('rgba(214,205,190,.5)', 52, 58, 40, 60);
      F('#b9bbb9', 36, 198, 184, 9);
    },
    flat2() {
      F('rgba(0,0,0,.3)', 58, 40, 140, 172);
      sash(62, 44, 132, 160, 2, [1, 2.4], '#eeeeea', 8);
      F('rgba(190,170,150,.5)', 72, 90, 40, 90);
      F('#c5c5c0', 54, 204, 148, 9);
    },
    loggia() {
      F('#1c2023', 0, 20, 256, 236);
      F('#d9d8d2', 0, 160, 256, 96);
      for (let i = 0; i < 9; i++) F('rgba(0,0,0,.10)', i * 30, 162, 4, 94);
      sash(4, 26, 248, 136, 5, [1], '#eff0ee', 7);
      F('rgba(210,200,185,.45)', 60, 40, 40, 90);
      F('rgba(0,0,0,.35)', 0, 246, 256, 10);
    },
    loggia2() {
      F('#1a1d20', 0, 20, 256, 236);
      F('#b8bcbc', 0, 160, 256, 96);
      for (let i = 0; i < 17; i++) F('rgba(0,0,0,.14)', i * 16, 162, 5, 94);
      sash(4, 26, 160, 136, 3, [1], '#e6e4dc', 7);
      F('#8a7f70', 186, 44, 40, 116);
      F('rgba(0,0,0,.35)', 0, 246, 256, 10);
    },
    shop() {
      F('#23272a', 0, 0, 256, 256);
      glass(8, 14, 116, 206, 1);
      glass(132, 14, 116, 206, 1);
      F('rgba(230,215,180,.16)', 20, 120, 60, 80);
      F('rgba(210,120,90,.16)', 150, 100, 40, 110);
      F('#33383b', 0, 222, 256, 34);
    },
    office() {
      F('#dfe1df', 0, 0, 256, 256);
      F('#24384c', 26, 0, 230, 256);
      glass(34, 30, 104, 146);
      glass(146, 30, 104, 146);
      F('#1d3146', 26, 182, 230, 74);
      F('rgba(255,255,255,.12)', 26, 176, 230, 6);
      F('rgba(0,0,0,.25)', 20, 0, 6, 256);
    },
    door() {
      g.fillStyle = '#efece2';
      dome(20, 4, 216, 252);
      g.fill();
      g.save();
      dome(44, 28, 168, 228);
      g.clip();
      F('#4b2f20', 0, 0, 256, 256);
      glass(56, 34, 144, 72);
      F('#3a2418', 124, 110, 8, 150);
      for (const x of [60, 140]) for (const y of [122, 190]) F('#5d3c29', x, y, 56, 56);
      F('#c9a24a', 118, 176, 5, 24);
      F('#c9a24a', 133, 176, 5, 24);
      g.restore();
    },
    mural() {
      F('#22262b', 0, 0, 256, 256);
      const C = ['#e2783a', '#3a8fb5', '#e3b83e', '#b5476e', '#4f9a63', '#e8e2d2'];
      for (let i = 0; i < 26; i++) {
        g.fillStyle = C[Math.floor(r() * 6)];
        g.globalAlpha = 0.85;
        g.beginPath();
        g.ellipse(r() * 256, r() * 256, 10 + r() * 34, 6 + r() * 20, r() * 3, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
      F('#1a1d20', 0, 226, 256, 30);
    },
    mural2() {
      F('#2a2d31', 0, 0, 256, 256);
      g.lineWidth = 14;
      for (let i = 0; i < 9; i++) {
        g.strokeStyle = ['#d8553f', '#e9c447', '#3b86a8', '#f0ece0', '#6aa65c'][i % 5];
        g.beginPath();
        g.arc(40 + (i % 3) * 88, 60 + ((i / 3) | 0) * 66, 14 + (i % 4) * 8, r() * 3, 3 + r() * 4);
        g.stroke();
      }
      F('#1a1d20', 0, 226, 256, 30);
    },
    drapes() { // между колоннами галереи: стекло, за ним жёлтые шторы
      F('#c99a3c', 0, 0, 256, 256);
      for (let i = 0; i < 16; i++) F(i % 2 ? 'rgba(70,40,5,.42)' : 'rgba(255,225,140,.25)', i * 16, 0, 9, 256);
      F('#6b4a2c', 0, 0, 256, 10);
      for (const x of [0, 82, 166, 246]) F('#6b4a2c', x, 0, 10, 256);
      for (const y of [84, 170, 246]) F('#6b4a2c', 0, y, 256, 8);
      F('rgba(20,26,32,.4)', 0, 0, 256, 86);
    },
    net() {
      g.strokeStyle = '#6c7a72';
      g.lineWidth = 5;
      for (let i = -8; i < 17; i++) {
        g.beginPath();
        g.moveTo(i * 32, 0);
        g.lineTo(i * 32 + 256, 256);
        g.moveTo(i * 32 + 256, 0);
        g.lineTo(i * 32, 256);
        g.stroke();
      }
      F('#3d5a4a', 0, 0, 256, 9);
      F('#3d5a4a', 0, 247, 256, 9);
    },
    village() {
      F('#dfe6ea', 34, 24, 188, 208);
      F('#5f8fae', 34, 24, 188, 20);
      F('#5f8fae', 34, 214, 188, 18);
      F('rgba(0,0,0,.2)', 52, 50, 152, 6);
      sash(54, 52, 148, 158, 2, [1, 2], '#f2f2ec', 8);
      F('rgba(235,235,230,.6)', 64, 108, 134, 34);
    },
    village2() {
      F('#e8e4da', 38, 30, 180, 196);
      sash(52, 44, 152, 168, 2, [1, 2.2], '#7a4c30', 8);
      F('rgba(235,235,230,.6)', 62, 96, 132, 40);
      F('#cfcabd', 32, 222, 192, 10);
    },
    plank() {
      F('#e4e0d4', 28, 0, 200, 256);
      F('#4d6b57', 46, 18, 164, 238);
      for (let i = 0; i < 6; i++) F('rgba(0,0,0,.28)', 46 + i * 27, 18, 3, 238);
      F('#c9c4b4', 190, 140, 8, 26);
    },
    lantern() {
      F('#fff1cf', 0, 0, 256, 256);
      F('#17181a', 0, 0, 14, 256);
      F('#17181a', 242, 0, 14, 256);
      F('#17181a', 0, 0, 256, 14);
      F('#17181a', 0, 242, 256, 14);
    },
    eatery: () => sign('РЕСТОРАН', '#2b2420', '#f0dfb5', '700 46px'),
    brewery: () => sign('ПИВОВАРНЯ', '#efede6', '#1c1c1e', '800 42px'),
    stores: () => sign('МАГАЗИНЫ · КАФЕ', '#a32a27', '#fdf6ea', '800 30px'),
    hatch() {
      sash(30, 30, 196, 196, 2, [1, 1], '#eceae2', 12);
    },
    gate() {
      F('#2c2f31', 10, 10, 236, 246);
      for (let i = 0; i < 12; i++) F('rgba(255,255,255,.07)', 12 + i * 20, 12, 6, 242);
      F('#101214', 126, 10, 5, 246);
      F('#b9b9b2', 112, 130, 6, 34);
    },
    band() {
      F('#17191b', 0, 0, 256, 256);
      F('rgba(255,255,255,.08)', 0, 0, 256, 14);
      F('rgba(0,0,0,.6)', 0, 236, 256, 20);
    },
    chapel() {
      g.fillStyle = '#efe6d2';
      dome(58, 6, 140, 250);
      g.fill();
      g.save();
      dome(82, 34, 92, 214);
      g.clip();
      glass(82, 34, 92, 214);
      g.strokeStyle = '#c9a24a';
      g.lineWidth = 6;
      for (const y of [90, 140, 190]) g.strokeRect(82, y, 92, 0.1);
      g.strokeRect(128, 30, 0.1, 220);
      g.restore();
    },
    menu() {
      F('#2a221c', 20, 10, 216, 236);
      F('#efe9da', 36, 26, 184, 204);
      for (let i = 0; i < 10; i++) F('#6a5f52', 54, 46 + i * 17, 90 + r() * 54, 5);
    },
    fence() { // низкая чёрная ограда бульвара
      g.strokeStyle = '#1c1e20';
      g.lineWidth = 13;
      for (const y of [30, 226]) g.strokeRect(0, y, 256, 0.1);
      g.lineWidth = 9;
      for (let i = 0; i < 8; i++) g.strokeRect(i * 32 + 16, 6, 0.1, 250);
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.arc(i * 64 + 32, 128, 25, 0, 7);
        g.stroke();
      }
    },
    icon() {
      g.fillStyle = '#c9a24a';
      dome(50, 20, 156, 226);
      g.fill();
      g.fillStyle = '#31486b';
      dome(66, 38, 124, 196);
      g.fill();
      g.fillStyle = '#e3b65a';
      g.beginPath();
      g.arc(128, 104, 32, 0, 7);
      g.fill();
      F('#7a2f2a', 98, 134, 60, 100);
    },
    wreath() {
      g.strokeStyle = '#efece2';
      g.lineWidth = 22;
      g.beginPath();
      g.arc(128, 128, 84, 0, 7);
      g.stroke();
      g.fillStyle = '#efece2';
      g.beginPath();
      g.arc(128, 128, 44, 0, 7);
      g.fill();
    },
    attic() {
      g.fillStyle = '#e8e4da';
      g.beginPath();
      g.arc(128, 128, 116, 0, 7);
      g.fill();
      g.save();
      g.beginPath();
      g.arc(128, 128, 94, 0, 7);
      g.clip();
      glass(30, 30, 200, 200);
      F('#efece2', 122, 20, 12, 220);
      F('#efece2', 20, 122, 220, 12);
      g.restore();
    },
    stone() {
      F('#b7b1a5', 0, 0, 256, 256);
      for (let j = 0; j < 4; j++) {
        for (let i = -1; i < 3; i++) {
          F(['#c4beb1', '#b9b3a6', '#cbc5b8'][Math.floor(r() * 3)], i * 128 + (j % 2) * 64 + 3, j * 64 + 3, 122, 58);
        }
      }
    },
  };
  CELLS.forEach((n, i) => {
    g.save();
    g.translate((i % NX) * 256, ((i / NX) | 0) * 256);
    g.beginPath();
    g.rect(0, 0, 256, 256);
    g.clip();
    DRAW[n]();
    g.restore();
  });
  return tex(c, { repeat: false });
}

function solidMaterial(noise) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tN: { value: noise }, uWin: S.win, uDark: N.n });
    s.vertexShader = 'attribute float aK; varying float vK; varying vec3 vW, vO;\n' + s.vertexShader.replace(
      '#include <fog_vertex>',
      '#include <fog_vertex>\nvK = aK; vW = position; vO = normal;',
    );
    s.fragmentShader =
      'uniform sampler2D tN; uniform float uWin, uDark; varying float vK; varying vec3 vW, vO; float gR = .88, gGlow = 0.;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      { vec3 c = diffuseColor.rgb, n = normalize(vO); float k = floor(vK + .5), up = step(.6, n.y), h = dot(vW.xz, normalize(vec2(n.z, -n.x) + 1e-5)); vec2 w = abs(n.y) > .8 ? vW.xz : vec2(h, vW.y);
        float n0 = texture2D(tN, w * .035).r, n1 = texture2D(tN, w * .19).g, n2 = texture2D(tN, w * 1.5).a, px = max(fwidth(w.x), fwidth(w.y));
        float run = smoothstep(.55, .85, texture2D(tN, vec2(h * .5, vW.y * .04)).g) * (1. - up);
        c *= mix(.88, 1.08, n1) * mix(.93, 1.05, n2) * mix(.94, 1.04, n0) * (1. - .1 * run);
        if (k == 1.) { float f = abs(fract(w.x * 4.6) - .5), a = 1. - smoothstep(.06, .16, px); c *= mix(.86, mix(.55, 1.18, smoothstep(.10, .34, f)), a); gR = .55; }
        else if (k == 2.) { float a = 1. - smoothstep(.02, .09, px); c *= mix(1., mix(.62, 1.5, texture2D(tN, w * 2.9).b), a); vec2 e = abs(fract(vec2(w.x / 3.2, vW.y / 2.8) + .5) - .5) * vec2(3.2, 2.8); c *= 1. - .5 * (1. - smoothstep(.02, .05 + px, min(e.x, e.y))); }
        else if (k == 3.) { vec2 b = w / vec2(.24, .12); b.x += mod(floor(b.y), 2.) * .5; vec2 f = abs(fract(b) - .5); float t = fract(sin(dot(floor(b), vec2(41.3, 17.9))) * 9631.7), a = 1. - smoothstep(.03, .12, px); c *= mix(1., mix(.78, 1.16, t) * (1. - .45 * step(.43, max(f.x - .02, f.y - .03))), a); }
        else if (k == 4.) { vec2 b = w / vec2(.62, .36) + (vec2(n1, n2) - .5) * .55; b.x += mod(floor(b.y), 2.) * .5; vec2 f = abs(fract(b) - .5); float t = fract(sin(dot(floor(b), vec2(41.3, 17.9))) * 9631.7), a = 1. - smoothstep(.06, .3, px); c *= mix(1., mix(.62, 1.3, t) * (1. - .6 * smoothstep(.36, .47, max(f.x, f.y))), a); }
        else if (k == 5.) { float f = abs(fract(w.x / .52) - .5) * .52, a = 1. - smoothstep(.05, .2, px); c *= 1. - .34 * a * (1. - smoothstep(.02, .035 + px, f)); gR = .5; }
        else if (k == 6.) { float b = vW.y / .15, t = fract(sin(floor(b) * 41.3) * 9631.7), a = 1. - smoothstep(.04, .12, px); c *= mix(1., mix(.82, 1.1, t) * (1. - .5 * step(fract(b), .1)) * mix(.8, 1.1, texture2D(tN, vec2(h * .3, vW.y * 5.)).r), a); }
        else if (k == 7.) { vec2 b = vec2(w.x / .3, vW.y / .2); float t = fract(sin(dot(floor(b), vec2(41.3, 17.9))) * 9631.7), a = 1. - smoothstep(.05, .16, px); c *= mix(1., mix(.75, 1.2, t) * (.62 + .5 * abs(fract(b.x) - .5) * 2.) * mix(.7, 1.05, smoothstep(0., .4, fract(b.y))), a); }
        else if (k == 8.) { c *= mix(.45, 1.5, texture2D(tN, vW.xz * 1.3 + vW.y * .9).b) * mix(.8, 1.2, n2); gR = 1.; }
        else if (k == 10.) { vec2 b = vec2(w.x / .26, vW.y / .077); b.x += mod(floor(b.y), 2.) * .5; vec2 f = abs(fract(b) - .5); float t = fract(sin(dot(floor(b), vec2(41.3, 17.9))) * 9631.7), a = 1. - smoothstep(.02, .07, px); c *= mix(.95, mix(.86, 1.08, t) * (1. - .32 * step(.43, max(f.x - .045, f.y - .03))), a); }
        else if (k == 12.) { float b = w.x / .135, t = fract(sin(floor(b) * 41.3) * 9631.7), a = 1. - smoothstep(.04, .12, px); c *= mix(1., mix(.74, 1.14, t) * (1. - .62 * step(fract(b), .1)) * mix(.75, 1.12, texture2D(tN, vec2(h * 5., vW.y * .3)).r) * mix(.72, 1., smoothstep(-.1, .45, vW.y)), a); }
        else if (k == 9.) gGlow = uDark;
        if (k == 11. && uWin > .4) discard; // зимой фонтан молчит
        if (k != 9.) c = mix(c, vec3(.78, .80, .83) * mix(.88, 1.04, n1), uWin * smoothstep(.45, .8, n.y) * smoothstep(.12, .4, n2 + .2) * (abs(vK - 3.3) < .1 ? smoothstep(.5, .66, n0 * .7 + n2 * .3) : 1.));
        diffuseColor.rgb = c; }`,
      ).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gR;')
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1., .86, .62) * gGlow * 1.5;',
        );
  };
  return m;
}
function sheetMaterial(map) {
  const m = new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    alphaTest: 0.5,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uDark: N.n, uWk: N.win });
    s.vertexShader = 'attribute float aL; varying float vL;\n' +
      s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvL = aL;');
    s.fragmentShader = 'uniform float uDark, uWk; varying float vL; float gG = 0.;\n' +
      s.fragmentShader.replace(
        '#include <alphatest_fragment>',
        '#include <alphatest_fragment>\ngG = 1. - smoothstep(.008, .05, dot(diffuseColor.rgb, vec3(.33)));',
      ).replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(.88, .12, gG);',
      ).replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
      if (vL < -.5) totalEmissiveRadiance += vec3(1., .82, .52) * uDark * 1.6 * smoothstep(.3, .7, diffuseColor.r);
      else if (vL < 1.) totalEmissiveRadiance += mix(vec3(1., .62, .28), vec3(1., .86, .62), fract(vL * 57.3)) * step(vL, uWk * .95) * gG * uDark * .6;`,
      );
  };
  return m;
}

// Одно место: свои оси (x вдоль u, z поперёк, вперёд), точка c. Детали копим, в конце склеиваем в две сетки
let mats = null;
export function makeSite({ scene, city, T }, c, u = [1, 0], far = 700) {
  mats ||= [solidMaterial(T.noise), sheetMaterial(sheet())];
  const a = Math.atan2(-u[1], u[0]), L = [], P = [], NN = [], U = [], C = [], A = [], tint = new THREE.Color();
  const r = rng(Math.abs(Math.round(c[0] * 7 + c[1] * 3)));
  const W = (x, z) => [c[0] + u[0] * x - u[1] * z, c[1] + u[1] * x + u[0] * z];
  const s = {
    r,
    W,
    a,
    city,
    // тело с краской и фактурой
    add(g, color, kind = 0) {
      const q = color === null ? g : paint(g, color);
      q.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(kind), 1));
      L.push(q);
      return s;
    },
    box: (w, h, d, x, y, z, color, kind = 0, ry = 0, rx = 0, rz = 0) =>
      s.add(box(w, h, d, x, y, z, color, rx, ry, rz), null, kind),
    // коробка от низа: y это отметка пола
    slab: (x0, x1, y0, y1, z0, z1, color, kind = 0) =>
      s.box(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, color, kind),
    rod: (p, q, r0, color, r1 = r0, seg = 7, kind = 0) => s.add(rod(p, q, r0, color, r1, seg), null, kind),
    ball: (x, y, z, R, color, kind = 0, k = 1) =>
      s.add(new THREE.SphereGeometry(R, 12, 9).scale(1, k, 1).translate(x, y, z), color, kind),
    // точёная вещь: профиль [радиус, высота]
    lathe: (x, y, z, pts, color, kind = 0, seg = 16) =>
      s.add(
        new THREE.LatheGeometry(pts.map(([R, h]) => new THREE.Vector2(R, h)), seg).translate(x, y, z),
        color,
        kind,
      ),
    // многоугольники: список граней, каждая по кругу
    faces(list, color, kind = 0) {
      const V = [];
      for (const f of list) for (let i = 2; i < f.length; i++) V.push(...f[0], ...f[i - 1], ...f[i]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3));
      g.computeVertexNormals();
      const n = g.attributes.normal; // крыша всегда смотрит вверх
      for (let i = 0; i < n.count; i++) if (n.getY(i) < -0.05) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
      return s.add(g, color, kind);
    },
    // картинка с листа: середина x,y,z, размер, куда смотрит (0 вперёд, 1 вправо, 2 назад, 3 влево или угол)
    pic(name, x, y, z, w, h, dir = 0, { tone = '#fff', lit = r(), nx = 1, turn = null } = {}) {
      const [i, j] = at(name), b = turn ?? (dir * Math.PI) / 2, co = Math.cos(b), si = Math.sin(b), e = 0.004;
      tint.set(tone);
      const n = Math.max(1, nx), sw = w / n;
      for (let k = 0; k < n; k++) {
        const x0 = -w / 2 + k * sw, x1 = x0 + sw;
        for (
          const [px, py, uu, vv] of [[x0, -1, 0, 0], [x1, -1, 1, 0], [x1, 1, 1, 1], [x0, -1, 0, 0], [x1, 1, 1, 1], [
            x0,
            1,
            0,
            1,
          ]]
        ) {
          P.push(x + px * co, y + (py * h) / 2, z - px * si);
          NN.push(si, 0, co);
          U.push((i + e + uu * (1 - 2 * e)) / NX, 1 - (j + 1 - e - vv * (1 - 2 * e)) / NX);
          C.push(tint.r, tint.g, tint.b);
          A.push(lit);
        }
      }
      return s;
    },
    // пол, по которому ходят: прямоугольник в своих осях; h число или [высота у x0, высота у x1]
    floor(x0, x1, z0, z1, h) {
      const ring = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map((q) => W(...q));
      if (typeof h === 'number') city.floor(ring, h);
      else {
        city.floor(ring, Math.max(...h), (X, Z) => {
          const t = ((X - c[0]) * u[0] + (Z - c[1]) * u[1] - x0) / (x1 - x0);
          return h[0] + (h[1] - h[0]) * Math.min(1, Math.max(0, t));
        });
      }
      return s;
    },
    wall: (x0, z0, x1, z1, h, low = -5) => city.block(W(x0, z0), W(x1, z1), h, low),
    post: (x, z, R) => city.post(...W(x, z), R),
    // готово: сетки в мир. move правит каждую вершину уже в мировых координатах (мост над рекой)
    done(move = null) {
      const out = [];
      const put = (g, m) => {
        g.rotateY(a).translate(c[0], 0, c[1]);
        if (move) {
          const p = g.attributes.position;
          for (let i = 0; i < p.count; i++) p.setY(i, move(p.getX(i), p.getY(i), p.getZ(i)));
        }
        const q = indexed(g);
        q.computeBoundingSphere();
        q.boundingSphere.radius += 26;
        const o = reach(new THREE.Mesh(q, m), far + q.boundingSphere.radius);
        o.castShadow = o.receiveShadow = true;
        o.userData.home = c;
        lean(q);
        scene.add(o);
        out.push(o);
      };
      if (L.length) put(merge(L), mats[0]);
      if (P.length) {
        const g = new THREE.BufferGeometry();
        for (const [k, d, n] of [['position', P, 3], ['normal', NN, 3], ['uv', U, 2], ['color', C, 3], ['aL', A, 1]]) {
          g.setAttribute(k, new THREE.Float32BufferAttribute(d, n));
        }
        put(g, mats[1]);
      }
      return out;
    },
  };
  return s;
}
