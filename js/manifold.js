'use strict';
// ── 분배 컨베이어 · 연료 나눠 쓰기 ───────────────────────
// 분배 컨베이어: 같은 방향으로 이어진 한 줄이 한 묶음. 줄의 옆에 닿은 기계·컨베이어와 줄 끝 앞칸이 출구가 되고,
// 들어온 물건을 출구 비율(0~9, 기본 1)에 맞춰 나눠 준다. 꽉 찼거나 받을 수 없는 출구는 건너뛴다.

// 물건을 실제로 넣지 않고 받을 수 있는지만 본다 (insert와 같은 규칙)
function canTake(t, item, fromDir) {
  if (!t) return false;
  switch (t.t) {
    case 'terminal': return t.mode !== 'out' && elecRatio(t) > 0;
    case 'belt': case 'fastbelt': case 'ultrabelt': case 'ubelt':
      if (t.t === 'ubelt' && t.ro === 'out') return false;
      return !t.item && t.dir !== opp(fromDir);
    case 'splitter': case 'filter': return !t.item;
    case 'crossbelt': return !t[(fromDir & 1) ? 'xv' : 'xh'];
    case 'manifold': return !t.item && t.dir === fromDir;
    case 'hub': return true;
    default: return !!acceptsItem(t, item);
  }
}

const mw = v => (v === undefined || v === null ? 1 : v);
let MANIFOLD_GROUPS = [];
function buildManifolds() {
  MANIFOLD_GROUPS = [];
  for (const b of G.list) if (b.t === 'manifold') { b.mg = null; b.mi = -1; }
  for (const b of G.list) {
    if (b.t !== 'manifold' || b.mg) continue;
    const back = at(b.x - DIRS[b.dir][0], b.y - DIRS[b.dir][1]);
    if (back && back.t === 'manifold' && back.dir === b.dir) continue;   // 줄의 맨 앞(머리)에서만 시작
    const g = { tiles: [], outs: [], cur: [] };
    let t = b;
    while (t && t.t === 'manifold' && t.dir === b.dir && !t.mg && g.tiles.length < 64) {
      t.mg = g; t.mi = g.tiles.length; g.tiles.push(t);
      for (const [side, key] of [[(t.dir + 3) & 3, 'wl'], [(t.dir + 1) & 3, 'wr']]) {
        const nb = at(t.x + DIRS[side][0], t.y + DIRS[side][1]);
        if (nb && nb.t !== 'manifold' && mw(t[key]) > 0) g.outs.push({ i: t.mi, d: side, w: mw(t[key]), key });
      }
      t = at(t.x + DIRS[b.dir][0], t.y + DIRS[b.dir][1]);
    }
    const last = g.tiles[g.tiles.length - 1];
    const front = at(last.x + DIRS[last.dir][0], last.y + DIRS[last.dir][1]);
    if (front && front.t !== 'manifold' && mw(last.we) > 0) g.outs.push({ i: last.mi, d: last.dir, w: mw(last.we), key: 'we' });
    g.cur = g.outs.map(() => 0);
    MANIFOLD_GROUPS.push(g);
  }
  // 줄 중간에서 끊긴 고리 같은 예외: 묶음이 없는 칸은 혼자 한 묶음
  for (const b of G.list) if (b.t === 'manifold' && !b.mg) { b.mg = { tiles: [b], outs: [], cur: [] }; b.mi = 0; }
}

// 가중 라운드로빈으로 출구 고르기 (지금 받을 수 있는 출구만, minI 이후 칸에서)
function pickOutlet(g, item, minI) {
  let best = -1, total = 0;
  for (let k = 0; k < g.outs.length; k++) {
    const o = g.outs[k];
    if (o.i < minI) continue;
    const t = g.tiles[o.i];
    const nb = at(t.x + DIRS[o.d][0], t.y + DIRS[o.d][1]);
    if (!canTake(nb, item, o.d)) continue;
    g.cur[k] += o.w; total += o.w;
    if (best < 0 || g.cur[k] > g.cur[best]) best = k;
  }
  if (best >= 0) g.cur[best] -= total;
  return best;
}

function manifoldTick(b, dt) {
  if (!b.item) return;
  b.p += dt * 3 * beltMul();
  if (b.p < 1) return;
  b.p = 1;
  const g = b.mg;
  if (!g) return;
  if (b.tg == null || b.tg < 0 || !g.outs[b.tg] || g.outs[b.tg].i < b.mi) b.tg = pickOutlet(g, b.item, b.mi);
  if (b.tg < 0) {
    // 어떤 출구도 영영 받지 않는 물건이면 줄을 막지 않도록 줄 끝으로 흘려보낸다
    if (!g.outs.some(o => { const tt = g.tiles[o.i]; const nb = at(tt.x + DIRS[o.d][0], tt.y + DIRS[o.d][1]); return nb && (LOGI_T.has(nb.t) || usesItem(nb, b.item)); })) {
      const last = g.tiles[g.tiles.length - 1];
      if (b === last) {
        const nb = at(b.x + DIRS[b.dir][0], b.y + DIRS[b.dir][1]);
        if (nb && insert(nb, b.item, b.dir)) { b.item = null; b.p = 0; }
      } else {
        const next = g.tiles[b.mi + 1];
        if (next && !next.item) { next.item = b.item; next.p = 0; next.from = b.dir; next.tg = -1; b.item = null; b.p = 0; }
      }
    }
    return;                                          // 받을 곳이 없으면 기다린다
  }
  const o = g.outs[b.tg];
  if (o.i === b.mi) {
    const nb = at(b.x + DIRS[o.d][0], b.y + DIRS[o.d][1]);
    if (nb && insert(nb, b.item, o.d)) { b.item = null; b.p = 0; b.tg = -1; }
    else b.tg = -1;                                  // 막혔으면 다음에 다시 고른다
    return;
  }
  const next = g.tiles[b.mi + 1];
  if (next && !next.item) {
    next.item = b.item; next.p = 0; next.from = b.dir; next.tg = b.tg;
    b.item = null; b.p = 0; b.tg = -1;
  }
}

// ── 붙어 있는 같은 기계끼리 연료 나눠 쓰기 ──────────────
// 연료가 더 많은 쪽에서 적은 쪽으로 1초에 2개까지 흘러간다
function shareFuel(b, dt) {
  b.fs = (b.fs || 0) + dt * 2;
  if (b.fs < 1) return;
  b.fs = 0;
  for (let d = 0; d < 4 && b.fuel > 1; d++) {
    const nb = at(b.x + DIRS[d][0], b.y + DIRS[d][1]);
    if (nb && nb.t === b.t && nb.fuel < b.fuel - 1 && nb.fuel < Math.min(8, BUILD[b.t].fuelCap || 8)) { nb.fuel++; b.fuel--; }
  }
}
