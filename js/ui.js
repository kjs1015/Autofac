'use strict';
// ── 화면 조작 · 입력 · 패널 ───────────────────────────────
const UI = {
  tool: 'hand',      // 'hand' | 'del' | 건물 종류
  dir: 0,
  cat: 'logi',
  sel: null,
  hover: null,
};
const cam = { x: 36.5 * TS, y: 36.5 * TS, z: 1 };
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ── 토스트 ───────────────────────────────────────────────
let lastToast = '', lastToastAt = 0;
function toast(msg, kind) {
  const now = performance.now();
  if (msg === lastToast && now - lastToastAt < 1200) return;
  lastToast = msg; lastToastAt = now;
  const el = document.createElement('div');
  el.className = 'toast ' + (kind || '');
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), 2200);
  setTimeout(() => el.remove(), 2700);
}

// ── 좌표 변환 ────────────────────────────────────────────
function screenToTile(cv, sx, sy) {
  const r = cv.getBoundingClientRect();
  const wx = (sx - r.left - r.width / 2) / cam.z + cam.x;
  const wy = (sy - r.top - r.height / 2) / cam.z + cam.y;
  return { x: Math.floor(wx / TS), y: Math.floor(wy / TS), wx, wy };
}
function clampCam(cv) {
  const r = cv.getBoundingClientRect();
  const minZ = Math.max(0.3, Math.min(r.width, r.height) / (G.W * TS) * 0.9);
  cam.z = Math.max(minZ, Math.min(2.4, cam.z));
  cam.x = Math.max(0, Math.min(G.W * TS, cam.x));
  cam.y = Math.max(0, Math.min(G.H * TS, cam.y));
}

