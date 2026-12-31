import * as THREE from 'three';
import { Q } from '../core/quality.js';
import { clamp, merge, paint, rng, smooth, tileNoise } from '../core/utils.js';
import { seg, skinOf, smin } from '../characters/body.js';
import { rigid } from '../world/terrain.js';
import { adaptive, interval, tick } from './cadence.js';
import { birdParts, FARM_FUR, FARM_KIND, hoofFace, hoofHead, pigFace, pigHead, showBird } from './livestock.js';

// Бездомные кошки и собаки: гуляют, сидят, удирают, дают себя погладить. Их можно пнуть, подстрелить, сбить, поднять и швырнуть.
const LITE = Q.lite,
  V = (x, y, z) => new THREE.Vector3(x, y, z),
  memo = (f, m = new Map()) => (...a) => {
    const k = a.join();
    if (!m.has(k)) m.set(k, f(...a));
    return m.get(k);
  };
const N3 = (() => {
  const n = tileNoise(64, 6, 4, 77, 0.55);
  return (x, z) => n[(((Math.floor(z * 64) % 64) + 64) % 64) * 64 + (((Math.floor(x * 64) % 64) + 64) % 64)];
})();
// мерки: хребет [y, z, радиус], шея, голова, лапы
const KIND = {
  cat: {
    back: [[0.232, -0.165, 0.06], [0.22, 0, 0.064], [0.232, 0.135, 0.057]],
    neck: [0.272, 0.19, 0.037],
    head: [0.292, 0.215],
    R: 0.049,
    legF: [0.036, 0.205, 0.125],
    legR: [0.04, 0.215, -0.16],
    leg: 0.205,
    t: [0.019, 0.0135, 0.016],
    tail: [0.255, -0.215, 0.0155, 0.095],
    h: 0.0095,
    walk: 0.75,
    run: 6.2,
    hp: 14,
    r: 0.16,
    top: 0.36,
  },
  dog: {
    back: [[0.5, -0.29, 0.1], [0.485, -0.02, 0.1], [0.5, 0.235, 0.128]],
    neck: [0.63, 0.36, 0.076],
    head: [0.685, 0.405],
    R: 0.082,
    legF: [0.075, 0.44, 0.225],
    legR: [0.078, 0.47, -0.275],
    leg: 0.44,
    t: [0.043, 0.024, 0.032],
    tail: [0.555, -0.375, 0.026, 0.14],
    h: 0.0175,
    walk: 1.25,
    run: 6.6,
    hp: 46,
    r: 0.27,
    top: 0.8,
  },
  pug: { // мопс: бочонок на коротких лапах, морда плоская, хвост крючком
    back: [[0.265, -0.15, 0.076], [0.262, -0.01, 0.084], [0.275, 0.125, 0.094]],
    neck: [0.345, 0.185, 0.066],
    head: [0.385, 0.205],
    R: 0.069,
    snub: 1,
    legF: [0.052, 0.225, 0.125],
    legR: [0.05, 0.235, -0.14],
    leg: 0.225,
    t: [0.032, 0.02, 0.024],
    tail: [0.33, -0.2, 0.014, 0.04],
    h: 0.0115,
    walk: 0.8,
    run: 4.6,
    hp: 30,
    r: 0.2,
    top: 0.45,
  },
};
Object.assign(KIND, FARM_KIND);
// окрасы: точка тела → цвет
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k),
  FUR = {
    tabby: (x, y, z, h) =>
      mix(
        mix(
          [0.17, 0.145, 0.115],
          [0.035, 0.03, 0.026],
          smooth(0.1, 0.5, Math.sin(z * 95 + Math.sin(y * 60) * 1.2 + N3(x * 3, z * 3) * 3)),
        ),
        [0.4, 0.37, 0.32],
        smooth(0.62, 0.42, h),
      ),
    black: (x, y, z, h) => (h < 0.62 && z > 0.12 && Math.abs(x) < 0.025 ? [0.5, 0.48, 0.45] : [0.016, 0.015, 0.016]),
    ginger: (x, y, z, h) =>
      mix(mix([0.5, 0.2, 0.055], [0.27, 0.085, 0.02], smooth(0.1, 0.6, Math.sin(z * 88 + Math.sin(y * 50) * 1.4))), [
        0.72,
        0.66,
        0.56,
      ], smooth(0.6, 0.4, h)),
    cow: (
      x,
      y,
      z,
      h,
    ) => (N3(x * 1.7 + 0.2, z * 1.5 + y * 0.8) > 0.53 && h > 0.45 ? [0.02, 0.019, 0.02] : [0.66, 0.63, 0.58]),
    tri: (x, y, z, h) => {
      const n = N3(x * 1.9 + 0.6, z * 1.8 + y);
      return h < 0.5
        ? [0.66, 0.62, 0.55]
        : n > 0.56
        ? [0.02, 0.018, 0.018]
        : n > 0.46
        ? [0.42, 0.16, 0.045]
        : [0.6, 0.56, 0.5];
    },
    sand: (x, y, z, h) =>
      mix(
        [0.34, 0.215, 0.105],
        h > 0.95 ? [0.13, 0.08, 0.045] : [0.5, 0.38, 0.24],
        h > 0.95 ? smooth(0.95, 1.15, h) : smooth(0.75, 0.5, h),
      ),
    wolf: (x, y, z, h) =>
      mix(
        mix([0.09, 0.088, 0.085], [0.3, 0.29, 0.27], smooth(1.02, 0.72, h + 0.3 * (N3(x * 3, z * 3) - 0.5))),
        [0.3, 0.28, 0.25],
        smooth(0.66, 0.42, h),
      ),
    were: (x, y, z, h) => mix([0.022, 0.017, 0.013], [0.085, 0.062, 0.045], N3(x * 4, z * 4 + y)),
    tan: (x, y, z, h) => (h > 0.72 + 0.08 * N3(x, z) ? [0.022, 0.02, 0.019] : [0.27, 0.135, 0.05]),
    dalm: (x, y, z) => (N3(x * 13 + y * 11 + 5, z * 14 + y * 9) > 0.62 ? [0.02, 0.019, 0.02] : [0.66, 0.64, 0.6]),
    pitch: () => [0.019, 0.017, 0.018],
    grey: (x, y, z, h) =>
      mix([0.17, 0.165, 0.16], [0.52, 0.5, 0.46], smooth(0.85, 0.55, h + 0.25 * (N3(x * 2, z * 2) - 0.5))),
  };
