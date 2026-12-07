'use strict';
// ── 저장 ─────────────────────────────────────────────────
// 저장 형식은 SAVE_FORMAT.md에 정리되어 있다. 형식 v2는 고정이며, 앞으로
// 콘텐츠를 늘려도 이 형식 안에서 해결한다(건물·아이템·레시피·목표는 문자열 키로만 저장).
//
// 저장 위치 세 곳:
//  1) 이 기기의 브라우저 저장소 (즉시, 10초마다, 앱을 닫을 때) + 직전 저장 백업 한 벌
//  2) 클라우드 (claude.ai 계정별 비공개 저장소, 1분마다) → 다른 기기에서 이어 하기
//  3) 백업 파일 / 저장 코드 (사용자가 직접 보관)

const SAVE_FORMAT = 'autofac-save';
const SAVE_V = 2;
const LS_KEY = 'autofac-save';
const LS_BAK = 'autofac-save-bak';
const LS_V1 = 'autofac-save-v1';

// ── 압축 도우미 ──────────────────────────────────────────
function rleEncode(arr) {
  const out = [];
  let v = arr[0], n = 0;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === v) n++;
    else { out.push(v, n); v = arr[i]; n = 1; }
  }
  out.push(v, n);
  return out;
}
function rleDecode(rle, len) {
  const a = new Uint8Array(len);
  let i = 0;
  for (let k = 0; k + 1 < rle.length && i < len; k += 2) {
    const v = rle[k] | 0, n = rle[k + 1] | 0;
    a.fill(v, i, Math.min(len, i + n));
    i += n;
  }
  return a;
}
const r3 = x => Math.round(x * 1000) / 1000;
const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
function cleanCounts(o) {
  const r = {};
  if (isObj(o)) for (const k in o) { const n = Math.floor(+o[k]); if (n > 0 && isFinite(n)) r[k] = n; }
  return r;
}

// ── 직렬화 ───────────────────────────────────────────────
function encodeBuilding(b) {
  const s = {};
  if (b.item) { s.it = b.item; s.f = b.from; s.p = r3(b.p); }
  const inv = cleanCounts(b.inv);
  if (Object.keys(inv).length) s.inv = inv;
  if (b.out.length) s.out = b.out.slice();
  if (b.fuel) s.fu = b.fuel;
  if (b.t === 'blastfurnace') s.fe = 1;   // 연료 칸이 전극(예전엔 석탄)
  if (b.burn) s.bu = r3(b.burn);
  if (b.rec) s.rec = b.rec;
  if (b.fi) s.fi = b.fi;
  if (b.kp) s.kp = b.kp;
  if (b.rr) s.rr = b.rr & 1023;
  if (b.cur) s.cur = { in: b.cur.in, out: b.cur.out, t: b.cur.t, p: r3(b.p) };
  if ((b.t === 'drill' || b.t === 'edrill') && b.p) s.p = r3(b.p);
  if (b.lv > 1) s.lv = b.lv;
  if (b.sh != null) s.sh = b.sh;
  if (b.lk) s.lk = b.lk;
  if (b.ro) s.ro = b.ro;
  if (b.cb) s.cb = 1;
  if (b.t === 'manifold') for (const k of ['wl', 'wr', 'we']) if (b[k] != null && b[k] !== 1) s[k] = b[k];
  if (b.t === 'shifter' && b.rt && b.rt !== 2) s.rt = b.rt;
  if (b.t === 'accu' && b.chg) s.cg = r3(b.chg);
  if (b.wi && b.wi.length) s.wi = b.wi.slice();
  if (b.t === 'crossbelt' && (b.xh || b.xv)) {
    s.xl = {};
    if (b.xh) s.xl.h = { it: b.xh.it, d: b.xh.d, p: r3(b.xh.p) };
    if (b.xv) s.xl.v = { it: b.xv.it, d: b.xv.d, p: r3(b.xv.p) };
  }
  if (b.t === 'telepad') { s.mode = b.mode; if (b.tgt) s.tgt = b.tgt; }
  if (b.t === 'terminal' && b.mode === 'out') s.mode = 'out';
  if (b.ad && ADV_MOD[b.t]) s.ad = 1;
  if (b.t === 'droneport') {
    s.mode = b.mode;
    if (b.tgt) s.tgt = b.tgt;
    const ds = (b.drones || []).filter(d => d.st !== 'home' || d.charge < 100 || d.items.length);
    if (ds.length) s.drones = (b.drones || []).map(d => ({ x: r3(d.x), y: r3(d.y), st: d.st, items: d.items.slice(), charge: r3(d.charge), tx: d.tx, ty: d.ty }));
  }
  if (b.t === 'station') {
    s.mode = b.mode;
    if (b.cart && (b.cart.s || b.cart.items.length)) s.cart = { s: r3(b.cart.s), dir: b.cart.dir, items: b.cart.items.slice(), wait: r3(b.cart.wait) };
  }
  const row = [b.t, b.x, b.y, b.dir];
  if (Object.keys(s).length) row.push(s);
  return row;
}

