// Сила главного: поднять игрока в воздух, носить, швырнуть, запустить в небо, заморозить, уронить всех вокруг.
// Каждая команда подписана ключом главного. Тело двигает у себя тот, кого взяли, остальные видят его как обычно.
const HOLD = 1, TOSS = 2, ICE = 3, FREE = 4, WAVE = 6;
const REACH = 45, ICE_SEC = 12, WAVE_R = 30;
const num = (v, m) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= m;

export function makePowers({ boss, net, box, touch, say, api, body }) {
  // ── у того, кого взяли ──
  let seen = 0, busy = false, next = null;
  const good = (w) =>
    Array.isArray(w) && w.length === 7 && num(w[0], 1e14) && num(w[1], 1e14) && Number.isInteger(w[2]) &&
    num(w[3], 2100) && num(w[4], 300) && num(w[5], 2100) && typeof w[6] === 'string' && w[6].length < 100;
  async function read(w) {
    if (!good(w) || w[0] <= seen || boss.on || (w[1] && w[1] !== net.born)) return;
    if (Math.abs(Date.now() - w[0]) > 3e5) return; // старая запись
    if (busy) { // пока проверяем одну, запоминаем самую свежую
      if (!next || w[0] > next[0]) next = w;
      return;
    }
    busy = true;
    const ok = await boss.proof(w);
    busy = false;
    if (next) {
      const q = next;
      next = null;
      setTimeout(() => read(q));
    }
    if (!ok || w[0] <= seen) return;
    seen = w[0];
    const [, , k, a, b, c] = w;
    if (k === HOLD) body.hold(a, b, c);
    else if (k === TOSS) {
      const v = Math.hypot(a, b, c), q = v > 42 ? 42 / v : 1;
      body.toss(a * q, b * q, c * q);
    } else if (k === ICE) body.ice(Math.min(20, Math.max(1, a)));
    else if (k === FREE) body.free();
    else if (k === WAVE) {
      const p = api.p(), dx = p.x - a, dz = p.z - c, d = Math.hypot(dx, dz);
      if (d > WAVE_R || Math.abs(p.y - b) > 12) return;
      const l = d || 1, v = 9 * (1 - d / WAVE_R) + 3;
      body.toss((dx / l) * v, 5.5, (dz / l) * v);
    }
  }

  // ── у главного ──
  let cur = null, far = 6, sent = 0, sign = false, last = 0;
  const tell = async (k, to, a = 0, b = 0, c = 0) => {
    const T = last = Math.max(Date.now(), last + 1);
    net.power(await boss.seal([T, to, k, +a.toFixed(2), +b.toFixed(2), +c.toFixed(2)]), T);
  };
  const who = (o) => o.name || 'чувак';
  const bar = document.createElement('p'), row = document.createElement('div'), title = document.createElement('b');
  const B = (key, t, f) => {
    const b = document.createElement('button');
    b.type = 'button';
    if (!touch) {
      const k = document.createElement('kbd');
      k.textContent = key;
      b.append(k);
    }
    b.append(t);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      f();
    });
    row.append(b);
  };
  const show = () => {
    box.hidden = !cur;
    if (cur) title.textContent = who(cur.o);
  };
  const drop = () => {
    cur = null;
    show();
  };
  const w = {
    read,
    get cur() {
      return cur?.o || null;
    },
    // кто на мушке: не обязательно попадать точно
    aimed() {
      const e = api.eye(), d = api.dir();
      let b = null, m = 0.12;
      for (const o of net.others.values()) {
        const x = o.x - e.x, y = o.y + 1 + api.lift(o.x, o.z) - e.y, z = o.z - e.z, l = Math.hypot(x, y, z);
        if (l > REACH) continue;
        const a = Math.acos(Math.min(1, (x * d.x + y * d.y + z * d.z) / (l || 1))) - 0.6 / Math.max(l, 1);
        if (a < m) {
          m = a;
          b = o;
        }
      }
      return b;
    },
    take(o = w.aimed()) {
      if (!boss.on) return;
      if (!o) {
        say(
          net.others.size ? 'никого на мушке: наведись на чувака или возьми его из списка' : 'на сервере больше никого',
        );
        return;
      }
      const e = api.eye();
      far = Math.max(4, Math.min(12, Math.hypot(o.x - e.x, o.z - e.z)));
      cur = { o, t: 0, told: false };
      sent = 0;
      api.sound('swing');
      show();
    },
    grip: () => (cur ? w.free() : w.take()),
    free() {
      if (!cur) return;
      tell(FREE, cur.o.j);
      cur.o.held = null;
      drop();
    },
    throwIt(vx, vy, vz) {
      const o = cur.o;
      tell(TOSS, o.j, vx, vy, vz);
      if (o.held) o.held = { ...o.held, v: [vx, vy, vz], t: 0.5 }; // пока весть идёт, летит по расчёту
      api.sound('swing');
      drop();
    },
    toss() {
      if (!cur) return;
      const d = api.dir();
      w.throwIt(d.x * 24, d.y * 24 + 6, d.z * 24);
    },
    sky() {
      if (cur) w.throwIt(0, 31, 0);
    },
    ice() {
      if (!cur) return;
      tell(ICE, cur.o.j, ICE_SEC);
      say(`${who(cur.o)} в заморозке на ${ICE_SEC} секунд`);
      if (cur.o.held) cur.o.held.t = 0.6;
      drop();
    },
    wave() {
      if (!boss.on) return;
      const p = api.p();
      tell(WAVE, 0, p.x, p.y, p.z);
      api.wave(p);
    },
    zoom(d) {
      far = Math.max(3, Math.min(30, far * (d > 0 ? 0.85 : 1.18)));
    },
    update(dt) {
      if (!cur) return;
      const o = cur.o;
      if (!boss.on || !api.live() || ![...net.others.values()].includes(o)) {
        o.held = null;
        if (boss.on) tell(FREE, o.j);
        drop();
        return;
      }
      cur.t += dt;
      const q = api.spot(far);
      o.held = { x: q.x, y: q.y, z: q.z, t: 1 };
      // он не отозвался: старая версия или едет в лифте
      if (cur.t > 3.5 && !(o.v[4] & 16)) {
        say(`${who(o)} не поднимается: он в лифте или играет в старую версию, пусть перезагрузит`);
        w.free();
        return;
      }
      if ((sent -= dt) > 0 || sign) return;
      sent = 0.1;
      sign = true;
      tell(HOLD, o.j, q.x, q.y, q.z).finally(() => sign = false);
    },
  };
  B('ЛКМ', 'швырнуть', w.toss);
  B('R', 'в небо', w.sky);
  B('ПКМ', 'заморозить', w.ice);
  B('Enter', 'отпустить', w.free);
  bar.append('держишь: ', title);
  box.append(bar, row);
  return w;
}
