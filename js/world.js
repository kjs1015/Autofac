'use strict';
// ── 게임 상태 · 지도 · 시뮬레이션 ─────────────────────────
const G = {
  W: 112, H: 112, seed: 1,
  terrain: null, ore: null, grid: null, list: [], hub: null,
  stock: {}, delivered: {}, done: new Set(), goalBase: { id: null, base: {} },
  unlocked: new Set(), flags: {}, settings: {},
  created: 0, playTime: 0, savedAt: 0, rev: 0, gameId: '',
  kin: [], elec: [], fl: [], oil: [], dirty: true, time: 0, fx: [], floor: null, extra: {},
  rate: { buckets: [], cur: {}, t: 0 },
  onGoal: null,
};

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const inMap = (x, y) => x >= 0 && y >= 0 && x < G.W && y < G.H;
const idx = (x, y) => y * G.W + x;
const at = (x, y) => inMap(x, y) ? G.grid[idx(x, y)] : null;
const isWater = (x, y) => inMap(x, y) && G.terrain[idx(x, y)] === 1;
const nearWater = (x, y) => DIRS.some(([dx, dy]) => isWater(x + dx, y + dy));
const hubCenter = () => ({ x: (G.hub ? G.hub.x + 1.5 : G.W / 2) * TS, y: (G.hub ? G.hub.y + 1.5 : G.H / 2) * TS });

function blob(cx, cy, r, rnd, fn) {
  const a1 = rnd() * 6.28, a2 = rnd() * 6.28;
  const R = Math.ceil(r * 1.5);
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const x = cx + dx, y = cy + dy;
    if (!inMap(x, y)) continue;
    const a = Math.atan2(dy, dx);
    const rr = r * (1 + 0.22 * Math.sin(3 * a + a1) + 0.14 * Math.sin(5 * a + a2));
    if (Math.hypot(dx, dy) <= rr) fn(idx(x, y));
  }
}

// ── 지도 생성 ────────────────────────────────────────────
// 지도는 저장 파일에 통째로 들어간다. 생성기를 고쳐도 기존 저장에는 영향이 없다.
// genMapV1은 첫 버전(72칸) 저장을 옮겨 올 때만 쓰므로 절대 고치지 말 것.
function genMapV1(seed) {
  G.W = 72; G.H = 72;
  const W = G.W, H = G.H, rnd = mulberry32(seed);
  G.terrain = new Uint8Array(W * H);
  G.ore = new Uint8Array(W * H);
  const hub = 36;
  const p1 = rnd() * 6.28, p2 = rnd() * 6.28;
  for (let y = 0; y < H; y++) {
    const cx = Math.round(45 + 3 * Math.sin(y / 6 + p1) + 1.4 * Math.sin(y / 2.6 + p2));
    const w = 2 + (Math.sin(y / 4 + p2) > 0.6 ? 1 : 0);
    for (let x = cx; x < cx + w; x++) if (inMap(x, y)) G.terrain[idx(x, y)] = 1;
  }
  for (let k = 0; k < 2; k++) {
    const px = 8 + Math.floor(rnd() * 20) + (k ? 0 : 40), py = 8 + Math.floor(rnd() * 56);
    blob(px, py, 2.2 + rnd() * 1.5, rnd, (i) => { G.terrain[i] = 1; });
  }
  const orePatch = (x, y, r, type) => blob(x, y, r, rnd, (i) => { if (!G.terrain[i]) G.ore[i] = type; });
  orePatch(27, 30, 3.0, 1); orePatch(29, 43, 2.5, 3); orePatch(22, 37, 2.4, 2); orePatch(37, 27, 2.2, 4);
  let placed = 0, guard = 0;
  while (placed < 22 && guard++ < 500) {
    const x = 3 + Math.floor(rnd() * (W - 6)), y = 3 + Math.floor(rnd() * (H - 6));
    if (Math.hypot(x - hub, y - hub) < 14) continue;
    orePatch(x, y, 2 + rnd() * 2.6, 1 + Math.floor(rnd() * 4));
    placed++;
  }
  for (let y = hub - 2; y <= hub + 2; y++) for (let x = hub - 2; x <= hub + 2; x++) {
    G.ore[idx(x, y)] = 0; G.terrain[idx(x, y)] = 0;
  }
  return { hubX: 35, hubY: 35 };
}

function genMapV2(seed) {
  G.W = 112; G.H = 112;
  const W = G.W, H = G.H, rnd = mulberry32(seed);
  G.terrain = new Uint8Array(W * H);
  G.ore = new Uint8Array(W * H);
  const hub = 56;
  // 본부 동쪽을 흐르는 강과 서쪽의 지류
  const p1 = rnd() * 6.28, p2 = rnd() * 6.28, p3 = rnd() * 6.28;
  for (let y = 0; y < H; y++) {
    const cx = Math.round(66 + 3.5 * Math.sin(y / 7 + p1) + 1.5 * Math.sin(y / 2.8 + p2));
    const w = 2 + (Math.sin(y / 4 + p2) > 0.5 ? 1 : 0);
    for (let x = cx; x < cx + w; x++) if (inMap(x, y)) G.terrain[idx(x, y)] = 1;
  }
  for (let x = 0; x < 50; x++) {
    const cy = Math.round(18 + 3 * Math.sin(x / 6 + p3));
    for (let y = cy; y < cy + 2; y++) if (inMap(x, y)) G.terrain[idx(x, y)] = 1;
  }
  for (let k = 0; k < 6; k++) {
    const px = 6 + Math.floor(rnd() * (W - 12)), py = 6 + Math.floor(rnd() * (H - 12));
    if (Math.hypot(px - hub, py - hub) < 12) continue;
    blob(px, py, 2.4 + rnd() * 2.5, rnd, (i) => { G.terrain[i] = 1; });
  }
  const orePatch = (x, y, r, type) => blob(x, y, r, rnd, (i) => { if (!G.terrain[i]) G.ore[i] = type; });
  // 본부 근처 시작 광맥
  orePatch(47, 50, 3.0, 1);   // 철
  orePatch(49, 63, 2.6, 3);   // 석탄
  orePatch(42, 57, 2.5, 2);   // 구리
  orePatch(57, 46, 2.3, 4);   // 암반
  // 먼 곳일수록 큰 광맥. 종류마다 고르게 나오도록 차례로 돌린다.
  let placed = 0, guard = 0;
  while (placed < 64 && guard++ < 2000) {
    const x = 4 + Math.floor(rnd() * (W - 8)), y = 4 + Math.floor(rnd() * (H - 8));
    const dist = Math.hypot(x - hub, y - hub);
    if (dist < 15) continue;
    const type = [1, 2, 3, 1, 2, 4, 1, 3][placed % 8];
    orePatch(x, y, 2.2 + rnd() * 1.6 + dist / 22, type);
    placed++;
  }
  for (let y = hub - 3; y <= hub + 2; y++) for (let x = hub - 3; x <= hub + 2; x++) {
    G.ore[idx(x, y)] = 0; G.terrain[idx(x, y)] = 0;
  }
  return { hubX: 55, hubY: 55 };
}

// ── 생산·소비 집계 (저장하지 않음) ────────────────────────
// 기계가 만든 양(p), 재료·연료로 쓴 양(c)을 10초 칸으로 모으고, 창고 재고도 10초마다 찍어 둔다.
const FLOW = { cur: { p: {}, c: {}, b: {} }, buckets: [], snaps: [], t: 0, depth: 0 };
function flowReset() { FLOW.cur = { p: {}, c: {}, b: {} }; FLOW.buckets = []; FLOW.snaps = []; FLOW.t = 0; }
const flowP = (k, n) => { FLOW.cur.p[k] = (FLOW.cur.p[k] || 0) + (n || 1); };
const flowC = (k, n) => { FLOW.cur.c[k] = (FLOW.cur.c[k] || 0) + (n || 1); };
function flowTick(dt) {
  if (!FLOW.snaps.length) FLOW.snaps.push(Object.assign({}, G.stock));
  FLOW.t += dt;
  if (FLOW.t >= 10) {
    FLOW.buckets.push(FLOW.cur); if (FLOW.buckets.length > 6) FLOW.buckets.shift();
    FLOW.snaps.push(Object.assign({}, G.stock)); if (FLOW.snaps.length > 7) FLOW.snaps.shift();
    FLOW.cur = { p: {}, c: {}, b: {} }; FLOW.t = 0;
  }
}
// 최근 1분 동안의 분당 생산(kind 'p')·소비('c')
function flowPerMin(kind, item) {
  let n = FLOW.cur[kind][item] || 0;
  for (const b of FLOW.buckets) n += b[kind][item] || 0;
  const span = FLOW.buckets.length * 10 + FLOW.t;
  return span > 5 ? n * 60 / span : 0;
}
// 최근 1분 동안 창고 재고가 분당 얼마나 늘었는지(줄면 음수). 아직 잴 수 없으면 null
function stockDeltaPerMin(item) {
  const old = FLOW.snaps[0];
  const span = (FLOW.snaps.length - 1) * 10 + FLOW.t;
  if (!old || span < 5) return null;
  // 건설·철거·업그레이드·연구로 바뀐 양은 빼고 공장 흐름만 본다
  let built = FLOW.cur.b[item] || 0;
  for (const b of FLOW.buckets) built += (b.b && b.b[item]) || 0;
  return ((G.stock[item] || 0) - (old[item] || 0) - built) * 60 / span;
}
// fn 안에서 바뀐 창고 재고를 '건설 몫'으로 따로 적는다 (재고 증감에서 뺌)
function flowExclude(fn) {
  return function (...args) {
    if (FLOW.depth++) { try { return fn.apply(this, args); } finally { FLOW.depth--; } }
    const before = Object.assign({}, G.stock);
    try { return fn.apply(this, args); }
    finally {
      FLOW.depth--;
      for (const k of new Set([...Object.keys(before), ...Object.keys(G.stock)])) {
        const d = (G.stock[k] || 0) - (before[k] || 0);
        if (d) FLOW.cur.b[k] = (FLOW.cur.b[k] || 0) + d;
      }
    }
  };
}

