'use strict';
// ── 통째로 옮기기 ─────────────────────────────────────────
// 네모로 고른 건물들을 그대로(안의 물건·설정·전선·축 포함) 다른 자리로 옮긴다. 재료는 들지 않는다.
// 건물 객체를 그대로 옮기므로 저장 형식은 바뀌지 않는다.

// 네모 안의 건물 (본부 제외, 큰 건물은 원점이 네모 안에 있어야 함)
function moveSelect(r) {
  const x0 = Math.min(r.x0, r.x1), x1 = Math.max(r.x0, r.x1), y0 = Math.min(r.y0, r.y1), y1 = Math.max(r.y0, r.y1);
  const set = new Set();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const b = at(x, y);
    if (b && b.t !== 'hub') set.add(b);
  }
  return { x0, y0, x1, y1, list: [...set] };
}

// 한 칸짜리/큰 건물의 새 자리 검사 (재료·해금은 보지 않는다). 고른 건물들은 이미 지도에서 빠진 상태로 부른다
function moveSpotErr(b, nx, ny) {
  const s = b.w || 1, t = b.t;
  let ore = 0;
  for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
    const x = nx + dx, y = ny + dy;
    if (!inMap(x, y)) return '지도 밖으로 나가요';
    const i = idx(x, y);
    if (G.terrain[i] === 1) return '물 위로는 옮길 수 없어요';
    if (G.terrain[i] === 2) return '바위 위로는 옮길 수 없어요';
    if (ruinAt(x, y)) return '유적이 있는 자리예요';
    if (G.grid[i]) return '다른 건물과 겹쳐요';
    if (G.ore[i] && G.ore[i] !== OIL) ore++;
  }
  const i = idx(nx, ny);
  if ((t === 'drill' || t === 'edrill') && (!G.ore[i] || G.ore[i] === OIL || G.ore[i] === CRYSTAL)) return '드릴은 광맥 위에만 놓을 수 있어요';
  if (t === 'laser' && (!G.ore[i] || G.ore[i] === OIL)) return '레이저 드릴은 광맥 위에만 놓을 수 있어요';
  if (t === 'pumpjack' && G.ore[i] !== OIL) return '원유 펌프는 유정 위에만 놓을 수 있어요';
  if (t === 'excavator' && ore < 3) return '굴착기는 광맥 칸이 3개 이상 걸쳐야 해요';
  if ((t === 'waterwheel' || t === 'pump') && !nearWater(nx, ny)) return `${BUILD[t].n}는 물 바로 옆에 있어야 해요`;
  if (t === 'hubout' && !DIRS.some(([dx, dy]) => { const o = at(nx + dx, ny + dy); return o && o.t === 'hub'; })) return '본부 출구는 본부 바로 옆에 있어야 해요';
  return null;
}

function liftAll(list) {
  for (const b of list) { const s = b.w || 1; for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) G.grid[idx(b.x + dx, b.y + dy)] = null; }
}
function dropAll(list) {
  for (const b of list) { const s = b.w || 1; for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) G.grid[idx(b.x + dx, b.y + dy)] = b; }
}

