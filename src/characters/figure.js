import * as THREE from 'three';
import { Q } from '../core/quality.js';
import { drain, slow } from '../core/bits.js';
import { LOW, watch } from '../render/paging.js';
import { canvas, clamp, lerp, loft, merge, paint, rng, smooth, tileNoise } from '../core/utils.js';
import { FACES, gearOf, headGeometry, personMaterial, REG, UV } from './residents.js';
import {
  armT,
  bareArm,
  bareW,
  boot,
  cloth,
  ell,
  fist,
  hand,
  HIP,
  jacketW,
  legT,
  pants,
  pantsTex,
  pantsW,
  ridge,
  seg,
  SH,
  sheet,
  sheetOf,
  skinOf,
  skinSteps,
  smin,
  sneaker,
  sneakerPart,
  tab,
  TH,
  TL,
  weigh,
} from './body.js';
import { restFist } from './grip.js';

// Тела прохожих: те же лепка и мягкие суставы, что у героя, но грубее сетка и свои фигуры, крой и ткань
const memo = (f, m = new Map()) => (...a) => {
  const k = a.join();
  if (!m.has(k)) m.set(k, f(...a));
  return m.get(k);
};
const LITE = Q.lite,
  V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const S1 = Math.sin(TH), C1 = Math.cos(TH), S2 = Math.sin(TL), C2 = Math.cos(TL), Hq = LITE ? 0.024 : 0.0165;

// ── верх: y, полуширина, полуглубина, сдвиг вперёд ──
const BODY = [
  [0.5, 0.225, 0.188, 0.004],
  [0.64, 0.222, 0.178, 0.004],
  [0.78, 0.206, 0.16, 0.002],
  [0.9, 0.203, 0.156, 0.003],
  [1.02, 0.198, 0.15, 0.004],
  [1.16, 0.2, 0.148, 0.002],
  [1.27, 0.203, 0.146, 0],
  [1.35, 0.188, 0.13, -0.006],
  [1.41, 0.15, 0.108, -0.014],
  [1.45, 0.106, 0.094, -0.018],
  [1.49, 0.08, 0.086, -0.018],
];
const FEM = [
  [0.5, 1.08, 1.02],
  [0.72, 1.02, 0.99],
  [0.88, 0.98, 0.98],
  [0.98, 0.9, 0.92],
  [1.08, 0.77, 0.8],
  [1.16, 0.79, 0.8],
  [1.27, 0.87, 0.86],
  [1.36, 0.93, 0.9],
  [1.45, 0.92, 0.92],
];
const SHORT = [[0, 0.063], [0.06, 0.069], [0.14, 0.072], [0.25, 0.078]],
  LONG = [[0, 0.064], [0.08, 0.067], [0.2, 0.058], [0.3, 0.054], [0.42, 0.05], [0.53, 0.042], [0.56, 0.041]],
  COAT = [[0, 0.069], [0.07, 0.076], [0.2, 0.071], [0.3, 0.067], [0.42, 0.063], [0.55, 0.058]];
