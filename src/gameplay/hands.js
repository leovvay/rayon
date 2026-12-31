import * as THREE from 'three';
import { rigid } from '../world/terrain.js';
import { box, canvas, clamp, loft, merge, paint, rng, rod, tex } from '../core/utils.js';
import { fpArm } from '../characters/hero.js';
import { across, BATGAP, fistQ, jab, SEAT, seat, swingBat } from '../characters/grip.js';
import { SWEAR, tough } from '../npc/talk.js';
import { ARMS, CHOP, GUN, HURT, part, shoots } from './arsenal.js';
import { makeCharges } from './charges.js';
import { makeHeads } from './heads.js';
import { makeLimbs } from './limbs.js';
import { BURN, GASH } from './blood.js';
import { cfg } from '../ui/settings.js';
import { SLASH } from './scars.js';
import { CAN, makeGraffiti, paintModel, paints } from './graffiti.js';

// Руки: кулак, бутылки, спички. Всё, что летит, считается честно: стены, потолок, машины, люди.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  NAMES = [
    'кулак',
    'бутылка',
    'спички',
    'петарды',
    'молотов',
    'бита',
    'нож',
    ...ARMS.map((k) => GUN[k].name),
    'баллон',
    'маркер',
    'мачете',
  ],
  // 0-14 под рукой, 15-19 в рюкзаке
  SLOTS = [null, CHOP, 7, 5, 4, 6, 1, 3, 2, 0, null, null, null, null, null, 19, 20, null, null, null],
  APPLE = 9; // яблоко летит как бутылка, но с этим номером
const bottleGeo = () =>
  new THREE.LatheGeometry(
    [[0, 0], [0.031, 0], [0.034, 0.01], [0.034, 0.13], [0.03, 0.155], [0.014, 0.19], [0.0125, 0.235], [0.015, 0.237], [
      0.015,
      0.25,
    ], [0, 0.25]].map((p) => new THREE.Vector2(...p)),
    14,
  );
const BAZOOKA = 15;
const COL = ['#3f6b3a', '#6b3d18', '#5d7f86', '#6b3d18'];

