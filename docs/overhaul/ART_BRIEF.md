# 포켓몬TD 그림 작업 요청 (ComfyUI, PC)

기준: /mnt/project-files/game-research/art-style.md 와 같은 내용 — 높은 쿼터뷰, 밝고 또렷한 회화풍(수채 번짐·과한 붓질·반실사 금지), 채도 중간, 외곽선 거의 없음, 안개·대기원근. James가 고른 '또렷한 회화풍'(메틴 전투 비교 시트 A·B 줄) 설정을 그대로 재사용.
포켓몬 캐릭터 그림은 지금 것 그대로(새로 생성하지 않음). 따로 뽑아 붙이는 합성 금지 — 한 장면은 한 번에(필요하면 인페인팅·ControlNet, 설치는 James 승인 후).

## 1단계: 대표 장면 1장 (James 확인용)
- 숲 지역 맵, 폰 세로 화면 비율(전체 맵 1080×2340 근처), 위에서 내려다본 구불구불한 밝은 흙길 1개.
- 지금 화면(작업 브랜치, 12-23 캡처): /mnt/project-files/pokemon-td/shots/ — phone-3-pullsheet.png(폰 숲 맵 전체), desktop-3-pullsheet.png(PC), phone-7-closeup.png(확대). 지금 맵은 Three.js 로우폴리 3D(world3d.js)이고, 길·칸 위치는 맵마다 고정이라 그림은 이 배치에 맞아야 함(길·칸 좌표는 캡처 그대로 따라가기).
- 칸 자리 49~53개, 지형 4종이 섞여 있음(지금은 색 고리로 임시 표시): 숲 맵 = 풀숲(진초록)·물가(파랑)·바위(회색)·전선(노랑). 동굴 = 결정(보라)·물가·바위·전선, 도시 = 용암(주황)·전선·바위·물가. 그림에서는 고리 대신 풀숲 둔덕·물가 판석·바위 대·전깃줄 기둥 받침으로 자연스럽게. 회색 원판 없음.
- 두 방식으로 만들어 비교: A) 지금 3D 지형 렌더를 ControlNet(깊이·선) 밑그림으로 쓴 회화 / B) 통짜 회화 한 장. 같은 프롬프트·시드 기록.
- 비교 시트 1장(A·B 나란히 + 레퍼런스 art-ref 1장) → 채널로.

## 2단계 (James가 고른 뒤)
- 지역 3장: 숲(청록+주황 꽃) / 동굴(남보라+청록 결정) / 화산 도시(회갈+주황 용암 포인트)
- UI 재질 9-slice: 패널·버튼(기본·누름)·슬롯 테두리·게이지, 나무+금속 장식 / 아이콘 30개(소환·합성·훈련·영웅·메뉴·타입 6·주문 2·보스 등)
- 타입 이펙트 시트 6종(fire·water·electric·grass·psychic·normal) × 비행(fly)·명중(hit) 8~12프레임, 프레임을 가로로 이어 붙인 PNG 한 장(투명 배경).
  등록: assets/v6/fx/manifest.json = { "fire": { "hit": { "src": "fire_hit.png", "frames": 10, "fps": 16 }, "fly": { "src": "fire_fly.png", "frames": 8, "fps": 16 } }, ... } — 넣으면 코드 수정 없이 바로 켜짐(없는 건 지금 그림 유지).

## 이미 된 것 (그림 말고)
- 효과음: 타입별 공격·명중음 들어감(assets/audio/v6, Kenney CC0). 하단 바·소환 시트·지형 고리·맞을 때 눌림은 코드로 됨 → 그림이 오면 고리만 바닥 무늬로 교체.

## 넘기는 곳
결과는 저장소 브랜치 claude/td-overhaul 의 assets/v6/ 아래(용량 큰 원본은 PC에만), 사용한 모델·LoRA·설정은 assets/v6/ART_LOG.md에.
James가 읽는 글은 한국어, 결론 먼저. PC·세션 얘기 없이 결과와 James가 고를 것 하나만.


