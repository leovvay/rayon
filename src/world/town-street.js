// Улица Новая в Хойниках, дом за домом: крыши, сараи, огороды и деревья стоят там же, где на виде сверху.
// Здесь только данные и расчёт места на улице. Рисует town-landmarks.js, землю и посадки берёт city.js.
import { PLACE, PLACES } from './area.js';
import { inside } from './collision.js';

const area = (P) => P.reduce((s, p, i) => s + p[0] * P[(i + 1) % P.length][1] - P[(i + 1) % P.length][0] * p[1], 0) / 2;
// прямоугольник вокруг дома вдоль его длинной стены: центр, направление, половины сторон
export function frameOf(P) {
  let b = null;
  P.forEach((p, i) => {
    const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!b || l > b.l) b = { l, u: [(q[0] - p[0]) / (l || 1), (q[1] - p[1]) / (l || 1)] };
  });
  let [ux, uz] = b.u;
  const A = P.map((p) => p[0] * ux + p[1] * uz), B = P.map((p) => -p[0] * uz + p[1] * ux);
  const a0 = Math.min(...A), a1 = Math.max(...A), b0 = Math.min(...B), b1 = Math.max(...B);
  let hu = (a1 - a0) / 2, hv = (b1 - b0) / 2;
  const cu = (a0 + a1) / 2, cv = (b0 + b1) / 2, c = [cu * ux - cv * uz, cu * uz + cv * ux];
  if (hv > hu) [hu, hv, ux, uz] = [hv, hu, -uz, ux];
  return { c, u: [ux, uz], hu, hv, fill: Math.abs(area(P)) / (4 * hu * hv || 1) };
}

const HERE = (PLACES[PLACE].of || PLACE) === 'hoiniki';
const AXIS = [
  [7533.8, -1590.8],
  [7560.9, -1636.6],
  [7639.6, -1750.2],
  [7695.3, -1833.5],
  [7719.4, -1864.8],
  [7728, -1867.5],
  [7743.3, -1859.8],
  [7809.4, -1814],
  [7807.9, -1808.4],
  [7779.4, -1779.8],
];
// песчаные дороги: сама улица и два проезда, которые от неё отходят
const START = [[7533.8, -1590.8], [7743.3, -1859.8], [7809.4, -1814]];
export const sandy = (q) =>
  HERE && q.c === 2 && START.some((a) => Math.hypot(a[0] - q.p[0][0], a[1] - q.p[0][1]) < 0.3) && q.p[1][0] > a0(q);
const a0 = (q) => q.p[0][0] - 1;

const LEN = [0];
for (let i = 1; i < AXIS.length; i++) {
  LEN.push(LEN[i - 1] + Math.hypot(AXIS[i][0] - AXIS[i - 1][0], AXIS[i][1] - AXIS[i - 1][1]));
}
// s метров от начала улицы, o метров вбок (плюс это восточная сторона)
export function spotAt(s, o) {
  let i = 1;
  while (i < AXIS.length - 1 && LEN[i] < s) i++;
  const a = AXIS[i - 1], b = AXIS[i], l = LEN[i] - LEN[i - 1], t = (s - LEN[i - 1]) / l;
  const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
  return { x: a[0] + (b[0] - a[0]) * t - uz * o, z: a[1] + (b[1] - a[1]) * t + ux * o, ux, uz };
}
export function onStreet(x, z) {
  let r = null;
  for (let i = 1; i < AXIS.length; i++) {
    const a = AXIS[i - 1], b = AXIS[i], l = LEN[i] - LEN[i - 1], ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    const t = Math.max(0, Math.min(l, (x - a[0]) * ux + (z - a[1]) * uz));
    const d = Math.hypot(a[0] + ux * t - x, a[1] + uz * t - z);
    if (!r || d < r.d) r = { d, s: LEN[i - 1] + t, side: (x - a[0]) * -uz + (z - a[1]) * ux > 0 ? 1 : -1 };
  }
  return r;
}

