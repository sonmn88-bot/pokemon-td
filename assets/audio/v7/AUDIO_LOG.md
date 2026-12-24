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