## 전체 그림 목록 (12-23 조사, 포켓몬은 원래 모습 그대로 퀄리티만)

**요약** — 그림 파일 총 **284장**(사용 중 266장, 안 쓰는 파일 18장; 3D 모델 8개 별도). 포켓몬 그림 자체(공식 일러스트풍)는 서로 잘 맞지만, **해상도가 작고 256색으로 압축돼 확대하면 가장자리가 계단처럼 깨짐**.
가장 급한 3가지: ① 아군·적·영웅 포켓몬 197장을 512px·부드러운 가장자리(반투명 테두리)로 다시 뽑기 ② 맵 바닥·소품의 그림체 통일(매끈한 벡터 / 손그림 / 반실사 / 3D 로우폴리가 섞여 있음) ③ 거다이맥스 피카츄(`gmax_pikachu.png`) 1장만 색이 바래고 흐린 다른 출처 그림 → 교체.

| 우선순위 | 그룹 | 경로 패턴 | 장수 | 크기(px) | 지금 문제 | 원하는 결과 |
|---|---|---|---|---|---|---|
| 1 | 아군 포켓몬 1세대 151종 (타워·도감·뽑기·타이틀 화면) | `assets/towers/{id}.png` (towers.js, pokedex.js `DEX_HAS_IMG`, gacha.js, index.html 타이틀 5마리) | 151 | 192×192 전부, 4~12KB | 256색 팔레트 PNG(색 85~256개) → 그라데이션 계단. 투명도가 0과 252~255뿐이라 가장자리에 부드러운 단계가 없어 확대 시 계단·톱니. 휴대폰 DPR 3 × 줌 2배면 화면에 최대 ~480px로 그려져 원본 192px로는 흐림 | 512×512 RGBA(32bit), 원래 모습 그대로, 2~3px 반투명 가장자리, 같은 여백(지금 테두리 채움 95~96%) 유지 |
| 1 | 메가진화 12종 + 각성 썬더 | `assets/towers/mega_*.png`, `awakened_zapdos.png` (mega.js:100) | 13 | 224×224, 8~13KB | 위와 같은 팔레트 압축·계단 가장자리. 일반형(192)과 크기 다름 | 512×512, 일반형과 같은 여백·빛 방향 |
| 1 | 적 포켓몬 2세대 (일반) | `assets/enemies/*.png` 중 160px 16장 (enemies.js:6~28) | 16 | 160×160, 3~7KB | 가장 작은 원본. 팔레트 압축·계단 가장자리. 코드에서 어둡게·색 입히는 처리(enemies.js `litSprite`·`tintedSprite`)를 거쳐 더 뭉개짐 | 512×512 RGBA, 같은 가장자리 처리 |
| 1 | 보스 (전설·대형) | `assets/enemies/{lugia,hooh,raikou,entei,suicune,tyranitar,ursaring}.png` | 7 | 256×256, 9~15KB | 화면에 크게 그려지는데 256px. 팔레트 압축 | 768~1024px RGBA |
| 1 | 영웅 (피카츄·토게피·이브이 계열·뮤) | `assets/heroes/*.png` (gmax 제외) (heroes.js:760~767, sprites.js:453~455, index.html 영웅 선택 버튼, versus.js) | 10 | 256×256, 5~12KB | 팔레트 압축·계단 가장자리. 영웅은 화면 중심이라 더 눈에 띔 | 512×512 RGBA |
| 1 | 거다이맥스 피카츄 | `assets/heroes/gmax_pikachu.png` (heroes.js:307, mega.js:233) | 1 | 256×256 | 다른 그림들과 출처가 다름: 색이 바래고 대비 낮음, 붉은 구름이 얼룩처럼 뭉개짐 | 공식 일러스트풍으로 다시, 다른 영웅과 같은 선·빛 |
| 2 | 맵 바닥 무늬 (사용 중) | `assets/terrain/{grass_a,grass_b,cobble,rock,slate}.jpg`, `assets/textures/{lava_01,lava_02,cave_bg}.jpg` (maps.js:394~428) | 8 | 512~1024 정사각, 34~79KB | 그림체 제각각: 자갈·바위는 손그림 회화풍, 잔디는 채도 높은 에어브러시 초록, 용암은 매끈한 그라데이션, 동굴 `cave_bg`는 단색 평면 벡터(그림판 느낌). 손그림 잔디 주석과 달리 출처 혼합 | 같은 손그림 회화풍·채도 중간으로 맵 3개 세트(숲·화산·동굴) 각 바닥+길, 1024px 이음매 없는 타일 |
| 2 | 맵 소품 (나무·덤불·수정·버섯·바위) | `assets/props/*.png` (maps.js:255 `_propImg`) | 30 | 21×48 ~ 320×320 (중앙 약 150×103), 1~46KB | 그림체 3가지가 섞임: 수정·`rock_sparkly`·`mush_purple`은 광택 벡터, 장미·`flower_bush`는 반실사, 나무·팜파스는 회화풍, 덤불은 평면 벡터. `mush_purple` 21×48처럼 너무 작은 것도 있음 | 같은 회화풍·같은 위쪽 왼편 빛, 짧은 변 최소 256px, 발밑 그림자 통일 |
| 2 | 3D 지형 소품 (Kenney Nature Kit) | `assets/3d/*.glb` 8개 (world3d.js:209) | 8 | 3D 모델 | 단색 로우폴리 3D가 2D 손그림 바닥·공식 일러스트와 같이 보임 (실제 화면에 얼마나 보이는지 확인 필요) | 2D 회화풍 소품으로 바꾸거나 3D 쪽 색·질감을 손그림에 맞춤 |
| 2 | 게임 아이콘 (재화·상점·카드·타입) | `assets/icons/*.png` 27장 (icons.js:73 `_IC_PNG`, 카드 cards.js `icon:`, 상점 shop.js `icon:`) | 27 | 256×256, 18~88KB | 반짝이는 3D 앱 아이콘풍(금속 테두리 원형 타입 배지, 유리 광택). 포켓몬 일러스트와 결이 다름. `coin`과 `sell`이 거의 같은 그림, `capsules`에 숫자 "10" 배지가 그림에 박혀 있음 | 같은 손그림 회화풍 아이템 아이콘(포켓몬 세계 도구 느낌), 테두리 굵기·빛 방향 통일, 숫자는 그림에서 빼기 |
| 3 | 앱 아이콘 (홈 화면) | `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` (manifest.json, index.html:11) | 3 | 180·192·512, 20~93KB | 검은 바탕 + 노란 원 + 피카츄 붙임. 무난하지만 단조 | 1024 원본에서 세 크기로 줄인 새 아이콘 |
| 3 | 안 쓰는 배경 그림 | `assets/bg_{forest,city,cave}.jpg` | 3 | 1200×750 | 코드 어디서도 안 씀. 내용도 도형으로 그린 그림판 수준 | 지우거나, 타이틀·맵 선택 배경이 필요하면 새로 생성 |
| 3 | 안 쓰는 바닥 무늬 | `assets/textures/{brick_01~04,dirt_02~03,ground_01~04,grass_01~04}.jpg`, `assets/terrain/tree.png` | 15 | 512×512 / 192×192 | 코드 어디서도 안 씀 | 정리(삭제) 대상 |
| 3 | 이펙트 그림 (자리만 있음) | `assets/v6/fx/manifest.json` (towers.js:13~21) | 0 | — | 매니페스트가 `{}`로 비어 있어 공격 이펙트는 전부 코드로 그림 | 타입 6종 공격·명중 프레임 시트(가로로 이은 프레임) 생성 → 매니페스트 등록 |

