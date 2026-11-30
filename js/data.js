'use strict';
// ── 기본 상수 ─────────────────────────────────────────────
const TS = 40;                                   // 타일 한 칸의 월드 픽셀 크기
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];  // 0:→ 1:↓ 2:← 3:↑
const ARROWS = ['→', '↓', '←', '↑'];
const opp = d => (d + 2) & 3;

// 광맥 종류 (지도 ore 배열 값). 값은 저장 파일에 그대로 들어가므로 번호를 바꾸지 말 것.
const ORE_ITEM = [null, 'iron_ore', 'copper_ore', 'coal', 'stone'];
const ORE_NAME = ['', '철광맥', '구리광맥', '석탄층', '암반'];
const ORE_TINT = ['', '#a5675a', '#3fa58b', '#1d1e22', '#b8b3a6'];

// ── 아이템 ───────────────────────────────────────────────
// 키는 저장 파일에 쓰이므로 이름을 바꾸지 말 것. s: 그리기 모양
const ITEMS = {
  iron_ore:       { n: '철광석',     c: '#a0716a', s: 'ore' },
  copper_ore:     { n: '구리광석',   c: '#3fa58b', s: 'ore' },
  coal:           { n: '석탄',       c: '#2b2b30', s: 'ore' },
  stone:          { n: '돌',         c: '#a3a094', s: 'ore' },
  crushed_iron:   { n: '분쇄 철',    c: '#b09484', s: 'dust' },
  crushed_copper: { n: '분쇄 구리',  c: '#de8f5c', s: 'dust' },
  sand:           { n: '모래',       c: '#e4d29a', s: 'dust' },
  iron_ingot:     { n: '철 주괴',    c: '#c9ced4', s: 'ingot' },
  copper_ingot:   { n: '구리 주괴',  c: '#e3884a', s: 'ingot' },
  steel:          { n: '강철',       c: '#7e8a96', s: 'ingot' },
  glass:          { n: '유리',       c: '#a9e2ea', s: 'plate' },
  iron_plate:     { n: '철판',       c: '#b6bfc7', s: 'plate' },
  copper_plate:   { n: '구리판',     c: '#e89a62', s: 'plate' },
  steel_beam:     { n: '강철 빔',    c: '#8794a0', s: 'beam' },
  gear:           { n: '톱니',       c: '#cfd5db', s: 'gear' },
  copper_wire:    { n: '구리선',     c: '#f2a463', s: 'wire' },
  circuit:        { n: '회로',       c: '#4fa36a', s: 'chip' },
  adv_circuit:    { n: '정밀 회로',  c: '#3f7fc4', s: 'chip' },
  battery:        { n: '배터리',     c: '#d9c24a', s: 'cell' },
  motor:          { n: '모터',       c: '#7d92a8', s: 'motor' },
  servo:          { n: '서보 모터',  c: '#a86fb8', s: 'motor' },
  robot_arm:      { n: '로봇 팔',    c: '#e0843f', s: 'arm' },
  core:           { n: '자동화 코어', c: '#f2c14e', s: 'core' },
};
const ITEM_ORDER = Object.keys(ITEMS);
const itemName = k => (ITEMS[k] ? ITEMS[k].n : k);

