// Кто сидит в машине: водитель и пассажиры патруля и скорой. Те же люди, что потом выходят наружу.
import * as THREE from 'three';
import { makePerson } from '../characters/figure.js';

export function makeOccupants({ autos, light, lite }) {
  const cast = new Map(), at = new THREE.Vector3(); // человек → его сидящая фигура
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
  // убитый за стеклом: сполз вперёд, руки повисли
  const slump = (f, seat) => {
    for (const i of [0, 1]) {
      const s = i ? 1 : -1;
      f.l[i].rotation.set(-1.62, 0, s * 0.16);
      f.kn[i].rotation.set(1.1, 0, 0);
      f.arms[i].rotation.set(-0.32, 0, s * 0.14);
      f.el[i].rotation.set(-0.2, 0, 0);
    }
    f.head.rotation.set(0.62, 0.25, seat ? -0.3 : 0.22);
    f.box.rotation.order = 'YXZ'; // клонится вперёд, на руль
    f.box.rotation.x = 0.2;
  };
  const place = (car, f, k, h) => {
    const K = autos.seatK(car, k);
    if (f.box.parent !== car.live.body) car.live.body.add(f.box);
    // глаза сидящего должны прийти туда, откуда смотрит водитель
    f.box.scale.setScalar(h);
    f.box.position.set(K.eye[0] - 0.1, K.eye[1] - 1.63 * h, K.eye[2]);
  };
  const far = [];
  return {
    cast,
    // те, кого видно: дальним хватает лёгкой фигуры
    seen() {
      far.length = 0;
      for (const car of autos.cars) {
        if (!car.live?.root.visible || car.live.shut) continue;
        for (const f of car.inside || []) far.push(f);
        for (const f of car.slump || []) far.push(f);
      }
      return far;
    },
    // пуля в салон: в кого попала. Голова и грудь это шары, остальное закрыто дверью
    ray(car, from, dir) {
      let best = null;
      for (const f of car.inside || []) {
        const e = autos.seatK(car, f.k).eye;
        for (const [du, dy, R, part] of [[-0.08, -0.02, 0.15, 'head'], [-0.16, -0.36, 0.21, 'body']]) {
          autos.W(car, e[0] + du, e[1] + dy, e[2], at).sub(from);
          const b = at.dot(dir), c = at.lengthSq() - b * b;
          if (b <= 0 || c > R * R) continue;
          const t = b - Math.sqrt(R * R - c);
          if (!best || t < best.t) best = { t, f, k: f.k, who: f.who, part };
        }
      }
      return best;
    },
    // ранить того, кто на месте k. Вернёт человека, если убит
    hurt(car, k, dmg) {
      const f = car.inside?.find((q) => q.k === k);
      if (!f) return null;
      f.hp = (f.hp ?? (f.who.hp || (f.who.riot ? 100 : f.who.gear ? 64 : 40))) - dmg;
      if (f.hp > 0) return null;
      f.hp = undefined;
      car.inside.splice(car.inside.indexOf(f), 1);
      cast.delete(f.who); // этот остаётся здесь, живому сделаем новую фигуру
      slump(f, k);
      (car.slump ||= []).push(f);
      return f.who;
    },
    // выкинуть убитых, чтобы сесть самому
    clear(car) {
      const L = car.slump || [];
      car.slump = null;
      return L.map((f) => { // лежит рядом с дверью
        f.box.removeFromParent();
        for (const q of [...f.l, ...f.kn, ...f.arms, ...f.el]) q.rotation.set(0, 0, 0);
        f.arms[0].rotation.z = -0.9;
        f.arms[1].rotation.z = 0.5;
        f.l[1].rotation.z = 0.25;
        f.kn[1].rotation.x = 0.4;
        f.head.rotation.set(0, 0.6, 0);
        f.box.rotation.set(-Math.PI / 2, 0, 0);
        f.box.position.set(0, 0.13, 0);
        return f.box;
      });
    },
    // people: описания людей по порядку мест. Пусто, если в машине никого
    seat(car, people, t) {
      const body = car.live?.body, inside = (car.inside ||= []);
      const lay = (car.slump ||= []);
      if (lay.length && (!body || car.wreck)) {
        for (const f of lay) f.box.removeFromParent();
        lay.length = 0;
      }
      const L = body && !car.wreck ? people.slice(0, 4 - lay.length) : [],
        room = [0, 1, 2, 3].filter((k) => !lay.some((f) => f.k === k));
      for (const f of lay) f.box.visible = !car.live?.shut;
      for (const f of lay) if (f.box.parent !== body) place(car, f, f.k, f.who.h || 1);
      for (const f of inside) if (!L.some((o) => cast.get(o) === f) || f.box.parent !== body) f.box.removeFromParent();
      inside.length = 0;
      autos.manned(car, L.length + lay.length > 0);
      L.forEach((o, i) => {
        const f = sitter(o), k = room[i];
        if (f.car !== car) f.hp = undefined;
        Object.assign(f, { k, who: o, car });
        place(car, f, k, o.h || 1);
        f.box.visible = !car.live.shut; // издалека за стеклом никого не разглядеть
        if (f.box.visible) pose(f, k, car.st || 0, t);
        inside.push(f);
      });
    },
  };
}
