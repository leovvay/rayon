// Свой голос для устройств, где русского нет: читает текст по звукам речи, а не бормочет.
// Устроен как горло: связки дают гудение, пять резонаторов лепят из него гласные, шум даёт «с», «ш», «х»,
// короткая тишина и щелчок дают «п», «т», «к». Чистый счёт без звуковой карты: на выходе готовая волна.
import { stressOf } from './stress.js';

export const RATE = 16000;
const FRAME = 80; // пять миллисекунд: шаг, с которым двигается рот

// где стоят резонансы гласных у мужского горла
const VOWEL = {
  a: [710, 1220, 2520], // а под ударением
  A: [610, 1230, 2500], // а и о перед ударением
  '@': [500, 1400, 2480], // проглоченная гласная
  o: [470, 840, 2420],
  u: [300, 640, 2320],
  U: [340, 850, 2320],
  e: [500, 1830, 2560],
  E: [560, 1650, 2500],
  i: [270, 2240, 2980],
  I: [350, 1950, 2650],
  y: [310, 1560, 2380],
  Y: [370, 1500, 2400],
};
// согласные. k: вид, F: куда тянется рот, n: шум [частота, ширина, сила] одной или двумя полосами, d: длина в мс
const C = {
  п: { k: 'stop', F: [250, 800, 2150], n: [[800, 1100, 0.42]], d: 82, b: 9 },
  б: { k: 'stop', v: 1, F: [240, 800, 2150], n: [[750, 1000, 0.3]], d: 68, b: 7 },
  т: { k: 'stop', F: [280, 1550, 2650], n: [[4200, 2000, 1.1]], d: 78, b: 18 },
  д: { k: 'stop', v: 1, F: [260, 1550, 2650], n: [[3800, 2000, 0.75]], d: 62, b: 12 },
  к: { k: 'stop', F: [280, 1450, 2300], n: [[1750, 550, 1.7]], d: 76, b: 30 },
  г: { k: 'stop', v: 1, F: [260, 1450, 2300], n: [[1650, 550, 0.95]], d: 60, b: 17 },
  ф: { k: 'hiss', F: [300, 950, 2300], n: [[1500, 1500, 0.05], [6300, 3200, 0.16]], d: 98 },
  в: { k: 'hiss', v: 0.62, F: [290, 900, 2250], n: [[1500, 1500, 0.03], [6000, 3000, 0.03]], d: 62 },
  с: { k: 'hiss', F: [320, 1450, 2550], n: [[5400, 1500, 0.62], [7000, 1600, 0.4]], d: 112 },
  з: { k: 'hiss', v: 0.5, F: [280, 1450, 2550], n: [[5400, 1500, 0.28], [7000, 1600, 0.18]], d: 78 },
  ш: { k: 'hiss', F: [330, 1500, 2350], n: [[2500, 650, 0.62], [4300, 1500, 0.3]], d: 118 },
  ж: { k: 'hiss', v: 0.5, F: [290, 1450, 2300], n: [[2450, 650, 0.27], [4200, 1500, 0.13]], d: 84 },
  щ: { k: 'hiss', soft: 1, F: [300, 2050, 2800], n: [[3300, 800, 0.62], [5000, 1700, 0.36]], d: 158 },
  х: { k: 'hiss', F: [420, 1350, 2400], n: [[1500, 560, 0.95], [3300, 1500, 0.16]], d: 104 },
  ц: { k: 'aff', F: [300, 1500, 2550], n: [[5300, 1500, 0.66], [7000, 1600, 0.4]], d: 52, b: 78 },
  ч: { k: 'aff', soft: 1, F: [290, 2050, 2800], n: [[3400, 850, 0.68], [5000, 1700, 0.36]], d: 54, b: 72 },
  м: { k: 'nas', F: [255, 950, 2150], d: 82 },
  н: { k: 'nas', F: [260, 1650, 2650], d: 76 },
  л: { k: 'liq', F: [390, 880, 2650], d: 66 },
  р: { k: 'trill', F: [460, 1280, 2250], d: 62 },
  й: { k: 'gl', soft: 1, F: [270, 2230, 2960], d: 56 },
};
const PAIR = { п: 'б', т: 'д', к: 'г', ф: 'в', с: 'з', ш: 'ж' };
const DULL = { б: 'п', д: 'т', г: 'к', в: 'ф', з: 'с', ж: 'ш' };
const VOW = 'аеёиоуыэюя', HARD = 'жшц', NOISY = 'птксшщчцфх', RING = 'бдгзж';
// слова, которые пишутся не так, как звучат
const SAID = {
  что: 'што',
  чтоб: 'штоп',
  чтобы: 'штобы',
  что_то: 'штото',
  ничего: 'ничево',
  его: 'ево',
  сегодня: 'севодня',
  конечно: 'конешно',
  здравствуйте: 'здраствуйте',
  здравствуй: 'здраствуй',
  пожалуйста: 'пажалуста',
  сейчас: 'сичас',
  щас: 'щас',
  тебя: 'тебя',
  бог: 'бох',
  солнце: 'сонце',
  чего: 'чево',
  кого: 'каво',
  него: 'нево',
  скучно: 'скушно',
  яичница: 'яишница',
  помощник: 'помошник',
  лёгкий: 'лёхкий',
  мягкий: 'мяхкий',
  счас: 'щас',
};
// короткие слова прилипают к соседу и ударения не несут
const WEAK = new Set(
  'а и но да не ни на в во к ко с со у о об от до за по из под при без для что бы же ли то ж б я ты мы вы он'.split(
    ' ',
  ),
);
const NUM = [
  'ноль',
  'один',
  'два',
  'три',
  'четыре',
  'пять',
  'шесть',
  'семь',
  'восемь',
  'девять',
  'десять',
  'одиннадцать',
  'двенадцать',
  'тринадцать',
  'четырнадцать',
  'пятнадцать',
  'шестнадцать',
  'семнадцать',
  'восемнадцать',
  'девятнадцать',
];
const TENS = [
  '',
  '',
  'двадцать',
  'тридцать',
  'сорок',
  'пятьдесят',
  'шестьдесят',
  'семьдесят',
  'восемьдесят',
  'девяносто',
];
const HUND = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
const number = (n) => {
  if (n > 999) return String(n).split('').map((d) => NUM[+d]).join(' ');
  const L = [];
  if (n > 99) L.push(HUND[n / 100 | 0]), n %= 100;
  if (n > 19) L.push(TENS[n / 10 | 0]), n %= 10;
  if (n || !L.length) L.push(NUM[n]);
  return L.join(' ');
};

