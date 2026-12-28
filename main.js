// ===== MAIN.JS - 화면 관리 + HUD + 절차적 웨이브 생성(엔드리스) + 타워/영웅/상점 통합 =====

const WAVES_PER_ZONE = 8; // v6 원정: 8웨이브씩 3지역(1~24), 24에서 왕 → 이후 무한 도전. (이전 v27: 30웨이브씩 3존 순환(1~90), 90에서 왕 조우 후엔 존 전환 없이 그 자리에서 무한 강화
const ZONE_MAPS = ['forest', 'cave', 'city']; // 1~30 태초마을 숲 / 31~60 라벤더 동굴(우주 성운 테마) / 61~90 홍련체육관 도시(화산)
const ZONE_LABELS = ['초원 지대', '우주 동굴', '화산 도시'];
const KING_WAVE = 24; // v6: 예전 90 → 원정 24 (밸런스는 engine.js paceWave로 환산)
// v27-4: 90웨이브부터는 존 전환 없이 마지막 존(화산 도시)에 고정 - "왕 조우 후 무한강화" 구조 (item 9)
function zoneIndexForWave(n) { return n >= KING_WAVE ? ZONE_MAPS.length - 1 : Math.floor((n - 1) / WAVES_PER_ZONE) % ZONE_MAPS.length; }
function zoneCycleForWave(n) { return n < KING_WAVE ? 0 : Math.floor((n - KING_WAVE) / 30); } // v6: 왕 뒤 무한 도전은 예전처럼 30웨이브마다 한 단계 // v27-39 버그수정: 90웨이브 이전에도 30웨이브마다 증가하고 있었음 - wave44에서 이미 물량이 248마리로 계산되던 진짜 원인 (요청4 - "한번에 너무 많이 나온다"는 반복 지적)

// 웨이브 진행도에 따라 열리는 적 티어 (기존 20웨이브 손수 작성 대신 공식으로 생성 - 튜닝 비용 최소화)
const ENEMY_TIERS = {
  t1: ['abo','rattata','jigglypuff','zubat','koffing'],
  t2: ['golbat','gastly','paras','magnemite','phantump'],
  t3: ['lapras','weezing','scyther','onix','haunter'],
  t4: ['gyarados','electrode','dragonite'],
};
const MINIBOSS_POOL = ['gyarados', 'dragonite'];
const BOSS_POOL = ['lugia', 'raikou', 'entei', 'hooh']; // v3.1: 스이쿤·라이코·앤테이·칠색조 (왕 루기아는 따로)

// v27-3: 보스 난이도 추가 상향 - 기본 배율을 더 키우고, 소환 시점 웨이브에 비례해서도 더 강해지게
// (10라운드째에도 5단계까지 다 잡히던 문제 - 고정배율만으론 후반에 상대적으로 계속 약해지므로 웨이브연동 필수)
const BOSS_TIERS = [
  { tier: 1, type: 'gyarados', label: '링곰',   hpMul: 1.4, rewardMul: 42,  minWave: 1  }, // v27-46: 잡기 어려워진 만큼 보상 추가 인상
  { tier: 2, type: 'dragonite', label: '마기라스',    hpMul: 2.0, rewardMul: 75, minWave: 4 }, // v6 minWave = 실제 웨이브 (예전 15/35/55/75 ÷ 3.75)
  { tier: 3, type: 'lugia',    label: '스이쿤',      hpMul: 2.8, rewardMul: 115, minWave: 10 },
  { tier: 4, type: 'hooh',     label: '칠색조',        hpMul: 3.8, rewardMul: 170, minWave: 15 },
  { tier: 5, type: 'mewtwo',   label: '루기아(각성)',  hpMul: 5.2, rewardMul: 250, minWave: 20 },
];
// v6: 웨이브당 소환 횟수를 예전과 같게(180초/100초 웨이브 ≒ 90초/52초 웨이브) 맞추고, 환산 웨이브 구간당 보상은 ×3.6으로 보전.
// (시뮬: 45초 쿨이면 보스가 못 잡히고 쌓여 12~14웨이브에서 끝났음 — 예전판은 70웨이브까지 36번 소환 34번 처치)
const BOSS_SUMMON_COOLDOWN = 90;
const BOSS_SUMMON_REWARD_MUL = 3.6; // v27-42: 60→180(3배) - 스킵 대비 정면승부 보상을 늘리기 위해 쿨다운도 늘림
// v27-46 버그수정: 이전엔 (티어배율)×(웨이브배율) 형태로 곱연산되어 있어서 지수적으로 폭주하고 있었음
// (예: 루기아가 웨이브35에 도달 가능한 시점에 이미 체력 90만+ 였음 - "루기아부터 거의 못 잡는다"는
// 지적의 원인). 곱연산 대신 통제된 덧셈식 공식으로 전면 재설계.
function bossWaveScaleMul(wave) { return 3 + Math.max(0, wave) * 0.15; }

// v27-4: 존별 적 타입 편향 (item17) - 존마다 특정 타입이 더 자주 나와서 전략적 예측/대응 여지를 줌
const ZONE_TYPE_BIAS = ['grass', 'psychic', 'fire']; // 숲=풀 위주 / 동굴=에스퍼 위주 / 도시=불 위주

// v3.14 웨이브 편성: 한 웨이브 = 주력 속성 1개(약 70%) + 보조 속성 1개(약 30%), 속성마다 최대 2종.
// 미리보기와 실제 스폰이 같은 시드(판마다 다름)로 같은 결과 → "다음: 불 70% · 물 30%"를 보고 타워·강화를 고르는 전략이 성립.
// 같은 주력이 연속으로 나오지 않게, 존 대표 속성은 더 자주.
const WAVE_MAIN_SHARE = 0.7;
function _wavePoolIds(n) {
  const progress = (((n - 1) % WAVES_PER_ZONE) + 1) / WAVES_PER_ZONE;
  let pool = [...ENEMY_TIERS.t1];
  if (progress > 0.15) pool = pool.concat(ENEMY_TIERS.t2);
  if (progress > 0.42) pool = pool.concat(ENEMY_TIERS.t3);
  if (progress > 0.68) pool = pool.concat(ENEMY_TIERS.t4);
  return pool.filter(id => typeof EnemyTypes !== 'undefined' && EnemyTypes[id]);
}
function waveTypePlan(n) {
  const seed = window.app?.engine?._runSeed || 1, cache = (window.__wavePlan = window.__wavePlan || {}), key = seed + ':' + n;
  if (cache[key]) return cache[key];
  const ids = _wavePoolIds(n), types = [...new Set(ids.map(id => EnemyTypes[id].type))];
  const rnd = _mapRng((seed * 31 + n * 7919) >>> 0), fav = ZONE_TYPE_BIAS[zoneIndexForWave(n)];
  const prev = n > 1 ? waveTypePlan(n - 1).main : null, emph = window.app?.engine?._runEmphasis || [];
  const wpick = (arr, wf) => { let t = arr.reduce((a, x) => a + wf(x), 0), r = rnd() * t; for (const x of arr) { r -= wf(x); if (r <= 0) return x; } return arr[arr.length - 1]; };
  const main = wpick(types, t => (t === fav ? 2 : 1) * (t === prev ? 0.2 : 1));
  const rest = types.filter(t => t !== main), sec = rest.length ? wpick(rest, t => t === fav ? 1.5 : 1) : main;
  const species = (t) => { const c = ids.filter(id => EnemyTypes[id].type === t), out = []; while (c.length && out.length < 2) { const id = wpick(c, x => emph.includes(EnemyTypes[x].special) ? 2.5 : 1); out.push(id); c.splice(c.indexOf(id), 1); } return out; };
  return (cache[key] = { main, sec, mainIds: species(main), secIds: species(sec) });
}
function previewWaveTypes(n) {
  if (typeof EnemyTypes === 'undefined') return [];
  const p = waveTypePlan(n);
  return p.main === p.sec ? [p.main] : [p.main, p.sec];
}

function generateWave(n) {
  const posInZone = ((n - 1) % WAVES_PER_ZONE) + 1; // 1~8, 존이 바뀌어도 난이도 곡선은 동일 패턴 반복
  const pw = paceWave(n); // v6 환산 웨이브 (마릿수·간격 공식은 예전 웨이브 기준)
  const cycle = zoneCycleForWave(n); // 90웨이브 넘어가서 같은 존이 다시 나올 때마다 +1씩 계속 강해짐
  const progress = posInZone / WAVES_PER_ZONE;
  let pool = [...ENEMY_TIERS.t1];
  if (progress > 0.15) pool = pool.concat(ENEMY_TIERS.t2);
  if (progress > 0.42) pool = pool.concat(ENEMY_TIERS.t3);
  if (progress > 0.68) pool = pool.concat(ENEMY_TIERS.t4);

  // v3.14: 존 편향·이번 판 강조 특성은 waveTypePlan(주력/보조 속성·종 선택)에 반영됨
  const plan = typeof EnemyTypes !== 'undefined' ? waveTypePlan(n) : null;

  // 웨이브가 진행될수록 더 많이, 더 빽빽하게 스폰 (계속 돌면서 잡는 느낌). cycle이 늘수록(90웨이브 이후 반복) 한번 더 강화
  let enemyCount = Math.max(8, Math.round((Math.min(140, Math.round(18 + pw * 1.0)) + cycle * 10) * PACE_COUNT)); // v6: 45초 웨이브라 예전 마릿수 × 0.5 // v28 (설계서 §2): 18+웨이브, 최대 140 (+90 이후 사이클당 10) // v27-39: 선형계수 4.6→1.3 대폭 하향 (요청4 - wave44에 이미 228마리로 계산되어 단일 웨이브가 필드상한을 넘어서던 근본 문제)
  if (window.app?.engine?._runTrait?.key === 'swarm') enemyCount = Math.round(enemyCount * 1.25);
  const baseInterval = Math.max(0.30, 0.85 - pw * 0.014); // v28: 최소 간격 0.30초
  const streams = 1 + Math.min(4, Math.floor(pw / 6));
  // v3.10: 40마리가 처음 20초에 몰려 들어와 필드 수가 계단식으로 튀던 문제 → 약 50초에 고르게 분산 (웨이브당 마릿수는 그대로)
  const spread = Math.max(baseInterval, 32 / Math.max(1, enemyCount)); // v6: 52초 웨이브 → 약 32초에 분산

  const arr = [];
  for (let s = 0; s < streams; s++) {
    let delay = s * (baseInterval * 2.2);
    const countThisStream = Math.round(enemyCount / streams);
    for (let i = 0; i < countThisStream; i++) {
      const grp = plan ? (Math.random() < WAVE_MAIN_SHARE ? plan.mainIds : plan.secIds) : pool;
      const type = grp.length ? grp[Math.floor(Math.random() * grp.length)] : pool[Math.floor(Math.random() * pool.length)];
      arr.push({ type, delay });
      delay += spread * streams * (0.75 + Math.random() * 0.5);
    }
  }
  arr.sort((a, b) => a.delay - b.delay);

  const lastDelay = arr.length ? arr[arr.length - 1].delay : 0;
  // v27-4: 90웨이브 = 왕(King) 조우, 이후엔 존전환 없이 무한강화만 계속 (item 9)
  if (n === KING_WAVE) {
    arr.splice(Math.ceil(arr.length * 0.3)); // v6: 왕 웨이브 = 왕 + 호위 30%만 (잡몹이 많으면 타워가 잡몹만 노려 왕이 몇 웨이브씩 살아남았음, 시뮬)
    arr.push({ type: 'mewtwo', delay: Math.min((arr.length ? arr[arr.length - 1].delay : 0) + 5, 12), isKing: true }); // v6: 왕은 웨이브 초반(최대 12초)에 등장 — 늦게 나와 다음 웨이브로 밀리던 문제
  } else if (n % WAVES_PER_ZONE === 0) { // v6: 지역 끝(8·16) = 체육관 보스
    // v27-32 버그수정: 존보스가 소환보스와 달리 별도 체력배율이 전혀 없어서 일반몹 수준(예: 갸라도스
    // 기본체력 489)으로 취급되고 있었음 - "초반 보스가 너무 빨리 죽는다"는 문제의 진짜 원인이었을 가능성 높음
    arr.push({ type: BOSS_POOL[Math.floor(Math.random() * BOSS_POOL.length)], delay: lastDelay + 4, bossTier: true, hpMul: 12 + pw * 0.4, rewardMul: 9, megaDrop: true }); // v6 보상 6→9 (중간보스 수가 줄어든 만큼) // v27-46: 보상 추가 인상
  } else if (n % 4 === 0) { // v6: 지역 중간(4·12·20) = 중간보스
    arr.push({ type: MINIBOSS_POOL[Math.floor(Math.random() * MINIBOSS_POOL.length)], delay: lastDelay + 4, bossTier: true, hpMul: 8 + pw * 0.3, rewardMul: 5.2, megaDrop: n >= 12 }); // v27-46: 보상 추가 인상
  }

  return arr;
}

function seq(type, count, interval, pathIdx = 0, startDelay = 0) {
  const arr = [];
  for (let i = 0; i < count; i++) arr.push({ type, delay: startDelay + i * interval, pathIdx });
  return arr;
}

// 순환 트랙 제한시간: 마지막 스폰 시각 + 처치 여유시간(난이도별 가감)
// 여유시간은 실제 트랙 한 바퀴 길이(화면 크기에 비례)를 기준으로 계산 — 큰 화면일수록 트랙이 길어지므로 시간도 늘어나야 함
function waveTimeLimit(wave, difficulty, engine) {
  // v27-10: 복잡한 랩타임 기반 계산 대신 100초 고정으로 단순화 (요청: 웨이브 시간이 너무 길었음)
  return WAVE_SECONDS; // v6: 100 → 45초 (원정 한 판 약 22분)
}

// ===== APP CONTROLLER =====
class App {
  constructor() {
    this.engine = null;
    this.currentMapId = null;
    this.spellMgr = new SpellManager();
    this.selectedHeroSkins = { pikachu: 'default', mew: 'default', togepi: 'default', charizard: 'default', blastoise: 'default', eevee: 'default' };
    this.placingHero = null;
    this._autoWaveTimer = null;
    this._inventory = [];

    // v4: 녹음 샘플 기반 사운드 (audio.js) - 이름은 예전과 같음: SFX.play(type), BGM.start(mapId)/stop()
    this.SFX = window.GameAudio.sfx;
    this.BGM = window.GameAudio.bgm;

    this.els = {
      mapSelect: document.getElementById('map-select-screen'),
      gameScreen: document.getElementById('game-screen'),
      canvas: document.getElementById('game-canvas'),
      livesVal: document.getElementById('lives-val'),
      goldVal: document.getElementById('gold-val'),
      waveVal: document.getElementById('wave-val'),
      waveTotal: document.getElementById('wave-total'),
      btnWave: document.getElementById('btn-wave'),
      btnBack: document.getElementById('btn-back'),
      btnRecenter: document.getElementById('btn-recenter'),
      btnMenu: document.getElementById('btn-menu'),
      towerBar: document.getElementById('tower-bar'),
    };

    this.bindMapSelect();
    this.difficulty = 'normal';
    this.starterHero = 'pikachu';
    this.bindDifficultySelect();
    this.bindStarterHeroSelect();
    this.bindButtons();
    this.bindHotkeys();
    this.bindSpeedButtons();
    this.buildTowerBar();
    this.bindTitleScreen();
  }

