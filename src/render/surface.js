import * as THREE from 'three';
import { relief } from '../world/terrain.js';

// Что за поверхность под прицелом. Видеокарта рисует крошечный кадр вокруг луча и отдаёт расстояния,
// поэтому годится всё, что видно глазом: урна, лавка, столб, вывеска, прутья забора. Коробки столкновений не нужны.
const N = 16, FAR = 8, SOFT = /^(grass|fern|berry|mush)$/;

// стекло: прозрачное, без картинки. На нём тоже рисуют
const pane = (m) =>
  m.transparent && !m.isShaderMaterial && !m.map && m.opacity > 0.05 && m.opacity < 0.7 &&
  m.blending === THREE.NormalBlending;

export function makeSurface({ R, scene, skip, keep }) {
  const rt = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),
    cam = new THREE.PerspectiveCamera(10, 1, 0.05, FAR),
    buf = new Uint8Array(N * N * 4),
    clear = new THREE.Color(),
    mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      vertexShader: `varying float vFar;
void main() {
#include <begin_vertex>
#include <project_vertex>
  vFar = -mvPosition.z;
}`,
      fragmentShader: `varying float vFar;
void main() {
  float k = clamp(vFar / ${FAR}., 0., .99999) * 255.;
  float a = floor(k); k = (k - a) * 255.;
  float b = floor(k); k = (k - b) * 255.;
  gl_FragColor = vec4(a / 255., b / 255., floor(k + .5) / 255., 1.);
}`,
    });
  // прячем то, чего рука не нащупает (трава, листья, дым, стёкла), и всё, что ходит и ездит: их ищут отдельно
  let hidden = [], old = -1e9;
  const list = () => {
    hidden = [];
    const cars = new Set(keep());
    const walk = (o) => {
      if (!o.visible) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (
        (o.userData.live && !o.isInstancedMesh && !cars.has(o)) || o.userData.air || SOFT.test(o.name) ||
        (Object.hasOwn(o, 'updateMatrix') && !cars.has(o)) || skip().includes(o) ||
        o.isSprite || o.isPoints || o.isLine ||
        (m && !pane(m) && (m.alphaTest > 0 || !m.depthWrite || !m.colorWrite || m.wireframe))
      ) {
        hidden.push(o);
        return;
      }
      for (const c of o.children) walk(c);
    };
    for (const o of scene.children) walk(o);
  };
  const to = new THREE.Vector3();
  let busy = false, bad = 0, warmed = false;
  return {
    get busy() {
      return busy || bad > 3;
    },
    get dead() {
      return bad > 3;
    },
    // собрать шейдер заранее и в сторонке, чтобы первый пшик не дёрнул картинку
    warm() {
      if (warmed) return;
      warmed = true;
      const box = new THREE.BoxGeometry(), s = new THREE.Scene();
      const a = new THREE.InstancedMesh(box, mat, 1), b = new THREE.InstancedMesh(box, mat, 1);
      b.setColorAt(0, new THREE.Color());
      s.add(new THREE.Mesh(box, mat), a, b);
      const was = R.getRenderTarget();
      R.setRenderTarget(rt);
      R.compileAsync(s, cam).catch(() => {});
      R.setRenderTarget(was);
    },
    // Кадр рисуется сразу, ответ приходит через кадр-два: видеокарту не ждём.
    // half: сколько метров вокруг точки захватить на расстоянии near
    // brush: радиус пятна, в нём ищем прутья, которые ближе всего остального
    async look(eye, dir, half, near, brush = 0) {
      busy = true;
      const now = performance.now();
      if (now - old > 700) {
        old = now;
        list();
      }
      cam.position.copy(eye);
      cam.up.set(0, Math.abs(dir.y) > 0.95 ? 0 : 1, Math.abs(dir.y) > 0.95 ? 1 : 0);
      cam.lookAt(to.copy(eye).add(dir));
      const k = half / near;
      cam.fov = 2 * Math.atan(k) * 180 / Math.PI;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
      const job = {
        eye: eye.clone(),
        dir: dir.clone(),
        x: new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0),
        y: new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1),
        k,
        e0: relief.at(eye.x, eye.z),
        brush,
      };
      const was = hidden.filter((o) => o.visible),
        target = R.getRenderTarget(),
        alpha = R.getClearAlpha(),
        auto = scene.matrixWorldAutoUpdate,
        bg = scene.background,
        over = scene.overrideMaterial,
        sm = R.shadowMap.needsUpdate,
        sa = R.shadowMap.autoUpdate,
        e1 = relief.e0;
      R.getClearColor(clear);
      for (const o of was) o.visible = false;
      try {
        scene.matrixWorldAutoUpdate = false;
        scene.background = null;
        scene.overrideMaterial = mat;
        R.shadowMap.autoUpdate = R.shadowMap.needsUpdate = false;
        relief.e0 = job.e0;
        R.setRenderTarget(rt);
        R.setClearColor(0, 0);
        R.clear();
        R.render(scene, cam);
      } finally {
        for (const o of was) o.visible = true;
        scene.matrixWorldAutoUpdate = auto;
        scene.background = bg;
        scene.overrideMaterial = over;
        R.shadowMap.needsUpdate = sm;
        R.shadowMap.autoUpdate = sa;
        relief.e0 = e1;
        R.setRenderTarget(target);
        R.setClearColor(clear, alpha);
      }
      try {
        await R.readRenderTargetPixelsAsync(rt, 0, 0, N, N, buf);
        return read(job);
      } catch {
        bad++; // видеокарта не отдаёт пиксели: дальше красим по коробкам, как раньше
        return undefined;
      } finally {
        busy = false;
      }
    },
  };
  // точка мира для клетки кадра; высоту земли вычитаем так же, как для пули
  function spot(q, i, j) {
    if (i < 0 || j < 0 || i >= N || j >= N) return null;
    const p = (j * N + i) * 4;
    if (!buf[p + 3] || !buf[p] && !buf[p + 1]) return null;
    const z = (buf[p] + buf[p + 1] / 255 + buf[p + 2] / 65025) / 255 * FAR,
      v = q.dir.clone().addScaledVector(q.x, ((i + 0.5) / N * 2 - 1) * q.k)
        .addScaledVector(q.y, ((j + 0.5) / N * 2 - 1) * q.k).multiplyScalar(z).add(q.eye);
    v.y -= relief.at(v.x, v.z) - q.e0;
    v.z0 = z;
    return v;
  }
  function read(q) {
    const c = N >> 1, P = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) P.push(spot(q, i, j));
    const at = (i, j) => (i < 0 || j < 0 || i >= N || j >= N ? null : P[j * N + i]);
    // тонкий прут мог пройти мимо самой середины: берём ближайшую к ней занятую клетку
    let best = null;
    for (let j = c - 2; j < c + 2; j++) {
      for (let i = c - 2; i < c + 2; i++) {
        const v = at(i, j), d = Math.hypot(i + 0.5 - c, j + 0.5 - c);
        if (v && (!best || d < best.d - 0.01 || (d < best.d + 0.01 && v.z0 < best.v.z0))) best = { v, d, i, j };
      }
    }
    // прут или столбик сбоку от середины, а за ним далеко: струя его всё равно заденет
    const lim = q.brush * 0.8;
    let bar = null;
    for (let j = 0; lim && j < N; j++) {
      for (let i = 0; i < N; i++) {
        const v = at(i, j);
        if (!v || (best && v.z0 > best.v.z0 - 0.3)) continue;
        const d = Math.hypot(i + 0.5 - c, j + 0.5 - c);
        if (d * 2 * v.z0 * q.k / N < lim && (!bar || d < bar.d)) bar = { v, d, i, j };
      }
    }
    best = bar || best;
    if (!best) return null;
    const { v, i, j } = best;
    // наклон: с той стороны, где поверхность не обрывается
    const side = (a, b) => {
      const A = a && a.clone().sub(v), B = b && v.clone().sub(b);
      if (!A) return B;
      return B && Math.abs(b.z0 - v.z0) < Math.abs(a.z0 - v.z0) ? B : A;
    };
    const dx = side(at(i + 1, j), at(i - 1, j)), dy = side(at(i, j + 1), at(i, j - 1));
    let n = null;
    if (dx && dy && Math.max(dx.length(), dy.length()) < v.z0 * q.k * 1.4 + 0.004) n = dx.cross(dy).normalize();
    if (!n || !Number.isFinite(n.x) || n.lengthSq() < 0.5) n = q.dir.clone().negate();
    if (n.dot(q.dir) > 0) n.negate();
    return { at: v, n, dir: q.dir, t: v.z0, px: 2 * v.z0 * q.k / N, P };
  }
}

// Докуда от точки тянется та же поверхность вдоль ax и ay (не дальше R): узкий столб не должен отращивать крылья
export function extent({ at, n, P, px }, ax, ay, R) {
  const step = R / 6, out = [0, 0, 0, 0];
  [[ax, 1], [ax, -1], [ay, 1], [ay, -1]].forEach(([a, s], k) => {
    let reach = 0;
    for (let d = step; d <= R + 1e-6; d += step) {
      const x = at.x + a.x * s * d, y = at.y + a.y * s * d, z = at.z + a.z * s * d;
      let near = 1e9;
      for (const p of P) {
        if (!p) continue;
        const u = p.x - x, v = p.y - y, w = p.z - z, h = u * n.x + v * n.y + w * n.z;
        if (Math.abs(h) > 0.012 + d * 0.16) continue;
        near = Math.min(near, u * u + v * v + w * w - h * h);
      }
      if (near > Math.max(step * 0.95, px * 0.85) ** 2) break;
      reach = d;
    }
    out[k] = Math.max(reach, Math.min(R, 0.006));
  });
  return out;
}
