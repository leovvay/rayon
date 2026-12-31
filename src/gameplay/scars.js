import * as THREE from 'three';
import { canvas, rng, tex } from '../core/utils.js';
import { rigid } from '../world/terrain.js';

// Следы: дыры от пуль, зарубки от мачете, копоть от взрыва. На стенах и земле все в одной сетке,
// на каждой машине своя маленькая: едет вместе с ней и пропадает, когда машину починили.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Z = V(0, 0, 1);
// клетки картинки 2×2
export const HOLE = 0;
export const STEEL = 1;
export const SLASH = 2;
export const SOOT = 3;

function atlas() {
  const C = 128, r = rng(5231), [c, g] = canvas(C * 2);
  const cell = (i, f) => {
    g.save();
    g.beginPath();
    g.rect((i % 2) * C + 1, (i >> 1) * C + 1, C - 2, C - 2);
    g.clip();
    g.translate((i % 2) * C + C / 2, (i >> 1) * C + C / 2);
    f();
    g.restore();
  };
  const rag = (R, k, n = 26) => {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832, l = R * (1 + (r() - 0.5) * k);
      g.lineTo(Math.cos(a) * l, Math.sin(a) * l);
    }
    g.closePath();
  };
  cell(HOLE, () => { // скол штукатурки, трещины, чёрная дыра
    g.fillStyle = 'rgba(214,206,192,.85)';
    rag(38, 0.6);
    g.fill();
    g.fillStyle = 'rgba(120,112,102,.9)';
    rag(27, 0.6);
    g.fill();
    g.strokeStyle = 'rgba(40,36,32,.75)';
    for (let i = 0; i < 9; i++) {
      let a = r() * 6.28, x = Math.cos(a) * 16, y = Math.sin(a) * 16;
      g.lineWidth = r.range(0.8, 2);
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        a += r.range(-0.5, 0.5);
        g.lineTo(x += Math.cos(a) * r.range(4, 11), y += Math.sin(a) * r.range(4, 11));
      }
      g.stroke();
    }
    g.fillStyle = 'rgba(14,12,11,.97)';
    rag(15, 0.35);
    g.fill();
  });
  cell(STEEL, () => { // железо: содрана краска, вмятый край, дыра
    g.fillStyle = 'rgba(30,30,32,.35)';
    rag(34, 0.2);
    g.fill();
    g.fillStyle = 'rgba(206,210,214,.95)';
    rag(24, 0.5);
    g.fill();
    g.fillStyle = 'rgba(92,96,100,.95)';
    rag(17, 0.3);
    g.fill();
    g.fillStyle = 'rgba(6,6,7,1)';
    rag(12.5, 0.2);
    g.fill();
  });
  cell(SLASH, () => { // длинная зарубка наискось клетки
    for (const [w, col] of [[9, 'rgba(206,200,190,.8)'], [4.5, 'rgba(24,20,18,.96)']]) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(-60, 2);
      g.quadraticCurveTo(-8, -w * 1.1, 60, -1);
      g.quadraticCurveTo(4, w * 0.9, -60, 2);
      g.fill();
    }
  });
  cell(SOOT, () => {
    for (let i = 0; i < 150; i++) {
      const a = r() * 6.28, l = r() ** 0.7 * 46, x = Math.cos(a) * l, y = Math.sin(a) * l, R = r.range(6, 17);
      const f = g.createRadialGradient(x, y, 0, x, y, R);
      f.addColorStop(0, `rgba(12,10,9,${0.2 * (1.15 - l / 52)})`);
      f.addColorStop(1, 'rgba(12,10,9,0)');
      g.fillStyle = f;
      g.fillRect(x - R, y - R, R * 2, R * 2);
    }
    g.strokeStyle = 'rgba(10,8,7,.2)';
    for (let i = 0; i < 30; i++) {
      const a = r() * 6.28, l = r.range(34, 61);
      g.lineWidth = r.range(1, 4);
      g.beginPath();
      g.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
      g.lineTo(Math.cos(a) * l, Math.sin(a) * l);
      g.stroke();
    }
  });
  return tex(c, { repeat: false });
}

