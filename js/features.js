'use strict';
// ── 날씨 · 낮밤 · 의뢰 · 업적 · 등급 · 유적 · 업그레이드 · 바닥 ──
// 이 파일의 상태는 모두 G.extra 아래에 저장된다(저장 형식 v2의 선택 항목).

const DAY_LEN = 720;   // 하루 12분
const WEATHER = {
  clear:   { n: '맑음', w: 45 },
  rain:    { n: '비',   w: 25, ww: 1.5 },
  wind:    { n: '강풍', w: 20, wm: 2 },
  drought: { n: '가뭄', w: 10, ww: 0.5 },
};

function ex() {
  const e = G.extra || (G.extra = {});
  if (!e.stats) e.stats = {};
  return e;
}
function stat(k, n) { const s = ex().stats; s[k] = (s[k] || 0) + (n === undefined ? 1 : n); }

// ── 시간과 날씨 ──────────────────────────────────────────
function dayPhase() { return ((ex().clock || 0) % DAY_LEN) / DAY_LEN; }
function darkness() {
  const p = dayPhase();
  if (p < 0.6) return 0;
  if (p < 0.7) return (p - 0.6) / 0.1;
  if (p < 0.92) return 1;
  return 1 - (p - 0.92) / 0.08;
}
const isNight = () => darkness() > 0.6;
function timeLabel() {
  const p = dayPhase();
  if (p < 0.6) return '낮';
  if (p < 0.7) return '저녁';
  if (p < 0.92) return '밤';
  return '새벽';
}
function pickWeather() {
  let r = Math.random() * 100;
  for (const k in WEATHER) { r -= WEATHER[k].w; if (r <= 0) return k; }
  return 'clear';
}
function weather() {
  const e = ex();
  if (!e.wx || !WEATHER[e.wx.k]) e.wx = { k: 'clear', until: (e.clock || 0) + 480, next: pickWeather() };
  return e.wx;
}
function wxMul(kind) {
  const w = WEATHER[weather().k];
  return (kind === 'ww' ? w.ww : w.wm) || 1;
}
function timeTick(dt) {
  const e = ex();
  e.clock = (e.clock || 0) + dt;
  const w = weather();
  if (e.clock >= w.until) {
    const prev = w.k;
    w.k = w.next; w.next = pickWeather();
    w.until = e.clock + 360 + Math.random() * 480;
    if (prev !== w.k && typeof toast === 'function') toast(`날씨가 바뀌었어요: ${WEATHER[w.k].n}${weatherHint(w.k)}`, '');
  }
}
function weatherHint(k) {
  if (k === 'rain') return ' · 물레바퀴 1.5배';
  if (k === 'wind') return ' · 풍차 2배';
  if (k === 'drought') return ' · 물레바퀴 절반';
  return '';
}

// ── 아이템 가치 (등급·의뢰 계산용) ───────────────────────
const ITEM_VALUE = (() => {
  const v = { iron_ore: 1, copper_ore: 1, coal: 1, stone: 1, ether_ore: 3 };
  const all = [].concat(...Object.values(RECIPES));
  for (let pass = 0; pass < 12; pass++) {
    for (const r of all) {
      let cost = 0, ok = true;
      for (const k in r.in) { if (v[k] === undefined) { ok = false; break; } cost += v[k] * r.in[k]; }
      if (!ok) continue;
      const outN = Object.values(r.out).reduce((a, b) => a + b, 0);
      for (const k in r.out) {
        const val = Math.round(cost * 1.15 / outN * 100) / 100 + r.t * 0.05;
        if (v[k] === undefined || val < v[k]) v[k] = val;
      }
    }
  }
  return v;
})();
const itemValue = k => ITEM_VALUE[k] || 1;

