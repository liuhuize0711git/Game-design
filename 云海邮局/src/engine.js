// 云海邮局 · 无 DOM 的航图规则。节点编号同时也是岛屿图块编号。
const SkyEngine = (() => {
  'use strict';
  const names = [
    '云端邮局',
    '风车岛',
    '灯塔港',
    '樱花岛',
    '星见台',
    '钟楼镇',
    '碧泉岛',
    '晶石窟',
    '王冠城',
  ];
  const START = 0,
    PORT = 2;
  // 相对坐标。竖屏由显示层转置，不改变图、题码或解法。
  // slots 按地图位置描述可开通的航段。edges 以同一顺序记录航段状态。
  function layout(ids, coords, links) {
    const nodes = [...ids].map(Number);
    const points = {};
    nodes.forEach((id, i) => {
      points[id] = coords[i];
    });
    const slots = links.split(' ').map((s) => [...s].map((i) => nodes[+i]));
    return { nodes, points, slots };
  }
  const maps = [
    layout(
      '013652',
      [
        [12, 51],
        [34, 22],
        [35, 76],
        [54, 46],
        [69, 75],
        [87, 33],
      ],
      '01 02 13 23 24 34 35 45',
    ),
    layout(
      '0316752',
      [
        [10, 50],
        [30, 22],
        [30, 76],
        [50, 49],
        [69, 21],
        [70, 76],
        [90, 47],
      ],
      '01 02 12 13 14 23 25 34 35 45 46 56',
    ),
    layout(
      '06173542',
      [
        [9, 47],
        [27, 21],
        [25, 75],
        [45, 55],
        [54, 20],
        [62, 78],
        [75, 40],
        [91, 68],
      ],
      '01 02 12 13 14 23 25 34 35 36 46 56 57 67',
    ),
    layout(
      '016375482',
      [
        [9, 49],
        [26, 19],
        [24, 78],
        [41, 47],
        [51, 76],
        [56, 19],
        [70, 47],
        [76, 79],
        [90, 25],
      ],
      '01 02 12 13 15 23 24 34 35 36 46 47 56 58 67 68 78',
    ),
    layout(
      '071463852',
      [
        [10, 23],
        [12, 76],
        [30, 49],
        [47, 18],
        [45, 79],
        [61, 48],
        [76, 20],
        [84, 77],
        [91, 40],
      ],
      '01 02 03 12 14 23 24 25 35 36 45 47 56 57 58 68 78',
    ),
  ];
  const bit = (i) => 1 << i;
  const mask = (ids) => [...ids].reduce((n, id) => n | bit(+id), 0);
  const count = (n) => {
    let bits = 0;
    for (; n; n &= n - 1) bits++;
    return bits;
  };
  const full = (map) => '1'.repeat(maps[map].slots.length);
  // 0 关闭，1 双向，2/3 单向，4/5 逐步换向（偶数步正/反向）。
  function direction(type, steps) {
    if (+type < 2) return +type;
    return 2 + ((+type & 1) ^ (+type >= 4 ? steps & 1 : 0));
  }
  function chart(map, mail, cells, fuel, edges = full(map)) {
    return { map, mail: mask(mail), cells: mask(cells), fuel, edges };
  }
  function start(level) {
    return { at: START, fuel: level.fuel, steps: 0, sent: 0, used: 0 };
  }
  function arrived(s) {
    return s.at === PORT;
  }
  function why(level, s, to) {
    if (arrived(s)) return '已到达灯塔港，点击起飞完成投递';
    if (s.at === to) return '这里是当前停靠点，请选择下一座岛';
    if (!s.fuel) return '航程已用完，试试撤销或提示';
    const slots = maps[level.map].slots;
    const i = slots.findIndex(([a, b]) => (a === s.at && b === to) || (b === s.at && a === to));
    if (i < 0 || level.edges[i] === '0') return '只能沿虚线前往相邻的岛屿';
    const dir = direction(level.edges[i], s.steps);
    if (dir > 1 && slots[i][dir - 2] !== s.at)
      return level.edges[i] >= '4' ? '紫色风道每走一步都会换向' : '单向风道只能顺着箭头走';
    if (to === PORT && s.sent !== level.mail) return '先经过所有带信封的岛，再去灯塔港';
    return '';
  }
  // 内部使用，调用者必须先核验航段合法。
  function advance(level, s, to) {
    const dest = bit(to),
      gain = level.cells & dest & ~s.used;
    return {
      at: to,
      steps: s.steps + 1,
      fuel: s.fuel - 1 + (gain ? 2 : 0),
      sent: s.sent | (level.mail & dest),
      used: s.used | gain,
    };
  }
  function plan(level, route) {
    const states = [start(level)];
    for (const to of route) {
      const s = states.at(-1);
      if (why(level, s, to)) throw new Error('无效航段');
      states.push(advance(level, s, to));
    }
    return states;
  }
  // BFS 的一层等于一段航程。同位置、已送集合、已用补给和风向相同，
  // 越早到达剩余燃料越多，所以只需保留第一次入队的节点。
  function solve(level, state = start(level), layers = null) {
    const slots = maps[level.map].slots;
    const queue = [{ state, route: [] }],
      visited = new Set();
    const changing = /[45]/.test(level.edges);
    for (let i = 0; i < queue.length; i++) {
      const { state: s, route } = queue[i];

      const key = [s.at, s.sent, s.used, changing ? s.steps % 2 : 0].join('.');
      if (visited.has(key)) continue;
      visited.add(key);
      if (layers) layers[route.length] = (layers[route.length] || 0) + 1;
      if (arrived(s)) return route;
      if (!s.fuel) continue;
      slots.forEach(([a, b], j) => {
        if (a !== s.at && b !== s.at) return;
        const d = direction(level.edges[j], s.steps);
        if (!d || (d === 2 && a !== s.at) || (d === 3 && b !== s.at)) return;
        const to = s.at === a ? b : a;
        if (to === PORT && s.sent !== level.mail) return;
        queue.push({ state: advance(level, s, to), route: [...route, to] });
      });
    }
    return null;
  }
  // 按真实下一步检查，再分别去掉燃料限制，以区分能源不足和拓扑上的死路。
  function compare(level, s) {
    const choices = [],
      layers = [];
    const shortest = solve(level, s, layers);
    for (const [i, [a, b]] of maps[level.map].slots.entries()) {
      if (level.edges[i] === '0' || (a !== s.at && b !== s.at)) continue;
      const to = a === s.at ? b : a;
      const reason = why(level, s, to);
      if (reason) {
        choices.push({ to, reason });
        continue;
      }
      const next = advance(level, s, to),
        path = solve(level, next);
      if (!path) {
        // 状态去重后队列有限，因此可以在这里使用无穷航程。
        const possible = solve(level, { ...next, fuel: Infinity });
        choices.push({ to, reason: possible ? '此后航程不足' : '此后无法送达' });
      } else {
        const length = 1 + path.length;
        choices.push({ to, length, extra: length - shortest.length });
      }
    }
    return { choices, layers };
  }
  function hint(level, route) {
    const states = plan(level, route);
    for (let i = route.length; i >= 0; i--) {
      const path = solve(level, states[i]);
      if (path) return { undo: route.length - i, path };
    }
    return null;
  }
  function stars(extra) {
    return Math.max(1, 3 - extra);
  }

  // 题码只包含有限的整数和航段类型，不接受可执行内容或用户 HTML。
  function hash(str) {
    let h = 2166136261;
    for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  }
  function encode(l) {
    const data = [l.map, l.fuel, l.mail, l.cells].map((x) => x.toString(36)).join('-') + '-' + l.edges;
    return ('SP1-' + data + '-' + (hash(data) % 46656).toString(36)).toUpperCase();
  }
  function decode(code) {
    const s = code.trim().toUpperCase();
    if (!/^SP1-[0-4]-[0-9A-Z]-[0-9A-Z]{1,2}-[0-9A-Z]{1,2}-[0-5]{8,17}-[0-9A-Z]{1,3}$/.test(s))
      throw new Error('请粘贴以 SP1- 开头的完整航图码');
    const [, map, f, m, c, edges] = s.split('-');
    const l = { map: +map, fuel: parseInt(f, 36), mail: parseInt(m, 36), cells: parseInt(c, 36), edges };
    const g = maps[l.map],
      allowed = mask(g.nodes) & ~bit(START) & ~bit(PORT);
    if (
      encode(l) !== s ||
      edges.length !== g.slots.length ||
      !l.mail ||
      l.fuel < 1 ||
      l.fuel > 15 ||
      l.mail & l.cells ||
      (l.mail | l.cells) & ~allowed
    )
      throw new Error('航图码校验失败，请检查是否复制完整');
    if (!solve(l)) throw new Error('这张航图没有可行路线');
    return l;
  }
  function daily(date) {
    let seed = hash('sky-post.1.' + date);
    const rand = (n) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 4294967296) * n);
    };
    for (let t = 0; t < 250; t++) {
      const map = 2 + rand(3),
        g = maps[map];
      const ids = g.nodes.slice(1, -1);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = rand(i + 1);
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      const edges = g.slots.map(() => '001111112345'[rand(12)]).join('');
      const l = chart(map, ids.slice(0, 4), [ids[4]], 12, edges);
      const path = solve(l);
      if (path && path.length >= 6 && path.length <= 11 && path.includes(ids[4])) {
        l.fuel = path.length - 1;
        // 补给不能在初始航程耗尽后才抵达。
        if (solve(l)) return l;
      }
    }
    return chart(3, '1368', '7', 9);
  }
  return {
    names,
    START,
    PORT,
    maps,
    bit,
    mask,
    count,
    full,
    direction,
    chart,
    start,
    arrived,
    why,
    plan,
    solve,
    compare,
    hint,
    stars,
    encode,
    decode,
    daily,
  };
})();
if (typeof module !== 'undefined') module.exports = SkyEngine;
