import * as THREE from 'three';
import { Q } from '../core/quality.js';
import { S } from '../core/seasons.js';
import { matte } from '../render/matte.js';

// Вид спереди и сбоку для каждой разновидности. У лиственных дополнительно две проекции без листьев.
// Цвет листвы, свет и снег меняются в игре, в атласе только исходный рисунок и плотность кроны.
// На нижней ступени меньше разновидностей. Оставляем им всю высоту атласа.
const GRID = 8, ROWS = Q.low ? 4 : GRID, TILES = GRID * ROWS;

export function bakeTrees(R, scene, kinds, mats, leaves, bags, limit, hi) {
  const stage = new THREE.Scene(), bounds = new THREE.Box3();
  let next = 0, cap = 0;
  const frame = (type, layers) => {
    const box = new THREE.Box3();
    for (const [geo] of layers) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      box.union(geo.boundingBox);
    }
    const { min, max } = box, radius = Math.max(-min.x, -min.z, max.x, max.z);
    const w = 2.18 * radius, h = (max.y - min.y) * 1.09, y = min.y - h * .04;
    const rect = new THREE.Vector4(w, h, y, next);
    bounds.expandByPoint(new THREE.Vector3(-w / 2, y, -w / 2));
    bounds.expandByPoint(new THREE.Vector3(w / 2, y + h, w / 2));
    for (const [geo, layer, map, tint] of layers) {
      const o = new THREE.InstancedMesh(geo, stamp(rect, type, layer, map, tint), 2);
      o.frustumCulled = false;
      stage.add(o);
    }
    next += 2;
    return new Float32Array([w, h, y, rect.w + type * TILES]);
  };
  for (const [name, variants] of Object.entries(kinds)) {
    if (name === 'bush' || name === 'thuja') continue;
    const [bark, wood, crown] = mats[name];
    variants.forEach((K, i) => {
      const trunk = [K.stub || K.trunk, 0, bark.map, bark.color];
      let leafy, bare;
      if (K.twig) {
        const yellow = name === 'linden' || name === 'birch';
        leafy = frame(yellow ? 1 : 2, [trunk, [K.lush2, 1, leaves]]);
        bare = frame(0, [trunk, [K.bough, 2, null, wood.color], [K.far2, 3, crown.map]]);
      } else {
        leafy = bare = frame(K.low2 ? 3 : 4, [trunk, [K.low2 || K.far, 4, crown.map]]);
      }
      bags[name + i].card = { leafy, bare };
      cap += limit;
    });
  }
  const size = GRID * Q.by(128, 96, 80, 64);
  const target = new THREE.WebGLRenderTarget(size, size, {
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const prev = R.getRenderTarget(), color = R.getClearColor(new THREE.Color()), alpha = R.getClearAlpha();
  const shadows = R.shadowMap.needsUpdate;
  try {
    R.shadowMap.needsUpdate = false;
    R.setRenderTarget(target);
    R.setClearColor(0, 0);
    R.render(stage, new THREE.Camera());
  } finally {
    R.setRenderTarget(prev);
    R.setClearColor(color, alpha);
    R.shadowMap.needsUpdate = shadows;
    for (const o of stage.children) {
      o.material.dispose();
      o.dispose(); // только временные экземпляры, сетки общие с живыми деревьями
    }
  }

  const geo = new THREE.PlaneGeometry(1, 1);
  geo.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
  const card = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aCard', card);
  const im = new THREE.InstancedMesh(geo, treeMaterial(target.texture), cap);
  im.name = 'tree:impostors';
  im.count = 0;
  im.frustumCulled = false;
  im.userData.live = true;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(im);
  return { im, card, buffers: [im.instanceMatrix, card], n: 0, lo: Q.by(124, 86, 68, 49), hi, cap };
}

// Обе проекции рисуем за один вызов на слой, сразу в нужные ячейки атласа, без чтения с видеокарты.
// У лиственных красный канал хранит древесину, зелёный — яркость листьев, синий — вариацию оттенка.
// У хвойных RGB хранит исходную хвою, включая синие пометки снега на ели.
function stamp(rect, type, layer, map, tint = null) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexColors: true,
    uniforms: {
      uRect: { value: rect },
      uType: { value: type },
      uLayer: { value: layer },
      tTree: { value: map },
      uTint: { value: tint || new THREE.Color(1, 1, 1) },
    },
    vertexShader: `
      uniform vec4 uRect;
      varying vec2 vUV;
      varying vec3 vLocal;
      varying float vLight;
      void main() {
        vec2 face = gl_InstanceID == 0 ? position.xz : vec2(position.z, -position.x);
        float tile = uRect.w + float(gl_InstanceID);
        vec2 origin = vec2(mod(tile,${GRID}.), floor(tile/${GRID}.));
        vec2 p = vec2(.5 + face.x/uRect.x, (position.y-uRect.z)/uRect.y);
        gl_Position = vec4((p+origin)*(2./vec2(${GRID}.,${ROWS}.))-1., -face.y/uRect.x, 1.);
        vUV = uv;
        vLocal = position;
        vLight = color.r * (.48 + .52*max(0.,normal.y));
      }
    `,
    fragmentShader: `
      uniform sampler2D tTree;
      uniform int uLayer, uType;
      uniform vec3 uTint;
      varying vec2 vUV;
      varying vec3 vLocal;
      varying float vLight;
      void main() {
        vec4 t = uLayer == 2 ? vec4(1.) : texture2D(tTree, vUV);
        if (uLayer == 3) {
          float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
          if (t.a * 2. < grain) discard;
        } else if (t.a < .4) discard;
        vec3 c = t.rgb * vLight * uTint;
        if (uLayer == 1) {
          float tone = fract(sin(dot(floor(vLocal*1.7), vec3(7.1,31.7,17.3)))*951.13);
          c = vec3(0., c.g, tone);
        } else if (uType < 3) c = vec3(c.r,0.,0.);
        gl_FragColor = vec4(c,1.);
      }
    `,
  });
}

