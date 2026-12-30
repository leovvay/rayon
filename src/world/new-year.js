import * as THREE from 'three';
import { box, merge, paint, rng, rod } from '../core/utils.js';
import { Q } from '../core/quality.js';
import { S } from '../core/seasons.js';
import { matte } from '../render/matte.js';
import { N } from './daytime.js';
import { spruce } from './nature.js';
import { rigid } from './terrain.js';
import { partyAt } from './corner-shop.js';

// Новый год: зимой в районе стоят наряженные ёлки, на живых елях и на гастрономе висят гирлянды, у ёлок снеговики.
// В другое время года ничего этого нет, и видеокарта про него не знает.
const HUES = [[1, 0.16, 0.1], [1, 0.62, 0.12], [0.16, 0.9, 0.25], [0.16, 0.42, 1], [0.95, 0.2, 0.8]],
  WARM = [1, 0.66, 0.28];
// свет гирлянд на снегу под ёлкой: круг лежит по склону, поэтому сетка мелкая
const poolGeometry = () => new THREE.RingGeometry(0.01, 5.5, 28, 7).rotateX(-Math.PI / 2).translate(0, 0.07, 0);
const poolMaterial = (u) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    uniforms: { uNi: N.n, uT: u.uT },
    vertexShader:
      'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * relV(modelMatrix * vec4(position, 1.)); }',
    fragmentShader:
      `uniform float uNi, uT; varying vec2 vP; void main() { float r = length(vP) / 5.5, a = atan(vP.y, vP.x);
      vec3 c = mix(vec3(1., .5, .2), vec3(.35, .5, 1.), .5 + .5 * sin(a * 2. + uT * .5)); c = mix(c, vec3(1., .25, .3), .35 + .35 * sin(a * 3. - uT * .7));
      gl_FragColor = vec4(c * pow(max(0., 1. - r), 2.) * .3 * uNi, 1.); }`,
  });
const H0 = 8; // рост ёлки в своих метрах, дальше её тянут масштабом

// лампочки точками: ядро непрозрачное, вокруг свечение
function bulbs(L, own) {
  const g = new THREE.BufferGeometry(), n = L.length, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
  const A = new Float32Array(n * 2);
  L.forEach(([x, y, z, c, r, ph], i) => {
    P.set([x, y, z], i * 3);
    C.set(c, i * 3);
    A.set([r, ph], i * 2);
  });
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('aC', new THREE.BufferAttribute(C, 3));
  g.setAttribute('aA', new THREE.BufferAttribute(A, 2));
  g.computeBoundingSphere();
  return own ? new THREE.Points(g, own) : g;
}
const lampMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    uniforms: { uNi: N.n, uPx: { value: 700 }, uT: { value: 0 } },
    // ph: целая часть это номер нитки, дробная место на ней; по нитке бежит волна
    vertexShader: `attribute vec3 aC; attribute vec2 aA; uniform float uNi, uPx, uT; varying vec3 vC; varying float vK;
      void main() { vec4 v = relV(modelMatrix * vec4(position, 1.)); float d = -v.z; v.xyz *= 1. - min(.22 / max(d, .5), .5);
        float w = .5 + .5 * sin(uT * 1.7 - fract(aA.y) * 18. + floor(aA.y) * 2.1); vC = aC * (.35 + 1.05 * w * w);
        float s = aA.x * uPx / max(d, .3); vK = (.4 + .6 * uNi) * min(1., s / 3.) * exp(-d * d * .00001);
        gl_PointSize = clamp(s, 3., 160.); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float uNi; varying vec3 vC; varying float vK;
      void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; float core = smoothstep(.2, .1, r);
        vec3 c = vC * (core * (1.1 + uNi) + exp(-r * 5.) * (1. - r) * (.15 + .9 * uNi)) + vec3(.5) * smoothstep(.1, .02, r) * vC;
        gl_FragColor = vec4(c * vK, core * vK * .8); }`,
  });

