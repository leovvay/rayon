import * as THREE from 'three';
import { relief } from './terrain.js';
import { S } from '../core/seasons.js';
import { Q } from '../core/quality.js';
import { canvas, lerp, lighter, merge, rng, rod, tex } from '../core/utils.js';
import { matte } from '../render/matte.js';
import { makeFarTrees } from './far-trees.js';
import { bakeTrees } from './tree-impostors.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// куст травы шире своей середины: у самого края асфальта он лёг бы на дорогу. За двором карта дорог грубее, отступ больше
const verge = (G, x, z, r) => {
  if (Math.max(Math.abs(x), Math.abs(z)) > 300) r += 0.5;
  for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
    if (G.roadAt(x + a, z + b) > 0.25 || G.walkAt(x + a, z + b) > 0.45) return true;
  }
  return false;
};

export function tube(pts, rad, seg, uvK = null) {
  const P = [], N = [], U = [], I = [];
  pts.forEach((p, i) => {
    const d = (pts[i + 1] || p).clone().sub(pts[i - 1] || p).normalize(),
      a = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
    const u = a.clone().cross(d).normalize(), v = d.clone().cross(u);
    for (let k = 0; k <= seg; k++) {
      const t = (k / seg) * Math.PI * 2, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t));
      P.push(p.x + n.x * rad[i], p.y + n.y * rad[i], p.z + n.z * rad[i]);
      N.push(n.x, n.y, n.z);
      U.push((k / seg) * 1, uvK ? p.y * uvK : 0);
      if (i && k) {
        const q = i * (seg + 1) + k;
        I.push(q, q - 1, q - seg - 2, q, q - seg - 2, q - seg - 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}
// карточка: 4 угла, нормаль вверх-наружу, чтобы свет был мягким
// вдали хватает трети веток, зато каждая крупнее
const thin = (list, n = 3, k = 1.6) =>
  cards(
    list.filter((_, i) => i % n === 0).map((c) => {
      const m = c.p.reduce((a, v) => a.add(v), V(0, 0, 0)).multiplyScalar(0.25);
      return { ...c, p: c.p.map((v) => v.clone().sub(m).multiplyScalar(k).add(m)) };
    }),
  );
// ствол с корнями: у земли расширяется лопастями и уходит под траву, а не стоит как столб
const rooted = (P, R, seg, uv, fat = 1) => {
  const [a, b] = P, at = (y) => a.clone().lerp(b, (y - a.y) / (b.y - a.y)), k = R[1] * 1.06;
  const F = [[-0.4, 2.6, 0.34], [-0.03, 1.85, 0.3], [0.09, 1.42, 0.2], [0.28, 1.17, 0.08], [0.65, 1.05, 0]];
  const wide = (q) => 1 + (q - 1) * fat;
  const g = tube([...F.map((f) => at(f[0])), ...P.slice(1)], [...F.map((f) => k * wide(f[1])), ...R.slice(1)], seg, uv);
  const pos = g.attributes.position;
  F.forEach(([y, , lobe], i) => {
    const c = at(y);
    for (let j = 0; j <= seg; j++) {
      const n = i * (seg + 1) + j, m = 1 + lobe * fat * Math.cos((j / seg) * Math.PI * 8 + 0.7);
      pos.setXYZ(n, c.x + (pos.getX(n) - c.x) * m, pos.getY(n), c.z + (pos.getZ(n) - c.z) * m);
    }
  });
  return g;
};
const stub = (P, R, uv) => tube([P[0], P[P.length >> 1], P.at(-1)], [R[0], R[R.length >> 1], R.at(-1)], 4, uv);
export function cards(list) {
  const P = [], N = [], U = [], C = [], I = [];
  for (const { p, n, c = 1, uv = [[0, 0], [1, 0], [1, 1], [0, 1]] } of list) {
    const b = P.length / 3;
    p.forEach((q, i) => {
      P.push(q.x, q.y, q.z);
      N.push(n.x, n.y, n.z);
      U.push(...uv[i]);
      const k = Array.isArray(c) ? c[i] : c;
      C.push(k, k, k);
    });
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  return g;
}

function leafless(seed, { H, r0, birch, first, spread, droop }) {
  const r = rng(seed), trunk = [], tr = [], lean = r.range(-0.05, 0.05), br = [], tw = [], seg = 9;
  let x = 0, z = 0;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    trunk.push(V(x, t * H - 0.15, z));
    tr.push(r0 * Math.pow(1 - t, 0.75) + 0.012 + (i === 0 ? r0 * 0.35 : 0));
    x += lean * 1.4 + r.range(-0.12, 0.12) * (t + 0.3);
    z += r.range(-0.13, 0.13) * (t + 0.3);
  }
  const at = (t) => {
    const f = Math.min(seg - 0.001, t * seg), i = f | 0;
    return trunk[i].clone().lerp(trunk[i + 1], f - i);
  };
  const hang = (p, s) => {
    for (let k = 0; k < 2; k++) {
      const a = r() * 6.28,
        w = s * r.range(0.42, 0.6),
        h = s * r.range(0.85, 1.2),
        dx = Math.cos(a) * w,
        dz = Math.sin(a) * w,
        up = birch ? 0.05 : 0.35;
      const tilt = birch ? 0 : r.range(-0.7, 0.7) * h;
      const A = V(p.x - dx, p.y + up * h, p.z - dz),
        B = V(p.x + dx, p.y + up * h, p.z + dz),
        D = V(-dz, 0, dx).normalize().multiplyScalar(tilt);
      const E = A.clone().add(D).setY(A.y - h * (birch ? 1 : 0.75)),
        F = B.clone().add(D).setY(B.y - h * (birch ? 1 : 0.75));
      tw.push({ p: birch ? [E, F, B, A] : [A, B, F, E], n: V(0.2, 0.9, 0.2).normalize() });
    }
  };
  const n = birch ? 24 : 17;
  for (let i = 0; i < n; i++) {
    const t = lerp(first, 0.97, i / n) + r.range(-0.015, 0.015),
      a = i * 2.4 + r.range(-0.5, 0.5),
      L = spread * (birch ? 1.05 - t * 0.85 : 1.1 - t * 0.7) * r.range(0.75, 1.15);
    let p = at(t), pit = birch ? r.range(0.75, 1.05) : r.range(0.35, 0.85);
    const pts = [p.clone()], rad = [Math.max(0.018, r0 * (birch ? 0.3 : 0.45) * (1 - t * 0.7))], S = 5;
    for (let s = 1; s <= S; s++) {
      p = p.clone().add(
        V(Math.cos(a) * Math.cos(pit), Math.sin(pit), Math.sin(a) * Math.cos(pit)).multiplyScalar(L / S),
      );
      pit -= droop + r.range(-0.1, 0.1);
      pts.push(p);
      rad.push(rad[0] * (1 - s / S) + 0.007);
      if (s > 1) hang(p, r.range(0.9, 1.5) * (birch ? 1.25 : 1.15) * Math.min(1, H / 13));
      if (s >= 1 && s < S) {
        const b = a + r.sign() * r.range(0.5, 1.1),
          l = L * r.range(0.25, 0.45),
          q = p.clone().add(V(Math.cos(b) * l, l * r.range(0.1, 0.7), Math.sin(b) * l));
        br.push(tube([p, p.clone().lerp(q, 0.5).add(V(0, l * 0.08, 0)), q], [rad[s] * 0.7, rad[s] * 0.5, 0.005], 3));
        hang(q, r.range(0.8, 1.35) * Math.min(1, H / 13));
      }
    }
    br.push(tube(pts, rad, 4));
  }
  const lush = tw.flatMap((c, i) => {
    const m0 = c.p.reduce((a, v) => a.add(v), V(0, 0, 0)).multiplyScalar(0.25),
      mid = V(0, H * (birch ? 0.6 : 0.62), 0),
      o = m0.clone().sub(mid).normalize(),
      k = H > 5
        ? Math.min(1, 0.42 + 0.62 * Math.hypot(m0.x, (m0.y - mid.y) * 0.8, m0.z) / spread) *
          (0.8 + 0.25 * Math.max(0, o.y))
        : 1,
      n = V(o.x * 0.7, o.y * 0.6 + 0.55, o.z * 0.7).normalize(),
      a = r() * 3.14,
      s = Math.hypot(c.p[0].x - c.p[1].x, c.p[0].z - c.p[1].z) * 0.52,
      h = Math.abs(c.p[0].y - c.p[2].y) * 0.5,
      j = V(r.range(-0.5, 0.5), r.range(-0.4, 0.5), r.range(-0.5, 0.5)).multiplyScalar(H > 5 ? 1 : 0.25),
      t = r.range(-0.8, 0.8) * h,
      q = m0.clone().add(j),
      dx = Math.cos(a) * s,
      dz = Math.sin(a) * s;
    return [{ p: c.p, uv: c.uv, n, c: k }, {
      p: [
        V(q.x - dx, q.y - h, q.z - dz),
        V(q.x + dx, q.y - h + t, q.z + dz),
        V(q.x + dx, q.y + h + t, q.z + dz),
        V(q.x - dx, q.y + h, q.z - dz),
      ],
      n,
      c: k * 0.92,
    }];
  });
  return {
    trunk: H > 3 ? rooted(trunk, tr, 10, birch ? 0.21 : 0.3, birch ? 0.7 : 1) : tube(trunk, tr, 8, birch ? 0.21 : 0.3),
    branch: merge(br),
    twig: cards(tw),
    far: thin(tw),
    lush: cards(lush),
    lushFar: thin(lush),
    far2: thin(tw, 8, 2.3),
    lush2: thin(lush, 9, 2.5),
    bough: merge(br.filter((_, i) => i % 3 === 0)),
    stub: stub(trunk, tr, birch ? 0.21 : 0.3),
    r: r0,
    h: H,
  };
}

// стриженая живая изгородь под окнами: плотный зелёный бугор, внутри темно
function hedge(seed) {
  const K = leafless(seed, { H: 1.35, r0: 0.02, birch: false, first: 0.03, spread: 0.95, droop: -0.03 }),
    r = rng(seed + 9),
    L = [],
    n = 62;
  for (let i = 0; i < n; i++) {
    const u = 1 - (i + 0.5) / n * 1.25,
      a = i * 2.39996 + r.range(-0.2, 0.2),
      q = Math.sqrt(Math.max(0, 1 - u * u)),
      k = r.range(0.82, 1.08),
      p = V(Math.cos(a) * q * 0.98 * k, 0.62 + u * 0.66 * k, Math.sin(a) * q * 0.98 * k),
      o = V(Math.cos(a) * q, u * 0.8 + 0.25, Math.sin(a) * q).normalize(),
      s = r.range(0.34, 0.46),
      t = V(-o.z, 0, o.x).lengthSq() > 0.01 ? V(-o.z, 0, o.x).normalize() : V(1, 0, 0),
      b = new THREE.Vector3().crossVectors(t, o).normalize().multiplyScalar(-s),
      w = t.clone().multiplyScalar(s),
      d = o.clone().multiplyScalar(r.range(-0.16, 0.16)),
      at = (x, y, z) => p.clone().addScaledVector(w, x).addScaledVector(b, y).addScaledVector(d, z),
      lit = (y) => 0.2 + 0.42 * Math.min(1, Math.max(0, y) / 1.15);
    const c = [at(-1, -1, 1), at(1, -1, -1), at(1, 1, 1), at(-1, 1, -1)];
    L.push({ p: c, n: V(o.x * 0.75, o.y * 0.6 + 0.45, o.z * 0.75).normalize(), c: c.map((v) => lit(v.y)) });
  }
  return { ...K, lush: cards(L), lushFar: thin(L, 3, 1.5), h: 1.3 };
}

export function spruce(seed, H, lo = false, wide = 0.2, dens = 0) {
  const r = rng(seed), L = [], R0 = H * wide, n = dens || Math.round(H * (lo ? 1.05 : 1.75));
  for (let i = 0; i < n; i++) {
    const t = i / n,
      y = dens ? lerp(0.12, H - 0.15, t) : lerp(0.7, H - 0.5, t),
      R = R0 * Math.pow(1 - t, 0.82) * r.range(0.86, 1.12) + 0.22,
      k = t > 0.85 ? 4 : lo ? 5 : 7;
    for (let j = 0; j < k; j++) {
      const a = (j / k) * 6.283 + i * 0.9 + r.range(-0.3, 0.3),
        rr = R * r.range(0.62, 1.2),
        ca = Math.cos(a),
        sa = Math.sin(a),
        dr = (lerp(0.55, -0.2, t) + r.range(-0.16, 0.16)) * rr,
        yj = r.range(-0.3, 0.3) * (dens ? 0.3 : 1);
      const w = (rr * 0.46 + 0.1) * (lo ? 1.35 : 1),
        S = lo ? 1 : 2,
        pt = (u, side, dy) =>
          V(
            ca * rr * u - sa * w * side,
            y + yj - dr * Math.pow(u, 1.1) + dr * 0.35 * u * u * u + dy,
            sa * rr * u + ca * w * side,
          );
      const nrm = V(ca * 0.55, 0.8, sa * 0.55).normalize();
      for (let s = 0; s < S; s++) {
        const u0 = s / S,
          u1 = (s + 1) / S,
          c = [0.35 + u0 * 0.75, 0.35 + u1 * 0.75, 0.35 + u1 * 0.75, 0.35 + u0 * 0.75];
        L.push({
          p: [pt(u0, -1, -w * 0.3), pt(u1, -1, -w * 0.3), pt(u1, 0, 0), pt(u0, 0, 0)],
          n: nrm,
          c,
          uv: [[u0, 0], [u1, 0], [u1, 0.5], [u0, 0.5]],
        });
        L.push({
          p: [pt(u0, 0, 0), pt(u1, 0, 0), pt(u1, 1, -w * 0.3), pt(u0, 1, -w * 0.3)],
          n: nrm,
          c,
          uv: [[u0, 0.5], [u1, 0.5], [u1, 1], [u0, 1]],
        });
        L.push({
          p: [pt(u0, 0, -w * 0.85), pt(u1, 0, -w * 0.85), pt(u1, 0, 0.02), pt(u0, 0, 0.02)],
          n: V(ca, 0.3, sa).normalize(),
          c: c.map((q) => q * 0.8),
          uv: [[u0, 0.04], [u1, 0.04], [u1, 0.52], [u0, 0.52]],
        });
      }
    }
  }
  return {
    trunk: rooted(
      [V(0, -0.2, 0), V(0, 1, 0), V(0, H * 0.5, 0), V(0, H - 0.1, 0)],
      [0.17, 0.15, 0.1, 0.012],
      9,
      0.3,
      0.8,
    ),
    leaf: cards(L),
    r: 0.2,
    h: H,
  };
}

function pine(seed, H) {
  const r = rng(seed), L = [], tr = [], rd = [], br = [];
  let x = 0, z = 0;
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    tr.push(V(x, t * H - 0.2, z));
    rd.push(0.19 * (1 - t * 0.75));
    x += r.range(-0.14, 0.14);
    z += r.range(-0.14, 0.14);
  }
  for (let i = 0; i < 26; i++) {
    const t = lerp(0.56, 1.02, i / 26),
      a = i * 2.4 + r(),
      R = (1.12 - t) * H * 0.36 * r.range(0.5, 1.1) + 0.2,
      y = t * H,
      p = V(x * t + Math.cos(a) * R, y + R * 0.12, z * t + Math.sin(a) * R),
      s = r.range(0.95, 1.5) * H / 17;
    br.push(tube([V(x * t, y - R * 0.2, z * t), p], [0.05, 0.015], 3));
    for (let k = 0; k < 3; k++) {
      const b = r() * 6.28,
        dx = Math.cos(b) * s,
        dz = Math.sin(b) * s,
        h = s * 0.62,
        q = r.range(-0.4, 0.4) * h,
        n = V(Math.cos(a) * 0.4, 0.85, Math.sin(a) * 0.4).normalize();
      L.push({
        p: [
          V(p.x - dx, p.y - h, p.z - dz),
          V(p.x + dx, p.y - h + q, p.z + dz),
          V(p.x + dx, p.y + h + q, p.z + dz),
          V(p.x - dx, p.y + h, p.z - dz),
        ],
        n,
        c: [0.55, 0.55, 1.1, 1.1],
      });
    }
  }
  return {
    trunk: rooted(tr, rd, 9, 0.3, 0.7),
    branch: merge(br),
    leaf: cards(L),
    far: thin(L),
    stub: stub(tr, rd, 0.3),
    r: 0.22,
    h: H,
  };
}

// гроздь листьев на той же карточке, что и голые ветки
const leaves = () => {
  const [c, g] = canvas(512), r = rng(808);
  for (let i = 0; i < 620; i++) {
    const x = 256 + (r() - 0.5 + r() - 0.5) * 250,
      y = 256 + (r() - 0.5 + r() - 0.5) * 250,
      s = r.range(8, 17),
      a = r() * 6.28,
      k = Math.round(r.range(150, 255));
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = `rgb(${k},${k},${k})`;
    g.beginPath();
    g.moveTo(0, -s);
    g.quadraticCurveTo(s * 0.85, -s * 0.1, 0, s);
    g.quadraticCurveTo(-s * 0.85, -s * 0.1, 0, -s);
    g.fill();
    g.strokeStyle = 'rgba(60,60,60,.35)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, -s);
    g.lineTo(0, s);
    g.stroke();
    g.restore();
  }
  return lighter(tex(c, { repeat: false }));
};
// ветки у самой камеры прячем, чтобы не закрывали обзор
const NEARCUT =
  'if (length(vViewPosition) < 1.15 + .9 * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)) discard;\n';
// сколько разных деревьев каждой породы: каждое это свои сетки и свои вызовы отрисовки
const VAR = [0, 1, 2].slice(0, Q.by(3, 2, 2, 1));
// общий дальний силуэт на породу: на большом экране разницу ещё видно, поэтому только с телефона и слабее
const SHARE = Q.lite;
export function buildTrees(scene, T, list, small = false, shadeArea = null) {
  const bark = new THREE.MeshStandardMaterial({ map: T.bark, roughness: 1 });
  const dark = new THREE.MeshStandardMaterial({ map: T.concrete.map, color: '#5a5049', roughness: 1 });
  // внизу сосна серо-бурая и в трещинах, выше кора тонкая и рыжая
  const pineBark = new THREE.MeshStandardMaterial({ map: T.pineBark.map, normalMap: T.pineBark.nrm, roughness: 1 });
  const barkBy = (m, code) => {
    m.onBeforeCompile = (s) => {
      s.uniforms.uWinB = S.win;
      s.vertexShader = 'varying float vHb; varying vec3 vNb;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHb = position.y; vNb = normal;');
      s.fragmentShader = 'varying float vHb; varying vec3 vNb; uniform float uWinB;\n' +
        s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + code);
    };
    m.customProgramCacheKey = () => code;
  };
  const MOSS =
    'float ms = smoothstep(1.5, .05, vHb + (diffuseColor.r - .15) * 2.) * smoothstep(-.3, .9, vNb.z); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.095, .125, .035) * (.6 + diffuseColor.g * 3.), ms * .75 * (1. - .7 * uWinB));';
  barkBy(
    pineBark,
    'float up = smoothstep(4., 9.5, vHb); vec3 thinB = vec3(.40, .185, .085) * (.72 + diffuseColor.g * 2.); diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.02, .95, .9), thinB, up * .85);\n' +
      MOSS,
  );
  const spruceBark = new THREE.MeshStandardMaterial({
    map: T.pineBark.map,
    normalMap: T.pineBark.nrm,
    color: '#8d8478',
    roughness: 1,
  });
  barkBy(spruceBark, MOSS);
  const wood = new THREE.MeshStandardMaterial({ color: '#3b322e', roughness: 1 });
  const twig = new THREE.MeshStandardMaterial({
    map: T.twigs,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    roughness: 1,
    vertexColors: true,
    alphaTest: 0.02,
  });
  const leaf = (map) =>
    new THREE.MeshStandardMaterial({
      map,
      alphaTest: 0.42,
      alphaToCoverage: true,
      side: THREE.DoubleSide,
      roughness: 1,
      vertexColors: true,
    });
  const sp = leaf(T.spruce),
    pn = leaf(T.pine),
    foliage = new THREE.MeshStandardMaterial({
      map: leaves(),
      alphaTest: 0.4,
      alphaToCoverage: true,
      side: THREE.DoubleSide,
      roughness: 0.9,
      vertexColors: true,
    });
  const dress = (hue) => (s) => { // hue: насколько осенью уходит в красное
    Object.assign(s.uniforms, { uA: S.a, uB: S.b, uLeaf: S.leaf, uFall: S.fall });
    s.vertexShader = 'varying float vH; varying vec3 vQ;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvH = fract(sin(dot(instanceMatrix[3].xz, vec2(12.98, 78.23))) * 4375.5); vQ = position;',
      );
    s.fragmentShader = 'varying float vH; varying vec3 vQ; uniform vec3 uA, uB; uniform float uLeaf, uFall;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n' + NEARCUT +
          'float ho = fract(sin(dot(floor(vQ * 1.7), vec3(7.1, 31.7, 17.3))) * 951.13); if (ho > uLeaf + .2) discard; diffuseColor.rgb *= mix(uA, uB, clamp((vH * 1.3 + (ho - .5) * .5) * mix(1., ' +
          hue.toFixed(2) + ', uFall), 0., 1.)) * mix(.78, 1.2, ho) * 1.55;',
      ).replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
      );
    matte(s);
  };
  foliage.onBeforeCompile = dress(1);
  const yellow = foliage.clone(); // берёзы и липы осенью жёлтые, красными бывают клёны
  yellow.onBeforeCompile = dress(0.22);
  yellow.customProgramCacheKey = () => 'yellow';
  // без сглаживания (телефон и слабее) прутья по порогу слипались в чёрный столб: там редеем крупинками, как вдали
  const GRAIN = Q.weak;
  const twigMid = new THREE.MeshStandardMaterial({
    map: T.twigs,
    alphaTest: GRAIN ? 0 : 0.2,
    alphaToCoverage: !GRAIN,
    alphaHash: GRAIN,
    side: THREE.DoubleSide,
    roughness: 1,
    vertexColors: true,
  });
  const twigFar = new THREE.MeshStandardMaterial({
    map: T.twigs,
    alphaHash: true, // вдали крона сквозная: прутья редеют крупинками, а не слипаются в тёмный столб
    side: THREE.DoubleSide,
    roughness: 1,
    vertexColors: true,
  });
  S.on((q) => {
    twigFar.color.set(q.twig);
    twigMid.color.set(q.twig);
    sp.color.set(q.spruce);
    pn.color.set(q.spruce);
    twig.color.set(q.twig);
  });
  // нормаль карточек не переворачиваем с изнанки, иначе половина хвои чёрная
  for (const m of [twig, twigMid, twigFar, sp, pn]) {
    if (m === sp) m.customProgramCacheKey = () => 'spruce';
    m.onBeforeCompile = (s) => {
      if (m === sp) {
        s.uniforms.uWinS = S.win;
        s.fragmentShader = 'uniform float uWinS;\n' + s.fragmentShader;
      }
      // вдали тонкие прутья в картинке тают: чуть возвращаем им плотность
      const keep = m === twigFar || (GRAIN && m === twigMid)
        ? 'vec2 mq = fwidth(vMapUv) * 512.; diffuseColor.a = min(.8, diffuseColor.a * (1.1 + max(0., log2(max(max(mq.x, mq.y), 1.))) * .16));\n'
        : m === twigMid
        ? 'vec2 mq = fwidth(vMapUv) * 512.; diffuseColor.a *= 1. + max(0., log2(max(max(mq.x, mq.y), 1.))) * .3;\n'
        : '';
      s.fragmentShader = s.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n' + keep + (m === sp
          ? 'float sw = clamp((diffuseColor.b - diffuseColor.g * 1.15) * 2.2, 0., 1.); diffuseColor.rgb = mix(vec3(.030, .050, .028) * (.8 + diffuseColor.g * 6.), vec3(.42, .44, .46), sw * uWinS) * step(.02, sw) + diffuseColor.rgb * step(sw, .02);\n'
          : '') +
          NEARCUT,
      )
        .replace(
          '#include <normal_fragment_begin>',
          'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
        );
      matte(s); // веткам и хвое блик не нужен, а слоёв у них десяток (render/matte.js)
    };
  }
  const kinds = {
    birch: VAR.map((i) =>
      leafless(200 + i, {
        H: [15.5, 18, 13][i],
        r0: [0.15, 0.18, 0.12][i],
        birch: true,
        first: 0.22,
        spread: 4.4,
        droop: 0.2,
      })
    ),
    linden: VAR.map((i) =>
      leafless(300 + i, {
        H: [11, 13.5, 8][i],
        r0: [0.17, 0.2, 0.12][i],
        birch: false,
        first: 0.2,
        spread: [5.2, 6, 3.8][i],
        droop: -0.02,
      })
    ),
    maple: VAR.map((i) =>
      leafless(350 + i, {
        H: [9.5, 11.5, 7.5][i],
        r0: [0.16, 0.19, 0.12][i],
        birch: false,
        first: 0.24,
        spread: [4.6, 5.4, 3.5][i],
        droop: 0.05,
      })
    ),
    bush: [
      ...[0, 1].map((i) =>
        leafless(400 + i, { H: 1.9 + i * 0.6, r0: 0.02, birch: false, first: 0.03, spread: 1.3, droop: -0.05 })
      ),
      hedge(431),
    ],
    spruce: VAR.map((i) => ({
      ...spruce(500 + i, [15, 11, 18][i]),
      low: spruce(500 + i, [15, 11, 18][i], true).leaf,
      low2: spruce(500 + i, [15, 11, 18][i], true, 0.23, [9, 7, 10][i]).leaf,
    })),
    thuja: VAR.map((i) => ({
      ...spruce(700 + i, [2.6, 3.4, 1.0][i], false, [0.17, 0.15, 0.62][i], [15, 19, 7][i]),
      r: [0.3, 0.32, 0.45][i],
    })),
    pine: VAR.map((i) => pine(600 + i, [17, 20, 15][i])),
    apple: [0, 1].map((i) =>
      leafless(800 + i, { H: 4.3 + i * 0.5, r0: 0.11, birch: false, first: 0.3, spread: 2.9, droop: 0.12 })
    ),
  };
  const mats = {
    birch: [bark, wood, twig],
    linden: [dark, wood, twig],
    maple: [dark, wood, twig],
    bush: [wood, wood, twig],
    spruce: [spruceBark, null, sp],
    thuja: [dark, null, sp],
    pine: [pineBark, dark, pn],
    apple: [dark, wood, twig],
  };
  // каждое дерево само по себе: насколько оно подробное, решает расстояние именно до него; за спиной не рисуем вовсе
  const r = rng(9),
    up = V(0, 1, 0),
    qt = new THREE.Quaternion(),
    H = new Map(),
    cold = new Map(),
    NAMES = Object.keys(kinds),
    C = 40,
    cityMatrix = new THREE.Matrix4(),
    farMatrix = new THREE.Matrix4(),
    shared = new Set(), // породы, у которых дальний силуэт общий
    pos = V(),
    scale = V(),
    cellKey = (x, z) => Math.floor(x / C) * 4096 + Math.floor(z / C),
    put = (x, y, z, kind, v, a, s, sy, local) => {
      const m = (local ? new THREE.Matrix4() : cityMatrix).compose(
        pos.set(x, y, z),
        qt.setFromAxisAngle(up, a),
        scale.set(s, sy, s),
      );
      const key = cellKey(x, z);
      let L = H.get(key);
      if (!L) H.set(key, L = []);
      // Дальние деревья не гнутся от ударов, им хватит готовых данных для GPU.
      const e = {
        x,
        z,
        m: local ? m : null,
        matrix: local ? m.elements : new Float32Array(m.elements),
        far: null,
        b: bags[kind + v],
        k: kind,
        v,
        s,
      };
      // вдали дерево рисуется силуэтом первой разновидности своей породы (см. SHARE): подгоняем его по росту
      const q = v && shared.has(kind) ? kinds[kind][v].h / kinds[kind][0].h : 1;
      if (q !== 1) e.far = new Float32Array(farMatrix.compose(pos, qt, scale.set(s * q, sy * q, s * q)).elements);
      L.push(e);
      return e;
    };
  // до N0 метров дерево подробное, до N1 попроще, до SEE силуэт; cap: сколько деревьев разом на каждой ступени
  const N0 = small ? Q.by(17, 17, 14, 10) : 26,
    N1 = small ? Q.by(55, 55, 42, 30) : 85,
    SEE = small ? Q.by(165, 165, 135, 105) : 270,
    bags = {},
    P = [],
    cap0 = small ? Q.by(60, 60, 45, 30) : 160,
    cap1 = small ? Q.by(110, 110, 90, 70) : 420;
  for (const k of Object.keys(kinds)) {
    const common = {}; // дальние силуэты породы, общие для всех её разновидностей
    kinds[k].forEach((K, v) => {
      // Сфера с центром у корня покрывает всю геометрию, отбрасывающую тень,
      // в том числе после поворота дерева.
      K.shadowRadius = 0;
      for (const geo of [K.trunk, K.lush, K.low]) {
        if (!geo) continue;
        if (!geo.boundingSphere) geo.computeBoundingSphere();
        const b = geo.boundingSphere;
        K.shadowRadius = Math.max(K.shadowRadius, b.center.length() + b.radius);
      }
      const L = (bags[k + v] = []),
        bush = k === 'bush',
        th = k === 'thuja',
        add = (geo, i, lo, hi, on = 0, far = '') => {
          if (!geo) return;
          // За N1 метров разновидности одной породы не отличить, а каждая это отдельный вызов отрисовки.
          // На телефоне и слабее вторая и третья берут силуэт первой: far называет, какой именно.
          const one = SHARE && far ? common[far] : null;
          if (one) {
            L.push(one);
            return;
          }
          const cap = (lo === 0 && hi <= N0 ? cap0 : cap1) * (SHARE && far ? kinds[k].length : 1),
            im = new THREE.InstancedMesh(
              geo,
              i === 3
                ? (k === 'birch' || k === 'linden' ? yellow : foliage)
                : i === 4
                ? twigMid
                : i === 5
                ? twigFar
                : mats[k][i],
              cap,
            );
          im.count = 0;
          im.frustumCulled = false;
          im.userData.live = true;
          im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          if (i === 2 && K.twig) im.renderOrder = 2;
          scene.add(im);
          const o = { im, lo, hi, cap, n: 0, on, far: SHARE && !!far, buffers: [im.instanceMatrix] };
          if (o.far) {
            common[far] = o;
            shared.add(k);
          }
          L.push(o);
          P.push(o);
        };
      // on: 1 только с листвой, −1 только голое, 0 всегда
      if (bush) {
        add(K.trunk, 0, 0, N1);
        add(K.branch, 1, 0, N0);
        add(K.twig, 2, 0, N0, -1);
        add(K.far, 4, N0, N1, -1);
        add(K.lush, 3, 0, 12, 1);
        add(K.lushFar, 3, 12, N1 * 1.3, 1);
        return;
      }
      if (th) {
        add(K.trunk, 0, 0, 40);
        add(K.leaf, 2, 0, N1);
        return;
      }
      add(K.trunk, 0, 0, N1 * 0.7);
      add(K.stub, 0, K.stub ? N1 * 0.7 : 1e9, SEE, 0, 'stub');
      if (!K.stub) L[0].hi = SEE;
      add(K.branch, 1, 0, K.twig ? N0 : N1);
      add(K.bough, 1, N0, N1 * 1.4, -1);
      if (K.low) {
        add(K.leaf, 2, 0, N0);
        add(K.low, 2, N0, N1);
        add(K.low2, 2, N1, SEE, 0, 'low2');
        return;
      }
      if (!K.twig) {
        add(K.leaf, 2, 0, N1);
        add(K.far, 2, N1, SEE, 0, 'far');
        return;
      }
      add(K.twig, 2, 0, N0, -1);
      add(K.far, 4, N0, N1, -1);
      add(K.far2, 5, N1, SEE, -1, 'far2');
      add(K.lush, 3, 0, N0, 1);
      add(K.lushFar, 3, N0, N1, 1);
      add(K.lush2, 3, N1, SEE, 1, 'lush2');
    });
  }
  const own = new Set(); // у этих деревьев своя тень, испечённая вместе с двором
  const cast = new Map(), crown = new THREE.Sphere();
  for (const t of list) {
    const v = t.hedge ? 2 : Math.floor(r() * (t.k === 'bush' ? 2 : kinds[t.k].length)),
      s = r.range(0.82, 1.16) * (t.s || 1),
      a = r() * 6.28;
    t.e = put(t.x, t.y || 0, t.z, t.k, v, a, s, s * r.range(0.93, 1.08), true);
    t.r = kinds[t.k][v].r * s;
    t.h = kinds[t.k][v].h * s;
    // Деревья за пределами карты солнца не участвуют даже в пересчёте теней.
    crown.center.set(t.x, (t.y || 0) + relief.at(t.x, t.z), t.z);
    crown.radius = kinds[t.k][v].shadowRadius * t.e.m.getMaxScaleOnAxis() * 1.18 + 0.1;
    if (shadeArea && !shadeArea.intersectsSphere(crown)) continue;
    const k = t.k + v;
    (cast.get(k) || cast.set(k, []).get(k)).push(t);
    t.sh = [];
    own.add(t.e);
  }
  // тени двора печём один раз: эти меши видно только в тот кадр, когда тени пересчитывают
  for (const [k, L] of cast) {
    const K = kinds[k.slice(0, -1)][+k.slice(-1)];
    for (const [geo, mat, leaf] of [[K.trunk, dark, 0], [K.lush, foliage, 1], [K.low, sp, 0]]) {
      if (!geo) continue;
      const im = new THREE.InstancedMesh(geo, mat, L.length);
      L.forEach((t, i) => {
        im.setMatrixAt(i, t.e.m);
        t.sh.push([im, i]);
      });
      im.computeBoundingSphere();
      im.castShadow = true;
      // Теневая копия не должна попадать в основной проход вместе с живыми деревьями.
      im.count = 0;
      const count = L.length;
      im.onBeforeShadow = () => im.count = count;
      im.onAfterShadow = () => im.count = 0;
      im.userData.lod = [0, -1e9];
      im.userData.leaf = !!leaf;
      im.visible = false;
      scene.add(im);
    }
  }
  // дерево за двором лежит шестью числами, пока до его клетки не дошли
  const thaw = (key) => {
    const late = cold.get(key);
    if (!late) return;
    cold.delete(key);
    for (let q = 0; q < late.length; q += 6) {
      const kind = NAMES[late[q + 2]], s = late[q + 3];
      put(late[q], 0, late[q + 1], kind, late[q + 4] % kinds[kind].length, late[q + 5], s, s, false);
    }
  };
  // тени деревьев за двором: на породу одна пачка, её заново наполняют, когда карта теней переехала
  const roams = {}, ROAM = Q.by(420, 260, 140, 80);
  for (const k of Q.advanced ? NAMES : []) {
    const K = kinds[k][0], L = [];
    for (const [geo, mat, leaf] of [[K.trunk, dark, 0], [K.lush, foliage, 1], [K.low, sp, 0]]) {
      if (!geo) continue;
      const im = new THREE.InstancedMesh(geo, mat, ROAM);
      im.castShadow = true;
      im.frustumCulled = false;
      im.count = 0;
      im.onBeforeShadow = () => im.count = roams[k].n;
      im.onAfterShadow = () => im.count = 0;
      im.boundingSphere = new THREE.Sphere();
      im.userData.lod = [0, -1e9];
      im.userData.leaf = !!leaf;
      im.visible = false;
      scene.add(im);
      L.push(im);
    }
    roams[k] = { L, n: 0 };
  }
  const roam = (x, z, R) => {
    for (const k in roams) roams[k].n = 0;
    const L = [];
    if (R) {
      for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) {
        for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) {
          const key = i * 4096 + j;
          thaw(key);
          for (const t of H.get(key) || []) {
            const d = Math.max(Math.abs(t.x - x), Math.abs(t.z - z));
            if (d < R && !own.has(t)) L.push([d, t]);
          }
        }
      }
    }
    L.sort((a, b) => a[0] - b[0]);
    for (const [, t] of L) {
      const q = roams[t.k];
      if (!q || q.n >= ROAM) continue;
      for (const im of q.L) im.instanceMatrix.array.set(t.matrix, q.n * 16);
      q.n++;
    }
    for (const k in roams) for (const im of roams[k].L) im.instanceMatrix.needsUpdate = true;
  };
  const it = [], see = { k: 1, revision: 0 }, away = makeFarTrees(scene);
  for (const t of list) away.add(t.x, t.z, t.k, t.h, r());
  let impostors;
  let lx = 1e9, lz = 1e9, la = 9, lp = 9, lf0 = -1, lk = 0, lastHalf = 0, wasCulled = false;
  const update = (x, z, yaw = null, pitch = 0, half = 0.9) => {
    const lf = S.leaf.value > 0 ? 1 : 0, cull = yaw !== null && Math.abs(pitch) < 0.75;
    let da = Math.abs(yaw - la) % 6.2832;
    if (da > 3.1416) da = 6.2832 - da;
    if (
      Math.hypot(x - lx, z - lz) < 4 && (!cull || da < 0.22) && Math.abs(pitch - lp) < 0.35 && lf === lf0 &&
      lk === see.k && cull === wasCulled && (!cull || half <= lastHalf + 0.03)
    ) return;
    // После выхода из прицела или наклона камеры за пределы сектора
    // прежняя выборка уже не покрывает всё поле зрения.
    wasCulled = cull;
    lastHalf = half;
    lx = x;
    lz = z;
    la = yaw;
    lp = pitch;
    lf0 = lf;
    lk = see.k;
    for (const o of P) o.n = 0;
    away.update(x, z, SEE * see.k);
    const R = SEE * see.k,
      vx = -Math.sin(yaw),
      vz = -Math.cos(yaw),
      lim = Math.cos(Math.min(3.1, half + 0.34)),
      cl = Math.min(3.1, half + 0.34) > 1.45;
    let n = 0;
    for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) {
      for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) {
        const cx = (i + 0.5) * C - x, cz = (j + 0.5) * C - z, cd = Math.sqrt(cx * cx + cz * cz);
        if (cd > R + C || (cull && !cl && cd > 70 && (cx * vx + cz * vz) / cd < lim - 0.5)) {
          continue;
        }
        const key = i * 4096 + j;
        thaw(key);
        const L = H.get(key);
        if (!L) continue;
        for (const t of L) {
          const dx = t.x - x, dz = t.z - z, d2 = dx * dx + dz * dz;
          if (d2 > R * R || (cull && d2 > 256 && dx * vx + dz * vz < lim * Math.sqrt(d2))) continue;
          const q = (it[n++] ||= {});
          q.d = d2;
          q.t = t;
        }
      }
    }
    const V2 = it.slice(0, n).sort((a, b) => a.d - b.d);
    for (const { d, t } of V2) {
      // Целое дерево переходит на одну карточку, включая ствол. Кусты и туи сюда не попадают.
      if (impostors && t.b.card && d >= impostors.lo ** 2) {
        const o = impostors;
        if (o.n < o.cap) {
          o.im.instanceMatrix.array.set(t.matrix, o.n * 16);
          o.card.array.set(lf ? t.b.card.leafy : t.b.card.bare, o.n * 4);
          o.n++;
        }
        continue;
      }
      for (const o of t.b) {
        if (d >= o.lo * o.lo && d < o.hi * o.hi && o.n < o.cap && (!o.on || (o.on > 0) === !!lf)) {
          o.im.instanceMatrix.array.set(o.far && t.far ? t.far : t.matrix, o.n++ * 16);
        }
      }
    }
    for (const o of P) {
      o.im.count = o.n;
      o.im.visible = o.n > 0;
      if (!o.n) continue;
      for (const A of o.buffers) {
        A.clearUpdateRanges();
        A.addUpdateRange(0, o.n * A.itemSize);
        A.needsUpdate = true;
      }
    }
    see.revision++;
  };
  // дерево сломали: убрать из общей пачки, дать отдельные куски, вернуть назад
  const cell = (t) => H.get(cellKey(t.x, t.z)),
    zero = new THREE.Matrix4().makeScale(0, 0, 0),
    shade = (t, m) => {
      for (const [im, i] of t.sh || []) {
        im.setMatrixAt(i, m);
        im.instanceMatrix.needsUpdate = true;
      }
    },
    fresh = () => {
      lx = 1e9;
    };
  return {
    see,
    roam,
    batches: P,
    bake(R) {
      if (!Q.advanced || impostors) return;
      impostors = bakeTrees(R, scene, kinds, mats, foliage.map, bags, cap1, SEE);
      P.push(impostors);
      fresh();
    },
    update,
    shade,
    fresh,
    hide(t) {
      const L = cell(t), i = L?.indexOf(t.e) ?? -1;
      if (i >= 0) L.splice(i, 1);
      shade(t, zero);
      fresh();
    },
    back(t) {
      const L = cell(t);
      if (L && !L.includes(t.e)) L.push(t.e);
      shade(t, t.e.m);
      fresh();
    },
    // деревья вокруг точки, и дворовые, и городские. Городское получает карточку, только когда до него дошло дело
    at(x, z, R, f) {
      for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) {
        for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) {
          for (const e of (H.get(i * 4096 + j) || []).slice()) {
            const d = Math.hypot(e.x - x, e.z - z);
            if (d > R || (e.m && !e.t)) continue; // со своей матрицей дворовые, они в другом списке
            e.t ||= {
              k: e.k,
              x: e.x,
              z: e.z,
              y: 0,
              get h() {
                return kinds[e.k][e.v].h * e.s;
              },
              r: kinds[e.k][e.v].r * e.s,
              e,
              city: true,
            };
            f(e.t, d);
          }
        }
      }
    },
    parts(t) {
      const lf = S.leaf.value > 0;
      return t.e.b.filter((o) => o.lo === 0 && (!o.on || (o.on > 0) === lf)).map((o) => {
        const im = new THREE.InstancedMesh(o.im.geometry, o.im.material, 1);
        im.setMatrixAt(0, t.e.m);
        im.frustumCulled = false;
        im.receiveShadow = o.im.receiveShadow;
        im.renderOrder = o.im.renderOrder;
        im.userData.live = true;
        return im;
      });
    },
    // город огромный: дерево за двором до первого взгляда на него это шесть чисел
    addCity(x, z, kind, scale, variant, angle) {
      const k = cellKey(x, z);
      (cold.get(k) || cold.set(k, []).get(k)).push(x, z, NAMES.indexOf(kind), scale, variant, angle);
      const K = kinds[kind];
      away.add(x, z, kind, K[variant % K.length].h * scale, angle / 6.29);
    },
    far: () => away.build(),
  };
}