// слово в звуки: [{ p: знак гласной или буква согласной, soft, st: ударная }]
function sounds(word, weak, next) {
  const at = weak ? -1 : stressOf(word); // какая по счёту гласная ударная
  let w = SAID[word] || word;
  w = w.replace(/тся$|ться$/, 'цца').replace(/(о|е)го$/, (m, a) => (w.length > 4 ? a + 'во' : m))
    .replace(/сч|зч/g, 'щ').replace(/стн/g, 'сн').replace(/здн/g, 'зн').replace(/тч|дч/g, 'чч').replace(/тс|дс/g, 'ц');
  const out = [];
  let v = -1;
  const total = [...w].filter((c) => VOW.includes(c)).length, hit = total === 1 && !weak ? 0 : at;
  for (let i = 0; i < w.length; i++) {
    const c = w[i], a = w[i - 1], b = w[i + 1];
    if (VOW.includes(c)) {
      v++;
      const st = v === hit, open = !a || VOW.includes(a) || a === 'ь' || a === 'ъ', near = v === hit - 1;
      if ('еёюя'.includes(c) && open) out.push({ p: 'й', soft: 1 });
      const soft = !open ? out.at(-1)?.soft : 'еёюяи'.includes(c), hard = a && HARD.includes(a);
      let p;
      if (c === 'а' || c === 'я') p = st ? 'a' : soft ? 'I' : near || !a ? 'A' : '@';
      else if (c === 'о') p = st ? 'o' : near || !a ? 'A' : '@';
      else if (c === 'ё') p = 'o';
      else if (c === 'у' || c === 'ю') p = st ? 'u' : 'U';
      else if (c === 'е' || c === 'э') p = st ? (hard || c === 'э' ? 'E' : 'e') : hard ? 'Y' : 'I';
      else if (c === 'ы' || hard) p = st ? 'y' : 'Y';
      else p = st ? 'i' : 'I';
      out.push({ p, v: 1, st: st || (c === 'ё' && total === 1), soft });
      continue;
    }
    if (!C[c]) continue; // мягкий и твёрдый знаки
    if (a === c && c !== 'ч' && c !== 'ц') { // двойная согласная просто дольше
      if (out.length) out.at(-1).long = 1;
      continue;
    }
    const soft = !HARD.includes(c) &&
      (C[c].soft || (b && 'еёюяиь'.includes(b)) || (b === 'щ' && c === 'н') || (b === 'ч' && c === 'н'));
    out.push({ p: c, soft: soft ? 1 : 0 });
  }
  // глухие и звонкие: по соседу справа, на конце слова всё глохнет
  for (let i = out.length - 1; i >= 0; i--) {
    const q = out[i], n = out[i + 1] || (weak && next ? { p: next } : null);
    if (q.v) continue;
    if ((!n || NOISY.includes(n.p)) && DULL[q.p]) q.p = DULL[q.p];
    else if (n && RING.includes(n.p) && PAIR[q.p]) q.p = PAIR[q.p];
  }
  return out;
}

