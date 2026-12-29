// Раскладка кнопок под свои пальцы: двигаешь, меняешь размер и прозрачность. Боком и стоя запоминается отдельно.
import { clamp } from '../core/utils.js';

const NAMES = {
  stick: 'ходьба',
  tHit: 'огонь и удар',
  tHit2: 'огонь слева',
  tAim: 'прицел',
  tJump: 'прыжок',
  tLow: 'присесть',
  tLoad: 'перезарядка',
  tSwear: 'обматерить',
  tSpit: 'харкнуть',
  tPack: 'инвентарь',
  gunbar: 'стволы',
  act: 'действие',
  radar: 'карта',
  tMenu: 'меню',
  tView: 'вид',
  tPhone: 'телефон',
  tSkate: 'скейт',
  tFly: 'полёт',
  tGive: 'сбросить звёзды',
  tForce: 'сила',
  tHome: 'домой',
  tRot: 'поворот экрана',
  tLeft: 'руль влево',
  tRight: 'руль вправо',
  tGas: 'газ',
  tBack: 'тормоз и назад',
  tBrake: 'ручник',
  tBeam: 'мигалки',
  tNos: 'нитро',
};
const KEY = 'rayon.pad', H = document.documentElement;

export function makePadEditor({ box, pt, size, onOpen, onClose }) {
  const $ = (id) => document.getElementById(id);
  let D = { l: {}, p: {} }, on = false, sel = 'tHit', drag = null, car = false, frame = null, ui = null;
  try {
    const q = JSON.parse(localStorage.getItem(KEY) || 'null');
    for (const s of ['l', 'p']) {
      for (const [k, v] of Object.entries(q?.[s] || {})) {
        if (NAMES[k] && Array.isArray(v) && v.length === 4 && v.every(Number.isFinite)) D[s][k] = v;
      }
    }
  } catch { /* хранилища нет */ }
  const side = () => (H.classList.contains('turn') || innerWidth > innerHeight ? 'l' : 'p'),
    of = (id) => D[side()][id] || [0, 0, 1, 1];
  const put = (id) => {
    const o = $(id), [x, y, k, a] = of(id), S = o.style;
    if (!D[side()][id]) { for (const n of ['--dx', '--dy', '--k', '--o']) S.removeProperty(n); }
    else {
      S.setProperty('--dx', x + 'px');
      S.setProperty('--dy', y + 'px');
      S.setProperty('--k', k);
      S.setProperty('--o', a);
    }
  };
  const apply = () => Object.keys(NAMES).forEach(put),
    save = () => {
      try {
        localStorage.setItem(KEY, JSON.stringify(D));
      } catch { /* хранилища нет */ }
    };
  // прямоугольник кнопки в координатах игры, даже когда экран повёрнут
  const rect = (id) => {
    const r = $(id).getBoundingClientRect();
    if (!r.width) return null;
    const a = pt({ clientX: r.left, clientY: r.top }), b = pt({ clientX: r.right, clientY: r.bottom });
    return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) };
  };
  const mark = () => {
    const r = rect(sel);
    frame.hidden = !r;
    if (r) {
      Object.assign(frame.style, {
        transform: `translate(${r.x0 - 5}px, ${r.y0 - 5}px)`,
        width: r.x1 - r.x0 + 10 + 'px',
        height: r.y1 - r.y0 + 10 + 'px',
      });
    }
  };
  const show = () => {
    const [, , k, a] = of(sel);
    ui.name.textContent = NAMES[sel];
    ui.k.value = Math.round(k * 100);
    ui.kn.textContent = ui.k.value + '%';
    ui.a.value = Math.round(a * 100);
    ui.an.textContent = ui.a.value + '%';
    ui.car.textContent = car ? 'пешком' : 'за рулём';
    mark();
  };
  const set = (i, v) => {
    const q = [...of(sel)];
    q[i] = v;
    D[side()][sel] = q;
    put(sel);
    show();
  };
  const mode = (v) => {
    car = v;
    H.classList.toggle('padcar', car);
    H.classList.toggle('padfoot', !car);
    sel = car ? 'tGas' : 'tHit';
    show();
  };
  const build = () => {
    const el = (t, c, s) => {
      const o = document.createElement(t);
      if (c) o.className = c;
      if (s) o.textContent = s;
      return o;
    };
    const bar = el('div', 'bar'), name = el('strong'), btns = el('div', 'btns');
    const line = (t, a, b, f) => {
      const l = el('label'), i = el('input'), n = el('b');
      Object.assign(i, { type: 'range', min: a, max: b, step: 5 });
      i.oninput = () => f(+i.value / 100);
      l.append(el('span', '', t), i, n);
      return [l, i, n];
    };
    const [l1, k, kn] = line('размер', 60, 170, (v) => set(2, v)),
      [l2, a, an] = line('видимость', 15, 100, (v) => set(3, v));
    const but = (t, f, c) => {
      const b = el('button', c, t);
      b.type = 'button';
      b.onclick = f;
      btns.append(b);
      return b;
    };
    const carB = but('за рулём', () => mode(!car));
    but('как было', () => {
      D[side()] = {};
      apply();
      show();
    });
    but('готово', () => ed.close(), 'go');
    bar.append(name, l1, l2, btns);
    frame = el('div', 'frame');
    box.replaceChildren(frame, bar);
    ui = { bar, name, k, kn, a, an, car: carB };
  };
  box.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.bar')) return;
    e.preventDefault();
    const [x, y] = pt(e);
    let best = null, bd = 34;
    for (const id of Object.keys(NAMES)) {
      const r = rect(id);
      if (!r) continue;
      const d = Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1)) +
        Math.hypot((r.x0 + r.x1) / 2 - x, (r.y0 + r.y1) / 2 - y) * 0.1;
      if (d < bd) {
        bd = d;
        best = id;
      }
    }
    if (!best) return;
    sel = best;
    const [dx, dy] = of(sel), r = rect(sel);
    drag = { id: e.pointerId, x, y, dx, dy, cx: (r.x0 + r.x1) / 2, cy: (r.y0 + r.y1) / 2 };
    try {
      box.setPointerCapture(e.pointerId);
    } catch { /* палец уже убрали */ }
    show();
  });
  box.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const [x, y] = pt(e), [w, h] = size(), q = [...of(sel)];
    q[0] = Math.round(drag.dx + clamp(drag.cx + x - drag.x, 18, w - 18) - drag.cx);
    q[1] = Math.round(drag.dy + clamp(drag.cy + y - drag.y, 18, h - 18) - drag.cy);
    D[side()][sel] = q;
    put(sel);
    // панель не должна закрывать то, что двигаешь
    ui.bar.classList.toggle('low', y > h * 0.45);
    show();
  });
  for (const n of ['pointerup', 'pointercancel']) {
    box.addEventListener(n, (e) => {
      if (drag?.id !== e.pointerId) return;
      drag = null;
      save();
    });
  }
  addEventListener('resize', () => setTimeout(apply, 60));
  const ed = {
    get on() {
      return on;
    },
    names: NAMES,
    scale: (id) => of(id)[2],
    apply,
    open() {
      if (on) return;
      onOpen();
      on = true;
      build();
      box.hidden = false;
      H.classList.add('padedit');
      mode(false);
    },
    close() {
      if (!on) return;
      on = false;
      save();
      box.hidden = true;
      H.classList.remove('padedit', 'padfoot', 'padcar');
      onClose?.();
    },
  };
  apply();
  return ed;
}
