# Muse 사각 타일 기본 에셋 29종

GitHub 커넥터가 바이너리를 직접 못 올려 .png.b64 (base64 텍스트)로 발행했습니다.
Antigravity: 아래로 디코딩해 같은 폴더에 .png로 풀어주세요. _test.png는 무시/삭제.

```bash
cd apps/game-slg/public/assets/muse-square
for f in *.png.b64; do base64 -d "$f" > "${f%.b64}"; done
```

규격: 프롭 512x512 투명 PNG(원본 1024는 Muse 보관, 필요 시 요청), 지형 512x256, 접지점 세로 82.5%.
목록: camp-tile, camp-construction, camp-destroyed, castle, main-castle, gate, wall, beacon, village, farm, bridge, port, ram, catapult, cavalry, infantry, archer, engineer, convoy, scout, resource-wood, resource-iron, terrain-grass-road, terrain-road-straight, terrain-forest, terrain-mountain, terrain-river, terrain-desert, terrain-snow