// нитки по ёлке: спираль от низа к макушке. wide: ширина кроны от роста, y0: где начинаются ветки
const spiral = (H, wide, y0, turns, n, size, seed) => {
  const r = rng(seed), L = [];
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < n; i++) {
      const u = 1 - Math.sqrt(1 - (i + r() * 0.5) / n), y = y0 + (H - 0.35 - y0) * u, a = u * turns * 6.283 + k * 3.14;
      const R = (H * wide * Math.pow(1 - y / H, 0.82) + 0.2) * r.range(0.86, 1.02), c = HUES[(i + k * 2) % HUES.length];
      L.push([Math.cos(a) * R, y - R * 0.16, Math.sin(a) * R, c, size, k + (i / n) * 0.999]);
    }
  }
  return L;
};
// шары, звезда, крестовина и подарки под ёлкой
function toys() {
  const r = rng(77),
    L = [],
    ball = (x, y, z, s, c) => L.push(paint(new THREE.SphereGeometry(s, 9, 7).translate(x, y, z), c));
  const col = ['#b3201c', '#c9992a', '#2c5fa8', '#b8bcc2', '#8a1f5c', '#b3201c', '#c9992a'];
  for (let i = 0; i < (Q.lite ? 34 : 58); i++) {
    const u = 1 - Math.sqrt(1 - (i + 0.4) / 58), y = 0.75 + (H0 - 1.5) * u, a = i * 2.4;
    const R = (H0 * 0.24 * Math.pow(1 - y / H0, 0.82) + 0.2) * r.range(0.8, 0.96);
    ball(Math.cos(a) * R, y - R * 0.3 - 0.05, Math.sin(a) * R, r.range(0.07, 0.11), col[i % 7]);
  }
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = i * 0.6283, q = i % 2 ? 0.13 : 0.34;
    star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * q, Math.cos(a) * q);
  }
  L.push(paint(
    new THREE.ExtrudeGeometry(star, {
      depth: 0.05,
      bevelEnabled: true,
      bevelSize: 0.02,
      bevelThickness: 0.03,
      bevelSegments: 1,
    })
      .translate(0, H0 + 0.12, -0.025),
    '#c4201a',
  ));
  for (const a of [0, 1.57]) L.push(box(1.5, 0.1, 0.14, 0, 0.05, 0, '#5b4630', 0, a));
  const gift = ['#a8242a', '#2d6b46', '#2f558f', '#c79a35', '#7c3a78', '#d8d5cc'],
    band = ['#e2c65a', '#d8d5cc', '#c4201a'];
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + r.range(-0.2, 0.2), d = r.range(1.1, 1.9), w = r.range(0.28, 0.5), h = r.range(0.2, 0.42);
    const t = r() * 3, x = Math.cos(a) * d, z = Math.sin(a) * d, c = band[i % 3];
    L.push(box(w, h, w * 0.8, x, h / 2, z, gift[i % 6], 0, t));
    L.push(
      box(w + 0.012, h + 0.012, 0.05, x, h / 2, z, c, 0, t),
      box(0.05, h + 0.012, w * 0.8 + 0.012, x, h / 2, z, c, 0, t),
    );
    for (const e of [-1, 1]) {
      L.push(
        paint(
          new THREE.TorusGeometry(0.05, 0.014, 4, 9).translate(e * 0.05, h + 0.045, 0).rotateY(t).translate(x, 0, z),
          c,
        ),
      );
    }
  }
  return merge(L);
}
// снеговик: три кома, морковка, угольки, ведро на голове, руки из веток и шарф
function snowman() {
  const L = [],
    white = '#dfe5ea',
    B = (s, y, k = 0.92) => L.push(paint(new THREE.SphereGeometry(s, 18, 13).scale(1, k, 1).translate(0, y, 0), white));
  B(0.52, 0.42);
  B(0.37, 1.09);
  B(0.255, 1.58, 0.98);
  const dot = (s, x, y, z) => L.push(paint(new THREE.SphereGeometry(s, 7, 5).translate(x, y, z), '#17181a'));
  for (const x of [-0.085, 0.085]) dot(0.028, x, 1.64, 0.226);
  for (let i = -2; i <= 2; i++) dot(0.015, i * 0.042, 1.475 + i * i * 0.009, 0.236);
  for (const y of [0.95, 1.08, 1.21]) dot(0.03, 0, y, 0.36 - Math.abs(y - 1.08) * 0.25);
  L.push(paint(new THREE.ConeGeometry(0.034, 0.26, 8).rotateX(1.62).translate(0, 1.57, 0.36), '#c8621c'));
  L.push(paint(new THREE.CylinderGeometry(0.15, 0.2, 0.25, 14).rotateZ(-0.12).translate(0.02, 1.91, 0), '#7d8a90'));
  L.push(paint(new THREE.TorusGeometry(0.235, 0.05, 7, 20).rotateX(1.57).translate(0, 1.365, 0), '#a3262a'));
  L.push(box(0.11, 0.42, 0.04, 0.15, 1.14, 0.345, '#a3262a', -0.2));
  for (const e of [-1, 1]) {
    L.push(rod([e * 0.3, 1.16, 0], [e * 0.82, 1.5, 0.08], 0.017, '#4b3826', 0.011, 5));
    for (const [x, y] of [[0.96, 1.52], [0.9, 1.66], [0.8, 1.68]]) {
      L.push(rod([e * 0.78, 1.475, 0.075], [e * x, y, 0.1], 0.009, '#4b3826', 0.006, 4));
    }
  }
  return merge(L);
}

