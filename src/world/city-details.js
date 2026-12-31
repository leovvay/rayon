import * as THREE from 'three';
import { box, merge, rod } from '../core/utils.js';
import { indexed } from '../render/geometry.js';
import { Q } from '../core/quality.js';
import { S } from '../core/seasons.js';
import { KIT } from './yard-kits.js';
import { FARM, FARM_COLD, FARM_NEAR } from './homestead.js';

// Объёмные мелочи на домах вокруг двора: балконы, лоджии, козырьки, лавки. Вдали хватает рисунка на стене,
// поэтому показываем только то, что рядом: один меш на вид, при ходьбе перекладываем матрицы.
const CELL = 50;
const D = 0.92; // вынос балкона
const G = {
  // ширина 1 растягивается под окно, высота в метрах от пола этажа
  open: () => [
    box(1, 0.13, D, 0, 0.2, D / 2, '#8a8882'),
    box(1, 0.84, 0.05, 0, 0.68, D - 0.03, '#ffffff'),
    box(0.02, 0.84, D, -0.49, 0.68, D / 2, '#ffffff'),
    box(0.02, 0.84, D, 0.49, 0.68, D / 2, '#ffffff'),
    box(1.01, 0.05, 0.09, 0, 1.12, D - 0.03, '#a5a39c'),
  ],
  glazed: () => [
    box(1, 0.13, D, 0, 0.2, D / 2, '#8a8882'),
    box(1, 0.84, D, 0, 0.68, D / 2, '#ffffff'),
    box(0.985, 1.2, D - 0.05, 0, 1.7, D / 2 - 0.03, '#39454e'),
    box(1.02, 0.07, D + 0.05, 0, 2.33, D / 2, '#8d8b86'),
    box(1.01, 0.06, 0.05, 0, 1.13, D - 0.01, '#d9dad8'),
    ...[-0.49, -0.245, 0, 0.245, 0.49].map((x) => box(0.02, 1.18, 0.05, x, 1.7, D - 0.02, '#d9dad8')),
    ...[-0.497, 0.497].map((x) => box(0.012, 1.18, 0.05, x, 1.7, D * 0.45, '#d9dad8')),
  ],
  // крыльцо: far короче, для слабых телефонов. '#fffffd' та же краска, но с волной профлиста
  porch: (far) => [
    box(2.7, 0.7, 1.7, 0, -0.25, 0.85, '#6f6d67'),
    box(2.9, 0.13, 1.9, 0, 2.63, 0.95, '#7f7d77'),
    box(2.94, 0.04, 1.96, 0, 2.735, 0.97, '#3f4041'), // рубероид
    box(2.96, 0.24, 0.04, 0, 2.63, 1.92, '#fffffd'),
    ...[-1.47, 1.47].map((x) => box(0.03, 0.24, 1.9, x, 2.63, 0.96, '#fffffd')),
    ...[-1.3, 1.3].map((x) => rod([x, 0.08, 1.72], [x, 2.57, 1.72], 0.038, '#5d625f', 0.038, far ? 4 : 7)),
    // дверь: рама, полотно, доводчик, ручка, домофон
    ...[-0.6, 0.6].map((x) => box(0.09, 2.14, 0.12, x, 1.17, 0.05, '#34383a')),
    box(1.29, 0.09, 0.12, 0, 2.27, 0.05, '#34383a'),
    box(1.11, 2.1, 0.06, 0, 1.15, 0.04, '#ffffff'),
    box(0.26, 0.12, 0.12, 0, 2.5, 0.1, '#e9e2c8'),
    ...(far ? [] : [
      box(0.86, 0.62, 0.02, 0.02, 1.72, 0.075, '#ffffff'),
      box(0.86, 0.84, 0.02, 0.02, 0.76, 0.075, '#ffffff'),
      box(1.0, 0.1, 0.012, 0.02, 0.2, 0.076, '#8f8f8a'),
      box(0.03, 0.34, 0.05, -0.42, 1.18, 0.12, '#b9bab6'),
      box(0.3, 0.05, 0.05, 0.36, 2.16, 0.1, '#8f9290'),
      box(0.13, 0.25, 0.035, -0.79, 1.5, 0.03, '#a4a7a6'),
      box(0.075, 0.04, 0.01, -0.79, 1.575, 0.05, '#1d2a30'),
      box(0.08, 0.09, 0.01, -0.79, 1.47, 0.05, '#4a4e4f'),
      box(0.9, 0.02, 0.5, 0, 0.11, 0.42, '#2f302e'), // коврик
      // доска объявлений
      box(0.56, 0.72, 0.03, 1.08, 1.55, 0.03, '#5a4632'),
      box(0.17, 0.24, 0.01, 0.95, 1.7, 0.05, '#d9d6ca', 0, 0, 0.05),
      box(0.18, 0.25, 0.01, 1.18, 1.68, 0.05, '#c9b84f', 0, 0, -0.04),
      box(0.17, 0.22, 0.01, 0.96, 1.39, 0.05, '#cfd3d6', 0, 0, -0.06),
      box(0.15, 0.2, 0.01, 1.19, 1.38, 0.05, '#c58f8a', 0, 0, 0.08),
      // перила сбоку
      ...[0.3, 1.0].map((z) => rod([1.3, 0.08, z], [1.3, 1.0, z], 0.02, '#4d5552', 0.02, 5)),
      rod([1.3, 1.0, 0.28], [1.3, 1.0, 1.72], 0.024, '#4d5552', 0.024, 5),
      rod([1.3, 0.55, 0.3], [1.3, 0.55, 1.72], 0.016, '#4d5552', 0.016, 5),
      // провод к плафону и водосток с козырька
      box(0.02, 0.02, 0.9, 0.7, 2.55, 0.5, '#26282a'),
      rod([-1.42, 2.6, 0.06], [-1.42, 0.25, 0.06], 0.04, '#8d9190', 0.04, 6),
      rod([-1.42, 0.27, 0.05], [-1.42, 0.12, 0.24], 0.04, '#8d9190', 0.04, 6),
    ]),
  ],
  urn: (far) => [ // бетонный стакан с тёмным нутром
    rod([0, -0.1, 0], [0, 0.52, 0], 0.15, '#77756f', 0.2, far ? 6 : 10),
    rod([0, 0.515, 0], [0, 0.525, 0], 0.16, '#1c1d1c', 0.16, far ? 6 : 10),
  ],
  slab: () => [box(1.98, 0.16, 1.31, 0, -0.04, 0, '#64625c')], // плита дорожки, каждая лежит на своей земле
  sign: () => [
    box(0.06, 2.9, 0.06, 0, 1.45, 0, '#8b8f90'),
    box(0.8, 0.8, 0.02, 0, 2.62, 0.02, '#7d8183'),
    box(0.82, 0.82, 0.02, 0, 2.62, 0.04, '#c6d400'),
    box(0.68, 0.68, 0.03, 0, 2.62, 0.047, '#1650a8'),
    // белый треугольник ступеньками и человечек на нём
    ...[0, 1, 2, 3, 4, 5].map((i) => box(0.52 - i * 0.088, 0.078, 0.03, 0, 2.42 + i * 0.078, 0.052, '#eceff0')),
    box(0.05, 0.05, 0.03, 0.01, 2.71, 0.06, '#14171a'),
    box(0.06, 0.13, 0.03, 0, 2.61, 0.06, '#14171a'),
    box(0.035, 0.14, 0.03, -0.045, 2.49, 0.06, '#14171a'),
    box(0.035, 0.14, 0.03, 0.05, 2.49, 0.06, '#14171a'),
  ],
};

