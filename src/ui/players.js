// Кто на сервере: держишь Tab, на телефоне нажимаешь на «онлайн». Здесь же каждому можно выключить голос.
const el = (t, c, s) => {
  const o = document.createElement(t);
  if (c) o.className = c;
  if (s !== undefined) o.textContent = s;
  return o;
};
const far = (d) => (d > 950 ? (d / 1000).toFixed(1).replace('.', ',') + ' км' : Math.round(d) + ' м');

// строки не пересоздаём, а обновляем: иначе палец нажимает на кнопку, которой уже нет
function makeRows(box, { net, me, at, voice }) {
  const rows = new Map(), title = el('h3'), self = el('p', 'me'), list = el('div', 'people'), none = el('p', 'none');
  self.append(el('b'), el('span', '', 'ты'));
  none.textContent = 'больше никого';
  box.replaceChildren(title, self, list, none);
  const make = (o) => {
    const r = el('p'), k = el('i'), n = el('b'), s = el('em', '', 'говорит'), d = el('span'), b = el('button');
    b.type = 'button';
    b.onclick = (e) => {
      e.stopPropagation();
      b.blur();
      net.mute([o]);
      draw();
    };
    r.append(k, n, s, d);
    if (voice) r.append(b);
    return { r, k, n, s, d, b };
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
      q.r.classList.toggle('loud', o.loud > 0.05);
      q.r.classList.toggle('mute', !!o.mute);
      q.r.classList.toggle('sel', i === sel);
      if (i === sel) q.r.scrollIntoView({ block: 'nearest' });
    });
    return L;
  };
  return { draw, people };
}

export function makePlayers({ box, touch, ...o }) {
  const { net, voice } = o, body = el('div', 'rows'), rows = makeRows(body, o), foot = el('div', 'foot');
  let on = false, sel = 0, last = 0;
  const all = el('button');
  all.type = 'button';
  all.onclick = (e) => {
    e.stopPropagation();
    w.all();
  };
  if (touch) {
    const x = el('button', '', 'закрыть');
    x.type = 'button';
    x.onclick = (e) => {
      e.stopPropagation();
      w.close();
    };
    if (voice) foot.append(all);
    foot.append(x);
  } else if (voice) foot.append(el('p', '', 'цифра или колесо и клик: заглушить. 0: всех сразу'));
  box.append(body, foot);
  const draw = () => {
    const L = rows.draw(touch || !voice ? -1 : sel);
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
      else if (code === 'Enter') w.hit();
      else return false;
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
