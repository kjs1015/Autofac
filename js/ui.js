'use strict';
// ── 화면 조작 · 입력 · 패널 ───────────────────────────────
const UI = {
  tool: 'hand',      // 'hand' | 'del' | 건물 종류
  dir: 0,
  cat: 'logi',
  sel: null,
  hover: null,
};
const cam = { x: 56.5 * TS, y: 56.5 * TS, z: 1 };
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
  const minZ = Math.max(0.22, Math.min(r.width, r.height) / (G.W * TS) * 0.9);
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
    if (BUILD[UI.tool].floor) {
      const err = build(UI.tool, x, y, d);
      if (err && err !== '이미 같은 바닥이에요') toast(err, 'bad'); else refreshAffordable();
      return;
    }
    const b = at(x, y);
    if (b && canReplace(UI.tool, b) && isBeltT(UI.tool) && isBeltT(b.t) && BUILD[UI.tool].speed > BUILD[b.t].speed) {   // 끌면서 더 빠른 컨베이어로 덮어 깔기
      const err = build(UI.tool, x, y, d);
      if (err) toast(err, 'bad'); else refreshAffordable();
      return;
    }
    if (b && b.t === UI.tool) {
      // 이번에 그린 칸이거나, 기존 컨베이어 위에서 시작한 편집일 때만 방향을 바꾼다.
      // 빈 곳에서 끌어 와 기존 줄에 닿으면 기존 줄은 그대로 두고 옆으로 합쳐진다.
      const g = gesture;
      const mine = !g || g.edit || (g.placed && g.placed.has(idx(x, y)));
      if (mine && b.dir !== d && b.t !== 'cable') { b.dir = d; G.dirty = true; }
      return;
    }
    if (b && !canStack(UI.tool, b)) return;
    const err = build(UI.tool, x, y, d);
    if (err) toast(err, 'bad');
    else { refreshAffordable(); if (gesture && gesture.placed) gesture.placed.add(idx(x, y)); }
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
      // 축을 끌다가 꺾으면 꺾인 칸을 기어박스로
      if (UI.tool === 'shaft' && g.lastDir != null && (g.lastDir & 1) !== (d & 1)) {
        const c0 = at(g.lx, g.ly);
        if (c0 && c0.t === 'shaft' && g.placed.has(idx(g.lx, g.ly))) {
          const err = build('gearbox', g.lx, g.ly, 0);
          if (err) toast(err, 'bad'); else refreshAffordable();
        }
      }
      // 기존 줄에 닿은 칸을 같은 방향으로 계속 지나가면 그 칸을 교차 컨베이어로 바꾼다
      const cur = at(g.lx, g.ly);
      if (isBeltT(UI.tool) && cur && isBeltT(cur.t)
          && !g.edit && !g.placed.has(idx(g.lx, g.ly)) && g.lastDir === d && (cur.dir & 1) !== (d & 1)) {
        const err = build('crossbelt', g.lx, g.ly, cur.dir);
        if (err) toast(err, 'bad'); else { g.placed.add(idx(g.lx, g.ly)); refreshAffordable(); }
      }
      if (!(cur && cur.t === 'crossbelt')) orientOrPlace(g.lx, g.ly, d);
      g.lx += DIRS[d][0]; g.ly += DIRS[d][1];
      const nxt = at(g.lx, g.ly);
      if (!(nxt && nxt.t === 'crossbelt')) orientOrPlace(g.lx, g.ly, d);
      g.lastDir = d;
      UI.dir = d; updateRotBtn();
    }
  }

  function removeAt(x, y, quiet) {
    const b = demolish(x, y);
    if (b) {
      if (UI.sel === b) closeInspect();
      refreshAffordable();
    } else if (removeFloor(x, y)) {
      refreshAffordable();
    } else if (!quiet && at(x, y) && at(x, y).t === 'hub') toast('본부는 철거할 수 없어요', 'bad');
  }

  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    UI.busy = true;
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const t = screenToTile(cv, mx, my);
      gesture = { kind: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), z0: cam.z, wx: t.wx, wy: t.wy };
      UI.rect = null; UI.ghost = null; UI.mrect = null; UI.moveOff = null;
      return;
    }
    if (ptrs.size > 2) return;
    const t = screenToTile(cv, e.clientX, e.clientY);
    const sb = at(t.x, t.y);
    beginUndo();
    gesture = { kind: 'tap', sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, tx: t.x, ty: t.y, lx: t.x, ly: t.y,
                mouseBtn: e.pointerType === 'mouse' ? e.button : 0,
                placed: new Set(), edit: !!(sb && sb.t === UI.tool),
                inSel: (UI.tool === 'move' || UI.tool === 'copy') && inMoveSel(t.x, t.y) };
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
      const btnOk = gesture.mouseBtn !== 2 && gesture.mouseBtn !== 1;
      if (!btnOk || UI.tool === 'hand') gesture.kind = 'pan';
      else if (UI.tool === 'dir') { gesture.kind = 'dirstroke'; gesture.changed = 0; }   // 긁은 방향으로 방향 바꾸기
      else if (UI.tool === 'move' || UI.tool === 'copy') {               // 네모로 고르기 · 고른 것 끌어 옮기기/복사
        if (gesture.inSel) { gesture.kind = 'mdrag'; UI.msel.list = UI.msel.list.filter(b => G.list.includes(b)); }
        else { gesture.kind = 'msel'; UI.msel = null; }
      }
      else if (UI.tool === 'del') gesture.kind = 'rect';                 // 네모로 구역 철거
      else if (isLine(UI.tool)) gesture.kind = 'stroke';
      else if (BUILD[UI.tool]) {                                          // 기계 여러 대 줄지어 놓기
        gesture.kind = 'row';
        gesture.axis = Math.abs(e.clientX - gesture.sx) >= Math.abs(e.clientY - gesture.sy) ? 0 : 1;
        gesture.errs = 0; gesture.err = '';
      } else gesture.kind = 'pan';
    }
    if (gesture.kind === 'pan') {
      cam.x = gesture.cx - (e.clientX - gesture.sx) / cam.z;
      cam.y = gesture.cy - (e.clientY - gesture.sy) / cam.z;
      clampCam(cv);
    } else if (gesture.kind === 'stroke') {
      const t = screenToTile(cv, e.clientX, e.clientY);
      if (!inMap(t.x, t.y)) return;
      if (BUILD[UI.tool].floor) { strokeTo(t.x, t.y); return; }   // 바닥은 바로 칠한다
      // 나머지 선 건물은 L자 미리보기를 보여 주고 손을 떼면 놓는다
      const g = gesture, dx = t.x - g.tx, dy = t.y - g.ty;
      if (g.axis0 == null || Math.max(Math.abs(dx), Math.abs(dy)) <= 1) g.axis0 = Math.abs(dx) >= Math.abs(dy) ? 0 : 1;
      g.ex = t.x; g.ey = t.y;
      g.cx2 = g.axis0 === 0 ? t.x : g.tx; g.cy2 = g.axis0 === 0 ? g.ty : t.y;
      UI.ghost = { tool: UI.tool, path: lPath(g.tx, g.ty, g.cx2, g.cy2, t.x, t.y) };
    } else if (gesture.kind === 'dirstroke') {
      const t = screenToTile(cv, e.clientX, e.clientY), g = gesture;
      if (!inMap(t.x, t.y)) return;
      while (g.lx !== t.x || g.ly !== t.y) {
        const dx = t.x - g.lx, dy = t.y - g.ly;
        const d = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3);
        if (setDirAt(g.lx, g.ly, d)) g.changed++;      // 지나온 칸과
        g.lx += DIRS[d][0]; g.ly += DIRS[d][1];
        if (setDirAt(g.lx, g.ly, d)) g.changed++;      // 새로 닿은 칸을 이번 방향으로
        g.lastDir = d;
      }
    } else if (gesture.kind === 'msel') {
      const t = screenToTile(cv, e.clientX, e.clientY);
      UI.mrect = { x0: gesture.tx, y0: gesture.ty, x1: Math.max(0, Math.min(G.W - 1, t.x)), y1: Math.max(0, Math.min(G.H - 1, t.y)) };
    } else if (gesture.kind === 'mdrag') {
      const t = screenToTile(cv, e.clientX, e.clientY);
      const dx = t.x - gesture.tx, dy = t.y - gesture.ty;
      if (!UI.moveOff || UI.moveOff.dx !== dx || UI.moveOff.dy !== dy) setMoveOff(dx, dy);
    } else if (gesture.kind === 'rect') {
      const t = screenToTile(cv, e.clientX, e.clientY);
      UI.rect = { x0: gesture.tx, y0: gesture.ty, x1: Math.max(0, Math.min(G.W - 1, t.x)), y1: Math.max(0, Math.min(G.H - 1, t.y)) };
    } else if (gesture.kind === 'row') {
      const t = screenToTile(cv, e.clientX, e.clientY);
      const g = gesture;
      const n = g.axis === 0 ? t.x - g.tx : t.y - g.ty, step = Math.sign(n);
      for (let k = 0; k <= Math.abs(n); k++) {
        const x = g.tx + (g.axis === 0 ? k * step : 0), y = g.ty + (g.axis === 1 ? k * step : 0);
        const key = idx(Math.max(0, Math.min(G.W - 1, x)), Math.max(0, Math.min(G.H - 1, y)));
        if (!inMap(x, y) || g.placed.has(key)) continue;
        g.placed.add(key);
        if (at(x, y) && at(x, y).t === UI.tool) continue;
        const err = build(UI.tool, x, y, UI.dir);
        if (err) { g.errs++; if (!g.err) g.err = err; } else g.built = (g.built || 0) + 1;
      }
      refreshAffordable();
    }
  });

  const end = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    UI.busy = ptrs.size > 0;
    if (gesture && gesture.kind === 'tap' && e.type === 'pointerup') onTap(gesture.tx, gesture.ty);
    if (gesture && gesture.kind === 'rect' && UI.rect) askRectDelete();
    if (gesture && gesture.kind === 'dirstroke' && gesture.changed) toast(`건물 ${gesture.changed}개의 방향을 바꿨어요`, 'good');
    if (gesture && gesture.kind === 'msel' && UI.mrect) {
      setMoveSel(moveSelect(UI.mrect).list); UI.mrect = null;
      if (UI.msel) toast(UI.tool === 'copy' ? `건물 ${UI.msel.list.length}개를 골랐어요 · 끌어서 복사 (${costText(copyCost(UI.msel.list))})` : `건물 ${UI.msel.list.length}개를 골랐어요 · 고른 곳을 끌어 옮기세요`, 'good');
    }
    if (gesture && gesture.kind === 'mdrag' && UI.moveOff) {
      const { dx, dy } = UI.moveOff; UI.moveOff = null;
      if ((dx || dy) && e.type === 'pointerup') {
        if (UI.tool === 'copy') {
          const r = copyBuildings(UI.msel.list, dx, dy, UI.mrot);
          if (!r.err) UI.mrot = 0;
          if (r.err) toast(`복사하지 못했어요: ${r.err}`, 'bad');
          else { setMoveSel(r.made); refreshAffordable(); toast(`건물 ${r.made.length}개를 복사했어요 · 이어서 끌면 또 복사`, 'good'); }
        } else {
          const err = moveBuildings(UI.msel.list, dx, dy);
          if (err) toast(`옮기지 못했어요: ${err}`, 'bad');
          else { setMoveSel(UI.msel.list); toast(`건물 ${UI.msel.list.length}개를 옮겼어요 · 되돌리기 가능`, 'good'); }
        }
      }
    }
    if (gesture && gesture.kind === 'row') {
      if (gesture.built) toast(`${BUILD[UI.tool].n} ${gesture.built}대를 놓았어요${gesture.errs ? ` · ${gesture.errs}칸은 못 놓음(${gesture.err})` : ''}`, gesture.errs ? '' : 'good');
      else if (gesture.err) toast(gesture.err, 'bad');
    }
    if (gesture && gesture.kind === 'stroke' && BUILD[UI.tool] && !BUILD[UI.tool].floor) {
      const g = gesture;
      UI.ghost = null;
      if (g.ex == null || (g.ex === g.tx && g.ey === g.ty)) onTap(g.tx, g.ty);
      else if (e.type === 'pointerup') { g.lx = g.tx; g.ly = g.ty; strokeTo(g.cx2, g.cy2); strokeTo(g.ex, g.ey); }
    } else if (gesture && gesture.kind === 'stroke' && UI.tool !== 'del' && gesture.lx === gesture.tx && gesture.ly === gesture.ty) onTap(gesture.tx, gesture.ty);
    if (gesture && gesture.kind === 'pinch') { gesture = ptrs.size ? { kind: 'none' } : null; endUndo(); updateUndoBtn(); return; }
    if (!ptrs.size) { gesture = null; endUndo(); updateUndoBtn(); }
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
    if (UI.wireFrom) {   // 전선 잇기 중: 다른 전신주를 누르면 걸고, 다른 곳을 누르면 끝낸다
      const from = UI.wireFrom;
      if (b && b.t === 'pole' && b !== from && G.list.includes(from)) {
        const r = toggleWire(from, b);
        toast(r === 'cut' ? '전선을 끊었어요' : r || '전선을 걸었어요', r && r !== 'cut' ? 'bad' : 'good');
        openInspect(from);
        return;
      }
      UI.wireFrom = null;
      if (b === from) { openInspect(from); return; }
    }
    if (UI.tool === 'del') { removeAt(x, y, false); return; }
    if (UI.tool === 'dir') {   // 누르면 오른쪽으로 한 번 돌리기
      if (b && setDirAt(x, y, (b.dir + 1) & 3)) toast(`${BUILD[b.t].n} 방향 ${ARROWS[b.dir]}`, 'good');
      return;
    }
    if (UI.tool === 'move' || UI.tool === 'copy') {   // 누르면 그 건물 하나를 고르고, 빈 곳을 누르면 선택 해제
      setMoveSel(b && b.t !== 'hub' ? [b] : []);
      return;
    }
    const ruin = ruinAt(x, y);
    if (ruin) { openInspect({ ruin, x: ruin.x, y: ruin.y }); return; }
    if (UI.tool !== 'hand' && BUILD[UI.tool]) {
      if (b && canStack(UI.tool, b)) {
        const err = build(UI.tool, x, y, UI.tool === 'shaft' ? UI.dir : (b.t === 'shaft' ? UI.dir : b.dir));
        if (err) toast(err, 'bad'); else { refreshAffordable(); toast(UI.tool === 'shaft' ? '컨베이어 아래에 축을 깔았어요' : '축 위에 컨베이어를 깔았어요', 'good'); }
        return;
      }
      if (b && canReplace(UI.tool, b)) {
        const err = build(UI.tool, x, y, isBeltT(b.t) || b.t === 'assembler' ? b.dir : UI.dir);
        if (err) toast(err, 'bad'); else { refreshAffordable(); toast(`${BUILD[b.t].n}를 ${BUILD[UI.tool].n}로 바꿨어요`, 'good'); }
        return;
      }
      if (b && !BUILD[UI.tool].floor) { openInspect(b); return; }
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
    if (e.key === 'm' || e.key === 'M') setTool('move');
    if (e.key === 'c' || e.key === 'C') setTool('copy');
    if (e.key === 'x' || e.key === 'Delete') setTool('del');
  });
}

