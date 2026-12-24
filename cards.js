// ===== CARDS.JS - v3.5 강화 카드 (10웨이브마다 3장 중 1장) =====
// 참고: 뱀파이어 서바이버즈(중복=레벨업) · 하데스(계열 가중치·듀오) · 슬레이 더 스파이어(리롤·보스 후 희귀 보장) · 발라트로(특이한 효과)
// 원칙: 등급별 체감 세기 통일 · 지금 쓸모없는 카드는 안 나옴 · 위험 카드 없음
//       카드 1장마다 몬스터 '적응'(체력 +4%)으로 너무 쉬워지는 것 방지
const CARD_TIERS = {
  common:   { name:'노말', color:'#a7adba', w:55 },
  rare:     { name:'레어', color:'#5b9dff', w:28 },
  epic:     { name:'에픽', color:'#b18cff', w:13 },
  legend:   { name:'레전드', color:'#ffc24b', w:3.5 },
  myth:     { name:'신화', color:'#ff5c7a', w:0.5 },
  combo:    { name:'조합', color:'#34d399', w:0 },
};
const TIER_ORDER = ['common','rare','epic','legend','myth'];
const LV_SCALE = [0, 1, 1.8, 2.5, 3.1, 3.6];           // 중복 레벨 → 효과 배율 (갈수록 덜 오름)
const TYPE_KR = { fire:'불꽃', water:'물', grass:'풀', electric:'전기', psychic:'에스퍼', normal:'노말' };
const ADAPT_PER_CARD = 0.04;

const hasType = (e, ty) => e.towers.some(t => t.def && t.def.type === ty);
const hasMega = e => e.towers.some(t => t.def && t.def.mega) || (window.app?._inventory || []).some(d => d.mega);
const hasMegaBase = e => e.towers.some(t => t.def && window.MEGA_OF?.[t.def.id]) || (window.app?._inventory || []).some(d => window.MEGA_OF?.[d.id]);
const hasHero = e => (e.heroes || []).length > 0;