// ── 새 게임 ──────────────────────────────────────────────
function resetState() {
  G.grid = new Array(G.W * G.H).fill(null);
  G.list = []; G.hub = null;
  G.stock = {}; G.delivered = {};
  G.done = new Set(); G.goalBase = { id: null, base: {} };
  G.flags = {}; G.settings = {};
  G.playTime = 0; G.time = 0; G.fx = []; G.dirty = true;
  G.rate = { buckets: [], cur: {}, t: 0 };
  flowReset();
  G.rev = 0; G.savedAt = 0;
  G.extra = {}; G.orphans = [];
  G.floor = new Uint8Array(G.W * G.H);
}

function newGame(seed, created) {
  const pos = genMapV2(seed);
  G.seed = seed;
  resetState();
  G.created = created || 0;
  G.gameId = Math.random().toString(36).slice(2, 10);
  G.stock = { iron_ingot: 60, stone: 50 };
  placeHub(pos.hubX, pos.hubY);
  refreshUnlocks();
  initFeatures();
}

function placeHub(hx, hy) {
  const hub = makeB('hub', hx, hy, 0);
  hub.w = 3;
  for (let y = hy; y < hy + 3; y++) for (let x = hx; x < hx + 3; x++) G.grid[idx(x, y)] = hub;
  G.list.push(hub);
  G.hub = hub;
}

function makeB(t, x, y, dir) {
  const b = { t, x, y, dir, inv: {}, out: [], p: 0, cur: null, fuel: 0, burn: 0,
              item: null, from: dir, rr: 0, st: 'idle', rec: null, fi: null, kn: -1, en: -1, fn: -1, on: -1, lv: 1 };
  if (BUILD[t] && BUILD[t].size > 1) b.w = BUILD[t].size;
  if (t === 'assembler') b.rec = RECIPES.asm[0].id;
  if (t === 'refinery') b.rec = RECIPES.refine[0].id;
  if (t === 'station') { b.mode = 'load'; b.cart = null; }
  if (t === 'droneport') { b.mode = 'send'; b.tgt = null; b.drones = []; }
  if (t === 'telepad') { b.mode = 'send'; b.tgt = null; }
  if (t === 'qasm') b.rec = RECIPES.asm[0].id;
  if (t === 'blastfurnace') b.rec = RECIPES.blast[0].id;
  return b;
}

// ── 목표 · 해금 ──────────────────────────────────────────
function currentGoal() { return GOALS.find(g => !G.done.has(g.id)) || null; }

function refreshUnlocks() {
  G.unlocked = new Set(START_UNLOCK);
  for (const g of GOALS) if (G.done.has(g.id)) g.unlock.forEach(u => G.unlocked.add(u));
  const g = currentGoal();
  if (g && G.goalBase.id !== g.id) G.goalBase = { id: g.id, base: Object.assign({}, G.delivered) };
}

function goalProgress() {
  const g = currentGoal();
  if (!g) return null;
  const base = G.goalBase.base || {};
  return Object.entries(g.need).map(([k, n]) => ({
    k, n, have: Math.max(0, Math.min(n, (G.delivered[k] || 0) - (base[k] || 0))),
  }));
}

// 분당 납품 속도 목표: [{k, now, need}]
function goalRate(g) {
  return Object.entries((g && g.rate) || {}).map(([k, n]) => ({ k, need: n, now: ratePerMin(k, 3) }));
}
function goalHold() {
  const g = currentGoal(), e = G.extra || (G.extra = {});
  if (!g || !g.rate) return GOAL_HOLD;
  if (!e.goalHold || e.goalHold.id !== g.id) e.goalHold = { id: g.id, t: 0 };
  return e.goalHold.t;
}
// 1초마다: 속도를 다 맞추고 있으면 유지 시간이 쌓이고, 하나라도 모자라면 처음부터
function goalHoldTick(dt) {
  const g = currentGoal();
  if (!g || !g.rate) return;
  goalHold();
  const ok = goalRate(g).every(r => r.now >= r.need);
  G.extra.goalHold.t = ok ? Math.min(GOAL_HOLD, G.extra.goalHold.t + dt) : 0;
  if (ok) checkGoal();
}
function checkGoal() {
  const p = goalProgress();
  if (!p || !p.every(e => e.have >= e.n)) return;
  const g = currentGoal();
  if (g.rate && goalHold() < GOAL_HOLD) return;
  G.done.add(g.id);
  if (isNight()) stat('nightGoal');
  refreshUnlocks();
  if (g.ending) G.flags.endingAt = Date.now();
  if (G.onGoal) G.onGoal(g);
}

// ── 건설 / 철거 ──────────────────────────────────────────
// 큰 건물(size 3)은 누른 칸이 가운데. 왼쪽 위 칸을 돌려준다
const bsize = t => (BUILD[t] && BUILD[t].size) || 1;
function origin(t, x, y) { const s = bsize(t); return s > 1 ? [x - (s >> 1), y - (s >> 1)] : [x, y]; }
function canPlaceBig(t, x, y) {
  const s = bsize(t), [ox, oy] = origin(t, x, y);
  if (!G.unlocked.has(t)) return '아직 잠겨 있어요';
  if (BUILD[t].hidden) return '지금은 지을 수 없는 건물이에요';
  if (BUILD[t].formed) return '내화 벽돌 9개를 3×3으로 쌓으면 만들어져요';
  let ore = 0;
  for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
    const cx = ox + dx, cy = oy + dy;
    if (!inMap(cx, cy)) return '지도 밖까지 걸쳐요';
    const i = idx(cx, cy);
    if (G.terrain[i]) return '물이나 바위가 걸쳐 있어요';
    if (ruinAt(cx, cy)) return '유적이 걸쳐 있어요';
    if (G.grid[i]) return '다른 건물이 걸쳐 있어요 (3×3 칸이 비어야 해요)';
    if (G.ore[i] && G.ore[i] !== OIL) ore++;
  }
  if (t === 'excavator' && ore < 3) return '굴착기는 광맥 칸이 3개 이상 걸쳐야 해요';
  const c = BUILD[t].cost;
  for (const k in c) if ((G.stock[k] || 0) < c[k]) return `재료 부족: ${itemName(k)} ${c[k]}개 필요`;
  return null;
}
function canPlace(t, x, y) {
  if (BUILD[t] && BUILD[t].size > 1) return canPlaceBig(t, x, y);
  if (!inMap(x, y)) return '지도 밖이에요';
  const i = idx(x, y);
  if (!G.unlocked.has(t)) return '아직 잠겨 있어요';
  if (BUILD[t].hidden) return '지금은 지을 수 없는 건물이에요';
  if (G.terrain[i] === 1) return '물 위에는 지을 수 없어요';
  if (G.terrain[i] === 2) return '바위 위에는 지을 수 없어요';
  if (ruinAt(x, y)) return '유적이 있는 자리예요. 눌러서 고쳐 보세요';
  if (BUILD[t].floor) { if (G.floor[i] === BUILD[t].floor) return '이미 같은 바닥이에요'; }
  else if (G.grid[i] && !canReplace(t, G.grid[i]) && !canStack(t, G.grid[i])) return '이미 건물이 있어요';
  if ((t === 'drill' || t === 'edrill') && (!G.ore[i] || G.ore[i] === OIL || G.ore[i] === CRYSTAL))
    return G.ore[i] === OIL ? '유정에는 원유 펌프를 놓아야 해요' : G.ore[i] === CRYSTAL ? '에테르 결정은 레이저 드릴로만 캘 수 있어요' : '드릴은 광맥 위에 놓아야 해요';
  if (t === 'laser' && (!G.ore[i] || G.ore[i] === OIL)) return G.ore[i] === OIL ? '유정에는 원유 펌프를 놓아야 해요' : '레이저 드릴은 광맥 위에 놓아야 해요';
  if (t === 'pumpjack' && G.ore[i] !== OIL) return '원유 펌프는 유정 위에 놓아야 해요';
  if (t === 'hubout' && !DIRS.some(([dx, dy]) => { const o = at(x + dx, y + dy); return o && o.t === 'hub'; })) return '본부 출구는 본부 바로 옆에 놓아야 해요';
  if ((t === 'waterwheel' || t === 'pump') && !nearWater(x, y)) return `${BUILD[t].n}는 물 바로 옆에 놓아야 해요`;
  const c = BUILD[t].cost;
  for (const k in c) if ((G.stock[k] || 0) < c[k]) return `재료 부족: ${itemName(k)} ${c[k]}개 필요`;
  return null;
}