// ── 공장 등급 ────────────────────────────────────────────
const GRADES = [
  { n: '등급 없음', min: 0, c: '#7f8a8f' },
  { n: '브론즈', min: 30, c: '#c68a52' },
  { n: '실버', min: 150, c: '#c3cbd2' },
  { n: '골드', min: 600, c: '#e2b84a' },
  { n: '플래티넘', min: 2000, c: '#8fd3d0' },
  { n: '다이아', min: 6000, c: '#9fc2ff' },
];
function valuePerMin() {
  const R = G.rate;
  let v = 0;
  const add = o => { for (const k in o) v += o[k] * itemValue(k); };
  add(R.cur); R.buckets.forEach(add);
  const span = R.buckets.length * 10 + R.t;
  return span > 20 ? v * 60 / span * monumentMul() : 0;
}
function monumentCount() { let n = 0; for (const b of G.list) if (b.t === 'monument') n++; return n; }
function monumentMul() { return 1 + MONUMENT_BONUS * Math.min(MONUMENT_MAX, monumentCount()); }
function gradeIndex(v) {
  let g = 0;
  GRADES.forEach((x, i) => { if (v >= x.min) g = i; });
  return g;
}

// ── 의뢰 ─────────────────────────────────────────────────
// 아이템이 나오는 단계 (현재 목표 번호와 비교)
const ITEM_TIER = {
  iron_ingot: 0, stone: 0, coal: 0, iron_ore: 0,
  copper_ore: 1, copper_ingot: 1, iron_plate: 1, copper_plate: 1, crushed_iron: 1, sand: 1,
  gear: 2, copper_wire: 2,
  circuit: 3, glass: 3,
  steel: 4, steel_beam: 4, concrete: 4,
  motor: 5,
  adv_circuit: 7, battery: 7, plastic: 6, ether_crystal: 7,
  servo: 8, energy_cell: 8, robot_arm: 9, quantum_chip: 9, graviton_coil: 10, core: 10,
};
const DAY_MS = 86400000;
const SLOT_COOLDOWN = 4 * 3600000;

function curTier() { const g = currentGoal(); return g ? GOALS.indexOf(g) : GOALS.length; }
function niceRound(n) {
  if (n < 20) return Math.max(5, Math.round(n));
  const p = Math.pow(10, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / p / 5) * p * 5;
}
function genContract(big) {
  const tier = curTier();
  const pool = Object.keys(ITEM_TIER).filter(k => ITEM_TIER[k] <= tier && ITEM_TIER[k] >= tier - 3 && !k.endsWith('_ore')
    && !(tier >= 2 && (k === 'stone' || k === 'coal')));
  const item = pool[Math.floor(Math.random() * pool.length)] || 'iron_ingot';
  const V = 120 * Math.pow(1.55, Math.min(tier, 10)) * (big ? 8 : 1) * (0.8 + Math.random() * 0.4);
  const n = niceRound(V / itemValue(item));
  const real = n * itemValue(item);
  const credit = Math.max(5, Math.round(real / (big ? 3 : 6)));
  // 보너스 재료: 한 단계 위 물건
  const bonusPool = Object.keys(ITEM_TIER).filter(k => (ITEM_TIER[k] === Math.min(10, tier + 1) || ITEM_TIER[k] === tier) && k !== item && !k.endsWith('_ore'));
  const bonus = bonusPool[Math.floor(Math.random() * bonusPool.length)];
  const items = {};
  if (bonus) items[bonus] = Math.max(2, Math.round(real * 0.25 / itemValue(bonus)));
  return { id: Math.random().toString(36).slice(2, 9), item, n, reward: { credit, items } };
}
function contracts() {
  const e = ex();
  if (!e.contracts) e.contracts = { slots: [{}, {}, {}], weekly: null };
  return e.contracts;
}
const weekKey = () => Math.floor((Date.now() / DAY_MS + 3) / 7);   // 월요일 기준
function contractTick() {
  const c = contracts(), now = Date.now();
  for (const s of c.slots) {
    if (s.item && now > s.exp) { for (const k in s) delete s[k]; s.ready = now; }
    if (!s.item && now >= (s.ready || 0)) Object.assign(s, genContract(false), { exp: now + 3 * DAY_MS });
  }
  const wk = weekKey();
  if (!c.weekly || c.weekly.wk !== wk) c.weekly = Object.assign(genContract(true), { wk, done: false });
}
function grantReward(r) {
  refund('credit', r.credit || 0);
  for (const k in r.items || {}) refund(k, r.items[k]);
}
function fulfil(slot) {
  if (!slot || !slot.item || slot.done) return '이미 끝난 의뢰예요';
  if ((G.stock[slot.item] || 0) < slot.n) return `${itemName(slot.item)}이(가) ${slot.n - (G.stock[slot.item] || 0)}개 더 필요해요`;
  G.stock[slot.item] -= slot.n;
  grantReward(slot.reward);
  const c = contracts();
  if (slot === c.weekly) { slot.done = true; stat('weekly'); }
  else { for (const k in slot) delete slot[k]; slot.ready = Date.now() + SLOT_COOLDOWN; }
  stat('contracts');
  return null;
}
function readyContracts() {
  const c = contracts();
  return c.slots.concat(c.weekly ? [c.weekly] : []).filter(s => s.item && !s.done && (G.stock[s.item] || 0) >= s.n).length;
}