const HEMS = { tee: 0.83, coat: 0.79, half: 0.6, dress: 0.5 };
function garment(kind, sleeve, neck, fem, belly, puff) {
  const hem = HEMS[kind],
    out = kind === 'coat' || kind === 'half' ? 0.011 : 0,
    A = { s: SHORT, l: LONG, c: COAT }[sleeve],
    end = sleeve === 's' ? 0.245 : 0.55,
    loose = sleeve === 'c' ? 1.25 : 1;
  const trunk = (x, y, z, fold) => {
    let a = tab(BODY, y, 1) + out, b = tab(BODY, y, 2) + out, c = tab(BODY, y, 3);
    if (fem) {
      const k = kind === 'coat' && puff ? 0.45 : 1;
      a *= 1 + (tab(FEM, y, 1) - 1) * k;
      b *= 1 + (tab(FEM, y, 2) - 1) * k;
    }
    if (belly) {
      const g = Math.exp(-(((y - 1.02) / 0.13) ** 2));
      b += 0.034 * g;
      c += 0.03 * g;
      a += 0.016 * g;
    }
    let d = ell(x, z - c, a, b);
    if (d > 0.09) return d;
    if (fem) d = smin(d, Math.hypot((Math.abs(x) - 0.07) * 0.95, y - 1.235, z - 0.074 - out) - 0.063 - out * 0.4, 0.05);
    if (!fold) return d;
    const w = smooth(1.42, 1.3, y), sk = smooth(0.86, 0.7, y);
    d -= w * 0.0052 *
        (ridge(x * 6 + 3, y * 9 + Math.abs(x) * 6, z * 6 + 9) + 0.6 * ridge(x * 13 + 7, y * 16 - x * 7, z * 12)) +
      0.0045 * Math.exp(-(((y - hem - 0.07) / 0.05) ** 2)) * ridge(x * 7, y * 26, z * 7 + 3);
    if (kind === 'dress') {
      d -= sk * 0.009 * Math.sin(Math.atan2(x, z) * 11 + Math.sin(y * 9)) +
        sk * 0.003 * Math.sin(Math.atan2(x, z) * 23);
    }
    if (puff) d -= w * 0.013 * (Math.sqrt(Math.abs(Math.sin((y - hem) * Math.PI * 10))) - 0.45);
    return d;
  };
  return (X, y, z) => {
    const x = Math.abs(X);
    let d = Math.max(trunk(X, y, z, true), hem - y, y - 1.462);
    if (y > 1.33) {
      d = smin(
        d,
        seg(x, y, z, [0.05, 1.447, -0.02], [0.173, 1.391, -0.012], 0.041 + out * 0.4, 0.05 + out * 0.4),
        0.05,
      );
    }
    const t = armT(x, y), u = (x - SH[0]) * C1 + (y - SH[1]) * S1, v = z - SH[2];
    let s = t < 0 ? Math.hypot(t, u, v) - A[0][1] : Math.hypot(u, v * 0.95) - tab(A, t);
    if (s < 0.07 && t > 0) {
      const q = Math.atan2(v, u),
        f = (0.0042 + 0.0065 * Math.exp(-(((t - 0.31) / 0.07) ** 2)) +
          (sleeve === 's' ? 0 : 0.004 * Math.exp(-(((t - 0.5) / 0.05) ** 2)))) * loose;
      s -= smooth(0.03, 0.12, t) * f * ridge(t * 22 + Math.sin(q) * 1.1, Math.cos(q) * 1.5 + 5, Math.sin(q) * 1.5 + 5);
      if (puff) s -= smooth(0.02, 0.1, t) * 0.01 * (Math.sqrt(Math.abs(Math.sin(t * Math.PI * 10.5))) - 0.45);
    }
    s = Math.max(s, t - end);
    d = smin(d, s, 0.032);
    if (y > 1.38) {
      const a = Math.atan2(X, z + 0.012), co = Math.cos(a), R = ell(X, z + 0.014, 0.088, 0.092);
      d = smin(
        d,
        neck === 'stand'
          ? Math.hypot(Math.max(Math.abs(y - 1.468 + 0.012 * co) - 0.032, 0), R) - 0.0125
          : neck === 'lapel'
          ? Math.hypot(Math.max(Math.abs(y - 1.452 + 0.03 * co) - 0.022, 0), ell(X, z + 0.014, 0.1, 0.1)) - 0.013
          : Math.hypot(Math.max(Math.abs(y - 1.452 + 0.016 * co) - 0.008, 0), ell(X, z + 0.014, 0.08, 0.084)) - 0.011,
        0.012,
      );
      if (neck !== 'crew') d = Math.max(d, Math.min(0.068 - Math.hypot(x, (z + 0.01) * 0.95), y - 1.44));
    }
    return d;
  };
}
const topGeo = slow(function* (kind, sleeve, neck, fem, belly, puff, sit) {
  const f = garment(kind, sleeve, neck, fem, belly, puff),
    long = kind === 'dress' || kind === 'half',
    w0 = jacketW(false, true);
  const wt = (X, y, z) => {
    const L = w0(X, y, z), arm = L[0][1] + L[1][1], b = 1 - arm;
    if (!long && !sit) return L;
    const l = (sit ? smooth(0.96, 0.8, y) : smooth(0.9, 0.6, y) * 0.66) * b,
      k = smooth(-0.07, 0.07, X),
      r = smooth(0.98, 0.84, y) * 0.55 * (b - l);
    return [L[0], L[1], [0, r], [6, l * (1 - k)], [7, l * k], [1, b - l - r]];
  };
  return weigh(
    yield* skinSteps(f, [-0.66, HEMS[kind] - 0.045, -0.25], [0.66, 1.56, 0.25], Hq, {
      ao: {
        r: [[0.02, 0.28], [0.05, 0.3]],
        f: (x, y, z) => Math.min(f(x, y, z), y < 0.95 && !long ? pants(x, y, z, false) : 1),
      },
    }),
    wt,
  );
}, 'top');
// ── низ: штаны или голые ноги под платьем ──
const SHIN = [[0, 0.086], [0.2, 0.078], [0.4, 0.056], [0.47, 0.054], [0.58, 0.056], [0.7, 0.046], [0.82, 0.036], [
  0.91,
  0.037,
]];
const bareLeg = (X, y, z) => {
  const x = Math.abs(X), t = legT(x, y), u = (x - HIP[0]) * C2 + (y - HIP[1]) * S2;
  return Math.max(
    Math.hypot(u, z + 0.012 * Math.exp(-(((t - 0.6) / 0.12) ** 2)) - 0.004) - tab(SHIN, t),
    t - 0.93,
    0.29 - t, // выше нога всё равно под одеждой, а на ходу вылезала сквозь платье
  );
};
// юбка до колена: чуть расклешена, складки
const skirt = (X, y, z) => {
  const k = smooth(1.02, 0.56, y), a = Math.atan2(X, z);
  const d = ell(X, z - 0.004, lerp(0.158, 0.232, k), lerp(0.125, 0.198, k)) -
    0.008 * k * Math.sin(a * 9 + Math.sin(y * 8));
  return Math.max(
    d,
    0.555 - y,
    y - 1.03,
    -(ell(X, z, lerp(0.14, 0.21, k), lerp(0.1, 0.178, k)) + 0) - (y > 0.6 ? 1 : 0),
  );
};
const skirtW = (X, y) => {
  const l = smooth(0.92, 0.6, y) * 0.62, k = smooth(-0.09, 0.09, X), b = 1 - l;
  return [[0, b], [6, l * (1 - k)], [7, l * k]];
};
// bare: 0 штаны, 1 голые ноги, 2 шорты, 3 юбка, 4 узкие штаны
const legGeo = slow(function* (bare) {
  const long = (x, y, z) =>
      pants(x, y, z, false) + 0.028 * smooth(0.79, 0.88, y) +
      (bare === 4 ? 0.021 * smooth(0.62, 0.3, y) : 0.011 * smooth(0.5, 0.16, y)),
    f = bare === 1
      ? bareLeg
      : bare === 3
      ? skirt
      : bare === 2
      ? (x, y, z) => Math.max(long(x, y, z) - 0.007 * smooth(0.7, 0.52, y), 0.5 - y)
      : long;
  if (bare === 3) {
    return weigh(
      yield* skinSteps(f, [-0.27, 0.52, -0.24], [0.27, 1.06, 0.24], Hq, {
        ao: { r: [[0.02, 0.28], [0.05, 0.3]], f },
        col: null,
      }),
      skirtW,
    );
  }
  return weigh(
    yield* skinSteps(f, [-0.31, 0.0, -0.18], [0.31, 1.06, 0.18], bare === 1 ? Hq * 0.8 : Hq, {
      ao: { r: [[0.02, 0.28], [0.05, 0.3]], f },
      col: bare === 1 ? flesh : null,
    }),
    pantsW,
  );
}, 'leg');
const flesh = () => [0.62, 0.36, 0.28];
const armG = slow(function* () {
  return weigh(
    yield* skinSteps(bareArm, [-0.56, 0.86, -0.075], [0.56, 1.4, 0.065], LITE ? 0.015 : 0.0115, { col: flesh }),
    bareW,
  );
}, 'arm');
const handG = memo((s, shut) =>
  skinOf(
    shut ? fist(s) : hand(s),
    shut ? [-0.06, -0.075, -0.075] : [-0.055, -0.475, -0.055],
    shut ? [0.06, 0.12, 0.045] : [0.055, -0.215, 0.078],
    LITE ? 0.0085 : 0.0062,
    { ao: { r: [[0.006, 0.35], [0.018, 0.3]], f: shut ? fist(s) : hand(s) }, col: flesh },
  )
);
const shoeG = slow(function* (low, hex, tint) {
  const f = low ? sneaker : boot,
    mono = tint === 1,
    sock = [[0.6, 0.6, 0.58], [0.1, 0.075, 0.06], [0.62, 0.36, 0.27], [0.012, 0.011, 0.013]][tint || 0],
    c = new THREE.Color(hex),
    w = mono ? new THREE.Color('#15110e') : new THREE.Color(c.r + c.g + c.b > 1.2 ? '#efede6' : '#d2cfc6');
  return yield* skinSteps(f, [-0.075, -0.52, -0.11], [0.075, -0.25, 0.225], LITE ? 0.011 : 0.0075, {
    ao: { r: [[0.012, 0.3], [0.03, 0.2]], f },
    col: low
      ? (...q) => {
        const [a, b, d] = sneakerPart(...q);
        return [0, 1, 2].map((i) => c.toArray()[i] * a + w.toArray()[i] * b + sock[i] * d);
      }
      : (x, y) => (y < -0.467 ? [0.012, 0.012, 0.011] : [c.r, c.g, c.b]),
  });
}, 'shoe');
const tone = memo((hex) => {
  const a = new THREE.Color(hex), b = new THREE.Color('#cfa38c');
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: a.setRGB(a.r / b.r, a.g / b.g, a.b / b.b),
    roughness: 0.6,
    envMapIntensity: 0.9,
  });
});
const plain = memo((hex, rough) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, color: hex, roughness: rough })
  ),
  shoeM = memo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