**기타 확인 필요**: `towers.js:8`이 `assets/towers/jynxline.png`를 가리키는데 파일 없음(실제로 쓰이는지 확인 필요). 뽑기의 루기아는 `assets/enemies/lugia.png`(256px, 적 그림)를, 뮤는 `assets/heroes/mew.png`를 아군 그림으로 같이 씀 → 새로 뽑을 때 아군용 크기·여백으로 맞춰야 함.

## 그림체가 섞여 보이는 곳
- 공식 일러스트풍 포켓몬 vs 광택 3D 앱 아이콘(`assets/icons`) — 상점·카드·HUD 재화 표시에서 나란히 보임.
- PNG 아이콘(광택) vs 단색 선 SVG 글리프(`icons.js` `_IC`: pause·play·skip·compass·target·chart·card·gem·heart·sword·bolt·crown·trophy·help·sparkle·back·close 등) — 같은 버튼 줄 안에서 섞임.
- PNG 아이콘 vs 이모지(기기마다 모양 다름): 영웅 스킨 `heroes.js:14~22`, 스킬트리 노드 `ui-builders.js:525~543`, 합성 레시피·타입 정보 `ui-builders.js:610~690`, 상점 마법 fallback `ui-builders.js:482`, 결과 카드 fallback `ui-builders.js:895`, 타이틀 파티클 `main.js:2065`.
- 손그림 자갈·바위 길 vs 단색 평면 벡터 동굴 바닥(`cave_bg.jpg`) vs 매끈한 용암 그라데이션 — 맵을 바꿀 때마다 그림체가 달라짐.
- 소품끼리: 광택 벡터 수정 vs 반실사 장미 vs 회화풍 나무 vs 평면 덤불 (같은 숲·동굴 맵 안).
- 2D 손그림 바닥 vs Kenney 3D 로우폴리 꽃·풀(`world3d.js`) — 실제 노출 정도 확인 필요.
- `gmax_pikachu.png`(흐리고 바랜 색) vs 다른 영웅 일러스트(또렷한 선).
- 코드 그라데이션 받침대(아래) vs 회화풍 포켓몬 — 받침이 플라스틱처럼 보일 수 있음.