// ── 업적 ─────────────────────────────────────────────────
const countB = (...types) => G.list.reduce((n, b) => n + (types.includes(b.t) ? 1 : 0), 0);
const totalDelivered = () => Object.values(G.delivered).reduce((a, b) => a + b, 0);
const st = k => (ex().stats[k] || 0);
const ACHIEVEMENTS = [
  { id: 'first_build', n: '첫 삽', d: '건물을 처음 지었어요', r: 10, f: () => st('built') >= 1 },
  { id: 'hand_miner', n: '손광부', d: '손으로 광석을 100번 캤어요', r: 30, f: () => st('mined') >= 100 },
  { id: 'overload', n: '과부하!', d: '회전력 과부하를 처음 겪었어요', r: 10, f: () => st('overload') >= 1 },
  { id: 'drills_10', n: '굴착단', d: '드릴 10대를 돌려요', r: 30, f: () => countB('drill', 'edrill') >= 10 },
  { id: 'drills_50', n: '광산 재벌', d: '드릴 50대를 돌려요', r: 150, f: () => countB('drill', 'edrill') >= 50 },
  { id: 'belts_100', n: '물류의 시작', d: '컨베이어 100칸', r: 20, f: () => countB('belt', 'fastbelt', 'ultrabelt') >= 100 },
  { id: 'belts_1000', n: '컨베이어 미로', d: '컨베이어 1000칸', r: 150, f: () => countB('belt', 'fastbelt', 'ultrabelt') >= 1000 },
  { id: 'first_power', n: '불이 들어왔다', d: '전기를 처음 만들었어요', r: 20, f: () => G.elec.some(n => n.gen > 0) },
  { id: 'power_1000', n: '발전소', d: '한 전력망에서 1000kW를 만들어요', r: 120, f: () => G.elec.some(n => n.gen >= 1000) },
  { id: 'deliver_1k', n: '천 개', d: '누적 납품 1,000개', r: 20, f: () => totalDelivered() >= 1000 },
  { id: 'deliver_10k', n: '만 개', d: '누적 납품 10,000개', r: 80, f: () => totalDelivered() >= 10000 },
  { id: 'deliver_100k', n: '십만 개', d: '누적 납품 100,000개', r: 300, f: () => totalDelivered() >= 100000 },
  { id: 'grade_gold', n: '골드 공장', d: '공장 등급 골드 달성', r: 100, f: () => (ex().bestGrade || 0) >= 3 },
  { id: 'grade_diamond', n: '다이아 공장', d: '공장 등급 다이아 달성', r: 400, f: () => (ex().bestGrade || 0) >= 5 },
  { id: 'contract_1', n: '첫 거래', d: '의뢰를 처음 완료했어요', r: 10, f: () => st('contracts') >= 1 },
  { id: 'contract_25', n: '단골 공장', d: '의뢰 25개 완료', r: 150, f: () => st('contracts') >= 25 },
  { id: 'weekly_1', n: '이번 주의 공장', d: '주간 의뢰 완료', r: 50, f: () => st('weekly') >= 1 },
  { id: 'ruin_1', n: '고고학자', d: '유적을 처음 고쳤어요', r: 20, f: () => st('ruins') >= 1 },
  { id: 'ruin_all', n: '옛 공장의 부활', d: '유적을 모두 고쳤어요', r: 300, f: () => (ex().ruins || []).length > 0 && ex().ruins.every(r => r.done) },
  { id: 'upgrade_max', n: '연구원', d: '연구를 10개 마쳤어요', r: 80, f: () => research().done.length >= 10 },
  { id: 'research_all', n: '모든 것을 아는 공장', d: '모든 연구를 마쳤어요', r: 400, f: () => RESEARCH.every(r => resLevel(r.id) >= r.levels) },
  { id: 'decorator', n: '조경사', d: '장식을 20개 놓았어요', r: 40, f: () => G.list.filter(b => BUILD[b.t].deco).length >= 20 },
  { id: 'rail_1', n: '첫 화물', d: '화차로 물건을 처음 날랐어요', r: 40, f: () => st('trips') >= 1 },
  { id: 'drone_1', n: '하늘길', d: '드론으로 처음 배달했어요', r: 30, f: () => st('droneTrips') >= 1 },
  { id: 'drone_500', n: '드론 편대', d: '드론 배달 500회', r: 150, f: () => st('droneTrips') >= 500 },
  { id: 'first_oil', n: '검은 황금', d: '원유 펌프를 처음 돌렸어요', r: 40, f: () => G.oil.some(n => n.sup > 0) },
  { id: 'launch_1', n: '발사!', d: '로켓을 처음 쏘아 올렸어요', r: 300, f: () => st('launches') >= 1 },
  { id: 'launch_5', n: '우주 항로', d: '로켓 5번 발사', r: 500, f: () => st('launches') >= 5 },
  { id: 'red_planet', n: '붉은 땅', d: '붉은 행성에 도착했어요', r: 200, f: () => worldId() === 'red' },
  { id: 'crystal_1', n: '빛나는 돌', d: '에테르 결정을 처음 정제했어요', r: 60, f: () => (G.delivered.ether_crystal || 0) >= 1 },
  { id: 'fusion_on', n: '작은 태양', d: '핵융합로를 처음 켰어요', r: 150, f: () => G.list.some(b => b.t === 'fusion' && b.burn > 0) },
  { id: 'teleport_1', n: '순간이동', d: '물건을 순간이동으로 처음 보냈어요', r: 80, f: () => st('teleports') >= 1 },
  { id: 'mega_1', n: '거대한 첫걸음', d: '메가 프로젝트 1단계를 완성했어요', r: 300, f: () => (mega().done || 0) >= 1 },
  { id: 'mega_elevator', n: '하늘 계단', d: '궤도 엘리베이터를 완성했어요', r: 800, f: () => megaDoneOf('elevator') >= 4 },
  { id: 'mega_ring', n: '고리의 행성', d: '궤도 링을 완성했어요', r: 1500, f: () => megaDoneOf('ring') >= 5 },
  { id: 'night_goal', n: '야근', d: '밤에 목표를 달성했어요', r: 30, hidden: true, f: () => st('nightGoal') >= 1 },
  { id: 'rain_wheels', n: '장마 대비', d: '비 오는 날 물레바퀴 10대를 돌렸어요', r: 40, hidden: true,
    f: () => weather().k === 'rain' && G.list.filter(b => b.t === 'waterwheel' && b.water).length >= 10 },
  { id: 'ending', n: '자동화 완료', d: '엔딩을 봤어요', r: 500, f: () => G.done.has('core') },
];
function achTick() {
  const e = ex();
  if (!e.ach) e.ach = {};
  for (const a of ACHIEVEMENTS) {
    if (e.ach[a.id]) continue;
    let ok = false;
    try { ok = a.f(); } catch (err) { ok = false; }
    if (ok) {
      e.ach[a.id] = Date.now();
      refund('credit', a.r);
      if (typeof toast === 'function') toast(`업적: ${a.n} · 크레딧 ${a.r}`, 'good');
    }
  }
}

