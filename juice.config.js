// v6 손맛 값 한 곳 (움직임·크기). 숫자만 바꿔 조절. 그림·이펙트 소재는 assets/v6/ 쪽.
window.JUICE = {
  unitMinPx: /[?&]bodyfit=0/.test(location.search) ? 30 : 24, // v8: 30→24 (길 폭 18px에 비해 포켓몬이 1.7배라 커 보였음). 폰에서 포켓몬이 화면에 최소 이 크기(px)로 보이게 (멀리 봐도)
  unitMaxScale: 2.0,  // 그래도 원래 크기의 최대 2배까지만 (옆 칸과 겹치지 않게)
  leanT: 0.09,        // 공격할 때 앞으로 숙였다 돌아오는 시간(초)
  leanPx: 5,          // 숙이는 거리(월드 px)
  deathT: 0.26,
  hitSquash: 0.14,    // 적이 맞을 때 옆으로 퍼지는 정도 (0이면 끔)       // 쓰러질 때 납작해지며 사라지는 시간(초)
  // 화면 확대 배율에 맞춰 유닛 크기 배율
  unitScale(baseSize, zoom) { const px = baseSize * (zoom || 1); return px >= this.unitMinPx ? 1 : Math.min(this.unitMaxScale, this.unitMinPx / Math.max(1, px)); },
};

// v6: 창은 한 번에 하나만 — 새 창을 열기 전에 다른 창·정보창을 닫음 (keep = 지금 여는 창 선택자)
window.closeOtherPanels = function (keep) {
  const sel = ['.merge-overlay', '.skilltree-overlay', '.mission-overlay', '#hero-panel', '#tower-panel', '.status-pop'];
  for (const s of sel) if (s !== keep) document.querySelectorAll(s).forEach(n => n.remove());
  if (keep !== '#tower-panel' && window.app && app.engine) app.engine.selectedTower = null;
  if (keep !== '#upgrade-sheet') { const u = document.getElementById('upgrade-sheet'); if (u && u.classList.contains('open')) { u.classList.remove('open'); document.querySelector('.upg-open-btn')?.classList.remove('active'); } }
  if (keep !== '.pull-sheet') { const p = document.querySelector('.pull-sheet'); if (p) p.hidden = true; }
};

/* v6 3차: 창 빨리 닫기 — 창 바깥 아무 곳·같은 버튼·Esc로 닫힘. 바깥을 누른 한 번은 뒤의 타워·버튼까지 누르지 않음.
   꼭 골라야 하는 창(웨이브 보상 카드·영웅 진화)은 바깥을 누르면 위쪽 작은 버튼으로 접히고, 누르면 다시 열림. */
(function () {
  const CLOSABLE = '.merge-overlay:not(.recipe-pick), .skilltree-overlay, .mission-overlay, .status-pop, #hero-panel, #tower-panel, #upgrade-sheet.open, .pull-sheet:not([hidden])';
  const MUST = '.card-overlay:not(.deferred):not(.card-list), .skin-picker.evo-pick:not(.deferred)'; // 내 카드 목록(.card-list)은 고르는 창이 아님 — 접지 말고 눌러서 닫기
  const IGNORE = '.merge-reveal, .skin-picker, .end-overlay, .pause-overlay, .card-overlay, .vs-overlay, .recipe-pick, .pick-chip, #rotate-hint';
  let swallowing = false, swallowTimer = null;
  const swallow = ev => { if (!swallowing) return; ev.stopPropagation(); ev.stopImmediatePropagation(); if (ev.cancelable) ev.preventDefault();
    if (ev.type === 'click') { swallowing = false; clearTimeout(swallowTimer); }
    else if (ev.type === 'pointerup' || ev.type === 'touchend') { clearTimeout(swallowTimer); swallowTimer = setTimeout(() => { swallowing = false; }, 150); } }; // 손을 뗀 뒤 따라오는 click까지만 막음
  ['pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'contextmenu'].forEach(t => window.addEventListener(t, swallow, { capture: true, passive: false }));
  const startSwallow = ev => { ev.stopPropagation(); ev.stopImmediatePropagation(); if (ev.cancelable) ev.preventDefault();
    swallowing = true; clearTimeout(swallowTimer); swallowTimer = setTimeout(() => { swallowing = false; }, 700); };
  const inside = (t, sel) => [...document.querySelectorAll(sel)].some(el => el.contains(t));
  const closeAll = () => { window.closeOtherPanels && closeOtherPanels(''); window.app && app.renderStorageStrip && app.renderStorageStrip(); };
  const isBackdrop = (ov, t) => t === ov || (t.classList && (t.classList.contains('co-row') || t.classList.contains('skin-grid')));
  window.addEventListener('pointerdown', ev => {
    const gs = document.getElementById('game-screen'), t = ev.target;
    if (!gs || !gs.contains(t)) return;
    const must = document.querySelector(MUST);
    if (must) { if (isBackdrop(must, t) && window.app && app._deferPick) { app._deferPick(must); startSwallow(ev); } return; }
    if (!document.querySelector(CLOSABLE) || inside(t, CLOSABLE) || inside(t, IGNORE)) return;
    closeAll(); startSwallow(ev);
  }, { capture: true });
  window.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape') return;
    const must = document.querySelector(MUST);
    if (must) { window.app && app._deferPick && app._deferPick(must); return; }
    if (document.querySelector(CLOSABLE)) closeAll();
  });
})();
