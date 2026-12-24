const FREEZE_SEL = '.merge-overlay, .skilltree-overlay, #upgrade-sheet.open, .mission-overlay, .power-overlay, .status-pop';
const HEAT_OFF = /[?&]heat=0/.test(location.search), PHONE_HEAT = !HEAT_OFF && !!(window.matchMedia && matchMedia('(pointer: coarse)').matches); // v8 폰 발열 줄이기 (?heat=0 예전)
// ===== ENGINE.JS - 완전 재설계 v3 =====

// 난이도별 적 스탯/보상/제한시간 배율
const DifficultyMods = {
  easy:   { name:'이지',  hpMul:0.72, speedMul:0.88, rewardMul:1.20, livesStart:26, goldStart:450, timeBonus:12 },
  normal: { name:'노말',  hpMul:1.00, speedMul:1.00, rewardMul:1.00, livesStart:20, goldStart:450, timeBonus:0  },
  hard:   { name:'하드',  hpMul:1.40, speedMul:1.15, rewardMul:0.88, livesStart:15, goldStart:330, timeBonus:-8 },
};
window.DifficultyMods = DifficultyMods;

// v6 원정 페이스: 한 판 24웨이브(3지역×8, 약 22분)가 예전 90웨이브 밸런스 곡선을 그대로 압축해서 따라감.
// 체력·보상·해금 공식은 '환산 웨이브'(pw)를 쓰고, 화면 표시·순서는 실제 웨이브(currentWave)를 씀.
// 24웨이브(왕) 뒤 무한 도전은 예전처럼 한 웨이브 = 환산 1웨이브.
const RUN_WAVES = 24, OLD_RUN_WAVES = 90, PACE = OLD_RUN_WAVES / RUN_WAVES; // 3.75
const PACE_COUNT = 0.5;      // 웨이브당 마릿수 = 예전 같은 환산웨이브 마릿수의 50% (처치 골드는 그만큼 올려 총량 유지)
const WAVE_SECONDS = 60; // 45→52→60: 보스 웨이브 30초 포함 24웨이브 약 21분 (시뮬)
const BOSS_WAVE_SECONDS = 30;
function paceWave(n) { n = n || 0; return n <= RUN_WAVES ? n * PACE : OLD_RUN_WAVES + (n - RUN_WAVES); }
function paceMul(n) { return (n || 0) <= RUN_WAVES ? PACE : 1; }            // 웨이브당 받는 것(클리어 보너스·이자)
function paceKillMul(n) { return paceMul(n) / PACE_COUNT; }                   // 킬 골드·경험치 (마릿수 줄인 만큼 보전)
function paceCrossed(n, every) { return every > 0 ? Math.floor(paceWave(n) / every) - Math.floor(paceWave(n - 1) / every) : 0; } // '예전 N웨이브마다' 이벤트가 이번 웨이브에 몇 번 걸리는지
Object.assign(window, { RUN_WAVES, PACE, PACE_COUNT, WAVE_SECONDS, BOSS_WAVE_SECONDS, paceWave, paceMul, paceKillMul, paceCrossed });

// v6 지형 칸: 길을 8구간으로 나눠 지역마다 지형 4종을 두 번씩 깔고, 가까운 칸이 그 지형을 가짐.
// 맞는 타입 타워 = 사거리 +20%·공격력 +10%. 물가 구간에선 물·비행이 아닌 적이 10% 느려짐.
const TERRAIN = {
  grove:   { name:'풀숲',   type:'grass',    color:'#1e6b2a' }, // 풀밭 위에서도 보이게 진한 초록
  shore:   { name:'물가',   type:'water',    color:'#4fc3f7' },
  rock:    { name:'바위',   type:'normal',   color:'#c2b49a' },
  wire:    { name:'전깃줄', type:'electric', color:'#ffd54f' },
  crystal: { name:'결정',   type:'psychic',  color:'#b18cff' },
  lava:    { name:'용암',   type:'fire',     color:'#ff7043' },
};
const TERRAIN_BY_MAP = { forest:['grove','shore','rock','wire'], cave:['crystal','shore','rock','wire'], city:['lava','wire','rock','shore'] };
const TERRAIN_RANGE = 1.2, TERRAIN_DMG = 1.1, SHORE_SLOW = 0.9;
// v6 새 적 행동: 정해진 웨이브부터 일반 적 일부(12%)에 붙음. 첫 등장 웨이브에 안내 문구
const ENEMY_AFFIX = [
  { k:'dash',   debut:3,  name:'질주',   color:'#ffb74d', desc:'5초마다 1초 동안 2배로 빨라져요' },
  { k:'burrow', debut:6,  name:'땅파기', color:'#a1887f', desc:'4초마다 땅속에 숨어 잠깐 안 맞아요' },
  { k:'healer', debut:10, name:'응원',   color:'#7be495', desc:'2초마다 주변 적을 회복시켜요' },
  { k:'guard',  debut:14, name:'수호',   color:'#90caf9', desc:'바로 뒤 적이 받는 피해를 30% 줄여요' },
];
const AFFIX_CHANCE = 0.12;
window.ENEMY_AFFIX = ENEMY_AFFIX;
Object.assign(window, { TERRAIN, TERRAIN_BY_MAP, TERRAIN_RANGE, TERRAIN_DMG });

class GameEngine {
  get pw() { return paceWave(this.currentWave); } // v6 환산 웨이브 (밸런스 공식용)
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this._topPad = 90; // v3.13 맵 위쪽 바깥(숲 경계) 보이는 폭
    if (window.TILT) { canvas.style.transform = TILT.css(); canvas.style.transformOrigin = `${TILT.ox * 100}% ${TILT.oy * 100}%`; } // v3.13 3D 시점 (입력 역변환과 같은 값)
    this.width = 0; this.height = 0;
    this.running = false; this.lastTime = 0; this.dt = 0;

    // 상태
    this.state = 'idle';
    this.gold = 180; // 실제 시작 골드는 DifficultyMods.goldStart가 덮어씀
    this.lives = 20;
    this.currentWave = 0;
    this.totalWaves = 20;
    this.speedMul = 1;

    // 엔티티
    this.enemies = [];
    this.towers = [];
    this.projectiles = [];
    this.particles = [];
    this.towerSlots = [];
    this.heroes = [];

    // 맵
    this.currentMap = null;
    this.paths = [];

    // v27-47: 카메라 팬/줌 시스템 (요청A) - 월드는 화면(viewport)보다 넓고, 카메라가 그 안을 비춤
    this.camera = { x: 0, y: 0, zoom: 1 }; // x,y = 화면 중앙에 보이는 월드 좌표
    this.worldWidth = 0; this.worldHeight = 0;
    this.minZoom = 0.8; this.maxZoom = 2.2; // v27-49: 0.6→0.8 (요청3 - 너무 축소하면 슬롯이 작아져서 탭이 잘 안 찍히는 문제)

    // 스폰
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.activeSpawns = 0;

    // 선택
    this.selectedTowerType = null;
    this.selectedTower = null;
    this.selectedSlotIdx = null;

    // FX
    this.shakeTimer = 0;
    this.shakeAmt = 0;

    // 콤보 시스템
    this.comboCount = 0;
    this.comboTimer = 0;
    this.comboMaxTime = 3.0;
    this.comboMul = 1;

    // 보스 트래킹
    this.activeBoss = null;

    // 배치 포인트 (Arknights DP)
    this.deployPoints = 8;
    this.maxDeployPoints = 12;
    this.deployRegenRate = 0.5; // 초당 회복

    // 웨이브 제한시간 (순환 트랙 - 시간 내 처치 못하면 페널티)
    this.waveTimeLimit = 45;
    this.waveTimeRemaining = 0;

    // ===== v27: 엔드리스 모드 =====
    this.endless = true;
    this.fieldGameOverAt = 200;
    this.fieldWarnLevels = [140, 160, 180];
    this._fieldWarnFired = {};
    this.onFieldWarning = null; // (count, level)
    this.onZoneChange = null;   // (zoneIdx, mapId)

    // 난이도 (이지/노말/하드) - startGame에서 설정
    this.difficulty = 'normal';

    // 골드 보너스
    this._globalGoldMul = 1;
    this._waveSpeedMul = 1;   // v27-5: 이벤트웨이브(스피드웨이브)용
    this._waveHpMul = 1;      // v27-5: 이벤트웨이브(정예웨이브)용
    this._goldenTimeActive = false; this._goldenTimeGoldMul = 1; // v27-17: 황금시간 이벤트(요청3)

    // 콜백
    this.onGoldChange = null;
    this.onLivesChange = null;
    this.onWaveChange = null;
    this.onStateChange = null;
    this.onWaveComplete = null;
    this.onGameOver = null;
    this.onVictory = null;
    this.onComboChange = null;
    this.onBossAppear = null;
    this.onKingDefeated = null;
    this.score = 0;
    this.killScore = 0;
    this.onScoreChange = null;
    this.onWaveTimerChange = null;
    this.onWaveTimeout = null;
    this.onEliteKill = null;
    this.onHeroEvolutionReady = null;
    this.onHeroEvolved = null;

