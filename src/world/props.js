import { LAMPS } from './daytime.js';
import * as THREE from 'three';
import { box, merge, paint, rng, rod, smooth } from '../core/utils.js';
import { EXTRA } from '../core/config.js';
import { smashList } from './smashable.js';
import { chunks, reach } from '../render/geometry.js';

const V = THREE.Vector3;
export function buildProps(scene, D, M, world, G, info) {
  const r = rng(88), L = [], C = [], W = [], y = (x, z) => G.height(x, z);
  const put = (arr, parts, x, z, a = 0, dy = 0) => {
    const h = y(x, z) + dy;
    for (const p of parts) arr.push(p.rotateY(a).translate(x, h, z));
  };
  const S = smashList(world); // что можно сломать
  info.smash = S.all;

  // забор садика: бордовые прутья, разрывы там, где проходит дорога или дорожка
  const bar = '#6d2b2b';
  const fence = (p) => {
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b] = [p[i], p[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 2.5));
      for (let k = 0; k < n; k++) {
        const s = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n],
          e = [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n],
          c = [(s[0] + e[0]) / 2, (s[1] + e[1]) / 2];
        if (Math.hypot(...c) > 285) continue;
        if ([s, c, e].some((q) => G.roadAt(...q) > 0.35 || G.walkAt(...q) > 0.75)) continue;
        const w = l / n,
          P = [
            box(0.12, 1.95, 0.12, -w / 2, 0.95, 0, bar),
            box(w, 0.04, 0.035, 0, 1.62, 0, bar),
            box(w, 0.04, 0.035, 0, 0.28, 0, bar),
          ];
        for (let q = 1; q < 17; q++) P.push(box(0.018, 1.6, 0.018, -w / 2 + (w * q) / 17, 0.98, 0, bar));
        const n0 = L.length, s0 = world.segs.length, A = -Math.atan2(b[1] - a[1], b[0] - a[0]);
        put(L, P, ...c, A);
        world.seg(s, e, -5, 1.6, false);
        S.mark('fence', L, n0, s0, { x: c[0], z: c[1], y: y(...c), a: A, top: 1.7 });
      }
    }
  };
  D.fences.filter((f) => f.k === 'fence' || f.k === 'kinder').forEach((f) => fence(f.p));

  // низкие зелёные оградки у газонов вдоль дома
  for (const e of info.lowFences) {
    const [a, b] = e, l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 2);
    for (let k = 0; k < n; k++) {
      const c = [a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, a[1] + ((b[1] - a[1]) * (k + 0.5)) / n],
        w = l / n,
        g = '#46544c';
      if (G.walkAt(...c) > 0.3 || G.roadAt(...c) > 0.3 || r() < 0.12) continue;
      const P = [
        rod([-w / 2, 0, 0], [-w / 2, 0.62, 0], 0.022, g),
        rod([-w / 2, 0.58, 0], [w / 2, 0.58, 0], 0.016, g),
        rod([-w / 2, 0.2, 0], [w / 2, 0.2, 0], 0.012, g),
      ];
      for (let q = 1; q < 7; q++) {
        P.push(rod([-w / 2 + (w * q) / 7, 0.2, 0], [-w / 2 + (w * q) / 7, 0.58, 0], 0.007, g, 0.007, 4));
      }
      const n0 = L.length, s0 = world.segs.length, A = -Math.atan2(b[1] - a[1], b[0] - a[0]) + r.range(-0.03, 0.03);
      put(L, P, ...c, A);
      world.seg(
        [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n],
        [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n],
        -5,
        0.3,
        false,
      );
      S.mark('low', L, n0, s0, { x: c[0], z: c[1], y: y(...c), a: A, top: 0.6 });
    }
  }

  // теплотрассы в жёлтой обмотке
  const pipe = '#a89a72', leg = '#4a2a24';
  for (const p of EXTRA.pipes) {
    for (const off of p.double ? [-0.32, 0.32] : [0]) {
      const pts = p.pts.map((q) => new V(q[0], p.h + off * 0.15, q[1] + off * 1.4)), arch = p.h > 2;
      if (arch) {
        pts.unshift(pts[0].clone().setY(0));
        pts.push(pts.at(-1).clone().setY(0));
      }
      for (let i = 1; i < pts.length; i++) {
        L.push(
          rod(pts[i - 1].toArray(), pts[i].toArray(), p.r, pipe, p.r, 14),
          new THREE.SphereGeometry(p.r * 1.12, 12, 8).translate(...pts[i].toArray()).toNonIndexed(),
        );
      }
      if (arch) {
        for (const q of p.pts) {
          L.push(box(0.16, p.h, 0.16, q[0] + 0.3, p.h / 2, q[1] + 0.2, leg));
          world.circle(q[0], q[1], 0.35);
        }
      } else {for (let i = 1; i < p.pts.length; i++) {
          world.seg(p.pts[i - 1], p.pts[i], -5, 0.7, false);
          for (let k = 0; k < 3; k++) {
            const t = (k + 0.5) / 3;
            C.push(
              box(
                0.5,
                0.6,
                1.3,
                p.pts[i - 1][0] + (p.pts[i][0] - p.pts[i - 1][0]) * t,
                0.25,
                p.pts[i - 1][1] + (p.pts[i][1] - p.pts[i - 1][1]) * t,
                '#8c8a85',
              ),
            );
          }
        }}
    }
  }
  for (let i = 0; i < L.length; i++) {
    if (!L[i].attributes.color) {
      const n = L[i].attributes.position.count, c = new THREE.Color(pipe), a = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) a.set([c.r, c.g, c.b], k * 3);
      L[i].deleteAttribute('uv');
      L[i].setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
  }

  // фонари-шары вдоль проездов
  for (const [x, z] of info.lamps) {
    put(
      L,
      [rod([0, 0, 0], [0, 3.7, 0], 0.062, '#4c5152', 0.045), rod([0, 0, 0], [0, 0.8, 0], 0.09, '#4c5152', 0.08)],
      x,
      z,
      0,
    );

    const b = new THREE.SphereGeometry(0.21, 18, 12).toNonIndexed();
    b.deleteAttribute('uv');
    const n = b.attributes.position.count;
    b.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.62), 3));
    L.push(b.translate(x, y(x, z) + 3.88, z));
    LAMPS.push([x, z, y(x, z) + 3.88, 1]);
    world.circle(x, z, 0.1);
  }

  // лавки, урны, баки
  const bench = () => [
    box(1.9, 0.05, 0.12, 0, 0.46, -0.14, '#6b5140'),
    box(1.9, 0.05, 0.12, 0, 0.46, 0, '#6b5140'),
    box(1.9, 0.05, 0.12, 0, 0.46, 0.14, '#6b5140'),
    box(1.9, 0.12, 0.04, 0, 0.78, -0.27, '#6b5140', -0.18),
    box(0.08, 0.46, 0.4, -0.75, 0.23, 0, '#33383a'),
    box(0.08, 0.46, 0.4, 0.75, 0.23, 0, '#33383a'),
    box(0.05, 0.42, 0.04, -0.75, 0.66, -0.24, '#33383a', -0.18),
    box(0.05, 0.42, 0.04, 0.75, 0.66, -0.24, '#33383a', -0.18),
  ];
  const urn = () => [box(0.4, 0.55, 0.4, 0, 0.27, 0, '#8b8983'), box(0.3, 0.02, 0.3, 0, 0.55, 0, '#111')];
  const bin = (
    c,
  ) => { // пластиковый евроконтейнер: сужается книзу, рёбра, выпуклая крышка, колёса на вилках
    const taper = (g) => {
        const P = g.attributes.position;
        for (let i = 0; i < P.count; i++) {
          const k = 0.84 + 0.16 * smooth(0.2, 1.2, P.getY(i));
          P.setX(i, P.getX(i) * k);
          P.setZ(i, P.getZ(i) * k);
        }
        g.computeVertexNormals();
        return g;
      },
      k = new THREE.Color(c),
      lid = '#' + k.clone().multiplyScalar(0.72).getHexString(),
      rib = '#' + k.clone().multiplyScalar(1.35).getHexString(),
      L = [
        taper(box(1.2, 0.98, 0.84, 0, 0.71, 0, c)),
        box(1.3, 0.055, 0.94, 0, 1.2, 0, rib),
        box(1.32, 0.03, 0.96, 0, 1.165, 0, lid),
        rod([-0.6, 1.24, -0.46], [0.6, 1.24, -0.46], 0.022, lid),
      ];
    for (let i = 0; i < 6; i++) { // крышка дугой
      const a = -1 + (i + 0.5) / 3;
      L.push(box(1.24, 0.03, 0.17, 0, 1.31 - a * a * 0.075, a * 0.4, lid, a * 0.34));
    }
    for (const x of [-0.62, 0.62]) L.push(box(0.03, 0.07, 0.8, x * 0.985, 1.25, 0, lid));
    for (const x of [-0.42, -0.14, 0.14, 0.42]) {
      for (const z of [-0.425, 0.425]) L.push(taper(box(0.05, 0.8, 0.03, x, 0.74, z, rib)));
      L.push(box(0.035, 0.02, 0.7, x, 1.335, 0, rib));
    }
    for (const s of [-1, 1]) {
      for (const z of [-0.2, 0.2]) L.push(taper(box(0.03, 0.8, 0.05, s * 0.605, 0.74, z, rib)));
      L.push(rod([s * 0.62, 1.1, 0], [s * 0.72, 1.1, 0], 0.03, '#8f9291'));
      L.push(rod([s * 0.3 - 0.16, 1.27, 0.5], [s * 0.3 + 0.16, 1.27, 0.5], 0.014, lid));
      for (const z of [-0.28, 0.28]) {
        L.push(
          box(0.09, 0.1, 0.1, s * 0.4, 0.205, z, '#7b7e7d'),
          paint(
            new THREE.CylinderGeometry(0.085, 0.085, 0.045, 16).rotateZ(Math.PI / 2).translate(s * 0.4, 0.085, z),
            '#121212',
          ),
          paint(
            new THREE.CylinderGeometry(0.035, 0.035, 0.052, 10).rotateZ(Math.PI / 2).translate(s * 0.4, 0.085, z),
            '#8f9291',
          ),
        );
      }
    }
    L.push(
      taper(box(0.3, 0.2, 0.012, -0.28, 0.86, 0.424, '#b9b6a8')),
      taper(box(0.22, 0.012, 0.014, -0.28, 0.88, 0.428, '#4a4a46')),
    );
    return L;
  };
  const blue = () => {
    const c = '#27407e', P = [-0.17, 0, 0.17].map((z) => box(1.9, 0.045, 0.12, 0, 0.46, z, c));
    for (const h of [0.72, 0.92]) P.push(box(1.9, 0.11, 0.035, 0, h, -0.3 - (h - 0.72) * 0.3, c, -0.25));
    for (const s of [-0.72, 0.72]) {
      P.push(
        rod([s, 0, 0.2], [s, 0.44, 0.17], 0.022, c),
        rod([s, 0, -0.32], [s, 0.44, -0.2], 0.022, c),
        rod([s, 0.44, 0.2], [s, 0.44, -0.24], 0.022, c),
        rod([s, 0.44, -0.24], [s, 1.0, -0.4], 0.022, c),
      );
    }
    return P;
  };
  for (const b of info.benches) {
    const arr = b.blue ? L : W, n0 = arr.length, s0 = world.segs.length;
    put(arr, b.blue ? blue() : bench(), b.x, b.z, b.a);
    world.obb(b.x, b.z, 0.95, 0.28, b.a, 0.5);
    S.mark('bench', arr, n0, s0, {
      x: b.x,
      z: b.z,
      y: y(b.x, b.z),
      a: b.a,
      top: 0.95,
      bench: b,
      // доски по одной, ножки вместе
      pieces: b.blue
        ? [[0, 1], [1, 2], [2, 3], [3, 5], [5, 9], [9, 13]]
        : [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]],
    });
    if (b.urn !== false) {
      const u = [b.x + Math.cos(b.a) * 1.4, b.z - Math.sin(b.a) * 1.4];
      const n1 = C.length;
      put(C, urn(), ...u, b.a);
      world.circle(...u, 0.26);
      S.mark('urn', C, n1, world.segs.length, { x: u[0], z: u[1], y: y(...u), a: b.a, c: world.circles.at(-1) });
    }
  }
  info.binGeo = (c) => merge(bin(c));
  for (const b of info.bins) {
    if (info.loose) break;
    put(L, bin(b[3] || r.pick(['#23282a', '#26352b', '#2a2d2f'])), b[0], b[1], b[2] || 0);
    world.obb(b[0], b[1], 0.62, 0.45, b[2] || 0);
  }

  // площадки: качели, песочница, горка, грибок, рукоход
  const paintC = ['#6f2f2b', '#33506a', '#8a7a34', '#3f5f49'];
  const swing = () => {
    const c = r.pick(paintC), P = [];
    for (const s of [-1.3, 1.3]) {
      P.push(rod([s, 0, -0.8], [s, 2.2, 0], 0.035, c), rod([s, 0, 0.8], [s, 2.2, 0], 0.035, c));
    }
    P.push(rod([-1.4, 2.2, 0], [1.4, 2.2, 0], 0.04, c));
    for (const s of [-0.75, 0.05]) {
      P.push(
        rod([s, 2.2, 0], [s, 0.5, 0.1], 0.009, '#555', 0.009, 4),
        rod([s + 0.6, 2.2, 0], [s + 0.6, 0.5, 0.1], 0.009, '#555', 0.009, 4),
        box(0.62, 0.04, 0.24, s + 0.3, 0.5, 0.1, '#5a4636'),
      );
    }
    return P;
  };
  const sand = () => [
    box(2.6, 0.32, 0.12, 0, 0.16, 1.3, '#7a4038'),
    box(2.6, 0.32, 0.12, 0, 0.16, -1.3, '#3e5a6a'),
    box(0.12, 0.32, 2.6, 1.3, 0.16, 0, '#8a7a34'),
    box(0.12, 0.32, 2.6, -1.3, 0.16, 0, '#7a4038'),
  ];
  const slide = () => {
    const c = r.pick(paintC), P = [box(0.9, 0.06, 0.9, 0, 1.5, 0, '#5c4a3a')];
    for (const a of [-0.42, 0.42]) {
      for (const b of [-0.42, 0.42]) P.push(rod([a, 0, b], [a, 2.35, b], 0.035, c));
      P.push(rod([a, 2.3, -0.42], [a, 2.3, 0.42], 0.025, c));
      P.push(box(0.03, 0.2, 2.75, a * 0.72, 0.85, 1.6, c, 0.6));
    }
    P.push(box(0.58, 0.03, 2.75, 0, 0.78, 1.6, '#8f9496', 0.6));
    for (let i = 0; i < 6; i++) {
      P.push(
        rod(
          [-0.42, 0.22 + i * 0.24, -0.5 - (5 - i) * 0.12],
          [0.42, 0.22 + i * 0.24, -0.5 - (5 - i) * 0.12],
          0.018,
          '#777',
        ),
      );
    }
    return P;
  };
  const shroom = () => {
    const c = new THREE.ConeGeometry(1.35, 0.6, 9).toNonIndexed();
    c.deleteAttribute('uv');
    const n = c.attributes.position.count, k = new THREE.Color('#7b2f2a'), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3);
    c.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return [rod([0, 0, 0], [0, 2.1, 0], 0.07, '#c2bdb0'), c.translate(0, 2.2, 0)];
  };
  const arcs = () => {
    const P = [];
    for (let i = 0; i < 5; i++) {
      const c = paintC[i % 4];
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI, b = ((k + 1) / 10) * Math.PI;
        P.push(
          rod(
            [Math.cos(a) * 1.4, Math.sin(a) * 1.5, i * 0.5 - 1],
            [Math.cos(b) * 1.4, Math.sin(b) * 1.5, i * 0.5 - 1],
            0.024,
            c,
            0.024,
            5,
          ),
        );
      }
    }
    for (let k = 1; k < 10; k++) {
      const a = (k / 10) * Math.PI;
      P.push(
        rod(
          [Math.cos(a) * 1.4, Math.sin(a) * 1.5, -1],
          [Math.cos(a) * 1.4, Math.sin(a) * 1.5, 1],
          0.018,
          '#6b6b66',
          0.018,
          4,
        ),
      );
    }
    return P;
  };
  const carpet = () => [
    rod([-1.3, 0, 0], [-1.3, 1.9, 0], 0.04, '#59605c'),
    rod([1.3, 0, 0], [1.3, 1.9, 0], 0.04, '#59605c'),
    rod([-1.3, 1.9, 0], [1.3, 1.9, 0], 0.035, '#59605c'),
    rod([-1.3, 1.35, 0.3], [1.3, 1.35, 0.3], 0.03, '#59605c'),
    rod([-1.3, 1.35, 0], [-1.3, 1.35, 0.3], 0.03, '#59605c'),
    rod([1.3, 1.35, 0], [1.3, 1.35, 0.3], 0.03, '#59605c'),
  ];
  const kit = { swing, sand, slide, shroom, arcs, carpet },
    rad = { swing: 1.0, sand: 1.5, slide: 0.8, shroom: 0.14, arcs: 1.3, carpet: 0 };
  for (const e of info.play) {
    if (G.roadAt(e.x, e.z) > 0.2) continue;
    put(L, kit[e.k](), e.x, e.z, e.a);
    if (e.k === 'carpet') {
      for (const s of [-1.3, 1.3]) world.circle(e.x + Math.cos(e.a) * s, e.z - Math.sin(e.a) * s, 0.1);
    } else if (e.k === 'swing') {
      for (const s of [-1.3, 1.3]) world.circle(e.x + Math.cos(e.a) * s, e.z - Math.sin(e.a) * s, 0.4);
    } else if (e.k !== 'sand') world.circle(e.x, e.z, rad[e.k]);
  }

  for (const [arr, m] of [[L, M.prop], [C, M.concrete], [W, M.wood]]) {
    if (!arr.length) continue;
    for (const { geo, at } of chunks(arr, { cell: 96, glue: S.glue(arr) })) {
      const q = reach(new THREE.Mesh(geo, m), 190);
      q.castShadow = q.receiveShadow = true;
      scene.add(q);
      S.bake(arr, q, at);
    }
    S.done(arr);
  }
}