// Дома от конца улицы к началу: [x, z, крыша, лист, стены, фактура, окна, фронтон, забор, краска забора, остальное]
// листы: sheet шифер, seam железо; забор: plank доска, picket штакетник, iron профлист, mesh сетка
const SLATE = '#a5a294', PALE = '#c3beab', GREY = '#8b8c88', OLD = '#77756d', RUST = '#8f4a38', PINK = '#a8604f';
export const HOUSES = HERE
  ? [
    [7808.4, -1793.3, '#7c7d7a', 'sheet', '#d8cdb4', 'brick', 'village2', '#8a7a62', 'iron', '#5c6a62', {
      hip: 1,
      door: -7.4,
      drive: -10.4,
    }],
    [7791.5, -1779.7, '#97998a', 'sheet', '#6f8f79', 'plank', 'village', '#5f7d69', 'plank', '#6a5f4e', { shut: 1 }],
    [7790.5, -1811, '#9a8b77', 'sheet', '#a87b45', 'plank', 'village2', '#8a6236', 'picket', '#8f8672'],
    [7771.1, -1790.3, SLATE, 'sheet', '#c7b17a', 'plank', 'village', '#7d8a92', 'plank', '#75695a'],
    [7754.9, -1768.6, null, null, null, null, null, null, 'plank', '#6d6252', { shut: 1 }],
    [7724.4, -1850.8, GREY, 'sheet', '#cfc8b8', 'brick', 'village2', '#8c8474', 'plank', '#5d5447'],
    [7691.4, -1856.7, '#b5a894', 'sheet', '#7f9cb0', 'plank', 'village', '#6a879b', 'picket', '#7f8f7c'],
    [7708.2, -1827, PALE, 'sheet', '#d9cfb8', 'brick', 'village2', '#93836a', 'plank', '#6b604f'],
    [7680.4, -1838.1, SLATE, 'sheet', '#557f62', 'plank', 'village', '#476d53', 'plank', '#4f6b58'],
    [7697.4, -1810, '#a79c8b', 'sheet', '#b89455', 'plank', 'village', '#9a7a42', 'picket', '#93805f'],
    [7667.3, -1819.1, '#aeb0ab', 'seam', '#e0d8c6', 'brick', 'village2', '#a39a86', 'iron', '#6d3b30'],
    [7682.7, -1784.2, PALE, 'sheet', '#8a5c3b', 'plank', 'village', '#74492d', 'plank', '#6a5c49'],
    [7657, -1801.7, '#d3cfc0', 'sheet', '#cdbf9c', 'brick', 'village', '#7f8d95', 'plank', '#77705f'],
    [7644.1, -1781.1, OLD, 'sheet', '#6f6a60', 'plank', 'village', '#5f594f', 'plank', '#57503f', { left: 1 }],
    [7677.1, -1755.8, PINK, 'seam', '#d6c49f', 'brick', 'village2', '#8d6a4a', 'mesh', '#7d8380'],
    [7630.2, -1760, '#b9b19c', 'sheet', '#6a8ea8', 'plank', 'village', '#557890', 'picket', '#6a8ea8'],
    [7653.1, -1744.5, '#a37e6b', 'sheet', '#c9a65a', 'plank', 'village', '#a58344', 'plank', '#71624c'],
    [7642.1, -1731.5, PALE, 'sheet', '#dfd8c8', 'brick', 'village2', '#8f887a', 'iron', '#3f5f4c'],
    [7618.5, -1745.1, SLATE, 'sheet', '#7d4f38', 'plank', 'village', '#683f2c', 'plank', '#665a48'],
    [7631.4, -1714.8, '#b3ad98', 'sheet', '#5f8a78', 'plank', 'village', '#4d7464', 'picket', '#5f8a78'],
    [7607.1, -1727.7, '#b2a899', 'sheet', '#cbb88d', 'plank', 'village', '#a5936b', 'mesh', '#7d8380'],
    [7621.1, -1697.3, '#aaa28f', 'sheet', '#d4c8b0', 'brick', 'village2', '#8b7d66', 'plank', '#6f6757'],
    [7593.4, -1711.6, '#dcdcd6', 'seam', '#e6e1d4', 'brick', 'village2', '#c9c5b8', 'iron', '#7b7f7e', { barn: 1 }],
    [7609.7, -1683, '#96826f', 'sheet', '#93703f', 'plank', 'village', '#7a5b31', 'plank', '#6d5f4b'],
    [7581.9, -1695, GREY, 'sheet', '#a9b7bd', 'plank', 'village', '#8b9ba2', 'picket', '#a9b0ac'],
    // дом известен по объявлению: зелёная доска, низ тёмно-красный, синие наличники, ярко-синий фронтон
    [7597.9, -1666.3, '#8a4a3c', 'seam', '#6f9a74', 'plank', 'village', '#2f6fb0', 'plank', '#8fae8a', { band: 1 }],
    [7564, -1671.7, '#7d6152', 'sheet', '#ded3bb', 'brick', 'village2', '#8a6a52', 'plank', '#685c49'],
    [7585.6, -1647.8, '#d9d6c9', 'sheet', '#c4ad72', 'plank', 'village', '#7f98a6', 'picket', '#b4a06c'],
    [7549.9, -1653.9, '#a6a48f', 'sheet', '#6d8a92', 'plank', 'village', '#587580', 'mesh', '#7d8380'],
  ]
  : [];