    // 캐시
    this._bgCanvas = null;
    this._bgDirty = true;
    this._dpr = Math.min(window.devicePixelRatio || 1, matchMedia('(pointer:coarse)').matches ? 1.75 : 2); // v3.6: 폰은 1.75배로 (채울 픽셀 23%↓, 발열↓)
  }

  init(mapId) {
    this.resize();
    this.currentMap = MapDefs[mapId];
    this.buildPaths();
    this.buildTowerSlots();
    this._bgDirty = true;
    this._setup3D();
    this.start();
  }

  // ===== v3.14 진짜 3D 월드 (world3d.js) =====
  // 지형·길·나무·조명은 WebGL 캔버스(뒤), 이 2D 캔버스는 투명한 위층으로 포켓몬·적·이펙트만 그림.
  // WebGL이 안 되면 기존 2D(+CSS 기울기) 그대로.
  _setup3D() {
    if (this._w3tried) { this._rebuild3D(); return; }
    this._w3tried = true;
    const W3 = window.World3D;
    if (!W3 || !W3.init(this.canvas.parentElement, this.canvas)) return;
    this.w3 = W3; window.__3d = true;
    TILT.pitch = 0; TILT.turn = 0; TILT.k = 1;                       // CSS 기울기 끔 (입력 역변환도 항등)
    this.canvas.style.transform = 'none';
    window.STAND_K = 1 / W3.groundK;                                   // 바닥 압축만큼 세로로 늘려 세움
    this._dpr3 = Math.min(PHONE_HEAT ? 1.5 : 2, window.devicePixelRatio || 1); // 위층도 기기 해상도로 (예전엔 1배라 폰에서 흐렸음), v8 발열: 폰은 1.5배(매 프레임 칠할 픽셀 44%↓)
    this.canvas.width = Math.round(this.width * this._dpr3); this.canvas.height = Math.round(this.height * this._dpr3);
    W3.resize(this.width, this.height);
    this._rebuild3D();
  }
  _rebuild3D() {
    if (!this.w3 || !this.paths[0]) return;
    const map = this.currentMap, theme = (map.deco && map.deco.theme) || 'forest';
    this.w3.build({ W: this.worldWidth, H: this.worldHeight, path: this.paths[0], slots: this.towerSlots, pw: map.pathWidth || 30, theme })
      .then(() => { this.w3.setSlots(this.towerSlots); this.w3.markDirty(); }); // 확장 부지로 늘어난 자리까지
    const host = this.canvas.parentElement; if (host) host.style.background = '#000';
    setTimeout(() => this.resetCamera(), 0);
  }
  // 엔티티 하나를 3D 위치에 세워 그리기: 화면 수직(빌보드), 바닥 압축 groundK
  _xfBill(ctx, x, y, P, o) {
    if (o && this._camKey && o._bK === this._camKey) { const C = o._bC; ctx.setTransform(C[0], 0, 0, C[1], C[2], C[3]); P.x = C[4]; P.y = C[5]; P.s = C[6]; P.d = C[7]; return P; } // v7 안 움직이는 타워: 지난 계산 재사용
    const W3 = this.w3, p = W3.project(x, y, undefined, P), d = this._dpr3, s = p.s, k = W3.groundK, sh = this._shk;
    const m4 = d * (p.x - s * x + sh.x), m5 = d * (p.y - s * k * y + sh.y);
    ctx.setTransform(d * s, 0, 0, d * s * k, m4, m5);
    if (o) { o._bK = this._camKey; o._bC = [d * s, d * s * k, m4, m5, p.x, p.y, p.s, p.d]; }
    return p;
  }
  // 바닥에 붙는 것(링·사거리·충격파): 그 지점의 실제 바닥 기울기(야코비안)로 붙임
  _xfGround(ctx, x, y, o) {
    // v7 가볍게: 움직이지 않는 타워는 카메라가 그대로면 지난 계산을 다시 씀 (투영 3번 생략)
    if (o && this._camKey && o._gK === this._camKey) { const M = o._gM; ctx.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]); return; }
    const W3 = this.w3, P0 = W3.project(x, y), P1 = W3.project(x + 1, y), P2 = W3.project(x, y + 1), d = this._dpr3, sh = this._shk;
    const a = P1.x - P0.x, b = P1.y - P0.y, c = P2.x - P0.x, e = P2.y - P0.y;
    const m4 = d * (P0.x - a * x - c * y + sh.x), m5 = d * (P0.y - b * x - e * y + sh.y);
    ctx.setTransform(d * a, d * b, d * c, d * e, m4, m5);
    if (o) { o._gK = this._camKey; o._gM = [d * a, d * b, d * c, d * e, m4, m5]; }
  }
  _softShadow() {
    if (this._shadowSpr) return this._shadowSpr;
    const c = document.createElement('canvas'); c.width = 96; c.height = 48; const g = c.getContext('2d');
    const gr = g.createRadialGradient(48, 24, 2, 48, 24, 46); gr.addColorStop(0, 'rgba(10,25,10,0.9)'); gr.addColorStop(0.55, 'rgba(10,25,10,0.45)'); gr.addColorStop(1, 'rgba(10,25,10,0)');
    g.setTransform(1, 0, 0, 0.5, 0, 12); g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
    return (this._shadowSpr = c);
  }
  // 두 점을 잇는 것(번개·빔): 양 끝이 정확히 맞는 아핀
  _xfSeg(ctx, x1, y1, x2, y2) {
    const W3 = this.w3, ux = x2 - x1, uy = y2 - y1, L = Math.hypot(ux, uy) || 1, vx = -uy / L * 20, vy = ux / L * 20;
    const S1 = W3.project(x1, y1), S2 = W3.project(x2, y2), S3 = W3.project(x1 + vx, y1 + vy), d = this._dpr3, sh = this._shk;
    const Ux = S2.x - S1.x, Uy = S2.y - S1.y, Vx = S3.x - S1.x, Vy = S3.y - S1.y, det = ux * vy - uy * vx || 1e-6;
    const a = (Ux * vy - Vx * uy) / det, c = (Vx * ux - Ux * vx) / det, b = (Uy * vy - Vy * uy) / det, e = (Vy * ux - Uy * vx) / det;
    ctx.setTransform(d * a, d * b, d * c, d * e, d * (S1.x - a * x1 - c * y1 + sh.x), d * (S1.y - b * x1 - e * y1 + sh.y));
  }
  _draw3D() {
    const ctx = this.ctx, W3 = this.w3, cam = this.camera, d = this._dpr3;
    W3.setView(cam.x, cam.y, cam.zoom); W3.render();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const s = this.shakeTimer > 0 ? (this.shakeTimer / 0.35) * this.shakeAmt : 0;
    this._shk = { x: (Math.random() - 0.5) * s, y: (Math.random() - 0.5) * s };
    this._camKey = s ? null : cam.x + ',' + cam.y + ',' + cam.zoom + ',' + d + ',' + this.width; // v7 바닥 변환 재사용 키 (흔들릴 땐 안 씀)
    const onScr = (p) => p.x > -90 && p.x < this.width + 90 && p.y > -140 && p.y < this.height + 140;
    const err = (o, e) => { this._logError('draw ' + (o._gachaId || o.typeId || o.constructor.name), e); this._ctxDirty = true; };
    // 빈 자리 강조(배치 모드·선택·호버)만 위층에 — 돌판 자체는 3D
    const isHL = this.selectedTowerType !== null;
    for (let i = 0; i < this.towerSlots.length; i++) {
      const sl = this.towerSlots[i]; if (sl.occupied) continue;
      const hov = this.selectedSlotIdx === i, mh = this.hoveredSlotIdx === i && !hov;
      if (!hov && !mh && !isHL) continue;
      ctx.save(); this._xfGround(ctx, sl.x, sl.y);
      ctx.beginPath(); ctx.arc(sl.x, sl.y, 20, 0, Math.PI * 2);
      ctx.fillStyle = hov ? 'rgba(106,168,255,0.35)' : 'rgba(255,255,255,0.12)'; ctx.fill();
      ctx.strokeStyle = hov ? '#6aa8ff' : 'rgba(255,255,255,0.75)'; ctx.lineWidth = hov ? 2.5 : 1.5; ctx.stroke();
      ctx.restore();
    }
    // 타워·영웅·적: 먼 것부터(깊이 큰 것부터)
    const L = this._drawList || (this._drawList = []); L.length = 0;
    const put = (o) => { const p = W3.project(o.x, o.y); if (!onScr(p)) return; o._dk = p.d; L.push(o); };
    const key = this._camKey;
    for (const t of this.towers) { if (key && t._pK === key) { if (t._pOn) L.push(t); continue; } const p = W3.project(t.x, t.y); t._pK = key; t._pOn = onScr(p); t._dk = p.d; if (t._pOn) L.push(t); } // v7 타워 깊이·화면 안 여부 재사용
    for (const h of this.heroes) put(h);
    for (const e of this.enemies) put(e);
    L.sort((a, b) => b._dk - a._dk);
    const P = { x: 0, y: 0, s: 1, d: 1 };
    for (const o of L) {
      ctx.save();
      try {
        // 햇빛(왼쪽 위 뒤) 반대쪽으로 길게 드리운 부드러운 그림자 → 서 있는 입체감
        const r = Math.max(13, Math.min(30, (o.size || 15) * 1.15));
        const st = o._gachaId !== undefined ? o : null; // 타워만 (안 움직임)
        this._xfGround(ctx, o.x, o.y, st); ctx.translate(o.x, o.y); ctx.rotate(0.62); ctx.globalAlpha = 0.32;
        ctx.drawImage(this._softShadow(), -r * 0.35, -r * 0.42, r * 2.3, r * 0.84); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
        if (o._gachaId !== undefined && o.def) { this._xfGround(ctx, o.x, o.y, o); ctx.drawImage(towerBaseSprite(o.def.grade), o.x - 30, o.y - 30, 60, 60); } // 받침 링은 바닥에
        const p = this._xfBill(ctx, o.x, o.y, P, st);
        if (st ? (st._ocK === this._camKey && this._camKey ? st._oc : (st._ocK = this._camKey, st._oc = W3.occluded(o.x, o.y, p))) : W3.occluded(o.x, o.y, p)) ctx.globalAlpha = 0.38; // 타워는 가림 판정도 재사용           // 나무·언덕 뒤 = 반투명
        o.draw(ctx);
      } catch (e) { err(o, e); }
      ctx.restore();
    }
    for (const o of this.projectiles) {
      ctx.save();
      try {
        if (o.beam) this._xfSeg(ctx, o.bx1, o.by1, o.bx2, o.by2);
        else if (!onScr(this._xfBill(ctx, o.x, o.y, P))) { ctx.restore(); continue; }
        o.draw(ctx);
      } catch (e) { err(o, e); }
      ctx.restore();
    }
    for (const o of this.particles) {
      if (o instanceof RedFlash) continue;
      ctx.save();
      try {
        if (o.x1 !== undefined && o.x2 !== undefined) this._xfSeg(ctx, o.x1, o.y1, o.x2, o.y2);
        else if (o.x === undefined) ctx.setTransform(d, 0, 0, d, 0, 0);
        else if (o instanceof BurstRing || (window.AoeBurst && o instanceof AoeBurst)) this._xfGround(ctx, o.x, o.y);
        else this._xfBill(ctx, o.x, o.y, P);
        o.draw(ctx);
      } catch (e) { err(o, e); }
      ctx.restore();
    }
    if (this.selectedTower) { ctx.save(); this._xfGround(ctx, this.selectedTower.x, this.selectedTower.y); this._drawRange(ctx, this.selectedTower); ctx.restore(); }
    for (const c of this._skillAreasNow()) { ctx.save(); this._xfGround(ctx, c.x, c.y); this._drawSkillArea(ctx, c); ctx.restore(); }
    if (this.selectedSlotIdx !== null && this.selectedTowerType) { const sl = this.towerSlots[this.selectedSlotIdx]; ctx.save(); this._xfGround(ctx, sl.x, sl.y); this._drawPreview(ctx); ctx.restore(); }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    for (const p of this.particles) if (p instanceof RedFlash) p.draw(ctx);
    if (this.activeBoss) this._drawBossBar(ctx);
  }

  resize() {
    // v27-46: 캔버스 "논리 해상도"를 최초 1회만 결정하고 이후로는 고정함 (요청1&6 - 데스크탑에서
    // 브라우저 창을 늘렸다 줄였다 하면서 슬롯 간격/타워 사거리의 상대적 커버리지를 편법으로 바꿀 수
    // 있었음. 창을 줄이면 같은 절대 픽셀 사거리가 상대적으로 더 넓어지는 식). 논리 좌표는 고정하고
    // 캔버스는 CSS(width:100%;height:100%)로 화면에 맞게 시각적으로만 확대/축소되게 함 - 게임 로직
    // 좌표는 전혀 안 바뀌므로 창 크기로 유불리를 만들 수 없음.
    if (!this._logicalWidth) {
      // 최초 1회: 실제 화면 비율 기반으로 논리 해상도 결정 (모바일/데스크탑 등 실제 기기 차이는 반영)
      this._logicalWidth = this.canvas.clientWidth || 1200;
      this._logicalHeight = this.canvas.clientHeight || 700;
      this.canvas.width = this._logicalWidth;
      this.canvas.height = this._logicalHeight;
    }
    this.width = this._logicalWidth;
    this.height = this._logicalHeight;
    // v27-47: 월드는 뷰포트보다 넓게 (요청A: 카메라로 팬/줌해서 보는 넓은 맵)
    // v3.4: 정수로 반올림 - 소수(예: 1434.8)면 캔버스(1434)와 크기가 영영 안 맞아서 배경을 매 프레임 다시 그리고 있었음 (발열 주범)
    // v3.13: 1.7배면 최소 줌 0.8에서도 맵의 73%만 보여 위·아래 슬롯이 잘렸음 → 1.25배(=1/0.8)로 줄여 0.8배에서 맵 전체가 화면에 들어오게
    this.worldWidth = Math.round(this.width * 1.6);  // v3.13: 가로는 넓게(좌우로 밀어 보기) → 슬롯 확보
    this.worldHeight = Math.round(this.height * 1.25);
    if (!this._cameraInited) {
      this._cameraInited = true;
      this.camera.x = this.worldWidth / 2;
      this.camera.y = this.worldHeight / 2;
      this.camera.zoom = Math.max(this.minZoom, Math.min(this.maxZoom,
        (this.height / this.worldHeight)));
      setTimeout(() => this.resetCamera(), 0); // HUD 배치 후 기울기 맞춤
    }
    this._bgDirty = true;
  }

  // v27-47: 카메라가 월드 밖으로 안 나가게 고정 (요청A)
  // v27-63: 카메라 원위치 (요청 - 화면이 확대/이동된 채 돌아오지 못하는 경우의 복구 수단)
  // v3.13 기울기 맞춤: HUD 아래~하단 바 위 화면 구간이 캔버스의 어느 세로 구간인지 역변환으로 구해서
  //   맵 전체가 그 구간에 들어오는 줌을 최소 줌으로 씀 (기울기 확대 덕분에 화면 가운데 실제 크기는 예전 0.8과 비슷)
  _tiltFit() {
    try {
      const hud = document.getElementById('hud-top'), bar = document.getElementById('tower-bar');
      if (!hud || !bar || !window.untiltPoint) return;
      const y1 = hud.getBoundingClientRect().bottom + 4, y2 = bar.getBoundingClientRect().top - 4;
      if (!(y2 > y1)) return;
      // 화면에 실제로 보이는 캔버스 구간(원근 사다리꼴을 가운데 줄 기준 사각형으로 근사)
      const box = (this.canvas.parentElement || this.canvas).getBoundingClientRect();
      const mx = (box.left + box.right) / 2, my = (y1 + y2) / 2;
      const c1 = Math.max(0, window.untiltPoint(this.canvas, mx, y1).y), c2 = Math.min(this.height, window.untiltPoint(this.canvas, mx, y2).y);
      const x1 = Math.max(0, window.untiltPoint(this.canvas, box.left + 2, my).x), x2 = Math.min(this.width, window.untiltPoint(this.canvas, box.right - 2, my).x);
      this._vis = { x1, x2, y1: c1, y2: c2 };
      this.minZoom = Math.min(0.8, (c2 - c1) / (this.worldHeight + this._topPad)); // 맵 세로 전체 + 먼 쪽 숲 경계가 보이는 줌
    } catch (_) {}
  }
  resetCamera() {
    if (this.w3) { // 3D: 타워 자리 전체가 HUD~하단 바 사이에 들어오는 시점
      const box = this.canvas.getBoundingClientRect(), hud = document.getElementById('hud-top'), bar = document.getElementById('tower-bar');
      const top = hud ? hud.getBoundingClientRect().bottom - box.top + 6 : 60, bot = bar ? bar.getBoundingClientRect().top - box.top - 6 : this.height - 90;
      if (this.towerSlots.length) { this._fit = this.w3.fit(this.towerSlots, top, bot, this.paths[0]); this.minZoom = this._fit.zoom; this.maxZoom = Math.max(2.2, this._fit.zoom * 3); Object.assign(this.camera, this._fit); }
      return;
    }
    this._tiltFit();
    this.camera.x = this.worldWidth / 2;
    this.camera.y = this.worldHeight / 2;
    this.camera.zoom = this.minZoom; // 기울기 맞춤 줌 = 맵 세로 전체가 보이는 줌
    this.clampCamera();
  }
  clampCamera() {
    if (this.w3) {
      const c = this.camera, f = this._fit || { x: this.worldWidth / 2, y: this.worldHeight / 2, zoom: c.zoom };
      c.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, c.zoom));
      const t = 1 - this.minZoom / c.zoom, rx = this.worldWidth * 0.5 * t + this.worldWidth * 0.1, ry = this.worldHeight * 0.5 * t + 20;
      c.x = Math.max(f.x - rx, Math.min(f.x + rx, c.x)); c.y = Math.max(f.y - ry, Math.min(f.y + ry, c.y));
      return;
    }
    // v3.13: 화면에 실제로 보이는 창(_vis)이 맵 밖으로 나가지 않게 (원근으로 보이는 구간이 캔버스 가운데가 아님)
    const z = this.camera.zoom, v = this._vis || { x1: 0, x2: this.width, y1: 0, y2: this.height };
    const vw = (v.x2 - v.x1) / z, vh = (v.y2 - v.y1) / z;
    const ocx = ((v.x1 + v.x2) / 2 - this.width / 2) / z, ocy = ((v.y1 + v.y2) / 2 - this.height / 2) / z;
    let wx = this.camera.x + ocx, wy = this.camera.y + ocy;
    wx = vw >= this.worldWidth ? this.worldWidth / 2 : Math.max(vw / 2, Math.min(this.worldWidth - vw / 2, wx));
    const lo = -this._topPad, hi = this.worldHeight; // 위쪽은 맵 밖 숲(지평선)까지 조금 보이게
    wy = vh >= hi - lo ? (lo + hi) / 2 : Math.max(lo + vh / 2, Math.min(hi - vh / 2, wy));
    this.camera.x = wx - ocx; this.camera.y = wy - ocy;
  }

  // v27-47: 화면 좌표 → 월드 좌표 변환 (입력처리에서 사용)
  screenToWorld(sx, sy) {
    if (this.w3) return this.w3.pick(sx, sy);
    const g = -(window.CAM_YAW || 0), dx = sx - this.width / 2, dy = sy - this.height / 2; // 카메라 회전 역변환
    return {
      x: this.camera.x + (dx * Math.cos(g) - dy * Math.sin(g)) / this.camera.zoom,
      y: this.camera.y + (dx * Math.sin(g) + dy * Math.cos(g)) / this.camera.zoom,
    };
  }
  // 화면에서 드래그한 만큼 카메라 이동 (회전 반영)
  panBy(dx, dy) {
    if (this.w3) { const a = this.w3.pick(this.width / 2, this.height / 2), b = this.w3.pick(this.width / 2 - dx, this.height / 2 - dy); this.camera.x += b.x - a.x; this.camera.y += b.y - a.y; return; }
    const g = -(window.CAM_YAW || 0);
    this.camera.x -= (dx * Math.cos(g) - dy * Math.sin(g)) / this.camera.zoom;
    this.camera.y -= (dx * Math.sin(g) + dy * Math.cos(g)) / this.camera.zoom;
  }

  buildPaths() {
    // v27-47: 카메라 시스템 도입으로 월드 크기(worldWidth/Height) 기준으로 생성 (요청A).
    // 기존의 HUD/BAR 여백 개념은 필요 없음 - UI는 화면에 고정되고 월드는 카메라로 자유롭게 움직이며 봄.
    const rawPaths = this.currentMap.getPaths(this.worldWidth, this.worldHeight);
    this.paths = rawPaths;
    // v3.13 맵 소품(서 있는 나무·덤불·바위) - 유닛과 함께 깊이 정렬해서 그림
    const all = window.buildMapProps ? buildMapProps(this.worldWidth, this.worldHeight, this.currentMap).props : [];
    this.props = all.filter(p => p.dyn).map(p => ({ ...p, _prop: true }));
    this._staticProps = all.filter(p => !p.dyn); this._bgDirty = true;
  }
  buildTowerSlots() {
    // v27-47: 카메라 시스템 도입으로 월드 크기 기준으로 생성 (요청A)
    const rawSlots = this.currentMap.getSlots(this.worldWidth, this.worldHeight);
    const prevSlots = this.towerSlots;
    this.towerSlots = rawSlots.map((p, i) => {
      const prev = prevSlots && prevSlots[i];
      const slot = { x: p.x, y: p.y, occupied: !!(prev && prev.occupied), tower: (prev && prev.tower) || null };
      if (slot.tower) { slot.tower.x = slot.x; slot.tower.y = slot.y; }
      return slot;
    });
    // v27-43 버그수정: 확장부지로 만든 슬롯이 "타워가 이미 놓여있을 때만"(occupied) 보존되고 있었음.
    // 슬롯을 사왔는데 아직 타워를 안 놓은 상태로 존이 바뀌면(30/60/90웨이브) 그 슬롯 자체가 사라지고
    // 있었음 (요청1 - "슬롯 추가했는데 존 바뀌면 없어진다"는 문제의 진짜 원인). occupied 여부와 무관하게
    // 기본격자 밖의 슬롯은 전부 보존하도록 수정.
    if (prevSlots && prevSlots.length > rawSlots.length) {
      for (let i = rawSlots.length; i < prevSlots.length; i++) {
        if (prevSlots[i]) this.towerSlots.push(prevSlots[i]);
      }
    }
    this.assignTerrain();
  }

  // v6 지형 칸 배정 (길 비율 → 8구간 → 지역 지형 4종 ×2)
  assignTerrain() {
    const path = this.paths && this.paths[0];
    if (!path || path.length < 2) return;
    const defs = typeof MapDefs !== 'undefined' ? MapDefs : {}; // maps.js 최상위 const (window에 안 붙음)
    const mapId = Object.keys(defs).find(k => defs[k] === this.currentMap) || 'forest';
    const kinds = TERRAIN_BY_MAP[mapId] || TERRAIN_BY_MAP.forest;
    const cum = [0];
    for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
    const total = cum[cum.length - 1] || 1;
    // 칸마다 가장 가까운 길 위치(비율) → 비율 순으로 줄 세워 8묶음(칸 수 균등) → 지형 4종을 두 번씩
    const rs = this.towerSlots.map(s => {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < path.length; i++) { const d = (path[i].x - s.x) ** 2 + (path[i].y - s.y) ** 2; if (d < bd) { bd = d; bi = i; } }
      return { s, r: cum[bi] / total };
    }).sort((a, b) => a.r - b.r);
    const n = rs.length, groups = Array.from({ length: 8 }, () => []);
    rs.forEach((o, i) => { const g = Math.min(7, Math.floor(i * 8 / n)); o.s.terrain = kinds[g % 4]; groups[g].push(o.r); });
    // 물가 구간(적 감속) = 물가 묶음 칸들이 붙어 있는 길 비율 범위
    this._shoreSegs = [];
    groups.forEach((g, k) => { if (kinds[k % 4] === 'shore' && g.length) this._shoreSegs.push([Math.min(...g), Math.max(...g) + 0.02]); });
    if (window.applyTowerSynergies && this.towers) window.applyTowerSynergies(this.towers);
  }
  terrainAt(x, y) { for (const s of this.towerSlots) if (Math.abs(s.x - x) < 2 && Math.abs(s.y - y) < 2) return s.terrain || null; return null; }
  shoreMul(en) {
    if (!this._shoreSegs || !en.totalLen || en.def.type === 'water' || en.def.special === 'flying') return 1;
    const r = (en.distTraveled % en.totalLen) / en.totalLen;
    for (const [a, b] of this._shoreSegs) if (r >= a && r < b) return SHORE_SLOW;
    return 1;
  }

  // v8 발열: 멈췄다 바로 다시 켜면(창 열고 닫기·화면 전환) 예전 반복이 살아 있는 채로 새 반복이 하나 더 생겨 매 프레임 두 번 그리던 것 → 반복은 늘 하나만
  start() { this.running = true; this.lastTime = performance.now(); const tok = this._loopTok = (this._loopTok || 0) + 1; requestAnimationFrame(t=>this.loop(t, tok)); }
  stop() { this.running = false; }

  // v3.6 성능 측정: 계산(update)·그리기(draw) ms를 1초 평균/최대로 표시. 일시정지 메뉴에서 켬/끔
  setPerf(on) {
    this._perf = on; try { localStorage.setItem('pokemontd_perf', on ? '1' : '0'); } catch (_) {}
    let el = document.getElementById('perf-hud');
    if (!on) { el && el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'perf-hud'; document.getElementById('game-screen').appendChild(el); }
    this._pfAcc = { n: 0, u: 0, d: 0, uMax: 0, dMax: 0, t0: performance.now() };
  }
  _perfTick(u, d, ts) {
    const a = this._pfAcc; if (!a) return;
    a.n++; a.u += u; a.d += d; a.uMax = Math.max(a.uMax, u); a.dMax = Math.max(a.dMax, d);
    const span = ts - a.t0; if (span < 1000) return;
    const el = document.getElementById('perf-hud');
    if (el) el.textContent = `fps ${Math.round(a.n * 1000 / span)} · 계산 ${(a.u / a.n).toFixed(1)}ms(최대 ${a.uMax.toFixed(0)}) · 그리기 ${(a.d / a.n).toFixed(1)}ms(최대 ${a.dMax.toFixed(0)}) · 적 ${this.enemies.length} · 타워 ${this.towers.length} · 파티클 ${this.particles.length} · 배율 ${this._dpr}${this.powerSave ? ' · 절전' : ''}`;
    this._pfAcc = { n: 0, u: 0, d: 0, uMax: 0, dMax: 0, t0: ts };
  }

  loop(ts, tok) {
    if (!this.running || (tok !== undefined && tok !== this._loopTok && !HEAT_OFF)) return;
    // v3.4 절전 모드: 화면 갱신과 계산을 30fps로 (한 프레임 걸러 처리, 시간은 그대로 누적되니 게임 속도는 동일)
    if (this.powerSave) {
      // v8: 한 프레임 걸러가 아니라 시간으로 30fps (화면이 120Hz인 폰에선 '걸러'가 60fps가 돼 발열 그대로였음)
      if (PHONE_HEAT) { if (ts - (this._psLast || 0) < 31) { requestAnimationFrame(t=>this.loop(t, tok)); return; } this._psLast = ts; }
      else { this._psSkip = !this._psSkip; if (this._psSkip) { requestAnimationFrame(t=>this.loop(t, tok)); return; } }
    }
    const raw = Math.min((ts - this.lastTime) / 1000, this.powerSave ? 0.07 : 0.05);
    this.lastTime = ts;
    // v28: 서브스텝 시뮬레이션 (3배속 끊김의 근본수정, v27-62 복구) - 배속을 dt에 한 번에 곱하면
    // 한 프레임에 이동거리가 3배가 되어 뚝뚝 끊겨보임. 최대 1/50초 단위로 잘게 쪼개서 여러 번 실행.
    let total = raw * this.speedMul;
    // v8 2차: 관리 창(합성·스킬·강화·미션·현황)이 열려 있으면 시간 멈춤 — 화면은 계속 그림. 대전 중엔 끔(main.js에서 freezeOnPanels=false)
    const frozen = !!(this.freezeOnPanels && !(window.Versus && Versus.active) && document.querySelector(FREEZE_SEL));
    if (frozen) total = 0;
    if (frozen !== this._frozenShown) { this._frozenShown = frozen; document.getElementById('game-screen')?.classList.toggle('time-frozen', frozen); }
    // v4 히트스톱: 보스 처치 순간 아주 짧게 시간을 늦춰 '묵직한' 손맛 (실제 시간 기준, 게임 결과엔 영향 없음)
    if (this._hitStop > 0) { this._hitStop -= raw; total *= 0.08; }
    const MAX_STEP = this.enemies.length > 80 ? 1 / 30 : 1 / 50; // v3.3: 적이 많으면 계산 횟수 줄임
    let remaining = total;
    const _pf = this._perf, _t0 = _pf ? performance.now() : 0;
    while (remaining > 0.0001) {
      this.dt = Math.min(remaining, MAX_STEP);
      remaining -= this.dt;
      this._isLastSubstep = remaining <= 0.0001; // main.js의 UI 갱신은 마지막 서브스텝에서만
      try { this.update(); } catch (err) { this._logError('update', err); break; }
    }
    const _t1 = _pf ? performance.now() : 0;
    this.dt = total;
    // 유휴 절전: idle + 필드에 아무것도 없으면 렌더링 절반(≈30fps)
    const isQuiet = this.state === 'idle' && this.enemies.length === 0 &&
                    this.projectiles.length === 0 && this.particles.length === 0;
    this._frameSkip = (this._frameSkip || 0) + 1;
    if (!isQuiet || this._frameSkip % 2 === 0) {
      try { this.draw(); } catch (err) { this._logError('draw', err); this._ctxDirty = true; }
    }
    if (_pf) this._perfTick(_t1 - _t0, performance.now() - _t1, ts);
    requestAnimationFrame(t=>this.loop(t, tok));
  }

  // v3.3: 오류가 나도 게임 루프가 멈추지 않게 기록만 하고 계속 진행 (예전엔 한 번 오류로 화면이 얼어붙었음)
  _logError(where, err) {
    this._errCount = (this._errCount || 0) + 1;
    const msg = `${where}: ${err && err.message}`;
    if (!this._errLog) this._errLog = [];
    if (this._errLog.length < 8 && !this._errLog.includes(msg)) { this._errLog.push(msg); console.error('[게임 오류]', msg, err && err.stack);
      window.Leaderboard && Leaderboard.log('error', { where, msg: String(err && err.message).slice(0, 200), stack: String(err && err.stack || '').slice(0, 400), wave: this.currentWave }); }
  }

  update() {
    if (this.state !== 'wave' && this.state !== 'idle') return;
    this.gameTime = (this.gameTime || 0) + (this.dt || 0); // v6: 게임 시계(초) — 배속·시뮬에서도 '게임 1초' 기준이 되게 (보스 초당 상한·타겟 재탐색)

    // v27-11: 스폰 처리를 'wave' 상태 여부와 무관하게 항상 진행 (요청5 - 스킵해도 남은 몬스터가 계속 나오게)
    if (this.spawnQueue.length > 0) this.updateSpawn();

    if (this.state === 'wave') {
      // DP 재생
      this.deployPoints = Math.min(this.maxDeployPoints, this.deployPoints + this.deployRegenRate * this.dt);
      // 웨이브 제한시간 (시간 내 전멸 못 시키면 남은 적 수만큼 라이프 손실)
      this.waveTimeRemaining -= this.dt;
      this._waveElapsed = (this._waveElapsed || 0) + this.dt;
      // DOM 갱신은 초당 4회로 제한 (서브스텝마다 DOM을 건드리면 모바일 부담)
      this._timerUiAcc = (this._timerUiAcc || 0) + this.dt;
      if (this._timerUiAcc >= 0.25) {
        this._timerUiAcc = 0;
        this.onWaveTimerChange && this.onWaveTimerChange(Math.max(0, this.waveTimeRemaining), this.waveTimeLimit);
      }
      if (this.waveTimeRemaining <= 0) this.timeoutWave();
    }


    // 적 이동 (순환 트랙 - 더 이상 '도착'으로 라이프를 잃지 않음, 시간 내 처치해야 함)
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      try { e.update(this.dt); if (!isFinite(e.x) || !isFinite(e.y) || !isFinite(e.hp)) throw new Error('비정상 좌표/체력: ' + e.typeId); }
      catch (err) { this._logError('enemy', err); e.dead = true; e.reachedEnd = true; }
      if (e.dead) { this._onEnemyDie(e); this.enemies.splice(i,1); if (window.CARDS) CARDS.RULES.onDie(this, e); if (e._lastDraw && this.particles.length < 80) { if (window.KillFx && !/killfx=0/.test(location.search)) this.particles.push(new KillFx(e, this)); else if (window.DeathPop) this.particles.push(new DeathPop(e)); } } // v6 들불·쓰러짐 연출
    }
    if (window.CARDS) CARDS.RULES.tick(this, this.dt); // v6 웅덩이·과충전 시간

    // 보스 트래킹
    this.activeBoss = this.enemies.find(e => e.isBoss && !e.dead && !e.reachedEnd) || null;

    // 타워
    for (const t of this.towers) { try { t.update(this.dt, this.enemies, this); } catch (err) { this._dmgSrc = null; this._logError('tower ' + t._gachaId, err); t.cooldown = 1; } }
    // 영웅
    for (const h of this.heroes) { this._dmgSrc = h; try { h.update(this.dt, this); } catch (err) { this._logError('hero', err); } this._dmgSrc = null; }
    // 발사체
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      try { this.projectiles[i].update(this.dt); } catch (err) { this._logError('proj', err); this.projectiles[i].done = true; }
      if (this.projectiles[i].done) this.projectiles.splice(i,1);
    }
    // 파티클 캡
    const pCap = this.powerSave ? 80 : 150;
    if (this.particles.length > pCap) this.particles.splice(0, this.particles.length - pCap);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      try { this.particles[i].update(this.dt); } catch (err) { this.particles[i].dead = true; }
      if (this.particles[i].dead) this.particles.splice(i,1);
    }

    // 웨이브 클리어
    if (this.state === 'wave' && this.spawnQueue.length === 0 && this.activeSpawns <= 0 && this.enemies.length === 0) {
      this.waveCleared();
    }

    // ===== v27: 엔드리스 - 필드 누적 몬스터 수로 게임오버 판정 =====
    if (this.endless && (this.state === 'wave' || this.state === 'idle')) {
      let count = this.enemies.length;
      // v8 보스 분노: 못 잡은 보스는 화날 때마다 필드 몬스터 여러 마리만큼 무게가 붙음 (한 번 놓쳤다고 바로 지지는 않지만 오래 두면 위험)
      if (window.BOSS_RAGE && BOSS_RAGE.on && this.activeBoss) for (const b of this.enemies) if (b._bossRage && !b.dead) count += b._bossRage * BOSS_RAGE.weight;
      this.fieldCountWeighted = count;
      this._peakFieldCount = Math.max(this._peakFieldCount || 0, count); // v27-5: 위험보너스용 (item D)
      // v27-24: 필드 안정 보너스 완전 제거함 (요청) - 게임 시작 전 idle 상태에서도 계속 발동돼서
      // 가만히 놔둬도 골드가 쌓이는 문제가 있었음.
      for (const lvl of this.fieldWarnLevels) {
        if (count >= lvl && !this._fieldWarnFired[lvl]) {
          this._fieldWarnFired[lvl] = true;
          this.onFieldWarning && this.onFieldWarning(count, lvl);
        }
        if (count < lvl - 5) this._fieldWarnFired[lvl] = false;
      }
      if (count >= this.fieldGameOverAt) this.triggerGameOver();
    }

    if (this.shakeTimer > 0) this.shakeTimer -= this.dt;
  }

  // v3.2: 실제로 들어간 데미지·처치를 출처별로 집계 (MVP·결과 화면용). 출처: 타워(_gachaId) / 영웅 / 기타
  _recordDmg(src, dmg) {
    const k = !src ? 'other' : src._gachaId || (src.def && src.id && !src._gachaId ? 'hero' : 'other');
    const s = this._dmgStats || (this._dmgStats = {});
    const r = s[k] || (s[k] = { dmg: 0, kills: 0 });
    r.dmg += dmg;
    if (k !== 'hero' && k !== 'other') { const t = this._towerDamageStats || (this._towerDamageStats = {}); t[k] = (t[k] || 0) + dmg; }
  }
  _recordKill(src) {
    const k = !src ? 'other' : src._gachaId || (src.def && src.id && !src._gachaId ? 'hero' : 'other');
    const s = this._dmgStats || (this._dmgStats = {});
    (s[k] || (s[k] = { dmg: 0, kills: 0 })).kills++;
    for (const h of this.heroes || []) h.onKill && h.onKill(src, this); // 스킬트리: 정전기·연쇄 반응
  }

  _onEnemyDie(enemy) {
    if (enemy._elite === 'gold') {
      this.onEliteKill && this.onEliteKill(enemy);
      // v27-16: 골드 엘리트 고유 기믹 (요청4) - 처치시 주변 적에게 폭발 데미지 (클러스터 정리 보상)
      const novaDmg = 25 + this.pw * 0.8;
      let hitCount = 0;
      for (const e2 of this.enemies) {
        if (e2 === enemy || e2.dead || e2.reachedEnd) continue;
        if (Math.hypot(e2.x - enemy.x, e2.y - enemy.y) <= 90) { e2.takeDamage(novaDmg, 'special'); hitCount++; }
      }
      if (hitCount > 0) {
        if (window.AoeBurst) this.particles.push(new AoeBurst(enemy.x, enemy.y, 90, '#ffc24b'));
        this.spawnFloatingText(`골드 엘리트 폭발! ${hitCount}마리 추가타격`, enemy.x, enemy.y - 45, '#ffc24b');
      }
    }
    if (enemy._isKing) this.onKingDefeated && this.onKingDefeated();
    if (enemy.isBoss && window.app && app._cardsBossKill) app._cardsBossKill(); // 카드 '보스 사냥꾼' → 달인
    // v28 (설계서 §5): 킬 골드가 웨이브에 따라 성장 (기본보상 × (1 + 웨이브/30))
    let baseReward = Math.max(1, Math.round(enemy.reward * (1.5 + this.pw / 20))); // v3.0: 처치 골드 상향 (웨이브10 기준 ×1.33→×2.0)
    if (this._vsGoldMul) baseReward = Math.round(baseReward * this._vsGoldMul); // v3.17 대전 배율 (반올림 뒤에 곱해야 초반 1~2골드 몹에도 적용됨)
    const traitGoldMul = this._runTrait?.key === 'goldBoom' ? 1.2 : 1;
    const effectiveGoldMul = this._globalGoldMul * (this._heroKillGoldMul || 1) * (this._goldenTimeActive ? this._goldenTimeGoldMul : 1) * traitGoldMul;
    const bonus = Math.floor(baseReward * (effectiveGoldMul - 1));
    // v27-16: 현상금 몬스터 보너스 (요청2)
    let bountyBonus = 0;
    if (enemy._bounty) { bountyBonus = 40 + Math.round(this.pw * 1.5); this.spawnFloatingText(`현상금 +${bountyBonus}g!`, enemy.x, enemy.y - 30, '#ffc24b'); }
    this.addGold(baseReward + bonus + bountyBonus);
    this.spawnFloatingText(`+${baseReward + bonus}g`, enemy.x, enemy.y - 10, '#ffc24b');

    // v27-4: 점수 공식 (item 13,19) - 생존이 지배적, 킬은 보너스 수준
    // 일반킬 1-3(엘리트는 조금 더), 미니보스 25, 일반보스 80, 왕 120
    let killScore = 1;
    if (enemy._isKing) killScore = 200; // v27-42: 스킵 대비 정면승부 보상 강화 (120→200)
    else if (enemy.isBoss) killScore = 150; // 80→150
    else if (enemy._elite) killScore = enemy._elite === 'gold' ? 5 : 3;
    else killScore = enemy.def?.special ? 2 : 1; // 기믹 있는 몹은 조금 더
    this.killScore = (this.killScore || 0) + killScore;
    this.score = Math.round(this.currentWave * 12 + this.killScore);
    this.onScoreChange && this.onScoreChange(this.score);

    // 영웅 경험치
    for (const h of this.heroes) {
      h.gainExp(enemy.reward * 0.5, this);
    }
  }

  // ===== SPAWN =====
  startWave(waveData, timeLimit) {
    if (this.state !== 'idle') return false;
    if (this._waveCountMul && this._waveCountMul < 1) { // 대전: 40초 웨이브에 맞게 일반 몹 수를 줄임 (보스·왕은 그대로)
      const keep = this._waveCountMul; let acc = 0;
      waveData = waveData.filter(it => { if (it.bossTier || it.isKing) return true; acc += keep; if (acc >= 1) { acc -= 1; return true; } return false; });
    }
    this.currentWave++;
    this.state = 'wave';
    // v27-14 버그수정: 연속 스킵하면 이월 큐가 계속 쌓여서, 나중에 한꺼번에 몰아서 스폰되며
    // 필드 누적수가 갑자기 확 튀는 문제가 있었음 (요청4). 백로그 상한을 둬서 너무 많이 쌓이지 않게 함.
    const carryOver = this.spawnQueue.length;
    if (carryOver > 0) {
      const offset = this.spawnTimer;
      let merged = this.spawnQueue.concat(waveData.map(item => ({ ...item, delay: item.delay + offset + 2 })));
      // v27-20: 백로그 상한을 완전히 제거 (요청3) - 예전엔 70개 넘으면 "곧 나올 것"들이 통째로 삭제돼서
      // 스킵을 아무리 많이 해도 결국 몬스터 상당수가 영원히 안 나오는 사실상 무료스킵이 되고 있었음.
      // 이제 몇 번을 스킵하든 큐에 있는 몬스터는 전부 나중에라도 반드시 나옵니다 (밀린 만큼 필드가 위험해짐 - 의도된 페널티).
      // v28: 삭제 없이 + 최소 간격 강제 (v27-61 복구) - 밀린 큐가 동시에 '스폰 가능' 상태가 되어
      // 한꺼번에 쏟아지며 게임오버되던 문제 방지. 아무리 밀려도 0.12초 간격보다 촘촘해지지 않음.
      merged.sort((a, b) => a.delay - b.delay);
      const MIN_GAP = 0.12;
      for (let i = 1; i < merged.length; i++) {
        if (merged[i].delay < merged[i-1].delay + MIN_GAP) merged[i].delay = merged[i-1].delay + MIN_GAP;
      }
      this.spawnQueue = merged;
    } else {
      this.spawnQueue = [...waveData];
      this.spawnTimer = 0;
    }
    this.activeSpawns = this.spawnQueue.length;
    this._waveElapsed = 0;
    this._shopWaveUses = {}; // v28: 상점 웨이브당 사용 횟수 초기화
    if (window.CARDS) CARDS.RULES.onWaveStart(this); // v6 규칙 카드 (과충전·예지·터줏대감)
    this.waveTimeRemaining = timeLimit || this.waveTimeLimit;
    this._waveLimitNow = this.waveTimeRemaining; // 빠른 정리 판정용
    this.onWaveChange && this.onWaveChange(this.currentWave, this.totalWaves);
    this.onWaveTimerChange && this.onWaveTimerChange(this.waveTimeRemaining, this.waveTimeRemaining);
    this.onStateChange && this.onStateChange('wave');
    return true;
  }

  // v27: 시간 초과 - 페널티 없이 자동으로 다음 웨이브 진행. 살아남은 적은 필드에 그대로 남아 누적됨(필드 누적 게임오버 판정용)
  // v27-11: 시간 초과/스킵 - 페널티는 없지만, 요청5에 따라 아직 안 나온 몬스터를 그냥 삭제하지 않고
  // 백그라운드에서 계속 스폰되도록 큐를 유지함 (스킵이 "물량을 통째로 씹고 진행"하는 공짜 스킵이 되지 않게)
  timeoutWave() {
    if (this.state !== 'wave') return;
    this.state = 'idle';
    this._payInterest(false); // v28: 시간초과/스킵으로 넘어가도 이자는 지급 (웨이브 보너스는 없음)
    this.onWaveTimerChange && this.onWaveTimerChange(0, this.waveTimeLimit);
    this.onWaveTimeout && this.onWaveTimeout(0, this.enemies.length);
    this.onWaveComplete && this.onWaveComplete(this.currentWave, 0, true);
    this._debtTick();
    if (!this.endless && this.currentWave >= this.totalWaves) this.triggerVictory();
    else this.onStateChange && this.onStateChange('idle');
  }

  updateSpawn() {
    this.spawnTimer += this.dt;
    // v27-25: 한꺼번에 밀려있던 스폰이 단일 프레임에 전부 처리되면 순간 버벅임(스터터)을 유발할 수 있어
    // 프레임당 스폰 처리 개수에 상한을 둠 (요청3 - 안정성). 나머지는 다음 프레임에 이어서 처리되므로
    // 몬스터가 사라지지는 않고, 아주 살짝(수 프레임) 늦게 나오는 정도의 차이만 생김.
    let spawnedThisFrame = 0;
    const MAX_SPAWN_PER_FRAME = 15;
    while (this.spawnQueue.length > 0 && this.spawnTimer >= this.spawnQueue[0].delay && spawnedThisFrame < MAX_SPAWN_PER_FRAME) {
      const item = this.spawnQueue.shift();
      this._spawnEnemy(item);
      spawnedThisFrame++;
    }
  }

  _spawnEnemy(item) {
    const pathIdx = item.pathIdx !== undefined ? item.pathIdx : 0;
    const path = this.paths[pathIdx] || this.paths[0];
    const enemy = new Enemy(item.type, path, this);

    // v27-5: 웨이브 진행에 따른 연속 체력 스케일링 (기존엔 티어 전환/사이클 외엔 몹 자체 체력이 안 늘었음)
    // v27-11: 90웨이브 이후(왕 처치 후 무한강화) 체력 스케일링을 훨씬 가파르게 - 기존엔 웨이브 220에서도
    // 3.94배 수준이라 계속 도배해서 잡을 수 있었음. 이제 90 이후로는 복합 성장으로 훨씬 위협적이게.
    // v28 (설계서 §2): 몹 체력을 플레이어 화력과 같은 모양(지수)으로. 기존엔 90웨이브까지 선형(+1.4%)이라
    // 곱연산으로 성장하는 타워 화력을 못 따라가서 "너무 쉬워지는" 근본 원인이었음.
    // 초반(5웨이브까지)은 기존과 동일하게 유지 - 1~2성 구간의 아슬아슬함은 그대로.
    if (!item.isKing && !item.bossTier) {
      const pw = this.pw;
      let waveHpMul = Math.pow(1.045, Math.max(0, pw - 5));
      if (pw > 90) waveHpMul *= Math.pow(1.06, pw - 90) / Math.pow(1.045, pw - 90); // v3.8: 1.07→1.06 (후반 갑자기 끝나는 절벽 완화)
      if (this._runTrait?.key === 'swarm') waveHpMul *= 0.88;
      if (this.currentWave > 14 && this.currentWave <= RUN_WAVES && !item.isKing) waveHpMul *= 1 + (this.currentWave - 14) * 0.07; // v6 후반 긴장 유지: 15웨이브부터 웨이브당 +7% (24웨이브 ×1.7, 시뮬상 후반 필드가 거의 비어서)
      enemy.maxHp = Math.round(enemy.maxHp * waveHpMul);
      enemy.hp = enemy.maxHp;
    }
    // v28: 방어력 (타격당 고정 차감) - 등급 격차를 실제로 체감되게 만드는 핵심 장치
    enemy.armor = Math.floor(this.pw / 6);
    // v6: 일반 몹 킬 골드·경험치는 줄어든 마릿수만큼 보전 (보스는 따로)
    if (!item.isKing && !item.bossTier) enemy.reward = enemy.reward * paceKillMul(this.currentWave);

    // v27-5: 이벤트웨이브 배율 (요청: 초반 다채로움) - 왕/보스는 제외
    if (!item.isKing && !item.bossTier) {
      if (this._waveSpeedMul !== 1) enemy.speed *= this._waveSpeedMul;
      if (this._waveHpMul !== 1) { enemy.maxHp = Math.round(enemy.maxHp * this._waveHpMul); enemy.hp = enemy.maxHp; }
    }

    // 난이도 배율
    const dm = DifficultyMods[this.difficulty] || DifficultyMods.normal;
    if (dm.hpMul !== 1) { enemy.maxHp = Math.max(1, Math.round(enemy.maxHp * dm.hpMul)); enemy.hp = enemy.maxHp; }
    if (dm.speedMul !== 1) enemy.speed *= dm.speedMul;
    if (dm.rewardMul !== 1) enemy.reward = Math.max(1, Math.round(enemy.reward * dm.rewardMul));

    // v27-4: 90웨이브 왕(King) - 일반 보스보다 훨씬 강력, 고유 표식
    if (item.isKing) {
      enemy.maxHp = Math.round(enemy.maxHp * (this.currentWave <= RUN_WAVES ? 12 : 60)); // v6: 원정 왕 ×12 (×60은 4웨이브, ×25도 2~3웨이브 걸림 — 왕 웨이브 60초 안에 끝나게, 시뮬)
      enemy.hp = enemy.maxHp;
      enemy.reward = Math.round(enemy.reward * 40);
      enemy.isBoss = true;
      enemy._isKing = true;
      enemy._spawnGraceTimer = 8; // v27-35: 유예기간도 연장
    }

    // v27: 수동 보스소환 등급 배율 (1~5단계, 너무 약해서 순삭당하던 문제 수정)
    if (item.summoned) enemy._summoned = true; // v8 보스 분노: 직접 소환한 보스는 잡을 시간을 조금 더 줌
    if (item.megaDrop || item.isKing) enemy._megaDrop = true; // v3.2: 20웨이브 보스·왕 → 메가스톤 확률 드롭
    if (item.bossTier) {
      enemy.maxHp = Math.round(enemy.maxHp * item.hpMul);
      enemy.hp = enemy.maxHp;
      enemy.reward = Math.round(enemy.reward * item.rewardMul);
      enemy._bossTier = item.bossTier;
      enemy.isBoss = true;
      // v27-34: 보스 스폰 유예기간 (요청 - 원인이 뭐든 결과적으로 3초컷 자체를 막기 위한 안전장치)
      // 등장 후 5초간은 받는 피해가 60%로 감소, 이후 서서히 정상으로 회복. 최소 생존시간을 보장함.
      enemy._spawnGraceTimer = 7;
    }

    // v3.5: 카드 1장당 몬스터 적응 (체력 +4%) - 카드로 너무 쉬워지는 것 방지
    if (this._cardCount) { enemy.maxHp = Math.round(enemy.maxHp * Math.pow(1.04, this._cardCount)); enemy.hp = enemy.maxHp; }

    // 엘리트 변형 (10% 확률, 수동소환 보스는 제외)
    const eliteChance = this._runTrait?.key === 'eliteEra' ? 0.20 : 0.10;
    if (!enemy.isBoss && Math.random() < eliteChance) {
      enemy._elite = Math.random() < 0.15 ? 'gold' : 'silver';
      const mul = enemy._elite === 'gold' ? 2.2 : 1.5;
      enemy.maxHp = Math.floor(enemy.maxHp * mul);
      enemy.hp = enemy.maxHp;
      enemy.speed *= (enemy._elite === 'gold' ? 1.3 : 1.15);
      enemy.reward = Math.floor(enemy.reward * (enemy._elite === 'gold' ? 2.5 : 1.8));
    }

    // v27-4: 왕(90웨이브) 처치 후 무한강화 구간 - 20웨이브마다 새로운 능력 순차 추가 (item 10)
    if (!enemy.isBoss && this.pw > 90) {
      const postKing = this.pw - 90;
      if (postKing >= 20 && Math.random() < 0.18) {
        // 1단계(110웨이브+): 방어막 (기존 뮤츠 방어막 시스템 재사용)
        enemy.shieldActive = true;
        enemy.shieldHp = Math.round(enemy.maxHp * 0.25);
      }
      if (postKing >= 40 && Math.random() < 0.15) {
        // 2단계(130웨이브+): 재생 (기존 라프라스 regen 시스템 재사용, 공유 def 오염 방지 위해 클론)
        enemy.def = { ...enemy.def, special: 'regen', regenRate: enemy.maxHp * 0.01 };
      }
      if (postKing >= 60) {
        // 3단계(150웨이브+): 전체 이동속도 +20%
        enemy.speed *= 1.2;
      }
    }

    if (!enemy.isBoss && !enemy._elite && Math.random() < AFFIX_CHANCE) { // v6 새 적 행동
      const open = ENEMY_AFFIX.filter(a => this.currentWave >= a.debut);
      if (open.length) { const a = open[Math.floor(Math.random() * open.length)]; enemy._affix = a.k; enemy._affixColor = a.color; }
    }
    if (window.CARDS) CARDS.RULES.onSpawn(this, enemy); // v6 예지 표식
    this.enemies.push(enemy);
    this.activeSpawns--;
    if (enemy.isBoss) this.onBossAppear && this.onBossAppear(enemy);
  }

  waveCleared() {
    this.state = 'idle';
    // v28 (설계서 §5): 웨이브 클리어 보너스 10 + 웨이브×1.5 (최대 150). 위험보너스는 이자와 역할이
    // 겹쳐서 제거 (단순화).
    let bonus = Math.round(Math.min(220, Math.round(25 + this.pw * 3)) * paceMul(this.currentWave) * this._waveBonusTotal() * this._debtMul() * (this._vsGoldMul || 1)); // v3.0: 10+1.5w→25+3w · v3.5 카드 · v3.17 대전 배율
    if (this._nextWaveGoldMul) { bonus = Math.round(bonus * this._nextWaveGoldMul); this._nextWaveGoldMul = null; }
    this._peakFieldCount = 0;
    this.addGold(bonus);
    const interest = this._payInterest(true);
    this.score = Math.round(this.currentWave * 12 + (this.killScore || 0));
    this.onScoreChange && this.onScoreChange(this.score);
    this.onWaveComplete && this.onWaveComplete(this.currentWave, bonus + interest, false);
    this._debtTick();
    if (!this.endless && this.currentWave >= this.totalWaves) this.triggerVictory();
    else this.onStateChange && this.onStateChange('idle');
  }

  // v28: 이자 (설계서 §5) - 웨이브가 끝날 때 보유 골드 10당 1골드, 상한 30(+영웅 보너스, 최대 45).
  // "지금 뽑을까, 모아서 이자 받을까"를 매 웨이브 고민하게 만드는 장치. 클리어/시간초과 둘 다 지급.
  // 카드 '외상': 지금 웨이브 수입(클리어 보너스 + 이자) 추정
  _waveIncomeEstimate() {
    const bonus = Math.min(220, Math.round(25 + this.pw * 3)) * paceMul(this.currentWave) * this._waveBonusTotal(true) * (this._vsGoldMul || 1);
    const cc = this._cardMods ? this._cardMods.interestCap : 0;
    const cap = Math.min(45 + (this._interestCeilBonus || 0) + cc, 30 + (this._interestCapBonus || 0) + cc);
    return bonus + Math.min(cap, Math.floor(this.gold / 10)) * paceMul(this.currentWave);
  }
  _debtMul() { return (this._debtWaves || 0) > 0 ? 0.4 : 1; }
  _debtTick() { if ((this._debtWaves || 0) > 0) this._debtWaves--; }

  // 웨이브 클리어 보너스 증가(황금 정원·빠른 정리·카드)는 전부 더해서 최대 +150%
  _waveBonusTotal(quiet) {
    const fast = !quiet && this._fastClearBonus && (this._waveElapsed || 0) <= (this._waveLimitNow || this.waveTimeLimit) / 2 ? this._fastClearBonus : 0;
    if (fast && !quiet) this.spawnFloatingText && this.spawnFloatingText(`빠른 정리! 보너스 +${Math.round(fast * 100)}%`, this.camera.x, this.camera.y - (this.height/2 - 140)/this.camera.zoom, '#ffc24b');
    const add = ((this._waveBonusMul || 1) - 1) + fast + ((this._cardMods ? this._cardMods.waveGold : 1) - 1);
    return 1 + Math.min(1.5, add);
  }

  _payInterest(cleared) {
    // 스킵 연타로 이자만 빼먹는 것 방지: 시간초과/스킵은 웨이브가 20초 이상 진행됐을 때만 지급
    if (!cleared && (this._waveElapsed || 0) < 20) return 0;
    const cc = this._cardMods ? this._cardMods.interestCap : 0; // v3.5 카드 '저축왕'
    const cap = Math.min(45 + (this._interestCeilBonus || 0) + cc, 30 + (this._interestCapBonus || 0) + cc); // 토게피 '저축'은 끝값도 +15
    const interest = Math.round(Math.min(cap, Math.floor(this.gold / 10)) * paceMul(this.currentWave) * this._debtMul()); // v6 웨이브 수 압축 보전 · 외상
    if (interest > 0) {
      this.gold = Math.round(this.gold + interest); // 이자는 골드 배율(토게피 등) 미적용
      this.onGoldChange && this.onGoldChange(this.gold);
      this.spawnFloatingText(`이자 +${interest}g`, this.camera.x, this.camera.y - (this.height/2 - 110)/this.camera.zoom, '#34d399');
    }
    return interest;
  }

  // ===== GOLD / LIVES =====
  addGold(n) {
    // v27-49 버그수정: 토게피의 골드보너스가 설정만 되고 실제 골드 계산에 전혀 반영이 안 되고
    // 있었음(요청4 - 영웅 밸런스 재검토 중 발견). 여기서 실제로 곱해지도록 연결.
    const mul = this._togepiGoldMul || 1;
    this.gold = Math.round(this.gold + n * mul);
    this.onGoldChange && this.onGoldChange(this.gold);
  } // v27-27: 부동소수점 오차 누적 방지 (요청: 833.300000000001 표시버그)
  spendGold(n) { if (this.gold < n) return false; this.gold = Math.round(this.gold - n); this.onGoldChange && this.onGoldChange(this.gold); return true; }
  loseLife(n=1) {
    this.lives = Math.max(0, this.lives - n);
    this.onLivesChange && this.onLivesChange(this.lives);
    this.shakeTimer = 0.35; this.shakeAmt = 7;
    this.particles.push(new RedFlash(this.width, this.height));
    if (this.lives <= 0) this.triggerGameOver();
  }
  triggerGameOver() {
    this.state = 'gameover';
    // v27-18: 사망 서사 (요청F) - 게임오버 시점에 필드에 가장 많던 적 종류를 기록
    const counts = {};
    for (const e of this.enemies) {
      if (e.dead) continue;
      counts[e.name] = (counts[e.name] || 0) + 1;
    }
    let topName = null, topCount = 0;
    for (const name in counts) { if (counts[name] > topCount) { topCount = counts[name]; topName = name; } }
    this._deathCause = topName ? { name: topName, count: topCount } : null;
    this.onGameOver && this.onGameOver();
  }

  // v27: 존(맵) 전환 - 기존 타워는 절대좌표 유지로 그대로 남음
  switchZone(mapId, zoneIdx) {
    this.currentMap = MapDefs[mapId];
    this.buildPaths();
    this.buildTowerSlots();
    this._bgDirty = true;
    this._rebuild3D();
    this.onZoneChange && this.onZoneChange(zoneIdx, mapId);
  }
  triggerVictory() {
    this.state = 'victory';
    const stars = this.lives >= 15 ? 3 : this.lives >= 8 ? 2 : 1;
    this.onVictory && this.onVictory(stars);
  }

  // ===== TOWER =====
  placeTower(TowerClass, slotIdx) {
    const slot = this.towerSlots[slotIdx];
    if (!slot || slot.occupied) return false;
    const t = new TowerClass(slot.x, slot.y);
    if (!this.spendGold(t.cost)) return false;
    slot.occupied = true; slot.tower = t; t._placedWave = this.currentWave;
    this.towers.push(t);
    if (window.applyTowerSynergies) window.applyTowerSynergies(this.towers);
    this.spawnHitParticle(slot.x, slot.y, '#6aa8ff');
    return true;
  }
  hitStop(sec) { this._hitStop = Math.max(this._hitStop || 0, sec); }

  sellTower(slotIdx) {
    const slot = this.towerSlots[slotIdx];
    if (!slot || !slot.occupied) return;
    window.GameAudio && GameAudio.sfx.play('sell');
    const t = slot.tower;
    // v27-46 버그수정: totalSpent가 초기화만 되고 어디서도 증가하지 않아서 판매 환불이 항상 0골드였음
    // (요청8 - "1성/2성 팔았을 때 돈이 너무 적게 들어오는지 체크해봐" → 사실은 0원이었음).
    // 정확한 지출 이력 추적 대신, 신뢰성 있는 등급 기반 고정 판매가로 교체.
    const refund = window.towerSellValue ? towerSellValue(t, this) : 40; // v3.9 히든·★ 반영 · 재활용
    this.addGold(refund);
    this.spawnFloatingText(`+${refund}g`, slot.x, slot.y, '#34d399');
    this.towers = this.towers.filter(x=>x!==t);
    slot.occupied = false; slot.tower = null;
    if (window.applyTowerSynergies) window.applyTowerSynergies(this.towers);
  }

  // ===== FX =====
  // v3.3 발열 최적화: 화면이 바쁠 때(파티클 많음)는 데미지 숫자·튀는 불꽃을 생략 - 중요한 안내(life 지정 X 큰 글씨)는 유지
  // v7 피해 숫자: 좌우 흔들림 없이 놓고, 이미 떠 있는 다른 피해 숫자와 겹치면 그 위로 비켜 감(최대 4번), 그래도 겹치면 작은 숫자는 생략
  spawnDmgText(text, x, y, color, opts={}) {
    if (this.particles.length > 70) return null;
    const ft = new FloatingText(text, x, y, color, opts); ft.x = x; ft._dmg = true;
    // 화면 좌표로 비교 (3D에선 바닥 투영 + 글자 배율 s)
    const W3 = this.w3, box = t => { if (!W3) return { x: t.x, y: t.y, w: t.text.length * t.fontSize * 0.6, h: t.fontSize * 0.95 }; const p = W3.project(t.x, t.y); return { x: p.x, y: p.y, w: t.text.length * t.fontSize * 0.6 * p.s, h: t.fontSize * 0.95 * p.s * W3.groundK }; };
    for (let k = 0; k < 6; k++) {
      const B = box(ft); let hit = null;
      for (const p of this.particles) { if (!p._dmg || p.dead) continue; const A = box(p); if (Math.abs(A.x - B.x) < (A.w + B.w) * 0.58 + 6 && Math.abs(A.y - B.y) < (A.h + B.h) * 0.55) { hit = A; break; } }
      if (!hit) { this.particles.push(ft); return ft; }
      if (k === 5) break;
      const need = (hit.y - (hit.h + B.h) * 0.55 - 1) - B.y; // 화면에서 위로 올릴 픽셀(음수)
      const per = W3 ? Math.max(0.2, B.h / (ft.fontSize * 0.95)) : 1; // 세계 1단위당 화면 픽셀(세로)
      ft.y += need / per;
    }
    if (opts.fontSize >= 12 || text.length > 5) { this.particles.push(ft); return ft; } // 큰 숫자·글자는 그래도 보임
    return null;
  }
  spawnFloatingText(text, x, y, color, opts={}) { if (text === '크리!') return void this.spawnDmgText(text, x, y, color, { fontSize: 12, life: 0.6 }); if (opts.life && opts.life <= 0.6 && this.particles.length > 70) return; this.particles.push(new FloatingText(text,x,y,color,opts)); }
  spawnHitParticle(x, y, color) {
    const ty = this._dmgSrc && this._dmgSrc.def && this._dmgSrc.def.type; // v6 타입별 명중 이펙트·소리
    const sh = ty && window.FXSheets && FXSheets.get(ty, 'hit');
    if (sh) { if (this.particles.length < 90) this.particles.push(new SheetFx(x, y, sh)); this.onHitSound && this.onHitSound(ty); return; } if (this.particles.length < 90) { const n = this.particles.length > 40 ? 1 : 3; for (let i=0;i<n;i++) this.particles.push(new Spark(x,y,color)); } this.onHitSound && this.onHitSound(ty); }
  triggerScreenShake(amt=5, dur=0.2) { this.shakeAmt=amt; this.shakeTimer=dur; }

  // ===== DRAW =====
  draw() {
    if (this.w3) return this._draw3D();
    const ctx = this.ctx;
    // v3.3: 지난 프레임에 그리기 오류가 있었으면 캔버스 상태(저장 스택·투명도·변환)를 완전히 초기화
    if (this._ctxDirty) { this._ctxDirty = false; this.canvas.width = this.canvas.width; }
    ctx.save();
    ctx.fillStyle = (this.currentMap && this.currentMap.bgColor) || '#1f3a14'; ctx.fillRect(0, 0, this.width, this.height); // 회전으로 드러나는 모서리
    // v27-47: 카메라 변환 (요청A) - 이 시점부터 그리는 모든 것은 "월드 좌표"로 취급되어
    // 카메라 위치/줌에 따라 화면에 매핑됨. 개별 draw() 메서드들은 전혀 몰라도 됨.
    ctx.translate(this.width / 2, this.height / 2);
    ctx.rotate(window.CAM_YAW || 0); // v3.13 3/4 시점 회전
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);
    if (this.shakeTimer > 0) {
      const s = (this.shakeTimer/0.35)*this.shakeAmt;
      ctx.translate((Math.random()-0.5)*s, (Math.random()-0.5)*s);
    }

    this._drawBgCached(ctx); // v28: 경로(drawPaths)는 정적이라 배경 캐시에 함께 구움 (매 프레임 X)
    this.drawSlots(ctx);

    // v28: 뷰포트 컬링 (v27-62 복구) - 카메라 밖 개체는 안 그림
    const cullMargin = 80;
    const viewHalfW = this.width / 2 / this.camera.zoom * 1.25 + cullMargin; // 회전·원근 여유
    const viewHalfH = this.height / 2 / this.camera.zoom * 1.25 + cullMargin;
    const cx = this.camera.x, cy = this.camera.y;
    const inView = (o) => Math.abs(o.x - cx) <= viewHalfW && Math.abs(o.y - cy) <= viewHalfH;

    const safe = (o) => { ctx.save(); try { o.draw(ctx); } catch (err) { this._logError('draw ' + (o._gachaId || o.typeId || o.constructor.name), err); this._ctxDirty = true; } ctx.restore(); };
    // v3.13 3/4 시점: 소품·타워·영웅·적을 화면상 깊이(회전 반영한 발끝 y) 순으로 한 번에 그림 → 앞 덤불이 뒤 적을 가림
    const yaw = window.CAM_YAW || 0, sY = Math.sin(yaw), cY = Math.cos(yaw);
    const up = (o) => { ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(-yaw); ctx.translate(-o.x, -o.y); safe(o); ctx.restore(); };
    const L = this._drawList || (this._drawList = []); L.length = 0;
    const push = (o, foot) => { o._dk = o.x * sY + (o.y + foot) * cY; L.push(o); };
    for (const p of (this.props || [])) if (inView(p)) push(p, 0);
    for (const t of this.towers) if (inView(t)) push(t, 12);
    for (const h of this.heroes) push(h, 16);
    for (const e of this.enemies) if (inView(e)) push(e, (e.size || 14) * 0.7);
    L.sort((a, b) => a._dk - b._dk);
    for (const o of L) { if (o._prop) this._drawProp(ctx, o); else up(o); }

    for (const p of this.projectiles) if (inView(p)) safe(p);
    // v27-47: RedFlash(전체화면 빨간 비네트)는 스크린 좌표 기준이라 카메라 변환 밖에서 그려야 함
    // (안에서 그리면 카메라 위치/줌에 따라 화면을 제대로 못 덮는 버그가 생김)
    for (const p of this.particles) if (!(p instanceof RedFlash) && (p.x === undefined || inView(p))) safe(p);

    if (this.selectedTower) this._drawRange(ctx, this.selectedTower);
    for (const c of this._skillAreasNow()) this._drawSkillArea(ctx, c);
    if (this.selectedSlotIdx !== null && this.selectedTowerType) this._drawPreview(ctx);

    ctx.restore();
    this._drawHaze(ctx); // v3.13 먼 쪽(오른쪽 위) 대기 원근
    if (this._backdrop) { const show = this.camera.zoom <= (this.minZoom || 0) * 1.12 ? '1' : '0'; if (this._backdrop.style.opacity !== show) this._backdrop.style.opacity = show; } // 확대하면 지평선 숲 숨김(가장자리 판을 가리지 않게)

    // 화면 고정 이펙트 (카메라 변환 영향 안 받음)
    for (const p of this.particles) if (p instanceof RedFlash) p.draw(ctx);

    // v27-47: 보스 HP바는 화면 상단 고정 UI라서 카메라 변환 밖(화면좌표)에서 그림
    if (this.activeBoss) this._drawBossBar(ctx);
  }

  // v3.13 지평선 숲: 기울어진 판의 먼 가장자리(위·오른쪽) 바로 뒤에 안개 낀 큰 나무들을 화면 좌표로 1회 그림
  //   (판 위에 세우면 캔버스 끝에서 잘리므로 판 뒤 별도 캔버스에). 맵 바뀔 때·이미지 로드 때만 다시 그림.
  _drawBackdrop() {
    const host = this.canvas.parentElement; if (!host || !window.tiltForward || !window.propImg) return;
    let bd = this._backdrop;
    if (!bd) { bd = this._backdrop = document.createElement('canvas'); bd.id = 'game-backdrop'; bd.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;transition:opacity .35s;'; this.canvas.after(bd); } // 판 앞: 나무 밑동이 판 가장자리 안개를 덮어 땅에 서 있게
    const map = this.currentMap || {}, c = map.haze || '150,178,172', box = host.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    bd.width = Math.round(box.width * dpr); bd.height = Math.round(box.height * dpr);
    const g = bd.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, box.width, box.height);
    if (!map.horizon) return;
    let seed = 99; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const trees = map.horizon, K = window.STAND_K || 1, z = this.minZoom || 0.6, pts = [];
    for (let x = -30; x <= this.width + 10; x += 9 + rnd() * 9) pts.push([x, 0]);                 // 위 가장자리
    for (let y = 0; y <= this.height * 0.6; y += 9 + rnd() * 9) pts.push([this.width, y]);         // 오른쪽 가장자리
    const list = [];
    for (const [cx, cy] of pts) for (const row of [0, 1]) {
      const p = tiltForward(this.canvas, cx, cy), key = trees[Math.floor(rnd() * trees.length)];
      const im = propImg(key[0]); if (!im.complete || !im.naturalWidth) continue;
      const hgt = key[1] * (0.85 + rnd() * 0.45) * K * z * TILT.k * p.s * (row ? 0.82 : 1.05), wd = hgt * im.naturalWidth / im.naturalHeight;
      list.push({ im, x: p.x - box.left + (rnd() - 0.5) * 8, y: p.y - box.top + (row ? -4 : 10) * p.s + rnd() * 4, w: wd, h: hgt, row, flip: rnd() < 0.5 });
    }
    list.sort((a, b) => b.row - a.row || a.y - b.y);
    for (const t of list) {
      g.save(); g.translate(t.x, t.y); if (t.flip) g.scale(-1, 1);
      g.globalAlpha = t.row ? 0.75 : 1; g.drawImage(t.im, -t.w / 2, -t.h, t.w, t.h); g.restore();
    }
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(${c},0.5)`; g.fillRect(0, 0, box.width, box.height); // 대기 원근(멀수록 안개색)
    g.globalCompositeOperation = 'source-over';
  }

  // v3.13 대기 원근: 먼 쪽(오른쪽 위)일수록 옅은 안개색으로 → 캔버스 밖(지평선) 배경색과 이어지게. 그라디언트는 1회 생성
  _drawHaze(ctx) {
    const map = this.currentMap || {}, key = this.width + 'x' + this.height + (map.name || '');
    if (this._hazeKey !== key) {
      const c = map.haze || '150,178,172', g = ctx.createLinearGradient(this.width, 0, this.width * 0.3, this.height * 0.62);
      g.addColorStop(0, `rgba(${c},0.6)`); g.addColorStop(0.2, `rgba(${c},0.26)`); g.addColorStop(0.5, `rgba(${c},0.05)`); g.addColorStop(1, `rgba(${c},0)`);
      // 판 가장자리(위·오른쪽)는 안개색으로 완전히 녹여 지평선처럼 → 캔버스 경계선이 안 보이게
      const gt = ctx.createLinearGradient(0, 0, 0, 30); gt.addColorStop(0, `rgba(${c},1)`); gt.addColorStop(1, `rgba(${c},0)`);
      const gr = ctx.createLinearGradient(this.width, 0, this.width - 40, 0); gr.addColorStop(0, `rgba(${c},1)`); gr.addColorStop(1, `rgba(${c},0)`);
      this._haze = g; this._hazeT = gt; this._hazeR = gr; this._hazeKey = key;
      const host = this.canvas.parentElement; // 캔버스가 닿지 않는 오른쪽 위(지평선)도 같은 안개색
      if (host) host.style.background = `rgb(${c})`;
    }
    ctx.fillStyle = this._haze; ctx.fillRect(0, 0, this.width, this.height);
    ctx.fillStyle = this._hazeT; ctx.fillRect(0, 0, this.width, 30);
    ctx.fillStyle = this._hazeR; ctx.fillRect(this.width - 40, 0, 40, this.height);
  }

  // v3.13 서 있는 소품: 발끝 기준으로 화면에 수직(카메라 회전 상쇄) + 세로 STAND_K배, 앞에 적이 겹치면 살짝 투명
  _drawProp(ctx, o) {
    const im = window.propCanvas && propCanvas(o.key, o.w, o.h, o.filter);
    if (!im) return;
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(-(window.CAM_YAW || 0)); ctx.scale(o.flip ? -1 : 1, window.STAND_K || 1);
    if (o._prop && o.h > 50) { o._fade = Math.min(1, Math.max(0.55, (o._fade || 1) + (this._propBehind(o) ? -0.06 : 0.06))); ctx.globalAlpha = o._fade; }
    ctx.drawImage(im, -o.w / 2, -o.h, o.w, o.h);
    ctx.restore();
  }
  // 큰 소품 뒤에 적·타워가 숨어 있는지 (있으면 반투명 처리해 가독성 유지)
  _propBehind(o) {
    const top = o.y - o.h * (window.STAND_K || 1), hw = o.w * 0.4;
    for (const e of this.enemies) if (e.y < o.y && e.y > top && Math.abs(e.x - o.x) < hw) return true;
    for (const t of this.towers) if (t.y < o.y && t.y > top && Math.abs(t.x - o.x) < hw) return true;
    return false;
  }

  // v28: 텍스처 여러 장을 모자이크로 합쳐(일부 반전) 반복 티를 줄인 CanvasPattern. 로딩 전엔 null.
  _getMosaicPattern(ctx, key, urls, worldTileSize) {
    if (!this._texCache) this._texCache = {};
    const cacheKey = key + '_' + worldTileSize;
    let entry = this._texCache[cacheKey];
    if (!entry) {
      entry = { images: [], loaded: 0, ready: false, pattern: null };
      urls.forEach((u, i) => {
        const im = new Image();
        im.onload = () => { if (++entry.loaded === urls.length) { entry.ready = true; this._bgDirty = true; } };
        im.src = u;
        entry.images[i] = im;
      });
      this._texCache[cacheKey] = entry;
    }
    if (!entry.ready) return null;
    if (!entry.pattern) {
      // v3.6: 서로 다른 타일을 2×2로 붙이면 경계가 네모로 보였음 → 텍스처마다 거울 타일(이음매 없음) 패턴을 만들고,
      //       기본은 첫 텍스처, 나머지는 _drawBgCached에서 부드러운 얼룩으로 섞음
      entry.patterns = entry.images.map(im => {
        const sz = im.naturalWidth || 512, mc = document.createElement('canvas');
        mc.width = mc.height = sz * 2;
        const m = mc.getContext('2d');
        for (const [fx, fy] of [[0,0],[1,0],[0,1],[1,1]]) {
          m.save(); m.translate(fx ? sz * 2 : 0, fy ? sz * 2 : 0); m.scale(fx ? -1 : 1, fy ? -1 : 1);
          m.drawImage(im, 0, 0, sz, sz); m.restore();
        }
        const pat = ctx.createPattern(mc, 'repeat');
        if (pat && pat.setTransform) { try { pat.setTransform(new DOMMatrix().scale(worldTileSize / sz)); } catch (e) {} }
        return pat;
      });
      entry.pattern = entry.patterns[0];
    }
    return entry.pattern;
  }

  // v3.6: 다른 텍스처를 가장자리가 흐린 큰 얼룩으로 섞고, 명암 얼룩으로 단조로움 제거 (맵 이름 시드라 매번 같은 모양)
  _blendBgPatches(bctx, pats, seedStr, M = 0) {
    let seed = 0; for (const ch of seedStr) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const W = this.worldWidth + 2 * M, H = this.worldHeight + 2 * M;
    const n = Math.round(W * H / 70000);
    for (let i = 0; i < n; i++) {
      const r = 90 + rnd() * 170, x = rnd() * W - M, y = rnd() * H - M;
      const useTex = pats.length > 1 && rnd() < 0.7;
      const oc = document.createElement('canvas'); oc.width = oc.height = Math.ceil(r * 2);
      const o = oc.getContext('2d');
      o.translate(-(x - r), -(y - r)); // 패턴 좌표를 월드 기준으로 맞춤
      o.fillStyle = useTex ? pats[1 + Math.floor(rnd() * (pats.length - 1))] : (rnd() < 0.5 ? 'rgba(0,0,0,0.5)' : 'rgba(255,240,200,0.35)');
      o.fillRect(x - r, y - r, r * 2, r * 2);
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.globalCompositeOperation = 'destination-in';
      const g = o.createRadialGradient(r, r, r * 0.15, r, r, r);
      g.addColorStop(0, `rgba(0,0,0,${useTex ? 0.85 : 0.35})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      o.fillStyle = g; o.fillRect(0, 0, r * 2, r * 2);
      bctx.drawImage(oc, x - r, y - r);
    }
  }

  _drawBgCached(ctx) {
    // v27-36: 배경이 까매지는 문제 방어 (요청3) - width/height가 비정상(0 이하 등)이면 배경 재생성을
    // 건너뛰고 기존 캐시를 그대로 사용 (레이아웃 과도기에 순간적으로 크기가 이상해지는 경우 대비)
    if (this.worldWidth <= 0 || this.worldHeight <= 0) {
      if (this._bgCanvas) ctx.drawImage(this._bgCanvas, -this._bgM, -this._bgM, this._bgW + 2 * this._bgM, this._bgH + 2 * this._bgM);
      return;
    }
    if (this._bgDirty || !this._bgCanvas ||
        this._bgW !== this.worldWidth || this._bgH !== this.worldHeight) {
      const bc = document.createElement('canvas');
      // v3.13 배경 캐시: 1.5배 해상도(기울여 확대해도 선명) + 맵 바깥 여백 M(원근으로 보이는 가장자리까지 땅이 이어지게)
      const BR = 2, M = 160;
      bc.width = Math.round((this.worldWidth + 2 * M) * BR); bc.height = Math.round((this.worldHeight + 2 * M) * BR);
      const bctx = bc.getContext('2d'); bctx.scale(BR, BR); bctx.translate(M, M); this._bgW = this.worldWidth; this._bgH = this.worldHeight; this._bgM = M;
      const map = this.currentMap;
      bctx.fillStyle = map.bgColor; bctx.fillRect(-M, -M, this.worldWidth + 2 * M, this.worldHeight + 2 * M);

      // v28: 반복 타일 텍스처(잔디/용암) 우선 - 모자이크 패턴 (v27-58 복구)
      if (map.bgTextures) {
        const pat = this._getMosaicPattern(bctx, map.name + '_bg', map.bgTextures, map.bgTileSize || 300);
        bctx.fillStyle = pat || map.bgColor;
        bctx.fillRect(-M, -M, this.worldWidth + 2 * M, this.worldHeight + 2 * M);
        const ent = this._texCache[map.name + '_bg_' + (map.bgTileSize || 300)];
        if (pat && ent && ent.patterns) this._blendBgPatches(bctx, ent.patterns, map.name, M);
        bctx.fillStyle = `rgba(0,0,0,${map.bgDim ?? 0.30})`; // 게임 톤(어두운)과 어우러지게 (맵별 조절)
        bctx.fillRect(-M, -M, this.worldWidth + 2 * M, this.worldHeight + 2 * M);
      } else if (map.bgImage) {
        if (!this._bgImg || this._bgImg._src !== map.bgImage) {
          const im = new Image();
          im._src = map.bgImage;
          im.src = map.bgImage;
          this._bgImg = im;
        }
        if (this._bgImg.complete && this._bgImg.naturalWidth > 0) {
          // 커버 방식으로 그리기
          const ir = this._bgImg.naturalWidth / this._bgImg.naturalHeight;
          const cr = this.worldWidth / this.worldHeight;
          let sx=0,sy=0,sw=this._bgImg.naturalWidth,sh=this._bgImg.naturalHeight;
          if (ir > cr) { sw = sh*cr; sx=(this._bgImg.naturalWidth-sw)/2; }
          else { sh=sw/cr; sy=(this._bgImg.naturalHeight-sh)/2; }
          bctx.drawImage(this._bgImg, sx,sy,sw,sh, 0,0,this.worldWidth,this.worldHeight);
          // 어두운 오버레이로 게임과 어우러지게
          bctx.fillStyle='rgba(0,0,0,0.22)';
          bctx.fillRect(-M, -M, this.worldWidth + 2 * M, this.worldHeight + 2 * M);
        } else {
          // 로드 전: 단색 폴백, 로드 완료 후 캐시 무효화
          bctx.fillStyle = map.bgColor;
          bctx.fillRect(-M, -M, this.worldWidth + 2 * M, this.worldHeight + 2 * M);
          this._bgImg.onload = () => { this._bgDirty = true; };
        }
      } else {
        bctx.fillStyle = map.bgColor;
        bctx.fillRect(-M, -M, this.worldWidth + 2 * M, this.worldHeight + 2 * M);
      }

      // 맵별 이모지/장식 오버레이
      if (map.drawBg) map.drawBg(bctx, this.worldWidth, this.worldHeight, M);
      this.drawPaths(bctx); // v28: 정적인 경로를 캐시에 1회만 그림
      // v3.13 유닛이 뒤로 지나갈 일 없는 나무·덤불은 배경에 함께 구움 (매 프레임 비용 0)
      for (const o of (this._staticProps || [])) this._drawProp(bctx, o);
      this._bgCanvas = bc; this._bgDirty = false;
      this._drawBackdrop();
    }
    ctx.drawImage(this._bgCanvas, -this._bgM, -this._bgM, this._bgW + 2 * this._bgM, this._bgH + 2 * this._bgM);
  }

  drawPaths(ctx) {
    for (const path of this.paths) {
      const map = this.currentMap;
      const pw = map.pathWidth || 34;

      // v3.13 자연스러운 길: 길을 4px 간격으로 따라가며 폭이 천천히 변하는 원을 찍어(stamp) 모양을 만들고,
      //   ① 넓게 번지는 흙 자국 ② 바닥 그림자 ③ 가장자리가 부드럽게 사라지는 돌바닥 텍스처 순으로 겹침. 배경 캐시에 1회.
      const W0 = this.worldWidth, H0 = this.worldHeight, samples = [];
      { let acc = 0, t = 0;
        for (let i = 1; i < path.length; i++) {
          const a0 = path[i - 1], a1 = path[i], L = Math.hypot(a1.x - a0.x, a1.y - a0.y);
          while (acc <= L) { const u = acc / L; samples.push({ x: a0.x + (a1.x - a0.x) * u, y: a0.y + (a1.y - a0.y) * u,
            r: pw / 2 * (1 + 0.16 * Math.sin(t * 0.011) + 0.08 * Math.sin(t * 0.043 + 1.7)) }); acc += 4; t += 4; }
          acc -= L;
        } }
      const layer = (fn) => { const c = document.createElement('canvas'); c.width = W0; c.height = H0; const g = c.getContext('2d'); fn(g); return c; };
      const stampAll = (g, extra, dy = 0) => { g.beginPath(); for (const p of samples) { g.moveTo(p.x + p.r + extra, p.y + dy); g.arc(p.x, p.y + dy, p.r + extra, 0, Math.PI * 2); } g.fill(); };
      // ① 흙 자국: 길 바깥으로 넓게, 아주 옅게 여러 겹 → 풀이 닳아 흙이 드러난 느낌
      ctx.drawImage(layer(g => { for (const [e, al] of [[18, 0.05], [12, 0.07], [7, 0.10]]) { g.fillStyle = map.soilColor ? map.soilColor(al) : `rgba(86,62,34,${al})`; stampAll(g, e); } }), 0, 0);
      // ② 바닥 그림자(살짝 아래로)
      ctx.drawImage(layer(g => { for (const [e, al] of [[6, 0.10], [3, 0.14]]) { g.fillStyle = `rgba(0,0,0,${al})`; stampAll(g, e, 3); } }), 0, 0);
      // ③ 돌바닥: 마스크(가장자리 페더) 안에만 텍스처
      let pathFill = map.pathColor;
      if (map.pathTextures) { const ppat = this._getMosaicPattern(ctx, map.name + '_path', map.pathTextures, map.pathTileSize || 40); if (ppat) pathFill = ppat; }
      const stone = layer(g => {
        g.fillStyle = 'rgba(0,0,0,0.35)'; stampAll(g, 2); g.fillStyle = 'rgba(0,0,0,0.7)'; stampAll(g, 0); g.fillStyle = '#000'; stampAll(g, -3); // 페더 마스크
        g.globalCompositeOperation = 'source-in'; g.fillStyle = pathFill; g.fillRect(0, 0, W0, H0);
        g.globalCompositeOperation = 'source-atop';                                            // 가장자리 음영 → 가운데로 갈수록 밝게
        g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(0, 0, W0, H0);
        g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,248,230,0.10)';
        g.beginPath(); for (const p of samples) { const r = p.r * 0.55; g.moveTo(p.x + r, p.y - 1); g.arc(p.x, p.y - 1, r, 0, Math.PI * 2); } g.fill();
        if (map.pathTint) { g.fillStyle = map.pathTint; g.fillRect(0, 0, W0, H0); }
      });
      ctx.drawImage(stone, 0, 0);
      // v3.13: 방향 화살표 제거 (돌바닥 위 화살표가 지저분해 보였음 — 몬스터 이동으로 방향이 보임)
    }
  }

  _drawArrows(ctx, path, map) {
    const interval = 170; // v3.13: 화살표 덜 촘촘하게
    let acc = 0;
    for (let i=0; i<path.length-1; i++) {
      const dx=path[i+1].x-path[i].x, dy=path[i+1].y-path[i].y;
      const len=Math.hypot(dx,dy);
      const ux=dx/len, uy=dy/len;
      let d = interval - (acc%interval);
      while (d <= len) {
        const ax=path[i].x+ux*d, ay=path[i].y+uy*d;
        ctx.save(); ctx.translate(ax,ay); ctx.rotate(Math.atan2(dy,dx));
        ctx.beginPath();
        ctx.moveTo(-7,-4.5); ctx.lineTo(5,0); ctx.lineTo(-7,4.5);
        ctx.strokeStyle=map.pathArrow||'rgba(255,220,120,0.25)';
        ctx.lineWidth=1.8; ctx.lineJoin='round'; ctx.stroke();
        ctx.restore();
        d += interval;
      }
      acc += len;
    }
  }

  drawSlots(ctx) {
    const margin = 40;
    const halfW = this.width / 2 / this.camera.zoom + margin;
    const halfH = this.height / 2 / this.camera.zoom + margin;
    for (let i=0; i<this.towerSlots.length; i++) {
      const s = this.towerSlots[i];
      if (s.occupied) continue;
      if (Math.abs(s.x - this.camera.x) > halfW || Math.abs(s.y - this.camera.y) > halfH) continue;
      const isHL = this.selectedTowerType !== null;
      const isHov = this.selectedSlotIdx === i;
      const isMouseHover = this.hoveredSlotIdx === i && !isHov; // v27-49: 데스크탑 마우스 호버 표시 (배치모드 하이라이트와 안 겹치게)

      ctx.save();
      // v6 지형 칸 표시 (그림 소재 오기 전 임시: 지형색 고리)
      const tr = s.terrain && TERRAIN[s.terrain];
      if (tr) { ctx.globalAlpha = 0.75; ctx.strokeStyle = tr.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.x, s.y, 24, 0, Math.PI * 2); ctx.stroke(); }
      // v28 세션E: 빈 슬롯 = '돌 받침대' (미리 구워둔 스프라이트 1장을 drawImage - 매 프레임 그라디언트 생성 없음)
      ctx.globalAlpha = (isHov || isMouseHover || isHL) ? 0.9 : 0.6; // v3.0: 평소엔 반투명 - 지형에 녹아들게
      ctx.drawImage(this._getPedestal(), s.x - 26, s.y - 24, 52, 52);
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(s.x, s.y, 20, 0, Math.PI*2);
      if (isHov) {
        ctx.fillStyle='rgba(106,168,255,0.35)'; ctx.strokeStyle='#6aa8ff'; ctx.lineWidth=2.5;
        ctx.fill(); ctx.stroke();
      } else if (isMouseHover) {
        ctx.fillStyle='rgba(106,168,255,0.18)'; ctx.strokeStyle='rgba(106,168,255,0.75)'; ctx.lineWidth=2;
        ctx.fill(); ctx.stroke();
      } else if (isHL) {
        ctx.strokeStyle='rgba(255,255,255,0.55)'; ctx.lineWidth=1.5; ctx.stroke();
      }

      // + 아이콘
      ctx.shadowBlur=0;
      ctx.strokeStyle=isHov?'#6aa8ff':(isHL?'rgba(255,255,255,0.85)':'rgba(255,255,255,0.16)');
      ctx.lineWidth=isHov?2.5:1.5; ctx.lineCap='round';
      ctx.beginPath();
      ctx.moveTo(s.x-6,s.y); ctx.lineTo(s.x+6,s.y);
      ctx.moveTo(s.x,s.y-6); ctx.lineTo(s.x,s.y+6);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 돌 받침대 스프라이트 (한 번만 생성, 3배 해상도로 구워 줌해도 선명)
  // 빈 자리 = 땅에 박힌 둥근 돌판 (v3.13: 3D 기울기가 알아서 납작하게 보이므로 원으로 그림, 약간의 두께·햇빛 방향 음영)
  _getPedestal() {
    if (this._pedestal) return this._pedestal;
    const S = 3, c = document.createElement('canvas'); c.width = c.height = 52 * S;
    const g = c.getContext('2d'); g.scale(S, S);
    const cx = 26, cy = 24;
    const sh = g.createRadialGradient(cx + 2, cy + 4, 12, cx + 2, cy + 4, 25); sh.addColorStop(0, 'rgba(0,0,0,0.35)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh; g.beginPath(); g.arc(cx + 2, cy + 4, 25, 0, Math.PI * 2); g.fill();                  // 접지 그림자
    g.fillStyle = '#4a443b'; g.beginPath(); g.arc(cx, cy + 3, 20, 0, Math.PI * 2); g.fill();              // 두께(옆면)
    const top = g.createRadialGradient(cx - 7, cy - 8, 2, cx, cy, 21);
    top.addColorStop(0, '#aaa192'); top.addColorStop(1, '#6c6458');
    g.fillStyle = top; g.beginPath(); g.arc(cx, cy, 20, 0, Math.PI * 2); g.fill();                        // 윗면
    g.strokeStyle = 'rgba(255,248,230,0.3)'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, 19.5, Math.PI * 1.05, Math.PI * 1.75); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, 14, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(50,42,32,0.35)'; g.lineWidth = 0.8;                                                // 돌 금
    g.beginPath(); g.moveTo(cx - 16, cy - 5); g.lineTo(cx - 10, cy - 1); g.lineTo(cx - 12, cy + 6); g.stroke();
    g.beginPath(); g.moveTo(cx + 11, cy - 12); g.lineTo(cx + 15, cy - 5); g.stroke();
    return (this._pedestal = c);
  }

  // 스킬트리에서 고른 칸의 범위 (창이 열려 있을 때만)
  _skillAreasNow() {
    if (!this._skillArea || typeof document === 'undefined' || !document.querySelector('.skilltree-overlay')) return [];
    const h = this.heroes && this.heroes[0];
    return h && h.skillAreaCircles ? h.skillAreaCircles(this._skillArea, this) : [];
  }
  _drawSkillArea(ctx, c) {
    ctx.save();
    const g = ctx.createRadialGradient(c.x, c.y, c.r * 0.5, c.x, c.y, c.r);
    g.addColorStop(0, 'rgba(167,139,250,0.03)'); g.addColorStop(1, 'rgba(167,139,250,0.2)');
    ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    ctx.setLineDash([7, 5]); ctx.strokeStyle = 'rgba(196,181,253,0.95)'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }

  _drawRange(ctx, tower) {
    // v3.6: 가장자리로 갈수록 진해지는 사거리 + 점선 테두리 + 현재 조준 대상 연결선·표적 링
    const r = tower.range;
    ctx.save();
    const g = ctx.createRadialGradient(tower.x, tower.y, r * 0.55, tower.x, tower.y, r);
    g.addColorStop(0, 'rgba(255,194,75,0.02)'); g.addColorStop(1, 'rgba(255,194,75,0.14)');
    ctx.beginPath(); ctx.arc(tower.x, tower.y, r, 0, Math.PI*2); ctx.fillStyle = g; ctx.fill();
    ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(255,194,75,0.75)'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.setLineDash([]);
    const tg = tower.target;
    if (tg && !tg.dead && !tg.reachedEnd) {
      ctx.strokeStyle = 'rgba(255,194,75,0.5)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(tower.x, tower.y); ctx.lineTo(tg.x, tg.y); ctx.stroke();
      const tr = (tg.size || 14) * 0.95;
      ctx.strokeStyle = '#ffc24b'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { const a0 = i * Math.PI / 2 + Math.PI / 4; ctx.beginPath(); ctx.arc(tg.x, tg.y, tr, a0 - 0.35, a0 + 0.35); ctx.stroke(); }
    }
    ctx.restore();
  }

  _drawPreview(ctx) {
    if (this.selectedSlotIdx === null) return;
    const slot = this.towerSlots[this.selectedSlotIdx];
    const TClass = window.TowerRegistry && window.TowerRegistry[this.selectedTowerType];
    if (!TClass) return;
    const range = new TClass(0,0).range;
    ctx.save();
    ctx.beginPath(); ctx.arc(slot.x, slot.y, range, 0, Math.PI*2);
    ctx.strokeStyle='rgba(106,168,255,0.55)'; ctx.lineWidth=2;
    ctx.fillStyle='rgba(106,168,255,0.08)';
    ctx.fill(); ctx.stroke(); ctx.restore();
  }

  _drawBossBar(ctx) {
    const boss = this.activeBoss;
    if (!boss || boss.dead) return;
    const W = this.width;
    // v8 (2차 마무리): 전장 가운데 길을 가리던 막대를 위 막대(#hud-top) 바로 아래 한 줄로 — 높이 절반, 이름·분노 글자는 막대 위에 겹쳐 씀.
    // 왼쪽 위 스킬 버튼과 오른쪽 '다음 웨이브' 사이에 들어가면 그 줄에, 자리가 좁으면(세로 화면) 그 버튼들 바로 아래. 위치는 2초마다만 측정
    const now = performance.now();
    if (!this._bossBarAt || now - this._bossBarAt > 2000) {
      this._bossBarAt = now;
      const cv = this.canvas || document.getElementById('game-canvas'), hud = document.getElementById('hud-top');
      let L = 0, R = W, y = 60;
      if (cv && hud && window.untiltPoint) {
        const cr = cv.getBoundingClientRect(), pt = (x, yy) => window.untiltPoint(cv, x, yy);
        const top = hud.getBoundingClientRect().bottom;
        const side = [...document.querySelectorAll('.spell-btn, #btn-wave')].map(n => n.getBoundingClientRect()).filter(r => r.width && r.top < top + 34 && r.bottom > top);
        let l = cr.left + 6, r = cr.right - 6, low = top;
        side.forEach(q => { if (q.left + q.width / 2 < cr.left + cr.width / 2) l = Math.max(l, q.right + 8); else r = Math.min(r, q.left - 8); low = Math.max(low, q.bottom); });
        if (r - l >= 220) { L = pt(l, top).x; R = pt(r, top).x; y = pt(cr.left + 10, top).y + 3; }
        else { y = pt(cr.left + 10, low).y + 3; }
      }
      this._bossBarBox = [L, R, Math.round(y)];
    }
    const [L, R, by] = this._bossBarBox || [0, W, 60];
    const bw = Math.min(R - L, W * 0.42, 360);
    const bx = Math.round((L + R - bw) / 2);
    const bh = 13;
    const ratio = Math.max(0, boss.hp / boss.maxHp);
    const isRage = ratio < 0.5;

    ctx.save();

    // 배경 패널 (막대 한 줄 높이만)
    ctx.fillStyle='rgba(0,0,0,0.6)';
    this._roundRect(ctx, bx-2, by-2, bw+4, bh+4, 6);
    ctx.fill();
    // v8 보스 분노: 남은 시간 또는 '화남 ×N' (새 창 없이 이 막대에서)
    let rTxt = '', rCol = '#ffd54f';
    if (window.BOSS_RAGE && BOSS_RAGE.on && boss._rageAt !== undefined && !boss._summoned) {
      const rg = boss._bossRage || 0, left = Math.max(0, boss._rageAt - (this.gameTime || 0));
      if (rg) { rTxt = `화남 ×${rg}${rg < BOSS_RAGE.max ? ` · 다음 ${Math.ceil(left)}초` : ''}`; rCol = '#ff8080'; }
      else { rTxt = `화나기까지 ${Math.ceil(left)}초`; rCol = left <= 10 ? '#ffb070' : '#ffe082'; }
      if (boss._isKing) rTxt = '잡아야 승리 · ' + rTxt;
    }
    if ((boss._bossRage || 0) > 0) { ctx.strokeStyle = `rgba(255,60,60,${0.55 + 0.45 * Math.sin(Date.now() * 0.008)})`; ctx.lineWidth = 2; this._roundRect(ctx, bx-3, by-3, bw+6, bh+6, 7); ctx.stroke(); }

    // HP 바 배경
    ctx.fillStyle='rgba(40,20,20,0.8)';
    this._roundRect(ctx, bx, by, bw, bh, 4);
    ctx.fill();

    // HP 바
    const barColor = isRage
      ? `hsl(${10 + Math.sin(Date.now()*0.01)*10}, 90%, 50%)`
      : `hsl(${ratio * 110}, 75%, 42%)`;
    ctx.fillStyle=barColor;
    this._roundRect(ctx, bx, by, bw*ratio, bh, 4);
    ctx.fill();

    // 이름 + 분노 글자 (막대 위에 검은 테두리로)
    ctx.font='bold 10px Maple,Pretendard,-apple-system,sans-serif'; ctx.textAlign='left'; ctx.textBaseline='middle'; ctx.lineWidth=3; ctx.strokeStyle='rgba(0,0,0,.85)'; ctx.lineJoin='round';
    const gap = rTxt ? 8 : 0, wN = ctx.measureText(boss.name).width, wR = rTxt ? ctx.measureText(rTxt).width : 0;
    let tx = bx + bw / 2 - (wN + gap + wR) / 2; const ty = by + bh / 2 + 0.5;
    ctx.strokeText(boss.name, tx, ty); ctx.fillStyle='#fff'; ctx.fillText(boss.name, tx, ty);
    if (rTxt) { tx += wN + gap; ctx.strokeText(rTxt, tx, ty); ctx.fillStyle = rCol; ctx.fillText(rTxt, tx, ty); }
    ctx.textBaseline='alphabetic';
    // 판에서 처음 화났을 때 한 번만: 무슨 일이 생기는지 막대 바로 아래 한 줄 (4초)
    if (this._rageNoteUntil && (this.gameTime || 0) < this._rageNoteUntil && window.BOSS_RAGE) {
      const note = `화나면 빨라지고 몬스터 수 +${BOSS_RAGE.weight}`, a = Math.min(1, (this._rageNoteUntil - this.gameTime) / 0.5);
      ctx.globalAlpha = a; ctx.font = 'bold 11px Maple,Pretendard,-apple-system,sans-serif'; ctx.textAlign = 'center';
      const w = ctx.measureText(note).width + 16, ny = by + bh + 6;
      ctx.fillStyle = 'rgba(110,10,10,.9)'; this._roundRect(ctx, bx + bw / 2 - w / 2, ny, w, 18, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,120,.8)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(note, bx + bw / 2, ny + 9.5); ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1;
    }

    // 50% 분노선
    ctx.strokeStyle='rgba(255,255,255,0.4)'; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(bx+bw*0.5,by); ctx.lineTo(bx+bw*0.5,by+bh); ctx.stroke();

    // 방어막 (뮤츠)
    if (boss.shieldHp > 0 && boss.def.shieldHp) {
      const sRatio = Math.max(0, boss.shieldHp / boss.def.shieldHp);
      ctx.fillStyle='rgba(180,140,255,0.7)';
      ctx.shadowColor='#b39ddb'; ctx.shadowBlur=0; /* v3.6 발열: 번짐 제거 */
      this._roundRect(ctx, bx, by+bh+2, bw*sRatio, 3, 1.5); // 막대 바로 아래 얇게
      ctx.fill();
    }

    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x+r,y); ctx.lineTo(x+w-r,y); ctx.arcTo(x+w,y,x+w,y+r,r);
    ctx.lineTo(x+w,y+h-r); ctx.arcTo(x+w,y+h,x+w-r,y+h,r);
    ctx.lineTo(x+r,y+h); ctx.arcTo(x,y+h,x,y+h-r,r);
    ctx.lineTo(x,y+r); ctx.arcTo(x,y,x+r,y,r); ctx.closePath();
  }

  // ===== INPUT =====
  handleTap(sx, sy) {
    // v27-47: 화면좌표로 들어오는 입력을 월드좌표로 변환 (요청A - 카메라 팬/줌 대응)
    const { x, y } = this.screenToWorld(sx, sy);
    const radius = 50 / this.camera.zoom; // 줌과 무관하게 화면상 탭 관용범위가 일정하도록
    const slotIdx = this.nearestSlot(x, y, radius);
    if (slotIdx !== null) {
      if (this.towerSlots[slotIdx].occupied) {
        this.selectedTower = this.towerSlots[slotIdx].tower;
        this.selectedSlotIdx = slotIdx; this.selectedTowerType = null;
      } else if (this.selectedTowerType) {
        const TClass = window.TowerRegistry && window.TowerRegistry[this.selectedTowerType];
        if (TClass) this.placeTower(TClass, slotIdx);
        this.selectedSlotIdx = null;
      } else {
        this.selectedSlotIdx = slotIdx; this.selectedTower = null;
      }
      return;
    }
    this.selectedTower = null; this.selectedSlotIdx = null;
  }
  handleHover(sx, sy) {
    const { x, y } = this.screenToWorld(sx, sy);
    // v27-49: 배치모드와 무관하게 항상 호버 슬롯을 갱신 (요청: 데스크탑에서 마우스 갖다대면
    // 클릭 가능한 걸 파랗게 알 수 있으면 좋겠다는 요청)
    this.hoveredSlotIdx = this.nearestSlot(x, y, 50 / this.camera.zoom);
    if (!this.selectedTowerType) return;
    this.selectedSlotIdx = this.nearestSlot(x, y, 65 / this.camera.zoom);
  }
  nearestSlot(x, y, radius) {
    let best=null, bestD=radius;
    for (let i=0; i<this.towerSlots.length; i++) {
      const s=this.towerSlots[i], d=Math.hypot(x-s.x,y-s.y);
      if (d<bestD) { bestD=d; best=i; }
    }
    return best;
  }
}