// 시작 → 꺾는 점 → 끝을 잇는 L자 길. 각 칸은 [x, y, 나가는 방향]
function lPath(x0, y0, cx, cy, x1, y1) {
  const out = [];
  let x = x0, y = y0, last = UI.dir;
  const go = (tx, ty) => {
    while (x !== tx || y !== ty) {
      const d = x !== tx ? (tx > x ? 0 : 2) : (ty > y ? 1 : 3);
      out.push([x, y, d]); last = d;
      x += DIRS[d][0]; y += DIRS[d][1];
    }
  };
  go(cx, cy); go(x1, y1);
  out.push([x, y, last]);
  return out;
}

// ── 구역 철거 · 되돌리기 ─────────────────────────────────
function rectBuildings(r) {
  const x0 = Math.min(r.x0, r.x1), x1 = Math.max(r.x0, r.x1), y0 = Math.min(r.y0, r.y1), y1 = Math.max(r.y0, r.y1);
  const list = [], floors = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const b = at(x, y);
    if (b && b.t !== 'hub') list.push(b);
    else if (!b && G.floor[idx(x, y)]) floors.push([x, y]);
  }
  return { list, floors };
}
function askRectDelete() {
  const { list, floors } = rectBuildings(UI.rect);
  if (!list.length && !floors.length) { UI.rect = null; return; }
  $('#confirmText').textContent = list.length ? `건물 ${list.length}개를 철거할까요? 재료는 모두 돌려받아요` : `바닥 ${floors.length}칸을 걷어낼까요?`;
  $('#confirmBar').hidden = false;
}
function setupConfirm() {
  $('#confirmYes').addEventListener('click', () => {
    if (!UI.rect) { $('#confirmBar').hidden = true; return; }
    const { list, floors } = rectBuildings(UI.rect);
    beginUndo();
    for (const b of list) { if (UI.sel === b) closeInspect(); demolish(b.x, b.y); }
    if (!list.length) for (const [x, y] of floors) removeFloor(x, y);
    endUndo();
    UI.rect = null; $('#confirmBar').hidden = true;
    refreshAffordable(); updateUndoBtn();
    toast(list.length ? `건물 ${list.length}개를 철거했어요 · 되돌리기 가능` : '바닥을 걷어냈어요', 'good');
  });
  $('#confirmNo').addEventListener('click', () => { UI.rect = null; $('#confirmBar').hidden = true; });
  $('#btnUndo').addEventListener('click', () => {
    const err = undoLast();
    closeInspect(); if (UI.msel) setMoveSel(UI.msel.list);
    refreshAffordable(); updateUndoBtn();
    toast(err || '되돌렸어요', err && !canUndo() && err.startsWith('되돌릴') ? 'bad' : (err ? '' : 'good'));
  });
  updateUndoBtn();
}
// ── 통째로 옮기기 선택 ───────────────────────────────────
function setMoveSel(list) {
  if (!UI.msel || list !== UI.msel.list) UI.mrot = 0;
  list = list.filter(b => G.list.includes(b) && b.t !== 'hub');
  if (!list.length) { UI.msel = null; return; }
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (const b of list) { const s = b.w || 1; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + s - 1); y1 = Math.max(y1, b.y + s - 1); }
  UI.msel = { list, x0, y0, x1, y1 };
}
// 끌고 있는 동안 놓일 자리 미리보기 (UI.mrot: 복사할 때 돌릴 횟수)
function setMoveOff(dx, dy) {
  const list = UI.msel.list, r = UI.tool === 'copy' ? UI.mrot || 0 : 0;
  const moving = dx || dy || r;
  const tg = moving ? placeTargets(list, dx, dy, r) : null;
  const chk = moving ? (UI.tool === 'copy' ? copyCheck(list, dx, dy, r) : moveCheck(list, dx, dy, r)) : null;
  UI.moveOff = { dx, dy, r, tg, err: chk && chk.err, bad: new Set(chk ? chk.bad : []) };
}
function inMoveSel(x, y) {
  const m = UI.msel;
  return !!(m && x >= m.x0 && x <= m.x1 && y >= m.y0 && y <= m.y1);
}
function updateUndoBtn() { const b = $('#btnUndo'); if (b) b.classList.toggle('dim', !canUndo()); }

// ── 툴바 ─────────────────────────────────────────────────
function setTool(t) {
  if (t !== 'move' && t !== 'copy') { UI.msel = null; UI.mrect = null; UI.moveOff = null; }
  UI.tool = t;
  document.querySelectorAll('[data-tool]').forEach(el => el.classList.toggle('on', el.dataset.tool === t));
  document.querySelectorAll('.bbtn').forEach(el => el.classList.toggle('on', el.dataset.b === t));
  const hint = $('#hint');
  if (t === 'hand') hint.textContent = '끌어서 이동 · 두 손가락으로 확대 · 건물을 누르면 정보 · 광맥을 누르면 손으로 채굴';
  else if (t === 'dir') hint.textContent = '건물 위를 긁으면 긁은 방향으로 방향이 바뀌어요 (컨베이어·기계 출구) · 누르면 한 번 돌리기 · 되돌리기 가능';
  else if (t === 'copy') hint.textContent = '끌어서 네모로 고르기 · 고른 곳을 끌면 같은 설정으로 복사(재료 듦) · 회전 버튼으로 돌려서 복사 · 복사한 것을 또 끌면 계속 복사';
  else if (t === 'move') hint.textContent = '끌어서 네모로 고르기 · 고른 곳을 끌면 통째로 옮겨요(안의 물건·설정 그대로, 재료 안 듦) · 회전 버튼으로 고른 구역을 돌려요';
  else if (t === 'del') hint.textContent = '누르면 한 칸 철거 · 끌어서 네모를 그리면 구역 철거 · 재료는 모두 돌려받아요';
  else if (BUILD[t]) hint.textContent = BUILD[t].line
    ? `${BUILD[t].n}: 끌어서 길게 놓기 · 누르면 ${ARROWS[UI.dir]} 방향으로 하나 · 화면 이동은 두 손가락`
    : `${BUILD[t].n}: 누르면 ${ARROWS[UI.dir]} 방향으로 설치 · 끌면 줄지어 여러 대 · 화면 이동은 두 손가락`;
}

