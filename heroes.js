// v7 영웅 움직임 타입 (힘 모으기·맞는 반응 색과 모양)
const HERO_MO_TYPE = { pikachu: 'electric', raichu: 'electric', gmax_pikachu: 'electric', jolteon: 'electric', eevee: 'normal', flareon: 'fire', vaporeon: 'water', togepi: 'normal', togetic: 'psychic', togekiss: 'psychic', mew: 'psychic' };
// ===== HEROES.JS - 영웅 3종 + 스킬트리 + 스킨 시스템 =====

// v27-10: 영웅별 속성 매핑 (요청5 - 어떤 타입강화가 이 영웅에게 적용되는지 UI에 표시하기 위해)
const HERO_TYPE_MAP = {
  pikachu:'electric', raichu:'electric',
  togepi:'normal', togetic:'normal',
  eevee:'normal', vaporeon:'water', jolteon:'electric', flareon:'fire',
};
window.HERO_TYPE_MAP = HERO_TYPE_MAP;

// ===== 스킨 정의 =====
const SkinDefs = {
  pikachu: {
    default:   { name:'기본',     emoji:'⚡', color:'#ffd600', unlocked:true,  fxColor:'#fff176' },
    christmas: { name:'크리스마스',emoji:'🎅', color:'#e53935', unlocked:false, fxColor:'#ffcdd2', badge:'🎄' },
    sakura:    { name:'벚꽃',     emoji:'🌸', color:'#f8bbd0', unlocked:false, fxColor:'#fce4ec', badge:'🌸' },
    halloween: { name:'할로윈',   emoji:'🎃', color:'#ff6f00', unlocked:false, fxColor:'#bf360c', badge:'🦇' },
  },
  togepi: {
    default:   { name:'기본',     emoji:'🥚', color:'#fff9c4', unlocked:true,  fxColor:'#fffde7' },
    christmas: { name:'크리스마스',emoji:'⛄', color:'#81d4fa', unlocked:false, fxColor:'#e1f5fe', badge:'🎄' },
    sakura:    { name:'벚꽃',     emoji:'🌺', color:'#ffab91', unlocked:false, fxColor:'#fbe9e7', badge:'🌸' },
  },
  eevee: {
    default:   { name:'기본',       emoji:'🦊', color:'#a1887f', unlocked:true,  fxColor:'#d7ccc8' },
    christmas: { name:'크리스마스', emoji:'🎅', color:'#c62828', unlocked:false, fxColor:'#ffcdd2', badge:'🎄' },
    sakura:    { name:'벚꽃',       emoji:'🌸', color:'#f8bbd0', unlocked:false, fxColor:'#fce4ec', badge:'🌸' },
  },
};

// ===== 스킬트리 정의 (v6 개편 · docs/overhaul/SKILLS_CARDS.md §1) =====
// 영웅마다 3갈래 × 4단계 + 연결 3칸. 비용 1 / 2(갈림길: 둘 중 하나) / 3 / 5(대가형: 큰 효과 + 분명한 손해) / 연결 4.
// 연결은 두 갈래의 2단계를 모두 찍으면 열림 (1+2, 2+3, 3+1 고리). 판마다 1번 되돌리기 가능.
// fx: 효과 키 → 값 (Hero._skillVal로 합산). 설명(desc)과 실제 효과가 반드시 일치해야 함.
// 이브이: 고른 진화와 같은 갈래의 1~3단계 수치 효과 ×1.5 (대가형·연결엔 안 붙음).
function _tree(branches, rows, links) {
  const nodes = [];
  rows.forEach((row, b) => {
    const [t1, fork, t3, t4] = row, evo = branches[b].evo || null;
    nodes.push({ ...t1, branch: b, tier: 1, cost: 1, requires: null, evo });
    fork.forEach((n, k) => nodes.push({ ...n, branch: b, tier: 2, cost: 2, requires: t1.id, fork: 'f' + b, side: k, evo }));
    nodes.push({ ...t3, branch: b, tier: 3, cost: 3, requiresAny: fork.map(n => n.id), evo });
    nodes.push({ ...t4, branch: b, tier: 4, cost: 5, requires: t3.id, cap: true, evo: null });
  });
  links.forEach(l => nodes.push({ ...l, branch: 'link', tier: 5, cost: 4, evo: null,
    needs: l.between.map(b => rows[b][1].map(n => n.id)) }));
  return { branches, nodes, links };
}

