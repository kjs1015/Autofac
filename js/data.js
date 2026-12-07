'use strict';
// ── 기본 상수 ─────────────────────────────────────────────
const TS = 40;                                   // 타일 한 칸의 월드 픽셀 크기
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];  // 0:→ 1:↓ 2:← 3:↑
const ARROWS = ['→', '↓', '←', '↑'];
const opp = d => (d + 2) & 3;

// 광맥 종류 (지도 ore 배열 값). 값은 저장 파일에 그대로 들어가므로 번호를 바꾸지 말 것.
// 5: 유정(원유는 아이템이 아니라 송유관으로 흐른다)
// 6: 에테르 결정 (레이저 드릴로만 캔다)
const ORE_ITEM = [null, 'iron_ore', 'copper_ore', 'coal', 'stone', null, 'ether_ore'];
const ORE_NAME = ['', '철광맥', '구리광맥', '석탄층', '암반', '유정', '에테르 결정'];
const ORE_TINT = ['', '#a5675a', '#3fa58b', '#1d1e22', '#b8b3a6', '#140f0c', '#a77bff'];
const OIL = 5, CRYSTAL = 6;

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
  concrete:       { n: '콘크리트',   c: '#a2a29a', s: 'block' },
  plastic:        { n: '플라스틱',   c: '#e9e4d6', s: 'plate' },
  rocket_fuel:    { n: '로켓 연료',  c: '#d9503f', s: 'cell' },
  rocket_part:    { n: '로켓 부품',  c: '#c9d2da', s: 'part' },
  ether_ore:      { n: '에테르 원석', c: '#9a74e8', s: 'shard' },
  ether_crystal:  { n: '정제 결정',   c: '#c9a8ff', s: 'gem' },
  energy_cell:    { n: '에너지 셀',   c: '#5fe0d0', s: 'cell' },
  quantum_chip:   { n: '양자 칩',     c: '#8f6cf0', s: 'chip' },
  graviton_coil:  { n: '중력자 코일', c: '#6fd6ff', s: 'coil' },
  compressed_coal: { n: '압축 석탄',  c: '#1c1c22', s: 'block' },   // 석탄 30개
  electrode:      { n: '흑연 전극',  c: '#3d4247', s: 'beam' },    // 압축 석탄 250개 = 석탄 7500개, 아크로 전용
  credit:         { n: '크레딧',     c: '#f2c14e', s: 'coin', virtual: true },   // 창고에만 쌓이는 화폐
};
const ITEM_ORDER = Object.keys(ITEMS);
const REAL_ITEMS = ITEM_ORDER.filter(k => !ITEMS[k].virtual);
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
  // 아크로(대형 용광로): 제련 + 강철 (흑연 전극 + 전력)
  blast: [   // 정보창에서 하나를 골라 만든다 (처음엔 강철)
    { id: 'blast_steel', in: { iron_ingot: 2 }, out: { steel: 1 }, t: 4 },          // 탄소는 전극에서
    { id: 'blast_steel_dust', in: { crushed_iron: 2 }, out: { steel: 1 }, t: 3 },
  ].concat(SMELT),
  crusher: [
    { id: 'crushed_iron',   in: { iron_ore: 1 },   out: { crushed_iron: 2 },   t: 2.5 },
    { id: 'crushed_copper', in: { copper_ore: 1 }, out: { crushed_copper: 2 }, t: 2.5 },
    { id: 'sand',           in: { stone: 1 },      out: { sand: 1 },           t: 2 },
  ],
  press: [
    { id: 'iron_plate',   in: { iron_ingot: 1 },   out: { iron_plate: 1 },   t: 2 },
    { id: 'copper_plate', in: { copper_ingot: 1 }, out: { copper_plate: 1 }, t: 2 },
    { id: 'steel_beam',   in: { steel: 1 },        out: { steel_beam: 1 },   t: 3 },
    { id: 'compressed_coal', in: { coal: 30 },      out: { compressed_coal: 1 }, t: 3 },
  ],
  alloy: [
    { id: 'steel',      in: { iron_ingot: 2, coal: 1 },   out: { steel: 1 }, t: 4 },
    { id: 'steel_dust', in: { crushed_iron: 2, coal: 1 }, out: { steel: 1 }, t: 3 },
  ],
  refine: [
    { id: 'plastic',     in: { coal: 1 }, out: { plastic: 2 },     t: 3 },
    { id: 'rocket_fuel', in: { coal: 2 }, out: { rocket_fuel: 1 }, t: 6 },
  ],
  resonate: [
    { id: 'ether_crystal', in: { ether_ore: 1 }, out: { ether_crystal: 1 }, t: 3 },
  ],
  charge: [
    { id: 'energy_cell', in: { ether_crystal: 2, battery: 1 }, out: { energy_cell: 1 }, t: 6 },
  ],
  mixer: [
    { id: 'concrete', in: { sand: 2, stone: 1 }, out: { concrete: 2 }, t: 3 },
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
    { id: 'core',        in: { robot_arm: 2, quantum_chip: 2, graviton_coil: 1 }, out: { core: 1 },   t: 20 },
    { id: 'circuit_plastic', in: { plastic: 1, copper_wire: 3 },             out: { circuit: 2 },     t: 3 },
    { id: 'rocket_part', in: { steel_beam: 4, plastic: 4, adv_circuit: 2 },  out: { rocket_part: 1 }, t: 10 },
    { id: 'quantum_chip', in: { ether_crystal: 1, adv_circuit: 1, plastic: 2 }, out: { quantum_chip: 1 }, t: 8 },
    { id: 'graviton_coil', in: { energy_cell: 1, quantum_chip: 1, steel_beam: 4 }, out: { graviton_coil: 1 }, t: 12 },
    { id: 'electrode',   in: { compressed_coal: 250 },                       out: { electrode: 1 },   t: 20 },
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
  { id: 'fluid', n: '유체' },
  { id: 'rail', n: '레일' },
  { id: 'drone', n: '드론' },
  { id: 'oil', n: '원유' },
  { id: 'sf', n: '첨단' },
  { id: 'space', n: '우주' },
  { id: 'deco', n: '꾸미기' },
];
const BUILD = {
  belt:       { n: '컨베이어', cat: 'logi', cost: { iron_ingot: 1 }, line: true, speed: 2,
                d: '물건을 화살표 방향으로 옮깁니다. 끌어서 길게 놓을 수 있어요. 초당 2개.' },
  fastbelt:   { n: '고속 컨베이어', cat: 'logi', cost: { iron_plate: 1, gear: 1 }, line: true, speed: 4,
                d: '초당 4개를 옮깁니다.' },
  ultrabelt:  { n: '초고속 컨베이어', cat: 'logi', cost: { steel_beam: 1, gear: 1 }, line: true, speed: 8,
                d: '초당 8개를 옮깁니다. 기존 컨베이어 위로 끌면 덮어 깔려요.' },
  crossbelt:  { n: '교차 컨베이어', cat: 'logi', cost: { iron_ingot: 2 }, speed: 2,
                d: '가로 줄과 세로 줄이 섞이지 않고 서로 지나가게 합니다. 컨베이어를 끌어서 기존 줄을 가로질러 지나가면 저절로 만들어져요.' },
  ubelt:      { n: '지하 컨베이어', cat: 'logi', cost: { iron_plate: 4 }, speed: 2,
                d: '입구와 출구를 같은 방향으로 놓으면 그 사이 5칸까지 건물 밑으로 지나갑니다. 처음 놓은 것이 입구, 그 앞 6칸 안에 같은 방향으로 놓은 것이 출구가 돼요.' },
  manifold:   { n: '분배 컨베이어', cat: 'logi', cost: { iron_ingot: 3 }, line: true,
                d: '끌어서 깔면 옆에 닿은 기계·컨베이어와 줄 끝이 모두 출구가 되고, 들어온 물건을 출구 비율대로 나눠 줍니다(기본 1:1). 용광로 줄 옆에 깔고 광석과 석탄을 섞어 보내면 고르게 들어가요. 비율은 칸을 눌러 바꿔요.' },
  hubout:     { n: '본부 출구', cat: 'logi', cost: { iron_ingot: 10 }, dirful: true,
                d: '본부 바로 옆에 놓고 물건을 고르면, 창고에 있는 그 물건을 화살표 쪽 컨베이어로 꺼내 보냅니다(초당 2개). 남길 개수를 정할 수 있어요. 꺼낸 물건을 다시 납품해도 목표·의뢰 납품으로는 세지 않아요.' },
  terminal:   { n: '원격 창고 단말기', cat: 'logi', cost: { iron_plate: 30, copper_ingot: 30 }, elec: true, use: 30, dirful: true,
                d: '어디에든 놓을 수 있는 창고 단말기. 납품 모드는 들어온 물건을 바로 창고로 보내고(본부에 넣은 것처럼 납품으로 셈), 꺼내기 모드는 고른 물건을 창고에서 꺼내 화살표 쪽으로 보냅니다(초당 8개까지). 전력 30kW.' },
  splitter:   { n: '분배기', cat: 'logi', cost: { iron_ingot: 4 },
                d: '들어온 물건을 나머지 세 방향으로 번갈아 내보냅니다. 컨베이어는 분배기에서 멀어지는 방향으로 놓인 것에만 넣어서, 옆을 지나가는 다른 라인에는 섞이지 않아요.' },
  filter:     { n: '선별기', cat: 'logi', cost: { iron_plate: 4, circuit: 2 }, dirful: true, pick: true,
                d: '고른 물건은 화살표 쪽으로, 나머지는 양옆으로 보냅니다. 섞인 컨베이어를 나눌 때 씁니다.' },
  chest:      { n: '창고 상자', cat: 'logi', cost: { iron_ingot: 8, stone: 4 }, out: true, store: 60,
                d: '물건을 60개까지 쌓아 두었다가 화살표 쪽으로 차례대로 내보냅니다.' },
  bigchest:   { n: '대형 창고 상자', cat: 'logi', hidden: true, cost: { credit: 300, steel_beam: 10 }, out: true, store: 600,
                d: '크레딧으로 짓는 큰 상자. 물건을 600개까지 쌓아 두었다가 화살표 쪽으로 차례대로 내보냅니다.' },
  shaft:      { n: '축', cat: 'kin', cost: { iron_ingot: 1 }, line: true, kin: true,
                d: '회전력을 축 방향으로만 전달합니다. 끌어서 길게 놓을 수 있어요.' },
  gearbox:    { n: '기어박스', cat: 'kin', cost: { iron_ingot: 3 }, kin: true,
                d: '네 방향 모두로 회전력을 전달합니다. 축을 꺾을 때 씁니다.' },
  shifter:    { n: '변속기', cat: 'kin', cost: { iron_ingot: 12 }, dirful: true,
                d: '화살표 뒤쪽 축의 회전을 앞쪽으로 넘기면서 속도를 바꿉니다(×½·×2·×4). 빨라진 쪽 기계는 그만큼 빨리 돌고 회전력도 그만큼 더 써요.' },
  chaindrive: { n: '체인 드라이브', cat: 'kin', cost: { iron_ingot: 8 }, kin: true,
                d: '12칸 안의 다른 체인 드라이브와 체인으로 이어져 회전력을 전합니다. 사이에 무엇이 있어도 돼요. 놓으면 가장 가까운 것과 자동으로 이어지고, 정보창에서 바꿀 수 있어요.' },
  waterwheel: { n: '물레바퀴', cat: 'kin', cost: { stone: 8, iron_ingot: 4 }, kin: true, cap: 8,
                d: '물 옆에 두면 회전력 8을 만듭니다. 맞닿은 축과 기계로 전달돼요.' },
  windmill:   { n: '풍차', cat: 'kin', cost: { iron_ingot: 6, stone: 2 }, kin: true, cap: 4,
                d: '어디에나 둘 수 있고 회전력 4를 만듭니다.' },
  steam:      { n: '증기 엔진', cat: 'kin', cost: { iron_plate: 20, gear: 10 }, kin: true, cap: 24, fuel: 15, fluid: true, drink: 6,
                d: '석탄을 태워 회전력 24를 만듭니다. 파이프로 물을 대면 50% 더 강해져요. 연결된 기계가 있을 때만 연료를 씁니다.' },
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
  firebrick:  { n: '내화 벽돌', cat: 'prod', cost: { stone: 10, iron_plate: 2 },
                d: '멀티블럭 재료. 3×3으로 9개를 쌓으면 아크로로 합쳐져요. 마지막에 놓은 벽돌의 방향이 출구가 됩니다.' },
  blastfurnace: { n: '아크로', cat: 'prod', formed: true, size: 3, cost: { stone: 90, iron_plate: 18 }, fuel: 3600, fuelItem: 'electrode', fuelCap: 2,
                elec: true, use: 160, recipes: 'blast', out: true, choose: true, mul: 30,
                d: '내화 벽돌 9개로 만드는 3×3 멀티블럭. 흑연 전극과 전력 160kW로 용광로보다 30배 빠르게 녹이고, 석탄 없이 철 주괴(또는 분쇄 철) 2개로 강철을 만들어요. 정보창에서 레시피를 골라요. 전극 하나로 1시간 탑니다. 어느 쪽으로든 넣을 수 있고 화살표 쪽으로 내보내요.' },
  efurnace:   { n: '전기로', cat: 'prod', cost: { iron_plate: 10, copper_wire: 10 }, elec: true, use: 15, recipes: 'smelt', out: true, mul: 1.6,
                d: '연료 없이 용광로보다 빠르게 녹입니다. 전력 15kW.' },
  alloy:      { n: '합금로', cat: 'prod', cost: { iron_plate: 20, circuit: 10, glass: 10 }, elec: true, use: 30, recipes: 'alloy', out: true,
                d: '철과 석탄을 섞어 강철을 만듭니다. 전력 30kW.' },
  dynamo:     { n: '발전기', cat: 'elec', cost: { iron_plate: 10, copper_ingot: 10 }, kin: true, elec: true, load: 8, gen: 40,
                d: '회전력 8을 받아 전력 40kW를 만듭니다.' },
  cable:      { n: '전선', cat: 'elec', cost: { copper_ingot: 1 }, line: true, elec: true,
                d: '전력을 이웃한 전기 기계로 전달합니다. 컨베이어나 기계가 있는 칸도 그 아래로 지나가고, 전선 위에 건물을 지어도 끊기지 않아요.' },
  pole:       { n: '전신주', cat: 'elec', cost: { copper_ingot: 3, iron_ingot: 2 }, elec: true,
                d: '반경 4칸 안의 전기 기계에 전기를 나눠 주고, 다른 전신주와는 공중 전선(16칸까지)으로 이어집니다. 정보창의 "전선 잇기"로 직접 이어요. 전선 아래에는 무엇이든 지을 수 있어요.' },
  accu:       { n: '축전기', cat: 'elec', cost: { copper_plate: 30, circuit: 10, glass: 10 }, elec: true, bank: 3000, rate: 60, up: true,
                d: '남는 전기를 3000kJ까지 저장했다가 모자랄 때 초당 60kW까지 내보냅니다. 밤이나 가뭄에 대비하세요.' },
  coalgen:    { n: '화력 발전기', cat: 'elec', cost: { iron_plate: 20, circuit: 5 }, elec: true, gen: 60, fuel: 10, fluid: true, drink: 6,
                d: '석탄을 태워 전력 60kW를 만듭니다. 파이프로 물을 대면 50% 더 강해져요.' },
  pump:       { n: '펌프', cat: 'fluid', cost: { iron_plate: 10, gear: 5 }, fluid: true, pump: 20, up: true,
                d: '물 바로 옆에 두면 물을 초당 20 퍼 올립니다. 파이프로 보내세요.' },
  pipe:       { n: '파이프', cat: 'fluid', cost: { iron_plate: 1 }, line: true, fluid: true,
                d: '물을 이웃한 유체 기계로 전달합니다.' },
  mixer:      { n: '혼합기', cat: 'fluid', cost: { iron_plate: 15, gear: 10 }, kin: true, load: 4, fluid: true, drink: 8, recipes: 'mixer', out: true, up: true,
                d: '모래 2와 돌 1에 물을 섞어 콘크리트 2를 만듭니다. 회전력 4, 물 초당 8.' },
  rail:       { n: '레일', cat: 'rail', cost: { steel: 1, concrete: 1 }, line: true,
                d: '싣는 역과 내리는 역을 잇는 선로입니다. 갈림길 없이 한 줄로 이어 주세요.' },
  station:    { n: '화물역', cat: 'rail', cost: { steel_beam: 10, circuit: 10, concrete: 10 }, out: true, store: 80,
                d: '싣는 역은 컨베이어로 받은 물건을 화차에 싣고, 내리는 역은 받은 물건을 화살표 쪽으로 내보냅니다. 역마다 화차가 한 대 다닙니다.' },
  droneport:  { n: '드론 기지', cat: 'drone', cost: { steel: 5, circuit: 10, gear: 10 }, elec: true, use: 15, out: true, up: true,
                d: '드론이 물건을 날라 줍니다. 보내기 기지는 받은 물건을 40칸 안의 받기 기지로 10개씩 옮기고, 연료 보급 기지는 10칸 안의 용광로·증기 엔진·화력 발전기에 석탄을 채워요. 전기로 충전합니다(15kW). 업그레이드하면 드론이 늘어나요(최대 3대).' },
  pumpjack:   { n: '원유 펌프', cat: 'oil', cost: { steel: 20, gear: 20, motor: 4 }, kin: true, load: 6, oil: true, crude: 10, up: true,
                d: '유정 위에 놓으면 원유를 초당 10 뽑아 송유관으로 보냅니다. 회전력 6.' },
  oilpipe:    { n: '송유관', cat: 'oil', cost: { steel: 1 }, line: true, oil: true,
                d: '원유를 원유 펌프에서 정제소로 보냅니다. 물 파이프와는 섞이지 않아요.' },
  refinery:   { n: '정제소', cat: 'oil', cost: { steel_beam: 20, circuit: 20, concrete: 20 }, elec: true, use: 40, oil: true, burnOil: 10,
                recipes: 'refine', out: true, choose: true, up: true,
                d: '원유와 석탄으로 플라스틱이나 로켓 연료를 만듭니다. 전력 40kW, 원유 초당 10.' },
  laser:      { n: '레이저 드릴', cat: 'sf', cost: { steel_beam: 10, adv_circuit: 5, glass: 10 }, elec: true, use: 60, out: true, rate: 2, up: true,
                d: '어떤 광맥이든 초당 2개를 캡니다. 에테르 결정은 레이저 드릴로만 캘 수 있어요. 전력 60kW.' },
  resonator:  { n: '결정 공명기', cat: 'sf', cost: { steel_beam: 10, glass: 20, circuit: 10 }, elec: true, use: 40, recipes: 'resonate', out: true, up: true,
                d: '에테르 원석을 공명시켜 정제 결정으로 만듭니다. 전력 40kW.' },
  charger:    { n: '에너지 셀 충전기', cat: 'sf', cost: { steel_beam: 20, adv_circuit: 10, ether_crystal: 10 }, elec: true, use: 50, recipes: 'charge', out: true, up: true,
                d: '정제 결정 2와 배터리 1로 에너지 셀을 만듭니다. 전력 50kW.' },
  fusion:     { n: '핵융합로', cat: 'sf', cost: { steel_beam: 60, adv_circuit: 30, ether_crystal: 40, concrete: 40 }, elec: true, gen: 600, fuel: 30, fuelItem: 'energy_cell', up: true,
                d: '에너지 셀 하나로 30초 동안 전력 600kW를 냅니다. 연결된 전력망에 쓰는 곳이 있을 때만 셀을 태워요.' },
  qasm:       { n: '양자 조립기', cat: 'sf', cost: { steel_beam: 30, quantum_chip: 10, ether_crystal: 20 }, elec: true, use: 80, recipes: 'asm', out: true, choose: true, mul: 3, up: true,
                d: '조립기와 같은 레시피를 3배 빠르게 만듭니다. 전력 80kW. 기존 조립기 위에 바로 놓으면(끌어서 여러 대도) 레시피·방향·안의 재료를 그대로 이어받아 바뀌고, 조립기 재료는 돌려받아요.' },
  telepad:    { n: '순간이동 패드', cat: 'sf', cost: { graviton_coil: 2, quantum_chip: 4, steel_beam: 20 }, elec: true, use: 30, out: true,
                d: '보내기 패드에 들어온 물건을 같은 행성의 받기 패드로 곧바로 보냅니다(초당 4개). 받기 패드는 화살표 쪽으로 내보내요. 전력 30kW.' },
  excavator:  { n: '굴착기', cat: 'prod', size: 3, cost: { steel_beam: 60, gear: 60, circuit: 40, concrete: 40 }, elec: true, use: 150, out: true,
                d: '3×3 대형 기계. 아래에 걸친 광맥 칸마다 초당 0.5개씩, 최대 4.5개를 한꺼번에 캡니다(유정 제외). 광맥이 섞여 있으면 번갈아 내보내요. 전력 150kW. 누른 칸이 가운데가 돼요.' },
  turbine:    { n: '대형 증기 터빈', cat: 'elec', size: 3, cost: { steel_beam: 80, motor: 20, concrete: 60, iron_plate: 100 }, elec: true, gen: 400, fuel: 6, fuelCap: 24,
                fluid: true, drink: 30,
                d: '3×3 대형 발전기. 석탄과 물(초당 30)을 넣으면 전력 400kW를 냅니다. 물이 모자라면 그만큼 출력이 줄어요. 누른 칸이 가운데가 돼요.' },
  launchpad:  { n: '우주 발사대', cat: 'space', cost: { steel_beam: 100, concrete: 200, adv_circuit: 50 },
                d: '로켓 부품 50, 로켓 연료 50, 자동화 코어 1을 컨베이어로 넣으면 로켓을 쏠 수 있어요. 첫 발사에 성공하면 붉은 행성으로 갈 수 있습니다.' },
  floor_brick:    { n: '벽돌 바닥', cat: 'deco', cost: { stone: 1 }, line: true, floor: 1, d: '건물 아래에 까는 바닥입니다. 끌어서 칠하세요.' },
  floor_metal:    { n: '철판 바닥', cat: 'deco', cost: { iron_plate: 1 }, line: true, floor: 2, d: '건물 아래에 까는 바닥입니다. 끌어서 칠하세요.' },
  floor_concrete: { n: '콘크리트 바닥', cat: 'deco', cost: { concrete: 1 }, line: true, floor: 3, d: '건물 아래에 까는 바닥입니다. 끌어서 칠하세요.' },
  lamp:       { n: '가로등', cat: 'deco', cost: { credit: 5, iron_ingot: 2 }, elec: true, use: 2, deco: true,
                d: '전선에 이으면 밤에 주변을 밝힙니다. 전력 2kW.' },
  tree:       { n: '나무', cat: 'deco', cost: { credit: 3 }, deco: true, d: '공장 사이에 그늘을 만듭니다.' },
  flowerbed:  { n: '화단', cat: 'deco', cost: { credit: 4, stone: 2 }, deco: true, d: '작은 꽃밭입니다.' },
  monument:   { n: '기념비', cat: 'deco', hidden: true, size: 3, cost: { credit: 3000, concrete: 60, steel_beam: 40 }, deco: true,
                d: '크레딧으로 세우는 3×3 기념비. 하나마다 공장 등급의 생산 가치가 10% 올라가요(최대 5개, +50%).' },
  gearstatue: { n: '톱니 동상', cat: 'deco', cost: { credit: 40, stone: 6 }, deco: true, d: '돌 받침 위에서 천천히 도는 황동 톱니입니다.' },
  fountain:   { n: '분수', cat: 'deco', cost: { credit: 60, stone: 8 }, deco: true, d: '물줄기가 솟는 작은 분수입니다.' },
  workerstatue: { n: '일꾼 동상', cat: 'deco', cost: { credit: 100, iron_ingot: 4, stone: 4 }, deco: true, d: '렌치를 든 공장 일꾼 동상입니다.' },
  robotstatue: { n: '로봇 동상', cat: 'deco', cost: { credit: 250, iron_plate: 10 }, deco: true, d: '눈이 깜빡이는 네모난 로봇 동상입니다.' },
  rocketstatue: { n: '로켓 모형', cat: 'deco', cost: { credit: 600, steel_beam: 5 }, deco: true, d: '받침대 위에 세운 은빛 로켓 모형입니다.' },
  colossus:   { n: '거대 톱니상', cat: 'deco', size: 3, cost: { credit: 2500, stone: 40, iron_plate: 20 }, deco: true, d: '3×3 크기의 거대한 황금 톱니 조형물입니다. 공장의 자랑거리예요.' },
  flag:       { n: '깃발', cat: 'deco', cost: { credit: 10, iron_ingot: 1 }, deco: true, d: '바람에 날리는 공장 깃발입니다. 강풍이 불면 세게 펄럭여요.' },
  hub:        { n: '본부', cat: null, cost: {},
                d: '들어온 물건은 모두 창고에 쌓이고 목표 납품으로 집계됩니다.' },
};
const START_UNLOCK = ['belt', 'crossbelt', 'manifold', 'hubout', 'shaft', 'gearbox', 'waterwheel', 'drill', 'furnace',
  'floor_brick', 'floor_metal', 'lamp', 'tree', 'flowerbed', 'flag',
  'gearstatue', 'fountain', 'workerstatue', 'robotstatue', 'rocketstatue', 'colossus'];