export function makeScars({ scene, autos, lite }) {
  const r = rng(77),
    N = lite ? 110 : 420,
    CN = lite ? 14 : 40, // на одну машину
    mat = new THREE.MeshStandardMaterial({
      map: atlas(),
      roughness: 0.85,
      metalness: 0,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float aK;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n vMapUv = (uv + vec2(mod(aK, 2.), 1. - floor(aK * .5))) * .5;',
      );
  };
  mat.customProgramCacheKey = () => 'scars';
  const plane = new THREE.PlaneGeometry(1, 1);
  const pack = (n) => {
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, plane.attributes[k]);
    g.setIndex(plane.index);
    g.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    const im = new THREE.InstancedMesh(g, mat, n);
    im.count = 0;
    im.frustumCulled = false;
    im.userData.live = im.userData.air = im.userData.skin = true;
    im.renderOrder = 2;
    im.raycast = () => {};
    return { im, n: 0, N: n };
  };
  const put = (p, m, k) => {
    const i = p.n++ % p.N, a = p.im.geometry.attributes.aK;
    p.im.setMatrixAt(i, m);
    a.array[i] = k;
    a.needsUpdate = p.im.instanceMatrix.needsUpdate = true;
    p.im.count = Math.min(p.N, p.n);
  };
  const all = pack(N),
    cars = new WeakMap(),
    o = rigid(new THREE.Object3D()),
    free = new THREE.Object3D(),
    roll = new THREE.Quaternion(),
    ray = new THREE.Raycaster(),
    inv = new THREE.Matrix4(),
    a0 = V(),
    n0 = V();
  scene.add(all.im);
  const pose = (q, at, n, w, h, spin) => {
    q.position.copy(at).addScaledVector(n, 0.005 + (all.n % 7) * 0.0006);
    q.quaternion.setFromUnitVectors(Z, n).multiply(roll.setFromAxisAngle(Z, spin));
    q.scale.set(w, h, 1);
    q.updateMatrix();
    return q.matrix;
  };
  const shown = (q, top) => {
    for (; q && q !== top; q = q.parent) if (!q.visible) return false;
    return true;
  };
  let last = -1e3;
  return {
    stat: () => ({ world: all.n }),
    // at, n: точка и нормаль; size в метрах
    mark(k, at, n, size, spin = r() * 6.28) {
      put(all, pose(o, at, n, size, k === SLASH ? size * 0.7 : size, spin), k);
    },
    // стены в этом месте больше нет: следы убираем вместе с ней
    wipe(test) {
      const A = all.im.instanceMatrix.array;
      let hit = false;
      for (let i = 0; i < all.im.count; i++) {
        if (!A[i * 16 + 15] || !test({ x: A[i * 16 + 12], y: A[i * 16 + 13], z: A[i * 16 + 14] })) continue;
        A.fill(0, i * 16, i * 16 + 16);
        hit = true;
      }
      if (hit) all.im.instanceMatrix.needsUpdate = true;
    },
    // на кузов: точное место ищет луч по самой машине
    car(q, k, at, dir, size, spin = r() * 6.28) {
      const root = q.live?.root, now = performance.now();
      if (!root || now - last < (lite ? 160 : 30)) return false;
      last = now;
      n0.copy(dir).normalize();
      ray.set(a0.copy(at).addScaledVector(n0, -0.5), n0);
      ray.far = 1.6;
      const L = [];
      root.traverseVisible((e) => {
        if (
          e.isMesh && !e.userData.skin && !e.material.transparent && e.geometry.attributes.position?.array &&
          e.geometry.index?.array !== null
        ) ray.intersectObject(e, false, L);
      });
      const h = L.sort((a, b) => a.distance - b.distance).find((e) => e.face && shown(e.object, root));
      if (!h) return false;
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      if (n.dot(n0) > 0) n.negate();
      let p = cars.get(root);
      if (!p) {
        cars.set(root, p = pack(CN));
        root.add(p.im);
      }
      inv.copy(root.matrixWorld).invert();
      const at1 = h.point.clone().applyMatrix4(inv), n1 = n.transformDirection(inv);
      put(p, pose(free, at1, n1, size, k === SLASH ? size * 0.7 : size, spin), k);
      p.im.updateMatrixWorld(true);
      return true;
    },
    // взрыв: копоть на стенах вокруг
    blast(c, R, cast) {
      const M = lite ? 5 : 10;
      for (let i = 0; i < M; i++) {
        const a = (i / M) * 6.283 + r() * 0.4, d = V(Math.cos(a), r.range(-0.1, 0.35), Math.sin(a)).normalize();
        const from = V(c.x, c.y + 0.6, c.z), h = cast(from, d, R * 0.6, { folk: false, cars: false, power: 0 });
        if (h.kind !== 'wall') continue;
        const k = 1 - h.t / (R * 0.6);
        this.mark(SOOT, h.at, h.n, (1 + 1.5 * k) * r.range(0.8, 1.15));
        for (let j = 0; j < (lite ? 1 : 3) && k > 0.25; j++) { // осколки
          const e = d.clone().add(V(r.range(-0.3, 0.3), r.range(-0.25, 0.3), r.range(-0.3, 0.3))).normalize(),
            q = cast(from, e, R * 0.6, { folk: false, cars: false, power: 0 });
          if (q.kind === 'wall') this.mark(HOLE, q.at, q.n, r.range(0.09, 0.2));
        }
      }
    },
  };
}
