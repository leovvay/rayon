import { clamp } from '../core/utils.js';

// Розыск: свидетели зовут патруль, наряд приезжает на машине. Сначала двое, потом трое, четверо, дальше по две машины.
// Скрылся с глаз и переждал: звёзды гаснут. Из воздуха никто не берётся: сколько село в машину, столько и вылезет.
const HEAT = {
    gun: 0.8,
    down: 0.7,
    hit: 0.5,
    knife: 0.95,
    run: 1.2,
    boom: 2,
    car: 0.35,
    cop: 1.75,
    call: 1,
    steal: 0.6,
    jack: 0.9,
    rob: 0.9,
    till: 1.9,
    pee: 0.75,
  },
  PETTY = { pee: 1, hit: 1, car: 1, steal: 1 }, // мелочь: важна, только если увидел патрульный
  WAVES = [[2], [3], [4], [3, 3], [4, 4]],
  // кто приезжает: с каждым нарядом на ступень выше, но не выше, чем заработал звёздами
  RANK = ['uaz', 'buh', 'sev', 'quiet', 'army', 'tigr'],
  TOP = [0, 0, 1, 2, 3, 5],
  LOW = [0, 0, 0, 1, 2, 3],
  UNIT = { sev: 'sev', quiet: 'quiet', army: 'mil', tigr: 'mil' },
  RAM = {
    buh: 'буханка тебя сбила',
    sev: 'семёрка тебя сбила',
    quiet: 'тебя сбил Отдел тишины',
    army: 'военные тебя сбили',
    tigr: 'броневик тебя сбил',
  };
