// Управление пальцами: слева ходить, справа смотреть, кнопки поверх экрана.
// g: общее с main.js состояние (куда смотрим, летим ли, от чьего лица).
import { cfg } from './settings.js';
import { clamp } from '../core/utils.js';

const WHEEL = { tLeft: 'KeyA', tRight: 'KeyD', tGas: 'KeyW', tBack: 'KeyS' };

export function touchControls(
  g,
  { $, TP, TW, beam, cv, giveUp, hands, home, hub, keys, say, size, stick, swear, toFly, turn, wide, reach },
) {
  const base = $('stick'), knob = base.firstElementChild, pad = $('pad'), T0 = new Map(), H = document.documentElement;
  // за рулём: 0 всё кнопками, 1 педали и джойстик, 2 один джойстик
  let wheeled = false;
  const pedals = () => wheeled && cfg.drv < 2, buttons = () => wheeled && cfg.drv < 1;
  const rest = () => {
    stick.f = stick.s = 0;
    stick.run = stick.lock = false;
    base.classList.remove('run');
  };
  const down = (e, look) => {
    e.preventDefault();
    for (const q of e.changedTouches) {
      if (WHEEL[q.target.id]) continue; // на педали и руле камера не крутится
      const [X, Y] = TP(q), L = !look && !buttons() && X < TW() * 0.42 && ![...T0.values()].some((v) => v.L);
      T0.set(q.identifier, { L, x: X, y: Y });
      if (L) {
        rest();
        Object.assign(base.style, { left: X + 'px', top: Y + 'px', bottom: 'auto' });
        base.classList.add('on');
      }
    }
  };
  const drag1 = (e) => {
    e.preventDefault();
    for (const q of e.changedTouches) {
      const v = T0.get(q.identifier);
      if (!v) continue;
      const [X, Y] = TP(q), dx = X - v.x, dy = Y - v.y;
      if (v.L) {
        const d = Math.hypot(dx, dy), R = 50 * reach(), c = Math.min(1, R / (d || 1));
        stick.s = (dx * c) / R;
        stick.f = (-dy * c) / R;
        stick.run = d > R + 12;
        stick.lock = dy < -R - 22 && Math.abs(dx) < 46;
        if (pedals()) {
          stick.f = 0;
          stick.run = stick.lock = false;
        }
        base.classList.toggle('run', stick.run);
        knob.style.transform = `translate(${dx * c / reach()}px, ${dy * c / reach()}px)`;
      } else {
        const k = (0.0032 + Math.min(0.0034, Math.hypot(dx, dy) * 0.00016)) * (cfg.sens / 100) * (1 - hands.slow);
        g.yaw -= dx * k;
        g.pitch = clamp(g.pitch - dy * k * 0.8 * (cfg.invY ? -1 : 1), -1.45, 1.45);
        v.x = X;
        v.y = Y;
      }
    }
  };
  const up = (e) => {
    for (const q of e.changedTouches) {
      if (T0.get(q.identifier)?.L) {
        if (stick.lock) {
          stick.f = 1;
          stick.s = 0;
          stick.run = true;
        } else rest();
        base.classList.remove('on');
        Object.assign(base.style, { left: '', top: '', bottom: '' });
        knob.style.transform = '';
      }
      T0.delete(q.identifier);
    }
  };
  // палец на кнопке тоже крутит камеру
  for (const [o, look] of [[cv, false], [pad, true]]) {
    o.addEventListener('touchstart', (e) => down(e, look), { passive: false });
    o.addEventListener('touchmove', drag1, { passive: false });
    o.addEventListener('touchend', up);
    o.addEventListener('touchcancel', up);
  }
  const tap = (id, f, off) => {
    const o = $(id);
    o.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (g.playing) f(o);
    });
    if (off) { for (const n of ['pointerup', 'pointercancel']) o.addEventListener(n, () => off(o)); }
  };
  tap('tJump', () => {
    if (!g.fly) g.wantJump = true;
    keys.add('Space');
  }, () => keys.delete('Space'));
  tap('tLow', (b) => {
    if (g.fly) {
      keys.add('KeyC');
      return;
    }
    stick.low = !stick.low;
    b.setAttribute('aria-pressed', stick.low);
  }, () => keys.delete('KeyC'));
  tap('tHome', () => home());
  tap('tMenu', () => {
    rest();
    hub.open('карта');
  });
  tap('tFly', toFly);
  tap('tView', () => {
    g.third = !g.third;
  });
  for (const id of ['tHit', 'tHit2']) tap(id, () => hands.use(), () => hands.trig(false));
  tap('tAim', () => hands.aimOn(cfg.hold ? true : !hands.aiming), () => cfg.hold && hands.aimOn(false));
  tap('tLoad', () => hands.reload());
  tap('tSpit', () => hands.spit());
  // голос телефон пускает только с полного касания, поэтому не pointerdown, а click
  $('tSwear').addEventListener('click', () => g.playing && swear());
  $('tRot').setAttribute('aria-pressed', g.wantTurn);
  tap('tRot', (b) => {
    g.wantTurn = !g.wantTurn;
    b.setAttribute('aria-pressed', g.wantTurn);
    try {
      localStorage.setItem('rayon.turn', g.wantTurn ? '1' : '0');
    } catch { /* хранилища нет */ }
    turn(true);
    size();
    wide();
    say(g.wantTurn ? 'экран боком' : 'экран не крутится');
  });
  tap('tPhone', () => {
    rest();
    g.phone();
  });
  tap('tSkate', () => g.board());
  tap('tPack', () => {
    rest();
    hub.open('инвентарь');
  });
  tap('tGive', () => giveUp());
  tap('tForce', () => g.grip());
  tap('tBeam', beam);
  // руль и педали. Палец может съехать с «влево» на «вправо», не отрываясь
  const held = new Map();
  let floor = 0;
  const wheel = () => {
    const on = new Set(held.values());
    for (const [id, code] of Object.entries(WHEEL)) {
      on.has(id) ? keys.add(code) : keys.delete(code);
      $(id).classList.toggle('hit', on.has(id));
    }
    // газ в пол: через секунду машина идёт на полную
    clearTimeout(floor);
    if (!on.has('tGas')) stick.run = false;
    else if (!stick.run) floor = setTimeout(() => stick.run = true, 900);
  };
  for (const id of Object.keys(WHEEL)) {
    $(id).addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!g.playing) return;
      held.set(e.pointerId, id);
      wheel();
    });
  }
  addEventListener('pointermove', (e) => {
    const was = held.get(e.pointerId);
    if (!was) return;
    const id = document.elementFromPoint(e.clientX, e.clientY)?.closest('button')?.id;
    if (!WHEEL[id] || id === was) return;
    held.set(e.pointerId, id);
    wheel();
  });
  for (const n of ['pointerup', 'pointercancel']) {
    addEventListener(n, (e) => held.delete(e.pointerId) && wheel(), true);
  }
  tap('tNos', () => keys.add('KeyX'), () => keys.delete('KeyX'));
  tap('tBrake', () => keys.add('Space'), () => keys.delete('Space'));
  return {
    // сел за руль или вышел: ни газ, ни автобег не должны остаться нажатыми
    wheel(on) {
      if (on === wheeled) return;
      wheeled = on;
      held.clear();
      wheel();
      rest();
      for (const [k, v] of T0) if (v.L) T0.delete(k);
      base.classList.remove('on');
      Object.assign(base.style, { left: '', top: '', bottom: '' });
      knob.style.transform = '';
    },
  };
}