function serialize(camState) {
  if (typeof syncExtra === 'function') syncExtra();
  return {
    format: SAVE_FORMAT, v: SAVE_V,
    gameId: G.gameId, created: G.created, savedAt: G.savedAt || Date.now(), rev: G.rev,
    playTime: Math.round(G.playTime),
    map: { w: G.W, h: G.H, seed: G.seed, terrain: rleEncode(G.terrain), ore: rleEncode(G.ore) },
    hub: { x: G.hub.x, y: G.hub.y },
    stock: cleanCounts(G.stock),
    delivered: cleanCounts(G.delivered),
    goals: { done: [...G.done], cur: G.goalBase.id, base: cleanCounts(G.goalBase.base) },
    flags: G.flags, settings: G.settings,
    cam: camState || null,
    b: G.list.filter(b => b.t !== 'hub').map(encodeBuilding),
    orphans: G.orphans || [],
    extra: G.extra || {},
  };
}

// 저장 데이터를 게임에 적용한다. 형식 검사에 실패하면 예외를 던진다(호출하는 쪽에서 이전 상태로 되돌림).
function applySave(raw) {
  let s = raw;
  if (s && s.v === 1 && !s.format) s = migrateV1(s);
  if (!s || s.format !== SAVE_FORMAT) throw new Error('Autofac 저장 데이터가 아니에요');
  const m = s.map;
  if (!m || !(m.w > 0 && m.h > 0 && m.w <= 1024 && m.h <= 1024)) throw new Error('지도 정보가 없어요');
  if (!s.hub || !(s.hub.x >= 0 && s.hub.y >= 0 && s.hub.x + 3 <= m.w && s.hub.y + 3 <= m.h)) throw new Error('본부 위치가 잘못됐어요');

  // 여기부터 G를 바꾼다. 위의 검사를 통과하면 나머지는 관대하게 읽는다.
  G.W = m.w; G.H = m.h; G.seed = m.seed | 0;
  G.terrain = rleDecode(m.terrain || [], G.W * G.H);
  G.ore = rleDecode(m.ore || [], G.W * G.H);
  resetState();
  placeHub(s.hub.x, s.hub.y);
  G.gameId = String(s.gameId || Math.random().toString(36).slice(2, 10));
  G.created = +s.created || 0;
  G.savedAt = +s.savedAt || 0;
  G.rev = +s.rev || 0;
  G.playTime = +s.playTime || 0;
  G.stock = cleanCounts(s.stock);
  G.delivered = cleanCounts(s.delivered);
  const goals = isObj(s.goals) ? s.goals : {};
  G.done = new Set((Array.isArray(goals.done) ? goals.done : []).filter(x => typeof x === 'string'));
  G.goalBase = { id: typeof goals.cur === 'string' ? goals.cur : null, base: cleanCounts(goals.base) };
  G.flags = isObj(s.flags) ? s.flags : {};
  G.settings = isObj(s.settings) ? s.settings : {};
  G.extra = isObj(s.extra) ? s.extra : {};
  G.orphans = Array.isArray(s.orphans) ? s.orphans.slice() : [];

  loadBuildingRows(s.b);
  refreshUnlocks();
  initFeatures();
  G.dirty = true;
  return s;
}