const CARD_DEFS = [];
const POWER_PCT = [0, 25, 45, 45]; // '○○의 힘' 레벨별 공격력
const STATUS_KEYS = ['burning','poisoned','slowed','stunned'];
// 레벨·조건에 따라 이름이 바뀌는 카드 (힘 → 극의, 보스 사냥꾼 → 달인)
const cardName = (c, lv, e) => (c.evoName && lv >= 3) ? c.evoName : (c.id === 'boss_dmg' && e && (e._bossHunt || 0) >= 5) ? '달인' : c.name;
// ---- 타입별 카드 (6타입 × 4장) ----
// v6: 수치 카드는 '힘'(노말)·'극의'(레전드)만 남기고, 사거리·강타·연사 18장을 타입별 규칙 카드 2장씩(12장)으로 교체.
// 규칙 카드도 같은 등급의 수치 카드만큼 세게(타입 공격력 보너스를 함께 줌) → 판마다 빌드가 갈리되 전력은 비슷.
const RULE_CARDS = {
  fire:     [ { k:'spread',  tier:'rare', name:'들불',     desc:lv => `화상 걸린 적이 쓰러지면 가장 가까운 적에게 불이 옮겨붙음 (연쇄 최대 ${Math.min(3, lv)}번) · 불꽃 공격력 +${Math.round(15 * LV_SCALE[lv])}%` },
              { k:'heat',    tier:'epic', name:'열기',     desc:lv => `화상 폭발 범위 +${Math.round(14 * lv / 42 * 100)}% · 불꽃 공격력 +${Math.round(20 * LV_SCALE[lv])}%` } ],
  water:    [ { k:'puddle',  tier:'rare', name:'젖은 땅',  desc:lv => `물 공격이 맞은 자리에 2초 웅덩이: 위의 적 10% 감속, 전기 피해 ×${(1.4 + 0.15 * lv).toFixed(2)}` },
              { k:'tide',    tier:'epic', name:'해일',     desc:lv => `물 타워 10번째 공격마다 적을 길 뒤로 조금 밀어냄 (레벨이 오를수록 더 멀리, 보스 제외) · 물 공격력 +${Math.round(15 * LV_SCALE[lv])}%` } ],
  electric: [ { k:'chain',   tier:'rare', name:'연쇄 번개', desc:lv => `전기 타워 3번째 공격마다 옆 적 2마리에 ${Math.round(40 + 10 * lv)}% 피해가 튐` },
              { k:'surge',   tier:'epic', name:'과충전',   desc:lv => `웨이브 시작 후 ${4 + lv}초 동안 전기 공격 속도 ×2 · 전기 공격력 +${Math.round(15 * LV_SCALE[lv])}%` } ],
  grass:    [ { k:'sun',     tier:'rare', name:'광합성',   desc:lv => `공격을 쉰 시간만큼 다음 한 방이 강해짐 (최대 ×${(2 + 0.5 * lv).toFixed(1)})` },
              { k:'vine',    tier:'epic', name:'덩굴',     desc:lv => `풀 공격이 적을 ${(1 + 0.25 * lv).toFixed(2)}초 묶음 (타워당 6초에 1번, 보스는 0.5초) · 풀 공격력 +${Math.round(15 * LV_SCALE[lv])}%` } ],
  psychic:  [ { k:'foresee', tier:'epic', name:'예지',     desc:lv => `웨이브마다 처음 나오는 적 ${3 + 2 * lv}마리에 표식: 모든 타워 피해 ×1.5` },
              { k:'tk',      tier:'rare', name:'염동',     desc:lv => `에스퍼 타워가 가장 빠른 적을 먼저 노리고 그 적에게 피해 +${Math.round(30 + 10 * lv)}%` } ],
  normal:   [ { k:'anchor',  tier:'rare', name:'터줏대감', desc:lv => `3웨이브 이상 자리를 안 옮긴 노말 타워 사거리 +${Math.round(20 * LV_SCALE[lv])}% · 공격력 +${Math.round(15 * LV_SCALE[lv])}%` },
              { k:'coop',    tier:'epic', name:'협동',     desc:lv => `노말 타워 사거리 안의 다른 타입 1종마다 노말 공격력 +${Math.round(8 * LV_SCALE[lv])}%` } ],
};
for (const ty of Object.keys(TYPE_KR)) {
  const K = TYPE_KR[ty], cond = e => hasType(e, ty);
  CARD_DEFS.push(
    // v6 개편: '힘'(노말)과 '극의'(레전드)를 한 장으로 — 3레벨에 극의로 진화
    { id:`dmg_${ty}`,   tier:'common', tags:[ty], icon:ty, name:`${K}의 힘`, max:3, evoName:`${K}의 극의`,
      desc:lv => lv >= 3 ? `극의로 진화: ${K} 타워 공격력 +45% 에 ×1.3, 공격 속도 +10%` : `${K} 타워 공격력 +${POWER_PCT[lv]}%${lv === 2 ? ' (다음 레벨에 극의로 진화)' : ''}`, cond },
    ...RULE_CARDS[ty].map(r => ({ id:`r_${r.k}`, tier:r.tier, tags:[ty], icon:ty, name:r.name, desc:r.desc, cond })),
  );
}
// ---- 공용 카드 ----
CARD_DEFS.push(
  { id:'all_dmg',   tier:'common', tags:['all'],    icon:'upgrade', name:'총력전',       max:3, desc:lv => `모든 타워 공격력 +${Math.round(10 * LV_SCALE[lv])}%, 필드에 타입이 4종 이상이면 +${Math.round(20 * LV_SCALE[lv])}%` },
  { id:'thrift',    tier:'rare',   tags:['gold'],   icon:'coin',    name:'살림꾼',       max:2, desc:lv => `이자 상한 +${15 * lv} · 웨이브 클리어 보너스 +${30 * lv}%` },
  { id:'hero_dmg',  tier:'common', tags:['hero'],   icon:'medal',   name:'트레이너의 응원', desc:lv => `영웅 공격력 +${Math.round(30 * LV_SCALE[lv])}%`, cond:hasHero },
  { id:'status',    tier:'common', tags:['status'], icon:'flask',   name:'지독한 상태이상', max:3, desc:lv => `화상·독·감속·스턴 지속 +${Math.round(50 * LV_SCALE[lv])}% · 상태이상이 2개 이상 걸린 적에게 피해 +20%` },
  { id:'feed2',     tier:'rare',   tags:['mega'],   icon:'build',   name:'포식',         desc:lv => `먹이기 할 때 ${Math.min(60, 20 * lv)}% 확률로 ★ 2단계`, cond:hasMegaBase },
  { id:'boss_dmg',  tier:'rare',   tags:['boss'],   icon:'monster', name:'보스 사냥꾼',   max:1, desc:() => `보스·엘리트에게 +40%. 이 카드를 든 뒤 보스를 5마리 잡으면 '달인'으로 진화해 +80%` },
  { id:'underdog',  tier:'epic',   tags:['all'],    icon:'capsule', name:'약자의 반란',   desc:lv => `노말·레어 타워 공격력 ×${(1 + 1.5 * LV_SCALE[lv]).toFixed(1)}`,
    cond:e => e.towers.some(t => t.def && (t.def.grade === 'normal' || t.def.grade === 'rare')) },
  { id:'resonance', tier:'epic',   tags:['mega'],   icon:'psychic', name:'메가 공명',     desc:lv => `메가 1마리당 같은 타입 타워 +${Math.round(15 * LV_SCALE[lv])}%`, cond:hasMega },
  { id:'hero_cd',   tier:'epic',   tags:['hero'],   icon:'timer',   name:'숙련된 지휘',   desc:lv => `영웅 스킬 쿨타임 -${Math.round(Math.min(0.6, 0.2 * LV_SCALE[lv]) * 100)}%`, cond:hasHero },
  { id:'all_spd',   tier:'epic',   tags:['all'],    icon:'wave',    name:'전군 돌격',     desc:lv => `모든 타워 공격 속도 +${Math.round(15 * LV_SCALE[lv])}%` },
  { id:'stone',     tier:'legend', tags:['mega'],   icon:'normal',  name:'각성의 돌',     desc:lv => `메가스톤 확률 +${20 * lv}%p`, cond:hasMegaBase, max:2 },
  { id:'clone',     tier:'legend', tags:['all'],    icon:'disc',    name:'분신술',       desc:() => `가장 강한 타워의 분신(공격력 50%)이 빈 자리에 생김`, max:3,
    cond:e => e.towerSlots.some(s => !s.occupied) && e.towers.length > 0 },
  { id:'timestop',  tier:'legend', tags:['boss'],   icon:'timer',   name:'시간 정지',     desc:lv => `보스가 나오면 ${3 + 2 * lv}초 동안 모든 적 정지`, max:3 },
  { id:'master',    tier:'myth',   tags:['all'],    icon:'normal',  name:'포켓몬 마스터', desc:() => `필드에 6타입이 모두 있으면 전체 공격력 ×1.8`, max:1 },
  { id:'infinite',  tier:'myth',   tags:['hero'],   icon:'electric',name:'무한 동력',     desc:() => `영웅 스킬 쿨타임 ½ · 영웅 공격력 ×1.5`, max:1, cond:hasHero },
  { id:'doppel',    tier:'myth',   tags:['all'],    icon:'psychic', name:'도플갱어',     desc:() => `다음 카드 선택 때 3장 모두 획득`, max:1 },
  // ---- v6 개편 새 카드: 도박(큰 효과 + 분명한 대가) · 진화 · 스킬트리 ----
  { id:'glass',     tier:'epic',   tags:['all'],    kind:'gamble', icon:'target', name:'유리 대포',  max:1, desc:() => `모든 타워 공격력 +35%. 대신 필드 몬스터 한도 200 → 150` },
  { id:'debt',      tier:'rare',   tags:['gold'],   kind:'gamble', icon:'coin',   name:'외상',      max:1, desc:() => `지금 웨이브 수입(클리어 보너스+이자)의 3배를 바로 받음. 대신 다음 4웨이브 수입 -60%` },
  { id:'blood',     tier:'epic',   tags:['hero'],   kind:'gamble', icon:'heart',  name:'피의 계약',  max:1, desc:() => `영웅 공격력 ×2. 대신 영웅 스킬 쿨타임 +50%`, cond:hasHero },
  { id:'allin',     tier:'rare',   tags:['all'],    kind:'gamble', icon:'dice',   name:'올인',      max:1, desc:() => `이번 카드는 효과 없음. 대신 다음 카드 2번은 3장 모두 에픽 이상` },
  { id:'streak',    tier:'rare',   tags:['all'],    icon:'trophy', name:'연승',      max:1, desc:() => `웨이브를 시간 안에 다 잡을 때마다 모든 타워 공격력 +3% (최대 +15%). 시간을 넘기면 쌓인 것 절반` },
  { id:'sp2',       tier:'epic',   tags:['hero'],   icon:'upgrade', name:'각성 촉진', max:1, desc:() => `영웅 스킬 포인트 +2`, cond:hasHero },
  { id:'twoway',    tier:'legend', tags:['hero'],   icon:'compass', name:'두 갈래 길', max:1, desc:() => `스킬트리 갈림길 하나에서 안 고른 쪽도 찍을 수 있음`, cond:hasHero },
  // ---- 대전 전용 ----
  { id:'vs_wind',   tier:'rare',   tags:['vs'], icon:'wave',   name:'역풍',  max:1, desc:() => `상대에게 보내는 몬스터 +20%`, cond:() => !!(window.Versus && Versus.active) },
  { id:'vs_wall',   tier:'rare',   tags:['vs'], icon:'build',  name:'방벽',  max:2, desc:lv => `상대가 보낸 몬스터 체력 -${lv >= 2 ? 35 : 20}%`, cond:() => !!(window.Versus && Versus.active) },
  { id:'vs_mirror', tier:'epic',   tags:['vs'], icon:'prism',  name:'반사',  max:1, desc:() => `다음에 받는 견제의 절반을 상대에게 되돌림 (되돌린 몬스터는 다시 못 되돌림). 한 번 쓰면 사라짐`, cond:() => !!(window.Versus && Versus.active) },
  // ---- 조합 카드: 두 계열 카드를 가지고 있으면 섞여 나옴 ----
  { id:'steamx',    tier:'combo', tags:['fire','water'],    icon:'water',    name:'증기 폭발',   desc:() => `화상 걸린 적을 물 타워가 맞히면 화상을 터뜨려 가까운 적들에게 폭발 (그 공격의 50%)`, max:1, need:['fire','water'] },
  { id:'swamp',     tier:'combo', tags:['water','grass'],   icon:'grass',    name:'늪',         desc:() => `감속된 적은 덩굴에 1.5배 오래 묶임 (최대 3초)`, max:1, need:['water','grass'] },
  { id:'plasma',    tier:'combo', tags:['fire','electric'], icon:'electric', name:'플라즈마',    desc:() => `전기가 화상 걸린 적을 맞히면 화상이 다시 처음부터 + 잠깐 감전`, max:1, need:['fire','electric'] },
  { id:'focus',     tier:'combo', tags:['psychic','normal'],icon:'psychic',  name:'집중',        desc:() => `노말 타워 사거리 안에 있는 에스퍼 타워 공격력 +30%`, max:1, need:['psychic','normal'] },
  { id:'wildfire',  tier:'combo', tags:['fire','grass'],    icon:'fire',     name:'산불',        desc:() => `불꽃·풀 타워 +25% · 화상/독 걸린 적은 모든 공격에 +30% 피해`, max:1, need:['fire','grass'] },
  { id:'shockwater',tier:'combo', tags:['electric','water'],icon:'electric', name:'감전수',      desc:() => `전기·물 타워 +25% · 감속된 적에게 전기 피해 +50%`, max:1, need:['electric','water'] },
  { id:'psybreak',  tier:'combo', tags:['psychic','boss'],  icon:'psychic',  name:'사이코 브레이크', desc:() => `보스가 잃은 체력 비율만큼 에스퍼 피해 증가 (최대 2배)`, max:1, need:['psychic','boss'] },
  { id:'bond',      tier:'combo', tags:['mega','hero'],     icon:'medal',    name:'유대',        desc:() => `영웅 근처 메가 공격력 +40% · 영웅 공격력 +30%`, max:1, need:['mega','hero'] },
  { id:'jackpot',   tier:'combo', tags:['gold'],            icon:'dice',     name:'잭팟',        desc:() => `도박 뽑기 비용 -30% · 이자 상한 +20`, max:1, need:['gold','gold'] },
);

