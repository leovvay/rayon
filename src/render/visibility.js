import * as THREE from 'three';
import { relief } from '../world/terrain.js';

// Неподвижные детали хранят границы уже с высотой рельефа.
// Поправку на положение игрока применяем к шести плоскостям один раз на кадр.
export function makeVisibility(...layers) {
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), last = new THREE.Matrix4();
  const view = { frustum, eye: null, range: 1, shadow: null };
  let height;
  return (cam, range = 1, shadow = null) => {
    if (cam) {
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      if (view.eye && shadow === view.shadow && view.range === range && height === relief.e0 && vp.equals(last)) return;
      last.copy(vp);
      height = relief.e0;
      frustum.setFromProjectionMatrix(vp);
      for (const p of frustum.planes) p.constant += 0.1 - p.normal.y * height;
    }
    view.eye = cam?.position;
    view.range = range;
    view.shadow = shadow;
    for (const select of layers) select(view);
  };
}