## 코드로 그리는 그림
- 빈 자리 돌 받침대: `engine.js:1288` `_getPedestal()` (캔버스 그라데이션, 3배 해상도).
- 타워 등급 받침: `gacha.js:876` `towerBaseSprite(grade)` (등급색 원판).
- 등급 오라(무지개 고리 등): `towers.js:253` `tierAura(tier)`.
- 공격 투사체·충격파·명중 이펙트: towers.js 전반 (fx 매니페스트가 비어 있어 전부 코드).
- 맵 지형 언덕·절벽·길 테두리·작은 장식(ember·pebble·crack·glow 등): `maps.js:151` `drawNaturalTerrain`, 3D 지형은 `world3d.js`.
- 이미지 없을 때 대신 그리는 영웅 몸: `sprites.js:306~398` `drawPikachuBody`·`drawMewBody`·`drawTogepiBody`, 스킨 이모지 원형 `heroes.js:735~740`.
- SVG 문자열 아이콘: `icons.js` `ICON()`의 `_IC` 목록 중 PNG가 없는 것(조작 버튼·스킬 W 버튼 `sparkle` 등, `ui-builders.js:307`).
- 대전 모드 경기장 바닥·관중석 조명: `arena3d.js` (캔버스 텍스처 + Three.js).

## 추가: 스킬트리 칸 아이콘 54장 (12-23 스킬트리 개편)

지금은 저장소에 있는 아이콘(`assets/icons`·`icons.js`)을 빌려 쓰고 있어서 같은 그림이 여러 칸에 겹쳐요(예: 범위·보석·반짝이). 칸마다 하나씩 새로 뽑아 주세요.