// 그 자리 건물을 철거하지 않고 바로 바꿀 수 있는 조합 (새 건물 → 바꿀 수 있는 기존 건물)
const REPLACE = { gearbox: ['shaft'], shaft: ['gearbox'], fastbelt: ['belt', 'ultrabelt'], belt: ['fastbelt', 'ultrabelt'],
  ultrabelt: ['belt', 'fastbelt'], crossbelt: ['belt', 'fastbelt', 'ultrabelt'], qasm: ['assembler'] };
function canReplace(t, old) { return !!(old && REPLACE[t] && REPLACE[t].includes(old.t)); }
// 축과 컨베이어는 한 칸에 겹쳐 놓을 수 있다
function canStack(t, old) {
  if (!old) return false;
  if (t === 'cable') return !BUILD[old.t].elec && !old.cb && old.t !== 'hub';          // 건물 아래로 전선
  if (old.t === 'cable' && t !== 'cable' && !BUILD[t].floor && t !== 'shaft') return true; // 전선 위에 건물
  if (t === 'shaft' && SHAFT_HOST.has(old.t) && old.sh == null) return true;
  if (SHAFT_HOST.has(t) && old.t === 'shaft') return true;
  return false;
}

function build(t, x, y, dir) {
  const err = canPlace(t, x, y);
  if (err) return err;
  if (bsize(t) > 1) {
    const [ox, oy] = origin(t, x, y), s = bsize(t);
    for (const k in BUILD[t].cost) G.stock[k] -= BUILD[t].cost[k];
    const b = makeB(t, ox, oy, dir);
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) G.grid[idx(ox + dx, oy + dy)] = b;
    G.list.push(b);
    G.dirty = true;
    stat('built');
    undoNote({ op: 'build', x: ox, y: oy });
    return null;
  }
  const old = at(x, y);
  if (old && canStack(t, old) && t === 'cable') {
    for (const k in BUILD.cable.cost) G.stock[k] -= BUILD.cable.cost[k];
    old.cb = true; G.dirty = true;
    undoNote({ op: 'cableOn', x, y });
    return null;
  }
  if (old && canStack(t, old) && old.t === 'cable') {
    // 전선 칸에 건물: 전선은 건물 아래에 그대로 남는다(전기 건물이면 스스로 전기를 전하므로 전선 반환)
    G.grid[idx(x, y)] = null; G.list.splice(G.list.indexOf(old), 1);
    const err = build(t, x, y, dir);
    const nb = at(x, y);
    if (err || !nb) { G.grid[idx(x, y)] = old; G.list.push(old); return err || '설치하지 못했어요'; }
    if (BUILD[t].elec) for (const k in BUILD.cable.cost) refund(k, BUILD.cable.cost[k]);
    else nb.cb = true;
    G.dirty = true;
    return null;
  }
  if (old && canStack(t, old)) {
    if (t === 'shaft') {                                   // 컨베이어 아래에 축 깔기
      for (const k in BUILD.shaft.cost) G.stock[k] -= BUILD.shaft.cost[k];
      old.sh = dir & 1; G.dirty = true;
      undoNote({ op: 'shaftOn', x, y });
      return null;
    }
    // 축 위에 컨베이어: 축은 그대로 두고(비용·반환 없이) 컨베이어 칸이 축을 품는다
    const axis = old.dir & 1;
    G.grid[idx(x, y)] = null; G.list.splice(G.list.indexOf(old), 1);
    for (const k in BUILD[t].cost) G.stock[k] -= BUILD[t].cost[k];
    const b = makeB(t, x, y, dir);
    b.sh = axis;
    G.grid[idx(x, y)] = b; G.list.push(b);
    G.dirty = true;
    undoNote({ op: 'beltOnShaft', x, y, axis });
    return null;
  }
  if (old && canReplace(t, old)) {
    // 옮기던 물건은 그대로 이어받는다
    const keep = old.item ? { item: old.item, from: old.from, p: old.p } : null;
    if (keep) old.item = null;
    // 기계를 윗단계로 바꿀 때(조립기 → 양자 조립기)는 레시피와 안의 재료를 이어받는다
    let keepM = null;
    if (!LOGI_T.has(old.t) && BUILD[old.t].recipes) {
      keepM = { rec: old.rec, inv: old.inv, out: old.out, cur: old.cur, p: old.p, dir: old.dir };
      old.inv = {}; old.out = []; old.cur = null;
    }
    const keepSh = old.sh;
    if (keepSh != null) { old.sh = null; for (const k in BUILD.shaft.cost) G.stock[k] -= BUILD.shaft.cost[k]; }
    demolish(x, y);
    const e2 = build(t, x, y, dir);
    const nb = at(x, y);
    if (keepSh != null) { if (!e2 && nb && SHAFT_HOST.has(nb.t)) nb.sh = keepSh; else refund('iron_ingot', BUILD.shaft.cost.iron_ingot); }
    if (!e2 && keep && nb && t === 'crossbelt') nb[(keep.from & 1) ? 'xv' : 'xh'] = { it: keep.item, d: old.dir, p: keep.p };
    else if (!e2 && keep && nb) Object.assign(nb, keep);
    else if (keep) refund(keep.item, 1);
    if (keepM) {
      if (!e2 && nb) Object.assign(nb, keepM);
      else { for (const k in keepM.inv) refund(k, keepM.inv[k]); keepM.out.forEach(it => refund(it, 1)); if (keepM.cur) for (const k in keepM.cur.in) refund(k, keepM.cur.in[k]); }
    }
    return e2;
  }
  const c = BUILD[t].cost;
  for (const k in c) G.stock[k] -= c[k];
  if (BUILD[t].floor) {
    const old = G.floor[idx(x, y)];
    undoNote({ op: 'floor', x, y, old });
    if (old) { const od = Object.values(BUILD).find(d => d.floor === old); if (od) for (const k in od.cost) refund(k, od.cost[k]); }
    G.floor[idx(x, y)] = BUILD[t].floor;
    return null;
  }
  const b = makeB(t, x, y, dir);
  if (t === 'ubelt') b.ro = tunnelRole(x, y, dir);
  if (t === 'chaindrive') { const n = nearestChain(b); if (n) b.lk = `${n.x},${n.y}`; }
  if (t === 'pole') {   // 가장 가까운 전신주(10칸 안)와 전선 하나를 자동으로 건다
    let best = null, bd = 10.5;
    for (const o of G.list) if (o.t === 'pole') { const d = Math.hypot(o.x - x, o.y - y); if (d < bd) { best = o; bd = d; } }
    if (best) b.wi = [`${best.x},${best.y}`];
  }
  G.grid[idx(x, y)] = b;
  G.list.push(b);
  G.dirty = true;
  stat('built');
  undoNote({ op: 'build', x, y });
  if (t === 'firebrick') tryFormBlast(x, y, dir);
  return null;
}

// ── 멀티블럭: 내화 벽돌 3×3 → 아크로 ──────────────────
function brickAt(x, y) { const b = at(x, y); return b && b.t === 'firebrick' ? b : null; }
function tryFormBlast(x, y, dir) {
  for (let oy = y - 2; oy <= y; oy++) for (let ox = x - 2; ox <= x; ox++) {
    let ok = true;
    for (let dy = 0; dy < 3 && ok; dy++) for (let dx = 0; dx < 3; dx++) if (!brickAt(ox + dx, oy + dy)) { ok = false; break; }
    if (!ok) continue;
    let cb = 0;
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
      const b = at(ox + dx, oy + dy); if (b.cb) cb++;
      G.grid[idx(ox + dx, oy + dy)] = null; G.list.splice(G.list.indexOf(b), 1);
    }
    const f = makeB('blastfurnace', ox, oy, dir == null ? 0 : dir);
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) G.grid[idx(ox + dx, oy + dy)] = f;
    G.list.push(f); G.dirty = true;
    if (cb) for (const k in BUILD.cable.cost) refund(k, BUILD.cable.cost[k] * cb);   // 벽돌 아래 전선은 돌려받음
    undoNote({ op: 'form', x: ox, y: oy });
    stat('formed');
    if (typeof toast === 'function') toast('멀티블럭 완성! 내화 벽돌 9개가 아크로가 됐어요', 'good');
    return f;
  }
  return null;
}
// 되돌리기: 아크로를 다시 벽돌 9개로
function unformBlast(x, y) {
  const f = at(x, y);
  if (!f || f.t !== 'blastfurnace' || f.x !== x || f.y !== y) return false;
  for (const k in f.inv) refund(k, f.inv[k]);
  f.out.forEach(it => refund(it, 1));
  if (f.fuel) refund('coal', f.fuel);
  if (f.cur) for (const k in f.cur.in) refund(k, f.cur.in[k]);
  G.list.splice(G.list.indexOf(f), 1);
  for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
    const b = makeB('firebrick', x + dx, y + dy, f.dir);
    G.grid[idx(x + dx, y + dy)] = b; G.list.push(b);
  }
  G.dirty = true;
  return true;
}

