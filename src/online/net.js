import * as THREE from 'three';
import { rigid } from '../world/terrain.js';
import { canvas, clamp, tex } from '../core/utils.js';
import { makeHero, warmHero } from '../characters/hero.js';
import { later } from '../core/bits.js';
import { detail } from '../render/lod.js';
import { touch } from '../core/boot.js';
import { cleanLook } from '../characters/appearance.js';
import { makeRelay } from './relay.js';
import { NET } from '../core/config.js';
import { PLACE, TOWN } from '../world/area.js';

// Онлайн: у каждого, кто открыл страницу, своё тело. Позиция и голос идут через «комнату» claude.ai.
// Голос: 12 кГц, 4 бита на отсчёт, кадры по 50 мс, последние шесть всегда в посылке: потеря пары посылок не слышна.
const RATE = 12000, N = 600, KEEP = 6;
const STEP = [
    7,
    8,
    9,
    10,
    11,
    12,
    13,
    14,
    16,
    17,
    19,
    21,
    23,
    25,
    28,
    31,
    34,
    37,
    41,
    45,
    50,
    55,
    60,
    66,
    73,
    80,
    88,
    97,
    107,
    118,
    130,
    143,
    157,
    173,
    190,
    209,
    230,
    253,
    279,
    307,
    337,
    371,
    408,
    449,
    494,
    544,
    598,
    658,
    724,
    796,
    876,
    963,
    1060,
    1166,
    1282,
    1411,
    1552,
    1707,
    1878,
    2066,
    2272,
    2499,
    2749,
    3024,
    3327,
    3660,
    4026,
    4428,
    4871,
    5358,
    5894,
    6484,
    7132,
    7845,
    8630,
    9493,
    10442,
    11487,
    12635,
    13899,
    15289,
    16818,
    18500,
    20350,
    22385,
    24623,
    27086,
    29794,
    32767,
  ],
  NEXT = [-1, -1, -1, -1, 2, 4, 6, 8];
const nib = (st, c) => {
  const s = STEP[st.i];
  let d = s >> 3;
  if (c & 4) d += s;
  if (c & 2) d += s >> 1;
  if (c & 1) d += s >> 2;
  st.p = clamp(st.p + (c & 8 ? -d : d), -32768, 32767);
  st.i = clamp(st.i + NEXT[c & 7], 0, 88);
  return st.p;
};
export function pack(f, st) {
  const o = new Uint8Array(3 + N / 2), p = Math.round(st.p);
  o[0] = p & 255;
  o[1] = (p >> 8) & 255;
  o[2] = st.i;
  for (let k = 0; k < N; k++) {
    const d = clamp(f[k], -1, 1) * 32767 - st.p, s = STEP[st.i];
    let a = Math.abs(d), c = d < 0 ? 8 : 0;
    if (a >= s) {
      c |= 4;
      a -= s;
    }
    if (a >= s >> 1) {
      c |= 2;
      a -= s >> 1;
    }
    if (a >= s >> 2) c |= 1;
    nib(st, c);
    o[3 + (k >> 1)] |= k & 1 ? c << 4 : c;
  }
  return btoa(String.fromCharCode(...o));
}
export function unpack(b) {
  const s = atob(b);
  if (s.length !== 3 + N / 2) return null;
  const st = { p: ((s.charCodeAt(0) | (s.charCodeAt(1) << 8)) << 16) >> 16, i: clamp(s.charCodeAt(2), 0, 88) },
    o = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const c = s.charCodeAt(3 + (k >> 1));
    o[k] = nib(st, k & 1 ? c >> 4 : c & 15) / 32768;
  }
  return o;
}
const num = (v, a, b) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : null);
const nick = (v) => (typeof v === 'string' ? v.replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 14) : '');

