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
