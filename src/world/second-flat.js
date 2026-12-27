// Вторая квартира: чужой дом поодаль, шестой этаж. Свой тамбур у лифта и вид из окон на настоящее место.
import * as THREE from 'three';
import { LOOK } from '../core/config.js';
import { box } from '../core/utils.js';
import { porchGeo } from './building.js';
import { buildFlat } from './flat.js';

const SPOT = { a: [-581.3, -243], b: [-563.5, -231.7], s: 7, floor: 6 };

export function buildSecondFlat({ scene, world, T, M, G, city, shops }) {
  const { a, b, s, floor } = SPOT,
    l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    ux = (b[0] - a[0]) / l,
    uz = (b[1] - a[1]) / l,
    nx = -uz,
    nz = ux,
    ox = a[0] + ux * s,
    oz = a[1] + uz * s,
    // x вдоль стены, y вверх, z наружу
    basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(ux, 0, uz),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(nx, 0, nz),
    ).setPosition(ox, 0, oz);
  const W = (x, z) => [ox + ux * x + nx * z, oz + uz * x + nz * z],
    local = (x, z) => [(x - ox) * ux + (z - oz) * uz, (x - ox) * nx + (z - oz) * nz],
    F = (i) => LOOK.plinthH + i * LOOK.floorH,
    f = F(floor - 1),
    X = 1.42,
    [D0, D1, Q0, Q1] = [-5.36, -4.46, -5.66, -4.2],
    bays = [
      { s: 1.5, e: 4.5, cols: 2, o: [2.31, 0.84, 3.69, 2.3] },
      { s: 4.5, e: 7.9, cols: 3, o: [5.175, 0.84, 7.225, 2.3] },
    ],
    TX = bays[0].e - 1.05;
  const st = {
    F,
    X,
    Z1: -7,
    D0,
    D1,
    W,
    local,
    s: (x0, z0, x1, z1, y0, y1, cam) => world.seg(W(x0, z0), W(x1, z1), y0, y1, cam),
  };
  const flat = buildFlat(st, world, T, basis, bays, {
    floor,
    room: '#8f9a92',
    kit: '#a89b7e',
    hall: '#8a8f98',
    sofa: ['#33424f', '#3b4b59', '#2c3944', '#8a7a5c'],
    rug: [0.75, 1, 1.5],
    // площадка у лифта: створки, кнопка, щиток, коврик, дверь квартиры открыта внутрь
    extra(put) {
      const m = (X + TX) / 2, w = TX - X, z = (Q0 + Q1) / 2, d = Q1 - Q0;
      put(w, 0.1, d, m, -0.05, z, '#6b6761');
      put(w, 0.05, d, m, 2.645, z, '#b9b8b0');
      for (const q of [Q0 - 0.03, Q1 + 0.03]) {
        put(w, 1.4, 0.06, m, 0.7, q, '#3f6a78');
        put(w, 1.22, 0.06, m, 2.01, q, '#7d8a86');
      }
      put(0.06, 2.62, d, X - 0.03, 1.31, z, '#7d8a86');
      for (const q of [-0.26, 0.26]) put(0.03, 2.05, 0.5, X + 0.02, 1.03, z + q, '#8b8d90');
      for (const q of [-0.6, 0.6]) put(0.06, 2.2, 0.14, X + 0.03, 1.1, z + q, '#c6c4c4');
      put(0.06, 0.16, 1.34, X + 0.03, 2.16, z, '#c6c4c4');
      put(0.03, 0.2, 0.08, X + 0.02, 1.15, z + 0.7, '#a9abad');
      put(0.14, 2.12, 0.07, TX, 1.06, D0 - 0.02, '#3d342c');
      put(0.14, 2.12, 0.07, TX, 1.06, D1 + 0.02, '#3d342c');
      put(0.86, 2.02, 0.06, TX + 0.5, 1.02, D0 + 0.02, '#4a3324');
      put(0.36, 0.015, 0.55, TX - 0.3, 0.012, (D0 + D1) / 2, '#4a3b34');
      put(0.1, 0.12, 0.1, m, 2.56, z, '#fff2cf');
    },
  });
  const y0 = f - 0.5, y1 = f + 2;
  for (const q of [Q0, Q1]) st.s(X, q, TX, q, y0, y1, true);
  st.s(X, Q0, X, Q1, y0, y1, true);
  world.surf([[X, Q0], [TX + 0.2, Q0], [TX + 0.2, Q1], [X, Q1]].map((q) => W(...q)), f);
  flat.g.visible = false;
  scene.add(flat.g);

  // подъезд снаружи
  const porch = new THREE.Mesh(porchGeo(false), M.prop),
    door = new THREE.Mesh(box(1.2, 2.1, 0.08, 0.35, 1.2, 0.05, '#2f3338'), M.prop);
  for (const o of [porch, door]) {
    o.applyMatrix4(basis);
    scene.add(o);
  }
  world.seg(W(-1.92, 0), W(-1.92, 2.3), -5, 2.6);
  world.seg(W(-1.92, 2.28), W(-0.62, 2.28), -5, 2.6);
  world.seg(W(-0.62, 2.28), W(-0.62, 0), -5, 2.6);
  world.seg(W(1.93, 0), W(1.93, 2), -5, 2.6, false);
  const A = W(0.5, 1.9), B = W(X + 0.7, (Q0 + Q1) / 2);
  shops.portals.push({
    a: [A[0], G.height(...A), A[1]],
    b: [B[0], f, B[1]],
    yaw: Math.atan2(-nx, -nz),
    yawIn: Math.atan2(-ux, -uz),
    in: 'подняться в квартиру, ' + floor + '-й этаж',
    out: 'спуститься на улицу',
    flat: true,
  });

  const inFlat = (x, z, y) => {
    if (y < f - 0.6 || y > f + 2.4) return false;
    const [u, v] = local(x, z);
    return u > X - 0.2 && u < bays[1].e && v < 0 && v > st.Z1;
  };
  let was = false;
  return {
    g: flat.g,
    inside: inFlat,
    // изнутри наружная стена дома не должна закрывать окна
    update(p) {
      const k = inFlat(p.x, p.z, p.y);
      if (k === was) return;
      was = flat.g.visible = k;
      city.wall.side = k ? THREE.FrontSide : THREE.DoubleSide;
      city.wall.needsUpdate = true;
    },
  };
}