// ===== v3.13 3D 시점 (CSS perspective + rotateY + rotateX) =====
// 캔버스만 CSS로 눕히고(GPU 합성이라 그리기 비용 0), 입력은 아래 역변환으로 원래 캔버스 좌표로 되돌림.
// pitch: 위쪽이 멀어지게 눕힘, turn: 오른쪽이 멀어지게 돌림 → 오른쪽 위가 가장 먼 대각 원근(줄이 오른쪽으로 가면 작아지고 돌아오면 커짐)
// CSS 값은 아래 TILT.css()로 엔진이 직접 넣음 (style.css 값은 첫 그리기 전 기본값)
const TILT = { p: 850, pitch: 36, turn: 12, k: 1.42, ox: 0.6, oy: 0.6 };
TILT.css = () => `perspective(${TILT.p}px) rotateY(${TILT.turn}deg) rotateX(${TILT.pitch}deg) scale(${TILT.k})`;
window.STAND_K = 1 / Math.cos(TILT.pitch * Math.PI / 180); // 캐릭터를 세울 때 세로로 늘리는 배율(눕힌 만큼 되돌림)
window.CAM_YAW = 0; // 캔버스 안 회전(평면 회전)은 쓰지 않음 — 대각 원근은 CSS turn으로
// 세워 그리기 공통: 발끝(cx, feetY) 기준으로 세로 STAND_K배 → fn은 (0,0)=발끝, 위쪽이 음수 y
window.billboard = function (ctx, cx, feetY, fn) {
  ctx.save(); ctx.translate(cx, feetY); ctx.rotate(-window.CAM_YAW); ctx.scale(1, window.STAND_K); fn(ctx); ctx.restore();
};
window.TILT = TILT;
// 캔버스 평면의 두 축이 화면 3D 공간에서 향하는 방향 (scale → rotateX → rotateY 순서로 적용됨)
function _tiltBasis() {
  const a = TILT.pitch * Math.PI / 180, b = TILT.turn * Math.PI / 180, k = TILT.k;
  return { e1: [k * Math.cos(b), 0, -k * Math.sin(b)], e2: [k * Math.sin(a) * Math.sin(b), k * Math.cos(a), k * Math.sin(a) * Math.cos(b)] };
}
// 캔버스 좌표 → 화면(client) 좌표
window.tiltForward = function (canvas, X, Y) {
  const box = (canvas.parentElement || canvas).getBoundingClientRect();
  const W = canvas.clientWidth, H = canvas.clientHeight, ox = W * TILT.ox, oy = H * TILT.oy, { e1, e2 } = _tiltBasis();
  const u = X - ox, v = Y - oy, x = u * e1[0] + v * e2[0], y = u * e1[1] + v * e2[1], z = u * e1[2] + v * e2[2], s = TILT.p / (TILT.p - z);
  return { x: box.left + ox + x * s, y: box.top + oy + y * s, s };
};
// 화면(client) 좌표 → 캔버스 좌표 (시선과 캔버스 평면의 교점: 2x2 연립방정식)
window.untiltPoint = function (canvas, clientX, clientY) {
  const box = (canvas.parentElement || canvas).getBoundingClientRect(); // 변형 전 레이아웃 박스(캔버스는 부모를 꽉 채움)
  const W = canvas.clientWidth, H = canvas.clientHeight, ox = W * TILT.ox, oy = H * TILT.oy;
  const sx = clientX - box.left - ox, sy = clientY - box.top - oy, p = TILT.p, { e1, e2 } = _tiltBasis();
  const a11 = e1[0] + sx * e1[2] / p, a12 = e2[0] + sx * e2[2] / p, a21 = e1[1] + sy * e1[2] / p, a22 = e2[1] + sy * e2[2] / p;
  const det = a11 * a22 - a12 * a21 || 1e-9;
  return { x: ox + (sx * a22 - a12 * sy) / det, y: oy + (a11 * sy - a21 * sx) / det };
};