- 크기·형식: 256×256 PNG, 배경 투명, `assets/icons/sk_<칸 id>.png`
- 그림체: 위 2번 게임 아이콘과 같은 손그림 회화풍. 테두리 굵기·빛 방향 통일. 글자·숫자 넣지 않기.
- 색: 갈래 색을 바탕으로 (피카츄 번개딜 노랑·전기군단 주황·감전제어 파랑 / 토게피 경제 금색·행운합성 초록·응원 분홍 / 이브이 불꽃 주황빨강·전기 노랑·물 하늘). 연결 칸은 두 갈래 색을 섞기.
- 대가형(4단계)은 테두리에 붉은 기운을 살짝, 연결 칸은 고리 모양 장식.
- 넣는 법: 파일을 넣고 `icons.js`의 `_IC_PNG`에 이름을 추가한 뒤, `heroes.js` 해당 칸의 `ic:`를 `sk_<칸 id>`로 바꾸면 끝이에요.

**피카츄**

| 파일 | 스킬 | 그릴 것 | 지금 대신 쓰는 아이콘 |
|---|---|---|---|
| sk_pk_crit.png | 급소 | 기본공격 25% 확률로 2.2배 크리티컬 | target |
| sk_pk_chain.png | 연쇄번개 | 기본공격이 주변 적 2명에게 튕김(70%) | bolt |
| sk_pk_snipe.png | 저격 | 사거리 +35%, 맨 앞 적에게 +30%, 뒤 적 1명 관통(60%) | range |
| sk_pk_bolt.png | 낙뢰 | 기본공격 20% 확률로 광역 번개(60%·짧은 스턴) | electric |
| sk_pk_god.png | 뇌신 | 영웅 공격력 +60%. 대신 모든 타워 공격력 -10% | crown |
| sk_pk_spd.png | 과충전 | 전기 타워 공격속도 +12% | upgrade |
| sk_pk_rng.png | 전자기장 | 전기 타워 사거리 +15% | range |
| sk_pk_series.png | 직렬 연결 | 가까이에 다른 전기 타워가 2개 이상 붙어 있는 전기 타워는 공격력 +20% | capsules |
| sk_pk_rx.png | 연쇄 반응 | 전기 타워가 적을 잡으면 3초간 그 타워 공속 +8% (최대 4번). 처치가 몰리는 앞쪽에 두기 | refresh |
| sk_pk_focus.png | 전력 집중 | 전기 타워 공격력 +40%. 대신 다른 타입 타워 -15% | gem |
| sk_pk_stun.png | 마비 | 기본공격·100만볼트 스턴 +0.3초 | swirl |
| sk_pk_field.png | 감속장 | 100만볼트 맞은 적 3초간 40% 감속 | net |
| sk_pk_static.png | 정전기 | 적을 잡을 때마다 100만볼트 쿨 -0.3초 (한 번 쿨 동안 최대 -5초) | timer |
| sk_pk_store.png | 충전 보관 | 100만볼트를 안 쓰면 최대 2번까지 모아 뒀다 몰릴 때 연달아 씀 | capsule |
| sk_pk_out.png | 정전 | 100만볼트 범위 +30%·보스도 1.5초 스턴. 대신 100만볼트 쿨 +20% | globe |
| sk_pk_L01.png | 공명 | 영웅 근처 전기 타워 공속 +25% | prism |
| sk_pk_L12.png | 전류망 | 100만볼트 맞은 적은 5초간 받는 피해 +20% | web |
| sk_pk_L20.png | 번개 표식 | 스턴된 적에게 영웅 기본공격 +40% | target |

**토게피**