const SkillTrees = {
  // 피카츄 — 영웅이 직접 / 전기 타워 / 스킬 타이밍
  pikachu: _tree(
    [{ name:'번개딜', color:'#ffd600' }, { name:'전기군단', color:'#f59e0b' }, { name:'감전제어', color:'#5b9dff' }],
    [
      [ { id:'pk_crit', ic:'sk_pk_crit',  name:'급소', desc:'기본공격 25% 확률로 2.2배 크리티컬', fx:{critChance:0.25, critMul:0.2} },
        [ { id:'pk_chain', ic:'sk_pk_chain', name:'연쇄번개', desc:'기본공격이 주변 적 2명에게 튕김(70%)', fx:{chainAtk:2} },
          { id:'pk_snipe', ic:'sk_pk_snipe', area:{k:'heroAtk',mul:1.35}, name:'저격', desc:'사거리 +35%, 맨 앞 적에게 +30%, 뒤 적 1명 관통(60%)', fx:{atkRange:0.35, frontBonus:0.3, pierce:0.6} } ],
        { id:'pk_bolt', ic:'sk_pk_bolt',  name:'낙뢰', desc:'기본공격 20% 확률로 광역 번개(60%·짧은 스턴)', fx:{lightning:0.20} },
        { id:'pk_god', ic:'sk_pk_god',   name:'뇌신', desc:'영웅 공격력 +60%. 대신 모든 타워 공격력 -10%', fx:{atkDmg:0.6, globalDmg:-0.10} } ],
      [ { id:'pk_spd', ic:'sk_pk_spd',   name:'과충전', desc:'전기 타워 공격속도 +12%', fx:{elecSpeed:0.12} },
        [ { id:'pk_rng', ic:'sk_pk_rng', area:{k:'elecTower'},   name:'전자기장', desc:'전기 타워 사거리 +15%', fx:{elecRange:0.15} },
          { id:'pk_series', ic:'sk_pk_series', area:{k:'elec',r:120},name:'직렬 연결', desc:'가까이(맵에 표시)에 다른 전기 타워가 2개 이상 붙어 있는 전기 타워는 공격력 +20%', fx:{series:0.2} } ],
        { id:'pk_rx', ic:'sk_pk_rx',    name:'연쇄 반응', desc:'전기 타워가 적을 잡으면 3초간 그 타워 공속 +8% (최대 4번). 처치가 몰리는 앞쪽에 두기', fx:{chainRx:0.08} },
        { id:'pk_focus', ic:'sk_pk_focus', name:'전력 집중', desc:'전기 타워 공격력 +40%. 대신 다른 타입 타워 -15%', fx:{elecDmg:0.4, otherDmg:-0.15} } ],
      [ { id:'pk_stun', ic:'sk_pk_stun',  name:'마비', desc:'기본공격·100만볼트 스턴 +0.3초', fx:{stunPlus:0.3} },
        [ { id:'pk_field', ic:'sk_pk_field', area:{k:'volt'}, name:'감속장', desc:'100만볼트 맞은 적 3초간 40% 감속', fx:{voltSlow:0.4} },
          { id:'pk_static', ic:'sk_pk_static',name:'정전기', desc:'적을 잡을 때마다 100만볼트 쿨 -0.3초 (한 번 쿨 동안 최대 -5초)', fx:{staticCd:0.3} } ],
        { id:'pk_store', ic:'sk_pk_store', name:'충전 보관', desc:'100만볼트를 안 쓰면 최대 2번까지 모아 뒀다 몰릴 때 연달아 씀', fx:{voltStore:2} },
        { id:'pk_out', ic:'sk_pk_out', area:{k:'volt',mul:1.3},   name:'정전', desc:'100만볼트 범위 +30%·보스도 1.5초 스턴. 대신 100만볼트 쿨 +20%', fx:{voltRange:0.3, bossStun:1.5, voltCd:0.2} } ],
    ],
    [ { id:'pk_L01', ic:'sk_pk_L01', area:{k:'hero',r:180}, name:'공명', between:[0,1], desc:'영웅 근처(맵에 표시) 전기 타워 공속 +25%', fx:{resonance:0.25} },
      { id:'pk_L12', ic:'sk_pk_L12', area:{k:'volt'}, name:'전류망', between:[1,2], desc:'100만볼트 맞은 적은 5초간 받는 피해 +20%', fx:{voltVuln:0.2} },
      { id:'pk_L20', ic:'sk_pk_L20', name:'번개 표식', between:[2,0], desc:'스턴된 적에게 영웅 기본공격 +40%', fx:{stunMark:0.4} } ]),

  // 토게피 — 경제 / 합성 운 / 행복의알
  togepi: _tree(
    [{ name:'경제', color:'#ffc24b' }, { name:'행운합성', color:'#34d399' }, { name:'응원', color:'#f48fb1' }],
    [
      [ { id:'tg_gold', ic:'sk_tg_gold',  name:'행운', desc:'모든 골드 획득 +12%', fx:{goldBonus:0.12} },
        [ { id:'tg_int', ic:'sk_tg_int',   name:'저축', desc:'이자 상한 +15 (상한 끝값 45→60)', fx:{interestCap:15, capCeil:15} },
          { id:'tg_invest', ic:'sk_tg_invest',name:'즉시 투자', desc:'뽑기·타입 강화 비용 -8%', fx:{buyDiscount:0.08} } ],
        { id:'tg_fast', ic:'sk_tg_fast',  name:'빠른 정리', desc:'웨이브를 제한 시간 절반 안에 다 잡으면 그 웨이브 클리어 보너스 +60%', fx:{fastClear:0.6} },
        { id:'tg_garden', ic:'sk_tg_garden',name:'황금 정원', desc:'웨이브 클리어 보너스 +100%. 대신 처치 골드 -30%', fx:{waveBonus:1.0, killGold:-0.3} } ],
      [ { id:'tg_pity', ic:'sk_tg_pity',  name:'직감', desc:'숨은 천장 강화 (안 나온 계열 가중치 1.5→3배)', fx:{pityBoost:1.5} },
        [ { id:'tg_coin', ic:'sk_tg_coin',  name:'동전 수집', desc:'행운의 동전 가격 -50%', fx:{coinDiscount:0.5} },
          { id:'tg_jump', ic:'sk_tg_jump',  name:'대박', desc:'랜덤 합성 2등급 상승 확률 +12%p. 터지면 골드도 (웨이브 비례)', fx:{jump:0.12, jackpot:1} } ],
        { id:'tg_recycle', ic:'sk_tg_recycle',name:'재활용', desc:'필드에 1웨이브 이상 있던 타워 판매 금액 +40%', fx:{recycle:0.4} },
        { id:'tg_miracle', ic:'sk_tg_miracle',name:'기적', desc:'뮤 레시피에서 레전드 1개를 에픽 3개로 대신 + 2등급 상승 +10%p. 대신 랜덤 합성 재료가 4개', fx:{miracle:1, jump:0.10, mergeNeed:1} } ],
      [ { id:'tg_dur', ic:'sk_tg_dur',   name:'긴 응원', desc:'행복의알 지속시간 +6초', fx:{eggDur:6} },
        [ { id:'tg_pow', ic:'sk_tg_pow',   name:'열띤 응원', desc:'행복의알 공격력 효과 +10%p (모든 타워)', fx:{eggPower:0.10} },
          { id:'tg_relay', ic:'sk_tg_relay', area:{k:'hero',r:220}, name:'응원 릴레이', desc:'행복의알이 영웅 근처(맵에 표시) 타워에만 걸리는 대신 효과 ×2.2', fx:{eggRelay:2.2} } ],
        { id:'tg_clap', ic:'sk_tg_clap', area:{k:'hero',r:220},  name:'박수', desc:'행복의알 동안 영웅 근처(맵에 표시) 타워 사거리 +25%', fx:{eggClap:0.25} },
        { id:'tg_bless', ic:'sk_tg_bless', name:'축복', desc:'행복의알 동안 모든 타워 공속 +30%. 대신 행복의알 쿨 +25%', fx:{eggSpeed:0.30, eggCd:0.25} } ],
    ],
    [ { id:'tg_L01', ic:'sk_tg_L01', name:'복리', between:[0,1], desc:'행운의 동전으로 고를 때 안 고른 후보는 판매 금액으로 받음', fx:{coinRefund:1} },
      { id:'tg_L12', ic:'sk_tg_L12', name:'응원단장', between:[1,2], desc:'메트로놈이 25% 확률로 무료 일반 뽑기 1번 더 (판당 5번)', fx:{metroPull:0.25} },
      { id:'tg_L20', ic:'sk_tg_L20', name:'축제', between:[2,0], desc:'행복의알 동안 처치 골드 +25%', fx:{eggGold:0.25} } ]),

  // 이브이 — 한 방 / 빠르게 / 붙잡기. 고른 진화와 같은 갈래 1~3단계는 ×1.5
  eevee: _tree(
    [{ name:'불꽃', color:'#ff5722', evo:'flareon' }, { name:'전기', color:'#ffd600', evo:'jolteon' }, { name:'물', color:'#29b6f6', evo:'vaporeon' }],
    [
      [ { id:'ev_f1', ic:'sk_ev_f1',  name:'열정', desc:'기본공격 데미지 +15%', fx:{atkDmg:0.15} },
        [ { id:'ev_f2', ic:'sk_ev_f2',  name:'불꽃 송곳니', desc:'기본공격 20% 확률로 2배 크리티컬', fx:{critChance:0.20} },
          { id:'ev_f2b', ic:'sk_ev_f2b', name:'잉걸불', desc:'기본공격이 2초 화상 (기본공격 50% 추가 피해)', fx:{ember:0.25} } ],
        { id:'ev_f3', ic:'sk_ev_f3', area:{k:'hero',r:120},  name:'불씨', desc:'적응을 쓴 자리 주변(맵에 표시)이 4초간 불바다 (지나가는 적 화상). 길목에 서서 쓰기', fx:{emberField:1} },
        { id:'ev_fc', ic:'sk_ev_fc',  name:'부스터 각성', desc:'다재다능 중 기본공격이 맞은 적 주변에도 60% 피해. 대신 평소 공속 -15%', fx:{burstSplash:1, calmSpeed:-0.15} } ],
      [ { id:'ev_j1', ic:'sk_ev_j1',  name:'기민함', desc:'기본공격 속도 +18%', fx:{fireRate:0.18} },
        [ { id:'ev_j2', ic:'sk_ev_j2',  name:'방전', desc:'기본공격이 주변 적 2명에게 튕김(70%)', fx:{chainAtk:2} },
          { id:'ev_j2b', ic:'sk_ev_j2b', area:{k:'heroAtk',mul:1.4}, name:'질주', desc:'다재다능 중 사거리 +40%, 기본공격 관통(뒤 1명 60%)', fx:{dashRange:0.4, dashPierce:0.6} } ],
        { id:'ev_j3', ic:'sk_ev_j3', area:{k:'heroAtk'},  name:'몰이 타이밍', desc:'사거리 안에 적이 12마리 이상일 때 다재다능을 쓰면 지속 +3초', fx:{herdTime:3} },
        { id:'ev_jc', ic:'sk_ev_jc',  name:'쥬피썬더 각성', desc:'다재다능 쿨 -40%. 대신 지속 -1초', fx:{burstCd:0.4, burstDur:-1} } ],
      [ { id:'ev_v1', ic:'sk_ev_v1',  name:'물대포', desc:'기본공격이 적을 2.5초간 35% 감속', fx:{atkSlow:0.35} },
        [ { id:'ev_v2', ic:'sk_ev_v2', area:{k:'adapt',mul:1.4},  name:'파도', desc:'적응 스킬 범위 +40%', fx:{skillRange:0.4} },
          { id:'ev_v2b', ic:'sk_ev_v2b', area:{k:'adapt'}, name:'소용돌이', desc:'적응에 맞은 적(최대 8, 보스 제외)을 그중 가장 뒤 적 쪽으로 길을 따라 조금 끌어당겨 모음', fx:{whirl:1} } ],
        { id:'ev_v3', ic:'sk_ev_v3', area:{k:'adapt'},  name:'해류', desc:'적응에 맞은 적은 6초간 물 타워에 맞을 때마다 0.2초 묶임 (적마다 최대 1초)', fx:{current:1} },
        { id:'ev_vc', ic:'sk_ev_vc',  name:'샤미드 각성', desc:'적응에 맞은 적 5초간 받는 피해 +30%. 대신 적응 피해 -10%', fx:{vulnerable:0.3, adaptDmg:-0.1} } ],
    ],
    [ { id:'ev_L01', ic:'sk_ev_L01', area:{k:'hero',r:120}, name:'증기', between:[0,1], desc:'다재다능이 끝날 때 영웅 주변(맵에 표시) 폭발 (기본공격 ×3)', fx:{steam:3} },
      { id:'ev_L12', ic:'sk_ev_L12', name:'폭풍', between:[1,2], desc:'감속된 적에게 기본공격이 1명 더 튕김 (최대 3명)', fx:{storm:1} },
      { id:'ev_L20', ic:'sk_ev_L20', area:{k:'adapt'}, name:'수증기', between:[2,0], desc:'적응에 맞은 화상 적은 2초 스턴', fx:{vapor:1} } ]),
};
// 수치를 ×1.5 하지 않는 효과 (켜기/끄기형)
const SKILL_FLAG_FX = ['burstSplash','miracle','mergeNeed','emberField','whirl','current','steam','storm','vapor','voltStore','dashPierce'];