// ===== 파티클 클래스들 =====
class FloatingText {
  constructor(text, x, y, color, opts={}) {
    this.text=text; this.x=x+(Math.random()-0.5)*10; this.y=y; this.color=color; // 겹침 완화용 좌우 흔들림
    this.alpha=1; this.vy=opts.vy||-75; this.life=0;
    this.maxLife=opts.life||1.0; this.fontSize=Math.max(15,(opts.fontSize||14)*1.1); this.dead=false; // v4: 폰에서 읽히게 최소 15px
  }
  update(dt) {
    this.life+=dt; this.y+=this.vy*dt; this.vy*=0.93;
    this.alpha=Math.max(0,1-this.life/this.maxLife);
    if(this.life>=this.maxLife) this.dead=true;
  }
  draw(ctx) {
    // v3.6: shadowBlur(번짐·고비용) 대신 또렷한 외곽선 / v4: 게임 글꼴 + 처음 0.12초 살짝 커졌다 줄어드는 '팝'
    ctx.save(); ctx.globalAlpha=this.alpha;
    const pop=this.life<0.12?1+0.35*(1-this.life/0.12):1;
    ctx.font=`${Math.round(this.fontSize*pop)}px Maple,Pretendard,-apple-system,sans-serif`;
    ctx.textAlign='center'; ctx.lineJoin='round';
    ctx.lineWidth=Math.max(2.5,this.fontSize*0.22); ctx.strokeStyle='rgba(8,10,16,0.85)';
    ctx.strokeText(this.text,this.x,this.y);
    ctx.fillStyle=this.color; ctx.fillText(this.text,this.x,this.y); ctx.restore();
  }
}

