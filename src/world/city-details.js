import * as THREE from 'three';
import { box, merge } from '../core/utils.js';
import { indexed } from '../render/geometry.js';
import { S } from '../core/seasons.js';

// Объёмные мелочи на домах вокруг двора: балконы, лоджии, козырьки, лавки. Вдали хватает рисунка на стене,
// поэтому показываем только то, что рядом: один меш на вид, при ходьбе перекладываем матрицы.
const CELL = 50;
const D = 0.92; // вынос балкона
const G = {
  // ширина 1 растягивается под окно, высота в метрах от пола этажа
  open: () => [
    box(1, 0.13, D, 0, 0.2, D / 2, '#8a8882'),
    box(1, 0.84, 0.05, 0, 0.68, D - 0.03, '#ffffff'),
    box(0.02, 0.84, D, -0.49, 0.68, D / 2, '#e4e4e4'),
    box(0.02, 0.84, D, 0.49, 0.68, D / 2, '#e4e4e4'),
    box(1.01, 0.05, 0.09, 0, 1.12, D - 0.03, '#a5a39c'),
  ],
  glazed: () => [
    box(1, 0.13, D, 0, 0.2, D / 2, '#8a8882'),
    box(1, 0.84, D, 0, 0.68, D / 2, '#ffffff'),
    box(0.985, 1.2, D - 0.05, 0, 1.7, D / 2 - 0.03, '#39454e'),
    box(1.02, 0.07, D + 0.05, 0, 2.33, D / 2, '#8d8b86'),
    box(1.01, 0.06, 0.05, 0, 1.13, D - 0.01, '#d9dad8'),
    ...[-0.49, -0.245, 0, 0.245, 0.49].map((x) => box(0.02, 1.18, 0.05, x, 1.7, D - 0.02, '#d9dad8')),
    ...[-0.497, 0.497].map((x) => box(0.012, 1.18, 0.05, x, 1.7, D * 0.45, '#d9dad8')),
  ],
  porch: () => [
    box(2, 0.05, 5.4, 0, 0.015, 2.7, '#5f5d58'),
    box(2.7, 0.1, 1.7, 0, 0.05, 0.85, '#696761'),
    box(2.9, 0.16, 1.9, 0, 2.62, 0.95, '#86847e'),
    box(2.94, 0.2, 0.04, 0, 2.62, 1.9, '#ffffff'),
    box(0.07, 2.5, 0.07, -1.3, 1.3, 1.72, '#5d625f'),
    box(0.07, 2.5, 0.07, 1.3, 1.3, 1.72, '#5d625f'),
    box(0.24, 0.12, 0.12, 0, 2.48, 0.1, '#e9e2c8'),
    // лавка и урна
    box(0.42, 0.05, 1.5, 1.75, 0.46, 2.9, '#ffffff'),
    box(0.05, 0.34, 1.5, 1.98, 0.76, 2.9, '#ffffff'),
    box(0.4, 0.44, 0.07, 1.75, 0.22, 2.35, '#6b6c69'),
    box(0.4, 0.44, 0.07, 1.75, 0.22, 3.45, '#6b6c69'),
    box(0.3, 0.52, 0.3, -1.62, 0.28, 2.1, '#565b58'),
  ],
  sign: () => [
    box(0.06, 2.9, 0.06, 0, 1.45, 0, '#8b8f90'),
    box(0.8, 0.8, 0.02, 0, 2.62, 0.02, '#7d8183'),
    box(0.82, 0.82, 0.02, 0, 2.62, 0.04, '#c6d400'),
    box(0.68, 0.68, 0.03, 0, 2.62, 0.047, '#1650a8'),
    // белый треугольник ступеньками и человечек на нём
    ...[0, 1, 2, 3, 4, 5].map((i) => box(0.52 - i * 0.088, 0.078, 0.03, 0, 2.42 + i * 0.078, 0.052, '#eceff0')),
    box(0.05, 0.05, 0.03, 0.01, 2.71, 0.06, '#14171a'),
    box(0.06, 0.13, 0.03, 0, 2.61, 0.06, '#14171a'),
    box(0.035, 0.14, 0.03, -0.045, 2.49, 0.06, '#14171a'),
    box(0.035, 0.14, 0.03, 0.05, 2.49, 0.06, '#14171a'),
  ],
};

export function cityDetails(scene, lite) {
  const R = { open: lite ? 75 : 150, glazed: lite ? 75 : 150, porch: lite ? 80 : 130, sign: lite ? 80 : 130 },
    cells = new Map(),
    pools = {};
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uWin = S.win;
    // красим только белые части, бетон и рамы остаются своими
    s.vertexShader = s.vertexShader.replace(
      '#include <color_vertex>',
      'vColor = min(color.r, min(color.g, color.b)) > .97 ? instanceColor.rgb * .74 : color.rgb;',
    );
    s.fragmentShader = 'uniform float uWin;\n' + s.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.76, .78, .81), uWin * smoothstep(.75, .95, normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz).y));',
    );
  };
  const M = new THREE.Matrix4(), C = new THREE.Color();
  let count = 0, ax = 1e9, az = 1e9;
  return {
    // y: пол этажа, nx nz: куда смотрит стена, w: ширина
    add(kind, x, y, z, nx, nz, w, color) {
      const k = Math.floor(x / CELL) * 1000 + Math.floor(z / CELL);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push([kind, x, y, z, nx, nz, w, C.set(color).getHex()]);
      count++;
    },
    get count() {
      return count;
    },
    pools,
    update(p) {
      if (Math.hypot(p.x - ax, p.z - az) < 12) return;
      ax = p.x;
      az = p.z;
      const L = { open: [], glazed: [], porch: [], sign: [] }, r = Math.ceil(R.open / CELL);
      const i0 = Math.floor(p.x / CELL), j0 = Math.floor(p.z / CELL);
      for (let i = i0 - r; i <= i0 + r; i++) {
        for (let j = j0 - r; j <= j0 + r; j++) {
          for (const q of cells.get(i * 1000 + j) || []) {
            if ((q[1] - p.x) ** 2 + (q[3] - p.z) ** 2 < R[q[0]] ** 2) L[q[0]].push(q);
          }
        }
      }
      for (const kind in L) {
        const Q = L[kind];
        let m = pools[kind];
        if (Q.length && (!m || m.instanceMatrix.count < Q.length)) {
          const g = m?.geometry || indexed(merge(G[kind]()));
          if (m) {
            scene.remove(m);
            m.dispose();
          }
          m = pools[kind] = new THREE.InstancedMesh(g, mat, Math.ceil(Q.length * 1.4) + 20);
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          m.setColorAt(0, C);
          m.frustumCulled = false;
          scene.add(m);
        }
        if (!m) continue;
        Q.forEach((q, i) => {
          const [, x, y, z, nx, nz, w, c] = q;
          M.set(nz * w, 0, nx, x, 0, 1, 0, y, -nx * w, 0, nz, z, 0, 0, 0, 1);
          m.setMatrixAt(i, M);
          m.setColorAt(i, C.setHex(c));
        });
        m.count = Q.length;
        m.visible = Q.length > 0;
        for (const a of [m.instanceMatrix, m.instanceColor]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, Q.length * a.itemSize);
          a.needsUpdate = true;
        }
      }
    },
  };
}
