// Поездка в автобусе: салон, вход и выход через двери, ходьба по проходу, соседи по сиденьям.
import * as THREE from 'three';
import { BUS } from './bus.js';
import { box, clamp, loft, merge, paint, rng, rod } from '../core/utils.js';

const FLOOR = 0.36, FARE = 1, IN = BUS.W - 0.32, END = BUS.f - 1.35;
// ряды кресел: метры вперёд от середины, с какой стороны; напротив дверей пусто
const SEATS = [];
for (const s of [-1, 1]) {
  for (const u of [3.3, 2.45, 1.6, -0.75, -1.6, -2.45, -3.0, -5.2]) {
    if (s > 0 && BUS.doors.some((d) => Math.abs(d - u) < 1)) continue;
    SEATS.push([u, s * 0.82]);
  }
}

function interior(kind) {
  const L = [], r = rng(kind.length * 31), wall = '#c9c7bd', dark = '#3a3d40', pole = '#d8b92e';
  // пол частыми полосами: рельеф поднимает вершины, и длинная плита проваливалась бы под горку
  for (let u = -5.5; u < 5.7; u += 0.58) {
    for (const z of [-0.885, -0.295, 0.295, 0.885]) L.push(box(0.582, 0.05, 0.592, u, FLOOR - 0.03, z, '#4b4a47'));
  }
  for (let u = -5.4; u < 5.4; u += 0.45) L.push(box(0.02, 0.006, 0.62, u, FLOOR, 0, '#5d5b56'));
  L.push(box(11.6, 0.05, 2.3, 0, 2.62, 0, '#d9d8d2'));
  for (const z of [-0.42, 0.42]) L.push(box(10.6, 0.03, 0.16, -0.2, 2.585, z, '#fff6dc'));
  for (const s of [-1, 1]) {
    const cut = s > 0 ? BUS.doors : [], z = s * 1.17;
    // низ борта и верх кусками между дверями
    let a = -5.8;
    for (const d of [...cut].sort((p, q) => p - q).concat(9)) {
      const b = Math.min(5.8, d - 0.6);
      if (b > a) L.push(box(b - a, 0.9, 0.05, (a + b) / 2, FLOOR + 0.45, z, wall));
      a = d + 0.6;
    }
    L.push(box(11.6, 0.2, 0.06, 0, 2.52, z, wall), box(11.6, 0.03, 0.08, 0, 2.41, z, dark));
    for (let u = -5.8; u <= 5.8; u += 1.45) {
      if (!cut.some((d) => Math.abs(d - u) < 0.6)) L.push(box(0.09, 1.2, 0.05, u, 1.84, z, dark));
    }
    for (const d of cut) {
      for (const k of [-0.62, 0.62]) {
        L.push(
          box(0.07, 2.1, 0.07, d + k, FLOOR + 1.05, z, dark),
          rod([d + k, FLOOR, s * 0.88], [d + k, 2.6, s * 0.88], 0.019, pole, 0.019, 8),
        );
      }
    }
    L.push(rod([-5.2, 2.18, s * 0.42], [4.4, 2.18, s * 0.42], 0.017, pole, 0.017, 8)); // поручень и петли
    for (let u = -4.6; u < 4.2; u += 0.62) {
      L.push(box(0.03, 0.15, 0.008, u, 2.1, s * 0.42, '#26282a'), box(0.1, 0.03, 0.02, u, 2.01, s * 0.42, '#e6e4dc'));
    }
  }
  for (const [x, z] of [[2.9, -0.36], [0.95, 0.36], [-0.3, -0.36], [-1.95, 0.36], [-3.4, -0.36]]) {
    L.push(rod([x, FLOOR, z], [x, 2.6, z], 0.019, pole, 0.019, 8));
  }
  // кресла: пластик и вытертая обивка, кое-где порезанная
  for (const [u, z] of SEATS) {
    const c = r.pick(['#2c4a6d', '#2c4a6d', '#31507a', '#28415f']), y = FLOOR;
    L.push(
      box(0.44, 0.06, 0.62, u, y + 0.43, z, '#24272a'),
      box(0.42, 0.05, 0.58, u, y + 0.475, z, c),
      box(0.07, 0.66, 0.62, u - 0.24, y + 0.78, z, '#24272a', 0, 0, 0.1),
      box(0.03, 0.5, 0.54, u - 0.19, y + 0.82, z, c, 0, 0, 0.1),
      box(0.05, 0.42, 0.05, u, y + 0.2, z, '#6d7073'),
      rod([u - 0.29, y + 1.14, z - 0.26], [u - 0.29, y + 1.14, z + 0.26], 0.014, pole, 0.014, 6),
    );
    if (r() < 0.3) L.push(box(0.12, 0.004, 0.03, u + 0.05, y + 0.502, z + r.range(-0.15, 0.15), '#c9b98c', 0, 0.5));
  }
  // кабина водителя за перегородкой, компостер, схема
  L.push(
    box(0.05, 1.15, 1.3, 4.72, FLOOR + 0.58, -0.52, '#54585b'),
    box(0.05, 0.05, 1.34, 4.72, FLOOR + 1.17, -0.52, dark),
    box(0.45, 0.5, 2.2, 5.62, FLOOR + 0.55, 0, '#25282b'),
    box(0.5, 0.08, 0.5, 5.02, FLOOR + 0.52, -0.62, '#1d1f22'),
    box(0.08, 0.62, 0.48, 4.82, FLOOR + 0.86, -0.62, '#1d1f22'),
    rod([5.3, FLOOR + 0.84, -0.86], [5.3, FLOOR + 0.84, -0.38], 0.02, '#111', 0.02, 6),
    box(0.16, 0.24, 0.1, 2.9, 1.5, -0.42, '#c23b2c'),
    box(0.1, 0.05, 0.02, 2.9, 1.53, -0.365, '#111'),
    box(1.1, 0.24, 0.012, -1.9, 2.53, -1.13, '#e9e6d8'),
    box(1.0, 0.012, 0.014, -1.9, 2.54, -1.125, '#2f8a4a'),
  );
  for (let k = 0; k < 9; k++) L.push(box(0.03, 0.04, 0.016, -2.38 + k * 0.12, 2.54, -1.122, '#b3261e'));
  // водитель: свитер, кепка, руки на руле
  const seat = L.length;
  {
    const X = 5.0, Y = FLOOR + 0.55, Z = -0.62, skin = '#b98a6c', wool = kind === 'trolley' ? '#5a3a34' : '#39454f';
    const put = (g, c, x, y, z) => L.push(paint(g, c).toNonIndexed().translate(X + x, Y + y, Z + z));
    put(
      loft([[0, 0.15, 0.2], [0.2, 0.14, 0.19], [0.42, 0.13, 0.23], [0.52, 0.08, 0.13], [0.56, 0.055, 0.06]], 18),
      wool,
      0,
      0,
      0,
    );
    put(new THREE.SphereGeometry(0.105, 16, 12).scale(1, 1.22, 0.9), skin, 0.02, 0.71, 0);
    put(new THREE.SphereGeometry(0.112, 16, 8, 0, 6.3, 0, 1.45).scale(1.04, 1, 0.96), '#22252a', 0.01, 0.745, 0);
    put(new THREE.BoxGeometry(0.1, 0.012, 0.15), '#22252a', 0.135, 0.755, 0);
    for (const k of [-1, 1]) {
      L.push(
        rod([X, Y + 0.44, Z + k * 0.22], [X + 0.1, Y + 0.2, Z + k * 0.27], 0.05, wool, 0.045, 8),
        rod([X + 0.1, Y + 0.2, Z + k * 0.27], [X + 0.3, Y + 0.31, Z + k * 0.19], 0.043, wool, 0.034, 8),
        rod([X + 0.29, Y + 0.3, Z + k * 0.19], [X + 0.35, Y + 0.33, Z + k * 0.17], 0.03, skin, 0.03, 8),
        rod([X, Y + 0.03, Z + k * 0.1], [X + 0.42, Y + 0.03, Z + k * 0.13], 0.075, '#22262c', 0.06, 8),
      );
    }
    const wheel = new THREE.TorusGeometry(0.22, 0.016, 6, 24).rotateY(Math.PI / 2).rotateZ(0.6);
    L.push(paint(wheel, '#15171a').toNonIndexed().translate(X + 0.36, Y + 0.3, Z));
  }
  const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.75,
      emissive: '#2b2a26',
      emissiveIntensity: 1,
    }),
    wheel = L.pop(),
    pilot = new THREE.Mesh(merge(L.splice(seat)), mat),
    m = new THREE.Mesh(merge([...L, wheel]), mat);
  m.add(pilot);
  m.pilot = pilot;
  m.visible = false;
  return m;
}