// 업그레이드할 수 있는 건물과 레벨별 비용 (레벨 2, 3)
const UPGRADABLE = new Set(['drill', 'edrill', 'furnace', 'efurnace', 'crusher', 'press', 'assembler', 'alloy',
  'waterwheel', 'windmill', 'steam', 'dynamo', 'coalgen', 'pump', 'mixer', 'droneport', 'pumpjack', 'refinery', 'accu', 'laser', 'resonator', 'charger', 'fusion', 'qasm']);
// 행성 (지도마다 따로 저장, 창고·목표·업적은 함께 쓴다)
const WORLDS = {
  home: { n: '고향 행성', hub: '본부' },
  red:  { n: '붉은 행성', hub: '전초기지' },
};
// 크레딧 고급 개조 (원격 창고 단말기 · 드론 기지)
const ADV_MOD = {
  terminal:  { cost: { credit: 600 },  n: '고급 단말기', d: '꺼내기 속도 초당 8 → 16개' },
  droneport: { cost: { credit: 800 },  n: '장거리 드론', d: '보내기 범위 40 → 100칸, 한 번에 10 → 20개, 연료 보급 반경 10 → 20칸' },
};
const ADV_MOD_HIDDEN = true;   // 크레딧 고급 개조는 잠시 숨김(이미 개조한 건물은 그대로)
const MONUMENT_BONUS = 0.1, MONUMENT_MAX = 5;
const ROCKET = { rocket_part: 50, rocket_fuel: 50, core: 1 };

