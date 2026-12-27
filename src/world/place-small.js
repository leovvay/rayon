// Мелочи двора: лавки, баки, фонари, заборчики.
import { EXTRA } from '../core/config.js';
import { LAMPS } from './daytime.js';
import { buildReal, REAL } from './yard.js';
import * as THREE from 'three';
import { buildProps } from './props.js';

// фонарь не стоит в машине и не торчит из стены: у гаражей уходит за них, в других местах чуть в сторону
function clear(lamps, cars, G, world) {
  const back = EXTRA.lampsBack.slice(), row = [35, -86];
  const busy = (x, z) => {
    const q = { x, y: 0.5, z };
    world.resolve(q, 0.3);
    return Math.hypot(q.x - x, q.z - z) > 0.02 || cars.some((o) => {
      const dx = x - o.pos.x, dz = z - o.pos.z, s = Math.sin(o.a), c = Math.cos(o.a);
      const u = dx * s + dz * c, w = dz * s - dx * c;
      return Math.abs(w) < o.S.W + 0.75 && u < o.S.f + 0.9 && u > o.S.r - 0.9;
    });
  };
  for (let i = lamps.length - 1; i >= 0; i--) {
    const [x, z] = lamps[i];
    if (!busy(x, z)) continue;
    let to = Math.hypot(x - row[0], z - row[1]) < 40 ? back.shift() : null;
    for (let r = 0.6; r < 7 && !to; r += 0.4) {
      for (let k = 0; k < 16 && !to; k++) {
        const X = x + Math.cos(k * 0.393) * r, Z = z + Math.sin(k * 0.393) * r;
        if (!busy(X, Z) && G.roadAt(X, Z) < 0.2) to = [X, Z];
      }
    }
    if (to) lamps[i] = to;
    else lamps.splice(i, 1);
  }
}

export async function placeSmall(
  { D, G, M, autos, backs, benches, breath, drive, lowFences, porches, r, scene, shops, touch, world },
) {
  const lamps = [];
  drive.forEach((d, i) => {
    if (i % 19 === 6) {
      const k = 4.0 / d.f[0];
      const p = [d.x - (d.f[1] - d.x) * k, d.z - (d.f[2] - d.z) * k];
      if (G.roadAt(...p) < 0.2) lamps.push(p);
    }
  });
  for (const [x, z] of [[-52, -44], [-40, -18], [-28, 16], [-14, -30], [-70, -22], [20, 60]]) {
    if (G.roadAt(x, z) < 0.2) lamps.push([x, z]);
  }
  const play = [], kinds = ['swing', 'sand', 'slide', 'shroom', 'arcs', 'carpet'];
  D.play.filter((p) => Math.hypot(...p.p[0]) < 190).forEach((p, i) => {
    const c = p.p.slice(0, 4).reduce((s, q, _, a) => [s[0] + q[0] / a.length, s[1] + q[1] / a.length], [0, 0]);
    [[-4, -3], [3.6, 3], [3.4, -3.4], [-3.4, 3.6]].forEach((o, k) =>
      play.push({ k: kinds[(i * 2 + k) % 6], x: c[0] + o[0], z: c[1] + o[1], a: r() * 6 })
    );
  });
  for (const [x, z] of [[52, -34], [62, -46], [74, -58], [98, -50], [116, -34], [104, 6], [84, 2], [68, -12]]) {
    play.push({ k: kinds[Math.floor(r() * 5)], x, z, a: r() * 6 });
  }
  for (const b of D.benches) if (Math.hypot(...b) < 200) benches.push({ x: b[0], z: b[1], a: r() * 6 });
  const bins = D.bins.map((b) => [b[0], b[1], 0.4]);
  await breath(52);
  const real = buildReal({ scene, M, world, G, touch });
  porches.filter((p) => !p.col && new THREE.Vector3().setFromMatrixPosition(p.m).length() < 75).forEach((p) => {
    const v = new THREE.Vector3(-1.75, 0, 7.4).applyMatrix4(p.m),
      q = new THREE.Vector3(-0.78, 0, 2.72).applyMatrix4(p.m),
      f = Math.atan2(p.m.elements[8], p.m.elements[10]);
    bins.push([v.x, v.z, f + r.range(-0.2, 0.2), '#33383a']);
    real.pot(q.x, q.z, f);
  });
  for (const p of porches) {
    const v = new THREE.Vector3(0, 0, p.col ? 0.7 : 1.5).applyMatrix4(p.m);
    LAMPS.push([v.x, v.z, 2.62, 2]);
  }
  for (const { w, p, q } of backs) real.back(w, p, q);
  for (const [x, z, y] of real.porchAt) {
    for (const q of shops.portals) if (Math.hypot(q.a[0] - x, q.a[2] - z) < 4) q.a = [x, y, z];
  }
  await breath(57);
  real.done();
  lamps.push(...REAL.lampsAt);
  clear(lamps, autos.cars, G, world);
  await breath(58);
  const propInfo = { lowFences, lamps, benches, bins, play, loose: true };
  buildProps(scene, D, M, world, G, propInfo);
  return { bins, propInfo };
}