// сараи, гаражи, навесы: [x, z, вдоль улицы, вглубь, высота, стены, крыша, вид]
export const SHEDS = HERE
  ? [
    [7681, -1865.5, 5, 11, 2.7, '#6b5f4f', '#7d6857', 'gable'],
    [7671.6, -1846.6, 7.5, 4.6, 2.4, '#8b8576', '#d5d6d2', 'gable'],
    [7746.4, -1845.6, 4.8, 7.6, 2.5, '#5b5246', '#4f5250', 'gable'],
    [7736.4, -1849.6, 4.4, 3.6, 2.2, '#b9ad92', '#a19d90', 'lean'],
    [7724.6, -1816.8, 4.6, 5.4, 2.4, '#7a6e5b', '#a8a496', 'lean'],
    [7717.4, -1801.4, 4.6, 8, 2.6, '#5e564a', '#575a59', 'gable'],
    [7707.8, -1798.6, 4, 4.4, 2.1, '#857a66', '#9d998c', 'lean'],
    [7698.2, -1790.4, 7.4, 3.6, 2.4, '#5a5145', '#5b5d5b', 'lean'],
    [7664.4, -1830.2, 3.6, 4.4, 2.1, '#8a7f6a', '#8d8b83', 'lean'],
    [7665.2, -1757.6, 3.6, 4, 2.2, '#c3b795', '#9b978a', 'lean'],
    [7676.2, -1742.4, 4, 9.4, 2.2, '#6e6555', '#6f716d', 'lean'],
    [7600.6, -1734, 4.4, 5.8, 2.4, '#6f6250', RUST, 'gable'],
    [7644, -1711.4, 3.8, 6.4, 2.4, '#5d5548', '#565957', 'lean'],
    [7633.8, -1703.4, 2.6, 5.6, 2.2, '#c8c2b4', '#b8402f', 'canopy'],
    [7636.6, -1687.4, 4.6, 6, 2.4, '#75695a', '#8f8f89', 'gable'],
    [7571.4, -1703.6, 4.4, 5.4, 2.3, '#8d6a4c', RUST, 'gable'],
    [7581.4, -1680.6, 4.2, 7, 2.6, '#c9b79a', PINK, 'garage'],
    [7555.4, -1677.6, 6.6, 4.4, 2.5, '#a39a84', '#b1a78f', 'gable'],
    [7544.6, -1662.8, 5, 6.4, 2.6, '#645b4d', '#b9b8b0', 'gable'],
    [7635, -1671.6, 4.4, 6, 2.4, '#857a67', '#8c8c86', 'lean'],
    [7621.4, -1651.6, 6, 6.6, 2.6, '#cdbb8c', '#a3503f', 'gable'],
    [7587.6, -1658.6, 3.6, 5.4, 2.5, '#cfc6b2', '#b5583f', 'garage'],
    [7603.6, -1640.4, 4, 5.6, 2.3, '#6a6050', '#8b8d8a', 'lean'],
    [7821.6, -1812.8, 5, 4.6, 2.3, '#8a7e69', '#77756e', 'lean'],
    [7802.4, -1771.6, 7.4, 3.8, 2.3, '#7d7260', '#85847d', 'lean'],
    [7738, -1771.6, 6, 4, 2.4, '#75695a', '#8f8d85', 'lean'],
  ].map(([x, z, w, d, h, wall, roof, kind]) => {
    const o = onStreet(x, z), { ux, uz } = spotAt(o.s, 0);
    return { x, z, w, d, h, wall, roof, kind, ux, uz, side: o.side };
  })
  : [];