// ── 메가 프로젝트 (엔딩 뒤) ──────────────────────────────
// 단계마다 분당 납품 속도를 60초 유지하고 누적(속도 × 8분)을 채우면 완료. 단계가 오를수록 요구 속도가 커진다.
// 단계 하나를 마칠 때마다 공장 전체 속도 +2%.
const MEGA = [
  { id: 'elevator', n: '궤도 엘리베이터', stages: 4, base: { steel_beam: 40, concrete: 40, graviton_coil: 2 },
    d: '본부에서 하늘로 뻗는 거대한 승강 기둥입니다.' },
  { id: 'ring', n: '궤도 링', stages: 5, base: { quantum_chip: 10, energy_cell: 12, robot_arm: 4 },
    d: '행성을 감싸는 고리 모양 정거장입니다.' },
  { id: 'dyson', n: '다이슨 스웜', stages: 0, base: { core: 3, graviton_coil: 4, quantum_chip: 12 },
    d: '별을 둘러싸는 발전 위성 무리입니다. 끝없이 이어지고 단계마다 조금씩 어려워져요.' },
];
const MEGA_BONUS = 0.02;
const UPGRADE_COST = {
  2: { gear: 10, circuit: 5, credit: 5 },
  3: { steel_beam: 10, adv_circuit: 5, credit: 20 },
};
const LV_MUL = [1, 1, 1.5, 2];   // 예전 개별 업그레이드 (이제 쓰지 않음, 저장 호환용)