// ===== 영웅 기본 정의 =====
const HeroDefs = {
  pikachu: {
    id:'pikachu', name:'피카츄', baseColor:'#ffd600',
    role:'전기 딜러',
    passive:'전기 타워 1개당 전기 타워 공격력 +5% (6개면 최대 30%) · 라이츄: +7.5% (최대 45%)',
    evolution:{ level:10, options:[
      // v27-60: 데미지 특화로 통일(다른 강화 요소는 패시브 쪽에서 담당)
      { id:'raichu', name:'라이츄', color:'#ff9800', dmgMul:1.35, rangeMul:1.15, fireRateMul:1.0 },
    ]},
    attack:{
      baseRange:119, baseDamage:11, baseFireRate:1.1, // v3.4: 피카츄는 딜러형 → 세 영웅 중 공격력 최고
      rangePerLevel:4, damagePerLevel:2.2,
      projColor:'#fff176', projEmoji:'⚡', dmgType:'special',
      status:{type:'stun', duration:0.15},
    },
    // v28: 패시브는 Hero._applyAura()에서 타워 전용 배율(_heroDmgMul 등)로 매 프레임 계산 (덮어쓰기 버그 방지)
    passiveApply(engine, hero) {},
    skills:[
      {
        name:'100만볼트', emoji:'⚡', baseCooldown:28,
        desc:'범위 내 모든 적에게 전기 데미지 + 감전',
        cast(hero, engine, recast) {
          // v27-60: 레벨만 반영하던 고정 데미지 → 오토어택 데미지(타입강화/진화 다 반영됨) 비례로 변경
          const r = (140 + hero.level * 10) * (1 + hero._skillVal('skillRange', 0) + hero._skillVal('voltRange', 0)); // 정전
          const dmg = hero.attackDamage * 1.8, vuln = hero._skillVal('voltVuln', 0); // 전류망
          const stun = 0.9 + hero._skillVal('stunPlus', 0);
          const slow = hero._skillVal('voltSlow', 0), bossStun = hero._skillVal('bossStun', 0);
          for (const e of engine.enemies) {
            if (e.dead||e.reachedEnd) continue;
            if (Math.hypot(e.x-hero.x,e.y-hero.y) <= r) {
              e.takeDamage(dmg, 'special');
              e.applyStatus('stun', stun, 0);
              if (slow) e.applyStatus('slow', 3, 1 - slow);
              if (bossStun && e.isBoss) e.stunned = Math.max(e.stunned || 0, bossStun); // 정전: 면역 무시
              if (vuln) { e._vulnTimer = 5; e._vulnMul = Math.max(e._vulnMul || 1, 1 + vuln); }
            }
          }
          if (!recast && hero._skillVal('thunderDouble', 0)) hero._recastTimer = 0.6; // 뇌격
          engine.particles.push(new AoeBurst(hero.x, hero.y, r, '#fff176'));
          engine.spawnFloatingText('100만볼트!', hero.x, hero.y-32, '#ffeb3b');
        }
      },
      {
        name:'전광석화', emoji:'💨', baseCooldown:21,
        desc:'가장 강한 적에게 즉시 막대한 피해',
        cast(hero, engine) {
          let target=null, maxHp=-1;
          for (const e of engine.enemies) {
            if (e.dead||e.reachedEnd) continue;
            if (e.hp > maxHp) { maxHp=e.hp; target=e; }
          }
          if (target) {
            // v27-60: 고정 데미지 → 오토어택 데미지 비례 (타입강화/진화 반영)
            target.takeDamage(hero.attackDamage * 4.5, 'special');
            engine.particles.push(new ChainBolt(hero.x, hero.y, target.x, target.y));
            engine.spawnFloatingText('전광석화!', target.x, target.y-22, '#ffd600');
          }
        }
      },
    ],
  },

  togepi: {
    id:'togepi', name:'토게피', baseColor:'#fff9c4',
    role:'서포터 / 행운',
    passive:'골드 획득 +10% · 이자 상한 +5 · 토게틱: 노말·레어 합성 10% 확률 2등급 상승',
    evolution:{ level:10, options:[
      // v27-60: 서포터 역할에 맞게 한 스탯 몰빵 대신 고르게 - 대신 패시브/스킬(행복의알) 쪽이 진짜 힘
      { id:'togetic', name:'토게틱', color:'#f8bbd0', dmgMul:1.15, rangeMul:1.35, fireRateMul:1.10 },
    ]},
    attack:{
      baseRange:112, baseDamage:8, baseFireRate:1.0, // v4: 6→8 (시뮬 3판 모두 111웨이브로 최하위, 영웅 성장 곡선 완화분 보전) // v3.4: 토게피는 경제·행운 지원형 → 공격력은 피카츄의 약 60% (대전에선 versus.js가 9로)
      rangePerLevel:4, damagePerLevel:1.5, // v27-46: damagePerLevel 2→4 (요청5: 성장이 너무 약했음)
      projColor:'#fff59d', projEmoji:'✨', dmgType:'special',
    },
    passiveApply(engine, hero) {
      // v28 (설계서 §6): 직접 화력은 최하, 대신 경제·합성 운 담당
      engine._togepiGoldMul = 1.10 + hero._skillVal('goldBonus', 0); // 대전 +10% 추가분은 뺌(봇 51판 토게피 73% 승)
      engine._interestCapBonus = 5 + hero._skillVal('interestCap', 0);
      engine._waveBonusMul = 1 + hero._skillVal('waveBonus', 0);
      engine._mergeJumpChance = (hero.evolved === 'togetic' ? 0.10 : 0) + hero._skillVal('jump', 0);
      engine._jackpot = hero._skillVal('jackpot', 0) > 0; // 3차: 대박 터지면 골드 (gacha.js rollRandomMerge)
      engine._pityWeight = 1.5 + hero._skillVal('pityBoost', 0);
      engine._coinDiscount = hero._skillVal('coinDiscount', 0);
      engine._miracle = hero._skillVal('miracle', 0) > 0;
      engine._freePullEvery = hero._skillVal('freePull', 0);
      engine._interestCeilBonus = hero._skillVal('capCeil', 0);  // 저축: 이자 상한 끝값 45→60
      engine._buyDiscount = hero._skillVal('buyDiscount', 0);    // 즉시 투자
      engine._fastClearBonus = hero._skillVal('fastClear', 0);   // 빠른 정리
      engine._recycle = hero._skillVal('recycle', 0);            // 재활용
      engine._mergeNeed = 3 + Math.round(hero._skillVal('mergeNeed', 0)); // 기적 (손해)
      engine._coinRefund = hero._skillVal('coinRefund', 0) > 0;  // 복리
      const eg = hero._eggTimer > 0 ? hero._skillVal('eggGold', 0) : 0; // 축제
      engine._heroKillGoldMul = Math.max(0.3, 1 + hero._skillVal('killGold', 0)) * (1 + eg); // 황금 정원 (손해)
    },
    skills:[
      {
        name:'메트로놈', emoji:'🎲', baseCooldown:33,
        desc:'랜덤 대형 효과 발동',
        cast(hero, engine) {
          // v28: 더블 메트로놈 노드면 서로 다른 효과 2개 동시 발동
          const danger = engine.enemies.some(e => e.isBoss && !e.dead) || engine.enemies.length >= 30; // v3.7: 위기엔 전투 효과만
          const rolls = (danger ? [0,1,2] : [0,1,2,3]).sort(() => Math.random() - 0.5).slice(0, hero._skillVal('metroDouble', 0) ? 2 : 1);
          for (const roll of rolls) {
          if (roll === 0) {
            const dmg = hero.attackDamage * 1.6; // v27-60: 고정값 → 오토어택 비례로 통일
            for (const e of engine.enemies) { if (!e.dead&&!e.reachedEnd) e.takeDamage(dmg,'special'); }
            engine.spawnFloatingText('전체 피해!', hero.x, hero.y-32, '#ffd54f');
          } else if (roll === 1) {
            for (const e of engine.enemies) { if (!e.dead&&!e.reachedEnd) e.applyStatus('slow',3.5,0.38); }
            engine.spawnFloatingText('전체 슬로우!', hero.x, hero.y-32, '#5b9dff');
          } else if (roll === 2) {
            for (const e of engine.enemies) { if (!e.dead&&!e.reachedEnd) e.applyStatus('stun',1.5,0); }
            engine.spawnFloatingText('전체 스턴!', hero.x, hero.y-32, '#ba68c8');
          } else {
            const g = 80 + (engine.pw || 0) * 12; // v6 환산 웨이브 // v3.7: 웨이브 비례
            engine.addGold(g);
            engine.spawnFloatingText(`골드 획득! +${g}g`, hero.x, hero.y-32, '#ffc24b');
          }
          }
          const mp = hero._skillVal('metroPull', 0); // 응원단장: 무료 일반 뽑기 (판당 5번)
          if (mp && hero._metroPulls < 5 && Math.random() < mp && window.rollTower && window.app?._addToStorage) {
            hero._metroPulls++;
            const d = window.rollTower('normal');
            app._addToStorage([d]);
            app.showWaveAnnounce && app.showWaveAnnounce(`응원단장! ${d.name} 획득 → 보관함`, '#f48fb1');
          }
        }
      },
      {
        name:'행복의알', emoji:'🥚', baseCooldown:36,
        desc:'모든 타워 공격력 +25~40% (레벨 비례, 10초)',
        cast(hero, engine) {
          // v27-29 버그수정: buffDmgMul(영구필드)에 직접 곱하고 타이머 해제 로직이 아예 없어서,
          // 쿨다운 24초마다 재사용할 때마다 데미지가 영구적으로 복리 누적되고 있었음(요청 - 지속피해
          // 원인 재검토 결과 발견. 셋 중 쿨다운이 제일 짧아 가장 심각했을 가능성). 임시배율 필드로 교체.
          // v27-60: 고정 +25%는 레벨을 올려도 안 세지는 유일한 스킬이었음 - 레벨 비례로 변경(Lv1=+25%, Lv25=+40%)
          const mul = 1 + 0.25 + hero.level * 0.006 + hero._skillVal('eggPower', 0);
          const dur = hero._eggDuration(), spd = hero._skillVal('eggSpeed', 0);
          const relay = hero._skillVal('eggRelay', 0); // 응원 릴레이: 근처 220px만, 효과 ×1.6
          for (const t of engine.towers) {
            if (relay && Math.hypot(t.x - hero.x, t.y - hero.y) > 220) continue;
            const k = relay || 1;
            t._tempDmgMul = 1 + (mul - 1) * k;
            if (spd) t._tempSpeedMul = 1 + spd * k; // 축복
            t._pokecenterTimer = dur; // 타워 update()의 만료처리 로직 재사용
          }
          hero._eggTimer = dur;
          if (relay) engine.particles.push(new AoeBurst(hero.x, hero.y, 220, '#fff59d'));
          engine.spawnFloatingText('행복의알!', hero.x, hero.y-32, '#fff59d');
        }
      },
    ],
  },
};


