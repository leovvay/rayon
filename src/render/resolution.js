// Время между кадрами включает и работу браузера, и ожидание следующего обновления экрана.
// Меняем размер буфера только при устойчивом отклонении. Открытие меню, загрузка шейдера
// и длинная пауза в фоновой вкладке не должны отправлять игру на нижнюю ступень.
export function makeResolution(weak, touch) {
  const target = 1 / (weak ? 30 : 60);
  const samples = new Float32Array(180);
  let count = 0, elapsed = 0, good = 0, bad = 0, busy = 0;
  function reset() {
    count = elapsed = 0;
    good = bad = 0;
    busy = 0;
  }
  return {
    reset,
    step(dt, cpu, ratio, cap) {
      if (dt <= 0 || dt > 0.25) {
        reset();
        return ratio;
      }
      samples[count++] = dt;
      elapsed += dt;
      if (cpu > target) busy++;
      if (count < samples.length && (elapsed < 0.8 || count < 8)) return ratio;
      // Отбрасываем самые длинные 10% кадров, чтобы единичные рывки не портили чёткость.
      const sorted = samples.subarray(0, count).sort(), n = Math.floor(count * 0.9);
      let cost = 0;
      for (let i = 0; i < n; i++) cost += sorted[i];
      cost /= n;
      good = cost <= target * 1.04 ? good + elapsed : 0;
      // Если сам код игры уже дольше целевого кадра, снижение числа пикселей
      // почти не помогает. Общую ступень качества по-прежнему выбирает main.
      bad = cost > target * 1.18 && busy < count * 0.6 ? bad + elapsed : 0;
      busy = 0;
      count = elapsed = 0;
      if (bad >= 1.5) {
        bad = 0;
        // Не снижаем разрешение без конца, если упёрлись в скорость симуляции.
        const floor = Math.max(Math.min(cap, weak ? 0.45 : touch ? 0.55 : 0.7), cap * 0.72);
        return Math.min(ratio, Math.max(floor, ratio - (cost > 1.6 * target ? 0.15 : 0.075)));
      }
      if (good >= 6 && ratio < cap) {
        good = 0;
        return Math.min(cap, ratio + 0.075);
      }
      return ratio;
    },
  };
}