// остановка: тёмная рама и стекло, лавка, урна, расписание. Лицом к дороге
const DARK = '#1f2224';
G.stop = () => [
  box(6.6, 0.62, 2.6, 0, -0.2, 0.2, '#8f8d86'),
  box(6.4, 0.3, 2, 0, 2.62, 0, '#2f3336'),
  box(6, 1.9, 0.04, 0, 1.4, -0.85, '#4a5356'),
  ...[-3, 3].map((x) => box(0.04, 1.9, 1.3, x, 1.4, -0.15, '#4a5356')),
  ...[-3, -1, 1, 3].map((x) => box(0.09, 2.5, 0.09, x, 1.25, -0.85, DARK)),
  ...[-3, 3].map((x) => box(0.09, 2.5, 0.09, x, 1.25, 0.7, DARK)),
  box(3.6, 0.06, 0.42, -0.4, 0.5, -0.45, '#6b4a30'),
  ...[-1.9, 1.1].map((x) => box(0.06, 0.48, 0.38, x, 0.26, -0.45, DARK)),
  box(0.42, 0.8, 0.42, -3.7, 0.42, -0.2, '#4a3329'),
  box(0.8, 1.15, 0.03, 2.2, 1.45, -0.81, '#e2e0d6'),
  box(0.8, 0.17, 0.035, 2.2, 1.93, -0.805, '#23324a'),
  ...[0, 1, 2, 3, 4].map((i) => box(0.62, 0.05, 0.035, 2.2, 1.7 - i * 0.17, -0.805, '#7a7c7d')),
  ...G.pole(3.9, 0.9),
];
// витрина магазина на первом этаже: стёкла, дверь, козырёк, ступенька. Белое красится в цвет вывески
G.shop = () => [
  box(5.6, 1.04, 0.2, 0, -0.18, 0.08, '#77756f'),
  box(5.6, 2.1, 0.14, 0, 1.38, 0.07, '#2c373d'),
  ...[-2.77, -1.4, 0, 1.3, 2.6].map((x) => box(0.08, 2.1, 0.06, x, 1.38, 0.16, '#d5d6d3')),
  ...[0.38, 1.86, 2.4].map((y) => box(5.6, 0.06, 0.06, 0, y, 0.16, '#d5d6d3')),
  box(1.02, 0.95, 0.02, -2.08, 1.02, 0.15, '#ffffff'),
  box(0.8, 0.6, 0.02, -0.7, 1.3, 0.15, '#c9c2ae'),
  box(1.16, 2.1, 0.05, 1.95, 1.2, 0.17, '#dfe0dc'),
  box(0.86, 1.3, 0.05, 1.95, 1.45, 0.185, '#34424a'),
  box(0.05, 0.4, 0.08, 1.5, 1.15, 0.22, '#5d6163'),
  box(5.8, 0.74, 0.16, 0, 2.86, 0.12, '#ffffff'),
  box(1.9, 0.09, 1.2, 1.95, 2.42, 0.75, '#565b5e'),
  box(1.9, 1.04, 1.3, 1.95, -0.38, 0.8, '#8b8982'),
  box(0.34, 1.06, 0.34, 3.05, 0.03, 0.5, '#4c5254'),
];
// пилястра двухэтажного торгового центра
G.rib = () => [box(0.42, 6.9, 0.34, 0, 3.42, 0.15, '#d8d5cc')];
// светофор: три секции с козырьками и пешеходный сбоку. Цвет ярче пяти значит лампа, её зажигает шейдер
G.signal = () => {
  const lamp = (y, z, r, c) => {
    const g = rod([0, y, z], [0, y, z + 0.03], r, '#ffffff', r, 10), a = g.attributes.color;
    for (let i = 0; i < a.count; i++) a.setXYZ(i, ...c);
    return g;
  };
  return [
    box(0.12, 3.5, 0.12, 0, 1.75, 0, '#7f8486'),
    box(0.34, 0.96, 0.2, 0, 3.05, 0.13, '#17191a'),
    ...[3.36, 3.05, 2.74].map((y) => box(0.28, 0.03, 0.2, 0, y + 0.13, 0.31, '#101112')),
    lamp(3.36, 0.22, 0.105, [8, 0.2, 0.12]),
    lamp(3.05, 0.22, 0.105, [8, 3.4, 0.3]),
    lamp(2.74, 0.22, 0.105, [0.3, 8, 3]),
  ];
};
const METRO_GLASS = 17;
// вход в метро: гранитные стенки, стеклянная крыша, ступени вниз, красная буква на столбе. Лицом (+z) к людям
G.metro = () => [
  ...[-2.4, 2.4].map((x) => box(0.3, 1.05, 7.6, x, 0.52, -0.2, '#8d8880')),
  box(5.1, 1.05, 0.3, 0, 0.52, -4, '#8d8880'),
  ...[-2.4, 2.4].map((x) => box(0.34, 0.08, 7.7, x, 1.08, -0.2, '#6d6963')),
  box(4.5, 0.02, 6.2, 0, 0.05, -0.9, '#0c0d0e'),
  ...[0, 1, 2, 3, 4].map((i) =>
    box(4.5, 0.02, 0.3, 0, 0.068, 2 - i * 0.62, ['#7b7770', '#5e5b56', '#434140', '#2c2b2a', '#1b1b1b'][i])
  ),
  ...[-2.4, 2.4].flatMap((x) => [-3.9, -0.3, 3.4].map((z) => box(0.1, 1.7, 0.1, x, 1.95, z, '#3b4146'))),
  // отсюда три стекла: их номер в METRO_GLASS
  ...[-2.4, 2.4].map((x) => box(0.03, 1.5, 7.2, x, 1.86, -0.25, '#55646b')),
  box(4.8, 1.5, 0.03, 0, 1.86, -3.95, '#55646b'),
  box(5.5, 0.16, 8.3, 0, 2.82, -0.2, '#40474c'),
  box(5.5, 0.34, 0.1, 0, 2.74, 3.95, '#1f56a5'),
  box(0.1, 4.4, 0.1, 3.3, 2.2, 3.7, '#8b8f90'),
  box(1.1, 1.1, 0.14, 3.3, 4.7, 3.7, '#1f56a5'),
  ...[3.625, 3.775].flatMap((z) => [
    box(0.13, 0.72, 0.03, 3.0, 4.7, z, '#e6343a'),
    box(0.13, 0.72, 0.03, 3.6, 4.7, z, '#e6343a'),
    box(0.13, 0.5, 0.03, 3.16, 4.8, z, '#e6343a').translate(-3.16, -4.8, 0).rotateZ(0.42).translate(3.16, 4.8, 0),
    box(0.13, 0.5, 0.03, 3.44, 4.8, z, '#e6343a').translate(-3.44, -4.8, 0).rotateZ(-0.42).translate(3.44, 4.8, 0),
  ]),
];
// знак остановки: синий щиток с белым полем и автобусом
G.pole = (x = 0, z = 0) => [
  box(0.06, 2.9, 0.06, x, 1.45, z, '#8b8f90'),
  box(0.6, 0.86, 0.03, x, 2.6, z + 0.045, '#1650a8'),
  box(0.46, 0.5, 0.03, x, 2.68, z + 0.055, '#e9ecec'),
  box(0.3, 0.28, 0.03, x, 2.7, z + 0.065, '#15181a'),
  box(0.24, 0.1, 0.03, x, 2.74, z + 0.072, '#cfd6d8'),
  ...[-0.09, 0.09].map((q) => box(0.06, 0.05, 0.03, x + q, 2.54, z + 0.065, '#15181a')),
];
// «лежачий полицейский»: резиновые секции через одну, ширина 1 растягивается на всю дорогу
G.hump = () =>
  Array.from({ length: 12 }, (_, i) => {
    const x = (i + 0.5) / 12 - 0.5, c = i % 2 ? '#23241f' : '#c79a1e';
    return [box(1 / 12, 0.035, 0.9, x, 0.03, 0, c), box(1 / 12, 0.03, 0.5, x, 0.06, 0, c)];
  }).flat();