function removeFloor(x, y) {
  if (!inMap(x, y)) return false;
  const v = G.floor[idx(x, y)];
  if (!v) return false;
  undoNote({ op: 'unfloor', x, y, v });
  const d = Object.values(BUILD).find(b => b.floor === v);
  if (d) for (const k in d.cost) refund(k, d.cost[k]);
  G.floor[idx(x, y)] = 0;
  return true;
}

function refund(item, n) { if (n > 0) G.stock[item] = (G.stock[item] || 0) + n; }

function demolish(x, y) {
  const b = at(x, y);
  if (!b || b.t === 'hub') return null;
  undoNote({ op: 'demolish', row: encodeBuilding(b) });
  const c = BUILD[b.t].cost;
  for (const k in c) refund(k, c[k]);
  for (const k in b.inv) refund(k, b.inv[k]);
  b.out.forEach(it => refund(it, 1));
  if (b.item) refund(b.item, 1);
  if (b.sh != null) for (const k in BUILD.shaft.cost) refund(k, BUILD.shaft.cost[k]);
  if (b.t === 'pole') for (const o of G.list) if (o.wi) o.wi = o.wi.filter(k => k !== `${x},${y}`);
  if (b.xh) refund(b.xh.it, 1);
  if (b.xv) refund(b.xv.it, 1);
  if (b.fuel) refund(BUILD[b.t].fuelItem || 'coal', b.fuel);
  if (b.cur) for (const k in b.cur.in) refund(k, b.cur.in[k]);
  if (b.cart && b.cart.items) b.cart.items.forEach(it => refund(it, 1));
  refundUpgrades(b);
  if (b.t === 'droneport') droneRefund(b);
  if ((b.w || 1) > 1) { for (let dy = 0; dy < b.w; dy++) for (let dx = 0; dx < b.w; dx++) G.grid[idx(b.x + dx, b.y + dy)] = null; }
  else G.grid[idx(x, y)] = null;
  G.list.splice(G.list.indexOf(b), 1);
  if (b.cb) {   // 건물 아래 전선은 남긴다
    const c = makeB('cable', x, y, 0);
    G.grid[idx(x, y)] = c; G.list.push(c);
  }
  G.dirty = true;
  return b;
}

// ── 동력망 계산 ──────────────────────────────────────────
// 컨베이어 아래에 축이 깔린 칸(b.sh = 축 방향 0 가로 · 1 세로)도 축처럼 회전력을 전한다
const isBeltT = t => t === 'belt' || t === 'fastbelt' || t === 'ultrabelt';
// 아래로 축을 품을 수 있는 컨베이어 종류
const SHAFT_HOST = new Set(['belt', 'fastbelt', 'ultrabelt', 'crossbelt', 'manifold']);
const kinCapable = b => !!BUILD[b.t].kin || (b.sh != null && SHAFT_HOST.has(b.t));
function kinSide(b, d) {
  if (!kinCapable(b)) return false;
  if (b.t === 'shaft') return (d & 1) === (b.dir & 1);
  if (b.sh != null && SHAFT_HOST.has(b.t)) return (d & 1) === (b.sh & 1);
  return true;
}
const CHAIN_RANGE = 12, POLE_MACHINE = 4.5, WIRE_RANGE = 16;
// 전신주끼리 걸린 공중 전선 (b.wi = ["x,y", ...], 한쪽에만 적어 둔다)
function wireTargets(b) {
  const out = [];
  for (const k of b.wi || []) {
    const [x, y] = k.split(',').map(Number);
    const t = at(x, y);
    if (t && t.t === 'pole' && t !== b && Math.hypot(t.x - b.x, t.y - b.y) <= WIRE_RANGE) out.push(t);
  }
  return out;
}
const hasWire = (a, b) => (a.wi || []).includes(`${b.x},${b.y}`) || (b.wi || []).includes(`${a.x},${a.y}`);
function toggleWire(a, b) {
  if (a === b || a.t !== 'pole' || b.t !== 'pole') return '전신주끼리만 이을 수 있어요';
  if (Math.hypot(a.x - b.x, a.y - b.y) > WIRE_RANGE) return `전선은 ${WIRE_RANGE}칸까지만 걸 수 있어요`;
  if (hasWire(a, b)) {
    a.wi = (a.wi || []).filter(k => k !== `${b.x},${b.y}`);
    b.wi = (b.wi || []).filter(k => k !== `${a.x},${a.y}`);
    G.dirty = true;
    return 'cut';
  }
  (a.wi = a.wi || []).push(`${b.x},${b.y}`);
  G.dirty = true;
  return null;
}
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function chainTarget(b) {
  if (!b.lk) return null;
  const [x, y] = b.lk.split(',').map(Number);
  const t = at(x, y);
  return t && t.t === 'chaindrive' && t !== b && dist2(t, b) <= CHAIN_RANGE ? t : null;
}
function nearestChain(b) {
  let best = null, bd = 1e9;
  for (const o of G.list) if (o.t === 'chaindrive' && o !== b) { const d = dist2(o, b); if (d <= CHAIN_RANGE && d < bd) { best = o; bd = d; } }
  return best;
}
let CHAIN_LINKS = new Map(), POLE_LINKS = new Map();
function addLink(map, a, b) {
  if (!map.has(a)) map.set(a, []);
  if (!map.has(b)) map.set(b, []);
  map.get(a).push(b); map.get(b).push(a);
}
// 땅에 깐 전선은 다른 건물 아래로 지나갈 수 있다(b.cb). 그런 칸도 전기를 전한다
const elecCapable = b => !!BUILD[b.t].elec || !!b.cb;
const elecSide = b => elecCapable(b);
const fluidSide = b => !!BUILD[b.t].fluid;
const oilSide = b => !!BUILD[b.t].oil;

function rebuildNets() {
  G.kin = []; G.elec = []; G.fl = []; G.oil = [];
  for (const b of G.list) { b.kn = -1; b.en = -1; b.fn = -1; b.on = -1; }
  CHAIN_LINKS = new Map(); POLE_LINKS = new Map();
  const poles = [], elecs = [];
  for (const b of G.list) {
    if (b.t === 'chaindrive') { const t = chainTarget(b); if (t) addLink(CHAIN_LINKS, b, t); }
    if (b.t === 'pole') poles.push(b);
    else if (elecCapable(b)) elecs.push(b);
  }
  for (let i = 0; i < poles.length; i++) {
    for (const t of wireTargets(poles[i])) addLink(POLE_LINKS, poles[i], t);
    for (const e of elecs) if (dist2(poles[i], e) <= POLE_MACHINE) addLink(POLE_LINKS, poles[i], e);
  }
  for (const b of G.list) {
    if (kinCapable(b) && b.kn < 0) flood(b, 'kn', G.kin, kinSide, { ang: 0 }, CHAIN_LINKS);
    if (elecCapable(b) && b.en < 0) flood(b, 'en', G.elec, elecSide, { ratio: 0 }, POLE_LINKS);
    if (BUILD[b.t].fluid && b.fn < 0) flood(b, 'fn', G.fl, fluidSide, { ratio: 0 });
    if (BUILD[b.t].oil && b.on < 0) flood(b, 'on', G.oil, oilSide, { ratio: 0 });
  }
  for (const b of G.list) if (b.t === 'waterwheel' || b.t === 'pump') b.water = nearWater(b.x, b.y);
  buildKinGroups();
  buildRailPaths();
  pairTunnels();
  buildManifolds();
  G.dirty = false;
}