function rotate() {
  if (UI.msel && (UI.tool === 'move' || UI.tool === 'copy')) {   // 고른 구역 돌리기
    if (UI.tool === 'move') {
      beginUndo(); const err = moveBuildings(UI.msel.list, 0, 0, 1); endUndo(); updateUndoBtn();
      if (err) toast(`돌리지 못했어요: ${err}`, 'bad'); else { setMoveSel(UI.msel.list); toast('고른 구역을 오른쪽으로 90° 돌렸어요', 'good'); }
    } else {
      UI.mrot = ((UI.mrot || 0) + 1) & 3;
      toast(UI.mrot ? `복사할 때 ${UI.mrot * 90}° 돌려서 놓아요 · 끌어서 자리를 정하세요` : '돌리지 않고 복사해요', 'good');
    }
    return;
  }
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
    if (def.cat !== UI.cat || def.hidden || def.formed) continue;   // 숨긴 건물은 목록에 안 보임(이미 지은 건 그대로)
    const locked = !G.unlocked.has(k);
    const btn = document.createElement('button');
    btn.className = 'bbtn' + (locked ? ' locked' : '') + (UI.tool === k ? ' on' : '');
    btn.dataset.b = k;
    btn.innerHTML = `<canvas></canvas><span class="bn">${esc(def.n)}</span>
      <span class="bc">${locked ? '잠김' : Object.entries(def.cost).map(([i, n]) => `<i data-i="${i}" data-n="${n}">${esc(itemName(i))} ${n}</i>`).join('')}</span>`;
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

// ── 상단 상태 (시간·날씨·등급·의뢰) ─────────────────────
const WX_ICON = {
  clear: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="4.2"/><g stroke-width="1.8"><path d="M10 1.5v2.6M10 15.9v2.6M1.5 10h2.6M15.9 10h2.6M4 4l1.8 1.8M14.2 14.2 16 16M4 16l1.8-1.8M14.2 5.8 16 4"/></g></svg>',
  rain: '<svg viewBox="0 0 20 20"><path d="M5 11a4 4 0 0 1 .6-8 5 5 0 0 1 9.2 1.8A3.2 3.2 0 0 1 15 11z"/><g stroke-width="1.6"><path d="M6 13.5l-1 3M10 13.5l-1 3M14 13.5l-1 3"/></g></svg>',
  wind: '<svg viewBox="0 0 20 20" fill="none"><g stroke-width="1.8" stroke-linecap="round"><path d="M2 7h10a2.5 2.5 0 1 0-2.5-2.5"/><path d="M2 11h13a2.5 2.5 0 1 1-2.5 2.5"/><path d="M2 15h6"/></g></svg>',
  drought: '<svg viewBox="0 0 20 20"><circle cx="10" cy="8" r="4.6"/><path d="M2 16h16v1.6H2z"/><g stroke-width="1.4"><path d="M4 13l2-1.5M16 13l-2-1.5M10 13.2v1.2"/></g></svg>',
  night: '<svg viewBox="0 0 20 20"><path d="M13.5 2.5a7.5 7.5 0 1 0 4 12.4A6.5 6.5 0 0 1 13.5 2.5z"/></svg>',
};
function renderStatus() {
  const w = weather(), night = darkness() > 0.5;
  const icon = night && w.k === 'clear' ? WX_ICON.night : WX_ICON[w.k];
  const wxHtml = `<span class="ico wx-${w.k}">${icon}</span><span><b>${timeLabel()}</b> · ${esc(WEATHER[w.k].n)}</span>`;
  const el = $('#wxChip');
  if (el._h !== wxHtml) { el._h = wxHtml; el.innerHTML = wxHtml; }
  const v = valuePerMin(), gi = gradeIndex(v), g = GRADES[gi];
  const gh = `<span class="medal" style="background:${g.c}"></span><span>${g.n}</span>`;
  const ge = $('#gradeChip');
  if (ge._h !== gh) { ge._h = gh; ge.innerHTML = gh; }
  const R = research(), rb = $('#btnResearch');
  if (rb) rb.classList.toggle('busy', !!R.cur);
  const n = readyContracts();
  const badge = $('#reqBadge');
  badge.hidden = !n; badge.textContent = n;
}

function wxSheet() {
  const w = weather(), e = ex();
  const left = Math.max(0, w.until - (e.clock || 0));
  openSheet(`<h2>날씨와 시간</h2>
    <dl class="saveinfo">
      <dt>지금</dt><dd>${timeLabel()} · ${esc(WEATHER[w.k].n)}${esc(weatherHint(w.k))}</dd>
      <dt>다음 날씨</dt><dd>약 ${Math.ceil(left / 60)}분 뒤 ${esc(WEATHER[w.next].n)}${esc(weatherHint(w.next))}</dd>
    </dl>
    <p class="desc">게임 속 하루는 12분이에요. 밤에는 불 켜진 기계와 가로등 주변만 밝아요. 비가 오면 물레바퀴가 1.5배, 가뭄에는 절반, 강풍이 불면 풍차가 2배가 됩니다. 날씨가 바뀌면 회전력 과부하가 생길 수 있으니 여유를 두세요.</p>
    <div class="menu"><button class="act" data-m="toggle-night">${G.settings.noNight ? '밤 어둡게 켜기' : '밤 어둡게 끄기 (항상 밝게)'}</button></div>`, 'wx');
}

function contractCard(s, weekly) {
  if (!s || !s.item) {
    const wait = s && s.ready ? Math.max(0, s.ready - Date.now()) : 0;
    return `<li class="ct empty"><p>새 의뢰가 ${wait > 60000 ? `${Math.ceil(wait / 3600000)}시간 안에` : '곧'} 들어와요</p></li>`;
  }
  const have = G.stock[s.item] || 0, ok = have >= s.n && !s.done;
  const left = weekly ? '이번 주 일요일까지' : `${Math.max(1, Math.ceil((s.exp - Date.now()) / 3600000))}시간 남음`;
  return `<li class="ct ${weekly ? 'weekly' : ''} ${s.done ? 'done' : ''}">
    <div class="ch"><span class="tag">${weekly ? '주간 의뢰' : '의뢰'}</span><span class="left">${s.done ? '완료' : left}</span></div>
    <div class="cb">${itemChip(s.item, `${Math.min(have, s.n).toLocaleString()} / ${s.n.toLocaleString()}`)}</div>
    <div class="bar"><b style="width:${Math.min(100, have / s.n * 100).toFixed(1)}%"></b></div>
    <div class="cr">보상 ${itemChip('credit', s.reward.credit)}${Object.entries(s.reward.items || {}).map(([k, n]) => itemChip(k, n)).join('')}</div>
    ${s.done ? '' : `<button class="act ${ok ? 'go' : ''}" data-m="fulfil" data-id="${s.id}" ${ok ? '' : 'aria-disabled="true"'}>${ok ? '창고에서 납품하기' : '창고에 모이면 납품할 수 있어요'}</button>`}
  </li>`;
}
function contractSheet() {
  contractTick();
  const c = contracts();
  openSheet(`<h2>의뢰 게시판</h2>
    <p class="desc">창고에 모인 물건으로 의뢰를 채우면 크레딧과 재료를 받아요. 일일 의뢰는 3일 동안 유지되고, 완료하면 4시간 뒤 새 의뢰가 와요. 주간 의뢰는 매주 월요일에 바뀝니다. 크레딧은 꾸미기와 업그레이드에 써요.</p>
    <p class="kv">보유 크레딧 <b>${(G.stock.credit || 0).toLocaleString()}</b></p>
    <ul class="contracts">${contractCard(c.weekly, true)}${c.slots.map(s => contractCard(s, false)).join('')}</ul>`, 'contracts');
}

function achSheet() {
  const e = ex(), v = valuePerMin(), gi = gradeIndex(v), next = GRADES[gi + 1];
  const got = ACHIEVEMENTS.filter(a => e.ach && e.ach[a.id]).length;
  const grades = GRADES.slice(1).map((g, i) => `<li class="${i + 1 <= gi ? 'on' : ''} ${i + 1 <= (e.bestGrade || 0) ? 'best' : ''}"><span class="medal" style="background:${g.c}"></span>${g.n}<small>${g.min.toLocaleString()}</small></li>`).join('');
  const list = ACHIEVEMENTS.map(a => {
    const done = e.ach && e.ach[a.id];
    const hide = a.hidden && !done;
    return `<li class="${done ? 'done' : ''}"><b>${hide ? '???' : esc(a.n)}</b><p>${hide ? '숨은 업적' : esc(a.d)}</p><span class="rw">${done ? '달성' : `크레딧 ${a.r}`}</span></li>`;
  }).join('');
  openSheet(`<h2>공장 등급과 업적</h2>
    <p class="desc">등급은 최근 5분 동안 본부에 납품한 물건의 가치로 매겨요. 고급 부품일수록 가치가 큽니다.</p>
    <dl class="saveinfo"><dt>지금 생산 가치</dt><dd>분당 ${Math.round(v).toLocaleString()} · ${GRADES[gi].n}</dd>
      <dt>기념비</dt><dd>${monumentCount()}개 · 생산 가치 +${Math.round((monumentMul() - 1) * 100)}% (최대 ${MONUMENT_MAX}개)</dd>
      <dt>다음 등급</dt><dd>${next ? `${next.n} (분당 ${next.min.toLocaleString()})` : '최고 등급이에요'}</dd></dl>
    <ul class="grades">${grades}</ul>
    <h3 class="sh">업적 ${got} / ${ACHIEVEMENTS.length}</h3>
    <ul class="achs">${list}</ul>`, 'ach');
}

// ── 연구 화면 ────────────────────────────────────────────
function researchSheet() {
  const R = research();
  const goalName = id => { const g = GOALS.find(x => x.id === id); return g ? `목표 ${GOALS.indexOf(g) + 1} '${g.t}'` : id; };
  const rname = id => { const [track, lvl] = id.split('_'), r = RESEARCH.find(x => x.id === track); return `${r ? r.n : track} ${lvl}단계`; };
  let cur = '';
  if (R.cur || R.queue.length) {
    cur = `<div class="rnow">`;
    if (R.cur) cur += `<div class="rq"><b>${esc(rname(R.cur.id))} 연구 중</b><button class="x sm" data-m="rcancel" data-id="${R.cur.id}" aria-label="취소">✕</button></div>
      <div class="bar"><b style="width:${Math.min(100, R.cur.t / R.cur.need * 100).toFixed(1)}%"></b></div>
      <span class="kv">${Math.max(0, Math.ceil(R.cur.need - R.cur.t))}초 남음 (게임을 켜 둔 동안 진행돼요)</span>`;
    else cur += `<span class="kv">진행 중인 연구 없음 · 예약한 연구는 재료가 모이면 시작해요</span>`;
    if (R.queue.length) cur += `<ol class="rqueue">${R.queue.map((id, i) => {
      const [track, lvl] = id.split('_'), node = resNode(track, +lvl);
      const wait = i === 0 && !R.cur && !canAfford(node.cost) ? ' · 재료 기다리는 중' : '';
      return `<li><span>${esc(rname(id))}${wait}</span><button class="x sm" data-m="rcancel" data-id="${id}" aria-label="예약 취소">✕</button></li>`;
    }).join('')}</ol>`;
    cur += `</div>`;
  }
  const cards = RESEARCH.map(r => {
    const lvl = resLevel(r.id), s = researchState(r.id);
    const pips = Array.from({ length: r.levels }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
    let foot;
    if (!s.node) foot = '<span class="done">모두 완료</span>';
    else {
      const cost = Object.entries(s.node.cost).map(([k, n]) => itemChip(k, `${Math.min(G.stock[k] || 0, n)}/${n}`)).join('');
      const label = s.why === 'queue' ? `${s.node.lvl}단계 예약${canAfford(s.node.cost) ? '' : ' · 재료 모이면 시작'}`
        : s.why === 'full' ? `예약이 가득 찼어요 (${RES_QUEUE_MAX}개)` : `${s.node.lvl}단계 연구 · ${s.node.t / 60}분`;
      const btn = s.why === 'goal' ? `<span class="lock">${esc(goalName(s.node.req))} 달성 후</span>`
        : `<button class="act ${s.why ? '' : 'go'}" data-m="research" data-id="${r.id}" ${s.why === 'full' ? 'aria-disabled="true"' : ''}>${label}</button>`;
      foot = `<div class="chips">${cost}</div>${btn}`;
    }
    return `<li class="rc"><div class="rh"><b>${esc(r.n)}</b><span class="pips">${pips}</span></div>
      <p>${esc(r.d)} · 단계마다 +${Math.round(r.per * 100)}${r.id === 'drone' ? '대' : '%'}</p>${foot}</li>`;
  }).join('');
  lastResId = (R.cur ? R.cur.id : '') + '|' + R.queue.join(',');
  openSheet(`<h2>연구</h2><p class="desc">창고 재료를 들여 연구하면 같은 종류의 건물이 모두 강해져요. 한 번에 하나씩 진행되고, 최대 5개까지 예약할 수 있어요. 예약한 연구는 앞의 연구가 끝나고 재료가 모이면 자동으로 시작해요(재료는 시작할 때 빠져요).</p>${cur}<ul class="research">${cards}</ul>`, 'research');
}

let lastResId = null;
function updateResearchProgress() {
  const R = research(), id = (R.cur ? R.cur.id : '') + '|' + R.queue.join(',');
  if (id !== lastResId) { lastResId = id; const sc = $('#sheet .card').scrollTop; researchSheet(); $('#sheet .card').scrollTop = sc; return; }
  if (!R.cur) return;
  const bar = $('#sheetBody .rnow .bar b'), left = $('#sheetBody .rnow .kv');
  if (bar) bar.style.width = Math.min(100, R.cur.t / R.cur.need * 100).toFixed(1) + '%';
  if (left) left.textContent = `${Math.max(0, Math.ceil(R.cur.need - R.cur.t))}초 남음 (게임을 켜 둔 동안 진행돼요)`;
}

// ── 목표 카드 ────────────────────────────────────────────
function renderGoal() {
  const g = currentGoal(), el = $('#goalCard');
  let html;
  if (!g && megaActive()) {
    const st = megaStage(), p = megaProgress(), rates = megaRates(), m = mega();
    html = `<span class="gk">메가 프로젝트 · 공장 속도 +${Math.round((megaMul() - 1) * 100)}%</span><span class="gt">${esc(st.proj.n)} ${st.stage}${st.proj.stages ? '/' + st.proj.stages : ''}단계</span>` +
      p.map(e => `<span class="gp"><span class="gl">${esc(itemName(e.k))}</span><span class="bar"><b style="width:${(e.have / e.n * 100).toFixed(1)}%"></b></span><span class="gn">${e.have}/${e.n}</span></span>`).join('') +
      `<span class="grate">분당 ${rates.map(r => `<b class="${r.now >= r.need ? 'ok' : ''}">${esc(itemName(r.k))} ${Math.floor(r.now)}/${r.need}</b>`).join(' · ')} · 유지 ${Math.floor(m.hold || 0)}/${GOAL_HOLD}초</span>`;
  } else if (!g) {
    html = `<span class="gk">엔딩 달성</span><span class="gt">자유롭게 공장을 키워 보세요</span>`;
  } else {
    const p = goalProgress();
    const n = GOALS.indexOf(g) + 1;
    html = `<span class="gk">목표 ${n} / ${GOALS.length}</span><span class="gt">${esc(g.t)}</span>` +
      p.map(e => `<span class="gp"><span class="gl">${esc(itemName(e.k))}</span><span class="bar"><b style="width:${(e.have / e.n * 100).toFixed(1)}%"></b></span><span class="gn">${e.have}/${e.n}</span></span>`).join('');
    const rates = goalRate(g);
    if (rates.length) {
      const hold = Math.floor(goalHold());
      html += `<span class="grate">분당 ${rates.map(r => `<b class="${r.now >= r.need ? 'ok' : ''}">${esc(itemName(r.k))} ${Math.floor(r.now)}/${r.need}</b>`).join(' · ')} · 유지 ${hold}/${GOAL_HOLD}초</span>`;
    }
    let hint = G.settings.noHint ? '' : nextHint(g);
    if (!G.settings.noHint && p.every(e => e.have >= e.n) && rates.some(r => r.now < r.need)) hint = '누적은 다 찼어요. 라인을 늘려 분당 납품 속도를 목표까지 올리세요';
    if (hint) html += `<span class="gh">다음: ${esc(hint)}</span>`;
  }
  if (el._h !== html) { el._h = html; el.innerHTML = html; }
}

// ── 건물 정보 패널 ───────────────────────────────────────
const ST_TEXT = { work: '가동 중', idle: '재료를 기다리는 중', nopower: '동력 부족', nofuel: '석탄 필요', full: '출구가 막힘' };

function openInspect(b) {
  UI.sel = b;
  $('#inspect').hidden = false;
  $('#inspect')._h = '';
  renderInspect();
}
function closeInspect() { UI.wireFrom = null; UI.sel = null; $('#inspect').hidden = true; $('#inspect')._h = ''; }

function itemChip(k, n) {
  return `<span class="chip"><canvas data-item="${esc(k)}"></canvas>${esc(itemName(k))}${n !== undefined ? ` <b>${n}</b>` : ''}</span>`;
}
function chips(obj) {
  const e = Object.entries(obj).filter(([, n]) => n > 0);
  if (!e.length) return '<span class="none">비어 있음</span>';
  return e.map(([k, n]) => itemChip(k, n)).join('');
}
function countList(arr) { const o = {}; arr.forEach(i => o[i] = (o[i] || 0) + 1); return o; }
const recipeText = r => `${Object.entries(r.in).map(([k, n]) => `${esc(itemName(k))} ${n}`).join(' + ')} → ${Object.entries(r.out).map(([k, n]) => `${esc(itemName(k))} ${n}`).join(', ')}`;
const NO_ROTATE = new Set(['turbine', 'cable', 'splitter', 'windmill', 'waterwheel', 'gearbox', 'pipe', 'rail', 'pump', 'chaindrive', 'pole', 'oilpipe',
  'lamp', 'tree', 'flowerbed', 'flag']);
const HAS_STATUS = new Set(['drill', 'edrill', 'crusher', 'press', 'furnace', 'blastfurnace','efurnace', 'alloy', 'assembler', 'steam', 'coalgen', 'dynamo',
  'pump', 'mixer', 'station', 'lamp', 'droneport', 'pumpjack', 'refinery', 'launchpad', 'accu',
  'laser', 'resonator', 'charger', 'fusion', 'qasm', 'telepad', 'excavator', 'turbine', 'hubout', 'terminal']);

function renderInspect() {
  const b = UI.sel;
  if (!b) return;
  if (b.ruin) return renderRuin(b.ruin);
  if (b.t !== 'hub' && G.list.indexOf(b) < 0) { closeInspect(); return; }
  const def = BUILD[b.t];
  let h = `<header><h2>${esc(def.n)}</h2><button class="x" data-act="close" aria-label="닫기">✕</button></header><p class="desc">${esc(def.d)}</p>`;

  if (b.t === 'hub') {
    h += `<h3>창고</h3><div class="chips">${chips(G.stock)}</div>
      <h3>손으로 녹이기</h3><p class="desc">광석 2개로 주괴 1개를 만듭니다. 막혔을 때 쓰세요.</p>
      <div class="row"><button class="act" data-act="smelt-iron">철광석 2 → 철 주괴</button><button class="act" data-act="smelt-copper">구리광석 2 → 구리 주괴</button></div>`;
    if (canTravel()) h += travelButtons();
  } else {
    if (HAS_STATUS.has(b.t)) {
      let txt = ST_TEXT[b.st] || '';
      if (b.t === 'accu') txt = b.st === 'work' ? '충전 중' : b.st === 'full' ? '방전 중' : '대기';
      else if (b.t === 'fusion') txt = b.burn > 0 ? '핵융합 중' : (b.fuel ? '대기' : '에너지 셀 필요');
      else if (b.t === 'telepad') txt = b.st === 'nopower' ? (b.mode === 'send' && !telepadTarget(b) ? '받기 패드 없음' : '전기 부족') : (b.st === 'work' ? (b.mode === 'send' ? '보내는 중' : '내보내는 중') : '대기 중');
      else if (b.t === 'terminal' && b.mode !== 'out') txt = b.st === 'nopower' ? '전기 없음' : '납품 받는 중';
      else if (b.t === 'hubout' || b.t === 'terminal') txt = b.st === 'nopower' ? '전기 없음' :  !b.fi ? '꺼낼 물건을 고르세요' : b.st === 'work' ? '꺼내는 중' : b.st === 'full' ? '앞이 막혔거나 본부를 향함' : '창고에 남길 개수만 남음';
      else if (b.t === 'shifter') txt = b.st === 'work' ? '도는 중' : b.st === 'nopower' ? '멈춤' : '양쪽을 이어 주세요';
      else if (b.t === 'droneport') txt = b.st === 'work' ? '드론 비행 중' : b.st === 'nopower' ? (b.mode === 'send' && !droneTarget(b) ? '보낼 받기 기지가 없음' : '전기 없음 · 충전 못 함') : (b.mode === 'recv' ? (b.out.length ? '내보내는 중' : '비어 있음') : '대기 중');
      else if (b.st === 'nopower') txt = { station: '레일로 이어진 역이 없음', pump: '물에 닿지 않음', lamp: '전기 없음', mixer: '회전력이나 물 부족' }[b.t] || txt;
      if (b.t === 'station' && b.st === 'idle') txt = b.mode === 'load' ? '물건을 모으는 중' : '비어 있음';
      h += `<div class="status st-${b.st}"><i></i>${txt}</div>`;
    }
    if (b.t === 'drill' || b.t === 'edrill' || b.t === 'laser') {
      const o = G.ore[idx(b.x, b.y)];
      h += `<p class="kv">광맥 <b>${ORE_NAME[o]}</b> → ${esc(itemName(ORE_ITEM[o]))} · 분당 ${Math.round(BUILD[b.t].rate * 60)}개</p>`;
    }
    const kn = kinNet(b);
    if (kn) {
      const cap = kn.multi ? kn.gcap : kn.cap, use = kn.multi ? Math.round(kn.geff * 10) / 10 : kn.load;
      const pct = cap ? Math.min(100, use / cap * 100) : 100;
      const why = kn.conflict ? '<em>속도 충돌! 변속기 비율이 서로 맞지 않아요</em>' : kn.ok ? '' : (cap ? '<em>과부하! 동력원을 더 붙이세요</em>' : '<em>동력원이 없어요</em>');
      h += `<h3>회전력 네트워크</h3>
        <div class="meter ${kn.ok ? '' : 'bad'}"><b style="width:${pct}%"></b></div>
        <p class="kv">사용 <b>${use}</b> / 생산 <b>${cap}</b>${kn.multi ? ' (변속기로 이어진 전체, 빠른 쪽 부하는 속도만큼 곱함)' : ''} · 속도 <b>×${Math.round((kn.speed || 1) * 100) / 100}</b> (${Math.round(BASE_RPM * (kn.speed || 1))} RPM) ${why}</p>`;
    }
    if (b.t === 'shifter') {
      const a = G.kin[b.ka], c = G.kin[b.kb];
      h += `<h3>변속 비율</h3><div class="row tight">${[0.5, 1, 2, 4].map(r => `<button class="act ${(b.rt || 2) === r ? 'on' : ''}" data-act="ratio" data-id="${r}">${({ 0.5: '×½', 1: '×1', 2: '×2', 4: '×4' })[r]}</button>`).join('')}</div>
        <p class="kv">${a && c ? `들어오는 쪽 <b>${Math.round(BASE_RPM * (a.speed || 1))}</b> RPM → 나가는 쪽 <b>${Math.round(BASE_RPM * (c.speed || 1))}</b> RPM${a.ok ? '' : ' · <em>멈춤</em>'}` : '<em>화살표 뒤쪽과 앞쪽에 축이나 기계를 이어 주세요</em>'}</p>`;
    }
    if (b.t === 'accu') {
      const capKJ = BUILD.accu.bank * lvMul(b), en = elecNet(b);
      h += `<h3>저장량</h3><div class="meter elec"><b style="width:${Math.min(100, (b.chg || 0) / capKJ * 100)}%"></b></div>
        <p class="kv"><b>${Math.round(b.chg || 0)}</b> / ${capKJ}kJ · ${en && en.flow > 0.5 ? `충전 중 ${Math.round(en.flow)}kW` : en && en.flow < -0.5 ? `방전 중 ${Math.round(-en.flow)}kW` : '대기'}</p>`;
    }
    const en = elecNet(b);
    if (en) {
      const pct = en.use ? Math.min(100, en.gen / en.use * 100) : 100;
      h += `<h3>전력망</h3>
        <div class="meter elec ${en.ratio < 1 ? 'bad' : ''}"><b style="width:${pct}%"></b></div>
        <p class="kv">생산 <b>${en.gen}kW</b> / 소비 <b>${en.use}kW</b> · 효율 ${(en.ratio * 100).toFixed(0)}%</p>`;
    }
    const fn = fluidNet(b);
    if (fn) {
      const pct = fn.use ? Math.min(100, fn.sup / fn.use * 100) : (fn.sup ? 100 : 0);
      h += `<h3>물 공급</h3>
        <div class="meter water ${fn.use && fn.ratio < 1 ? 'bad' : ''}"><b style="width:${pct}%"></b></div>
        <p class="kv">펌프 <b>${fn.sup}</b> / 사용 <b>${fn.use}</b> (초당)${(b.t === 'steam' || b.t === 'coalgen') ? ` · 출력 +${Math.round(50 * waterRatio(b))}%` : ''}</p>`;
    }
    if ((b.t === 'waterwheel' || b.t === 'pump') && !b.water) h += `<p class="kv"><em>물에 닿아 있지 않아요</em></p>`;
    if (b.t === 'waterwheel' || b.t === 'windmill') h += `<p class="kv">지금 회전력 <b>${capOf(b)}</b> · 날씨 ${esc(WEATHER[weather().k].n)}</p>`;
    const on = oilNet(b);
    if (on) {
      const pct = on.use ? Math.min(100, on.sup / on.use * 100) : (on.sup ? 100 : 0);
      h += `<h3>원유</h3>
        <div class="meter oil ${on.use && on.ratio < 1 ? 'bad' : ''}"><b style="width:${pct}%"></b></div>
        <p class="kv">펌프 <b>${on.sup}</b> / 정제소 사용 <b>${on.use}</b> (초당)</p>`;
    }
    if (b.t === 'launchpad') {
      h += `<h3>로켓 조립</h3><div class="chips">${Object.keys(ROCKET).map(k => itemChip(k, `${Math.min(b.inv[k] || 0, ROCKET[k])}/${ROCKET[k]}`)).join('')}</div>
        <p class="kv">발사 ${ex().stats.launches || 0}회 · 성공할 때마다 크레딧 1000</p>
        <div class="row tight">${b.launch ? '<button class="act" disabled>발사 중…</button>' : `<button class="act ${rocketReady(b) ? 'go' : ''}" data-act="launch" ${rocketReady(b) ? '' : 'aria-disabled="true"'}>${rocketReady(b) ? '발사' : '재료를 다 넣으면 발사할 수 있어요'}</button>`}</div>`;
      if (canTravel()) h += travelButtons();
    }
    if (isBeltT(b.t) && b.item && b.p >= 1) {
      const nb = at(b.x + DIRS[b.dir][0], b.y + DIRS[b.dir][1]);
      if (nb && !LOGI_T.has(nb.t) && handlesItems(nb) && !usesItem(nb, b.item)) h += `<p class="kv"><em>앞의 ${esc(BUILD[nb.t].n)}이(가) ${esc(itemName(b.item))}을(를) 받지 않아서 막혔어요. 이 칸을 철거하거나 선별기로 나눠 주세요.</em></p>`;
    }
    if (b.sh != null) h += `<p class="kv">아래에 <b>${b.sh ? '세로' : '가로'}</b> 축이 지나가요. 철거하면 축도 함께 철거돼요.</p>`;
    if (b.t === 'manifold') {
      const g = b.mg;
      const side = { wl: '왼쪽', wr: '오른쪽', we: '줄 끝' };
      const rows = [];
      for (const [key, d] of [['wl', (b.dir + 3) & 3], ['wr', (b.dir + 1) & 3]]) {
        const nb = at(b.x + DIRS[d][0], b.y + DIRS[d][1]);
        if (nb && nb.t !== 'manifold') rows.push([key, BUILD[nb.t].n]);
      }
      const last = g && g.tiles[g.tiles.length - 1] === b;
      const front = at(b.x + DIRS[b.dir][0], b.y + DIRS[b.dir][1]);
      if (last && front && front.t !== 'manifold') rows.push(['we', BUILD[front.t].n]);
      h += `<h3>이 칸의 출구 비율</h3>` + (rows.length ? rows.map(([k, n]) => `<div class="ratio"><span>${side[k]} · ${esc(n)}</span>
          <button class="act" data-act="mw" data-k="${k}" data-v="-1" aria-label="줄이기">−</button><b>${mw(b[k])}</b><button class="act" data-act="mw" data-k="${k}" data-v="1" aria-label="늘리기">+</button></div>`).join('')
        : '<p class="kv">옆에 닿은 기계나 컨베이어가 없어요</p>');
      if (g) h += `<p class="kv">이 줄 전체 출구 <b>${g.outs.length}</b>개 · 비율 ${g.outs.map(o => o.w).join(' : ') || '없음'}</p>
        <p class="kv">물건은 줄 맨 앞(화살표 반대쪽)으로 넣어 주세요. 0이면 그 출구로 보내지 않아요.</p>`;
    }
    if (b.t === 'chaindrive') {
      const tgt = chainTarget(b);
      const near = G.list.filter(o => o.t === 'chaindrive' && o !== b && dist2(o, b) <= CHAIN_RANGE).sort((p, q) => dist2(p, b) - dist2(q, b));
      const linkedBy = (CHAIN_LINKS.get(b) || []).length;
      h += `<h3>체인 연결 (${CHAIN_RANGE}칸 안)</h3><p class="kv">${tgt ? `${Math.round(dist2(tgt, b))}칸 떨어진 체인 드라이브와 이어짐` : '이어진 곳 없음'} · 전체 연결 ${linkedBy}개</p>` +
        (near.length ? `<div class="targets">${near.slice(0, 8).map(o => `<button class="act ${tgt === o ? 'on' : ''}" data-act="chain" data-id="${o.x},${o.y}">${Math.round(dist2(o, b))}칸 떨어진 것</button>`).join('')}${tgt ? '<button class="act" data-act="chain" data-id="">연결 끊기</button>' : ''}</div>`
          : `<p class="kv"><em>근처에 다른 체인 드라이브가 없어요</em></p>`);
    }
    if (b.t === 'ubelt') {
      h += `<h3>${b.ro === 'out' ? '출구' : '입구'}</h3><p class="kv">${b.ro === 'out'
        ? (G.list.some(o => o.t === 'ubelt' && o.pair === b) ? '입구와 이어져 있어요' : '<em>뒤쪽 6칸 안에 같은 방향 입구가 없어요</em>')
        : (b.pair ? `${Math.round(dist2(b.pair, b))}칸 앞 출구와 이어져 있어요` : '<em>앞쪽 6칸 안에 같은 방향 출구가 없어요</em>')}</p>
        <div class="row tight"><button class="act ${b.ro !== 'out' ? 'on' : ''}" data-act="ro" data-id="in">입구</button><button class="act ${b.ro === 'out' ? 'on' : ''}" data-act="ro" data-id="out">출구</button></div>`;
    }
    if (b.t === 'pole') {
      const links = POLE_LINKS.get(b) || [];
      const wires = links.filter(o => o.t === 'pole');
      h += `<p class="kv">공중 전선 <b>${wires.length}</b>개 · 반경 ${Math.floor(POLE_MACHINE)}칸 안 전기 기계 <b>${links.filter(o => o.t !== 'pole').length}</b>대</p>
        <div class="row tight"><button class="act ${UI.wireFrom === b ? 'on' : ''}" data-act="wire">${UI.wireFrom === b ? '이을 전신주를 누르세요 (다시 누르면 취소)' : '전선 잇기'}</button></div>` +
        (wires.length ? `<div class="targets">${wires.map(o => `<button class="act" data-act="unwire" data-id="${o.x},${o.y}">${Math.round(Math.hypot(o.x - b.x, o.y - b.y))}칸 전선 끊기</button>`).join('')}</div>` : '');
    }
    if (b.cb) h += `<p class="kv">아래로 전선이 지나가요. 이 건물을 철거해도 전선은 남아요.</p>`;
 if (b.t === 'excavator') { const ores = excavatorOres(b); h += `<p class="kv">걸친 광맥 <b>${ores.length}</b>칸 · 초당 <b>${(Math.min(4.5, ores.length * 0.5) * lvMul(b)).toFixed(1)}</b>개 (${[...new Set(ores)].map(k => esc(itemName(k))).join('·') || '없음'})</p>`; }
    if (b.t === 'turbine') h += `<p class="kv">지금 출력 <b>${b.burn > 0 ? Math.round(BUILD.turbine.gen * lvMul(b) * waterRatio(b)) : 0}kW</b> · 파이프로 물(초당 30)과 컨베이어로 석탄을 대 주세요</p>`;
    if (b.t === 'fusion') h += `<p class="kv">지금 출력 <b>${b.burn > 0 ? Math.round(BUILD.fusion.gen * lvMul(b)) : 0}kW</b> · 에너지 셀은 컨베이어나 손으로 넣어 주세요</p>`;
    if (b.t === 'telepad') {
      h += `<h3>패드 종류</h3><div class="row tight">
        <button class="act ${b.mode === 'send' ? 'on' : ''}" data-act="tpmode" data-id="send">보내기</button>
        <button class="act ${b.mode === 'recv' ? 'on' : ''}" data-act="tpmode" data-id="recv">받기</button></div>`;
      if (b.mode === 'send') {
        const pads = G.list.filter(o => o.t === 'telepad' && o.mode === 'recv' && o !== b).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y));
        const cur = telepadTarget(b);
        h += `<h3>보낼 곳</h3>` + (pads.length
          ? `<div class="targets">${pads.slice(0, 8).map(p => `<button class="act ${cur === p ? 'on' : ''}" data-act="tptgt" data-id="${p.x},${p.y}">${Math.round(Math.hypot(p.x - b.x, p.y - b.y))}칸 떨어진 패드</button>`).join('')}</div>`
          : `<p class="kv"><em>받기 패드가 없어요. 다른 패드를 받기로 바꿔 주세요.</em></p>`);
      }
      h += `<h3>대기 중 (${b.out.length})</h3><div class="chips">${chips(countList(b.out))}</div>`;
    }
    if (b.t === 'droneport') {
      h += `<h3>기지 종류</h3><div class="row tight">
        <button class="act ${b.mode === 'send' ? 'on' : ''}" data-act="dmode" data-id="send">보내기</button>
        <button class="act ${b.mode === 'recv' ? 'on' : ''}" data-act="dmode" data-id="recv">받기</button>
        <button class="act ${b.mode === 'fuel' ? 'on' : ''}" data-act="dmode" data-id="fuel">연료 보급</button></div>`;
      if (b.mode === 'send') {
        const ports = recvPorts(b), cur = droneTarget(b);
        h += `<h3>보낼 곳 (${droneRange(b)}칸 안의 받기 기지)</h3>` + (ports.length
          ? `<div class="targets">${ports.slice(0, 8).map(p => `<button class="act ${cur === p ? 'on' : ''}" data-act="dtgt" data-id="${p.x},${p.y}">${Math.round(tileDist(p, b))}칸 떨어진 기지</button>`).join('')}</div>`
          : `<p class="kv"><em>근처에 받기 기지가 없어요. 다른 드론 기지를 받기로 바꿔 주세요.</em></p>`);
      } else if (b.mode === 'fuel') {
        const n = G.list.filter(o => BURNERS.has(o.t) && tileDist(o, b) <= fuelRange(b)).length;
        h += `<p class="kv">${fuelRange(b)}칸 안의 석탄 기계 <b>${n}</b>대 · 기지 석탄 <b>${b.out.length}</b> · 창고 석탄 <b>${G.stock.coal || 0}</b></p>`;
      }
      if (b.mode !== 'recv') {
        h += `<h3>드론 ${(b.drones || []).length}대</h3><ul class="drones">` + (b.drones || []).map((d, i) =>
          `<li><span>드론 ${i + 1}</span><span>${{ home: '기지', go: '배달 중', back: '돌아오는 중' }[d.st]}</span><span class="batt"><b style="width:${Math.round(d.charge)}%"></b></span><span>${Math.round(d.charge)}%</span></li>`).join('') + `</ul>`;
      }
      h += `<h3>보관 중 (${b.out.length}/${b.mode === 'recv' ? DRONE.recvBuffer : DRONE.buffer})</h3><div class="chips">${chips(countList(b.out))}</div>`;
    }
    if (ADV_MOD[b.t] && (b.ad || !ADV_MOD_HIDDEN)) {
      const m = ADV_MOD[b.t], ok = Object.keys(m.cost).every(k => (G.stock[k] || 0) >= m.cost[k]);
      h += b.ad ? `<h3>${m.n}</h3><p class="kv">개조 완료 · ${m.d}</p>`
        : `<h3>크레딧 고급 개조</h3><p class="kv">${m.n}: ${m.d}</p><div class="row tight"><button class="act ${ok ? 'go' : ''}" data-act="adv" ${ok ? '' : 'aria-disabled="true"'}>개조하기 · ${Object.entries(m.cost).map(([k, n]) => `${esc(itemName(k))} ${n.toLocaleString()}`).join(', ')}</button></div>`;
    }
    if (b.t === 'station') {
      h += `<h3>역 종류</h3><div class="row tight">
        <button class="act ${b.mode === 'load' ? 'on' : ''}" data-act="mode" data-id="load">싣는 역</button>
        <button class="act ${b.mode === 'unload' ? 'on' : ''}" data-act="mode" data-id="unload">내리는 역</button></div>`;
      if (b.mode === 'load') {
        const c = b.cart;
        h += b.path
          ? `<p class="kv">레일 <b>${b.path.length - 1}</b>칸 · 화차 ${c && c.dir > 0 ? `가는 중 (${c.items.length}개)` : c && c.dir < 0 ? '돌아오는 중' : '역에서 기다리는 중'}</p>`
          : `<p class="kv"><em>레일로 이어진 내리는 역이 없어요</em></p>`;
      }
    }
    if (def.choose) {
      h += `<h3>레시피</h3><div class="recipes">` + RECIPES[def.recipes].map(r => {
        const ok = Object.keys(r.out)[0];
        return `<button class="rec ${r.id === b.rec ? 'on' : ''}" data-act="rec" data-id="${r.id}">
          <span class="ro"><canvas data-item="${ok}" data-s="26"></canvas>${esc(itemName(ok))}${r.out[ok] > 1 ? ' ×' + r.out[ok] : ''}</span>
          <span class="ri">${Object.entries(r.in).map(([k, n]) => `${esc(itemName(k))} ${n}`).join(' + ')} · ${r.t}초</span></button>`;
      }).join('') + `</div>`;
    } else if (def.recipes) {
      h += `<h3>만들 수 있는 것</h3><ul class="rl">` + RECIPES[def.recipes].map(r => `<li>${recipeText(r)}</li>`).join('') + `</ul>`;
    }
    if (b.t === 'terminal') {
      h += `<h3>모드</h3><div class="row tight">
        <button class="act ${b.mode !== 'out' ? 'on' : ''}" data-act="tmode" data-id="in">납품 (창고로 보냄)</button>
        <button class="act ${b.mode === 'out' ? 'on' : ''}" data-act="tmode" data-id="out">꺼내기 (창고에서 꺼냄)</button></div>`;
      if (b.mode !== 'out') h += `<p class="kv">컨베이어로 들어온 물건을 바로 창고로 보내요. 본부에 넣은 것과 같이 목표·의뢰 납품으로 세요.</p>`;
    }
    if (b.t === 'hubout' || (b.t === 'terminal' && b.mode === 'out')) {
      const have = b.fi ? (G.stock[b.fi] || 0) : 0, spd = b.t === 'terminal' ? termSpeed(b) : 2 * beltMul();
      h += `<h3>꺼낼 물건</h3><div class="picks">` +
        REAL_ITEMS.filter(k => (G.stock[k] || 0) > 0 || b.fi === k).map(k => `<button class="pk ${b.fi === k ? 'on' : ''}" data-act="pick" data-id="${k}" aria-label="${esc(itemName(k))}"><canvas data-item="${k}" data-s="24"></canvas><span>${esc(itemName(k))}<br><small>${(G.stock[k] || 0).toLocaleString()}</small></span></button>`).join('') +
        `</div><h3>창고에 남길 개수</h3><div class="row tight">${[0, 50, 100, 500, 1000].map(n => `<button class="act ${(b.kp || 0) === n ? 'on' : ''}" data-act="keep" data-id="${n}">${n ? n.toLocaleString() + '개 남김' : '모두 꺼냄'}</button>`).join('')}</div>
        <p class="kv">${b.fi ? `창고 ${esc(itemName(b.fi))} <b>${have.toLocaleString()}</b>개 중 ${(b.kp || 0).toLocaleString()}개를 남기고 초당 ${spd.toFixed(1)}개까지 꺼내요` : '꺼낼 물건을 골라 주세요'}</p>`;
      const front = at(b.x + DIRS[b.dir][0], b.y + DIRS[b.dir][1]);
      if (front && front.t === 'hub') h += `<p class="kv"><em>화살표가 본부를 향하고 있어요. 회전해서 바깥쪽 컨베이어로 향하게 해 주세요.</em></p>`;
    }
    if (def.pick) {
      h += `<h3>화살표 쪽으로 보낼 물건</h3><div class="picks">` +
        REAL_ITEMS.map(k => `<button class="pk ${b.fi === k ? 'on' : ''}" data-act="pick" data-id="${k}" aria-label="${esc(itemName(k))}"><canvas data-item="${k}" data-s="24"></canvas><span>${esc(itemName(k))}</span></button>`).join('') +
        `</div><p class="kv">${b.fi ? `${esc(itemName(b.fi))}만 앞으로, 나머지는 양옆으로` : '고른 물건이 없으면 모두 앞으로 보냅니다'}</p>`;
    }
    if (def.recipes || def.fuel) {
      h += `<h3>내부</h3><div class="chips">${chips(b.inv)}</div>`;
      if (def.fuel) h += `<p class="kv">${esc(itemName(def.fuelItem || 'coal'))} <b>${b.fuel}</b>개 · 남은 연소 ${b.burn.toFixed(1)}초</p>`;
    }
    if (def.store) h += `<h3>보관 중 (${b.out.length}/${def.store})</h3><div class="chips">${chips(countList(b.out))}</div>`;
    else if (b.out.length && b.t !== 'droneport' && b.t !== 'telepad') h += `<div class="chips">출력 대기 ${chips(countList(b.out))}</div>`;
    if (isBeltT(b.t) || b.t === 'splitter' || b.t === 'filter') {
      h += `<p class="kv">운반 중: ${b.item ? esc(itemName(b.item)) : '없음'}</p>`;
    }
    const rr = RES_BY_TYPE[b.t];
    if (rr) h += `<p class="kv">${esc(rr.n)} ${resLevel(rr.id)}/${rr.levels}단계 · 지금 ${Math.round(lvMul(b) * 100)}% (연구 화면에서 올려요)</p>`;
    h += `<div class="row">${!NO_ROTATE.has(b.t) ? `<button class="act" data-act="rot">회전 ${ARROWS[b.dir]}</button>` : ''}
      <button class="act danger" data-act="del">철거</button></div>`;
  }
  const el = $('#inspect');
  if (el._h === h) return;
  el._h = h;
  const sc = el.scrollTop;
  el.innerHTML = h;
  el.scrollTop = sc;
  el.querySelectorAll('canvas[data-item]').forEach(c => drawItemIcon(c, c.dataset.item, +(c.dataset.s || 18)));
}

