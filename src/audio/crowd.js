import { BPM } from './techno.js';
import { RATE, speak } from './voicebox.js';

// Голос толпы: свист в пальцы, улюлюканье, «давай, давай, давай!», хлопки в такт и гул разговоров.
// Всё считается самим кодом один раз и дальше играет готовым: на телефоне это почти бесплатно.
const TAU = 6.28318, BEAT = 60 / BPM;
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 1073741823 - 1;
// плавная кривая по точкам [доля, значение]
const at = (P, u) => {
  let j = 0;
  while (j < P.length - 2 && P[j + 1][0] < u) j++;
  const [a, x] = P[j], [b, y] = P[j + 1], k = Math.min(1, Math.max(0, (u - a) / (b - a)));
  return x + (y - x) * k * k * (3 - 2 * k);
};
const norm = (D, top) => {
  let m = 0;
  for (let i = 0; i < D.length; i++) m = Math.max(m, Math.abs(D[i]));
  for (let i = 0; i < D.length; i++) D[i] *= top / (m || 1);
  return D;
};

// свист: почти чистый тон, рядом шорох воздуха, высота чуть плавает. V: громкость по точкам
export function whistle(sec, F, V, air = 0.12) {
  const n = Math.floor(sec * RATE), D = new Float32Array(n);
  let p = 0, y1 = 0, y2 = 0, drift = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / RATE;
    drift += (rnd() - drift) * 0.004;
    const f = at(F, u) * (1 + 0.006 * Math.sin(t * 41) + drift * 0.25), v = Math.max(0, at(V, u));
    p += f * TAU / RATE;
    // шорох на той же высоте: узкий резонатор
    const y = rnd() * 0.06 + 2 * 0.965 * Math.cos(f * TAU / RATE) * y1 - 0.931 * y2;
    y2 = y1;
    y1 = y;
    D[i] = (Math.sin(p) + 0.1 * Math.sin(p * 2) + y * air * 6) * v;
  }
  return norm(D, 0.8);
}

// крик без слов: связки и три резонанса рта. H: высота, M: рот [доля, [F1, F2, F3]], k: размер горла
export function yell(sec, H, M, V, k = 1, rasp = 0.3) {
  const n = Math.floor(sec * RATE), D = new Float32Array(n), S = [0, 0, 0, 0, 0, 0], C = [];
  const T = [0, 1, 2].map((m) => M.map(([u, f]) => [u, f[m]]));
  let p = 0, last = 0, shim = 1, jit = 1, odd = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    if (i % 80 === 0) {
      for (let m = 0; m < 3; m++) {
        const f = at(T[m], u) * k, r = Math.exp(-Math.PI * [110, 130, 190][m] / RATE);
        C[m] = [2 * r * Math.cos(TAU * Math.min(f, 7600) / RATE), -r * r];
      }
    }
    p += at(H, u) * jit / RATE;
    if (p >= 1) {
      p -= 1;
      odd ^= 1;
      jit = 1 + rnd() * (0.012 + rasp * 0.03);
      shim = 1 + rnd() * rasp * 0.3 - odd * rasp * 0.25;
    }
    const g = p < 0.55 ? (p / 0.55) ** 2 * (3 - 3 * p / 0.55) * 1.9 : 0, s = (g + rnd() * (0.03 + rasp * 0.07)) * shim;
    let x = s - last, y = 0;
    last = s;
    for (let m = 0; m < 3; m++) {
      const q = C[m][0] * S[m * 2] + C[m][1] * S[m * 2 + 1] + x;
      S[m * 2 + 1] = S[m * 2];
      S[m * 2] = q;
      y += q * [1, 0.75, 0.5][m] * (m % 2 ? -1 : 1);
    }
    D[i] = Math.tanh(y * 0.16) * Math.max(0, at(V, u));
  }
  return norm(D, 0.85);
}