// 이웃 건물들 [건물, 방향]. 큰 건물은 둘레 칸 모두를 본다
function around(b) {
  const out = [], s = b.w || 1;
  if (s === 1) {
    for (let d = 0; d < 4; d++) { const nb = at(b.x + DIRS[d][0], b.y + DIRS[d][1]); if (nb && nb !== b) out.push([nb, d]); }
    return out;
  }
  const seen = new Set();
  for (let k = 0; k < s; k++) {
    for (const [x, y, d] of [[b.x + s, b.y + k, 0], [b.x + k, b.y + s, 1], [b.x - 1, b.y + k, 2], [b.x + k, b.y - 1, 3]]) {
      const nb = at(x, y);
      if (nb && nb !== b && !seen.has(nb)) { seen.add(nb); out.push([nb, d]); }
    }
  }
  return out;
}
function flood(start, key, nets, side, extra, links) {
  const id = nets.length, net = Object.assign({ m: [] }, extra);
  nets.push(net);
  const stack = [start];
  start[key] = id;
  while (stack.length) {
    const b = stack.pop();
    net.m.push(b);
    for (const [nb, d] of around(b)) {
      if (!side(b, d)) continue;
      if (nb[key] < 0 && side(nb, opp(d))) { nb[key] = id; stack.push(nb); }
    }
    const more = links && links.get(b);
    if (more) for (const nb of more) if (nb[key] < 0) { nb[key] = id; stack.push(nb); }
  }
}

// ── 본부 출구: 창고 물건을 컨베이어로 꺼낸다 ────────────
function hubOutTick(b, dt) {
  const front = at(b.x + DIRS[b.dir][0], b.y + DIRS[b.dir][1]);
  if (!b.fi) { b.st = 'idle'; return; }
  if (!front || front.t === 'hub') { b.st = 'full'; return; }   // 앞이 비었거나 본부를 향하면 내보내지 않는다
  const keep = b.kp || 0;
  if ((G.stock[b.fi] || 0) <= keep) { b.st = 'idle'; return; }
  b.p = Math.min(2, (b.p || 0) + dt * 2 * beltMul());
  if (b.p < 1) { b.st = 'work'; return; }
  if (insert(front, b.fi, b.dir)) {
    b.p -= 1;
    G.stock[b.fi]--;
    const e = G.extra || (G.extra = {});
    if (!e.withdrawn) e.withdrawn = {};
    e.withdrawn[b.fi] = (e.withdrawn[b.fi] || 0) + 1;
    b.st = 'work';
  } else b.st = 'full';
}

// ── 원격 창고 단말기 ─────────────────────────────────────
// mode 'in'(기본): 받은 물건을 창고로 / 'out': 고른 물건을 창고에서 꺼내 화살표 쪽으로
const termSpeed = b => (b.ad ? 16 : 8);
// 크레딧 고급 개조
function doAdvMod(b) {
  const m = ADV_MOD[b.t];
  if (!m || b.ad || ADV_MOD_HIDDEN) return '개조할 수 없어요';
  for (const k in m.cost) if ((G.stock[k] || 0) < m.cost[k]) return `${itemName(k)} ${m.cost[k].toLocaleString()}개가 필요해요`;
  for (const k in m.cost) G.stock[k] -= m.cost[k];
  b.ad = 1; stat('advmods');
  return null;
}
function terminalTick(b, dt) {
  const power = elecRatio(b);
  if (power <= 0) { b.st = 'nopower'; return; }
  if (b.mode !== 'out') { b.st = 'work'; return; }
  const front = at(b.x + DIRS[b.dir][0], b.y + DIRS[b.dir][1]);
  if (!b.fi) { b.st = 'idle'; return; }
  if (!front || front.t === 'hub' || front.t === 'terminal') { b.st = 'full'; return; }
  if ((G.stock[b.fi] || 0) <= (b.kp || 0)) { b.st = 'idle'; return; }
  b.p = Math.min(2, (b.p || 0) + dt * termSpeed(b) * power);
  if (b.p < 1) { b.st = 'work'; return; }
  if (insert(front, b.fi, b.dir)) {
    b.p -= 1; G.stock[b.fi]--;
    const e = G.extra || (G.extra = {});
    if (!e.withdrawn) e.withdrawn = {};
    e.withdrawn[b.fi] = (e.withdrawn[b.fi] || 0) + 1;
    b.st = 'work';
  } else b.st = 'full';
}

// ── 굴착기 ───────────────────────────────────────────────
function excavatorOres(b) {
  const list = [];
  for (let dy = 0; dy < b.w; dy++) for (let dx = 0; dx < b.w; dx++) {
    const o = G.ore[idx(b.x + dx, b.y + dy)];
    if (o && ORE_ITEM[o]) list.push(ORE_ITEM[o]);
  }
  return list;
}
function excavatorTick(b, dt) {
  if (b.out.length && pushOut(b, b.out[0])) b.out.shift();
  if (b.out.length >= 6) { b.st = 'full'; return; }
  const ores = excavatorOres(b), power = elecRatio(b);
  if (!ores.length) { b.st = 'idle'; return; }
  if (power <= 0) { b.st = 'nopower'; return; }
  b.st = 'work';
  b.p += dt * Math.min(4.5, ores.length * 0.5) * power * lvMul(b);
  while (b.p >= 1 && b.out.length < 6) { b.p -= 1; b.rr = (b.rr + 1) % ores.length; b.out.push(ores[b.rr]); flowP(ores[b.rr]); }
}

// ── 순간이동 패드 ────────────────────────────────────────
function telepadTarget(b) {
  if (b.tgt) {
    const [x, y] = b.tgt.split(',').map(Number);
    const t = at(x, y);
    if (t && t.t === 'telepad' && t.mode === 'recv' && t !== b) return t;
  }
  let best = null, bd = 1e9;
  for (const o of G.list) if (o.t === 'telepad' && o.mode === 'recv' && o !== b) { const d = Math.hypot(o.x - b.x, o.y - b.y); if (d < bd) { best = o; bd = d; } }
  return best;
}
function telepadTick(b, dt) {
  const power = elecRatio(b);
  if (b.mode === 'recv') {
    if (b.out.length && pushOut(b, b.out[0])) b.out.shift();
    b.st = power > 0 ? (b.out.length ? 'work' : 'idle') : 'nopower';
    return;
  }
  const t = telepadTarget(b);
  if (!t || power <= 0) { b.st = 'nopower'; return; }
  b.p = Math.min(4, (b.p || 0) + dt * 4 * power);
  let moved = false;
  while (b.p >= 1 && b.out.length && t.out.length < 80) { t.out.push(b.out.shift()); b.p -= 1; moved = true; stat('teleports'); }
  b.st = moved || b.out.length ? 'work' : 'idle';
}

// ── 지하 컨베이어 ────────────────────────────────────────
const TUNNEL = 6;
function pairTunnels() {
  for (const b of G.list) {
    if (b.t !== 'ubelt') continue;
    b.pair = null;
    if (b.ro === 'out') continue;
    for (let k = 1; k <= TUNNEL; k++) {
      const t = at(b.x + DIRS[b.dir][0] * k, b.y + DIRS[b.dir][1] * k);
      if (t && t.t === 'ubelt' && t.dir === b.dir) { if (t.ro === 'out') b.pair = t; break; }
    }
  }
}
// 새로 놓는 지하 컨베이어가 출구가 될지: 뒤쪽 6칸 안에 짝 없는 같은 방향 입구가 있으면 출구
function tunnelRole(x, y, dir) {
  for (let k = 1; k <= TUNNEL; k++) {
    const t = at(x - DIRS[dir][0] * k, y - DIRS[dir][1] * k);
    if (t && t.t === 'ubelt' && t.dir === dir) return t.ro === 'out' ? 'in' : 'out';
  }
  return 'in';
}

const kinNet = b => G.kin[b.kn];
const elecNet = b => G.elec[b.en];
const kinOk = b => { const n = kinNet(b); return !!(n && n.ok); };
// 회전 속도 배율 (변속기로 바뀐다). 멈췄으면 0
const kinSpeed = b => { const n = kinNet(b); return n && n.ok ? Math.min(8, n.speed || 1) : 0; };
const BASE_RPM = 32;