| 파일 | 스킬 | 그릴 것 | 지금 대신 쓰는 아이콘 |
|---|---|---|---|
| sk_tg_gold.png | 행운 | 모든 골드 획득 +12% | coin |
| sk_tg_int.png | 저축 | 이자 상한 +15 (상한 끝값 45→60) | bag |
| sk_tg_invest.png | 즉시 투자 | 뽑기·타입 강화 비용 -8% | sell |
| sk_tg_fast.png | 빠른 정리 | 웨이브를 제한 시간 절반 안에 다 잡으면 그 웨이브 클리어 보너스 +60% | timer |
| sk_tg_garden.png | 황금 정원 | 웨이브 클리어 보너스 +100%. 대신 처치 골드 -30% | crown |
| sk_tg_pity.png | 직감 | 숨은 천장 강화 (안 나온 계열 가중치 1.5→2.5배) | gem |
| sk_tg_coin.png | 동전 수집 | 행운의 동전 가격 -50% | luckycoin |
| sk_tg_jump.png | 대박 | 랜덤 합성 2등급 상승 확률 +5%p | dice |
| sk_tg_recycle.png | 재활용 | 필드에 1웨이브 이상 있던 타워 판매 금액 +40% | refresh |
| sk_tg_miracle.png | 기적 | 뮤 레시피에서 레전드 1개를 에픽 3개로 대신 + 2등급 상승 +5%p. 대신 랜덤 합성 재료가 4개 | sparkle |
| sk_tg_dur.png | 긴 응원 | 행복의알 지속시간 +4초 | medal |
| sk_tg_pow.png | 열띤 응원 | 행복의알 공격력 효과 +10%p (모든 타워) | upgrade |
| sk_tg_relay.png | 응원 릴레이 | 행복의알이 영웅 근처 타워에만 걸리는 대신 효과 ×1.6 | heart |
| sk_tg_clap.png | 박수 | 행복의알 동안 영웅 근처 타워 사거리 +15% | trophy |
| sk_tg_bless.png | 축복 | 행복의알 동안 모든 타워 공속 +30%. 대신 행복의알 쿨 +25% | sparkle |
| sk_tg_L01.png | 복리 | 행운의 동전으로 고를 때 안 고른 후보는 판매 금액으로 받음 | capsules |
| sk_tg_L12.png | 응원단장 | 메트로놈이 25% 확률로 무료 일반 뽑기 1번 더 (판당 5번) | card |
| sk_tg_L20.png | 축제 | 행복의알 동안 처치 골드 +25% | coin |

**이브이**

| 파일 | 스킬 | 그릴 것 | 지금 대신 쓰는 아이콘 |
|---|---|---|---|
| sk_ev_f1.png | 열정 | 기본공격 데미지 +15% | fire |
| sk_ev_f2.png | 불꽃 송곳니 | 기본공격 20% 확률로 2배 크리티컬 | sword |
| sk_ev_f2b.png | 잉걸불 | 기본공격이 2초 화상 (기본공격 50% 추가 피해) | flask |
| sk_ev_f3.png | 불씨 | 적응을 쓴 자리 주변이 4초간 불바다 (지나가는 적 화상). 길목에 서서 쓰기 | globe |
| sk_ev_fc.png | 부스터 각성 | 다재다능 중 기본공격이 맞은 적 주변에도 60% 피해. 대신 평소 공속 -15% | crown |
| sk_ev_j1.png | 기민함 | 기본공격 속도 +18% | dumbbell |
| sk_ev_j2.png | 방전 | 기본공격이 주변 적 2명에게 튕김(70%) | bolt |
| sk_ev_j2b.png | 질주 | 다재다능 중 사거리 +40%, 기본공격 관통(뒤 1명 60%) | range |
| sk_ev_j3.png | 몰이 타이밍 | 사거리 안에 적이 12마리 이상일 때 다재다능을 쓰면 지속 +3초 | monster |
| sk_ev_jc.png | 쥬피썬더 각성 | 다재다능 쿨 -40%. 대신 지속 -1초 | electric |
| sk_ev_v1.png | 물대포 | 기본공격이 적을 1.5초간 30% 감속 | water |
| sk_ev_v2.png | 파도 | 적응 스킬 범위 +40% | wave |
| sk_ev_v2b.png | 소용돌이 | 적응에 맞은 적(최대 8, 보스 제외)을 그중 가장 뒤 적 쪽으로 길을 따라 조금 끌어당겨 모음 | swirl |
| sk_ev_v3.png | 해류 | 적응에 맞은 적은 6초간 물 타워에 맞을 때마다 0.2초 묶임 (적마다 최대 1초) | net |
| sk_ev_vc.png | 샤미드 각성 | 적응에 맞은 적 5초간 받는 피해 +20%. 대신 적응 피해 -30% | gem |
| sk_ev_L01.png | 증기 | 다재다능이 끝날 때 영웅 주변 폭발 (기본공격 ×3) | prism |
| sk_ev_L12.png | 폭풍 | 감속된 적에게 기본공격이 1명 더 튕김 (최대 3명) | web |
| sk_ev_L20.png | 수증기 | 적응에 맞은 화상 적은 2초 스턴 | disc |