const A = [760, 1250, 2600], O = [520, 900, 2500], U = [360, 760, 2300], E = [560, 1800, 2600], I = [330, 2250, 3000];
const HOLD = [[0, 0], [0.06, 1], [0.75, 0.85], [1, 0]];
// k: вид. m: мужской голос, w: женский. Свист одинаковый у всех
const MAKE = {
  // фьюить! вверх и держит
  wh1: () => whistle(0.75, [[0, 1500], [0.22, 2850], [0.8, 3050], [1, 2500]], [[0, 0], [0.1, 0.8], [0.75, 1], [1, 0]]),
  // фью-фьюить
  wh2: () =>
    whistle(1.05, [[0, 1500], [0.3, 2700], [0.4, 1450], [0.62, 2600], [1, 1250]], [
      [0, 0],
      [0.06, 1],
      [0.3, 0.9],
      [0.35, 0],
      [0.4, 0],
      [0.46, 1],
      [0.85, 0.8],
      [1, 0],
    ], 0.2),
  // в два пальца, резко и длинно
  wh3: () =>
    whistle(1.25, [[0, 2300], [0.08, 3300], [0.5, 3420], [0.62, 2700], [0.72, 3380], [1, 2900]], [
      [0, 0],
      [0.04, 1],
      [0.5, 1],
      [0.62, 0.5],
      [0.72, 1],
      [0.93, 0.9],
      [1, 0],
    ], 0.08),
  // у-у-у-у!
  woo_m: () =>
    yell(1.15, [[0, 210], [0.25, 400], [0.7, 440], [1, 250]], [[0, U], [0.5, [420, 900, 2400]], [1, U]], HOLD, 1, 0.25),
  woo_w: () =>
    yell(
      1.2,
      [[0, 380], [0.3, 760], [0.75, 830], [1, 520]],
      [[0, U], [0.5, [450, 980, 2600]], [1, U]],
      HOLD,
      1.15,
      0.1,
    ),
  // улюлю: язык бьётся, высота качается
  ulu: () => {
    const n = 13, H = [], M = [];
    for (let i = 0; i <= n; i++) {
      H.push([i / n, 500 + (i % 2) * 130 + Math.sin(i / n * 3.1) * 90]);
      M.push([i / n, i % 2 ? U : [430, 1500, 2700]]);
    }
    return yell(1.3, H, M, HOLD, 1.08, 0.12);
  },
  // э-ге-гей!
  hey: () =>
    yell(
      1.25,
      [[0, 230], [0.2, 300], [0.45, 330], [0.65, 380], [1, 260]],
      [[0, E], [0.6, E], [1, I]],
      [
        [0, 0],
        [0.05, 0.9],
        [0.17, 0.9],
        [0.21, 0.08],
        [0.26, 0.95],
        [0.37, 0.9],
        [0.41, 0.08],
        [0.46, 1],
        [0.85, 0.8],
        [1, 0],
      ],
      1,
      0.4,
    ),
  // а-а-а! когда бочка вернулась
  aah_m: () => yell(1.7, [[0, 240], [0.12, 350], [0.6, 330], [1, 210]], [[0, O], [0.15, A], [1, O]], HOLD, 1, 0.55),
  aah_w: () => yell(1.6, [[0, 420], [0.12, 690], [0.6, 640], [1, 430]], [[0, O], [0.15, A], [1, O]], HOLD, 1.16, 0.2),
  // хлопки вразнобой
  claps: () => {
    const D = new Float32Array(Math.floor(RATE * 0.17));
    for (let h = 0; h < 7; h++) {
      const o = Math.floor((rnd() + 1) * 0.021 * RATE), f = 900 + (rnd() + 1) * 700;
      let y1 = 0, y2 = 0;
      for (let i = o; i < D.length; i++) {
        const t = (i - o) / RATE, y = rnd() * Math.exp(-t * 95) + 1.72 * Math.cos(TAU * f / RATE) * y1 - 0.74 * y2;
        y2 = y1;
        y1 = y;
        D[i] += y * (0.6 + 0.4 * rnd());
      }
    }
    return norm(D, 0.8);
  },
};
// слова: [текст, голос, темп]. Голос как у прохожих: высота, горло, хрип, дрожь
const G1 = [176, 0.93, 0.35, 0], G2 = [205, 0.98, 0.25, 0], G3 = [158, 0.88, 0.45, 0], L1 = [300, 1.14, 0.1, 0];
const SAY = {
  dav1: ['Давай!', G1, 1.75],
  dav2: ['Давай!', G2, 1.8],
  dav3: ['Давай!', G3, 1.7],
  dav4: ['Давай!', L1, 1.75],
  op: ['Оп! Оп! Оп! Оп!', G1, 1],
  esche: ['Ещё! Ещё!', G2, 1],
  good: ['Красавчик!', G3, 1],
  kach: ['Качаем!', G1, 1],
  uhu: ['Ура!', L1, 0.9],
};