function treeMaterial(map) {
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 1, alphaTest: .02 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uA: S.a, uB: S.b, uLeaf: S.leaf, uFall: S.fall, uSnow: S.win });
    s.vertexShader = 'attribute vec4 aCard; varying float vType, vHue;\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);')
      .replace(
        '#include <begin_vertex>',
        `
        vec2 root = instanceMatrix[3].xz, toEye = cameraPosition.xz - root;
        vec2 right = vec2(toEye.y, -toEye.x);
        vec2 local = normalize(vec2(dot(right, instanceMatrix[0].xz), dot(right, instanceMatrix[2].xz)));
        bool side = abs(local.y) > abs(local.x);
        float tile = mod(aCard.w,${TILES}.) + (side ? 1. : 0.);
        vType = floor(aCard.w/${TILES}.);
        vHue = fract(sin(dot(root, vec2(12.98, 78.23))) * 4375.5);
        vec2 p = uv;
        if ((side ? local.y : local.x) < 0.) p.x = 1.-p.x;
        vMapUv = (vec2(mod(tile,${GRID}.), floor(tile/${GRID}.)) + p)/vec2(${GRID}.,${ROWS}.);
        vec3 transformed = vec3(local.x * position.x * aCard.x, aCard.z + uv.y*aCard.y, local.y * position.x * aCard.x);
      `,
      );
    s.fragmentShader = 'uniform vec3 uA,uB; uniform float uLeaf,uFall,uSnow; varying float vType,vHue;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec4 mask = texture2D(map, vMapUv);
        vec3 c = mask.rgb / max(.01, mask.a);
        float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
        if (mask.a < .01 || mask.a < (vType < .5 ? grain : .19 + .69 * grain)) discard;
        if (vType < 2.5) {
          float f = clamp((vHue*1.3 + (c.b-.5)*.5)*mix(1., vType<1.5 ? .22 : 1., uFall), 0., 1.);
          if (c.b > uLeaf + .2) discard;
          c = c.r * vec3(1.,.87,.78) + c.g * mix(uA,uB,f) * mix(.78,1.2,c.b) * 1.55;
        } else {
          if (vType < 3.5) {
            float snow = clamp((c.b - c.g * 1.15)*2.2,0.,1.);
            if (snow > .02) c = mix(vec3(.03,.05,.028)*(.8+c.g*6.), vec3(.42,.44,.46), snow*uSnow);
          }
          c *= mix(vec3(.87,.93,.81), vec3(1.), uSnow);
        }
        diffuseColor.rgb = c;
      `,
      );
    matte(s);
  };
  return mat;
}
