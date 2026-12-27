import { CHOP } from '../gameplay/arsenal.js';

// Полоса внизу на телефоне: два последних ствола, граната и бинт. Коснулся: взял, ещё раз: убрал, подержал: колесо.
const el = (t, c) => {
  const o = document.createElement(t);
  if (c) o.className = c;
  o.type = 'button';
  return o;
};

export function makeGunBar({ paint, box, hands, pack, wheel, health, playing }) {
  const pair = [7, 5], used = [2, 1];
  let key = '', n = 2, timer = 0, was = 0;
  const A = el('button', 'gun'),
    B = el('button', 'gun'),
    G = el('button', 'side'),
    P = el('button', 'side ink'),
    M = el('button', 'side heal');
  M.setAttribute('aria-label', 'перевязаться');
  box.append(A, B, G, P, M);
  const press = (o, f) => {
    let held = false;
    o.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!playing()) return;
      held = false;
      clearTimeout(timer);
      timer = setTimeout(() => {
        held = true;
        wheel.open();
      }, 320);
    });
    o.addEventListener('pointerup', () => {
      clearTimeout(timer);
      if (!held && playing()) f();
    });
    o.addEventListener('pointercancel', () => clearTimeout(timer));
  };
  const take = (k) => hands.pick(hands.mode === k ? 0 : k), bang = () => (pack.num('molotov') ? 4 : 3);
  press(A, () => take(pair[0]));
  press(B, () => take(pair[1]));
  press(G, () => (hands.mode === bang() ? hands.pick(was || 0) : take(bang())));
  press(P, () => (hands.mode === 20 ? hands.pick(was || 0) : paint(hands.mode === 19 ? 20 : 19)));
  press(M, () => pack.quick('bint'));
  const face = (o, k, on) => {
    const f = pack.face(k), a = k > 6 ? hands.arms[k] : null;
    o.innerHTML = f.html;
    const b = document.createElement('b');
    if (a) {
      const toss = k > 15;
      b.textContent = toss ? a.ammo : a.mag;
      const s = document.createElement('small');
      s.textContent = ' / ' + a.ammo;
      if (!toss) b.append(s);
    } else b.textContent = f.count;
    o.append(b);
    o.setAttribute('aria-label', f.name);
    o.setAttribute('aria-pressed', on);
  };
  return () => {
    const m = hands.mode;
    if ((m > 4 && m < 19) || m === CHOP || m === 1) {
      let i = pair.indexOf(m);
      if (i < 0) pair[i = used[0] < used[1] ? 0 : 1] = m;
      if (was !== m) used[i] = ++n;
      was = m;
    }
    // чего уже нет, меняем на то, что есть
    pair.forEach((k, i) => {
      if (k > 6 && !hands.has(k)) pair[i] = pair[1 - i] === 5 ? 6 : 5;
    });
    const g = bang(), low = health() < 100 && pack.num('bint') > 0, c = (k) => pack.face(k).count;
    const q = [
      m,
      ...pair,
      c(pair[0]),
      c(pair[1]),
      ...pair.map((k) => hands.arms[k] && hands.arms[k].mag + hands.arms[k].ammo / 1000),
      g,
      c(g),
      low,
    ].join();
    if (q === key) return;
    key = q;
    face(A, pair[0], m === pair[0]);
    face(B, pair[1], m === pair[1]);
    face(G, g, m === g);
    face(P, m === 20 ? 20 : 19, m > 18);
    G.hidden = !pack.face(g).have;
    M.hidden = !low;
    if (low) face(M, 'bint', false);
  };
}
