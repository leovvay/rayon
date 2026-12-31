import * as THREE from 'three';
import { LOOK } from '../core/config.js';
import { Q } from '../core/quality.js';
import { thin } from '../core/utils.js';
import { matte } from '../render/matte.js';

// Вся высота простенка — один прямоугольник, выступ лоджий — одна коробка на все этажи.
// Сетка крыш, проезды под арками и козырьки остаются общими с ближним домом.
const FH = LOOK.floorH, PL = LOOK.plinthH, WIDTH = 256;
const SWAP = Q.by(135, 115, 100, 90);

export function districtFacades(B, M, T) {
  const pixels = [], atlas = { value: null }, mat = facadeMaterial(atlas, M, T);
  const c = new THREE.Color();
  const paint = (index, color) => {
    const i = index * 4;
    // Светлая краска с множителем иногда ярче единицы.
    pixels[i] = Math.round(color.r * 127);
    pixels[i + 1] = Math.round(color.g * 127);
    pixels[i + 2] = Math.round(color.b * 127);
  };
  const wall = () => ({ geo: new THREE.PlaneGeometry(1, 1).translate(.5, .5, 0), mat, proxy: true });
  const stack = () => ({ geo: new THREE.BoxGeometry(1, 1, 1).translate(.5, .5, .5), mat, proxy: true });
  return {
    column(at, { k, s, sc }, def, { floors, base = 0, style, tint, paraTint, kind }, soft, frame, depth) {
      const w = def.w * sc, idx = pixels.length / 4, opening = def.o[0], log = k === 'log', stair = k === 'stair';
      const ribs = stair && style?.ribs, finish = kind === 'plaster' ? 2 : soft ? 1 : 0;
      // Заголовок, цоколь, парапет, рёбра, затем по точке на этаж: цвет стены, заплатка и номер комнаты.
      pixels.push(
        floors,
        opening ? Math.round((opening[2] - opening[0]) / def.w * 255) : 0,
        log ? 4 : ribs ? (style.tower ? 3 : 2) : stair ? 1 : 0,
        finish + (frame ? 4 : 0),
      );
      for (let i = 0; i < floors + 3; i++) pixels.push(0, 0, 0, 0);
      paint(idx + 1, c.set(style?.plinth || LOOK.plinth));
      paint(idx + 2, c.set(paraTint || tint));
      if (ribs) paint(idx + 3, c.set(ribs[0]).lerp(new THREE.Color(ribs[1]), .42));
      B.add('hlod:facade', wall, at(s, base, 0, w, PL + floors * FH + 1), null, idx);
      if (log) {
        const m = at(s, base + PL, 0, w, floors * FH);
        m.scale(new THREE.Vector3(1, 1, depth));
        B.add('hlod:loggia', stack, m, null, -1 - idx);
      }
      return {
        paint(f, color, patch = false) {
          paint(idx + 4 + f, color);
          if (patch) pixels[(idx + 4 + f) * 4 + 3] = 32;
        },
        glass(f, tile) {
          pixels[(idx + 4 + f) * 4 + 3] += tile + 1;
        },
      };
    },
    build(scene) {
      const height = Math.ceil(pixels.length / (4 * WIDTH)), data = new Uint8Array(WIDTH * height * 4);
      data.set(pixels);
      const t = new THREE.DataTexture(data, WIDTH, height);
      t.needsUpdate = true;
      atlas.value = thin(t);
      return selectFacades(B, scene);
    },
  };
}