## 추가: v7 움직임·화면 시안용 그림 (12-23)
코드로 그리지 말고 생성. 투명 PNG, 256색으로 줄여 저장. 이름·크기·쓰는 자리 그대로 맞춰 주세요.

### 플레이 화면 재질 (지금은 CSS로 흉내 낸 임시: 진한 청록 법랑 판 + 금빛 놋쇠 테두리)
| 파일 | 크기 | 쓰는 자리 | 메모 |
|---|---|---|---|
| assets/ui/panel_9s.png | 96×96 (9분할, 가장자리 24px) | 위 막대 칸·아래 버튼·영웅 스킬 판·창 | 청록 법랑 + 놋쇠 테두리, 안쪽 위 빛, 아래 그늘 |
| assets/ui/pill_9s.png | 96×48 (9분할, 좌우 24px) | 위 막대 숫자 칸(골드·웨이브·필드) | 같은 재질, 알약 모양 |
| assets/ui/btn_gold_9s.png | 96×96 (9분할) | 소환 버튼, 확인 버튼 | 금빛 판 (지금 CSS 금색 그라데이션 대신) |
| assets/ui/btn_go_9s.png | 128×64 (9분할) | 웨이브 시작 버튼 | 초록 보석 + 놋쇠 테두리 |
| assets/ui/ring_skill.png | 128×128 | 영웅 스킬 Q·W·진화 버튼 고리, 스킬트리 칸 테두리 | 두꺼운 놋쇠 고리, 가운데 투명 |
| assets/ui/ring_skill_cd.png | 128×128 | 쿨타임 중 고리 | 어둡게 바랜 고리 |
| assets/ui/medallion.png | 64×64 | 위 막대 아이콘 받침 | 크림·금 둥근 메달 |
| assets/ui/well.png | 64×64 | 아래 버튼 아이콘 받침 | 움푹 파인 어두운 원 |
| assets/ui/shelf.png | 1024×24 (가로 반복) | 아래 막대 위 놋쇠 선 | 장식 줄 |