// ── 연구 ─────────────────────────────────────────────────
// 갈래(track)마다 단계가 있고, 한 단계를 마치면 그 갈래의 건물 전체가 강해진다.
// 완료한 연구는 extra.research.done에 "갈래id_단계" 로 저장된다. id는 바꾸지 말 것.
const RES_TIER = [
  { cost: { iron_plate: 60, copper_ingot: 40 }, t: 60, req: 'first_fire' },
  { cost: { gear: 80, circuit: 40 }, t: 120, req: 'electric' },
  { cost: { steel_beam: 60, adv_circuit: 30 }, t: 240, req: 'frame' },
];
const RESEARCH = [
  { id: 'mine',    n: '채굴 기술',   d: '드릴·전기 드릴·레이저 드릴·굴착기 속도', per: 0.25, levels: 3, types: ['drill', 'edrill', 'laser', 'excavator'] },
  { id: 'smelt',   n: '제련 기술',   d: '용광로·전기로·합금로 속도', per: 0.25, levels: 3, types: ['furnace', 'efurnace', 'alloy', 'blastfurnace'] },
  { id: 'process', n: '가공 기술',   d: '분쇄기·압착기·혼합기·결정 공명기 속도', per: 0.25, levels: 3, types: ['crusher', 'press', 'mixer', 'resonator'] },
  { id: 'craft',   n: '조립 기술',   d: '조립기·양자 조립기·셀 충전기·정제소 속도', per: 0.25, levels: 3, types: ['assembler', 'qasm', 'charger', 'refinery'] },
  { id: 'belt',    n: '물류 기술',   d: '모든 컨베이어 속도', per: 0.25, levels: 2, types: [] },
  { id: 'kinetic', n: '동력 기술',   d: '물레바퀴·풍차·증기 엔진 회전력', per: 0.25, levels: 3, types: ['waterwheel', 'windmill', 'steam'] },
  { id: 'power',   n: '발전 기술',   d: '발전기·화력 발전기·대형 증기 터빈·핵융합로 출력', per: 0.25, levels: 3, types: ['dynamo', 'coalgen', 'turbine', 'fusion'] },
  { id: 'fuel',    n: '연소 기술',   d: '석탄·에너지 셀이 타는 시간', per: 0.25, levels: 2, types: [] },
  { id: 'fluid',   n: '펌프 기술',   d: '펌프·원유 펌프 출력', per: 0.5, levels: 2, types: ['pump', 'pumpjack'] },
  { id: 'drone',   n: '드론 편대',   d: '드론 기지마다 드론 +1대, 드론 속도 +20%', per: 1, levels: 2, types: [] },
  { id: 'storage', n: '축전 기술',   d: '축전기 용량과 출력', per: 0.5, levels: 2, types: ['accu'] },
];
const RES_BY_TYPE = {};
for (const r of RESEARCH) for (const t of r.types) RES_BY_TYPE[t] = r;