// ── 변속기: 회전력 네트워크끼리 비율로 잇는다 ───────────
// 변속기 뒤쪽 네트워크(a) → 앞쪽 네트워크(b), 속도 b = a × 비율. 이어진 네트워크 묶음(group)이 한 번에 과부하를 따진다.
let KIN_EDGES = [], KIN_GROUPS = [];
const SOURCE_T = new Set(['waterwheel', 'windmill', 'steam']);
function buildKinGroups() {
  KIN_EDGES = [];
  for (const n of G.kin) { n.loop = false; n.hasSrc = n.m.some(b => SOURCE_T.has(b.t)); }
  for (const s of G.list) {
    if (s.t !== 'shifter') continue;
    s.ka = -1; s.kb = -1;
    const back = at(s.x - DIRS[s.dir][0], s.y - DIRS[s.dir][1]);
    const front = at(s.x + DIRS[s.dir][0], s.y + DIRS[s.dir][1]);
    if (back && kinSide(back, s.dir)) s.ka = back.kn;
    if (front && kinSide(front, opp(s.dir))) s.kb = front.kn;
    const r = s.rt || 2;
    if (s.ka >= 0 && s.kb >= 0) {
      if (s.ka === s.kb) { if (r !== 1) G.kin[s.ka].loop = true; }
      else KIN_EDGES.push({ a: s.ka, b: s.kb, r });
    }
  }
  const parent = G.kin.map((_, i) => i);
  const find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
  for (const e of KIN_EDGES) parent[find(e.a)] = find(e.b);
  const map = new Map();
  G.kin.forEach((n, i) => { const r = find(i); if (!map.has(r)) map.set(r, { nets: [], edges: [] }); map.get(r).nets.push(i); n.grp = r; });
  for (const e of KIN_EDGES) map.get(find(e.a)).edges.push(e);
  KIN_GROUPS = [...map.values()];
}
function kinGroupTick(dt) {
  for (const g of KIN_GROUPS) {
    const nets = g.nets.map(i => G.kin[i]);
    let conflict = nets.some(n => n.loop);
    const sp = new Map();
    if (g.edges.length) {
      // 동력원이 있는 네트워크를 속도 1로 두고 비율을 따라 퍼뜨린다
      const queue = [];
      for (const i of g.nets) if (G.kin[i].hasSrc && !sp.has(i)) { sp.set(i, 1); queue.push(i); break; }
      if (!queue.length) { sp.set(g.nets[0], 1); queue.push(g.nets[0]); }
      while (queue.length) {
        const i = queue.shift(), v = sp.get(i);
        for (const e of g.edges) {
          let j = -1, w = 0;
          if (e.a === i) { j = e.b; w = v * e.r; } else if (e.b === i) { j = e.a; w = v / e.r; }
          if (j < 0) continue;
          if (sp.has(j)) { if (Math.abs(sp.get(j) - w) > 1e-6) conflict = true; }
          else { sp.set(j, w); queue.push(j); }
        }
      }
      for (const i of g.nets) if (G.kin[i].hasSrc && Math.abs((sp.get(i) || 1) - 1) > 1e-6) conflict = true;
    }
    let cap = 0, eff = 0;
    for (const i of g.nets) { const n = G.kin[i]; n.speed = sp.get(i) || 1; cap += n.cap; eff += n.load * n.speed; }
    const ok = !conflict && cap > 0 && eff <= cap;
    for (const i of g.nets) {
      const n = G.kin[i];
      n.ok = ok; n.conflict = conflict; n.gcap = cap; n.geff = eff; n.multi = g.nets.length > 1;
      if (ok) n.ang += dt * 2.6 * Math.min(4, n.speed);
    }
  }
}
const elecRatio = b => { const n = elecNet(b); return n ? n.ratio : 0; };
const fluidNet = b => G.fl[b.fn];
const waterRatio = b => { const n = fluidNet(b); return n && n.use ? n.ratio : 0; };
const oilNet = b => G.oil[b.on];
const oilRatio = b => { const n = oilNet(b); return n ? n.ratio : 0; };

function capOf(b) {
  const m = lvMul(b);
  if (b.t === 'waterwheel') return b.water ? Math.round(BUILD.waterwheel.cap * m * wxMul('ww')) : 0;
  if (b.t === 'windmill') return Math.round(BUILD.windmill.cap * m * wxMul('wm'));
  if (b.t === 'steam') return b.burn > 0 ? Math.round(BUILD.steam.cap * m * (1 + 0.5 * waterRatio(b))) : 0;
  return BUILD[b.t].cap || 0;
}

// ── 화물 레일 ────────────────────────────────────────────
// 싣는 역에서 레일을 따라가 처음 만나는 내리는 역까지의 경로를 찾는다.
function buildRailPaths() {
  for (const b of G.list) {
    if (b.t !== 'station') continue;
    b.path = null; b.dest = null;
    if (b.mode !== 'load') continue;
    const prev = new Map(), start = idx(b.x, b.y);
    const queue = [];
    for (let d = 0; d < 4; d++) {
      const nx = b.x + DIRS[d][0], ny = b.y + DIRS[d][1];
      const nb = at(nx, ny);
      if (nb && nb.t === 'rail') { prev.set(idx(nx, ny), start); queue.push(nb); }
    }
    let found = null;
    while (queue.length && !found) {
      const r = queue.shift();
      for (let d = 0; d < 4 && !found; d++) {
        const nx = r.x + DIRS[d][0], ny = r.y + DIRS[d][1], ni = idx(nx, ny) ;
        const nb = at(nx, ny);
        if (!nb || prev.has(ni) || ni === start) continue;
        if (nb.t === 'rail') { prev.set(ni, idx(r.x, r.y)); queue.push(nb); }
        else if (nb.t === 'station' && nb.mode === 'unload') { prev.set(ni, idx(r.x, r.y)); found = nb; }
      }
    }
    if (!found) { if (b.cart && b.cart.s > 0) resetCart(b); continue; }
    const path = [];
    for (let i = idx(found.x, found.y); i !== start; i = prev.get(i)) path.push([i % G.W, Math.floor(i / G.W)]);
    path.push([b.x, b.y]);
    path.reverse();
    b.path = path; b.dest = found;
    if (!b.cart) b.cart = { s: 0, dir: 0, items: [], wait: 0 };
    if (b.cart.s > path.length - 1) b.cart.s = path.length - 1;
  }
}
function resetCart(b) {
  if (!b.cart) return;
  for (const it of b.cart.items) { if (b.out.length < BUILD.station.store) b.out.push(it); else refund(it, 1); }
  b.cart = { s: 0, dir: 0, items: [], wait: 0 };
}
function stationTick(b, dt) {
  if (b.mode === 'unload') {
    if (b.out.length && pushOut(b, b.out[0])) b.out.shift();
    b.st = b.out.length ? 'work' : 'idle';
    return;
  }
  const c = b.cart;
  if (!b.path || !c) { b.st = 'nopower'; return; }
  const last = b.path.length - 1;
  if (c.dir === 0) {
    c.wait += dt;
    if (b.out.length >= 20 || (b.out.length > 0 && c.wait > 8)) {
      c.items = b.out.splice(0, 40); c.dir = 1; c.wait = 0;
    }
    b.st = c.dir ? 'work' : 'idle';
    return;
  }
  b.st = 'work';
  c.s += c.dir * dt * 5;
  if (c.dir > 0 && c.s >= last) {
    c.s = last;
    const dest = b.dest;
    while (c.items.length && dest.out.length < BUILD.station.store) dest.out.push(c.items.shift());
    if (!c.items.length) { c.dir = -1; stat('trips'); }
  } else if (c.dir < 0 && c.s <= 0) {
    c.s = 0; c.dir = 0; c.wait = 0;
  }
}

// ── 아이템 이동 ──────────────────────────────────────────
function recipeList(b) {
  const def = BUILD[b.t];
  if (!def.recipes) return [];
  return def.choose ? [recipeById(def.recipes, b.rec)] : RECIPES[def.recipes];
}

function acceptsItem(b, item) {
  const def = BUILD[b.t];
  if (b.t === 'station' && b.mode !== 'load') return false;
  if (b.t === 'droneport') return droneAccepts(b, item) ? 'store' : false;
  if (b.t === 'launchpad') return ROCKET[item] && (b.inv[item] || 0) < ROCKET[item] ? 'inv' : false;
  if (def.store) return b.out.length < def.store ? 'store' : false;
  if (b.t === 'telepad') return b.mode === 'send' && b.out.length < 40 ? 'store' : false;
  if (def.fuel && item === (def.fuelItem || 'coal')) {
    // 연료가 레시피 재료이기도 하면(예: 석탄을 재료로도 쓰는 기계) 연료가 8 넘게 차 있을 때 재료 칸부터 채운다
    const asIn = def.recipes && recipeList(b).find(r => r.in[item]);
    if (asIn && b.fuel >= Math.min(8, def.fuelCap || 8) && (b.inv[item] || 0) < Math.max(asIn.in[item] * 2, 4)) return 'inv';
    if (b.fuel < (def.fuelCap || 8)) return 'fuel';
    if (!def.recipes) return false;
  }
  for (const r of recipeList(b)) {
    if (r.in[item]) {
      const cap = Math.max(r.in[item] * 2, 4);
      return (b.inv[item] || 0) < cap ? 'inv' : false;
    }
  }
  return false;
}