function renderRuin(r) {
  const c = RUIN_COST[r.t], rw = RUIN_REWARD[r.t];
  let h = `<header><h2>${esc(RUIN_KINDS[r.k])}</h2><button class="x" data-act="close" aria-label="닫기">✕</button></header>`;
  if (r.done) {
    h += `<p class="desc">고쳐서 기념비가 되었어요. 옛 공장의 톱니가 다시 돕니다.</p>`;
  } else {
    h += `<p class="desc">오래전에 멈춘 공장 터입니다. 재료를 넣어 고치면 보상을 받아요. 본부에서 멀수록 귀한 보상이 나옵니다.</p>
      <h3>수리 재료</h3><div class="chips">${Object.entries(c).map(([k, n]) => itemChip(k, `${Math.min(G.stock[k] || 0, n)}/${n}`)).join('')}</div>
      <h3>보상</h3><div class="chips">${itemChip('credit', rw.credit)}${Object.entries(rw.items).map(([k, n]) => itemChip(k, n)).join('')}</div>
      <div class="row"><button class="act" data-act="repair">고치기</button></div>`;
  }
  const el = $('#inspect');
  if (el._h === h) return;
  el._h = h; el.innerHTML = h;
  el.querySelectorAll('canvas[data-item]').forEach(cv => drawItemIcon(cv, cv.dataset.item, 18));
}

