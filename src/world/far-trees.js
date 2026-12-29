import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { canvas, rng, tex } from '../core/utils.js';

// Дальний лес. Настоящие деревья рисуются до SEE метров, а холмы видно вдвое дальше. Там каждое дерево
// один плоский силуэт лицом к камере: два треугольника. Место, где кончаются одни и начинаются другие, общее (uC).
const COL = { pine: 0, spruce: 1, birch: 2, linden: 3, maple: 3, apple: 3 },
  WIDE = [0.46, 0.44, 0.46, 0.86],
  CHUNK = 240,
  FAR = 640,
  W = 128;

// в картинке не цвет, а что это: красный яркость, зелёный листва или хвоя, синий снег
function sprites() {
  const [c, g] = canvas(W * 4, W * 2), r = rng(77);
  const dot = (x, y, a, b, l, leaf, snow = 0) => {
    g.fillStyle = `rgb(${l * 255 | 0},${leaf * 255 | 0},${snow * 255 | 0})`;
    g.beginPath();
    g.ellipse(x, y, a, b, r.range(-0.5, 0.5), 0, 7);
    g.fill();
  };
  const stem = (x, y0, x1, y1, w, l) => {
    g.strokeStyle = `rgb(${l * 255 | 0},0,0)`;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y0);
    g.lineTo(x1, y1);
    g.stroke();
  };
  for (const row of [0, 1]) {
    const cell = (k, f) => {
      g.save();
      g.beginPath();
      g.rect(k * W + 2, row * W, W - 4, W);
      g.clip();
      g.translate(k * W + W / 2, row * W);
      f();
      g.restore();
    };
    cell(0, () => { // сосна: голый ствол, шапка лапами
      stem(0, W, 3, 14, 5, 0.75);
      for (let i = 0; i < 46; i++) {
        const t = Math.pow(r(), 0.8),
          y = 8 + t * 62,
          w = 14 + 34 * Math.sin(Math.min(1, t * 1.25) * 2.4),
          x = r.range(-w, w);
        dot(x, y, r.range(8, 15), r.range(3.5, 6), 0.3 + 0.5 * r(), 1, r() < 0.3 ? 0.7 : 0);
      }
    });
    cell(1, () => { // ель: ярусы
      stem(0, W, 0, 6, 4, 0.4);
      for (let i = 0; i < 17; i++) {
        const y = 5 + i * 6.6, w = 4 + i * 3.25;
        for (let j = 0; j < 7; j++) {
          dot(r.range(-w, w), y + r.range(0, 6), w * 0.32 + 2, 4, 0.25 + 0.5 * r(), 1, r() < 0.3 ? 0.8 : 0);
        }
      }
    });
    for (const k of [2, 3]) {
      cell(k, () => {
        stem(0, W, 0, 22, k === 2 ? 4.5 : 6, k === 2 ? 1 : 0.5);
        const at = () => { // точка внутри кроны
          for (;;) {
            const x = r.range(-1, 1), y = r.range(-1, 1);
            if (x * x + y * y < 1) return [x * (k === 2 ? 44 : 57), (k === 2 ? 56 : 48) + y * (k === 2 ? 52 : 45)];
          }
        };
        if (row) {
          // голая крона: сучья веером от ствола и отдельные пучки прутьев, между ними просвечивает небо
          for (let i = 0; i < 26; i++) {
            const [x, y] = at(), y0 = Math.min(92, y + 14 + Math.abs(x) * 0.6);
            stem(x * 0.12, y0, x * 0.9, y, r.range(1.2, 2.4), 0.3 + 0.4 * r());
          }
          for (let i = 0; i < 230; i++) {
            const [x, y] = at(), l = r.range(5, 11), up = k === 2 ? 0.7 : -0.9;
            stem(x, y, x + r.range(-0.7, 0.7) * l, y + up * l, r.range(0.8, 1.5), 0.3 + 0.4 * r());
          }
        } else {
          for (let i = 0; i < 120; i++) {
            const [x, y] = at();
            dot(x, y, r.range(6, 11), r.range(5, 9), Math.min(1, 0.95 - y / 170 + 0.25 * r()), 1);
          }
        }
      });
    }
  }
  const t = tex(c, false);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export function makeFarTrees(scene) {
  const cells = new Map(), parts = [], uC = { value: new THREE.Vector4(0, 0, 270, FAR) };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, alphaTest: 0.42, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uC, tS: { value: sprites() }, uL: S.leaf, uWn: S.win, uA: S.a, uB: S.b, uFl: S.fall });
    s.vertexShader = 'attribute vec4 aT; uniform vec4 uC; varying vec2 vQ; varying float vK, vR;\n' +
      s.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `vec2 eye = cameraPosition.xz - aT.xy; float far = length(eye); eye /= max(far, .1);
          vec3 objectNormal = normalize(vec3(eye.x, 1.1, eye.y));`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec2 dc = aT.xy - uC.xy; float dd = dot(dc, dc), on = step(uC.z * uC.z, dd) * step(dd, uC.w * uC.w);
          vK = floor(aT.w); vR = fract(aT.w); vQ = vec2((position.x + .5) * (vR < .5 ? 1. : -1.) + (vR < .5 ? 0. : 1.), position.y);
          float wd = vK < .5 ? ${WIDE[0]} : vK < 1.5 ? ${WIDE[1]} : vK < 2.5 ? ${WIDE[2]} : ${WIDE[3]};
          vec3 transformed = vec3(aT.x, 0., aT.y) + vec3(eye.y, 0., -eye.x) * position.x * wd * aT.z * on;
          transformed.y = position.y * aT.z * on;`,
        );
    s.fragmentShader =
      'uniform sampler2D tS; uniform float uL, uWn, uFl; uniform vec3 uA, uB; varying vec2 vQ; varying float vK, vR;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `vec2 q = vec2((vK + clamp(vQ.x, .02, .98)) * .25, (clamp(vQ.y, .005, .99) + (uL > .3 ? 1. : 0.)) * .5);
          vec4 sp = texture2D(tS, q); sp.rgb /= max(sp.a, .05); // край без тёмной каёмки
          vec2 mq = fwidth(q) * vec2(512., 256.);
          diffuseColor.a = sp.a * (1. + max(0., log2(max(max(mq.x, mq.y), 1.))) * (sp.g > .5 ? .35 : .12));
          vec3 leaf = vK < 1.5 ? vec3(.016, .028, .016) * (vK < .5 ? 1.25 : 1.) * (.5 + sp.r * 1.2) : mix(uA, uB, pow(fract(vR * 7.), 1. + 2. * uFl)) * mix(.42, .30, uFl) * (.45 + sp.r * .75);
          vec3 bark = vK < .5 ? vec3(.13, .06, .035) : vK > 1.5 && vK < 2.5 ? mix(vec3(.020, .016, .015), vec3(.22), step(.85, sp.r)) : vec3(.016, .013, .012);
          vec3 cc = mix(bark, leaf, sp.g); diffuseColor.rgb = mix(cc, vec3(.42, .44, .46), sp.b * uWn * .28) * (.85 + .3 * fract(vR * 13.));`,
        )
        .replace(
          '#include <normal_fragment_begin>',
          'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
        );
  };
  mat.customProgramCacheKey = () => 'fartrees';
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  return {
    add(x, z, kind, h, rnd) {
      const k = COL[kind];
      if (k === undefined) return;
      const c = Math.floor(x / CHUNK) * 4096 + Math.floor(z / CHUNK);
      (cells.get(c) || cells.set(c, []).get(c)).push(x, z, h, k + Math.min(0.999, Math.max(0, rnd)));
    },
    build() {
      for (const L of cells.values()) {
        const g = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedBufferAttribute(new Float32Array(L), 4);
        g.index = quad.index;
        g.setAttribute('position', quad.attributes.position);
        g.setAttribute('normal', quad.attributes.normal);
        g.setAttribute('aT', a);
        g.instanceCount = L.length / 4;
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (let i = 0; i < L.length; i += 4) {
          x0 = Math.min(x0, L[i]);
          x1 = Math.max(x1, L[i]);
          z0 = Math.min(z0, L[i + 1]);
          z1 = Math.max(z1, L[i + 1]);
        }
        const x = (x0 + x1) / 2, z = (z0 + z1) / 2, rad = Math.hypot(x1 - x0, z1 - z0) / 2;
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, 8, z), rad + 14);
        a.onUpload(function () {
          this.array = new Float32Array(0);
        });
        const o = new THREE.Mesh(g, mat);
        o.matrixAutoUpdate = false;
        o.visible = false;
        scene.add(o);
        parts.push({ o, x, z, r: rad });
      }
      cells.clear();
    },
    // near: где кончились настоящие деревья
    update(x, z, near) {
      uC.value.set(x, z, near, FAR);
      for (const q of parts) {
        const d = Math.hypot(q.x - x, q.z - z);
        q.o.visible = d - q.r < FAR && d + q.r > near;
      }
    },
  };
}
