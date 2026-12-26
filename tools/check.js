// deno task check: ошибки в коде, оформление и свежесть обеих сборок
import { bundle } from './bundle.js';

const ROOT = new URL('../', import.meta.url).pathname;
let bad = 0;
const step = (name, ok, note = '') => {
  console.log(`${ok ? 'ок    ' : 'ПЛОХО '} ${name}${ok || !note ? '' : '\n' + note}`);
  if (!ok) bad++;
};
const deno = async (...args) => {
  const { code, stderr, stdout } = await new Deno.Command('deno', { args, stderr: 'piped', stdout: 'piped' }).output();
  const text = new TextDecoder();
  return [code === 0, text.decode(stdout) + text.decode(stderr)];
};

// Deno не знает, что код для браузера, поэтому имена браузера перечислены здесь
const BROWSER = new Set(
  ('document matchMedia screen devicePixelRatio innerWidth innerHeight speechSynthesis SpeechSynthesisUtterance history ' +
    'requestAnimationFrame cancelAnimationFrame AudioContext Image indexedDB Path2D').split(' '),
);
const [, report] = await deno('lint', '--json');
const errors = JSON.parse(report.slice(report.indexOf('{'), report.lastIndexOf('}') + 1)).diagnostics
  .filter((d) => d.code !== 'no-undef' || !BROWSER.has(d.message.split(' ')[0]))
  .map((d) => `  ${d.filename.slice(d.filename.lastIndexOf(ROOT) + ROOT.length)}:${d.range.start.line} ${d.message}`);
step('ошибки в коде', !errors.length, errors.join('\n'));
step('оформление (поправить: deno task fmt)', ...await deno('fmt', '--check', '--quiet'));
try {
  const { offline, site } = await bundle();
  step('сборка', true);
  const files = new Map([['index.html', new TextEncoder().encode(offline)]]);
  for (const [file, bytes] of site) files.set('dist/' + file, bytes);
  const stale = [];
  for (const [path, bytes] of files) {
    const live = await Deno.readFile(path).catch(() => null);
    if (!live || live.length !== bytes.length || !bytes.every((value, i) => value === live[i])) stale.push(path);
  }
  step(
    'index.html и dist/ собраны из этого кода',
    !stale.length,
    'Обнови сборку через deno task build. Файлы с отличиями — ' + stale.slice(0, 5).join(', '),
  );
} catch (e) {
  step('сборка', false, e.message);
}
Deno.exit(bad ? 1 : 0);
