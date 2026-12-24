// 3:3 포켓몬 배틀 밸런스 봇: 화면 없이 CPU끼리 N판 (battle.js의 PokeBattle._engine.simulate 그대로 사용)
// 사용: JSDOM_PATH=… node tools/sim-pb.js [판수=3000] [CPU 수준 0~2=2]
// 출력: 판 길이(중앙·시간 끝 비율), 트레이너·타입·역할 승률, 많이 뽑힌 10마리가 든 팀 승률 → 설계안 합격선과 비교
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), N = +process.argv[2] || 3000, LV = process.argv[3] != null ? +process.argv[3] : 2;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((req, res) => { const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0])); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(p.endsWith('/') ? p + 'index.html' : p, (err, d) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); res.end(d); }); });
(async () => {
  await new Promise(r => server.listen(0, r));
  const pg = await require('./jsdom-page.js').newPage(`http://localhost:${server.address().port}/index.html`, () => {});
  const out = await pg.evaluate(({ N, LV, TUNE }) => {
    const E = window.PokeBattle._engine, TR = Object.keys(E.TRAINERS), defs = window.GachaTowerDefs;
    if (TUNE.strong) Object.assign(E.STRONG, TUNE.strong); if (TUNE.tp) Object.assign(E.TP, TUNE.tp);
    const roleOf = E.roleOf || (d => d.role), rows = [];
    for (let i = 0; i < N; i++) {
      const seed = (i * 2654435761 + 12345) >>> 0, R = E.rngOf(seed);
      const tr1 = TR[Math.floor(R() * TR.length)], tr2 = TR[Math.floor(R() * TR.length)];
      const t1 = E.cpuTeam(R, LV), t2 = E.cpuTeam(R, LV); // 둘 다 상대 팀을 모르고 고름 (실제 대전처럼)
      const st = E.simulate(t1, t2, tr1, tr2, LV, LV, seed);
      rows.push({ w: st.winner, sec: st.t / E.TPS, lim: /시간/.test(st.why || ''), tr: [tr1, tr2], t: [t1, t2], combo: st.combo || 0 });
    }
    const R = {}, add = (k, win) => { const o = R[k] = R[k] || [0, 0]; o[1]++; if (win) o[0]++; };
    const pick = {};
    for (const r of rows) { if (r.w === 'draw') continue;
      ['p1', 'p2'].forEach((s, j) => { const win = r.w === s;
        if (r.tr[0] !== r.tr[1]) add('tr:' + r.tr[j], win);
        add('side:' + s, win);
        const types = new Set(r.t[j].map(id => defs[id].type)), roles = new Set(r.t[j].map(id => roleOf(defs[id])));
        types.forEach(t => add('type:' + t, win)); roles.forEach(t => add('role:' + t, win));
        r.t[j].forEach(id => { pick[id] = (pick[id] || 0) + 1; }); }); }
    const top = Object.entries(pick).sort((a, b) => b[1] - a[1]).slice(0, 10).map(x => x[0]);
    for (const r of rows) { if (r.w === 'draw') continue; ['p1', 'p2'].forEach((s, j) => { if (r.t[j].some(id => top.includes(id))) add('top10', r.w === s); }); }
    const secs = rows.map(r => r.sec).sort((a, b) => a - b);
    return { n: rows.length, median: secs[Math.floor(secs.length / 2)], p10: secs[Math.floor(secs.length * 0.1)], p90: secs[Math.floor(secs.length * 0.9)], limit: rows.filter(r => r.lim).length / rows.length,
      draws: rows.filter(r => r.w === 'draw').length, combo: rows.reduce((a, r) => a + r.combo, 0) / rows.length,
      rates: Object.fromEntries(Object.entries(R).map(([k, [w, n]]) => [k, [+(w / n * 100).toFixed(1), n]])), top: top.map(id => defs[id].name) };
  }, { N, LV, TUNE: JSON.parse(process.env.PB_TUNE || '{}') });
  const fmt = pre => Object.entries(out.rates).filter(([k]) => k.startsWith(pre)).map(([k, v]) => `${k.slice(pre.length)} ${v[0]}%`).join(' · ');
  console.log(`판 ${out.n} · 길이 중앙 ${out.median}초 (10% ${out.p10} / 90% ${out.p90}) · 시간 끝 ${(out.limit * 100).toFixed(1)}% · 무승부 ${out.draws} · 판당 연계 ${out.combo.toFixed(1)}`);
  console.log('트레이너: ' + fmt('tr:')); console.log('타입: ' + fmt('type:')); console.log('역할: ' + fmt('role:'));
  console.log(`p1/p2: ${fmt('side:')} · 인기 10마리 든 팀 ${out.rates.top10 ? out.rates.top10[0] : '-'}% (${out.top.join(', ')})`);
  if (process.env.PB_JSON) fs.writeFileSync(process.env.PB_JSON, JSON.stringify(out));
  server.close(); process.exit(0);
})();
