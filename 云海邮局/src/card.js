// PNG 明信片：标准 tEXt 字段只存航图码和经过的数字岛号。
// 不解码来自外部的位图，不反序列化对象。只接受通过规则引擎的完整投递。
const SkyCard = (function (E) {
  'use strict';
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  const tag = 'SkyPost\0';
  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const b of bytes) {
      crc ^= b;
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
  function stamp(png, level, path) {
    if (!E.arrived(E.plan(level, path).at(-1))) throw Error('请先完成航线');
    const text = new TextEncoder().encode('tEXt' + tag + E.encode(level) + ':' + path.join(''));
    const chunk = new Uint8Array(text.length + 8);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, text.length - 4);
    chunk.set(text, 4);
    view.setUint32(text.length + 4, crc32(text));
    return new Blob([png.slice(0, -12), chunk, png.slice(-12)], { type: 'image/png' });
  }
  function open(bytes) {
    if (bytes.length > 8 * 1024 * 1024 || !signature.every((b, i) => bytes[i] === b))
      throw Error('请选择小于 8 MB 的 PNG 明信片原图');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let i = 8; i + 12 <= bytes.length; ) {
      const n = view.getUint32(i),
        end = i + n + 8;
      if (end + 4 > bytes.length) break;
      const type = String.fromCharCode(...bytes.subarray(i + 4, i + 8));
      if (type === 'IEND') break;
      if (type === 'tEXt' && n <= 128) {
        const text = String.fromCharCode(...bytes.subarray(i + 8, end));
        if (text.startsWith(tag)) {
          if (crc32(bytes.subarray(i + 4, end)) !== view.getUint32(end)) throw Error('邮戳已损坏');
          const data = text.slice(tag.length).match(/^(SP1-[A-Z0-9-]+):([0-8]{1,29})$/);
          if (!data) throw Error('邮戳格式错误');
          const level = E.decode(data[1]),
            path = [...data[2]].map(Number);
          if (!E.arrived(E.plan(level, path).at(-1))) throw Error('投递不完整');
          return { level, path };
        }
      }
      i = end + 4;
    }
    throw Error('未找到邮戳。请使用原图，或手动输入图上的航图码');
  }
  return { stamp, open };
})(typeof module !== 'undefined' ? require('./engine.js') : SkyEngine);
if (typeof module !== 'undefined') module.exports = SkyCard;
