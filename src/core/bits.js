// Тяжёлая лепка кусочками: одежда и лица готовятся по нескольку миллисекунд за кадр, поэтому игра не замирает,
// когда кто-то заходит. Работа записана генератором: каждый yield это место, где можно сделать паузу.
// Самые тяжёлые куски считает фоновый поток (core/remote.js), а генератор его ждёт: yield WAIT.
import { ask, leaf, once, WAIT } from './remote.js';

// считаем сразу и до конца: фоновый поток тут ждать некому, всё делается на месте
let hold = 0;
export const drain = (it) => {
  hold++;
  try {
    for (;;) {
      const q = it.next();
      if (q.done) return q.value;
    }
  } finally {
    hold--;
  }
};
// Запомненная функция: coat(...) считает сразу, coat.steps(...) то же самое кусочками.
// name: с этим именем её может посчитать фоновый поток (условия в core/remote.js). Тогда steps ждёт ответа,
// а want(...) заказывает заранее, не дожидаясь: к тому времени, как дойдёт очередь, ответ уже будет.
// Годится и обычная функция без пауз (лист ткани рисуется целиком): тогда кусочками её не посчитать, но заказать
// потоку и подождать можно так же.
export const slow = (gen, name = '', m = new Map()) => {
  const plain = gen.constructor.name !== 'GeneratorFunction', now = plain ? gen : (...a) => drain(gen(...a));
  const f = (...a) => {
    const k = a.join();
    if (!m.has(k)) m.set(k, now(...a));
    return m.get(k);
  };
  if (name) leaf(name, now);
  const keep = (k) => (job) => {
    if (!job.error && !m.has(k)) m.set(k, job.value);
  };
  f.steps = function* (...a) {
    const k = a.join();
    if (m.has(k)) return m.get(k);
    const job = name && !hold ? ask(name, a, true) : null;
    if (job) {
      // hold: нас дочитывают через drain, ждать нельзя; ошибка: поток не справился. В обоих случаях считаем сами.
      while (!job.done && !hold && !m.has(k)) yield WAIT;
      if (!m.has(k) && job.done && !job.error) m.set(k, job.value);
    }
    if (!m.has(k)) {
      const v = plain ? gen(...a) : yield* gen(...a);
      if (!m.has(k)) m.set(k, v);
    }
    return m.get(k);
  };
  f.want = (...a) => {
    const k = a.join();
    if (m.has(k) || !name || hold) return; // hold: считаем на месте и сразу, потоку заказывать нечего
    const job = ask(name, a);
    if (job && !job.kept) {
      job.kept = true;
      once(job, keep(k));
    }
  };
  // забрать и забыть: для картинок. Точки уходят в текстуру, и держать их вторую ссылку здесь незачем,
  // иначе память под картинку не освободится, даже когда та уже на видеокарте
  f.take = (...a) => {
    const k = a.join(), v = m.has(k) ? m.get(k) : now(...a);
    m.delete(k);
    return v;
  };
  return f;
};
const line = [];
// поставить в очередь; возвращает отмену
export const later = (it, done) => {
  const q = { it, done };
  line.push(q);
  return () => {
    const i = line.indexOf(q);
    if (i >= 0) line.splice(i, 1);
  };
};
// раз за кадр: работаем не дольше ms, готовое отдаём по одному, чтобы видеокарта получала вещи порциями.
// gap: сколько миллисекунд отдыхать после шага, который сам не уложился в кадр (лицо человека рисуется целиком).
// Иначе такие шаги идут подряд и картинка дёргается несколько секунд, а так это редкая заминка.
// Кто ждёт фоновый поток, того в этот кадр пропускаем и берёмся за следующего: потоков несколько.
let rest = 0;
export const work = (ms = 4, gap = 0) => {
  const t0 = performance.now(), end = t0 + ms;
  if (t0 < rest) return;
  for (let i = 0; i < line.length;) {
    const q = line[i], a = performance.now();
    let r;
    try {
      r = q.it.next();
    } catch (e) {
      console.warn('лепка', e);
      r = { done: true };
    }
    const now = performance.now();
    if (gap && now - a > 12) rest = now + gap;
    if (r.done) {
      const k = line.indexOf(q);
      if (k >= 0) line.splice(k, 1);
      q.done(r.value);
      return;
    }
    if (r.value === WAIT) i++;
    if (now > end || now < rest) return;
  }
};
// То же без кадров, при загрузке: ведём несколько генераторов сразу, пока все не закончат.
// Пока все ждут потоки, отдыхаем; tick зовётся между порциями работы (проценты на экране).
export async function together(list, tick = null, ms = 12) {
  const live = list.map((it, i) => ({ it, i })), out = new Array(list.length);
  let t0 = performance.now(), done = 0;
  while (live.length) {
    let waiting = 0;
    for (let i = 0; i < live.length;) {
      const q = live[i], r = q.it.next();
      if (r.done) {
        out[q.i] = r.value;
        live.splice(i, 1);
        done++;
      } else if (r.value === WAIT) {
        waiting++;
        i++;
      }
      if (performance.now() - t0 > ms) break;
    }
    if (!live.length) break;
    // работали дольше порции: показываем проценты и даём странице вздохнуть; все ждут: просто ждём ответа потоков
    if (performance.now() - t0 > ms) {
      await tick?.(done / list.length);
      t0 = performance.now();
    } else if (waiting >= live.length) await new Promise((q) => setTimeout(q, 2));
  }
  await tick?.(1);
  return out;
}
