import * as THREE from 'three';
import { clamp, rng } from '../core/utils.js';
import { LANDING, partyAt, stage } from '../world/corner-shop.js';
import { FACES, PEOPLE } from '../characters/residents.js';
import { makeCrowd } from '../audio/crowd.js';
import { makeTechno } from '../audio/techno.js';
import { tough } from './talk.js';

// День рождения у магазина. Гуляют всегда, в любую погоду и время суток. С ними можно выпить, дунуть и подраться.
// Место каждого: [s, n, куда смотрит s, n, чем занят, что в руке, кому виден: 1 всем, 2 и 0 см. partyStands]; s и n как в world/corner-shop.js
const SPOTS = {
  1: [-11.4, 13.6, -7.5, 9.5, 'step', 0, 1],
  2: [-10.3, 11.2, -7, 9.5, 'nod', 'bottle', 0],
  3: [-9.7, 12.7, -6, 9.5, 'rave', 0, 1],
  4: [-9.1, 11.4, -6, 9, 'girl', 0, 1],
  5: [-8.2, 7.9, -9.5, 13, 'hype', 'bottle', 0],
  6: [-8.4, 10.1, -12.5, 19, 'clap', 0, 1],
  7: [-7.2, 8.6, -9.5, 14, 'mouth', 'cig', 0],
  8: [-6.5, 7.6, -8, 12, 'girl', 'bottle', 0],
  9: [-6.0, 8.7, -8.5, 12.5, 'drink', 'bottle', 1],
  10: [-6.7, 10.5, -5, 9.7, 'joint', 'cig', 0],
  11: [-7.6, 11.6, -4, 8, 'rave', 0, 1],
  12: [-5.3, 9.8, -8, 10.8, 'girl', 0, 1],
  13: [1.35, 0.95, -5, 9, 'door', 'bottle', 1],
  14: [-4.6, 12.7, -3.6, 13.2, 'arms', 0, 1],
  15: [-3.6, 13.9, -3.9, 12.9, 'laugh', 0, 0],
  16: [-3.1, 12.9, -4.2, 13.1, 'joint', 'cig', 1],
  17: [-1.0, 14.4, -9, 19, 'visor', 0, 1],
  18: [-0.2, 13.7, -3, 13.5, 'nod', 'bottle', 0],
  19: [4.4, 7.7, -5, 10, 'watch', 0, 0],
  // гости вокруг
  20: [-11.9, 8.9, -6.5, 10.5, 'rave', 0, 2],
  21: [-10.6, 9.6, -6.5, 10.5, 'girl', 0, 2],
  22: [-9.6, 9.3, -6.5, 10.5, 'hype', 'bottle', 2],
  23: [-12.7, 11.9, -6.5, 10.5, 'rave', 0, 2],
  24: [-3.6, 8.3, -6.5, 10.5, 'girl', 'bottle', 2],
  25: [-2.4, 9.2, -6.5, 10.5, 'step', 0, 2],
  26: [-1.2, 7.6, -6.5, 10.5, 'rave', 0, 2],
  27: [0.0, 8.8, 6.6, 1.3, 'girl', 0, 2],
  28: [1.4, 7.8, 6.6, 1.3, 'hype', 'bottle', 0],
  29: [2.6, 9.0, 6.6, 1.3, 'nod', 'cig', 0],
  30: [3.6, 6.0, 6.6, 1.3, 'girl', 0, 0],
  31: [5.0, 4.6, 6.6, 1.3, 'step', 'bottle', 0],
  32: [6.3, 4.4, 6.6, 1.3, 'rave', 0, 2],
  33: [7.6, 4.7, 6.6, 1.3, 'hype', 0, 0],
  34: [8.8, 4.4, 6.6, 1.3, 'girl', 0, 0],
  35: [-13.4, 14.8, -6.5, 10.5, 'clap', 0, 0],
  36: [-8.4, 14.4, -6.5, 10.5, 'drink', 'bottle', 0],
  37: [-6.9, 13.4, -6.5, 10.5, 'girl', 0, 0],
  38: [-6.2, 15.0, -6.5, 10.5, 'laugh', 0, 0],
};
// места для npc/life.js
// k: 0 компьютер (все), 1 телефон (компания с фото и часть гостей), 2 самый слабый режим
export const partyStands = (k) =>
  Object.entries(SPOTS).filter(([id, q]) => !k || q[6] === 1 || (k < 2 ? id < 20 || q[6] : id > 25 && q[6])).map(
    ([id, [s, n, ts, tn]]) => {
      const [x, z] = partyAt(s, n), [tx, tz] = partyAt(ts, tn);
      const q = { x, z, a: Math.atan2(tx - x, tz - z), k: PEOPLE.findIndex((o) => o.party === +id) };
      if (+id === 13) q.y = LANDING;
      return q;
    },
  );