// Одна секция объединяет все детали стены, её окна и дальнюю замену. Выбор общий, иначе на границе
// расходятся уровни стекла и панели. Списки блоков StaticInstances меняются только при переходе границы.
// Сам отбор по кадру, теням и преградам, как и загрузка изменившихся диапазонов, остаётся в StaticInstances.
function selectFacades(B, scene) {
  const sections = new Map(), batches = [];
  for (const k of B.kinds.values()) {
    if (!k.proxy) continue;
    for (const b of k.blocks) {
      let area = sections.get(b.section);
      if (!area) sections.set(b.section, area = { bounds: new THREE.Box3(), far: false });
      for (const p of b.parts) area.bounds.expandByPoint(p.bounds.center);
    }
  }
  for (const k of B.kinds.values()) {
    if (k.lod && !k.keep) continue;
    if (!k.blocks.some((b) => sections.has(b.section))) continue;
    const all = k.blocks.map((block) => ({ block, area: sections.get(block.section) }));
    batches.push({ active: k.blocks, all, proxy: !!k.proxy });
  }
  const select = B.build(scene);
  let init = true;
  const wrapper = (view) => {
    let dirty = init;
    init = false;
    for (const q of sections.values()) {
      const { min, max } = q.bounds, eye = view.eye;
      const dx = eye ? Math.max(min.x - eye.x, 0, eye.x - max.x) : 0;
      const dz = eye ? Math.max(min.z - eye.z, 0, eye.z - max.z) : 0;
      const far = dx * dx + dz * dz > (SWAP + (q.far ? -5 : 5)) ** 2;
      if (q.far === far) continue;
      q.far = far;
      dirty = true;
    }
    if (dirty) {
      for (const { active, all, proxy } of batches) {
        active.length = 0;
        for (const { block, area } of all) {
          if (!!area?.far === proxy) active.push(block);
          else block.hidden = true; // прежнее место в буфере уже мог занять сосед
        }
      }
    }
    select(view);
  };
  return Object.assign(wrapper, select, { far: (section) => sections.get(section)?.far });
}