// ── 입력 ─────────────────────────────────────────────────
function setupInput(cv) {
  const ptrs = new Map();
  let gesture = null;   // {kind:'pan'|'stroke'|'pinch'|'tap', ...}

  const isLine = t => BUILD[t] && BUILD[t].line;

  function orientOrPlace(x, y, d) {
    const b = at(x, y);
    if (b && b.t === UI.tool) {
      if (b.dir !== d && b.t !== 'cable') { b.dir = d; G.dirty = true; }
      return;
    }
    if (b) return;
    const err = build(UI.tool, x, y, d);
    if (err) toast(err, 'bad'); else refreshAffordable();
  }

  function strokeTo(nx, ny) {
    const g = gesture;
    while (g.lx !== nx || g.ly !== ny) {
      const dx = nx - g.lx, dy = ny - g.ly;
      const d = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3);
      if (UI.tool === 'del') {
        g.lx += DIRS[d][0]; g.ly += DIRS[d][1];
        removeAt(g.lx, g.ly, true);
        continue;
      }
      orientOrPlace(g.lx, g.ly, d);
      g.lx += DIRS[d][0]; g.ly += DIRS[d][1];
      orientOrPlace(g.lx, g.ly, d);
      UI.dir = d; updateRotBtn();
    }
  }

  function removeAt(x, y, quiet) {
    const b = demolish(x, y);
    if (b) {
      if (UI.sel === b) closeInspect();
      refreshAffordable();
    } else if (!quiet && at(x, y) && at(x, y).t === 'hub') toast('본부는 철거할 수 없어요', 'bad');
  }

  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const t = screenToTile(cv, mx, my);
      gesture = { kind: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), z0: cam.z, wx: t.wx, wy: t.wy };
      return;
    }
    if (ptrs.size > 2) return;
    const t = screenToTile(cv, e.clientX, e.clientY);
    gesture = { kind: 'tap', sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, tx: t.x, ty: t.y, lx: t.x, ly: t.y,
                mouseBtn: e.pointerType === 'mouse' ? e.button : 0 };
  });

  cv.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') {
      const t = screenToTile(cv, e.clientX, e.clientY);
      UI.hover = inMap(t.x, t.y) ? { x: t.x, y: t.y } : null;
    }
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesture) return;

    if (gesture.kind === 'pinch' && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      cam.z = gesture.z0 * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, gesture.d0);
      clampCam(cv);
      const r = cv.getBoundingClientRect();
      cam.x = gesture.wx - (mx - r.left - r.width / 2) / cam.z;
      cam.y = gesture.wy - (my - r.top - r.height / 2) / cam.z;
      clampCam(cv);
      return;
    }

    const moved = Math.hypot(e.clientX - gesture.sx, e.clientY - gesture.sy);
    if (gesture.kind === 'tap' && moved > 10) {
      const painting = (isLine(UI.tool) || UI.tool === 'del') && gesture.mouseBtn !== 2 && gesture.mouseBtn !== 1;
      gesture.kind = painting ? 'stroke' : 'pan';
      if (painting && UI.tool === 'del') removeAt(gesture.tx, gesture.ty, true);
    }
    if (gesture.kind === 'pan') {
      cam.x = gesture.cx - (e.clientX - gesture.sx) / cam.z;
      cam.y = gesture.cy - (e.clientY - gesture.sy) / cam.z;
      clampCam(cv);
    } else if (gesture.kind === 'stroke') {
      const t = screenToTile(cv, e.clientX, e.clientY);
      if (inMap(t.x, t.y)) strokeTo(t.x, t.y);
    }
  });

  const end = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (gesture && gesture.kind === 'tap' && e.type === 'pointerup') onTap(gesture.tx, gesture.ty);
    if (gesture && gesture.kind === 'stroke' && UI.tool !== 'del' && gesture.lx === gesture.tx && gesture.ly === gesture.ty) onTap(gesture.tx, gesture.ty);
    if (gesture && gesture.kind === 'pinch') { gesture = ptrs.size ? { kind: 'none' } : null; return; }
    if (!ptrs.size) gesture = null;
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') UI.hover = null; });
  cv.addEventListener('contextmenu', e => e.preventDefault());

  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const before = screenToTile(cv, e.clientX, e.clientY);
    cam.z *= Math.exp(-e.deltaY * 0.0015);
    clampCam(cv);
    const r = cv.getBoundingClientRect();
    cam.x = before.wx - (e.clientX - r.left - r.width / 2) / cam.z;
    cam.y = before.wy - (e.clientY - r.top - r.height / 2) / cam.z;
    clampCam(cv);
  }, { passive: false });

  function onTap(x, y) {
    if (!inMap(x, y)) return;
    const b = at(x, y);
    if (UI.tool === 'del') { removeAt(x, y, false); return; }
    if (UI.tool !== 'hand' && BUILD[UI.tool]) {
      if (b) { openInspect(b); return; }
      const err = build(UI.tool, x, y, UI.dir);
      if (err) toast(err, 'bad'); else refreshAffordable();
      return;
    }
    if (b) { openInspect(b); return; }
    closeInspect();
    if (manualMine(x, y)) refreshAffordable();
  }

  window.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'r' || e.key === 'R') rotate();
    if (e.key === 'Escape') { setTool('hand'); closeInspect(); closeSheet(); }
    if (e.key === 'x' || e.key === 'Delete') setTool('del');
  });
}

// ── 툴바 ─────────────────────────────────────────────────
function setTool(t) {
  UI.tool = t;
  document.querySelectorAll('[data-tool]').forEach(el => el.classList.toggle('on', el.dataset.tool === t));
  document.querySelectorAll('.bbtn').forEach(el => el.classList.toggle('on', el.dataset.b === t));
  const hint = $('#hint');
  if (t === 'hand') hint.textContent = '끌어서 이동 · 두 손가락으로 확대 · 건물을 누르면 정보 · 광맥을 누르면 손으로 채굴';
  else if (t === 'del') hint.textContent = '누르거나 끌어서 철거합니다. 재료는 모두 돌려받아요.';
  else if (BUILD[t]) hint.textContent = BUILD[t].line
    ? `${BUILD[t].n}: 끌어서 길게 놓기 · 누르면 ${ARROWS[UI.dir]} 방향으로 하나`
    : `${BUILD[t].n}: 누른 칸에 ${ARROWS[UI.dir]} 방향으로 설치 · 끌면 화면 이동`;
}

