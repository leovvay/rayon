import * as THREE from 'three';
import { merge, paint, rod, smooth } from '../core/utils.js';
import { seg, skinOf, smin } from '../characters/body.js';

// Деревенская живность: корова, коза, свинья, курица, петух, гусь. Ходит, пасётся и клюёт её тот же зверинец, animals.js:
// здесь только мерки, окрас и лепка. Мерки те же, что у собаки: хребет [y, z, радиус], шея, голова, лапы.
const hoof = (k, more) => {
  const s = (L) => L.map((v) => v * k);
  return {
    back: [s([1.13, -0.6, 0.28]), s([1.02, 0, 0.36]), s([1.11, 0.5, 0.29])],
    neck: s([1.19, 0.66, 0.22]),
    head: s([1.2, 0.6]),
    R: 0.125 * k,
    legF: s([0.16, 0.93, 0.5]),
    legR: s([0.16, 0.93, -0.62]),
    leg: 0.93 * k,
    t: s([0.1, 0.055, 0.066]),
    tail: s([1.24, -0.84, 0.026, 0.25]),
    walk: 0.62,
    poses: ['graze', 'graze', 'graze', 'stand', 'lie'],
    hoof: k,
    ...more,
  };
};
export const FARM_KIND = {
  cow: hoof(1, {
    h: 0.036,
    run: 5.2,
    hp: 160,
    r: 0.55,
    top: 1.5,
    heavy: 1,
    say: 'moo',
    cry: 'moo',
    label: 'подоить корову',
    pet: 'парное молоко, прямо из-под коровы',
  }),
  goat: hoof(0.54, {
    h: 0.02,
    run: 6,
    walk: 0.8,
    hp: 40,
    r: 0.3,
    top: 0.95,
    say: 'baa',
    cry: 'baa',
    label: 'погладить козу',
    pet: 'коза пошла за тобой',
  }),
  pig: { // приземистая: бочка на коротких ножках, рыло пятачком
    back: [[0.5, -0.4, 0.215], [0.46, -0.04, 0.265], [0.5, 0.3, 0.225]],
    neck: [0.52, 0.42, 0.18],
    head: [0.52, 0.42],
    R: 0.1,
    legF: [0.125, 0.36, 0.28],
    legR: [0.13, 0.36, -0.4],
    leg: 0.36,
    t: [0.078, 0.046, 0.045],
    tail: [0.6, -0.6, 0.012, 0.055],
    walk: 0.55,
    poses: ['graze', 'graze', 'stand', 'lie', 'lie'],
    hoof: 0.8,
    pig: 1,
    h: 0.024,
    run: 4.6,
    hp: 70,
    r: 0.36,
    top: 0.8,
    say: 'oink',
    cry: 'squeal',
    label: 'почесать свинью за ухом',
    pet: 'свинья довольно хрюкает',
  },
  hen: {
    bird: 1,
    leg: 0.13,
    back: [[0.22, -0.08, 0.08], [0.22, 0, 0.1], [0.24, 0.07, 0.09]],
    walk: 0.55,
    run: 3.6,
    hp: 6,
    r: 0.13,
    top: 0.42,
    say: 'cluck',
    cry: 'squawk',
    label: 'цып-цып-цып',
    pet: 'курица идёт за тобой',
  },
  rooster: {
    bird: 1.18,
    cock: 1,
    leg: 0.15,
    back: [[0.26, -0.08, 0.09], [0.26, 0, 0.11], [0.28, 0.07, 0.1]],
    walk: 0.6,
    run: 3.8,
    hp: 9,
    r: 0.15,
    top: 0.55,
    say: 'crow',
    cry: 'squawk',
    label: 'цып-цып-цып',
    pet: 'петух делает вид, что не заметил',
  },
  goose: {
    bird: 1.75,
    goose: 1,
    leg: 0.2,
    back: [[0.36, -0.14, 0.13], [0.36, 0, 0.16], [0.4, 0.12, 0.14]],
    walk: 0.6,
    run: 3.9,
    hp: 16,
    r: 0.22,
    top: 0.85,
    mean: 1, // догоняет и щиплется
    say: 'honk',
    cry: 'honk',
    label: 'погладить гуся',
    pet: 'гусь тебя запомнил',
  },
};
const blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const HOOF = [0.03, 0.026, 0.022];
export const FARM_FUR = {
  // чёрно-пёстрая, рыжая, белая коза, серая коза
  holst: (N) => (x, y, z, h) =>
    h < 0.07
      ? HOOF
      : h < 0.42
      ? [0.5, 0.47, 0.42]
      : blend([0.62, 0.59, 0.54], [0.018, 0.016, 0.016], smooth(0.4, 0.44, N(z * 0.42 + x * 0.2, y * 0.5 + x * 0.35))),
  red: () => (x, y, z, h) => (h < 0.07 ? HOOF : h < 0.3 ? [0.5, 0.45, 0.38] : [0.29, 0.105, 0.036]),
  milk: () => (x, y, z, h) => (h < 0.08 ? HOOF : [0.56, 0.53, 0.47]),
  ash: () => (x, y, z, h) => h < 0.08 ? HOOF : blend([0.33, 0.29, 0.25], [0.1, 0.085, 0.075], smooth(0.75, 1.05, h)),
  pink: (N) => (x, y, z, h) =>
    h < 0.09 ? [0.1, 0.075, 0.06] : blend([0.5, 0.27, 0.22], [0.3, 0.2, 0.14], smooth(0.5, 0.2, h) * N(x * 5, z * 5)),
  spots: (N) => (x, y, z, h) =>
    h < 0.09
      ? HOOF
      : blend([0.48, 0.28, 0.23], [0.035, 0.03, 0.03], smooth(0.55, 0.58, N(z * 1.6 + x * 0.6 + 3, y * 1.7 + x))),
  rusty: () => (x, y, z) => blend([0.36, 0.14, 0.04], [0.17, 0.06, 0.02], smooth(0.02, -0.2, z)),
  white: () => () => [0.66, 0.63, 0.58],
  speck: (N) => (x, y, z) => (N(x * 9 + z * 7, y * 9 + z * 5) > 0.5 ? [0.055, 0.052, 0.055] : [0.5, 0.48, 0.45]),
  fire: () => (x, y, z) =>
    z < -0.12 ? [0.02, 0.045, 0.036] : blend([0.42, 0.1, 0.02], [0.5, 0.24, 0.05], smooth(0.24, 0.34, y)),
};