for (const k in FARM_FUR) FUR[k] = FARM_FUR[k](N3);
const BIRDS = memo((kind, fur) => birdParts(KIND[kind], FUR[fur]));
const PARTS = memo((kind, fur) => {
  const S = KIND[kind],
    cat = kind === 'cat',
    y0 = S.back[0][0],
    F = FUR[fur],
    b = 0.012 * (cat ? 1 : S.hoof ? 4 * S.hoof : 2),
    C = (dx, dy, dz) => (x, y, z) => {
      const n = 0.84 + 0.32 * N3(x * 9 + dx, (z + dz) * 9 + y * 5);
      return F(x + dx, y + dy, z + dz, (y + dy) / y0).map((v) => v * n);
    },
    ao = (f) => ({ r: [[S.R * 0.3, 0.25]], f });
  const [A, B, D] = S.back.map(([y, z]) => [0, y, z]),
    [ra, rb, rc] = S.back.map((q) => q[2]),
    nk = [0, S.neck[0], S.neck[1]],
    shag = (x, y, z) => (cat ? 0.0012 : S.hoof ? 0.002 : 0.0045) * (N3(x * 14 + y * 9, z * 12) - 0.5) * 2;
  const trunk = (x, y, z) => {
    const X = x * 1.12;
    let d = smin(seg(X, y, z, A, B, ra, rb), seg(X, y, z, B, D, rb, rc), b * 3);
    d = smin(d, seg(X, y, z, D, nk, rc * 0.86, S.neck[2]), b * 3);
    for (const L of [S.legR, S.legF]) {
      d = smin(
        d,
        seg(
          Math.abs(x),
          y,
          z,
          [L[0] * 0.75, L[1], L[2]],
          [L[0], L[1] - S.leg * 0.2, L[2]],
          S.t[0] * (L === S.legR ? 1.7 : 1.25),
          S.t[0],
        ),
        b * 2.2,
      );
    }
    if (S.hoof === 1) d = smin(d, Math.hypot(x, (y - 0.86) * 1.1, z + 0.42) - 0.12, 0.05); // вымя
    return d - shag(x, y, z);
  };
  const m = S.R,
    hi = [S.hoof ? 0.4 * S.hoof : m * 2.6, nk[1] + S.neck[2] + 0.02, S.neck[1] + S.neck[2] + 0.02],
    lo = S.hoof ? Math.min(y0 - m * 3.4, S.legF[1] - S.leg * 0.2 - S.t[0] * 1.8) : y0 - m * 3.4,
    side = S.hoof ? 0.4 * S.hoof : m * 2.6,
    body = skinOf(trunk, [-side, lo, S.back[0][1] - ra - 0.03], hi, S.h, {
      ao: ao(trunk),
      col: C(0, 0, 0),
    });
  // голова: у кошки круглая с ушами торчком, у собаки морда вперёд
  const up = !['sand', 'dalm', 'pitch'].includes(fur), // уши торчком или висят
    snub = S.snub ? 1 : 0,
    head = (x, y, z) => {
      const X = Math.abs(x);
      let d = Math.hypot(x * (cat ? 0.98 : 1.06), y * (cat ? 1.12 : 1.06), z - m * 0.35) - m;
      d = smin(
        d,
        cat ? Math.hypot(x * 0.82, y + m * 0.32, z - m * 1.12) - m * 0.42 : seg(
          x,
          y,
          z,
          [0, -m * 0.22, m * 0.9],
          [0, -m * (0.42 - 0.06 * snub), m * (2.05 - 0.98 * snub)],
          m * (0.56 + 0.06 * snub),
          m * (0.36 + 0.14 * snub),
        ),
        m * 0.4,
      );
      d = smin(d, seg(x, y, z, [0, -m * 0.2, 0], [0, -m * 0.9, -m * 0.7], S.neck[2] * 0.92, S.neck[2]), m * 0.4);
      const ex = up ? [m * 0.6, m * 0.62, m * 0.1] : [m * 0.78, m * 0.62, m * 0.05],
        et = up ? [m * 0.82, m * 1.62, 0] : [m * 1.22, -m * 0.2, m * 0.3],
        e = Math.max(
          seg(X, y, z, ex, et, m * 0.4, m * 0.05),
          Math.abs(z - m * 0.06 - (up ? 0 : (m * 0.62 - y) * 0.2)) - m * 0.16,
        );
      return smin(d, e, m * 0.16) - shag(x, y, z);
    };
  const headG = S.pig
    ? pigHead(ao, C(0, S.head[0], S.head[1]), S.h)
    : S.hoof
    ? hoofHead(S.hoof, ao, C(0, S.head[0], S.head[1]), S.h)
    : skinOf(head, [-m * 1.65, -m * 1.9, -m * 1.6], [m * 1.65, m * 1.95, m * 2.7], S.h * 0.72, {
      ao: ao(head),
      col: C(0, S.head[0], S.head[1]),
    });
  const q = (r, x, y, z, c, sx = 1, sy = 1, sz = 1) =>
      paint(new THREE.SphereGeometry(r, 10, 8).scale(sx, sy, sz).translate(x, y, z), c),
    fx = [];
  for (const s of [-1, 1]) {
    const ey = cat ? [m * 0.42, m * 0.14, m * 1.15] : [m * 0.46, m * 0.26, m * 1.13];
    fx.push(
      q(m * (cat ? 0.2 : 0.13), s * ey[0], ey[1], ey[2], cat ? (fur === 'black' ? '#c9b233' : '#8fa04a') : '#2a170c'),
      q(
        m * (cat ? 0.1 : 0.06),
        s * ey[0] * 1.06,
        ey[1],
        ey[2] + m * (cat ? 0.13 : 0.09),
        '#050505',
        cat ? 0.6 : 1,
        1.2,
        1,
      ),
    );
  }
  fx.push(
    q(
      m * (cat ? 0.1 : 0.17),
      0,
      cat ? -m * 0.2 : -m * (0.3 - 0.12 * snub),
      cat ? m * 1.52 : m * (2.36 - 0.82 * snub),
      cat ? '#7a4a44' : '#0b0a0a',
      1.25,
      0.8,
      0.8,
    ),
  );
  // лапы: бедро, голень с лапкой
  const L = S.leg,
    up1 = (x, y, z) => seg(x, y, z, [0, 0, 0], [0, -L * 0.5, 0], S.t[0], S.t[1] * 1.1),
    low = (x, y, z) =>
      smin(
        seg(x, y, z, [0, 0, 0], [0, -L * 0.45, 0], S.t[1] * 1.05, S.t[1] * 0.85),
        Math.hypot(x, (y + L * 0.5 - S.t[2] * 0.75) * 1.25, z - S.t[2] * 0.7) - S.t[2],
        S.t[1],
      ),
    w = S.t[0] * 1.6;
  const legs = [0, 1].map((k) => {
    const Q = k ? S.legR : S.legF;
    return [
      skinOf(up1, [-w, -L * 0.58, -w], [w, w, w], S.h * 0.85, { col: C(Q[0], Q[1], Q[2]) }),
      skinOf(low, [-w, -L * 0.53, -w], [w, S.t[1] * 1.5, w + S.t[2]], S.h * 0.75, {
        col: C(Q[0], Q[1] - L * 0.5, Q[2]),
      }),
    ];
  });
  const T = S.tail,
    tails = [0, 1, 2].map((i) => {
      const a = T[2] * [1, 0.92, 0.8][i] * (cat ? 1 : 1.35),
        z = T[2] * [0.92, 0.8, 0.45][i] * (cat ? 1 : 1.35),
        f = (x, y, e) => seg(x, y, e, [0, 0, 0], [0, 0, -T[3]], a, z);
      return skinOf(f, [-a - 0.01, -a - 0.01, -T[3] - z - 0.01], [a + 0.01, a + 0.01, a + 0.01], S.h * 0.85, {
        col: C(0, T[0], T[1] - T[3] * i),
      });
    });
  // Лапы и хвост двигаются независимо, но мех у них один.
  // Каждая вершина уже в локальных координатах своего сустава.
  const parts = [...legs[0], ...legs[0], ...legs[1], ...legs[1], ...tails];
  const furGeo = merge(parts), n = furGeo.attributes.position.count;
  const joints = new Uint8Array(n * 4), weights = new Uint8Array(n * 4);
  let at = 0;
  parts.forEach((geo, bone) => {
    for (let i = 0; i < geo.attributes.position.count; i++) {
      joints[at] = bone;
      weights[at] = 255;
      at += 4;
    }
  });
  furGeo.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4));
  furGeo.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
  return {
    body,
    head: headG,
    face: S.pig ? pigFace() : S.hoof ? hoofFace(S.hoof, kind === 'goat') : merge(fx),
    furGeo,
  };
});
const furM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.6 }),
  limbM = furM.clone(),
  eyeM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18 });

