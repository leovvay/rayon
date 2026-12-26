// Кто сидит в машине: водитель и пассажиры милиции и скорой. Те же люди, что потом выходят наружу.
import * as THREE from 'three';
import { makePerson } from '../characters/figure.js';

export function makeOccupants({ autos, light, lite }) {
  const cast = new Map(); // человек → его сидящая фигура
  const sitter = (o) => {
    if (cast.has(o)) return cast.get(o);
    const q = makePerson(o, { light: light() && !o.own, lite }), g = new THREE.Group();
    g.add(q.g);
    g.rotation.y = Math.PI / 2; // человек смотрит вдоль z, машина вдоль x
    // тень крыши закрыла бы лица целиком, поэтому в салоне люди её не ловят
    g.traverse((m) => (m.castShadow = m.receiveShadow = false));
    const f = { ...q, box: g };
    cast.set(o, f);
    return f;
  };
  const pose = (f, seat, st, t) => {
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, w = seat ? 0 : st * 0.35 * s;
      f.l[i].rotation.set(-1.62, 0, s * 0.1);
      f.kn[i].rotation.set(1.1, 0, 0);
      f.arms[i].rotation.set(seat ? -0.42 : -0.95 + w, 0, seat ? s * 0.1 : -s * 0.12);
      f.el[i].rotation.set(seat ? -0.95 : -0.55 - w * 0.6, 0, 0);
    }
    f.head.rotation.set(0.05, seat ? Math.sin(t * 0.5 + seat * 2) * 0.4 : -st * 0.35, 0);
  };
  return {
    cast,
    // people: описания людей по порядку мест. Пусто, если в машине никого
    seat(car, people, t) {
      const body = car.live?.body, inside = (car.inside ||= []);
      const L = body && !car.wreck ? people.slice(0, 4) : [];
      for (const f of inside) if (!L.some((o) => cast.get(o) === f) || f.box.parent !== body) f.box.removeFromParent();
      inside.length = 0;
      autos.manned(car, L.length > 0);
      L.forEach((o, k) => {
        const f = sitter(o), K = autos.seatK(car, k), h = o.h || 1;
        if (f.box.parent !== body) body.add(f.box);
        // глаза сидящего должны прийти туда, откуда смотрит водитель
        f.box.scale.setScalar(h);
        f.box.position.set(K.eye[0] - 0.1, K.eye[1] - 1.63 * h, K.eye[2]);
        pose(f, k, car.st || 0, t);
        inside.push(f);
      });
    },
  };
}