// 건물 목록(저장 형식의 b 배열)을 지금 지도에 놓는다
function loadBuildingRows(rows) {
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!Array.isArray(row)) continue;
    const [t, x, y, d, st] = row;
    if (!BUILD[t] || t === 'hub') { G.orphans.push(row); continue; }   // 모르는 건물은 버리지 않고 보관
    const sz = (BUILD[t] && BUILD[t].size) || 1;
    let blocked = false;
    for (let dy = 0; dy < sz && !blocked; dy++) for (let dx = 0; dx < sz; dx++) if (!inMap(x + dx, y + dy) || at(x + dx, y + dy)) { blocked = true; break; }
    if (blocked) continue;
    const b = makeB(t, x | 0, y | 0, (d | 0) & 3);
    if (isObj(st)) {
      if (typeof st.it === 'string') { b.item = st.it; b.from = (st.f | 0) & 3; b.p = Math.min(1, +st.p || 0); }
      if (isObj(st.inv)) b.inv = cleanCounts(st.inv);
      if (Array.isArray(st.out)) b.out = st.out.filter(i => typeof i === 'string');
      b.fuel = Math.max(0, st.fu | 0);
      b.burn = Math.max(0, +st.bu || 0);
      if (b.t === 'blastfurnace' && !st.fe) { b.fuel = 0; b.burn = 0; }   // 석탄을 때던 첫 버전: 석탄을 전극으로 치지 않는다
      if (typeof st.rec === 'string') b.rec = st.rec;
      if (typeof st.fi === 'string') b.fi = st.fi;
      if (+st.kp > 0) b.kp = Math.min(1e6, +st.kp | 0);
      b.rr = st.rr | 0;
      if (isObj(st.cur) && isObj(st.cur.in) && isObj(st.cur.out) && +st.cur.t > 0) {
        b.cur = { in: cleanCounts(st.cur.in), out: cleanCounts(st.cur.out), t: +st.cur.t };
        b.p = Math.min(1, +st.cur.p || 0);
      } else if (!b.item && st.p) b.p = Math.min(1, +st.p || 0);
      if (st.lv) b.lv = Math.max(1, Math.min(3, st.lv | 0));
      if ((st.sh === 0 || st.sh === 1) && SHAFT_HOST.has(b.t)) b.sh = st.sh;
      if (typeof st.lk === 'string' && b.t === 'chaindrive') b.lk = st.lk;
      if ((st.ro === 'in' || st.ro === 'out') && b.t === 'ubelt') b.ro = st.ro;
      if (st.cb && !BUILD[b.t].elec) b.cb = true;
      if (b.t === 'manifold') for (const k of ['wl', 'wr', 'we']) if (st[k] != null) b[k] = Math.max(0, Math.min(9, st[k] | 0));
      if ([0.5, 1, 2, 4].includes(+st.rt) && b.t === 'shifter') b.rt = +st.rt;
      if (b.t === 'accu' && +st.cg > 0) b.chg = Math.min(+st.cg, 1e7);
      if (Array.isArray(st.wi) && b.t === 'pole') b.wi = st.wi.filter(k => typeof k === 'string');
      if (isObj(st.xl)) {
        const lane = o => isObj(o) && typeof o.it === 'string' ? { it: o.it, d: (o.d | 0) & 3, p: Math.min(1, +o.p || 0) } : null;
        b.xh = lane(st.xl.h); b.xv = lane(st.xl.v);
        if (b.xh && (b.xh.d & 1)) b.xh = null;
        if (b.xv && !(b.xv.d & 1)) b.xv = null;
      }
      if (b.t === 'station' && (st.mode === 'load' || st.mode === 'unload')) b.mode = st.mode;
      if (b.t === 'droneport' && ['send', 'recv', 'fuel'].includes(st.mode)) b.mode = st.mode;
      if (b.t === 'telepad' && ['send', 'recv'].includes(st.mode)) b.mode = st.mode;
      if (b.t === 'terminal' && st.mode === 'out') b.mode = 'out';
      if (st.ad && ADV_MOD[b.t]) b.ad = 1;
      if (typeof st.tgt === 'string') b.tgt = st.tgt;
      if (Array.isArray(st.drones)) {
        b.drones = st.drones.filter(isObj).map(d => ({
          x: +d.x || b.x, y: +d.y || b.y, st: ['home', 'go', 'back'].includes(d.st) ? d.st : 'home',
          items: Array.isArray(d.items) ? d.items.filter(i => typeof i === 'string') : [],
          charge: Math.max(0, Math.min(100, +d.charge || 0)), tx: d.tx | 0, ty: d.ty | 0,
        }));
      }
      if (isObj(st.cart) && Array.isArray(st.cart.items)) {
        b.cart = { s: Math.max(0, +st.cart.s || 0), dir: Math.max(-1, Math.min(1, st.cart.dir | 0)),
                   items: st.cart.items.filter(i => typeof i === 'string'), wait: +st.cart.wait || 0 };
      }
    }
    for (let dy = 0; dy < (b.w || 1); dy++) for (let dx = 0; dx < (b.w || 1); dx++) G.grid[idx(b.x + dx, b.y + dy)] = b;
    G.list.push(b);
  }
}

