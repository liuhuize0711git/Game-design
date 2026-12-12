(() => {
  'use strict';
  const E = SkyEngine,
    stories = SkyStories,
    { icon, tile, stars } = Art;
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const board = $('#board'),
    modal = $('#modal'),
    dialog = $('dialog'),
    ship = $('#ship');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const two = (n) => String(n).padStart(2, '0');
  const nameOf = (id) => E.names[id];
  const positions = {};
  const today = () => {
    const d = new Date();
    return [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join('-');
  };
  let guest = false;
  let level,
    route = [],
    states,
    optimal,
    phase = 'plan',
    frame = 0,
    leg = 0,
    stamp = 0;
  let size, notice, suggestion, editing, draft, returnTrip;
  const savedKey = 'sky-post-v1';
  let memoryOnly = false;
  function readSave() {
    try {
      const d = JSON.parse(localStorage.getItem(savedKey));
      if (d && d.results && typeof d.results === 'object' && !Array.isArray(d.results)) return d;
    } catch {
      memoryOnly = true;
    }
    return { results: {} };
  }
  const save = readSave();
  function write() {
    try {
      localStorage.setItem(savedKey, JSON.stringify(save));
    } catch {
      memoryOnly = true;
    }
  }
  const sound = (on) => {
    Chime.set(on);
    $('#audio').innerHTML = icon(on ? 'sound' : 'mute');
    $('#audio').setAttribute('aria-pressed', on);
    $('#audio').title = on ? '关闭音效' : '开启音效';
  };
  function setup() {
    $$('[data-icon]').forEach((el) => {
      el.innerHTML = icon(el.dataset.icon);
    });
    $$('button[aria-label]').forEach((el) => (el.title = el.getAttribute('aria-label')));
    sound(!save.mute);
    $('#audio').onclick = () => {
      save.mute = !save.mute;
      sound(!save.mute);
      write();
      Chime.play('mark');
    };
    for (let i = 0; i < 36; i++) {
      const s = document.createElement('i');
      s.style.cssText =
        'left:' +
        ((i * 47 + 3) % 100) +
        '%;top:' +
        ((i * 13 + 7) % 88) +
        '%;animation-delay:-' +
        i * 0.37 +
        's;scale:' +
        (i % 3 ? 0.69 : 1);
      $('#weather').append(s);
    }
    for (let i = 0; i < 2; i++) {
      const b = document.createElement('div');
      b.className = 'flock';
      b.style.cssText = 'top:' + (i * 38 + 27) + '%;animation-delay:-' + (i ? 34 : 9) + 's';
      b.innerHTML =
        '<svg viewBox="0 0 90 30" fill="currentColor"><path d="M2 10Q12 10 16 15Q21 7 32 7Q20 10 17 19Q11 12 2 10M39 3Q47 2 51 6Q56 1 62 1Q55 3 51 10Q47 5 39 3M63 22Q68 22 72 25Q76 20 81 20Q75 22 72 28Q68 24 63 22"/></svg>';
      $('#weather').append(b);
    }
    new ResizeObserver(resize).observe(board);
    $('#undo').onclick = undo;
    $('#reset').onclick = reset;
    $('#hint').onclick = hint;
    $('#go').onclick = launch;
    $('#help').onclick = guide;
    $('#atlas').onclick = atlas;
    $('#daily').onclick = dailyMenu;
    $('#studio').onclick = workshop;
    $('.close').onclick = close;
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) close();
    });
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      close();
    });
    document.addEventListener('keydown', keys);
    setupWorkshop();
    const code = location.hash.slice(1);
    if (code.startsWith('SP1-')) {
      try {
        load(custom(E.decode(code)));
        return;
      } catch {
        load(stories[0]);
        message('航图码无效，已打开初晴航线', true);
        return;
      }
    }
    load(stories.find((l) => l.id === save.story) || stories[0]);
  }
  function load(next, path = [], edit = false) {
    if (dialog.open) close();
    phase = 'plan';
    editing = edit;
    level = next;
    const hour = new Date().getHours();
    const theme = next.id
      ? next.id >= 10
        ? 'night'
        : next.id >= 4 && next.id <= 6
          ? 'dusk'
          : 'day'
      : hour < 6 || hour >= 20
        ? 'night'
        : hour >= 17
          ? 'dusk'
          : 'day';
    $('#game').dataset.sky = theme;
    if (!edit) optimal = E.solve(level).length;
    route = path.slice();
    states = E.plan(level, route);
    if (next.id) {
      save.story = next.id;
      write();
    }
    $('#title').textContent = edit ? '航图工坊' : level.name;
    $('#number').textContent = edit ? '✎' : level.id ? two(level.id) : level.date ? '日' : '✦';
    $('#game').classList.toggle('editing', edit);
    $('#editor').hidden = !edit;
    $('#dock').hidden = edit;
    $('#atlas').disabled = edit;
    $('#daily').disabled = edit;
    $('#studio').disabled = edit;
    ship.hidden = edit;
    $('#islands').replaceChildren();
    for (const id of graph().nodes) {
      const b = document.createElement('button');
      b.className = 'isle';
      b.id = 'isle' + id;
      b.style.setProperty('--lag', -id * 0.72 + 's');
      b.innerHTML =
        '<span class="land"><i class="sprite" style="' +
        tile(id) +
        '"></i></span><span class="badge"></span><span class="name">' +
        nameOf(id) +
        '</span>';
      b.onclick = () => (edit ? changeIsland(id) : choose(id));
      $('#islands').append(b);
    }
    if (edit) drawLinks();
    else $('#links').replaceChildren();
    clearMessage();
    resize();
  }
  function graph() {
    return E.maps[level.map];
  }
  function current() {
    return phase === 'flight' ? states[leg] : states.at(-1);
  }
  function resize() {
    const w = board.clientWidth,
      h = board.clientHeight;
    const portrait = h > w;
    const many = level.map >= 2;
    size = Math.min(
      Math.max(w, h) * (many ? 0.125 : level.map ? 0.144 : 0.159),
      Math.min(w, h) * (many ? 0.268 : 0.336),
    );
    board.style.setProperty('--size', size + 'px');
    for (const id of graph().nodes) {
      const [a, b] = graph().points[id];
      const x = (w * (portrait ? b : a)) / 100,
        y = (h * (portrait ? a : b)) / 100;
      positions[id] = { x, y };
      const el = $('#isle' + id);
      el.style.left = x + 'px';
      el.style.top = y + 'px';
    }
    if (editing) positionLinks();
    paint();
  }
  // 二次贝塞尔曲线同时用于虚线和飞艇。反向走同一条曲线时复用控制点。
  function curve(a, b) {
    const p = positions[a],
      q = positions[b];
    const bend = 0.066;
    const dx = q.x - p.x,
      dy = q.y - p.y;
    const k = dx * dy < 0 ? -bend : bend;
    const cx = (p.x + q.x) / 2 - Math.abs(dy) * k,
      cy = (p.y + q.y) / 2 + Math.abs(dx) * bend;
    const point = (t) => ({
      x: (1 - t) ** 2 * p.x + 2 * (1 - t) * t * cx + t * t * q.x,
      y: (1 - t) ** 2 * p.y + 2 * (1 - t) * t * cy + t * t * q.y,
    });
    return { p, q, point, d: 'M' + p.x + ' ' + p.y + 'Q' + cx + ' ' + cy + ' ' + q.x + ' ' + q.y };
  }
  function lanes(s) {
    const width = Math.min(4.6, Math.max(2.6, size * 0.026));
    const out = [],
      tails = [];
    graph().slots.forEach(([a, b], i) => {
      const type = level.edges[i],
        dir = E.direction(type, s.steps);
      if (!dir && !editing) return;
      const { p, q, point, d } = curve(a, b);
      const planned = states
        .slice(1, s.steps + 1)
        .some((v, j) => (v.at === a && states[j].at === b) || (v.at === b && states[j].at === a));
      const lit =
        suggestion != null && ((s.at === a && b === suggestion) || (s.at === b && a === suggestion));
      const chosen = planned || lit;
      const line = 'd="' + d + '" fill="none" stroke-linecap="round" ';
      const dash = chosen ? '' : 'stroke-dasharray="' + width * 1.7 + ' ' + width * 2.42 + '"';
      if (!dir)
        out.push('<path ' + line + 'stroke="#14264766" stroke-width="2" stroke-dasharray="4 7"/>');
      else {
        const target = chosen ? tails : out;
        target.push(
          '<path ' +
            line +
            dash +
            ' stroke="' +
            (chosen ? '#904017' : '#20508388') +
            '" stroke-width="' +
            (width + (chosen ? 5 : 2)) +
            '"/>',
        );
        target.push(
          '<path ' +
            line +
            dash +
            ' stroke="' +
            (chosen ? '#ffbc24' : '#fffadd') +
            '" stroke-width="' +
            (width + (chosen ? 2 : 0)) +
            '"/>',
        );
        if (chosen)
          target.push(
            '<path ' + line + ' stroke="#fff8b6" stroke-dasharray="3 10" stroke-width="2.7"/>',
          );
      }
      if (dir > 1 && !editing) {
        const { x, y } = point(0.5),
          angle = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI + (dir === 3 ? 180 : 0);
        tails.push(
          '<g transform="translate(' +
            x +
            ' ' +
            y +
            ') rotate(' +
            angle +
            ') scale(' +
            Math.max(0.66, Math.min(1.12, size / 128)) +
            ')"><circle r="13" fill="' +
            (type >= '4' ? '#803bba' : '#174f87') +
            '" stroke="#fff0bc" stroke-width="1.8"/><path d="M-6 -5L-1 0L-6 5M1 -5L6 0L1 5" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></g>',
        );
      }
    });
    $('#lanes').innerHTML = out.join('') + tails.join('');
  }
  function paint() {
    const s = current(),
      sent = E.count(s.sent);
    const flying = phase === 'flight';
    lanes(s);
    for (const id of graph().nodes) {
      const b = $('#isle' + id),
        badge = b.querySelector('.badge'),
        bit = E.bit(id);
      const at = s.at === id && !editing,
        visited = s.sent & bit || s.used & bit;
      b.classList.toggle('at', at);
      b.classList.toggle('suggest', suggestion === id);
      b.disabled = flying;
      let style = '',
        html = '',
        label = '';
      if (visited) {
        style = 'good';
        html = icon('tick');
        label = '已完成';
      } else if (level.mail & bit) {
        html = '<i class="envelope"></i><i class="spark"></i>';
        label = '需要投递';
      } else if (level.cells & bit) {
        style = 'cell';
        html = icon('bolt') + '+2';
        label = '补给加二';
      } else if (id === E.PORT) {
        style = 'flag';
        html = icon('flag');
        label = '终点';
      }
      badge.className = 'badge ' + style;
      if (badge.dataset.html !== html) {
        badge.innerHTML = html;
        badge.dataset.html = html;
      }
      b.setAttribute('aria-label', [nameOf(id), label, at ? '当前位置' : ''].filter(Boolean).join('，'));
      b.title = b.getAttribute('aria-label');
    }
    if (editing) {
      evaluateDraft();
      return;
    }
    if (!flying) placeShip(s.at);
    $('#sent').innerHTML = sent + '<small> / ' + E.count(level.mail) + '</small>';
    $('#fuel').innerHTML = s.fuel + '<small> / ' + level.fuel + '</small>';
    $('#meter').innerHTML = Array.from(
      { length: Math.max(s.fuel, level.fuel) },
      (_, i) => '<i class="' + (i < s.fuel ? (i >= level.fuel ? 'bonus' : 'full') : '') + '"></i>',
    ).join('');
    $('#undo').disabled = $('#reset').disabled = flying || !route.length;
    $('#hint').disabled = flying || E.arrived(s);
    for (const id of ['atlas', 'daily', 'studio', 'help']) $('#' + id).disabled = flying;
    $('#go').innerHTML = flying ? icon('skip') + '跳过' : icon('plane') + '起飞';
    $('#go').classList.toggle('ready', !flying && E.arrived(s));
    if (!notice) promptLine();
  }
  function placeShip(at) {
    const p = positions[at];
    const cramped = p.y < size * 0.96;
    const side = cramped && board.clientHeight > board.clientWidth;
    const offset = side ? (p.x > size * 1.14 ? -0.74 : 0.74) : -0.05;
    ship.style.left = p.x + size * offset + 'px';
    ship.style.top = Math.max(p.y - size * (side ? 0.18 : at === 0 ? 0.69 : 0.58), size * 0.2) + 'px';
    ship.style.transform = '';
  }
  function promptLine() {
    const s = current(),
      left = E.count(level.mail & ~s.sent);
    let text;
    if (phase === 'flight') text = '飞行中 · ' + nameOf(s.at) + ' → ' + nameOf(route[leg] ?? s.at);
    else if (E.arrived(s)) text = '航线已就绪，点击「起飞」送出信件';
    else if (!s.fuel) text = '航程耗尽，撤销几步或查看提示';
    else if (!left) text = '所有信件都已安排，前往灯塔港';
    else if (!route.length && /[45]/.test(level.edges)) text = '紫色风道每步换向，送完信再去灯塔港';
    else if (!route.length && level.cells) text = '绿色补给首次经过时增加 2 格航程';
    else if (!route.length && /[23]/.test(level.edges)) text = '蓝色风道仅可顺箭头飞行，终点是灯塔港';
    else if (!route.length) text = '沿虚线点击小岛，途经所有信封后抵达灯塔港';
    else text = '从' + nameOf(s.at) + '出发，还有 ' + left + ' 封信待安排';
    $('#message').textContent = text;
    $('#message').className = '';
  }
  function clearMessage() {
    clearTimeout(notice);
    notice = 0;
    suggestion = null;
    $('#message').className = '';
  }
  function message(text, alert = false, ms = 3400) {
    clearTimeout(notice);
    $('#message').textContent = text;
    $('#message').className = alert ? 'alert' : '';
    if (alert) Chime.play('warn');
    notice = setTimeout(() => {
      clearMessage();
      paint();
    }, ms);
  }
  function updatePlan() {
    clearMessage();
    states = E.plan(level, route);
    paint();
  }
  function choose(id) {
    if (phase !== 'plan') return;
    const error = E.why(level, current(), id);
    if (error) {
      message(error, true);
      return;
    }
    route.push(id);
    updatePlan();
    Chime.play('mark', Chime.pitch[id] - 72);
  }
  function undo() {
    if (route.length) {
      route.pop();
      updatePlan();
      Chime.play('undo');
    }
  }
  function reset() {
    route = [];
    updatePlan();
    Chime.play('undo');
  }
  function hint() {
    if (E.arrived(current())) {
      promptLine();
      return;
    }
    const { undo, path } = E.hint(level, route);
    suggestion = undo ? null : path[0];
    message(
      undo
        ? '撤销 ' + undo + ' 步，再去' + nameOf(path[0])
        : '下一站：' + nameOf(path[0]) + ' · 最少还需 ' + path.length + ' 段',
      false,
      18000,
    );
    const compare = document.createElement('button');
    compare.id = 'compare';
    compare.textContent = '比较走法';
    compare.onclick = analysisPanel;
    $('#message').append(compare);
    paint();
    Chime.play('chime');
  }
  function analysisPanel() {
    const s = current(),
      { choices, layers } = E.compare(level, s),
      { undo } = E.hint(level, route);
    const rows = choices.map(({ to, reason, length, extra }) => {
      const result = reason || '还需 ' + length + ' 段 · ' + (extra ? '多走 ' + extra + ' 段' : '最短');
      return (
        '<button class="option ' +
        (extra === 0 ? 'optimal' : '') +
        '" data-to="' +
        to +
        '" ' +
        (reason ? 'disabled' : '') +
        '>' +
        '<i class="mini"><i class="sprite" style="' +
        tile(to) +
        '"></i></i>' +
        nameOf(to) +
        '<span>' +
        result +
        '</span></button>'
      );
    });
    const bars = layers.map(
      (n, i) =>
        '<span title="深度 ' +
        i +
        '，检查 ' +
        n +
        ' 个状态" style="height:' +
        (10 + (44 * n) / Math.max(...layers)) +
        'px">' +
        n +
        '</span>',
    );
    const actions = [['返回航图', close]];
    if (undo)
      actions.push([
        '撤销 ' + undo + ' 步',
        () => {
          close();
          route.splice(-undo);
          updatePlan();
          hint();
        },
        'primary',
      ]);
    const caption = undo
      ? '这条路线已无法完成投递。撤销 ' + undo + ' 步即可回到最近的可解位置。'
      : '点击可行选项，加入下一站。段数从当前位置算到终点。';
    panel(
      'ROUTE LAB',
      '从' + nameOf(s.at) + '出发',
      '<p>剩余航程 ' +
        s.fuel +
        ' 格 · 还有 ' +
        E.count(level.mail & ~s.sent) +
        ' 封信</p>' +
        '<div class="options">' +
        rows.join('') +
        '</div><p class="muted">' +
        caption +
        '</p>' +
        '<details><summary>求解器是怎样比较的？</summary><div class="bars">' +
        bars.join('') +
        '</div>' +
        '<p class="muted">广度优先搜索从当前状态出发，每层多走一段。柱形图从第 0 层开始，表示各层实际检查的不同状态数。' +
        (undo
          ? '所有可能的状态都已查完，没有到达终点。'
          : '首次到达终点就停止，因此最后一层只统计到找到答案为止。') +
        '同一座岛上，投递、补给或风向不同，也算不同状态。</p></details>',
      actions,
    );
    $$('.option:enabled').forEach(
      (b) =>
        (b.onclick = () => {
          close();
          choose(+b.dataset.to);
        }),
    );
  }
  function launch(replay = false) {
    if (phase === 'flight') {
      finish();
      return;
    }
    if (!E.arrived(current())) {
      message('请先规划到灯塔港的完整航线', true, 2600);
      return;
    }
    guest = replay === true;
    clearMessage();
    phase = 'flight';
    leg = 0;
    stamp = performance.now();
    paint();
    Chime.play('launch');
    frame = requestAnimationFrame(fly);
  }
  function fly(now) {
    const from = states[leg].at,
      to = route[leg];
    const { p, q, point } = curve(from, to);
    const duration = reduced.matches
      ? 170
      : Math.min(940, 490 + Math.hypot(p.x - q.x, p.y - q.y) * 0.95);
    const dt = Math.min(1, Math.max(0, (now - stamp) / duration)),
      u = dt * dt * (3 - 2 * dt);
    const { x, y } = point(u);
    const arc = Math.sin(u * Math.PI);
    ship.style.left = x + 'px';
    ship.style.top = Math.max(y - size * (0.51 + 0.27 * arc), size * 0.15) + 'px';
    ship.style.transform =
      'scaleX(' + (p.x > q.x ? -1 : 1) + ') rotate(' + arc * (q.y - p.y) * 0.05 + 'deg)';
    if (dt >= 1) {
      const v = states[++leg];
      const delivered = v.sent !== states[leg - 1].sent;
      if (delivered || to === E.PORT || v.used !== states[leg - 1].used) burst(q);
      if (leg === route.length) {
        finish();
        return;
      }
      Chime.play(delivered ? 'mail' : 'mark', leg % 6);
      paint();
      stamp = now + 100;
    }
    frame = requestAnimationFrame(fly);
  }
  function burst(point) {
    if (reduced.matches) return;
    for (let i = 0; i < 22; i++) {
      const e = document.createElement('i');
      e.style.left = point.x + 'px';
      e.style.top = point.y + 'px';
      e.style.background = ['#ffca29', '#fff5b2', '#ff6b46', '#95fff6'][i % 4];
      $('#effects').append(e);
      const a = i * 2.4,
        r = (0.7 + Math.random() * 0.42) * size;
      const x = Math.cos(a) * r,
        y = Math.sin(a) * r;
      const anim = e.animate(
        [
          { transform: 'scale(0)' },
          { opacity: 1, offset: 0.35 },
          { transform: 'translate(' + x + 'px,' + (y + size * 0.28) + 'px) rotate(325deg)', opacity: 0 },
        ],
        { duration: 850, easing: 'ease-out' },
      );
      anim.onfinish = () => e.remove();
    }
  }
  function finish() {
    cancelAnimationFrame(frame);
    phase = 'plan';
    leg = route.length;
    paint();
    Chime.play('land');
    if (guest) {
      guest = false;
      panel('AIR MAIL', '回放结束', '<p>这次回放不会记入你的成绩。</p>', [
        ['返回工坊', workshop],
        ['自己挑战', () => load(level), 'primary'],
      ]);
      route = [];
      updatePlan();
      return;
    }
    const n = E.stars(route.length - optimal),
      key = keyOf(level);
    if (!best(level) || route.length < best(level).length) save.results[key] = route.slice();
    write();
    receipt(n);
  }
  function keys(e) {
    if (dialog.open || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'SELECT') return;
    if (
      e.code === 'Space' &&
      !editing &&
      (!e.target.closest('button:focus-visible') || e.target.closest('.isle,#go'))
    ) {
      e.preventDefault();
      if (!e.repeat) launch();
      return;
    }
    if (phase === 'flight') return;
    if (e.key === '?') {
      guide();
      return;
    }
    if (editing) {
      if (e.key === 'Escape') leaveStudio();
      return;
    }
    const mapping = { z: undo, r: reset, h: hint, Backspace: undo };
    const action = mapping[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (typeof action === 'function') {
      e.preventDefault();
      action();
      return;
    }
    if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const id = graph().nodes.find((id) => $('#isle' + id) === document.activeElement) ?? current().at;
    const p = positions[id],
      index = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].indexOf(e.key);
    const angle = (index * Math.PI) / 2;
    let best = Infinity,
      next;
    for (const i of graph().nodes) {
      const dx = positions[i].x - p.x,
        dy = positions[i].y - p.y;
      const projection = dx * Math.cos(angle) + dy * Math.sin(angle);
      if (projection < 1) continue;
      const score = (dx * dx + dy * dy) / projection;
      if (score < best) {
        best = score;
        next = i;
      }
    }
    if (next != null) $('#isle' + next).focus();
  }

  // 航线册与回信
  const keyOf = (l) => (l.id ? 'story' + l.id : l.date ? 'day' + l.date : E.encode(l));
  function best(l) {
    const path = save.results[keyOf(l)];
    if (!Array.isArray(path) || path.length > 30) return null;
    try {
      return E.arrived(E.plan(l, path).at(-1)) ? path : null;
    } catch {
      return null;
    }
  }
  function rating(l) {
    const r = best(l);
    return r ? E.stars(r.length - E.solve(l).length) : 0;
  }
  function close() {
    Chime.stop();
    dialog.close();
  }
  function panel(kicker, title, body, actions = []) {
    Chime.stop();
    const group = document.createElement('div');
    group.className = 'actions';
    modal.innerHTML =
      '<div class="kicker">✦ &nbsp; ' +
      kicker +
      ' &nbsp; ✦</div><h2 id="heading">' +
      title +
      '</h2>' +
      body;
    for (const [text, fn, kind = 'secondary'] of actions) {
      const b = document.createElement('button');
      b.className = kind;
      b.innerHTML = text;
      b.onclick = fn;
      group.append(b);
    }
    if (actions.length) modal.append(group);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    $('.close').focus({ preventScroll: true });
  }
  function guide() {
    Chime.play('open');
    const rules = [
      [icon('plane'), '从云端邮局出发，点击虚线相连的小岛排好航线。可以重复经过同一座岛。'],
      ['<i class="envelope"></i>', '途经所有信封，再选择插旗的灯塔港。点击「起飞」，飞艇将按计划送信。'],
      [icon('bolt'), '每段用 1 格航程。绿色 +2 仅首次到达时补给，可超过初始值。耗尽后可以撤销。'],
      [
        '<span style="color:#225c94">➜</span>',
        '蓝箭头只能顺向飞。紫箭头每走一段就反向，无论你是否经过它。',
      ],
      [
        icon('star'),
        '最短路线获得三星，多走一段得二星，其余为一星。提示不扣星，点提示旁的「比较走法」可推演分支。',
      ],
    ];
    const editRules = [
      [icon('map'), '选择群岛和初始航程，在地图上直接修改谜题。'],
      ['<i class="envelope"></i>', '点击普通小岛，依次切换收件、补给和普通三种状态。起点与终点固定。'],
      ['➜', '点击航段中间的按钮，依次切换双向、单向正反、紫色交替正反、关闭。'],
      [icon('copy'), '有解后即可试飞。打开「航图码」分享题码，或在工坊首页载入其他人的航图码。'],
    ];
    panel(
      'FIELD GUIDE',
      editing ? '绘制航图' : '飞行指南',
      '<div class="rules">' +
        (editing ? editRules : rules)
          .map(([symbol, line]) => '<div><b>' + symbol + '</b><span>' + line + '</span></div>')
          .join('') +
        '</div><p class="muted">' +
        (editing
          ? '退出后可从工坊继续编辑，草稿保存在本机。'
          : '方向键选岛 · 回车确认 · Z 撤销 · R 重置 · H 提示 · 空格起飞或跳过<br>点击顶部航线名打开航线册，铅笔图标进入工坊。') +
        '</p>',
      [['知道了', close, 'primary']],
    );
  }
  function atlas() {
    Chime.play('open');
    const medals = stories.map(rating);
    const grid = stories
      .map(
        (l, i) =>
          '<button data-story="' +
          i +
          '" class="' +
          (level.id === l.id ? 'selected' : '') +
          '"><em>' +
          two(l.id) +
          '</em>' +
          l.name +
          stars(medals[i]) +
          '</button>',
      )
      .join('');
    panel(
      'FLIGHT LOG',
      '航线册',
      '<p>已送达 ' +
        medals.filter(Boolean).length +
        ' / 12 &nbsp; · &nbsp; 获得 ' +
        medals.reduce((a, b) => a + b, 0) +
        ' / 36 星</p><div class="grid">' +
        grid +
        '</div><p class="muted">' +
        (memoryOnly
          ? '浏览器不允许保存，记录仅本次有效。'
          : '自由选关 · 点击已通关的航线，可重读回信和回放最佳路线。') +
        '</p>',
      [
        ['航图工坊', workshop],
        ['每日航线', dailyMenu],
      ],
    );
    $$('[data-story]').forEach(
      (b) =>
        (b.onclick = () => {
          const chosen = stories[+b.dataset.story];
          if (best(chosen)) archive(chosen);
          else if (chosen === level) close();
          else load(chosen);
        }),
    );
  }
  const letter = (l) =>
    '<div class="letter"><b>' +
    l.title +
    '</b><p>' +
    l.letter +
    '</p><small>—— ' +
    l.author +
    '</small></div>';
  function archive(l) {
    panel(
      'POSTCARD  /  ' + two(l.id),
      l.name,
      stars(rating(l)) +
        letter(l) +
        '<p>最佳航程 ' +
        best(l).length +
        ' 段 · 三星目标 ' +
        E.solve(l).length +
        ' 段</p>',
      [
        ['航线册', atlas],
        [
          '回放',
          () => {
            load(l, best(l));
            launch();
          },
        ],
        ['重新挑战', () => load(l), 'primary'],
      ],
    );
  }
  function dailyMenu() {
    Chime.play('open');
    const date = today(),
      l = { ...E.daily(date), date, name: '每日航线' };
    const preview = graphMail(l)
      .map((i) => '<span class="mini"><i class="sprite" style="' + tile(i) + '"></i></span>')
      .join('');
    panel(
      'DAILY POST',
      date.replaceAll('-', ' · '),
      '<div class="banner">' +
        preview +
        '</div><p>' +
        graphMail(l).map(nameOf).join(' · ') +
        '</p>' +
        (best(l)
          ? stars(rating(l)) + '<p>今日最佳 ' + best(l).length + ' 段</p>'
          : '<p>今天有 4 封限程急件。<br>备好 ' + l.fuel + ' 格航程，从云端邮局起飞吧。</p>') +
        '<p class="muted">按本地日期更新，每个人在同一天收到相同的航图。</p>',
      [
        ['分享题码', () => share(l, dailyMenu)],
        [
          level.date === date ? '继续挑战' : '开始挑战',
          () => (level.date === date ? close() : load(l)),
          'primary',
        ],
      ],
    );
  }
  const graphMail = (l) => E.maps[l.map].nodes.filter((i) => l.mail & E.bit(i));
  function receipt(n) {
    const l = level;
    const details =
      '<p>送达 ' +
      E.count(l.mail) +
      ' 封信 &nbsp; · &nbsp; 飞行 ' +
      route.length +
      ' 段 &nbsp; · &nbsp; 最短 ' +
      optimal +
      ' 段</p>';
    const content = l.id
      ? letter(l)
      : '<div class="letter"><b>' +
        (l.date ? '今日邮戳 · ' + l.date : '特别航班 · 手绘群岛') +
        '</b><p>' +
        [0, ...route].map(nameOf).join(' → ') +
        '</p></div>';
    const final = l.id === 12 && stories.every(best);
    const next =
      l.id && l.id < 12
        ? ['下一航线 ' + icon('next'), () => load(stories[l.id]), 'primary']
        : l.custom
          ? ['返回工坊', () => openStudio(l), 'primary']
          : ['航线册', atlas, 'primary'];
    panel(
      l.date ? 'DAILY POST' : 'DELIVERED',
      final ? '全线送达' : '投递成功',
      stars(n) +
        details +
        content +
        (memoryOnly ? '<p class="muted">本次记录仅保留在当前页面</p>' : '') +
        '<button id="souvenir" class="link">' +
        icon('download') +
        '保存有声明信片</button><p class="small">PNG 含航图与路线。用工坊打开原图，可试听和回放。</p>',
      [['再飞一次', () => load(l)], next],
    );
    $('#souvenir').onclick = postcard;
    musicBox(route, $('#souvenir'));
  }

  // 工坊保存独立的草稿，试飞复用同一状态机。
  function fields(l) {
    const { map, mail, cells, fuel, edges } = l;
    return { map, mail, cells, fuel, edges };
  }
  const custom = (l) => ({ ...fields(l), name: '自制航线', custom: true });
  function musicBox(path, before) {
    const wrap = document.createElement('div');
    wrap.className = 'music';
    const notes = [0, ...path]
      .map((id, i) => '<i style="height:' + (Chime.pitch[id] - 53) + 'px;--when:' + i * 0.43 + 's"></i>')
      .join('');
    wrap.innerHTML =
      '<span class="roll" aria-hidden="true">' +
      notes +
      '</span><button class="link">♪ 试听航线</button>';
    before.before(wrap);
    const button = wrap.querySelector('button');
    const done = () => {
      wrap.classList.remove('playing');
      button.textContent = '♪ 试听航线';
    };
    button.onclick = () => {
      if (wrap.classList.contains('playing')) {
        Chime.stop();
        done();
        return;
      }
      try {
        Chime.listen(path, done);
        button.textContent = '停止播放';
        wrap.classList.add('playing');
      } catch {
        button.textContent = '无法播放';
      }
    };
  }
  async function readCard(event) {
    const input = event.target,
      file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 8 * 1024 * 1024) throw Error('明信片大小不能超过 8 MB');
      const card = SkyCard.open(new Uint8Array(await file.arrayBuffer()));
      if (!input.isConnected || !dialog.open) return;
      const l = custom(card.level);
      panel(
        'AIR MAIL',
        '收到一张明信片',
        '<p>送达 ' +
          E.count(l.mail) +
          ' 封信 · 用了 ' +
          card.path.length +
          ' 段航程</p><p>想亲自试试这条航线吗？</p>',
        [
          [
            '回放来信',
            () => {
              load(l, card.path);
              launch(true);
            },
          ],
          ['挑战同一题', () => load(l), 'primary'],
        ],
      );
      musicBox(card.path, $('#modal .actions'));
    } catch (err) {
      if (input.isConnected) $('#error').textContent = err.message;
      input.value = '';
    }
  }
  function workshop() {
    Chime.play('open');
    panel(
      'MAP STUDIO',
      '航图工坊',
      '<p>调整收件岛、补给与风道，设计自己的航线。<br>工坊会实时验证能否抵达终点。</p><p><button id="editMap" class="link">' +
        icon('edit') +
        '用当前航图创作</button><button id="openCard" class="link">打开明信片</button><input id="cardFile" type="file" accept="image/png" hidden></p>' +
        '<textarea maxlength="100" rows="2" id="code" placeholder="在这里粘贴 SP1- 开头的航图码" aria-label="航图码" spellcheck="false"></textarea><p id="error" role="alert"></p>',
      [
        [
          '载入航图码',
          () => {
            try {
              const l = E.decode($('#code').value);
              load(custom(l));
            } catch (e) {
              $('#error').textContent = e.message;
            }
          },
        ],
        [
          save.draft ? '继续编辑' : '创建航图',
          () => {
            const data = save.draft;
            if (
              data &&
              E.maps[data.map] &&
              typeof data.edges === 'string' &&
              data.edges.length === E.maps[data.map].slots.length &&
              /^[0-5]+$/.test(data.edges) &&
              Number.isInteger(data.fuel) &&
              data.fuel >= 1 &&
              data.fuel <= 15
            )
              openStudio(data);
            else openStudio(E.chart(1, '157', '6', 6));
          },
          'primary',
        ],
      ],
    );
    $('#openCard').onclick = () => $('#cardFile').click();
    $('#cardFile').onchange = readCard;
    $('#editMap').onclick = () => openStudio(level);
  }
  function openStudio(l) {
    if (!editing && !level.custom) returnTrip = { level, route: route.slice() };
    draft = fields(l);
    $('#layout').value = draft.map;
    $('#capacity').value = draft.fuel;
    load(draft, [], true);
    rememberDraft();
  }
  function rememberDraft() {
    save.draft = fields(draft);
    write();
  }
  function leaveStudio() {
    if (returnTrip) load(returnTrip.level, returnTrip.route);
    else load(stories[save.story - 1] || stories[0]);
  }
  function setupWorkshop() {
    $('#layout').innerHTML = E.maps
      .map(
        (g, i) =>
          '<option value="' + i + '">' + ['晴湾', '花谷', '群星', '王城', '远洋'][i] + '</option>',
      )
      .join('');
    $('#layout').onchange = (e) => {
      const map = +e.target.value;
      const allowed = E.mask(E.maps[map].nodes);
      openStudio({
        ...draft,
        map,
        edges: E.full(map),
        mail: draft.mail & allowed,
        cells: draft.cells & allowed,
      });
    };
    $('#capacity').innerHTML = Array.from(
      { length: 15 },
      (_, i) => '<option>' + (i + 1) + '</option>',
    ).join('');
    $('#capacity').onchange = (e) => {
      draft.fuel = +e.target.value;
      editChanged();
    };
    $('#test').onclick = () => {
      load(custom(draft));
      Chime.play('launch');
    };
    $('#back').onclick = leaveStudio;
    $('#share').onclick = () => share(draft, close);
  }
  function changeIsland(id) {
    if (id === E.START || id === E.PORT) {
      message('邮局和灯塔港的位置固定', true);
      return;
    }
    const b = E.bit(id);
    if (draft.mail & b) {
      draft.mail ^= b;
      draft.cells |= b;
    } else if (draft.cells & b) draft.cells ^= b;
    else draft.mail |= b;
    editChanged();
  }
  function editChanged() {
    states = E.plan(draft, []);
    clearMessage();
    rememberDraft();
    paint();
    Chime.play('mark');
  }
  function drawLinks() {
    $('#links').replaceChildren();
    graph().slots.forEach(([a, b], i) => {
      const el = document.createElement('button');
      el.onclick = () => {
        const old = draft.edges;
        draft.edges = old.slice(0, i) + ((+old[i] + 1) % 6) + old.slice(i + 1);
        positionLinks();
        editChanged();
      };
      $('#links').append(el);
    });
  }
  function positionLinks() {
    $$('#links button').forEach((el, i) => {
      const [a, b] = graph().slots[i];
      const type = +draft.edges[i];
      const { p, q, point } = curve(a, b),
        pos = point(0.5);
      const turn = Math.atan2(q.y - p.y, q.x - p.x) + (type > 1 && type % 2 ? Math.PI : 0);
      el.className = type > 3 ? 'tide' : !type ? 'off' : '';
      el.innerHTML =
        '<span style="rotate:' +
        turn +
        'rad">' +
        (type === 0 ? '＋' : type === 1 ? '↔' : '➜') +
        '</span>';
      el.style.left = pos.x + 'px';
      el.style.top = pos.y + 'px';
      el.title =
        nameOf(a) +
        ' · ' +
        nameOf(b) +
        '：' +
        ['关闭', '双向', '正向', '反向', '交替正向', '交替反向'][type];
      el.setAttribute('aria-label', el.title);
    });
  }
  function evaluateDraft() {
    const solution = draft.mail ? E.solve(draft) : null;
    if (!notice) {
      $('#message').textContent = solution
        ? '最短 ' + solution.length + ' 段 · 点击岛屿改用途，点击航段改风向'
        : !draft.mail
          ? '至少设置一座收件岛'
          : '暂无解 · 尝试增加航程、补给或调整风向';
      $('#message').className = solution ? '' : 'alert';
    }
    $('#test').disabled = $('#share').disabled = !solution;
  }
  function share(l, back) {
    const code = E.encode(l);
    panel(
      'AIR MAIL',
      '分享航图',
      '<p>复制航图码，好友在工坊粘贴即可挑战。</p>' +
        '<textarea rows="2" id="code" readonly aria-label="航图码">' +
        code +
        '</textarea><p class="muted" id="feedback">题码包含岛屿、航程与风向，不含你的路线和存档。</p>',
      [
        ['返回', back],
        [
          '复制航图码',
          async () => {
            $('#code').focus();
            $('#code').select();
            try {
              if (navigator.clipboard) await navigator.clipboard.writeText(code);
              else if (!document.execCommand('copy')) throw Error();
              if ($('#feedback')) $('#feedback').textContent = '航图码已复制';
            } catch {
              if ($('#feedback')) $('#feedback').textContent = '已选中航图码，请长按或按 Ctrl+C 复制';
            }
          },
          'primary',
        ],
      ],
    );
  }

  // 同一张航图在明信片上按固定横幅构图，直接复用图集和玩家自己的飞行记录。
  async function postcard() {
    const l = level,
      path = route.slice(),
      score = E.stars(path.length - optimal),
      button = $('#souvenir');
    const obtain = async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    };
    const bg = (selector) =>
      getComputedStyle($(selector)).backgroundImage.match(/url\(["']?([^"')]+)/)[1];
    try {
      const [sky, tiles] = await Promise.all([obtain(bg('.sky')), obtain(bg('.sprite'))]);
      const canvas = document.createElement('canvas');
      canvas.width = 1440;
      canvas.height = 960;
      const c = canvas.getContext('2d');
      c.fillStyle = '#fff1cc';
      c.fillRect(0, 0, 1440, 960);
      c.drawImage(sky, 36, 36, 1368, 684);
      c.fillStyle = '#12396b66';
      c.fillRect(36, 36, 1368, 684);
      const g = E.maps[l.map],
        xy = (i) => [48 + g.points[i][0] * 13.4, 66 + g.points[i][1] * 6.1];
      c.beginPath();
      for (const i of [0, ...path]) c.lineTo(...xy(i));
      c.lineJoin = 'round';
      c.strokeStyle = '#b26723';
      c.lineWidth = 12;
      c.stroke();
      c.strokeStyle = '#ffd65a';
      c.lineWidth = 8;
      c.stroke();
      c.setLineDash([4, 11]);
      c.strokeStyle = '#fffce7';
      c.lineWidth = 4;
      c.stroke();
      c.setLineDash([]);
      const draw = (text, x, y, font = 28, color = '#142f53', align = 'left') => {
        c.fillStyle = color;
        c.textAlign = align;
        c.font = 'bold ' + font + 'px sans-serif';
        c.fillText(text, x, y);
      };
      for (const i of g.nodes) {
        const [x, y] = xy(i),
          t = l.map > 1 ? 138 : 164;
        c.drawImage(tiles, (i % 3) * 418, Math.floor(i / 3) * 418, 418, 414, x - t / 2, y - t / 2, t, t);
        draw(nameOf(i), x, y + t / 2 + 16, 22, '#fffce3', 'center');
      }
      draw('云海邮局   /   SKY POST', 69, 95, 30, '#fff4c3');
      draw('★'.repeat(score), 1367, 98, 44, '#ffdc7b', 'right');
      draw(l.name + '   ·   ' + (l.date || today()), 64, 792, 38);
      draw(
        E.count(l.mail) + ' 封信   /   ' + path.length + ' 段航程',
        1370,
        792,
        29,
        '#ae512f',
        'right',
      );
      draw(
        l.letter
          ? l.letter.split(/[。！？]/)[0] + '。'
          : '把这张原图放进云海邮局的航图工坊，听一听群岛的声音。',
        64,
        859,
        24,
      );
      draw('寄自云海群岛    ✦    AIR MAIL', 64, 913, 20, '#a15630');
      draw('航图码   ' + E.encode(l), 1370, 913, 19, '#a15630', 'right');
      const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!png) throw Error('无法编码明信片');
      const a = document.createElement('a');
      a.download = '云海邮局-' + l.name + '.png';
      a.href = URL.createObjectURL(SkyCard.stamp(png, l, path));
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      button.textContent = '无法导出，请使用单文件离线版';
    }
  }
  setup();
})();