function travelButtons() {
  const cur = worldId();
  return `<h3>행성 이동</h3><p class="kv">지금 <b>${esc(WORLDS[cur].n)}</b>. 창고·목표·업적은 함께 쓰고, 공장은 행성마다 따로예요.</p>
    <div class="row tight">${Object.keys(WORLDS).filter(k => k !== cur).map(k => `<button class="act" data-act="travel" data-m="travel" data-id="${k}">${esc(WORLDS[k].n)}로 이동</button>`).join('')}</div>`;
}
function travelTo(id) {
  const c = switchWorld(id, { x: cam.x, y: cam.y, z: cam.z });
  closeInspect(); closeSheet();
  if (c && isFinite(c.x)) { cam.x = c.x; cam.y = c.y; cam.z = +c.z || 1; }
  else { const hc = hubCenter(); cam.x = hc.x; cam.y = hc.y; cam.z = 1; }
  miniBase = null;
  renderBuildList(); renderGoal();
  saveLocal({ x: Math.round(cam.x), y: Math.round(cam.y), z: cam.z });
  toast(`${WORLDS[id].n}에 도착했어요`, 'good');
}

// ── 알림 센터 ────────────────────────────────────────────
const NOPOWER_TEXT = { laser: '전기 부족', resonator: '전기 부족', charger: '전기 부족', qasm: '전기 부족', telepad: '전기 부족 또는 받기 패드 없음', station: '레일 연결 없음', pump: '물에 닿지 않음', droneport: '충전 못 함 또는 받을 곳 없음', pumpjack: '회전력 부족',
  refinery: '전기나 원유 부족', mixer: '회전력이나 물 부족', edrill: '전기 부족', efurnace: '전기 부족', assembler: '전기 부족', alloy: '전기 부족' };