// 첫 버전(형식 v1) 저장을 v2로 옮긴다
function migrateV1(s) {
  genMapV1(s.seed | 0);
  const oldRec = ['gear', 'copper_wire', 'circuit', 'motor', 'core'];
  const gi = Math.max(0, Math.min(4, s.gi | 0));
  const done = GOALS.slice(0, gi).map(g => g.id);
  const cur = GOALS[gi] ? GOALS[gi].id : null;
  return {
    format: SAVE_FORMAT, v: SAVE_V,
    gameId: Math.random().toString(36).slice(2, 10), created: 0, savedAt: 0, rev: 0, playTime: 0,
    map: { w: G.W, h: G.H, seed: s.seed | 0, terrain: rleEncode(G.terrain), ore: rleEncode(G.ore) },
    hub: { x: 35, y: 35 },
    stock: s.stock, delivered: s.delivered,
    goals: { done, cur, base: s.base },
    flags: { migratedFrom: 1 }, settings: {},
    b: (s.b || []).map(o => {
      const st = {};
      if (o.it) { st.it = o.it; st.f = o.f ?? o.d; st.p = 0.5; }
      const inv = Object.assign({}, o.inv || {});
      if (o.c) for (const k in o.c) inv[k] = (inv[k] || 0) + o.c[k];
      st.inv = inv;
      if (o.out) st.out = o.out;
      if (o.fu) st.fu = o.fu;
      if (o.bu) st.bu = o.bu;
      if (o.t === 'assembler') st.rec = oldRec[o.r | 0] || 'gear';
      return [o.t, o.x, o.y, o.d || 0, st];
    }),
  };
}

// 어느 저장이 더 최신 진행인지: 새로 시작한 시점(created)이 늦은 쪽, 같으면 플레이 시간이 긴 쪽
function isNewer(a, b) {
  if (!b) return !!a;
  if (!a) return false;
  const ca = +a.created || 0, cb = +b.created || 0;
  if (ca !== cb) return ca > cb;
  if ((+a.playTime || 0) !== (+b.playTime || 0)) return (+a.playTime || 0) > (+b.playTime || 0);
  return (+a.savedAt || 0) > (+b.savedAt || 0);
}

// ── 이 기기 저장 ─────────────────────────────────────────
let lastLocalJson = '';
function saveLocal(camState) {
  try {
    G.savedAt = Date.now();
    G.rev++;
    const json = JSON.stringify(serialize(camState));
    const prev = localStorage.getItem(LS_KEY);
    if (prev && prev !== lastLocalJson) localStorage.setItem(LS_BAK, prev);  // 다른 곳에서 쓴 저장이면 백업
    else if (prev && Math.random() < 0.1) localStorage.setItem(LS_BAK, prev); // 가끔 백업 갱신
    localStorage.setItem(LS_KEY, json);
    lastLocalJson = json;
    return true;
  } catch (e) {
    return false;
  }
}

function readLocalCandidates() {
  const out = [];
  for (const key of [LS_KEY, LS_BAK, LS_V1]) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) out.push({ key, data: JSON.parse(raw) });
    } catch (e) { /* 망가진 항목은 건너뜀 */ }
  }
  return out;
}

function clearLocal() {
  for (const k of [LS_KEY, LS_BAK, LS_V1]) { try { localStorage.removeItem(k); } catch (e) { /* 무시 */ } }
  lastLocalJson = '';
}

