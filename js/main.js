'use strict';
// ── 시작 · 루프 ──────────────────────────────────────────
(function () {
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const view = { w: 0, h: 0, dpr: 1 };

  function resize() {
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    view.w = cv.clientWidth; view.h = cv.clientHeight;
    cv.width = Math.round(view.w * view.dpr);
    cv.height = Math.round(view.h * view.dpr);
    clampCam(cv);
  }

  function startFresh() {
    newGame(20261130);
    terrainCanvas = null;
    cam.x = 36.5 * TS; cam.y = 36.5 * TS; cam.z = 1;
  }

  function boot(hotData) {
    let ok = false;
    if (hotData && hotData.save) ok = deserialize(hotData.save);
    if (!ok) ok = loadGame();
    if (!ok) startFresh();
    if (hotData && hotData.cam) Object.assign(cam, hotData.cam);
    terrainCanvas = null;

    G.onGoal = g => {
      toast(`목표 달성: ${g.t}` + (g.unlock.length ? ` · ${g.unlock.map(u => BUILD[u].n).join(', ')} 해금` : ''), 'good');
      renderBuildList(); renderGoal();
      if (G.gi >= GOALS.length) toast('자동화 코어 완성! 모든 목표를 달성했어요.', 'good');
      saveGame();
    };

    buildToolbar();
    setupInput(cv);
    setupInspect();
    setTool('hand');
    updateRotBtn();
    renderGoal();

    document.getElementById('goalCard').addEventListener('click', goalSheet);
    document.getElementById('btnStock').addEventListener('click', stockSheet);
    document.getElementById('btnMenu').addEventListener('click', menuSheet);
    document.getElementById('sheet').addEventListener('click', e => {
      if (e.target.id === 'sheet' || e.target.closest('[data-close]')) { closeSheet(); return; }
      const m = e.target.closest('[data-m]');
      if (!m) return;
      switch (m.dataset.m) {
        case 'help': helpSheet(); break;
        case 'save': { const ok = saveGame(); toast(ok ? '저장했어요' : '이 브라우저에서는 저장할 수 없어요', ok ? 'good' : 'bad'); break; }
        case 'center': cam.x = 36.5 * TS; cam.y = 36.5 * TS; closeSheet(); break;
        case 'reset': document.getElementById('resetConfirm').hidden = false; break;
        case 'reset-no': document.getElementById('resetConfirm').hidden = true; break;
        case 'reset-yes':
          clearSave(); startFresh(); closeInspect(); closeSheet();
          renderBuildList(); renderGoal(); setTool('hand');
          toast('새 공장을 시작했어요', 'good');
          break;
      }
    });

    let firstRun = true;
    try { firstRun = !localStorage.getItem('autofac-seen'); localStorage.setItem('autofac-seen', '1'); } catch (e) { /* 무시 */ }
    if (firstRun && !G.list.some(b => b.t !== 'hub')) helpSheet();

    window.addEventListener('resize', resize);
    resize();

    // 업데이트 시 상태 유지
    if (window.claude && window.claude.hot && window.claude.hot.snapshot) {
      try { window.claude.hot.snapshot(() => ({ save: serialize(), cam: { x: cam.x, y: cam.y, z: cam.z } })); } catch (e) { /* 무시 */ }
    }

    let last = performance.now(), acc = 0, uiAcc = 0, saveAcc = 0;
    const STEP = 1 / 20;
    function frame(now) {
      let dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      acc += dt;
      while (acc >= STEP) { tick(STEP); acc -= STEP; }
      uiAcc += dt; saveAcc += dt;
      if (uiAcc > 0.3) {
        uiAcc = 0;
        renderGoal();
        refreshAffordable();
        if (UI.sel) renderInspect();
      }
      if (saveAcc > 10) { saveAcc = 0; saveGame(); }
      render(ctx, cam, view, UI);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
    window.addEventListener('pagehide', saveGame);
  }

  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(boot);
  else boot(hot && hot.data ? hot.data : null);
})();