// ── 유적 ─────────────────────────────────────────────────
const RUIN_KINDS = ['낡은 드릴탑', '무너진 용광로', '멈춘 조립소', '옛 급수탑'];
const RUIN_COST = [
  { iron_ingot: 40, stone: 40 },
  { iron_plate: 60, copper_ingot: 40 },
  { gear: 60, copper_wire: 120 },
  { circuit: 80, steel: 40 },
  { steel_beam: 80, motor: 20 },
  { adv_circuit: 40, battery: 30 },
];
const RUIN_REWARD = [
  { credit: 40, items: { copper_ingot: 30, iron_plate: 20 } },
  { credit: 80, items: { gear: 40, circuit: 10 } },
  { credit: 140, items: { circuit: 40, steel: 20 } },
  { credit: 220, items: { motor: 15, steel_beam: 30 } },
  { credit: 320, items: { adv_circuit: 20, battery: 15 } },
  { credit: 450, items: { servo: 10, robot_arm: 3 } },
];
let ruinIndex = new Map();
function ruins() {
  const e = ex();
  if (!Array.isArray(e.ruins)) {
    const rnd = mulberry32((G.seed ^ 0x5eed) >>> 0);
    const list = [], hc = hubCenter();
    const hx = hc.x / TS, hy = hc.y / TS;
    let guard = 0;
    while (list.length < 12 && guard++ < 4000) {
      const x = 2 + Math.floor(rnd() * (G.W - 4)), y = 2 + Math.floor(rnd() * (G.H - 4));
      const d = Math.hypot(x - hx, y - hy);
      if (d < 12 || G.terrain[idx(x, y)] || G.ore[idx(x, y)] || at(x, y)) continue;
      if (list.some(r => Math.hypot(r.x - x, r.y - y) < 9)) continue;
      const tier = Math.min(5, Math.floor((d - 12) / (Math.max(G.W, G.H) / 9)));
      list.push({ x, y, k: Math.floor(rnd() * RUIN_KINDS.length), t: tier, done: false });
    }
    e.ruins = list;
  }
  return e.ruins;
}
function indexRuins() {
  ruinIndex = new Map();
  for (const r of ruins()) ruinIndex.set(idx(r.x, r.y), r);
}
const ruinAt = (x, y) => inMap(x, y) ? ruinIndex.get(idx(x, y)) || null : null;
function repairRuin(r) {
  if (r.done) return '이미 고쳤어요';
  const c = RUIN_COST[r.t];
  for (const k in c) if ((G.stock[k] || 0) < c[k]) return `재료 부족: ${itemName(k)} ${c[k]}개 필요`;
  for (const k in c) G.stock[k] -= c[k];
  grantReward(RUIN_REWARD[r.t]);
  r.done = true;
  stat('ruins');
  return null;
}

