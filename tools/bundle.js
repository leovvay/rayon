// Склейка игры в одну страницу. Модули находим сами по import, начиная с src/main.js:
// новый файл достаточно импортировать, нигде больше прописывать его не нужно.
const root = new URL('../', import.meta.url);
const read = (path) => Deno.readTextFile(new URL(path, root));

const THREE_DIR = 'node_modules/three/';
const LIBS = {
  'three': THREE_DIR + 'build/three.module.min.js',
  'three/addons/utils/BufferGeometryUtils.js': THREE_DIR + 'examples/jsm/utils/BufferGeometryUtils.js',
};

const IMPORT = /import\s*(?:\*\s*as\s+(\w+)|\{([^}]*)\})\s*from\s*['"]([^'"]+)['"];?/g;
const REEXPORT = /export\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"];?/g;
const EXPORT_LIST = /export\s*\{([^}]*)\};?/g;
const EXPORT_DECL = /^export ((?:async )?function\*?|const|let|class) ([\w$]+)/gm;

// «a as b, c» → [['a', 'b'], ['c', 'c']]
const names = (list) =>
  list.split(',').map((x) => x.trim()).filter(Boolean).map((x) => {
    const [from, to = from] = x.split(/\s+as\s+/);
    return [from, to];
  });

// путь из import → путь от корня проекта
function resolve(spec, from) {
  if (LIBS[spec]) return LIBS[spec];
  if (!spec.startsWith('.')) {
    throw new Error(`${from}: не знаю библиотеку «${spec}», добавь её в LIBS (tools/bundle.js)`);
  }
  return new URL(spec, new URL(from, root)).href.slice(root.href.length);
}

// Фоновый поток лепки (src/core/remote.js) получает тот же код, что и страница: второй раз в файл его не кладём.
// Модули, которые нужны потоку, записаны как функции с именем в $f: страница их вызывает сама, а для потока
// берёт их текст (у функции он есть) и склеивает из него отдельный сценарий.
const WORKER = 'src/core/sculptor.js';

// Модуль превращается в функцию, которая кладёт свои экспорты в общий объект $m
function wrap(path, code, entry) {
  const out = new Map(), mod = (spec) => `$m[${JSON.stringify(resolve(spec, path))}]`;
  const body = code
    .replace(
      IMPORT,
      (_, all, list, spec) =>
        all
          ? `const ${all} = ${mod(spec)};`
          : `const { ${names(list).map(([a, b]) => `${a}: ${b}`).join(', ')} } = ${mod(spec)};`,
    )
    .replace(REEXPORT, (_, list, spec) => {
      for (const [a, b] of names(list)) out.set(b, `${mod(spec)}.${a}`);
      return '';
    })
    .replace(EXPORT_LIST, (_, list) => {
      for (const [a, b] of names(list)) out.set(b, a);
      return '';
    })
    .replace(EXPORT_DECL, (_, kind, name) => {
      out.set(name, name);
      return `${kind} ${name}`;
    });
  // fn: сама функция модуля. js: как он вызывается на странице
  const fn = entry
    ? `async () => {${body}\n}`
    : `() => {${body}\nreturn { ${[...out].map(([k, v]) => `${k}: ${v}`).join(', ')} };}`;
  const js = entry ? `(${fn})();` : `$m[${JSON.stringify(path)}] = (${fn})();`;
  return { js, fn, out };
}

// Комментарии на русском в игру не попадают
const strip = (code) =>
  code.replace(/^\s*\/\/.*$/gm, '')
    .replace(/[ \t]\/\/ [^'"`\n]*[а-яё][^'"`\n]*$/gim, '')
    .replace(/\/\*[^*]*[а-яё][^*]*\*\//gi, '');

// Обходим import вглубь: сначала то, от чего зависят, потом сам модуль
export async function collect(entry = 'src/main.js') {
  const done = new Map(), path = [];
  async function visit(file) {
    if (done.has(file)) return;
    if (path.includes(file)) throw new Error('импорт по кругу: ' + [...path, file].join(' → '));
    path.push(file);
    const own = file.startsWith('src/'), text = await read(file), wants = [];
    // в пояснениях three.js есть примеры с import, их убираем; сжатые файлы не трогаем
    const code = own ? strip(text) : file.endsWith('.min.js') ? text : text.replace(/\/\*\*[\s\S]*?\*\//g, '');
    for (const re of [IMPORT, REEXPORT]) {
      for (const m of code.matchAll(re)) {
        const [list, spec] = re === IMPORT ? [m[2], m[3]] : [m[1], m[2]], to = resolve(spec, file);
        await visit(to);
        if (own && list) { for (const [a] of names(list)) wants.push([to, a]); }
      }
    }
    for (const [to, name] of wants) {
      if (!done.get(to).out.has(name)) throw new Error(`${file}: в ${to} нет экспорта ${name}`);
    }
    done.set(file, wrap(file, code, file === entry));
    path.pop();
  }
  await visit(entry);
  return done;
}

async function images(dir, prefix = '') {
  const all = {};
  for await (const f of Deno.readDir(new URL(dir, root))) {
    if (f.isDirectory) Object.assign(all, await images(`${dir}${f.name}/`, `${prefix}${f.name}/`));
    else if (f.name.endsWith('.webp')) {
      const b = await Deno.readFile(new URL(dir + f.name, root));
      all[prefix + f.name] = 'data:image/webp;base64,' + b.toBase64();
    }
  }
  return Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1)));
}

export async function bundle() {
  const map = JSON.parse(await read('data/district.json'));
  map.relief = JSON.parse(await read('data/relief.json'));
  map.city = JSON.parse(await read('data/city.json'));
  map.streets = await read('data/streets.json').then(JSON.parse, () => 0); // без файла названия придуманные
  const main = await collect(), work = await collect(WORKER), K = JSON.stringify;
  // что нужно потоку, кроме его собственного файла: в том же порядке, в каком модули зависят друг от друга
  const shared = [...work.keys()].filter((k) => k !== WORKER);
  const page = [...main].map(([k, m]) => (work.has(k) ? `$m[${K(k)}] = ($f[${K(k)}] = ${m.fn})();` : m.js));
  // модуль нужен только потоку: на странице он лежит текстом функции и не выполняется
  const only = [...work].filter(([k]) => !main.has(k)).map(([k, m]) => `$f[${K(k)}] = ${m.fn};`);
  const js = [
    '"use strict";const $m = {}, $f = {};',
    `globalThis.RAYON_WORKER = () => '"use strict";const $m = {};\\n' + ${
      K(shared)
    }.map((k) => '$m[' + JSON.stringify(k) + '] = (' + $f[k] + ')();').join('\\n') + '\\n(' + $f[${
      K(WORKER)
    }] + ')();';`,
    `globalThis.DISTRICT = ${K(map)};`,
    `globalThis.RAYON_ASSETS = ${K(await images('assets/'))};`,
    ...only,
    ...page,
  ].join('\n').replace(/<\/script/gi, '<\\/script');
  const css = await read('src/style.css');
  return (await read('src/index.html'))
    .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${css}</style>`)
    .replace(/<script type="importmap">.*<\/script>\n/, '')
    .replace(/<script type="module".*<\/script>/, () => `<script>${js}</script>`);
}