function makeBird(kind, fur) {
  const S = KIND[kind], P = BIRDS(kind, fur), g = new THREE.Group(), b = new THREE.Group();
  const add = (geo, p, m = furM) => {
    const e = new THREE.Mesh(geo, m);
    p.add(e);
    return e;
  };
  g.add(b);
  add(P.body, b).castShadow = !LITE;
  const head = new THREE.Group();
  head.position.set(0, ...P.neck);
  head.userData.z = P.neck[1];
  b.add(head);
  add(P.head, head);
  add(P.face, head, eyeM);
  const legs = [-1, 1].map((s) => {
    const u = new THREE.Group(), k = new THREE.Group();
    u.position.set(s * P.hip[0], P.hip[1], P.hip[2]);
    k.position.y = -S.leg * 0.5;
    u.add(k);
    b.add(u);
    add(P.thigh, u);
    add(P.shin, k);
    return [u, k];
  });
  return { S, g, b, head, legs, tail: [] };
}
export function makeBeast(kind, fur) {
  if (KIND[kind].bird) return makeBird(kind, fur);
  const S = KIND[kind],
    P = PARTS(kind, fur),
    g = new THREE.Group(),
    b = new THREE.Group(),
    add = (geo, p, m = furM) => {
      const e = new THREE.Mesh(geo, m);
      p.add(e);
      return e;
    },
    joint = (p, x, y, z) => {
      const o = new THREE.Bone();
      o.position.set(x, y, z);
      p.add(o);
      return o;
    };
  g.add(b);
  b.rotation.order = 'YXZ';
  const skin = add(P.body, b);
  skin.castShadow = !LITE;
  const head = joint(b, 0, ...S.head);
  add(P.head, head); // в лесу голову волка переставляют на другую фигуру
  add(P.face, head, eyeM);
  const legs = [];
  for (const Q of [S.legF, S.legR]) {
    for (const s of [-1, 1]) {
      const u = joint(b, s * Q[0], Q[1], Q[2]);
      const l = joint(u, 0, -S.leg * 0.5, 0);
      legs.push([u, l]);
    }
  }
  const tail = [];
  let p = b;
  for (let i = 0; i < 3; i++) {
    const j = i ? joint(p, 0, 0, -S.tail[3]) : joint(p, 0, S.tail[0], S.tail[1]);
    tail.push(j);
    p = j;
  }
  const limbs = new THREE.SkinnedMesh(P.furGeo, limbM), bones = [...legs.flat(), ...tail];
  limbs.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  limbs.boundingSphere = new THREE.Sphere(V(0, 0.3, 0), 1.5);
  b.add(limbs);
  return { S, g, b, head, legs, tail };
}