class RedFlash {
  constructor(w,h) { this.w=w;this.h=h;this.alpha=0.4;this.life=0;this.maxLife=0.4;this.dead=false; }
  update(dt) { this.life+=dt;this.alpha=0.4*(1-this.life/this.maxLife);if(this.life>=this.maxLife)this.dead=true; }
  draw(ctx) {
    ctx.save(); ctx.globalAlpha=Math.max(0,this.alpha);
    const g=ctx.createRadialGradient(this.w/2,this.h/2,this.h*0.3,this.w/2,this.h/2,this.w*0.85);
    g.addColorStop(0,'rgba(244,63,94,0)'); g.addColorStop(1,'rgba(244,63,94,0.95)');
    ctx.fillStyle=g; ctx.fillRect(0,0,this.w,this.h); ctx.restore();
  }
}

class Spark {
  constructor(x,y,color) {
    this.x=x;this.y=y;this.color=color;
    const a=Math.random()*Math.PI*2,s=90+Math.random()*130;
    this.vx=Math.cos(a)*s;this.vy=Math.sin(a)*s-25;
    this.gravity=200;this.r=2.5+Math.random()*3;
    this.alpha=1;this.life=0;this.maxLife=0.4+Math.random()*0.3;this.dead=false;
  }
  update(dt) {
    this.life+=dt;this.x+=this.vx*dt;this.y+=this.vy*dt;
    this.vy+=this.gravity*dt;this.vx*=0.91;
    this.alpha=Math.max(0,1-this.life/this.maxLife);
    if(this.life>=this.maxLife)this.dead=true;
  }
  draw(ctx) {
    ctx.save();ctx.globalAlpha=this.alpha;ctx.fillStyle=this.color;
    ctx.shadowColor=this.color;ctx.shadowBlur=0; /* v3.6 발열: 번짐 제거 */
    ctx.beginPath();ctx.arc(this.x,this.y,this.r,0,Math.PI*2);ctx.fill();ctx.restore();
  }
}

