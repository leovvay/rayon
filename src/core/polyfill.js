// Старым браузерам, которые умеют WebGL 2 (Chrome до 99, Firefox до 112, Safari до 16), не хватает пары мелочей,
// и без них игра падала на первой же строке сборки двора. Дописываем их до того, как загрузится остальное:
// и на странице (core/boot.js), и в фоновых потоках лепки (core/sculptor.js), там тот же код и тот же браузер.
for (
  const C of [
    Array,
    String,
    Int8Array,
    Uint8Array,
    Uint8ClampedArray,
    Int16Array,
    Uint16Array,
    Int32Array,
    Uint32Array,
    Float32Array,
    Float64Array,
  ]
) {
  if (C.prototype.at) continue;
  Object.defineProperty(C.prototype, 'at', {
    configurable: true,
    writable: true,
    value(i) {
      i = Math.trunc(i) || 0;
      if (i < 0) i += this.length;
      return i < 0 || i >= this.length ? undefined : this[i];
    },
  });
}
Object.hasOwn ||= (o, k) => Object.prototype.hasOwnProperty.call(o, k);
for (const C of [globalThis.Element, globalThis.Document, globalThis.DocumentFragment]) {
  if (!C) continue;
  C.prototype.replaceChildren ||= function (...list) {
    while (this.lastChild) this.removeChild(this.lastChild);
    this.append(...list);
  };
}
// скруглённый прямоугольник на холсте: его нет на iPhone 6s и 7 (Safari 15) и на Android 5 (Chrome 95),
// а им рисуется плитка и облачко реплики
// в фоновом потоке холст другой (OffscreenCanvas), у него свой класс пера
for (const Pen of [globalThis.CanvasRenderingContext2D, globalThis.OffscreenCanvasRenderingContext2D]) {
  if (!Pen || Pen.prototype.roundRect) continue;
  Pen.prototype.roundRect = function (x, y, w, h, r = 0) {
    const most = Math.min(Math.abs(w), Math.abs(h)) / 2;
    const [a, b = a, c = a, d = b] = [].concat(r).map((v) => Math.min(Math.abs(+(v?.x ?? v)) || 0, most));
    this.moveTo(x + a, y);
    this.arcTo(x + w, y, x + w, y + h, b);
    this.arcTo(x + w, y + h, x, y + h, c);
    this.arcTo(x, y + h, x, y, d);
    this.arcTo(x, y, x + w, y, a);
    this.closePath();
  };
}
export const ready = true;