// ===== 이브이 (만능형, 레벨8에 3갈래 진화 선택) =====
HeroDefs.eevee = {
  id:'eevee', name:'이브이', baseColor:'#a1887f',
  role:'만능형 (진화로 특화)',
  passive:'모든 타워 공격력 +5% · Lv10에 3갈래 진화 (같은 갈래 스킬트리 효과 ×1.5)',
  attack:{
    baseRange:116, baseDamage:11, baseFireRate:1.1, // v3.3: 초반이 너무 약했음 (7·0.95 → 11·1.1)
    rangePerLevel:4, damagePerLevel:1.8,
    projColor:'#d7ccc8', projEmoji:'⭐', dmgType:'special',
  },
  evolution:{ level:10, options:[
    // v27-60: "사거리 특화"는 DPS에 실질적 의미가 없다는 지적 반영 - 샤미드는 사거리 대신
    // 슬로우/CC 기능을 실제로 강화하는 쪽으로 재설계 (아래 '적응' 스킬에서 분기 처리)
    { id:'vaporeon', name:'샤미드',   color:'#29b6f6', dmgMul:1.20, rangeMul:1.30, fireRateMul:1.00, focus:'물(슬로우 서포터 특화, 감속된 적 받는 피해 +20%)' },
    { id:'jolteon',  name:'쥬피썬더', color:'#ffd600', dmgMul:1.10, rangeMul:1.05, fireRateMul:1.40, focus:'전기(공속 특화)' },
    { id:'flareon',  name:'부스터',   color:'#ff5722', dmgMul:1.60, rangeMul:1.05, fireRateMul:1.00, focus:'불(데미지 특화)' },
  ]},
  passiveApply(engine, hero) {}, // v28: Hero._applyAura()에서 처리
  skills:[
    {
      name:'적응', emoji:'🌀', baseCooldown:28,
      desc:'범위 내 모든 적 슬로우 + 소량 피해 (진화 시 특성 강화)',
      cast(hero, engine) {
        // v27-60: 고정 데미지 → 오토어택 비례로 변경 + 진화별 실제 기능 차등
        // (기존엔 샤미드/쥬피썬더/부스터가 색깔만 다르고 완전히 같은 스킬이었음)
        const r = (140 + hero.level * 8) * (1 + hero._skillVal('skillRange', 0));
        let dmgMul = 1.5, slowDur = 2.5, slowFactor = 0.5;
        if (hero.evolved === 'vaporeon') { dmgMul = 1.2; slowDur = 4.0; slowFactor = 0.65; }      // 물: 슬로우 서포터
        else if (hero.evolved === 'flareon') { dmgMul = 2.0; slowDur = 1.5; slowFactor = 0.30; }   // 불: 데미지 특화
        // 쥬피썬더는 기본값 유지 (공속 특화는 오토어택 fireRateMul로 이미 충분히 반영됨)
        const dmg = hero.attackDamage * dmgMul * (1 + hero._skillVal('adaptDmg', 0));
        const vuln = hero._skillVal('vulnerable', 0) + (hero.evolved === 'vaporeon' ? 0.20 : 0); // v3.7: 샤미드 기본 약화 +15% → 3차(12-24) +20%
        const current = hero._skillVal('current', 0), vapor = hero._skillVal('vapor', 0);
        const hit = [];
        for (const e of engine.enemies) {
          if (e.dead||e.reachedEnd) continue;
          if (Math.hypot(e.x-hero.x,e.y-hero.y) <= r) {
            const burning = e.burning > 0;
            e.takeDamage(dmg, 'special');
            e.applyStatus('slow', slowDur, slowFactor);
            if (vuln) { e._vulnTimer = 5; e._vulnMul = Math.max(e._vulnMul || 1, 1 + vuln); } // 샤미드 각성
            if (current) { e._currentTimer = 6; e._currentLeft = 1; } // 해류
            if (vapor && burning) e.applyStatus('stun', 2, 0); // 수증기
            if (!e.dead) hit.push(e);
          }
        }
        if (hero._skillVal('whirl', 0)) { // 소용돌이: 가장 뒤 적 쪽으로 모음 (보스 제외, 최대 8, 길 따라 최대 80px 뒤로)
          const pull = hit.filter(e => !e.isBoss).sort((x, y) => y.distTraveled - x.distTraveled).slice(0, 8);
          if (pull.length > 1) {
            const last = pull.reduce((m, e) => (e.distTraveled < m.distTraveled ? e : m));
            for (const e of pull) if ((e.laps || 0) === (last.laps || 0)) e.distTraveled = Math.max(last.distTraveled, e.distTraveled - 80);
            engine.particles.push(new AoeBurst(last.x, last.y, 70, '#29b6f6'));
          }
        }
        if (hero._skillVal('emberField', 0)) hero._fireFields.push({ x: hero.x, y: hero.y, t: 4, tick: 0 }); // 불씨
        engine.particles.push(new AoeBurst(hero.x, hero.y, r, hero._evoColor || '#a1887f'));
        engine.spawnFloatingText('적응!', hero.x, hero.y-32, '#d7ccc8');
      }
    },
    {
      // v27-60: 기존 "쿨다운 즉시 30% 감소"는 다른 영웅들의 즉발 딜/CC 스킬에 비해 체감이
      // 약하다는 지적(요청) - 이브이의 "다재다능(여러 형태로 진화 가능)" 컨셉에 맞게, 짧은 시간
      // 데미지·공속·사거리를 전부 끌어올리는 올스탯 버스트로 교체 (진화 후에도 그대로 사용 가능)
      name:'다재다능', emoji:'🌈', baseCooldown:32,
      desc:'짧은 시간 데미지+공속+사거리 대폭 상승',
      cast(hero, engine) {
        hero._burstTimer = hero._burstDuration(); // 레벨이 오를수록 지속시간도 늘어남
        const herd = hero._skillVal('herdTime', 0); // 몰이 타이밍: 사거리 안 적 12마리 이상
        if (herd) {
          const rr = hero.attackRange * 1.0;
          const n = engine.enemies.filter(e => !e.dead && !e.reachedEnd && Math.hypot(e.x - hero.x, e.y - hero.y) <= rr).length;
          if (n >= 12) { hero._burstTimer += herd; engine.spawnFloatingText(`몰이 +${Math.round(herd)}초`, hero.x, hero.y - 48, '#ffd600'); }
        }
        engine.particles.push(new AoeBurst(hero.x, hero.y, 60, hero._evoColor || '#b18cff'));
        engine.spawnFloatingText('다재다능!', hero.x, hero.y-32, '#b18cff');
      }
    },
  ],
};

// v3.7 최종 각성 (아이템) 보너스 — 레벨 진화 후 웨이브 60 전후에 얻는 마지막 성장
const AWAKEN_FX = {
  togetic: { eggSpeed:0.20, metroDouble:1 },   // 토게키스: 행복의알 공속+20%, 메트로놈 2개 동시
  togepi:  { eggSpeed:0.20, metroDouble:1 },
  flareon: { critChance:0.15 },                // 부스터: 크리 +15% + 기본공격 광역(45)
  jolteon: { chainAtk:2 },                     // 쥬피썬더: 연쇄 +2
  vaporeon:{ vulnerable:0.15 },                // 샤미드: 받는 피해 증가 +15% 추가
};
function castGmax(hero, engine) { // 피카츄 각성 스킬: 20초 거대화, 공격력×1.5·광역, 쿨 90초
  if (!hero._awaken || hero._gmaxCd > 0) return false;
  hero._gmaxTimer = 20; hero._gmaxCd = 90;
  hero._formImg = window.loadSpriteImage ? window.loadSpriteImage('assets/heroes/gmax_pikachu.png') : null;
  engine.triggerScreenShake && engine.triggerScreenShake(8, 0.35);
  for (let k = 0; k < 3; k++) engine.particles.push(new AoeBurst(hero.x, hero.y, 70 + k * 45, '#ffe14a'));
  engine.spawnFloatingText('거다이맥스!', hero.x, hero.y - 44, '#ffe14a', { fontSize: 18, life: 1.2 });
  return true;
}
window.castGmax = castGmax;

// ===== HERO CLASS =====
// 3차(12-24): 영웅 레벨 필요 경험치 증가율. 봇 비교로 정함, 주소 ?xpg= 로 시험
const HERO_XP_GROW = (() => { const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : ''); return q.has('xpg') ? +q.get('xpg') : 1.2; })();
class Hero {
  constructor(heroId, x, y, skinId='default') {
    this.id = heroId;
    this.def = HeroDefs[heroId];
    this.x = x; this.y = y;
    this.level = 1;
    this.exp = 0;
    this.expToNext = 60; // v3.7: 100·×1.3이면 웨이브40에 Lv7 → 60·×1.15 (웨이브30≈Lv10·50≈Lv15·63≈Lv20)
    this.skinId = 'default'; // v3.2: 스킨 시스템 제거 (색만 바꾸는 수준이라 의미가 없었음)
    this._bobPhase = Math.random() * Math.PI * 2; // v27-51: 아이들 모션 위상차

    // 스킬 쿨다운
    this.cooldowns = this.def.skills.map(() => 0);
    this.castFlash = [0, 0];

    // 자동 공격
    this.attackTarget = null;
    this.attackCooldown = 0;

    // 스킬트리
    this.skillPoints = 1;   // 시작시 1포인트
    this.unlockedSkills = new Set();
    this._skillResetUsed = false; // 판마다 1번 되돌리기
    this._voltCharges = 0;        // 충전 보관
    this._staticUsed = 0;         // 정전기 (한 번 쿨 동안 줄인 초)
    this._eggTimer = 0;           // 행복의알 남은 시간 (박수·축제·응원 릴레이)
    this._fireFields = [];        // 불씨
    this._metroPulls = 0;         // 응원단장 (판당 5번)

    // 애니메이션
    const drawFn = (window.HeroDrawFns && window.HeroDrawFns[heroId]) || null;
    this.rig = drawFn ? new window.SpriteRig(drawFn, {attackDuration:0.3, bobAmount:2.5, bobSpeed:3}) : null;
  }

  get skin() { return SkinDefs[this.id][this.skinId] || SkinDefs[this.id].default; }
  get skinFx() { return this.skin.fxColor; }
  get name() { return this.evolved ? (this._evoName || this.def.name) : this.def.name; }