function facadeMaterial(atlas, M, T) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1 });
  const { tR, uSky, uWk, uNt } = M.glass.uniforms;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tFacade: atlas, tNoise: { value: T.noise }, tR, uSky, uWk, uNt });
    s.vertexShader = `
      attribute float aTile;
      varying vec3 vBay, vPoint;
      flat varying vec3 vBase;
      varying float vSide;
    ` + s.vertexShader.replace(
      '#include <fog_vertex>',
      `#include <fog_vertex>
      vBase = instanceMatrix[3].xyz;
      if (aTile < 0.) vBase.y -= ${PL};
      vPoint = (instanceMatrix * vec4(position, 1.)).xyz;
      vBay = vec3(position.x, vPoint.y - vBase.y, aTile < 0. ? -1.-aTile : aTile);
      vSide = aTile < 0. ? normal.z : -1.;
    `,
    );
    s.fragmentShader = `
      uniform sampler2D tFacade, tNoise, tR;
      uniform vec3 uSky;
      uniform float uWk, uNt;
      varying vec3 vBay, vPoint;
      flat varying vec3 vBase;
      varying float vSide;
      vec4 columnAt(int off) {
        int i = int(vBay.z + .5) + off;
        return texelFetch(tFacade, ivec2(i % ${WIDTH}, i / ${WIDTH}), 0) * 255.;
      }
    ` + s.fragmentShader.replace(
      '#include <color_fragment>',
      `
      vec4 meta = floor(columnAt(0) + .5);
      bool stair = meta.b >= 1. && meta.b <= 3., loggia = meta.b == 4.;
      float fh = ${FH}, pl = ${PL};
      float y = vBay.y - pl, level = floor(y / fh), row = mod(y, fh);
      bool base = y < 0., para = level >= meta.r;
      vec4 panel = columnAt(base ? 1 : para ? 2 : 4 + int(level));
      float flag = floor(panel.a + .5), tile = mod(flag, 32.) - 1.;
      float x = vBay.x, edge = min(x, 1. - x);
      float surface = mod(meta.a, 4.);
      float noise = texture2D(tNoise, vec2(vPoint.x + vPoint.z, vPoint.y) * .17).g;
      bool plaster = base || flag >= 32. || surface == 2.;
      vec3 paint = panel.rgb / 127.;
      vec3 wall = paint * (plaster ? vec3(.59) : surface == 1. ? vec3(.85,.83,.80) : vec3(.74,.69,.64));
      wall *= mix(.81, 1.1, noise) * mix(.72, 1., smoothstep(.3, 3.4, vPoint.y));
      float seam = min(edge * 3.2, min(row, fh-row)), pixel = max(.01, fwidth(seam));
      if (!plaster && !para) {
        wall = mix(wall, surface == 1. ? wall * 1.12 : vec3(.52,.51,.49), .65*(1.-smoothstep(.028,.06+pixel*.65,seam)));
        wall *= .98 - .28 * (1.-smoothstep(.004, .015+pixel*.65, seam));
      }
      vec2 pane = vec2((x - .5) / max(meta.g / 255., .01) + .5, (row - .84) / 1.46);
      if (stair) {
        if (meta.b > 1. && edge < (meta.b == 3. ? .34 : .22)) wall = columnAt(3).rgb / 127. * .72;
        pane.y = (row - (row > 1.4 ? 1.77 : .52)) / .56;
        if (level == 0. && row < 1.4) tile = -1.;
      }
      if (loggia && !base && !para) {
        wall = paint * vec3(.76,.71,.64) * mix(.8, 1.16, noise);
        pane = vec2((x - .5) * 1.045 + .5, (row - 1.1) / 1.66);
        if (tile < 0. && row > 1.1) wall *= .36;
        if (row < .16) wall *= .73;
        if (vSide < .5) {
          tile = -1.;
          wall *= .85;
        }
      }
      diffuseColor.rgb = wall;
      vec2 w = min(pane, 1.-pane), fw = max(vec2(.001), fwidth(vBay.xy) * vec2(1.3, .56));
      vec2 cover = smoothstep(-fw*.42, fw*.42, w);
      float windowArea = (tile >= 0. ? cover.x*cover.y : 0.);
      vec3 glass = vec3(0.);
      if (windowArea > 0.) {
        vec3 origin = vec3(vBase.x, vBase.y + pl + level*fh, vBase.z);
        float seed = fract(sin(dot(origin,vec3(12.98,78.23,37.71)))*4375.5);
        vec2 p = clamp(pane,.015,.985);
        if (seed > .5) p.x = 1.-p.x;
        vec2 u = (vec2(mod(tile,4.),3.-floor(tile*.25)) + p)*.25;
        vec3 room = textureLod(tR, u, clamp(log2(max(fw.x, fw.y)*350.), 0., 6.)).rgb*.62;
        vec3 view = normalize(vPoint-cameraPosition), n = inverseTransformDirection(vNormal, viewMatrix);
        float sky = smoothstep(.02,.34,reflect(view,n).y);
        float fresnel = .07 + .93*pow(1.-clamp(-dot(view,n),0.,1.),4.);
        glass = mix(room*(1.-.93*uNi), mix(vec3(.10,.105,.11)*(1.-.9*uNi),uSky,sky), min(1.,fresnel+.1*sky));
        if (uNi > .01) {
          float h = fract(seed*37.31);
          vec3 tone = h < .62 ? vec3(1.,.66,.33) : h < .93 ? vec3(1.,.88,.7) : vec3(.36,.52,1.)*(.55+.45*sin(uNt*7.+seed*60.));
          float lit = (stair ? .6 : step(fract(seed*91.73),uWk))*uNi*mix(.55,1.1,fract(seed*53.17));
          glass += (room*1.5+.035) * (stair ? vec3(1.,.74,.42) : tone)*lit*mix(1.1,.72,p.y);
        }
        if (meta.a >= 4. && !loggia && !stair) {
          float rim = min((.5-abs(fract(p.x*3.)-.5))*.7, w.y*1.45);
          glass = mix(vec3(.5)*(1.-.93*uNi), glass, smoothstep(.045,.06+min(.19,fw.x),rim));
        }
      }
    `,
    ).replace(
      '#include <opaque_fragment>',
      `
      outgoingLight = mix(outgoingLight, glass, windowArea);
      #include <opaque_fragment>`,
    );
    matte(s);
  };
  return mat;
}
