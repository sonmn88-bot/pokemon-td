// 3:3 상성 바퀴 후보(유리2·불리2) 전부를 봇으로 돌려 타입 승률 편차가 가장 작은 표를 찾음 (한 번만 쓰는 도구)
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), N = +process.argv[2] || 600, tours = JSON.parse(fs.readFileSync(process.argv[3]));
const server = http.createServer((req, res) => { const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); }); });
(async () => {
  await new Promise(r => server.listen(0, r));
  const pg = await require('./jsdom-page.js').newPage(`http://localhost:${server.address().port}/index.html`, () => {});
  const out = await pg.evaluate(({ N, tours }) => {
    const E = window.PokeBattle._engine, TR = Object.keys(E.TRAINERS), defs = window.GachaTowerDefs, res = [];
    tours.forEach((tour, ti) => {
      Object.assign(E.STRONG, tour); const R0 = {}, add = (k, w) => { const o = R0[k] = R0[k] || [0, 0]; o[1]++; if (w) o[0]++; };
      for (let i = 0; i < N; i++) { const seed = (i * 2654435761 + 12345) >>> 0, R = E.rngOf(seed), tr1 = TR[Math.floor(R() * 5)], tr2 = TR[Math.floor(R() * 5)];
        const t1 = E.cpuTeam(R, 2), t2 = E.cpuTeam(R, 2), st = E.simulate(t1, t2, tr1, tr2, 2, 2, seed); if (st.winner === 'draw') continue;
        [t1, t2].forEach((t, j) => new Set(t.map(id => defs[id].type)).forEach(ty => add(ty, st.winner === (j ? 'p2' : 'p1')))); }
      const r = Object.fromEntries(Object.entries(R0).map(([k, [w, n]]) => [k, w / n * 100])), dev = Math.max(...Object.values(r).map(v => Math.abs(v - 50)));
      res.push({ ti, dev, r });
    });
    return res.sort((a, b) => a.dev - b.dev).slice(0, 12);
  }, { N, tours });
  console.log(JSON.stringify(out.map(o => ({ ti: o.ti, dev: +o.dev.toFixed(1), r: Object.fromEntries(Object.entries(o.r).map(([k, v]) => [k, +v.toFixed(1)])) }))));
  server.close(); process.exit(0);
})();