// ── 레시피 ───────────────────────────────────────────────
// id는 저장 파일에 쓰이므로 바꾸지 말 것
const SMELT = [
  { id: 'iron_ingot',      in: { iron_ore: 1 },       out: { iron_ingot: 1 },   t: 3 },
  { id: 'iron_ingot_dust', in: { crushed_iron: 1 },   out: { iron_ingot: 1 },   t: 2 },
  { id: 'copper_ingot',    in: { copper_ore: 1 },     out: { copper_ingot: 1 }, t: 3 },
  { id: 'copper_ingot_dust', in: { crushed_copper: 1 }, out: { copper_ingot: 1 }, t: 2 },
  { id: 'glass',           in: { sand: 1 },           out: { glass: 1 },        t: 3 },
];
const RECIPES = {
  smelt: SMELT,
  crusher: [
    { id: 'crushed_iron',   in: { iron_ore: 1 },   out: { crushed_iron: 2 },   t: 2.5 },
    { id: 'crushed_copper', in: { copper_ore: 1 }, out: { crushed_copper: 2 }, t: 2.5 },
    { id: 'sand',           in: { stone: 1 },      out: { sand: 1 },           t: 2 },
  ],
  press: [
    { id: 'iron_plate',   in: { iron_ingot: 1 },   out: { iron_plate: 1 },   t: 2 },
    { id: 'copper_plate', in: { copper_ingot: 1 }, out: { copper_plate: 1 }, t: 2 },
    { id: 'steel_beam',   in: { steel: 1 },        out: { steel_beam: 1 },   t: 3 },
  ],
  alloy: [
    { id: 'steel',      in: { iron_ingot: 2, coal: 1 },   out: { steel: 1 }, t: 4 },
    { id: 'steel_dust', in: { crushed_iron: 2, coal: 1 }, out: { steel: 1 }, t: 3 },
  ],
  asm: [
    { id: 'gear',        in: { iron_plate: 2 },                              out: { gear: 1 },        t: 2 },
    { id: 'copper_wire', in: { copper_plate: 1 },                            out: { copper_wire: 3 }, t: 1.5 },
    { id: 'circuit',     in: { iron_plate: 1, copper_wire: 3 },              out: { circuit: 1 },     t: 3 },
    { id: 'motor',       in: { gear: 2, circuit: 1, copper_wire: 4 },        out: { motor: 1 },       t: 5 },
    { id: 'adv_circuit', in: { circuit: 2, glass: 1, copper_wire: 6 },       out: { adv_circuit: 1 }, t: 6 },
    { id: 'battery',     in: { steel: 1, copper_plate: 2, coal: 2 },         out: { battery: 1 },     t: 5 },
    { id: 'servo',       in: { motor: 1, adv_circuit: 1, steel_beam: 2 },    out: { servo: 1 },       t: 8 },
    { id: 'robot_arm',   in: { servo: 2, steel_beam: 4, adv_circuit: 2 },    out: { robot_arm: 1 },   t: 12 },
    { id: 'core',        in: { robot_arm: 2, battery: 4, adv_circuit: 4 },   out: { core: 1 },        t: 20 },
  ],
};
const recipeById = (set, id) => RECIPES[set].find(r => r.id === id) || RECIPES[set][0];