let alertGroups = [];
const alertPos = {};
function computeAlerts() {
  const groups = new Map();
  const add = (key, label, target, kind) => {
    if (!groups.has(key)) groups.set(key, { key, label, list: [], kind: kind || 'bad' });
    if (target) groups.get(key).list.push(target);
  };
  for (const b of G.list) {
    const bad = (b.st === 'nofuel' || b.st === 'nopower' || b.st === 'full') && HAS_STATUS.has(b.t) && b.t !== 'lamp' && b.t !== 'launchpad'
      && !(b.t === 'droneport' && b.mode === 'recv');
    b._bad = bad ? (b._bad || 0) + 1 : 0;
    if (b._bad < 5) continue;
    const txt = b.st === 'nofuel' ? '석탄 필요' : b.st === 'full' ? '출구가 막힘' : (NOPOWER_TEXT[b.t] || '동력 부족');
    add(`${b.t}:${b.st}`, `${BUILD[b.t].n} · ${txt}`, b);
  }
  for (const n of G.kin) if (!n.ok && n.load > 0 && n.cap > 0) add('overload', '회전력 과부하', n.m.find(b => BUILD[b.t].load) || n.m[0]);
  // 앞의 기계가 받지 않는 물건 때문에 막힌 컨베이어
  for (const b of G.list) {
    if (!isBeltT(b.t) || !b.item || b.p < 1) { b._jam = 0; continue; }
    const nb = at(b.x + DIRS[b.dir][0], b.y + DIRS[b.dir][1]);
    const wrong = nb && !LOGI_T.has(nb.t) && handlesItems(nb) && !usesItem(nb, b.item);
    b._jam = wrong ? (b._jam || 0) + 1 : 0;
    if (b._jam >= 3) add('wrongitem', '컨베이어 막힘 · 앞 기계가 받지 않는 물건', b);
  }
  for (const n of G.elec) if (n.use > 0 && n.ratio < 1 && n.gen > 0) add('lowpower', '전력 부족 · 기계가 느려짐', n.m.find(b => BUILD[b.t].use) || n.m[0]);
  for (const b of G.list) if (b.t === 'launchpad' && rocketReady(b) && !b.launch) add('launch', '로켓 발사 준비 완료', b, 'good');
  const rc = readyContracts();
  if (rc) add('contracts', `납품할 수 있는 의뢰 ${rc}개`, null, 'good');
  for (const r of ruins()) {
    if (r.done) continue;
    const c = RUIN_COST[r.t];
    if (Object.keys(c).every(k => (G.stock[k] || 0) >= c[k])) add('ruins', '고칠 수 있는 유적', { ruin: r, x: r.x, y: r.y }, 'good');
  }
  alertGroups = [...groups.values()];
  const n = alertGroups.length, badge = $('#alertBadge');
  badge.hidden = !n; badge.textContent = n;
  badge.classList.toggle('calm', alertGroups.every(g => g.kind === 'good'));
}
function alertSheet() {
  computeAlerts();
  const rows = alertGroups.map(g => `<li class="al ${g.kind}"><button data-m="alert" data-k="${esc(g.key)}">
      <span class="dot"></span><span class="lb">${esc(g.label)}</span><span class="ct">${g.list.length ? `${g.list.length}곳 · 가 보기` : '열기'}</span></button></li>`).join('');
  openSheet(`<h2>알림</h2><p class="desc">5초 넘게 멈춰 있는 기계와 챙길 일을 모았어요. 누르면 그곳으로 이동하고, 다시 누르면 다음 곳으로 갑니다.</p>
    <ul class="alerts">${rows || '<li class="none">문제없이 잘 돌아가고 있어요</li>'}</ul>`, 'alerts');
}
function jumpToAlert(key) {
  const g = alertGroups.find(x => x.key === key);
  if (!g) return;
  if (key === 'contracts') { contractSheet(); return; }
  if (!g.list.length) return;
  const i = (alertPos[key] || 0) % g.list.length;
  alertPos[key] = i + 1;
  const t = g.list[i];
  cam.x = t.x * TS + 20; cam.y = t.y * TS + 20;
  if (cam.z < 0.8) cam.z = 1;
  closeSheet();
  openInspect(t);
}

// ── 미니맵 ───────────────────────────────────────────────
let miniBase = null, miniKey = '';
const MINI_PX = 2;
function miniColors(i) {
  const t = G.terrain[i], o = G.ore[i], red = worldId() === 'red';
  if (t === 1) return [36, 86, 110];
  if (t === 2) return red ? [52, 28, 22] : [70, 70, 66];
  if (o === OIL) return [18, 13, 10];
  if (o) { const c = ORE_TINT[o]; return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  return red ? [113, 64, 46] : [61, 87, 56];
}
function buildMiniBase() {
  const c = document.createElement('canvas');
  c.width = G.W; c.height = G.H;
  const x = c.getContext('2d'), img = x.createImageData(G.W, G.H);
  for (let i = 0; i < G.W * G.H; i++) {
    const [r, g, b] = miniColors(i);
    img.data[i * 4] = r; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  miniBase = c;
  miniKey = worldId() + G.seed + G.W;
}
function renderMini(view) {
  const wrap = $('#miniWrap');
  const off = !!G.settings.noMini;
  wrap.hidden = off;
  $('#btnMini').classList.toggle('on', !off);
  if (off) return;
  const cv = $('#mini');
  const size = cv.clientWidth, dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(size * dpr)) { cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr); }
  if (!miniBase || miniKey !== worldId() + G.seed + G.W) buildMiniBase();
  const ctx = cv.getContext('2d'), s = cv.width / G.W;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(miniBase, 0, 0, cv.width, cv.height);
  for (const b of G.list) {
    if (b.t === 'hub') continue;
    ctx.fillStyle = GROUND_TYPES.has(b.t) ? 'rgba(200,205,210,0.75)' : (b._bad >= 5 ? '#e0574b' : '#d9a441');
    ctx.fillRect(b.x * s, b.y * s, Math.max(1.5, s), Math.max(1.5, s));
  }
  for (const r of ruins()) {
    ctx.fillStyle = r.done ? '#7cc17f' : '#e0843f';
    ctx.beginPath(); ctx.arc((r.x + 0.5) * s, (r.y + 0.5) * s, Math.max(2, s * 1.2), 0, 7); ctx.fill();
  }
  if (G.hub) { ctx.fillStyle = '#f2c14e'; ctx.fillRect(G.hub.x * s - 1, G.hub.y * s - 1, 3 * s + 2, 3 * s + 2); }
  const vw = view.w / cam.z / TS, vh = view.h / cam.z / TS;
  ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, dpr);
  ctx.strokeRect((cam.x / TS - vw / 2) * s, (cam.y / TS - vh / 2) * s, vw * s, vh * s);
}
function setupMini() {
  const cv = $('#mini');
  const go = e => {
    const r = cv.getBoundingClientRect();
    cam.x = (e.clientX - r.left) / r.width * G.W * TS;
    cam.y = (e.clientY - r.top) / r.height * G.H * TS;
    e.stopPropagation();
  };
  let down = false;
  cv.addEventListener('pointerdown', e => { down = true; cv.setPointerCapture(e.pointerId); go(e); });
  cv.addEventListener('pointermove', e => { if (down) go(e); });
  cv.addEventListener('pointerup', () => { down = false; });
  cv.addEventListener('pointercancel', () => { down = false; });
  $('#btnMini').addEventListener('click', () => { G.settings.noMini = !G.settings.noMini; renderMini({ w: 0, h: 0 }); });
}