const legMat = memo((hex, denim) =>
  cloth(
    pantsTex(true, LITE),
    [0.62, 1.1, 1.1],
    new THREE.Color(hex).multiplyScalar(denim ? 1.75 : 1.45),
    [0, 0, 0],
    denim ? 0.95 : 0.88,
  )
);
legMat.steps = function* (hex, denim) {
  yield* pantsTex.steps(true, LITE);
  return legMat(hex, denim);
};

// ── ткань верха: рисуем в метрах, перед и спина ──
const arm = (t, u) => [SH[0] + t * S1 + u * C1, SH[1] - t * C1 + u * S1],
  rgb = (c, a = 1) => {
    const q = new THREE.Color(c).convertLinearToSRGB();
    return `rgba(${Math.round(q.r * 255)},${Math.round(q.g * 255)},${Math.round(q.b * 255)},${a})`;
  };
let NC = null;
const grain = () => {
  if (NC) return NC;
  // зерном рисуют по листам одежды, а те читаются обратно: значит, и оно на процессоре
  const n = tileNoise(256, 5, 5, 6161, 0.58), [c, g] = canvas(256, 256, true), im = g.createImageData(256, 256);
  for (let i = 0; i < 65536; i++) {
    const v = 128 + (n[i] - 0.5) * 210;
    im.data.set([v, v, v, 255], i * 4);
  }
  g.putImageData(im, 0, 0);
  return (NC = c);
};
// рисунки на груди: свои, похожие по пятну и цвету
const prints = {
  gold(a, r) { // большой тёмно-золотой принт на чёрной майке
    for (let i = 0; i < 260; i++) {
      const t = r() * 6.28, R = Math.sqrt(r()), x = Math.cos(t) * R * 0.105, y = 1.2 + Math.sin(t) * R * 0.14;
      a.fillStyle = r.pick([
        'rgba(190,138,58,.75)',
        'rgba(226,186,104,.7)',
        'rgba(120,70,30,.7)',
        'rgba(150,56,34,.55)',
        'rgba(20,14,10,.6)',
      ]);
      a.beginPath();
      a.ellipse(x, y, r.range(0.004, 0.02), r.range(0.003, 0.012), r() * 3, 0, 7);
      a.fill();
    }
    a.strokeStyle = 'rgba(232,200,128,.85)';
    a.lineWidth = 0.004;
    for (const [x, R] of [[-0.035, 0.034], [0.042, 0.04]]) {
      a.beginPath();
      a.arc(x, 1.225, R, 0, 7);
      a.stroke();
    }
  },
  sketch(a, r, rect, line) { // серый рисунок штрихами слева на груди
    for (let i = 0; i < 46; i++) {
      const x = 0.075 + r.range(-0.05, 0.05), y = 1.24 + r.range(-0.045, 0.045);
      line(
        a,
        [[x, y], [x + r.range(-0.03, 0.03), y + r.range(-0.022, 0.022)]],
        r.range(0.0012, 0.003),
        `rgba(196,196,190,${r.range(0.35, 0.9)})`,
      );
    }
  },
  sport(a, r, rect, line) { // белая нашивка и жёлтый кант
    rect(a, 0.095, 1.25, 0.05, 0.03, 'rgba(236,236,230,.95)');
    for (const s of [-1, 1]) {
      line(a, [[s * 0.05, 1.47], [s * 0.125, 1.33], [s * 0.21, 1.24]], 0.012, 'rgba(222,196,52,.95)');
      line(a, [[s * 0.198, 1.18], [s * 0.2, 0.84]], 0.008, 'rgba(222,196,52,.9)');
    }
  },
  tee(a, r, rect) {
    rect(a, 0, 1.24, 0.1, 0.05, 'rgba(0,0,0,.14)');
  },
};
// точки листа верха рисует paint; материал из них делает topMat
const topTex = sheetOf(
  (k, col, extra, det, seed, low) => {
    const W = low ? LOW : Q.by(1024, 512, 256, 256),
      S = sheet(W, W, 1.24, 1.6, 1.15),
      r = rng(seed * 31 + 7),
      { g, h, line, seam, each } = S,
      [cardi, long, stripe, gear, riot, open, print, yoke] = det.split('|');
    g.fillStyle = rgb(col);
    g.fillRect(0, 0, W, W);
    const M = (s, P) => P.map((p) => p.map((v, i) => (i % 2 ? v : v * s))),
      hem = +long,
      put = (q, x, y, t, px, c) => {
        q.save();
        q.translate(x, y);
        q.scale(0.001, -0.001);
        q.font = `700 ${px}px Arial, sans-serif`;
        q.textAlign = 'center';
        q.textBaseline = 'middle';
        q.fillStyle = c;
        q.fillText(t, 0, 0);
        q.restore();
      },
      rect = (q, x, y, w, l, c) => {
        q.fillStyle = c;
        q.fillRect(x - w / 2, y - l / 2, w, l);
      };
    for (const back of [0, 1]) {
      each((a, b) => {
        if (k === 'plaid') {
          for (let x = -0.6; x < 0.6; x += 0.058) {
            rect(a, x, 1, 0.021, 1.4, 'rgba(0,0,0,.36)');
            rect(a, x + 0.029, 1, 0.004, 1.4, 'rgba(255,255,255,.26)');
          }
          for (let y = 0.4; y < 1.6; y += 0.058) {
            rect(a, 0, y, 1.3, 0.021, 'rgba(0,0,0,.36)');
            rect(a, 0, y + 0.029, 1.3, 0.004, 'rgba(255,255,255,.26)');
          }
        }
        if (k === 'flower') {
          for (let i = 0; i < 620; i++) {
            const x = r.range(-0.6, 0.6), y = r.range(0.45, 1.55), R = r.range(0.004, 0.0095);
            a.fillStyle = r.pick([
              'rgba(233,223,208,.85)',
              'rgba(201,96,106,.85)',
              'rgba(217,176,74,.8)',
              'rgba(127,154,104,.75)',
            ]);
            for (let j = 0; j < 5; j++) {
              a.beginPath();
              a.arc(x + Math.cos(j * 1.256) * R, y + Math.sin(j * 1.256) * R, R * 0.72, 0, 7);
              a.fill();
            }
            rect(a, x, y, R * 0.7, R * 0.7, 'rgba(60,44,24,.8)');
          }
        }
        if (k === 'rib') { // полосатый вязаный верх и юбка с узором
          for (let y = 0.97; y < 1.6; y += 0.017) rect(a, 0, y, 1.3, 0.0075, 'rgba(24,24,28,.92)');
          rect(a, 0, 0.955, 1.3, 0.03, '#1b1b1f');
          for (let y = 0.45, n = 0; y < 0.94; y += 0.062, n++) {
            for (let x = -0.62 + (n % 2) * 0.03; x < 0.62; x += 0.06) {
              a.fillStyle = 'rgba(26,26,30,.9)';
              a.beginPath();
              if (n % 3 === 2) a.rect(x - 0.026, y - 0.004, 0.052, 0.008);
              else for (const [u, v] of [[0, 0.02], [0.02, 0], [0, -0.02], [-0.02, 0]]) a.lineTo(x + u, y + v);
              a.fill();
            }
          }
        }
        if (k === 'camo') {
          for (let i = 0; i < 900; i++) {
            a.fillStyle = r.pick(['#2c3022', '#5e5c3e', '#1b1d17', '#6f6a4c', '#3f4430']);
            a.beginPath();
            const x = r.range(-0.62, 0.62), y = r.range(0.45, 1.6), R = r.range(0.01, 0.036), p = r() * 6;
            for (let j = 0; j <= 9; j++) {
              const q = (j / 9) * 6.283, l = R * (0.7 + 0.45 * Math.sin(q * 2 + p) + 0.2 * Math.sin(q * 3 + p));
              a.lineTo(x + Math.cos(q) * l * 1.5, y + Math.sin(q) * l * 0.8);
            }
            a.fill();
          }
        }
        if (k === 'knit' || cardi) {
          const box = cardi && !back ? [[-1, -0.062], [0.062, 1]] : [[-1, 1]];
          for (const [x0, x1] of box) {
            a.save();
            a.beginPath();
            a.rect(Math.max(-0.62, x0), 0.74, Math.min(0.62, x1) - Math.max(-0.62, x0), 0.9);
            a.clip();
            if (cardi) {
              a.fillStyle = rgb(cardi);
              a.fillRect(-0.62, 0.7, 1.24, 1);
            }
            for (let x = -0.62; x < 0.62; x += 0.009) {
              rect(a, x, 1.1, 0.003, 1, 'rgba(0,0,0,.26)');
              rect(b, x, 1.1, 0.003, 1, 'rgb(84,84,84)');
            }
            a.restore();
          }
          if (cardi && !back) {
            for (const s of [-1, 1]) line(a, [[s * 0.062, 1.5], [s * 0.062, 0.74]], 0.006, 'rgba(0,0,0,.4)');
          }
          if (cardi && !back) {
            for (let y = 0.82; y < 1.36; y += 0.09) {
              a.fillStyle = '#d9cfb8';
              a.beginPath();
              a.arc(0.072, y, 0.0062, 0, 7);
              a.fill();
            }
          }
          if (cardi) line(a, [[-0.62, 0.745], [0.62, 0.745]], 0.006, 'rgba(0,0,0,.45)');
        }
        for (const s of [-1, 1]) {
          if (extra !== 'light') {
            seam(M(s, back ? [[0.1, 1.42], [0.16, 1.3, 0.215, 1.2]] : [[0.07, 1.46], [0.13, 1.33, 0.215, 1.2]]), 0.003);
          }
          if (k !== 'flower') {
            seam(M(s, [[0.198, 1.18], [0.2, hem + 0.02]]), 0);
          }
        }
        seam([[-0.25, hem + 0.022], [0.25, hem + 0.022]], 0.002);
        if (yoke) { // кокетка и плечи другого цвета
          a.fillStyle = rgb(yoke);
          for (const s of [-1, 1]) {
            a.beginPath();
            const P = [
              [0, 1.62],
              [0, 1.3],
              [s * 0.2, 1.27],
              ...[arm(0.2, 0.12), arm(0.2, -0.12)].map(([x, y]) => [s * x, y]),
              [s * 0.3, 1.62],
            ];
            P.forEach((q, i) => i ? a.lineTo(...q) : a.moveTo(...q));
            a.fill();
            line(a, [[0, 1.3], [s * 0.2, 1.27]], 0.004, 'rgba(0,0,0,.5)');
          }
        }
        if (print && !back) prints[print]?.(a, r, rect, line, put);
        if (extra === 'light') {
          for (const s of [-1, 1]) line(a, M(s, [arm(0.228, -0.09), arm(0.228, 0.09)]), 0.0018, 'rgba(0,0,0,.35)');
          if (k === 'plaid' && !back) {
            rect(a, 0, 1.1, 0.03, 0.8, 'rgba(0,0,0,.18)');
            line(b, [[0.016, 1.5], [0.016, 0.7]], 0.004, 'rgb(30,30,30)');
            for (let y = 0.87; y < 1.42; y += 0.085) {
              a.fillStyle = '#e4dfd3';
              a.beginPath();
              a.arc(0, y, 0.0055, 0, 7);
              a.fill();
            }
            rect(a, 0.095, 1.24, 0.09, 0.1, 'rgba(0,0,0,.14)');
            line(a, [[0.05, 1.265], [0.14, 1.265]], 0.003, 'rgba(0,0,0,.5)');
          }
          if (k === 'tee' && !back && seed % 3 === 1) {
            rect(
              a,
              0.085,
              1.27,
              0.034,
              0.012,
              new THREE.Color(col).getHSL({}).l > 0.4 ? 'rgba(20,22,28,.8)' : 'rgba(225,222,212,.8)',
            );
          }
          return;
        }
        // тёплая одежда: молния или пуговицы, карманы, строчка
        if (k !== 'wool') {
          for (const s of [-1, 1]) line(a, M(s, [arm(0.505, -0.08), arm(0.505, 0.08)]), 0.0022, 'rgba(0,0,0,.4)');
        }
        if (stripe) {
          for (const s of [-1, 1]) {
            for (const u of [0.018, 0.034]) {
              line(a, M(s, [arm(0.02, u), arm(0.55, u * 0.8)]), 0.0085, 'rgba(208,208,202,.95)');
            }
          }
        }
        if (k === 'puffer') {
          for (let y = hem + 0.1; y < 1.42; y += 0.1) {
            line(a, [[-0.23, y], [0.23, y]], 0.003, 'rgba(0,0,0,.4)');
            for (let i = 0; i < 40; i++) {
              const x = r.range(-0.22, 0.22);
              line(
                a,
                [[x, y + 0.002], [x + r.range(-0.006, 0.006), y + r.range(0.008, 0.024)]],
                0.0016,
                `rgba(${r() < 0.6 ? '0,0,0' : '255,255,255'},.14)`,
              );
            }
          }
        }
        if (back) {
          return;
        }
        if (k === 'wool') {
          line(a, [[0.03, 1.3], [0.034, hem]], 0.004, 'rgba(0,0,0,.6)');
          line(b, [[0.03, 1.3], [0.034, hem]], 0.006, 'rgb(20,20,20)');
          for (const s of [-1, 1]) {
            const P = M(s, [[0.055, 1.46], [0.125, 1.36], [0.092, 1.34], [0.112, 1.325], [0.026 * s, 1.17]]);
            line(a, P, 0.0035, 'rgba(0,0,0,.55)');
            line(b, P, 0.006, 'rgb(215,215,215)');
          }
          for (let y = 1.13; y > hem + 0.12; y -= 0.125) {
            a.fillStyle = '#17120f';
            a.beginPath();
            a.arc(-0.008, y, 0.0125, 0, 7);
            a.fill();
            b.fillStyle = 'rgb(235,235,235)';
            b.beginPath();
            b.arc(-0.008, y, 0.0125, 0, 7);
            b.fill();
            rect(a, -0.011, y + 0.004, 0.005, 0.003, 'rgba(255,255,255,.35)');
          }
          for (const s of [-1, 1]) {
            const y = Math.max(0.94, hem + 0.12);
            rect(a, s * 0.115, y, 0.12, 0.02, 'rgba(0,0,0,.28)');
            line(a, [[s * 0.055, y - 0.01], [s * 0.175, y - 0.01]], 0.003, 'rgba(0,0,0,.6)');
          }
          return;
        }
        if (open) { // куртка нараспашку: видно майку
          const P = [[-0.052, 1.5], [0.052, 1.5], [0.066, 1.2], [0.094, hem - 0.02], [-0.094, hem - 0.02], [
            -0.066,
            1.2,
          ]];
          for (const [q, c] of [[a, rgb(open)], [b, 'rgb(96,96,96)']]) {
            q.fillStyle = c;
            q.beginPath();
            P.forEach((v, i) => i ? q.lineTo(...v) : q.moveTo(...v));
            q.fill();
          }
          for (const s of [-1, 1]) {
            const E = M(s, [[0.054, 1.5], [0.068, 1.2], [0.097, hem]]);
            line(a, E, 0.013, 'rgba(0,0,0,.42)');
            line(a, M(s, [[0.062, 1.5], [0.076, 1.2], [0.105, hem]]), 0.004, 'rgba(210,210,206,.7)');
            line(b, E, 0.012, 'rgb(225,225,225)');
          }
          return;
        }
        rect(a, 0, 1.1, 0.026, 1.0, 'rgba(0,0,0,.3)');
        line(b, [[0, 1.6], [0, hem]], 0.012, 'rgb(60,60,60)');
        line(a, [[0, 1.6], [0, hem]], 0.0065, k === 'leather' ? '#6f6f6c' : '#101012');
        line(a, [[0, 1.6], [0, hem]], 0.0034, 'rgba(196,196,190,.9)', [0.0026, 0.0018]);
        for (const s of [-1, 1]) {
          const P = M(s, [[0.1, 1.05], [0.15, 0.93]]);
          line(a, P, 0.007, 'rgba(0,0,0,.6)');
          line(b, P, 0.008, 'rgb(28,28,28)');
          if (k === 'uni' || k === 'camo') {
            const y = 1.235, w = 0.105, l = 0.115, x = s * 0.1;
            a.strokeStyle = 'rgba(0,0,0,.5)';
            a.lineWidth = 0.003;
            a.strokeRect(x - w / 2, y - l / 2, w, l);
            rect(a, x, y + 0.045, w, 0.034, 'rgba(0,0,0,.24)');
            b.strokeStyle = 'rgb(30,30,30)';
            b.lineWidth = 0.005;
            b.strokeRect(x - w / 2, y - l / 2, w, l);
          }
        }
        if (gear === 'med') {
          const lit = '#d9dce0';
          rect(a, 0, 1.06, 1.3, 0.05, lit);
          rect(a, 0, 0.9, 1.3, 0.05, lit);
          for (const s of [-1, 1]) line(a, M(s, [arm(0.36, -0.09), arm(0.36, 0.09)]), 0.045, lit);
          if (back) {
            rect(a, 0, 1.24, 0.27, 0.085, '#f1f1ee');
            put(a, 0, 1.24, 'СКОРАЯ', 58, '#1d2b52');
          } else {
            rect(a, 0.1, 1.25, 0.05, 0.016, '#f1f1ee');
            rect(a, 0.1, 1.25, 0.016, 0.05, '#f1f1ee');
          }
        }
        if (gear === 'cop') {
          for (const s of [-1, 1]) {
            rect(a, s * 0.1, 1.312, 0.102, 0.026, '#0d111c');
            put(a, s * 0.1, 1.312, s < 0 ? 'ПАТРУЛЬ' : 'П-7', 19, '#d8b13c');
          }
          if (!riot) {
            a.fillStyle = '#c9ccd2';
            a.beginPath();
            a.ellipse(0.1, 1.215, 0.014, 0.019, 0, 0, 7);
            a.fill();
            a.fillStyle = '#d0701f';
            a.beginPath();
            a.arc(0.1, 1.215, 0.007, 0, 7);
            a.fill();
          }
          for (const s of [-1, 1]) {
            const [x, y] = arm(0.13, 0.035);
            a.fillStyle = '#b5561a';
            a.beginPath();
            a.ellipse(s * x, y, 0.022, 0.028, s * 0.5, 0, 7);
            a.fill();
            a.strokeStyle = '#d8b13c';
            a.lineWidth = 0.0035;
            a.stroke();
          }
        }
      }, back);
    }
    g.save();
    g.globalCompositeOperation = 'soft-light';
    g.globalAlpha = k === 'nylon' || k === 'leather' ? 0.4 : 0.55;
    for (let x = 0; x < W; x += 256) for (let y = 0; y < W; y += 256) g.drawImage(grain(), x, y);
    g.restore();
    if (k === 'leather' || k === 'nylon') {
      h.save();
      h.globalAlpha = 0.45;
      h.drawImage(grain(), 0, 0, W, W);
      h.restore();
    }
    return S.pixels();
  },
  'topTex',
  true,
);
const topMat = memo((k, col, extra, det, seed) => {
  const t = topTex(k, col, extra, det, seed);
  return watch(
    cloth(t, [1.24, 1.6, 1.15], '#fff', [0, 0, 0], { leather: 0.42, nylon: 0.58, puffer: 0.56, uni: 0.8 }[k] || 0.93),
    t,
  );
});
topMat.steps = function* (...a) {
  yield* topTex.steps(...a);
  return topMat(...a);
};
const headG = slow((face, hat, locks, lite) => {
  return headGeometry(face, 0, { hat, locks, lite: !!lite, neck: false });
}, 'head');
const gearG = memo((gear) => merge(gearOf({ gear, w: 1 })));
const neckG = memo((fem) =>
  UV(
    loft([
      [0.35, 0.088, 0.072, 0, -0.018],
      [0.42, 0.071, 0.066, 0, -0.016],
      [0.47, fem ? 0.047 : 0.0565, fem ? 0.049 : 0.057, 0, -0.016],
      [0.52, fem ? 0.042 : 0.0525, fem ? 0.046 : 0.055, 0, -0.012],
      [0.58, fem ? 0.043 : 0.054, fem ? 0.049 : 0.058, 0, -0.008],
    ], 26),
    REG.hand,
  )
);
const bagG = memo(() =>
  merge(
    [
      loft(
        [[-0.84, 0.05, 0.14], [-0.81, 0.072, 0.175], [-0.64, 0.066, 0.17], [-0.52, 0.045, 0.15], [-0.51, 0.03, 0.14]],
        22,
        0.045,
        7,
      ),
      ...[-0.05, 0.05].map((z) => loft([[-0.54, 0.004, 0.004, 0, z * 1.4], [-0.38, 0.004, 0.004, 0, z * 0.5]], 6)),
    ].map((g) => paint(g, '#ffffff')),
  )
);
const SPH = () => new THREE.Sphere(V3(0, 0.9, 0), 1.3);

