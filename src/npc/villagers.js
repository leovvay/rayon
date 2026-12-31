import { VILLAGE } from '../characters/residents.js';
import { Q } from '../core/quality.js';
import { S } from '../core/seasons.js';
import { FRONT_SEAT, LIFE } from '../world/village-plot.js';
import { kindOf } from './talk.js';

// Жители города, где у каждого дома огород. Людей немного, а город большой, поэтому они живут там, где гуляет игрок:
// остался далеко за спиной, значит вышел в ближнем дворе, но не на глазах. Кто в огороде, кто у калитки, кто на лавке.
const CELL = 40, REACH = Q.by(82, 64, 42, 36); // дальше людей на этом устройстве не видно
const field = (L) => {
  const M = new Map();
  for (const q of L) {
    const k = Math.floor(q.x / CELL) * 4096 + Math.floor(q.z / CELL);
    (M.get(k) || M.set(k, []).get(k)).push(q);
  }
  return (x, z, R) => {
    const out = [];
    for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) {
      for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) {
        for (const q of M.get(i * 4096 + j) || []) if (Math.hypot(q.x - x, q.z - z) < R) out.push(q);
      }
    }
    return out;
  };
};
const pick = (L) => L[Math.floor(Math.random() * L.length)];

const SAY = {
  baba: [
    'Бульба сёлета добрая!',
    'Кур моих не видал?',
    'Жук этот колорадский замучил…',
    'Ты чей будешь, голубок?',
    'Ой, спина моя, спина.',
  ],
  ded: ['Дождя бы.', 'Здорово, хлопче!', 'Рыба на канале клюёт, во такая.', 'Раньше и трава зеленее была.'],
  man: ['Здорово, земляк.', 'Трактор опять встал.', 'Сено бы до дождя убрать.', 'Чего смотришь, бери тяпку.'],
  host: [
    'Проходите, чай как раз заварила.',
    'Собаки не кусаются, только залижут.',
    'К речке по тропинке, через лес. Там песок.',
    'Яблоки берите, всё равно падают.',
  ],
  woman: ['Молоко свежее, кому молока!', 'Огурцы пошли, не успеваю крутить.', 'Корову мою не видели?'],
};
const WINTER = {
  baba: ['Ой, скользко, голубок, не упади.', 'Печку протопила, хорошо!'],
  ded: ['Мороз крепчает.', 'Снегу намело, во!'],
  man: ['Опять снег кидать.', 'Машина не заводится, мороз.'],
  host: ['Заходите греться, печка топится.', 'Собаки снег увидели, теперь не загонишь.'],
  woman: ['Дров бы принести.', 'Ну и холодина!'],
};

