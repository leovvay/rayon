// Мобильник: достаёшь на N (или кнопкой на экране), листаешь стрелками или колёсиком, как в GTA.
const el = (t, c, s) => {
  const o = document.createElement(t);
  if (c) o.className = c;
  if (s !== undefined) o.textContent = s;
  return o;
};
const ICON = {
  контакты: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.500 20a7.500 6 0 0 1 15 0',
  сообщения: 'M4 5h16v11h-9l-4 4v-4H4Z',
  камера: 'M4 8h4l1.500-2.500h5L16 8h4v11H4ZM12 16.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400Z',
  фотки: 'M4 5h16v14H4ZM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9.500h.010',
  транспорт: 'M6 4h12v13H6ZM6 11h12M8.500 17v2.500M15.500 17v2.500M9 14.200h.010M15 14.200h.010',
  такси: 'M4 16v-4l2-5h12l2 5v4ZM4 12h16M10 7V4.500h4V7M7.500 16v2.500M16.500 16v2.500',
  задания: 'M6 4h12v16H6ZM9 8.500h6M9 12h6M9 15.500h4',
  музыка:
    'M9 17.500V6l10-2v11.500M9 17.500a2.500 2 0 1 1-5 0 2.500 2 0 0 1 5 0ZM19 15.500a2.500 2 0 1 1-5 0 2.500 2 0 0 1 5 0Z',
  фонарик: 'M8 3h8v4l-2 3v10h-4V10L8 7ZM8 7h8M12 13v2.500',
  карта: 'M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2ZM9 4v14M15 6v14',
};

