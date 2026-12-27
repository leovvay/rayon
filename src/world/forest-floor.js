// Лесная подстилка: папоротник, черника, шишки, пни, поваленные стволы, сучья и грибы.
import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { canvas, merge, rng, tex } from '../core/utils.js';
import { inside } from './collision.js';
import { cards, tube } from './nature.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

// вайя папоротника: слева корень, вправо кончик, перья мельчают
function frondTex() {
  const [c, g] = canvas(512, 192), r = rng(311), mid = 96;
  g.lineCap = 'round';
  for (let i = 0; i < 40; i++) {
    const t = i / 40,
      x = 26 + t * 474,
      L = Math.sin(Math.min(1, t * 2.6 + 0.12) * 1.57) * Math.pow(1 - t, 0.72) * 88 + 3;
    for (const s of [-1, 1]) {
      const a = 1.2 - t * 0.4, ex = Math.cos(a), ey = Math.sin(a) * s, n = Math.max(3, L / 5 | 0);
      const k = r.range(0.82, 1.12);
      g.strokeStyle = `rgb(${86 * k | 0},${128 * k | 0},${50 * k | 0})`;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(x, mid);
      g.lineTo(x + ex * L, mid + ey * L);
      g.stroke();
      for (let j = 0; j < n; j++) { // листочки на пере
        const q = j / n, w = (1 - q * 0.8) * 6.4 * (1 - t * 0.45) + 1.2;
        g.fillStyle = `rgb(${(78 + q * 26) * k | 0},${(120 + q * 28) * k | 0},${(44 + q * 14) * k | 0})`;
        g.beginPath();
        g.ellipse(x + ex * L * q, mid + ey * L * q, w, w * 0.5, 0.1 * s, 0, 7);
        g.fill();
      }
    }
  }
  g.strokeStyle = '#7c7a3c';
  g.lineWidth = 3.4;
  g.beginPath();
  g.moveTo(0, mid);
  g.lineTo(500, mid);
  g.stroke();
  return tex(c, { repeat: false });
}
// кустик черники и брусники
function berryTex() {
  const [c, g] = canvas(256), r = rng(317);
  for (let i = 0; i < 26; i++) {
    let x = 128 + r.range(-46, 46), y = 256, a = -1.57 + (x - 128) / 90 + r.range(-0.25, 0.25);
    g.strokeStyle = '#59512f';
    g.lineWidth = 2;
    for (let k = 0; k < 13; k++) {
      const nx = x + Math.cos(a) * 15, ny = y + Math.sin(a) * 15;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(nx, ny);
      g.stroke();
      x = nx;
      y = ny;
      a += r.range(-0.22, 0.22);
      if (k < 2) continue;
      for (const s of [-1, 1]) {
        const q = r.range(0.72, 1.2);
        g.fillStyle = r() < 0.05 ? '#33405f' : `rgb(${70 * q | 0},${112 * q | 0},${46 * q | 0})`;
        g.beginPath();
        g.ellipse(x + s * 6, y - 2, r.range(6, 9), r.range(3.4, 5), s * 0.7 + a + 1.57, 0, 7);
        g.fill();
      }
    }
  }
  return tex(c, { repeat: false });
}
function fern() {
  const r = rng(5), L = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 0.698 + r.range(-0.2, 0.2),
      l = r.range(0.75, 1.05),
      h = r.range(0.42, 0.68),
      w = 0.19 * l,
      c = Math.cos(a),
      s = Math.sin(a),
      at = (u, v) =>
        V(
          c * l * u - s * w * v,
          h * Math.sin(Math.min(1, u * 1.22) * 1.9) - u * u * 0.16 - Math.abs(v) * 0.05,
          s * l * u + c * w * v,
        );
    for (let k = 0; k < 4; k++) {
      const a0 = k / 4, a1 = (k + 1) / 4, q = 0.5 + a0 * 0.6, q1 = 0.5 + a1 * 0.6;
      L.push({
        p: [at(a0, -1), at(a1, -1), at(a1, 1), at(a0, 1)],
        n: V(c * 0.3, 0.95, s * 0.3).normalize(),
        c: [q, q1, q1, q],
        uv: [[a0, 0], [a1, 0], [a1, 1], [a0, 1]],
      });
    }
  }
  return cards(L);
}
function tuft() {
  return cards([0.2, 1.25, 2.3].map((a) => {
    const s = Math.sin(a) * 0.5, k = Math.cos(a) * 0.5;
    return { p: [V(-k, 0, -s), V(k, 0, s), V(k, 0.75, s), V(-k, 0.75, -s)], n: UP, c: [0.5, 0.5, 1.1, 1.1] };
  }));
}
// поваленный ствол длиной 1 и толщиной 1: растягиваем по месту
const logGeo = (seg) => {
  const g = tube(
      [V(-0.5, 0, 0), V(-0.18, 0.05, 0.03), V(0.2, -0.03, -0.02), V(0.5, 0, 0)],
      [0.5, 0.48, 0.42, 0.33],
      seg,
    ),
    uv = g.attributes.uv,
    p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setY(i, p.getX(i));
  return g;
};
const cap = (r, x, color) => {
  const g = new THREE.CircleGeometry(r, 9);
  g.rotateY(x < 0 ? -Math.PI / 2 : Math.PI / 2).translate(x, 0, 0);
  return paint(g, color);
};
const paint = (g, hex) => {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};