// ── 목표 ─────────────────────────────────────────────────
// id는 저장 파일에 쓰이므로 바꾸지 말 것. 순서대로 진행되고 마지막이 엔딩.
// need: 누적 납품(목표가 시작된 뒤부터), rate: 분당 납품 속도. 속도를 GOAL_HOLD초 동안 유지해야 달성된다.
// 기다리는 시간이 아니라 공장 규모로 진행되도록, 누적은 목표 속도로 8분쯤이면 채워지는 양으로 둔다.
const GOAL_HOLD = 60;
const GOALS = [
  { id: 'first_fire', t: '첫 번째 불꽃', need: { iron_ingot: 60 },
    unlock: ['crusher', 'press', 'splitter', 'windmill', 'chest', 'chaindrive', 'shifter'],
    d: '물레바퀴로 드릴을 돌려 철광석과 석탄을 캐고, 용광로에서 녹인 철 주괴를 본부로 보내세요.' },
  { id: 'sheet_metal', t: '판금 공방', need: { iron_plate: 160, copper_ingot: 120 }, rate: { iron_plate: 20 },
    unlock: ['dynamo', 'cable', 'assembler', 'pole', 'ubelt', 'terminal'],
    d: '압착기로 철판을 만들고 구리광맥도 열어 보세요. 드릴을 여러 대 돌려야 합니다.' },
  { id: 'electric', t: '전기의 시대', need: { gear: 120, copper_wire: 320 }, rate: { gear: 15, copper_wire: 40 },
    unlock: ['efurnace', 'steam', 'coalgen', 'fastbelt', 'filter', 'pump', 'pipe'],
    d: '발전기로 회전력을 전기로 바꾸고, 조립기로 톱니와 구리선을 만드세요.' },
  { id: 'precision', t: '정밀 부품', need: { circuit: 160, glass: 120 }, rate: { circuit: 20, glass: 15 },
    unlock: ['alloy', 'edrill', 'mixer', 'floor_concrete', 'droneport', 'accu', 'firebrick', 'blastfurnace'],
    d: '회로를 조립하고, 분쇄기로 돌을 모래로 만들어 유리를 녹이세요.' },
  { id: 'steel', t: '강철 시대', need: { steel: 240, steel_beam: 120 }, rate: { steel: 30, steel_beam: 15 }, unlock: ['rail', 'station', 'excavator', 'ultrabelt', 'bigchest', 'monument'],
    d: '합금로에서 철 주괴와 석탄으로 강철을 만들고, 압착기로 강철 빔을 만드세요.' },
  { id: 'motor', t: '모터 라인', need: { motor: 120 }, rate: { motor: 15 }, unlock: ['pumpjack', 'oilpipe', 'refinery', 'turbine'],
    d: '톱니·회로·구리선을 한 조립기로 모아 모터를 만드세요.' },
  { id: 'frame', t: '강철 골조', need: { steel_beam: 320, circuit: 480 }, rate: { steel_beam: 40, circuit: 60 }, unlock: ['laser', 'resonator'],
    d: '공장을 크게 넓힐 때입니다. 강철 빔과 회로를 대량으로 납품하세요. 달성하면 먼 땅의 에테르 결정을 캘 레이저 드릴이 열려요.' },
  { id: 'advanced', t: '고급 부품', need: { adv_circuit: 160, battery: 120, ether_crystal: 160 }, rate: { adv_circuit: 20, battery: 15, ether_crystal: 20 }, unlock: ['charger', 'fusion', 'qasm'],
    d: '정밀 회로와 배터리 라인을 세우고, 레이저 드릴과 결정 공명기로 정제 결정을 모으세요.' },
  { id: 'servo', t: '서보 공정', need: { servo: 100, energy_cell: 64 }, rate: { servo: 12, energy_cell: 8 }, unlock: ['telepad'],
    d: '서보 모터를 만들고, 에너지 셀로 핵융합로를 돌려 전력을 키우세요.' },
  { id: 'robot_arm', t: '로봇 팔', need: { robot_arm: 48, quantum_chip: 64 }, rate: { robot_arm: 6, quantum_chip: 8 }, unlock: [],
    d: '로봇 팔과 양자 칩을 조립하세요. 양자 조립기가 있으면 훨씬 빨라요.' },
  { id: 'core', t: '자동화 코어', need: { core: 40 }, rate: { core: 4 }, unlock: ['launchpad'], ending: true,
    d: '로봇 팔, 양자 칩, 중력자 코일로 자동화 코어를 완성하면 공장이 스스로 돌아갑니다.' },
];
