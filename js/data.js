'use strict';
// ── 기본 상수 ─────────────────────────────────────────────
const TS = 40;                                   // 타일 한 칸의 월드 픽셀 크기
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];  // 0:→ 1:↓ 2:← 3:↑
const ARROWS = ['→', '↓', '←', '↑'];
const opp = d => (d + 2) & 3;

// 광맥 종류 (지도 ore 배열 값)
const ORE_ITEM = [null, 'iron_ore', 'copper_ore', 'coal', 'stone'];
const ORE_NAME = ['', '철광맥', '구리광맥', '석탄층', '암반'];
const ORE_TINT = ['', '#a5675a', '#3fa58b', '#1d1e22', '#b8b3a6'];

// ── 아이템 ───────────────────────────────────────────────
// s: 그리기 모양
const ITEMS = {
  iron_ore:       { n: '철광석',     c: '#a07e6a', s: 'ore' },
  copper_ore:     { n: '구리광석',   c: '#3fa58b', s: 'ore' },
  coal:           { n: '석탄',       c: '#2b2b30', s: 'ore' },
  stone:          { n: '돌',         c: '#a3a094', s: 'ore' },
  crushed_iron:   { n: '분쇄 철',    c: '#b09484', s: 'dust' },
  crushed_copper: { n: '분쇄 구리',  c: '#de8f5c', s: 'dust' },
  sand:           { n: '모래',       c: '#e4d29a', s: 'dust' },
  iron_ingot:     { n: '철 주괴',    c: '#c9ced4', s: 'ingot' },
  copper_ingot:   { n: '구리 주괴',  c: '#e3884a', s: 'ingot' },
  glass:          { n: '유리',       c: '#a9e2ea', s: 'plate' },
  iron_plate:     { n: '철판',       c: '#b6bfc7', s: 'plate' },
  copper_plate:   { n: '구리판',     c: '#e89a62', s: 'plate' },
  gear:           { n: '톱니',       c: '#cfd5db', s: 'gear' },
  copper_wire:    { n: '구리선',     c: '#f2a463', s: 'wire' },
  circuit:        { n: '회로',       c: '#4fa36a', s: 'chip' },
  motor:          { n: '모터',       c: '#7d92a8', s: 'motor' },
  core:           { n: '자동화 코어', c: '#f2c14e', s: 'core' },
};
const ITEM_ORDER = Object.keys(ITEMS);

// ── 레시피 ───────────────────────────────────────────────
const SMELT = [
  { in: { iron_ore: 1 },       out: { iron_ingot: 1 },   t: 3 },
  { in: { crushed_iron: 1 },   out: { iron_ingot: 1 },   t: 2 },
  { in: { copper_ore: 1 },     out: { copper_ingot: 1 }, t: 3 },
  { in: { crushed_copper: 1 }, out: { copper_ingot: 1 }, t: 2 },
  { in: { sand: 1 },           out: { glass: 1 },        t: 3 },
];
const RECIPES = {
  smelt: SMELT,
  crusher: [
    { in: { iron_ore: 1 },   out: { crushed_iron: 2 },   t: 2.5 },
    { in: { copper_ore: 1 }, out: { crushed_copper: 2 }, t: 2.5 },
    { in: { stone: 1 },      out: { sand: 1 },           t: 2 },
  ],
  press: [
    { in: { iron_ingot: 1 },   out: { iron_plate: 1 },   t: 2 },
    { in: { copper_ingot: 1 }, out: { copper_plate: 1 }, t: 2 },
  ],
  asm: [
    { id: 'gear',        in: { iron_plate: 2 },                          out: { gear: 1 },        t: 2 },
    { id: 'copper_wire', in: { copper_plate: 1 },                        out: { copper_wire: 3 }, t: 1.5 },
    { id: 'circuit',     in: { iron_plate: 1, copper_wire: 3 },          out: { circuit: 1 },     t: 3 },
    { id: 'motor',       in: { gear: 2, circuit: 1, copper_wire: 4 },    out: { motor: 1 },       t: 5 },
    { id: 'core',        in: { motor: 2, circuit: 3, glass: 4 },         out: { core: 1 },        t: 8 },
  ],
};