// herd: места в деревне {hens, graze}; тогда звери живут не у дома, а всегда там, где гуляет игрок
export function makeZoo({ scene, world, nav, audio, talk, fx, say, life, api, herd = null }) {
  const r = rng(7117),
    A = api.p,
    all = [],
    cam = api.cam,
    dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    pick = (L) => L[Math.floor(Math.random() * L.length)],
    FAR = LITE ? 45 : 85;
  // дом у каждого: точка у дорожки во дворе. Кошек больше, чем собак
  const near = nav.around(...api.home, 125).map((i) => nav.N[i]).sort((a, b) => a.x - b.x || a.z - b.z),
    spot = (R0, R1) => {
      for (let i = 0; i < 60; i++) {
        const q = near[Math.floor(r() * near.length)], d = Math.hypot(q.x - api.home[0], q.z - api.home[1]);
        if (d < R0 || d > R1 || all.some((e) => Math.hypot(e.hx - q.x, e.hz - q.z) < 9)) continue;
        const k = { x: q.x + r.range(-3, 3), y: 0, z: q.z + r.range(-3, 3) };
        world.resolve(k, 0.4);
        return k;
      }
      return null;
    };
  const FARMYARD = [
    ['hen', 'rusty'],
    ['goose', 'white'],
    ['cow', 'holst'],
    ['pig', 'pink'],
    ['goose', 'white'],
    ['dog', herd?.dog || 'sand'],
    ['pig', 'spots'],
    ['rooster', 'fire'],
    ['hen', 'white'],
    ['goose', 'white'],
    ['cat', 'tabby'],
    ['cow', 'red'],
    ['pig', 'pink'],
    ['hen', 'speck'],
    ['goose', 'white'],
    ['goat', 'milk'],
    ['hen', 'rusty'],
    ['goose', 'white'],
    ['cat', 'ginger'],
    ['pig', 'pink'],
    ['hen', 'white'],
    ['dog', 'tan'],
    ['goat', 'ash'],
    ['cow', 'holst'],
  ];
  for (
    const [kind, fur, R0, R1, home] of herd
      ? [
        ...(herd.yard || []).map((q) => [q.kind, q.fur, 0, 125, { ...q, y: 0 }]),
        ...FARMYARD.slice(0, Q.by(24, 19, 12, 9)).map((q) => [...q, 0, 125]),
      ]
      : [
        ['cat', 'tabby', 0, 24],
        ['cat', 'ginger', 6, 40],
        ['dog', 'sand', 14, 55],
        ['cat', 'black', 15, 60],
        ['cat', 'cow', 20, 80],
        ['dog', 'tan', 14, 60],
        ['cat', 'tri', 30, 100],
        ['cat', 'tabby', 40, 120],
        ['dog', 'grey', 50, 120],
        ['cat', 'black', 40, 120],
        ['cat', 'ginger', 60, 125],
      ].slice(0, LITE ? 7 : 11)
  ) {
    // скотину сразу ставим в чей-нибудь двор; если рядом одни пятиэтажки, она ждёт, пока игрок дойдёт до деревни
    const h = herd && KIND[kind].label ? { x: 1e5, y: 0, z: 1e5 } : home || spot(R0, R1);
    if (!h) continue;
    const o = {
      ...makeBeast(kind, fur),
      kind,
      fur,
      home,
      hx: h.x,
      hz: h.z,
      a: r() * 6,
      v: 0,
      ph: r() * 6,
      st: 'idle',
      pose: 'sit',
      t: r.range(1, 8),
      hp: KIND[kind].hp,
      tx: h.x,
      tz: h.z,
      w: 0,
      side: 1,
      vel: V(0, 0, 0),
      k: { sit: 0, lie: 0, run: 0 },
      hy: 0,
      vox: 0,
      love: 0,
    };
    o.pos = o.g.position;
    o.pos.set(h.x, world.height(h.x, h.z, 1), h.z);
    scene.add(rigid(o.g));
    all.push(o);
    if (h.x > 9e4) o.off = true;
    life.spots.push({
      get x() {
        return o.pos.x;
      },
      get z() {
        return o.pos.z;
      },
      y: () => (o.st === 'dead' ? A.y : o.pos.y),
      rad: 1.35,
      test: () =>
        !life.load && !o.off &&
        (o.st === 'dead' ? o.rest && !o.S.heavy : o.v < 1.6 && o.st !== 'mad' && o.st !== 'fall'),
      label: () => (o.st === 'dead'
        ? 'поднять'
        : home?.tag
        ? home.tag
        : o.S.label
        ? o.S.label
        : kind === 'cat'
        ? 'погладить кота'
        : 'погладить пса'),
      act: () => (o.st === 'dead' ? lift(o) : pet(o)),
    });
  }
  const word = (o) => (o.kind === 'cat' ? 'cat' : 'dog');
  function pet(o) {
    api.pet?.(o);
    o.love = o.kind === 'cat' ? 40 : 90;
    o.st = 'idle';
    o.pose = o.kind === 'cat' ? 'sit' : 'stand';
    o.t = 6;
    o.a = Math.atan2(A.x - o.pos.x, A.z - o.pos.z);
    audio.hit(o.S.say || (o.kind === 'cat' ? 'purr' : 'pant'), o.pos);
    if (o.S.label) say(o.S.pet);
    else say(o.kind === 'cat' ? 'мурчит' : 'пёс теперь ходит за тобой');
  }
  function flee(o, x, z, t = 4) {
    if (o.st === 'dead' || o.st === 'fall' || o.st === 'held') return;
    const a = Math.atan2(o.pos.x - x, o.pos.z - z) + (Math.random() - 0.5);
    o.st = 'flee';
    o.t = t;
    o.tx = o.pos.x + Math.sin(a) * 40;
    o.tz = o.pos.z + Math.cos(a) * 40;
  }
  // досталось: летит, а если жизнь кончилась, не встаёт
  function hurt(o, dmg, vx, vy, vz, mine = true) {
    if (o.st === 'held' || o.off) return;
    const dead = o.st === 'dead';
    if (!dead) o.hp -= dmg;
    o.vel.set(vx, vy, vz);
    o.love = 0;
    o.side = Math.random() < 0.5 ? 1 : -1;
    o.spin = (Math.random() - 0.5) * 9;
    if (dead) {
      o.rest = false;
      return;
    }
    audio.hit(o.S.cry || (o.kind === 'cat' ? 'yowl' : 'yelp'), o.pos);
    if (o.hp <= 0) {
      o.st = 'dead';
      o.rest = false;
      o.t = 0;
      o.roll = 0;
    } else {
      o.st = 'fall';
      o.t = 0;
    }
    if (mine) {
      for (const e of all) {
        if (e !== o && dist(e.pos, o.pos) < 16) {
          if (e.kind === 'dog' && o.kind === 'dog') {
            e.st = 'mad';
            e.t = 9;
            e.cd = 0.6;
          } else flee(e, o.pos.x, o.pos.z);
        }
      }
      const f = life.folk.filter((q) =>
        !q.gone && !q.down && !q.mood && !q.task && dist(q.g.position, o.pos) < 13
      ).sort((a, b) =>
        dist(a.g.position, o.pos) - dist(b.g.position, o.pos)
      )[0];
      if (f) {
        talk.over(
          f,
          pick(
            o.S.label
              ? ['Ты что творишь, ирод!', 'Это ж чужая скотина!', 'Хозяйка узнает, вилами проткнёт!']
              : o.kind === 'cat'
              ? ['Ты что творишь, живодёр!', 'Кошку-то за что?!', 'Ирод! Я патруль зову!']
              : ['Живодёр! Собака чем виновата?', 'Не тронь пса, гад!', 'Совсем озверели…'],
          ),
        );
        if (o.hp <= 0) api.crime?.('hit', o.pos, null);
      }
    }
  }
  function lift(o) {
    o.st = 'held';
    life.load = {
      beast: o,
      toss(d, k) {
        o.st = 'dead';
        o.rest = false;
        o.vel.set(d.x * k, d.y * k + 2.2, d.z * k);
        o.spin = (Math.random() - 0.5) * 14;
        life.load = null;
      },
    };
    say('клик или E: швырнуть');
  }
  const reset = (o) => {
    o.st = 'idle';
    o.pose = 'sit';
    o.t = 5;
    o.hp = o.S.hp;
    o.pos.set(o.hx, world.height(o.hx, o.hz, 1), o.hz);
    o.b.rotation.set(0, 0, 0);
    o.b.position.set(0, 0, 0);
    o.v = 0;
    o.roll = 0;
  };
  function move(o, x, z, sp, dt) {
    const dx = x - o.pos.x, dz = z - o.pos.z, D = Math.hypot(dx, dz), want = Math.atan2(dx, dz) + o.w;
    let da = want - o.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    o.a += clamp(da, -dt * 7, dt * 7);
    o.v += (sp - o.v) * Math.min(1, dt * (sp > o.v ? 6 : 9));
    const q = { x: o.pos.x + Math.sin(o.a) * o.v * dt, y: o.pos.y, z: o.pos.z + Math.cos(o.a) * o.v * dt };
    world.resolve(q, o.S.r);
    const real = Math.hypot(q.x - o.pos.x, q.z - o.pos.z) / Math.max(dt, 1e-4);
    if (o.v > 0.3 && real < o.v * 0.45) o.w = clamp(o.w + o.side * dt * 5, -2.4, 2.4);
    else o.w *= Math.exp(-dt * 1.5);
    o.pos.x = q.x;
    o.pos.z = q.z;
    return D;
  }
  // волк: кружит, пока стая не соберётся, потом бросается
  function hunt(o, dt) {
    const D = dist(o.pos, A), same = Math.abs(A.y - o.pos.y) < 2.5;
    o.t -= dt;
    if ((o.vox -= dt) < 0) {
      o.vox = 9 + Math.random() * 16;
      audio.wild(Math.random() < 0.5 && D > 14 ? 'howl' : 'growl', o.pos);
    }
    if (o.st === 'flee') {
      move(o, o.tx, o.tz, o.S.run, dt);
      if (o.t < 0) o.st = 'idle';
      return;
    }
    if (!same || life.ride || D > 60) {
      move(o, o.pos.x + Math.sin(o.a), o.pos.z + Math.cos(o.a), 0, dt);
      return;
    }
    o.ring = (o.ring ?? 7) - dt;
    if (o.ring > 0 || D > 22) {
      const a = Math.atan2(o.pos.x - A.x, o.pos.z - A.z) + o.side * 0.5, R = D > 22 ? 4 : 11;
      move(o, A.x + Math.sin(a) * R, A.z + Math.cos(a) * R, D > 16 ? S0(o) : 2.9, dt);
      return;
    }
    const d = move(o, A.x, A.z, D > 0.95 ? S0(o) : 0, dt);
    if ((o.cd = (o.cd || 0) - dt) < 0 && d < 1.3) {
      o.cd = 1.2;
      audio.hit('growl', o.pos);
      api.bite((A.x - o.pos.x) / (d || 1), (A.z - o.pos.z) / (d || 1), true);
      if (Math.random() < 0.5) o.ring = 2.5 + Math.random() * 3;
    }
  }
  const S0 = (o) => o.S.run * 0.92;
  function brain(o, dt) {
    if (o.wolf) return hunt(o, dt);
    const D = dist(o.pos, A), same = Math.abs(A.y - o.pos.y) < 2.5, cat = o.kind === 'cat' || !!o.S.bird, S = o.S;
    o.t -= dt;
    o.love = Math.max(0, o.love - dt);
    if ((o.vox -= dt) < 0) {
      o.vox = 14 + Math.random() * 30;
      if (D < 22) audio.hit(S.say || (cat ? 'meow' : 'bark'), o.pos);
    }
    if (
      same && o.st !== 'mad' && o.love <= 0 && o.st !== 'flee' &&
      ((D < (S.hoof ? 1.6 : cat ? 4.5 : 2.4) && api.speed() > 3.4) ||
        (D < 9 && life.ride && Math.abs(life.ride.v || 0) > 4))
    ) flee(o, A.x, A.z, cat ? 3 : 1.6);
    if (o.st === 'mad') {
      const d = move(o, A.x, A.z, D > 0.95 ? S.run : 0, dt);
      if ((o.cd -= dt) < 0 && d < 1.25 && same) {
        o.cd = 1.1;
        audio.hit(S.say || 'growl', o.pos);
        api.bite((A.x - o.pos.x) / (d || 1), (A.z - o.pos.z) / (d || 1));
      }
      if (o.t < 0 || !same || D > 30 || life.ride) {
        o.st = 'idle';
        o.t = 1;
      }
      return;
    }
    if (o.st === 'flee') {
      move(o, o.tx, o.tz, S.run, dt);
      if (o.t < 0) {
        o.st = 'idle';
        o.pose = 'stand';
        o.t = 2 + Math.random() * 3;
      }
      return;
    }
    if ((!cat || S.bird) && S.hoof !== 1 && o.love > 0 && same && D > 2.6) {
      move(o, A.x, A.z, D > 6 ? S.run * 0.85 : 2.6, dt);
      o.st = 'idle';
      o.pose = 'stand';
      o.t = 1.5;
      return;
    }
    if (o.st === 'go') {
      // На прогулке шаг короче радиуса зверя, чтобы не прошёл через ограду.
      // Дробим только движение, решение и позу обновляем один раз.
      const count = Math.ceil(dt / 0.1);
      let d;
      for (let i = 0; i < count; i++) {
        d = move(o, o.tx, o.tz, S.walk, dt / count);
        if (d < 0.35) break;
      }
      if (d < 0.35 || o.t < 0) {
        o.st = 'idle';
        o.pose = pick(
          S.bird
            ? ['graze', 'graze', 'stand', 'lie']
            : S.poses
            ? S.poses
            : cat
            ? ['sit', 'sit', 'stand', 'lie']
            : ['stand', 'sit', 'lie'],
        );
        o.t = S.bird ? 2 + Math.random() * 7 : 4 + Math.random() * (S.hoof ? 22 : 14);
      }
      return;
    }
    o.v *= Math.exp(-dt * 8);
    if (o.t < 0) {
      const a = Math.random() * 6.28,
        R = (S.bird ? 4 : S.hoof ? 6 : cat ? 7 : o.home ? 5 : 13) * Math.random(),
        q = { x: o.hx + Math.cos(a) * R, y: 0, z: o.hz + Math.sin(a) * R };
      world.resolve(q, 0.35);
      o.st = 'go';
      o.tx = q.x;
      o.tz = q.z;
      o.t = 16;
    }
  }
  const ease = (o, k, v, dt, s = 6) => {
    o.k[k] += (v - o.k[k]) * Math.min(1, dt * s);
  };
  function show(o, dt, t) {
    if (o.S.bird) {
      o.pos.y += (world.height(o.pos.x, o.pos.z, o.pos.y + 0.5) - o.pos.y) * Math.min(1, dt * 16);
      return showBird(o, dt, t, ease);
    }
    const { S, legs, tail, head, b } = o,
      cat = o.kind === 'cat',
      still = o.v < 0.12 && o.st === 'idle',
      m = clamp(o.v / S.walk, 0, 1),
      run = clamp((o.v - S.walk * 2) / 2, 0, 1);
    ease(o, 'sit', still && !S.hoof && o.pose === 'sit' ? 1 : 0, dt);
    ease(o, 'lie', still && o.pose === 'lie' ? 1 : 0, dt, 4);
    ease(o, 'run', run, dt, 8);
    o.eat = (o.eat || 0) + ((still && o.pose === 'graze' ? 1 : 0) - (o.eat || 0)) * Math.min(1, dt * 2);
    const s = o.k.sit, l = o.k.lie, q = o.k.run, h = world.height(o.pos.x, o.pos.z, o.pos.y + 0.5);
    o.pos.y += (h - o.pos.y) * Math.min(1, dt * 16);
    o.ph += dt * (q > 0.5 ? 15 : (o.v / S.leg) * 1.75);
    const A0 = 0.5 * m * (1 - q);
    b.rotation.set(-0.62 * s + Math.sin(o.ph) * 0.13 * q, 0, 0);
    b.position.set(
      0,
      -S.leg * 0.33 * s - (S.back[1][0] - S.back[1][2] - 0.012) * l + Math.abs(Math.sin(o.ph)) * S.leg * 0.16 * q +
        Math.abs(Math.sin(o.ph * 1)) * 0.006 * m,
      s * S.leg * 0.1,
    );
    o.g.rotation.set(0, o.a, 0);
    legs.forEach(([u, k], i) => {
      const back = i > 1,
        p = o.ph + (i === 0 || i === 3 ? 0 : Math.PI),
        w = Math.sin(p) * A0,
        gal = Math.sin(o.ph + (back ? 2.4 : 0) + (i % 2) * 0.5) * 0.95 * q;
      const rx = back ? -1.05 * s - 1.3 * l : 0.62 * s + 1.05 * l;
      u.rotation.set(rx - w - gal - (back ? -0.22 : 0.06) * (1 - s - l), 0, 0);
      k.rotation.set(
        (back ? 1.95 * s + 2.7 * l - 0.42 * (1 - s - l) : -2.55 * l + 0.1 * (1 - l - s)) +
          Math.max(0, Math.cos(p)) * 0.75 * m * (1 - q) * (back ? -0.55 : 1) +
          Math.max(0, Math.cos(o.ph + (back ? 2.4 : 0))) * 0.9 * q,
        0,
        0,
      );
    });
    let y = 0, x = 0;
    const D = dist(o.pos, A);
    if (D < 7 && o.st === 'idle' && !S.hoof) {
      const a = Math.atan2(A.x - o.pos.x, A.z - o.pos.z) - o.a, e = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(e) < 2) {
        y = clamp(e, -1.1, 1.1);
        x = -clamp(1.2 / Math.max(D, 1), 0, 0.6);
      }
    } else if (still) y = Math.sin(o.ph * 0.2 + t * 0.35) * 0.6;
    o.hy += (y - o.hy) * Math.min(1, dt * 5);
    head.rotation.set(x * 0.8 + 0.5 * s - q * 0.15 + Math.sin(o.ph * 2) * 0.03 * m, o.hy, 0, 'YXZ');
    if (S.hoof) { // щиплет траву, хвостом гоняет мух
      const e = o.eat;
      head.rotation.set(
        1.28 * e + Math.sin(t * 2.6 + o.hx) * 0.05 * e + 0.12 * (1 - e) + Math.sin(o.ph * 2) * 0.03 * m,
        o.hy * (1 - e) + Math.sin(t * 0.5 + o.hz) * 0.25 * e,
        0,
        'YXZ',
      );
      const fly1 = Math.sin(t * 0.8 + o.hx) > 0.5 ? Math.sin(t * 7) * 0.7 : 0.06;
      tail.forEach((j, i) => j.rotation.set(i ? 0.03 : -1.38, 0, fly1 * (i ? 0.5 : 0.6)));
      return;
    }
    const wag = !cat && (o.love > 0 || (D < 6 && still))
      ? Math.sin(t * 15) * 0.55
      : Math.sin(t * (cat ? 1.3 : 2) + o.hx) * 0.22;
    tail.forEach((j, i) =>
      j.rotation.set(
        cat
          ? (s ? -0.55 * s + (i ? 0.5 * s : 0) : i ? 0.32 : -0.35 + 0.5 * m) - q * 0.1
          : (i ? 0.42 : 0.75) - q * 0.4 - s * 0.9 * (i ? 0 : 1),
        wag * (i ? 0.6 : 1),
        0,
      )
    );
  }
  function fly(o, dt, t) { // кувыркается, падает на бок, обмякает
    const dead = o.st === 'dead';
    o.t += dt;
    if (o.rest) {
      if (o.t > 70 && dist(o.pos, A) > 26 && dist(o.pos, cam) > 26 && Math.hypot(o.hx - A.x, o.hz - A.z) > 22) reset(o);
      return;
    }
    const p = o.pos, v = o.vel;
    v.y -= 11 * dt;
    const q = { x: p.x + v.x * dt, y: p.y, z: p.z + v.z * dt }, x1 = q.x, z1 = q.z;
    world.resolve(q, o.S.r * 0.8);
    if (Math.hypot(q.x - x1, q.z - z1) > 0.004) {
      v.x *= -0.35;
      v.z *= -0.35;
    }
    p.x = q.x;
    p.z = q.z;
    p.y += v.y * dt;
    const h = world.height(p.x, p.z, p.y + 0.3);
    let on = false;
    if (p.y <= h) {
      p.y = h;
      if (v.y < -2.4) {
        audio.hit('fall', p);
        v.y *= -0.28;
      } else v.y = 0;
      const f = Math.exp(-dt * 6);
      v.x *= f;
      v.z *= f;
      o.spin *= f;
      on = true;
    }
    o.a += o.spin * dt;
    o.roll = (o.roll || 0) + ((dead ? 1.5 : 0) - (o.roll || 0)) * Math.min(1, dt * 7);
    o.g.rotation.set(0, o.a, 0);
    const air = on ? 0 : 1;
    o.b.rotation.set(air * o.spin * 0.12, 0, o.side * o.roll);
    o.b.position.set(
      o.side * Math.sin(o.roll) * o.S.back[1][0],
      o.roll > 0.2 ? Math.sin(o.roll) * o.S.back[2][2] * 0.85 - (1 - Math.cos(o.roll)) * 0 : 0,
      0,
    );
    o.legs.forEach(([u, k], i) => {
      u.rotation.set((i > 1 ? 0.35 : -0.4) + Math.sin(o.t * 13 + i * 2) * 0.35 * air, 0, 0);
      k.rotation.set(i > 1 ? -0.3 : 0.35, 0, 0);
    });
    o.head.rotation.set(0.3, 0.2 * o.side, 0);
    o.tail.forEach((j) => j.rotation.set(-0.12, 0.25 * o.side, 0));
    if (on && Math.hypot(v.x, v.z) < 0.15 && o.t > 0.5) {
      if (dead) { if (o.roll > 1.45) o.rest = true; }
      else {
        o.b.rotation.set(0, 0, 0);
        o.b.position.set(0, 0, 0);
        o.roll = 0;
        o.st = 'idle';
        if ((o.kind === 'dog' && !o.wolf) || o.S.mean) {
          o.st = 'mad';
          o.t = 9;
          o.cd = 0.5;
        } else flee(o, A.x, A.z, 5);
      }
    }
  }
  // деревня большая, а зверей немного: кто остался далеко за спиной, появляется в ближнем дворе, но не на глазах
  let moveT = 0, lastX = 1e9, lastZ = 1e9;
  const away = (x, z) => {
    const dx = x - cam.x, dz = z - cam.z, d = Math.hypot(dx, dz), a = api.yaw();
    return d > FAR || (dx * -Math.sin(a) + dz * -Math.cos(a)) / (d || 1) < 0.3;
  };
  const wander = (dt) => {
    if ((moveT -= dt) > 0) return;
    moveT = 0.3;
    const jump = Math.hypot(A.x - lastX, A.z - lastZ) > 110;
    lastX = A.x;
    lastZ = A.z;
    for (const o of all) {
      if (o.wolf || o.home || o.love > 0 || o.st === 'held' || o.st === 'mad' || dist(o.pos, A) < FAR + 25) continue;
      if (o.g.visible && !o.off && !jump) continue;
      const mate = o.S.bird &&
        all.find((e) => e !== o && !!e.S.goose === !!o.S.goose && e.S.bird && dist(e.pos, A) < 70);
      const L = o.S.label
        ? herd.near(o.S.pig ? 'pigs' : o.S.hoof ? 'graze' : 'hens', A.x, A.z, 75)
        : nav.around(A.x, A.z, 75).map((i) => nav.N[i]);
      const q = mate && Math.random() < 0.8
        ? { x: mate.hx + Math.random() * 4 - 2, z: mate.hz + Math.random() * 4 - 2 }
        : L[Math.floor(Math.random() * L.length)];
      if (!q) continue;
      const d = dist(q, A);
      if (d < (jump ? 9 : 26) || (!jump && !away(q.x, q.z))) continue;
      if (all.some((e) => e !== o && dist(e.pos, q) < (o.S.bird ? 0.7 : o.S.pig ? 1.5 : 6))) continue;
      const k = { x: q.x, y: 0, z: q.z };
      world.resolve(k, o.S.r + 0.1);
      if (dist(k, q) > 1.5) continue;
      o.hx = o.tx = k.x;
      o.hz = o.tz = k.z;
      o.off = false;
      reset(o);
      o.pose = o.S.poses || o.S.bird ? 'graze' : 'sit';
      o.a = Math.random() * 6.28;
      o.cadence = null;
      if (!jump) return;
    }
  };
  const zoo = {
    all,
    // стая заводится один раз, прячется и выпускается по команде леса
    wolves(n) {
      return Array.from({ length: n }, () => {
        const o = {
          ...makeBeast('dog', 'wolf'),
          kind: 'dog',
          fur: 'wolf',
          wolf: true,
          off: true,
          hx: 0,
          hz: 0,
          a: 0,
          v: 0,
          ph: r() * 6,
          st: 'idle',
          pose: 'stand',
          t: 1,
          hp: 70,
          tx: 0,
          tz: 0,
          w: 0,
          side: r() < 0.5 ? 1 : -1,
          vel: V(0, 0, 0),
          k: { sit: 0, lie: 0, run: 0 },
          hy: 0,
          vox: 3,
          love: 0,
        };
        for (const s of [-1, 1]) {
          const e = new THREE.Mesh(
            new THREE.SphereGeometry(0.0095, 8, 6),
            new THREE.MeshBasicMaterial({ color: '#ffd45a', fog: false }),
          );
          e.position.set(s * 0.034, 0.024, 0.064);
          o.head.add(e);
        }
        o.g.scale.setScalar(1.22);
        o.pos = o.g.position;
        o.pos.set(1e5, 0, 1e5);
        o.g.visible = false;
        scene.add(rigid(o.g));
        all.push(o);
        return o;
      });
    },
    release(L, at) {
      L.forEach((o, i) => {
        const q = { x: at.x + i * 1.6, y: at.y, z: at.z + (i % 2) * 1.8 };
        world.resolve(q, 0.4);
        Object.assign(o, {
          off: false,
          st: 'idle',
          hp: 70,
          v: 0,
          roll: 0,
          rest: false,
          ring: 6 + i * 2.2,
          vox: 1 + i * 3,
        });
        o.b.rotation.set(0, 0, 0);
        o.b.position.set(0, 0, 0);
        o.pos.set(q.x, world.height(q.x, q.z, 2), q.z);
      });
    },
    withdraw(L) {
      for (const o of L) {
        if (o.st === 'held') continue;
        o.off = true;
        o.pos.set(1e5, 0, 1e5);
        o.g.visible = false;
      }
    },
    hurt,
    flee,
    // кто под лучом: для ствола, бутылки и плевка
    ray(disc, Y, take, dir, max) {
      for (const o of all) {
        if (o.st === 'held' || !o.g.visible) continue;
        const t = disc(o.pos.x, o.pos.z, o.S.r * 1.25);
        if (t < 0 || t >= max()) continue;
        const y = Y(t) - o.pos.y;
        if (y > -0.05 && y < (o.st === 'dead' ? o.S.top * 0.45 : o.S.top)) take(t, dir.clone().negate(), 'beast', o);
      }
    },
    near(eye, dir, reach) {
      let b = null;
      const L = Math.hypot(dir.x, dir.z) || 1;
      for (const o of all) {
        if (o.st === 'held') continue;
        const dx = o.pos.x - eye.x, dz = o.pos.z - eye.z, d = Math.hypot(dx, dz) || 0.01;
        if (
          d < reach && eye.y - o.pos.y < 2.4 && eye.y > o.pos.y - 0.5 &&
          (d < 0.5 || (dx * dir.x + dz * dir.z) / d / L > 0.6) && (!b || d < b.d)
        ) b = { d, o };
      }
      return b?.o;
    },
    blast(c, R, k) {
      for (const o of all) {
        const dx = o.pos.x - c.x, dz = o.pos.z - c.z, d = Math.hypot(dx, dz) || 0.5;
        if (d > R || Math.abs(o.pos.y - c.y) > 3) {
          if (d < R + 25) flee(o, c.x, c.z, 5);
          continue;
        }
        const f = 1 - d / R;
        hurt(o, 90 * f * k, (dx / d) * 9 * f, 3 + 5 * f, (dz / d) * 9 * f);
      }
    },
    scare(x, z, R) {
      for (const o of all) if (o.st !== 'mad' && Math.hypot(o.pos.x - x, o.pos.z - z) < R) flee(o, x, z, 4);
    },
    blood(o) {
      api.gore(V(o.pos.x, o.pos.y + o.S.top * 0.5, o.pos.z), V(o.vel.x || 0.1, 0, o.vel.z));
    },
    update(dt, t) {
      if (herd) wander(dt);
      const car = life.ride?.car && !life.seat ? life.ride : null;
      for (const o of all) {
        if (o.off) continue;
        const d = dist(o.pos, cam);
        o.g.visible = d < FAR;
        if (o.st === 'held') {
          o.cadence = null;
          const P = api.grip();
          o.pos.set(P.x, P.y - o.S.back[1][0], P.z);
          o.a = api.yaw() + Math.PI / 2;
          o.g.rotation.set(0, o.a, 0);
          o.b.rotation.set(0, 0, 0.25);
          o.b.position.set(0, 0, 0);
          o.legs.forEach(([u, k]) => {
            u.rotation.set(0, 0, 0);
            k.rotation.set(0.1, 0, 0);
          });
          o.head.rotation.set(0.9, 0, 0);
          o.g.visible = true;
          continue;
        }
        if (car && Math.abs(car.v) > 2 && o.st !== 'dead') {
          const dx = o.pos.x - car.pos.x,
            dz = o.pos.z - car.pos.z,
            s = Math.sin(car.a),
            c = Math.cos(car.a),
            u = dx * s + dz * c,
            w = -dx * c + dz * s;
          if (Math.abs(w) < car.S.W + 0.15 && u < car.S.f + 0.3 && u > car.S.r && Math.abs(o.pos.y - car.pos.y) < 1.2) {
            hurt(o, Math.abs(car.v) * 9, s * car.v * 0.9, 2.2, c * car.v * 0.9);
            zoo.blood(o);
            audio.hit('thump', o.pos);
          }
        }
        if (o.st === 'fall' || o.st === 'dead') {
          o.cadence = null;
          fly(o, dt, t);
          continue;
        }
        if (!adaptive && d > FAR * 1.6 && o.st === 'idle') continue;
        const calm = !o.wolf && !o.love && (o.st === 'idle' || o.st === 'go');
        const step = adaptive ? tick(o, calm ? interval(api, o.pos) : 0, dt) : dt;
        if (!step) continue;
        brain(o, step);
        if (o.st !== 'fall' && o.st !== 'dead') show(o, step, t);
      }
    },
  };
  return zoo;
}