export function makeNet(
  { scene, T, life, autos, me, onCount, onMic, onEvent, onItem, onMaim, onPaint, onPower, say, boss, broken },
) {
  // кого заглушили: по имени помним и после перезагрузки, безымянных только до их выхода
  const hushed = new Set();
  try {
    for (const k of JSON.parse(localStorage.getItem('rayon.mute') || '[]').slice(0, 60)) hushed.add('n:' + k);
  } catch { /* хранилища нет */ }
  // громкость каждого: «имя → во сколько раз». Живёт только у меня в браузере
  let loudness = {};
  try {
    const q = JSON.parse(localStorage.getItem('rayon.voices') || '{}');
    if (q && typeof q === 'object') {
      for (const [k, v] of Object.entries(q).slice(0, 60)) if (v >= 0.05 && v <= 2) loudness[k] = +v;
    }
  } catch { /* хранилища нет */ }
  const others = new Map(), dressing = new Map(), born = Date.now();
  let room = null,
    relay = null,
    sent = 0,
    ctx = null,
    mic = null,
    seq = 0,
    frames = [],
    talk = 0,
    lastKey = '',
    ev = null,
    pow = null,
    ink = null,
    vox = 1,
    evN = Date.now() % 1e6;
  const label = (o) => {
    if (o.tag) {
      o.tag.material.map.dispose();
      o.tag.material.dispose();
      o.tag.removeFromParent();
      o.tag = null;
    }
    if (!o.name) return;
    const [c, g] = canvas(512, 96);
    g.font = '600 52px "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 9;
    g.strokeStyle = 'rgba(8,9,10,.8)';
    g.lineJoin = 'round';
    g.strokeText(o.name, 256, 50);
    g.fillStyle = '#eceeee';
    g.fillText(o.name, 256, 50);
    o.tag = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex(c, { repeat: false }), transparent: true, depthWrite: false, fog: false }),
    );
    o.tag.scale.set(1.5, 0.28, 1);
    scene.add(o.tag);
  };
  let auraK = null;
  const auraM = () => {
    if (auraK) return auraK;
    const [c, g] = canvas(128, 128), q = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    q.addColorStop(0, 'rgba(120,190,255,.5)');
    q.addColorStop(0.5, 'rgba(90,150,255,.24)');
    q.addColorStop(1, 'rgba(60,110,255,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, 128, 128);
    return auraK = new THREE.SpriteMaterial({
      map: tex(c, { repeat: false }),
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
  };
  const unseat = (o) => {
    const V = o.veh;
    if (!V) return;
    if (o.seat) { if (V.pax?.[o.seat] === o) V.pax[o.seat] = null; }
    else if (V.by === o) {
      V.by = null;
      if (V.car) V.st = 0;
      else if (V.drop) V.drop();
      else V.g.rotation.z = 0.14;
    }
    o.veh = null;
  };
  const drop = (id) => {
    dressing.get(id)?.stop();
    dressing.delete(id);
    const o = others.get(id);
    if (!o) return;
    others.delete(id);
    if (o.cut) o.cut.gone = true;
    o.hero.free();
    if (o.tag) o.tag.removeFromParent();
    o.aura?.removeFromParent();
    unseat(o);
    quiet(o);
  };
  // сжатие и громкость считаются, даже когда человек молчит, поэтому держим их только на время разговора
  const quiet = (o) => {
    if (!o.out) return;
    o.out.disconnect();
    o.end.disconnect();
    o.out =
      o.end =
      o.pan =
      o.vol =
        null;
  };
  // одежда нового игрока готовится кусочками между кадрами; пока не готова, его не видно, а старый вид остаётся
  const ready = (q, key, look) => {
    let d = dressing.get(q.peer);
    if (d?.key !== key) {
      d?.stop();
      dressing.set(q.peer, d = { key, ok: false });
      const me = d;
      d.stop = later(warmHero(look), () => {
        me.ok = true;
        if (dressing.get(q.peer) !== me) return;
        const o = others.get(q.peer);
        if (o) o.raw = null;
        read(me.q);
      });
    }
    d.q = q;
    if (d.ok) dressing.delete(q.peer);
    return d.ok;
  };
  const read = (q) => { // всё чужое проверяем: это просто данные
    const P = q.presence, g = P.g;
    if (q.sameTab || q.kind !== 'viewer' || !Array.isArray(g)) return;
    let o = others.get(q.peer);
    if (o?.raw === P) return; // от него ничего нового
    const v = [
      num(g[0], -1e4, 1e4),
      num(g[1], -20, 200),
      num(g[2], -1e4, 1e4),
      num(g[3], -1e4, 1e4),
      num(g[4], 0, 255),
      num(g[5], -1, 4999),
      num(g[6], -2, 2),
      num(g[7] ?? 0, 0, 9), // что отлетело, пока лежит
    ];
    if (v.includes(null)) return;
    if (P.w) boss?.read(P.w);
    if (P.m) onPower?.(P.m);
    if (P.s && P.s !== o?.ink) {
      if (o) o.ink = P.s;
      onPaint?.(P.s, o);
    }
    const raw = String(P.l), same = o?.rawLook === raw, L = same ? null : cleanLook(P.l), key = same ? o.key : L.join();
    if (!o && others.size > 23) return;
    if ((!o || o.key !== key) && !ready(q, key, L) && !o) return;
    const put = !o || (o.key !== key && !dressing.has(q.peer));
    if (!o) {
      o = { x: v[0], y: v[1], z: v[2], a: v[3], sp: 0, low: 0, seq: -1, name: '', at: 0, loud: 0 };
      others.set(q.peer, o);
    }
    o.raw = P;
    o.tune = typeof P.t === 'string' ? P.t : undefined;
    o.item = Number.isInteger(P.h) && P.h > 0 && P.h < 22 ? P.h : 0; // что в руках
    if (put) {
      if (o.cut) o.cut.gone = true;
      o.cut = null;
      o.hero?.free();
      o.key = key;
      o.rawLook = raw;
      o.step = 0;
      o.hero = makeHero(T, L);
      o.hero.obj.traverse((m) => {
        m.frustumCulled = true;
      });
      scene.add(rigid(o.hero.obj));
    }
    if (P.n !== o.rawName) {
      o.rawName = P.n;
      const nm = nick(P.n);
      if (nm !== o.name) {
        o.name = nm;
        label(o);
      }
    }
    o.j = num(P.j, 0, 1e14) ?? 0;
    if (hushed.size && !o.mute && (hushed.has('j:' + o.j) || (o.name && hushed.has('n:' + o.name)))) o.mute = true;
    if (o.named !== o.name) { // узнали по имени: ставим прошлую громкость
      o.named = o.name;
      o.k = (Object.hasOwn(loudness, o.name) && loudness[o.name]) || o.k || 1;
      if (o.vol) o.vol.gain.value = 1.25 * vox * o.k;
    }
    {
      const n = performance.now(), B = o.buf ||= [], l = B.at(-1);
      if (!l || l.v.some((q, i) => q !== v[i])) {
        const gap = l ? n - l.t : 1e4;
        if (gap > 420) B.push({ t: n - 105, v: l ? l.v : v });
        else o.gap = (o.gap || 105) + (gap - (o.gap || 105)) * 0.12; // как часто от него приходит
        B.push({ t: n, v });
        if (B.length > 12) B.shift();
      }
    }
    o.v = v;
    if (!P.e && o.ev === undefined) o.ev = 0;
    if (Array.isArray(P.e) && P.e.length < 13) {
      const e = P.e.map((k) => num(k, -1e7, 1e7));
      if (!e.includes(null) && e[0] !== o.ev) {
        if (
          o.ev !== undefined &&
          (![1, 2, 4, 6, 7, 9, 17, 18].includes(e[1]) ||
            (Math.hypot(e[3] - v[0], e[5] - v[2]) < 8 &&
              (e[1] === 9 || Math.hypot(e[6] || 0, e[7] || 0, e[8] || 0) < 30)))
        ) onEvent?.(e.slice(1), o);
        o.ev = e[0];
      }
    }
    if (P.b) broken?.read(P.b);
    if (Array.isArray(P.a)) hear(o, P.a);
  };
  function hear(o, a) {
    const last = num(a[0], 0, 1e15);
    if (last === null || !ctx) return;
    const F = a.slice(1, 1 + KEEP), first = last - F.length + 1;
    if (o.seq < 0 || last < o.seq - 50) o.seq = last - 2;
    if (last <= o.seq) return;
    if (o.mute) {
      o.seq = last;
      return;
    }
    if (!o.out) { // как рация: громкость от расстояния не зависит, тихих подтягиваем, громких придерживаем
      const g = ctx.createGain(),
        c = ctx.createDynamicsCompressor(),
        m = ctx.createGain(),
        p = ctx.createStereoPanner?.();
      g.gain.value = 2.2;
      c.threshold.value = -30;
      c.knee.value = 14;
      c.ratio.value = 5;
      c.attack.value = 0.004;
      c.release.value = 0.2;
      m.gain.value = 1.25 * vox * (o.k || 1);
      o.vol = m;
      g.connect(c).connect(m);
      if (p) m.connect(p).connect(ctx.destination);
      else m.connect(ctx.destination);
      o.pan = p || null;
      o.out = g;
      o.end = p || m;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (o.at < ctx.currentTime + 0.01) o.at = ctx.currentTime + 0.2;
    F.forEach((b, i) => {
      if (first + i <= o.seq || typeof b !== 'string' || b.length > 420) return;
      let s;
      try {
        s = unpack(b);
      } catch {
        return;
      }
      if (!s) return;
      const B = ctx.createBuffer(1, N, RATE), src = ctx.createBufferSource();
      B.copyToChannel(s, 0);
      src.buffer = B;
      src.connect(o.out);
      src.start(o.at);
      o.at += N / RATE;
      o.loud = 1;
      net.heard++;
    });
    o.seq = last;
    if (o.at > ctx.currentTime + 0.9) o.at = ctx.currentTime + 0.25;
  }
  // показываем чужих с задержкой 0,17 с (реже шлёт, значит больше) и ведём ровно между двумя посылками, без рывков
  const past = (o) => {
    const B = o.buf;
    o.lag = (o.lag || 170) + (clamp((o.gap || 105) * 1.6, 170, 420) - (o.lag || 170)) * 0.02;
    const T = performance.now() - o.lag;
    if (!B?.length) return o.v;
    let i = B.length - 1;
    while (i > 0 && B[i].t > T) i--;
    const A = B[i], C = B[i + 1];
    if (!C || A.t > T) return A.v;
    const k = clamp((T - A.t) / (C.t - A.t || 1), 0, 1), q = [...C.v];
    if (Math.hypot(C.v[0] - A.v[0], C.v[2] - A.v[2]) > 9) return k < 1 ? A.v : C.v;
    for (const n of [0, 1, 2, 6]) q[n] = A.v[n] + (C.v[n] - A.v[n]) * k;
    q[3] = A.v[3] + Math.atan2(Math.sin(C.v[3] - A.v[3]), Math.cos(C.v[3] - A.v[3])) * k;
    return q;
  };
  let told = -1;
  const count = () => {
    const n = room && (!relay || relay.up) ? others.size + 1 : 0;
    if (n !== told) onCount(told = n);
  };
  // кто сколько стоит: рядом полная фигура, дальше полегче; в толпе полных только несколько ближних
  const [NEAR, MID, FULL] = touch ? [4.5, 12, 2] : [7.5, 19, 4];
  let turn = 0;
  const trim = (cam) => {
    const A = [...others.values()];
    if (!A.length) return;
    const o = A[turn++ % A.length], D = (q) => Math.hypot(cam.x - q.x, cam.y - q.y, cam.z - q.z), d = D(o);
    if (!o.hero.obj.visible) return;
    const wide = o.step ? 0 : 1.2, rank = A.reduce((n, q) => n + (q !== o && D(q) < d - (o.step ? 0 : 1)), 0);
    o.step = d < NEAR + wide && rank < FULL ? 0 : d < MID + (o.step === 2 ? 0 : 2) ? 1 : 2;
    detail(o.hero.obj, o.step);
  };
  async function toggleMic() {
    if (mic) {
      mic.stream.getTracks().forEach((t) => t.stop());
      mic.node.disconnect();
      mic.src.disconnect();
      mic = null;
      frames = [];
      session('playback');
      room?.presence({ a: null }).catch(() => {});
      onMic(false);
      return;
    }
    if (!room) {
      say('голос работает, когда ты онлайн');
      return;
    }
    try {
      session('play-and-record');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      wake();
      const src = ctx.createMediaStreamSource(stream),
        node = ctx.createScriptProcessor(1024, 1, 1),
        lp = ctx.createBiquadFilter(),
        k = ctx.sampleRate / RATE,
        buf = new Float32Array(N),
        st = { p: 0, i: 0 };
      let fill = 0, pos = 0, prev = 0, hush = 0.004, pre = [];
      lp.type = 'lowpass';
      lp.frequency.value = 5200;
      node.onaudioprocess = (e) => {
        const d = e.inputBuffer.getChannelData(0);
        while (pos < d.length) {
          const i = Math.floor(pos), a = i ? d[i - 1] : prev;
          buf[fill++] = a + (d[i] - a) * (pos - i);
          pos += k;
          if (fill === N) {
            fill = 0;
            let s = 0;
            for (const x of buf) s += x * x;
            s = Math.sqrt(s / N);
            hush = s < hush ? s : Math.min(0.02, hush * 1.004 + 1e-6);
            const b = pack(buf, st), was = talk;
            if (s > Math.max(0.0035, hush * 1.7)) talk = 18;
            else if (talk) talk--;
            if (talk) {
              const L = was ? [b] : [...pre, b];
              pre.length = 0;
              frames.push(...L);
              while (frames.length > KEEP) frames.shift();
              seq += L.length;
              push(true);
            } else {
              pre.push(b);
              if (pre.length > 3) pre.shift();
            }
          }
        }
        pos -= d.length;
        prev = d[d.length - 1];
      };
      const mute = ctx.createGain();
      mute.gain.value = 0;
      src.connect(lp).connect(node);
      node.connect(mute).connect(ctx.destination);
      mic = { stream, node, src };
      seq = Date.now();
      onMic(true);
      say('тебя слышат все в районе');
    } catch (e) {
      session('playback');
      onMic(false);
      say(e?.name === 'NotFoundError' ? 'микрофон не найден' : 'микрофон не разрешён');
    }
  }
  // телефон глушит звук после звонка или блокировки: будим при первом касании
  for (const k of ['pointerdown', 'touchend', 'keydown']) {
    addEventListener(k, () => {
      if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    }, { capture: true, passive: true });
  }
  // айфон: с микрофоном звук идёт в одном режиме, без него в другом
  const session = (v) => {
    try {
      if (navigator.audioSession) navigator.audioSession.type = v;
    } catch { /* старый телефон */ }
  };
  const wake = () => {
    try {
      ctx ||= new AudioContext();
      ctx.resume();
    } catch { /* без звука */ }
  };
  const inkQ = [];
  let inkT = 0;
  const inkGo = () => {
    const n = performance.now(),
      was = ink?.length || 0,
      L = (ink || []).filter((q) => n < q.end + (n - inkT > 200 ? n - inkT : 0));
    if (n - inkT > 200) { for (const q of L) q.end += n - inkT; } // игра подвисла: посылки тоже ждали
    inkT = n;
    let size = L.reduce((s, q) => s + q.n, 0), more = false;
    while (inkQ.length && L.length < 24) {
      const k = JSON.stringify(inkQ[0]).length;
      if (size && size + k > (mic ? 900 : 2400)) break; // вместе с голосом посылка не больше 4 КБ
      L.push({ c: inkQ.shift(), n: k, end: n + 1300 });
      size += k;
      more = true;
    }
    if (!more && L.length === was) return;
    ink = L;
    lastKey = '';
    push(false);
    if (!L.length) ink = null;
  };
  const push = (voice) => {
    if (!room) return;
    const m = me(),
      g = [
        +m.x.toFixed(2),
        +m.y.toFixed(2),
        +m.z.toFixed(2),
        +m.a.toFixed(2),
        (m.low > 0.5 ? 1 : 0) | (m.air ? 2 : 0) | (m.fly ? 4 : 0) | (m.down ? 8 : 0) | (m.held ? 16 : 0) |
        (m.climb ? (m.climb.low ? 96 : 32) : 0),
        m.ride,
        +m.st.toFixed(2),
        ...(m.maim ? [m.maim] : []),
      ],
      key = g.join() + m.look + m.name + m.tune + m.item;
    if (!voice && key === lastKey) return;
    lastKey = key;
    sent = performance.now();
    room.presence({
      g,
      l: m.look,
      ...(m.tune ? { t: m.tune } : {}),
      ...(m.item ? { h: m.item } : {}),
      j: born,
      n: nick(m.name),
      ...(ev ? { e: ev } : {}),
      ...(pow && performance.now() < pow.end ? { m: pow.w } : {}),
      ...(ink ? { s: ink.length ? ink.map((q) => q.c) : null } : {}),
      b: broken?.rows || null,
      ...(voice ? { a: [seq, ...frames] } : {}),
      ...(voice ? {} : { w: boss?.order || null }), // с голосом приказ не трогаем: он остаётся в посылке
    }).catch((e) => {
      net.err = e?.code || String(e);
    });
  };
  const net = {
    others,
    live: () => true,
    heard: 0,
    wake,
    setVox(v) {
      vox = v;
      for (const o of others.values()) if (o.vol) o.vol.gain.value = 1.25 * v * (o.k || 1);
    },
    poke() {
      lastKey = '';
      push(false);
    },
    born,
    // команда главного: держим её в посылках секунду с лишним, чтобы точно дошла
    power(w, T) {
      if (!w || T < (pow?.T || 0)) return;
      pow = { w, T, end: performance.now() + 1300 };
      lastKey = '';
      push(false);
    },
    // граффити: каждый кусок линии висит в посылках секунду с лишним, чтобы точно дошёл
    paint(L) {
      inkQ.push(...L);
      inkGo();
    },
    tag: born % 1e6,
    byTag: (k) => [...others.values()].find((o) => (o.j || 0) % 1e6 === k),
    event(a) {
      ev = [++evN, ...a.map((k) => +k.toFixed(2))];
      lastKey = '';
      push(false);
    },
    toggleMic,
    // заглушить или вернуть голос; только у меня, остальные его слышат
    mute(L, v) {
      for (const o of L) {
        o.mute = v ?? !o.mute;
        for (const k of ['j:' + o.j, ...(o.name ? ['n:' + o.name] : [])]) hushed[o.mute ? 'add' : 'delete'](k);
        if (o.mute) {
          quiet(o);
          o.loud = 0;
        }
      }
      try {
        localStorage.setItem(
          'rayon.mute',
          JSON.stringify([...hushed].filter((k) => k[0] === 'n').map((k) => k.slice(2)).slice(-60)),
        );
      } catch { /* хранилища нет */ }
    },
    // одному тише или громче
    level(o, k) {
      o.k = k;
      if (o.vol) o.vol.gain.setTargetAtTime(1.25 * vox * k, ctx.currentTime, 0.03);
      if (o.name) {
        delete loudness[o.name];
        if (k !== 1) loudness[o.name] = k;
        loudness = Object.fromEntries(Object.entries(loudness).slice(-60));
      }
      try {
        localStorage.setItem('rayon.voices', JSON.stringify(loudness));
      } catch { /* хранилища нет */ }
    },
    get relay() {
      return relay;
    },
    get online() {
      return !!room;
    },
    get mic() {
      return !!mic;
    },
    get talking() {
      let m = 0;
      for (const o of others.values()) m = Math.max(m, o.loud);
      return m;
    },
    taken: () => [...others.values()].filter((o) => o.j < born).map((o) => +o.key.split(',')[0]),
    update(dt, t, cam, dir) {
      if (ink || inkQ.length) inkGo();
      if (room && performance.now() - sent > 80) push(false);
      trim(cam);
      for (const o of others.values()) {
        const V = past(o), [, , , a, f, r, st] = V, h = o.held;
        if (h) { // держу его силой: рисую сразу там, куда смотрю
          if (h.v) {
            h.x += h.v[0] * dt;
            h.y += h.v[1] * dt;
            h.z += h.v[2] * dt;
            h.v[1] -= 15 * dt;
          }
          if ((h.t -= dt) < 0) o.held = null;
        }
        const x = h ? h.x : V[0],
          y = h ? h.y : V[1],
          z = h ? h.z : V[2],
          far = Math.hypot(x - o.x, y - o.y, z - o.z) > 9,
          k = h ? Math.min(1, dt * 9) : far ? 1 : Math.min(1, dt * 22),
          ox = o.x,
          oz = o.z;
        o.x += (x - o.x) * k;
        o.y += (y - o.y) * k;
        o.z += (z - o.z) * k;
        const da = a - o.a;
        o.a += Math.atan2(Math.sin(da), Math.cos(da)) * Math.min(1, dt * 12);
        const sp = far ? 0 : Math.hypot(o.x - ox, o.z - oz) / Math.max(dt, 1e-3);
        o.sp += (sp - o.sp) * Math.min(1, dt * 8);
        o.low += ((f & 1) - o.low) * Math.min(1, dt * 10);
        const no = Math.round(r),
          seat = no > 99 && no < 4000 ? Math.floor(no / 100) : 0,
          own = no === 99,
          veh = own ? (o.deck ||= life.deck()) : life.vehAt(no < 0 ? -1 : no < 4000 ? no % 100 : no);
        if (o.deck) o.deck.g.visible = own;
        if (o.veh !== veh || o.seat !== seat) unseat(o);
        o.veh = veh;
        o.seat = seat;
        if (seat && veh?.car) {
          (veh.pax ||= [])[seat] = o;
          if (!veh.K) autos.promote(veh);
        }
        const H = o.hero.obj;
        if (o.hero.item !== o.item) onItem?.(o.hero, o.item);
        if (!o.rag) {
          H.position.set(o.x, o.y, o.z);
          H.rotation.y = o.a;
        }
        const cd = Math.hypot(cam.x - o.x, cam.z - o.z);
        H.visible = cd < 170 && (cd > 1.6 || net.live()) && Math.abs(cam.y - o.y) < 45;
        H.matrixWorldAutoUpdate = H.visible;
        // за спиной или далеко: фигуру не гнём, она просто стоит где надо
        const back = !H.visible || (cd > 5 && (o.x - cam.x) * dir.x + (o.z - cam.z) * dir.z < -cd * 0.35);
        if (seat && veh) { /* пассажира ставим ниже, когда машина уже на месте */ }
        else if (veh?.car && (life.ride !== veh || life.seat)) {
          veh.by = o;
          if (o.tune !== undefined && o.tune !== o.tuned) autos.tune(veh, o.tuned = o.tune);
          const fw = ((o.x - ox) * Math.sin(o.a) + (o.z - oz) * Math.cos(o.a)) / Math.max(dt, 1e-3);
          autos.ghost(veh, o.x, o.y, o.z, o.a, st, dt, far ? 0 : clamp(fw, -40, 40));
        } else if (veh && life.ride !== veh) {
          veh.by = o;
          veh.a = o.a;
          veh.st = st;
          if (veh.pose) veh.pose(o.x, o.y, o.z, o.a, st);
          else {
            veh.g.position.set(o.x, o.y, o.z);
            veh.g.rotation.set(0, o.a, st * 0.2);
            const q = (o.sp * dt) / veh.R;
            veh.fw.rotation.x += q;
            veh.rw.rotation.x += q;
            if (veh.cr) veh.cr.rotation.x += q * 0.42;
            veh.f.rotation.y = -st * 0.35;
          }
        }
        // вырубили: падает по-настоящему, потом поднимается
        const lay = !!(f & 8) && !veh && life.rag;
        if (lay && !o.fell && !o.rag) {
          o.rag = life.rag.begin(o.hero.rig, (o.px || 0) * 3.5, 1.6, (o.pz || 0) * 3.5, 'punch');
          o.cut = V[7] ? onMaim?.(o.hero.rig, V[7], o.px, o.pz) : null;
          o.px = o.pz = 0;
        }
        if (!lay && o.cut) {
          o.cut.dead = false;
          o.cut = null;
        }
        o.fell = lay;
        if (o.rag) {
          const q = o.rag;
          life.rag.step(q, dt);
          if (!lay && q.up < 0) life.rag.rise(q);
          if (q.up >= 0 && (q.gone = (q.gone || 0) + dt) > life.rag.RISE + 0.05) {
            o.rag = null;
            for (
              const l of [
                ...o.hero.rig.arms,
                ...o.hero.rig.el,
                ...o.hero.rig.l,
                ...o.hero.rig.kn,
                o.hero.rig.head,
                o.hero.rig.body,
              ]
            ) l.rotation.set(0, 0, 0);
            H.rotation.set(0, o.a, 0);
          }
        }
        if (f & 32) {
          o.cl ||= { t: 0, k: 0, low: !!(f & 64) };
          o.cl.t += dt;
          o.cl.k = Math.min(1, o.cl.t / (o.cl.low ? 0.55 : 1.2));
        } else o.cl = null;
        o.hero.climb = o.cl;
        if (!seat && !o.rag && !back) o.hero.update(dt, veh ? 0 : o.sp, t, o.low, !!(f & 6), veh);
        const glow = !!(f & 16) || !!h;
        if (glow && !o.aura) {
          o.aura = new THREE.Sprite(auraM());
          scene.add(o.aura);
        }
        if (o.aura) {
          o.aura.visible = glow && H.visible;
          const q = 2.5 + Math.sin(t * 7) * 0.18;
          o.aura.position.set(o.x, o.y + 0.95, o.z);
          o.aura.scale.set(q * 0.8, q, 1);
        }
        o.loud *= Math.exp(-dt * 5);
        if (o.tag) {
          o.tag.position.set(o.x, o.y + 2.12 - o.low * 0.4, o.z);
          const s = 1 + o.loud * 0.18;
          o.tag.scale.set(1.5 * s, 0.28 * s, 1);
          o.tag.visible = H.visible;
        }
        if (o.out && ctx.currentTime > o.at + 4) quiet(o);
        if (o.pan) {
          const X = o.x - cam.x, Z = o.z - cam.z, D = Math.hypot(X, Z) || 1, near = clamp(1 - (D - 4) / 26, 0, 1);
          o.pan.pan.value = clamp((X * -dir.z + Z * dir.x) / D, -1, 1) * 0.4 * near * Math.min(1, D / 2);
        } // рядом чуть слышно, с какой стороны
      }
      for (const o of others.values()) {
        if (o.seat && o.veh?.car) {
          const V = o.veh, H = o.hero.obj;
          o.x = V.pos.x;
          o.y = V.pos.y;
          o.z = V.pos.z;
          o.a = V.a;
          H.position.copy(V.pos);
          H.rotation.y = V.a;
          o.hero.update(dt, 0, t, 0, false, { car: true, pas: o.seat, K: autos.seatK(V, o.seat), a: V.a, st: 0 });
        } else if (o.seat) o.hero.update(dt, 0, t, 0, false, null);
      }
    },
  };
  (async () => {
    const own = new URLSearchParams(location.search).get('k');
    try {
      room = own || TOWN ? null : (await globalThis.claude?.use?.('room')) || null;
    } catch {
      room = null;
    }
    const inFrame = !/(^|\.)github\.io$|^localhost$|^127\.|^$/.test(location.hostname);
    if (!room && !inFrame && NET.relay) {
      try {
        // в каждом городе своя комната: иначе чужие ходили бы посреди поля
        const name = (own ? 'my-' + own.slice(0, 40) : NET.relay.name) + (TOWN ? '-' + PLACE : '');
        room = await makeRelay({ ...NET.relay, name });
        if (room) {
          relay = room;
          relay.onLine = () => count();
        }
      } catch {
        room = null;
      }
    }
    count();
    if (!room) return;
    const off = () => {
      room = null;
      [...others.keys()].forEach(drop);
      if (mic) toggleMic();
      count();
    };
    room.onPeers((c) => {
      for (const q of c.left) drop(q.peer);
      for (const q of c.peers) read(q);
      const live = new Set(c.peers.map((q) => q.peer));
      for (const id of [...others.keys()]) if (!live.has(id)) drop(id);
      count();
      net.onRoster?.();
    }, off);
    push(false);
  })();
  return net;
}