const LINES = {
    man: [
      'Э-ге-гей! С днюхой!',
      'Громче сделай!',
      'Вот это бас, блядь!',
      'Наливай, хули смотришь!',
      'Донк! Донк! Донк!',
      'Братан, я тебя уважаю.',
      'Кто на магазин?',
      'Ща припев будет!',
      'Не расходимся!',
      'А чё за тарелка в небе?',
    ],
    woman: [
      'С днём рождения!',
      'Девочки, моя песня!',
      'Фоткай нас!',
      'Ой, я уже всё…',
      'Пошли танцевать!',
      'Кто-нибудь видел мою сумку?',
    ],
    ded: ['Молодёжь… красиво стоят.', 'Я под такое в стройбате плиты клал.', 'Потише бы на полтона.'],
  },
  CHEERS = [
    'Ну, за именинника!',
    'До дна!',
    'Между первой и второй!',
    'За район!',
    'За нас, за пацанов!',
    'Третий, молча.',
  ],
  PUFF = [
    'Держи, только не слюнявь.',
    'Не кашляй, привыкнешь.',
    'Самосад, с дачи.',
    'Тяни… и держи.',
    'Чувствуешь? Вот и я нет.',
  ],
  MAD = ['Ты чё, попутал?! Это наша днюха!', 'Пацаны, наших бьют!', 'Держи его!', 'Праздник испортил, сука!'];

