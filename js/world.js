'use strict';
// ── 게임 상태 · 지도 · 시뮬레이션 ─────────────────────────
const G = {
  W: 72, H: 72, seed: 1,
  terrain: null, ore: null, grid: null, list: [],
  stock: {}, delivered: {}, base: {}, gi: 0, unlocked: new Set(),
  kin: [], elec: [], dirty: true, time: 0, fx: [],
  onGoal: null, onChange: null,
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

// ── 지도 생성 ────────────────────────────────────────────
function genMap(seed) {
  const W = G.W, H = G.H, rnd = mulberry32(seed);
  G.terrain = new Uint8Array(W * H);
  G.ore = new Uint8Array(W * H);
  const hub = 36;

  // 본부 동쪽을 흐르는 강
  const p1 = rnd() * 6.28, p2 = rnd() * 6.28;
  for (let y = 0; y < H; y++) {
    const cx = Math.round(45 + 3 * Math.sin(y / 6 + p1) + 1.4 * Math.sin(y / 2.6 + p2));
    const w = 2 + (Math.sin(y / 4 + p2) > 0.6 ? 1 : 0);
    for (let x = cx; x < cx + w; x++) if (inMap(x, y)) G.terrain[idx(x, y)] = 1;
  }
  // 연못 두 개
  for (let k = 0; k < 2; k++) {
    const px = 8 + Math.floor(rnd() * 20) + (k ? 0 : 40), py = 8 + Math.floor(rnd() * 56);
    blob(px, py, 2.2 + rnd() * 1.5, rnd, (i) => { G.terrain[i] = 1; });
  }
  const orePatch = (x, y, r, type) => blob(x, y, r, rnd, (i) => { if (!G.terrain[i]) G.ore[i] = type; });

  // 본부 근처 시작 광맥
  orePatch(27, 30, 3.0, 1);   // 철
  orePatch(29, 43, 2.5, 3);   // 석탄
  orePatch(22, 37, 2.4, 2);   // 구리
  orePatch(37, 27, 2.2, 4);   // 암반
  // 먼 곳 광맥
  let placed = 0, guard = 0;
  while (placed < 22 && guard++ < 500) {
    const x = 3 + Math.floor(rnd() * (W - 6)), y = 3 + Math.floor(rnd() * (H - 6));
    if (Math.hypot(x - hub, y - hub) < 14) continue;
    orePatch(x, y, 2 + rnd() * 2.6, 1 + Math.floor(rnd() * 4));
    placed++;
  }
  // 본부 자리 비우기
  for (let y = hub - 2; y <= hub + 2; y++) for (let x = hub - 2; x <= hub + 2; x++) {
    G.ore[idx(x, y)] = 0; G.terrain[idx(x, y)] = 0;
  }
}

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

// ── 새 게임 ──────────────────────────────────────────────
function newGame(seed) {
  G.seed = seed;
  genMap(seed);
  G.grid = new Array(G.W * G.H).fill(null);
  G.list = [];
  G.stock = { iron_ingot: 60, stone: 50 };
  G.delivered = {}; G.base = {}; G.gi = 0;
  G.unlocked = new Set(START_UNLOCK);
  G.time = 0; G.fx = []; G.dirty = true;
  placeHub();
}

function placeHub() {
  const hub = makeB('hub', 35, 35, 0);
  hub.w = 3;
  for (let y = 35; y < 38; y++) for (let x = 35; x < 38; x++) G.grid[idx(x, y)] = hub;
  G.list.push(hub);
  G.hub = hub;
}

function makeB(t, x, y, dir) {
  return { t, x, y, dir, inv: {}, out: [], p: 0, cur: null, fuel: 0, burn: 0,
           item: null, from: dir, rr: 0, st: 'idle', rec: 0, kn: -1, en: -1 };
}

// ── 건설 / 철거 ──────────────────────────────────────────
function costText(cost) {
  return Object.entries(cost).map(([k, n]) => `${ITEMS[k].n} ${n}`).join(', ');
}

function canPlace(t, x, y) {
  if (!inMap(x, y)) return '지도 밖이에요';
  const i = idx(x, y);
  if (!G.unlocked.has(t)) return '아직 잠겨 있어요';
  if (G.terrain[i] === 1) return '물 위에는 지을 수 없어요';
  if (G.grid[i]) return '이미 건물이 있어요';
  if (t === 'drill' && !G.ore[i]) return '드릴은 광맥 위에 놓아야 해요';
  if (t === 'waterwheel' && !nearWater(x, y)) return '물레바퀴는 물 바로 옆에 놓아야 해요';
  const c = BUILD[t].cost;
  for (const k in c) if ((G.stock[k] || 0) < c[k]) return `재료 부족: ${ITEMS[k].n} ${c[k]}개 필요`;
  return null;
}

function build(t, x, y, dir) {
  const err = canPlace(t, x, y);
  if (err) return err;
  const c = BUILD[t].cost;
  for (const k in c) G.stock[k] -= c[k];
  const b = makeB(t, x, y, dir);
  G.grid[idx(x, y)] = b;
  G.list.push(b);
  G.dirty = true;
  return null;
}

function refund(item, n) { G.stock[item] = (G.stock[item] || 0) + n; }

function demolish(x, y) {
  const b = at(x, y);
  if (!b || b.t === 'hub') return null;
  const c = BUILD[b.t].cost;
  for (const k in c) refund(k, c[k]);
  for (const k in b.inv) refund(k, b.inv[k]);
  b.out.forEach(it => refund(it, 1));
  if (b.item) refund(b.item, 1);
  if (b.fuel) refund('coal', b.fuel);
  if (b.cur) for (const k in b.cur.in) refund(k, b.cur.in[k]);
  G.grid[idx(x, y)] = null;
  G.list.splice(G.list.indexOf(b), 1);
  G.dirty = true;
  return b;
}

// ── 동력망 계산 ──────────────────────────────────────────
function kinSide(b, d) {
  const def = BUILD[b.t];
  if (!def.kin) return false;
  if (b.t === 'shaft') return (d & 1) === (b.dir & 1);
  return true;
}
const elecSide = b => !!BUILD[b.t].elec;

function rebuildNets() {
  G.kin = []; G.elec = [];
  for (const b of G.list) { b.kn = -1; b.en = -1; }
  for (const b of G.list) {
    if (BUILD[b.t].kin && b.kn < 0) flood(b, 'kn', G.kin, kinSide, { ang: 0 });
    if (BUILD[b.t].elec && b.en < 0) flood(b, 'en', G.elec, elecSide, { ratio: 0 });
  }
  for (const b of G.list) if (b.t === 'waterwheel') b.water = nearWater(b.x, b.y);
  G.dirty = false;
}

function flood(start, key, nets, side, extra) {
  const id = nets.length, net = Object.assign({ m: [] }, extra);
  nets.push(net);
  const stack = [start];
  start[key] = id;
  while (stack.length) {
    const b = stack.pop();
    net.m.push(b);
    for (let d = 0; d < 4; d++) {
      if (!side(b, d)) continue;
      const nb = at(b.x + DIRS[d][0], b.y + DIRS[d][1]);
      if (nb && nb !== b && nb[key] < 0 && side(nb, opp(d))) { nb[key] = id; stack.push(nb); }
    }
  }
}

const kinNet = b => G.kin[b.kn];
const elecNet = b => G.elec[b.en];
const kinOk = b => { const n = kinNet(b); return !!(n && n.ok); };

function capOf(b) {
  if (b.t === 'waterwheel') return b.water ? BUILD.waterwheel.cap : 0;
  if (b.t === 'steam') return b.burn > 0 ? BUILD.steam.cap : 0;
  return BUILD[b.t].cap || 0;
}

// ── 아이템 이동 ──────────────────────────────────────────
function acceptsItem(b, item) {
  const def = BUILD[b.t];
  if (def.fuel && item === 'coal' && b.t !== 'efurnace') {
    if (b.fuel < 8) return 'fuel';
    if (b.t !== 'furnace') return false;
  }
  if (!def.recipes) return false;
  const list = def.choose ? [RECIPES[def.recipes][b.rec]] : RECIPES[def.recipes];
  for (const r of list) {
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
    case 'belt': case 'fastbelt':
      if (t.item || t.dir === opp(fromDir)) return false;
      t.item = item; t.p = 0; t.from = fromDir; return true;
    case 'splitter':
      if (t.item) return false;
      t.item = item; t.p = 0; t.from = fromDir; return true;
    case 'hub':
      deliver(item); return true;
    default: {
      const how = acceptsItem(t, item);
      if (how === 'fuel') { t.fuel++; return true; }
      if (how === 'inv') { t.inv[item] = (t.inv[item] || 0) + 1; return true; }
      return false;
    }
  }
}

function pushOut(b, item) {
  const t = at(b.x + DIRS[b.dir][0], b.y + DIRS[b.dir][1]);
  return !!t && t !== b && insert(t, item, b.dir);
}

function deliver(item) {
  G.stock[item] = (G.stock[item] || 0) + 1;
  G.delivered[item] = (G.delivered[item] || 0) + 1;
  checkGoal();
}

// ── 목표 ─────────────────────────────────────────────────
function goalProgress() {
  const g = GOALS[G.gi];
  if (!g) return null;
  return Object.entries(g.need).map(([k, n]) => ({
    k, n, have: Math.min(n, (G.delivered[k] || 0) - (G.base[k] || 0)),
  }));
}

function checkGoal() {
  const p = goalProgress();
  if (!p || !p.every(e => e.have >= e.n)) return;
  const g = GOALS[G.gi];
  g.unlock.forEach(u => G.unlocked.add(u));
  G.gi++;
  G.base = Object.assign({}, G.delivered);
  if (G.onGoal) G.onGoal(g);
}

// ── 수동 작업 (막혔을 때 탈출구) ──────────────────────────
function manualMine(x, y) {
  const o = G.ore[idx(x, y)];
  if (!o || at(x, y)) return null;
  refund(ORE_ITEM[o], 1);
  G.fx.push({ x: x * TS + TS / 2, y: y * TS + TS / 2, txt: `+1 ${ITEMS[ORE_ITEM[o]].n}`, t: 0 });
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
  const def = BUILD[b.t];
  const list = def.choose ? [RECIPES[def.recipes][b.rec]] : RECIPES[def.recipes];
  for (const r of list) {
    let ok = true;
    for (const k in r.in) if ((b.inv[k] || 0) < r.in[k]) { ok = false; break; }
    if (ok) return r;
  }
  return null;
}

function machineTick(b, dt, speed) {
  if (b.out.length && pushOut(b, b.out[0])) b.out.shift();
  const def = BUILD[b.t];
  if (!b.cur) {
    if (b.out.length >= 4) { b.st = 'full'; return; }
    const r = findRecipe(b);
    if (!r) { b.st = 'idle'; return; }
    for (const k in r.in) b.inv[k] -= r.in[k];
    b.cur = r; b.p = 0;
  }
  if (b.t === 'furnace') {
    if (b.burn <= 0 && b.fuel > 0) { b.fuel--; b.burn += def.fuel; }
    speed = b.burn > 0 ? 1 : 0;
    if (speed > 0) b.burn = Math.max(0, b.burn - dt);
    if (!speed) { b.st = 'nofuel'; return; }
  }
  if (speed <= 0) { b.st = 'nopower'; return; }
  b.st = 'work';
  b.p += dt * speed * (def.mul || 1) / b.cur.t;
  if (b.p >= 1) {
    for (const k in b.cur.out) for (let i = 0; i < b.cur.out[k]; i++) b.out.push(k);
    b.cur = null; b.p = 0;
  }
}

function drillTick(b, dt) {
  if (b.out.length && pushOut(b, b.out[0])) b.out.shift();
  if (b.out.length >= 3) { b.st = 'full'; return; }
  if (!kinOk(b)) { b.st = 'nopower'; return; }
  b.st = 'work';
  b.p += dt / 2;
  if (b.p >= 1) { b.p -= 1; b.out.push(ORE_ITEM[G.ore[idx(b.x, b.y)]]); }
}

function burnerTick(b, dt, active) {
  if (active) {
    if (b.burn <= 0 && b.fuel > 0) { b.fuel--; b.burn += BUILD[b.t].fuel; }
    if (b.burn > 0) b.burn = Math.max(0, b.burn - dt);
  }
  b.st = b.burn > 0 ? 'work' : (b.fuel > 0 ? 'idle' : 'nofuel');
}

function tick(dt) {
  G.time += dt;
  if (G.dirty) rebuildNets();

  for (const n of G.kin) {
    n.cap = 0; n.load = 0;
    for (const b of n.m) { n.cap += capOf(b); n.load += BUILD[b.t].load || 0; }
    n.ok = n.cap > 0 && n.load <= n.cap;
    if (n.ok) n.ang += dt * 2.6;
  }
  for (const n of G.elec) {
    n.gen = 0; n.use = 0;
    for (const b of n.m) {
      if (b.t === 'dynamo' && kinOk(b)) n.gen += BUILD.dynamo.gen;
      if (b.t === 'coalgen' && b.burn > 0) n.gen += BUILD.coalgen.gen;
      n.use += BUILD[b.t].use || 0;
    }
    n.ratio = n.use ? Math.min(1, n.gen / n.use) : 1;
  }

  for (const b of G.list) {
    switch (b.t) {
      case 'belt': case 'fastbelt':
        if (b.item) {
          b.p += dt * BUILD[b.t].speed;
          if (b.p >= 1) {
            b.p = 1;
            const nb = at(b.x + DIRS[b.dir][0], b.y + DIRS[b.dir][1]);
            if (nb && insert(nb, b.item, b.dir)) { b.item = null; b.p = 0; }
          }
        }
        break;
      case 'splitter':
        if (b.item) {
          b.p += dt * 4;
          if (b.p >= 1) {
            b.p = 1;
            for (let k = 0; k < 4; k++) {
              const d = (b.rr + k) & 3;
              if (d === opp(b.from)) continue;
              const nb = at(b.x + DIRS[d][0], b.y + DIRS[d][1]);
              if (nb && insert(nb, b.item, d)) { b.item = null; b.p = 0; b.rr = (d + 1) & 3; break; }
            }
          }
        }
        break;
      case 'drill': drillTick(b, dt); break;
      case 'crusher': case 'press': machineTick(b, dt, kinOk(b) ? 1 : 0); break;
      case 'furnace': machineTick(b, dt, 1); break;
      case 'efurnace': case 'assembler': {
        const n = elecNet(b);
        machineTick(b, dt, n ? n.ratio : 0);
        break;
      }
      case 'steam': { const n = kinNet(b); burnerTick(b, dt, !!(n && n.load > 0)); break; }
      case 'coalgen': { const n = elecNet(b); burnerTick(b, dt, !!(n && n.use > 0)); break; }
      case 'dynamo': b.st = kinOk(b) ? 'work' : 'nopower'; break;
    }
  }

  for (const f of G.fx) f.t += dt;
  if (G.fx.length) G.fx = G.fx.filter(f => f.t < 1.2);
}

// ── 저장 / 불러오기 ──────────────────────────────────────
const SAVE_KEY = 'autofac-save-v1';

function serialize() {
  return {
    v: 1, seed: G.seed, gi: G.gi, stock: G.stock, delivered: G.delivered, base: G.base,
    unlocked: [...G.unlocked],
    b: G.list.filter(b => b.t !== 'hub').map(b => {
      const o = { t: b.t, x: b.x, y: b.y, d: b.dir };
      if (b.item) { o.it = b.item; o.f = b.from; }
      if (Object.keys(b.inv).some(k => b.inv[k])) o.inv = b.inv;
      if (b.out.length) o.out = b.out;
      if (b.fuel) o.fu = b.fuel;
      if (b.burn) o.bu = b.burn;
      if (b.rec) o.r = b.rec;
      if (b.cur) { o.c = b.cur.in; }
      return o;
    }),
  };
}

function deserialize(s) {
  if (!s || s.v !== 1) return false;
  newGame(s.seed);
  G.gi = s.gi || 0;
  G.stock = s.stock || {}; G.delivered = s.delivered || {}; G.base = s.base || {};
  G.unlocked = new Set(s.unlocked || START_UNLOCK);
  for (const o of s.b || []) {
    if (!BUILD[o.t] || !inMap(o.x, o.y) || at(o.x, o.y)) continue;
    const b = makeB(o.t, o.x, o.y, o.d || 0);
    if (o.it) { b.item = o.it; b.from = o.f ?? b.dir; b.p = 0.5; }
    if (o.inv) b.inv = o.inv;
    if (o.out) b.out = o.out;
    b.fuel = o.fu || 0; b.burn = o.bu || 0; b.rec = o.r || 0;
    if (o.c) for (const k in o.c) b.inv[k] = (b.inv[k] || 0) + o.c[k];   // 진행 중이던 재료는 되돌려 넣기
    G.grid[idx(o.x, o.y)] = b;
    G.list.push(b);
  }
  G.dirty = true;
  return true;
}

function saveGame() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(serialize())); return true; } catch (e) { return false; }
}
function loadGame() {
  try { const raw = localStorage.getItem(SAVE_KEY); return raw ? deserialize(JSON.parse(raw)) : false; } catch (e) { return false; }
}
function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 저장소를 못 쓰는 환경 */ }
}
