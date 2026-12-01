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
      if (at(x, y) || build(t, x, y, d)) { failed++; continue; }
      const b = at(x, y);
      if (st) {
        if (st.rec) b.rec = st.rec;
        if (st.fi) b.fi = st.fi;
        if (st.mode) b.mode = st.mode;
        if (st.tgt) b.tgt = st.tgt;
        for (let l = 1; l < (st.lv || 1); l++) if (doUpgrade(b)) { failed++; break; }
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