// fromDir: 물건이 이동하는 방향 (보내는 쪽 → 받는 쪽)
function insert(t, item, fromDir) {
  switch (t.t) {
    case 'terminal':
      if (t.mode === 'out' || elecRatio(t) <= 0) return false;
      deliver(item); stat('terminal'); return true;
    case 'belt': case 'fastbelt': case 'ultrabelt':
      if (t.item || t.dir === opp(fromDir)) return false;
      t.item = item; t.p = 0; t.from = fromDir; return true;
    case 'manifold':
      if (t.item || t.dir !== fromDir) return false;   // 뒤에서만 받는다
      t.item = item; t.p = 0; t.from = fromDir; t.tg = -1; return true;
    case 'ubelt':
      if (t.ro === 'out' || t.item || fromDir === opp(t.dir)) return false;
      t.item = item; t.p = 0; t.from = fromDir; return true;
    case 'crossbelt': {
      const k = (fromDir & 1) ? 'xv' : 'xh';
      if (t[k]) return false;
      t[k] = { it: item, d: fromDir, p: 0 };
      return true;
    }
    case 'splitter': case 'filter':
      if (t.item) return false;
      t.item = item; t.p = 0; t.from = fromDir; return true;
    case 'hub':
      deliver(item); return true;
    default: {
      const how = acceptsItem(t, item);
      if (how === 'fuel') { t.fuel++; return true; }
      if (how === 'inv') { t.inv[item] = (t.inv[item] || 0) + 1; return true; }
      if (how === 'store') { t.out.push(item); return true; }
      return false;
    }
  }
}

// 같은 종류의 기계가 나란히 붙어 있으면 그 기계들을 통과해서 너머로 내보낸다
// 물건을 받아 옮기는 물류 블럭: 앞에 있으면 꽉 찼어도 넘지 않고 기다린다
const LOGI_T = new Set(['belt', 'fastbelt', 'ultrabelt', 'terminal', 'crossbelt', 'ubelt', 'manifold', 'splitter', 'filter', 'chest', 'bigchest', 'hub',
  'station', 'droneport', 'telepad']);
// 이 건물이 (지금은 꽉 찼더라도) 이 물건을 받는 건물인지
function usesItem(t, item) {
  const def = BUILD[t.t];
  if (def.fuel && item === (def.fuelItem || 'coal')) return true;
  if (t.t === 'launchpad') return !!ROCKET[item];
  return recipeList(t).some(r => r.in[item]);
}
// 기계의 출력은 앞쪽 블럭을 넘어서, 그 물건을 받는 첫 블럭에 들어간다 (최대 16칸)
function pushOut(b, item) {
  const s = b.w || 1;
  let x = b.x + (s >> 1), y = b.y + (s >> 1);
  const lim = Math.max(G.W, G.H);   // 같은 기계 줄은 길이 제한 없이 넘어간다(지도 끝까지)
  for (let k = 0; k < lim; k++) {
    x += DIRS[b.dir][0]; y += DIRS[b.dir][1];
    const t = at(x, y);
    if (t === b) continue;                 // 큰 건물은 자기 칸을 지나 바깥으로
    if (!t) return false;
    if (LOGI_T.has(t.t)) return insert(t, item, b.dir);           // 물류 블럭: 넣거나 기다림
    if (usesItem(t, item)) return insert(t, item, b.dir);         // 재료로 쓰는 기계: 넣거나 기다림
    if (t.t === b.t) continue;                                    // 같은 기계 줄은 넘어간다
    if (handlesItems(t)) return false;                            // 다른 기계는 넘지 않고 기다린다(엉뚱한 라인으로 튀지 않게)
    // 물건을 다루지 않는 블럭(축·전선·전신주·파이프·장식 등)은 넘어간다
  }
  return false;
}
// 물건을 받거나 내보내는 건물인지 (넘어가면 안 되는 기계)
function handlesItems(t) {
  const def = BUILD[t.t];
  return !!(def.recipes || def.fuel || def.store || def.out || LOGI_T.has(t.t) || t.t === 'launchpad');
}

function deliver(item) {
  G.stock[item] = (G.stock[item] || 0) + 1;
  // 본부 출구로 꺼낸 물건이 돌아온 것이면 납품으로 세지 않는다
  const wd = G.extra && G.extra.withdrawn;
  if (wd && wd[item] > 0) { wd[item]--; return; }
  G.delivered[item] = (G.delivered[item] || 0) + 1;
  G.rate.cur[item] = (G.rate.cur[item] || 0) + 1;
  checkGoal();
}

// 최근 1분 동안의 분당 납품량
// buckets: 최근 몇 칸(10초씩)으로 잴지. 목표 속도는 30초(3칸)로 재서 한꺼번에 쏟아붓는 걸로는 못 채운다
function ratePerMin(item, buckets) {
  let n = G.rate.cur[item] || 0;
  const recent = G.rate.buckets.slice(-(buckets || 6));
  for (const b of recent) n += b[item] || 0;
  const span = recent.length * 10 + G.rate.t;
  return span > 10 ? n * 60 / span : 0;
}

// ── 수동 작업 (막혔을 때 탈출구) ──────────────────────────
function manualMine(x, y) {
  const o = G.ore[idx(x, y)];
  if (!o || !ORE_ITEM[o] || o === CRYSTAL || at(x, y)) return null;
  refund(ORE_ITEM[o], 1);
  stat('mined');
  G.fx.push({ x: x * TS + TS / 2, y: y * TS + TS / 2, txt: `+1 ${itemName(ORE_ITEM[o])}`, t: 0 });
  return ORE_ITEM[o];
}

function manualSmelt(ore, ingot) {
  if ((G.stock[ore] || 0) < 2) return false;
  G.stock[ore] -= 2;
  refund(ingot, 1);
  return true;
}

// ── 시뮬레이션 한 틱 ─────────────────────────────────────
function findRecipe(b) {
  for (const r of recipeList(b)) {
    let ok = true;
    for (const k in r.in) if ((b.inv[k] || 0) < r.in[k]) { ok = false; break; }
    if (ok) return r;
  }
  return null;
}

function machineTick(b, dt, speed) {
  if (b.out.length && pushOut(b, b.out[0])) b.out.shift();
  const def = BUILD[b.t];
  // 레시피가 바뀌어 더는 안 쓰는 재료가 남아 있으면 창고로 돌려보낸다 (설치한 기계를 손대지 않아도 되게)
  if (def.recipes && !b.cur) {
    const used = new Set();
    for (const r of recipeList(b)) for (const k in r.in) used.add(k);
    for (const k in b.inv) if (b.inv[k] > 0 && !used.has(k)) { refund(k, b.inv[k]); delete b.inv[k]; }
  }
  if (!b.cur) {
    if (b.out.length >= 4) { b.st = 'full'; return; }
    const r = findRecipe(b);
    if (!r) { b.st = 'idle'; return; }
    for (const k in r.in) { b.inv[k] -= r.in[k]; flowC(k, r.in[k]); }
    b.cur = { in: r.in, out: r.out, t: r.t };
    b.p = 0;
  }
  if (b.t === 'furnace' || b.t === 'blastfurnace') {
    shareFuel(b, dt);
    const pw = b.t === 'blastfurnace' ? speed : 1;   // 아크로는 전극 + 전력
    if (b.burn <= 0 && b.fuel > 0 && pw > 0) { b.fuel--; flowC(def.fuelItem || 'coal'); b.burn += def.fuel * fuelMul(); }
    speed = b.burn > 0 ? pw : 0;
    if (speed > 0) b.burn = Math.max(0, b.burn - dt);
    if (!speed) { b.st = b.burn > 0 || b.fuel > 0 ? 'nopower' : 'nofuel'; return; }
  }
  if (speed <= 0) { b.st = 'nopower'; return; }
  b.st = 'work';
  b.p += dt * speed * (def.mul || 1) * lvMul(b) / b.cur.t;
  if (b.p >= 1) {
    for (const k in b.cur.out) { for (let i = 0; i < b.cur.out[k]; i++) b.out.push(k); flowP(k, b.cur.out[k]); }
    b.cur = null; b.p = 0;
  }
}

function drillTick(b, dt, speed) {
  if (b.out.length && pushOut(b, b.out[0])) b.out.shift();
  if (b.out.length >= 3) { b.st = 'full'; return; }
  if (speed <= 0) { b.st = 'nopower'; return; }
  b.st = 'work';
  b.p += dt * speed * BUILD[b.t].rate * lvMul(b);
  if (b.p >= 1) { b.p -= 1; const it = ORE_ITEM[G.ore[idx(b.x, b.y)]]; b.out.push(it); flowP(it); }
}

function burnerTick(b, dt, active) {
  shareFuel(b, dt);
  if (active) {
    if (b.burn <= 0 && b.fuel > 0) { b.fuel--; flowC(BUILD[b.t].fuelItem || 'coal'); b.burn += BUILD[b.t].fuel * fuelMul(); }
    if (b.burn > 0) b.burn = Math.max(0, b.burn - dt);
  }
  b.st = b.burn > 0 ? 'work' : (b.fuel > 0 ? 'idle' : 'nofuel');
}