// вспаханные огороды по спутнику
export const SOIL = HERE
  ? [
    [[7717, -1840], [7727, -1842.5], [7744, -1837.5], [7749.5, -1832], [7739.4, -1817.5], [7730, -1821.5], [
      7719,
      -1829,
    ]],
    [[7756.7, -1837.8], [7775, -1827.5], [7757, -1811.6], [7746, -1815.5]],
    [[7727, -1810], [7750.5, -1808.6], [7733, -1781.5], [7722, -1784.5], [7722.5, -1797]],
    [[7703, -1787], [7727, -1777], [7715, -1754.5], [7691, -1764]],
    [[7651, -1848.8], [7668, -1841], [7663, -1834], [7648, -1839.4]],
    [[7628, -1809], [7641, -1806.4], [7646.5, -1798.5], [7635, -1791], [7624.5, -1800.6]],
    [[7601, -1773], [7609, -1777], [7622.5, -1768.4], [7616, -1756.4], [7601, -1766]],
    [[7663, -1722], [7678, -1732.5], [7706, -1717.5], [7685, -1689.8], [7662, -1709.5]],
    [[7612, -1636], [7620.5, -1636.4], [7627.6, -1624], [7616.4, -1618]],
    [[7629, -1654], [7644, -1643], [7639, -1636], [7616, -1645.4]],
    [[7559, -1721], [7568, -1732], [7577.4, -1722.6], [7570.8, -1712]],
  ]
  : [];
// деревья: роща у поворота, заросший участок, старые у калиток, сад рядами
export const WOODS = HERE
  ? [
    ...[[7698.8, -1895.7, 1.1], [7708, -1897, 1], [7703, -1885, 1.15], [7716.7, -1886, 1.05], [7723.6, -1891.6, 1], [
      7694,
      -1887,
      0.9,
    ]].map(([x, z, k], i) => [x, z, i % 3 ? 'maple' : 'linden', k]),
    ...[
      [7737, -1888],
      [7738, -1877.4],
      [7745, -1873],
      [7752.6, -1878],
      [7757.4, -1866.5],
      [7748, -1883],
      [7656, -1893],
      [7665.7, -1890],
      [7672, -1880],
      [7663, -1877],
      [7677, -1886],
    ].map(([x, z], i) => [x, z, i % 2 ? 'birch' : 'maple', 0.8 + (i % 4) * 0.08]),
    ...[
      [7616, -1804.7],
      [7610, -1797],
      [7618.8, -1791],
      [7629.8, -1784],
      [7622, -1779.5],
      [7633, -1793.5],
      [7631, -1775.5],
      [7652.5, -1788.6],
      [7655.4, -1784.4],
      [7643.6, -1768.8],
      [7638.6, -1771],
      [7641, -1791.6],
    ].map(([x, z], i) => [x, z, i % 3 ? 'maple' : 'birch', 0.72 + (i % 5) * 0.07]),
    ...[
      [7675.4, -1773],
      [7667, -1764.6],
      [7683.6, -1772],
      [7700, -1702.7],
      [7704, -1709.6],
      [7707, -1731.6],
      [7610, -1692.4],
      [7552, -1624.7],
      [7687.6, -1803.6],
      [7699.4, -1867],
    ].map(([x, z], i) => [x, z, i === 6 ? 'spruce' : i % 2 ? 'linden' : 'maple', 0.75 + (i % 3) * 0.1]),
    ...Array.from({ length: 20 }, (_, i) => {
      const a = (i % 5) * 4.6 - 9, b = ((i / 5) | 0) * 4.8 - 7;
      return [7538.5 + a * 0.564 - b * 0.826, -1677 - a * 0.826 - b * 0.564, 'apple', 0.75 + ((i * 7) % 5) * 0.07];
    }),
  ]
  : [];

