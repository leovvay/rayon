import * as THREE from 'three';
import { canvas, clamp, merge, paint } from '../core/utils.js';

// Нитро. Баллоны стоят на дорогах: проехал через них, бак полный. В гараже ставят свои, они заряжаются сами.
export const FULL = 3.4; // на сколько секунд хватает одного баллона
const REST = 45, BACK = 38; // через сколько вернётся баллон на дороге и зарядится свой
export const tanks = (o) => o.tune?.[16] || 0;

const bottle = () => {
  const P = [[0, 0], [0.13, 0], [0.15, 0.03], [0.15, 0.5], [0.12, 0.58], [0.05, 0.63], [0.045, 0.68], [0, 0.68]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const c = '#1e5fd0', L = [paint(new THREE.LatheGeometry(P, 20).toNonIndexed(), c)];
  L.push(
    paint(new THREE.CylinderGeometry(0.153, 0.153, 0.16, 20, 1, true).translate(0, 0.3, 0).toNonIndexed(), '#e9ecef'),
  );
  L.push(paint(new THREE.CylinderGeometry(0.03, 0.03, 0.09, 10).translate(0, 0.72, 0).toNonIndexed(), '#b9bdc0'));
  L.push(
    paint(new THREE.TorusGeometry(0.055, 0.014, 6, 14).rotateX(1.57).translate(0, 0.76, 0).toNonIndexed(), '#c3372c'),
  );
  for (const g of L) g.deleteAttribute('uv');
  return merge(L);
};

export function makeNitro({ scene, autos, fx, audio, world, say, spots, touch, el, key }) {
  const M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.45 }), G = bottle();
  const [c, g] = canvas(64, 64), q = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  q.addColorStop(0, 'rgba(120,190,255,.9)');
  q.addColorStop(0.5, 'rgba(60,130,255,.35)');
  q.addColorStop(1, 'rgba(40,90,255,0)');
  g.fillStyle = q;
  g.fillRect(0, 0, 64, 64);
  const glow = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(c),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const disc = new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2);
  const list = spots.map(([x, z]) => {
    const o = new THREE.Group(), b = new THREE.Mesh(G, M), d = new THREE.Mesh(disc, glow);
    b.castShadow = !touch;
    d.position.y = 0.05;
    o.add(b, d);
    o.userData.live = true;
    o.position.set(x, world.height(x, z), z);
    scene.add(o);
    return { x, z, o, b, off: 0 };
  });
  // пламя из-под бампера: два конуса, живут на той машине, где жмут
  const F = new THREE.Group(),
    cone = new THREE.ConeGeometry(0.075, 0.9, 10, 1, true).rotateX(-Math.PI / 2)
      .translate(0, 0, -0.45);
  const hot = [['#7db8ff', 1], ['#ffffff', 0.5]].map(([color, k]) => {
    const m = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(cone, m);
      f.position.x = s * 0.3;
      f.scale.setScalar(k);
      F.add(f);
    }
    return m;
  });
  F.visible = false;
  F.userData.live = true;
  scene.add(F);
  const v = new THREE.Vector3();
  let t = 0, was = '', told = 0, burn = false, puff = 0;
  const fill = el.querySelector('i');
  return {
    list,
    get on() {
      return burn;
    },
    // в гараже поставили баллоны: сразу полные
    fit(o) {
      o.nos = tanks(o);
    },
    update(dt, mine, want) {
      t += dt;
      const p = mine?.pos;
      for (const s of list) {
        if (s.off > 0) {
          s.off -= dt;
          if (s.off <= 0) s.o.visible = true;
          continue;
        }
        s.b.rotation.y = t * 1.6;
        s.b.position.y = 0.22 + Math.sin(t * 2.2 + s.x) * 0.06;
        if (p && Math.hypot(p.x - s.x, p.z - s.z) < 2.7 && Math.abs(p.y - s.o.position.y) < 3) {
          s.off = REST;
          s.o.visible = false;
          mine.nos = Math.max(1, tanks(mine), Math.min(2, (mine.nos || 0) + 1));
          audio.hit('take', p);
          if (told++ < 2) say(touch ? 'нитро! Держи кнопку с огнём' : 'нитро! Держи X');
        }
      }
      const cap = mine ? tanks(mine) : 0;
      if (cap && mine.nos === undefined) mine.nos = cap;
      const now = !!mine && !mine.wreck && want && (mine.nos || 0) > 0 && (mine.v || 0) > -0.5;
      if (now) {
        mine.nos = Math.max(0, mine.nos - dt / FULL);
        mine.jet = Math.min(1, (mine.jet || 0) + dt * 5);
        if (!burn) audio.hit('whoosh', p);
        const S = mine.S;
        autos.W(mine, S.r + 0.04, 0.3, 0, F.position);
        F.rotation.set(0, mine.a, 0);
        F.scale.set(1, 1, 0.75 + Math.random() * 0.7);
        for (const m of hot) m.opacity = 0.5 + Math.random() * 0.4;
        if ((puff -= dt) < 0) {
          puff = 0.05;
          fx.burst(autos.W(mine, S.r - 0.5, 0.28, (Math.random() - 0.5) * 0.7, v), 1, {
            color: '#8fc4ff',
            spread: [0.05, 0.03, 0.05],
            vel: [mine.vx * 0.5, 0.5, mine.vz * 0.5],
            kick: 0.6,
            size: 0.012,
          });
        }
      } else if (mine && cap && !want) mine.nos = Math.min(cap, (mine.nos || 0) + dt / BACK);
      if (mine && !now && mine.jet) mine.jet = Math.max(0, mine.jet - dt * 2.5);
      burn = now;
      F.visible = now;
      // полоска
      const has = !!mine && !mine.wreck && ((mine.nos || 0) > 0.01 || cap > 0),
        k = has ? clamp(mine.nos / Math.max(1, cap, Math.ceil(mine.nos)), 0, 1) : 0,
        s = has ? `${k.toFixed(2)}|${+now}` : '';
      if (s === was) return;
      was = s;
      el.hidden = !has;
      el.classList.toggle('burn', now);
      fill.style.transform = `scaleX(${k})`;
      if (!key) return;
      key.classList.toggle('has', has);
      key.style.setProperty('--nos', k);
    },
  };
}
// где стоят: по одному на разных дорогах, не ближе сотни метров друг к другу
export function nitroSpots(drive, roads, n) {
  const L = [], ok = (x, z, d) => L.every((q) => Math.hypot(q[0] - x, q[1] - z) > d);
  for (const d of drive) {
    if (L.length < Math.ceil(n / 3) && Math.hypot(d.x, d.z) < 170 && ok(d.x, d.z, 60)) L.push([d.x, d.z]);
  }
  for (const D of [130, 90]) {
    for (const r of roads) {
      for (let i = 2; i < r.length - 1; i += 3) {
        const [x, z] = r[i];
        if (L.length < n && Math.hypot(x, z) < 520 && Math.hypot(x, z) > 90 && ok(x, z, D)) L.push([x, z]);
      }
    }
  }
  return L;
}