// ---------- 효과 집계 ----------
function cardMods(e) {
  const c = e._cards || {}, lv = id => c[id] || 0, S = id => LV_SCALE[lv(id)] || 0;
  const m = { typeDmg:{}, typeRng:{}, typeSpd:{}, typeUlt:{}, strike:{} };
  for (const ty of Object.keys(TYPE_KR)) {
    m.typeRng[ty] = 1;
    const pl = lv(`dmg_${ty}`);
    m.typeDmg[ty] = 1 + POWER_PCT[Math.min(3, pl)] / 100;
    m.typeUlt[ty] = pl >= 3 ? 1.3 : 1; // 극의
    m.typeSpd[ty] = pl >= 3 ? 1.1 : 1;
    m.strike[ty] = 0;
  }
  // v6 규칙 카드 (레벨 = 0이면 꺼짐)
  const R = m.rule = {};
  for (const ty of Object.keys(RULE_CARDS)) for (const r of RULE_CARDS[ty]) R[r.k] = lv(`r_${r.k}`);
  m.typeDmg.fire += 0.15 * S('r_spread') + 0.2 * S('r_heat');
  m.typeDmg.water += 0.15 * S('r_tide');
  m.typeDmg.electric += 0.15 * S('r_surge');
  m.typeDmg.grass += 0.15 * S('r_vine');
  m.heatR = R.heat ? 14 * R.heat : 0;
  if (lv('wildfire')) { m.typeDmg.fire += 0.25; m.typeDmg.grass += 0.25; }
  if (lv('shockwater')) { m.typeDmg.electric += 0.25; m.typeDmg.water += 0.25; }
  m.allDmg = 1 + 0.1 * S('all_dmg') + (lv('glass') ? 0.35 : 0);
  m.allDmg4 = 0.1 * S('all_dmg'); // 총력전: 4타입 이상이면 이만큼 더
  m.streak = lv('streak') ? Math.min(5, e._streak || 0) * 0.03 : 0;
  m.allSpd = 1 + 0.15 * S('all_spd');
  m.underdog = 1 + 1.5 * S('underdog');
  m.resonance = 0.15 * S('resonance');
  m.heroDmg = (1 + 0.3 * S('hero_dmg')) * (lv('infinite') ? 1.5 : 1) * (lv('bond') ? 1.3 : 1) * (lv('blood') ? 2 : 1);
  m.heroCd = (1 - Math.min(0.6, 0.2 * S('hero_cd'))) * (lv('infinite') ? 0.5 : 1) * (lv('blood') ? 1.5 : 1); // 바닥 40%는 Hero._skillCd에서
  m.statusDur = 1 + 0.5 * S('status');
  m.multiStatus = lv('status') ? 1.2 : 1;
  m.interestCap = 15 * lv('thrift') + (lv('jackpot') ? 20 : 0);
  m.waveGold = 1 + 0.3 * lv('thrift');
  m.feed2 = Math.min(0.6, 0.2 * lv('feed2'));
  m.ballExtra = 0;
  m.bossDmg = lv('boss_dmg') ? ((e._bossHunt || 0) >= 5 ? 1.8 : 1.4) : 1; // 달인
  m.steamx = !!lv('steamx'); m.swamp = !!lv('swamp'); m.plasma = !!lv('plasma'); m.focus = !!lv('focus');
  m.stoneAdd = 0.2 * lv('stone');
  m.timestop = lv('timestop') ? 3 + 2 * lv('timestop') : 0;
  m.master = !!lv('master'); m.wildfire = !!lv('wildfire'); m.shockwater = !!lv('shockwater');
  m.psybreak = !!lv('psybreak'); m.bond = !!lv('bond'); m.jackpot = !!lv('jackpot');
  return m;
}