export function buildForestFloor({ detail, T, G, D, world, trees, blocked, lite }) {
  const r = rng(733), M = {};
  const leafy = (map) => {
    const m = new THREE.MeshStandardMaterial({
      map,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.95,
      vertexColors: true,
    });
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
      );
    };
    return m;
  };
  M.fern = leafy(frondTex());
  M.berry = leafy(berryTex());
  M.log = new THREE.MeshStandardMaterial({
    map: T.pineBark.map,
    normalMap: T.pineBark.nrm,
    color: '#d8cdbf',
    roughness: 1,
  });
  M.plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const mush = merge([
    paint(new THREE.CylinderGeometry(0.022, 0.032, 0.09, 7).translate(0, 0.045, 0), '#d9cdb4'),
    paint(new THREE.SphereGeometry(0.062, 9, 5, 0, 6.3, 0, 1.6).scale(1, 0.75, 1).translate(0, 0.075, 0), '#ffffff'),
  ].map((g) => g.toNonIndexed()));
  const stump = merge([
    paint(new THREE.CylinderGeometry(0.2, 0.27, 0.42, 11, 1, true).translate(0, 0.15, 0), '#4a3c30'),
    paint(new THREE.CircleGeometry(0.2, 11).rotateX(-Math.PI / 2).translate(0, 0.36, 0), '#b39a73'),
    paint(new THREE.CircleGeometry(0.11, 11).rotateX(-Math.PI / 2).translate(0, 0.363, 0), '#94784f'),
  ].map((g) => g.toNonIndexed()));
  const cone = paint(new THREE.IcosahedronGeometry(0.035, 0).scale(1, 0.85, 1.35).translate(0, 0.022, 0), '#4f3b29');
  const KIND = {
    fern: [fern(), M.fern, 38],
    berry: [tuft(), M.berry, 30],
    log: [logGeo(9), M.log, 90],
    ends: [merge([cap(0.49, -0.5, '#a48a63'), cap(0.32, 0.5, '#8b7350')]), M.plain, 60],
    stick: [logGeo(4), M.log, 30],
    stump: [stump, M.plain, 70],
    cone: [cone, M.plain, 12],
    mush: [mush, M.plain, 22],
  };
  const cells = new Map(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const put = (k, x, y, z, sx, sy, sz, a, tilt = 0, col = null) => {
    const id = [k, Math.floor(x / 40), Math.floor(z / 40)].join();
    if (!cells.has(id)) cells.set(id, []);
    cells.get(id).push([m.compose(V(x, y, z), q.setFromEuler(e.set(0, a, tilt, 'YXZ')), V(sx, sy, sz)).clone(), col]);
  };
  const free = (x, z) => G.roadAt(x, z) < 0.03 && G.walkAt(x, z) < 0.1 && !blocked(x, z),
    clump = (x, z) => Math.sin(x * 0.21 + Math.sin(z * 0.13) * 2) * Math.sin(z * 0.19 + Math.sin(x * 0.11) * 2),
    lay = (k, x, z, L, d, a) => { // ложится по склону
      const c = Math.cos(a),
        s = Math.sin(a),
        h0 = G.height(x - c * L / 2, z + s * L / 2),
        h1 = G.height(x + c * L / 2, z - s * L / 2);
      const y = (h0 + h1) / 2 + d * 0.36, t = Math.atan2(h1 - h0, L);
      put(k, x, y, z, L, d, d, a, t);
      if (k === 'log') put('ends', x, y, z, L, d, d, a, t);
    };
  // Для поваленного бревна достаточно проверить стволы в соседних метрах.
  const trunks = new Map(), cell = (x, z) => Math.floor(x / 8) * 1024 + Math.floor(z / 8);
  for (const t of trees) {
    const k = cell(t.x, t.z);
    if (!trunks.has(k)) trunks.set(k, []);
    trunks.get(k).push(t);
  }
  const nearTree = (x, z) => {
    for (let i = Math.floor((x - 0.9) / 8); i <= Math.floor((x + 0.9) / 8); i++) {
      for (let j = Math.floor((z - 0.9) / 8); j <= Math.floor((z + 0.9) / 8); j++) {
        const row = trunks.get(i * 1024 + j);
        if (row && row.some((v) => (v.x - x) ** 2 + (v.z - z) ** 2 < 0.81)) return true;
      }
    }
    return false;
  };
  for (const w of D.woods) {
    const X = w.map((p) => p[0]),
      Z = w.map((p) => p[1]),
      x0 = Math.max(-290, Math.min(...X)),
      x1 = Math.min(290, Math.max(...X)),
      z0 = Math.max(-290, Math.min(...Z)),
      z1 = Math.min(290, Math.max(...Z));
    const st = lite ? 2 : 1.45;
    for (let x = x0; x < x1; x += st) {
      for (let z = z0; z < z1; z += st) {
        const px = x + r.range(-0.7, 0.7), pz = z + r.range(-0.7, 0.7), c = clump(px, pz), t = r();
        if (!inside(px, pz, w) || !free(px, pz)) continue;
        const y = G.height(px, pz);
        if (c > 0.22 && t < 0.62) {
          const s = r.range(0.6, 1.25);
          put('fern', px, y - 0.03, pz, s, s * r.range(0.8, 1.15), s, r() * 6.28, 0, r.range(0.8, 1.12));
        } else if (c < -0.12 && t < 0.8) {
          const s = r.range(0.4, 0.75);
          put('berry', px, y - 0.03, pz, s, s * r.range(0.6, 0.85), s, r() * 6.28, 0, r.range(0.75, 1.1));
        } else if (t > 0.93) lay('stick', px, pz, r.range(0.5, 1.7), r.range(0.03, 0.07), r() * 6.28);
        else if (t > 0.9155) {
          const s = r.range(0.75, 1.35);
          put('stump', px, y, pz, s, s * r.range(0.7, 1.2), s, r() * 6.28);
          world.circle(px, pz, 0.2 * s);
        } else if (t > 0.905) {
          const n = 1 + (r() * 4 | 0), red = r() < 0.3;
          for (let i = 0; i < n; i++) {
            const mx = px + r.range(-0.25, 0.25), mz = pz + r.range(-0.25, 0.25), s = r.range(0.6, 1.5);
            put(
              'mush',
              mx,
              G.height(mx, mz) - 0.01,
              mz,
              s,
              s,
              s,
              r() * 6.28,
              r.range(-0.1, 0.1),
              red ? '#a8261c' : '#7a5230',
            );
          }
        } else if (t > 0.888) {
          const L = r.range(3.2, 7), d = r.range(0.22, 0.38), a = r() * 6.28, dx = Math.cos(a), dz = -Math.sin(a);
          if (
            [-0.5, -0.25, 0, 0.25, 0.5].some((k) => {
              const x = px + dx * k * L, z = pz + dz * k * L;
              return nearTree(x, z) || !free(x, z);
            })
          ) continue;
          lay('log', px, pz, L, d, a);
          // через бревно можно перепрыгнуть: стенка только до его высоты
          const h = Math.max(...[-0.5, 0, 0.5].map((k) => G.height(px + dx * k * L, pz + dz * k * L))) + d * 0.5;
          world.seg([px - dx * L / 2, pz - dz * L / 2], [px + dx * L / 2, pz + dz * L / 2], -5, h, false);
        }
      }
    }
  }
  if (!lite) {
    for (const t of trees) { // шишки лежат под своими деревьями
      if ((t.k !== 'pine' && t.k !== 'spruce') || Math.hypot(t.x, t.z) > 285) continue;
      for (let i = 0; i < 5; i++) {
        const a = r() * 6.28,
          R = r.range(0.5, 2.6),
          x = t.x + Math.cos(a) * R,
          z = t.z + Math.sin(a) * R,
          s = r.range(0.8, 1.4);
        if (free(x, z)) put('cone', x, G.height(x, z), z, s, s, s * (t.k === 'spruce' ? 1.7 : 1), r() * 6.28);
      }
    }
  }
  const green = [], col = new THREE.Color();
  for (const [id, L] of cells) {
    const k = id.split(',')[0], [geo, mat, far] = KIND[k];
    const make = () => ({
      geo,
      mat,
      lod: lite ? far * 0.6 : far,
      receive: true,
      cast: k === 'log' || k === 'stump',
      created: k === 'fern' || k === 'mush'
        ? (im) => {
          green.push(im);
          im.layers.mask = S.q.win ? 0 : 1;
        }
        : null,
    });
    detail.next();
    for (const [a, c] of L) {
      detail.add(k, make, a, c ? typeof c === 'string' ? col.set(c) : col.setScalar(c) : null);
    }
  }
  // зимой папоротника и грибов нет, осенью папоротник рыжий, черника бурая
  S.on((v) => {
    for (const o of green) o.layers.mask = v.win ? 0 : 1;
    M.fern.color.set({ autumn: '#c77f3a', spring: '#a9c274' }[S.k] || '#8f9c74');
    M.berry.color.set({ autumn: '#c98a62', winter: '#8d8a6c' }[S.k] || '#a9b08c');
  });
}