export function makeBusRide({ traffic, life, world, audio, say, talk, api }) {
  const buses = traffic.all.filter((c) => c.bus), A = api.p, rooms = {}, fade = document.getElementById('fade');
  const W = (c, u, w) => { // вперёд u, вправо w
    const s = Math.sin(c.a), k = Math.cos(c.a);
    return [c.x + u * s - w * k, c.z + u * k + w * s];
  };
  const name = (c) => (c.kind === 'trolley' ? 'троллейбус ' : 'автобус ') + c.route;
  let R = null, last = null, warn = -9, clock = 0, was = null, calm = 0;
  const seated = () => traffic.crowd.filter((f) => f.st === 'ride' && f.bus === R.c).slice(0, SEATS.length);
  const clear = () => {
    for (const f of traffic.crowd) {
      if (!f.sits) continue;
      f.sits = false;
      if (f.gone) f.g.visible = false;
      for (const o of [...f.l, ...f.kn, ...f.arms, ...f.el, f.head]) o.rotation.set(0, 0, 0);
    }
  };
  const room = (c) => {
    const q = rooms[c.kind] ||= interior(c.kind);
    c.bus.g.add(q);
    q.visible = true;
    q.pilot.visible = !c.own;
  };
  // за руль: водителя за дверь, пассажиры сами
  let wheel = null;
  const take = (c) => {
    const first = !c.own, B = traffic.jack(c);
    if (R) {
      clear();
      R = null;
    }
    room(c);
    wheel = c;
    life.seat = 0;
    life.ride = B;
    A.copy(B.pos);
    api.look(B.a);
    audio.hit(first ? 'thump' : 'tick', A);
    say(first ? `${name(c)} теперь твой` : `${name(c)}: за рулём`);
  };
  const board = (c, i) => {
    if (talk.bag.rub >= FARE) {
      talk.bag.rub -= FARE;
      talk.save?.();
      audio.hit('clink', A);
      say(`${name(c)}: талон ${FARE} р, пробит`);
    } else say(`${name(c)}: едешь зайцем`);
    room(c);
    R = { bus: true, c, u: BUS.doors[i], w: 0.35, a: c.a, v: 0, st: 0, K: { seat: 0 }, drive: step, drop: () => off() };
    last = { x: c.x, z: c.z, a: c.a };
    was = c.stop;
    life.ride = R;
    place();
    api.look(c.a + Math.PI / 2 - 0.5);
  };
  const place = () => {
    const [x, z] = W(R.c, R.u, R.w);
    A.set(x, world.height(R.c.x, R.c.z, 1) + FLOOR, z);
  };
  // идёшь по салону: кресла не пускают, проход свободен
  function step(dt, f, s, run) {
    const v = run ? 2.4 : 1.4, y = api.yaw(), n = Math.max(1, Math.hypot(f, s)), c = R.c;
    const mx = ((-Math.sin(y) * f + Math.cos(y) * s) / n) * v, mz = ((-Math.cos(y) * f - Math.sin(y) * s) / n) * v;
    const S = Math.sin(c.a),
      K = Math.cos(c.a),
      free = (u, w) =>
        !SEATS.some(([a, b]) => Math.abs(u - a) < 0.42 && Math.abs(w - b) < 0.5) && !(u > 4.45 && w < 0.35);
    const u = clamp(R.u + (mx * S + mz * K) * dt, -5.3, END), w = clamp(R.w + (-mx * K + mz * S) * dt, -IN, IN);
    if (free(u, R.w)) R.u = u;
    if (free(R.u, w)) R.w = w;
    R.go = Math.hypot(mx, mz);
    R.a = c.a;
    R.v = 0;
    return R.go;
  }
  const off = () => {
    const c = R.c, near = [0, 1, 2].sort((p, q) => Math.abs(BUS.doors[p] - R.u) - Math.abs(BUS.doors[q] - R.u))[0];
    const [x, z] = W(c, BUS.doors[near], BUS.W + 0.8);
    rooms[c.kind].visible = false;
    clear();
    const v = c.v, a = c.a;
    R = null;
    api.tp(x, world.height(x, z, 1), z, null);
    if (v > 3.5) api.bail(Math.sin(a) * v, Math.cos(a) * v, v);
  };
  for (const c of buses) {
    BUS.doors.forEach((d, i) =>
      life.spots.push({
        get x() {
          return c.x === undefined ? 1e6 : W(c, d, BUS.W + 0.6)[0];
        },
        get z() {
          return c.x === undefined ? 1e6 : W(c, d, BUS.W + 0.6)[1];
        },
        y: () => c.y,
        rad: 1.5,
        label: () => `сесть в ${name(c)}`,
        test: () => !life.ride && !c.own && c.open > 0.6 && c.v < 0.3,
        act: () => board(c, i),
      })
    );
  }
  for (const c of buses) { // дверь водителя слева спереди
    for (const side of [-1, 1]) {
      const at = () => (c.x === undefined ? [1e6, 1e6] : W(c, 4.9, side * (BUS.W + 0.7)));
      life.spots.push({
        get x() {
          return at()[0];
        },
        get z() {
          return at()[1];
        },
        y: () => c.y,
        rad: 1.5,
        label: () => (c.own ? 'сесть за руль: ' : 'угнать ') + name(c),
        test: () => !life.ride && !c.own?.by && c.v < 2 && (side < 0 || !!c.own),
        act: () => take(c),
      });
    }
  }
  return {
    take,
    // стоим у кабины
    get cab() {
      return !!R && R.u > 3.5 && !R.c.own;
    },
    jack() {
      if (!R || R.u <= 3.5 || R.c.own) return false;
      take(R.c);
      return true;
    },
    // чужой угнанный автобус на нашей улице
    big: (n) => {
      const c = buses[n % buses.length];
      return c ? traffic.seize(c) : null;
    },
    get on() {
      return R;
    },
    buses,
    name,
    // можно ли выйти: на ходу двери закрыты, второй раз подряд значит «прыгаю»
    canLeave() {
      if (!R || R.c.open > 0.5) return true;
      if (clock - warn < 3) return true;
      warn = clock;
      say(R.c.v > 3.5 ? 'двери закрыты. ещё раз: выпрыгнуть на ходу' : 'двери закрыты. ещё раз: выйти силой');
      return false;
    },
    // через сколько секунд этот автобус будет на остановке (примерно: ход и стоянки)
    eta(c, h) {
      if (c.own) return 1e6; // угнали
      const { LO, HI } = traffic, E = c.dir > 0 ? HI : LO, O = c.dir > 0 ? LO : HI;
      const far = h.dir !== c.dir
        ? Math.abs(E - c.s) + Math.abs(E - h.s) // доедет до конца и вернётся
        : (h.s - c.s) * c.dir > -2
        ? Math.abs(h.s - c.s)
        : Math.abs(E - c.s) + (HI - LO) + Math.abs(O - h.s);
      if (h === c.stop) return 0;
      return far / 8.5 + Math.floor(far / 330) * 11;
    },
    // камера не вылезает за борт
    limit(dx, dz, want) {
      const c = R.c, S = Math.sin(c.a), K = Math.cos(c.a), u = dx * S + dz * K, w = -dx * K + dz * S;
      const t = (p, d, m) => (Math.abs(d) < 1e-4 ? 9 : ((d > 0 ? m : -m) - p) / d);
      return Math.max(0.25, Math.min(want, t(R.u, u, 5.5), t(R.w, w, 1.02)));
    },
    // после хода транспорта: везём игрока вместе с автобусом
    carry(dt, cam, body) {
      clock += dt;
      if (wheel && life.ride !== wheel.own) {
        rooms[wheel.kind].visible = false;
        wheel = null;
      }
      if (!R) return;
      if (R.c.own) { // из-под нас угнали
        life.ride = null;
        off();
        return;
      }
      const c = R.c;
      if (life.ride !== R) {
        rooms[c.kind].visible = false;
        clear();
        R = null;
        return;
      }
      const x0 = A.x, y0 = A.y, z0 = A.z;
      let da = c.a - last.a;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      place();
      // трясёт на стыках, качает на разгоне и торможении
      const acc = (c.v - (last.v ?? c.v)) / Math.max(dt, 1e-3);
      calm += (clamp(acc, -6, 3) - calm) * Math.min(1, dt * 3);
      if (Math.abs(da) < 1) {
        if (da) api.turn(da);
      } else { // конечная: разворот за кадром
        api.turn(da);
        fade.classList.add('on');
        setTimeout(() => fade.classList.remove('on'), 900);
        say('конечная, едем обратно');
      }
      cam.x += A.x - x0;
      cam.y += A.y - y0 + Math.sin(clock * 23) * 0.0025 * Math.min(1, c.v / 5);
      cam.z += A.z - z0;
      body.x += A.x - x0;
      body.y += A.y - y0;
      body.z += A.z - z0;
      last = { x: c.x, z: c.z, a: c.a, v: c.v };
      if (c.stop !== was) {
        if (c.stop) talk.voice(api.near(c.stop), 'woman', A);
        else talk.voice('Осторожно, двери закрываются.', 'woman', A);
        was = c.stop;
      }
      // те, кто сел на остановке, едут рядом
      const y = c.y + FLOOR, L = seated();
      for (const f of traffic.crowd) if (f.sits && !L.includes(f)) f.sits = false;
      L.forEach((f, i) => {
        const [u, w] = SEATS[(i * 5 + 2) % SEATS.length], [x, z] = W(c, u, w);
        f.sits = true;
        f.g.visible = true;
        f.g.position.set(x, y - 0.42, z);
        f.g.rotation.set(0, c.a, 0);
        for (const k of [0, 1]) {
          f.l[k].rotation.set(-1.5, 0, 0);
          f.kn[k].rotation.set(1.45, 0, 0);
          f.arms[k].rotation.set(-0.62, 0, 0);
          f.el[k].rotation.set(-0.75, 0, 0);
        }
        f.head.rotation.set(calm * -0.02, Math.sin(clock * 0.3 + i * 2) * 0.6, 0);
      });
    },
  };
}