export function makeParty({ life, world, talk, audio, say, api, lite }) {
  const r = rng(4611),
    p = api.p,
    pick = (L) => L[Math.floor(Math.random() * L.length)],
    men = life.folk.filter((f) => f.o.party),
    techno = makeTechno(() => audio.tap),
    crowd = makeCrowd({ audio, lite, lady: (f) => !FACES[f.o.face]?.m }),
    table = stage.table,
    trip = { drunk: 0, high: 0, n: 0 };
  let near = 1e9, shout = 4, told = false, cup = 0;
  const glassM = new THREE.MeshStandardMaterial({
      color: '#5a3512',
      roughness: 0.12,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: 1.5,
    }),
    bodyG = new THREE.CylinderGeometry(0.031, 0.031, 0.18, 12),
    neckG = new THREE.CylinderGeometry(0.012, 0.024, 0.08, 10).translate(0, 0.13, 0),
    cigG = new THREE.CylinderGeometry(0.0045, 0.0036, 0.075, 8).rotateX(Math.PI / 2),
    cigM = new THREE.MeshStandardMaterial({ color: '#e9e4d4', roughness: 0.9 }),
    fireM = new THREE.MeshBasicMaterial({ color: '#ff6a22' }),
    fireG = new THREE.SphereGeometry(0.0052, 8, 6).translate(0, 0, 0.04);
  for (const f of men) {
    [, , , , f.act, f.hold] = SPOTS[f.o.party];
    f.pk = r();
  }
  // бутылку или косяк держит рука того костюма, что сейчас надет
  const arm = (f) => {
    const hand = f.el[f.o.bag ? 0 : 1];
    if (!f.hold || f.inHand === hand) return;
    f.inHand = hand;
    if (!f.thing) {
      f.thing = new THREE.Group();
      if (f.hold === 'bottle') f.thing.add(new THREE.Mesh(bodyG, glassM), new THREE.Mesh(neckG, glassM));
      else f.thing.add(new THREE.Mesh(cigG, cigM), new THREE.Mesh(fireG, fireM));
    }
    hand.add(f.thing);
    f.thing.position.set(0, -0.36, f.hold === 'bottle' ? 0.035 : 0.05);
  };

  // ── танцы: b доля удара, e жар, k случай человека ──
  const bend = (f, i, k, out = 0) => {
    f.l[i].rotation.set(-k, 0, (i ? 1 : -1) * out);
    f.kn[i].rotation.set(k * 1.98, 0, 0);
  };
  // у кого пакет или сумка, у того всё делает другая рука: полная рука просто висит
  const A = (f, i, x, z, el, tw = 0) => {
    if (f.o.bag) i = 1 - i;
    const s = i ? 1 : -1;
    f.arms[i].rotation.set(x, 0, s * z);
    f.el[i].rotation.set(el, 0, s * tw);
  };
  function dance(f, b, e, t) {
    const h = f.o.h, k = f.pk, act = f.talking ? 'nod' : f.act;
    let hot = e > 0.95 && Math.floor(b / 32 + k * 4) % 3 !== 0; // на дропе заводятся почти все
    if (f.talking || act === 'watch' || act === 'visor') hot = false;
    const kick = Math.pow(1 - (b % 1), 1.6), // удар бочки: присел и пошёл вверх
      sw = Math.sin(b * Math.PI + k * 0.4), // шаг через удар
      half = Math.sin(b * Math.PI * 0.5 + k * 6),
      sip = clamp(Math.sin(t * 0.36 + k * 40) * 9 - 7.4, 0, 1),
      deep =
        (act === 'rave' || act === 'step' || act === 'hype' || hot
          ? 0.34
          : act === 'girl' || act === 'clap'
          ? 0.24
          : 0.1) * (0.45 + 0.55 * e),
      K = 0.05 + deep * kick;
    let side = 0;
    const B = f.body.rotation, H = f.head.rotation;
    bend(f, 0, K, 0.05);
    bend(f, 1, K, 0.05);
    let low = 0.9 * (1 - Math.cos(K)) * h;
    B.set(0.05 + 0.06 * kick, 0, 0);
    H.x += 0.13 * kick * (0.5 + e * 0.5);
    A(f, 0, -0.1, 0.1, -0.3);
    A(f, 1, -0.1, 0.1, -0.3);
    const style = hot && act !== 'door' && f.hold !== 'cig'
      ? (f.o.short === 3 || f.act === 'girl' ? 'girl' : k < 0.5 ? 'rave' : 'hype')
      : act;
    if (style === 'rave') { // шаффл: колено вверх, руки режут воздух
      const i = Math.floor(b) % 2, u = Math.sin((b % 1) * Math.PI) * (0.5 + e * 0.5);
      bend(f, i, K + u * 0.62, 0.06);
      B.set(0.14 + 0.08 * kick, sw * 0.26, sw * 0.05);
      A(f, 0, -1.15 - sw * 0.75, 0.25, -1.25 + sw * 0.4, -0.25);
      A(f, 1, -1.15 + sw * 0.75, 0.25, -1.25 - sw * 0.4, -0.25);
      side = sw * 0.07;
    } else if (style === 'step') { // приставной шаг, кулак качает
      side = half * 0.13;
      f.l[0].rotation.z = -0.1 - half * 0.08;
      f.l[1].rotation.z = 0.1 - half * 0.08;
      B.set(0.1, half * 0.22, -half * 0.07);
      A(f, 0, -0.75 - 0.25 * kick, 0.3, -1.5 + 0.3 * kick, -0.2);
      A(f, 1, -1.9 - 0.55 * kick, 0.12, -1.1 + 0.6 * kick);
    } else if (style === 'hype') { // рука вверх
      side = half * 0.05;
      B.set(0.02 + 0.07 * kick, half * 0.12, half * 0.05);
      const bot = f.hold === 'bottle', i = bot || k < 0.7 ? 1 : 0;
      A(f, i, -2.55 - 0.22 * kick, 0.28 + 0.12 * half, -0.35 - 0.4 * kick);
      A(f, 1 - i, -0.45, 0.2, -1.2 - 0.3 * kick, -0.2);
    } else if (style === 'girl') { // бёдра и плавные руки
      side = half * 0.07;
      f.l[0].rotation.z = -0.07 - half * 0.09;
      f.l[1].rotation.z = 0.07 - half * 0.09;
      B.set(0.03, half * 0.24, half * 0.11);
      const w = Math.sin(b * Math.PI * 0.5 + 1.2 + k), up = hot || Math.sin(b * 0.1 + k * 9) > 0.2;
      A(f, 0, up ? -2.2 - w * 0.3 : -0.5 - w * 0.3, 0.42, up ? -0.95 : -1.2, -0.3);
      if (f.hold && sip > 0) A(f, 1, -0.95 * sip, 0.35 * sip, -0.3 - 1.7 * sip, -0.35 * sip);
      else A(f, 1, up && !f.hold ? -2.1 + w * 0.35 : -0.6 + w * 0.25, 0.4, -1.1, -0.3);
      H.z = -half * 0.12;
    } else if (style === 'clap') { // хлопает на два и четыре
      const c = Math.pow(Math.abs(Math.cos(((b + 1) % 2) * Math.PI * 0.5)), 3);
      side = half * 0.05;
      B.y = half * 0.1;
      for (const i of [0, 1]) A(f, i, -0.95, 0.24 - 0.3 * c, -1.15, -0.55 - 0.28 * c);
    } else if (style === 'drink') {
      side = half * 0.04;
      B.y = half * 0.08;
      A(f, 0, 0.02, 0.1, -0.12);
      A(f, 1, lerp3(-0.35, -0.98, sip), lerp3(0.12, 0.35, sip), lerp3(-1.15, -2.0, sip), -0.35 * sip);
      H.x = lerp3(H.x, -0.38, sip);
    } else if (style === 'joint' || style === 'mouth') { // затянулся, задержал, выдохнул
      const q = (t * 0.17 + k) % 1, u = clamp(Math.min(q * 9, (0.42 - q) * 9), 0, 1);
      side = half * 0.03;
      A(f, 1, -0.4 - 0.6 * u, 0.12 + 0.24 * u, -1.0 - 1.08 * u, -0.42 * u);
      A(f, 0, style === 'mouth' ? -0.05 : -0.3, 0.12, style === 'mouth' ? -0.35 : -0.9, -0.3);
      H.x = lerp3(H.x, u ? 0.02 : -0.2, 0.7);
      if (q > 0.5 && q < 0.62 && near < 24 && (f.pf || 0) < t) {
        f.pf = t + (lite ? 0.22 : 0.1);
        const g = f.g.position, a = f.a + f.head.rotation.y;
        api.smoke(
          g.x + Math.sin(a) * 0.17,
          g.y + 1.56 * h,
          g.z + Math.cos(a) * 0.17,
          Math.sin(a) * 0.55,
          Math.cos(a) * 0.55,
        );
      }
    } else if (style === 'arms') { // руки на груди, кивает
      B.y = half * 0.05;
      A(f, 0, -0.62, -0.06, -1.62, -0.98);
      A(f, 1, -0.7, -0.06, -1.55, -0.98);
    } else if (style === 'laugh') { // согнулся от смеха
      const u = 0.5 + 0.5 * Math.sin(t * 0.8 + k), j = Math.sin(t * 17) * 0.02 * u;
      B.set(0.42 + 0.3 * u + j, 0.1, 0);
      A(f, 0, -0.72, -0.02, -1.35, -0.75);
      A(f, 1, -0.9, 0.12, -0.9);
      H.x = -0.2 + j * 2;
    } else if (style === 'visor') { // ладони козырьком: смотрит, кто там идёт
      const u = Math.sin(t * 0.3) > -0.4 ? 1 : 0;
      f.vz = (f.vz ?? 1) + (u - (f.vz ?? 1)) * 0.06;
      for (const i of [0, 1]) A(f, i, -0.3 - 1.25 * f.vz, 0.1 + 0.22 * f.vz, -0.5 - 1.62 * f.vz, -0.5 * f.vz);
      side = half * 0.03;
    } else if (style === 'door') { // в дверях, бутылкой в такт
      side = half * 0.04;
      B.set(0.03, half * 0.12, half * 0.06);
      A(f, 0, -0.55, 0.36, -1.7, -0.7);
      A(f, 1, sip ? -0.95 * sip : -0.8 - 0.25 * kick, 0.24, sip ? -0.4 - 1.6 * sip : -1.3, -0.2 * sip);
    } else if (style === 'watch') { // дед с пакетом: качает головой
      B.set(0.12, 0, 0);
      A(f, 0, 0.32, -0.02, -0.95, -0.9);
      A(f, 1, 0.32, -0.02, -0.95, -0.9);
      H.y += Math.sin(t * 1.4) * 0.12 * (Math.sin(t * 0.3) > 0 ? 1 : 0);
      low *= 0.3;
    } else if (f.hold === 'bottle') {
      A(f, 1, lerp3(-0.3, -0.98, sip), lerp3(0.1, 0.35, sip), lerp3(-1.05, -2.0, sip), -0.35 * sip);
      H.x = lerp3(H.x, -0.38, sip);
      side = half * 0.03;
    }
    if (f.cry && f.cry[1] > t && !f.hold && !['arms', 'joint', 'mouth', 'watch'].includes(style)) {
      const w = f.cry[0] === 'whistle'; // свистит в два пальца или кричит в ладони
      A(f, 1, w ? -0.98 : -1.05, w ? 0.3 : 0.2, -2.06, -0.42);
      if (!w) A(f, 0, -1.05, 0.2, -2.06, -0.42);
      H.x = -0.14;
    }
    if (f.o.bag) A(f, 0, 0.02 + 0.03 * half, 0.13, -0.1);
    f.g.position.y -= low;
    f.g.position.x += Math.cos(f.a) * side;
    f.g.position.z -= Math.sin(f.a) * side;
    f.head.rotation.z ||= 0;
  }
  const lerp3 = (a, b, k) => a + (b - a) * k;

  // ── уложенных уносят, когда никто не видит, и через минуту человек снова на месте ──
  const back = (f) => {
    f.gone = false;
    f.dead = 0;
    f.down = f.mood = f.task = null;
    f.hits = 0;
    f.hp = undefined;
    f.back = 0;
    f.m = 0;
    f.away = 0;
    f.g.position.set(f.stand.x, world.height(f.stand.x, f.stand.z, (f.stand.y ?? 0.7) + 0.3), f.stand.z);
    f.a = f.stand.a;
    f.c[0] = f.stand.x;
    f.c[1] = f.stand.z;
    f.c[2] = 0.24;
    life.suit(f);
    f.g.rotation.set(0, f.a, 0);
    for (const o of [...f.l, ...f.arms, ...f.kn, ...f.el, f.head]) o.rotation.set(0, 0, 0);
  };
  const host = () => {
    let b = null;
    for (const f of men) {
      if (f.gone || f.down || f.mood || !f.g.visible || !tough(f)) continue;
      const g = f.g.position, d = Math.hypot(g.x - p.x, g.z - p.z);
      if (d < 7 && (!b || d < b.d)) b = { f, d };
    }
    return b?.f;
  };
  const angry = () => men.some((f) => f.mood?.k === 'mad' && !f.down);
  const drink = () => {
    if (cup > 0) return;
    cup = 1.6;
    trip.n++;
    trip.drunk = Math.min(1, trip.drunk + 0.24);
    audio.hit('clink', p);
    const f = host();
    if (f) talk.over(f, pick(CHEERS));
    api.did?.('drink');
    if (trip.drunk > 0.97 && trip.n > 5) {
      trip.n = 2;
      say('перебрал');
      setTimeout(() => api.fall(), 900);
      return;
    }
    say(
      [
        'бахнул с пацанами',
        'хорошо пошла',
        'ещё одна',
        'земля качается',
        'может, хватит?',
        'ноги не свои',
      ][Math.min(5, trip.n - 1)],
    );
  };
  const puff = () => {
    if (cup > 0) return;
    cup = 1.8;
    trip.high = Math.min(1, trip.high + 0.45);
    audio.hit('match', p);
    const f = host();
    if (f) talk.over(f, pick(PUFF));
    api.cough();
    say(trip.high > 0.8 ? 'накрыло' : 'дунул');
  };
  const spot = (x, z, rad, label, act) =>
    life.spots.push({ x, z, y: () => 0, rad, label: () => label, test: () => cup <= 0 && !angry() && !!host(), act });
  if (table) spot(table[0], table[1], 1.7, 'бухнуть с пацанами', drink);
  {
    const a = partyAt(-3.6, 12.5), b = partyAt(-5.7, 10.2);
    spot(a[0], a[1], 0.95, 'дунуть за компанию', puff);
    if (!lite) spot(b[0], b[1], 0.8, 'дунуть за компанию', puff);
  }
  // из разговора: налить, дать дунуть, нарваться
  talk.party = (k, f) => {
    if (k === 'drink') drink();
    else if (k === 'puff') puff();
    else if (k === 'fight') brawl(f, 4);
  };
  // задел одного: подписываются остальные мужики, но не вся толпа разом
  function brawl(f, n = 5) {
    const g = f.g.position;
    let k = 0;
    if (!f.down && tough(f)) {
      life.mood(f, 'mad', 16);
      k++;
    }
    const L = men.filter((e) => e !== f && !e.down && !e.gone && tough(e) && e.act !== 'watch').map((
      e,
    ) => [Math.hypot(e.g.position.x - g.x, e.g.position.z - g.z), e]).filter((e) => e[0] < 15).sort((a, b) =>
      a[0] - b[0]
    );
    for (const [, e] of L) {
      if (k >= n) break;
      if (e.mood?.k === 'mad') {
        k++;
        continue;
      }
      life.mood(e, 'mad', 15 + Math.random() * 4);
      if (k++ < 2) setTimeout(() => e.down || talk.over(e, pick(MAD)), 300 + k * 700);
    }
  }
  life.party = (f) => brawl(f);

  const col = new THREE.Color();
  return {
    trip,
    techno,
    crowd,
    men,
    get near() {
      return near;
    },
    update(dt, t, cam, night, inside) {
      cup = Math.max(0, cup - dt);
      trip.drunk = Math.max(0, trip.drunk - dt / 95);
      trip.high = Math.max(0, trip.high - dt / 75);
      if (trip.drunk <= 0) trip.n = 0;
      if (!table) return;
      const dx = table[0] - cam.x, dz = table[1] - cam.z, far = cam.y > 55; // в магазине и в квартире музыка глухая
      near = Math.hypot(dx, dz);
      if (far) near = Math.max(near, 60);
      const yaw = api.yaw(), side = near > 0.5 ? (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(near, 1) : 0;
      techno.update(
        audio.on && !!audio.tap.c && document.visibilityState === 'visible',
        near,
        clamp(side, -1, 1),
        inside,
        trip.high,
      );
      if (stage.ufo) { // тарелка висит и чуть покачивается
        const u = stage.ufo, [x, y, z] = u.userData.home;
        u.visible = near < 420;
        if (u.visible) {
          u.position.set(x + Math.sin(t * 0.21) * 1.6, y + Math.sin(t * 0.53) * 0.7, z + Math.cos(t * 0.17) * 1.6);
          u.rotation.x = 0.52 + Math.sin(t * 0.4) * 0.03;
          u.rotation.z = Math.sin(t * 0.33) * 0.04;
          for (const o of u.children) o.rotation.y = t * 0.25;
        }
      }
      if (near > 130) {
        for (const q of stage.spots) q.o.visible = false;
      } else {
        const { b, e } = techno.at(t), kick = Math.pow(1 - (b % 1), 2.2);
        for (const o of stage.cones) o.scale.setScalar(1 + 0.05 * kick * e);
        for (const q of stage.spots) { // цветомузыка: пятна ездят по асфальту, вспышка на бочку
          const a = b * 0.39 + q.k * 2.1, [x, z] = partyAt(-1.5 + Math.sin(a) * 7.5, 9.6 + Math.cos(a * 1.31) * 3.2);
          q.o.visible = night > 0.25;
          q.o.position.set(x, 0.05, z);
          q.o.scale.set(4.6, 1, 4.6);
          q.o.material.opacity = night * (0.22 + 0.6 * kick) * e;
          q.b.material.color.copy(col.copy(q.col).multiplyScalar(0.35 + 1.6 * kick));
        }
        for (const f of men) {
          if (
            f.late || f.gone || f.down || f.mood || f.task || f.skipPose || !f.g.visible || f.back || f.m > 0.06 ||
            !f.body
          ) continue;
          arm(f);
          const g = f.g.position;
          if (Math.hypot(g.x - cam.x, g.z - cam.z) < 60) dance(f, b, e, t);
        }
      }
      for (const f of men) {
        if (f.late || f.med) continue;
        if (!(f.dead || f.gone)) {
          f.away = 0;
          continue;
        }
        f.away = (f.away || 0) + dt;
        if (f.away > 45 && near > 48 && life.load?.f !== f) back(f);
      }
      {
        const calm = !angry() && near < 75,
          L = calm ? men.filter((f) => !f.late && !f.gone && !f.down && !f.mood && f.g.visible && f.body) : [],
          { b, F } = techno.at(t);
        const live = audio.on && !!audio.tap.c && document.visibilityState === 'visible';
        crowd.update(dt, live, near, L, b, F, (f, k, s) => (f.cry = [k, t + s]), table[0], 1.6, table[1]);
      }
      if (near < 17 && !angry() && !talk.on && (shout -= dt) <= 0) {
        shout = 14 + Math.random() * 16;
        const L = men.filter((f) => !f.gone && !f.down && !f.mood && f.g.visible && f.head);
        const f = L.length && pick(L);
        if (f) talk.over(f, pick(LINES[f.o.party === 19 ? 'ded' : tough(f) ? 'man' : 'woman']));
      }
      if (near < 22 && !told && !audio.on && api.live()) {
        told = true;
        say('тут техно: включи звук в настройках');
      }
    },
    // как ведёт пьяного и накуренного: поворот головы, крен, угол обзора
    sway(t) {
      const { drunk: d, high: h } = trip;
      return {
        yaw: (Math.sin(t * 0.83) * 0.2 + Math.sin(t * 1.9) * 0.08) * d,
        pitch: Math.sin(t * 1.21) * 0.05 * d,
        roll: Math.sin(t * 0.62) * 0.1 * d + Math.sin(t * 0.31) * 0.03 * h,
        fov: Math.sin(t * 0.47) * 5 * d + (8 + Math.sin(t * 0.29) * 5) * h,
        blur: d * 1.1 + h * 0.4,
        sat: 1 + h * 0.55 - d * 0.1,
      };
    },
  };
}
