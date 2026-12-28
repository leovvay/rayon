// Картинка в двух видах. Лёгкая копия (128 точек) есть всегда, полная приезжает из фонового потока,
// когда вещь с этой картинкой рисуют вблизи, и уходит обратно, когда рядом её давно не было.
// Так устроены листы одежды и лица прохожих: их больше сотни, каждому положено два листа 1024×1024,
// а разглядеть одновременно можно человек десять. Раньше все листы лежали в памяти целиком, даже тех,
// кого игрок ни разу не видел: сотни мегабайт на странице и столько же на видеокарте после прогулки по району.
// Без фоновых потоков (core/remote.js) ничего этого нет: картинка сразу полная, как раньше.
import { Q } from '../core/quality.js';
import { once } from '../core/remote.js';

export const LOW = 128;
// ближе скольких метров нужна полная картинка: дальше человек на экране меньше лёгкой копии
const NEAR = Q.by(24, 18, 13, 10) ** 2, KEEP = 10;
const live = new Set();
const stream = typeof location !== 'undefined' && new URLSearchParams(location.search).get('advanced') !== '0';
const wanted = new Map(), ready = new Map();
const limit = Q.by(4, 2, 1);
let pending = 0;
let now = 0;
const put = (t, im) => {
  t.dispose(); // размер другой: видеокарте нужна новая картинка, старую отдаём
  t.image = im;
  t.needsUpdate = true;
};
// t: картинка из данных, сейчас в ней лёгкая копия. more(): заказать полную у потока, отдаёт задание или null.
// here(): нарисовать полную на месте: на случай, если потоки посреди игры отказали (тогда уже без возврата к лёгкой)
export function paged(t, more, here) {
  const im = t.image;
  t.page = { low: { data: im.data, width: im.width, height: im.height }, more, here, state: 0, at: -1e9 };
  live.add(t);
  return t;
}
// вещь с этой картинкой сейчас рисуют вблизи
export function need(t, distance) {
  const p = t.page;
  p.at = now;
  if (p.state) return;
  if (!stream || distance === undefined) return order(t); // при загрузке заранее готовим соседей
  // Один материал может быть у нескольких фигур. Ближайшая определяет приоритет.
  if (distance < (wanted.get(t) ?? Infinity)) wanted.set(t, distance);
}
function order(t) {
  const p = t.page;
  const job = p.more();
  if (!job) { // потоков больше нет: рисуем сами, один раз, и оставляем полную насовсем
    const v = p.here();
    put(t, { data: v.data, width: v.w, height: v.h });
    live.delete(t);
    p.state = 3;
    return;
  }
  p.state = 1;
  pending++;
  once(job, () => {
    pending--;
    p.state = 0;
    if (job.error || now - p.at > KEEP) return;
    const image = { data: job.value.data, width: job.value.w, height: job.value.h };
    if (stream) {
      // Не меняем сразу все карты, когда несколько потоков ответили одновременно.
      ready.set(t, image);
      p.state = 1;
    } else {
      put(t, image);
      p.state = 2;
    }
  });
}
// Материал с такой картинкой: каждый раз, когда им рисуют ближе NEAR метров, картинке нужна полная копия.
// Следит сама отрисовка, поэтому годится всем, кто носит этот материал: прохожему, его телу на асфальте, копии.
export function watch(m, t) {
  if (!t?.page) return m;
  m.onBeforeRender = (_R, _scene, cam, _geo, obj) => {
    const a = obj.matrixWorld.elements, b = cam.matrixWorld.elements;
    const dx = a[12] - b[12], dy = a[13] - b[13], dz = a[14] - b[14];
    // в прицел далёкое видно крупно: считаем, будто оно ближе
    const k = cam.isPerspectiveCamera ? cam.fov / 70 : 1;
    const d2 = (dx * dx + dy * dy + dz * dz) * k * k;
    if (d2 < NEAR) need(t, d2);
  };
  return m;
}
// раз за кадр: время игры в секундах; давно не нужные вблизи картинки возвращаем к лёгкой копии
let turn = 0;
export function pageStep(time) {
  now = time;
  // Заявки относятся к предыдущему кадру. На повороте камеры старый хвост отбрасываем.
  if (ready.size) {
    let budget = Q.by(2, 1);
    for (const [t, im] of ready) {
      if (now - t.page.at > 0.5) t.page.state = 0;
      else {
        if (!budget) continue;
        put(t, im);
        t.page.state = 2;
        budget--;
      }
      ready.delete(t);
    }
  }
  if (wanted.size) {
    let slots = limit - pending - ready.size;
    while (slots-- > 0 && wanted.size) {
      let best, nearest = Infinity;
      for (const [t, d] of wanted) {
        if (d < nearest) {
          best = t;
          nearest = d;
        }
      }
      wanted.delete(best);
      order(best);
    }
    wanted.clear();
  }
  if (turn++ % 30) return;
  for (const t of live) {
    const p = t.page;
    if (p.state === 2 && now - p.at > KEEP) {
      put(t, p.low);
      p.state = 0;
    }
  }
}
// сколько картинок сейчас полных (для проверок)
export const pageInfo = () => {
  let full = 0, asking = 0;
  for (const t of live) {
    if (t.page.state === 2) full++;
    else if (t.page.state === 1) asking++;
  }
  return { all: live.size, full, asking, queued: wanted.size, ready: ready.size };
};