  get attackRange() {
    const a = this.def.attack;
    if (!a) return 0;
    const burst = (this._burstTimer > 0) ? 1.3 + this._skillVal('dashRange', 0) : 1; // 질주
    return (a.baseRange + (this.level-1)*a.rangePerLevel) * (1 + this._skillVal('atkRange', 0)) * (this._evoRangeMul || 1) * burst;
  }
  get attackDamage() {
    const a = this.def.attack;
    if (!a) return 0;
    const burst = (this._burstTimer > 0) ? 1.4 : 1, gmax = this._gmaxTimer > 0 ? 1.5 : 1;
    const base = (a.baseDamage + (this.level-1)*a.damagePerLevel) * (1 + this._skillVal('atkDmg', 0) + (this._multiTargetDmgBonus || 0)) * (this._evoDmgMul || 1) * burst;
    // v3.2: 적 체력이 웨이브마다 지수로 오르니 영웅도 같은 곡선으로 성장 (예전엔 레벨 비례 직선이라 후반에 무의미)
    const w = window.app?.engine?.pw || 0; // v6 환산 웨이브
    const waveScale = Math.pow(1.026, Math.max(0, w - 5)); // v3.8: 1.04 → 1.033 / v4: 시뮬(이상적 플레이 9판)에서 1.033이면 영웅 비중 피카츄 39~51%·이브이 37~69% → 1.026(120웨이브 ×19)으로 20~30% 목표
    return base * this._typeUpgradeDmgMul() * waveScale * (this._formMul || 1) * gmax * (window.app?.engine?._cardMods?.heroDmg || 1);
  }

  // v27-8: 영웅도 해당 속성의 타입강화 영향을 받도록 추가 (기존엔 전혀 반영 안 되고 있었음)
  _typeUpgradeDmgMul() {
    const type = HERO_TYPE_MAP[this.evolved || this.id];
    if (!type || !window.getTypeUpgradeAt || !window.TypeUpgradeLevels) return 1;
    const level = window.TypeUpgradeLevels[type] || 0;
    let mul = 1;
    for (let i = 0; i < level; i++) {
      { const u = window.getTypeUpgradeAt(type, i); mul *= (1 + (u.heroVal ?? u.val)); } // v28: 영웅은 heroVal(단계당 15%, 무한 6%)
    }
    return mul;
  }
  get attackFireRate() {
    const a = this.def.attack;
    if (!a) return 0;
    const burst = (this._burstTimer > 0) ? 1.4 : 1;
    // v27-60 버그수정: 진화 배율이 공속엔 전혀 안 붙고 있었음 - "쥬피썬더는 공속특화"가
    // 사실상 이름만 붙어있고 실제 공속은 이브이랑 완전히 같았던 문제 (요청: 진화별 실제 기능 차등)
    const calm = this._burstTimer > 0 ? 0 : this._skillVal('calmSpeed', 0); // 부스터 각성: 다재다능 밖 공속 -15%
    return a.baseFireRate * Math.max(0.3, 1 + this._skillVal('fireRate', 0) + calm) * (this._evoFireRateMul || 1) * burst;
  }

  // 스킬트리 값 합산
  // v28: 노드 fx 합산. 이브이는 고른 진화와 같은 갈래 노드의 수치 효과 ×1.5 (플래그형 효과는 그대로)
  // (예전엔 크리티컬 노드 값이 객체라 합산에서 통째로 무시돼 크리티컬이 아예 안 터지던 버그가 있었음)
  _skillVal(type, defaultVal = 0) {
    const tree = SkillTrees[this.id];
    if (!tree) return defaultVal;
    let total = defaultVal;
    for (const nodeId of this.unlockedSkills) {
      const node = tree.nodes.find(n => n.id === nodeId);
      const v = node?.fx?.[type];
      if (typeof v !== 'number') continue;
      const boosted = node.evo && node.evo === this.evolved && v > 0 && !SKILL_FLAG_FX.includes(type); // 1~3단계만 (대가형·연결은 evo 없음)
      total += boosted ? v * 1.5 : v;
    }
    if (this._awaken) total += (AWAKEN_FX[this.evolved || this.id] || {})[type] || 0; // v3.7 최종 각성
    return total;
  }

  // 쿨타임: 감소를 다 곱해도 기본의 40% 밑으로 안 내려감. 지속형 버프는 지속시간 + 5초보다 짧아지지 않음.
  _skillCd(idx) {
    const base = this.def.skills[idx].baseCooldown;
    let mul = (1 - this._skillVal('cdReduce', 0)) * (window.app?.engine?._cardMods?.heroCd || 1);
    if (this.id === 'eevee' && idx === 1) mul *= 1 - this._skillVal('burstCd', 0); // 쥬피썬더 각성
    if (this.id === 'pikachu' && idx === 0) mul *= 1 + this._skillVal('voltCd', 0); // 정전 (손해)
    if (this.id === 'togepi' && idx === 1) mul *= 1 + this._skillVal('eggCd', 0);   // 축복 (손해)
    let cd = base * Math.max(0.4, mul);
    if (this.id === 'eevee' && idx === 1) cd = Math.max(cd, this._burstDuration() + 5);
    if (this.id === 'togepi' && idx === 1) cd = Math.max(cd, this._eggDuration() + 5);
    return cd;
  }
  _burstDuration() { return Math.max(2, 4 + this.level * 0.12 + this._skillVal('burstDur', 0)); }
  _eggDuration() { return 10 + this._skillVal('eggDur', 0); }

  // v28: 영웅이 타워에 주는 효과를 '전용 배율'로 매 프레임 새로 계산 → 덮어쓰기/누적 버그 원천 차단
  // (예전엔 패시브가 tower.buffDmgMul을 max()로 덮어써서 타입강화 효과가 지워지거나 영구 누적됐음)
  _applyAura(engine) {
    const towers = engine.towers;
    if (this.id === 'eevee') engine._slowAmp = this.evolved === 'vaporeon' ? 0.2 : 0; // 3차(12-24): 샤미드는 감속된 적이 받는 피해 +20% (버티면서 잡기)
    const elecs = towers.filter(t => t.def?.type === 'electric');
    const isPika = this.id === 'pikachu';
    const per = this.evolved ? 0.075 : 0.05, cap = this.evolved ? 0.45 : 0.30; // v3.7: 전기 6개면 최대
    const allDmg = (this.id === 'eevee' ? 0.05 : 0) + this._skillVal('globalDmg', 0);
    const eDmg = (isPika ? Math.min(cap, elecs.length * per) : 0) + this._skillVal('elecDmg', 0);
    const oDmg = this._skillVal('otherDmg', 0);
    const eSpd = this._skillVal('elecSpeed', 0), eRng = this._skillVal('elecRange', 0);
    const series = this._skillVal('series', 0), rx = this._skillVal('chainRx', 0), reso = this._skillVal('resonance', 0);
    const clap = this._eggTimer > 0 ? this._skillVal('eggClap', 0) : 0;
    for (const t of towers) {
      const elec = t.def?.type === 'electric';
      let dmg = allDmg + (elec ? eDmg : oDmg), spd = elec ? eSpd : 0, rng = elec ? eRng : 0;
      if (elec && series) { // 직렬 연결
        let near = 0;
        for (const o of elecs) if (o !== t && Math.hypot(o.x - t.x, o.y - t.y) <= 120 && ++near >= 2) break;
        if (near >= 2) dmg += series;
      }
      if (elec && rx && t._rxTimer > 0) spd += rx * (t._rxStacks || 0); // 연쇄 반응
      if (elec && reso && Math.hypot(t.x - this.x, t.y - this.y) <= 180) spd += reso; // 공명
      if (clap && Math.hypot(t.x - this.x, t.y - this.y) <= 220) rng += clap; // 박수
      t._heroDmgMul = Math.max(0.3, 1 + dmg);
      t._heroSpeedMul = 1 + spd;
      t._heroRangeMul = 1 + rng;
    }
  }

  // 적이 죽을 때 (engine._recordKill에서 호출)
  onKill(src, engine) {
    const st = this._skillVal('staticCd', 0); // 정전기
    if (st && this.cooldowns[0] > 0 && this._staticUsed < 5) {
      const cut = Math.min(st, 5 - this._staticUsed);
      this.cooldowns[0] -= cut; this._staticUsed += cut;
    }
    if (src && src._gachaId && src.def?.type === 'electric' && this._skillVal('chainRx', 0)) { // 연쇄 반응
      src._rxStacks = src._rxTimer > 0 ? Math.min(4, (src._rxStacks || 0) + 1) : 1;
      src._rxTimer = 3;
    }
  }

  // 찍을 수 있나: 'have' | 'can' | 'poor'(SP 부족) | 'lock'(앞 칸 필요) | 'fork'(갈림길 반대쪽을 이미 고름)
  skillNodeState(node) {
    const has = id => this.unlockedSkills.has(id);
    if (has(node.id)) return 'have';
    const tree = SkillTrees[this.id];
    if (node.fork && tree.nodes.some(n => n.fork === node.fork && n.id !== node.id && has(n.id))) {
      // 카드 '두 갈래 길': 갈림길 하나는 양쪽 다 찍을 수 있음
      const tw = window.app?.engine?._cards?.twoway ? 1 : 0;
      const both = new Set(tree.nodes.filter(n => n.fork && has(n.id)).map(n => n.fork).filter(f => tree.nodes.filter(n => n.fork === f).every(n => has(n.id)))).size;
      if (both >= tw) return 'fork';
    }
    if (node.requires && !has(node.requires)) return 'lock';
    if (node.requiresAny && !node.requiresAny.some(has)) return 'lock';
    if (node.needs && !node.needs.every(ids => ids.some(has))) return 'lock';
    return this.skillPoints >= node.cost ? 'can' : 'poor';
  }