// сухая трава и бурьян, что торчат из снега
export function buildGrass(detail, G, blocked) {
  const [c, g] = canvas(128, 128), r = rng(61);
  for (let i = 0; i < 46; i++) {
    const x = r.range(8, 120), h = r.range(30, 118), l = r.range(-18, 18);
    g.strokeStyle = r.pick(['#8d7a50', '#a08c5f', '#6f6242', '#5d5a38', '#b09b6d']);
    g.lineWidth = r.range(1, 2.6);
    g.beginPath();
    g.moveTo(x, 128);
    g.quadraticCurveTo(x + l * 0.2, 128 - h * 0.6, x + l, 128 - h);
    g.stroke();
    if (r() < 0.3) {
      g.fillStyle = '#7d6a45';
      g.beginPath();
      g.ellipse(x + l, 128 - h, 2.2, 6, l * 0.02, 0, 7);
      g.fill();
    }
  }
  const mat = new THREE.MeshStandardMaterial({
      map: lighter(tex(c, { repeat: false })),
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      roughness: 1,
    }),
    up = V(0, 1, 0),
    quad = (a) => {
      const s = Math.sin(a) * 0.5, k = Math.cos(a) * 0.5;
      return { p: [V(-k, 0, -s), V(k, 0, s), V(k, 1, s), V(-k, 1, -s)], n: up };
    },
    geo = cards([quad(0.3), quad(1.9)]),
    cells = new Map(),
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion();
  S.on((q) => {
    mat.color.set(q.grass);
  });
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    );
    matte(s);
  };
  for (let i = 0; i < 1500; i++) {
    const R = 12 + Math.sqrt(r()) * 190, a = r() * 6.28, x0 = Math.cos(a) * R, z0 = Math.sin(a) * R;
    for (let k = 0, n = 2 + Math.floor(r() * 7); k < n; k++) {
      const x = x0 + r.range(-1.3, 1.3), z = z0 + r.range(-1.3, 1.3);
      if (G.roadAt(x, z) > 0.04 || G.walkAt(x, z) > 0.12 || verge(G, x, z, 0.45) || blocked(x, z)) continue;
      const key = [Math.floor(x / 45), Math.floor(z / 45)].join(), s = r.range(0.3, 0.85);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(
        m.compose(V(x, G.height(x, z) - 0.03, z), q.setFromAxisAngle(up, r() * 6.28), V(s, s * r.range(0.55, 1.1), s))
          .clone(),
      );
    }
  }
  // на склонах не косят: сухая трава стоит выше и гуще
  for (let x = -285; x < 285; x += 1.9) {
    for (let z = -285; z < 285; z += 1.9) {
      const X = x + r.range(-0.9, 0.9),
        Z = z + r.range(-0.9, 0.9),
        [gx, gz] = relief.grad(X, Z, 1.2),
        k = Math.hypot(gx, gz);
      if (
        k < 0.12 || r() > 0.35 + k * 1.2 || relief.near(X, Z) < 1 ||
        Math.sin(X * 0.31) + Math.sin(Z * 0.27 + X * 0.1) < -0.5
      ) {
        continue;
      }
      if (G.roadAt(X, Z) > 0.04 || G.walkAt(X, Z) > 0.08 || verge(G, X, Z, 0.5) || blocked(X, Z)) continue;
      const key = [Math.floor(X / 45), Math.floor(Z / 45)].join(), s = r.range(0.45, 1);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(
        m.compose(V(X, G.height(X, Z) - 0.03, Z), q.setFromAxisAngle(up, r() * 6.28), V(s, s * r.range(0.5, 0.95), s))
          .clone(),
      );
    }
  }
  for (const L of cells.values()) {
    detail.next();
    for (const a of L) detail.add('grass', () => ({ geo, mat, lod: 42 }), a);
  }
}