// небольшие постройки: подстанция, гаражи, веранды
export function buildShed(scene, b, ring, M, world, style) {
  const L = [],
    D = [], // железо подстанции: ворота, жалюзи, таблички
    power = b.kind === 'service',
    h = style === 'veranda' ? 2.7 : b.kind === 'garages' ? 2.5 : 3.3,
    wallC = {
      garages: '#8a8781',
      service: b.id === 130 ? '#a39a86' : '#86b3ae', // подстанция за домом: бирюзовая краска по кирпичу
      warehouse: '#8d9194',
      veranda: '#a98f62',
    }[style === 'veranda' ? 'veranda' : b.kind] || '#9a968c';
  let long = 0, best = 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l > best) {
      best = l;
      long = i;
    }
  });
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]),
      a = -Math.atan2(q[1] - p[1], q[0] - p[0]),
      x = (p[0] + q[0]) / 2,
      z = (p[1] + q[1]) / 2;
    const add = (g) => L.push(g.rotateY(a).translate(x, 0, z));
    if (style === 'veranda' && i === long) {
      for (const s of [-1, 0, 1]) add(box(0.14, h, 0.14, s * (l / 2 - 0.1), h / 2, 0, '#8c7a55'));
      world.circle(p[0], p[1], 0.1);
      return;
    }
    add(box(l + 0.2, h, 0.2, 0, h / 2, -0.1, wallC));
    world.seg(p, q);
    if (b.kind === 'garages' && i === long) {
      for (let k = 0, n = Math.max(1, Math.round(l / 3.2)); k < n; k++) {
        add(
          box(
            2.6,
            2.1,
            0.06,
            -l / 2 + ((k + 0.5) * l) / n,
            1.1,
            0.03,
            ['#4c5a50', '#5b3a33', '#5f6569', '#3f4c57'][k % 4],
          ),
        );
      }
    }
    if (power) {
      const put = (...a) => D.push(box(...a)),
        n0 = D.length,
        gate = (u) => { // двустворчатые ворота трансформаторной: рёбра, жалюзи, замок, жёлтый треугольник
          put(1.86, 2.36, 0.08, u, 1.3, 0.02, '#3b5f60');
          for (const q of [-1, 1]) {
            put(0.84, 2.2, 0.05, u + q * 0.44, 1.28, 0.07, '#4f8280');
            for (let k = 0; k < 7; k++) {
              put(0.6, 0.035, 0.05, u + q * 0.44, 1.98 + k * 0.05 - 0.16, 0.1, '#335554', 0.6);
            }
            for (let k = 0; k < 7; k++) put(0.6, 0.035, 0.05, u + q * 0.44, 0.42 + k * 0.05, 0.1, '#335554', 0.6);
            put(0.05, 0.16, 0.05, u + q * 0.83, 0.6, 0.09, '#2c3b3b');
            put(0.05, 0.16, 0.05, u + q * 0.83, 2.0, 0.09, '#2c3b3b');
            const t = new THREE.CylinderGeometry(0.15, 0.15, 0.012, 3).rotateX(Math.PI / 2);
            D.push(
              paint(t.clone().scale(1.14, 1.14, 1).translate(u + q * 0.44, 1.42, 0.1), '#1d1c18'),
              paint(t.translate(u + q * 0.44, 1.42, 0.105), '#dcb428'),
            );
            put(0.022, 0.1, 0.012, u + q * 0.44 + 0.012, 1.455, 0.115, '#1d1c18', 0, 0, -0.35);
            put(0.022, 0.1, 0.012, u + q * 0.44 - 0.012, 1.385, 0.115, '#1d1c18', 0, 0, -0.35);
          }
          put(0.12, 0.09, 0.07, u, 1.12, 0.12, '#22282a');
          put(2.1, 0.12, 0.7, u, 0.06, 0.3, '#8b8983');
        };
      if (l > 4.4) { for (const u of l > 8 ? [-l * 0.27, l * 0.27] : [-l * 0.18]) gate(u); }
      else if (l > 2.4) gate(0);
      if (l > 5) {
        for (const u of l > 8 ? [0] : [l * 0.28]) {
          put(1.1, 0.62, 0.05, u, 2.62, 0.02, '#2e4a4b');
          for (let k = 0; k < 6; k++) put(1.0, 0.05, 0.06, u, 2.38 + k * 0.095, 0.05, '#5a8f8c', 0.6);
        }
      }
      add(box(l + 0.24, 0.34, 0.24, 0, 0.17, -0.08, '#6d6a63')); // цоколь
      add(box(l + 0.24, 0.16, 0.26, 0, h - 0.08, -0.08, '#d5d6cf')); // белёный пояс под крышей
      for (const g of D.slice(n0)) g.rotateY(a).translate(x, 0, z);
    }
  });
  const sh = new THREE.Shape(ring.map((p) => new THREE.Vector2(p[0], -p[1])));
  const top = new THREE.ExtrudeGeometry(sh, {
    depth: 0.18,
    bevelEnabled: true,
    bevelSize: 0.22,
    bevelThickness: 0.02,
    bevelSegments: 1,
  }).rotateX(-Math.PI / 2).translate(0, h, 0);
  top.deleteAttribute('uv');
  const n = top.attributes.position.count;
  top.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.13), 3));
  L.push(top.index ? top.toNonIndexed() : top);
  const m = new THREE.Mesh(merge(L), power ? M.brick : M.concrete);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  if (D.length) {
    const k = new THREE.Mesh(merge(D), M.prop);
    k.castShadow = k.receiveShadow = true;
    scene.add(k);
  }
}