class BurstRing {
  constructor(x,y,maxR,color){this.x=x;this.y=y;this.maxR=maxR;this.color=color;this.life=0;this.maxLife=0.4;this.dead=false;}
  update(dt){this.life+=dt;if(this.life>=this.maxLife)this.dead=true;}
  draw(ctx){

    const t=this.life/this.maxLife,r=this.maxR*t;
    ctx.save();ctx.globalAlpha=(1-t)*0.7;ctx.strokeStyle=this.color;ctx.lineWidth=3*(1-t)+1;
    ctx.shadowColor=this.color;ctx.shadowBlur=0; /* v3.6 발열: 번짐 제거 */
    ctx.beginPath();ctx.arc(this.x,this.y,r,0,Math.PI*2);ctx.stroke();
    ctx.globalAlpha=(1-t)*0.14;ctx.fillStyle=this.color;ctx.fill();ctx.restore();
  }
}

class ComboFlash {
  constructor(x,y,combo){
    this.x=x;this.y=y;this.combo=combo;
    this.life=0;this.maxLife=1.2;this.dead=false;
    this.scale=0;
  }
  update(dt){
    this.life+=dt;
    if(this.life<0.15) this.scale=this.life/0.15;
    else this.scale=1-(this.life-0.15)/this.maxLife;
    this.y-=30*dt;
    if(this.life>=this.maxLife)this.dead=true;
  }
  draw(ctx){
    ctx.save();ctx.globalAlpha=Math.max(0,this.scale);
    ctx.translate(this.x,this.y);ctx.scale(this.scale,this.scale);
    ctx.font='bold 22px Maple,Pretendard,-apple-system,sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.strokeStyle='rgba(0,0,0,0.9)';ctx.lineWidth=4;
    const color=this.combo>=20?'#ff5c7a':this.combo>=10?'#ffc24b':'#34d399';
    ctx.strokeText(`${this.combo}콤보!`,0,0);
    ctx.fillStyle=color;ctx.shadowColor=color;ctx.shadowBlur=0; /* v3.6 발열: 번짐 제거 */
    ctx.fillText(`${this.combo}콤보!`,0,0);
    ctx.restore();
  }
}
window.BurstRing = BurstRing;
window.ComboFlash = ComboFlash;
window.FloatingText = FloatingText;
window.Spark = Spark;