function routeTick(b, dt) {
  if (!b.item) return;
  b.p += dt * 4;
  if (b.p < 1) return;
  b.p = 1;
  const back = opp(b.from);
  let order;
  if (b.t === 'filter') {
    order = (b.fi && b.item === b.fi) || !b.fi ? [b.dir] : (b.rr & 1 ? [(b.dir + 3) & 3, (b.dir + 1) & 3] : [(b.dir + 1) & 3, (b.dir + 3) & 3]);
  } else {
    order = [0, 1, 2, 3].map(k => (b.rr + k) & 3);
  }
  for (const d of order) {
    if (d === back) continue;
    const nb = at(b.x + DIRS[d][0], b.y + DIRS[d][1]);
    // 컨베이어는 분배기에서 멀어지는 방향일 때만 넣는다(옆을 지나가는 다른 라인에 섞이지 않게)
    if (nb && isBeltT(nb.t) && nb.dir !== d) continue;
    if (nb && insert(nb, b.item, d)) {
      b.item = null; b.p = 0;
      b.rr = b.t === 'filter' ? b.rr + 1 : (d + 1) & 3;
      return;
    }
  }
}

function tick(dt) {
  G.time += dt;
  G.playTime += dt;
  if (G.dirty) rebuildNets();
  featureTick(dt);

  for (const n of G.oil) {
    n.sup = 0; n.use = 0;
    for (const b of n.m) {
      if (b.t === 'pumpjack' && kinOk(b)) n.sup += BUILD.pumpjack.crude * lvMul(b) * kinSpeed(b);
      if (b.t === 'refinery') n.use += BUILD.refinery.burnOil;
    }
    n.ratio = n.use ? Math.min(1, n.sup / n.use) : (n.sup > 0 ? 1 : 0);
  }
  for (const n of G.fl) {
    n.sup = 0; n.use = 0;
    for (const b of n.m) {
      if (b.t === 'pump' && b.water) n.sup += BUILD.pump.pump * lvMul(b);
      if (BUILD[b.t].drink && (b.t !== 'steam' && b.t !== 'coalgen' && b.t !== 'turbine' || b.burn > 0)) n.use += BUILD[b.t].drink;
    }
    n.ratio = n.use ? Math.min(1, n.sup / n.use) : (n.sup > 0 ? 1 : 0);
  }

  for (const n of G.kin) {
    n.cap = 0; n.load = 0;
    for (const b of n.m) { n.cap += capOf(b); n.load += BUILD[b.t].load || 0; }
  }
  kinGroupTick(dt);
  for (const n of G.elec) {
    n.gen = 0; n.use = 0;
    for (const b of n.m) {
      if (b.t === 'dynamo' && kinOk(b)) n.gen += Math.round(BUILD.dynamo.gen * lvMul(b) * kinSpeed(b));
      if (b.t === 'fusion' && b.burn > 0) n.gen += Math.round(BUILD.fusion.gen * lvMul(b));
      if (b.t === 'turbine' && b.burn > 0) n.gen += Math.round(BUILD.turbine.gen * lvMul(b) * waterRatio(b));
      if (b.t === 'coalgen' && b.burn > 0) n.gen += Math.round(BUILD.coalgen.gen * lvMul(b) * (1 + 0.5 * waterRatio(b)));
      n.use += BUILD[b.t].use || 0;
    }
    // 축전기: 남으면 충전, 모자라면 방전
    const banks = n.m.filter(b => b.t === 'accu');
    n.flow = 0;
    if (banks.length) {
      const room = b => BUILD.accu.bank * lvMul(b) - (b.chg || 0);
      if (n.gen >= n.use) {
        let spare = (n.gen - n.use) * dt;
        for (const b of banks) {
          const add = Math.max(0, Math.min(BUILD.accu.rate * lvMul(b) * dt, spare / banks.length, room(b)));
          b.chg = (b.chg || 0) + add; n.flow += add / dt;
        }
      } else {
        let need = (n.use - n.gen) * dt;
        for (const b of banks) {
          const take = Math.max(0, Math.min(BUILD.accu.rate * lvMul(b) * dt, b.chg || 0, need));
          b.chg = (b.chg || 0) - take; need -= take; n.flow -= take / dt;
        }
      }
    }
    const supply = n.gen + Math.max(0, -n.flow);
    n.ratio = n.use ? Math.min(1, supply / n.use) : 1;
  }

  for (const b of G.list) {
    switch (b.t) {
      case 'belt': case 'fastbelt': case 'ultrabelt':
        if (b.item) {
          b.p += dt * BUILD[b.t].speed * beltMul();
          if (b.p >= 1) {
            b.p = 1;
            const nb = at(b.x + DIRS[b.dir][0], b.y + DIRS[b.dir][1]);
            if (nb && insert(nb, b.item, b.dir)) { b.item = null; b.p = 0; }
          }
        }
        break;
      case 'splitter': case 'filter': routeTick(b, dt); break;
      case 'manifold': manifoldTick(b, dt); break;
      case 'ubelt':
        if (b.item) {
          b.p += dt * BUILD.ubelt.speed * beltMul();
          if (b.p >= 1) {
            b.p = 1;
            if (b.ro === 'out') {
              const nb = at(b.x + DIRS[b.dir][0], b.y + DIRS[b.dir][1]);
              if (nb && insert(nb, b.item, b.dir)) { b.item = null; b.p = 0; }
            } else if (b.pair && !b.pair.item) {
              b.pair.item = b.item; b.pair.p = 0; b.pair.from = b.dir; b.item = null; b.p = 0;
            }
          }
        }
        break;
      case 'crossbelt':
        for (const k of ['xh', 'xv']) {
          const l = b[k];
          if (!l) continue;
          l.p += dt * BUILD.crossbelt.speed * beltMul();
          if (l.p >= 1) {
            l.p = 1;
            const nb = at(b.x + DIRS[l.d][0], b.y + DIRS[l.d][1]);
            if (nb && nb !== b && insert(nb, l.it, l.d)) b[k] = null;
          }
        }
        break;
      case 'chest': case 'bigchest':
        if (b.out.length && pushOut(b, b.out[0])) b.out.shift();
        break;
      case 'drill': drillTick(b, dt, kinSpeed(b)); break;
      case 'edrill': case 'laser': drillTick(b, dt, elecRatio(b)); break;
      case 'resonator': case 'charger': case 'qasm': machineTick(b, dt, elecRatio(b)); break;
      case 'fusion': { const n = elecNet(b); burnerTick(b, dt, !!(n && n.use > 0)); break; }
      case 'telepad': telepadTick(b, dt); break;
      case 'hubout': hubOutTick(b, dt); break;
      case 'terminal': terminalTick(b, dt); break;
      case 'excavator': excavatorTick(b, dt); break;
      case 'turbine': { const n = elecNet(b); burnerTick(b, dt, !!(n && n.use > 0)); if (b.st === 'work' && waterRatio(b) <= 0) b.st = 'nopower'; break; }
      case 'crusher': case 'press': machineTick(b, dt, kinSpeed(b)); break;
      case 'furnace': if (!b.cur) shareFuel(b, dt); machineTick(b, dt, 1); break;
      case 'blastfurnace': if (!b.cur) shareFuel(b, dt); machineTick(b, dt, elecRatio(b)); break;
      case 'efurnace': case 'assembler': case 'alloy': machineTick(b, dt, elecRatio(b)); break;
      case 'steam': { const n = kinNet(b); burnerTick(b, dt, !!(n && n.load > 0)); break; }
      case 'coalgen': { const n = elecNet(b); burnerTick(b, dt, !!(n && n.use > 0)); break; }
      case 'dynamo': b.st = kinOk(b) ? 'work' : 'nopower'; break;
      case 'mixer': machineTick(b, dt, kinSpeed(b) * waterRatio(b)); break;
      case 'accu': { const n = elecNet(b); b.st = n && n.flow > 0.5 ? 'work' : (n && n.flow < -0.5 ? 'full' : 'idle'); break; }
      case 'shifter': { const a = G.kin[b.ka], c = G.kin[b.kb]; b.st = a && c ? (a.ok ? 'work' : 'nopower') : 'idle'; break; }
      case 'pump': { const n = fluidNet(b); b.st = !b.water ? 'nopower' : (n && n.use > 0 ? 'work' : 'idle'); break; }
      case 'station': stationTick(b, dt); break;
      case 'droneport': dronePortTick(b, dt); break;
      case 'pumpjack': b.st = kinOk(b) ? (oilNet(b) && oilNet(b).use > 0 ? 'work' : 'idle') : 'nopower'; break;
      case 'refinery': machineTick(b, dt, elecRatio(b) * oilRatio(b)); break;
      case 'launchpad': launchTick(b, dt); break;
      case 'lamp': b.st = elecRatio(b) > 0 ? 'work' : 'nopower'; break;
    }
  }

  flowTick(dt);
  // 납품 속도 집계 (10초 칸 6개)
  G.rate.t += dt;
  if (G.rate.t >= 10) {
    G.rate.buckets.push(G.rate.cur);
    if (G.rate.buckets.length > 30) G.rate.buckets.shift();
    G.rate.cur = {}; G.rate.t = 0;
  }

  for (const f of G.fx) f.t += dt;
  if (G.fx.length) G.fx = G.fx.filter(f => f.t < 1.2);
}