export function makeHands({ scene, cam, world, G, stair, autos, fx, life, audio, shops, api, places }) {
  const tears = []; // что оторвёт взрывом в ближайшие кадры
  let heads = null, limbs = null; // отлетевшие головы, руки и ноги
  const headless = (q) => {
    const f = q.o.slump?.find((s) => s.k === q.k);
    if (f) heads.off(f, q.dir, () => !!f.box.parent);
  };
  let boomer = null,
    charges = null,
    loose = null,
    guns = null,
    trig = false,
    loadT = 0,
    rec = 0,
    heat = 0,
    zoom = 0,
    zoomOn = false,
    vm = null,
    hm = null,
    graf = null,
    pk = 0,
    shots = 0,
    crimeT = 0,
    hotT = 0;
  const A = Object.fromEntries(
    ARMS.map((k) => [k, { own: k === 7, mag: k === 7 ? 8 : 0, ammo: k === 7 ? 48 : 0, more: 0 }]),
  );
  // купленное и подобранное остаётся после перезагрузки
  try {
    const q = JSON.parse(localStorage.getItem('rayon.arms') || 'null') || {};
    for (const k of ARMS) {
      const [own, mag, ammo, more] = Array.isArray(q[k]) ? q[k] : [];
      if (!Number.isFinite(mag) || !Number.isFinite(ammo)) continue;
      A[k] = {
        own: !!own && (!GUN[k].toss || ammo > 0),
        mag: clamp(mag | 0, 0, GUN[k].mag),
        ammo: clamp(ammo | 0, 0, GUN[k].max),
        more: clamp(more | 0, 0, 9), // такие же стволы про запас
      };
    }
  } catch { /* хранилища нет */ }
  let armsK = '', armsT = 0;
  let all = null; // главный включил «все стволы»: тут лежит то, что у него было на самом деле
  const keepArms = () => {
    if (all) return;
    const s = JSON.stringify(Object.fromEntries(ARMS.map((k) => [k, [+A[k].own, A[k].mag, A[k].ammo, A[k].more]])));
    if (s === armsK) return;
    armsK = s;
    try {
      localStorage.setItem('rayon.arms', s);
    } catch { /* хранилища нет */ }
  };
  const stuff = () => {
    for (const k of ARMS) Object.assign(A[k], { own: true, mag: GUN[k].mag, ammo: GUN[k].max });
    n = Math.max(n, 5);
    bag.molotov = Math.max(bag.molotov | 0, 5);
    bag.petard = Math.max(bag.petard | 0, 5);
  };
  const cross = document.getElementById('cross'),
    am = new THREE.Vector3(),
    mz = new THREE.Vector3();
  const r = rng(77),
    geo = bottleGeo(),
    glass = COL.map((c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.08,
        metalness: 0.1,
        envMapIntensity: 1.8,
        transparent: true,
        opacity: 0.86,
      })
    );
  const appleG = merge([
      paint(
        (() => {
          const g = new THREE.SphereGeometry(0.037, 14, 10), A = g.attributes.position;
          for (let i = 0; i < A.count; i++) {
            const e = Math.hypot(A.getX(i), A.getZ(i)) / 0.037;
            A.setY(i, A.getY(i) * (0.78 + 0.22 * e) + 0.075);
          }
          g.computeVertexNormals();
          return g;
        })(),
        '#a8321f',
      ),
      rod([0, 0.1, 0], [0.004, 0.122, 0.002], 0.0022, '#4a3524'),
    ]),
    appleM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  const label = new THREE.MeshStandardMaterial({ color: '#c9bd98', roughness: 0.8 }),
    mk = (k) => {
      if (k === APPLE) return new THREE.Mesh(appleG, appleM);
      const m = new THREE.Mesh(geo, glass[k]),
        l = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0347, 0.0347, 0.055, 14, 1, true).translate(0, 0.075, 0),
          label,
        );
      m.add(l);
      return m;
    };
  const dot = (stops, s = 64) => {
    const [c, g] = canvas(s), q = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    for (const [a, k] of stops) q.addColorStop(a, k);
    g.fillStyle = q;
    g.fillRect(0, 0, s, s);
    return tex(c, { repeat: false });
  };
  const flameT = (() => {
    const [c, g] = canvas(64, 128);
    for (
      const [w, h, k] of [[25, 108, 'rgba(255,120,20,.75)'], [17, 82, 'rgba(255,190,60,.95)'], [
        9,
        48,
        'rgba(255,250,215,1)',
      ]]
    ) {
      g.fillStyle = k;
      g.filter = 'blur(3px)';
      g.beginPath();
      g.moveTo(32, 124 - h);
      g.bezierCurveTo(32 + w, 124 - h * 0.45, 32 + w, 122, 32, 124);
      g.bezierCurveTo(32 - w, 122, 32 - w, 124 - h * 0.45, 32, 124 - h);
      g.fill();
    }
    return tex(c, { repeat: false });
  })();
  const glowT = dot([[0, 'rgba(255,170,80,.75)'], [0.35, 'rgba(255,130,50,.28)'], [1, 'rgba(255,110,30,0)']]),
    soots = [0, 1, 2, 3].map((n) => { // копоть: рыжий ореол, чёрное пятно с рваным краем, прожжённая середина с пеплом
      const [c, g] = canvas(256),
        r = rng(50 + n * 13),
        puff = (R, k, a, col, d) => {
          for (let i = 0; i < k; i++) {
            const q = r() * 6.283,
              l = Math.sqrt(r()) * d,
              x = 128 + Math.cos(q) * l,
              y = 128 + Math.sin(q) * l,
              w = R * r.range(0.6, 1.3),
              e = g.createRadialGradient(x, y, 0, x, y, w);
            e.addColorStop(0, `rgba(${col},${a})`);
            e.addColorStop(1, `rgba(${col},0)`);
            g.fillStyle = e;
            g.fillRect(x - w, y - w, w * 2, w * 2);
          }
        };
      puff(46, 26, 0.12, '48,27,12', 62);
      puff(30, 60, 0.26, '14,10,7', 48);
      puff(17, 70, 0.6, '5,4,3', 26);
      g.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const q = r() * 6.283, L = r.range(30, 66);
        for (let l = 14; l < L; l += 3) {
          const x = 128 + Math.cos(q + l * 0.004) * l,
            y = 128 + Math.sin(q + l * 0.004) * l,
            w = 13 * (1 - l / (L + 8)) + 4,
            e = g.createRadialGradient(x, y, 0, x, y, w);
          e.addColorStop(0, 'rgba(7,5,4,.2)');
          e.addColorStop(1, 'rgba(7,5,4,0)');
          g.fillStyle = e;
          g.fillRect(x - w, y - w, w * 2, w * 2);
        }
      }
      puff(20, 40, 0.5, '4,3,2', 22);
      for (let i = 0; i < 34; i++) {
        const q = r() * 6.283, l = r.range(4, 26);
        g.fillStyle = `rgba(${r() < 0.5 ? '120,112,102' : '70,60,50'},${r.range(0.1, 0.32)})`;
        g.beginPath();
        g.arc(128 + Math.cos(q) * l, 128 + Math.sin(q) * l, r.range(0.6, 1.7), 0, 7);
        g.fill();
      }
      g.strokeStyle = 'rgba(0,0,0,.9)';
      for (let i = 0; i < 9; i++) {
        let x = 128, y = 128, q = r() * 6.283;
        g.lineWidth = r.range(1, 2.4);
        g.beginPath();
        g.moveTo(x, y);
        for (let k = 0; k < 5; k++) {
          q += r.range(-0.6, 0.6);
          x += Math.cos(q) * 9;
          y += Math.sin(q) * 9;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      return tex(c, { repeat: false });
    }),
    sootT = soots[0],
    emberT = dot([[0, 'rgba(255,120,30,0)'], [0.35, 'rgba(255,90,20,.15)'], [0.52, 'rgba(255,150,60,.95)'], [
      0.66,
      'rgba(200,40,8,.5)',
    ], [1, 'rgba(120,10,0,0)']]),
    smokeT = dot([[0, 'rgba(150,150,150,.5)'], [0.5, 'rgba(120,120,120,.22)'], [1, 'rgba(110,110,110,0)']]);
  // бутылка с фитилём и бита
  const ragG = merge([
      paint(new THREE.CylinderGeometry(0.012, 0.014, 0.05, 8).translate(0, 0.262, 0), '#d5cbb4'),
      paint(loft([[0.28, 0.016, 0.012], [0.31, 0.022, 0.01], [0.345, 0.012, 0.006]], 8, 0.3, 3), '#c9bd9f'),
    ]),
    ragM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
    mkMol = () => {
      const m = mk(0), g = new THREE.Mesh(ragG, ragM), f = flame();
      f.position.y = 0.33;
      f.scale.set(0.09, 0.2, 1);
      m.add(g, f);
      m.userData.f = f;
      return m;
    };
  // нож: клинок со спуском и долом, деревянная ручка на заклёпках
  const knifeG = (() => {
    const q = new THREE.Shape();
    q.moveTo(-0.0125, 0);
    q.lineTo(-0.0125, 0.11);
    q.quadraticCurveTo(-0.0115, 0.146, 0.0085, 0.172);
    q.quadraticCurveTo(0.0085, 0.15, 0.0125, 0.128);
    q.lineTo(0.0125, 0);
    q.closePath();
    const b = new THREE.ExtrudeGeometry(q, {
      depth: 0.0008,
      bevelEnabled: true,
      bevelThickness: 0.0013,
      bevelSize: 0.0034,
      bevelOffset: -0.0034,
      bevelSegments: 2,
      curveSegments: 14,
    }).translate(0, 0.008, -0.0004);
    const w = new THREE.CapsuleGeometry(0.0125, 0.088, 5, 14).scale(1.05, 1, 0.72).translate(0, -0.058, 0),
      L = [
        paint(b, '#cfd3d6'),
        paint(w, '#4a2d1b'),
        box(0.03, 0.007, 0.016, 0, 0.004, 0, '#a08a4e'),
        box(0.0035, 0.092, 0.001, 0.0035, 0.066, 0.0019, '#8d9296'),
        box(0.0035, 0.092, 0.001, 0.0035, 0.066, -0.0019, '#8d9296'),
      ];
    for (const y of [-0.028, -0.058, -0.088]) {
      L.push(
        paint(
          new THREE.CylinderGeometry(0.0026, 0.0026, 0.0196, 10).rotateX(Math.PI / 2).translate(0, y, 0),
          '#b8a25c',
        ),
      );
    }
    return merge(L);
  })();
  // мачете: длинный клинок, к концу шире, лезвие светлее, ручка с тремя заклёпками
  const chopG = (() => {
    const q = new THREE.Shape();
    q.moveTo(-0.016, 0);
    q.lineTo(-0.017, 0.2);
    q.quadraticCurveTo(-0.019, 0.33, -0.018, 0.385);
    q.quadraticCurveTo(-0.004, 0.432, 0.02, 0.424);
    q.quadraticCurveTo(0.043, 0.4, 0.041, 0.345);
    q.quadraticCurveTo(0.03, 0.2, 0.02, 0.05);
    q.lineTo(0.018, 0);
    q.closePath();
    const b = new THREE.ExtrudeGeometry(q, {
      depth: 0.0012,
      bevelEnabled: true,
      bevelThickness: 0.0012,
      bevelSize: 0.006,
      bevelOffset: -0.006,
      bevelSegments: 2,
      curveSegments: 16,
    }).translate(0, 0.004, -0.0006);
    paint(b, '#6d7275');
    const p = b.attributes.position, c = b.attributes.color;
    for (let i = 0; i < p.count; i++) { // заточка блестит, у обуха ржавые пятна
      const x = p.getX(i), y = p.getY(i), edge = x > 0.018 + Math.min(1, y / 0.34) * 0.016 ? 1.75 : 1;
      const rust = Math.sin(y * 61 + x * 90) * Math.sin(y * 23) > 0.55 ? 0.7 : 1;
      c.setXYZ(i, c.getX(i) * edge, c.getY(i) * edge * rust, c.getZ(i) * edge * rust * rust);
    }
    const w = loft(
        [[-0.128, 0.019, 0.0105], [-0.118, 0.022, 0.012], [-0.098, 0.0165, 0.0115], [-0.05, 0.0175, 0.012], [
          -0.012,
          0.0165,
          0.011,
        ], [0.004, 0.019, 0.0115]],
        14,
        0.4,
        3,
      ),
      L = [b, paint(w, '#23201d')];
    for (const y of [-0.02, -0.06, -0.1]) {
      L.push(
        paint(
          new THREE.CylinderGeometry(0.0032, 0.0032, 0.0255, 10).rotateX(Math.PI / 2).translate(0, y, 0),
          '#b8a25c',
        ),
      );
    }
    return merge(L);
  })();
  const batG = merge([
    paint(
      new THREE.LatheGeometry(
        [
          [0, 0],
          [0.021, 0.004],
          [0.022, 0.02],
          [0.0135, 0.035],
          [0.0145, 0.2],
          [0.02, 0.36],
          [0.031, 0.56],
          [0.034, 0.74],
          [0.03, 0.8],
          [0.012, 0.822],
          [0, 0.824],
        ].map((p) => new THREE.Vector2(...p)),
        16,
      ),
      '#b08a56',
    ),
    paint(new THREE.CylinderGeometry(0.0165, 0.0155, 0.2, 12).translate(0, 0.13, 0), '#23201e'),
    paint(new THREE.CylinderGeometry(0.0345, 0.0338, 0.012, 16).translate(0, 0.66, 0), '#7d2a22'),
  ]);
  const nailG = merge(
      Array.from(
        { length: 13 },
        (_, i) =>
          new THREE.CylinderGeometry(0.0034, 0.0014, 0.062, 7).translate(0, 0.052, 0).rotateZ(
            Math.PI / 2 + Math.sin(i * 5) * 0.12,
          ).rotateY(i * 2.4).translate(0, 0.6 + i * 0.0145, 0),
      ),
    ),
    bigG = merge(
      [[0, 0], [0.023, 0], [-0.023, 0], [0.0115, 0.02], [-0.0115, 0.02], [0.0115, -0.02], [-0.0115, -0.02]].map((
        [x, z],
      ) => paint(new THREE.CylinderGeometry(0.011, 0.011, 0.07, 8).translate(x, 0, z), '#a5261f')).concat(
        paint(new THREE.CylinderGeometry(0.0355, 0.0355, 0.022, 14), '#23262a'),
        box(0.003, 0.03, 0.003, 0, 0.048, 0, '#8d8a80'),
      ),
    );
  const spitG = merge([
      paint(new THREE.SphereGeometry(0.02, 8, 6).scale(1, 0.8, 1.6), '#cfd6c4'),
      paint(new THREE.SphereGeometry(0.012, 7, 5).translate(0.012, 0.006, -0.036), '#dfe4d6'),
      paint(new THREE.SphereGeometry(0.009, 6, 5).translate(-0.012, -0.005, -0.055), '#dfe4d6'),
    ]),
    spitM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, transparent: true, opacity: 0.85 }),
    petG = merge([
      paint(new THREE.CylinderGeometry(0.011, 0.011, 0.07, 10), '#a5261f'),
      paint(new THREE.CylinderGeometry(0.0115, 0.0115, 0.016, 10).translate(0, 0.012, 0), '#d8c23a'),
      box(0.003, 0.03, 0.003, 0, 0.048, 0, '#8d8a80'),
    ]),
    propM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const flame = () => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flameT,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    s.scale.set(0.022, 0.05, 1);
    s.center.set(0.5, 0.05);
    return s;
  };
  const stickG = merge([
      box(0.0024, 0.044, 0.0024, 0, 0.022, 0, '#c9a870'),
      paint(new THREE.SphereGeometry(0.0028, 8, 6).scale(1, 1.4, 1).translate(0, 0.045, 0), '#3b1512'),
    ]),
    stickM = new THREE.MeshBasicMaterial({ vertexColors: true }),
    burntM = new THREE.MeshBasicMaterial({ color: '#0c0a09' });

  // ── руки от первого лица ──
  const rig = new THREE.Group(), arms = [];
  scene.add(rigid(rig));
  rig.visible = false;
  const buildArms = () => {
    for (const a of arms.splice(0)) a.removeFromParent();
    for (const s of [-1, 1]) {
      const g = fpArm(s, ...api.sleeve());
      g.userData.s = s;
      rig.add(g);
      arms.push(g);
    }
  };
  buildArms();
  const held = mk(0), match = new THREE.Mesh(stickG, stickM), mf = flame();
  const pet = new THREE.Mesh(petG, propM), pf = flame();
  pet.add(pf);
  pf.position.y = 0.062;
  pet.frustumCulled = false;
  const mol = mkMol(),
    bat = new THREE.Mesh(batG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
  bat.frustumCulled = false;
  const nails = new THREE.Mesh(
    nailG,
    new THREE.MeshStandardMaterial({ color: '#aab0b4', roughness: 0.32, metalness: 0.85 }),
  );
  nails.frustumCulled = false;
  bat.add(nails);
  const knife = new THREE.Mesh(
    knifeG,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.55, envMapIntensity: 1.5 }),
  );
  knife.frustumCulled = false;
  knife.visible = false;
  const chop = new THREE.Mesh(
    chopG,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.4, envMapIntensity: 0.8 }),
  );
  chop.frustumCulled = false;
  chop.visible = false;
  mol.traverse((o) => {
    o.frustumCulled = false;
  });
  held.visible =
    match.visible =
    pet.visible =
    mol.visible =
    bat.visible =
      false;
  match.scale.setScalar(1.6);
  match.add(mf);
  mf.position.y = 0.045;
  held.traverse((o) => {
    o.frustumCulled = false;
  });
  match.frustumCulled = false;

  // ── бутылки, которые валяются по району ──
  const bag = api.talk.bag, soot = [], lie = [];
  const drop = (x, z, y, stand = r() < 0.45) => {
    const m = mk(Math.floor(r() * 4)), h = y ?? G.height(x, z);
    m.position.set(x, h + (stand ? 0 : 0.034), z);
    m.rotation.set(stand ? 0 : Math.PI / 2, 0, r() * 6.28);
    m.userData.live = true;
    scene.add(m);
    const o = { m, x, z, y: h, back: 0 };
    lie.push(o);
    life.spots.push({
      x,
      z,
      y: () => {
        const f = world.height(x, z, h + 0.3);
        return Math.abs(f - h) < 1.1 ? f : -99;
      },
      rad: 1.0,
      label: () => 'поднять бутылку',
      test: () => m.visible && !life.ride,
      act: () => {
        m.visible = false;
        o.back = 90;
        n = Math.min(9, n + 1);
        mode = 1;
        show();
        audio.hit('clink', m.position);
      },
    });
  };
  for (const [x, z, y, st] of places) drop(x, z, y, st);

  let rest = 9,
    gait = 0,
    swap = 0,
    lastM = -1,
    put = 0,
    spitCd = 0,
    seeded = false,
    mode = 0,
    n = 0,
    sw = 0,
    side = 1,
    hitAt = -1,
    lit = 0,
    first = false,
    cool = 0,
    evn = 0;
  const fly = [],
    stuck = [],
    ray = new THREE.Raycaster(),
    el = document.getElementById('item'),
    dir = V(),
    eye = V(),
    tmp = V(),
    q = new THREE.Quaternion(),
    up = V(0, 1, 0);
  let ap = false;
  const cans = {}, wideOf = (m) => m === 1 || m === 4 || (m > 15 && m < 20);
  let paintD = 2, nodT = 0;
  const have1 = () => (ap ? bag.apple | 0 : n);
  const show = () => {
    el.textContent = (mode === 1 && ap ? 'яблоко' : NAMES[mode]) +
      (mode === 1
        ? ` ${have1()}`
        : mode === 3
        ? (bag.bomb ? `: связка ${bag.bomb}` : ` ${bag.petard}`)
        : mode === 4
        ? ` ${bag.molotov}`
        : GUN[mode]?.toss
        ? ` ${A[mode].ammo}` + (mode === 17 && charges?.placed ? `, стоит ${charges.placed}` : '')
        : mode === CHOP
        ? ''
        : paints(mode)
        ? `: ${graf.cap(mode).t}`
        : mode > 6
        ? (loadT > 0 ? ' перезаряжаю' : all ? ' ∞' : ` ${A[mode].mag} / ${A[mode].ammo}`)
        : '');
    el.dataset.k = mode;
    document.documentElement.classList.toggle('gun', shoots(mode));
    document.documentElement.classList.toggle('bomb', !!GUN[mode]?.toss);
    document.documentElement.classList.toggle('c4', mode === 17);
    document.documentElement.classList.toggle('paint', paints(mode));
    if (paints(mode)) {
      graf.warm();
      const c = graf.hex(mode);
      el.style.setProperty('--ink', c);
      if (cans[mode]) cans[mode].userData.tint.color.set(c);
    }
  };
  show();
  const keepSlots = () => {
    try {
      localStorage.setItem(all ? 'rayon.slots.all' : 'rayon.slots', JSON.stringify(SLOTS));
    } catch { /* хранилища нет */ }
  };
  try {
    const q = JSON.parse(localStorage.getItem('rayon.slots') || 'null');
    if (Array.isArray(q) && q.length >= 9 && q.length <= SLOTS.length) {
      q.forEach((v, i) => {
        SLOTS[i] = v === null || (Number.isInteger(v) && v >= 0 && v < NAMES.length) || typeof v === 'string'
          ? v
          : null;
      });
      // старый порядок никто не трогал: разложить по-новому, длинные стволы вперёд
      if (q.slice(0, 7).join() === '0,5,6,1,4,2,3') {
        const own = ARMS.filter((k) => k !== 7 && A[k].own).sort((a, b) => !!GUN[b].long - !!GUN[a].long),
          rest = q.slice(7).filter((v) => typeof v === 'string'),
          L = [null, CHOP, 7, 5, 4, 6, 1, 3, 2, 0, null, null, null, null, null, 19, 20, null, null, null];
        for (const v of [...own, ...rest]) {
          const e = L.indexOf(null);
          if (e >= 0) L[e] = v;
        }
        L.forEach((v, i) => SLOTS[i] = v);
      }
    }
  } catch { /* хранилища нет */ }
  try {
    // баллон и маркер живут в рюкзаке: карманы остаются стволам
    if (localStorage.getItem('rayon.paintslot') !== '3') {
      localStorage.setItem('rayon.paintslot', '3');
      SLOTS.forEach((v, i) => (v === 19 || v === 20) && (SLOTS[i] = null));
      SLOTS[15] = 19;
      SLOTS[16] = 20;
      if (!SLOTS.includes(0)) SLOTS[Math.max(9, SLOTS.indexOf(null))] ??= 0;
      keepSlots();
    }
    if (localStorage.getItem('rayon.chopslot') !== '1') { // мачете появилось позже: в первую свободную ячейку
      localStorage.setItem('rayon.chopslot', '1');
      const e = SLOTS[1] === null ? 1 : SLOTS.indexOf(null, 10);
      if (!SLOTS.includes(CHOP) && e >= 0) SLOTS[e] = CHOP;
      keepSlots();
    }
  } catch { /* хранилища нет */ }
  const shards = (at, k, v = [0, 0.4, 0]) => {
    fx.burst(at, 30, { color: COL[k], spread: [0.05, 0.05, 0.05], vel: v, kick: 2.1, size: 0.03 });
    audio.hit('glass', at);
  };
  const decal = (map, at, nr, s, add) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(s, s),
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        fog: !add,
        blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
    );
    m.position.copy(at).addScaledVector(nr, add ? 0.012 : 0.007);
    m.quaternion.setFromUnitVectors(V(0, 0, 1), nr);
    m.renderOrder = add ? 5 : 4;
    scene.add(m);
    return m;
  };

  // первый удар луча на отрезке: стены, пол, подъезд, машины, люди
  function trace(a, b) {
    const d = V().subVectors(b, a), l = d.length();
    if (l < 1e-6) return null;
    d.divideScalar(l);
    let best = null;
    const take = (t, nr, kind, o) => {
      if (t <= l && (!best || t < best.t)) best = { t, n: nr, kind, o, at: a.clone().addScaledVector(d, t) };
    };
    const near = Math.hypot(...stair.local(a.x, a.z)) < 18 || api.den(a), rooms = shops.near(a);
    if (near || rooms.length) {
      ray.set(a, d);
      ray.far = l;
      ray.near = 0;
      for (const h of ray.intersectObjects([...(near ? api.solids : []), ...rooms], true)) {
        if (!h.face || !h.object.visible || h.object.isSprite) continue;
        const nr = h.face.normal.clone().transformDirection(h.object.matrixWorld);
        if (nr.dot(d) > 0) nr.negate();
        take(h.distance, nr, 'wall');
        break;
      }
    }
    const k = world.ray(a.x, a.z, b.x, b.z, a.y);
    if (k < 1) take(k * l, V(-d.x, 0, -d.z).normalize(), 'wall');
    const h = life.inside(a.x, a.z, a.y) ? -99 : world.height(b.x, b.z, b.y);
    if (b.y < h) take(a.y > h ? (l * (a.y - h)) / Math.max(1e-4, a.y - b.y) : 0, V(0, 1, 0), 'floor');
    for (const i of world.trunksAlong(b.x, b.z, b.x, b.z)) {
      const c = world.circles[i];
      if (
        c.man || c.loose || Math.abs(c[0] - b.x) > 1.5 || Math.abs(c[1] - b.z) > 1.5 || b.y > G.height(c[0], c[1]) + 6
      ) continue;
      if (Math.hypot(b.x - c[0], b.z - c[1]) < c[2]) take(l * 0.5, V(b.x - c[0], 0, b.z - c[1]).normalize(), 'wall');
    }
    if (l > 0.02) {
      api.zoo?.()?.ray(
        (cx, cz, R) => (Math.hypot(b.x - cx, b.z - cz) < R ? l * 0.5 : -1),
        () => b.y,
        take,
        d,
        () => 1e9,
      );
    }
    for (const f of life.folk) {
      const p = f.g.position;
      if (Math.hypot(b.x - p.x, b.z - p.z) < 0.34 && b.y > p.y && b.y < p.y + 1.75 * f.h) {
        take(l * 0.5, d.clone().negate(), 'man', f);
      }
    }
    return best;
  }
  function launch(kind, p, v, k = 0, mine = true) {
    const m = kind === 'bottle'
      ? mk(k)
      : kind === 'molotov'
      ? mkMol()
      : kind === 'spit'
      ? new THREE.Mesh(spitG, spitM)
      : kind === 'petard'
      ? new THREE.Mesh(k === 1 ? bigG : petG, propM)
      : new THREE.Mesh(stickG, stickM);
    m.position.copy(p);
    m.userData.live = true;
    scene.add(m);
    const o = { kind, m, p: p.clone(), v: v.clone(), k, t: 0, w: V(r.range(-14, 14), 0, r.range(-14, 14)) };
    if (kind === 'match') {
      o.f = flame();
      o.f.position.y = 0.045;
      m.scale.setScalar(1.6);
      m.add(o.f);
    }
    if (kind === 'petard') {
      o.f = flame();
      o.f.position.y = 0.062;
      m.add(o.f);
      o.fuse = 1.9;
    }
    o.mine = mine;
    fly.push(o);
    if (mine) {
      api.event([{ bottle: 1, match: 2, spit: 4, petard: 6, molotov: 7 }[kind], k, p.x, p.y, p.z, v.x, v.y, v.z]);
    }
    return o;
  }
  function land(o, h, i) {
    fly.splice(i, 1);
    if (o.kind === 'molotov') {
      o.m.removeFromParent();
      boomer?.molotov(h.at.clone(), h.n, o.mine, h.car || null);
      shards(h.at, 0, [o.v.x * 0.1, 1, o.v.z * 0.1]);
      if (h.kind === 'man') life.knock(h.o, o.v.x * 0.3, o.v.z * 0.3);
      return;
    }
    if (o.kind === 'bottle' && o.k === APPLE) {
      o.m.removeFromParent();
      fx.burst(h.at.addScaledVector(h.n, 0.03), 16, {
        color: '#e3d6a4',
        vel: [h.n.x, 0.6, h.n.z],
        kick: 1.3,
        size: 0.022,
      });
      audio.hit('splat', h.at);
      if (h.kind === 'beast') api.zoo().hurt(h.o, 2, o.v.x * 0.1, 0.8, o.v.z * 0.1);
      if (h.kind === 'man' && o.mine) {
        api.talk.bark(h.o, 'swear');
        life.mood(h.o, tough(h.o) ? 'mad' : 'fear', tough(h.o) ? 12 : 5);
      }
      return;
    }
    if (o.kind === 'bottle') {
      o.m.removeFromParent();
      const v = [o.v.x * 0.12 + h.n.x, Math.max(0.3, h.n.y), o.v.z * 0.12 + h.n.z];
      shards(h.at.addScaledVector(h.n, 0.03), o.k, v);
      if (h.kind === 'beast') api.zoo().hurt(h.o, 9, o.v.x * 0.3, 1.6, o.v.z * 0.3);
      if (h.kind === 'man') life.knock(h.o, o.v.x * 0.28, o.v.z * 0.28);
      return;
    }
    if (o.kind === 'spit') {
      o.m.removeFromParent();
      audio.hit('splat', h.at);
      if (h.kind === 'beast') {
        api.zoo().flee(h.o, api.p.x, api.p.z, 3);
        return;
      }
      if (h.kind === 'man') {
        if (o.mine) {
          life.talk(h.o, 'spit');
          life.mood(h.o, tough(h.o) ? 'mad' : 'fear', tough(h.o) ? 13 : 5);
        }
        return;
      }
      const m = new THREE.Mesh(spatG, spatM);
      m.position.copy(h.at).addScaledVector(h.n, 0.008);
      m.quaternion.setFromUnitVectors(V(0, 0, 1), h.n);
      m.rotateZ(r() * 6);
      m.scale.setScalar(r.range(0.7, 1.3));
      m.renderOrder = 4;
      scene.add(m);
      spat.push({ m, t: 0, run: Math.abs(h.n.y) < 0.5 });
      if (spat.length > 40) spat.shift().m.removeFromParent();
      return;
    }
    const top = h.n.y < -0.5;
    o.m.position.copy(h.at);
    if (top) {
      o.m.quaternion.setFromUnitVectors(up, V(r.range(-0.35, 0.35), -1, r.range(-0.35, 0.35)).normalize());
      const s = burnt(h.at, h.n, r.range(0.5, 0.92)),
        g = decal(glowT, h.at, h.n, 1.5, true),
        em = decal(emberT, h.at, h.n, 0.3, true);
      s.scale.setScalar(0.12);
      em.position.addScaledVector(h.n, 0.004);
      stuck.push({ ...o, s, g, em, burn: r.range(13, 20), t: 0, top, ash: 0.6 });
      if (stuck.length > 60) {
        const i = stuck.findIndex((q) => q.done), e = stuck.splice(Math.max(0, i), 1)[0];
        for (const x of [e.g, e.em, e.f]) x?.removeFromParent();
      }
      keep();
    } else {
      o.m.rotation.set(Math.PI / 2, 0, r() * 6);
      if (h.n.y < 0.5) o.m.position.y = world.height(h.at.x + h.n.x * 0.05, h.at.z + h.n.z * 0.05, h.at.y) + 0.004;
      else burnt(h.at, h.n, r.range(0.1, 0.17), true);
      stuck.push({ ...o, burn: 2.4, t: 0 });
    }
  }
  // следы копоти: остаются навсегда, переживают перезагрузку
  function burnt(at, nr, s, small = false) {
    const m = decal(soots[Math.floor(r() * 4)], at, nr, s);
    m.rotateZ(r() * 6.28);
    m.userData.s = s;
    soot.push(m);
    let i;
    if (soot.length > 170 && (i = soot.findIndex((q) => !q.userData.old)) >= 0) soot.splice(i, 1)[0].removeFromParent();
    m.userData.small = small;
    m.userData.n = nr.clone();
    return m;
  }
  const keep = () => {
    try {
      localStorage.setItem(
        'rayon.soot',
        JSON.stringify(
          soot.filter((m) => !m.userData.old && !m.userData.small).slice(-110).map((m) =>
            [m.position.x, m.position.y, m.position.z, m.userData.n.x, m.userData.n.y, m.userData.n.z, m.userData.s]
              .map((v) => +v.toFixed(3))
          ),
        ),
      );
    } catch { /* хранилища нет */ }
  };
  const stickAt = (at, n) => {
    const m = new THREE.Mesh(stickG, burntM);
    m.scale.setScalar(1.6);
    m.position.copy(at);
    m.quaternion.setFromUnitVectors(up, V(r.range(-0.5, 0.5), n.y < 0 ? -1 : 1, r.range(-0.5, 0.5)).normalize());
    scene.add(m);
    return m;
  };
  // подъезд уже пожжён до нас: чёрные пятна и огарки на потолке
  const wait = [[0, 9], [1, 13], [2, 8], [3, 10], [4, 5], [5, 7], [6, 11], [7, 4]].filter(([f]) => f < stair.floors),
    seedOld = () => {
      const at = wait.findIndex(([f]) => Math.abs(stair.F(f) + 0.7 - api.p.y) < 1.8);
      if (at < 0 || Math.hypot(...stair.local(api.p.x, api.p.z)) > 7) return;
      const [f, k] = wait.splice(at, 1)[0];
      {
        for (let i = 0; i < k; i++) {
          const mid = i % 5 < 3,
            [x, z] = stair.W(r.range(-1.0, 0.8), mid ? r.range(-1.5, -0.3) : r.range(-4.8, -3.0)),
            y = stair.F(f) + (mid ? 2.7 : 1.3),
            a = V(x, y, z),
            h = trace(a, V(x, y + 2.2, z));
          if (!h || h.n.y > -0.5) continue;
          const m = burnt(h.at, h.n, r.range(0.28, 0.72));
          m.userData.old = true;
          if (r() < 0.7) m.add(stickAt(V(0, 0, 0), V(0, 1, 0)).rotateX(1.2));
        }
      }
    };
  const old = () => {
    try {
      for (const q of JSON.parse(localStorage.getItem('rayon.soot') || '[]')) {
        const n = V(q[3], q[4], q[5]), at = V(q[0], q[1], q[2]).addScaledVector(n, -0.007);
        burnt(at, n, q[6]);
      }
    } catch { /* хранилища нет */ }
  };
  // петарда
  const spat = [],
    puffs = [],
    spatG = new THREE.CircleGeometry(0.028, 12).scale(1.25, 1, 1),
    spatM = new THREE.MeshStandardMaterial({
      color: '#c3ccb6',
      roughness: 0.05,
      transparent: true,
      opacity: 0.62,
      envMapIntensity: 2,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
    });
  function boom(at, mine = true, big = false) {
    if (big && boomer) {
      boomer.blast(at, 5.2, 0.62, mine);
      for (let i = 0; i < 14; i++) {
        boomer.puff(
          i % 2,
          at.x,
          at.y + 0.2,
          at.z,
          r.range(-3, 3),
          r.range(1, 4.5),
          r.range(-3, 3),
          0.5,
          1.9,
          r.range(0.4, 1.3),
        );
      }
    }
    audio.hit('boom', at);
    fx.burst(at, 26, { color: '#a5261f', spread: [0.05, 0.05, 0.05], vel: [0, 1.6, 0], kick: 3.6, size: 0.022 });
    fx.burst(at, 16, { color: '#3a3733', spread: [0.05, 0.02, 0.05], vel: [0, 1.2, 0], kick: 2.4, size: 0.02 });
    const y = world.height(at.x, at.z, at.y + 0.3);
    if (at.y - y < 0.5) burnt(V(at.x, y, at.z), V(0, 1, 0), r.range(0.7, 1.1), true);
    for (const [map, s, d, add] of [[glowT, 5, 0.16, true], [smokeT, 1.2, 1.9, false], [smokeT, 0.9, 2.6, false]]) {
      const o = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map,
          transparent: true,
          depthWrite: false,
          blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
        }),
      );
      o.position.copy(at).add(V(r.range(-0.2, 0.2), 0.25, r.range(-0.2, 0.2)));
      o.scale.setScalar(s);
      scene.add(o);
      puffs.push({ o, t: 0, d, s, add });
    }
    for (const f of life.folk) {
      const p = f.g.position, dx = p.x - at.x, dz = p.z - at.z, d = Math.hypot(dx, dz);
      if (d < 2.7 && Math.abs(p.y - at.y) < 1.8) {
        const k = (5.2 * (1 - d / 3.4)) / (d || 1);
        life.knock(f, dx * k, dz * k, 'boom');
        if (d < 1.8) hands.tear(f, dx / (d || 1), dz / (d || 1), 0.75 * (1 - d / 1.9));
      }
    }
    life.crowd(at.x, at.z, at.y, 'boom', 16);
    api.zoo?.()?.blast(at, 2.9, 0.8);
    api.birds?.()?.scare(at.x, at.z, 40);
    for (const o of autos.cars) {
      const d = Math.hypot(o.pos.x - at.x, o.pos.z - at.z);
      if (d < 2.6 && Math.abs(o.pos.y - at.y) < 2.4) {
        const id = ['fl', 'fr', 'bl', 'br', 'ws', 'rs'].filter((q) => !o.broken.has(q))[Math.floor(r() * 3)];
        if (id) autos.smash(o, id, [0, 1.4, 0]);
        autos.api.hurt(o, 17);
      }
    }
    loose?.blast(at, 3.2, 2.4);
    const dx = api.p.x - at.x, dz = api.p.z - at.z, d = Math.hypot(dx, dz) || 0.1;
    api.shake(clamp(1.4 - d * 0.12, 0, 1));
    if (d < 2.1 && Math.abs(api.p.y - at.y) < 1.8) api.floor((dx / d) * 4, (dz / d) * 4, 'подорвался');
  }
  // удар: сперва люди, потом машины, потом стены
  // другой игрок под рукой или на линии огня: решает тот, кто бьёт, иначе задержка сети съедает удары
  const mate = (reach) => {
    let b = null;
    const L = Math.hypot(dir.x, dir.z) || 1;
    for (const o of api.mates()) {
      if (o.rag || o.veh?.car) continue;
      const dx = o.x - eye.x, dz = o.z - eye.z, d = Math.hypot(dx, dz) || 0.01;
      if (
        d < reach && Math.abs(o.y + 1.2 - eye.y) < 1.7 && (d < 0.5 || (dx * dir.x + dz * dir.z) / d / L > 0.6) &&
        (!b || d < b.d)
      ) b = { d, o };
    }
    return b;
  };
  const mateRay = (a, v, max) => {
    let b = null;
    for (const o of api.mates()) {
      if (o.rag || (o.veh?.car && o.veh === life.ride)) continue;
      const lift = api.lift(o.x, o.z),
        dx = o.x - a.x,
        dz = o.z - a.z,
        h = Math.hypot(v.x, v.z) || 1e-6,
        s = (dx * v.x + dz * v.z) / h,
        off = Math.abs(dx * v.z - dz * v.x) / h;
      if (s < 0.3 || off > (o.veh?.car ? 0.7 : 0.38)) continue;
      const t = s / h, y = a.y + v.y * t - o.y - lift, top = 1.82 - o.low * 0.6;
      if (t < max && y > -0.05 && y < top && (!b || t < b.t)) {
        b = { t, o, part: part(y / top, off), at: a.clone().addScaledVector(v, t) };
      }
    }
    return b;
  };
  const hitMark = (dead, top = false) => {
    cross?.classList.remove('hit', 'dead', 'top');
    void cross?.offsetWidth;
    cross?.classList.add('hit', ...(dead ? ['dead'] : []), ...(top ? ['top'] : []));
  };
  // что отлетело у живого игрока, одним числом для сети: 1 голова, дальше парами левая и правая
  const PARTS = ['el', 'arms', 'kn', 'l'];
  const chopAt = (q) => {
    if (!q) return 0;
    if (q.k === 'head') return 1;
    if (q.k === 'body') return 4 + (Math.random() < 0.5 ? 1 : 0);
    const k = q.k === 'arms' && q.s > 0.55 ? 'el' : q.k === 'l' && q.s > 0.4 ? 'kn' : q.k;
    return 2 + PARTS.indexOf(k) * 2 + q.i;
  };
  // мачете: куда смотришь, то и отлетает
  const d1 = V(), a1 = V();
  const hack = (f) => {
    const q = limbs?.aim(f, eye, dir);
    if (!q) return false;
    const p = f.g.position, l = Math.hypot(dir.x, dir.z) || 1, was = !!f.dead;
    let part = q.k, side = q.i;
    if (part === 'arms' && q.s > 0.55) part = 'el';
    if (part === 'l' && q.s > 0.4) part = 'kn';
    d1.set(dir.x / l, 0, dir.z / l);
    // корпус: первый удар режет, по лежащему второй в то же место рубит пополам
    if (part === 'body') {
      if (!(cfg.gore > 0) || f.o.kid) return false;
      const n = f.down ? (f.down.cleft = (f.down.cleft || 0) + 1) : 0;
      a1.copy(eye).addScaledVector(dir, q.t);
      if (was && n > 1 && limbs.off(f, 'body', 0, d1)) {
        guns.blood.hit(a1, d1, 2, { wall: true });
        guns.blood.pool(f, 0.3, 1.2);
      } else {
        guns.blood.hit(a1, dir, 1.4, { f, wall: true, sore: GASH });
        audio.hit('chop', a1);
        guns.wound(f, 26, d1, 'body', true, 0.3);
      }
      hitMark(!was && !!f.dead);
      api.crime?.('knife', p, f);
      api.shake(0.5);
      return true;
    }
    f.head.getWorldPosition(tmp);
    if (part === 'head') {
      if (!was) guns.wound(f, 400, d1, 'head', true, 0.5);
      if (!f.dead || !heads.off(f, d1)) return false;
      guns.blood.hit(tmp, d1, 2, { f, wall: true });
      audio.hit('chop', tmp);
    } else {
      f[part][side].getWorldPosition(tmp);
      const hurt = limbs.off(f, part, side, d1);
      if (!hurt) return false;
      guns.blood.hit(tmp, d1, 1.6, { f, wall: true, sore: GASH });
      if (!was) {
        // без ноги не ходят, вооружённый без руки не воюет, без двух рук тоже не жилец
        guns.wound(f, f.o.gear || f.maim > 1 || hurt > 1 ? 400 : 40 * hurt, d1, 'body', true, 0.2);
        if (!f.dead) {
          f.hits = 0;
          life.knock(f, d1.x * 2, d1.z * 2);
          f.hits = 0;
        }
      }
    }
    hitMark(!was && !!f.dead, part === 'head');
    api.crime?.('knife', p, f);
    api.shake(0.5);
    return true;
  };
  const tilt = () => (r() < 0.5 ? -1 : 1) * r.range(0.35, 1.1); // наклон зарубки
  let pend = null, props = null; // props: лавки и заборы, которые можно разнести
  function strike() {
    eye.copy(api.eye());
    api.dir(dir);
    audio.hit('swing', eye);
    const bt = mode === 5, ch = mode === CHOP, kn = mode === 6 || ch;
    const mt = mate(bt || ch ? 2.3 : 2.05);
    if (mt) {
      const o = mt.o, l = Math.hypot(dir.x, dir.z) || 1;
      o.px = dir.x / l;
      o.pz = dir.z / l;
      api.event([10, o.j % 1e6, mode, dir.x / l, dir.z / l, ch ? chopAt(limbs?.aim(o.hero.rig, eye, dir)) : 0]);
      tmp.set(o.x, o.y + (kn ? 1.15 : 1.55), o.z);
      audio.hit(kn ? 'stab' : 'punch', tmp);
      if (bt) audio.hit('bat', tmp);
      api.shake(0.55);
      hitMark();
      guns.blood.hit(tmp, dir, kn || bt ? 1 : 0.35, { f: o.hero.rig, wall: kn || bt, ...(kn ? { sore: GASH } : {}) });
      return;
    }
    const an = api.zoo?.()?.near(eye, dir, bt || ch ? 2.1 : 1.75);
    if (an) {
      const l = Math.hypot(dir.x, dir.z) || 1, k = bt ? 6.5 : kn ? 2.2 : 4.6;
      api.zoo().hurt(an, ch ? 60 : bt ? 30 : kn ? 26 : 8, (dir.x / l) * k, kn ? 1 : 2.6, (dir.z / l) * k);
      if (kn || bt) api.zoo().blood(an);
      audio.hit(kn ? 'stab' : 'punch', an.pos);
      api.shake(0.45);
      return;
    }
    let best = null;
    for (const f of [...life.folk, ...life.sitters]) {
      if (f.down) {
        f.head.getWorldPosition(tmp);
        const d = Math.hypot(tmp.x - eye.x, tmp.z - eye.z),
          g = Math.hypot(f.g.position.x - eye.x, f.g.position.z - eye.z),
          q = Math.min(d, g);
        if (q < 1.5 && Math.abs(tmp.y - eye.y) < 2.2 && (!best || q + 0.5 < best.d)) best = { d: q + 0.5, f };
        continue;
      }
      const p = f.g.position, dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz) || 0.01;
      if (d < (ch ? 2.05 : 1.8) && Math.abs(p.y + 0.9 - eye.y) < 1.6 && (dx * dir.x + dz * dir.z) / d > 0.55) {
        const w = d + (1 - (dx * dir.x + dz * dir.z) / d / (Math.hypot(dir.x, dir.z) || 1)) * 3;
        if (!best || w < best.d) best = { d: w, f };
      }
    }
    if (ch && limbs) {
      const m = limbs.bit(eye, dir, 2.4), q = m && best && !best.f.sit && limbs.aim(best.f, eye, dir);
      if (m && (!q || q.d > 0.2 || q.t > m.t + 0.1)) {
        limbs.chop(m, dir);
        guns.blood.hit(m.at, dir, 0.9, { wall: false });
        api.shake(0.4);
        return;
      }
    }
    if (best) {
      const f = best.f, p = f.g.position;
      if (f.sit) {
        life.granny(f);
        return;
      }
      if (f.o.safe) {
        api.say(f.o.pram ? 'с коляской не трогаем' : 'мелких не трогаем');
        life.knock(f, 0.1, 0.1);
        return;
      }
      if (ch && hack(f)) return;
      const k = (api.speed() > 3.6 ? 5.4 : 3.7) * (f.down ? 0.7 : 1) * (bt ? (bag.nbat ? 2 : 1.5) : kn ? 0.8 : 1),
        l = Math.hypot(dir.x, dir.z) || 1;
      if (life.knock(f, (dir.x / l) * k, (dir.z / l) * k)) {
        api.crime?.(kn ? 'knife' : 'hit', p, f);
        audio.hit(kn ? 'stab' : 'punch', p);
        api.shake(kn ? 0.35 : 0.6);
        f.head.getWorldPosition(tmp);
        if (kn) tmp.y -= 0.42;
        guns.blood.hit(tmp, dir, kn || bt ? 1 : 0.35, { f, wall: kn || bt, ...(kn ? { sore: GASH } : {}) });
        if (r() < 0.3) {
          fx.burst(tmp, 1, {
            color: '#efe9d8',
            spread: [0, 0, 0],
            vel: [dir.x * 2, 1.4, dir.z * 2],
            kick: 0.4,
            size: 0.02,
          });
        }
      }
      return;
    }
    const lo = loose?.hit(eye, dir, bt || ch ? 2.2 : 1.8, bt ? 3.4 : ch ? 2 : kn ? 0.9 : 1.7);
    if (lo) {
      api.shake(0.4);
      return;
    }
    const c = autos.hit(eye, dir, bt ? 2.3 : 1.9, bt ? (bag.nbat ? 4.6 : 3.4) : ch ? 2.2 : kn ? 0.55 : 1, kn);
    if (c) {
      if (kn) {
        audio.hit('steel', c.at);
        if (!c.glass) guns.scars.car(c.o, SLASH, c.at, dir, ch ? 0.42 : 0.2, tilt());
        fx.burst(c.at, 7, {
          color: '#ffd9a0',
          spread: [0.02, 0.02, 0.02],
          vel: [-dir.x * 1.4, 1, -dir.z * 1.4],
          kick: 1.3,
          size: 0.007,
        });
      }
      if (bt) {
        audio.hit('bat', c.at);
        fx.burst(c.at, 8, {
          color: '#d8dcdc',
          spread: [0.04, 0.04, 0.04],
          vel: [-dir.x, 0.8, -dir.z],
          kick: 1.4,
          size: 0.014,
        });
      }
      api.shake(c.glass ? 0.6 : 0.4);
      api.crime?.('car', c.at);
      return;
    }
    if (props?.hit(eye, dir, bt || ch ? 2.2 : 1.8, bt ? 1.5 : ch ? 1.1 : kn ? 0.25 : 0.7)) {
      if (bt) audio.hit('bat', eye);
      api.shake(0.4);
      return;
    }
    const h = trace(eye, tmp.copy(eye).addScaledVector(dir, 1.35).clone());
    if (h) {
      audio.hit(kn ? 'steel' : 'punch', h.at);
      if (kn) guns.scars.mark(SLASH, h.at, h.n, ch ? 0.44 : 0.18, tilt());
      api.shake(0.35);
      fx.burst(h.at, 7, {
        color: h.kind === 'floor' ? '#c9ccd0' : '#8d877c',
        spread: [0.03, 0.03, 0.03],
        vel: [h.n.x * 0.7, 0.2, h.n.z * 0.7],
        kick: 0.6,
        size: 0.012,
      });
    }
  }
  // ── стволы ──
  const press = () => { // кнопка от C4
    const k = charges?.fire() || 0;
    if (!k) api.say(A[17].ammo ? 'сначала наклей C4' : 'C4 кончилась: она в оружейном');
    else {
      audio.hit('beep', api.eye());
      crimeT = 0;
    }
    if (!A[17].ammo) {
      A[17].own = false;
      if (mode === 17) mode = 0;
    }
    show();
  };
  const reload = () => {
    if (paints(mode)) return api.palette();
    const g = GUN[mode], s = A[mode];
    if (mode === 17) return press();
    if (g?.toss) return;
    if (!g || loadT > 0 || s.mag >= g.mag) return;
    if (!s.ammo) {
      api.say(mode < 9 ? 'патронов нет: купи в оружейном или забери у патруля' : 'патронов нет: они в оружейном');
      return;
    }
    loadT = g.load;
    zoomOn = false;
    audio.hit('load', api.eye());
    show();
  };
  function fire() {
    const g = GUN[mode], s = A[mode];
    if (!s.mag) {
      audio.hit('dry', api.eye());
      trig = false;
      cool = 0.25;
      reload();
      return;
    }
    if (!all) s.mag--;
    cool = g.cd;
    rec = 1;
    heat = Math.min(1, heat + (g.auto ? 0.16 : 0.3));
    shots++;
    show();
    eye.copy(api.eye());
    api.aim(am, eye);
    const seat = api.seat(),
      v = seat ? Math.min(3, api.speed()) : api.speed(),
      sp = g.spread * (1 + heat * 1.6) * (v > 3.6 ? 3 : v > 0.5 ? 1.6 : 1) * (1 - zoom * 0.55);
    am.x += r.range(-sp, sp);
    am.y += r.range(-sp, sp);
    am.z += r.range(-sp, sp);
    am.normalize();
    if (seat === 2) api.pane(am);
    if (g.rocket) {
      if (first) mz.set(0.13 * (1 - zoom), -0.06, -0.9).applyQuaternion(cam.quaternion).add(cam.position);
      else (hm || H0()).getWorldPosition(mz).addScaledVector(am, g.len);
      const p0 = eye.clone().addScaledVector(am, 0.7);
      charges.launch(p0, am.clone(), mz.clone());
      audio.hit(g.snd, mz);
      guns.flash(mz, 1.1);
      // выхлоп назад
      for (let i = 0; i < 16; i++) {
        const b = tmp.copy(eye).addScaledVector(am, -0.9), v = -r.range(3, 9);
        boomer.puff(
          i % 4 ? 1 : 0,
          b.x,
          b.y - 0.05,
          b.z,
          am.x * v + r.range(-0.8, 0.8),
          am.y * v + r.range(0, 0.8),
          am.z * v + r.range(-0.8, 0.8),
          0.22,
          r.range(0.9, 1.8),
          r.range(0.5, 1.4),
        );
      }
      api.kick(g.kick, r.range(-0.4, 0.4) * g.kick);
      api.shake(0.9);
      life.crowd(eye.x, eye.z, eye.y, 'boom', 22);
      if (!s.mag && s.ammo) setTimeout(reload, 400);
      return;
    }
    const from = eye.clone(), base = am.clone(), far = g.range || 140, N = g.pel || 1, H1 = [];
    let mates = 0;
    for (let i = 0; i < N; i++) {
      const dir1 = base.clone();
      if (N > 1) { // картечь: сноп вокруг прицела
        const a = r() * 6.283, l = Math.sqrt(r()) * g.spread;
        dir1.x += Math.cos(a) * l * Math.cos(api.yaw());
        dir1.z -= Math.cos(a) * l * Math.sin(api.yaw());
        dir1.y += Math.sin(a) * l;
        dir1.normalize();
      }
      let h = guns.cast(from, dir1, far, { power: g.car ? Math.min(1.6, 0.6 + g.car * 0.1) : 0.8 });
      const lo = loose?.hit(from, dir1, Math.min(h.t, 32), N > 1 ? 0.7 : 1.5 + (g.push || 0));
      if (lo) h = { t: lo.at.distanceTo(from), at: lo.at, n: dir1.clone().negate(), kind: 'loose' };
      const pr = props?.shot(from, dir1, Math.min(h.t, 45), N > 1 ? 0.8 : 1.6 + (g.push || 0));
      if (pr) h = { t: pr, at: from.clone().addScaledVector(dir1, pr), n: dir1.clone().negate(), kind: 'loose' };
      props?.lamp(from, dir1, Math.min(h.t, far));
      const pm = mateRay(from, dir1, h.t);
      if (pm) {
        h = { t: pm.t, at: pm.at, n: dir1.clone().negate(), kind: 'mate', o: pm.o, part: pm.part };
        pm.o.px = dir1.x;
        pm.o.pz = dir1.z;
        if (pend && pend.o !== pm.o) pend = null;
        pend ||= { o: pm.o, n: 0 };
        pend.n += HURT[N > 1 && pm.part === 'head' ? 'body' : pm.part];
        pend.top = N < 2 && pm.part === 'head';
        if (!mates++) {
          hitMark(false, pm.part === 'head' && N < 2);
          audio.hit('flesh', pm.at);
          guns.blood.hit(pm.at, dir1, 1, { f: pm.o.hero.rig });
        }
      }
      h.dir = dir1;
      H1.push(h);
    }
    const h = H1.find((q) => q.kind === 'mate') || H1[0], dir1 = h.dir;
    if (first) {
      mz.set(0.1 * (1 - zoom), -0.075, -(g.long ? 0.38 : 0.44) - g.len).applyQuaternion(cam.quaternion).add(
        cam.position,
      );
    } else (hm || H0()).getWorldPosition(mz).addScaledVector(dir1, g.long ? g.len : 0.15);
    guns.flash(mz, (first ? 0.3 : 0.5) * (g.back ? 2.2 : g.pel ? 1.8 : g.scope ? 1.4 : 1));
    for (const q of H1.slice(0, 5)) guns.streak(mz.clone(), am.copy(q.dir), q.t);
    audio.hit(g.snd, mz);
    api.kick(g.kick * (0.8 + r() * 0.5) * (1 - zoom * 0.35), r.range(-0.45, 0.45) * g.kick);
    api.shake(g.back ? 1 : g.pel ? 0.55 : 0.22);
    if (g.back) api.recoil(-dir1.x, -dir1.z, g.back);
    if (first && !g.pel && !g.back) {
      fx.burst(tmp.set(0.14, -0.1, -0.42).applyQuaternion(cam.quaternion).add(cam.position), 1, {
        color: '#c9a24a',
        spread: [0, 0, 0],
        vel: [Math.cos(api.yaw()) * 1.7, 1.5, -Math.sin(api.yaw()) * 1.7],
        kick: 0.3,
        size: 0.012,
      });
    }
    const men = new Map(), beasts = new Map(), riders = new Map();
    let car = null, cars = 0;
    H1.forEach((q, i) => {
      if (q.kind === 'mate') return;
      if (i < 6 || q.kind === 'wall') guns.splash(q, q.dir);
      if (q.kind === 'wall') props?.wall?.(q, g.dmg);
      if (q.kind === 'bird') {
        api.birds().kill(q.o, q.dir);
        hitMark(true);
      } else if (q.kind === 'beast') beasts.set(q.o, (beasts.get(q.o) || 0) + 1);
      else if (q.kind === 'man') {
        const m = men.get(q.o) || { n: 0, q };
        m.n++;
        men.set(q.o, m);
      } else if (q.kind === 'rider') {
        const key = q.o.id * 8 + q.k, m = riders.get(key) || { n: 0, q };
        m.n++;
        riders.set(key, m);
      } else if (q.kind === 'car') {
        car = q;
        cars++;
      }
    });
    for (const [o, n] of beasts) {
      api.zoo().hurt(o, g.dmg * 0.9 * n, dir1.x * 2.2, 1.2, dir1.z * 2.2);
      api.zoo().blood(o);
      audio.hit('flesh', h.at);
      hitMark(o.st === 'dead');
    }
    for (const m of riders.values()) { // через стекло
      const head = m.q.part === 'head' && N < 2,
        dead = api.riderHit(m.q.o, m.q.k, g.dmg * m.n * HURT[head ? 'head' : 'body']);
      if (dead && head) headless(m.q);
      audio.hit(head ? 'splat' : 'flesh', m.q.at);
      hitMark(dead, head);
    }
    for (const [f, m] of men) {
      const was = f.down;
      guns.wound(
        f,
        g.dmg * m.n,
        m.q.dir,
        N > 1 && m.q.part === 'head' ? 'body' : m.q.part,
        true,
        (g.push || 0) * Math.min(1, (m.n / N) * 1.6),
      );
      audio.hit('flesh', m.q.at);
      const top = m.q.part === 'head' && N < 2 && !was;
      hitMark(!was && !!f.dead, top);
      if (top) {
        audio.hit('splat', m.q.at);
        guns.blood.hit(m.q.at, m.q.dir, 2);
        if (f.dead) heads.off(f, m.q.dir);
      }
      // сноп картечи или крупный калибр в упор: что под стволом, то и отрывает
      if (f.dead && !top && (N > 1 ? m.n > 4 : (g.push || 0) > 0.9) && m.q.t < (N > 1 ? 5 : 14)) {
        const q = limbs.aim(f, from, m.q.dir);
        if (q?.k === 'head') heads.off(f, m.q.dir, undefined, 1.5);
        else if (q && q.k !== 'body') {
          limbs.off(f, q.k === 'arms' && q.s > 0.5 ? 'el' : q.k === 'l' && q.s > 0.4 ? 'kn' : q.k, q.i, m.q.dir, 1.8);
        }
      }
    }
    if (car) {
      autos.api.hurt(car.o, (g.car ?? (g.auto ? 1.8 : 3)) * cars);
      if (g.back) audio.hit('crash', car.at, 8);
      api.crime?.('car', car.at);
    }
    if (t0 > crimeT) {
      crimeT = t0 + 1.4;
      api.crime?.('gun', from);
      life.crowd(from.x, from.z, from.y, 'boom', 20);
      api.zoo?.()?.scare(from.x, from.z, 30);
      api.birds?.()?.scare(from.x, from.z, 45);
    }
    if (!g.auto || (g.cd > 0.08 ? shots % 2 : !(shots % 3))) {
      const b = h.at;
      api.event([
        9,
        mode,
        from.x,
        from.y - 0.12,
        from.z,
        b.x,
        b.y,
        b.z,
        pend ? pend.n : 0,
        pend ? pend.o.j % 1e6 : 0,
        pend?.top ? 1 : 0,
      ]);
      pend = null;
    }
    if (!s.mag && s.ammo) setTimeout(reload, 180);
  }
  // ствол в руках: от первого лица свой, от третьего в кисти персонажа
  const gunView = (on) => {
    const k = shoots(mode) && on ? mode : 0;
    if (vm && vm.k !== k) {
      api.hero().gunO = null;
      vm.removeFromParent();
      hm.removeFromParent();
      vm = hm = null;
    }
    if (!k) return;
    if (!vm) {
      vm = guns.model(k);
      vm.k = k;
      vm.castShadow = false;
      vm.frustumCulled = false;
      rig.add(vm);
      hm = guns.model(k);
    }
    if (GUN[k].rocket) { for (const m of [vm, hm]) m.geometry = guns.shape(A[k].mag && loadT <= 0 ? k : k + 'e'); }
    api.hero().gunO = hm;
    hm.visible = !first && (!api.seat() || (api.hero().aimK || 0) > 0.05);
    vm.visible = first && !(GUN[k].scope && zoom > 0.6);
  };
  const hG = V(),
    hA = V(),
    hU = V(),
    hC = V(),
    fpTo = (o, s, G, a, u, wide) => {
      const c = o.userData.wide(wide);
      fistQ(o.quaternion, s, a, u);
      o.position.copy(G).sub(hC.copy(c.position).applyQuaternion(o.quaternion));
    };
  const gunArms = (t) => {
    if (!vm) return;
    const L = !!GUN[mode].long,
      z = zoom,
      dn = loadT > 0 ? Math.sin(Math.min(1, (1 - loadT / GUN[mode].load) * 1.02) * Math.PI) : 0,
      sway = Math.sin(t * 1.7) * 0.003 * (1 - z),
      run = api.speed() > 3.6 && !trig && rec <= 0 && !api.seat() ? 1 : 0;
    gunArms.r = (gunArms.r || 0) + (run - (gunArms.r || 0)) * 0.12;
    const q = gunArms.r * (1 - z);
    const T = GUN[mode].rocket; // труба лежит на плече: дальше вбок, прицел слева от неё
    vm.position.set(
      (T ? 0.215 : L ? 0.12 : 0.125) * (1 - z) + (T ? 0.045 * z : 0),
      (T ? -0.19 : L ? -0.135 : -0.115) * (1 - z) - GUN[mode].eye * z + sway - dn * 0.09 - q * 0.04,
      (T ? -0.43 : L ? -0.34 : -0.4) + rec * (L ? 0.035 : 0.03),
    );
    vm.rotation.set(rec * (L ? 0.03 : 0.11) - dn * 0.45 - q * 0.35, q * 0.5, dn * 0.5);
    const [a, b] = arms,
      at = (v, x, y, zz) => v.set(x, y, zz).applyQuaternion(vm.quaternion),
      g = (x, y, zz) => at(hG, x, y, zz).add(vm.position);
    b.visible = vm.visible;
    a.visible = vm.visible && (L || api.seat() < 2 || dn > 0.05); // за рулём вторая рука остаётся на руле
    const k1 = L, fo = GUN[mode].fore;
    fpTo(b, 1, g(0, k1 ? -0.018 : -0.012, 0.01), at(hA, -0.16, 0.34, -1), at(hU, 0, 1, 0.45), false);
    if (k1) {
      fpTo(
        a,
        -1,
        g(fo[0], fo[1] - 0.002 - dn * 0.1, fo[2] + 0.01 + dn * 0.13),
        at(hA, 0.66, 0.62, -0.3),
        at(hU, 0, 0.05, -1),
        false,
      );
    } else fpTo(a, -1, g(-0.02, -0.026 - dn * 0.11, 0.002), at(hA, 0.36, 0.36, -0.95), at(hU, 0.08, 1, 0.4), true);
  };
  const H0 = () => api.hero().hand;
  let t0 = 0, toldC4 = false;
  const bombs = {};
  const hands = {
    // прицел оптический: 0 нет, 1 глаз у окуляра
    get scope() {
      return first && shoots(mode) && GUN[mode].scope ? clamp((zoom - 0.55) / 0.35, 0, 1) : 0;
    },
    get narrow() {
      return shoots(mode) ? GUN[mode].zoom * zoom * (GUN[mode].scope && !first ? 0.5 : 1) : 0;
    },
    get slow() {
      return zoom * (shoots(mode) ? (GUN[mode].scope && first ? 0.84 : 0.45) : 0);
    },
    buy(k, gun, n) { // из магазина: ствол с полным магазином либо патроны
      const s = A[k], g = GUN[k];
      if (gun) {
        if (!SLOTS.includes(k)) {
          const e = SLOTS.indexOf(null);
          if (e >= 0) hands.setSlot(e, k);
        }
        s.own = true;
        s.mag = g.mag;
      }
      s.ammo = Math.min(g.max, s.ammo + n);
      keepArms();
      show();
    },
    trig(v) {
      trig = v && (shoots(mode) || paints(mode));
    },
    aimOn(v) {
      if (mode === 17) {
        if (v) press();
        return;
      }
      if (paints(mode)) { // другой кэп
        if (v) {
          graf.lift();
          graf.next(mode);
          audio.hit('tick', api.eye());
          show();
        }
        return;
      }
      zoomOn = v && mode > 6 && mode !== CHOP;
    },
    get zoom() {
      return zoom;
    },
    get aiming() {
      return zoomOn;
    },
    // оптика открывается только от первого лица
    get optics() {
      return zoomOn && shoots(mode) && !!GUN[mode].scope;
    },
    reload,
    arms: A,
    // всё оружие и бесконечные патроны: включает только главный
    get rich() {
      return !!all;
    },
    allArms(v) {
      if (v === !!all) return;
      if (v) {
        all = ARMS.map((k) => [k, { ...A[k] }]);
        all.slots = SLOTS.slice();
        // у главного своя раскладка: базука первая, всё стреляющее под рукой. Его прежние карманы ждут выключения
        const L = [BAZOOKA, 17, 8, 16, 18, 13, 11, 12, 14, 0, 10, 9, 7, CHOP, 5, 4, 6, 19, 20, 2];
        try {
          const q = JSON.parse(localStorage.getItem('rayon.slots.all') || 'null');
          if (Array.isArray(q) && q.length === L.length && q.includes(BAZOOKA)) q.forEach((e, i) => L[i] = e);
        } catch { /* хранилища нет */ }
        L.forEach((e, i) => SLOTS[i] = e);
        stuff();
      } else {
        for (const [k, a] of all) Object.assign(A[k], a);
        all.slots.forEach((e, i) => SLOTS[i] = e);
        all = null;
        if (mode > 6 && !hands.has(mode)) hands.pick(0);
      }
      loadT = 0;
      show();
    },
    give2(k, n, twin = false) {
      const s = A[k], g = GUN[k], had = s.own, full = s.ammo >= g.max;
      // поднял второй такой же: он ложится в рюкзак рядом с первым
      if (had && twin && !g.toss && s.more < 9) s.more++;
      else if (had && full) return false;
      if (!had) {
        if (!SLOTS.includes(k)) {
          const e = SLOTS.indexOf(null);
          if (e >= 0) hands.setSlot(e, k);
        }
        s.own = true;
        s.mag = Math.min(g.mag, n);
        n -= s.mag;
      }
      s.ammo = Math.min(g.max, s.ammo + n);
      if (k === 8 && had && A[11].own) A[11].ammo = Math.min(GUN[11].max, A[11].ammo + (n >> 1));
      audio.hit('take', api.p);
      api.say(had ? (twin ? `ещё один: ${g.name}` : `патроны: ${g.name}`) : `подобрал ${g.name}`);
      if (!had && k !== 7 && !(mode > 6 && trig)) hands.pick(k);
      show();
      return true;
    },
    resupply() {
      const s = A[7];
      s.own = true;
      s.mag = 8;
      s.ammo = Math.max(s.ammo, 32);
      loadT = 0;
      show();
    },
    get mode() {
      return mode;
    },
    get count() {
      return n;
    },
    fly,
    stuck,
    lie,
    places,
    soot,
    spat,
    boom,
    get burns() {
      return soot.filter((m) => !m.userData.old && !m.userData.small).length;
    },
    link(b, l, g, s) {
      props = s;
      graf = hands.graf = makeGraffiti({
        scene,
        world,
        autos,
        cast: g.cast,
        audio,
        fx,
        lite: api.lite,
        api: { say: api.say, clock: () => t0, ...api.paint },
      });
      boomer = b;
      loose = l;
      guns = g;
      limbs = hands.limbs = makeLimbs({ loose: l, blood: g.blood, audio, lite: api.lite });
      heads = hands.heads = makeHeads({ loose: l, blood: g.blood, audio, lite: api.lite, flesh: limbs.flesh });
      charges = hands.charges = makeCharges({
        scene,
        M: g.M,
        world,
        autos,
        life,
        audio,
        boom: b,
        trace,
        cast: g.cast,
        mateRay,
        api,
      });
    },
    scorch: (at, nr, s) => burnt(at, nr, s, true),
    brew() {
      const k = n || 3;
      if (!n && bag.molotov > 2) {
        api.say('пустых бутылок нет, собери по двору');
        return;
      }
      bag.molotov = Math.min(20, bag.molotov + k);
      bag.gas = Math.max(bag.gas | 0, 3);
      bag.rag = Math.max(bag.rag | 0, 3);
      n = 0;
      api.talk.save();
      audio.hit('clink', api.eye());
      mode = 4;
      lit = 0;
      show();
      api.say(`коктейлей: ${bag.molotov}, бензин и тряпки в карманах`);
    },
    sell() {
      n = 0;
      if (mode === 1) mode = 0;
      show();
    },
    refresh() {
      if ((mode === 1 && !have1()) || (mode === 3 && !bag.petard && !bag.bomb) || (mode === 4 && !bag.molotov)) {
        mode = 0;
      }
      show();
    },
    spit() {
      if (spitCd > 0 || life.ride || life.locked) return;
      spitCd = 1.1;
      api.dir(dir);
      audio.hit('hork', api.eye());
      setTimeout(() => {
        api.dir(dir);
        eye.copy(api.eye()).addScaledVector(dir, 0.3);
        eye.y -= 0.05;
        launch('spit', eye, V(dir.x * 8.5, dir.y * 8.5 + 1.5, dir.z * 8.5));
        audio.hit('spit', eye);
      }, 330);
    },
    give(k) {
      n = k;
      if (mode === 1 && !have1()) mode = 0;
      show();
    },
    // взять яблоко в руку, чтобы кинуть
    fruit() {
      if (!bag.apple) return;
      ap = true;
      mode = 1;
      lit = 0;
      trig = zoomOn = false;
      loadT = 0;
      show();
    },
    get apple() {
      return ap && mode === 1;
    },
    dress: buildArms,
    pick(i) {
      if (i > 6 && !hands.has(i)) {
        api.say(`${GUN[i].name}: ${i === 8 ? 'забери у патруля или купи' : 'купи'} в оружейном за гаражами`);
        return;
      }
      trig = zoomOn = false;
      loadT = 0;
      if (i === 1) ap = !n && bag.apple > 0;
      if (i === 1 && !have1()) {
        api.say('бутылок нет: ищи у лавок, гаражей и в магазине');
        return;
      }
      if (i === 3 && !bag.petard && !bag.bomb) {
        api.say('петард нет: спроси у Толяна или купи в продуктовом');
        return;
      }
      if (i === 4 && !bag.molotov) {
        api.say('коктейли кончились: бензин в багажнике чёрной машины');
        return;
      }
      if (paints(i) && mode !== i) audio.hit(i === CAN ? 'rattle' : 'tick', api.eye());
      mode = i;
      lit = 0;
      show();
    },
    slot(k) {
      const v = SLOTS[k];
      if (v === null || v === undefined) {
        api.say('ячейка пустая: положи в неё что-нибудь из карманов');
        return;
      }
      if (typeof v === 'string') {
        api.quick(v);
        return;
      }
      hands.pick(v === mode ? 0 : v);
    },
    slots: SLOTS,
    setSlot(k, v) {
      const w = SLOTS.indexOf(v);
      if (v !== null && w >= 0) SLOTS[w] = SLOTS[k];
      SLOTS[k] = v;
      keepSlots();
    },
    clearSlot(k) {
      SLOTS[k] = null;
      keepSlots();
    },
    has: (
      m,
    ) => (m === 1
      ? n > 0 || bag.apple > 0
      : m === 3
      ? bag.petard + (bag.bomb | 0) > 0
      : m === 4
      ? bag.molotov > 0
      : paints(m) || m === CHOP
      ? true
      : m > 6
      ? A[m].own || (m === 17 && !!charges?.placed)
      : true),
    fruitModel: () => new THREE.Mesh(appleG.clone().translate(0, -0.075, 0), appleM),
    // вещь отдельно от рук: для картинок в карманах
    thing(m) {
      const M = (g, a) => new THREE.Mesh(g, a);
      if (m === 0) return fpArm(1, ...api.sleeve());
      if (m === 1) return mk(0);
      if (m === 2) return M(stickG, stickM);
      if (m === 3) return M(bag.bomb ? bigG : petG, propM);
      if (m === 4) {
        const q = mkMol();
        q.userData.f.visible = false;
        return q;
      }
      if (m === 5) {
        const q = M(batG, bat.material);
        if (bag.nbat) q.add(M(nailG, nails.material));
        return q;
      }
      if (m === 6) return M(knifeG, knife.material);
      if (m === CHOP) return M(chopG, chop.material);
      if (paints(m)) return paintModel(m);
      return guns.model(m);
    },
    // выкинуть перед собой: ствол падает на землю, его можно поднять
    toss(m) {
      if (paints(m) || m === CHOP) return false;
      if (m > 6) {
        const s = A[m];
        if (!s.own) return false;
        const two = s.more > 0, out = two ? Math.min(s.ammo, GUN[m].mag) : s.mag + s.ammo;
        api.dir(dir);
        const l = Math.hypot(dir.x, dir.z) || 1;
        guns.drop(
          { x: api.p.x + (dir.x / l) * 2.4, y: api.p.y, z: api.p.z + (dir.z / l) * 2.4 },
          m,
          out,
          300,
        );
        if (two) {
          s.more--;
          s.ammo -= out;
        } else {
          s.own = false;
          s.mag = s.ammo = 0;
          if (!all && SLOTS.includes(m)) hands.clearSlot(SLOTS.indexOf(m));
        }
      } else if (m === 1 && ap && bag.apple) bag.apple--;
      else if (m === 1 && n) n--;
      else if (m === 3 && (bag.petard || bag.bomb)) bag[bag.bomb ? 'bomb' : 'petard']--;
      else if (m === 4 && bag.molotov) bag.molotov--;
      else return false;
      if (mode === m && !hands.has(m)) mode = 0;
      show();
      return true;
    },
    next(d = 1) {
      let k = SLOTS.indexOf(mode);
      for (let i = 0; i < SLOTS.length; i++) {
        k = (k + d + SLOTS.length) % SLOTS.length;
        const m = SLOTS[k];
        if (
          typeof m !== 'number' || (m === 1 && !have1()) || (m === 3 && !bag.petard && !bag.bomb) ||
          (m === 4 && !bag.molotov) || (m > 6 && !hands.has(m))
        ) continue;
        hands.pick(m);
        return;
      }
    },
    use() {
      if (cool > 0 || (life.ride && !(mode > 6 && mode !== CHOP && api.seat())) || life.locked) return;
      if (life.load) {
        life.toss(9.5);
        cool = 0.4;
        sw = 1;
        hitAt = -1;
        return;
      }
      if (api.talk.on) api.talk.close();
      if (shoots(mode) || paints(mode)) {
        trig = true;
        return;
      }
      if (GUN[mode]?.toss) {
        if (!A[mode].ammo) {
          if (mode === 17) press();
          return;
        }
        sw = side = 1;
        hitAt = 0.13;
        cool = GUN[mode].cd;
        if (mode !== 17) audio.hit(mode === 18 ? 'match' : 'pin', api.eye());
        return;
      }
      if (mode > 1 && mode < 5 && !lit) {
        lit = mode === 3 ? 3.2 : mode === 4 ? 14 : 9;
        cool = 0.35;
        audio.hit('match', api.eye());
        return;
      }
      sw = 1;
      side = mode ? 1 : -side;
      hitAt = mode === 5 || mode === CHOP ? 0.19 : mode ? 0.1 : 0.13;
      cool = mode === 5 || mode === CHOP ? 0.5 : mode === 6 ? 0.34 : mode ? 0.45 : 0.32;
      if (!mode || mode >= 5) api.event([3, 0]);
    },
    // что держит другой игрок: ствол опущен, бита в двух руках, остальное в правой
    wear(q, k) {
      q.item = k;
      q.toy?.removeFromParent();
      q.toy = null;
      q.hold = 0;
      const gun = shoots(k);
      if (q.gunM && q.gunM.k !== k) {
        q.gunM.removeFromParent();
        q.gunM = null;
      }
      q.gun = gun ? k : 0;
      if (gun) {
        if (!q.gunM) {
          q.gunM = q.gunO = guns.model(k);
          q.gunM.k = k;
        }
        q.gunM.visible = true;
      } else if (k) {
        q.toy = hands.thing(k);
        seat(q.toy, ...SEAT[k]);
        q.hand.add(q.toy);
        q.hold = k;
        q.auto = true;
      }
    },
    // взрыв рядом: чем ближе, тем больше отрывает. Рубим по одному куску за кадр, чтобы не дёргалось
    tear(f, dx, dz, k) {
      if (!(cfg.gore > 0) || f.o?.safe || f.o?.kid || !f.dead) return;
      const L = [];
      for (const [p, c] of [['kn', 0.75], ['el', 0.6], ['l', 0.35], ['arms', 0.35]]) {
        for (const i of [0, 1]) if (Math.random() < c * k) L.push([p, i]);
      }
      if (Math.random() < 0.55 * k) L.push(['head', 0]);
      if (k > 0.55 && Math.random() < 0.6 * k) L.push(['body', 0]);
      if (!L.length && k > 0.3) L.push([Math.random() < 0.5 ? 'kn' : 'el', Math.random() < 0.5 ? 0 : 1]);
      f.head.getWorldPosition(tmp);
      tmp.y -= 0.35;
      for (let i = 0; i < (api.lite ? 1 : 3); i++) {
        a1.set(dx + (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.5, dz + (Math.random() - 0.5) * 0.9)
          .normalize();
        guns.blood.stain(f, tmp, a1, 0.3 + Math.random() * 0.25, BURN);
      }
      if (tears.length < (api.lite ? 14 : 60)) {
        for (const [p, i] of L) {
          tears.push({ f, p, i, dx, dz, k, d: f.down });
        }
      }
    },
    // уложили живого игрока: пока лежит, голова или рука с ногой лежат отдельно. Ставишь dead = false, и всё снова на месте
    maim(rig, code, dx = 0, dz = 0) {
      const f = { ...rig, dead: true, gone: false, o: {} }, d = V(dx, 0, dz);
      if (d.lengthSq() < 1e-4) d.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      if (code === 1 ? !heads?.off(f, d) : !limbs?.off(f, PARTS[(code - 2) >> 1], code & 1, d)) return null;
      rig.head.getWorldPosition(tmp);
      if (code === 1) guns.blood.hit(tmp, d.normalize(), 2, { wall: true });
      return f;
    },
    // событие от другого игрока
    remote(e, o) {
      if (e[0] > 16) {
        charges?.remote(e, o);
        if (e[0] === 17) {
          o.hero.auto = true;
          o.hero.arm = 1;
        }
        if (e[0] !== 18 || e.length < 8 || !e.every(Number.isFinite)) return;
        e = [9, 15, ...e.slice(2, 5), e[2] + e[5] * 3, e[3] + e[6] * 3, e[4] + e[7] * 3];
      }
      if (e[0] === 9) {
        const k = shoots(e[1]) ? e[1] : 7, q = o.hero;
        if (e.length < 8 || !e.slice(2, 8).every(Number.isFinite)) return;
        if (k !== 15) {
          guns?.remote(
            k,
            V(e[2], e[3], e[4]),
            V(e[5], e[6], e[7]),
            e[9] && e[9] === api.tag() ? clamp(+e[8] || 0, 0, GUN[k].pel ? 10 : 8) : 0,
            o,
            e[10] === 1,
          );
        }
        q.gun = k;
        q.aim = true;
        q.aimA = Math.atan2(e[5] - e[2], e[7] - e[4]);
        q.kickK = 1;
        q.pit = Math.asin(
          clamp((e[6] - e[3]) / Math.max(0.5, Math.hypot(e[5] - e[2], e[6] - e[3], e[7] - e[4])), -0.9, 0.9),
        );
        clearTimeout(q.aimT);
        q.aimT = setTimeout(() => {
          q.aim = false;
        }, 1500);
        clearTimeout(q.gunT);
        if (q.gunM?.k !== k) {
          q.gunM?.removeFromParent();
          q.gunM = guns.model(k);
          q.gunM.k = k;
          q.gunO = q.gunM;
        }
        q.gunM.visible = true;
        q.gunT = setTimeout(() => {
          if (q.gun === q.item) return; // так и держит
          q.gun = 0;
          if (q.gunM) q.gunM.visible = false;
        }, 9000);
        return;
      }
      if (e[0] === 3) {
        o.hero.auto = true;
        o.hero.arm = 1;
        return;
      }
      if (e[0] === 10) {
        o.hero.auto = true;
        o.hero.arm = 1;
        if (e[1] === api.tag() && Math.hypot(api.p.x - o.x, api.p.z - o.z) < 5) {
          api.beaten(e[2] | 0, clamp(+e[3] || 0, -1, 1), clamp(+e[4] || 0, -1, 1), o, clamp(e[5] | 0, 0, 9));
        }
        return;
      }
      if (e[0] === 11) {
        api.feed(e[1], o);
        return;
      }
      if (e[0] === 5) {
        api.talk.over({ g: o.hero.obj, h: 1, o: { face: 0 } }, SWEAR[clamp(e[1] | 0, 0, SWEAR.length - 1)]);
        return;
      }
      if (e[0] === 8) {
        const c = autos.cars[e[1] | 0];
        if (c) boomer?.explode(c, false, true);
        return;
      }
      const kind = { 7: 'molotov', 1: 'bottle', 2: 'match', 4: 'spit', 6: 'petard' }[e[0]];
      if (kind && fly.length < 24) {
        launch(kind, V(e[2], e[3], e[4]), V(e[5], e[6], e[7]), e[1] === APPLE ? APPLE : clamp(e[1] | 0, 0, 3), false);
      }
    },
    update(dt, t, on, firstP) {
      t0 = t;
      if (all) stuff();
      heat = Math.max(0, heat - dt * 1.5);
      rec = Math.max(0, rec - dt * 9);
      zoom += ((zoomOn && on && loadT <= 0 ? 1 : 0) - zoom) * Math.min(1, dt * 12);
      if (loadT > 0 && (loadT -= dt) <= 0) {
        const s = A[mode], g = GUN[mode];
        if (s) {
          const n = Math.min(g.mag - s.mag, s.ammo);
          s.mag += n;
          s.ammo -= n;
        }
        loadT = 0;
        show();
      }
      if (life.load) {
        if (mode) {
          put = mode;
          mode = 0;
          trig = zoomOn = false;
          show();
        }
      } else if (put) {
        mode = put;
        put = 0;
        show();
      }
      if (!on) trig = false;
      if (shoots(mode) && trig && cool <= 0 && loadT <= 0) {
        fire();
        if (!GUN[mode].auto) trig = false;
      }
      const inks = paints(mode) && trig && on && cool <= 0;
      if (inks) {
        eye.copy(api.eye());
        api.aim(am, eye);
        const h = graf.spray(mode, eye, am, dt);
        paintD = h ? h.t : 2;
      } else graf?.lift();
      pk += ((inks ? 1 : 0) - pk) * Math.min(1, dt * 11);
      if (inks && (nodT -= dt) < 0) {
        nodT = 0.5;
        api.event([3, 0]);
      }
      cool -= dt;
      if (t > armsT) {
        armsT = t + 3;
        keepArms();
      }
      spitCd -= dt;
      if (!seeded && on) {
        seeded = true;
        old();
      }
      if (lit) {
        lit -= dt;
        if (lit <= 0) {
          lit = 0;
          if (mode === 3) {
            const big = !!bag.bomb;
            bag[big ? 'bomb' : 'petard']--;
            api.talk.save();
            if (!bag.petard && !bag.bomb) mode = 0;
            show();
            api.dir(dir);
            boom(eye.copy(api.eye()).addScaledVector(dir, 0.4).clone(), true, big);
          } else api.say(mode === 4 ? 'фитиль погас' : 'спичка догорела');
        }
      }
      if (sw > 0) {
        sw = Math.max(0, sw - dt * (mode === 5 || mode === CHOP ? 2.3 : 3.1));
        if (hitAt > 0) {
          hitAt -= dt;
          if (hitAt <= 0) {
            if (mode === 0 || mode === 5 || mode === 6 || mode === CHOP) strike();
            else {
              api.dir(dir);
              eye.copy(api.eye()).addScaledVector(dir, 0.45);
              const T = GUN[mode]?.toss;
              if (T && A[mode].ammo) {
                const v = life.ride?.car ? life.ride : null;
                charges.toss(
                  mode,
                  eye.clone(),
                  V(dir.x * T.v + (v?.vx || 0), dir.y * T.v + T.up, dir.z * T.v + (v?.vz || 0)),
                );
                audio.hit('swing', eye);
                if (!--A[mode].ammo && mode !== 17 && !all) {
                  A[mode].own = false;
                  mode = 0;
                }
                if (mode === 17 && !toldC4) {
                  toldC4 = true;
                  api.say(api.touch ? 'рвануть: кнопка с молнией' : 'рвануть: правая кнопка мыши или R');
                }
                show();
              } else if (mode === 4 && lit) {
                lit = 0;
                launch('molotov', eye, V(dir.x * 14, dir.y * 14 + 1.7, dir.z * 14));
                bag.molotov--;
                api.talk.save();
                audio.hit('swing', eye);
                if (!bag.molotov) mode = 0;
                show();
              } else if (mode === 3 && lit) {
                lit = 0;
                launch('petard', eye, V(dir.x * 9.5, dir.y * 9.5 + 2.2, dir.z * 9.5), bag.bomb ? 1 : 0);
                bag[bag.bomb ? 'bomb' : 'petard']--;
                api.talk.save();
                audio.hit('swing', eye);
                if (!bag.petard && !bag.bomb) mode = 0;
                show();
              } else if (mode === 1 && ap && bag.apple) {
                launch('bottle', eye, V(dir.x * 15, dir.y * 15 + 1.9, dir.z * 15), APPLE);
                bag.apple--;
                api.talk.save();
                if (!bag.apple) {
                  ap = false;
                  mode = 0;
                }
                audio.hit('swing', eye);
                show();
              } else if (mode === 1 && n && !ap) {
                launch('bottle', eye, V(dir.x * 13, dir.y * 13 + 2.2, dir.z * 13), hands.k || 0);
                hands.k = Math.floor(r() * 4);
                n--;
                if (!n) mode = 0;
                audio.hit('swing', eye);
                show();
              } else if (mode === 2 && lit) {
                lit = 0;
                launch('match', eye, V(dir.x * 7.5, dir.y * 7.5 + 1.2, dir.z * 7.5));
                audio.hit('swing', eye);
              }
            }
          }
        }
      }
      const H = api.hero();
      H.arm = sw <= 0 ? pk * 0.95 : mode ? Math.sin(Math.min(1, (1 - sw) * 1.7) * Math.PI) : jab(1 - sw);
      H.swE = sw > 0 ? 1 - sw : 0;
      H.side = side;
      H.hold = mode && !shoots(mode) && on ? mode : 0;
      H.gun = shoots(mode) && on ? mode : 0;
      if (pk > 0.3) H.side = 1;
      H.pit = api.pitch();
      if (rec > 0.8) {
        hotT = 1.4;
        H.kickK = 1;
      }
      hotT = Math.max(0, hotT - dt);
      H.aim = H.gun && (hotT > 0 || trig || zoomOn);
      H.loadK = loadT > 0 && H.gun ? Math.sin(Math.min(1, (1 - loadT / GUN[mode].load) * 1.02) * Math.PI) : 0;
      first = on && firstP;
      rig.visible = first;
      rest = sw > 0 || lit > 0 ? 0 : rest + dt;
      gait += dt * api.speed() * 2.1;
      const inCar = api.seat() === 2;
      H.aimA = api.yaw() + Math.PI;
      H.bare = !api.seat() ? 0 : inCar && !H.aim ? 0 : inCar && !GUN[mode]?.long && loadT <= 0 ? 1 : 2;
      gunView(on && (!inCar || H.aim || loadT > 0), t);
      if (first && inCar && !vm?.visible) rig.visible = false;
      held.geometry = ap ? appleG : geo;
      held.material = ap ? appleM : glass[hands.k || 0];
      held.children[0].visible = !ap;
      held.visible = on && mode === 1 && hitAt <= 0 && have1() > 0;
      pet.visible = on && mode === 3 && !(sw > 0 && hitAt <= 0);
      match.visible = on && mode === 2 && (lit > 0 || cool > -0.2) && !(sw > 0 && hitAt <= 0);
      mf.visible = lit > 0;
      pf.visible = lit > 0;
      if (lit > 0) pf.scale.set(0.02 * (0.8 + Math.sin(t * 43) * 0.3), 0.032 * (0.8 + Math.sin(t * 57) * 0.3), 1);
      if (mf.visible) mf.scale.set(0.022 * (0.9 + Math.sin(t * 31) * 0.12), 0.05 * (0.9 + Math.sin(t * 23) * 0.16), 1);
      mol.visible = on && mode === 4 && !(sw > 0 && hitAt <= 0);
      mol.userData.f.visible = lit > 0;
      if (lit > 0) {
        mol.userData.f.scale.set(0.075 * (0.85 + Math.sin(t * 29) * 0.15), 0.17 * (0.85 + Math.sin(t * 21) * 0.2), 1);
      }
      bat.visible = on && mode === 5;
      nails.visible = bag.nbat > 0;
      pet.geometry = bag.bomb ? bigG : petG;
      knife.visible = on && mode === 6;
      chop.visible = on && mode === CHOP;
      for (const k of [19, 20]) if (cans[k]) cans[k].visible = on && mode === k;
      if (paints(mode) && !cans[mode]) {
        cans[mode] = paintModel(mode);
        cans[mode].userData.tint.color.set(graf.hex(mode));
      }
      const TS = GUN[mode]?.toss;
      for (const k of [16, 17, 18]) {
        const m = bombs[k];
        if (m) m.visible = on && mode === k && A[k].ammo > 0 && !(sw > 0 && hitAt <= 0) && !(cool > 0.12);
      }
      if (TS && !bombs[mode]) {
        bombs[mode] = guns.model(mode);
        bombs[mode].frustumCulled = false;
      }
      if (TS && zoomOn && on && !TS.stick) {
        api.dir(dir);
        charges.arc(
          tmp.copy(api.eye()).addScaledVector(dir, 0.45).clone(),
          V(dir.x * TS.v, dir.y * TS.v + TS.up, dir.z * TS.v),
        );
      } else charges?.arc(null);
      charges?.update(dt, t);
      for (let n = api.lite ? 1 : 2; n && tears.length; n--) {
        const { f, p, i, dx, dz, k, d } = tears.shift(), v = a1.set(dx, 0, dz);
        if (f.gone || !f.dead || f.down !== d) continue;
        const ok = p === 'head' ? heads.off(f, v, undefined, 1.5 + k * 2) : limbs.off(f, p, i, v, 1.6 + k * 2.6);
        if (ok) {
          guns.blood.hit((p === 'head' ? f.head : p === 'body' ? f.body : f[p][i]).getWorldPosition(tmp), v, 1.5, {
            wall: true,
          });
        }
      }
      heads?.update(dt);
      limbs?.update(dt);
      const parent = first ? arms[1].userData.wide(wideOf(mode)) : H.hand;
      for (const o of [held, match, pet, mol, bat, knife, chop, ...Object.values(bombs), ...Object.values(cans)]) {
        if (o.parent !== parent) parent.add(o);
      }
      if (mode !== lastM) {
        if (lastM >= 0) swap = 1;
        lastM = mode;
      }
      swap = Math.max(0, swap - dt * 4.2);
      if (first) {
        rig.position.copy(cam.position);
        rig.quaternion.copy(cam.quaternion);
        if (swap > 0) rig.translateY(-0.26 * swap * swap);
        const V1 = Math.min(1, api.speed() / 5.8),
          run1 = clamp((api.speed() - 3.2) / 2, 0, 1),
          calm = clamp((rest - 1.1) * 2.2, 0, 1);
        if (life.load) rig.visible = true;
        for (const a of arms) {
          const s = a.userData.s,
            act = s === side && sw > 0,
            k = act ? (mode ? Math.sin(Math.min(1, (1 - sw) * 1.7) * Math.PI) : jab(1 - sw)) : 0,
            hold = mode > 0;
          a.visible = true;
          const lazy = hold && s < 0 ? (act ? 0 : 1) : hold ? 0 : act ? 0 : calm,
            step = Math.sin(gait + (s > 0 ? Math.PI : 0)),
            y = hold && s > 0 ? -0.25 : -0.27;
          a.position.set(
            s * (0.25 - k * 0.19),
            y + k * 0.13 + Math.sin(t * 1.7) * 0.004,
            -0.4 - k * (hold ? 0.22 : 0.42),
          );
          a.rotation.set(-1.05 - k * 0.42 + (hold ? 0.35 - k * 0.7 : 0), s * 0.12, s * (0.28 - k * 0.2));
          if (!act) {
            a.position.x += s * lazy * 0.005;
            a.position.y += -0.025 * lazy + Math.abs(step) * 0.014 * V1 + run1 * step * 0.05;
            a.position.z += lazy * 0.02 - step * (0.02 + run1 * 0.09) * V1;
            a.rotation.x += lazy * 0.16 + run1 * step * 0.22;
            a.rotation.z += s * lazy * 0.1;
          }
          if (!mode && !act && sw > 0) { // вторая рука прикрывает
            const g = Math.sin(Math.min(1, (1 - sw) * 1.4) * Math.PI);
            a.position.x -= s * 0.05 * g;
            a.position.y += 0.07 * g;
            a.rotation.x += 0.25 * g;
          } else if (!mode && act) a.rotation.y -= s * 0.35 * Math.max(0, k); // кулак доворачивает
          if (mode === 6 && s > 0) {
            a.position.set(0.24 - k * 0.15, -0.25 + k * 0.12, -0.4 - k * 0.3);
            a.rotation.set(-0.72 - k * 0.72, 0.12, 0.2 - k * 0.12);
          }
          if (life.load) {
            a.position.set(s * 0.2, -0.33, -0.36);
            a.rotation.set(-1.22, s * 0.05, s * 0.1);
          }
        }
      }
      if (first && mode > 0 && !shoots(mode) && !life.load) { // вещь в правой руке: большой палец вверх, рукоятка вдоль ладони
        const a = arms[1],
          act = side > 0 && sw > 0,
          e = act ? 1 - sw : 0,
          k = act ? Math.sin(Math.min(1, e * 1.7) * Math.PI) : 0,
          V1 = Math.min(1, api.speed() / 5.8),
          st = Math.sin(gait + Math.PI),
          rn = clamp((api.speed() - 3.2) / 2, 0, 1),
          bob = Math.sin(t * 1.7) * 0.004 + Math.abs(st) * 0.012 * V1 + st * rn * 0.04;
        if (mode === 5) {
          swingBat('eye', e, hG, hU);
          hG.y += bob;
          across(hA.set(0.35, 0.45, -0.8), hU, -1);
          fpTo(arms[0], -1, tmp.copy(hG).addScaledVector(hU, -BATGAP), hA, hU, false);
          across(hA.set(-0.25, 0.45, -0.85), hU, 1);
        } else if (mode === CHOP) {
          swingBat('eyeChop', e, hG, hU);
          hG.y += bob;
          across(hA.set(-0.2, 0.4, -0.85), hU, Math.sin(e * Math.PI));
        } else if (mode === 6) {
          hG.set(0.2 - k * 0.12, -0.2 + bob + k * 0.09, -0.42 - k * 0.28);
          hA.set(-0.2, 0.3 + k * 0.25, -0.9);
          hU.set(-0.14, 0.95 - k * 0.15, 0.1 - k * 0.6);
        } else if (paints(mode)) { // тянусь к стене, палец на кэпе
          const w = Math.sin(t * 23) * 0.0012 * pk;
          hG.set(0.2 - pk * 0.055 + w, -0.21 + bob * (1 - pk * 0.7) + pk * 0.055, -0.42 - pk * 0.1);
          hA.set(-0.16, 0.3, -0.9);
          if (mode === CAN) hU.set(-0.1, 1, 0.1 + pk * 0.05);
          else hU.set(-0.25, 0.75 - pk * 0.45, -0.2 - pk * 0.75);
        } else {
          hG.set(0.19 - k * 0.1, -0.2 + bob + k * 0.16, -0.43 - k * 0.2);
          hA.set(-0.2, 0.3 + k * 0.15, -0.9);
          hU.set(-0.1, 1, 0.12 + k * 0.4 - k * k * 0.9);
        }
        fpTo(a, 1, hG, hA, hU, wideOf(mode));
      }
      if (first) gunArms(t);
      {
        const o = [null, held, match, pet, mol, bat, knife][mode] || (mode === CHOP && chop) || bombs[mode] ||
            cans[mode],
          q = SEAT[mode];
        if (o && q) seat(o, ...q);
      }
      for (let i = fly.length - 1; i >= 0; i--) {
        const o = fly[i];
        o.t += dt;
        let gone = false;
        if (o.kind === 'petard') {
          if (o.f) o.f.scale.set(0.03 * r.range(0.6, 1.3), 0.05 * r.range(0.6, 1.3), 1);
          if (o.t > o.fuse) {
            o.m.removeFromParent();
            fly.splice(i, 1);
            boom(o.p, o.mine, o.k === 1);
            continue;
          }
        }
        for (let k = 0, N = Math.max(1, Math.ceil((o.v.length() * dt) / 0.18)); k < N && !gone; k++) {
          const h = dt / N;
          o.v.y -= (o.kind === 'match' ? 6 : 9.8) * h;
          if (o.kind === 'match') o.v.multiplyScalar(1 - 0.6 * h);
          const a = o.p.clone();
          o.p.addScaledVector(o.v, h);
          if (o.kind === 'bottle' || o.kind === 'molotov') {
            tmp.copy(o.v).normalize();
            const f0 = a.clone().addScaledVector(tmp, -0.2),
              c = autos.hit(f0, tmp, 0.2 + o.v.length() * h, 0.7) || loose?.hit(f0, tmp, 0.2 + o.v.length() * h, 1.2);
            if (c) {
              land(o, { at: c.at, n: V(0, 1, 0), kind: 'car', car: c.o || null }, i);
              gone = true;
              break;
            }
          }
          const q1 = trace(a, o.p);
          if (q1 && o.kind === 'petard') {
            const c = o.v.dot(q1.n);
            o.v.addScaledVector(q1.n, -1.35 * c).multiplyScalar(0.6);
            o.p.copy(q1.at).addScaledVector(q1.n, 0.02);
            if (q1.n.y > 0.5 && o.v.length() < 0.5) o.v.set(0, 0, 0);
            o.w.multiplyScalar(0.5);
          } else if (
            q1 && o.kind === 'match' && q1.kind !== 'man' && Math.abs(q1.n.y) < 0.5 && (o.hops = (o.hops || 0) + 1) < 4
          ) {
            const c = o.v.dot(q1.n);
            o.v.addScaledVector(q1.n, -1.4 * c);
            o.p.copy(q1.at).addScaledVector(q1.n, 0.03);
          } else if (q1) {
            land(o, q1, i);
            gone = true;
          }
        }
        if (gone) continue;
        o.m.position.copy(o.p);
        o.m.rotation.x += o.w.x * dt;
        o.m.rotation.z += o.w.z * dt;
        if (o.kind === 'molotov' && r() < 0.7) boomer?.puff(0, o.p.x, o.p.y + 0.1, o.p.z, 0, 0.5, 0, 0.09, 0.16, 0.28);
        if (o.f && o.kind === 'match') o.f.scale.set(0.02, 0.045, 1);
        if (o.kind === 'spit') o.m.lookAt(tmp.copy(o.p).add(o.v));
        if (o.t > 12 || o.p.y < -8) {
          o.m.removeFromParent();
          fly.splice(i, 1);
        }
      }
      for (const o of stuck) {
        if (o.done) continue;
        o.t += dt;
        const k = o.t / o.burn, a = Math.min(1, (1 - k) * 4);
        if (k >= 1) {
          o.done = true;
          o.f.visible = false;
          for (const q of ['g', 'em']) {
            if (o[q]) {
              o[q].removeFromParent();
              o[q] = null;
            }
          }
          o.m.material = burntM;
          continue;
        }
        const fl = 0.85 + Math.sin(t * 27 + o.p.x * 9) * 0.1 + Math.sin(t * 41 + o.p.z * 7) * 0.07;
        o.f.scale.set(0.03 * fl, (o.top ? 0.075 : 0.05) * fl, 1);
        if (o.top) o.f.center.set(0.5, 0.3);
        if (o.g) {
          o.g.material.opacity = 0.75 * a * fl;
          const e = Math.min(1, k * 1.25), g = 0.12 + 0.88 * (1 - (1 - e) ** 2);
          o.s.scale.setScalar(g);
          if (o.em) {
            o.em.scale.setScalar(0.35 + g * 1.5);
            o.em.material.opacity = (0.55 + Math.sin(t * 13 + o.p.x * 5) * 0.2) * a;
          }
          if ((o.ash -= dt) < 0) {
            o.ash = r.range(0.35, 1.3);
            fx.burst(o.m.position, 1, {
              color: '#1b1816',
              spread: [g * 0.12, 0, g * 0.12],
              vel: [0, -0.25, 0],
              kick: 0.12,
              size: 0.014,
            });
          }
        }
      }
      for (const o of spat) {
        o.t += dt;
        if (o.run && o.t < 5) {
          const v = 0.05 * Math.exp(-o.t * 0.7);
          o.m.position.y -= v * dt;
          o.m.scale.y += v * dt * 9;
        }
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const q = puffs[i];
        q.t += dt;
        const k = q.t / q.d;
        if (k >= 1) {
          q.o.removeFromParent();
          q.o.material.dispose();
          puffs.splice(i, 1);
          continue;
        }
        q.o.material.opacity = (1 - k) * (q.add ? 1 : 0.7);
        if (!q.add) {
          q.o.position.y += dt * 0.55;
          q.o.scale.setScalar(q.s * (1 + k * 2.2));
        }
      }
      if (evn % 20 === 0 && wait.length) seedOld();
      if (evn % 20 === 0) {
        for (const m of soot) {
          m.visible = Math.abs(m.position.y - cam.position.y) < 7 &&
            Math.hypot(m.position.x - cam.position.x, m.position.z - cam.position.z) < 26;
        }
      }
      if (++evn % 20 === 0) {
        for (const o of lie) {
          const d = Math.hypot(o.x - cam.position.x, o.z - cam.position.z);
          if (o.back > 0) {
            o.back -= dt * 20;
            if (o.back <= 0 && d > 14) o.m.visible = true;
            else if (o.back <= 0) o.back = 5;
          }
          o.m.matrixWorldNeedsUpdate = true;
          o.m.layers.set(d < 45 && Math.abs(o.y - cam.position.y) < 14 ? 0 : 5);
          o.m.children[0].layers.mask = o.m.layers.mask;
        }
      }
    },
  };
  return hands;
}
