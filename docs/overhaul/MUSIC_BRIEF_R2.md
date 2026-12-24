# 음악 2차 작업서 — 남은 곡 7개 (2026-12-25)

1차 2곡(숲 전투 `battle_forest`, 보스 `boss`)은 들어가 있음 → `assets/audio/v7/AUDIO_LOG.md`.
이번 7곡도 같은 도구·설정·마스터링(ACE-Step v1 3.5B, `tools/music_ace.py`, -16 LUFS, 스테레오 160k, 끝 페이드 없이 루프 지점에서 자르기)으로 만든다.
생성은 메틴 그림 작업이 끝난 뒤 PC에서. 곡을 넣는 배포는 James에게 따로 여쭌다.

## 공통 규칙
- 기존 포켓몬 곡(게임·애니)을 흉내 내거나 멜로디를 따라 하지 않는다. 프롬프트에 작품명·작곡가 이름·참고 음원을 넣지 않는다.
- 사람 목소리·가사 없음(`[instrumental]`). 귀로 들어 목소리·이음새 확인을 마친 곡만 넣는다(1차는 수치로만 확인했음 → 이번엔 들어 보고 기록).
- 같은 세계 소리: 1차 숲 곡처럼 오케스트라가 바탕. 지역마다 악기 색만 바꾼다.
- 길이는 "반복 한 바퀴" 기준. 판이 길어 질리지 않게 반복곡은 60~90초.
- 짧은 곡(승리·패배)은 반복하지 않고 한 번 울림.

## 7곡

| # | 파일 이름 (코드 키) | 언제 울리나 | 분위기 | 빠르기·조성 | 길이 | 지금 쓰는 곡 |
|---|---|---|---|---|---|---|
| 1 | `title` | 첫 화면·영웅 고르기·대전 대기실 | 설레는 출발, 넓은 들판, 아직 싸우지 않음 | 96~104bpm, 장조 | 60~75초 반복 | 예전 숲 칩튠(`bgm_field`) |
| 2 | `battle_cave` | 9~16웨이브 동굴 지역(우주 성운 테마) | 신비롭고 살짝 긴장, 반짝이는 별빛 | 116~122bpm, 단조 쪽(도리안) | 60~90초 반복 | 예전 칩튠 2번(`bgm_field2`) |
| 3 | `battle_city` | 17~24웨이브 도시 지역(화산·체육관) | 뜨겁고 힘찬 마지막 지역 | 128~134bpm, 단조 | 60~90초 반복 | 예전 칩튠 2번(`bgm_field2`) |
| 4 | `king` | 24웨이브 왕 등장~처치 | 일반 보스보다 한 단계 큰 최종전, 웅장 | 140~150bpm, 단조 | 70~90초 반복, 시작 3초 안에 고조 | 일반 보스곡(`v7/boss`) |
| 5 | `versus` | 2인 대전 12분 성장 구간 | 경쟁하는 들뜬 긴장, 같은 박자로 달리는 느낌 | 124~128bpm, 단조 | 60~90초 반복 | 숲 전투곡 |
| 6 | `versus_final` | 대전 결전(12분 뒤, 끝없이 강해짐) | 숨 막히는 고조, 끝날 때까지 쉬지 않음 | 150~160bpm, 단조 | 60~75초 반복 | 숲 전투곡 |
| 7 | `win` · `lose` (한 쌍) | 판이 끝나는 순간(혼자·대전·3:3 공통) | 승리: 밝게 터지는 마무리 / 패배: 짧고 아쉬운 내림 | 곡 템포 따라감, 승리 장조·패배 단조 | 각 4~6초, 반복 없음 | 효과음만(`wave_clear`·`gameover`) |

3:3 포켓몬 배틀은 지금 록·메탈 3곡(`battle1~3`)을 그대로 둔다. 낮 경기장 톤과 안 맞으면 다음 차례에 다시 본다.

## 곡별 세부와 프롬프트 초안 (ACE-Step tags)

1. **title** — 현악 길게 깔고 플루트·어쿠스틱 기타가 주선율, 북은 가볍게. 첫 2초 안에 선율이 들려야 함(첫 화면이 조용하다는 지적).
   `instrumental, orchestral, warm strings, flute melody, acoustic guitar, light percussion, hopeful, adventurous, wide open field, major key, 100 bpm, video game title screen music`
2. **battle_cave** — 첼레스타·글로켄슈필 반짝임, 낮은 현악 스타카토, 잔향 넓게. 숲 곡과 같은 세계 느낌 유지.
   `instrumental, orchestral, celesta, glockenspiel, low staccato strings, soft choir pad, mysterious, starry, slightly tense, dorian mode, 120 bpm, steady drums, video game battle music`
3. **battle_city** — 금관 리프, 타악기 굵게, 일렉 기타 살짝(메탈 아님).
   `instrumental, orchestral, bold brass riffs, driving strings, heavy percussion, light electric guitar, fiery, determined, minor key, 130 bpm, video game battle music`
4. **king** — 보스곡보다 금관·합창 패드 두껍게, 팀파니 연타로 시작.
   `instrumental, epic orchestral, massive brass, choir pad, timpani rolls, taiko, fast staccato strings, grand, final battle, minor key, 145 bpm, energetic from the first bar, video game final boss music`
5. **versus** — 신스 베이스 + 오케스트라 섞음, 일정한 킥으로 '같은 시계' 느낌.
   `instrumental, hybrid orchestral, synth bass, pulsing strings, steady kick drum, competitive, focused, minor key, 126 bpm, video game versus mode music`
6. **versus_final** — versus와 같은 조성으로(코드에서 자연스럽게 넘어가게), 더 빠르고 상승하는 현악.
   `instrumental, hybrid orchestral, rising strings, fast drums, brass hits, synth arpeggio, intense, climax, relentless, minor key, 155 bpm, video game final round music`
7. **win / lose** — 짧게 따로 생성(20초 생성 → 앞 4~6초만 씀).
   승리 `instrumental, orchestral fanfare, brass, bright strings, cymbal swell, triumphant, major key, short victory jingle`
   패배 `instrumental, soft strings, solo piano, descending melody, gentle, sad, minor key, short defeat jingle`

## 코드에 붙일 자리 (곡이 오면)
- `audio.js` `BGM_FILES`에 키 7개 추가, `_pick(mapId)`: `cave`→`battle_cave`, `city`→`battle_city`, `title`→`title`.
- 왕: `main.js` `onBossAppear`에서 왕일 때 `BGM.start('king')`.
- 대전: `versus.js` `_start`에서 `versus`, `_endless` 첫 진입에서 `versus_final`. 끝나면 `_cleanup`에서 맵 곡으로.
- 승리·패배: `SFX`처럼 한 번 재생, 그동안 배경음은 줄였다가 멈춤.
- 예전 곡으로 돌리는 주소 `?bgm7=0`은 그대로 둔다.

## 확인할 것 (곡마다)
- 귀로 들어 사람 목소리 섞임 없음, 이음새 튐 없음을 적는다.
- 실제 빠르기·조성을 재서 표와 다르면 적는다(1차는 120 요청 → 129, 140 요청 → 90으로 나옴).
- 옛 곡 15초 + 새 곡 20초 비교 mp3를 `/mnt/project-files/pokemon-td/audio-preview/`에 둔다.