function setupInspect() {
  $('#inspect').addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (!a || !UI.sel) return;
    const b = UI.sel;
    if (b.ruin && a.dataset.act !== 'repair' && a.dataset.act !== 'close') return;
    switch (a.dataset.act) {
      case 'close': closeInspect(); break;
      case 'rot': b.dir = (b.dir + 1) & 3; G.dirty = true; renderInspect(); break;
      case 'del': beginUndo(); demolish(b.x, b.y); endUndo(); updateUndoBtn(); closeInspect(); refreshAffordable(); break;
      case 'rec': {
        const id = a.dataset.id;
        if (id !== b.rec) {
          for (const k in b.inv) refund(k, b.inv[k]);
          if (b.cur) for (const k in b.cur.in) refund(k, b.cur.in[k]);
          b.inv = {}; b.cur = null; b.p = 0; b.rec = id;
        }
        renderInspect(); break;
      }
      case 'upgrade': { const err = doUpgrade(b); toast(err || `레벨 ${b.lv}로 올렸어요`, err ? 'bad' : 'good'); G.dirty = true; renderInspect(); refreshAffordable(); break; }
      case 'launch': { const err = startLaunch(b); if (err) toast(err, 'bad'); renderInspect(); break; }
      case 'travel': travelTo(a.dataset.id); break;
      case 'wire': UI.wireFrom = UI.wireFrom === b ? null : b; renderInspect(); break;
      case 'unwire': { const [x, y] = a.dataset.id.split(',').map(Number); const o = at(x, y); if (o) toggleWire(b, o); renderInspect(); break; }
      case 'ratio': b.rt = +a.dataset.id; G.dirty = true; renderInspect(); break;
      case 'mw': { const k = a.dataset.k; b[k] = Math.max(0, Math.min(9, mw(b[k]) + (+a.dataset.v))); G.dirty = true; renderInspect(); break; }
      case 'chain': b.lk = a.dataset.id || null; G.dirty = true; renderInspect(); break;
      case 'ro': b.ro = a.dataset.id; G.dirty = true; renderInspect(); break;
      case 'tpmode': if (b.mode !== a.dataset.id) { b.mode = a.dataset.id; b.tgt = null; } renderInspect(); break;
      case 'tptgt': b.tgt = a.dataset.id; renderInspect(); break;
      case 'dmode': setDroneMode(b, a.dataset.id); renderInspect(); break;
      case 'dtgt': b.tgt = a.dataset.id; renderInspect(); break;
      case 'adv': { const err = doAdvMod(b); toast(err || `${ADV_MOD[b.t].n}로 개조했어요`, err ? 'bad' : 'good'); refreshAffordable(); renderInspect(); break; }
      case 'mode': if (b.mode !== a.dataset.id) { resetCart(b); b.mode = a.dataset.id; b.cart = null; G.dirty = true; } renderInspect(); break;
      case 'repair': {
        const err = repairRuin(b.ruin);
        if (err) toast(err, 'bad');
        else { const r = RUIN_REWARD[b.ruin.t]; toast(`유적을 고쳤어요 · 크레딧 ${r.credit}과 재료를 받았어요`, 'good'); }
        renderInspect(); refreshAffordable(); break;
      }
      case 'tmode': b.mode = a.dataset.id; renderInspect(); break;
      case 'keep': b.kp = +a.dataset.id; renderInspect(); break;
      case 'pick': b.fi = b.fi === a.dataset.id ? null : a.dataset.id; renderInspect(); break;
      case 'smelt-iron': if (!manualSmelt('iron_ore', 'iron_ingot')) toast('철광석이 2개 필요해요. 광맥을 눌러 캐세요.', 'bad'); renderInspect(); refreshAffordable(); break;
      case 'smelt-copper': if (!manualSmelt('copper_ore', 'copper_ingot')) toast('구리광석이 2개 필요해요. 광맥을 눌러 캐세요.', 'bad'); renderInspect(); refreshAffordable(); break;
    }
  });
}

// ── 시트 (창고 · 목표 · 도움말 · 메뉴) ───────────────────
let sheetKind = '';
function openSheet(html, kind) {
  sheetKind = kind || '';
  $('#sheetBody').innerHTML = html;
  $('#sheet').hidden = false;
  $('#sheetBody').querySelectorAll('canvas[data-item]').forEach(c => drawItemIcon(c, c.dataset.item, 18));
}
function closeSheet() { $('#sheet').hidden = true; sheetKind = ''; }

function fmtTime(sec) {
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60);
  return h ? `${h}시간 ${m}분` : `${m}분`;
}
function fmtAgo(ms) {
  if (!ms) return '아직 없음';
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 10) return '방금';
  if (s < 60) return `${s}초 전`;
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  return new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// 분당 수치 표시: 0이면 '·', 10 미만은 소수 한 자리
function fmtRate(v, signed) {
  if (v == null || Math.abs(v) < 0.05) return '·';
  const a = Math.abs(v), s = a < 10 ? a.toFixed(1) : Math.round(a).toLocaleString();
  return signed ? (v > 0 ? '+' : '−') + s : s;
}
function stockRows() {
  const keys = ITEM_ORDER.concat(Object.keys(G.stock).filter(k => !ITEMS[k]))
    .filter(k => G.stock[k] || G.delivered[k] || flowPerMin('p', k) || flowPerMin('c', k));
  return keys.map(k => {
    const d = stockDeltaPerMin(k);
    const dc = d == null || Math.abs(d) < 0.05 ? '' : d > 0 ? 'up' : 'down';
    return `<tr><td><canvas data-item="${esc(k)}"></canvas>${esc(itemName(k))}</td><td>${(G.stock[k] || 0).toLocaleString()}</td>`
      + `<td>${fmtRate(flowPerMin('p', k))}</td><td>${fmtRate(flowPerMin('c', k))}</td><td class="${dc}">${fmtRate(d, true)}</td>`
      + `<td>${fmtRate(ratePerMin(k))}</td><td>${(G.delivered[k] || 0).toLocaleString()}</td></tr>`;
  }).join('') || '<tr><td colspan="7">비어 있음</td></tr>';
}
function stockSheet() {
  openSheet(`<h2>창고</h2><p class="desc">건물을 지을 때 이 재료를 씁니다. 철거하면 재료를 모두 돌려받아요.
    분당 수치는 최근 1분 기준이에요. <b>생산</b>은 공장 전체 기계·드릴이 만든 양, <b>소비</b>는 기계가 재료와 연료로 쓴 양, <b>재고 증감</b>은 납품·원격 단말기로 들어온 양에서 꺼내 쓴 양을 뺀 창고 흐름이에요(건설·철거·업그레이드·연구에 쓰거나 돌려받은 재료는 빼고 셈).</p>
    <div class="tblwrap"><table class="tbl stocktbl"><thead><tr><th>아이템</th><th>보유</th><th>분당 생산</th><th>분당 소비</th><th>재고 증감</th><th>분당 납품</th><th>누적 납품</th></tr></thead><tbody id="stockBody">${stockRows()}</tbody></table></div>`, 'stock');
}
// 창고 창이 열려 있으면 숫자만 새로 고친다(스크롤 유지)
function updateStockSheet() {
  const tb = document.getElementById('stockBody');
  if (!tb) return;
  tb.innerHTML = stockRows();
  tb.querySelectorAll('canvas[data-item]').forEach(c => drawItemIcon(c, c.dataset.item, 18));
}