function rotate() {
  if (UI.sel && UI.sel.t !== 'hub' && (UI.tool === 'hand' || !BUILD[UI.tool])) {
    UI.sel.dir = (UI.sel.dir + 1) & 3; G.dirty = true; renderInspect(); return;
  }
  UI.dir = (UI.dir + 1) & 3;
  updateRotBtn();
  setTool(UI.tool);
}
function updateRotBtn() { $('#rotArrow').textContent = ARROWS[UI.dir]; }

function buildToolbar() {
  const cats = $('#cats');
  cats.innerHTML = CATS.map(c => `<button class="cat" data-cat="${c.id}">${c.n}</button>`).join('');
  cats.addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (b) { UI.cat = b.dataset.cat; renderBuildList(); }
  });
  $('#tools').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'btnRot') rotate();
    else if (b.dataset.tool) setTool(b.dataset.tool);
  });
  $('#buildList').addEventListener('click', e => {
    const b = e.target.closest('.bbtn');
    if (!b) return;
    if (!G.unlocked.has(b.dataset.b)) { toast('목표를 달성하면 열려요', 'bad'); return; }
    setTool(UI.tool === b.dataset.b ? 'hand' : b.dataset.b);
  });
  renderBuildList();
}

function renderBuildList() {
  document.querySelectorAll('.cat').forEach(el => el.classList.toggle('on', el.dataset.cat === UI.cat));
  const list = $('#buildList');
  list.innerHTML = '';
  for (const [k, def] of Object.entries(BUILD)) {
    if (def.cat !== UI.cat) continue;
    const locked = !G.unlocked.has(k);
    const btn = document.createElement('button');
    btn.className = 'bbtn' + (locked ? ' locked' : '') + (UI.tool === k ? ' on' : '');
    btn.dataset.b = k;
    btn.innerHTML = `<canvas></canvas><span class="bn">${esc(def.n)}</span>
      <span class="bc">${locked ? '잠김' : Object.entries(def.cost).map(([i, n]) => `<i data-i="${i}" data-n="${n}">${esc(ITEMS[i].n)} ${n}</i>`).join('')}</span>`;
    list.appendChild(btn);
    drawIcon(btn.querySelector('canvas'), k);
  }
  refreshAffordable();
}

function refreshAffordable() {
  document.querySelectorAll('.bc i').forEach(el => {
    el.classList.toggle('short', (G.stock[el.dataset.i] || 0) < +el.dataset.n);
  });
}

// ── 목표 카드 ────────────────────────────────────────────
function renderGoal() {
  const g = GOALS[G.gi], el = $('#goalCard');
  if (!g) {
    el.innerHTML = `<span class="gk">모든 목표 완료</span><span class="gt">자유롭게 공장을 키워 보세요</span>`;
    return;
  }
  const p = goalProgress();
  const html = `<span class="gk">목표 ${G.gi + 1} / ${GOALS.length}</span><span class="gt">${esc(g.t)}</span>` +
    p.map(e => `<span class="gp"><span class="gl">${esc(ITEMS[e.k].n)}</span><span class="bar"><b style="width:${(e.have / e.n * 100).toFixed(1)}%"></b></span><span class="gn">${e.have}/${e.n}</span></span>`).join('');
  if (el._h !== html) { el._h = html; el.innerHTML = html; }
}

// ── 건물 정보 패널 ───────────────────────────────────────
const ST_TEXT = { work: '가동 중', idle: '재료를 기다리는 중', nopower: '동력 부족', nofuel: '석탄 필요', full: '출구가 막힘' };

