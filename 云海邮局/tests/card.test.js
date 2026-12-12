const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/card.js');
const E = require('../src/engine.js');
const stories = require('../src/stories.js');
// 一张 1×1 的空白 PNG；完整浏览器输出在 browser.py 中测试。
const png = new Blob([
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  ),
]);
test('明信片完整往返，保留实际航线而不是求解器的默认答案', async () => {
  const l = stories[0],
    path = [3, 6, 1, 6, 5, 2];
  const card = C.stamp(png, l, path);
  const out = C.open(new Uint8Array(await card.arrayBuffer()));
  assert.equal(E.encode(out.level), E.encode(l));
  assert.deepEqual(out.path, path);
  assert.equal(E.stars(path.length - E.solve(l).length), 1);
});
test('损坏数据、截图、无效路径及超限文件均拒绝', async () => {
  const l = stories[11];
  const out = new Uint8Array(await C.stamp(png, l, E.solve(l)).arrayBuffer());
  out[out.length - 19] ^= 1;
  assert.throws(() => C.open(out), /损坏/);
  assert.throws(() => C.open(new Uint8Array()), /PNG/);
  assert.throws(() => C.open(new Uint8Array(8388609)), /PNG/);
  assert.throws(() => C.stamp(png, l, [2]), /无效/);
  assert.throws(() => C.stamp(png, l, []), /完成/);
  const clean = new Uint8Array(await png.arrayBuffer());
  assert.throws(() => C.open(clean), /未找到邮戳/);
});
