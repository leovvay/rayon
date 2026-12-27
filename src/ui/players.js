// Кто на сервере: держишь Tab, на телефоне нажимаешь на «онлайн». Здесь же каждому можно убавить или выключить голос.
const el = (t, c, s) => {
  const o = document.createElement(t);
  if (c) o.className = c;
  if (s !== undefined) o.textContent = s;
  return o;
};
const STEPS = [0.1, 0.25, 0.4, 0.6, 0.8, 1, 1.5];
const far = (d) => (d > 950 ? (d / 1000).toFixed(1).replace('.', ',') + ' км' : Math.round(d) + ' м');

// строки не пересоздаём, а обновляем: иначе палец нажимает на кнопку, которой уже нет
function makeRows(box, { net, me, at, voice, force }) {
  const rows = new Map(), title = el('h3'), self = el('p', 'me'), list = el('div', 'people'), none = el('p', 'none');
  self.append(el('b'), el('span', '', 'ты'));
  none.textContent = 'больше никого';
  box.replaceChildren(title, self, list, none);
  const make = (o) => {
    const r = el('p'),
      k = el('i'),
      n = el('b'),
      s = el('em', '', 'говорит'),
      d = el('span'),
      b = el('button'),
      v = el('div', 'vol');
    b.type = 'button';
    b.onclick = (e) => {
      e.stopPropagation();
      b.blur();
      net.mute([o]);
      draw();
    };
    const side = (t, by, name) => {
      const x = el('button', '', t);
      x.type = 'button';
      x.setAttribute('aria-label', name);
      x.onclick = (e) => {
        e.stopPropagation();
        x.blur();
        shift(net, o, by);
        draw();
      };
      return x;
    };
    const lv = el('u');
    v.append(side('−', -1, 'тише'), lv, side('+', 1, 'громче'));
    r.append(k, n, s, d);
    if (voice) r.append(v, b);
    const g = el('button', 'grab', 'взять');
    g.type = 'button';
    g.onclick = (e) => {
      e.stopPropagation();
      force.take(o);
    };
    r.append(g);
    return { r, k, n, s, d, b, lv };
  };
  const put = (o, v) => {
    if (o.textContent !== v) o.textContent = v;
  };
  // порядок по времени входа: строка не прыгает из-под курсора
  const people = () => [...net.others.values()].sort((a, b) => a.j - b.j);
  const draw = (sel = -1) => {
    const L = people(), p = at();
    put(title, 'на сервере: ' + (L.length + 1));
    put(self.firstChild, me.name || 'без имени');
    none.hidden = L.length > 0;
    for (const [o, q] of rows) {
      if (L.includes(o)) continue;
      q.r.remove();
      rows.delete(o);
    }
    L.forEach((o, i) => {
      let q = rows.get(o);
      if (!q) rows.set(o, q = make(o));
      if (list.children[i] !== q.r) list.insertBefore(q.r, list.children[i] || null);
      put(q.k, i < 9 ? String(i + 1) : '');
      put(q.n, o.name || 'без имени');
      put(q.d, far(Math.hypot(o.x - p.x, o.z - p.z)));
      put(q.b, o.mute ? 'включить голос' : 'заглушить');
      q.b.setAttribute('aria-pressed', !!o.mute);
      q.b.setAttribute('aria-label', (o.mute ? 'включить голос: ' : 'заглушить: ') + (o.name || 'без имени'));
      put(q.lv, o.mute ? '0 %' : Math.round((o.k || 1) * 100) + ' %');
      q.r.classList.toggle('loud', o.loud > 0.05);
      q.r.classList.toggle('mute', !!o.mute);
      q.r.classList.toggle('sel', i === sel);
      if (i === sel) q.r.scrollIntoView({ block: 'nearest' });
    });
    return L;
  };
  return { draw, people };
}

// на ступеньку тише или громче; у заглушённого «громче» сначала возвращает голос
const shift = (net, o, d) => {
  if (o.mute) {
    if (d > 0) net.mute([o], false);
    return;
  }
  const k = o.k || 1, i = STEPS.reduce((a, v, j) => (Math.abs(v - k) < Math.abs(STEPS[a] - k) ? j : a), 0);
  net.level(o, STEPS[Math.max(0, Math.min(STEPS.length - 1, i + d))]);
};

export function makePlayers({ box, touch, ...o }) {
  const { net, voice } = o, body = el('div', 'rows'), rows = makeRows(body, o), foot = el('div', 'foot');
  let on = false, sel = 0, last = 0;
  const all = el('button');
  all.type = 'button';
  all.onclick = (e) => {
    e.stopPropagation();
    w.all();
  };
  if (!touch) foot.append(el('p', 'mine', 'E: взять выбранного силой'));
  if (touch) {
    const x = el('button', '', 'закрыть');
    x.type = 'button';
    x.onclick = (e) => {
      e.stopPropagation();
      w.close();
    };
    if (voice) foot.append(all);
    foot.append(x);
  } else if (voice) {
    foot.append(
      el(
        'p',
        '',
        'колесо: выбрать. Клик или цифра: заглушить. ← → или правый клик: громкость. 0: заглушить всех',
      ),
    );
  }
  box.append(body, foot);
  const draw = () => {
    const L = rows.draw(touch || (!voice && !o.force.on) ? -1 : sel);
    foot.hidden = !touch && !L.length;
    all.hidden = !L.length;
    all.textContent = L.some((q) => !q.mute) ? 'заглушить всех' : 'включить всех';
  };
  const w = {
    get on() {
      return on;
    },
    rows: (b) => makeRows(b, o),
    open() {
      on = true;
      sel = 0;
      box.hidden = false;
      draw();
    },
    close() {
      on = false;
      box.hidden = true;
    },
    turn(d) {
      const n = net.others.size;
      if (n) sel = (sel + d + n) % n;
      draw();
    },
    hit(i = sel) {
      const q = rows.people()[i];
      if (!q || !voice) return;
      sel = i;
      net.mute([q]);
      draw();
    },
    // громкость выбранного; правый клик идёт по кругу
    soft(d = -1, ring = false) {
      const q = rows.people()[sel];
      if (!q || !voice) return;
      if (ring && (q.k || 1) <= STEPS[0]) net.level(q, 1);
      else shift(net, q, d);
      draw();
    },
    all() {
      if (!voice) return;
      const L = rows.people();
      net.mute(L, L.some((q) => !q.mute));
      draw();
    },
    // true: клавиша ушла списку
    key(code) {
      const m = /^(?:Digit|Numpad)(\d)$/.exec(code);
      if (m) +m[1] ? w.hit(m[1] - 1) : w.all();
      else if (code === 'ArrowDown' || code === 'ArrowUp') w.turn(code === 'ArrowDown' ? 1 : -1);
      else if (code === 'ArrowLeft' || code === 'ArrowRight') w.soft(code === 'ArrowRight' ? 1 : -1);
      else if (code === 'Enter') w.hit();
      else if (code === 'KeyE' && o.force.on) {
        const q = rows.people()[sel];
        if (q) o.force.take(q);
      } else return false;
      return true;
    },
    update(t) {
      if (!on || (t - last < 0.25 && t >= last)) return;
      last = t;
      draw();
    },
  };
  return w;
}
