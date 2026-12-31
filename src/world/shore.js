import * as THREE from 'three';
import { Q } from '../core/quality.js';
import { S } from '../core/seasons.js';
import { canvas, lighter, rng, tex } from '../core/utils.js';
import { matte } from '../render/matte.js';
import { distSeg, inside } from './collision.js';
import { cards } from './nature.js';
import { relief } from './terrain.js';

// Берега городских прудов и каналов: линия, по которой город кладёт мокрую кромку, и камыш вдоль неё.

// углы контура срезаем: на карте берег нарисован ломаной
const round = (P) =>
  P.flatMap((a, i) => {
    const b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const k = Math.min(0.25, 2.5 / l), n = 1 - k; // у длинного прямого берега срезаем только сам угол
    return [[a[0] * n + b[0] * k, a[1] * n + b[1] * k], [a[0] * k + b[0] * n, a[1] * k + b[1] * n]];
  });

// замкнутый контур с шагом 3 м, внутренность по левую руку
export function ring(p) {
  let P = p;
  if (P.length > 3 && Math.hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1]) < 0.2) P = P.slice(0, -1);
  if (P.reduce((s, a, i) => s + a[0] * P[(i + 1) % P.length][1] - P[(i + 1) % P.length][0] * a[1], 0) < 0) {
    P = [...P].reverse();
  }
  return [...P, P[0]];
}

// контур пруда со скруглёнными углами: по нему и вода, и берег
export function pondRing(w) {
  let P = w;
  if (P.length > 3 && Math.hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1]) < 0.2) P = P.slice(0, -1);
  if (P.reduce((s, a, i) => s + a[0] * P[(i + 1) % P.length][1] - P[(i + 1) % P.length][0] * a[1], 0) < 0) {
    P = [...P].reverse();
  }
  return round(P);
}

// Куски берега: вода всегда по левую руку. Где в пруд входит канал или прудов два рядом, берега нет.
export function shoreLines(water, canal) {
  const out = [];
  for (const w of water) {
    const P = pondRing(w);
    const pts = [];
    P.forEach((a, i) => {
      const b = P[(i + 1) % P.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
      for (let k = 0; k < n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    });
    const dry = pts.map(([x, z]) =>
      !water.some((q) => q !== w && inside(x, z, q)) &&
      !canal.some((c) => c.some((p, i) => i && distSeg(x, z, c[i - 1], p) < 3.4))
    );
    const from = dry.indexOf(false), n = pts.length;
    if (from < 0) {
      // кольцо замыкаем на прямом участке: на углу между концами оставалась дырка
      let k = 0, best = -2;
      pts.forEach((b, i) => {
        const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
        const q = ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) / l;
        if (q > best + 1e-6) best = q, k = i;
      });
      out.push({ p: [...pts.slice(k), ...pts.slice(0, k + 1)], level: relief.level(w) });
      continue;
    }
    let run = [];
    for (let k = 1; k <= n; k++) {
      const i = (from + k) % n;
      if (dry[i]) run.push(pts[i]);
      if (!dry[i] || k === n) {
        if (run.length > 2) out.push({ p: run, level: relief.level(w) });
        run = [];
      }
    }
  }
  return out;
}

// канал по кускам: внутри пруда его русло не рисуем, там вода уже есть
export function canalRuns(water, canal) {
  const out = [];
  for (const c of canal) {
    const Y = relief.level(c), y = (i) => Array.isArray(Y) ? Y[i] : Y;
    let run = { p: [], y: [] };
    const end = () => {
      if (run.p.length > 1) out.push(run);
      run = { p: [], y: [] };
    };
    for (let i = 0; i < c.length; i++) {
      const a = c[Math.max(0, i - 1)], b = c[i], n = i ? Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3) || 1 : 1;
      for (let k = i ? 1 : n; k <= n; k++) {
        const t = k / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const h = i ? y(i - 1) + (y(i) - y(i - 1)) * t : y(0);
        if (k < n && k % 3 && !run.p.length) continue;
        if (water.some((w) => inside(q[0], q[1], w))) {
          if (run.p.length) run.p.push(q), run.y.push(h);
          end();
        } else if (k === n || k % 3 === 0) run.p.push(q), run.y.push(h);
      }
    }
    end();
  }
  return out;
}