// голова с шеей: суставом служит холка, поэтому корова достаёт до травы
export function hoofHead(k, ao, col, h) {
  const f = (x0, y0, z0) => {
    const x = x0 / k, y = y0 / k, z = z0 / k, X = Math.abs(x);
    let d = seg(x * 1.25, y, z, [0, -0.03, -0.02], [0, 0.17, 0.52], 0.225, 0.13);
    d = smin(d, seg(x, y, z, [0, 0.21, 0.52], [0, 0.03, 0.93], 0.142, 0.094), 0.07);
    d = smin(d, seg(X, y, z, [0.09, 0.26, 0.5], [0.27, 0.22, 0.45], 0.045, 0.022), 0.03);
    return d * k;
  };
  return skinOf(f, [-0.33 * k, -0.28 * k, -0.27 * k], [0.33 * k, 0.4 * k, 1.05 * k], h * 0.82, { ao: ao(f), col });
}
export function hoofFace(k, goat) {
  const L = [],
    q = (r, x, y, z, c, sx = 1, sy = 1, sz = 1) =>
      paint(new THREE.SphereGeometry(r * k, 9, 7).scale(sx, sy, sz).translate(x * k, y * k, z * k), c),
    r = (a, b, w0, w1, c) => rod(a.map((v) => v * k), b.map((v) => v * k), w0 * k, c, w1 * k, 6);
  L.push(q(0.098, 0, 0.02, 0.968, goat ? '#8d7468' : '#4d3a38', 1.02, 0.82, 0.62));
  for (const s of [-1, 1]) {
    L.push(q(0.026, s * 0.126, 0.235, 0.62, '#0d0907'), q(0.013, s * 0.038, 0.035, 1.024, '#140d0c'));
    if (goat) {
      L.push(
        r([s * 0.05, 0.32, 0.5], [s * 0.09, 0.56, 0.4], 0.036, 0.026, '#5a5145'),
        r([s * 0.09, 0.56, 0.4], [s * 0.15, 0.68, 0.2], 0.026, 0.008, '#4a4339'),
      );
    } else {
      L.push(
        r([s * 0.08, 0.31, 0.5], [s * 0.2, 0.37, 0.52], 0.028, 0.02, '#b9ab8e'),
        r([s * 0.2, 0.37, 0.52], [s * 0.23, 0.49, 0.57], 0.02, 0.005, '#6d614e'),
      );
    }
  }
  if (goat) L.push(r([0, -0.05, 0.86], [0, -0.25, 0.83], 0.035, 0.008, '#8f887c'));
  return merge(L);
}

