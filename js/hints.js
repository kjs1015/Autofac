'use strict';
// ── 목표별 "다음 할 일" 안내 ─────────────────────────────
// 각 목표의 단계를 차례로 확인해 아직 안 한 첫 단계를 목표 카드에 보여 준다.
const hasB = (t, f) => G.list.some(b => b.t === t && (!f || f(b)));
const oreUnder = (b, o) => G.ore[idx(b.x, b.y)] === o;
const anyRec = id => G.list.some(b => (b.t === 'assembler' || b.t === 'qasm') && b.rec === id);
const got = k => (G.delivered[k] || 0) > 0;
const GOAL_HINTS = {
  first_fire: [
    ['강가에 물레바퀴를 놓으세요 (회전력 탭)', () => hasB('waterwheel', b => b.water)],
    ['철광맥 위에 회전 드릴을 놓고 축으로 물레바퀴와 이으세요', () => hasB('drill', b => oreUnder(b, 1) && kinOk(b))],
    ['검은 석탄층에도 드릴을 놓으세요', () => hasB('drill', b => oreUnder(b, 3) && kinOk(b))],
    ['석탄 용광로를 놓고 광석과 석탄을 컨베이어로 넣으세요', () => hasB('furnace', b => b.fuel > 0 || b.burn > 0)],
    ['용광로 출구에서 본부까지 컨베이어를 까세요', () => got('iron_ingot')],
    ['드릴과 용광로를 늘려 철 주괴를 더 모으세요 (기계를 고르고 끌면 줄지어 놓여요)', () => false],
  ],
  sheet_metal: [
    ['압착기를 놓아 철 주괴를 철판으로 만드세요 (가공 탭)', () => hasB('press')],
    ['청록색 구리광맥에도 드릴을 놓으세요', () => hasB('drill', b => oreUnder(b, 2))],
    ['드릴을 여러 대 줄지어 놓으면 빨라요. 분배 컨베이어로 용광로 줄에 고르게 나눠 보세요', () => hasB('manifold')],
    ['연구 버튼에서 채굴·제련 연구를 시작해 보세요', () => research().done.length > 0 || !!research().cur],
    ['철판과 구리 주괴 라인을 늘려 납품하세요', () => false],
  ],
  electric: [
    ['발전기를 회전력 네트워크에 이으세요 (전기 탭)', () => hasB('dynamo', b => kinOk(b))],
    ['전선이나 전신주로 조립기에 전기를 이으세요', () => hasB('assembler', b => elecRatio(b) > 0)],
    ['조립기 하나는 톱니 레시피로 정하세요', () => anyRec('gear')],
    ['다른 조립기는 구리선 레시피로 정하세요', () => anyRec('copper_wire')],
    ['톱니와 구리선을 본부로 보내세요', () => false],
  ],
  precision: [
    ['조립기를 회로 레시피로 정하세요 (철판 + 구리선)', () => anyRec('circuit')],
    ['분쇄기로 돌을 모래로 만드세요', () => hasB('crusher')],
    ['모래를 용광로에 넣어 유리를 만드세요', () => got('glass')],
    ['회로와 유리를 본부로 보내세요', () => false],
  ],
  steel: [
    ['합금로를 놓고 철 주괴와 석탄을 넣으세요', () => hasB('alloy')],
    ['압착기로 강철을 강철 빔으로 누르세요', () => got('steel_beam')],
    ['강철과 강철 빔을 본부로 보내세요', () => false],
  ],
  motor: [
    ['조립기 하나에 톱니·회로·구리선을 모아 모터를 만드세요', () => anyRec('motor')],
    ['재료가 여러 가지면 분배 컨베이어나 선별기로 나누면 편해요', () => hasB('manifold') || hasB('filter')],
    ['모터를 본부로 보내세요. 다음 목표를 위해 원유 펌프와 정제소도 준비해 두세요', () => false],
  ],
  frame: [
    ['유정 위에 원유 펌프를 놓고 송유관으로 정제소에 이으세요', () => hasB('refinery', b => oilRatio(b) > 0)],
    ['강철 빔과 회로 라인을 크게 늘리세요 (창고에서 분당 납품 확인)', () => false],
  ],
  advanced: [
    ['먼 곳의 보라색 에테르 결정에 레이저 드릴을 놓으세요 (첨단 탭)', () => hasB('laser', b => oreUnder(b, CRYSTAL))],
    ['결정 공명기로 정제 결정을 만드세요', () => hasB('resonator')],
    ['조립기를 정밀 회로 레시피로 정하세요', () => anyRec('adv_circuit')],
    ['조립기를 배터리 레시피로 정하세요', () => anyRec('battery')],
    ['정밀 회로·배터리·정제 결정을 본부로 보내세요', () => false],
  ],
  servo: [
    ['에너지 셀 충전기를 놓으세요 (결정 2 + 배터리 1)', () => hasB('charger')],
    ['핵융합로에 에너지 셀을 넣어 전력을 키우세요', () => hasB('fusion', b => b.burn > 0)],
    ['조립기를 서보 모터 레시피로 정하세요', () => anyRec('servo')],
    ['서보 모터와 에너지 셀을 본부로 보내세요', () => false],
  ],
  robot_arm: [
    ['양자 조립기를 놓으면 조립이 3배 빨라요', () => hasB('qasm')],
    ['양자 칩 레시피로 조립하세요 (결정 + 정밀 회로 + 플라스틱)', () => anyRec('quantum_chip')],
    ['로봇 팔 레시피로 조립하세요', () => anyRec('robot_arm')],
    ['로봇 팔과 양자 칩을 본부로 보내세요', () => false],
  ],
  core: [
    ['중력자 코일을 조립하세요 (셀 + 양자 칩 + 강철 빔)', () => anyRec('graviton_coil')],
    ['자동화 코어를 조립하세요', () => anyRec('core')],
    ['자동화 코어를 본부로 보내면 엔딩이에요', () => false],
  ],
};
// [{t, ok}] 목록과 아직 안 한 첫 단계
function goalSteps(g) {
  const steps = (GOAL_HINTS[g.id] || []).map(([t, f]) => { let ok = false; try { ok = !!f(); } catch (e) { ok = false; } return { t, ok }; });
  return steps;
}
function nextHint(g) {
  const s = goalSteps(g).find(x => !x.ok);
  return s ? s.t : '';
}
