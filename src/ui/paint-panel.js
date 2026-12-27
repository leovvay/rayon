import { CAN, CAPS, COLORS, PEN, TOOLS } from '../gameplay/graffiti.js';

// Краски: чем рисую, какой кэп, какой цвет. Открывается на R, на телефоне кнопкой с каплей.
const el = (t, c, s) => {
  const o = document.createElement(t);
  if (c) o.className = c;
  if (s !== undefined) o.textContent = s;
  if (t === 'button') o.type = 'button';
  return o;
};

export function makePaintPanel({ box, hands, graf, audio, say, api }) {
  let on = false, sure = false;
  const mode = () => (hands.mode === PEN ? PEN : CAN);
  const set = (o) => {
    sure = false;
    graf().set(mode(), o);
    hands.refresh();
    audio.hit('tick', api.p);
    draw();
  };
  const draw = () => {
    const m = mode(),
      G = graf(),
      now = G.now[m],
      top = el('header'),
      x = el('button', 'x', api.touch ? 'закрыть' : 'Esc');
    box.style.setProperty('--ink', G.hex(m));
    x.setAttribute('aria-label', 'закрыть краски');
    x.onclick = () => panel.close();
    top.append(el('h2', '', 'краски'), x);
    const kind = el('div', 'kind');
    for (const [k, t] of [[CAN, 'баллон'], [PEN, 'маркер']]) {
      const b = el('button', '', t);
      b.setAttribute('aria-pressed', k === m);
      b.onclick = () => {
        hands.pick(k);
        set({});
      };
      kind.append(b);
    }
    const caps = el('div', 'caps');
    CAPS[m].forEach((k, i) => {
      const b = el('button'), d = el('i');
      d.style.setProperty('--d', Math.max(5, Math.min(38, TOOLS[k].r * 340)) + 'px');
      if (TOOLS[k].fan) d.className = 'fan';
      if (TOOLS[k].pen === 2) d.className = 'nib';
      if (TOOLS[k].pen && TOOLS[k].drip) d.className = 'mop';
      b.append(d, el('span', '', TOOLS[k].t));
      b.setAttribute('aria-pressed', i === now.cap);
      b.onclick = () => set({ cap: i });
      caps.append(b);
    });
    const cols = el('div', 'cols');
    COLORS.forEach(([t, c], i) => {
      const b = el('button');
      b.style.background = c;
      b.setAttribute('aria-label', t);
      b.title = t;
      b.setAttribute('aria-pressed', i === now.color);
      b.onclick = () => set({ color: i });
      cols.append(b);
    });
    const own = el('label', 'own'), pick = el('input');
    pick.type = 'color';
    pick.value = now.own;
    pick.oninput = () => {
      graf().set(mode(), { own: pick.value, color: -1 });
      hands.refresh();
      box.style.setProperty('--ink', pick.value);
      for (const b of cols.children) b.setAttribute('aria-pressed', false);
      own.classList.add('on');
    };
    own.classList.toggle('on', now.color < 0);
    own.append(
      pick,
      el('span', '', now.color < 0 ? 'свой цвет' : `${COLORS[now.color][0]}. Нужен другой: выбери свой`),
    );
    const wipe = el('button', 'wipe', sure ? 'точно стереть всё моё?' : 'стереть мои рисунки');
    wipe.disabled = !G.mine;
    wipe.onclick = () => {
      if (!sure) {
        sure = true;
        draw();
        return;
      }
      sure = false;
      graf().wipe();
      say('стены чистые: твои рисунки стёрты');
      draw();
    };
    box.replaceChildren(top, kind, caps, cols, own, wipe);
  };
  const panel = {
    get on() {
      return on;
    },
    open() {
      if (on) return;
      on = true;
      sure = false;
      api.freeze();
      document.documentElement.classList.add('hub');
      box.hidden = false;
      draw();
    },
    close(back = true) {
      if (!on) return;
      on = false;
      box.hidden = true;
      box.replaceChildren();
      document.documentElement.classList.remove('hub');
      api.back(back);
    },
    key(code) {
      const m = mode(), now = graf().now[m], N = COLORS.length, d = /^(?:Digit|Numpad)([1-4])$/.exec(code);
      const go =
        { ArrowRight: 1, KeyD: 1, ArrowLeft: -1, KeyA: -1, ArrowDown: 8, KeyS: 8, ArrowUp: -8, KeyW: -8 }[code];
      if (go) set({ color: (Math.max(0, now.color) + go + N) % N });
      else if (d && +d[1] <= CAPS[m].length) set({ cap: +d[1] - 1 });
      else if (code === 'KeyQ') {
        hands.pick(m === CAN ? PEN : CAN);
        set({});
      } else if (['Escape', 'KeyR', 'Enter', 'KeyE', 'KeyP'].includes(code)) panel.close();
    },
  };
  return panel;
}
