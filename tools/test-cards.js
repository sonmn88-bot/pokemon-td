// 보상 카드 오류 재현: 카드 12장 보유 + 보상 4개 쌓임 + 내 카드 목록 창 열고 닫기 → 버튼으로 끝까지 고를 수 있는지 (폰 가로 터치)
const c = require('@sparticuz/chromium'), pp = require('puppeteer-core'), C = c.default || c;
// 사용: python3 -m http.server 8765 실행 후  NODE_PATH=<puppeteer-core·@sparticuz/chromium 있는 곳> node tools/test-cards.js http://localhost:8765/index.html 태그 보유카드수 쌓인보상수 [nolist]
// 통과 기준: end.queue 0 · end.chips 0 · steps에 list:true 없음 (카드 22장·60장 이상도)
const [URL, TAG, OWN, QUEUE, LIST] = [process.argv[2], process.argv[3] || 'x', +process.argv[4] || 12, +process.argv[5] || 4, process.argv[6] !== 'nolist'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await pp.launch({ executablePath: await C.executablePath(), args: C.args, headless: true });
  const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(URL, { waitUntil: 'load' }); await sleep(1500);
  await p.evaluate(() => document.getElementById('btn-start').click()); await sleep(600);
  await p.evaluate(() => document.getElementById('btn-endless-start').click()); await sleep(500);
  await p.evaluate(() => document.querySelector('.skin-picker div[style*="cursor"]')?.click()); await sleep(400);
  const r = {};
  r.own0 = await p.evaluate(n => { const e = app.engine; for (let i = 0; i < n; i++) { const cs = app._rollCards(false); if (cs.length) app._takeCard(cs[0]); } document.querySelectorAll('#announce-stack > *').forEach(x => x.remove()); return e._cardCount; }, OWN);
  await p.evaluate(q => { for (let i = 0; i < q; i++) app._offerCards(3 + i); }, QUEUE);
  const tapEl = async sel => { const bx = await p.evaluate(s => { const els = [...document.querySelectorAll(s)].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).display !== 'none'; }); const e = els[els.length - 1]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel); if (!bx) return false; await p.touchscreen.tap(bx.x, bx.y); await sleep(350); return true; };
  if (LIST) { // 내 카드 목록 열고, 목록 바깥(빈 곳)을 눌러 닫기 — James가 카드 수(12)를 눌러 본 상황
    await tapEl('#hud-cards'); r.listOpen = await p.evaluate(() => !!document.querySelector('.card-list'));
    await p.touchscreen.tap(+process.env.LX||422, +process.env.LY||40); await sleep(400);
    r.afterListTap = await p.evaluate(() => ({ list: !!document.querySelector('.card-list'), listDeferred: !!document.querySelector('.card-list.deferred'), chips: document.querySelectorAll('.pick-chip').length, chipTexts: [...document.querySelectorAll('.pick-chip')].map(c => c.innerText) }));
  }
  r.chipBefore = await p.evaluate(() => [...document.querySelectorAll('.pick-chip')].map(c => c.innerText));
  await p.screenshot({ path: `/tmp/${TAG}_chip.png` });
  r.steps = [];
  for (let k = 0; k < QUEUE + 4; k++) {
    const hadChip = await tapEl('.pick-chip');
    const st = await p.evaluate(() => ({ cards: document.querySelectorAll('.card-overlay:not(.deferred):not(.card-list) .co-card').length, list: !!document.querySelector('.card-list:not(.deferred)') }));
    if (k === 0) await p.screenshot({ path: `/tmp/${TAG}_open.png` });
    let picked = false;
    if (st.cards) { const n0 = await p.evaluate(() => app.engine._cardCount); await tapEl('.card-overlay:not(.deferred):not(.card-list) .co-card'); picked = (await p.evaluate(() => app.engine._cardCount)) > n0;
      // 연달아 열린 다음 카드도 고르기
      for (let j = 0; j < 8; j++) { const more = await p.evaluate(() => document.querySelectorAll('.card-overlay:not(.deferred):not(.card-list) .co-card').length); if (!more) break; await tapEl('.card-overlay:not(.deferred):not(.card-list) .co-card'); }
    } else if (st.list) { await p.touchscreen.tap(422, 40); await sleep(300); }
    r.steps.push({ hadChip, ...st, picked });
    if (!hadChip && !st.cards) break;
  }
  r.end = await p.evaluate(() => ({ own: app.engine._cardCount, queue: app._cardQueue, chips: document.querySelectorAll('.pick-chip').length, open: document.querySelectorAll('.card-overlay:not(.card-list)').length, gold: Math.round(app.engine.gold) }));
  console.log(JSON.stringify({ r, errs }));
  await b.close();
})();