// 타워별 상시 배율 (applyTowerSynergies에서 매번 다시 계산)
function applyCardsToTowers(e, towers) {
  const m = e._cardMods; if (!m) return;
  const megaByType = {};
  for (const t of towers) if (t.def?.mega) megaByType[t.def.type] = (megaByType[t.def.type] || 0) + 1;
  const kinds = new Set(towers.map(t => t.def?.type)).size, sixTypes = kinds >= 6;
  const allMul = m.allDmg + (kinds >= 4 ? m.allDmg4 : 0) + (m.streak || 0);
  const normals = m.focus ? towers.filter(t => t.def?.type === 'normal') : [];
  const hero = e.heroes && e.heroes[0];
  for (const t of towers) {
    const d = t.def; if (!d) continue;
    let dmg = m.typeDmg[d.type] * m.typeUlt[d.type] * allMul;
    if (m.focus && d.type === 'psychic' && normals.some(n => (n.x - t.x) ** 2 + (n.y - t.y) ** 2 <= (n.range || n.def.range || 0) ** 2)) dmg *= 1.3; // 집중
    if (d.grade === 'normal' || d.grade === 'rare') dmg *= m.underdog;
    if (megaByType[d.type]) dmg *= 1 + m.resonance * megaByType[d.type];
    if (m.master && sixTypes) dmg *= 1.8;
    if (m.bond && d.mega && hero && Math.hypot(hero.x - t.x, hero.y - t.y) < 200) dmg *= 1.4;
    t._cardDmg = dmg;
    t._cardRng = m.typeRng[d.type];
    t._cardSpd = m.typeSpd[d.type] * m.allSpd;
    t._cardStrike = m.strike[d.type];
    // v6 지형 칸: 맞는 타입이면 사거리·공격력 보너스
    const tk = e.terrainAt ? e.terrainAt(t.x, t.y) : null;
    t._onTerrain = (tk && window.TERRAIN && TERRAIN[tk].type === d.type) ? tk : null;
    if (t._onTerrain) { t._cardRng *= TERRAIN_RANGE; t._cardDmg *= TERRAIN_DMG; }
    // v6 터줏대감·협동 (노말)
    if (t._homeX !== t.x || t._homeY !== t.y) { t._homeX = t.x; t._homeY = t.y; t._homeWave = e.currentWave || 0; }
    if (d.type === 'normal' && m.rule) {
      const S = LV_SCALE[m.rule.anchor] || 0;
      if (S && (e.currentWave || 0) - (t._homeWave || 0) >= 3) { t._cardRng *= 1 + 0.2 * S; t._cardDmg *= 1 + 0.15 * S; }
      const C = LV_SCALE[m.rule.coop] || 0;
      if (C) {
        const r2 = (d.range || 0) ** 2, kinds = new Set();
        for (const o of towers) if (o !== t && o.def && o.def.type !== 'normal' && (o.x - t.x) ** 2 + (o.y - t.y) ** 2 <= r2) kinds.add(o.def.type);
        t._cardDmg *= 1 + 0.08 * C * kinds.size;
      }
    }
  }
}

// 맞는 순간의 상황별 배율 (적 takeDamage에서 호출)
function cardHitMul(e, en, src) {
  const m = e._cardMods; if (!m || !src || !src._gachaId) return 1;
  let mul = 1;
  if (en.isBoss || en._elite) mul *= m.bossDmg;
  if (m.wildfire && (en.burning > 0 || en.poisoned > 0)) mul *= 1.3;
  if (m.shockwater && src.def?.type === 'electric' && en.slowed > 0) mul *= 1.5;
  if (m.psybreak && en.isBoss && src.def?.type === 'psychic') mul *= 1 + Math.min(1, 1 - en.hp / en.maxHp);
  if (e._dmgStrike) mul *= e._dmgStrike;
  if (m.multiStatus > 1 && STATUS_KEYS.filter(k => en[k] > 0).length >= 2) mul *= m.multiStatus; // 지독한 상태이상
  const sty = src.def && src.def.type;
  if (m.plasma && sty === 'electric' && en.burning > 0) { en.burning = Math.max(en.burning, 3); en.applyStatus('stun', 0.3, 0); } // 플라즈마
  if (m.steamx && sty === 'water' && en.burning > 0 && !e._steamBusy) { // 증기 폭발: 화상을 터뜨림
    en.burning = 0; e._steamBusy = true;
    const d = (src.damage || 0) * 0.5;
    for (const o of e.enemies) if (o !== en && !o.dead && !o.reachedEnd && (o.x - en.x) ** 2 + (o.y - en.y) ** 2 <= 60 * 60) o.takeDamage(d, 'special');
    if (window.AoeBurst) e.particles.push(new AoeBurst(en.x, en.y, 60, '#e0e0e0'));
    e._steamBusy = false;
  }
  // v6 규칙 카드: 맞는 순간
  const R = m.rule;
  if (R) {
    const ty = src.def && src.def.type;
    if (en._foreseen) mul *= 1.5;
    if (R.tk && ty === 'psychic' && src._tkTarget === en) mul *= 1.3 + 0.1 * R.tk;
    if (R.puddle && ty === 'electric' && RULES.inPuddle(e, en)) mul *= 1.4 + 0.15 * R.puddle;
    if (R.puddle && ty === 'water') RULES.addPuddle(e, en, src);
    if (R.vine && ty === 'grass' && !(src._vineCd > 0)) {
      src._vineCd = 6;
      const vd = en.isBoss ? 0.5 : 1 + 0.25 * R.vine;
      if (m.swamp && en.slowed > 0 && !en.isBoss) en.stunned = Math.max(en.stunned || 0, Math.min(3, vd * 1.5)); // 늪
      else en.applyStatus('stun', vd, 0);
    }
  }
  return mul;
}

