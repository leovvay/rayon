// Сетки машины одного типа: полная модель и её грубые копии для дальних пачек.
// Чистая лепка без сцены и материалов, поэтому считать её может фоновый поток (core/remote.js):
// армейский грузовик лепится четверть секунды, и раньше на это время замирала загрузка или кадр.
import { merge, paint as colored } from '../core/utils.js';
import { coarse, compact } from '../render/lod.js';
import { weld } from '../render/geometry.js';
import { Q } from '../core/quality.js';
import { leaf } from '../core/remote.js';
import { carGeometry, SPECS } from './car-models.js';

// Слабому устройству полная модель машины не по карману: сорок мегабайт на парк. Берём сразу упрощённую
// и только те вершины, что в ней остались.
const BASE = Q.by(0, 0, 0.03, 0.045);
// клетка упрощения каждого набора для пачки
export const CELL = Q.weak ? [0, 0.06, 0.16, 0.36] : [0, 0.034, 0.09, 0.3];
export const shape = leaf('car', (t) => {
  const g = carGeometry(SPECS[t]);
  // В пачке фары и стопы не горят, отдельная сетка им ни к чему: кладём их к деталям кузова.
  // Это вызов отрисовки с каждой модели на каждой ступени дальности. Настоящая машина вблизи фары держит отдельно.
  if (g.whole && g.lights) {
    const plain = (q) => (q.index ? q.toNonIndexed() : q);
    g.whole = merge([plain(g.whole), colored(g.lights.clone(), '#5a0d0b')]) || g.whole;
    g.joined = true;
  }
  // Сначала сливаем одинаковые вершины: в лепной модели каждая записана заново в каждом соседнем треугольнике.
  // На вид ничего не меняется, а сетка в несколько раз меньше и в памяти, и на видеокарте.
  const cut = (q) => (q ? (BASE ? compact(coarse(weld(q), BASE, true)) : weld(q)) : q);
  for (const k of ['paint', 'glass', 'whole', 'lights', 'detail', 'inside', 'wheel', 'steer']) g[k] = cut(g[k]);
  for (const q of g.panes) q.geo = cut(q.geo);
  // Наборы для пачки считаем сразу, пока сетки ещё в памяти: стекло и детали после отправки
  // на видеокарту из памяти уходят, а общее стекло теперь носит и настоящая машина рядом.
  const src = g.joined ? [g.paint, g.glass, g.whole] : [g.paint, g.glass, g.whole, g.lights];
  g.lods = CELL.map((cell) => src.map((q) => (cell ? coarse(q, cell) : q)));
  return g;
});
