'use strict';
// ── 시작 · 루프 ──────────────────────────────────────────
(function () {
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const view = { w: 0, h: 0, dpr: 1 };
  const camState = () => ({ x: Math.round(cam.x), y: Math.round(cam.y), z: Math.round(cam.z * 100) / 100 });

  function resize() {
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    view.w = cv.clientWidth; view.h = cv.clientHeight;
    const tb = document.getElementById('toolbar');
    if (tb) document.documentElement.style.setProperty('--tb-h', tb.offsetHeight + 'px');
    cv.width = Math.round(view.w * view.dpr);
    cv.height = Math.round(view.h * view.dpr);
    clampCam(cv);
  }

  function centerOnHub() { const c = hubCenter(); cam.x = c.x; cam.y = c.y; }

  function afterLoad(s) {
    terrainCanvas = null;
    if (s && s.cam && isFinite(s.cam.x) && isFinite(s.cam.y)) { cam.x = s.cam.x; cam.y = s.cam.y; cam.z = +s.cam.z || 1; }
    else { centerOnHub(); cam.z = 1; }
    closeInspect();
    renderBuildList(); renderGoal(); setTool('hand');
    clampCam(cv);
  }

  function startFresh(created) {
    newGame((Math.random() * 1e9) | 0, created);
    afterLoad(null);
  }

  // 백업에서 불러오기: 실패하면 원래 진행으로 되돌린다
  function loadFrom(data, label) {
    const before = serialize(camState());
    try {
      const s = applySave(data);
      afterLoad(s);
      saveLocal(camState());
      if (Cloud.checked) cloudSave(camState(), true);
      toast(label, 'good');
      return true;
    } catch (e) {
      try { applySave(before); afterLoad(before); } catch (e2) { startFresh(0); }
      toast('불러오지 못했어요: ' + ((e && e.message) || '형식이 맞지 않아요'), 'bad');
      return false;
    }
  }

  function boot(hotData) {
    // 1) 업데이트 직후 상태 → 2) 이 기기 저장(본 → 백업 → 첫 버전) → 3) 새 게임
    let loaded = null;
    const cands = [];
    if (hotData && hotData.save) cands.push({ data: hotData.save });
    cands.push(...readLocalCandidates());
    for (const c of cands) {
      try { loaded = applySave(c.data); break; } catch (e) { /* 다음 후보 */ }
    }
    if (!loaded) newGame((Math.random() * 1e9) | 0, 0);

    G.onGoal = g => {
      toast(`목표 달성: ${g.t}` + (g.unlock.length ? ` · ${g.unlock.map(u => BUILD[u].n).join(', ')} 해금` : ''), 'good');
      renderBuildList(); renderGoal();
      saveLocal(camState());
      if (g.ending) setTimeout(endingSheet, 600);
    };

    buildToolbar();
    setupInput(cv);
    setupInspect();
    window.addEventListener('resize', resize);
    resize();
    afterLoad(loaded);
    updateRotBtn();

    document.getElementById('goalCard').addEventListener('click', goalSheet);
    document.getElementById('btnStock').addEventListener('click', stockSheet);
    document.getElementById('btnMenu').addEventListener('click', menuSheet);
    document.getElementById('btnReq').addEventListener('click', contractSheet);
    document.getElementById('btnAlert').addEventListener('click', alertSheet);
    document.getElementById('btnResearch').addEventListener('click', researchSheet);
    setupMini();
    setupConfirm();
    document.getElementById('wxChip').addEventListener('click', wxSheet);
    document.getElementById('gradeChip').addEventListener('click', achSheet);
    document.getElementById('sheet').addEventListener('click', onSheetClick);

    let firstRun = true;
    try { firstRun = !localStorage.getItem('autofac-seen'); localStorage.setItem('autofac-seen', '1'); } catch (e) { /* 무시 */ }
    if (firstRun && !loaded) helpSheet();

    // 업데이트 시 상태 유지
    const hot = window.claude && window.claude.hot;
    if (hot && typeof hot.snapshot === 'function') {
      try { hot.snapshot(() => ({ save: serialize(camState()) })); } catch (e) { /* 무시 */ }
    }

    // 클라우드: 연결 → 더 최신이면 불러오기 → 이후 주기 저장
    (async () => {
      if (!(await cloudConnect())) return;
      const data = await cloudLoad();
      if (data && isNewer(data, { created: G.created, playTime: G.playTime, savedAt: G.savedAt })) {
        try {
          const s = applySave(data);
          afterLoad(s);
          saveLocal(camState());
          toast('클라우드에 있던 최신 진행을 불러왔어요', 'good');
        } catch (e) { /* 망가진 클라우드 저장은 무시하고 지금 진행을 올린다 */ }
      }
      if (Cloud.checked) cloudSave(camState());
    })();

    let alertAcc = 0;
    let last = performance.now(), acc = 0, uiAcc = 0, stockAcc = 0, saveAcc = 0, cloudAcc = 0;
    const STEP = 1 / 20;
    function frame(now) {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      acc += dt;
      while (acc >= STEP) { tick(STEP); acc -= STEP; }
      uiAcc += dt; saveAcc += dt; cloudAcc += dt;
      alertAcc += dt;
      if (alertAcc > 1) { alertAcc = 0; computeAlerts(); }
      if (uiAcc > 0.3) {
        uiAcc = 0;
        renderMini(view);
        renderGoal();
        renderStatus();
        if (sheetKind === 'research') updateResearchProgress();
        if (sheetKind === 'stock' && ++stockAcc % 3 === 0) updateStockSheet();
        refreshAffordable();
        if (UI.sel) renderInspect();
      }
      if (saveAcc > 10) { saveAcc = 0; saveLocal(camState()); }
      if (cloudAcc > 60) {
        cloudAcc = 0;
        if (Cloud.checked) cloudSave(camState());
        else if (Cloud.col && !Cloud.busy) cloudLoad().then(d => {   // 처음에 못 읽었으면 다시 시도
          if (d && isNewer(d, { created: G.created, playTime: G.playTime, savedAt: G.savedAt })) loadFrom(d, '클라우드에 있던 최신 진행을 불러왔어요');
        });
      }
      render(ctx, cam, view, UI);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    const flush = () => { saveLocal(camState()); if (Cloud.checked) cloudSave(camState()); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    window.addEventListener('pagehide', flush);
  }

  async function onSheetClick(e) {
    if (e.target.id === 'sheet' || e.target.closest('[data-close]')) { closeSheet(); return; }
    const m = e.target.closest('[data-m]');
    if (!m) return;
    const $id = id => document.getElementById(id);
    switch (m.dataset.m) {
      case 'help': helpSheet(); break;
      case 'fulfil': {
        const c = contracts();
        const slot = c.slots.concat([c.weekly]).find(x => x && x.id === m.dataset.id);
        const err = fulfil(slot);
        toast(err || '의뢰를 완료했어요! 보상을 창고에 넣었어요', err ? 'bad' : 'good');
        if (!err) { refreshAffordable(); saveLocal(camState()); }
        contractSheet();
        break;
      }
      case 'alert': jumpToAlert(m.dataset.k); break;
      case 'travel': travelTo(m.dataset.id); break;
      case 'research': {
        const err = startResearch(m.dataset.id);
        toast(err === 'queued' ? '연구를 예약했어요' : err || '연구를 시작했어요', err && err !== 'queued' ? 'bad' : 'good');
        refreshAffordable(); { const sc = document.querySelector('#sheet .card').scrollTop; researchSheet(); document.querySelector('#sheet .card').scrollTop = sc; }
        break;
      }
      case 'rcancel': { cancelResearch(m.dataset.id); refreshAffordable(); const sc = document.querySelector('#sheet .card').scrollTop; researchSheet(); document.querySelector('#sheet .card').scrollTop = sc; toast('연구를 취소했어요', ''); break; }
      case 'toggle-hint': G.settings.noHint = !G.settings.noHint; renderGoal(); goalSheet(); break;
      case 'toggle-night': G.settings.noNight = !G.settings.noNight; wxSheet(); break;
      case 'center': centerOnHub(); closeSheet(); break;
      case 'save': {
        const ok = saveLocal(camState());
        toast(ok ? '이 기기에 저장했어요' : '이 브라우저에서는 기기 저장을 쓸 수 없어요', ok ? 'good' : 'bad');
        if (Cloud.checked) {
          const c = await cloudSave(camState(), true);
          toast(c ? '클라우드에도 저장했어요' : '클라우드 저장에 실패했어요. 잠시 후 다시 시도합니다.', c ? 'good' : 'bad');
        }
        if (sheetKind === 'menu') menuSheet();
        break;
      }
      case 'backup': {
        const text = JSON.stringify(serialize(camState()));
        const name = `autofac-backup-${new Date().toISOString().slice(0, 10)}.json`;
        let dl = null;
        try { dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (err) { dl = null; }
        if (dl) {
          try { await dl.save({ filename: name, data: text }); toast('백업 파일을 저장했어요', 'good'); }
          catch (err) { if (!err || err.code !== 'declined') toast('파일로 저장하지 못했어요. 저장 코드 복사를 써 주세요.', 'bad'); }
        } else {
          try {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
            a.download = name; document.body.appendChild(a); a.click(); a.remove();
          } catch (err) { toast('파일로 저장하지 못했어요. 저장 코드 복사를 써 주세요.', 'bad'); }
        }
        break;
      }
      case 'copycode': {
        const out = $id('codeOut');
        const code = await packSave(serialize(camState()));
        out.value = code; out.hidden = false;
        try { await navigator.clipboard.writeText(code); toast('저장 코드를 복사했어요. 메모 앱 등에 붙여 두세요.', 'good'); }
        catch (err) { out.focus(); out.select(); toast('아래 코드를 길게 눌러 복사하세요', ''); }
        break;
      }
      case 'import': $id('importBox').hidden = false; break;
      case 'import-no': $id('importBox').hidden = true; break;
      case 'import-yes': {
        let text = $id('importText').value.trim();
        const f = $id('importFile').files && $id('importFile').files[0];
        if (f) text = await f.text();
        if (!text) { toast('백업 파일을 고르거나 코드를 붙여 넣어 주세요', 'bad'); break; }
        let data;
        try { data = await unpackSave(text); } catch (err) { toast('저장 코드를 읽지 못했어요', 'bad'); break; }
        if (loadFrom(data, '백업을 불러왔어요')) closeSheet();
        break;
      }
      case 'reset': $id('resetConfirm').hidden = false; break;
      case 'reset-no': $id('resetConfirm').hidden = true; break;
      case 'reset-yes':
        startFresh(Date.now());
        saveLocal(camState());
        if (Cloud.checked) cloudSave(camState(), true);
        closeSheet();
        toast('새 공장을 시작했어요', 'good');
        break;
    }
  }

  // ── 자동 업데이트 (GitHub 사이트용) ─────────────────────
  // version.json의 버전이 이 페이지와 다르면, 손을 떼고 창이 닫혀 있을 때 저장하고 새로고침한다.
  // claude.ai 아티팩트에는 version.json이 없어서 아무 일도 하지 않는다(그쪽은 원래 자동으로 바뀜).
  function setupAutoUpdate() {
    const meta = document.querySelector('meta[name="autofac-version"]');
    const cur = meta && meta.content;
    if (!cur || location.protocol === 'file:') return;
    let pending = null, misses = 0;
    const check = async () => {
      if (pending || misses > 3) return;
      try {
        const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) { misses++; return; }
        const j = await r.json();
        if (j && j.v && j.v !== cur) { pending = j.v; toast('새 버전이 있어요. 잠시 뒤 저장하고 업데이트할게요', 'good'); }
      } catch (e) { misses++; }
    };
    check();
    setInterval(check, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    setInterval(() => {
      if (!pending || UI.busy || !document.getElementById('sheet').hidden) return;
      saveLocal({ x: Math.round(cam.x), y: Math.round(cam.y), z: Math.round(cam.z * 100) / 100 });
      const v = pending; pending = null;
      location.replace(location.pathname + '?v=' + encodeURIComponent(v));
    }, 3000);
  }

  const hot = window.claude && window.claude.hot;
  setTimeout(setupAutoUpdate, 5000);
  if (hot && typeof hot.ready === 'function') hot.ready(boot);
  else boot(hot && hot.data ? hot.data : null);
})();