function openInspect(b) {
  UI.sel = b;
  $('#inspect').hidden = false;
  renderInspect();
}
function closeInspect() { UI.sel = null; $('#inspect').hidden = true; $('#inspect')._h = ''; }

function chips(obj) {
  const e = Object.entries(obj).filter(([, n]) => n > 0);
  if (!e.length) return '<span class="none">비어 있음</span>';
  return e.map(([k, n]) => `<span class="chip"><canvas data-item="${k}"></canvas>${esc(ITEMS[k].n)} <b>${n}</b></span>`).join('');
}
function countList(arr) { const o = {}; arr.forEach(i => o[i] = (o[i] || 0) + 1); return o; }

function renderInspect() {
  const b = UI.sel;
  if (!b) return;
  if (b.t !== 'hub' && G.list.indexOf(b) < 0) { closeInspect(); return; }
  const def = BUILD[b.t];
  let h = `<header><h2>${esc(def.n)}</h2><button class="x" data-act="close" aria-label="닫기">✕</button></header><p class="desc">${esc(def.d)}</p>`;

  if (b.t === 'hub') {
    h += `<h3>창고</h3><div class="chips">${chips(G.stock)}</div>
      <h3>손으로 녹이기</h3><p class="desc">광석 2개로 주괴 1개를 만듭니다. 막혔을 때 쓰세요.</p>
      <div class="row"><button class="act" data-act="smelt-iron">철광석 2 → 철 주괴</button><button class="act" data-act="smelt-copper">구리광석 2 → 구리 주괴</button></div>`;
  } else {
    if (['drill', 'crusher', 'press', 'furnace', 'efurnace', 'assembler', 'steam', 'coalgen', 'dynamo'].includes(b.t)) {
      h += `<div class="status st-${b.st}"><i></i>${ST_TEXT[b.st] || ''}</div>`;
    }
    if (b.t === 'drill') h += `<p class="kv">광맥 <b>${ORE_NAME[G.ore[idx(b.x, b.y)]]}</b> → ${ITEMS[ORE_ITEM[G.ore[idx(b.x, b.y)]]].n}</p>`;
    const kn = kinNet(b);
    if (kn) {
      const pct = kn.cap ? Math.min(100, kn.load / kn.cap * 100) : 100;
      h += `<h3>회전력 네트워크</h3>
        <div class="meter ${kn.ok ? '' : 'bad'}"><b style="width:${pct}%"></b></div>
        <p class="kv">사용 <b>${kn.load}</b> / 생산 <b>${kn.cap}</b> · 연결 ${kn.m.length}칸 ${kn.ok ? '' : (kn.cap ? '<em>과부하! 동력원을 더 붙이세요</em>' : '<em>동력원이 없어요</em>')}</p>`;
    }
    const en = elecNet(b);
    if (en) {
      const pct = en.use ? Math.min(100, en.use ? en.gen / en.use * 100 : 100) : 100;
      h += `<h3>전력망</h3>
        <div class="meter elec ${en.ratio < 1 ? 'bad' : ''}"><b style="width:${pct}%"></b></div>
        <p class="kv">생산 <b>${en.gen}kW</b> / 소비 <b>${en.use}kW</b> · 효율 ${(en.ratio * 100).toFixed(0)}%</p>`;
    }
    if (b.t === 'waterwheel' && !b.water) h += `<p class="kv"><em>물에 닿아 있지 않아요</em></p>`;
    if (def.choose) {
      h += `<h3>레시피</h3><div class="recipes">` + RECIPES.asm.map((r, i) =>
        `<button class="rec ${i === b.rec ? 'on' : ''}" data-act="rec" data-i="${i}">
          <span class="ro"><canvas data-item="${Object.keys(r.out)[0]}" data-s="26"></canvas>${esc(ITEMS[Object.keys(r.out)[0]].n)}${r.out[Object.keys(r.out)[0]] > 1 ? ' ×' + r.out[Object.keys(r.out)[0]] : ''}</span>
          <span class="ri">${Object.entries(r.in).map(([k, n]) => `${esc(ITEMS[k].n)} ${n}`).join(' + ')} · ${r.t}초</span></button>`).join('') + `</div>`;
    } else if (def.recipes) {
      h += `<h3>만들 수 있는 것</h3><ul class="rl">` + RECIPES[def.recipes].map(r =>
        `<li>${Object.entries(r.in).map(([k, n]) => `${esc(ITEMS[k].n)} ${n}`).join(' + ')} → ${Object.entries(r.out).map(([k, n]) => `${esc(ITEMS[k].n)} ${n}`).join(', ')}</li>`).join('') + `</ul>`;
    }
    if (def.recipes || def.fuel) {
      h += `<h3>내부</h3><div class="chips">${chips(b.inv)}</div>`;
      if (def.fuel) h += `<p class="kv">석탄 <b>${b.fuel}</b>개 · 남은 연소 ${b.burn.toFixed(1)}초</p>`;
      if (b.out.length) h += `<div class="chips">출력 대기 ${chips(countList(b.out))}</div>`;
    }
    if (b.t === 'belt' || b.t === 'fastbelt' || b.t === 'splitter') {
      h += `<p class="kv">운반 중: ${b.item ? esc(ITEMS[b.item].n) : '없음'}</p>`;
    }
    h += `<div class="row">${b.t !== 'cable' && b.t !== 'splitter' && b.t !== 'windmill' && b.t !== 'waterwheel' && b.t !== 'gearbox' ? `<button class="act" data-act="rot">회전 ${ARROWS[b.dir]}</button>` : ''}
      <button class="act danger" data-act="del">철거</button></div>`;
  }
  const el = $('#inspect');
  if (el._h === h) return;
  el._h = h;
  el.innerHTML = h;
  el.querySelectorAll('canvas[data-item]').forEach(c => drawItemIcon(c, c.dataset.item, +(c.dataset.s || 18)));
}