  // 스킬트리 창에서 고른 칸의 범위를 맵에 원으로 (engine._skillAreasNow)
  skillAreaCircles(area, engine) {
    const me = [{ x: this.x, y: this.y }], mul = area.mul || 1;
    const elecs = engine.towers.filter(t => t.def?.type === 'electric');
    switch (area.k) {
      case 'hero': return me.map(p => ({ ...p, r: area.r }));
      case 'heroAtk': return me.map(p => ({ ...p, r: this.attackRange * mul }));
      case 'volt': return me.map(p => ({ ...p, r: (140 + this.level * 10) * (1 + this._skillVal('skillRange', 0) + this._skillVal('voltRange', 0)) * mul }));
      case 'adapt': return me.map(p => ({ ...p, r: (140 + this.level * 8) * (1 + this._skillVal('skillRange', 0)) * mul }));
      case 'elec': return elecs.map(t => ({ x: t.x, y: t.y, r: area.r }));
      case 'elecTower': return elecs.map(t => ({ x: t.x, y: t.y, r: (t.range || 0) * 1.15 }));
    }
    return [];
  }

  spentSkillPoints() {
    const tree = SkillTrees[this.id];
    return tree ? [...this.unlockedSkills].reduce((a, id) => a + (tree.nodes.find(n => n.id === id)?.cost || 0), 0) : 0;
  }

  // 판마다 1번: 찍은 SP 전부 돌려받기
  resetSkills(engine) {
    if (this._skillResetUsed || !this.unlockedSkills.size) return false;
    this.skillPoints += this.spentSkillPoints();
    this.unlockedSkills.clear();
    this._skillResetUsed = true;
    this._voltCharges = 0; this._fireFields = [];
    engine && engine.spawnFloatingText('스킬 되돌리기!', this.x, this.y - 40, '#a78bfa');
    return true;
  }

  unlockSkillNode(nodeId, engine) {
    const tree = SkillTrees[this.id];
    if (!tree) return false;
    const node = tree.nodes.find(n => n.id === nodeId);
    if (!node) return false;
    if (this.skillNodeState(node) !== 'can') return false;
    this.skillPoints -= node.cost;
    this.unlockedSkills.add(nodeId);

    // 즉발 효과
    if (node.type === 'maxLives' && engine) {
      engine.lives += node.value;
      engine.onLivesChange && engine.onLivesChange(engine.lives);
    }
    engine && engine.spawnFloatingText(`${node.name}!`, this.x, this.y-40, '#a78bfa');
    return true;
  }

  gainExp(amount, engine) {
    this.exp += amount;
    while (this.exp >= this.expToNext && this.level < 25) {
      this.exp -= this.expToNext;
      this.level++;
      this.skillPoints++;
      this.expToNext = Math.floor(this.expToNext * ((window.Versus && Versus.active) ? 1.15 : HERO_XP_GROW)); // 3차(12-24): 만렙 25가 16~18웨이브 → 22~24웨이브 (대전은 예전 그대로)
      engine && engine.spawnFloatingText(`${this.def.name} Lv${this.level}! +SP`, this.x, this.y-42, '#ffc24b');
      engine && engine.particles && engine.particles.push(new AoeBurst(this.x, this.y, 50, '#ffc24b'));

      // 진화 체크 (스킬트리로 전략 짜다가 한참 뒤에 진화하도록 레벨 게이트)
      const evo = this.def.evolution;
      if (evo && !this.evolved && !this.evolutionPending && this.level >= evo.level) {
        if (evo.options.length === 1) {
          this._evolve(evo.options[0], engine);
        } else {
          this.evolutionPending = true;
          engine && engine.onHeroEvolutionReady && engine.onHeroEvolutionReady(this);
        }
      }
    }
  }

  // 진화 실행 (단일 경로는 자동, 다중 경로는 evolutionPending 상태에서 evolve() 수동 호출)
  _evolve(option, engine) {
    const fromKey = this.evolved || this.id; // 12-25 진화 연출: 옛 모습 → 흰 실루엣 깜빡임 → 번쩍 → 새 모습 (게임은 안 멈춤)
    this._evoFx = { t0: performance.now(), from: fromKey, color: option.color || '#ffe066', burst: false };
    this.evolved = option.id;
    this.evolutionPending = false;
    // v27-60: 데미지/사거리/공속을 각각 다른 배율로 - 진화마다 "숫자만 다른 같은 유닛"이 아니라
    // 진짜 역할이 갈리도록 (요청: "샤미드 같은 애들 너무 약함... 기능적인 면이 더 들어가야")
    const fallback = option.statMul || 1.2;
    this._evoDmgMul = option.dmgMul || fallback;
    this._evoRangeMul = option.rangeMul || fallback;
    this._evoFireRateMul = option.fireRateMul || 1.0;
    this._evoColor = option.color;
    this._evoName = option.name; // v27 fix: 진화 후 이름이 안 바뀌던 버그
    engine && engine.spawnFloatingText(`${option.name}(으)로 진화!`, this.x, this.y-46, option.color);
    // 충격파·흔들림은 연출의 번쩍 순간(_drawEvoFx)으로 옮김
    engine && engine.onHeroEvolved && engine.onHeroEvolved(this);
  }
  evolve(optionId, engine) {
    const evo = this.def.evolution;
    if (!evo || !this.evolutionPending) return false;
    const option = evo.options.find(o => o.id === optionId);
    if (!option) return false;
    this._evolve(option, engine);
    return true;
  }

  // 12-25 진화 연출 (약 1.6초, 영웅 자리에만 그림 · 공격·웨이브는 그대로 진행)
  // ① 0~1.0초: 옛 모습이 하얗게 물들고, 옛·새 흰 실루엣이 점점 빠르게 번갈아 + 아래서 빛기둥·불꽃 올라옴
  // ② 1.0초: 번쩍(흰 빛 + 충격파 + 살짝 흔들림)  ③ 1.15~1.6초: 새 모습이 흰빛을 벗으며 톡 튀어나옴
  _drawEvoFx(ctx, newImg, newB, newKey, size, dh, top) {
    const fx = this._evoFx, D = 1600, el = performance.now() - fx.t0;
    if (el >= D || !window.tintedSprite) { this._evoFx = null; return false; }
    const p = el / D, cx = this.x, foot = top + dh, col = fx.color;
    const oldPath = window.HeroSpriteImages && HeroSpriteImages[fx.from], oldImg = oldPath && window.loadSpriteImage(oldPath);
    const oldB = window.SpriteBoundsCache?.[oldPath], newPath = HeroSpriteImages[newKey];
    const ok = im => im && im.complete && im.naturalWidth > 0;
    const blit = (im, b, sc, a) => { if (!im || !(im.width > 0)) return; const w = size * sc, h = dh * sc; ctx.globalAlpha = a;
      if (b) ctx.drawImage(im, 0, 0, im.width, im.height, cx - w / 2, foot - h, w, h); else ctx.drawImage(im, cx - w / 2, foot - h, w, h); };
    const src = (im, b) => (b ? (() => { const c = this._evoCrop || (this._evoCrop = new Map()); const k = im.src + '|crop';
      if (!c.has(k)) { const cv = document.createElement('canvas'); cv.width = b.w; cv.height = b.h; cv.getContext('2d').drawImage(im, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h); c.set(k, cv); } return c.get(k); })() : im);
    const white = (im, path, b) => tintedSprite(im, path, b, '#ffffff');
    ctx.save();
    // 빛기둥 (발밑에서 위로): 옆·위가 부드럽게 사라지는 세로 타원 빛 + 바닥에 퍼지는 타원 빛 (각진 네모 X)
    const colA = p < 0.62 ? p / 0.62 : p < 0.75 ? 1 : Math.max(0, 1 - (p - 0.75) / 0.25);
    if (colA > 0) {
      const cw = size * (0.5 + 0.2 * colA), chH = size * 2.4 * Math.min(1, p / 0.3), glow = (x, y, rx, ry, stops, a) => {
        ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        stops.forEach(([o, c]) => g.addColorStop(o, c)); ctx.globalAlpha = a; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill(); ctx.restore(); };
      ctx.globalCompositeOperation = 'lighter';
      glow(cx, foot, size * 0.75, size * 0.24, [[0, 'rgba(255,245,200,0.75)'], [0.5, col + '44'], [1, col + '00']], colA); // 바닥 타원
      glow(cx, foot - chH * 0.42, cw * 0.5, chH * 0.55, [[0, 'rgba(255,250,225,0.55)'], [0.45, col + '33'], [1, col + '00']], colA); // 세로 빛
      ctx.fillStyle = '#fff8d8';
      for (let k = 0; k < 10; k++) { const ph = (el * 0.0012 + k * 0.1) % 1, sx = cx + Math.sin(k * 2.3 + el * 0.004) * cw * 0.35;
        ctx.globalAlpha = colA * (1 - ph); ctx.beginPath(); ctx.arc(sx, foot - ph * chH * 0.85, 1.6 + (k % 3), 0, Math.PI * 2); ctx.fill(); }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (p < 0.62) { // ① 하얗게 물들며 옛·새 실루엣 번갈아 (점점 빨라짐)
      const q = p / 0.62, wa = Math.min(1, q / 0.3), phase = 3 * q + 5.5 * q * q, showNew = q > 0.3 && Math.floor(phase * 2) % 2 === 1;
      if (showNew && ok(newImg)) blit(white(newImg, newPath, newB), newB, 1.08, 1);
      else if (ok(oldImg)) { blit(src(oldImg, oldB), oldB, 1, 1); blit(white(oldImg, oldPath, oldB), oldB, 1, wa); }
    } else if (p < 0.72) { // ② 번쩍
      if (!fx.burst) { fx.burst = true; const e = window.app && app.engine;
        if (e) { e.particles && window.AoeBurst && e.particles.push(new AoeBurst(cx, this.y, 64, '#fff1a8')); e.triggerScreenShake && e.triggerScreenShake(5, 0.25); } }
      const f = 1 - (p - 0.62) / 0.1, R = size * (0.75 + 0.55 * (1 - f)), my = foot - dh / 2; // 가운데 흰빛 · 바깥 옅은 노랑, 빨리 사라짐
      const g = ctx.createRadialGradient(cx, my, 0, cx, my, R);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,253,235,0.85)'); g.addColorStop(0.7, 'rgba(255,240,170,0.25)'); g.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.globalAlpha = 0.35 + 0.65 * f; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, my, R, 0, Math.PI * 2); ctx.fill();
      if (ok(newImg)) blit(white(newImg, newPath, newB), newB, 1.22, 1);
    } else { // ③ 새 모습 톡 (1.22 → 1.0, 살짝 넘쳤다 돌아옴) + 흰빛 걷힘
      const q = (p - 0.72) / 0.28, s = 1 + 0.22 * Math.cos(q * Math.PI * 1.5) * (1 - q);
      if (ok(newImg)) { blit(src(newImg, newB), newB, s, 1); blit(white(newImg, newPath, newB), newB, s, Math.max(0, 1 - q * 1.6)); }
    }
    ctx.restore();
    return true;
  }