// ── участки: у каждого дома свой кусок улицы, калитка и ворота с той стороны, где крыльцо ──
export const FRONT = 6; // забор от середины улицы, м
export const YARDS = [];
if (HERE) {
  const L = HOUSES.map((q) => ({ q, x: q[0], z: q[1], ...onStreet(q[0], q[1]) })).sort((a, b) => a.s - b.s);
  for (const side of [-1, 1]) {
    const S = L.filter((h) => h.side === side);
    S.forEach((h, i) => {
      const a = S[i - 1], b = S[i + 1];
      h.s0 = Math.max(h.s - 13, a ? (a.s + h.s) / 2 : -1e9);
      h.s1 = Math.min(h.s + 13, b ? (b.s + h.s) / 2 : LEN.at(-1));
      const w = 4.2, up = h.s1 - h.s > h.s - h.s0 ? 1 : -1, end = up > 0 ? h.s1 : h.s0; // двор там, где шире
      const room = Math.abs(end - h.s),
        door = Math.max(1, Math.min(w + 1.1, room - 5)),
        drive = Math.min(door + 2.6, room - 2);
      h.up = up;
      const o = h.q[10] || {};
      h.shut = !!o.shut; // стоит у самой дороги или за чужим двором: своих ворот на улицу нет
      h.door = h.s + (o.door ?? up * door);
      h.drive = h.s + (o.drive ?? up * drive);
      YARDS.push(h);
    });
  }
}
// подъезд к воротам и тропинка к крыльцу: обычные грунтовые дорожки
export const LANES = YARDS.filter((h) => !h.shut).flatMap((h) => {
  const at = (s, o) => {
    const p = spotAt(s, o * h.side);
    return [p.x, p.z];
  };
  return [
    { c: 4, w: 2.5, ln: 0, p: [at(h.drive, 3), at(h.drive, Math.min(h.d + 3, 18))] },
    { c: 4, w: 1.1, ln: 0, p: [at(h.door, 3.4), at(h.door, Math.max(8, h.d - 1))] },
  ];
});
const rect = (q, x, z, m) => {
  const dx = x - q.x, dz = z - q.z;
  return Math.abs(dx * q.ux + dz * q.uz) < q.w / 2 + m && Math.abs(dx * -q.uz + dz * q.ux) < q.d / 2 + m;
};
export const inShed = (x, z, m = 0.5) => SHEDS.some((q) => rect(q, x, z, m));
// занято сараем или пашней: сюда ничего не ставим само по себе
export const usedUp = (x, z) =>
  HERE && x > 7520 && x < 7840 && z < -1590 && z > -1900 && (inShed(x, z) || SOIL.some((P) => inside(x, z, P)));
// вдоль улицы сами по себе деревья не растут: они перечислены выше
export const planted = (x, z) => HERE && x > 7490 && x < 7850 && z < -1600 && z > -1905 && onStreet(x, z).d < 46;
// ряды картошки на пашне, часть земли остаётся голой
export const ROWS = SOIL.flatMap((P, n) => {
  const out = [], c = [P.reduce((a, p) => a + p[0], 0) / P.length, P.reduce((a, p) => a + p[1], 0) / P.length];
  const u = [0.564, -0.826], v = [0.826, 0.564];
  for (let i = -4; i <= 4; i++) {
    for (let j = -2; j <= 2; j++) {
      const at = (a, b) => [c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b], a = i * 4.6, b = j * 8.4;
      if (((i * 5 + j * 3 + n * 7) % 9 + 9) % 9 > 4) continue;
      if ([[-2.4, -4.2], [2.4, -4.2], [2.4, 4.2], [-2.4, 4.2]].some(([e, f]) => !inside(...at(a + e, b + f), P))) {
        continue;
      }
      out.push([(i + n) % 4 ? 'potato' : 'greens', ...at(a, b), ...v]);
    }
  }
  return out;
});
