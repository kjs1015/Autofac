'use strict';
// ── 유정 · 붉은 행성 · 행성 이동 · 로켓 발사 ─────────────
// 지금 있는 행성은 저장 파일 맨 위(map, hub, b)에 들어가고,
// 다른 행성은 extra.worlds[id]에 같은 모양으로 보관된다.
// 행성마다 따로인 것: 지도, 건물, 바닥(extra.floor), 유적(extra.ruins), 유정 생성 표시(extra.oilv)

const worldId = () => (G.extra && WORLDS[G.extra.world]) ? G.extra.world : 'home';
const WORLD_KEYS = ['floor', 'ruins', 'oilv', 'crystv', 'lvReset'];

// 에테르 결정 광맥: 본부에서 먼 곳에 몇 군데 (이전 저장에도 한 번 추가)
function ensureCrystal() {
  const e = ex();
  if (e.crystv) return;
  const rnd = mulberry32((G.seed ^ 0xe7e7) >>> 0);
  const hc = hubCenter(), hx = hc.x / TS, hy = hc.y / TS;
  const want = worldId() === 'red' ? 9 : 6, minD = worldId() === 'red' ? 18 : 30;
  let placed = 0, guard = 0;
  while (placed < want && guard++ < 4000) {
    const x = 4 + Math.floor(rnd() * (G.W - 8)), y = 4 + Math.floor(rnd() * (G.H - 8));
    if (Math.hypot(x - hx, y - hy) < minD) continue;
    let ok = true;
    for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -3; dx <= 3; dx++) {
      const xx = Math.max(0, Math.min(G.W - 1, x + dx)), yy = Math.max(0, Math.min(G.H - 1, y + dy)), i = idx(xx, yy);
      if (G.terrain[i] || G.ore[i] || G.grid[i] || ruinAt(xx, yy)) { ok = false; break; }
    }
    if (!ok) continue;
    blob(x, y, 1.6 + rnd() * 1.4, rnd, i => { if (!G.terrain[i] && !G.ore[i] && !G.grid[i]) G.ore[i] = CRYSTAL; });
    placed++;
  }
  e.crystv = 1;
  terrainCanvas = null;
}

// 유정이 없는 지도(이전 버전 저장 포함)에 유정을 한 번 만들어 넣는다
function ensureOil() {
  const e = ex();
  if (e.oilv) return;
  const rnd = mulberry32((G.seed ^ 0x0115) >>> 0);
  const hc = hubCenter(), hx = hc.x / TS, hy = hc.y / TS;
  const want = worldId() === 'red' ? 16 : 9;
  let placed = 0, guard = 0;
  while (placed < want && guard++ < 3000) {
    const x = 3 + Math.floor(rnd() * (G.W - 6)), y = 3 + Math.floor(rnd() * (G.H - 6));
    if (Math.hypot(x - hx, y - hy) < (worldId() === 'red' ? 10 : 22)) continue;
    const r = 1.3 + rnd() * 1.2;
    let ok = true;
    for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -3; dx <= 3; dx++) {
      const i = idx(Math.max(0, Math.min(G.W - 1, x + dx)), Math.max(0, Math.min(G.H - 1, y + dy)));
      if (G.terrain[i] || G.ore[i] || G.grid[i] || ruinAt(x + dx, y + dy)) { ok = false; break; }
    }
    if (!ok) continue;
    blob(x, y, r, rnd, i => { if (!G.terrain[i] && !G.ore[i] && !G.grid[i]) G.ore[i] = OIL; });
    placed++;
  }
  e.oilv = 1;
  terrainCanvas = null;
}

