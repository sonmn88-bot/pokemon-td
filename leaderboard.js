// ===== LEADERBOARD.JS =====
// v27-18: 전체 랭킹(요청) - Firebase Firestore 연동. firebase-config.js가 채워지지 않았으면
// 자동으로 비활성화되고 콘솔에 안내만 출력됨 (게임 자체는 이 파일 없이도 정상 동작).

window.Leaderboard = (function () {
  let db = null;
  let enabled = false;

  function init() {
    try {
      const cfg = window.FIREBASE_CONFIG;
      if (!cfg || cfg.apiKey === 'YOUR_API_KEY') {
        console.log('[랭킹] firebase-config.js가 아직 설정 안 됨 - 랭킹 기능 비활성화 상태로 게임은 정상 진행됩니다.');
        return;
      }
      if (typeof firebase === 'undefined') {
        console.log('[랭킹] Firebase SDK 로드 실패 - 랭킹 기능 비활성화.');
        return;
      }
      firebase.initializeApp(cfg);
      db = firebase.firestore();
      enabled = true;
      // 관리자 로그인은 새로고침하면 풀리게 함 (기기에 저장하지 않음)
      if (firebase.auth) firebase.auth().setPersistence(firebase.auth.Auth.Persistence.NONE).catch(() => {});
      console.log('[랭킹] Firebase 연결 완료.');
    } catch (e) {
      console.warn('[랭킹] 초기화 실패:', e);
    }
  }

  // 점수 제출: {name, score, wave}
  async function submitScore(name, score, wave, daily) {
    if (!enabled) return { ok: false, reason: 'disabled' };
    try {
      const clean = (name || '익명').toString().slice(0, 12);
      await db.collection('pokemontd_leaderboard').add({
        name: clean,
        score: Math.round(score),
        wave: Math.round(wave),
        ...(daily ? { daily: String(daily) } : {}), // v4 일일 도전 날짜키 (YYYYMMDD) - 같은 컬렉션, 필드만 추가
        ts: firebase.firestore.FieldValue.serverTimestamp(),
      });
      return { ok: true };
    } catch (e) {
      console.warn('[랭킹] 점수 제출 실패:', e);
      return { ok: false, reason: e.message, code: e.code };
    }
  }

  // 상위 N개 조회 (v27-42: 관리자 삭제기능을 위해 문서 id도 같이 반환)
  async function fetchTop(n = 20) {
    if (!enabled) return [];
    try {
      const snap = await db.collection('pokemontd_leaderboard')
        .orderBy('score', 'desc')
        .limit(n)
        .get();
      return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (e) {
      console.warn('[랭킹] 조회 실패:', e);
      return [];
    }
  }

  // v4 일일 도전 순위: 날짜키 일치 문서만 (단일 필드 조건이라 복합 색인 불필요) → 점수순 정렬은 여기서
  async function fetchDaily(key, n = 20) {
    if (!enabled) return [];
    try {
      const snap = await db.collection('pokemontd_leaderboard').where('daily', '==', String(key)).limit(300).get();
      return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.score - a.score).slice(0, n);
    } catch (e) { console.warn('[랭킹] 일일 조회 실패:', e); return []; }
  }

  // 관리자 로그인: 누가 관리자인지는 Firestore 규칙만 앎. 관리자 전용 문서를 읽을 수 있으면 관리자.
  // 클릭 이벤트 안에서 바로 호출해야 로그인 팝업이 차단되지 않음
  async function adminSignIn() {
    if (!enabled || !firebase.auth) return { ok: false, reason: 'disabled' };
    let user;
    try {
      user = (await firebase.auth().signInWithPopup(new firebase.auth.GoogleAuthProvider())).user;
      await db.collection('pokemontd_admin').doc('check').get({ source: 'server' });
      return { ok: true };
    } catch (e) {
      console.warn('[랭킹] 관리자 로그인 실패:', e);
      if (user) adminSignOut();
      if (user && e.code === 'permission-denied') return { ok: false, reason: 'not-admin', uid: user.uid };
      const cancelled = e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request';
      return { ok: false, reason: cancelled ? 'cancelled' : e.message };
    }
  }

  function adminSignOut() {
    if (enabled && firebase.auth) firebase.auth().signOut().catch(() => {});
  }

  // v27-42: 관리자 기능 (요청2) - 항목 하나 삭제
  async function deleteEntry(id) {
    if (!enabled) return { ok: false };
    try {
      await db.collection('pokemontd_leaderboard').doc(id).delete();
      return { ok: true };
    } catch (e) {
      console.warn('[랭킹] 삭제 실패:', e);
      return { ok: false, reason: e.message };
    }
  }

  // v27-42: 관리자 기능 - 전체 초기화 (최대 500개씩 배치 삭제, 안전을 위해 최근 500개까지만)
  async function clearAll() {
    if (!enabled) return { ok: false };
    try {
      const snap = await db.collection('pokemontd_leaderboard').limit(500).get();
      const batch = db.batch();
      snap.docs.forEach(d => batch.delete(d.ref));
      await batch.commit();
      return { ok: true, count: snap.docs.length };
    } catch (e) {
      console.warn('[랭킹] 전체 초기화 실패:', e);
      return { ok: false, reason: e.message };
    }
  }

  // v3.6 운영 기록: 오류·판 요약을 pokemontd_telemetry에 저장 (세션당 상한, 실패해도 게임 영향 없음)
  let sent = 0;
  const sid = Math.random().toString(36).slice(2, 10);
  function log(kind, data) {
    if (!enabled || sent >= 12) return;
    sent++;
    try {
      db.collection('pokemontd_telemetry').add(Object.assign({
        kind, sid, ver: (document.getElementById('app-version') || {}).textContent || '',
        ua: navigator.userAgent.slice(0, 120), ts: firebase.firestore.FieldValue.serverTimestamp(),
      }, data)).catch(() => {});
    } catch (_) {}
  }
  window.addEventListener('error', e => log('error', { where: 'window', msg: String(e.message).slice(0, 200), src: `${(e.filename || '').split('/').pop()}:${e.lineno}` }));

  init();
  return { submitScore, log, fetchTop, fetchDaily, adminSignIn, adminSignOut, deleteEntry, clearAll, isEnabled: () => enabled };
})();
