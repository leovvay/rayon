// Тени людей и зверей. Карта теней двора неподвижна, поэтому каждому идущему кладём на землю готовый силуэт,
// вытянутый от солнца. Все силуэты рисуются одним вызовом. Где уже лежит тень дома или дерева, силуэта нет:
// материал сам читает карту теней. Мягкое пятно у ног остаётся всегда.
import * as THREE from 'three';
import { canvas, tex } from '../core/utils.js';

const MAX = 72, H = 1.76;

function atlas() {
  const [c, g] = canvas(256, 256), [c1, g1] = canvas(256, 256);
  // слева человек: ноги внизу картинки, голова вверху. Справа зверь или лежащий: просто мягкое пятно
  g.fillStyle = '#f00';
  g.filter = 'blur(2.5px)';
  const part = (x, y, w, h, r = 6) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  };
  part(47, 138, 14, 104);
  part(67, 138, 14, 104);
  part(43, 58, 42, 90, 12);
  part(33, 64, 12, 80);
  part(83, 64, 12, 80);
  g.beginPath();
  g.ellipse(64, 40, 12, 17, 0, 0, 7);
  g.fill();
  g.filter = 'none';
  const spot = (x, y, rx, ry, col) => {
    g1.save();
    g1.translate(x, y);
    g1.scale(rx, ry);
    const q = g1.createRadialGradient(0, 0, 0, 0, 0, 1);
    q.addColorStop(0, col);
    q.addColorStop(0.45, col.replace('1)', '.6)'));
    q.addColorStop(1, col.replace('1)', '0)'));
    g1.fillStyle = q;
    g1.fillRect(-1, -1, 2, 2);
    g1.restore();
  };
  spot(64, 236, 34, 19, 'rgba(0,255,0,1)');
  spot(192, 128, 60, 120, 'rgba(0,255,0,1)');
  g.globalCompositeOperation = 'lighter';
  g.drawImage(c1, 0, 0);
  const t = tex(c, { repeat: false });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export function makeFeetShade({ scene, sun, list }) {
  const g = new THREE.PlaneGeometry(1, 1, 1, 5).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  // ноги у начала полоски, голова на дальнем конце
  const uv = g.attributes.uv, P = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, P.getX(i) + 0.5, P.getZ(i));
  const kind = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aKind', kind);
  const uK = { value: 0.5 }, map = { value: atlas() };
  const mat = new THREE.ShadowMaterial({ transparent: true, depthWrite: false });
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -5;
  mat.polygonOffsetUnits = -5;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uK = uK;
    s.uniforms.tFeet = map;
    s.vertexShader = 'attribute float aKind; varying vec2 vF;\n' + s.vertexShader.replace(
      '#include <project_vertex>',
      `vF = vec2((uv.x + aKind) * .5, uv.y);
      vec4 mvPosition = relV(modelMatrix * instanceMatrix * vec4(transformed, 1.));
      gl_Position = projectionMatrix * mvPosition;`,
    );
    s.fragmentShader = 'uniform float uK; uniform sampler2D tFeet; varying vec2 vF;\n' + s.fragmentShader.replace(
      /gl_FragColor = vec4\([^;]*;/,
      'vec4 ft = texture2D(tFeet, vF); gl_FragColor = vec4(vec3(0.), max(ft.g * .42, ft.r * uK * getShadowMask()));',
    );
  };
  mat.customProgramCacheKey = () => 'feet';
  const im = new THREE.InstancedMesh(g, mat, MAX);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  im.receiveShadow = true;
  im.userData.live = true;
  im.matrixAutoUpdate = false;
  im.count = 0;
  im.renderOrder = 1;
  scene.add(im);
  const dir = sun.position.clone().sub(sun.target.position), flat = Math.hypot(dir.x, dir.z);
  const dx = -dir.x / flat, dz = -dir.z / flat, long = flat / dir.y, m = new THREE.Matrix4();
  // полоска от точки x, z в сторону ax, az
  const lay = (x, y, z, ax, az, w, l, k) => {
    if (im.count >= MAX) return;
    m.set(az * w, 0, ax * l, x, 0, 1, 0, y + 0.03, -ax * w, 0, az * l, z, 0, 0, 0, 1);
    m.toArray(im.instanceMatrix.array, im.count * 16);
    kind.array[im.count++] = k;
  };
  return {
    im,
    // light, sky: сила солнца и неба сейчас; чем пасмурнее, тем бледнее тень
    update(light, sky, eye) {
      const a = light * 0.25, b = sky * 0.8;
      uK.value = 0.9 * a / (a + b + 1e-4);
      im.count = 0;
      for (const q of list()) {
        const p = q.at;
        if ((p.x - eye.x) ** 2 + (p.z - eye.z) ** 2 > 60 * 60) continue;
        if (q.flat) { // зверь или лежащий: пятно вдоль тела
          const s = Math.sin(q.a), c = Math.cos(q.a);
          lay(p.x - s * q.l / 2, p.y, p.z - c * q.l / 2, s, c, q.w, q.l, 1);
        } else {
          const h = H * (q.h || 1), l = h * long * 1.08;
          lay(p.x - dx * l * 0.07, p.y, p.z - dz * l * 0.07, dx, dz, h * 0.5, l, 0);
        }
      }
      im.visible = im.count > 0;
      for (const A of [im.instanceMatrix, kind]) {
        A.clearUpdateRanges();
        A.addUpdateRange(0, im.count * A.itemSize);
        A.needsUpdate = true;
      }
    },
  };
}
