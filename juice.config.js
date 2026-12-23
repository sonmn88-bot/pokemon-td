// v6 손맛 값 한 곳 (움직임·크기). 숫자만 바꿔 조절. 그림·이펙트 소재는 assets/v6/ 쪽.
window.JUICE = {
  unitMinPx: 30,      // 폰에서 포켓몬이 화면에 최소 이 크기(px)로 보이게 (멀리 봐도)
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
  const sel = ['.merge-overlay', '.skilltree-overlay', '.mission-overlay', '#hero-panel', '#tower-panel'];
  for (const s of sel) if (s !== keep) document.querySelectorAll(s).forEach(n => n.remove());
  if (keep !== '#tower-panel' && window.app && app.engine) app.engine.selectedTower = null;
  if (keep !== '#upgrade-sheet') { const u = document.getElementById('upgrade-sheet'); if (u && u.classList.contains('open')) { u.classList.remove('open'); document.querySelector('.upg-open-btn')?.classList.remove('active'); } }
  if (keep !== '.pull-sheet') { const p = document.querySelector('.pull-sheet'); if (p) p.hidden = true; }
};