  _skinHueShift() {
    const map = {christmas:320, sakura:200, halloween:60};
    return map[this.skinId] || 0;
  }

  findAttackTarget(enemies) {
    if (this.attackTarget && !this.attackTarget.dead && !this.attackTarget.reachedEnd) {
      if (Math.hypot(this.attackTarget.x-this.x,this.attackTarget.y-this.y) <= this.attackRange)
        return this.attackTarget;
    }
    let best=null, bestProgress=-1;
    for (const e of enemies) {
      if (e.dead||e.reachedEnd) continue;
      if (Math.hypot(e.x-this.x,e.y-this.y) > this.attackRange) continue;
      if (e.distTraveled > bestProgress) { bestProgress=e.distTraveled; best=e; }
    }
    return best;
  }

  fireBasicAttack(engine) {
    const a = this.def.attack;
    const tgt = this.attackTarget;
    if (!a || !tgt) return;
    let dmg = this.attackDamage;
    let isCrit = false;
    const critChance = this._skillVal('critChance', 0);
    if (critChance > 0 && Math.random() < critChance) {
      dmg *= 2 + this._skillVal('critMul', 0);
      isCrit = true;
    }
    const front = this._skillVal('frontBonus', 0); // 저격: 필드에서 가장 앞선 적
    if (front) {
      let lead = null;
      for (const e of engine.enemies) if (!e.dead && !e.reachedEnd && (!lead || e.distTraveled > lead.distTraveled)) lead = e;
      if (lead === tgt) dmg *= 1 + front;
    }
    const mark = this._skillVal('stunMark', 0); // 번개 표식
    if (mark && tgt.stunned > 0) dmg *= 1 + mark;
    // 스킬트리: lightning (가끔 번개소환)
    const lightningChance = this._skillVal('lightning', 0);
    if (lightningChance > 0 && Math.random() < lightningChance) {
      engine.particles.push(new AoeBurst(tgt.x, tgt.y, 80, '#fff176'));
      for (const e of engine.enemies) {
        if (e.dead||e.reachedEnd) continue;
        if (Math.hypot(e.x-tgt.x,e.y-tgt.y) < 80) {
          e.takeDamage(dmg * 0.6, 'special');
          e.applyStatus('stun', 0.3, 0);
        }
      }
    }
    // 튕김: 연쇄번개·방전·폭풍(감속된 적 +1)·각성 — 어떤 조합이어도 최대 3명
    const storm = this._skillVal('storm', 0) && tgt.slowed > 0 ? 1 : 0;
    const chainAtk = Math.min(3, Math.round(this._skillVal('chainAtk', 0)) + storm);
    let status = a.status ? {...a.status} : null;
    if (status && status.type === 'stun') status.duration += this._skillVal('stunPlus', 0); // 마비
    const atkSlow = this._skillVal('atkSlow', 0);
    if (atkSlow > 0) status = { type:'slow', duration:2.5, factor: 1 - Math.min(0.5, atkSlow) }; // 물대포
    const ember = this._skillVal('ember', 0); // 잉걸불: 2초 화상
    const onHit = ember ? (en => en.applyStatus('burn', 2, dmg * ember)) : null;
    const splash = this._gmaxTimer > 0 ? 80 : (this._burstTimer > 0 && this._skillVal('burstSplash', 0)) ? 60 : (this._awaken && this.evolved === 'flareon') ? 45 : 0; // 거다이맥스·부스터 각성
    const shoot = (target, d, st, ch, sp) => engine.projectiles.push(new Projectile(this.x, this.y, target, {
      engine, speed:440, damage:d, color:a.projColor, size:6,
      dmgType:a.dmgType||'special', emoji:a.projEmoji,
      status:st, chain: ch || 0, chainRange: 140, splash: sp || 0, onHit,
    }));
    shoot(tgt, dmg, status, chainAtk, splash);
    // 관통: 저격(항상)·질주(다재다능 중) — 바로 뒤 적 1명에게 60%
    const pierce = this._skillVal('pierce', 0) || (this._burstTimer > 0 ? this._skillVal('dashPierce', 0) : 0);
    if (pierce) {
      let back = null, bd = 110;
      for (const e of engine.enemies) {
        if (e === tgt || e.dead || e.reachedEnd || e.distTraveled > tgt.distTraveled) continue;
        const d = Math.hypot(e.x - tgt.x, e.y - tgt.y);
        if (d < bd) { bd = d; back = e; }
      }
      if (back) shoot(back, dmg * pierce, null, 0, 0);
    }
    if (isCrit) engine.spawnFloatingText(`크리!`, tgt.x, tgt.y-20, '#ff5c7a');
    if (this.rig) this.rig.triggerAttack();

    // 스킬트리: doubleShot
    const dblChance = this._skillVal('doubleShot', 0);
    if (dblChance > 0 && Math.random() < dblChance) shoot(tgt, dmg, a.status ? {...a.status} : null, 0, 0);
  }

  update(dt, engine) {
    this.def.passiveApply(engine, this);
    this._applyAura(engine);
    if (this._recastTimer > 0) { // 뇌격: 100만볼트 재발동
      this._recastTimer -= dt;
      if (this._recastTimer <= 0) this.def.skills[0].cast(this, engine, true);
    }

    for (let i = 0; i < this.cooldowns.length; i++) {
      if (this.cooldowns[i] > 0) this.cooldowns[i] -= dt;
      if (this.castFlash[i] > 0) this.castFlash[i] -= dt;
    }
    if (this._burstTimer > 0) {
      this._burstTimer -= dt; // v27-60: 이브이 '다재다능' 스킬 지속시간
      const steam = this._skillVal('steam', 0);
      if (this._burstTimer <= 0 && steam) { // 증기: 다재다능이 끝날 때 주변 폭발
        const d = this.attackDamage * steam;
        for (const e of engine.enemies) if (!e.dead && !e.reachedEnd && Math.hypot(e.x - this.x, e.y - this.y) <= 120) e.takeDamage(d, 'special');
        engine.particles.push(new AoeBurst(this.x, this.y, 120, '#e0e0e0'));
        engine.spawnFloatingText('증기 폭발!', this.x, this.y - 36, '#e0e0e0');
      }
    }
    if (this._eggTimer > 0) this._eggTimer -= dt;
    for (const t of engine.towers) if (t._rxTimer > 0) { t._rxTimer -= dt; if (t._rxTimer <= 0) t._rxStacks = 0; } // 연쇄 반응
    if (this._fireFields.length) { // 불씨: 0.5초마다 범위 안 적 화상
      const fd = this.attackDamage * 0.4;
      for (const f of this._fireFields) {
        f.t -= dt; f.tick -= dt;
        if (f.tick <= 0) {
          f.tick = 0.5;
          for (const e of engine.enemies) if (!e.dead && !e.reachedEnd && Math.hypot(e.x - f.x, e.y - f.y) <= 120) e.applyStatus('burn', 2, fd);
          if ((f.vis = (f.vis || 0) + 1) % 2) engine.particles.push(new AoeBurst(f.x, f.y, 120, '#ff7043'));
        }
      }
      this._fireFields = this._fireFields.filter(f => f.t > 0);
    }
    if (this._skillVal('voltStore', 0)) { // 충전 보관: 쿨이 끝나면 한 번 모아 두고 다음 충전 시작 (최대 2)
      if (this.cooldowns[0] <= 0 && this._voltCharges < 2) {
        this._voltCharges++;
        if (this._voltCharges < 2) { this.cooldowns[0] = this._skillCd(0); this._staticUsed = 0; }
      }
    } else if (this._voltCharges) this._voltCharges = 0;
    if (this._gmaxCd > 0) this._gmaxCd -= dt; // v3.7 거다이맥스
    if (this._gmaxTimer > 0) { this._gmaxTimer -= dt; if (this._gmaxTimer <= 0) { this._formImg = null; engine.spawnFloatingText('거다이맥스 해제', this.x, this.y - 40, '#ffe14a'); } }

    // 자동 공격
    if (this.def.attack && engine.enemies) {
      this.attackCooldown -= dt;
      this.attackTarget = this.findAttackTarget(engine.enemies);
      if (this.attackTarget && this.attackCooldown <= 0) {
        this.attackCooldown = 1 / this.attackFireRate;
        if (window.MOTION) { this._moType = HERO_MO_TYPE[this.evolved || this.id] || 'normal'; this.engine = engine; MOTION.onFire(this); } // v7 쏘는 움직임
        this.fireBasicAttack(engine);
      }
    }

    if (this.rig) this.rig.update(dt, false);
    if (window.MOTION && this.def.attack) MOTION.unitUpdate(this, dt, this.attackTarget, this.attackCooldown, this.attackFireRate); // v7
  }

  _stores(idx) { return idx === 0 && this.id === 'pikachu' && this._skillVal('voltStore', 0) > 0; }
  canCast(idx) { return this._stores(idx) ? this._voltCharges > 0 : this.cooldowns[idx] <= 0; }

