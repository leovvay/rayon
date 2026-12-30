// Техно у магазина: бочка, донк, хэты и свой рифф. Каждый удар один раз считаем в массив и дальше только запускаем,
// поэтому на телефоне музыка почти ничего не стоит. Чужих сэмплов нет.
export const BPM = 138;
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12), S16 = 15 / BPM;
// по шестнадцатым, два такта; числа: ступени от фа, null молчим
const _ = null,
  RIFF = {
    a: [0, _, _, 0, _, _, 3, _, _, 7, _, 5, _, 3, _, 0, 0, _, _, 0, _, _, 3, _, _, 8, _, 7, _, 5, _, 3],
    b: [12, _, 12, _, 10, _, 7, _, 8, _, 7, _, 3, _, 5, _, 12, _, 12, _, 15, _, 12, _, 10, _, 8, _, 7, _, 10, _],
  },
  DONK = [
    [_, _, 0, _, _, _, 0, _, _, _, 0, _, _, _, 0, 7],
    [_, _, 0, _, _, _, 0, 3, _, _, 0, _, _, _, 12, _],
    [_, _, 3, _, _, _, 3, _, _, _, 3, _, _, _, 3, 10],
    [_, _, -2, _, _, _, -2, 5, _, _, -2, _, _, 10, -2, _],
  ],
  // по восемь тактов: k бочка, d донк, c хлопки, h хэты, r рифф, e насколько все скачут
  FORM = [
    { k: 1, d: 0, c: 0, h: 1, r: 0, e: 0.55 },
    { k: 1, d: 1, c: 1, h: 1, r: 0, e: 0.75 },
    { k: 1, d: 1, c: 1, h: 2, r: 'a', e: 0.85 },
    { k: 0, d: 0, c: 0, h: 0, r: 'b', e: 0.4, up: 1 },
    { k: 1, d: 1, c: 1, h: 2, r: 'b', e: 1 },
    { k: 1, d: 1, c: 1, h: 2, r: 'ab', e: 1 },
    { k: 1, d: 1, c: 1, h: 1, r: 0, e: 0.75 },
    { k: 0, d: 1, c: 0, h: 1, r: 'a', e: 0.5, up: 1 },
  ];