export function makeCrowd({ audio, lite, lady }) {
  const bufs = new Map(), todo = [];
  let c = null, sec = -1, rose = false, beat = -1, next = 3, wait = 0, bed = null, hum = null, layer = 0;
  const pick = (L) => L[Math.floor(Math.random() * L.length)];
  function init(ctx) {
    c = ctx;
    for (const k of ['wh1', 'dav1', 'woo_m', 'dav2', 'wh2', 'woo_w', 'dav4', 'hey', 'wh3', 'claps']) todo.push(k);
    for (const k of ['aah_m', 'aah_w', 'ulu', 'dav3', 'op', 'esche', 'good', 'kach', 'uhu']) todo.push(k);
  }
  const keep = (D) => {
    const b = c.createBuffer(1, D.length, RATE);
    b.getChannelData(0).set(D);
    return b;
  };
  // гул: по одному болтающему голосу за раз, чтобы кадр не дёргался
  const N = lite ? 6 : 10, LEN = 6 * RATE;
  function mutter() {
    if (!hum) hum = new Float32Array(LEN);
    const girl = layer % 3 === 2, base = girl ? 215 + layer * 5 : 105 + layer * 7, H = [], M = [], V = [];
    for (let u = 0; u < 1; u += 0.02 + (rnd() + 1) * 0.008) {
      const quiet = Math.sin(u * TAU * 2 + layer * 1.7) < -0.35;
      H.push([u, base * (1 + rnd() * 0.16)]);
      M.push([u, [A, O, U, E, I][Math.floor((rnd() + 1) * 2.49)]]);
      V.push([u, quiet ? 0 : 0.35 + 0.3 * rnd()], [u + 0.012, quiet ? 0 : 0.9]);
    }
    for (const L of [H, M, V]) L.push([1, L[0][1]]);
    const D = yell(6, H, M, V, girl ? 1.14 : 0.98, 0.2);
    const shift = Math.floor((layer * 0.37 % 1) * LEN);
    for (let i = 0; i < LEN; i++) hum[(i + shift) % LEN] += D[i] / N;
    if (++layer === N) {
      bed = keep(norm(hum, 0.7));
      hum = null;
    }
  }
  const go = (k, f, v, when = 0, rate = 1) => {
    const b = bufs.get(k);
    if (!b || !f) return;
    const p = f.g.position;
    audio.shot(b, p.x, p.y + 1.6, p.z, v, when, rate);
  };
  const some = (L, n) => L.map((f) => [Math.random(), f]).sort((a, b) => a[0] - b[0]).slice(0, n).map((q) => q[1]);
  let loop = null;
  return {
    bufs,
    get ready() {
      return !!bed && !todo.length;
    },
    // men: кто сейчас веселится; d: метров до них; b: счёт долей; F: что играет; act(f, вид, сек): жест
    update(dt, live, d, men, b, F, act, x, y, z) {
      const on = live && d < 75;
      if (loop && (!on || !men.length)) {
        loop.stop();
        loop = null;
      }
      if (!on || !men.length) {
        sec = -1;
        return;
      }
      if (!c) init(audio.tap.c);
      if ((wait -= dt) <= 0) {
        wait = lite ? 0.14 : 0.05;
        if (todo.length) {
          const k = todo.shift(), w = SAY[k];
          bufs.set(k, keep(w ? speak(...w) : MAKE[k]()));
        } else if (!bed) mutter();
      }
      if (bed && !loop) loop = audio.murmur(bed, x, y, z);
      loop?.set(F.k ? 0.5 : 0.8);
      const guys = men.filter((f) => !lady(f)),
        girls = men.filter((f) => lady(f)),
        s = Math.floor(b / 32),
        q = Math.floor(b);
      const many = lite ? 3 : 5;
      const cry = (f, k, v, when = 0) => {
        if (!f) return;
        go(k, f, v, when, 0.94 + Math.random() * 0.12);
        act(f, k.startsWith('wh') ? 'whistle' : 'shout', 1.5);
      };
      // бочка вернулась: все орут и свистят
      if (s !== sec) {
        const first = sec < 0;
        sec = s;
        const back = rose; // орут, только когда бочка и правда вернулась после тишины
        rose = !!F.up;
        if (!first && F.k && back) {
          some(guys, many - 1).forEach((f, i) => cry(f, pick(['aah_m', 'woo_m', 'hey']), 0.8, i * 0.07));
          some(girls, 2).forEach((f, i) => cry(f, pick(['aah_w', 'woo_w', 'ulu']), 0.6, 0.05 + i * 0.12));
          cry(pick(men), 'wh3', 0.5, 0.35);
          next = 7;
        }
      }
      if (q !== beat) {
        beat = q;
        // под тихое место хлопают на четвёртую долю
        if ((F.up || !F.d) && q % 4 === 3) { for (const f of some(men, 2)) go('claps', f, 0.5, Math.random() * 0.015); }
        // разгон: «давай, давай, давай!» хором дважды за разгон, второй раз со свистом
        if (F.up && q % 32 >= 16 && q % 8 === 0) {
          const L = some(guys, lite ? 2 : 3);
          const lady1 = pick(girls);
          for (let n = 0; n < 3; n++) { // три раза в долю, на четвёртую вдох
            L.forEach((f, i) => go('dav' + (1 + i % 3), f, 0.75, n * BEAT + i * 0.03, 0.98 + n * 0.03));
            go('dav4', lady1, 0.5, n * BEAT + 0.04);
          }
          for (const f of L) act(f, 'shout', 1.6);
          if (q % 32 >= 24) cry(pick(men), pick(['wh1', 'wh3', 'ulu']), 0.45, 0.4);
          next = 4;
        }
      }
      if ((next -= dt) > 0) return;
      next = 3.6 + Math.random() * 7;
      const w = Math.random();
      if (w < 0.36) cry(pick(men), pick(['wh1', 'wh2', 'wh3']), 0.45);
      else if (w < 0.6) {
        const f = pick(men);
        cry(f, lady(f) ? pick(['woo_w', 'ulu']) : pick(['woo_m', 'hey']), 0.65);
        if (Math.random() < 0.5) cry(pick(guys), 'woo_m', 0.5, 0.35);
      } else if (w < 0.82) {
        some(guys, 2).forEach((f, i) => {
          for (let n = 0; n < 3; n++) go('dav' + (1 + i), f, 0.75, n * BEAT + i * 0.05, 1 + n * 0.02);
          act(f, 'shout', 1.5);
        });
      } else if (girls.length && Math.random() < 0.3) cry(pick(girls), 'uhu', 0.6);
      else cry(pick(guys), pick(['op', 'esche', 'good', 'kach']), 0.75);
    },
  };
}