// то же после пуль и машин: стёкла высыпались, по краям торчат зубья
const tooth = (x, y, z, s, a) => box(s, s * 1.7, 0.012, 0, 0, 0, '#a9bcc1').rotateZ(a).translate(x, y, z),
  teeth = (x0, x1, y0, y1, z) =>
    Array.from({ length: Math.round((x1 - x0) * 4) }, (_, i) => {
      const x = x0 + ((i + 0.5) / Math.round((x1 - x0) * 4)) * (x1 - x0), q = (i * 7919) % 11;
      return q < 7 ? tooth(x, i % 2 ? y0 : y1, z, 0.1 + q * 0.022, q * 0.55) : null;
    }).filter(Boolean);
G.stopx = () => [
  ...G.stop().filter((_, i) => i < 2 || i > 4),
  ...teeth(-2.95, 2.95, 0.47, 2.33, -0.85),
];
// вход в метро: крыша на столбиках осталась, стёкла по бокам и сзади осыпались
G.metrox = () => [
  ...G.metro().filter((_, i) => i < METRO_GLASS || i > METRO_GLASS + 2),
  ...[-2.4, 2.4].flatMap((x) => teeth(-3.3, 3.8, 1.14, 2.6, 0).map((t) => t.rotateY(Math.PI / 2).translate(x, 0, 0))),
  ...teeth(-2.35, 2.35, 1.14, 2.6, -3.95),
];
G.shopx = () => [
  ...G.shop().filter((_, i) => i !== 1),
  box(5.6, 2.1, 0.04, 0, 1.38, 0.02, '#101315'),
  ...teeth(-2.7, 1.25, 0.42, 2.38, 0.13),
];