// живой газон вокруг игрока: пучки травы, одуванчики, клевер; переставляются, когда отойдёшь
export function makeLawn(scene, G, blocked, small = false, wood = () => false) {
  const [c, g] = canvas(256, 128), r = rng(77);
  // травинки растут пятью кустиками, корни на разной высоте: у карточки нет ровного нижнего края
  for (let i = 0; i < 96; i++) {
    const n = i % 5,
      f = (r() + r() + r()) / 1.5 - 1,
      x = 28 + n * 50 + f * 34,
      y = 128 - r.range(0, 30) * (1 - Math.abs(f) * 0.4) * (i < 60 ? 1 : 0.3),
      h = r.range(22, 104) * (y / 128) * (1 - Math.abs(f) * 0.35),
      l = r.range(-14, 14) + f * 22,
      w = r.range(2.2, 5),
      k = Math.round(r.range(120, 235)),
      q = g.createLinearGradient(0, y, 0, y - h);
    q.addColorStop(0, `rgb(${k * 0.8 | 0},${k * 0.84 | 0},${k * 0.7 | 0})`);
    q.addColorStop(1, `rgb(${k},${k},${k * 0.86 | 0})`);
    g.fillStyle = q;
    g.beginPath();
    g.moveTo(x - w * 0.2, y);
    g.quadraticCurveTo(x - w / 2 + l * 0.2, y - h * 0.6, x + l, y - h);
    g.quadraticCurveTo(x + w / 2 + l * 0.2, y - h * 0.55, x + w * 0.2, y);
    g.fill();
  }
  const up = V(0, 1, 0),
    quad = (a) => {
      const s = Math.sin(a) * 0.5, k = Math.cos(a) * 0.5;
      return { p: [V(-k, 0, -s), V(k, 0, s), V(k, 1, s), V(-k, 1, -s)], n: up };
    },
    geo = cards([quad(0.2), quad(1.25), quad(2.3)]),
    N = small ? Q.by(1500, 1500, 1000, 600) : 6400,
    R = small ? Q.by(10, 10, 9, 7) : 18,
    step = small ? 0.5 : 0.4;
  const mat = new THREE.MeshStandardMaterial({
      map: lighter(tex(c, { repeat: false })),
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 1,
    }),
    im = new THREE.InstancedMesh(geo, mat, N);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  im.userData.live = true;
  im.receiveShadow = true;
  im.count = 0;
  scene.add(im);
  const time = { value: 0 };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uT = time;
    s.vertexShader = 'uniform float uT;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfloat wv = position.y * position.y * (sin(uT * 1.7 + instanceMatrix[3].x * .9 + instanceMatrix[3].z * .6) * .1 + sin(uT * 4.1 + instanceMatrix[3].x * 3.) * .03); transformed.x += wv; transformed.z += wv * .6;',
      );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    );
    matte(s);
  };
  let on = false, ax = 1e9, az = 1e9;
  S.on((q) => {
    on = q.win === 0;
    mat.color.set(q.lawn);
    im.visible = on;
    ax = 1e9;
  });
  const h2 = (a, b) => {
    const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  // Кольцевая сетка размером с видимую поляну. Земля, цвет и наклон отдельной
  // травинки постоянны, при движении меняются только её размер и место в пачке.
  const K = Math.ceil(R / step), side = 2 * K + 1, cells = new Array(side * side);
  const sample = (c, i, j) => {
    c.i = i;
    c.j = j;
    const a = h2(i, j), b = h2(j + 7.3, i - 3.1), x = (i + a - 0.5) * step, z = (j + b - 0.5) * step;
    c.grass = a * b <= 0.72 && G.roadAt(x, z) <= 0.04 && G.walkAt(x, z) <= 0.1 && G.trodAt(x, z) <= 0.3 + b * 0.75 &&
      !blocked(x, z) && !tick.bare(x, z) &&
      (a <= 0.24 || !wood(x, z)) && !verge(G, x, z, 0.32 + b * 0.2);
    if (!c.grass) return;
    // у дорожки трава низкая и редкая: полоса не обрывается стенкой
    const rim = verge(G, x, z, 0.9) ? 0.42 : verge(G, x, z, 1.7) ? 0.72 : 1;
    if (h2(i + 1.7, j - 2.9) > rim + 0.25) {
      c.grass = false;
      return;
    }
    const pt = Math.sin(x * 0.55 + Math.sin(z * 0.4) * 1.7) * Math.sin(z * 0.47 + 1.3) * 0.5 + 0.5,
      dry = Math.max(0, h2(i * 0.23 | 0, j * 0.23 | 0) - 0.55) * 1.5 + (b > 0.93 ? 0.8 : 0),
      k = 0.8 + pt * 0.3 + a * 0.24;
    c.x = x;
    c.y = G.height(x, z) - 0.02;
    c.z = z;
    c.w = (0.3 + b * 0.26) * 1.5;
    c.h = (0.17 + a * 0.17) * (0.6 + pt * 0.75) * (0.35 + 0.65 * rim);
    c.cos = Math.cos(a * 6.28);
    c.sin = Math.sin(a * 6.28);
    c.r = k * (1.12 + dry * 0.45);
    c.g = k * (1.04 + dry * 0.06);
    c.b = k * (0.86 - dry * 0.1);
  };
  const m = new THREE.Matrix4(), col = new THREE.Color();
  let want = true;
  const tick = (p, t) => {
    time.value = t;
    im.visible = on && want;
    if (!on || !want || Math.hypot(p.x - ax, p.z - az) < 2.5) return;
    ax = p.x;
    az = p.z;
    let n = 0;
    const i0 = Math.round(p.x / step), j0 = Math.round(p.z / step);
    for (let i = i0 - K; i <= i0 + K; i++) {
      const row = ((i % side + side) % side) * side;
      for (let j = j0 - K; j <= j0 + K && n < N; j++) {
        const c = cells[row + (j % side + side) % side] ||= {};
        if (c.i !== i || c.j !== j) sample(c, i, j);
        if (!c.grass) continue;
        const d2 = (c.x - p.x) ** 2 + (c.z - p.z) ** 2;
        if (d2 > R * R) continue;
        const f = Math.min(1, (R - Math.sqrt(d2)) / 5),
          w = c.w * (0.5 + 0.5 * f),
          h = c.h * (0.35 + 0.65 * f),
          u = c.cos * w,
          v = c.sin * w;
        im.setMatrixAt(n, m.set(u, 0, v, c.x, 0, h, 0, c.y, -v, 0, u, c.z, 0, 0, 0, 1));
        im.setColorAt(n, col.setRGB(c.r, c.g, c.b));
        n++;
      }
    }
    im.count = n;
    if (n) {
      for (const attr of [im.instanceMatrix, im.instanceColor]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, n * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  };
  tick.show = (v) => {
    want = v;
    im.visible = on && v;
  };
  tick.bare = () => false; // где землю вывернуло взрывом
  tick.redo = (x, z, r) => { // пересеять только рядом с точкой: вся поляна стоит заметного рывка
    if (Math.hypot(x - ax, z - az) > R + r + 3) return;
    for (const c of cells) if (c && Math.abs(c.i * step - x) < r + 1 && Math.abs(c.j * step - z) < r + 1) c.i = null;
    ax = 1e9;
  };
  return tick;
}