// ── 업그레이드 ───────────────────────────────────────────
// ── 연구 ─────────────────────────────────────────────────
function research() {
  const e = ex();
  if (!e.research || !Array.isArray(e.research.done)) e.research = { done: [], cur: null };
  if (!Array.isArray(e.research.queue)) e.research.queue = [];
  return e.research;
}
function resLevel(track) {
  const done = research().done;
  let n = 0;
  while (done.includes(`${track}_${n + 1}`)) n++;
  return n;
}
const resMul = track => { const r = RESEARCH.find(x => x.id === track); return 1 + (r ? r.per : 0) * resLevel(track); };
// 건물 종류별 연구 배율 (예전 개별 업그레이드 자리)
const lvMul = b => { const r = RES_BY_TYPE[b.t]; return (r ? 1 + r.per * resLevel(r.id) : 1) * megaMul(); };

// ── 메가 프로젝트 ────────────────────────────────────────
function mega() {
  const e = ex();
  if (!e.mega || typeof e.mega !== 'object') e.mega = { p: 0, s: 1, done: 0, base: null, hold: 0 };
  return e.mega;
}
const megaActive = () => G.done.has('core');
const megaMul = () => 1 + MEGA_BONUS * ((G.extra && G.extra.mega && G.extra.mega.done) || 0);
// 지금 단계: {proj, stage, need, rate}
function megaStage() {
  const m = mega(), proj = MEGA[Math.min(m.p, MEGA.length - 1)];
  const k = m.s, mul = 1 + 0.35 * (k - 1);
  const rate = {}, need = {};
  for (const [it, n] of Object.entries(proj.base)) { rate[it] = Math.max(1, Math.round(n * mul)); need[it] = rate[it] * 8; }
  return { proj, stage: k, rate, need };
}
function megaProgress() {
  const m = mega(), st = megaStage();
  if (!m.base) m.base = Object.assign({}, G.delivered);
  return Object.entries(st.need).map(([k, n]) => ({ k, n, have: Math.max(0, Math.min(n, (G.delivered[k] || 0) - (m.base[k] || 0))) }));
}
function megaRates() { return Object.entries(megaStage().rate).map(([k, n]) => ({ k, need: n, now: ratePerMin(k, 3) })); }
function megaTick(dt) {
  if (!megaActive()) return;
  const m = mega();
  const ok = megaRates().every(r => r.now >= r.need);
  m.hold = ok ? Math.min(GOAL_HOLD, (m.hold || 0) + dt) : 0;
  if (m.hold < GOAL_HOLD || !megaProgress().every(e => e.have >= e.n)) return;
  const st = megaStage();
  m.done++;
  refund('credit', 2000 * m.done);
  if (typeof toast === 'function') toast(`메가 프로젝트: ${st.proj.n} ${st.stage}단계 완성! 공장 속도 +${Math.round(MEGA_BONUS * 100)}% · 크레딧 ${2000 * m.done}`, 'good');
  m.s++;
  if (st.proj.stages && m.s > st.proj.stages && m.p < MEGA.length - 1) { m.p++; m.s = 1; }
  m.base = Object.assign({}, G.delivered); m.hold = 0;
  G.dirty = true;
}
// 프로젝트별 완료 단계 수 (그리기용)
function megaDoneOf(id) {
  const m = mega(); let left = m.done || 0;
  for (const p of MEGA) {
    const n = p.stages ? Math.min(left, p.stages) : left;
    if (p.id === id) return n;
    left -= n;
  }
  return 0;
}
const beltMul = () => resMul('belt');
const fuelMul = () => resMul('fuel');
function resNode(track, lvl) {
  const r = RESEARCH.find(x => x.id === track);
  const tier = RES_TIER[Math.min(RES_TIER.length - 1, lvl - 1)];
  return { id: `${track}_${lvl}`, track: r, lvl, cost: tier.cost, t: tier.t, req: tier.req };
}
const RES_QUEUE_MAX = 5;
// 진행 중·예약된 것까지 셈한 이 갈래의 다음 단계
function plannedLevel(track) {
  const R = research();
  let n = resLevel(track);
  if (R.cur && R.cur.id.split('_')[0] === track) n++;
  n += R.queue.filter(id => id.split('_')[0] === track).length;
  return n;
}
const canAfford = cost => Object.keys(cost).every(k => (G.stock[k] || 0) >= cost[k]);
// why: null(바로 시작) · 'queue'(예약) · 'goal' · 'full' · 'max'
function researchState(track) {
  const r = RESEARCH.find(x => x.id === track), lvl = plannedLevel(track) + 1;
  if (lvl > r.levels) return { node: null, why: 'max' };
  const node = resNode(track, lvl), R = research();
  if (!G.done.has(node.req)) return { node, why: 'goal' };
  if (R.cur || R.queue.length || !canAfford(node.cost)) return { node, why: R.queue.length >= RES_QUEUE_MAX ? 'full' : 'queue' };
  return { node, why: null };
}
function beginResearch(id) {
  const [track, lvl] = id.split('_');
  const node = resNode(track, +lvl);
  for (const k in node.cost) G.stock[k] -= node.cost[k];
  research().cur = { id, t: 0, need: node.t };
}
// 바로 시작하거나, 진행 중이거나 재료가 모자라면 예약한다
function startResearch(track) {
  const s = researchState(track);
  if (!s.node) return '모든 단계를 마쳤어요';
  if (s.why === 'goal') return '목표를 더 달성해야 열려요';
  if (s.why === 'full') return `예약은 ${RES_QUEUE_MAX}개까지예요`;
  if (s.why === 'queue') { research().queue.push(s.node.id); return 'queued'; }
  beginResearch(s.node.id);
  return null;
}
function cancelResearch(id) {
  const R = research();
  if (R.cur && R.cur.id === id) {             // 진행 중이면 재료를 돌려준다
    const [track, lvl] = id.split('_');
    const node = resNode(track, +lvl);
    for (const k in node.cost) refund(k, node.cost[k]);
    R.cur = null;
  }
  // 이 갈래에서 취소한 단계보다 뒤에 예약한 단계도 함께 뺀다
  const [track, lvl] = id.split('_');
  R.queue = R.queue.filter(q => { const [t2, l2] = q.split('_'); return !(t2 === track && +l2 >= +lvl); });
}
function researchTick(dt) {
  const R = research();
  if (!R.cur && R.queue.length) {             // 예약된 다음 연구를 재료가 모이면 시작
    const id = R.queue[0], [track, lvl] = id.split('_');
    if (resLevel(track) >= +lvl) R.queue.shift();
    else {
      const node = resNode(track, +lvl);
      if (G.done.has(node.req) && resLevel(track) === +lvl - 1 && canAfford(node.cost)) {
        R.queue.shift(); beginResearch(id);
        if (typeof toast === 'function') toast(`예약한 연구 시작: ${RESEARCH.find(x => x.id === track).n} ${lvl}단계`, 'good');
      }
    }
  }
  if (!R.cur) return;
  R.cur.t += dt;
  if (R.cur.t >= R.cur.need) {
    R.done.push(R.cur.id);
    const [track, lvl] = R.cur.id.split('_');
    const r = RESEARCH.find(x => x.id === track);
    R.cur = null;
    G.dirty = true;
    stat('research');
    if (typeof toast === 'function') toast(`연구 완료: ${r ? r.n : track} ${lvl}단계`, 'good');
  }
}
// 예전 개별 업그레이드를 한 번 되돌린다 (들인 재료는 창고로)
function resetOldUpgrades() {
  const e = ex();
  if (e.lvReset) return;
  for (const b of G.list) if (b.lv > 1) { refundUpgrades(b); b.lv = 1; }
  e.lvReset = 1;
}
function upgradeCost(b) {
  if (!UPGRADABLE.has(b.t)) return null;
  return UPGRADE_COST[(b.lv || 1) + 1] || null;
}
function doUpgrade(b) {
  const c = upgradeCost(b);
  if (!c) return '최고 레벨이에요';
  for (const k in c) if ((G.stock[k] || 0) < c[k]) return `재료 부족: ${itemName(k)} ${c[k]}개 필요`;
  for (const k in c) G.stock[k] -= c[k];
  b.lv = (b.lv || 1) + 1;
  stat('upgrades');
  return null;
}
function refundUpgrades(b) {
  for (let l = 2; l <= (b.lv || 1); l++) { const c = UPGRADE_COST[l]; for (const k in c) refund(k, c[k]); }
  if (b.ad && ADV_MOD[b.t]) for (const k in ADV_MOD[b.t].cost) refund(k, ADV_MOD[b.t].cost[k]);
}