export function makePhone({ box, audio, talk, nav, bus, say, api }) {
  const bag = talk.bag, stack = [], sms = [];
  let on = false, sel = 0, rows = [], call = null, tick = 0, clock = 0, next = 45, heat = 0, shots = [];
  try {
    shots = JSON.parse(localStorage.getItem('rayon.photos') || '[]');
  } catch { /* хранилища нет */ }
  const pick = (L) => L[Math.floor(Math.random() * L.length)];
  const scr = el('div', 'scr'),
    bar = el('div', 'bar'),
    head = el('h2'),
    body = el('div', 'body'),
    keys = el('div', 'keys');
  const time = el('span'), net = el('span', '', 'РАЙОН-GSM'), bat = el('span', 'bat');
  bar.append(net, time, bat);
  scr.append(bar, head, body, keys);
  box.append(scr);
  const badge = el('div', 'badge');
  box.after(badge);
  badge.id = 'smsBadge';
  const unread = () => sms.filter((m) => !m.seen).length;
  const mark = () => {
    const n = unread();
    badge.textContent = n && !on ? `${n} смс` : '';
    badge.classList.toggle('on', !!n && !on);
  };
  const send = (from, t) => {
    sms.unshift({ from, t, at: new Date() });
    sms.length = Math.min(sms.length, 20);
    audio.hit('tick', api.p);
    if (!on) say(`смс от: ${from}`);
    mark();
    if (on && !call) draw();
  };

  // ── звонки ──
  const PEOPLE = [
    ['мама', 'mama', [
      'Ты поел? Приходи, суп на плите.',
      'Шапку надень! И не поздно чтоб.',
      'Опять со своими друзьями у подъезда стоишь?',
    ]],
    ['Толян', 'gop', [
      'Здарова! Я у подъезда, подваливай.',
      'Братан, займи до пятницы. Ну как хочешь.',
      'Чё, как сам? Пошли за гаражи.',
    ]],
    ['Зинаида Петровна', 'zina', [
      'Алло? Алло! Кто это? Не слышно ничего!',
      'Касатик, хлебушка бы. И дверь в подъезде не хлопай.',
    ]],
    ['дядя Коля', 'alk', ['Ммм... а кто это? Рубль есть?', 'Перезвони... я в домино играю.']],
    ['патруль', 'cop', () =>
      api.stars() ? 'Гражданин, мы вас и так ищем. Стойте на месте.' : pick([
        'Дежурная часть. Шумят? Патруль зайдёт. Когда-нибудь.',
        'Патруль слушает. Ложный вызов? Штраф знаете какой?',
      ])],
    ['03', 'medic', () => {
      if (api.hp() < 70) {
        api.heal(45);
        return 'Скорая. Лежите спокойно, приложите холодное. Полегчало? Вот и хорошо.';
      }
      return 'Скорая. На что жалуетесь? Ни на что? Тогда не занимайте линию.';
    }],
  ];
  const ring = ([name, kind, L]) => {
    call = { name, t: 0, kind, L, line: 'вызов…' };
    audio.hit('tick', api.p);
    draw();
  };

  // ── экраны: заголовок и строки [подпись, пояснение, действие] ──
  const push = (f) => {
    stack.push([f, 0]);
    sel = 0;
    draw();
  };
  const close = () => phone.close();
  const kinds = {
    home: 'домой',
    flat: 'квартира',
    shop: 'магазин',
    gun: 'оружейный',
    tune: 'мастерская',
    skate: 'рампа',
    garage: 'гаражи',
    cop: 'патруль',
    kiosk: 'ларёк',
  };
  const SCREENS = {
    контакты: () => ({
      t: 'контакты',
      rows: [
        ...api.friends().map((o) => [o.name, `${o.d} м, отметить на карте`, () => {
          nav.mark(o.x, o.z);
          say(`метка: ${o.name}`);
          close();
        }]),
        ...PEOPLE.map((q) => [q[0], 'позвонить', () => ring(q)]),
      ],
    }),
    сообщения: () => ({
      t: 'сообщения',
      rows: sms.length
        ? sms.map((m) => [m.from + (m.seen ? '' : ' •'), m.t, () => {
          m.seen = true;
          mark();
          push(() => ({ t: m.from, text: m.t, rows: [['назад', '', back]] }));
        }])
        : [['пусто', 'никто не пишет', back]],
    }),
    камера: () => ({
      t: 'камера',
      rows: [
        ['снять, что вижу', 'фотка останется в телефоне', () => photo(false)],
        ['селфи', 'улыбнись', () => photo(true)],
      ],
    }),
    фотки: () => ({
      t: 'фотки',
      rows: shots.length
        ? shots.map((s, i) => ['', '', () =>
          push(() => ({
            t: `${i + 1} из ${shots.length}`,
            img: s,
            rows: [['назад', '', back], ['удалить', '', () => {
              shots.splice(i, 1);
              keep();
              back();
            }]],
          })), s]
        )
        : [['пусто', 'сними что-нибудь камерой', back]],
    }),
    транспорт: () => {
      const p = api.p,
        H = bus.halts().slice().sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
      const L = [];
      for (const dir of [1, -1]) {
        const h = H.find((q) => q.dir === dir);
        if (!h) continue;
        for (const c of bus.buses) if (!c.own) L.push([bus.eta(c, h), h, c]);
      }
      return {
        t: 'ближайшие остановки',
        rows: L.length
          ? L.sort((a, b) => a[0] - b[0]).slice(0, 6).map(([s, h, c]) => [
            bus.name(c),
            `${
              s < 8 ? 'стоит или подходит' : s < 60 ? `${Math.round(s / 5) * 5} с` : `${Math.round(s / 60)} мин`
            }, до остановки ${Math.round(Math.hypot(h.x - p.x, h.z - p.z))} м`,
            () => {
              nav.mark(h.x, h.z);
              say('остановка отмечена на карте');
              close();
            },
          ])
          : [['пока никого', 'загляни через минуту', back]],
      };
    },
    такси: () => ({
      t: 'такси, 10 р',
      rows: [
        ...(nav.way ? [['к метке на карте', '', () => taxi(nav.way)]] : []),
        ...nav.places.filter((o) => kinds[o.kind]).map((o) => [
          kinds[o.kind],
          `${Math.round(Math.hypot(o.x - api.p.x, o.z - api.p.z))} м`,
          () => taxi(o),
        ]),
        ...nav.places.filter((o) => o.kind === 'metro').map((o) => [
          'метро',
          `${(Math.hypot(o.x - api.p.x, o.z - api.p.z) / 1000).toFixed(1).replace('.', ',')} км`,
          () => taxi({ x: o.x + 4, z: o.z + 4 }),
        ]),
      ],
    }),
    музыка: () => ({
      t: 'музыка',
      rows: [
        [api.music() ? 'выключить' : 'включить', api.music() ? api.track() : '', () => {
          api.music(!api.music());
          draw();
        }],
        ['дальше', '', () => {
          api.skip();
          draw();
        }],
      ],
    }),
    задания: null,
    карта: null,
    фонарик: null,
  };
  const home = () => ({
    t: '',
    grid: true,
    rows: Object.keys(SCREENS).map((k) => [k, k === 'сообщения' && unread() ? String(unread()) : '', () => {
      if (SCREENS[k]) push(SCREENS[k]);
      else {
        phone.close();
        api.hub(k);
      }
    }]),
  });
  const keep = () => {
    try {
      localStorage.setItem('rayon.photos', JSON.stringify(shots));
    } catch { /* места нет: фотки проживут до перезагрузки */ }
  };
  const photo = (self) => {
    const src = api.photo(self), c = document.createElement('canvas'), W = 480, H = 360, g = c.getContext('2d');
    c.width = W;
    c.height = H;
    const k = Math.max(W / src.width, H / src.height);
    g.drawImage(src, (W - src.width * k) / 2, (H - src.height * k) / 2, src.width * k, src.height * k);
    shots.unshift(c.toDataURL('image/jpeg', 0.72));
    shots.length = Math.min(shots.length, 8);
    keep();
    audio.hit('tick', api.p);
    box.classList.remove('flash');
    void box.offsetWidth;
    box.classList.add('flash');
    push(() => ({ t: self ? 'селфи' : 'снято', img: shots[0], rows: [['ещё', '', back], ['готово', '', close]] }));
  };
  const taxi = (o) => {
    if (bag.rub < 10) {
      say('на такси не хватает: надо 10 р');
      return;
    }
    if (!api.free()) {
      say('сначала выйди');
      return;
    }
    if (api.stars()) {
      say('таксист увидел мигалки и уехал');
      return;
    }
    bag.rub -= 10;
    talk.save();
    phone.close();
    api.taxi(o.x, o.z);
  };
  const back = () => {
    if (call) {
      call = null;
      draw();
      return;
    }
    if (stack.length < 2) {
      phone.close();
      return;
    }
    stack.pop();
    sel = stack.at(-1)[1];
    draw();
  };
  const ok = () => {
    if (call) {
      back();
      return;
    }
    stack.at(-1)[1] = sel;
    rows[sel]?.[2]?.();
  };
  function draw() {
    if (!on) return;
    const h = api.hour();
    time.textContent = `${Math.floor(h)}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`;
    if (call) {
      head.textContent = call.name;
      body.className = 'body call';
      body.replaceChildren(el('p', '', call.line));
      rows = [];
      keys.textContent = api.touch ? 'нажми, чтобы положить трубку' : 'Enter положить трубку';
      return;
    }
    const s = stack.at(-1)[0]();
    rows = s.rows;
    sel = Math.min(sel, rows.length - 1);
    head.textContent = s.t;
    head.hidden = !s.t;
    body.className = 'body' + (s.grid ? ' grid' : s.t === 'фотки' && shots.length ? ' pics' : '');
    const L = [];
    if (s.text) L.push(el('p', '', s.text));
    if (s.img) {
      const i = el('img');
      i.src = s.img;
      i.alt = 'снимок';
      L.push(i);
    }
    rows.forEach(([t, d, , img], i) => {
      const b = el('button', i === sel ? 'on' : '');
      b.type = 'button';
      b.tabIndex = -1;
      if (s.grid) {
        b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[t]}"/></svg>`;
        if (d) b.append(el('i', '', d));
      }
      if (img) {
        const m = el('img');
        m.src = img;
        m.alt = `фотка ${i + 1}`;
        b.append(m);
      } else b.append(el('b', '', t));
      if (d && !s.grid) b.append(el('small', '', d));
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        sel = i;
        ok();
      });
      L.push(b);
    });
    body.replaceChildren(...L);
    body.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
    keys.textContent = api.touch ? 'назад' : 'Enter выбрать, Backspace назад';
  }
  keys.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    back();
  });
  const move = (d) => {
    if (call || !rows.length) return;
    sel = (sel + d + rows.length) % rows.length;
    draw();
  };
  const EVERY = [
    ['мама', 'купи хлеба. и мусор вынеси'],
    ['Толян', 'го на рампу'],
    ['Толян', 'видел кота рыжего? баба Люда ищет'],
    ['оператор', 'на вашем счёте 0.03 р. пополните, пока не поздно'],
    ['дядя Коля', 'ты эт. ну ты понял'],
    ['неизвестный', 'поменяю два вкладыша на один турбо'],
    ['мама', 'ты где'],
  ];
  const phone = {
    get on() {
      return on;
    },
    sms: send,
    open() {
      if (on) return;
      on = true;
      stack.length = 0;
      box.hidden = false;
      void box.offsetWidth;
      box.classList.add('up');
      document.documentElement.classList.add('phone');
      push(home);
      mark();
      audio.hit('tick', api.p);
    },
    close() {
      if (!on) return;
      on = false;
      call = null;
      box.classList.remove('up');
      box.hidden = true;
      document.documentElement.classList.remove('phone');
      mark();
    },
    toggle: () => (on ? phone.close() : phone.open()),
    // true: кнопку забрал телефон
    key(code) {
      if (!on) return false;
      const grid = stack.at(-1)[0] === home && !call;
      if (code === 'ArrowUp') move(grid ? -3 : -1);
      else if (code === 'ArrowDown') move(grid ? 3 : 1);
      else if (code === 'ArrowLeft') move(-1);
      else if (code === 'ArrowRight') move(1);
      else if (code === 'Enter' || code === 'NumpadEnter') ok();
      else if (code === 'Backspace') back();
      else if (code === 'Escape' || code === 'KeyN') phone.close();
      else return false;
      return true;
    },
    ok,
    back,
    wheel: (d) => move(d > 0 ? 1 : -1),
    update(dt) {
      clock += dt;
      if ((next -= dt) < 0) {
        next = 240 + Math.random() * 240;
        send(...pick(EVERY));
      }
      const s = api.stars();
      if (s >= 2 && heat < 2) send('Толян', 'тебя патруль по району ищет, вали дворами');
      heat = s;
      if (!on) return;
      if (call) {
        call.t += dt;
        if (call.t > 1.6 && call.line === 'вызов…') {
          call.line = typeof call.L === 'function' ? call.L() : pick(call.L);
          talk.voice(call.line, call.kind, api.p);
          draw();
        } else if (call.t > 8) back();
      }
      if (clock - tick > 1) {
        tick = clock;
        if (!call && stack.at(-1)[0] === SCREENS.транспорт) draw();
      }
      if (!api.alive()) phone.close();
    },
  };
  return phone;
}
