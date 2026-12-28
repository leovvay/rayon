// Рендер, камера, солнце, туман и небо.
import { MOOD, PLAYER } from '../core/config.js';
import { Q } from '../core/quality.js';
import { FLAT, skyLight } from './flat-shading.js';
import { S } from '../core/seasons.js';
import * as THREE from 'three';
import { World } from '../world/collision.js';
import { buildSky } from '../world/sky.js';
import { makeMaterials } from './materials.js';
import { makeTextures } from './textures.js';
import { relief } from '../world/terrain.js';
import { makeShadowCache } from './shadow-cache.js';
import { makeDepthPass } from './depth.js';

// В three r180 между сборкой видимых объектов и первой заливкой цвета
// вызывается shadowMap.render. Только в главном кадре подменяем ему корень
// теней и дополняем уже отсечённый список opaque. Второй render() здесь
// сбросил бы глубину при разрешении MSAA и обошёл бы весь район ещё раз.
function makePasses(R, scene, cam, sun, M, touch) {
  const params = new URLSearchParams(location.search);
  if (params.get('advanced') === '0' || touch || Q.lite || Q.direct || THREE.REVISION !== '180') return null;
  const shadow = makeShadowCache(R, sun), depth = makeDepthPass(R, M, params);
  const stats = { shadow: shadow.stats, depth: depth.stats };
  function draw(rt, ready) {
    const sm = R.shadowMap, render = sm.render;
    // Бывает, что cull() закончил новую машину и запросил тени уже после
    // отбора по солнцу. На следующем кадре будут и объекты за спиной.
    const defer = ready === null && sm.needsUpdate;
    if (defer) sm.needsUpdate = false;
    const prepass = !sm.needsUpdate && depth.begin(rt);
    try {
      if (prepass || sm.needsUpdate) {
        sm.render = function (lights, root, camera) {
          if (root !== scene || camera !== cam) return render.call(this, lights, root, camera);
          if (this.needsUpdate && lights.length === 1 && lights[0] === sun) root = shadow.select(scene, cam);
          render.call(this, lights, root, camera);
          if (prepass) depth.prepend(R.renderLists.get(scene, 0));
        };
      }
      R.render(scene, cam);
    } finally {
      sm.render = render;
      if (defer) sm.needsUpdate = true;
      shadow.clear();
      depth.end();
    }
  }
  return { stats, draw };
}

export async function makeScene({ breath, touch, weak, shadows = 2 }) {
  // контекст уже создан, когда выясняли, что за видеокарта
  if (!Q.probe.gl) throw new Error('этот браузер не умеет WebGL 2: обнови его или открой игру в другом');
  const R = new THREE.WebGLRenderer({
    canvas: Q.probe.canvas,
    context: Q.probe.gl,
    antialias: false,
    powerPreference: 'high-performance',
  });
  R.debug.checkShaderErrors = /^(localhost|127\.)/.test(location.hostname) && !location.pathname.startsWith('/share');
  R.shadowMap.enabled = true;
  R.shadowMap.type = THREE.VSMShadowMap;
  // Все шесть сторон отражения используют одну и ту же карту теней.
  R.shadowMap.autoUpdate = false;
  // Потолок размера картинок. Всё, что больше, three уменьшит сам при отправке на видеокарту:
  // так слабому устройству не достаются вывески и щиты на десятки мегабайт.
  const texMax = R.capabilities.maxTextureSize;
  if (Q.weak) {
    R.capabilities.maxTextureSize = Math.min(texMax, Q.low ? 512 : 1024);
    // three.js предупреждает о каждой уменьшенной картинке. Здесь это задумано, а не ошибка: не засоряем консоль
    const warn = console.warn;
    console.warn = (...a) => {
      if (!/Texture has been resized|DataTexture is too big/.test(String(a[0]))) warn.apply(console, a);
    };
  }
  R.outputColorSpace = THREE.LinearSRGBColorSpace;
  R.toneMapping = THREE.NoToneMapping;
  document.body.prepend(R.domElement);
  const scene = new THREE.Scene(), fogC = new THREE.Color(MOOD.fogColor);
  scene.fog = new THREE.FogExp2(MOOD.fogColor, MOOD.fogDensity);
  const cam = new THREE.PerspectiveCamera(PLAYER.fov, 1, 0.06, 900);
  const T = await makeTextures(), M = makeMaterials(T), world = new World();
  const pmrem = FLAT ? null : new THREE.PMREMGenerator(R);

  // небо как источник света
  let ambient = null;
  if (FLAT) {
    // слабая видеокарта: вместо карты отражений два цвета, сверху и снизу
    const top = new THREE.Color();
    ambient = skyLight(scene);
    S.on((q) => {
      fogC.set(q.fog);
      ambient.tint(fogC, top.set(q.top).lerp(fogC, 0.42));
      ambient.power = q.env;
    });
  } else {
    const s = new THREE.Scene();
    const topC = new THREE.Color(MOOD.fogColor);
    s.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(10, 24, 16),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          uniforms: { c: { value: fogC }, k: { value: topC } },
          vertexShader:
            'varying float y; void main() { y = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader:
            'varying float y; uniform vec3 c, k; void main() { gl_FragColor = vec4(mix(c, k, smoothstep(.05, .7, y)) * mix(.52, mix(1.05, 1.75, smoothstep(0., .9, y)), smoothstep(-.12, .06, y)), 1.); }',
        }),
      ),
    );
    const cache = {};
    S.on((q, k) => {
      fogC.set(q.fog);
      topC.set(q.top).lerp(fogC, 0.42); // свет в тени сероватый, а не голубой
      {
        const e = relief.e0;
        relief.e0 = relief.at(0, 0);
        scene.environment = cache[k] ||= pmrem.fromScene(s, 0.02).texture;
        relief.e0 = e;
      }
      scene.environmentIntensity = q.env;
    });
  }
  const sun = new THREE.DirectionalLight('#dfe5ea', 1.25);
  sun.position.set(28, 90, -32);
  sun.target.position.set(8, 0, -14);
  const shadowSizes = [
    0,
    Q.low ? 512 : 1024,
    Q.low ? 1024 : weak ? 1536 : touch ? 2048 : 4096,
    Q.low ? 2048 : touch ? 4096 : Math.min(8192, texMax),
  ];
  sun.castShadow = !!shadowSizes[shadows];
  if (sun.castShadow) sun.shadow.mapSize.setScalar(shadowSizes[shadows]);
  sun.shadow.radius = 9;
  sun.shadow.blurSamples = 18;
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -78, right: 78, top: 78, bottom: -78, near: 10, far: 170 });
  scene.add(sun, sun.target);
  // Солнце меняет цвет и яркость, но область статических теней у него постоянная.
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.updateMatrices(sun);
  S.on((q) => {
    scene.fog.color.set(q.fog);
    scene.fog.density = q.dens * Q.by(0.74, 0.9, 0.95, 1.05);
    sun.color.set(q.sun);
    sun.intensity = q.sunI;
    for (const g of [M.glass, M.glassFar]) g.uniforms.uSky.value.set(q.fog);
  });
  await breath(12);
  const sky = buildSky(scene, T);
  // сила рассеянного света неба: меняется со временем суток
  const skyPower = (v) => {
    scene.environmentIntensity = v;
    if (ambient) ambient.power = v;
  };
  const passes = makePasses(R, scene, cam, sun, M, touch);
  return { M, R, T, cam, passes, pmrem, scene, shadowSizes, sky, skyPower, sun, world };
}
