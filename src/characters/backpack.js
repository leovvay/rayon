import * as THREE from 'three';
import { box, merge, paint, rod } from '../core/utils.js';

// Рюкзак прохожего: мягкий мешок с карманами, молниями и лямками. У школьника жёсткий ранец со светоотражателем.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// подушка: шар, раздутый до коробки со скруглёнными краями. e меньше: края острее; sag тянет объём книзу
const pillow = (w, h, d, x, y, z, c, e = 0.42, sag = 0) => {
  const g = new THREE.SphereGeometry(1, 22, 16), P = g.attributes.position, f = (v) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i < P.count; i++) {
    const a = P.getX(i), b = P.getY(i), q = P.getZ(i), r = Math.hypot(a, q) || 1, k = r ** e;
    const Y = f(b), fat = 1 - sag * Y;
    P.setXYZ(i, f(a / r) * k * w * 0.5 * (1 - sag * 0.4 * Y), Y * h * 0.5, f(q / r) * k * d * 0.5 * fat);
  }
  g.computeVertexNormals();
  return paint(g.translate(x, y, z), c);
};
// плоская лента вдоль точек: лямка, ручка, стропа
const strap = (pts, w, t, c, n = 22) => {
  const path = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), P = [], I = [];
  for (let i = 0; i <= n; i++) {
    const p = path.getPoint(i / n), d = path.getTangent(i / n);
    const o = V(p.x * 0.4, Math.max(0, p.y - 0.4) * 6, p.z).normalize(), s = o.clone().cross(d).normalize();
    o.crossVectors(d, s).normalize();
    for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      const q = p.clone().addScaledVector(s, a * w * 0.5).addScaledVector(o, b * t);
      P.push(q.x, q.y, q.z);
    }
    if (i) {
      for (let k = 0; k < 4; k++) {
        const a = i * 4 + k, b = i * 4 + ((k + 1) % 4);
        I.push(a - 4, b - 4, a, b - 4, b, a);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return paint(flat, c);
};
const tint = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
const zip = (L, w, h, x, y, z, c) => { // молния дугой по верху кармана и собачка
  const P = [];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * (i / 10);
    P.push([x - Math.cos(a) * w * 0.5, y + Math.sin(a) ** 0.6 * h, z]);
  }
  for (let i = 1; i < P.length; i++) L.push(rod(P[i - 1], P[i], 0.0035, c, 0.0035, 5));
  L.push(box(0.008, 0.03, 0.005, x + w * 0.5, y - 0.012, z - 0.005, '#b9bcc0'));
};
let mat = null;
export function backpack(color, school = false) {
  const L = [], dark = tint(color, 0.55), trim = '#1b1c1f', B = -0.205; // B: середина мешка по глубине
  if (school) {
    L.push(pillow(0.28, 0.35, 0.15, 0, 0.24, B, color, 0.24));
    L.push(pillow(0.285, 0.13, 0.165, 0, 0.36, B - 0.002, dark, 0.26)); // клапан
    L.push(pillow(0.21, 0.15, 0.06, 0, 0.15, B - 0.085, color, 0.26));
    L.push(
      box(0.2, 0.014, 0.004, 0, 0.195, B - 0.1155, '#d9dcd2'),
      box(0.24, 0.014, 0.004, 0, 0.312, B - 0.0835, '#d9dcd2'),
    );
    for (const s of [-1, 1]) L.push(box(0.026, 0.04, 0.012, s * 0.07, 0.29, B - 0.083, trim));
  } else {
    L.push(pillow(0.3, 0.43, 0.16, 0, 0.245, B, color, 0.4, 0.16));
    L.push(pillow(0.225, 0.2, 0.075, 0, 0.145, B - 0.085, color, 0.38, 0.14)); // большой карман
    L.push(pillow(0.17, 0.085, 0.04, 0, 0.335, B - 0.072, color, 0.4));
    for (const s of [-1, 1]) L.push(pillow(0.05, 0.16, 0.1, s * 0.148, 0.12, B, dark, 0.45, 0.1)); // сетки для бутылок
    L.push(pillow(0.28, 0.05, 0.15, 0, 0.045, B, dark, 0.4)); // дно из ткани потолще
    zip(L, 0.19, 0.035, 0, 0.205, B - 0.112, trim);
    zip(L, 0.13, 0.012, 0, 0.345, B - 0.093, trim);
    L.push(box(0.045, 0.03, 0.004, 0, 0.115, B - 0.1235, '#c9c6bb'));
  }
  L.push(
    strap(
      [V(-0.035, 0.435, B + 0.05), V(-0.03, 0.478, B + 0.045), V(0.03, 0.478, B + 0.045), V(0.035, 0.435, B + 0.05)],
      0.02,
      0.006,
      trim,
      12,
    ),
  );
  for (const s of [-1, 1]) {
    L.push(strap(
      [
        V(s * 0.07, 0.4, -0.13),
        V(s * 0.09, 0.468, -0.07),
        V(s * 0.1, 0.48, 0),
        V(s * 0.105, 0.44, 0.085),
        V(s * 0.108, 0.35, 0.13),
        V(s * 0.118, 0.24, 0.135),
      ],
      0.048,
      0.01,
      dark,
    ));
    L.push(strap(
      [
        V(s * 0.118, 0.245, 0.137),
        V(s * 0.145, 0.16, 0.105),
        V(s * 0.17, 0.1, 0.01),
        V(s * 0.13, 0.07, -0.13),
      ],
      0.02,
      0.005,
      trim,
      14,
    ));
    L.push(box(0.034, 0.022, 0.012, s * 0.118, 0.243, 0.143, trim));
  }
  mat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  return new THREE.Mesh(merge(L), mat);
}