// ── 바닥 ─────────────────────────────────────────────────
function loadFloor() {
  const e = ex();
  G.floor = Array.isArray(e.floor) ? rleDecode(e.floor, G.W * G.H) : new Uint8Array(G.W * G.H);
}
function syncExtra() {
  const e = ex();
  if (G.floor && G.floor.some(v => v)) e.floor = rleEncode(G.floor);
  else delete e.floor;
}

// ── 묶음 ─────────────────────────────────────────────────
// 새 게임이나 저장을 불러온 직후
function initFeatures() {
  ex();
  loadFloor();
  indexRuins();
  ensureOil();
  ensureCrystal();
  resetOldUpgrades();
  weather();
  contractTick();
}
let featAcc = 0, holdAcc = 0;
function featureTick(dt) {
  timeTick(dt);
  researchTick(dt);
  featAcc += dt;
  holdAcc += dt;
  if (holdAcc >= 1) { goalHoldTick(holdAcc); megaTick(holdAcc); holdAcc = 0; }
  if (featAcc >= 2) {
    featAcc = 0;
    contractTick();
    const g = gradeIndex(valuePerMin());
    const e = ex();
    if (g > (e.bestGrade || 0)) e.bestGrade = g;
    if (G.kin.some(n => !n.ok && n.load > 0 && n.cap > 0)) e.stats.overload = (e.stats.overload || 0) + 1;
    achTick();
  }
}