// фраза в цепочку звуков с длиной; паузы на знаках
function phrase(text) {
  const T = text.toLowerCase().replace(/\d+/g, (d) => ' ' + number(+d) + ' ').replace(/[^а-яё.,!?—–:;\- ]/g, ' ')
    .replace(/что-то/g, 'што-та');
  const L = [], P = T.match(/[а-яё]+|[.,!?—–:;]+/g) || [];
  P.forEach((w, i) => {
    if (!/[а-яё]/.test(w)) {
      const e = w[0];
      if (L.length) {
        L.push({
          p: ' ',
          d: ',—–:;'.includes(e) ? 120 : 230,
          end: /[.!?]/.test(w) ? (w.includes('?') ? '?' : w.includes('!') ? '!' : '.') : ',',
        });
      }
      return;
    }
    const n = P[i + 1], weak = WEAK.has(w) && !!n && /[а-яё]/.test(n), S = sounds(w, weak, n?.[0]);
    if (S.length) S[0].start = 1;
    L.push(...S);
    if (!weak && n && /[а-яё]/.test(n)) L.push({ p: '|', d: 14 }); // между словами рот не закрывается, но стык слышен
  });
  if (L.length && L.at(-1).p !== ' ') L.push({ p: ' ', d: 60, end: '.' });
  return L;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// резонатор второго порядка
const reson = () => {
  let a = 0, b = 0, c = 0, y1 = 0, y2 = 0;
  return {
    set(f, bw) {
      const r = Math.exp(-Math.PI * bw / RATE);
      c = -r * r;
      b = 2 * r * Math.cos(2 * Math.PI * Math.min(f, RATE * 0.48) / RATE);
      a = 1 - b - c;
    },
    run(x) {
      const y = a * x + b * y1 + c * y2;
      y2 = y1;
      return y1 = y;
    },
  };
};
// полоса шума: на своей частоте сила единица
const band = () => {
  let a = 0, b = 0, c = 0, x2 = 0, x1 = 0, y1 = 0, y2 = 0;
  return {
    set(f, bw) {
      const w = 2 * Math.PI * Math.min(f, RATE * 0.47) / RATE, al = Math.sin(w) * Math.min(4, bw / f) / 2, n = 1 + al;
      a = al / n;
      b = 2 * Math.cos(w) / n;
      c = -(1 - al) / n;
    },
    run(x) {
      const y = a * (x - x2) + b * y1 + c * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      return y1 = y;
    },
  };
};

// tone: высота голоса в герцах, throat: размер горла, rasp: хрип, shake: дрожь, rate: темп
export function speak(text, [tone, throat, rasp = 0, shake = 0] = [110, 0.9, 0.1, 0], rate = 1) {
  const L = phrase(text), k = clamp(throat / 0.88, 0.9, 1.34), sp = 1.2 / clamp(rate, 0.6, 1.25);
  if (!L.length) return new Float32Array(0);
  // ударные слова фразы: на последнем голос падает, в вопросе взлетает
  const last = {};
  L.forEach((q, i) => {
    if (q.p !== ' ') return;
    for (let j = i - 1; j >= 0 && L[j].p !== ' '; j--) {
      if (L[j].st) {
        last[j] = q.end;
        break;
      }
    }
  });
  // раскладываем по времени: у каждого звука куски [длина, что делает рот]
  const seg = [];
  L.forEach((q, i) => {
    const n = L[i + 1], a = L[i - 1];
    if (q.p === ' ' || q.p === '|') {
      seg.push({ d: q.d, F: null, av: 0, ah: 0, q });
      return;
    }
    if (q.v) {
      const fin = last[i] !== undefined, F = [...VOWEL[q.p]];
      // рядом с мягкой согласной гласная сдвинута к «и»
      const ss = (a?.soft ? 0.5 : 0) + (n && !n.v && n.soft ? 0.5 : 0);
      if (ss && !'iIeE'.includes(q.p)) F[1] += (2000 - F[1]) * 0.24 * ss, F[0] -= 45 * ss;
      seg.push({
        d: q.st ? (fin ? 172 : 132) : 'AI'.includes(q.p) ? 78 : 62,
        F,
        av: q.st ? 1 : 0.78,
        ah: 0.02,
        q,
        i,
        vow: 1,
      });
      return;
    }
    const c = C[q.p], F = [...c.F], lg = q.long ? 1.6 : 1;
    if (q.soft && !c.soft) F[1] = q.p === 'л' ? 1950 : 2050, F[0] = Math.min(F[0], 290), F[2] = 2750;
    if (!q.soft && 'кгх'.includes(q.p) && n?.v) F[1] = Math.max(q.p === 'х' ? 1050 : 1150, VOWEL[n.p][1] * 1.08); // задние подстраиваются под гласную
    const N = c.n?.map(([f, w, v]) => [
      q.soft && !c.soft ? f < 2400 ? f * 1.55 : f * 1.04 : 'кгх'.includes(q.p) && n?.v ? F[1] * 1.12 : f,
      w,
      v,
    ]);
    if (c.k === 'stop' || c.k === 'aff') {
      seg.push({ d: c.d * lg, F, av: c.v ? 0.12 : 0, bar: c.v, ah: 0, q, shut: 1 });
      // «ть» и «дь» по-русски чуть цокают
      const b = c.b + (q.soft && 'тд'.includes(q.p) ? 26 : 0);
      seg.push({ d: b, F, av: c.v ? 0.3 : 0, ah: 0, n: N, q, burst: c.k === 'stop' });
      if (!c.v && c.k === 'stop' && n?.v) seg.push({ d: 14, F: VOWEL[n.p], av: 0.15, ah: 0.35, q });
    } else if (c.k === 'hiss') seg.push({ d: c.d * lg, F, av: c.v || 0, ah: 0, n: N, q });
    else if (c.k === 'nas') seg.push({ d: c.d * lg, F, av: 0.62, ah: 0, nas: 1, q });
    else if (c.k === 'trill') {
      const m = !a || a.p === ' ' || a.p === '|' || q.long ? 3 : 2;
      for (let j = 0; j < m; j++) seg.push({ d: 15, F, av: 0.18, ah: 0, q }, { d: 17, F, av: 0.72, ah: 0.02, q });
    } else seg.push({ d: c.d * lg, F, av: c.k === 'gl' ? 0.66 : 0.6, ah: 0, q });
  });
  let ms = 30;
  for (const s of seg) {
    s.d *= s.burst ? 1 : sp;
    s.t = ms;
    ms += s.d;
  }
  ms += 60;
  const frames = Math.ceil(ms / 5), len = frames * FRAME;
  // дорожки по кадрам: рот едет от звука к звуку плавно
  const F = [0, 1, 2].map(() => new Float32Array(frames)), AV = new Float32Array(frames), AH = new Float32Array(frames);
  const NS = new Float32Array(frames),
    NF = [0, 1].map(() => [new Float32Array(frames), new Float32Array(frames), new Float32Array(frames)]);
  const F0 = new Float32Array(frames), NA = new Uint8Array(frames), BAR = new Uint8Array(frames);
  const solid = seg.filter((s) => s.F);
  let at = 0;
  for (let i = 0; i < frames; i++) {
    const t = i * 5;
    while (at < seg.length - 1 && t >= seg[at].t + seg[at].d) at++;
    const s = seg[at], inn = t >= s.t && t < s.t + s.d;
    AV[i] = inn ? s.av : 0;
    AH[i] = inn ? s.ah : 0;
    NA[i] = inn && s.nas ? 1 : 0;
    BAR[i] = inn && s.bar ? 1 : 0;
    if (inn && s.n) {
      const u = (t - s.t) / s.d;
      NS[i] = s.burst
        ? 1 - 0.55 * u
        : Math.min(1, u * (s.q.p === 'ц' || s.q.p === 'ч' ? 20 : 5) + 0.25, (1 - u) * 5 + 0.25);
      s.n.forEach((n, j) => n.forEach((v, m) => NF[j][m][i] = v));
    }
  }
  // резонансы: опорные точки. Гласная держит своё в середине, согласная тянет соседей к своему месту на стыке
  const K = [];
  for (const s of solid) {
    if (s.vow) {
      const e = Math.min(48, s.d * 0.36);
      K.push([s.t + e, s.F], [s.t + s.d - e, s.F]);
    } else {
      const e = s.nas || s.shut || s.n ? 0.08 : 0.3; // смычка держится до самого края, рот раскрывается уже в гласной
      K.push([s.t + s.d * e, s.F], [s.t + s.d * (1 - e), s.F]);
    }
  }
  let j = 0;
  for (let i = 0; i < frames; i++) {
    const t = i * 5;
    while (j < K.length - 1 && K[j + 1][0] <= t) j++;
    const a = K[j],
      b = K[Math.min(j + 1, K.length - 1)],
      u = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 0,
      e = u * u * (3 - 2 * u);
    for (let m = 0; m < 3; m++) F[m][i] = (a[1][m] + (b[1][m] - a[1][m]) * e) * k;
  }
  // мелодия: к концу фразы ниже, на ударных горка
  {
    let from = 0;
    for (let i = 0; i < seg.length; i++) {
      if (seg[i].q.p !== ' ' && i < seg.length - 1) continue;
      const t0 = seg[from].t, t1 = seg[i].t, end = seg[i].q.end || '.';
      for (let f = Math.floor(t0 / 5); f < Math.min(frames, Math.ceil((seg[i].t + seg[i].d) / 5)); f++) {
        const u = clamp((f * 5 - t0) / Math.max(1, t1 - t0), 0, 1);
        F0[f] = tone * (end === '!' ? 1.24 - 0.3 * u : 1.12 - 0.24 * u);
      }
      for (let q = from; q < i; q++) {
        const s = seg[q];
        if (!s.vow || !s.q.st) continue;
        const e = last[s.i], up = e === '?' ? 0.5 : e === '!' ? 0.26 : e === ',' ? 0.2 : 0.13;
        const c = s.t + s.d * (e === '?' ? 0.7 : 0.35), w = 85;
        for (let f = Math.max(0, Math.floor((c - 220) / 5)); f < Math.min(frames, (c + 260) / 5); f++) {
          F0[f] += tone * up * Math.exp(-(((f * 5 - c) / w) ** 2));
        }
      }
      from = i + 1;
    }
    for (let f = 1; f < frames; f++) if (!F0[f]) F0[f] = F0[f - 1];
    for (let f = frames - 2; f >= 0; f--) if (!F0[f]) F0[f] = F0[f + 1];
  }
  // сглаживаем громкость, чтобы не щёлкало
  const soft = (A, up, dn) => {
    let y = 0;
    for (let i = 0; i < frames; i++) A[i] = y += (A[i] - y) * (A[i] > y ? up : dn);
  };
  soft(AV, 0.55, 0.6);
  soft(AH, 0.6, 0.5);
  // ── сама волна ──
  const out = new Float32Array(len), R = [0, 1, 2, 3, 4].map(reson), B = [band(), band()];
  R[3].set(3450 * k, 200);
  R[4].set(4500 * k, 260);
  let seed = 7, ph = 0, period = 1, shim = 1, tilt = 0, prev = 0, tick = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  const hush = tone > 150 ? 0.5 : 0.62; // сколько периода связки открыты
  for (let i = 0; i < frames; i++) {
    const i1 = Math.min(frames - 1, i + 1), low = AV[i] < 0.25;
    // в нос: звук глуше, верхние резонансы размыты. За сомкнутыми губами («б», «д», «г») слышно только гудение
    R[0].set(F[0][i], NA[i] ? 60 : low ? 90 : 75);
    R[1].set(F[1][i], NA[i] ? 330 : BAR[i] ? 900 : 95);
    R[2].set(F[2][i], NA[i] ? 380 : BAR[i] ? 1200 : 140);
    for (let m = 0; m < 2; m++) if (NF[m][0][i]) B[m].set(NF[m][0][i] * (1 + (k - 1) * 0.5), NF[m][1][i]);
    for (let s = 0; s < FRAME; s++) {
      const u = s / FRAME,
        av = AV[i] + (AV[i1] - AV[i]) * u,
        ah = AH[i] + (AH[i1] - AH[i]) * u,
        ns = NS[i] + ((NF[0][0][i1] ? NS[i1] : 0) - NS[i]) * u;
      ph += period;
      if (ph >= 1) { // новый удар связок: чуть неровный, при хрипе через раз слабее
        ph -= 1;
        tick++;
        const t = (i + u) * 0.005;
        const f = (F0[i] + (F0[i1] - F0[i]) * u) * (1 + rnd() * (0.006 + rasp * 0.02)) *
          (1 + Math.sin(t * 34) * shake * 0.6 + Math.sin(t * 29) * 0.006);
        period = f / RATE;
        shim = 1 + rnd() * (0.04 + rasp * 0.12) - (tick % 2 ? rasp * 0.24 : 0);
      }
      // открылись плавно, захлопнулись резко
      const g = ph < hush ? (ph / hush) ** 2 * (3 - 3 * (ph / hush)) * 1.9 : 0, noise = rnd();
      const src = g * shim * av + noise * (ah * 0.5 + av * (0.012 + rasp * 0.05) * (ph < hush ? 1 : 0.3));
      const d = src - prev; // губы излучают разницу давления
      prev = src;
      tilt += (d - tilt) * 0.9;
      let y = tilt * 5;
      for (const r of R) y = r.run(y);
      let z = 0;
      if (ns > 0.004) { for (let m = 0; m < 2; m++) if (NF[m][0][i]) z += B[m].run(noise) * NF[m][2][i] * ns; }
      out[i * FRAME + s] = y + z * 0.62;
    }
  }
  // пик ограничиваем мягко
  let top = 0;
  for (let i = 0; i < len; i++) out[i] = Math.tanh(out[i] * 0.55), top = Math.max(top, Math.abs(out[i]));
  for (let i = 0; i < len; i++) out[i] *= 0.9 / (top || 1);
  return out;
}