  cast(idx, engine) {
    if (!this.canCast(idx)) return false;
    const skill = this.def.skills[idx];
    const _prevSrc = engine._dmgSrc; engine._dmgSrc = this; // v3.2: 스킬 데미지도 영웅 몫으로 집계
    skill.cast(this, engine);
    engine._dmgSrc = _prevSrc;
    if (this._stores(idx)) { // 모아 둔 것 하나 사용. 충전이 멈춰 있었으면 다시 시작
      this._voltCharges--;
      if (this.cooldowns[idx] <= 0) { this.cooldowns[idx] = this._skillCd(idx); this._staticUsed = 0; }
    } else {
      this.cooldowns[idx] = this._skillCd(idx);
      if (idx === 0) this._staticUsed = 0;
    }
    this.castFlash[idx] = 0.3;
    return true;
  }

  draw(ctx) {
    const skin = this.skin;

    // 사거리 점선
    if (this.def.attack) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.attackRange, 0, Math.PI * 2);
      ctx.strokeStyle = skin.color + '28';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 7]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    const auraColor = this._evoColor || skin.color;
    const spriteKey = this.evolved || this.id;
    const spritePath = window.HeroSpriteImages && window.HeroSpriteImages[spriteKey];
    let spriteImg = spritePath ? window.loadSpriteImage(spritePath) : null;
    if (this._formImg && this._formImg.complete && this._formImg.naturalWidth > 0) spriteImg = this._formImg; // v3.2 변신

    if (spriteImg && spriteImg.complete && spriteImg.naturalWidth > 0) {
      ctx.save();
      // 오라 (진화했으면 진화 타입 색, 아니면 스킨 색)
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.evolved ? 36 : 30, 0, Math.PI * 2);
      const grad = ctx.createRadialGradient(this.x,this.y,5,this.x,this.y,this.evolved?36:30);
      grad.addColorStop(0, auraColor + (this.evolved ? '60' : '40'));
      grad.addColorStop(1, auraColor + '00');
      ctx.fillStyle = grad;
      ctx.fill();
      if (this.evolved) {
        ctx.strokeStyle = auraColor + '80'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(this.x, this.y, 30 + Math.sin(Date.now()*0.004)*3, 0, Math.PI*2); ctx.stroke();
      }
      ctx.restore();

      const _base = this._gmaxTimer > 0 ? 66 : this._formImg ? 54 : (window.TOWER_BODYFIT === false ? 46 : 40);
      // v8: 타워와 같은 규칙(폰에서 최소 크기 보정)으로 크기를 정하고 영웅은 1.1배 → 예전엔 멀리 보면 타워만 커지고 영웅 피카츄는 작게 남았음
      const drawSize = window.TOWER_BODYFIT === false ? _base : _base * (window.JUICE && window.app && app.engine && app.engine.camera ? JUICE.unitScale(_base, app.engine.camera.zoom) : 1) * 1.1;
      if (this._transformed) { // v3.2: 변신·각성 반짝임
        const tt = Date.now() * 0.003;
        ctx.save(); ctx.globalAlpha = 0.35 + Math.sin(tt * 2) * 0.15; ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(this.x, this.y, 33, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; ctx.fillStyle = '#fff6c8';
        for (let k = 0; k < 6; k++) { const a = tt + k * 1.047, r = 30 + Math.sin(tt * 3 + k) * 6; const s = 1.5 + (Math.sin(tt * 5 + k) + 1);
          ctx.beginPath(); ctx.arc(this.x + Math.cos(a) * r, this.y + Math.sin(a) * r, s, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
      // v27-51: 정지된 느낌이 없게 살짝 위아래로 부드럽게 움직이는 아이들 모션 추가 (요청2)
      const bob = Math.sin(Date.now()*0.0022 + (this._bobPhase||0)) * 2.5;
      const _b = window.SpriteBoundsCache?.[window.HeroSpriteImages?.[spriteKey]];
      ctx.save();
      if (this._transformed?.shine && spriteImg.naturalWidth) { // 이브이 계열 금빛 각성 - 한 번만 구워서 재사용 (발열 최적화)
        if (!this._shineCache || this._shineCache.src !== spriteImg.src) {
          const c = document.createElement('canvas'); c.width = spriteImg.naturalWidth; c.height = spriteImg.naturalHeight;
          const g = c.getContext('2d'); g.filter = 'sepia(0.55) saturate(1.8) brightness(1.12)'; g.drawImage(spriteImg, 0, 0);
          this._shineCache = { src: spriteImg.src, c };
        }
        spriteImg = this._shineCache.c;
      }
      // v3.13 세워 그리기: 기울어진 판에서 눌린 만큼 세로로 늘리고 발끝(아래)을 기준으로 + 발밑 그림자
      const SK = window.STAND_K || 1, dh = drawSize * SK, top = this.y + drawSize / 2 - dh + bob;
      ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.beginPath(); ctx.ellipse(this.x, this.y + drawSize * 0.44, drawSize * 0.32, drawSize * 0.1, 0, 0, Math.PI * 2); ctx.fill();
      const _lit = window.litSprite ? litSprite(spriteImg) : spriteImg; // 3D: 햇빛 방향 입체감
      this._moH = dh;
      if (this._evoFx && this._drawEvoFx(ctx, spriteImg, _b, spriteKey, drawSize, dh, top)) { /* 12-25 진화 연출 중 */ }
      else if (window.MOTION && MOTION.drawUnit(ctx, this, spriteImg, spriteImg === this._shineCache?.c ? null : _b, drawSize, dh, this.y + drawSize / 2, bob, HERO_MO_TYPE[this.evolved || this.id] || 'normal')) { /* v7 움직임 */ }
      else if (_b) ctx.drawImage(_lit, _b.x, _b.y, _b.w, _b.h, this.x - drawSize/2, top, drawSize, dh);
      else ctx.drawImage(_lit, this.x - drawSize/2, top, drawSize, dh);
      ctx.restore();

      if (skin.badge) {
        ctx.save();
        ctx.font = '13px serif';
        ctx.textAlign = 'center';
        ctx.fillText(skin.badge, this.x+17, this.y-17);
        ctx.restore();
      }

      ctx.save();
      ctx.font = 'bold 10px Maple,Pretendard,-apple-system,sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur=0; /* v3.6 발열: 번짐 제거 */
      ctx.fillStyle = this.skillPoints > 0 ? '#ffc24b' : '#fff';
      ctx.fillText(`Lv${this.level}${this.skillPoints>0?' ✦':''}`, this.x, this.y+34);
      ctx.restore();
      return;
    }

    if (this.rig) {
      ctx.save();
      // 오라
      ctx.beginPath();
      ctx.arc(this.x, this.y, 32, 0, Math.PI * 2);
      const grad = ctx.createRadialGradient(this.x,this.y,5,this.x,this.y,32);
      grad.addColorStop(0, skin.color + '45');
      grad.addColorStop(1, skin.color + '00');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      const needsTint = this.skinId !== 'default';
      if (needsTint) {
        ctx.save();
        ctx.filter = `hue-rotate(${this._skinHueShift()}deg) saturate(1.3)`;
      }
      this.rig.draw(ctx, this.x, this.y, 24, skin.color);
      if (needsTint) ctx.restore();

      if (skin.badge) {
        ctx.save();
        ctx.font = '13px serif';
        ctx.textAlign = 'center';
        ctx.fillText(skin.badge, this.x+17, this.y-17);
        ctx.restore();
      }

      // 레벨 + 스킬포인트
      ctx.save();
      ctx.font = 'bold 10px Maple,Pretendard,-apple-system,sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur=0; /* v3.6 발열: 번짐 제거 */
      ctx.fillStyle = this.skillPoints > 0 ? '#ffc24b' : '#fff';
      ctx.fillText(`Lv${this.level}${this.skillPoints>0?' ✦':''}`, this.x, this.y+34);
      ctx.restore();
    } else {
      // 폴백
      ctx.save();
      ctx.beginPath();
      ctx.arc(this.x, this.y, 24, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fill();
      ctx.strokeStyle = skin.color; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.font = '28px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(skin.emoji, this.x, this.y);
      ctx.font = 'bold 10px Maple,Pretendard,-apple-system,sans-serif';
      ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur=0; /* v3.6 발열: 번짐 제거 */
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(`Lv${this.level}`, this.x, this.y+34);
      ctx.restore();
    }
  }
}

const HeroProgress = {
  unlockedSkins:{ pikachu:['default'], eevee:['default'], togepi:['default'] }, // v27-50 버그수정: 여기 'mew'가 남아있고 정작 실제 3번째 영웅인 'eevee'가 없어서, 이브이 스킨 해금시 오류가 날 수 있었음
  unlockSkin(heroId, skinId) {
    if (!this.unlockedSkins[heroId].includes(skinId)) this.unlockedSkins[heroId].push(skinId);
  },
  isUnlocked(heroId, skinId) { return this.unlockedSkins[heroId].includes(skinId); },
};

// ===== 영웅 이미지 (기본형 포함 전부 실제 이미지 사용) =====
window.HeroSpriteImages = {
  pikachu:'assets/heroes/pikachu.png', // v27-51: 기본형도 실제 이미지로 업그레이드
  togepi:'assets/heroes/togepi.png',
  raichu:'assets/heroes/raichu.png',
  togetic:'assets/heroes/togetic.png',
  eevee:'assets/heroes/eevee.png',
  vaporeon:'assets/heroes/vaporeon.png',
  jolteon:'assets/heroes/jolteon.png',
  flareon:'assets/heroes/flareon.png',
};

window.HeroDefs = HeroDefs;
window.SkinDefs = SkinDefs;
window.SkillTrees = SkillTrees;
window.Hero = Hero;
window.HeroProgress = HeroProgress;
