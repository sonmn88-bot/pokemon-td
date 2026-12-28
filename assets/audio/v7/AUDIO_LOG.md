# 음악 v7 — 1차 (2026-12-24)

## 도구
- ACE-Step v1 3.5B (Apache-2.0), ComfyUI 기본 노드
- 모델: `Comfy-Org/ACE-Step_ComfyUI_repackaged` 의 `all_in_one/ace_step_v1_3.5b.safetensors` (7,699,743,341바이트, SHA-256 `f07cad74c4adce52ca14ca1bdf74cf3c14cbafb0823b95eca4459467fa369f40`)
- 위치: `D:/Comfy-Desktop/ComfyUI-Shared/models/checkpoints/`
- RTX 3070 8GB에서 동작. 20초 시험곡 52초(모델 올리기 포함), 그래픽 메모리 최대 7.2GB. 이후 120초 곡 하나에 약 30초.

## 생성 설정 (두 곡 공통)
`CheckpointLoaderSimple → ModelSamplingSD3(shift 5.0) → LatentApplyOperationCFG(LatentOperationTonemapReinhard 1.0) → KSampler(steps 50, cfg 5.0, euler, simple, denoise 1.0)`
네거티브 = `ConditioningZeroOut`, lyrics = `[instrumental]` (strength 1.0), 길이 120초

| 곡 | 시드 | 프롬프트(tags) |
|---|---|---|
| battle_forest | 41 | instrumental, orchestral, acoustic guitar, flute, clarinet, pizzicato strings, bright adventure, cheerful, upbeat, lively drum kit, energetic, major key, 120 bpm, video game battle music |
| boss | 21 | instrumental, epic orchestral, intense, tense, minor key, 140 bpm, powerful drums, timpani, taiko, driving staccato strings, brass stabs, energetic from the first bar, video game boss battle music |

작품명·작곡가 이름과 참고 음원은 넣지 않음.

## 결과
| 곡 | 길이 | 조성(추정) | 빠르기(추정) | 원본에서 쓴 구간(초) | 이음새 리듬/화성 겹침 |
|---|---|---|---|---|---|
| battle_forest | 63.7초 | G장조 | 약 129bpm | 19.28~43.26 + 74.63~114.31 | 중간 0.78/0.72, 반복 0.79/0.81 |
| boss | 64.0초 | G단조 | 약 90bpm (잘게 쪼갠 박 180) | 23.58~87.57 | 반복 0.87/0.94 |

- 요청값과 다른 점: 숲은 120 → 약 129, 보스는 140 → 약 90(두 배로 느끼면 180).
- 숲 곡은 원본 가운데(45~73초)에 북이 얇아지는 구간이 있어 건너뛰고 이어 붙임.
- 반복: 끝 지점 뒤 0.12초를 시작 부분에 겹쳐 녹임. 끝 페이드 없음.
- 음량: -16 LUFS, 스테레오 160k mp3.
- 비교 파일 `preview/compare_*.mp3`: 옛 곡(`bgm_field` / `bgm_boss`) 앞 15초 → 0.5초 쉼 → 새 곡 앞 20초, 192k. 두 쪽 다 음량을 맞춤.
- 후보 선정과 이음새 확인은 수치와 스펙트로그램으로만 함. **귀로 들어 확인하지 않음** (사람 목소리 섞임, 이음새 어색함 여부 포함).

## 다시 만들기
```
<ComfyUI .venv python> tools/music_ace.py gen <원본폴더> battle_forest 120 41
<ComfyUI .venv python> tools/music_ace.py master <원본폴더> battle_forest 41
<ComfyUI .venv python> tools/music_ace.py gen <원본폴더> boss 120 21
<ComfyUI .venv python> tools/music_ace.py master <원본폴더> boss 21
```
ComfyUI 주소가 8188이 아니면 환경 변수 `COMFY_API`로 지정.

# 음악 v7 — 2차 7곡 (2026-12-29)

작업서: `docs/overhaul/MUSIC_BRIEF_R2.md`. 생성 설정은 1차와 같음(길이 120초, 승리·패배는 20초). 게임 코드에는 아직 연결하지 않음.

## 결과
| 곡 | 시드 | 길이 | 조성(추정) | 빠르기(추정) | 요청 | 이음새 리듬/화성 | 작업서와 안 맞는 점 |
|---|---|---|---|---|---|---|---|
| title | 2004 | 73.0초 | G major | 약 88bpm | 96~104, 장조 | 0.73/0.80 | 빠르기 88bpm(요청 96~104) |
| battle_cave | 2101 | 68.0초 | D minor | 약 120bpm | 116~122, 단조 | 0.52/0.89 | 측정값상 없음 |
| battle_city | 3205 | 88.2초 | D minor | 약 129bpm | 128~134, 단조 | 0.53/0.87 | 측정값상 없음 |
| king | 3300 | 72.7초 | D minor | 약 132bpm | 140~150, 단조 | 0.83/0.91 | 빠르기 133bpm(요청 140~150) |
| versus | 3400 | 61.7초 | D minor | 약 140bpm | 124~128, 단조 | 0.79/0.93 | 빠르기 140bpm(요청 124~128) |
| versus_final | 1504 | 60.8초 | D minor | 약 159bpm | 150~160, 단조 | 0.69/0.91 | 측정값상 없음 |
| win | 2602 | 4.7초 | G major | - | 장조 | - | 측정값상 없음 |
| lose | 1704 | 5.5초 | C minor | - | 단조 | - | 측정값상 없음 |