function setupInspect() {
  $('#inspect').addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (!a || !UI.sel) return;
    const b = UI.sel;
    switch (a.dataset.act) {
      case 'close': closeInspect(); break;
      case 'rot': b.dir = (b.dir + 1) & 3; G.dirty = true; renderInspect(); break;
      case 'del': demolish(b.x, b.y); closeInspect(); refreshAffordable(); break;
      case 'rec': {
        const i = +a.dataset.i;
        if (i !== b.rec) {
          for (const k in b.inv) refund(k, b.inv[k]);
          if (b.cur) for (const k in b.cur.in) refund(k, b.cur.in[k]);
          b.inv = {}; b.cur = null; b.p = 0; b.rec = i;
        }
        renderInspect(); break;
      }
      case 'smelt-iron': if (!manualSmelt('iron_ore', 'iron_ingot')) toast('철광석이 2개 필요해요. 광맥을 눌러 캐세요.', 'bad'); renderInspect(); refreshAffordable(); break;
      case 'smelt-copper': if (!manualSmelt('copper_ore', 'copper_ingot')) toast('구리광석이 2개 필요해요. 광맥을 눌러 캐세요.', 'bad'); renderInspect(); refreshAffordable(); break;
    }
  });
}

// ── 시트 (창고 · 도움말 · 메뉴) ──────────────────────────
function openSheet(html) { $('#sheetBody').innerHTML = html; $('#sheet').hidden = false;
  $('#sheetBody').querySelectorAll('canvas[data-item]').forEach(c => drawItemIcon(c, c.dataset.item, 18)); }
function closeSheet() { $('#sheet').hidden = true; }