// свиная голова: лоб, вздёрнутое рыло, уши лопухами вперёд
export function pigHead(ao, col, h) {
  const f = (x, y, z) => {
    const X = Math.abs(x);
    let d = seg(x, y, z, [0, 0, -0.04], [0, 0.03, 0.14], 0.17, 0.145);
    d = smin(d, seg(x, y, z, [0, -0.02, 0.18], [0, -0.055, 0.36], 0.092, 0.07), 0.05);
    d = smin(d, seg(X, y, z, [0.05, -0.08, 0.06], [0.05, -0.1, 0.2], 0.075, 0.05), 0.04);
    const e = Math.max(
      seg(X, y, z, [0.09, 0.13, 0.07], [0.16, 0.12, 0.23], 0.075, 0.02),
      Math.abs(y - 0.14 + z * 0.12) - 0.016,
    );
    return smin(d, e, 0.02);
  };
  return skinOf(f, [-0.27, -0.24, -0.23], [0.27, 0.26, 0.46], h * 0.8, { ao: ao(f), col });
}
export function pigFace() {
  const L = [],
    q = (r, x, y, z, c, sx = 1, sy = 1, sz = 1) =>
      paint(new THREE.SphereGeometry(r, 9, 7).scale(sx, sy, sz).translate(x, y, z), c);
  L.push(rod([0, -0.055, 0.405], [0, -0.058, 0.44], 0.068, '#c4857a', 0.072, 14));
  for (const s of [-1, 1]) {
    L.push(q(0.014, s * 0.027, -0.055, 0.44, '#3a1d1a', 1, 1.3, 0.4), q(0.014, s * 0.108, 0.062, 0.2, '#0d0907'));
  }
  return merge(L);
}

