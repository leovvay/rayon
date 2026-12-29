// ?profile=1. Время GPU получаем позже, без ожидания завершения кадра на CPU.
export function makeProfile(R) {
  if (new URLSearchParams(location.search).get('profile') !== '1') return null;
  const gl = R.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const pending = [], rows = [];
  let start, current, reset;
  function poll() {
    if (!pending.length) return;
    const lost = gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (pending.length) {
      const { query, row } = pending[0];
      if (!lost && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) break;
      if (!lost) row.gpu = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(query);
      pending.shift();
    }
  }
  return {
    begin(dt) {
      poll();
      current = { interval: dt * 1000 };
      reset = R.info.autoReset;
      R.info.autoReset = false;
      R.info.reset();
      if (ext && pending.length < 8 && !gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) {
        const query = gl.createQuery();
        if (query) {
          gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
          pending.push({ query, row: current });
        }
      }
      start = performance.now();
    },
    end() {
      current.cpu = performance.now() - start;
      if (pending.length && pending[pending.length - 1].row === current) gl.endQuery(ext.TIME_ELAPSED_EXT);
      R.info.autoReset = reset;
      current.calls = R.info.render.calls;
      current.triangles = R.info.render.triangles;
      rows.push(current);
      if (rows.length > 300) rows.shift();
    },
    clear() {
      rows.length = 0;
    },
    report() {
      const result = {};
      for (const key of ['interval', 'cpu', 'gpu', 'calls', 'triangles']) {
        const a = rows.map((r) => r[key]).filter(Number.isFinite).sort((a, b) => a - b);
        if (a.length) result[key] = { n: a.length, median: a[a.length >> 1], p95: a[Math.ceil(a.length * .95) - 1] };
      }
      return result;
    },
  };
}