function stockSheet() {
  const rows = ITEM_ORDER.filter(k => G.stock[k] || G.delivered[k]).map(k =>
    `<tr><td><canvas data-item="${k}"></canvas>${esc(ITEMS[k].n)}</td><td>${G.stock[k] || 0}</td><td>${G.delivered[k] || 0}</td></tr>`).join('');
  openSheet(`<h2>창고</h2><p class="desc">건물을 지을 때 이 재료를 씁니다. 철거하면 재료를 모두 돌려받아요.</p>
    <table class="tbl"><thead><tr><th>아이템</th><th>보유</th><th>누적 납품</th></tr></thead><tbody>${rows || '<tr><td colspan="3">비어 있음</td></tr>'}</tbody></table>`);
}

function goalSheet() {
  const list = GOALS.map((g, i) => {
    const state = i < G.gi ? 'done' : i === G.gi ? 'now' : 'later';
    const unlock = g.unlock.length ? `<p class="un">해금: ${g.unlock.map(u => esc(BUILD[u].n)).join(', ')}</p>` : '';
    const need = Object.entries(g.need).map(([k, n]) => `${esc(ITEMS[k].n)} ${n}`).join(' · ');
    return `<li class="${state}"><span class="gi">${i + 1}</span><div><b>${esc(g.t)}</b><p>${esc(g.d)}</p><p class="need">납품: ${need}</p>${unlock}</div></li>`;
  }).join('');
  openSheet(`<h2>목표</h2><ol class="goals">${list}</ol>`);
}

function helpSheet() {
  openSheet(`<h2>공장 짓는 법</h2>
  <ol class="help">
    <li><b>회전력 만들기.</b> 강가에 <i>물레바퀴</i>를 놓으면 회전력 8이 생깁니다. <i>축</i>은 놓은 방향(가로·세로)으로만 힘을 전하고, <i>기어박스</i>는 네 방향으로 전합니다.</li>
    <li><b>캐기.</b> 광맥 위에 <i>회전 드릴</i>을 놓고 축으로 물레바퀴와 이어 주세요. 드릴은 화살표 쪽으로 광석을 내보냅니다.</li>
    <li><b>옮기기.</b> <i>컨베이어</i>를 끌어서 그리면 끈 방향대로 놓입니다. 컨베이어가 기계나 본부를 향하면 물건이 들어갑니다.</li>
    <li><b>녹이기.</b> <i>석탄 용광로</i>에 광석과 석탄을 함께 넣으면 주괴가 나옵니다. 한 컨베이어에 섞어 보내도 괜찮아요.</li>
    <li><b>납품.</b> 만든 물건을 본부로 보내면 창고에 쌓이고 목표가 올라갑니다. 목표를 달성하면 새 건물이 열립니다.</li>
    <li><b>과부하.</b> 기계가 쓰는 회전력이 생산량보다 많으면 네트워크 전체가 멈춥니다. 축이 붉게 변하면 동력원을 더 붙이거나 네트워크를 나누세요.</li>
    <li><b>전기.</b> <i>발전기</i>는 회전력 8로 전력 40kW를 만듭니다. <i>전선</i>으로 조립기와 전기로에 이어 주세요. 전력이 모자라면 느려집니다.</li>
  </ol>
  <p class="desc">조작: 한 손가락으로 끌어 이동, 두 손가락으로 확대. 키보드는 R 회전, X 철거, Esc 취소. 진행 상황은 이 기기에 자동 저장됩니다.</p>`);
}

function menuSheet() {
  openSheet(`<h2>메뉴</h2>
    <div class="menu">
      <button class="act" data-m="help">공장 짓는 법</button>
      <button class="act" data-m="save">지금 저장</button>
      <button class="act" data-m="center">본부로 이동</button>
      <button class="act danger" data-m="reset">새 게임 시작…</button>
    </div>
    <div class="confirm" id="resetConfirm" hidden>
      <p>지금까지 지은 공장이 모두 사라집니다. 정말 새로 시작할까요?</p>
      <div class="row"><button class="act danger" data-m="reset-yes">새로 시작</button><button class="act" data-m="reset-no">취소</button></div>
    </div>`);
}
