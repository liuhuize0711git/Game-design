import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const read = (file) => readFileSync(file, 'utf8');
const asset = (file) =>
  'data:image/' +
  (file.endsWith('.svg') ? 'svg+xml' : 'webp') +
  ';base64,' +
  readFileSync(file).toString('base64');
const css = read('src/style.css').replace(
  /url\(\.\.\/(assets\/[\w.]+)\)/g,
  (_, file) => 'url(' + asset(file) + ')',
);
const html = read('index.html')
  .replace('assets/logo.svg', () => asset('assets/logo.svg'))
  .replace('<link rel="stylesheet" href="src/style.css">', () => '<style>\n' + css + '\n</style>')
  .replace(
    /<script src="(src\/[\w.]+)"><\/script>/g,
    (_, file) => '<script>\n' + read(file) + '\n</script>',
  );
if (/\b(?:src|href)="(?!data:)|url\((?!data:)/.test(html)) throw new Error('存在外部资源');
if (process.argv.includes('--check')) {
  if (read('开始游戏.html') !== html) throw new Error('离线版需要重新打包');
} else writeFileSync('开始游戏.html', html);
console.log('单文件离线版 · ' + Buffer.byteLength(html) + ' bytes');