// ── 건물 ─────────────────────────────────────────────────
// line: 끌어서 연속 설치 / kin: 회전력 네트워크에 연결 / cap: 회전력 생산 / load: 회전력 소모
// elec: 전력망 연결 / gen: 전력 생산(kW) / use: 전력 소모(kW) / fuel: 석탄 1개당 연소 시간(초)
const CATS = [
  { id: 'logi', n: '물류' },
  { id: 'kin',  n: '회전력' },
  { id: 'prod', n: '가공' },
  { id: 'elec', n: '전기' },
];
const BUILD = {
  belt:       { n: '컨베이어', cat: 'logi', cost: { iron_ingot: 1 }, line: true, speed: 2,
                d: '물건을 화살표 방향으로 옮깁니다. 끌어서 길게 놓을 수 있어요.' },
  fastbelt:   { n: '고속 컨베이어', cat: 'logi', cost: { iron_plate: 1, gear: 1 }, line: true, speed: 4,
                d: '일반 컨베이어보다 두 배 빠릅니다.' },
  splitter:   { n: '분배기', cat: 'logi', cost: { iron_ingot: 4 },
                d: '들어온 물건을 나머지 세 방향으로 번갈아 내보냅니다.' },
  shaft:      { n: '축', cat: 'kin', cost: { iron_ingot: 1 }, line: true, kin: true,
                d: '회전력을 축 방향으로만 전달합니다. 끌어서 길게 놓을 수 있어요.' },
  gearbox:    { n: '기어박스', cat: 'kin', cost: { iron_ingot: 3 }, kin: true,
                d: '네 방향 모두로 회전력을 전달합니다. 축을 꺾을 때 씁니다.' },
  waterwheel: { n: '물레바퀴', cat: 'kin', cost: { stone: 8, iron_ingot: 4 }, kin: true, cap: 8,
                d: '물 옆에 두면 회전력 8을 만듭니다. 맞닿은 축과 기계로 전달돼요.' },
  windmill:   { n: '풍차', cat: 'kin', cost: { iron_ingot: 6, stone: 2 }, kin: true, cap: 4,
                d: '어디에나 둘 수 있고 회전력 4를 만듭니다.' },
  steam:      { n: '증기 엔진', cat: 'kin', cost: { iron_plate: 20, gear: 10 }, kin: true, cap: 24, fuel: 15,
                d: '석탄을 태워 회전력 24를 만듭니다. 연결된 기계가 있을 때만 연료를 씁니다.' },
  drill:      { n: '회전 드릴', cat: 'prod', cost: { iron_ingot: 6, stone: 4 }, kin: true, load: 2, out: true,
                d: '광맥 위에 놓으면 2초마다 광석 하나를 캐서 앞으로 내보냅니다. 회전력 2.' },
  furnace:    { n: '석탄 용광로', cat: 'prod', cost: { stone: 10 }, fuel: 12, recipes: 'smelt', out: true,
                d: '광석을 주괴로 녹입니다. 석탄도 함께 넣어 주세요. 석탄 하나로 12초 탑니다.' },
  crusher:    { n: '분쇄기', cat: 'prod', cost: { iron_ingot: 10, stone: 6 }, kin: true, load: 4, recipes: 'crusher', out: true,
                d: '광석 하나를 분쇄 가루 둘로 만듭니다. 가루는 더 빨리 녹아요. 돌은 모래가 됩니다. 회전력 4.' },
  press:      { n: '압착기', cat: 'prod', cost: { iron_ingot: 15 }, kin: true, load: 4, recipes: 'press', out: true,
                d: '주괴를 판으로 누릅니다. 회전력 4.' },
  assembler:  { n: '조립기', cat: 'prod', cost: { iron_plate: 15, copper_plate: 10 }, elec: true, use: 20, recipes: 'asm', out: true, choose: true,
                d: '고른 레시피대로 부품을 조립합니다. 전력 20kW.' },
  efurnace:   { n: '전기로', cat: 'prod', cost: { iron_plate: 10, copper_wire: 10 }, elec: true, use: 15, recipes: 'smelt', out: true, mul: 1.6,
                d: '연료 없이 용광로보다 빠르게 녹입니다. 전력 15kW.' },
  dynamo:     { n: '발전기', cat: 'elec', cost: { iron_plate: 10, copper_ingot: 10 }, kin: true, elec: true, load: 8, gen: 40,
                d: '회전력 8을 받아 전력 40kW를 만듭니다.' },
  cable:      { n: '전선', cat: 'elec', cost: { copper_ingot: 1 }, line: true, elec: true,
                d: '전력을 이웃한 전기 기계로 전달합니다.' },
  coalgen:    { n: '화력 발전기', cat: 'elec', cost: { iron_plate: 20, circuit: 5 }, elec: true, gen: 60, fuel: 10,
                d: '석탄을 태워 전력 60kW를 만듭니다.' },
  hub:        { n: '본부', cat: null, cost: {},
                d: '들어온 물건은 모두 창고에 쌓이고 목표 납품으로 집계됩니다.' },
};
const START_UNLOCK = ['belt', 'shaft', 'gearbox', 'waterwheel', 'drill', 'furnace'];

// ── 목표 ─────────────────────────────────────────────────
const GOALS = [
  { t: '첫 번째 불꽃', need: { iron_ingot: 20 }, unlock: ['crusher', 'press', 'splitter', 'windmill'],
    d: '물레바퀴로 드릴을 돌려 철광석과 석탄을 캐고, 용광로에서 녹인 철 주괴를 본부로 보내세요.' },
  { t: '판금 공방', need: { iron_plate: 30, copper_ingot: 20 }, unlock: ['dynamo', 'cable', 'assembler'],
    d: '압착기로 철판을 만들고 구리광맥도 열어 보세요.' },
  { t: '전기의 시대', need: { gear: 20, copper_wire: 40 }, unlock: ['efurnace', 'steam', 'coalgen', 'fastbelt'],
    d: '발전기로 회전력을 전기로 바꾸고, 조립기로 톱니와 구리선을 만드세요.' },
  { t: '정밀 부품', need: { circuit: 30, glass: 20 }, unlock: [],
    d: '회로를 조립하고, 분쇄기로 돌을 모래로 만들어 유리를 녹이세요.' },
  { t: '모터 라인', need: { motor: 20 }, unlock: [],
    d: '톱니·회로·구리선을 한 조립기로 모아 모터를 만드세요.' },
  { t: '자동화 코어', need: { core: 10 }, unlock: [],
    d: '모터, 회로, 유리를 합쳐 자동화 코어를 완성하세요.' },
];