// ── 문자열 인코딩 (클라우드 · 저장 코드) ─────────────────
function b64FromBytes(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function bytesFromB64(b64) {
  const s = atob(b64), a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}
async function packSave(obj) {
  const json = JSON.stringify(obj);
  if (typeof CompressionStream === 'function') {
    try {
      const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
      const buf = new Uint8Array(await new Response(stream).arrayBuffer());
      return 'AFG1:' + b64FromBytes(buf);
    } catch (e) { /* 아래로 */ }
  }
  return 'AFJ1:' + json;
}
async function unpackSave(str) {
  str = String(str || '').trim();
  if (str.startsWith('AFG1:')) {
    if (typeof DecompressionStream !== 'function') throw new Error('이 브라우저는 압축 저장을 풀 수 없어요');
    const stream = new Blob([bytesFromB64(str.slice(5).replace(/\s+/g, ''))]).stream().pipeThrough(new DecompressionStream('gzip'));
    return JSON.parse(await new Response(stream).text());
  }
  if (str.startsWith('AFJ1:')) return JSON.parse(str.slice(5));
  return JSON.parse(str);   // 백업 파일(그냥 JSON)
}

// ── 클라우드 저장 ────────────────────────────────────────
// claude.ai에서 열었을 때만 동작한다. data/users/<내 id>/ 아래는 본인만 읽고 쓸 수 있다.
// 문서 하나가 256KB까지라 압축 문자열을 조각으로 나눠 쓰고, 조각을 다 쓴 뒤 meta를 바꾼다.
const Cloud = { col: null, state: 'off', checked: false, busy: false, lastPacked: '', lastAt: 0, meta: null, err: '' };
const CHUNK = 180000;

function withTimeout(p, ms) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout' }), ms))]);
}

async function cloudConnect() {
  const c = window.claude;
  if (!c || typeof c.use !== 'function') { Cloud.state = 'off'; return false; }
  Cloud.state = 'connecting';
  try {
    const [db, user] = await Promise.all([c.use('db'), c.use('user')]);
    if (!db || !user) { Cloud.state = 'off'; return false; }
    const uid = await user.id();
    if (!uid) { Cloud.state = 'off'; return false; }
    Cloud.col = db.collection('data/users/' + uid);
    return true;
  } catch (e) {
    Cloud.state = 'off';
    return false;
  }
}

async function cloudLoad() {
  if (!Cloud.col) return null;
  try {
    const metaSnap = await withTimeout(Cloud.col.doc('save-meta').get(), 12000);
    if (!metaSnap.exists) { Cloud.checked = true; Cloud.state = 'ready'; return null; }
    const meta = metaSnap.data();
    const parts = [];
    for (let i = 0; i < (meta.n | 0); i++) {
      const snap = await withTimeout(Cloud.col.doc(`save-${meta.gen}-${i}`).get(), 12000);
      if (!snap.exists) throw { code: 'missing_chunk' };
      parts.push(snap.data().d || '');
    }
    const data = await unpackSave(parts.join(''));
    Cloud.meta = meta;
    Cloud.checked = true;
    Cloud.state = 'ready';
    return data;
  } catch (e) {
    // 읽지 못했으면 덮어쓰지 않도록 checked를 false로 둔다
    Cloud.state = 'error';
    Cloud.err = (e && e.code) || 'error';
    return null;
  }
}

async function cloudSave(camState, force) {
  if (!Cloud.col || !Cloud.checked || Cloud.busy) return false;
  Cloud.busy = true;
  try {
    const packed = await packSave(serialize(camState));
    if (!force && packed === Cloud.lastPacked) { Cloud.busy = false; return true; }
    const gen = Date.now().toString(36);
    const n = Math.ceil(packed.length / CHUNK) || 1;
    for (let i = 0; i < n; i++) {
      await Cloud.col.doc(`save-${gen}-${i}`).set({ d: packed.slice(i * CHUNK, (i + 1) * CHUNK) });
    }
    const old = Cloud.meta;
    const meta = { gen, n, v: SAVE_V, savedAt: Date.now(), created: G.created, playTime: Math.round(G.playTime), gameId: G.gameId };
    await Cloud.col.doc('save-meta').set(meta);
    Cloud.meta = meta;
    Cloud.lastPacked = packed;
    Cloud.lastAt = Date.now();
    Cloud.state = 'saved';
    if (old && old.gen !== gen) {
      for (let i = 0; i < (old.n | 0); i++) { try { await Cloud.col.doc(`save-${old.gen}-${i}`).delete(); } catch (e) { /* 다음에 */ } }
    }
    Cloud.busy = false;
    return true;
  } catch (e) {
    Cloud.state = 'error';
    Cloud.err = (e && e.code) || 'error';
    Cloud.busy = false;
    return false;
  }
}

// 다른 기기에서 실수로 새로 시작해도 클라우드 진행이 사라지지 않도록,
// 새 게임 시작 시에만 created를 기록한다(자동으로 만들어진 첫 게임은 0).
