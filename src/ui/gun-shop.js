import { asset } from '../core/assets.js';
import { ARMS, GUN } from '../gameplay/arsenal.js';

// Прилавок оружейного: слева стволы, справа выбранный крупно, что умеет и сколько стоит.
const el = (t, c, s) => {
  const o = document.createElement(t);
  if (c) o.className = c;
  if (s !== undefined) o.textContent = s;
  return o;
};
const VEST = 'vest', PRICE = 180, L = [...ARMS].sort((a, b) => GUN[a].price - GUN[b].price).concat(VEST);
const vestPic =
  '<svg viewBox="0 0 640 240" aria-hidden="true"><g transform="translate(235 14)"><path d="M28 0h34c4 22 44 22 48 0h34c2 40 12 58 26 70v128c0 8-6 14-14 14H16c-8 0-14-6-14-14V70C16 58 26 40 28 0z" fill="#3f4634"/><path d="M26 76h120v52H26zM26 138h34v56H26zM69 138h34v56H69zM112 138h34v56h-34z" fill="#535b42" stroke="#2b3022" stroke-width="4"/><path d="M26 150h34M69 150h34M112 150h34M34 92h104M34 108h104" stroke="#2b3022" stroke-width="4"/></g></svg>';
const k01 = (v, a, b) => Math.max(0.06, Math.min(1, (v - a) / (b - a)));

export function makeArmory({ box, bag, hands, audio, say, api }) {
  let on = false, sel = 7, hello = '';
  const pic = (k) => {
    if (k === VEST) {
      const d = el('div', 'pic');
      d.innerHTML = vestPic;
      return d;
    }
    const i = el('img', 'pic');
    i.alt = '';
    i.src = asset(`items/g${k}.webp`);
    return i;
  };
  const pay = (n) => {
    if (bag.rub < n) {
      hello = 'Не хватает. В долг не даю, без обид.';
      audio.hit('dry', api.p);
      draw();
      return false;
    }
    bag.rub -= n;
    api.save();
    audio.hit('clink', api.p);
    return true;
  };
  const buy = () => {
    if (sel === VEST) {
      if (api.armor() >= 100 || !pay(PRICE)) return;
      api.vest();
      audio.hit('craft', api.p);
      hello = 'Сидит как влитой. Пулю держит, лом не держит.';
    } else {
      const g = GUN[sel], own = hands.arms[sel].own;
      if (own && hands.arms[sel].ammo >= g.max) return;
      if (!pay(own ? g.cost : g.price)) return;
      hands.buy(sel, !own, own || g.toss ? g.pack : g.mag);
      audio.hit('load', api.p);
      hello = own ? 'Держи пачку. Ещё?' : 'Владей. Я тебя не видел, ты меня тоже.';
    }
    draw();
  };
  const bar = (t, v) => {
    const r = el('div', 'bar'), i = el('i');
    i.style.setProperty('--v', v);
    r.append(el('span', '', t), i);
    return r;
  };
  const draw = () => {
    const y = box.querySelector('.list')?.scrollTop || 0,
      top = el('header'),
      list = el('div', 'list'),
      info = el('div', 'info'),
      x = el('button', 'x', api.touch ? 'закрыть' : 'Esc');
    x.type = 'button';
    x.setAttribute('aria-label', 'выйти из оружейного');
    x.onclick = () => shop.close();
    top.append(el('h2', '', 'оружейный'), el('p', '', `${bag.rub} р`), x);
    for (const k of L) {
      const vest = k === VEST, g = GUN[k], own = vest ? api.armor() > 0 : hands.arms[k].own, b = el('button', 'gun');
      b.type = 'button';
      b.setAttribute('aria-pressed', k === sel);
      b.append(
        pic(k),
        el('strong', '', vest ? 'броник' : g.name),
        el('span', own ? 'own' : '', own ? 'есть' : `${vest ? PRICE : g.price} р`),
      );
      b.onclick = () => {
        sel = k;
        hello = '';
        audio.hit('tick', api.p);
        draw();
      };
      list.append(b);
    }
    const vest = sel === VEST, g = GUN[sel], a = hands.arms[sel], go = el('button', 'go');
    go.type = 'button';
    go.onclick = buy;
    info.append(pic(sel), el('h3', '', vest ? 'броник' : g.name));
    info.append(el('p', '', vest ? 'Снят со склада. Пока цел, забирает на себя две трети урона от пуль.' : g.text));
    if (vest) {
      const full = api.armor() >= 100;
      go.textContent = full ? 'уже надет' : `надеть, ${PRICE} р`;
      go.disabled = full;
      info.append(bar('прочность', Math.max(0.02, api.armor() / 100)));
    } else {
      info.append(
        bar('урон', k01(Math.sqrt(g.dmg * (g.pel || 1)), 1, Math.sqrt(420))),
        ...(g.toss
          ? [bar('взрыв', k01(g.toss.R * g.toss.k, 2, 13))]
          : [bar('темп', k01(Math.log(1 / g.cd), -0.4, Math.log(16)))]),
        bar('дальность', k01(g.range || (g.long ? 140 : 90), 20, 260)),
        ...(g.toss ? [] : [bar('магазин', k01(g.mag, 0, 32))]),
      );
      const full = a.own && a.ammo >= g.max;
      go.textContent = !a.own
        ? `купить${g.toss ? ` ${g.pack} шт` : ''}, ${g.price} р`
        : full
        ? (g.toss ? 'больше не унесёшь' : 'патронов под завязку')
        : `${g.toss ? 'ещё' : 'патроны'} ${g.pack} шт, ${g.cost} р`;
      go.disabled = full;
      if (a.own) info.append(el('p', 'left', `у тебя ${a.mag + a.ammo} из ${g.max + g.mag}`));
    }
    info.append(go);
    if (hello) info.append(el('p', 'said', hello));
    box.replaceChildren(top, list, info);
    list.scrollTop = y;
    list.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  };
  const shop = {
    get on() {
      return on;
    },
    open() {
      if (on) return;
      on = true;
      hello = 'Показывай пальцем, руками не лапай.';
      if (hands.mode > 6) sel = hands.mode;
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
    buy,
    pick(k) {
      sel = k;
      draw();
    },
    key(code) {
      const i = L.indexOf(sel),
        d = { ArrowDown: 1, KeyS: 1, ArrowRight: 1, ArrowUp: -1, KeyW: -1, ArrowLeft: -1 }[code];
      if (d) {
        hello = '';
        shop.pick(L[(i + d + L.length) % L.length]);
        audio.hit('tick', api.p);
      } else if (code === 'Enter' || code === 'Space' || code === 'KeyE') buy();
      else if (code === 'Escape' || code === 'KeyP') shop.close();
    },
  };
  return shop;
}
