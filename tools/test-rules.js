// firestore.rules 시험 (Google Rules 시험 API: 배포·데이터 변경 없음, firebase 로그인 필요)
// 실행: node tools/test-rules.js <firebase-tools 폴더> [규칙 파일]
const fs = require('fs'), path = require('path');
const lib = path.resolve(process.argv[2], 'lib');
const { requireAuth } = require(lib + '/requireAuth');
const { getGlobalDefaultAccount } = require(lib + '/auth');
const { Client } = require(lib + '/apiv2');
const P = 'pokemon-td-61f7a', ADMIN = 'admin-test-uid';
const src = fs.readFileSync(process.argv[3] || 'firestore.rules', 'utf8').replace('REPLACE_WITH_ADMIN_UID', ADMIN);
const rec = { name: '지우', score: 100, wave: 5 };
const who = { 비로그인: null, 다른계정: { uid: 'someone-else', token: {} }, 관리자: { uid: ADMIN, token: {} } };
const cases = [];
const add = (user, method, col, expect, data) => cases.push({
  label: `${user} ${method} ${col} → ${expect}${data ? ' ' + JSON.stringify(data) : ''}`,
  test: {
    expectation: expect,
    request: { path: `/databases/(default)/documents/${col}`, method, auth: who[user], ...(data ? { resource: { data } } : {}) },
    ...(method === 'create' ? {} : { resource: { data: rec } }),
  },
});
const LB = 'pokemontd_leaderboard/x';
for (const u of ['비로그인', '다른계정']) { add(u, 'delete', LB, 'DENY'); add(u, 'update', LB, 'DENY', { ...rec, score: 999 }); add(u, 'get', 'pokemontd_admin/check', 'DENY'); }
add('관리자', 'delete', LB, 'ALLOW'); add('관리자', 'update', LB, 'ALLOW', { ...rec, score: 1 }); add('관리자', 'get', 'pokemontd_admin/check', 'ALLOW');
add('비로그인', 'get', LB, 'ALLOW'); add('비로그인', 'list', LB, 'ALLOW'); add('비로그인', 'create', LB, 'ALLOW', rec);
add('비로그인', 'create', LB, 'ALLOW', { ...rec, daily: '20261222' });
add('비로그인', 'create', LB, 'DENY', { ...rec, name: '열세글자가넘는아주긴이름입니다' });
add('비로그인', 'create', 'pokemontd_rooms/1234', 'ALLOW', { code: '1234', state: 'lobby', p1: { name: '트레이너' }, p2: null });
add('비로그인', 'create', 'pokemontd_rooms/1234', 'DENY', { a: 1 }); add('비로그인', 'create', 'pokemontd_rooms/1234', 'DENY', { p1: { name: '<img src=x onerror=alert(1)>' } });
 add('비로그인', 'delete', 'pokemontd_rooms/1234', 'ALLOW');
add('비로그인', 'create', 'pokemontd_telemetry/t', 'ALLOW', { kind: 'run' }); add('비로그인', 'get', 'pokemontd_telemetry/t', 'DENY');
(async () => {
  const a = getGlobalDefaultAccount();
  await requireAuth({ project: P, user: a.user, tokens: a.tokens });
  const api = new Client({ urlPrefix: 'https://firebaserules.googleapis.com' });
  const res = await api.post(`/v1/projects/${P}:test`, { source: { files: [{ name: 'firestore.rules', content: src }] }, testSuite: { testCases: cases.map(c => c.test) } });
  if (res.body.issues) console.log(res.body.issues);
  const out = res.body.testResults || [];
  out.forEach((r, i) => console.log(r.state === 'SUCCESS' ? '통과' : '실패', cases[i].label));
  const ok = out.filter(r => r.state === 'SUCCESS').length;
  console.log(`${ok}/${cases.length} 통과`);
  process.exit(ok === cases.length ? 0 : 1);
})().catch(e => { console.error(e.message); process.exit(1); });
