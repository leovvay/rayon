import * as THREE from 'three';
import { relief } from '../world/terrain.js';
import { Q } from '../core/quality.js';
import { makeOcclusion } from './occlusion.js';

// Неподвижные детали хранят границы уже с высотой рельефа.
// Поправку на положение игрока применяем к шести плоскостям один раз на кадр.
export function makeVisibility(world, ...layers) {
  const occlusion = Q.advanced ? makeOcclusion(world, layers[0]) : null;
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), last = new THREE.Matrix4();
  // occluded, как и frustum, принимает границы с абсолютной высотой рельефа.
  // Тени проверяет сам слой: даже скрытая от камеры деталь может отбрасывать тень.
  const view = { frustum, eye: null, range: 1, shadow: null, occluded: null, revision: 0 };
  let height;
  const see = (cam, range = 1, shadow = null) => {
    if (cam) {
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      if (
        view.eye && shadow === view.shadow && view.range === range && height === relief.e0 && vp.equals(last) &&
        !occlusion?.changed()
      ) return view;
      last.copy(vp);
      height = relief.e0;
      frustum.setFromProjectionMatrix(vp);
      for (const p of frustum.planes) p.constant += 0.1 - p.normal.y * height;
    }
    view.revision++;
    view.eye = cam?.position;
    view.range = range;
    view.shadow = shadow;
    view.occluded = cam && occlusion ? occlusion.prepare(cam, frustum) : null;
    for (const select of layers) select(view);
    return view;
  };
  see.dirty = () => view.eye = null; // стена сломалась: отобрать заново, даже если камера стоит
  see.walls = occlusion?.walls || [];
  return see;
}
