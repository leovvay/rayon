// Опережающий проход только для больших непрозрачных преград. У земли
// есть вырезы через discard, у растительности ветер и альфа-тест, у стекла
// свой вершинный шейдер. Им подмена материала оставила бы дыры в кадре.
import * as THREE from 'three';

function depthMaterial() {
  // MeshDepthMaterial в terrain.js предназначен для солнца: не вычитает
  // высоту игрока. Здесь нужен в точности project_vertex цветного прохода.
  return new THREE.ShaderMaterial({
    colorWrite: false,
    // Упрощённая программа может округлить gl_Position чуть иначе.
    // Отодвигаем глубину от камеры, чтобы не отвергнуть свою же стену.
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 4,
    vertexShader: `void main() {
      #include <begin_vertex>
      #include <project_vertex>
    }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(0.); }',
  });
}

export function makeDepthPass(R, M, params) {
  const gl = R.getContext(), mode = params.get('prepass');
  const ext = mode === null && params.get('profile') !== '1'
    ? gl.getExtension('EXT_disjoint_timer_query_webgl2')
    : null;
  const stats = { enabled: mode === '1', draws: 0, triangles: 0, frames: 0, offMs: 0, onMs: 0 };
  // flavor() оставляет ключ программы исходного материала.
  const keys = new Set([M.facade, M.facadeSoft, M.plaster, M.concrete, M.brick].map((m) => m.customProgramCacheKey()));
  const eligible = new WeakMap(), chosen = [], materials = [depthMaterial(), depthMaterial(), depthMaterial()];
  function occluder({ object: o, material: m, geometry: g }) {
    if (
      !o.isMesh || o.matrixAutoUpdate || o.userData.live || o.isSkinnedMesh || o.morphTargetInfluences ||
      !m.isMeshStandardMaterial || m.transparent || !m.depthTest || !m.depthWrite || !m.colorWrite ||
      m.depthFunc !== THREE.LessEqualDepth || m.side !== THREE.FrontSide || m.alphaTest || m.alphaHash ||
      m.alphaToCoverage || m.displacementMap || m.polygonOffset || m.wireframe || m.clippingPlanes ||
      g.isInstancedBufferGeometry || o.isBatchedMesh
    ) return false;
    if (!eligible.has(m)) eligible.set(m, keys.has(m.customProgramCacheKey()));
    return eligible.get(m);
  }

  // Сравниваем соседние кадры на самой видеокарте. Запросы неблокирующие,
  // при занятом таймере (например, профилировщиком) второй замер не начинаем.
  const pending = [], samples = [[], []];
  let probe = !!ext, warm = 8, turn = 0, current = null, baseline = 0;
  function stop() {
    probe = false;
    for (const q of pending) gl.deleteQuery(q.id);
    pending.length = 0;
  }
  function collect() {
    while (pending.length && gl.getQueryParameter(pending[0].id, gl.QUERY_RESULT_AVAILABLE)) {
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) return stop();
      const { id, on, draws } = pending.shift();
      const elapsed = gl.getQueryParameter(id, gl.QUERY_RESULT) / 1e6;
      // В пустой сцене оба кадра проходят без записи глубины. Исключаем всю пару.
      if (!on) baseline = elapsed;
      else if (draws && baseline > 0 && elapsed > 0) {
        samples[0].push(baseline);
        samples[1].push(elapsed);
      }
      gl.deleteQuery(id);
    }
    if (samples.some((s) => s.length < 10)) return;
    const median = (s) => s.sort((a, b) => a - b)[s.length >> 1];
    stats.offMs = median(samples[0]);
    stats.onMs = median(samples[1]);
    stats.enabled = stats.onMs < stats.offMs * 0.95;
    stop();
  }
  function begin(rt) {
    stats.draws = stats.triangles = 0;
    if (mode === '1') return true;
    if (rt.width * rt.height < 1200000) return false;
    if (probe) collect();
    if (!probe) return stats.enabled;
    if (warm-- > 0 || pending.length >= 4 || gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return false;
    const id = gl.createQuery();
    if (!id) {
      stop();
      return false;
    }
    current = { id, on: turn++ & 1 };
    gl.beginQuery(ext.TIME_ELAPSED_EXT, id);
    return !!current.on;
  }
  function end() {
    if (!current) return;
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    current.draws = stats.draws;
    if (current.on && !current.draws) warm = 90;
    // Первую пару (в т. ч. сборку программы) в сравнение не включаем.
    if (turn <= 2) gl.deleteQuery(current.id);
    else pending.push(current);
    current = null;
  }
  function prepend(list) {
    for (const item of list.opaque) {
      if (!occluder(item)) continue;
      const { geometry: g, object: o } = item;
      const triangles = Math.min(g.index?.count ?? g.attributes.position.count, g.drawRange.count) *
        (o.isInstancedMesh ? o.count : 1) / 3;
      if (!triangles || triangles > 50000) continue;
      chosen.push(item);
      stats.triangles += triangles;
    }
    // Малый двор или открытое поле: дополнительный проход не окупится.
    if (stats.triangles >= 8000 && chosen.length <= 64) {
      for (const { object: o, geometry: g, group } of chosen) {
        const m = materials[o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : 0];
        list.unshift(o, g, m, 0, 0, group);
      }
      stats.frames++;
      stats.draws = chosen.length;
    }
    chosen.length = 0;
  }
  return { stats, begin, prepend, end };
}