// ===== v6 규칙 카드 동작 (gacha.js 타워 update · engine.js 웨이브/사망/틱에서 호출) =====
const RULES = {
  R(e) { return e && e._cardMods && e._cardMods.rule; },
  // 쏘기 직전: 광합성 충전 배율
  preFire(t, e) {
    const R = this.R(e); if (!R || !R.sun || t.def.type !== 'grass') return 1;
    const cap = 2 + 0.5 * R.sun, mul = Math.min(cap, 1 + (t._idle || 0) / 1.5);
    t._idle = 0; return mul;
  },
  // 쏜 뒤: 해일·연쇄 번개
  afterFire(t, e) {
    const R = this.R(e); if (!R || !t.target) return;
    const ty = t.def.type, tg = t.target;
    if (R.tide && ty === 'water' && t._shots % 10 === 0 && !tg.isBoss && !tg.dead) {
      tg.distTraveled = Math.max(0, tg.distTraveled - (20 + 10 * R.tide));
    }
    if (R.chain && ty === 'electric' && t._shots % 3 === 0) {
      const near = [];
      for (const o of e.enemies) { if (o === tg || o.dead || o.reachedEnd) continue; const d2 = (o.x - tg.x) ** 2 + (o.y - tg.y) ** 2; if (d2 <= 90 * 90) near.push([d2, o]); }
      near.sort((a, b) => a[0] - b[0]);
      const dmg = t.damage * (0.4 + 0.1 * R.chain);
      e._dmgSrc = t;
      for (const [, o] of near.slice(0, 2)) { o.takeDamage(dmg, 'special'); if (window.ChainBolt) e.particles.push(new ChainBolt(tg.x, tg.y, o.x, o.y)); }
      e._dmgSrc = null;
    }
  },
  // 염동: 에스퍼 타워는 사거리 안 가장 빠른 적
  pickTarget(t, enemies) {
    const R = this.R(t.engine); if (!R || !R.tk || t.def.type !== 'psychic') return undefined;
    const r2 = t.range * t.range; let best = null, bs = -1;
    for (const o of enemies) { if (o.dead || o.reachedEnd || o._hidden > 0) continue; if ((o.x - t.x) ** 2 + (o.y - t.y) ** 2 > r2) continue; if (o.speed > bs) { bs = o.speed; best = o; } }
    t._tkTarget = best; return best;
  },
  fireRateMul(t) { const e = t.engine, R = this.R(e); return (R && R.surge && t.def.type === 'electric' && (e._surgeT || 0) > 0) ? 2 : 1; },
  onWaveStart(e) {
    const R = this.R(e); e._surgeT = R && R.surge ? 4 + R.surge : 0;
    e._foreseeLeft = R && R.foresee ? 3 + 2 * R.foresee : 0;
    if (R && R.anchor && window.applyTowerSynergies) window.applyTowerSynergies(e.towers); // 터줏대감 웨이브 경과 갱신
  },
  onSpawn(e, en) { if ((e._foreseeLeft || 0) > 0 && !en.isBoss) { e._foreseeLeft--; en._foreseen = true; } },
  // 들불: 화상 중 쓰러지면 옮겨붙음
  onDie(e, en) {
    const R = this.R(e); if (!R || !R.spread || !(en.burning > 0)) return;
    const depth = (en._spreadDepth || 0) + 1; if (depth > Math.min(3, R.spread)) return;
    let best = null, bd = 90 * 90;
    for (const o of e.enemies) { if (o === en || o.dead || o.reachedEnd || (o._burnCooldown || 0) > 0) continue; const d2 = (o.x - en.x) ** 2 + (o.y - en.y) ** 2; if (d2 < bd) { bd = d2; best = o; } }
    if (best) { best._spreadDepth = depth; best.applyStatus('burn', 3, en.burnDamage || 10); }
  },
  addPuddle(e, en, src) {
    if ((src._puddleCd || 0) > 0) return; src._puddleCd = 1;
    const P = e._puddles || (e._puddles = []);
    if (P.length >= 12) P.shift().life = 0;
    const p = { x: en.x, y: en.y, r: 34, life: 2 }; P.push(p);
    if (window.PuddleFx) e.particles.push(new PuddleFx(p));
  },
  inPuddle(e, en) { const P = e._puddles; if (!P) return false; for (const p of P) if (p.life > 0 && (en.x - p.x) ** 2 + (en.y - p.y) ** 2 <= p.r * p.r) return true; return false; },
  tick(e, dt) {
    if (e._surgeT > 0) e._surgeT -= dt;
    for (const t of e.towers) { if (t._vineCd > 0) t._vineCd -= dt; if (t._puddleCd > 0) t._puddleCd -= dt; }
    const P = e._puddles; if (!P || !P.length) return;
    for (const p of P) p.life -= dt;
    e._puddles = P.filter(p => p.life > 0);
    for (const en of e.enemies) if (!en.dead && this.inPuddle(e, en)) en.applyStatus('slow', 0.25, 0.9);
  },
};

