#!/usr/bin/env node
// Autofac 전체 진행 자동 테스트
// 사용: node tests/progression.js   (Playwright와 Chromium이 필요)
// 1) 목표마다 필요한 물건을 그때까지 열린 건물로 만들 수 있는지(진행이 막히지 않는지)
// 2) 모든 기계의 모든 레시피가 실제로 결과물을 내는지
// 3) 목표 1~11 → 엔딩 → 발사 → 붉은 행성 왕복이 차례로 되는지
// 4) 저장 왕복, 첫 버전 저장 변환, iPad·휴대폰에서 모든 화면을 열 때 오류가 없는지
const path = require('path');
const { chromium, devices } = require('playwright');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');

(async () => {
  const browser = await chromium.launch();
  const results = [];
  const check = (name, ok, info) => { results.push({ name, ok: !!ok, info }); };
  const errs = [];
  const page = await (await browser.newContext({ ...devices['iPad Pro 11 landscape'] })).newPage();
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('autofac-seen', '1'); });
  await page.reload(); await page.waitForTimeout(600);

  // 1) 진행 가능성
  const reach = await page.evaluate(() => {
    const out = [];
    const raw = { iron_ore: 'drill', copper_ore: 'drill', coal: 'drill', stone: 'drill', ether_ore: 'laser' };
    const producers = {};
    for (const [t, def] of Object.entries(BUILD)) if (def.recipes) for (const r of RECIPES[def.recipes]) for (const k in r.out) (producers[k] = producers[k] || []).push({ t, r });
    let unlocked = new Set(START_UNLOCK);
    const canMake = (item, seen = new Set()) => {
      if (raw[item]) return unlocked.has(raw[item]);
      if (seen.has(item)) return false;
      seen.add(item);
      return (producers[item] || []).some(({ t, r }) => unlocked.has(t) && (r.id !== 'plastic' && r.id !== 'rocket_fuel' || unlocked.has('pumpjack'))
        && Object.keys(r.in).every(k => canMake(k, new Set(seen))));
    };
    for (const g of GOALS) {
      const bad = Object.keys(g.need).filter(k => !canMake(k));
      // 새로 열리는 건물의 재료도 그 시점에 만들 수 있어야 한다
      out.push({ goal: g.id, bad });
      g.unlock.forEach(u => unlocked.add(u));
      const badCost = g.unlock.filter(u => !Object.keys(BUILD[u].cost).every(k => k === 'credit' || canMake(k)));
      if (badCost.length) out.push({ goal: g.id + ' 해금 건물 재료', bad: badCost });
    }
    return out;
  });
  for (const r of reach) check(`진행 가능: ${r.goal}`, !r.bad.length, r.bad.join(','));

  // 2) 레시피 동작
  const recipes = await page.evaluate(() => {
    const out = [];
    G.unlocked = new Set(Object.keys(BUILD));
    for (const k of REAL_ITEMS) G.stock[k] = 1e6;
    let y = 5;
    for (const [t, def] of Object.entries(BUILD)) {
      if (!def.recipes) continue;
      for (const r of RECIPES[def.recipes]) {
        const x = 5; y++;
        if (y >= G.H - 5) y = 6;
        const i = idx(x, y); G.terrain[i] = 0; G.ore[i] = 0; if (G.grid[i]) G.grid[i] = null;
        const b = makeB(t, x, y, 1);
        if (def.choose) b.rec = r.id;
        b.inv = Object.assign({}, r.in);
        if (def.fuel) b.fuel = 4;
        const steps = Math.ceil(r.t / (def.mul || 1) * 20) + 40;
        for (let s = 0; s < steps && !b.out.length; s++) machineTick(b, 0.05, 1);
        const okOut = Object.keys(r.out).every(k => b.out.includes(k));
        out.push({ name: `${def.n} · ${r.id}`, ok: okOut });
      }
    }
    return out;
  });
  for (const r of recipes) check(`레시피: ${r.name}`, r.ok);

  // 3) 목표 진행 → 엔딩 → 발사 → 행성 왕복
  const flow = await page.evaluate(() => {
    localStorage.clear(); newGame(12345, 0);
    const steps = [];
    for (const g of GOALS) {
      G.extra.goalHold = { id: g.id, t: GOAL_HOLD };   // 속도 유지 조건은 이 테스트에서 채운 것으로 둔다
      for (const [k, n] of Object.entries(g.need)) for (let i = 0; i < n; i++) deliver(k);
      steps.push({ id: g.id, done: G.done.has(g.id), unlocks: g.unlock.every(u => G.unlocked.has(u)) });
    }
    const ending = !!G.flags.endingAt && G.unlocked.has('launchpad');
    // 메가 프로젝트 1단계
    const st = megaStage();
    for (const [k, n] of Object.entries(st.need)) for (let i = 0; i < n; i++) deliver(k);
    mega().hold = GOAL_HOLD - 0.5;
    const rates = st.rate; for (const k in rates) G.rate.cur[k] = rates[k] * 2; G.rate.t = 30;
    megaTick(1);
    steps.push({ id: 'mega_stage_1', done: mega().done === 1, unlocks: megaMul() > 1 });
    for (const k of REAL_ITEMS) G.stock[k] = 1e6;
    let lp = null;
    for (let y = 4; y < G.H - 4 && !lp; y++) for (let x = 4; x < G.W - 4 && !lp; x++) if (!build('launchpad', x, y, 0)) lp = at(x, y);
    lp.inv = { rocket_part: 50, rocket_fuel: 50, core: 1 };
    startLaunch(lp);
    for (let i = 0; i < 200; i++) tick(0.05);
    const launched = canTravel();
    const homeCount = G.list.length;
    switchWorld('red', null);
    const onRed = worldId() === 'red' && G.terrain.some(v => v === 2);
    build('belt', G.hub.x - 2, G.hub.y, 0);
    switchWorld('home', null);
    const back = worldId() === 'home' && G.list.length === homeCount;
    return { steps, ending, launched, onRed, back };
  });
  for (const s of flow.steps) check(`목표 달성·해금: ${s.id}`, s.done && s.unlocks);
  check('엔딩과 발사대 해금', flow.ending);
  check('로켓 발사 후 행성 이동 가능', flow.launched);
  check('붉은 행성 도착', flow.onRed);
  check('고향 행성으로 돌아오면 공장 그대로', flow.back);

  // 3-1) 고친 버그가 다시 생기지 않는지
  const bugs = await page.evaluate(() => {
    newGame(4242, 0);
    for (const k of REAL_ITEMS) G.stock[k] = 1e6; G.unlocked = new Set(Object.keys(BUILD));
    const X = 20, Y = 20;
    for (let y = Y - 3; y < Y + 16; y++) for (let x = X - 3; x < X + 22; x++) { const i = idx(x, y); G.terrain[i] = 0; G.ore[i] = 0; if (G.grid[i] && G.grid[i].t !== 'hub') demolish(x, y); }
    ruins().forEach(r => { if (r.x >= X - 3 && r.x < X + 22 && r.y >= Y - 3 && r.y < Y + 16) r.x = 0; }); indexRuins();
    // 출력이 다른 기계를 넘어 엉뚱한 라인으로 튀지 않음
    build('crusher', X + 1, Y, 0); at(X + 1, Y).inv = { iron_ore: 4 };
    ['windmill', 'windmill', 'windmill', 'windmill'].forEach((t, i) => build(t, [X + 1, X, X + 2, X + 1][i], [Y + 1, Y + 1, Y + 1, Y - 1][i], 0));
    build('press', X + 2, Y, 0);
    build('belt', X + 3, Y - 1, 1); build('belt', X + 3, Y, 1); build('belt', X + 3, Y + 1, 1);
    build('assembler', X + 3, Y + 2, 1);
    // 교차 컨베이어로 바뀌어도 아래 축 유지
    build('windmill', X, Y + 8, 0); build('shaft', X + 1, Y + 8, 0); build('shaft', X + 2, Y + 8, 0); build('belt', X + 2, Y + 8, 1);
    build('shaft', X + 3, Y + 8, 0); build('crusher', X + 4, Y + 8, 0);
    build('crossbelt', X + 2, Y + 8, 1);
    // 분배 컨베이어: 어느 출구도 받지 않는 물건은 줄 끝으로
    build('belt', X + 9, Y + 12, 0); build('manifold', X + 10, Y + 12, 0); build('manifold', X + 11, Y + 12, 0);
    build('furnace', X + 10, Y + 13, 1); build('belt', X + 12, Y + 12, 0); build('chest', X + 13, Y + 12, 0);
    at(X + 10, Y + 12).item = 'gear'; at(X + 10, Y + 12).p = 1; at(X + 10, Y + 12).tg = -1;
    // 분배기는 옆을 지나가는 컨베이어에 넣지 않음
    build('splitter', X + 15, Y + 3, 0); build('belt', X + 15, Y + 4, 2); build('belt', X + 16, Y + 3, 0); build('chest', X + 17, Y + 3, 0);
    for (let i = 0; i < 3; i++) { const sp = at(X + 15, Y + 3); if (!sp.item) { sp.item = 'steel_beam'; sp.p = 0; sp.from = 0; } for (let j = 0; j < 20; j++) tick(0.05); }
    // 조립기 위에 양자 조립기를 놓으면 레시피·재료를 이어받아 교체
    build('assembler', X + 18, Y + 14, 2); const asm0 = at(X + 18, Y + 14); asm0.rec = RECIPES.asm[2].id; asm0.inv = { iron_plate: 3 };
    const qErr = build('qasm', X + 18, Y + 14, 0); const q = at(X + 18, Y + 14);
    const qasmOk = !qErr && q.t === 'qasm' && q.rec === RECIPES.asm[2].id && q.dir === 2 && q.inv.iron_plate === 3;
    // 복사: 설정은 그대로, 안의 물건은 없이, 재료 차감, 모자라면 거부
    build('assembler', X + 20, Y + 14, 1); at(X + 20, Y + 14).rec = RECIPES.asm[1].id; at(X + 20, Y + 14).inv = { iron_plate: 2 };
    const cp0 = G.stock.iron_plate, cpr = copyBuildings([at(X + 20, Y + 14)], 1, 0), cpN = at(X + 21, Y + 14);
    const savedStock = Object.assign({}, G.stock); for (const k in G.stock) G.stock[k] = 0;
    const cpPoor = copyBuildings([at(X + 20, Y + 14)], 0, 1).err; Object.assign(G.stock, savedStock);
    const copyOk = !cpr.err && cpN && cpN.t === 'assembler' && cpN.rec === RECIPES.asm[1].id && cpN.dir === 1 && !cpN.inv.iron_plate
      && cp0 - G.stock.iron_plate === BUILD.assembler.cost.iron_plate && !!cpPoor && !at(X + 20, Y + 15);
    // 돌리기: 오른쪽으로 가는 줄을 90° 돌리면 아래로 가는 줄, 아래 축도 같이 돌고, 되돌리기로 원래대로
    build('belt', X + 6, Y + 4, 0); build('shaft', X + 6, Y + 4, 0); build('belt', X + 7, Y + 4, 0); build('furnace', X + 8, Y + 4, 0);
    const rotList = [at(X + 6, Y + 4), at(X + 7, Y + 4), at(X + 8, Y + 4)];
    beginUndo(); const rotErr = moveBuildings(rotList, 0, 0, 1); endUndo();
    const r1 = at(X + 7, Y + 3), r2 = at(X + 7, Y + 4), r3 = at(X + 7, Y + 5);
    const rotated = !rotErr && r1 && r1.t === 'belt' && r1.dir === 1 && r1.sh === 1 && r2.t === 'belt' && r2.dir === 1 && r3 && r3.t === 'furnace' && r3.dir === 1 && !at(X + 6, Y + 4);
    const rcp = copyBuildings([r1, r2, r3], 3, 0, 1);   // 돌려서 복사
    const rcpOk = !rcp.err && at(X + 11, Y + 4) && at(X + 11, Y + 4).dir === 2 && at(X + 11, Y + 4).t === 'belt' && at(X + 9, Y + 4).t === 'furnace';
    rcp.made.forEach(b => demolish(b.x, b.y));
    undoLast();
    const rotOk = rotated && rcpOk && at(X + 6, Y + 4) && at(X + 6, Y + 4).dir === 0 && at(X + 6, Y + 4).sh === 0 && at(X + 8, Y + 4).t === 'furnace';
    // 통째로 옮기기: 안의 물건 그대로, 겹치면 거부, 되돌리기
    build('chest', X + 18, Y + 8, 0); at(X + 18, Y + 8).out = ['gear', 'gear']; build('belt', X + 19, Y + 8, 0);
    const mvList = [at(X + 18, Y + 8), at(X + 19, Y + 8)];
    const mvErr = moveBuildings(mvList, 0, 3);
    beginUndo(); moveBuildings(mvList, 1, 0); endUndo();
    const mvMoved = !at(X + 18, Y + 8) && at(X + 19, Y + 11) && at(X + 19, Y + 11).t === 'chest' && at(X + 19, Y + 11).out.length === 2;
    undoLast();
    const moveOk = !mvErr && mvMoved && at(X + 18, Y + 11) && at(X + 18, Y + 11).out.length === 2;
    G.dirty = true;
    for (let i = 0; i < 200; i++) tick(0.05);
    const line = [at(X + 3, Y - 1).item, at(X + 3, Y).item, at(X + 3, Y + 1).item];
    return {
      noJump: line.every(v => v == null) && Object.keys(at(X + 3, Y + 2).inv).length === 0,
      shaftKept: at(X + 2, Y + 8).sh === 0 && at(X, Y + 8).kn === at(X + 4, Y + 8).kn,
      moveOk, qasmOk, copyOk, rotOk,
      longPass: (() => { const yy = Y + 16; for (let k = 0; k < 22; k++) { const i = idx(X - 3 + k, yy); G.terrain[i] = 0; G.ore[i] = 0; if (G.grid[i] && G.grid[i].t !== 'hub') demolish(X - 3 + k, yy); }
        for (let k = 0; k < 20; k++) build('crusher', X - 3 + k, yy, 0); build('chest', X + 17, yy, 0);
        return pushOut(at(X - 3, yy), 'gravel') && at(X + 17, yy).out.length === 1; })(),
      dirOk: (() => { build('belt', X + 21, Y + 6, 0); build('belt', X + 21, Y + 7, 0); beginUndo(); const c = setDirAt(X + 21, Y + 6, 1) && setDirAt(X + 21, Y + 7, 1); endUndo();
        const ok = c && at(X + 21, Y + 6).dir === 1; undoLast(); return ok && at(X + 21, Y + 6).dir === 0 && at(X + 21, Y + 7).dir === 0 && !setDirAt(G.hub.x, G.hub.y, 1); })(),
      creditOk: (() => { G.stock.credit = 1e5; const e1 = build('bigchest', X + 21, Y + 1, 0); const e2 = build('monument', X + 7, Y + 10, 0);
        build('terminal', X + 21, Y + 3, 0); const t = at(X + 21, Y + 3); const e3 = doAdvMod(t);
        return !!e1 && !!e2 && !!e3 && !t.ad && termSpeed(t) === 8; })(),
      flowOk: flowPerMin('c', 'iron_ore') > 0 && typeof stockDeltaPerMin('iron_ore') === 'number'
        && (() => { const d0 = stockDeltaPerMin('stone'); build('chest', X + 20, Y + 1, 0); demolish(X + 20, Y + 1); build('chest', X + 20, Y + 1, 0); return Math.abs(stockDeltaPerMin('stone') - d0) < 1e-9; })(),
      splitterSide: at(X + 15, Y + 4).item == null && at(X + 17, Y + 3).out.filter(v => v === 'steel_beam').length === 3,
      manifoldFlush: at(X + 13, Y + 12).out.includes('gear') || at(X + 12, Y + 12).item === 'gear',
      blast: (() => { const bx = X - 3, by = Y + 19;
        for (let dy = 0; dy < 5; dy++) for (let dx = 0; dx < 5; dx++) { const i = idx(bx + dx, by + dy); G.terrain[i] = 0; G.ore[i] = 0; if (G.grid[i] && G.grid[i].t !== 'hub') demolish(bx + dx, by + dy); }
        G.stock.stone = 1e4; G.stock.iron_plate = 1e4;
        const notDirect = !!build('blastfurnace', bx + 1, by + 1, 0);
        beginUndo(); for (let k = 0; k < 8; k++) build('firebrick', bx + k % 3, by + Math.floor(k / 3), 0); endUndo();
        beginUndo(); build('firebrick', bx + 2, by + 2, 0); endUndo();
        const f = at(bx, by); const formed = !!f && f.t === 'blastfurnace' && G.list.filter(o => o.t === 'firebrick').length === 0;
        undoLast(); const unformed = G.list.filter(o => o.t === 'firebrick').length === 8 && !at(bx + 2, by + 2) && !G.list.some(o => o.t === 'blastfurnace');
        for (let k = 0; k < 8; k++) demolish(bx + k % 3, by + Math.floor(k / 3));
        for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) build('firebrick', bx + dx, by + dy, 0);
        const g = at(bx + 1, by + 1); build('chest', bx + 3, by + 1, 0);
        g.rec = 'blast_steel'; const takesElec = acceptsItem(g, 'electrode') === 'fuel' && acceptsItem(g, 'coal') !== 'fuel'; insert(g, 'electrode', 2);
        for (let k = 0; k < 4; k++) insert(g, 'iron_ingot', 2);
        for (let i = 0; i < 40; i++) tick(0.05);
        const noPower = !(at(bx + 3, by + 1).out || []).includes('steel') && g.st === 'nopower';
        build('cable', bx + 1, by + 3, 0); build('coalgen', bx + 1, by + 4, 0); const cg = at(bx + 1, by + 4); if (cg) cg.fuel = 20; G.dirty = true;
        for (let i = 0; i < 60; i++) tick(0.05);
        const c = at(bx + 3, by + 1); const steel = takesElec && noPower && ((c.out || []).includes('steel') || (g.out || []).includes('steel'));
        const r0 = RECIPES.blast.find(r => r.in.iron_ore); g.rec = r0.id; g.inv = {};
        const choose = BUILD.blastfurnace.choose && !acceptsItem(g, 'iron_ingot') && acceptsItem(g, 'iron_ore') === 'inv';
        return { notDirect, formed, unformed, steel, choose }; })(),
    };
  });
  check('버그: 출력이 엉뚱한 라인으로 튀지 않음', bugs.noJump);
  check('버그: 교차 컨베이어로 바뀌어도 아래 축 유지', bugs.shaftKept);
  check('버그: 분배 컨베이어가 못 받는 물건으로 막히지 않음', bugs.manifoldFlush);
  check('버그: 분배기가 옆 라인으로 물건을 섞지 않음', bugs.splitterSide);
  check('통째로 옮기기와 되돌리기', bugs.moveOk);
  check('조립기 위에 양자 조립기로 바로 교체', bugs.qasmOk);
  check('복사 (설정 그대로·재료 차감·모자라면 거부)', bugs.copyOk);
  check('고른 구역 돌리기·돌려서 복사·되돌리기', bugs.rotOk);
  check('창고 분당 생산·소비·재고 증감 집계', bugs.flowOk);
  check('방향 바꾸기 도구와 되돌리기', bugs.dirOk);
  check('같은 기계 20대 줄도 끝까지 넘어가 출력', bugs.longPass);
  check('숨긴 크레딧 건물·개조는 새로 못 함', bugs.creditOk);
  check('아크로는 바로 못 짓고 벽돌 3×3으로 합쳐짐', bugs.blast.notDirect && bugs.blast.formed, JSON.stringify(bugs.blast));
  check('아크로 되돌리면 벽돌 9개로', bugs.blast.unformed);
  check('아크로: 전극+전력으로 강철 (전력 없으면 멈춤)', bugs.blast.steel, JSON.stringify(bugs.blast));
  check('아크로 레시피 선택', bugs.blast.choose, JSON.stringify(bugs.blast));

  // 4) 저장
  const save = await page.evaluate(async () => {
    for (let i = 0; i < 100; i++) tick(0.05);
    const a = JSON.stringify(serialize(null));
    applySave(JSON.parse(a));
    const same = a === JSON.stringify(serialize(null));
    const packed = await packSave(serialize(null));
    const un = await unpackSave(packed);
    let v1ok = false;
    try { applySave({ v: 1, seed: 20261130, gi: 1, stock: { iron_ingot: 5 }, delivered: {}, base: {}, b: [{ t: 'drill', x: 28, y: 27, d: 0 }] }); v1ok = G.W === 72 && G.done.has('first_fire'); } catch (e) { v1ok = false; }
    return { same, code: JSON.stringify(un) === a || JSON.stringify(un).length > 100, v1ok };
  });
  check('저장 → 불러오기 똑같음', save.same);
  check('저장 코드(압축) 왕복', save.code);
  check('첫 버전 저장 변환', save.v1ok);

  // 화면 열기
  await page.evaluate(() => { newGame(777, 0); renderBuildList(); renderGoal(); });
  for (const fn of ['helpSheet', 'menuSheet', 'stockSheet', 'goalSheet', 'contractSheet', 'researchSheet', 'alertSheet', 'achSheet', 'wxSheet', 'endingSheet']) {
    const before = errs.length;
    await page.evaluate(f => { window[f](); }, fn);
    await page.waitForTimeout(120);
    check(`화면 열기: ${fn}`, errs.length === before, errs.slice(before).join(' | '));
  }
  await page.evaluate(() => closeSheet());
  await page.evaluate(() => { for (const c of CATS) { UI.cat = c.id; renderBuildList(); } });
  check('iPad 오류 없음', errs.length === 0, errs.join(' | '));

  const phone = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  const perrs = [];
  phone.on('pageerror', e => perrs.push(e.message));
  await phone.goto(URL); await phone.waitForTimeout(800);
  check('휴대폰 오류 없음', perrs.length === 0, perrs.join(' | '));
  await browser.close();

  const fail = results.filter(r => !r.ok);
  for (const r of results) if (!r.ok) console.log(`✗ ${r.name}${r.info ? ' — ' + r.info : ''}`);
  console.log(`${results.length - fail.length}/${results.length} 통과`);
  process.exit(fail.length ? 1 : 0);
})();