## 곡마다 걸린 시간
| 곡 | 후보 수 (뽑은 횟수) | 목소리로 버린 후보 | 생성 | 생성+목소리 검사+측정 | 마스터링 |
|---|---|---|---|---|---|
| title | 18개 (3번) | 2개 | 11분 11초 | 45분 08초 | 6초 |
| battle_cave | 12개 (2번) | 2개 | 7분 30초 | 28분 58초 | 6초 |
| battle_city | 18개 (3번) | 2개 | 10분 50초 | 39분 00초 | 7초 |
| king | 18개 (3번) | 1개 | 11분 24초 | 49분 12초 | 6초 |
| versus | 18개 (3번) | 2개 | 10분 44초 | 33분 52초 | 5초 |
| versus_final | 6개 (1번) | 2개 | 2분 56초 | 5분 48초 | 5초 |
| win | 12개 (2번) | 0개 | 3분 13초 | 7분 17초 | 0초 |
| lose | 6개 (1번) | 0개 | 0분 43초 | 1분 49초 | 0초 |

- 전체: 2026-12-28 23:38 시작, 12-29 03:12 끝(대기·곡 사이 양보 포함).

## 프롬프트(tags)
- `title`: instrumental, orchestral, warm strings, flute melody, acoustic guitar, light percussion, hopeful, adventurous, wide open field, major key, 100 bpm, video game title screen music
- `battle_cave`: instrumental, orchestral, celesta, glockenspiel, low staccato strings, warm string pad, mysterious, starry, slightly tense, dorian mode, 120 bpm, steady drums, video game battle music
- `battle_city`: instrumental, orchestral, bold brass riffs, driving strings, heavy percussion, light electric guitar, fiery, determined, minor key, 130 bpm, video game battle music
- `king`: instrumental, epic orchestral, massive brass, warm string pad, timpani rolls, taiko, fast staccato strings, grand, final battle, minor key, 145 bpm, energetic from the first bar, video game final boss music
- `versus`: instrumental, hybrid orchestral, synth bass, pulsing strings, steady kick drum, competitive, focused, minor key, 126 bpm, video game versus mode music
- `versus_final`: instrumental, hybrid orchestral, rising strings, fast drums, brass hits, synth arpeggio, intense, climax, relentless, minor key, 155 bpm, video game final round music
- `win`: instrumental, orchestral fanfare, brass, bright strings, cymbal swell, triumphant, major key, short victory jingle
- `lose`: instrumental, soft strings, solo piano, descending melody, gentle, sad, minor key, short defeat jingle

- 작업서와 다르게 한 것: `battle_cave`·`king`의 `choir pad`는 사람 목소리 금지와 부딪혀 `warm string pad`로 바꿈.

## 확인한 방법과 확인 못 한 것
- **귀로 듣지 않음.** 스피커로 틀지 않고 수치 분석만 함. 목소리 섞임, 이음새 튐, 분위기, `title` 선율이 2초 안에 들리는지, `lose`의 내려가는 선율, `battle_cave`의 도리안 음계, 승리·패배가 앞 곡 템포와 어울리는지는 확인하지 못함.
- 목소리: `tools/vocal_check.py`(faster-whisper large-v3-turbo + Silero VAD, CPU). 말소리 시험 파일은 잡아냈음. 가사 없는 합창·허밍은 놓칠 수 있음.
- 완성 mp3 재검사에서 `battle_city`·`lose`에 글자가 잡혔으나, medium·large-v3로 다시 돌리면 모델마다 다른 상투 문구가 나오고 `battle_city`는 VAD 0초라 헛들음으로 판단. `lose`는 낮은 VAD 기준에서 첫 1.3초가 반응함. **두 곡은 먼저 들어 볼 것.**
- 음량: 반복곡 -16.0 LUFS, 짧은 곡 -16.4 LUFS. 최고점 -2.4dBFS 이하.
- 미리듣기: `preview/preview_r2.mp3`(곡별 앞 15초, 승리·패배는 전체), 시작 시각은 `preview/preview_r2.txt`.

## 다시 만들기
```
# 모델 경로 yaml: base_path = D:/Comfy-Desktop/ComfyUI-Shared/models/, checkpoints: checkpoints/
set COMFY_PATHS=<yaml>
<ComfyUI .venv python> tools/music_r2.py run <원본폴더> <faster-whisper 있는 python>
<ComfyUI .venv python> tools/music_r2.py finish <원본폴더>
```
