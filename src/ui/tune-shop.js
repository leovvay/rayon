import { fits, fixCost, HUE, MENU, NEON, read, RIMS, worth, write } from '../vehicles/tuning.js';

// Мастерская: слева список, справа машина, камера ходит вокруг неё. Что выделено, то сразу надето, купил и осталось.
const el = (t, c, s) => {
  const o = document.createElement(t);
  if (c) o.className = c;
  if (s !== undefined) o.textContent = s;
  return o;
};
// откуда смотреть: угол от носа, высота, расстояние
// последнее число: куда целиться вдоль кузова от середины
const VIEW = {
  side: [2.25, 0.3, 7.4, 0],
  low: [1.75, 0.1, 7.2, 0],
  wheel: [1.05, 0.12, 4.6, 1.25],
  front: [0.55, 0.16, 6.2, 0.7],
  back: [2.65, 0.2, 6.2, -0.7],
};
const KEY = 'rayon.tune';

export function makeTuneShop({ box, autos, world, bag, life, law, audio, say, api }) {
  const bay = world.bay;
  let on = false,
    o = null,
    cat = -1,
    sel = 0,
    hello = '',
    saved = '',
    was = false,
    az = 2.25,
    el0 = 0.3,
    R = 7.4,
    aim = 0,
    drag = null;
  let turn = 0, tilt = 0, snap = 0;
  const from = { x: 0, z: 0, a: 0 };
  const inBay = (q, k = 0) => {
    if (!bay) return false;
    const [a, b] = bay.at(q.x, q.z);
    return Math.abs(a) < bay.half[0] - k && Math.abs(b) < bay.half[1] - k;
  };
  // ── память: машина с тюнингом остаётся такой и завтра ──
  const id = (c) => `${c.type}@${Math.round(c.home.x)},${Math.round(c.home.z)}`;
  const store = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || {};
    } catch {
      return {};
    }
  };
  const keep = (c, s) => {
    const m = store(), k = id(c);
    delete m[k];
    if (s) m[k] = s;
    const L = Object.entries(m).slice(-8);
    try {
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(L)));
    } catch { /* память закрыта */ }
  };
  const restore = () => {
    const m = store();
    for (const c of autos.cars) if (!c.flow && !c.kit && m[id(c)]) autos.tune(c, m[id(c)]);
  };
  const pay = (n) => {
    if (bag.rub < n) {
      hello = 'Не хватает. Приходи с деньгами или пригони что-нибудь на продажу.';
      audio.hit('dry', api.p);
      return false;
    }
    bag.rub -= n;
    api.save();
    audio.hit('clink', api.p);
    return true;
  };
  const cats = () => {
    const L = [], fix = fixCost(o);
    L.push({ k: 'fix', t: 'починить', r: fix > 0 ? `${fix} р` : 'целая' });
    L.push({ k: 'sell', t: 'продать', r: o.tag === 'dad' ? 'не возьму' : `${worth(o)} р` });
    const t = read(saved);
    MENU.forEach((m, i) => fits(o.S, m) && L.push({ k: i, t: m.t, r: m.o[t[i]] }));
    L.splice(1, 0, L.pop()); // нитро сразу под починкой
    return L;
  };
  const show = () => { // примерка
    const t = read(saved);
    if (cat >= 0) t[cat] = sel;
    autos.tune(o, write(t));
  };
  const view = (k) => {
    [az, el0, R, aim] = VIEW[k];
    turn = tilt = 0;
  };
  const sell = () => {
    if (o.tag === 'dad') {
      hello = 'Это же батина. Не возьму, и ты не дури.';
      audio.hit('dry', api.p);
      return draw();
    }
    const n = worth(o), c = o;
    bag.rub += n;
    api.save();
    audio.hit('clink', api.p);
    keep(c, '');
    shop.close();
    life.leave();
    autos.tune(c, '');
    away(c, 240);
    say(`продал за ${n} р, тачки тут никогда не было`);
    api.sold?.(n);
  };
  // проданную увезли: через несколько минут на её месте такая же
  const gone = [];
  const away = (c, s) => {
    c.pos.set(5400 + c.id * 9, 0, 5400);
    c.vx = c.vz = c.v = 0;
    c.sold = true;
    autos.rest(c);
    gone.push([c, s]);
  };
  const enter = () => {
    if (cat < 0) {
      const c = cats()[sel];
      if (c.k === 'sell') return sell();
      if (c.k === 'fix') {
        if (!fixCost(o)) {
          hello = 'Да она целая, чего её чинить.';
          return draw();
        }
        if (pay(fixCost(o))) {
          autos.mend(o);
          audio.hit('craft', api.p);
          hello = 'Готово, как с завода.';
          sel = 0;
        }
        return draw();
      }
      cat = c.k;
      sel = read(saved)[cat];
      hello = '';
      view(MENU[cat].v);
      return draw();
    }
    const m = MENU[cat], t = read(saved);
    if (t[cat] === sel) return up();
    if (m.p[sel] && !pay(m.p[sel])) return draw();
    t[cat] = sel;
    saved = write(t);
    autos.tune(o, saved);
    keep(o, saved);
    if (m.k === 'o') api.nitro?.(o);
    audio.hit('craft', api.p);
    hello = sel ? 'Поставил. Огонь.' : 'Вернул как было.';
    draw();
  };
  const up = () => {
    if (cat < 0) return shop.close();
    autos.tune(o, saved);
    const k = cat;
    cat = -1;
    sel = cats().findIndex((c) => c.k === k);
    hello = '';
    view('side');
    draw();
  };
  const move = (d, n) => {
    sel = (sel + d + n) % n;
    hello = '';
    audio.hit('tick', api.p);
    if (cat >= 0) show();
    draw();
  };
  const dot = (i) =>
    cat === 0 ? HUE[i - 1]?.[1] || o.color0 : cat === 6 ? RIMS[i - 1]?.[1] : cat === 14 ? NEON[i - 1] : null;
  function draw() {
    const top = el('header'), list = el('div', 'list'), x = el('button', 'x', cat < 0 ? 'выехать' : 'назад');
    x.type = 'button';
    x.onclick = up;
    top.append(el('h2', '', cat < 0 ? 'мастерская' : MENU[cat].t), el('p', '', `${bag.rub} р`), x);
    const row = (i, name, right, c, mark) => {
      const b = el('button', 'row' + (mark ? ' own' : ''));
      b.type = 'button';
      b.setAttribute('aria-pressed', i === sel);
      if (c) {
        const d = el('i');
        d.style.background = c;
        b.append(d);
      }
      b.append(el('strong', '', name), el('span', '', right));
      b.onclick = () => {
        if (cat >= 0 && sel !== i) {
          sel = i;
          hello = '';
          audio.hit('tick', api.p);
          show();
          return draw();
        }
        sel = i;
        enter();
      };
      list.append(b);
    };
    if (cat < 0) cats().forEach((c, i) => row(i, c.t, c.r));
    else {
      const m = MENU[cat], now = read(saved)[cat];
      m.o.forEach((n, i) => row(i, n, i === now ? 'стоит' : i ? `${m.p[i]} р` : 'бесплатно', dot(i), i === now));
    }
    box.replaceChildren(top, list);
    if (cat >= 0 && sel !== read(saved)[cat]) {
      const go = el('button', 'go', MENU[cat].p[sel] ? `поставить, ${MENU[cat].p[sel]} р` : 'вернуть как было');
      go.type = 'button';
      go.onclick = enter;
      box.append(go);
    }
    if (hello) box.append(el('p', 'said', hello));
    const b = list.querySelector('[aria-pressed=true]');
    b?.scrollIntoView({ block: 'nearest' });
  }
  addEventListener('pointerdown', (e) => {
    if (on && !box.contains(e.target)) drag = [e.pointerId, e.clientX, e.clientY];
  });
  addEventListener('pointermove', (e) => {
    if (!drag || drag[0] !== e.pointerId) return;
    turn -= (e.clientX - drag[1]) * 0.009;
    tilt = Math.max(-0.35, Math.min(0.9, tilt + (e.clientY - drag[2]) * 0.005));
    drag = [e.pointerId, e.clientX, e.clientY];
  });
  for (const k of ['pointerup', 'pointercancel']) {
    addEventListener(k, (e) => drag?.[0] === e.pointerId && (drag = null));
  }

  const shop = {
    get on() {
      return on;
    },
    get car() {
      return o;
    },
    spot: bay,
    open(c) {
      if (on || !c || c.big || c.wreck || c.type === 'tractor') return;
      if (law.stars) {
        say('с мигалками на хвосте не обслуживаем');
        return;
      }
      api.shut();
      on = true;
      o = c;
      autos.promote(o);
      o.used = true;
      saved = autos.tuned(o);
      cat = -1;
      sel = 0;
      hello = '';
      view('side');
      snap = 1;
      Object.assign(from, { x: o.pos.x, z: o.pos.z, a: o.a });
      o.vx =
        o.vz =
        o.v =
        o.w =
        o.st =
          0;
      api.freeze();
      document.documentElement.classList.add('hub', 'tuning');
      box.hidden = false;
      draw();
    },
    close(back = true) {
      if (!on) return;
      autos.tune(o, saved);
      on = false;
      was = true;
      drag = null;
      box.hidden = true;
      box.replaceChildren();
      document.documentElement.classList.remove('hub', 'tuning');
      bay.open(false);
      api.uncam();
      api.back(back);
    },
    key(code) {
      const n = cat < 0 ? cats().length : MENU[cat].o.length;
      if (code === 'ArrowDown' || code === 'KeyS') move(1, n);
      else if (code === 'ArrowUp' || code === 'KeyW') move(-1, n);
      else if (code === 'ArrowLeft' || code === 'KeyA') turn += 0.12;
      else if (code === 'ArrowRight' || code === 'KeyD') turn -= 0.12;
      else if (code === 'Enter' || code === 'Space' || code === 'KeyE') enter();
      else if (code === 'Escape' || code === 'Backspace') up();
      else if (code === 'KeyF') shop.close();
    },
    // по номеру пункта: для проверок
    pick(k, i) {
      cat = MENU.findIndex((m) => m.k === k);
      sel = i;
      view(MENU[cat].v);
      show();
      draw();
    },
    enter,
    update(dt) {
      const c = life.ride?.car && !life.seat ? life.ride : null, here = c && inBay(c.pos, 1.2);
      if (!here) was = false;
      else if (!on && !was && Math.abs(c.v) < 1.2) {
        was = true;
        shop.open(c);
      }
      for (let i = gone.length; i--;) {
        const g = gone[i];
        if ((g[1] -= dt) > 0 || Math.hypot(g[0].home.x - api.p.x, g[0].home.z - api.p.z) < 45) continue;
        g[0].sold = false;
        autos.renew(g[0]);
        gone.splice(i, 1);
      }
    },
    // камера вокруг машины. Возвращает true, если забрала её себе
    cam(cam, dir, dt) {
      if (!on) return false;
      if (snap > 0) { // ставим ровно на середину
        snap = Math.max(0, snap - dt * 2.2);
        const k = snap * snap * (3 - 2 * snap);
        const flipped = Math.cos(from.a - bay.a) < 0, a1 = bay.a + (flipped ? Math.PI : 0);
        const da = Math.atan2(Math.sin(from.a - a1), Math.cos(from.a - a1));
        o.pos.x = bay.x + (from.x - bay.x) * k;
        o.pos.z = bay.z + (from.z - bay.z) * k;
        o.a = a1 + da * k;
        autos.rest(o);
        api.p.copy(o.pos);
      }
      const w = innerWidth, h = innerHeight, port = h > w, pw = port ? 0 : Math.min(360, w * 0.44);
      const a = o.a + az + turn, e = Math.max(0.03, Math.min(1.25, el0 + tilt)), r = R * (port ? 1.35 : 1);
      const X = o.pos.x + Math.sin(o.a) * aim, Z = o.pos.z + Math.cos(o.a) * aim;
      const x = X + Math.sin(a) * Math.cos(e) * r, z = Z + Math.cos(a) * Math.cos(e) * r;
      cam.position.set(x, o.pos.y + 0.55 + Math.sin(e) * r, z);
      dir.set(X - x, 0.55 + o.pos.y - cam.position.y, Z - z).normalize();
      cam.fov = 38;
      { // всё, что снаружи между камерой и стенкой (берёзы, забор), не рисуем
        const [ax, az0] = bay.at(x, z), [bx, bz] = bay.at(x + dir.x, z + dir.z), v = [bx - ax, bz - az0], q = [ax, az0];
        let t = 0.05;
        for (const i of [0, 1]) {
          if (Math.abs(q[i]) > bay.half[i]) {
            t = Math.max(t, (Math.abs(q[i]) - bay.half[i]) / Math.max(0.2, Math.abs(v[i])));
          }
        }
        cam.near = Math.max(0.05, Math.min(t * 0.985, r - 2.5));
      }
      cam.setViewOffset(w, h, -pw / 2, port ? h * 0.2 : 0, w, h);
      bay.open(true, ...bay.at(x, z));
      return true;
    },
  };
  restore();
  return shop;
}
