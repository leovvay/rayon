// Тени за двором. Карта теней одна: у дома она стоит на месте, а когда игрок ушёл, переезжает
// за ним шагами и печётся заново один раз на шаг. Между шагами тени ничего не стоят.
import { relief } from '../world/terrain.js';

const HOME = 40, // пока игрок ближе к середине двора, карта стоит как стояла
  STEP = 34, // на столько можно отойти от середины карты, прежде чем она переедет
  WIDE = 104; // половина стороны карты вдали от дома

// moving(): что в этот миг едет или идёт. Их тень в неподвижной карте осталась бы пятном на дороге
export function makeRoamingShade({ sun, trees, moving, bake }) {
  const cam = sun.shadow.camera, T = sun.target.position, at = { x: T.x, z: T.z, home: true };
  const home = { x: T.x, y: T.y, z: T.z, half: cam.right, far: cam.far },
    dir = sun.position.clone().sub(T),
    hidden = [];
  let again = 0; // после далёкого прыжка машины и вывески появляются не сразу: печём ещё раз
  sun.shadow.getFrustum().shade = true; // высоту земли считает без поправки на игрока
  function place(x, y, z, half, far) {
    T.set(x, y, z);
    sun.position.copy(T).add(dir);
    Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, far });
    for (const o of [sun, sun.target]) {
      o.updateMatrix();
      o.updateMatrixWorld(true);
    }
    cam.updateProjectionMatrix();
    sun.shadow.updateMatrices(sun);
    bake();
  }
  return {
    at,
    update(p) {
      if (!sun.castShadow) return;
      if (again && !--again) bake();
      const far = Math.max(Math.abs(p.x - home.x), Math.abs(p.z - home.z));
      if (far < HOME || (at.home && far < HOME + 12)) {
        if (at.home) return;
        Object.assign(at, { x: home.x, z: home.z, home: true });
        trees.roam(0, 0, 0);
        place(home.x, home.y, home.z, home.half, home.far);
        return;
      }
      if (!at.home && Math.max(Math.abs(p.x - at.x), Math.abs(p.z - at.z)) < STEP) return;
      // сетка в 8 м: рисунок тени не ползёт от шага к шагу
      const x = Math.round(p.x / 8) * 8, z = Math.round(p.z / 8) * 8;
      if (Math.abs(x - at.x) + Math.abs(z - at.z) > 120) again = 40;
      Object.assign(at, { x, z, home: false });
      trees.roam(x, z, WIDE + 12);
      place(x, relief.at(x, z), z, WIDE, 300);
    },
    // вокруг кадра, в котором печём
    before() {
      for (const o of moving()) {
        o.traverse((m) => {
          if (!m.castShadow) return;
          m.castShadow = false;
          hidden.push(m);
        });
      }
    },
    after() {
      for (const m of hidden) m.castShadow = true;
      hidden.length = 0;
    },
  };
}
