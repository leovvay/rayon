import * as THREE from 'three';
import { box, paint, rng, rod } from '../core/utils.js';

// Задняя сторона магазинов: железные двери, ворота для разгрузки, решётки, кондиционеры, трубы, щитки.
// Сами находим места на стене, где ещё ничего не висит, и раскладываем вещи по порядку.
const DARK = '#2c3134', ZINC = '#a8adaf';

// какие куски стены уже заняты: смотрим, что стоит вплотную к ней
function taken(F, list) {
  const out = [], inv = F.m.clone().invert().elements;
  for (const g of list) {
    const P = g.attributes.position.array;
    let s0 = 1e9, s1 = -1e9, n0 = 1e9, n1 = -1e9, y0 = 1e9;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      const s = inv[0] * x + inv[4] * y + inv[8] * z + inv[12], n = inv[2] * x + inv[6] * y + inv[10] * z + inv[14];
      s0 = Math.min(s0, s);
      s1 = Math.max(s1, s);
      n0 = Math.min(n0, n);
      n1 = Math.max(n1, n);
      y0 = Math.min(y0, y);
    }
    if (n1 > 0.09 && n0 < 2.2 && y0 < 4.6 && s1 > -0.5 && s0 < F.l + 0.5) out.push([s0 - 0.35, s1 + 0.35]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

export function backWalls({ edges, H, solid, panes, glass, world, G, seed }) {
  const r = rng(seed * 7 + 3), all = [...solid, ...[...panes.values()].flat()], made = [];
  let gates = 0;
  // машина подъедет: перед воротами асфальт
  const drive = (F, s) => [2.5, 4, 5.5].every((n) => G.roadAt(...F.at(s, n)) > 0.3);
  for (const F of edges) {
    if (F.l < 3) continue;
    const put = (...a) => made.push(box(...a).applyMatrix4(F.m)),
      bar = (a, b, k, c, e, n) => made.push(rod(a, b, k, c, e, n).applyMatrix4(F.m)),
      pane = (w, h, s, y, n) => {
        const g = new THREE.PlaneGeometry(w, h).translate(s, y, n).applyMatrix4(F.m);
        (panes.get(glass) || panes.set(glass, []).get(glass)).push(g);
      };
    const lamp = (s, y) => { // фонарь в клетке над дверью
      put(0.16, 0.1, 0.12, s, y + 0.1, 0.1, DARK);
      made.push(paint(new THREE.SphereGeometry(0.085, 8, 6).translate(s, y, 0.16).applyMatrix4(F.m), '#e9e2c4'));
    };
    const pipeUp = (s, y) => {
      put(0.05, H - y - 0.3, 0.05, s, (H - 0.3 + y) / 2, 0.07, '#d8d9d6');
    };
    const damp = F.tone.clone().multiplyScalar(0.8),
      soil = (s, half, n) => { // самая высокая точка земли под плитой
        let y = 0;
        for (let a = -half; a <= half; a += half / 3) {
          for (let b = 0; b <= n; b += n / 4) y = Math.max(y, G.height(...F.at(s + a, b)));
        }
        return y;
      };
    const pad = (s, half, n) => world.pads.push([...F.at(s, 0), F.ux, F.uz, half, n]); // тут трава не растёт
    const kit = {
      door(s) {
        const two = r() < 0.35, w = two ? 1.6 : 1.02, c = r.pick(['#4d5a55', '#5b4a41', '#59636a', '#3f4c57']);
        put(w + 0.18, 2.2, 0.08, s, 1.2, 0.07, DARK);
        for (const k of two ? [-1, 1] : [0]) {
          const q = two ? w / 2 - 0.03 : w, x = s + (k * w) / 4;
          put(q, 2.06, 0.05, x, 1.16, 0.12, c);
          for (const [y, h] of [[1.68, 0.86], [0.68, 0.86]]) put(q - 0.2, h, 0.02, x, y, 0.15, c); // филёнки
          put(0.05, 0.16, 0.05, x + (k || 1) * (two ? -q * 0.4 : q * 0.4), 1.12, 0.17, '#c3c6c8');
        }
        put(0.34, 0.22, 0.012, s + (two ? 0.4 : 0), 1.78, 0.168, '#e6e3da'); // бумажка с часами приёма
        put(w + 0.7, 0.3, 1.1, s, soil(s, w / 2 + 0.35, 1.13) - 0.05, 0.58, '#8c8a83');
        pad(s, w / 2 + 0.5, 1.3);
        if (r() < 0.6) {
          put(w + 0.6, 0.05, 0.9, s, 2.62, 0.48, '#4b5256', 0.14);
          for (const k of [-1, 1]) {
            bar([s + k * (w / 2 + 0.2), 2.3, 0.06], [s + k * (w / 2 + 0.2), 2.58, 0.8], 0.014, DARK);
          }
        } else lamp(s, 2.5);
      },
      gate(s) { // рольставни, резиновые отбойники, козырёк, поддоны
        put(3.5, 3.0, 0.08, s, 1.5, 0.06, '#3a4044');
        for (let y = 0.12; y < 2.78; y += 0.145) put(3.16, 0.128, 0.05, s, y + 0.06, 0.12, ZINC, -0.12);
        put(3.5, 0.34, 0.3, s, 2.98, 0.2, '#8b9194');
        for (const k of [-1, 1]) {
          put(0.16, 0.9, 0.22, s + k * 1.68, 0.6, 0.2, '#1d1f20');
          for (let i = 0; i < 4; i++) {
            put(0.12, 0.17, 0.012, s + k * 1.68, 1.25 + i * 0.36, 0.115, i % 2 ? '#1d1f20' : '#d9b233');
          }
        }
        put(4.4, 0.1, 1.7, s, 3.42, 0.9, '#565d61', 0.07);
        for (const k of [-1, 1]) bar([s + k * 2, 3.95, 0.08], [s + k * 2, 3.45, 1.6], 0.02, DARK);
        lamp(s, 3.2);
        put(3.9, 0.3, 2.1, s, soil(s, 1.95, 2.15) - 0.07, 1.1, '#85837d');
        pad(s + 0.4, 3.6, 2.4);
        const x = s + 2.9, n = 4 + Math.floor(r() * 4);
        for (let i = 0; i < n; i++) { // стопка поддонов
          const y = i * 0.145, a = r.range(-0.05, 0.05), c = r.pick(['#a98a5f', '#9b7d55', '#b59a70']);
          for (const z of [-0.36, 0, 0.36]) put(1.1, 0.09, 0.09, x, y + 0.05, 0.75 + z, c, 0, a);
          for (let k = 0; k < 6; k++) put(0.13, 0.022, 0.8, x - 0.48 + k * 0.192, y + 0.106, 0.75, c, 0, a);
        }
        world.obb(...F.at(x, 0.75), 0.58, 0.42, Math.atan2(-F.uz, F.ux), n * 0.145);
        for (let i = 0; i < 3; i++) { // картонные коробки
          const w = r.range(0.36, 0.52);
          put(
            w,
            0.34,
            0.4,
            s - 2.5 + r.range(-0.1, 0.1),
            0.17 + i * 0.34,
            0.45,
            r.pick(['#b08c5e', '#a47f52', '#bd9a6c']),
            0,
            r.range(-0.25, 0.25),
          );
        }
      },
      win(s) {
        const w = r.pick([1.2, 1.5, 1.8]), y = Math.min(3.0, H - 1.3);
        put(w + 0.14, 0.86, 0.08, s, y, 0.05, '#cfcfca');
        pane(w, 0.72, s, y, 0.1);
        put(0.05, 0.72, 0.04, s, y, 0.11, '#cfcfca');
        put(w + 0.3, 0.05, 0.2, s, y - 0.46, 0.1, ZINC, 0.2);
        for (let k = 0; k <= Math.round(w / 0.17); k++) {
          const x = s - w / 2 + (w * k) / Math.round(w / 0.17);
          put(0.016, 0.84, 0.016, x, y, 0.17, '#3b3f41');
        }
        for (const v of [-0.38, 0, 0.38]) put(w + 0.06, 0.02, 0.02, s, y + v, 0.18, '#3b3f41');
      },
      ac(s) {
        const n = r() < 0.4 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const y = 2.35 + i * 0.78, x = s + i * 0.12;
          put(0.84, 0.6, 0.32, x, y, 0.36, '#dcdcd6');
          made.push(
            paint(new THREE.CircleGeometry(0.235, 18).translate(x - 0.12, y, 0.525).applyMatrix4(F.m), '#3a4043'),
          );
          for (const k of [-0.14, 0, 0.14]) put(0.47, 0.012, 0.01, x - 0.12, y + k, 0.53, '#b9bbb7');
          for (const k of [-0.3, 0.3]) {
            put(0.04, 0.04, 0.5, x + k, y - 0.33, 0.28, DARK);
            put(0.04, 0.34, 0.04, x + k, y - 0.17, 0.05, DARK);
          }
        }
        pipeUp(s + 0.52, 2.2);
        put(0.09, 1.25, 0.008, s + 0.35, 1.28, 0.036, damp); // потёк под ним
      },
      duct(s) { // вытяжка на крышу
        const c = '#b4b9bb';
        put(0.5, 0.5, 0.4, s, 2.1, 0.2, c);
        put(0.42, H - 1.5, 0.42, s, 2.3 + (H - 1.5) / 2, 0.3, c);
        for (let y = 2.6; y < H + 0.6; y += 0.95) {
          put(0.5, 0.04, 0.5, s, y, 0.3, '#8f9597');
          put(0.62, 0.03, 0.05, s, y - 0.3, 0.09, DARK);
        }
        put(0.62, 0.08, 0.62, s, H + 0.98, 0.3, '#8f9597');
        for (const k of [-1, 1]) put(0.03, 0.2, 0.03, s + k * 0.24, H + 0.88, 0.5, DARK);
      },
      box(s) { // щиток, счётчик и кабель в трубе
        const c = r.pick(['#8d9496', '#7f8b86']);
        put(0.72, 0.95, 0.26, s, 1.35, 0.16, c);
        put(0.66, 0.89, 0.02, s, 1.35, 0.3, '#99a0a2');
        put(0.012, 0.86, 0.01, s, 1.35, 0.313, '#55595b');
        const t = new THREE.CylinderGeometry(0.12, 0.12, 0.01, 3).rotateX(Math.PI / 2);
        made.push(paint(t.translate(s - 0.17, 1.5, 0.315).applyMatrix4(F.m), '#dcb428'));
        put(0.06, 1.0, 0.06, s, 0.45, 0.07, '#5a5e60');
        pipeUp(s + 0.2, 1.82);
        put(0.34, 0.44, 0.16, s + 0.72, 1.5, 0.1, '#c9cbc7');
        pane(0.2, 0.14, s + 0.72, 1.58, 0.185);
      },
      patch(s) { // закрасили надпись, а цвет не попал
        const c = F.tone.clone().multiplyScalar(r.range(0.78, 1.16));
        const w = r.range(1.4, 2.6);
        put(w, r.range(0.7, 1.1), 0.006, s, 1.25, 0.034, c);
        put(w * 0.55, 0.4, 0.006, s + w * 0.35, 1.7, 0.035, c);
      },
    };
    const W = { door: 3, gate: 9, win: 2.6, ac: 2, duct: 1.6, box: 2.4, patch: 3.4 };
    // свободные куски
    let from = 0.5;
    const free = [];
    for (const [a, b] of [...taken(F, all), [F.l - 0.5, F.l]]) {
      if (a - from > 1.6) free.push([from, a]);
      from = Math.max(from, b);
    }
    for (const [a, b] of free) {
      const L = b - a;
      // водосток: воронка, хомуты, колено у земли и мокрый след
      const pipes = L > 5 ? Math.max(1, Math.round(L / 11)) : 0;
      const stops = [];
      for (let i = 0; i < pipes; i++) {
        const s = a + (L * (i + 0.5)) / pipes + r.range(-0.6, 0.6);
        stops.push(s);
        put(0.26, 0.24, 0.24, s, H - 0.22, 0.17, ZINC);
        bar([s, H - 0.3, 0.15], [s, 0.42, 0.15], 0.055, ZINC, 0.055, 8);
        bar([s, 0.42, 0.15], [s, 0.2, 0.42], 0.055, ZINC, 0.06, 8);
        for (let y = 1; y < H - 0.6; y += 1.35) put(0.16, 0.04, 0.16, s, y, 0.1, DARK);
        put(0.2, H - 1.2, 0.006, s + 0.04, H / 2 + 0.2, 0.034, damp);
      }
      // остальное раскладываем подряд
      let last = '';
      for (let s = a + r.range(0.2, 1.2), guard = 0; s < b - 1.4 && guard < 60; guard++) {
        const room = b - s, bag = ['win', 'win', 'win', 'ac', 'ac', 'box', 'duct', 'patch', 'door', 'door'];
        let k = room > 10 && gates < 2 && L > 12 && drive(F, s + W.gate / 2) ? 'gate' : r.pick(bag);
        if (k === last && k !== 'win') k = 'win';
        const w = W[k], c = s + w / 2;
        if (w > room) continue;
        const lo = k === 'gate' ? c - 3 : s, hi = k === 'gate' ? c + 3.8 : s + w;
        const hit = stops.find((q) => q > lo - 0.1 && q < hi + 0.1);
        if (hit !== undefined) {
          s = hit + 0.25;
          continue;
        }
        kit[k](c);
        if (k === 'gate') gates++;
        last = k;
        s += w + r.range(0.2, 2.6);
      }
      if (L > 12 && r() < 0.6) { // газовая труба под крышей
        const y = H - 0.75;
        bar([a, y, 0.13], [b, y, 0.13], 0.035, '#c9a93a', 0.035, 7);
        for (let s = a + 1; s < b; s += 2.4) put(0.05, 0.12, 0.14, s, y - 0.02, 0.09, DARK);
      }
    }
  }
  solid.push(...made);
  return made.length;
}