export function makeTechno(tap) {
  let c = null, bus, lp, pan, wet, echo, next = 0, i = 0, t0 = 0, run = false, seed = 7;
  const bufs = new Map(), todo = [];
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 1073741823 - 1;
  const make = (sec, fn) => {
    const R = c.sampleRate, n = Math.ceil(sec * R), b = c.createBuffer(1, n, R), D = b.getChannelData(0);
    fn(D, n, 1 / R);
    for (let k = 0, m = Math.min(200, n); k < m; k++) D[n - 1 - k] *= k / m;
    return b;
  };
  const DRUM = {
    kick: () =>
      make(0.36, (D, n, d) => {
        for (let k = 0, p = 0; k < n; k++) {
          const t = k * d;
          p += (46 + 190 * Math.exp(-t * 34) + 1500 * Math.exp(-t * 420)) * d * 6.2832;
          D[k] = Math.tanh(Math.sin(p) * 2.6 * Math.exp(-t * 6.4)) * 0.95;
        }
      }),
    clap: () =>
      make(0.2, (D, n, d) => {
        let a = 0, b = 0;
        for (let k = 0; k < n; k++) {
          const t = k * d, w = rnd(), h = w - a;
          a += (w - a) * 0.18;
          b += (h - b) * 0.5;
          const e = t < 0.03 ? Math.exp(-(t % 0.01) * 260) : Math.exp(-(t - 0.03) * 26);
          D[k] = b * e * 0.55;
        }
      }),
    hat: () =>
      make(0.045, (D, n, d) => {
        for (let k = 0, a = 0; k < n; k++) {
          const w = rnd();
          D[k] = (w - a) * 0.3 * Math.exp(-k * d * 110);
          a = w;
        }
      }),
    open: () =>
      make(0.17, (D, n, d) => {
        for (let k = 0, a = 0; k < n; k++) {
          const w = rnd();
          D[k] = (w - a) * 0.3 * Math.exp(-k * d * 19);
          a = w;
        }
      }),
    crash: () =>
      make(1.5, (D, n, d) => {
        for (let k = 0, a = 0; k < n; k++) {
          const w = rnd();
          D[k] = (w - a) * 0.3 * Math.exp(-k * d * 2.6);
          a = w;
        }
      }),
    rise: () =>
      make(S16 * 32, (D, n) => {
        for (let k = 0, a = 0; k < n; k++) {
          const q = k / n, w = rnd();
          a += (w - a) * (0.04 + q * 0.9);
          D[k] = (w * q + (a - w * q) * (1 - q)) * 0.22 * q * q;
        }
      }),
  };
  // «донк»: пустая железная труба, частотная модуляция с коротким щелчком
  const donk = (n) =>
    make(0.25, (D, N, d) => {
      const f = hz(n);
      for (let k = 0, p = 0; k < N; k++) {
        const t = k * d;
        p += f * (1 + 0.7 * Math.exp(-t * 95)) * d * 6.2832;
        const I = 5.2 * Math.exp(-t * 30) + 0.9 * Math.exp(-t * 7);
        const v = Math.sin(p + I * Math.sin(p * 2)) +
          0.55 * Math.sin(p * 4 + 2 * Math.exp(-t * 40) * Math.sin(p * 7)) * Math.exp(-t * 21);
        D[k] = Math.tanh(v * 1.5 * Math.exp(-t * 8.5)) * 0.72;
      }
    });
  // рифф: три расстроенные пилы, у высоких гармоник хвост короче
  const stab = (n) =>
    make(0.3, (D, N, d) => {
      const f = hz(n);
      for (const [m, g] of [[1, 0.5], [1.0065, 0.4], [0.9935, 0.4], [0.5, 0.3]]) {
        const H = Math.min(13, Math.floor(9000 / (f * m)));
        for (let h = 1; h <= H; h++) {
          const w = f * m * h * d * 6.2832, dc = Math.exp(-(5 + h * 1.5) * d), k2 = 2 * Math.cos(w);
          let a = (g / h) * 0.42, s1 = Math.sin(-w), s0 = 0; // синус без вызова sin на каждую точку
          for (let k = 0; k < N; k++) {
            const s = k ? k2 * s0 - s1 : 0;
            if (k) {
              s1 = s0;
              s0 = s;
            }
            D[k] += s * a;
            a *= dc;
          }
        }
      }
      for (let k = 0; k < 90; k++) D[k] *= k / 90;
    });
  const get = (k) => bufs.get(k);
  function init() {
    const t = tap();
    c = t.c;
    bus = c.createGain();
    bus.gain.value = 0;
    lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400;
    lp.Q.value = 0.5;
    const g = c.createDynamicsCompressor();
    g.threshold.value = -14;
    g.ratio.value = 5;
    g.attack.value = 0.004;
    g.release.value = 0.12;
    pan = c.createStereoPanner?.();
    echo = c.createDelay(1);
    echo.delayTime.value = S16 * 3;
    wet = c.createGain();
    wet.gain.value = 0.16;
    const fb = c.createGain();
    fb.gain.value = 0.34;
    echo.connect(fb).connect(echo);
    echo.connect(wet).connect(lp);
    bus.connect(lp).connect(g);
    const vol = c.createGain();
    vol.gain.value = 0.72; // запас, чтобы бочка не хрипела
    if (pan) g.connect(vol).connect(pan).connect(t.song);
    else g.connect(vol).connect(t.song);
    for (const k in DRUM) todo.push([k, DRUM[k]]);
    for (const n of new Set(DONK.flat().filter((v) => v !== null))) todo.push(['d' + n, () => donk(41 + n)]);
    for (const n of new Set([...RIFF.a, ...RIFF.b].filter((v) => v !== null))) todo.push(['s' + n, () => stab(65 + n)]);
  }
  const hit = (k, t, g, send = false) => {
    const b = get(k);
    if (!b) return;
    const s = c.createBufferSource(), G = c.createGain();
    s.buffer = b;
    G.gain.value = g;
    s.connect(G).connect(bus);
    if (send) G.connect(echo);
    s.start(t);
  };
  function step(n, t) {
    const bar = Math.floor(n / 16), q = n % 16, F = FORM[Math.floor(bar / 8) % FORM.length], in8 = bar % 8;
    if (F.k && q % 4 === 0 && !(in8 === 7 && q === 12)) hit('kick', t, 0.95);
    if (F.k && in8 === 0 && q === 0) hit('crash', t, 0.4);
    if (F.c && (q === 4 || q === 12)) hit('clap', t, 0.62, true);
    if (F.h && q % 4 === 2) hit('open', t, 0.5);
    if (F.h > 1 && q % 4 !== 2) hit('hat', t, q % 2 ? 0.26 : 0.42);
    if (F.d) {
      const d = DONK[(bar >> 1) % 4][q];
      if (d !== null) hit('d' + d, t, 0.72);
    }
    if (F.r) {
      const w = F.r === 'ab' ? (in8 % 4 < 2 ? 'a' : 'b') : F.r, r = RIFF[w][n % 32];
      if (r !== null) hit('s' + r, t, F.up ? 0.3 + in8 * 0.035 : 0.42, true);
    }
    if (F.up) {
      if (in8 === 6 && q === 0) hit('rise', t, 1);
      if (in8 === 7 ? q % (q < 8 ? 2 : 1) === 0 : in8 === 6 && q % 4 === 0) {
        hit('clap', t, 0.2 + (in8 === 7 ? q * 0.02 : 0));
      }
      if (!F.k && in8 < 6 && q === 0 && bar % 2 === 0) hit('kick', t, 0.5);
    }
  }
  const T = {
    get on() {
      return run;
    },
    // доля удара и насколько жаркое сейчас место. Без звука танцуют под тот же счёт
    at(t) {
      const b = run && c ? Math.max(0, (c.currentTime - t0) / (S16 * 4)) : t * (BPM / 60);
      const F = FORM[Math.floor(b / 32) % FORM.length];
      return { b, e: F.e, F };
    },
    // live: звук включён; d: метров до колонок; side: слева или справа, от -1 до 1; in: игрок в доме; high: накурен
    update(live, d, side, inside, high = 0) {
      if (!live || d > 150) {
        if (run && c) bus.gain.setTargetAtTime(0, c.currentTime, 0.15);
        run = false;
        return;
      }
      if (!c) init();
      if (todo.length) { // по одному звуку за кадр, чтобы вход не дёргался
        const [k, f] = todo.shift();
        bufs.set(k, f());
        return;
      }
      const now = c.currentTime;
      if (!run || next < now - 0.3) {
        if (!run) i = 128 * Math.floor(Math.random() * 3); // подошёл посреди сета
        run = true;
        next = now + 0.08;
        t0 = next - i * S16;
      }
      const near = 1 / (1 + Math.pow(d / 17, 1.7));
      bus.gain.setTargetAtTime(0.95 * near * (inside ? 0.35 : 1), now, 0.12);
      lp.frequency.setTargetAtTime((inside ? 260 : 170 + 17000 * Math.exp(-d / 21)) * (1 - 0.86 * high), now, 0.12);
      wet.gain.setTargetAtTime(0.16 + high * 0.5, now, 0.3);
      pan?.pan.setTargetAtTime(side * Math.min(0.55, d / 26), now, 0.08);
      while (next < now + 0.28) {
        step(i++, next);
        next += S16;
      }
    },
  };
  return T;
}
