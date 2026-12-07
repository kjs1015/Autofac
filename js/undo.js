'use strict';
// ── 되돌리기 ─────────────────────────────────────────────
// 손가락 한 번(누르기·끌기) 동안 한 설치·철거·바닥칠을 한 단계로 묶는다. 저장하지 않는다.
const UNDO = { stack: [], rec: null, depth: 0, busy: false, max: 30 };

function beginUndo() { if (UNDO.busy) return; if (!UNDO.depth++) UNDO.rec = []; }
function endUndo() {
  if (UNDO.busy || !UNDO.depth) return;
  if (--UNDO.depth) return;
  if (UNDO.rec && UNDO.rec.length) {
    UNDO.stack.push(UNDO.rec);
    if (UNDO.stack.length > UNDO.max) UNDO.stack.shift();
  }
  UNDO.rec = null;
}
function undoNote(op) { if (UNDO.rec && !UNDO.busy) UNDO.rec.push(op); }
const canUndo = () => UNDO.stack.length > 0;

function floorType(v) { return Object.keys(BUILD).find(k => BUILD[k].floor === v); }

function undoLast() {
  const group = UNDO.stack.pop();
  if (!group) return '되돌릴 작업이 없어요';
  UNDO.busy = true;
  let failed = 0;
  for (let i = group.length - 1; i >= 0; i--) {
    const op = group[i];
    if (op.op === 'build') {
      demolish(op.x, op.y);
    } else if (op.op === 'demolish') {
      const [t, x, y, d, st] = op.row;
      const half = ((BUILD[t] && BUILD[t].size) || 1) >> 1;   // 큰 건물은 가운데 칸 기준으로 다시 짓는다
      if (at(x, y) || build(t, x + half, y + half, d)) { failed++; continue; }
      const b = at(x, y);
      if (st) {
        if (st.rec) b.rec = st.rec;
        if (st.fi) b.fi = st.fi;
        if (st.kp) b.kp = st.kp;
        if (st.mode) b.mode = st.mode;
        if (st.tgt) b.tgt = st.tgt;
        if (st.lk) b.lk = st.lk;
        if (st.wi) b.wi = st.wi.slice();
        if (st.rt) b.rt = st.rt;
        for (const k of ['wl', 'wr', 'we']) if (st[k] != null) b[k] = st[k];
        if (st.cb && !b.cb && build('cable', x, y, 0)) failed++;
        if (st.ro) b.ro = st.ro;
        if (st.sh != null && build('shaft', x, y, st.sh)) failed++;
      }
    } else if (op.op === 'dir') {
      const b = at(op.x, op.y);
      if (b && b.x === op.x && b.y === op.y) { b.dir = op.old; if (b.item) b.from = op.old; } else failed++;
    } else if (op.op === 'move') {
      if (undoMove(op)) failed++;
    } else if (op.op === 'cableOn') {
      const b = at(op.x, op.y);
      if (b && b.cb) { b.cb = false; for (const k in BUILD.cable.cost) refund(k, BUILD.cable.cost[k]); G.dirty = true; }
    } else if (op.op === 'shaftOn') {
      const b = at(op.x, op.y);
      if (b && b.sh != null) { b.sh = null; for (const k in BUILD.shaft.cost) refund(k, BUILD.shaft.cost[k]); }
    } else if (op.op === 'form') {
      if (!unformBlast(op.x, op.y)) failed++;
    } else if (op.op === 'beltOnShaft') {
      const b = at(op.x, op.y);
      if (b && SHAFT_HOST.has(b.t)) {
        if (b.item) refund(b.item, 1);
        for (const k in BUILD[b.t].cost) refund(k, BUILD[b.t].cost[k]);
        G.grid[idx(op.x, op.y)] = null; G.list.splice(G.list.indexOf(b), 1);
        const s = makeB('shaft', op.x, op.y, op.axis ? 1 : 0);
        G.grid[idx(op.x, op.y)] = s; G.list.push(s);
      }
    } else if (op.op === 'floor') {
      if (op.old) { if (build(floorType(op.old), op.x, op.y, 0)) failed++; }
      else removeFloor(op.x, op.y);
    } else if (op.op === 'unfloor') {
      if (build(floorType(op.v), op.x, op.y, 0)) failed++;
    }
  }
  G.dirty = true;
  UNDO.busy = false;
  return failed ? `되돌렸어요. 재료가 모자라거나 자리가 막혀 ${failed}개는 되돌리지 못했어요` : null;
}

// 건설로 바뀐 재고는 창고의 '재고 증감'에 넣지 않는다
build = flowExclude(build);
demolish = flowExclude(demolish);
copyBuildings = flowExclude(copyBuildings);
doUpgrade = flowExclude(doUpgrade);
repairRuin = flowExclude(repairRuin);
undoLast = flowExclude(undoLast);
beginResearch = flowExclude(beginResearch);
startResearch = flowExclude(startResearch);
cancelResearch = flowExclude(cancelResearch);
removeFloor = flowExclude(removeFloor);
doAdvMod = flowExclude(doAdvMod);
