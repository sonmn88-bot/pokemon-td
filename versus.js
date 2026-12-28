// ===== VERSUS.JS — v3.16 2인 대전 =====
// 구조: 각자 자기 폰에서 원래 게임을 그대로 돌리고(몹 위치 동기화 X → 렉·끊김에 강함),
//   방 문서 하나로 ① 대기실(준비·동시 시작) ② 2초마다 서로의 요약(웨이브·처치·목숨·필드) ③ 보낸 몬스터 누적 수를 주고받음.
// 견제: 처치 25마리마다 자동으로 상대에게 3마리 + 상점 '몬스터 보내기'(쫄몹·엘리트·미니보스).
// 승패: 목숨이 먼저 0이 되는 쪽이 패배, 상대가 20초 이상 응답 없으면 자동 승리.
// 전송: Firestore 컬렉션 pokemontd_rooms (콘솔 규칙에서 이 컬렉션 읽기·쓰기 허용 필요)
//   테스트용: 주소에 ?vslocal=1 이면 같은 기기 두 창끼리 BroadcastChannel로 연결
(function () {
  const COL = 'pokemontd_rooms', SYNC_MS = 2000, LOST_MS = 60000, AWAY_MS = 8000, SPAWN_GAP = 380; // 12-25 James: 폰에서 잠깐 다른 앱을 봐도 이어지게 연결 대기 20→60초, 8초 넘게 신호 없으면 상대 화면에 '잠시 자리 비움'
  // v3.16 공정 대전: 같은 시드(웨이브·특성 동일) + 공용 웨이브 시계(배속·스킵 잠금) + 30웨이브 결승 + 25웨이브부터 서든데스
  // v3.18: 70웨이브까지 공용 시계 → 이후 '결전': 웨이브 없이 몹이 한 마리씩 끝없이(점점 빠르고 강하게), 골드 더 — 먼저 무너지는 쪽이 패배
  // ===== v6 대전 15분 규칙 — 판 길이·경제 값은 여기 한곳에 (docs/overhaul/SKILLS_CARDS.md §3) =====
  const VS_MATCH = {
    VER: 3,                    // 대전 규칙 버전: 다르면 대기실에서 시작을 막음 (옛 70웨이브 판과 안 섞이게)
    WAVE_SEC: 40, WAVES: 18,   // 공용 시계 40초 × 18웨이브 = 12분, 그 뒤 결전
    COUNT: 0.75,               // 일반 몹 수 (혼자 판 45초 기준 → 40초)
    HP_TIER: 1.12, HP_TIERS: 3,// 6웨이브마다 몹 체력 ×1.12 (18웨이브 ×1.40)
    EARLY: 4,                  // 1~2웨이브 체력 75% → 4웨이브에 100%
    CARD_EVERY: 3, ENDLESS_CARD: 90,                      // 3웨이브마다 카드(결전 전 6번), 결전은 90초마다
    ENDLESS_HP_STEP: 1.068, GAP0: 1.0, GAP_MIN: 0.3, GAP_DROP: 450, // 결전: 10초마다 체력 ×1.08, 간격 1.0→0.3초
    MAX_SEC: Infinity,         // 12-24 James: 시간으로 끊지 않음 — 결전은 한쪽 필드가 넘칠 때까지 (보통 15~17분)
    FIELD_LOSE: 150,           // 필드 몬스터가 150마리가 되면 패배 (혼자 판 200보다 빡빡)
    CLEAN_BONUS: 0.2,          // 웨이브를 시간 안에 다 잡으면 상대에게 보내지 않고 클리어 골드 +20% (봇 비교용으로 window.__vsCleanBonus로 덮어씀)
    DECK: 3, DECK_DEFAULT: 'small,elite,haste', // 대기실에서 견제 8종 중 3장을 골라 들고 감
    BOSS_FROM: 6,              // 미니보스는 6웨이브부터
    TELEGRAPH: 1,              // 받는 견제는 1초 예고 뒤 소환
    INVEST: 1.6, INVEST_SEC: 120, // 투자: 낸 골드를 3웨이브(120초) 뒤 1.6배로
    COMEBACK: 0.2, COMEBACK_OFF: 0.1, COMEBACK_FROM: 6, COMEBACK_COST: 0.8, COMEBACK_RECV: 1, // 역전 바람: 6웨이브부터, 처치가 20% 넘게 뒤지면 켜지고 10% 안으로 따라붙으면 꺼짐 · 견제 가격 -20% (봇 24판: 받는 견제 -15%까지 주면 뒤진 쪽 승 47%로 너무 셌음)
    ENDLESS_BOUNTY: 1.5, STONE_EVERY: 4,
    GOLD_MUL: 2.1, START_GOLD: 1500,
    PASSIVE: 0.15,             // 가만히 있어도 웨이브 수입의 15% (웨이브 시간에 나눠서)
    SEND_INC: 0.0015,          // 견제에 실제로 낸 골드 × 0.15%를 초당 수입으로
    COST_K: 0.25,              // 견제 가격 = 배수 × 웨이브 수입(배율 포함) × 0.25
  };
  const VS_TIER_HP = VS_MATCH.HP_TIER;
  const WAVE_SEC = VS_MATCH.WAVE_SEC, FINAL_WAVE = VS_MATCH.WAVES, SUDDEN = VS_MATCH.WAVES + 1;
  const ENDLESS_HP = T => Math.pow(VS_MATCH.ENDLESS_HP_STEP, T / 10), ENDLESS_GAP = T => Math.max(VS_MATCH.GAP_MIN, VS_MATCH.GAP0 - T / VS_MATCH.GAP_DROP), ENDLESS_CARD = VS_MATCH.ENDLESS_CARD;
  const ENDLESS_GOLD = T => 2.5 * Math.pow(ENDLESS_HP(T), 0.7);
  const COOLDOWN = { small: 50, elite: 100, boss: 150, haste: 70, fog: 90, shield: 90, reflect: 160, invest: 120 }; // 쿨타임(게임초)
  const inc = w => Math.min(220, 25 + paceWave(w) * 3) * paceMul(w); // 웨이브 수입(배율 전) = 혼자 판 클리어 보너스와 같은 환산
  const PASSIVE = VS_MATCH.PASSIVE, SEND_INC = VS_MATCH.SEND_INC;
  const sudden = () => false; // 서든데스는 결전으로 대체
  const KINDS = ['small', 'elite', 'boss', 'haste', 'fog', 'rf_small', 'rf_elite', 'rf_boss', 'rf_haste', 'rf_fog']; // rf_ = 반사로 되돌아온 것 (다시 못 되돌림)
  const ATK = k => k === 'small' || k === 'elite' || k === 'boss';
  const LABEL = { small: '몬스터 무리', elite: '황금 엘리트', boss: '미니보스', haste: '광폭화', fog: '안개' };
  const zeroRecv = () => Object.fromEntries(KINDS.map(k => [k, 0]));

  // ---------- 전송 계층 ----------
  const setPath = (obj, path, val) => { const ks = path.split('.'); let o = obj; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] && typeof o[ks[i]] === 'object' ? o[ks[i]] : {}; o[ks[ks.length - 1]] = val; };
  const getPath = (obj, path) => path.split('.').reduce((o, k) => (o ? o[k] : undefined), obj);
  function makeNet() {
    if (window.__vsNet) return window.__vsNet; // 자동 시험(tools/vs-sim.js)이 넣어 주는 공용 방
    const local = /[?&]vslocal=1/.test(location.search) || !(window.firebase && firebase.firestore && firebase.apps && firebase.apps.length);
    if (!local) {
      const db = firebase.firestore(), ref = c => db.collection(COL).doc(c), FV = firebase.firestore.FieldValue;
      return {
        kind: 'firestore',
        create: (c, d) => ref(c).set(d),
        get: async c => { const s = await ref(c).get(); return s.exists ? s.data() : null; },
        update: (c, set, inc) => { const p = { ...set }; for (const k in inc || {}) p[k] = FV.increment(inc[k]); return ref(c).update(p); },
        listen: (c, cb) => ref(c).onSnapshot(s => s.exists && cb(s.data()), err => cb(null, err)),
        remove: c => ref(c).delete().catch(() => {}),
      };
    }
    const bc = 'BroadcastChannel' in window ? new BroadcastChannel('pokemontd_vs') : null, subs = {};
    const read = c => { try { return JSON.parse(localStorage.getItem('vsroom_' + c)); } catch (_) { return null; } };
    const write = (c, d) => { localStorage.setItem('vsroom_' + c, JSON.stringify(d)); bc && bc.postMessage(c); (subs[c] || []).forEach(f => f(d)); };
    if (bc) bc.onmessage = ev => { const d = read(ev.data); if (d) (subs[ev.data] || []).forEach(f => f(d)); };
    return {
      kind: 'local',
      create: async (c, d) => write(c, d),
      get: async c => read(c),
      update: (c, set, inc) => {                                                       // 두 창이 동시에 고쳐도 덮어쓰지 않게 잠금
        const run = () => { const d = read(c); if (!d) throw new Error('no room'); for (const k in set || {}) setPath(d, k, set[k]); for (const k in inc || {}) setPath(d, k, (getPath(d, k) || 0) + inc[k]); write(c, d); };
        return navigator.locks ? navigator.locks.request('vsroom_' + c, async () => run()) : Promise.resolve().then(run);
      },
      listen: (c, cb) => { (subs[c] = subs[c] || []).push(cb); const d = read(c); if (d) setTimeout(() => cb(d), 0); return () => { subs[c] = subs[c].filter(f => f !== cb); }; },
      remove: async c => localStorage.removeItem('vsroom_' + c),
    };
  }

  // 상점에 대전 중에만 붙는 '몬스터 보내기'
  // 가격 = 그 웨이브 수입의 몇 배 (서든데스엔 반값·2배 수량). 받은 쪽은 잡으면 현상금(가격의 일부)을 받음
  // 견제 8종 (대기실에서 3장 고름): 공격 5 · 방어 2 · 경제 1
  const VS_ITEMS = [
    { key: 'vs_small', icon: 'sword', name: '무리 ×10', mul: 0.5, bounty: 0.2, desc: '상대 필드에 이번 웨이브 몬스터 10마리', vs: 'small', n: 10, kind: 'atk' },
    { key: 'vs_elite', icon: 'sword', name: '정예 ×4', mul: 1.1, bounty: 0.25, desc: '상대에게 황금 엘리트 4마리 (체력 2.2배·빠름)', vs: 'elite', n: 4, kind: 'atk' },
    { key: 'vs_boss', icon: 'crown', name: '미니보스', mul: 2.6, bounty: 0.25, desc: '상대에게 미니보스 1마리 · 6웨이브부터 (잡으면 상대가 메가스톤을 얻을 수도)', vs: 'boss', n: 1, kind: 'atk' },
    { key: 'vs_haste', icon: 'bolt', name: '광폭화', mul: 0.7, bounty: 0, desc: '상대 필드 몬스터가 12초간 40% 빨라져요', vs: 'haste', n: 1, kind: 'atk' },
    { key: 'vs_fog', icon: 'range', name: '안개', mul: 0.8, bounty: 0, desc: '상대 타워 사거리가 8초간 20% 줄어요', vs: 'fog', n: 1, kind: 'atk' },
    { key: 'vs_shield', icon: 'lock', name: '방벽', mul: 0.6, bounty: 0, desc: '다음에 받는 견제를 절반으로 (광폭화·안개는 시간 절반)', vs: 'shield', n: 1, self: 1, kind: 'def' },
    { key: 'vs_reflect', icon: 'refresh', name: '반사', mul: 0.9, bounty: 0, desc: '다음에 받는 견제의 절반을 상대에게 되돌려요', vs: 'reflect', n: 1, self: 1, kind: 'def' },
    { key: 'vs_invest', icon: 'coin', name: '투자', mul: 1.0, bounty: 0, desc: '지금 낸 골드를 3웨이브(2분) 뒤 1.6배로 돌려받아요', vs: 'invest', n: 1, self: 1, kind: 'eco' },
  ];
  const deckOf = str => { const ks = String(str || VS_MATCH.DECK_DEFAULT).split(',').filter(k => VS_ITEMS.some(it => it.vs === k)); return [...new Set(ks)].slice(0, VS_MATCH.DECK); };
  const itemCost = (it, w) => Math.round(it.mul * inc(w) * VS_MATCH.GOLD_MUL * VS_MATCH.COST_K * (VS._comeback ? VS_MATCH.COMEBACK_COST : 1) / 5) * 5;

  const HEROES = [['pikachu', '피카츄'], ['togepi', '토게피'], ['eevee', '이브이']], STARTERS = [['bulbasaur', '이상해씨'], ['charmander', '파이리'], ['squirtle', '꼬부기']];
  const heroImg = id => `<img src="assets/heroes/${id}.png" alt="">`;
  // 방 문서는 누구나 쓸 수 있으므로, 상대가 보낸 값은 화면에 넣기 전에 반드시 거름 (HTML 주입 방지)
  const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => Number(v) || 0;
  const pickId = (list, id) => (list.some(([k]) => k === id) ? id : null);
  const heroId = id => pickId(HEROES, id) || 'pikachu', starterId = id => pickId(STARTERS, id) || 'charmander';
  const starterImg = id => (window.GachaTowerDefs && GachaTowerDefs[id] && window.PKM) ? PKM(GachaTowerDefs[id], 26) : '';

  const VS = window.Versus = {
    makeNet: () => makeNet(), COL, LOST_MS, MATCH: VS_MATCH, // v4.4: 포켓몬 배틀(battle.js)이 같은 방 서버를 씀
    net: null, code: null, me: null, opp: null, room: null, unsub: null, active: false,
    kills: 0, sentAuto: 0, recv: zeroRecv(), pending: [], timer: null, spawnTimer: null, ended: false,

    // ---------- 로비 UI ----------
    openMenu() {
      const app = window.app; if (!app) return;
      this.net = this.net || makeNet();
      document.querySelector('.vs-overlay')?.remove();
      const ov = document.createElement('div'); ov.className = 'vs-overlay';
      const name = (() => { try { return localStorage.getItem('pokemontd_vsname') || ''; } catch (_) { return ''; } })();
      ov.innerHTML = `<div class="vs-box"><div class="vs-title">2인 대전</div>
        <input class="vs-name" maxlength="10" placeholder="내 이름" value="${name.replace(/"/g, '')}">
        <button class="vs-btn primary" data-a="create">방 만들기</button>
        <div class="vs-join"><input class="vs-code" inputmode="numeric" maxlength="4" placeholder="방 코드 4자리"><button class="vs-btn" data-a="join">참가</button></div>
        <div class="vs-msg"></div>
        <button class="vs-btn pb-entry" data-a="battle">포켓몬 배틀 · 3:3 실시간</button>
        <button class="vs-btn ghost" data-a="close">닫기</button></div>`;
      document.body.appendChild(ov);
      const msg = t => { ov.querySelector('.vs-msg').textContent = t; };
      const myName = () => { const n = ov.querySelector('.vs-name').value.trim() || '트레이너'; try { localStorage.setItem('pokemontd_vsname', n); } catch (_) {} return n; };
      ov.querySelector('[data-a="close"]').onclick = () => ov.remove();
      ov.querySelector('[data-a="battle"]').onclick = () => { myName(); ov.remove(); window.PokeBattle && PokeBattle.openMenu(); };
      ov.querySelector('[data-a="create"]').onclick = async () => {
        const code = String(1000 + Math.floor(Math.random() * 9000));
        try {
          await this.net.create(code, { code, state: 'lobby', /* 규칙 버전은 p1.ver·p2.ver에만 — 방 문서 맨 위 'ver'는 서버 규칙(firestore.rules okRoom)이 막아 '서버 권한이 없어요'가 떴음 (12-24) */ startAt: 0, winner: null, created: Date.now(), seed: (Math.random() * 1e9) >>> 0, speed: 1,
            p1: { name: myName(), ready: false, hb: Date.now(), hero: app.starterHero || 'pikachu', starter: 'charmander', deck: VS_MATCH.DECK_DEFAULT, ver: VS_MATCH.VER }, p2: null,
            st: {}, send: { p1: {}, p2: {} } });
          ov.remove(); this._enter(code, 'p1');
        } catch (e) { msg(this._errText(e)); }
      };
      ov.querySelector('[data-a="join"]').onclick = async () => {
        const code = ov.querySelector('.vs-code').value.trim();
        if (!/^\d{4}$/.test(code)) return msg('코드 4자리를 입력하세요');
        try {
          const d = await this.net.get(code);
          if (!d) return msg('없는 방이에요');
          if ((d.p1 && d.p1.ver) !== VS_MATCH.VER) return msg('대전 규칙 버전이 달라요. 둘 다 새로고침해 주세요');
          if (d.state !== 'lobby') return msg('이미 시작한 방이에요');
          if (d.p2 && d.p2.hb && Date.now() - d.p2.hb < LOST_MS) return msg('방이 꽉 찼어요');
          await this.net.update(code, { p2: { name: myName(), ready: false, hb: Date.now(), hero: app.starterHero || 'pikachu', starter: 'charmander', deck: VS_MATCH.DECK_DEFAULT, ver: VS_MATCH.VER } });
          ov.remove(); this._enter(code, 'p2');
        } catch (e) { msg(this._errText(e)); }
      };
    },
    _errText(e) { return /permission/i.test(String(e && (e.code || e.message))) ? '방 서버가 이 요청을 막았어요. 둘 다 새로고침한 뒤 다시 해 주세요' : '연결 실패: ' + (e && e.message || e); },

    _enter(code, me) {
      this.code = code; this.me = me; this.opp = me === 'p1' ? 'p2' : 'p1'; this.ended = false;
      this.kills = 0; this.sentAuto = 0; this.recv = zeroRecv(); this.pending = []; this._cardIdx = 0; this._comeback = false; this._mirrorUsed = false; this._resultShown = false; this._done = false; this._counting = false; this.active = false;
      if (this.unsub) { this.unsub(); this.unsub = null; } clearInterval(this.timer); clearInterval(this.spawnTimer);
      document.querySelectorAll('.vs-lobby').forEach(x => x.remove()); // 대기실이 겹쳐 쌓이지 않게
      const ov = document.createElement('div'); ov.className = 'vs-overlay vs-lobby';
      ov.innerHTML = `<div class="vs-box"><div class="vs-lcol"><div class="vs-title">대기실</div><div class="vs-code-big">${code}</div><small class="vs-sub">상대에게 이 코드를 알려주세요</small>
        <div class="vs-players"></div>
        <small class="vs-sub vs-rule">웨이브는 둘에게 같은 시각에 와요 · ${WAVE_SEC}초 × ${FINAL_WAVE}웨이브(${Math.round(WAVE_SEC * FINAL_WAVE / 60)}분) 동안 키우고 · 그 뒤 결전: 몬스터가 계속 강해져 필드 ${VS_MATCH.FIELD_LOSE}마리가 먼저 차는 쪽이 패배 (보통 15~17분)</small></div>
        <div class="vs-rcol"><div class="vs-pick"><span>내 영웅</span>${HEROES.map(([id, n]) => `<button data-hero="${id}" title="${n}">${heroImg(id)}</button>`).join('')}</div>
        <div class="vs-pick"><span>시작 몬스터</span>${STARTERS.map(([id, n]) => `<button data-st="${id}" title="${n}">${starterImg(id)}</button>`).join('')}</div>
        <div class="vs-deck"><span>견제 3장</span>${VS_ITEMS.map(it => `<button data-dk="${it.vs}" class="k-${it.kind}" title="${esc(it.desc)}">${it.name}</button>`).join('')}</div>
        <div class="vs-speed"><span>배속 (방장이 선택 · 둘 다 고정)</span><button data-sp="1">1×</button><button data-sp="2">2×</button></div>
        <div class="vs-msg"></div><div class="vs-acts"><button class="vs-btn ghost" data-a="leave">나가기</button><button class="vs-btn primary" data-a="ready">준비</button></div></div></div>`;
      document.body.appendChild(ov);
      this._lobby = ov;
      ov.querySelector('[data-a="leave"]').onclick = () => this.leave();
      ov.querySelector('[data-a="ready"]').onclick = () => { const r = !(this.room && this.room[this.me] && this.room[this.me].ready); this.net.update(code, { [`${this.me}.ready`]: r, [`${this.me}.hb`]: Date.now() }).catch(e => this._lobbyMsg(this._errText(e))); };
      ov.querySelectorAll('[data-hero]').forEach(b => b.onclick = () => { if (this.room && this.room[this.me] && this.room[this.me].ready) return; this.net.update(code, { [`${this.me}.hero`]: b.dataset.hero }).catch(() => {}); });
      ov.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { if (this.room && this.room[this.me] && this.room[this.me].ready) return; this.net.update(code, { [`${this.me}.starter`]: b.dataset.st }).catch(() => {}); });
      ov.querySelectorAll('[data-dk]').forEach(b => b.onclick = () => { const mine = this.room && this.room[this.me]; if (!mine || mine.ready) return;
        let d = deckOf(mine.deck); const k = b.dataset.dk;
        if (d.includes(k)) d = d.filter(x => x !== k); else if (d.length < VS_MATCH.DECK) d.push(k); else return this._lobbyMsg('견제는 3장까지예요. 하나를 빼고 고르세요');
        this.net.update(code, { [`${this.me}.deck`]: d.join(',') }).catch(() => {}); });
      ov.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { if (this.me === 'p1') this.net.update(code, { speed: Number(b.dataset.sp) }).catch(() => {}); });
      this.unsub = this.net.listen(code, (d, err) => { if (err) return this._lobbyMsg(this._errText(err)); this._onRoom(d); });
      this.timer = setInterval(() => this._tick(), SYNC_MS);
    },
    _lobbyMsg(t) { const m = this._lobby && this._lobby.querySelector('.vs-msg'); if (m) m.textContent = t; },

    _onRoom(d) {
      if (!d) return;
      this.room = d;
      if (this._lobby && d.state === 'lobby') {
        const row = (p, k) => `<div class="vs-p ${p && p.ready ? 'ready' : ''}"><b>${k === this.me ? '나' : '상대'}</b><span>${p ? esc(String(p.name).slice(0, 12)) : '기다리는 중…'}</span>${p ? `<em class="vs-pk">${heroImg(heroId(p.hero))}${starterImg(starterId(p.starter))}</em><small class="vs-dk">${deckOf(p.deck).map(k => esc((VS_ITEMS.find(it => it.vs === k) || {}).name || '')).join(' · ')}</small>` : ''}<i>${p ? (p.ready ? '준비 완료' : '대기') : ''}</i></div>`;
        this._lobby.querySelector('.vs-players').innerHTML = row(d.p1, 'p1') + row(d.p2, 'p2');
        this._lobby.querySelector('[data-a="ready"]').textContent = d[this.me] && d[this.me].ready ? '준비 취소' : '준비';
        const mine = d[this.me] || {}, locked = !!mine.ready;                             // 준비 누르면 선택 잠금
        this._lobby.querySelectorAll('[data-hero]').forEach(b => { b.classList.toggle('on', b.dataset.hero === (mine.hero || 'pikachu')); b.disabled = locked; });
        this._lobby.querySelectorAll('[data-st]').forEach(b => { b.classList.toggle('on', b.dataset.st === (mine.starter || 'charmander')); b.disabled = locked; });
        { const dk = deckOf(mine.deck); this._lobby.querySelectorAll('[data-dk]').forEach(b => { b.classList.toggle('on', dk.includes(b.dataset.dk)); b.disabled = locked; }); }
        if (!locked && deckOf(mine.deck).length < VS_MATCH.DECK) this._lobbyMsg(`견제를 ${VS_MATCH.DECK}장 골라 주세요`);
        this._lobby.querySelectorAll('[data-sp]').forEach(b => { b.classList.toggle('on', Number(b.dataset.sp) === (d.speed || 1)); b.disabled = this.me !== 'p1'; });
        const verOk = (!d.p1 || d.p1.ver === VS_MATCH.VER) && (!d.p2 || d.p2.ver === VS_MATCH.VER);
        if (!verOk) this._lobbyMsg('상대의 게임 버전이 달라요. 둘 다 새로고침한 뒤 다시 들어와 주세요');
        if (verOk && d.p1 && d.p2 && d.p1.ready && d.p2.ready && deckOf(d.p1.deck).length === VS_MATCH.DECK && deckOf(d.p2.deck).length === VS_MATCH.DECK) this.net.update(this.code, { state: 'countdown', startAt: Date.now() + 3500 }).catch(() => {}); // 둘 중 누구든 (방장 화면이 꺼져 있어도 시작)
      }
      if ((d.state === 'countdown' || d.state === 'playing') && !this.active && !this._counting && this._lobby) this._countdown(Date.now() + (d.state === 'playing' ? 300 : 3500)); // 받은 순간 기준 → 폰 시계 차이 무관
      if (this.active) {
        this._renderPanel();
        const s = d.send && d.send[this.opp];                                           // 상대가 보낸 누적 수 → 새로 온 만큼 소환 대기열에
        if (s) for (const k of KINDS) { const n = (s[k] || 0) - (this.recv[k] || 0); if (n > 0) { this.recv[k] = (this.recv[k] || 0) + n; this._incoming(k.replace('rf_', ''), n, k.startsWith('rf_')); } }
        if (d.state === 'ended' && !this._resultShown) this._finish(d.winner === this.me ? 'win' : d.winner === 'draw' ? 'draw' : 'lose', d.why);
      }
    },

    _countdown(at) {
      this._counting = true;
      const ov = this._lobby; if (ov) { const bx = ov.querySelector('.vs-box'); bx.classList.add('cd'); bx.innerHTML = '<div class="vs-title">곧 시작!</div><div class="vs-count"></div>'; }
      const step = () => {
        const left = Math.ceil((at - Date.now()) / 1000);
        if (left > 0) { const c = ov && ov.querySelector('.vs-count'); if (c) c.textContent = left; setTimeout(step, 200); return; }
        ov && ov.remove(); this._lobby = null; this._counting = false; this._startAt = at;
        try { this._start(); } catch (err) {                                              // 시작 실패를 조용히 멈추지 않게 알림 + 기록
          window.Leaderboard && Leaderboard.log && Leaderboard.log('vs_start', String(err && err.stack || err));
          alert('대전 시작 중 오류가 났어요. 다시 시도해 주세요.\n' + (err && err.message || err)); this.leave();
        }
      };
      step();
    },

    // ---------- 게임 연동 ----------
    _start() {
      const app = window.app, room = this.room || {};
      document.querySelectorAll('.vs-lobby').forEach(x => x.remove()); this._lobby = null; // 시작 순간 대기실·카운트다운 창을 전부 제거
      this.active = true;
      // 같은 시드로 시작 → 두 사람의 판 특성·강조 몬스터·웨이브 구성이 똑같음 (뽑기 운만 다름)
      const mine = room[this.me] || {};
      app.starterHero = heroId(mine.hero); app._vsStarter = starterId(mine.starter);   // 대기실에서 고른 영웅·시작 몬스터
      // 대전 전용 토게피 손보기 없음: 봇 51판 토게피 73% 승(공격 9·골드 +20%), 공격 7로 내려도 4/5 승 → 원인은 골드 +20%, heroes.js에서 뺌
      const pk = window.HeroDefs && HeroDefs.pikachu && HeroDefs.pikachu.attack;      // 대전 전용: 피카츄 공격 ×1.15 (골드 +10%만으론 12판 4승) · 끝나면 _cleanup에서 되돌림
      if (pk && this._pkDmg === undefined) { this._pkDmg = pk.baseDamage; pk.baseDamage = Math.round(pk.baseDamage * 1.15 * 10) / 10; }
      app._vsRng = _mapRng(room.seed || 1);                                             // 판 특성·강조 몬스터를 시드로 (이전 판 기록과 무관)
      try { app.startGame(); } finally { app._vsRng = null; }
      const e = app.engine;
      document.getElementById('hud-field')?.setAttribute('title', '필드 몬스터 (대전은 150마리면 패배)');
      if (app.starterHero === 'pikachu' && !(e._togepiGoldMul > 1)) e._togepiGoldMul = 1.1; // 대전 전용: 피카츄도 골드 +10% (봇 27판 피카츄 2/15 승, 쓴 골드가 늘 적어 견제 싸움에서 밀림 · 판마다 엔진 새로 만들어 혼자 하기엔 안 남음)
      e._runSeed = room.seed || 1; window.__wavePlan = {};
      // v3.17 대전 경제: 웨이브가 시계대로 와서 혼자 할 때보다 준비 시간이 짧음 → 시작 골드 600, 처치·클리어 골드 ×1.6,
      //   초반 몹 체력 낮춤(1~8웨이브 75% → 16웨이브에 100%). 판매 환급 등엔 배율 없음(무한 골드 방지)
      e._waveCountMul = VS_MATCH.COUNT; // 40초 웨이브에 맞춘 몹 수
      e.fieldGameOverAt = VS_MATCH.FIELD_LOSE; e.fieldWarnLevels = [100, 120, 135]; // 대전 패배 조건: 필드 150 (목숨 대신)
      this._invest = []; this._fogUntil = 0; this._shieldOn = false; this._reflectOn = false; this._holdUntil = 0; this.stats = { sent: 0, recv: 0, clean: 0 };
      e._vsGoldMul = this._vsBaseMul = VS_MATCH.GOLD_MUL; e.addGold(VS_MATCH.START_GOLD); e._vsStoneAdd = 0.5; e._vsInc = 0; this._passAcc = 0; this._lastEl = 0; this._rushUntil = 0; // v5.4: 처치·클리어 골드 ×2.1, 시작 골드 +1500, 메가스톤 확률 +50%p
      const spawn = e._spawnEnemy.bind(e);
      e._spawnEnemy = (item) => { spawn(item); const en = e.enemies[e.enemies.length - 1], w = e.currentWave || 1;
        if (en && !en._vsHp) { const E = VS_MATCH.EARLY, early = en.isBoss ? 1 : w <= E / 2 ? 0.75 : w < E ? 0.75 + (w - E / 2) / (E / 2) * 0.25 : 1;
          const m = early * Math.pow(VS_TIER_HP, Math.floor(Math.min(w, FINAL_WAVE) / (FINAL_WAVE / VS_MATCH.HP_TIERS))); // v4.1 대전 난이도: 10웨이브마다 체력 +8% (복리, 70웨이브 ×1.71)
          en.maxHp = Math.round(en.maxHp * m); en.hp = Math.min(en.hp, en.maxHp); en._vsHp = 1; } };
      this.speed = room.speed || 1; this.startAt = this._startAt || Date.now(); e.speedMul = this.speed; // 공용 시계 기준 = 각자 카운트다운이 끝난 순간
      document.getElementById('game-screen').classList.add('vs-mode');          // 배속·웨이브 버튼 숨김 (공용 시계)
      if (this.me === 'p1') this.net.update(this.code, { state: 'playing' }).catch(() => {});
      const die = e._onEnemyDie.bind(e);                                                // 처치 집계 + 받은 몹 현상금
      e._onEnemyDie = (en) => {
        die(en);
        if (en._vsSent) { if (en._vsBounty) { e.addGold(en._vsBounty); e.spawnFloatingText(`막기 보상 +${en._vsBounty}g`, en.x, en.y - 26, '#34d399'); } return; }
        this.kills++;
      };
      const wc = e.onWaveComplete;                                                       // 시간 안에 다 잡으면 자동 견제
      e.onWaveComplete = (w, g, x) => { wc && wc(w, g, x); // 깔끔 처치 보너스: 시간 안에 다 잡으면 클리어 골드 +20% (상대에게 몬스터를 보내지 않음 → 앞선 쪽이 더 앞서는 것 완화)
        const cb = window.__vsCleanBonus != null ? window.__vsCleanBonus : VS_MATCH.CLEAN_BONUS;
        if (this.active && !this.ended && w <= FINAL_WAVE && !x && cb > 0 && g > 0) { const b = Math.round(g * cb); e.addGold(b); this.stats.clean++; window.app.showWaveAnnounce(`깔끔 처치! 골드 +${b}`, '#34d399'); } };
      const over = e.onGameOver;
      e.onGameOver = () => {
        if (!this.ended) this.net.update(this.code, { state: 'ended', winner: this.opp, why: `필드 몬스터가 ${VS_MATCH.FIELD_LOSE}마리를 넘었어요` }).catch(() => {});
        this.ended = true; this._resultShown = true; this._cleanup(false);
        app.showWaveAnnounce('패배… 필드가 먼저 가득 찼어요', '#ff5c7a'); over && over();
      };
      this._cdUntil = {};
      const left = it => Math.max(0, Math.ceil(((this._cdUntil[it.vs] || 0) - (this._el || 0)) / this.speed)); // 남은 실제 초
      const deck = deckOf(mine.deck); this.deck = deck;
      window.ShopItems.push(...VS_ITEMS.filter(it => deck.includes(it.vs)).map(it => ({ ...it, costFn: () => itemCost(it, Math.max(1, e.currentWave || 1)),
        limitFn: () => { if (it.vs === 'boss' && (e.currentWave || 0) < VS_MATCH.BOSS_FROM) return { used: true, left: `${VS_MATCH.BOSS_FROM}웨이브부터` };
          const l = left(it); return { used: l > 0, left: l > 0 ? `${l}초 후` : `쿨타임 ${Math.round(COOLDOWN[it.vs] / 6) / 10}분` }; },
        buy: () => {
          if (left(it) > 0 || (it.vs === 'boss' && (e.currentWave || 0) < VS_MATCH.BOSS_FROM)) return false;
          this._cdUntil[it.vs] = (this._el || 0) + COOLDOWN[it.vs];
          if (it.self) return this._useSelf(it);
          this._send(it.vs, it.n);
        } })));
      this._panel = document.createElement('div'); this._panel.id = 'vs-panel';
      document.getElementById('game-screen').appendChild(this._panel);
      this._renderPanel();
      this.spawnTimer = setInterval(() => { this._spawnPending(); this._clock(); }, SPAWN_GAP);
    },
    // 공용 웨이브 시계: 시작 시각 기준 WAVE_SEC(게임초)마다 다음 웨이브 — 못 다 잡았으면 남은 몹은 필드에 둔 채 다음 웨이브
    _clock() {
      const app = window.app, e = app && app.engine; if (!e || !this.active || this.ended) return;
      const el = (Date.now() - this.startAt) / 1000 * this.speed; this._el = el;
      const target = Math.min(FINAL_WAVE, Math.floor(el / WAVE_SEC) + 1);
      this._nextIn = Math.max(0, Math.ceil((WAVE_SEC - el % WAVE_SEC) / this.speed));
      if (target > (e.currentWave || 0)) {
        if (e.state === 'wave') e.timeoutWave(); if (e.state === 'idle') app.sendWave();
        const done = (e.currentWave || 0) - 1;                                            // 10웨이브 지날 때마다 카드 (멈추지 않음)
        if (done > 0 && done % VS_MATCH.CARD_EVERY === 0 && this._cardAt !== done && app._offerCards) { this._cardAt = done; this._offerSeeded(done); }
      }
      const dt = Math.max(0, Math.min(5, el - (this._lastEl || 0))); this._lastEl = el;        // 패시브 수입 (게임초 기준 → 배속에도 공정)
      const wv = Math.max(1, e.currentWave || 1);
      this._passAcc = (this._passAcc || 0) + dt * (inc(wv) * PASSIVE / WAVE_SEC);
      if (this._passAcc >= 1) { const g = Math.floor(this._passAcc); this._passAcc -= g; e.gold = Math.round(e.gold + g); e.onGoldChange && e.onGoldChange(e.gold); }
      { const o = ((this.room || {}).st || {})[this.opp]; const was = this._comeback; this._comeback = !!(o && (e.currentWave || 0) >= VS_MATCH.COMEBACK_FROM && o.k >= 10 && this.kills < o.k * (1 - (was ? VS_MATCH.COMEBACK_OFF : VS_MATCH.COMEBACK))); if (this._comeback && !was) { this.stats.cbOn = (this.stats.cbOn || 0) + 1; app.showWaveAnnounce('역전 바람! 견제 가격 -20%', '#7fd0ff'); } } // 역전 바람
      // 투자 돌려받기 · 안개 끝
      if (this._invest.length) this._invest = this._invest.filter(v => { if (el < v.at) return true; e.addGold(v.g); app.showWaveAnnounce(`투자 회수! 골드 +${v.g}`, '#ffd34d'); return false; });
      if (this._fogUntil && el >= this._fogUntil) { this._fogUntil = 0; e.towers.forEach(t => { t._vsFog = 0; }); }
      if (target > (this._stoneAt || 0) && target % VS_MATCH.STONE_EVERY === 0 && target > 1) { this._stoneAt = target; e._megaStones = (e._megaStones || 0) + 1; app._refreshMegaHud && app._refreshMegaHud(); app._autoGrow && app._autoGrow(); app.showWaveAnnounce(`${target}웨이브 보너스! 메가스톤 +1`, '#b18cff'); } // 8웨이브마다 스톤 1개
      if (el >= FINAL_WAVE * WAVE_SEC) this._endless(el - FINAL_WAVE * WAVE_SEC);
      else e._vsGoldMul = this._vsBaseMul || VS_MATCH.GOLD_MUL;
      { const els = app.els || {}, tot = els.waveTotal, wv = els.waveVal;                 // 위 웨이브 칸: 대전은 W/18, 18 뒤엔 '결전'
        if (tot && tot.parentElement) { tot.textContent = FINAL_WAVE; tot.parentElement.style.display = this._endOn ? 'none' : ''; }
        if (wv && this._endOn && wv.textContent !== '결전') wv.textContent = '결전'; }
      if (this._panel) this._renderPanel();
    },
    // 결전: 몹이 한 마리씩 끝없이 (간격 1.1초 → 0.3초, 체력 10초마다 ×1.07), 처치 골드 ×2.5, 2분마다 카드
    _endless(T) {
      const app = window.app, e = app.engine;
      if (!this._endOn) {
        this._endOn = true; this._endNext = 0; this._endCard = ENDLESS_CARD;
        try { window.GameAudio && GameAudio.bgm.start('versus_final'); } catch (_) {} // 12-29 결전 곡
        app.showWaveAnnounce('결전 시작! 몬스터가 끊임없이 강해져요 · 골드도 같이 늘어요', '#ff5c7a');
        try { navigator.vibrate && navigator.vibrate([80, 40, 160]); } catch (_) {}
      }
      let n = 0;
      while (T >= this._endNext && n++ < 6) {                                             // 한 번에 최대 6마리 (멈췄다 돌아와도 폭주 X)
        const plan = waveTypePlan(FINAL_WAVE + 1 + Math.floor(this._endNext / 60)), ids = plan.mainIds.concat(plan.secIds);
        e.activeSpawns++; e._spawnEnemy({ type: ids[Math.floor(Math.random() * ids.length)] });
        const en = e.enemies[e.enemies.length - 1];
        if (en && !en.isBoss) { const m = ENDLESS_HP(this._endNext); en.maxHp = Math.round(en.maxHp * m); en.hp = en.maxHp; en._vsHp = 1; }
        this._endNext += ENDLESS_GAP(this._endNext);
      }
      if (T >= this._endNext) this._endNext = T;                                          // 밀린 건 버림 (동시 방출 금지)
      if (T >= this._endCard && app._offerCards) { this._endCard += ENDLESS_CARD; this._offerSeeded(e.currentWave); }
      this._endT = T;
      e._vsGoldMul = ENDLESS_GOLD(T); // 몹이 강해지는 만큼 골드도
    },
    // 카드 후보를 '방 시드 + 카드 순번'으로 → 양쪽이 같은 난수 (올인·도플갱어가 있어도 순번은 안 밀림)
    _offerSeeded(wave) {
      const app = window.app; this._cardIdx = (this._cardIdx || 0) + 1;
      app._cardRng = _mapRng((((this.room && this.room.seed) || 1) ^ Math.imul(this._cardIdx, 2654435761)) >>> 0);
      app._offerCards(wave);
    },
    _send(kind, n, auto, reflected) {
      const e = window.app.engine;
      if (!reflected && ['small', 'elite', 'boss'].includes(kind) && e && e._cards && e._cards.vs_wind) n = Math.max(n + 1, Math.round(n * 1.2)); // 역풍
      if (reflected) kind = 'rf_' + kind;
      this.net.update(this.code, {}, { [`send.${this.me}.${kind}`]: n }).catch(() => {});
      if (this.stats && !reflected) this.stats.sent++;
      const k0 = kind.replace('rf_', ''), label = LABEL[k0];
      window.app.showWaveAnnounce(`${reflected ? '반사! ' : ''}상대에게 ${label}${ATK(k0) ? ` ${n}마리` : ''} 보냄`, '#ff9f43');
    },
    _useSelf(it) {
      const app = window.app, e = app.engine, w = Math.max(1, e.currentWave || 1);
      if (it.vs === 'shield') { this._shieldOn = true; app.showWaveAnnounce('방벽! 다음 견제를 절반으로 막아요', '#7fd0ff'); }
      else if (it.vs === 'reflect') { this._reflectOn = true; app.showWaveAnnounce('반사 준비! 다음 견제 절반을 되돌려요', '#c9a0ff'); }
      else if (it.vs === 'invest') { const g = Math.round(itemCost(it, w) * VS_MATCH.INVEST); this._invest.push({ at: (this._el || 0) + VS_MATCH.INVEST_SEC, g }); app.showWaveAnnounce(`투자! 2분 뒤 골드 +${g}`, '#ffd34d'); }
      try { window.GameAudio && GameAudio.sfx.play('skill'); } catch (_) {}
    },
    _incoming(kind, n, wasReflected) {
      const e = window.app.engine, app = window.app, atk = ATK(kind); let dur = 1;
      if (this.stats) this.stats.recv++;
      if (!wasReflected && this._reflectOn) {                                             // 반사 견제: 공격은 절반, 광폭화·안개는 통째로 되돌림
        this._reflectOn = false;
        if (!atk) { this._send(kind, 1, false, true); return; }
        const back = Math.ceil(n / 2); n -= back; this._send(kind, back, false, true); if (n <= 0) return;
      }
      if (!wasReflected && !this._mirrorUsed && e && e._cards && e._cards.vs_mirror && atk) { // 카드 '반사': 절반을 되돌림 (한 번)
        this._mirrorUsed = true; const back = Math.ceil(n / 2); n -= back; this._send(kind, back, false, true); if (n <= 0) return;
      }
      if (this._shieldOn) { this._shieldOn = false; if (atk) n = Math.max(1, Math.ceil(n / 2)); else dur = 0.5; app.showWaveAnnounce('방벽이 견제를 절반으로 막았어요', '#7fd0ff'); }
      if (this._comeback && atk) n = Math.max(1, Math.round(n * VS_MATCH.COMEBACK_RECV));   // 역전 바람: 받는 견제 -15%
      if (kind === 'haste') { this._haste(dur); return; }
      if (kind === 'fog') { this._fog(dur); return; }
      this._holdUntil = Math.max(this._holdUntil || 0, (this._el || 0) + VS_MATCH.TELEGRAPH * (this.speed || 1)); // 1초 예고 뒤 소환
      for (let i = 0; i < n; i++) this.pending.push(kind);
      app.showWaveAnnounce(`곧 도착: 상대의 ${LABEL[kind]} ${n}마리!`, '#ff5c7a');
      try { navigator.vibrate && navigator.vibrate(80); } catch (_) {}
    },
    // 안개: 내 타워 사거리 8초간 -20% (끝나면 _clock에서 되돌림)
    _fog(dur = 1) {
      const e = window.app && window.app.engine; if (!e) return;
      e.towers.forEach(t => { t._vsFog = 0.8; }); this._fogUntil = Math.max(this._fogUntil || 0, (this._el || 0) + 8 * dur);
      window.app.showWaveAnnounce('상대의 안개! 8초간 사거리 -20%', '#ff5c7a');
    },
    // 광폭화: 필드의 몬스터를 12초간 +40% (몹마다 한 번만 — 중첩 곱셈 금지, 끝나면 원래 속도로)
    _haste(dur = 1) {
      const e = window.app && window.app.engine; if (!e) return;
      const hit = e.enemies.filter(en => !en.dead && !en.reachedEnd && !en._vsHaste);
      hit.forEach(en => { en._vsHaste = 1.4; en.speed *= 1.4; });
      setTimeout(() => hit.forEach(en => { if (en._vsHaste) { en.speed /= en._vsHaste; en._vsHaste = 0; } }), 12000 * dur / (this.speed || 1));
      window.app.showWaveAnnounce(`상대의 광폭화! 몬스터 ${hit.length}마리가 빨라졌어요`, '#ff5c7a');
    },
    // 치유의 바람: 필드 몬스터 체력 가득 + 최대 체력 +15% (몹마다 한 번만 — 중첩 방지)
    _mend() {
      const e = window.app && window.app.engine; if (!e) return;
      const hit = e.enemies.filter(en => !en.dead && !en.reachedEnd);
      hit.forEach(en => { if (!en._vsMend) { en._vsMend = 1; en.maxHp = Math.round(en.maxHp * 1.15); } en.hp = en.maxHp; });
      e.triggerScreenShake && e.triggerScreenShake(5, 0.25);
      window.app.showWaveAnnounce(`상대의 치유의 바람! 몬스터 ${hit.length}마리가 회복했어요`, '#ff5c7a');
    },
    _spawnPending() {
      const e = window.app && window.app.engine; if (!e || !this.active || this.ended || !this.pending.length || !e.running || (this._el || 0) < (this._holdUntil || 0)) return;
      const kind = this.pending.shift(), w = Math.max(1, e.currentWave || 1);
      const plan = typeof waveTypePlan === 'function' ? waveTypePlan(w) : null, ids = plan ? plan.mainIds.concat(plan.secIds) : ['rattata'];
      e.activeSpawns++;
      if (kind === 'boss') e._spawnEnemy({ type: MINIBOSS_POOL[Math.floor(Math.random() * MINIBOSS_POOL.length)], bossTier: true, hpMul: 6 + w * 0.25, rewardMul: 2 });
      else e._spawnEnemy({ type: ids[Math.floor(Math.random() * ids.length)] });
      const en = e.enemies[e.enemies.length - 1]; if (!en) return;
      en._vsSent = true; en._bounty = false; if (kind === 'boss') en._megaDrop = true; // 받은 미니보스를 잡으면 메가스톤 기회
      const it = VS_ITEMS.find(x => x.vs === kind); en._vsBounty = Math.round(itemCost(it, w) * it.bounty / it.n * (this._endOn ? VS_MATCH.ENDLESS_BOUNTY : 1));
      const wall = e._cards && e._cards.vs_wall; // 방벽
      if (wall) { en.maxHp = Math.round(en.maxHp * (wall >= 2 ? 0.65 : 0.8)); en.hp = Math.min(en.hp, en.maxHp); }
      if (kind === 'elite' && en._elite !== 'gold') { const wasSilver = en._elite === 'silver', base = wasSilver ? en.maxHp / 1.5 : en.maxHp; en._elite = 'gold'; en.maxHp = Math.floor(base * 2.2); en.hp = en.maxHp; en.speed *= wasSilver ? 1.13 : 1.3; } // 받은 엘리트는 항상 황금
    },
    _tick() {
      if (!this.code) return;
      const e = window.app && window.app.engine, set = { [`${this.me}.hb`]: Date.now() };
      if (this.active && e && !this._done) set[`st.${this.me}`] = { w: e.currentWave || 0, k: this.kills, l: Math.max(0, e.lives || 0), f: e.enemies.length };
      this.net.update(this.code, set).catch(() => {});
      const o = this.room && this.room[this.opp];
      if (this.active && !this.ended && o && o.hb && Date.now() - o.hb > LOST_MS) {        // 상대 연결 끊김 → 승리
        this.net.update(this.code, { state: 'ended', winner: this.me }).catch(() => {});
        this._finish('win', '상대 연결이 끊겼어요');
      }
    },
    _renderPanel() {
      if (!this._panel || !this.room) return;
      const st = this.room.st || {}, o = st[this.opp] || {}, m = st[this.me] || {}, on = this.room[this.opp] || {};
      const e = window.app.engine;
      const me = { w: e ? e.currentWave : m.w, k: this.kills, l: e ? Math.max(0, e.lives) : m.l, f: e ? e.enemies.length : m.f };
      const row = (who, s, cls) => `<div class="vs-row ${cls}"><b>${who}</b><span>W${num(s.w)}</span><span>처치 ${num(s.k)}</span><span>❤ ${s.l == null ? '-' : num(s.l)}</span><span>필드 ${num(s.f)}</span></div>`;
      const w = me.w || 0, T = this._endT || 0, mmss = `${Math.floor(T / 60)}:${String(Math.floor(T % 60)).padStart(2, '0')}`;
      const awayMs = on.hb ? Date.now() - on.hb : 0, away = this.active && !this.ended && awayMs > AWAY_MS;
      const head = away ? `상대가 잠시 자리 비움 · ${Math.max(0, Math.ceil((LOST_MS - awayMs) / 1000))}초 뒤 내 승리` : (this._comeback ? '역전 바람 · ' : '') + (this._endOn ? `결전 ${mmss} · 몹 체력 ×${ENDLESS_HP(T).toFixed(1)}` : w >= FINAL_WAVE ? `마지막 웨이브 · 결전까지 ${this._nextIn ?? '-'}초` : `W${w}/${FINAL_WAVE} · 다음 ${this._nextIn ?? '-'}초 · 그 뒤 결전`);
      // B 시안(12-24): 글자 두 줄 대신 '대결 막대' — 양쪽 영웅 얼굴·처치 수를 마주 보게, 가운데 막대는 처치 비율(밀고 당기기)
      const mine = this.room[this.me] || {}, kk = num(me.k), ok = num(o.k), share = kk + ok > 0 ? Math.round(kk / (kk + ok) * 100) : 50;
      this._panel.innerHTML = `<div class="vs-head ${this._endOn ? 'sd' : ''} ${this._comeback ? 'cb' : ''} ${away ? 'aw' : ''}">${head}</div>`
        + `<div class="vs-duel"><span class="vd-side me">${heroImg(heroId(mine.hero))}<b>${kk}</b><small class="vd-f${me.f >= 120 ? ' hot' : ''}" title="필드 몬스터 (150마리면 패배)">${num(me.f)}<em>/150</em></small></span>`
        + `<span class="vd-bar" title="처치 비율"><i style="width:${share}%"></i></span>`
        + `<span class="vd-side opp"><small class="vd-f${o.f >= 120 ? ' hot' : ''}" title="상대 필드 몬스터">${num(o.f)}<em>/150</em></small><b>${ok}</b>${heroImg(heroId(on.hero))}</span></div>`
        + `<div class="vd-sub"><span class="me">나 · 웨이브 ${num(me.w)}</span><span class="opp">${esc(String(on.name || '상대').slice(0, 10))} · 웨이브 ${num(o.w)}</span></div>`
        + (this.pending.length ? `<div class="vs-inc">받는 중 ${this.pending.length}</div>` : '');
    },
    _finish(res, why) {
      if (this._resultShown) return;
      this.ended = true; this._resultShown = true;
      const app = window.app, e = app.engine;
      try { const B = window.GameAudio && GameAudio.bgm; if (B && (res === 'draw' || !B.sting(res))) B.stop(); } catch (_) {} // 12-29 승리·패배 짧은 곡 (무승부는 조용히)
      e && e.stop();
      const T = { win: ['승리!', '#ffd34d', '상대 필드가 먼저 가득 찼어요'], lose: ['패배', '#ff5c7a', '상대가 더 잘 버텼어요'], draw: ['무승부', '#9ecbff', '완전히 같은 기록이에요'] }[res];
      const ov = document.createElement('div'); ov.className = 'vs-overlay';
      ov.innerHTML = `<div class="vs-box"><div class="vs-title" style="color:${T[1]}">${T[0]}</div><small class="vs-sub">${esc(why || T[2])}</small>
        <div class="vs-sub">${Math.floor((this._el || 0) / 60)}분 ${String(Math.floor((this._el || 0) % 60)).padStart(2, '0')}초 버팀 · 처치 ${this.kills} · 보낸 견제 ${this.stats ? this.stats.sent : 0} · 받은 견제 ${this.stats ? this.stats.recv : 0}</div><button class="vs-btn primary" data-a="ok">나가기</button></div>`;
      document.body.appendChild(ov);
      ov.querySelector('[data-a="ok"]').onclick = () => { ov.remove(); this.leave(); app.backToMapSelect ? app.backToMapSelect() : location.reload(); };
      this._cleanup(false);
    },
    _cleanup(removeRoom) {
      clearInterval(this.timer); clearInterval(this.spawnTimer); this.timer = this.spawnTimer = null;
      this.unsub && this.unsub(); this.unsub = null;
      if (window.ShopItems) for (let i = window.ShopItems.length - 1; i >= 0; i--) if (window.ShopItems[i].vs) window.ShopItems.splice(i, 1);
      if (window.app) window.app._cardRng = null;
      this._panel && this._panel.remove(); this._panel = null; this._done = false; this._stoneAt = 0; this._endOn = false; this._endT = 0; this._cardAt = 0;
      document.getElementById('game-screen')?.classList.remove('vs-mode');
      document.getElementById('hud-field')?.setAttribute('title', '필드 몬스터 (200마리가 되면 패배)');
      { const tot = document.getElementById('wave-total'); if (tot && tot.parentElement) tot.parentElement.style.display = ''; } // 혼자 하기로 돌아가면 /24 표시 복구
      const tg = window.HeroDefs && HeroDefs.togepi && HeroDefs.togepi.attack;          // 대전 끝나면 혼자 하기 수치로 되돌림
      if (tg && this._tgDmg !== undefined) { tg.baseDamage = this._tgDmg; this._tgDmg = undefined; }
      const pk = window.HeroDefs && HeroDefs.pikachu && HeroDefs.pikachu.attack;
      if (pk && this._pkDmg !== undefined) { pk.baseDamage = this._pkDmg; this._pkDmg = undefined; }
      if (removeRoom && this.code && this.net) this.net.remove(this.code);
      this.active = false;
    },
    leave() {
      this._lobby && this._lobby.remove(); this._lobby = null;
      if (this.code && this.room && this.room.state === 'lobby' && this.me === 'p2') this.net.update(this.code, { p2: null }).catch(() => {});
      this._cleanup(this.me === 'p1' && (!this.room || this.room.state !== 'playing'));
      this.code = null; this.room = null; this._resultShown = false;
    },
  };

  // 영웅 선택 화면에 '2인 대전' 버튼
  document.addEventListener('DOMContentLoaded', () => {
    const start = document.getElementById('btn-endless-start'); if (!start) return;
    const b = document.createElement('button'); b.id = 'btn-versus'; b.textContent = '2인 대전';
    b.onclick = () => VS.openMenu();
    start.after(b);
  });
})();