export function makeLaw({ autos, life, world, nav, talk, audio, say, api }) {
  const car = autos.cars.find((o) => o.tag === 'uaz'),
    G = (g) => life.folk.filter((f) => f.o.gear === g),
    cops = G('cop').filter((f) => !f.o.riot && !f.o.wave),
    riot = life.folk.filter((f) => f.o.riot || f.o.wave), // все, кого привозят
    tih = G('tih').filter((f) => !f.o.wave),
    TAG = { law: 1 },
    A = api.p;
  const unit = (car, main = false) => ({
      car,
      main,
      crew: [],
      st: main ? 'post' : 'idle',
      t0: 0,
      path: null,
      pi: 0,
      re: 0,
      stuck: 0,
      rev: 0,
      fails: 0,
      block: 0,
      off: null, // куда уезжать
    }),
    M = unit(car, true),
    U = [M, ...autos.cars.filter((o) => o.tag === 'patrol').map((o) => unit(o))];
  M.crew = cops.filter((f) => f.stand && Math.hypot(f.stand.x - car.home.x, f.stand.z - car.home.z) < 8);
  let heat = 0,
    unseen = 0,
    boomT = -9,
    clock = 0,
    bustT = 0,
    tick = 0,
    last = { x: 0, z: 0 };
  const calls = [];
  let rank = 0, waveT = 0, sent = 0, calm = 0, quiet = 0, rung = 0;
  let tour = null, tourT = 45; // патруль: точки объезда и когда выезжать
  const mode = () => api.mode?.() ?? 1,
    MORE = [0, 1, 3, 4, 5, 7]; // сколько нарядов пришлют за столько звёзд
  const stars = () => Math.min(5, Math.floor(heat + 0.3)),
    dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    pos = (f) => f.g.position,
    free = (u) => {
      const o = u.car;
      return !o.wreck && !o.burning && life.ride !== o && (!o.by || o.by === TAG) && o.hp > 5;
    };
  const all = [...cops, ...riot],
    out = () => all.filter((f) => !f.gone),
    on = (u) => u.crew.filter((f) => !f.gone),
    riding = (u) => (u.st === 'drive' && free(u) ? u.crew.filter((f) => f.gone) : []);
  const body = (f) => {
    if (f.dead && f.down) life.bury?.(f);
  }; // убитый остаётся лежать, а на его место придёт другой
  const hide = (f) => {
    body(f);
    f.gone = true;
    f.mood = null;
    f.down = null;
    f.talking = false;
    pos(f).set(0, -500, 0);
    f.c[0] = 1e6;
    f.g.visible = false;
  };
  const show = (f, x, z, y = car.pos.y) => {
    body(f);
    const q = { x, y: y + 0.3, z };
    world.resolve(q, 0.3);
    f.gone = false;
    f.dead = 0;
    f.down = null;
    f.mood = null;
    f.hp = undefined;
    f.stag = 0;
    f.m = 0;
    life.suit(f);
    f.g.rotation.order = 'XYZ';
    for (const o of [...f.l, ...f.arms, ...f.kn, ...f.el, f.head]) o.rotation.set(0, 0, 0);
    f.g.rotation.set(0, f.a, 0);
    pos(f).set(q.x, world.height(q.x, q.z, y + 0.4), q.z);
    f.c[2] = 0.24;
    f.back = 0;
  };
  const vanish = (u) => {
    for (const f of u.crew) if (!f.down) hide(f);
    u.crew = [];
    u.st = 'idle';
    if (life.ride === u.car) return;
    if (u.car.by === TAG) u.car.by = null;
    u.car.beam = 0;
    autos.renew(u.car);
  };
  const post = () => {
    for (const f of cops) {
      body(f);
      f.dead = 0;
      f.hp = undefined;
      f.gone = false;
      f.mood = null;
      f.down = null;
      f.back = 0;
      f.c[2] = 0.24;
      f.g.rotation.set(0, f.a, 0);
      pos(f).set(f.stand.x, pos(f).y < -99 ? 0 : pos(f).y, f.stand.z);
    }
    for (const f of riot) hide(f);
    for (const f of tih) {
      if (f.mood?.law) {
        f.mood = null;
        f.back = 0;
      }
    }
    M.crew = cops.filter((f) => f.stand && dist(f.stand, car.home) < 8);
    M.st = 'post';
    M.path = null;
    tour = null;
    tourT = clock + 60 + Math.random() * 60;
    if (car.by === TAG) car.by = null;
  };
  // спокойный объезд района: три точки на дорогах, потом назад на место
  const patrol = () => {
    if (clock < tourT || !mode() || !nav.N.length) return;
    tourT = clock + 20;
    if (!free(M) || M.crew.some((f) => f.gone || f.down || f.dead || f.talking || dist(pos(f), A) < 5)) return;
    const L = nav.around(car.home.x, car.home.z, 230).filter((i) => nav.N[i].main && dist(nav.N[i], car.home) > 60);
    if (L.length < 3) return;
    // только точки, куда ехать недалеко: в объезд через полгорода не гоняем
    const way = (a, b) => {
      const w = nav.route(a.x, a.z, b.x, b.z, true);
      return w ? w.reduce((m, q, i) => m + (i ? Math.hypot(q[0] - w[i - 1][0], q[1] - w[i - 1][1]) : 0), 0) : 1e9;
    };
    const T = [];
    for (let i = 0, at = car.home; i < 14 && T.length < 3; i++) {
      const k = nav.N[L[Math.floor(Math.random() * L.length)]];
      if (dist(at, k) < 40 || way(at, k) > 420 || way(k, car.home) > 480) continue;
      T.push(at = k);
    }
    if (!T.length) return;
    tour = T;
    M.st = 'board';
    M.t0 = clock;
  };
  const park = () => {
    if (free(M)) {
      car.pos.copy(car.home);
      car.a = car.a0;
      car.vx =
        car.vz =
        car.w =
        car.v =
        car.st =
          0;
      car.pos.y = world.height(car.pos.x, car.pos.z, 1);
      autos.promote(car);
      autos.rest(car);
    }
    post();
  };
  const law = {
    get stars() {
      return stars();
    },
    get heat() {
      return heat;
    },
    get hot() {
      return unseen < 1.5;
    },
    get state() {
      return M.st;
    },
    get rank() {
      return RANK[rank];
    },
    get wave() {
      return sent;
    },
    units: U,
    car,
    cops,
    riot,
    tih,
    // преступление: видит патруль, сразу; видят люди, звонят; никто не видел, ничего не было
    crime(kind, at, victim = null) {
      if (!api.live() || !mode() || victim?.o?.undead) return;
      if (clock < quiet && kind !== 'cop' && kind !== 'gun' && kind !== 'boom') return;
      if (kind === 'boom') {
        if (clock - boomT < 2.5) {
          if (heat) heat = Math.min(5.2, heat + 0.4);
          return;
        }
        boomT = clock;
      }
      if (victim?.o?.gear) kind = 'cop';
      const v = HEAT[kind] || 0.3;
      if (
        kind === 'cop' || (M.st === 'patrol' && dist(car.pos, at) < 45 && clear(car.pos, at)) ||
        out().some((f) => !f.down && pos(f).y > -99 && dist(pos(f), at) < 45 && clear(pos(f), at))
      ) {
        add(v);
        return;
      }
      if (PETTY[kind]) return;
      const R = kind === 'boom' ? 90 : 28,
        w = [...life.folk, ...life.sitters].find((f) =>
          f !== victim && !f.gone && !f.down && !f.o.kid && !f.stand?.y && Math.abs(pos(f).y - at.y) < 4 &&
          dist(pos(f), at) < R
        );
      if (!w) return;
      // один звонок на всё, что рядом. Свидетеля успел положить: никто и не позвонил
      const c = calls.find((c) => c.w);
      if (c) {
        c.v = Math.min(2.2, Math.max(c.v, v) + 0.15);
        return;
      }
      if (clock < rung) return;
      rung = clock + 14;
      calls.push({ t: clock + 5, v, w });
      setTimeout(
        () =>
          !w.down && talk.over(
            w,
            ['Алло, патруль?', 'Дежурный? Тут бандит!', 'Всё, звоню в патруль!'][Math.floor(Math.random() * 3)],
          ),
        1300,
      );
    },
    call() {
      calls.push({ t: clock + 1.5, v: 0 });
      add(HEAT.call);
    },
    add: (v) => add(v),
    clear(quiet) {
      if (heat && !quiet) {
        say('оторвался, розыск снят');
        api.news('lost');
      }
      heat = 0;
      unseen = 0;
      calls.length = 0;
      bustT = 0;
      sent = 0;
      rank = 0;
      calm = 0;
      rung = 0;
    },
    // сдался: стволы опускают, садятся в машину и уезжают; минуту на мелочи не смотрят
    peace() {
      const on = heat > 0 || out().concat(tih).some((f) => f.mood?.law);
      law.clear(true);
      quiet = clock + 60;
      for (const f of riot) if (!f.gone && !f.down && dist(pos(f), A) > 30) hide(f);
      return on;
    },
    reset() {
      law.clear(true);
      for (const u of U) if (!u.main) vanish(u);
      park();
    },
    // убили прямо в машине: водитель упал на руль, остальные выскакивают
    lost(o, who, k) {
      const u = U.find((q) => q.car === o), f = u?.crew.find((q) => q.gone && q.o === who);
      if (!f) return false;
      u.crew = u.crew.filter((q) => q !== f);
      if (!k || !u.crew.length) {
        o.vx *= 0.6;
        o.vz *= 0.6;
        unload(u);
      }
      return true;
    },
    // кто сейчас в машине
    aboard: (o) => {
      const u = U.find((u) => u.car === o);
      return u && free(u) && o.by === TAG ? u.crew.filter((f) => f.gone).map((f) => f.o) : [];
    },
    update(dt, t) {
      clock += dt;
      tick -= dt;
      for (let i = calls.length - 1; i >= 0; i--) {
        if (clock > calls[i].t) {
          const { v, w } = calls[i];
          if (v && !w?.down && !w?.gone) add(v, 2.6);
          calls.splice(i, 1);
        }
      }
      const n = stars(), P = { x: A.x, y: A.y, z: A.z }, hid = api.hidden();
      if (M.st === 'post' && !n && U.every((u) => u.main || u.st === 'idle')) return patrol();
      // видят ли
      const eyes = out().concat(tih.filter((f) => f.mood?.law)).filter((f) => !f.down).map(pos);
      for (const u of U) if (u.st === 'drive' || u.st === 'patrol') eyes.push(u.car.pos);
      const saw = !hid && eyes.some((q) => {
        const d = dist(q, P);
        return Math.abs(q.y - P.y) < 9 && (d < 7 || (d < 48 && clear(q, P)));
      });
      if (saw) {
        unseen = 0;
        last = { x: P.x, z: P.z };
      } else unseen += dt * ((!sent || U.some((u) => u.st === 'drive')) && n && dist(A, last) < 70 ? 0.2 : 1);
      if (n && unseen > (mode() > 1 ? 9 + n * 4 : 6 + n * 2.5) && !calls.length) law.clear();
      if (!mode() && heat) law.clear(true);
      const near = [...out(), ...tih].filter((f) => !f.down && f.mood?.law && dist(pos(f), A) < 110).length,
        army = out().filter((f) => !f.down && f.mood?.law && dist(pos(f), A) < 110).length,
        come = U.some((u) => u.st === 'drive' || u.st === 'board'),
        last1 = sent >= MORE[n] && mode() < 2;
      if (n && !come && !near && last1 && !calls.length) {
        if ((calm += dt) > 7) {
          law.clear(true);
          say('отбился, больше никого не пришлют');
        }
      } else calm = 0;
      if (tick <= 0) {
        tick = 0.25;
        orders(n);
      }
      for (const u of U) {
        if (u.st === 'drive' || u.st === 'home' || u.st === 'patrol' || u.st === 'leave') drive(u, dt, n);
        const o = u.car;
        if (u.st !== 'idle' && life.ride !== o && (!o.by || o.by === TAG)) {
          o.beam = n && !o.wreck && u.st !== 'post' ? (u.st === 'drive' ? 2 : 1) : 0;
        }
      }
      // следующий наряд: когда прошлый кончился, а при больших звёздах раньше
      if (n && !come && !last1 && army <= (n > 3 ? 1 : 0) && unseen < 14) {
        if ((waveT -= dt) <= 0) {
          send(WAVES[Math.min(sent, WAVES.length - 1)]);
          waveT = mode() > 1 ? 4 : 9;
        }
      }
      // приняли: лежишь, а наряд рядом
      if (n && api.lying() && out().concat(tih).some((f) => !f.down && f.mood?.law && dist(pos(f), P) < 2.2)) {
        bustT += dt;
        if (bustT > 0.9) {
          bustT = 0;
          api.busted(n);
        }
      } else bustT = Math.max(0, bustT - dt);
    },
  };
  // кто может сесть в машину: свободные, а павшие только когда уже стали телом
  const spare = (rough, unit) =>
    riot.filter((f) =>
      f.o.unit === unit && f.gone && !f.med && life.load?.f !== f &&
      !U.some((u) => u.st !== 'idle' && u.crew.includes(f))
    )
      .sort((a, b) => ((a.o.riot | 0) - (b.o.riot | 0)) * (rough ? -1 : 1));
  // дорога, откуда выезжать: далеко, из виду
  const road = () => {
    for (const [a, b] of [[95, 190], [70, 260]]) {
      const L = nav.around(A.x, A.z, b).filter((i) => nav.N[i].main && dist(nav.N[i], A) > a);
      for (let i = 0; i < 30 && L.length; i++) {
        const k = nav.N[L[Math.floor(Math.random() * L.length)]];
        if (!clear(k, A) && !U.some((u) => u.st !== 'idle' && dist(u.car.pos, k) < 14)) return k;
      }
    }
    return null;
  };
  const start = (u, k) => {
    const o = u.car, z = nav.N[k.e.find((e) => e[2])?.[0]] || A;
    o.pos.set(k.x, world.height(k.x, k.z, 1), k.z);
    o.a = Math.atan2(z.x - k.x, z.z - k.z);
    o.vx =
      o.vz =
      o.w =
      o.v =
        0;
    o.by = TAG;
    o.used = true;
    autos.promote(o);
    autos.rest(o);
    Object.assign(u, { st: 'drive', t0: clock, path: null, re: 0, stuck: 0, rev: 0, fails: 0, block: 0 });
  };
  function send(plan) {
    // первыми едут те, кто стоит на посту
    if (!sent && M.st === 'post' && free(M) && M.crew.length && M.crew.every((f) => !f.down && !f.gone)) {
      M.st = 'board';
      M.t0 = clock;
      sent = 1;
      return;
    }
    let went = 0;
    const was = rank;
    rank = clamp(rank + 1, LOW[stars()], TOP[stars()]);
    if (was > rank) rank = Math.min(was, TOP[stars()]);
    for (const [i, n] of plan.entries()) {
      const kit = RANK[Math.max(0, rank - i)], idle = (u) => u.st === 'idle' && life.ride !== u.car;
      // машина: свободная, а если таких нет, брошенная подальше
      const u = U.find((u) => idle(u) && u.car.kit === kit) || U.find((u) => idle(u) && !UNIT[u.car.kit]) ||
        U.find(idle) ||
        U.filter((u) =>
          !u.main && u.st === 'foot' && life.ride !== u.car && !on(u).some((f) => !f.down) &&
          dist(u.car.pos, A) > (api.behind(u.car.pos) ? 9 : 45)
        ).sort((a, b) => dist(b.car.pos, A) - dist(a.car.pos, A))[0];
      const k = u && road();
      if (!k) break;
      if (u.st !== 'idle') vanish(u);
      const own = spare(sent > 2, UNIT[u.car.kit]);
      const L = (own.length ? own : spare(sent > 2)).slice(0, n);
      if (!L.length) break;
      for (const f of L) hide(f);
      u.crew = L;
      start(u, k);
      if (!went && kit !== 'uaz' && u.car.kit === kit && kit !== RANK[was]) api.news(kit);
      went++;
    }
    if (!went) return;
    sent++;
    audio.hit('radio', A);
  }
  function clear(a, b) {
    return world.ray(a.x, a.z, b.x, b.z, Math.max(a.y, 0) + 1.2) > 0.985;
  }
  function add(v, top = 5.2) {
    if (!mode()) return;
    const a = stars();
    heat = Math.max(heat, Math.min(top, heat + v));
    const b = stars();
    if (b > a) {
      unseen = 0;
      last = { x: A.x, z: A.z };
      if (!a) {
        waveT = out().some((f) => !f.down && dist(pos(f), A) < 45) ? 1 : 6;
        api.news('wanted');
        audio.hit('radio', A);
      }
    }
  }
  const go = (f, at) => {
    if (f.gone || f.down) return;
    if (!f.mood?.law) {
      f.mood = { k: 'mad', law: true, t: 99, cd: 0.4, sw: 0, side: 1, w: 0, s: Math.random() < 0.5 ? 1 : -1 };
    }
    f.mood.at = at;
    f.mood.fast = stars() > 1;
  };
  function orders(n) {
    const P = A,
      far = (f) => dist(pos(f), P),
      see = unseen < 1.5,
      spot = () => {
        const k = Math.floor(clock / 4), a = k * 2.4, r = unseen > 5 ? 9 : 0;
        return { x: last.x + Math.cos(a) * r, z: last.z + Math.sin(a) * r };
      };
    if (n) { for (const f of tih) if (!f.gone && (f.mood?.law || (n > 1 && far(f) < 60))) go(f, see ? null : spot()); }
    if (!n) {
      for (const f of tih) {
        if (f.mood?.law) {
          f.mood = null;
          f.back = 0;
        }
      }
    } else tour = null;
    // кто пешком и не при машине: постовые у магазина и наряд, что ещё не сел
    for (const f of cops) {
      if (M.crew.includes(f) || f.gone || f.down) continue;
      if (n && (f.mood?.law || far(f) < 60)) go(f, see ? null : spot());
      else if (!n && f.mood?.law) {
        f.mood = null;
        f.back = 0;
      }
    }
    for (const u of U) duty(u, n, far, see, spot);
  }
  function duty(u, n, far, see, spot) {
    if (u.st === 'idle') return;
    u.crew = u.crew.filter((f) => !(f.dead && f.down));
    const o = u.car, L = on(u);
    if (u.main && !n && !u.crew.length) { // весь наряд лёг: новый заступит, когда никто не смотрит
      if (dist(o.pos, A) > 60 && !clear(o.pos, A) && dist(o.home, A) > 45) park();
      return;
    }
    if (u.main && u.st === 'post') {
      // стоят у машины и видят сами: идут сразу
      if (n && L.some((f) => !f.down && far(f) < 45)) {
        u.st = 'foot';
        u.t0 = clock;
        sent = Math.max(sent, 1);
      }
      return;
    }
    if (n && ['home', 'patrol', 'leave'].includes(u.st)) {
      u.st = 'drive';
      u.path = null;
      sent = Math.max(sent, 1);
    }
    if (!n && (u.st === 'drive' || u.st === 'foot')) {
      if (u.main || L.some((f) => !f.down) || u.st === 'drive') {
        u.st = u.st === 'drive' && !u.main ? 'leave' : 'board';
        u.t0 = clock;
        u.off = null;
      } else if (dist(o.pos, A) > 60 && !clear(o.pos, A)) vanish(u);
      return;
    }
    if (u.st === 'board') {
      if (n && L.some((f) => !f.down && far(f) < 16) && !life.ride && see) {
        u.st = 'foot';
        return;
      }
      if (!free(u)) {
        if (n) u.st = 'foot';
        else if (clock - u.t0 > 6 && L.every((f) => far(f) > 25)) u.main ? post() : vanish(u);
        return;
      }
      let left = 0;
      for (const [i, f] of L.entries()) {
        if (f.down) continue;
        const w = autos.W(o, 0.2 - (i >> 1) * 0.8, 0, (o.S.W + 0.5) * (i % 2 ? 1 : -1));
        if (dist(pos(f), w) < 1.9 || (clock - u.t0 > 7 && far(f) > 14)) hide(f);
        else {
          go(f, { x: w.x, z: w.z });
          left++;
        }
      }
      if (!left || clock - u.t0 > 11) {
        if (!u.crew.some((f) => f.gone && !f.dead)) { // садиться уже некому
          u.st = 'foot';
          return;
        }
        u.st = n ? 'drive' : !u.main ? 'leave' : tour ? 'patrol' : 'home';
        Object.assign(u, { path: null, fails: 0, stuck: 0, t0: clock, off: null });
        autos.promote(o);
        o.used = true;
        o.by = TAG;
        o.vx = o.vz = 0;
      }
    } else if (u.st === 'foot') {
      for (const f of L) go(f, see ? null : spot());
      const live = L.filter((f) => !f.down), near = Math.min(99, ...live.map(far));
      if (free(u) && live.length && (near > 40 || (life.ride && near > 14 && Math.abs(life.ride.v) > 4))) {
        u.st = 'board';
        u.t0 = clock;
      }
    }
  }
  function unload(u) {
    const o = u.car;
    if (o.by === TAG) o.by = null;
    o.st = 0;
    u.st = 'foot';
    u.t0 = clock;
    u.crew.forEach((f, i) => {
      if (!f.gone || f.med) return;
      const w = autos.W(o, 0.3 - (i >> 1) * 0.9, 0, (o.S.W + 0.55) * (i % 2 ? 1 : -1));
      f.a = o.a;
      show(f, w.x, w.z, o.pos.y);
      go(f, null);
    });
    const f = on(u)[0];
    if (f) talk.bark(f, 'see');
  }
  // без погони людей не давят: перед человеком тормозят
  function ahead(car) {
    const s = Math.sin(car.a), c = Math.cos(car.a), far = car.S.f + 2.5 + Math.abs(car.v) * 0.8;
    const on = (q) => {
      const dx = q.x - car.pos.x, dz = q.z - car.pos.z, u = dx * s + dz * c;
      return u > 0 && u < far && Math.abs(dz * s - dx * c) < car.S.W + 0.45 && Math.abs(q.y - car.pos.y) < 2;
    };
    return on(A) || life.folk.some((f) => !f.gone && !f.down && on(pos(f)));
  }
  // водитель: едет по дорогам, срезает к тебе в конце, сдаёт назад, если упёрся
  function drive(u, dt, n) {
    const car = u.car;
    if (!free(u)) {
      if (car.by === TAG) car.by = null;
      if (car.wreck || car.burning) {
        for (const f of u.crew) {
          if (f.gone) {
            const a = Math.random() * 6.28;
            f.a = a;
            show(f, car.pos.x + Math.cos(a) * 3, car.pos.z + Math.sin(a) * 3, car.pos.y);
          }
        }
      }
      u.st = 'foot';
      return;
    }
    if (u.st === 'patrol') {
      if (tour?.length && (dist(car.pos, tour[0]) < 12 || clock - u.t0 > 75)) {
        tour.shift();
        u.t0 = clock;
        u.path = null;
      }
      if (!tour?.length) {
        tour = null;
        u.st = 'home';
        u.t0 = clock;
        u.path = null;
      }
    }
    if (u.st === 'leave' && (!u.off || dist(car.pos, u.off) < 14)) {
      u.off = nav.around(A.x, A.z, 320).map((i) => nav.N[i]).filter((k) => k.main && dist(k, A) > 170)[
        Math.floor(Math.random() * 40)
      ] || car.home;
    }
    if (u.st === 'leave' && ((dist(car.pos, A) > 70 && !clear(car.pos, A)) || dist(car.pos, A) > 130)) {
      vanish(u);
      return;
    }
    const back = u.st === 'home',
      calmly = back || u.st === 'patrol' || u.st === 'leave',
      T = u.st === 'leave' ? u.off : u.st === 'patrol' ? tour[0] : back ? car.home : unseen < 1.5 ? A : last,
      d = dist(car.pos, T),
      v = Math.abs(car.v);
    u.re -= dt;
    if (!calmly && d > 230 && dist(car.pos, A) > 200) {
      const L = nav.around(T.x, T.z, 160).filter((i) =>
        nav.N[i].main && dist(nav.N[i], T) > 90 && dist(nav.N[i], A) > 80
      );
      if (L.length) {
        const k = nav.N[L[Math.floor(Math.random() * L.length)]], z = nav.N[k.e.find((e) => e[2])?.[0]] || T;
        car.pos.x = k.x;
        car.pos.z = k.z;
        car.pos.y = world.height(k.x, k.z, 1);
        car.a = Math.atan2(z.x - k.x, z.z - k.z);
        car.vx = car.vz = car.w = 0;
        u.path = null;
        u.re = 0;
        return;
      }
    } // далеко в городе приезжает ближайший экипаж
    if (back && (d < 7 || clock - u.t0 > 70) && (d < 7 || dist(car.pos, A) > 55)) {
      park();
      return;
    }
    if (!calmly && d < (life.ride ? 7 : 12) + n && (!life.ride || Math.abs(life.ride.v) < 3)) {
      autos.drive(car, dt, 0, 0, false, api.dummy, true);
      if (v < 1.6) unload(u);
      return;
    }
    if (!u.path || u.re <= 0) {
      u.re = calmly ? 6 : 1.4;
      u.path = nav.route(car.pos.x, car.pos.z, T.x, T.z, true);
      u.pi = 0;
      if (u.path) {
        while (
          u.pi < u.path.length - 1 &&
          dist(car.pos, { x: u.path[u.pi + 1][0], z: u.path[u.pi + 1][1] }) <
            dist({ x: u.path[u.pi][0], z: u.path[u.pi][1] }, { x: u.path[u.pi + 1][0], z: u.path[u.pi + 1][1] })
        ) u.pi++;
      }
    }
    while (
      u.path && u.pi < u.path.length - 1 &&
      Math.hypot(u.path[u.pi][0] - car.pos.x, u.path[u.pi][1] - car.pos.z) < 5 + v * 0.35
    ) u.pi++;
    const end = !u.path || u.pi >= u.path.length - 1,
      q = end && d < 45 ? [T.x, T.z] : u.path ? u.path[u.pi] : [T.x, T.z],
      w = Math.atan2(q[0] - car.pos.x, q[1] - car.pos.z) - car.a,
      e = Math.atan2(Math.sin(w), Math.cos(w));
    const top = (calmly ? (u.block > 5 ? 2 : 8) : 8.5 + n * 1.6) * (1 - Math.min(0.72, Math.abs(e) * 0.75));
    if (calmly && ahead(car)) {
      u.block += dt;
      if (u.block > 2.5 && u.block - dt <= 2.5) audio.hit('horn', car.pos);
      if (u.block < 5) {
        autos.drive(car, dt, 0, 0, car.v > 0.3, api.dummy, true);
        u.stuck = 0;
        return;
      }
      if (u.block > 9) u.block = 0; // не уходит: объезжаем потихоньку
    } else u.block = Math.max(0, u.block - dt * 0.3);
    let f = car.v < top ? 1 : car.v > top + 3 ? -0.6 : 0, st = clamp(-e * 2.1, -1, 1);
    if (u.rev > 0) {
      u.rev -= dt;
      f = -1;
      st = -st;
    } else if (Math.abs(e) > 2.1 && v < 3) {
      f = -1;
      st = -Math.sign(st || 1);
    }
    autos.drive(car, dt, f, st, false, api.dummy, false);
    u.stuck = v < 0.7 ? u.stuck + dt : Math.max(0, u.stuck - dt * 2);
    if (u.stuck > 1.6 && u.rev <= 0) {
      u.stuck = 0;
      u.rev = 1.3;
      if (++u.fails > 2) {
        u.fails = 0;
        const away = dist(car.pos, A) > 40 || !clear(car.pos, A);
        if (u.path && away) {
          const k = u.path[Math.min(u.path.length - 1, u.pi + 1)];
          car.pos.x = k[0];
          car.pos.z = k[1];
          car.pos.y = world.height(k[0], k[1], car.pos.y + 1);
          const z = u.path[Math.min(u.path.length - 1, u.pi + 2)];
          if (z !== k) car.a = Math.atan2(z[0] - k[0], z[1] - k[1]);
          car.vx = car.vz = 0;
          u.rev = 0;
        } else if (!calmly && d < 60) {
          car.vx = car.vz = 0;
          unload(u);
        }
      }
    }
    // сбивает на ходу
    if (!life.ride && car.v > 3.2 && !api.lying()) {
      const s = Math.sin(car.a),
        c = Math.cos(car.a),
        dx = A.x - car.pos.x,
        dz = A.z - car.pos.z,
        u = dx * s + dz * c,
        k = -dx * c + dz * s;
      if (Math.abs(k) < car.S.W + 0.25 && u > 0 && u < car.S.f + 0.6 && Math.abs(A.y - car.pos.y) < 1.4) {
        api.floor(s * car.v * 0.9, c * car.v * 0.9, RAM[car.kit] || 'бобик тебя сбил');
      }
    }
  }
  for (const f of riot) hide(f);
  return law;
}
