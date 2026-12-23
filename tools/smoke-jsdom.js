// 브라우저 없이 1~3웨이브 흐름 점검 (jsdom): python3 -m http.server 8765 실행 후 JSDOM_PATH=<jsdom 위치> node tools/smoke-jsdom.js
const { newPage } = require('./jsdom-page.js');
(async () => {
  const errs = []; const pg = await newPage('http://localhost:8765/index.html', e => { if (!/CSS stylesheet/.test(e)) errs.push(e); });
  const w = pg.window, d = w.document, app = w.app, r = {};
  d.querySelector('#btn-start').click(); d.querySelector('#btn-endless-start').click();
  await new Promise(s => setTimeout(s, 400));
  d.querySelector('.skin-picker div[style*="cursor"]')?.click();
  await new Promise(s => setTimeout(s, 300));
  const e = app.engine;
  r.gold0 = e.gold; r.towers0 = e.towers.length; r.slots = e.towerSlots.length;
  r.terrainKinds = [...new Set(e.towerSlots.map(s => s.terrain))].join(',');
  r.barButtons = [...d.querySelectorAll('#tower-bar .tower-bar-scroll > button, #tower-bar .pull-wrap > button')].map(b => b.className.split(' ')[1] || b.className).join('|');
  d.querySelector('.pull-more').click(); r.sheetOpen = !d.querySelector('.pull-sheet').hidden; r.sheetBtns = d.querySelectorAll('.pull-sheet .gacha-btn').length;
  d.querySelector('.pull-sheet [data-pull-key="premium"]').click(); r.sheetClosedAfter = d.querySelector('.pull-sheet').hidden;
  for (let i = 0; i < 3; i++) d.querySelector('.pull-main').click();
  r.inv = app._inventory.length; r.goldAfter = e.gold;
  // 배치: 보관함 첫 칸 → 빈 슬롯 탭
  const empty = e.towerSlots.findIndex(s => !s.occupied);
  app._onStorageItemTap(app._inventory[0].id);
  const s = e.towerSlots[empty], c = e.camera; e.handleTap((s.x - c.x) * c.zoom + e.width / 2, (s.y - c.y) * c.zoom + e.height / 2);
  r.towersAfterPlace = e.towers.length;
  // 웨이브 1~3 (빠르게)
  const waves = [];
  e.onGameOver = () => waves.push('GAMEOVER');
  for (let wv = 0; wv < (+process.env.WAVES || 3); wv++) {
    app.sendWave(); const st = { w: e.currentWave, n: e.spawnQueue.length, limit: Math.round(e.waveTimeRemaining) };
    let t = 0; while (e.state === 'wave' && t < 80) { for (let i = 0; i < 30; i++) { e.dt = 1 / 30; e.update(); } t += 1;
      while (e.gold >= 100 && e.towerSlots.some(x => !x.occupied)) { const g = e.gold; app.doPull('normal'); if (e.gold === g) break; const sl = e.towerSlots.findIndex(x => !x.occupied); if (app._inventory[0]) app._placePulledTower(app._inventory.shift(), sl); }
      d.querySelectorAll('.card-overlay .co-card, .card-overlay button').forEach((b, i) => { if (i === 0) b.click(); }); }
    st.sec = t; st.gold = Math.round(e.gold); st.field = e.enemies.length; st.towers = e.towers.length; st.state = e.state; waves.push(st);
    await new Promise(s => setTimeout(s, 250));
  }
  r.waves = waves; r.cardOverlay = !!d.querySelector('.card-overlay'); r.cards = JSON.stringify(e._cards || {});
  r.errs = errs.slice(0, 8).map(x => x.slice(0, 400));
  console.log(JSON.stringify(r, null, 1)); process.exit(0);
})();