export function makeVillage({ city, world, near0 }) {
  const { spots } = city.farm, n = Q.by(0, 1, 2, 3);
  // у магазина: сбоку от двери, чтобы не стоять в проходе
  const shop = city.stores.map((q) => ({
    x: q.x + q.nx * 3.6 + q.nz * 3,
    z: q.z + q.nz * 3.6 - q.nx * 3,
    a: Math.atan2(q.nx, q.nz),
  }));
  // в центре вместо калиток подъезды пятиэтажек, и лавки там свои
  const out = (x) => x > city.area.x0,
    porch = city.doors.filter((q) => !q[4] && out(q[0])).map(([x, z, nx, nz]) => ({
      x: x + nx * 5.2 + nz * 2.4,
      z: z + nz * 5.2 - nx * 2.4,
      a: Math.atan2(nx, nz),
    })),
    blocks = city.seats.filter((q) => out(q[0])).map(([x, z, nx, nz]) => ({
      x,
      z,
      a: Math.atan2(nx, nz),
      t: [nz, -nx],
    }));
  const at = {
    dig: field(spots.dig),
    gate: field([...spots.gate, ...porch]),
    bench: field([...spots.bench, ...blocks]),
    shop: field(shop.filter((q) => out(q.x))),
    hens: field(spots.hens),
    graze: field(spots.graze),
    pigs: field(spots.pigs.length ? spots.pigs : spots.hens),
  };
  // дорожки: у улиц идут по обочине, с двух сторон
  const ways = [];
  for (const q of city.roads) {
    if (q.door || q.p.every((v) => v[0] < city.area.x0)) continue;
    if (q.c > 2) {
      ways.push(q.p);
      continue;
    }
    for (const s of [-1, 1]) {
      const o = s * (q.w / 2 + (q.w > 4.5 ? 0.9 : -0.5));
      ways.push(q.p.map((v, i) => {
        const a = q.p[Math.max(0, i - 1)],
          b = q.p[Math.min(q.p.length - 1, i + 1)],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [v[0] - ((b[1] - a[1]) / l) * o, v[1] + ((b[0] - a[0]) / l) * o];
      }));
    }
  }
  const close = (P) => P.some((v) => Math.hypot(v[0] - near0[0], v[1] - near0[1]) < 260);
  // компании: каждая стоит вместе и вместе переезжает
  const cut = (L, k) => L.slice(0, Math.max(1, k));
  const units = [
    ...cut(VILLAGE.dig, [4, 3, 2, 1][n]).map((k) => ({ v: 'dig', who: [k] })),
    ...cut(VILLAGE.gate, [3, 2, 1, 1][n]).map((who) => ({ v: 'gate', who })),
    ...cut(VILLAGE.shop, [2, 1, 1, 1][n]).map((who) => ({ v: 'shop', who: n ? who.slice(0, 2) : who })),
  ];
  const stands = [], seats = [];
  for (const u of units) {
    u.at = u.who.map((k) =>
      stands.push({
        x: near0[0],
        z: 1e5,
        a: 0,
        k,
        talk: u.v !== 'dig',
        pose: u.v === 'dig' ? 'dig' : undefined,
        u,
      }) && stands.at(-1)
    );
  }
  const benches = cut(VILLAGE.bench, [2, 2, 1, 1][n]).map((L) => ({
    v: 'bench',
    at: L.map((k) => seats.push({ x: near0[0], z: 1e5, a: 0, k, village: 1 }) && seats.at(-1)),
  }));
  units.push(...benches);
  if (LIFE) seats.push({ ...FRONT_SEAT, k: VILLAGE.host }); // хозяйка дома сидит на ступеньках

  // место для компании: недалеко, никого рядом, при ходьбе не на глазах
  const choose = (u, p, hidden, jump, busy) => {
    const v = u.v === 'dig' && S.k === 'winter' ? 'gate' : u.v, L = at[v](p.x, p.z, REACH);
    for (let i = 0; i < 14 && L.length; i++) {
      const q = pick(L), d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < (jump ? 7 : Math.min(24, REACH * 0.45)) || (!jump && !hidden(q.x, q.z)) || busy(q, u)) continue;
      return q;
    }
    return null;
  };
  // расставить людей компании вокруг места
  const seat = (u, q) => {
    u.x = q.x;
    u.z = q.z;
    if (u.v === 'bench') {
      const [tx, tz] = q.t, m = u.at.length;
      u.at.forEach((s, i) =>
        Object.assign(s, { x: q.x + tx * (i - (m - 1) / 2) * 0.72, z: q.z + tz * (i - (m - 1) / 2) * 0.72, a: q.a })
      );
      return;
    }
    const m = u.at.length, turn = Math.random() * 6.28;
    u.at.forEach((s, i) => {
      if (m === 1) return Object.assign(s, { x: q.x, z: q.z, a: q.a });
      const a = turn + (i / m) * 6.283,
        R = m > 2 ? 0.85 : 0.58,
        k = { x: q.x + Math.sin(a) * R, y: 0, z: q.z + Math.cos(a) * R };
      world.resolve(k, 0.3);
      Object.assign(s, { x: k.x, z: k.z, a: a + Math.PI + 0.12 });
    });
  };
  const crowded = (q, u) => units.some((e) => e !== u && e.x !== undefined && Math.hypot(e.x - q.x, e.z - q.z) < 7);
  {
    const p = { x: near0[0], z: near0[1] };
    for (const u of units) {
      const q = choose(u, p, () => true, true, crowded);
      if (q) seat(u, q);
    }
  }
  const inside = ways.filter(close);
  return {
    walk: cut(VILLAGE.walk, [16, 13, 9, 6][n]),
    paths: inside.filter((P) => city.clear(P)),
    wide: ways.filter((P) => !close(P)),
    stands,
    seats,
    herd: { dog: LIFE.dog, yard: LIFE.yard, near: (kind, x, z, R) => at[kind](x, z, R) },
    // дальше каждый кадр: api {p, cam, yaw, dark}, life, talk
    run({ life, talk, api }) {
      const of = new Map();
      for (const f of life.folk) if (f.stand?.u) of.set(f.stand, f);
      const sit = life.sitters.filter((f) => f.village);
      seats.forEach((s, i) => of.set(s, s.k === VILLAGE.host ? life.sitters.find((f) => f.o.host) : sit[i]));
      const men = (u) => u.at.map((s) => of.get(s)).filter(Boolean);
      const settle = (u) => {
        for (const s of u.at) {
          const f = of.get(s);
          if (!f) continue;
          if (u.v === 'bench') {
            f.a = s.a;
            f.g.position.set(s.x, world.height(s.x, s.z, 1) + 0.55 - 0.9 * f.o.h, s.z);
            f.g.rotation.y = s.a;
            continue;
          }
          if (f.gone) continue; // ещё не слеплен: выйдет сразу на новое место
          f.c[0] = s.x;
          f.c[1] = s.z;
          f.a = s.a;
          f.back = 0;
          f.cadence = null;
          f.g.position.set(s.x, world.height(s.x, s.z, 1), s.z);
        }
      };
      for (const u of units) settle(u);
      let wait = 0, turn = 0, hush = 8, lx = api.p.x, lz = api.p.z;
      const hidden = (x, z) => {
        const dx = x - api.cam.x, dz = z - api.cam.z, d = Math.hypot(dx, dz) || 1, a = api.yaw();
        return d > 95 || (dx * -Math.sin(a) + dz * -Math.cos(a)) / d < 0.3;
      };
      return (dt) => {
        const { p } = api;
        if ((wait -= dt) < 0) {
          wait = 0.25;
          const jump = Math.hypot(p.x - lx, p.z - lz) > 110;
          lx = p.x;
          lz = p.z;
          for (let i = 0; i < (jump ? units.length : 1); i++) {
            const u = units[turn++ % units.length], L = men(u);
            const far = u.x === undefined || Math.hypot(u.x - p.x, u.z - p.z) > REACH + 8;
            if (!far || L.some((f) => f.down || f.mood || f.task || f.talking || f.med)) continue;
            if (!jump && L.some((f) => f.g.visible && !f.gone && !hidden(f.g.position.x, f.g.position.z))) continue;
            const q = choose(u, p, hidden, jump, crowded);
            if (!q) continue;
            seat(u, q);
            settle(u);
          }
        }
        // словом перекинутся, когда проходишь мимо
        if ((hush -= dt) < 0) {
          hush = 3;
          const L = [...of.values()].filter((f) =>
            f && !f.gone && !f.down && !f.mood && !f.talking && f.o.rural &&
            Math.hypot(f.g.position.x - p.x, f.g.position.z - p.z) < 9
          );
          if (!L.length) return;
          const f = pick(L), book = S.k === 'winter' ? WINTER : SAY;
          hush = 13 + Math.random() * 12;
          talk.over(f, pick(book[f.o.host ? 'host' : kindOf(f)] || book.man));
        }
      };
    },
  };
}
