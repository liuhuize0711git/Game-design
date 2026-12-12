const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/engine.js');
const stories = require('../src/stories.js');

// 独立核对：完全按玩家点击规则逐层枚举，不使用求解器的邻接遍历和支配剪枝。
function shortestByClicks(level, max = Infinity) {
  let routes = [[]];
  for (let steps = 0; routes.length && steps <= max; steps++) {
    const next = new Map();
    for (const route of routes) {
      const s = E.plan(level, route).at(-1);
      if (E.arrived(s)) return steps;
      if (steps === max) continue;
      for (const to of E.maps[level.map].nodes) {
        if (E.why(level, s, to)) continue;
        next.set([s.sent, s.used, to].join('.'), [...route, to]);
      }
    }
    routes = [...next.values()];
  }
  return null;
}

function verify(l) {
  const path = E.solve(l);
  assert.ok(path, '必须有解');
  const states = E.plan(l, path);
  const end = states.at(-1);
  assert.equal(end.sent, l.mail);
  assert.equal(end.at, E.PORT);
  for (const s of states) {
    assert.ok(s.fuel >= 0);
    assert.equal(s.fuel, l.fuel - s.steps + 2 * E.count(s.used));
  }
  const code = E.encode(l);
  assert.equal(E.encode(E.decode(code.toLowerCase())), code);
  return path;
}

for (const l of stories) {
  test('剧情 ' + l.id + ' · ' + l.name + ' 的所有投递与最短航程', () => {
    const route = verify(l);
    assert.equal(route.length, shortestByClicks(l));
    assert.equal(route.length, [4, 4, 6, 6, 6, 7, 6, 7, 8, 7, 8, 11][l.id - 1]);
    if (l.id >= 7) assert.equal(E.solve({ ...l, cells: 0 }), null, '补给必须有效');
    for (let i = 0; i < route.length; i++) {
      const help = E.hint(l, route.slice(0, i));
      assert.equal(help.undo, 0);
      assert.equal(help.path.length, route.length - i);
    }
  });
}

test('不可隔岛飞行、跳过信件、重复记分或从终点出发', () => {
  const l = stories[0];
  for (const route of [[2], [1, 1], [1, 6, 2], [1, 6, 5, 2, 6], [1, 0, 1, 0, 1, 0, 1]]) {
    assert.throws(() => E.plan(l, route));
  }
  assert.equal(E.plan(l, [1, 0, 1]).at(-1).sent, E.bit(1));
  assert.deepEqual([0, 1, 2, 3].map(E.stars), [3, 2, 1, 1]);
});
test('最后一格可进入补给站，重复访问不再充电，撤销恢复状态', () => {
  const l = E.chart(0, '5', '1', 2);
  const states = E.plan(l, [1, 0, 1, 6]);
  assert.deepEqual(
    states.map((s) => s.fuel),
    [2, 3, 2, 1, 0],
  );
  assert.deepEqual(E.plan(l, [1]), states.slice(0, 2));
  assert.equal(E.plan({ ...l, fuel: 1 }, [1]).at(-1).fuel, 2);
  assert.ok(E.why(l, states.at(-1), 5));
});
test('必须根据全局步数切换风向，不能只看曾经走过的边', () => {
  const l = E.chart(0, '1', '', 5, '11411111');
  assert.ok(E.why(l, E.plan(l, [1]).at(-1), 6));
  assert.equal(E.why(l, E.plan(l, [3, 5, 6, 1]).at(-1), 6), '');
  assert.throws(() => E.plan(l, [3, 6, 1]), /无效航段/);
});
test('提示只回退到最近可解的前缀', () => {
  const l = stories[0],
    bad = [1, 0, 1, 0, 1];
  const h = E.hint(l, bad);
  assert.equal(h.undo, 2);
  assert.equal(E.plan(l, [...bad.slice(0, -h.undo), ...h.path]).at(-1).at, 2);
  assert.equal(E.hint({ ...l, fuel: 1 }, []), null);
});
test('无效、越界、损坏、无解题码均拒绝载入', () => {
  const l = stories[0];
  for (const input of [
    '',
    '<svg>',
    E.encode(l) + 'X',
    'SP1-0-6-Y-0-11111111-6N',
    ...[
      { fuel: 0 },
      { mail: 0 },
      { mail: 512 },
      { mail: 1 },
      { cells: l.mail },
      { edges: '1' },
      { edges: '00000000' },
    ].map((delta) => E.encode({ ...l, ...delta })),
  ])
    assert.throws(() => E.decode(input));
});
test('闰年 366 天每日题一致、可解、可往返题码', () => {
  const unique = new Set();
  for (let i = 0; i < 366; i++) {
    const date = new Date(Date.UTC(2028, 0, 1 + i)).toISOString().slice(0, 10);
    const l = E.daily(date);
    assert.deepEqual(l, E.daily(date));
    assert.equal(E.count(l.mail), 4);
    assert.ok(verify(l).length >= 6);
    unique.add(E.encode(l));
  }
  assert.ok(unique.size >= 360);
});
test('200 张工坊航图与点击穷举法进行差分对照，包括无解图', () => {
  let seed = 41;
  function rand(n) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((n * seed) / 2 ** 32);
  }
  for (let i = 0; i < 200; i++) {
    const l = stories[rand(12)];
    const generated = {
      ...l,
      fuel: 1 + rand(10),
      edges: [...l.edges].map(() => '011112345'[rand(9)]).join(''),
    };
    const result = E.solve(generated);
    assert.equal(result?.length ?? null, shortestByClicks(generated), E.encode(generated));
  }
});

test('比较走法标明最短分支、可行绕路以及航程不足', () => {
  const l = stories[0];
  const { choices, layers } = E.compare(l, E.start(l));
  assert.equal(layers.length, 5);
  assert.deepEqual(choices, [
    { to: 1, length: 4, extra: 0 },
    { to: 3, length: 6, extra: 2 },
  ]);
  const limited = E.compare(l, { ...E.start(l), fuel: 4 });
  assert.equal(limited.choices[1].reason, '此后航程不足');
});
test('所有推荐的最优下一步和合法点击都与求解器一致', () => {
  for (const l of stories) {
    const route = E.solve(l);
    for (const state of E.plan(l, route).slice(0, -1)) {
      const { choices, layers } = E.compare(l, state);
      assert.equal(layers.length, route.length - state.steps + 1);
      const best = choices.find((x) => x.to === route[state.steps]);
      assert.equal(best.extra, 0);
      for (const x of choices) if (x.length) assert.equal(E.why(l, state, x.to), '');
    }
  }
});