const LEG = '#b98a2c';
// птица: тушка с хвостом одним куском, голова отдельно (клюёт), две лапы
export function birdParts(S, F) {
  const k = S.bird, goose = S.goose, y0 = S.back[1][0], h = 0.0125 * Math.max(1, k * 0.8);
  const body = (x, y, z) => {
    const X = Math.abs(x);
    let d = smin(
      seg(x * 0.92, y, z, [0, y0, -0.07 * k], [0, y0 + 0.012 * k, 0.07 * k], 0.082 * k, 0.08 * k),
      goose ? seg(x, y, z, [0, y0, -0.13 * k], [0, y0 + 0.05 * k, -0.2 * k], 0.05 * k, 0.018 * k) : seg(
        x * 1.7,
        y,
        z,
        [0, y0 + 0.02 * k, -0.1 * k],
        [0, y0 + (S.cock ? 0.17 : 0.13) * k, -0.19 * k],
        0.06 * k,
        0.03 * k,
      ),
      0.05 * k,
    );
    if (S.cock) { // хвост серпом
      const Q = [[0, y0 + 0.12 * k, -0.17 * k], [0, y0 + 0.24 * k, -0.22 * k], [0, y0 + 0.2 * k, -0.32 * k], [
        0,
        y0 + 0.08 * k,
        -0.35 * k,
      ]];
      for (let i = 1; i < 4; i++) {
        d = smin(d, seg(x * 1.8, y, z, Q[i - 1], Q[i], (0.06 - i * 0.008) * k, (0.052 - i * 0.012) * k), 0.02);
      }
    }
    // крылья чуть отстают от боков
    d = smin(
      d,
      seg(X * 1.5, y, z, [0.115 * k, y0 + 0.02 * k, 0.05 * k], [0.1 * k, y0, -0.12 * k], 0.045 * k, 0.02 * k),
      0.012,
    );
    return smin(
      d,
      seg(x, y, z, [0, y0 + 0.02 * k, 0.09 * k], [0, y0 + 0.07 * k, 0.13 * k], 0.06 * k, 0.045 * k),
      0.04 * k,
    );
  };
  const b = skinOf(
    body,
    [-0.14 * k, y0 - 0.11 * k, (S.cock ? -0.4 : -0.27) * k],
    [0.14 * k, y0 + (S.cock ? 0.32 : 0.24) * k, 0.22 * k],
    h,
    {
      col: (x, y, z) => F(x, y, z, y / y0),
      ao: { r: [[0.03, 0.3]], f: body },
    },
  );
  const up = goose ? 0.26 : 0.1, fw = goose ? 0.05 : 0.035;
  const head = (x, y, z) => {
    const d = seg(x, y, z, [0, -0.01, 0], [0, up * k, fw * k], 0.046 * k, (goose ? 0.022 : 0.027) * k);
    return smin(d, Math.hypot(x * 1.1, y - (up + 0.012) * k, z - (fw + 0.012) * k) - 0.032 * k, 0.012 * k);
  };
  const N = skinOf(head, [-0.07 * k, -0.07 * k, -0.07 * k], [0.07 * k, (up + 0.06) * k, (fw + 0.07) * k], h * 0.7, {
    col: (x, y, z) => F(x, y + y0 + 0.07, z + 0.13 * k, 1.3),
  });
  const beak = goose ? '#c8701f' : '#b98d3a',
    L = [rod(
      [0, (up + 0.008) * k, (fw + 0.036) * k],
      [0, up * k, (fw + (goose ? 0.09 : 0.066)) * k],
      (goose ? 0.016 : 0.011) * k,
      beak,
      0.003 * k,
      6,
    )];
  const q = (r, x, y, z, c, sx = 1, sy = 1, sz = 1) =>
    paint(new THREE.SphereGeometry(r * k, 7, 5).scale(sx, sy, sz).translate(x * k, y * k, z * k), c);
  for (const s of [-1, 1]) L.push(q(0.0055, s * 0.027, up + 0.02, fw + 0.024, '#0c0908'));
  if (!goose) {
    const c = '#a81c18', w = S.cock ? 1.6 : 0.9;
    for (const i of [0, 1, 2]) {
      L.push(q(0.012 * w, 0, up + 0.044 + (i === 1 ? 0.006 : 0), fw + 0.028 - i * 0.017, c, 0.35, 1.2, 0.8));
    }
    L.push(q(0.011 * w, 0, up - 0.022, fw + 0.036, c, 0.5, 1.3, 0.6));
  }
  const c = goose ? '#c8701f' : LEG, w = 0.0065 * k;
  const thigh = rod([0, 0.02 * k, 0], [0, -S.leg * 0.5, 0], w * 1.9, goose ? c : '#8a6a2c', w, 6),
    shin = merge([
      rod([0, 0, 0], [0, -S.leg * 0.48, 0], w, c, w, 6),
      ...[-0.6, 0, 0.6].map((a) =>
        rod(
          [0, -S.leg * 0.47, 0],
          [Math.sin(a) * 0.04 * k, -S.leg * 0.49, Math.cos(a) * 0.042 * k],
          w * 0.9,
          c,
          w * 0.5,
          5,
        )
      ),
      rod([0, -S.leg * 0.47, 0], [0, -S.leg * 0.48, -0.022 * k], w * 0.8, c, w * 0.4, 4),
    ]);
  return { body: b, head: N, face: merge(L), thigh, shin, neck: [y0 + 0.07 * k, 0.13 * k], hip: [0.045 * k, S.leg, 0] };
}
// походка птицы: голова дёргается в такт шагу, на месте клюёт или осматривается
export function showBird(o, dt, t, ease) {
  const S = o.S, m = Math.min(1, o.v / S.walk), run = Math.max(0, Math.min(1, (o.v - 1.4) / 1.4));
  const peck = o.v < 0.1 && o.st === 'idle' && o.pose === 'graze' && Math.sin(t * 0.7 + o.hx) > -0.35 ? 1 : 0;
  ease(o, 'sit', peck, dt, 7);
  ease(o, 'lie', o.v < 0.1 && o.pose === 'lie' && o.st === 'idle' ? 1 : 0, dt, 3);
  const p = o.k.sit, l = o.k.lie;
  o.ph += dt * (o.v / S.leg) * 1.5;
  o.g.rotation.set(0, o.a, 0);
  o.b.rotation.set(p * 0.42 + run * 0.18, 0, Math.sin(o.ph) * (S.goose ? 0.09 : 0.04) * m);
  o.b.position.set(0, -S.leg * 0.72 * l - S.leg * 0.1 * p + Math.abs(Math.cos(o.ph)) * 0.006 * m, 0);
  for (const i of [0, 1]) {
    const w = Math.sin(o.ph + i * Math.PI), [u, k] = o.legs[i];
    u.rotation.x = -w * 0.62 * m - p * 0.42 - 1.2 * l;
    k.rotation.x = Math.max(0, Math.cos(o.ph + i * Math.PI)) * 0.9 * m + 2.3 * l;
  }
  const nod = p * (1.35 + Math.max(0, Math.sin(t * 9 + o.hx)) * 0.35);
  o.head.rotation.set(nod - run * 0.3, (1 - p) * Math.sin(t * 0.9 + o.hz) * 0.7 * (1 - m), 0, 'YXZ');
  o.head.position.z = o.head.userData.z + Math.sin(o.ph * 2) * 0.014 * S.bird * m;
}
