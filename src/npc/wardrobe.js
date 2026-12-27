import * as THREE from 'three';
import { box, merge, rod } from '../core/utils.js';
import { S } from '../core/seasons.js';
import { later } from '../core/bits.js';
import { makeHero, warmHero } from '../characters/hero.js';
import { makePerson, personSteps } from '../characters/figure.js';

// персонаж со своим набором вещей в роли прохожего
function dressed(look) {
  const h = makeHero(null, look), { rig } = h;
  return { g: h.obj, l: rig.l, arms: rig.arms, kn: rig.kn, el: rig.el, head: rig.head, body: rig.body, hold3: h.hold3 };
}
const satchel = (o) => {
  const g = merge([
    box(0.26, 0.32, 0.14, 0, 0.24, -0.2, o.pack),
    box(0.2, 0.15, 0.05, 0, 0.17, -0.29, o.pack),
    box(0.04, 0.3, 0.02, -0.09, 0.27, 0.12, '#1d1e20'),
    box(0.04, 0.3, 0.02, 0.09, 0.27, 0.12, '#1d1e20'),
    box(0.27, 0.02, 0.15, 0, 0.34, -0.2, '#d9d6cc'),
  ]);
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
};

export async function prepareWardrobe(all, lite, progress, cam) {
  // одежда по сезону: летом легко, в остальное время тепло; второй набор шьётся, когда понадобится
  const things = {
      phone: () => merge([box(0.012, 0.13, 0.066, 0, 0, 0, '#0d0e10')]),
      smoke: () =>
        merge([rod([0, 0, 0], [0, 0, 0.055], 0.0036, '#e8e4da'), rod([0, 0, 0.055], [0, 0, 0.066], 0.0038, '#d8571c')]),
    },
    thingM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  const summer = (f) => (S.k === 'summer' || !!f.stand?.y) && !f.o.own;
  const suit = (f, prepare = false, ready = null) => {
    if (f.o.look && !f.ready) {
      f.gone = true; // оденем позже, по одному, чтобы вход не тормозил
      return;
    }
    if (f.gone && !prepare) return;
    const light = summer(f), key = light ? 'light' : 'warm';
    let q = f.suits[key];
    if (!q) {
      q = f.suits[key] = ready ?? (f.o.look ? dressed(f.o.look) : makePerson(f.o, { light, sit: f.sit, lite }));
      if (f.o.pack) q.body?.add(satchel(f.o));
      if (things[f.job]) {
        const m = new THREE.Mesh(things[f.job](), thingM);
        m.position.set(0, -0.345, 0.04);
        q.el[0].add(m);
      }
    }
    // У падающего человека физика держит ссылки на текущие кости до конца подъёма.
    // Запасной костюм не должен попасть и в копию тела.
    if (q.g.parent !== f.g) q.g.visible = false;
    f.pendingSuit = !!f.down && q.g.parent !== f.g;
    if (f.gone || f.pendingSuit || q.g.parent === f.g) return;
    // Одежда другого сезона остаётся в запасе, но её скелет не обходим каждый кадр.
    for (const k in f.suits) {
      const g = f.suits[k].g;
      g.visible = g === q.g;
      if (!g.visible) g.removeFromParent();
    }
    f.g.add(q.g);
    f.l = q.l;
    f.arms = q.arms;
    f.kn = q.kn;
    f.el = q.el;
    f.head = q.head;
    f.body = q.body;
    f.grip = q.grip;
    f.hold3 = q.hold3;
  };
  // Готовим сразу настоящие фигуры. Уступаем кадр после тяжёлой лепки,
  // а уже знакомые костюмы можно надеть по нескольку за раз.
  let start = performance.now();
  for (let i = 0; i < all.length; i++) {
    suit(all[i], true);
    if (performance.now() - start > 12 || i === all.length - 1) {
      await progress((i + 1) / all.length);
      start = performance.now();
    }
  }
  // Старый костюм остаётся в кадре до готовности нового. При быстром
  // переключении сезона отменяем единственную ещё не завершённую задачу.
  let cancel;
  S.on(() => {
    cancel?.();
    cancel = null;
    const queue = [];
    for (const f of all) {
      if (f.gone) continue;
      const light = summer(f);
      if (f.o.look || f.suits[light ? 'light' : 'warm']) suit(f);
      else queue.push(f);
    }
    const distance = (f) => f.g.position.distanceToSquared(cam);
    queue.sort((a, b) => distance(b) - distance(a));
    const next = () => {
      const f = queue.pop();
      if (!f) {
        cancel = null;
        return;
      }
      const it = personSteps(f.o, { light: summer(f), sit: f.sit, lite });
      cancel = later(it, (ready) => {
        if (ready && !f.gone) suit(f, false, ready);
        next();
      });
    };
    next();
  });
  const late = all.filter((f) => f.o.look);
  const dress = setInterval(() => {
    const f = late.shift();
    if (!f) return clearInterval(dress);
    later(warmHero(f.o.look), () => {
      f.ready = true;
      f.gone = false;
      suit(f);
    });
  }, 1700);
  return suit;
}