// лист камыша: узкие листья и коричневые початки
function sheet() {
  const [c, g] = canvas(256, 256), r = rng(91);
  for (let i = 0; i < 44; i++) {
    const x = r.range(26, 230),
      h = r.range(110, 235),
      l = r.range(-26, 26),
      w = r.range(3.4, 6.4),
      k = r.range(0.55, 1);
    const q = g.createLinearGradient(0, 256, 0, 256 - h);
    q.addColorStop(0, `rgb(${[128, 118, 78].map((v) => v * k | 0)})`);
    q.addColorStop(0.35, `rgb(${[176, 184, 112].map((v) => v * k | 0)})`);
    q.addColorStop(1, `rgb(${[222, 214, 150].map((v) => v * k | 0)})`);
    g.fillStyle = q;
    g.beginPath();
    g.moveTo(x - w / 2, 256);
    g.quadraticCurveTo(x - w / 2 + l * 0.15, 256 - h * 0.6, x + l, 256 - h);
    g.quadraticCurveTo(x + w / 2 + l * 0.15, 256 - h * 0.55, x + w / 2, 256);
    g.fill();
  }
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const x = r.range(40, 216), h = r.range(180, 244), l = r.range(-9, 9);
    g.strokeStyle = '#a59a63';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, 256);
    g.lineTo(x + l, 256 - h);
    g.stroke();
    g.strokeStyle = '#6b4a30';
    g.lineWidth = 5.6;
    g.beginPath();
    g.moveTo(x + l * 0.8, 256 - h * 0.8);
    g.lineTo(x + l * 0.93, 256 - h * 0.93);
    g.stroke();
  }
  return lighter(tex(c, { repeat: false }));
}

// lines: куски берега, busy(x, z): место занято дорогой или дорожкой
export function buildReeds(scene, lines, busy) {
  const up = new THREE.Vector3(0, 1, 0), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const quad = (a) => {
    const s = Math.sin(a) * 0.6, k = Math.cos(a) * 0.6;
    return { p: [V(-k, 0, -s), V(k, 0, s), V(k, 1, s), V(-k, 1, -s)], n: up, c: [0.7, 0.7, 1.08, 1.08] };
  };
  const geo = cards([quad(0.2), quad(1.25), quad(2.3)].slice(0, Q.by(3, 3, 2, 2)));
  const time = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({
    map: sheet(),
    vertexColors: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 1,
  });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uT = time;
    s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nfloat wv = position.y * position.y * (sin(uT * 1.3 + instanceMatrix[3].x * .5 + instanceMatrix[3].z * .4) * .07 + sin(uT * 3.3 + instanceMatrix[3].x * 2.) * .02); transformed.x += wv; transformed.z += wv * .7;',
    );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    );
    matte(s);
  };
  S.on((q, k) => mat.color.set({ winter: '#b8a683', spring: '#b0a678', summer: '#a3ab7c', autumn: '#b89f70' }[k]));
  const cells = new Map(), r = rng(4711), share = Q.by(1, 0.8, 0.55, 0.4);
  const wave = (x, z) =>
    Math.sin(x * 0.083 + z * 0.031) + Math.sin(z * 0.071 - x * 0.045 + 1.7) + Math.sin((x + z) * 0.19) * 0.5;
  for (const { p, level } of lines) {
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], l = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / l, nz = (bx - ax) / l;
      for (let k = 0; k < 9; k++) {
        const t = r(),
          o = r.range(-0.5, 2.9),
          a = r() * 6.28,
          h = r.range(1.1, 2.05),
          w = r.range(0.8, 1.35),
          keep = r();
        const x = ax + (bx - ax) * t + nx * o, z = az + (bz - az) * t + nz * o, m = wave(x, z);
        if (m < 0.25 || keep > share * Math.min(1, (m - 0.1) * 1.4)) continue; // заросли островками
        if (Math.max(Math.abs(x), Math.abs(z)) < 306 || relief.at(x, z) > level + 0.4 || busy(x, z)) continue;
        const key = Math.floor(x / 70) + ',' + Math.floor(z / 70), H = h * (o < 0 ? 0.75 : 1);
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(new THREE.Matrix4().makeRotationY(a).scale(V(w, H, w)).setPosition(x, -0.06, z));
      }
    }
  }
  const all = [];
  for (const L of cells.values()) {
    const im = new THREE.InstancedMesh(geo, mat, L.length);
    L.forEach((m, i) => im.setMatrixAt(i, m));
    im.computeBoundingSphere();
    const { center: c, radius } = im.boundingSphere;
    im.frustumCulled = false; // высота прибавляется в шейдере, поэтому видимость считаем сами
    im.receiveShadow = true;
    im.matrixAutoUpdate = false;
    im.visible = false;
    scene.add(im);
    all.push({ im, x: c.x, z: c.z, r: radius });
  }
  const far = Q.by(230, 200, 140, 100), dir = new THREE.Vector3();
  return {
    count: all.reduce((s, q) => s + q.im.count, 0),
    update(cam, t) {
      time.value = t;
      cam.getWorldDirection(dir);
      const l = Math.hypot(dir.x, dir.z) || 1, { x, z } = cam.position;
      for (const q of all) {
        const dx = q.x - x, dz = q.z - z;
        q.im.visible = dx * dx + dz * dz < (far + q.r) ** 2 &&
          (Math.abs(dir.y) > 0.6 || (dx * dir.x + dz * dir.z) / l > -q.r - 4);
      }
    },
  };
}
