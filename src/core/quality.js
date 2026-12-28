// Класс устройства. Решаем один раз до сборки двора: от него зависят размеры картинок, густота сеток и то, как считается свет.
//   0 полная графика: настольная видеокарта
//   1 лёгкая: хороший телефон или ноутбук со встроенной графикой, меньше людей и мелочей
//   2 слабая: старый телефон, картинки вдвое меньше, тени проще
//   3 «картошка»: самое слабое железо, всё по минимуму, лишь бы шло
// Разрешение и даль прорисовки поверх этого подстраивает main.js прямо на ходу.
// В фоновом потоке (core/remote.js) экрана и видеокарты нет: класс устройства ему сообщает страница, в имени потока.
// Иначе там получилась бы полная графика, и сетки с картинками вышли бы другого размера, чем ждёт игра.
const given = (() => {
  try {
    return typeof document === 'undefined' && globalThis.name ? JSON.parse(globalThis.name) : null;
  } catch {
    return null;
  }
})();
const touch = given ? !!given.touch : typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const read = (k) => {
  try {
    return localStorage.getItem(k) || '';
  } catch {
    return '';
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch { /* хранилища нет */ }
};

// Холст и контекст создаём здесь и отдаём их рендеру: второй контекст на слабом телефоне лишний.
// Сначала просим настоящую видеокарту. Не дали: рисовать будет процессор, это сразу «картошка».
const ATTR = {
  alpha: false,
  depth: true,
  stencil: false,
  antialias: false,
  premultipliedAlpha: true,
  preserveDrawingBuffer: false,
  powerPreference: 'high-performance',
};
const probe = { canvas: null, gl: null, soft: false, name: '', float: true, max: 4096 };
if (typeof document !== 'undefined') {
  const canvas = document.createElement('canvas');
  let gl = null;
  try {
    gl = canvas.getContext('webgl2', { ...ATTR, failIfMajorPerformanceCaveat: true });
    if (!gl) {
      gl = canvas.getContext('webgl2', ATTR);
      probe.soft = !!gl;
    }
  } catch { /* контекст не дали */ }
  if (gl) {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    probe.canvas = canvas;
    probe.gl = gl;
    probe.name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    probe.max = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
    // без этого в картинку с запасом яркости рисовать нельзя: кадр пойдёт сразу на экран
    probe.float = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  }
}

// По названию видеокарты: 0 сильная, 1 средняя, 2 слабая, 3 совсем слабая, -1 не знаем
export function gpuGrade(name) {
  const s = name.toLowerCase();
  let m;
  if (/swiftshader|llvmpipe|softpipe|software|basic render/.test(s)) return 3;
  if ((m = /adreno[^\d]*(\d{3})/.exec(s))) return +m[1] < 510 ? 3 : +m[1] < 620 ? 2 : 1;
  if ((m = /mali-?\s?([tg])?-?(\d{2,3})/.exec(s))) {
    const n = +m[2];
    if (m[1] !== 'g') return m[1] === 't' && n >= 860 ? 2 : 3;
    return n === 31 || n === 51 ? 3 : n < 76 ? 2 : 1;
  }
  if (/powervr/.test(s)) return /sgx|ge8\d|g6\d|gx6\d/.test(s) ? 3 : 2;
  if (/videocore|vivante|tegra [23]/.test(s)) return 3;
  if (/intel/.test(s)) {
    if (/arc|iris\(r\) xe|iris xe/.test(s)) return 0;
    if (/iris/.test(s)) return 1;
    // HD 2000 и 3000 это 2011 год, им только минимум
    m = /hd graphics\D{0,6}(\d{4})/.exec(s);
    return m && +m[1] <= 3000 ? 3 : 2;
  }
  if (/geforce|radeon|quadro|apple m\d|nvidia/.test(s)) {
    return /radeon(\(tm\))? (hd|r[2-5]) |geforce [2-9]\d\dm?\b/.test(s) ? 1 : 0;
  }
  return -1;
}

const params = new URLSearchParams(globalThis.location?.search);
const ask = params.get('lite');
const set = read('rayon.quality');
// в прошлый раз игра не догрузилась и вкладку закрыло: с каждым таким разом берём полегче
let died = 0;
if (touch) {
  died = +read('rayon.boot') || 0;
  write('rayon.boot', died + 1);
}
const pick = () => {
  const base = touch ? 1 : 0;
  // ?lite=0 полная, 1 слабая, 2 «картошка»; в настройках то же самое словами
  if (ask === '0') return base;
  if (ask === '1') return 2;
  if (ask === '2' || ask === '3') return 3;
  if (set === 'full') return base;
  if (set === 'lite') return 2;
  if (set === 'potato') return 3;
  if (!probe.gl) return base;
  if (probe.soft) return 3;
  const mem = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 8,
    cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 8,
    gpu = gpuGrade(probe.name);
  let g = base;
  if (touch) {
    const a = Math.min(screen.width, screen.height),
      b = Math.max(screen.width, screen.height),
      old = /iPhone|iPod/.test(navigator.userAgent) &&
        (b < 812 || (a === 414 && b === 896) || (a === 375 && b === 812));
    if (died > 0 || old || mem <= 4) g = 2;
    if (died > 1 || mem <= 1 || cores <= 2) g = 3;
  } else {
    // настольную машину судим в первую очередь по видеокарте (ниже); память и ядра только крайние случаи
    if (mem <= 4 || cores <= 2) g = 1;
    if (mem <= 2) g = 2;
  }
  if (gpu > 0) g = Math.max(g, gpu);
  if (!probe.float || probe.max < 4096) g = 3;
  // прошлый заход показал, что и на нижней ступени тормозит: класс не выше запомненного
  const seen = read('rayon.grade');
  if (seen !== '') g = Math.max(g, Math.min(3, +seen | 0));
  return g;
};
const grade = given ? given.grade : pick();
if (given) probe.float = !!given.float;

export const Q = {
  advanced: params.get('advanced') !== '0', // общий переключатель для сравнения с прежней отрисовкой и симуляцией
  grade,
  touch,
  given, // мы в фоновом потоке: что сообщила страница
  share: {}, // что ещё страница сообщит потокам при запуске (рисовка), кроме класса устройства
  lite: grade >= 1,
  weak: grade >= 2,
  low: grade >= 3,
  auto: ask === null && set === '', // ступень выбрана сама, значит её можно поправить после замера
  probe,
  died,
  // выбрать значение по ступени: by(полная, лёгкая, слабая, картошка)
  by: (...v) => v[Math.min(grade, v.length - 1)],
  // во сколько раз ближе пропадают мелочи
  detail: [1, 0.85, 0.6, 0.4][grade],
  // и во сколько раз ближе подробная модель сменяется грубой: на маленьком экране разницы не видно уже вблизи
  swap: [1, 0.8, 0.45, 0.2][grade],
  // потолок анизотропной фильтрации: на слабой видеокарте она заметно дороже
  aniso: [16, 4, 2, 1][grade],
  // во сколько раз крупнее клетка, из которой лепятся тела и одежда
  mesh: [1, 1, 1.25, 1.6][grade],
  // кадр без промежуточной картинки и без плёнки: сразу на экран
  direct: grade >= 3 || !probe.float,
  // свет попроще: без отражений неба и мелкого рельефа в шейдерах
  flat: grade >= 2 || !probe.float,
  // запомнить ступень на следующий заход: её ставит замер скорости, а не человек
  remember: (g) => write('rayon.grade', Math.max(touch ? 1 : 0, Math.min(3, g))),
  // И на нижней ступени качества игра не тянет: в следующий раз класс устройства ниже.
  // Возвращает true, если стоит перезагрузиться прямо сейчас (один раз за заход). Свой выбор в настройках не трогаем.
  demote() {
    if (!Q.auto || grade > 2) return false;
    Q.remember(grade + 1);
    try {
      if (sessionStorage.getItem('rayon.regrade')) return false;
      sessionStorage.setItem('rayon.regrade', 1);
      return true;
    } catch {
      return false;
    }
  },
  forget: () => {
    try {
      localStorage.removeItem('rayon.grade');
    } catch { /* хранилища нет */ }
  },
};
