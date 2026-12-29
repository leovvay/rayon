// У VSM нельзя сложить две уже размытые тени. Запоминаем глубину неподвижного
// двора ДО размытия, вписываем туда живые объекты обычным тестом глубины.
// Оба прохода размытия остаются у three, как и тени в материалах и отражениях.
import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { relief } from '../world/terrain.js';

// Берём только неподвижные одиночные сетки в корне сцены и теневые копии деревьев.
// Обычные пачки каждый кадр меняют состав (в том числе машины и фасады).
function fixed(o) {
  const m = o.material;
  return o.isMesh && (o.castShadow || o.receiveShadow) && !o.matrixAutoUpdate && !o.userData.live &&
    !o.children.length && !o.isSkinnedMesh && !o.morphTargetInfluences && !o.customDepthMaterial &&
    !Array.isArray(m) && !m.transparent && !m.displacementMap &&
    (!o.isInstancedMesh || (o.instanceMatrix.usage === THREE.StaticDrawUsage && o.userData.lod?.[1] < 0));
}

export function makeShadowCache(R, sun) {
  const shadow = sun.shadow, root = new THREE.Group(), moving = [];
  const stats = { bakes: 0, hits: 0, meshes: 0, triangles: 0, bytes: 0 };
  // Полноэкранный треугольник участвует только в теневом проходе. При записи
  // карты он только копирует цвет (RGBA8 с упакованной глубиной) на видеокарте.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const saved = { value: null };
  const material = new THREE.ShaderMaterial({
    uniforms: { saved },
    vertexShader: 'void main() { gl_Position = vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D saved;
#include <packing>
void main() {
  vec4 d = texelFetch(saved, ivec2(gl_FragCoord.xy), 0);
  gl_FragColor = d;
  gl_FragDepth = unpackRGBAToDepth(d);
}`,
  });
  const layer = new THREE.Mesh(geometry, material);
  layer.customDepthMaterial = material;
  layer.castShadow = true;
  layer.frustumCulled = false;
  let key = '', map = null, next = '';
  function release() {
    map?.removeEventListener('dispose', release);
    map = null;
    key = '';
    saved.value?.dispose();
    saved.value = null;
    stats.bytes = 0;
  }
  layer.onBeforeShadow = () => {
    if (geometry.drawRange.count === 0) {
      R.copyFramebufferToTexture(saved.value);
      key = next;
      stats.bakes++;
      if (map !== shadow.map) {
        map?.removeEventListener('dispose', release);
        map = shadow.map;
        map.addEventListener('dispose', release);
      }
    } else stats.hits++;
  };

  // Вызывается только при уже запрошенном обновлении. Корень временный:
  // родителя, видимость и флаги теней настоящих объектов не меняем.
  function select(scene, camera) {
    const n = shadow.mapSize.x;
    if (n > 4096 || n !== shadow.mapSize.y || R.shadowMap.type !== THREE.VSMShadowMap) {
      release();
      return scene;
    }
    const parts = [
      S.k,
      n,
      relief.tex?.value.version,
      camera.layers.mask,
      ...sun.matrixWorld.elements,
      ...sun.target.matrixWorld.elements,
      ...shadow.camera.projectionMatrix.elements,
    ];
    let triangles = 0;
    const meshes = root.children, frustum = shadow.getFrustum();
    for (const o of scene.children) {
      if (!fixed(o)) {
        if (o.visible) moving.push(o);
        continue;
      }
      const g = o.geometry, m = o.material;
      if (!m.visible || !o.layers.test(camera.layers)) continue;
      // Полосы земли меняют visible и drawRange с камерой, но при обновлении
      // теней groundStrips всегда включает все клетки в границах солнца.
      if (!g.attributes.aSt) {
        if (!o.visible || (o.frustumCulled && !frustum.intersectsObject(o))) continue;
        parts.push(g.drawRange.start, g.drawRange.count);
      }
      parts.push(
        o.id,
        ...o.matrixWorld.elements,
        g.id,
        g.attributes.position.version,
        g.index?.version,
        o.instanceMatrix?.version,
        m.id,
        m.version,
        m.side,
        m.shadowSide,
        m.alphaTest,
        m.map?.version,
        m.alphaMap?.version,
      );
      if (!o.visible) continue;
      meshes.push(o);
      triangles += Math.min(g.index?.count ?? g.attributes.position.count, g.drawRange.count) *
        (o.instanceMatrix?.count ?? 1) / 3;
    }
    stats.meshes = meshes.length;
    stats.triangles = triangles;
    // Полный экран чтения вместо горсти треугольников невыгоден.
    if (triangles < Math.max(50000, n * n / 96)) {
      release();
      return scene;
    }
    if (saved.value && (map !== shadow.map || saved.value.image.width !== n)) release();
    next = parts.join('|');
    // В обычной прогулке обновление бывает единственным. Не тратим на
    // дополнительную карту (до 64 МиБ) память до повторного запроса.
    if (!saved.value && key !== next) {
      key = next;
      return scene;
    }
    const hit = !!saved.value && key === next;
    if (!saved.value) {
      saved.value = new THREE.FramebufferTexture(n, n);
      stats.bytes = n * n * 4;
    }
    if (hit) meshes.length = 0;
    geometry.setDrawRange(0, hit ? 3 : 0);
    meshes.push(layer);
    for (const o of moving) meshes.push(o);
    return root;
  }
  function clear() {
    root.children.length = moving.length = 0;
  }
  return { stats, select, clear };
}