### 위 막대·아래 버튼 아이콘 다시 그리기 (지금 아이콘은 작고 납작함 → 128×128, 입체 금속·보석 느낌, 같은 빛 방향 왼쪽 위)
coin, wave, medal, monster, dice, compass, target, chart, pause, upgrade(강화 상점), capsule(소환), capsules(10연), flask(합성), dumbbell·web(주문), card(카드), gem(메가스톤) — 이름 그대로 assets/icons/ 에 덮어쓰기.
- 스킬트리 아이콘 중 다시 그릴 것: ev_j2b(질주, 모양이 안 읽힘), ev_j3(몰이 타이밍, 눈알 덩어리처럼 보임), pk_snipe(저격, 뜻이 안 읽힘)
- 소품 다시 그릴 것: bush_tall(회색으로 바램), bush_wide(검은 실루엣), mush_purple(갓 양옆이 잘림)
- 위 막대 아이콘 다시 그릴 것 (고쳐질 때까지 예전 그림·글리프 그대로): dice(윗면 옆이 깨져 구멍이 남 → 예전 dice.png 유지), chart·compass(뒤에 회색 찌꺼기가 남음 → 코드 글리프 유지). pause는 18px에서 놋쇠 막대가 가늘어 흰 글리프가 더 잘 읽혀 글리프 유지.
- 화면 재질 9장(12-23 확인): 게임 크기에서 비교한 결과 shelf만 씀(assets/ui/manifest.json = ["shelf"]). 나머지는 지금 CSS 재질 유지 — pill_9s·panel_9s·btn_*_9s는 9칸 테두리가 12~14px로 두꺼워 위 막대 칸이 서로 겹치고(시간 칸이 배속 버튼 밑으로) 아래 버튼·정보창 버튼이 잘림, btn_go_9s는 진한 녹색 액자라 '다음 웨이브'가 덜 띔, medallion·well은 아이콘 둘레에 어두운 고리가 생겨 아이콘이 작고 어둡게 보임, ring_skill은 강화 버튼의 금색이 사라짐. 다시 그린다면: 9칸 테두리는 6~8px 두께(96px 그림 기준 슬라이스 12), 안쪽 바탕은 지금 CSS의 청록 그라데이션 밝기, 원형 고리는 안쪽 지름 82% 이상·금색 계열. 켜 보기: 주소 뒤 ?uiimg=pill_9s,panel_9s 처럼 이름을 주면 목록과 상관없이 그것만 켜짐, ?uiimg=0은 전부 끔.

### 효과 그림 (assets/v6/fx/, 가로로 이어 붙인 프레임 시트, manifest.json에 등록)
| 파일 | 프레임 | 쓰는 자리 |
|---|---|---|
| elec_charge.png | 8프레임 128px | 전기 포켓몬 힘 모을 때 몸 주위 전기 (지금은 코드 번개선) |
| elec_hit.png | 8프레임 128px | 전기 맞은 순간 터짐 |
| elec_shock_loop.png | 6프레임 128px 반복 | 감전 중 몸 위 전기 |
| fire_hit.png / water_hit.png / grass_hit.png / psychic_hit.png | 각 8프레임 128px | 다음 단계 타입별 맞는 반응 |

### 공격 자세 그림 (움직임이 더 자연스러워지는 것, 우선순위 순)
지금은 한 장을 띠로 나눠 휘게 해서 쏘는 느낌을 냄. 아래가 있으면 쏘는 순간만 그림을 바꿔 훨씬 자연스러움.
- assets/towers/attack/<id>.png 512×512, 같은 포켓몬이 앞으로 몸을 내밀고 기술을 쓰는 자세(원래 모습·색 그대로). 1차: pikachu, raichu, jolteon, electabuzz, charizard, blastoise, venusaur, gengar, alakazam, dragonite (자주 쓰는 10마리), 나머지는 쓰임 많은 순.

### 그림을 넣는 방법 (코드는 이미 연결됨)
- 화면 재질: 파일을 assets/ui/ 에 넣고, assets/ui/manifest.json 목록에 이름(확장자 빼고, 예 "panel_9s")을 추가하면 그 자리에 바로 쓰여요. 9분할 그림은 가장자리 24px(go 버튼은 28px) 기준.
- 아이콘: assets/icons/ 같은 이름으로 덮어쓰기.
- 효과 시트: assets/v6/fx/ 에 넣고 manifest.json 에 {"<타입>": {"hit": {"src": "fire_hit.png", "frames": 8, "fps": 20}}} 식으로 등록하면 맞는 반응에 그림이 겹쳐 나와요 (타입: electric, fire, water, grass, psychic, normal).
- 공격 자세: assets/towers/attack/<id>.png 넣고 assets/towers/attack/manifest.json 목록에 id 추가 → 쏘는 순간 그 그림으로 바뀌어요.