Object.assign(G, KIT, FARM);
// зимой по верху вывески висит гирлянда: лампочки ярче единицы, по этому шейдер их и узнаёт
G.shopw = () => [
  ...G.shop(),
  ...Array.from({ length: 23 }, (_, i) => {
    const u = i / 22,
      y = 3.24 - Math.abs(Math.sin(u * Math.PI * 4)) * 0.15,
      g = box(0.05, 0.07, 0.05, -2.75 + u * 5.5, y, 0.24, '#ffffff');
    const a = g.attributes.color, c = [[3, 0.12, 0.06], [3, 1.3, 0.1], [0.12, 2.4, 0.25], [0.15, 0.6, 3]][i % 4];
    for (let k = 0; k < a.count; k++) a.setXYZ(k, ...c);
    return g;
  }),
];
const COLD = { shop: 'shopw', terrace: 'terracew', bed: 'bedw', bed2: 'bed2w', tyres: 'tyresw', ...FARM_COLD }; // зимний вид

export function cityDetails(scene, lite) {
  const R = {
      open: lite ? 75 : 150,
      glazed: lite ? 75 : 150,
      porch: lite ? 80 : 130,
      seat: lite ? 80 : 130,
      slab: lite ? 80 : 130,
      urn: lite ? 60 : 90,
      sign: lite ? 80 : 130,
      signal: lite ? 95 : 190,
    },
    FAR = lite ? 110 : 190, // остановки и лежачие: их единицы, видно дальше
    KINDS = Object.keys(G),
    cells = new Map(),
    pools = {},
    shapes = {},
    HITS = new Set(['sign', 'pole', 'signal', 'stop', 'shop', 'metro']);
  const tick = { value: 0 }, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uWin = S.win;
    s.uniforms.uTick = tick;
    // красим только белые части, бетон и рамы остаются своими
    s.vertexShader = 'uniform float uTick; varying vec4 vRib; varying float vNy; varying vec3 vGr;\n' +
      s.vertexShader.replace(
        '#include <color_vertex>',
        `float wht = step(.97, min(color.r, min(color.g, color.b))); vNy = step(1.5, max(color.r, max(color.g, color.b))) * (1. + fract(position.x * 1.7)); vColor = wht > .5 ? instanceColor.rgb * .74 : color.rgb / max(1., vNy > 0. ? 4. : 1.);
      float lit = max(color.r, color.g); if (lit > 5.) { // лампа светофора: улицы поперёк друг друга горят по очереди
        float ph = fract(uTick / 26. + .5 * step(abs(instanceMatrix[2].x), abs(instanceMatrix[2].z)) + floor(dot(instanceMatrix[3].xz, vec2(.004, .007))) * .17);
        float on = color.r < 1. ? step(ph, .42) : color.g > 1. ? step(.42, ph) * step(ph, .5) + step(.95, ph) : step(.5, ph); vNy = on * 1.05; vColor = color.rgb / 8. * mix(.05, 1.6, on); }
      vRib = vec4(abs(normal.x) > .5 ? position.z : position.x * length(instanceMatrix[0].xyz), position.y, length(instanceMatrix[0].xyz), wht * step(abs(normal.y), .5) * (color.b < .99 ? 2. : 1.));
      vGr = vec3((abs(normal.y) > .5 ? position.xz : vRib.xy) + fract(instanceMatrix[3].xz * .37) * 9., vNy > 0. ? 0. : 1.);`,
      );
    s.fragmentShader = `uniform float uWin; varying vec4 vRib; varying float vNy; varying vec3 vGr;
float gH(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
float gN(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return mix(mix(gH(i), gH(i + vec2(1., 0.)), f.x), mix(gH(i + vec2(0., 1.)), gH(i + 1.), f.x), f.y); }
` + s.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nif (vRib.w > .5 && vRib.z > 1.6 && vRib.y > .2 && vRib.y < 1.12) { float q = vRib.x / .145, px = fwidth(q), rb = smoothstep(.36, .5 , abs(fract(q) - .5)); diffuseColor.rgb *= mix(mix(1.06, .66, rb), .96, smoothstep(.35, .8, px)) * mix(.8, 1., smoothstep(.26, .5, vRib.y)); }\nif (vRib.w > 1.5) { float q = vRib.x / .09, px = fwidth(q); diffuseColor.rgb *= mix(mix(1.08, .6, smoothstep(.2, .45, abs(fract(q) - .5))), .9, smoothstep(.35, .8, px)); }\n{ float px = fwidth(vGr.x) + fwidth(vGr.y); if (px < .12) diffuseColor.rgb *= 1. + vGr.z * (1. - smoothstep(.03, .12, px)) * ((gN(vGr.xy * 2.3) - .55) * .26 + (gN(vGr.xy * vec2(46., 38.)) - .5) * .2 * (1. - smoothstep(.004, .02, px))); }\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.76, .78, .81), uWin * smoothstep(.75, .95, normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz).y));',
      ).replace( // ночью стекло витрины светится изнутри: узнаём его по цвету
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1., .82, .55) * uNi * .5 * step(distance(vColor.rgb, vec3(0.0252, 0.0382, 0.0467)), .004) + step(.5, vNy) * vColor.rgb * (.5 + .7 * uNi);',
      );
  };
  for (const k in KIT) R[k] = k === 'goal' || k === 'board' ? FAR : Q.by(130, 90, 70, 50);
  for (const k of ['bed', 'bed2', 'tyres', 'bedw', 'bed2w', 'tyresw']) R[k] = Q.by(80, 60, 45, 35);
  for (const k in FARM) R[k] = FARM_NEAR.has(k) ? Q.by(80, 60, 45, 32) : Q.by(150, 110, 80, 55);
  const M = new THREE.Matrix4(), C = new THREE.Color();
  let count = 0, ax = 1e9, az = 1e9, cold = false;
  return {
    // y: пол этажа, nx nz: куда смотрит стена, w: ширина
    add(kind, x, y, z, nx, nz, w, color) {
      const k = Math.floor(x / CELL) * 1000 + Math.floor(z / CELL);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(KINDS.indexOf(kind), x, y, z, nx, nz, w, C.set(color).getHex());
      count++;
    },
    get count() {
      return count;
    },
    pools,
    // вещи рядом: e.F и e.q это место в списке, по нему turn меняет вид
    near(x, z, R, f) {
      for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) {
        for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) {
          const F = cells.get(i * 1000 + j) || [];
          for (let q = 0; q < F.length; q += 8) {
            const kind = KINDS[F[q]];
            if (!HITS.has(kind) || (F[q + 1] - x) ** 2 + (F[q + 3] - z) ** 2 > R * R) continue;
            f({ F, q, kind, at: [F[q + 1], F[q + 2], F[q + 3]], n: [F[q + 4], F[q + 5]] });
          }
        }
      }
    },
    // вообще всё рядом, и балконы, и подъезды: дом рухнул
    every(x, z, R, f) {
      for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) {
        for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) {
          const F = cells.get(i * 1000 + j) || [];
          for (let q = 0; q < F.length; q += 8) {
            if (F[q] >= 0 && (F[q + 1] - x) ** 2 + (F[q + 3] - z) ** 2 < R * R) f(F, q);
          }
        }
      }
    },
    redo() {
      ax = 1e9;
    },
    turn(e, kind) {
      e.F[e.q] = kind ? KINDS.indexOf(kind) : -1;
      ax = 1e9;
    },
    geo: (kind) => (shapes[kind] ||= indexed(merge(G[kind](lite)))),
    update(p) {
      tick.value = (performance.now() / 1000) % 26;
      const win = S.win.value > 0.5;
      if (Math.hypot(p.x - ax, p.z - az) < 12 && win === cold) return;
      cold = win;
      ax = p.x;
      az = p.z;
      const L = Object.fromEntries(KINDS.map((k) => [k, []])), r = Math.ceil(FAR / CELL);
      const i0 = Math.floor(p.x / CELL), j0 = Math.floor(p.z / CELL);
      for (let i = i0 - r; i <= i0 + r; i++) {
        for (let j = j0 - r; j <= j0 + r; j++) {
          const F = cells.get(i * 1000 + j) || [];
          for (let q = 0; q < F.length; q += 8) {
            const kind = KINDS[F[q]];
            if (!kind) continue;
            if ((F[q + 1] - p.x) ** 2 + (F[q + 3] - p.z) ** 2 < (R[kind] || FAR) ** 2) {
              L[win && COLD[kind] || kind].push(F.slice(q, q + 8));
            }
          }
        }
      }
      for (const kind in L) {
        const list = L[kind];
        let m = pools[kind];
        if (list.length && (!m || m.instanceMatrix.count < list.length)) {
          const g = m?.geometry || indexed(merge(G[kind](lite)));
          if (m) {
            scene.remove(m);
            m.dispose();
          }
          m = pools[kind] = new THREE.InstancedMesh(g, mat, Math.ceil(list.length * 1.4) + 20);
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          m.setColorAt(0, C);
          m.frustumCulled = false;
          m.castShadow = m.receiveShadow = Q.advanced && !Q.weak;
          scene.add(m);
        }
        if (!m) continue;
        list.forEach((q, i) => {
          const [, x, y, z, nx, nz, w, c] = q;
          M.set(nz * w, 0, nx, x, 0, 1, 0, y, -nx * w, 0, nz, z, 0, 0, 0, 1);
          m.setMatrixAt(i, M);
          m.setColorAt(i, C.setHex(c));
        });
        m.count = list.length;
        m.visible = list.length > 0;
        for (const a of [m.instanceMatrix, m.instanceColor]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, list.length * a.itemSize);
          a.needsUpdate = true;
        }
      }
    },
  };
}