// 붉은 행성: 물이 없고 바위(terrain 2)가 있으며 광맥이 크고 많다
function genMapRed(seed) {
  G.W = 112; G.H = 112;
  const W = G.W, H = G.H, rnd = mulberry32(seed);
  G.terrain = new Uint8Array(W * H);
  G.ore = new Uint8Array(W * H);
  const hub = 56;
  for (let k = 0; k < 26; k++) {
    const px = 4 + Math.floor(rnd() * (W - 8)), py = 4 + Math.floor(rnd() * (H - 8));
    if (Math.hypot(px - hub, py - hub) < 9) continue;
    blob(px, py, 1.5 + rnd() * 3.2, rnd, i => { G.terrain[i] = 2; });
  }
  const orePatch = (x, y, r, type) => blob(x, y, r, rnd, i => { if (!G.terrain[i]) G.ore[i] = type; });
  orePatch(48, 50, 3.6, 1); orePatch(63, 50, 3.4, 2); orePatch(50, 64, 3.2, 3); orePatch(62, 63, 3.0, 4); orePatch(56, 44, 2.0, OIL);
  let placed = 0, guard = 0;
  while (placed < 70 && guard++ < 2500) {
    const x = 4 + Math.floor(rnd() * (W - 8)), y = 4 + Math.floor(rnd() * (H - 8));
    const dist = Math.hypot(x - hub, y - hub);
    if (dist < 14) continue;
    const type = [1, 2, 3, 1, 2, 4, OIL, 1, 3][placed % 9];
    orePatch(x, y, 2.8 + rnd() * 2 + dist / 20, type);
    placed++;
  }
  for (let y = hub - 3; y <= hub + 2; y++) for (let x = hub - 3; x <= hub + 2; x++) {
    G.ore[idx(x, y)] = 0; G.terrain[idx(x, y)] = 0;
  }
  return { hubX: 55, hubY: 55 };
}

function worldSnapshot(camState) {
  syncExtra();
  const e = ex(), snap = {
    map: { w: G.W, h: G.H, seed: G.seed, terrain: rleEncode(G.terrain), ore: rleEncode(G.ore) },
    hub: { x: G.hub.x, y: G.hub.y },
    b: G.list.filter(b => b.t !== 'hub').map(encodeBuilding),
    cam: camState || null,
  };
  for (const k of WORLD_KEYS) if (e[k] !== undefined) snap[k] = e[k];
  return snap;
}

function loadWorldSnapshot(snap) {
  const e = ex();
  for (const k of WORLD_KEYS) delete e[k];
  G.W = snap.map.w; G.H = snap.map.h; G.seed = snap.map.seed | 0;
  G.terrain = rleDecode(snap.map.terrain || [], G.W * G.H);
  G.ore = rleDecode(snap.map.ore || [], G.W * G.H);
  G.grid = new Array(G.W * G.H).fill(null);
  G.list = []; G.hub = null;
  placeHub(snap.hub.x, snap.hub.y);
  for (const k of WORLD_KEYS) if (snap[k] !== undefined) e[k] = snap[k];
  loadBuildingRows(snap.b);
  initFeatures();
  G.dirty = true;
  terrainCanvas = null;
}

// 다른 행성으로 이동. 처음 가는 곳이면 새 지도를 만든다.
function switchWorld(id, camState) {
  if (!WORLDS[id] || id === worldId()) return null;
  const e = ex();
  if (!e.worlds) e.worlds = {};
  e.worlds[worldId()] = worldSnapshot(camState);
  const target = e.worlds[id];
  delete e.worlds[id];
  e.world = id;
  if (target) {
    loadWorldSnapshot(target);
    return target.cam || null;
  }
  // 처음 방문: 새 지도
  for (const k of WORLD_KEYS) delete e[k];
  const pos = genMapRed((G.seed * 7 + 99991) | 0);
  G.seed = (G.seed * 7 + 99991) | 0;
  G.grid = new Array(G.W * G.H).fill(null);
  G.list = []; G.hub = null;
  G.floor = new Uint8Array(G.W * G.H);
  placeHub(pos.hubX, pos.hubY);
  initFeatures();
  G.dirty = true;
  terrainCanvas = null;
  return null;
}
const canTravel = () => (ex().stats.launches || 0) > 0;

// ── 로켓 발사 ────────────────────────────────────────────
function rocketReady(b) {
  return Object.keys(ROCKET).every(k => (b.inv[k] || 0) >= ROCKET[k]);
}
function startLaunch(b) {
  if (b.launch) return '이미 발사 중이에요';
  if (!rocketReady(b)) return '재료가 아직 모자라요';
  for (const k in ROCKET) b.inv[k] -= ROCKET[k];
  b.launch = 0.001;
  return null;
}
function launchTick(b, dt) {
  if (b.launch) {
    b.launch += dt;
    b.st = 'work';
    if (b.launch >= 7) {
      b.launch = 0;
      const first = !(ex().stats.launches > 0);
      stat('launches');
      refund('credit', 1000);
      if (typeof toast === 'function') {
        toast(first ? '발사 성공! 이제 붉은 행성으로 갈 수 있어요 (메뉴 → 행성 이동)' : '발사 성공! 크레딧 1000을 받았어요', 'good');
      }
    }
    return;
  }
  b.st = rocketReady(b) ? 'full' : 'idle';
}