window.CARDS = { CARD_DEFS, CARD_TIERS, cardMods, applyCardsToTowers, cardHitMul, ADAPT_PER_CARD, RULES, RULE_CARDS };

// ================= UI · 흐름 =================
Object.assign(App.prototype, {
  // v6 3차: 꼭 골라야 하는 창(보상 카드·영웅 진화)을 위쪽 작은 버튼으로 접어 두기 — 접은 동안 게임은 계속 흐름
  _deferPick(ov) {
    if (!ov || ov.classList.contains('deferred') || ov.classList.contains('card-list')) return; // 버그: 내 카드 목록을 접으면 가짜 '보상 카드 고르기' 버튼이 생겨 쌓인 보상이 목록만 보이던 문제
    const isCard = ov.classList.contains('card-overlay');
    ov.classList.add('deferred');
    const chip = document.createElement('button');
    chip.className = 'pick-chip'; chip.type = 'button';
    chip.innerHTML = `${ICON(isCard ? 'card' : 'sparkle', 16)}<span>${isCard ? '보상 카드 고르기' : '진화 고르기'}</span>`;
    document.getElementById('game-screen').appendChild(chip);
    chip.onclick = () => this._reopenPick(ov);
    ov._chip = chip;
    if (isCard) { this._cardOpen = false; if (this._pendingAutoWave) { this._pendingAutoWave = false; this.sendWave(); } }
    if (!(window.Versus && Versus.active) && this.engine && !this.engine.running) this.engine.start();
  },
  _reopenPick(ov) {
    if (!ov || !ov.isConnected) return;
    ov._chip && ov._chip.remove(); ov._chip = null;
    ov.classList.remove('deferred');
    if (ov.classList.contains('card-overlay')) this._cardOpen = true;
    if (!(window.Versus && Versus.active) && this.engine) this.engine.stop();
  },
  _cardsInit() {
    const e = this.engine;
    e._cards = {}; e._cardCount = 0; this._cardQueue = 0; e._cardRerolls = 0; e._cardCommonStreak = 0; e._cardDoppel = false;
    e._cardMods = cardMods(e);
    this._refreshCardHud();
  },

  _cardTagCounts() {
    const e = this.engine, cnt = {};
    for (const id in e._cards) { const d = CARD_DEFS.find(c => c.id === id); if (d) for (const t of d.tags) cnt[t] = (cnt[t] || 0) + e._cards[id]; }
    return cnt;
  },

  _rollCards(guaranteeRare) {
    const RND = this._cardRng || GachaRng.rand; // 대전: 방 시드 + 카드 순번으로 양쪽이 같은 난수
    const e = this.engine, w = e.pw, owned = e._cards, tagCnt = this._cardTagCounts();
    const fieldTypes = {}; for (const t of e.towers) if (t.def) fieldTypes[t.def.type] = (fieldTypes[t.def.type] || 0) + 1;
    const topType = Object.keys(fieldTypes).sort((a, b) => fieldTypes[b] - fieldTypes[a])[0];
    // 웨이브가 오를수록 높은 등급 확률 상승
    const boost = Math.min(1, w / 100);
    const tierW = { common: 55 - 20 * boost, rare: 28 + 4 * boost, epic: 13 + 6 * boost, legend: 3.5 + 4.5 * boost, myth: 0.5 + 1 * boost };
    const avail = CARD_DEFS.filter(c => {
      const lv = owned[c.id] || 0;
      if (lv >= (c.max || 5)) return false;
      if (c.cond && !c.cond(e)) return false;
      if (c.need) { const nc = c.need.reduce((o, t) => (o[t] = (o[t] || 0) + 1, o), {}); for (const t in nc) if ((tagCnt[t] || 0) < nc[t]) return false; }
      return true;
    });
    const picks = [];
    for (let k = 0; k < 3; k++) {
      // 등급 먼저 → 그 등급에서 계열 가중치로 카드
      const forceRare = (k === 0 && guaranteeRare), allIn = (e._allIn || 0) > 0; // 올인: 3장 모두 에픽 이상
      let tier;
      const combos = avail.filter(c => c.tier === 'combo' && !picks.includes(c));
      if (combos.length && RND() < 0.12) tier = 'combo';
      else {
        const tiers = TIER_ORDER.filter(t => !(forceRare && t === 'common') && !(allIn && (t === 'common' || t === 'rare')));
        let r = RND() * tiers.reduce((a, t) => a + tierW[t], 0);
        tier = tiers[tiers.length - 1];
        for (const t of tiers) { r -= tierW[t]; if (r <= 0) { tier = t; break; } }
      }
      let pool = avail.filter(c => c.tier === tier && !picks.includes(c));
      for (let ti = TIER_ORDER.indexOf(tier); !pool.length && ti >= 0; ti--) pool = avail.filter(c => c.tier === TIER_ORDER[ti] && !picks.includes(c));
      if (!pool.length) pool = avail.filter(c => !picks.includes(c));
      if (!pool.length) break;
      const wts = pool.map(c => {
        let wt = 1;
        for (const t of c.tags) wt *= 1 + 0.5 * (tagCnt[t] || 0);       // 이미 고른 계열이 더 잘 나옴
        if (topType && c.tags.includes(topType)) wt *= 1.25;           // 필드 주력 타입
        if (owned[c.id]) wt *= 1.3;                                     // 레벨업 후보
        return wt;
      });
      let r = RND() * wts.reduce((a, b) => a + b, 0), pick = pool[pool.length - 1];
      for (let i = 0; i < pool.length; i++) { r -= wts[i]; if (r <= 0) { pick = pool[i]; break; } }
      picks.push(pick);
    }
    // v6: 규칙 카드(r_*)가 한 장도 없으면 마지막 자리를 규칙 카드로 (필드에 있는 타입 우선) — 초반에도 새 카드가 보이게
    const special = c => c.id.startsWith('r_') || c.tier === 'combo' || c.kind === 'gamble';
    if (picks.length === 3 && !picks.some(special) && !((e._allIn || 0) > 0)) { // 3장 중 1장은 규칙·조합·도박
      const rules = avail.filter(c => special(c) && c.tier !== 'combo' && !picks.includes(c));
      const onField = rules.filter(c => c.tags.some(t => fieldTypes[t]));
      const pool = onField.length ? onField : rules;
      if (pool.length) { const slot = guaranteeRare ? 2 : (picks.findIndex(c => c.tier === 'common') >= 0 ? picks.map(c => c.tier).lastIndexOf('common') : 2); picks[slot] = pool[Math.floor(RND() * pool.length)]; }
    }
    return picks;
  },

  _offerCards(wave) {
    const e = this.engine;
    const deferred = document.querySelector('.card-overlay.deferred:not(.card-list)'); // 접어 둔 카드가 있으면 그걸 다시 열어 고르게 함
    if (deferred) { // 아직 안 고른 카드가 있으면 쌓아 두고 버튼에 개수 표시
      this._cardQueue = (this._cardQueue || 0) + 1; this.SFX && this.SFX.play('card');
      const sp = deferred._chip && deferred._chip.querySelector('span'); if (sp) sp.textContent = `보상 카드 고르기 ×${this._cardQueue + 1}`;
      return true;
    }
    const guarantee = wave % 6 === 0 || // v6: 원정 페이스 (예전 20웨이브 ≒ 6웨이브)
       e._cardCommonStreak >= 3 || e._cardSkipBank; // v3.15: 건너뛰면 다음 카드 희귀 이상 확정
    e._cardSkipBank = false;
    const cards = this._rollCards(guarantee);
    if (!cards.length) { this._cardFallback(1); return true; } // 고를 카드가 정말 없으면 골드로 (쌓이지 않게)
    this._cardOpen = true;
    this.SFX && this.SFX.play('card');
    if (!(window.Versus && Versus.active)) e.stop(); // 대전은 시간이 같이 흐르므로 멈추지 않음
    this._showCardOverlay(cards);
    // v6 3차: 전투를 덮지 않게 처음엔 접어 두고 위쪽 '보상 카드 고르기' 버튼만 반짝임 → 누르면 작은 카드 3장으로 열림
    const ov = document.querySelector('.card-overlay:not(.card-list)'); if (ov) this._deferPick(ov);
    return true;
  },

  _showCardOverlay(cards) {
    const e = this.engine;
    const old = document.querySelector('.card-overlay:not(.card-list)'); if (old) { old._chip && old._chip.remove(); old.remove(); }
    document.querySelector('.card-list')?.remove();
    const ov = document.createElement('div');
    ov.className = 'card-overlay';
    const rerollCost = e._cardRerolls === 0 ? 0 : Math.round((80 + e.pw * 6) * e._cardRerolls);
    const skipGold = Math.round((150 + e.pw * 12) * 2); // v6: 카드 간격(3웨이브 ≒ 예전 11웨이브) 보전으로 ×2 // v3.15: 건너뛰기 = 골드 + 몬스터 적응 없음 + 다음 카드 희귀 이상 확정
    const adapt = Math.round((Math.pow(1 + ADAPT_PER_CARD, e._cardCount) - 1) * 100);
    ov.innerHTML = `<div class="co-head"><span class="co-kicker">웨이브 ${e.currentWave} 보상</span><b>${e._cardDoppel ? '도플갱어 — 3장 모두 획득' : '강화 카드 1장 선택'}</b>
        <small>카드를 고를수록 몬스터 체력이 적응해요 <em>+${adapt}%</em> → <em>+${Math.round((Math.pow(1 + ADAPT_PER_CARD, e._cardCount + 1) - 1) * 100)}%</em></small></div>
      <div class="co-row">${cards.map((c, i) => {
        const lv = (e._cards[c.id] || 0) + 1, evo = c.evoName && lv >= 3;
        const T = evo ? { name:'진화', color:CARD_TIERS.legend.color } : CARD_TIERS[c.tier]; // 힘 → 극의는 레전드 색으로
        return `<button class="co-card" data-i="${i}" data-tier="${evo ? 'legend' : c.tier}" style="--tc:${T.color}">
          <span class="co-tier">${T.name}${lv > 1 ? `<i>Lv ${lv}</i>` : ''}</span>
          <span class="co-icon">${ICON(c.icon, 40)}</span>
          <b class="co-name">${cardName(c, lv, e)}</b>
          <span class="co-desc">${String(c.desc(lv)).replace(/([+\-×]?\d+(?:\.\d+)?(?:%p|%|배|초|회)?)/g, '<em>$1</em>')}</span>
          <span class="co-tags">${c.kind === 'gamble' ? '<i class="gb">도박</i>' : ''}${c.tags.filter(t => t !== 'all').map(t => `<i>${TYPE_KR[t] || { gold:'경제', hero:'영웅', mega:'메가', status:'상태이상', boss:'보스', vs:'대전' }[t] || t}</i>`).join('')}</span>
        </button>`; }).join('')}</div>
      <div class="co-actions">
        <button class="co-btn reroll" ${e.gold < rerollCost ? 'disabled' : ''}>${ICON('refresh', 16)}다시 뽑기 <span class="co-cost">${rerollCost ? ICON('coin', 14) + rerollCost : '무료'}</span></button>
        <button class="co-btn later" title="바깥을 눌러도 접혀요. 위쪽 버튼으로 다시 열 수 있어요">나중에 고르기</button>
        <button class="co-btn skip" title="몬스터 체력 적응이 오르지 않고, 다음 카드에 희귀 이상이 확정으로 나와요"><span class="co-skip-main">건너뛰기 <span class="co-cost">+${ICON('coin', 14)}${skipGold}</span></span><small class="co-skip-sub">적응 없음 · 다음 카드 희귀 이상</small></button>
      </div>`;
    document.getElementById('game-screen').appendChild(ov);
    const allInOffer = (e._allIn || 0) > 0;
    const close = () => { ov._chip && ov._chip.remove(); ov.remove(); this._cardOpen = false; if (allInOffer && e._allIn > 0) e._allIn--;
      if (this._cardQueue > 0) { this._cardQueue--; const cs = this._rollCards(false); if (cs.length) { this._cardOpen = true; this._showCardOverlay(cs); return; } this._cardFallback(this._cardQueue + 1); this._cardQueue = 0; } /* 쌓인 카드 바로 이어서 · 고를 카드가 없으면 남은 만큼 골드 */ if (!(window.Versus && Versus.active) && !this.engine.running) this.engine.start(); if (this._pendingAutoWave) { this._pendingAutoWave = false; this.sendWave(); } };
    ov.querySelectorAll('.co-card').forEach(b => b.onclick = () => {
      if (e._cardDoppel) { e._cardDoppel = false; cards.forEach(c => this._takeCard(c)); }
      else this._takeCard(cards[Number(b.dataset.i)]);
      close();
    });
    ov.querySelector('.reroll').onclick = () => {
      if (rerollCost && !e.spendGold(rerollCost)) return;
      e._cardRerolls++;
      this._showCardOverlay(this._rollCards(false));
    };
    ov.querySelector('.later').onclick = () => this._deferPick(ov);
    ov.querySelector('.skip').onclick = () => { e.addGold(skipGold); e._cardSkipBank = true; close(); this.showWaveAnnounce(`카드 건너뛰기 +${skipGold}g · 다음 카드 희귀 이상 확정`, '#ffc24b'); };
  },

  // 고를 카드가 하나도 없을 때(모두 최대 레벨 등): 보상 하나당 건너뛰기 골드를 주고 쌓아 두지 않음
  _cardFallback(n) {
    const e = this.engine; if (!e || n <= 0) return;
    const g = Math.round((150 + e.pw * 12) * 2) * n;
    e.addGold(g); this.showWaveAnnounce(`고를 카드가 없어 골드로 받았어요 +${g}g`, '#ffc24b');
  },

  _takeCard(c) {
    const e = this.engine;
    e._cards[c.id] = (e._cards[c.id] || 0) + 1;
    e._cardCount++;
    e._cardCommonStreak = c.tier === 'common' ? e._cardCommonStreak + 1 : 0;
    e._cardMods = cardMods(e);
    if (c.id === 'doppel') e._cardDoppel = true;
    if (c.id === 'allin') e._allIn = 2;
    if (c.id === 'streak') e._streak = 0;
    if (c.id === 'boss_dmg') e._bossHunt = 0;
    if (c.id === 'glass') { e.fieldGameOverAt = 150; e.fieldWarnLevels = [100, 120, 135]; } // 유리 대포 (대가)
    if (c.id === 'debt') { // 외상: 지금 수입 3배, 다음 4웨이브 수입 -60%
      const g = Math.round(e._waveIncomeEstimate() * 3);
      e.addGold(g); e._debtWaves = 4;
      setTimeout(() => this.showWaveAnnounce(`외상 +${g}g · 다음 4웨이브 수입 -60%`, '#ffc24b'), 600);
    }
    if (c.id === 'sp2') for (const h of e.heroes || []) { h.skillPoints += 2; this.buildHeroSkillBar && this.buildHeroSkillBar(); }
    if (c.id === 'clone') this._cardClone();
    window.applyTowerSynergies && window.applyTowerSynergies(e.towers);
    this.SFX && this.SFX.play(c.tier === 'legend' || c.tier === 'myth' ? 'pull_epic' : 'buy');
    this.showWaveAnnounce(`${cardName(c, e._cards[c.id], e)}${e._cards[c.id] > 1 ? ' Lv' + e._cards[c.id] : ''}!`, CARD_TIERS[c.tier].color);
    this._refreshCardHud();
  },

  _cardClone() {
    const e = this.engine;
    const best = e.towers.filter(t => !t.def._clone).sort((a, b) => b.damage * b.fireRate - a.damage * a.fireRate)[0];
    const i = e.towerSlots.findIndex(s => !s.occupied);
    if (!best || i < 0) return;
    const d = { ...best.def, id: best.def.id, damage: best.def.damage * 0.5, _clone: true, name: best.def.name + '(분신)' };
    const s = e.towerSlots[i], t = window._createGachaTower(d, s.x, s.y, e);
    t._evolveGlowTimer = 1.2;
    s.occupied = true; s.tower = t; e.towers.push(t);
  },

  // 웨이브가 끝날 때 (main.js onWaveComplete): 연승 쌓기/절반
  _cardsWaveEnd(timedOut) {
    const e = this.engine; if (!e || !e._cards) return;
    if (e._cards.streak) {
      const before = e._streak || 0;
      e._streak = timedOut ? Math.floor(before / 2) : Math.min(5, before + 1);
      if (e._streak !== before) { e._cardMods = cardMods(e); window.applyTowerSynergies && window.applyTowerSynergies(e.towers); }
    }
  },
  _cardsBossKill() {
    const e = this.engine; if (!e || !e._cards || !e._cards.boss_dmg) return;
    e._bossHunt = (e._bossHunt || 0) + 1;
    if (e._bossHunt === 5) { e._cardMods = cardMods(e); this.showWaveAnnounce('보스 사냥꾼 → 달인! 보스·엘리트 +80%', '#ffc24b'); }
  },

  _refreshCardHud() {
    const el = document.getElementById('hud-cards');
    if (!el || !this.engine) return;
    const n = this.engine._cardCount || 0;
    el.style.display = n ? '' : 'none';
    el.querySelector('span').textContent = n;
  },

  _openCardList() {
    const e = this.engine; if (!e) return;
    document.querySelector('.card-list')?.remove();
    const ov = document.createElement('div');
    ov.className = 'card-overlay card-list';
    const ids = Object.keys(e._cards || {});
    ov.innerHTML = `<div class="co-head"><b>내 강화 카드 ${e._cardCount}장</b><small>몬스터 적응 체력 +${Math.round((Math.pow(1 + ADAPT_PER_CARD, e._cardCount) - 1) * 100)}% · 탭해서 닫기</small></div>
      <div class="cl-grid">${ids.map(id => { const c = CARD_DEFS.find(x => x.id === id), T = CARD_TIERS[c.tier], lv = e._cards[id];
        return `<div class="cl-item" style="--tc:${T.color}"><span class="cl-ic">${ICON(c.icon, 24)}</span><div><b>${cardName(c, lv, e)}${lv > 1 ? ' Lv' + lv : ''}</b><small>${c.desc(lv)}</small></div></div>`; }).join('') || '아직 없어요'}</div>`;
    ov.onclick = () => ov.remove();
    document.getElementById('game-screen').appendChild(ov);
  },
});