// ── 놓일 자리 계산 (옮기기·복사 공통) ───────────────────
// r: 시계 방향 90° 회전 횟수. 돌릴 때는 고른 구역의 가운데를 기준으로 돌린다.
function selBox(list) {
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (const b of list) { const s = b.w || 1; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + s - 1); y1 = Math.max(y1, b.y + s - 1); }
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
function placeTargets(list, dx, dy, r) {
  r = (r || 0) & 3;
  const box = selBox(list);
  const odd = r & 1, nw = odd ? box.h : box.w, nh = odd ? box.w : box.h;
  const ax = box.x0 + Math.floor((box.w - nw) / 2) + dx, ay = box.y0 + Math.floor((box.h - nh) / 2) + dy;
  return list.map(b => {
    const s = b.w || 1;
    let rx = b.x - box.x0, ry = b.y - box.y0, W = box.w, H = box.h;
    for (let k = 0; k < r; k++) { const t = rx; rx = H - ry - s; ry = t; const tw = W; W = H; H = tw; }
    return { x: ax + rx, y: ay + ry, dir: (b.dir + r) & 3 };
  });
}
// 돌렸을 때 방향이 있는 속성들
function rotateExtras(b, r) {
  r &= 3;
  if (!r) return;
  if (b.sh != null && (r & 1)) b.sh ^= 1;
  if (b.item) b.from = (b.from + r) & 3;
  if (b.t === 'crossbelt') {
    const lanes = [b.xh, b.xv].filter(Boolean);
    b.xh = null; b.xv = null;
    for (const l of lanes) { l.d = (l.d + r) & 3; if (l.d & 1) b.xv = l; else b.xh = l; }
  }
}
function checkTargets(list, tg, lift) {
  if (lift) liftAll(list);
  let err = null; const bad = [];
  list.forEach((b, i) => {
    const e = moveSpotErr(b, tg[i].x, tg[i].y);
    if (e) { bad.push(i); if (!err) err = e; }
  });
  if (lift) dropAll(list);
  return err ? { err, bad } : null;
}

// 옮길 수 있는지만 본다. 안 되면 { err, bad:[번호] }
function moveCheck(list, dx, dy, r) { return checkTargets(list, placeTargets(list, dx, dy, r), true); }

// 실제로 옮긴다(돌리기 포함). 성공하면 null, 아니면 이유
function moveBuildings(list, dx, dy, r) {
  r = (r || 0) & 3;
  if (!list.length || (!dx && !dy && !r)) return null;
  return relocate(list, placeTargets(list, dx, dy, r), r);
}
function relocate(list, tg, r) {
  const chk = checkTargets(list, tg, true);
  if (chk) return chk.err;
  const keyMap = new Map(), back = [];
  list.forEach((b, i) => { keyMap.set(`${b.x},${b.y}`, `${tg[i].x},${tg[i].y}`); back.push([b.x, b.y, b.dir]); });
  liftAll(list);
  list.forEach((b, i) => {
    b.x = tg[i].x; b.y = tg[i].y; b.dir = tg[i].dir;
    rotateExtras(b, r);
    if (b.drones) for (const d of b.drones) {   // 날던 드론은 짐을 들고 새 기지로 돌아온다
      for (const it of d.items) { if (b.out.length < DRONE.buffer) b.out.push(it); else refund(it, 1); }
      d.items = []; d.st = 'home'; d.x = b.x; d.y = b.y;
    }
  });
  dropAll(list);
  // 자리로 이어진 연결(전신주 전선·체인·드론/패드 목적지)도 따라간다
  const re = k => (typeof k === 'string' && keyMap.has(k) ? keyMap.get(k) : k);
  for (const o of G.list) {
    if (o.wi) o.wi = o.wi.map(re);
    if (o.lk) o.lk = re(o.lk);
    if (o.tgt) o.tgt = re(o.tgt);
  }
  G.dirty = true;
  undoNote({ op: 'move', keys: list.map(b => [b.x, b.y]), back, r });
  stat('moved');
  return null;
}

// 되돌리기: 옮긴 자리에서 원래 자리·방향으로
function undoMove(op) {
  const list = [];
  for (const [x, y] of op.keys) { const b = at(x, y); if (b && b.x === x && b.y === y && !list.includes(b)) list.push(b); }
  if (list.length !== op.keys.length) return '옮긴 건물이 바뀌어 일부는 되돌리지 못했어요';
  if (!op.back) return moveBuildings(list, -op.dx, -op.dy);
  return relocate(list, op.back.map(([x, y, dir]) => ({ x, y, dir })), (4 - (op.r || 0)) & 3);
}

// ── 방향 바꾸기 ───────────────────────────────────────────
// 긁은 방향으로 건물 방향을 바꾼다. 바꿀 수 없으면 false
function setDirAt(x, y, d) {
  const b = at(x, y);
  if (!b || b.t === 'hub' || b.t === 'crossbelt' || b.t === 'cable' || b.t === 'pole' || BUILD[b.t].floor || BUILD[b.t].deco) return false;
  if (b.dir === d) return false;
  undoNote({ op: 'dir', x: b.x, y: b.y, old: b.dir });
  if (b.item) b.from = d;   // 실은 물건이 되돌아가지 않게
  b.dir = d; G.dirty = true;
  return true;
}