function goalSheet() {
  const cur = currentGoal();
  const list = GOALS.map((g, i) => {
    const state = G.done.has(g.id) ? 'done' : g === cur ? 'now' : 'later';
    const unlock = g.unlock.length ? `<p class="un">해금: ${g.unlock.map(u => esc(BUILD[u].n)).join(', ')}</p>` : '';
    const need = Object.entries(g.need).map(([k, n]) => `${esc(itemName(k))} ${n.toLocaleString()}`).join(' · ')
      + (g.rate ? ` / 분당 ${Object.entries(g.rate).map(([k, n]) => `${esc(itemName(k))} ${n}`).join(' · ')}을 ${GOAL_HOLD}초 유지` : '');
    const steps = state === 'now' ? `<ul class="steps">${goalSteps(g).map(s => `<li class="${s.ok ? 'ok' : ''}">${s.ok ? '✓' : '·'} ${esc(s.t)}</li>`).join('')}</ul>` : '';
    return `<li class="${state}"><span class="gi">${i + 1}</span><div><b>${esc(g.t)}${g.ending ? ' · 엔딩' : ''}</b><p>${esc(g.d)}</p><p class="need">납품: ${need}</p>${unlock}${steps}</div></li>`;
  }).join('');
  let megaHtml = '';
  if (megaActive()) {
    const m = mega(), st = megaStage();
    megaHtml = `<h3 class="sh">메가 프로젝트 · 완성 ${m.done || 0}단계 · 공장 속도 +${Math.round((megaMul() - 1) * 100)}%</h3><ol class="goals">` + MEGA.map((pj, i) => {
      const doneN = megaDoneOf(pj.id), cur = st.proj === pj;
      const state = pj.stages && doneN >= pj.stages ? 'done' : cur ? 'now' : 'later';
      const items = Object.keys(pj.base).map(k => esc(itemName(k))).join(' · ');
      return `<li class="${state}"><span class="gi">${i + 1}</span><div><b>${esc(pj.n)}</b> <span class="kv">${doneN}${pj.stages ? '/' + pj.stages : ''}단계</span><p>${esc(pj.d)}</p><p class="need">필요: ${items} (단계마다 요구 속도가 올라가요)</p></div></li>`;
    }).join('') + `</ol>`;
  }
  openSheet(`<h2>목표</h2><p class="desc">플레이 시간 ${fmtTime(G.playTime)}. 목표는 누적 납품과 함께 <b>분당 납품 속도</b>를 1분 동안 유지해야 달성돼요. 기다리는 것보다 공장을 키우는 만큼 빨리 나아가요.</p>
    <div class="menu"><button class="act" data-m="toggle-hint">${G.settings.noHint ? '목표 카드에 다음 할 일 보이기' : '목표 카드의 다음 할 일 숨기기'}</button></div><ol class="goals">${list}</ol>${megaHtml}`, 'goals');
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
    <li><b>컨베이어 합치기와 교차.</b> 빈 곳에서 시작해 기존 컨베이어 옆구리까지 끌고 멈추면 합쳐지고, 그대로 가로질러 지나가면 겹친 칸이 <i>교차 컨베이어</i>가 되어 두 줄이 섞이지 않고 지나가요. 기존 컨베이어 위에서 시작해 끌면 그 줄의 방향을 다시 그려요.</li>
    <li><b>배선 편의.</b> 끄는 길은 L자로 한 번만 꺾여요. 축을 끌다 꺾으면 그 칸이 기어박스가 돼요. 축과 컨베이어는 한 칸에 겹쳐 놓을 수 있어요. <i>체인 드라이브</i>는 12칸 안끼리 회전력을 이어 주고, <i>전신주</i>는 주변 기계에 전기를 나눠 주고 정보창의 "전선 잇기"로 다른 전신주와 공중 전선을 걸어요. 땅에 까는 <i>전선</i>은 다른 건물 아래로도 지나가요. <i>지하 컨베이어</i>는 건물 밑으로 물건을 보내요. 기계를 누르면 연결된 네트워크가 색으로 표시돼요.</li>
    <li><b>대형 기계와 메가 프로젝트.</b> <i>굴착기</i>(목표 5 뒤)와 <i>대형 증기 터빈</i>(목표 6 뒤)은 3×3 크기로, 누른 칸이 가운데가 돼요. 굴착기는 아래 광맥을 한꺼번에 캐고, 터빈은 석탄과 물로 400kW를 내요. 엔딩 뒤에는 <i>메가 프로젝트</i>로 끝없이 공장을 키울 수 있어요.</li>
    <li><b>첨단 기술.</b> 목표 7을 달성하면 먼 땅의 보라색 <i>에테르 결정</i>을 <i>레이저 드릴</i>로 캘 수 있어요. <i>결정 공명기</i>로 정제하고, <i>에너지 셀 충전기</i>로 셀을 만들어 <i>핵융합로</i>(600kW)를 돌리세요. <i>양자 조립기</i>는 3배 빠르고, <i>순간이동 패드</i>는 물건을 바로 보내요.</li>
    <li><b>멀티블럭 아크로.</b> 목표 4 뒤에 열리는 <i>내화 벽돌</i>을 3×3으로 9개 쌓으면 <i>아크로</i>로 합쳐져요. <i>흑연 전극</i>(압착기로 석탄 30개 → 압축 석탄, 조립기로 압축 석탄 250개 → 전극)과 전력 160kW를 쓰고, 용광로보다 30배 빠르게 녹여요. 전극 하나로 1시간 가요. 정보창에서 레시피를 고르고, 마지막에 놓은 벽돌 방향이 출구예요.</li>
    <li><b>방향 바꾸기.</b> <i>방향</i>을 누르고 컨베이어나 기계 위를 긁으면 긁은 방향으로 한 번에 바뀌어요. 꺾어서 긁으면 꺾인 대로 바뀌고, 누르면 한 번씩 돌아가요.</li>
    <li><b>복사.</b> <i>복사</i>를 누르고 네모로 고른 뒤 끌면 같은 모양·방향·설정(레시피·필터·모드 등)으로 새로 지어요. 재료가 들고, 복사한 것을 또 끌면 계속 이어 붙일 수 있어요.</li>
    <li><b>통째로 옮기기.</b> <i>옮기기</i>를 누르고 끌어서 네모로 고른 뒤, 고른 곳을 끌면 건물들이 안의 물건·설정·전선까지 그대로 옮겨져요. <i>회전</i>을 누르면 고른 구역이 통째로 90° 돌아가요(복사는 돌려서 놓기). 재료는 들지 않고 되돌리기도 돼요.</li>
    <li><b>창고에서 꺼내 쓰기와 원격 단말기.</b> 본부 바로 옆에 <i>본부 출구</i>를 놓고 물건을 고르면 창고의 물건을 컨베이어로 꺼내 보내요. <i>원격 창고 단말기</i>는 지도 어디서나 납품하거나 꺼낼 수 있어서 본부까지 라인을 끌고 올 필요가 없어요. <i>초고속 컨베이어</i>는 초당 8개를 옮겨요.</li>
    <li><b>분배 컨베이어와 연료 나눠 쓰기.</b> <i>분배 컨베이어</i>를 기계 줄 옆에 깔면 옆에 닿은 기계와 컨베이어마다 물건을 비율대로 나눠 줘요. 칸을 눌러 비율(0~9)을 바꿀 수 있어요. 나란히 붙은 용광로·증기 엔진·화력 발전기·핵융합로는 연료를 서로 나눠 써서, 한 곳에만 석탄을 넣어도 퍼져요.</li>
    <li><b>연구.</b> 위쪽 <i>연구</i> 버튼에서 창고 재료를 들여 연구하면 채굴·제련·조립 속도, 컨베이어 속도, 발전량 같은 능력이 같은 종류 건물 전체에 올라가요.</li>
    <li><b>회전 속도와 축전기.</b> <i>변속기</i>로 축의 속도를 ×½·×2·×4로 바꿀 수 있어요. 빨라진 쪽의 드릴·분쇄기·발전기는 그만큼 빨리 돌지만 회전력도 그만큼 더 써요. <i>축전기</i>는 남는 전기를 모아 두었다가 밤이나 가뭄에 꺼내 써요.</li>
    <li><b>되돌리기와 구역 철거.</b> 툴바의 <i>되돌리기</i>로 방금 한 설치·철거를 취소해요(끌기 한 번이 한 단계, 최근 30단계). 철거 도구로 끌어서 네모를 그리면 그 안을 한 번에 철거해요.</li>
    <li><b>여러 대 놓기.</b> 드릴 같은 기계를 고른 채 끌면 처음 끈 방향으로 줄지어 놓여요. 건물을 고른 동안 화면 이동은 두 손가락으로 해요.</li>
    <li><b>편의 기능.</b> 축 위에 <i>기어박스</i>를 바로 놓으면 그 자리가 기어박스로 바뀌어요(반대도 돼요). 컨베이어 위에 <i>고속 컨베이어</i>를 끌면 덮어 깔려요. 기계의 출력은 앞을 막는 블럭(그 물건을 안 쓰는 기계·축·전선·장식 등)을 넘어서 처음 만나는 컨베이어나 그 물건을 쓰는 기계로 들어가요. 조립기를 쫙 깔고 줄 끝에 컨베이어 하나만 두면 돼요.</li>
    <li><b>선별기와 창고 상자.</b> 섞인 컨베이어는 <i>선별기</i>로 나누고, 생산이 들쭉날쭉한 곳에는 <i>창고 상자</i>를 끼워 두세요.</li>
    <li><b>날씨와 밤.</b> 하루는 12분이에요. 비가 오면 물레바퀴, 강풍이 불면 풍차가 강해지고 가뭄에는 물레바퀴가 약해져요. 위쪽 날씨 버튼에서 다음 날씨를 미리 볼 수 있어요.</li>
    <li><b>의뢰와 크레딧.</b> <i>의뢰</i> 버튼에서 창고 물건으로 의뢰를 채우면 크레딧을 받아요. 크레딧은 꾸미기와 <i>기계 업그레이드</i>(레벨 3까지, 최대 2배)에 씁니다.</li>
    <li><b>유적.</b> 지도 곳곳의 <i>유적</i>을 눌러 재료를 넣고 고치면 크레딧과 귀한 재료를 줘요.</li>
    <li><b>물.</b> 물가에 <i>펌프</i>를 놓고 <i>파이프</i>로 증기 엔진이나 화력 발전기에 이으면 출력이 50% 올라요. <i>혼합기</i>는 물로 콘크리트를 만듭니다.</li>
    <li><b>드론.</b> <i>드론 기지</i>를 <i>보내기</i>로 두면 컨베이어로 받은 물건을 40칸 안의 <i>받기</i> 기지로 날라 줘요. <i>연료 보급</i>으로 두면 주변 용광로·증기 엔진·화력 발전기에 석탄을 채워 줘요. 전선으로 전기를 이어 충전해야 합니다.</li>
    <li><b>원유.</b> 검은 웅덩이(<i>유정</i>) 위에 <i>원유 펌프</i>를 놓고 회전력을 이어요. <i>송유관</i>으로 <i>정제소</i>에 보내면 석탄과 함께 플라스틱이나 로켓 연료를 만들어요. 플라스틱으로 회로를 두 배로 만들 수도 있어요.</li>
    <li><b>우주.</b> 엔딩 뒤 <i>우주 발사대</i>가 열려요. 로켓 부품·로켓 연료·자동화 코어를 넣고 쏘면 <i>붉은 행성</i>으로 갈 수 있어요.</li>
    <li><b>알림과 미니맵.</b> 위쪽 <i>알림</i>은 멈춘 기계와 챙길 일을 모아 보여 주고, 누르면 그곳으로 데려가요. 왼쪽 아래 <i>미니맵</i>을 누르면 그 자리로 이동해요.</li>
    <li><b>화물 레일.</b> <i>싣는 역</i>과 <i>내리는 역</i>을 레일로 한 줄로 이으면 화차가 알아서 오가며 물건을 옮겨요. 먼 광맥에서 본부까지 나를 때 쓰세요.</li>
  </ol>
  <p class="desc">조작: 한 손가락으로 끌어 이동, 두 손가락으로 확대. 키보드는 R 회전, X 철거, Esc 취소. 진행 상황은 자동 저장됩니다(메뉴 → 저장).</p>`, 'help');
}

const CLOUD_TEXT = {
  off: '이 화면에서는 쓸 수 없어요 (claude.ai에서 열면 켜져요)',
  connecting: '연결하는 중…', ready: '연결됨', saved: '저장됨',
  error: '지금은 연결할 수 없어요. 잠시 후 다시 시도합니다.',
};
function saveSection() {
  return `<h3 class="sh">저장</h3>
    <dl class="saveinfo">
      <dt>이 기기</dt><dd>${fmtAgo(G.savedAt)}</dd>
      <dt>클라우드</dt><dd>${esc(CLOUD_TEXT[Cloud.state] || '')}${Cloud.lastAt ? ` · ${fmtAgo(Cloud.lastAt)}` : ''}</dd>
      <dt>플레이 시간</dt><dd>${fmtTime(G.playTime)}</dd>
    </dl>
    <p class="desc">이 기기에는 10초마다, 클라우드(내 claude.ai 계정)에는 1분마다 저장합니다. 다른 기기에서 열어도 이어서 할 수 있어요. 혹시 모르니 가끔 백업 파일도 받아 두세요.</p>
    <div class="menu two">
      <button class="act" data-m="save">지금 저장</button>
      <button class="act" data-m="backup">백업 파일 받기</button>
      <button class="act" data-m="copycode">저장 코드 복사</button>
      <button class="act" data-m="import">백업 불러오기…</button>
    </div>
    <div class="confirm" id="importBox" hidden>
      <p>백업 파일을 고르거나 저장 코드를 붙여 넣으세요. 지금 진행은 덮어써집니다.</p>
      <input type="file" id="importFile" accept=".json,.txt,application/json,text/plain">
      <textarea id="importText" rows="3" placeholder="저장 코드 붙여넣기 (AFG1: 로 시작)"></textarea>
      <div class="row"><button class="act danger" data-m="import-yes">불러오기</button><button class="act" data-m="import-no">취소</button></div>
    </div>
    <textarea id="codeOut" rows="3" readonly hidden></textarea>`;
}

function menuSheet() {
  openSheet(`<h2>메뉴</h2>
    <div class="menu">
      <button class="act" data-m="help">공장 짓는 법</button>
      <button class="act" data-m="center">본부로 이동</button>
    </div>
    ${saveSection()}
    ${canTravel() ? travelButtons() : ''}
    <h3 class="sh">새 게임</h3>
    <div class="menu"><button class="act danger" data-m="reset">새 게임 시작…</button></div>
    <div class="confirm" id="resetConfirm" hidden>
      <p>지금까지 지은 공장이 모두 사라지고, 클라우드 저장도 새 게임으로 바뀝니다. 정말 새로 시작할까요?</p>
      <div class="row"><button class="act danger" data-m="reset-yes">새로 시작</button><button class="act" data-m="reset-no">취소</button></div>
    </div>`, 'menu');
}

function endingSheet() {
  const total = Object.values(G.delivered).reduce((a, b) => a + b, 0);
  const machines = G.list.filter(b => b.t !== 'hub').length;
  openSheet(`<div class="ending">
    <p class="ek">AUTOFAC · 자동화 완료</p>
    <h2>공장이 스스로 돌아갑니다</h2>
    <p>자동화 코어 ${GOALS[GOALS.length - 1].need.core}개가 본부에 모였습니다. 이제 이 공장은 당신 없이도 굴러갑니다.</p>
    <p>이제 <b>메가 프로젝트</b>가 열렸어요. 궤도 엘리베이터 → 궤도 링 → 다이슨 스웜을 단계마다 지으면 공장 전체가 조금씩 빨라져요. 목표 카드에서 진행을 볼 수 있어요. 우주 발사대도 열렸어요.</p>
    <dl class="saveinfo">
      <dt>플레이 시간</dt><dd>${fmtTime(G.playTime)}</dd>
      <dt>누적 납품</dt><dd>${total.toLocaleString()}개</dd>
      <dt>세운 건물</dt><dd>${machines.toLocaleString()}채</dd>
    </dl>
    <div class="row"><button class="act" data-close>계속 공장 키우기</button></div>
  </div>`, 'ending');
}
