// test-play.py의 Node 버전 (이 환경엔 파이썬 Playwright가 없음): 시작→뽑기→보관함→합성→레시피→배치→웨이브
// 사용법: python3 -m http.server 8765 실행 후  node test-play.js http://localhost:8765/index.html out 390 844
// 브라우저: playwright가 있으면 그것, 없으면 puppeteer-core + @sparticuz/chromium (클라우드 작업 공간)
async function launch() {
  try { const { chromium } = require('playwright'); return await chromium.launch(); } catch (_) {}
  const c = require('@sparticuz/chromium'), pp = require('puppeteer-core'), C = c.default || c;
  const b = await pp.launch({ executablePath: await C.executablePath(), args: C.args, headless: true });
  return { close: () => b.close(), newPage: async ({ viewport, deviceScaleFactor, hasTouch }) => { const p = await b.newPage(); await p.setViewport({ ...viewport, deviceScaleFactor, hasTouch, isMobile: hasTouch }); p.waitForTimeout = ms => new Promise(r => setTimeout(r, ms)); return p; } };
}
const [URL, OUT, VW, VH] = [process.argv[2], process.argv[3] || 'out', +process.argv[4] || 390, +process.argv[5] || 844];
(async () => {
  const errors = [];
  const b = await launch();
  const page = await b.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1, hasTouch: true, isMobile: VH > VW });
  let pg = page;
  page.on('pageerror', e => errors.push('PAGEERROR ' + e));
  page.on('console', m => { const t = m.text().toLowerCase(); if (m.type() === 'error' && !/sw|favicon|firebase|404|net::err_/.test(t)) errors.push('CONSOLE ' + m.text()); });
  const r = {};
  await page.goto(URL, {waitUntil:'load'});
  await page.waitForTimeout(1500);
  // v7 가로 고정: 폰을 세로로 들면 shell.html 이 게임(iframe)을 돌려 보여 줌 → 그 안에서 점검 (누르기 좌표는 puppeteer가 회전까지 계산)
  const fr = page.frames().find(f => /inner=1/.test(f.url()));
  r['shell'] = fr ? 'rotated' : 'none';
  if (fr) { await fr.waitForSelector('#btn-start'); pg = { evaluate: (...a) => fr.evaluate(...a), click: async sel => { const q = await fr.evaluate(s => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel); if (!q) throw new Error('no element ' + sel); const fe = await page.$('#g'); const bb = await fe.boundingBox(); const rot = VH > VW; await page.touchscreen.tap(rot ? bb.x + bb.width - q.y : bb.x + q.x, rot ? bb.y + q.x : bb.y + q.y); }, /* puppeteer의 frame.click은 돌린 iframe 좌표를 못 맞춰서 직접 변환(화면 x = 오른쪽 끝 - 안쪽 y, 화면 y = 안쪽 x) */ waitForTimeout: ms => page.waitForTimeout(ms), screenshot: o => page.screenshot(o), $: s => fr.$(s) }; }
  r['rotate_hint'] = await pg.evaluate("(()=>{const h=document.getElementById('rotate-hint'); return (!h||h.hidden) ? 'none' : 'shown';})()");
  await pg.click('#btn-start');
  await pg.waitForTimeout(600);
  await pg.click('#btn-endless-start');
  await pg.waitForTimeout(500);
  // 스타터 선택
  await pg.evaluate("document.querySelector('.skin-picker div[style*=\"cursor\"]')?.click()");
  await pg.waitForTimeout(300);
  r['start_towers'] = await pg.evaluate("app.engine.towers.length");
  await pg.evaluate("app.engine.gold = 99999; app.engine.selectedSlotIdx = null;");
  for (let i = 0; i < 9; i++) await pg.evaluate("app.doPull('normal')");
  r['inv_after_9pulls'] = await pg.evaluate("app._inventory.length");
  r['strip_children'] = await pg.evaluate("document.getElementById('storage-strip').children.length");
  r['merge_dot'] = await pg.evaluate("document.querySelector('.storage-merge-btn').classList.contains('has-dot')");
  // 10연 (중복 버그 확인)
  const before = await pg.evaluate("app._inventory.length");
  await pg.evaluate("app.doPull('ten')");
  await pg.waitForTimeout(200);
  r['ten_pull_added'] = (await pg.evaluate("app._inventory.length")) - before;
  await pg.evaluate("document.querySelector('.tenpull-overlay .skin-picker-close')?.click()");
  r['ten_after_close'] = (await pg.evaluate("app._inventory.length")) - before;
  // 합성 연구소 → 자동 → 랜덤 합성
  await pg.evaluate("app.openMergePanel()");
  await pg.waitForTimeout(250);
  await pg.screenshot({path: OUT + '_merge_panel.png'});
  await pg.click('[data-act="auto"]');
  r['selected'] = await pg.evaluate("document.querySelectorAll('.mg-card.sel').length");
  const n_rare_before = await pg.evaluate("app._inventory.filter(d=>d.grade==='rare').length");
  await pg.click('[data-act="random"]');
  await pg.waitForTimeout(400);
  await pg.screenshot({path: OUT + '_spin.png'});
  await pg.evaluate("document.querySelector('.merge-reveal')?.click()") // 스킵 → 공개;
  await pg.waitForTimeout(500);
  await pg.screenshot({path: OUT + '_reveal.png'});
  await pg.evaluate("document.querySelector('.merge-reveal')?.click()") // 닫기;
  await pg.waitForTimeout(300);
  r['rare_gained'] = (await pg.evaluate("app._inventory.filter(d=>d.grade==='rare').length")) - n_rare_before;
  r['panel_reopened'] = await pg.evaluate("!!document.querySelector('.merge-overlay')");
  // 레시피: 3신조 → 뮤
  await pg.evaluate("document.querySelector('.merge-overlay')?.remove(); app._addToStorage(['articuno','zapdos','moltres'].map(id=>({...GachaTowerDefs[id]}))); app.openMergePanel();");
  await pg.waitForTimeout(200);
  r['mew_recipe_ready'] = await pg.evaluate("!document.querySelector('[data-recipe=\"mew\"]').disabled");
  r['mew_cover'] = await pg.evaluate("(()=>{const b=document.querySelector('[data-recipe=\"mew\"]'); b.scrollIntoView({block:'center'}); const q=b.getBoundingClientRect(); const t=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2); return b.contains(t)?'ok':(t.className||t.tagName)+' '+Math.round(q.top);})()");
  try { await pg.click('[data-recipe="mew"]'); } catch (err) { // 가끔 짧은 알림이 잠깐 덮음 → 무엇이 덮었는지 남기고 직접 누름
    r['mew_click_covered_by'] = await pg.evaluate("(()=>{const b=document.querySelector('[data-recipe=\"mew\"]'), q=b.getBoundingClientRect(), t=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2); return (t.id||'')+'.'+(t.className||'')+' < '+(t.parentElement&&t.parentElement.className);})()");
    await pg.evaluate("document.querySelector('[data-recipe=\"mew\"]').click()"); }
  await pg.waitForTimeout(300);
  await pg.evaluate("document.querySelector('.merge-reveal')?.click()"); await pg.waitForTimeout(600);
  await pg.screenshot({path: OUT + '_mew.png'});
  await pg.evaluate("document.querySelector('.merge-reveal')?.click()"); await pg.waitForTimeout(300);
  r['has_mew'] = await pg.evaluate("app._inventory.some(d=>d.id==='mew')");
  r['legends_left'] = await pg.evaluate("app._inventory.filter(d=>d.grade==='legend').length");
  await pg.evaluate("document.querySelector('.merge-overlay')?.remove()");
  // 보관함에서 배치: 탭 → 슬롯 탭 흐름
  const empty = await pg.evaluate("app.engine.towerSlots.findIndex(s=>!s.occupied)");
  await pg.evaluate("app.engine.selectedSlotIdx=null; app._onStorageItemTap(app._inventory[0].id)");
  r['placing_mode'] = await pg.evaluate("app._placingId");
  const t_before = await pg.evaluate("app.engine.towers.length");
  await pg.evaluate(`(()=>{const e=app.engine, s=e.towerSlots[${empty}]; let sx, sy; if (e.w3) { const p=e.w3.project(s.x, s.y); sx=p.x; sy=p.y; } else { const c=e.camera; sx=(s.x-c.x)*c.zoom+e.width/2; sy=(s.y-c.y)*c.zoom+e.height/2; } e.handleTap(sx,sy);})()`);
  r['placed_by_tap'] = (await pg.evaluate("app.engine.towers.length")) - t_before;
  // 필드 타워 회수
  r['inv_before_recall'] = await pg.evaluate("app._inventory.length");
  // 웨이브 진행 (3배속)
  await pg.evaluate("document.querySelector('.speed-btn[data-speed=\"3\"]').click(); app.sendWave()");
  await pg.waitForTimeout(3500);
  r['wave'] = await pg.evaluate("app.engine.currentWave");
  // 몇 웨이브 더: 카드·진화 창은 첫 항목을 골라 넘기고, 대기 중이면 다음 웨이브
  for (let i = 0; i < 45; i++) { await pg.evaluate("document.querySelector('.card-overlay .cd-card, .card-overlay button')?.click(); document.querySelector('.pick-chip')?.click(); if (app.engine.state === 'idle') app.sendWave();"); await pg.waitForTimeout(1200); }
  r['wave_after'] = await pg.evaluate("app.engine.currentWave");
  r['field_after'] = await pg.evaluate("app.engine.enemies.length");
  r['enemies'] = await pg.evaluate("app.engine.enemies.length");
  r['armor_w1'] = await pg.evaluate("app.engine.enemies[0]?.armor");
  r['hero_count_draw_ok'] = await pg.evaluate("typeof app.engine.draw === 'function'");
  await pg.screenshot({path: OUT + '_game.png'});
  r['errors'] = errors.slice(0, 10);
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})();
