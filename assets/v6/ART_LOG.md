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
