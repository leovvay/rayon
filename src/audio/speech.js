// Русский голос самого устройства. Браузеры с ним капризны, поэтому всё собрано здесь:
// – фразу, пущенную сразу после обрыва прошлой, браузер теряет: между ними нужна пауза;
// – фразу, на которую никто не ссылается, может забрать сборщик мусора вместе с событиями;
// – после блокировки телефона и смены вкладки голос остаётся на паузе, его надо будить касанием.
const MALE = /yuri|юрий|pavel|павел|dmitr|дмитр|maxim|максим|aleksandr|александр|male\b/i;
// пауза после обрыва, мс: телефону нужно больше, иначе новую фразу он глотает
const PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const GAP = PHONE ? 220 : 90;
const LONG = 14000; // дольше ни одна реплика не звучит: значит, телефон забыл сказать, что закончил
const WAIT = 2600; // сколько ждём, что фраза зазвучит

export function makeSpeech(allowed) {
  const can = typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';
  let voices = [], blind = false, live = null, queued = null, timer = 0, fails = 0, silentTill = 0;
  const find = () => {
    const all = speechSynthesis.getVoices(),
      ru = all.filter((v) => /^ru/i.test(v.lang)),
      own = ru.filter((v) => v.localService);
    voices = own.length ? own : ru;
    // телефон отдаёт список голосов не сразу, а то и вовсе пустым, но по-русски говорить умеет: хватает языка
    blind = !all.length;
  };
  const isMale = (v) => MALE.test(v.name) && !/female/i.test(v.name);

  // телефон разрешает говорить только после касания: первая фраза пустая и без звука
  const KEYS = ['touchend', 'click', 'keydown'];
  const wake = () => {
    if (!allowed()) return;
    for (const k of KEYS) removeEventListener(k, wake, true);
    try {
      find();
      speechSynthesis.resume();
      if (live?.began) return;
      // фраза началась без касания, и телефон её не пустил: разрешаем голос сейчас и говорим её заново
      const lost = queued?.first ? queued : live;
      live = queued = null;
      clearTimeout(timer);
      if (lost || speechSynthesis.speaking) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      speechSynthesis.speak(u);
      if (lost && performance.now() - lost.at < 3000) {
        const q = live = { ...lost, again: false };
        timer = setTimeout(() => live === q && start(q), GAP);
      }
    } catch { /* голоса нет */ }
  };
  const arm = () => {
    for (const k of KEYS) addEventListener(k, wake, { capture: true, passive: true });
  };
  if (can) {
    arm();
    speechSynthesis.addEventListener?.('voiceschanged', find);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      fails = silentTill = 0;
      live = queued = null;
      clearTimeout(timer);
      speechSynthesis.cancel();
      arm();
    });
  }

  const start = (q) => {
    const u = q.u = new SpeechSynthesisUtterance(q.text);
    const own = voices.filter((v) => isMale(v) === q.male);
    if (voices.length) u.voice = own[0] || voices[0];
    u.lang = 'ru-RU';
    // мужского голоса на устройстве нет: женский опускаем почти на октаву. Динамик телефона низких не тянет,
    // и слова тонут в гудении, поэтому там опускаем меньше и не частим
    u.pitch = own.length
      ? q.pitch
      : !q.male
      ? Math.min(PHONE ? 1.7 : 2, q.pitch * 1.6)
      : PHONE
      ? 0.5 + q.pitch * 0.2
      : 0.28 + q.pitch * 0.28;
    u.rate = PHONE ? Math.min(1.05, Math.max(0.85, q.rate)) : q.rate;
    u.volume = q.volume;
    u.onstart = u.onboundary = () => {
      q.began = true;
      fails = 0;
    };
    u.onend = u.onerror = () => {
      if (live !== q) return;
      // кончилась, не начавшись: устройство промолчало
      if (!q.began) return miss(q);
      live = null;
      // ответ собеседника ждал, пока игрок договорит
      const n = queued;
      queued = null;
      if (n && allowed() && performance.now() - n.at < 4000) start(live = n);
    };
    speechSynthesis.resume();
    speechSynthesis.speak(u);
    setTimeout(() => {
      if (live !== q || q.began) return;
      if (speechSynthesis.speaking && !speechSynthesis.pending) q.began = true; // говорит, просто не доложил
      else miss(q);
    }, WAIT);
  };
  const miss = (q) => {
    live = null;
    speechSynthesis.cancel();
    arm(); // вдруг голос всё ещё заперт: откроем следующим касанием
    // один раз пробуем заново, потом говорим своим голосом; долго не молчим
    if (!q.again && (q.first || PHONE)) {
      q.again = true;
      live = q;
      timer = setTimeout(() => live === q && start(q), GAP);
      return;
    }
    if (++fails > 1) silentTill = performance.now() + 5000;
    if (allowed()) q.fail();
  };

  // first: фраза игрока, она перебивает чужие. Возвращает false, если голоса нет и говорить надо самим
  const say = (text, q) => {
    if (!can) return false;
    try {
      if (!voices.length) find();
      if ((!voices.length && !blind) || performance.now() < silentTill) return false;
      if (live && performance.now() - live.at > LONG) {
        live = queued = null;
        speechSynthesis.cancel();
      }
      const busy = live || speechSynthesis.speaking || speechSynthesis.pending;
      const next = { ...q, text: text.replace(/[«»…]/g, ' '), at: performance.now() };
      // свою фразу, которая ещё не зазвучала, не обрываем: на медленном телефоне иначе не прозвучит ни одна
      if (busy && (!q.first || (live?.first && !live.began))) {
        if (live) queued = next;
        return true;
      }
      clearTimeout(timer);
      queued = null;
      live = next;
      if (busy) {
        speechSynthesis.cancel();
        timer = setTimeout(() => live === next && start(next), GAP);
      } else start(next);
      return true;
    } catch {
      live = null;
      return false;
    }
  };
  // чем сейчас говорит устройство: для строчки в настройках
  say.who = () => {
    if (!can) return '';
    find();
    return voices[0]?.name || (blind ? 'русский голос устройства' : '');
  };
  return say;
}
