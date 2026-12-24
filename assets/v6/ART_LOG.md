# 그림 작업 기록

모델: DreamShaperXL1.0Alpha2 (SDXL), LoRA 없음. 샘플러 dpmpp_2m / karras, 30스텝. 투명 배경 그림은 윤곽(투명도)을 원본에서 가져옴.
원본 비교·다시 뽑기는 `git show origin/main:<경로>` 에서 시작하므로 여러 번 돌려도 뭉개지지 않음.

| 대상 | 스크립트 | 설정 |
|---|---|---|
| 포켓몬 197장 (아군·메가·적·보스·영웅) | `tools/upscale_sprites.py all` | img2img 0.28, cfg 5.0, seed 7 → 512px (보스 768px) |
| 거다이맥스 피카츄 | `tools/upscale_sprites.py gmax` | 갈색 그늘·볼 색 보정 후 img2img 0.32 |
| 바닥 무늬 8 | `tools/upscale_art.py textures` | 새로 생성 1024px, seed 11 (게임이 거울 타일로 이어 붙임) |
| 맵 소품 30 | `tools/upscale_art.py props` | 처음 묶음 img2img 0.55, 흠 있던 13장은 0.4 + 가장자리 원본 색 유지, 보라 버섯은 새로 생성. 256색 PNG |
| 게임 아이콘 27 | `tools/upscale_art.py icons` | img2img 0.6, `capsules` 의 숫자 10 제거 |
| 앱 아이콘 3 | `tools/upscale_art.py appicons` | img2img 0.3 (1024 → 512·192·180) |
| 스킬트리 아이콘 54 (`assets/icons/sk_*.png`) | `tools/skill_icons.py frames·art·build` | 원화 1024px cfg 5.5 seed 21 (일부 다시 뽑음), 테두리 3종(일반·대가형·연결)도 생성 그림 |

## v7 (`tools/v7_art.py`)
| 대상 | 설정 |
|---|---|
| 화면 재질 9 (`assets/ui/`) | 놋쇠 고리(seed 3) 하나를 둥근 네모 둘레로 펴고 법랑·금·옥 재질로 채움 — 빛 방향 공통 |
| 위 막대·아래 버튼 아이콘 (128px) | 후보 4장 중 고름. 일부는 지금 아이콘을 밑그림으로 img2img |
| 효과 시트 7, 스킬 아이콘 3, 소품 3 | 검은 바탕 생성 → 밝기를 투명도로, 크기·투명도 변화로 프레임 구성 |

- `panel_9s` 는 목록에서 뺀 상태: 넣으면 아래 버튼 높이가 64→88px 가 되어 가로폰(812×375)에서 화면 밖으로 잘림. `style.css` 를 고친 뒤 추가.
- 공격 자세 그림(`assets/towers/attack/`)은 만들지 않음 (저작권 있는 캐릭터의 새 그림).

## 첫 화면 풍경 (`tools/title_art.py`)
| 대상 | 설정 |
|---|---|
| 가로 시안 3장 (`assets/title/preview/candidates.jpg`) | DreamShaperXL1.0Alpha2, LoRA 없음. 1536×768, 코드로 만든 구도 색면에서 img2img 0.68, 30스텝, cfg 5.5, dpmpp_2m/karras. 왼쪽부터 ① seed 505 ② seed 606 ③ seed 313 (프롬프트 같음, 스크립트의 `PROMPT`·`NEG`) |

- 시안 원본은 PC `D:/Claude/games/pokemon-td-title-raw/` (저장소 밖).

### 완성본 (`tools/title_final.py`, 고른 것: ① seed 505)
| 단계 | 설정 |
|---|---|
| 꽃·덤불·나무 더하기 `enrich` | 색 점 밑그림 + Differential Diffusion img2img 0.72, seed 23. 하늘·탑은 원본 픽셀 유지 |
| 나무 잎 결 `leafy` | 양옆만 0.62, seed 51 |
| 세로판 `port` → `frame` | 같은 장면의 x 360~1320을 잘라 위아래 이어 그림 0.82 (seed 33), 양옆 나무 0.62 (seed 61) |
| 내보내기 `export` | 확대 img2img 0.3(가로)·0.25(세로), seed 41 → `bg-land.webp` 2560×1280, `bg-port.webp` 1080×1920, 품질 84. 비교: `assets/title/preview/rich_compare.jpg` |

- 모델·샘플러는 시안과 같음(LoRA 없음). 되돌리고 싶으면 `export` 입력 `rich.png` 를 `title_seed505.png` 로 바꾸면 원래 1번.
