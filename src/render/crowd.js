import * as THREE from 'three';
import { relief } from '../world/terrain.js';

// Проверяем обычного прохожего целиком до обхода костей и материалов.
// Игровое значение visible возвращаем сразу после отрисовки, включая выход по ошибке.
export function makeCrowd(life) {
  const hidden = [], ball = new THREE.Sphere();
  const enabled = new URLSearchParams(location.search).get('advanced') !== '0';
  function select(list, view) {
    for (const f of list) {
      const o = f.g;
      if (!o.visible || !o.parent?.isScene || f.down || f.gone || f.task || f.mood || f.talking) continue;
      const p = o.position;
      if ((p.x - view.eye.x) ** 2 + (p.z - view.eye.z) ** 2 < 100) continue;
      // Запас на рост, вещи в руках и наклон земли.
      ball.center.set(p.x, p.y + 1 + relief.at(p.x, p.z), p.z);
      ball.radius = 3 * Math.max(1, f.h || 1);
      if (view.frustum.intersectsSphere(ball) && !view.occluded?.(ball)) continue;
      hidden.push(o);
      o.visible = false;
    }
  }
  return {
    skipped: 0,
    hide(view) {
      if (!enabled || view.shadow) return;
      select(life.folk, view);
      select(life.sitters, view);
    },
    restore() {
      this.skipped = hidden.length;
      for (const o of hidden) o.visible = true;
      hidden.length = 0;
    },
  };
}