const skirtM = (o) => ['flower', o.leg, 'light', '|0.56||||||', 3];

export function makePerson(o, options) {
  return drain(personSteps(o, options));
}

// Из чего сшит человек: аргументы для всех тяжёлых кусков (сетки, листы ткани, голова)
function plan(o, light, sit, lite) {
  const f = FACES[o.face],
    fem = !f.m && !o.kid,
    gran = light && f.old > 0.6 && fem,
    dress = light && o.dress,
    low = !!o.low || (light && !o.gear) || new THREE.Color(o.shoe).getHSL({}).l > 0.4,
    F = fem ? 1 : 0,
    long = !light && o.long,
    kind = light ? (dress ? 'dress' : 'tee') : long ? 'half' : 'coat',
    TK = light ? o.sk : o.k,
    sleeve = light ? (gran ? 'l' : 's') : 'c',
    neck = light ? 'crew' : TK === 'wool' ? 'lapel' : 'stand',
    hat = light ? (f.old > 0.95 && fem ? 'scarf' : 'none') : o.hat;
  return {
    F,
    TK,
    sleeve,
    bareL: dress,
    under: dress ? 0 : o.short || 0,
    slim: o.slim ? 4 : 0, // 2 шорты, 3 юбка: под ними свои ноги
    // последнее: носок. 0 белый, 1 колготки и тёмная подошва, 2 не видно, 3 чёрный
    shoeA: [low ? 1 : 0, o.shoe, fem && light && o.dress ? 1 : o.short === 2 ? 2 : o.party ? 3 : 0],
    topA: [kind, sleeve, neck, F, o.belly ? 1 : 0, TK === 'puffer' && !light ? 1 : 0, sit ? 1 : 0],
    topM: [
      TK,
      light ? o.top : o.coat,
      light ? 'light' : 'warm',
      [
        gran ? o.cardi || '#6d5a4e' : '',
        HEMS[kind],
        o.stripe && !light ? 1 : '',
        o.gear || (o.med ? 'med' : ''),
        o.riot ? 1 : '',
        (!light && o.open) || '',
        o.print || '',
        o.yoke || '',
      ].join('|'),
      // У формы и нейлона рисунок не зависит от лица.
      TK === 'uni' || TK === 'nylon' ? 0 : f.seed,
    ],
    headA: [o.face, hat, o.locks || 0, lite ? 1 : 0],
  };
}
// Заказать фоновым потокам (core/remote.js) всё для этого человека заранее: потом его соберут из готового,
// даже если собирать будут разом и на месте (makePerson)
export function orderPerson(o, { light = false, sit = false, lite = false } = {}) {
  const q = plan(o, light, sit, lite);
  shoeG.want(...q.shoeA);
  topGeo.want(...q.topA);
  topTex.want(...q.topM);
  legGeo.want(q.bareL ? 1 : q.under || q.slim);
  if (q.under) legGeo.want(1);
  if (q.under === 3) topTex.want(...skirtM(o));
  else if (!q.bareL) pantsTex.want(true, LITE);
  if (q.sleeve === 's') armG.want();
  personMaterial.want(o, light, lite);
  headG.want(...q.headA);
}
// При смене сезона та же сборка идёт порциями в общей очереди лепки.
export function* personSteps(o, { light = false, sit = false, lite = false } = {}) {
  const f = FACES[o.face],
    fem = !f.m && !o.kid,
    gran = light && f.old > 0.6 && fem,
    dress = light && o.dress,
    g = new THREE.Group(),
    IN = new THREE.Group();
  g.add(IN);
  if (sit) IN.position.y = -0.05;
  const bone = (p, x, y, z) => {
      const b = new THREE.Bone();
      b.position.set(x, y, z);
      p.add(b);
      return b;
    },
    mesh = (q, m, p) => {
      const n = new THREE.Mesh(q, m);
      p.add(n);
      return n;
    },
    root = bone(IN, 0, 0, 0),
    body = bone(IN, 0, 0.98, 0),
    head = bone(body, 0, 0.526, 0.004),
    L = {};
  const rest = 0.12 + (o.k === 'puffer' && !light ? 0.07 : 0) + (o.belly ? 0.03 : 0) - 0.03,
    skin = tone(f.skin),
    glove = !light && !o.nog && (fem || o.kid) ? plain(o.kid ? o.hc : '#241f1e', 0.9) : skin,
    low = !!o.low || (light && !o.gear) || new THREE.Color(o.shoe).getHSL({}).l > 0.4,
    bareL = dress,
    slimA = fem ? 0.86 : o.kid ? 0.92 : 1,
    slimL = fem ? 0.92 : 1;
  // Что из чего сшито, известно заранее (plan). Всё тяжёлое заказываем фоновым потокам сразу, одним разом:
  // пока мы ставим кости и ботинки, сетки и листы ткани уже считаются на других ядрах.
  const { F, TK, sleeve, shoeA, topA, topM, headA, under, slim } = plan(o, light, sit, lite);
  orderPerson(o, { light, sit, lite });
  for (const s of [-1, 1]) {
    const sp = bone(body, s * SH[0], SH[1] - 0.98, SH[2]),
      sh = bone(sp, 0, 0, 0),
      el = bone(sh, s * 0.02, -0.3, 0),
      hip = bone(IN, s * HIP[0], HIP[1], 0),
      kn = bone(hip, s * 0.014, -0.45, 0);
    sp.userData.shoulder = true;
    sp.rotation.z = s * rest;
    sh.rotation.z = s * (TH - rest);
    hip.rotation.z = s * TL;
    const palm = mesh(handG(s, 0), glove, el);
    palm.userData.small = 1; // кисти и ботинки самая дальняя модель не рисует (render/lod.js)
    let fs = null;
    const grip = (on) => {
      if (on && !fs) {
        fs = mesh(handG(-s, 1), glove, el);
        fs.userData.small = 1;
        restFist(fs, s);
        L[s].fs = fs;
      }
      if (fs) fs.visible = on;
      palm.visible = !on;
    };
    const ft = mesh(yield* shoeG.steps(...shoeA), shoeM(), kn);
    ft.userData.small = 1;
    L[s] = { sh, el, hip, kn, grip, ft };
  }
  IN.updateMatrixWorld(true);
  const l = L[-1],
    r = L[1],
    sk = new THREE.Skeleton(
      [root, body, l.sh, r.sh, l.el, r.el, l.hip, r.hip, l.kn, r.kn],
      [root, body, l.sh, r.sh, l.el, r.el, l.hip, r.hip, l.kn, r.kn].map((b) =>
        new THREE.Matrix4().copy(b.matrixWorld).invert().multiply(IN.matrixWorld)
      ),
    );
  const wear = (q, m) => {
    const n = new THREE.SkinnedMesh(q, m);
    n.bind(sk, new THREE.Matrix4());
    n.boundingSphere = SPH();
    IN.add(n);
    return n;
  };
  const top = yield* topGeo.steps(...topA);
  yield;
  wear(top, yield* topMat.steps(...topM));
  yield;
  wear(
    yield* legGeo.steps(bareL ? 1 : under || slim),
    bareL
      ? tone(gran ? '#a9806a' : f.skin)
      : under === 3
      ? yield* topMat.steps(...skirtM(o))
      : yield* legMat.steps(o.leg, o.lk === 'denim'),
  );
  if (under) wear(yield* legGeo.steps(1), tone(o.tights || f.skin));
  if (sleeve === 's') wear(yield* armG.steps(), skin);
  for (const s of [-1, 1]) {
    L[s].sh.rotation.z = 0;
    L[s].hip.rotation.z = 0;
    L[s].sh.scale.set(slimA, 1, slimA);
    L[s].hip.scale.set(slimL, 1, slimL);
  }
  yield;
  const M = yield* personMaterial.steps(o, light, lite);
  yield;
  mesh(neckG(F), M, body);
  const hd = mesh(yield* headG.steps(...headA), M, head);
  hd.position.y = 0.032;
  if (o.kid) head.scale.setScalar(1.17);
  if (!light && (!o.gear || o.gear === 'quiet') && TK === 'wool' && !(o.hat === 'scarf') && !o.bare) {
    mesh(scarfG(), M, body);
  }
  if (o.hood) { // капюшон лежит на плечах
    const q = mesh(scarfG(), M, body);
    q.scale.set(1.34, 1.05, 1.42);
    q.position.set(0, -0.045, -0.012);
    q.rotation.x = -0.16;
  }
  if (o.gear) {
    const q = mesh(gearG(o.gear), M, body);
    q.position.y = -0.98;
    q.scale.set(1.13, 1, 1.17);
    if (o.gear === 'cop') q.position.z = 0.002;
  }
  if (o.gear === 'cop') mesh(backG(), backM(), body);
  if (o.bag && !sit) mesh(bagG(), plain(o.hat === 'ushanka' ? '#a39f92' : o.bag, 0.7), L[1].el);
  const k = o.kid ? 0.94 : 1 + (o.w - 1) * (fem ? 0.75 : 0.8), W = fem && o.w < 1 ? 0.93 : k;
  const N = 0.92;
  g.scale.set(o.h * W * N, o.h, o.h * W * 0.96);
  if (!o.kid) head.scale.set(1 / W / N, 1, 1 / W / 0.96);
  return {
    g,
    l: [L[-1].hip, L[1].hip],
    arms: [L[-1].sh, L[1].sh],
    kn: [L[-1].kn, L[1].kn],
    ft: [L[-1].ft, L[1].ft],
    el: [L[-1].el, L[1].el],
    head,
    body,
    grip: (a, b) => {
      L[-1].grip(a);
      L[1].grip(b);
    },
    hold3: { body, arms: [L[-1].sh, L[1].sh], el: [L[-1].el, L[1].el], fist: (i) => L[i ? 1 : -1].fs },
  };
}
const scarfG = memo(() =>
  UV(
    loft(
      [[0.42, 0.098, 0.094, 0, -0.01], [0.455, 0.106, 0.106, 0, -0.006], [0.5, 0.092, 0.1, 0, -0.004], [
        0.535,
        0.078,
        0.088,
        0,
        -0.004,
      ], [0.53, 0.066, 0.07, 0, -0.006]],
      32,
      0.03,
      4,
    ),
    REG.scarf,
  )
);
// надпись на спине отдельной полоской: на ткань её не нарисовать, вылезет на бока
const backG = memo(() => {
  const g = new THREE.PlaneGeometry(0.27, 0.066, 12, 1).rotateY(Math.PI), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i);
    P.setXYZ(i, x, P.getY(i) + 0.255, -0.181 + x * x * 1.9);
  }
  g.computeVertexNormals();
  return g;
});
const backM = memo(() => {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#1c2321';
  g.fillRect(0, 0, 512, 128);
  g.font = '700 92px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#dfe3e4';
  g.fillText('ПАТРУЛЬ', 256, 69, 480);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, Q.aniso);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 });
});
