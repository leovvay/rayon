import * as THREE from 'three';
import { cfg } from '../ui/settings.js';

// Меткий выстрел в голову: голова слетает с плеч, катится как мяч, её можно пнуть.
// Работает только на убитых взрослых и только если кровь включена в настройках.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), GONE = 0.0001;

export function makeHeads({ loose, blood, audio, lite, flesh = (b) => b }) {
  const list = [], MAX = lite ? 5 : 12, at = V(), d0 = V(), c0 = V(), box = new THREE.Box3();
  const meat = new THREE.MeshStandardMaterial({ color: '#5a0c0c', roughness: 0.35 }),
    bone = new THREE.MeshStandardMaterial({ color: '#d8c9a8', roughness: 0.7 }),
    capG = new THREE.SphereGeometry(0.056, 12, 6, 0, 6.2832, 0, 1.45).scale(1, 0.42, 1),
    boneG = new THREE.CylinderGeometry(0.014, 0.017, 0.05, 8).translate(0, 0.02, -0.012);
  const stump = (flip = 1) => {
    const g = new THREE.Group(), a = new THREE.Mesh(capG, meat);
    g.add(a, new THREE.Mesh(boneG, bone));
    g.scale.y = flip;
    g.traverse((o) => (o.userData.live = true));
    return g;
  };
  const drop = (o) => {
    if (o.cap) o.cap.removeFromParent();
    if (o.head.scale.x < 0.01) o.head.scale.copy(o.size);
    o.f.cut = 0;
  };
  // подогнать под нынешнее тело: на дальнем и ближнем плане у человека разные фигуры
  const fit = (o) => {
    const h = o.f.head;
    if (h !== o.head) {
      o.head.scale.copy(o.size);
      o.head = h;
      o.size.copy(h.scale);
    }
    h.scale.setScalar(GONE);
    if (o.cap.parent !== h.parent) h.parent.add(o.cap);
    o.cap.position.copy(h.position);
    o.cap.position.y += 0.052;
    o.cap.position.z -= 0.01;
  };
  return {
    list,
    // f: у кого есть head; still(): лежит ли он ещё мёртвым
    off(f, dir, still = () => !!f.dead, pow = 1) {
      if (!(cfg.gore > 0) || f.cut || f.o?.safe || f.o?.kid || !f.head || f.body?.scale.x < 0.01) return false;
      const h = f.head;
      h.updateWorldMatrix(true, true);
      const ball = new THREE.Group(), copy = h.clone(true);
      box.makeEmpty();
      h.traverse((m) => {
        if (!m.isMesh || !m.visible) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
      });
      if (box.isEmpty()) return false;
      box.getCenter(c0);
      h.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
      ball.quaternion.copy(copy.quaternion);
      const back = ball.quaternion.clone().invert();
      copy.position.sub(c0).applyQuaternion(back);
      copy.quaternion.identity();
      ball.position.copy(c0);
      ball.add(copy);
      const under = stump(-1);
      under.position.copy(copy.position);
      under.position.y += 0.035;
      ball.add(under);
      ball.traverse((m) => {
        m.userData.live = true;
        m.matrixAutoUpdate = true;
        if (m.isMesh) m.frustumCulled = true;
      });
      const b = flesh(loose.add(ball, {
        h: [0.09, 0.105, 0.1],
        m: 0.3,
        round: true,
        e: 0.34,
        mu: 0.7,
        snd: 'flesh',
        ttl: 120,
      }));
      const l = Math.hypot(dir.x, dir.z) || 1, k = (0.5 + Math.random() * 0.35) * pow;
      d0.copy(dir).setY(0).divideScalar(l);
      loose.push(
        b,
        at.copy(c0).addScaledVector(d0, -0.1).setY(c0.y + 0.05).clone(),
        d0.x * k,
        1.15 + Math.random() * 0.4,
        d0.z * k,
      );
      const o = { f, head: h, size: h.scale.clone(), cap: stump(), still, t: 0, b, sp: 0 };
      f.cut = 1;
      fit(o);
      list.push(o);
      if (list.length > MAX) drop(list.shift());
      audio.hit('splat', c0);
      return true;
    },
    update(dt) {
      for (let i = list.length - 1; i >= 0; i--) {
        const o = list[i];
        if (o.f.gone || !o.still()) {
          drop(o);
          list.splice(i, 1);
          continue;
        }
        fit(o);
        // бьёт из шеи толчками, голова капает на лету
        if ((o.t += dt) > 2.6 || (o.sp -= dt) > 0) continue;
        o.sp = 0.16 + o.t * 0.12;
        o.cap.getWorldPosition(at);
        d0.set(0, 1, 0).transformDirection(o.cap.matrixWorld);
        blood.spurt(at, d0, 1 - o.t / 3);
        if (o.t < 1.2 && !o.b.gone) blood.drip(o.b.p, 1.5);
      }
    },
  };
}