  bindTitleScreen() {
    const startBtn = document.getElementById('btn-start');
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        document.getElementById('title-screen').classList.remove('active');
        document.getElementById('map-select-screen').classList.add('active');
        this._refreshBestWaveLabel();
      });
    }
    const backBtn = document.getElementById('btn-title-back');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        document.getElementById('map-select-screen').classList.remove('active');
        document.getElementById('title-screen').classList.add('active');
        initTitleCanvas();
      });
    }
  }

  // v27-17: 왕 처치 기록 갤러리 (요청4)
  _recordKingKill() {
    try {
      const list = JSON.parse(localStorage.getItem('pokemontd_king_records') || '[]');
      const mvpDmg = this.engine._towerDamageStats || {};
      let mvpId = null, best = 0;
      for (const id in mvpDmg) { if (mvpDmg[id] > best) { best = mvpDmg[id]; mvpId = id; } }
      const mvpName = mvpId && window.GachaTowerDefs?.[mvpId]?.name;
      list.unshift({ wave: this.engine.currentWave, score: this.engine.score || 0, mvp: mvpName || '-', date: new Date().toLocaleDateString('ko-KR') });
      localStorage.setItem('pokemontd_king_records', JSON.stringify(list.slice(0, 20)));
    } catch (e) {}
  }

  async _showGlobalRanking() {
    const overlay = document.createElement('div');
    overlay.className = 'skin-picker';
    overlay.innerHTML = `
      <div class="skin-picker-title" id="rank-title" style="cursor:default;user-select:none;">전체 랭킹</div>
      <div style="display:flex;gap:6px;margin-bottom:6px;">
        <button id="rank-clear-btn" style="display:none;font-size:10px;padding:4px 8px;border-radius:6px;border:1px solid rgba(255,80,80,0.4);background:transparent;color:#ff5c7a;cursor:pointer;">전체 초기화</button>
      </div>
      <div id="rank-list-body" style="color:#888;padding:20px;">불러오는 중...</div>`;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'skin-picker-close';
    closeBtn.textContent = '닫기';
    closeBtn.addEventListener('click', () => overlay.remove());
    overlay.appendChild(closeBtn);
    document.body.appendChild(overlay);

    let isAdmin = false; // 화면 표시용. 실제 삭제 권한은 Firestore 규칙(firestore.rules)이 판정
    const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    closeBtn.addEventListener('click', () => { if (isAdmin) window.Leaderboard.adminSignOut(); });

    const renderRows = async () => {
      const body = overlay.querySelector('#rank-list-body');
      if (!body) return;
      const rows = await window.Leaderboard.fetchTop(20);
      if (!overlay.isConnected) return;
      if (!rows.length) { body.textContent = '아직 등록된 기록이 없습니다.'; return; }
      body.style.cssText = 'max-width:380px;max-height:50vh;overflow-y:auto;color:#ddd;font-size:12px;';
      body.innerHTML = rows.map((r, i) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:rgba(255,255,255,0.05);border-radius:8px;margin-bottom:6px;">
          <span>#${i+1} ${esc(r.name)}</span>
          <span style="color:#ffc24b">${fmtNum(r.score||0)}</span>
          <span style="color:#5b9dff">Wave ${esc(r.wave)}</span>
          ${isAdmin ? `<button data-rank-del="${esc(r.id)}" style="font-size:10px;padding:2px 6px;border-radius:5px;border:none;background:#ff5c7a;color:#fff;cursor:pointer;">삭제</button>` : ''}
        </div>`).join('');
      if (isAdmin) {
        body.querySelectorAll('[data-rank-del]').forEach(btn => {
          btn.addEventListener('click', async () => {
            btn.textContent = '...';
            const res = await window.Leaderboard.deleteEntry(btn.dataset.rankDel);
            if (!res.ok) alert('삭제하지 못했습니다.');
            renderRows();
          });
        });
      }
    };

    const rankTitle = overlay.querySelector('#rank-title');
    const clearBtn = overlay.querySelector('#rank-clear-btn');
    // v27-49: 눈에 띄는 관리자 버튼 대신, 제목을 5번 빠르게 연속 탭하면 진입 (요청5 - 잘 안 보이는 곳에)
    let tapCount = 0, tapTimer = null;
    rankTitle.addEventListener('click', async () => {
      if (isAdmin) return;
      tapCount++;
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => { tapCount = 0; }, 1500);
      if (tapCount < 5) return;
      tapCount = 0;
      const res = await window.Leaderboard.adminSignIn();
      if (res.ok) {
        if (!overlay.isConnected) return window.Leaderboard.adminSignOut();
        isAdmin = true;
        clearBtn.style.display = 'inline-block';
        renderRows();
      } else if (res.reason === 'not-admin') {
        alert(`관리자 계정이 아닙니다.\n이 계정의 UID: ${res.uid}`);
      } else if (res.reason !== 'cancelled') {
        alert('관리자 로그인에 실패했습니다.');
      }
    });
    clearBtn.addEventListener('click', async () => {
      if (!confirm('전체 랭킹을 정말 초기화하시겠습니까? 되돌릴 수 없습니다.')) return;
      clearBtn.textContent = '초기화 중...';
      const res = await window.Leaderboard.clearAll();
      clearBtn.textContent = '전체 초기화';
      renderRows();
      alert(res.ok ? `${res.count}개 기록이 삭제되었습니다.` : '초기화하지 못했습니다.');
    });

    if (!window.Leaderboard || !window.Leaderboard.isEnabled()) {
      overlay.querySelector('#rank-list-body').innerHTML =
        '<div style="text-align:center;color:#888;max-width:280px;">랭킹 서버가 아직 설정되지 않았습니다.<br>(firebase-config.js 설정 필요)</div>';
      return;
    }
    await renderRows();
  }

  _showKingHallOfFame() {
    let records = [];
    try { records = JSON.parse(localStorage.getItem('pokemontd_king_records') || '[]'); } catch (e) {}
    const overlay = document.createElement('div');
    overlay.className = 'skin-picker';
    overlay.innerHTML = `
      <div class="skin-picker-title">왕 처치 명예의 전당</div>
      <div style="max-width:380px;max-height:50vh;overflow-y:auto;color:#ddd;font-size:12px;">
        ${records.length === 0 ? '<div style="text-align:center;color:#888;padding:20px">아직 왕을 처치한 기록이 없습니다</div>' :
          records.map((r, i) => `
            <div style="display:flex;justify-content:space-between;padding:8px 12px;background:rgba(255,255,255,0.05);border-radius:8px;margin-bottom:6px;">
              <span>#${i+1} · Wave ${r.wave}</span>
              <span style="color:#ffc24b">${fmtNum(r.score)}</span>
              <span style="color:#5b9dff">${r.mvp}</span>
              <span style="color:#888">${r.date}</span>
            </div>`).join('')}
      </div>
    `;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'skin-picker-close';
    closeBtn.textContent = '닫기';
    closeBtn.addEventListener('click', () => overlay.remove());
    overlay.appendChild(closeBtn);
    document.body.appendChild(overlay);
  }

  // v27-17: 영웅 궁극기 발동시 화면 테두리 플래시 (요청5)
  _flashScreenEdge() {
    let el = document.getElementById('skill-flash');
    if (!el) {
      el = document.createElement('div');
      el.id = 'skill-flash';
      document.getElementById('game-screen').appendChild(el);
    }
    el.classList.remove('flash-active');
    void el.offsetWidth; // 리플로우 강제 (애니메이션 재시작용)
    el.classList.add('flash-active');
  }

  // v27-18: 이번 판 한정 랜덤 시드특성 (요청G) - 영구 강화 아님, 이번 판에만 적용되는 색다른 조건
  _applyRunSeedTrait() {
    const traits = [
      { key:'goldBoom',   name:'골드 풍년',   desc:'이번 판 모든 골드 획득 +20%' },
      { key:'swarm',      name:'몬스터 창궐', desc:'몹 물량 +25%, 대신 체력 -12%' },
      { key:'eliteEra',   name:'정예의 시대', desc:'엘리트 몬스터 등장 확률 2배' },
      { key:'headStart',  name:'빠른 출발',   desc:'시작 골드 +200' },
      { key:'luckyStart', name:'행운의 시작', desc:'행운의 동전 1개 지급 (랜덤 합성 2택)' },
    ];
    const trait = traits[Math.floor((this._vsRng ? this._vsRng() : Math.random()) * traits.length)]; // 대전: 방 시드로 둘이 같게
    this.engine._runTrait = trait;
    if (trait.key === 'headStart') this.engine.addGold(200);
    if (trait.key === 'luckyStart') this.engine._luckyCoins = (this.engine._luckyCoins || 0) + 1;
    this._runTraitInfo = trait;
    const badge = document.getElementById('hud-trait');
    if (badge) { badge.title = `${trait.name} — ${trait.desc}`; }
    setTimeout(() => this.showWaveAnnounce(`${trait.name} — ${trait.desc}`, '#5b9dff'), 600);
  }

  bindMapSelect() {
    const startBtn = document.getElementById('btn-endless-start');
    if (startBtn) startBtn.addEventListener('click', () => this.startGame());
    const skinBtn = document.getElementById('btn-title-skin');
    if (skinBtn) skinBtn.addEventListener('click', () => this.openSkinPicker(this.starterHero || 'pikachu'));
    const howtoBtn = document.getElementById('btn-howto');
    if (howtoBtn) howtoBtn.addEventListener('click', () => this._showHowToPlay());
    const hofBtn = document.getElementById('btn-hof');
    if (hofBtn) hofBtn.addEventListener('click', () => this._showKingHallOfFame());
    const rankBtn = document.getElementById('btn-globalrank');
    if (rankBtn) rankBtn.addEventListener('click', () => this._showGlobalRanking());
  }

  // v27-7: 신규 유저 온보딩 - 간단한 게임방법 요약 (요청3)
  _showHowToPlay() {
    // v3.6: 긴 글 한 장 → 탭 4개 (항목마다 아이콘 + 짧은 설명)
    const TABS = [
      ['기본', [
        ['target', '목표', '필드에 몬스터가 <b>200마리</b> 쌓이면 끝나요. 웨이브는 끝이 없어요 — 최대한 오래 버티세요.'],
        ['capsule', '뽑기', '하단 캡슐 버튼. 빈 자리를 먼저 누르고 뽑으면 바로 배치, 아니면 보관함으로. <b>일반</b> 1성 · <b>프리미엄</b> 1~3성 · <b>도박</b> 2~5성 · <b>10연</b>. 도박에서만 아주 드물게 나오는 <b>히든 포켓몬</b>이 있다는 소문이…'],
        ['flask', '합성', '같은 등급 아무거나 3마리 → 다음 등급 랜덤. 같은 포켓몬 3마리 → 진화 확정. <b>한 번에 전부</b>는 보관함의 그 등급을 모두 합성해요(배치된 타워는 그대로).'],
        ['psychic', '유니크', '뮤 = 서로 다른 레전드 3마리. 뮤츠 = 뮤 + 레전드 2마리 + 2000골드. 합성 연구소 위쪽 레시피에서 만들어요.'],
      ]],
      ['성장', [
        ['upgrade', '강화 · 상점', '하단 화살표 버튼. 타입 강화는 그 타입 타워 전부(등급별 고정 데미지 + 6%). 상점은 몬스터볼 같은 긴급 아이템. 열어둔 채로 플레이할 수 있어요.'],
        ['coin', '골드', '처치 골드 + 웨이브 클리어 보너스 + <b>이자</b>(10골드당 1, 최대 30). 모아두면 이자가 붙어요.'],
        ['card', '강화 카드', '3웨이브마다 3장 중 1장(노말·레어·에픽·레전드·신화). 고른 계열이 더 잘 나오고, 같은 카드는 레벨업, 두 계열을 모으면 조합 카드. 카드 1장마다 몬스터 체력 +4%. 상단 카드 아이콘으로 목록 확인.'],
        ['disc', '기술머신', '에픽·레전드 타워를 누르면 1500골드에 특성 1개를 배워요(타워당 1번).'],
      ]],
      ['영웅', [
        ['medal', '영웅', '맵에 놓고 길 근처로 옮겨요(하단 맨 왼쪽 버튼). 레벨이 오르면 스킬 포인트로 스킬트리를 찍어요.'],
        ['upgrade', '진화', 'Lv10(웨이브 8쯤)에 진화해요. 피카츄→라이츄, 토게피→토게틱, 이브이는 부스터(보스 딜)·쥬피썬더(연쇄)·샤미드(팀 서포터) 중 선택.'],
        ['sparkle', '최종 각성', '진화 후 웨이브 14부터 전용 아이템이 떨어지고, 16까지 못 얻으면 확정. 메가스톤 2개로 바꿀 수도 있어요. 피카츄=거다이맥스 스킬, 토게틱=토게키스, 이브이 계열=갈래 특기 강화.'],
      ]],
      ['보스·메가', [
        ['monster', '보스', '왼쪽 아래 <b>보스</b> 버튼으로 직접 소환하면 큰 보상. 한 판은 3지역 × 8웨이브 원정이에요. 4웨이브마다 중간보스, 8웨이브마다 체육관 보스, 24웨이브엔 왕 루기아가 나오고 이기면 무한 도전으로 이어져요.'],
        ['gem', '각성 · 메가진화', '에픽·레전드·히든은 <b>먹이기</b>로 ★이 올라요(★당 +35%, 히든은 +80%, 최대 ★5). 먹이는 같은 종 (일반 에픽만 같은 타입 에픽도 가능). 메가 원본(리자몽·거북왕 등 12종)은 <b>★5 + 메가스톤</b>이면 메가진화(★1부터 시작). 메가는 <b>★5로 키운 원본</b>을 먹여야 ★이 올라요. 메가스톤은 20웨이브마다 나오는 보스에서 확률 드롭. 가능한 타워는 골드 링, 먹이기 가능하면 초록 점선 링.'],
        ['prism', '이번 판 편성', '시작 때 많이 나오는 몬스터 특성과 추천 메가를 알려줘요. 유니크·메가는 같은 종 1마리만. 서로 다른 타입 4·5·6종이면 전체 공격력 +10·20·30%.'],
      ]],
    ];
    const overlay = document.createElement('div');
    overlay.className = 'skin-picker howto';
    const body = i => TABS[i][1].map(([ic, t, d]) => `<div class="ht-item"><span class="ht-ic">${ICON(ic, 22)}</span><div><b>${t}</b><p>${d}</p></div></div>`).join('');
    overlay.innerHTML = `<div class="skin-picker-title">게임 방법</div>
      <div class="ht-tabs">${TABS.map((t, i) => `<button data-i="${i}" class="${i ? '' : 'on'}">${t[0]}</button>`).join('')}</div>
      <div class="ht-body">${body(0)}</div>`;
    overlay.querySelectorAll('.ht-tabs button').forEach(btn => btn.onclick = () => {
      overlay.querySelectorAll('.ht-tabs button').forEach(x => x.classList.toggle('on', x === btn));
      const bd = overlay.querySelector('.ht-body'); bd.innerHTML = body(+btn.dataset.i); bd.scrollTop = 0;
    });
    const closeBtn = document.createElement('button');
    closeBtn.className = 'skin-picker-close';
    closeBtn.textContent = '확인';
    closeBtn.addEventListener('click', () => overlay.remove());
    overlay.appendChild(closeBtn);
    document.body.appendChild(overlay);
  }

  // v27-4: 타이틀 진입/게임오버 후 복귀할 때마다 최고 기록 갱신
  // (기존 window.storage는 Claude 아티팩트 전용 API라 실제 배포본에서 동작 안 했음 - localStorage로 교체)
  _refreshBestWaveLabel() {
    const label = document.getElementById('best-wave-label');
    if (!label) return;
    try {
      const val = parseInt(localStorage.getItem('pokemontd_best_wave') || '0', 10);
      label.innerHTML = `${ICON('trophy', 15)} 최고 기록 <b>${val || 0}</b> 웨이브`;
      // v3.6 첫 화면: 최근 판 요약 카드
      const lr = JSON.parse(localStorage.getItem('pokemontd_lastrun') || 'null'), box = document.getElementById('last-run');
      if (lr && box) {
        const mvp = lr.mvp && window.GachaTowerDefs?.[lr.mvp];
        box.hidden = false;
        box.innerHTML = `<small>최근 판</small><div class="lr-row"><span><b>${lr.wave}</b>웨이브</span><span><b>${fmtNum(lr.score)}</b>점</span><span><b>${lr.cards}</b>카드</span>${mvp ? `<span class="lr-mvp">${PKM(mvp, 26)}<i>MVP</i> ${mvp.name}</span>` : ''}</div>`;
      }
    } catch (e) { label.textContent = '최고 기록 -'; }
  }

  _recordBestWave() {
    const reached = this.engine ? this.engine.currentWave : 0;
    try {
      const prevBest = parseInt(localStorage.getItem('pokemontd_best_wave') || '0', 10);
      const best = Math.max(prevBest, reached);
      if (best !== prevBest) localStorage.setItem('pokemontd_best_wave', String(best));
      // v27-4: 최고 점수도 같이 기록 (item19)
      const score = this.engine ? (this.engine.score || 0) : 0;
      const prevBestScore = parseInt(localStorage.getItem('pokemontd_best_score') || '0', 10);
      if (score > prevBestScore) localStorage.setItem('pokemontd_best_score', String(score));
      return best;
    } catch (e) { return reached; }
  }

  // v27: 필드 누적 몬스터 경고 배너 (70/80/90 색상 단계, 100에서 게임오버)
  _showFieldWarning(count, level) {
    let el = document.getElementById('field-warning-banner');
    if (!el) {
      el = document.createElement('div');
      el.id = 'field-warning-banner';
      el.style.cssText = 'position:absolute;top:calc(var(--hud-h) + 62px);left:50%;transform:translateX(-50%);z-index:150;padding:7px 14px;border-radius:10px;font-weight:800;font-size:13px;pointer-events:none;transition:opacity 0.3s;white-space:nowrap;';
      document.getElementById('game-screen').appendChild(el);
    }
    const colors = { 140: ['#3a2f00','#ffc24b'], 160: ['#3a1f00','#ff9800'], 180: ['#3a0000','#ff3b3b'] };
    const [bg, fg] = colors[level] || colors[140];
    el.style.background = bg; el.style.color = fg; el.style.border = `1px solid ${fg}`;
    const tw = this.engine?.towers.length || 0; // v3.10: 타워가 적으면 원인도 같이 알려줌
    el.textContent = `필드 몬스터 ${count}/${this.engine.fieldGameOverAt}` + (tw < 8 ? ` · 배치된 타워 ${tw}개뿐이에요` : ` · ${this.engine.fieldGameOverAt}이 되면 게임 오버`);
    el.style.opacity = '1';
    clearTimeout(this._fieldWarnHideTimer);
    this._fieldWarnHideTimer = setTimeout(() => { if (el) el.style.opacity = '0'; }, 4000);
  }

  bindDifficultySelect() {
    document.querySelectorAll('.diff-btn[data-diff]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.difficulty = btn.dataset.diff;
        document.querySelectorAll('.diff-btn[data-diff]').forEach(b => b.classList.toggle('active', b === btn));
      });
    });
  }

  bindStarterHeroSelect() {
    document.querySelectorAll('#starter-hero-select .diff-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.starterHero = btn.dataset.hero;
        document.querySelectorAll('#starter-hero-select .diff-btn').forEach(b => b.classList.toggle('active', b === btn));
        // v27-50: 이상해씨/파이리/꼬부기 선택처럼 영웅도 특징을 간략히 보여줌 (요청3)
        const descEl = document.getElementById('starter-hero-desc');
        if (descEl) descEl.textContent = btn.title;
      });
    });
  }

  // ===== PC 단축키 =====
  // 슬롯을 마우스로 선택한 뒤 숫자키로 즉시 뽑기, X로 즉시 판매, 스페이스로 웨이브 시작, QWER로 영웅 스킬
  bindHotkeys() {
    window.addEventListener('keydown', (e) => {
      if (!this.engine || !this.els.gameScreen.classList.contains('active')) return;
      // 입력창/오버레이가 떠 있으면 무시
      if (document.querySelector('.shop-overlay, .skilltree-overlay, .tenpull-overlay, .mission-overlay, .end-overlay')) return;
      const k = e.key.toLowerCase();
      if (k === 'u') { e.preventDefault(); this.toggleUpgradeSheet(); return; } // v28 세션E: 강화 시트

      // 1~4: 선택된 슬롯에 즉시 뽑기
      if (['1','2','3','4'].includes(k)) {
        const map = { '1':'normal', '2':'premium', '3':'gamble', '4':'ten' };
        e.preventDefault();
        this.doPull(map[k]);
        return;
      }
      // X / Delete / Backspace: 선택된 타워 즉시 판매
      if (k === 'x' || k === 'delete' || k === 'backspace') {
        if (this.engine.selectedTower && this.engine.selectedSlotIdx !== null) {
          e.preventDefault();
          this.engine.sellTower(this.engine.selectedSlotIdx);
          this.engine.selectedTower = null; this.engine.selectedSlotIdx = null;
          document.querySelector('.tower-info-panel')?.remove();
        }
        return;
      }
      // 스페이스: 웨이브 시작 (idle일 때만)
      if (k === ' ') {
        if (this.engine.state === 'idle') { e.preventDefault(); this.sendWave(); }
        return;
      }
      // QWER: 배치된 영웅 순서대로 스킬1/스킬2
      const skillKeyMap = { q:[0,0], w:[0,1], e:[1,0], r:[1,1] };
      if (skillKeyMap[k]) {
        const [heroIdx, skillIdx] = skillKeyMap[k];
        const hero = this.engine.heroes[heroIdx];
        if (hero) {
          e.preventDefault();
          if (hero.cast(skillIdx, this.engine)) {
            const skill = hero.def.skills[skillIdx];
            this.showWaveAnnounce(`${skill.name}!`, '#ffc24b');
            this._flashScreenEdge(); // v27-17: 궁극기 발동 화면 테두리 플래시 (요청5)
          }
        }
        return;
      }
      // C: 선택된 타워 합치기 진화 (패널에 합치기 버튼이 떠 있을 때)
      if (k === 'c') {
        const mergeBtn = document.querySelector('[data-action="merge"]');
        if (mergeBtn && !mergeBtn.disabled) { e.preventDefault(); mergeBtn.click(); }
        return;
      }
      // H: 배치된 영웅 이동모드 토글 (여러 영웅이 있으면 순서대로 순환)
      if (k === 'h') {
        const placed = this.engine.heroes;
        if (!placed.length) return;
        this._heroMoveCycleIdx = ((this._heroMoveCycleIdx ?? -1) + 1) % placed.length;
        const heroId = placed[this._heroMoveCycleIdx].id;
        const btn = document.querySelector(`.hero-btn[data-hero-key="${heroId}"]`);
        if (btn) { e.preventDefault(); this.selectHeroToPlace(heroId, btn); }
        return;
      }
    });
  }

  bindButtons() {
    this.els.btnWave.addEventListener('click', () => {
      if (this.engine && this.engine.state === 'wave') this._skipWave();
      else this.sendWave();
    });
    this.els.btnBack.addEventListener('click', () => {
      // v27-20: 뒤로가기 확인 팝업 (요청4) - 실수로 진행중인 판이 꺼지는 것 방지
      if (this.engine && (this.engine.state === 'wave' || this.engine.state === 'idle' || this.engine.state === 'paused')) {
        if (confirm('타이틀로 돌아가시겠습니까? 진행 중인 게임은 저장되지 않습니다.')) this.backToMapSelect();
      } else {
        this.backToMapSelect();
      }
    });
    this.els.btnMenu.addEventListener('click', () => this.togglePause());
    if (this.els.btnRecenter) this.els.btnRecenter.addEventListener('click', () => {
      // v27-47: 카메라를 월드 중앙(대략 첫번째 영웅 위치가 있으면 그쪽)으로 되돌림 (요청A)
      if (!this.engine) return;
      const hero = this.engine.heroes[0];
      this.engine.camera.x = hero ? hero.x : this.engine.worldWidth / 2;
      this.engine.camera.y = hero ? hero.y : this.engine.worldHeight / 2;
      this.engine.camera.zoom = Math.max(this.engine.minZoom, Math.min(this.engine.maxZoom,
        Math.min(this.engine.width / this.engine.worldWidth, this.engine.height / this.engine.worldHeight) * 1.15));
      this.engine.clampCamera();
    });
    const btnMission = document.getElementById('btn-mission');
    if (btnMission) btnMission.addEventListener('click', () => this.openMissionBoard());
    const btnSynergy = document.getElementById('btn-synergy');
    if (btnSynergy) btnSynergy.addEventListener('click', () => this.openSynergyChart());
    const btnPower = document.getElementById('btn-power');
    if (btnPower) btnPower.addEventListener('click', () => this.openPowerSummary());
  }

  bindSpeedButtons() {
    document.querySelectorAll('.speed-btn').forEach(b0 => {
      b0.addEventListener('click', () => {
        if (!this.engine) return;
        let btn = b0;
        // 좁은 화면은 현재 배속 버튼 하나만 보임 → 누르면 1→2→3 순환
        if (btn.classList.contains('active') && matchMedia('(max-width:560px)').matches) {
          const all = [...document.querySelectorAll('.speed-btn')];
          btn = all[(all.indexOf(btn) + 1) % all.length];
        }
        const speed = parseFloat(btn.dataset.speed);
        this.engine.speedMul = speed;
        document.querySelectorAll('.speed-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
    // v27-63: 카메라 원위치 버튼 (요청 - 화면이 확대/이동된 채 못 돌아오는 문제의 복구 수단)
    const camBtn = document.getElementById('btn-cam-reset');
    if (camBtn) camBtn.addEventListener('click', () => {
      if (this.engine) { this.engine.resetCamera(); this.showWaveAnnounce('화면 원위치', '#5b9dff'); }
    });
  }

  _updateWaveHUD() {
    const e = this.engine;
    const remaining = e.enemies.length + e.spawnQueue.length;
    const waveEl = document.getElementById('wave-val');
    if (waveEl) {
      const secs = Math.floor(this._waveTimer);
      const rem = remaining > 0 ? ` (${remaining}마리)` : '';
      document.getElementById('hud-wave').title = `${secs}초 경과${rem}`;
    }
    // 웨이브 버튼에 남은 적 수 표시
    const btn = this.els.btnWave;
    if (btn && btn.disabled) {
      btn.textContent = remaining > 0 ? `⏳ 남은 적 ${remaining}마리` : '⏳ 마무리 중...';
    }
  }


  refreshPullButtons() {
    if (!this._towerBarScroll) return;
    const gold = this.engine ? this.engine.gold : 999;
    document.querySelectorAll('#tower-bar .gacha-btn, .pull-sheet .gacha-btn').forEach(btn => { // v6: 소환 시트(화면에 붙음) 버튼 포함
      const key = btn.dataset.pullKey;
      const cost = window.pullCost ? pullCost(key) : (key === 'ten' ? window.PULL_COSTS.ten : window.PULL_COSTS[key]);
      btn.disabled = gold < cost;
      const ce = btn.querySelector('.tower-btn-cost'); // 토게피 '즉시 투자'로 값이 바뀔 수 있음
      if (ce && ce.dataset.c !== String(cost)) { ce.dataset.c = cost; ce.innerHTML = `${ICON('coin', 11)}${cost}`; }
    });
  }

  doPull(pullKey, btnEl) {
    if (!this.engine) return;
    const slotIdx = this.engine.selectedSlotIdx;
    // v27-44: 슬롯을 선택 안 했어도 뽑을 수 있게 허용 - 결과는 보관함으로 감 (요청2 - 먼저 뽑고 나중에 배치)
    // 단, "점유된 슬롯을 선택한 채로" 뽑으려는 건 실수일 가능성이 높아서 계속 막음.
    // v28: 빈 슬롯을 선택한 상태면 바로 배치, 아니면(미선택/점유 슬롯) 보관함으로 - 막지 않음
    const noSlotSelected = slotIdx === null || !!this.engine.towerSlots[slotIdx]?.occupied;

    let cost = window.pullCost ? pullCost(pullKey) : (pullKey === 'ten' ? window.PULL_COSTS.ten : window.PULL_COSTS[pullKey]); // 즉시 투자
    if (pullKey === 'gamble' && this.engine._cardMods?.jackpot) cost = Math.round(cost * 0.7); // v3.5 카드 '잭팟'
    if (!this.engine.spendGold(cost)) {
      this.showWaveAnnounce('골드가 부족합니다', '#ff5c7a');
      this._pullLog && this._pullLog(null, '골드가 부족해요');
      return;
    }

    if (pullKey === 'ten') {
      const results = [];
      for (let i = 0; i < 10; i++) {
        // index 4, 8번째는 프리미엄급 보장 (기존엔 gamble 테이블 써서 전설이 이중으로 자주 나왔음)
        const key = 'ten_base'; // v27-9: 보장슬롯(구 premium) 제거 - 그냥 10개 다 일반뽑기와 동일 확률 (요청5)
        results.push(window.rollTower(key));
      }
      this._showTenPullResult(results, slotIdx);
      this._pullLog && this._pullLog(results, '10연 · 보관함·자동 배치');
      if (this.missionTracker) {
        this.missionTracker.stats.tenPullCount++;
        // v27-5 fix: 10연뽑 결과가 등급별 카운트/보유목록에 전혀 반영이 안 되고 있었음
        for (const r of results) {
          if (r.grade === 'rare' || r.grade === 'epic' || r.grade === 'legend' || r.grade === 'unique')
            this.missionTracker.stats.totalRareCount++;
          if (r.grade === 'epic' || r.grade === 'legend' || r.grade === 'unique')
            this.missionTracker.stats.totalEpicCount++;
          if (r.grade === 'legend' || r.grade === 'unique')
            this.missionTracker.stats.totalLegendCount++;
          if (r.grade === 'unique')
            this.missionTracker.stats.totalUniqueCount++;
          this.missionTracker.stats.collectedIds.add(r.id);
        }
        this.missionTracker.check();
      }
      return;
    }

    // 단일 뽑기
    let towerDef = window.rollTower(pullKey);
    if (pullKey === 'gamble') { // v3.9 히든 3종: 도박에서만 합계 1.2% (갸라도스 0.5 · 리자몽 0.4 · 망나뇽 0.3)
      const roll = GachaRng.rand(), hid = roll < 0.003 ? 'shiny_dragonite' : roll < 0.007 ? 'shiny_charizard' : roll < 0.012 ? 'shiny_gyarados' : null;
      if (hid && window.GachaTowerDefs[hid]) {
        towerDef = { ...window.GachaTowerDefs[hid], _starLevel: 1 };
        this.engine.triggerScreenShake && this.engine.triggerScreenShake(12, 0.6);
        setTimeout(() => this.showWaveAnnounce(`히든 포켓몬! ${towerDef.name}`, '#ff4d5e'), 900);
      }
    }
    const autoSlot = noSlotSelected && this._autoPlaceOn && this._autoPlaceOn() && !(towerDef.grade === 'unique' && this.engine.towers.some(t => t._gachaId === towerDef.id)) ? this._bestEmptySlot(towerDef) : -1;
    if (autoSlot >= 0) {
      // v8 자동 배치: 자리를 안 골랐어도 빈 자리 중 길을 가장 많이 덮는 곳에 바로 둠 (이미 둔 타워는 안 옮김)
      this._placePulledTower(towerDef, autoSlot); const at = this.engine.towerSlots[autoSlot].tower; if (at) at._autoPlaced = true;
    } else if (noSlotSelected) {
      // v27-44: 슬롯 없이 뽑았으면 보관함으로 (요청2)
      this._addToStorage([towerDef]);
      const gg = window.GRADES?.[towerDef.grade];
      this.showWaveAnnounce(`${towerDef.name} 획득! → 보관함`, gg?.color || '#5b9dff');
    } else {
      this._placePulledTower(towerDef, slotIdx);
    }

    this._pullLog && this._pullLog([towerDef], autoSlot >= 0 || !noSlotSelected ? '배치' : '보관함');
    // 뽑기 등급 팝업 + 효과음
    const gradeSound = {normal:'pull_normal', rare:'pull_rare', epic:'pull_epic', legend:'pull_legend', unique:'pull_legend'};
    const isRareReveal = towerDef.grade === 'epic' || towerDef.grade === 'legend' || towerDef.grade === 'unique';
    if (isRareReveal) {
      // v27-5: 에픽 이상은 짧은 서스펜스 연출 후 공개 (요청B: 가챠의 재미)
      let flick = 0;
      const flickInterval = setInterval(() => {
        this.showWaveAnnounce('', flick % 2 ? '#fff' : '#ffc24b');
        flick++;
        if (flick >= 3) {
          clearInterval(flickInterval);
          this.SFX.play(gradeSound[towerDef.grade] || 'pull_normal');
          this._gradeFlash && this._gradeFlash(towerDef.grade); // v4 전설 이상 화면 연출
          const g = window.GRADES?.[towerDef.grade];
          this.showWaveAnnounce(`${g?.name||""} ${towerDef.name}`, g?.color||"#ffc24b");
        }
      }, 220);
    } else {
      this.SFX.play(gradeSound[towerDef.grade] || 'pull_normal');
      if (towerDef.grade === 'rare') {
        const g = window.GRADES?.[towerDef.grade];
        this.showWaveAnnounce(`${g?.name||""} ${towerDef.name}`, g?.color||"#ffc24b");
      }
    }
    // v27-5: 합체 힌트 (요청) - 뽑은 직후 동일 타워 보유수 체크해서 알려줌
    if (this.engine) {
      // v28: 필드 + 보관함 합산
      const sameCount = this._allMaterials(true).filter(m => m.def.id === towerDef.id).length;
      if (sameCount === 3 && window.MERGE_EVOLUTION[towerDef.id]) {
        setTimeout(() => this.showWaveAnnounce(`${towerDef.name} 3마리! 합성 연구소에서 확정 진화 가능`, '#34d399'), 900);
      }
    }

    // 미션 트래킹
    if (this.missionTracker) {
      if (towerDef.grade === 'rare' || towerDef.grade === 'epic' || towerDef.grade === 'legend' || towerDef.grade === 'unique')
        this.missionTracker.stats.totalRareCount++;
      if (towerDef.grade === 'epic' || towerDef.grade === 'legend' || towerDef.grade === 'unique')
        this.missionTracker.stats.totalEpicCount++;
      if (towerDef.grade === 'legend' || towerDef.grade === 'unique')
        this.missionTracker.stats.totalLegendCount++;
      if (towerDef.grade === 'unique')
        this.missionTracker.stats.totalUniqueCount++;
      if (pullKey === 'gamble') this.missionTracker.stats.gambleCount++;
      this.missionTracker.stats.collectedIds.add(towerDef.id); // v27-5: 전체모으기 미션용
      this.missionTracker.check();
    }

    if (btnEl) {
      btnEl.classList.add('active');
      setTimeout(() => btnEl.classList.remove('active'), 300);
    }
  }

  // 소환 창(프리미엄·도박·10연) 안 결과 줄: 최근 결과를 등급 색 칸으로 (창이 닫혀 있으면 아무것도 안 함)
  _pullLog(defs, note) {
    const box = document.querySelector('.pull-sheet:not([hidden]) .ps-res'); if (!box) return;
    if (!defs) { box.innerHTML = `<em class="bad">${note}</em>`; return; }
    const order = window.MERGE_ORDER || [], G = window.GRADES || {};
    const list = defs.slice().sort((a, b) => order.indexOf(b.grade) - order.indexOf(a.grade));
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    box.innerHTML = list.map(d => `<span class="ps-pk" style="--gc:${(G[d.grade] || {}).color || '#aaa'}" title="${esc(d.name)}">${window.PKM ? PKM(d, defs.length > 1 ? 20 : 26) : ''}</span>`).join('')
      + (defs.length === 1 ? `<b style="color:${(G[list[0].grade] || {}).color || '#fff'}">${esc(list[0].name)}</b>` : '') + `<small>${note}</small>`;
  }

  _placePulledTower(def, slotIdx) {
    const slot = this.engine.towerSlots[slotIdx];
    if (!slot || slot.occupied) return;
    // v3.2 (B): 유니크·메가는 같은 종 1마리만 필드에 - 넘치면 보관함으로
    if (def.grade === 'unique' && this.engine.towers.some(t => t._gachaId === def.id)) {
      this._addToStorage([def]);
      this.showWaveAnnounce(`${def.name}은(는) 필드에 1마리만 둘 수 있어요 → 보관함`, '#ff5c7a');
      return;
    }
    const tower = window._createGachaTower(def, slot.x, slot.y, this.engine);
    this.SFX.play('place');
    slot.occupied = true;
    slot.tower = tower;
    tower._placedWave = this.engine.currentWave; // 재활용 판정
    this.engine.towers.push(tower);
    this.engine.selectedSlotIdx = null;
    this.engine.selectedTower = null;

    if (window.applyTowerSynergies) window.applyTowerSynergies(this.engine.towers);
    if (tower._onTerrain && window.TERRAIN) this.engine.spawnFloatingText(`${TERRAIN[tower._onTerrain].name} 지형: 사거리 +20%`, slot.x, slot.y - 34, TERRAIN[tower._onTerrain].color); // v6 지형 칸
    this.refreshPullButtons();
  }

  _showTenPullResult(results, slotIdx) {
    // v3.15: 결과 창(확인 버튼) 대신 알림만 — 전부 보관함, 빈 자리를 골라뒀으면 가장 좋은 1마리를 바로 배치
    this._addToStorage(results);
    const order = window.MERGE_ORDER, sorted = results.slice().sort((a, b) => order.indexOf(b.grade) - order.indexOf(a.grade)), best = sorted[0];
    const canPlace = slotIdx !== null && slotIdx !== undefined && !this.engine.towerSlots[slotIdx]?.occupied;
    if (canPlace && best) this._placeFromStorage(best.id, slotIdx);
    const autoN = this._autoFillFromStorage ? this._autoFillFromStorage() : 0; // v8 자동 배치: 남은 빈 자리도 높은 등급부터
    const cnt = {}; results.forEach(d => { cnt[d.grade] = (cnt[d.grade] || 0) + 1; });
    const summary = order.slice().reverse().filter(g => cnt[g]).map(g => `${window.GRADES[g].name} ${cnt[g]}`).join(' · ');
    const top = best && order.indexOf(best.grade) >= order.indexOf('epic') ? `${PKM(best, 22)} <b>${best.name}</b>! ` : '';
    if (best) { const gi = order.indexOf(best.grade); this.SFX.play(gi >= order.indexOf('legend') ? 'pull_legend' : gi >= order.indexOf('epic') ? 'pull_epic' : 'pull_rare'); this._gradeFlash(best.grade); }
    this.showWaveAnnounce(`10연 ${top}${summary}${autoN ? ` · ${autoN}마리 자동 배치` : canPlace ? ' · 최고 등급 배치' : ' → 보관함'}`, best ? window.GRADES[best.grade].color : '#b18cff');
    this.renderStorageStrip && this.renderStorageStrip();
  }

  // v4: 전설·유니크 획득 순간 화면 연출 (드문 순간만: 등급색 플래시 + 흔들림, transform·opacity만 사용)
  _gradeFlash(grade) {
    if (grade !== 'legend' && grade !== 'unique') return;
    const col = window.GRADES?.[grade]?.color || '#ffc24b';
    const el = document.createElement('div'); el.className = 'grade-flash'; el.style.setProperty('--c', col);
    document.getElementById('game-screen')?.appendChild(el);
    setTimeout(() => el.remove(), 900);
    this.engine?.triggerScreenShake && this.engine.triggerScreenShake(6, 0.3);
    try { navigator.vibrate && navigator.vibrate(grade === 'unique' ? [40, 30, 80] : 40); } catch (_) {}
  }

  // v28: 예전 보관함 버튼/목록은 하단 보관함 스트립(storage.js)으로 대체 - 기존 호출 호환용
  _refreshInventoryBtn() { this.renderStorageStrip && this.renderStorageStrip(); }
  _openInventory() { this.openMergePanel && this.openMergePanel(); }

  selectHeroToPlace(heroId, btnEl) {
    if (!this.engine) return;
    const alreadyPlaced = this.engine.heroes.some(h => h.id === heroId);
    this.engine.selectedTowerType = null;
    this.placingHero = this.placingHero === heroId ? null : heroId;
    this._towerBarScroll?.querySelectorAll('.tower-btn').forEach(b => b.classList.remove('active'));
    if (this.placingHero) {
      btnEl.classList.add('active');
      const emoji = btnEl.querySelector('.tower-btn-emoji')?.textContent || '';
      this.showWaveAnnounce(
        alreadyPlaced ? emoji + ' 화면 어디든 탭해서 이동!' : emoji + ' 화면 어디든 탭해서 배치!',
        '#ffc24b'
      );
    }
  }

  openEvolutionPicker(hero) {
    window.closeOtherPanels && closeOtherPanels('');
    const existing = document.querySelector('.skin-picker');
    if (existing) { existing._chip && existing._chip.remove(); existing.remove(); }
    if (this.engine) this.engine.stop();

    const overlay = document.createElement('div');
    overlay.className = 'skin-picker evo-pick';
    const title = document.createElement('div');
    title.className = 'skin-picker-title evo-title';
    title.textContent = `${hero.def.name} 진화! 어떤 모습으로 진화할까?`;
    overlay.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'skin-grid';
    for (const option of hero.def.evolution.options) {
      const card = document.createElement('div');
      card.className = 'skin-card evo-card';
      card.style.borderColor = option.color;
      card.innerHTML = `
        <div class="evo-pair">${window.HeroSpriteImages?.[hero.id] ? `<img src="${window.HeroSpriteImages[hero.id]}" alt="" draggable="false">` : ''}<span>${ICON('arrow', 14) || '→'}</span>${window.HeroSpriteImages?.[option.id] ? `<img src="${window.HeroSpriteImages[option.id]}" alt="" draggable="false">` : ''}</div>
        <div class="skin-name">${option.name}</div>
        <div class="evo-diff">${option.dmgMul && option.dmgMul !== 1 ? `공격력 ×${option.dmgMul}` : ''}${option.rangeMul && option.rangeMul !== 1 ? ` · 사거리 ×${option.rangeMul}` : ''}${option.fireRateMul && option.fireRateMul !== 1 ? ` · 공격 속도 ×${option.fireRateMul}` : ''}</div>
        <div style="font-size:10px;color:${option.color};margin-top:2px">${option.focus || ''}</div>
      `;
      card.addEventListener('click', () => {
        hero.evolve(option.id, this.engine);
        overlay._chip && overlay._chip.remove();
        overlay.remove();
        if (this.engine && !this.engine.running) this.engine.start();
      });
      grid.appendChild(card);
    }
    overlay.appendChild(grid);
    const later = document.createElement('button'); // v6 3차: 급할 땐 접어 두고 나중에 고르기
    later.className = 'evo-later'; later.type = 'button'; later.textContent = '나중에 고르기';
    later.onclick = () => this._deferPick(overlay);
    overlay.appendChild(later);
    document.getElementById('game-screen').appendChild(overlay);
  }

  openSkinPicker(heroId) {
    const existing = document.querySelector('.skin-picker');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.className = 'skin-picker';
    const skins = window.SkinDefs[heroId];
    const title = document.createElement('div');
    title.className = 'skin-picker-title';
    title.textContent = `${window.HeroDefs[heroId].name} 스킨 선택`;
    overlay.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'skin-grid';
    for (const skinId in skins) {
      const s = skins[skinId];
      const unlocked = window.HeroProgress.isUnlocked(heroId, skinId);
      const card = document.createElement('div');
      card.className = 'skin-card' + (unlocked ? '' : ' locked') + (this.selectedHeroSkins[heroId] === skinId ? ' selected' : '');
      card.innerHTML = `
        <div class="skin-emoji">${s.emoji}</div>
        <div class="skin-name">${s.name}</div>
        ${unlocked ? '' : '<div class="skin-lock">🔒</div>'}
      `;
      card.addEventListener('click', () => {
        if (!unlocked) {
          this.showWaveAnnounce(`${s.name} 스킨은 잠겨있습니다`, '#ff5c7a');
          return;
        }
        this.selectedHeroSkins[heroId] = skinId;
        if (this.engine) {
          const placed = this.engine.heroes.find(h => h.id === heroId);
          if (placed) placed.skinId = skinId;
        }
        this.buildTowerBar();
        overlay.remove();
      });
      grid.appendChild(card);
    }
    overlay.appendChild(grid);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'skin-picker-close';
    closeBtn.textContent = '닫기';
    closeBtn.addEventListener('click', () => overlay.remove());
    overlay.appendChild(closeBtn);

    document.body.appendChild(overlay);
  }

  startGame(mapId) {
    // v27: 난이도/맵 선택 화면 제거 - 항상 1존(초원)부터 엔드리스 시작
    mapId = ZONE_MAPS[0];
    this._currentZone = 0;
    this.currentMapId = mapId;
    this.els.mapSelect.classList.remove('active');
    this.els.gameScreen.classList.add('active');
    this.BGM.start(mapId);

    this.engine = new GameEngine(this.els.canvas);
    // v3.4: 절전 모드 기본값 - 폰·태블릿은 켜짐(30fps), PC는 꺼짐. 일시정지 메뉴에서 바꾸면 기억함
    this._applyFreezeSetting(); // v8 관리 창 열면 시간 멈춤
    try { const ps = localStorage.getItem('pokemontd_powersave'); this.engine.powerSave = ps === null ? matchMedia('(pointer: coarse)').matches : ps === '1'; }
    catch (_) { this.engine.powerSave = true; }
    try { if (localStorage.getItem('pokemontd_perf') === '1') this.engine.setPerf(true); } catch (_) {}
    this.engine.heroes = [];
    this.engine.spellMgr = this.spellMgr;
    this.spellMgr.cooldowns = { trainingCamp: 0, netTrap: 0 }; // v27-46: 포켓몬센터/마스터볼→훈련소/그물망함정으로 개명
    // v27: 새 게임 시작시 타입강화 레벨 초기화 (이전 판 값이 남아있던 버그 방지)
    if (window.TypeUpgradeLevels) { for (const t in window.TypeUpgradeLevels) window.TypeUpgradeLevels[t] = 0; }

    // v28 버그수정: 보관함이 판마다 초기화되지 않아 이전 판 타워가 다음 판으로 넘어오고 있었음
    this._storageReset();
    // 미션 트래커 초기화
    this.missionTracker = new MissionTracker();
    this.missionTracker.onComplete = (mission) => this._onMissionComplete(mission);

    this.engine.onGoldChange  = g => {
      this.els.goldVal.textContent = fmtNum(g);
      this.refreshPullButtons();
      this.buildShopBar();
      // v27-5: 누적 획득 골드 트래킹 (미션용)
      if (this.missionTracker) {
        const prev = this._lastGoldForMission ?? g;
        if (g > prev) this.missionTracker.stats.totalGoldEarned = (this.missionTracker.stats.totalGoldEarned || 0) + (g - prev);
        this._lastGoldForMission = g;
        this.missionTracker.check();
      }
    };
    this.engine.onHitSound = (ty) => { if (Math.random() < 0.35) this.SFX.playTyped ? this.SFX.playTyped('hit', ty, 'hit') : this.SFX.play('hit'); }; // v6 타입별 명중음 (없으면 기존 hit) // v4: 샘플·간격 제한은 audio.js
    this.engine.onKillSound = (en) => { if (en.isBoss) { this.SFX.play('king_victory', { vol: .7 }); this.engine.hitStop && this.engine.hitStop(0.12); this.engine.triggerScreenShake && this.engine.triggerScreenShake(7, 0.3); } else this.SFX.play('pop'); };
    this.engine.onLivesChange = l => {
      // v27: 라이프 HUD 숨김 (필드누적 게임오버로 대체됨, 화면 안 씀)
      if (this.els.livesVal) this.els.livesVal.textContent = l;
    };
    this.engine.onWaveChange  = (w, t) => {
      this.els.waveVal.textContent = w;
      this.els.waveTotal.textContent = (this.engine._kingDown || w > KING_WAVE) ? '∞' : KING_WAVE; // v6: 원정은 /24, 왕을 잡거나 24를 넘기면 무한 도전 ∞
      this._updateBossSummonUI(); // v27-36 버그수정: 웨이브 넘어가도 소환버튼 잠김상태가 안 풀리던 문제
    };
    this.engine.onScoreChange = (score) => {
      const el = document.getElementById('score-val');
      if (el) el.textContent = fmtNum(score);
      if (this.missionTracker) {
        this.missionTracker.stats.maxScore = Math.max(this.missionTracker.stats.maxScore || 0, score);
        this.missionTracker.check();
      }
    };
    const hudTimer = document.getElementById('hud-timer');
    const timerVal = document.getElementById('timer-val');
    this.engine.onWaveTimerChange = (remaining, total) => {
      if (!hudTimer) return;
      if (remaining <= 0 && this.engine.state !== 'wave') { hudTimer.style.display = 'none'; return; }
      hudTimer.style.display = 'flex';
      timerVal.textContent = Math.ceil(remaining);
      hudTimer.classList.toggle('timer-danger', remaining <= 8 && remaining > 3);
      hudTimer.classList.toggle('timer-critical', remaining <= 3);
      hudTimer.classList.toggle('timer-warn', remaining > 8 && remaining <= 18);
    };
    this.engine.onWaveTimeout = (penalty, survivorCount) => {
      if (hudTimer) hudTimer.style.display = 'none';
      this.showWaveAnnounce(`시간 초과! 남은 ${survivorCount}마리는 필드에 그대로 (페널티 없음)`, '#ffab40');
      if (this.missionTracker) { this.missionTracker.stats.timeouts = (this.missionTracker.stats.timeouts||0) + 1; }
    };
    this.engine.onFieldWarning = (count, level) => this._showFieldWarning(count, level);
    this.engine.onZoneChange = (idx, zoneMapId) => { /* sendWave에서 이미 BGM/안내 처리함 */ };
    this.engine.onEliteKill = () => {
      if (!this.missionTracker) return;
      this.missionTracker.stats.eliteGoldKills = (this.missionTracker.stats.eliteGoldKills||0) + 1;
      this.missionTracker.check();
    };
    this.engine.onHeroEvolutionReady = (hero) => this.openEvolutionPicker(hero);
    this.engine.onHeroEvolved = (hero) => {
      this.SFX.play('evolve'); // v4
      const hb = document.querySelector('.hero-btn'); // 아래 이동 버튼도 진화한 모습으로
      if (hb && hero) { const im = hb.querySelector('img'), src = window.HeroSpriteImages?.[hero.evolved]; if (im && src) im.src = src; const nm = hb.querySelector('.tower-btn-name'); if (nm) nm.textContent = hero.name; }
      if (this.missionTracker) { this.missionTracker.stats.heroEvolved = true; this.missionTracker.check(); }
    };
    this.engine.onComboChange = (count, mul) => {
      // v27: 콤보 HUD 제거 (모바일에서 배속버튼 가리던 문제) - 내부 콤보 로직/미션 트래킹은 그대로 유지, 표시만 안 함
    };
    this.engine.onBossAppear = (boss) => {
      const ts = this.engine._cardMods && this.engine._cardMods.timestop; // v3.5 카드 '시간 정지'
      if (ts) { for (const en of this.engine.enemies) { en.stunned = ts; en._stunImmune = 0; } this.showWaveAnnounce(`시간 정지 ${ts}초!`, '#ffc24b'); }
      this.SFX.play('boss'); this.BGM.start(boss._isKing ? 'king' : 'boss'); // v4 보스전 음악 · 12-29 왕은 전용 곡
      // v27-16: 보스 약점 타입 힌트 (요청1 - 타입상성 이제 실제 작동하니 시각화)
      let weakHint = '';
      if (window.TYPE_CYCLE && boss.typeTag) {
        const di = window.TYPE_CYCLE.indexOf(boss.typeTag);
        if (di >= 0) {
          const weakType = window.TYPE_CYCLE[(di - 1 + window.TYPE_CYCLE.length) % window.TYPE_CYCLE.length];
          const info = window.TYPES?.[weakType];
          if (info) weakHint = `<span class="bc-weak" style="--wc:${info.color}">약점 <b>${info.name}</b></span>`;
        }
      }
      const el = document.createElement('div');
      el.className = 'boss-cutin' + (boss._isKing ? ' king' : '') + (/bossfx=0/.test(location.search) ? '' : ' v7'); // v7: 경고 테두리·비스듬한 띠·큰 보스 그림·속도선
      const bImg = (typeof EnemySpriteImages !== 'undefined') && EnemySpriteImages[boss.typeId];
      el.innerHTML = `<div class="bc-band">${bImg ? `<img class="bc-img" src="${bImg}" alt="">` : ''}
        <div class="bc-text"><small>${boss._isKing ? '왕 등장' : '보스 등장'}</small><b>${boss._isKing ? '바다의 신 루기아' : boss.name}</b>
        ${boss._isKing ? '<i>"…감히 내 영역에 발을 들이다니."</i>' : ''}${weakHint}
        ${boss._isKing ? '<em>이후 존 이동 없이 무한 강화 모드</em>' : ''}</div></div>`;
      if (el.classList.contains('v7')) { el.insertAdjacentHTML('afterbegin', '<div class="bc-edge"></div>'); if (typeof BurstRing !== 'undefined') { const E = this.engine; E.particles.push(new BurstRing(boss.x, boss.y, 150, '#ff5c7a')); setTimeout(() => E.particles.push(new BurstRing(boss.x, boss.y, 220, '#ffd0d8')), 140); } this.engine.hitStop && this.engine.hitStop(0.12); }
      document.getElementById('game-screen').appendChild(el);
      setTimeout(() => el.remove(), boss._isKing ? 4500 : 2800);
      this.engine.triggerScreenShake(boss._isKing ? 16 : 10, boss._isKing ? 0.6 : 0.4);
    };
    const origLoseLife = this.engine.loseLife.bind(this.engine);
    this.engine.loseLife = (n) => { this.SFX.play('life_lost'); origLoseLife(n); };
    this.engine.onKingDefeated = () => {
      this.engine._kingDown = true; if (this.els.waveTotal) this.els.waveTotal.textContent = '∞'; // v6
      this.showWaveAnnounce('왕을 처치했습니다! 무한 강화 모드 진입 - 20웨이브마다 적이 새로운 능력을 얻습니다', '#ffc24b');
      this.SFX.play('king_victory'); // v27-18: 왕 처치 전용 승리 징글 (요청H)
      this.BGM.start('infinite'); // v27-7: 무한강화 진입시 전용 BGM으로 전환 (요청5)
      this._recordKingKill(); // v27-17: 왕 처치 기록 갤러리 (요청4)
    };
    this.engine.onWaveComplete = (wave, bonus, timedOut) => {
      this._megaWaveClear && this._megaWaveClear(wave);
      this._cardsWaveEnd && this._cardsWaveEnd(timedOut); // 카드 '연승'
      if (wave % 3 === 0 && this._offerCards && !(window.Versus && Versus.active)) this._offerCards(wave); // v6: 원정 24웨이브 → 3웨이브마다 (판당 8장, 예전 9장과 비슷) // v3.5: 10웨이브마다 강화 카드 (대전은 versus.js가 시계 기준으로)
      // v28: 토게피 '황금알' - N웨이브마다 무료 프리미엄 뽑기
      const every = this.engine._freePullEvery || 0;
      for (let k = paceCrossed(wave, every); k > 0; k--) { // v6: '예전 N웨이브마다'를 환산 웨이브로
        const d = window.rollTower('premium');
        this._addToStorage([d]);
        setTimeout(() => this.showWaveAnnounce(`황금알! ${d.name} 획득 → 보관함`, '#ffc24b'), 700);
      }
      if (hudTimer) hudTimer.style.display = 'none';
      this.els.btnWave.disabled = false;
      if (!timedOut) this.SFX.play('wave_clear');
      if (!this.engine._kingDefeated) this.BGM.start(this.currentMapId); // v4 보스곡 → 맵 곡 복귀 (같은 곡이면 그대로)
      // v27: 엔드리스 - 클리어 개념 없이 항상 자동으로 다음 웨이브 카운트다운
      this._startAutoWaveCountdown(wave + 1);
      // v3.10 위험 예고: 지금 필드 + 다음 웨이브 마릿수가 200에 닿으면 시작 전에 경고
      try {
        const nextN = generateWave(wave + 1).length, now = this.engine.enemies.length;
        if (now + nextN >= this.engine.fieldGameOverAt - 15) setTimeout(() => this.showWaveAnnounce(`위험: 다음 웨이브 +${nextN}마리 → 필드 ${now + nextN}/${this.engine.fieldGameOverAt} 예상`, '#ff3b3b'), 400);
      } catch (_) {}
      if (!timedOut) {
        // v27-17: 웨이브 클리어 문구 다양화 (요청2) - 필드에 남은 적이 없으면 "완벽 클리어"
        const remaining = this.engine.enemies.length;
        const clearMsg = remaining === 0 ? `완벽한 클리어! 웨이브 ${wave} +${bonus}g` : `웨이브 ${wave} 완료 +${bonus}g`;
        this.showWaveAnnounce(clearMsg, '#ffc24b');
      }
      if (this.missionTracker && this.difficulty === 'hard' && !timedOut) {
        this.missionTracker.stats.hardWavesCleared = (this.missionTracker.stats.hardWavesCleared||0) + 1;
      }
      this.buildTowerBar();
      if (this.missionTracker) {
        this.missionTracker.stats.wavesCleared = wave;
        this.missionTracker.check();
      }
    };
    this.engine.onGameOver = () => { const best = this._recordBestWave(); this.showEndScreen(false, 0, best); };
    this.engine.onVictory  = (stars) => {
      this.checkSkinUnlocks(stars);
      this.showEndScreen(true, stars);
    };

    this.engine.totalWaves = 999999; // v27: 엔드리스 - 사실상 무한
    this.engine.endless = true;
    const dm = (window.DifficultyMods && window.DifficultyMods[this.difficulty]) || { livesStart:20, goldStart:250 };
    this.engine.difficulty = this.difficulty;
    this.engine.lives = dm.livesStart;
    this.engine.gold = dm.goldStart;
    this.engine.init(mapId);

    this.els.goldVal.textContent = fmtNum(this.engine.gold);
    this.els.livesVal.textContent = this.engine.lives;
    this.els.waveVal.textContent = 0;
    this.engine._kingDown = false; this.els.waveTotal.textContent = KING_WAVE; // v6
    this.els.btnWave.textContent = '웨이브 1 시작';
    this.els.btnWave.disabled = false;

    this.bindCanvasInput();
    this.buildTowerBar();
    this.buildSpellBar();
    this.buildTypeUpgradeBar();
    this.buildShopBar();
    this.buildBossSummonButton();
    this.startHeroLoop();
    this._applyRunSeedTrait(); // v27-18: 이번 판 한정 랜덤 시드특성 (요청G)
    this._megaRunInit && this._megaRunInit(); // v3.2: 메가스톤·편성·영웅 아이템
    this._cardsInit && this._cardsInit(); // v3.5: 강화 카드
    this._autoPlaceHero(); // v4: 영웅을 길이 가장 많이 지나는 자리에 자동 배치 (예전엔 직접 '이동'을 눌러야 해서 모르면 영웅 없이 싸웠음)
    this._showStarterTowerPicker(); // v27-5: 시작 시 스타터 타워 3택1 (요청B - 초반 결정 유도)
  }

  // v4: 사거리 안에 길이 가장 많이 들어오는 빈 땅을 찾아 영웅 배치 (슬롯과 61px 이상, 이후 '이동' 버튼으로 옮길 수 있음)
  _autoPlaceHero() {
    const e = this.engine, id = this.starterHero || 'pikachu';
    if (!e || e.heroes.length || !window.Hero || !window.HeroDefs?.[id]) return;
    const path = (e.paths && e.paths[0]) || []; if (!path.length) return;
    const R = (HeroDefs[id].attack?.baseRange || 110) * 0.95, pts = path.filter((_, i) => i % 3 === 0);
    let best = null, bs = -1;
    for (let y = e.worldHeight * 0.08; y <= e.worldHeight * 0.92; y += 16) for (let x = e.worldWidth * 0.08; x <= e.worldWidth * 0.92; x += 16) {
      if (e.towerSlots.some(s => Math.hypot(s.x - x, s.y - y) < 61)) continue;
      if (window._distToPath && _distToPath(x, y, pts) < 26) continue; // 길 위는 제외
      let sc = 0; for (const p of pts) if (Math.hypot(p.x - x, p.y - y) <= R) sc++;
      if (sc > bs) { bs = sc; best = { x, y }; }
    }
    if (!best) return;
    e.heroes.push(new Hero(id, best.x, best.y, this.selectedHeroSkins[id]));
    this.buildHeroSkillBar && this.buildHeroSkillBar();
  }

  // v27-5: 시작 스타터 타워 선택 (무료, 즉시 배치) - 초반에 첫 결정을 하게 만들어 몰입 유도
  _showStarterTowerPicker() {
    if (!window.GachaTowerDefs) return;
    // v27-5 fix: 랜덤 3종 대신 진짜 스타터 3종(이상해씨/파이리/꼬부기) 고정 - 상징성 있는 선택으로
    const picks = ['bulbasaur', 'charmander', 'squirtle'].filter(id => window.GachaTowerDefs[id]);
    const overlay = document.createElement('div');
    overlay.className = 'skin-picker'; // 기존 풀스크린 오버레이 스타일 재사용
    const title = document.createElement('div');
    title.className = 'skin-picker-title';
    title.textContent = '시작 타워를 하나 골라주세요 (무료)';
    overlay.appendChild(title);
    const grid = document.createElement('div');
    grid.style.cssText = 'display:flex;gap:16px;flex-wrap:wrap;justify-content:center;';
    for (const id of picks) {
      const def = window.GachaTowerDefs[id];
      if (!def) continue;
      const card = document.createElement('div');
      card.style.cssText = 'cursor:pointer;background:rgba(20,20,40,0.85);border:2px solid rgba(255,255,255,0.2);border-radius:14px;padding:16px;text-align:center;min-width:100px;transition:transform 0.15s;';
      card.innerHTML = `<div style="font-size:36px">${PKM(def, 52)}</div><div style="color:#fff;font-size:13px;margin-top:6px">${def.name}</div><div style="color:#888;font-size:10px;margin-top:4px">${def.desc||''}</div>`;
      card.addEventListener('click', () => {
        const emptySlot = this.engine.towerSlots.find(s => !s.occupied);
        if (emptySlot) {
          const tower = window._createGachaTower(def, emptySlot.x, emptySlot.y, this.engine);
          // v27-5: 스타터 시그니처 보너스 - 처음 고른 타워는 평생 데미지 +15% (선택의 무게감)
          tower.buffDmgMul = (tower.buffDmgMul || 1) * 1.15;
          tower._isStarter = true;
          emptySlot.occupied = true; emptySlot.tower = tower;
          this.engine.towers.push(tower);
          if (this.missionTracker) this.missionTracker.stats.collectedIds.add(def.id);
        }
        overlay.remove();
        this.showWaveAnnounce(`${def.name}(으)로 시작! (영구 데미지+15% 시그니처)`, '#ffc24b');
      });
      grid.appendChild(card);
    }
    overlay.appendChild(grid);
    // v3.16 대전: 대기실에서 고른 시작 몬스터로 바로 시작 (선택 창 없이)
    if (this._vsStarter) { const i = picks.indexOf(this._vsStarter); this._vsStarter = null; if (i >= 0 && grid.children[i]) { grid.children[i].click(); return; } }
    document.body.appendChild(overlay);
  }

  startHeroLoop() {
    this._waveTimer = 0;
    this.engine._bossSummonCooldown = 0;
    const origUpdate = this.engine.update.bind(this.engine);
    this.engine.update = () => {
      origUpdate();
      // v28: 영웅 update는 engine.update가 이미 하고 있음 - 여기서 또 돌리면 스킬쿨/스탯이 2배속으로
      // 도는 버그였음 (v27-58 복구). 시뮬레이션 부분은 매 서브스텝, DOM 갱신은 프레임당 1회만.
      if (this.engine.state === 'wave' || this.engine.state === 'idle') this.spellMgr.update(this.engine.dt);
      if (this.engine._bossSummonCooldown > 0) this.engine._bossSummonCooldown -= this.engine.dt;
      if (this.engine.state === 'wave') this._waveTimer += this.engine.dt;
      if (this.engine._isLastSubstep === false) return;
      // v3.4: 화면 아래 버튼·HUD 글자 갱신은 초당 6번이면 충분 (매 프레임 DOM 수정 = 배터리 소모)
      const _now = performance.now();
      if (_now - (this._uiAt || 0) < 160) return;
      this._uiAt = _now;
      if (this.engine.state === 'wave' || this.engine.state === 'idle') {
        this.updateSpellBarUI();
        this.updateHeroSkillBarUI();
      }
      // 버그수정: 쿨이 0이 되는 순간에도 한 번 더 갱신해야 '1초 남음'에 멈춰 있지 않음
      if (this.engine._bossSummonCooldown > 0) { this._bossCdShown = true; this._updateBossSummonUI(); }
      else if (this._bossCdShown) { this._bossCdShown = false; this._updateBossSummonUI(); }
      // v27-46: 논리 해상도를 고정하는 방식으로 바뀌면서, 이 감시는 "진짜 방향전환"(세로↔가로)일 때만
      // 필요함 - 단순 창 크기 조절은 이제 게임 로직에 영향을 주지 않아야 하므로 의도적으로 무시함.
      this._dimCheckTimer = (this._dimCheckTimer || 0) + this.engine.dt;
      if (this._dimCheckTimer >= 1) {
        this._dimCheckTimer = 0;
        const cw = this.engine.canvas.clientWidth, ch = this.engine.canvas.clientHeight;
        const isPortraitNow = ch > cw;
        const wasPortrait = (this.engine._logicalHeight || 0) > (this.engine._logicalWidth || 1);
        if (cw > 0 && ch > 0 && isPortraitNow !== wasPortrait) {
          this.engine._logicalWidth = null; // 강제로 재결정하도록 초기화
          this._realignAfterResize();
        }
      }
      // v27-45: 스킵 버튼에 현재 밀린(대기중) 몹 수를 실시간 표시 (요청3 - 스킵 판단에 도움)
      if (this.engine.state === 'wave' && this.els.btnWave) {
        const backlog = this.engine.spawnQueue ? this.engine.spawnQueue.length : 0;
        this.els.btnWave.textContent = backlog > 0
          ? `다음 웨이브 · 대기 ${backlog}`
          : '다음 웨이브';
      }
      // v27-6: 필드 위험 비네트 (요청2, 절제된 연출)
      if (this.engine.endless) {
        let vig = document.getElementById('field-danger-vignette');
        if (!vig) {
          vig = document.createElement('div');
          vig.id = 'field-danger-vignette';
          document.getElementById('game-screen').appendChild(vig);
        }
        vig.classList.toggle('active', this.engine.enemies.length >= 180);
        // v27-13: 필드 몬스터수 상시 HUD 갱신 (요청5 - 스킵 타이밍 판단용으로 항상 보여야 함)
        const fcEl = document.getElementById('field-count-val');
        if (fcEl) {
          const cnt = this.engine.fieldCountWeighted ?? this.engine.enemies.length; // v8: 화난 보스 무게 포함
          fcEl.textContent = cnt;
          const cell = document.getElementById('hud-field');
          const col = cnt >= 160 ? '#ff5252' : cnt >= 120 ? '#ffab40' : cnt >= 80 ? '#ffc24b' : '#34d399';
          if (cell) cell.style.color = cnt >= 80 ? col : '';
          const gauge = document.getElementById('field-gauge'); // v28 세션E: 0~200 진행바
          if (gauge) { gauge.style.width = Math.min(100, cnt / 2) + '%'; gauge.style.background = col; }
        }
      }
      // v27-24: 황금 시간 이벤트 완전 제거함 (요청 - 게임을 시작도 안 했는데 idle 상태에서 계속 발동돼서
      // 가만히 놔둬도 골드가 쌓이는 심각한 문제가 있었음. 아예 매커니즘 삭제.
      // v27-36: 미니 현상금 이벤트 완전 제거함 (요청 - 금방 잡히는데 돈만 많이 줘서 경제에 안 좋았음)
      // v27-5: 초반 유도미션용 트래킹 (요청C)
      if (this.missionTracker) {
        if (this.engine.currentWave <= 3 && this.engine.towers.length >= 6) this.missionTracker.stats.earlyDeploy4 = true;
      }
      // 웨이브 진행 중 타이머 + 남은 적 표시
      if (this.engine.state === 'wave') {
        this._updateWaveHUD();
      } else {
        this._waveTimer = 0;
        const timerEl = document.getElementById('hud-wave-info');
        if (timerEl) timerEl.textContent = '';
      }
    };

    // v28: 영웅은 engine.draw()가 카메라 변환 안에서 이미 그림. 여기서 카메라 밖(화면좌표)에 한 번 더
    // 그리던 코드가 "영웅이 2마리로 보이는" 원인이었음 (v27-58 복구) - 래퍼 제거.

    const origPlace = this.engine.placeTower.bind(this.engine);
    this.engine.placeTower = (TowerClass, slotIdx) => {
      const result = origPlace(TowerClass, slotIdx);
      if (result) {
        window.applyTowerSynergies(this.engine.towers);
      }
      return result;
    };

    const origTap = this.engine.handleTap.bind(this.engine);
    this.engine.handleTap = (sx, sy) => {
      if (this.placingHero) {
        // v27-47: 카메라 시스템 대응 - 화면좌표를 월드좌표로 변환 (기존엔 화면좌표를 그대로
        // 월드좌표처럼 써서, 카메라가 이동/줌 된 상태에서 엉뚱한 곳에 영웅이 배치되고 있었음)
        const { x, y } = this.engine.screenToWorld(sx, sy);
        // 슬롯이든 빈 곳이든 어디든 배치 가능 (월드 범위 안이면)
        {
          // v27-9 버그수정: 영웅을 타워 슬롯 바로 위/근처에 놓으면 탭 판정이 겹쳐서
          // 이후로 그 자리를 탭해도 아무 반응이 없어지던 문제 - 슬롯과 45px 이내면 밀어냄
          let px = x, py = y;
          for (const s of this.engine.towerSlots) {
            const d = Math.hypot(s.x - px, s.y - py);
            if (d < 60) {
              const angle = Math.atan2(py - s.y, px - s.x) || Math.random() * Math.PI * 2;
              px = s.x + Math.cos(angle) * 61;
              py = s.y + Math.sin(angle) * 61;
            }
          }
          px = Math.max(20, Math.min(this.engine.worldWidth - 20, px));
          py = Math.max(20, Math.min(this.engine.worldHeight - 20, py));

          const skinId = this.selectedHeroSkins[this.placingHero];
          // 이미 배치된 영웅이면 위치만 이동
          // v27-48 버그수정: 영웅이 2마리로 늘어나는 문제 방어 - id 매칭에 실패하는 경우가 있어도
          // 이 게임은 영웅이 항상 1명뿐이므로, 이미 영웅이 하나라도 있으면 무조건 "이동"으로 처리
          // (새로 생성하지 않음)해서 중복 생성 자체를 원천 차단.
          const existing = this.engine.heroes[0];
          if (existing) {
            existing.x = px; existing.y = py;
          } else {
            const hero = new Hero(this.placingHero, px, py, skinId);
            this.engine.heroes.push(hero);
            this.buildHeroSkillBar();
          }
          this.placingHero = null;
          this._towerBarScroll?.querySelectorAll('.tower-btn').forEach(b => b.classList.remove('active'));
          this.refreshPullButtons();
        }
        return;
      }
      origTap(sx, sy);
      const selIdx = this.engine.selectedSlotIdx;
      // v28: 보관함에서 고른 포켓몬을 들고 있으면, 탭한 빈 슬롯에 바로 배치
      if (this._placingId && selIdx !== null && !this.engine.towerSlots[selIdx].occupied) {
        this._placeFromStorage(this._placingId, selIdx);
        document.querySelectorAll('.gacha-btn').forEach(b => b.classList.remove('slot-ready'));
        this.syncTowerPanel();
        return;
      }
      if (selIdx !== null && !this.engine.towerSlots[selIdx].occupied) {
        document.querySelectorAll('.gacha-btn').forEach(b => b.classList.add('slot-ready'));
        this.showWaveAnnounce('뽑기 버튼을 클릭!', '#6aa8ff');
      } else {
        document.querySelectorAll('.gacha-btn').forEach(b => b.classList.remove('slot-ready'));
      }
      this.syncTowerPanel();
    };
  }

  // ===== 타워 패널 (가챠 전용) =====
  // v27-4: 시너지 조합표/미션판/타워바 등 UI 빌드 메서드는 ui-builders.js로 분리됨

  // v27-43: 웨이브 대기시간 완전 제거 (요청2 - 스킵해도 또 기다려야하고, 대기중에도 또 눌러야해서
  // 사실상 두 번 눌러야 하던 문제). 이제 웨이브가 끝나면 카운트다운 없이 바로 다음 웨이브 시작.
  _startAutoWaveCountdown(nextWave) {
    if (this._autoWaveTimer) clearTimeout(this._autoWaveTimer);
    this._showWavePreview(nextWave);
    this.els.btnWave.textContent = `웨이브 ${nextWave} 시작`;
    this._autoWaveTimer = setTimeout(() => {
      if (!this.engine || this.engine.state !== 'idle') return;
      if (this._cardOpen) { this._pendingAutoWave = true; return; } // 카드 고르는 중엔 대기
      this.sendWave();
    }, 150); // 최소한의 시각적 여유(0.15초)만 두고 즉시 진행
  }

  // v27-6: 다음 웨이브 등장 타입 미리보기 UI (요청6 - 전략적 타입강화 타이밍 고민 유도)
  _showWavePreview(nextWave) {
    let el = document.getElementById('wave-preview');
    if (!el) {
      el = document.createElement('div');
      el.id = 'wave-preview';

      document.getElementById('game-screen').appendChild(el);
    }
    const types = typeof previewWaveTypes === 'function' ? previewWaveTypes(nextWave) : [];
    // v3.14: 주력 70% · 보조 30% (실제 등장과 같음)
    const pct = types.length > 1 ? [Math.round(WAVE_MAIN_SHARE * 100), Math.round((1 - WAVE_MAIN_SHARE) * 100)] : [100];
    const icons = types.map((t, i) => `${ICON(t, i ? 14 : 18)}<b style="font-size:${i ? 10 : 12}px;margin:0 4px 0 1px">${pct[i]}%</b>`).join('');
    // v4: 주력 타입의 약점(이기는 타입)과 내 필드에 그 타입이 몇 마리인지 → 다음 뽑기·배치 판단거리
    let counter = '';
    if (types[0] && window.TYPE_CYCLE) {
      const C = TYPE_CYCLE, ct = C[(C.indexOf(types[0]) - 1 + C.length) % C.length];
      const mine = this.engine ? this.engine.towers.filter(t => t.def && t.def.type === ct).length : 0;
      counter = `<span class="wp-counter${mine ? '' : ' none'}">약점 ${ICON(ct, 14)}<b>${mine}</b></span>`;
    }
    el.innerHTML = `<span>다음 웨이브</span>${icons || '?'}${counter}`;
  }

  // v27: 상시노출 상점바 (기존 5웨이브마다 뜨던 팝업 대신, 게임 멈추지 않음)

  // v27: 보스 소환 (스타 UMS 게이트 방식) - 영웅스킬바 옆 상시노출, 레벨별 쿨다운
  // v27-2: 단일 쿨다운(60초) + 등급 선택 방식 (한번에 여러 등급 동시소환 방지)

  _summonBoss(tier) {
    const e = this.engine;
    const tierDef = BOSS_TIERS.find(t => t.tier === tier);
    if (!e || !tierDef) return;
    if (e.state !== 'wave') { this.showWaveAnnounce('웨이브 진행 중에만 소환 가능', '#ff5c7a'); return; }
    if (e.currentWave < tierDef.minWave) { this.showWaveAnnounce(`${tierDef.label}은(는) 웨이브 ${tierDef.minWave}부터 소환 가능 (지금 ${e.currentWave})`, '#ff5c7a'); return; } // v3.9 열리는 웨이브 먼저 안내
    if ((e._bossSummonCooldown || 0) > 0) { this.showWaveAnnounce(`보스 재사용 대기 ${Math.ceil(e._bossSummonCooldown)}초 남음`, '#ff5c7a'); return; }
    // v27-28: 보스 티어별 최소 웨이브 요구 (요청: 초반부터 뮤츠까지 쉽게 소환/처치되던 문제)
    if (e.currentWave < tierDef.minWave) {
      this.showWaveAnnounce(`${tierDef.label}은(는) 웨이브 ${tierDef.minWave} 이후에 소환 가능`, '#ff5c7a');
      return;
    }
    const waveMul = bossWaveScaleMul(e.pw); // v6 환산 웨이브
    // v6 3차: 초반(10웨이브 전) 소환 보스 체력 ×0.75 — 뽑기 운이 나쁜 판이 첫 보스를 못 잡고 쌓여 무너지던 것 완화 (기본 판 16판 중 2판이 이렇게 짐)
    const earlyEase = e.currentWave < 10 ? 0.75 : 1;
    e._spawnEnemy({ summoned: true, type: tierDef.type, bossTier: tier, hpMul: tierDef.hpMul * waveMul * earlyEase, rewardMul: tierDef.rewardMul * BOSS_SUMMON_REWARD_MUL });
    e._bossSummonCooldown = BOSS_SUMMON_COOLDOWN;
    this.showWaveAnnounce(`${tierDef.label}(${tier}성) 소환!`, '#ff5c7a');
    if (this.missionTracker) { this.missionTracker.stats.bossSummons = (this.missionTracker.stats.bossSummons||0) + 1; this.missionTracker.check(); }
    this._updateBossSummonUI();
  }

  _updateBossSummonUI() {
    const bar = document.getElementById('boss-summon-bar');
    if (!bar || !this.engine) return;
    bar.querySelectorAll('.boss-tier-chip').forEach(chip => {
      chip.style.borderColor = Number(chip.dataset.tier) === this._bossSummonTier ? '#ffc24b' : 'rgba(255,255,255,0.2)';
      chip.style.background = Number(chip.dataset.tier) === this._bossSummonTier ? 'rgba(255,194,75,0.25)' : 'rgba(0,0,0,0.4)';
      chip.classList.toggle('on', Number(chip.dataset.tier) === this._bossSummonTier);
    });
    const btn = document.getElementById('boss-summon-btn');
    if (!btn) return;
    const cd = this.engine._bossSummonCooldown || 0;
    const tierDef = BOSS_TIERS.find(t => t.tier === this._bossSummonTier);
    if (cd > 0) {
      btn.disabled = false; btn.classList.add('locked'); // v3.9: 눌러도 이유를 알려주게 (비활성 대신 잠금 표시)
      btn.textContent = `재사용 대기 ${Math.ceil(cd)}초`;
    } else if (this.engine.currentWave < (tierDef.minWave || 1)) {
      btn.disabled = false; btn.classList.add('locked');
      btn.textContent = `웨이브 ${tierDef.minWave} 이후 소환가능`;
    } else {
      btn.disabled = false; btn.classList.remove('locked');
      btn.textContent = `${tierDef.label} 소환`;
    }
    const fcd = bar.querySelector('.bs-cd'); // 접힌 버튼 아래 남은 시간
    if (fcd) fcd.textContent = cd > 0 ? `${Math.ceil(cd)}초` : '';
    // v3.8 소환 가능 표시: 접힌 버튼이 빛나고, 가능해지는 순간 한 번 알림
    const ready = cd <= 0 && BOSS_TIERS.some(t => this.engine.currentWave >= (t.minWave || 1));
    bar.classList.toggle('ready', ready);
    if (ready && this._bossReadyPrev === false && this.engine.currentWave >= 1) this.showWaveAnnounce('보스 소환 가능 · 왼쪽 아래 보스 버튼', '#ff5c7a');
    this._bossReadyPrev = ready;
  }

  checkSkinUnlocks(stars) {
    if (stars >= 3) {
      window.HeroProgress.unlockSkin('pikachu', 'christmas');
      window.HeroProgress.unlockSkin('mew', 'sakura');
    }
    if (stars >= 2) {
      window.HeroProgress.unlockSkin('togepi', 'christmas');
    }
    if (stars >= 1) {
      window.HeroProgress.unlockSkin('pikachu', 'sakura');
    }
  }

  // v27: 영웅 탭 감지 - 타워처럼 공격력/사거리/레벨 패널 표시 (요청7)
  _tryTapHero(sx, sy) {
    if (!this.engine) return false;
    // v27-47: 화면좌표를 월드좌표로 변환 (요청A - 카메라 팬/줌 대응)
    const { x, y } = this.engine.screenToWorld(sx, sy);
    const radius = 38 / this.engine.camera.zoom;
    for (const hero of this.engine.heroes) {
      if (Math.hypot(hero.x - x, hero.y - y) < radius) {
        this._showHeroPanel(hero);
        return true;
      }
    }
    document.getElementById('hero-panel')?.remove();
    return false;
  }

  _showHeroPanel(hero) {
    window.closeOtherPanels && closeOtherPanels('#hero-panel');
    let panel = document.getElementById('hero-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'hero-panel';
      document.getElementById('game-screen').appendChild(panel);
    }
    const expPct = Math.min(100, Math.round((hero.exp / hero.expToNext) * 100));
    const heroType = window.HERO_TYPE_MAP?.[hero.evolved || hero.id];
    const typeInfo = heroType ? window.TYPES?.[heroType] : null;
    // v27-50: 타워 패널처럼 영웅도 데미지 breakdown 표시 (요청4 - "영웅은 타워처럼 공식이 안 뜬다")
    const a = hero.def.attack;
    const baseLv = a ? Math.round(a.baseDamage + (hero.level-1)*a.damagePerLevel) : 0;
    const skillBonus = hero._skillVal('atkDmg', 0) + (hero._multiTargetDmgBonus || 0);
    const evoMul = hero._evoStatMul || 1;
    const typeMul = hero._typeUpgradeDmgMul ? hero._typeUpgradeDmgMul() : 1;
    const breakdown = `
      <div class="tp-calc"><span>데미지 계산</span> 기본${baseLv}(Lv${hero.level})
        × 스킬${(1+skillBonus).toFixed(2)}
        ${evoMul!==1?`× 진화${evoMul.toFixed(2)}`:''}
        × 타입강화${typeMul.toFixed(2)}
        = <span style="color:#ffc24b">${Math.round(hero.attackDamage)}</span>
      </div>`;
    const heroImg = window.HeroSpriteImages?.[hero.evolved || hero.id];
    const evo = hero.def.evolution, evoHint = (evo && !hero.evolved) ? `<div class="tp-hint">${ICON('sparkle', 14)}<span>Lv${evo.level}에 진화 → <b>${evo.options.map(o => o.name).join('/')}</b></span></div>` : '';
    panel.innerHTML = `
      <div class="tp-head">
        <span class="tp-thumb">${heroImg ? `<img class="pk" src="${heroImg}" width="44" height="44" alt="" draggable="false">` : ''}</span>
        <div class="tp-title">
          <b class="tower-panel-name">${hero.name} Lv${hero.level}</b>
          <span class="tp-grade">${typeInfo ? `${ICON(heroType, 12)} <span style="color:${typeInfo.color}">${typeInfo.name}속성</span>` : ''}</span>
        </div>
      </div>
      <div class="tp-stats">
        <div><small>${ICON('sword', 13)}공격력</small><b>${Math.round(hero.attackDamage)}</b></div>
        <div><small>${ICON('range', 13)}사거리</small><b>${Math.round(hero.attackRange)}</b></div>
        <div><small>${ICON('upgrade', 13)}경험치</small><b>${expPct}%</b></div>
      </div>
      ${evoHint}
      ${hero.def.passive ? `<div class="tp-flavor">${hero.def.passive}</div>` : ''}
      ${breakdown}
      <div class="tower-panel-btns">
        <button class="tp-btn tp-recall" data-action="tree">${ICON('sparkle', 15)}스킬 트리</button>
        <button class="tp-btn tp-recall" data-action="close">닫기</button>
      </div>
    `;
    panel.querySelector('[data-action="tree"]').addEventListener('click', () => { panel.remove(); this.openSkillTree && this.openSkillTree(hero); });
    panel.querySelector('[data-action="close"]').addEventListener('click', () => panel.remove());
  }

  bindCanvasInput() {
    // v27-63: 모바일에서 브라우저 자체의 "페이지 확대"가 어쩌다 발동되면(더블탭/핀치줌 오인식)
    // 사파리는 되돌릴 방법을 안 줘서 화면이 확대된 채 게임을 망치는 문제 (요청).
    // CSS touch-action:none만으로는 iOS 사파리가 무시하는 경우가 있어 3중으로 차단:
    // 1) iOS 전용 gesture 이벤트(페이지 핀치줌의 근원) 차단 - 게임 카메라 핀치줌은
    //    canvas의 touch 이벤트로 처리되므로 영향 없음
    ['gesturestart','gesturechange','gestureend'].forEach(ev =>
      document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
    // 2) 더블클릭 줌 차단
    document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
    // 3) 비인터랙티브 요소(패널 여백 등)에서의 빠른 연속탭 → 사파리 더블탭줌 휴리스틱 차단.
    //    버튼/입력요소/랭킹타이틀(관리자 5탭)은 제외해서 뽑기 연타 등 정상 연타 UX는 그대로 유지.
    let _lastTapEnd = 0;
    document.addEventListener('touchend', (e) => {
      const t = Date.now();
      const isInteractive = e.target.closest && e.target.closest('button, input, select, textarea, a, #rank-title, #game-canvas');
      if (!isInteractive && t - _lastTapEnd < 320) e.preventDefault();
      _lastTapEnd = t;
    }, { passive: false });

    // v27-36: 모바일은 마우스 호버가 없어서 title 속성(스킬/아이템 설명)을 볼 방법이 없었음 (요청8).
    // 버튼을 터치하는 순간 title 텍스트를 짧게 화면에 띄워주고, 원래 탭 동작(클릭)은 그대로 진행되게 함
    // (설명 확인과 실제 사용을 방해하지 않고 동시에 되도록 - preventDefault 안 씀).
    document.addEventListener('touchstart', (e) => {
      let el = e.target;
      while (el && el !== document.body && !el.title) el = el.parentElement;
      if (el && el.title) {
        this.showWaveAnnounce(el.title, '#5b9dff');
      }
    }, { passive: true });


    const canvas = this.els.canvas;
    const getPos = (e) => {
      const t = e.touches ? e.touches[0] : e;
      return window.untiltPoint(canvas, t.clientX, t.clientY); // v3.13: 3D 기울기 역변환 → 캔버스 논리 좌표(CSS px)
    };
    const touchDist = (e) => {
      if (e.touches.length < 2) return null;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      return Math.hypot(dx, dy);
    };

    // v27-47: 팬(드래그)/줌(핀치) 제스처 상태 (요청A - 카메라 시스템)
    let gestureStart = null;   // {x,y} 화면좌표, 탭인지 드래그인지 구분용
    let didPan = false;
    let pinchStartDist = null, pinchStartZoom = 1;
    const PAN_THRESHOLD = 24; // v27-48: 10→24px로 완화 (요청3 - 자연스러운 탭 손떨림도 팬으로 오인되어 탭이 씹히던 문제)

    let lastTouchTapTime = 0;
    canvas.addEventListener('touchstart', e => {
      e.preventDefault();
      if (e.touches.length >= 2) {
        const d = touchDist(e);
        pinchStartDist = (d && d > 5) ? d : null; // v27-49: 거리가 너무 작으면(손가락 거의 겹침) 나누기 안전장치
        pinchStartZoom = this.engine.camera.zoom;
        return;
      }
      lastTouchTapTime = Date.now(); // v27-21: 터치 직후 합성 click이 중복 발동되는 것 방지용 (요청11)
      const pos = getPos(e);
      gestureStart = pos; didPan = false;
    }, { passive: false });

    canvas.addEventListener('touchmove', e => {
      e.preventDefault();
      if (e.touches.length >= 2 && pinchStartDist) {
        // 핀치 줌
        const d = touchDist(e);
        if (d) {
          const cam = this.engine.camera;
          cam.zoom = Math.max(this.engine.minZoom, Math.min(this.engine.maxZoom, pinchStartZoom * (d / pinchStartDist)));
          this.engine.clampCamera();
        }
        return;
      }
      const pos = getPos(e);
      if (gestureStart) {
        const dx = pos.x - gestureStart.x, dy = pos.y - gestureStart.y;
        if (didPan || Math.hypot(dx, dy) > PAN_THRESHOLD) {
          didPan = true;
          const cam = this.engine.camera;
          this.engine.panBy(dx, dy);
          this.engine.clampCamera();
          gestureStart = pos;
          return;
        }
      }
      this.engine.handleHover(pos.x, pos.y);
    }, { passive: false });

    canvas.addEventListener('touchend', e => {
      if (pinchStartDist && e.touches.length < 2) pinchStartDist = null;
      if (!didPan && gestureStart) {
        if (this._tryTapHero(gestureStart.x, gestureStart.y)) { gestureStart = null; return; }
        this.engine.handleTap(gestureStart.x, gestureStart.y);
      }
      gestureStart = null;
    });

    canvas.addEventListener('click', e => {
      // v27-21 버그수정: 터치 직후에는 브라우저가 합성 click을 한 번 더 쏴서 탭 하나에 handleTap이
      // 두 번 불리고 있었음(선택→즉시재선택 등으로 "안 눌리는 것처럼" 보이던 원인 추정). 800ms 내 중복 무시.
      if (Date.now() - lastTouchTapTime < 800) return;
      const pos = getPos(e);
      if (this._tryTapHero(pos.x, pos.y)) return;
      this.engine.handleTap(pos.x, pos.y);
    });

    // v27-47: 데스크탑 마우스 드래그로도 팬 가능하게
    let mouseDown = false, mouseDidPan = false, mouseStart = null;
    canvas.addEventListener('mousedown', e => {
      mouseDown = true; mouseDidPan = false; mouseStart = getPos(e);
    });
    canvas.addEventListener('mousemove', e => {
      const pos = getPos(e);
      if (mouseDown && mouseStart) {
        const dx = pos.x - mouseStart.x, dy = pos.y - mouseStart.y;
        if (mouseDidPan || Math.hypot(dx, dy) > PAN_THRESHOLD) {
          mouseDidPan = true;
          const cam = this.engine.camera;
          this.engine.panBy(dx, dy);
          this.engine.clampCamera();
          mouseStart = pos;
          return;
        }
      }
      this.engine.handleHover(pos.x, pos.y);
    });
    canvas.addEventListener('mouseup', e => {
      if (!mouseDidPan) {
        const pos = getPos(e);
        if (!this._tryTapHero(pos.x, pos.y)) this.engine.handleTap(pos.x, pos.y);
      }
      mouseDown = false; mouseStart = null;
    });
    // v27-47: 마우스 휠로 줌 (데스크탑)
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const cam = this.engine.camera;
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      cam.zoom = Math.max(this.engine.minZoom, Math.min(this.engine.maxZoom, cam.zoom * factor));
      this.engine.clampCamera();
    }, { passive: false });

    this._resizeDebounceTimer = null;
    window.addEventListener('resize', () => {
      // v27-46: 논리 해상도 고정 방식으로 바뀌면서, 단순 창 크기 조절은 이제 무시해야 함(게임 로직에
      // 영향 주면 안 됨). 진짜 방향전환(세로↔가로)일 때만 논리 해상도를 재결정함.
      clearTimeout(this._resizeDebounceTimer);
      this._resizeDebounceTimer = setTimeout(() => {
        if (!this.engine) return;
        const cw = this.engine.canvas.clientWidth, ch = this.engine.canvas.clientHeight;
        const isPortraitNow = ch > cw;
        const wasPortrait = (this.engine._logicalHeight || 0) > (this.engine._logicalWidth || 1);
        if (cw > 0 && ch > 0 && isPortraitNow !== wasPortrait) {
          this.engine._logicalWidth = null;
          this._realignAfterResize();
        }
      }, 300);
    });
  }

  // v27-28: 리사이즈/레이아웃변경 후 적·영웅 위치 재정렬 (재사용 가능하게 메서드로 분리 - 요청: 여전히
  // "몬스터 안보이는데 필드에 있다"는 문제가 있어서, window resize 이벤트 없이도 내부 CSS 레이아웃
  // 변경만으로 캔버스 표시크기가 바뀌는 경우까지 잡기 위해 매 프레임 감시도 추가함)
  _realignAfterResize() {
    if (!this.engine) return;
    const oldW = this.engine.worldWidth || 1, oldH = this.engine.worldHeight || 1;
    const oldEnemyRatios = this.engine.enemies.map(en => ({
      en, ratio: en.totalLen ? (en.distTraveled / en.totalLen) : 0,
    }));
    const oldHeroRatios = this.engine.heroes.map(h => ({ h, rx: h.x / oldW, ry: h.y / oldH }));
    this.engine.resize();
    this.engine.buildPaths();
    this.engine.buildTowerSlots();
    this.engine._bgDirty = true;
    this.engine.clampCamera(); // v27-47: 새 월드 크기에 맞게 카메라도 재조정
    const newPath = this.engine.paths && this.engine.paths[0];
    if (newPath) {
      const newLen = typeof totalPathLength === 'function' ? totalPathLength(newPath) : 0;
      for (const { en, ratio } of oldEnemyRatios) {
        if (en.dead) continue;
        en.path = newPath;
        en.totalLen = newLen;
        en.distTraveled = newLen * ratio;
      }
    }
    for (const { h, rx, ry } of oldHeroRatios) {
      h.x = rx * this.engine.worldWidth;
      h.y = ry * this.engine.worldHeight;
    }
  }

  // v27-10: 웨이브 강제 스킵 (요청8 - 잔여 몹 1마리 때문에 100초를 다 기다려야 하던 문제)
  _skipWave() {
    if (!this.engine || this.engine.state !== 'wave') return;
    this.engine.timeoutWave();
    this.showWaveAnnounce('웨이브 스킵! (남은 적은 필드에 그대로 남음)', '#ffab40');
  }

  sendWave() {
    const e = this.engine;
    if (!e || e.state !== 'idle') return;
    const waveIdx = e.currentWave;
    const nextWave = waveIdx + 1;

    // v3.8: 맵(배경·음악)은 15웨이브마다 순환, 90 이후에도 계속 (난이도용 존 계산과 분리)
    const nextZone = nextWave <= KING_WAVE ? zoneIndexForWave(nextWave) : Math.floor((nextWave - 1) / WAVES_PER_ZONE) % ZONE_MAPS.length; // v6: 지역 = 8웨이브 (왕 뒤에도 8웨이브마다 순환)
    if (nextZone !== this._currentZone) {
      this._currentZone = nextZone;
      const zoneMapId = ZONE_MAPS[nextZone];
      this.currentMapId = zoneMapId;
      e.switchZone(zoneMapId, nextZone);
      this.buildTowerBar();
      this.BGM.start(zoneMapId);
      this.showWaveAnnounce(ZONE_LABELS[nextZone], '#9cc4ff');
    }

    const wave = generateWave(nextWave);

    // v27-5: 랜덤 이벤트 웨이브 (요청: 다채로움) - 보스/왕 웨이브는 제외, 15% 확률
    e._globalGoldMul = 1; e._waveSpeedMul = 1; e._waveHpMul = 1;
    const isBossWave = nextWave === KING_WAVE || nextWave % 4 === 0;
    if (!isBossWave && nextWave >= 3 && Math.random() < 0.15) {
      const events = [
        { name:'골드 러쉬', color:'#ffc24b', apply:()=>{ e._globalGoldMul = 2.2; } },
        { name:'스피드 웨이브', color:'#5b9dff', apply:()=>{ e._waveSpeedMul = 1.5; e._waveHpMul = 0.75; } },
        { name:'정예 웨이브', color:'#ff5c7a', apply:()=>{ e._waveHpMul = 1.6; e._globalGoldMul = 1.8; } },
      ];
      const ev = events[Math.floor(Math.random() * events.length)];
      ev.apply();
      this._currentWaveEvent = ev;
      this.showWaveAnnounce(`${ev.name}! (Wave ${nextWave})`, ev.color);
    } else {
      this._currentWaveEvent = null;
    }

    // v6 새 적 행동 첫 등장 안내
    const newAffix = (window.ENEMY_AFFIX || []).find(a => a.debut === nextWave);
    if (newAffix) setTimeout(() => this.showWaveAnnounce(`새 적 행동: ${newAffix.name} — ${newAffix.desc}`, newAffix.color), 900);

    // 보스 웨이브 경고
    if (nextWave === KING_WAVE) {
      this.showWaveAnnounce(`왕이 기다리고 있습니다... (Wave ${nextWave})`, '#ffc24b');
    } else if (nextWave % WAVES_PER_ZONE === 0) {
      this.showWaveAnnounce(`체육관 보스 등장! (Wave ${nextWave})`, '#ff5c7a');
    } else if (nextWave % 4 === 0) {
      this.showWaveAnnounce(`중간보스 등장! (Wave ${nextWave})`, '#ffab40');
    }

    // v27-9: 왕/보스 웨이브는 시간제한을 짧게 고정 - 못 잡아도 빠르게 다음 웨이브로 넘어가도록 (요청3)
    const isBossOrKingWave = nextWave === KING_WAVE || nextWave % 4 === 0;
    const timeLimit = nextWave === KING_WAVE ? WAVE_SECONDS : isBossOrKingWave ? BOSS_WAVE_SECONDS : waveTimeLimit(wave, this.difficulty, this.engine);
    if (e.startWave(wave, timeLimit)) {
      this.SFX.play('wave_start');
      this.els.btnWave.disabled = false;
      this.els.btnWave.textContent = '다음 웨이브';
      setTimeout(() => this.showWaveAnnounce(`웨이브 ${e.currentWave}`, '#ffc24b'), 100);
    }
  }

  showWaveAnnounce(text, color) {
    // v27-16: 배속(3x 등)에서 알림이 실시간 기준 2.2초 동안 안 사라져서 여러 개가 겹쳐 보이던 문제.
    // 활성 알림들을 배열로 관리해서 세로로 살짝 어긋나게 쌓고, 너무 많으면 오래된 것부터 즉시 정리.
    if (!this._activeAnnounces) this._activeAnnounces = [];
    // 대전 폰 가로: 한 줄 띠 하나만 보임 → 급하지 않은 알림(미션 완료·시간 초과)은 급한 알림이 떠 있으면 건너뛰고, 급한 알림이 오면 비켜 줌
    const vsLand = !!(window.Versus && Versus.active && window.matchMedia && matchMedia('(max-height:500px) and (min-aspect-ratio:1/1)').matches);
    const lowPri = vsLand && /^(시간 초과|미션 완료)/.test(String(text).replace(/<[^>]+>/g, ''));
    if (vsLand) {
      if (lowPri && this._activeAnnounces.some(a => !a.low)) return;
      if (!lowPri) this._activeAnnounces = this._activeAnnounces.filter(a => { if (a.low) { a.el.remove(); clearTimeout(a.timer); } return !a.low; });
    }
    const MAX_STACK = 3;
    while (this._activeAnnounces.length >= MAX_STACK) {
      const old = this._activeAnnounces.shift();
      old.el.remove();
      clearTimeout(old.timer);
    }
    // v6 3차: 같은 알림이 몰리면 하나로 합치고 ×n 표시
    const gm = typeof text === 'string' && text.match(/^(.+?) 획득! → 보관함$/); // 뽑기 획득 알림은 한 줄로 모음
    if (gm) { const g = this._activeAnnounces.find(a => a.getName); if (g) { g.getN = (g.getN || 1) + 1; text = `${gm[1]} 외 ${g.getN - 1}마리 획득! → 보관함`; g.el.textContent = text; g.text = text; clearTimeout(g.timer);
      g.el.style.animation = 'none'; void g.el.offsetWidth; g.el.style.animation = '';
      g.timer = setTimeout(() => { g.el.remove(); const i = this._activeAnnounces.indexOf(g); if (i >= 0) this._activeAnnounces.splice(i, 1); }, 1700 / (this.engine?.speedMul || 1)); return; } }
    const dup = this._activeAnnounces.find(a => a.text === text);
    if (dup) {
      dup.n = (dup.n || 1) + 1; clearTimeout(dup.timer);
      if (/<(br|span|b)\b/.test(text)) dup.el.innerHTML = text + ` <small class="ann-n">×${dup.n}</small>`; else { dup.el.textContent = text; const n = document.createElement('small'); n.className = 'ann-n'; n.textContent = ' ×' + dup.n; dup.el.appendChild(n); }
      dup.el.style.animation = 'none'; void dup.el.offsetWidth; dup.el.style.animation = '';
      dup.timer = setTimeout(() => { dup.el.remove(); const i = this._activeAnnounces.indexOf(dup); if (i >= 0) this._activeAnnounces.splice(i, 1); }, 1700 / (this.engine?.speedMul || 1));
      return;
    }
    const el = document.createElement('div');
    el.className = 'wave-announce band';
    el.style.setProperty('--ac', color || '#ffc24b');
    if (/<(br|span|b)\b/.test(text)) el.innerHTML = text; else el.textContent = text; // 내부 문구만 들어옴 (줄바꿈·작은 글씨 지원)
    // v4.1: 알림은 한 세로 묶음(#announce-stack)에 최신이 위로 쌓임 → 줄 높이가 달라도 겹치지 않고 왼쪽 끝이 맞음
    let stack = document.getElementById('announce-stack');
    if (!stack) { stack = document.createElement('div'); stack.id = 'announce-stack'; document.getElementById('game-screen').appendChild(stack); }
    stack.prepend(el);
    const entry = { el, timer: null, text, getName: !!gm, low: lowPri };
    this._activeAnnounces.push(entry);
    this._repositionAnnounces();
    entry.timer = setTimeout(() => {
      el.remove();
      const idx = this._activeAnnounces.indexOf(entry);
      if (idx >= 0) this._activeAnnounces.splice(idx, 1);
      this._repositionAnnounces();
    }, 1700 / (this.engine?.speedMul || 1)); // 배속이 빠를수록 조금 더 빨리 사라지게
  }

  // v27-16: 알림들을 세로로 살짝 어긋나게 배치 (겹침 방지)
  _repositionAnnounces() {
    if (!this._activeAnnounces) return;
    this._activeAnnounces.forEach((entry, i) => {
      // v3.6: 화면 가운데 큰 글씨 대신 HUD 아래 얇은 띠로 쌓음 (최신이 위)
      // v4.1: 위치는 #announce-stack(flex 세로)이 정함 - 개별 top 지정 안 함
    });
  }

  showEndScreen(victory, stars, best) {
    this.engine.stop();
    if (!this.BGM.sting || !this.BGM.sting(victory ? 'win' : 'lose')) { this.BGM.stop(); this.SFX.play(victory ? 'king_victory' : 'gameover'); } // 12-29 승리·패배 짧은 곡
    try { // v3.6 판 요약 기록 (밸런스 조정용)
      const e = this.engine, ds = e._dmgStats || {};
      const top = Object.entries(ds).filter(([k]) => k !== 'other').sort((a, b) => b[1].dmg - a[1].dmg).slice(0, 3).map(([k, r]) => `${k}:${Math.round(r.dmg)}`);
      window.Leaderboard && Leaderboard.log('run', { victory: !!victory, wave: e.currentWave, score: Math.round(e.score || 0), hero: this.starterHero || '',
        cards: Object.entries(e._cards || {}).map(([k, v]) => k + 'x' + v).join(','), mvp: top.join(','), towers: e.towers.length,
        stones: e._megaStones || 0, errors: e._errCount || 0, powerSave: !!e.powerSave });
      const mvpId = top[0] && top[0].split(':')[0];
      localStorage.setItem('pokemontd_lastrun', JSON.stringify({ wave: e.currentWave, score: Math.round(e.score || 0), hero: this.starterHero || 'pikachu',
        mvp: mvpId && mvpId !== 'hero' ? mvpId : '', cards: e._cardCount || 0 }));
    } catch (_) {}
    const gameScreen = document.getElementById('game-screen');

    const overlay = document.createElement('div');
    overlay.className = 'end-overlay';

    const title = document.createElement('div');
    title.className = 'end-title ' + (victory ? 'victory' : 'gameover');
    title.textContent = victory ? '승리' : '게임 오버';
    overlay.appendChild(title);

    if (!victory) {
      const reached = this.engine ? this.engine.currentWave : 0;
      const info = document.createElement('div');
      info.style.cssText = 'color:#fff;font-size:16px;margin:6px 0 2px;';
      info.textContent = `도달 웨이브: ${reached}`;
      overlay.appendChild(info);
      const bestEl = document.createElement('div');
      bestEl.style.cssText = 'color:#ffc24b;font-size:15px;margin-bottom:8px;';
      bestEl.textContent = `최고 기록 ${best != null ? best : reached}`;
      overlay.appendChild(bestEl);

      // v27-6: 이번 판 요약 (요청4) - MVP타워/최고시너지/사용 종수
      const summary = document.createElement('div');
      summary.style.cssText = 'background:rgba(0,0,0,0.3);border-radius:10px;padding:10px 16px;margin:6px 0;font-size:12px;color:#ccc;text-align:left;min-width:220px;';
      // v3.2: 실제로 들어간 데미지 기준 (예전엔 '공격 횟수 × 공격력'이라 뮤츠처럼 특수 공격하는 타워가 빠졌음)
      const ds = this.engine._dmgStats || {};
      const total = Object.values(ds).reduce((a, r) => a + r.dmg, 0) || 1;
      const rows = Object.entries(ds).filter(([k]) => k !== 'other').sort((a, b) => b[1].dmg - a[1].dmg).slice(0, 6);
      const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : Math.round(n);
      const mvpRow = rows.find(([k]) => k !== 'hero');
      const mvpDef = mvpRow && window.GachaTowerDefs?.[mvpRow[0]];
      const heroName = this.engine.heroes?.[0]?.name || '영웅';
      const rowHtml = rows.map(([k, r], i) => {
        const d = k === 'hero' ? null : window.GachaTowerDefs?.[k];
        const nm = d ? d.name : heroName;
        const cnt = d ? this.engine.towers.filter(t => t._gachaId === k).length : 1;
        const pct = Math.round(r.dmg / total * 100);
        const col = d ? window.GRADES[d.grade].color : '#ffc24b';
        return `<div class="rs-row"><span class="rs-rank">${i + 1}</span>${d ? PKM(d, 26) : ICON('medal', 22)}<span class="rs-name" style="color:${col}">${nm}${cnt > 1 ? ` ×${cnt}` : ''}</span>
          <span class="rs-bar"><i style="width:${pct}%;background:${col}"></i></span><span class="rs-num">${fmt(r.dmg)} · ${pct}% · ${r.kills}킬</span></div>`;
      }).join('');
      const varietyCount = new Set(this.engine.towers.map(t => t.def?.type)).size;
      // v27-18: 사망 서사 (요청F)
      const dc = this.engine._deathCause;
      const deathLine = dc ? `<div style="color:#ff5c7a;font-style:italic;margin-top:4px">${dc.name} ${dc.count}마리에게 둘러싸여 무너졌습니다</div>` : '';
      summary.innerHTML = `
        <div style="color:#ffc24b;font-weight:700;margin-bottom:6px;">이번 판 요약 — 데미지 순위</div>
        ${rowHtml || '<div>기록 없음</div>'}
        <div class="rs-foot">총 데미지 ${fmt(total)} · 필드 ${this.engine.towers.length}마리 · 타입 ${varietyCount}종 · 점수 ${(this.engine.score||0).toLocaleString()}</div>
        ${deathLine}
      `;
      overlay.appendChild(summary);

      // v27-18/20: 전체 랭킹 제출 UI (요청 - 끝났을 때 이름+기록 저장)
      if (window.Leaderboard && window.Leaderboard.isEnabled()) {
        const rankBox = document.createElement('div');
        rankBox.style.cssText = 'display:flex;gap:6px;margin:8px 0;align-items:center;';
        rankBox.innerHTML = `
          <input id="rank-name-input" maxlength="12" placeholder="이름 입력 (최대 12자)"
            style="flex:1;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.3);background:rgba(0,0,0,0.4);color:#fff;font-size:13px;">
          <button id="rank-submit-btn" style="padding:8px 14px;border-radius:8px;border:none;background:#ffc24b;color:#1a1200;font-weight:700;font-size:13px;cursor:pointer;">🏆 랭킹 등록</button>
        `;
        overlay.appendChild(rankBox);
        const submitBtn = rankBox.querySelector('#rank-submit-btn');
        const nameInput = rankBox.querySelector('#rank-name-input');
        const blockUnload = (e) => { e.preventDefault(); e.returnValue = ''; };
        submitBtn.addEventListener('click', async () => {
          submitBtn.disabled = true; submitBtn.textContent = '등록 중...';
          window.addEventListener('beforeunload', blockUnload); // v27-26: 등록 중 새로고침/닫기 방지 (요청1)
          const res = await window.Leaderboard.submitScore(nameInput.value, this.engine.score || 0, reached, this._daily && this._daily.key);
          window.removeEventListener('beforeunload', blockUnload);
          if (!submitBtn.isConnected) return; // v27-26: 등록 대기 중 화면이 닫혔으면 안전하게 중단
          // 실패 원인을 화면에 표시 (permission-denied = Firestore 보안 규칙 만료/차단)
          submitBtn.textContent = res.ok ? '✅ 등록 완료!' : res.code === 'permission-denied' ? '❌ 서버 권한 오류' : '❌ 등록 실패';
          if (!res.ok) { submitBtn.disabled = false; submitBtn.title = res.reason || ''; console.warn('[랭킹]', res.code, res.reason); }
        });
      } else {
        // v27-20: 조용히 안 보이던 것 대신 명확한 안내 (요청6 - 등록UI가 아예 안보여서 헷갈렸음)
        const noticeEl = document.createElement('div');
        noticeEl.style.cssText = 'font-size:11px;color:#888;margin:6px 0;text-align:center;';
        noticeEl.textContent = '랭킹 서버 미설정 (firebase-config.js에 본인 Firebase 프로젝트 값을 입력해야 등록 가능)';
        overlay.appendChild(noticeEl);
      }
    }

    if (victory && stars > 0) {
      const starEl = document.createElement('div');
      starEl.className = 'end-stars';
      starEl.textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
      overlay.appendChild(starEl);

      if (stars >= 1) {
        const unlockMsg = document.createElement('div');
        unlockMsg.className = 'end-unlock-msg';
        unlockMsg.textContent = '새로운 영웅 스킨이 해금되었습니다!';
        overlay.appendChild(unlockMsg);
      }
    }

    // v28 세션E: 인스타 4:5 결과 카드 공유
    const shareBtn = document.createElement('button');
    shareBtn.className = 'end-btn';
    shareBtn.style.cssText = 'background:linear-gradient(135deg,#a78bfa,#6aa8ff);margin-bottom:8px;';
    shareBtn.textContent = '결과 카드 공유';
    shareBtn.addEventListener('click', () => this.shareResultCard(shareBtn));
    overlay.appendChild(shareBtn);

    const retryBtn = document.createElement('button');
    retryBtn.className = 'end-btn';
    retryBtn.style.cssText = 'background:linear-gradient(135deg,#ff9800,#ff5722);margin-bottom:8px;';
    retryBtn.textContent = '바로 다시 도전';
    retryBtn.addEventListener('click', () => {
      overlay.remove();
      this.backToMapSelect();
      this.startGame(); // v27-44: 화면 두 번 안 거치고 바로 재시작 (요청1)
    });
    overlay.appendChild(retryBtn);

    const btn = document.createElement('button');
    btn.className = 'end-btn';
    btn.textContent = '처음으로';
    btn.addEventListener('click', () => { overlay.remove(); this.backToMapSelect(); });
    overlay.appendChild(btn);

    gameScreen.appendChild(overlay);
  }

  backToMapSelect() {
    if (this._autoWaveTimer) { clearTimeout(this._autoWaveTimer); this._autoWaveTimer = null; }
    if (this._resizeDebounceTimer) { clearTimeout(this._resizeDebounceTimer); this._resizeDebounceTimer = null; } // v27-26: 안 쓰는 타이머 정리
    this.BGM.stop();
    if (this.engine) { this.engine.stop(); this.engine = null; }
    this.els.btnMenu.innerHTML = ICON('pause', 18);
    document.getElementById('upgrade-sheet')?.classList.remove('open');
    document.querySelector('.upg-open-btn')?.classList.remove('active');
    // 배속 초기화
    document.querySelectorAll('.speed-btn').forEach(b => b.classList.toggle('active', b.dataset.speed === '1'));
    document.querySelectorAll('.gacha-btn').forEach(b => b.classList.remove('slot-ready'));
    this.els.gameScreen.classList.remove('active');
    this.els.mapSelect.classList.add('active');
    this._refreshBestWaveLabel();

    const ctx = this.els.canvas.getContext('2d');
    ctx.clearRect(0, 0, this.els.canvas.width, this.els.canvas.height);

    document.querySelectorAll('.end-overlay,.pause-overlay,.wave-announce,.shop-overlay,.skin-picker,.skilltree-overlay,.mission-overlay,.synergy-overlay,.power-overlay,#field-warning-banner,#field-danger-vignette,#wave-preview').forEach(el => el.remove());
    const shopBar = document.getElementById('shop-bar');
    if (shopBar) shopBar.innerHTML = '';
    const bossBtn = document.getElementById('boss-summon-bar');
    if (bossBtn) bossBtn.remove();
    const tp = document.getElementById('tower-panel');
    if (tp) tp.remove();

    const skillBar = document.getElementById('hero-skill-bar');
    if (skillBar) skillBar.innerHTML = '';
    const spellBar = document.getElementById('spell-bar');
    if (spellBar) spellBar.innerHTML = '';

    // 콤보 숨김
    const comboCell = document.getElementById('hud-combo');
    if (comboCell) comboCell.style.display = 'none';

    this.buildTowerBar();
  }

  // v8 2차: 관리 창 열면 시간 멈춤 (기본 켬). 대전은 두 사람이 같은 시계(15분)를 쓰므로 한쪽만 멈추면 생각할 시간을 공짜로 얻어 불공평 → 대전 중엔 항상 끔
  _freezePref() { try { return localStorage.getItem('pokemontd_freeze') !== '0'; } catch (_) { return true; } }
  _applyFreezeSetting() { if (this.engine) this.engine.freezeOnPanels = this._freezePref() && !(window.Versus && Versus.active); }

  togglePause() {
    if (!this.engine) return;
    const vs = !!(window.Versus && Versus.active); // 대전은 실시간: 메뉴만 열고 닫고 내 화면은 멈추지 않음 (멈추면 웨이브 시계·상대는 계속 가서 나만 불리)
    if (vs && document.querySelector('.pause-overlay')) { document.querySelector('.pause-overlay').remove(); return; }
    // v27-24 버그수정: 'wave' 상태에서만 작동해서, 웨이브 사이 idle 상태(꽤 자주 있음)에선
    // 눌러도 아무 반응이 없어 "의미없는 버튼"처럼 보였음 (요청5) - idle도 지원하도록 확장.
    if (this.engine.state === 'wave' || this.engine.state === 'idle') {
      if (!vs) {
        this._pausedFromState = this.engine.state;
        this.engine.state = 'paused';
        this.engine.stop();
        this.els.btnMenu.innerHTML = ICON('play', 18);
      }
      // v28 세션E: 일시정지 메뉴 (웨이브 버튼과 겹치던 '← 맵' 버튼을 여기로 옮김)
      const ov = document.createElement('div');
      ov.className = 'pause-overlay';
      ov.innerHTML = `<div class="po-card"><div class="po-title">${vs ? '메뉴 · 대전은 멈추지 않아요' : '일시정지'}</div>
        <button class="po-btn go">${vs ? '닫기' : '계속하기'}</button><button class="po-btn ps">${this.engine.powerSave ? '절전 모드 켜짐 · 30fps' : '부드럽게 · 60fps'}</button><button class="po-btn fz">${this._freezePref() ? '창 열면 시간 멈춤 · 켜짐' : '창 열면 시간 멈춤 · 꺼짐'}</button><div class="po-row"><button class="po-btn snd" data-k="sfx">효과음 ${window.GameAudio?.settings.sfx ? '켜짐' : '꺼짐'}</button><button class="po-btn snd" data-k="bgm">배경음 ${window.GameAudio?.settings.bgm ? '켜짐' : '꺼짐'}</button></div><button class="po-btn cam">화면 원위치</button><button class="po-btn pf">${this.engine._perf ? "성능 측정 끄기" : "성능 측정 켜기"}</button><button class="po-btn quit">타이틀로</button>${(this.engine._errLog || []).length ? `<div class="po-err">오류 기록 ${this.engine._errCount}건 (스크린샷 보내주세요)<br>${this.engine._errLog.map(m => m.replace(/</g, '&lt;')).join('<br>')}</div>` : ''}</div>`;
      ov.querySelector('.go').onclick = () => this.togglePause();
      ov.querySelector('.ps').onclick = (ev) => {
        this.engine.powerSave = !this.engine.powerSave;
        try { localStorage.setItem('pokemontd_powersave', this.engine.powerSave ? '1' : '0'); } catch (_) {}
        ev.target.textContent = this.engine.powerSave ? '절전 모드 켜짐 · 30fps' : '부드럽게 · 60fps';
      };
      ov.querySelector('.fz').onclick = (ev) => { const on = !this._freezePref(); try { localStorage.setItem('pokemontd_freeze', on ? '1' : '0'); } catch (_) {} this._applyFreezeSetting(); ev.target.textContent = on ? '창 열면 시간 멈춤 · 켜짐' : '창 열면 시간 멈춤 · 꺼짐'; };
      ov.querySelector('.cam').onclick = () => { this.engine.resetCamera(); this.togglePause(); };
      ov.querySelectorAll('.snd').forEach(b => b.onclick = () => { const k = b.dataset.k, on = !GameAudio.settings[k]; GameAudio.set(k, on); b.textContent = (k === 'sfx' ? '효과음 ' : '배경음 ') + (on ? '켜짐' : '꺼짐'); });
      ov.querySelector('.pf').onclick = (ev) => { const on = !this.engine._perf; this.engine.setPerf(on); ev.target.textContent = on ? '성능 측정 끄기' : '성능 측정 켜기'; };
      ov.querySelector('.quit').onclick = () => { if (confirm('타이틀로 돌아가시겠습니까? 진행 중인 게임은 저장되지 않습니다.')) { ov.remove(); this.backToMapSelect(); } };
      document.getElementById('game-screen').appendChild(ov);
    } else if (this.engine.state === 'paused') {
      this.engine.state = this._pausedFromState || 'wave';
      this.engine.start();
      this.els.btnMenu.innerHTML = ICON('pause', 18);
      document.querySelector('.pause-overlay')?.remove();
    }
  }
}

// ===== BOOT =====
window.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('i[data-ic]').forEach(el => { el.outerHTML = ICON(el.dataset.ic, 18); }); // v3.0 아이콘
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
  // v3.6 새 버전 알림: 배포 후 예전 화면이 남지 않게 index.html의 버전 표시를 비교 (시작·복귀·10분마다)
  const checkVersion = async () => {
    try {
      const cur = document.getElementById('app-version')?.textContent.trim();
      const html = await (await fetch('index.html?v=' + Date.now(), { cache: 'no-store' })).text();
      const m = html.match(/id="app-version">([^<]+)</);
      if (!cur || !m || m[1].trim() === cur || document.getElementById('update-band')) return;
      const b = document.createElement('button');
      b.id = 'update-band';
      b.innerHTML = `새 버전 <b>${m[1].trim().split(' ')[0]}</b> 이 있어요 · 눌러서 업데이트`;
      b.onclick = () => location.reload();
      document.body.appendChild(b);
    } catch (_) {}
  };
  setTimeout(checkVersion, 4000); setInterval(checkVersion, 600000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
  window.app = new App();
  initTitleCanvas();
});

// ===== 타이틀 화면 파티클 =====
function initTitleCanvas() {
  const canvas = document.getElementById('title-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = W; canvas.height = H;

  const particles = [];
  const COLORS = ['#ffc24b','#6aa8ff','#f48fb1','#34d399','#a78bfa','#ff5c7a'];

  for (let i = 0; i < 60; i++) {
    particles.push({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random()-0.5) * 20, vy: -15 - Math.random() * 25,
      r: 1 + Math.random() * 2.5,
      alpha: 0.3 + Math.random() * 0.5,
      color: COLORS[Math.floor(Math.random()*COLORS.length)],
      emoji: null, // v3.6: 이모지 파티클 제거 (빛 점만)
      size: 10 + Math.random() * 14,
      spin: (Math.random()-0.5) * 0.05,
      rot: Math.random() * Math.PI * 2,
    });
  }

  // 큰 배경 원들 (성운 느낌)
  const orbs = Array.from({length:5}, () => ({
    x: Math.random()*W, y: Math.random()*H,
    r: 80 + Math.random()*160,
    color: COLORS[Math.floor(Math.random()*COLORS.length)],
    phase: Math.random()*Math.PI*2, speed: 0.003 + Math.random()*0.004
  }));

  let frame = 0;
  function loop() {
    const ts = document.getElementById('title-screen');
    if (!ts?.classList.contains('active') || ts.classList.contains('scene')) return; // v7: 풍경 장면이 켜지면 예전 별빛 배경은 멈춤
    requestAnimationFrame(loop);
    frame++;
    if (frame % 2 === 1) return; // v28: 타이틀은 장식용이라 30fps (방치 시 배터리 절약)

    W = canvas.clientWidth; H = canvas.clientHeight;
    if (canvas.width !== W || canvas.height !== H) { canvas.width=W; canvas.height=H; }

    // 배경
    ctx.fillStyle = '#030612';
    ctx.fillRect(0, 0, W, H);

    // 성운 orb
    for (const o of orbs) {
      o.phase += o.speed * 2;
      const pulse = Math.sin(o.phase) * 0.15 + 0.85;
      const g = ctx.createRadialGradient(o.x,o.y,0,o.x,o.y,o.r*pulse);
      g.addColorStop(0, o.color + '12');
      g.addColorStop(0.5, o.color + '06');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(o.x,o.y,o.r*pulse,0,Math.PI*2); ctx.fill();
    }

    // 파티클
    for (const p of particles) {
      p.x += p.vx * 0.032; p.y += p.vy * 0.032;
      p.rot += p.spin;
      if (p.y < -30) { p.y = H + 10; p.x = Math.random()*W; }

      ctx.save();
      ctx.globalAlpha = p.alpha * (0.7 + Math.sin(frame*0.04 + p.rot)*0.3);
      if (p.emoji) {
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.font = `${p.size}px serif`;
        ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillText(p.emoji, 0, 0);
      } else {
        ctx.fillStyle = p.color; // shadowBlur 대신 반투명 큰 원으로 글로우 (저비용)
        ctx.globalAlpha *= 0.35;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r*2.2, 0, Math.PI*2); ctx.fill();
        ctx.globalAlpha /= 0.35;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI*2); ctx.fill();
      }
      ctx.restore();
    }

    // 하단 그라디언트 오버레이
    const grad = ctx.createLinearGradient(0, H*0.6, 0, H);
    grad.addColorStop(0, 'transparent');
    grad.addColorStop(1, 'rgba(3,6,18,0.6)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, H*0.6, W, H*0.4);
  }
  loop();
}
