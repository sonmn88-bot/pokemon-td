# 포켓몬TD (pokemon-td)

포켓몬 타워디펜스 웹게임 (스타 랜타디 벤치마킹). 모바일 우선, PWA.
- 배포: GitHub Pages (`main` 브랜치). 개발은 dev 브랜치(예: `v28-dev`)에서
- 데이터: Firebase (`firebase-config.js`) — **실제 프로젝트 키를 그대로 유지, 플레이스홀더로 바꾸지 말 것**
- 스택: 순수 HTML/CSS/JS (빌드 없음)
- 3D: `world3d.js`(Three.js, `lib/three/`) 지형·길·숲 — 카메라 변경 시에만 렌더. 에셋 `assets/3d/`(Kenney·Quaternius CC0). 유닛은 2D 캔버스에 3D 투영으로 그림

## 파일 구조
- `index.html`, `style.css`, `main.js`(진입), `engine.js`(게임 루프·렌더·입력)
- 데이터: `towers.js` `heroes.js` `enemies.js` `cards.js` `maps.js` `mega.js` `pokedex.js`
- 시스템: `audio.js`(효과음·배경음) `daily.js`(오늘의 도전·판 종료 리포트) `battle.js`(포켓몬 배틀 3:3 실시간 ATB — 능력치 총합 동일, 기술 드래그 타깃, 온라인은 방장 틱 기록+손님 롤백, 밸런스 확인은 `PokeBattle._engine.simulate`) `arena3d.js`(배틀 3D 실내 스타디움, 필요할 때만 import) `gacha.js`(뽑기·합성, `GachaRng` 시드) `shop.js` `leaderboard.js` `storage.js` `sprites.js` `icons.js` `ui-builders.js`
- `sw.js` 서비스워커 캐시, `assets/` 이미지, `tools/` 아이콘 생성 도구

## 검증 (커밋 전)
- 수정한 JS: `node --check 파일명`
- 핵심 데이터 점검: `node test-core.js`
- 플레이 흐름(가능할 때): `python3 -m http.server 8765` 후 `node test-play.js http://localhost:8765/index.html out 390 844` (파이썬판 test-play.py는 Playwright 파이썬이 있을 때만)
- 밸런스 수치 비교(밸런스 바꿀 때): `node tools/sim.js [판수/영웅] [최대웨이브]` → 영웅별 도달 웨이브·MVP 쏠림, `tools/sim-result.json`. 봇 규칙·설정·규칙 바뀔 때 고치는 법은 `tools/SIM.md`. 절대값이 아닌 변경 전후 비교용

## 배포 규칙
- 배포할 때마다 `index.html`의 `#app-version`과 `sw.js`의 `CACHE` 번호를 함께 올림 (시작화면에서 반영 확인용)
- 사용자가 "배포해줘"라고 할 때만 `main`에 반영

## 재발 금지 버그 패턴
- 웨이브 스킵 누적 → 스폰 대기열 동시 방출: 합칠 때 최소 간격 보장, 대기 유닛 삭제 금지
- 버프 배율 영구 곱셈 누적 금지: 임시 필드나 비누적 방식 사용
- 모든 입력은 화면 좌표 → 월드 좌표 변환 후 처리 (렌더 구조 바꾸면 입력 핸들러 전부 확인)
- 스프라이트 배경 제거: 테두리 연결 flood-fill + 내부 구멍 검증 (단순 임계값 금지)
- `minZoom = 0.8` 유지 (모바일 슬롯 터치)
- 게임 규칙의 시간 판정(초당 상한·쿨타임·재탐색 간격)은 `performance.now()` 말고 게임 시계(`engine.gameTime`, 배속 반영)로. 실제 시계면 2배속에서 보스가 절반만 맞았음

## 게임 방향
- 1세대 151마리 아군(이미지는 아이콘 먼저, 사용자가 직접 순차 교체), 적은 2세대(보스 2세대 전설)
- 같은 등급 3개 → 상위 등급 랜덤 합성, 상위일수록 조합 어렵게
- 후반 뮤·뮤츠 쏠림 해소: 타입별 메가진화 강화, 유니크·메가 동종 1마리 제한, 타입 다양성 보너스 (세부는 상의 후)
- **다시 제안 금지**: 루프 기반 필드밀집도 궁극기, 왕 보호막/타입페이즈 기믹, 챕터별 제약카드, 영구 성장/도감 보너스, 판별 등장 풀 로테이션

## 작업 방식
- **최고안 먼저**: 첫 시도부터 업계 표준·최고 품질 방법 선택 (현재 기술로 천장이 낮으면 기술부터 교체, 직접 그리기 전 CC0 에셋 탐색). 비용 큰 갈림길만 선택지로 한 번 묻기
- 필요한 함수 단위로만 수정. 파일 전체 재작성 금지, 필요한 파일만 읽기
- 질문은 최소화하고 판단해서 진행. 사용자가 진단을 정정하면 바로 반영
- 답변은 결론 먼저, 짧게, 한국어로
