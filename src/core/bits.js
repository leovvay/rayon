// Тяжёлая лепка кусочками: одежда и лица готовятся по нескольку миллисекунд за кадр, поэтому игра не замирает,
// когда кто-то заходит. Работа записана генератором: каждый yield это место, где можно сделать паузу.
export const drain = (it) => {
  for (;;) {
    const q = it.next();
    if (q.done) return q.value;
  }
};
// запомненная функция: coat(...) считает сразу, coat.steps(...) то же самое кусочками
export const slow = (gen, m = new Map()) => {
  const f = (...a) => {
    const k = a.join();
    if (!m.has(k)) m.set(k, drain(gen(...a)));
    return m.get(k);
  };
  f.steps = function* (...a) {
    const k = a.join();
    if (m.has(k)) return m.get(k);
    const v = yield* gen(...a);
    if (!m.has(k)) m.set(k, v);
    return m.get(k);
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
// раз за кадр: работаем не дольше ms, готовое отдаём по одному, чтобы видеокарта получала вещи порциями
export const work = (ms = 4) => {
  const end = performance.now() + ms;
  while (line.length) {
    const q = line[0];
    let r;
    try {
      r = q.it.next();
    } catch (e) {
      console.warn('лепка', e);
      r = { done: true };
    }
    if (r.done) {
      line.shift();
      q.done(r.value);
      return;
    }
    if (performance.now() > end) return;
  }
};
