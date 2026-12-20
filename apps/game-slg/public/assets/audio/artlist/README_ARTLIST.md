# PosMul game-slg Artlist 음원·효과음 드롭인 가이드

> **정책**: 본 게임의 정식 BGM 및 효과음(SFX)은 **Artlist.io 정품 라이선스 음원**을 사용합니다.
> 이 폴더(`public/assets/audio/artlist/`)에 다운로드한 파일을 넣고 `manifest.json`에 파일명만 입력하면 **코드 수정 없이 즉시 게임 전체에 Artlist 음원이 최우선 적용**됩니다.

## 1. 1분 적용 방법 (2가지 중 선택)

### 방법 A — `artlist/` 폴더 + `manifest.json` 등록 (권장 · 라이선스 증빙 관리 가능)
1. Artlist.io에서 내려받은 MP3(권장: BGM 128~160kbps / SFX 96~128kbps) 또는 OGG 파일을 `apps/game-slg/public/assets/audio/artlist/`에 복사합니다.
2. 같은 폴더의 `manifest.json`에서 해당 슬롯의 `"file"`을 파일명으로 채우고, 상용 법무 증빙용으로 `"artlistTitle"`, `"artist"`, `"licenseId"`를 기록합니다.
   ```json
   "PEACE": {
     "file": "artlist-middle-plains.mp3",
     "artlistTitle": "Dynasty Rising",
     "artist": "Example Composer",
     "licenseId": "AL-XXXX-XXXX"
   }
   ```
3. 브라우저를 새로고침하면 `sound-engine.ts`가 자동으로 `artlist/manifest.json`을 읽어 Artlist 정품 음원을 최우선 재생합니다.

### 방법 B — 기존 파일명 그대로 덮어쓰기
- `apps/game-slg/public/assets/audio/` 안의 `bgm-*.mp3`, `sfx-*.mp3`, `gacha-summon-epic.mp3` 파일을 같은 이름으로 덮어써도 바로 적용됩니다.

## 2. 19개 슬롯별 추천 Artlist 검색어 & 규격

| 구분 | 슬롯 키 | 용도 | 권장 길이 | 추천 Artlist 검색 키워드 |
|---|---|---|---|---|
| BGM | `PEACE` | 월드맵 기본 (루프) | 60~120초 | `Epic Chinese Orchestra Cinematic War` |
| BGM | `WAR` | 공성·교전 전장 (루프) | 60~120초 | `Epic Battle Drums Asian Orchestral Tension` |
| BGM | `CALM` | 내성·징병 평온 (루프) | 60~120초 | `Calm Guzheng Flute Ancient China Ambient` |
| BGM | `LAST_STAND` | Day 3 최종 결전 (루프) | 60~120초 | `Heroic Final Battle Choir Brass Percussion` |
| BGM | `GACHA_SUMMON` | 명장 등용 시네마틱 | 7~10초 | `Epic Reveal Logo Sting Orchestra Brass` |
| SFX | `click` | UI 옥패 클릭 | 0.1~0.3초 | `UI Wood Jade Click Soft` |
| SFX | `warDrum` | 출진·연참 북소리 | 0.8~1.5초 | `Taiko War Drum Hit Cinematic` |
| SFX | `swordClash` | 교전 쌍검 충돌 | 0.4~1.0초 | `Sword Metal Clash Battle Fight` |
| SFX | `rallyHorn` | 집결·3연참 뿔나팔 | 1.5~2.5초 | `War Horn Brass Call Army` |
| SFX | `bossRoar` | 월드 보스 포효 | 1.5~2.5초 | `Monster Dragon War Cry Roar` |
| SFX | `treasure` | 보상·기부 획득 | 0.8~1.5초 | `Gold Coins Treasure Chime Reward` |
| SFX | `heal` | 부상병 치료 | 0.8~1.2초 | `Magic Heal Shimmer Chime` |
| SFX | `fanfare` | 승리·5성·천하무쌍 | 2.0~3.5초 | `Epic Victory Brass Fanfare Triumph` |
| SFX | `conscriptDone` | 징병·충차 제작 완료 | 0.8~1.5초 | `Armor March Soldiers Ready Metal` |
| SFX | `marchCavalry` | 기병 출진 말발굽 | 1.0~2.0초 | `Horse Gallop Cavalry Charge` |
| SFX | `catapultHit` | 충차·투석기 타격 | 1.0~1.8초 | `Heavy Wood Impact Siege Explosion` |
| SFX | `wallBreach` | 성벽 함락 붕괴 | 1.5~2.5초 | `Stone Wall Collapse Crumble Boom` |
| SFX | `lastStandHorn` | 적 침공·역전 경보 | 1.5~2.5초 | `Deep Battle Horn Warning Dramatic` |
| SFX | `levelupChime` | 건물 증축·4성 공개 | 0.8~1.5초 | `Level Up Bell Sparkle Achievement` |

## 3. 용량 최적화 팁 (모바일 웹 성능 유지)
- BGM 1트랙당 1.5MB 이하(MP3 128kbps Stereo), SFX 1개당 60KB 이하(MP3 96kbps Mono/Stereo)를 권장합니다.
- `ffmpeg -i input.wav -codec:a libmp3lame -b:a 128k output.mp3` 명령으로 바로 변환할 수 있습니다.
