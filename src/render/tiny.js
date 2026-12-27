import * as THREE from 'three';

// Мелочь вдали: ценник, табличка или ручка размером в пару точек экрана стоит столько же, сколько целый дом.
// Когда предмет становится мельче PX точек, выключаем его слоем. visible не трогаем: им управляют другие.
export function makeTiny(scene, px = 5) {
  const list = [], ball = new THREE.Sphere();
  let at = 0;
  return {
    list,
    // собрать неподвижные одиночные предметы, когда мир уже построен
    gather() {
      list.length = 0;
      const go = (o) => {
        // люди, звери и машины стоят на своих матрицах или костях: их не трогаем
        if (o.userData.live || o.isBone || o.isSkinnedMesh || Object.hasOwn(o, 'updateMatrix')) return;
        if (o.isMesh && !o.isInstancedMesh && o.frustumCulled && !o.userData.lod && o.material.visible !== false) {
          const g = o.geometry;
          if (!g.boundingSphere) g.computeBoundingSphere();
          o.updateWorldMatrix(true, false);
          ball.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
          if (ball.radius < 4 && ball.radius > 0.001) {
            list.push({
              o,
              x: ball.center.x,
              y: ball.center.y,
              z: ball.center.z,
              r: ball.radius,
              m: [12, 13, 14].map((i) => o.matrixWorld.elements[i]),
              on: true,
            });
          }
        }
        for (const c of o.children) go(c);
      };
      go(scene);
    },
    // k: сколько точек экрана в одном радиане
    update(cam, k) {
      const n = Math.ceil(list.length / 12), lim = (2 * k) / px;
      for (let i = 0; i < n; i++) {
        at = (at + 1) % list.length;
        const q = list[at], e = q.o.matrixWorld.elements;
        if (Math.abs(e[12] - q.m[0]) + Math.abs(e[13] - q.m[1]) + Math.abs(e[14] - q.m[2]) > 0.02) { // сдвинулся: больше не мелочь
          q.o.layers.mask = 1;
          list.splice(at, 1);
          continue;
        }
        const far = q.r * lim * (q.on ? 1.05 : 1);
        const d = (q.x - cam.x) ** 2 + (q.z - cam.z) ** 2,
          on = d < far * far || !!q.o.userData.live || !!q.o.parent?.userData.live;
        if (on === q.on) continue;
        q.on = on;
        q.o.layers.mask = on ? 1 : 0;
      }
    },
  };
}