// trees: деревья двора, city: город, free(x, z, r): место пустое, home: где искать место во дворе
export function newYear({ scene, T, world, G, trees, city, free, home, px }) {
  const all = new THREE.Group(), list = [], solids = [];
  scene.add(all);
  const glow = lampMaterial(), prop = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  const fir = spruce(4242, H0, Q.weak, 0.24, Q.weak ? 17 : 24);
  const needle = new THREE.MeshStandardMaterial({
    map: T.spruce,
    alphaTest: 0.42,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 1,
    vertexColors: true,
  });
  // хвоя та же, что в лесу, но зеленее, и снега на ней меньше: ёлку недавно привезли
  needle.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\nfloat sw = clamp((diffuseColor.b - diffuseColor.g * 1.15) * 2.2, 0., 1.); diffuseColor.rgb = mix(vec3(.035, .085, .035) * (.8 + diffuseColor.g * 6.), vec3(.42, .44, .46), sw * .55) * step(.02, sw) + diffuseColor.rgb * vec3(.9, 1.25, .9) * step(sw, .02);\n',
    ).replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    );
    matte(s);
  };
  needle.customProgramCacheKey = () => 'fir';
  const bark = new THREE.MeshStandardMaterial({ map: T.pineBark.map, color: '#8d8478', roughness: 1 });
  const dress = toys(),
    man = snowman(),
    few = Q.by(1, 0.75, 0.6, 0.5),
    poolG = poolGeometry(),
    poolM = poolMaterial(glow.uniforms);
  const thread = bulbs([...spiral(H0, 0.24, 0.55, 7, Math.round(120 * few), 0.34, 5), [
    0,
    H0 + 0.12,
    0.1,
    [1, 0.2, 0.12],
    1.5,
    0.3,
  ]]);
  const wild = bulbs(spiral(H0, 0.2, 0.7, 6, Math.round(100 * few), 0.42, 9));
  const put = (geo, mat, x, z, s, a, see) => {
    const m = geo === thread || geo === wild ? new THREE.Points(geo, mat) : new THREE.Mesh(geo, mat);
    m.position.set(x, G.height(x, z), z);
    m.rotation.y = a;
    m.scale.setScalar(s);
    m.visible = false;
    if (m.isPoints) m.renderOrder = 7;
    else m.receiveShadow = true;
    m.userData.live = true;
    all.add(geo === poolG ? m : rigid(m));
    list.push({ m, x, z, see: see * see });
  };
  const place = [];
  const tree = (x, z, h) => {
    const s = h / H0, a = x * 1.3 + z;
    put(fir.trunk, bark, x, z, s, a, 120);
    put(fir.leaf, needle, x, z, s, a, 330);
    put(dress, prop, x, z, s, a, Q.by(130, 90, 70, 50));
    put(thread, glow, x, z, s, a, 420);
    put(poolG, poolM, x, z, s, a, 110);
    solids.push([x, z, 0.75 * s]);
    place.push([x, z, h]);
  };
  const friend = (x, z, tx, tz) => {
    put(man, prop, x, z, 1, Math.atan2(tx - x, tz - z), 90);
    solids.push([x, z, 0.42]);
  };
  // место рядом с точкой, где ни дерева, ни машины, ни стены
  const near = ([x0, z0], r) => {
    for (let i = 0; i < 900; i++) {
      const a = i * 2.4, d = Math.sqrt(i) * 1.1, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d;
      if (free(x, z, r)) return [x, z];
    }
    return null;
  };
  // ── двор: большая ёлка напротив подъездов ──
  const yard = near(home, 1.85);
  if (yard) {
    tree(...yard, 9.5);
    const q = near([yard[0] + 3.6, yard[1] + 2.4], 0.8);
    if (q) friend(...q, ...yard.map((v, i) => 2 * q[i] - v));
  }
  // ── гастроном: ёлка слева на газоне, рядом с танцполом ──
  const shop = partyAt(-4.6, 3.9);
  tree(...shop, 7.6);
  friend(...partyAt(-7.6, 4.4), ...partyAt(-8, 12));
  // ── город: у магазинов, где есть место ──
  for (const [x, z] of city.fests || []) tree(x, z, 6.4);
  // ── живые ели во дворе и у дороги: гирлянда по росту ──
  for (const t of trees) {
    if (t.k !== 'spruce' || !(t.h > 6.5) || Math.hypot(t.x - home[0], t.z - home[1]) > 125 || t.z < -100) continue;
    put(wild, glow, t.x, t.z, t.h / H0, 0, 420);
    list.at(-1).t = t;
  }
  // ── гирлянды на гастрономе и над танцполом: провод провисает между точками ──
  const L = [], wire = [], up = G.height(...partyAt(0, 5));
  const line = (a, b, sag, step, hue, id) => {
    const [x0, z0] = partyAt(a[0], a[1]),
      [x1, z1] = partyAt(b[0], b[1]),
      l = Math.hypot(x1 - x0, b[2] - a[2], z1 - z0),
      n = Math.round(l / step);
    let was = null;
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        p = [x0 + (x1 - x0) * u, up + a[2] + (b[2] - a[2]) * u - sag * 4 * u * (1 - u), z0 + (z1 - z0) * u];
      if (was) wire.push(rod(was, p, 0.008, '#1d2420', 0.008, 3));
      was = p;
      if (i < n) L.push([p[0], p[1] - 0.05, p[2], hue || HUES[i % HUES.length], 0.34, id + u * 0.999]);
    }
  };
  const step = Q.by(0.3, 0.38, 0.5, 0.7);
  for (let i = 0; i < 9; i++) line([i * 2.35, 0.56, 5.62], [(i + 1) * 2.35, 0.56, 5.62], 0.24, step, null, i); // край крыши
  for (let i = 0; i < 5; i++) {
    line([3.6 + i * 3.5, 1.2, 4.36], [3.6 + (i + 1) * 3.5, 1.2, 4.36], 0.16, step, WARM, i + 3); // под козырьком
  }
  const top = [-4.6, 3.9, 7.2];
  line([-0.2, 0.7, 5.95], top, 0.5, step, WARM, 1);
  line([21.6, 4.7, 7.2], [10, 0.6, 5.7], 0.9, step, WARM, 2);
  line([21.6, 4.7, 7.3], [1.4, 0.8, 5.85], 1.5, step, null, 4);
  const str = bulbs(L, glow),
    cord = new THREE.Mesh(merge(wire), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
  str.renderOrder = 7;
  for (const m of [str, cord]) {
    m.visible = false;
    m.userData.live = true;
    all.add(m);
    list.push({ m, x: shop[0], z: shop[1], see: m === cord ? 70 * 70 : 420 * 420 });
  }
  let on = false, tick = 0;
  S.on((q) => {
    if (on === !!q.win) return;
    on = !!q.win;
    all.visible = on;
    for (const c of solids) on ? world.circles.push(c) : world.removeCircle(c);
    tick = 0;
  });
  all.visible = on;
  return {
    place,
    get lit() {
      return list.filter((o) => o.m.visible).length;
    },
    update(t, cam) {
      if (!on) return;
      glow.uniforms.uT.value = t;
      glow.uniforms.uPx.value = px();
      if (tick-- > 0) return;
      tick = 12;
      for (const o of list) o.m.visible = (o.x - cam.x) ** 2 + (o.z - cam.z) ** 2 < o.see && !o.t?.broken;
    },
  };
}