// ── 건물 ─────────────────────────────────────────────────
// 키는 저장 파일에 쓰이므로 이름을 바꾸지 말 것.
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
                d: '물건을 화살표 방향으로 옮깁니다. 끌어서 길게 놓을 수 있어요. 초당 2개.' },
  fastbelt:   { n: '고속 컨베이어', cat: 'logi', cost: { iron_plate: 1, gear: 1 }, line: true, speed: 4,
                d: '초당 4개를 옮깁니다.' },
  splitter:   { n: '분배기', cat: 'logi', cost: { iron_ingot: 4 },
                d: '들어온 물건을 나머지 세 방향으로 번갈아 내보냅니다.' },
  filter:     { n: '선별기', cat: 'logi', cost: { iron_plate: 4, circuit: 2 }, dirful: true, pick: true,
                d: '고른 물건은 화살표 쪽으로, 나머지는 양옆으로 보냅니다. 섞인 컨베이어를 나눌 때 씁니다.' },
  chest:      { n: '창고 상자', cat: 'logi', cost: { iron_ingot: 8, stone: 4 }, out: true, store: 60,
                d: '물건을 60개까지 쌓아 두었다가 화살표 쪽으로 차례대로 내보냅니다.' },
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
  drill:      { n: '회전 드릴', cat: 'prod', cost: { iron_ingot: 6, stone: 4 }, kin: true, load: 2, out: true, rate: 0.5,
                d: '광맥 위에 놓으면 2초마다 광석 하나를 캐서 앞으로 내보냅니다. 회전력 2.' },
  edrill:     { n: '전기 드릴', cat: 'prod', cost: { steel: 10, circuit: 5, gear: 5 }, elec: true, use: 25, out: true, rate: 1.2,
                d: '광맥 위에서 1초에 1.2개를 캡니다. 전력 25kW.' },
  furnace:    { n: '석탄 용광로', cat: 'prod', cost: { stone: 10 }, fuel: 12, recipes: 'smelt', out: true,
                d: '광석을 주괴로 녹입니다. 석탄도 함께 넣어 주세요. 석탄 하나로 12초 탑니다.' },
  crusher:    { n: '분쇄기', cat: 'prod', cost: { iron_ingot: 10, stone: 6 }, kin: true, load: 4, recipes: 'crusher', out: true,
                d: '광석 하나를 분쇄 가루 둘로 만듭니다. 가루는 더 빨리 녹아요. 돌은 모래가 됩니다. 회전력 4.' },
  press:      { n: '압착기', cat: 'prod', cost: { iron_ingot: 15 }, kin: true, load: 4, recipes: 'press', out: true,
                d: '주괴를 판으로, 강철을 빔으로 누릅니다. 회전력 4.' },
  assembler:  { n: '조립기', cat: 'prod', cost: { iron_plate: 15, copper_plate: 10 }, elec: true, use: 20, recipes: 'asm', out: true, choose: true,
                d: '고른 레시피대로 부품을 조립합니다. 전력 20kW.' },
  efurnace:   { n: '전기로', cat: 'prod', cost: { iron_plate: 10, copper_wire: 10 }, elec: true, use: 15, recipes: 'smelt', out: true, mul: 1.6,
                d: '연료 없이 용광로보다 빠르게 녹입니다. 전력 15kW.' },
  alloy:      { n: '합금로', cat: 'prod', cost: { iron_plate: 20, circuit: 10, glass: 10 }, elec: true, use: 30, recipes: 'alloy', out: true,
                d: '철과 석탄을 섞어 강철을 만듭니다. 전력 30kW.' },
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
// id는 저장 파일에 쓰이므로 바꾸지 말 것. 순서대로 진행되고 마지막이 엔딩.
// 하루 한 시간 정도 플레이하면 2~3주에 엔딩을 보도록 수량을 맞췄다.
const GOALS = [
  { id: 'first_fire', t: '첫 번째 불꽃', need: { iron_ingot: 60 },
    unlock: ['crusher', 'press', 'splitter', 'windmill', 'chest'],
    d: '물레바퀴로 드릴을 돌려 철광석과 석탄을 캐고, 용광로에서 녹인 철 주괴를 본부로 보내세요.' },
  { id: 'sheet_metal', t: '판금 공방', need: { iron_plate: 300, copper_ingot: 200 },
    unlock: ['dynamo', 'cable', 'assembler'],
    d: '압착기로 철판을 만들고 구리광맥도 열어 보세요. 드릴을 여러 대 돌려야 합니다.' },
  { id: 'electric', t: '전기의 시대', need: { gear: 400, copper_wire: 1000 },
    unlock: ['efurnace', 'steam', 'coalgen', 'fastbelt', 'filter'],
    d: '발전기로 회전력을 전기로 바꾸고, 조립기로 톱니와 구리선을 만드세요.' },
  { id: 'precision', t: '정밀 부품', need: { circuit: 800, glass: 500 },
    unlock: ['alloy', 'edrill'],
    d: '회로를 조립하고, 분쇄기로 돌을 모래로 만들어 유리를 녹이세요.' },
  { id: 'steel', t: '강철 시대', need: { steel: 1000, steel_beam: 500 }, unlock: [],
    d: '합금로에서 철 주괴와 석탄으로 강철을 만들고, 압착기로 강철 빔을 만드세요.' },
  { id: 'motor', t: '모터 라인', need: { motor: 800 }, unlock: [],
    d: '톱니·회로·구리선을 한 조립기로 모아 모터를 만드세요.' },
  { id: 'frame', t: '강철 골조', need: { steel_beam: 1600, circuit: 2400 }, unlock: [],
    d: '공장을 크게 넓힐 때입니다. 강철 빔과 회로를 대량으로 납품하세요.' },
  { id: 'advanced', t: '고급 부품', need: { adv_circuit: 1200, battery: 800 }, unlock: [],
    d: '정밀 회로와 배터리 라인을 세우세요.' },
  { id: 'servo', t: '서보 공정', need: { servo: 1000 }, unlock: [],
    d: '모터, 정밀 회로, 강철 빔을 모아 서보 모터를 만드세요.' },
  { id: 'robot_arm', t: '로봇 팔', need: { robot_arm: 450 }, unlock: [],
    d: '서보 모터 두 개로 로봇 팔 하나를 조립합니다.' },
  { id: 'core', t: '자동화 코어', need: { core: 200 }, unlock: [], ending: true,
    d: '로봇 팔, 배터리, 정밀 회로로 자동화 코어를 완성하면 공장이 스스로 돌아갑니다.' },
];