// ── 복사 ─────────────────────────────────────────────────
// 고른 건물들을 같은 모양·방향·설정(레시피·필터·모드·분배 비율 등)으로 새로 짓는다. 안의 물건은 복사하지 않는다.
// 재료가 모두 있어야 한 번에 지어진다.
function copyCost(list) {
  const c = {};
  const add = cost => { for (const k in cost) c[k] = (c[k] || 0) + cost[k]; };
  for (const b of list) {
    add(BUILD[b.t].cost);
    if (b.sh != null) add(BUILD.shaft.cost);
    if (b.cb) add(BUILD.cable.cost);
  }
  return c;
}
function copyCheck(list, dx, dy, r) {
  const chk = checkTargets(list, placeTargets(list, dx, dy, r), false);
  let err = chk && chk.err; const bad = chk ? chk.bad : [];
  if (!err) { const h = list.find(b => BUILD[b.t].hidden); if (h) err = `${BUILD[h.t].n}는 지금 복사할 수 없어요`; }
  if (!err) {
    const c = copyCost(list);
    for (const k in c) if ((G.stock[k] || 0) < c[k]) { err = `재료 부족: ${itemName(k)} ${c[k].toLocaleString()}개 필요 (창고 ${(G.stock[k] || 0).toLocaleString()})`; break; }
  }
  return err ? { err, bad } : null;
}
function copyBuildings(list, dx, dy, r) {
  r = (r || 0) & 3;
  if (!list.length || (!dx && !dy && !r)) return { err: null, made: [] };
  const chk = copyCheck(list, dx, dy, r);
  if (chk) return { err: chk.err, made: [] };
  const c = copyCost(list);
  for (const k in c) G.stock[k] -= c[k];
  const tg = placeTargets(list, dx, dy, r);
  const keyMap = new Map(list.map((b, i) => [`${b.x},${b.y}`, `${tg[i].x},${tg[i].y}`]));
  const inSel = keyMap;
  const re = k => (typeof k === 'string' && keyMap.has(k) ? keyMap.get(k) : k);
  const made = [];
  for (const [i, b] of list.entries()) {
    const n = makeB(b.t, tg[i].x, tg[i].y, tg[i].dir);
    for (const k of ['rec', 'fi', 'kp', 'mode', 'ro', 'wl', 'wr', 'we', 'rt']) if (b[k] != null) n[k] = b[k];
    if (b.sh != null) n.sh = (r & 1) ? b.sh ^ 1 : b.sh;
    if (b.cb) n.cb = true;
    if (b.lk) n.lk = re(b.lk);
    if (b.tgt) n.tgt = re(b.tgt);
    if (b.wi) n.wi = b.wi.filter(k => inSel.has(k)).map(re);   // 고른 구역 안끼리의 전선만 복사
    const s = n.w || 1;
    for (let yy = 0; yy < s; yy++) for (let xx = 0; xx < s; xx++) G.grid[idx(n.x + xx, n.y + yy)] = n;
    G.list.push(n); made.push(n);
    undoNote({ op: 'build', x: n.x, y: n.y });
    if (n.cb) undoNote({ op: 'cableOn', x: n.x, y: n.y });
    stat('built');
  }
  G.dirty = true;
  for (const n of made) if (n.t === 'firebrick' && G.list.includes(n)) tryFormBlast(n.x, n.y, n.dir);   // 복사한 벽돌도 3×3이면 합쳐짐
  const out = [];
  for (const n of made) { const o = G.list.includes(n) ? n : at(n.x, n.y); if (o && !out.includes(o)) out.push(o); }
  return { err: null, made: out };
}
function costText(c) {
  const ks = Object.keys(c).sort((a, b) => c[b] - c[a]);
  const s = ks.slice(0, 3).map(k => `${itemName(k)} ${c[k].toLocaleString()}`).join(', ');
  return ks.length > 3 ? `${s} 외 ${ks.length - 3}종` : s || '재료 없음';
}
