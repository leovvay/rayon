// Картинки вещей лежат внутри собранного index.html. Каких файлов в assets/ не хватает (свежая копия
// репозитория), те достаём оттуда. Готовые файлы не трогаем. Вызывают build.js, serve.js и check.js.
const root = new URL('../', import.meta.url);
const exists = (url) => Deno.stat(url).then(() => true, () => false);

export async function ensureImages() {
  const html = await Deno.readTextFile(new URL('index.html', root)),
    from = html.indexOf('globalThis.RAYON_ASSETS = ');
  if (from < 0) {
    if (await exists(new URL('assets/', root))) return;
    throw new Error('в index.html нет картинок: верни файл из репозитория');
  }
  const start = html.indexOf('{', from), pack = JSON.parse(html.slice(start, html.indexOf('}', start) + 1));
  let added = 0;
  for (const [path, data] of Object.entries(pack)) {
    const file = new URL(`assets/${path}`, root);
    if (!file.href.startsWith(new URL('assets/', root).href)) throw new Error(`странный путь: ${path}`);
    if (await exists(file)) continue;
    added++;
    await Deno.mkdir(new URL('./', file), { recursive: true });
    await Deno.writeFile(file, Uint8Array.from(atob(data.split(',')[1]), (c) => c.charCodeAt(0)));
  }
  if (added) console.log(`картинки: достала ${added} из index.html в assets/`);
}
