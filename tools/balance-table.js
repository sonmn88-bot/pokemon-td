// 밸런스 표: 웨이브마다 '필요한 화력 ÷ 그때까지 번 돈으로 살 수 있는 화력' (ai러닝팀 점검법)
//   필요한 화력 = 그 웨이브 적 체력 합(실제 게임 코드로 생성·배율 전부 반영) ÷ 웨이브 제한 시간
//   살 수 있는 화력 = 그 웨이브 시작 전까지 번 골드 누적 × (일반 뽑기 100골드당 평균 DPS)
//   1.0 넘음 = 막히는 구간 후보, 0.6 미만이 3웨이브 이상 = 시시한 구간 후보 (기준값은 SLOW/EASY로 조정)
//   보스(정기 보스)는 체력을 따로 셈: 시간 안에 못 잡아도 필드 1마리로 남으니 60초 기준 필요 DPS로만 표시
//   봇 기록 tools/sim-trace-<영웅>.json 이 있으면 '봇이 실제로 갖춘 DPS'로 나눈 실제 비율로 후보를 고름
//   빠진 것: 사거리·범위·감속·업그레이드·타입 상성·합성·영웅·이자·카드. 후보만 고르는 거친 계산.
// 사용: node tools/balance-table.js [웨이브=24] [반복=6] [판=5]   → tools/balance-table.json + 표 출력
//   브라우저: playwright(설치돼 있으면) 아니면 puppeteer-core + @sparticuz/chromium
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), MAXW = +process.argv[2] || 24, REP = +process.argv[3] || 6, PAGES = +process.argv[4] || 5; // 판마다 특성(골드 풍년·물량 등)이 달라 여러 판 평균
const HARD = +(process.env.HARD || 1.0), EASY = +(process.env.EASY || 0.6);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(p.endsWith('/') ? p + 'index.html' : p, (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); res.end(data); });
});
async function launch() {
  try { const { chromium } = require('playwright'); const b = await chromium.launch(); return { b, page: async () => b.newPage() }; } catch (_) {}
  const c = require('@sparticuz/chromium'), pp = require('puppeteer-core'); const C = c.default || c;
  const b = await pp.launch({ executablePath: await C.executablePath(), args: C.args, headless: true }); return { b, page: async () => b.newPage() };
}
const IN_PAGE = async ({ MAXW, REP }) => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  document.querySelector('#btn-start').click(); await sleep(300); document.querySelector('#btn-endless-start').click(); await sleep(1200);
  document.querySelector('.skin-picker div[style*="cursor"]')?.click(); await sleep(300);
  const e = app.engine; e.loop = () => {}; e.running = false; app.showWaveAnnounce = () => {}; app.showToast = () => {};
  // 일반 뽑기 100골드당 평균 DPS (실제 뽑기 확률표)
  let dps = 0; const N = 3000; const gc = {};
  for (let i = 0; i < N; i++) { const d = window.rollTower('normal'); dps += (d.damage || 0) * (d.fireRate || 0); gc[d.grade] = (gc[d.grade] || 0) + 1; }
  const pullCost = window.PULL_COSTS.normal, dpsPerGold = dps / N / pullCost;
  const rows = []; let cum = e.gold; // 시작 골드
  for (let w = 1; w <= MAXW; w++) {
    let hp = 0, rw = 0, n = 0, lim = 0, bonus = 0, boss = 0, bhp = 0;
    for (let r = 0; r < REP; r++) {
      e.enemies.length = 0; e.spawnQueue = []; e.state = 'idle'; e.currentWave = w - 1; e._cardCount = 0;
      app.sendWave();
      lim += e._waveLimitNow || e.waveTimeLimit;
      const q = e.spawnQueue.slice(); e.spawnQueue = [];
      for (const it of q) { e._spawnEnemy(it); const en = e.enemies[e.enemies.length - 1]; rw += en.reward || 0; n++; if (en.isBoss || (EnemyTypes[it.type] || {}).isBoss) { boss++; bhp += en.maxHp; } else hp += en.maxHp; }
      e.enemies.length = 0;
      bonus += Math.round(Math.min(220, Math.round(25 + e.pw * 3)) * paceMul(e.currentWave));
    }
    hp /= REP; rw /= REP; n /= REP; lim /= REP; bonus /= REP; boss /= REP; bhp /= REP;
    const need = hp / lim, can = cum * dpsPerGold;
    rows.push({ w, n: +n.toFixed(1), boss: +boss.toFixed(1), bossHp: Math.round(bhp), bossNeed: +(bhp / 60).toFixed(1), hp: Math.round(hp), sec: Math.round(lim), need: +need.toFixed(1), gold: Math.round(cum), can: +can.toFixed(1), ratio: +(need / can).toFixed(2) });
    cum += rw + bonus; // 이 웨이브를 다 잡으면 다음 웨이브 전까지 버는 골드 (이자 제외)
  }
  return { dpsPerGold: +dpsPerGold.toFixed(4), pullDps: +(dps / N).toFixed(1), grades: gc, rows };
};
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const { b, page } = await launch(); const errs = [];
  const one = async () => { const pg = await page(); pg.on('pageerror', e => errs.push(e.message)); await pg.goto(`http://localhost:${port}/index.html`, { waitUntil: 'networkidle0' }).catch(() => {}); await new Promise(r => setTimeout(r, 800)); const o = await pg.evaluate(IN_PAGE, { MAXW, REP }); await pg.close(); return o; };
  const outs = await Promise.all(Array.from({ length: PAGES }, one));
  const out = outs[0]; out.pages = PAGES; out.pullDps = +(outs.reduce((a, o) => a + o.pullDps, 0) / PAGES).toFixed(1);
  out.rows = out.rows.map((r, i) => { const all = outs.map(o => o.rows[i]), m = k => all.reduce((a, x) => a + x[k], 0) / PAGES; const rr = { w: r.w }; for (const k of ['n', 'boss', 'bossHp', 'bossNeed', 'hp', 'sec', 'need', 'gold', 'can', 'ratio']) rr[k] = +m(k).toFixed(k === 'ratio' ? 2 : 1); rr.needMin = Math.min(...all.map(x => x.need)); rr.needMax = Math.max(...all.map(x => x.need)); return rr; });
  // 봇 실제 기록(tools/sim-trace-*.json, sim.js SIM_DEBUG 출력의 trace)이 있으면 '실제로 갖춘 DPS'로 다시 나눔
  //   뽑기만으로 계산한 비율은 합성·강화·기술머신으로 화력이 곱으로 커지는 걸 못 봐서 전부 1을 넘음 → 판정은 실제 비율로
  const tr = fs.readdirSync(__dirname).filter(f => /^sim-trace-.*\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')));
  for (const r of out.rows) {
    const at = tr.map(T => T.trace.find(x => x[0] === r.w - 1)).filter(x => x && x[7] > 0);
    if (!at.length) continue;
    r.botDps = Math.round(at.reduce((a, x) => a + x[7], 0) / at.length); r.botField = Math.round(at.reduce((a, x) => a + x[4], 0) / at.length); r.botGold = Math.round(at.reduce((a, x) => a + x[1], 0) / at.length);
    r.ratioBot = +(r.need / r.botDps).toFixed(2);
  }
  out.runs = tr.map(T => ({ hero: T.hero, wave: T.wave, sec: T.sec }));
  // 후보 표시 (봇 기록이 있으면 실제 비율로, 없으면 뽑기 비율로)
  const R = out.rows; const key = R.some(r => r.ratioBot) ? 'ratioBot' : 'ratio'; out.key = key; R.forEach(r => r.tag = r[key] > HARD ? '막힘' : ''); for (let i = 0; i < R.length; i++) { let j = i; while (j < R.length && R[j][key] < EASY) j++; if (j - i >= 3) for (let k = i; k < j; k++) R[k].tag = '시시'; if (j > i) i = j - 1; }
  out.errs = errs.slice(0, 3); out.HARD = HARD; out.EASY = EASY;
  fs.writeFileSync(path.join(__dirname, 'balance-table.json'), JSON.stringify(out, null, 1));
  console.log(`일반 뽑기 평균 DPS ${out.pullDps} (100골드당) · 등급 ${JSON.stringify(out.grades)}`);
  console.log('웨이브 | 적 수 | 일반 적 체력 | 제한초 | 필요 DPS | 보스 필요 DPS(60초) | 누적 골드 | 뽑기로 살 DPS | 뽑기 비율 | 봇 실제 DPS | 실제 비율 | 봇 남은 적 | 후보');
  for (const r of R) console.log([r.w, r.n, r.hp, r.sec, r.need, r.bossNeed, r.gold, r.can, r.ratio, r.botDps ?? '-', r.ratioBot ?? '-', r.botField ?? '-', r.tag].join(' | '));
  if (errs.length) console.log('페이지 오류', errs.slice(0, 3));
  await b.close(); server.close();
})();
